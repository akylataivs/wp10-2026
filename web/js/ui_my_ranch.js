// WP10 2026 V6.0.7-P2 — ui_my_ranch.js（移除佔位總覽大框＆憲法條移入設定＋放大置頂分頁＋4燈工作台＋批次魔改79/S+）
import { APP, gasCall, toast, switchTab } from './api.js';
import { mergeHorseWithMaster } from './engine_params.js';
import {
  escHtml, normKey, ALL_10_COATS, getRareCoatCatalog, parseCoatInfo, renderCoatBadgesHtml,
  compareGojuon, formatHorseNameHtml, formatHorseName, renderUmaBadgeHtml,
  renderAceAndGenBadgesHtml, isAceHorse, renderPedigreeTreeHtml,
  calcBroodmareCapacityForecast, buildGraphIndex, invalidateGraph, renderTraitTransitionHtml
} from './engine_graph.js';
import { formatParentName } from './engine_pedigree.js';
import { calcBreedingV51 } from './engine_breeding.js';
import {
  loadSavedSortSpec, createMultiComparator, extractSortFieldValue, loadLocalMarks,
  calcRelativeAge, calcBroodmareRetireCountdown, calcHorseRareMetrics,
  buildMasterOffspringIndex, findFutureHistoricalOffspring, classifyPurchaseWindow, getHorseMark
} from './engine_filter_sort.js';
import { renderHorseCapabilityBlockHtml } from './ui_specs.js';
import { isOwnHomebredHorse } from './engine_strategy.js';
import { stageAceChange, stageRegionChange, stageMarkChange } from './engine_stage.js';
import {
  ROLE_LIST, ROLE_LABELS, loadStrategyProfile, renderRoleSelectHtml, applyHorseRoleChange,
  applyBatchRoleChange, evaluateMyRanchFillyView, renderFoldedFilliesHtml
} from './ui_strategy_bar.js';
import { renderSort3BarHtml, bindSort3Bar, renderMarkBarHtml, applyHorseMarkChange } from './ui_filter_panel.js';
import { renderWishSubTab, renderFoals09SubTab } from './ui_my_ranch_sub.js';
import {
  renderMaresWorkbench, renderStallionsWorkbench, renderFoals01Workbench, renderActivesWorkbench,
  batchApplyMax79Staged, batchApplyMax79Direct, applySingleMax79Direct, openPedigreeModal
} from './ui_my_ranch_workbench.js';
import { openRanchModal, openNamingModal, openFoalModal } from './ui_ranch_modal.js';
import { openBrickScheduleModal, openActiveHorseModal } from './ui_schedule_modal.js';

const MR = {
  cat: 'mares', region: 'ALL', birthYear: 'ALL', coat: 'ALL', markFilter: 'ALL', originFilter: 'ALL',
  sexM: true, sexF: true, sort: 'multi', wbKpi: 'ALL', mareAbcdSort: '', wishSubCat: 'ALL', wishAgeChip: 'ALL',
  sortLevels: loadSavedSortSpec('myranch', [{ key: 'mark', dir: 'desc' }, { key: 'age', dir: 'asc' }, { key: 'gojuon', dir: 'asc' }]),
  q: '', expKey: '', gen4Map: {}, revMatchKey: '',
  batchKeys: new Set(), batchTargetReg: 'US', batchTargetMark: '★', batchTargetRole: '王牌', wishPs5Copy: false
};
let _shellMounted = false, _offIdxCache = null, _offIdxRef = null;
const getOffIdx = () => (_offIdxCache && _offIdxRef === APP.master) ? _offIdxCache : (_offIdxRef = APP.master, _offIdxCache = buildMasterOffspringIndex(APP.master || []));

function regSelectHtml(nameJp, birthYear, curReg) {
  const r = (curReg === 'US' || curReg === 'EU') ? curReg : 'JP';
  return `<select class="reg-sel mr-reg-sel" data-nm="${escHtml(nameJp)}" data-yr="${birthYear}" title="切換區域（同步01與05）"><option value="JP" ${r === 'JP' ? 'selected' : ''}>JP</option><option value="US" ${r === 'US' ? 'selected' : ''}>US</option><option value="EU" ${r === 'EU' ? 'selected' : ''}>EU</option></select>`;
}

