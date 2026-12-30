/**
 * WP10 2026 V6.0.2 — 我的牧場擴充條＋年齡極簡彩色框＋「🧹 淘汰選擇」分頁掛載器 (ui_my_ranch_ext.js)
 * P0 護欄：MutationObserver 全程 disconnect → 冪等寫入 → takeRecords → reconnect，絕不無窮重入。
 */
import { APP, toast, openModalWithHistory, closeTopModal } from './api.js';
import { escHtml, normKey, isAceHorse } from './engine_dict.js';
import { mergeHorseWithMaster } from './engine_params.js';
import { buildGraphIndex } from './engine_graph.js';
import { MARK_RANK, getHorseMark, loadLocalMarks, calcBroodmareRetireCountdown } from './engine_filter_sort.js';
import {
  ROLE_LIST, ROLE_LABELS, ROLE_RANK, loadStrategyProfile, getRoleFromNote,
  evaluateFictionalHorse, suggestRoleFromFictionalEval, isOwnHomebredHorse
} from './engine_strategy.js';
import { applyBatchRoleChange } from './ui_strategy_bar.js';
import { buildMareMeritMap } from './engine_ai_pack.js';
import { formatAgeBadgeSpec, getEffectiveRole, renderCullSubTab } from './ui_cull_tab.js';

const EXT = {
  roleFilter: 'ALL',
  tierFilter: 'ALL',
  roleMarkSort: false,
  cullMode: false,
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
  if (EXT.cullMode) return 'cull';
  const act = pane.querySelector('#mrCatTabs .chip.active');
  return (act && act.dataset.cat) || 'stallions';
}

