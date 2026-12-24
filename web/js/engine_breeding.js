/**
 * WP10 2026 V5.1 — Pure Zero-DOM Engine 2/3：engine_breeding.js
 * 100% 實機校準爆發力與選妃綜合評分引擎：
 *   1. ⛔ 種付不可（父=母父 || 父父=母父）強制紅牌置底
 *   2. 血脈活性化 6/7/8 脈 (+4/+6/+8，8脈減免近親危險)
 *   3. 雙三冠 (&&) 才成立 3 冠配合 (+4)，單方絕不誤給
 *   4. SP 昇華配合 Lv1 (+1) / Lv2 (+3) / Lv3 (+5)
 *   5. 活力源化大種牡馬因子（父母雙側確立祖先數，最高 +8）
 *   6. 母父○ (+2) / 母父◎ (+4) ＋ 世界系統 (+1)
 *   7. 主ニックス (+2) ＋ 2代/3代次級ニックス (+1/+1，最高 +4)
 *   8. 血脈完全補完 (+3) ＋ 零細系統底線活性 (+3/+5)
 *   9. 精準近親血量 %、危險度與奇跡の血量 (18.75% +3 + 共通祖先スピ因子每顆 +3) / 完全異系 (+1)
 *  10. 基準交配(預估+2) 可開關控制
 *  11. 母馬活力滿 10 與 ドラマ融合 抽離爆發力數字，改計入 04 表綜合建議分與建議徽章
 *  12. 5 大先天稀有毛色遺傳與競馬熱潮評估
 */

import { APP } from './api.js';
import {
  normKey, getBreedParam, getSchedParam, buildGraphIndex, evaluateCoatBreeding
} from './engine_graph.js';

function countSpFactors(horse) {
  if (!horse) return 0;
  const raw = Array.isArray(horse.factors) ? horse.factors.join(' ') : String(horse.factorsRaw || '');
  const m = raw.match(/スピ|speed/gi);
  return m ? m.length : 0;
}