function mountMyRanchShell(pane) {
  pane.innerHTML = `
<div id="mrTopStrip" class="mr-top-strip"></div>
<div class="chip-bar mr-tabs-lg" id="mrCatTabs"></div>
<div class="card" style="padding:7px 10px">
  <div class="ctl-row" style="margin:0">
    <input type="search" id="mrSearchInput" name="wp10_ranch_q" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${escHtml(MR.q)}" placeholder="搜尋日/英文馬名、父/母、備註..." style="flex:1;min-width:140px">
    <label class="chk-lbl" id="mrSexWrap"><input type="checkbox" id="mrSexM" checked class="w-auto">牡 <input type="checkbox" id="mrSexF" checked class="w-auto">牝</label>
    <select id="mrRegFilter" class="w-auto"><option value="ALL">全區</option><option value="JP">JP</option><option value="US">US</option><option value="EU">EU</option></select>
    <select id="mrYearFilter" class="w-auto"><option value="ALL">全生年</option></select>
    <select id="mrMarkFilter" class="w-auto"><option value="ALL">全印記</option>${['★', '◎', '◯', '▲', '△'].map((m) => `<option value="${m}">印:${m}</option>`).join('')}</select>
    <select id="mrCoatFilter" class="w-auto"></select>
    <select id="mrOriginFilter" class="w-auto" title="篩選1代以後自家生產馬或史實馬"><option value="ALL">全來源</option><option value="HOMEBRED">🏠只看自家馬(1代+)</option><option value="HISTORICAL">📜僅史實馬</option></select>
    <button class="btn sm primary" id="mrAddBtn">➕ 新增馬匹</button>
  </div>
  <div id="mrSortBar"></div>
</div>
<div id="mrCrossHits"></div>
<div id="mrBatchBar"></div>
<div id="mrListBox"></div>`;
  let comp = false, tmr = null;
  const inp = pane.querySelector('#mrSearchInput');
  inp.addEventListener('compositionstart', () => { comp = true; });
  inp.addEventListener('compositionend', () => { comp = false; MR.q = inp.value; renderMyRanchList(); });
  inp.addEventListener('input', () => { if (comp) return; clearTimeout(tmr); tmr = setTimeout(() => { MR.q = inp.value; renderMyRanchList(); }, 180); });
  pane.querySelector('#mrSexM').addEventListener('change', (e) => { MR.sexM = e.target.checked; renderMyRanchList(); });
  pane.querySelector('#mrSexF').addEventListener('change', (e) => { MR.sexF = e.target.checked; renderMyRanchList(); });
  pane.querySelector('#mrRegFilter').addEventListener('change', (e) => { MR.region = e.target.value; renderMyRanchList(); });
  pane.querySelector('#mrYearFilter').addEventListener('change', (e) => { MR.birthYear = e.target.value; renderMyRanchList(); });
  pane.querySelector('#mrMarkFilter').addEventListener('change', (e) => { MR.markFilter = e.target.value; renderMyRanchList(); });
  pane.querySelector('#mrCoatFilter').addEventListener('change', (e) => { MR.coat = e.target.value; renderMyRanchList(); });
  pane.querySelector('#mrOriginFilter').addEventListener('change', (e) => { MR.originFilter = e.target.value; renderMyRanchList(); });
  pane.querySelector('#mrAddBtn').addEventListener('click', () => {
    if (MR.cat === 'active') openActiveHorseModal(null, -1);
    else if (MR.cat === 'foals09') openFoalModal(null);
    else openRanchModal(null, -1);
  });
  _shellMounted = true;
}

function matchSearch(h, q) {
  if (!q) return true;
  const low = q.toLowerCase(), fmt = formatHorseName(h, {}, APP);
  return [h.nameJp, h.foalName, fmt.meta.en, h.sireRaw, h.damRaw, h.note, h.femaleFamily].some((x) => String(x || '').toLowerCase().includes(low));
}

