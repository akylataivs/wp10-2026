// WP10 2026 V6.0.4 — Pure Zero-DOM M×N Matrix Pro Engine (+彈性海選5源/可調預篩/年底轉繁標籤)
// 8大角色×5階印記雙軸｜精簡11鈕＋更多快選｜血統盤點預設僅計已持有且已出生(排除待買/未出生，可選含待買)｜全量庫雙軌仔出｜可調母馬高齡門檻
import { APP } from './api.js';
import { cleanPlaceholder, mergeHorseWithMaster, countAbilityFactors, estimateDistRangeFromStamina, normalizeTemper, normalizeRunningStyle } from './engine_params.js';
import { normKey, compareGojuon, isAceHorse, classifyMasterSource } from './engine_dict.js';
import { isHorseBanned, normalizeCoatName, inferRegionFromCountry, buildMasterHexPayload, formatHorseName } from './engine_graph.js';
import {
  classifyPurchaseWindow, resolveBoughtRanchStatus, calcFit3Total, getHorseMark, isRetireRaceYearValid,
  setMarkTagInNote, calcHorseRareMetrics, findFutureHistoricalOffspring, MARK_RANK
} from './engine_filter_sort.js';
import { normalizeFlexFilter, evalFlexMareMatch, rankAndCapMasterMares } from './engine_matrix_presets.js';
import {
  loadStrategyProfile, getRoleFromNote, ROLE_RANK, PROTECTED_ROLES,
  evaluateFictionalHorse, getMareRetireAgeThresholds
} from './engine_strategy.js';
import { buildFounderMacroSnapshot, buildMareMeritMap, MEETING_PROMPTS } from './engine_ai_pack.js';

export { buildMareMeritMap };
export const MAX_MATRIX_SIRES = 15;
export const MATRIX_POOLS = [
  ['core_ranch', '👑 自家核心主力(★/◎/保護角色/仔≥7)'], ['all_ranch', '🏠 全體在籍繁殖母馬'],
  ['all_plus_young', '🌱 在籍＋現役＋幼駒母馬'], ['ranch_wish', '🛒 牧場待買清單(母馬)'],
  ['year_buy_both', '✏️ 本輪單年可改・可買史實母馬(繁殖+競技)'], ['master_ps5', '🌍 全量史實母馬庫(自訂年份+PS5篩選)']
];
export const MATRIX_SORTS = [
  ['max', '🏆 最高爆發(單公專武)'], ['avg', '📊 平均爆發(百搭神母)'], ['cnt26', '🎯 高分達標數(≥26)'],
  ['buy', '💎 綜合採購分(含稀缺+固有)'], ['blood_rare', '🧬 血統稀缺優先(空缺→偏多)'], ['role_mark', '🏷️ 角色→★細排'],
  ['kodashi', '💎 仔出'], ['fit3', '⚡ 瞬消持'], ['age', '🎂 年齡']
];
// V6.0.1 主列精簡 11 鈕（1 排清爽）
export const MATRIX_PRESETS = [
  ['ROLE_ACE', '👑王牌'], ['ROLE_BACKUP', '🛡️備援'], ['ROLE_SUBLINE', '🌟副系'], ['BRANCH_3P1', '🌿3+1錨點'],
  ['OWNED', '🏠全在籍'], ['YOUNG', '🏇現役幼駒'], ['OUTCROSS', '🌟08副系'],
  ['REG_JP', 'JP'], ['REG_US', 'US'], ['REG_EU', 'EU'], ['CLEAR', '🧹全清']
];
// 其餘快選全數收納於「＋更多快選...」下拉，功能一顆不減
export const MATRIX_PRESETS_MORE = [
  ['ROLE_SOLE', '🧬獨苗'], ['ROLE_LINE', '⚙️建系'], ['ROLE_CULL', '❌清倉'],
  ['ROLE_WASH', '🧪洗血'], ['ROLE_TREASURE', '🎀珍藏'],
  ['TIER_KEEP', '🟢系統必留'], ['TIER_HOLD', '🟡系統保底'],
  ['MARK_TOP2', '★+◎ 細排前段'], ['MARK_STAR', '★'], ['MARK_DBL', '◎'], ['MARK_CIR', '◯'], ['MARK_TRI', '▲']
];
export const MATRIX_YSUBS = [
  ['EDIT_ONLY_1Y', '✏️僅本輪單年可Edit'],
  ['EDIT_1Y_PLUS_BROOD', '🔥本輪單年Edit＋今年純繁'],
  ['EDIT_FUTURE3', '🔭未來1~3年可Edit神胚'],
  ['ALL_WITH_ACTIVE_BROOD', '🏠含在役純繁(≤18歲)＋競技'],
  ['BROOD_ACTIVE', '🔒僅純繁殖母馬(即買即配)']
];
export const FAC_MODE_ZH = { CURRENT: '現況實際', NORM_3: '普通滿級+3', NORM_6: '10傑全滿+6' };
export const formatFacilityModeZh = (m) => FAC_MODE_ZH[m] || String(m || '普通滿級+3');

export const DEFAULT_BUY_THRESHOLDS = Object.freeze({
  broodMinK: 7,
  raceMinK: 7,
  allowSpecial: true,
  specialMinK: 5,
  specialFit3: 20,
  specialUnique: true,
  specialRareCoat: true,
  specialFactor2: true
});

export function normalizeBuyThresholds(raw) {
  const d = Object.assign({}, DEFAULT_BUY_THRESHOLDS);
  if (!raw || typeof raw !== 'object') return d;
  const clamp = (v, lo, hi, defV) => {
    if (v === '' || v === null || v === undefined) return defV;
    const n = parseInt(v, 10);
    return isNaN(n) ? defV : Math.max(lo, Math.min(hi, n));
  };
  d.broodMinK = clamp(raw.broodMinK, 0, 10, d.broodMinK);
  d.raceMinK = clamp(raw.raceMinK, 0, 10, d.raceMinK);
  d.specialMinK = clamp(raw.specialMinK, 0, 10, d.specialMinK);
  d.specialFit3 = clamp(raw.specialFit3, 0, 30, d.specialFit3);
  if (typeof raw.allowSpecial === 'boolean') d.allowSpecial = raw.allowSpecial;
  if (typeof raw.specialUnique === 'boolean') d.specialUnique = raw.specialUnique;
  if (typeof raw.specialRareCoat === 'boolean') d.specialRareCoat = raw.specialRareCoat;
  if (typeof raw.specialFactor2 === 'boolean') d.specialFactor2 = raw.specialFactor2;
  return d;
}

