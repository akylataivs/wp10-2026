/**
 * WP10 2026 V6.0.2 — 年齡分色框 helper + 我的牧場「🧹 淘汰選擇」綜合決策分頁 (ui_cull_tab.js)
 * 彙整：血統(系統/零細/同親系庫存)、與主力爆發、基本數值與體質、因子/固有/毛色、繁殖能力(仔出/活力/ドラマ)、
 * 實際產出(🏅優X)與防誤賣(⚠️防ロスト)，自動算淘汰建議並一鍵送進 V5.8 底部待存條（零盲刪）。
 */
import { APP, toast } from './api.js';
import { cleanPlaceholder, mergeHorseWithMaster, countAbilityFactors } from './engine_params.js';
import { escHtml, normKey, compareGojuon, isAceHorse } from './engine_dict.js';
import { buildGraphIndex, formatHorseName, formatHorseNameHtml, getOutcrossSiresList, parseCoatInfo } from './engine_graph.js';
import { calcBreedingV51 } from './engine_breeding.js';
import {
  calcBroodmareRetireCountdown, calcRelativeAge, calcFit3Total, calcHorseRareMetrics,
  buildMasterOffspringIndex, findFutureHistoricalOffspring, getHorseMark, loadLocalMarks
} from './engine_filter_sort.js';
import {
  ROLE_LIST, ROLE_LABELS, loadStrategyProfile, getRoleFromNote, getMareRetireAgeThresholds,
  isHorseHistorical, isHistoricalMaxCapsule, evaluateFictionalHorse, formatCompactHoleSummary, isOwnHomebredHorse, stripRanchPrefix
} from './engine_strategy.js';
import { buildRanchBloodlineInventory, collectBranchAnchorKeys, makeMatrixHorseKey } from './engine_matrix.js';
import { buildMareMeritMap } from './engine_ai_pack.js';
import { applyBatchRoleChange } from './ui_strategy_bar.js';

export const CULL_VERDICT_META = {
  CULL: { label: '🔴建議淘汰', cls: 'b-danger', order: 4 },
  WATCH: { label: '🟡觀察待定', cls: 'b-warn', order: 3 },
  KEEP: { label: '🟢建議留用', cls: 'b-ok', order: 2 },
  PROTECT: { label: '🛡️受保護', cls: 'b-purple', order: 1 }
};

export function getEffectiveRole(horse) {
  if (!horse) return '';
  const r = getRoleFromNote(horse.note);
  if (r) return r;
  return isAceHorse(horse) ? '王牌' : '';
}

/**
 * 統一母馬／馬匹年齡極簡顯示（只輸出「16歲」，依年齡級距給不同顏色邊框；詳細定年剩餘季收進 title 提示）
 */
export function formatAgeBadgeSpec(ageInput, retCd = null, ctx = APP) {
  const age = (retCd && retCd.age !== null && retCd.age !== undefined) ? Number(retCd.age) : (ageInput !== null && ageInput !== undefined ? Number(ageInput) : null);
  if (age === null || isNaN(age)) {
    return { age: null, text: '-', tier: 'unknown', styleKey: 'unknown', styleCss: '', title: '' };
  }
  const { warnAge, alertAge } = getMareRetireAgeThresholds(ctx);
  const left = retCd && retCd.seasonsLeft !== null && retCd.seasonsLeft !== undefined ? Number(retCd.seasonsLeft) : null;
  const baseTip = retCd && retCd.label ? `${age}歲・${retCd.label}` : (left !== null ? `${age}歲・自家定年23歲・剩${left}季` : `${age}歲`);
  if (age >= 20 || (left !== null && left <= 1)) {
    return {
      age, text: `${age}歲`, tier: 'critical', styleKey: `crit_${alertAge}`,
      styleCss: 'border:2px solid #ef4444;background:rgba(220,38,38,0.34);color:#fecaca;font-weight:800;',
      title: `臨退紅警（${baseTip}）`
    };
  }
  if (age >= alertAge) {
    return {
      age, text: `${age}歲`, tier: 'danger', styleKey: `dang_${alertAge}`,
      styleCss: 'border:1.5px solid #f87171;background:rgba(239,68,68,0.20);color:#fca5a5;font-weight:700;',
      title: `高齡換血(≥${alertAge}歲・${baseTip})`
    };
  }
  if (age >= warnAge) {
    return {
      age, text: `${age}歲`, tier: 'warn', styleKey: `warn_${warnAge}`,
      styleCss: 'border:1.5px solid #f59e0b;background:rgba(245,158,11,0.20);color:#fcd34d;font-weight:700;',
      title: `換血預警(≥${warnAge}歲・${baseTip})`
    };
  }
  if (age >= 10) {
    return {
      age, text: `${age}歲`, tier: 'prime', styleKey: 'prime',
      styleCss: 'border:1.5px solid #38bdf8;background:rgba(56,189,248,0.16);color:#7dd3fc;font-weight:600;',
      title: `壯年期（${baseTip}）`
    };
  }
  return {
    age, text: `${age}歲`, tier: 'young', styleKey: 'young',
    styleCss: 'border:1.5px solid #22c55e;background:rgba(34,197,94,0.16);color:#86efac;font-weight:600;',
    title: `年輕世代（${baseTip}）`
  };
}

