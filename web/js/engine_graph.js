/**
 * WP10 2026 V5.3.2 — Pure Zero-DOM Engine 1/3：engine_graph.js
 * 18 層血統圖譜（自動偵測主庫載入防空快取鎖死、01牧場繼承主庫ped2/ped3、次世代不斷鍊、雙向英日別名、ped3反掛父馬防UNK_）、
 * 4 大稀有毛色 ＋ 真疾風黑毛組 ＋ 全 10 色毛色徽章渲染、封殺遞迴屏蔽、始祖世代、命名助手、3/4 代血統樹
 * （靜態字典與無狀態輔助已解耦至 engine_dict.js 並於此完整 re-export，確保單檔 <= 38 KB）
 */

import { APP } from './api.js';
import {
  normKey, escHtml, ALL_10_COATS, DARK_SHIPPU_COATS, LIGHT_INAZUMA_COATS,
  normalizeCoatName, FOREIGN_EN_FALLBACK, getUmaTwName, renderUmaBadgeHtml,
  renderSpeakerBtnHtml, gojuonKey, compareGojuon, inferRegionFromCountry,
  classifyMasterSource, isAceHorse, toggleAceTagInNote, GOJUON_SEQ,
  COMMON_SKIP_PREFIXES, countPs5Chars, formatTemporaryFoalName,
  getHistoricalAlertsForYear, extractMasterHex7, renderHexStripHtml,
  parseBossRadarEntries, buildBossRadarNameSet, buildMasterHexPayload
} from './engine_dict.js';

export {
  normKey, escHtml, ALL_10_COATS, DARK_SHIPPU_COATS, LIGHT_INAZUMA_COATS,
  normalizeCoatName, getUmaTwName, renderUmaBadgeHtml, renderSpeakerBtnHtml,
  gojuonKey, compareGojuon, inferRegionFromCountry, classifyMasterSource,
  isAceHorse, toggleAceTagInNote, countPs5Chars, formatTemporaryFoalName,
  getHistoricalAlertsForYear, extractMasterHex7, renderHexStripHtml,
  parseBossRadarEntries, buildBossRadarNameSet, buildMasterHexPayload
};

export function getSchedParam(key, fallback, ctx = APP) {
  const row = (ctx.scheduleParams || []).find((p) => p.key === key);
  if (row && row.value !== '' && row.value !== undefined && row.value !== null) return row.value;
  return fallback;
}

export function getBreedParam(key, preset = 'presetA', fallback = 0, ctx = APP) {
  const row = (ctx.breedingParams || []).find((p) => p.key === key);
  if (!row) return fallback;
  const v = row[preset];
  return (v !== '' && v !== undefined && v !== null) ? v : fallback;
}

export function getOutcrossSiresList(ctx = APP) {
  const raw = String(getSchedParam('FUTURE_OUTCROSS_SIRES', '', ctx) || '');
  if (!raw) return [];
  return raw.split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean).map((entry) => {
    const m = entry.match(/^([^\(（]+)[\(（]?([^\)）]*)[\)）]?$/);
    const name = m ? m[1].trim() : entry;
    const parts = (m ? m[2].trim() : '').split('/').map((x) => x.trim());
    return { name, birthYear: parseInt(parts[0], 10) || 0, trait: parts[1] || 'SP', region: parts[2] || 'US', raw: entry };
  });
}

export function getRareCoatCatalog(ctx = APP) {
  return [
    { key: 'WHITE', name: '白毛', label: '🤍白毛', badgeCls: 'b-coat-white', bonus: Number(getSchedParam('COAT_BONUS_WHITE', 30, ctx)), dominant: true, dramaA: true, desc: '先天・全毛色最高・顯性遺傳・附帶 A 級ドラマ因子・真稲妻對象' },
    { key: 'FLAXEN_CHESTNUT', name: '尾花栗毛', label: '🌾尾花栗毛', badgeCls: 'b-coat-flaxen', bonus: Number(getSchedParam('COAT_BONUS_FLAXEN_CHESTNUT', 16, ctx)), dominant: false, dramaA: false, desc: '先天・尾花栗毛（自動辨識アホヌラ簡寫「尾栗」）' },
    { key: 'FLAXEN_LIVER', name: '尾花栃栗毛', label: '🍂尾花栃栗毛', badgeCls: 'b-coat-flaxen', bonus: Number(getSchedParam('COAT_BONUS_FLAXEN_LIVER', 16, ctx)), dominant: false, dramaA: false, desc: '先天・栃栗毛且鬃尾為尾花栗毛（含 サッカーボーイ 史實覆寫）' },
    { key: 'GRAY', name: '芦毛', label: '⚪芦毛', badgeCls: 'b-coat-gray', bonus: Number(getSchedParam('COAT_BONUS_GRAY', 8, ctx)), dominant: true, dramaA: false, desc: '先天・芦毛・顯性遺傳・真稲妻對象' }
  ];
}

export function parseCoatInfo(coatStr, ctx = APP, horseOrName = null) {
  const normalized = normalizeCoatName(coatStr, horseOrName);
  const cat = getRareCoatCatalog(ctx);
  if (!normalized) {
    return { raw: '', baseCoat: '', isDarkShippu: false, isLightInazuma: false, hits: [], maxBonus: 0, isRare: false, isDominant: false, hasDramaA: false };
  }
  const hits = cat.filter((c) => normalized === c.name);
  const isDarkShippu = DARK_SHIPPU_COATS.includes(normalized);
  const isLightInazuma = LIGHT_INAZUMA_COATS.includes(normalized);
  return {
    raw: String(coatStr || '').trim(),
    baseCoat: normalized,
    isDarkShippu,
    isLightInazuma,
    hits,
    maxBonus: hits.reduce((mx, c) => Math.max(mx, c.bonus), 0),
    isRare: hits.length > 0,
    isDominant: hits.some((c) => c.dominant),
    hasDramaA: hits.some((c) => c.dramaA)
  };
}

