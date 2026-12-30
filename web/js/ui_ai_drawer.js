// WP10 2026 V5.9 — 選配模式4 (M×N全能矩陣Pro：免記馬名15匹＋6軌母馬池＋PS5篩選＋最優/平均排序＋採購複判包＋wishAdd回匯)
import { APP, gasCall, toast, openModalWithHistory, closeTopModal } from './api.js';
import { escHtml, invalidateGraph, formatHorseName, kanaToZhPhonetic } from './engine_graph.js';
import { calcBreedingWithSimDelta } from './engine_breeding.js';
import { loadLocalMarks } from './engine_filter_sort.js';
import { BRANCH_GOALS_PARAM_KEY, CHRONICLE_PARAM_KEY, loadStrategyProfile, upsertScheduleParam } from './engine_strategy.js';
import { stageRanchUpsert } from './engine_stage.js';
import {
MEETING_PROMPTS, buildFounderMacroSnapshot, buildMxNMatrix, buildAICompactPacket,
loadAISentMap, loadAIExportHistory, recordAIExport, parseAndValidateAIDecisionJson,
loadBranchGoals, loadSaveChronicle, appendChronicleLine
} from './engine_ai_pack.js';
import {
MAX_MATRIX_SIRES, makeMatrixHorseKey, buildRanchStatusMap, selectSiresByPreset,
buildSireBadgeLabel, resolveMatrixMarePool, enrichMatrixStats, sortMatrixRows,
buildProcurementReviewPacket, buildMasterWishPayload
} from './engine_matrix.js';
import { getAssignMap, saveBreedAssignYear, applyBatchRoleChange } from './ui_strategy_bar.js';
import { createDefaultPs5Filter, resetPs5Filter, countActivePs5Filters, matchHorsePs5Filter, renderPs5PanelHtml, bindPs5Panel } from './ui_filter_panel.js';
import { openWashoutSandboxModal } from './ui_washout_modal.js';
const SYNC_HINT = '他機切換請重整頁面或點 ☁️ 全量重載';
const S_BDG = 'font-size:9.5px;padding:1px 4px', S_CTR = 'text-align:center', S_MT4 = 'margin-top:4px';
const POOLS = [
['core_ranch', '👑 核心主力(★/◎/仔≥7)'], ['all_ranch', '🏠 全體在籍繁殖母馬'],
['all_plus_young', '🌱 在籍＋現役＋幼駒母馬'], ['ranch_wish', '🛒 牧場待買清單(母馬)'],
['year_buy_both', '🎯 當年可買/Edit史實母馬(繁殖+競技)'], ['master_ps5', '🌍 全量史實母馬庫(自訂年份+PS5篩選)']
];
const POOL_MAP = Object.fromEntries(POOLS);
const SORTS = [
['max', '🏆 最優選(MAX)'], ['avg', '📊 平均(AVG)'], ['cnt26', '🎯 高分達標(≥26)'],
['buy', '💎 綜合採購分'], ['kodashi', '💎 仔出'], ['fit3', '⚡ 瞬消持'], ['age', '🎂 年齡']
];
const SORT_MAP = Object.fromEntries(SORTS);
const PRESETS = [
['ACE', '👑全主力'], ['OWNED', '🏠全在籍'], ['YOUNG', '🏇現役幼駒'], ['OUTCROSS', '🌟08副系'],
['BRANCH_3P1', '🌿3+1錨點'], ['MARK_STAR', '★'], ['MARK_DBL', '◎'], ['MARK_TOP2', '★+◎'],
['MARK_CIR', '◯'], ['MARK_TRI', '▲'], ['ROLE_ACE', '👑王牌'], ['ROLE_SOLE', '🧬獨苗'],
['ROLE_LINE', '⚙️建系'], ['ROLE_WASH', '🧪洗血'], ['REG_JP', 'JP'], ['REG_US', 'US'], ['REG_EU', 'EU'], ['CLEAR', '🧹全清']
];
const YSUBS = [
['BOTH', '🔥今年純繁＋當年競技(-1/0歲)'], ['ALL_WITH_ACTIVE_BROOD', '🏠含在役純繁(剩≥4季)＋競技'],
['BROOD_NEW', '🔒僅今年純繁'], ['BROOD_ACTIVE', '🏠今年+在役純繁'], ['RACE_EDIT', '🏇僅當年競技']
];
const optHtml = (pairs, cur) => pairs.map(([k, l]) => `<option value="${escHtml(k)}" ${String(cur) === String(k) ? 'selected' : ''}>${escHtml(l)}</option>`).join('');
const MX = {
sireKeys: new Set(), initialized: false, sireStackMode: false, sireQuery: '', showAllSires: true, focusSireQ: false,
marePool: 'core_ranch', yearBuySub: 'BOTH', meetingType: 'APR_BREED',
regionFilter: 'ALL', sysFilter: 'NO_ST', hideOwnedOrWish: false,
onlyAceMare: false, ranchMark: 'ALL', ranchRole: 'ALL',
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
const aceTry = selectSiresByPreset(allSires, 'ACE', { maxSires: MAX_MATRIX_SIRES, localMarks }, APP);
if (aceTry.selectedCount > 0) aceTry.keys.forEach((k) => MX.sireKeys.add(k));
else allSires.slice(0, 10).forEach((s) => MX.sireKeys.add(makeMatrixHorseKey(s)));
}
export function openAIDecisionImportModal(onApplied = null) {
const body = document.getElementById('editModalBody');
if (!body) return;
let lastParsed = null;
body.innerHTML = `<div class="card-hd"><div class="card-title">📥 匯入外部 AI 決策 JSON（強制預覽校驗・絕不盲寫）</div><button type="button" class="btn sm" id="aiImpClose">✕</button></div>
<div class="muted" style="font-size:11.5px;margin-bottom:6px">支援：<code>assignments</code>、<code>wishAdd:[{horse,birthYear?,mark?,note?}]</code>、<code>roles</code>、<code>marks</code>、<code>regionMoves</code>、<code>goalsDone</code>、<code>chronicleAdd</code></div>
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
${r.unresolved.length ? `<div style="color:var(--red);margin-top:4px">⚠️ <strong>未命中：</strong>${r.unresolved.map((u) => `<span class="badge b-danger" style="margin:2px">[${u.type}] ${escHtml(u.name)}：${escHtml(u.reason)}</span>`).join('')}</div>` : '<div class="badge b-ok" style="${S_MT4}">✅ 全部馬名校驗 100% 命中</div>'}
${row('🛒', '待買清單(暫存)', r.wishAdd, (w) => `${escHtml(w.nameJp)}(${w.birthYear}${w.mark ? ' ' + w.mark : ''})`)}
${row('🔒', '配種鎖定', r.assignments, (a) => `${escHtml(a.damName)}→${escHtml(a.sireName)}${a.backupSire ? `(備:${escHtml(a.backupSire)})` : ''}`)}
${row('🏷️', '角色', r.roles, (x) => `${escHtml(x.nameJp)}→${escHtml(x.role || '清除')}`)}
${row('★', '印記', r.marks, (x) => `${escHtml(x.nameJp)}→${escHtml(x.mark || '清除')}`)}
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
body.innerHTML = `<div class="card-hd"><div class="card-title">🔬 配種明細：${escHtml(cell.sire.nameJp)} × ${escHtml(row.mare.nameJp)}</div><button type="button" class="btn sm" id="mxDetClose">✕</button></div>
<div class="prog-box" style="font-size:12px">
<div class="ctl-row" style="justify-content:space-between;margin:0 0 5px">
<div><strong>爆發力：<span style="font-size:18px;color:${res.forbidden ? 'var(--red)' : (res.explosion >= 29 ? 'var(--green)' : 'var(--accent)')}">${res.forbidden ? '⛔種付不可' : res.explosion}</span></strong>｜綜 ${res.compositeScore}｜近親 ${res.inbredPct}%/危${res.inbredDanger}</div>
<div><span class="badge b-purple">${escHtml(row.sourceBadge)}</span> <span class="badge b-ok">仔:${row.kodashi}</span> <span class="badge b-sp">${escHtml(row.sysLabel)}</span></div>
</div>
${simPack && simPack.deltaExplosion > 0 ? `<div class="sim-delta-line">🔮 模擬確立：現 <b>${simPack.baseExplosion}</b> ➜ 確立後 <b>${simPack.simExplosion}</b> (+${simPack.deltaExplosion}) ${escHtml(simPack.deltaItems.join(' '))}</div>` : ''}
<div style="margin-top:5px"><strong>明細：</strong>${(res.breakdown || []).map((b) => `<span class="badge b-muted" style="margin:2px">${escHtml(b)}</span>`).join('') || '基礎配對'}</div>
${res.strippedShippuHit ? `<div style="${S_MT4};color:var(--gold)">⚡ 已除水分：${escHtml(res.strippedShippuHit.label)}</div>` : ''}
${(res.warnings || []).map((w) => `<div style="color:var(--red);margin-top:3px">⚠️ ${escHtml(w)}</div>`).join('')}
${row.futFoals && row.futFoals.length ? `<div style="${S_MT4};color:var(--gold)">🛡️ 未來史實駒：${row.futFoals.slice(0, 4).map((f) => `${f.birthYear} ${escHtml(f.nameJp)}`).join('、')}</div>` : ''}
</div>
<div class="ctl-row" style="margin-top:8px;justify-content:flex-end">
${canLock ? `<button type="button" class="btn sm ${sameLock ? 'warn' : 'success'}" id="mxDetLock">${sameLock ? '↩️ 取消今年配對' : '✅ 鎖定今年配這對'}</button>` : ''}
${isMasterPool ? '<button type="button" class="btn sm success" id="mxDetWish">＋待買</button><button type="button" class="btn sm gold" id="mxDetBuy">✅直買</button>' : ''}
<button type="button" class="btn sm" id="mxDetDone">關閉</button>
</div>`;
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
toast(`${direct ? '✅ 已暫存買入' : '🛒 已暫存待買'}：${row.mare.nameJp}（點下方確認更新）`, 2200);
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
const poolRes = resolveMatrixMarePool({
marePool: MX.marePool, yearBuySub: MX.yearBuySub, gameYear: gy, editWindow: APP.editWindow,
graph, banned, ranchLookup, localMarks, regionFilter: MX.regionFilter, sysFilter: MX.sysFilter,
hideOwnedOrWish: MX.hideOwnedOrWish, onlyAceMare: MX.onlyAceMare, ranchMark: MX.ranchMark, ranchRole: MX.ranchRole,
yearMin: MX.yearMin, yearMax: MX.yearMax, exactYear: MX.exactYear, ps5: MX.ps5,
matchPs5Fn: (h, ps5NoSex) => matchHorsePs5Filter(h, ps5NoSex, filterCtx)
}, APP);
const macro = buildFounderMacroSnapshot(APP, { graph, strategyProfile: prof });
const rawMatrix = buildMxNMatrix(selectedSires, poolRes.mares, {
graph, offspringIdx: offIdx, strategyProfile: prof, facilityMode: prof.facilityMode,
simTripleCrown: MX.sim3C, estKijun: MX.estKijun, simEstablishedSires: MX.ps5.simEstSires
}, APP);
const matrix = enrichMatrixStats(rawMatrix, { graph, ranchLookup, editWindow: APP.editWindow, isMasterPool: poolRes.isMasterPool }, APP);
matrix.rows = sortMatrixRows(matrix.rows, MX.sortBy, MX.sortDir);
const sentMap = loadAISentMap(), logs = loadAIExportHistory();
const fullPkt = buildAICompactPacket(matrix, { meetingType: MX.meetingType, mode: 'FULL', macro, graph }, APP);
const diffPkt = buildAICompactPacket(matrix, { meetingType: MX.meetingType, mode: 'DIFF_ONLY', macro, graph }, APP);
const sortLabel = MX.sortBy.startsWith('sire:') ? `單公:${(matrix.sireMeta[Number(MX.sortBy.split(':')[1])] || {}).shortName || '?'}` : (SORT_MAP[MX.sortBy] || MX.sortBy);
const makeBuyPkt = () => buildProcurementReviewPacket(matrix, { macro, graph, scope: MX.buyScope, checkedKeys: MX.checkedRows, sortLabel, poolLabel: POOL_MAP[MX.marePool] }, APP);
const buyPkt = makeBuyPkt();
const ps5Cnt = countActivePs5Filters(MX.ps5, true), showZh = APP.showZhPhonetic !== false;
pane.querySelector('#brModeHeader').innerHTML = `<div class="prog-box" style="margin-bottom:6px;font-size:11.5px;border-color:${macro.dAlerts.length ? 'var(--red)' : 'var(--accent)'}">
<div><strong>👑 始祖 3+1 宏觀快照：</strong>${escHtml(macro.lines[0])}</div>
<div class="muted" style="margin-top:2px">${escHtml(macro.lines[1])}｜${escHtml(macro.dStatus)}</div>
</div>
<div class="ctl-row" style="margin-bottom:4px">
<span class="filter-lbl">🐴母馬池：</span><select id="mxMarePool" class="w-auto">${optHtml(POOLS, MX.marePool)}</select>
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
mCtrl.innerHTML = `<div class="chip-bar" style="margin-top:5px"><span class="filter-lbl">🎯${gy}年：</span>${YSUBS.map(([k, l]) => `<button type="button" class="chip sm mx-ybuy-sub ${MX.yearBuySub === k ? 'active' : ''}" data-ysub="${k}">${l}</button>`).join('')}${regSel}${hideOwn}</div>`;
} else if (MX.marePool === 'master_ps5') {
const isAllY = MX.yearMin <= 1940 && MX.yearMax >= 2030 && MX.exactYear === 'ALL' && MX.ps5.ageChips.size === 0;
const yrs = [['ALL', '單年'], ...Array.from({ length: 76 }, (_, k) => [2030 - k, `${2030 - k}年`])];
mCtrl.innerHTML = `<div class="chip-bar" style="margin-top:5px"><span class="filter-lbl">🎂(${gy}):</span>${[['-1', `✏️-1歲(${gy + 1}Edit)`], ['0', `🎯0歲(${gy})`], ['-2', '-2歲+'], ['1', '1歲'], ['2+', '2歲+']].map(([k, l]) => `<button type="button" class="chip sm mx-age-chip ${MX.ps5.ageChips.has(k) ? 'active' : ''}" data-mage="${k}">${l}</button>`).join('')}<button type="button" class="chip sm mx-age-chip ${isAllY ? 'active' : ''}" data-mage="ALL_YRS">全年代</button>${regSel}<input type="number" id="mxYMin" value="${MX.yearMin}" style="width:62px">~<input type="number" id="mxYMax" value="${MX.yearMax}" style="width:62px"><select id="mxExactYear" class="w-auto">${optHtml(yrs, MX.exactYear)}</select>${hideOwn}</div>`;
} else {
mCtrl.innerHTML = `<div class="ctl-row" style="margin-top:5px;margin-bottom:0"><span class="filter-lbl">🏷️母馬快篩：</span><label class="chk-lbl" style="color:var(--gold)"><input type="checkbox" id="mxOnlyAceMare" ${MX.onlyAceMare ? 'checked' : ''} class="w-auto">👑僅主力</label><select id="mxRanchMark" class="w-auto">${optHtml([['ALL', '全印記'], ['TOP2', '★+◎'], ...['★', '◎', '◯', '▲', '△'].map((m) => [m, `印:${m}`])], MX.ranchMark)}</select><select id="mxRanchRole" class="w-auto">${optHtml([['ALL', '全角色'], ...['王牌', '獨苗', '建系', '洗血', '清倉'].map((r) => [r, `角:${r}`])], MX.ranchRole)}</select>${regSel}</div>`;
}
pane.querySelector('#brFilterCtrls').innerHTML = `<div class="ctl-row" style="margin-top:5px;margin-bottom:0">
<select id="mxSysF" class="w-auto">${optHtml([['ALL', '系統不限'], ['NO_ST', '🧬排除ST黑名單'], ['PURE_SP', '⚡僅純SP母系']], MX.sysFilter)}</select>
<label class="chk-lbl"><input type="checkbox" id="mxSim3C" ${MX.sim3C ? 'checked' : ''} class="w-auto">父3冠</label>
<label class="chk-lbl"><input type="checkbox" id="mxEstKj" ${MX.estKijun ? 'checked' : ''} class="w-auto">基準+2</label>
<span class="filter-lbl">📊排序：</span><select id="mxSortBy" class="w-auto">${optHtml([...SORTS, ...(MX.sortBy.startsWith('sire:') ? [[MX.sortBy, `👆${sortLabel}`]] : [])], MX.sortBy)}</select>
<button type="button" class="btn sm" id="mxSortDir">${MX.sortDir === 'desc' ? '↓高→低' : '↑低→高'}</button>
<select id="mxDispLim" class="w-auto">${optHtml([40, 80, 120, 240].map((n) => [n, `前${n}列`]), MX.displayLimit)}</select>
<button type="button" class="btn sm" id="mxChkTop20">☑勾前20</button>
${MX.checkedRows.size ? `<button type="button" class="btn sm danger" id="mxChkClear">✕清勾(${MX.checkedRows.size})</button>` : ''}
<button type="button" class="btn sm" id="mxResetAll">↺重設</button>
</div>`;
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
pane.querySelector('#brSummaryLine').innerHTML = `📊 M×N 熱力矩陣：<strong>${selectedSires.length} 種馬 × ${matrix.rows.length} 母馬</strong>${poolRes.preCapped ? `（原${poolRes.totalBeforeCap}・預篩高仔出前${poolRes.mares.length}）` : ''}｜顯示 <strong>${shownRows.length}</strong> 列（${escHtml(sortLabel)}・口徑:${escHtml(prof.facilityMode)}）｜<span class="muted">點表頭排序・點分數看明細・綠≥29・藍26–28・★SP昇華Lv2</span>`;
const listBox = pane.querySelector('#brResultList');
const histHtml = MX.showHistory ? `<div class="card" style="padding:7px 9px"><div class="card-hd" style="margin-bottom:4px"><strong>🕒 AI 戰情包歷程 (${logs.length}/20)</strong></div>${logs.map((lg, i) => `<div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;padding:3px 0;border-bottom:1px solid rgba(39,53,79,0.5)"><span>${escHtml((lg.ts || '').slice(0, 16).replace('T', ' '))}｜${escHtml(lg.meetingType || '')}(${lg.mode})｜${lg.rowCount}母×${(lg.sireNames || []).length}公(~${lg.estTokens}t)</span><button type="button" class="btn sm mx-recopy" data-hi="${i}">📋重貼</button></div>`).join('') || '<div class="muted">尚無紀錄</div>'}</div>` : '';
const arr = (k) => MX.sortBy === k ? (MX.sortDir === 'desc' ? '▼' : '▲') : '';
listBox.innerHTML = `${histHtml}<div class="card" style="padding:6px"><div class="tbl-wrap"><table>
<thead><tr>
<th style="width:24px;${S_CTR}">☑</th>
<th>母馬 (來源/齡/仔/系)</th>
<th class="mx-th-sort" data-sk="max" style="cursor:pointer;${S_CTR}">MAX${arr('max')}</th>
<th class="mx-th-sort" data-sk="avg" style="cursor:pointer;${S_CTR}">AVG${arr('avg')}</th>
${matrix.sireMeta.map((sm, si) => {
const bd = buildSireBadgeLabel(sm.sire, localMarks);
return `<th class="mx-th-sort" data-sk="sire:${si}" style="${S_CTR};cursor:pointer;white-space:nowrap" title="點擊依 ${escHtml(sm.sire.nameJp)} 排序｜${escHtml(bd.prefix)}${escHtml(bd.yrTag)}｜${escHtml(sm.sire.note || '')}"><div style="font-size:9.5px;opacity:.75">${escHtml(bd.prefix)}${escHtml(bd.yrTag)}</div>${escHtml(sm.shortName)}${arr(`sire:${si}`)}</th>`;
}).join('')}
<th>自/外 TOP</th><th>標記/動作</th>
</tr></thead>
<tbody>${shownRows.map((r, ri) => {
const srcCls = r.sourceKind === 'BROOD' ? 'b-warn' : (r.sourceKind === 'SH' ? 'b-ace' : (r.sourceKind.startsWith('RACE') ? 'b-purple' : 'b-muted'));
return `<tr>
<td style="${S_CTR}"><input type="checkbox" class="mx-row-chk w-auto" data-rk="${escHtml(r.rowKey)}" ${MX.checkedRows.has(r.rowKey) ? 'checked' : ''}></td>
<td><strong>${escHtml(r.mare.nameJp)}</strong> <span class="badge ${srcCls}" style="${S_BDG}">${escHtml(r.sourceBadge)}</span>${r.inRanchStatus && poolRes.isMasterPool ? ` <span class="badge ${r.inRanchStatus === '待買清單' ? 'b-warn' : 'b-ok'}" style="${S_BDG}">${r.inRanchStatus === '待買清單' ? '已待買' : '已在籍'}</span>` : ''}${sentMap[r.rowKey] ? ` <span class="badge b-ok" style="${S_BDG}">✅AI</span>` : ''}<div class="muted" style="font-size:10px">${r.mare.birthYear || '?'}・${r.region}｜${r.retCd && r.retCd.age !== null ? `${r.retCd.age}歲${r.retCd.isOwnRanch ? `・剩${r.retCd.seasonsLeft ?? '-'}季` : (r.retCd.yearsLeft !== null ? `・剩${r.retCd.yearsLeft}年` : '')}` : '-'}｜仔${r.kodashi}｜${escHtml(r.sysLabel)}｜計${r.fit3}｜${escHtml(r.stateStr)}</div></td>
<td style="${S_CTR};font-weight:800;color:${r.maxExp >= 29 ? 'var(--green)' : (r.maxExp >= 26 ? 'var(--accent)' : 'var(--text)')}">${r.maxExp || '-'}<div class="muted" style="font-size:9.5px">≥26:${r.cnt26}</div></td>
<td style="${S_CTR};font-weight:700;color:${r.avgExp >= 27 ? 'var(--gold)' : 'var(--text)'}">${r.avgExp || '-'}</td>
${r.cells.map((c, ci) => {
if (c.res.forbidden) return `<td class="mx-cell-det" data-ri="${ri}" data-ci="${ci}" style="${S_CTR};color:var(--muted);cursor:pointer">-</td>`;
const ex = c.res.explosion, bad = c.res.hasBlockedST || c.res.hasFutureSTShift;
const col = bad ? 'var(--red)' : (ex >= 29 ? 'var(--green)' : (ex >= 26 ? 'var(--accent)' : 'var(--text)'));
return `<td class="mx-cell-det" data-ri="${ri}" data-ci="${ci}" style="${S_CTR};cursor:pointer;font-weight:${ex >= 26 ? '800' : '500'};color:${col}" title="${escHtml(c.res.breakdown.join(' / '))}">${ex}${c.isSp2 ? '★' : ''}${c.res.isQualityTriple ? '🔥' : ''}${bad ? '🔴' : ''}</td>`;
}).join('')}
<td style="font-size:10.5px;white-space:nowrap;font-weight:700;color:${r.outcrossSurpass ? 'var(--gold)' : 'var(--text)'}">${escHtml(r.topCode)}</td>
<td style="font-size:10.5px"><div>${escHtml(r.tags.join('、') || '-')}</div>${poolRes.isMasterPool && !r.inRanchStatus ? `<button type="button" class="btn sm success mx-add-wish" data-ri="${ri}" style="margin-top:2px;padding:1px 5px;font-size:10px">＋待買</button>` : ''}</td>
</tr>`;
}).join('') || `<tr><td colspan="${selectedSires.length + 6}" class="muted">目前母馬池無符合條件對象。</td></tr>`}</tbody>
${shownRows.length && matrix.sireStats.length ? `<tfoot><tr style="background:rgba(56,189,248,0.08);font-size:10.5px;font-weight:700">
<td colspan="2">📊 軍團體檢（最優/均爆/≥28數）</td><td colspan="2" style="${S_CTR}" class="muted">${matrix.rows.length}母</td>
${matrix.sireStats.map((st) => `<td style="${S_CTR};color:${st.orphanWarn ? 'var(--red)' : (st.cnt28 >= 3 ? 'var(--green)' : 'var(--text)')}" title="${st.orphanWarn ? '孤兒種馬：無≥26適配母馬' : `高${st.maxExp}/均${st.avgExp}/≥26:${st.cnt26}/≥28:${st.cnt28}`}"><div>${st.maxExp}/${st.avgExp}</div><div style="font-size:9.5px">${st.orphanWarn ? '⚠️缺母' : `≥28:${st.cnt28}`}</div></td>`).join('')}
<td colspan="2" class="muted">⚠️紅字=缺適配母馬</td>
</tr></tfoot>` : ''}
</table></div></div>`;
const bind = (sel, ev, fn) => pane.querySelector(sel)?.addEventListener(ev, fn);
bind('#mxMarePool', 'change', (e) => { MX.marePool = e.target.value; MX.checkedRows.clear(); if (MX.buyScope === 'CHECKED') MX.buyScope = 'TOP30'; if (MX.marePool === 'year_buy_both' || MX.marePool === 'master_ps5') MX.meetingType = 'BUY_MARES'; onRerender(); });
bind('#mxMeetingSel', 'change', (e) => { MX.meetingType = e.target.value; onRerender(); });
bind('#mxBuyScope', 'change', (e) => { MX.buyScope = e.target.value; onRerender(); });
bind('#mxToggleAdv', 'click', () => { MX.advOpen = !MX.advOpen; onRerender(); });
bind('#mxToggleHist', 'click', () => { MX.showHistory = !MX.showHistory; onRerender(); });
bind('#mxImportJson', 'click', () => openAIDecisionImportModal(onRerender));
bind('#mxOpenWashout', 'click', () => openWashoutSandboxModal('washout', onRerender));
bind('#mxOpenSolver', 'click', () => openWashoutSandboxModal('solver', onRerender));
bind('#mxSireStack', 'change', (e) => { MX.sireStackMode = e.target.checked; onRerender(); });
bind('#mxToggleAllSires', 'click', () => { MX.showAllSires = !MX.showAllSires; onRerender(); });
let sComp = false, sTmr = null;
const sqEl = pane.querySelector('#mxSireQuery');
if (MX.focusSireQ && sqEl) { MX.focusSireQ = false; sqEl.focus(); sqEl.setSelectionRange(sqEl.value.length, sqEl.value.length); }
sqEl?.addEventListener('compositionstart', () => { sComp = true; });
sqEl?.addEventListener('compositionend', () => { sComp = false; MX.sireQuery = sqEl.value; MX.focusSireQ = true; onRerender(); });
sqEl?.addEventListener('input', () => { if (sComp) return; clearTimeout(sTmr); sTmr = setTimeout(() => { MX.sireQuery = sqEl.value; MX.focusSireQ = true; onRerender(); }, 180); });
pane.querySelectorAll('.mx-sire-preset').forEach((b) => b.addEventListener('click', () => {
const res = selectSiresByPreset(allSires, b.dataset.pk, { maxSires: MAX_MATRIX_SIRES, stack: MX.sireStackMode, currentKeys: MX.sireKeys, localMarks, strategyProfile: prof }, APP);
MX.sireKeys = res.keys;
toast(b.dataset.pk === 'CLEAR' ? '🧹 已清空種馬' : (res.overflowCount > 0 ? `⚡ 已選 ${res.selectedCount}/${MAX_MATRIX_SIRES} 匹（另 ${res.overflowCount} 匹超額未列）` : `✅ 已選 ${res.selectedCount} 匹種馬（命中 ${res.matchedCount}）`), 2200);
onRerender();
}));
pane.querySelectorAll('.mx-sire-chk').forEach((b) => b.addEventListener('click', () => {
const k = b.dataset.sk;
if (MX.sireKeys.has(k)) MX.sireKeys.delete(k);
else if (MX.sireKeys.size >= MAX_MATRIX_SIRES) return toast(`最多同時勾選 ${MAX_MATRIX_SIRES} 匹種馬`);
else MX.sireKeys.add(k);
onRerender();
}));
pane.querySelectorAll('.mx-ybuy-sub').forEach((b) => b.addEventListener('click', () => { MX.yearBuySub = b.dataset.ysub; onRerender(); }));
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
bind('#mxSysF', 'change', (e) => { MX.sysFilter = e.target.value; onRerender(); });
bind('#mxSim3C', 'change', (e) => { MX.sim3C = e.target.checked; onRerender(); });
bind('#mxEstKj', 'change', (e) => { MX.estKijun = e.target.checked; onRerender(); });
bind('#mxSortBy', 'change', (e) => { MX.sortBy = e.target.value; MX.sortDir = e.target.value === 'age' ? 'asc' : 'desc'; onRerender(); });
bind('#mxSortDir', 'click', () => { MX.sortDir = MX.sortDir === 'desc' ? 'asc' : 'desc'; onRerender(); });
bind('#mxDispLim', 'change', (e) => { MX.displayLimit = Number(e.target.value) || 40; onRerender(); });
bind('#mxChkTop20', 'click', () => { matrix.rows.slice(0, 20).forEach((r) => MX.checkedRows.add(r.rowKey)); MX.buyScope = 'CHECKED'; toast('☑ 已勾選前20匹送AI複判'); onRerender(); });
bind('#mxChkClear', 'click', () => { MX.checkedRows.clear(); if (MX.buyScope === 'CHECKED') MX.buyScope = 'TOP30'; onRerender(); });
bind('#mxResetAll', 'click', () => { resetPs5Filter(MX.ps5); MX.ps5.simEstSires = []; MX.sysFilter = 'NO_ST'; MX.regionFilter = 'ALL'; MX.onlyAceMare = false; MX.ranchMark = 'ALL'; MX.ranchRole = 'ALL'; MX.hideOwnedOrWish = false; syncMxYear_(true); onRerender(); });
listBox.querySelectorAll('.mx-th-sort').forEach((th) => th.addEventListener('click', () => {
const sk = th.dataset.sk;
if (MX.sortBy === sk) MX.sortDir = MX.sortDir === 'desc' ? 'asc' : 'desc'; else { MX.sortBy = sk; MX.sortDir = 'desc'; }
onRerender();
}));
listBox.querySelectorAll('.mx-row-chk').forEach((chk) => chk.addEventListener('change', () => {
if (chk.checked) MX.checkedRows.add(chk.dataset.rk); else MX.checkedRows.delete(chk.dataset.rk);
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
toast(`🛒 已暫存待買：${row.mare.nameJp}（點下方確認更新）`, 2000); onRerender();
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
toast(`📋 已重新複製歷程戰情包（~${lg.estTokens} tok）`);
}));
}
