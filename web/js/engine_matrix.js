// WP10 2026 V5.9 — Pure Zero-DOM M×N Matrix Pro Engine
// 免記馬名一鍵批次選種馬(15匹)｜6軌母馬池｜MAX/AVG/≥26/採購分排序｜底部軍團體檢｜採購複判包｜wishAdd負荷
import { APP } from './api.js';
import { cleanPlaceholder, mergeHorseWithMaster, estimateDistRangeFromStamina, normalizeTemper, normalizeRunningStyle } from './engine_params.js';
import { normKey, compareGojuon, isAceHorse, classifyMasterSource } from './engine_dict.js';
import { isHorseBanned, normalizeCoatName, inferRegionFromCountry, buildMasterHexPayload } from './engine_graph.js';
import {
  classifyPurchaseWindow, calcBroodmareRetireCountdown, calcFit3Total, getHorseMark,
  setMarkTagInNote, calcHorseRareMetrics, MARK_RANK
} from './engine_filter_sort.js';
import { loadStrategyProfile, getRoleFromNote, ROLE_RANK, PROTECTED_ROLES, evaluateFictionalHorse } from './engine_strategy.js';
import { buildFounderMacroSnapshot, MEETING_PROMPTS } from './engine_ai_pack.js';

export const MAX_MATRIX_SIRES = 15;
export const MATRIX_POOLS = [
  ['core_ranch', '👑 核心主力(★/◎/保護角色/仔≥7)'], ['all_ranch', '🏠 全體在籍繁殖母馬'],
  ['all_plus_young', '🌱 在籍＋現役＋幼駒母馬'], ['ranch_wish', '🛒 牧場待買清單(母馬)'],
  ['year_buy_both', '🎯 當年可買/Edit史實母馬(繁殖+競技)'], ['master_ps5', '🌍 全量史實母馬庫(自訂年份+PS5篩選)']
];
export const MATRIX_SORTS = [
  ['max', '🏆 最優選(MAX)'], ['avg', '📊 平均(AVG)'], ['cnt26', '🎯 高分達標(≥26)'],
  ['buy', '💎 綜合採購分'], ['role_mark', '🏷️ 角色→★細排'], ['kodashi', '💎 仔出'], ['fit3', '⚡ 瞬消持'], ['age', '🎂 年齡']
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
  ['BOTH', '🔥今年純繁＋當年競技(-1/0歲)'], ['ALL_WITH_ACTIVE_BROOD', '🏠含在役純繁(剩≥4季)＋競技'],
  ['BROOD_NEW', '🔒僅今年純繁'], ['BROOD_ACTIVE', '🏠今年+在役純繁'], ['RACE_EDIT', '🏇僅當年競技']
];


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
        const cd = src.isBroodmareOnly ? calcBroodmareRetireCountdown(h, gy, h) : null;
        const isBroodNew = src.isBroodmareOnly && (pw.buyNow || (pw.canEdit && pw.editDeadlineNow));
        const isBroodActive = src.isBroodmareOnly && pw.buyYear > 1800 && pw.buyYear <= gy && cd && cd.yearsLeft !== null && cd.yearsLeft >= 4;
        const isRaceNow = !src.isBroodmareOnly && (pw.buyNow || (pw.canEdit && pw.editDeadlineNow));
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
    const rare = g ? calcHorseRareMetrics(r.effMare || r.mare, g, 'AUTO') : { isRare: false };
    const buyScore = Number((
      effMax * 1.05 + avgExp * 0.85 + cnt26 * 1.1 + Number(r.kodashi || 0) * 1.5 + Number(r.fit3 || 0) * 0.35
      + (anySp2 ? 2.5 : 0) + (String(r.sysLabel || '').includes('SP') ? 1.5 : 0)
      + (cleanPlaceholder(r.effMare && r.effMare.femaleFamily) ? 1.2 : 0)
      + (rare.isRare ? 1.5 : 0) + (r.futFoals && r.futFoals.length ? 1.0 : 0)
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

  return Object.assign({}, matrix, { rows, sireStats });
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
    `jsonFormatHint: {"year":${gy},"wishAdd":[{"horse":"馬名","birthYear":${gy},"mark":"★","note":"百搭/專武理由"}]}`,
    '---'
  ];

  const mdHdr = `|馬名|來源/時窗|區|仔|系|計|因子|${sireCols.join('|')}|MAX|AVG|≥26|標記/史實駒|`;
  const mdSep = `|${Array(sireCols.length + 11).fill('---').join('|')}|`;
  const mdRows = targetRows.map((r) => {
    const cells = r.cells.map((c) => c.res.forbidden ? '-' : `${c.res.explosion}${c.isSp2 ? '★' : ''}${c.res.hasBlockedST || c.res.hasFutureSTShift ? '🔴' : ''}`);
    const extraTags = [...(r.tags || [])];
    if (r.inRanchStatus) extraTags.unshift(r.inRanchStatus === '待買清單' ? '已待買' : '已在籍');
    return `|${r.mare.nameJp}|${r.sourceBadge || '-'}|${r.region || 'JP'}|${r.kodashi}|${r.sysLabel}|${r.fit3}|${r.facShort || '-'}|${cells.join('|')}|${r.maxExp}|${r.avgExp}|${r.cnt26}|${extraTags.join(',') || '-'}|`;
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
