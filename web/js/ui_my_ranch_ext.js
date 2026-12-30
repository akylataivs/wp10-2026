/**
 * WP10 2026 V6.0 — 我的牧場擴充條 (ui_my_ranch_ext.js)
 * 1. P0 防當機：MutationObserver 採 disconnect → 冪等寫入 → takeRecords → reconnect ＋ 忽略自條變動
 * 2. V6.0 兩維度快篩：任務貼紙（⚙️建系/🧪洗血/🎀珍藏）＋ 系統三燈 ＋ ★印記→任務細排
 * 3. 無侵入升級卡片：自動將舊角色下拉升級為 3 顆可複選任務貼紙鈕（⚙️建系/🧪洗血/🎀珍藏），免動 ui_my_ranch.js
 * 4. 依系統建議預填（四階印記＋任務貼紙）
 */
import { APP, toast, openModalWithHistory, closeTopModal } from './api.js';
import { escHtml, normKey } from './engine_dict.js';
import { mergeHorseWithMaster } from './engine_params.js';
import { buildGraphIndex } from './engine_graph.js';
import { loadLocalMarks } from './engine_filter_sort.js';
import {
  MARK_RANK_V6, TASK_LIST, TASK_LABELS, loadStrategyProfile,
  getMarkV6, getTasksFromNote, evaluateFictionalHorse,
  suggestRoleFromFictionalEval, suggestV6TagsFromFictionalEval, isOwnHomebredHorse
} from './engine_strategy.js';
import { applyBatchTasksChange, applyHorseTaskToggle, applyBatchRoleChange } from './ui_strategy_bar.js';
import { stageMarkChange } from './engine_stage.js';
import { buildMareMeritMap } from './engine_ai_pack.js';

const EXT = {
  taskFilter: 'ALL',
  tierFilter: 'ALL',
  markTaskSort: false,
  inited: false,
  applying: false
};
const OBS_OPTS = { childList: true, subtree: true };
let _mrObs = null;

function findCardHorse_(card, activeCat) {
  const actBtn = card.querySelector('.mr-edit, .mr-del-01, .mr-ace-01, .mr-name-btn, .mr-edit-act, .mr-brick, .mr-ace-act');
  if (actBtn && actBtn.dataset.idx !== undefined) {
    const idx = Number(actBtn.dataset.idx);
    if (activeCat === 'active') {
      const a = (APP.activeHorses || [])[idx];
      if (!a) return null;
      const m01 = (APP.ranch || []).find((r) => normKey(r.nameJp) === normKey(a.nameJp) && Number(r.birthYear) === Number(a.birthYear));
      return m01 || a;
    }
    return (APP.ranch || [])[idx] || null;
  }
  const rSel = card.querySelector('.role-tag-sel');
  if (rSel && rSel.dataset.rkey) {
    const rk = rSel.dataset.rkey;
    if (rk.startsWith('a_')) {
      const a = (APP.activeHorses || [])[Number(rk.slice(2))];
      if (!a) return null;
      return (APP.ranch || []).find((r) => normKey(r.nameJp) === normKey(a.nameJp) && Number(r.birthYear) === Number(a.birthYear)) || a;
    }
    if (rk.startsWith('r_')) return (APP.ranch || [])[Number(rk.slice(2))] || null;
  }
  return null;
}

function getActiveMyRanchCat_(pane) {
  const act = pane.querySelector('#mrCatTabs .chip.active');
  return (act && act.dataset.cat) || 'stallions';
}

export function buildSystemRoleSuggestions(horses = [], ctx = APP) {
  const g = buildGraphIndex(ctx);
  const prof = loadStrategyProfile(ctx);
  const out = [];
  (horses || []).forEach((h) => {
    if (!h || !h.nameJp) return;
    const hasTag = Boolean(getMarkV6(h) || getTasksFromNote(h.note).length);
    if (hasTag) return;
    const mHit = g.lookupMasterExact(h);
    if (!isOwnHomebredHorse(h, null, ctx, mHit)) return;
    const eff = mergeHorseWithMaster(h, mHit);
    const ev = evaluateFictionalHorse(eff, { strategyProfile: prof }, ctx);
    const sugV6 = suggestV6TagsFromFictionalEval(eff, ev, { strategyProfile: prof }, ctx);
    const sugOld = suggestRoleFromFictionalEval(eff, ev, { strategyProfile: prof }, ctx);
    if (!sugV6.mark && !sugV6.tasks.length) return;
    out.push({
      horse: h, nameJp: h.nameJp, birthYear: Number(h.birthYear) || 0, sex: h.sex || '牝',
      evalRes: ev, suggestedMark: sugV6.mark, suggestedTasks: sugV6.tasks,
      suggestedRole: sugOld.role, reason: sugV6.reason
    });
  });
  return out;
}