export function getEditTargetYear(gameYear = APP.gameYear, editWindow = APP.editWindow) {
  const gy = Number(gameYear) || 1972;
  return editWindow === 'BEFORE_APR' ? gy : gy + 1;
}

export function getYearBuySubLabel(subKey, gameYear = APP.gameYear, editWindow = APP.editWindow) {
  const ty = getEditTargetYear(gameYear, editWindow);
  if (subKey === 'EDIT_ONLY_1Y' || subKey === 'EDIT_ONLY') return `✏️僅${ty}年可Edit`;
  if (subKey === 'EDIT_1Y_PLUS_BROOD' || subKey === 'BOTH') return `🔥${ty}年Edit＋今年純繁`;
  const found = MATRIX_YSUBS.find(([k]) => k === subKey);
  return found ? found[1] : subKey;
}

export function evalMareBuyEligibility(horse, src, thresholds = null, ctx = APP) {
  const th = normalizeBuyThresholds(thresholds);
  const kd = Number(horse && horse.subOutput) || 0;
  const fit3 = calcFit3Total(horse);
  const coat = normalizeCoatName(horse && horse.coat, horse);
  const isBrood = Boolean(src && src.isBroodmareOnly);
  const minK = isBrood ? th.broodMinK : th.raceMinK;
  if (kd >= minK) return { pass: true, kodashi: kd, fit3, isSpecial: false, specialReasons: [], specialLabel: '' };
  if (!th.allowSpecial) return { pass: false, kodashi: kd, fit3, isSpecial: false, specialReasons: [], specialLabel: '' };
  if (isBrood) {
    if (th.specialRareCoat && /白毛/.test(coat)) {
      return { pass: true, kodashi: kd, fit3, isSpecial: true, specialReasons: ['白毛'], specialLabel: '特例(白毛)' };
    }
    return { pass: false, kodashi: kd, fit3, isSpecial: false, specialReasons: [], specialLabel: '' };
  }
  if (kd < th.specialMinK) return { pass: false, kodashi: kd, fit3, isSpecial: false, specialReasons: [], specialLabel: '' };
  const reasons = [];
  if (th.specialUnique && String(horse && horse.uniqueTrait || '').includes('[固]')) reasons.push('固有');
  if (th.specialFit3 > 0 && fit3 >= th.specialFit3) reasons.push(`計${fit3}`);
  if (th.specialRareCoat && /白毛|尾花/.test(coat)) reasons.push('稀有毛');
  if (th.specialFactor2 && countAbilityFactors(horse) >= 2) reasons.push('雙因子');
  if (reasons.length) {
    return { pass: true, kodashi: kd, fit3, isSpecial: true, specialReasons: reasons, specialLabel: `特例(${reasons.join('/')})` };
  }
  return { pass: false, kodashi: kd, fit3, isSpecial: false, specialReasons: [], specialLabel: '' };
}

export function formatMareAgeMeta(retCd, ctx = APP) {
  if (!retCd || retCd.age === null || retCd.age === undefined) return '-';
  const { alertAge } = getMareRetireAgeThresholds(ctx);
  if (retCd.isOwnRanch && retCd.age >= alertAge && retCd.seasonsLeft !== null) {
    return `${retCd.age}歲・剩${retCd.seasonsLeft}季`;
  }
  return `${retCd.age}歲`;
}

export function formatBloodStockText(baseCount, addedCount = 0) {
  const b = Number(baseCount || 0), a = Number(addedCount || 0), tot = b + a;
  const numStr = a > 0 ? `${b}+${a}匹` : `${b}匹`;
  if (tot === 0) return `🟢空缺(${numStr})`;
  if (tot === 1) return `🔵稀缺(${numStr})`;
  if (tot <= 3) return `🟡適中(${numStr})`;
  return `🔴偏多(${numStr})`;
}

/**
 * 牧場母馬親系統血統盤點（預設僅計「已持有且已出生」：在籍中/現役中/幼駒且生年<=遊戲年，排除 [角:清倉] 與待買清單；
 * 若 opts.includeWish === true 才併入待買清單供模擬檢視）
 */
