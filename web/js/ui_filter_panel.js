/**
 * WP10 2026 V6.0 — 共用 3 層多重排序列、PS5 風格絞り込み面板（含仔出上下限區間 0~10）、
 * 三合一祖先系統目標選擇器、入種馬庫雙軌快篩、🔮模擬未來確立、5階印記(★◎◯▲△)與 2–3 匹 PK 比較
 */

import { APP, gasCall, toast, openModalWithHistory, closeTopModal } from './api.js';
import {
  escHtml, normKey, ALL_10_COATS, getOutcrossSiresList, getRareCoatCatalog,
  parseCoatInfo, renderCoatBadgesHtml, formatHorseName, formatHorseNameHtml,
  buildGraphIndex, invalidateGraph, renderUmaBadgeHtml
} from './engine_graph.js';
import { countAbilityFactors, mergeHorseWithMaster } from './engine_params.js';
import {
  TRACK_COMBOS, DIST_CATEGORIES, SORT_FIELD_DEFS, SORT_PRESETS,
  getHorseMark, saveLocalMark, setMarkTagInNote, calcFit3Total,
  classifyTrackCombo, classifyDistCategory, calcHorseRareMetrics,
  calcRigidGeneScore, calcRelativeAge, classifyPurchaseWindow,
  matchAncestorOrSystem, isFutureStallionCandidate, saveSortSpec,
  hasIntakeRangeFilter, matchIntakeYearRange
} from './engine_filter_sort.js';
import { renderHorseCapabilityBlockHtml } from './ui_specs.js';
import { stageMarkChange } from './engine_stage.js';

const CORE_ABILITY_FACTORS = ['スピ', 'スタ', 'パワ', '瞬発', '根性', '柔軟'];

export function createDefaultPs5Filter() {
  return {
    sexM: true, sexF: true,
    sources: new Set(),
    ageChips: new Set(),
    marks: new Set(),
    minKodashi: 0,
    maxKodashi: null,
    minFit3: 0,
    onlyUnique: false,
    factorMin: 'ALL',
    factorKeys: new Set(),
    coatQuick: 'ALL',
    exactCoat: 'ALL',
    tracks: new Set(),
    dists: new Set(),
    sysTraits: new Set(),
    popMode: 'ALL',
    popRegion: 'AUTO',
    ancTarget: '',
    ancMode: 'sire',
    studFilter: 'ALL',
    expBands: new Set(),
    nicksTiers: new Set(),
    inbModes: new Set(),
    maxDanger: 'ALL',
    simEstSires: [],
    intakeMin: null, intakeMax: null, intakeIncludeUnknown: false
  };
}

export function resetPs5Filter(f) {
  f.sexM = true; f.sexF = true;
  f.sources.clear(); f.ageChips.clear(); f.marks.clear();
  f.minKodashi = 0; f.maxKodashi = null; f.minFit3 = 0; f.onlyUnique = false;
  f.factorMin = 'ALL'; f.factorKeys.clear();
  f.coatQuick = 'ALL'; f.exactCoat = 'ALL';
  f.tracks.clear(); f.dists.clear();
  f.sysTraits.clear(); f.popMode = 'ALL'; f.popRegion = 'AUTO';
  f.ancTarget = ''; f.ancMode = 'sire'; f.studFilter = 'ALL';
  f.expBands.clear(); f.nicksTiers.clear(); f.inbModes.clear(); f.maxDanger = 'ALL';
  f.intakeMin = null; f.intakeMax = null; f.intakeIncludeUnknown = false;
}

export function countActivePs5Filters(f, isBreed = false) {
  let c = 0;
  if (!f.sexM || !f.sexF) c++;
  if (f.sources.size) c++;
  if (f.ageChips.size) c++;
  if (f.marks.size) c++;
  if (f.minKodashi > 0 || (f.maxKodashi !== null && f.maxKodashi !== undefined)) c++;
  if (f.minFit3 > 0) c++;
  if (f.onlyUnique) c++;
  if (f.factorMin !== 'ALL') c++;
  if (f.factorKeys.size) c++;
  if (f.coatQuick !== 'ALL' || f.exactCoat !== 'ALL') c++;
  if (f.tracks.size) c++;
  if (f.dists.size) c++;
  if (f.sysTraits.size) c++;
  if (f.popMode !== 'ALL') c++;
  if (f.ancTarget.trim()) c++;
  if (f.studFilter !== 'ALL') c++;
  if (hasIntakeRangeFilter(f)) c++;
  if (isBreed) {
    if (f.expBands.size) c++;
    if (f.nicksTiers.size) c++;
    if (f.inbModes.size) c++;
    if (f.maxDanger !== 'ALL') c++;
    if (f.simEstSires.length) c++;
  }
  return c;
}

