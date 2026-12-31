// WP10 2026 V5.7 — Pure Zero-DOM Sandbox Engine:
// 1. 🧪 Zero-Error F1 Washout Daughter Simulator (exact calcBreedingV51 reuse, <2ms)
// 2. 🎯 Single-Season May Breeding Conflict Solver (SPFA Min-Cost Max-Flow + manual 🔒 locks)
import { APP } from './api.js';
import { normKey, compareGojuon } from './engine_dict.js';
import { buildGraphIndex, predictEstablishTrait, parseCoatInfo } from './engine_graph.js';
import { calcBreedingV51 } from './engine_breeding.js';
import { calcBroodmareRetireCountdown, resolveCoreBranchSires } from './engine_filter_sort.js';
import { loadStrategyProfile, stripRanchPrefix } from './engine_strategy.js';

function inferWashoutCoat_(sire, mare, ctx) {
  const sc = parseCoatInfo(sire && sire.coat, ctx, sire);
  const dc = parseCoatInfo(mare && mare.coat, ctx, mare);
  if (sc.baseCoat === '白毛' || dc.baseCoat === '白毛') return '白毛';
  if (sc.baseCoat === '芦毛' || dc.baseCoat === '芦毛') return '芦毛';
  return dc.baseCoat || sc.baseCoat || '鹿毛';
}

export function buildVirtualDaughter(extSire, mare, opts = {}, ctx = APP) {
  const g = opts.graph || buildGraphIndex(ctx);
  const sPed = g.resolvePed3(extSire || {});
  const dPed = g.resolvePed3(mare || {});
  const gy = Number(ctx.gameYear) || 1972;
  const sBy = Number(extSire && extSire.birthYear) || 0;
  const mBy = Number(mare && mare.birthYear) || 0;
  const vBirthYear = Math.max(gy + 1, sBy > 1800 ? sBy + 5 : 0, mBy > 1800 ? mBy + 5 : 0);
  const sShort = String((extSire && (extSire.nameJp || extSire.nameEn)) || '外父').slice(0, 4);
  const mShort = String((mare && (mare.nameJp || mare.nameEn)) || '母馬').slice(0, 4);

  const avgInt = (a, b, defVal = 5) => {
    const na = Number(a) || 0, nb = Number(b) || 0;
    if (na > 0 && nb > 0) return Math.round((na + nb) / 2);
    return na || nb || defVal;
  };
  const nmOf = (n) => (n && !n._yearConflict) ? (n.nameJp || n.nameEn || '') : '';

  const virtualDam = {
    nameJp: `🧪${sShort}×${mShort}女`,
    birthYear: vBirthYear,
    sex: '牝',
    editLocation: '自家架空',
    isHistorical: false,
    isEditedSPlus: false,
    sireRaw: (extSire && (extSire.nameJp || extSire.nameEn)) || '',
    sireId: extSire && extSire.id,
    damRaw: (mare && (mare.nameJp || mare.nameEn)) || '',
    damId: mare && mare.id,
    ped2: [nmOf(sPed.f), nmOf(sPed.m), nmOf(dPed.f), nmOf(dPed.m)],
    ped3: [
      nmOf(sPed.ff), nmOf(sPed.fm), nmOf(sPed.mf), nmOf(sPed.mm),
      nmOf(dPed.ff), nmOf(dPed.fm), nmOf(dPed.mf), nmOf(dPed.mm)
    ],
    // Force unknown native hex7 so evalShippuInazuma NEVER adds fake Shippu/Inazuma mirage
    spGrade: '', shunpatsu: '', konjo: '', power: '', junan: '', seishin: '', kashikosa: '', kenko: '', s7: '',
    subOutput: avgInt(extSire && extSire.subOutput, mare && mare.subOutput, 7),
    shun: avgInt(extSire && extSire.shun, mare && mare.shun, 5),
    ji: avgInt(extSire && extSire.ji, mare && mare.ji, 5),
    sho: avgInt(extSire && extSire.sho, mare && mare.sho, 4),
    coat: inferWashoutCoat_(extSire, mare, ctx),
    femaleFamily: (mare && mare.femaleFamily) || '',
    hasTripleCrown: Boolean(opts.simDaughterTripleCrown),
    region: (mare && mare.region) || (extSire && extSire.region) || 'JP',
    _isVirtualWashout: true
  };

  const fNode = opts.assumeExtGreatSire
    ? Object.assign({}, extSire, { stallionFactorTier: '大種牡馬' })
    : extSire;
  const g3Objs = [sPed.ff || null, sPed.fm || null, sPed.mf || null, sPed.mm || null, dPed.ff || null, dPed.fm || null, dPed.mf || null, dPed.mm || null];
  const okN = (x) => Boolean(x && !x._yearConflict && (x.nameJp || x.nameEn));
  const g2Arr = [sPed.f || null, sPed.m || null, dPed.f || null, dPed.m || null];
  const known = [fNode, mare, ...g2Arr, ...g3Objs].filter(okN).length;

  const vdPed = {
    f: fNode || null,
    m: mare || null,
    ff: g2Arr[0], fm: g2Arr[1], mf: g2Arr[2], mm: g2Arr[3],
    g3Objs,
    g3: g3Objs.map((x) => nmOf(x)),
    knownCount: known,
    missingCount: 14 - known,
    missingCoreCount: 6 - [fNode, mare, ...g2Arr].filter(okN).length,
    missingGen2Count: 4 - g2Arr.filter(okN).length,
    missingGen3Count: 8 - g3Objs.filter(okN).length,
    _g3Meta: []
  };
  // Dam Gen-4 sire for 4-gen Nicks = sire of virtualDam's mmm (= sire of mare's mm = mare's dPed.g3Objs[6])
  const damGen4Sire = (dPed.g3Objs && dPed.g3Objs[6]) || null;

  const gProxy = Object.create(g);
  gProxy.resolvePed3 = (rawH) => (rawH === virtualDam ? vdPed : g.resolvePed3(rawH));
  gProxy.resolveDamGen4Sire = (pedArg) => (pedArg === vdPed ? damGen4Sire : g.resolveDamGen4Sire(pedArg));
  gProxy.getSysOfHorse = (hOrN, ...rest) => (hOrN === virtualDam ? g.getSysOfHorse(extSire) : g.getSysOfHorse(hOrN, ...rest));
  gProxy.lookupMasterExact = (h) => (h === virtualDam ? null : g.lookupMasterExact(h));

  return { virtualDam, vdPed, damGen4Sire, gProxy };
}

