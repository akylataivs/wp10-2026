// WP10 2026 V6.0.8 — Pure Zero-DOM engine_pedigree.js (彩/金/銀馬SVG圖示+3代7格統計)
import { APP } from './api.js';
import { normKey, escHtml, FOREIGN_EN_FALLBACK, classifyMasterSource } from './engine_dict.js';
import { renderRichHorseNameHtml } from './engine_kana.js';
import {
 classifyPedigreeHorseTier, renderPedigreeHorseIconHtml,
 countPedigreeVitalityTiers, renderPedigreeTierSummaryHtml
} from './engine_breeding_extra.js';
export function getSchedParam(key, fallback, ctx = APP) {
 const r = (ctx.scheduleParams || []).find((p) => p.key === key);
 return (r && r.value !== '' && r.value !== undefined && r.value !== null) ? r.value : fallback;
}
const MUT_EV = new Set(['all', 'bootstrap', 'master', 'ranch', 'systems', 'ancestors']);
let _pedCache = null, _pedSig = null, _pedSeq = 0;
export function invalidatePedigreeCache() { _pedCache = null; _pedSig = null; }
const pedSig = (c) => {
 const m = c.master || [], e = c.extAncestors || [], r = c.ranch || [], s = c.systems || [], a = c.ancestors || [], sp = c.scheduleParams || [];
 return { m, e, r, s, a, sp, ml: m.length, el: e.length, rl: r.length, sl: s.length, al: a.length, spl: sp.length };
};
const sameSig = (x, y) => Boolean(x && y && x.m === y.m && x.e === y.e && x.r === y.r && x.s === y.s && x.a === y.a && x.sp === y.sp && x.ml === y.ml && x.el === y.el && x.rl === y.rl && x.sl === y.sl && x.al === y.al && x.spl === y.spl);
if (APP && typeof APP.onChange === 'function') APP.onChange((r) => { if (MUT_EV.has(r)) invalidatePedigreeCache(); });
const hasT = (v) => v !== undefined && v !== null && String(v).trim() !== '';
export function isClassicalFakeYear1930(o) {
 if (!o || Number(o.birthYear) !== 1930) return false;
 const s = String(o.id || '').trim(), n = Number(s);
 return /^X\d+$/.test(s) || (isFinite(n) && n > 21000) || (Array.isArray(o.sources) && o.sources.includes('外部祖先'));
}
const effY = (o) => (!o || isClassicalFakeYear1930(o)) ? 0 : ((Number(o.birthYear) || 0) > 1800 ? Number(o.birthYear) : 0);
function pedSlots(h) {
 if (!h) return 0;
 let c = (hasT(h.sireRaw) ? 1 : 0) + (hasT(h.damRaw) ? 1 : 0);
 if (Array.isArray(h.ped2)) for (let i = 0; i < 4; i++) if (hasT(h.ped2[i])) c++;
 if (Array.isArray(h.ped3)) for (let i = 0; i < 8; i++) if (hasT(h.ped3[i])) c++;
 return c;
}
function mergeArr(a0, b0, len) {
 const a = Array.isArray(a0) ? a0 : [], b = Array.isArray(b0) ? b0 : [], out = [];
 let any = false;
 for (let i = 0; i < len; i++) {
  const v = hasT(a[i]) ? String(a[i]).trim() : (hasT(b[i]) ? String(b[i]).trim() : '');
  if (v) any = true;
  out.push(v);
 }
 return any ? out : [];
}
function branchKey(o) {
 if (!o) return '';
 if (hasT(o.id)) return 'id:' + String(o.id);
 const nk = normKey(o.nameJp || o.nameEn);
 if (!nk) return '';
 const by = effY(o);
 return by > 1800 ? `nk:${nk}:${by}` : `nk:${nk}`;
}
export function isPlausibleParent(cand, childYear = 0, expectedSex = '', isEstYear = false) {
 if (!cand) return false;
 if (expectedSex && cand.sex && cand.sex !== expectedSex) return false;
 const cy = Number(childYear) || 0, py = effY(cand);
 if (cy > 1800 && py > 1800) {
  const d = cy - py, lo = isEstYear ? -3 : 3, hi = expectedSex === '牝' ? (isEstYear ? 35 : 30) : 40;
  if (d < lo || d > hi) return false;
 }
 return true;
}
export function buildGraphIndex(ctx = APP, forceRebuild = false) {
 const curSig = ctx === APP ? pedSig(ctx) : null;
 if (!forceRebuild && ctx === APP && _pedCache && sameSig(_pedSig, curSig)) return _pedCache;
 const sysByKey = new Map();
 (ctx.systems || []).forEach((s) => {
  const wp = Number(s.worldPct || 0), jp = Number(s.jpPct || 0), eu = Number(s.euPct || 0), us = Number(s.usPct || 0);
  const enr = Object.assign({}, s, {
   isWorld: s.kind === '世', isParent: s.kind === '世' || s.kind === '親',
   pctKnown: wp > 0 || jp > 0 || eu > 0 || us > 0,
   isRare: (wp > 0 && wp < 2.0) || /零細|滅亡/.test(String(s.status || ''))
  });
  [s.jp, s.key, String(s.jp || '').replace(/系$/, '')].forEach((k) => { const nk = normKey(k); if (nk) sysByKey.set(nk, enr); });
 });
 const byId = new Map(), byNameList = new Map(), enByJpKey = new Map();
 const jp2en = new Map(), en2jp = new Map(), masterPedByKey = new Map(), ownedKeySet = new Set();
 const regAl = (j, e) => {
  const jk = normKey(j), ek = normKey(e);
  if (!jk || !ek || jk === ek) return;
  if (!enByJpKey.has(jk) && /[a-zA-Z]/.test(String(e))) enByJpKey.set(jk, String(e).trim());
  if (!jp2en.has(jk)) jp2en.set(jk, ek);
  if (!en2jp.has(ek)) en2jp.set(ek, jk);
 };
 Object.entries(FOREIGN_EN_FALLBACK).forEach(([j, e]) => regAl(j, e));
 const getAliasKeys = (nk) => {
  if (!nk) return [];
  const ks = [nk], ek = jp2en.get(nk), jk = en2jp.get(nk);
  if (ek && !ks.includes(ek)) ks.push(ek);
  if (jk && !ks.includes(jk)) ks.push(jk);
  return ks;
 };
 const namesMatchAlias = (a, b) => {
  const ka = normKey(a), kb = normKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  const sA = new Set(getAliasKeys(ka));
  return getAliasKeys(kb).some((k) => sA.has(k));
 };
 const pushMap = (mp, nm, o) => { const nk = normKey(nm); if (!nk) return; let a = mp.get(nk); if (!a) { a = []; mp.set(nk, a); } a.push(o); };
 const pushH = (h, pri) => {
  const o = Object.assign({ _pri: pri }, h);
  if (hasT(h.id)) { const k = String(h.id), pv = byId.get(k); if (!pv || pri >= pv._pri) byId.set(k, o); }
  const jp = h.nameJp || h.jp || '', en = h.nameEn || h.en || '';
  if (jp && en && /[a-zA-Z]/.test(en)) regAl(jp, en);
  pushMap(byNameList, jp, o); pushMap(byNameList, en, o);
  return o;
 };
 const addBase = (h, pri) => { const o = pushH(h, pri); pushMap(masterPedByKey, o.nameJp, o); pushMap(masterPedByKey, o.nameEn, o); };
 (ctx.extAncestors || []).forEach((h) => addBase(h, 1));
 (ctx.master || []).forEach((h) => addBase(h, 2));
 const collectBase = (h, p2Only) => {
  const pk = new Set(), out = [], seen = new Set();
  [h.nameJp, h.nameEn, h.jp, h.en].forEach((nm) => getAliasKeys(normKey(nm)).forEach((k) => pk.add(k)));
  pk.forEach((k) => (masterPedByKey.get(k) || []).forEach((m) => { if ((!p2Only || m._pri === 2) && !seen.has(m)) { seen.add(m); out.push(m); } }));
  return out;
 };
 const nonStub = (x) => (classifyMasterSource(x).isRetireStub ? 0 : 1);
 const findBestBase = (h) => {
  if (!h || h._isFallback) return null;
  const cs = collectBase(h, false); if (!cs.length) return null;
  const by = effY(h), sex = h.sex || '';
  let pl = sex ? cs.filter((c) => !c.sex || c.sex === sex) : cs;
  if (!pl.length) return null;
  if (by > 1800) { pl = pl.filter((c) => !effY(c) || Math.abs(effY(c) - by) <= 2); if (!pl.length) return null; }
  else if (pl.length > 1) { const ys = pl.map(effY).filter((y) => y > 1800); if (ys.length > 1 && (Math.max(...ys) - Math.min(...ys)) > 5) return null; }
  return pl.sort((a, b) => (nonStub(b) - nonStub(a)) || (b._pri - a._pri) || (pedSlots(b) - pedSlots(a)))[0];
 };
 const lookupMasterExact = (h) => {
  if (!h || h._isFallback) return null;
  const cs = collectBase(h, true); if (!cs.length) return null;
  const sex = h.sex || '', by = effY(h);
  let pl = sex ? cs.filter((c) => !c.sex || c.sex === sex) : cs;
  if (!pl.length) return null;
  if (by > 1800) { pl = pl.filter((c) => { const y = effY(c); return y > 1800 && Math.abs(y - by) <= 1; }); if (!pl.length) return null; }
  else if (pl.length > 1) return null;
  return pl.sort((a, b) => (nonStub(b) - nonStub(a)) || (pedSlots(b) - pedSlots(a)))[0];
 };
 const mergePF = (hN0, hId, lN0, lId) => {
  const hN = hasT(hN0) ? String(hN0).trim() : '', lN = hasT(lN0) ? String(lN0).trim() : '';
  if (hN) {
   let idOut = hasT(hId) ? hId : undefined;
   if (idOut === undefined && lN && namesMatchAlias(hN, lN) && hasT(lId)) idOut = lId;
   return { n: hN, id: idOut };
  }
  return { n: lN, id: hasT(hId) ? hId : (hasT(lId) ? lId : undefined) };
 };
 const enrichPed = (h) => {
  if (!h || h._isFallback) return h;
  const m = findBestBase(h); if (!m || m === h) return h;
  const s = mergePF(h.sireRaw, h.sireId, m.sireRaw, m.sireId), d = mergePF(h.damRaw, h.damId, m.damRaw, m.damId);
  const mp2 = mergeArr(h.ped2, m.ped2, 4), mp3 = mergeArr(h.ped3, m.ped3, 8);
  return Object.assign({}, h, {
   nameEn: h.nameEn || m.nameEn || '', birthYear: Number(h.birthYear) || Number(m.birthYear) || 0,
   retireBreedYear: Number(h.retireBreedYear) || Number(m.retireBreedYear) || 0,
   sireRaw: s.n, sireId: s.id, damRaw: d.n, damId: d.id, ped2: mp2.length ? mp2 : h.ped2, ped3: mp3.length ? mp3 : h.ped3
  });
 };
 (ctx.ancestors || []).forEach((a) => pushH(enrichPed({
  nameJp: a.jp || a.en || '', nameEn: a.en || '', birthYear: Number(a.birthYear) || 0, sex: a.sex || '牡',
  sireRaw: a.sireRaw || '', damRaw: a.damRaw || '', root: a.root || '', shiftWarn: a.shiftWarn || '', note: a.note || ''
 }), 3));
 (ctx.ranch || []).forEach((r) => {
  pushH(enrichPed(r), 4);
  if (['在籍中', '現役中', '幼駒'].includes(r.ranchStatus)) { const nk = normKey(r.nameJp); if (nk) ownedKeySet.add(nk); }
 });
 const candsOf = (nm) => {
  const nk = normKey(nm); if (!nk) return [];
  const out = [], seen = new Set();
  getAliasKeys(nk).forEach((k) => (byNameList.get(k) || []).forEach((c) => { if (!seen.has(c)) { seen.add(c); out.push(c); } }));
  return out;
 };
 const strictlyLater = (nm, cy0, sex = '') => {
  const cy = Number(cy0) || 0; if (!hasT(nm) || cy <= 1800) return false;
  const dated = candsOf(nm).filter((c) => (!sex || !c.sex || c.sex === sex) && effY(c) > 1800);
  return dated.length > 0 && dated.every((c) => effY(c) > cy - 3);
 };
 const extVis = (pv, o) => {
  const nx = new Set(pv || []); if (!o) return nx;
  const bk = branchKey(o); if (bk) nx.add(bk);
  [o.nameJp, o.nameEn].forEach((nm) => getAliasKeys(normKey(nm)).forEach((k) => nx.add('nk:' + k)));
  return nx;
 };
 const lookupParent = (name, childYear = 0, parentId = null, expectedSex = '', opts = {}) => {
  const sk = opts && opts.selfKey ? opts.selfKey : '', isEst = Boolean(opts && opts.isEstYear);
  const hintS = opts && opts.hintSireName ? String(opts.hintSireName).trim() : '';
  const vis = opts && opts.visited instanceof Set ? opts.visited : null, cy = Number(childYear) || 0;
  const isCyc = (c) => {
   if (!c) return true;
   const ck = normKey(c.nameJp || c.nameEn);
   if (sk && ck && (ck === sk || namesMatchAlias(ck, sk))) return true;
   if (vis) { const bk = branchKey(c); if ((bk && vis.has(bk)) || (ck && getAliasKeys(ck).some((k) => vis.has('nk:' + k)))) return true; }
   return false;
  };
  if (hasT(parentId) && byId.has(String(parentId))) {
   const hit = byId.get(String(parentId));
   const ok = !hasT(name) || (hasT(hit.nameJp) && namesMatchAlias(name, hit.nameJp)) || (hasT(hit.nameEn) && namesMatchAlias(name, hit.nameEn));
   if (!isCyc(hit) && isPlausibleParent(hit, cy, expectedSex, isEst) && ok) return hit;
  }
  if (sk && hasT(name) && namesMatchAlias(name, sk)) return null;
  let pl = candsOf(name).filter((c) => !isCyc(c) && isPlausibleParent(c, cy, expectedSex, isEst));
  if (!pl.length) return null;
  if (cy > 1800 && pl.length > 1) {
   const hi = expectedSex === '牝' ? (isEst ? 32 : 26) : 35, lo = isEst ? -3 : 3;
   const ap = pl.filter((c) => { const py = effY(c); return py <= 1800 || (cy - py >= lo && cy - py <= hi); });
   if (ap.length) pl = ap;
  }
  const hSc = (c) => (hintS && c && hasT(c.sireRaw) && namesMatchAlias(c.sireRaw, hintS)) ? 1 : 0;
  const ageRk = (c) => { const py = effY(c); if (cy <= 1800 || py <= 1800) return 999; const d = cy - py; return (d >= 8 && d <= 14) ? 0 : (d < 8 ? 8 - d : d - 14); };
  const ageD = (c) => { const py = effY(c); return (cy > 1800 && py > 1800) ? Math.abs((cy - py) - 10) : 999; };
  return [...pl].sort((a, b) => {
   const hm = hSc(b) - hSc(a); if (hm !== 0) return hm;
   if (cy > 1800) {
    const dk = (effY(b) > 1800 ? 1 : 0) - (effY(a) > 1800 ? 1 : 0); if (dk !== 0) return dk;
    const ar = ageRk(a) - ageRk(b); if (ar !== 0) return ar;
   }
   return ((b._pri || 0) - (a._pri || 0)) || (ageD(a) - ageD(b)) || (pedSlots(b) - pedSlots(a)) || (effY(b) - effY(a));
  })[0];
 };
 const lookupHorse = (nOrO, hintY = 0) => {
  if (!nOrO) return null;
  if (typeof nOrO === 'object') return nOrO;
  const cs = candsOf(nOrO); if (!cs.length) return null;
  const st = [...cs].sort((a, b) => (b._pri - a._pri) || (pedSlots(b) - pedSlots(a)));
  return (hintY && st.find((c) => Math.abs(effY(c) - Number(hintY)) <= 1)) || st[0];
 };
 const lookupSysDirect = (nm) => { const nk = normKey(nm); if (!nk) return null; for (const k of getAliasKeys(nk)) if (sysByKey.has(k)) return sysByKey.get(k); return null; };
 const sysCache = new WeakMap();
 const getSysOfHorse = (hOrN, depth = 0, childY = 0, visited = null) => {
  if (!hOrN || depth > 18) return null;
  const canC = depth === 0 && !visited && typeof hOrN === 'object';
  if (canC && sysCache.has(hOrN)) return sysCache.get(hOrN);
  const save = (v) => { if (canC) sysCache.set(hOrN, v); return v; };
  const seen = visited ? new Set(visited) : new Set();
  const h = typeof hOrN === 'string' ? lookupParent(hOrN, childY, null, '牡', { visited: seen }) : hOrN;
  if (!h) return save((childY > 1800 && strictlyLater(hOrN, childY, '牡')) ? null : lookupSysDirect(hOrN));
  if (h._yearConflict) return save(null);
  const bk = branchKey(h), hnk = normKey(h.nameJp || h.nameEn);
  if ((bk && seen.has(bk)) || (hnk && seen.has('nk:' + hnk))) return save(null);
  const nSeen = extVis(seen, h);
  const dir = lookupSysDirect(h.nameJp) || lookupSysDirect(h.nameEn) || lookupSysDirect(h.root);
  if (dir) return save(dir);
  const eh = (h._isFallback || (h.ped2 && h.ped2.length)) ? h : enrichPed(h);
  const rY = effY(eh), curY = rY || Number(eh._estYear) || (childY > 1800 ? childY - 10 : 0);
  if (eh.sireId || eh.sireRaw) {
   const s = lookupParent(eh.sireRaw, curY, eh.sireId, '牡', { selfKey: hnk, visited: nSeen, isEstYear: !rY });
   if (s && s !== eh && s !== h) { const r = getSysOfHorse(s, depth + 1, curY, nSeen); if (r) return save(r); }
   if (eh.sireRaw && !(curY > 1800 && strictlyLater(eh.sireRaw, curY, '牡'))) { const sd = lookupSysDirect(eh.sireRaw); if (sd) return save(sd); }
  }
  if (Array.isArray(eh.ped2) && eh.ped2[0]) { const r2 = getSysOfHorse(eh.ped2[0], depth + 2, curY > 1800 ? curY - 10 : 0, nSeen); if (r2) return save(r2); }
  if (Array.isArray(eh.ped3) && eh.ped3[0]) { const r3 = getSysOfHorse(eh.ped3[0], depth + 3, curY > 1800 ? curY - 20 : 0, nSeen); if (r3) return save(r3); }
  return save(null);
 };
 const getParentSysName = (s) => (!s ? '不明' : ((s.isParent || !s.parentJp) ? (s.jp || s.key) : s.parentJp));
 const getShiftWarn = (hOrN, depth = 0, childY = 0, visited = null) => {
  if (!hOrN || depth > 5) return '';
  const seen = visited ? new Set(visited) : new Set();
  const h = typeof hOrN === 'string' ? lookupParent(hOrN, childY, null, '', { visited: seen }) : hOrN;
  if (!h || h._yearConflict) return '';
  const hnk = normKey(h.nameJp || h.nameEn);
  if (hnk && seen.has(hnk)) return '';
  if (hnk) seen.add(hnk);
  const by = effY(h) || Number(childY) || 0;
  if (hnk === 'sirgaylord' || hnk === 'サーゲイロード') return ((Number(childY) || by) > 0 && (Number(childY) || by) <= 1975) ? '✅ 1975前 Sir Gaylord 安全（無特性）' : '🔴 1976年末自動確立轉 ST（避開或預扣分）';
  return h.shiftWarn || (h.sireRaw ? getShiftWarn(h.sireRaw, depth + 1, by, seen) : '');
 };
 const nextY = (n, cY) => { const py = effY(n); return py > 1800 ? { estYear: py, isEstYear: false } : { estYear: (Number(cY) || 0) > 1800 ? Number(cY) - 10 : 0, isEstYear: true }; };
 const isCycNm = (nm, sk, vis) => { const k = normKey(nm); return !k || (sk && namesMatchAlias(nm, sk)) || Boolean(vis && getAliasKeys(k).some((ak) => vis.has('nk:' + ak))); };
 const resolveParentNode = (cN, cY, cEst, isS, fbNm, hintS, vis) => {
  if (cN && cN._yearConflict) return null;
  const sex = isS ? '牡' : '牝', sk = cN ? normKey(cN.nameJp || cN.nameEn) : '';
  const raw = cN ? (isS ? cN.sireRaw : cN.damRaw) : '', pid = cN ? (isS ? cN.sireId : cN.damId) : null;
  const opts = { selfKey: sk, isEstYear: cEst, hintSireName: hintS || '', visited: vis }, estP = cY > 1800 ? cY - 10 : 0;
  let res = (hasT(raw) || hasT(pid)) ? lookupParent(raw, cY, pid, sex, opts) : null;
  if (!res) {
   if (hasT(raw)) { const rc = String(raw).trim(); if (!isCycNm(rc, sk, vis)) res = { nameJp: rc, _isFallback: true, _estYear: estP }; }
   else if (hasT(fbNm)) { const fb = String(fbNm).trim(); if (!isCycNm(fb, sk, vis)) res = lookupParent(fb, cY, null, sex, opts) || { nameJp: fb, _isFallback: true, _estYear: estP, _fromPedFb: true }; }
  }
  if (!res) return null;
  const enr = res._isFallback ? res : enrichPed(res), rnk = normKey(enr.nameJp || enr.nameEn);
  return (sk && rnk && namesMatchAlias(rnk, sk)) ? null : enr;
 };
 const isolateBadPair = (sN, dN, cY) => {
  if (!sN || !dN || !sN._fromPedFb || !dN._fromPedFb || cY <= 1800) return false;
  if (strictlyLater(sN.nameJp, cY, '牡') && strictlyLater(dN.nameJp, cY, '牝')) { sN._yearConflict = true; dN._yearConflict = true; return true; }
  return false;
 };
 const attachSire = (nO, sO) => {
  if (!nO || !sO || nO._yearConflict || sO._yearConflict || hasT(nO.sireRaw) || hasT(nO.sireId)) return nO;
  const sNm = sO.nameJp || sO.nameEn || '';
  return (!sNm || namesMatchAlias(sNm, nO.nameJp || nO.nameEn)) ? nO : Object.assign({}, nO, { sireRaw: sNm, sireId: hasT(sO.id) ? sO.id : nO.sireId });
 };
 const ped3Cache = new WeakMap();
 const resolvePed3 = (rawH) => {
  if (rawH && typeof rawH === 'object' && ped3Cache.has(rawH)) return ped3Cache.get(rawH);
  const h = (rawH && rawH._isFallback) ? rawH : enrichPed(rawH || {}), hY = nextY(h, 0), rVis = extVis(null, h);
  const p2 = Array.isArray(h.ped2) ? h.ped2 : [], p3 = Array.isArray(h.ped3) ? h.ped3 : [];
  let f = resolveParentNode(h, hY.estYear, hY.isEstYear, true, '', p2[0] || '', rVis);
  let m = resolveParentNode(h, hY.estYear, hY.isEstYear, false, '', p2[2] || '', rVis);
  const fY = nextY(f, hY.estYear), mY = nextY(m, hY.estYear), fVis = extVis(rVis, f), mVis = extVis(rVis, m);
  const fP2 = f && Array.isArray(f.ped2) ? f.ped2 : [], mP2 = m && Array.isArray(m.ped2) ? m.ped2 : [];
  let ff = resolveParentNode(f, fY.estYear, fY.isEstYear, true, p2[0], fP2[0] || p3[0] || '', fVis);
  let fm = resolveParentNode(f, fY.estYear, fY.isEstYear, false, p2[1], fP2[2] || p3[2] || '', fVis);
  const fBad = isolateBadPair(ff, fm, fY.estYear);
  let mf = resolveParentNode(m, mY.estYear, mY.isEstYear, true, p2[2], mP2[0] || p3[4] || '', mVis);
  let mm = resolveParentNode(m, mY.estYear, mY.isEstYear, false, p2[3], mP2[2] || p3[6] || '', mVis);
  const mBad = isolateBadPair(mf, mm, mY.estYear);
  const g2 = [
   [ff, fY.estYear, fVis, fBad ? '' : (fP2[0] || p3[0]), fBad ? '' : (fP2[1] || p3[1])],
   [fm, fY.estYear, fVis, fBad ? '' : (fP2[2] || p3[2]), fBad ? '' : (fP2[3] || p3[3])],
   [mf, mY.estYear, mVis, mBad ? '' : (mP2[0] || p3[4]), mBad ? '' : (mP2[1] || p3[5])],
   [mm, mY.estYear, mVis, mBad ? '' : (mP2[2] || p3[6]), mBad ? '' : (mP2[3] || p3[7])]
  ];
  const g3Objs = [], g3Meta = [];
  g2.forEach(([n, pY, pv, fs, fd]) => {
   const y = nextY(n, pY), v = extVis(pv, n);
   const sN = resolveParentNode(n, y.estYear, y.isEstYear, true, fs, '', v);
   const dN = resolveParentNode(n, y.estYear, y.isEstYear, false, fd, '', v);
   isolateBadPair(sN, dN, y.estYear);
   g3Objs.push(sN, dN);
   g3Meta.push({ y: nextY(sN, y.estYear), v: extVis(v, sN) }, { y: nextY(dN, y.estYear), v: extVis(v, dN) });
  });
  ff = attachSire(ff, g3Objs[0]); fm = attachSire(fm, g3Objs[2]); mf = attachSire(mf, g3Objs[4]); mm = attachSire(mm, g3Objs[6]);
  f = attachSire(f, ff); m = attachSire(m, mf);
  const okN = (x) => Boolean(x && !x._yearConflict && (x.nameJp || x.nameEn));
  const g2F = [ff, fm, mf, mm], known = [f, m, ...g2F, ...g3Objs].filter(okN).length;
  const out = {
   f, m, ff, fm, mf, mm, g3Objs, g3: g3Objs.map((x) => (x && !x._yearConflict) ? (x.nameJp || x.nameEn || '') : ''),
   knownCount: known, missingCount: 14 - known, missingCoreCount: 6 - [f, m, ...g2F].filter(okN).length,
   missingGen2Count: 4 - g2F.filter(okN).length, missingGen3Count: 8 - g3Objs.filter(okN).length, _g3Meta: g3Meta
  };
  if (rawH && typeof rawH === 'object') ped3Cache.set(rawH, out);
  return out;
 };
 const resolveDamGen4Sire = (dPed) => {
  const mmm = dPed && Array.isArray(dPed.g3Objs) ? dPed.g3Objs[7] : null;
  if (!mmm || mmm._yearConflict) return null;
  const mI = (dPed._g3Meta && dPed._g3Meta[7]) || { y: nextY(mmm, 0), v: extVis(null, mmm) };
  return resolveParentNode(mmm, mI.y.estYear, mI.y.isEstYear, true, '', '', mI.v);
 };
 const expandGen = (arr, metaArr) => {
  const out = [], mOut = [];
  arr.forEach((o, i) => {
   const mI = (metaArr && metaArr[i]) || { y: nextY(o, 0), v: extVis(null, o) };
   const s = (o && !o._yearConflict) ? resolveParentNode(o, mI.y.estYear, mI.y.isEstYear, true, '', '', mI.v) : null;
   const d = (o && !o._yearConflict) ? resolveParentNode(o, mI.y.estYear, mI.y.isEstYear, false, '', '', mI.v) : null;
   out.push(s, d);
   mOut.push({ y: nextY(s, mI.y.estYear), v: extVis(mI.v, s) }, { y: nextY(d, mI.y.estYear), v: extVis(mI.v, d) });
  });
  out._meta = mOut;
  return out;
 };
 const resolvePed4 = (p3) => expandGen((p3 && Array.isArray(p3.g3Objs)) ? p3.g3Objs : [], p3 && p3._g3Meta);
 const resolvePed5 = (p4Or3) => { const p4 = Array.isArray(p4Or3) ? p4Or3 : resolvePed4(p4Or3); return expandGen(p4, p4._meta); };
 _pedSeq += 1;
 const graph = {
  sysByKey, byId, byNameList, enByJpKey, ownedKeySet, masterPedByKey,
  getAliasKeys, namesMatchAlias, lookupParent, lookupHorse, lookupMasterExact,
  getSysOfHorse, getParentSysName, getShiftWarn, resolvePed3, resolvePed4, resolvePed5,
  resolveDamGen4Sire, _buildSeq: _pedSeq
 };
 if (ctx === APP) { _pedCache = graph; _pedSig = curSig; }
 return graph;
}
function findCompatEn(obj, nk, g) {
 if (!nk || (obj && (String(obj.birthCountry || '').trim() === '日本' || String(obj.country || '').trim() === '日本'))) return '';
 const cs = (g.byNameList.get(nk) || []).filter((c) => c && c.nameEn && /[a-zA-Z]/.test(c.nameEn));
 const by = effY(obj), sex = obj && obj.sex ? obj.sex : '';
 if (cs.length) {
  if (by > 1800 || sex) {
   const hit = cs.find((c) => (!sex || !c.sex || c.sex === sex) && (!by || !effY(c) || Math.abs(effY(c) - by) <= 2));
   return hit ? String(hit.nameEn).trim() : '';
  }
  return String(cs[0].nameEn).trim();
 }
 return g.enByJpKey.get(nk) || '';
}
export function isJapaneseOrigin(horse, ctx = APP) {
 if (!horse) return false;
 if (typeof horse === 'string') {
  const s = horse.trim();
  if (/^[a-zA-Z0-9\s.'’\-]+$/.test(s)) return false;
  const g = buildGraphIndex(ctx), m = g.lookupHorse(s);
  return m ? isJapaneseOrigin(m, ctx) : !g.enByJpKey.has(normKey(s));
 }
 const nm = String(horse.nameJp || ''), pfx = String(getSchedParam('RANCH_PREFIX_MAIN', 'アキラ', ctx) || 'アキラ');
 if (nm.startsWith(pfx) || horse.editLocation === '自家架空' || /[\u3040-\u30ff\u4e00-\u9fafー]-?\d{2}$/.test(nm)) return true;
 if (horse.birthCountry) return String(horse.birthCountry).trim() === '日本';
 if (horse.country) return String(horse.country).trim() === '日本';
 if (Array.isArray(horse.sources) && horse.sources.includes('日本馬') && !horse.nameEn) return true;
 const g = buildGraphIndex(ctx);
 if (horse.nameEn && /[a-zA-Z]/.test(horse.nameEn)) return false;
 const nk = normKey(nm);
 if (findCompatEn(horse, nk, g)) return false;
 const by = effY(horse), hit = (g.masterPedByKey.get(nk) || []).find((m) => !by || Math.abs(effY(m) - by) <= 1);
 if (hit && hit.birthCountry) return String(hit.birthCountry).trim() === '日本';
 return /^[ぁ-んァ-ヶ一-龥]/.test(nm) && !horse.nameEn;
}
export function getHorseNameMeta(hOrN, opts = {}, ctx = APP) {
 const g = buildGraphIndex(ctx);
 const obj = typeof hOrN === 'string' ? (g.lookupHorse(hOrN) || { nameJp: hOrN }) : (hOrN || {});
 const rawJp = String(obj.nameJp || obj.jp || (typeof hOrN === 'string' ? hOrN : '')).trim();
 const isLat = rawJp && /^[a-zA-Z0-9\s.'’\-()]+$/.test(rawJp);
 let jp = isLat ? '' : rawJp, en = String(obj.nameEn || obj.en || (isLat ? rawJp : '')).trim();
 const nk = normKey(rawJp || en);
 if (!en && nk) en = findCompatEn(obj, nk, g);
 if (!jp && nk && g.byNameList.has(nk)) {
  const hit = g.byNameList.get(nk).find((x) => x.nameJp && !/^[a-zA-Z0-9\s.'’\-()]+$/.test(x.nameJp));
  if (hit) jp = hit.nameJp;
 }
 const isJp = isJapaneseOrigin(obj, ctx), owned = opts.owned !== undefined ? Boolean(opts.owned) : g.ownedKeySet.has(nk);
 return { jp: jp || rawJp || en, en: isJp ? '' : en, isJp, owned };
}
export function formatHorseName(hOrN, opts = {}, ctx = APP) {
 const mode = opts.langMode || ctx.langMode || 'ps5', meta = getHorseNameMeta(hOrN, opts, ctx);
 let primary = meta.jp, secondary = '';
 if (!meta.isJp && meta.en && mode !== 'jp') {
  if (opts.inPedigree) { if (mode === 'ps5') primary = meta.owned ? meta.jp : meta.en; else { primary = meta.jp; secondary = meta.en; } }
  else if (mode === 'ps5') { if (meta.owned) { primary = meta.jp; secondary = meta.en; } else primary = meta.en; }
  else { if (meta.owned) { primary = meta.jp; secondary = meta.en; } else { primary = meta.en; secondary = meta.jp; } }
 }
 const pk = normKey(primary);
 if (secondary && pk && pk === normKey(secondary)) secondary = '';
 return { primary, secondary, meta };
}
export function formatParentName(horse, isSire, opts = {}, ctx = APP) {
 if (!horse) return { primary: '-', secondary: '', meta: { jp: '-', en: '', isJp: true, owned: false } };
 const raw = isSire ? horse.sireRaw : horse.damRaw, pid = isSire ? horse.sireId : horse.damId;
 if (!hasT(raw) && !hasT(pid)) return { primary: '-', secondary: '', meta: { jp: '-', en: '', isJp: true, owned: false } };
 const g = buildGraphIndex(ctx), cy = effY(horse);
 const hit = g.lookupParent(raw, cy, pid, isSire ? '牡' : '牝', { selfKey: normKey(horse.nameJp || horse.nameEn) });
 return formatHorseName(hit || { nameJp: String(raw || '').trim(), sex: isSire ? '牡' : '牝', _estYear: cy > 1800 ? cy - 10 : 0, _isFallback: true }, opts, ctx);
}
export function formatHorseNameHtml(hOrN, opts = {}, ctx = APP) {
 const { primary, secondary, meta } = formatHorseName(hOrN, opts, ctx);
 return renderRichHorseNameHtml(primary, secondary, meta, Object.assign({ showZhPhonetic: true }, opts));
}
export function renderPedigreeTreeHtml(h, ctx = APP, opts = {}) {
 const g = buildGraphIndex(ctx), p = g.resolvePed3(h), g4 = Boolean(opts.showGen4), tid = opts.treeId || '', rY = effY(h);
 const tierSum = renderPedigreeTierSummaryHtml(countPedigreeVitalityTiers(p, g));
 const node = (o, isD = false, cY = 0) => {
  if (!o || (!o.nameJp && !o.nameEn)) return `<div class="ped-node unk ${isD ? 'dam' : ''}"><span class="muted">不明</span></div>`;
  if (o._yearConflict) return `<div class="ped-node unk ${isD ? 'dam' : ''}"><div><span class="muted">${escHtml(o.nameJp || o.nameEn)}</span></div><div class="ped-tags"><span class="badge b-danger" style="font-size:9.5px;padding:0 4px">⛔年代衝突已隔離</span></div></div>`;
  const sys = g.getSysOfHorse(o), isSt = sys && (sys.sysType === 'ST' || sys.blocked), fmt = formatHorseName(o, { inPedigree: true }, ctx);
  const tier = isD ? '' : classifyPedigreeHorseTier(o, g);
  const tierCls = tier === 'WORLD' ? 'tier-world' : (tier === 'GREAT' ? 'tier-great' : (tier === 'FAMOUS' ? 'tier-famous' : ''));
  const tierIco = tier ? renderPedigreeHorseIconHtml(tier) : '';
  const oY = effY(o), yrT = isClassicalFakeYear1930(o) ? ' <span class="muted" style="font-size:9.5px">(古典)</span>' : (oY > 1800 ? ` <span class="muted" style="font-size:9.5px">(${oY})</span>` : '');
  const facs = Array.isArray(o.factors) ? o.factors : String(o.factorsRaw || '').trim().split(/[\s,，]+/).filter(Boolean), ps = [];
  if (cY > 1800 && oY > 1800) { const df = cY - oY; if (df < 4 || df > 35) ps.push(`<span class="badge b-danger" style="font-size:9.5px;padding:0 4px" title="父子歲差 ${df} 歲">⚠️年代異常</span>`); }
  if (sys) {
   if (sys.sysType === 'SP' || sys.sysType === 'ST') ps.push(`<span class="badge ${isSt ? 'b-st' : 'b-sp'}" style="font-size:9.5px;padding:0 4px">${sys.sysType}</span>`);
   if (sys.isRare) ps.push('<span class="badge b-rare-sys">零細</span>');
   const oK = [normKey(o.nameJp), normKey(o.nameEn)].filter(Boolean), sK = [normKey(sys.jp), normKey(String(sys.jp || '').replace(/系$/, '')), normKey(sys.key)].filter(Boolean);
   if (oK.length && sK.length && oK.some((a) => sK.some((b) => a === b || g.namesMatchAlias(a, b)))) ps.push(`<span class="badge b-gen" style="font-size:9.5px;padding:0 4px">始祖・${escHtml(sys.jp)}</span>`);
   else ps.push(`<span class="muted" style="font-size:10px">${escHtml(sys.jp)}</span>`);
  }
  facs.slice(0, 2).forEach((f) => ps.push(`<span class="ped-fac">${escHtml(f)}</span>`));
  return `<div class="ped-node ${isD ? 'dam' : ''} ${isSt ? 'st' : ''} ${tierCls}"><div class="ped-nm-row">${tierIco}<strong>${escHtml(fmt.primary)}</strong>${fmt.secondary ? ` <span class="muted" style="font-size:10px">${escHtml(fmt.secondary)}</span>` : ''}${yrT}</div>${ps.length ? `<div class="ped-tags">${ps.join('')}</div>` : ''}</div>`;
 };
 const fy = effY(p.f), my = effY(p.m), g2Y = [effY(p.ff), effY(p.fm), effY(p.mf), effY(p.mm)];
 const g4Col = g4 ? `<div class="ped-col">${g.resolvePed4(p).map((o, i) => node(o, i % 2 === 1, effY(p.g3Objs[i >> 1]))).join('')}</div>` : '';
 const warn = p.missingCount === 0 ? '<span class="badge b-ok">✅ 3代14格完整</span>'
  : (p.missingGen2Count > 0 ? `<span class="badge b-warn">⚠️ 祖輩缺 ${p.missingGen2Count}/4 格（共缺 ${p.missingCount}/14）</span>` : `<span class="badge b-muted">ℹ️ 祖輩完整・4代缺 ${p.missingGen3Count}/8 格</span>`);
 return `<div class="ped-wrap"><div class="ped-hd"><span>🧬 PS5 血統樹（${g4 ? '4代' : '3代'}） ${warn} ${tierSum}</span>${tid ? `<button type="button" class="btn sm ped-toggle-g4" data-tid="${escHtml(tid)}">${g4 ? '收合第4代' : '＋展開第4代'}</button>` : ''}</div><div class="ped-grid ${g4 ? 'gen4' : ''}"><div class="ped-col">${node(p.f, false, rY)}${node(p.m, true, rY)}</div><div class="ped-col">${node(p.ff, false, fy)}${node(p.fm, true, fy)}${node(p.mf, false, my)}${node(p.mm, true, my)}</div><div class="ped-col">${p.g3Objs.map((o, i) => node(o, i % 2 === 1, g2Y[i >> 1])).join('')}</div>${g4Col}</div></div>`;
}
