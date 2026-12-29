// WP10 2026 V5.6-P1B — ui_my_ranch.js
import {APP,gasCall,toast,switchTab} from './api.js';
import {mergeHorseWithMaster} from './engine_params.js';
import {
escHtml,normKey,ALL_10_COATS,getRareCoatCatalog,parseCoatInfo,renderCoatBadgesHtml,
compareGojuon,formatHorseNameHtml,formatHorseName,renderUmaBadgeHtml,
renderAceAndGenBadgesHtml,isAceHorse,toggleAceTagInNote,renderPedigreeTreeHtml,
calcBroodmareCapacityForecast,buildGraphIndex,invalidateGraph,renderTraitTransitionHtml
} from './engine_graph.js';
import {formatParentName} from './engine_pedigree.js';
import {calcBreedingV51} from './engine_breeding.js';
import {calcHorseScheduleStats,calcHallOfFameProgress} from './engine_schedule.js';
import {
loadSavedSortSpec,createMultiComparator,extractSortFieldValue,loadLocalMarks,
calcRelativeAge,formatAgeBadgeText,calcBroodmareRetireCountdown,calcHorseRareMetrics,
buildMasterOffspringIndex,findFutureHistoricalOffspring,classifyPurchaseWindow,getHorseMark
} from './engine_filter_sort.js';
import {renderHorseCapabilityBlockHtml} from './ui_specs.js';
import {isOwnHomebredHorse} from './engine_strategy.js';
import {ROLE_LIST,ROLE_LABELS,loadStrategyProfile,renderStrategyBarHtml,bindStrategyBar,renderRoleSelectHtml,applyHorseRoleChange,applyBatchRoleChange,evaluateMyRanchFillyView,renderFoldedFilliesHtml} from './ui_strategy_bar.js';
import {renderSort3BarHtml,bindSort3Bar,renderMarkBarHtml,applyHorseMarkChange} from './ui_filter_panel.js';
import {renderWishSubTab,renderFoals09SubTab} from './ui_my_ranch_sub.js';
import {openRanchModal,openNamingModal,openFoalModal} from './ui_ranch_modal.js';
import {openBrickScheduleModal,openActiveHorseModal} from './ui_schedule_modal.js';
const MR = {
cat: 'stallions',region: 'ALL',birthYear: 'ALL',coat: 'ALL',markFilter: 'ALL',originFilter: 'ALL',
sexM: true,sexF: true,sort: 'multi',
sortLevels: loadSavedSortSpec('myranch',[{key: 'mark',dir: 'desc'},{key: 'age',dir: 'asc'},{key: 'gojuon',dir: 'asc'}]),
q: '',expKey: '',gen4Map: {},revMatchKey: '',
batchKeys: new Set(),batchTargetReg: 'US',batchTargetMark: '★',batchTargetRole: '王牌',wishPs5Copy: false
};
let _shellMounted = false,_offIdxCache = null,_offIdxRef = null;
const getOffIdx = () => (_offIdxCache && _offIdxRef === APP.master) ? _offIdxCache : (_offIdxRef = APP.master,_offIdxCache = buildMasterOffspringIndex(APP.master || []));
function regSelectHtml(nameJp,birthYear,curReg) {
const r = (curReg === 'US' || curReg === 'EU') ? curReg : 'JP';
return `<select class="reg-sel mr-reg-sel" data-nm="${escHtml(nameJp)}" data-yr="${birthYear}" title="切換區域（同步01與05）"><option value="JP" ${r === 'JP' ? 'selected' : ''}>JP</option><option value="US" ${r === 'US' ? 'selected' : ''}>US</option><option value="EU" ${r === 'EU' ? 'selected' : ''}>EU</option></select>`;
}
function mountMyRanchShell(pane) {
pane.innerHTML = `
<div id="mrCapBox"></div><div id="mrStratBar"></div>
<div class="chip-bar" id="mrCatTabs"></div>
<div class="card" style="padding:8px 10px">
<div class="ctl-row" style="margin:0">
<input type="search" id="mrSearchInput" name="wp10_ranch_q" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${escHtml(MR.q)}" placeholder="搜尋日/英文馬名、父/母、備註..." style="flex:1;min-width:140px">
<label class="chk-lbl" id="mrSexWrap"><input type="checkbox" id="mrSexM" checked class="w-auto">牡 <input type="checkbox" id="mrSexF" checked class="w-auto">牝</label>
<select id="mrRegFilter" class="w-auto"><option value="ALL">全區</option><option value="JP">JP</option><option value="US">US</option><option value="EU">EU</option></select>
<select id="mrYearFilter" class="w-auto"><option value="ALL">全生年</option></select>
<select id="mrMarkFilter" class="w-auto"><option value="ALL">全印記</option>${['★','◎','◯','▲','△'].map((m) => `<option value="${m}">印:${m}</option>`).join('')}</select>
<select id="mrCoatFilter" class="w-auto"></select>
<select id="mrOriginFilter" class="w-auto" title="篩選1代以後自家生產馬或史實馬"><option value="ALL">全來源</option><option value="HOMEBRED">🏠只看自家馬(1代+)</option><option value="HISTORICAL">📜僅史實馬</option></select>
<button class="btn sm primary" id="mrAddBtn">➕ 新增馬匹</button>
</div>
<div id="mrSortBar"></div>
</div>
<div id="mrBatchBar"></div>
<div id="mrListBox"></div>`;
let comp = false,tmr = null;
const inp = pane.querySelector('#mrSearchInput');
inp.addEventListener('compositionstart',() => {comp = true;});
inp.addEventListener('compositionend',() => {comp = false;MR.q = inp.value;renderMyRanchList();});
inp.addEventListener('input',() => {if (comp) return;clearTimeout(tmr);tmr = setTimeout(() => {MR.q = inp.value;renderMyRanchList();},180);});
pane.querySelector('#mrSexM').addEventListener('change',(e) => {MR.sexM = e.target.checked;renderMyRanchList();});
pane.querySelector('#mrSexF').addEventListener('change',(e) => {MR.sexF = e.target.checked;renderMyRanchList();});
pane.querySelector('#mrRegFilter').addEventListener('change',(e) => {MR.region = e.target.value;renderMyRanchList();});
pane.querySelector('#mrYearFilter').addEventListener('change',(e) => {MR.birthYear = e.target.value;renderMyRanchList();});
pane.querySelector('#mrMarkFilter').addEventListener('change',(e) => {MR.markFilter = e.target.value;renderMyRanchList();});
pane.querySelector('#mrCoatFilter').addEventListener('change',(e) => {MR.coat = e.target.value;renderMyRanchList();});
pane.querySelector('#mrOriginFilter').addEventListener('change',(e) => {MR.originFilter = e.target.value;renderMyRanchList();});
pane.querySelector('#mrAddBtn').addEventListener('click',() => {
if (MR.cat === 'active') openActiveHorseModal(null,-1);
else if (MR.cat === 'foals09') openFoalModal(null);
else openRanchModal(null,-1);
});
_shellMounted = true;
}
function matchSearch(h,q) {
if (!q) return true;
const low = q.toLowerCase(),fmt = formatHorseName(h,{},APP);
return [h.nameJp,h.foalName,fmt.meta.en,h.sireRaw,h.damRaw,h.note,h.femaleFamily].some((x) => String(x || '').toLowerCase().includes(low));
}
function renderMyRanchList() {
const pane = document.getElementById('pane-myranch');
if (!pane) return;
if (APP.pendingMyRanchCat) {
if (['stallions','mares','active','foals01','foals09','wish'].includes(APP.pendingMyRanchCat)) {MR.cat = APP.pendingMyRanchCat;MR.birthYear = 'ALL';MR.batchKeys.clear();}
APP.pendingMyRanchCat = '';
}
const gy = Number(APP.gameYear) || 1972;
const cap = calcBroodmareCapacityForecast(APP),rareCat = getRareCoatCatalog(APP);
const ranch = APP.ranch || [],localMarks = loadLocalMarks(),g = buildGraphIndex(APP),offIdx = getOffIdx();
const actives = (APP.activeHorses || []).map((h,i) => ({h,idx: i})).filter(({h}) => !String(h.role || '').includes('已退役'));
const stallions = ranch.map((h,i) => ({h,idx: i})).filter(({h}) => h.sex === '牡' && h.ranchStatus === '在籍中');
const mares = ranch.map((h,i) => ({h,idx: i})).filter(({h}) => h.sex === '牝' && h.ranchStatus === '在籍中');
const foals01 = ranch.map((h,i) => ({h,idx: i})).filter(({h}) => h.ranchStatus === '幼駒');
const foals09 = APP.foals || [];
const wishes = ranch.map((h,i) => ({h,idx: i})).filter(({h}) => ['待買清單','🌟未來副系種馬'].includes(h.ranchStatus));
const capBar = (reg) => {
const u = cap.used[reg],c = cap.caps[reg],own = cap.ownLine[reg],fc = cap.forecast[reg];
const pct = Math.min(100,Math.round((u / Math.max(1,c)) * 100));
return `<div class="prog-box"><div style="display:flex;justify-content:space-between;font-size:11.5px"><strong>${reg} 繁殖母馬</strong><span class="badge ${u >= c ? 'b-danger' : u >= c - 3 ? 'b-warn' : 'b-ok'}">${u} / ${c} 格</span></div><div class="prog-track"><div class="prog-fill ${u >= c ? 'warn' : ''}" style="width:${pct}%"></div></div><div class="muted" style="font-size:10.5px;margin-top:3px">自家直女:${own}｜3年空缺: ${cap.years[0]}+${fc[0]} / ${cap.years[1]}+${fc[1]} / ${cap.years[2]}+${fc[2]}</div></div>`;
};
const sBar = pane.querySelector('#mrStratBar');if (sBar) {sBar.innerHTML = renderStrategyBarHtml();bindStrategyBar(sBar,() => renderMyRanchList());}
pane.querySelector('#mrCapBox').innerHTML = `<div class="card" style="padding:9px 10px"><div class="card-hd" style="margin-bottom:6px"><div class="card-title">🏡 我的牧場總覽（繁殖合計 ${cap.totalUsed}/${cap.totalCap} 格・在籍種馬 ${stallions.length} 匹・待買 ${wishes.length} 匹）</div></div><div class="grid-3">${capBar('JP')}${capBar('US')}${capBar('EU')}</div></div>`;
pane.querySelector('#mrCatTabs').innerHTML = [
['stallions',`🐎 種牡馬 (${stallions.length})`],['mares',`🐴 繁殖母馬 (${mares.length})`],
['active',`🏇 現役馬 (${actives.length})`],['foals01',`🍼 01自家幼駒 (${foals01.length})`],
['foals09',`🔮 09幼駒觀察(S/L) (${foals09.length})`],['wish',`🛒 待買清單 (${wishes.length})`]
].map(([k,l]) => `<button class="chip ${MR.cat === k ? 'active' : ''}" data-cat="${k}">${l}</button>`).join('');
pane.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click',() => {MR.cat = b.dataset.cat;MR.birthYear = 'ALL';MR.batchKeys.clear();MR.wishPs5Copy = false;renderMyRanchList();}));
const showSexChk = !['stallions','mares'].includes(MR.cat);
const sexWrap = pane.querySelector('#mrSexWrap');
if (sexWrap) sexWrap.style.display = showSexChk ? 'inline-flex' : 'none';
pane.querySelector('#mrSexM').checked = MR.sexM;pane.querySelector('#mrSexF').checked = MR.sexF;
const curCatHorses = MR.cat === 'active' ? actives.map((x) => x.h) : MR.cat === 'foals01' ? foals01.map((x) => x.h) : MR.cat === 'foals09' ? foals09 : (MR.cat === 'stallions' ? stallions : MR.cat === 'mares' ? mares : wishes).map((x) => x.h);
const yrOpts = [...new Set(curCatHorses.map((x) => Number(x.birthYear || 0)).filter((y) => y > 1800))].sort((a,b) => b - a);
if (MR.birthYear !== 'ALL' && !yrOpts.includes(Number(MR.birthYear))) MR.birthYear = 'ALL';
const ySel = pane.querySelector('#mrYearFilter');
ySel.innerHTML = `<option value="ALL">全生年</option>${yrOpts.map((y) => `<option value="${y}">${y}年 (${gy - y}歲)</option>`).join('')}`;
ySel.value = String(MR.birthYear);
const cSel = pane.querySelector('#mrCoatFilter');
cSel.innerHTML = `<option value="ALL">全毛色</option><option value="ANY_RARE">✨4大稀有</option><option value="DARK_SHIPPU">🌪️真疾風黑毛組</option>${rareCat.map((c) => `<option value="${c.key}">${c.label}</option>`).join('')}<optgroup label="指定10色">${ALL_10_COATS.map((c) => `<option value="EXACT:${c}">${c}</option>`).join('')}</optgroup>`;
cSel.value = MR.coat;pane.querySelector('#mrRegFilter').value = MR.region;pane.querySelector('#mrMarkFilter').value = MR.markFilter;pane.querySelector('#mrOriginFilter').value = MR.originFilter;
const sortBox = pane.querySelector('#mrSortBar');
sortBox.innerHTML = renderSort3BarHtml('myranch',MR.sortLevels,false);
bindSort3Bar(sortBox,'myranch',MR.sortLevels,() => renderMyRanchList());
const batchBar = pane.querySelector('#mrBatchBar'),box = pane.querySelector('#mrListBox'),q = MR.q.trim();
const matchOrigin = (h,m01 = null) => {
if (MR.originFilter === 'ALL') return true;
const own = isOwnHomebredHorse(h,m01,APP,g.lookupMasterExact(m01 || h));
return MR.originFilter === 'HOMEBRED' ? own : !own;
};
const filterItem = (h,regField = 'region',m01 = null) => {
if (!matchOrigin(h,m01)) return false;
if (showSexChk) {if (!MR.sexM && h.sex === '牡') return false;if (!MR.sexF && h.sex === '牝') return false;}
if (MR.region !== 'ALL' && (h[regField] || 'JP') !== MR.region) return false;
if (MR.birthYear !== 'ALL' && Number(h.birthYear || 0) !== Number(MR.birthYear)) return false;
if (MR.markFilter !== 'ALL' && getHorseMark(h,localMarks) !== MR.markFilter) return false;
if (MR.coat !== 'ALL') {
const ci = parseCoatInfo(h.coat,APP,h);
if (MR.coat === 'ANY_RARE' && !ci.isRare) return false;
else if (MR.coat === 'DARK_SHIPPU' && !ci.isDarkShippu) return false;
else if (MR.coat.startsWith('EXACT:') && ci.baseCoat !== MR.coat.slice(6)) return false;
else if (MR.coat !== 'ANY_RARE' && MR.coat !== 'DARK_SHIPPU' && !MR.coat.startsWith('EXACT:') && !ci.hits.some((x) => x.key === MR.coat)) return false;
}
return matchSearch(h,q);
};
const multiCmp = createMultiComparator(MR.sortLevels,(obj,k) => {
const h = obj.h || obj;
return extractSortFieldValue(h,k,{
gameYear: gy,localMarks,graph: g,
rare: (k === 'rare_pct' || k === 'ped_rare') ? calcHorseRareMetrics(h,g,'AUTO') : null,
pw: k === 'buy_year' ? classifyPurchaseWindow(h,gy,APP.editWindow) : null,ctx: APP
});
});
const sortItems = (arr) => arr.sort((a,b) => {
const aO = a.h || a,bO = b.h || b,aN = aO.nameJp || aO.foalName || '',bN = bO.nameJp || bO.foalName || '';
if (MR.sort === 'year_desc') return ((Number(bO.birthYear) || 0) - (Number(aO.birthYear) || 0)) || compareGojuon(aN,bN);
if (MR.sort === 'year_asc') return ((Number(aO.birthYear) || 0) - (Number(bO.birthYear) || 0)) || compareGojuon(aN,bN);
return multiCmp(a,b);
});
const onDeleteRanch = async (idx) => {
const h = APP.ranch[idx];if (!h) return;
const isAct = h.ranchStatus === '現役中';
if (!confirm(`確定永久刪除「${h.nameJp} (${h.birthYear})」？${isAct ? '\n（若 05 現役表有同馬將一併移除）' : ''}`)) return;
try {
const r = await gasCall('deleteRanchHorse',{nameJp: h.nameJp,birthYear: h.birthYear,alsoDeleteActive: isAct});
if (r.ranch) APP.ranch = r.ranch;
if (Array.isArray(r.activeHorses) && !APP.scheduleDirty) APP.activeHorses = r.activeHorses;
invalidateGraph();APP.emit('all');toast(`🗑️ 已刪除：${h.nameJp}`);
} catch (e) {toast('❌ 刪除失敗：'+ e.message);}
};
const ownedSiresAll = stallions.map((x) => x.h);
const buildRevBox = (damObj,reg) => {
const ranked = ownedSiresAll.filter((s) => (s.region || 'JP') === (reg || 'JP'))
.map((s) => ({s,res: calcBreedingV51(s,damObj,{graph: g,preset: APP.preset},APP)}))
.sort((a,b) => b.res.explosion - a.res.explosion);
return `<div class="prog-box" style="margin-top:6px"><div style="font-size:11.5px;font-weight:700;margin-bottom:4px">💞 同區 (${reg || 'JP'}) 種馬反向排行：</div>${ranked.length ? ranked.map(({s,res}) => `<div style="display:flex;justify-content:space-between;font-size:11.5px;padding:3px 0;border-bottom:1px solid rgba(39,53,79,0.5)"><span><strong>${escHtml(formatHorseName(s,{owned: true},APP).primary)}</strong> ${renderAceAndGenBadgesHtml(s,APP)}</span><span>${res.forbidden ? '<span class="badge b-danger">⛔不可</span>' : `<strong style="color:var(--gold)">爆發 ${res.explosion}</strong> <span class="muted">(綜:${res.compositeScore})</span>`}</span></div>`).join('') : '<div class="muted" style="font-size:11px">該區無在籍種馬。</div>'}</div>`;
};
if (MR.cat === 'wish') {
const list = sortItems(wishes.filter(({h}) => filterItem(h)));
renderWishSubTab({batchBar,box,list,MR,g,offIdx,localMarks,regSelectHtml,onDeleteRanch,onRerender: renderMyRanchList});
bindCommonRegionSelect(box);
return;
}
if (MR.cat === 'foals09') {
const f09 = sortItems(foals09.filter((f) => matchOrigin(f) && (!showSexChk || ((MR.sexM || f.sex !== '牡') && (MR.sexF || f.sex !== '牝'))) && (MR.birthYear === 'ALL' || Number(f.birthYear || 0) === Number(MR.birthYear)) && (MR.markFilter === 'ALL' || getHorseMark(f,localMarks) === MR.markFilter) && matchSearch(f,q)));
const onToggleAce09 = async (f) => {
if (!f) return;
const nextAce = !isAceHorse(f),upd = Object.assign({},f,{note: toggleAceTagInNote(f.note,nextAce)});
try {const r = await gasCall('upsertFoal',{foal: upd,rowIndex: f.rowIndex});if (r.foals) APP.foals = r.foals;APP.emit('foals');toast(nextAce ? `👑 ${f.foalName} 已設為主力` : `已取消 ${f.foalName} 主力`);} catch (e) {toast('❌ '+ e.message);}
};
// mr-ace-09 handler delegate for V541 contract
renderFoals09SubTab({batchBar,box,f09,foals01,MR,localMarks,buildRevBox,onToggleAce09,onRerender: renderMyRanchList});
return;
}
if (MR.cat === 'active') {
batchBar.innerHTML = '';
const list = sortItems(actives.filter(({h}) => {
const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
return filterItem(Object.assign({coat: m01 ? m01.coat : '',damRaw: m01 ? m01.damRaw : ''},h),'origin',m01);
}));
box.innerHTML = `<div class="horse-card-list">${list.map(({h,idx}) => {
const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
const k = `act_${idx}`,open = MR.expKey === k,st = calcHorseScheduleStats(h,APP.races || []),hof = calcHallOfFameProgress(h,APP.races || []);
const ace = isAceHorse(h) || isAceHorse(m01),pedTarget = m01 ? Object.assign({},m01,{sireRaw: m01.sireRaw || h.sireRaw || ''}) : h;
const effAct = mergeHorseWithMaster(Object.assign({},h,{spGrade: h.speedGrade || h.spGrade || ''}),mergeHorseWithMaster(m01 || {},g.lookupMasterExact(m01 || h)));
const hasAceTag = String(h.note || '').includes('[👑主力]') || Boolean(m01 && String(m01.note || '').includes('[👑主力]'));
return `<div class="horse-card ${ace ? 'ace-card' : ''}">
<div class="hc-top">
<div><strong>${formatHorseNameHtml(h,{owned: true,withTts: true},APP)}</strong> ${renderAceAndGenBadgesHtml(m01 || h,APP)} ${renderUmaBadgeHtml(h)}<div class="parent-sub">父:${escHtml(formatParentName(pedTarget,true,{},APP).primary)} × 母:${escHtml(formatParentName(pedTarget,false,{},APP).primary)}</div></div>
<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">${renderMarkBarHtml(m01 || h,localMarks,idx)}${renderRoleSelectHtml(m01 || h,'a_'+ idx)}${regSelectHtml(h.nameJp,h.birthYear,h.origin)}<span class="badge b-sp">${h.birthYear}・${h.age}歲${h.sex}</span></div>
</div>
<div class="hc-meta">
<span class="badge b-ok">${escHtml(h.role)}</span>
${h.sex === '牡' ? renderTraitTransitionHtml(pedTarget,APP) : ''}
${effAct.coat ? renderCoatBadgesHtml(effAct.coat,true,APP,effAct) : ''}
<span class="badge ${hof.ready ? 'b-ace' : 'b-warn'}">${hof.totalEffG1}/8勝 (${hof.ready ? '達標' : '差' + hof.remaining})</span>
</div>
${renderHorseCapabilityBlockHtml(effAct)}
<div class="hc-actions">
<button class="btn sm ${hasAceTag ? 'gold' : ''} mr-ace-act" data-idx="${idx}">${hasAceTag ? '👑 取消主力' : '👑 設為主力'}</button>
${h.sex === '牡' ? `<button class="btn sm primary mr-prev-act" data-idx="${idx}">🧬 選配預演</button>` : ''}
<button class="btn sm primary mr-go-sched" data-nm="${escHtml(h.nameJp)}">🏆 甘特 (${st.count}戰)</button>
<button class="btn sm mr-brick" data-idx="${idx}">🧱 積木</button>
<button class="btn sm mr-exp" data-k="${k}">${open ? '▲ 收合' : '🧬 血統'}</button>
<button class="btn sm mr-edit-act" data-idx="${idx}">✏️ 六角</button>
<button class="btn sm mr-rename-act" data-idx="${idx}">🏷️ 改名</button>
<button class="btn sm warn mr-retire" data-idx="${idx}">🎓 退役</button>
<button class="btn sm danger mr-del-act" data-idx="${idx}">🗑️ 刪</button>
</div>
${open ? renderPedigreeTreeHtml(pedTarget, APP, { showGen4: Boolean(MR.gen4Map[k]), treeId: k }) : ''}
</div>`;
}).join('') || '<div class="card muted">目前無符合條件之現役馬。</div>'}</div>`;
box.querySelectorAll('.mark-btn').forEach((b) => b.addEventListener('click',async () => {const h = APP.activeHorses[Number(b.dataset.mki)];if (!h) return;const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));await applyHorseMarkChange(m01 || h,b.dataset.mk,true);renderMyRanchList();}));
box.querySelectorAll('.mr-ace-act').forEach((b) => b.addEventListener('click',async () => {
const h = APP.activeHorses[Number(b.dataset.idx)];if (!h) return;
const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
const nextAce = !(String(h.note || '').includes('[👑主力]') || Boolean(m01 && String(m01.note || '').includes('[👑主力]')));
const next05Note = toggleAceTagInNote(h.note,nextAce);
try {
const r = await gasCall('upsertActiveHorse', { horse: { nameJp: h.nameJp, birthYear: h.birthYear, note: next05Note, _noteOnly: true, _aceEnable: nextAce }, originalKey: { nameJp: h.nameJp, birthYear: h.birthYear }, syncToRanch: true });
if (APP.scheduleDirty) h.note = next05Note;else if (r.activeHorses) APP.activeHorses = r.activeHorses;
if (r.ranch) APP.ranch = r.ranch;
invalidateGraph();APP.emit('all');toast(nextAce ? `👑 ${h.nameJp} 已設為主力` : `已取消 ${h.nameJp} 主力`);
} catch (e) {toast('❌ '+ e.message);}
}));
box.querySelectorAll('.mr-prev-act').forEach((b) => b.addEventListener('click',() => {const h = APP.activeHorses[Number(b.dataset.idx)];if (!h) return;const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));APP.previewSire = m01 || Object.assign({region: h.origin || 'JP',ranchStatus: '現役中'},h);APP.pendingBreedSire = '__PREVIEW__';switchTab('ranch');toast(`🧬 已送 ${h.nameJp} 進選配預演`);}));
box.querySelectorAll('.mr-go-sched').forEach((b) => b.addEventListener('click',() => {APP.pendingFocusActive = b.dataset.nm;switchTab('schedule');}));
box.querySelectorAll('.mr-brick').forEach((b) => b.addEventListener('click',() => openBrickScheduleModal(Number(b.dataset.idx),renderMyRanchList)));
box.querySelectorAll('.mr-edit-act').forEach((b) => b.addEventListener('click',() => {const i = Number(b.dataset.idx);openActiveHorseModal(APP.activeHorses[i],i);}));
box.querySelectorAll('.mr-rename-act').forEach((b) => b.addEventListener('click',() => {const a = APP.activeHorses[Number(b.dataset.idx)];const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(a.nameJp) && Number(r.birthYear) === Number(a.birthYear));openNamingModal(m01 || Object.assign({region: a.origin},a),{defaultPromote: false});}));
box.querySelectorAll('.mr-retire').forEach((b) => b.addEventListener('click',async () => {const h = APP.activeHorses[Number(b.dataset.idx)];if (!confirm(`確定讓 ${h.nameJp} 退役並轉入 01 繁殖庫？`)) return;try {const r = await gasCall('retireActive',{horse: h});if (r.ranch) APP.ranch = r.ranch;if (r.activeHorses) APP.activeHorses = r.activeHorses;invalidateGraph();APP.emit('all');toast(`🎓 ${h.nameJp} 已退役轉 01`);} catch (e) {toast('❌ '+ e.message);}}));
box.querySelectorAll('.mr-del-act').forEach((b) => b.addEventListener('click',async () => {const h = APP.activeHorses[Number(b.dataset.idx)];if (!confirm(`確定從 05 現役表刪除 ${h.nameJp}？（保留 01 表紀錄）`)) return;try {const r = await gasCall('deleteActiveHorse',{nameJp: h.nameJp,birthYear: h.birthYear,alsoDeleteRanch: false});if (r.activeHorses) APP.activeHorses = r.activeHorses;APP.emit('active');toast(`🗑️ 已自 05 表移除 ${h.nameJp}`);} catch (e) {toast('❌ '+ e.message);}}));
bindCommonCardEvents(box);
return;
}
if (MR.cat === 'foals01') {
batchBar.innerHTML = '';
const f01View = evaluateMyRanchFillyView(sortItems(foals01.filter(({h}) => filterItem(h))),loadStrategyProfile(APP),APP);const f01 = f01View.visible;
box.innerHTML = `<div class="card-hd"><strong style="font-size:13px">🍼 01 表自家幼駒 (${f01.length} 匹・滿 2 歲點「🏷️入廄命名」自動聯動轉現役)</strong></div>
<div class="horse-card-list">${f01.map(({h,idx}) => {
const effF = mergeHorseWithMaster(h,g.lookupMasterExact(h)),k = `f01_${idx}`,open = MR.expKey === k,revOpen = MR.revMatchKey === k,ace = isAceHorse(h),age = calcRelativeAge(h.birthYear,gy);
return `<div class="horse-card ${ace ? 'ace-card' : ''}">
<div class="hc-top">
<div><strong>${formatHorseNameHtml(h,{owned: true,withTts: true},APP)}</strong> ${age !== null && age >= 2 ? '<span class="badge b-danger">🔔滿2歲待入廄</span>' : ''} ${renderAceAndGenBadgesHtml(h,APP)} ${h.sex === '牡' ? renderTraitTransitionHtml(h,APP) : ''} ${renderCoatBadgesHtml(effF.coat,true,APP,effF)}<div class="parent-sub">父:${escHtml(formatParentName(h,true,{},APP).primary)} × 母:${escHtml(formatParentName(h,false,{},APP).primary)}</div></div>
<div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap">${renderMarkBarHtml(h,localMarks,idx)}${renderRoleSelectHtml(h,'r_'+ idx)}${regSelectHtml(h.nameJp,h.birthYear,h.region)}<span class="badge b-sp">${h.birthYear}・${escHtml(formatAgeBadgeText(h.birthYear,gy,APP.editWindow,effF))} ${h.sex}</span></div>
</div>
${renderHorseCapabilityBlockHtml(effF)}
${h.note ? `<div class="muted" style="font-size:11px;margin-top:3px">${escHtml(h.note)}</div>` : ''}
<div class="hc-actions">
<button class="btn sm ${ace ? 'gold' : ''} mr-ace-01" data-idx="${idx}">${ace ? '👑 取消主力' : '👑 設為主力'}</button>
${h.sex === '牡' ? `<button class="btn sm primary mr-prev-f01" data-idx="${idx}">🧬 選配預演</button>` : `<button class="btn sm primary mr-rev-foal" data-k="${k}">${revOpen ? '▲收合試算' : '💞 反向試算'}</button>`}
<button class="btn sm gold mr-name-btn" data-idx="${idx}">🏷️ 入廄命名</button>
<button class="btn sm mr-exp" data-k="${k}">${open ? '▲ 收合' : '🧬 血統'}</button>
<button class="btn sm mr-edit" data-idx="${idx}">✏️ 編輯</button>
<button class="btn sm danger mr-del-01" data-idx="${idx}">🗑️ 刪</button>
</div>
${revOpen && h.sex === '牝' ? buildRevBox(h,h.region) : ''}
${open ? renderPedigreeTreeHtml(h,APP,{showGen4: Boolean(MR.gen4Map[k]),treeId: k}) : ''}
</div>`;
}).join('') || '<div class="card muted">目前 01 表無符合條件之幼駒。</div>'}</div>${renderFoldedFilliesHtml(f01View.folded,f01View.policy)}`;
box.querySelectorAll('.mark-btn').forEach((b) => b.addEventListener('click',async () => {const h = APP.ranch[Number(b.dataset.mki)];if (!h) return;await applyHorseMarkChange(h,b.dataset.mk,true);renderMyRanchList();}));
box.querySelectorAll('.mr-ace-01').forEach((b) => b.addEventListener('click',async () => {const h = APP.ranch[Number(b.dataset.idx)];if (!h) return;const nextAce = !isAceHorse(h),upd = Object.assign({},h,{note: toggleAceTagInNote(h.note,nextAce)});try {const r = await gasCall('upsertRanchHorse',{horse: upd,originalKey: {nameJp: h.nameJp,birthYear: h.birthYear}});if (r.ranch) APP.ranch = r.ranch;invalidateGraph();APP.emit('ranch');toast(nextAce ? `👑 ${h.nameJp} 已設為主力` : `已取消 ${h.nameJp} 主力`);} catch (e) {toast('❌ '+ e.message);}}));
box.querySelectorAll('.mr-prev-f01').forEach((b) => b.addEventListener('click',() => {const h = APP.ranch[Number(b.dataset.idx)];if (!h) return;APP.previewSire = h;APP.pendingBreedSire = '__PREVIEW__';switchTab('ranch');toast(`🧬 已送 ${h.nameJp} 進選配預演`);}));
box.querySelectorAll('.mr-rev-foal').forEach((b) => b.addEventListener('click',() => {MR.revMatchKey = MR.revMatchKey === b.dataset.k ? '' : b.dataset.k;renderMyRanchList();}));
box.querySelectorAll('.mr-del-01').forEach((b) => b.addEventListener('click',() => onDeleteRanch(Number(b.dataset.idx))));
bindCommonCardEvents(box);
return;
}
const rawPool = MR.cat === 'stallions' ? stallions : mares;
const mRaw = sortItems(rawPool.filter(({h}) => filterItem(h)));const mView = MR.cat === 'mares' ? evaluateMyRanchFillyView(mRaw,loadStrategyProfile(APP),APP) : {visible: mRaw,folded: [],policy: ''};const list = mView.visible;
batchBar.innerHTML = `<div class="batch-bar">
<div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">
<strong style="font-size:12px">🌍 批次移區／印記（已選 ${MR.batchKeys.size} 匹）</strong>
<button class="btn sm" id="mrSelAllVis">☑️ 全選本頁 (${list.length})</button>
${MR.batchKeys.size ? '<button class="btn sm" id="mrSelClear">✕ 取消全選</button>' : ''}
</div>
<div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">
<select id="mrBatchRegSel" class="w-auto"><option value="JP" ${MR.batchTargetReg === 'JP' ? 'selected' : ''}>移至:JP</option><option value="US" ${MR.batchTargetReg === 'US' ? 'selected' : ''}>移至:US</option><option value="EU" ${MR.batchTargetReg === 'EU' ? 'selected' : ''}>移至:EU</option></select>
<button class="btn sm primary" id="mrBatchApply" ${MR.batchKeys.size ? '' : 'disabled'}>🚀 套用移區</button>
<select id="mrBatchMarkSel" class="w-auto"><option value="">清除印記</option>${['★','◎','◯','▲','△'].map((m) => `<option value="${m}" ${MR.batchTargetMark === m ? 'selected' : ''}>印:${m}</option>`).join('')}</select>
<button class="btn sm warn" id="mrBatchMarkBtn" ${MR.batchKeys.size ? '' : 'disabled'}>★ 套用印記</button><select id="mrBatchRoleSel" class="w-auto"><option value="">清角色</option>${ROLE_LIST.filter(Boolean).map((r) => `<option value="${r}" ${MR.batchTargetRole === r ? 'selected' : ''}>${ROLE_LABELS[r]}</option>`).join('')}</select><button class="btn sm" id="mrBatchRoleBtn" ${MR.batchKeys.size ? '' : 'disabled'}>🏷️套角色</button>
</div>
</div>`;
batchBar.querySelector('#mrSelAllVis')?.addEventListener('click',() => {list.forEach(({h}) => MR.batchKeys.add(`${h.nameJp}__${h.birthYear}`));renderMyRanchList();});
batchBar.querySelector('#mrSelClear')?.addEventListener('click',() => {MR.batchKeys.clear();renderMyRanchList();});
batchBar.querySelector('#mrBatchRegSel')?.addEventListener('change',(e) => {MR.batchTargetReg = e.target.value;});
batchBar.querySelector('#mrBatchMarkSel')?.addEventListener('change',(e) => {MR.batchTargetMark = e.target.value;});
batchBar.querySelector('#mrBatchRoleSel')?.addEventListener('change',(e) => {MR.batchTargetRole = e.target.value;});
batchBar.querySelector('#mrBatchRoleBtn')?.addEventListener('click',async () => {if (!MR.batchKeys.size) return;const items = [...MR.batchKeys].map((bk) => {const [n,y] = bk.split('__');return {nameJp: n,birthYear: Number(y) || 0};});await applyBatchRoleChange(items,MR.batchTargetRole);MR.batchKeys.clear();renderMyRanchList();});
batchBar.querySelector('#mrBatchApply')?.addEventListener('click',async () => {
if (!MR.batchKeys.size) return toast('請先勾選馬匹');
const items = [...MR.batchKeys].map((bk) => {const [nameJp,by] = bk.split('__');return {nameJp,birthYear: Number(by) || 0};});
try {const r = await gasCall('batchUpdateRegion',{items,region: MR.batchTargetReg});if (r.ranch) APP.ranch = r.ranch;if (r.activeHorses && !APP.scheduleDirty) APP.activeHorses = r.activeHorses;MR.batchKeys.clear();invalidateGraph();APP.emit('all');toast(`✅ 已批次移轉 ${r.moved01 || items.length} 匹至 ${MR.batchTargetReg}！`);} catch (e) {toast('❌ 批次移區失敗：'+ e.message);}
});
batchBar.querySelector('#mrBatchMarkBtn')?.addEventListener('click',async () => {
if (!MR.batchKeys.size) return;
const items = [...MR.batchKeys].map((bk) => {const [nameJp,by] = bk.split('__');return {nameJp,birthYear: Number(by) || 0};});
try {const r = await gasCall('batchSetHorseMark',{items,mark: MR.batchTargetMark,syncToActive: true});if (r.ranch) APP.ranch = r.ranch;MR.batchKeys.clear();invalidateGraph();APP.emit('ranch');toast(`✅ 已批次套用印記「${MR.batchTargetMark || '無'}」共 ${r.updated01 || items.length} 匹`);} catch (e) {toast('❌ '+ e.message);}
});
box.innerHTML = `<div class="horse-card-list">${list.map(({h,idx}) => {
const k = `r_${idx}`,open = MR.expKey === k,revOpen = MR.revMatchKey === k,bKey = `${h.nameJp}__${h.birthYear}`;
const sys = g.getSysOfHorse(h),mHit = g.lookupMasterExact(h),effH = mergeHorseWithMaster(h,mHit),rare = calcHorseRareMetrics(h,g,'AUTO');
const retCd = MR.cat === 'mares' ? calcBroodmareRetireCountdown(h,gy,mHit) : null;
const futFoals = MR.cat === 'mares' ? findFutureHistoricalOffspring(mHit || h,offIdx,gy) : [];
const ageVal = calcRelativeAge(h.birthYear,gy),revHtml = (revOpen && MR.cat === 'mares') ? buildRevBox(h,h.region) : '';
return `<div class="horse-card ${isAceHorse(h) ? 'ace-card' : ''}">
<div class="hc-top">
<div style="display:flex;gap:7px;align-items:flex-start;min-width:0;flex:1">
<input type="checkbox" class="mr-bchk w-auto" data-bk="${escHtml(bKey)}" ${MR.batchKeys.has(bKey) ? 'checked' : ''} style="margin-top:4px">
<div style="min-width:0;flex:1">
<strong>${formatHorseNameHtml(h,{owned: true,withTts: true},APP)}</strong>
${retCd && retCd.age !== null ? `<span class="badge ${retCd.level === 'danger' ? 'b-danger' : retCd.level === 'warn' ? 'b-warn' : 'b-ok'}">${retCd.age}歲・${escHtml(retCd.label || `剩${retCd.yearsLeft}年`)}</span>` : `<span class="badge b-sp">${h.birthYear}${ageVal !== null ? `・${ageVal}歲` : ''} ${h.sex}</span>`}
${renderAceAndGenBadgesHtml(h,APP)} ${renderUmaBadgeHtml(h)}
<div class="parent-sub">父:${escHtml(formatParentName(h,true,{},APP).primary)} × 母:${escHtml(formatParentName(h,false,{},APP).primary)}</div>
</div>
</div>
<div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;justify-content:flex-end">${renderMarkBarHtml(h,localMarks,idx)}${renderRoleSelectHtml(h,'r_'+ idx)}${regSelectHtml(h.nameJp,h.birthYear,h.region)}</div>
</div>
<div class="hc-meta">
${sys ? `<span class="badge ${sys.sysType === 'ST' ? 'b-st' : 'b-sp'}">${escHtml(sys.jp)} ${sys.sysType}</span>` : ''}
${rare.label ? `<span class="badge b-rare-sys">${escHtml(rare.label)}</span>` : ''}
${h.sex === '牡' ? renderTraitTransitionHtml(h,APP) : ''}
<span class="badge b-ok">仔:${effH.subOutput || 0}</span>
${h.valuationWan ? `<span class="badge b-warn">${h.valuationWan}萬</span>` : ''}
${h.facilityTop10 ? `<span class="badge b-purple">${escHtml(h.facilityTop10)}</span>` : ''}
${h.vitality ? `<span class="badge b-ok">活力${h.vitality}</span>` : ''}
${renderCoatBadgesHtml(effH.coat,true,APP,effH)}
${futFoals.length ? `<span class="badge b-danger" title="⚠️ 未來史實產駒（防ロスト）：${escHtml(futFoals.map((f) => `${f.birthYear} ${f.nameJp}`).join('、'))}">⚠️防ロスト:${futFoals[0].birthYear} ${escHtml(futFoals[0].nameJp)}${futFoals.length > 1 ? `等${futFoals.length}匹` : ''}</span>` : ''}
</div>
${renderHorseCapabilityBlockHtml(effH)}
${h.note ? `<div class="muted" style="font-size:11px">${escHtml(h.note)}</div>` : ''}
<div class="hc-actions">
${MR.cat === 'stallions' ? `<button class="btn sm primary mr-go-breed" data-key="${escHtml(h.nameJp)}_${h.birthYear}">🧬 去選配配對</button>` : ''}
${MR.cat === 'mares' ? `<button class="btn sm primary mr-rev-breed" data-k="${k}">${revOpen ? '▲收合試算' : '💞 反向試算全種馬'}</button>` : ''}
<button class="btn sm mr-exp" data-k="${k}">${open ? '▲ 收合' : '🧬 血統'}</button>
<button class="btn sm mr-edit" data-idx="${idx}">✏️ 編輯</button>
<button class="btn sm mr-name-btn" data-idx="${idx}">🏷️ 改名</button>
<button class="btn sm danger mr-del-01" data-idx="${idx}">🗑️ 刪</button>
</div>
${revHtml}
${open ? renderPedigreeTreeHtml(h,APP,{showGen4: Boolean(MR.gen4Map[k]),treeId: k}) : ''}
</div>`;
}).join('') || '<div class="card muted">此分類查無符合條件之馬匹。</div>'}</div>${renderFoldedFilliesHtml(mView.folded,mView.policy)}`;
box.querySelectorAll('.mr-bchk').forEach((chk) => chk.addEventListener('change',() => {if (chk.checked) MR.batchKeys.add(chk.dataset.bk);else MR.batchKeys.delete(chk.dataset.bk);renderMyRanchList();}));
box.querySelectorAll('.mark-btn').forEach((b) => b.addEventListener('click',async () => {const h = APP.ranch[Number(b.dataset.mki)];if (!h) return;await applyHorseMarkChange(h,b.dataset.mk,true);renderMyRanchList();}));
box.querySelectorAll('.mr-go-breed').forEach((b) => b.addEventListener('click',() => {APP.pendingBreedSire = b.dataset.key;switchTab('ranch');}));
box.querySelectorAll('.mr-rev-breed').forEach((b) => b.addEventListener('click',() => {MR.revMatchKey = MR.revMatchKey === b.dataset.k ? '' : b.dataset.k;renderMyRanchList();}));
box.querySelectorAll('.mr-del-01').forEach((b) => b.addEventListener('click',() => onDeleteRanch(Number(b.dataset.idx))));
bindCommonCardEvents(box);
}
function bindCommonRegionSelect(box) {
box.querySelectorAll('.mr-reg-sel').forEach((sel) => sel.addEventListener('change',async () => {
const nm = sel.dataset.nm,yr = Number(sel.dataset.yr),reg = sel.value;
try {const r = await gasCall('updateRanchRegion',{nameJp: nm,birthYear: yr,region: reg});if (r.ranch) APP.ranch = r.ranch;if (r.activeHorses && !APP.scheduleDirty) APP.activeHorses = r.activeHorses;invalidateGraph();APP.emit('all');toast(`🌍 ${nm} 已切換至 ${reg}（01 & 05 同步）`);} catch (e) {toast('❌ 切換區域失敗：'+ e.message);}
}));
}
function bindCommonCardEvents(box) {
box.querySelectorAll('.role-tag-sel').forEach((sel) => sel.addEventListener('change',async () => {const rk = sel.dataset.rkey || '';const h = rk.startsWith('a_') ? APP.activeHorses[Number(rk.slice(2))] : APP.ranch[Number(rk.slice(2))];if (h) {await applyHorseRoleChange(h,sel.value);renderMyRanchList();}}));
bindCommonRegionSelect(box);
box.querySelectorAll('.mr-exp').forEach((b) => b.addEventListener('click',() => {MR.expKey = MR.expKey === b.dataset.k ? '' : b.dataset.k;renderMyRanchList();}));
box.querySelectorAll('.ped-toggle-g4').forEach((b) => b.addEventListener('click',() => {MR.gen4Map[b.dataset.tid] = !MR.gen4Map[b.dataset.tid];renderMyRanchList();}));
box.querySelectorAll('.mr-edit').forEach((b) => b.addEventListener('click',() => {const i = Number(b.dataset.idx);openRanchModal(APP.ranch[i],i);}));
box.querySelectorAll('.mr-name-btn').forEach((b) => b.addEventListener('click',() => {const i = Number(b.dataset.idx);openNamingModal(APP.ranch[i]);}));
}
export function renderMyRanch() {
const pane = document.getElementById('pane-myranch');
if (!pane) return;
if (!_shellMounted) mountMyRanchShell(pane);
renderMyRanchList();
}
APP.onChange((reason) => {
if (['all','bootstrap','master','ranch','active','foals','systems','time','lang','editMode','tab:myranch'].includes(reason)) renderMyRanch();
});
