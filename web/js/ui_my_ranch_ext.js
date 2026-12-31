/**
 * WP10 2026 V6.0.3 — 我的牧場擴充條＋現役卡即時波次同步(消舊主力殘影)＋隨時可重調批次角色彈窗＋年齡彩色框＋淘汰分頁
 * P0 護欄：MutationObserver 全程 disconnect → 冪等寫入 → takeRecords → reconnect，絕不無窮重入。
 */
import { APP, toast, openModalWithHistory, closeTopModal } from './api.js';
import { escHtml, normKey, isAceHorse } from './engine_dict.js';
import { mergeHorseWithMaster } from './engine_params.js';
import { buildGraphIndex } from './engine_graph.js';
import { resolveActiveHorseWave } from './engine_schedule.js';
import { MARK_RANK, getHorseMark, loadLocalMarks, calcBroodmareRetireCountdown } from './engine_filter_sort.js';
import {
  ROLE_LIST, ROLE_LABELS, ROLE_RANK, loadStrategyProfile, getRoleFromNote,
  evaluateFictionalHorse, suggestRoleFromFictionalEval, isOwnHomebredHorse,
  isHistoricalMaxCapsule, buildMax79EditPatch
} from './engine_strategy.js';
import { stageRanchUpsert } from './engine_stage.js';
import { applyBatchRoleChange, saveStrategyProfileUpdate } from './ui_strategy_bar.js';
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

function findCardPair_(card, activeCat) {
  const actBtn = card.querySelector('.mr-edit, .mr-del-01, .mr-ace-01, .mr-name-btn, .mr-edit-act, .mr-brick, .mr-ace-act');
  if (actBtn && actBtn.dataset.idx !== undefined) {
    const idx = Number(actBtn.dataset.idx);
    if (activeCat === 'active') {
      const a = (APP.activeHorses || [])[idx] || null;
      if (!a) return { h: null, act: null, m01: null };
      const m01 = (APP.ranch || []).find((r) => normKey(r.nameJp) === normKey(a.nameJp) && Number(r.birthYear) === Number(a.birthYear)) || null;
      return { h: m01 || a, act: a, m01 };
    }
    const r = (APP.ranch || [])[idx] || null;
    return { h: r, act: null, m01: r };
  }
  const rSel = card.querySelector('.role-tag-sel');
  if (rSel && rSel.dataset.rkey) {
    const rk = rSel.dataset.rkey;
    if (rk.startsWith('a_')) {
      const a = (APP.activeHorses || [])[Number(rk.slice(2))] || null;
      if (!a) return { h: null, act: null, m01: null };
      const m01 = (APP.ranch || []).find((r) => normKey(r.nameJp) === normKey(a.nameJp) && Number(r.birthYear) === Number(a.birthYear)) || null;
      return { h: m01 || a, act: a, m01 };
    }
    if (rk.startsWith('r_')) {
      const r = (APP.ranch || [])[Number(rk.slice(2))] || null;
      return { h: r, act: null, m01: r };
    }
  }
  return { h: null, act: null, m01: null };
}

function getActiveMyRanchCat_(pane) {
  if (EXT.cullMode) return 'cull';
  const act = pane.querySelector('#mrCatTabs .chip.active');
  return (act && act.dataset.cat) || 'stallions';
}

