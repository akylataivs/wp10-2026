// WP10 2026 V6.0.8 — 我的牧場雙欄並排卡片工作台（4燈篩選＋標記一律靠右＋八角能力外顯＋點馬名跳滿寬血統表＋三角防史實馬點擊待買＋一鍵直寫魔改79/S+）
import { APP, gasCall, toast, openModalWithHistory, closeTopModal, switchTab } from './api.js';
import { mergeHorseWithMaster } from './engine_params.js';
import {
escHtml, normKey, formatHorseName, formatHorseNameHtml, renderUmaBadgeHtml,
renderAceAndGenBadgesHtml, isAceHorse, renderPedigreeTreeHtml, renderCoatBadgesHtml,
renderTraitTransitionHtml, compareGojuon, invalidateGraph, buildBossRadarNameSet
} from './engine_graph.js';
import { formatParentName } from './engine_pedigree.js';
import {
calcBreedingV51, classifyBreakdownItem, getWhiteMarkingFromNote, isFamousMareLineFromNote
} from './engine_breeding.js';
import {
classifyFutureOffspringAlert, renderOffspringTriHtml
} from './engine_breeding_extra.js';
import {
calcRelativeAge, formatAgeBadgeText, calcBroodmareRetireCountdown, calcHorseRareMetrics,
findFutureHistoricalOffspring, getHorseMark, MARK_RANK
} from './engine_filter_sort.js';
import { buildRanchBloodlineInventory, buildMasterWishPayload } from './engine_matrix.js';
import { calcHorseScheduleStats, calcHallOfFameProgress } from './engine_schedule.js';
import {
loadStrategyProfile, buildMax79EditPatch, isOwnHomebredHorse, isHistoricalMaxCapsule
} from './engine_strategy.js';
import { renderRoleSelectHtml, saveStrategyProfileUpdate } from './ui_strategy_bar.js';
import { renderMarkBarHtml } from './ui_filter_panel.js';
import { renderHorseCapabilityBlockHtml, renderHorseSplitParts, renderProminentFactorsHtml } from './ui_specs.js';
import { stageRanchUpsert } from './engine_stage.js';
const BRANCH_KEYS = ['A', 'B', 'C', 'D'];
const BRANCH_META = {
A: { label: 'A(JP親#1)', cls: 'abcd-a' },
B: { label: 'B(US親#2)', cls: 'abcd-b' },
C: { label: 'C(EU親#3)', cls: 'abcd-c' },
D: { label: 'D(本家)', cls: 'abcd-d' }
};
export function renderKodashiPillHtml(kdInput) {
const kd = Number(kdInput) || 0;
if (kd <= 0) return '<span class="kd-pill kd-muted">仔:-</span>';
const cls = kd >= 9 ? 'kd-gold' : (kd >= 7 ? 'kd-teal' : (kd === 6 ? 'kd-sky' : 'kd-muted'));
return `<span class="kd-pill ${cls}" title="仔出 ${kd}">仔${kd}</span>`;
}
export function resolveAbcdAnchors(g, ctx = APP) {
const prof = loadStrategyProfile(ctx), ranch = ctx.ranch || [], byBranch = {}, configured = [];
BRANCH_KEYS.forEach((bk) => {
const names = (prof && prof.branches && prof.branches[bk] && Array.isArray(prof.branches[bk].anchors)) ? prof.branches[bk].anchors : [];
const resolved = [];
names.forEach((nm) => {
const nk = normKey(nm); if (!nk) return;
const hit = ranch.find((r) => r && r.sex === '牡' && normKey(r.nameJp) === nk)
|| (g && typeof g.lookupHorse === 'function' ? g.lookupHorse(nm, 0) : null);
if (hit) resolved.push(hit);
});
if (resolved.length) { byBranch[bk] = resolved; configured.push(bk); }
});
return { byBranch, configured };
}
export function evalMareAgainstAbcd(mare, anchorsPack, g, ctx = APP) {
const out = { byBranch: {}, bestExp: -99, bestEstSp: 0, bestBranch: '', bestSire: null, bestRes: null, configured: [] };
if (!mare || !anchorsPack || !anchorsPack.configured || !anchorsPack.configured.length) return out;
out.configured = anchorsPack.configured.slice();
anchorsPack.configured.forEach((bk) => {
let best = null;
(anchorsPack.byBranch[bk] || []).forEach((sire) => {
const res = calcBreedingV51(sire, mare, { graph: g, preset: ctx.preset || 'presetA' }, ctx);
if (!best || res.explosion > best.res.explosion || (res.explosion === best.res.explosion && (res.estSpAvg || 0) > (best.res.estSpAvg || 0))) {
best = { sire, res, branchKey: bk };
}
});
if (best) {
out.byBranch[bk] = best;
if (best.res.explosion > out.bestExp || (best.res.explosion === out.bestExp && (best.res.estSpAvg || 0) > out.bestEstSp)) {
out.bestExp = best.res.explosion; out.bestEstSp = best.res.estSpAvg || 0;
out.bestBranch = bk; out.bestSire = best.sire; out.bestRes = best.res;
}
}
});
return out;
}
function setModalWide_(on) {
const box = document.querySelector('#editModal .modal-box');
if (box) box.classList.toggle('modal-wide', Boolean(on));
}
export function openBreedingBreakdownModal(sire, dam, res, branchKey = '') {
if (!res) return;
const body = document.getElementById('editModalBody');
if (!body) return;
setModalWide_(false);
const sName = formatHorseName(sire || {}, { owned: true }, APP).primary || (sire && sire.nameJp) || '?';
const dName = formatHorseName(dam || {}, { owned: true }, APP).primary || (dam && dam.nameJp) || '?';
const brTag = branchKey ? `<span class="badge b-ace" style="margin-right:5px">${escHtml(BRANCH_META[branchKey]?.label || branchKey)}</span>` : '';
const sorted = (res.breakdown || []).map((lbl) => ({ lbl, meta: classifyBreakdownItem(lbl) })).sort((a, b) => b.meta.pts - a.meta.pts);
body.innerHTML = `<div class="card-hd"><div class="card-title">${brTag}💥 配合明細：${escHtml(sName)} × ${escHtml(dName)}</div><button type="button" class="btn sm" id="bdModalClose">✕</button></div>
<div class="wb-kpi-grid" style="margin-bottom:9px">
<div class="wb-kpi active"><div class="wb-kpi-lbl">合計爆發力</div><div class="wb-kpi-num" style="color:var(--gold)">${res.forbidden ? '⛔不可' : res.explosion}</div></div>
<div class="wb-kpi"><div class="wb-kpi-lbl">預估仔馬均SP</div><div class="wb-kpi-num" style="color:#67e8f9">${res.forbidden ? '-' : (res.estSpAvg || 0)}</div></div>
<div class="wb-kpi"><div class="wb-kpi-lbl">血脈活性 / 近親</div><div class="wb-kpi-num" style="font-size:14px">活性${res.bloodCount || 0}｜${res.inbredPct || 0}%/危${res.inbredDanger || 0}</div></div>
<div class="wb-kpi"><div class="wb-kpi-lbl">母馬有效仔出</div><div class="wb-kpi-num">${res.effKodashi || (dam && dam.subOutput) || 0}</div></div>
</div>
<div class="muted" style="font-size:11px;margin-bottom:5px">🔥金框＝大額核心(≥+6)｜⭐藍框＝重點加分(≥+3)</div>
<div class="bd-list">${sorted.length ? sorted.map(({ lbl, meta }) => `<div class="bd-pill ${meta.badgeCls}">${meta.tier === 'high' ? '🔥 ' : (meta.tier === 'mid' ? '⭐ ' : '• ')}${escHtml(lbl)}</div>`).join('') : '<span class="muted">無爆發力加成項</span>'}</div>
${(res.adviceBadges || []).length ? `<div class="ctl-row" style="margin-top:6px">${res.adviceBadges.map((a) => `<span class="badge b-ok">${escHtml(a)}</span>`).join('')}</div>` : ''}
${(res.warnings || []).length ? `<div class="ctl-row" style="margin-top:6px">${res.warnings.map((w) => `<span class="badge b-danger">${escHtml(w)}</span>`).join('')}</div>` : ''}
<div class="ctl-row" style="margin-top:10px;justify-content:flex-end"><button type="button" class="btn sm primary" id="bdGoBreed">🧬 帶入選配引擎</button><button type="button" class="btn sm" id="bdModalOk">關閉</button></div>`;
openModalWithHistory('editModal');
body.querySelector('#bdModalClose')?.addEventListener('click', () => closeTopModal(false));
body.querySelector('#bdModalOk')?.addEventListener('click', () => closeTopModal(false));
body.querySelector('#bdGoBreed')?.addEventListener('click', () => {
closeTopModal(false);
if (sire && sire.nameJp) { APP.previewSire = sire; APP.pendingBreedSire = `${sire.nameJp}_${sire.birthYear || 0}`; }
switchTab('ranch');
});
}
export function openPedigreeModal(horse, opts = {}) {
if (!horse) return;
const body = document.getElementById('editModalBody');
if (!body) return;
setModalWide_(true);
let showGen4 = Boolean(opts.showGen4), showRev = false;
const titleName = formatHorseName(horse, { owned: opts.owned !== false }, APP).primary || horse.nameJp || '?';
const draw = () => {
const revHtml = (showRev && typeof opts.buildRevBox === 'function') ? opts.buildRevBox(horse, horse.region || 'JP') : '';
body.innerHTML = `<div class="card-hd"><div class="card-title">🧬 完整血統表：${escHtml(titleName)} (${horse.birthYear || '?'}・${horse.sex || ''})</div><div class="ctl-row" style="margin:0">${typeof opts.buildRevBox === 'function' ? `<button type="button" class="btn sm primary" id="pmRevBtn">${showRev ? '▲收合試算' : '💞 反向試算全種馬'}</button>` : ''}${typeof opts.onEdit === 'function' ? '<button type="button" class="btn sm" id="pmEditBtn">✏️ 編輯41欄</button>' : ''}${typeof opts.onRename === 'function' ? '<button type="button" class="btn sm" id="pmRenameBtn">🏷️ 改名</button>' : ''}<button type="button" class="btn sm" id="pmClose">✕</button></div></div>
${renderPedigreeTreeHtml(horse, APP, { showGen4, treeId: 'pedModalTree' })}
${horse.note ? `<div class="muted" style="font-size:11.5px;margin-top:6px">備註：${escHtml(horse.note)}</div>` : ''}
${revHtml}`;
body.querySelector('#pmClose')?.addEventListener('click', () => { setModalWide_(false); closeTopModal(false); });
body.querySelector('.ped-toggle-g4')?.addEventListener('click', () => { showGen4 = !showGen4; draw(); });
body.querySelector('#pmRevBtn')?.addEventListener('click', () => { showRev = !showRev; draw(); });
body.querySelector('#pmEditBtn')?.addEventListener('click', () => { setModalWide_(false); opts.onEdit(); });
body.querySelector('#pmRenameBtn')?.addEventListener('click', () => { setModalWide_(false); opts.onRename(); });
};
draw();
openModalWithHistory('editModal');
}
export function openFutureOffspringModal(mare, foals = [], bossSet = null, onAdded = null) {
const body = document.getElementById('editModalBody');
if (!body) return;
setModalWide_(false);
const alertObj = classifyFutureOffspringAlert(foals, bossSet || buildBossRadarNameSet(APP.meta), 6);
const mName = formatHorseName(mare || {}, { owned: true }, APP).primary || (mare && mare.nameJp) || '?';
const draw = () => {
const ranch = APP.ranch || [];
const findSt = (f) => {
const hit = ranch.find((r) => r && normKey(r.nameJp) === normKey(f.nameJp) && (!f.birthYear || Number(r.birthYear) === Number(f.birthYear)));
return hit ? hit.ranchStatus : '';
};
const rowsHtml = alertObj.list.map((f, i) => {
const st = findSt(f);
const isWish = st === '待買清單' || st === '🌟未來副系種馬';
const isOwn = ['在籍中', '現役中', '幼駒'].includes(st);
const nmHtml = formatHorseNameHtml(f, { owned: isOwn, withTts: true }, APP);
const actBtn = isOwn
? `<span class="badge b-ok">🏠 ${escHtml(st)}</span>`
: (isWish
? '<span class="badge b-warn">✅ 已在待買</span>'
: `<button type="button" class="btn sm success fo-add-wish" data-fi="${i}">＋加入待買</button>`);
return `<div class="fo-modal-row ${f._isBossFoal ? 'is-boss' : ''}">
<div style="min-width:0;flex:1">
<div class="wb-name-line">
${f._isBossFoal ? '<span class="badge b-danger">👑魔王級</span>' : ''}
<strong>${nmHtml}</strong>
${renderKodashiPillHtml(f.subOutput)}
<span class="badge b-sp">${f.birthYear || '?'}年 ${f.sex || ''}</span>
</div>
<div class="muted" style="font-size:11px;margin-top:2px">父:${escHtml(f.sireRaw || '-')}｜SP:${escHtml(f.speed || f.spGrade || '-')}｜瞬${f.shun || 0}/持${f.ji || 0}/消${f.sho || 0}</div>
</div>
<div style="flex-shrink:0">${actBtn}</div>
</div>`;
}).join('');
body.innerHTML = `<div class="card-hd"><div class="card-title">${alertObj.hasBoss ? '🔺👑' : '⚠️'} 未來史實神駒（${escHtml(mName)}・共 ${alertObj.count} 匹）</div><button type="button" class="btn sm" id="foClose">✕</button></div>
<div class="muted" style="font-size:11.5px;margin-bottom:7px">未來仔出≥6／魔王級史實產駒，可直接一鍵加入待買：</div>
<div class="fo-modal-list">${rowsHtml || '<div class="muted">無符合條件之未來史實產駒。</div>'}</div>
<div class="ctl-row" style="margin-top:10px;justify-content:flex-end"><button type="button" class="btn sm" id="foDone">關閉</button></div>`;
body.querySelector('#foClose')?.addEventListener('click', () => closeTopModal(false));
body.querySelector('#foDone')?.addEventListener('click', () => closeTopModal(false));
body.querySelectorAll('.fo-add-wish').forEach((b) => b.addEventListener('click', async () => {
const foal = alertObj.list[Number(b.dataset.fi)]; if (!foal) return;
b.disabled = true; b.textContent = '寫入中...';
try {
const payload = buildMasterWishPayload(foal, { isDirectBuy: false, note: `防ロスト預約(母:${mare.nameJp || ''})` }, APP);
const r = await gasCall('upsertRanchHorse', { horse: payload });
if (Array.isArray(r.ranch)) APP.ranch = r.ranch;
invalidateGraph(); APP.emit('ranch');
toast(`🛒 已直接加入待買清單：${foal.nameJp || foal.nameEn} (${foal.birthYear})`);
if (typeof onAdded === 'function') onAdded();
draw();
} catch (e) { b.disabled = false; b.textContent = '＋加入待買'; toast('❌ 加入待買失敗：' + e.message); }
}));
};
draw();
openModalWithHistory('editModal');
}
export function renderAbcdPillsHtml(abcdRes, mareKey) {
if (!abcdRes || !abcdRes.configured || !abcdRes.configured.length) return '';
const pills = abcdRes.configured.map((bk) => {
const it = abcdRes.byBranch[bk]; if (!it) return '';
const exp = it.res.forbidden ? '⛔' : it.res.explosion;
const hot = !it.res.forbidden && it.res.explosion >= 22;
return `<button type="button" class="abcd-exp-chip ${BRANCH_META[bk]?.cls || ''} ${hot ? 'hot' : ''}" data-mk="${escHtml(mareKey)}" data-bk="${bk}" title="${bk}明細">${bk}:${exp}${hot ? '🔥' : ''}</button>`;
}).join('');
const spTxt = abcdRes.bestEstSp > 0 ? `<span class="muted" style="font-size:10.5px;margin-left:3px">均SP <b style="color:#67e8f9">${abcdRes.bestEstSp}</b></span>` : '';
return `<div class="abcd-exp-wrap" style="margin-top:3px;align-items:center">${pills}${spTxt}</div>`;
}
export function renderWbExpandRowHtml(colSpan, leftHtml, rightHtml) {
return `<tr class="wb-exp-row"><td colspan="${colSpan}"><div class="wb-detail-grid"><div class="wb-detail-col">${leftHtml}</div><div class="wb-detail-col">${rightHtml}</div></div></td></tr>`;
}
export function renderKpiBarHtml(kpis, curKey) {
return `<div class="wb-kpi-grid">${kpis.map((k) => `<button type="button" class="wb-kpi ${curKey === k.key ? 'active' : ''}" data-kpi="${escHtml(k.key)}"><div class="wb-kpi-lbl">${k.label}</div><div class="wb-kpi-num" style="color:${k.color || 'var(--txt)'}">${k.count} <span class="muted" style="font-size:11px">匹</span></div></button>`).join('')}</div>`;
}
function renderMiniNoteTagsHtml(h) {
const wm = getWhiteMarkingFromNote(h && h.note), fm = isFamousMareLineFromNote(h && h.note);
return `${wm ? `<span class="badge b-sp" title="白徴">白:${escHtml(wm)}</span>` : ''}${fm ? '<span class="badge b-ace" title="名牝">名牝</span>' : ''}`;
}
function renderStallionAbcdInlineHtml(horse, prof) {
const nk = normKey(horse && horse.nameJp);
return `<span class="abcd-bar" style="margin-left:0">${BRANCH_KEYS.map((bk) => {
const on = ((prof && prof.branches && prof.branches[bk] && prof.branches[bk].anchors) || []).some((x) => normKey(x) === nk);
return `<button type="button" class="abcd-btn abcd-${bk.toLowerCase()} wb-abcd-tog ${on ? 'on' : ''}" data-nm="${escHtml(horse.nameJp)}" data-bk="${bk}" title="${bk}錨點">${bk}</button>`;
}).join('')}</span>`;
}
function renderRegPill_(reg){
const r=(reg==='US'||reg==='EU')?reg:'JP';
return `<span class="reg-pill reg-${r.toLowerCase()}" title="區域（勾選後於上方批次移區）">${r}</span>`;
}
function renderMarkPill_(h,localMarks){
const mk=getHorseMark(h,localMarks);
if(!mk) return '';
const cls=mk==='★'?'mk-star':(mk==='◎'?'mk-dbl':(mk==='◯'?'mk-cir':'mk-tri'));
return `<span class="mk-pill ${cls}" title="印記 ${mk}（勾選後於上方批次下拉變更）">${mk}</span>`;
}
function renderRolePill_(h){
const m=String((h&&h.note)||'').match(/\[角:([^\]]+)\]/);
const r=m?m[1]:'';
return r?`<span class="badge b-role-tag" title="角色（於上方批次下拉調整）">${escHtml(r)}</span>`:'';
}
function canShowQuickMax79Btn_(h, effH, mHit, ctx = APP) {
if (!h || isOwnHomebredHorse(h, null, ctx, mHit)) return false;
return !isHistoricalMaxCapsule(effH || h, mHit || null);
}
export function renderMaresWorkbench(ctx) {
const { box, list, MR, g, offIdx, localMarks, regSelectHtml, onRerender } = ctx;
const gy = Number(APP.gameYear) || 1968;
const anchors = resolveAbcdAnchors(g, APP);
const bloodInv = buildRanchBloodlineInventory(g, APP, { includeWish: false });
const bossSet = buildBossRadarNameSet(APP.meta);
const enriched = list.map(({ h, idx }) => {
const mHit = g.lookupMasterExact(h), effH = mergeHorseWithMaster(h, mHit);
const sys = g.getSysOfHorse(h), rare = calcHorseRareMetrics(h, g, 'AUTO');
const retCd = calcBroodmareRetireCountdown(h, gy, mHit);
const rawFoals = findFutureHistoricalOffspring(mHit || h, offIdx, gy, 0);
const foalAlert = classifyFutureOffspringAlert(rawFoals, bossSet, 6);
const abcd = evalMareAgainstAbcd(h, anchors, g, APP), inv = bloodInv.getForHorse(h);
return {
h, idx, mHit, effH, sys, rare, retCd, foalAlert, abcd, inv,
isHighSp: abcd.bestEstSp >= 74 || abcd.bestExp >= 22,
isAged: Boolean(retCd && retCd.age !== null && retCd.age >= 15),
isProtFoal: foalAlert.count > 0, isCrowded: Boolean(inv && inv.count >= 4)
};
});
const kpis = [
{ key: 'ALL', label: '📋 全部在籍母馬', count: enriched.length, color: 'var(--txt)' },
{ key: 'HIGH_SP', label: '🔥 A~D高均SP/22+爆', count: enriched.filter((x) => x.isHighSp).length, color: 'var(--gold)' },
{ key: 'AGED', label: '⚠️ 高齡換血(≥15)', count: enriched.filter((x) => x.isAged).length, color: '#f87171' },
{ key: 'FOAL', label: '🔺 史實神駒/魔王', count: enriched.filter((x) => x.isProtFoal).length, color: '#38bdf8' },
{ key: 'CROWD', label: '📦 親系偏多(≥4)', count: enriched.filter((x) => x.isCrowded).length, color: '#fbbf24' }
];
const curKpi = MR.wbKpi || 'ALL';
let rows = enriched.filter((x) => curKpi === 'HIGH_SP' ? x.isHighSp : (curKpi === 'AGED' ? x.isAged : (curKpi === 'FOAL' ? x.isProtFoal : (curKpi === 'CROWD' ? x.isCrowded : true))));
const abcdSort = MR.mareAbcdSort || '';
if (abcdSort) {
const sc = (x) => abcdSort === 'BEST_EXP' ? x.abcd.bestExp : (abcdSort === 'BEST_SP' ? x.abcd.bestEstSp : (x.abcd.byBranch[abcdSort] ? x.abcd.byBranch[abcdSort].res.explosion : -99));
rows = rows.slice().sort((a, b) => (sc(b) - sc(a)) || ((MARK_RANK[getHorseMark(b.h, localMarks)] || 0) - (MARK_RANK[getHorseMark(a.h, localMarks)] || 0)) || compareGojuon(a.h.nameJp || '', b.h.nameJp || ''));
}
const abcdSortBar = anchors.configured.length ? `<div class="ctl-row" style="margin:5px 0;gap:4px"><span class="filter-lbl">🎯 A~D排序：</span><button type="button" class="chip sm wb-abcd-sort ${!abcdSort ? 'active' : ''}" data-as="">沿用上方</button><button type="button" class="chip sm wb-abcd-sort ${abcdSort === 'BEST_SP' ? 'active-gold' : ''}" data-as="BEST_SP">🎯ABCD最高均SP</button><button type="button" class="chip sm wb-abcd-sort ${abcdSort === 'BEST_EXP' ? 'active' : ''}" data-as="BEST_EXP">💥ABCD最高爆</button>${anchors.configured.map((bk) => `<button type="button" class="chip sm wb-abcd-sort ${abcdSort === bk ? 'active' : ''}" data-as="${bk}">${bk}分家爆</button>`).join('')}</div>` : '';
const abcdLookup = new Map(), foalLookup = new Map();
const cardsHtml = rows.map((x) => {
const { h, idx, mHit, effH, sys, rare, retCd, foalAlert, abcd, inv } = x;
const k = `r_${idx}`, bKey = `${h.nameJp}__${h.birthYear}`;
abcdLookup.set(k, { h, abcd });
if (foalAlert.count) foalLookup.set(k, { h, foals: foalAlert.list });
const ageBdg = retCd && retCd.age !== null ? `<span class="badge ${retCd.level === 'danger' ? 'b-danger' : retCd.level === 'warn' ? 'b-warn' : 'b-ok'}" title="${escHtml(retCd.label || '')}">${retCd.age}歲</span>` : `<span class="badge b-sp">${h.birthYear}</span>`;
const max79Btn = canShowQuickMax79Btn_(h, effH, mHit, APP) ? `<button type="button" class="btn sm gold mr-max79-one" data-idx="${idx}" title="直寫79/S+">⚡79</button>` : '';
const sp = renderHorseSplitParts(effH, { masterHit: mHit, hideKodashi: true, compactMax79: true, hideFactors: true });
return `<div class="horse-card mr-dual-card ${isAceHorse(h) ? 'ace-card' : ''}">
<div class="mr-card-hd">
<div class="mr-card-left">
<div class="wb-name-line">
<input type="checkbox" class="mr-bchk w-auto" data-bk="${escHtml(bKey)}" ${MR.batchKeys.has(bKey) ? 'checked' : ''}>
<span class="wb-name-click mr-open-ped" data-idx="${idx}" title="點馬名開 3/4 代血統樹">${formatHorseNameHtml(h, { owned: true, withTts: true }, APP)}</span>
</div>
<div class="parent-sub">父:${escHtml(formatParentName(h, true, {}, APP).primary)} × 母:${escHtml(formatParentName(h, false, {}, APP).primary)}</div>
<div class="mr-l-row mr-hero-row">${renderKodashiPillHtml(effH.subOutput)}${renderProminentFactorsHtml(effH)}${ageBdg}${renderOffspringTriHtml(foalAlert, k)}${renderRegPill_(h.region)}${renderMarkPill_(h, localMarks)}${renderRolePill_(h)}${max79Btn}</div>
<div class="mr-l-row">${sys ? `<span class="badge ${sys.sysType === 'ST' ? 'b-st' : 'b-sp'}">${escHtml(sys.jp)} ${sys.sysType}</span>` : ''}${rare.label ? `<span class="badge b-rare-sys">${escHtml(rare.label)}</span>` : ''}${inv && inv.count >= 4 ? `<span class="badge b-danger">${escHtml(inv.parentName.slice(0, 4))}:${inv.count}</span>` : ''}${renderCoatBadgesHtml(effH.coat, true, APP, effH)}${renderMiniNoteTagsHtml(h)}${h.vitality ? `<span class="badge b-ok">活${h.vitality}</span>` : ''}</div>
${renderAbcdPillsHtml(abcd, k)}
</div>
${sp.octHtml ? `<div class="mr-card-right mr-card-oct mr-edit" data-idx="${idx}" title="點擊八角圖編輯 41 欄">${sp.octHtml}</div>` : ''}
</div>
${sp.specsHtml ? `<div class="mr-spec-box">${sp.specsHtml}</div>` : ''}
</div>`;
}).join('');
box.innerHTML = `${renderKpiBarHtml(kpis, curKpi)}${abcdSortBar}<div class="horse-card-list cards-grid-2">${cardsHtml || '<div class="card muted is-expanded">此篩選下無繁殖母馬。</div>'}</div>`;
box.querySelectorAll('.wb-kpi').forEach((b) => b.addEventListener('click', () => { MR.wbKpi = b.dataset.kpi; onRerender(); }));
box.querySelectorAll('.wb-abcd-sort').forEach((b) => b.addEventListener('click', () => { MR.mareAbcdSort = b.dataset.as; onRerender(); }));
box.querySelectorAll('.abcd-exp-chip').forEach((b) => b.addEventListener('click', (e) => {
e.stopPropagation();
const rec = abcdLookup.get(b.dataset.mk), br = rec && rec.abcd && rec.abcd.byBranch[b.dataset.bk];
if (br) openBreedingBreakdownModal(br.sire, rec.h, br.res, b.dataset.bk);
}));
box.querySelectorAll('.foal-tri-btn').forEach((b) => b.addEventListener('click', (e) => {
e.stopPropagation();
const rec = foalLookup.get(b.dataset.fk);
if (rec) openFutureOffspringModal(rec.h, rec.foals, bossSet, onRerender);
}));
}
export function renderStallionsWorkbench(ctx) {
const { box, list, ownedMares, MR, g, localMarks, regSelectHtml, onRerender } = ctx;
const gy = Number(APP.gameYear) || 1968, prof = loadStrategyProfile(APP), anchorSet = new Set();
BRANCH_KEYS.forEach((bk) => ((prof.branches && prof.branches[bk] && prof.branches[bk].anchors) || []).forEach((n) => anchorSet.add(normKey(n))));
const enriched = list.map(({ h, idx }) => {
const mHit = g.lookupMasterExact(h), effH = mergeHorseWithMaster(h, mHit);
const sys = g.getSysOfHorse(h), rare = calcHorseRareMetrics(h, g, 'AUTO'), ageVal = calcRelativeAge(h.birthYear, gy);
let topExp = 0, topSp = 0, sumExp = 0, cnt = 0;
(ownedMares || []).filter((m) => (m.region || 'JP') === (h.region || 'JP')).forEach((m) => {
const r = calcBreedingV51(h, m, { graph: g, preset: APP.preset }, APP);
if (r.forbidden) return;
cnt++; sumExp += r.explosion;
if (r.explosion > topExp) topExp = r.explosion;
if ((r.estSpAvg || 0) > topSp) topSp = r.estSpAvg || 0;
});
return { h, idx, mHit, effH, sys, rare, ageVal, isAnchor: anchorSet.has(normKey(h.nameJp)), isHighKd: Number(effH.subOutput || 0) >= 7, isOld: ageVal !== null && ageVal >= 20, topExp, topSp, avgExp: cnt ? (sumExp / cnt).toFixed(1) : '-', cnt };
});
const kpis = [
{ key: 'ALL', label: '🐎 全部在籍種馬', count: enriched.length, color: 'var(--txt)' },
{ key: 'ANCHOR', label: '👑 A/B/C/D 錨點', count: enriched.filter((x) => x.isAnchor).length, color: 'var(--gold)' },
{ key: 'RARE', label: '🧬 零細血統', count: enriched.filter((x) => x.rare.isRare).length, color: '#38bdf8' },
{ key: 'HIGH_KD', label: '💎 高仔出(≥7)', count: enriched.filter((x) => x.isHighKd).length, color: '#34d399' },
{ key: 'OLD', label: '⏳ 高齡待退(≥20)', count: enriched.filter((x) => x.isOld).length, color: '#f87171' }
];
const curKpi = MR.wbKpi || 'ALL';
const rows = enriched.filter((x) => curKpi === 'ANCHOR' ? x.isAnchor : (curKpi === 'RARE' ? x.rare.isRare : (curKpi === 'HIGH_KD' ? x.isHighKd : (curKpi === 'OLD' ? x.isOld : true))));
const cardsHtml = rows.map(({ h, idx, mHit, effH, sys, rare, ageVal, topExp, topSp, avgExp, cnt }) => {
const bKey = `${h.nameJp}__${h.birthYear}`;
const max79Btn = canShowQuickMax79Btn_(h, effH, mHit, APP) ? `<button type="button" class="btn sm gold mr-max79-one" data-idx="${idx}" title="直寫79/S+">⚡79</button>` : '';
const sp = renderHorseSplitParts(effH, { masterHit: mHit, hideKodashi: true, compactMax79: true, hideFactors: true });
return `<div class="horse-card mr-dual-card ${isAceHorse(h) ? 'ace-card' : ''}">
<div class="mr-card-hd">
<div class="mr-card-left">
<div class="wb-name-line">
<input type="checkbox" class="mr-bchk w-auto" data-bk="${escHtml(bKey)}" ${MR.batchKeys.has(bKey) ? 'checked' : ''}>
<span class="wb-name-click mr-open-ped" data-idx="${idx}" title="點馬名開 3/4 代血統樹">${formatHorseNameHtml(h, { owned: true, withTts: true }, APP)}</span>
</div>
<div class="parent-sub">父:${escHtml(formatParentName(h, true, {}, APP).primary)} × 母:${escHtml(formatParentName(h, false, {}, APP).primary)}</div>
<div class="mr-l-row mr-hero-row">${renderKodashiPillHtml(effH.subOutput)}${renderProminentFactorsHtml(effH)}<span class="badge b-sp">${ageVal !== null ? `${ageVal}歲` : h.birthYear}</span>${renderRegPill_(h.region)}${renderMarkPill_(h, localMarks)}${renderRolePill_(h)}</div>
<div class="mr-l-row">${renderStallionAbcdInlineHtml(h, prof)}<button type="button" class="btn sm primary mr-go-breed" data-key="${escHtml(h.nameJp)}_${h.birthYear}">🧬選配</button>${max79Btn}</div>
<div class="mr-l-row">${sys ? `<span class="badge ${sys.sysType === 'ST' ? 'b-st' : 'b-sp'}">${escHtml(sys.jp)} ${sys.sysType}</span>` : ''}${rare.label ? `<span class="badge b-rare-sys">${escHtml(rare.label)}</span>` : ''}${renderTraitTransitionHtml(h, APP)}${renderCoatBadgesHtml(effH.coat, true, APP, effH)}${renderMiniNoteTagsHtml(h)}${h.facilityTop10 ? `<span class="badge b-purple">${escHtml(h.facilityTop10)}</span>` : ''}</div>
<div style="font-size:11px;margin-top:2px">同區${cnt}母：最高爆 <b style="color:var(--gold)">${topExp || '-'}</b>｜均${avgExp}｜均SP <b style="color:#67e8f9">${topSp || '-'}</b></div>
</div>
${sp.octHtml ? `<div class="mr-card-right mr-card-oct mr-edit" data-idx="${idx}" title="點擊八角圖編輯 41 欄">${sp.octHtml}</div>` : ''}
</div>
${sp.specsHtml ? `<div class="mr-spec-box">${sp.specsHtml}</div>` : ''}
</div>`;
}).join('');
box.innerHTML = `${renderKpiBarHtml(kpis, curKpi)}<div class="horse-card-list cards-grid-2">${cardsHtml || '<div class="card muted is-expanded">目前無在籍種馬。</div>'}</div>`;
box.querySelectorAll('.wb-kpi').forEach((b) => b.addEventListener('click', () => { MR.wbKpi = b.dataset.kpi; onRerender(); }));
box.querySelectorAll('.wb-abcd-tog').forEach((b) => b.addEventListener('click', async () => {
const nm = b.dataset.nm, bk = b.dataset.bk, nk = normKey(nm), cur = loadStrategyProfile(APP), nextB = {};
BRANCH_KEYS.forEach((k) => { const s = (cur.branches && cur.branches[k]) || { region: k === 'A' ? 'JP' : (k === 'B' ? 'US' : (k === 'C' ? 'EU' : 'ALL')), label: k, anchors: [] }; nextB[k] = { region: s.region, label: s.label, anchors: Array.isArray(s.anchors) ? s.anchors.slice() : [] }; });
const arr = nextB[bk].anchors;
nextB[bk].anchors = arr.some((x) => normKey(x) === nk) ? arr.filter((x) => normKey(x) !== nk) : [...arr, nm];
await saveStrategyProfileUpdate({ branches: nextB }); onRerender();
}));
}
export function renderFoals01Workbench(ctx) {
const { box, f01, MR, g, localMarks, regSelectHtml, onRerender } = ctx;
const gy = Number(APP.gameYear) || 1968;
const enriched = f01.map(({ h, idx }) => {
const mHit = g.lookupMasterExact(h);
return { h, idx, mHit, effF: mergeHorseWithMaster(h, mHit), age: calcRelativeAge(h.birthYear, gy) };
});
const kpis = [
{ key: 'ALL', label: '🍼 全部01幼駒', count: enriched.length, color: 'var(--txt)' },
{ key: 'DUE', label: '🌟 滿1~2歲待入廄', count: enriched.filter((x) => x.age !== null && x.age >= 1).length, color: 'var(--gold)' },
{ key: 'NEW0', label: '🍼 本年新駒(0歲)', count: enriched.filter((x) => x.age === 0).length, color: '#38bdf8' },
{ key: 'MALE', label: '👑 接班公馬(牡)', count: enriched.filter((x) => x.h.sex === '牡').length, color: '#34d399' },
{ key: 'FEMALE', label: '🐴 留繁母馬(牝)', count: enriched.filter((x) => x.h.sex === '牝').length, color: '#f472b6' }
];
const curKpi = MR.wbKpi || 'ALL';
const rows = enriched.filter((x) => curKpi === 'DUE' ? (x.age !== null && x.age >= 1) : (curKpi === 'NEW0' ? x.age === 0 : (curKpi === 'MALE' ? x.h.sex === '牡' : (curKpi === 'FEMALE' ? x.h.sex === '牝' : true))));
const cardsHtml = rows.map(({ h, idx, mHit, effF, age }) => {
const ace = isAceHorse(h);
const max79Btn = canShowQuickMax79Btn_(h, effF, mHit, APP) ? `<button type="button" class="btn sm gold mr-max79-one" data-idx="${idx}" title="直寫79/S+">⚡79</button>` : '';
const sp = renderHorseSplitParts(effF, { masterHit: mHit, hideKodashi: true, compactMax79: true, hideFactors: true }), bKey = `${h.nameJp}__${h.birthYear}`;
return `<div class="horse-card mr-dual-card ${ace ? 'ace-card' : ''}">
<div class="mr-card-hd">
<div class="mr-card-left">
<div class="wb-name-line">
<input type="checkbox" class="mr-bchk w-auto" data-bk="${escHtml(bKey)}" ${MR.batchKeys.has(bKey) ? 'checked' : ''}>
<span class="wb-name-click mr-open-ped" data-idx="${idx}" title="點馬名開 3/4 代血統樹">${formatHorseNameHtml(h, { owned: true, withTts: true }, APP)}</span>
</div>
<div class="parent-sub">父:${escHtml(formatParentName(h, true, {}, APP).primary)} × 母:${escHtml(formatParentName(h, false, {}, APP).primary)}</div>
<div class="mr-l-row mr-hero-row">${renderKodashiPillHtml(effF.subOutput)}${renderProminentFactorsHtml(effF)}<span class="badge ${age !== null && age >= 2 ? 'b-danger' : 'b-sp'}">${escHtml(formatAgeBadgeText(h.birthYear, gy, APP.editWindow, effF))} ${h.sex}</span>${renderRegPill_(h.region)}${renderMarkPill_(h, localMarks)}${renderRolePill_(h)}</div>
<div class="mr-l-row">${max79Btn}<button type="button" class="btn sm gold mr-name-btn" data-idx="${idx}">🏷️入廄</button>${h.sex === '牡' ? `<button type="button" class="btn sm primary mr-prev-f01" data-idx="${idx}">🧬預演</button>` : ''}${h.sex === '牡' ? renderTraitTransitionHtml(h, APP) : ''}${renderAceAndGenBadgesHtml(h, APP)}${renderCoatBadgesHtml(effF.coat, true, APP, effF)}</div>
</div>
${sp.octHtml ? `<div class="mr-card-right mr-card-oct mr-edit" data-idx="${idx}" title="點擊八角圖編輯 41 欄">${sp.octHtml}</div>` : ''}
</div>
${sp.specsHtml ? `<div class="mr-spec-box">${sp.specsHtml}</div>` : ''}
</div>`;
}).join('');
box.innerHTML = `${renderKpiBarHtml(kpis, curKpi)}<div class="horse-card-list cards-grid-2">${cardsHtml || '<div class="card muted is-expanded">目前 01 表無幼駒。</div>'}</div>`;
box.querySelectorAll('.wb-kpi').forEach((b) => b.addEventListener('click', () => { MR.wbKpi = b.dataset.kpi; onRerender(); }));
}
export function renderActivesWorkbench(ctx) {
const { box, list, ranch, MR, g, localMarks, regSelectHtml, onRerender } = ctx;
const enriched = list.map(({ h, idx }) => {
const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
const st = calcHorseScheduleStats(h, APP.races || []), hof = calcHallOfFameProgress(h, APP.races || []);
const pedTarget = m01 ? Object.assign({}, m01, { sireRaw: m01.sireRaw || h.sireRaw || '' }) : h;
const effAct = mergeHorseWithMaster(Object.assign({}, h, { spGrade: h.speedGrade || h.spGrade || '' }), mergeHorseWithMaster(m01 || {}, g.lookupMasterExact(m01 || h)));
return { h, idx, m01, st, hof, pedTarget, effAct };
});
const kpis = [
{ key: 'ALL', label: '🏇 全部現役馬', count: enriched.length, color: 'var(--txt)' },
{ key: 'HOF_GO', label: '🏆 衝金殿堂(<8勝)', count: enriched.filter((x) => !x.hof.ready).length, color: 'var(--gold)' },
{ key: 'READY', label: '💎 已達標可退', count: enriched.filter((x) => x.hof.ready).length, color: '#34d399' },
{ key: 'OLD', label: '🏁 屆齡退役(≥5歲)', count: enriched.filter((x) => Number(x.h.age || 0) >= 5).length, color: '#f87171' }
];
const curKpi = MR.wbKpi || 'ALL';
const rows = enriched.filter((x) => curKpi === 'HOF_GO' ? !x.hof.ready : (curKpi === 'READY' ? x.hof.ready : (curKpi === 'OLD' ? Number(x.h.age || 0) >= 5 : true)));
const cardsHtml = rows.map(({ h, idx, m01, st, hof, pedTarget, effAct }) => {
const ace = isAceHorse(h) || isAceHorse(m01);
const hasAceTag = String(h.note || '').includes('[👑主力]') || Boolean(m01 && String(m01.note || '').includes('[👑主力]'));
const sp = renderHorseSplitParts(effAct, { hideKodashi: true, compactMax79: true, hideFactors: true }), bKey = `${h.nameJp}__${h.birthYear}`;
return `<div class="horse-card mr-dual-card ${ace ? 'ace-card' : ''}">
<div class="mr-card-hd">
<div class="mr-card-left">
<div class="wb-name-line">
<input type="checkbox" class="mr-bchk w-auto" data-bk="${escHtml(bKey)}" ${MR.batchKeys.has(bKey) ? 'checked' : ''}>
<span class="wb-name-click mr-open-ped-act" data-idx="${idx}" title="點馬名開 3/4 代血統樹">${formatHorseNameHtml(h, { owned: true, withTts: true }, APP)}</span>
</div>
<div class="parent-sub">父:${escHtml(formatParentName(pedTarget, true, {}, APP).primary)} × 母:${escHtml(formatParentName(pedTarget, false, {}, APP).primary)}｜${escHtml(h.role || '')}・${st.count}戰</div>
<div class="mr-l-row mr-hero-row">${renderKodashiPillHtml(effAct.subOutput)}${renderProminentFactorsHtml(effAct)}<span class="badge b-sp">${h.age}歲${h.sex}</span><span class="badge ${hof.ready ? 'b-ace' : 'b-warn'}">${hof.totalEffG1}/8勝</span>${renderRegPill_(h.origin)}${renderMarkPill_(m01 || h, localMarks)}${renderRolePill_(m01 || h)}</div>
<div class="mr-l-row"><button type="button" class="btn sm primary mr-go-sched" data-nm="${escHtml(h.nameJp)}">🏆甘特</button><button type="button" class="btn sm mr-brick" data-idx="${idx}">🧱排程</button><button type="button" class="btn sm warn mr-retire" data-idx="${idx}">🎓退役</button>${effAct.coat ? renderCoatBadgesHtml(effAct.coat, true, APP, effAct) : ''}${h.sex === '牡' ? renderTraitTransitionHtml(pedTarget, APP) : ''}</div>
</div>
${sp.octHtml ? `<div class="mr-card-right mr-card-oct mr-edit-act" data-idx="${idx}" title="點擊八角圖編輯現役六角">${sp.octHtml}</div>` : ''}
</div>
${sp.specsHtml ? `<div class="mr-spec-box">${sp.specsHtml}</div>` : ''}
</div>`;
}).join('');
box.innerHTML = `${renderKpiBarHtml(kpis, curKpi)}<div class="horse-card-list cards-grid-2">${cardsHtml || '<div class="card muted is-expanded">目前無現役馬。</div>'}</div>`;
box.querySelectorAll('.wb-kpi').forEach((b) => b.addEventListener('click', () => { MR.wbKpi = b.dataset.kpi; onRerender(); }));
}
export function batchApplyMax79Staged(items, g, ctx = APP) {
let okCnt = 0, potCnt = 0, skipCnt = 0;
(items || []).forEach((it) => {
const h = (ctx.ranch || []).find((r) => r && normKey(r.nameJp) === normKey(it.nameJp) && (!it.birthYear || Number(r.birthYear) === Number(it.birthYear)));
if (!h) { skipCnt++; return; }
const mHit = g ? g.lookupMasterExact(h) : null;
if (isOwnHomebredHorse(h, null, ctx, mHit)) { skipCnt++; return; }
const patched = buildMax79EditPatch(h, { masterHit: mHit, includePotBottom: true }, ctx);
if (!patched.ok) { skipCnt++; return; }
stageRanchUpsert(patched.horse, { nameJp: h.nameJp, birthYear: h.birthYear }, 'buy', ctx);
okCnt++; if (patched.addedPotBottom) potCnt++;
});
return { okCnt, potCnt, skipCnt };
}
export async function applySingleMax79Direct(horse, g, ctx = APP) {
if (!horse || !horse.nameJp) return { ok: false, reason: '無效馬匹' };
const mHit = g ? g.lookupMasterExact(horse) : null;
if (isOwnHomebredHorse(horse, null, ctx, mHit)) return { ok: false, reason: '自家架空馬不可魔改' };
const patched = buildMax79EditPatch(horse, { masterHit: mHit, includePotBottom: true }, ctx);
if (!patched.ok) return { ok: false, reason: patched.reason || '無法魔改' };
const r = await gasCall('upsertRanchHorse', { horse: patched.horse, originalKey: { nameJp: horse.nameJp, birthYear: horse.birthYear } });
if (Array.isArray(r.ranch)) ctx.ranch = r.ranch;
invalidateGraph(); if (typeof ctx.emit === 'function') ctx.emit('ranch');
return { ok: true, horse: patched.horse };
}
export async function batchApplyMax79Direct(items, g, ctx = APP) {
const ranchUpserts = [];
let skipCnt = 0;
(items || []).forEach((it) => {
const h = (ctx.ranch || []).find((r) => r && normKey(r.nameJp) === normKey(it.nameJp) && (!it.birthYear || Number(r.birthYear) === Number(it.birthYear)));
if (!h) { skipCnt++; return; }
const mHit = g ? g.lookupMasterExact(h) : null;
if (isOwnHomebredHorse(h, null, ctx, mHit)) { skipCnt++; return; }
const patched = buildMax79EditPatch(h, { masterHit: mHit, includePotBottom: true }, ctx);
if (!patched.ok) { skipCnt++; return; }
ranchUpserts.push({ horse: patched.horse, originalKey: { nameJp: h.nameJp, birthYear: h.birthYear } });
});
if (!ranchUpserts.length) return { ok: true, okCnt: 0, skipCnt };
let res;
try {
res = await gasCall('commitStagedChanges', { ranchUpserts, notePatches: [], regionMoves: [], foal09Aces: [], paramUpdates: [] });
} catch (err) {
if (/未知|unknown|commitStagedChanges|not found/i.test(String(err && err.message || err))) {
for (const ru of ranchUpserts) res = await gasCall('upsertRanchHorse', { horse: ru.horse, originalKey: ru.originalKey });
} else throw err;
}
if (res && Array.isArray(res.ranch)) ctx.ranch = res.ranch;
invalidateGraph(); if (typeof ctx.emit === 'function') ctx.emit('ranch');
return { ok: true, okCnt: ranchUpserts.length, skipCnt };
}
