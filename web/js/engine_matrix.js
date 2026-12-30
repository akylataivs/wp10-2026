// WP10 2026 V5.9 — Pure Zero-DOM M×N Matrix Pro Engine
// 免記馬名一鍵批次選種馬(15匹)｜6軌母馬池｜MAX/AVG/≥26/採購分排序｜底部軍團體檢｜採購複判包｜wishAdd負荷
import { APP } from './api.js';
import { cleanPlaceholder, mergeHorseWithMaster, estimateDistRangeFromStamina, normalizeTemper, normalizeRunningStyle } from './engine_params.js';
import { escHtml, normKey, compareGojuon, isAceHorse, classifyMasterSource } from './engine_dict.js';
import { isHorseBanned, normalizeCoatName, inferRegionFromCountry, buildMasterHexPayload } from './engine_graph.js';
import {
  classifyPurchaseWindow, calcBroodmareRetireCountdown, calcFit3Total, getHorseMark,
  setMarkTagInNote, calcHorseRareMetrics, findFutureHistoricalOffspring, MARK_RANK
} from './engine_filter_sort.js';
import { loadStrategyProfile, getRoleFromNote, ROLE_RANK, PROTECTED_ROLES, evaluateFictionalHorse } from './engine_strategy.js';
import { buildFounderMacroSnapshot, MEETING_PROMPTS } from './engine_ai_pack.js';

export const MAX_MATRIX_SIRES = 15;
export const MATRIX_POOLS = [
  ['core_ranch', '👑 自家核心主力(★/◎/保護角色/仔≥7)'], ['all_ranch', '🏠 全體在籍繁殖母馬'],
  ['all_plus_young', '🌱 在籍＋現役＋幼駒母馬'], ['ranch_wish', '🛒 牧場待買清單(母馬)'],
  ['year_buy_both', '✏️ 當年/未來可改・可買史實母馬(繁殖+競技)'], ['master_ps5', '🌍 全量史實母馬庫(自訂年份+PS5篩選)']
];
export const MATRIX_SORTS = [
  ['max', '🏆 最高爆發(單公專武)'], ['avg', '📊 平均爆發(百搭神母)'], ['cnt26', '🎯 高分達標數(≥26)'],
  ['buy', '💎 綜合採購分(含血統稀缺)'], ['blood_rare', '🧬 血統稀缺優先(空缺→偏多)'], ['role_mark', '🏷️ 角色→★細排'],
  ['kodashi', '💎 仔出'], ['fit3', '⚡ 瞬消持'], ['age', '🎂 年齡']
];
export const MATRIX_PRESETS = [
  ['ACE', '👑全主力'], ['OWNED', '🏠全在籍'], ['YOUNG', '🏇現役幼駒'], ['OUTCROSS', '🌟08副系'],
  ['BRANCH_3P1', '🌿3+1錨點'], ['TIER_KEEP', '🟢必留'], ['TIER_HOLD', '🟡保底'],
  ['MARK_STAR', '★'], ['MARK_DBL', '◎'], ['MARK_TOP2', '★+◎'], ['MARK_CIR', '◯'], ['MARK_TRI', '▲'],
  ['ROLE_ACE', '👑王牌'], ['ROLE_BACKUP', '🛡️備援'], ['ROLE_SUBLINE', '🌟副系'], ['ROLE_SOLE', '🧬獨苗'],
  ['ROLE_LINE', '⚙️建系'], ['ROLE_WASH', '🧪洗血'], ['ROLE_TREASURE', '🎀珍藏'],
  ['REG_JP', 'JP'], ['REG_US', 'US'], ['REG_EU', 'EU'], ['CLEAR', '🧹全清']
];
export const MATRIX_YSUBS = [
  ['EDIT_ONLY', '✏️嚴格僅可Edit(本輪改79/S+)'], ['EDIT_FUTURE3', '🔭未來1~3年可Edit神胚'],
  ['BOTH', '🔥今年純繁＋當年競技(可買/改)'], ['ALL_WITH_ACTIVE_BROOD', '🏠含在役純繁(剩≥4季)＋競技'],
  ['BROOD_ACTIVE', '🔒僅純繁殖母馬(即買即配)']
];
export const FAC_MODE_ZH = { CURRENT: '現況實際', NORM_3: '普通滿級+3', NORM_6: '10傑全滿+6' };
export const formatFacilityModeZh = (m) => FAC_MODE_ZH[m] || String(m || '普通滿級+3');

