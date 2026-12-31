// WP10 2026 V6.0.4 — 選配模式4 (M×N全能矩陣Pro：清爽種馬鈕＋雙層收合彈性海選5源＋08表自訂快選＋可調預篩提醒)
import { APP, gasCall, toast, openModalWithHistory, closeTopModal } from './api.js';
import { escHtml, normKey, invalidateGraph, formatHorseName } from './engine_graph.js';
import { calcBreedingWithSimDelta } from './engine_breeding.js';
import { loadLocalMarks } from './engine_filter_sort.js';
import { BRANCH_GOALS_PARAM_KEY, CHRONICLE_PARAM_KEY, ROLE_LIST, ROLE_LABELS, loadStrategyProfile, upsertScheduleParam } from './engine_strategy.js';
import { stageRanchUpsert, stageParamChange } from './engine_stage.js';
import {
  buildFounderMacroSnapshot, buildMxNMatrix, buildAICompactPacket,
  loadAISentMap, loadAIExportHistory, recordAIExport, parseAndValidateAIDecisionJson,
  loadBranchGoals, loadSaveChronicle, appendChronicleLine
} from './engine_ai_pack.js';
import {
  MAX_MATRIX_SIRES, MATRIX_POOLS, MATRIX_SORTS, MATRIX_PRESETS, DEFAULT_BUY_THRESHOLDS,
  normalizeBuyThresholds, getEditTargetYear, getYearBuySubLabel, formatFacilityModeZh,
  buildRanchBloodlineInventory, formatBloodStockText, buildMareMeritMap, makeMatrixHorseKey, buildRanchStatusMap,
  selectSiresByPreset, buildSireBadgeLabel, resolveMatrixMarePool, enrichMatrixStats, sortMatrixRows,
  buildProcurementReviewPacket, buildMasterWishPayload
} from './engine_matrix.js';
import {
  MATRIX_PRESETS_PARAM_KEY, DEFAULT_FLEX_FILTER, normalizeFlexFilter, getDefaultScoutPresets,
  loadLocalFlexState, saveLocalFlexState, loadMatrixScoutPresets, saveLocalScoutPresets,
  upsertScoutPreset, deleteScoutPreset, applyScoutPresetToState, detectStaleRanchForYear
} from './engine_matrix_presets.js';
import {
  renderSireChipsHtml, renderMatrixModeHeaderHtml, renderMasterPs5BarHtml, renderMatrixFilterBarHtml,
  renderAiImportModalShellHtml, renderAiImportPreviewHtml, renderHistoryCardHtml,
  renderFlexScoutBarHtml, renderPresetManagerBodyHtml, renderCellDetailBodyHtml, renderMatrixTableHtml
} from './engine_matrix_view.js';
import { getAssignMap, saveBreedAssignYear, applyBatchRoleChange, openBranchAnchorsModal } from './ui_strategy_bar.js';
import { createDefaultPs5Filter, resetPs5Filter, countActivePs5Filters, matchHorsePs5Filter, renderPs5PanelHtml, bindPs5Panel, renderIntakeRangeBarHtml, bindIntakeRangeBar, applyIntakeYearAutoWiden } from './ui_filter_panel.js';
import { openWashoutSandboxModal } from './ui_washout_modal.js';

const SYNC_HINT = '他機切換請重整頁面或點 ☁️ 全量重載';
const POOL_MAP = Object.fromEntries(MATRIX_POOLS), SORT_MAP = Object.fromEntries(MATRIX_SORTS);
const optHtml = (pairs, cur) => pairs.map(([k, l]) => `<option value="${escHtml(k)}" ${String(cur) === String(k) ? 'selected' : ''}>${escHtml(l)}</option>`).join('');
const LS_POOL_KEY = 'wp10_v593_mx_pool', LS_TH_KEY = 'wp10_v594_mx_th', LS_MTH_KEY = 'wp10_v595_mx_mth', LS_BWISH_KEY = 'wp10_v601_mx_bwish';
const lsGetM_ = (k, d) => { try { return (typeof localStorage !== 'undefined' && localStorage.getItem(k)) || d; } catch { return d; } };
const lsSetM_ = (k, v) => { try { if (typeof localStorage !== 'undefined') localStorage.setItem(k, String(v)); } catch {} };
const loadMxTh_ = () => { try { return normalizeBuyThresholds(JSON.parse(lsGetM_(LS_TH_KEY, '{}'))); } catch { return normalizeBuyThresholds(DEFAULT_BUY_THRESHOLDS); } };
const saveMxTh_ = (th) => lsSetM_(LS_TH_KEY, JSON.stringify(normalizeBuyThresholds(th)));

const MX = {
  sireKeys: new Set(), initialized: false, sireStackMode: false, sireQuery: '', showAllSires: true, focusSireQ: false,
  marePool: lsGetM_(LS_POOL_KEY, 'core_ranch'), th: loadMxTh_(),
  flex: loadLocalFlexState(), flexAdvOpen: false, flexUseTh: true, activePresetId: '',
  masterUseTh: lsGetM_(LS_MTH_KEY, '0') === '1', bloodIncWish: lsGetM_(LS_BWISH_KEY, '0') === '1', meetingType: 'APR_BREED',
  regionFilter: 'ALL', sysFilter: 'NO_ST', hideOwnedOrWish: false, onlyScarceBlood: false, onlyFutureFoal: false,
  onlyAceMare: false, ranchMark: 'ALL', ranchRole: 'ALL', fictTier: 'ALL',
  yearMin: 1972, yearMax: 1973, exactYear: 'ALL', yearInit: false, lastYr: 0,
  sim3C: false, estKijun: false, advOpen: false, ps5: createDefaultPs5Filter(),
  sortBy: 'max', sortDir: 'desc', displayLimit: 40, buyScope: 'TOP30',
  checkedRows: new Set(), showHistory: false
};
const _compatRefs_ = [MATRIX_PRESETS, buildSireBadgeLabel, getYearBuySubLabel, renderSireChipsHtml];