function openSuggestRolesModal_(pane) {
  const body = document.getElementById('editModalBody');
  if (!body) return;
  const cat = getActiveMyRanchCat_(pane);
  const ranch = APP.ranch || [];
  let pool = [];
  if (cat === 'stallions') pool = ranch.filter((h) => h.sex === '牡' && h.ranchStatus === '在籍中');
  else if (cat === 'mares') pool = ranch.filter((h) => h.sex === '牝' && h.ranchStatus === '在籍中');
  else if (cat === 'foals01') pool = ranch.filter((h) => h.ranchStatus === '幼駒');
  else if (cat === 'active') {
    pool = (APP.activeHorses || []).filter((a) => !String(a.role || '').includes('已退役')).map((a) => {
      return ranch.find((r) => normKey(r.nameJp) === normKey(a.nameJp) && Number(r.birthYear) === Number(a.birthYear)) || a;
    });
  } else {
    pool = ranch.filter((h) => ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus));
  }
  const sugs = buildSystemRoleSuggestions(pool, APP);

  body.innerHTML = `<div class="card-hd">
    <div class="card-title">✨ 依系統體質建議預填「印記＋任務」（僅掃描未標記之自家架空馬）</div>
    <button type="button" class="btn sm" id="sugRoleClose">✕</button>
  </div>
  <div class="muted" style="font-size:11.5px;margin-bottom:8px">依 V6.0 四階印記（★◎◯△）＋三任務貼紙（⚙️建系/🧪洗血/🎀珍藏）自動建議；確認後送進底部待存條！</div>
  ${sugs.length ? `<div class="tbl-wrap" style="max-height:360px;overflow-y:auto"><table>
    <thead><tr><th style="width:28px;text-align:center">☑</th><th>馬名</th><th>體質評估</th><th>建議印記</th><th>建議任務</th><th>理由</th></tr></thead>
    <tbody>${sugs.map((it, i) => `<tr>
      <td style="text-align:center"><input type="checkbox" class="sug-r-chk w-auto" data-i="${i}" checked></td>
      <td><strong>${escHtml(it.nameJp)}</strong> <span class="muted" style="font-size:10.5px">${it.birthYear}${it.sex}</span></td>
      <td><span class="badge ${it.evalRes.tier === 'KEEP' ? 'b-fict-keep' : (it.evalRes.tier === 'HOLD' ? 'b-fict-hold' : 'b-fict-reject')}">${escHtml(it.evalRes.label)}</span> <span class="muted" style="font-size:10.5px">${escHtml(it.evalRes.compactSummary)}</span></td>
      <td><select class="reg-sel sug-m-sel" data-i="${i}">${['', '★', '◎', '◯', '△'].map((m) => `<option value="${m}" ${m === it.suggestedMark ? 'selected' : ''}>${m || '無'}</option>`).join('')}</select></td>
      <td style="white-space:nowrap">${TASK_LIST.map((t) => `<label style="font-size:11px;margin-right:4px;cursor:pointer"><input type="checkbox" class="sug-t-chk w-auto" data-i="${i}" data-tk="${t}" ${it.suggestedTasks.includes(t) ? 'checked' : ''}>${escHtml(TASK_LABELS[t])}</label>`).join('')}</td>
      <td class="muted" style="font-size:11px">${escHtml(it.reason)}</td>
    </tr>`).join('')}</tbody>
  </table></div>
  <div class="ctl-row" style="margin-top:9px;justify-content:flex-end">
    <button type="button" class="btn sm" id="sugRoleCancel">取消</button>
    <button type="button" class="btn sm success" id="sugRoleApply">✅ 暫存已勾選建議 (${sugs.length})</button>
  </div>` : `<div class="prog-box">目前本分頁沒有「未設印記/任務且已填面板」的自家架空馬需要預填。</div>
  <div class="ctl-row" style="margin-top:8px;justify-content:flex-end"><button type="button" class="btn sm" id="sugRoleCancel">關閉</button></div>`}`;

  openModalWithHistory('editModal');
  body.querySelector('#sugRoleClose')?.addEventListener('click', () => closeTopModal(false));
  body.querySelector('#sugRoleCancel')?.addEventListener('click', () => closeTopModal(false));
  body.querySelector('#sugRoleApply')?.addEventListener('click', async () => {
    let cnt = 0;
    const byMark = new Map();
    const byTasks = new Map();
    body.querySelectorAll('.sug-r-chk').forEach((chk) => {
      if (!chk.checked) return;
      const idx = Number(chk.dataset.i);
      const it = sugs[idx];
      if (!it) return;
      const mSel = body.querySelector(`.sug-m-sel[data-i="${idx}"]`);
      const mk = mSel ? mSel.value : it.suggestedMark;
      const ts = [];
      body.querySelectorAll(`.sug-t-chk[data-i="${idx}"]`).forEach((tc) => { if (tc.checked) ts.push(tc.dataset.tk); });
      if (mk) {
        if (!byMark.has(mk)) byMark.set(mk, []);
        byMark.get(mk).push({ nameJp: it.nameJp, birthYear: it.birthYear });
      }
      if (ts.length) {
        const tk = ts.join(',');
        if (!byTasks.has(tk)) byTasks.set(tk, { tasks: ts, items: [] });
        byTasks.get(tk).items.push({ nameJp: it.nameJp, birthYear: it.birthYear });
      }
      cnt++;
    });
    if (!cnt) return toast('未勾選任何建議項目');
    for (const [mk, items] of byMark.entries()) stageMarkChange(items, mk, { syncToActive: true }, APP);
    for (const { tasks, items } of byTasks.values()) await applyBatchTasksChange(items, tasks);
    closeTopModal(false);
    toast(`✨ 已暫存 ${cnt} 匹系統建議印記/任務（點下方確認更新寫入雲端）`, 2600);
  });
}

