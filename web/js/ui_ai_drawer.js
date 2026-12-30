// WP10 2026 V6.0 — 選配模式4 (M×N全能矩陣Pro：精簡1排11鈕＋更多快選＋全量庫雙軌仔出＋3+1錨點設定＋tasks/marks回匯)
import { APP, gasCall, toast, openModalWithHistory, closeTopModal } from './api.js';
import { escHtml, invalidateGraph, formatHorseName, kanaToZhPhonetic } from './engine_graph.js';
import { calcBreedingWithSimDelta } from './engine_breeding.js';
import { loadLocalMarks } from './engine_filter_sort.js';
import { BRANCH_GOALS_PARAM_KEY, CHRONICLE_PARAM_KEY, TASK_LIST, TASK_LABELS, loadStrategyProfile, upsertScheduleParam } from './engine_strategy.js';
import { stageRanchUpsert } from './engine_stage.js';
import {
MEETING_PROMPTS, buildFounderMacroSnapshot, buildMxNMatrix, buildAICompactPacket,
loadAISentMap, loadAIExportHistory, recordAIExport, parseAndValidateAIDecisionJson,
loadBranchGoals, loadSaveChronicle, appendChronicleLine
} from './engine_ai_pack.js';
import {
MAX_MATRIX_SIRES, MATRIX_POOLS, MATRIX_SORTS, MATRIX_PRESETS, MATRIX_PRESETS_MORE, MATRIX_YSUBS, DEFAULT_BUY_THRESHOLDS, normalizeBuyThresholds, getEditTargetYear, getYearBuySubLabel, formatFacilityModeZh, buildRanchBloodlineInventory, formatBloodStockText, buildMareMeritMap, makeMatrixHorseKey, buildRanchStatusMap, selectSiresByPreset, buildSireBadgeLabel,
resolveMatrixMarePool, enrichMatrixStats, sortMatrixRows, buildProcurementReviewPacket, buildMasterWishPayload
} from './engine_matrix.js';
import { renderBuyThresholdBarHtml, renderBloodlineStripHtml, renderCellDetailBodyHtml, renderMatrixTableHtml } from './engine_matrix_view.js';
import { getAssignMap, saveBreedAssignYear, applyBatchRoleChange, applyBatchTasksChange, openBranchAnchorsModal } from './ui_strategy_bar.js';
import { createDefaultPs5Filter, resetPs5Filter, countActivePs5Filters, matchHorsePs5Filter, renderPs5PanelHtml, bindPs5Panel } from './ui_filter_panel.js';
import { openWashoutSandboxModal } from './ui_washout_modal.js';

const SYNC_HINT = '他機切換請重整頁面或點 ☁️ 全量重載';
const S_MT4 = 'margin-top:4px';
const POOLS = MATRIX_POOLS, POOL_MAP = Object.fromEntries(POOLS), SORTS = MATRIX_SORTS, SORT_MAP = Object.fromEntries(SORTS), PRESETS = MATRIX_PRESETS, PRESETS_MORE = MATRIX_PRESETS_MORE, YSUBS = MATRIX_YSUBS;
const optHtml = (pairs, cur) => pairs.map(([k, l]) => `<option value="${escHtml(k)}" ${String(cur) === String(k) ? 'selected' : ''}>${escHtml(l)}</option>`).join('');
const LS_POOL_KEY = 'wp10_v593_mx_pool', LS_YSUB_KEY = 'wp10_v594_mx_ysub', LS_TH_KEY = 'wp10_v594_mx_th', LS_MTH_KEY = 'wp10_v595_mx_mth';
const lsGetM_ = (k, d) => { try { return (typeof localStorage !== 'undefined' && localStorage.getItem(k)) || d; } catch { return d; } };
const lsSetM_ = (k, v) => { try { if (typeof localStorage !== 'undefined') localStorage.setItem(k, String(v)); } catch {} };
const loadMxTh_ = () => { try { return normalizeBuyThresholds(JSON.parse(lsGetM_(LS_TH_KEY, '{}'))); } catch { return normalizeBuyThresholds(DEFAULT_BUY_THRESHOLDS); } };
const saveMxTh_ = (th) => lsSetM_(LS_TH_KEY, JSON.stringify(normalizeBuyThresholds(th)));