export function buildRanchBloodlineInventory(g, ctx = APP, opts = {}) {
  const includeWish = Boolean(opts && opts.includeWish);
  const gy = Number(opts && opts.gameYear ? opts.gameYear : (ctx && ctx.gameYear)) || 1972;
  const counts = new Map();
  const wishOnlyCounts = new Map();
  let totalMares = 0;
  let excludedCullCount = 0;
  let excludedWishCount = 0;
  let excludedUnbornCount = 0;
  const ownedStatuses = new Set(['在籍中', '現役中', '幼駒']);
  const wishStatuses = new Set(['待買清單', '🌟未來副系種馬']);
  const resolveParent = (h) => {
    if (!h || !g) return { parentName: '不明', parentKey: '' };
    const sys = g.getSysOfHorse(h);
    if (!sys) return { parentName: '不明', parentKey: '' };
    const pName = (typeof g.getParentSysName === 'function' ? g.getParentSysName(sys) : '') || sys.parentJp || sys.jp || '不明';
    const clean = String(pName).replace(/系$/, '').trim() || '不明';
    return { parentName: clean, parentKey: normKey(clean) };
  };
  (ctx.ranch || []).forEach((m) => {
    if (!m || m.sex !== '牝') return;
    const isOwned = ownedStatuses.has(m.ranchStatus);
    const isWish = wishStatuses.has(m.ranchStatus);
    if (!isOwned && !isWish) return;
    if (getRoleFromNote(m.note) === '清倉') { excludedCullCount++; return; }
    const by = Number(m.birthYear) || 0;
    const { parentName, parentKey } = resolveParent(m);
    if (isWish && !includeWish) {
      excludedWishCount++;
      if (parentKey) wishOnlyCounts.set(parentKey, (wishOnlyCounts.get(parentKey) || 0) + 1);
      return;
    }
    if (!includeWish && by > 1800 && by > gy) {
      excludedUnbornCount++;
      return;
    }
    totalMares++;
    if (!parentKey) return;
    let rec = counts.get(parentKey);
    if (!rec) { rec = { name: parentName, key: parentKey, count: 0, ownedCount: 0, wishCount: 0 }; counts.set(parentKey, rec); }
    rec.count++;
    if (isWish) rec.wishCount++;
    else rec.ownedCount++;
  });
  const sorted = [...counts.values()].sort((a, b) => (b.count - a.count) || compareGojuon(a.name, b.name));
  const crowded = sorted.filter((x) => x.count >= 4);
  const scarce = sorted.filter((x) => x.count === 1);
  const summaryText = sorted.length
    ? sorted.slice(0, 10).map((x) => `${x.name.slice(0, 5)}${x.count}匹${x.count >= 4 ? '(多)' : (x.count === 1 ? '(稀)' : '')}`).join('｜')
    : '尚無已持有母馬血統資料';
  return {
    counts, wishOnlyCounts, includeWish, totalMares, excludedCullCount, excludedWishCount, excludedUnbornCount, sorted, crowded, scarce, summaryText,
    getForHorse(h) {
      const { parentName, parentKey } = resolveParent(h);
      const rec = parentKey ? counts.get(parentKey) : null;
      const count = rec ? rec.count : 0;
      const wishRefCount = parentKey ? (includeWish ? (rec ? rec.wishCount : 0) : (wishOnlyCounts.get(parentKey) || 0)) : 0;
      const level = count === 0 ? 'EMPTY' : (count === 1 ? 'SCARCE' : (count <= 3 ? 'OK' : 'CROWDED'));
      return { parentName, parentKey, count, wishRefCount, level, badgeText: formatBloodStockText(count, 0) };
    }
  };
}

export function makeMatrixHorseKey(h) {
  if (!h) return '';
  return `${normKey(h.nameJp || h.nameEn || h.foalName)}_${Number(h.birthYear) || 0}`;
}

export function buildRanchStatusMap(ctx = APP) {
  const exact = new Map(), noYear = new Map();
  (ctx.ranch || []).forEach((r) => {
    if (!r || ['舊檔封存', '已退役售出'].includes(r.ranchStatus)) return;
    const nk = normKey(r.nameJp), by = Number(r.birthYear) || 0;
    if (!nk) return;
    if (by > 0) exact.set(`${nk}_${by}`, r.ranchStatus);
    else noYear.set(nk, r.ranchStatus);
  });
  return {
    exact, noYear,
    getStatus(h) {
      const nk = normKey(h && (h.nameJp || h.nameEn)), by = Number(h && h.birthYear) || 0;
      return nk ? ((by > 0 ? exact.get(`${nk}_${by}`) : '') || noYear.get(nk) || '') : '';
    }
  };
}

function getSirePriorityScore_(s, localMarks = null) {
  let sc = 0;
  if (isAceHorse(s)) sc += 1000;
  sc += (MARK_RANK[getHorseMark(s, localMarks)] || 0) * 120;
  sc += (ROLE_RANK[getRoleFromNote(s.note)] || 0) * 12;
  if (s.ranchStatus === '在籍中') sc += 60;
  else if (s.ranchStatus === '現役中') sc += 35;
  else if (s.ranchStatus === '幼駒' || s.ranchStatus === '09幼駒') sc += 20;
  else if (s._isOutcross) sc += 15;
  return sc;
}

export function collectBranchAnchorKeys(profile = null) {
  const prof = profile || loadStrategyProfile(APP);
  const set = new Set();
  if (prof && prof.sireLineGoal && prof.sireLineGoal.founder) set.add(normKey(prof.sireLineGoal.founder));
  if (prof && prof.branches) {
    Object.values(prof.branches).forEach((b) => {
      (b && Array.isArray(b.anchors) ? b.anchors : []).forEach((nm) => {
        const nk = normKey(nm);
        if (nk) set.add(nk);
      });
    });
  }
  return set;
}

