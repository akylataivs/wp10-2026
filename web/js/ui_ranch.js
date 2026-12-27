/**
 * WP10 2026 V5.4.3 — 分頁 3：🧬 實機校準選妃引擎
 * V5.4.3 升級：主庫回退能力補全、主卡直出 PS5 八角雷達圖＋統一規格條與特性全文（ui_specs.js 去重）、
 * 展開鈕統一「🧬 血統」（僅展血統樹）、買入自動補距離帶
 */

import { APP, gasCall, toast } from './api.js';
import {
  countAbilityFactors, normalizeTemper, normalizeRunningStyle,
  mergeHorseWithMaster, estimateDistRangeFromStamina
} from './engine_params.js';
import {
  escHtml, normKey, ALL_10_COATS, getSchedParam, getOutcrossSiresList, getRareCoatCatalog, normalizeCoatName,
  parseCoatInfo, renderCoatBadgesHtml, compareGojuon, classifyMasterSource, buildGraphIndex,
  inferRegionFromCountry, renderPedigreeTreeHtml, invalidateGraph,
  formatHorseName, formatHorseNameHtml, renderUmaBadgeHtml, renderAceAndGenBadgesHtml,
  isAceHorse, buildBannedDescendantSet, isHorseBanned, buildMasterHexPayload, renderTraitTransitionHtml, renderOffspringTraitBadgeHtml
} from './engine_graph.js';
import { calcBreedingV51 } from './engine_breeding.js';
import { renderHorseCapabilityBlockHtml } from './ui_specs.js';

const ST = {
  sireKey: '',
  sireSearch: '',
  includeArchivedSires: false,
  pool: 'ranch_active',
  sources: new Set(),
  timeFilter: 'ALL',
  regionFilter: 'ALL',
  sysFilter: 'NO_ST',
  inbredFilter: 'PRESET',
  coatFilter: 'ALL',
  exactCoat: 'ALL',
  factorFilter: 'ALL',
  onlyUniqueTrait: false,
  onlyAceDam: false,
  ownYearFilter: 'ALL',
  exactYear: 'ALL',
  hideOwnedOrWish: false,
  sortBy: 'explosion',
  minKodashi: 0,
  minSpeed: 0,
  yearMin: 1965,
  yearMax: 1995,
  simCrossRegion: false,
  simTop10: false,
  sim3C: false,
  estKijun: false,
  preferRareCoat: false,
  expandedKey: '',
  gen4Map: {}
};

let _shellMounted = false;

function getSires() {
  const ranch = APP.ranch || [];
  const seen = new Set();
  const sk = (h) => `${normKey(h.nameJp)}_${Number(h.birthYear) || 0}`;
  const aceOwnSires = [], ownedSires = [], youngOwnSires = [];
  const pushOwn = (h, isYoung) => {
    const k = sk(h);
    if (!k || seen.has(k)) return;
    seen.add(k);
    if (isAceHorse(h)) aceOwnSires.push(h);
    else if (isYoung) youngOwnSires.push(h);
    else ownedSires.push(h);
  };
  ranch.filter((h) => h.sex === '牡' && h.ranchStatus === '在籍中').forEach((h) => pushOwn(h, false));
  ranch.filter((h) => h.sex === '牡' && ['現役中', '幼駒'].includes(h.ranchStatus)).forEach((h) => pushOwn(h, true));
  (APP.activeHorses || []).filter((h) => h.sex === '牡' && !String(h.role || '').includes('已退役')).forEach((h) => {
    pushOwn(Object.assign({ region: h.origin || 'JP', ranchStatus: '現役中' }, h), true);
  });
  (APP.foals || []).filter((f) => f.sex === '牡' && !String(f.status || '').includes('捨棄') && (isAceHorse(f) || String(f.status || '').includes('定案'))).forEach((f) => {
    pushOwn({ nameJp: f.foalName, birthYear: f.birthYear, sex: '牡', sireRaw: f.sireRaw, damRaw: f.damRaw, coat: f.coat, note: f.note, region: f.region || 'JP', ranchStatus: '09幼駒' }, true);
  });
  const archivedSires = ST.includeArchivedSires
    ? ranch.filter((h) => h.sex === '牡' && ['舊檔封存', '已退役售出'].includes(h.ranchStatus))
    : [];
  const mMap = new Map();
  (APP.master || []).forEach((h) => { if (h.sex !== '牡') return; const s = classifyMasterSource(h); if (!s.isExternalAncestor && !s.isRetireStub) mMap.set(normKey(h.nameJp), h); });
  const futureSires = [];
  getOutcrossSiresList(APP).forEach((o) => {
    if ([...aceOwnSires, ...ownedSires].some((r) => normKey(r.nameJp) === normKey(o.name))) return;
    const f = mMap.get(normKey(o.name));
    futureSires.push(f ? Object.assign({ _tag: `${o.trait}/${o.region}`, _isOutcross: true, region: o.region }, f)
      : { nameJp: o.name, birthYear: o.birthYear || 1970, sex: '牡', subOutput: 7, region: o.region, _tag: `${o.trait}/${o.region}`, _isOutcross: true });
  });
  return { aceOwnSires, ownedSires, youngOwnSires, archivedSires, futureSires };
}

