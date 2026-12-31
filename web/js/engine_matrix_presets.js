// WP10 2026 V6.0.4 — Pure Zero-DOM Flexible Matrix Scout Engine & 08-Sheet Custom Presets
// 職責：5源自由複選、絕對/相對生年、年齡/繁退餘命/競退區間、可調預篩上限與排序、可改寫初始範本＋自訂快選(08表 MATRIX_PRESETS_V1 同步)與舊檔防呆
import { APP } from './api.js';
import { getSchedParam } from './engine_pedigree.js';
import { isRetireRaceYearValid, isRetireBreedYearValid } from './engine_filter_sort.js';

export const MATRIX_PRESETS_PARAM_KEY = 'MATRIX_PRESETS_V1';
export const LS_FLEX_STATE_KEY = 'wp10_v604_mx_flex_state';
export const LS_PRESETS_LOCAL_KEY = 'wp10_v604_mx_presets_v1';
export const MAX_CUSTOM_SCOUT_PRESETS = 12;

export const FLEX_SOURCE_DEFS = [
  ['broodActive', '🏠在役純繁', '純繁殖庫且入庫年≤遊戲年'],
  ['broodNew', '🆕今年純繁', '純繁殖庫且今年剛好開賣'],
  ['raceRetired', '🔄競退轉繁', '競技馬且競退年<遊戲年(含空值防呆)'],
  ['raceRetiringNow', '⏳年底轉繁', '競技馬且競退年=今年(提前加入待買)'],
  ['editFoal', '✏️Edit/幼駒', '單年模式鎖本輪可Edit；自訂生年區間含未退役幼駒/現役']
];

export const FLEX_PRECAP_OPTS = [120, 240, 320, 360, 500];
export const FLEX_PRESORT_OPTS = [
  ['kodashi', '💎仔出優先'],
  ['composite', '⚖️綜合基因'],
  ['newest', '🆕生年新優先']
];

const DEFAULT_TH_BASE = {
  broodMinK: 7, raceMinK: 7, allowSpecial: true,
  specialMinK: 5, specialFit3: 20, specialUnique: true, specialRareCoat: true, specialFactor2: true
};

export const DEFAULT_FLEX_FILTER = Object.freeze({
  sources: Object.freeze({
    broodActive: false,
    broodNew: true,
    raceRetired: false,
    raceRetiringNow: false,
    editFoal: true
  }),
  yearMode: 'NONE', // 'NONE' | 'ABS' | 'REL'
  yearMin: null,
  yearMax: null,
  relMin: -10,
  relMax: 0,
  maxAge: null,
  minBreedYearsLeft: 0,
  raceRetireMin: null,
  raceRetireMax: null,
  preCap: 320,
  preSort: 'kodashi'
});

function toOptInt_(v, lo, hi) {
  if (v === '' || v === null || v === undefined) return null;
  const n = parseInt(String(v).trim(), 10);
  if (isNaN(n)) return null;
  return Math.max(lo, Math.min(hi, n));
}

export function normalizeFlexFilter(raw) {
  const sDef = DEFAULT_FLEX_FILTER.sources;
  const srcIn = (raw && raw.sources && typeof raw.sources === 'object') ? raw.sources : {};
  const sources = {
    broodActive: typeof srcIn.broodActive === 'boolean' ? srcIn.broodActive : sDef.broodActive,
    broodNew: typeof srcIn.broodNew === 'boolean' ? srcIn.broodNew : sDef.broodNew,
    raceRetired: typeof srcIn.raceRetired === 'boolean' ? srcIn.raceRetired : sDef.raceRetired,
    raceRetiringNow: typeof srcIn.raceRetiringNow === 'boolean' ? srcIn.raceRetiringNow : sDef.raceRetiringNow,
    editFoal: typeof srcIn.editFoal === 'boolean' ? srcIn.editFoal : sDef.editFoal
  };
  const ymRaw = String((raw && raw.yearMode) || 'NONE').toUpperCase();
  const yearMode = (ymRaw === 'ABS' || ymRaw === 'REL') ? ymRaw : 'NONE';
  const capIn = Number(raw && raw.preCap);
  const preCap = FLEX_PRECAP_OPTS.includes(capIn) ? capIn : (capIn >= 60 && capIn <= 1000 ? Math.round(capIn) : 320);
  const psRaw = String((raw && raw.preSort) || 'kodashi');
  const preSort = (psRaw === 'composite' || psRaw === 'newest') ? psRaw : 'kodashi';
  const minBLeft = (raw && Object.prototype.hasOwnProperty.call(raw, 'minBreedYearsLeft'))
    ? toOptInt_(raw.minBreedYearsLeft, 0, 25)
    : DEFAULT_FLEX_FILTER.minBreedYearsLeft;
  return {
    sources,
    yearMode,
    yearMin: toOptInt_(raw && raw.yearMin, 1900, 2050),
    yearMax: toOptInt_(raw && raw.yearMax, 1900, 2050),
    relMin: toOptInt_(raw && raw.relMin, -30, 10) ?? -10,
    relMax: toOptInt_(raw && raw.relMax, -30, 10) ?? 0,
    maxAge: toOptInt_(raw && raw.maxAge, 1, 30),
    minBreedYearsLeft: minBLeft,
    raceRetireMin: toOptInt_(raw && raw.raceRetireMin, 1950, 2050),
    raceRetireMax: toOptInt_(raw && raw.raceRetireMax, 1950, 2050),
    preCap,
    preSort
  };
}

