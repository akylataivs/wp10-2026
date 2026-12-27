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
  stripFoalYearForTts, tokenizeKanaMoras, kanaToZhPhonetic, toZhPhonetic,
  renderRichHorseNameHtml, GOJUON_SECTIONS
} from './engine_kana.js';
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
  formatHorseNameHtml, renderPedigreeTreeHtml,
  stripFoalYearForTts, tokenizeKanaMoras, kanaToZhPhonetic, toZhPhonetic,
  renderRichHorseNameHtml, GOJUON_SECTIONS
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

const BAN_PH_RE = /^[-—–?？不明,\s]+$/;
const normId = (v) => (v == null ? '' : String(v).trim());
function safeBanKey(raw) {
  const s = raw == null ? '' : String(raw).trim();
  return (!s || BAN_PH_RE.test(s)) ? '' : normKey(s);
}

export function isHorseBanned(h, banDesc) {
  if (!h || !banDesc) return false;
  const idStr = normId(h.id);
  if (idStr && banDesc.scannedIds && banDesc.scannedIds.has(idStr)) return Boolean(banDesc.bannedIds && banDesc.bannedIds.has(idStr));
  const k1 = safeBanKey(h.nameJp), k2 = safeBanKey(h.nameEn);
  const keys = k1 ? (k2 && k2 !== k1 ? [k1, k2] : [k1]) : (k2 ? [k2] : []);
  if (!keys.length) return false;
  const by = Number(h.birthYear) || 0;
  if (by > 1800) {
    if (!banDesc.bannedKeyYears) return false;
    return keys.some((k) => { const ys = banDesc.bannedKeyYears.get(k); if (!ys) return false; for (const y of ys) if (Math.abs(by - y) <= 1) return true; return false; });
  }
  return Boolean(banDesc.bannedKeys && keys.some((k) => banDesc.bannedKeys.has(k)));
}