function setTextIfDiff_(el, val) { if (el && el.textContent !== val) el.textContent = val; }
function setTitleIfDiff_(el, val) { if (el && el.title !== val) el.title = val; }

function withPausedObserver_(pane, fn) {
  if (!pane || EXT.applying) return;
  EXT.applying = true;
  if (_mrObs) _mrObs.disconnect();
  try {
    fn();
  } finally {
    if (_mrObs) {
      if (typeof _mrObs.takeRecords === 'function') _mrObs.takeRecords();
      _mrObs.observe(pane, OBS_OPTS);
    }
    EXT.applying = false;
  }
}

function syncCardTaskPills_(card, horse) {
  const rSel = card.querySelector('.role-tag-sel');
  if (!rSel || !horse) return;
  if (rSel.style.display !== 'none') rSel.style.display = 'none';
  let bar = card.querySelector('.mr-v6-taskbar');
  const tasks = getTasksFromNote(horse.note);
  const sig = tasks.join(',');
  if (!bar) {
    bar = document.createElement('span');
    bar.className = 'mr-v6-taskbar';
    bar.style.cssText = 'display:inline-flex;gap:2px;align-items:center;margin-left:2px';
    bar.innerHTML = TASK_LIST.map((t) => `<button type="button" class="chip sm mr-v6-tpill" data-tk="${t}" style="padding:1px 5px;font-size:10.5px;margin:0">${escHtml(TASK_LABELS[t])}</button>`).join('');
    rSel.insertAdjacentElement('afterend', bar);
    bar.querySelectorAll('.mr-v6-tpill').forEach((btn) => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const pane = document.getElementById('pane-myranch');
      const curCat = pane ? getActiveMyRanchCat_(pane) : 'stallions';
      const curH = findCardHorse_(card, curCat) || horse;
      applyHorseTaskToggle(curH, btn.dataset.tk);
    }));
  }
  if (bar.dataset.sig !== sig) {
    bar.dataset.sig = sig;
    bar.querySelectorAll('.mr-v6-tpill').forEach((btn) => {
      btn.classList.toggle('active', tasks.includes(btn.dataset.tk));
    });
  }
}