export function matchHorsePs5Filter(h, f, ctxObj = {}) {
  const { graph, offspringIdx, localMarks, gameYear, editWindow, appCtx } = ctxObj;
  const ctx = appCtx || APP;
  const gy = Number(gameYear || ctx.gameYear) || 1972;
  const ew = editWindow || ctx.editWindow;

  if (!f.sexM && h.sex === '牡') return false;
  if (!f.sexF && h.sex === '牝') return false;

  const pw = classifyPurchaseWindow(h, gy, ew);
  if (f.sources.size > 0 && !f.sources.has(pw.src.sourceKey)) return false;

  if (f.ageChips.size > 0) {
    const age = pw.age;
    const hitAge = [...f.ageChips].some((ck) => {
      if (age === null) return false;
      if (ck === '-2') return age <= -2;
      if (ck === '-1') return age === -1;
      if (ck === '0') return age === 0;
      if (ck === '1') return age === 1;
      if (ck === '2+') return age >= 2;
      return false;
    });
    if (!hitAge) return false;
  }

  if (f.marks.size > 0 && !f.marks.has(getHorseMark(h, localMarks))) return false;
  const kdVal = Number(h.subOutput || 0);
  if (f.minKodashi > 0 && kdVal < f.minKodashi) return false;
  if (f.maxKodashi !== null && f.maxKodashi !== undefined && kdVal > Number(f.maxKodashi)) return false;
  if (f.minFit3 > 0 && calcFit3Total(h) < f.minFit3) return false;
  if (f.onlyUnique && !String(h.uniqueTrait || '').includes('[固]')) return false;

  const facCnt = countAbilityFactors(h);
  if (f.factorMin === '1+' && facCnt < 1) return false;
  if (f.factorMin === '2+' && facCnt <= 1) return false;
  if (f.factorKeys.size > 0) {
    const ft = Array.isArray(h.factors) ? h.factors.join(' ') : String(h.factorsRaw || '');
    if (![...f.factorKeys].some((fk) => ft.includes(fk))) return false;
  }

  if (f.coatQuick !== 'ALL' || f.exactCoat !== 'ALL') {
    const ci = parseCoatInfo(h.coat, ctx, h);
    if (f.exactCoat !== 'ALL' && ci.baseCoat !== f.exactCoat) return false;
    if (f.coatQuick === 'ANY_RARE' && !ci.isRare) return false;
    else if (f.coatQuick === 'DARK_SHIPPU' && !ci.isDarkShippu) return false;
    else if (!['ALL', 'ANY_RARE', 'DARK_SHIPPU'].includes(f.coatQuick) && !ci.hits.some((x) => x.key === f.coatQuick)) return false;
  }

  if (f.tracks.size > 0 && !f.tracks.has(classifyTrackCombo(h))) return false;
  if (f.dists.size > 0 && !f.dists.has(classifyDistCategory(h))) return false;

  if (f.sysTraits.size > 0 && graph) {
    const sys = graph.getSysOfHorse(h);
    const st = sys ? (sys.sysType || '無') : '無';
    if (!f.sysTraits.has((st === 'SP' || st === 'ST') ? st : 'NONE')) return false;
  }

  if (f.popMode !== 'ALL' && graph) {
    const rm = calcHorseRareMetrics(h, graph, f.popRegion);
    if (f.popMode === 'RARE' && !rm.isRare) return false;
    if (f.popMode === 'DAM_ALL_RARE' && !rm.damLineAllRare) return false;
    if (f.popMode === 'POPULAR' && !rm.isPopular) return false;
    if (f.popMode === 'NORMAL' && (rm.isRare || rm.isPopular || !rm.pctKnown)) return false;
  }

  if (f.ancTarget && f.ancTarget.trim() && graph) {
    if (!matchAncestorOrSystem(h, { target: f.ancTarget.trim(), mode: f.ancMode }, graph)) return false;
  }

  if (hasIntakeRangeFilter(f)) {
    const mHit = graph && typeof graph.lookupMasterExact === 'function' ? graph.lookupMasterExact(h) : null;
    if (!matchIntakeYearRange(h, f, mHit)) return false;
  }
  if (f.studFilter !== 'ALL') {
    if (h.sex !== '牡') return false;
    const stInfo = isFutureStallionCandidate(h, offspringIdx, gy, ew);
    if (f.studFilter === 'HIST_STUD' && !stInfo.isHistoricalStud) return false;
    if (f.studFilter === 'HIST_OR_EDIT_STUD' && !stInfo.isHistoricalStud && !stInfo.isEditableStud) return false;
  }
  return true;
}

export function matchBreedResPs5Filter(res, f) {
  if (!res) return true;
  if (f.expBands.size > 0) {
    const ex = Number(res.explosion);
    const ok = [...f.expBands].some((b) => (b === '29+' ? ex >= 29 : b === '22-28' ? (ex >= 22 && ex <= 28) : b === '15-21' ? (ex >= 15 && ex <= 21) : b === '8-14' ? (ex >= 8 && ex <= 14) : ex < 8));
    if (!ok) return false;
  }
  if (f.nicksTiers.size > 0) {
    const t = res.nicksTier === 'SECONDARY' ? 'SINGLE' : (res.nicksTier || 'NONE');
    if (!f.nicksTiers.has(t)) return false;
  }
  if (f.inbModes.size > 0) {
    const ok = [...f.inbModes].some((m) => (m === 'ZERO' ? res.inbredPct === 0 : m === '3x4' ? Boolean(res.has3x4) : m === '4x3' ? Boolean(res.has4x3) : m === '4x4x4' ? Boolean(res.has4x4x4) : m === 'FULL_SIB' ? Boolean(res.hasFullSiblingInbreed) : res.inbredPct > 0));
    if (!ok) return false;
  }
  if (f.maxDanger !== 'ALL') {
    const d = Number(res.inbredDanger || 0);
    if (f.maxDanger === '0' && d !== 0) return false;
    if (f.maxDanger === '2' && d > 2) return false;
    if (f.maxDanger === '4' && d > 4) return false;
    if (f.maxDanger === '7+' && d < 7) return false;
  }
  return true;
}

