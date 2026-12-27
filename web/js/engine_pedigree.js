/**
 * WP10 2026 V5.4.3 — Pure Zero-DOM Engine 2/4：engine_pedigree.js
 * P0-1/P0-2/P1-2/P1-3：_isFallback防二次反污染、findBestBaseMatch/lookupParent去軟回退、
 * resolveParentNode保raw優先、isFounderSelf非空交叉自判、parentId雙語核驗、O(1) lookupMasterExact
 */
import { APP } from './api.js';
import { normKey, escHtml, FOREIGN_EN_FALLBACK, classifyMasterSource } from './engine_dict.js';
import { renderRichHorseNameHtml } from './engine_kana.js';

export function getSchedParam(key, fallback, ctx = APP) {
 const row = (ctx.scheduleParams || []).find((p) => p.key === key);
 if (row && row.value !== '' && row.value !== undefined && row.value !== null) return row.value;
 return fallback;
}

const DATA_MUTATION_REASONS = new Set(['all', 'bootstrap', 'master', 'ranch', 'systems', 'ancestors']);
let _pedCache = null, _pedSig = null, _pedBuildSeq = 0;

export function invalidatePedigreeCache() { _pedCache = null; _pedSig = null; }

function makePedSig(ctx) {
 const m = ctx.master || [], e = ctx.extAncestors || [], r = ctx.ranch || [];
 const s = ctx.systems || [], a = ctx.ancestors || [], sp = ctx.scheduleParams || [];
 return { m, e, r, s, a, sp, ml: m.length, el: e.length, rl: r.length, sl: s.length, al: a.length, spl: sp.length };
}
function samePedSig(x, y) {
 return Boolean(x && y && x.m === y.m && x.e === y.e && x.r === y.r && x.s === y.s && x.a === y.a && x.sp === y.sp &&
  x.ml === y.ml && x.el === y.el && x.rl === y.rl && x.sl === y.sl && x.al === y.al && x.spl === y.spl);
}
if (APP && typeof APP.onChange === 'function') {
 APP.onChange((reason) => { if (DATA_MUTATION_REASONS.has(reason)) invalidatePedigreeCache(); });
}

function hasText(v) { return v !== undefined && v !== null && String(v).trim() !== ''; }

function countPedSlots(h) {
 if (!h) return 0;
 let c = (hasText(h.sireRaw) ? 1 : 0) + (hasText(h.damRaw) ? 1 : 0);
 if (Array.isArray(h.ped2)) h.ped2.slice(0, 4).forEach((x) => { if (hasText(x)) c += 1; });
 if (Array.isArray(h.ped3)) h.ped3.slice(0, 8).forEach((x) => { if (hasText(x)) c += 1; });
 return c;
}

function mergePedArray(primaryArr, fallbackArr, len) {
 const a = Array.isArray(primaryArr) ? primaryArr : [], b = Array.isArray(fallbackArr) ? fallbackArr : [];
 const out = []; let anyVal = false;
 for (let i = 0; i < len; i++) {
  const v = hasText(a[i]) ? String(a[i]).trim() : (hasText(b[i]) ? String(b[i]).trim() : '');
  if (v) anyVal = true;
  out.push(v);
 }
 return anyVal ? out : [];
}

function makeBranchKey(obj) {
 if (!obj) return '';
 if (hasText(obj.id)) return 'id:' + String(obj.id);
 const nk = normKey(obj.nameJp || obj.nameEn);
 if (!nk) return '';
 const by = Number(obj.birthYear) || 0;
 return by > 1800 ? `nk:${nk}:${by}` : `nk:${nk}`;
}

export function isPlausibleParent(cand, childYear = 0, expectedSex = '', isEstYear = false) {
 if (!cand) return false;
 if (expectedSex && cand.sex && cand.sex !== expectedSex) return false;
 const cy = Number(childYear) || 0, py = Number(cand.birthYear) || 0;
 if (cy > 1800 && py > 1800) {
  const diff = cy - py;
  const minDiff = isEstYear ? -3 : 3;
  const maxDiff = expectedSex === '牝' ? (isEstYear ? 35 : 30) : 40;
  if (diff < minDiff || diff > maxDiff) return false;
 }
 return true;
}