export function selectSiresByPreset(allSires = [], presetKey = 'ACE', opts = {}, ctx = APP) {
  const maxSires = Number(opts.maxSires) || MAX_MATRIX_SIRES;
  const stack = Boolean(opts.stack);
  const curKeys = opts.currentKeys instanceof Set ? new Set(opts.currentKeys) : new Set(Array.isArray(opts.currentKeys) ? opts.currentKeys : []);
  const localMarks = opts.localMarks || null;
  const prof = opts.strategyProfile || loadStrategyProfile(ctx);
  if (presetKey === 'CLEAR') return { keys: new Set(), matchedCount: 0, selectedCount: 0, overflowCount: 0 };

  const anchorKeys = presetKey === 'BRANCH_3P1' ? collectBranchAnchorKeys(prof) : null;
  const matched = (allSires || []).filter((s) => {
    if (!s) return false;
    const mk = getHorseMark(s, localMarks), role = getRoleFromNote(s.note);
    const reg = s.region || s.origin || 'JP', st = String(s.ranchStatus || '');
    switch (presetKey) {
      case 'ACE': return isAceHorse(s);
      case 'OWNED': return st === '在籍中' && !s._isOutcross;
      case 'YOUNG': return ['現役中', '幼駒', '09幼駒'].includes(st);
      case 'OUTCROSS': return Boolean(s._isOutcross);
      case 'BRANCH_3P1': return anchorKeys.has(normKey(s.nameJp)) || anchorKeys.has(normKey(s.nameEn));
      case 'ROLE_ACE': return role === '王牌' || (!role && isAceHorse(s));
      case 'ROLE_BACKUP': return role === '備援';
      case 'ROLE_SUBLINE': return role === '副系';
      case 'ROLE_SOLE': return role === '獨苗';
      case 'ROLE_LINE': return role === '建系';
      case 'ROLE_WASH': return role === '洗血';
      case 'ROLE_TREASURE': return role === '珍藏';
      case 'ROLE_CULL': return role === '清倉';
      case 'TIER_KEEP': return evaluateFictionalHorse(s, { strategyProfile: prof }, ctx).tier === 'KEEP';
      case 'TIER_HOLD': return evaluateFictionalHorse(s, { strategyProfile: prof }, ctx).tier === 'HOLD';
      case 'MARK_STAR': return mk === '★';
      case 'MARK_DBL': return mk === '◎';
      case 'MARK_TOP2': return mk === '★' || mk === '◎';
      case 'MARK_CIR': return mk === '◯';
      case 'MARK_TRI': return mk === '▲';
      case 'REG_JP': return reg === 'JP';
      case 'REG_US': return reg === 'US';
      case 'REG_EU': return reg === 'EU';
      default: return false;
    }
  });

  const combined = new Map();
  if (stack) {
    (allSires || []).forEach((s) => {
      const k = makeMatrixHorseKey(s);
      if (k && curKeys.has(k)) combined.set(k, s);
    });
  }
  matched.forEach((s) => {
    const k = makeMatrixHorseKey(s);
    if (k && !combined.has(k)) combined.set(k, s);
  });

  const ranked = [...combined.entries()]
    .map(([k, s], idx) => ({ k, s, pri: getSirePriorityScore_(s, localMarks), idx }))
    .sort((a, b) => (b.pri - a.pri) || (a.idx - b.idx));

  const nextKeys = new Set(ranked.slice(0, maxSires).map((x) => x.k));
  return {
    keys: nextKeys,
    matchedCount: matched.length,
    selectedCount: nextKeys.size,
    overflowCount: Math.max(0, ranked.length - maxSires)
  };
}

export function buildSireBadgeLabel(s, localMarks = null) {
  if (!s) return { prefix: '', yrTag: '', mark: '', role: '', reg: 'JP' };
  const bits = [];
  if (isAceHorse(s)) bits.push('👑');
  const mk = getHorseMark(s, localMarks);
  if (mk) bits.push(mk);
  const role = getRoleFromNote(s.note);
  const rShort = { '王牌': '王', '備援': '備', '副系': '副', '獨苗': '獨', '建系': '建', '洗血': '洗', '珍藏': '珍', '清倉': '清' }[role];
  if (rShort) bits.push(rShort);
  const reg = s.region || s.origin || 'JP';
  bits.push(reg);
  if (s._isOutcross && rShort !== '副') bits.push('副');
  const yr = Number(s.birthYear) > 1800 ? String(s.birthYear).slice(-2) : '';
  return { prefix: bits.join(''), yrTag: yr ? `(${yr})` : '', mark: mk, role, reg };
}