export function buildSystemRoleSuggestions(horses = [], ctx = APP, opts = {}) {
  const g = buildGraphIndex(ctx);
  const prof = loadStrategyProfile(ctx);
  const includeAssigned = Boolean(opts && opts.includeAssigned);
  const includeHistorical = Boolean(opts && opts.includeHistorical);
  const onlyDiff = Boolean(opts && opts.onlyDiff);
  const out = [];
  (horses || []).forEach((h) => {
    if (!h || !h.nameJp) return;
    const curRole = getRoleFromNote(h.note);
    if (!includeAssigned && curRole) return;
    const mHit = g.lookupMasterExact(h);
    const isOwn = isOwnHomebredHorse(h, null, ctx, mHit);
    if (!includeHistorical && !isOwn) return;
    const eff = mergeHorseWithMaster(h, mHit);
    const ev = evaluateFictionalHorse(eff, { strategyProfile: prof }, ctx);
    const sug = isOwn
      ? suggestRoleFromFictionalEval(eff, ev, { strategyProfile: prof }, ctx)
      : { role: curRole || (isAceHorse(h) ? '王牌' : '備援'), reason: '史實馬（手動調整角色）' };
    if (!includeAssigned && !sug.role) return;
    const isDiff = Boolean(sug.role && curRole !== sug.role);
    if (onlyDiff && !isDiff) return;
    const isMax79 = !isOwn && isHistoricalMaxCapsule(eff, mHit, prof, ctx);
    out.push({
      horse: h, masterHit: mHit, nameJp: h.nameJp, birthYear: Number(h.birthYear) || 0, sex: h.sex || '牝',
      isOwn, isMax79, curRole, effectiveRole: getEffectiveRole(h),
      evalRes: ev, suggestedRole: sug.role || '', reason: sug.reason, isDiff
    });
  });
  return out;
}