function applyMyRanchExtToDom_(pane) {
  if (!pane) return;
  const cat = getActiveMyRanchCat_(pane);
  const supported = ['stallions', 'mares', 'active', 'foals01'].includes(cat);
  const extBar = pane.querySelector('#mrExtRoleBar');
  if (extBar) {
    const nextBarDisp = supported ? 'flex' : 'none';
    if (extBar.style.display !== nextBarDisp) extBar.style.display = nextBarDisp;
  }
  if (!supported) return;

  const listWrap = pane.querySelector('#mrListBox .horse-card-list');
  if (!listWrap) return;
  const cards = Array.from(listWrap.querySelectorAll(':scope > .horse-card'));
  if (!cards.length) return;

  const g = buildGraphIndex(APP);
  const prof = loadStrategyProfile(APP);
  const localMarks = loadLocalMarks();
  const meritMap = cat === 'mares' ? buildMareMeritMap(APP) : null;
  let shownCnt = 0;
  const sortable = [];

  cards.forEach((card, domIdx) => {
    if (card.dataset.origIdx === undefined) card.dataset.origIdx = String(domIdx);
    const origIdx = Number(card.dataset.origIdx);
    const h = findCardHorse_(card, cat);
    let vis = true;
    let mRank = 0, tRank = 0;
    if (h) {
      syncCardTaskPills_(card, h);
      const mk = getMarkV6(h, localMarks);
      const tasks = getTasksFromNote(h.note);
      mRank = MARK_RANK_V6[mk] || 0;
      tRank = tasks.length;
      if (EXT.taskFilter === 'UNSET' && tasks.length > 0) vis = false;
      else if (EXT.taskFilter === 'ANY_TASK' && tasks.length === 0) vis = false;
      else if (TASK_LIST.includes(EXT.taskFilter) && !tasks.includes(EXT.taskFilter)) vis = false;
      if (vis && EXT.tierFilter !== 'ALL') {
        const eff = mergeHorseWithMaster(h, g.lookupMasterExact(h));
        const ev = evaluateFictionalHorse(eff, { strategyProfile: prof }, APP);
        if (ev.tier !== EXT.tierFilter) vis = false;
      }
    }
    if (h && meritMap) {
      const mi = meritMap.getForMare(h);
      const metaRow = card.querySelector('.hc-meta');
      if (metaRow) {
        let mSpan = metaRow.querySelector('.mr-merit-bdg');
        if (mi.total > 0) {
          if (!mSpan) {
            mSpan = document.createElement('span');
            mSpan.className = 'badge b-ace mr-merit-bdg';
            metaRow.appendChild(mSpan);
          }
          setTextIfDiff_(mSpan, mi.badgeText);
          setTitleIfDiff_(mSpan, mi.title);
        } else if (mSpan) mSpan.remove();
        let dSpan = metaRow.querySelector('.mr-need-d-bdg');
        if (mi.needsDaughter) {
          if (!dSpan) {
            dSpan = document.createElement('span');
            dSpan.className = 'badge b-warn mr-need-d-bdg';
            dSpan.textContent = '🌱缺直女延系';
            metaRow.appendChild(dSpan);
          }
          setTitleIfDiff_(dSpan, mi.title);
        } else if (dSpan) dSpan.remove();
      }
    }
    const nextDisp = vis ? '' : 'none';
    if (card.style.display !== nextDisp) card.style.display = nextDisp;
    if (vis) shownCnt++;
    sortable.push({ card, origIdx, mRank, tRank });
  });

  const desired = sortable.slice();
  if (EXT.markTaskSort) {
    desired.sort((a, b) => (b.mRank - a.mRank) || (b.tRank - a.tRank) || (a.origIdx - b.origIdx));
  } else {
    desired.sort((a, b) => a.origIdx - b.origIdx);
  }
  const orderChanged = desired.some((x, i) => x.card !== cards[i]);
  if (orderChanged) desired.forEach((x) => listWrap.appendChild(x.card));

  const statEl = pane.querySelector('#mrExtStat');
  if (statEl) {
    const nextStat = (EXT.taskFilter !== 'ALL' || EXT.tierFilter !== 'ALL' || EXT.markTaskSort)
      ? `篩後 ${shownCnt}/${cards.length} 匹${EXT.markTaskSort ? '・已依★→任務細排' : ''}`
      : '';
    setTextIfDiff_(statEl, nextStat);
  }
}