export function renderCoatBadgesHtml(coatStr, showNormal = true, ctx = APP, horseOrName = null) {
  const info = parseCoatInfo(coatStr, ctx, horseOrName);
  if (!info.baseCoat) return '';
  if (info.isRare) {
    return info.hits.map((c) => `<span class="badge ${c.badgeCls}" title="${escHtml(c.desc)}">${c.label} +${c.bonus}%</span>`).join(' ');
  }
  if (info.isDarkShippu) {
    return `<span class="badge b-coat-dark" title="真疾風配合對象（父母皆為青毛/青鹿毛/黒鹿毛且根性≥A・瞬発≤D+ 觸發 +12）">🌪️${escHtml(info.baseCoat)}</span>`;
  }
  return showNormal ? `<span class="badge b-coat-std" title="一般史實毛色">${escHtml(info.baseCoat)}</span>` : '';
}

export function evaluateCoatBreeding(sireCoat, damCoat, ctx = APP, sireObj = null, damObj = null) {
  const sc = parseCoatInfo(sireCoat, ctx, sireObj);
  const dc = parseCoatInfo(damCoat, ctx, damObj);
  const cat = getRareCoatCatalog(ctx);
  const bonusOf = (k) => (cat.find((x) => x.key === k) || { bonus: 0 }).bonus;
  const notes = [];
  let heatScore = 0;

  if (sc.hits.some((h) => h.key === 'WHITE') || dc.hits.some((h) => h.key === 'WHITE')) {
    const both = sc.hits.some((h) => h.key === 'WHITE') && dc.hits.some((h) => h.key === 'WHITE');
    heatScore += both ? 10 : 8;
    notes.push(`🤍白毛顯性遺傳（產駒必帶+${bonusOf('WHITE')}%與A級ドラマ${both ? '・雙白毛高機率' : ''}）`);
  }
  if (sc.hits.some((h) => h.key === 'FLAXEN_CHESTNUT' || h.key === 'FLAXEN_LIVER') || dc.hits.some((h) => h.key === 'FLAXEN_CHESTNUT' || h.key === 'FLAXEN_LIVER')) {
    const both = sc.hits.some((h) => h.key.startsWith('FLAXEN')) && dc.hits.some((h) => h.key.startsWith('FLAXEN'));
    heatScore += both ? 6 : 3;
    notes.push(`🌾尾花毛色（支援+${bonusOf('FLAXEN_CHESTNUT')}%${both ? '・雙尾花高繼承率' : ''}）`);
  }
  if (sc.hits.some((h) => h.key === 'GRAY') || dc.hits.some((h) => h.key === 'GRAY')) {
    heatScore += 2;
    notes.push(`⚪芦毛顯性遺傳（支援+${bonusOf('GRAY')}%）`);
  }
  if (sc.isDarkShippu && dc.isDarkShippu) {
    heatScore += 1;
  }
  return { heatScore, notes, hasRarePotential: heatScore > 0, sireCoatInfo: sc, damCoatInfo: dc };
}

let _graphCache = null;
let _graphSig = null;
let _bannedCache = null;
let _bannedSig = null;
export function invalidateGraph() { _graphCache = null; _graphSig = null; _bannedCache = null; _bannedSig = null; }

function makeGraphSig(ctx) {
  const m = ctx.master || [], r = ctx.ranch || [], s = ctx.systems || [], a = ctx.ancestors || [], sp = ctx.scheduleParams || [];
  return { m, r, s, a, sp, ml: m.length, rl: r.length, sl: s.length, al: a.length, spl: sp.length };
}
function sameGraphSig(x, y) {
  return Boolean(x && y && x.m === y.m && x.r === y.r && x.s === y.s && x.a === y.a && x.sp === y.sp && x.ml === y.ml && x.rl === y.rl && x.sl === y.sl && x.al === y.al && x.spl === y.spl);
}
if (APP && typeof APP.onChange === 'function') {
  APP.onChange((reason) => { if (['all', 'bootstrap', 'master', 'ranch', 'systems'].includes(reason)) invalidateGraph(); });
}

function countPedSlots(h) {
  if (!h) return 0;
  let c = 0;
  if (h.sireRaw) c += 1;
  if (h.damRaw) c += 1;
  if (Array.isArray(h.ped2)) h.ped2.slice(0, 4).forEach((x) => { if (x) c += 1; });
  if (Array.isArray(h.ped3)) h.ped3.slice(0, 8).forEach((x) => { if (x) c += 1; });
  return c;
}

function mergePedArray(primaryArr, fallbackArr, len) {
  const a = Array.isArray(primaryArr) ? primaryArr : [];
  const b = Array.isArray(fallbackArr) ? fallbackArr : [];
  const out = [];
  let anyVal = false;
  for (let i = 0; i < len; i++) {
    const v = (a[i] && String(a[i]).trim()) ? a[i] : ((b[i] && String(b[i]).trim()) ? b[i] : '');
    if (v) anyVal = true;
    out.push(v);
  }
  return anyVal ? out : [];
}

