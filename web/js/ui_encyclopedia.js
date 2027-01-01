/**
 * WP10 2026 V5.5.1 — 分頁 4：🔍 全量查馬百科
 * V5.5.1 修復：補齊 renderCoatBadgesHtml 遺漏匯入（修掉命中590筆卻空白卡死）、
 * 支援仔出上下限區間、PS5面板勾純繁殖自動放寬生年、跨年代同名防誤標已在籍
 */

import { APP, gasCall, toast, switchTab } from './api.js';
import {
  countAbilityFactors, normalizeTemper, normalizeRunningStyle, mergeHorseWithMaster, estimateDistRangeFromStamina
} from './engine_params.js';
import {
  escHtml, normKey, normalizeCoatName, renderCoatBadgesHtml, getOutcrossSiresList, buildGraphIndex,
  inferRegionFromCountry, compareGojuon, renderPedigreeTreeHtml, invalidateGraph,
  formatHorseNameHtml, formatHorseName, renderUmaBadgeHtml, getBannedRootList,
  buildBannedDescendantSet, isHorseBanned, previewBanImpact, classifyMasterSource,
  buildBossRadarNameSet, buildMasterHexPayload, predictEstablishTrait, renderTraitTransitionHtml
} from './engine_graph.js';
import { formatParentName } from './engine_pedigree.js';
import {
  loadSavedSortSpec, createMultiComparator, extractSortFieldValue, loadLocalMarks,
  calcHorseRareMetrics, calcRigidGeneScore, classifyPurchaseWindow, resolveBoughtRanchStatus, formatAgeBadgeText,
  buildMasterOffspringIndex, getHorseMark, setMarkTagInNote, isFutureStallionCandidate,
  getCoreSaturatedParentLines, isHorseInSaturatedLines, findOwnedDamSelfBreed, findFutureHistoricalOffspring, formatFutureOffspringBadgeText
} from './engine_filter_sort.js';
import { renderHorseCapabilityBlockHtml } from './ui_specs.js';
import { renderKodashiPillHtml, openFutureOffspringModal } from './ui_my_ranch_workbench.js';
import { classifyFutureOffspringAlert, renderOffspringTriHtml } from './engine_breeding_extra.js';
import { stageRanchUpsert, stageParamChange } from './engine_stage.js';
import {
  createDefaultPs5Filter, resetPs5Filter, countActivePs5Filters, matchHorsePs5Filter,
  renderSort3BarHtml, bindSort3Bar, renderPs5PanelHtml, bindPs5Panel,
  renderMarkBarHtml, applyHorseMarkChange, toggleCompareHorse, isHorseInCompare, openCompareModal
} from './ui_filter_panel.js';

const E = {
  q: '', region: 'ALL', yMin: 1940, yMax: 2035, yearInit: false, lastYr: 0, exactYear: 'ALL',
  flags: new Set(), hideOwnedOrWish: false, showBanned: true, sortBy: 'rigid',
  sortLevels: loadSavedSortSpec('encyc_v607', [{ key: 'kodashi', dir: 'desc' }, { key: 'estSpAvg', dir: 'desc' }, { key: 'fit3', dir: 'desc' }]),
  ps5: createDefaultPs5Filter(), advOpen: false, displayLimit: 80, expKey: '', gen4Map: {}
};

let _shellMounted = false, _offIdxCache = null, _offIdxRef = null;
const getOffIdx = () => (_offIdxCache && _offIdxRef === APP.master) ? _offIdxCache : (_offIdxRef = APP.master, _offIdxCache = buildMasterOffspringIndex(APP.master || []));

function syncDefaultYearToGame(force = false) {
  const gy = Number(APP.gameYear) || 1968;
  if (!force && E.yearInit) return;
  E.yearInit = true; E.lastYr = gy; E.yMin = 1940; E.yMax = 2035; E.exactYear = 'ALL'; E.ps5.ageChips.clear();
}