export function buildBannedDescendantSet(ctx = APP, customRoots = null) {
  const curSig = (!customRoots && ctx === APP) ? makeBannedSig(ctx) : null;
  if (!customRoots && ctx === APP && _bannedCache && sameBannedSig(_bannedSig, curSig)) return _bannedCache;
  const roots = customRoots || getBannedRootList(ctx);
  const bannedKeys = new Set(), bannedIds = new Set(), scannedIds = new Set();
  const bannedIdYear = new Map(), bannedKeyMinYear = new Map(), bannedKeyYears = new Map();
  const g = buildGraphIndex(ctx), master = ctx.master || [], scanPool = [...master, ...(ctx.extAncestors || [])];
  for (let i = 0; i < scanPool.length; i++) { const id = normId(scanPool[i] && scanPool[i].id); if (id) scannedIds.add(id); }

  const getAl = (k) => (typeof g.getAliasKeys === 'function' ? g.getAliasKeys(k) : (k ? [k] : []));
  const regKey = (k, y) => {
    if (!k) return;
    bannedKeys.add(k);
    if (y > 1800) {
      const p = bannedKeyMinYear.get(k); if (p === undefined || y < p) bannedKeyMinYear.set(k, y);
      let ys = bannedKeyYears.get(k); if (!ys) { ys = new Set(); bannedKeyYears.set(k, ys); } ys.add(y);
    }
  };
  const regEnt = (idVal, names, effY) => {
    const y = Number(effY) > 1800 ? Number(effY) : 0, id = normId(idVal);
    if (id) { bannedIds.add(id); if (y > 1800) { const p = bannedIdYear.get(id); if (p === undefined || y < p) bannedIdYear.set(id, y); } }
    names.forEach((nm) => { const k = safeBanKey(nm); if (k) getAl(k).forEach((ak) => regKey(ak, y)); });
  };

  roots.forEach((r) => {
    const rn = typeof r === 'string' ? r : ((r && (r.name || r.raw)) || ''), rk = safeBanKey(rn);
    if (!rk) return;
    const ry = (r && Number(r.birthYear)) || 0, matched = [], seen = new Set();
    getAl(rk).forEach((ak) => (g.byNameList.get(ak) || []).forEach((c) => {
      if (seen.has(c)) return; seen.add(c);
      const cy = Number(c.birthYear) || 0;
      if (ry > 1800 ? (cy > 1800 && Math.abs(cy - ry) <= 1) : true) matched.push(c);
    }));
    if (matched.length) matched.forEach((hit) => regEnt(hit.id, [rn, hit.nameJp, hit.nameEn], Number(hit.birthYear) > 1800 ? Number(hit.birthYear) : (ry > 1800 ? ry : 0)));
    else regEnt(null, [rn], ry > 1800 ? ry : 0);
  });

  const res = { bannedKeys, bannedIds, scannedIds, bannedIdYear, bannedKeyMinYear, bannedKeyYears, count: 0, sTierCount: 0, whiteCount: 0 };
  if (!bannedKeys.size && !bannedIds.size) { if (!customRoots && ctx === APP) { _bannedCache = res; _bannedSig = curSig; } return res; }

  const marked = new Set();
  for (let i = 0; i < scanPool.length; i++) { const id = normId(scanPool[i] && scanPool[i].id); if (id && bannedIds.has(id)) marked.add(i); }
  const hitTier = (raw, cy, lo, hi) => {
    if (cy <= 1800) return false;
    const pk = safeBanKey(raw); if (!pk) return false;
    for (const ak of getAl(pk)) {
      const ys = bannedKeyYears.get(ak);
      if (ys && ys.size) { for (const y of ys) { const d = cy - y; if (d >= lo && d <= hi) return true; } }
      else { const my = bannedKeyMinYear.get(ak); if (my > 1800 && (cy - my) >= lo && (cy - my) <= hi) return true; }
    }
    return false;
  };

  let changed = true, loops = 0;
  while (changed && loops < 10) {
    changed = false; loops++;
    for (let i = 0; i < scanPool.length; i++) {
      if (marked.has(i)) continue;
      const h = scanPool[i]; if (!h) continue;
      const id = normId(h.id); if (id && bannedIds.has(id)) { marked.add(i); continue; }
      const cy = Number(h.birthYear) || 0;
      let hit = false, estY = 0;
      for (const pid of [h.sireId, h.damId]) {
        const ps = normId(pid); if (!ps || !bannedIds.has(ps)) continue;
        const py = bannedIdYear.get(ps) || 0;
        if (cy > 1800 && py > 1800) { if (cy >= py + 3) { hit = true; estY = cy; break; } }
        else { hit = true; estY = py > 1800 ? (py + 3) : (cy > 1800 ? cy : 0); break; }
      }
      if (!hit && cy > 1800) {
        if (hitTier(h.sireRaw, cy, 3, 40) || hitTier(h.damRaw, cy, 3, 40) ||
            (Array.isArray(h.ped2) && h.ped2.some((p) => hitTier(p, cy, 6, 80))) ||
            (Array.isArray(h.ped3) && h.ped3.some((p) => hitTier(p, cy, 9, 120)))) { hit = true; estY = cy; }
      }
      if (hit) { marked.add(i); regEnt(h.id, [h.nameJp, h.nameEn], cy > 1800 ? cy : estY); changed = true; }
    }
  }

  master.forEach((h) => {
    const src = classifyMasterSource(h);
    if (src.isExternalAncestor || src.isRetireStub) return;
    if (isHorseBanned(h, res)) {
      res.count++;
      if (h.tier === 'S' || Number(h.subOutput || 0) >= 8) res.sTierCount++;
      if (String(h.coat || '').includes('白毛')) res.whiteCount++;
    }
  });
  if (!customRoots && ctx === APP) { _bannedCache = res; _bannedSig = curSig; }
  return res;
}