export function buildGraphIndex(ctx = APP, forceRebuild = false) {
  const curSig = ctx === APP ? makeGraphSig(ctx) : null;
  if (!forceRebuild && ctx === APP && _graphCache && sameGraphSig(_graphSig, curSig)) return _graphCache;

  const sysByKey = new Map();
  (ctx.systems || []).forEach((s) => {
    const enriched = Object.assign({}, s, {
      isWorld: s.kind === '世', isParent: s.kind === '世' || s.kind === '親',
      isRare: Number(s.worldPct || 0) > 0 && Number(s.worldPct || 0) < 2.0
    });
    [s.jp, s.key, String(s.jp || '').replace(/系$/, '')].forEach((k) => {
      const nk = normKey(k);
      if (nk) sysByKey.set(nk, enriched);
    });
  });

  const byId = new Map();
  const byNameList = new Map();
  const enByJpKey = new Map();
  const jpKeyToEnKey = new Map();
  const enKeyToJpKey = new Map();
  const masterPedByKey = new Map();
  const ownedKeySet = new Set();

  const registerBilingualAlias = (jpName, enName) => {
    const jk = normKey(jpName);
    const ek = normKey(enName);
    if (!jk || !ek || jk === ek) return;
    if (!enByJpKey.has(jk) && /[a-zA-Z]/.test(String(enName))) enByJpKey.set(jk, String(enName).trim());
    if (!jpKeyToEnKey.has(jk)) jpKeyToEnKey.set(jk, ek);
    if (!enKeyToJpKey.has(ek)) enKeyToJpKey.set(ek, jk);
  };

  Object.entries(FOREIGN_EN_FALLBACK).forEach(([jp, en]) => registerBilingualAlias(jp, en));

  const getAliasKeys = (nk) => {
    if (!nk) return [];
    const keys = [nk];
    const ek = jpKeyToEnKey.get(nk);
    if (ek && !keys.includes(ek)) keys.push(ek);
    const jk = enKeyToJpKey.get(nk);
    if (jk && !keys.includes(jk)) keys.push(jk);
    return keys;
  };

  const pushHorse = (h, pri) => {
    const obj = Object.assign({ _pri: pri }, h);
    if (h.id !== undefined && h.id !== null && String(h.id) !== '') byId.set(String(h.id), obj);
    const jp = h.nameJp || h.jp || '';
    const en = h.nameEn || h.en || '';
    if (jp && en && /[a-zA-Z]/.test(en)) registerBilingualAlias(jp, en);
    [jp, en].forEach((nm) => {
      const nk = normKey(nm);
      if (!nk) return;
      if (!byNameList.has(nk)) byNameList.set(nk, []);
      byNameList.get(nk).push(obj);
    });
    return obj;
  };

  // 1. 先載入主庫並建立主庫最佳血統快照表 (masterPedByKey)
  (ctx.master || []).forEach((h) => {
    const obj = pushHorse(h, 1);
    [h.nameJp, h.nameEn].forEach((nm) => {
      const nk = normKey(nm);
      if (!nk) return;
      if (!masterPedByKey.has(nk)) masterPedByKey.set(nk, []);
      masterPedByKey.get(nk).push(obj);
    });
  });

  // 2. 載入 03_古典始祖修正字典
  (ctx.ancestors || []).forEach((a) => pushHorse({
    nameJp: a.jp || a.en, nameEn: a.en, birthYear: Number(a.birthYear) || 0, sex: a.sex || '牡',
    sireRaw: a.sireRaw || '', damRaw: a.damRaw || '', root: a.root || '',
    shiftWarn: a.shiftWarn || '', note: a.note || ''
  }, 2));

  const findBestMasterMatch = (h) => {
    if (!h) return null;
    const probeKeys = new Set();
    [h.nameJp, h.nameEn].forEach((nm) => {
      const nk = normKey(nm);
      getAliasKeys(nk).forEach((k) => probeKeys.add(k));
    });
    const cands = [];
    const seen = new Set();
    probeKeys.forEach((k) => {
      (masterPedByKey.get(k) || []).forEach((m) => {
        if (!seen.has(m)) { seen.add(m); cands.push(m); }
      });
    });
    if (!cands.length) return null;
    const by = Number(h.birthYear) || 0;
    const sex = h.sex || '';
    let pool = sex ? cands.filter((c) => !c.sex || c.sex === sex) : cands;
    if (!pool.length) pool = cands;
    if (by > 1800) {
      const yrPool = pool.filter((c) => !Number(c.birthYear) || Math.abs(Number(c.birthYear) - by) <= 2);
      if (yrPool.length) pool = yrPool;
    }
    pool.sort((a, b) => countPedSlots(b) - countPedSlots(a));
    return pool[0];
  };

  const enrichWithMasterPed = (h) => {
    if (!h) return h;
    const m = findBestMasterMatch(h);
    if (!m || m === h) return h;
    const mergedP2 = mergePedArray(h.ped2, m.ped2, 4);
    const mergedP3 = mergePedArray(h.ped3, m.ped3, 8);
    return Object.assign({}, h, {
      nameEn: h.nameEn || m.nameEn || '',
      sireId: h.sireId !== undefined && h.sireId !== null ? h.sireId : m.sireId,
      damId: h.damId !== undefined && h.damId !== null ? h.damId : m.damId,
      sireRaw: h.sireRaw || m.sireRaw || '',
      damRaw: h.damRaw || m.damRaw || '',
      ped2: mergedP2.length ? mergedP2 : h.ped2,
      ped3: mergedP3.length ? mergedP3 : h.ped3
    });
  };

  // 3. 載入 01 牧場表：自動借用主庫 ped2/ped3/sireId/damId/nameEn，讓牧場馬與其次世代幼駒都不斷鍊！
  (ctx.ranch || []).forEach((r) => {
    const enrichedR = enrichWithMasterPed(r);
    pushHorse(enrichedR, 3);
    if (['在籍中', '現役中', '幼駒'].includes(r.ranchStatus)) {
      const nk = normKey(r.nameJp);
      if (nk) ownedKeySet.add(nk);
    }
  });

  const collectCandidates = (name) => {
    const nk = normKey(name);
    if (!nk) return [];
    const out = [];
    const seen = new Set();
    getAliasKeys(nk).forEach((k) => {
      (byNameList.get(k) || []).forEach((c) => {
        if (!seen.has(c)) { seen.add(c); out.push(c); }
      });
    });
    return out;
  };

  const lookupParent = (name, childYear = 0, parentId = null, expectedSex = '') => {
    if (parentId !== null && parentId !== undefined && byId.has(String(parentId))) return byId.get(String(parentId));
    const cands = collectCandidates(name);
    if (!cands.length) return null;
    if (cands.length === 1) return cands[0];

    const cy = Number(childYear) || 0;
    let pool = expectedSex ? cands.filter((c) => !c.sex || c.sex === expectedSex) : cands;
    if (!pool.length) pool = cands;

    if (cy > 1800) {
      const ageValid = pool.filter((c) => {
        const py = Number(c.birthYear) || 0;
        if (!py) return true;
        const diff = cy - py;
        return diff >= 3 && diff <= 35;
      });
      if (ageValid.length) pool = ageValid;
    }
    pool.sort((a, b) => (b._pri - a._pri) || (countPedSlots(b) - countPedSlots(a)) || ((Number(b.birthYear) || 0) - (Number(a.birthYear) || 0)));
    return pool[0];
  };

  const lookupHorse = (nameOrObj, hintYear = 0) => {
    if (!nameOrObj) return null;
    if (typeof nameOrObj === 'object') return nameOrObj;
    const cands = collectCandidates(nameOrObj);
    if (!cands.length) return null;
    if (hintYear) {
      const exact = cands.find((c) => Math.abs((Number(c.birthYear) || 0) - Number(hintYear)) <= 1);
      if (exact) return exact;
    }
    return [...cands].sort((a, b) => (b._pri - a._pri) || (countPedSlots(b) - countPedSlots(a)))[0];
  };

  const lookupSysDirect = (name) => {
    const nk = normKey(name);
    if (!nk) return null;
    for (const k of getAliasKeys(nk)) {
      if (sysByKey.has(k)) return sysByKey.get(k);
    }
    return null;
  };

  const getSysOfHorse = (horseOrName, depth = 0, childYear = 0) => {
    if (!horseOrName || depth > 18) return null;
    const h = typeof horseOrName === 'string' ? lookupParent(horseOrName, childYear, null, '牡') : horseOrName;
    if (!h) return lookupSysDirect(horseOrName);
    const direct = lookupSysDirect(h.nameJp) || lookupSysDirect(h.nameEn) || lookupSysDirect(h.root);
    if (direct) return direct;
    const eh = (h.ped2 && h.ped2.length) ? h : enrichWithMasterPed(h);
    if (eh.sireId || eh.sireRaw) {
      const sire = lookupParent(eh.sireRaw, eh.birthYear, eh.sireId, '牡');
      if (sire && sire !== eh && sire !== h) {
        const sRes = getSysOfHorse(sire, depth + 1, eh.birthYear);
        if (sRes) return sRes;
      }
      if (eh.sireRaw) {
        const sDirect = lookupSysDirect(eh.sireRaw);
        if (sDirect) return sDirect;
      }
    }
    if (Array.isArray(eh.ped2) && eh.ped2[0]) {
      const p2Res = getSysOfHorse(eh.ped2[0], depth + 2, eh.birthYear ? eh.birthYear - 8 : 0);
      if (p2Res) return p2Res;
    }
    if (Array.isArray(eh.ped3) && eh.ped3[0]) {
      const p3Res = getSysOfHorse(eh.ped3[0], depth + 3, eh.birthYear ? eh.birthYear - 16 : 0);
      if (p3Res) return p3Res;
    }
    return null;
  };

  const getParentSysName = (sysObj) => {
    if (!sysObj) return '不明';
    return (sysObj.isParent || !sysObj.parentJp) ? (sysObj.jp || sysObj.key) : sysObj.parentJp;
  };

  const getShiftWarn = (horseOrName, depth = 0, childYear = 0) => {
    if (!horseOrName || depth > 5) return '';
    const h = typeof horseOrName === 'string' ? lookupParent(horseOrName, childYear) : horseOrName;
    if (!h) return '';
    const by = Number(h.birthYear) || Number(childYear) || 0;
    const nk = normKey(h.nameJp || h.nameEn);
    if (nk === 'sirgaylord' || nk === 'サーゲイロード') {
      const evalYr = Number(childYear) || by;
      if (evalYr > 0 && evalYr <= 1975) return '✅ 1975前 Sir Gaylord 安全（無特性）';
      return '🔴 1976年末自動確立轉 ST（避開或預扣分）';
    }
    if (h.shiftWarn) return h.shiftWarn;
    if (h.sireRaw) { const sw = getShiftWarn(h.sireRaw, depth + 1, by); if (sw) return sw; }
    return '';
  };

  const resolvePed3 = (rawH) => {
    // V5.2.2：若傳入的是 01 牧場馬物件，先無損借用主庫 ped2/ped3/sireId/damId
    const h = enrichWithMasterPed(rawH || {});
    const by = Number(h.birthYear) || 0;
    const fRaw = lookupParent(h.sireRaw, by, h.sireId, '牡') || (h.sireRaw ? { nameJp: h.sireRaw } : null);
    const mRaw = lookupParent(h.damRaw, by, h.damId, '牝') || (h.damRaw ? { nameJp: h.damRaw } : null);
    let f = fRaw ? enrichWithMasterPed(fRaw) : null;
    let m = mRaw ? enrichWithMasterPed(mRaw) : null;

    const fBy = f ? (Number(f.birthYear) || (by ? by - 8 : 0)) : 0;
    const mBy = m ? (Number(m.birthYear) || (by ? by - 8 : 0)) : 0;
    const p2 = Array.isArray(h.ped2) ? h.ped2 : [];
    const p3 = Array.isArray(h.ped3) ? h.ped3 : [];
    const fP2 = f && Array.isArray(f.ped2) ? f.ped2 : [];
    const mP2 = m && Array.isArray(m.ped2) ? m.ped2 : [];

    const pick = (obj, fallbackName, cy, sex) => {
      const resolved = obj || (fallbackName ? (lookupParent(fallbackName, cy, null, sex) || { nameJp: fallbackName }) : null);
      return resolved ? enrichWithMasterPed(resolved) : null;
    };

    const pick2 = (par, isSire, p2Fb, cy) => {
      const sex = isSire ? '牡' : '牝';
      const raw = par ? (isSire ? par.sireRaw : par.damRaw) : '';
      const pid = par ? (isSire ? par.sireId : par.damId) : null;
      const direct = (raw || pid) ? lookupParent(raw, cy, pid, sex) : null;
      return pick(direct, p2Fb || raw, cy, sex);
    };
    let ff = pick2(f, true, p2[0], fBy);
    let fm = pick2(f, false, p2[1], fBy);
    let mf = pick2(m, true, p2[2], mBy);
    let mm = pick2(m, false, p2[3], mBy);

    const mkG3 = (par, isSire, fbFromParentPed2, fbFromP3) => {
      const cy = par ? (Number(par.birthYear) || 0) : 0;
      const raw = par ? (isSire ? par.sireRaw : par.damRaw) : '';
      const pid = par ? (isSire ? par.sireId : par.damId) : null;
      const directObj = (raw || pid) ? lookupParent(raw, cy, pid, isSire ? '牡' : '牝') : null;
      const fb = fbFromParentPed2 || fbFromP3 || raw || '';
      return pick(directObj, fb, cy, isSire ? '牡' : '牝');
    };

    // V5.2.2：第 4 代 (g3Objs) 同時支援由 f.ped2 / m.ped2 級聯繼承，徹底消除次世代幼駒斷鍊
    const g3Objs = [
      mkG3(ff, true, fP2[0], p3[0]), mkG3(ff, false, fP2[1], p3[1]),
      mkG3(fm, true, fP2[2], p3[2]), mkG3(fm, false, fP2[3], p3[3]),
      mkG3(mf, true, mP2[0], p3[4]), mkG3(mf, false, mP2[1], p3[5]),
      mkG3(mm, true, mP2[2], p3[6]), mkG3(mm, false, mP2[3], p3[7])
    ];

    // V5.2.2：若祖輩節點 (ff/fm/mf/mm) 僅來自 ped2 字串而缺 sireRaw，自動反掛對應 ped3 父馬讓 getSysOfHorse 正確溯源！
    const attachSireIfMissing = (nodeObj, sireObj) => {
      if (!nodeObj || !sireObj) return nodeObj;
      if (nodeObj.sireRaw || nodeObj.sireId) return nodeObj;
      const sName = sireObj.nameJp || sireObj.nameEn || '';
      if (!sName) return nodeObj;
      return Object.assign({}, nodeObj, { sireRaw: sName, sireId: sireObj.id !== undefined ? sireObj.id : nodeObj.sireId });
    };

    ff = attachSireIfMissing(ff, g3Objs[0]);
    fm = attachSireIfMissing(fm, g3Objs[2]);
    mf = attachSireIfMissing(mf, g3Objs[4]);
    mm = attachSireIfMissing(mm, g3Objs[6]);
    f = attachSireIfMissing(f, ff);
    m = attachSireIfMissing(m, mf);

    const hasName = (x) => Boolean(x && (x.nameJp || x.nameEn));
    const gen2Four = [ff, fm, mf, mm];
    const all14 = [f, m, ...gen2Four, ...g3Objs];
    const knownCount = all14.filter(hasName).length;
    const missingGen2Count = 4 - gen2Four.filter(hasName).length;
    const missingGen3Count = 8 - g3Objs.filter(hasName).length;
    const missingCoreCount = 6 - [f, m, ...gen2Four].filter(hasName).length;

    return {
      f, m, ff, fm, mf, mm, g3Objs,
      g3: g3Objs.map((x) => x ? (x.nameJp || x.nameEn || '') : ''),
      knownCount,
      missingCount: 14 - knownCount,
      missingCoreCount,
      missingGen2Count,
      missingGen3Count
    };
  };

  const resolvePed4 = (ped3) => {
    const out = [];
    (ped3.g3Objs || []).forEach((o) => {
      const cy = o ? (Number(o.birthYear) || 0) : 0;
      const s = o && (o.sireRaw || o.sireId) ? (lookupParent(o.sireRaw, cy, o.sireId, '牡') || { nameJp: o.sireRaw }) : null;
      const d = o && (o.damRaw || o.damId) ? (lookupParent(o.damRaw, cy, o.damId, '牝') || { nameJp: o.damRaw }) : null;
      out.push(s, d);
    });
    return out;
  };

  const graph = {
    sysByKey, byId, byNameList, enByJpKey, ownedKeySet, masterPedByKey,
    lookupParent, lookupHorse, getSysOfHorse, getParentSysName, getShiftWarn, resolvePed3, resolvePed4
  };
  if (ctx === APP) { _graphCache = graph; _graphSig = curSig; }
  return graph;
}