export function buildGraphIndex(ctx = APP, forceRebuild = false) {
 const curSig = ctx === APP ? makePedSig(ctx) : null;
 if (!forceRebuild && ctx === APP && _pedCache && samePedSig(_pedSig, curSig)) return _pedCache;

 const sysByKey = new Map();
 (ctx.systems || []).forEach((s) => {
  const enriched = Object.assign({}, s, {
   isWorld: s.kind === '世',
   isParent: s.kind === '世' || s.kind === '親',
   isRare: Number(s.worldPct || 0) > 0 && Number(s.worldPct || 0) < 2.0
  });
  [s.jp, s.key, String(s.jp || '').replace(/系$/, '')].forEach((k) => { const nk = normKey(k); if (nk) sysByKey.set(nk, enriched); });
 });

 const byId = new Map(), byNameList = new Map(), enByJpKey = new Map();
 const jpKeyToEnKey = new Map(), enKeyToJpKey = new Map(), masterPedByKey = new Map(), ownedKeySet = new Set();

 const registerBilingualAlias = (jpName, enName) => {
  const jk = normKey(jpName), ek = normKey(enName);
  if (!jk || !ek || jk === ek) return;
  if (!enByJpKey.has(jk) && /[a-zA-Z]/.test(String(enName))) enByJpKey.set(jk, String(enName).trim());
  if (!jpKeyToEnKey.has(jk)) jpKeyToEnKey.set(jk, ek);
  if (!enKeyToJpKey.has(ek)) enKeyToJpKey.set(ek, jk);
 };
 Object.entries(FOREIGN_EN_FALLBACK).forEach(([jp, en]) => registerBilingualAlias(jp, en));

 const getAliasKeys = (nk) => {
  if (!nk) return [];
  const keys = [nk];
  const ek = jpKeyToEnKey.get(nk); if (ek && !keys.includes(ek)) keys.push(ek);
  const jk = enKeyToJpKey.get(nk); if (jk && !keys.includes(jk)) keys.push(jk);
  return keys;
 };

 const namesMatchAlias = (a, b) => {
  const ka = normKey(a), kb = normKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  const setA = new Set(getAliasKeys(ka));
  return getAliasKeys(kb).some((k) => setA.has(k));
 };

 const pushHorse = (h, pri) => {
  const obj = Object.assign({ _pri: pri }, h);
  if (hasText(h.id)) {
   const idKey = String(h.id), prev = byId.get(idKey);
   if (!prev || pri >= prev._pri) byId.set(idKey, obj);
  }
  const jp = h.nameJp || h.jp || '', en = h.nameEn || h.en || '';
  if (jp && en && /[a-zA-Z]/.test(en)) registerBilingualAlias(jp, en);
  [jp, en].forEach((nm) => {
   const nk = normKey(nm);
   if (!nk) return;
   if (!byNameList.has(nk)) byNameList.set(nk, []);
   byNameList.get(nk).push(obj);
  });
  return obj;
 };

 const indexMasterPed = (obj) => {
  [obj.nameJp, obj.nameEn].forEach((nm) => {
   const nk = normKey(nm);
   if (!nk) return;
   if (!masterPedByKey.has(nk)) masterPedByKey.set(nk, []);
   masterPedByKey.get(nk).push(obj);
  });
 };

 // Tier 1 (pri=1): 外部祖先 X{n}；Tier 2 (pri=2): 純遊戲名冊
 (ctx.extAncestors || []).forEach((h) => indexMasterPed(pushHorse(h, 1)));
 (ctx.master || []).forEach((h) => indexMasterPed(pushHorse(h, 2)));

 const collectBaseCands = (h, onlyPri2) => {
  const probeKeys = new Set();
  [h.nameJp, h.nameEn, h.jp, h.en].forEach((nm) => getAliasKeys(normKey(nm)).forEach((k) => probeKeys.add(k)));
  const cands = [], seen = new Set();
  probeKeys.forEach((k) => (masterPedByKey.get(k) || []).forEach((m) => {
   if ((!onlyPri2 || m._pri === 2) && !seen.has(m)) { seen.add(m); cands.push(m); }
  }));
  return cands;
 };

 const findBestBaseMatch = (h) => {
  if (!h || h._isFallback) return null;
  const cands = collectBaseCands(h, false);
  if (!cands.length) return null;
  const by = Number(h.birthYear) || 0, sex = h.sex || '';
  let pool = sex ? cands.filter((c) => !c.sex || c.sex === sex) : cands;
  if (!pool.length) return null;
  if (by > 1800) {
   pool = pool.filter((c) => !Number(c.birthYear) || Math.abs(Number(c.birthYear) - by) <= 2);
   if (!pool.length) return null;
  } else if (pool.length > 1) {
   const yrs = pool.map((c) => Number(c.birthYear) || 0).filter((y) => y > 1800);
   if (yrs.length > 1 && (Math.max(...yrs) - Math.min(...yrs)) > 5) return null;
  }
  const nonStub = (x) => (classifyMasterSource(x).isRetireStub ? 0 : 1);
  pool.sort((a, b) => (nonStub(b) - nonStub(a)) || (b._pri - a._pri) || (countPedSlots(b) - countPedSlots(a)));
  return pool[0];
 };

 const lookupMasterExact = (horse) => {
  if (!horse || horse._isFallback) return null;
  const cands = collectBaseCands(horse, true);
  if (!cands.length) return null;
  const sex = horse.sex || '', by = Number(horse.birthYear) || 0;
  let pool = sex ? cands.filter((c) => !c.sex || c.sex === sex) : cands;
  if (!pool.length) return null;
  if (by > 1800) {
   pool = pool.filter((c) => { const mby = Number(c.birthYear) || 0; return mby > 1800 && Math.abs(mby - by) <= 1; });
   if (!pool.length) return null;
  } else if (pool.length > 1) return null;
  const nonStub = (x) => (classifyMasterSource(x).isRetireStub ? 0 : 1);
  pool.sort((a, b) => (nonStub(b) - nonStub(a)) || (countPedSlots(b) - countPedSlots(a)));
  return pool[0];
 };

 const mergeParentField = (hiName, hiId, loName, loId) => {
  const hiN = hasText(hiName) ? String(hiName).trim() : '', loN = hasText(loName) ? String(loName).trim() : '';
  if (hiN) {
   let idOut = hasText(hiId) ? hiId : undefined;
   if (idOut === undefined && loN && namesMatchAlias(hiN, loN) && hasText(loId)) idOut = loId;
   return { name: hiN, id: idOut };
  }
  return { name: loN, id: hasText(hiId) ? hiId : (hasText(loId) ? loId : undefined) };
 };

 const enrichWithBasePed = (h) => {
  if (!h || h._isFallback) return h;
  const m = findBestBaseMatch(h);
  if (!m || m === h) return h;
  const sire = mergeParentField(h.sireRaw, h.sireId, m.sireRaw, m.sireId);
  const dam = mergeParentField(h.damRaw, h.damId, m.damRaw, m.damId);
  const mergedP2 = mergePedArray(h.ped2, m.ped2, 4), mergedP3 = mergePedArray(h.ped3, m.ped3, 8);
  return Object.assign({}, h, {
   nameEn: h.nameEn || m.nameEn || '',
   birthYear: Number(h.birthYear) || Number(m.birthYear) || 0,
   retireBreedYear: Number(h.retireBreedYear) || Number(m.retireBreedYear) || 0,
   sireRaw: sire.name, sireId: sire.id, damRaw: dam.name, damId: dam.id,
   ped2: mergedP2.length ? mergedP2 : h.ped2, ped3: mergedP3.length ? mergedP3 : h.ped3
  });
 };

 // Tier 3 (pri=3): 03_古典始祖修正字典；Tier 4 (pri=4): 01_我的牧場表
 (ctx.ancestors || []).forEach((a) => {
  pushHorse(enrichWithBasePed({
   nameJp: a.jp || a.en || '', nameEn: a.en || '', birthYear: Number(a.birthYear) || 0, sex: a.sex || '牡',
   sireRaw: a.sireRaw || '', damRaw: a.damRaw || '', root: a.root || '', shiftWarn: a.shiftWarn || '', note: a.note || ''
  }), 3);
 });
 (ctx.ranch || []).forEach((r) => {
  pushHorse(enrichWithBasePed(r), 4);
  if (['在籍中', '現役中', '幼駒'].includes(r.ranchStatus)) { const nk = normKey(r.nameJp); if (nk) ownedKeySet.add(nk); }
 });

 const collectCandidates = (name) => {
  const nk = normKey(name);
  if (!nk) return [];
  const out = [], seen = new Set();
  getAliasKeys(nk).forEach((k) => (byNameList.get(k) || []).forEach((c) => { if (!seen.has(c)) { seen.add(c); out.push(c); } }));
  return out;
 };

 const extendVisited = (prevSet, obj) => {
  const next = new Set(prevSet || []);
  if (!obj) return next;
  const bk = makeBranchKey(obj); if (bk) next.add(bk);
  [obj.nameJp, obj.nameEn].forEach((nm) => getAliasKeys(normKey(nm)).forEach((k) => next.add('nk:' + k)));
  return next;
 };

 const lookupParent = (name, childYear = 0, parentId = null, expectedSex = '', opts = {}) => {
  const selfKey = opts && opts.selfKey ? opts.selfKey : '';
  const isEstYear = Boolean(opts && opts.isEstYear);
  const hintSireName = opts && opts.hintSireName ? String(opts.hintSireName).trim() : '';
  const visited = opts && opts.visited instanceof Set ? opts.visited : null;
  const cy = Number(childYear) || 0;

  const isCyclic = (cand) => {
   if (!cand) return true;
   const ck = normKey(cand.nameJp || cand.nameEn);
   if (selfKey && ck && (ck === selfKey || namesMatchAlias(ck, selfKey))) return true;
   if (visited) {
    const bk = makeBranchKey(cand);
    if (bk && visited.has(bk)) return true;
    if (ck && getAliasKeys(ck).some((k) => visited.has('nk:' + k))) return true;
   }
   return false;
  };

  if (hasText(parentId) && byId.has(String(parentId))) {
   const hit = byId.get(String(parentId));
   const nameOk = !hasText(name) ||
    (hasText(hit.nameJp) && namesMatchAlias(name, hit.nameJp)) ||
    (hasText(hit.nameEn) && namesMatchAlias(name, hit.nameEn));
   if (!isCyclic(hit) && isPlausibleParent(hit, cy, expectedSex, isEstYear) && nameOk) return hit;
  }
  if (selfKey && hasText(name) && namesMatchAlias(name, selfKey)) return null;

  const rawCands = collectCandidates(name).filter((c) => !isCyclic(c) && isPlausibleParent(c, cy, expectedSex, isEstYear));
  if (!rawCands.length) return null;

  let pool = rawCands;
  if (cy > 1800 && pool.length > 1) {
   const maxTight = expectedSex === '牝' ? (isEstYear ? 32 : 26) : 35;
   const minTight = isEstYear ? -3 : 3;
   const agePool = pool.filter((c) => { const py = Number(c.birthYear) || 0; if (py <= 1800) return true; const d = cy - py; return d >= minTight && d <= maxTight; });
   if (agePool.length) pool = agePool;
  }

  const hintScore = (c) => (hintSireName && c && hasText(c.sireRaw) && namesMatchAlias(c.sireRaw, hintSireName)) ? 1 : 0;
  const ageDist = (c) => { const py = Number(c.birthYear) || 0; return (cy > 1800 && py > 1800) ? Math.abs((cy - py) - 10) : 999; };

  return [...pool].sort((a, b) => {
   const hm = hintScore(b) - hintScore(a);
   if (hm !== 0) return hm;
   if (cy > 1800) {
    const ak = Number(a.birthYear) > 1800 ? 1 : 0, bk = Number(b.birthYear) > 1800 ? 1 : 0;
    if (bk !== ak) return bk - ak;
   }
   return ((b._pri || 0) - (a._pri || 0)) || (ageDist(a) - ageDist(b)) || (countPedSlots(b) - countPedSlots(a)) || ((Number(b.birthYear) || 0) - (Number(a.birthYear) || 0));
  })[0];
 };

 const lookupHorse = (nameOrObj, hintYear = 0) => {
  if (!nameOrObj) return null;
  if (typeof nameOrObj === 'object') return nameOrObj;
  const cands = collectCandidates(nameOrObj);
  if (!cands.length) return null;
  const sorted = [...cands].sort((a, b) => (b._pri - a._pri) || (countPedSlots(b) - countPedSlots(a)));
  if (hintYear) {
   const exact = sorted.find((c) => Math.abs((Number(c.birthYear) || 0) - Number(hintYear)) <= 1);
   if (exact) return exact;
  }
  return sorted[0];
 };

 const lookupSysDirect = (name) => {
  const nk = normKey(name);
  if (!nk) return null;
  for (const k of getAliasKeys(nk)) { if (sysByKey.has(k)) return sysByKey.get(k); }
  return null;
 };

 const getSysOfHorse = (horseOrName, depth = 0, childYear = 0, visited = null) => {
  if (!horseOrName || depth > 18) return null;
  const seen = visited ? new Set(visited) : new Set();
  const h = typeof horseOrName === 'string' ? lookupParent(horseOrName, childYear, null, '牡', { visited: seen }) : horseOrName;
  if (!h) return lookupSysDirect(horseOrName);
  const bk = makeBranchKey(h), hnk = normKey(h.nameJp || h.nameEn);
  if ((bk && seen.has(bk)) || (hnk && seen.has('nk:' + hnk))) return null;
  const nextSeen = extendVisited(seen, h);
  const direct = lookupSysDirect(h.nameJp) || lookupSysDirect(h.nameEn) || lookupSysDirect(h.root);
  if (direct) return direct;
  const eh = (h._isFallback || (h.ped2 && h.ped2.length)) ? h : enrichWithBasePed(h);
  const curYr = Number(eh.birthYear) || (childYear > 1800 ? childYear - 10 : 0);
  if (eh.sireId || eh.sireRaw) {
   const sire = lookupParent(eh.sireRaw, curYr, eh.sireId, '牡', { selfKey: hnk, visited: nextSeen, isEstYear: !Number(eh.birthYear) });
   if (sire && sire !== eh && sire !== h) { const r = getSysOfHorse(sire, depth + 1, curYr, nextSeen); if (r) return r; }
   if (eh.sireRaw) { const sd = lookupSysDirect(eh.sireRaw); if (sd) return sd; }
  }
  if (Array.isArray(eh.ped2) && eh.ped2[0]) { const r2 = getSysOfHorse(eh.ped2[0], depth + 2, curYr > 1800 ? curYr - 10 : 0, nextSeen); if (r2) return r2; }
  if (Array.isArray(eh.ped3) && eh.ped3[0]) { const r3 = getSysOfHorse(eh.ped3[0], depth + 3, curYr > 1800 ? curYr - 20 : 0, nextSeen); if (r3) return r3; }
  return null;
 };

 const getParentSysName = (sysObj) => (!sysObj ? '不明' : ((sysObj.isParent || !sysObj.parentJp) ? (sysObj.jp || sysObj.key) : sysObj.parentJp));

 const getShiftWarn = (horseOrName, depth = 0, childYear = 0, visited = null) => {
  if (!horseOrName || depth > 5) return '';
  const seen = visited ? new Set(visited) : new Set();
  const h = typeof horseOrName === 'string' ? lookupParent(horseOrName, childYear, null, '', { visited: seen }) : horseOrName;
  if (!h) return '';
  const hnk = normKey(h.nameJp || h.nameEn);
  if (hnk && seen.has(hnk)) return '';
  if (hnk) seen.add(hnk);
  const by = Number(h.birthYear) || Number(childYear) || 0;
  if (hnk === 'sirgaylord' || hnk === 'サーゲイロード') {
   const evalYr = Number(childYear) || by;
   return (evalYr > 0 && evalYr <= 1975) ? '✅ 1975前 Sir Gaylord 安全（無特性）' : '🔴 1976年末自動確立轉 ST（避開或預扣分）';
  }
  if (h.shiftWarn) return h.shiftWarn;
  return h.sireRaw ? getShiftWarn(h.sireRaw, depth + 1, by, seen) : '';
 };

 const nextYearState = (node, childEstYear) => {
  const py = node ? (Number(node.birthYear) || 0) : 0;
  if (py > 1800) return { estYear: py, isEstYear: false };
  const ce = Number(childEstYear) || 0;
  return { estYear: ce > 1800 ? ce - 10 : 0, isEstYear: true };
 };

 const isCyclicName = (nm, selfKey, branchVisited) => {
  const k = normKey(nm);
  if (!k) return true;
  if (selfKey && namesMatchAlias(nm, selfKey)) return true;
  return Boolean(branchVisited && getAliasKeys(k).some((ak) => branchVisited.has('nk:' + ak)));
 };

 const resolveParentNode = (childNode, childEstYear, childIsEst, isSire, fallbackName, hintSireName, branchVisited) => {
  const sex = isSire ? '牡' : '牝';
  const selfKey = childNode ? normKey(childNode.nameJp || childNode.nameEn) : '';
  const raw = childNode ? (isSire ? childNode.sireRaw : childNode.damRaw) : '';
  const pid = childNode ? (isSire ? childNode.sireId : childNode.damId) : null;
  const opts = { selfKey, isEstYear: childIsEst, hintSireName: hintSireName || '', visited: branchVisited };
  let resolved = (hasText(raw) || hasText(pid)) ? lookupParent(raw, childEstYear, pid, sex, opts) : null;
  if (!resolved) {
   if (hasText(raw)) {
    const rawClean = String(raw).trim();
    if (!isCyclicName(rawClean, selfKey, branchVisited)) resolved = { nameJp: rawClean, _isFallback: true };
   } else if (hasText(fallbackName)) {
    const fb = String(fallbackName).trim();
    if (!isCyclicName(fb, selfKey, branchVisited)) resolved = lookupParent(fb, childEstYear, null, sex, opts) || { nameJp: fb, _isFallback: true };
   }
  }
  if (!resolved) return null;
  const enriched = resolved._isFallback ? resolved : enrichWithBasePed(resolved);
  const rnk = normKey(enriched.nameJp || enriched.nameEn);
  return (selfKey && rnk && namesMatchAlias(rnk, selfKey)) ? null : enriched;
 };

 const attachSireIfMissing = (nodeObj, sireObj) => {
  if (!nodeObj || !sireObj || hasText(nodeObj.sireRaw) || hasText(nodeObj.sireId)) return nodeObj;
  const sName = sireObj.nameJp || sireObj.nameEn || '';
  if (!sName || namesMatchAlias(sName, nodeObj.nameJp || nodeObj.nameEn)) return nodeObj;
  return Object.assign({}, nodeObj, { sireRaw: sName, sireId: hasText(sireObj.id) ? sireObj.id : nodeObj.sireId });
 };

 const resolvePed3 = (rawH) => {
  const h = (rawH && rawH._isFallback) ? rawH : enrichWithBasePed(rawH || {});
  const hY = nextYearState(h, 0), rootVis = extendVisited(null, h);
  const p2 = Array.isArray(h.ped2) ? h.ped2 : [], p3 = Array.isArray(h.ped3) ? h.ped3 : [];
  let f = resolveParentNode(h, hY.estYear, hY.isEstYear, true, '', p2[0] || '', rootVis);
  let m = resolveParentNode(h, hY.estYear, hY.isEstYear, false, '', p2[2] || '', rootVis);
  const fY = nextYearState(f, hY.estYear), mY = nextYearState(m, hY.estYear);
  const fVis = extendVisited(rootVis, f), mVis = extendVisited(rootVis, m);
  const fP2 = f && Array.isArray(f.ped2) ? f.ped2 : [], mP2 = m && Array.isArray(m.ped2) ? m.ped2 : [];

  let ff = resolveParentNode(f, fY.estYear, fY.isEstYear, true, p2[0], fP2[0] || p3[0] || '', fVis);
  let fm = resolveParentNode(f, fY.estYear, fY.isEstYear, false, p2[1], fP2[2] || p3[2] || '', fVis);
  let mf = resolveParentNode(m, mY.estYear, mY.isEstYear, true, p2[2], mP2[0] || p3[4] || '', mVis);
  let mm = resolveParentNode(m, mY.estYear, mY.isEstYear, false, p2[3], mP2[2] || p3[6] || '', mVis);

  const g2Slots = [
   { n: ff, y: nextYearState(ff, fY.estYear), v: extendVisited(fVis, ff), fbS: fP2[0] || p3[0], fbD: fP2[1] || p3[1] },
   { n: fm, y: nextYearState(fm, fY.estYear), v: extendVisited(fVis, fm), fbS: fP2[2] || p3[2], fbD: fP2[3] || p3[3] },
   { n: mf, y: nextYearState(mf, mY.estYear), v: extendVisited(mVis, mf), fbS: mP2[0] || p3[4], fbD: mP2[1] || p3[5] },
   { n: mm, y: nextYearState(mm, mY.estYear), v: extendVisited(mVis, mm), fbS: mP2[2] || p3[6], fbD: mP2[3] || p3[7] }
  ];
  const g3Objs = [], g3Meta = [];
  g2Slots.forEach((slot) => {
   const sN = resolveParentNode(slot.n, slot.y.estYear, slot.y.isEstYear, true, slot.fbS, '', slot.v);
   const dN = resolveParentNode(slot.n, slot.y.estYear, slot.y.isEstYear, false, slot.fbD, '', slot.v);
   g3Objs.push(sN, dN);
   g3Meta.push({ y: nextYearState(sN, slot.y.estYear), v: extendVisited(slot.v, sN) }, { y: nextYearState(dN, slot.y.estYear), v: extendVisited(slot.v, dN) });
  });

  ff = attachSireIfMissing(ff, g3Objs[0]); fm = attachSireIfMissing(fm, g3Objs[2]);
  mf = attachSireIfMissing(mf, g3Objs[4]); mm = attachSireIfMissing(mm, g3Objs[6]);
  f = attachSireIfMissing(f, ff); m = attachSireIfMissing(m, mf);

  const hasName = (x) => Boolean(x && (x.nameJp || x.nameEn));
  const g2Four = [ff, fm, mf, mm], knownCount = [f, m, ...g2Four, ...g3Objs].filter(hasName).length;
  return {
   f, m, ff, fm, mf, mm, g3Objs, g3: g3Objs.map((x) => x ? (x.nameJp || x.nameEn || '') : ''),
   knownCount, missingCount: 14 - knownCount, missingCoreCount: 6 - [f, m, ...g2Four].filter(hasName).length,
   missingGen2Count: 4 - g2Four.filter(hasName).length, missingGen3Count: 8 - g3Objs.filter(hasName).length, _g3Meta: g3Meta
  };
 };

 const resolvePed4 = (ped3) => {
  const out = [], metaOut = [];
  const g3 = (ped3 && Array.isArray(ped3.g3Objs)) ? ped3.g3Objs : [], g3Meta = (ped3 && Array.isArray(ped3._g3Meta)) ? ped3._g3Meta : [];
  g3.forEach((o, idx) => {
   const mI = g3Meta[idx] || { y: nextYearState(o, 0), v: extendVisited(null, o) };
   const s = o ? resolveParentNode(o, mI.y.estYear, mI.y.isEstYear, true, '', '', mI.v) : null;
   const d = o ? resolveParentNode(o, mI.y.estYear, mI.y.isEstYear, false, '', '', mI.v) : null;
   out.push(s, d);
   metaOut.push({ y: nextYearState(s, mI.y.estYear), v: extendVisited(mI.v, s) }, { y: nextYearState(d, mI.y.estYear), v: extendVisited(mI.v, d) });
  });
  out._meta = metaOut;
  return out;
 };

 const resolvePed5 = (ped4OrPed3) => {
  const ped4 = Array.isArray(ped4OrPed3) ? ped4OrPed3 : resolvePed4(ped4OrPed3);
  const out = [], metaIn = Array.isArray(ped4._meta) ? ped4._meta : [];
  ped4.forEach((o, idx) => {
   const mI = metaIn[idx] || { y: nextYearState(o, 0), v: extendVisited(null, o) };
   out.push(o ? resolveParentNode(o, mI.y.estYear, mI.y.isEstYear, true, '', '', mI.v) : null,
            o ? resolveParentNode(o, mI.y.estYear, mI.y.isEstYear, false, '', '', mI.v) : null);
  });
  return out;
 };

 _pedBuildSeq += 1;
 const graph = {
  sysByKey, byId, byNameList, enByJpKey, ownedKeySet, masterPedByKey,
  getAliasKeys, namesMatchAlias, lookupParent, lookupHorse, lookupMasterExact,
  getSysOfHorse, getParentSysName, getShiftWarn, resolvePed3, resolvePed4, resolvePed5, _buildSeq: _pedBuildSeq
 };
 if (ctx === APP) { _pedCache = graph; _pedSig = curSig; }
 return graph;
}