export function renderSort3BarHtml(scope, levels, isBreed = false) {
  const fields = SORT_FIELD_DEFS.filter((d) => isBreed || !d.breedOnly);
  const presetKeys = isBreed
    ? ['breed_fit3', 'edit_gem', 'rare_hunt', 'age_sex_kodashi', 'mark_first']
    : ['edit_gem', 'age_sex_kodashi', 'rare_hunt', 'mark_first', 'ps5_edit'];
  const lv = [levels[0] || { key: isBreed ? 'explosion' : 'rigid', dir: 'desc' }, levels[1] || { key: 'none', dir: 'desc' }, levels[2] || { key: 'none', dir: 'desc' }];

  return `<div class="sort3-bar" data-sort-scope="${escHtml(scope)}">
    <span class="filter-lbl">🔢 多重排序：</span>
    ${[0, 1, 2].map((i) => `<span class="sort3-slot">
      <span class="muted" style="font-size:10.5px">${i + 1}.</span>
      <select class="s3-key" data-si="${i}">
        ${i > 0 ? `<option value="none" ${lv[i].key === 'none' ? 'selected' : ''}>(無)</option>` : ''}
        ${fields.map((fd) => `<option value="${fd.key}" ${lv[i].key === fd.key ? 'selected' : ''}>${escHtml(fd.label)}</option>`).join('')}
      </select>
      <button type="button" class="btn sm s3-dir" data-si="${i}" title="切換升冪/降冪">${lv[i].dir === 'asc' ? '↑' : '↓'}</button>
    </span>`).join('')}
    <span class="muted" style="font-size:10.5px;margin-left:4px">快捷：</span>
    ${presetKeys.map((pk) => `<button type="button" class="chip sm s3-preset" data-pk="${pk}">${escHtml(SORT_PRESETS[pk].label)}</button>`).join('')}
  </div>`;
}

export function bindSort3Bar(container, scope, levels, onChanged) {
  container.querySelectorAll('.s3-key').forEach((sel) => sel.addEventListener('change', () => {
    const i = Number(sel.dataset.si), k = sel.value, def = SORT_FIELD_DEFS.find((d) => d.key === k);
    levels[i] = { key: k, dir: def ? def.defaultDir : 'desc' };
    saveSortSpec(scope, levels); onChanged();
  }));
  container.querySelectorAll('.s3-dir').forEach((btn) => btn.addEventListener('click', () => {
    const i = Number(btn.dataset.si);
    if (!levels[i]) levels[i] = { key: 'none', dir: 'desc' };
    levels[i].dir = levels[i].dir === 'asc' ? 'desc' : 'asc';
    saveSortSpec(scope, levels); onChanged();
  }));
  container.querySelectorAll('.s3-preset').forEach((btn) => btn.addEventListener('click', () => {
    const pr = SORT_PRESETS[btn.dataset.pk]; if (!pr) return;
    pr.levels.forEach((x, idx) => { levels[idx] = Object.assign({}, x); });
    saveSortSpec(scope, levels); onChanged();
  }));
}

