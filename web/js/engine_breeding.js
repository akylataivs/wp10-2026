/**
 * WP10 2026 V5.4.3 — Pure Zero-DOM Engine 2/3：engine_breeding.js
 * 100% 實機校準爆發力與選妃綜合評分引擎 + V5.4.3 升級：
 * - 透過 lookupMasterExact() + mergeHorseWithMaster() 為 01 牧場空缺七角/毛色/因子自動安全回退主庫（SP=79 鎖定 S+ 嚴防誤觸疾風/稲妻）
 * - 維持 countAbilityFactors() 排除 SP/ST 系統前綴、三洲同區配種檢核與所有 12 項實機爆發力公式
 */

import { APP } from './api.js';
import { countAbilityFactors, mergeHorseWithMaster } from './engine_params.js';
import { normKey, getBreedParam, getSchedParam, buildGraphIndex, evaluateCoatBreeding, extractMasterHex7, parseCoatInfo } from './engine_graph.js';

const GRADE_A_PLUS_SET = new Set(['S+', 'S', 'A+', 'A']);
const GRADE_D_MINUS_SET = new Set(['D+', 'D', 'E+', 'E', 'F+', 'F', 'G+', 'G']);

function normSubGrade(v) { return String(v || '').trim().toUpperCase(); }

function evalShippuInazuma(sire, dam, ctx) {
  const sh = extractMasterHex7(sire || {});
  const dh = extractMasterHex7(dam || {});
  const sShun = normSubGrade(sh.shunpatsu), sKon = normSubGrade(sh.konjo);
  const dShun = normSubGrade(dh.shunpatsu), dKon = normSubGrade(dh.konjo);
  if (!sShun || !sKon || !dShun || !dKon) return null;

  const sc = parseCoatInfo(sire && sire.coat, ctx, sire);
  const dc = parseCoatInfo(dam && dam.coat, ctx, dam);

  if (GRADE_A_PLUS_SET.has(sShun) && GRADE_A_PLUS_SET.has(dShun) && GRADE_D_MINUS_SET.has(sKon) && GRADE_D_MINUS_SET.has(dKon)) {
    const isShin = sc.isLightInazuma && dc.isLightInazuma;
    return { key: isShin ? 'SHIN_INAZUMA' : 'INAZUMA', bonus: isShin ? 12 : 6, label: isShin ? '⚡真稲妻配合 (+12)' : '⚡稲妻配合 (+6)' };
  }
  if (GRADE_A_PLUS_SET.has(sKon) && GRADE_A_PLUS_SET.has(dKon) && GRADE_D_MINUS_SET.has(sShun) && GRADE_D_MINUS_SET.has(dShun)) {
    const isShin = sc.isDarkShippu && dc.isDarkShippu;
    return { key: isShin ? 'SHIN_SHIPPU' : 'SHIPPU', bonus: isShin ? 12 : 6, label: isShin ? '🌪️真疾風配合 (+12)' : '🌪️疾風配合 (+6)' };
  }
  return null;
}

function countSpFactors(horse) {
  if (!horse) return 0;
  const raw = Array.isArray(horse.factors) ? horse.factors.join(' ') : String(horse.factorsRaw || '');
  const m = raw.match(/スピ|speed/gi);
  return m ? m.length : 0;
}

function countAllFactors(horse) { return countAbilityFactors(horse); }

function isEstablishedAncestor(obj, g) {
  if (!obj) return false;
  const tier = String(obj.stallionFactorTier || '');
  if (tier.includes('世界') || tier.includes('大種') || tier.includes('名種')) return true;
  const direct = g.sysByKey.get(normKey(obj.nameJp)) || g.sysByKey.get(normKey(obj.nameEn));
  if (direct) return true;
  return countAllFactors(obj) >= 2 && (obj.sex !== '牝');
}

function checkNicksMatch(sireSys, targetSys, g) {
  if (!sireSys || !targetSys || !sireSys.nicksTargets) return false;
  const targets = sireSys.nicksTargets.split(/[,，、/|]+/).map((x) => normKey(x.replace(/系$/, '')));
  const keys = [normKey(targetSys.jp), normKey(targetSys.key), normKey(g.getParentSysName(targetSys))];
  return keys.some((k) => k && targets.includes(k));
}