export function resolveMatrixMarePool(opts = {}, ctx = APP) {
  const pool = opts.marePool || 'core_ranch';
  const gy = Number(opts.gameYear || ctx.gameYear) || 1972;
  const ew = opts.editWindow || ctx.editWindow || 'BEFORE_APR';
  const editTargetYear = getEditTargetYear(gy, ew);
  const graph = opts.graph || null, banned = opts.banned || null;
  const ranchLookup = opts.ranchLookup || buildRanchStatusMap(ctx);
  const localMarks = opts.localMarks || null;
  const ranch = ctx.ranch || [], master = ctx.master || [];
  const isMasterPool = pool === 'year_buy_both' || pool === 'master_ps5';
  const buyTh = opts.buyThresholds ? normalizeBuyThresholds(opts.buyThresholds) : DEFAULT_BUY_THRESHOLDS;
  const specialMap = new Map();

  let list = [];
  if (!isMasterPool) {
    list = ranch.filter((h) => {
      if (!h || h.sex !== '牝') return false;
      if (pool === 'core_ranch') {
        return h.ranchStatus === '在籍中' && (
          ['★', '◎'].includes(getHorseMark(h, localMarks))
          || PROTECTED_ROLES.includes(getRoleFromNote(h.note))
          || isAceHorse(h) || Number(h.subOutput || 0) >= 7
        );
      }
      if (pool === 'all_plus_young') return ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus);
      if (pool === 'ranch_wish') return ['待買清單', '🌟未來副系種馬'].includes(h.ranchStatus);
      return h.ranchStatus === '在籍中';
    });
    if (opts.onlyAceMare) list = list.filter((h) => isAceHorse(h));
    if (opts.ranchMark && opts.ranchMark !== 'ALL') {
      list = list.filter((h) => opts.ranchMark === 'TOP2'
        ? ['★', '◎'].includes(getHorseMark(h, localMarks))
        : getHorseMark(h, localMarks) === opts.ranchMark);
    }
    if (opts.ranchRole && opts.ranchRole !== 'ALL') {
      list = list.filter((h) => { const er = getRoleFromNote(h.note) || (isAceHorse(h) ? '王牌' : ''); return opts.ranchRole === 'UNSET' ? !er : er === opts.ranchRole; });
    }
    if (opts.fictTier && opts.fictTier !== 'ALL') {
      const prof = opts.strategyProfile || loadStrategyProfile(ctx);
      list = list.filter((h) => evaluateFictionalHorse(mergeHorseWithMaster(h, graph ? graph.lookupMasterExact(h) : null), { strategyProfile: prof }, ctx).tier === opts.fictTier);
    }
    if (opts.regionFilter && opts.regionFilter !== 'ALL') list = list.filter((h) => (h.region || 'JP') === opts.regionFilter);
  } else {
    let subMode = opts.yearBuySub || 'EDIT_ONLY_1Y';
    if (subMode === 'EDIT_ONLY') subMode = 'EDIT_ONLY_1Y';
    if (subMode === 'BOTH') subMode = 'EDIT_1Y_PLUS_BROOD';
    const yMin = Number(opts.yearMin) || gy, yMax = Number(opts.yearMax) || (gy + 1);
    const exactY = opts.exactYear && opts.exactYear !== 'ALL' ? Number(opts.exactYear) : 0;
    const hasAgeChips = opts.ps5 && opts.ps5.ageChips && opts.ps5.ageChips.size > 0;
    list = master.filter((h) => {
      if (!h || h.sex !== '牝') return false;
      const src = classifyMasterSource(h);
      if (src.isExternalAncestor || src.isRetireStub) return false;
      if (banned && isHorseBanned(h, banned)) return false;
      if (opts.hideOwnedOrWish && ranchLookup.getStatus(h)) return false;
      if (opts.regionFilter && opts.regionFilter !== 'ALL' && src.region !== opts.regionFilter) return false;
      const by = Number(h.birthYear || 0);
      const hasMq = Boolean(String(opts.mareQuery || '').trim());
      if (pool === 'year_buy_both') {
        const pw = classifyPurchaseWindow(h, gy, ew);
        if (!hasMq) {
        if (opts.flexFilter) {
          if (!evalFlexMareMatch(h, src, pw, opts.flexFilter, { gy, editTargetYear })) return false;
        } else {
          const ageNow = pw.age;
          const isEdit1Y = pw.canEdit && by === editTargetYear;
          const isBroodNew = src.isBroodmareOnly && pw.buyYear === gy;
          const isBroodActive = src.isBroodmareOnly && pw.buyYear > 1800 && pw.buyYear <= gy && (ageNow === null || ageNow <= 18);
          let inWindow = false;
          if (subMode === 'EDIT_ONLY_1Y') inWindow = isEdit1Y;
          else if (subMode === 'EDIT_FUTURE3') inWindow = pw.canEdit && by > 1800 && by <= gy + 3;
          else if (subMode === 'BROOD_NEW') inWindow = isBroodNew;
          else if (subMode === 'BROOD_ACTIVE') inWindow = isBroodNew || isBroodActive;
          else if (subMode === 'ALL_WITH_ACTIVE_BROOD') inWindow = isEdit1Y || isBroodNew || isBroodActive;
          else inWindow = isEdit1Y || isBroodNew;
          if (!inWindow) return false;
        }
        }
        if (!hasMq && opts.buyThresholds && opts.useThresholds !== false) {
          const elig = evalMareBuyEligibility(h, src, buyTh, ctx);
          if (!elig.pass) return false;
          if (elig.isSpecial) specialMap.set(makeMatrixHorseKey(h), elig);
        }
        return true;
      }
      if (!hasMq && exactY > 0 && by !== exactY) return false;
      if (!hasMq && exactY <= 0 && !hasAgeChips && by > 1800 && (by < yMin || by > yMax)) return false;
      if (opts.applyThresholdsInMaster && opts.buyThresholds) {
        const elig = evalMareBuyEligibility(h, src, buyTh, ctx);
        if (!elig.pass) return false;
        if (elig.isSpecial) specialMap.set(makeMatrixHorseKey(h), elig);
      }
      return true;
    });
  }

  if (typeof opts.matchPs5Fn === 'function' && opts.ps5) {
    const ps5NoSex = Object.assign({}, opts.ps5, { sexM: true, sexF: true, ageChips: pool === 'master_ps5' ? (opts.ps5.ageChips || new Set()) : new Set() });
    list = list.filter((h) => opts.matchPs5Fn(isMasterPool ? h : mergeHorseWithMaster(h, graph ? graph.lookupMasterExact(h) : null), ps5NoSex));
  }
  if (opts.sysFilter === 'NO_ST' && graph) {
    list = list.filter((h) => { const s = graph.getSysOfHorse(h); return !(s && (s.sysType === 'ST' || s.blocked)); });
  } else if (opts.sysFilter === 'PURE_SP' && graph) {
    list = list.filter((h) => { const s = graph.getSysOfHorse(h); return Boolean(s && s.sysType === 'SP' && !s.blocked); });
  }
  if (opts.onlyScarceBlood && graph) {
    const inv = opts.bloodInv || buildRanchBloodlineInventory(graph, ctx);
    list = list.filter((h) => {
      const bi = inv.getForHorse(h);
      return bi.count <= 1 || calcHorseRareMetrics(h, graph, 'AUTO').isRare;
    });
  }
  if (opts.onlyFutureFoal && opts.offspringIdx) {
    list = list.filter((h) => findFutureHistoricalOffspring(h, opts.offspringIdx, gy).length > 0);
  }
  const mq = String(opts.mareQuery || '').trim().toLowerCase();
  if (mq) {
    list = list.filter((h) => {
      const fn = formatHorseName(h, { owned: !isMasterPool }, ctx);
      return [h.nameJp, h.nameEn, fn.meta.en, h.sireRaw, h.damRaw, h.note].some((x) => String(x || '').toLowerCase().includes(mq));
    });
  }

  const totalBeforeCap = list.length;
  const flexNorm = opts.flexFilter ? normalizeFlexFilter(opts.flexFilter) : null;
  const preCap = Number(opts.preCap) || (flexNorm ? flexNorm.preCap : (isMasterPool ? 240 : 999));
  const preSort = opts.preSort || (flexNorm ? flexNorm.preSort : 'composite');
  if (isMasterPool && list.length > preCap) {
    list = rankAndCapMasterMares(list, preCap, preSort, {
      specialMap, calcFit3Fn: calcFit3Total, compareGojuonFn: compareGojuon, makeKeyFn: makeMatrixHorseKey
    });
  }
  return { mares: list, isMasterPool, totalBeforeCap, preCapped: totalBeforeCap > list.length, preCap, preSort, editTargetYear, specialMap };
}

