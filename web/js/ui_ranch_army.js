// WP10 2026 V5.6-P2B — 選配模式 3：🌟 軍團選種馬 → 升級「🔮 未來高仔出異種接班雷達」
// 修復 slice(0,260) 未預排截斷 Bug；納入接班時間窗、雙路線(COM順風車/PS5魔改隱藏種)、5脈黃金異質包、父脈X/4、時空對齊、🎁自產與 AI Top20 匯出
import { APP, gasCall, toast } from './api.js';
import { mergeHorseWithMaster, estimateDistRangeFromStamina, normalizeTemper, normalizeRunningStyle, countAbilityFactors } from './engine_params.js';
import {
  escHtml, normKey, normalizeCoatName, renderCoatBadgesHtml, classifyMasterSource,
  inferRegionFromCountry, renderPedigreeTreeHtml, invalidateGraph, formatHorseName,
  formatHorseNameHtml, renderUmaBadgeHtml, isHorseBanned, buildMasterHexPayload,
  predictEstablishTrait, renderTraitTransitionHtml, calcFounderGeneration, parseCoatInfo
} from './engine_graph.js';
import { formatParentName } from './engine_pedigree.js';
import { evaluateArmySires } from './engine_breeding.js';
import {
  calcHorseRareMetrics, classifyPurchaseWindow, formatAgeBadgeText,
  isFutureStallionCandidate, calcFit3Total, getHorseMark,
  GOLDEN_OUTCROSS_LINES, DEFAULT_GOLDEN_OUTCROSS_KEYS, matchGoldenOutcrossLine,
  getCoreSaturatedParentLines, isHorseInSaturatedLines, resolveCoreBranchSires,
  calcSireBranchCompatibility, findOwnedDamSelfBreed, isMareAliveAtSireStudYear,
  preRankOutcrossCandidates, hasIntakeRangeFilter, matchIntakeYearRange
} from './engine_filter_sort.js';
import { loadStrategyProfile, getRoleFromNote } from './engine_strategy.js';
import { recordAIExport } from './engine_ai_pack.js';
import { renderHorseCapabilityBlockHtml } from './ui_specs.js';
import { stageRanchUpsert } from './engine_stage.js';
import { renderIntakeRangeBarHtml, bindIntakeRangeBar } from './ui_filter_panel.js';

function initRadarState_(ST, gy) {
  if (ST.armyYearMin === undefined) ST.armyYearMin = gy + 3;
  if (ST.armyYearMax === undefined) ST.armyYearMax = gy + 10;
  if (ST.armyRoute === undefined) ST.armyRoute = 'ALL'; // ALL | COM_RIDE | PS5_HIDDEN
  if (ST.armyExclSat === undefined) ST.armyExclSat = false;
  if (ST.armyUseGolden === undefined) ST.armyUseGolden = false;
  if (!(ST.armyGoldenLines instanceof Set)) ST.armyGoldenLines = new Set(DEFAULT_GOLDEN_OUTCROSS_KEYS);
  if (ST.armyTimeAlign === undefined) ST.armyTimeAlign = true;
  if (ST.armyPrefRareCoat === undefined) ST.armyPrefRareCoat = false;
}

export function buildOutcrossTop20Packet(ranked, opts = {}, ctx = APP) {
  const gy = Number(ctx.gameYear) || 1972, prof = loadStrategyProfile(ctx);
  const top = (ranked || []).slice(0, 20);
  const hdr = [
    `--- # [🔮 未來高仔出異種接班雷達 Top ${top.length} — 請挑選未來 5–10 年最佳副系接班人並規劃年代銜接]`,
    `saveYear: ${gy} | window: ${opts.yMin || '?'}~${opts.yMax || '?'} | route: ${opts.route || 'ALL'} | scoreRule: ${prof.facilityMode}, stripMirage | timeAlign: ${opts.timeAlign ? 'ON' : 'OFF'}`,
    '---',
    '|馬名|生年|區|仔|計|直仔|系統/轉性|父脈|達標%|均爆|異系%|標記/自產|',
    '|---|---|---|---|---|---|---|---|---|---|---|---|'
  ];
  const rows = top.map((it) => {
    const s = it.sire, tp = it._trait || { label: '-' };
    const tags = [];
    if (it._golden) tags.push(it._golden.key);
    if (it._selfBreed) tags.push(it._selfBreed.label);
    if (it._coatRare) tags.push('稀有毛');
    return `|${s.nameJp}|${s.birthYear || '?'}|${it._reg}|${it._kd}|${it._fit3}|${it._offCnt}|${tp.label}|${it._branch.label}|${it.fitRatePct}%|${it.avgExplosion}|${it.outcrossRatePct}%|${tags.join(',') || '-'}|`;
  });
  return [...hdr, ...rows].join('\n');
}