export function renderPs5PanelHtml(f, opts = {}) {
  const isBreed = Boolean(opts.isBreed), hideSex = Boolean(opts.hideSex);
  const gy = Number((opts && opts.gameYear) || APP.gameYear) || 1972;
  const inLo = f.intakeMin != null ? Number(f.intakeMin) : null, inHi = f.intakeMax != null ? Number(f.intakeMax) : null;
  const rareCat = getRareCoatCatalog(APP);
  const outSires = getOutcrossSiresList(APP);
  const ownSires = (APP.ranch || []).filter((h) => h.sex === '牡' && h.ranchStatus === '在籍中');
  const wishSires = (APP.ranch || []).filter((h) => h.sex === '牡' && ['待買清單', '🌟未來副系種馬'].includes(h.ranchStatus));
  const systems = (APP.systems || []).filter((s) => s && s.jp);
  const simQuickNames = ['ヘイロー', 'セクレタリアト', ...outSires.map((o) => o.name)].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 8);
  const pill = (cls, attr, val, lbl, active, ttl = '') => `<button type="button" class="ps5-pill ${active ? cls : ''}" ${attr}="${escHtml(val)}"${ttl ? ` title="${escHtml(ttl)}"` : ''}>${lbl}</button>`;
  const noMaxKd = f.maxKodashi === null || f.maxKodashi === undefined;
  const kdMinOpts = `<option value="0" ${Number(f.minKodashi || 0) === 0 ? 'selected' : ''}>下限:不限</option>`
    + Array.from({ length: 10 }, (_, idx) => idx + 1).map((v) => `<option value="${v}" ${Number(f.minKodashi) === v ? 'selected' : ''}>≥${v}</option>`).join('');
  const kdMaxOpts = `<option value="" ${noMaxKd ? 'selected' : ''}>上限:不限</option>`
    + Array.from({ length: 11 }, (_, v) => `<option value="${v}" ${!noMaxKd && Number(f.maxKodashi) === v ? 'selected' : ''}>≤${v}</option>`).join('');

  return `<div class="ps5-panel">
    ${isBreed ? `
    <div class="ps5-row">
      <div class="ps5-lbl">爆発力</div>
      <div class="ps5-pills">
        ${[['29+', '29以上'], ['22-28', '28~22'], ['15-21', '21~15'], ['8-14', '14~8'], ['<8', '8未満']].map(([k, l]) => pill('active-red', 'data-pexp', k, l, f.expBands.has(k))).join('')}
      </div>
    </div>
    <div class="ps5-row">
      <div class="ps5-lbl">ニックス</div>
      <div class="ps5-pills">
        ${[['FOURTH', 'フォース(+8)'], ['TRIPLE', 'トリプル(+6)'], ['DOUBLE', 'ダブル(+4)'], ['SINGLE', 'シングル(+2)'], ['NONE', 'なし']].map(([k, l]) => pill('active', 'data-pnick', k, l, f.nicksTiers.has(k))).join('')}
      </div>
    </div>
    <div class="ps5-row">
      <div class="ps5-lbl">インブリード</div>
      <div class="ps5-pills">
        ${[['ZERO', '0%完全異系'], ['3x4', '✨奇跡3×4'], ['4x3', '✨奇跡4×3'], ['4x4x4', '✨奇跡4×4×4'], ['FULL_SIB', '🧬全きょうだい'], ['HAS_INB', '近親あり']].map(([k, l]) => pill('active', 'data-pinb', k, l, f.inbModes.has(k))).join('')}
        <span class="muted" style="font-size:11px;margin-left:4px">危険度:</span>
        ${[['ALL', '不限'], ['0', '0'], ['2', '≤2'], ['4', '≤4'], ['7+', '7以上']].map(([k, l]) => pill('active-red', 'data-pdang', k, l, f.maxDanger === k)).join('')}
      </div>
    </div>
    <div class="ps5-row">
      <div class="ps5-lbl">🔮模擬確立</div>
      <div class="ps5-pills">
        <span class="muted" style="font-size:10.5px">假設已確立(SP+雙因子)：</span>
        ${simQuickNames.map((nm) => pill('active-blue', 'data-psimest', nm, `⚡${escHtml(nm)}`, f.simEstSires.includes(nm))).join('')}
        ${f.simEstSires.filter((x) => !simQuickNames.includes(x)).map((nm) => pill('active-blue', 'data-psimest', nm, `⚡${escHtml(nm)} ✕`, true)).join('')}
        <input type="text" class="ps5-sim-custom" value="" placeholder="＋自訂副系按Enter" style="width:125px;padding:2px 6px;font-size:11px">
      </div>
    </div>` : ''}

    <div class="ps5-row">
      <div class="ps5-lbl">性別＆來源</div>
      <div class="ps5-pills">
        ${!hideSex ? `<label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center;cursor:pointer"><input type="checkbox" class="ps5-sexm" ${f.sexM ? 'checked' : ''} style="width:auto">牡</label>
        <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center;cursor:pointer;margin-right:4px"><input type="checkbox" class="ps5-sexf" ${f.sexF ? 'checked' : ''} style="width:auto">牝</label>` : ''}
        ${[['BROOD', '🔒純繁殖(不參賽・退隔年入庫)'], ['JP_RACE', '🏇日本競技'], ['OVERSEAS_RACE', '🌍海外競技'], ['SH', '⚡SH超級馬']].map(([k, l]) => pill('active-blue', 'data-psrc', k, l, f.sources.has(k))).join('')}
      </div>
    </div>

    <div class="ps5-row">
      <div class="ps5-lbl">📥入庫區間</div>
      <div class="ps5-pills">
        <input type="number" class="ps5-inmin" value="${f.intakeMin ?? ''}" min="1900" max="2060" placeholder="起" style="width:66px;padding:2px 4px;font-size:11px" title="精準入庫年起(競退年+1)">
        <span class="muted">～</span>
        <input type="number" class="ps5-inmax" value="${f.intakeMax ?? ''}" min="1900" max="2060" placeholder="迄" style="width:66px;padding:2px 4px;font-size:11px" title="精準入庫年迄(競退年+1)">
        <label style="font-size:11px;display:inline-flex;gap:3px;align-items:center;cursor:pointer"><input type="checkbox" class="ps5-inunk" ${f.intakeIncludeUnknown ? 'checked' : ''} style="width:auto">含未詳</label>
        ${hasIntakeRangeFilter(f) ? '<button type="button" class="btn sm ps5-inclr" style="padding:1px 5px;font-size:10.5px">✕</button>' : ''}
        ${pill('active-blue', 'data-inpre', 'PAST', `已入庫(≤${gy})`, inLo === null && inHi === gy)}
        ${pill('active', 'data-inpre', 'NOW', `今年新入庫(${gy})`, inLo === gy && inHi === gy)}
        ${pill('active-blue', 'data-inpre', 'FUT3', `未來1~3年(${gy + 1}~${gy + 3})`, inLo === gy + 1 && inHi === gy + 3)}
      </div>
    </div>
    <div class="ps5-row">
      <div class="ps5-lbl">🐎入種馬庫</div>
      <div class="ps5-pills">
        ${[['ALL', '不限'], ['HIST_STUD', '🐎史實必入種馬庫(繁退>0或有後代)'], ['HIST_OR_EDIT_STUD', '✏️含可Edit自推種馬(含-1歲公馬)']].map(([k, l]) => pill('active', 'data-pstud', k, l, f.studFilter === k)).join('')}
      </div>
    </div>

    <div class="ps5-row">
      <div class="ps5-lbl">剛性＆因子</div>
      <div class="ps5-pills">
        <span class="muted" style="font-size:11px">仔出:</span>
        ${[0, 6, 7, 8].map((k) => pill('active', 'data-pkod', String(k), k === 0 ? '不限' : `≥${k}`, Number(f.minKodashi || 0) === k && noMaxKd)).join('')}
        <select class="ps5-kdmin" style="width:auto;padding:2px 5px;font-size:11px" title="仔出下限">${kdMinOpts}</select>
        <span class="muted" style="font-size:11px">～</span>
        <select class="ps5-kdmax" style="width:auto;padding:2px 5px;font-size:11px" title="仔出上限">${kdMaxOpts}</select>
        <span class="muted" style="font-size:11px;margin-left:3px">瞬消持:</span>
        ${[0, 18, 22].map((k) => pill('active', 'data-pfit3', String(k), k === 0 ? '不限' : `≥${k}`, f.minFit3 === k)).join('')}
        ${pill('active', 'data-puniq', '1', '⭐含[固]', f.onlyUnique)}
        ${[['ALL', '因子不限', ''], ['2+', '💎雙因子(≥2)', '能力因子數 > 1'], ['1+', '有因子(≥1)', '能力因子數 ≥ 1']].map(([k, l, t]) => pill('active-blue', 'data-pfmin', k, l, f.factorMin === k, t)).join('')}
        ${CORE_ABILITY_FACTORS.map((fk) => pill('active', 'data-pfkey', fk, fk, f.factorKeys.has(fk))).join('')}
        <span class="muted" style="font-size:11px;margin-left:3px">印:</span>
        ${['★', '◎', '◯', '▲', '△'].map((m) => pill('active', 'data-pmark', m, m, f.marks.has(m))).join('')}
      </div>
    </div>

    <div class="ps5-row">
      <div class="ps5-lbl">馬場＆距離</div>
      <div class="ps5-pills">
        ${TRACK_COMBOS.map((t) => pill('active', 'data-ptrk', t, t, f.tracks.has(t))).join('')}
        <span class="muted" style="font-size:11px;margin:0 2px">|</span>
        ${DIST_CATEGORIES.map((d) => pill('active-blue', 'data-pdist', d, d, f.dists.has(d))).join('')}
      </div>
    </div>

    <div class="ps5-row">
      <div class="ps5-lbl">特性＆零細</div>
      <div class="ps5-pills">
        ${[['SP', 'SP系'], ['ST', 'ST系'], ['NONE', '無特性']].map(([k, l]) => pill('active', 'data-psys', k, l, f.sysTraits.has(k))).join('')}
        <span class="muted" style="font-size:11px;margin-left:4px">流行/零細:</span>
        ${[['ALL', '不限'], ['RARE', '🧬零細(<2%)'], ['DAM_ALL_RARE', '🔥母系全零細'], ['POPULAR', '流行(≥10%)'], ['NORMAL', '一般']].map(([k, l]) => pill('active', 'data-ppop', k, l, f.popMode === k)).join('')}
        <select class="ps5-popreg" style="width:auto;padding:2px 5px;font-size:11px" title="零細判定區域">
          ${[['AUTO', '依馬區'], ['JP', 'JP區'], ['US', 'US區'], ['EU', 'EU區'], ['WORLD', '世界']].map(([k, l]) => `<option value="${k}" ${f.popRegion === k ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
        <select class="ps5-coatq" style="width:auto;padding:2px 5px;font-size:11px" title="毛色快篩">
          <option value="ALL" ${f.coatQuick === 'ALL' ? 'selected' : ''}>毛色:不限</option>
          <option value="ANY_RARE" ${f.coatQuick === 'ANY_RARE' ? 'selected' : ''}>✨4大稀有毛色</option>
          ${rareCat.map((c) => `<option value="${c.key}" ${f.coatQuick === c.key ? 'selected' : ''}>${c.label} +${c.bonus}%</option>`).join('')}
          <option value="DARK_SHIPPU" ${f.coatQuick === 'DARK_SHIPPU' ? 'selected' : ''}>🌪️真疾風黑毛組</option>
        </select>
        <select class="ps5-excoat" style="width:auto;padding:2px 5px;font-size:11px" title="指定10色">
          <option value="ALL" ${f.exactCoat === 'ALL' ? 'selected' : ''}>指定10色</option>
          ${ALL_10_COATS.map((c) => `<option value="${c}" ${f.exactCoat === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
      </div>
    </div>

    <div class="ps5-row">
      <div class="ps5-lbl">🧬祖先後代</div>
      <div class="ps5-pills">
        <select class="ps5-anc-quick" style="width:auto;max-width:170px;padding:2px 5px;font-size:11px" title="① 快選自家種馬／08副系／待買公馬">
          <option value="">① 快選種馬/副系...</option>
          ${outSires.length ? `<optgroup label="🌟 08表未來副系">${outSires.map((o) => `<option value="${escHtml(o.name)}" ${f.ancTarget === o.name && f.ancMode !== 'system' ? 'selected' : ''}>🌟 ${escHtml(o.name)} (${o.trait}/${o.region})</option>`).join('')}</optgroup>` : ''}
          ${ownSires.length ? `<optgroup label="🏠 自家在籍種馬 (${ownSires.length})">${ownSires.map((s) => `<option value="${escHtml(s.nameJp)}" ${f.ancTarget === s.nameJp && f.ancMode !== 'system' ? 'selected' : ''}>🏠 ${escHtml(s.nameJp)} (${s.birthYear})</option>`).join('')}</optgroup>` : ''}
          ${wishSires.length ? `<optgroup label="🛒 待買公馬 (${wishSires.length})">${wishSires.map((s) => `<option value="${escHtml(s.nameJp)}" ${f.ancTarget === s.nameJp && f.ancMode !== 'system' ? 'selected' : ''}>🛒 ${escHtml(s.nameJp)} (${s.birthYear})</option>`).join('')}</optgroup>` : ''}
        </select>
        <select class="ps5-sys-quick" style="width:auto;max-width:160px;padding:2px 5px;font-size:11px" title="② 直接選 02 表任一子／親系統">
          <option value="">② 選02表系統...</option>
          ${systems.map((s) => `<option value="${escHtml(s.jp)}" ${f.ancMode === 'system' && f.ancTarget === s.jp ? 'selected' : ''}>${escHtml(s.jp)} (${s.kind}/${s.sysType})</option>`).join('')}
        </select>
        <input type="text" class="ps5-ancinp" value="${escHtml(f.ancTarget)}" placeholder="③ 自由輸入日/英文馬名..." style="width:165px;padding:2px 6px;font-size:11.5px">
        ${f.ancTarget ? '<button type="button" class="btn sm danger ps5-ancclear" title="清除目標">✕</button>' : ''}
        <span class="muted" style="font-size:10.5px;margin-left:2px">範圍:</span>
        ${[['sire', '直仔/直女(父=目標)'], ['bms', '母父直孫(母父=目標)'], ['any3', '3代內全後代'], ['system', '所屬系統']].map(([k, l]) => pill('active-blue', 'data-pancm', k, l, f.ancMode === k)).join('')}
      </div>
    </div>
  </div>`;
}

export function bindPs5Panel(container, f, onChanged) {
  const togSet = (set, val) => { if (set.has(val)) set.delete(val); else set.add(val); onChanged(); };
  container.querySelector('.ps5-sexm')?.addEventListener('change', (e) => { f.sexM = e.target.checked; onChanged(); });
  container.querySelector('.ps5-sexf')?.addEventListener('change', (e) => { f.sexF = e.target.checked; onChanged(); });
  container.querySelectorAll('[data-psrc]').forEach((b) => b.addEventListener('click', () => togSet(f.sources, b.dataset.psrc)));
  bindIntakeInputs_(container, f, '.ps5-inmin', '.ps5-inmax', '.ps5-inunk', '.ps5-inclr', onChanged);
  container.querySelectorAll('[data-inpre]').forEach((b) => b.addEventListener('click', () => {
    const g = Number(APP.gameYear) || 1972, pk = b.dataset.inpre;
    const [tLo, tHi] = pk === 'PAST' ? [null, g] : (pk === 'NOW' ? [g, g] : [g + 1, g + 3]);
    const same = (f.intakeMin ?? null) === tLo && (f.intakeMax ?? null) === tHi;
    f.intakeMin = same ? null : tLo; f.intakeMax = same ? null : tHi;
    onChanged();
  }));
  container.querySelectorAll('[data-pstud]').forEach((b) => b.addEventListener('click', () => { f.studFilter = b.dataset.pstud; onChanged(); }));
  container.querySelectorAll('[data-pkod]').forEach((b) => b.addEventListener('click', () => {
    f.minKodashi = Number(b.dataset.pkod) || 0;
    f.maxKodashi = null;
    onChanged();
  }));
  container.querySelector('.ps5-kdmin')?.addEventListener('change', (e) => {
    const v = Number(e.target.value) || 0;
    f.minKodashi = v;
    if (f.maxKodashi !== null && f.maxKodashi !== undefined && v > Number(f.maxKodashi)) f.maxKodashi = v;
    onChanged();
  });
  container.querySelector('.ps5-kdmax')?.addEventListener('change', (e) => {
    const raw = e.target.value;
    if (raw === '') { f.maxKodashi = null; }
    else {
      const v = Number(raw);
      f.maxKodashi = isNaN(v) ? null : v;
      if (f.maxKodashi !== null && Number(f.minKodashi || 0) > f.maxKodashi) f.minKodashi = f.maxKodashi;
    }
    onChanged();
  });
  container.querySelectorAll('[data-pfit3]').forEach((b) => b.addEventListener('click', () => { f.minFit3 = Number(b.dataset.pfit3) || 0; onChanged(); }));
  container.querySelectorAll('[data-puniq]').forEach((b) => b.addEventListener('click', () => { f.onlyUnique = !f.onlyUnique; onChanged(); }));
  container.querySelectorAll('[data-pfmin]').forEach((b) => b.addEventListener('click', () => { f.factorMin = b.dataset.pfmin; onChanged(); }));
  container.querySelectorAll('[data-pfkey]').forEach((b) => b.addEventListener('click', () => togSet(f.factorKeys, b.dataset.pfkey)));
  container.querySelectorAll('[data-pmark]').forEach((b) => b.addEventListener('click', () => togSet(f.marks, b.dataset.pmark)));
  container.querySelectorAll('[data-ptrk]').forEach((b) => b.addEventListener('click', () => togSet(f.tracks, b.dataset.ptrk)));
  container.querySelectorAll('[data-pdist]').forEach((b) => b.addEventListener('click', () => togSet(f.dists, b.dataset.pdist)));
  container.querySelectorAll('[data-psys]').forEach((b) => b.addEventListener('click', () => togSet(f.sysTraits, b.dataset.psys)));
  container.querySelectorAll('[data-ppop]').forEach((b) => b.addEventListener('click', () => { f.popMode = b.dataset.ppop; onChanged(); }));
  container.querySelector('.ps5-popreg')?.addEventListener('change', (e) => { f.popRegion = e.target.value; onChanged(); });
  container.querySelector('.ps5-coatq')?.addEventListener('change', (e) => { f.coatQuick = e.target.value; onChanged(); });
  container.querySelector('.ps5-excoat')?.addEventListener('change', (e) => { f.exactCoat = e.target.value; onChanged(); });

  container.querySelector('.ps5-anc-quick')?.addEventListener('change', (e) => {
    if (!e.target.value) return;
    f.ancTarget = e.target.value;
    if (f.ancMode === 'system') f.ancMode = 'sire';
    onChanged();
  });
  container.querySelector('.ps5-sys-quick')?.addEventListener('change', (e) => {
    if (!e.target.value) return;
    f.ancTarget = e.target.value;
    f.ancMode = 'system';
    onChanged();
  });
  container.querySelector('.ps5-ancinp')?.addEventListener('change', (e) => { f.ancTarget = e.target.value.trim(); onChanged(); });
  container.querySelectorAll('[data-pancm]').forEach((b) => b.addEventListener('click', () => { f.ancMode = b.dataset.pancm; onChanged(); }));
  container.querySelector('.ps5-ancclear')?.addEventListener('click', () => { f.ancTarget = ''; onChanged(); });

  container.querySelectorAll('[data-pexp]').forEach((b) => b.addEventListener('click', () => togSet(f.expBands, b.dataset.pexp)));
  container.querySelectorAll('[data-pnick]').forEach((b) => b.addEventListener('click', () => togSet(f.nicksTiers, b.dataset.pnick)));
  container.querySelectorAll('[data-pinb]').forEach((b) => b.addEventListener('click', () => togSet(f.inbModes, b.dataset.pinb)));
  container.querySelectorAll('[data-pdang]').forEach((b) => b.addEventListener('click', () => { f.maxDanger = b.dataset.pdang; onChanged(); }));
  container.querySelectorAll('[data-psimest]').forEach((b) => b.addEventListener('click', () => {
    const nm = b.dataset.psimest, idx = f.simEstSires.indexOf(nm);
    if (idx >= 0) f.simEstSires.splice(idx, 1); else f.simEstSires.push(nm);
    onChanged();
  }));
  container.querySelector('.ps5-sim-custom')?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const v = e.target.value.trim();
    if (v && !f.simEstSires.includes(v)) { f.simEstSires.push(v); e.target.value = ''; onChanged(); }
  });
}

function parseIntakeYr_(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const n = parseInt(s, 10);
  return isNaN(n) ? null : Math.max(1900, Math.min(2060, n));
}

function bindIntakeInputs_(root, f, minSel, maxSel, unkSel, clrSel, cb) {
  root.querySelector(minSel)?.addEventListener('change', (e) => {
    const v = parseIntakeYr_(e.target.value); f.intakeMin = v;
    if (v !== null && f.intakeMax != null && v > Number(f.intakeMax)) f.intakeMax = v;
    cb(hasIntakeRangeFilter(f));
  });
  root.querySelector(maxSel)?.addEventListener('change', (e) => {
    const v = parseIntakeYr_(e.target.value); f.intakeMax = v;
    if (v !== null && f.intakeMin != null && Number(f.intakeMin) > v) f.intakeMin = v;
    cb(hasIntakeRangeFilter(f));
  });
  root.querySelector(unkSel)?.addEventListener('change', (e) => { f.intakeIncludeUnknown = e.target.checked; cb(hasIntakeRangeFilter(f)); });
  root.querySelector(clrSel)?.addEventListener('click', () => { f.intakeMin = null; f.intakeMax = null; f.intakeIncludeUnknown = false; cb(false); });
}

export function applyIntakeYearAutoWiden(st, f, gy, minKey = 'yearMin', maxKey = 'yearMax') {
  if (!st || !hasIntakeRangeFilter(f)) return false;
  if (st.exactYear === 'ALL' && Number(st[minKey]) >= gy && Number(st[maxKey]) <= gy + 1) {
    st[minKey] = 1940; st[maxKey] = 2035;
    if (f.ageChips && typeof f.ageChips.clear === 'function') f.ageChips.clear();
    return true;
  }
  return false;
}

export function renderIntakeRangeBarHtml(f, prefix = 'in') {
  const lo = f && f.intakeMin != null ? f.intakeMin : '', hi = f && f.intakeMax != null ? f.intakeMax : '';
  return `<span class="intake-bar" data-inbar="${escHtml(prefix)}" style="display:inline-flex;align-items:center;gap:3px;flex-wrap:wrap" title="精準入庫年區間(主庫有效競退年+1，不含生年+4估算)"><span class="filter-lbl">📥入庫:</span><input type="number" class="in-min" value="${escHtml(String(lo))}" min="1900" max="2060" placeholder="起" style="width:58px;padding:2px 4px;font-size:11.5px"><span class="muted">~</span><input type="number" class="in-max" value="${escHtml(String(hi))}" min="1900" max="2060" placeholder="迄" style="width:58px;padding:2px 4px;font-size:11.5px"><label class="chk-lbl" style="font-size:11px"><input type="checkbox" class="in-unk w-auto" ${f && f.intakeIncludeUnknown ? 'checked' : ''}>含未詳</label>${hasIntakeRangeFilter(f) ? '<button type="button" class="btn sm in-clr" style="padding:1px 5px;font-size:10.5px">✕</button>' : ''}</span>`;
}

export function bindIntakeRangeBar(container, f, onChanged) {
  const bar = container && container.classList && container.classList.contains('intake-bar') ? container : container?.querySelector('.intake-bar');
  if (bar && f) bindIntakeInputs_(bar, f, '.in-min', '.in-max', '.in-unk', '.in-clr', onChanged);
}

export function renderMarkBarHtml(horse, localMarks = null, dataIdx = '') {
  const cur = getHorseMark(horse, localMarks);
  return `<span class="mark-bar" title="遊戲同款 5 級印記（★◎◯▲△・同角色內細部排序）">${['★', '◎', '◯', '▲', '△'].map((m) => `<button type="button" class="mark-btn ${cur === m ? 'on' : ''}" data-mk="${m}" data-mki="${escHtml(String(dataIdx))}">${m}</button>`).join('')}</span>`;
}

export async function applyHorseMarkChange(horse, clickedMark, isRanchOwned = false, opts = {}) {
  const cur = getHorseMark(horse), next = cur === clickedMark ? '' : clickedMark;
  if (isRanchOwned && !opts.immediate) {
    stageMarkChange([{ nameJp: horse.nameJp, birthYear: horse.birthYear, note: horse.note }], next, { syncToActive: true }, APP);
    toast(next ? `★ 已暫存印記 ${next}：${horse.nameJp}（點下方確認更新寫入）` : `已暫存清除印記：${horse.nameJp}`, 1800);
    return next;
  }
  saveLocalMark(horse, next);
  if (isRanchOwned) {
    try {
      const r = await gasCall('batchSetHorseMark', { items: [{ nameJp: horse.nameJp, birthYear: horse.birthYear }], mark: next, syncToActive: true });
      if (r.ranch) APP.ranch = r.ranch;
      if (r.activeHorses && !APP.scheduleDirty) {
        APP.activeHorses = r.activeHorses;
      } else if (APP.scheduleDirty && Array.isArray(APP.activeHorses)) {
        const hk = normKey(horse.nameJp), hy = Number(horse.birthYear) || 0;
        APP.activeHorses.forEach((a) => {
          if (normKey(a.nameJp) === hk && (!hy || Number(a.birthYear) === hy)) {
            a.note = setMarkTagInNote(a.note, next);
          }
        });
      }
      invalidateGraph(); APP.emit('all');
      toast(next ? `★ 已同步印記 ${next}：${horse.nameJp}` : `已清除印記：${horse.nameJp}`);
    } catch (err) {
      horse.note = setMarkTagInNote(horse.note, next);
      toast(`⚠️ 離線暫存印記 ${next || '無'}（${err.message}）`);
    }
  } else {
    toast(next ? `★ 已本機標記 ${next}：${horse.nameJp}（買入/待買自動帶入）` : `已取消標記：${horse.nameJp}`);
  }
  return next;
}

export function toggleCompareHorse(horse, extra = {}) {
  const k = `${normKey(horse.nameJp || horse.nameEn)}_${Number(horse.birthYear) || 0}`;
  const idx = APP.comparePool.findIndex((x) => x.key === k);
  if (idx >= 0) { APP.comparePool.splice(idx, 1); return false; }
  if (APP.comparePool.length >= 3) { toast('⚖️ 最多同時比較 3 匹馬'); return false; }
  APP.comparePool.push({ key: k, horse, extra });
  return true;
}

export function isHorseInCompare(horse) {
  const k = `${normKey(horse.nameJp || horse.nameEn)}_${Number(horse.birthYear) || 0}`;
  return APP.comparePool.some((x) => x.key === k);
}

export function openCompareModal() {
  if (!APP.comparePool.length) return toast('請先勾選 2~3 匹馬再開啟 PK 比較');
  const g = buildGraphIndex(APP);
  const body = document.getElementById('editModalBody');
  body.innerHTML = `
  <div class="card-hd">
    <div class="card-title">⚖️ 並排 PK 比較（${APP.comparePool.length} / 3 匹）</div>
    <div style="display:flex;gap:5px"><button class="btn sm danger" id="pkClearAll">🧹 清空</button><button class="btn sm" id="pkClose">✕</button></div>
  </div>
  <div class="pk-grid">
    ${APP.comparePool.map((it, idx) => {
      const h = it.horse, eff = mergeHorseWithMaster(h, g.lookupMasterExact(h));
      const age = calcRelativeAge(h.birthYear, APP.gameYear), rigid = calcRigidGeneScore(eff, g, APP);
      const rare = calcHorseRareMetrics(eff, g, 'AUTO'), fit3 = calcFit3Total(eff), res = it.extra && it.extra.res;
      return `<div class="pk-col">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:4px">
          <strong>${formatHorseNameHtml(h, { owned: false, withTts: false }, APP)}</strong>
          <button class="btn sm danger pk-rm" data-pi="${idx}">✕</button>
        </div>
        <div class="hc-meta" style="margin:4px 0">
          <span class="badge b-sp">${h.birthYear || '?'} (${age !== null ? age + '歲' : '?'}) ${h.sex || ''}</span>
          <span class="badge b-ok">仔:${eff.subOutput || 0}</span>
          <span class="badge b-purple">瞬消持:${fit3}</span>
          <span class="badge b-ace">剛性:${rigid}</span>
          ${rare.label ? `<span class="badge b-rare-sys">${escHtml(rare.label)}</span>` : ''}
          ${renderCoatBadgesHtml(eff.coat, true, APP, eff)} ${renderUmaBadgeHtml(h)}
        </div>
        ${res ? `<div class="prog-box" style="margin-bottom:5px;font-size:11.5px"><strong>💥 爆發 ${res.explosion}</strong>｜綜:${res.compositeScore}｜近親:${res.inbredPct}%｜Nicks:${escHtml(res.nicksLabel || 'なし')}<div class="muted" style="font-size:10.5px;margin-top:2px">${(res.breakdown || []).join('・')}</div></div>` : ''}
        ${renderHorseCapabilityBlockHtml(eff)}
      </div>`;
    }).join('')}
  </div>`;
  openModalWithHistory('editModal');
  body.querySelector('#pkClose')?.addEventListener('click', () => closeTopModal(false));
  body.querySelector('#pkClearAll')?.addEventListener('click', () => { APP.comparePool = []; closeTopModal(false); APP.emit('all'); });
  body.querySelectorAll('.pk-rm').forEach((b) => b.addEventListener('click', () => {
    APP.comparePool.splice(Number(b.dataset.pi), 1);
    if (!APP.comparePool.length) { closeTopModal(false); APP.emit('all'); }
    else { openCompareModal(); APP.emit('all'); }
  }));
}
