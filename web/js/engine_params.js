/**
 * WP10 2026 V5.4.3 — Pure Zero-DOM Zero-Import Shared Parameter & Factor Module
 * 職責：全站表單參數下拉清單、3 格因子解析/組裝（禁去重）、能力因子計數（排除 SP/ST 系統前綴）、
 * 気性/脚質正規轉正與無效佔位符白名單過濾、主庫 s7 正序解析、6 階耐力距離推估與主庫回退合併（含 SP=79 防護）
 */

export const GRADES = ['S+', 'S', 'A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'E+', 'E', 'F+', 'F', 'G+', 'G'];
export const SP_LIST = ['79', '78', '77', '76', '75', '74', '73', '72', '71', '70', '68', '66', '65', '62', '60', '58', '55', '50', ...GRADES];
export const FIT_LIST = ['◎', '○', '▲', '△', '×'];
export const GROWTHS = ['早熟', '早め', '普通', '遅め', '晩成', '覚醒', '早熟鍋底', '早め鍋底', '普通鍋底', '遅め鍋底', '晩成鍋底', '覚醒鍋底'];
export const TEMPER_LIST = ['大人', '普通', '荒い', '激'];
export const RUNNING_STYLE_LIST = ['大逃', '逃げ', '先行', '差し', '追込', '自在', '自先', '自差'];

export const SYS_FACTOR_LIST = ['', 'SP', 'ST'];
export const ABILITY_FACTOR_LIST = ['', 'スピ', 'スタ', 'パワ', '瞬発', '根性', '柔軟', '早熟', '晩成', '気性', '賢さ', '健康'];

export const SHUN_JI_SHO_LIST = Array.from({ length: 11 }, (_, i) => String(i));
export const VITALITY_LIST = Array.from({ length: 11 }, (_, i) => String(i));
export const DIST_LIST = Array.from({ length: 27 }, (_, i) => String(1000 + i * 100));
export const SUB_OUTPUT_LIST = Array.from({ length: 21 }, (_, i) => String(i * 0.5));

export const RANCH_STATUS_LIST = ['幼駒', '現役中', '在籍中', '待買清單', '🌟未來副系種馬', '舊檔封存', '已退役售出'];
export const EDIT_LOCATION_LIST = ['自家架空', '競走馬Edit', '繁殖牝馬Edit', '史實無改'];
export const RIVAL_BONUS_LIST = ['無', 'S+', 'S', 'A+', 'A', 'B'];
export const STALLION_TIER_LIST = ['', '無', '名種牡馬', '大種牡馬', '世界種牡馬'];
export const FACILITY_TOP10_LIST = ['', 'Lv0', 'Lv1', 'Lv2', 'Lv3', '10傑Lv3(+6)'];
export const DRAMA_FACTOR_LIST = ['', '無', '有', 'S', 'A', 'B'];
export const REGION_LIST = ['JP', 'US', 'EU'];

export const ACTIVE_ROLE_LIST = ['👑主力王牌', '🔥魔改異質種馬', '💎魔改史實母馬', '🛡️次等支線', '💰賺錢提款', '🌱育成養生', '🎓已退役'];
export const ACTIVE_DENSITY_LIST = ['最密集', '一般', '寬鬆'];
export const FOAL_STATUS_LIST = ['觀察', '🔮預跑已驗', '✅定案', '🗑️SL捨棄'];

export const VALID_HEX_RE = /^[SABCDEFG]\+?$/;
const INVALID_PLACEHOLDER_RE = /^[-—–?？不明\s]+$/;
const HEX7_KEYS = ['shunpatsu', 'konjo', 'power', 'junan', 'seishin', 'kashikosa', 'kenko'];

// 6 階耐力距離推估刻度（1000-3400 整百，與 gas/03_Sync_Repair_Menu.js 100% 同源）
export const STAMINA_DIST_TIERS = [
  { minSt: 80, minDist: 2000, maxDist: 3400 },
  { minSt: 70, minDist: 1800, maxDist: 3000 },
  { minSt: 60, minDist: 1600, maxDist: 2600 },
  { minSt: 50, minDist: 1400, maxDist: 2200 },
  { minSt: 40, minDist: 1200, maxDist: 1800 },
  { minSt: 1, minDist: 1000, maxDist: 1600 }
];

export const TEMPER_MAP = {
  '大人': '大人', '普通': '普通', '荒': '荒い', '荒い': '荒い', '激': '激', '超激': '激'
};

export const RUNNING_STYLE_MAP = {
  '大逃': '大逃', '大逃げ': '大逃',
  '逃': '逃げ', '逃げ': '逃げ',
  '先': '先行', '先行': '先行',
  '差': '差し', '差し': '差し',
  '追': '追込', '追込': '追込', '追い込み': '追込',
  '自在': '自在', '自先': '自先', '自差': '自差'
};

const ABILITY_ALIAS = {
  'スピード': 'スピ', 'スピ': 'スピ', 'speed': 'スピ',
  'スタミナ': 'スタ', 'スタ': 'スタ', 'stamina': 'スタ',
  'パワー': 'パワ', 'パワ': 'パワ', 'power': 'パワ',
  '瞬発力': '瞬発', '瞬発': '瞬発',
  '勝負根性': '根性', '根性': '根性',
  '柔軟性': '柔軟', '柔軟': '柔軟',
  '早熟': '早熟', '晩成': '晩成',
  '気性': '気性', '賢さ': '賢さ', '健康': '健康'
};

const ABILITY_SET = new Set(ABILITY_FACTOR_LIST.filter(Boolean));
const SYS_FACTOR_RE = /^(SP|ST)系?$/i;
const FACTOR_SPLIT_RE = /[\s\u3000,，、/|]+/;

export function cleanPlaceholder(v) {
  const s = String(v === null || v === undefined ? '' : v).trim();
  return (!s || INVALID_PLACEHOLDER_RE.test(s)) ? '' : s;
}

export function cleanHexGrade(v) {
  const s = cleanPlaceholder(v).toUpperCase();
  return VALID_HEX_RE.test(s) ? s : '';
}

export function normalizeTemper(v) {
  const s = cleanPlaceholder(v);
  if (!s) return '';
  return TEMPER_MAP[s] || s;
}

export function normalizeRunningStyle(v) {
  const s = cleanPlaceholder(v);
  if (!s) return '';
  return RUNNING_STYLE_MAP[s] || s;
}

export function parseMasterS7(hOrS7) {
  const empty = { shunpatsu: '', konjo: '', power: '', junan: '', kenko: '', seishin: '', kashikosa: '' };
  if (!hOrS7) return empty;
  const raw = typeof hOrS7 === 'string' ? hOrS7 : (typeof hOrS7.s7 === 'string' ? hOrS7.s7 : '');
  if (!raw || !raw.includes(',')) return empty;
  const p = raw.split(',');
  return {
    shunpatsu: cleanHexGrade(p[0]),
    konjo: cleanHexGrade(p[1]),
    power: cleanHexGrade(p[2]),
    junan: cleanHexGrade(p[3]),
    kenko: cleanHexGrade(p[4]),
    seishin: cleanHexGrade(p[5]),
    kashikosa: cleanHexGrade(p[6])
  };
}

export function estimateDistRangeFromStamina(stamina) {
  const st = Number(stamina);
  if (!isFinite(st) || st <= 0) return null;
  for (let i = 0; i < STAMINA_DIST_TIERS.length; i++) {
    if (st >= STAMINA_DIST_TIERS[i].minSt) {
      return { minDist: STAMINA_DIST_TIERS[i].minDist, maxDist: STAMINA_DIST_TIERS[i].maxDist };
    }
  }
  return { minDist: 1000, maxDist: 1600 };
}

export function hasAnyHexValue(h) {
  if (!h) return false;
  const spRaw = cleanPlaceholder(h.spGrade || h.speedGrade || (h.speed ? String(h.speed) : ''));
  if (spRaw && (VALID_HEX_RE.test(spRaw.toUpperCase()) || (Number(spRaw) > 0 && isFinite(Number(spRaw))))) return true;
  for (let i = 0; i < HEX7_KEYS.length; i++) {
    if (cleanHexGrade(h[HEX7_KEYS[i]])) return true;
  }
  if (typeof h.s7 === 'string' && h.s7.includes(',')) {
    const p = parseMasterS7(h.s7);
    for (let i = 0; i < HEX7_KEYS.length; i++) {
      if (p[HEX7_KEYS[i]]) return true;
    }
  }
  return false;
}

export function mergeHorseWithMaster(horse, masterHit = null) {
  const h = horse || {};
  const m = masterHit || null;
  const hS7 = parseMasterS7(h.s7);
  const mS7 = m ? parseMasterS7(m.s7) : {};
  const ownSp = cleanPlaceholder(h.spGrade || h.speedGrade || (h.speed ? String(h.speed) : ''));
  const mSp = m ? cleanPlaceholder(m.spGrade || m.speedGrade || (m.speed ? String(m.speed) : '')) : '';
  const effSp = ownSp || mSp;
  const isMax79 = ownSp === '79';

  const hexOut = {};
  HEX7_KEYS.forEach((k) => {
    const ownVal = cleanHexGrade(h[k]) || hS7[k] || '';
    if (ownVal) hexOut[k] = ownVal;
    else if (isMax79) hexOut[k] = 'S+';
    else hexOut[k] = (m ? (cleanHexGrade(m[k]) || mS7[k] || '') : '');
  });

  const stamina = Number(h.stamina) > 0 ? Number(h.stamina) : (m && Number(m.stamina) > 0 ? Number(m.stamina) : 0);
  const subTotal = Number(h.subTotal) > 0 ? Number(h.subTotal) : (m && Number(m.subTotal) > 0 ? Number(m.subTotal) : 0);
  const hMinD = Number(h.minDist) || 0, hMaxD = Number(h.maxDist) || 0;
  const mMinD = m ? (Number(m.minDist) || 0) : 0, mMaxD = m ? (Number(m.maxDist) || 0) : 0;
  let minDist = 0, maxDist = 0, _distEstimated = false;
  if (hMinD > 0 && hMaxD > 0) {
    minDist = hMinD; maxDist = hMaxD;
  } else if (mMinD > 0 && mMaxD > 0) {
    minDist = mMinD; maxDist = mMaxD;
  } else if (stamina > 0) {
    const est = estimateDistRangeFromStamina(stamina);
    if (est) { minDist = est.minDist; maxDist = est.maxDist; _distEstimated = true; }
  } else {
    minDist = hMinD || mMinD; maxDist = hMaxD || mMaxD;
  }

  const hShun = Number(h.shun) || 0, hJi = Number(h.ji) || 0, hSho = Number(h.sho) || 0;
  const useMasterFit3 = (hShun === 0 && hJi === 0 && hSho === 0 && m && (Number(m.shun) > 0 || Number(m.ji) > 0 || Number(m.sho) > 0));
  const ownFac = cleanPlaceholder(h.factorsRaw) || (Array.isArray(h.factors) ? h.factors.filter(Boolean).join(' ') : '');
  const mFac = m ? (cleanPlaceholder(m.factorsRaw) || (Array.isArray(m.factors) ? m.factors.filter(Boolean).join(' ') : '')) : '';

  return Object.assign({}, h, hexOut, {
    spGrade: effSp,
    speed: Number(h.speed) || (m ? (Number(m.speed) || 0) : 0),
    stamina, subTotal, minDist, maxDist, _distEstimated,
    subOutput: Number(h.subOutput) > 0 ? Number(h.subOutput) : (m ? (Number(m.subOutput) || 0) : 0),
    shun: useMasterFit3 ? (Number(m.shun) || 0) : hShun,
    ji: useMasterFit3 ? (Number(m.ji) || 0) : hJi,
    sho: useMasterFit3 ? (Number(m.sho) || 0) : hSho,
    turf: cleanPlaceholder(h.turf) || (m ? cleanPlaceholder(m.turf) : ''),
    dirt: cleanPlaceholder(h.dirt) || (m ? cleanPlaceholder(m.dirt) : ''),
    growth: cleanPlaceholder(h.growth) || (m ? cleanPlaceholder(m.growth) : ''),
    growthPower: cleanPlaceholder(h.growthPower) || (m ? cleanPlaceholder(m.growthPower) : ''),
    temper: normalizeTemper(h.temper) || (m ? normalizeTemper(m.temper) : ''),
    runningStyle: normalizeRunningStyle(h.runningStyle) || (m ? normalizeRunningStyle(m.runningStyle) : ''),
    uniqueTrait: cleanPlaceholder(h.uniqueTrait) || (m ? cleanPlaceholder(m.uniqueTrait) : ''),
    umaSona: cleanPlaceholder(h.umaSona) || (m ? cleanPlaceholder(m.umaSona) : ''),
    coat: cleanPlaceholder(h.coat) || (m ? cleanPlaceholder(m.coat) : ''),
    factorsRaw: ownFac || mFac,
    retireRaceYear: Number(h.retireRaceYear) || (m ? (Number(m.retireRaceYear) || 0) : 0),
    retireBreedYear: Number(h.retireBreedYear) || (m ? (Number(m.retireBreedYear) || 0) : 0)
  });
}

export function tokenizeFactors(horseOrRaw) {
  if (!horseOrRaw) return [];
  let parts = [];
  if (typeof horseOrRaw === 'string') {
    parts = horseOrRaw.trim().split(FACTOR_SPLIT_RE);
  } else if (Array.isArray(horseOrRaw)) {
    horseOrRaw.forEach((x) => {
      String(x || '').trim().split(FACTOR_SPLIT_RE).forEach((t) => { if (t) parts.push(t); });
    });
  } else if (typeof horseOrRaw === 'object') {
    if (Array.isArray(horseOrRaw.factors)) {
      horseOrRaw.factors.forEach((x) => {
        String(x || '').trim().split(FACTOR_SPLIT_RE).forEach((t) => { if (t) parts.push(t); });
      });
    } else {
      parts = String(horseOrRaw.factorsRaw || '').trim().split(FACTOR_SPLIT_RE);
    }
  }
  return parts.map((t) => String(t || '').trim()).filter(Boolean);
}

export function parseFactorSlots(horseOrRaw) {
  const tokens = tokenizeFactors(horseOrRaw);
  let sys = '', fac1 = '', fac2 = '';
  const extra = [];
  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i];
    const mSys = raw.match(SYS_FACTOR_RE);
    if (mSys) {
      const normSys = mSys[1].toUpperCase();
      if (!sys) sys = normSys;
      else extra.push(raw);
      continue;
    }
    const mapped = ABILITY_ALIAS[raw] || ABILITY_ALIAS[raw.toLowerCase()] || raw;
    if (ABILITY_SET.has(mapped)) {
      if (!fac1) fac1 = mapped;
      else if (!fac2) fac2 = mapped;
      else extra.push(mapped);
    } else {
      extra.push(raw);
    }
  }
  return { sys, fac1, fac2, extra };
}

export function composeFactorSlots(slots = {}) {
  const out = [];
  if (slots.sys) out.push(String(slots.sys).trim().toUpperCase());
  if (slots.fac1) out.push(String(slots.fac1).trim());
  if (slots.fac2) out.push(String(slots.fac2).trim());
  if (Array.isArray(slots.extra)) {
    slots.extra.forEach((x) => { const t = String(x || '').trim(); if (t) out.push(t); });
  }
  return out.join(' ');
}

export function countAbilityFactors(horseOrRaw) {
  return tokenizeFactors(horseOrRaw).filter((t) => !SYS_FACTOR_RE.test(t)).length;
}