export function getDefaultScoutPresets() {
  return [
    {
      id: 'sp_bed',
      name: '⚡純SP母床',
      builtIn: true,
      regionFilter: 'ALL',
      sysFilter: 'PURE_SP',
      sortBy: 'kodashi',
      sortDir: 'desc',
      useThresholds: true,
      th: Object.assign({}, DEFAULT_TH_BASE, { broodMinK: 7, raceMinK: 7 }),
      flex: normalizeFlexFilter({
        sources: { broodActive: true, broodNew: true, raceRetired: true, raceRetiringNow: false, editFoal: false },
        yearMode: 'NONE', maxAge: 16, minBreedYearsLeft: 0, preCap: 320, preSort: 'kodashi'
      })
    },
    {
      id: 'high_k',
      name: '💎高仔跳板',
      builtIn: true,
      regionFilter: 'ALL',
      sysFilter: 'NO_ST',
      sortBy: 'kodashi',
      sortDir: 'desc',
      useThresholds: true,
      th: Object.assign({}, DEFAULT_TH_BASE, { broodMinK: 9, raceMinK: 8 }),
      flex: normalizeFlexFilter({
        sources: { broodActive: true, broodNew: true, raceRetired: true, raceRetiringNow: false, editFoal: false },
        yearMode: 'NONE', maxAge: 16, minBreedYearsLeft: 0, preCap: 320, preSort: 'kodashi'
      })
    },
    {
      id: 'pre68',
      name: '🎬開局前≤68',
      builtIn: true,
      regionFilter: 'ALL',
      sysFilter: 'NO_ST',
      sortBy: 'kodashi',
      sortDir: 'desc',
      useThresholds: true,
      th: Object.assign({}, DEFAULT_TH_BASE, { broodMinK: 7, raceMinK: 7 }),
      flex: normalizeFlexFilter({
        sources: { broodActive: true, broodNew: true, raceRetired: true, raceRetiringNow: true, editFoal: true },
        yearMode: 'ABS', yearMin: 1958, yearMax: 1968, maxAge: null, minBreedYearsLeft: 4, preCap: 360, preSort: 'kodashi'
      })
    },
    {
      id: 'edit_1y',
      name: '✏️本輪Edit',
      builtIn: true,
      regionFilter: 'ALL',
      sysFilter: 'NO_ST',
      sortBy: 'max',
      sortDir: 'desc',
      useThresholds: true,
      th: Object.assign({}, DEFAULT_TH_BASE, { broodMinK: 7, raceMinK: 7 }),
      flex: normalizeFlexFilter({
        sources: { broodActive: false, broodNew: true, raceRetired: false, raceRetiringNow: false, editFoal: true },
        yearMode: 'NONE', maxAge: null, minBreedYearsLeft: 0, preCap: 320, preSort: 'composite'
      })
    }
  ];
}