export function collectAceReferencePool(forSex = '牝', opts = {}, ctx = APP) {
  const ranch = ctx.ranch || [];
  const prof = opts.strategyProfile || loadStrategyProfile(ctx);
  const anchorKeys = collectBranchAnchorKeys(prof);
  const seen = new Set();
  const out = [];
  const push = (h) => {
    if (!h || !h.nameJp) return;
    const k = makeMatrixHorseKey(h);
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push(h);
  };

  if (forSex === '牡') {
    const mares = ranch.filter((h) => h && h.sex === '牝' && h.ranchStatus === '在籍中' && getRoleFromNote(h.note) !== '清倉');
    mares.sort((a, b) => {
      const aPri = (getEffectiveRole(a) === '王牌' ? 100 : 0) + (Number(a.subOutput || 0) * 5);
      const bPri = (getEffectiveRole(b) === '王牌' ? 100 : 0) + (Number(b.subOutput || 0) * 5);
      return bPri - aPri;
    });
    mares.slice(0, 12).forEach(push);
    return out;
  }

  const males = ranch.filter((h) => h && h.sex === '牡' && ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus) && getRoleFromNote(h.note) !== '清倉');
  const priOf = (s) => {
    const er = getEffectiveRole(s);
    const isAnc = anchorKeys.has(normKey(s.nameJp)) || anchorKeys.has(normKey(s.nameEn));
    let sc = 0;
    if (er === '王牌') sc += 200;
    if (isAnc) sc += 150;
    if (er === '副系') sc += 70;
    if (s.ranchStatus === '在籍中') sc += 50;
    else if (s.ranchStatus === '現役中') sc += 25;
    return sc;
  };
  const primary = males.filter((s) => getEffectiveRole(s) === '王牌' || anchorKeys.has(normKey(s.nameJp)) || anchorKeys.has(normKey(s.nameEn)))
    .sort((a, b) => priOf(b) - priOf(a));
  primary.forEach(push);

  if (opts.includeOutcross) {
    getOutcrossSiresList(ctx).forEach((o) => {
      const hit = ranch.find((r) => normKey(r.nameJp) === normKey(o.name)) || { nameJp: o.name, birthYear: o.birthYear || 0, sex: '牡', region: o.region || 'JP', _isOutcross: true };
      push(hit);
    });
  }
  if (out.length < 4) {
    males.filter((s) => s.ranchStatus === '在籍中').sort((a, b) => priOf(b) - priOf(a)).forEach(push);
  }
  return out.slice(0, 10);
}

/**
 * 純運算淘汰分析引擎（Zero-DOM，供 UI 與黃金回歸測試共用）
 */