function buildExtSimEntry_(extSire, assumeGreat, g, ctx) {
  const pred = predictEstablishTrait(extSire, ctx);
  const sysType = (pred.targetType === 'SP' || pred.targetType === 'ST') ? pred.targetType : '無';
  const curSys = g.getSysOfHorse(extSire);
  return {
    name: extSire.nameJp || extSire.nameEn,
    sysType,
    doubleFactor: Boolean(assumeGreat),
    nicksTargets: (curSys && curSys.nicksTargets) || ''
  };
}

/**
 * 零誤差 F1 一代洗血模擬器：
 * - assumeExtGreatSire: 假設外父具大種／雙因子（補 母父◎+4 與活力源化+1，不改系統屬性）
 * - simExtEstablish: 模擬外父獨立立系（複用 simEstablishedSires，精算 現況 -> 立系後 轉SP與失零細差值）
 * - simDaughterTripleCrown: 選填虛擬女兒三冠 (+4)，預設 false
 */
export function simulateWashoutDaughter(extSire, mare, targetBranchSires = null, opts = {}, ctx = APP) {
  const g = opts.graph || buildGraphIndex(ctx);
  const prof = opts.strategyProfile || loadStrategyProfile(ctx);
  const assumeExtGreatSire = opts.assumeExtGreatSire !== undefined ? Boolean(opts.assumeExtGreatSire) : true;
  const simExtEstablish = opts.simExtEstablish !== undefined ? Boolean(opts.simExtEstablish) : true;
  const simDaughterTripleCrown = Boolean(opts.simDaughterTripleCrown);
  const facilityMode = opts.facilityMode || prof.facilityMode || 'NORM_3';

  const branchEntries = (Array.isArray(targetBranchSires) && targetBranchSires.length)
    ? targetBranchSires.map((it) => (it && it.sire ? it : { sire: it, label: stripRanchPrefix((it && it.nameJp) || '?', ctx).slice(0, 4) }))
    : resolveCoreBranchSires(ctx, g, prof);

  const f1Res = calcBreedingV51(extSire, mare, { graph: g, preset: ctx.preset || 'presetA', facilityMode, strategyProfile: prof }, ctx);
  const builtCurrent = buildVirtualDaughter(extSire, mare, { graph: g, assumeExtGreatSire, simDaughterTripleCrown }, ctx);
  const simList = simExtEstablish ? [buildExtSimEntry_(extSire, assumeExtGreatSire, g, ctx)] : [];

  const branchResults = branchEntries.map(({ sire: bSire, label }) => {
    const baseOpts = {
      graph: builtCurrent.gProxy, preset: ctx.preset || 'presetA',
      facilityMode, strategyProfile: prof, simEstablishedSires: []
    };
    const resNow = calcBreedingV51(bSire, builtCurrent.virtualDam, baseOpts, ctx);
    const resEst = simExtEstablish
      ? calcBreedingV51(bSire, builtCurrent.virtualDam, Object.assign({}, baseOpts, { simEstablishedSires: simList }), ctx)
      : resNow;
    const activeRes = simExtEstablish ? resEst : resNow;
    const isOutcross = !activeRes.forbidden && activeRes.inbredPct === 0;
    const collided = (activeRes.inbreedDetails || []).map((d) => `${d.name}(${d.pattern})`);
    return {
      branchSire: bSire,
      label,
      nowExplosion: resNow.explosion,
      estExplosion: resEst.explosion,
      activeExplosion: activeRes.explosion,
      deltaEstablish: (resNow.forbidden || resEst.forbidden) ? 0 : (resEst.explosion - resNow.explosion),
      forbidden: activeRes.forbidden,
      inbredPct: activeRes.inbredPct,
      isOutcross,
      collided,
      hasBlockedST: activeRes.hasBlockedST || activeRes.hasFutureSTShift,
      isQualityTriple: activeRes.isQualityTriple,
      resNow,
      resEst,
      activeRes
    };
  });

  const outcrossCount = branchResults.filter((r) => r.isOutcross && !r.hasBlockedST).length;
  const totalBranches = branchResults.length;
  const validExps = branchResults.filter((r) => !r.forbidden).map((r) => r.activeExplosion);
  const maxReturnExp = validExps.length ? Math.max(...validExps) : 0;
  const avgReturnExp = validExps.length ? Number((validExps.reduce((a, b) => a + b, 0) / validExps.length).toFixed(1)) : 0;
  const allPass = totalBranches > 0 && outcrossCount === totalBranches;

  return {
    extSire, mare, virtualDam: builtCurrent.virtualDam,
    switches: { assumeExtGreatSire, simExtEstablish, simDaughterTripleCrown, facilityMode },
    f1Explosion: f1Res.explosion, f1Forbidden: f1Res.forbidden, f1Res,
    branchResults, outcrossCount, totalBranches, allPass,
    passLabel: `${outcrossCount}/${totalBranches}${allPass ? '全通👑' : ''}`,
    maxReturnExp, avgReturnExp
  };
}