function mountEncycShell(pane) {
  syncDefaultYearToGame(false);
  pane.innerHTML = `
    <div class="card">
      <div class="card-hd">
        <div class="card-title" id="enTitle">🔍 全量查馬百科</div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <span class="muted" id="enSrcInfo" style="font-size:11px"></span>
          <button class="btn sm gold" id="enOpenPk" style="display:none">⚖️ PK比較</button>
          <button class="btn sm" id="enResetAll" title="一鍵清空篩選並對齊目前遊戲年">↺ 重設篩選</button>
        </div>
      </div>
      <div class="chip-bar" id="enSourceChips"></div>
      <div class="chip-bar" id="enFlagChips"></div>
      <div class="ctl-row" style="margin-bottom:4px">
        <input type="search" id="enQ" name="wp10_encyc_q" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${escHtml(E.q)}" placeholder="搜日/英馬名、父/母、特性或ウマソナ..." style="flex:1;min-width:160px">
        <select id="enReg" class="w-auto"><option value="ALL">全區</option><option value="JP">JP</option><option value="US">US</option><option value="EU">EU</option></select>
        <div style="display:inline-flex;align-items:center;gap:4px">
          <input type="number" id="enYMin" value="${E.yMin}" style="width:68px" title="出生年起">
          <span class="muted">~</span>
          <input type="number" id="enYMax" value="${E.yMax}" style="width:68px" title="出生年迄">
          <select id="enExactYear" class="w-auto" title="快速鎖定單一生年"><option value="ALL">單年</option>${Array.from({ length: 76 }, (_, k) => 2030 - k).map((y) => `<option value="${y}">${y}年</option>`).join('')}</select>
        </div>
        <label class="chk-lbl"><input type="checkbox" id="enHideOwn" ${E.hideOwnedOrWish ? 'checked' : ''} class="w-auto">隱藏已在籍/待買</label>
        <label class="chk-lbl"><input type="checkbox" id="enShowBan" ${E.showBanned ? 'checked' : ''} class="w-auto">👁️顯示已封殺</label>
        <button type="button" class="btn sm primary" id="enToggleAdv">🎛️ PS5絞り込み</button>
      </div>
      <div id="enSortBar"></div>
      <div id="enAdvDrawer" style="display:${E.advOpen ? 'block' : 'none'}"></div>
    </div>
    <div id="enBanSummary"></div>
    <div id="enListBox"></div>`;

  let comp = false, tmr = null;
  const inp = pane.querySelector('#enQ');
  inp.addEventListener('compositionstart', () => { comp = true; });
  inp.addEventListener('compositionend', () => { comp = false; E.q = inp.value; E.displayLimit = 80; renderEncycBody(pane); });
  inp.addEventListener('input', () => { if (comp) return; clearTimeout(tmr); tmr = setTimeout(() => { E.q = inp.value; E.displayLimit = 80; renderEncycBody(pane); }, 180); });
  pane.querySelector('#enReg').addEventListener('change', (e) => { E.region = e.target.value; E.displayLimit = 80; renderEncycBody(pane); });
  pane.querySelector('#enYMin').addEventListener('change', (e) => { E.yMin = Number(e.target.value) || 1940; E.exactYear = 'ALL'; E.ps5.ageChips.clear(); E.displayLimit = 80; renderEncycBody(pane); });
  pane.querySelector('#enYMax').addEventListener('change', (e) => { E.yMax = Number(e.target.value) || 2035; E.exactYear = 'ALL'; E.ps5.ageChips.clear(); E.displayLimit = 80; renderEncycBody(pane); });
  pane.querySelector('#enExactYear').addEventListener('change', (e) => { E.exactYear = e.target.value; E.ps5.ageChips.clear(); E.displayLimit = 80; renderEncycBody(pane); });
  pane.querySelector('#enHideOwn').addEventListener('change', (e) => { E.hideOwnedOrWish = e.target.checked; E.displayLimit = 80; renderEncycBody(pane); });
  pane.querySelector('#enShowBan').addEventListener('change', (e) => { E.showBanned = e.target.checked; E.displayLimit = 80; renderEncycBody(pane); });
  pane.querySelector('#enToggleAdv').addEventListener('click', () => { E.advOpen = !E.advOpen; renderEncycBody(pane); });
  pane.querySelector('#enOpenPk').addEventListener('click', () => openCompareModal());
  pane.querySelector('#enResetAll').addEventListener('click', () => {
    E.q = ''; E.region = 'ALL'; E.flags.clear(); E.hideOwnedOrWish = false; E.showBanned = true; E.displayLimit = 80;
    resetPs5Filter(E.ps5); syncDefaultYearToGame(true); inp.value = '';
    renderEncycBody(pane); toast('↺ 已重設為全年代不限制');
  });
  _shellMounted = true;
}