/**
 * 牧場母馬親系統血統盤點（以親系統為主，貼合 8 脈血脈活性化）
 * 統計範圍：在籍中 / 現役中 / 幼駒 / 待買清單 / 🌟未來副系種馬 之全部母馬
 */
export function buildRanchBloodlineInventory(g, ctx = APP) {
  const counts = new Map();
  let totalMares = 0;
  const activeStatuses = new Set(['在籍中', '現役中', '幼駒', '待買清單', '🌟未來副系種馬']);
  const resolveParent = (h) => {
    if (!h || !g) return { parentName: '不明', parentKey: '' };
    const sys = g.getSysOfHorse(h);
    if (!sys) return { parentName: '不明', parentKey: '' };
    const pName = (typeof g.getParentSysName === 'function' ? g.getParentSysName(sys) : '') || sys.parentJp || sys.jp || '不明';
    const clean = String(pName).replace(/系$/, '').trim() || '不明';
    return { parentName: clean, parentKey: normKey(clean) };
  };
  (ctx.ranch || []).forEach((m) => {
    if (!m || m.sex !== '牝' || !activeStatuses.has(m.ranchStatus)) return;
    totalMares++;
    const { parentName, parentKey } = resolveParent(m);
    if (!parentKey) return;
    let rec = counts.get(parentKey);
    if (!rec) { rec = { name: parentName, key: parentKey, count: 0, ownedCount: 0, wishCount: 0 }; counts.set(parentKey, rec); }
    rec.count++;
    if (m.ranchStatus === '待買清單' || m.ranchStatus === '🌟未來副系種馬') rec.wishCount++;
    else rec.ownedCount++;
  });
  const sorted = [...counts.values()].sort((a, b) => (b.count - a.count) || compareGojuon(a.name, b.name));
  const crowded = sorted.filter((x) => x.count >= 4);
  const scarce = sorted.filter((x) => x.count === 1);
  const summaryText = sorted.length
    ? sorted.slice(0, 10).map((x) => `${x.name.slice(0, 5)}${x.count}匹${x.count >= 4 ? '(多)' : (x.count === 1 ? '(稀)' : '')}`).join('｜')
    : '尚無母馬血統資料';
  return {
    counts, totalMares, sorted, crowded, scarce, summaryText,
    getForHorse(h) {
      const { parentName, parentKey } = resolveParent(h);
      const rec = parentKey ? counts.get(parentKey) : null;
      const count = rec ? rec.count : 0;
      const level = count === 0 ? 'EMPTY' : (count === 1 ? 'SCARCE' : (count <= 3 ? 'OK' : 'CROWDED'));
      const badgeText = formatBloodStockText(count, 0);
      return { parentName, parentKey, count, level, badgeText };
    }
  };
}

export function formatBloodStockText(baseCount, addedCount = 0) {
  const b = Number(baseCount || 0), a = Number(addedCount || 0), tot = b + a;
  const numStr = a > 0 ? `${b}+${a}匹` : `${b}匹`;
  if (tot === 0) return `🟢空缺(${numStr})`;
  if (tot === 1) return `🔵稀缺(${numStr})`;
  if (tot <= 3) return `🟡適中(${numStr})`;
  return `🔴偏多(${numStr})`;
}