export function renderArmyModePanel(pane, ST, ctxBag) {
  const { graph, banned, ranchStatusMap, getRanchStatus, offIdx, siresPack, onRerender } = ctxBag;
  const gy = Number(APP.gameYear) || 1972;
  const minEditY = APP.editWindow === 'BEFORE_APR' ? gy : gy + 1;
  const ranch = APP.ranch || [], stratProf = loadStrategyProfile(APP);
  initRadarState_(ST, gy);

  const baseMares = ranch.filter((h) => {
    if (h.sex !== '牝') return false;
    if (ST.armyRegion !== 'ALL' && (h.region || 'JP') !== ST.armyRegion) return false;
    if (ST.armyMareGroup === 'core_ranch') return ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus) && (['★', '◎'].includes(getHorseMark(h)) || ['王牌', '獨苗', '洗血'].includes(getRoleFromNote(h.note)));
    if (ST.armyMareGroup === 'washout_targets') return ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus) && getRoleFromNote(h.note) === '洗血';
    if (ST.armyMareGroup === 'all_plus_young') return ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus);
    if (ST.armyMareGroup === 'all_ranch') return h.ranchStatus === '在籍中';
    if (!['在籍中', '現役中', '幼駒'].includes(h.ranchStatus)) return false;
    const gen = calcFounderGeneration(h, APP);
    if (ST.armyMareGroup === 'founder_g1') return gen === 1;
    if (ST.armyMareGroup === 'founder_g2') return gen >= 2;
    return gen >= 0;
  });

  // For 時空對齊, use active+kept young+ranch pool aligned to target stud window midpoint
  const isFutureScope = ST.armySireScope === 'future_window' || ST.armySireScope === 'all_master';
  const refSireYear = ST.armySireScope === 'future_window' ? Math.round((Number(ST.armyYearMin) + Number(ST.armyYearMax)) / 2) : gy;
  const isFarWindow = isFutureScope && (refSireYear >= gy + 6);
  let allMares = baseMares;
  if (ST.armyTimeAlign && isFutureScope) {
    const expandedPool = ST.armyMareGroup === 'all_ranch'
      ? ranch.filter((h) => h.sex === '牝' && ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus) && (ST.armyRegion === 'ALL' || (h.region || 'JP') === ST.armyRegion))
      : baseMares;
    const aligned = expandedPool.filter((m) => isMareAliveAtSireStudYear(m, refSireYear, stratProf, APP));
    if (aligned.length) allMares = aligned;
  }

  const saturated = getCoreSaturatedParentLines(APP, graph, stratProf);
  const branchSires = resolveCoreBranchSires(APP, graph, stratProf);

  pane.querySelector('#brPreviewBanner').innerHTML = '';
  pane.querySelector('#brMasterCtrls').innerHTML = '';
  pane.querySelector('#brFilterCtrls').innerHTML = '';
  pane.querySelector('#brSortBar').innerHTML = '';
  pane.querySelector('#brAdvDrawer').style.display = 'none';
  pane.querySelector('#brAssignBar').innerHTML = '';

  const curMinK = ST.armyMinKodashi ?? 7;
  pane.querySelector('#brModeHeader').innerHTML = `
    <div class="ctl-row" style="margin-bottom:5px">
      <span class="filter-lbl">👑 母馬群：</span>
      <select id="armMareGrp" class="w-auto">
        <option value="core_ranch" ${ST.armyMareGroup === 'core_ranch' ? 'selected' : ''}>👑 核心主力(★/◎/王牌)</option>
        <option value="washout_targets" ${ST.armyMareGroup === 'washout_targets' ? 'selected' : ''}>🧪 洗血專區([角:洗血])</option>
        <option value="founder_all" ${ST.armyMareGroup === 'founder_all' ? 'selected' : ''}>自家始祖直系全部母馬</option>
        <option value="founder_g1" ${ST.armyMareGroup === 'founder_g1' ? 'selected' : ''}>僅始祖 1 代直女</option>
        <option value="founder_g2" ${ST.armyMareGroup === 'founder_g2' ? 'selected' : ''}>僅始祖 2 代+ 後代</option>
        <option value="all_ranch" ${ST.armyMareGroup === 'all_ranch' ? 'selected' : ''}>全體在籍繁殖母馬</option>
        <option value="all_plus_young" ${ST.armyMareGroup === 'all_plus_young' ? 'selected' : ''}>在籍＋現役＋幼駒母馬</option>
      </select>
      <select id="armReg" class="w-auto">${[['ALL', '全三洲'], ['JP', 'JP'], ['US', 'US'], ['EU', 'EU']].map(([k, l]) => `<option value="${k}" ${ST.armyRegion === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span class="filter-lbl">🔮 雷達池：</span>
      <select id="armScope" class="w-auto">
        <option value="future_window" ${ST.armySireScope === 'future_window' ? 'selected' : ''}>🔭未來異種接班窗(自訂生年)</option>
        <option value="editable_or_active" ${ST.armySireScope === 'editable_or_active' ? 'selected' : ''}>⚡近期推薦(-1~+3歲＋在役＋08副系)</option>
        <option value="own_and_outcross" ${ST.armySireScope === 'own_and_outcross' ? 'selected' : ''}>🏠自家種馬＋待買＋08副系</option>
        <option value="all_master" ${ST.armySireScope === 'all_master' ? 'selected' : ''}>🌍全年代史實高仔出(先預排防截斷)</option>
      </select>
      ${ST.armySireScope === 'future_window' ? `<input type="number" id="armYMin" value="${ST.armyYearMin}" style="width:64px">~<input type="number" id="armYMax" value="${ST.armyYearMax}" style="width:64px"><button type="button" class="chip sm" id="armWinPreset">🔭${gy + 3}~${gy + 10}</button>` : ''}
      <button type="button" class="btn sm primary" id="armCopyTop20" style="margin-left:auto">📋 複製Top20給AI</button>
    </div>
    <div class="chip-bar" style="margin-bottom:5px">
      <span class="filter-lbl">🛤️ 培養路線：</span>
      ${[['ALL', '不限'], ['COM_RIDE', '🐎COM順風車(直仔≥6)'], ['PS5_HIDDEN', '🔥PS5魔改隱藏神種(可Edit+仔≥8+計≥18)']].map(([k, l]) => `<button type="button" class="chip sm ${ST.armyRoute === k ? 'active' : ''}" data-aroute="${k}">${l}</button>`).join('')}
      <button type="button" class="chip sm ${ST.armyExclSat ? 'active' : ''}" id="armExclSat" title="飽和親系：${escHtml(saturated.labels.join('、') || '無')}">🧬排除我家飽和親系(${saturated.keys.size})</button>
      <button type="button" class="chip sm ${ST.armyUseGolden ? 'active-gold' : ''}" id="armUseGold">👑啟用黃金異質親系包</button>
      <label class="chk-lbl"><input type="checkbox" id="armTimeAlign" ${ST.armyTimeAlign ? 'checked' : ''} class="w-auto">⏱️時空對齊(4-22歲)</label>
      <label class="chk-lbl"><input type="checkbox" id="armRareCoat" ${ST.armyPrefRareCoat ? 'checked' : ''} class="w-auto">✨希少毛加權</label>
    </div>
    ${ST.armyUseGolden ? `<div class="chip-bar" style="margin-bottom:5px"><span class="filter-lbl">黃金異質脈：</span>${GOLDEN_OUTCROSS_LINES.map((ln) => `<button type="button" class="chip sm ${ST.armyGoldenLines.has(ln.key) ? 'active' : ''}" data-agold="${ln.key}">${escHtml(ln.label)}</button>`).join('')}</div>` : ''}
    <div class="ctl-row" style="margin-bottom:0">
      <span class="muted">高爆≥</span><input type="number" id="armHighExp" value="${ST.armyHighExp}" min="10" max="35" style="width:50px">
      <span class="muted">仔出≥</span><input type="number" id="armMinK" value="${curMinK}" min="0" max="10" style="width:46px">
      <label class="chk-lbl"><input type="checkbox" id="armAvoidSt" ${ST.armyAvoidST ? 'checked' : ''} class="w-auto">排除ST</label>
      <label class="chk-lbl"><input type="checkbox" id="armOnlySp" ${ST.armyOnlyEstSp ? 'checked' : ''} class="w-auto">⚡確立SP系</label>
      <label class="chk-lbl"><input type="checkbox" id="armOnlyRare" ${ST.armyOnlyRare ? 'checked' : ''} class="w-auto">🧬僅零細</label>
      <label class="chk-lbl"><input type="checkbox" id="armFac2" ${ST.armyFacGt1 ? 'checked' : ''} class="w-auto">💎雙因子(≥2)</label>
      <label class="chk-lbl"><input type="checkbox" id="armHistStud" ${ST.armyHistStudOnly ? 'checked' : ''} class="w-auto">🐎史實必入種馬庫</label>
      <label class="chk-lbl"><input type="checkbox" id="armZeroInb" ${ST.armyZeroInb ? 'checked' : ''} class="w-auto">嚴格0%異系</label>
      <label class="chk-lbl"><input type="checkbox" id="armEstKj" ${ST.estKijun ? 'checked' : ''} class="w-auto">基準+2</label>
      ${renderIntakeRangeBarHtml(ST.ps5, 'arm')}
      <span class="badge b-sp">口徑:${escHtml(stratProf.facilityMode)}</span>
    </div>`;

  const bindA = (id, ev, fn) => pane.querySelector(id)?.addEventListener(ev, (e) => { fn(e); onRerender(); });
  bindA('#armMareGrp', 'change', (e) => { ST.armyMareGroup = e.target.value; });
  bindA('#armReg', 'change', (e) => { ST.armyRegion = e.target.value; });
  bindA('#armScope', 'change', (e) => { ST.armySireScope = e.target.value; });
  bindA('#armYMin', 'change', (e) => { ST.armyYearMin = Number(e.target.value) || gy; });
  bindA('#armYMax', 'change', (e) => { ST.armyYearMax = Number(e.target.value) || (gy + 10); });
  pane.querySelector('#armWinPreset')?.addEventListener('click', () => { ST.armyYearMin = gy + 3; ST.armyYearMax = gy + 10; onRerender(); });
  pane.querySelectorAll('[data-aroute]').forEach((b) => b.addEventListener('click', () => { ST.armyRoute = b.dataset.aroute; onRerender(); }));
  pane.querySelector('#armExclSat')?.addEventListener('click', () => { ST.armyExclSat = !ST.armyExclSat; onRerender(); });
  pane.querySelector('#armUseGold')?.addEventListener('click', () => { ST.armyUseGolden = !ST.armyUseGolden; onRerender(); });
  pane.querySelectorAll('[data-agold]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.agold;
    if (ST.armyGoldenLines.has(k)) ST.armyGoldenLines.delete(k); else ST.armyGoldenLines.add(k);
    onRerender();
  }));
  bindA('#armTimeAlign', 'change', (e) => { ST.armyTimeAlign = e.target.checked; });
  bindA('#armRareCoat', 'change', (e) => { ST.armyPrefRareCoat = e.target.checked; });
  bindA('#armHighExp', 'change', (e) => { ST.armyHighExp = Number(e.target.value) || 18; });
  bindA('#armMinK', 'change', (e) => { const v = parseInt(e.target.value, 10); ST.armyMinKodashi = isNaN(v) ? 0 : Math.max(0, Math.min(10, v)); });
  bindA('#armAvoidSt', 'change', (e) => { ST.armyAvoidST = e.target.checked; });
  bindA('#armOnlySp', 'change', (e) => { ST.armyOnlyEstSp = e.target.checked; });
  bindA('#armOnlyRare', 'change', (e) => { ST.armyOnlyRare = e.target.checked; });
  bindA('#armFac2', 'change', (e) => { ST.armyFacGt1 = e.target.checked; });
  bindA('#armHistStud', 'change', (e) => { ST.armyHistStudOnly = e.target.checked; });
  bindA('#armZeroInb', 'change', (e) => { ST.armyZeroInb = e.target.checked; });
  bindA('#armEstKj', 'change', (e) => { ST.estKijun = e.target.checked; });
  bindIntakeRangeBar(pane.querySelector('#brModeHeader'), ST.ps5, (hasIn) => {
    if (hasIn && ST.armySireScope !== 'own_and_outcross' && ST.armySireScope !== 'all_master') ST.armySireScope = 'all_master';
    onRerender();
  });

  const { aceOwnSires, ownedSires, futureSires } = siresPack;
  const seenS = new Set(), candSires = [], minK = Number(ST.armyMinKodashi ?? 7);
  const pushS = (s) => {
    if (!s || s.sex !== '牡') return;
    const k = `${normKey(s.nameJp)}_${Number(s.birthYear) || 0}`;
    if (!k || seenS.has(k) || isHorseBanned(s, banned)) return;
    const kd = Number(s.subOutput || 0), fit3 = calcFit3Total(s);
    if (kd < minK) return;
    if (ST.armyFacGt1 && countAbilityFactors(s) <= 1) return;
    const stInfo = isFutureStallionCandidate(s, offIdx, gy, APP.editWindow);
    if (ST.armyHistStudOnly && !stInfo.isHistoricalStud) return;
    if (ST.armyRoute === 'COM_RIDE' && stInfo.offspringCount < 6) return;
    if (ST.armyRoute === 'PS5_HIDDEN' && !(stInfo.isEditableStud && kd >= 8 && fit3 >= 18)) return;
    if (ST.armyExclSat && isHorseInSaturatedLines(s, saturated.keys, graph)) return;
    if (ST.armyUseGolden && !matchGoldenOutcrossLine(s, ST.armyGoldenLines, graph)) return;
    if (ST.armyOnlyEstSp) {
      const tp = predictEstablishTrait(s, APP);
      if (!(tp.targetType === 'SP' && ['ESTABLISHED', 'LOCKED_SP', 'EST_SP'].includes(tp.status))) return;
    }
    if (ST.armyOnlyRare && !calcHorseRareMetrics(s, graph, 'AUTO').isRare) return;
    if (hasIntakeRangeFilter(ST.ps5) && !matchIntakeYearRange(s, ST.ps5, graph.lookupMasterExact(s))) return;
    seenS.add(k);
    candSires.push(s);
  };

  if (ST.armySireScope === 'own_and_outcross') {
    [...aceOwnSires, ...ownedSires, ...ranch.filter((h) => h.sex === '牡' && ['待買清單', '🌟未來副系種馬'].includes(h.ranchStatus)), ...futureSires].forEach(pushS);
  } else {
    if (ST.armySireScope !== 'future_window') futureSires.forEach(pushS);
    (APP.master || []).forEach((h) => {
      if (h.sex !== '牡') return;
      const src = classifyMasterSource(h);
      if (src.isExternalAncestor || src.isRetireStub) return;
      const by = Number(h.birthYear) || 0;
      if (ST.armySireScope === 'future_window' && (by < Number(ST.armyYearMin) || by > Number(ST.armyYearMax))) return;
      if (ST.armySireScope === 'editable_or_active') {
        const inWin = (by >= minEditY && by <= gy + 3) || (by >= gy - 12 && by <= gy - 3 && Number(h.retireBreedYear || 0) >= gy);
        if (!inWin) return;
      }
      pushS(h);
    });
  }

  // Fix 260-truncation bug: pre-rank by kodashi -> fit3 -> offspringCount -> rareCoat BEFORE slicing!
  const preRanked = preRankOutcrossCandidates(candSires, { graph, offspringIdx: offIdx, gameYear: gy, editWindow: APP.editWindow, preferRareCoat: ST.armyPrefRareCoat, limit: 260 }, APP);
  const rawRanked = evaluateArmySires(preRanked, allMares, {
    graph, preset: APP.preset, highExpThreshold: ST.armyHighExp, avoidST: ST.armyAvoidST,
    facilityMode: stratProf.facilityMode, strategyProfile: stratProf, simTripleCrown: ST.sim3C, estKijun: ST.estKijun
  }, APP).filter((r) => !ST.armyZeroInb || r.outcrossRatePct === 100);

  const ranked = rawRanked.map((it) => {
    const s = it.sire, effS = mergeHorseWithMaster(s, graph.lookupMasterExact(s));
    const stFlag = isFutureStallionCandidate(s, offIdx, gy, APP.editWindow);
    const branch = calcSireBranchCompatibility(s, branchSires, graph);
    const selfBreed = findOwnedDamSelfBreed(s, ranch, gy);
    const golden = matchGoldenOutcrossLine(s, new Set(GOLDEN_OUTCROSS_LINES.map((x) => x.key)), graph);
    const trait = predictEstablishTrait(s, APP);
    const coatRare = parseCoatInfo(effS.coat, APP, effS).isRare;
    const reg = classifyMasterSource(s).region || s.region || 'JP';
    const kd = Number(effS.subOutput || 0), fit3 = calcFit3Total(effS);
    const farScore = branch.passCount * 15 + kd * 6 + fit3 * 0.8 + (trait.targetType === 'SP' ? 10 : 0) + (ST.armyPrefRareCoat && coatRare ? 8 : 0) + it.avgExplosion * 0.6;
    return Object.assign({}, it, { _effS: effS, _stFlag: stFlag, _offCnt: stFlag.offspringCount, _branch: branch, _selfBreed: selfBreed, _golden: golden, _trait: trait, _coatRare: coatRare, _reg: reg, _kd: kd, _fit3: fit3, _farScore: farScore });
  });
  if (isFarWindow) ranked.sort((a, b) => (b._farScore - a._farScore) || (b.avgExplosion - a.avgExplosion));
  else if (ST.armyPrefRareCoat) ranked.sort((a, b) => ((b._coatRare ? 1 : 0) - (a._coatRare ? 1 : 0)) || (b.fitRatePct - a.fitRatePct) || (b.avgExplosion - a.avgExplosion));

  pane.querySelector('#armCopyTop20')?.addEventListener('click', async () => {
    const pkt = buildOutcrossTop20Packet(ranked, { yMin: ST.armyYearMin, yMax: ST.armyYearMax, route: ST.armyRoute, timeAlign: ST.armyTimeAlign }, APP);
    await navigator.clipboard.writeText(pkt).catch(() => {});
    recordAIExport({ meetingType: 'OUTCROSS_RADAR', mode: 'TOP20', sireNames: ranked.slice(0, 20).map((x) => x.sire.nameJp), rowCount: Math.min(20, ranked.length), estTokens: Math.ceil(pkt.length * 0.55), payload: pkt }, {});
    toast(`📋 已複製 Top ${Math.min(20, ranked.length)} 異種候選包至剪貼簿！`);
  });

  pane.querySelector('#brSummaryLine').innerHTML = `檢驗母馬群：<strong>${allMares.length} 匹</strong>${ST.armyTimeAlign && isFutureScope ? ` (⏱️已時空對齊 ${refSireYear + 4}年)` : ''}${isFarWindow ? '｜🔭遠窗權重:父脈+仔出+剛性優先' : ''}｜掃描候選：<strong>${candSires.length} 匹</strong>（預排取前 ${preRanked.length}・命中 <strong>${ranked.length} 匹</strong>）`;
  const listBox = pane.querySelector('#brResultList');
  if (!allMares.length) { listBox.innerHTML = '<div class="card muted">目前所選母馬群為 0 匹，請放寬條件或改選「在籍＋現役＋幼駒母馬」。</div>'; return; }

  const lookupStatus = (s) => (typeof getRanchStatus === 'function') ? getRanchStatus(s) : ((ranchStatusMap && ranchStatusMap.get(`${normKey(s.nameJp)}_${Number(s.birthYear) || 0}`)) || '');
  const shown = ranked.slice(0, ST.displayLimit);
  listBox.innerHTML = `<div class="horse-card-list">${shown.map((it, idx) => {
    const s = it.sire, effS = it._effS, pw = classifyPurchaseWindow(s, gy, APP.editWindow), rare = calcHorseRareMetrics(s, graph, 'AUTO');
    const existSt = lookupStatus(s), k = `arm_${idx}`, exp = ST.expandedKey === k;
    return `<div class="horse-card">
      <div class="hc-top">
        <div style="min-width:0;flex:1">
          <strong style="color:var(--accent);font-size:14px">${formatHorseNameHtml(s, { owned: existSt === '在籍中', withTts: true }, APP)}</strong>
          <span class="badge ${pw.canEdit ? 'b-ok' : 'b-muted'}">${s.birthYear || '?'}・${escHtml(formatAgeBadgeText(s.birthYear, gy, APP.editWindow, s))}</span>
          ${existSt ? `<span class="badge ${existSt === '待買清單' ? 'b-warn' : 'b-ok'}">${existSt}</span>` : ''}
          ${it._stFlag.isHistoricalStud ? `<span class="badge b-purple">🐎史實入種馬庫・直仔${it._offCnt}匹</span>` : (it._offCnt ? `<span class="badge b-muted">直仔${it._offCnt}匹</span>` : '')}
          ${it._selfBreed ? `<span class="badge b-ace">${escHtml(it._selfBreed.label)}</span>` : ''}
          ${renderUmaBadgeHtml(s)}
          <div class="parent-sub">父:${escHtml(formatParentName(s, true, {}, APP).primary)} × 母:${escHtml(formatParentName(s, false, {}, APP).primary)}</div>
        </div>
        <div class="hc-score" style="flex-direction:column;align-items:flex-end;gap:1px">
          <div style="font-size:18px;font-weight:900;color:${it.fitRatePct >= 60 ? 'var(--gold)' : 'var(--green)'}">達標 ${it.fitRatePct}%</div>
          <div class="muted" style="font-size:10.5px">均爆 ${it.avgExplosion}｜高爆 ${it.highExpCount}/${it.totalDams}</div>
        </div>
      </div>
      <div class="hc-meta">
        <span class="badge b-sp">${it._reg}主戰</span>
        <span class="badge b-ok">仔:${it._kd}</span>
        <span class="badge b-purple">瞬消持:${it._fit3}</span>
        <span class="badge ${it._branch.passCount === it._branch.totalBranches && it._branch.totalBranches > 0 ? 'b-ace' : 'b-sp'}" title="通:${escHtml(it._branch.passBranches.join('/'))}｜撞:${escHtml(it._branch.blockedBranches.join('/'))}">🧬父脈通分家:${it._branch.label}</span>
        <span class="badge b-purple">異系 ${it.outcrossRatePct}%</span>
        ${it._golden ? `<span class="badge b-ok">👑${escHtml(it._golden.key)}</span>` : ''}
        ${it.nicksHits ? `<span class="badge b-ace">Nicks ${it.nicksHits}匹</span>` : ''}
        ${it.miracleHits ? `<span class="badge b-warn">✨奇跡 ${it.miracleHits}匹</span>` : ''}
        ${renderTraitTransitionHtml(s, APP, { force: true })}
        ${rare.label ? `<span class="badge b-rare-sys">${escHtml(rare.label)}</span>` : ''}
        ${renderCoatBadgesHtml(effS.coat, true, APP, effS)}
      </div>
      ${renderHorseCapabilityBlockHtml(effS)}
      <div class="prog-box" style="margin-top:4px;font-size:11px">
        <strong>🏆 Top 5 最配自家母馬：</strong>
        ${it.topMatches.map((m) => `<span class="badge b-muted" style="margin:2px">${escHtml(formatHorseName(m.dam, { owned: true }, APP).primary)} <b>爆${m.res.explosion}</b>${m.res.nicksBonus ? `(${m.res.nicksLabel})` : ''}</span>`).join('')}
      </div>
      <div class="hc-actions">
        <button class="btn sm br-exp" data-k="${k}">${exp ? '▲ 收合' : '🧬 血統'}</button>
        <button class="btn sm primary arm-use" data-ai="${idx}">⚡ 帶入1公選母</button>
        ${!existSt ? `<button class="btn sm success arm-wish" data-ai="${idx}">＋ 加入待買</button>` : ''}
      </div>
      ${exp ? renderPedigreeTreeHtml(s, APP, { showGen4: Boolean(ST.gen4Map[k]), treeId: k }) : ''}
    </div>`;
  }).join('') || '<div class="card muted">查無符合條件之候選種馬。</div>'}</div>
  ${ranked.length > shown.length ? `<div style="text-align:center;margin:10px 0"><button class="btn primary" id="armLoadMore">⬇️ 載入更多 (+80｜尚有 ${ranked.length - shown.length} 匹)</button></div>` : ''}`;

  listBox.querySelector('#armLoadMore')?.addEventListener('click', () => { ST.displayLimit += 80; onRerender(); });
  listBox.querySelectorAll('.br-exp').forEach((el) => el.addEventListener('click', () => { ST.expandedKey = ST.expandedKey === el.dataset.k ? '' : el.dataset.k; onRerender(); }));
  listBox.querySelectorAll('.ped-toggle-g4').forEach((b) => b.addEventListener('click', () => { ST.gen4Map[b.dataset.tid] = !ST.gen4Map[b.dataset.tid]; onRerender(); }));
  listBox.querySelectorAll('.arm-use').forEach((b) => b.addEventListener('click', () => {
    const s = shown[Number(b.dataset.ai)]?.sire; if (!s) return;
    APP.previewSire = s; ST.sireKey = '__PREVIEW__'; ST.mode = 'sire2dam';
    onRerender(); toast(`⚡ 已將 ${s.nameJp} 帶入 1公選母`);
  }));
  listBox.querySelectorAll('.arm-wish').forEach((b) => b.addEventListener('click', async () => {
    const s = shown[Number(b.dataset.ai)]?.sire; if (!s) return;
    const src = classifyMasterSource(s), hexPatch = buildMasterHexPayload(s, false);
    const estDist = (!Number(s.minDist) || !Number(s.maxDist)) ? estimateDistRangeFromStamina(s.stamina) : null;
    const payload = Object.assign({
      nameJp: s.nameJp, birthYear: Number(s.birthYear) || gy, sex: '牡',
      sireRaw: s.sireRaw || '', damRaw: s.damRaw || '', subOutput: Number(s.subOutput) || 0,
      shun: Number(s.shun) || 0, ji: Number(s.ji) || 0, sho: Number(s.sho) || 0,
      factorsRaw: Array.isArray(s.factors) ? s.factors.join(' ') : '',
      ranchStatus: '待買清單', editLocation: APP.editFlowMode ? '競走馬Edit' : '史實無改',
      region: src.region || inferRegionFromCountry(s.birthCountry || s.country),
      turf: s.turf || '', dirt: s.dirt || '',
      minDist: Number(s.minDist) || (estDist ? estDist.minDist : 0), maxDist: Number(s.maxDist) || (estDist ? estDist.maxDist : 0),
      growth: s.growth || '', temper: normalizeTemper(s.temper || ''), runningStyle: normalizeRunningStyle(s.runningStyle || ''),
      uniqueTrait: s.uniqueTrait || '', coat: normalizeCoatName(s.coat, s), note: 'V5.6異種雷達加入待買'
    }, hexPatch);
    stageRanchUpsert(payload, null, 'wish', APP);
    toast(`🛒 已暫存加入待買：${s.nameJp}（點下方確認更新）`, 2000);
  }));
}