export function normalizeScoutPreset(raw, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim().slice(0, 24);
  if (!name) return null;
  const id = String(raw.id || `usr_${idx + 1}`).trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) || `usr_${idx + 1}`;
  const reg = ['ALL', 'JP', 'US', 'EU'].includes(raw.regionFilter) ? raw.regionFilter : 'ALL';
  const sys = ['ALL', 'NO_ST', 'PURE_SP'].includes(raw.sysFilter) ? raw.sysFilter : 'NO_ST';
  const sortBy = String(raw.sortBy || 'kodashi');
  const sortDir = raw.sortDir === 'asc' ? 'asc' : 'desc';
  const thIn = (raw.th && typeof raw.th === 'object') ? raw.th : {};
  const th = Object.assign({}, DEFAULT_TH_BASE, thIn);
  return {
    id, name,
    builtIn: Boolean(raw.builtIn),
    regionFilter: reg,
    sysFilter: sys,
    sortBy,
    sortDir,
    useThresholds: raw.useThresholds !== false,
    th,
    flex: normalizeFlexFilter(raw.flex)
  };
}

function lsGetSafe_(k) {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null; } catch { return null; }
}
function lsSetSafe_(k, v) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(k, String(v)); } catch {}
}

export function loadLocalFlexState() {
  const raw = lsGetSafe_(LS_FLEX_STATE_KEY);
  if (!raw) return normalizeFlexFilter(DEFAULT_FLEX_FILTER);
  try { return normalizeFlexFilter(JSON.parse(raw)); } catch { return normalizeFlexFilter(DEFAULT_FLEX_FILTER); }
}

export function saveLocalFlexState(flex) {
  const norm = normalizeFlexFilter(flex);
  lsSetSafe_(LS_FLEX_STATE_KEY, JSON.stringify(norm));
  return norm;
}

export function saveLocalScoutPresets(presets) {
  const clean = (Array.isArray(presets) ? presets : []).map((p, i) => normalizeScoutPreset(p, i)).filter(Boolean).slice(0, MAX_CUSTOM_SCOUT_PRESETS);
  lsSetSafe_(LS_PRESETS_LOCAL_KEY, JSON.stringify(clean));
  return clean;
}

export function loadMatrixScoutPresets(ctx = APP) {
  let raw = getSchedParam(MATRIX_PRESETS_PARAM_KEY, '', ctx);
  let arr = null;
  if (raw) {
    try { arr = typeof raw === 'object' ? raw : JSON.parse(String(raw)); } catch { arr = null; }
  }
  if (!Array.isArray(arr) || !arr.length) {
    const lsRaw = lsGetSafe_(LS_PRESETS_LOCAL_KEY);
    if (lsRaw) {
      try { arr = JSON.parse(lsRaw); } catch { arr = null; }
    }
  }
  if (!Array.isArray(arr) || !arr.length) return getDefaultScoutPresets();
  const seen = new Set(), out = [];
  arr.forEach((item, i) => {
    const n = normalizeScoutPreset(item, i);
    if (n && !seen.has(n.id)) { seen.add(n.id); out.push(n); }
  });
  return out.length ? out.slice(0, MAX_CUSTOM_SCOUT_PRESETS) : getDefaultScoutPresets();
}

export function upsertScoutPreset(list = [], rawPreset = null) {
  const base = (Array.isArray(list) ? list : getDefaultScoutPresets()).map((p, i) => normalizeScoutPreset(p, i)).filter(Boolean);
  const cand = normalizeScoutPreset(rawPreset, base.length);
  if (!cand) return { ok: false, error: 'INVALID_PRESET', presets: base };
  const byId = base.findIndex((x) => x.id === cand.id);
  const byName = base.findIndex((x) => x.name === cand.name);
  const hitIdx = byId >= 0 ? byId : byName;
  if (hitIdx >= 0) {
    const keepBuiltIn = base[hitIdx].builtIn;
    base[hitIdx] = Object.assign({}, cand, { id: base[hitIdx].id, builtIn: keepBuiltIn });
    return { ok: true, mode: 'updated', preset: base[hitIdx], presets: base };
  }
  if (base.length >= MAX_CUSTOM_SCOUT_PRESETS) {
    return { ok: false, error: `上限 ${MAX_CUSTOM_SCOUT_PRESETS} 組快選，請先刪除舊快選或覆蓋既有名稱`, presets: base };
  }
  const newId = `usr_${Date.now().toString(36).slice(-5)}_${base.length + 1}`;
  const created = Object.assign({}, cand, { id: newId, builtIn: false });
  base.push(created);
  return { ok: true, mode: 'created', preset: created, presets: base };
}