function getHorseSpeedNum(h) {
  if (!h) return 0;
  if (h.speed) return Number(h.speed) || 0;
  const g = String(h.spGrade || h.speedGrade || '').trim();
  const num = parseInt(g, 10);
  if (!isNaN(num)) return num;
  const map = { 'S+': 80, S: 78, 'A+': 76, A: 74, 'B+': 72, B: 70, 'C+': 68, C: 66, 'D+': 64, D: 62 };
  return map[g] || 0;
}

function getHorseFactorText(h) {
  if (!h) return '';
  if (Array.isArray(h.factors)) return h.factors.filter(Boolean).join(' ');
  return String(h.factorsRaw || '').trim();
}

function getDams(bannedSet, ranchStatusMap) {
  const yr = APP.gameYear;
  const minEditY = APP.editWindow === 'BEFORE_APR' ? yr : yr + 1;
  let list = [];
  if (ST.pool === 'ranch_active') list = (APP.ranch || []).filter((h) => h.sex === '牝' && ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus));
  else if (ST.pool === 'ranch_wish') list = (APP.ranch || []).filter((h) => h.sex === '牝' && h.ranchStatus === '待買清單');
  else {
    const mk = Number(ST.minKodashi || getSchedParam('DEFAULT_BREED_MIN_KODASHI', 7, APP));
    list = (APP.master || []).filter((h) => {
      if (h.sex !== '牝') return false;
      const src = classifyMasterSource(h);
      if (src.isExternalAncestor || src.isRetireStub) return false;
      if (isHorseBanned(h, bannedSet)) return false;
      const hk = normKey(h.nameJp || h.nameEn);
      if (ST.hideOwnedOrWish && ranchStatusMap.has(hk)) return false;
      const by = Number(h.birthYear || 0);
      if (ST.exactYear !== 'ALL') { if (by !== Number(ST.exactYear)) return false; }
      else if (by < ST.yearMin || by > ST.yearMax) return false;
      const ci = parseCoatInfo(h.coat, APP, h);
      if (Number(h.subOutput || 0) < mk && !ci.hits.some((x) => x.key === 'WHITE')) return false;
      if (ST.sources.size > 0 && !ST.sources.has(src.sourceKey)) return false;
      if (ST.regionFilter !== 'ALL' && src.region !== ST.regionFilter) return false;
      if (ST.timeFilter === 'EDITABLE' && by < minEditY) return false;
      if (ST.timeFilter === 'BUY_NOW') {
        if (src.isBroodmareOnly) { if (src.directBuyYear !== yr) return false; }
        else if (src.region === 'JP' ? by !== yr : (by !== yr && by !== yr - 1)) return false;
      }
      return true;
    });
  }
  if (ST.pool !== 'master' && ST.onlyAceDam) list = list.filter((h) => isAceHorse(h));
  if (ST.pool !== 'master' && ST.ownYearFilter !== 'ALL') list = list.filter((h) => Number(h.birthYear || 0) === Number(ST.ownYearFilter));
  if (ST.minSpeed > 0) list = list.filter((h) => getHorseSpeedNum(h) >= ST.minSpeed);
  if (ST.onlyUniqueTrait) list = list.filter((h) => String(h.uniqueTrait || '').includes('[固]'));
  if (ST.factorFilter !== 'ALL') {
    list = list.filter((h) => {
      if (ST.factorFilter === 'DOUBLE') return countAbilityFactors(h) >= 2;
      return getHorseFactorText(h).includes(ST.factorFilter);
    });
  }
  if (ST.coatFilter !== 'ALL' || ST.exactCoat !== 'ALL') {
    list = list.filter((h) => {
      const ci = parseCoatInfo(h.coat, APP, h);
      if (ST.exactCoat !== 'ALL' && ci.baseCoat !== ST.exactCoat) return false;
      if (ST.coatFilter === 'ALL') return true;
      if (ST.coatFilter === 'ANY_RARE') return ci.isRare;
      if (ST.coatFilter === 'DARK_SHIPPU') return ci.isDarkShippu;
      return ci.hits.some((x) => x.key === ST.coatFilter);
    });
  }
  return list;
}

function mountRanchShell(pane) {
  pane.innerHTML = `
  <div id="brPreviewBanner"></div>
  <div class="card">
    <div class="grid-3">
      <div class="field"><label>選擇種牡馬（在籍 / 自家預演 / 08異質）</label><select id="brSireSel"></select></div>
      <div class="field"><label>🔍 搜尋 2.1 萬筆任一史實公馬預演</label><input type="search" id="brSireSearch" name="wp10_sire_q" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="如 Mr. Prospector / Halo"></div>
      <div class="field"><label>候選母馬池＆排序</label>
        <div style="display:flex;gap:5px">
          <select id="brPool">
            <option value="ranch_active">🏠 牧場在籍/現役</option>
            <option value="ranch_wish">🛒 待買清單</option>
            <option value="master">🌍 全量史實庫</option>
          </select>
          <select id="brSort">
            <option value="explosion">💥 爆發力</option>
            <option value="composite">⭐ 04綜合分</option>
            <option value="kodashi">💎 仔出優先</option>
            <option value="speed">⚡ 速度SP優先</option>
            <option value="year_desc">📅 生年新→舊</option>
            <option value="year_asc">📅 生年舊→新</option>
            <option value="gojuon">PS5五十音</option>
          </select>
        </div>
      </div>
    </div>
    <div id="brSireHits" class="chip-bar" style="margin-top:6px;display:none"></div>
    <div id="brMasterCtrls"></div>
    <div id="brFilterCtrls"></div>
    <div id="brSummaryLine" class="muted" style="font-size:11.5px;margin-top:4px"></div>
  </div>
  <div id="brResultList"></div>
  `;

  let composing = false, timer = null;
  const sInp = pane.querySelector('#brSireSearch');
  sInp.addEventListener('compositionstart', () => { composing = true; });
  sInp.addEventListener('compositionend', () => { composing = false; ST.sireSearch = sInp.value; renderSireHits(pane); });
  sInp.addEventListener('input', () => { if (composing) return; clearTimeout(timer); timer = setTimeout(() => { ST.sireSearch = sInp.value; renderSireHits(pane); }, 180); });

  pane.querySelector('#brSireSel').addEventListener('change', (e) => { ST.sireKey = e.target.value; renderBreedBody(pane); });
  pane.querySelector('#brPool').addEventListener('change', (e) => { ST.pool = e.target.value; renderBreedBody(pane); });
  pane.querySelector('#brSort').addEventListener('change', (e) => { ST.sortBy = e.target.value; renderBreedBody(pane); });
  _shellMounted = true;
}