function mountMyRanchExtBar_(pane) {
  if (!pane) return;
  const sortBar = pane.querySelector('#mrSortBar');
  if (!sortBar || pane.querySelector('#mrExtRoleBar')) return;
  const bar = document.createElement('div');
  bar.id = 'mrExtRoleBar';
  bar.className = 'ctl-row';
  bar.style.cssText = 'margin-top:6px;margin-bottom:0;padding-top:6px;border-top:1px dashed rgba(56,189,248,0.28);gap:5px';
  bar.innerHTML = `<span class="filter-lbl">🏷️ 任務＆體質快篩：</span>
    <select id="mrExtRoleSel" class="w-auto">
      <option value="ALL">全任務</option>
      <option value="ANY_TASK">有貼任務</option>
      <option value="UNSET">無任務</option>
      ${TASK_LIST.map((t) => `<option value="${escHtml(t)}">${escHtml(TASK_LABELS[t])}</option>`).join('')}
    </select>
    <select id="mrExtTierSel" class="w-auto">
      <option value="ALL">全系統體質</option>
      <option value="KEEP">🟢必留</option>
      <option value="HOLD">🟡保底</option>
      <option value="REJECT">🔴淘汰/硬否決</option>
      <option value="UNKNOWN">⚪待填面板</option>
    </select>
    <button type="button" class="chip sm" id="mrExtRoleSort" title="依 4 階印記(★◎◯△)→任務數細排">★ 印記→任務細排</button>
    <button type="button" class="btn sm gold" id="mrExtAutoSug" title="針對未標記的自家架空馬，依系統體質預填印記與任務">✨ 系統建議預填</button>
    <span class="muted" id="mrExtStat" style="font-size:11px;margin-left:auto"></span>`;
  sortBar.insertAdjacentElement('afterend', bar);

  const taskSel = bar.querySelector('#mrExtRoleSel');
  const tierSel = bar.querySelector('#mrExtTierSel');
  const sortBtn = bar.querySelector('#mrExtRoleSort');
  if (taskSel) taskSel.value = EXT.taskFilter;
  if (tierSel) tierSel.value = EXT.tierFilter;
  if (sortBtn) sortBtn.classList.toggle('active', EXT.markTaskSort);

  taskSel?.addEventListener('change', (e) => {
    EXT.taskFilter = e.target.value;
    withPausedObserver_(pane, () => applyMyRanchExtToDom_(pane));
  });
  tierSel?.addEventListener('change', (e) => {
    EXT.tierFilter = e.target.value;
    withPausedObserver_(pane, () => applyMyRanchExtToDom_(pane));
  });
  sortBtn?.addEventListener('click', (e) => {
    EXT.markTaskSort = !EXT.markTaskSort;
    e.currentTarget.classList.toggle('active', EXT.markTaskSort);
    withPausedObserver_(pane, () => applyMyRanchExtToDom_(pane));
  });
  bar.querySelector('#mrExtAutoSug')?.addEventListener('click', () => openSuggestRolesModal_(pane));
}

function isSelfBarMutation_(pane, mutations) {
  if (!Array.isArray(mutations) || !mutations.length) return false;
  const bar = pane.querySelector('#mrExtRoleBar');
  if (!bar) return false;
  return mutations.every((m) => m && m.target && (m.target === bar || (typeof bar.contains === 'function' && bar.contains(m.target))));
}

export function _resetMyRanchExtForTest() {
  if (_mrObs) { try { _mrObs.disconnect(); } catch {} _mrObs = null; }
  EXT.taskFilter = 'ALL';
  EXT.tierFilter = 'ALL';
  EXT.markTaskSort = false;
  EXT.inited = false;
  EXT.applying = false;
}

export function initMyRanchExt() {
  if (EXT.inited || typeof document === 'undefined') return;
  EXT.inited = true;
  const pane = document.getElementById('pane-myranch');
  if (!pane) return;
  const syncAll = () => withPausedObserver_(pane, () => {
    mountMyRanchExtBar_(pane);
    applyMyRanchExtToDom_(pane);
  });
  syncAll();
  if (typeof MutationObserver !== 'undefined') {
    _mrObs = new MutationObserver((mutations) => {
      if (EXT.applying || isSelfBarMutation_(pane, mutations)) return;
      syncAll();
    });
    _mrObs.observe(pane, OBS_OPTS);
  }
  if (APP && typeof APP.onChange === 'function') {
    APP.onChange((reason) => {
      if (['tab:myranch', 'all', 'ranch', 'active', 'foals', 'bootstrap', 'lang'].includes(reason)) {
        setTimeout(syncAll, 0);
      }
    });
  }
}