function countAllFactors(horse) {
  if (!horse) return 0;
  if (Array.isArray(horse.factors)) return horse.factors.filter(Boolean).length;
  const raw = String(horse.factorsRaw || '').trim();
  return raw ? raw.split(/[\s,，、/|]+/).filter(Boolean).length : 0;
}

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
  const preset = opts.preset || ctx.preset || 'presetA';
  const simTop10 = Boolean(opts.simTop10);
  const simSire3C = Boolean(opts.simTripleCrown);
  const estKijun = opts.estKijun !== undefined
    ? Boolean(opts.estKijun)
    : Boolean(getSchedParam('ESTIMATE_KIJUN_KOUBAI', false, ctx));

  const sPed = g.resolvePed3(sire);
  const dPed = g.resolvePed3(dam);

  const sNk = normKey(sire.nameJp || sire.nameEn);
  const sfNk = normKey(sPed.f ? sPed.f.nameJp : sire.sireRaw);
  const dmfNk = normKey(dPed.f ? dPed.f.nameJp : dam.sireRaw);

  // 1. ⛔ 種付不可（父 = 母父 || 父父 = 母父）
  const forbidden = Boolean((sNk && dmfNk && sNk === dmfNk) || (sfNk && dmfNk && sfNk === dmfNk));

  let explosion = 0;
  let subparaBonus = 0;
  const breakdown = [];
  const adviceBadges = [];
  const warnings = [];

  if (forbidden) warnings.push('⛔ 種付不可（父＝母父 或 父父＝母父，實機禁止配種）');

  // 2. 血脈活性化（子嗣 3 代 8 位曾祖不同親系統數）
  const gen3Anc8 = [sPed.ff, sPed.fm, sPed.mf, sPed.mm, dPed.ff, dPed.fm, dPed.mf, dPed.mm];
  const parentSysSet = new Set();
  const sysTypesAll = [];
  const sireGen1Sys = g.getSysOfHorse(sire);
  const damGen1Sys = g.getSysOfHorse(dam);
  const sffSys = g.getSysOfHorse(sPed.ff), smfSys = g.getSysOfHorse(sPed.mf);
  const dffSys = g.getSysOfHorse(dPed.ff), dmfSys = g.getSysOfHorse(dPed.mf);

  gen3Anc8.forEach((anc, idx) => {
    if (!anc || (!anc.nameJp && !anc.nameEn)) {
      parentSysSet.add('EMPTY_' + idx);
      return;
    }
    const sys = g.getSysOfHorse(anc);
    if (sys) {
      parentSysSet.add(g.getParentSysName(sys));
      sysTypesAll.push(sys.sysType || '無');
    } else {
      parentSysSet.add('UNK_' + normKey(anc.nameJp || anc.nameEn));
    }
  });

  const bloodCount = Math.min(8, parentSysSet.size);
  if (bloodCount >= 8) { const v = Number(getBreedParam('BLOOD_8', preset, 8, ctx)); explosion += v; breakdown.push(`血脈活性化8 (+${v})`); }
  else if (bloodCount === 7) { const v = Number(getBreedParam('BLOOD_7', preset, 6, ctx)); explosion += v; breakdown.push(`血脈活性化7 (+${v})`); }
  else if (bloodCount === 6) { const v = Number(getBreedParam('BLOOD_6', preset, 4, ctx)); explosion += v; breakdown.push(`血脈活性化6 (+${v})`); }

  // 3. 精準近親血量 %、危險度、奇跡の血量 (18.75%) 與共通祖先スピ因子 (+3/顆)
  const sireAncMap = new Map();
  const addAnc = (map, obj, depth) => {
    if (!obj) return;
    const k = normKey(obj.nameJp || obj.nameEn);
    if (!k) return;
    if (!map.has(k)) map.set(k, { obj, depths: [] });
    map.get(k).depths.push(depth);
  };
  addAnc(sireAncMap, sire, 1);
  addAnc(sireAncMap, sPed.f, 2); addAnc(sireAncMap, sPed.m, 2);
  [sPed.ff, sPed.fm, sPed.mf, sPed.mm].forEach((x) => addAnc(sireAncMap, x, 3));
  (sPed.g3Objs || []).forEach((x) => addAnc(sireAncMap, x, 4));

  const damAncMap = new Map();
  addAnc(damAncMap, dam, 1);
  addAnc(damAncMap, dPed.f, 2); addAnc(damAncMap, dPed.m, 2);
  [dPed.ff, dPed.fm, dPed.mf, dPed.mm].forEach((x) => addAnc(damAncMap, x, 3));
  (dPed.g3Objs || []).forEach((x) => addAnc(damAncMap, x, 4));

  let inbredPct = 0;
  let inbredDanger = 0;
  let commonSpFactors = 0;
  const commonNames = [];
  let has3x4 = false;

  sireAncMap.forEach((sv, k) => {
    if (!damAncMap.has(k)) return;
    const dv = damAncMap.get(k);
    commonNames.push(sv.obj.nameJp || sv.obj.nameEn || k);
    const spCnt = Math.max(countSpFactors(sv.obj), countSpFactors(dv.obj));
    commonSpFactors += spCnt;
    sv.depths.forEach((sd) => {
      dv.depths.forEach((dd) => {
        const contrib = Math.pow(0.5, sd + dd - 1) * 100; // 3x4 -> 2^(-6)*100? Wait: in horse pedigree 3x4 = 12.5% + 6.25% = 18.75% (sire gen 2->3 = depth 3 -> 1/8=12.5%, dam gen 3->4 = depth 4 -> 1/16=6.25%)
        // Standard WP10 blood % = (0.5^sd + 0.5^dd) for cross? Actually Wright F = sum 0.5^(sd+dd-1), WP10 displays blood share = (0.5^sd + 0.5^dd)*100 (3x4: 0.5^3 + 0.5^4 = 12.5% + 6.25% = 18.75%!)
        const wpBlood = (Math.pow(0.5, sd) + Math.pow(0.5, dd)) * 100;
        inbredPct += wpBlood;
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
    explosion += v;
    breakdown.push(`完全異系0% (+${v})`);
  } else if (isMiracleBlood && allowMiracle) {
    const baseM = Number(getBreedParam('MIRACLE_BASE_BONUS', preset, 3, ctx));
    const perSp = Number(getBreedParam('INBRED_SP_FACTOR', preset, 3, ctx));
    const spAdd = commonSpFactors * perSp;
    explosion += baseM + spAdd;
    breakdown.push(`奇跡の血量18.75% (+${baseM}${spAdd > 0 ? `, スピ+${spAdd}` : ''})`);
  } else {
    warnings.push(`⚠️ 近親 ${inbredPct}%（危險度${inbredDanger}・共通:${commonNames.slice(0, 2).join('/')}）`);
  }

  // 4. SP 昇華配合 Lv1 (+1) / Lv2 (+3) / Lv3 (+5) & 1968 避 ST 檢查
  const hasBlockedST = Boolean(
    (damGen1Sys && (damGen1Sys.sysType === 'ST' || damGen1Sys.blocked)) ||
    sysTypesAll.includes('ST')
  );
  const shiftWarn = g.getShiftWarn(dam);
  const hasFutureSTShift = Boolean(shiftWarn && shiftWarn.includes('轉 ST'));

  if (!hasBlockedST && sireGen1Sys && sireGen1Sys.sysType === 'SP' && damGen1Sys && damGen1Sys.sysType === 'SP') {
    const gen2AllSP = [sffSys, smfSys, dffSys, dmfSys].every((s) => s && s.sysType === 'SP');
    const gen3AllSP = gen2AllSP && (gen3Anc8.every((a) => { const s = g.getSysOfHorse(a); return s && s.sysType === 'SP'; }));
    if (gen3AllSP) {
      explosion += 5;
      breakdown.push('SP昇華Lv3 (+5)');
    } else if (gen2AllSP) {
      const v = Number(getBreedParam('SP_SUBL_LV2', preset, 3, ctx));
      explosion += v;
      breakdown.push(`SP昇華Lv2 (+${v})`);
    } else {
      const v = Number(getBreedParam('SP_SUBL_LV1', preset, 1, ctx));
      explosion += v;
      breakdown.push(`SP昇華Lv1 (+${v})`);
    }
  }
  if (hasBlockedST) warnings.push('🔴 含 ST 系／黑名單（中斷 SP 昇華）');
  if (shiftWarn) {
    if (hasFutureSTShift) warnings.push(shiftWarn);
    else adviceBadges.push(shiftWarn);
  }

  // 5. 雙三冠 (&&) 才成立 3 冠配合 (+4) — 修正 V5.0 單邊誤加 Bug
  const sireHas3C = Boolean(sire.hasTripleCrown) || simSire3C;
  const damHas3C = Boolean(dam.hasTripleCrown);
  if (sireHas3C && damHas3C) {
    const v = Number(getBreedParam('TRIPLE_CROWN', preset, 4, ctx));
    explosion += v;
    breakdown.push(`3冠配合(雙三冠) (+${v})`);
  }

  // 6. 活力源化大種牡馬因子（父母雙側確立祖先數，最高 +8）
  const sireSideAnc = [sire, sPed.f, sPed.ff, sPed.mf, sPed.g3Objs[0], sPed.g3Objs[2], sPed.g3Objs[4], sPed.g3Objs[6]];
  const damSideAnc = [dPed.f, dPed.ff, dPed.mf, dPed.g3Objs[0], dPed.g3Objs[2], dPed.g3Objs[4], dPed.g3Objs[6]];
  let sireEst = 0, damEst = 0;
  sireSideAnc.forEach((a) => { if (isEstablishedAncestor(a, g)) sireEst++; });
  damSideAnc.forEach((a) => { if (isEstablishedAncestor(a, g)) damEst++; });
  const vitalitySourceBonus = Math.min(8, sireEst + damEst);
  if (vitalitySourceBonus > 0) {
    explosion += vitalitySourceBonus;
    subparaBonus += Math.round(vitalitySourceBonus * 0.5);
    breakdown.push(`活力源化 (+${vitalitySourceBonus})`);
  }

  // 7. 母父○ (+2) / 母父◎ (+4) ＋ 世界系統 (+1)
  const damSireObj = dPed.f;
  const damSireSys = damGen1Sys;
  if (damSireSys && (damSireSys.status.includes('確立') || damSireSys.isParent || damSireSys.isWorld)) {
    const dsFacs = countAllFactors(damSireObj);
    const isGood2 = dsFacs >= 2 || (damSireObj && String(damSireObj.stallionFactorTier || '').includes('大種'));
    let dsVal = isGood2 ? 4 : Number(getBreedParam('DAMS_SIRE_GOOD', preset, 2, ctx));
    if (isGood2 && dsVal < 4) dsVal = 4;
    const worldAdd = damSireSys.isWorld ? 1 : 0;
    explosion += dsVal + worldAdd;
    breakdown.push(`母父${isGood2 ? '◎' : '○'} (+${dsVal}${worldAdd ? '+世界1' : ''})`);
  }

  // 8. 主ニックス (+2) ＋ 2代/3代次級ニックス (+1/+1，最高 +4)
  if (sireGen1Sys) {
    let nicksTotal = 0;
    const nicksMain = Number(getBreedParam('NICKS_SINGLE_BONUS', preset, 2, ctx));
    if (checkNicksMatch(sireGen1Sys, damGen1Sys, g)) nicksTotal += nicksMain;
    if (checkNicksMatch(sireGen1Sys, g.getSysOfHorse(dPed.mf), g)) nicksTotal += 1;
    if (checkNicksMatch(sireGen1Sys, g.getSysOfHorse(dPed.g3Objs[6]), g)) nicksTotal += 1;
    nicksTotal = Math.min(4, nicksTotal);
    if (nicksTotal > 0) {
      explosion += nicksTotal;
      subparaBonus += nicksTotal;
      breakdown.push(`ニックス (+${nicksTotal})`);
    }
  }

  // 9. 血脈完全補完 (+3)：母系 3 代 4 條父系皆不同且為確立/有因子系統，且無近親
  const damLineSys = [damGen1Sys, g.getSysOfHorse(dPed.mf), g.getSysOfHorse(dPed.mm), g.getSysOfHorse(dPed.g3Objs[6])];
  const damLineKeys = new Set(damLineSys.filter(Boolean).map((s) => g.getParentSysName(s)));
  if (commonNames.length === 0 && damLineKeys.size >= 3 && bloodCount >= 7) {
    explosion += 3;
    breakdown.push('血脈完全補完 (+3)');
  }

  // 10. 底線活性 (+3 / +5)：種馬或母系屬零細系統 (<2%)
  const sireRare = Boolean(sireGen1Sys && sireGen1Sys.isRare);
  const damRare = Boolean(damGen1Sys && damGen1Sys.isRare);
  if (sireRare && damRare) {
    explosion += 5;
    breakdown.push('底線活性(雙零細) (+5)');
  } else if (sireRare || damRare) {
    explosion += 3;
    breakdown.push('底線活性(零細) (+3)');
  }

  // 11. 種牡馬繋養施設 / 10傑 Lv3 (+6)
  const perLv = Number(getBreedParam('FACILITY_LV_PER', preset, 1, ctx));
  const facStr = String(sire.facilityTop10 || '');
  let facBonus = 0;
  if (simTop10 || facStr.includes('10傑') || facStr.includes('+6')) facBonus = perLv * 6;
  else if (facStr.includes('Lv3')) facBonus = perLv * 3;
  else if (facStr.includes('Lv2')) facBonus = perLv * 2;
  else if (facStr.includes('Lv1')) facBonus = perLv * 1;
  if (facBonus > 0) {
    explosion += facBonus;
    breakdown.push(`種馬施設/10傑 (+${facBonus})`);
  }

  // 12. 基準交配(預估+2)：開關控制並透明標註
  if (estKijun && !forbidden) {
    const kj = Number(getBreedParam('KIJUN_KOUBAI', preset, 2, ctx));
    if (kj > 0 && (Number(dam.subOutput || 0) >= 7 || countSpFactors(dam) >= 1)) {
      explosion += kj;
      breakdown.push(`基準交配(預估+${kj})`);
    }
  }

  // 13. 抽離爆發力之建議徽章：ドラマ融合 & 母馬活力滿 10（絕不灌水進 explosion！）
  let extraAdvicePts = 0;
  const sDrama = String(sire.dramaFactor || '').trim();
  const dDrama = String(dam.dramaFactor || '').trim();
  if (sDrama && dDrama && sDrama !== '無' && dDrama !== '無') {
    const dv = Number(getBreedParam('DRAMA_FUSION', preset, 3, ctx));
    extraAdvicePts += dv;
    adviceBadges.push(`⚡ ドラマ融合 (建議+${dv}・不計爆發)`);
  }
  if (Number(dam.vitality) >= 10) {
    const vv = Number(getBreedParam('VITALITY_FULL_BONUS', preset, 3, ctx));
    extraAdvicePts += vv;
    adviceBadges.push(`🔥 母馬活力滿10 (建議+${vv}・必受胎)`);
  }

  // 14. 5 大先天稀有毛色遺傳與熱潮評估
  const coatEval = evaluateCoatBreeding(sire.coat, dam.coat, ctx);

  // 15. 實效仔出 & 04 表 10 項權重綜合選妃建議分
  const rivalMap = { 'S+': 2, 'S': 1.5, 'A+': 1, 'A': 0.5, 'B': 0, '無': 0 };
  const effKodashi = Number(dam.subOutput || 0) + (rivalMap[dam.rivalBonus] || 0);
  const totalSpFac = countSpFactors(sire) + countSpFactors(dam);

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
    effKodashi * wKodashi +
    finalExplosion * wExp +
    subparaBonus * wSub +
    totalSpFac * wSpFac +
    ((Number(dam.shun || 0) + Number(dam.ji || 0)) * 0.5) * wShunJi +
    Number(dam.sho || 0) * wSho +
    (hasBlockedST ? wStPen : 0) +
    (hasFutureSTShift ? wShiftPen : 0) +
    extraAdvicePts
  );
  compositeScore = Number(compositeScore.toFixed(1));

  return {
    forbidden,
    explosion: finalExplosion,
    compositeScore,
    effKodashi,
    subparaBonus,
    bloodCount,
    inbredPct,
    inbredDanger,
    isMiracleBlood,
    hasBlockedST,
    hasFutureSTShift,
    damSysName: damGen1Sys ? damGen1Sys.jp : '不明',
    damSysType: damGen1Sys ? damGen1Sys.sysType : '無',
    breakdown,
    adviceBadges,
    warnings,
    coatEval
  };
}
