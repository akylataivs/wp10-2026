/**
 * WP10 2026 V5.0 PWA — Pure Calculation Engine
 * 包含：血統圖譜索引、種付不可紅牌、基準交配(+2)、爆發力完整算式、
 *       5 大先天稀有毛色支援加成與遺傳推算器、PS5 五十音順排序器
 */

import { APP } from './api.js';

export function normKey(s) {
  return s ? String(s).trim().toLowerCase().replace(/[\s\u3000.\-'’`·・()（）\[\]【】]/g, '') : '';
}

export function escHtml(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ============================================================================
// 1. 04 / 08 參數表即時查詢（相容 08 舊重複鍵與 V5.0 唯一主鍵）
// ============================================================================

export function getSchedParam(key, fallback) {
  const row = (APP.scheduleParams || []).find((p) => p.key === key);
  if (row && row.value !== '' && row.value !== undefined && row.value !== null) return row.value;
  return fallback;
}

export function getBreedParam(key, preset = 'presetA', fallback = 0) {
  const row = (APP.breedingParams || []).find((p) => p.key === key);
  if (!row) return fallback;
  const v = row[preset];
  return (v !== '' && v !== undefined && v !== null) ? v : fallback;
}

export function getOutcrossSiresList() {
  const raw = String(getSchedParam('FUTURE_OUTCROSS_SIRES', '') || '');
  if (!raw) return [];
  return raw.split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean).map((entry) => {
    const m = entry.match(/^([^\(（]+)[\(（]?([^\)）]*)[\)）]?$/);
    const name = m ? m[1].trim() : entry;
    const meta = m ? m[2].trim() : '';
    const parts = meta.split('/').map((x) => x.trim());
    return {
      name,
      birthYear: parseInt(parts[0], 10) || 0,
      trait: parts[1] || 'SP',
      region: parts[2] || 'US',
      raw: entry
    };
  });
}

// ============================================================================
// 2. 5 大先天稀有毛色支援加成與遺傳推算引擎（完全由 08 表參數驅動）
// ============================================================================

export function getRareCoatCatalog() {
  return [
    { key: 'WHITE', name: '白毛', label: '🤍白毛', badgeCls: 'b-coat-white', bonus: Number(getSchedParam('COAT_BONUS_WHITE', 30)), dominant: true, dramaA: true, desc: '先天・全毛色最高 +30%・顯性遺傳・附帶 A 級ドラマ因子' },
    { key: 'FLASHY', name: '派手な毛色', label: '🌟派手な毛色', badgeCls: 'b-coat-flashy', bonus: Number(getSchedParam('COAT_BONUS_FLASHY', 20)), dominant: false, dramaA: false, desc: '先天・顯眼特殊花紋 +20%（可與底色並存）' },
    { key: 'FLAXEN_CHESTNUT', name: '尾花栗毛', label: '🌾尾花栗毛', badgeCls: 'b-coat-flaxen', bonus: Number(getSchedParam('COAT_BONUS_FLAXEN_CHESTNUT', 16)), dominant: false, dramaA: false, desc: '先天・尾花栗毛 +16%' },
    { key: 'FLAXEN_LIVER', name: '尾花栃栗毛', label: '🍂尾花栃栗毛', badgeCls: 'b-coat-flaxen', bonus: Number(getSchedParam('COAT_BONUS_FLAXEN_LIVER', 16)), dominant: false, dramaA: false, desc: '先天・栃栗毛且鬃尾為尾花栗毛 +16%' },
    { key: 'GRAY', name: '芦毛', label: '🩶芦毛', badgeCls: 'b-coat-gray', bonus: Number(getSchedParam('COAT_BONUS_GRAY', 8)), dominant: true, dramaA: false, desc: '先天・芦毛 +8%・顯性遺傳' }
  ];
}

export function parseCoatInfo(coatStr) {
  const raw = String(coatStr || '').trim();
  const cat = getRareCoatCatalog();
  const hits = [];
  if (!raw) return { raw: '', baseCoat: '', isFlashy: false, hits: [], maxBonus: 0, isRare: false, isDominant: false, hasDramaA: false };

  const tokens = raw.split(/[｜|,，/\s]+/).map((x) => x.trim()).filter(Boolean);
  const isFlashy = tokens.some((t) => t.includes('派手'));
  const baseCoat = tokens.find((t) => !t.includes('派手')) || raw;

  cat.forEach((c) => {
    if (c.key === 'FLASHY') {
      if (isFlashy) hits.push(c);
    } else if (raw.includes(c.name)) {
      hits.push(c);
    }
  });

  const maxBonus = hits.reduce((mx, c) => Math.max(mx, c.bonus), 0);
  return {
    raw,
    baseCoat,
    isFlashy,
    hits,
    maxBonus,
    isRare: hits.length > 0,
    isDominant: hits.some((c) => c.dominant),
    hasDramaA: hits.some((c) => c.dramaA)
  };
}

export function renderCoatBadgesHtml(coatStr, showNormal = false) {
  const info = parseCoatInfo(coatStr);
  if (!info.isRare) {
    return (showNormal && info.baseCoat) ? `<span class="badge" style="background:#1e293b;color:#cbd5e1">${escHtml(info.baseCoat)}</span>` : '';
  }
  return info.hits.map((c) => `<span class="badge ${c.badgeCls}" title="${escHtml(c.desc)}">${c.label} +${c.bonus}%</span>`).join(' ');
}

export function evaluateCoatBreeding(sireCoat, damCoat) {
  const sc = parseCoatInfo(sireCoat);
  const dc = parseCoatInfo(damCoat);
  const notes = [];
  let heatScore = 0;

  const hasWhite = sc.hits.some((h) => h.key === 'WHITE') || dc.hits.some((h) => h.key === 'WHITE');
  const hasGray = sc.hits.some((h) => h.key === 'GRAY') || dc.hits.some((h) => h.key === 'GRAY');
  const hasFlashy = sc.isFlashy || dc.isFlashy;
  const hasFlaxen = sc.hits.some((h) => h.key.startsWith('FLAXEN')) || dc.hits.some((h) => h.key.startsWith('FLAXEN'));

  if (hasWhite) {
    notes.push('🤍 白毛顯性高遺傳 (+30%支援・A級ドラマ因子)');
    heatScore += 30;
  }
  if (hasFlashy) {
    notes.push('🌟 派手な毛色花紋遺傳機會 (+20%支援)');
    heatScore += 20;
  }
  if (hasFlaxen) {
    const bothChest = (sc.raw.includes('栗') || sc.raw.includes('尾花')) && (dc.raw.includes('栗') || dc.raw.includes('尾花'));
    notes.push(bothChest ? '🌾 雙栗毛系強化尾花遺傳 (+16%支援)' : '🌾 尾花栗/栃栗毛血統 (+16%支援)');
    heatScore += bothChest ? 18 : 16;
  }
  if (hasGray) {
    notes.push('🩶 芦毛顯性遺傳 (+8%支援)');
    heatScore += 8;
  }
  return { notes, heatScore, hasRarePotential: notes.length > 0 };
}

// ============================================================================
// 3. PS5 五十音順排序鍵（完全對齊 PS5 名前順 ア→ワ行）
// ============================================================================

const DAKUTEN_MAP = {
  'ガ':'カ','ギ':'キ','グ':'ク','ゲ':'ケ','ゴ':'コ','ザ':'サ','ジ':'シ','ズ':'ス','ゼ':'セ','ゾ':'ソ',
  'ダ':'タ','ヂ':'チ','ヅ':'ツ','デ':'テ','ド':'ト','バ':'ハ','ビ':'ヒ','ブ':'フ','ベ':'ヘ','ボ':'ホ',
  'パ':'ハ','ピ':'ヒ','プ':'フ','ペ':'ヘ','ポ':'ホ','ヴ':'ウ',
  'ァ':'ア','ィ':'イ','ゥ':'ウ','ェ':'エ','ォ':'オ','ッ':'ツ','ャ':'ヤ','ュ':'ユ','ョ':'ヨ','ヮ':'ワ'
};

export function gojuonKey(str) {
  let s = String(str || '').trim();
  // Hiragana -> Katakana
  s = s.replace(/[\u3041-\u3096]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === 'ー' && out.length > 0) { out += out[out.length - 1]; continue; }
    out += DAKUTEN_MAP[c] || c;
  }
  return out;
}

export function compareGojuon(aName, bName) {
  return gojuonKey(aName).localeCompare(gojuonKey(bName), 'ja');
}

// ============================================================================
// 4. 血統圖譜索引與 1968 系統判別
// ============================================================================

let _graphCache = null;

export function invalidateGraph() { _graphCache = null; }

export function buildGraphIndex() {
  if (_graphCache) return _graphCache;

  const sysByKey = new Map();
  (APP.systems || []).forEach((s) => {
    [s.jp, s.key, String(s.jp || '').replace(/系$/, '')].forEach((k) => {
      const nk = normKey(k);
      if (nk) sysByKey.set(nk, s);
    });
  });

  const horseByName = new Map();
  const addIdx = (h, priority) => {
    [h.nameJp, h.nameEn, h.jp, h.en].forEach((nm) => {
      const nk = normKey(nm);
      if (!nk) return;
      const cur = horseByName.get(nk);
      if (!cur || priority > cur._pri) horseByName.set(nk, Object.assign({ _pri: priority }, h));
    });
  };
  (APP.master || []).forEach((h) => addIdx(h, 1));
  (APP.ancestors || []).forEach((a) => addIdx({
    nameJp: a.jp || a.en, nameEn: a.en, birthYear: a.birthYear, sex: a.sex,
    sireRaw: a.sireRaw, damRaw: a.damRaw, root: a.root, shiftWarn: a.shiftWarn
  }, 2));
  (APP.ranch || []).forEach((r) => addIdx(r, 3));

  const getSysOfHorse = (horseOrName, depth = 0) => {
    if (!horseOrName || depth > 14) return null;
    const h = typeof horseOrName === 'string' ? horseByName.get(normKey(horseOrName)) : horseOrName;
    if (!h) {
      const direct = sysByKey.get(normKey(horseOrName));
      return direct || null;
    }
    const selfSys = sysByKey.get(normKey(h.nameJp)) || sysByKey.get(normKey(h.nameEn)) || sysByKey.get(normKey(h.root));
    if (selfSys) return selfSys;
    if (h.sireRaw) return getSysOfHorse(h.sireRaw, depth + 1);
    return null;
  };

  const getParentSysName = (sysObj) => {
    if (!sysObj) return '不明';
    return (sysObj.isParent || !sysObj.parentJp) ? (sysObj.jp || sysObj.key) : sysObj.parentJp;
  };

  const getShiftWarn = (horseOrName, depth = 0) => {
    if (!horseOrName || depth > 4) return '';
    const h = typeof horseOrName === 'string' ? horseByName.get(normKey(horseOrName)) : horseOrName;
    if (!h) return '';
    if (h.shiftWarn) return h.shiftWarn;
    const sw = h.sireRaw ? getShiftWarn(h.sireRaw, depth + 1) : '';
    if (sw && sw.includes('轉 ST')) return sw;
    return '';
  };

  const resolvePed3 = (h) => {
    const out = [];
    const lookup = (nm) => nm ? (horseByName.get(normKey(nm)) || { nameJp: nm }) : null;
    const f = lookup(h.sireRaw), m = lookup(h.damRaw);
    const ff = f ? lookup(f.sireRaw) : null, fm = f ? lookup(f.damRaw) : null;
    const mf = m ? lookup(m.sireRaw) : null, mm = m ? lookup(m.damRaw) : null;
    const g3 = [
      ff ? ff.sireRaw : '', ff ? ff.damRaw : '', fm ? fm.sireRaw : '', fm ? fm.damRaw : '',
      mf ? mf.sireRaw : '', mf ? mf.damRaw : '', mm ? mm.sireRaw : '', mm ? mm.damRaw : ''
    ];
    if (Array.isArray(h.ped3) && h.ped3.length >= 4) {
      for (let i = 0; i < Math.min(8, h.ped3.length); i++) if (!g3[i] && h.ped3[i]) g3[i] = h.ped3[i];
    }
    g3.forEach((nm) => out.push(nm || ''));
    return { f, m, ff, fm, mf, mm, g3: out };
  };

  _graphCache = { sysByKey, horseByName, getSysOfHorse, getParentSysName, getShiftWarn, resolvePed3 };
  return _graphCache;
}

export function inferRegionFromCountry(birthCountry) {
  const s = String(birthCountry || '').trim();
  if (!s || s === '日本' || s.toUpperCase() === 'JP') return 'JP';
  if (/米国|アメリカ|USA|US|加|カナダ|南米|アルゼンチン|ブラジル/i.test(s)) return 'US';
  if (/英|仏|愛|独|伊|欧|欧州|EU|GB|FR|IRE|GER|ITY|豪|NZ/i.test(s)) return 'EU';
  return 'US';
}

// ============================================================================
// 5. WP10 2026 實機配種爆發力引擎（含種付不可、基準交配 +2、預演模擬）
// ============================================================================

export function calcBreedingV5(sire, dam, opts = {}) {
  const g = buildGraphIndex();
  const preset = opts.preset || 'presetA';
  const simTop10 = Boolean(opts.simTop10);
  const simTripleCrown = Boolean(opts.simTripleCrown);

  const sPed = g.resolvePed3(sire);
  const dPed = g.resolvePed3(dam);
  const sNk = normKey(sire.nameJp || sire.nameEn);
  const sfNk = normKey(sire.sireRaw);
  const dmfNk = normKey(dPed.f ? dPed.f.nameJp : dam.sireRaw);

  // 1. ⛔ 種付不可（父＝母父 或 父父＝母父）
  const forbidden = Boolean((sNk && dmfNk && sNk === dmfNk) || (sfNk && dmfNk && sfNk === dmfNk));

  let explosion = 0;
  const breakdown = [];
  const warnings = [];

  if (forbidden) {
    warnings.push('⛔ 種付不可（父＝母父 或 父父＝母父，實機無法配種）');
  }

  // 2. 血脈活性化（子嗣 3 代 8 位曾祖系統數）
  const sireAnc4 = [sPed.ff, sPed.fm, sPed.mf, sPed.mm];
  const damAnc4 = [dPed.ff, dPed.fm, dPed.mf, dPed.mm];
  const parentSysSet = new Set();
  const sysTypes = [];

  [...sireAnc4, ...damAnc4].forEach((anc) => {
    if (!anc || !anc.nameJp) return;
    const sys = g.getSysOfHorse(anc);
    if (sys) {
      parentSysSet.add(g.getParentSysName(sys));
      sysTypes.push(sys.sysType || '無');
    } else {
      parentSysSet.add('UNK_' + normKey(anc.nameJp));
    }
  });

  const bloodCount = Math.min(8, parentSysSet.size);
  if (bloodCount >= 8) { const v = Number(getBreedParam('BLOOD_8', preset, 8)); explosion += v; breakdown.push(`血脈活性化8 (+${v})`); }
  else if (bloodCount === 7) { const v = Number(getBreedParam('BLOOD_7', preset, 6)); explosion += v; breakdown.push(`血脈活性化7 (+${v})`); }
  else if (bloodCount === 6) { const v = Number(getBreedParam('BLOOD_6', preset, 4)); explosion += v; breakdown.push(`血脈活性化6 (+${v})`); }

  // 3. 近親與奇跡の血量 / 完全異系
  const sireNames = new Map();
  [sire.nameJp, sire.sireRaw, sire.damRaw, ...(sPed.g3 || [])].forEach((n, idx) => {
    const k = normKey(n);
    if (k) sireNames.set(k, idx === 0 ? 1 : idx <= 2 ? 2 : 3);
  });
  let inbredCount = 0;
  let has3x4 = false;
  [dam.nameJp, dam.sireRaw, dam.damRaw, ...(dPed.g3 || [])].forEach((n, idx) => {
    const k = normKey(n);
    if (k && sireNames.has(k)) {
      inbredCount++;
      const sd = sireNames.get(k);
      const dd = idx === 0 ? 1 : idx <= 2 ? 2 : 3;
      if ((sd === 2 && dd === 3) || (sd === 3 && dd === 2) || (sd === 3 && dd === 3)) has3x4 = true;
    }
  });

  if (inbredCount === 0) {
    const v = Number(getBreedParam('OUTCROSS_BONUS', preset, 1));
    explosion += v;
    breakdown.push(`完全異系 (+${v})`);
  } else if (has3x4 && Boolean(getBreedParam('ALLOW_MIRACLE_3X4', preset, false))) {
    const v = Number(getBreedParam('MIRACLE_BASE_BONUS', preset, 3));
    explosion += v;
    breakdown.push(`奇跡の血量 (+${v})`);
  } else if (inbredCount > 0) {
    warnings.push(`⚠️ 偵測近親 (${inbredCount} 處重疊)`);
  }

  // 4. SP 昇華配合與 1968 避 ST 檢查
  const damSys = g.getSysOfHorse(dam);
  const sireSys = g.getSysOfHorse(sire);
  const hasBlockedST = Boolean((damSys && (damSys.sysType === 'ST' || damSys.blocked)) || sysTypes.includes('ST'));
  const spCount = sysTypes.filter((t) => t === 'SP').length;
  if (!hasBlockedST && sireSys && sireSys.sysType === 'SP' && damSys && damSys.sysType === 'SP') {
    if (spCount >= 4) {
      const v = Number(getBreedParam('SP_SUBL_LV2', preset, 3));
      explosion += v;
      breakdown.push(`SP昇華Lv2 (+${v})`);
    } else {
      const v = Number(getBreedParam('SP_SUBL_LV1', preset, 1));
      explosion += v;
      breakdown.push(`SP昇華Lv1 (+${v})`);
    }
  }
  if (hasBlockedST) warnings.push('🔴 含 ST 系/黑名單（中斷 SP 昇華）');
  const shiftWarn = g.getShiftWarn(dam);
  if (shiftWarn && shiftWarn.includes('轉 ST')) warnings.push('⚠️ ' + shiftWarn);

  // 5. ニックス (Nicks)
  if (sireSys && damSys && sireSys.nicksTargets) {
    const targets = sireSys.nicksTargets.split(/[,，、/|]+/).map((x) => normKey(x.replace(/系$/, '')));
    const damKeys = [normKey(damSys.jp), normKey(damSys.key), normKey(g.getParentSysName(damSys))];
    if (damKeys.some((dk) => dk && targets.includes(dk))) {
      const v = Number(getBreedParam('NICKS_SINGLE_BONUS', preset, 2));
      explosion += v;
      breakdown.push(`ニックス (+${v})`);
    }
  }

  // 6. 3 冠配合 (+4)
  if (Boolean(sire.hasTripleCrown) || Boolean(dam.hasTripleCrown) || simTripleCrown) {
    const v = Number(getBreedParam('TRIPLE_CROWN', preset, 4));
    explosion += v;
    breakdown.push(`3冠配合 (+${v})`);
  }

  // 7. 種牡馬繋養施設 / 10傑 Lv3 (+6)
  const facStr = String(sire.facilityTop10 || '');
  let facBonus = 0;
  if (simTop10 || facStr.includes('10傑') || facStr.includes('+6')) facBonus = 6;
  else if (facStr.includes('Lv3')) facBonus = 3;
  else if (facStr.includes('Lv2')) facBonus = 2;
  else if (facStr.includes('Lv1')) facBonus = 1;
  if (facBonus > 0) {
    explosion += facBonus;
    breakdown.push(`種馬施設/10傑 (+${facBonus})`);
  }

  // 8. 母父◎
  if (damSys && (damSys.status.includes('確立') || damSys.isParent)) {
    const v = Number(getBreedParam('DAMS_SIRE_GOOD', preset, 2));
    explosion += v;
    breakdown.push(`母父◎ (+${v})`);
  }

  // 9. 基準交配 (+2) — 修正 V4.5.3 漏算問題
  const kijun = Number(getBreedParam('KIJUN_KOUBAI', preset, 2));
  if (kijun > 0 && !forbidden && (Number(dam.subOutput) >= 7 || String(dam.factorsRaw || (dam.factors || []).join(' ')).includes('スピ'))) {
    explosion += kijun;
    breakdown.push(`基準交配 (+${kijun})`);
  }

  // 10. ドラマ因子融合 & 母馬活力滿 10
  const sDrama = String(sire.dramaFactor || '').trim();
  const dDrama = String(dam.dramaFactor || '').trim();
  if (sDrama && dDrama && sDrama !== '無' && dDrama !== '無') {
    const v = Number(getBreedParam('DRAMA_FUSION', preset, 3));
    explosion += v;
    breakdown.push(`ドラマ融合 (+${v})`);
  }
  if (Number(dam.vitality) >= 10) {
    const v = Number(getBreedParam('VITALITY_FULL_BONUS', preset, 3));
    explosion += v;
    breakdown.push(`活力滿10 (+${v})`);
  }

  // 11. 稀有毛色熱潮與遺傳評估
  const coatEval = evaluateCoatBreeding(sire.coat, dam.coat);

  // 實效仔出（含宿敵獎勵）
  const rivalMap = { 'S+': 2, 'S': 1.5, 'A+': 1, 'A': 0.5, 'B': 0, '無': 0 };
  const effKodashi = Number(dam.subOutput || 0) + (rivalMap[dam.rivalBonus] || 0);

  return {
    forbidden,
    explosion: forbidden ? -99 : explosion,
    effKodashi,
    bloodCount,
    hasBlockedST,
    damSysName: damSys ? damSys.jp : '不明',
    damSysType: damSys ? damSys.sysType : '無',
    breakdown,
    warnings,
    coatEval
  };
}