export function scanWashoutCandidates(extSire, mares = [], targetBranchSires = null, opts = {}, ctx = APP) {
  const g = opts.graph || buildGraphIndex(ctx);
  const prof = opts.strategyProfile || loadStrategyProfile(ctx);
  const branches = (Array.isArray(targetBranchSires) && targetBranchSires.length)
    ? targetBranchSires
    : resolveCoreBranchSires(ctx, g, prof);
  return (mares || []).filter(Boolean)
    .map((m) => simulateWashoutDaughter(extSire, m, branches, Object.assign({}, opts, { graph: g, strategyProfile: prof }), ctx))
    .filter((r) => !r.f1Forbidden)
    .sort((a, b) => (b.outcrossCount - a.outcrossCount) || (b.avgReturnExp - a.avgReturnExp) || (b.maxReturnExp - a.maxReturnExp) || (b.f1Explosion - a.f1Explosion));
}

export function formatWashoutPacketForAI(results = [], opts = {}, ctx = APP) {
  const list = Array.isArray(results) ? results : [results];
  if (!list.length) return '';
  const sw = list[0].switches || {};
  const bCols = (list[0].branchResults || []).map((b) => b.label);
  const hdr = [
    `--- # [🧪 F1 一代洗血沙盤回配試算 — 零誤差 calcBreedingV51]`,
    `saveYear: ${Number(ctx.gameYear) || 1972} | switches: 大種母父◎=${sw.assumeExtGreatSire ? 'ON' : 'OFF'}, 外父立系=${sw.simExtEstablish ? 'ON' : 'OFF'}, 女兒三冠=${sw.simDaughterTripleCrown ? 'ON' : 'OFF'}, 口徑=${sw.facilityMode || 'NORM_3'}, 疾風鎖死=0`,
    '---',
    `|外父 × 母馬|F1爆|通分家|${bCols.join('|')}|均回配|備註|`,
    `|${Array(bCols.length + 5).fill('---').join('|')}|`
  ];
  const rows = list.slice(0, 20).map((r) => {
    const cells = r.branchResults.map((b) => {
      if (b.forbidden) return '⛔';
      if (!b.isOutcross) return `❌${b.collided[0] || b.inbredPct + '%'}`;
      const d = b.deltaEstablish ? `(${b.deltaEstablish > 0 ? '+' : ''}${b.deltaEstablish})` : '';
      return `✅${b.activeExplosion}${d}`;
    });
    return `|${r.extSire.nameJp}×${r.mare.nameJp}|${r.f1Explosion}|${r.passLabel}|${cells.join('|')}|${r.avgReturnExp}|${r.virtualDam.coat}${r.virtualDam.femaleFamily ? '/名牝' : ''}|`;
  });
  return [...hdr, ...rows].join('\n');
}