export function calcBreedingV51(sire, dam, opts = {}, ctx = APP) {
  const g = opts.graph || buildGraphIndex(ctx);
  const effSire = mergeHorseWithMaster(sire, typeof g.lookupMasterExact === 'function' ? g.lookupMasterExact(sire) : null);
  const effDam = mergeHorseWithMaster(dam, typeof g.lookupMasterExact === 'function' ? g.lookupMasterExact(dam) : null);
  const preset = opts.preset || ctx.preset || 'presetA';
  const simTop10 = Boolean(opts.simTop10);
  const simSire3C = Boolean(opts.simTripleCrown);
  const estKijun = opts.estKijun !== undefined ? Boolean(opts.estKijun) : Boolean(getSchedParam('ESTIMATE_KIJUN_KOUBAI', false, ctx));

  const sPed = g.resolvePed3(sire);
  const dPed = g.resolvePed3(dam);

  const sNk = normKey(sire.nameJp || sire.nameEn);
  const sfNk = normKey(sPed.f ? sPed.f.nameJp : sire.sireRaw);
  const dmfNk = normKey(dPed.f ? dPed.f.nameJp : dam.sireRaw);

  const forbidden = Boolean((sNk && dmfNk && sNk === dmfNk) || (sfNk && dmfNk && sfNk === dmfNk));
  const sireRegion = sire.region || 'JP';
  const damRegion = dam.region || 'JP';
  const regionMismatch = Boolean(sire.region && dam.region && sireRegion !== damRegion);

  let explosion = 0, subparaBonus = 0;
  const breakdown = [], adviceBadges = [], warnings = [], pedHints = [];
  if (forbidden) warnings.push('⛔ 種付不可（父＝母父 或 父父＝母父，實機禁止配種）');

  const gen3Anc8 = [sPed.ff, sPed.fm, sPed.mf, sPed.mm, dPed.ff, dPed.fm, dPed.mf, dPed.mm];
  const parentSysSet = new Set();
  const sysTypesAll = [];
  let missingGen3Slots = 0;
  const sireGen1Sys = g.getSysOfHorse(sire);
  const damGen1Sys = g.getSysOfHorse(dam);
  const sffSys = g.getSysOfHorse(sPed.ff), smfSys = g.getSysOfHorse(sPed.mf);
  const dffSys = g.getSysOfHorse(dPed.ff), dmfSys = g.getSysOfHorse(dPed.mf);

  gen3Anc8.forEach((anc) => {
    if (!anc || (!anc.nameJp && !anc.nameEn)) { missingGen3Slots++; return; }
    const sys = g.getSysOfHorse(anc);
    if (sys) { parentSysSet.add(g.getParentSysName(sys)); sysTypesAll.push(sys.sysType || '無'); }
    else parentSysSet.add('UNK_' + normKey(anc.nameJp || anc.nameEn));
  });

  const bloodCount = Math.min(8, parentSysSet.size);
  if (bloodCount >= 8) { const v = Number(getBreedParam('BLOOD_8', preset, 8, ctx)); explosion += v; breakdown.push(`血脈活性化8 (+${v})`); }
  else if (bloodCount === 7) { const v = Number(getBreedParam('BLOOD_7', preset, 6, ctx)); explosion += v; breakdown.push(`血脈活性化7 (+${v})`); }
  else if (bloodCount === 6) { const v = Number(getBreedParam('BLOOD_6', preset, 4, ctx)); explosion += v; breakdown.push(`血脈活性化6 (+${v})`); }

  const damMissingPed = dPed.missingCount || 0;
  const damMissingGen2 = dPed.missingGen2Count || 0;
  const damMissingGen3 = dPed.missingGen3Count || 0;
  if (damMissingGen2 > 0) pedHints.push(`母祖輩缺 ${damMissingGen2}/4 格（活性化保守計）`);
  else if (damMissingGen3 >= 4) pedHints.push(`母4代缺 ${damMissingGen3}/8 格（不影響活性化）`);

  const sireAncMap = new Map();
  const addAnc = (map, obj, depth) => {
    if (!obj) return;
    const k = normKey(obj.nameJp || obj.nameEn);
    if (!k) return;
    if (!map.has(k)) map.set(k, { obj, depths: [] });
    map.get(k).depths.push(depth);
  };
  addAnc(sireAncMap, effSire, 1); addAnc(sireAncMap, sPed.f, 2); addAnc(sireAncMap, sPed.m, 2);
  [sPed.ff, sPed.fm, sPed.mf, sPed.mm].forEach((x) => addAnc(sireAncMap, x, 3));
  (sPed.g3Objs || []).forEach((x) => addAnc(sireAncMap, x, 4));

  const damAncMap = new Map();
  addAnc(damAncMap, effDam, 1); addAnc(damAncMap, dPed.f, 2); addAnc(damAncMap, dPed.m, 2);
  [dPed.ff, dPed.fm, dPed.mf, dPed.mm].forEach((x) => addAnc(damAncMap, x, 3));
  (dPed.g3Objs || []).forEach((x) => addAnc(damAncMap, x, 4));

  let inbredPct = 0, inbredDanger = 0, commonSpFactors = 0, has3x4 = false;
  const commonNames = [];

  sireAncMap.forEach((sv, k) => {
    if (!damAncMap.has(k)) return;
    const dv = damAncMap.get(k);
    commonNames.push(sv.obj.nameJp || sv.obj.nameEn || k);
    commonSpFactors += Math.max(countSpFactors(sv.obj), countSpFactors(dv.obj));
    sv.depths.forEach((sd) => {
      dv.depths.forEach((dd) => {
        inbredPct += (Math.pow(0.5, sd) + Math.pow(0.5, dd)) * 100;
        if ((sd === 3 && dd === 4) || (sd === 4 && dd === 3)) has3x4 = true;
        if (sd + dd <= 5) inbredDanger += 3;
        else if (sd + dd === 6) inbredDanger += 2;
        else inbredDanger += 1;
      });
    });
  });
  inbredPct = Number(inbredPct.toFixed(2));
  if (bloodCount >= 8) inbredDanger = Math.max(0, inbredDanger - 2);

  const allowMiracle = Boolean(getBreedParam('ALLOW_MIRACLE_3X4', preset, false, ctx));
  const isMiracleBlood = (Math.abs(inbredPct - 18.75) < 0.05) || (has3x4 && inbredPct >= 18.0 && inbredPct <= 19.5);

  if (commonNames.length === 0) {
    const v = Number(getBreedParam('OUTCROSS_BONUS', preset, 1, ctx));
    explosion += v; breakdown.push(`完全異系0% (+${v})`);
  } else if (isMiracleBlood && allowMiracle) {
    const baseM = Number(getBreedParam('MIRACLE_BASE_BONUS', preset, 3, ctx));
    const spAdd = commonSpFactors * Number(getBreedParam('INBRED_SP_FACTOR', preset, 3, ctx));
    explosion += baseM + spAdd;
    breakdown.push(`奇跡の血量18.75% (+${baseM}${spAdd > 0 ? `, スピ+${spAdd}` : ''})`);
  } else {
    warnings.push(`⚠️ 近親 ${inbredPct}%（危險度${inbredDanger}・共通:${commonNames.slice(0, 2).join('/')}）`);
  }

  const hasBlockedST = Boolean((damGen1Sys && (damGen1Sys.sysType === 'ST' || damGen1Sys.blocked)) || sysTypesAll.includes('ST'));
  const shiftWarn = g.getShiftWarn(dam);
  const hasFutureSTShift = Boolean(shiftWarn && shiftWarn.includes('轉 ST'));

  if (!hasBlockedST && sireGen1Sys && sireGen1Sys.sysType === 'SP' && damGen1Sys && damGen1Sys.sysType === 'SP') {
    const gen2AllSP = [sffSys, smfSys, dffSys, dmfSys].every((s) => s && s.sysType === 'SP');
    const gen3AllSP = gen2AllSP && missingGen3Slots === 0 && gen3Anc8.every((a) => { const s = g.getSysOfHorse(a); return s && s.sysType === 'SP'; });
    if (gen3AllSP) { explosion += 5; breakdown.push('SP昇華Lv3 (+5)'); }
    else if (gen2AllSP) { const v = Number(getBreedParam('SP_SUBL_LV2', preset, 3, ctx)); explosion += v; breakdown.push(`SP昇華Lv2 (+${v})`); }
    else { const v = Number(getBreedParam('SP_SUBL_LV1', preset, 1, ctx)); explosion += v; breakdown.push(`SP昇華Lv1 (+${v})`); }
  }
  if (hasBlockedST) warnings.push('🔴 含 ST 系／黑名單（中斷 SP 昇華）');
  if (shiftWarn) { if (hasFutureSTShift) warnings.push(shiftWarn); else adviceBadges.push(shiftWarn); }

  if ((Boolean(effSire.hasTripleCrown) || simSire3C) && Boolean(effDam.hasTripleCrown)) {
    const v = Number(getBreedParam('TRIPLE_CROWN', preset, 4, ctx));
    explosion += v; breakdown.push(`3冠配合(雙三冠) (+${v})`);
  }

  const sireSideAnc = [effSire, sPed.f, sPed.ff, sPed.mf, sPed.g3Objs[0], sPed.g3Objs[2], sPed.g3Objs[4], sPed.g3Objs[6]];
  const damSideAnc = [dPed.f, dPed.ff, dPed.mf, dPed.g3Objs[0], dPed.g3Objs[2], dPed.g3Objs[4], dPed.g3Objs[6]];
  let sireEst = 0, damEst = 0;
  sireSideAnc.forEach((a) => { if (isEstablishedAncestor(a, g)) sireEst++; });
  damSideAnc.forEach((a) => { if (isEstablishedAncestor(a, g)) damEst++; });
  const vitalitySourceBonus = Math.min(8, sireEst + damEst);
  if (vitalitySourceBonus > 0) {
    explosion += vitalitySourceBonus; subparaBonus += Math.round(vitalitySourceBonus * 0.5);
    breakdown.push(`活力源化 (+${vitalitySourceBonus})`);
  }

  const damSireObj = dPed.f;
  const damSireSys = damGen1Sys;
  if (damSireSys && (damSireSys.status.includes('確立') || damSireSys.isParent || damSireSys.isWorld)) {
    const isGood2 = countAllFactors(damSireObj) >= 2 || (damSireObj && String(damSireObj.stallionFactorTier || '').includes('大種'));
    let dsVal = isGood2 ? 4 : Number(getBreedParam('DAMS_SIRE_GOOD', preset, 2, ctx));
    if (isGood2 && dsVal < 4) dsVal = 4;
    const worldAdd = damSireSys.isWorld ? 1 : 0;
    explosion += dsVal + worldAdd;
    breakdown.push(`母父${isGood2 ? '◎' : '○'} (+${dsVal}${worldAdd ? '+世界1' : ''})`);
  }

  if (sireGen1Sys) {
    let nicksTotal = 0;
    const nicksMain = Number(getBreedParam('NICKS_SINGLE_BONUS', preset, 2, ctx));
    if (checkNicksMatch(sireGen1Sys, damGen1Sys, g)) nicksTotal += nicksMain;
    if (checkNicksMatch(sireGen1Sys, g.getSysOfHorse(dPed.mf), g)) nicksTotal += 1;
    if (checkNicksMatch(sireGen1Sys, g.getSysOfHorse(dPed.g3Objs[6]), g)) nicksTotal += 1;
    nicksTotal = Math.min(4, nicksTotal);
    if (nicksTotal > 0) { explosion += nicksTotal; subparaBonus += nicksTotal; breakdown.push(`ニックス (+${nicksTotal})`); }
  }

  const damLineSys = [damGen1Sys, g.getSysOfHorse(dPed.mf), g.getSysOfHorse(dPed.mm), g.getSysOfHorse(dPed.g3Objs[6])];
  const damLineKeys = new Set(damLineSys.filter(Boolean).map((s) => g.getParentSysName(s)));
  if (commonNames.length === 0 && damLineKeys.size >= 3 && bloodCount >= 7) { explosion += 3; breakdown.push('血脈完全補完 (+3)'); }

  const sireRare = Boolean(sireGen1Sys && sireGen1Sys.isRare);
  const damRare = Boolean(damGen1Sys && damGen1Sys.isRare);
  if (sireRare && damRare) { explosion += 5; breakdown.push('底線活性(雙零細) (+5)'); }
  else if (sireRare || damRare) { explosion += 3; breakdown.push('底線活性(零細) (+3)'); }

  const perLv = Number(getBreedParam('FACILITY_LV_PER', preset, 1, ctx));
  const facStr = String(effSire.facilityTop10 || '');
  let facBonus = 0;
  if (simTop10 || facStr.includes('10傑') || facStr.includes('+6')) facBonus = perLv * 6;
  else if (facStr.includes('Lv3')) facBonus = perLv * 3;
  else if (facStr.includes('Lv2')) facBonus = perLv * 2;
  else if (facStr.includes('Lv1')) facBonus = perLv * 1;
  if (facBonus > 0) { explosion += facBonus; breakdown.push(`種馬施設/10傑 (+${facBonus})`); }

  if (estKijun && !forbidden) {
    const kj = Number(getBreedParam('KIJUN_KOUBAI', preset, 2, ctx));
    if (kj > 0 && (Number(effDam.subOutput || 0) >= 7 || countSpFactors(effDam) >= 1)) {
      explosion += kj; breakdown.push(`基準交配(預估+${kj})`);
    }
  }

  let extraAdvicePts = 0;
  const sDrama = String(effSire.dramaFactor || '').trim(), dDrama = String(effDam.dramaFactor || '').trim();
  if (sDrama && dDrama && sDrama !== '無' && dDrama !== '無') {
    const dv = Number(getBreedParam('DRAMA_FUSION', preset, 3, ctx));
    extraAdvicePts += dv; adviceBadges.push(`⚡ ドラマ融合 (建議+${dv}・不計爆發)`);
  }
  if (Number(effDam.vitality) >= 10) {
    const vv = Number(getBreedParam('VITALITY_FULL_BONUS', preset, 3, ctx));
    extraAdvicePts += vv; adviceBadges.push(`🔥 母馬活力滿10 (建議+${vv}・必受胎)`);
  }

  const coatEval = evaluateCoatBreeding(effSire.coat, effDam.coat, ctx, effSire, effDam);
  const shippuHit = evalShippuInazuma(effSire, effDam, ctx);
  if (shippuHit) { explosion += shippuHit.bonus; breakdown.push(shippuHit.label); }
  const rivalMap = { 'S+': 2, 'S': 1.5, 'A+': 1, 'A': 0.5, 'B': 0, '無': 0 };
  const effKodashi = Number(effDam.subOutput || 0) + (rivalMap[effDam.rivalBonus] || 0);
  const totalSpFac = countSpFactors(effSire) + countSpFactors(effDam);

  const wKodashi = Number(getBreedParam('W_KODASHI', preset, 5.2, ctx));
  const wExp = Number(getBreedParam('W_EXPLOSION', preset, 2.1, ctx));
  const wSub = Number(getBreedParam('W_SUBPARA', preset, 1.2, ctx));
  const wSpFac = Number(getBreedParam('W_SP_FACTOR', preset, 3.5, ctx));
  const wShunJi = Number(getBreedParam('W_SHUN_JI', preset, 0.8, ctx));
  const wSho = Number(getBreedParam('W_SHO_DIRT', preset, 0.5, ctx));
  const wStPen = Number(getBreedParam('W_ST_PENALTY', preset, -18, ctx));
  const wShiftPen = Number(getBreedParam('W_SHIFT_ST_PENALTY', preset, -8, ctx));

  const finalExplosion = forbidden ? -99 : explosion;
  let compositeScore = forbidden ? -999 : (
    effKodashi * wKodashi + finalExplosion * wExp + subparaBonus * wSub + totalSpFac * wSpFac +
    ((Number(effDam.shun || 0) + Number(effDam.ji || 0)) * 0.5) * wShunJi + Number(effDam.sho || 0) * wSho +
    (hasBlockedST ? wStPen : 0) + (hasFutureSTShift ? wShiftPen : 0) + extraAdvicePts
  );
  compositeScore = Number(compositeScore.toFixed(1));

  return {
    forbidden, regionMismatch, sireRegion, damRegion,
    missingPedCount: damMissingPed, missingDamGen2: damMissingGen2, missingDamGen3: damMissingGen3,
    missingGen3Slots,
    explosion: finalExplosion, compositeScore, effKodashi, subparaBonus, bloodCount, inbredPct, inbredDanger,
    isMiracleBlood, hasBlockedST, hasFutureSTShift,
    damSysName: damGen1Sys ? damGen1Sys.jp : '不明', damSysType: damGen1Sys ? damGen1Sys.sysType : '無',
    breakdown, adviceBadges, warnings, pedHints, coatEval, shippuHit
  };
}