function syncMxYear_(force = false) {
  const gy = Number(APP.gameYear) || 1972;
  if (!force && MX.yearInit && MX.lastYr === gy) return;
  MX.yearInit = true; MX.lastYr = gy; MX.yearMin = gy; MX.yearMax = gy + 1; MX.exactYear = 'ALL';
}

function initDefaultSires_(allSires, localMarks) {
  if (MX.initialized || !allSires.length) return;
  MX.initialized = true; MX.sireKeys.clear();
  const aceTry = selectSiresByPreset(allSires, 'ACE', { maxSires: MAX_MATRIX_SIRES, localMarks }, APP);
  if (aceTry.selectedCount > 0) aceTry.keys.forEach((k) => MX.sireKeys.add(k));
  else allSires.slice(0, 10).forEach((s) => MX.sireKeys.add(makeMatrixHorseKey(s)));
}

function stagePresetsList_(nextList, labelText) {
  const clean = saveLocalScoutPresets(nextList);
  const st = stageParamChange(MATRIX_PRESETS_PARAM_KEY, clean, '矩陣海選', '矩陣母馬海選自訂快選(V6.0.4)', 'strategy', labelText, {}, APP);
  toast(st.ok ? `💾 ${labelText}（已暫存至待存條，按確認更新寫入08表）` : `💾 ${labelText}（已存本機，載入08表後可同步）`, 2400);
}

function snapshotCurrentAsPreset_(name, existingId = '') {
  return {
    id: existingId || undefined, name,
    regionFilter: MX.regionFilter, sysFilter: MX.sysFilter, sortBy: MX.sortBy, sortDir: MX.sortDir,
    useThresholds: MX.marePool === 'master_ps5' ? MX.masterUseTh : MX.flexUseTh,
    th: normalizeBuyThresholds(MX.th), flex: normalizeFlexFilter(MX.flex)
  };
}

function openPresetManagerModal_(onRerender) {
  const body = document.getElementById('editModalBody');
  if (!body) return;
  const draw = () => {
    const presets = loadMatrixScoutPresets(APP);
    body.innerHTML = renderPresetManagerBodyHtml(presets);
    body.querySelector('#pmClose')?.addEventListener('click', () => closeTopModal(false));
    body.querySelector('#pmDone')?.addEventListener('click', () => closeTopModal(false));
    body.querySelectorAll('.pm-overwrite').forEach((b) => b.addEventListener('click', () => {
      const t = presets.find((p) => p.id === b.dataset.pid); if (!t) return;
      const res = upsertScoutPreset(presets, snapshotCurrentAsPreset_(t.name, t.id));
      if (!res.ok) return toast('❌ ' + res.error);
      MX.activePresetId = res.preset.id;
      stagePresetsList_(res.presets, `更新海選快選「${t.name}」`);
      draw(); onRerender();
    }));
    body.querySelectorAll('.pm-del').forEach((b) => b.addEventListener('click', () => {
      const t = presets.find((p) => p.id === b.dataset.pid);
      if (!t || !confirm(`確定刪除海選快選「${t.name}」？`)) return;
      if (MX.activePresetId === t.id) MX.activePresetId = '';
      stagePresetsList_(deleteScoutPreset(presets, t.id), `刪除海選快選「${t.name}」`);
      draw(); onRerender();
    }));
    body.querySelector('#pmRestoreDef')?.addEventListener('click', () => {
      if (!confirm('確定還原為 4 組初始海選範本？')) return;
      MX.activePresetId = '';
      stagePresetsList_(getDefaultScoutPresets(), '還原4組預設海選快選');
      draw(); onRerender();
    });
  };
  draw();
  openModalWithHistory('editModal');
}