export function deleteScoutPreset(list = [], id = '') {
  const base = (Array.isArray(list) ? list : []).map((p, i) => normalizeScoutPreset(p, i)).filter(Boolean);
  const next = base.filter((x) => x.id !== id);
  return next.length ? next : getDefaultScoutPresets();
}

/**
 * 套用海選快選至矩陣狀態（嚴格非破壞性：絕不改動 mxState.sireKeys 與 mxState.ps5）
 */
export function applyScoutPresetToState(mxState, preset, normalizeThFn = null) {
  if (!mxState || !preset) return mxState;
  const p = normalizeScoutPreset(preset);
  if (!p) return mxState;
  if (mxState.marePool !== 'year_buy_both' && mxState.marePool !== 'master_ps5') {
    mxState.marePool = 'year_buy_both';
  }
  mxState.regionFilter = p.regionFilter;
  mxState.sysFilter = p.sysFilter;
  mxState.sortBy = p.sortBy;
  mxState.sortDir = p.sortDir;
  mxState.flexUseTh = Boolean(p.useThresholds);
  mxState.masterUseTh = Boolean(p.useThresholds);
  mxState.th = typeof normalizeThFn === 'function' ? normalizeThFn(p.th) : Object.assign({}, DEFAULT_TH_BASE, p.th);
  mxState.flex = normalizeFlexFilter(p.flex);
  mxState.activePresetId = p.id;
  if (mxState.marePool === 'master_ps5' && p.flex.yearMode === 'ABS') {
    if (p.flex.yearMin !== null) mxState.yearMin = p.flex.yearMin;
    if (p.flex.yearMax !== null) mxState.yearMax = p.flex.yearMax;
    mxState.exactYear = 'ALL';
  }
  return mxState;
}

export function countActiveFlexAdv(flex) {
  const f = normalizeFlexFilter(flex);
  let n = 0;
  if (f.yearMode !== 'NONE') n++;
  if (f.maxAge !== null) n++;
  if (f.minBreedYearsLeft !== null && f.minBreedYearsLeft > 0) n++;
  if (f.raceRetireMin !== null || f.raceRetireMax !== null) n++;
  if (f.preCap !== 320 || f.preSort !== 'kodashi') n++;
  return n;
}

/**
 * 評估單匹主庫母馬是否符合彈性海選條件（5源複選＋空值防呆＋絕對/相對生年＋年齡/繁退餘命/競退區間）
 */
