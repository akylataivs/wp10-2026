/**
 * WP10 2026 V5.5.1 — 選配引擎模式 3：🌟 軍團選種馬（挑異質／副系種馬）
 * 獨立拆檔確保 ui_ranch.js <= 38 KB；支援自家 1/2/3 代與全在籍母馬群反推高仔出／確立SP／零細／入種馬庫公馬
 * V5.5.1 修復：仔出下限填 0 不再彈回 7、跨年代同名防誤標已在籍、因子文案統一「💎雙因子(≥2)」
 */

import { APP, gasCall, toast } from './api.js';
import {
  mergeHorseWithMaster, estimateDistRangeFromStamina,
  normalizeTemper, normalizeRunningStyle, countAbilityFactors
} from './engine_params.js';
import {
  escHtml, normKey, normalizeCoatName, renderCoatBadgesHtml, classifyMasterSource,
  inferRegionFromCountry, renderPedigreeTreeHtml, invalidateGraph, formatHorseName,
  formatHorseNameHtml, renderUmaBadgeHtml, isHorseBanned, buildMasterHexPayload,
  predictEstablishTrait, renderTraitTransitionHtml, calcFounderGeneration
} from './engine_graph.js';
import { formatParentName } from './engine_pedigree.js';
import { evaluateArmySires } from './engine_breeding.js';
import {
  calcHorseRareMetrics, classifyPurchaseWindow, formatAgeBadgeText,
  isFutureStallionCandidate, calcFit3Total
} from './engine_filter_sort.js';
import { renderHorseCapabilityBlockHtml } from './ui_specs.js';