export function renderBloodlineStripHtml(bloodInv) {
  if (!bloodInv || !bloodInv.totalMares) return '';
  const chips = bloodInv.sorted.slice(0, 9).map((x) => {
    const cls = x.count >= 4 ? 'b-danger' : (x.count === 1 ? 'b-sp' : 'b-muted');
    return `<span class="badge ${cls}" style="font-size:10px;padding:1px 5px" title="親系統 ${escHtml(x.name)}：在籍/現役/幼駒 ${x.ownedCount}匹 ＋ 待買 ${x.wishCount}匹">${escHtml(x.name.slice(0, 5))} ${x.count}匹${x.count >= 4 ? '多' : ''}</span>`;
  }).join('');
  return `<div class="prog-box" style="margin:5px 0 0;padding:5px 8px;font-size:11px;display:flex;align-items:center;gap:5px;flex-wrap:wrap"><strong>🧬 牧場親系統血統盤點(${bloodInv.totalMares}母)：</strong>${chips}<span class="muted" style="font-size:10px">｜🟢空缺0匹+4分・🔵稀缺1匹+2分・🔴偏多≥4匹扣分</span></div>`;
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
  const role = getRoleFromNote(s.note);
  sc += (ROLE_RANK[role] || 0) * 12;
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
      case 'MARK_STAR': return mk === '★';
      case 'MARK_DBL': return mk === '◎';
      case 'MARK_TOP2': return mk === '★' || mk === '◎';
      case 'MARK_CIR': return mk === '◯';
      case 'MARK_TRI': return mk === '▲';
      case 'ROLE_ACE': return role === '王牌';
      case 'ROLE_BACKUP': return role === '備援';
      case 'ROLE_SUBLINE': return role === '副系';
      case 'ROLE_SOLE': return role === '獨苗';
      case 'ROLE_LINE': return role === '建系';
      case 'ROLE_WASH': return role === '洗血';
      case 'ROLE_TREASURE': return role === '珍藏';
      case 'TIER_KEEP': return evaluateFictionalHorse(s, { strategyProfile: prof }, ctx).tier === 'KEEP';
      case 'TIER_HOLD': return evaluateFictionalHorse(s, { strategyProfile: prof }, ctx).tier === 'HOLD';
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
  const graph = opts.graph || null, banned = opts.banned || null;
  const ranchLookup = opts.ranchLookup || buildRanchStatusMap(ctx);
  const localMarks = opts.localMarks || null;
  const ranch = ctx.ranch || [], master = ctx.master || [];
  const isMasterPool = pool === 'year_buy_both' || pool === 'master_ps5';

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
      list = list.filter((h) => opts.ranchRole === 'UNSET' ? !getRoleFromNote(h.note) : getRoleFromNote(h.note) === opts.ranchRole);
    }
    if (opts.fictTier && opts.fictTier !== 'ALL') {
      const prof = opts.strategyProfile || loadStrategyProfile(ctx);
      list = list.filter((h) => evaluateFictionalHorse(mergeHorseWithMaster(h, graph ? graph.lookupMasterExact(h) : null), { strategyProfile: prof }, ctx).tier === opts.fictTier);
    }
    if (opts.regionFilter && opts.regionFilter !== 'ALL') list = list.filter((h) => (h.region || 'JP') === opts.regionFilter);
  } else {
    const subMode = opts.yearBuySub || 'BOTH';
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
      if (pool === 'year_buy_both') {
        const pw = classifyPurchaseWindow(h, gy, ew);
        const by = Number(h.birthYear || 0);
        const cd = src.isBroodmareOnly ? calcBroodmareRetireCountdown(h, gy, h) : null;
        const isBroodNew = src.isBroodmareOnly && (pw.buyNow || (pw.canEdit && pw.editDeadlineNow));
        const isBroodActive = src.isBroodmareOnly && pw.buyYear > 1800 && pw.buyYear <= gy && cd && cd.yearsLeft !== null && cd.yearsLeft >= 4;
        const isRaceNow = !src.isBroodmareOnly && (pw.buyNow || (pw.canEdit && pw.editDeadlineNow));
        if (subMode === 'EDIT_ONLY') return pw.canEdit && pw.editDeadlineNow;
        if (subMode === 'EDIT_FUTURE3') return pw.canEdit && by > 1800 && by <= gy + 3;
        if (subMode === 'BROOD_NEW') return isBroodNew;
        if (subMode === 'BROOD_ACTIVE') return isBroodNew || isBroodActive;
        if (subMode === 'RACE_EDIT') return isRaceNow;
        if (subMode === 'ALL_WITH_ACTIVE_BROOD') return isBroodNew || isBroodActive || isRaceNow;
        return isBroodNew || isRaceNow;
      }
      const by = Number(h.birthYear || 0);
      if (exactY > 0) return by === exactY;
      if (!hasAgeChips && by > 1800 && (by < yMin || by > yMax)) return false;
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
      if (bi.count <= 1) return true;
      return calcHorseRareMetrics(h, graph, 'AUTO').isRare;
    });
  }
  if (opts.onlyFutureFoal && opts.offspringIdx) {
    list = list.filter((h) => findFutureHistoricalOffspring(h, opts.offspringIdx, gy).length > 0);
  }

  const totalBeforeCap = list.length;
  const preCap = Number(opts.preCap) || (isMasterPool ? 240 : 999);
  if (isMasterPool && list.length > preCap) {
    list = list.slice().sort((a, b) => (Number(b.subOutput || 0) - Number(a.subOutput || 0)) || (calcFit3Total(b) - calcFit3Total(a)) || compareGojuon(a.nameJp || '', b.nameJp || '')).slice(0, preCap);
  }
  return { mares: list, isMasterPool, totalBeforeCap, preCapped: totalBeforeCap > list.length };
}