const MX = {
sireKeys: new Set(), initialized: false, sireStackMode: false, sireQuery: '', showAllSires: true, focusSireQ: false,
marePool: lsGetM_(LS_POOL_KEY, 'core_ranch'), yearBuySub: lsGetM_(LS_YSUB_KEY, 'EDIT_ONLY_1Y'), th: loadMxTh_(),
masterUseTh: lsGetM_(LS_MTH_KEY, '0') === '1', meetingType: 'APR_BREED',
regionFilter: 'ALL', sysFilter: 'NO_ST', hideOwnedOrWish: false, onlyScarceBlood: false, onlyFutureFoal: false,
onlyAceMare: false, ranchMark: 'ALL', ranchTask: 'ALL', fictTier: 'ALL',
yearMin: 1972, yearMax: 1973, exactYear: 'ALL', yearInit: false, lastYr: 0,
sim3C: false, estKijun: false, advOpen: false, ps5: createDefaultPs5Filter(),
sortBy: 'max', sortDir: 'desc', displayLimit: 40, buyScope: 'TOP30',
checkedRows: new Set(), showHistory: false
};

function syncMxYear_(force = false) {
const gy = Number(APP.gameYear) || 1972;
if (!force && MX.yearInit && MX.lastYr === gy) return;
MX.yearInit = true; MX.lastYr = gy; MX.yearMin = gy; MX.yearMax = gy + 1; MX.exactYear = 'ALL';
}

function initDefaultSires_(allSires, localMarks) {
if (MX.initialized || !allSires.length) return;
MX.initialized = true; MX.sireKeys.clear();
const aceTry = selectSiresByPreset(allSires, 'MARK_STAR', { maxSires: MAX_MATRIX_SIRES, localMarks }, APP);
if (aceTry.selectedCount > 0) aceTry.keys.forEach((k) => MX.sireKeys.add(k));
else allSires.slice(0, 10).forEach((s) => MX.sireKeys.add(makeMatrixHorseKey(s)));
}