// ==================== 🎯 單年度 5 月衝突排程初稿解算器 (SPFA Min-Cost Max-Flow) ====================
function runMinCostMaxFlow_(nNodes, src, snk, rawEdges) {
  const adj = Array.from({ length: nNodes }, () => []);
  const addEdge = (u, v, cap, cost, meta = null) => {
    if (cap <= 0) return;
    const fwd = { to: v, rev: adj[v].length, cap, origCap: cap, cost, meta };
    const bwd = { to: u, rev: adj[u].length, cap: 0, origCap: 0, cost: -cost, meta: null };
    adj[u].push(fwd);
    adj[v].push(bwd);
  };
  rawEdges.forEach((e) => addEdge(e.u, e.v, e.cap, e.cost, e.meta || null));

  const INF = 1e15;
  let totalFlow = 0, totalCost = 0;
  while (true) {
    const dist = new Array(nNodes).fill(INF);
    const inQ = new Array(nNodes).fill(false);
    const prevN = new Array(nNodes).fill(-1);
    const prevE = new Array(nNodes).fill(-1);
    const q = [src];
    dist[src] = 0; inQ[src] = true;
    for (let head = 0; head < q.length; head++) {
      const u = q[head];
      inQ[u] = false;
      const list = adj[u];
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.cap > 0 && dist[u] + e.cost < dist[e.to]) {
          dist[e.to] = dist[u] + e.cost;
          prevN[e.to] = u;
          prevE[e.to] = i;
          if (!inQ[e.to]) { q.push(e.to); inQ[e.to] = true; }
        }
      }
    }
    if (dist[snk] >= 0 || prevN[snk] === -1) break; // Stop when no positive-gain augmenting path exists
    let push = INF;
    for (let v = snk; v !== src; v = prevN[v]) {
      const e = adj[prevN[v]][prevE[v]];
      if (e.cap < push) push = e.cap;
    }
    for (let v = snk; v !== src; v = prevN[v]) {
      const u = prevN[v], ei = prevE[v], e = adj[u][ei];
      e.cap -= push;
      adj[v][e.rev].cap += push;
    }
    totalFlow += push;
    totalCost += push * dist[snk];
  }
  return { adj, totalFlow, totalCost };
}