export function enrichMatrixStats(matrix, opts = {}, ctx = APP) {
  if (!matrix) return matrix;
  const gy = Number(matrix.gameYear || ctx.gameYear) || 1972;
  const ew = opts.editWindow || ctx.editWindow || 'BEFORE_APR';
  const g = opts.graph || null;
  const ranchLookup = opts.ranchLookup || buildRanchStatusMap(ctx);
  const bloodInv = opts.bloodInv || buildRanchBloodlineInventory(g, ctx);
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
    const pw = classifyPurchaseWindow(r.effMare || r.mare, gy, ew);
    const rare = g ? calcHorseRareMetrics(r.effMare || r.mare, g, 'AUTO') : { isRare: false, ped3RareCount: 0 };
    const bInfo = bloodInv.getForHorse(r.effMare || r.mare);
    const bloodBonus = bInfo.count === 0 ? 4.0 : (bInfo.count === 1 ? 2.0 : (bInfo.count >= 6 ? -4.0 : (bInfo.count >= 4 ? -2.0 : 0)));
    const worldRareBonus = (rare.isRare ? 3.0 : 0) + Math.min(3, Number(rare.ped3RareCount || 0)) * 0.6;
    const buyScore = Number((
      effMax * 1.05 + avgExp * 0.85 + cnt26 * 1.1 + Number(r.kodashi || 0) * 1.5 + Number(r.fit3 || 0) * 0.35
      + (anySp2 ? 2.5 : 0) + (String(r.sysLabel || '').includes('SP') ? 1.5 : 0)
      + (cleanPlaceholder(r.effMare && r.effMare.femaleFamily) ? 1.2 : 0)
      + bloodBonus + worldRareBonus + (r.futFoals && r.futFoals.length ? 1.2 : 0)
    ).toFixed(1));

    const src = pw.src || {};
    let sourceKind = 'OWN', sourceBadge = '';
    if (!r.mare.ranchStatus || opts.isMasterPool) {
      if (src.isBroodmareOnly) {
        sourceKind = 'BROOD';
        const leftTxt = r.retCd && r.retCd.yearsLeft !== null ? `剩${r.retCd.yearsLeft}季` : `${pw.buyYear || '?'}入`;
        sourceBadge = `🏠純繁(${leftTxt})`;
      } else if (src.isSuperHorse) {
        sourceKind = 'SH';
        sourceBadge = `⚡SH(${pw.age !== null ? `${pw.age}歲` : '?'})`;
      } else {
        sourceKind = src.region === 'JP' ? 'RACE_JP' : 'RACE_OS';
        sourceBadge = `${src.region === 'JP' ? '🏇日競' : '🌍海競'}(${pw.age !== null ? `${pw.age}歲` : '?'}${pw.canEdit ? 'Edit' : ''})`;
      }
    } else {
      sourceKind = r.mare.ranchStatus === '待買清單' ? 'WISH' : 'OWN';
      sourceBadge = r.mare.ranchStatus === '在籍中' ? '🏠在籍' : (r.mare.ranchStatus === '待買清單' ? '🛒待買' : `🌱${r.mare.ranchStatus}`);
    }

    return Object.assign({}, r, {
      maxExp: effMax, avgExp, validCnt, cnt26, cnt28, cnt29, bestSireIdx, buyScore,
      bloodInfo: bInfo, bloodBonus, worldRare: Boolean(rare.isRare), ped3RareCount: Number(rare.ped3RareCount || 0),
      pw, sourceKind, sourceBadge, inRanchStatus: ranchLookup.getStatus(r.mare),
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
    if (sortBy === 'role_mark') return (ROLE_RANK[getRoleFromNote(r.mare && r.mare.note)] || 0) * 10 + (MARK_RANK[getHorseMark(r.mare)] || 0);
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
  const hdr = [
    `--- # [${mt.prompt}]`,
    `saveYear: ${gy} | pool: ${opts.poolLabel || '當年可買(繁殖庫+競技庫)'} | sort: ${opts.sortLabel || 'MAX最優'} | scope: ${scope}(${targetRows.length}匹) | scoreRule: ${matrix.calcOpts.facilityMode}, stripMirage`,
    ...macro.lines.slice(0, 4),
    `ranchParentBloodlines: ${matrix.bloodInv ? matrix.bloodInv.summaryText : '無'}`,
    `jsonFormatHint: {"year":${gy},"wishAdd":[{"horse":"馬名","birthYear":${gy},"mark":"★","note":"百搭/稀缺血統理由"}]}`,
    '---'
  ];

  const mdHdr = `|馬名|來源/時窗|區|仔|系(牧場同親系)|計|因子|${sireCols.join('|')}|最高|平均|≥26|標記/史實駒|`;
  const mdSep = `|${Array(sireCols.length + 11).fill('---').join('|')}|`;
  const mdRows = targetRows.map((r) => {
    const cells = r.cells.map((c) => c.res.forbidden ? '-' : `${c.res.explosion}${c.isSp2 ? '★' : ''}${c.res.hasBlockedST || c.res.hasFutureSTShift ? '🔴' : ''}`);
    const extraTags = [...(r.tags || [])];
    if (r.inRanchStatus) extraTags.unshift(r.inRanchStatus === '待買清單' ? '已待買' : '已在籍');
    const bTxt = r.bloodInfo ? `${r.sysLabel}(${r.bloodInfo.count === 0 ? '空缺0' : `${r.bloodInfo.count}匹`})` : r.sysLabel;
    return `|${r.mare.nameJp}|${r.sourceBadge || '-'}|${r.region || 'JP'}|${r.kodashi}|${bTxt}|${r.fit3}|${r.facShort || '-'}|${cells.join('|')}|${r.maxExp}|${r.avgExp}|${r.cnt26}|${extraTags.join(',') || '-'}|`;
  });

  const statLine = (matrix.sireStats || []).length
    ? '軍團統計(最優/均爆/≥28): ' + matrix.sireStats.map((st) => `${st.shortName}:${st.maxExp}/${st.avgExp}/${st.cnt28}匹${st.orphanWarn ? '⚠️缺母' : ''}`).join(' | ')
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
  const baseNote = String(opts.note || (isDirectBuy ? 'V5.9矩陣直接買入' : 'V5.9矩陣加入待買')).trim();
  const mark = opts.mark !== undefined ? opts.mark : getHorseMark(horse, opts.localMarks || null);
  return Object.assign({
    nameJp: horse.nameJp, birthYear: Number(horse.birthYear) || gy, sex: horse.sex || '牝',
    sireRaw: horse.sireRaw || '', damRaw: horse.damRaw || '', subOutput: Number(horse.subOutput) || 0,
    shun: Number(horse.shun) || 0, ji: Number(horse.ji) || 0, sho: Number(horse.sho) || 0,
    factorsRaw: Array.isArray(horse.factors) ? horse.factors.join(' ') : String(horse.factorsRaw || ''),
    ranchStatus: isDirectBuy ? (src.isBroodmareOnly ? '在籍中' : '幼駒') : '待買清單',
    editLocation: !ctx.editFlowMode ? '史實無改' : (src.isBroodmareOnly ? '繁殖牝馬Edit' : '競走馬Edit'),
    region: opts.region || src.region || inferRegionFromCountry(horse.birthCountry || horse.country),
    turf: horse.turf || '', dirt: horse.dirt || '',
    minDist: Number(horse.minDist) || (estDist ? estDist.minDist : 0),
    maxDist: Number(horse.maxDist) || (estDist ? estDist.maxDist : 0),
    growth: horse.growth || '', temper: normalizeTemper(horse.temper || ''),
    runningStyle: normalizeRunningStyle(horse.runningStyle || ''),
    uniqueTrait: horse.uniqueTrait || '', coat: normalizeCoatName(horse.coat, horse),
    note: setMarkTagInNote(baseNote, mark)
  }, buildMasterHexPayload(horse, applyMax));
}

export function renderCellDetailBodyHtml(row, cell, opts = {}) {
  const res = cell.res, simPack = opts.simPack || null;
  const isMasterPool = Boolean(opts.isMasterPool), canLock = Boolean(opts.canLock), sameLock = Boolean(opts.sameLock);
  const bInfo = row.bloodInfo;
  return `<div class="card-hd"><div class="card-title">🔬 配種明細：${escHtml(cell.sire.nameJp)} × ${escHtml(row.mare.nameJp)}</div><button type="button" class="btn sm" id="mxDetClose">✕</button></div>
<div class="prog-box" style="font-size:12px">
<div class="ctl-row" style="justify-content:space-between;margin:0 0 5px">
<div><strong>爆發力：<span style="font-size:18px;color:${res.forbidden ? 'var(--red)' : (res.explosion >= 29 ? 'var(--green)' : 'var(--accent)')}">${res.forbidden ? '⛔種付不可' : res.explosion}</span></strong>｜綜 ${res.compositeScore}｜近親 ${res.inbredPct}%/危${res.inbredDanger}</div>
<div><span class="badge b-purple">${escHtml(row.sourceBadge)}</span> <span class="badge b-ok">仔:${row.kodashi}</span> <span class="badge b-sp">${escHtml(row.sysLabel)}</span>${bInfo ? ` <span class="badge ${bInfo.count === 0 ? 'b-ok' : (bInfo.count >= 4 ? 'b-danger' : 'b-muted')}">${escHtml(bInfo.parentName)}:${escHtml(bInfo.badgeText)}</span>` : ''}</div>
</div>
${simPack && simPack.deltaExplosion > 0 ? `<div class="sim-delta-line">🔮 模擬確立：現 <b>${simPack.baseExplosion}</b> ➜ 確立後 <b>${simPack.simExplosion}</b> (+${simPack.deltaExplosion}) ${escHtml(simPack.deltaItems.join(' '))}</div>` : ''}
<div style="margin-top:5px"><strong>配合理論明細：</strong>${(res.breakdown || []).map((b) => `<span class="badge b-muted" style="margin:2px">${escHtml(b)}</span>`).join('') || '基礎配對'}</div>
${res.strippedShippuHit ? `<div style="margin-top:4px;color:var(--gold)">⚡ 已自動扣除疾風/稲妻假水分：${escHtml(res.strippedShippuHit.label)}</div>` : ''}
${(res.warnings || []).map((w) => `<div style="color:var(--red);margin-top:3px">⚠️ ${escHtml(w)}</div>`).join('')}
${row.futFoals && row.futFoals.length ? `<div style="margin-top:4px;color:var(--gold)">🛡️ 未來史實駒：${row.futFoals.slice(0, 4).map((f) => `${f.birthYear} ${escHtml(f.nameJp)}`).join('、')}</div>` : ''}
</div>
<div class="ctl-row" style="margin-top:8px;justify-content:flex-end">
${canLock ? `<button type="button" class="btn sm ${sameLock ? 'warn' : 'success'}" id="mxDetLock">${sameLock ? '↩️ 取消今年配對' : '✅ 鎖定今年配這對'}</button>` : ''}
${isMasterPool ? '<button type="button" class="btn sm success" id="mxDetWish">＋待買</button><button type="button" class="btn sm gold" id="mxDetBuy">✅直買</button>' : ''}
<button type="button" class="btn sm" id="mxDetDone">關閉</button>
</div>`;
}

export function renderMatrixTableHtml(matrix, shownRows, opts = {}) {
  const S_BDG = 'font-size:9.5px;padding:1px 4px', S_CTR = 'text-align:center';
  const localMarks = opts.localMarks || null, sentMap = opts.sentMap || {};
  const checkedRows = opts.checkedRows instanceof Set ? opts.checkedRows : new Set();
  const isMasterPool = Boolean(opts.isMasterPool), sortBy = opts.sortBy || 'max', sortDir = opts.sortDir || 'desc';
  const arr = (k) => sortBy === k ? (sortDir === 'desc' ? '▼' : '▲') : '';
  const sireCnt = (matrix.sireMeta || []).length;
  return `<div class="card" style="padding:6px"><div class="tbl-wrap"><table>
<thead><tr>
<th style="width:24px;${S_CTR}">☑</th>
<th>母馬 (來源/血統庫存/齡/仔/系)</th>
<th class="mx-th-sort" data-sk="max" style="cursor:pointer;${S_CTR}" title="依最高爆發排序">最高${arr('max')}</th>
<th class="mx-th-sort" data-sk="avg" style="cursor:pointer;${S_CTR}" title="依平均爆發排序">平均${arr('avg')}</th>
${(matrix.sireMeta || []).map((sm, si) => {
  const bd = buildSireBadgeLabel(sm.sire, localMarks);
  return `<th class="mx-th-sort" data-sk="sire:${si}" style="${S_CTR};cursor:pointer;white-space:nowrap" title="點擊依 ${escHtml(sm.sire.nameJp)} 排序｜${escHtml(bd.prefix)}${escHtml(bd.yrTag)}｜${escHtml(sm.sire.note || '')}"><div style="font-size:9.5px;opacity:.75">${escHtml(bd.prefix)}${escHtml(bd.yrTag)}</div>${escHtml(sm.shortName)}${arr(`sire:${si}`)}</th>`;
}).join('')}
<th>自/外 TOP</th><th>標記/動作</th>
</tr></thead>
<tbody>${shownRows.map((r, ri) => {
  const srcCls = r.sourceKind === 'BROOD' ? 'b-warn' : (r.sourceKind === 'SH' ? 'b-ace' : (r.sourceKind.startsWith('RACE') ? 'b-purple' : 'b-muted'));
  const bi = r.bloodInfo;
  const bCls = !bi ? 'b-muted' : (bi.count === 0 ? 'b-ok' : (bi.count === 1 ? 'b-sp' : (bi.count >= 4 ? 'b-danger' : 'b-muted')));
  const cdTxt = r.retCd && r.retCd.age !== null ? `${r.retCd.age}歲${r.retCd.isOwnRanch ? `・剩${r.retCd.seasonsLeft ?? '-'}季` : (r.retCd.yearsLeft !== null ? `・剩${r.retCd.yearsLeft}年` : '')}` : '-';
  return `<tr>
<td style="${S_CTR}"><input type="checkbox" class="mx-row-chk w-auto" data-rk="${escHtml(r.rowKey)}" ${checkedRows.has(r.rowKey) ? 'checked' : ''}></td>
<td><strong>${escHtml(r.mare.nameJp)}</strong> <span class="badge ${srcCls}" style="${S_BDG}">${escHtml(r.sourceBadge)}</span>${bi ? ` <span class="badge ${bCls} mx-bld-bdg" data-psys="${escHtml(bi.parentKey)}" data-base="${bi.count}" style="${S_BDG}" title="牧場同親系統(${escHtml(bi.parentName)})現有母馬數；勾選列會即時+1">${escHtml(bi.badgeText)}</span>` : ''}${r.inRanchStatus && isMasterPool ? ` <span class="badge ${r.inRanchStatus === '待買清單' ? 'b-warn' : 'b-ok'}" style="${S_BDG}">${r.inRanchStatus === '待買清單' ? '已待買' : '已在籍'}</span>` : ''}${sentMap[r.rowKey] ? ` <span class="badge b-ok" style="${S_BDG}">✅AI</span>` : ''}<div class="muted" style="font-size:10px">${r.mare.birthYear || '?'}・${r.region}｜${cdTxt}｜仔${r.kodashi}｜${escHtml(r.sysLabel)}｜計${r.fit3}｜${escHtml(r.stateStr)}</div></td>
<td style="${S_CTR};font-weight:800;color:${r.maxExp >= 29 ? 'var(--green)' : (r.maxExp >= 26 ? 'var(--accent)' : 'var(--text)')}">${r.maxExp || '-'}<div class="muted" style="font-size:9.5px">≥26:${r.cnt26}</div></td>
<td style="${S_CTR};font-weight:700;color:${r.avgExp >= 27 ? 'var(--gold)' : 'var(--text)'}">${r.avgExp || '-'}</td>
${r.cells.map((c, ci) => {
  if (c.res.forbidden) return `<td class="mx-cell-det" data-ri="${ri}" data-ci="${ci}" style="${S_CTR};color:var(--muted);cursor:pointer">-</td>`;
  const ex = c.res.explosion, bad = c.res.hasBlockedST || c.res.hasFutureSTShift;
  const col = bad ? 'var(--red)' : (ex >= 29 ? 'var(--green)' : (ex >= 26 ? 'var(--accent)' : 'var(--text)'));
  return `<td class="mx-cell-det" data-ri="${ri}" data-ci="${ci}" style="${S_CTR};cursor:pointer;font-weight:${ex >= 26 ? '800' : '500'};color:${col}" title="${escHtml(c.res.breakdown.join(' / '))}">${ex}${c.isSp2 ? '★' : ''}${c.res.isQualityTriple ? '🔥' : ''}${bad ? '🔴' : ''}</td>`;
}).join('')}
<td style="font-size:10.5px;white-space:nowrap;font-weight:700;color:${r.outcrossSurpass ? 'var(--gold)' : 'var(--text)'}">${escHtml(r.topCode)}</td>
<td style="font-size:10.5px"><div>${escHtml(r.tags.join('、') || '-')}</div>${isMasterPool && !r.inRanchStatus ? `<button type="button" class="btn sm success mx-add-wish" data-ri="${ri}" style="margin-top:2px;padding:1px 5px;font-size:10px">＋待買</button>` : ''}</td>
</tr>`;
}).join('') || `<tr><td colspan="${sireCnt + 6}" class="muted">目前母馬池無符合條件對象。</td></tr>`}</tbody>
${shownRows.length && matrix.sireStats && matrix.sireStats.length ? `<tfoot><tr style="background:rgba(56,189,248,0.08);font-size:10.5px;font-weight:700">
<td colspan="2">📊 軍團體檢（最高/平均/≥28數）</td><td colspan="2" style="${S_CTR}" class="muted">${matrix.rows.length}母</td>
${matrix.sireStats.map((st) => `<td style="${S_CTR};color:${st.orphanWarn ? 'var(--red)' : (st.cnt28 >= 3 ? 'var(--green)' : 'var(--text)')}" title="${st.orphanWarn ? '孤兒種馬：本池無≥26適配母馬' : `高${st.maxExp}/均${st.avgExp}/≥26:${st.cnt26}/≥28:${st.cnt28}`}"><div>${st.maxExp}/${st.avgExp}</div><div style="font-size:9.5px">${st.orphanWarn ? '⚠️缺母' : `≥28:${st.cnt28}`}</div></td>`).join('')}
<td colspan="2" class="muted">⚠️紅字=缺適配母馬</td>
</tr></tfoot>` : ''}
</table></div></div>`;
}