export function renderArmyModePanel(pane, ST, ctxBag) {
  const { graph, banned, ranchStatusMap, getRanchStatus, offIdx, siresPack, onRerender } = ctxBag;
  const gy = Number(APP.gameYear) || 1972;
  const minEditY = APP.editWindow === 'BEFORE_APR' ? gy : gy + 1;
  const ranch = APP.ranch || [];
  const allMares = ranch.filter((h) => {
    if (h.sex !== '牝') return false;
    if (ST.armyRegion !== 'ALL' && (h.region || 'JP') !== ST.armyRegion) return false;
    if (ST.armyMareGroup === 'all_plus_young') return ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus);
    if (ST.armyMareGroup === 'all_ranch') return h.ranchStatus === '在籍中';
    if (!['在籍中', '現役中', '幼駒'].includes(h.ranchStatus)) return false;
    const gen = calcFounderGeneration(h, APP);
    if (ST.armyMareGroup === 'founder_g1') return gen === 1;
    if (ST.armyMareGroup === 'founder_g2') return gen >= 2;
    return gen >= 0;
  });

  pane.querySelector('#brPreviewBanner').innerHTML = '';
  pane.querySelector('#brMasterCtrls').innerHTML = '';
  pane.querySelector('#brFilterCtrls').innerHTML = '';
  pane.querySelector('#brSortBar').innerHTML = '';
  pane.querySelector('#brAdvDrawer').style.display = 'none';
  pane.querySelector('#brAssignBar').innerHTML = '';

  const curMinK = ST.armyMinKodashi ?? 7;
  pane.querySelector('#brModeHeader').innerHTML = `
    <div class="ctl-row" style="margin-bottom:6px">
      <span class="filter-lbl">👑 檢驗母馬群：</span>
      <select id="armMareGrp" style="width:auto">
        <option value="founder_all" ${ST.armyMareGroup === 'founder_all' ? 'selected' : ''}>自家始祖直系全部母馬</option>
        <option value="founder_g1" ${ST.armyMareGroup === 'founder_g1' ? 'selected' : ''}>僅始祖 1 代直女</option>
        <option value="founder_g2" ${ST.armyMareGroup === 'founder_g2' ? 'selected' : ''}>僅始祖 2 代+ 後代</option>
        <option value="all_ranch" ${ST.armyMareGroup === 'all_ranch' ? 'selected' : ''}>全體在籍繁殖母馬</option>
        <option value="all_plus_young" ${ST.armyMareGroup === 'all_plus_young' ? 'selected' : ''}>在籍＋現役＋幼駒母馬</option>
      </select>
      <select id="armReg" style="width:auto">
        <option value="ALL" ${ST.armyRegion === 'ALL' ? 'selected' : ''}>全三洲</option>
        <option value="JP" ${ST.armyRegion === 'JP' ? 'selected' : ''}>JP</option>
        <option value="US" ${ST.armyRegion === 'US' ? 'selected' : ''}>US</option>
        <option value="EU" ${ST.armyRegion === 'EU' ? 'selected' : ''}>EU</option>
      </select>
      <span class="filter-lbl">🐎 候選種馬池：</span>
      <select id="armScope" style="width:auto">
        <option value="editable_or_active" ${ST.armySireScope === 'editable_or_active' ? 'selected' : ''}>⚡推薦(-1~+3歲可Edit＋在役＋08副系)</option>
        <option value="own_and_outcross" ${ST.armySireScope === 'own_and_outcross' ? 'selected' : ''}>🏠自家種馬＋待買＋08副系</option>
        <option value="all_master" ${ST.armySireScope === 'all_master' ? 'selected' : ''}>🌍全年代史實高仔出種馬</option>
      </select>
    </div>
    <div class="ctl-row" style="margin-bottom:0">
      <span class="muted">高爆門檻≥</span><input type="number" id="armHighExp" value="${ST.armyHighExp}" min="10" max="35" style="width:52px">
      <span class="muted">仔出≥</span><input type="number" id="armMinK" value="${curMinK}" min="0" max="10" style="width:46px">
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="armAvoidSt" ${ST.armyAvoidST ? 'checked' : ''} style="width:auto">排除ST</label>
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="armOnlySp" ${ST.armyOnlyEstSp ? 'checked' : ''} style="width:auto">⚡僅確立SP系</label>
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="armOnlyRare" ${ST.armyOnlyRare ? 'checked' : ''} style="width:auto">🧬僅零細</label>
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="armFac2" ${ST.armyFacGt1 ? 'checked' : ''} style="width:auto">💎雙因子(≥2)</label>
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="armHistStud" ${ST.armyHistStudOnly ? 'checked' : ''} style="width:auto">🐎史實必入種馬庫</label>
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="armZeroInb" ${ST.armyZeroInb ? 'checked' : ''} style="width:auto">嚴格0%異系</label>
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="armEstKj" ${ST.estKijun ? 'checked' : ''} style="width:auto">基準+2</label>
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="armSimT10" ${ST.simTop10 ? 'checked' : ''} style="width:auto">10傑+6</label>
    </div>
  `;
  const bindA = (id, ev, fn) => pane.querySelector(id)?.addEventListener(ev, (e) => { fn(e); onRerender(); });
  bindA('#armMareGrp', 'change', (e) => { ST.armyMareGroup = e.target.value; });
  bindA('#armReg', 'change', (e) => { ST.armyRegion = e.target.value; });
  bindA('#armScope', 'change', (e) => { ST.armySireScope = e.target.value; });
  bindA('#armHighExp', 'change', (e) => { ST.armyHighExp = Number(e.target.value) || 18; });
  bindA('#armMinK', 'change', (e) => {
    const v = parseInt(e.target.value, 10);
    ST.armyMinKodashi = isNaN(v) ? 0 : Math.max(0, Math.min(10, v));
  });
  bindA('#armAvoidSt', 'change', (e) => { ST.armyAvoidST = e.target.checked; });
  bindA('#armOnlySp', 'change', (e) => { ST.armyOnlyEstSp = e.target.checked; });
  bindA('#armOnlyRare', 'change', (e) => { ST.armyOnlyRare = e.target.checked; });
  bindA('#armFac2', 'change', (e) => { ST.armyFacGt1 = e.target.checked; });
  bindA('#armHistStud', 'change', (e) => { ST.armyHistStudOnly = e.target.checked; });
  bindA('#armZeroInb', 'change', (e) => { ST.armyZeroInb = e.target.checked; });
  bindA('#armEstKj', 'change', (e) => { ST.estKijun = e.target.checked; });
  bindA('#armSimT10', 'change', (e) => { ST.simTop10 = e.target.checked; });

  const { aceOwnSires, ownedSires, futureSires } = siresPack;
  const seenS = new Set(), candSires = [], minK = Number(ST.armyMinKodashi ?? 7);
  const pushS = (s) => {
    if (!s || s.sex !== '牡') return;
    const k = `${normKey(s.nameJp)}_${Number(s.birthYear) || 0}`;
    if (!k || seenS.has(k) || isHorseBanned(s, banned)) return;
    if (Number(s.subOutput || 0) < minK) return;
    if (ST.armyFacGt1 && countAbilityFactors(s) <= 1) return;
    if (ST.armyHistStudOnly && !isFutureStallionCandidate(s, offIdx, gy, APP.editWindow).isHistoricalStud) return;
    if (ST.armyOnlyEstSp) {
      const tp = predictEstablishTrait(s, APP);
      if (!(tp.targetType === 'SP' && ['ESTABLISHED', 'LOCKED_SP', 'EST_SP'].includes(tp.status))) return;
    }
    if (ST.armyOnlyRare && !calcHorseRareMetrics(s, graph, 'AUTO').isRare) return;
    seenS.add(k);
    candSires.push(s);
  };

  if (ST.armySireScope === 'own_and_outcross') {
    [...aceOwnSires, ...ownedSires, ...ranch.filter((h) => h.sex === '牡' && ['待買清單', '🌟未來副系種馬'].includes(h.ranchStatus)), ...futureSires].forEach(pushS);
  } else {
    futureSires.forEach(pushS);
    (APP.master || []).forEach((h) => {
      if (h.sex !== '牡') return;
      const src = classifyMasterSource(h);
      if (src.isExternalAncestor || src.isRetireStub) return;
      const by = Number(h.birthYear) || 0;
      if (ST.armySireScope === 'editable_or_active') {
        const inWin = (by >= minEditY && by <= gy + 3) || (by >= gy - 12 && by <= gy - 3 && Number(h.retireBreedYear || 0) >= gy);
        if (!inWin) return;
      }
      pushS(h);
    });
  }

  const ranked = evaluateArmySires(candSires.slice(0, 260), allMares, {
    graph, preset: APP.preset, highExpThreshold: ST.armyHighExp, avoidST: ST.armyAvoidST,
    simTop10: ST.simTop10, simTripleCrown: ST.sim3C, estKijun: ST.estKijun
  }, APP).filter((r) => !ST.armyZeroInb || r.outcrossRatePct === 100);

  pane.querySelector('#brSummaryLine').innerHTML = `檢驗母馬群：<strong>${allMares.length} 匹</strong>｜掃描候選種馬：<strong>${candSires.length} 匹</strong>（上限 260 匹防卡死・符合 <strong>${ranked.length} 匹</strong>）`;
  const listBox = pane.querySelector('#brResultList');
  if (!allMares.length) {
    listBox.innerHTML = '<div class="card muted">目前所選母馬群為 0 匹，請改選「全體在籍繁殖母馬」。</div>';
    return;
  }

  const lookupStatus = (s) => {
    if (typeof getRanchStatus === 'function') return getRanchStatus(s);
    if (!ranchStatusMap) return '';
    return ranchStatusMap.get(`${normKey(s.nameJp)}_${Number(s.birthYear) || 0}`) || '';
  };

  const shown = ranked.slice(0, ST.displayLimit);
  listBox.innerHTML = `<div class="horse-card-list">${shown.map((it, idx) => {
    const s = it.sire, effS = mergeHorseWithMaster(s, graph.lookupMasterExact(s));
    const pw = classifyPurchaseWindow(s, gy, APP.editWindow), rare = calcHorseRareMetrics(s, graph, 'AUTO');
    const stFlag = isFutureStallionCandidate(s, offIdx, gy, APP.editWindow);
    const existSt = lookupStatus(s);
    const k = `arm_${idx}`, exp = ST.expandedKey === k;
    return `<div class="horse-card">
      <div class="hc-top">
        <div style="min-width:0;flex:1">
          <strong style="color:var(--accent);font-size:14px">${formatHorseNameHtml(s, { owned: existSt === '在籍中', withTts: true }, APP)}</strong>
          <span class="badge ${pw.canEdit ? 'b-ok' : 'b-muted'}">${s.birthYear || '?'}・${escHtml(formatAgeBadgeText(s.birthYear, gy, APP.editWindow))}</span>
          ${existSt ? `<span class="badge ${existSt === '待買清單' ? 'b-warn' : 'b-ok'}">${existSt}</span>` : ''}
          ${stFlag.isHistoricalStud ? '<span class="badge b-purple">🐎史實入種馬庫</span>' : ''}
          ${renderUmaBadgeHtml(s)}
          <div class="parent-sub">父:${escHtml(formatParentName(s, true, {}, APP).primary)} × 母:${escHtml(formatParentName(s, false, {}, APP).primary)}</div>
        </div>
        <div class="hc-score" style="flex-direction:column;align-items:flex-end;gap:1px">
          <div style="font-size:18px;font-weight:900;color:${it.fitRatePct >= 60 ? 'var(--gold)' : 'var(--green)'}">達標 ${it.fitRatePct}%</div>
          <div class="muted" style="font-size:10.5px">均爆 ${it.avgExplosion}｜高爆 ${it.highExpCount}/${it.totalDams}</div>
        </div>
      </div>
      <div class="hc-meta">
        <span class="badge b-sp">${pw.src.region}</span>
        <span class="badge b-ok">仔:${effS.subOutput || 0}</span>
        <span class="badge b-purple">瞬消持:${calcFit3Total(effS)}</span>
        <span class="badge b-purple">異系 ${it.outcrossRatePct}%</span>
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
      minDist: Number(s.minDist) || (estDist ? estDist.minDist : 0),
      maxDist: Number(s.maxDist) || (estDist ? estDist.maxDist : 0),
      growth: s.growth || '', temper: normalizeTemper(s.temper || ''), runningStyle: normalizeRunningStyle(s.runningStyle || ''),
      uniqueTrait: s.uniqueTrait || '', coat: normalizeCoatName(s.coat, s), note: 'V5.5軍團選種馬加入待買'
    }, hexPatch);
    try {
      const r = await gasCall('upsertRanchHorse', { horse: payload });
      if (r.ranch) APP.ranch = r.ranch;
      invalidateGraph(); APP.emit('ranch'); toast(`✅ 已加入待買：${s.nameJp}`);
    } catch (e) { toast('❌ ' + e.message); }
  }));
}