export function openAIDecisionImportModal(onApplied = null) {
  const body = document.getElementById('editModalBody');
  if (!body) return;
  let lastParsed = null;
  body.innerHTML = renderAiImportModalShellHtml();
  openModalWithHistory('editModal');
  body.querySelector('#aiImpClose')?.addEventListener('click', () => closeTopModal(false));
  const pvBox = body.querySelector('#aiImpPreview'), commitBtn = body.querySelector('#aiImpCommit');
  body.querySelector('#aiImpParse')?.addEventListener('click', () => {
    const r = parseAndValidateAIDecisionJson(body.querySelector('#aiImpTxt').value, APP);
    lastParsed = r;
    commitBtn.disabled = !r.ok || r.totalValidOps === 0;
    pvBox.innerHTML = renderAiImportPreviewHtml(r, APP);
  });
  commitBtn?.addEventListener('click', async () => {
    if (!lastParsed || !lastParsed.ok || lastParsed.totalValidOps === 0) return;
    commitBtn.disabled = true;
    const p = lastParsed, notes = [], localMarks = loadLocalMarks();
    try {
      if (p.wishAdd && p.wishAdd.length) {
        p.wishAdd.forEach((w) => stageRanchUpsert(buildMasterWishPayload(w.horse, { isDirectBuy: false, region: w.region || undefined, mark: w.mark || undefined, note: w.note, localMarks }, APP), null, 'wish', APP));
        notes.push(`待買暫存${p.wishAdd.length}`);
      }
      if (p.assignments.length) {
        const am = getAssignMap(p.year);
        p.assignments.forEach((a) => { am[a.damKey] = { sireName: a.sireName, damName: a.damName, backupSire: a.backupSire, exp: a.exp }; });
        await saveBreedAssignYear(am, p.year); notes.push(`配種${p.assignments.length}`);
      }
      if (p.roles.length) {
        const byR = new Map(); p.roles.forEach((r) => { if (!byR.has(r.role)) byR.set(r.role, []); byR.get(r.role).push({ nameJp: r.nameJp, birthYear: r.birthYear }); });
        for (const [role, items] of byR.entries()) await applyBatchRoleChange(items, role);
        notes.push(`角色${p.roles.length}`);
      }
      if (p.marks.length) {
        const byM = new Map(); p.marks.forEach((m) => { if (!byM.has(m.mark)) byM.set(m.mark, []); byM.get(m.mark).push({ nameJp: m.nameJp, birthYear: m.birthYear }); });
        for (const [mk, items] of byM.entries()) { const r = await gasCall('batchSetHorseMark', { items, mark: mk, syncToActive: true }); if (Array.isArray(r.ranch)) APP.ranch = r.ranch; }
        notes.push(`印記${p.marks.length}`);
      }
      if (p.regionMoves.length) {
        const byReg = new Map(); p.regionMoves.forEach((m) => { if (!byReg.has(m.region)) byReg.set(m.region, []); byReg.get(m.region).push({ nameJp: m.nameJp, birthYear: m.birthYear }); });
        for (const [reg, items] of byReg.entries()) {
          const r = await gasCall('batchUpdateRegion', { items, region: reg });
          if (Array.isArray(r.ranch)) APP.ranch = r.ranch;
          if (Array.isArray(r.activeHorses) && !APP.scheduleDirty) APP.activeHorses = r.activeHorses;
        }
        notes.push(`跨洲${p.regionMoves.length}`);
      }
      if (p.goalsDone.length || p.chronicleAdd) {
        let sp = APP.scheduleParams;
        if (p.goalsDone.length) {
          const gs = loadBranchGoals(APP).map((g) => p.goalsDone.includes(g.id) ? Object.assign({}, g, { done: true }) : g);
          const upG = upsertScheduleParam(sp, BRANCH_GOALS_PARAM_KEY, gs, '始祖宏觀', '分家目標看板(V5.6)'); if (upG.ok) sp = upG.params;
        }
        if (p.chronicleAdd) {
          const upC = upsertScheduleParam(sp, CHRONICLE_PARAM_KEY, appendChronicleLine(loadSaveChronicle(APP), p.chronicleAdd), '始祖宏觀', '存檔編年史15行(V5.6)'); if (upC.ok) sp = upC.params;
        }
        if (sp !== APP.scheduleParams) {
          const r = await gasCall('saveParams', { scheduleParams: sp });
          APP.scheduleParams = Array.isArray(r.scheduleParams) ? r.scheduleParams : sp; notes.push('08表');
        }
      }
      invalidateGraph(); APP.emit('all'); closeTopModal(false);
      const onlyW = Boolean(p.wishAdd && p.wishAdd.length) && !p.assignments.length && !p.roles.length && !p.marks.length && !p.regionMoves.length && !p.goalsDone.length && !p.chronicleAdd;
      toast(onlyW ? `🛒 已暫存待買 ${p.wishAdd.length} 匹（點下方確認更新寫入雲端）` : `✅ 已套用 AI 決策（${notes.join('・')}）；${SYNC_HINT}`, 4200);
      if (onApplied) onApplied();
    } catch (err) { commitBtn.disabled = false; toast('❌ 寫入失敗：' + err.message, 5000); }
  });
}

function openCellDetailModal_(row, cell, matrix, isMasterPool, onRerender) {
  const body = document.getElementById('editModalBody');
  if (!body || !row || !cell) return;
  const gy = Number(APP.gameYear) || 1972, res = cell.res, localMarks = loadLocalMarks();
  const simPack = (MX.ps5.simEstSires || []).length ? calcBreedingWithSimDelta(cell.sire, row.mare, matrix.calcOpts, APP) : null;
  const assignMap = getAssignMap(gy), assigned = !isMasterPool && assignMap[row.rowKey];
  const canLock = !isMasterPool && row.mare.ranchStatus === '在籍中' && !res.forbidden;
  const sameLock = assigned && assigned.sireName === cell.sire.nameJp;
  body.innerHTML = renderCellDetailBodyHtml(row, cell, { simPack, isMasterPool, canLock, sameLock }, APP);
  openModalWithHistory('editModal');
  body.querySelector('#mxDetClose')?.addEventListener('click', () => closeTopModal(false));
  body.querySelector('#mxDetDone')?.addEventListener('click', () => closeTopModal(false));
  body.querySelector('#mxDetLock')?.addEventListener('click', async () => {
    const am = getAssignMap(gy);
    if (sameLock) delete am[row.rowKey];
    else am[row.rowKey] = { sireName: cell.sire.nameJp, damName: row.mare.nameJp, exp: res.explosion };
    await saveBreedAssignYear(am, gy); closeTopModal(false); if (onRerender) onRerender();
  });
  const doStage = (direct, forceMax = false) => {
    const ex = direct ? (APP.ranch || []).find((x) => normKey(x.nameJp) === normKey(row.mare.nameJp) && Number(x.birthYear) === Number(row.mare.birthYear)) : null;
    const pl = buildMasterWishPayload(row.mare, { isDirectBuy: direct, forceMax79: forceMax, localMarks }, APP);
    stageRanchUpsert(pl, ex ? { nameJp: ex.nameJp, birthYear: ex.birthYear } : null, direct ? 'buy' : 'wish', APP);
    toast(`${forceMax ? '⚡ 已暫存買入魔改79/S+' : (direct ? '✅ 已暫存買入' : '🛒 已暫存待買')}：${formatHorseName(row.mare, { owned: false }, APP).primary} → ${pl.ranchStatus}（點下方確認更新）`, 2200);
    closeTopModal(false); if (onRerender) onRerender();
  };
  body.querySelector('#mxDetWish')?.addEventListener('click', () => doStage(false, false));
  body.querySelector('#mxDetBuy')?.addEventListener('click', () => doStage(true, false));
  body.querySelector('#mxDetBuyMax')?.addEventListener('click', () => doStage(true, true));
}