export function isJapaneseOrigin(horse, ctx = APP) {
  if (!horse) return false;
  if (typeof horse === 'string') {
    const s = horse.trim();
    if (/^[a-zA-Z0-9\s.'’\-]+$/.test(s)) return false;
    const g = buildGraphIndex(ctx);
    const m = g.lookupHorse(s);
    if (m) return isJapaneseOrigin(m, ctx);
    return !g.enByJpKey.has(normKey(s));
  }
  const nm = String(horse.nameJp || '');
  const prefix = String(getSchedParam('RANCH_PREFIX_MAIN', 'アキラ', ctx) || 'アキラ');
  if (nm.startsWith(prefix) || horse.editLocation === '自家架空' || /-\d{2}$/.test(nm)) return true;
  if (horse.birthCountry) return String(horse.birthCountry).trim() === '日本';
  if (horse.country) return String(horse.country).trim() === '日本';
  if (Array.isArray(horse.sources) && horse.sources.includes('日本馬') && !horse.nameEn) return true;
  const g = buildGraphIndex(ctx);
  if (horse.nameEn && /[a-zA-Z]/.test(horse.nameEn)) return false;
  if (g.enByJpKey.has(normKey(nm))) return false;
  const masterHit = (ctx.master || []).find((m) => normKey(m.nameJp) === normKey(nm) && (!horse.birthYear || Math.abs(Number(m.birthYear) - Number(horse.birthYear)) <= 1));
  if (masterHit && masterHit.birthCountry) return String(masterHit.birthCountry).trim() === '日本';
  return /^[ぁ-んァ-ヶ一-龥]/.test(nm) && !horse.nameEn;
}

export function getHorseNameMeta(horseOrName, opts = {}, ctx = APP) {
  const g = buildGraphIndex(ctx);
  const obj = typeof horseOrName === 'string' ? (g.lookupHorse(horseOrName) || { nameJp: horseOrName }) : (horseOrName || {});
  const rawJp = String(obj.nameJp || obj.jp || (typeof horseOrName === 'string' ? horseOrName : '')).trim();
  const isRawLatin = rawJp && /^[a-zA-Z0-9\s.'’\-()]+$/.test(rawJp);
  let jp = isRawLatin ? '' : rawJp;
  let en = String(obj.nameEn || obj.en || (isRawLatin ? rawJp : '')).trim();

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

  const isJp = isJapaneseOrigin(obj, ctx);
  const owned = opts.owned !== undefined ? Boolean(opts.owned) : g.ownedKeySet.has(nk);
  return { jp: jp || rawJp || en, en: isJp ? '' : en, isJp, owned };
}

export function formatHorseName(horseOrName, opts = {}, ctx = APP) {
  const mode = opts.langMode || ctx.langMode || 'ps5';
  const meta = getHorseNameMeta(horseOrName, opts, ctx);
  if (meta.isJp || !meta.en) return { primary: meta.jp, secondary: '', meta };
  if (mode === 'jp') return { primary: meta.jp, secondary: '', meta };
  if (opts.inPedigree) {
    if (mode === 'ps5') return { primary: meta.owned ? meta.jp : meta.en, secondary: '', meta };
    return { primary: meta.jp, secondary: meta.en, meta };
  }
  if (mode === 'ps5') {
    return meta.owned ? { primary: meta.jp, secondary: meta.en, meta } : { primary: meta.en, secondary: '', meta };
  }
  return meta.owned ? { primary: meta.jp, secondary: meta.en, meta } : { primary: meta.en, secondary: meta.jp, meta };
}

export function formatHorseNameHtml(horseOrName, opts = {}, ctx = APP) {
  const { primary, secondary, meta } = formatHorseName(horseOrName, opts, ctx);
  const sayTarget = meta.jp || primary;
  const tts = opts.withTts ? renderSpeakerBtnHtml(sayTarget) : '';
  const sub = secondary ? `<span class="name-sub">${escHtml(secondary)}</span>` : '';
  return `${escHtml(primary)}${tts}${sub}`;
}

export function getBannedRootList(ctx = APP) {
  const raw = String(getSchedParam('BANNED_HISTORICAL_HORSES', 'ノーザンテースト(1971)', ctx) || '');
  if (!raw.trim()) return [];
  return raw.split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean).map((entry) => {
    const m = entry.match(/^([^\(（]+)[\(（]?(\d{4})?[\)）]?$/);
    const name = m ? m[1].trim() : entry;
    const birthYear = m && m[2] ? parseInt(m[2], 10) : 0;
    return { raw: entry, name, birthYear, key: normKey(name) };
  });
}

export function buildBannedDescendantSet(ctx = APP, customRoots = null) {
  const curSig = (!customRoots && ctx === APP) ? makeGraphSig(ctx) : null;
  if (!customRoots && ctx === APP && _bannedCache && sameGraphSig(_bannedSig, curSig)) return _bannedCache;
  const roots = customRoots || getBannedRootList(ctx);
  const bannedKeys = new Set();
  const bannedIds = new Set();
  const g = buildGraphIndex(ctx);

  roots.forEach((r) => {
    const k = normKey(r.name || r);
    if (!k) return;
    bannedKeys.add(k);
    const hit = g.lookupHorse(r.name || r, r.birthYear || 0);
    if (hit) {
      if (hit.id) bannedIds.add(String(hit.id));
      if (hit.nameJp) bannedKeys.add(normKey(hit.nameJp));
      if (hit.nameEn) bannedKeys.add(normKey(hit.nameEn));
    }
    if (g.enByJpKey.has(k)) bannedKeys.add(normKey(g.enByJpKey.get(k)));
  });

  if (bannedKeys.size === 0) {
    const empty = { bannedKeys, bannedIds, count: 0, sTierCount: 0, whiteCount: 0 };
    if (!customRoots && ctx === APP) { _bannedCache = empty; _bannedSig = curSig; }
    return empty;
  }

  const master = ctx.master || [];
  let changed = true, loops = 0;
  while (changed && loops < 10) {
    changed = false; loops++;
    for (let i = 0; i < master.length; i++) {
      const h = master[i];
      const hk = normKey(h.nameJp || h.nameEn);
      if (bannedKeys.has(hk) || (h.id && bannedIds.has(String(h.id)))) continue;
      const parents = [h.sireRaw, h.damRaw, ...(Array.isArray(h.ped2) ? h.ped2 : []), ...(Array.isArray(h.ped3) ? h.ped3 : [])];
      const hitId = (h.sireId && bannedIds.has(String(h.sireId))) || (h.damId && bannedIds.has(String(h.damId)));
      const hitName = parents.some((p) => p && bannedKeys.has(normKey(p)));
      if (hitId || hitName) {
        if (hk) bannedKeys.add(hk);
        if (h.nameEn) bannedKeys.add(normKey(h.nameEn));
        if (h.id) bannedIds.add(String(h.id));
        changed = true;
      }
    }
  }

  let count = 0, sTierCount = 0, whiteCount = 0;
  master.forEach((h) => {
    const hk = normKey(h.nameJp || h.nameEn);
    if (bannedKeys.has(hk) || (h.id && bannedIds.has(String(h.id)))) {
      count++;
      if (h.tier === 'S' || Number(h.subOutput || 0) >= 8) sTierCount++;
      if (String(h.coat || '').includes('白毛')) whiteCount++;
    }
  });
  const res = { bannedKeys, bannedIds, count, sTierCount, whiteCount };
  if (!customRoots && ctx === APP) { _bannedCache = res; _bannedSig = curSig; }
  return res;
}

export function previewBanImpact(horse, ctx = APP) {
  const entry = horse.birthYear ? `${horse.nameJp}(${horse.birthYear})` : horse.nameJp;
  return buildBannedDescendantSet(ctx, [{ name: horse.nameJp, birthYear: horse.birthYear || 0, raw: entry }]);
}

export function calcFounderGeneration(horse, ctx = APP) {
  if (!horse) return -1;
  const founder = normKey(getSchedParam('ANCESTOR_FOUNDER_NAME', 'トキノミノル', ctx));
  if (!founder) return -1;
  const g = buildGraphIndex(ctx);
  let cur = horse;
  for (let gen = 0; gen <= 12; gen++) {
    const nk = normKey(cur.nameJp || cur.nameEn);
    if (nk === founder) return gen;
    if (!cur.sireRaw && !cur.sireId) return -1;
    const next = g.lookupParent(cur.sireRaw, cur.birthYear, cur.sireId, '牡');
    if (!next) {
      if (normKey(cur.sireRaw) === founder) return gen + 1;
      return -1;
    }
    cur = next;
  }
  return -1;
}

export function renderAceAndGenBadgesHtml(horse, ctx = APP) {
  const parts = [];
  if (isAceHorse(horse)) parts.push('<span class="badge b-ace">👑主力</span>');
  const gen = calcFounderGeneration(horse, ctx);
  if (gen === 0) parts.push('<span class="badge b-gen">始祖</span>');
  else if (gen > 0) parts.push(`<span class="badge b-gen">${gen}代</span>`);
  return parts.join(' ');
}

function toKatakana(str) {
  return String(str || '').trim()
    .replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/[^ァ-ヶー]/g, '');
}

function extractCoreKana(rawName, len, prefixToStrip = '', skipCommon = false) {
  let k = toKatakana(rawName);
  if (prefixToStrip && k.startsWith(prefixToStrip) && k.length > prefixToStrip.length + 1) {
    k = k.slice(prefixToStrip.length);
    const dashIdx = k.indexOf('ー');
    if (dashIdx >= 1 && k.length - dashIdx >= 3 && k.slice(0, dashIdx).length <= 3) {
      const after = k.slice(dashIdx + 1).replace(/ー/g, '');
      if (after.length >= 2) k = after;
    }
  }
  if (skipCommon) {
    for (const p of COMMON_SKIP_PREFIXES) {
      if (k.startsWith(p) && k.length >= p.length + 2) { k = k.slice(p.length); break; }
    }
  }
  let seg = [...k].slice(0, len).join('');
  if (seg.endsWith('ー') || seg.endsWith('ッ')) {
    const ext = [...k].slice(0, len + 1).join('');
    seg = (ext.length > seg.length && !ext.endsWith('ー') && !ext.endsWith('ッ'))
      ? ext
      : seg.replace(/[ーッ]+$/, '');
  }
  return seg || 'ホシ';
}

function joinNoDoubleBar(a, b) {
  const left = String(a || '').replace(/ー+$/, '');
  const right = String(b || '').replace(/^ー+/, '');
  return `${left}ー${right}`.replace(/ーー+/g, 'ー').replace(/ッー/g, 'ツー');
}

export function generateFoalNameSuggestions(sireRaw, damRaw, opts = {}, ctx = APP) {
  const prefix = toKatakana(getSchedParam('RANCH_PREFIX_MAIN', 'アキラ', ctx) || 'アキラ') || 'アキラ';
  const g = buildGraphIndex(ctx);
  const usedNames = new Set();
  (ctx.ranch || []).forEach((h) => usedNames.add(normKey(h.nameJp)));
  (ctx.master || []).forEach((h) => usedNames.add(normKey(h.nameJp)));

  const sireObj = g.lookupHorse(sireRaw) || { nameJp: sireRaw };
  const gen = calcFounderGeneration(sireObj, ctx);
  const isMainline = opts.forceMainline !== undefined
    ? Boolean(opts.forceMainline)
    : (gen >= 0 || toKatakana(sireRaw).startsWith(prefix));

  const customTail = toKatakana(opts.customTail || '').slice(0, 2);
  const pickUnused = (base, addSuffixAlways = false) => {
    const cleanBase = [...base].slice(0, 9).join('');
    if (!addSuffixAlways && !usedNames.has(normKey(cleanBase)) && countPs5Chars(cleanBase) <= 9) return cleanBase;
    const stem = [...cleanBase].slice(0, 8).join('');
    for (const ch of GOJUON_SEQ) {
      const cand = stem + ch;
      if (!usedNames.has(normKey(cand)) && countPs5Chars(cand) <= 9) return cand;
    }
    return cleanBase;
  };

  const results = [];
  if (isMainline) {
    const sCore = extractCoreKana(sireRaw, 2, prefix, false);
    const dCore = extractCoreKana(damRaw, 2, '', false);
    const base1 = `${prefix}${joinNoDoubleBar(sCore, dCore)}`;
    const primary = pickUnused(base1, true);
    results.push({ label: '👑 主線標準 (五十音序)', name: primary, len: countPs5Chars(primary) });
    if (countPs5Chars(base1) <= 9 && !usedNames.has(normKey(base1))) {
      results.push({ label: '👑 主線精簡 (8字首胎)', name: base1, len: countPs5Chars(base1) });
    }
    const dAlt = extractCoreKana(damRaw, 2, '', true);
    if (dAlt !== dCore) {
      const altBase = `${prefix}${joinNoDoubleBar(sCore, dAlt)}`;
      const altName = pickUnused(altBase, true);
      results.push({ label: '✨ 避撞母馬前綴備選', name: altName, len: countPs5Chars(altName) });
    }
  } else {
    const sCore = extractCoreKana(sireRaw, 3, '', false);
    const dCore = extractCoreKana(damRaw, 2, '', false);
    const mid = joinNoDoubleBar(sCore, dCore);
    if (customTail) {
      const custom = [...joinNoDoubleBar(mid, customTail)].slice(0, 9).join('');
      results.push({ label: '🔥 異質自訂尾字', name: custom, len: countPs5Chars(custom) });
    }
    const auto1 = pickUnused(joinNoDoubleBar(mid, ''), true);
    results.push({ label: '🔥 異質標準 (父ー母ー序)', name: auto1, len: countPs5Chars(auto1) });
    const dAlt = extractCoreKana(damRaw, 3, '', true);
    const alt = pickUnused(joinNoDoubleBar(extractCoreKana(sireRaw, 2, '', false), dAlt) + 'ー', true);
    results.push({ label: '✨ 異質避撞備選', name: alt, len: countPs5Chars(alt) });
  }
  return { isMainline, prefix, suggestions: results, isDuplicate: (nm) => usedNames.has(normKey(nm)) };
}

export function calcBroodmareCapacityForecast(ctx = APP) {
  const yr = Number(ctx.gameYear) || 1972;
  const caps = {
    JP: Number(getSchedParam('BROOD_CAP_JP', 25, ctx)) || 25,
    US: Number(getSchedParam('BROOD_CAP_US', 15, ctx)) || 15,
    EU: Number(getSchedParam('BROOD_CAP_EU', 15, ctx)) || 15
  };
  const used = { JP: 0, US: 0, EU: 0 };
  const ownLine = { JP: 0, US: 0, EU: 0 };
  const forecast = { JP: [0, 0, 0], US: [0, 0, 0], EU: [0, 0, 0] };
  const g = buildGraphIndex(ctx);

  (ctx.ranch || []).forEach((h) => {
    if (h.sex !== '牝' || h.ranchStatus !== '在籍中') return;
    const reg = (h.region === 'US' || h.region === 'EU') ? h.region : 'JP';
    used[reg]++;
    if (calcFounderGeneration(h, ctx) >= 0) ownLine[reg]++;
    const m = g.lookupHorse(h.nameJp, h.birthYear);
    const retYr = (m && Number(m.retireBreedYear)) ? Number(m.retireBreedYear) : (Number(h.birthYear || yr) + 20);
    const diff = retYr - yr;
    if (diff >= 0 && diff <= 2) forecast[reg][diff]++;
  });

  return { caps, used, ownLine, forecast, totalCap: caps.JP + caps.US + caps.EU, totalUsed: used.JP + used.US + used.EU, years: [yr, yr + 1, yr + 2] };
}

export function renderPedigreeTreeHtml(h, ctx = APP, opts = {}) {
  const g = buildGraphIndex(ctx);
  const p = g.resolvePed3(h);
  const showGen4 = Boolean(opts.showGen4);
  const treeId = opts.treeId || '';

  const node = (obj, isDam = false) => {
    if (!obj || (!obj.nameJp && !obj.nameEn)) {
      return `<div class="ped-node unk ${isDam ? 'dam' : ''}"><span class="muted">不明</span></div>`;
    }
    const sys = g.getSysOfHorse(obj);
    const isSt = sys && (sys.sysType === 'ST' || sys.blocked);
    const fmt = formatHorseName(obj, { inPedigree: true }, ctx);
    const facs = Array.isArray(obj.factors) ? obj.factors : String(obj.factorsRaw || '').trim().split(/[\s,，]+/).filter(Boolean);
    const tagPills = [];
    if (sys) {
      if (sys.sysType === 'SP' || sys.sysType === 'ST') tagPills.push(`<span class="badge ${isSt ? 'b-st' : 'b-sp'}" style="font-size:9.5px;padding:0 4px">${sys.sysType}</span>`);
      if (sys.isRare) tagPills.push('<span class="badge b-rare-sys">零細</span>');
      if (normKey(sys.jp) !== normKey(obj.nameJp) && normKey(sys.key) !== normKey(obj.nameEn)) {
        tagPills.push(`<span class="muted" style="font-size:10px">${escHtml(sys.jp)}</span>`);
      }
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
    : (p.missingGen2Count > 0
      ? `<span class="badge b-warn">⚠️ 祖輩缺 ${p.missingGen2Count}/4 格（共缺 ${p.missingCount}/14）</span>`
      : `<span class="badge b-muted">ℹ️ 祖輩完整・4代缺 ${p.missingGen3Count}/8 格</span>`);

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