export function enrichMatrixStats(matrix, opts = {}, ctx = APP) {
  if (!matrix) return matrix;
  const gy = Number(matrix.gameYear || ctx.gameYear) || 1972;
  const ew = opts.editWindow || ctx.editWindow || 'BEFORE_APR';
  const g = opts.graph || null;
  const ranchLookup = opts.ranchLookup || buildRanchStatusMap(ctx);
  const bloodInv = opts.bloodInv || buildRanchBloodlineInventory(g, ctx);
  const meritMap = opts.meritMap || buildMareMeritMap(ctx);
  const specialMap = opts.specialMap instanceof Map ? opts.specialMap : new Map();
  const colAcc = Array.from({ length: (matrix.sireMeta || []).length }, () => ({ sum: 0, n: 0, max: -999, cnt26: 0, cnt28: 0, cnt29: 0, validCnt: 0 }));

  const rows = (matrix.rows || []).map((r) => {
    let maxExp = -999, sumExp = 0, validCnt = 0, cnt26 = 0, cnt28 = 0, cnt29 = 0, bestSireIdx = -1, anySp2 = false;
    (r.cells || []).forEach((c, ci) => {
      const ok = !c.res.forbidden && !c.res.hasBlockedST;
      const ex = Number(c.res.explosion || 0);
      if (c.isSp2) anySp2 = true;
      if (ok) {
        validCnt++; sumExp += ex;
        if (ex > maxExp) { maxExp = ex; bestSireIdx = ci; }
        if (ex >= 26) cnt26++;
        if (ex >= 28) cnt28++;
        if (ex >= 29) cnt29++;
        if (colAcc[ci]) {
          colAcc[ci].sum += ex; colAcc[ci].n++; colAcc[ci].validCnt++;
          if (ex > colAcc[ci].max) colAcc[ci].max = ex;
          if (ex >= 26) colAcc[ci].cnt26++;
          if (ex >= 28) colAcc[ci].cnt28++;
          if (ex >= 29) colAcc[ci].cnt29++;
        }
      }
    });
    const avgExp = validCnt > 0 ? Number((sumExp / validCnt).toFixed(1)) : 0;
    const effMax = validCnt > 0 ? maxExp : 0;
    const effM = r.effMare || r.mare;
    const pw = classifyPurchaseWindow(effM, gy, ew);
    const rare = g ? calcHorseRareMetrics(effM, g, 'AUTO') : { isRare: false, ped3RareCount: 0 };
    const bInfo = bloodInv.getForHorse(effM);
    const meritInfo = meritMap.getForMare(r.mare);
    const specialInfo = specialMap.get(r.rowKey) || null;
    const hasUnique = String(effM && effM.uniqueTrait || '').includes('[固]');
    const bloodBonus = bInfo.count === 0 ? 4.0 : (bInfo.count === 1 ? 2.0 : (bInfo.count >= 6 ? -4.0 : (bInfo.count >= 4 ? -2.0 : 0)));
    const worldRareBonus = (rare.isRare ? 3.0 : 0) + Math.min(3, Number(rare.ped3RareCount || 0)) * 0.6;
    const buyScore = Number((
      effMax * 1.05 + avgExp * 0.85 + cnt26 * 1.1 + Number(r.kodashi || 0) * 1.5 + Number(r.fit3 || 0) * 0.35
      + (anySp2 ? 2.5 : 0) + (String(r.sysLabel || '').includes('SP') ? 1.5 : 0)
      + (cleanPlaceholder(effM && effM.femaleFamily) ? 1.2 : 0)
      + (hasUnique ? 2.2 : 0) + (Number(r.fit3 || 0) >= 20 ? 1.5 : 0)
      + bloodBonus + worldRareBonus + (r.futFoals && r.futFoals.length ? 1.2 : 0)
    ).toFixed(1));

    const src = pw.src || {};
    let sourceKind = 'OWN', sourceBadge = '';
    if (!r.mare.ranchStatus || opts.isMasterPool) {
      if (src.isBroodmareOnly) {
        sourceKind = 'BROOD';
        sourceBadge = pw.buyYear === gy ? '🏠純繁(今年可買)' : (pw.buyYear > gy ? `🏠純繁(${String(pw.buyYear).slice(-2)}入庫)` : '🏠純繁(在役)');
      } else if (src.isSuperHorse) {
        sourceKind = 'SH';
        sourceBadge = `⚡SH(${pw.age !== null ? `${pw.age}歲` : '?'})`;
      } else {
        const rr = Number(effM && (effM.retireRaceYear || effM.retireYear)) || 0;
        const rrOk = rr > 1800 && isRetireRaceYearValid(effM && effM.birthYear, rr);
        if (rrOk && rr === gy) {
          sourceKind = 'RACE_RETIRING';
          sourceBadge = `⏳年底轉繁(${pw.age !== null ? `${pw.age}歲` : '?'})`;
        } else if (rrOk && rr < gy) {
          sourceKind = 'RACE_RETIRED';
          sourceBadge = `🔄競退轉繁(${pw.age !== null ? `${pw.age}歲` : '?'})`;
        } else {
          sourceKind = src.region === 'JP' ? 'RACE_JP' : 'RACE_OS';
          sourceBadge = `${src.region === 'JP' ? '🏇日競' : '🌍海競'}(${pw.age !== null ? `${pw.age}歲` : '?'}${pw.canEdit ? 'Edit' : ''})`;
        }
      }
    } else {
      sourceKind = r.mare.ranchStatus === '待買清單' ? 'WISH' : 'OWN';
      sourceBadge = r.mare.ranchStatus === '在籍中' ? '🏠在籍' : (r.mare.ranchStatus === '待買清單' ? '🛒待買' : `🌱${r.mare.ranchStatus}`);
    }

    let intakeBadge = '', intakeClass = 'b-muted', intakeTitle = '';
    const rrNum = Number(effM && (effM.retireRaceYear || effM.retireYear)) || 0;
    const rrValid = rrNum > 1800 && isRetireRaceYearValid(effM && effM.birthYear, rrNum);
    const byNum = Number(effM && effM.birthYear) || 0;
    if (opts.isMasterPool || !r.mare.ranchStatus) {
      if (src.isBroodmareOnly) {
        const bYr = Number(pw.buyYear) || 0;
        if (bYr > 1800 && bYr <= gy) {
          intakeBadge = bYr === gy ? `📥${bYr}入庫(今)` : `📥${bYr}入庫`;
          intakeClass = 'b-ok';
          intakeTitle = `純繁殖母馬：${bYr} 年起可入庫`;
        } else if (bYr > gy) {
          intakeBadge = `📥${bYr}入庫`;
          intakeClass = 'b-warn';
          intakeTitle = `純繁殖母馬：預計 ${bYr} 年入庫（尚餘 ${bYr - gy} 年）`;
        } else {
          intakeBadge = '📥入庫年未詳';
          intakeTitle = '主庫缺少有效競退/入庫年';
        }
      } else if (rrValid) {
        const bYr = rrNum + 1;
        if (bYr <= gy) {
          intakeBadge = `📥${bYr}退可入`;
          intakeClass = 'b-ok';
          intakeTitle = `競退年 ${rrNum} → ${bYr} 年起可轉繁入庫`;
        } else {
          intakeBadge = `📥${bYr}入庫`;
          intakeClass = 'b-purple';
          intakeTitle = `預計 ${rrNum} 競退 → ${bYr} 年入庫`;
        }
      } else if (byNum > 1800) {
        const estBuy = byNum + 4;
        if (estBuy <= gy) {
          intakeBadge = `📥~${estBuy}可入`;
          intakeClass = 'b-ok';
          intakeTitle = `無競退年，依生年 ${byNum} 估約 ${estBuy} 年可入庫`;
        } else {
          intakeBadge = `📥~${estBuy}入`;
          intakeClass = 'b-muted';
          intakeTitle = `無競退年，依生年 ${byNum} 估約 ${estBuy} 年入庫`;
        }
      } else {
        intakeBadge = '📥入庫年未詳';
        intakeTitle = '主庫缺少生年與競退年';
      }
    }

    const rowTags = [...(r.tags || [])];
    if (sourceKind === 'RACE_RETIRING') rowTags.unshift('⏳年底轉繁');
    if (specialInfo && specialInfo.specialLabel) rowTags.unshift(specialInfo.specialLabel);
    if (meritInfo && meritInfo.total > 0) rowTags.unshift(meritInfo.badgeText);

    return Object.assign({}, r, {
      tags: rowTags, maxExp: effMax, avgExp, validCnt, cnt26, cnt28, cnt29, bestSireIdx, buyScore,
      bloodInfo: bInfo, bloodBonus, meritInfo, specialInfo, worldRare: Boolean(rare.isRare), ped3RareCount: Number(rare.ped3RareCount || 0),
      pw, sourceKind, sourceBadge, intakeBadge, intakeClass, intakeTitle, inRanchStatus: ranchLookup.getStatus(r.mare),
      region: r.mare.region || src.region || 'JP'
    });
  });

  const sireStats = colAcc.map((a, idx) => ({
    idx, shortName: matrix.sireMeta[idx] ? matrix.sireMeta[idx].shortName : '?',
    maxExp: a.n > 0 ? a.max : 0, avgExp: a.n > 0 ? Number((a.sum / a.n).toFixed(1)) : 0,
    cnt26: a.cnt26, cnt28: a.cnt28, cnt29: a.cnt29, validCnt: a.validCnt,
    orphanWarn: rows.length > 0 && a.cnt26 === 0
  }));

  return Object.assign({}, matrix, { rows, sireStats, bloodInv });
}