/**
 * 單年度 5 月衝突排程初稿解算器：
 * - 先保留所有手動 🔒 鎖定配對 (lockedMap) 並扣除對應種馬配額
 * - 其餘自由母馬以 Min-Cost Max-Flow 求解最大化綜合分＋滿足保底/上限配額＋附第 2 備胎公馬
 */
export function solveMayBreedingSchedule(sireConfigs = [], mares = [], lockedMap = {}, opts = {}, ctx = APP) {
  const g = opts.graph || buildGraphIndex(ctx);
  const prof = opts.strategyProfile || loadStrategyProfile(ctx);
  const gy = Number(opts.gameYear || ctx.gameYear) || 1972;
  const facilityMode = opts.facilityMode || prof.facilityMode || 'NORM_3';
  const avoidST = opts.avoidST !== false;
  const allowInbred = Boolean(opts.allowInbred);
  const calcOpts = { graph: g, preset: ctx.preset || 'presetA', facilityMode, strategyProfile: prof };

  const normSires = (sireConfigs || []).filter(Boolean).map((sc) => {
    const sire = sc.sire || sc;
    const maxQ = Math.max(0, Number(sc.maxQuota !== undefined ? sc.maxQuota : 8));
    const minQ = Math.max(0, Math.min(maxQ, Number(sc.minQuota || 0)));
    return {
      sire,
      name: sire.nameJp || sire.nameEn || '?',
      key: normKey(sire.nameJp || sire.nameEn),
      maxQuota: maxQ, minQuota: minQ,
      remMax: maxQ, remMin: minQ,
      branchWeight: Number(sc.branchWeight || 0),
      lockedCount: 0, solvedCount: 0
    };
  });

  const lockedAssignments = [];
  const freeMares = [];
  const safeLocked = (lockedMap && typeof lockedMap === 'object') ? lockedMap : {};

  (mares || []).filter(Boolean).forEach((m) => {
    const damKey = `${normKey(m.nameJp)}_${Number(m.birthYear) || 0}`;
    const lk = safeLocked[damKey];
    if (lk && lk.sireName) {
      const sHit = normSires.find((s) => s.key === normKey(lk.sireName));
      if (sHit) {
        sHit.remMax = Math.max(0, sHit.remMax - 1);
        sHit.remMin = Math.max(0, sHit.remMin - 1);
        sHit.lockedCount++;
      }
      lockedAssignments.push({
        damKey, mare: m, damName: m.nameJp,
        sireName: lk.sireName, backupSire: lk.backupSire || '',
        exp: Number(lk.exp || 0), locked: true, qualityTriple: false
      });
    } else {
      freeMares.push({ damKey, mare: m });
    }
  });

  const S = normSires.length, M = freeMares.length;
  const SRC = 0, SNK = S + M + 1;
  const edges = [];
  const MIN_QUOTA_BONUS = 50000;

  for (let i = 0; i < S; i++) {
    const sc = normSires[i];
    if (sc.remMin > 0) edges.push({ u: SRC, v: 1 + i, cap: sc.remMin, cost: -MIN_QUOTA_BONUS });
    if (sc.remMax > sc.remMin) edges.push({ u: SRC, v: 1 + i, cap: sc.remMax - sc.remMin, cost: 0 });
  }

  const mareCandidates = new Map();
  for (let j = 0; j < M; j++) {
    const { damKey, mare } = freeMares[j];
    const retCd = calcBroodmareRetireCountdown(mare, gy, g.lookupMasterExact(mare));
    const agedBonus = (retCd.age !== null && retCd.age >= 15) ? 3.5 : ((retCd.age !== null && retCd.age >= 13) ? 1.5 : 0);
    const cands = [];
    for (let i = 0; i < S; i++) {
      const sc = normSires[i];
      if (sc.remMax <= 0) continue;
      const res = calcBreedingV51(sc.sire, mare, calcOpts, ctx);
      if (res.forbidden) continue;
      if (avoidST && (res.hasBlockedST || res.sireHasBlockedST)) continue;
      if (!allowInbred && res.inbredPct > 0) continue;
      const tripleB = res.isQualityTriple ? 2.5 : 0;
      const shiftPen = res.hasFutureSTShift ? -6.0 : 0;
      const w = Math.max(0.5, res.explosion + (res.effKodashi || 0) * 0.4 + agedBonus + tripleB + sc.branchWeight + shiftPen);
      cands.push({ sireIdx: i, sireName: sc.name, exp: res.explosion, w, res });
      edges.push({ u: 1 + i, v: 1 + S + j, cap: 1, cost: -Math.round(w * 10), meta: { sireIdx: i, mareIdx: j, res, w } });
    }
    cands.sort((a, b) => (b.exp - a.exp) || (b.w - a.w));
    mareCandidates.set(j, cands);
    edges.push({ u: 1 + S + j, v: SNK, cap: 1, cost: 0 });
  }

  const flow = runMinCostMaxFlow_(S + M + 2, SRC, SNK, edges);
  const solvedMap = new Map();
  for (let i = 0; i < S; i++) {
    flow.adj[1 + i].forEach((e) => {
      if (e.meta && e.origCap === 1 && e.cap === 0) {
        solvedMap.set(e.meta.mareIdx, e.meta);
        normSires[i].solvedCount++;
      }
    });
  }

  const solvedAssignments = [];
  const unassigned = [];
  for (let j = 0; j < M; j++) {
    const { damKey, mare } = freeMares[j];
    const hit = solvedMap.get(j);
    const cands = mareCandidates.get(j) || [];
    if (!hit) {
      unassigned.push({ damKey, mare, damName: mare.nameJp, reason: cands.length ? '種馬配額已滿' : '無符合條件(禁配/ST/近親)' });
      continue;
    }
    const sc = normSires[hit.sireIdx];
    const bk = cands.find((c) => c.sireIdx !== hit.sireIdx);
    solvedAssignments.push({
      damKey, mare, damName: mare.nameJp,
      sireName: sc.name,
      backupSire: bk ? bk.sireName : '',
      exp: hit.res.explosion,
      locked: false,
      qualityTriple: Boolean(hit.res.isQualityTriple),
      inbredPct: hit.res.inbredPct
    });
  }

  const allAssignments = [...lockedAssignments, ...solvedAssignments].sort((a, b) => compareGojuon(a.damName, b.damName));
  const assignMap = {};
  allAssignments.forEach((a) => {
    assignMap[a.damKey] = { sireName: a.sireName, damName: a.damName, backupSire: a.backupSire, exp: a.exp };
  });
  const totalExplosion = allAssignments.reduce((s, a) => s + Number(a.exp || 0), 0);
  const avgExplosion = allAssignments.length ? Number((totalExplosion / allAssignments.length).toFixed(1)) : 0;

  return {
    gameYear: gy,
    assignments: allAssignments,
    lockedAssignments,
    solvedAssignments,
    unassigned,
    assignMap,
    sireSummary: normSires.map((s) => ({ name: s.name, locked: s.lockedCount, solved: s.solvedCount, total: s.lockedCount + s.solvedCount, maxQuota: s.maxQuota, minQuota: s.minQuota })),
    totalExplosion,
    avgExplosion
  };
}