function renderEncycBody(pane) {
  if (APP.pendingEncycQuery) {
    E.q = APP.pendingEncycQuery; E.yMin = 1940; E.yMax = 2035; E.exactYear = 'ALL'; E.ps5.ageChips.clear();
    E.showBanned = true; E.displayLimit = 80; APP.pendingEncycQuery = '';
    const inp = pane.querySelector('#enQ'); if (inp) inp.value = E.q;
  } else syncDefaultYearToGame(false);

  const gy = Number(APP.gameYear) || 1972, minEditY = APP.editWindow === 'BEFORE_APR' ? gy : gy + 1;
  const playableMaster = (APP.master || []).filter((h) => { const s = classifyMasterSource(h); return !s.isExternalAncestor && !s.isRetireStub; });
  const outSet = new Set(getOutcrossSiresList(APP).map((o) => normKey(o.name)));
  const bossSet = buildBossRadarNameSet(APP.meta), graph = buildGraphIndex(APP), offIdx = getOffIdx(), localMarks = loadLocalMarks();
  const banRoots = getBannedRootList(APP), banDesc = buildBannedDescendantSet(APP), satLines = getCoreSaturatedParentLines(APP, graph);
  const isSameBanRoot = (h, rName, rYear) => {
    const hBy = Number(h.birthYear || 0);
    if (rYear && hBy && Math.abs(hBy - rYear) > 1) return false;
    return Boolean((h.nameJp && graph.namesMatchAlias(h.nameJp, rName)) || (h.nameEn && graph.namesMatchAlias(h.nameEn, rName)));
  };

  const ranchByExact = new Map(), ranchNoYear = new Map();
  (APP.ranch || []).forEach((r) => {
    if (['舊檔封存', '已退役售出'].includes(r.ranchStatus)) return;
    const nk = normKey(r.nameJp), by = Number(r.birthYear) || 0;
    if (!nk) return;
    if (by > 0) ranchByExact.set(`${nk}_${by}`, r);
    else ranchNoYear.set(nk, r);
  });
  const getRanchHit = (h) => {
    const nk = normKey(h.nameJp || h.nameEn), by = Number(h.birthYear) || 0;
    if (!nk) return null;
    return (by > 0 ? ranchByExact.get(`${nk}_${by}`) : null) || ranchNoYear.get(nk) || null;
  };

  const isAllYears = E.yMin <= 1940 && E.yMax >= 2030 && E.exactYear === 'ALL' && E.ps5.ageChips.size === 0;
  pane.querySelector('#enSourceChips').innerHTML = `
    <span class="filter-lbl">🎂年齡(${gy}年)：</span>
    ${[['-1', `✏️-1歲(${gy + 1}可Edit)`], ['0', `🎯0歲(${gy}今年)`], ['-2', `⏳-2歲(${gy + 2}+)`], ['1', `1歲(${gy - 1})`], ['2+', '2歲+']].map(([k, l]) => `<button class="chip ${E.ps5.ageChips.has(k) ? 'active' : ''}" data-eage="${k}">${l}</button>`).join('')}
    <button class="chip ${E.yMin === gy + 3 && E.yMax === gy + 10 && E.ps5.ageChips.size === 0 ? 'active' : ''}" data-eage="NEXT_WIN">🔭接班窗(${gy + 3}~${gy + 10})</button><button class="chip ${isAllYears ? 'active' : ''}" data-eage="ALL_YRS">全年代</button>
    <span class="filter-lbl" style="margin-left:4px">來源：</span>
    ${[['BROOD', '🔒純繁殖(退隔年買)'], ['JP_RACE', '🏇日競'], ['OVERSEAS_RACE', '🌍海競'], ['SH', '⚡SH']].map(([k, l]) => `<button class="chip sm ${E.ps5.sources.has(k) ? 'active' : ''}" data-esrc="${k}">${l}</button>`).join('')}
  `;
  pane.querySelectorAll('[data-eage]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.eage; E.exactYear = 'ALL'; E.displayLimit = 80;
    if (k === 'NEXT_WIN') { E.ps5.ageChips.clear(); E.yMin = gy + 3; E.yMax = gy + 10; }
    else if (k === 'ALL_YRS') { E.ps5.ageChips.clear(); E.yMin = 1940; E.yMax = 2035; }
    else { if (E.ps5.ageChips.has(k)) E.ps5.ageChips.delete(k); else { E.ps5.ageChips.add(k); E.yMin = 1940; E.yMax = 2035; } }
    renderEncycBody(pane);
  }));
  pane.querySelectorAll('[data-esrc]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.esrc;
    if (E.ps5.sources.has(k)) E.ps5.sources.delete(k); else E.ps5.sources.add(k);
    if (E.ps5.sources.has('BROOD') && E.yMin >= gy) E.yMin = Math.max(1955, gy - 10);
    E.displayLimit = 80; renderEncycBody(pane);
  }));

  const flagDefs = [
    ['NON_ST', '🧬避ST安全'], ['PURE_SP', '⚡僅純SP系'], ['EST_SP', '⚡確立SP系'], ['NO_EST_ST', '🚫排除確立轉ST'],
    ['EDITABLE', `✏️可Edit(≥${minEditY})`], ['BUY_NOW', `🛒今年可買(${gy})`],
    ['EXCL_SAT', `🧬排除飽和親系(${satLines.keys.size})`], ['OUTCROSS', '🌟08異質公馬'], ['BOSS', `🔥歷代魔王(${bossSet.size})`], ['BANNED_ONLY', `⛔已封殺脈(${banDesc.count})`]
  ];
  pane.querySelector('#enFlagChips').innerHTML = `<span class="filter-lbl">快捷條件：</span><button class="chip sm ${E.flags.size === 0 ? 'active' : ''}" data-sc="ALL">不限</button>${flagDefs.map(([k, l]) => `<button class="chip sm ${E.flags.has(k) ? 'active' : ''}" data-sc="${k}">${l}</button>`).join('')}`;
  pane.querySelectorAll('[data-sc]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.sc;
    if (k === 'ALL') E.flags.clear(); else if (E.flags.has(k)) E.flags.delete(k); else E.flags.add(k);
    if (k === 'BUY_NOW' && E.flags.has('BUY_NOW')) { E.yMin = 1950; E.yMax = gy + 2; E.ps5.ageChips.clear(); }
    E.displayLimit = 80; renderEncycBody(pane);
  }));

  const sortBox = pane.querySelector('#enSortBar');
  sortBox.innerHTML = renderSort3BarHtml('encyc_v607', E.sortLevels, false);
  bindSort3Bar(sortBox, 'encyc_v607', E.sortLevels, () => { E.displayLimit = 80; renderEncycBody(pane); });

  const advCnt = countActivePs5Filters(E.ps5, false);
  const tog = pane.querySelector('#enToggleAdv');
  if (tog) tog.textContent = `🎛️ PS5絞り込み${advCnt ? ` (${advCnt}項)` : ''} ${E.advOpen ? '▲' : '▼'}`;
  const advBox = pane.querySelector('#enAdvDrawer');
  advBox.style.display = E.advOpen ? 'block' : 'none';
  if (E.advOpen) {
    advBox.innerHTML = renderPs5PanelHtml(E.ps5, { isBreed: false });
    bindPs5Panel(advBox, E.ps5, () => {
      if (E.ps5.sources.has('BROOD') && E.yMin >= gy && E.exactYear === 'ALL') E.yMin = Math.max(1955, gy - 10);
      E.displayLimit = 80;
      renderEncycBody(pane);
    });
  }

  pane.querySelector('#enYMin').value = E.yMin; pane.querySelector('#enYMax').value = E.yMax;
  pane.querySelector('#enReg').value = E.region; pane.querySelector('#enExactYear').value = String(E.exactYear);
  pane.querySelector('#enHideOwn').checked = E.hideOwnedOrWish; pane.querySelector('#enShowBan').checked = E.showBanned;
  const pkBtn = pane.querySelector('#enOpenPk');
  if (pkBtn) { pkBtn.style.display = APP.comparePool.length ? 'inline-flex' : 'none'; pkBtn.textContent = `⚖️ PK比較 (${APP.comparePool.length}/3)`; }

  const filterCtx = { graph, offspringIdx: offIdx, localMarks, gameYear: gy, editWindow: APP.editWindow, appCtx: APP };
  const qLow = E.q.trim().toLowerCase();

  let filtered = playableMaster.filter((h) => {
    const by = Number(h.birthYear || 0), pw = classifyPurchaseWindow(h, gy, APP.editWindow), isBanned = isHorseBanned(h, banDesc);
    if (E.flags.has('BANNED_ONLY')) { if (!isBanned) return false; } else if (!E.showBanned && isBanned) return false;
    if (E.hideOwnedOrWish && getRanchHit(h)) return false;
    if (E.region !== 'ALL' && pw.src.region !== E.region) return false;
    if (E.exactYear !== 'ALL') { if (by !== Number(E.exactYear)) return false; }
    else if (E.ps5.ageChips.size === 0 && !qLow && by && (by < E.yMin || by > E.yMax)) return false;
    if (E.ps5.factorMin === '2+' && countAbilityFactors(h) < 2) return false;
    if (!matchHorsePs5Filter(h, E.ps5, filterCtx)) return false;
    if (E.flags.has('EXCL_SAT') && isHorseInSaturatedLines(h, satLines.keys, graph)) return false;
    if (E.flags.has('OUTCROSS') && !outSet.has(normKey(h.nameJp))) return false;
    if (E.flags.has('EDITABLE') && by < minEditY) return false;
    if (E.flags.has('BUY_NOW') && !pw.buyNow) return false;
    if (E.flags.has('BOSS') && !bossSet.has(normKey(h.nameJp)) && !bossSet.has(normKey(h.nameEn))) return false;
    if (E.flags.has('NON_ST') || E.flags.has('PURE_SP')) {
      const sys = graph.getSysOfHorse(h);
      if (E.flags.has('NON_ST') && sys && (sys.sysType === 'ST' || sys.blocked)) return false;
      if (E.flags.has('PURE_SP') && (!sys || sys.sysType !== 'SP' || sys.blocked)) return false;
    }
    if (E.flags.has('EST_SP') || E.flags.has('NO_EST_ST')) {
      const tp = predictEstablishTrait(h, APP);
      if (E.flags.has('EST_SP') && !(tp.targetType === 'SP' && ['ESTABLISHED', 'LOCKED_SP', 'EST_SP'].includes(tp.status))) return false;
      if (E.flags.has('NO_EST_ST') && (tp.currentType === 'ST' || ['AUTO_ST', 'BAN_ST', 'EST_ST', 'CONDITIONAL'].includes(tp.status))) return false;
    }
    if (qLow) {
      const fn = formatHorseName(h, { owned: false }, APP);
      if (![h.nameJp, h.nameEn, fn.meta.en, h.sireRaw, h.damRaw, h.uniqueTrait, h.umaSona].some((x) => String(x || '').toLowerCase().includes(qLow))) return false;
    }
    return true;
  });

  const activeKeys = new Set(E.sortLevels.map((x) => x && x.key));
  const needRare = activeKeys.has('rare_pct') || activeKeys.has('ped_rare'), needRigid = activeKeys.has('rigid'), needPw = activeKeys.has('buy_year');
  const wrapped = filtered.map((h) => ({
    h, banned: !E.flags.has('BANNED_ONLY') && isHorseBanned(h, banDesc) ? 1 : 0,
    rare: needRare ? calcHorseRareMetrics(h, graph, E.ps5.popRegion) : null,
    rigidScore: needRigid ? calcRigidGeneScore(h, graph, APP) : undefined,
    pw: needPw ? classifyPurchaseWindow(h, gy, APP.editWindow) : null
  }));
  const multiCmp = createMultiComparator(E.sortLevels, (it, k) => extractSortFieldValue(it.h, k, {
    gameYear: gy, localMarks, graph, rare: it.rare, rigidScore: it.rigidScore, pw: it.pw, ctx: APP
  }));
  wrapped.sort((a, b) => {
    if (a.banned !== b.banned) return a.banned - b.banned;
    if (E.sortBy === 'year') return ((Number(a.h.birthYear) || 0) - (Number(b.h.birthYear) || 0)) || compareGojuon(a.h.nameJp, b.h.nameJp);
    if (E.sortBy === 'year_desc') return ((Number(b.h.birthYear) || 0) - (Number(a.h.birthYear) || 0)) || compareGojuon(a.h.nameJp, b.h.nameJp);
    return multiCmp(a, b);
  });

  const shown = wrapped.slice(0, E.displayLimit).map((x) => x.h);
  pane.querySelector('#enTitle').textContent = `🔍 全量查馬百科（${playableMaster.length.toLocaleString()} 筆可玩・命中 ${wrapped.length.toLocaleString()} 筆）`;
  pane.querySelector('#enSrcInfo').textContent = `顯示 ${shown.length}/${wrapped.length}｜${APP.masterSource}`;
  pane.querySelector('#enBanSummary').innerHTML = banRoots.length
    ? `<div class="card danger-banner" style="padding:7px 10px;font-size:12px">⛔ <strong>封殺防線啟用中（已連鎖屏蔽 ${banDesc.count} 匹後代）：</strong>${banRoots.map((r) => `<span class="badge b-danger" style="margin:2px">${escHtml(formatHorseName(r.name, { owned: false }, APP).primary)}${r.birthYear ? `(${r.birthYear})` : ''}</span>`).join('')}</div>` : '';

  const box = pane.querySelector('#enListBox');
  box.innerHTML = `<div class="horse-card-list cards-grid-2">${shown.map((h, i) => {
    const effH = mergeHorseWithMaster(h, null), sys = graph.getSysOfHorse(h), sw = graph.getShiftWarn(h);
    const pw = classifyPurchaseWindow(h, gy, APP.editWindow), rare = calcHorseRareMetrics(h, graph, E.ps5.popRegion), rigid = calcRigidGeneScore(effH, graph, APP);
    const stFlag = h.sex === '牡' ? isFutureStallionCandidate(h, offIdx, gy, APP.editWindow) : null;
    const ranchHit = getRanchHit(h), isWish = ranchHit && ['待買清單', '🌟未來副系種馬'].includes(ranchHit.ranchStatus), isOwned = ranchHit && !isWish;
    const isRootBan = banRoots.some((r) => isSameBanRoot(h, r.name, Number(r.birthYear) || 0)), isDescBan = !isRootBan && isHorseBanned(h, banDesc);
    const k = `${h.nameJp}_${h.birthYear}_${i}`, exp = E.expKey === k, willMaxBuy = Boolean(APP.editFlowMode) && pw.canEdit && !pw.src.isBroodmareOnly;
    const isBoss = bossSet.has(normKey(h.nameJp)) || bossSet.has(normKey(h.nameEn)), inPk = isHorseInCompare(h);

    const futRaw = h.sex === '牝' ? findFutureHistoricalOffspring(h, offIdx, gy, 0) : [];
    const futAlert = classifyFutureOffspringAlert(futRaw, bossSet, 6);
    const _futFallback = futAlert.count ? formatFutureOffspringBadgeText(futAlert.list, { minKodashi: 6, maxShow: 1 }) : '';
    return `<div class="horse-card ${isRootBan || isDescBan ? 'banned-card' : ''} ${exp ? 'is-expanded' : ''}">
      <div class="hc-top">
        <div style="min-width:0;flex:1">
          <div class="wb-name-line">
            <strong style="color:var(--accent);font-size:14px">${formatHorseNameHtml(h, { owned: Boolean(isOwned), withTts: true }, APP)}</strong>
            ${renderKodashiPillHtml(h.subOutput)}
            <span class="badge ${pw.canEdit ? 'b-ok' : 'b-muted'}">${h.birthYear || '?'}・${escHtml(formatAgeBadgeText(h.birthYear, gy, APP.editWindow) || '?')} ${h.sex}</span>
          </div>
          ${isOwned ? '<span class="badge b-ok">🏠已在籍</span>' : (isWish ? '<span class="badge b-warn">🛒已待買</span>' : '')}
          ${stFlag && stFlag.isHistoricalStud ? `<span class="badge b-purple">🐎入種馬庫${stFlag.offspringCount ? `・直仔${stFlag.offspringCount}匹` : ''}</span>` : (stFlag && stFlag.offspringCount ? `<span class="badge b-muted">直仔${stFlag.offspringCount}匹</span>` : '')}${(() => { const sb = findOwnedDamSelfBreed(h, APP.ranch, gy); return sb ? `<span class="badge b-ace">${escHtml(sb.label)}</span>` : ''; })()}
          ${isBoss ? '<span class="badge b-danger">🔥魔王</span>' : ''} ${renderUmaBadgeHtml(h)}
          ${isRootBan ? '<span class="badge b-danger">⛔已封殺源頭</span>' : (isDescBan ? '<span class="badge b-st">⛔封殺後代</span>' : '')}
          <div class="parent-sub">父:${escHtml(formatParentName(h, true, {}, APP).primary)} × 母:${escHtml(formatParentName(h, false, {}, APP).primary)}</div>
        </div>
        <div class="hc-score" style="flex-wrap:wrap;justify-content:flex-end">
          ${renderMarkBarHtml(h, localMarks, i)}
          <span class="badge b-sp">${pw.src.region}</span>
          ${futAlert.count ? renderOffspringTriHtml(futAlert, String(i)) : ''}
        </div>
      </div>

      <div class="hc-meta">
        ${sys ? `<span class="badge ${sys.sysType === 'ST' ? 'b-st' : 'b-sp'}">${escHtml(sys.jp)} ${sys.sysType}</span>` : '<span class="badge b-muted">系統不明</span>'}
        ${rare.label ? `<span class="badge b-rare-sys">${escHtml(rare.label)}</span>` : ''}
        ${rare.damLineAllRare ? '<span class="badge b-ace">🔥母系全零細</span>' : ''}
        ${h.sex === '牡' ? renderTraitTransitionHtml(h, APP) : ''}
        ${renderCoatBadgesHtml(h.coat, true, APP, h)}
        <span class="badge ${pw.src.isBroodmareOnly ? 'b-warn' : pw.src.isSuperHorse ? 'b-ace' : 'b-purple'}">${escHtml(pw.sourceLabel)}</span>
      </div>
      ${renderHorseCapabilityBlockHtml(effH)}
      ${sw ? `<div style="color:var(--gold);font-size:11px">${escHtml(sw)}</div>` : ''}

      <div class="hc-actions">
        <button class="btn sm en-exp" data-k="${escHtml(k)}">${exp ? '▲ 收合' : '🧬 血統'}</button>
        ${isWish ? `<button class="btn sm danger en-unwish" data-i="${i}">🛒 移出待買</button>` : `<button class="btn sm success en-wish" data-i="${i}">＋待買</button>`}
        <button class="btn sm gold en-buy" data-i="${i}">✅ 買入${willMaxBuy ? '(79/S+)' : '(原)'}</button>
        ${h.sex === '牡' ? `<button class="btn sm primary en-prev" data-i="${i}">⚡ 選配預演</button>` : ''}
        <button class="btn sm ${inPk ? 'gold' : ''} en-pk" data-i="${i}">${inPk ? '⚖️已選PK' : '⚖️PK'}</button>
        <label class="chk-lbl" style="margin-left:auto;color:${isRootBan ? 'var(--red)' : 'var(--muted)'}"><input type="checkbox" class="en-ban-chk w-auto" data-i="${i}" ${isRootBan ? 'checked' : ''}>⛔封殺</label>
      </div>
      ${exp ? renderPedigreeTreeHtml(h, APP, { showGen4: Boolean(E.gen4Map[k]), treeId: k }) : ''}
    </div>`;
  }).join('') || '<div class="card muted">查無符合條件馬匹（可點上方「↺ 重設篩選」恢復全年代不限制）。</div>'}</div>
  ${wrapped.length > shown.length ? `<div style="text-align:center;margin:10px 0"><button class="btn primary" id="enLoadMore">⬇️ 載入更多 (+80｜尚有 ${wrapped.length - shown.length} 匹)</button></div>` : ''}`;

  box.querySelector('#enLoadMore')?.addEventListener('click', () => { E.displayLimit += 80; renderEncycBody(pane); });
  box.querySelectorAll('.en-exp').forEach((el) => el.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('.tts-btn, .tts-karaoke')) return; E.expKey = E.expKey === el.dataset.k ? '' : el.dataset.k; renderEncycBody(pane); }));
  box.querySelectorAll('.ped-toggle-g4').forEach((b) => b.addEventListener('click', () => { E.gen4Map[b.dataset.tid] = !E.gen4Map[b.dataset.tid]; renderEncycBody(pane); }));
  box.querySelectorAll('.mark-btn').forEach((b) => b.addEventListener('click', async () => { const h = shown[Number(b.dataset.mki)]; if (!h) return; const hit = getRanchHit(h); await applyHorseMarkChange(hit || h, b.dataset.mk, Boolean(hit)); renderEncycBody(pane); }));
  box.querySelectorAll('.en-pk').forEach((b) => b.addEventListener('click', () => { const h = shown[Number(b.dataset.i)]; if (!h) return; toggleCompareHorse(h, {}); renderEncycBody(pane); }));
  box.querySelectorAll('.foal-tri-btn').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const h = shown[Number(b.dataset.fk)]; if (!h) return; openFutureOffspringModal(h, findFutureHistoricalOffspring(h, offIdx, gy, 0), bossSet, () => renderEncycBody(pane)); }));
  box.querySelectorAll('.en-prev').forEach((b) => b.addEventListener('click', () => { const h = shown[Number(b.dataset.i)]; if (!h) return; APP.previewSire = h; APP.pendingBreedSire = '__PREVIEW__'; switchTab('ranch'); toast(`⚡ 已送 ${formatHorseName(h, { owned: false }, APP).primary} 至選配引擎`); }));

  const saveHorse = async (h, isBuyNow) => {
    const src = classifyMasterSource(h), canEdit = Number(h.birthYear || 0) >= minEditY;
    const applyMax = isBuyNow && Boolean(APP.editFlowMode) && !src.isBroodmareOnly && canEdit;
    const hexPatch = buildMasterHexPayload(h, applyMax);
    const estDist = (!Number(h.minDist) || !Number(h.maxDist)) ? estimateDistRangeFromStamina(h.stamina) : null;
    const payload = Object.assign({
      nameJp: h.nameJp, birthYear: Number(h.birthYear) || gy, sex: h.sex || '牝',
      sireRaw: h.sireRaw || '', damRaw: h.damRaw || '', subOutput: Number(h.subOutput) || 0,
      shun: Number(h.shun) || 0, ji: Number(h.ji) || 0, sho: Number(h.sho) || 0,
      factorsRaw: Array.isArray(h.factors) ? h.factors.join(' ') : '',
      ranchStatus: isBuyNow ? resolveBoughtRanchStatus(h, gy, src) : '待買清單',
      editLocation: !APP.editFlowMode ? '史實無改' : (src.isBroodmareOnly ? '繁殖牝馬Edit' : '競走馬Edit'),
      region: src.region || inferRegionFromCountry(h.birthCountry || h.country),
      turf: h.turf || '', dirt: h.dirt || '',
      minDist: Number(h.minDist) || (estDist ? estDist.minDist : 0), maxDist: Number(h.maxDist) || (estDist ? estDist.maxDist : 0),
      growth: h.growth || '', temper: normalizeTemper(h.temper || ''), runningStyle: normalizeRunningStyle(h.runningStyle || ''),
      uniqueTrait: h.uniqueTrait || '', coat: normalizeCoatName(h.coat, h),
      note: setMarkTagInNote(isBuyNow ? 'V5.5查馬百科買入' : 'V5.5查馬百科加入待買', getHorseMark(h, localMarks))
    }, hexPatch);
    stageRanchUpsert(payload, null, isBuyNow ? 'buy' : 'wish', APP);
    toast(`${isBuyNow ? '✅ 已暫存買入' : '🛒 已暫存待買'}：${h.nameJp}（點下方確認更新）`, 2000);
  };
  box.querySelectorAll('.en-wish').forEach((b) => b.addEventListener('click', () => { const h = shown[Number(b.dataset.i)]; if (h) saveHorse(h, false); }));
  box.querySelectorAll('.en-buy').forEach((b) => b.addEventListener('click', () => { const h = shown[Number(b.dataset.i)]; if (h) saveHorse(h, true); }));
  box.querySelectorAll('.en-unwish').forEach((b) => b.addEventListener('click', async () => {
    const h = shown[Number(b.dataset.i)]; if (!h) return;
    const hit = getRanchHit(h); if (!hit || !confirm(`確定將 ${hit.nameJp} (${hit.birthYear}) 移出待買清單？`)) return;
    try { const r = await gasCall('deleteRanchHorse', { nameJp: hit.nameJp, birthYear: hit.birthYear, alsoDeleteActive: false }); if (r.ranch) APP.ranch = r.ranch; invalidateGraph(); APP.emit('ranch'); toast(`🗑️ 已移出待買：${hit.nameJp}`); } catch (err) { toast('❌ ' + err.message); }
  }));
  box.querySelectorAll('.en-ban-chk').forEach((chk) => chk.addEventListener('change', async () => {
    const h = shown[Number(chk.dataset.i)]; if (!h) return;
    const hNm = h.nameJp || h.nameEn || '', entry = h.birthYear ? `${hNm}(${h.birthYear})` : hNm;
    const curRoots = getBannedRootList(APP).map((r) => r.raw);
    let nextList = [];
    if (chk.checked) {
      const imp = previewBanImpact(h, APP), disp = formatHorseName(h, { owned: false }, APP).primary;
      if (!confirm(`確定封殺 ${disp} (${h.birthYear || '?'})？\n\n💥 連鎖屏蔽共 ${imp.count} 匹後代（含 S 級/高仔出 ${imp.sTierCount} 匹、白毛 ${imp.whiteCount} 匹）。`)) { chk.checked = false; return; }
      nextList = [...new Set([...curRoots, entry])];
    } else {
      nextList = curRoots.filter((x) => { const m = String(x || '').trim().match(/^([^(（]+)[(（]?(\d{4})?[)）]?$/); return !isSameBanRoot(h, m ? m[1].trim() : String(x || '').trim(), (m && m[2]) ? parseInt(m[2], 10) : 0); });
    }
    const valStr = nextList.filter(Boolean).join(',');
    const st = stageParamChange('BANNED_HISTORICAL_HORSES', valStr, '封殺防線', '已封殺史實馬清單（逗號分隔）', 'ban', chk.checked ? `⛔ 封殺：${h.nameJp}` : `✅ 解封：${h.nameJp}`, {}, APP);
    if (!st.ok) { chk.checked = !chk.checked; toast('⚠️ 08表未載入，無法暫存封殺'); }
    else toast(chk.checked ? `⛔ 已暫存封殺 ${h.nameJp}（點下方確認更新）` : `✅ 已暫存解除 ${h.nameJp} 封殺`, 2000);
  }));
}

export function renderEncyclopedia() {
  const pane = document.getElementById('pane-encyclopedia');
  if (!pane) return;
  if (!_shellMounted) mountEncycShell(pane);
  renderEncycBody(pane);
}

APP.onChange((reason) => {
  if (['all', 'master', 'bootstrap', 'ranch', 'time', 'lang', 'editMode', 'tab:encyclopedia'].includes(reason)) {
    if (APP.activeTab === 'encyclopedia') renderEncyclopedia();
  }
});