export function buildCullAnalysisRows(opts = {}, ctx = APP) {
  const scope = opts.scope || 'mares';
  const region = opts.region || 'ALL';
  const verdictFilter = opts.verdictFilter || 'ALL';
  const sortBy = opts.sortBy || 'cull_score';
  const sortDir = opts.sortDir || 'desc';
  const q = String(opts.q || '').trim().toLowerCase();
  const gy = Number(ctx.gameYear) || 1972;

  const g = opts.graph || buildGraphIndex(ctx);
  const prof = opts.strategyProfile || loadStrategyProfile(ctx);
  const localMarks = opts.localMarks || loadLocalMarks();
  const bloodInv = opts.bloodInv || buildRanchBloodlineInventory(g, ctx, { includeWish: false, gameYear: gy });
  const meritMap = opts.meritMap || buildMareMeritMap(ctx);
  const offIdx = opts.offspringIdx || buildMasterOffspringIndex(ctx.master || []);
  const ageTh = getMareRetireAgeThresholds(ctx);

  const refSires = collectAceReferencePool('牝', { includeOutcross: Boolean(opts.includeOutcross), strategyProfile: prof }, ctx);
  const refMares = scope === 'stallions' || scope === 'all' ? collectAceReferencePool('牡', { strategyProfile: prof }, ctx) : [];
  const calcOpts = { graph: g, preset: ctx.preset || 'presetA', facilityMode: prof.facilityMode || 'NORM_3', strategyProfile: prof };

  const ranch = ctx.ranch || [];
  let candidates = ranch.filter((h) => {
    if (!h || !h.nameJp) return false;
    if (scope === 'mares') return h.sex === '牝' && h.ranchStatus === '在籍中';
    if (scope === 'stallions') return h.sex === '牡' && h.ranchStatus === '在籍中';
    if (scope === 'foals01') return h.ranchStatus === '幼駒';
    return ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus);
  });

  if (region !== 'ALL') candidates = candidates.filter((h) => (h.region || 'JP') === region);
  if (q) {
    candidates = candidates.filter((h) => {
      const fn = formatHorseName(h, { owned: true }, ctx);
      return `${h.nameJp || ''} ${fn.meta.en || ''} ${h.sireRaw || ''} ${h.damRaw || ''} ${h.note || ''}`.toLowerCase().includes(q);
    });
  }

  const allRows = candidates.map((h) => {
    const mHit = g.lookupMasterExact(h);
    const eff = mergeHorseWithMaster(h, mHit);
    const isHist = isHorseHistorical(h, mHit);
    const isOwn = isOwnHomebredHorse(h, null, ctx, mHit);
    const isMax79 = isHist && isHistoricalMaxCapsule(eff, mHit, prof, ctx);
    const fictEv = !isHist ? evaluateFictionalHorse(eff, { strategyProfile: prof }, ctx) : null;
    const rawRole = getRoleFromNote(h.note);
    const effRole = getEffectiveRole(h);
    const mark = getHorseMark(h, localMarks);
    const retCd = h.sex === '牝' ? calcBroodmareRetireCountdown(h, gy, mHit) : null;
    const ageVal = retCd && retCd.age !== null ? retCd.age : calcRelativeAge(h.birthYear, gy);
    const ageSpec = formatAgeBadgeSpec(ageVal, retCd, ctx);

    const sys = g.getSysOfHorse(h);
    const sysType = sys ? (sys.sysType || '無') : '無';
    const sysLabel = `${String((sys && sys.jp) || '不明').replace(/系$/, '').slice(0, 5)} ${sysType}`;
    const rare = calcHorseRareMetrics(eff, g, 'AUTO');
    const bInfo = bloodInv.getForHorse(eff);

    const fit3 = calcFit3Total(eff);
    const kodashi = Number(eff.subOutput || 0);
    const vitality = Number(h.vitality || 0);
    const drama = cleanPlaceholder(h.dramaFactor || '');
    const factorsText = cleanPlaceholder(eff.factorsRaw || (Array.isArray(eff.factors) ? eff.factors.join(' ') : ''));
    const factorCount = countAbilityFactors(eff);
    const uniqueTrait = cleanPlaceholder(eff.uniqueTrait || '');
    const hasUnique = uniqueTrait.includes('[固]') || Boolean(uniqueTrait);
    const femaleFamily = cleanPlaceholder(eff.femaleFamily || '');
    const coatInfo = parseCoatInfo(eff.coat, ctx, eff);
    const isSuperRareCoat = /白毛|尾花/.test(coatInfo.baseCoat || '');
    const merit = h.sex === '牝' ? meritMap.getForMare(h) : { total: 0, colts: 0, fillies: 0, names: [], keptDaughterCount: 0, needsDaughter: false, badgeText: '', title: '' };
    const futFoals = h.sex === '牝' ? findFutureHistoricalOffspring(mHit || h, offIdx, gy) : [];

    // Compute explosion vs reference ace pool
    const partners = h.sex === '牡' ? refMares : refSires;
    const pairScores = [];
    let maxExp = 0, sumExp = 0, validCnt = 0, cnt26 = 0, cnt28 = 0;
    partners.forEach((p) => {
      if (normKey(p.nameJp) === normKey(h.nameJp)) return;
      const res = h.sex === '牡' ? calcBreedingV51(h, p, calcOpts, ctx) : calcBreedingV51(p, h, calcOpts, ctx);
      if (res.forbidden || res.hasBlockedST) return;
      const ex = Number(res.explosion || 0);
      validCnt++; sumExp += ex;
      if (ex > maxExp) maxExp = ex;
      if (ex >= 26) cnt26++;
      if (ex >= 28) cnt28++;
      const isSp2 = (res.breakdown || []).some((b) => b.includes('SP昇華Lv2') || b.includes('SP昇華Lv3'));
      pairScores.push({ name: stripRanchPrefix(p.nameJp || '', ctx).slice(0, 5), fullName: p.nameJp, exp: ex, isSp2, isTriple: Boolean(res.isQualityTriple) });
    });
    pairScores.sort((a, b) => b.exp - a.exp);
    const avgExp = validCnt > 0 ? Number((sumExp / validCnt).toFixed(1)) : 0;
    const bestPair = pairScores[0] || null;

    // Protection & auto-cull scoring
    const protections = [];
    const reasons = [];
    let score = 35;

    if (futFoals.length) protections.push(`⚠️防ロスト(${futFoals[0].birthYear} ${futFoals[0].nameJp})`);
    if (merit.total >= 2) protections.push(`🏅功勳名母(優${merit.total})`);
    if (isSuperRareCoat) protections.push(`🤍稀有毛(${coatInfo.baseCoat})`);
    if (['王牌', '獨苗', '建系', '珍藏'].includes(effRole)) protections.push(`🏷️${ROLE_LABELS[effRole] || effRole}`);

    if (rawRole === '清倉') { score += 45; reasons.push('已標清倉'); }
    if (mark === '△') { score += 18; reasons.push('印記△'); }
    else if (mark === '★') { score -= 25; reasons.push('印★留用'); }
    else if (mark === '◎') { score -= 12; }

    if (h.sex === '牝' && h.ranchStatus === '在籍中' && ageVal !== null) {
      if (ageVal >= 20 || (retCd && retCd.seasonsLeft !== null && retCd.seasonsLeft <= 1)) { score += 36; reasons.push(`臨退(${ageVal}歲)`); }
      else if (ageVal >= ageTh.alertAge) { score += 24; reasons.push(`高齡≥${ageTh.alertAge}歲`); }
      else if (ageVal >= ageTh.warnAge) { score += 10; reasons.push(`預警≥${ageTh.warnAge}歲`); }
      else if (ageVal <= 9) { score -= 10; }
    }

    if (fictEv) {
      if (fictEv.tier === 'REJECT') { score += 32; reasons.push(`架空🔴${fictEv.reasons[0] || '淘汰'}`); }
      else if (fictEv.tier === 'KEEP') { score -= 22; reasons.push('架空🟢必留'); }
      else if (fictEv.tier === 'HOLD') { score -= 8; reasons.push('架空🟡保底'); }
    } else if (isMax79) {
      score -= 12;
    }

    if (partners.length > 0) {
      if (validCnt === 0) { score += 25; reasons.push('與主力全衝突/ST'); }
      else if (maxExp < 24) { score += 24; reasons.push(`主力最高爆僅${maxExp}`); }
      else if (maxExp < 26) { score += 14; reasons.push(`最高爆${maxExp}<26`); }
      else if (maxExp >= 29) { score -= 22; reasons.push(`核彈爆${maxExp}`); }
      if (avgExp >= 27) { score -= 14; reasons.push(`百搭均${avgExp}`); }
      if (validCnt > 0 && cnt26 === 0 && maxExp >= 24) { score += 8; reasons.push('無≥26配對'); }
    }

    if (kodashi > 0 && kodashi <= 4) { score += 14; reasons.push(`低仔出(${kodashi})`); }
    else if (kodashi >= 8) { score -= 14; reasons.push(`高仔出(${kodashi})`); }
    else if (kodashi >= 7) { score -= 6; }
    if (drama) score -= 6;
    if (vitality >= 8) score -= 6;
    if (factorCount >= 2) { score -= 10; reasons.push(`雙因子(${factorCount})`); }
    if (uniqueTrait.includes('[固]')) { score -= 8; reasons.push('[固]固有'); }
    if (femaleFamily) score -= 5;
    if (fit3 >= 20) score -= 6;

    if (h.sex === '牝') {
      if (bInfo.count >= 5) { score += 16; reasons.push(`${bInfo.parentName}溢出(${bInfo.count}母)`); }
      else if (bInfo.count === 4) { score += 8; reasons.push(`${bInfo.parentName}偏多(4母)`); }
      else if (bInfo.count <= 1) { score -= 14; reasons.push(`稀缺親系(${bInfo.count}母)`); }
    }
    if (rare.isRare) { score -= 8; reasons.push('零細系統'); }
    if (sysType === 'ST' || (sys && sys.blocked)) { score += 12; reasons.push('ST系'); }
    if (merit.total >= 2) score -= 26;
    else if (merit.total === 1) { score -= 12; reasons.push('已出主力×1'); }

    const cullScore = Math.max(0, Math.min(100, Math.round(score)));

    let verdict = 'KEEP';
    let suggestedRole = '';
    let defaultChecked = false;
    if (rawRole === '清倉') {
      verdict = 'CULL';
      suggestedRole = '清倉';
      defaultChecked = false;
    } else if (protections.length > 0) {
      if (h.sex === '牝' && ageVal !== null && (ageVal >= 20 || (retCd && retCd.seasonsLeft === 0))) {
        verdict = 'WATCH';
        reasons.unshift('受保護但臨退・請人工決定');
      } else {
        verdict = 'PROTECT';
      }
    } else if (cullScore >= 62) {
      verdict = 'CULL';
      suggestedRole = '清倉';
      defaultChecked = true;
    } else if (cullScore >= 42) {
      verdict = 'WATCH';
      suggestedRole = '';
    } else {
      verdict = 'KEEP';
      suggestedRole = effRole ? '' : '備援';
    }

    const stateStr = isMax79 ? '[79/S+]' : (!isHist ? formatCompactHoleSummary(eff, fictEv) : `SP:${cleanPlaceholder(eff.spGrade || eff.speed || '?')}`);

    return {
      key: makeMatrixHorseKey(h), horse: h, eff, isHist, isOwn, isMax79, fictEv,
      rawRole, effRole, mark, ageVal, retCd, ageSpec,
      sysLabel, sysType, rare, bInfo,
      maxExp, avgExp, cnt26, cnt28, validCnt, bestPair, topPairs: pairScores.slice(0, 3),
      stateStr, fit3, kodashi, vitality, drama,
      factorsText, factorCount, uniqueTrait, hasUnique, femaleFamily, coatInfo, isSuperRareCoat,
      merit, futFoals, protections, reasons: reasons.slice(0, 4),
      cullScore, verdict, suggestedRole, defaultChecked
    };
  });

  const counts = { total: allRows.length, CULL: 0, WATCH: 0, KEEP: 0, PROTECT: 0 };
  allRows.forEach((r) => { if (counts[r.verdict] !== undefined) counts[r.verdict]++; });

  let rows = verdictFilter === 'ALL' ? allRows : allRows.filter((r) => r.verdict === verdictFilter);
  const sign = sortDir === 'asc' ? 1 : -1;
  rows = rows.slice().sort((a, b) => {
    let va = 0, vb = 0;
    if (sortBy === 'age') { va = a.ageVal ?? -99; vb = b.ageVal ?? -99; }
    else if (sortBy === 'max_exp') { va = a.maxExp; vb = b.maxExp; }
    else if (sortBy === 'kodashi') { va = a.kodashi; vb = b.kodashi; }
    else if (sortBy === 'blood') { va = a.bInfo ? a.bInfo.count : 0; vb = b.bInfo ? b.bInfo.count : 0; }
    else { va = a.cullScore; vb = b.cullScore; }
    if (va !== vb) return (va - vb) * sign;
    return (b.cullScore - a.cullScore) || compareGojuon(a.horse.nameJp || '', b.horse.nameJp || '');
  });

  return { rows, allRows, counts, refPartners: scope === 'stallions' ? refMares : refSires, ageTh, bloodInv };
}