export function sortMatrixRows(rows = [], sortBy = 'max', sortDir = 'desc') {
  const sign = sortDir === 'asc' ? 1 : -1;
  const list = (rows || []).slice();
  const sm = String(sortBy || '').match(/^sire:(\d+)$/);
  const sireIdx = sm ? Number(sm[1]) : -1;

  const valOf = (r) => {
    if (sireIdx >= 0) {
      const c = r.cells && r.cells[sireIdx];
      if (!c || c.res.forbidden) return -999;
      return c.res.hasBlockedST ? (Number(c.res.explosion || 0) - 100) : Number(c.res.explosion || 0);
    }
    if (sortBy === 'avg') return Number(r.avgExp || 0);
    if (sortBy === 'cnt26') return Number(r.cnt26 || 0) * 100 + Number(r.cnt29 || 0) * 10 + Number(r.avgExp || 0);
    if (sortBy === 'buy') return Number(r.buyScore || 0);
    if (sortBy === 'blood_rare') {
      const cnt = r.bloodInfo ? r.bloodInfo.count : 99;
      return (20 - Math.min(20, cnt)) * 100 + (r.worldRare ? 50 : 0) + Number(r.avgExp || 0);
    }
    if (sortBy === 'role_mark') { const er = getRoleFromNote(r.mare && r.mare.note) || (isAceHorse(r.mare) ? '王牌' : ''); return (ROLE_RANK[er] || 0) * 10 + (MARK_RANK[getHorseMark(r.mare)] || 0); }
    if (sortBy === 'kodashi') return Number(r.kodashi || 0);
    if (sortBy === 'fit3') return Number(r.fit3 || 0);
    if (sortBy === 'age') return r.retCd && r.retCd.age !== null ? Number(r.retCd.age) : 99;
    return Number(r.maxExp || 0);
  };

  list.sort((a, b) => {
    const va = valOf(a), vb = valOf(b);
    if (va !== vb) return (va - vb) * sign;
    return (b.avgExp - a.avgExp) || (b.maxExp - a.maxExp) || (b.kodashi - a.kodashi)
      || compareGojuon((a.mare && a.mare.nameJp) || '', (b.mare && b.mare.nameJp) || '');
  });
  return list;
}