export function previewBanImpact(horse, ctx = APP) {
  const nm = (horse && (horse.nameJp || horse.nameEn)) || '';
  const entry = horse && horse.birthYear ? `${nm}(${horse.birthYear})` : nm;
  return buildBannedDescendantSet(ctx, [{ name: nm, birthYear: (horse && horse.birthYear) || 0, raw: entry }]);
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
const GAS03_1968_RULES = [
  [['northerndancer','ノーザンダンサー'],'SP','LOCKED_SP','1968自動確立SP'],
  [['millreef','ミルリーフ'],'SP','LOCKED_SP','1968確立SP(勿手動確立Never Bend)'],
  [['redgod','レッドゴッド'],'SP','LOCKED_SP','1968保SP'],
  [['neverbend','ネヴァーベンド'],'ST','BAN_ST','禁手動確立否則轉ST'],
  [['sirgaylord','サーゲイロード'],'ST','AUTO_ST','1976年末自動轉ST'],
  [['danehill','デインヒル'],'ST','AUTO_ST','2002自動轉ST(承Ribot)'],
  [['sadlerswells','サドラーズウェルズ'],'ST/SP','CONDITIONAL','1997轉ST(救Bold Reason可SP)'],
  [['galileo','ガリレオ'],'ST/SP','CONDITIONAL','2014隨父連動']
];
const SUBLINE_1968_OVERRIDE = [
  [['halo','ヘイロー'],'SP','LOCKED_SP','1968副線覆寫SP'],
  [['secretariat','セクレタリアト'],'SP','LOCKED_SP','1968副線覆寫SP']
];
function matchRuleTbl(ks, tb) { for (const [a,t,st,n] of tb) if (a.some((k)=>ks.includes(k))) return {t,st,n}; return null; }
function mkTr(cur, sNm, t, st, cert, reason) {
  const c = `現況${cur}`, mp = {
    ESTABLISHED: [t==='SP'?'b-sp':(t==='ST'?'b-st':'b-muted'), t==='SP'?'已確立⚡SP':(t==='ST'?'已確立🔴ST':'已確立⚪無')],
    LOCKED_SP: ['b-sp', `${c}➜確立⚡SP`], BAN_ST: ['b-danger', `${c}➜禁確立🔴ST`],
    AUTO_ST: ['b-st', `${c}➜轉🔴ST`], CONDITIONAL: ['b-warn', `${c}➜⚠️條件可變`],
    EST_SP: ['b-sp', `${c}➜推估⚡SP`], EST_ST: ['b-st', `${c}➜推估🔴ST`],
    EST_NONE: ['b-muted', `${c}➜推估⚪無`], LOCKED_NONE: ['b-muted', `${c}➜確立⚪無`]
  };
  const [badgeCls, label] = mp[st] || ['b-muted', `${c}➜確立⚪無`];
  return { currentType: cur, currentSysName: sNm, targetType: t, status: st, certainty: cert, badgeCls, label, reason };
}
export function predictEstablishTrait(horseOrObj, ctx = APP) {
  const g = buildGraphIndex(ctx), raw = typeof horseOrObj === 'string' ? { nameJp: horseOrObj } : (horseOrObj || {});
  const nm = raw.nameJp || raw.nameEn || raw.name || '', base = nm ? (g.lookupHorse(nm, Number(raw.birthYear || 0)) || {}) : {};
  const m = Object.assign({}, base, raw, {
    nameJp: raw.nameJp || base.nameJp || raw.name || '', nameEn: raw.nameEn || base.nameEn || '',
    sireRaw: raw.sireRaw || base.sireRaw || '', damRaw: raw.damRaw || base.damRaw || '',
    factors: (Array.isArray(raw.factors) && raw.factors.length) ? raw.factors : base.factors,
    factorsRaw: raw.factorsRaw || base.factorsRaw || '', establishTrait: raw.establishTrait || base.establishTrait || ''
  });
  const ks = [normKey(m.nameJp), normKey(m.nameEn)].filter(Boolean), cs = g.getSysOfHorse(m);
  const cur = cs ? (cs.sysType || '無') : '無', sNm = cs ? (cs.jp || cs.key || '不明') : '不明';
  for (const k of ks) { const d = g.sysByKey.get(k); if (d) return mkTr(d.sysType||'無', d.jp||sNm, d.sysType||'無', 'ESTABLISHED', 'CERTAIN', `02表已確立:${d.jp}`); }
  const r2a = matchRuleTbl(ks, GAS03_1968_RULES);
  if (r2a) return mkTr(cur, sNm, r2a.t, r2a.st, 'CERTAIN', r2a.n);
  let mTr = String(m.establishTrait || '').trim();
  if (!mTr && ctx && ctx.meta && Array.isArray(ctx.meta.sireRetirements)) {
    const hit = ctx.meta.sireRetirements.find((it) => ks.includes(normKey(it.nameJp||it.name||'')) || ks.includes(normKey(it.nameEn||'')));
    if (hit && hit.establishTrait) mTr = String(hit.establishTrait).trim();
  }
  if (mTr) {
    if (mTr.includes('/')) return mkTr(cur, sNm, mTr, 'CONDITIONAL', 'CERTAIN', `Meta條件可變:${mTr}`);
    if (/SP/i.test(mTr)) return mkTr(cur, sNm, 'SP', 'LOCKED_SP', 'CERTAIN', `Meta確立:${mTr}`);
    if (/ST/i.test(mTr)) return mkTr(cur, sNm, 'ST', 'AUTO_ST', 'CERTAIN', `Meta確立:${mTr}`);
    return mkTr(cur, sNm, '無', 'LOCKED_NONE', 'CERTAIN', `Meta確立:${mTr}`);
  }
  const r2c = matchRuleTbl(ks, SUBLINE_1968_OVERRIDE);
  if (r2c) return mkTr(cur, sNm, r2c.t, r2c.st, 'CERTAIN', r2c.n);
  const fs = Array.isArray(m.factors) ? m.factors.join(' ') : String(m.factorsRaw || '');
  const hasSp = /スピ|speed/i.test(fs), hasSt = /スタ|stamina/i.test(fs);
  if (cur === 'SP') return (!hasSt || hasSp) ? mkTr(cur, sNm, 'SP', 'EST_SP', 'ESTIMATED', '父系SP繼承') : mkTr(cur, sNm, 'SP/ST', 'CONDITIONAL', 'ESTIMATED', '父SP但自身帶スタ');
  if (cur === 'ST') return mkTr(cur, sNm, 'ST', 'EST_ST', 'ESTIMATED', (hasSp&&!hasSt)?'父ST(帶スピ衝突仍警戒)':'父系ST繼承');
  if (hasSp && !hasSt) return mkTr(cur, sNm, 'SP', 'EST_SP', 'ESTIMATED', '自身スピ推估SP');
  if (hasSt && !hasSp) return mkTr(cur, sNm, 'ST', 'EST_ST', 'ESTIMATED', '自身スタ推估ST');
  if (hasSp && hasSt) return mkTr(cur, sNm, 'SP/ST', 'CONDITIONAL', 'ESTIMATED', '雙因子視順位');
  const bms = g.resolvePed3(m).mf ? g.getSysOfHorse(g.resolvePed3(m).mf) : null;
  if (bms && bms.sysType === 'SP') return mkTr(cur, sNm, 'SP', 'EST_SP', 'ESTIMATED', `承母父${bms.jp}(SP)`);
  if (bms && bms.sysType === 'ST') return mkTr(cur, sNm, 'ST', 'EST_ST', 'ESTIMATED', `承母父${bms.jp}(ST)`);
  return mkTr(cur, sNm, '無', 'EST_NONE', 'ESTIMATED', '父/自身/母父皆無特性');
}
export function predictOffspringEstablishTrait(sire, dam, ctx = APP) {
  const g = buildGraphIndex(ctx), sp = predictEstablishTrait(sire, ctx), bs = g.getSysOfHorse(dam);
  const bp = (dam && dam.sireRaw) ? predictEstablishTrait({ nameJp: dam.sireRaw }, ctx) : null;
  if (sp.status === 'BAN_ST') return { level:'warn', badgeCls:'b-warn', label:'⚠️父禁手動確立(保SP/確立轉ST)', reason: sp.reason };
  if (sp.status === 'AUTO_ST' || sp.targetType === 'ST') return { level:'danger', badgeCls:'b-st', label:'🔴父轉ST・產駒確立恐轉ST', reason: sp.reason };
  if (sp.status === 'CONDITIONAL') return { level:'warn', badgeCls:'b-warn', label:'⚠️父系統條件可變(轉ST風險)', reason: sp.reason };
  if (sp.targetType === 'SP') return { level:'sp', badgeCls:'b-sp', label:'🔒生公馬確立承SP(避純スタ)', reason: sp.reason };
  if ((bp&&bp.targetType==='ST')||(bs&&bs.sysType==='ST')) return { level:'danger', badgeCls:'b-st', label:'🔴父無/母父ST・無スピ恐轉ST', reason:'母父ST' };
  if ((bp&&bp.targetType==='SP')||(bs&&bs.sysType==='SP')) return { level:'sp', badgeCls:'b-sp', label:'⚡生公馬確立承母父SP(避スタ)', reason:'承母父SP' };
  return { level:'none', badgeCls:'b-muted', label:'⚪生公馬確立視自身因子(刷スピ)', reason:'皆無特性' };
}
export function renderTraitTransitionHtml(horse, ctx = APP, opts = {}) {
  if (!horse || (!opts.force && horse.sex && horse.sex !== '牡')) return '';
  const p = predictEstablishTrait(horse, ctx);
  return `<span class="badge ${p.badgeCls}" title="${escHtml(p.reason)}">${escHtml(p.label)}</span>`;
}
export function renderOffspringTraitBadgeHtml(sire, dam, ctx = APP) {
  if (!sire || !dam) return '';
  const o = predictOffspringEstablishTrait(sire, dam, ctx);
  return `<span class="badge ${o.badgeCls}" title="${escHtml(o.reason)}">${escHtml(o.label)}</span>`;
}
