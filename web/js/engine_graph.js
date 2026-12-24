/**
 * WP10 2026 V5.1 — Pure Zero-DOM Engine 1/3：engine_graph.js
 * 血統圖譜（18層父系追溯＋sireId＋父子3~35歲防同名撞車＋03字典）、
 * 04/08參數檢索、5大先天稀有毛色支援與遺傳推算器、PS5五十音順排序器
 */

import { APP } from './api.js';

export function normKey(s) {
  return s ? String(s).trim().toLowerCase().replace(/[\s\u3000.\-'’`·・()（）\[\]【】]/g, '') : '';
}

export function escHtml(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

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

// ============================================================================
// 5 大先天稀有毛色支援加成與遺傳推算引擎（100% 讀取 08 表 COAT_BONUS_*）
// ============================================================================

export function getRareCoatCatalog(ctx = APP) {
  return [
    { key: 'WHITE', name: '白毛', label: '🤍白毛', badgeCls: 'b-coat-white', bonus: Number(getSchedParam('COAT_BONUS_WHITE', 30, ctx)), dominant: true, dramaA: true, desc: '先天・全毛色最高・顯性遺傳・附帶 A 級ドラマ因子' },
    { key: 'FLASHY', name: '派手な毛色', label: '🌟派手な毛色', badgeCls: 'b-coat-flashy', bonus: Number(getSchedParam('COAT_BONUS_FLASHY', 20, ctx)), dominant: false, dramaA: false, desc: '先天・顯眼／特殊花紋毛色（可與底色並存）' },
    { key: 'FLAXEN_CHESTNUT', name: '尾花栗毛', label: '🌾尾花栗毛', badgeCls: 'b-coat-flaxen', bonus: Number(getSchedParam('COAT_BONUS_FLAXEN_CHESTNUT', 16, ctx)), dominant: false, dramaA: false, desc: '先天・尾花栗毛' },
    { key: 'FLAXEN_LIVER', name: '尾花栃栗毛', label: '🍂尾花栃栗毛', badgeCls: 'b-coat-flaxen', bonus: Number(getSchedParam('COAT_BONUS_FLAXEN_LIVER', 16, ctx)), dominant: false, dramaA: false, desc: '先天・栃栗毛且鬃尾為尾花栗毛' },
    { key: 'GRAY', name: '芦毛', label: '🩶芦毛', badgeCls: 'b-coat-gray', bonus: Number(getSchedParam('COAT_BONUS_GRAY', 8, ctx)), dominant: true, dramaA: false, desc: '先天・芦毛・顯性遺傳' }
  ];
}

export function parseCoatInfo(coatStr, ctx = APP) {
  const raw = String(coatStr || '').trim();
  const cat = getRareCoatCatalog(ctx);
  if (!raw) return { raw: '', baseCoat: '', isFlashy: false, hits: [], maxBonus: 0, isRare: false, isDominant: false, hasDramaA: false };
  const tokens = raw.split(/[｜|,，/\s]+/).map((x) => x.trim()).filter(Boolean);
  const isFlashy = tokens.some((t) => t.includes('派手'));
  const baseCoat = tokens.find((t) => !t.includes('派手')) || raw;
  const hits = [];
  cat.forEach((c) => {
    if (c.key === 'FLASHY') { if (isFlashy) hits.push(c); }
    else if (raw.includes(c.name)) hits.push(c);
  });
  return {
    raw, baseCoat, isFlashy, hits,
    maxBonus: hits.reduce((mx, c) => Math.max(mx, c.bonus), 0),
    isRare: hits.length > 0,
    isDominant: hits.some((c) => c.dominant),
    hasDramaA: hits.some((c) => c.dramaA)
  };
}

export function renderCoatBadgesHtml(coatStr, showNormal = false, ctx = APP) {
  const info = parseCoatInfo(coatStr, ctx);
  if (!info.isRare) {
    return (showNormal && info.baseCoat) ? `<span class="badge" style="background:#1e293b;color:#cbd5e1">${escHtml(info.baseCoat)}</span>` : '';
  }
  return info.hits.map((c) => `<span class="badge ${c.badgeCls}" title="${escHtml(c.desc)}">${c.label} +${c.bonus}%</span>`).join(' ');
}

export function evaluateCoatBreeding(sireCoat, damCoat, ctx = APP) {
  const sc = parseCoatInfo(sireCoat, ctx);
  const dc = parseCoatInfo(damCoat, ctx);
  const cat = getRareCoatCatalog(ctx);
  const bonusOf = (k) => (cat.find((x) => x.key === k) || { bonus: 0 }).bonus;
  const notes = [];
  let heatScore = 0;

  if (sc.hits.some((h) => h.key === 'WHITE') || dc.hits.some((h) => h.key === 'WHITE')) {
    const b = bonusOf('WHITE'); notes.push(`🤍 白毛顯性高遺傳 (+${b}%支援・A級ドラマ)`); heatScore += b;
  }
  if (sc.isFlashy || dc.isFlashy) {
    const b = bonusOf('FLASHY'); notes.push(`🌟 派手な毛色花紋機會 (+${b}%支援)`); heatScore += b;
  }
  if (sc.hits.some((h) => h.key.startsWith('FLAXEN')) || dc.hits.some((h) => h.key.startsWith('FLAXEN'))) {
    const b = bonusOf('FLAXEN_CHESTNUT');
    const both = (sc.raw.includes('栗') || sc.raw.includes('尾花')) && (dc.raw.includes('栗') || dc.raw.includes('尾花'));
    notes.push(both ? `🌾 雙栗毛強化尾花遺傳 (+${b}%支援)` : `🌾 尾花栗/栃栗毛血統 (+${b}%支援)`);
    heatScore += both ? b + 2 : b;
  }
  if (sc.hits.some((h) => h.key === 'GRAY') || dc.hits.some((h) => h.key === 'GRAY')) {
    const b = bonusOf('GRAY'); notes.push(`🩶 芦毛顯性遺傳 (+${b}%支援)`); heatScore += b;
  }
  return { notes, heatScore, hasRarePotential: notes.length > 0 };
}

// ============================================================================
// PS5 五十音順排序器 & 國別判別
// ============================================================================

const DAKUTEN = {
  'ガ':'カ','ギ':'キ','グ':'ク','ゲ':'ケ','ゴ':'コ','ザ':'サ','ジ':'シ','ズ':'ス','ゼ':'セ','ゾ':'ソ',
  'ダ':'タ','ヂ':'チ','ヅ':'ツ','デ':'テ','ド':'ト','バ':'ハ','ビ':'ヒ','ブ':'フ','ベ':'ヘ','ボ':'ホ',
  'パ':'ハ','ピ':'ヒ','プ':'フ','ペ':'ヘ','ポ':'ホ','ヴ':'ウ',
  'ァ':'ア','ィ':'イ','ゥ':'ウ','ェ':'エ','ォ':'オ','ッ':'ツ','ャ':'ヤ','ュ':'ユ','ョ':'ヨ','ヮ':'ワ'
};

export function gojuonKey(str) {
  let s = String(str || '').trim().replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === 'ー' && out.length) { out += out[out.length - 1]; continue; }
    out += DAKUTEN[c] || c;
  }
  return out;
}

export function compareGojuon(a, b) { return gojuonKey(a).localeCompare(gojuonKey(b), 'ja'); }

export function inferRegionFromCountry(birthCountry) {
  const s = String(birthCountry || '').trim();
  if (!s || s === '日本' || s.toUpperCase() === 'JP') return 'JP';
  if (/米国|アメリカ|USA|US|加|カナダ|南米|アルゼンチン|ブラジル/i.test(s)) return 'US';
  if (/英|仏|愛|独|伊|欧|欧州|EU|GB|FR|IRE|GER|ITY|豪|NZ/i.test(s)) return 'EU';
  return 'US';
}

export function classifyMasterSource(h) {
  const src = String(h.source || h.category || h.pool || '').toLowerCase();
  const isBroodmareOnly = Boolean(h.broodmareOnly || h.isBroodmareOnly || src.includes('brood') || src.includes('繁殖') || (!h.speed && !h.spGrade && h.sex === '牝' && Number(h.birthYear || 0) <= 1966));
  const reg = inferRegionFromCountry(h.birthCountry || h.country || h.region);
  const directBuyYear = h.retireYear ? (Number(h.retireYear) + 1) : (h.birthYear ? (Number(h.birthYear) + 4) : 0);
  return { isBroodmareOnly, region: reg, directBuyYear };
}

// ============================================================================
// 18 層血統圖譜（支援 sireId + 父子 3~35 歲防同名馬撞車 + 03 字典 + isRare/isWorld）
// ============================================================================

let _graphCache = null;
export function invalidateGraph() { _graphCache = null; }

export function buildGraphIndex(ctx = APP, forceRebuild = false) {
  if (!forceRebuild && ctx === APP && _graphCache) return _graphCache;

  const sysByKey = new Map();
  (ctx.systems || []).forEach((s) => {
    const enriched = Object.assign({}, s, {
      isWorld: s.kind === '世',
      isParent: s.kind === '世' || s.kind === '親',
      isRare: Number(s.worldPct || 0) > 0 && Number(s.worldPct || 0) < 2.0
    });
    [s.jp, s.key, String(s.jp || '').replace(/系$/, '')].forEach((k) => {
      const nk = normKey(k);
      if (nk) sysByKey.set(nk, enriched);
    });
  });

  const byId = new Map();
  const byNameList = new Map();
  const pushHorse = (h, pri) => {
    const obj = Object.assign({ _pri: pri }, h);
    if (h.id !== undefined && h.id !== null && String(h.id) !== '') byId.set(String(h.id), obj);
    [h.nameJp, h.nameEn, h.jp, h.en].forEach((nm) => {
      const nk = normKey(nm);
      if (!nk) return;
      if (!byNameList.has(nk)) byNameList.set(nk, []);
      byNameList.get(nk).push(obj);
    });
  };

  (ctx.master || []).forEach((h) => pushHorse(h, 1));
  (ctx.ancestors || []).forEach((a) => pushHorse({
    nameJp: a.jp || a.en, nameEn: a.en, birthYear: Number(a.birthYear) || 0, sex: a.sex || '牡',
    sireRaw: a.sireRaw || '', damRaw: a.damRaw || '', root: a.root || '',
    shiftWarn: a.shiftWarn || '', note: a.note || ''
  }, 2));
  (ctx.ranch || []).forEach((r) => pushHorse(r, 3));

  // 父子 3~35 歲防同名馬撞車查尋器
  const lookupParent = (name, childYear = 0, parentId = null, expectedSex = '') => {
    if (parentId !== null && parentId !== undefined && byId.has(String(parentId))) {
      return byId.get(String(parentId));
    }
    const nk = normKey(name);
    if (!nk) return null;
    const cands = byNameList.get(nk);
    if (!cands || !cands.length) return null;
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
    pool.sort((a, b) => (b._pri - a._pri) || ((Number(b.birthYear) || 0) - (Number(a.birthYear) || 0)));
    return pool[0];
  };

  const lookupHorse = (nameOrObj, hintYear = 0) => {
    if (!nameOrObj) return null;
    if (typeof nameOrObj === 'object') return nameOrObj;
    const nk = normKey(nameOrObj);
    const cands = byNameList.get(nk);
    if (!cands || !cands.length) return null;
    if (hintYear) {
      const exact = cands.find((c) => Math.abs((Number(c.birthYear) || 0) - Number(hintYear)) <= 1);
      if (exact) return exact;
    }
    return [...cands].sort((a, b) => b._pri - a._pri)[0];
  };

  const getSysOfHorse = (horseOrName, depth = 0, childYear = 0) => {
    if (!horseOrName || depth > 18) return null;
    const h = typeof horseOrName === 'string' ? lookupParent(horseOrName, childYear, null, '牡') : horseOrName;
    if (!h) {
      return sysByKey.get(normKey(horseOrName)) || null;
    }
    const direct = sysByKey.get(normKey(h.nameJp)) || sysByKey.get(normKey(h.nameEn)) || sysByKey.get(normKey(h.root));
    if (direct) return direct;
    if (h.sireId || h.sireRaw) {
      const sire = lookupParent(h.sireRaw, h.birthYear, h.sireId, '牡');
      if (sire && sire !== h) return getSysOfHorse(sire, depth + 1, h.birthYear);
      if (h.sireRaw) {
        const sDirect = sysByKey.get(normKey(h.sireRaw));
        if (sDirect) return sDirect;
      }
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
    // 1968 實機規則：Sir Gaylord 1975 前出生安全，1976 後轉 ST
    if (nk === 'sirgaylord' || nk === 'サーゲイロード') {
      const evalYr = Number(childYear) || by;
      if (evalYr > 0 && evalYr <= 1975) return '✅ 1975前 Sir Gaylord 安全（無特性）';
      return '🔴 1976年末自動確立轉 ST（避開或預扣分）';
    }
    if (h.shiftWarn) return h.shiftWarn;
    if (h.sireRaw) {
      const sw = getShiftWarn(h.sireRaw, depth + 1, by);
      if (sw) return sw;
    }
    return '';
  };

  const resolvePed3 = (h) => {
    const by = Number(h.birthYear) || 0;
    const f = lookupParent(h.sireRaw, by, h.sireId, '牡') || (h.sireRaw ? { nameJp: h.sireRaw } : null);
    const m = lookupParent(h.damRaw, by, h.damId, '牝') || (h.damRaw ? { nameJp: h.damRaw } : null);
    const fBy = f ? (Number(f.birthYear) || (by ? by - 8 : 0)) : 0;
    const mBy = m ? (Number(m.birthYear) || (by ? by - 8 : 0)) : 0;

    const p2 = Array.isArray(h.ped2) ? h.ped2 : [];
    const p3 = Array.isArray(h.ped3) ? h.ped3 : [];
    const pick = (obj, fallbackName, cy, sex) => obj || (fallbackName ? (lookupParent(fallbackName, cy, null, sex) || { nameJp: fallbackName }) : null);

    const ff = pick(f && f.sireRaw ? lookupParent(f.sireRaw, fBy, f.sireId, '牡') : null, p2[0], fBy, '牡');
    const fm = pick(f && f.damRaw ? lookupParent(f.damRaw, fBy, f.damId, '牝') : null, p2[1], fBy, '牝');
    const mf = pick(m && m.sireRaw ? lookupParent(m.sireRaw, mBy, m.sireId, '牡') : null, p2[2], mBy, '牡');
    const mm = pick(m && m.damRaw ? lookupParent(m.damRaw, mBy, m.damId, '牝') : null, p2[3], mBy, '牝');

    const mkG3 = (par, isSire, fb) => {
      const cy = par ? (Number(par.birthYear) || 0) : 0;
      const raw = par ? (isSire ? par.sireRaw : par.damRaw) : '';
      const pid = par ? (isSire ? par.sireId : par.damId) : null;
      return pick(raw || pid ? lookupParent(raw, cy, pid, isSire ? '牡' : '牝') : null, fb, cy, isSire ? '牡' : '牝');
    };

    const g3Objs = [
      mkG3(ff, true, p3[0]), mkG3(ff, false, p3[1]),
      mkG3(fm, true, p3[2]), mkG3(fm, false, p3[3]),
      mkG3(mf, true, p3[4]), mkG3(mf, false, p3[5]),
      mkG3(mm, true, p3[6]), mkG3(mm, false, p3[7])
    ];
    return { f, m, ff, fm, mf, mm, g3Objs, g3: g3Objs.map((x) => x ? (x.nameJp || x.nameEn || '') : '') };
  };

  const graph = { sysByKey, byId, byNameList, lookupParent, lookupHorse, getSysOfHorse, getParentSysName, getShiftWarn, resolvePed3 };
  if (ctx === APP) _graphCache = graph;
  return graph;
}

// ============================================================================
// 共用視覺元件 HTML：8 格六角能力條 & 4 代血統樹
// ============================================================================

export function renderHexStripHtml(h) {
  const sp = h.spGrade || h.speedGrade || (h.speed ? String(h.speed) : '-');
  const items = [
    ['SP', sp], ['瞬', h.shunpatsu], ['根', h.konjo], ['パ', h.power],
    ['柔', h.junan], ['精', h.seishin], ['賢', h.kashikosa], ['健', h.kenko]
  ];
  return `<div class="hex-strip">${items.map(([k, v]) => {
    const val = String(v || '-');
    const cls = /^(S|7[5-9]|A\+)/.test(val) ? 'hi' : (/^[EFG]/.test(val) ? 'lo' : '');
    return `<span class="hex-cell ${cls}">${k}<b>${escHtml(val)}</b></span>`;
  }).join('')}</div>`;
}

export function renderPedigreeTreeHtml(h, ctx = APP) {
  const g = buildGraphIndex(ctx);
  const p = g.resolvePed3(h);
  const node = (obj, isDam = false) => {
    if (!obj || (!obj.nameJp && !obj.nameEn)) return `<div class="ped-node ${isDam?'dam':''}"><span class="muted">不明</span></div>`;
    const sys = g.getSysOfHorse(obj);
    const isSt = sys && (sys.sysType === 'ST' || sys.blocked);
    return `<div class="ped-node ${isDam?'dam':''} ${isSt?'st':''}">
      <strong>${escHtml(obj.nameJp || obj.nameEn)}</strong>
      ${sys ? `<span class="badge ${isSt?'b-st':sys.sysType==='SP'?'b-sp':''}" style="margin-left:3px">${escHtml(sys.jp)} ${sys.sysType}</span>` : ''}
    </div>`;
  };
  return `<div class="ped-grid">
    <div class="ped-col">${node(p.f, false)}${node(p.m, true)}</div>
    <div class="ped-col">${node(p.ff, false)}${node(p.fm, true)}${node(p.mf, false)}${node(p.mm, true)}</div>
    <div class="ped-col">${p.g3Objs.map((o, idx) => node(o, idx % 2 === 1)).join('')}</div>
  </div>`;
}