export function buildProcurementReviewPacket(matrix, opts = {}, ctx = APP) {
  const prof = (matrix && matrix.profile) || loadStrategyProfile(ctx);
  const gy = (matrix && matrix.gameYear) || Number(ctx.gameYear) || 1972;
  const macro = opts.macro || buildFounderMacroSnapshot(ctx, { strategyProfile: prof, graph: opts.graph });
  const scope = opts.scope || 'TOP30';
  const checkedSet = opts.checkedKeys instanceof Set ? opts.checkedKeys : new Set();
  const mt = MEETING_PROMPTS.BUY_MARES || {
    id: 'BUY_MARES',
    prompt: '年度最佳母馬決選（繁殖庫＋競技庫）— 請從候選矩陣挑出最值得投資的母馬，結尾附 wishAdd JSON 以便一鍵回匯待買清單'
  };

  let targetRows = (matrix && matrix.rows) || [];
  if (scope === 'CHECKED' && checkedSet.size > 0) targetRows = targetRows.filter((r) => checkedSet.has(r.rowKey));
  else targetRows = targetRows.slice(0, scope === 'TOP20' ? 20 : 30);

  const sireCols = (matrix.sireMeta || []).map((s) => s.shortName);
  const bScopeTag = matrix.bloodInv && matrix.bloodInv.includeWish ? 'incl_待買,exclude_清倉' : 'owned_only,exclude_清倉&待買';
  const hdr = [
    `--- # [${mt.prompt}]`,
    `saveYear: ${gy} | pool: ${opts.poolLabel || '當年可買(繁殖庫+競技庫)'} | sort: ${opts.sortLabel || '最高爆發'} | scope: ${scope}(${targetRows.length}匹) | scoreRule: ${formatFacilityModeZh(matrix.calcOpts.facilityMode)}, stripMirage`,
    ...macro.lines.slice(0, 4),
    `ranchParentBloodlines(${bScopeTag}): ${matrix.bloodInv ? matrix.bloodInv.summaryText : '無'}`,
    `jsonFormatHint: {"year":${gy},"wishAdd":[{"horse":"馬名","birthYear":${gy},"mark":"★","note":"百搭/稀缺血統/特例理由"}]}`,
    '---'
  ];

  const mdHdr = `|馬名|來源/時窗|區|仔|系(牧場同親系)|計|因子|${sireCols.join('|')}|最高|平均|≥26|標記/特例/史實駒|`;
  const mdSep = `|${Array(sireCols.length + 11).fill('---').join('|')}|`;
  const mdRows = targetRows.map((r) => {
    const fn = formatHorseName(r.mare, { owned: !opts.isMasterPool, langMode: 'bilingual' }, ctx);
    const mareLabel = fn.secondary ? `${fn.primary}(${fn.secondary})` : fn.primary;
    const cells = r.cells.map((c) => c.res.forbidden ? '-' : `${c.res.explosion}${c.isSp2 ? '★' : ''}${c.res.hasBlockedST || c.res.hasFutureSTShift ? '🔴' : ''}`);
    const extraTags = [...(r.tags || [])];
    if (r.inRanchStatus) extraTags.unshift(r.inRanchStatus === '待買清單' ? '已待買' : '已在籍');
    const bTxt = r.bloodInfo ? `${r.sysLabel}(${r.bloodInfo.count === 0 ? '空缺0' : `${r.bloodInfo.count}匹`})` : r.sysLabel;
    return `|${mareLabel}|${r.sourceBadge || '-'}|${r.region || 'JP'}|${r.kodashi}|${bTxt}|${r.fit3}|${r.facShort || '-'}|${cells.join('|')}|${r.maxExp}|${r.avgExp}|${r.cnt26}|${extraTags.join(',') || '-'}|`;
  });

  const statLine = (matrix.sireStats || []).length
    ? '軍團統計(最高/平均/≥28): ' + matrix.sireStats.map((st) => `${st.shortName}:${st.maxExp}/${st.avgExp}/${st.cnt28}匹${st.orphanWarn ? '⚠️缺母' : ''}`).join(' | ')
    : '';
  const text = [...hdr, ...(mdRows.length ? [mdHdr, mdSep, ...mdRows] : ['(無候選母馬)']), ...(statLine ? ['', statLine] : [])].join('\n');
  return { text, rowCount: targetRows.length, estTokens: Math.ceil(text.length * 0.55), scope, meetingType: 'BUY_MARES', mode: 'PROCUREMENT' };
}

export function buildMasterWishPayload(horse, opts = {}, ctx = APP) {
  const gy = Number(ctx.gameYear) || 1972;
  const isDirectBuy = Boolean(opts.isDirectBuy);
  const pw = classifyPurchaseWindow(horse, gy, ctx.editWindow || 'BEFORE_APR');
  const src = pw.src || {};
  const applyMax = isDirectBuy && Boolean(ctx.editFlowMode) && !src.isBroodmareOnly && pw.canEdit;
  const estDist = (!Number(horse.minDist) || !Number(horse.maxDist)) ? estimateDistRangeFromStamina(horse.stamina) : null;
  const baseNote = String(opts.note || (isDirectBuy ? 'V6.0.1矩陣直接買入' : 'V6.0.1矩陣加入待買')).trim();
  const mark = opts.mark !== undefined ? opts.mark : getHorseMark(horse, opts.localMarks || null);
  return Object.assign({
    nameJp: horse.nameJp, birthYear: Number(horse.birthYear) || gy, sex: horse.sex || '牝',
    sireRaw: horse.sireRaw || '', damRaw: horse.damRaw || '', subOutput: Number(horse.subOutput) || 0,
    shun: Number(horse.shun) || 0, ji: Number(horse.ji) || 0, sho: Number(horse.sho) || 0,
    factorsRaw: Array.isArray(horse.factors) ? horse.factors.join(' ') : String(horse.factorsRaw || ''),
    ranchStatus: isDirectBuy ? resolveBoughtRanchStatus(horse, gy, src) : '待買清單',
    editLocation: !ctx.editFlowMode ? '史實無改' : (src.isBroodmareOnly ? '繁殖牝馬Edit' : '競走馬Edit'),
    region: opts.region || src.region || inferRegionFromCountry(horse.birthCountry || horse.country),
    turf: horse.turf || '', dirt: horse.dirt || '',
    minDist: Number(horse.minDist) || (estDist ? estDist.minDist : 0),
    maxDist: Number(horse.maxDist) || (estDist ? estDist.maxDist : 0),
    growth: horse.growth || '', temper: normalizeTemper(horse.temper || ''),
    runningStyle: normalizeRunningStyle(horse.runningStyle || ''),
    uniqueTrait: horse.uniqueTrait || '',
    coat: normalizeCoatName(horse.coat, horse),
    femaleFamily: horse.femaleFamily || '',
    note: setMarkTagInNote(baseNote, mark)
  }, buildMasterHexPayload(horse, applyMax));
}
