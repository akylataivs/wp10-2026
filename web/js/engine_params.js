/**
 * WP10 2026 V5.4.2 — Pure Zero-DOM Zero-Import Shared Parameter & Factor Module
 * 職責：全站表單參數下拉清單、3 格因子解析/組裝（禁去重）、能力因子計數（排除 SP/ST 系統前綴）、気性/脚質正規轉正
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

export function normalizeTemper(v) {
  const s = String(v === null || v === undefined ? '' : v).trim();
  if (!s) return '';
  return TEMPER_MAP[s] || s;
}

export function normalizeRunningStyle(v) {
  const s = String(v === null || v === undefined ? '' : v).trim();
  if (!s) return '';
  return RUNNING_STYLE_MAP[s] || s;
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

/**
 * 解析 3 格因子（系統因子 + 能力因子1 + 能力因子2 + 額外保留 extra）
 * 嚴禁去重：完整保留雙同能力因子（如 'SP スピ スピ'）與超額因子
 */
export function parseFactorSlots(horseOrRaw) {
  const tokens = tokenizeFactors(horseOrRaw);
  let sys = '';
  let fac1 = '';
  let fac2 = '';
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
    slots.extra.forEach((x) => {
      const t = String(x || '').trim();
      if (t) out.push(t);
    });
  }
  return out.join(' ');
}

/**
 * 計算真實能力因子數量（嚴格排除 SP/ST 系統前綴，嚴禁去重）
 * 範例：'SP スピ' -> 1, 'SP スピ スピ' -> 2, 'SP スピ 根性' -> 2
 */
export function countAbilityFactors(horseOrRaw) {
  return tokenizeFactors(horseOrRaw).filter((t) => !SYS_FACTOR_RE.test(t)).length;
}