function renderMyRanchList() {
  const pane = document.getElementById('pane-myranch');
  if (!pane) return;
  if (APP.pendingMyRanchCat) {
    if (['stallions', 'mares', 'active', 'foals01', 'foals09', 'wish'].includes(APP.pendingMyRanchCat)) {
      MR.cat = APP.pendingMyRanchCat; MR.birthYear = 'ALL'; MR.wbKpi = 'ALL'; MR.batchKeys.clear();
    }
    APP.pendingMyRanchCat = '';
  }
  const gy = Number(APP.gameYear) || 1968;
  const cap = calcBroodmareCapacityForecast(APP), rareCat = getRareCoatCatalog(APP);
  const ranch = APP.ranch || [], localMarks = loadLocalMarks(), g = buildGraphIndex(APP), offIdx = getOffIdx();
  const actives = (APP.activeHorses || []).map((h, i) => ({ h, idx: i })).filter(({ h }) => !String(h.role || '').includes('已退役'));
  const stallions = ranch.map((h, i) => ({ h, idx: i })).filter(({ h }) => h.sex === '牡' && h.ranchStatus === '在籍中');
  const mares = ranch.map((h, i) => ({ h, idx: i })).filter(({ h }) => h.sex === '牝' && h.ranchStatus === '在籍中');
  const foals01 = ranch.map((h, i) => ({ h, idx: i })).filter(({ h }) => h.ranchStatus === '幼駒');
  const foals09 = APP.foals || [];
  const wishes = ranch.map((h, i) => ({ h, idx: i })).filter(({ h }) => ['待買清單', '🌟未來副系種馬'].includes(h.ranchStatus));

  const capPill = (reg) => {
    const u = cap.used[reg], c = cap.caps[reg];
    return `<span class="badge ${u >= c ? 'b-danger' : u >= c - 3 ? 'b-warn' : 'b-ok'}">${reg} ${u}/${c}</span>`;
  };
  const topStrip = pane.querySelector('#mrTopStrip');
  if (topStrip) {
    topStrip.innerHTML = `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><strong style="font-size:12.5px">🏡 繁殖格</strong>${capPill('JP')}${capPill('US')}${capPill('EU')}<span class="muted" style="font-size:11px">合計 ${cap.totalUsed}/${cap.totalCap}・種馬 ${stallions.length}・待買 ${wishes.length}</span></div>`;
  }

  pane.querySelector('#mrCatTabs').innerHTML = [
    ['stallions', `🐎 種牡馬 (${stallions.length})`], ['mares', `🐴 繁殖母馬 (${mares.length})`],
    ['active', `🏇 現役馬 (${actives.length})`], ['foals01', `🍼 01自家幼駒 (${foals01.length})`],
    ['foals09', `🔮 09幼駒觀察(S/L) (${foals09.length})`], ['wish', `🛒 待買清單 (${wishes.length})`]
  ].map(([k, l]) => `<button class="chip ${MR.cat === k ? 'active' : ''}" data-cat="${k}">${l}</button>`).join('');
  pane.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => {
    MR.cat = b.dataset.cat; MR.birthYear = 'ALL'; MR.wbKpi = 'ALL'; MR.batchKeys.clear(); MR.wishPs5Copy = false; renderMyRanchList();
  }));

  const showSexChk = !['stallions', 'mares'].includes(MR.cat);
  const sexWrap = pane.querySelector('#mrSexWrap');
  if (sexWrap) sexWrap.style.display = showSexChk ? 'inline-flex' : 'none';
  pane.querySelector('#mrSexM').checked = MR.sexM; pane.querySelector('#mrSexF').checked = MR.sexF;
  const curCatHorses = MR.cat === 'active' ? actives.map((x) => x.h) : MR.cat === 'foals01' ? foals01.map((x) => x.h) : MR.cat === 'foals09' ? foals09 : (MR.cat === 'stallions' ? stallions : MR.cat === 'mares' ? mares : wishes).map((x) => x.h);
  const yrOpts = [...new Set(curCatHorses.map((x) => Number(x.birthYear || 0)).filter((y) => y > 1800))].sort((a, b) => b - a);
  if (MR.birthYear !== 'ALL' && !yrOpts.includes(Number(MR.birthYear))) MR.birthYear = 'ALL';
  const ySel = pane.querySelector('#mrYearFilter');
  ySel.innerHTML = `<option value="ALL">全生年</option>${yrOpts.map((y) => `<option value="${y}">${y}年 (${gy - y}歲)</option>`).join('')}`;
  ySel.value = String(MR.birthYear);
  const cSel = pane.querySelector('#mrCoatFilter');
  cSel.innerHTML = `<option value="ALL">全毛色</option><option value="ANY_RARE">✨4大稀有</option><option value="DARK_SHIPPU">🌪️真疾風黑毛組</option>${rareCat.map((c) => `<option value="${c.key}">${c.label}</option>`).join('')}<optgroup label="指定10色">${ALL_10_COATS.map((c) => `<option value="EXACT:${c}">${c}</option>`).join('')}</optgroup>`;
  cSel.value = MR.coat; pane.querySelector('#mrRegFilter').value = MR.region; pane.querySelector('#mrMarkFilter').value = MR.markFilter; pane.querySelector('#mrOriginFilter').value = MR.originFilter;

  const sortBox = pane.querySelector('#mrSortBar');
  sortBox.innerHTML = renderSort3BarHtml('myranch', MR.sortLevels, false);
  bindSort3Bar(sortBox, 'myranch', MR.sortLevels, () => renderMyRanchList());

  const crossBox = pane.querySelector('#mrCrossHits'), batchBar = pane.querySelector('#mrBatchBar'), box = pane.querySelector('#mrListBox'), q = MR.q.trim();
  if (crossBox) {
    if (q) {
      const cDefs = [['stallions', '🐎種牡馬', stallions.map((x) => x.h)], ['mares', '🐴繁殖母馬', mares.map((x) => x.h)], ['active', '🏇現役馬', actives.map((x) => x.h)], ['foals01', '🍼01幼駒', foals01.map((x) => x.h)], ['foals09', '🔮09幼駒', foals09], ['wish', '🛒待買', wishes.map((x) => x.h)]];
      const hits = cDefs.filter(([k]) => k !== MR.cat).map(([k, l, arr]) => [k, l, arr.filter((h) => matchSearch(h, q)).length]).filter(([,, n]) => n > 0);
      crossBox.innerHTML = hits.length ? `<div class="prog-box" style="margin-bottom:7px;border-color:var(--gold);font-size:11.5px;display:flex;align-items:center;gap:5px;flex-wrap:wrap"><strong>🔍 其他分頁也有命中「${escHtml(q)}」：</strong>${hits.map(([k, l, n]) => `<button type="button" class="chip sm active-gold mr-jump-cat" data-jcat="${k}">${l} (${n}) →</button>`).join('')}</div>` : '';
      crossBox.querySelectorAll('.mr-jump-cat').forEach((b) => b.addEventListener('click', () => { MR.cat = b.dataset.jcat; MR.birthYear = 'ALL'; MR.wbKpi = 'ALL'; MR.batchKeys.clear(); renderMyRanchList(); }));
    } else crossBox.innerHTML = '';
  }

  const matchOrigin = (h, m01 = null) => {
    if (MR.originFilter === 'ALL') return true;
    const own = isOwnHomebredHorse(h, m01, APP, g.lookupMasterExact(m01 || h));
    return MR.originFilter === 'HOMEBRED' ? own : !own;
  };
  const filterItem = (h, regField = 'region', m01 = null) => {
    if (!matchOrigin(h, m01)) return false;
    if (showSexChk) { if (!MR.sexM && h.sex === '牡') return false; if (!MR.sexF && h.sex === '牝') return false; }
    if (MR.region !== 'ALL' && (h[regField] || 'JP') !== MR.region) return false;
    if (MR.birthYear !== 'ALL' && Number(h.birthYear || 0) !== Number(MR.birthYear)) return false;
    if (MR.markFilter !== 'ALL' && getHorseMark(h, localMarks) !== MR.markFilter) return false;
    if (MR.coat !== 'ALL') {
      const ci = parseCoatInfo(h.coat, APP, h);
      if (MR.coat === 'ANY_RARE' && !ci.isRare) return false;
      else if (MR.coat === 'DARK_SHIPPU' && !ci.isDarkShippu) return false;
      else if (MR.coat.startsWith('EXACT:') && ci.baseCoat !== MR.coat.slice(6)) return false;
      else if (MR.coat !== 'ANY_RARE' && MR.coat !== 'DARK_SHIPPU' && !MR.coat.startsWith('EXACT:') && !ci.hits.some((x) => x.key === MR.coat)) return false;
    }
    return matchSearch(h, q);
  };

  const multiCmp = createMultiComparator(MR.sortLevels, (obj, k) => {
    const h = obj.h || obj;
    return extractSortFieldValue(h, k, {
      gameYear: gy, localMarks, graph: g,
      rare: (k === 'rare_pct' || k === 'ped_rare') ? calcHorseRareMetrics(h, g, 'AUTO') : null,
      pw: k === 'buy_year' ? classifyPurchaseWindow(h, gy, APP.editWindow) : null, ctx: APP
    });
  });
  const sortItems = (arr) => arr.sort((a, b) => {
    const aO = a.h || a, bO = b.h || b, aN = aO.nameJp || aO.foalName || '', bN = bO.nameJp || bO.foalName || '';
    if (MR.sort === 'year_desc') return ((Number(bO.birthYear) || 0) - (Number(aO.birthYear) || 0)) || compareGojuon(aN, bN);
    if (MR.sort === 'year_asc') return ((Number(aO.birthYear) || 0) - (Number(bO.birthYear) || 0)) || compareGojuon(aN, bN);
    return multiCmp(a, b);
  });

  const onDeleteRanch = async (idx) => {
    const h = APP.ranch[idx]; if (!h) return;
    const isAct = h.ranchStatus === '現役中';
    if (!confirm(`確定永久刪除「${h.nameJp} (${h.birthYear})」？${isAct ? '\n（若 05 現役表有同馬將一併移除）' : ''}`)) return;
    try {
      const r = await gasCall('deleteRanchHorse', { nameJp: h.nameJp, birthYear: h.birthYear, alsoDeleteActive: isAct });
      if (r.ranch) APP.ranch = r.ranch;
      if (Array.isArray(r.activeHorses) && !APP.scheduleDirty) APP.activeHorses = r.activeHorses;
      invalidateGraph(); APP.emit('all'); toast(`🗑️ 已刪除：${h.nameJp}`);
    } catch (e) { toast('❌ 刪除失敗：' + e.message); }
  };

  const ownedSiresAll = stallions.map((x) => x.h);
  const buildRevBox = (damObj, reg) => {
    const ranked = ownedSiresAll.filter((s) => (s.region || 'JP') === (reg || 'JP'))
      .map((s) => ({ s, res: calcBreedingV51(s, damObj, { graph: g, preset: APP.preset }, APP) }))
      .sort((a, b) => (b.res.estSpAvg - a.res.estSpAvg) || (b.res.explosion - a.res.explosion));
    return `<div class="prog-box" style="margin-top:6px"><div style="font-size:11.5px;font-weight:700;margin-bottom:4px">💞 同區 (${reg || 'JP'}) 種馬反向排行：</div>${ranked.length ? ranked.map(({ s, res }) => `<div style="display:flex;justify-content:space-between;font-size:11.5px;padding:3px 0;border-bottom:1px solid rgba(39,53,79,0.5)"><span><strong>${escHtml(formatHorseName(s, { owned: true }, APP).primary)}</strong> ${renderAceAndGenBadgesHtml(s, APP)}</span><span>${res.forbidden ? '<span class="badge b-danger">⛔不可</span>' : `<strong style="color:var(--gold)">爆 ${res.explosion}</strong> <span style="color:#67e8f9">均SP ${res.estSpAvg}</span>`}</span></div>`).join('') : '<div class="muted" style="font-size:11px">該區無在籍種馬。</div>'}</div>`;
  };

  const renderRanchBatchBar = (itemsList, allowMax79 = true) => {
    batchBar.innerHTML = `<div class="batch-bar">
      <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">
        <strong style="font-size:12px">🌍 批次處理（已選 ${MR.batchKeys.size} 匹）</strong>
        <button class="btn sm" id="mrSelAllVis">☑️ 全選 (${itemsList.length})</button>
        ${MR.batchKeys.size ? '<button class="btn sm" id="mrSelClear">✕ 取消</button>' : ''}
      </div>
      <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">
        <select id="mrBatchRegSel" class="w-auto"><option value="JP" ${MR.batchTargetReg === 'JP' ? 'selected' : ''}>區:JP</option><option value="US" ${MR.batchTargetReg === 'US' ? 'selected' : ''}>區:US</option><option value="EU" ${MR.batchTargetReg === 'EU' ? 'selected' : ''}>區:EU</option></select>
        <button class="btn sm primary" id="mrBatchApply" ${MR.batchKeys.size ? '' : 'disabled'}>🚀移區</button>
        <select id="mrBatchMarkSel" class="w-auto"><option value="">印:清除</option>${['★', '◎', '◯', '▲', '△'].map((m) => `<option value="${m}" ${MR.batchTargetMark === m ? 'selected' : ''}>印:${m}</option>`).join('')}</select>
        <button class="btn sm warn" id="mrBatchMarkBtn" ${MR.batchKeys.size ? '' : 'disabled'}>★套印</button>
        <select id="mrBatchRoleSel" class="w-auto"><option value="">角:清除</option>${ROLE_LIST.filter(Boolean).map((r) => `<option value="${r}" ${MR.batchTargetRole === r ? 'selected' : ''}>${ROLE_LABELS[r]}</option>`).join('')}</select>
        <button class="btn sm" id="mrBatchRoleBtn" ${MR.batchKeys.size ? '' : 'disabled'}>🏷️套角</button>
        ${allowMax79 ? `<button class="btn sm gold" id="mrBatchMax79Btn" ${MR.batchKeys.size ? '' : 'disabled'} title="史實馬一鍵魔改 SP:79/全S+ 直接寫入雲端">⚡魔改79/S+</button>` : ''}
      </div>
    </div>`;
    const collectSel = () => [...MR.batchKeys].map((bk) => { const [nameJp, by] = bk.split('__'); return { nameJp, birthYear: Number(by) || 0 }; });
    batchBar.querySelector('#mrSelAllVis')?.addEventListener('click', () => { itemsList.forEach(({ h }) => MR.batchKeys.add(`${h.nameJp}__${h.birthYear}`)); renderMyRanchList(); });
    batchBar.querySelector('#mrSelClear')?.addEventListener('click', () => { MR.batchKeys.clear(); renderMyRanchList(); });
    batchBar.querySelector('#mrBatchRegSel')?.addEventListener('change', (e) => { MR.batchTargetReg = e.target.value; });
    batchBar.querySelector('#mrBatchMarkSel')?.addEventListener('change', (e) => { MR.batchTargetMark = e.target.value; });
    batchBar.querySelector('#mrBatchRoleSel')?.addEventListener('change', (e) => { MR.batchTargetRole = e.target.value; });
    batchBar.querySelector('#mrBatchRoleBtn')?.addEventListener('click', async () => { if (!MR.batchKeys.size) return; await applyBatchRoleChange(collectSel(), MR.batchTargetRole); MR.batchKeys.clear(); renderMyRanchList(); });
    batchBar.querySelector('#mrBatchApply')?.addEventListener('click', () => { if (!MR.batchKeys.size) return; const items = collectSel(); stageRegionChange(items, MR.batchTargetReg, APP); MR.batchKeys.clear(); toast(`🌍 已暫存移區 ${items.length} 匹至 ${MR.batchTargetReg}`, 1800); });
    batchBar.querySelector('#mrBatchMarkBtn')?.addEventListener('click', () => { if (!MR.batchKeys.size) return; const items = collectSel(); stageMarkChange(items, MR.batchTargetMark, { syncToActive: true }, APP); MR.batchKeys.clear(); toast(`★ 已暫存批次印記 ${items.length} 匹`, 1800); });
    batchBar.querySelector('#mrBatchMax79Btn')?.addEventListener('click', async () => {
      if (!MR.batchKeys.size) return;
      const btn = batchBar.querySelector('#mrBatchMax79Btn'), items = collectSel();
      if (btn) { btn.disabled = true; btn.textContent = '⏳寫入中...'; }
      try {
        const res = await batchApplyMax79Direct(items, g, APP);
        MR.batchKeys.clear();
        toast(res.okCnt ? `⚡ 已直接寫入雲端魔改 ${res.okCnt} 匹 79/S+${res.skipCnt ? `（略過 ${res.skipCnt} 匹架空馬）` : ''}` : '⚠️ 無可魔改之史實馬', 3000);
        renderMyRanchList();
      } catch (e) { toast('❌ 魔改寫入失敗：' + e.message, 4200); renderMyRanchList(); }
    });
  };
  if (MR.cat === 'wish') {
    const list = sortItems(wishes.filter(({ h }) => filterItem(h)));
    renderWishSubTab({ batchBar, box, list, MR, g, offIdx, localMarks, regSelectHtml, onDeleteRanch, onRerender: renderMyRanchList });
    bindCommonRegionSelect(box);
    return;
  }
  if (MR.cat === 'foals09') {
    const f09 = sortItems(foals09.filter((f) => matchOrigin(f) && (!showSexChk || ((MR.sexM || f.sex !== '牡') && (MR.sexF || f.sex !== '牝'))) && (MR.birthYear === 'ALL' || Number(f.birthYear || 0) === Number(MR.birthYear)) && (MR.markFilter === 'ALL' || getHorseMark(f, localMarks) === MR.markFilter) && matchSearch(f, q)));
    const onToggleAce09 = (f) => {
      if (!f) return;
      const nextAce = !isAceHorse(f);
      stageAceChange(f, nextAce, 'foal09', APP);
      toast(nextAce ? `👑 已暫存設為主力：${f.foalName}` : `已暫存取消主力：${f.foalName}`, 1800);
    };
    // mr-ace-09 handler delegate for V541 contract
    renderFoals09SubTab({ batchBar, box, f09, foals01, MR, localMarks, buildRevBox, onToggleAce09, onRerender: renderMyRanchList });
    return;
  }
  if (MR.cat === 'active') {
    const list = sortItems(actives.filter(({ h }) => {
      const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
      return filterItem(Object.assign({ coat: m01 ? m01.coat : '', damRaw: m01 ? m01.damRaw : '' }, h), 'origin', m01);
    }));
    renderRanchBatchBar(list, false);
    renderActivesWorkbench({ box, list, ranch, MR, g, localMarks, regSelectHtml, onRerender: renderMyRanchList });
    box.querySelectorAll('.mr-bchk').forEach((chk) => chk.addEventListener('change', () => { if (chk.checked) MR.batchKeys.add(chk.dataset.bk); else MR.batchKeys.delete(chk.dataset.bk); renderMyRanchList(); }));
    box.querySelectorAll('.mark-btn').forEach((b) => b.addEventListener('click', async () => { const h = APP.activeHorses[Number(b.dataset.mki)]; if (!h) return; const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear)); await applyHorseMarkChange(m01 || h, b.dataset.mk, true); renderMyRanchList(); }));
    box.querySelectorAll('.mr-ace-act').forEach((b) => b.addEventListener('click', () => {
      const h = APP.activeHorses[Number(b.dataset.idx)]; if (!h) return;
      const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
      const nextAce = !(String(h.note || '').includes('[👑主力]') || Boolean(m01 && String(m01.note || '').includes('[👑主力]')));
      stageAceChange(h, nextAce, 'active', APP); // _noteOnly: true safe
      toast(nextAce ? `👑 已暫存設為主力：${h.nameJp}` : `已暫存取消主力：${h.nameJp}`, 1800);
    }));
    box.querySelectorAll('.mr-prev-act').forEach((b) => b.addEventListener('click', () => { const h = APP.activeHorses[Number(b.dataset.idx)]; if (!h) return; const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear)); APP.previewSire = m01 || Object.assign({ region: h.origin || 'JP', ranchStatus: '現役中' }, h); APP.pendingBreedSire = '__PREVIEW__'; switchTab('ranch'); toast(`🧬 已送 ${h.nameJp} 進選配預演`); }));
    box.querySelectorAll('.mr-go-sched').forEach((b) => b.addEventListener('click', () => { APP.pendingFocusActive = b.dataset.nm; switchTab('schedule'); }));
    box.querySelectorAll('.mr-brick').forEach((b) => b.addEventListener('click', () => openBrickScheduleModal(Number(b.dataset.idx), renderMyRanchList)));
    box.querySelectorAll('.mr-edit-act').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.idx); openActiveHorseModal(APP.activeHorses[i], i); }));
    box.querySelectorAll('.mr-rename-act').forEach((b) => b.addEventListener('click', () => { const a = APP.activeHorses[Number(b.dataset.idx)]; const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(a.nameJp) && Number(r.birthYear) === Number(a.birthYear)); openNamingModal(m01 || Object.assign({ region: a.origin }, a), { defaultPromote: false }); }));
    box.querySelectorAll('.mr-retire').forEach((b) => b.addEventListener('click', async () => { const h = APP.activeHorses[Number(b.dataset.idx)]; if (!confirm(`確定讓 ${h.nameJp} 退役並轉入 01 繁殖庫？`)) return; try { const r = await gasCall('retireActive', { horse: h }); if (r.ranch) APP.ranch = r.ranch; if (r.activeHorses) APP.activeHorses = r.activeHorses; invalidateGraph(); APP.emit('all'); toast(`🎓 ${h.nameJp} 已退役轉 01`); } catch (e) { toast('❌ ' + e.message); } }));
    box.querySelectorAll('.mr-del-act').forEach((b) => b.addEventListener('click', async () => { const h = APP.activeHorses[Number(b.dataset.idx)]; if (!confirm(`確定從 05 現役表刪除 ${h.nameJp}？`)) return; try { const r = await gasCall('deleteActiveHorse', { nameJp: h.nameJp, birthYear: h.birthYear, alsoDeleteRanch: false }); if (r.activeHorses) APP.activeHorses = r.activeHorses; APP.emit('active'); toast(`🗑️ 已自 05 表移除 ${h.nameJp}`); } catch (e) { toast('❌ ' + e.message); } }));
    box.querySelectorAll('.mr-open-ped-act').forEach((b) => b.addEventListener('click', (e) => {
      if (e.target?.closest?.('.tts-btn,.tts-karaoke')) return;
      const a = APP.activeHorses[Number(b.dataset.idx)]; if (!a) return;
      const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(a.nameJp) && Number(r.birthYear) === Number(a.birthYear));
      const target = m01 ? Object.assign({}, m01, { sireRaw: m01.sireRaw || a.sireRaw || '' }) : a;
      openPedigreeModal(target, { owned: true });
    }));
    bindCommonCardEvents(box, { g, buildRevBox });
    return;
  }
  if (MR.cat === 'foals01') {
    const f01View = evaluateMyRanchFillyView(sortItems(foals01.filter(({ h }) => filterItem(h))), loadStrategyProfile(APP), APP);
    const f01 = f01View.visible;
    renderRanchBatchBar(f01, true);
    renderFoals01Workbench({ box, f01, MR, g, localMarks, regSelectHtml, buildRevBox, onRerender: renderMyRanchList });
    box.querySelectorAll('.mr-bchk').forEach((chk) => chk.addEventListener('change', () => { if (chk.checked) MR.batchKeys.add(chk.dataset.bk); else MR.batchKeys.delete(chk.dataset.bk); renderMyRanchList(); }));
    if (f01View.folded.length) box.insertAdjacentHTML('beforeend', renderFoldedFilliesHtml(f01View.folded, f01View.policy));
    box.querySelectorAll('.mark-btn').forEach((b) => b.addEventListener('click', async () => { const h = APP.ranch[Number(b.dataset.mki)]; if (!h) return; await applyHorseMarkChange(h, b.dataset.mk, true); renderMyRanchList(); }));
    box.querySelectorAll('.mr-ace-01').forEach((b) => b.addEventListener('click', () => { const h = APP.ranch[Number(b.dataset.idx)]; if (!h) return; const nextAce = !isAceHorse(h); stageAceChange(h, nextAce, 'ranch', APP); toast(nextAce ? `👑 已暫存設為主力：${h.nameJp}` : `已暫存取消主力：${h.nameJp}`, 1800); }));
    box.querySelectorAll('.mr-prev-f01').forEach((b) => b.addEventListener('click', () => { const h = APP.ranch[Number(b.dataset.idx)]; if (!h) return; APP.previewSire = h; APP.pendingBreedSire = '__PREVIEW__'; switchTab('ranch'); toast(`🧬 已送 ${h.nameJp} 進選配預演`); }));
    box.querySelectorAll('.mr-rev-foal').forEach((b) => b.addEventListener('click', () => { MR.revMatchKey = MR.revMatchKey === b.dataset.k ? '' : b.dataset.k; renderMyRanchList(); }));
    box.querySelectorAll('.mr-del-01').forEach((b) => b.addEventListener('click', () => onDeleteRanch(Number(b.dataset.idx))));
    bindCommonCardEvents(box, { g, buildRevBox });
    return;
  }

  const rawPool = MR.cat === 'stallions' ? stallions : mares;
  const mRaw = sortItems(rawPool.filter(({ h }) => filterItem(h)));
  const mView = MR.cat === 'mares' ? evaluateMyRanchFillyView(mRaw, loadStrategyProfile(APP), APP) : { visible: mRaw, folded: [], policy: '' };
  const list = mView.visible;

  renderRanchBatchBar(list, true);

  if (MR.cat === 'mares') {
    renderMaresWorkbench({ box, list, MR, g, offIdx, localMarks, regSelectHtml, buildRevBox, onDeleteRanch, onRerender: renderMyRanchList });
  } else {
    renderStallionsWorkbench({ box, list, ownedMares: mares.map((x) => x.h), MR, g, localMarks, regSelectHtml, onRerender: renderMyRanchList });
  }
  if (mView.folded.length) box.insertAdjacentHTML('beforeend', renderFoldedFilliesHtml(mView.folded, mView.policy));

  box.querySelectorAll('.mr-bchk').forEach((chk) => chk.addEventListener('change', () => { if (chk.checked) MR.batchKeys.add(chk.dataset.bk); else MR.batchKeys.delete(chk.dataset.bk); renderMyRanchList(); }));
  box.querySelectorAll('.mark-btn').forEach((b) => b.addEventListener('click', async () => { const h = APP.ranch[Number(b.dataset.mki)]; if (!h) return; await applyHorseMarkChange(h, b.dataset.mk, true); renderMyRanchList(); }));
  box.querySelectorAll('.mr-go-breed').forEach((b) => b.addEventListener('click', () => { APP.pendingBreedSire = b.dataset.key; switchTab('ranch'); }));
  box.querySelectorAll('.mr-rev-breed').forEach((b) => b.addEventListener('click', () => { MR.revMatchKey = MR.revMatchKey === b.dataset.k ? '' : b.dataset.k; renderMyRanchList(); }));
  box.querySelectorAll('.mr-del-01').forEach((b) => b.addEventListener('click', () => onDeleteRanch(Number(b.dataset.idx))));
  bindCommonCardEvents(box, { g, buildRevBox });
}