export function buildCullReviewPacket(analysis, ctx = APP) {
  const gy = Number(ctx.gameYear) || 1972;
  const lines = [
    `--- # [${gy}年 牧場淘汰換血複判表（高齡門檻≥${analysis.ageTh.alertAge}歲・參考主力${analysis.refPartners.length}匹）]`,
    `統計：共${analysis.counts.total}匹｜🔴建議淘汰:${analysis.counts.CULL}｜🟡觀察:${analysis.counts.WATCH}｜🟢留用:${analysis.counts.KEEP}｜🛡️受保護:${analysis.counts.PROTECT}`,
    '|馬名|齡|區/角|血統(同親系)|主力爆(最高/均/≥26)|能力/體質|因子/固有/毛|仔/活/劇|實產/防ロスト|建議(分)與理由|',
    '|---|---|---|---|---|---|---|---|---|---|'
  ];
  (analysis.rows || []).slice(0, 60).forEach((r) => {
    const fn = formatHorseName(r.horse, { owned: true, langMode: 'bilingual' }, ctx);
    const nm = fn.secondary ? `${fn.primary}(${fn.secondary})` : fn.primary;
    const bp = r.bestPair ? `${r.maxExp}(${r.bestPair.name})/${r.avgExp}/${r.cnt26}` : '-';
    const bld = `${r.sysLabel}(${r.bInfo.count}母)`;
    const fac = [r.factorsText.slice(0, 8), r.uniqueTrait.includes('[固]') ? '[固]' : '', r.isSuperRareCoat ? r.coatInfo.baseCoat : ''].filter(Boolean).join('/') || '-';
    const out = [r.merit.badgeText, r.futFoals.length ? `⚠️${r.futFoals[0].birthYear}${r.futFoals[0].nameJp}` : ''].filter(Boolean).join(' ') || '-';
    const vm = CULL_VERDICT_META[r.verdict] || CULL_VERDICT_META.WATCH;
    const rsn = [...r.protections, ...r.reasons].slice(0, 3).join('、') || '-';
    lines.push(`|${nm}|${r.ageSpec.text}|${r.horse.region || 'JP'}/${r.effRole || '無'}${r.mark || ''}|${bld}|${bp}|${r.stateStr} 計${r.fit3}|${fac}|仔${r.kodashi}${r.vitality ? `/活${r.vitality}` : ''}${r.drama ? '/劇' : ''}|${out}|${vm.label}(${r.cullScore}) ${rsn}|`);
  });
  return lines.join('\n');
}

