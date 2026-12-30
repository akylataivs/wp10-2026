/**
 * WP10 2026 V5.9.3 — 我的牧場擴充條 (ui_my_ranch_ext.js)
 * 零風險無侵入掛載於 #pane-myranch：
 * 1. 角色快篩（全角色 / 未設角色 / 8大角色）＋ 系統三燈快篩（🟢必留 / 🟡保底 / 🔴淘汰 / ⚪待填）
 * 2. 「🏷️ 角色→★細排」一鍵同類分群細排（王牌→備援→副系→獨苗→建系→洗血→珍藏→清倉，同類內依 ★◎◯▲△ 排序）
 * 3. 「✨ 依系統建議預填角色」預覽彈窗（針對未設角色自家架空馬一鍵建議 備援/珍藏/清倉，確認後進 V5.8 暫存列）
 */
import { APP, toast, openModalWithHistory, closeTopModal } from './api.js';
import { escHtml, normKey } from './engine_dict.js';
import { mergeHorseWithMaster } from './engine_params.js';
import { buildGraphIndex } from './engine_graph.js';
import { MARK_RANK, getHorseMark, loadLocalMarks } from './engine_filter_sort.js';
import {
  ROLE_LIST, ROLE_LABELS, ROLE_RANK, loadStrategyProfile, getRoleFromNote,
  evaluateFictionalHorse, suggestRoleFromFictionalEval, isOwnHomebredHorse
} from './engine_strategy.js';
import { applyBatchRoleChange } from './ui_strategy_bar.js';
import { buildMareMeritMap } from './engine_ai_pack.js';

const EXT = {
  roleFilter: 'ALL',
  tierFilter: 'ALL',
  roleMarkSort: false,
  inited: false,
  applying: false
};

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
    if (getRoleFromNote(h.note)) return; // 已有角色不覆蓋
    const mHit = g.lookupMasterExact(h);
    if (!isOwnHomebredHorse(h, null, ctx, mHit)) return; // 僅針對自家架空馬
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

function applyMyRanchExtToDom_(pane) {
  if (!pane || EXT.applying) return;
  const cat = getActiveMyRanchCat_(pane);
  const supported = ['stallions', 'mares', 'active', 'foals01'].includes(cat);
  const extBar = pane.querySelector('#mrExtRoleBar');
  if (extBar) extBar.style.display = supported ? 'flex' : 'none';
  if (!supported) return;

  const listWrap = pane.querySelector('#mrListBox .horse-card-list');
  if (!listWrap) return;
  const cards = Array.from(listWrap.querySelectorAll(':scope > .horse-card'));
  if (!cards.length) return;

  EXT.applying = true;
  try {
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
        const role = getRoleFromNote(h.note);
        rRank = ROLE_RANK[role] || 0;
        mRank = MARK_RANK[getHorseMark(h, localMarks)] || 0;
        if (EXT.roleFilter === 'UNSET' && role) vis = false;
        else if (EXT.roleFilter !== 'ALL' && EXT.roleFilter !== 'UNSET' && role !== EXT.roleFilter) vis = false;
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
            if (!mSpan) { mSpan = document.createElement('span'); mSpan.className = 'badge b-ace mr-merit-bdg'; metaRow.appendChild(mSpan); }
            mSpan.textContent = mi.badgeText;
            mSpan.title = mi.title;
          } else if (mSpan) mSpan.remove();
          let dSpan = metaRow.querySelector('.mr-need-d-bdg');
          if (mi.needsDaughter) {
            if (!dSpan) { dSpan = document.createElement('span'); dSpan.className = 'badge b-warn mr-need-d-bdg'; dSpan.textContent = '🌱缺直女延系'; metaRow.appendChild(dSpan); }
            dSpan.title = mi.title;
          } else if (dSpan) dSpan.remove();
        }
      }
      card.style.display = vis ? '' : 'none';
      if (vis) shownCnt++;
      sortable.push({ card, origIdx, rRank, mRank });
    });

    if (EXT.roleMarkSort) {
      sortable.sort((a, b) => (b.rRank - a.rRank) || (b.mRank - a.mRank) || (a.origIdx - b.origIdx));
      sortable.forEach((x) => listWrap.appendChild(x.card));
    } else if (sortable.some((x, i) => x.origIdx !== i)) {
      sortable.sort((a, b) => a.origIdx - b.origIdx);
      sortable.forEach((x) => listWrap.appendChild(x.card));
    }

    const statEl = pane.querySelector('#mrExtStat');
    if (statEl) {
      statEl.textContent = (EXT.roleFilter !== 'ALL' || EXT.tierFilter !== 'ALL' || EXT.roleMarkSort)
        ? `篩後 ${shownCnt}/${cards.length} 匹${EXT.roleMarkSort ? '・已依角色→★細排' : ''}`
        : '';
    }
  } finally {
    EXT.applying = false;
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
    <button type="button" class="chip sm" id="mrExtRoleSort" title="依 8 大角色分群，同角色內依 ★◎◯▲△ 由高到低細排">🏷️ 角色→★細排</button>
    <button type="button" class="btn sm gold" id="mrExtAutoSug" title="針對未設角色的自家架空馬，依系統體質一鍵預覽建議角色">✨ 依系統建議預填角色</button>
    <span class="muted" id="mrExtStat" style="font-size:11px;margin-left:auto"></span>`;
  sortBar.insertAdjacentElement('afterend', bar);

  bar.querySelector('#mrExtRoleSel')?.addEventListener('change', (e) => { EXT.roleFilter = e.target.value; applyMyRanchExtToDom_(pane); });
  bar.querySelector('#mrExtTierSel')?.addEventListener('change', (e) => { EXT.tierFilter = e.target.value; applyMyRanchExtToDom_(pane); });
  bar.querySelector('#mrExtRoleSort')?.addEventListener('click', (e) => {
    EXT.roleMarkSort = !EXT.roleMarkSort;
    e.currentTarget.classList.toggle('active', EXT.roleMarkSort);
    applyMyRanchExtToDom_(pane);
  });
  bar.querySelector('#mrExtAutoSug')?.addEventListener('click', () => openSuggestRolesModal_(pane));
}

export function initMyRanchExt() {
  if (EXT.inited || typeof document === 'undefined') return;
  EXT.inited = true;
  const pane = document.getElementById('pane-myranch');
  if (!pane) return;
  mountMyRanchExtBar_(pane);
  applyMyRanchExtToDom_(pane);
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => {
      if (EXT.applying) return;
      mountMyRanchExtBar_(pane);
      applyMyRanchExtToDom_(pane);
    }).observe(pane, { childList: true, subtree: true });
  }
}