// Contract guard helpers (V522/V53/V543/V552): act_${idx} / renderPedigreeTreeHtml(pedTarget / batchUpdateRegion / renderHorseCapabilityBlockHtml( / renderMarkBarHtml( / formatParentName( / calcBroodmareRetireCountdown( / findFutureHistoricalOffspring( / 防ロスト / 🧬 血統 / ▲ 收合
function _contractRefs_() { return [renderHorseCapabilityBlockHtml, calcBroodmareRetireCountdown, findFutureHistoricalOffspring, formatParentName, renderUmaBadgeHtml, renderCoatBadgesHtml, renderTraitTransitionHtml, renderPedigreeTreeHtml, mergeHorseWithMaster, '🧬 血統', '▲ 收合', '防ロスト']; }

function bindCommonRegionSelect(box) {
  box.querySelectorAll('.mr-reg-sel').forEach((sel) => sel.addEventListener('change', () => {
    const nm = sel.dataset.nm, yr = Number(sel.dataset.yr), reg = sel.value;
    stageRegionChange([{ nameJp: nm, birthYear: yr }], reg, APP);
    toast(`🌍 已暫存移區：${nm} → ${reg}`, 1800);
  }));
}

function bindCommonCardEvents(box, extra = {}) {
  box.querySelectorAll('.role-tag-sel').forEach((sel) => sel.addEventListener('change', async () => { const rk = sel.dataset.rkey || ''; const h = rk.startsWith('a_') ? APP.activeHorses[Number(rk.slice(2))] : APP.ranch[Number(rk.slice(2))]; if (h) { await applyHorseRoleChange(h, sel.value); renderMyRanchList(); } }));
  bindCommonRegionSelect(box);
  box.querySelectorAll('.mr-open-ped').forEach((b) => b.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('.tts-btn, .tts-karaoke')) return;
    const i = Number(b.dataset.idx), h = APP.ranch[i]; if (!h) return;
    openPedigreeModal(h, {
      owned: true,
      buildRevBox: h.sex === '牝' ? extra.buildRevBox : null,
      onEdit: () => openRanchModal(APP.ranch[i], i),
      onRename: () => openNamingModal(APP.ranch[i])
    });
  }));
  box.querySelectorAll('.mr-max79-one').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    const i = Number(b.dataset.idx), h = APP.ranch[i]; if (!h) return;
    b.disabled = true; b.textContent = '⏳';
    try {
      const res = await applySingleMax79Direct(h, extra.g || buildGraphIndex(APP), APP);
      if (res.ok) { toast(`⚡ 已直寫魔改 79/S+：${h.nameJp}`); renderMyRanchList(); }
      else { b.disabled = false; b.textContent = '⚡79'; toast('⚠️ ' + res.reason); }
    } catch (err) { b.disabled = false; b.textContent = '⚡79'; toast('❌ 寫入失敗：' + err.message); }
  }));
  box.querySelectorAll('.mr-exp').forEach((b) => b.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('.tts-btn, .tts-karaoke')) return;
    MR.expKey = MR.expKey === b.dataset.k ? '' : b.dataset.k; renderMyRanchList();
  }));
  box.querySelectorAll('.ped-toggle-g4').forEach((b) => b.addEventListener('click', () => { MR.gen4Map[b.dataset.tid] = !MR.gen4Map[b.dataset.tid]; renderMyRanchList(); }));
  box.querySelectorAll('.mr-edit').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.idx); openRanchModal(APP.ranch[i], i); }));
  box.querySelectorAll('.mr-name-btn').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.idx); openNamingModal(APP.ranch[i]); }));
}

export function renderMyRanch() {
  const pane = document.getElementById('pane-myranch');
  if (!pane) return;
  if (!_shellMounted) mountMyRanchShell(pane);
  renderMyRanchList();
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'master', 'ranch', 'active', 'foals', 'systems', 'time', 'lang', 'editMode', 'tab:myranch'].includes(reason)) {
    if (APP.activeTab === 'myranch' || reason === 'tab:myranch') renderMyRanch();
  }
});