export function renderMatrixAiPanel(pane, ST, ctxBag) {
  const { graph, banned, offIdx, siresPack, onRerender } = ctxBag;
  void _compatRefs_;
  syncMxYear_(false);
  const gy = Number(APP.gameYear) || 1972, prof = loadStrategyProfile(APP), localMarks = loadLocalMarks();
  const ranchLookup = buildRanchStatusMap(APP);
  const allSires = [...siresPack.aceOwnSires, ...siresPack.ownedSires, ...siresPack.youngOwnSires, ...siresPack.futureSires];
  initDefaultSires_(allSires, localMarks);
  pane.querySelector('#brPreviewBanner').innerHTML = '';
  pane.querySelector('#brAssignBar').innerHTML = '';
  pane.querySelector('#brSortBar').innerHTML = '';
  const selectedSires = allSires.filter((s) => MX.sireKeys.has(makeMatrixHorseKey(s))).slice(0, MAX_MATRIX_SIRES);
  const qLow = MX.sireQuery.trim().toLowerCase();
  const visibleSires = qLow ? allSires.filter((s) => `${s.nameJp || ''} ${s.nameEn || ''} ${s.note || ''}`.toLowerCase().includes(qLow)) : allSires;
  const filterCtx = { graph, offspringIdx: offIdx, localMarks, gameYear: gy, editWindow: APP.editWindow, appCtx: APP };
  const bloodInv = buildRanchBloodlineInventory(graph, APP, { includeWish: MX.bloodIncWish, gameYear: gy });
  const meritMap = buildMareMeritMap(APP), presets = loadMatrixScoutPresets(APP);
  const staleInfo = detectStaleRanchForYear(APP.ranch || [], gy);

  const poolRes = resolveMatrixMarePool({
    marePool: MX.marePool, flexFilter: MX.marePool === 'year_buy_both' ? MX.flex : null,
    buyThresholds: MX.th, useThresholds: MX.flexUseTh, applyThresholdsInMaster: MX.masterUseTh,
    preCap: MX.marePool === 'year_buy_both' ? MX.flex.preCap : 240,
    preSort: MX.marePool === 'year_buy_both' ? MX.flex.preSort : 'composite',
    gameYear: gy, editWindow: APP.editWindow,
    graph, banned, ranchLookup, localMarks, bloodInv, offspringIdx: offIdx, regionFilter: MX.regionFilter, sysFilter: MX.sysFilter,
    hideOwnedOrWish: MX.hideOwnedOrWish, onlyScarceBlood: MX.onlyScarceBlood, onlyFutureFoal: MX.onlyFutureFoal,
    onlyAceMare: MX.onlyAceMare, ranchMark: MX.ranchMark, ranchRole: MX.ranchRole, fictTier: MX.fictTier, strategyProfile: prof,
    yearMin: MX.yearMin, yearMax: MX.yearMax, exactYear: MX.exactYear, ps5: MX.ps5,
    matchPs5Fn: (h, ps5NoSex) => matchHorsePs5Filter(h, ps5NoSex, filterCtx)
  }, APP);

  const macro = buildFounderMacroSnapshot(APP, { graph, strategyProfile: prof });
  const rawMatrix = buildMxNMatrix(selectedSires, poolRes.mares, {
    graph, offspringIdx: offIdx, strategyProfile: prof, facilityMode: prof.facilityMode,
    simTripleCrown: MX.sim3C, estKijun: MX.estKijun, simEstablishedSires: MX.ps5.simEstSires
  }, APP);
  const matrix = enrichMatrixStats(rawMatrix, { graph, ranchLookup, bloodInv, meritMap, specialMap: poolRes.specialMap, editWindow: APP.editWindow, isMasterPool: poolRes.isMasterPool }, APP);
  matrix.rows = sortMatrixRows(matrix.rows, MX.sortBy, MX.sortDir);
  const sentMap = loadAISentMap(), logs = loadAIExportHistory();
  const fullPkt = buildAICompactPacket(matrix, { meetingType: MX.meetingType, mode: 'FULL', macro, graph }, APP);
  const diffPkt = buildAICompactPacket(matrix, { meetingType: MX.meetingType, mode: 'DIFF_ONLY', macro, graph }, APP);
  const sortLabel = MX.sortBy.startsWith('sire:') ? `單公:${(matrix.sireMeta[Number(MX.sortBy.split(':')[1])] || {}).shortName || '?'}` : (SORT_MAP[MX.sortBy] || MX.sortBy);
  const makeBuyPkt = () => buildProcurementReviewPacket(matrix, { macro, graph, scope: MX.buyScope, checkedKeys: MX.checkedRows, sortLabel, poolLabel: POOL_MAP[MX.marePool], isMasterPool: poolRes.isMasterPool }, APP);
  const buyPkt = makeBuyPkt();

  pane.querySelector('#brModeHeader').innerHTML = renderMatrixModeHeaderHtml({
    macro, isMasterPool: poolRes.isMasterPool, marePool: MX.marePool, ps5Cnt: countActivePs5Filters(MX.ps5, true),
    advOpen: MX.advOpen, meetingType: MX.meetingType, fullPkt, diffPkt, buyScope: MX.buyScope,
    checkedSize: MX.checkedRows.size, buyPkt, logsLen: logs.length, selectedCount: selectedSires.length,
    allSiresLen: allSires.length, sireStackMode: MX.sireStackMode, sireQuery: MX.sireQuery,
    showAllSires: MX.showAllSires, visibleSires, sireKeys: MX.sireKeys, localMarks
  }, APP);

  const mCtrl = pane.querySelector('#brMasterCtrls');
  if (MX.marePool === 'year_buy_both') {
    mCtrl.innerHTML = renderFlexScoutBarHtml({
      gy, editTY: getEditTargetYear(gy, APP.editWindow), flex: MX.flex, presets, activePresetId: MX.activePresetId,
      flexAdvOpen: MX.flexAdvOpen, useThresholds: MX.flexUseTh, th: MX.th,
      regionFilter: MX.regionFilter, hideOwnedOrWish: MX.hideOwnedOrWish, staleInfo
    });
  } else if (MX.marePool === 'master_ps5') {
    mCtrl.innerHTML = renderMasterPs5BarHtml({
      gy, yearMin: MX.yearMin, yearMax: MX.yearMax, exactYear: MX.exactYear, ageChips: MX.ps5.ageChips,
      regionFilter: MX.regionFilter, hideOwnedOrWish: MX.hideOwnedOrWish, masterUseTh: MX.masterUseTh, th: MX.th
    });
  } else {
    const regSel = `<select id="mxRegF" class="w-auto">${optHtml([['ALL', '全區'], ['JP', 'JP'], ['US', 'US'], ['EU', 'EU']], MX.regionFilter)}</select>`;
    mCtrl.innerHTML = `<div class="ctl-row" style="margin-top:5px;margin-bottom:0"><span class="filter-lbl">🏷️母馬快篩：</span><label class="chk-lbl" style="color:var(--gold)"><input type="checkbox" id="mxOnlyAceMare" ${MX.onlyAceMare ? 'checked' : ''} class="w-auto">👑僅主力</label><select id="mxRanchMark" class="w-auto">${optHtml([['ALL', '全印記'], ['TOP2', '★+◎'], ...['★', '◎', '◯', '▲', '△'].map((m) => [m, `印:${m}`])], MX.ranchMark)}</select><select id="mxRanchRole" class="w-auto">${optHtml([['ALL', '全角色'], ['UNSET', '未設角色'], ...ROLE_LIST.filter(Boolean).map((r) => [r, ROLE_LABELS[r] || r])], MX.ranchRole)}</select><select id="mxFictTier" class="w-auto">${optHtml([['ALL', '全體質'], ['KEEP', '🟢必留'], ['HOLD', '🟡保底'], ['REJECT', '🔴淘汰'], ['UNKNOWN', '⚪待填']], MX.fictTier)}</select>${regSel}</div>`;
  }

  const fBar = pane.querySelector('#brFilterCtrls');
  fBar.innerHTML = renderMatrixFilterBarHtml({
    sysFilter: MX.sysFilter, onlyScarceBlood: MX.onlyScarceBlood, onlyFutureFoal: MX.onlyFutureFoal,
    sim3C: MX.sim3C, estKijun: MX.estKijun, sortBy: MX.sortBy, sortLabel, sortDir: MX.sortDir,
    displayLimit: MX.displayLimit, checkedSize: MX.checkedRows.size, bloodInv,
    intakeBarHtml: renderIntakeRangeBarHtml(MX.ps5, 'mx'), isMasterPool: poolRes.isMasterPool
  });
  bindIntakeRangeBar(fBar, MX.ps5, () => {
    if (MX.marePool === 'master_ps5') applyIntakeYearAutoWiden(MX, MX.ps5, gy, 'yearMin', 'yearMax');
    onRerender();
  });

  const advBox = pane.querySelector('#brAdvDrawer');
  advBox.style.display = MX.advOpen ? 'block' : 'none';
  if (MX.advOpen) {
    advBox.innerHTML = renderPs5PanelHtml(MX.ps5, { isBreed: true, hideSex: true });
    bindPs5Panel(advBox, MX.ps5, () => {
      if (MX.marePool === 'master_ps5') {
        applyIntakeYearAutoWiden(MX, MX.ps5, gy, 'yearMin', 'yearMax');
        if (MX.ps5.sources.has('BROOD') && MX.yearMin >= gy && MX.exactYear === 'ALL') MX.yearMin = Math.max(1955, gy - 10);
      }
      onRerender();
    });
  }

  const shownRows = matrix.rows.slice(0, MX.displayLimit);
  const capWarnHtml = poolRes.preCapped
    ? ` <span style="color:var(--orange);font-weight:700">⚠️ 已撞滿預篩上限（原 ${poolRes.totalBeforeCap} → 取前 ${poolRes.mares.length}・可展開進階調高至 500 或縮窄條件）</span>`
    : '';
  pane.querySelector('#brSummaryLine').innerHTML = `📊 M×N 熱力矩陣：<strong>${selectedSires.length} 種馬 × ${matrix.rows.length} 母馬</strong>${capWarnHtml}｜顯示 <strong>${shownRows.length}</strong> 列（${escHtml(sortLabel)}・施設基準:${escHtml(formatFacilityModeZh(prof.facilityMode))}）｜<span class="muted">點表頭排序・點分數看明細・綠≥29・藍26–28・★SP昇華Lv2</span>`;
  const listBox = pane.querySelector('#brResultList');
  listBox.innerHTML = (MX.showHistory ? renderHistoryCardHtml(logs) : '') + renderMatrixTableHtml(matrix, shownRows, { localMarks, sentMap, assignMap: getAssignMap(gy), checkedRows: MX.checkedRows, isMasterPool: poolRes.isMasterPool, sortBy: MX.sortBy, sortDir: MX.sortDir }, APP);

  const bind = (sel, ev, fn) => pane.querySelector(sel)?.addEventListener(ev, fn);
  const setPool_ = (val) => { MX.marePool = val; lsSetM_(LS_POOL_KEY, val); MX.checkedRows.clear(); if (MX.buyScope === 'CHECKED') MX.buyScope = 'TOP30'; MX.meetingType = (val === 'year_buy_both' || val === 'master_ps5') ? 'BUY_MARES' : 'APR_BREED'; onRerender(); };
  bind('#mxMarePool', 'change', (e) => setPool_(e.target.value));
  bind('#mxModeOwn', 'click', () => setPool_('core_ranch'));
  bind('#mxModeBuy', 'click', () => setPool_('year_buy_both'));
  bind('#mxMeetingSel', 'change', (e) => { MX.meetingType = e.target.value; onRerender(); });
  bind('#mxBuyScope', 'change', (e) => { MX.buyScope = e.target.value; onRerender(); });
  bind('#mxToggleAdv', 'click', () => { MX.advOpen = !MX.advOpen; onRerender(); });
  bind('#mxToggleHist', 'click', () => { MX.showHistory = !MX.showHistory; onRerender(); });
  bind('#mxImportJson', 'click', () => openAIDecisionImportModal(onRerender));
  bind('#mxOpenWashout', 'click', () => openWashoutSandboxModal('washout', onRerender));
  bind('#mxOpenSolver', 'click', () => openWashoutSandboxModal('solver', onRerender));
  bind('#mxEditAnchors', 'click', () => openBranchAnchorsModal(onRerender));
  bind('#mxSireStack', 'change', (e) => { MX.sireStackMode = e.target.checked; onRerender(); });
  bind('#mxToggleAllSires', 'click', () => { MX.showAllSires = !MX.showAllSires; onRerender(); });

  let sComp = false, sTmr = null;
  const sqEl = pane.querySelector('#mxSireQuery');
  if (MX.focusSireQ && sqEl) { MX.focusSireQ = false; sqEl.focus(); sqEl.setSelectionRange(sqEl.value.length, sqEl.value.length); }
  sqEl?.addEventListener('compositionstart', () => { sComp = true; });
  sqEl?.addEventListener('compositionend', () => { sComp = false; MX.sireQuery = sqEl.value; MX.focusSireQ = true; onRerender(); });
  sqEl?.addEventListener('input', () => { if (sComp) return; clearTimeout(sTmr); sTmr = setTimeout(() => { MX.sireQuery = sqEl.value; MX.focusSireQ = true; onRerender(); }, 180); });

  const applySirePreset_ = (pk) => {
    if (!pk) return;
    const res = selectSiresByPreset(allSires, pk, { maxSires: MAX_MATRIX_SIRES, stack: MX.sireStackMode, currentKeys: MX.sireKeys, localMarks, strategyProfile: prof }, APP);
    MX.sireKeys = res.keys;
    toast(pk === 'CLEAR' ? '🧹 已清空種馬' : (res.overflowCount > 0 ? `⚡ 已選 ${res.selectedCount}/${MAX_MATRIX_SIRES} 匹（另 ${res.overflowCount} 匹超額未列）` : `✅ 已選 ${res.selectedCount} 匹種馬（命中 ${res.matchedCount}）`), 2200);
    onRerender();
  };
  pane.querySelectorAll('.mx-sire-preset').forEach((b) => b.addEventListener('click', () => applySirePreset_(b.dataset.pk)));
  bind('#mxSirePresetMore', 'change', (e) => { applySirePreset_(e.target.value); e.target.value = ''; });
  bind('#mxBloodIncWish', 'change', (e) => { MX.bloodIncWish = e.target.checked; lsSetM_(LS_BWISH_KEY, MX.bloodIncWish ? '1' : '0'); onRerender(); });
  pane.querySelectorAll('.mx-sire-chk').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.sk;
    if (MX.sireKeys.has(k)) MX.sireKeys.delete(k);
    else if (MX.sireKeys.size >= MAX_MATRIX_SIRES) return toast(`最多同時勾選 ${MAX_MATRIX_SIRES} 匹種馬`);
    else MX.sireKeys.add(k);
    onRerender();
  }));

  const updFlex = (patch) => { MX.flex = saveLocalFlexState(Object.assign({}, MX.flex, patch)); MX.activePresetId = ''; onRerender(); };
  pane.querySelectorAll('.mx-scout-preset').forEach((b) => b.addEventListener('click', () => {
    const hit = presets.find((p) => p.id === b.dataset.pid); if (!hit) return;
    applyScoutPresetToState(MX, hit, normalizeBuyThresholds);
    saveLocalFlexState(MX.flex); saveMxTh_(MX.th);
    toast(`⚡ 已套用海選快選「${hit.name}」（保留種馬與PS5進階篩選）`, 2000);
    onRerender();
  }));
  bind('#mxPresetSave', 'click', () => {
    const curHit = presets.find((p) => p.id === MX.activePresetId);
    const nm = prompt('請輸入此組海選快選名稱（同名稱將自動覆蓋）：', curHit ? curHit.name : '🎯我的海選');
    if (!nm || !nm.trim()) return;
    const res = upsertScoutPreset(presets, snapshotCurrentAsPreset_(nm.trim()));
    if (!res.ok) return toast('❌ ' + res.error, 3200);
    MX.activePresetId = res.preset.id;
    stagePresetsList_(res.presets, `${res.mode === 'updated' ? '覆蓋' : '新增'}海選快選「${res.preset.name}」`);
    onRerender();
  });
  bind('#mxPresetMgr', 'click', () => openPresetManagerModal_(onRerender));
  pane.querySelectorAll('.mx-flex-src').forEach((chk) => chk.addEventListener('change', () => updFlex({ sources: Object.assign({}, MX.flex.sources, { [chk.dataset.fsrc]: chk.checked }) })));
  bind('#mxFlexUseTh', 'change', (e) => { MX.flexUseTh = e.target.checked; MX.activePresetId = ''; onRerender(); });
  bind('#mxToggleFlexAdv', 'click', () => { MX.flexAdvOpen = !MX.flexAdvOpen; onRerender(); });
  bind('#mxFlexYMode', 'change', (e) => updFlex({ yearMode: e.target.value }));
  bind('#mxFlexYMin', 'change', (e) => updFlex({ yearMin: e.target.value }));
  bind('#mxFlexYMax', 'change', (e) => updFlex({ yearMax: e.target.value }));
  bind('#mxFlexRelMin', 'change', (e) => updFlex({ relMin: e.target.value }));
  bind('#mxFlexRelMax', 'change', (e) => updFlex({ relMax: e.target.value }));
  bind('#mxFlexMaxAge', 'change', (e) => updFlex({ maxAge: e.target.value }));
  bind('#mxFlexMinBLeft', 'change', (e) => updFlex({ minBreedYearsLeft: e.target.value }));
  bind('#mxFlexRRMin', 'change', (e) => updFlex({ raceRetireMin: e.target.value }));
  bind('#mxFlexRRMax', 'change', (e) => updFlex({ raceRetireMax: e.target.value }));
  bind('#mxFlexPreCap', 'change', (e) => updFlex({ preCap: Number(e.target.value) || 320 }));
  bind('#mxFlexPreSort', 'change', (e) => updFlex({ preSort: e.target.value }));
  bind('#mxFlexClearAdv', 'click', () => updFlex({ yearMode: 'NONE', yearMin: null, yearMax: null, maxAge: null, minBreedYearsLeft: 0, raceRetireMin: null, raceRetireMax: null, preCap: 320, preSort: 'kodashi' }));

  bind('#mxMasterUseTh', 'change', (e) => { MX.masterUseTh = e.target.checked; lsSetM_(LS_MTH_KEY, MX.masterUseTh ? '1' : '0'); onRerender(); });
  const updTh = (k, v) => { MX.th = normalizeBuyThresholds(Object.assign({}, MX.th, { [k]: v })); saveMxTh_(MX.th); MX.activePresetId = ''; onRerender(); };
  bind('#mxBroodMinK', 'change', (e) => updTh('broodMinK', e.target.value));
  bind('#mxRaceMinK', 'change', (e) => updTh('raceMinK', e.target.value));
  bind('#mxAllowSpec', 'change', (e) => updTh('allowSpecial', e.target.checked));
  bind('#mxSpecMinK', 'change', (e) => updTh('specialMinK', e.target.value));
  bind('#mxSpecUniq', 'change', (e) => updTh('specialUnique', e.target.checked));
  bind('#mxSpecFit3', 'change', (e) => updTh('specialFit3', e.target.value));
  bind('#mxSpecCoat', 'change', (e) => updTh('specialRareCoat', e.target.checked));
  bind('#mxSpecFac', 'change', (e) => updTh('specialFactor2', e.target.checked));

  pane.querySelectorAll('.mx-age-chip').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.mage; MX.exactYear = 'ALL';
    if (k === 'ALL_YRS') { MX.ps5.ageChips.clear(); MX.yearMin = 1940; MX.yearMax = 2035; }
    else if (MX.ps5.ageChips.has(k)) MX.ps5.ageChips.delete(k);
    else { MX.ps5.ageChips.add(k); MX.yearMin = 1940; MX.yearMax = 2035; }
    onRerender();
  }));
  bind('#mxRegF', 'change', (e) => { MX.regionFilter = e.target.value; onRerender(); });
  bind('#mxHideOwn', 'change', (e) => { MX.hideOwnedOrWish = e.target.checked; onRerender(); });
  bind('#mxYMin', 'change', (e) => { MX.yearMin = Number(e.target.value) || 1950; MX.exactYear = 'ALL'; MX.ps5.ageChips.clear(); onRerender(); });
  bind('#mxYMax', 'change', (e) => { MX.yearMax = Number(e.target.value) || 2030; MX.exactYear = 'ALL'; MX.ps5.ageChips.clear(); onRerender(); });
  bind('#mxExactYear', 'change', (e) => { MX.exactYear = e.target.value; MX.ps5.ageChips.clear(); onRerender(); });
  bind('#mxOnlyAceMare', 'change', (e) => { MX.onlyAceMare = e.target.checked; onRerender(); });
  bind('#mxRanchMark', 'change', (e) => { MX.ranchMark = e.target.value; onRerender(); });
  bind('#mxRanchRole', 'change', (e) => { MX.ranchRole = e.target.value; onRerender(); });
  bind('#mxFictTier', 'change', (e) => { MX.fictTier = e.target.value; onRerender(); });
  bind('#mxSysF', 'change', (e) => { MX.sysFilter = e.target.value; onRerender(); });
  bind('#mxOnlyScarce', 'change', (e) => { MX.onlyScarceBlood = e.target.checked; onRerender(); });
  bind('#mxOnlyFutFoal', 'change', (e) => { MX.onlyFutureFoal = e.target.checked; onRerender(); });
  bind('#mxSim3C', 'change', (e) => { MX.sim3C = e.target.checked; onRerender(); });
  bind('#mxEstKj', 'change', (e) => { MX.estKijun = e.target.checked; onRerender(); });
  bind('#mxSortBy', 'change', (e) => { MX.sortBy = e.target.value; MX.sortDir = (e.target.value === 'age' || e.target.value === 'intake_year') ? 'asc' : 'desc'; onRerender(); });
  bind('#mxSortDir', 'click', () => { MX.sortDir = MX.sortDir === 'desc' ? 'asc' : 'desc'; onRerender(); });
  bind('#mxDispLim', 'change', (e) => { MX.displayLimit = Number(e.target.value) || 40; onRerender(); });
  bind('#mxChkTop20', 'click', () => { matrix.rows.slice(0, 20).forEach((r) => MX.checkedRows.add(r.rowKey)); MX.buyScope = 'CHECKED'; toast('☑ 已勾選前20匹送AI複判'); onRerender(); });
  bind('#mxBatchBuyMax', 'click', () => {
    const targets = matrix.rows.filter((r) => MX.checkedRows.has(r.rowKey) && (!r.inRanchStatus || r.inRanchStatus === '待買清單'));
    if (!targets.length) return toast('⚠️ 勾選列皆已在籍，無需重複買入');
    let potCnt = 0;
    targets.forEach((r) => {
      const ex = (APP.ranch || []).find((x) => normKey(x.nameJp) === normKey(r.mare.nameJp) && Number(x.birthYear) === Number(r.mare.birthYear));
      const pl = buildMasterWishPayload(r.mare, { isDirectBuy: true, forceMax79: true, localMarks }, APP);
      if (String(pl.growth || '').includes('鍋底')) potCnt++;
      stageRanchUpsert(pl, ex ? { nameJp: ex.nameJp, birthYear: ex.birthYear } : null, 'buy', APP);
    });
    MX.checkedRows.clear(); if (MX.buyScope === 'CHECKED') MX.buyScope = 'TOP30';
    toast(`⚡ 已暫存批次買入魔改79/S+ 共 ${targets.length} 匹${potCnt ? `（${potCnt}匹幼駒補鍋底）` : ''}（點下方確認更新）`, 2800);
    onRerender();
  });
  bind('#mxChkClear', 'click', () => { MX.checkedRows.clear(); if (MX.buyScope === 'CHECKED') MX.buyScope = 'TOP30'; onRerender(); });
  bind('#mxResetAll', 'click', () => {
    resetPs5Filter(MX.ps5); MX.ps5.simEstSires = []; MX.sysFilter = 'NO_ST'; MX.regionFilter = 'ALL';
    MX.onlyAceMare = false; MX.ranchMark = 'ALL'; MX.ranchRole = 'ALL'; MX.fictTier = 'ALL';
    MX.hideOwnedOrWish = false; MX.onlyScarceBlood = false; MX.onlyFutureFoal = false;
    MX.masterUseTh = false; lsSetM_(LS_MTH_KEY, '0'); MX.flexUseTh = true; MX.activePresetId = '';
    MX.flex = saveLocalFlexState(DEFAULT_FLEX_FILTER);
    MX.th = normalizeBuyThresholds(DEFAULT_BUY_THRESHOLDS); saveMxTh_(MX.th); syncMxYear_(true); onRerender();
  });

  listBox.querySelectorAll('.mx-th-sort').forEach((th) => th.addEventListener('click', () => {
    const sk = th.dataset.sk;
    if (MX.sortBy === sk) MX.sortDir = MX.sortDir === 'desc' ? 'asc' : 'desc'; else { MX.sortBy = sk; MX.sortDir = 'desc'; }
    onRerender();
  }));
  const rowPSys = new Map(matrix.rows.map((r) => [r.rowKey, r.bloodInfo ? r.bloodInfo.parentKey : '']));
  const refreshBloodBadges_ = () => {
    const addMap = new Map();
    MX.checkedRows.forEach((rk) => { const pk = rowPSys.get(rk); if (pk) addMap.set(pk, (addMap.get(pk) || 0) + 1); });
    listBox.querySelectorAll('.mx-bld-bdg').forEach((el) => {
      const pk = el.dataset.psys, base = Number(el.dataset.base || 0), add = addMap.get(pk) || 0, tot = base + add;
      el.textContent = formatBloodStockText(base, add);
      el.className = `badge ${tot === 0 ? 'b-ok' : (tot === 1 ? 'b-sp' : (tot >= 4 ? 'b-danger' : 'b-muted'))} mx-bld-bdg`;
    });
  };
  refreshBloodBadges_();
  listBox.querySelectorAll('.mx-row-chk').forEach((chk) => chk.addEventListener('change', () => {
    if (chk.checked) MX.checkedRows.add(chk.dataset.rk); else MX.checkedRows.delete(chk.dataset.rk);
    refreshBloodBadges_();
    const opt = pane.querySelector('#mxBuyScope option[value="CHECKED"]');
    if (opt) opt.textContent = `僅勾選(${MX.checkedRows.size})`;
    const buyBtn = pane.querySelector('#mxCopyBuy');
    if (buyBtn && MX.buyScope === 'CHECKED') buyBtn.textContent = `🛒 複製採購複判包(~${makeBuyPkt().estTokens}t)`;
  }));
  listBox.querySelectorAll('.mx-cell-det').forEach((td) => td.addEventListener('click', () => {
    const row = shownRows[Number(td.dataset.ri)], cell = row && row.cells[Number(td.dataset.ci)];
    if (row && cell) openCellDetailModal_(row, cell, matrix, poolRes.isMasterPool, onRerender);
  }));
  listBox.querySelectorAll('.mx-add-wish').forEach((b) => b.addEventListener('click', () => {
    const row = shownRows[Number(b.dataset.ri)]; if (!row) return;
    stageRanchUpsert(buildMasterWishPayload(row.mare, { isDirectBuy: false, localMarks }, APP), null, 'wish', APP);
    toast(`🛒 已暫存待買：${formatHorseName(row.mare, { owned: false }, APP).primary}（點下方確認更新）`, 2000); onRerender();
  }));
  listBox.querySelectorAll('.mx-buy-max').forEach((b) => b.addEventListener('click', () => {
    const row = shownRows[Number(b.dataset.ri)]; if (!row) return;
    const ex = (APP.ranch || []).find((x) => normKey(x.nameJp) === normKey(row.mare.nameJp) && Number(x.birthYear) === Number(row.mare.birthYear));
    const pl = buildMasterWishPayload(row.mare, { isDirectBuy: true, forceMax79: true, localMarks }, APP);
    stageRanchUpsert(pl, ex ? { nameJp: ex.nameJp, birthYear: ex.birthYear } : null, 'buy', APP);
    toast(`⚡ 已暫存買入魔改79/S+：${formatHorseName(row.mare, { owned: false }, APP).primary} → ${pl.ranchStatus}${String(pl.growth || '').includes('鍋底') ? '(鍋底)' : ''}（點下方確認更新）`, 2400);
    onRerender();
  }));
  const doCopy = async (pkt, label) => {
    await navigator.clipboard.writeText(pkt.text).catch(() => {});
    recordAIExport({ meetingType: pkt.meetingType, mode: pkt.mode, sireNames: selectedSires.map((s) => s.nameJp), rowCount: pkt.rowCount, estTokens: pkt.estTokens, payload: pkt.text }, pkt.rowHashes || {});
    toast(`📋 已複製 ${label}（${pkt.rowCount}母×${selectedSires.length}公・~${pkt.estTokens} tok）`); onRerender();
  };
  bind('#mxCopyFull', 'click', () => doCopy(fullPkt, '完整AI戰情包'));
  bind('#mxCopyDiff', 'click', () => doCopy(diffPkt, '差異AI戰情包'));
  bind('#mxCopyBuy', 'click', () => doCopy(makeBuyPkt(), '採購複判包'));
  listBox.querySelectorAll('.mx-recopy').forEach((b) => b.addEventListener('click', async () => {
    const lg = logs[Number(b.dataset.hi)]; if (!lg || !lg.payload) return;
    await navigator.clipboard.writeText(lg.payload).catch(() => {});
    toast('📋 已重新複製歷程 AI 戰情包');
  }));
}