const CULL_UI = {
  scope: 'mares', region: 'ALL', verdictFilter: 'ALL',
  includeOutcross: false, sortBy: 'cull_score', sortDir: 'desc', q: '',
  checked: new Set(), actions: new Map(), seededScope: ''
};

export function renderCullSubTab(container, opts = {}) {
  if (!container) return;
  const onRerender = opts.onRerender || (() => renderCullSubTab(container, opts));
  const res = buildCullAnalysisRows({
    scope: CULL_UI.scope, region: CULL_UI.region, verdictFilter: CULL_UI.verdictFilter,
    includeOutcross: CULL_UI.includeOutcross, sortBy: CULL_UI.sortBy, sortDir: CULL_UI.sortDir, q: CULL_UI.q
  }, APP);

  const seedKey = `${CULL_UI.scope}_${APP.gameYear}`;
  if (CULL_UI.seededScope !== seedKey) {
    CULL_UI.seededScope = seedKey;
    CULL_UI.checked.clear();
    CULL_UI.actions.clear();
    res.allRows.forEach((r) => {
      if (r.defaultChecked) {
        CULL_UI.checked.add(r.key);
        CULL_UI.actions.set(r.key, r.suggestedRole || '清倉');
      } else if (r.suggestedRole) {
        CULL_UI.actions.set(r.key, r.suggestedRole);
      }
    });
  }

  const refNames = res.refPartners.slice(0, 6).map((p) => stripRanchPrefix(p.nameJp || '', APP).slice(0, 5)).join('、');
  const S_BDG = 'font-size:10px;padding:1px 5px';

  container.innerHTML = `<div class="card" style="padding:9px 10px;margin-bottom:8px;border-color:rgba(248,113,113,0.4)">
    <div class="card-hd" style="margin-bottom:6px">
      <div class="card-title">🧹 淘汰換血決策工作台 <span class="muted" style="font-size:11px;font-weight:400">（高齡紅燈 ≥${res.ageTh.alertAge}歲・黃燈 ≥${res.ageTh.warnAge}歲｜自動保護 ⚠️防ロスト／🏅優2+／白毛尾花／保護角色）</span></div>
      <div class="ctl-row" style="margin:0;gap:5px">
        <button type="button" class="btn sm warn" id="cullChkRed">✨ 勾選全部🔴建議淘汰 (${res.counts.CULL})</button>
        <button type="button" class="btn sm success" id="cullApplyBtn" ${CULL_UI.checked.size ? '' : 'disabled'}>✅ 套用已勾選 (${CULL_UI.checked.size}) → 待存條</button>
        <button type="button" class="btn sm primary" id="cullCopyAi">📋 複製評估表(送AI)</button>
      </div>
    </div>
    <div class="grid-4" style="margin-bottom:7px">
      <button type="button" class="prog-box cull-vf" data-vf="CULL" style="text-align:left;cursor:pointer;border-color:${CULL_UI.verdictFilter === 'CULL' ? 'var(--red)' : 'var(--border)'}"><div class="muted" style="font-size:11px">🔴 建議淘汰</div><div style="font-size:17px;font-weight:800;color:var(--red)">${res.counts.CULL} <span class="muted" style="font-size:11px">匹</span></div></button>
      <button type="button" class="prog-box cull-vf" data-vf="WATCH" style="text-align:left;cursor:pointer;border-color:${CULL_UI.verdictFilter === 'WATCH' ? 'var(--gold)' : 'var(--border)'}"><div class="muted" style="font-size:11px">🟡 觀察待定</div><div style="font-size:17px;font-weight:800;color:var(--gold)">${res.counts.WATCH} <span class="muted" style="font-size:11px">匹</span></div></button>
      <button type="button" class="prog-box cull-vf" data-vf="KEEP" style="text-align:left;cursor:pointer;border-color:${CULL_UI.verdictFilter === 'KEEP' ? 'var(--green)' : 'var(--border)'}"><div class="muted" style="font-size:11px">🟢 建議留用</div><div style="font-size:17px;font-weight:800;color:var(--green)">${res.counts.KEEP} <span class="muted" style="font-size:11px">匹</span></div></button>
      <button type="button" class="prog-box cull-vf" data-vf="PROTECT" style="text-align:left;cursor:pointer;border-color:${CULL_UI.verdictFilter === 'PROTECT' ? 'var(--purple)' : 'var(--border)'}"><div class="muted" style="font-size:11px">🛡️ 受保護(防誤賣)</div><div style="font-size:17px;font-weight:800;color:var(--accent)">${res.counts.PROTECT} <span class="muted" style="font-size:11px">匹</span></div></button>
    </div>
    <div class="ctl-row" style="margin:0;gap:5px">
      ${[['mares', '🐴 繁殖母馬'], ['foals01', '🌱 01自家幼駒'], ['stallions', '🐎 在籍種馬'], ['all', '📋 全牧場']].map(([k, l]) => `<button type="button" class="chip sm cull-scope ${CULL_UI.scope === k ? 'active' : ''}" data-sc="${k}">${l}</button>`).join('')}
      <select id="cullReg" class="w-auto">${[['ALL', '全區'], ['JP', 'JP'], ['US', 'US'], ['EU', 'EU']].map(([k, l]) => `<option value="${k}" ${CULL_UI.region === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select id="cullVfSel" class="w-auto">${[['ALL', `全部狀態(${res.counts.total})`], ['CULL', '🔴建議淘汰'], ['WATCH', '🟡觀察待定'], ['KEEP', '🟢建議留用'], ['PROTECT', '🛡️受保護']].map(([k, l]) => `<option value="${k}" ${CULL_UI.verdictFilter === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select id="cullSort" class="w-auto">${[['cull_score', '淘汰優先度'], ['age', '年齡'], ['max_exp', '與主力最高爆'], ['kodashi', '仔出'], ['blood', '同親系匹數']].map(([k, l]) => `<option value="${k}" ${CULL_UI.sortBy === k ? 'selected' : ''}>排:${l}</option>`).join('')}</select>
      <button type="button" class="btn sm" id="cullDir">${CULL_UI.sortDir === 'desc' ? '↓高→低' : '↑低→高'}</button>
      ${CULL_UI.scope !== 'stallions' ? `<label class="chk-lbl"><input type="checkbox" id="cullIncOut" ${CULL_UI.includeOutcross ? 'checked' : ''} class="w-auto">含08副系對算</label>` : ''}
      <input type="search" id="cullQ" value="${escHtml(CULL_UI.q)}" placeholder="搜馬名/父/母..." style="width:125px;padding:2px 6px;font-size:11.5px">
      ${CULL_UI.checked.size ? '<button type="button" class="btn sm" id="cullClrChk">✕清勾</button>' : ''}
    </div>
    <div class="muted" style="font-size:10.5px;margin-top:5px">💥 參考主力池 (${res.refPartners.length} 匹)：${escHtml(refNames || '尚無')}${res.refPartners.length > 6 ? ' 等' : ''}｜勾選並套用只會寫入 <strong>[角:清倉]</strong> 等角色暫存，不直接刪馬，確認無誤再按底部「確認更新」。</div>
  </div>
  <div class="card" style="padding:6px"><div class="tbl-wrap"><table>
    <thead><tr>
      <th style="width:24px;text-align:center">☑</th>
      <th>馬名 / 齡 / 角色</th>
      <th>血統與庫存</th>
      <th style="text-align:center">與主力爆發</th>
      <th>基本能力 / 體質</th>
      <th>因子 / 固有 / 毛色</th>
      <th style="text-align:center">繁殖力</th>
      <th>實際產出 / 防ロスト</th>
      <th>系統建議與動作</th>
    </tr></thead>
    <tbody>${res.rows.map((r) => {
      const vm = CULL_VERDICT_META[r.verdict] || CULL_VERDICT_META.WATCH;
      const curAct = CULL_UI.actions.has(r.key) ? CULL_UI.actions.get(r.key) : (r.suggestedRole || '清倉');
      const bCls = r.bInfo.count === 0 ? 'b-ok' : (r.bInfo.count === 1 ? 'b-sp' : (r.bInfo.count >= 4 ? 'b-danger' : 'b-muted'));
      const tipPairs = r.topPairs.map((p) => `${p.fullName}:${p.exp}${p.isSp2 ? '★' : ''}${p.isTriple ? '🔥' : ''}`).join('｜');
      return `<tr style="${r.verdict === 'CULL' ? 'background:rgba(239,68,68,0.06)' : (r.verdict === 'PROTECT' ? 'background:rgba(139,92,246,0.05)' : '')}">
        <td style="text-align:center"><input type="checkbox" class="cull-chk w-auto" data-ck="${escHtml(r.key)}" ${CULL_UI.checked.has(r.key) ? 'checked' : ''}></td>
        <td>
          <strong>${formatHorseNameHtml(r.horse, { owned: true, withTts: true }, APP)}</strong>
          <span class="badge" style="${S_BDG};${r.ageSpec.styleCss}" title="${escHtml(r.ageSpec.title)}">${escHtml(r.ageSpec.text)}</span>
          <div class="muted" style="font-size:10px">${r.horse.region || 'JP'}・${escHtml(r.horse.ranchStatus || '')}・${r.effRole ? escHtml(ROLE_LABELS[r.effRole] || r.effRole) : '未設角'}${r.mark ? `・印${r.mark}` : ''}</div>
        </td>
        <td style="font-size:11px">
          <div><span class="badge ${r.sysType === 'ST' ? 'b-st' : 'b-sp'}" style="${S_BDG}">${escHtml(r.sysLabel)}</span>${r.rare.isRare ? ` <span class="badge b-rare-sys" style="${S_BDG}">零細</span>` : ''}</div>
          <div style="margin-top:2px"><span class="badge ${bCls}" style="${S_BDG}" title="牧場已持有同親系統(${escHtml(r.bInfo.parentName)})母馬數">${escHtml(r.bInfo.parentName.slice(0, 5))}:${escHtml(r.bInfo.badgeText)}</span></div>
        </td>
        <td style="text-align:center;font-size:11px" title="${escHtml(tipPairs || '無有效主力配對')}">
          <div style="font-weight:800;color:${r.maxExp >= 29 ? 'var(--green)' : (r.maxExp >= 26 ? 'var(--accent)' : (r.maxExp > 0 ? 'var(--red)' : 'var(--muted)'))}">${r.maxExp || '-'} ${r.bestPair ? `<span class="muted" style="font-weight:400;font-size:9.5px">(${escHtml(r.bestPair.name)})</span>` : ''}</div>
          <div class="muted" style="font-size:10px">均${r.avgExp || '-'}｜≥26:${r.cnt26}</div>
        </td>
        <td style="font-size:11px">
          <div>${r.isMax79 ? '<span class="badge b-ace" style="' + S_BDG + '">[79/S+]</span>' : `<strong>${escHtml(r.stateStr)}</strong>`}${r.fictEv && r.fictEv.tier !== 'UNKNOWN' ? ` <span class="badge ${r.fictEv.tier === 'KEEP' ? 'b-fict-keep' : (r.fictEv.tier === 'HOLD' ? 'b-fict-hold' : 'b-fict-reject')}" style="${S_BDG}">${escHtml(r.fictEv.label)}</span>` : ''}</div>
          <div class="muted" style="font-size:10px">瞬消持計:${r.fit3}｜${r.isHist ? '史實' : '架空'}</div>
        </td>
        <td style="font-size:10.5px">
          <div>${r.factorsText ? `<span class="badge b-muted" style="${S_BDG}">${escHtml(r.factorsText.slice(0, 12))}</span>` : '<span class="muted">無因子</span>'}</div>
          <div style="margin-top:2px">${r.uniqueTrait.includes('[固]') ? `<span class="badge b-warn" style="${S_BDG}">⭐[固]</span> ` : ''}${r.femaleFamily ? `<span class="badge b-purple" style="${S_BDG}">名牝</span> ` : ''}${r.coatInfo.isRare ? `<span class="badge b-coat-flaxen" style="${S_BDG}">${escHtml(r.coatInfo.baseCoat)}</span>` : ''}</div>
        </td>
        <td style="text-align:center;font-size:11px;white-space:nowrap">
          <div><span class="badge ${r.kodashi >= 7 ? 'b-ok' : (r.kodashi > 0 && r.kodashi <= 4 ? 'b-danger' : 'b-muted')}" style="${S_BDG}">仔:${r.kodashi || '-'}</span></div>
          <div class="muted" style="font-size:10px">${r.vitality ? `活${r.vitality}` : ''}${r.drama ? ' 🎭劇' : ''}</div>
        </td>
        <td style="font-size:10.5px">
          ${r.merit.total > 0 ? `<span class="badge b-ace" style="${S_BDG}" title="${escHtml(r.merit.title)}">${escHtml(r.merit.badgeText)}</span>` : '<span class="muted">無主力產駒</span>'}
          ${r.merit.needsDaughter ? ` <span class="badge b-warn" style="${S_BDG}">🌱缺直女</span>` : ''}
          ${r.futFoals.length ? `<div style="margin-top:2px"><span class="badge b-danger" style="${S_BDG}" title="${escHtml(r.futFoals.map((f) => `${f.birthYear} ${f.nameJp}`).join('、'))}">⚠️${r.futFoals[0].birthYear} ${escHtml(r.futFoals[0].nameJp)}</span></div>` : ''}
        </td>
        <td style="font-size:10.5px;min-width:165px">
          <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">
            <span class="badge ${vm.cls}" style="${S_BDG}">${vm.label} (${r.cullScore})</span>
            <select class="reg-sel cull-act-sel" data-ck="${escHtml(r.key)}" style="font-size:10.5px;padding:1px 4px">
              ${[['清倉', '❌設清倉'], ['備援', '🛡️留備援'], ['珍藏', '🎀改珍藏'], ['王牌', '👑升王牌'], ['', '清除角色']].map(([v, l]) => `<option value="${v}" ${curAct === v ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
          <div class="muted" style="font-size:10px;margin-top:2px">${escHtml([...r.protections, ...r.reasons].slice(0, 3).join('・') || '各項均衡')}</div>
        </td>
      </tr>`;
    }).join('') || '<tr><td colspan="9" class="muted">目前篩選條件下無馬匹。</td></tr>'}</tbody>
  </table></div></div>`;

  const bind = (sel, ev, fn) => container.querySelector(sel)?.addEventListener(ev, fn);
  container.querySelectorAll('.cull-scope').forEach((b) => b.addEventListener('click', () => { CULL_UI.scope = b.dataset.sc; onRerender(); }));
  container.querySelectorAll('.cull-vf').forEach((b) => b.addEventListener('click', () => { CULL_UI.verdictFilter = CULL_UI.verdictFilter === b.dataset.vf ? 'ALL' : b.dataset.vf; onRerender(); }));
  bind('#cullReg', 'change', (e) => { CULL_UI.region = e.target.value; onRerender(); });
  bind('#cullVfSel', 'change', (e) => { CULL_UI.verdictFilter = e.target.value; onRerender(); });
  bind('#cullSort', 'change', (e) => {
    CULL_UI.sortBy = e.target.value;
    CULL_UI.sortDir = (e.target.value === 'max_exp' || e.target.value === 'kodashi') ? 'asc' : 'desc';
    onRerender();
  });
  bind('#cullDir', 'click', () => { CULL_UI.sortDir = CULL_UI.sortDir === 'desc' ? 'asc' : 'desc'; onRerender(); });
  bind('#cullIncOut', 'change', (e) => { CULL_UI.includeOutcross = e.target.checked; onRerender(); });
  bind('#cullQ', 'change', (e) => { CULL_UI.q = e.target.value; onRerender(); });
  bind('#cullClrChk', 'click', () => { CULL_UI.checked.clear(); onRerender(); });
  bind('#cullChkRed', 'click', () => {
    res.allRows.forEach((r) => {
      if (r.verdict === 'CULL' && r.rawRole !== '清倉') {
        CULL_UI.checked.add(r.key);
        CULL_UI.actions.set(r.key, '清倉');
      }
    });
    toast(`✨ 已勾選全部「🔴建議淘汰」共 ${CULL_UI.checked.size} 匹`);
    onRerender();
  });
  container.querySelectorAll('.cull-chk').forEach((chk) => chk.addEventListener('change', () => {
    if (chk.checked) CULL_UI.checked.add(chk.dataset.ck); else CULL_UI.checked.delete(chk.dataset.ck);
    const btn = container.querySelector('#cullApplyBtn');
    if (btn) { btn.disabled = CULL_UI.checked.size === 0; btn.textContent = `✅ 套用已勾選 (${CULL_UI.checked.size}) → 待存條`; }
  }));
  container.querySelectorAll('.cull-act-sel').forEach((sel) => sel.addEventListener('change', () => {
    CULL_UI.actions.set(sel.dataset.ck, sel.value);
    CULL_UI.checked.add(sel.dataset.ck);
    const chk = container.querySelector(`.cull-chk[data-ck="${sel.dataset.ck}"]`);
    if (chk) chk.checked = true;
    const btn = container.querySelector('#cullApplyBtn');
    if (btn) { btn.disabled = false; btn.textContent = `✅ 套用已勾選 (${CULL_UI.checked.size}) → 待存條`; }
  }));
  bind('#cullApplyBtn', 'click', async () => {
    if (!CULL_UI.checked.size) return toast('請先勾選欲處理的馬匹');
    const byRole = new Map();
    const rowByKey = new Map(res.allRows.map((r) => [r.key, r]));
    let total = 0;
    CULL_UI.checked.forEach((k) => {
      const r = rowByKey.get(k);
      if (!r) return;
      const targetRole = CULL_UI.actions.has(k) ? CULL_UI.actions.get(k) : (r.suggestedRole || '清倉');
      if (!byRole.has(targetRole)) byRole.set(targetRole, []);
      byRole.get(targetRole).push({ nameJp: r.horse.nameJp, birthYear: Number(r.horse.birthYear) || 0 });
      total++;
    });
    if (!total) return;
    for (const [role, items] of byRole.entries()) {
      await applyBatchRoleChange(items, role);
    }
    CULL_UI.checked.clear();
    toast(`✅ 已將 ${total} 匹決策送入底部待存條（確認無誤再按「確認更新」寫入雲端）`, 2800);
    onRerender();
  });
  bind('#cullCopyAi', 'click', async () => {
    const txt = buildCullReviewPacket(res, APP);
    await navigator.clipboard.writeText(txt).catch(() => {});
    toast(`📋 已複製淘汰評估表（${res.rows.length}匹）至剪貼簿！`);
  });
}