function renderSireHits(pane) {
  const box = pane.querySelector('#brSireHits');
  const q = ST.sireSearch.trim();
  if (q.length < 2) { box.style.display = 'none'; box.innerHTML = ''; return; }
  const low = q.toLowerCase();
  const hits = (APP.master || []).filter((h) => { if (h.sex !== '牡') return false; const s = classifyMasterSource(h); if (s.isExternalAncestor || s.isRetireStub) return false; return String(h.nameJp || '').toLowerCase().includes(low) || String(h.nameEn || '').toLowerCase().includes(low); }).slice(0, 10);
  if (!hits.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
  box.style.display = 'flex';
  box.innerHTML = hits.map((s, i) => {
    const disp = formatHorseName(s, { owned: false }, APP).primary;
    return `<button class="chip br-pick-m" data-hi="${i}">⚡ 預演 ${escHtml(disp)} (${s.birthYear})</button>`;
  }).join('');
  box.querySelectorAll('.br-pick-m').forEach((b) => b.addEventListener('click', () => {
    const f = hits[Number(b.dataset.hi)];
    if (!f) return;
    APP.previewSire = f; ST.sireKey = '__PREVIEW__'; ST.sireSearch = '';
    pane.querySelector('#brSireSearch').value = '';
    box.style.display = 'none';
    renderBreedBody(pane);
    toast(`⚡ 已預演父馬：${formatHorseName(f, { owned: false }, APP).primary}`);
  }));
}

function renderBreedBody(pane) {
  if (APP.pendingBreedSire) {
    ST.sireKey = APP.pendingBreedSire;
    APP.pendingBreedSire = '';
  }

  const graph = buildGraphIndex(APP);
  const rareCat = getRareCoatCatalog(APP);
  const banned = buildBannedDescendantSet(APP);
  const ranchStatusMap = new Map();
  (APP.ranch || []).forEach((r) => {
    if (!['舊檔封存', '已退役售出'].includes(r.ranchStatus)) ranchStatusMap.set(normKey(r.nameJp), r.ranchStatus);
  });

  const { aceOwnSires, ownedSires, youngOwnSires, archivedSires, futureSires } = getSires();
  const allSires = [...aceOwnSires, ...ownedSires, ...youngOwnSires, ...archivedSires, ...futureSires];

  let sire = null;
  if (APP.previewSire && ST.sireKey === '__PREVIEW__') sire = APP.previewSire;
  else sire = allSires.find((s) => `${s.nameJp}_${s.birthYear}` === ST.sireKey) || (APP.previewSire ? APP.previewSire : allSires[0]) || null;
  if (sire && !ST.sireKey) ST.sireKey = sire === APP.previewSire ? '__PREVIEW__' : `${sire.nameJp}_${sire.birthYear}`;

  const prevBox = pane.querySelector('#brPreviewBanner');
  if (APP.previewSire) {
    const pDisp = formatHorseName(APP.previewSire, { owned: false }, APP);
    prevBox.innerHTML = `<div class="card warn-banner" style="padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <div>⚡ <strong>預演模式中：</strong>${escHtml(pDisp.primary)}${pDisp.secondary ? ` (${escHtml(pDisp.secondary)})` : ''} (${APP.previewSire.birthYear || '?'})</div>
      <button class="btn sm danger" id="brClearPreview">✕ 清除預演，切回自家種馬</button>
    </div>`;
    prevBox.querySelector('#brClearPreview').addEventListener('click', () => {
      APP.previewSire = null;
      const firstOwn = aceOwnSires[0] || ownedSires[0] || allSires[0];
      ST.sireKey = firstOwn ? `${firstOwn.nameJp}_${firstOwn.birthYear}` : '';
      renderBreedBody(pane);
      toast('✅ 已清除預演，切回牧場在籍種馬');
    });
  } else {
    prevBox.innerHTML = '';
  }

  const sireSel = pane.querySelector('#brSireSel');
  const fmtOpt = (s, owned) => {
    const fn = formatHorseName(s, { owned }, APP);
    const ace = isAceHorse(s) ? '👑 ' : '';
    return `${ace}${fn.primary}${fn.secondary ? ' / ' + fn.secondary : ''}`;
  };
  sireSel.innerHTML = `
    ${APP.previewSire ? `<optgroup label="⚡ 主庫自選預演"><option value="__PREVIEW__" ${ST.sireKey === '__PREVIEW__' ? 'selected' : ''}>⚡ ${escHtml(fmtOpt(APP.previewSire, false))} (${APP.previewSire.birthYear})</option></optgroup>` : ''}
    ${aceOwnSires.length ? `<optgroup label="👑 自家主力種馬／預備種馬 (${aceOwnSires.length})">${aceOwnSires.map((s) => `<option value="${escHtml(s.nameJp)}_${s.birthYear}" ${ST.sireKey === `${s.nameJp}_${s.birthYear}` ? 'selected' : ''}>${escHtml(fmtOpt(s, true))} (${s.birthYear}・${s.ranchStatus}/${s.region || 'JP'})</option>`).join('')}</optgroup>` : ''}
    <optgroup label="🏠 牧場在籍種牡馬 (${ownedSires.length})">${ownedSires.map((s) => `<option value="${escHtml(s.nameJp)}_${s.birthYear}" ${ST.sireKey === `${s.nameJp}_${s.birthYear}` ? 'selected' : ''}>${escHtml(fmtOpt(s, true))} (${s.birthYear}・${s.region || 'JP'})</option>`).join('')}</optgroup>
    ${youngOwnSires.length ? `<optgroup label="🏇 自家現役／幼駒 (預演用 ${youngOwnSires.length})">${youngOwnSires.map((s) => `<option value="${escHtml(s.nameJp)}_${s.birthYear}" ${ST.sireKey === `${s.nameJp}_${s.birthYear}` ? 'selected' : ''}>${escHtml(fmtOpt(s, true))} (${s.birthYear}・${s.ranchStatus}/${s.region || 'JP'})</option>`).join('')}</optgroup>` : ''}
    ${archivedSires.length ? `<optgroup label="📦 封存舊種馬 (${archivedSires.length})">${archivedSires.map((s) => `<option value="${escHtml(s.nameJp)}_${s.birthYear}" ${ST.sireKey === `${s.nameJp}_${s.birthYear}` ? 'selected' : ''}>${escHtml(fmtOpt(s, true))} (${s.birthYear})</option>`).join('')}</optgroup>` : ''}
    <optgroup label="🌟 08表異質副系 (${futureSires.length})">${futureSires.map((s) => `<option value="${escHtml(s.nameJp)}_${s.birthYear}" ${ST.sireKey === `${s.nameJp}_${s.birthYear}` ? 'selected' : ''}>🌟 ${escHtml(fmtOpt(s, false))} (${s.birthYear}・${s._tag || ''})</option>`).join('')}</optgroup>
  `;
  pane.querySelector('#brPool').value = ST.pool;
  pane.querySelector('#brSort').value = ST.sortBy;

  const mCtrl = pane.querySelector('#brMasterCtrls');
  if (ST.pool === 'master') {
    const srcBtns = [['BROOD', '🔒純繁殖(不可練高)'], ['JP_RACE', '🏇日本競賽'], ['OVERSEAS_RACE', '🌍外國競賽'], ['SH', '⚡超級馬SH']];
    mCtrl.innerHTML = `<div class="chip-bar" style="margin-top:7px">
      <button class="chip ${ST.sources.size === 0 ? 'active' : ''}" data-src="ALL">全部來源</button>
      ${srcBtns.map(([k, l]) => `<button class="chip ${ST.sources.has(k) ? 'active' : ''}" data-src="${k}">${l}</button>`).join('')}
      <select id="brRegF" style="width:auto"><option value="ALL" ${ST.regionFilter === 'ALL' ? 'selected' : ''}>全區</option><option value="JP" ${ST.regionFilter === 'JP' ? 'selected' : ''}>JP</option><option value="US" ${ST.regionFilter === 'US' ? 'selected' : ''}>US</option><option value="EU" ${ST.regionFilter === 'EU' ? 'selected' : ''}>EU</option></select>
      <select id="brTimeF" style="width:auto"><option value="ALL" ${ST.timeFilter === 'ALL' ? 'selected' : ''}>全年代</option><option value="EDITABLE" ${ST.timeFilter === 'EDITABLE' ? 'selected' : ''}>✏️本輪可Edit</option><option value="BUY_NOW" ${ST.timeFilter === 'BUY_NOW' ? 'selected' : ''}>🛒今年開賣</option></select>
      <span class="muted">仔≥</span><input type="number" id="brMinK" value="${ST.minKodashi || getSchedParam('DEFAULT_BREED_MIN_KODASHI', 7, APP)}" style="width:48px">
      <span class="muted">SP≥</span><input type="number" id="brMinSp" value="${ST.minSpeed || ''}" placeholder="0" style="width:52px" title="不修改流專用：篩選原始速度 SP 下限">
      <input type="number" id="brYMin" value="${ST.yearMin}" style="width:64px">~<input type="number" id="brYMax" value="${ST.yearMax}" style="width:64px">
      <select id="brExactYear" style="width:auto" title="指定單一生年"><option value="ALL" ${ST.exactYear === 'ALL' ? 'selected' : ''}>指定單年</option>${Array.from({ length: 66 }, (_, k) => 2025 - k).map((y) => `<option value="${y}" ${String(ST.exactYear) === String(y) ? 'selected' : ''}>${y}年</option>`).join('')}</select>
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="brHideOwn" ${ST.hideOwnedOrWish ? 'checked' : ''} style="width:auto">隱藏已在籍/待買</label>
    </div>`;
    mCtrl.querySelectorAll('[data-src]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.src;
      if (k === 'ALL') ST.sources.clear();
      else if (ST.sources.has(k)) ST.sources.delete(k);
      else ST.sources.add(k);
      if (ST.sources.has('BROOD') && ST.yearMin >= 1965) ST.yearMin = 1955;
      renderBreedBody(pane);
    }));
    mCtrl.querySelector('#brRegF')?.addEventListener('change', (e) => { ST.regionFilter = e.target.value; renderBreedBody(pane); });
    mCtrl.querySelector('#brTimeF')?.addEventListener('change', (e) => { ST.timeFilter = e.target.value; renderBreedBody(pane); });
    mCtrl.querySelector('#brMinK')?.addEventListener('change', (e) => { ST.minKodashi = Number(e.target.value) || 0; renderBreedBody(pane); });
    mCtrl.querySelector('#brMinSp')?.addEventListener('change', (e) => { ST.minSpeed = Number(e.target.value) || 0; renderBreedBody(pane); });
    mCtrl.querySelector('#brYMin')?.addEventListener('change', (e) => { ST.yearMin = Number(e.target.value) || 1950; renderBreedBody(pane); });
    mCtrl.querySelector('#brYMax')?.addEventListener('change', (e) => { ST.yearMax = Number(e.target.value) || 2005; renderBreedBody(pane); });
    mCtrl.querySelector('#brExactYear')?.addEventListener('change', (e) => { ST.exactYear = e.target.value; renderBreedBody(pane); });
    mCtrl.querySelector('#brHideOwn')?.addEventListener('change', (e) => { ST.hideOwnedOrWish = e.target.checked; renderBreedBody(pane); });
  } else {
    mCtrl.innerHTML = '';
  }

  const fCtrl = pane.querySelector('#brFilterCtrls');
  const isOwnedMatch = ST.pool === 'ranch_active' && sire && sire.ranchStatus === '在籍中';
  fCtrl.innerHTML = `<div class="chip-bar" style="margin-top:6px;margin-bottom:4px">
    <button class="chip ${ST.coatFilter === 'ALL' ? 'active' : ''}" data-brc="ALL">全毛色</button>
    <button class="chip ${ST.coatFilter === 'ANY_RARE' ? 'active' : ''}" data-brc="ANY_RARE">✨4大稀有毛色</button>
    ${rareCat.map((c) => `<button class="chip ${ST.coatFilter === c.key ? 'active' : ''}" data-brc="${c.key}">${c.label} +${c.bonus}%</button>`).join('')}
    <button class="chip ${ST.coatFilter === 'DARK_SHIPPU' ? 'active' : ''}" data-brc="DARK_SHIPPU">🌪️真疾風黑毛組(青/青鹿/黒鹿)</button>
  </div>
  <div class="ctl-row" style="margin-top:4px;margin-bottom:0">
    <select id="brSysF" style="width:auto"><option value="ALL" ${ST.sysFilter === 'ALL' ? 'selected' : ''}>系統不限</option><option value="NO_ST" ${ST.sysFilter === 'NO_ST' ? 'selected' : ''}>🧬排除ST黑名單</option><option value="PURE_SP" ${ST.sysFilter === 'PURE_SP' ? 'selected' : ''}>⚡僅純SP母系</option></select>
    <select id="brInbF" style="width:auto"><option value="ALL" ${ST.inbredFilter === 'ALL' ? 'selected' : ''}>近親不限</option><option value="PRESET" ${ST.inbredFilter === 'PRESET' ? 'selected' : ''}>依劇本近親</option><option value="ZERO_ONLY" ${ST.inbredFilter === 'ZERO_ONLY' ? 'selected' : ''}>嚴格0%異系</option></select>
    <select id="brExactCoat" style="width:auto" title="指定任一史實毛色 (10色)"><option value="ALL" ${ST.exactCoat === 'ALL' ? 'selected' : ''}>指定毛色(10色)</option>${ALL_10_COATS.map((c) => `<option value="${c}" ${ST.exactCoat === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
    <select id="brFacF" style="width:auto"><option value="ALL" ${ST.factorFilter === 'ALL' ? 'selected' : ''}>全因子</option><option value="DOUBLE" ${ST.factorFilter === 'DOUBLE' ? 'selected' : ''}>💎雙因子(≥2)</option>${['スピ', 'スタ', 'パワ', '瞬発', '根性', '柔軟'].map((f) => `<option value="${f}" ${ST.factorFilter === f ? 'selected' : ''}>因子:${f}</option>`).join('')}</select>
    ${ST.pool !== 'master' ? `<select id="brOwnYearF" style="width:auto" title="篩選池內母馬出生年"><option value="ALL">全生年</option>${[...new Set((APP.ranch || []).filter((h) => h.sex === '牝' && (ST.pool === 'ranch_wish' ? h.ranchStatus === '待買清單' : ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus))).map((h) => Number(h.birthYear || 0)).filter((y) => y > 1800))].sort((a, b) => b - a).map((y) => `<option value="${y}" ${String(ST.ownYearFilter) === String(y) ? 'selected' : ''}>${y}年</option>`).join('')}</select>
    <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center;color:var(--gold)"><input type="checkbox" id="brOnlyAce" ${ST.onlyAceDam ? 'checked' : ''} style="width:auto">👑僅看主力</label>` : ''}
    <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="brOnlyUt" ${ST.onlyUniqueTrait ? 'checked' : ''} style="width:auto">⭐含[固]</label>
    ${isOwnedMatch ? `<label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center;color:${ST.simCrossRegion ? 'var(--gold)' : 'var(--accent)'}"><input type="checkbox" id="brCrossReg" ${ST.simCrossRegion ? 'checked' : ''} style="width:auto">${ST.simCrossRegion ? '🔓跨區模擬中' : '🔒僅同區(' + (sire.region || 'JP') + ')'}</label>` : ''}
    <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="brIncArch" ${ST.includeArchivedSires ? 'checked' : ''} style="width:auto">含封存</label>
    <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="brSimTop10" ${ST.simTop10 ? 'checked' : ''} style="width:auto">10傑+6</label>
    <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="brSim3C" ${ST.sim3C ? 'checked' : ''} style="width:auto">父3冠</label>
    <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="brEstKj" ${ST.estKijun ? 'checked' : ''} style="width:auto">基準+2</label>
    <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="brPrefCoat" ${ST.preferRareCoat ? 'checked' : ''} style="width:auto">🌈毛色優先</label>
  </div>`;
  const bindC = (id, ev, fn) => fCtrl.querySelector(id)?.addEventListener(ev, (e) => { fn(e); renderBreedBody(pane); });
  bindC('#brSysF', 'change', (e) => { ST.sysFilter = e.target.value; });
  bindC('#brInbF', 'change', (e) => { ST.inbredFilter = e.target.value; });
  bindC('#brExactCoat', 'change', (e) => { ST.exactCoat = e.target.value; });
  fCtrl.querySelectorAll('[data-brc]').forEach((b) => b.addEventListener('click', () => { ST.coatFilter = b.dataset.brc; renderBreedBody(pane); }));
  bindC('#brFacF', 'change', (e) => { ST.factorFilter = e.target.value; });
  bindC('#brOwnYearF', 'change', (e) => { ST.ownYearFilter = e.target.value; });
  bindC('#brOnlyAce', 'change', (e) => { ST.onlyAceDam = e.target.checked; });
  bindC('#brOnlyUt', 'change', (e) => { ST.onlyUniqueTrait = e.target.checked; });
  bindC('#brCrossReg', 'change', (e) => { ST.simCrossRegion = e.target.checked; });
  bindC('#brIncArch', 'change', (e) => { ST.includeArchivedSires = e.target.checked; });
  bindC('#brSimTop10', 'change', (e) => { ST.simTop10 = e.target.checked; });
  bindC('#brSim3C', 'change', (e) => { ST.sim3C = e.target.checked; });
  bindC('#brEstKj', 'change', (e) => { ST.estKijun = e.target.checked; });
  bindC('#brPrefCoat', 'change', (e) => { ST.preferRareCoat = e.target.checked; });

  const dams = getDams(banned, ranchStatusMap);
  let rows = sire ? dams.map((d) => ({
    dam: d,
    src: classifyMasterSource(d),
    res: calcBreedingV51(sire, d, { graph, preset: APP.preset, simTop10: ST.simTop10, simTripleCrown: ST.sim3C, estKijun: ST.estKijun }, APP)
  })) : [];

  rows = rows.filter(({ res }) => {
    if (isOwnedMatch && !ST.simCrossRegion && res.regionMismatch) return false;
    if (ST.sysFilter === 'NO_ST' && res.hasBlockedST) return false;
    if (ST.sysFilter === 'PURE_SP' && res.damSysType !== 'SP') return false;
    if (ST.inbredFilter === 'ZERO_ONLY' && res.inbredPct > 0) return false;
    if (ST.inbredFilter === 'PRESET' && res.inbredPct > 0 && !res.isMiracleBlood) return false;
    return true;
  });

  rows.sort((a, b) => {
    if (ST.sortBy === 'gojuon') return compareGojuon(a.dam.nameJp, b.dam.nameJp);
    if (ST.sortBy === 'year_desc') return ((Number(b.dam.birthYear) || 0) - (Number(a.dam.birthYear) || 0)) || compareGojuon(a.dam.nameJp, b.dam.nameJp);
    if (ST.sortBy === 'year_asc') return ((Number(a.dam.birthYear) || 0) - (Number(b.dam.birthYear) || 0)) || compareGojuon(a.dam.nameJp, b.dam.nameJp);
    if (a.res.forbidden !== b.res.forbidden) return a.res.forbidden ? 1 : -1;
    if (ST.sortBy === 'composite') return b.res.compositeScore - a.res.compositeScore;
    if (ST.sortBy === 'kodashi') return (b.res.effKodashi - a.res.effKodashi) || (b.res.explosion - a.res.explosion);
    if (ST.sortBy === 'speed') return (getHorseSpeedNum(b.dam) - getHorseSpeedNum(a.dam)) || (b.res.explosion - a.res.explosion);
    const diff = b.res.explosion - a.res.explosion;
    if (ST.preferRareCoat && Math.abs(diff) <= 2 && b.res.coatEval.heatScore !== a.res.coatEval.heatScore) {
      return b.res.coatEval.heatScore - a.res.coatEval.heatScore;
    }
    return diff || (b.res.compositeScore - a.res.compositeScore);
  });

  const shown = rows.slice(0, 80);
  const sireDisp = sire ? formatHorseName(sire, { owned: sire.ranchStatus === '在籍中' }, APP).primary : '-';
  pane.querySelector('#brSummaryLine').innerHTML = sire
    ? `父馬：<strong>${escHtml(sireDisp)}</strong> (${sire.birthYear}・${sire.region || 'JP'}) ${renderAceAndGenBadgesHtml(sire, APP)} ${renderTraitTransitionHtml(sire, APP, { force: true })}｜命中 <strong>${rows.length}</strong> 匹（顯示前 80）${ST.pool === 'master' && banned.count ? `｜⛔已屏蔽封殺血脈 ${banned.count} 匹` : ''}`
    : '請先選擇種牡馬。';

  const listBox = pane.querySelector('#brResultList');
  const isOwnedPool = ST.pool === 'ranch_active';
  const minEditY = APP.editWindow === 'BEFORE_APR' ? APP.gameYear : APP.gameYear + 1;
  listBox.innerHTML = `<div class="horse-card-list">${shown.map(({ dam, src, res }, idx) => {
    const mHit = ST.pool === 'master' ? null : graph.lookupMasterExact(dam);
    const effDam = mergeHorseWithMaster(dam, mHit);
    const key = `${dam.nameJp}_${dam.birthYear}_${idx}`;
    const exp = ST.expandedKey === key;
    const sireOfDam = formatHorseName(dam.sireRaw || '-', {}, APP).primary;
    const damOfDam = dam.damRaw ? formatHorseName(dam.damRaw, {}, APP).primary : '';
    const regTag = isOwnedPool ? (dam.region || 'JP') : src.region;
    const hints = Array.isArray(res.pedHints) ? res.pedHints : [];
    const existSt = ST.pool === 'master' ? (ranchStatusMap.get(normKey(dam.nameJp)) || '') : '';
    const canEdit = Number(dam.birthYear || 0) >= minEditY;
    const willMaxBuy = Boolean(APP.editFlowMode) && !src.isBroodmareOnly && canEdit;

    return `<div class="horse-card ${isAceHorse(dam) ? 'ace-card' : ''}">
      <div class="hc-top">
        <div style="min-width:0;flex:1">
          <strong style="color:var(--accent);font-size:14px">${formatHorseNameHtml(dam, { owned: isOwnedPool, withTts: true }, APP)}</strong>
          <span class="muted" style="font-size:11.5px">(${dam.birthYear})</span>
          ${isOwnedPool && dam.ranchStatus && dam.ranchStatus !== '在籍中' ? `<span class="badge b-purple">${escHtml(dam.ranchStatus)}</span>` : ''}
          ${existSt ? `<span class="badge ${existSt === '待買清單' ? 'b-warn' : 'b-ok'}">${existSt === '待買清單' ? '🛒已待買' : '🏠已在籍'}</span>` : ''}
          ${renderAceAndGenBadgesHtml(dam, APP)} ${renderUmaBadgeHtml(dam)}
          <div class="parent-sub">父:${escHtml(sireOfDam)}${damOfDam ? ` × 母:${escHtml(damOfDam)}` : ''}</div>
        </div>
        <div class="hc-score" style="flex-direction:column;align-items:flex-end;gap:0">
          ${res.forbidden ? '<span class="badge b-danger">⛔種付不可</span>'
            : `<div style="font-size:20px;font-weight:900;line-height:1.1;color:${res.explosion >= 22 ? 'var(--gold)' : res.explosion >= 15 ? 'var(--green)' : 'var(--accent)'}">${res.explosion}</div><div class="muted" style="font-size:10.5px">綜:${res.compositeScore}</div>`}
        </div>
      </div>

      <div class="hc-meta">
        <span class="badge b-sp">${regTag}</span>
        ${res.regionMismatch ? '<span class="badge b-warn">🌐異區須移籍</span>' : ''}
        <span class="badge ${res.damSysType === 'ST' ? 'b-st' : 'b-sp'}">${escHtml(res.damSysName)}(${res.damSysType})</span>
        ${renderOffspringTraitBadgeHtml(sire, dam, APP)}
        <span class="badge b-ok">仔:${res.effKodashi}</span>
        <span class="muted" style="font-size:11px">近親:${res.inbredPct}%</span>
        ${renderCoatBadgesHtml(effDam.coat, true, APP, effDam)}
        ${ST.pool === 'master' ? `<span class="badge ${src.isBroodmareOnly ? 'b-warn' : src.isSuperHorse ? 'b-ace' : 'b-purple'}">${src.isBroodmareOnly ? `🔒純繁殖(直購${src.directBuyYear})` : (src.isSuperHorse ? '⚡超級馬SH' : `🏇${src.region}競賽`)}</span>` : ''}
        ${hints.map((ht) => `<span class="badge b-muted" title="V5.3 誠實血統完整度註記">ℹ️ ${escHtml(ht)}</span>`).join('')}
      </div>
      ${renderHorseCapabilityBlockHtml(effDam)}

      <div style="font-size:11.5px;color:#cbd5e1;line-height:1.4">${res.breakdown.join(' ・ ') || '基礎配對'}</div>
      ${res.adviceBadges.length ? `<div style="margin-top:3px;display:flex;flex-wrap:wrap;gap:4px">${res.adviceBadges.map((a) => `<span class="badge b-ok">${escHtml(a)}</span>`).join('')}</div>` : ''}
      ${res.warnings.map((w) => `<div style="color:var(--red);font-size:11px;margin-top:2px">${escHtml(w)}</div>`).join('')}
      ${res.coatEval.notes.map((n) => `<div style="color:var(--gold);font-size:11px;margin-top:2px">${escHtml(n)}</div>`).join('')}

      <div class="hc-actions">
        <button class="btn sm br-exp" data-k="${escHtml(key)}">${exp ? '▲ 收合' : '🧬 血統'}</button>
        ${ST.pool === 'master' ? `<button class="btn sm success br-add-wish" data-ri="${idx}">＋ 待買</button><button class="btn sm gold br-buy-direct" data-ri="${idx}">✅ 確定買入${willMaxBuy ? '(79/S+)' : '(原能力)'}</button>` : ''}
      </div>
      ${exp ? renderPedigreeTreeHtml(dam, APP, { showGen4: Boolean(ST.gen4Map[key]), treeId: key }) : ''}
    </div>`;
  }).join('') || (ST.pool === 'master' ? '<div class="card muted">查無符合條件母馬（可放寬生年範圍、仔出/SP門檻或系統篩選）。</div>' : '<div class="card muted">查無符合條件母馬（若開啟同區鎖定，可勾選「🔓跨區模擬」檢視他區母馬）。</div>')}</div>`;

  listBox.querySelectorAll('.br-exp').forEach((el) => el.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('.tts-btn, .tts-karaoke')) return;
    ST.expandedKey = ST.expandedKey === el.dataset.k ? '' : el.dataset.k; renderBreedBody(pane);
  }));
  listBox.querySelectorAll('.ped-toggle-g4').forEach((b) => b.addEventListener('click', () => {
    ST.gen4Map[b.dataset.tid] = !ST.gen4Map[b.dataset.tid]; renderBreedBody(pane);
  }));

  const saveFromMaster = async (idx, isDirectBuy) => {
    const item = shown[idx];
    if (!item) return;
    const dam = item.dam, src = item.src;
    const canEdit = Number(dam.birthYear) >= minEditY;
    const applyMax = isDirectBuy && Boolean(APP.editFlowMode) && !src.isBroodmareOnly && canEdit;
    const status = isDirectBuy ? (src.isBroodmareOnly ? '在籍中' : '幼駒') : '待買清單';
    const hexPatch = buildMasterHexPayload(dam, applyMax);
    const estDist = (!Number(dam.minDist) || !Number(dam.maxDist)) ? estimateDistRangeFromStamina(dam.stamina) : null;
    const payload = Object.assign({
      nameJp: dam.nameJp, birthYear: Number(dam.birthYear) || APP.gameYear, sex: '牝',
      sireRaw: dam.sireRaw || '', damRaw: dam.damRaw || '', subOutput: Number(dam.subOutput) || 0,
      shun: Number(dam.shun) || 0, ji: Number(dam.ji) || 0, sho: Number(dam.sho) || 0,
      factorsRaw: Array.isArray(dam.factors) ? dam.factors.join(' ') : '',
      ranchStatus: status, editLocation: !APP.editFlowMode ? '史實無改' : (src.isBroodmareOnly ? '繁殖牝馬Edit' : '競走馬Edit'),
      region: src.region || inferRegionFromCountry(dam.birthCountry || dam.country),
      turf: dam.turf || '', dirt: dam.dirt || '',
      minDist: Number(dam.minDist) || (estDist ? estDist.minDist : 0),
      maxDist: Number(dam.maxDist) || (estDist ? estDist.maxDist : 0),
      growth: dam.growth || '',
      temper: normalizeTemper(dam.temper || ''), runningStyle: normalizeRunningStyle(dam.runningStyle || ''),
      uniqueTrait: dam.uniqueTrait || '', coat: normalizeCoatName(dam.coat, dam),
      note: isDirectBuy ? 'V5.4.3選妃直接買入' : 'V5.4.3選妃加入待買'
    }, hexPatch);
    try {
      const r = await gasCall('upsertRanchHorse', { horse: payload });
      if (r.ranch) APP.ranch = r.ranch;
      invalidateGraph(); APP.emit('ranch');
      toast(`✅ ${isDirectBuy ? '已買入' : '已加入待買'}：${dam.nameJp} (${payload.region}${applyMax ? '・自動 SP 79/全S+' : '・保留原能力'})`);
    } catch (err) { toast('❌ ' + err.message); }
  };

  listBox.querySelectorAll('.br-add-wish').forEach((b) => b.addEventListener('click', () => saveFromMaster(Number(b.dataset.ri), false)));
  listBox.querySelectorAll('.br-buy-direct').forEach((b) => b.addEventListener('click', () => saveFromMaster(Number(b.dataset.ri), true)));
}

export function renderRanch() {
  const pane = document.getElementById('pane-ranch');
  if (!pane) return;
  if (!_shellMounted) mountRanchShell(pane);
  renderBreedBody(pane);
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'master', 'ranch', 'systems', 'preset', 'time', 'lang', 'editMode', 'tab:ranch'].includes(reason)) renderRanch();
});