function openSuggestRolesModal_(pane) {
  const body = document.getElementById('editModalBody');
  if (!body) return;
  const cat = getActiveMyRanchCat_(pane);
  const getPool = () => {
    const ranch = APP.ranch || [];
    if (cat === 'stallions') return ranch.filter((h) => h.sex === '牡' && h.ranchStatus === '在籍中');
    if (cat === 'mares') return ranch.filter((h) => h.sex === '牝' && h.ranchStatus === '在籍中');
    if (cat === 'foals01') return ranch.filter((h) => h.ranchStatus === '幼駒');
    if (cat === 'active') {
      return (APP.activeHorses || []).filter((a) => !String(a.role || '').includes('已退役')).map((a) => (
        ranch.find((r) => normKey(r.nameJp) === normKey(a.nameJp) && Number(r.birthYear) === Number(a.birthYear)) || a
      ));
    }
    return ranch.filter((h) => ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus));
  };

  const initUnset = buildSystemRoleSuggestions(getPool(), APP, { includeAssigned: false, includeHistorical: false });
  const st = {
    mode: initUnset.length > 0 ? 'UNSET' : 'ALL',
    includeHist: false,
    checked: new Set(),
    draftRoles: new Map()
  };
  const hKey = (it) => `${normKey(it.nameJp)}_${it.birthYear}`;

  const seedForMode = (items) => {
    st.checked.clear();
    st.draftRoles.clear();
    items.forEach((it) => {
      const k = hKey(it);
      if (st.mode === 'UNSET') {
        st.draftRoles.set(k, it.suggestedRole);
        if (it.suggestedRole) st.checked.add(k);
      } else if (st.mode === 'DIFF') {
        st.draftRoles.set(k, it.suggestedRole || it.curRole);
        if (it.isDiff) st.checked.add(k);
      } else {
        st.draftRoles.set(k, it.curRole || it.suggestedRole || '');
      }
    });
  };

  const getRows = () => buildSystemRoleSuggestions(getPool(), APP, {
    includeAssigned: st.mode !== 'UNSET',
    includeHistorical: st.includeHist,
    onlyDiff: st.mode === 'DIFF'
  });

  seedForMode(getRows());

  const renderModal = () => {
    const rows = getRows();
    const livePool = getPool();
    const unsetCnt = buildSystemRoleSuggestions(livePool, APP, { includeAssigned: false, includeHistorical: st.includeHist }).length;
    const allCnt = buildSystemRoleSuggestions(livePool, APP, { includeAssigned: true, includeHistorical: st.includeHist }).length;
    const diffCnt = buildSystemRoleSuggestions(livePool, APP, { includeAssigned: true, includeHistorical: st.includeHist, onlyDiff: true }).length;
    const histRows = rows.filter((it) => !it.isOwn);
    const chkHistCnt = histRows.filter((it) => st.checked.has(hKey(it))).length;

    body.innerHTML = `<div class="card-hd">
      <div class="card-title">✨ 批次調整角色與系統體質建議（隨時可重調）</div>
      <button type="button" class="btn sm" id="sugRoleClose">✕</button>
    </div>
    <div class="ctl-row" style="margin-bottom:6px;gap:5px">
      <button type="button" class="chip sm sug-mode ${st.mode === 'ALL' ? 'active' : ''}" data-md="ALL">📋 全部馬匹 (${allCnt})</button>
      <button type="button" class="chip sm sug-mode ${st.mode === 'UNSET' ? 'active' : ''}" data-md="UNSET">🆕 僅未設角色 (${unsetCnt})</button>
      <button type="button" class="chip sm sug-mode ${st.mode === 'DIFF' ? 'active' : ''}" data-md="DIFF">⚡ 與系統建議不同 (${diffCnt})</button>
      <label class="chk-lbl"><input type="checkbox" id="sugIncHist" ${st.includeHist ? 'checked' : ''} class="w-auto">含史實馬</label>
      <button type="button" class="btn sm" id="sugSelAllHist" title="勾選目前列表所有史實馬（方便一鍵魔改79/S+）">☑️ 全選史實馬</button>
      <button type="button" class="btn sm gold" id="sugBatchMax79" ${chkHistCnt ? '' : 'disabled'} title="將已勾選史實馬一鍵改為 SP:79 / 全S+（純繁保原成長型、未退役競技幼駒補鍋底；自動保護架空馬）">⚡ 勾選改為魔改79/S+${chkHistCnt ? ` (${chkHistCnt})` : ''}</button>
      <button type="button" class="btn sm warn" id="sugApplySysDiff" title="將與系統建議不同的架空馬填入建議角色並勾選">⚡ 套系統建議</button>
      <button type="button" class="btn sm" id="sugClrAll">✕ 取消全選</button>
    </div>
    <div class="muted" style="font-size:11px;margin-bottom:7px">改動任一匹馬的「調整為」下拉會自動打勾；設為 👑王牌 自動亮主力、改設非王牌自動卸除舊主力，按確認後統一進底部待存條！</div>
    ${rows.length ? `<div class="tbl-wrap" style="max-height:360px;overflow-y:auto"><table>
      <thead><tr><th style="width:28px;text-align:center">☑</th><th>馬名</th><th>目前</th><th>體質評估</th><th>調整為</th><th>系統建議與理由</th></tr></thead>
      <tbody>${rows.map((it) => {
        const k = hKey(it);
        const curSel = st.draftRoles.has(k) ? st.draftRoles.get(k) : (it.curRole || '');
        const chk = st.checked.has(k);
        const tierCls = it.evalRes.tier === 'KEEP' ? 'b-fict-keep' : (it.evalRes.tier === 'HOLD' ? 'b-fict-hold' : (it.evalRes.tier === 'REJECT' ? 'b-fict-reject' : 'b-muted'));
        return `<tr>
          <td style="text-align:center"><input type="checkbox" class="sug-r-chk w-auto" data-hk="${escHtml(k)}" ${chk ? 'checked' : ''}></td>
          <td><strong>${escHtml(it.nameJp)}</strong> <span class="muted" style="font-size:10.5px">${it.birthYear}${it.sex}${it.isOwn ? '' : '・史實'}</span></td>
          <td style="white-space:nowrap">${it.curRole ? `<span class="badge b-purple" style="font-size:10px">${escHtml(ROLE_LABELS[it.curRole] || it.curRole)}</span>` : '<span class="muted" style="font-size:10.5px">未設</span>'}</td>
          <td><span class="badge ${tierCls}">${escHtml(it.evalRes.label)}</span> <span class="muted" style="font-size:10px">${escHtml(it.evalRes.compactSummary)}</span></td>
          <td><select class="reg-sel sug-r-sel" data-hk="${escHtml(k)}"><option value="" ${curSel === '' ? 'selected' : ''}>清除角色</option>${ROLE_LIST.filter(Boolean).map((r) => `<option value="${escHtml(r)}" ${r === curSel ? 'selected' : ''}>${escHtml(ROLE_LABELS[r] || r)}</option>`).join('')}</select></td>
          <td class="muted" style="font-size:10.5px">${!it.isOwn ? (it.isMax79 ? '<span class="badge b-ace" style="font-size:9.5px;margin-right:4px">⚡已79/S+</span>' : `<button type="button" class="btn sm gold sug-one-max79" data-hk="${escHtml(k)}" style="padding:1px 5px;font-size:10px;margin-right:4px" title="一鍵改為 SP:79 / 全S+（純繁保原成長型、未退役幼駒補鍋底）">⚡79/S+</button>`) : ''}${it.suggestedRole ? `<b>${escHtml(ROLE_LABELS[it.suggestedRole] || it.suggestedRole)}</b>：` : ''}${escHtml(it.reason)}</td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>
    <div class="ctl-row" style="margin-top:9px;justify-content:flex-end">
      <button type="button" class="btn sm" id="sugRoleCancel">取消</button>
      <button type="button" class="btn sm success" id="sugRoleApply" ${st.checked.size ? '' : 'disabled'}>✅ 暫存已勾選變更 (${st.checked.size})</button>
    </div>` : `<div class="prog-box">此篩選條件下無馬匹（可切換上方「📋 全部馬匹」或勾選「含史實馬」隨時調整）。</div>
    <div class="ctl-row" style="margin-top:8px;justify-content:flex-end"><button type="button" class="btn sm" id="sugRoleCancel">關閉</button></div>`}`;

    const syncApplyBtn = () => {
      const btn = body.querySelector('#sugRoleApply');
      if (btn) { btn.disabled = st.checked.size === 0; btn.textContent = `✅ 暫存已勾選變更 (${st.checked.size})`; }
      const mBtn = body.querySelector('#sugBatchMax79');
      const hc = rows.filter((it) => !it.isOwn && st.checked.has(hKey(it))).length;
      if (mBtn) { mBtn.disabled = hc === 0; mBtn.textContent = `⚡ 勾選改為魔改79/S+${hc ? ` (${hc})` : ''}`; }
    };
    const stageMax79ForItems = (targets) => {
      let okCnt = 0, potCnt = 0, skipCnt = 0;
      targets.forEach((it) => {
        if (!it || it.isOwn) { skipCnt++; return; }
        const patched = buildMax79EditPatch(it.horse, { masterHit: it.masterHit, includePotBottom: true }, APP);
        if (!patched.ok) { skipCnt++; return; }
        stageRanchUpsert(patched.horse, { nameJp: it.nameJp, birthYear: it.birthYear }, 'buy', APP);
        okCnt++;
        if (patched.addedPotBottom) potCnt++;
      });
      if (!okCnt) return toast('⚠️ 無可魔改之史實馬（PS5 自家架空馬自動保護不修改）');
      toast(`⚡ 已暫存 ${okCnt} 匹魔改 79/S+${potCnt ? `（含 ${potCnt} 匹未退役競技馬補鍋底）` : ''}${skipCnt ? `・略過 ${skipCnt} 匹架空馬` : ''}（點底部確認更新寫入）`, 3200);
      renderModal();
    };
    body.querySelector('#sugRoleClose')?.addEventListener('click', () => closeTopModal(false));
    body.querySelector('#sugRoleCancel')?.addEventListener('click', () => closeTopModal(false));
    body.querySelectorAll('.sug-mode').forEach((b) => b.addEventListener('click', () => {
      st.mode = b.dataset.md;
      seedForMode(getRows());
      renderModal();
    }));
    body.querySelector('#sugIncHist')?.addEventListener('change', (e) => {
      st.includeHist = e.target.checked;
      seedForMode(getRows());
      renderModal();
    });
    body.querySelector('#sugApplySysDiff')?.addEventListener('click', () => {
      let n = 0;
      rows.forEach((it) => {
        if (!it.isOwn || !it.suggestedRole || it.curRole === it.suggestedRole) return;
        const k = hKey(it);
        st.draftRoles.set(k, it.suggestedRole);
        st.checked.add(k);
        n++;
      });
      toast(n ? `⚡ 已套用並勾選 ${n} 匹系統建議差異列` : '所有架空馬皆已符合系統建議');
      renderModal();
    });
    body.querySelector('#sugSelAllHist')?.addEventListener('click', () => {
      if (!st.includeHist) { st.includeHist = true; }
      const curRows = getRows();
      let n = 0;
      curRows.forEach((it) => { if (!it.isOwn) { st.checked.add(hKey(it)); n++; } });
      toast(n ? `☑️ 已勾選 ${n} 匹史實馬` : '此頁無史實馬可勾選');
      renderModal();
    });
    body.querySelector('#sugBatchMax79')?.addEventListener('click', () => {
      const targets = rows.filter((it) => st.checked.has(hKey(it)));
      stageMax79ForItems(targets);
    });
    body.querySelectorAll('.sug-one-max79').forEach((b) => b.addEventListener('click', () => {
      const hit = rows.find((it) => hKey(it) === b.dataset.hk);
      if (hit) stageMax79ForItems([hit]);
    }));
    body.querySelector('#sugClrAll')?.addEventListener('click', () => { st.checked.clear(); renderModal(); });
    body.querySelectorAll('.sug-r-chk').forEach((chk) => chk.addEventListener('change', () => {
      if (chk.checked) st.checked.add(chk.dataset.hk); else st.checked.delete(chk.dataset.hk);
      syncApplyBtn();
    }));
    body.querySelectorAll('.sug-r-sel').forEach((sel) => sel.addEventListener('change', () => {
      const k = sel.dataset.hk;
      st.draftRoles.set(k, sel.value);
      st.checked.add(k);
      const chk = body.querySelector(`.sug-r-chk[data-hk="${k}"]`);
      if (chk) chk.checked = true;
      syncApplyBtn();
    }));
    body.querySelector('#sugRoleApply')?.addEventListener('click', async () => {
      const byRole = new Map();
      const rowMap = new Map(rows.map((it) => [hKey(it), it]));
      let cnt = 0;
      st.checked.forEach((k) => {
        const it = rowMap.get(k);
        if (!it) return;
        const role = st.draftRoles.has(k) ? st.draftRoles.get(k) : (it.curRole || '');
        if (!byRole.has(role)) byRole.set(role, []);
        byRole.get(role).push({ nameJp: it.nameJp, birthYear: it.birthYear });
        cnt++;
      });
      if (!cnt) return toast('未勾選任何變更項目');
      let aceSynced = 0, aceCleared = 0;
      for (const [role, items] of byRole.entries()) {
        const res = await applyBatchRoleChange(items, role);
        if (res && res.aceSynced) aceSynced += res.aceSynced;
        if (res && res.aceCleared) aceCleared += res.aceCleared;
      }
      closeTopModal(false);
      const extra = [aceSynced ? `點亮👑×${aceSynced}` : '', aceCleared ? `卸除舊👑×${aceCleared}` : ''].filter(Boolean).join('・');
      toast(`✨ 已暫存 ${cnt} 匹角色調整${extra ? `（${extra}）` : ''}（請點底部「💾 確認更新」寫入雲端）`, 3200);
    });
  };

  renderModal();
  openModalWithHistory('editModal');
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

function syncActiveCardWaveBadge_(card, act, m01) {
  if (!card || !act) return;
  const wInfo = resolveActiveHorseWave(act, m01, APP);
  const metaRow = card.querySelector('.hc-meta');
  const roleBadge = metaRow && metaRow.querySelector(':scope > .badge:first-child');
  if (roleBadge) {
    const clsMap = { 1: 'b-ace', 2: 'b-sp', 3: 'b-muted', 4: 'b-danger', 5: 'b-ok', 9: 'b-muted' };
    const nextCls = `badge ${clsMap[wInfo.wave] || 'b-muted'}`;
    const nextTxt = wInfo.retired ? `🎓${act.role}` : `⚡${wInfo.label}`;
    setTextIfDiff_(roleBadge, nextTxt);
    setTitleIfDiff_(roleBadge, '排程波次（即時跟隨角色與★◎◯▲△細排；例外請至 05 排程頁覆寫）');
    if (roleBadge.className !== nextCls) roleBadge.className = nextCls;
  }
  const hasExplicitAce = Boolean(
    isAceHorse(m01) || (act && String(act.note || '').includes('[👑主力]')) || (!m01 && isAceHorse(act))
  );
  if (card.classList.contains('ace-card') !== hasExplicitAce) {
    card.classList.toggle('ace-card', hasExplicitAce);
  }
}


const ABCD_META_ = [
  ['A', 'JP親#1 (A分家)'],
  ['B', 'US親#2 (B分家)'],
  ['C', 'EU親#3 (C分家)'],
  ['D', '本家不升親 (D)']
];

export function toggleHorseBranchAnchor(horseName, branchKey, ctx = APP) {
  const nm = String(horseName || '').trim(), nk = normKey(nm);
  if (!nk || !['A', 'B', 'C', 'D'].includes(branchKey)) return null;
  const prof = loadStrategyProfile(ctx);
  const nextBranches = {};
  ['A', 'B', 'C', 'D'].forEach((bk) => {
    const b = (prof.branches && prof.branches[bk]) || { region: bk === 'A' ? 'JP' : (bk === 'B' ? 'US' : (bk === 'C' ? 'EU' : 'ALL')), label: bk, anchors: [] };
    nextBranches[bk] = { region: b.region, label: b.label, anchors: Array.isArray(b.anchors) ? b.anchors.slice() : [] };
  });
  const list = nextBranches[branchKey].anchors;
  const had = list.some((x) => normKey(x) === nk);
  nextBranches[branchKey].anchors = had ? list.filter((x) => normKey(x) !== nk) : [...list, nm];
  return { branches: nextBranches, added: !had, branchKey, horseName: nm };
}

function syncStallionAbcdBar_(card, horse, prof) {
  if (!card || !horse || horse.sex !== '牡' || !horse.nameJp) return;
  const actions = card.querySelector('.hc-actions');
  if (!actions) return;
  const nk = normKey(horse.nameJp);
  const activeFlags = ABCD_META_.map(([bk]) => {
    const arr = (prof && prof.branches && prof.branches[bk] && prof.branches[bk].anchors) || [];
    return arr.some((x) => normKey(x) === nk) ? '1' : '0';
  }).join('');
  let bar = actions.querySelector('.abcd-bar');
  if (!bar) {
    bar = document.createElement('span');
    bar.className = 'abcd-bar';
    bar.innerHTML = `<span class="abcd-lbl" title="一鍵點亮 3+1 分家錨點（暫存至待存條寫入 08 表）">3+1:</span>${ABCD_META_.map(([bk, tip]) => `<button type="button" class="abcd-btn abcd-${bk.toLowerCase()}" data-bk="${bk}" title="點亮/取消 ${escHtml(tip)}">${bk}</button>`).join('')}`;
    bar.querySelectorAll('.abcd-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = toggleHorseBranchAnchor(horse.nameJp, btn.dataset.bk, APP);
        if (!res) return;
        await saveStrategyProfileUpdate({ branches: res.branches });
      });
    });
    actions.appendChild(bar);
  }
  if (bar.dataset.abcdSig !== activeFlags) {
    bar.dataset.abcdSig = activeFlags;
    bar.querySelectorAll('.abcd-btn').forEach((btn, i) => {
      const wantOn = activeFlags[i] === '1';
      if (btn.classList.contains('on') !== wantOn) btn.classList.toggle('on', wantOn);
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
    const { h, act, m01 } = findCardPair_(card, cat);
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
    if (cat === 'active' && act) {
      syncActiveCardWaveBadge_(card, act, m01);
    }
    if (h && h.sex === '牡' && (cat === 'stallions' || cat === 'active' || cat === 'foals01')) {
      syncStallionAbcdBar_(card, h, prof);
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
    <button type="button" class="btn sm gold" id="mrExtAutoSug" title="開啟批次角色調整總表（隨時可重調全頁馬匹與套用系統體質建議）">✨ 批次調整角色</button>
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