export function evalFlexMareMatch(horse, src, pw, rawFlex, ctxObj = {}) {
  const f = normalizeFlexFilter(rawFlex);
  const gy = Number(ctxObj.gy) || 1972;
  const editTargetYear = Number(ctxObj.editTargetYear) || gy;
  const by = Number(horse && horse.birthYear) || 0;
  const rr = Number(horse && (horse.retireRaceYear || horse.retireYear)) || 0;
  const rb = Number(horse && horse.retireBreedYear) || 0;
  const rrValid = rr > 1800 && isRetireRaceYearValid(by, rr);
  const rbValid = rb > 1800 && isRetireBreedYearValid(by, rb, '牝', rrValid ? rr : 0);

  // 1. 5 源自由複選（全不勾 = 不限來源）
  const s = f.sources;
  const anySrc = s.broodActive || s.broodNew || s.raceRetired || s.raceRetiringNow || s.editFoal;
  if (anySrc) {
    const isBrood = Boolean(src && src.isBroodmareOnly);
    if (ctxObj.hasIntakeFilter) {
      const wantBrood = Boolean(s.broodActive || s.broodNew);
      const wantRace = Boolean(s.raceRetired || s.raceRetiringNow || s.editFoal);
      if (wantBrood && !wantRace && !isBrood) return false;
      if (wantRace && !wantBrood && isBrood) return false;
    } else {
      const hitBroodActive = s.broodActive && isBrood && pw.buyYear > 1800 && pw.buyYear <= gy;
      const hitBroodNew = s.broodNew && isBrood && pw.buyYear === gy;
      const hitRaceRet = s.raceRetired && !isBrood && rrValid && rr < gy;
      const hitRaceNow = s.raceRetiringNow && !isBrood && rrValid && rr === gy;
      const hitEditFoal = s.editFoal && !isBrood && (
        f.yearMode !== 'NONE'
          ? (!rrValid || rr > gy)
          : (pw.canEdit && by === editTargetYear)
      );
      if (!(hitBroodActive || hitBroodNew || hitRaceRet || hitRaceNow || hitEditFoal)) return false;
    }
  }

  // 2. 生年區間（絕對或隨遊戲年相對浮動）
  if (f.yearMode === 'ABS' && by > 1800) {
    if (f.yearMin !== null && by < f.yearMin) return false;
    if (f.yearMax !== null && by > f.yearMax) return false;
  } else if (f.yearMode === 'REL' && by > 1800) {
    const lo = f.relMin !== null ? (gy + f.relMin) : null;
    const hi = f.relMax !== null ? (gy + f.relMax) : null;
    if (lo !== null && by < lo) return false;
    if (hi !== null && by > hi) return false;
  }

  // 3. 年齡上限（空值=不限）
  if (f.maxAge !== null && pw.age !== null && pw.age > f.maxAge) return false;

  // 4. 繁退餘命下限（0=自動剔除已繁退；N=至少剩N年；缺繁退資料則放行防誤殺）
  if (f.minBreedYearsLeft !== null && rbValid) {
    if (rb < gy + f.minBreedYearsLeft) return false;
  }

  // 5. 競退年區間（專撈特定時期轉繁馬，如 1968~1971 COM代練）
  if (f.raceRetireMin !== null || f.raceRetireMax !== null) {
    if (!rrValid) return false;
    if (f.raceRetireMin !== null && rr < f.raceRetireMin) return false;
    if (f.raceRetireMax !== null && rr > f.raceRetireMax) return false;
  }

  return true;
}

export function detectStaleRanchForYear(ranch = [], gameYear = APP.gameYear) {
  const gy = Number(gameYear) || 1972;
  const liveSt = new Set(['在籍中', '現役中', '幼駒']);
  const hits = [];
  let maxBirthYear = 0;
  (ranch || []).forEach((h) => {
    if (!h || !liveSt.has(h.ranchStatus)) return;
    const by = Number(h.birthYear) || 0;
    if (by > gy + 2) {
      hits.push(h.nameJp || h.nameEn || '?');
      if (by > maxBirthYear) maxBirthYear = by;
    }
  });
  return { count: hits.length, maxBirthYear, samples: hits.slice(0, 5) };
}

export function rankAndCapMasterMares(list, preCap, preSort, helpers) {
  if (!Array.isArray(list) || list.length <= preCap) return list;
  const { specialMap, calcFit3Fn, compareGojuonFn, makeKeyFn } = helpers;
  const mode = preSort || 'composite';
  const copy = list.slice();
  if (mode === 'kodashi') {
    copy.sort((a, b) =>
      (Number(b.subOutput || 0) - Number(a.subOutput || 0))
      || (calcFit3Fn(b) - calcFit3Fn(a))
      || ((specialMap && specialMap.has(makeKeyFn(b)) ? 1 : 0) - (specialMap && specialMap.has(makeKeyFn(a)) ? 1 : 0))
      || compareGojuonFn(a.nameJp || '', b.nameJp || '')
    );
  } else if (mode === 'newest') {
    copy.sort((a, b) =>
      ((Number(b.birthYear) || 0) - (Number(a.birthYear) || 0))
      || (Number(b.subOutput || 0) - Number(a.subOutput || 0))
      || compareGojuonFn(a.nameJp || '', b.nameJp || '')
    );
  } else {
    const priOf = (x) => {
      const spBoost = (specialMap && specialMap.has(makeKeyFn(x))) ? 12 : 0;
      const uBoost = String(x.uniqueTrait || '').includes('[固]') ? 6 : 0;
      return Number(x.subOutput || 0) * 3 + calcFit3Fn(x) * 0.4 + spBoost + uBoost;
    };
    copy.sort((a, b) =>
      (priOf(b) - priOf(a))
      || (Number(b.subOutput || 0) - Number(a.subOutput || 0))
      || compareGojuonFn(a.nameJp || '', b.nameJp || '')
    );
  }
  return copy.slice(0, preCap);
}
