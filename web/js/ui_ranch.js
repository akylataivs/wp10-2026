// WP10 2026 V5.6-P1B — ui_ranch.js
import {APP,gasCall,toast} from './api.js';
import {countAbilityFactors,normalizeTemper,normalizeRunningStyle,mergeHorseWithMaster,estimateDistRangeFromStamina} from './engine_params.js';
import {
escHtml,normKey,getOutcrossSiresList,normalizeCoatName,renderCoatBadgesHtml,compareGojuon,
classifyMasterSource,buildGraphIndex,inferRegionFromCountry,renderPedigreeTreeHtml,invalidateGraph,
formatHorseName,formatHorseNameHtml,renderUmaBadgeHtml,renderAceAndGenBadgesHtml,isAceHorse,
buildBannedDescendantSet,isHorseBanned,buildMasterHexPayload,renderTraitTransitionHtml,renderOffspringTraitBadgeHtml
} from './engine_graph.js';
import {formatParentName} from './engine_pedigree.js';
import {calcBreedingV51,calcBreedingWithSimDelta} from './engine_breeding.js';
import {
loadSavedSortSpec,createMultiComparator,extractSortFieldValue,loadLocalMarks,
calcHorseRareMetrics,calcRigidGeneScore,classifyPurchaseWindow,resolveBoughtRanchStatus,formatAgeBadgeText,
buildMasterOffspringIndex,getHorseMark,setMarkTagInNote
} from './engine_filter_sort.js';
import {renderHorseCapabilityBlockHtml,renderStrippedShippuHtml} from './ui_specs.js';
import {isOwnHomebredHorse} from './engine_strategy.js';
import {stageRanchUpsert} from './engine_stage.js';
import {loadStrategyProfile,getAssignMap,saveBreedAssignYear,renderStrategyBarHtml,bindStrategyBar,renderRoleSelectHtml,applyHorseRoleChange} from './ui_strategy_bar.js';
import {
createDefaultPs5Filter,resetPs5Filter,countActivePs5Filters,matchHorsePs5Filter,
matchBreedResPs5Filter,renderSort3BarHtml,bindSort3Bar,renderPs5PanelHtml,bindPs5Panel,
renderMarkBarHtml,applyHorseMarkChange,toggleCompareHorse,isHorseInCompare,openCompareModal
} from './ui_filter_panel.js';
import {renderArmyModePanel} from './ui_ranch_army.js';
import {renderMatrixAiPanel} from './ui_ai_drawer.js';
const ST = {
mode: 'sire2dam',sireKey: '',sireSearch: '',damKey: '',damSearch: '',candSearch: '',focusCandQ: false,
pool: 'ranch_active',regionFilter: 'ALL',sysFilter: 'NO_ST',inbredFilter: 'ALL',
onlyAceDam: false,onlyHomebred: false,ownYearFilter: 'ALL',exactYear: 'ALL',
yearMin: 1972,yearMax: 1973,yearInit: false,lastYr: 0,
hideOwnedOrWish: false,hideAssigned: false,simCrossRegion: false,simTop10: false,sim3C: false,estKijun: false,
sortBy: 'explosion',
sortLevels: loadSavedSortSpec('breed',[{key: 'explosion',dir: 'desc'},{key: 'fit3',dir: 'desc'},{key: 'kodashi',dir: 'desc'}]),
ps5: createDefaultPs5Filter(),advOpen: false,displayLimit: 80,
armyMareGroup: 'founder_all',armyRegion: 'ALL',armySireScope: 'editable_or_active',
armyHighExp: 18,armyMinKodashi: 7,armyAvoidST: true,armyZeroInb: false,
armyOnlyEstSp: false,armyOnlyRare: false,armyFacGt1: false,armyHistStudOnly: false,
expandedKey: '',gen4Map: {}
};
let _shellMounted = false,_offIdxCache = null,_offIdxRef = null;
const getOffIdx = () => (_offIdxCache && _offIdxRef === APP.master) ? _offIdxCache : (_offIdxRef = APP.master,_offIdxCache = buildMasterOffspringIndex(APP.master || []));
function syncYearToGame(force = false) {
const gy = Number(APP.gameYear) || 1972;
if (!force && ST.yearInit && ST.lastYr === gy) return;
ST.yearInit = true;ST.lastYr = gy;ST.yearMin = gy;ST.yearMax = gy + 1;ST.exactYear = 'ALL';
}
function buildRanchStatusLookup() {
const exact = new Map(),noYear = new Map();
(APP.ranch || []).forEach((r) => {
if (['舊檔封存','已退役售出'].includes(r.ranchStatus)) return;
const nk = normKey(r.nameJp),by = Number(r.birthYear) || 0;
if (!nk) return;
if (by > 0) exact.set(`${nk}_${by}`,r.ranchStatus);
else noYear.set(nk,r.ranchStatus);
});
const getStatus = (h) => {
const nk = normKey(h && (h.nameJp || h.nameEn)),by = Number(h && h.birthYear) || 0;
return nk ? ((by > 0 ? exact.get(`${nk}_${by}`) : '') || noYear.get(nk) || '') : '';
};
return {exact,noYear,getStatus};
}
function getSires() {
const ranch = APP.ranch || [],seen = new Set();
const sk = (h) => `${normKey(h.nameJp)}_${Number(h.birthYear) || 0}`;
const aceOwnSires = [],ownedSires = [],youngOwnSires = [];
const pushOwn = (h,isY) => {const k = sk(h);if (!k || seen.has(k)) return;seen.add(k);(isAceHorse(h) ? aceOwnSires : isY ? youngOwnSires : ownedSires).push(h);};
ranch.filter((h) => h.sex === '牡' && h.ranchStatus === '在籍中').forEach((h) => pushOwn(h,false));
ranch.filter((h) => h.sex === '牡' && ['現役中','幼駒'].includes(h.ranchStatus)).forEach((h) => pushOwn(h,true));
(APP.activeHorses || []).filter((h) => h.sex === '牡' && !String(h.role || '').includes('已退役')).forEach((h) => pushOwn(Object.assign({region: h.origin || 'JP',ranchStatus: '現役中'},h),true));
(APP.foals || []).filter((f) => f.sex === '牡' && !String(f.status || '').includes('捨棄') && (isAceHorse(f) || String(f.status || '').includes('定案'))).forEach((f) => pushOwn({nameJp: f.foalName,birthYear: f.birthYear,sex: '牡',sireRaw: f.sireRaw,damRaw: f.damRaw,coat: f.coat,note: f.note,region: f.region || 'JP',ranchStatus: '09幼駒'},true));
const mMap = new Map();
(APP.master || []).forEach((h) => {if (h.sex !== '牡') return;const s = classifyMasterSource(h);if (!s.isExternalAncestor && !s.isRetireStub) mMap.set(normKey(h.nameJp),h);});
const futureSires = [];
getOutcrossSiresList(APP).forEach((o) => {
if ([...aceOwnSires,...ownedSires].some((r) => normKey(r.nameJp) === normKey(o.name))) return;
const f = mMap.get(normKey(o.name));
futureSires.push(f ? Object.assign({_tag: `${o.trait}/${o.region}`,_isOutcross: true,region: o.region},f) : {nameJp: o.name,birthYear: o.birthYear || 1970,sex: '牡',subOutput: 7,region: o.region,_tag: `${o.trait}/${o.region}`,_isOutcross: true});
});
return {aceOwnSires,ownedSires,youngOwnSires,futureSires};
}
function getCandidatePool(targetSex,bannedSet,ranchLookup,filterCtx) {
let list = [];
if (ST.pool === 'ranch_active') list = (APP.ranch || []).filter((h) => h.sex === targetSex && ['在籍中','現役中','幼駒'].includes(h.ranchStatus));
else if (ST.pool === 'ranch_wish') list = (APP.ranch || []).filter((h) => h.sex === targetSex && ['待買清單','🌟未來副系種馬'].includes(h.ranchStatus));
else {
list = (APP.master || []).filter((h) => {
if (h.sex !== targetSex) return false;
const src = classifyMasterSource(h);
if (src.isExternalAncestor || src.isRetireStub || isHorseBanned(h,bannedSet)) return false;
if (ST.hideOwnedOrWish && ranchLookup.getStatus(h)) return false;
const by = Number(h.birthYear || 0), hasCq = Boolean(ST.candSearch.trim());
if (!hasCq) {if (ST.exactYear !== 'ALL') {if (by !== Number(ST.exactYear)) return false;}
else if (ST.ps5.ageChips.size === 0 && by && (by < ST.yearMin || by > ST.yearMax)) return false;}
return ST.regionFilter === 'ALL' || src.region === ST.regionFilter;
});
}
if (ST.pool !== 'master' && ST.onlyAceDam) list = list.filter((h) => isAceHorse(h));
if (ST.pool !== 'master' && ST.onlyHomebred) list = list.filter((h) => isOwnHomebredHorse(h,null,APP,filterCtx.graph ? filterCtx.graph.lookupMasterExact(h) : null));
if (ST.pool !== 'master' && ST.ownYearFilter !== 'ALL') list = list.filter((h) => Number(h.birthYear || 0) === Number(ST.ownYearFilter));
if (ST.pool === 'master' && ST.ps5.factorMin === '2+') list = list.filter((h) => countAbilityFactors(h) >= 2);
const ps5NoSex = Object.assign({},ST.ps5,{sexM: true,sexF: true});
const cq = ST.candSearch.trim().toLowerCase();
if (cq) list = list.filter((h) => {const fn = formatHorseName(h,{owned: ST.pool !== 'master'},APP); return [h.nameJp,h.nameEn,fn.meta.en,h.sireRaw,h.damRaw,h.note].some((x) => String(x || '').toLowerCase().includes(cq));});
return list.filter((h) => matchHorsePs5Filter(ST.pool === 'master' ? h : mergeHorseWithMaster(h,filterCtx.graph ? filterCtx.graph.lookupMasterExact(h) : null),ps5NoSex,filterCtx));
}
function mountRanchShell(pane) {
syncYearToGame(false);
pane.innerHTML = `<div class="mode-tabs" id="brModeTabs"><button type="button" class="mode-tab active" data-bm="sire2dam">🐎 1公選母（選妃）</button><button type="button" class="mode-tab" data-bm="dam2sire">👑 1母選公（挑夫）</button><button type="button" class="mode-tab" data-bm="army">🌟 軍團選種馬（異質）</button><button type="button" class="mode-tab" data-bm="matrix">📊 M×N矩陣＆AI包</button></div><div id="brStratBar"></div><div id="brPreviewBanner"></div><div class="card"><div id="brModeHeader"></div><div id="brSireHits" class="chip-bar" style="display:none"></div><div id="brMasterCtrls"></div><div id="brFilterCtrls"></div><div id="brSortBar"></div><div id="brAdvDrawer" style="display:none"></div><div id="brAssignBar"></div><div id="brSummaryLine" class="muted" style="font-size:11.5px;margin-top:4px"></div></div><div id="brResultList"></div>`;
pane.querySelectorAll('[data-bm]').forEach((b) => b.addEventListener('click',() => {ST.mode = b.dataset.bm;ST.displayLimit = 80;ST.expandedKey = '';renderBreedBody(pane);}));
_shellMounted = true;
}
function renderSearchHits(pane,targetSex,qStr) {
const box = pane.querySelector('#brSireHits'),q = String(qStr || '').trim();
if (q.length < 2) {box.style.display='none';box.innerHTML='';return;}
const low = q.toLowerCase();
const hits = (APP.master || []).filter((h) => {
if (h.sex !== targetSex) return false;
const s = classifyMasterSource(h);
return !s.isExternalAncestor && !s.isRetireStub && (String(h.nameJp || '').toLowerCase().includes(low) || String(h.nameEn || '').toLowerCase().includes(low));
}).slice(0,10);
if (!hits.length) {box.style.display='none';box.innerHTML='';return;}
box.style.display = 'flex';
box.innerHTML = hits.map((s,i) => `<button class="chip br-pick-m" data-hi="${i}">⚡ 選取 ${escHtml(formatHorseName(s,{owned: false},APP).primary)} (${s.birthYear})</button>`).join('');
box.querySelectorAll('.br-pick-m').forEach((b) => b.addEventListener('click',() => {
const f = hits[Number(b.dataset.hi)];if (!f) return;
if (targetSex === '牡') {APP.previewSire = f;ST.sireKey = '__PREVIEW__';ST.sireSearch = '';}
else {APP.previewDam = f;ST.damKey = '__PREVIEW__';ST.damSearch = '';}
box.style.display = 'none';renderBreedBody(pane);
toast(`⚡ 預演：${formatHorseName(f,{owned: false},APP).primary}`);
}));
}
function renderBreedBody(pane) {
syncYearToGame(false);
if (APP.pendingBreedMode) {ST.mode = APP.pendingBreedMode;APP.pendingBreedMode = '';}
if (APP.pendingBreedSire) {ST.sireKey = APP.pendingBreedSire;ST.mode = 'sire2dam';APP.pendingBreedSire = '';}
pane.querySelectorAll('[data-bm]').forEach((b) => b.classList.toggle('active',b.dataset.bm === ST.mode));
const gy = Number(APP.gameYear) || 1972;
const graph = buildGraphIndex(APP),banned = buildBannedDescendantSet(APP),localMarks = loadLocalMarks(),offIdx = getOffIdx();
const ranchLookup = buildRanchStatusLookup();
const siresPack = getSires(),stratProf = loadStrategyProfile(APP);
const sBar = pane.querySelector('#brStratBar');if (sBar) {sBar.innerHTML = renderStrategyBarHtml();bindStrategyBar(sBar,() => renderBreedBody(pane));}
if (ST.mode === 'matrix') {renderMatrixAiPanel(pane,ST,{graph,banned,offIdx,siresPack,onRerender:() => renderBreedBody(pane)});return;}
if (ST.mode === 'army') {
renderArmyModePanel(pane,ST,{graph,banned,ranchStatusMap: ranchLookup.exact,getRanchStatus: ranchLookup.getStatus,offIdx,siresPack,onRerender: () => renderBreedBody(pane)});
return;
}
const isSire2Dam = ST.mode === 'sire2dam';
const {aceOwnSires,ownedSires,youngOwnSires,futureSires} = siresPack;
const allSires = [...aceOwnSires,...ownedSires,...youngOwnSires,...futureSires];
const ownDams = (APP.ranch || []).filter((h) => h.sex === '牝' && ['在籍中','現役中','幼駒','待買清單'].includes(h.ranchStatus));
let anchor = null;
if (isSire2Dam) {
anchor = (APP.previewSire && ST.sireKey === '__PREVIEW__') ? APP.previewSire : (allSires.find((s) => `${s.nameJp}_${s.birthYear}` === ST.sireKey) || APP.previewSire || allSires[0] || null);
if (anchor && !ST.sireKey) ST.sireKey = anchor === APP.previewSire ? '__PREVIEW__' : `${anchor.nameJp}_${anchor.birthYear}`;
} else {
anchor = (APP.previewDam && ST.damKey === '__PREVIEW__') ? APP.previewDam : (ownDams.find((d) => `${d.nameJp}_${d.birthYear}` === ST.damKey) || APP.previewDam || ownDams[0] || null);
if (anchor && !ST.damKey) ST.damKey = anchor === APP.previewDam ? '__PREVIEW__' : `${anchor.nameJp}_${anchor.birthYear}`;
}
const prevObj = isSire2Dam ? APP.previewSire : APP.previewDam;
const prevBox = pane.querySelector('#brPreviewBanner');
if (prevObj) {
const pDisp = formatHorseName(prevObj,{owned: false},APP);
prevBox.innerHTML = `<div class="card warn-banner" style="padding:6px 9px;display:flex;justify-content:space-between;align-items:center;gap:8px"><div>⚡ <strong>預演中：</strong>${escHtml(pDisp.primary)}${pDisp.secondary ? ` (${escHtml(pDisp.secondary)})` : ''} (${prevObj.birthYear || '?'})</div><button class="btn sm danger" id="brClearPreview">✕ 清除預演</button></div>`;
prevBox.querySelector('#brClearPreview').addEventListener('click',() => {
if (isSire2Dam) {APP.previewSire = null;const f0 = aceOwnSires[0] || ownedSires[0] || allSires[0];ST.sireKey = f0 ? `${f0.nameJp}_${f0.birthYear}` : '';}
else {APP.previewDam = null;const d0 = ownDams[0];ST.damKey = d0 ? `${d0.nameJp}_${d0.birthYear}` : '';}
renderBreedBody(pane);
});
} else prevBox.innerHTML = '';
const fmtOpt = (s,owned) => {const fn = formatHorseName(s,{owned},APP);return `${isAceHorse(s) ? '👑 ' : ''}${fn.primary}${fn.secondary ? ' / ' + fn.secondary : ''}`;};
const curKey = isSire2Dam ? ST.sireKey : ST.damKey;
const optGrp = (lbl,arr,fn) => arr.length ? `<optgroup label="${lbl}">${arr.map((s) => {const k = `${s.nameJp}_${s.birthYear}`;return `<option value="${escHtml(k)}" ${curKey === k ? 'selected' : ''}>${fn(s)}</option>`;}).join('')}</optgroup>` : '';
const ps5Cnt = countActivePs5Filters(ST.ps5,true);
pane.querySelector('#brModeHeader').innerHTML = `<div class="grid-3">
<div class="field"><label>${isSire2Dam ? '種牡馬' : '母馬'}</label>
<select id="brAnchorSel">${isSire2Dam
? `${APP.previewSire ? `<optgroup label="⚡ 主庫預演"><option value="__PREVIEW__" ${curKey === '__PREVIEW__' ? 'selected' : ''}>⚡ ${escHtml(fmtOpt(APP.previewSire,false))} (${APP.previewSire.birthYear})</option></optgroup>` : ''}${optGrp(`👑 自家主力種馬／預備種馬 (${aceOwnSires.length})`,aceOwnSires,(s) => `${escHtml(fmtOpt(s,true))} (${s.birthYear}・${s.ranchStatus}/${s.region || 'JP'})`)}${optGrp(`🏠 牧場在籍種牡馬 (${ownedSires.length})`,ownedSires,(s) => `${escHtml(fmtOpt(s,true))} (${s.birthYear}・${s.region || 'JP'})`)}${optGrp(`🏇 自家現役／幼駒 (${youngOwnSires.length})`,youngOwnSires,(s) => `${escHtml(fmtOpt(s,true))} (${s.birthYear}・${s.ranchStatus}/${s.region || 'JP'})`)}${optGrp(`🌟 08表異質副系 (${futureSires.length})`,futureSires,(s) => `🌟 ${escHtml(fmtOpt(s,false))} (${s.birthYear}・${s._tag || ''})`)}`
: `${APP.previewDam ? `<optgroup label="⚡ 主庫預演母馬"><option value="__PREVIEW__" ${curKey === '__PREVIEW__' ? 'selected' : ''}>⚡ ${escHtml(fmtOpt(APP.previewDam,false))} (${APP.previewDam.birthYear})</option></optgroup>` : ''}${optGrp(`🏠 自家／待買母馬 (${ownDams.length})`,ownDams,(d) => `${escHtml(fmtOpt(d,d.ranchStatus !== '待買清單'))} (${d.birthYear}・${d.ranchStatus}/${d.region || 'JP'})`)}`}</select></div>
<div class="field"><label>🔍 搜主庫${isSire2Dam ? '公馬' : '母馬'}預演</label><input type="search" id="brAnchorSearch" value="${escHtml(isSire2Dam ? ST.sireSearch : ST.damSearch)}" placeholder="${isSire2Dam ? '如 Mr. Prospector / Halo' : '如 My Charmer / トウメイ'}"></div>
<div class="field"><label>候選池</label><div class="ctl-row" style="margin:0"><select id="brPool" style="flex:1"><option value="ranch_active" ${ST.pool === 'ranch_active' ? 'selected' : ''}>🏠 牧場在籍/現役</option><option value="ranch_wish" ${ST.pool === 'ranch_wish' ? 'selected' : ''}>🛒 待買清單</option><option value="master" ${ST.pool === 'master' ? 'selected' : ''}>🌍 全量史實庫</option></select><button type="button" class="btn sm primary" id="brToggleAdv">🎛️ PS5絞り込み${ps5Cnt ? ` (${ps5Cnt})` : ''} ${ST.advOpen ? '▲' : '▼'}</button>${APP.comparePool.length ? `<button type="button" class="btn sm gold" id="brOpenPk">⚖️PK(${APP.comparePool.length})</button>` : ''}</div></div></div>`;
pane.querySelector('#brAnchorSel')?.addEventListener('change',(e) => {if (isSire2Dam) ST.sireKey = e.target.value;else ST.damKey = e.target.value;ST.displayLimit=80;renderBreedBody(pane);});
pane.querySelector('#brPool')?.addEventListener('change',(e) => {ST.pool = e.target.value;ST.displayLimit=80;renderBreedBody(pane);});
pane.querySelector('#brToggleAdv')?.addEventListener('click',() => {ST.advOpen = !ST.advOpen;renderBreedBody(pane);});
pane.querySelector('#brOpenPk')?.addEventListener('click',() => openCompareModal());
let comp = false,tmr = null;
const sInp = pane.querySelector('#brAnchorSearch');
sInp?.addEventListener('compositionstart',() => {comp = true;});
sInp?.addEventListener('compositionend',() => {comp = false;if (isSire2Dam) ST.sireSearch = sInp.value;else ST.damSearch = sInp.value;renderSearchHits(pane,isSire2Dam ? '牡' : '牝',sInp.value);});
sInp?.addEventListener('input',() => {if (comp) return;clearTimeout(tmr);tmr = setTimeout(() => {if (isSire2Dam) ST.sireSearch = sInp.value;else ST.damSearch = sInp.value;renderSearchHits(pane,isSire2Dam ? '牡' : '牝',sInp.value);},180);});
const mCtrl = pane.querySelector('#brMasterCtrls');
if (ST.pool === 'master') {
const isAllY = ST.yearMin <= 1940 && ST.yearMax >= 2030 && ST.exactYear === 'ALL' && ST.ps5.ageChips.size === 0;
mCtrl.innerHTML = `<div class="chip-bar" style="margin-top:6px"><span class="filter-lbl">🎂年齡(${gy}):</span>${[['-1',`✏️-1歲(${gy + 1}可Edit)`],['0',`🎯0歲(${gy})`],['-2',`-2歲(${gy + 2}+)`],['1','1歲'],['2+','2歲+']].map(([k,l]) => `<button class="chip sm ${ST.ps5.ageChips.has(k) ? 'active' : ''}" data-bage="${k}">${l}</button>`).join('')}<button class="chip sm ${isAllY ? 'active' : ''}" data-bage="ALL_YRS">全年代</button><select id="brRegF" class="w-auto">${[['ALL','全區'],['JP','JP'],['US','US'],['EU','EU']].map(([k,l]) => `<option value="${k}" ${ST.regionFilter === k ? 'selected' : ''}>${l}</option>`).join('')}</select><input type="number" id="brYMin" value="${ST.yearMin}" style="width:68px">~<input type="number" id="brYMax" value="${ST.yearMax}" style="width:68px"><select id="brExactYear" class="w-auto"><option value="ALL" ${ST.exactYear === 'ALL' ? 'selected' : ''}>單年</option>${Array.from({length: 76},(_,k) => 2030 - k).map((y) => `<option value="${y}" ${String(ST.exactYear) === String(y) ? 'selected' : ''}>${y}年</option>`).join('')}</select><label class="chk-lbl"><input type="checkbox" id="brHideOwn" ${ST.hideOwnedOrWish ? 'checked' : ''} class="w-auto">隱藏已在籍/待買</label></div>`;
mCtrl.querySelectorAll('[data-bage]').forEach((b) => b.addEventListener('click',() => {
const k = b.dataset.bage;ST.exactYear = 'ALL';ST.displayLimit = 80;
if (k === 'ALL_YRS') {ST.ps5.ageChips.clear();ST.yearMin = 1940;ST.yearMax = 2035;}
else if (ST.ps5.ageChips.has(k)) ST.ps5.ageChips.delete(k);
else {ST.ps5.ageChips.add(k);ST.yearMin = 1940;ST.yearMax = 2035;}
renderBreedBody(pane);
}));
mCtrl.querySelector('#brRegF')?.addEventListener('change',(e) => {ST.regionFilter = e.target.value;renderBreedBody(pane);});
mCtrl.querySelector('#brYMin')?.addEventListener('change',(e) => {ST.yearMin = Number(e.target.value) || 1950;ST.exactYear = 'ALL';ST.ps5.ageChips.clear();renderBreedBody(pane);});
mCtrl.querySelector('#brYMax')?.addEventListener('change',(e) => {ST.yearMax = Number(e.target.value) || 2030;ST.exactYear = 'ALL';ST.ps5.ageChips.clear();renderBreedBody(pane);});
mCtrl.querySelector('#brExactYear')?.addEventListener('change',(e) => {ST.exactYear = e.target.value;ST.ps5.ageChips.clear();renderBreedBody(pane);});
mCtrl.querySelector('#brHideOwn')?.addEventListener('change',(e) => {ST.hideOwnedOrWish = e.target.checked;renderBreedBody(pane);});
} else mCtrl.innerHTML = '';
const isOwnedMatch = ST.pool==='ranch_active'&&anchor&&anchor.ranchStatus==='在籍中';
const poolSex = isSire2Dam ? '牝' : '牡';
const fCtrl = pane.querySelector('#brFilterCtrls');
fCtrl.innerHTML = `<div class="ctl-row" style="margin:5px 0 0"><input type="search" id="brCandSearch" value="${escHtml(ST.candSearch)}" placeholder="🔍搜候選馬" style="width:132px;padding:2px 5px"><select id="brSysF" class="w-auto"><option value="ALL" ${ST.sysFilter === 'ALL' ? 'selected' : ''}>系統不限</option><option value="NO_ST" ${ST.sysFilter === 'NO_ST' ? 'selected' : ''}>🧬排除ST黑名單</option><option value="PURE_SP" ${ST.sysFilter === 'PURE_SP' ? 'selected' : ''}>⚡僅純SP${isSire2Dam ? '母系' : '父系'}</option></select><select id="brInbF" class="w-auto"><option value="ALL" ${ST.inbredFilter === 'ALL' ? 'selected' : ''}>近親不限</option><option value="PRESET" ${ST.inbredFilter === 'PRESET' ? 'selected' : ''}>依劇本近親</option><option value="ZERO_ONLY" ${ST.inbredFilter === 'ZERO_ONLY' ? 'selected' : ''}>嚴格0%異系</option></select>${ST.pool !== 'master' ? `<select id="brOwnYearF" class="w-auto"><option value="ALL">全生年</option>${[...new Set((APP.ranch || []).filter((h) => h.sex === poolSex && (ST.pool === 'ranch_wish' ? ['待買清單','🌟未來副系種馬'].includes(h.ranchStatus) : ['在籍中','現役中','幼駒'].includes(h.ranchStatus))).map((h) => Number(h.birthYear || 0)).filter((y) => y > 1800))].sort((a,b) => b - a).map((y) => `<option value="${y}" ${String(ST.ownYearFilter) === String(y) ? 'selected' : ''}>${y}年</option>`).join('')}</select><label class="chk-lbl" style="color:var(--gold)"><input type="checkbox" id="brOnlyAce" ${ST.onlyAceDam ? 'checked' : ''} class="w-auto">👑僅看主力</label><label class="chk-lbl" style="color:var(--green)"><input type="checkbox" id="brOnlyHome" ${ST.onlyHomebred ? 'checked' : ''} class="w-auto">🏠只看自家馬</label>` : ''}${isOwnedMatch ? `<label class="chk-lbl" style="color:${ST.simCrossRegion ? 'var(--gold)' : 'var(--accent)'}"><input type="checkbox" id="brCrossReg" ${ST.simCrossRegion ? 'checked' : ''} class="w-auto">${ST.simCrossRegion ? '🔓跨區模擬中' : '🔒僅同區(' + (anchor.region || 'JP') + ')'}</label>` : ''}${isSire2Dam && ST.pool === 'ranch_active' ? `<label class="chk-lbl" style="color:var(--green)"><input type="checkbox" id="brHideAss" ${ST.hideAssigned ? 'checked' : ''} class="w-auto">✅隱藏今年已配</label>` : ''}<span class="badge b-sp" >口徑:${stratProf.facilityMode === 'NORM_3' ? '齊平+3' : stratProf.facilityMode === 'NORM_6' ? '齊平+6' : '現況'}</span><label class="chk-lbl"><input type="checkbox" id="brSim3C" ${ST.sim3C ? 'checked' : ''} class="w-auto">父3冠</label><label class="chk-lbl"><input type="checkbox" id="brEstKj" ${ST.estKijun ? 'checked' : ''} class="w-auto">基準+2</label><button type="button" class="btn sm" id="brResetPs5">↺ 重設</button></div>`;
const bindC = (id,ev,fn) => fCtrl.querySelector(id)?.addEventListener(ev,(e) => {fn(e);ST.displayLimit=80;renderBreedBody(pane);});
bindC('#brSysF','change',(e) => {ST.sysFilter = e.target.value;});
bindC('#brInbF','change',(e) => {ST.inbredFilter = e.target.value;});
bindC('#brOwnYearF','change',(e) => {ST.ownYearFilter = e.target.value;});
bindC('#brOnlyAce','change',(e) => {ST.onlyAceDam = e.target.checked;});
bindC('#brOnlyHome','change',(e) => {ST.onlyHomebred = e.target.checked;});
bindC('#brCrossReg','change',(e) => {ST.simCrossRegion = e.target.checked;});
bindC('#brHideAss','change',(e) => {ST.hideAssigned = e.target.checked;});
bindC('#brSim3C','change',(e) => {ST.sim3C = e.target.checked;});
bindC('#brEstKj','change',(e) => {ST.estKijun = e.target.checked;});
let cComp = false,cTmr = null;const cqEl = fCtrl.querySelector('#brCandSearch');
if (ST.focusCandQ && cqEl) {ST.focusCandQ = false;cqEl.focus();cqEl.setSelectionRange(cqEl.value.length,cqEl.value.length);}
cqEl?.addEventListener('compositionstart',() => {cComp = true;});
cqEl?.addEventListener('compositionend',() => {cComp = false;ST.candSearch = cqEl.value;ST.focusCandQ = true;ST.displayLimit=80;renderBreedBody(pane);});
cqEl?.addEventListener('input',() => {if (cComp) return;clearTimeout(cTmr);cTmr = setTimeout(() => {ST.candSearch = cqEl.value;ST.focusCandQ = true;ST.displayLimit=80;renderBreedBody(pane);},180);});
fCtrl.querySelector('#brResetPs5')?.addEventListener('click',() => {resetPs5Filter(ST.ps5);ST.ps5.simEstSires = [];ST.sysFilter = 'NO_ST';ST.inbredFilter = 'ALL';ST.candSearch = '';syncYearToGame(true);renderBreedBody(pane);});
const sortBox = pane.querySelector('#brSortBar');
sortBox.innerHTML = renderSort3BarHtml('breed',ST.sortLevels,true);
bindSort3Bar(sortBox,'breed',ST.sortLevels,() => {ST.displayLimit=80;renderBreedBody(pane);});
const advBox = pane.querySelector('#brAdvDrawer');
advBox.style.display = ST.advOpen ? 'block' : 'none';
if (ST.advOpen) {
advBox.innerHTML = renderPs5PanelHtml(ST.ps5,{isBreed: true,hideSex: true});
bindPs5Panel(advBox,ST.ps5,() => {
if (ST.pool === 'master' && ST.ps5.sources.has('BROOD') && ST.yearMin >= gy && ST.exactYear === 'ALL') ST.yearMin = Math.max(1955,gy - 10);
ST.displayLimit=80;renderBreedBody(pane);
});
}
const assignMap = getAssignMap(gy),assignEntries = Object.entries(assignMap),assignBox = pane.querySelector('#brAssignBar');
if (isSire2Dam && assignEntries.length > 0) {
const bySire = new Map();
assignEntries.forEach(([,v]) => bySire.set(v.sireName,(bySire.get(v.sireName) || 0) + 1));
assignBox.innerHTML = `<div class="assign-banner"><div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><div><strong>✅ ${gy} 年配種指派板(${assignEntries.length}對)：</strong>${[...bySire.entries()].map(([sn,cnt]) => `<span class="badge b-ok" style="margin:1px">${escHtml(sn)} ×${cnt}</span>`).join('')}</div><button type="button" class="btn sm danger" id="brClearAssign">🧹 清空今年指派</button></div></div>`;
assignBox.querySelector('#brClearAssign')?.addEventListener('click',async () => {if (confirm(`清空 ${gy} 年 ${assignEntries.length} 筆指派？`)) {await saveBreedAssignYear({},gy);renderBreedBody(pane);}});
} else assignBox.innerHTML = '';
const filterCtx = {graph,offspringIdx: offIdx,localMarks,gameYear: gy,editWindow: APP.editWindow,appCtx: APP};
const cands = getCandidatePool(poolSex,banned,ranchLookup,filterCtx);
const hasSimEst = ST.ps5.simEstSires.length > 0;
const calcOpts = {graph,preset: APP.preset,facilityMode: stratProf.facilityMode,strategyProfile: stratProf,simTripleCrown: ST.sim3C,estKijun: ST.estKijun,simEstablishedSires: ST.ps5.simEstSires};
let rows = anchor ? cands.map((cand) => {
const damKey = `${normKey(cand.nameJp)}_${Number(cand.birthYear) || 0}`;
if (isSire2Dam && ST.pool === 'ranch_active' && ST.hideAssigned && assignMap[damKey]) return null;
const sObj = isSire2Dam ? anchor : cand,dObj = isSire2Dam ? cand : anchor;
const simPack = hasSimEst ? calcBreedingWithSimDelta(sObj,dObj,calcOpts,APP) : null;
const res = simPack ? simPack.sim : calcBreedingV51(sObj,dObj,calcOpts,APP);
const effC = mergeHorseWithMaster(cand,ST.pool === 'master' ? null : graph.lookupMasterExact(cand));
return {
cand,effC,sObj,dObj,res,simPack,damKey,
pw: classifyPurchaseWindow(effC,gy,APP.editWindow),
rare: calcHorseRareMetrics(effC,graph,ST.ps5.popRegion),
rigidScore: calcRigidGeneScore(effC,graph,APP)
};
}).filter(Boolean) : [];
rows = rows.filter(({res}) => {
if (isOwnedMatch && !ST.simCrossRegion && res.regionMismatch) return false;
if (ST.sysFilter === 'NO_ST' && (isSire2Dam ? res.hasBlockedST : res.sireHasBlockedST)) return false;
if (ST.sysFilter === 'PURE_SP' && (isSire2Dam ? res.damSysType : res.sireSysType) !== 'SP') return false;
if (ST.inbredFilter === 'ZERO_ONLY' && res.inbredPct > 0) return false;
if (ST.inbredFilter === 'PRESET' && res.inbredPct > 0 && !res.isMiracleBlood) return false;
return matchBreedResPs5Filter(res,ST.ps5);
});
const multiCmp = createMultiComparator(ST.sortLevels,(it,k) => {
if (k === 'kodashi' && !isSire2Dam) return Number(it.effC.subOutput || 0);
return extractSortFieldValue(it.effC,k,{gameYear: gy,localMarks,graph,res: it.res,rare: it.rare,rigidScore: it.rigidScore,pw: it.pw,ctx: APP});
});
rows.sort((a,b) => {
if (a.res.forbidden !== b.res.forbidden) return a.res.forbidden ? 1 : -1;
if (ST.sortBy === 'year_desc') return ((Number(b.cand.birthYear) || 0) - (Number(a.cand.birthYear) || 0)) || compareGojuon(a.cand.nameJp,b.cand.nameJp);
if (ST.sortBy === 'year_asc') return ((Number(a.cand.birthYear) || 0) - (Number(b.cand.birthYear) || 0)) || compareGojuon(a.cand.nameJp,b.cand.nameJp);
return multiCmp(a,b);
});
const shown = rows.slice(0,ST.displayLimit);
const ancDisp = anchor ? formatHorseName(anchor,{owned: anchor.ranchStatus === '在籍中'},APP).primary : '-';
pane.querySelector('#brSummaryLine').innerHTML = anchor
? `${isSire2Dam ? '父馬' : '母馬'}：<strong>${escHtml(ancDisp)}</strong> (${anchor.birthYear}・${anchor.region || 'JP'}) ${renderAceAndGenBadgesHtml(anchor,APP)} ${isSire2Dam ? renderTraitTransitionHtml(anchor,APP,{force: true}) : ''}｜命中 <strong>${rows.length}</strong> 匹（顯示 ${shown.length}）${hasSimEst ? `｜🔮模擬確立:${escHtml(ST.ps5.simEstSires.join('、'))}` : ''}${ST.pool === 'master' && banned.count ? `｜⛔屏蔽封殺 ${banned.count} 匹` : ''}`
: '請先種牡馬或母馬。';
const listBox = pane.querySelector('#brResultList'),isOwnedPool = ST.pool === 'ranch_active';
listBox.innerHTML = `<div class="horse-card-list">${shown.map(({cand,effC,sObj,dObj,res,simPack,pw,rare,damKey},idx) => {
const key = `${cand.nameJp}_${cand.birthYear}_${idx}`,exp = ST.expandedKey === key;
const regTag = isOwnedPool ? (cand.region || 'JP') : pw.src.region;
const existSt = ST.pool === 'master' ? ranchLookup.getStatus(cand) : '';
const willMaxBuy = Boolean(APP.editFlowMode) && !pw.src.isBroodmareOnly && pw.canEdit;
const assigned = isSire2Dam && assignMap[damKey],inPk = isHorseInCompare(cand);
const hasDelta = simPack && simPack.deltaExplosion > 0;
const cSysName = isSire2Dam ? res.damSysName : res.sireSysName;
const cSysType = isSire2Dam ? res.damSysType : res.sireSysType;
const cKod = isSire2Dam ? res.effKodashi : Number(effC.subOutput || 0);
return `<div class="horse-card ${isAceHorse(cand) ? 'ace-card' : ''} ${assigned ? 'assign-locked-dim' : ''}"><div class="hc-top"><div style="min-width:0;flex:1"><strong style="color:var(--accent);font-size:14px">${formatHorseNameHtml(cand,{owned: isOwnedPool,withTts: true},APP)}</strong> <span class="badge ${pw.canEdit ? 'b-ok' : 'b-muted'}">${cand.birthYear || '?'}・${escHtml(formatAgeBadgeText(cand.birthYear,gy,APP.editWindow,effC))}</span>${isOwnedPool && cand.ranchStatus && cand.ranchStatus !== '在籍中' ? ` <span class="badge b-purple">${escHtml(cand.ranchStatus)}</span>` : ''}${existSt ? ` <span class="badge ${existSt === '待買清單' ? 'b-warn' : 'b-ok'}">${existSt === '待買清單' ? '🛒已待買' : '🏠已在籍'}</span>` : ''}${assigned ? ` <span class="badge b-ok">🔒已配:${escHtml(assigned.sireName)}</span>` : ''} ${renderAceAndGenBadgesHtml(cand,APP)} ${renderUmaBadgeHtml(cand)}<div class="parent-sub">父:${escHtml(formatParentName(cand,true,{},APP).primary)} × 母:${escHtml(formatParentName(cand,false,{},APP).primary)}</div></div><div class="hc-score" style="flex-direction:column;align-items:end">${res.forbidden ? '<span class="badge b-danger">⛔種付不可</span>' : `<div style="font-size:20px;font-weight:900;color:${res.explosion >= 22 ? 'var(--gold)' : res.explosion >= 15 ? 'var(--green)' : 'var(--accent)'}">${res.explosion}</div><div class="muted" style="font-size:10.5px">綜:${res.compositeScore}</div>`}</div></div>${hasDelta ? `<div class="sim-delta-line">🔮 <strong>模擬確立差值：</strong>現 <b>${simPack.baseExplosion}</b> ➜ 確立後 <b>${simPack.simExplosion}</b>（+${simPack.deltaExplosion}）${simPack.deltaItems.length ? `｜${escHtml(simPack.deltaItems.join(' '))}` : ''}</div>` : ''}<div class="hc-meta">${renderMarkBarHtml(cand,localMarks,idx)}${isOwnedPool ? renderRoleSelectHtml(cand,idx) : ''}<span class="badge b-sp">${regTag}</span>${res.regionMismatch ? '<span class="badge b-warn">🌐異區須移籍</span>' : ''}<span class="badge ${cSysType === 'ST' ? 'b-st' : 'b-sp'}">${escHtml(cSysName)}(${cSysType})</span>${res.nicksBonus > 0 ? `<span class="badge b-ace">🔗${escHtml(res.nicksLabel)}+${res.nicksBonus}</span>` : ''}${res.isMiracleBlood ? `<span class="badge b-warn">✨奇跡${escHtml(res.miraclePatterns.join('/'))}</span>` : ''}${rare.label ? `<span class="badge b-rare-sys">${escHtml(rare.label)}</span>` : ''}${renderOffspringTraitBadgeHtml(sObj,dObj,APP)}<span class="badge b-ok">仔:${cKod}</span><span class="muted" style="font-size:11px">近親:${res.inbredPct}%/危${res.inbredDanger}</span>${renderCoatBadgesHtml(effC.coat,true,APP,effC)}${ST.pool === 'master' ? `<span class="badge ${pw.src.isBroodmareOnly ? 'b-warn' : pw.src.isSuperHorse ? 'b-ace' : 'b-purple'}">${escHtml(pw.sourceLabel)}</span>` : ''}${(res.pedHints || []).map((ht) => `<span class="badge b-muted">ℹ️ ${escHtml(ht)}</span>`).join('')}</div>${renderHorseCapabilityBlockHtml(effC,{strippedShippuHit: res.strippedShippuHit,isQualityTriple: res.isQualityTriple})}<div style="font-size:11.5px;color:#cbd5e1">${res.breakdown.join(' ・ ') || '基礎配對'}${res.strippedShippuHit ? ' ' + renderStrippedShippuHtml(res.strippedShippuHit) : ''}</div>${res.adviceBadges.length ? `<div class="hc-meta">${res.adviceBadges.map((a) => `<span class="badge b-ok">${escHtml(a)}</span>`).join('')}</div>` : ''}${res.warnings.map((w) => `<div style="color:var(--red);font-size:11px">${escHtml(w)}</div>`).join('')}${res.coatEval.notes.map((n) => `<div style="color:var(--gold);font-size:11px">${escHtml(n)}</div>`).join('')}<div class="hc-actions"><button class="btn sm br-exp" data-k="${escHtml(key)}">${exp ? '▲ 收合' : '🧬 血統'}</button>${isSire2Dam && isOwnedPool && !res.forbidden ? `<button class="btn sm ${assigned ? 'warn' : 'success'} br-assign" data-ri="${idx}">${assigned ? '↩️ 取消配對' : '✅ 鎖定今年配這對'}</button>` : ''}${ST.pool === 'master' ? `<button class="btn sm success br-add-wish" data-ri="${idx}">＋ 待買</button><button class="btn sm gold br-buy-direct" data-ri="${idx}">✅ 買入${willMaxBuy ? '(79/S+)' : '(原)'}</button>` : ''}<button class="btn sm ${inPk ? 'gold' : ''} br-pk" data-ri="${idx}">${inPk ? '⚖️已選PK' : '⚖️PK'}</button></div>${exp ? renderPedigreeTreeHtml(cand,APP,{showGen4: Boolean(ST.gen4Map[key]),treeId: key}) : ''}</div>`;
}).join('') || '<div class="card muted">查無符合條件對象（可放寬篩選或清空搜尋）。</div>'}</div>${rows.length > shown.length ? `<div style="text-align:center;margin:8px 0"><button class="btn primary" id="brLoadMore">⬇️ 載入更多 (+80｜尚有 ${rows.length - shown.length} 匹)</button></div>` : ''}`;
listBox.querySelector('#brLoadMore')?.addEventListener('click',() => {ST.displayLimit += 80;renderBreedBody(pane);});
listBox.querySelectorAll('.br-exp').forEach((el) => el.addEventListener('click',(e) => {if (e.target?.closest?.('.tts-btn,.tts-karaoke')) return;ST.expandedKey = ST.expandedKey === el.dataset.k ? '' : el.dataset.k;renderBreedBody(pane);}));
listBox.querySelectorAll('.ped-toggle-g4').forEach((b) => b.addEventListener('click',() => {ST.gen4Map[b.dataset.tid] = !ST.gen4Map[b.dataset.tid];renderBreedBody(pane);}));
listBox.querySelectorAll('.mark-btn').forEach((b) => b.addEventListener('click',async () => {const it = shown[Number(b.dataset.mki)];if (!it) return;await applyHorseMarkChange(it.cand,b.dataset.mk,ST.pool !== 'master');renderBreedBody(pane);}));
listBox.querySelectorAll('.br-pk').forEach((b) => b.addEventListener('click',() => {const it = shown[Number(b.dataset.ri)];if (!it) return;toggleCompareHorse(it.cand,{res: it.res});renderBreedBody(pane);}));
listBox.querySelectorAll('.role-tag-sel').forEach((sel) => sel.addEventListener('change',async () => {const it = shown[Number(sel.dataset.rkey)];if (it) {await applyHorseRoleChange(it.cand,sel.value);renderBreedBody(pane);}}));
listBox.querySelectorAll('.br-assign').forEach((b) => b.addEventListener('click',async () => {
const it = shown[Number(b.dataset.ri)];if (!it || !anchor) return;
const am = getAssignMap(gy);
if (am[it.damKey]) delete am[it.damKey];else am[it.damKey] = {sireName: ancDisp,damName: it.cand.nameJp,exp: it.res.explosion};
await saveBreedAssignYear(am,gy);renderBreedBody(pane);
}));
const saveFromMaster = async (idx,isDirectBuy) => {
const it = shown[idx];if (!it) return;
const h = it.cand,src = it.pw.src;
const applyMax = isDirectBuy && Boolean(APP.editFlowMode) && !src.isBroodmareOnly && it.pw.canEdit;
const estDist = (!Number(h.minDist)||!Number(h.maxDist))?estimateDistRangeFromStamina(h.stamina):null;
const payload = Object.assign({
nameJp: h.nameJp,birthYear: Number(h.birthYear) || gy,sex: h.sex || poolSex,
sireRaw: h.sireRaw || '',damRaw: h.damRaw || '',subOutput: Number(h.subOutput) || 0,
shun: Number(h.shun) || 0,ji: Number(h.ji) || 0,sho: Number(h.sho) || 0,
factorsRaw: Array.isArray(h.factors) ? h.factors.join(' ') : '',
ranchStatus: isDirectBuy ? resolveBoughtRanchStatus(h,gy,src) : '待買清單',
editLocation: !APP.editFlowMode ? '史實無改' : (src.isBroodmareOnly ? '繁殖牝馬Edit' : '競走馬Edit'),
region: src.region || inferRegionFromCountry(h.birthCountry || h.country),
turf: h.turf || '',dirt: h.dirt || '',
minDist: Number(h.minDist)||(estDist?estDist.minDist:0),maxDist: Number(h.maxDist)||(estDist?estDist.maxDist:0),
growth: h.growth || '',temper: normalizeTemper(h.temper || ''),runningStyle: normalizeRunningStyle(h.runningStyle || ''),
uniqueTrait: h.uniqueTrait || '',coat: normalizeCoatName(h.coat,h),
note: setMarkTagInNote(isDirectBuy ? 'V5.5選配直接買入' : 'V5.5選配加入待買',getHorseMark(h,localMarks))
},buildMasterHexPayload(h,applyMax));
stageRanchUpsert(payload,null,isDirectBuy ? 'buy' : 'wish',APP);
toast(`${isDirectBuy ? '✅ 已暫存買入' : '🛒 已暫存待買'}：${h.nameJp}`,2000);
};
listBox.querySelectorAll('.br-add-wish').forEach((b) => b.addEventListener('click',() => saveFromMaster(Number(b.dataset.ri),false)));
listBox.querySelectorAll('.br-buy-direct').forEach((b) => b.addEventListener('click',() => saveFromMaster(Number(b.dataset.ri),true)));
}
export function renderRanch() {
const pane = document.getElementById('pane-ranch');
if (!pane) return;
if (!_shellMounted) mountRanchShell(pane);
renderBreedBody(pane);
}
APP.onChange((reason) => {
if (['all','bootstrap','master','ranch','systems','time','preset','lang','editMode','tab:ranch'].includes(reason)) {
if (APP.activeTab === 'ranch') renderRanch();
}
});
