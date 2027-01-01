/**
 * WP10 2026 V5.5-A — Pure Zero-DOM Engine 2/3：engine_breeding.js
 * V5.5-A 全面升級：
 * 1. 路徑遮罩近親精算（2×3 絕不重算 3×4 祖先的祖先）＋ 逐一共通祖先精準辨識 3×4 / 4×3 / 4×4×4 奇跡の血量與全きょうだい
 * 2. 4 階連鎖 Nicks（フォース/トリプル/ダブル/シングル/なし，O(1) 單追母母母母父）
 * 3. 模擬未來指定副系確立（opts.simEstablishedSires：母父◎+4 / SP昇華 / 活力源化即時試算）
 * 4. 軍團選種馬跑分引擎 evaluateArmySires()（達標適配率＋均爆＋異系率＋Nicks/奇跡命中）
 */
import { APP } from './api.js';
import { countAbilityFactors, mergeHorseWithMaster } from './engine_params.js';
import { normKey, getBreedParam, getSchedParam, buildGraphIndex, evaluateCoatBreeding, extractMasterHex7, parseCoatInfo } from './engine_graph.js';
import { loadStrategyProfile, resolveEffectiveHorse, resolveFacilityBonus } from './engine_strategy.js';
import { calcDirectSystemPct } from './engine_systems_1968.js';
import {
 WHITE_MARKING_OPTIONS, getWhiteMarkingFromNote, setWhiteMarkingInNote, isFamousMareLineFromNote, setFamousMareLineInNote,
 evalKijunKoubai, evalDosageTheory, evalRasmussenFactor, evalMailLineActive, evalInbreedAndAtavism,
 evalSystemSublimationExtra, evalMareLineAndSokkuri, evalDramaFactorV2026, calcEstFoalSpAvg, classifyBreakdownItem
} from './engine_breeding_extra.js';
export {
 WHITE_MARKING_OPTIONS, getWhiteMarkingFromNote, setWhiteMarkingInNote, isFamousMareLineFromNote, setFamousMareLineInNote,
 calcEstFoalSpAvg, classifyBreakdownItem
};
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
function buildSimEstablishedMap(simList, g) {
 const map = new Map();
 if (!Array.isArray(simList) || !simList.length) return map;
 simList.forEach((item) => {
  const rawName = typeof item === 'string' ? item : (item && (item.name || item.nameJp || item.jp) || '');
  const nk = normKey(rawName);
  if (!nk) return;
  const sysType = (typeof item === 'object' && item && item.sysType) ? item.sysType : 'SP';
  const doubleFactor = (typeof item === 'object' && item && item.doubleFactor !== undefined) ? Boolean(item.doubleFactor) : true;
  const nicksTargets = (typeof item === 'object' && item && item.nicksTargets) ? String(item.nicksTargets) : '';
  const vSys = {
   jp: rawName, key: rawName, kind: '子', parentJp: rawName, sysType, status: '確立(模擬)',
   isParent: false, isWorld: false, isRare: false, blocked: sysType === 'ST', nicksTargets,
   _simulated: true, _doubleFactor: doubleFactor
  };
  const keys = typeof g.getAliasKeys === 'function' ? g.getAliasKeys(nk) : [nk];
  keys.forEach((k) => map.set(k, vSys));
 });
 return map;
}
function matchSimSys(obj, simMap, g) {
 if (!obj || !simMap || !simMap.size) return null;
 const ks = [normKey(obj.nameJp), normKey(obj.nameEn)].filter(Boolean);
 for (const k of ks) {
  if (simMap.has(k)) return simMap.get(k);
  const als = typeof g.getAliasKeys === 'function' ? g.getAliasKeys(k) : [];
  for (const ak of als) if (simMap.has(ak)) return simMap.get(ak);
 }
 return null;
}
function getEffectiveSys(obj, g, simMap) {
 if (!obj || obj._yearConflict) return null;
 if (simMap && simMap.size) {
  const directSim = matchSimSys(obj, simMap, g);
  if (directSim) return directSim;
  if (obj.sireRaw) {
   const sk = normKey(obj.sireRaw);
   const als = typeof g.getAliasKeys === 'function' ? g.getAliasKeys(sk) : [sk];
   for (const ak of als) if (simMap.has(ak)) return simMap.get(ak);
  }
 }
 return g.getSysOfHorse(obj);
}
function getDirectEstablishedSys(obj, g, simMap) {
 if (!obj || obj._yearConflict) return null;
 const sim = matchSimSys(obj, simMap, g);
 if (sim) return sim;
 const rawKeys = [normKey(obj.nameJp), normKey(obj.nameEn)].filter(Boolean);
 for (const k of rawKeys) {
  const cands = typeof g.getAliasKeys === 'function' ? g.getAliasKeys(k) : [k];
  for (const ck of cands) {
   const hit = g.sysByKey.get(ck);
   if (hit && !String(hit.status || '').includes('未確立')) return hit;
  }
 }
 return null;
}
function classifyStallionFactorTier(obj, g, simMap) {
 if (!obj || obj._yearConflict || obj.sex === '牝') return '';
 const dir = getDirectEstablishedSys(obj, g, simMap);
 const tier = String(obj.stallionFactorTier || '');
 if (tier.includes('世界') || tier.includes('大種')) return 'GREAT';
 if (dir) {
  if (dir.isParent || dir.isWorld || (dir._simulated && dir._doubleFactor)) return 'GREAT';
  return 'FAMOUS';
 }
 if (tier.includes('名種')) return 'FAMOUS';
 return '';
}
function isPopularSysInRegion(sys, region, sysRef = null) {
 if (!sys) return false;
 const d = calcDirectSystemPct(sys, sysRef, region);
 if (d.pctKnown && d.pct !== null) return d.pct >= 10.0;
 return /流行/.test(String(sys.status || ''));
}
function isRareSysInRegion(sys, region, sysRef = null) {
 if (!sys) return false;
 const d = calcDirectSystemPct(sys, sysRef, region);
 if (d.pctKnown && d.pct !== null) return d.pct < 2.0;
 return Boolean(sys.isRare) || /零細|滅亡|危/.test(String(sys.status || ''));
}
function isOneQuarterOutcross(anc4, g, simMap) {
 if (!Array.isArray(anc4) || anc4.length !== 4) return false;
 const counts = new Map();
 for (let i = 0; i < 4; i++) {
  const a = anc4[i];
  if (!a || a._yearConflict) return false;
  const sys = getEffectiveSys(a, g, simMap);
  if (!sys) return false;
  const pk = normKey(g.getParentSysName(sys));
  if (!pk) return false;
  counts.set(pk, (counts.get(pk) || 0) + 1);
 }
 if (counts.size !== 2) return false;
 const vals = [...counts.values()].sort((a, b) => a - b);
 return vals[0] === 1 && vals[1] === 3;
}
function evalLinebreed(sireSys, damSys, g3StallionSyss, g) {
 // 1. 親系統ラインブリード 4本／3本爆発型（3代前4匹種牡馬中 3~4 頭同親系統且子系統皆不同）
 const valid4 = (g3StallionSyss || []).filter(Boolean);
 const bothSp = Boolean(sireSys && sireSys.sysType === 'SP' && damSys && damSys.sysType === 'SP');
 if (valid4.length >= 3) {
  const byPar = new Map();
  valid4.forEach((s) => {
   const pk = normKey(g.getParentSysName(s));
   const sk = normKey(s.jp || s.key);
   if (!pk || !sk) return;
   if (!byPar.has(pk)) byPar.set(pk, { total: 0, subs: new Set() });
   const rec = byPar.get(pk);
   rec.total++;
   rec.subs.add(sk);
  });
  let bestExp = null;
  byPar.forEach((rec) => {
   if (rec.total === 4 && rec.subs.size === 4) {
    const pts = bothSp ? 13 : 11;
    bestExp = { bonus: pts, label: `親系統ラインブリード4本爆発型${bothSp ? '(SP)' : ''} (+${pts})` };
   } else if (rec.total === 3 && rec.subs.size === 3 && !bestExp) {
    const pts = bothSp ? 9 : 7;
    bestExp = { bonus: pts, label: `親系統ラインブリード3本爆発型${bothSp ? '(SP)' : ''} (+${pts})` };
   }
  });
  if (bestExp) return bestExp;
 }
 // 2. 2本ラインブリード：嚴格只看父(sireSys)與母(damSys)本身
 if (!sireSys || !damSys) return { bonus: 0, label: '' };
 const sSub = normKey(sireSys.jp || sireSys.key);
 const dSub = normKey(damSys.jp || damSys.key);
 const sPar = normKey(g.getParentSysName(sireSys));
 const dPar = normKey(g.getParentSysName(damSys));
 if (sSub && dSub && sSub === dSub && !sireSys.isParent && !sireSys.isWorld) {
  const pts = sireSys.sysType === 'SP' ? 5 : 3;
  return { bonus: pts, label: `子系統ラインブリード (+${pts})` };
 }
 if (sPar && dPar && sPar === dPar && sSub !== dSub) {
  const pts = bothSp ? 3 : 2;
  return { bonus: pts, label: `親系統ラインブリード${bothSp ? '(SP)' : ''} (+${pts})` };
 }
 return { bonus: 0, label: '' };
}
function checkNicksMatch(sireSys, targetSys, g) {
 if (!sireSys || !targetSys || !sireSys.nicksTargets) return false;
 const targets = sireSys.nicksTargets.split(/[,，、/|]+/).map((x) => normKey(x.replace(/系$/, '')));
 const keys = [normKey(targetSys.jp), normKey(targetSys.key), normKey(g.getParentSysName(targetSys))];
 return keys.some((k) => k && targets.includes(k));
}
function nodeDepth(idx) {
 if (idx === 1) return 1;
 if (idx <= 3) return 2;
 if (idx <= 7) return 3;
 return 4;
}
function buildTree15(rootObj, ped) {
 const arr = new Array(16).fill(null);
 arr[1] = rootObj || null;
 if (!ped) return arr;
 arr[2] = ped.f || null; arr[3] = ped.m || null;
 arr[4] = ped.ff || null; arr[5] = ped.fm || null; arr[6] = ped.mf || null; arr[7] = ped.mm || null;
 const g3 = Array.isArray(ped.g3Objs) ? ped.g3Objs : [];
 for (let i = 0; i < 8; i++) arr[8 + i] = g3[i] || null;
 return arr;
}
function canonicalAncKey(obj, g) {
 if (!obj || obj._yearConflict) return '';
 const k1 = normKey(obj.nameJp), k2 = normKey(obj.nameEn);
 const base = k1 || k2;
 if (!base) return '';
 if (typeof g.getAliasKeys === 'function') {
  const als = g.getAliasKeys(base);
  if (als.length > 1) return [...als].sort()[0];
 }
 return base;
}
export function evalInbreedingMasked(effSire, sPed, effDam, dPed, g) {
 const sTree = buildTree15(effSire, sPed);
 const dTree = buildTree15(effDam, dPed);
 const sKeys = sTree.map((o) => canonicalAncKey(o, g));
 const dKeys = dTree.map((o) => canonicalAncKey(o, g));
 const pairs = [];
 for (let si = 1; si <= 15; si++) {
  if (!sKeys[si]) continue;
  const sd = nodeDepth(si);
  for (let di = 1; di <= 15; di++) {
   if (!dKeys[di]) continue;
   const dd = nodeDepth(di);
   pairs.push({ si, di, sd, dd, sum: sd + dd });
  }
 }
 pairs.sort((a, b) => a.sum - b.sum || a.si - b.si || a.di - b.di);
 const masked = new Set();
 const maskSubtreePair = (si, di) => {
  const pk = (si << 5) | di;
  if (masked.has(pk)) return;
  masked.add(pk);
  if (si * 2 <= 15 && di * 2 <= 15) {
   maskSubtreePair(si * 2, di * 2);
   maskSubtreePair(si * 2 + 1, di * 2 + 1);
  }
 };
 const ancGroups = new Map();
 let rawDanger = 0;
 let hasFullSiblingInbreed = false, hasQualifyingFullSibling = false;
 for (let i = 0; i < pairs.length; i++) {
  const { si, di, sd, dd, sum } = pairs[i];
  if (masked.has((si << 5) | di)) continue;
  const sk = sKeys[si], dk = dKeys[di];
  if (sk === dk) {
   maskSubtreePair(si, di);
   if (!ancGroups.has(sk)) ancGroups.set(sk, { obj: sTree[si], dObj: dTree[di], sNodes: new Set(), dNodes: new Set(), pairs: [] });
   const grp = ancGroups.get(sk);
   grp.sNodes.add(si);
   grp.dNodes.add(di);
   grp.pairs.push([sd, dd]);
   if (sum <= 5) rawDanger += 3;
   else if (sum === 6) rawDanger += 2;
   else rawDanger += 1;
  } else if (sd >= 2 && sd <= 4 && dd >= 2 && dd <= 4) {
   const sO = sTree[si], dO = dTree[di];
   const sF = (si * 2 <= 15 && sTree[si * 2] && (sTree[si * 2].nameJp || sTree[si * 2].nameEn)) || (sO && sO.sireRaw);
   const sM = (si * 2 + 1 <= 15 && sTree[si * 2 + 1] && (sTree[si * 2 + 1].nameJp || sTree[si * 2 + 1].nameEn)) || (sO && sO.damRaw);
   const dF = (di * 2 <= 15 && dTree[di * 2] && (dTree[di * 2].nameJp || dTree[di * 2].nameEn)) || (dO && dO.sireRaw);
   const dM = (di * 2 + 1 <= 15 && dTree[di * 2 + 1] && (dTree[di * 2 + 1].nameJp || dTree[di * 2 + 1].nameEn)) || (dO && dO.damRaw);
   if (sF && sM && dF && dM && g.namesMatchAlias(sF, dF) && g.namesMatchAlias(sM, dM)) {
    hasFullSiblingInbreed = true;
    const anyMare = Boolean((sO && sO.sex === '牝') || (dO && dO.sex === '牝'));
    if ((sd <= 3 && dd <= 3) || (anyMare && sd + dd <= 7)) hasQualifyingFullSibling = true;
   }
  }
 }
 let totalPct = 0, commonSpFactors = 0, has3x4 = false, has4x3 = false, has4x4x4 = false;
 const commonNames = [], miraclePatterns = [], ancDetails = [];
 ancGroups.forEach((grp, key) => {
  const sDepths = [...grp.sNodes].map(nodeDepth).sort((a, b) => a - b);
  const dDepths = [...grp.dNodes].map(nodeDepth).sort((a, b) => a - b);
  let ancPct = 0;
  sDepths.forEach((d) => { ancPct += Math.pow(0.5, d) * 100; });
  dDepths.forEach((d) => { ancPct += Math.pow(0.5, d) * 100; });
  ancPct = Number(ancPct.toFixed(2));
  totalPct += ancPct;
  const nm = (grp.obj && (grp.obj.nameJp || grp.obj.nameEn)) || key;
  commonNames.push(nm);
  const ancSpFac = Math.max(countSpFactors(grp.obj), countSpFactors(grp.dObj));
  const isDamLineInb = Boolean((grp.obj && grp.obj.sex === '牝') || (grp.dObj && grp.dObj.sex === '牝'));
  commonSpFactors += ancSpFac;
  const allDepths = [...sDepths, ...dDepths];
  let pat = '';
  if (Math.abs(ancPct - 18.75) < 0.05) {
   if (sDepths.length === 1 && dDepths.length === 1 && sDepths[0] === 3 && dDepths[0] === 4) { pat = '3x4'; has3x4 = true; }
   else if (sDepths.length === 1 && dDepths.length === 1 && sDepths[0] === 4 && dDepths[0] === 3) { pat = '4x3'; has4x3 = true; }
   else if (allDepths.length === 3 && allDepths.every((d) => d === 4)) { pat = '4x4x4'; has4x4x4 = true; }
   else pat = allDepths.join('x');
   if (!miraclePatterns.includes(pat)) miraclePatterns.push(pat);
  } else {
   pat = [...sDepths, ...dDepths].join('x');
  }
  ancDetails.push({ key, name: nm, pct: ancPct, sDepths, dDepths, pattern: pat, isMiracle: Math.abs(ancPct - 18.75) < 0.05, isDamLineInb, spFacCount: ancSpFac });
 });
 return {
  inbredPct: Number(totalPct.toFixed(2)),
  rawDanger,
  commonNames,
  commonSpFactors,
  has3x4,
  has4x3,
  has4x4x4,
  miraclePatterns,
  isMiracleBlood: miraclePatterns.length > 0,
  hasFullSiblingInbreed,
  hasQualifyingFullSibling,
  ancDetails
 };
}
export function evalNicks4Gen(sireSys, dPed, damGen1Sys, g, preset, ctx, simMap) {
 if (!sireSys || !sireSys.nicksTargets) {
  return { tier: 'NONE', label: 'なし', chainLen: 0, totalBonus: 0, hits: [false, false, false, false] };
 }
 const damG4Sire = typeof g.resolveDamGen4Sire === 'function' ? g.resolveDamGen4Sire(dPed) : null;
 const targets = [
  damGen1Sys,
  getEffectiveSys(dPed.mf, g, simMap),
  getEffectiveSys(dPed.g3Objs && dPed.g3Objs[6], g, simMap),
  getEffectiveSys(damG4Sire, g, simMap)
 ];
 const hits = targets.map((tSys) => checkNicksMatch(sireSys, tSys, g));
 let chainLen = 0;
 while (chainLen < 4 && hits[chainLen]) chainLen++;
 const base = Number(getBreedParam('NICKS_SINGLE_BONUS', preset, 2, ctx)) || 2;
 let totalBonus = chainLen * base;
 let secondaryHits = 0;
 for (let i = chainLen; i < 4; i++) {
  if (hits[i]) { totalBonus += 1; secondaryHits++; }
 }
 const tierMap = [
  ['NONE', 'なし'],
  ['SINGLE', 'シングル'],
  ['DOUBLE', 'ダブル'],
  ['TRIPLE', 'トリプル'],
  ['FOURTH', 'フォース']
 ];
 let [tier, label] = tierMap[chainLen];
 if (chainLen === 0 && secondaryHits > 0) { tier = 'SECONDARY'; label = '二次ニックス'; }
 return { tier, label, chainLen, secondaryHits, totalBonus, hits };
}
export function calcBreedingV51(sire, dam, opts = {}, ctx = APP) {
 const g = opts.graph || buildGraphIndex(ctx);
 const sProfile = opts.strategyProfile || loadStrategyProfile(ctx);
 const mSire = typeof g.lookupMasterExact === 'function' ? g.lookupMasterExact(sire) : null;
 const mDam = typeof g.lookupMasterExact === 'function' ? g.lookupMasterExact(dam) : null;
 const rawSireMerged = mergeHorseWithMaster(sire, mSire);
 const rawDamMerged = mergeHorseWithMaster(dam, mDam);
 const effSire = resolveEffectiveHorse(sire, mSire, sProfile, opts, ctx);
 const effDam = resolveEffectiveHorse(dam, mDam, sProfile, opts, ctx);
 const preset = opts.preset || ctx.preset || 'presetA';
 const simSire3C = Boolean(opts.simTripleCrown);
 const estKijun = opts.estKijun !== undefined ? Boolean(opts.estKijun) : Boolean(getSchedParam('ESTIMATE_KIJUN_KOUBAI', false, ctx));
 const simMap = buildSimEstablishedMap(opts.simEstablishedSires, g);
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
 const sireGen1Sys = getEffectiveSys(sire, g, simMap);
 const damGen1Sys = getEffectiveSys(dam, g, simMap);
 const sffSys = getEffectiveSys(sPed.ff, g, simMap), smfSys = getEffectiveSys(sPed.mf, g, simMap);
 const dffSys = getEffectiveSys(dPed.ff, g, simMap), dmfSys = getEffectiveSys(dPed.mf, g, simMap);
 gen3Anc8.forEach((anc) => {
  if (!anc || anc._yearConflict || (!anc.nameJp && !anc.nameEn)) { missingGen3Slots++; return; }
  const sys = getEffectiveSys(anc, g, simMap);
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
 const inb = evalInbreedingMasked(effSire, sPed, effDam, dPed, g);
 const inbredPct = inb.inbredPct;
 const inbredDanger = bloodCount >= 8 ? Math.max(0, inb.rawDanger - 2) : inb.rawDanger;
 const allowMiracle = Boolean(getBreedParam('ALLOW_MIRACLE_3X4', preset, false, ctx));
 const isMiracleBlood = inb.isMiracleBlood;
 if (inb.commonNames.length === 0) {
  const v = Number(getBreedParam('OUTCROSS_BONUS', preset, 1, ctx));
  explosion += v; breakdown.push(`完全異系0% (+${v})`);
 } else if (isMiracleBlood) {
  const patTxt = inb.miraclePatterns.join('/');
  const mirPts = 6;
  explosion += mirPts;
  breakdown.push(`奇跡の血量${patTxt} 18.75% (+${mirPts})`);
  if (!allowMiracle) {
   warnings.push(`⚠️ 近親 ${inbredPct}% [✨奇跡${patTxt}]（危險度${inbredDanger}・共通:${inb.commonNames.slice(0, 2).join('/')}）`);
  }
 } else {
  warnings.push(`⚠️ 近親 ${inbredPct}%（危險度${inbredDanger}・共通:${inb.commonNames.slice(0, 2).join('/')}）`);
 }
 if (inb.hasFullSiblingInbreed) {
  adviceBadges.push('🧬 全きょうだいインブリード候補');
 }
 const sireHasBlockedST = Boolean(sireGen1Sys && (sireGen1Sys.sysType === 'ST' || sireGen1Sys.blocked));
 const hasBlockedST = Boolean(damGen1Sys && (damGen1Sys.sysType === 'ST' || damGen1Sys.blocked));
 const gen3HasST = sysTypesAll.includes('ST');
 const shiftWarn = g.getShiftWarn(dam);
 const hasFutureSTShift = Boolean(shiftWarn && shiftWarn.includes('轉 ST'));
 const sireSpLine = Boolean(!sireHasBlockedST && sireGen1Sys && sireGen1Sys.sysType === 'SP');
 const damSpLine = Boolean(!hasBlockedST && damGen1Sys && damGen1Sys.sysType === 'SP');
 const damSpOkLv1 = damSpLine || countAllFactors(effDam) >= 1;
 if (sireSpLine && damSpOkLv1) {
  const damMomSpOk = Boolean((dmfSys && dmfSys.sysType === 'SP') || countAllFactors(dPed.m) >= 1);
  const gen2AllSP = [sffSys, smfSys, dffSys].every((s) => s && s.sysType === 'SP') && damMomSpOk;
  const gen3AllSP = gen2AllSP && missingGen3Slots === 0 && gen3Anc8.every((a, idx) => {
   const s = getEffectiveSys(a, g, simMap);
   return Boolean((s && s.sysType === 'SP') || ((idx === 5 || idx === 7) && countAllFactors(a) >= 1));
  });
  if (gen3AllSP) { explosion += 5; breakdown.push('SP昇華Lv3 (+5)'); }
  else if (gen2AllSP) { const v = Number(getBreedParam('SP_SUBL_LV2', preset, 3, ctx)); explosion += v; breakdown.push(`SP昇華Lv2 (+${v})`); }
  else { const v = Number(getBreedParam('SP_SUBL_LV1', preset, 1, ctx)); explosion += v; breakdown.push(`SP昇華Lv1 (+${v})`); }
 }
 if (hasBlockedST) warnings.push('🔴 母系父系為 ST／黑名單（中斷 SP 昇華）');
 if (shiftWarn) { if (hasFutureSTShift) warnings.push(shiftWarn); else adviceBadges.push(shiftWarn); }
 if ((Boolean(effSire.hasTripleCrown) || simSire3C) && Boolean(effDam.hasTripleCrown)) {
  const v = Number(getBreedParam('TRIPLE_CROWN', preset, 4, ctx));
  explosion += v; breakdown.push(`3冠配合(雙三冠) (+${v})`);
 }
 // V6.0.5: 活力源化大種／名種牡馬因子（排除父馬本尊、大種/名種分計、雙側皆須≥1、近親減半）
 const sireSideAnc = [sPed.f, sPed.ff, sPed.mf, sPed.g3Objs[0], sPed.g3Objs[2], sPed.g3Objs[4], sPed.g3Objs[6]];
 const damSideAnc = [dPed.f, dPed.ff, dPed.mf, dPed.g3Objs[0], dPed.g3Objs[2], dPed.g3Objs[4], dPed.g3Objs[6]];
 let sGreat = 0, dGreat = 0, sFamous = 0, dFamous = 0;
 sireSideAnc.forEach((a) => {
  const t = classifyStallionFactorTier(a, g, simMap);
  if (t === 'GREAT') sGreat++; else if (t === 'FAMOUS') sFamous++;
 });
 damSideAnc.forEach((a) => {
  const t = classifyStallionFactorTier(a, g, simMap);
  if (t === 'GREAT') dGreat++; else if (t === 'FAMOUS') dFamous++;
 });
 const isInbHalf = inb.commonNames.length > 0;
 const vitGreat = (sGreat > 0 && dGreat > 0) ? Math.min(8, isInbHalf ? Math.max(1, Math.floor((sGreat + dGreat) / 2)) : (sGreat + dGreat)) : 0;
 const vitFamous = (sFamous > 0 && dFamous > 0) ? Math.min(8, isInbHalf ? Math.max(1, Math.floor((sFamous + dFamous) / 2)) : (sFamous + dFamous)) : 0;
 const vitalitySourceBonus = vitGreat + vitFamous;
 if (vitGreat > 0) {
  explosion += vitGreat; subparaBonus += Math.round(vitGreat * 0.5);
  breakdown.push(`活力源化大種牡馬因子 (+${vitGreat})`);
 }
 if (vitFamous > 0) {
  explosion += vitFamous; subparaBonus += Math.round(vitFamous * 0.5);
  breakdown.push(`活力源化名種牡馬因子 (+${vitFamous})`);
 }
 // V6.0.5: 母父○／◎（嚴格只看母父本尊直立系統或顯式種牡馬因子，狀態含零細/流行皆認列）
 const damSireObj = dPed.f;
 const directDamSireSys = getDirectEstablishedSys(damSireObj, g, simMap);
 const dsTier = String((damSireObj && damSireObj.stallionFactorTier) || '');
 if (directDamSireSys || dsTier.includes('世界') || dsTier.includes('大種') || dsTier.includes('名種')) {
  const simDbl = Boolean(directDamSireSys && directDamSireSys._simulated && directDamSireSys._doubleFactor);
  const isParentDirect = Boolean(directDamSireSys && (directDamSireSys.isParent || directDamSireSys.isWorld));
  const isGood2 = simDbl || isParentDirect || countAllFactors(damSireObj) >= 2 || dsTier.includes('大種') || dsTier.includes('世界');
  let dsVal = isGood2 ? 4 : Number(getBreedParam('DAMS_SIRE_GOOD', preset, 2, ctx));
  if (isGood2 && dsVal < 4) dsVal = 4;
  const worldAdd = ((directDamSireSys && directDamSireSys.isWorld) || dsTier.includes('世界')) ? 1 : 0;
  explosion += dsVal + worldAdd;
  breakdown.push(`母父${isGood2 ? '◎' : '○'}${directDamSireSys && directDamSireSys._simulated ? '(模擬確立)' : ''} (+${dsVal}${worldAdd ? '+世界1' : ''})`);
 }
 // V6.0.5: 1/4 異系配合 (+2)
 if (!forbidden && (isOneQuarterOutcross([sPed.ff, sPed.fm, sPed.mf, sPed.mm], g, simMap) || isOneQuarterOutcross([dPed.ff, dPed.fm, dPed.mf, dPed.mm], g, simMap))) {
  explosion += 2;
  breakdown.push('1/4異系配合 (+2)');
 }
 // V6.0.5: 親／子系統ラインブリード
 if (!forbidden) {
  const lb = evalLinebreed(sireGen1Sys, damGen1Sys, [sffSys, smfSys, dffSys, dmfSys], g);
  if (lb.bonus > 0) {
   explosion += lb.bonus;
   breakdown.push(lb.label);
  }
 }
 const nicksEval = evalNicks4Gen(sireGen1Sys, dPed, damGen1Sys, g, preset, ctx, simMap);
 if (nicksEval.totalBonus > 0) {
  explosion += nicksEval.totalBonus;
  subparaBonus += nicksEval.totalBonus;
  const nkLbl = nicksEval.chainLen > 0 ? `${nicksEval.label}ニックス` : 'ニックス(二次)';
  breakdown.push(`${nkLbl} (+${nicksEval.totalBonus})`);
 }
 // V6.0.5: 一般活力補完不加爆發（放進提示）；僅 3 代前 8 格全異系才給完全型 (+3)
 const damLineSys = [damGen1Sys, getEffectiveSys(dPed.mf, g, simMap), getEffectiveSys(dPed.mm, g, simMap), getEffectiveSys(dPed.g3Objs[6], g, simMap)];
 const damLineKeys = new Set(damLineSys.filter(Boolean).map((s) => g.getParentSysName(s)));
 const hasComplete = (inb.commonNames.length === 0 && damLineKeys.size >= 3 && bloodCount >= 7);
 const hasFullComplete = (inb.commonNames.length === 0 && missingGen3Slots === 0 && bloodCount >= 8);
 if (hasFullComplete) { explosion += 3; breakdown.push('完全型活力補完 (+3)'); }
 else if (hasComplete) { adviceBadges.push('⚡ 異系血脈型活力補完 (不計爆)'); }
 const isQualityTriple = Boolean(!forbidden && nicksEval.totalBonus > 0 && hasComplete && bloodCount >= 7 && !hasBlockedST && !sireHasBlockedST && !hasFutureSTShift);
 if (isQualityTriple) adviceBadges.push('🔥三件套滿貫 (ニックス+完全補完+活性≥7)');
 // V6.0.5: ボトムライン活性配合（以各馬所屬區域判定零細/流行：父零細＋母系底線3代皆流行或有因子）
 const sysRef = (ctx && Array.isArray(ctx.systems) && ctx.systems.length) ? ctx.systems : g.sysByKey;
 const sireRare = isRareSysInRegion(sireGen1Sys, sireRegion, sysRef);
 if (sireRare) {
  const btmNodes = [effDam, dPed.m, dPed.mm];
  const btmCheck = btmNodes.map((n) => {
   if (!n || n._yearConflict) return { ok: false, pop: false, fac: false };
   const pop = isPopularSysInRegion(getEffectiveSys(n, g, simMap), damRegion, sysRef);
   const fac = countAllFactors(n) >= 1;
   return { ok: pop || fac, pop, fac };
  });
  if (btmCheck.every((x) => x.ok)) {
   const sG3 = [sPed.ff, sPed.fm, sPed.mf, sPed.mm];
   let sKnown = 0, sAllRare = true;
   sG3.forEach((n) => {
    if (!n || n._yearConflict) return;
    const s = getEffectiveSys(n, g, simMap);
    if (!s) return;
    sKnown++;
    if (!isRareSysInRegion(s, sireRegion, sysRef)) sAllRare = false;
   });
   const lv2Ok = sKnown >= 2 && sAllRare;
   const dG3Pop = lv2Ok && [dPed.ff, dPed.fm, dPed.mf, dPed.mm].every((n, i) => {
    if (!n || n._yearConflict) return false;
    return isPopularSysInRegion(getEffectiveSys(n, g, simMap), damRegion, sysRef) || (i === 3 && countAllFactors(n) >= 1);
   });
   if (dG3Pop) { explosion += 10; breakdown.push('ボトムライン活性Lv3 (+10)'); }
   else if (lv2Ok) { explosion += 6; breakdown.push('ボトムライン活性Lv2 (+6)'); }
   else { explosion += 3; breakdown.push('ボトムライン活性Lv1 (+3)'); }
  }
 }
 const perLv = Number(getBreedParam('FACILITY_LV_PER', preset, 1, ctx));
 const facEval = resolveFacilityBonus(effSire, opts, perLv, sProfile, ctx);
 if (facEval.bonus > 0) { explosion += facEval.bonus; breakdown.push(facEval.label); }
 // V6.0.7-P1: 7大零輸入配合理論＋名牝系＋白徴そっくりさん
 if (!forbidden) {
  const kijunExact = evalKijunKoubai({ sPed, dPed, damRegion, g, evalInbFn: evalInbreedingMasked });
  if (kijunExact.bonus > 0) {
   explosion += kijunExact.bonus; breakdown.push(kijunExact.label);
  } else if (estKijun) {
   const kj = Number(getBreedParam('KIJUN_KOUBAI', preset, 2, ctx));
   if (kj > 0 && (Number(effDam.subOutput || 0) >= 7 || countSpFactors(effDam) >= 1)) {
    explosion += kj; breakdown.push(`基準交配(預估+${kj})`);
   }
  }
  const dosage = evalDosageTheory({ effSire, sPed, dPed, damRegion, g, simMap, getDirectEstFn: getDirectEstablishedSys });
  if (dosage.bonus > 0) { explosion += dosage.bonus; breakdown.push(dosage.label); }
  const rasm = evalRasmussenFactor({ inb, damRegion });
  if (rasm.bonus > 0) { explosion += rasm.bonus; breakdown.push(rasm.label); }
  const mail = evalMailLineActive({ sPed, effDam, dPed, sireGen1Sys, sireRegion, damRegion, sysRef, g, simMap, isPopFn: isPopularSysInRegion, isRareFn: isRareSysInRegion, getEffSysFn: getEffectiveSys });
  if (mail.bonus > 0) { explosion += mail.bonus; breakdown.push(mail.label); }
  const inbAtav = evalInbreedAndAtavism({ effSire, sPed, effDam, dPed, inb, countAllFacFn: countAllFactors, countSpFacFn: countSpFactors });
  if (inbAtav.bonus > 0) { explosion += inbAtav.bonus; inbAtav.items.forEach((x) => breakdown.push(x)); }
  const subExtra = evalSystemSublimationExtra({ sireGen1Sys, damGen1Sys, sffSys, smfSys, dffSys, dmfSys, gen3Anc8, missingGen3Slots, effDam, dPed, g, simMap, getEffSysFn: getEffectiveSys, countAllFacFn: countAllFactors });
  if (subExtra.bonus > 0) { explosion += subExtra.bonus; subExtra.items.forEach((x) => breakdown.push(x)); }
  const famSok = evalMareLineAndSokkuri({ effSire, effDam, ctx });
  if (famSok.bonus > 0) { explosion += famSok.bonus; famSok.items.forEach((x) => breakdown.push(x)); }
 }
 let extraAdvicePts = 0;
 const dramaEv = evalDramaFactorV2026({ effSire, effDam, preset, ctx, getBreedParamFn: getBreedParam });
 if (dramaEv.explosionAdd > 0 && !forbidden) { explosion += dramaEv.explosionAdd; breakdown.push(dramaEv.breakdownLabel); }
 if (dramaEv.adviceAdd > 0) { extraAdvicePts += dramaEv.adviceAdd; adviceBadges.push(dramaEv.adviceLabel); }
 if (Number(effDam.vitality) >= 10) {
  const vv = Number(getBreedParam('VITALITY_FULL_BONUS', preset, 3, ctx));
  extraAdvicePts += vv; adviceBadges.push(`🔥 母馬活力滿10 (建議+${vv}・必受胎)`);
 }
 const coatEval = evaluateCoatBreeding(effSire.coat, effDam.coat, ctx, effSire, effDam);
 const rawShippuHit = evalShippuInazuma(rawSireMerged, rawDamMerged, ctx);
 const shippuHit = evalShippuInazuma(effSire, effDam, ctx);
 const strippedShippuHit = (rawShippuHit && !shippuHit) ? Object.assign({}, rawShippuHit, { reason: '魔改79/S+後條件失效' }) : null;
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
 const estSpAvg = calcEstFoalSpAvg({ sire: effSire, dam: effDam, explosion: finalExplosion, totalSpFac, forbidden });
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
  explosion: finalExplosion, estSpAvg, compositeScore, effKodashi, subparaBonus, bloodCount, inbredPct, inbredDanger,
  isMiracleBlood, miraclePatterns: inb.miraclePatterns, has3x4: inb.has3x4, has4x3: inb.has4x3, has4x4x4: inb.has4x4x4,
  hasFullSiblingInbreed: inb.hasFullSiblingInbreed, inbreedDetails: inb.ancDetails,
  nicksTier: nicksEval.tier, nicksLabel: nicksEval.label, nicksChainLen: nicksEval.chainLen, nicksBonus: nicksEval.totalBonus,
  hasBlockedST, sireHasBlockedST, gen3HasST, hasFutureSTShift,
  sireSysName: sireGen1Sys ? sireGen1Sys.jp : '不明', sireSysType: sireGen1Sys ? sireGen1Sys.sysType : '無',
  damSysName: damGen1Sys ? damGen1Sys.jp : '不明', damSysType: damGen1Sys ? damGen1Sys.sysType : '無',
  facilityMode: facEval.mode, facilityRawBonus: facEval.rawBonus, facilityBonus: facEval.bonus, facilityLabel: facEval.label,
  strippedShippuHit, isQualityTriple, hasComplete,
  effectiveSireEdited: Boolean(effSire._isEditedMax), effectiveDamEdited: Boolean(effDam._isEditedMax),
  breakdown, adviceBadges, warnings, pedHints, coatEval, shippuHit
 };
}
export function calcBreedingWithSimDelta(sire, dam, opts = {}, ctx = APP) {
 const baseOpts = Object.assign({}, opts, { simEstablishedSires: [] });
 const base = calcBreedingV51(sire, dam, baseOpts, ctx);
 const simList = Array.isArray(opts.simEstablishedSires) ? opts.simEstablishedSires.filter(Boolean) : [];
 if (!simList.length) return { base, sim: base, baseExplosion: base.explosion, simExplosion: base.explosion, deltaExplosion: 0, deltaComposite: 0, deltaItems: [] };
 const sim = calcBreedingV51(sire, dam, opts, ctx);
 const parsePts = (arr) => {
  const mp = new Map();
  (arr || []).forEach((s) => {
   const m = String(s || '').match(/^([^(（]+).*?\(\+(\d+)/);
   if (m) {
    const lbl = m[1].replace(/\(模擬確立\)/g, '').trim();
    mp.set(lbl, (mp.get(lbl) || 0) + Number(m[2]));
   }
  });
  return mp;
 };
 const bMap = parsePts(base.breakdown), sMap = parsePts(sim.breakdown), deltaItems = [];
 sMap.forEach((sv, lbl) => {
  const diff = sv - (bMap.get(lbl) || 0);
  if (diff > 0) deltaItems.push(`+${lbl}${diff}`);
 });
 return {
  base, sim,
  baseExplosion: base.explosion,
  simExplosion: sim.explosion,
  deltaExplosion: (base.forbidden || sim.forbidden) ? 0 : (sim.explosion - base.explosion),
  deltaComposite: Number((sim.compositeScore - base.compositeScore).toFixed(1)),
  deltaItems
 };
}
export function evaluateArmySires(sires = [], dams = [], opts = {}, ctx = APP) {
 const g = opts.graph || buildGraphIndex(ctx);
 const highExpThreshold = Number(opts.highExpThreshold || 18);
 const avoidST = opts.avoidST !== false;
 const activeDams = (dams || []).filter(Boolean);
 if (!activeDams.length || !Array.isArray(sires) || !sires.length) return [];
 // 預熱母馬血統快取，避免內層重複展開
 activeDams.forEach((d) => { g.resolvePed3(d); g.getSysOfHorse(d); });
 const results = sires.map((sire) => {
  let validCount = 0, highExpCount = 0, outcrossCount = 0, nicksHits = 0, miracleHits = 0, expSum = 0;
  const matches = [];
  for (let i = 0; i < activeDams.length; i++) {
   const dam = activeDams[i];
   const res = calcBreedingV51(sire, dam, Object.assign({}, opts, { graph: g }), ctx);
   if (res.forbidden) continue;
   if (avoidST && (res.hasBlockedST || res.sireHasBlockedST)) continue;
   validCount++;
   expSum += res.explosion;
   if (res.explosion >= highExpThreshold) highExpCount++;
   if (res.inbredPct === 0) outcrossCount++;
   if (res.nicksBonus > 0) nicksHits++;
   if (res.isMiracleBlood) miracleHits++;
   matches.push({ dam, res });
  }
  matches.sort((a, b) => b.res.explosion - a.res.explosion || b.res.compositeScore - a.res.compositeScore);
  const total = activeDams.length;
  const avgExplosion = validCount > 0 ? Number((expSum / validCount).toFixed(1)) : 0;
  const fitRatePct = total > 0 ? Math.round((highExpCount / total) * 100) : 0;
  const validRatePct = total > 0 ? Math.round((validCount / total) * 100) : 0;
  const outcrossRatePct = validCount > 0 ? Math.round((outcrossCount / validCount) * 100) : 0;
  return {
   sire, totalDams: total, validCount, highExpCount, fitRatePct, validRatePct,
   avgExplosion, outcrossRatePct, nicksHits, miracleHits,
   topMatches: matches.slice(0, 5)
  };
 });
 return results.sort((a, b) => (b.fitRatePct - a.fitRatePct) || (b.avgExplosion - a.avgExplosion) || (Number(b.sire.subOutput || 0) - Number(a.sire.subOutput || 0)));
}