export function openAIDecisionImportModal(onApplied = null) {
const body = document.getElementById('editModalBody');
if (!body) return;
let lastParsed = null;
body.innerHTML = `<div class="card-hd"><div class="card-title">📥 匯入外部 AI 決策 JSON（強制預覽校驗・絕不盲寫）</div><button type="button" class="btn sm" id="aiImpClose">✕</button></div>
<div class="muted" style="font-size:11.5px;margin-bottom:6px">支援：<code>assignments</code>、<code>wishAdd</code>、<code>marks(★◎◯△)</code>、<code>tasks(建系/洗血/珍藏)</code>、<code>regionMoves</code>、<code>goalsDone</code>、<code>chronicleAdd</code></div>
<textarea id="aiImpTxt" rows="7" placeholder='貼上 AI 產出的 JSON（含 \`\`\`json 區塊亦可自動剝除）...'></textarea>
<div class="ctl-row" style="margin-top:7px"><button type="button" class="btn primary" id="aiImpParse">🔍 解析並預覽差異</button><button type="button" class="btn success" id="aiImpCommit" disabled>✅ 確認寫入／暫存</button></div>
<div id="aiImpPreview" style="margin-top:8px"></div>`;
openModalWithHistory('editModal');
body.querySelector('#aiImpClose')?.addEventListener('click', () => closeTopModal(false));
const pvBox = body.querySelector('#aiImpPreview'), commitBtn = body.querySelector('#aiImpCommit');
body.querySelector('#aiImpParse')?.addEventListener('click', () => {
const r = parseAndValidateAIDecisionJson(body.querySelector('#aiImpTxt').value, APP);
lastParsed = r;
if (!r.ok) { commitBtn.disabled = true; pvBox.innerHTML = `<div class="card danger-banner" style="padding:7px">❌ ${escHtml(r.error)}</div>`; return; }
commitBtn.disabled = r.totalValidOps === 0;
const row = (ico, lbl, arr, fn) => arr && arr.length ? `<div style="${S_MT4}">${ico} <strong>${lbl} (${arr.length})：</strong>${arr.map(fn).join('、')}</div>` : '';
pvBox.innerHTML = `<div class="prog-box" style="font-size:12px">
<div><strong>📋 差異預覽（${r.year}年｜有效 ${r.totalValidOps} 筆｜攔截 ${r.unresolved.length} 筆）：</strong></div>
${r.unresolved.length ? `<div style="color:var(--red);margin-top:4px">⚠️ <strong>未命中：</strong>${r.unresolved.map((u) => `<span class="badge b-danger" style="margin:2px">[${u.type}] ${escHtml(u.name)}：${escHtml(u.reason)}</span>`).join('')}</div>` : `<div class="badge b-ok" style="${S_MT4}">✅ 全部馬名校驗 100% 命中</div>`}
${row('🛒', '待買清單(暫存)', r.wishAdd, (w) => { const fn = formatHorseName(w.horse || w, { owned: false }, APP); return `${escHtml(fn.primary)}${fn.secondary ? `(${escHtml(fn.secondary)})` : ''}(${w.birthYear}${w.mark ? ' ' + w.mark : ''})`; })}
${row('🔒', '配種鎖定', r.assignments, (a) => `${escHtml(a.damName)}→${escHtml(a.sireName)}${a.backupSire ? `(備:${escHtml(a.backupSire)})` : ''}`)}
${row('★', '印記', r.marks, (x) => `${escHtml(x.nameJp)}→${escHtml(x.mark || '清除')}`)}
${row('🏷️', '任務貼紙', r.tasks, (x) => `${escHtml(x.nameJp)}→${escHtml((x.tasks || []).join(',') || '清除')}`)}
${row('🏷️', '舊角色', r.roles, (x) => `${escHtml(x.nameJp)}→${escHtml(x.role || '清除')}`)}
${row('🌍', '跨洲調度', r.regionMoves, (m) => `${escHtml(m.nameJp)}:${m.from}→${m.region}`)}
${r.goalsDone.length ? `<div style="${S_MT4}">🎯 <strong>勾銷目標：</strong>${escHtml(r.goalsDone.join(', '))}</div>` : ''}
${r.chronicleAdd ? `<div style="${S_MT4}">📜 <strong>編年史：</strong>${escHtml(r.chronicleAdd)}</div>` : ''}
</div>`;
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
if (p.tasks && p.tasks.length) {
for (const t of p.tasks) await applyBatchTasksChange([{ nameJp: t.nameJp, birthYear: t.birthYear }], t.tasks);
notes.push(`任務${p.tasks.length}`);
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
const onlyW = Boolean(p.wishAdd && p.wishAdd.length) && !p.assignments.length && !(p.tasks && p.tasks.length) && !p.roles.length && !p.marks.length && !p.regionMoves.length && !p.goalsDone.length && !p.chronicleAdd;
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
const doStage = (direct) => {
stageRanchUpsert(buildMasterWishPayload(row.mare, { isDirectBuy: direct, localMarks }, APP), null, direct ? 'buy' : 'wish', APP);
const fn = formatHorseName(row.mare, { owned: false }, APP);
toast(`${direct ? '✅ 已暫存買入' : '🛒 已暫存待買'}：${fn.primary}（點下方確認更新）`, 2200);
closeTopModal(false); if (onRerender) onRerender();
};
body.querySelector('#mxDetWish')?.addEventListener('click', () => doStage(false));
body.querySelector('#mxDetBuy')?.addEventListener('click', () => doStage(true));
}

export function renderMatrixAiPanel(pane, ST, ctxBag) {
const { graph, banned, offIdx, siresPack, onRerender } = ctxBag;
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
const bloodInv = buildRanchBloodlineInventory(graph, APP);
const meritMap = buildMareMeritMap(APP);
const poolRes = resolveMatrixMarePool({
marePool: MX.marePool, yearBuySub: MX.yearBuySub, buyThresholds: MX.th, applyThresholdsInMaster: MX.masterUseTh,
gameYear: gy, editWindow: APP.editWindow,
graph, banned, ranchLookup, localMarks, bloodInv, offspringIdx: offIdx, regionFilter: MX.regionFilter, sysFilter: MX.sysFilter,
hideOwnedOrWish: MX.hideOwnedOrWish, onlyScarceBlood: MX.onlyScarceBlood, onlyFutureFoal: MX.onlyFutureFoal,
onlyAceMare: MX.onlyAceMare, ranchMark: MX.ranchMark, ranchTask: MX.ranchTask, fictTier: MX.fictTier, strategyProfile: prof,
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
const ps5Cnt = countActivePs5Filters(MX.ps5, true), showZh = APP.showZhPhonetic !== false;

pane.querySelector('#brModeHeader').innerHTML = `<div class="prog-box" style="margin-bottom:6px;font-size:11.5px;border-color:${macro.dAlerts.length ? 'var(--red)' : 'var(--accent)'}">
<div><strong>👑 始祖 3+1 宏觀快照：</strong>${escHtml(macro.lines[0])}</div>
<div class="muted" style="margin-top:2px">${escHtml(macro.lines[1])}｜${escHtml(macro.dStatus)}</div>
</div>
<div class="ctl-row" style="margin-bottom:4px">
<button type="button" class="btn sm ${!poolRes.isMasterPool ? 'primary' : ''}" id="mxModeOwn">🏠 自家配種</button><button type="button" class="btn sm ${poolRes.isMasterPool ? 'gold' : ''}" id="mxModeBuy">✏️ 挑可Edit/可買史實母</button><select id="mxMarePool" class="w-auto">${optHtml(POOLS, MX.marePool)}</select>
<button type="button" class="btn sm primary" id="mxToggleAdv">🎛️ PS5絞り込み${ps5Cnt ? `(${ps5Cnt})` : ''} ${MX.advOpen ? '▲' : '▼'}</button>
<select id="mxMeetingSel" class="w-auto">${optHtml(Object.values(MEETING_PROMPTS).map((m) => [m.id, m.label]), MX.meetingType)}</select>
<button type="button" class="btn sm primary" id="mxCopyFull">📋 複製AI戰情包(~${fullPkt.estTokens}t)</button>
<button type="button" class="btn sm gold" id="mxCopyDiff">🔄 差異(${diffPkt.rowCount}列)</button>
<select id="mxBuyScope" class="w-auto">${optHtml([['TOP20', 'Top 20'], ['TOP30', 'Top 30'], ['CHECKED', `僅勾選(${MX.checkedRows.size})`]], MX.buyScope)}</select>
<button type="button" class="btn sm warn" id="mxCopyBuy">🛒 複製採購複判包(~${buyPkt.estTokens}t)</button>
<button type="button" class="btn sm success" id="mxImportJson">📥 匯入AI決策JSON</button>
<button type="button" class="btn sm" id="mxToggleHist">🕒 歷程(${logs.length}/20)</button>
<button type="button" class="btn sm warn" id="mxOpenWashout">🧪 F1洗血</button>
<button type="button" class="btn sm" id="mxOpenSolver">🎯 5月排程</button>
</div>
<div class="ctl-row" style="margin-bottom:4px;gap:5px">
<span class="filter-lbl">⚡ 免記馬名選種馬 (${selectedSires.length}/${MAX_MATRIX_SIRES}｜共${allSires.length}匹)：</span>
<label class="chk-lbl" style="color:${MX.sireStackMode ? 'var(--gold)' : 'var(--muted)'}"><input type="checkbox" id="mxSireStack" ${MX.sireStackMode ? 'checked' : ''} class="w-auto">➕疊加</label>
<input type="search" id="mxSireQuery" value="${escHtml(MX.sireQuery)}" placeholder="搜種馬/備註..." style="width:118px;padding:2px 6px;font-size:11.5px">
<select id="mxSirePresetMore" class="w-auto" style="padding:2px 5px;font-size:11px" title="低頻體質/任務快選"><option value="">＋更多快選...</option>${optHtml(PRESETS_MORE, '')}</select>
<button type="button" class="btn sm gold" id="mxEditAnchors" title="點選設定 A/B/C/D 3+1 錨點種馬">⚙️設錨點</button>
<button type="button" class="btn sm" id="mxToggleAllSires">${MX.showAllSires ? '▲ 收合' : `▼ 展開(${visibleSires.length})`}</button>
</div>
<div class="chip-bar" style="margin-bottom:4px">${PRESETS.map(([pk, l]) => `<button type="button" class="chip sm mx-sire-preset" data-pk="${pk}">${l}</button>`).join('')}</div>
${MX.showAllSires ? `<div class="chip-bar" style="max-height:136px;overflow-y:auto;padding:4px;border:1px solid var(--border);border-radius:7px;margin:0">${visibleSires.map((s) => {
const k = makeMatrixHorseKey(s), on = MX.sireKeys.has(k), bd = buildSireBadgeLabel(s, localMarks);
const disp = formatHorseName(s, { owned: !s._isOutcross }, APP).primary, zh = showZh ? kanaToZhPhonetic(disp) : '';
return `<button type="button" class="chip sm mx-sire-chk ${on ? 'active' : ''}" data-sk="${escHtml(k)}" title="${escHtml(disp)}${escHtml(bd.yrTag)} ${escHtml(s.ranchStatus || '')}｜${escHtml(s.note || '')}">${on ? '✓' : '+'} <span style="opacity:.85;font-size:10px">${escHtml(bd.prefix)}</span> ${escHtml(disp)}${escHtml(bd.yrTag)}${zh ? ` <span style="opacity:.62;font-size:9.5px">${escHtml(zh.slice(0, 6))}</span>` : ''}</button>`;
}).join('') || '<span class="muted">無符合種馬</span>'}</div>` : ''}`;

const regSel = `<select id="mxRegF" class="w-auto">${optHtml([['ALL', '全區'], ['JP', 'JP'], ['US', 'US'], ['EU', 'EU']], MX.regionFilter)}</select>`;
const hideOwn = `<label class="chk-lbl"><input type="checkbox" id="mxHideOwn" ${MX.hideOwnedOrWish ? 'checked' : ''} class="w-auto">隱藏已在籍/待買</label>`;
const mCtrl = pane.querySelector('#brMasterCtrls');
if (MX.marePool === 'year_buy_both') {
const editTY = getEditTargetYear(gy, APP.editWindow);
const isSubAct = (k) => MX.yearBuySub === k || (k === 'EDIT_ONLY_1Y' && MX.yearBuySub === 'EDIT_ONLY') || (k === 'EDIT_1Y_PLUS_BROOD' && MX.yearBuySub === 'BOTH');
mCtrl.innerHTML = `<div class="chip-bar" style="margin-top:5px"><span class="filter-lbl">🎯本輪(${gy}・Edit鎖:${editTY}生)：</span>${YSUBS.map(([k]) => `<button type="button" class="chip sm mx-ybuy-sub ${isSubAct(k) ? 'active' : ''}" data-ysub="${k}">${escHtml(getYearBuySubLabel(k, gy, APP.editWindow))}</button>`).join('')}${regSel}${hideOwn}</div>${renderBuyThresholdBarHtml(MX.th)}`;
} else if (MX.marePool === 'master_ps5') {
const isAllY = MX.yearMin <= 1940 && MX.yearMax >= 2030 && MX.exactYear === 'ALL' && MX.ps5.ageChips.size === 0;
const yrs = [['ALL', '單年'], ...Array.from({ length: 76 }, (_, k) => [2030 - k, `${2030 - k}年`])];
mCtrl.innerHTML = `<div class="chip-bar" style="margin-top:5px"><span class="filter-lbl">🎂(${gy}):</span>${[['-1', `✏️-1歲(${gy + 1}Edit)`], ['0', `🎯0歲(${gy})`], ['-2', '-2歲+'], ['1', '1歲'], ['2+', '2歲+']].map(([k, l]) => `<button type="button" class="chip sm mx-age-chip ${MX.ps5.ageChips.has(k) ? 'active' : ''}" data-mage="${k}">${l}</button>`).join('')}<button type="button" class="chip sm mx-age-chip ${isAllY ? 'active' : ''}" data-mage="ALL_YRS">全年代</button>${regSel}<input type="number" id="mxYMin" value="${MX.yearMin}" style="width:62px">~<input type="number" id="mxYMax" value="${MX.yearMax}" style="width:62px"><select id="mxExactYear" class="w-auto">${optHtml(yrs, MX.exactYear)}</select>${hideOwn}<label class="chk-lbl" style="color:var(--gold)" title="於全量史實母馬庫套用純繁/競技雙軌仔出門檻與競技特例放行"><input type="checkbox" id="mxMasterUseTh" ${MX.masterUseTh ? 'checked' : ''} class="w-auto">⚖️套用雙軌仔出</label></div>${MX.masterUseTh ? renderBuyThresholdBarHtml(MX.th) : ''}`;
} else {
mCtrl.innerHTML = `<div class="ctl-row" style="margin-top:5px;margin-bottom:0"><span class="filter-lbl">🏷️母馬快篩：</span><label class="chk-lbl" style="color:var(--gold)"><input type="checkbox" id="mxOnlyAceMare" ${MX.onlyAceMare ? 'checked' : ''} class="w-auto">★僅主力</label><select id="mxRanchMark" class="w-auto">${optHtml([['ALL', '全印記'], ['TOP2', '★+◎'], ['★', '印:★主力'], ['◎', '印:◎戰力'], ['◯', '印:◯觀察'], ['△', '印:△清倉'], ['UNSET', '未設印記']], MX.ranchMark)}</select><select id="mxRanchRole" class="w-auto">${optHtml([['ALL', '全任務'], ['ANY_TASK', '有貼任務'], ['UNSET', '無任務'], ...TASK_LIST.map((t) => [t, TASK_LABELS[t]])], MX.ranchTask)}</select><select id="mxFictTier" class="w-auto">${optHtml([['ALL', '全體質'], ['KEEP', '🟢必留'], ['HOLD', '🟡保底'], ['REJECT', '🔴淘汰'], ['UNKNOWN', '⚪待填']], MX.fictTier)}</select>${regSel}</div>`;
}

pane.querySelector('#brFilterCtrls').innerHTML = `<div class="ctl-row" style="margin-top:5px;margin-bottom:0">
<select id="mxSysF" class="w-auto">${optHtml([['ALL', '系統不限'], ['NO_ST', '🧬排除ST黑名單'], ['PURE_SP', '⚡僅純SP母系']], MX.sysFilter)}</select>
<label class="chk-lbl" style="color:var(--green)"><input type="checkbox" id="mxOnlyScarce" ${MX.onlyScarceBlood ? 'checked' : ''} class="w-auto">🧬僅稀缺血統</label>
<label class="chk-lbl" style="color:var(--gold)"><input type="checkbox" id="mxOnlyFutFoal" ${MX.onlyFutureFoal ? 'checked' : ''} class="w-auto">🎁會生史實駒</label>
<label class="chk-lbl"><input type="checkbox" id="mxSim3C" ${MX.sim3C ? 'checked' : ''} class="w-auto">父3冠</label>
<label class="chk-lbl"><input type="checkbox" id="mxEstKj" ${MX.estKijun ? 'checked' : ''} class="w-auto">基準+2</label>
<span class="filter-lbl">📊排序：</span><select id="mxSortBy" class="w-auto">${optHtml([...SORTS, ...(MX.sortBy.startsWith('sire:') ? [[MX.sortBy, `👆${sortLabel}`]] : [])], MX.sortBy)}</select>
<button type="button" class="btn sm" id="mxSortDir">${MX.sortDir === 'desc' ? '↓高→低' : '↑低→高'}</button>
<select id="mxDispLim" class="w-auto">${optHtml([40, 80, 120, 240].map((n) => [n, `前${n}列`]), MX.displayLimit)}</select>
<button type="button" class="btn sm" id="mxChkTop20">☑勾前20</button>
${MX.checkedRows.size ? `<button type="button" class="btn sm danger" id="mxChkClear">✕清勾(${MX.checkedRows.size})</button>` : ''}
<button type="button" class="btn sm" id="mxResetAll">↺重設</button>
</div>${renderBloodlineStripHtml(bloodInv)}`;

const advBox = pane.querySelector('#brAdvDrawer');
advBox.style.display = MX.advOpen ? 'block' : 'none';
if (MX.advOpen) {
advBox.innerHTML = renderPs5PanelHtml(MX.ps5, { isBreed: true, hideSex: true });
bindPs5Panel(advBox, MX.ps5, () => {
if (MX.marePool === 'master_ps5' && MX.ps5.sources.has('BROOD') && MX.yearMin >= gy && MX.exactYear === 'ALL') MX.yearMin = Math.max(1955, gy - 10);
onRerender();
});
}

const shownRows = matrix.rows.slice(0, MX.displayLimit);
pane.querySelector('#brSummaryLine').innerHTML = `📊 M×N 熱力矩陣：<strong>${selectedSires.length} 種馬 × ${matrix.rows.length} 母馬</strong>${poolRes.preCapped ? `（原${poolRes.totalBeforeCap}・預篩高仔出前${poolRes.mares.length}）` : ''}｜顯示 <strong>${shownRows.length}</strong> 列（${escHtml(sortLabel)}・施設基準:${escHtml(formatFacilityModeZh(prof.facilityMode))}）｜<span class="muted">點表頭排序・點分數看明細・綠≥29・藍26–28・★SP昇華Lv2</span>`;
const listBox = pane.querySelector('#brResultList');
const histHtml = MX.showHistory ? `<div class="card" style="padding:7px 9px"><div class="card-hd" style="margin-bottom:4px"><strong>🕒 AI 戰情包歷程 (${logs.length}/20)</strong></div>${logs.map((lg, i) => `<div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;padding:3px 0;border-bottom:1px solid rgba(39,53,79,0.5)"><span>${escHtml((lg.ts || '').slice(0, 16).replace('T', ' '))}｜${escHtml(lg.meetingType || '')}(${lg.mode})｜${lg.rowCount}母×${(lg.sireNames || []).length}公(~${lg.estTokens}t)</span><button type="button" class="btn sm mx-recopy" data-hi="${i}">📋重貼</button></div>`).join('') || '<div class="muted">尚無紀錄</div>'}</div>` : '';
listBox.innerHTML = histHtml + renderMatrixTableHtml(matrix, shownRows, { localMarks, sentMap, assignMap: getAssignMap(gy), checkedRows: MX.checkedRows, isMasterPool: poolRes.isMasterPool, sortBy: MX.sortBy, sortDir: MX.sortDir }, APP);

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
pane.querySelectorAll('.mx-sire-chk').forEach((b) => b.addEventListener('click', () => {
const k = b.dataset.sk;
if (MX.sireKeys.has(k)) MX.sireKeys.delete(k);
else if (MX.sireKeys.size >= MAX_MATRIX_SIRES) return toast(`最多同時勾選 ${MAX_MATRIX_SIRES} 匹種馬`);
else MX.sireKeys.add(k);
onRerender();
}));
pane.querySelectorAll('.mx-ybuy-sub').forEach((b) => b.addEventListener('click', () => { MX.yearBuySub = b.dataset.ysub; lsSetM_(LS_YSUB_KEY, MX.yearBuySub); onRerender(); }));
bind('#mxMasterUseTh', 'change', (e) => { MX.masterUseTh = e.target.checked; lsSetM_(LS_MTH_KEY, MX.masterUseTh ? '1' : '0'); onRerender(); });
const updTh = (k, v) => { MX.th = normalizeBuyThresholds(Object.assign({}, MX.th, { [k]: v })); saveMxTh_(MX.th); onRerender(); };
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
bind('#mxRanchRole', 'change', (e) => { MX.ranchTask = e.target.value; onRerender(); });
bind('#mxFictTier', 'change', (e) => { MX.fictTier = e.target.value; onRerender(); });
bind('#mxSysF', 'change', (e) => { MX.sysFilter = e.target.value; onRerender(); });
bind('#mxOnlyScarce', 'change', (e) => { MX.onlyScarceBlood = e.target.checked; onRerender(); });
bind('#mxOnlyFutFoal', 'change', (e) => { MX.onlyFutureFoal = e.target.checked; onRerender(); });
bind('#mxSim3C', 'change', (e) => { MX.sim3C = e.target.checked; onRerender(); });
bind('#mxEstKj', 'change', (e) => { MX.estKijun = e.target.checked; onRerender(); });
bind('#mxSortBy', 'change', (e) => { MX.sortBy = e.target.value; MX.sortDir = e.target.value === 'age' ? 'asc' : 'desc'; onRerender(); });
bind('#mxSortDir', 'click', () => { MX.sortDir = MX.sortDir === 'desc' ? 'asc' : 'desc'; onRerender(); });
bind('#mxDispLim', 'change', (e) => { MX.displayLimit = Number(e.target.value) || 40; onRerender(); });
bind('#mxChkTop20', 'click', () => { matrix.rows.slice(0, 20).forEach((r) => MX.checkedRows.add(r.rowKey)); MX.buyScope = 'CHECKED'; toast('☑ 已勾選前20匹送AI複判'); onRerender(); });
bind('#mxChkClear', 'click', () => { MX.checkedRows.clear(); if (MX.buyScope === 'CHECKED') MX.buyScope = 'TOP30'; onRerender(); });
bind('#mxResetAll', 'click', () => { resetPs5Filter(MX.ps5); MX.ps5.simEstSires = []; MX.sysFilter = 'NO_ST'; MX.regionFilter = 'ALL'; MX.onlyAceMare = false; MX.ranchMark = 'ALL'; MX.ranchTask = 'ALL'; MX.fictTier = 'ALL'; MX.hideOwnedOrWish = false; MX.onlyScarceBlood = false; MX.onlyFutureFoal = false; MX.masterUseTh = false; lsSetM_(LS_MTH_KEY, '0'); MX.th = normalizeBuyThresholds(DEFAULT_BUY_THRESHOLDS); saveMxTh_(MX.th); syncMxYear_(true); onRerender(); });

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