export function isJapaneseOrigin(horse, ctx = APP) {
 if (!horse) return false;
 if (typeof horse === 'string') {
  const s = horse.trim();
  if (/^[a-zA-Z0-9\s.'’\-]+$/.test(s)) return false;
  const g = buildGraphIndex(ctx), m = g.lookupHorse(s);
  if (m) return isJapaneseOrigin(m, ctx);
  return !g.enByJpKey.has(normKey(s));
 }
 const nm = String(horse.nameJp || ''), prefix = String(getSchedParam('RANCH_PREFIX_MAIN', 'アキラ', ctx) || 'アキラ');
 if (nm.startsWith(prefix) || horse.editLocation === '自家架空' || /[\u3040-\u30ff\u4e00-\u9fafー]-?\d{2}$/.test(nm)) return true;
 if (horse.birthCountry) return String(horse.birthCountry).trim() === '日本';
 if (horse.country) return String(horse.country).trim() === '日本';
 if (Array.isArray(horse.sources) && horse.sources.includes('日本馬') && !horse.nameEn) return true;
 const g = buildGraphIndex(ctx);
 if (horse.nameEn && /[a-zA-Z]/.test(horse.nameEn)) return false;
 const nk = normKey(nm);
 if (g.enByJpKey.has(nk)) return false;
 const hits = g.masterPedByKey.get(nk) || [];
 const masterHit = hits.find((m) => (!horse.birthYear || Math.abs((Number(m.birthYear) || 0) - Number(horse.birthYear)) <= 1));
 if (masterHit && masterHit.birthCountry) return String(masterHit.birthCountry).trim() === '日本';
 return /^[ぁ-んァ-ヶ一-龥]/.test(nm) && !horse.nameEn;
}

export function getHorseNameMeta(horseOrName, opts = {}, ctx = APP) {
 const g = buildGraphIndex(ctx);
 const obj = typeof horseOrName === 'string' ? (g.lookupHorse(horseOrName) || { nameJp: horseOrName }) : (horseOrName || {});
 const rawJp = String(obj.nameJp || obj.jp || (typeof horseOrName === 'string' ? horseOrName : '')).trim();
 const isRawLatin = rawJp && /^[a-zA-Z0-9\s.'’\-()]+$/.test(rawJp);
 let jp = isRawLatin ? '' : rawJp, en = String(obj.nameEn || obj.en || (isRawLatin ? rawJp : '')).trim();
 const nk = normKey(rawJp || en);
 if (!en && nk && g.enByJpKey.has(nk)) en = g.enByJpKey.get(nk);
 if (!jp && nk && g.byNameList.has(nk)) {
  const hit = g.byNameList.get(nk).find((x) => x.nameJp && !/^[a-zA-Z0-9\s.'’\-()]+$/.test(x.nameJp));
  if (hit) jp = hit.nameJp;
 }
 if (!en && nk && g.byNameList.has(nk)) {
  const hit = g.byNameList.get(nk).find((x) => x.nameEn && /[a-zA-Z]/.test(x.nameEn));
  if (hit) en = hit.nameEn;
 }
 const isJp = isJapaneseOrigin(obj, ctx), owned = opts.owned !== undefined ? Boolean(opts.owned) : g.ownedKeySet.has(nk);
 return { jp: jp || rawJp || en, en: isJp ? '' : en, isJp, owned };
}

export function formatHorseName(horseOrName, opts = {}, ctx = APP) {
 const mode = opts.langMode || ctx.langMode || 'ps5', meta = getHorseNameMeta(horseOrName, opts, ctx);
 let primary = meta.jp, secondary = '';
 if (!meta.isJp && meta.en && mode !== 'jp') {
  if (opts.inPedigree) {
   if (mode === 'ps5') primary = meta.owned ? meta.jp : meta.en;
   else { primary = meta.jp; secondary = meta.en; }
  } else if (mode === 'ps5') {
   if (meta.owned) { primary = meta.jp; secondary = meta.en; }
   else primary = meta.en;
  } else {
   if (meta.owned) { primary = meta.jp; secondary = meta.en; }
   else { primary = meta.en; secondary = meta.jp; }
  }
 }
 const pk = normKey(primary);
 if (secondary && pk && pk === normKey(secondary)) secondary = '';
 return { primary, secondary, meta };
}

export function formatHorseNameHtml(horseOrName, opts = {}, ctx = APP) {
 const { primary, secondary, meta } = formatHorseName(horseOrName, opts, ctx);
 return renderRichHorseNameHtml(primary, secondary, meta, Object.assign({ showZhPhonetic: true }, opts));
}

export function renderPedigreeTreeHtml(h, ctx = APP, opts = {}) {
 const g = buildGraphIndex(ctx), p = g.resolvePed3(h), showGen4 = Boolean(opts.showGen4), treeId = opts.treeId || '';
 const node = (obj, isDam = false) => {
  if (!obj || (!obj.nameJp && !obj.nameEn)) return `<div class="ped-node unk ${isDam ? 'dam' : ''}"><span class="muted">不明</span></div>`;
  const sys = g.getSysOfHorse(obj), isSt = sys && (sys.sysType === 'ST' || sys.blocked);
  const fmt = formatHorseName(obj, { inPedigree: true }, ctx);
  const facs = Array.isArray(obj.factors) ? obj.factors : String(obj.factorsRaw || '').trim().split(/[\s,，]+/).filter(Boolean);
  const tagPills = [];
  if (sys) {
   if (sys.sysType === 'SP' || sys.sysType === 'ST') tagPills.push(`<span class="badge ${isSt ? 'b-st' : 'b-sp'}" style="font-size:9.5px;padding:0 4px">${sys.sysType}</span>`);
   if (sys.isRare) tagPills.push('<span class="badge b-rare-sys">零細</span>');
   const objKeys = [normKey(obj.nameJp), normKey(obj.nameEn)].filter(Boolean);
   const sysKeys = [normKey(sys.jp), normKey(String(sys.jp || '').replace(/系$/, '')), normKey(sys.key)].filter(Boolean);
   const isFounderSelf = objKeys.length > 0 && sysKeys.length > 0 && objKeys.some((ok) => sysKeys.some((sk) => ok === sk || g.namesMatchAlias(ok, sk)));
   if (isFounderSelf) tagPills.push(`<span class="badge b-gen" style="font-size:9.5px;padding:0 4px">始祖・${escHtml(sys.jp)}</span>`);
   else tagPills.push(`<span class="muted" style="font-size:10px">${escHtml(sys.jp)}</span>`);
  }
  facs.slice(0, 2).forEach((f) => tagPills.push(`<span class="ped-fac">${escHtml(f)}</span>`));
  return `<div class="ped-node ${isDam ? 'dam' : ''} ${isSt ? 'st' : ''}">
   <div><strong>${escHtml(fmt.primary)}</strong>${fmt.secondary ? ` <span class="muted" style="font-size:10px">${escHtml(fmt.secondary)}</span>` : ''}</div>
   ${tagPills.length ? `<div class="ped-tags">${tagPills.join('')}</div>` : ''}
  </div>`;
 };
 const g4Col = showGen4 ? `<div class="ped-col">${g.resolvePed4(p).map((o, idx) => node(o, idx % 2 === 1)).join('')}</div>` : '';
 const warnBadge = p.missingCount === 0
  ? '<span class="badge b-ok">✅ 3代14格完整</span>'
  : (p.missingGen2Count > 0 ? `<span class="badge b-warn">⚠️ 祖輩缺 ${p.missingGen2Count}/4 格（共缺 ${p.missingCount}/14）</span>` : `<span class="badge b-muted">ℹ️ 祖輩完整・4代缺 ${p.missingGen3Count}/8 格</span>`);
 return `<div class="ped-wrap">
  <div class="ped-hd">
   <span>🧬 PS5 血統樹（${showGen4 ? '4代' : '3代'}） ${warnBadge}</span>
   ${treeId ? `<button type="button" class="btn sm ped-toggle-g4" data-tid="${escHtml(treeId)}">${showGen4 ? '收合第4代' : '＋展開第4代'}</button>` : ''}
  </div>
  <div class="ped-grid ${showGen4 ? 'gen4' : ''}">
   <div class="ped-col">${node(p.f, false)}${node(p.m, true)}</div>
   <div class="ped-col">${node(p.ff, false)}${node(p.fm, true)}${node(p.mf, false)}${node(p.mm, true)}</div>
   <div class="ped-col">${p.g3Objs.map((o, idx) => node(o, idx % 2 === 1)).join('')}</div>
   ${g4Col}
  </div>
 </div>`;
}