export function buildSystemRoleSuggestions(horses = [], ctx = APP) {
  const g = buildGraphIndex(ctx);
  const prof = loadStrategyProfile(ctx);
  const out = [];
  (horses || []).forEach((h) => {
    if (!h || !h.nameJp) return;
    if (getRoleFromNote(h.note)) return;
    const mHit = g.lookupMasterExact(h);
    if (!isOwnHomebredHorse(h, null, ctx, mHit)) return;
    const eff = mergeHorseWithMaster(h, mHit);
    const ev = evaluateFictionalHorse(eff, { strategyProfile: prof }, ctx);
    const sug = suggestRoleFromFictionalEval(eff, ev, { strategyProfile: prof }, ctx);
    if (!sug.role) return;
    out.push({
      horse: h, nameJp: h.nameJp, birthYear: Number(h.birthYear) || 0, sex: h.sex || '牝',
      evalRes: ev, suggestedRole: sug.role, reason: sug.reason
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
    <div class="card-title">✨ 依系統體質建議預填角色（僅掃描未設角色之自家架空馬）</div>
    <button type="button" class="btn sm" id="sugRoleClose">✕</button>
  </div>
  <div class="muted" style="font-size:11.5px;margin-bottom:8px">系統依 🟢必留／🟡保底／🔴淘汰 與稀有毛色給出建議；您可逐匹修改下拉或取消勾選，確認後統一送進 V5.8 底部待存條！</div>
  ${sugs.length ? `<div class="tbl-wrap" style="max-height:360px;overflow-y:auto"><table>
    <thead><tr><th style="width:28px;text-align:center">☑</th><th>馬名</th><th>體質評估</th><th>建議角色</th><th>理由</th></tr></thead>
    <tbody>${sugs.map((it, i) => `<tr>
      <td style="text-align:center"><input type="checkbox" class="sug-r-chk w-auto" data-i="${i}" checked></td>
      <td><strong>${escHtml(it.nameJp)}</strong> <span class="muted" style="font-size:10.5px">${it.birthYear}${it.sex}</span></td>
      <td><span class="badge ${it.evalRes.tier === 'KEEP' ? 'b-fict-keep' : (it.evalRes.tier === 'HOLD' ? 'b-fict-hold' : 'b-fict-reject')}">${escHtml(it.evalRes.label)}</span> <span class="muted" style="font-size:10.5px">${escHtml(it.evalRes.compactSummary)}</span></td>
      <td><select class="reg-sel sug-r-sel" data-i="${i}">${ROLE_LIST.filter(Boolean).map((r) => `<option value="${escHtml(r)}" ${r === it.suggestedRole ? 'selected' : ''}>${escHtml(ROLE_LABELS[r] || r)}</option>`).join('')}</select></td>
      <td class="muted" style="font-size:11px">${escHtml(it.reason)}</td>
    </tr>`).join('')}</tbody>
  </table></div>
  <div class="ctl-row" style="margin-top:9px;justify-content:flex-end">
    <button type="button" class="btn sm" id="sugRoleCancel">取消</button>
    <button type="button" class="btn sm success" id="sugRoleApply">✅ 暫存已勾選建議 (${sugs.length})</button>
  </div>` : `<div class="prog-box">目前本分頁沒有「未設角色且已填面板」的自家架空馬需要預填。</div>
  <div class="ctl-row" style="margin-top:8px;justify-content:flex-end"><button type="button" class="btn sm" id="sugRoleCancel">關閉</button></div>`}`;

  openModalWithHistory('editModal');
  body.querySelector('#sugRoleClose')?.addEventListener('click', () => closeTopModal(false));
  body.querySelector('#sugRoleCancel')?.addEventListener('click', () => closeTopModal(false));
  body.querySelector('#sugRoleApply')?.addEventListener('click', async () => {
    const byRole = new Map();
    let cnt = 0;
    body.querySelectorAll('.sug-r-chk').forEach((chk) => {
      if (!chk.checked) return;
      const idx = Number(chk.dataset.i);
      const it = sugs[idx];
      const sel = body.querySelector(`.sug-r-sel[data-i="${idx}"]`);
      const role = sel ? sel.value : it.suggestedRole;
      if (!it || !role) return;
      if (!byRole.has(role)) byRole.set(role, []);
      byRole.get(role).push({ nameJp: it.nameJp, birthYear: it.birthYear });
      cnt++;
    });
    if (!cnt) return toast('未勾選任何建議項目');
    let aceSynced = 0;
    for (const [role, items] of byRole.entries()) {
      const res = await applyBatchRoleChange(items, role);
      if (res && res.aceSynced) aceSynced += res.aceSynced;
    }
    closeTopModal(false);
    toast(`✨ 已暫存 ${cnt} 匹系統建議角色${aceSynced ? `（同步點亮👑主力×${aceSynced}）` : ''}（點下方確認更新寫入雲端）`, 2600);
  });
}

function setTextIfDiff_(el, val) {
  if (el && el.textContent !== val) el.textContent = val;
}
function setTitleIfDiff_(el, val) {
  if (el && el.title !== val) el.title = val;
}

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

function mountCullTabBtn_(pane) {
  const tabs = pane.querySelector('#mrCatTabs');
  if (!tabs) return;
  tabs.querySelectorAll('.chip:not(#mrCullTabBtn)').forEach((b) => {
    if (b.dataset.v602CullExit) return;
    b.dataset.v602CullExit = '1';
    b.addEventListener('click', () => { EXT.cullMode = false; });
  });
  let btn = tabs.querySelector('#mrCullTabBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip ${EXT.cullMode ? 'active' : ''}`;
    btn.id = 'mrCullTabBtn';
    btn.dataset.cat = 'cull';
    btn.textContent = '🧹 淘汰選擇';
    btn.addEventListener('click', () => {
      EXT.cullMode = true;
      withPausedObserver_(pane, () => renderCullViewInPane_(pane));
    });
    tabs.appendChild(btn);
  }
  if (EXT.cullMode) {
    tabs.querySelectorAll('.chip').forEach((c) => {
      const want = c.id === 'mrCullTabBtn';
      if (c.classList.contains('active') !== want) c.classList.toggle('active', want);
    });
  }
}

function renderCullViewInPane_(pane) {
  mountCullTabBtn_(pane);
  const extBar = pane.querySelector('#mrExtRoleBar');
  const batchBar = pane.querySelector('#mrBatchBar');
  const filterCard = pane.querySelector('#mrSearchInput')?.closest('.card');
  const listBox = pane.querySelector('#mrListBox');
  if (extBar && extBar.style.display !== 'none') extBar.style.display = 'none';
  if (batchBar && batchBar.style.display !== 'none') batchBar.style.display = 'none';
  if (filterCard && filterCard.style.display !== 'none') filterCard.style.display = 'none';
  if (listBox) {
    renderCullSubTab(listBox, {
      onRerender: () => withPausedObserver_(pane, () => renderCullViewInPane_(pane))
    });
  }
}

function applyMyRanchExtToDom_(pane) {
  if (!pane) return;
  mountCullTabBtn_(pane);
  const batchBar = pane.querySelector('#mrBatchBar');
  const filterCard = pane.querySelector('#mrSearchInput')?.closest('.card');
  if (EXT.cullMode) {
    renderCullViewInPane_(pane);
    return;
  }
  if (batchBar && batchBar.style.display === 'none') batchBar.style.display = '';
  if (filterCard && filterCard.style.display === 'none') filterCard.style.display = '';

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
    let rRank = 0, mRank = 0;
    if (h) {
      const effRole = getEffectiveRole(h);
      rRank = ROLE_RANK[effRole] || 0;
      mRank = MARK_RANK[getHorseMark(h, localMarks)] || 0;
      if (EXT.roleFilter === 'UNSET' && effRole) vis = false;
      else if (EXT.roleFilter !== 'ALL' && EXT.roleFilter !== 'UNSET' && effRole !== EXT.roleFilter) vis = false;
      if (vis && EXT.tierFilter !== 'ALL') {
        const eff = mergeHorseWithMaster(h, g.lookupMasterExact(h));
        const ev = evaluateFictionalHorse(eff, { strategyProfile: prof }, APP);
        if (ev.tier !== EXT.tierFilter) vis = false;
      }
    }
    if (h && cat === 'mares') {
      const retCd = calcBroodmareRetireCountdown(h, Number(APP.gameYear) || 1972, g.lookupMasterExact(h));
      const spec = formatAgeBadgeSpec(retCd.age, retCd, APP);
      const ageBdg = card.querySelector('.hc-top .badge.b-danger, .hc-top .badge.b-warn, .hc-top .badge.b-ok, .hc-top .badge[data-v602-age]');
      if (ageBdg && spec.age !== null && (ageBdg.dataset.v602Age || ageBdg.textContent.includes('歲'))) {
        ageBdg.dataset.v602Age = '1';
        setTextIfDiff_(ageBdg, spec.text);
        setTitleIfDiff_(ageBdg, spec.title);
        if (ageBdg.dataset.v602AgeStyle !== spec.styleKey) {
          ageBdg.className = 'badge';
          ageBdg.style.cssText = spec.styleCss;
          ageBdg.dataset.v602AgeStyle = spec.styleKey;
        }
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
        } else if (mSpan) {
          mSpan.remove();
        }
        let dSpan = metaRow.querySelector('.mr-need-d-bdg');
        if (mi.needsDaughter) {
          if (!dSpan) {
            dSpan = document.createElement('span');
            dSpan.className = 'badge b-warn mr-need-d-bdg';
            dSpan.textContent = '🌱缺直女延系';
            metaRow.appendChild(dSpan);
          }
          setTitleIfDiff_(dSpan, mi.title);
        } else if (dSpan) {
          dSpan.remove();
        }
      }
    }
    const nextDisp = vis ? '' : 'none';
    if (card.style.display !== nextDisp) card.style.display = nextDisp;
    if (vis) shownCnt++;
    sortable.push({ card, origIdx, rRank, mRank });
  });

  const desired = sortable.slice();
  if (EXT.roleMarkSort) {
    desired.sort((a, b) => (b.rRank - a.rRank) || (b.mRank - a.mRank) || (a.origIdx - b.origIdx));
  } else {
    desired.sort((a, b) => a.origIdx - b.origIdx);
  }
  const orderChanged = desired.some((x, i) => x.card !== cards[i]);
  if (orderChanged) {
    desired.forEach((x) => listWrap.appendChild(x.card));
  }

  const statEl = pane.querySelector('#mrExtStat');
  if (statEl) {
    const nextStat = (EXT.roleFilter !== 'ALL' || EXT.tierFilter !== 'ALL' || EXT.roleMarkSort)
      ? `篩後 ${shownCnt}/${cards.length} 匹${EXT.roleMarkSort ? '・已依角色→★細排' : ''}`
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
  bar.innerHTML = `<span class="filter-lbl">🏷️ 角色＆體質快篩：</span>
    <select id="mrExtRoleSel" class="w-auto">
      <option value="ALL">全角色</option>
      <option value="UNSET">未設角色</option>
      ${ROLE_LIST.filter(Boolean).map((r) => `<option value="${escHtml(r)}">${escHtml(ROLE_LABELS[r] || r)}</option>`).join('')}
    </select>
    <select id="mrExtTierSel" class="w-auto">
      <option value="ALL">全系統體質</option>
      <option value="KEEP">🟢必留</option>
      <option value="HOLD">🟡保底</option>
      <option value="REJECT">🔴淘汰/硬否決</option>
      <option value="UNKNOWN">⚪待填面板</option>
    </select>
    <button type="button" class="chip sm" id="mrExtRoleSort" title="依 8 大角色分群（👑王牌含舊👑主力），同角色內依 ★◎◯▲△ 由高到低細排">🏷️ 角色→★細排</button>
    <button type="button" class="btn sm gold" id="mrExtAutoSug" title="針對未設角色的自家架空馬，依系統體質一鍵預覽建議角色">✨ 依系統建議預填角色</button>
    <span class="muted" id="mrExtStat" style="font-size:11px;margin-left:auto"></span>`;
  sortBar.insertAdjacentElement('afterend', bar);

  const roleSel = bar.querySelector('#mrExtRoleSel');
  const tierSel = bar.querySelector('#mrExtTierSel');
  const sortBtn = bar.querySelector('#mrExtRoleSort');
  if (roleSel) roleSel.value = EXT.roleFilter;
  if (tierSel) tierSel.value = EXT.tierFilter;
  if (sortBtn) sortBtn.classList.toggle('active', EXT.roleMarkSort);

  roleSel?.addEventListener('change', (e) => {
    EXT.roleFilter = e.target.value;
    withPausedObserver_(pane, () => applyMyRanchExtToDom_(pane));
  });
  tierSel?.addEventListener('change', (e) => {
    EXT.tierFilter = e.target.value;
    withPausedObserver_(pane, () => applyMyRanchExtToDom_(pane));
  });
  sortBtn?.addEventListener('click', (e) => {
    EXT.roleMarkSort = !EXT.roleMarkSort;
    e.currentTarget.classList.toggle('active', EXT.roleMarkSort);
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
  EXT.roleFilter = 'ALL';
  EXT.tierFilter = 'ALL';
  EXT.roleMarkSort = false;
  EXT.cullMode = false;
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
