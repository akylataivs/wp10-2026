/**
 * WP10 2026 V5.4.0 — Pure Zero-DOM Engine 1/4：engine_graph.js
 * 參數查詢、4 大稀有毛色 ＋ 真疾風黑毛組 ＋ 全 10 色毛色徽章、封殺遞迴屏蔽、
 * 始祖世代、小馬命名助手與三洲繁殖容量預測
 * （靜態字典已解耦至 engine_dict.js，共享血統圖譜已解耦至 engine_pedigree.js，並於此 100% re-export）
 */

import { APP } from './api.js';
import {
  normKey, escHtml, ALL_10_COATS, DARK_SHIPPU_COATS, LIGHT_INAZUMA_COATS,
  normalizeCoatName, getUmaTwName, renderUmaBadgeHtml,
  renderSpeakerBtnHtml, gojuonKey, compareGojuon, inferRegionFromCountry,
  classifyMasterSource, isAceHorse, toggleAceTagInNote, GOJUON_SEQ,
  COMMON_SKIP_PREFIXES, countPs5Chars, formatTemporaryFoalName,
  getHistoricalAlertsForYear, extractMasterHex7, renderHexStripHtml,
  parseBossRadarEntries, buildBossRadarNameSet, buildMasterHexPayload
} from './engine_dict.js';
import {
  getSchedParam, invalidatePedigreeCache, buildGraphIndex,
  isJapaneseOrigin, getHorseNameMeta, formatHorseName,
  formatHorseNameHtml, renderPedigreeTreeHtml
} from './engine_pedigree.js';

export {
  normKey, escHtml, ALL_10_COATS, DARK_SHIPPU_COATS, LIGHT_INAZUMA_COATS,
  normalizeCoatName, getUmaTwName, renderUmaBadgeHtml, renderSpeakerBtnHtml,
  gojuonKey, compareGojuon, inferRegionFromCountry, classifyMasterSource,
  isAceHorse, toggleAceTagInNote, countPs5Chars, formatTemporaryFoalName,
  getHistoricalAlertsForYear, extractMasterHex7, renderHexStripHtml,
  parseBossRadarEntries, buildBossRadarNameSet, buildMasterHexPayload,
  getSchedParam, invalidatePedigreeCache, buildGraphIndex,
  isJapaneseOrigin, getHorseNameMeta, formatHorseName,
  formatHorseNameHtml, renderPedigreeTreeHtml
};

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

let _bannedCache = null;
let _bannedSig = null;

export function invalidateGraph() {
  _bannedCache = null;
  _bannedSig = null;
  invalidatePedigreeCache();
}

function makeBannedSig(ctx) {
  const m = ctx.master || [], e = ctx.extAncestors || [], r = ctx.ranch || [], s = ctx.systems || [], a = ctx.ancestors || [], sp = ctx.scheduleParams || [];
  return { m, e, r, s, a, sp, ml: m.length, el: e.length, rl: r.length, sl: s.length, al: a.length, spl: sp.length };
}

function sameBannedSig(x, y) {
  return Boolean(
    x && y &&
    x.m === y.m && x.e === y.e && x.r === y.r && x.s === y.s && x.a === y.a && x.sp === y.sp &&
    x.ml === y.ml && x.el === y.el && x.rl === y.rl && x.sl === y.sl && x.al === y.al && x.spl === y.spl
  );
}

if (APP && typeof APP.onChange === 'function') {
  APP.onChange((reason) => {
    if (['all', 'bootstrap', 'master', 'ranch', 'systems', 'ancestors'].includes(reason)) {
      _bannedCache = null;
      _bannedSig = null;
    }
  });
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
  const curSig = (!customRoots && ctx === APP) ? makeBannedSig(ctx) : null;
  if (!customRoots && ctx === APP && _bannedCache && sameBannedSig(_bannedSig, curSig)) return _bannedCache;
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

  // 僅針對純遊戲名冊 ctx.master 遞迴屏蔽與統計，外部祖先零污染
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
  const seen = new Set();
  for (let gen = 0; gen <= 12; gen++) {
    const nk = normKey(cur.nameJp || cur.nameEn);
    if (nk === founder) return gen;
    if (nk && seen.has(nk)) return -1;
    if (nk) seen.add(nk);
    if (!cur.sireRaw && !cur.sireId) return -1;
    const next = g.lookupParent(cur.sireRaw, cur.birthYear, cur.sireId, '牡', { selfKey: nk });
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
