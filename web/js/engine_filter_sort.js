/**
 * WP10 2026 V5.5-A — Pure Zero-DOM Shared Filter, Multi-Sort, Marks, Rare/Popularity & Diagnostics Engine
 * 職責：
 * 1. 遊戲同款 5 級印記（★ ◎ ◯ ▲ △）備註讀寫與本機快取（01 表 41 欄零改表）
 * 2. 相對年齡（-1歲可Edit/0歲/目前歲數）、純繁殖與競技雙時窗、繁殖母馬引退倒數（免疫異常繁退年）
 * 3. 瞬消持總分（0~30）、PS5 7 類馬場適性、9 類距離適性、成長型、剛性基因分（Edit流神胚分）
 * 4. 分區零細／流行系統判定（JP/US/EU/世界，含 0% 零細與未填支配率分離）＋ 血統零細格數與母系全零細
 * 5. 祖先／系統後代追蹤、史實入種馬庫判定、防誤殺史實產駒提醒（防ロスト）
 * 6. 3 層多重排序引擎、預設組、本機記憶 ＋ 2.1 萬筆同名／年代錯亂／退役異常掃描器
 */
import { APP } from './api.js';
import { normKey, compareGojuon, classifyMasterSource, isAceHorse } from './engine_dict.js';
import { countAbilityFactors, cleanPlaceholder, mergeHorseWithMaster } from './engine_params.js';
import { isClassicalFakeYear1930, buildGraphIndex } from './engine_pedigree.js';
import { parseCoatInfo } from './engine_graph.js';
import { calcDirectSystemPct } from './engine_systems_1968.js';
export { DEFAULT_NOTABLE_FOAL_KODASHI, filterNotableFutureOffspring, formatFutureOffspringTag, formatFutureOffspringBadgeText } from './engine_breeding_extra.js';
import { isHorseHistorical, getRoleFromNote, setRoleTagInNote, ROLE_LIST, ROLE_LABELS, loadStrategyProfile, shouldShowByFillyPolicy, stripRanchPrefix } from './engine_strategy.js';
export { getRoleFromNote, setRoleTagInNote, ROLE_LIST, ROLE_LABELS };
export const MARK_LIST = ['', '★', '◎', '◯', '▲', '△'];
export const MARK_RANK = { '★': 5, '◎': 4, '◯': 3, '▲': 2, '△': 1, '': 0 };
const MARK_TAG_RE = /\[印:([★◎◯▲△])\]/;
const LOCAL_MARKS_KEY = 'wp10_v55_local_marks';
const SORT_SPEC_PREFIX = 'wp10_v55_sort_';
export const TRACK_COMBOS = ['芝◎ダ×', '芝◎ダ△', '芝◎ダ○', '芝◎ダ◎', '芝○ダ◎', '芝△ダ◎', '芝×ダ◎'];
export const DIST_CATEGORIES = ['万能', '万能・長', '万能・中', '万能・短', '長距離', 'クラシック', '中距離', 'マイル', '短距離'];
export const GROWTH_CATEGORIES = ['早熟', '早め', '普通', '遅め', '晩成', '覚醒', '鍋底'];
export const SORT_FIELD_DEFS = [
 { key: 'estSpAvg', label: '🎯 預估SP均標', defaultDir: 'desc' },
 { key: 'explosion', label: '💥 爆發力', defaultDir: 'desc', breedOnly: true },
 { key: 'composite', label: '⭐ 04綜合分', defaultDir: 'desc', breedOnly: true },
 { key: 'nicks', label: '🔗 ニックス階數', defaultDir: 'desc', breedOnly: true },
 { key: 'mark', label: '★ 印記(★~△)', defaultDir: 'desc' },
 { key: 'rigid', label: '🧬 剛性基因分(Edit流)', defaultDir: 'desc' },
 { key: 'kodashi', label: '💎 仔出', defaultDir: 'desc' },
 { key: 'fit3', label: '⚡ 瞬消持總分', defaultDir: 'desc' },
 { key: 'factor_cnt', label: '🧬 因子數', defaultDir: 'desc' },
 { key: 'age', label: '🎂 現在年齡', defaultDir: 'asc' },
 { key: 'birthYear', label: '📅 出生年', defaultDir: 'desc' },
 { key: 'sex', label: '⚥ 性別(牡→牝)', defaultDir: 'asc' },
 { key: 'rare_pct', label: '🧬 系統支配率(零細優先)', defaultDir: 'asc' },
 { key: 'ped_rare', label: '🔥 血統零細格數', defaultDir: 'desc' },
 { key: 'buy_year', label: '🛒 可買/入庫年', defaultDir: 'asc' },
 { key: 'speed', label: '⚡ 速度SP', defaultDir: 'desc' },
 { key: 'subtotal', label: '📊 サ計', defaultDir: 'desc' },
 { key: 'region', label: '🌍 區域(JP/US/EU)', defaultDir: 'asc' },
 { key: 'gojuon', label: '🔤 PS5五十音', defaultDir: 'asc' }
];
export const SORT_PRESETS = {
 breed_fit3: { label: '🎯 預估SP均標', levels: [{ key: 'estSpAvg', dir: 'desc' }, { key: 'explosion', dir: 'desc' }, { key: 'kodashi', dir: 'desc' }] },
 edit_gem: { label: '💎 仔出→均SP', levels: [{ key: 'kodashi', dir: 'desc' }, { key: 'estSpAvg', dir: 'desc' }, { key: 'fit3', dir: 'desc' }] },
 rare_hunt: { label: '🧬 零細→仔出', levels: [{ key: 'rare_pct', dir: 'asc' }, { key: 'kodashi', dir: 'desc' }, { key: 'age', dir: 'asc' }] },
 age_sex_kodashi: { label: '📅 年齡→五十音', levels: [{ key: 'age', dir: 'asc' }, { key: 'gojuon', dir: 'asc' }, { key: 'kodashi', dir: 'desc' }] },
 mark_first: { label: '★ 印記→均SP', levels: [{ key: 'mark', dir: 'desc' }, { key: 'estSpAvg', dir: 'desc' }, { key: 'kodashi', dir: 'desc' }] },
 exp_kodashi: { label: '💥 爆發→仔出', levels: [{ key: 'explosion', dir: 'desc' }, { key: 'kodashi', dir: 'desc' }, { key: 'fit3', dir: 'desc' }] },
 retire_clean: { label: '🧹 高齡換血(年齡↓→仔出↑)', levels: [{ key: 'age', dir: 'desc' }, { key: 'kodashi', dir: 'asc' }, { key: 'mark', dir: 'asc' }] },
 ps5_edit: { label: '📋 PS5照抄(生年→公母→五十音)', levels: [{ key: 'birthYear', dir: 'asc' }, { key: 'sex', dir: 'asc' }, { key: 'gojuon', dir: 'asc' }] }
};
export function makeHorseMarkKey(h) {
 if (!h) return '';
 return `${normKey(h.nameJp || h.nameEn || h.foalName)}_${Number(h.birthYear) || 0}`;
}
export function loadLocalMarks() {
 if (typeof localStorage === 'undefined') return {};
 try { return JSON.parse(localStorage.getItem(LOCAL_MARKS_KEY) || '{}') || {}; } catch { return {}; }
}
export function saveLocalMark(horse, mark) {
 const m = MARK_LIST.includes(mark) ? mark : '';
 const k = makeHorseMarkKey(horse);
 if (!k || typeof localStorage === 'undefined') return loadLocalMarks();
 const map = loadLocalMarks();
 if (m) map[k] = m;
 else delete map[k];
 try { localStorage.setItem(LOCAL_MARKS_KEY, JSON.stringify(map)); } catch {}
 return map;
}
export function getMarkFromNote(noteStr) {
 const m = String(noteStr || '').match(MARK_TAG_RE);
 return m ? m[1] : '';
}
export function setMarkTagInNote(noteStr, mark) {
 const valid = MARK_LIST.includes(mark) ? mark : '';
 const cleaned = String(noteStr || '')
 .replace(/\[印:[★◎◯▲△]\]\s*/g, '')
 .replace(/｜\s*｜+/g, '｜')
 .replace(/^｜+|｜+$/g, '')
 .trim();
 if (!valid) return cleaned;
 const aceMatch = cleaned.match(/^(\[👑主力\]\s*)(.*)$/);
 if (aceMatch) return `${aceMatch[1]}[印:${valid}]${aceMatch[2] ? ' ' + aceMatch[2] : ''}`.trim();
 return `[印:${valid}]${cleaned ? ' ' + cleaned : ''}`.trim();
}
export function getHorseMark(horse, localMarks = null) {
 if (!horse) return '';
 const fromNote = getMarkFromNote(horse.note);
 if (fromNote) return fromNote;
 const map = localMarks || loadLocalMarks();
 return map[makeHorseMarkKey(horse)] || '';
}
export function calcRelativeAge(birthYear, gameYear = APP.gameYear) {
 const by = Number(birthYear) || 0, gy = Number(gameYear) || 1972;
 if (by <= 1800) return null;
 return gy - by;
}
export function formatAgeBadgeText(birthYear, gameYear = APP.gameYear, editWindow = APP.editWindow, horseOrOpts = null) {
 const age = calcRelativeAge(birthYear, gameYear);
 if (age === null) return '';
 const minEditY = editWindow === 'BEFORE_APR' ? Number(gameYear) : Number(gameYear) + 1;
 const canEdit = Number(birthYear) >= minEditY;
 if (horseOrOpts && typeof horseOrOpts === 'object') {
 const plat = horseOrOpts.platform || 'PS5';
 const isHist = typeof horseOrOpts.isHistorical === 'boolean'
 ? horseOrOpts.isHistorical
 : isHorseHistorical(horseOrOpts, horseOrOpts.masterHit || null);
 if (plat === 'PS5' && !isHist) {
 if (age < 0) return `${age}歲🏠架空(不可Edit)`;
 if (age === 0) return `0歲🏠架空(不可Edit)`;
 return `${age}歲🏠架空`;
 }
 if (isHist && canEdit) {
 if (age < 0) return `${age}歲✏️史實(可Edit)`;
 if (age === 0) return `0歲✏️史實(可Edit)`;
 }
 }
 if (age < 0) return `${age}歲${canEdit ? '(可Edit)' : ''}`;
 if (age === 0) return `0歲${canEdit ? '(可Edit)' : '(今年)'}`;
 return `${age}歲`;
}
export function isRetireRaceYearValid(birthYear, retireRaceYear) {
 const by = Number(birthYear) || 0, ry = Number(retireRaceYear) || 0;
 if (ry <= 1800) return false;
 if (by <= 1800) return true;
 const diff = ry - by;
 return diff >= 2 && diff <= 15;
}
export function isRetireBreedYearValid(birthYear, retireBreedYear, sex = '牝', retireRaceYear = 0) {
 const by = Number(birthYear) || 0, rb = Number(retireBreedYear) || 0, rr = Number(retireRaceYear) || 0;
 if (rb <= 1800) return false;
 if (rr > 1800 && rb < rr) return false;
 if (by <= 1800) return true;
 const diff = rb - by;
 const maxAge = sex === '牡' ? 34 : 28;
 return diff >= 2 && diff <= maxAge;
}
export function getExactIntakeYear(horse, masterHit = null) {
 const h = horse || {}, m = masterHit || null;
 const by = Number(h.birthYear || (m && m.birthYear)) || 0;
 const rrH = Number(h.retireRaceYear || h.retireYear) || 0;
 if (rrH > 1800 && isRetireRaceYearValid(by, rrH)) return rrH + 1;
 const rrM = m ? (Number(m.retireRaceYear || m.retireYear) || 0) : 0;
 if (rrM > 1800 && isRetireRaceYearValid(by, rrM)) return rrM + 1;
 return null;
}
export function hasIntakeRangeFilter(f) {
 if (!f || typeof f !== 'object') return false;
 const hasLo = f.intakeMin !== '' && f.intakeMin !== null && f.intakeMin !== undefined && !isNaN(Number(f.intakeMin));
 const hasHi = f.intakeMax !== '' && f.intakeMax !== null && f.intakeMax !== undefined && !isNaN(Number(f.intakeMax));
 return hasLo || hasHi;
}
export function matchIntakeYearRange(horse, f, masterHit = null) {
 if (!hasIntakeRangeFilter(f)) return true;
 const iy = getExactIntakeYear(horse, masterHit);
 if (iy === null) return Boolean(f.intakeIncludeUnknown);
 const lo = (f.intakeMin !== '' && f.intakeMin !== null && f.intakeMin !== undefined) ? Number(f.intakeMin) : null;
 const hi = (f.intakeMax !== '' && f.intakeMax !== null && f.intakeMax !== undefined) ? Number(f.intakeMax) : null;
 if (lo !== null && !isNaN(lo) && iy < lo) return false;
 if (hi !== null && !isNaN(hi) && iy > hi) return false;
 return true;
}
export function resolveBoughtRanchStatus(horse, gameYear = APP.gameYear, src = null) {
 const gy = Number(gameYear) || 1968;
 const s = src || classifyMasterSource(horse || {});
 if (s.isBroodmareOnly) return '在籍中';
 const by = Number(horse && horse.birthYear) || 0;
 const rr = Number(horse && (horse.retireRaceYear || horse.retireYear)) || 0;
 if (rr > 1800 && isRetireRaceYearValid(by, rr) && rr < gy) return '在籍中';
 if (by > 1800) {
 const age = gy - by;
 if (age >= 5) return '在籍中';
 if (age >= 2) return '現役中';
 }
 return '幼駒';
}
export function classifyPurchaseWindow(horse, gameYear = APP.gameYear, editWindow = APP.editWindow) {
 const yr = Number(gameYear) || 1972;
 const by = Number(horse && horse.birthYear) || 0;
 const src = classifyMasterSource(horse || {});
 const isBeforeApr = editWindow === 'BEFORE_APR';
 const minEditY = isBeforeApr ? yr : yr + 1;
 const canEdit = by > 1800 && by >= minEditY;
 const age = calcRelativeAge(by, yr);
 let buyYear = by;
 if (src.isBroodmareOnly) {
 const rr = Number(horse && (horse.retireRaceYear || horse.retireYear)) || 0;
 buyYear = isRetireRaceYearValid(by, rr) ? (rr + 1) : (src.directBuyYear || (by ? by + 4 : 0));
 }
 const buyNow = src.isBroodmareOnly
 ? (buyYear === yr)
 : (src.region === 'JP' ? by === yr : (by === yr || by === yr - 1));
 const editDeadlineNow = by > 1800 && (isBeforeApr ? (by === yr || by === yr + 1) : (by === yr + 1));
 let urgency = 'FUTURE';
 if (editDeadlineNow && canEdit) urgency = 'EDIT_NOW';
 else if (buyNow) urgency = 'BUY_NOW';
 else if (buyYear > 0 && buyYear < yr) urgency = 'PAST';
 const yearsUntilBuy = buyYear > 1800 ? (buyYear - yr) : null;
 const sourceLabel = src.isBroodmareOnly
 ? `🔒純繁殖(不參賽・${buyYear || '?'}入庫${buyNow ? '🔥今年可買' : (yearsUntilBuy > 0 ? `・剩${yearsUntilBuy}年` : '')})`
 : (src.isSuperHorse ? '⚡超級馬SH' : (src.region === 'JP' ? `🏇日本競技(${by || '?'}買)` : `🌍海外競技(${by || '?'}~${by ? by + 1 : '?'}買)`));
 return { src, age, canEdit, editDeadlineNow, buyYear, buyNow, yearsUntilBuy, urgency, sourceLabel };
}
export function calcBroodmareRetireCountdown(horse, gameYear = APP.gameYear, masterHit = null) {
 const yr = Number(gameYear) || 1972;
 const by = Number(horse && horse.birthYear) || 0;
 const age = calcRelativeAge(by, yr);
 if (horse && horse.ranchStatus === '在籍中') {
 const lastBreedYear = by > 1800 ? by + 22 : 0;
 const retireYear = by > 1800 ? by + 23 : 0;
 const seasonsLeft = lastBreedYear > 1800 ? Math.max(0, lastBreedYear - yr + 1) : null;
 const goldenYearsLeft = by > 1800 ? Math.max(0, (by + 19) - yr + 1) : null;
 let level = 'normal';
 if (age !== null) {
 if (age >= 20 || (seasonsLeft !== null && seasonsLeft <= 2)) level = 'danger';
 else if (age >= 15 || (seasonsLeft !== null && seasonsLeft <= 4)) level = 'warn';
 else level = 'ok';
 }
 const label = seasonsLeft === 1 ? '最後1季(22歲最後配種)' : (seasonsLeft === 0 ? '定年引退(23歲)' : `自家定年23歲・剩${seasonsLeft}季`);
 return { age, lastBreedYear, retireYear, yearsLeft: seasonsLeft, seasonsLeft, goldenYearsLeft, isOwnRanch: true, isEstimated: false, level, label };
 }
 const rawRb = Number((horse && horse.retireBreedYear) || (masterHit && masterHit.retireBreedYear)) || 0;
 const rawRr = Number((horse && horse.retireRaceYear) || (masterHit && masterHit.retireRaceYear)) || 0;
 const validRb = isRetireBreedYearValid(by, rawRb, '牝', rawRr) ? rawRb : 0;
 const retireYear = validRb || (by > 1800 ? by + 22 : 0);
 const yearsLeft = retireYear > 1800 ? Math.max(0, retireYear - yr) : null;
 let level = 'normal';
 if (age !== null) {
 if (age >= 20 || (yearsLeft !== null && yearsLeft <= 1)) level = 'danger';
 else if (age >= 15 || (yearsLeft !== null && yearsLeft <= 3)) level = 'warn';
 else level = 'ok';
 }
 const label = retireYear > 1800 ? `CPU繁退:${retireYear}${validRb ? '' : '(估)'}` : '';
 return { age, lastBreedYear: retireYear, retireYear, yearsLeft, seasonsLeft: yearsLeft, goldenYearsLeft: null, isOwnRanch: false, isEstimated: !validRb, level, label };
}
export function calcFit3Total(h) {
 if (!h) return 0;
 return (Number(h.shun) || 0) + (Number(h.ji) || 0) + (Number(h.sho) || 0);
}
export function classifyTrackCombo(h) {
 const t = cleanPlaceholder(h && h.turf) || '-', d = cleanPlaceholder(h && h.dirt) || '-';
 const exact = `芝${t}ダ${d}`;
 if (TRACK_COMBOS.includes(exact)) return exact;
 if (t === '◎') return d === '○' ? '芝◎ダ○' : (d === '△' || d === '▲' ? '芝◎ダ△' : '芝◎ダ×');
 if (d === '◎') return t === '○' ? '芝○ダ◎' : (t === '△' || t === '▲' ? '芝△ダ◎' : '芝×ダ◎');
 return '其他';
}
export function classifyDistCategory(h) {
 const minD = Number(h && h.minDist) || 0, maxD = Number(h && h.maxDist) || 0;
 if (!minD && !maxD) return '不明';
 const span = maxD - minD;
 if (minD <= 1400 && maxD >= 2600) return '万能';
 if (span >= 1000) {
 if (maxD >= 2600) return '万能・長';
 if (minD <= 1400) return '万能・短';
 return '万能・中';
 }
 if (maxD <= 1600) return '短距離';
 if (minD <= 1500 && maxD <= 2000) return 'マイル';
 if (minD >= 2200 || maxD >= 2800) return '長距離';
 if (minD <= 1900 && maxD >= 2400) return 'クラシック';
 return '中距離';
}
export function matchGrowthCategory(h, cat) {
 const g = String((h && h.growth) || '').trim();
 if (!cat || cat === 'ALL') return true;
 if (cat === '鍋底') return g.includes('鍋底');
 return g.includes(cat);
}
export function evalSystemPopularity(sys, regionMode = 'AUTO', horseRegion = 'JP', systemsRef = null) {
 if (!sys) return { status: 'UNKNOWN', pct: null, pctKnown: false, isRare: false, isPopular: false, regionUsed: 'WORLD' };
 const targetReg = regionMode === 'AUTO' ? (horseRegion || 'JP') : regionMode;
 const d = calcDirectSystemPct(sys, systemsRef || APP.systems, targetReg);
 if (!d.pctKnown) {
 const st = String(sys.status || '');
 if (/零細|滅亡|危/.test(st)) return { status: 'RARE', pct: 0, pctKnown: false, isRare: true, isPopular: false, regionUsed: targetReg };
 if (/流行/.test(st)) return { status: 'POPULAR', pct: 10, pctKnown: false, isRare: false, isPopular: true, regionUsed: targetReg };
 return { status: 'UNKNOWN', pct: null, pctKnown: false, isRare: false, isPopular: false, regionUsed: targetReg };
 }
 const isRare = d.pct < 2.0, isPopular = d.pct >= 10.0;
 return { status: isRare ? 'RARE' : (isPopular ? 'POPULAR' : 'NORMAL'), pct: d.pct, rawPct: d.rawPct, isParentDeducted: d.isParentDeducted, pctKnown: true, isRare, isPopular, regionUsed: targetReg };
}
export function calcHorseRareMetrics(horse, g, regionMode = 'AUTO') {
 const src = classifyMasterSource(horse || {});
 const hReg = (horse && horse.region) || src.region || 'JP';
 const sys = g.getSysOfHorse(horse);
 const sRef = g && g.sysByKey;
 const pop = evalSystemPopularity(sys, regionMode, hReg, sRef);
 const ped = g.resolvePed3(horse);
 const g3 = [ped.ff, ped.fm, ped.mf, ped.mm, ...(ped.g3Objs || [])];
 let ped3RareCount = 0;
 g3.forEach((o) => {
 if (!o || o._yearConflict) return;
 const s = g.getSysOfHorse(o);
 if (s && evalSystemPopularity(s, regionMode, hReg, sRef).isRare) ped3RareCount++;
 });
 const damChain = [ped.m, ped.mm, ped.g3Objs && ped.g3Objs[7]];
 const damLineAllRare = damChain.every((o) => o && !o._yearConflict && evalSystemPopularity(g.getSysOfHorse(o), regionMode, hReg, sRef).isRare);
 const label = pop.isRare
 ? `🧬零細(${pop.regionUsed}${pop.pctKnown ? ` ${pop.pct}%` : ''})`
 : (pop.isPopular ? `🔥流行(${pop.regionUsed} ${pop.pct}%)` : '');
 return Object.assign({}, pop, { sysName: sys ? sys.jp : '不明', ped3RareCount, damLineAllRare, label });
}
export function calcRigidGeneScore(horse, g, ctx = APP) {
 if (!horse) return 0;
 const eff = mergeHorseWithMaster(horse, g && typeof g.lookupMasterExact === 'function' ? g.lookupMasterExact(horse) : null);
 const kd = Number(eff.subOutput || 0);
 const fit3 = calcFit3Total(eff);
 const ci = parseCoatInfo(eff.coat, ctx, eff);
 const facCnt = countAbilityFactors(eff);
 const facTxt = Array.isArray(eff.factors) ? eff.factors.join(' ') : String(eff.factorsRaw || '');
 const hasSpFac = /スピ|speed/i.test(facTxt);
 const hasUnique = String(eff.uniqueTrait || '').includes('[固]');
 const sys = g ? g.getSysOfHorse(eff) : null;
 const isSt = Boolean(sys && (sys.sysType === 'ST' || sys.blocked));
 const isSp = Boolean(sys && sys.sysType === 'SP' && !sys.blocked);
 const rare = g ? calcHorseRareMetrics(eff, g, 'AUTO') : { isRare: false };
 let score = kd * 6.0 + fit3 * 1.15;
 if (ci.hits.some((x) => x.key === 'WHITE')) score += 18;
 else if (ci.isRare) score += ci.maxBonus * 0.45;
 if (hasUnique) score += 6;
 if (facCnt >= 2) score += 7;
 else if (facCnt === 1) score += 3;
 if (hasSpFac) score += 3;
 if (isSp) score += 5;
 if (isSt) score -= 22;
 if (rare.isRare) score += 3;
 if (String(eff.growth || '').includes('鍋底')) score += 2;
 return Number(score.toFixed(1));
}
export function buildMasterOffspringIndex(master = []) {
 const bySire = new Map(), byDam = new Map();
 const push = (map, rawName, h) => {
 const nk = normKey(rawName);
 if (!nk) return;
 let arr = map.get(nk);
 if (!arr) { arr = []; map.set(nk, arr); }
 arr.push(h);
 };
 for (let i = 0; i < master.length; i++) {
 const h = master[i];
 if (!h) continue;
 const src = classifyMasterSource(h);
 if (src.isExternalAncestor || src.isRetireStub) continue;
 if (h.sireRaw) push(bySire, h.sireRaw, h);
 if (h.damRaw) push(byDam, h.damRaw, h);
 }
 return { bySire, byDam };
}
export function isFutureStallionCandidate(horse, offspringIdx, gameYear = APP.gameYear, editWindow = APP.editWindow) {
 if (!horse || horse.sex !== '牡') return { isHistoricalStud: false, isEditableStud: false, offspringCount: 0 };
 const by = Number(horse.birthYear) || 0;
 const rb = Number(horse.retireBreedYear) || 0;
 const rr = Number(horse.retireRaceYear) || 0;
 const ks = [normKey(horse.nameJp), normKey(horse.nameEn)].filter(Boolean);
 let offCnt = 0;
 if (offspringIdx && offspringIdx.bySire) {
 ks.forEach((k) => {
 const list = offspringIdx.bySire.get(k) || [];
 list.forEach((c) => {
 const cy = Number(c.birthYear) || 0;
 if (!by || !cy || (cy - by >= 4 && cy - by <= 34)) offCnt++;
 });
 });
 }
 const hasValidBreedRetire = isRetireBreedYearValid(by, rb, '牡', rr);
 const isHistoricalStud = hasValidBreedRetire || offCnt > 0 || Boolean(horse.stallionFactorTier);
 const minEditY = editWindow === 'BEFORE_APR' ? Number(gameYear) : Number(gameYear) + 1;
 const isEditableStud = by > 1800 && by >= minEditY;
 return { isHistoricalStud, isEditableStud, offspringCount: offCnt };
}
export function findFutureHistoricalOffspring(mare, offspringIdx, gameYear = APP.gameYear, minKodashi = 0) {
 if (!mare || mare.sex !== '牝' || !offspringIdx || !offspringIdx.byDam) return [];
 const gy = Number(gameYear) || 1972;
 const mBy = Number(mare.birthYear) || 0;
 const ks = [normKey(mare.nameJp), normKey(mare.nameEn)].filter(Boolean);
 const seen = new Set(), out = [];
 ks.forEach((k) => {
 (offspringIdx.byDam.get(k) || []).forEach((c) => {
 const cy = Number(c.birthYear) || 0;
 if (cy < gy) return;
 if (minKodashi > 0 && Number(c.subOutput || 0) < Number(minKodashi)) return;
 if (mBy > 1800 && (cy - mBy < 4 || cy - mBy > 26)) return;
 const cid = `${normKey(c.nameJp)}_${cy}`;
 if (seen.has(cid)) return;
 seen.add(cid);
 out.push(c);
 });
 });
 return out.sort((a, b) => (Number(a.birthYear) || 0) - (Number(b.birthYear) || 0));
}
export function matchAncestorOrSystem(horse, query, g) {
 if (!horse || !query || !query.target) return true;
 const target = String(query.target).trim();
 const mode = query.mode || 'any3'; // 'sire' | 'bms' | 'any3' | 'system'
 if (!target) return true;
 if (mode === 'system') {
 const sys = g.getSysOfHorse(horse);
 if (!sys) return false;
 const tk = normKey(target.replace(/系$/, ''));
 return [sys.jp, sys.key, g.getParentSysName(sys)].some((n) => normKey(String(n || '').replace(/系$/, '')) === tk || g.namesMatchAlias(n, target));
 }
 const ped = g.resolvePed3(horse);
 const hitNode = (n) => Boolean(n && !n._yearConflict && (g.namesMatchAlias(n.nameJp, target) || g.namesMatchAlias(n.nameEn, target)));
 if (mode === 'sire') return hitNode(ped.f) || (Boolean(horse.sireRaw) && g.namesMatchAlias(horse.sireRaw, target));
 if (mode === 'bms') return hitNode(ped.mf);
 const allNodes = [ped.f, ped.m, ped.ff, ped.fm, ped.mf, ped.mm, ...(ped.g3Objs || [])];
 return allNodes.some(hitNode);
}
export function loadSavedSortSpec(scope, fallbackLevels) {
 const def = Array.isArray(fallbackLevels) ? fallbackLevels : [{ key: 'kodashi', dir: 'desc' }, { key: 'gojuon', dir: 'asc' }];
 if (typeof localStorage === 'undefined') return def;
 try {
 const raw = JSON.parse(localStorage.getItem(SORT_SPEC_PREFIX + scope) || 'null');
 if (Array.isArray(raw) && raw.length) return raw.slice(0, 3);
 } catch {}
 return def;
}
export function saveSortSpec(scope, levels) {
 if (typeof localStorage === 'undefined' || !Array.isArray(levels)) return;
 try { localStorage.setItem(SORT_SPEC_PREFIX + scope, JSON.stringify(levels.slice(0, 3))); } catch {}
}
export function getHorseSpeedNum(h) {
 if (!h) return 0;
 if (h.speed) return Number(h.speed) || 0;
 const g = String(h.spGrade || h.speedGrade || '').trim();
 const num = parseInt(g, 10);
 if (!isNaN(num)) return num;
 const map = { 'S+': 80, S: 78, 'A+': 76, A: 74, 'B+': 72, B: 70, 'C+': 68, C: 66, 'D+': 64, D: 62 };
 return map[g] || 0;
}
const REGION_ORDER = { JP: 1, US: 2, EU: 3 };
export function createMultiComparator(levels = [], getCtxVal = null) {
 const active = (levels || []).filter((lv) => lv && lv.key && lv.key !== 'none').slice(0, 3);
 return (a, b) => {
 for (let i = 0; i < active.length; i++) {
 const { key, dir } = active[i];
 const sign = dir === 'asc' ? 1 : -1;
 const va = getCtxVal ? getCtxVal(a, key) : a[key];
 const vb = getCtxVal ? getCtxVal(b, key) : b[key];
 if (key === 'gojuon') {
 const c = compareGojuon(va || '', vb || '');
 if (c !== 0) return c * sign;
 continue;
 }
 const na = (va === null || va === undefined || va === '') ? (dir === 'asc' ? 999999 : -999999) : Number(va);
 const nb = (vb === null || vb === undefined || vb === '') ? (dir === 'asc' ? 999999 : -999999) : Number(vb);
 if (na !== nb) return (na - nb) * sign;
 }
 const rMa = getCtxVal ? getCtxVal(a, 'mark') : undefined, rMb = getCtxVal ? getCtxVal(b, 'mark') : undefined;
 const ma = Number((rMa !== undefined ? rMa : (a && (MARK_RANK[getHorseMark(a)] || 0))) || 0);
 const mb = Number((rMb !== undefined ? rMb : (b && (MARK_RANK[getHorseMark(b)] || 0))) || 0);
 if (ma !== mb) return mb - ma;
 const aN = (getCtxVal ? getCtxVal(a, 'gojuon') : (a.nameJp || a.foalName || '')) || '';
 const bN = (getCtxVal ? getCtxVal(b, 'gojuon') : (b.nameJp || b.foalName || '')) || '';
 return compareGojuon(aN, bN);
 };
}
export function extractSortFieldValue(h, key, extra = {}) {
 const yr = Number(extra.gameYear || APP.gameYear) || 1972;
 switch (key) {
 case 'mark': return MARK_RANK[getHorseMark(h, extra.localMarks)] || 0;
 case 'age': return calcRelativeAge(h.birthYear, yr);
 case 'birthYear': return Number(h.birthYear) || 0;
 case 'sex': return h.sex === '牡' ? 1 : 2;
 case 'kodashi': return extra.res ? Number(extra.res.effKodashi || 0) : Number(h.subOutput || 0);
 case 'fit3': return calcFit3Total(h);
 case 'factor_cnt': return countAbilityFactors(h);
 case 'rigid': return extra.rigidScore !== undefined ? extra.rigidScore : (extra.graph ? calcRigidGeneScore(h, extra.graph, extra.ctx || APP) : 0);
 case 'estSpAvg': return extra.res ? Number(extra.res.estSpAvg || 0) : Number(((getHorseSpeedNum(h) || 55) / 3 + Number(h.subOutput || 0) * 1.7).toFixed(1));
 case 'explosion': return extra.res ? Number(extra.res.explosion) : -999;
 case 'composite': return extra.res ? Number(extra.res.compositeScore) : -999;
 case 'nicks': return extra.res ? (Number(extra.res.nicksChainLen || 0) * 10 + Number(extra.res.nicksBonus || 0)) : 0;
 case 'rare_pct': return extra.rare ? (extra.rare.pctKnown ? extra.rare.pct : 999) : 999;
 case 'ped_rare': return extra.rare ? Number(extra.rare.ped3RareCount || 0) : 0;
 case 'buy_year': return extra.pw ? Number(extra.pw.buyYear || 9999) : Number(h.birthYear || 9999);
 case 'speed': return getHorseSpeedNum(h);
 case 'subtotal': return Number(h.subTotal || 0);
 case 'region': return REGION_ORDER[h.region || (extra.pw && extra.pw.src.region) || 'JP'] || 9;
 case 'gojuon': return h.nameJp || h.foalName || h.nameEn || '';
 default: return 0;
 }
}
export function scanPedigreeAnomalies(ctx = APP, limit = 120) {
 const g = buildGraphIndex(ctx);
 const pool = [...(ctx.ranch || []).map((h) => ({ h, srcTag: '01牧場' })), ...(ctx.master || []).map((h) => ({ h, srcTag: '主庫' }))];
 const multiYearByName = new Map();
 g.byNameList.forEach((list, nk) => {
 const yrs = [...new Set(list.filter((c) => !isClassicalFakeYear1930(c)).map((c) => Number(c.birthYear) || 0).filter((y) => y > 1800))];
 if (yrs.length >= 2 && (Math.max(...yrs) - Math.min(...yrs)) > 5) multiYearByName.set(nk, yrs.sort((a, b) => a - b));
 });
 const yearAnomalies = [], retireAnomalies = [], homonymNoId = [];
 for (let i = 0; i < pool.length; i++) {
 const { h, srcTag } = pool[i];
 if (!h || isClassicalFakeYear1930(h)) continue;
 const cls = classifyMasterSource(h);
 if (srcTag === '主庫' && (cls.isExternalAncestor || cls.isRetireStub)) continue;
 const by = Number(h.birthYear) || 0;
 if (by > 1800) {
 if (Number(h.retireBreedYear) > 0 && !isRetireBreedYearValid(by, h.retireBreedYear, h.sex, h.retireRaceYear)) {
 if (retireAnomalies.length < limit) retireAnomalies.push({ srcTag, nameJp: h.nameJp, birthYear: by, sex: h.sex, field: '繁退', value: Number(h.retireBreedYear), diff: Number(h.retireBreedYear) - by });
 }
 if (Number(h.retireRaceYear) > 0 && !isRetireRaceYearValid(by, h.retireRaceYear)) {
 if (retireAnomalies.length < limit) retireAnomalies.push({ srcTag, nameJp: h.nameJp, birthYear: by, sex: h.sex, field: '競退', value: Number(h.retireRaceYear), diff: Number(h.retireRaceYear) - by });
 }
 }
 const p3 = g.resolvePed3(h);
 const checkEdge = (childY, parent, role) => {
 if (!parent) return;
 if (parent._yearConflict) {
 if (yearAnomalies.length < limit) yearAnomalies.push({ srcTag, nameJp: h.nameJp, birthYear: by, role, target: parent.nameJp, reason: '近代串台已隔離' });
 return;
 }
 if (isClassicalFakeYear1930(parent)) return;
 const py = Number(parent.birthYear) || 0;
 if (childY > 1800 && py > 1800) {
 const diff = childY - py;
 if (diff < 4 || diff > 35) {
 if (yearAnomalies.length < limit) yearAnomalies.push({ srcTag, nameJp: h.nameJp, birthYear: by, role, target: `${parent.nameJp}(${py})`, reason: `歲差${diff}歲` });
 }
 }
 };
 checkEdge(by, p3.f, '父');
 checkEdge(by, p3.m, '母');
 if (p3.f && !isClassicalFakeYear1930(p3.f)) { checkEdge(Number(p3.f.birthYear) || 0, p3.ff, '父父'); checkEdge(Number(p3.f.birthYear) || 0, p3.fm, '父母'); }
 if (p3.m && !isClassicalFakeYear1930(p3.m)) { checkEdge(Number(p3.m.birthYear) || 0, p3.mf, '母父'); checkEdge(Number(p3.m.birthYear) || 0, p3.mm, '母母'); }
 if (homonymNoId.length < limit) {
 if (h.sireRaw && !h.sireId && multiYearByName.has(normKey(h.sireRaw))) {
 homonymNoId.push({ srcTag, nameJp: h.nameJp, birthYear: by, role: '父無ID', target: h.sireRaw, years: multiYearByName.get(normKey(h.sireRaw)) });
 }
 if (h.damRaw && !h.damId && multiYearByName.has(normKey(h.damRaw))) {
 homonymNoId.push({ srcTag, nameJp: h.nameJp, birthYear: by, role: '母無ID', target: h.damRaw, years: multiYearByName.get(normKey(h.damRaw)) });
 }
 }
 }
 return {
 scannedCount: pool.length,
 yearAnomalies,
 retireAnomalies,
 homonymNoId,
 totalIssues: yearAnomalies.length + retireAnomalies.length + homonymNoId.length
 };
}
export const GOLDEN_OUTCROSS_LINES = [
 { key: 'MATCHEM', label: 'マッチェム(Man o\' War/Relic)', defaultOn: true, nonStOnly: false, keys: ['マッチェム', 'Matchem', 'マンノウォー', "Man o' War", 'レリック', 'Relic', 'インリアリティ', 'In Reality'] },
 { key: 'TOMFOOL', label: 'トムフール(Buckpasser)', defaultOn: true, nonStOnly: false, keys: ['トムフール', 'Tom Fool', 'バックパサー', 'Buckpasser'] },
 { key: 'TEDDY', label: 'テディ(Damascus)', defaultOn: true, nonStOnly: false, keys: ['テディ', 'Teddy', 'ダマスカス', 'Damascus', 'ブルリー', 'Bull Lea'] },
 { key: 'HIMYAR', label: 'ヒムヤー', defaultOn: true, nonStOnly: false, keys: ['ヒムヤー', 'Himyar', 'インテント', 'Intent', 'ホーリーブル', 'Holy Bull'] },
 { key: 'DANTE', label: 'ダンテ/ファイントップ(非ST)', defaultOn: true, nonStOnly: true, keys: ['ダンテ', 'Dante', 'ファイントップ', 'Fine Top', 'サンクタス', 'Sanctus'] },
 { key: 'FAIRWAY', label: 'フェアウェイ非ST(擴充)', defaultOn: false, nonStOnly: true, keys: ['フェアウェイ', 'Fairway', 'フェアトライアル', 'Fair Trial'] }
];
export const DEFAULT_GOLDEN_OUTCROSS_KEYS = GOLDEN_OUTCROSS_LINES.filter((x) => x.defaultOn).map((x) => x.key);
export function matchGoldenOutcrossLine(horse, selectedKeys, g) {
 if (!horse || !g) return null;
 const sel = selectedKeys instanceof Set ? selectedKeys : new Set(Array.isArray(selectedKeys) ? selectedKeys : []);
 if (!sel.size) return null;
 const sys = g.getSysOfHorse(horse);
 if (!sys) return null;
 const isSt = sys.sysType === 'ST' || Boolean(sys.blocked);
 const candNames = [sys.jp, sys.key, g.getParentSysName(sys)].filter(Boolean).map((n) => normKey(String(n).replace(/系$/, '')));
 for (let i = 0; i < GOLDEN_OUTCROSS_LINES.length; i++) {
 const def = GOLDEN_OUTCROSS_LINES[i];
 if (!sel.has(def.key)) continue;
 if (def.nonStOnly && isSt) continue;
 const defKeys = def.keys.map((k) => normKey(k));
 if (candNames.some((cn) => defKeys.includes(cn))) return def;
 }
 return null;
}
export function getCoreSaturatedParentLines(ctx = APP, g = null, profile = null) {
 const graph = g || buildGraphIndex(ctx);
 const prof = profile || loadStrategyProfile(ctx);
 const keys = new Set(), labels = [];
 const addSys = (hOrName) => {
 if (!hOrName) return;
 const sys = graph.getSysOfHorse(hOrName);
 if (!sys) return;
 const pName = graph.getParentSysName(sys) || sys.jp || sys.key;
 const pk = normKey(String(pName || '').replace(/系$/, ''));
 if (pk && !keys.has(pk)) { keys.add(pk); labels.push(String(pName)); }
 };
 (ctx.ranch || []).forEach((h) => {
 if (!h || h.sex !== '牡' || !['在籍中', '現役中', '幼駒'].includes(h.ranchStatus)) return;
 const mk = getHorseMark(h), role = getRoleFromNote(h.note);
 if (isAceHorse(h) || mk === '★' || mk === '◎' || role === '王牌' || role === '獨苗') addSys(h);
 });
 if (prof && prof.branches) {
 Object.values(prof.branches).forEach((b) => {
 (b && Array.isArray(b.anchors) ? b.anchors : []).forEach((nm) => addSys(graph.lookupHorse(nm) || nm));
 });
 }
 return { keys, labels };
}
export function isHorseInSaturatedLines(horse, saturatedSet, g) {
 if (!horse || !saturatedSet || !saturatedSet.size || !g) return false;
 const sys = g.getSysOfHorse(horse);
 if (!sys) return false;
 const pName = g.getParentSysName(sys) || sys.jp || sys.key;
 const pk = normKey(String(pName || '').replace(/系$/, ''));
 const sk = normKey(String(sys.jp || '').replace(/系$/, ''));
 return Boolean((pk && saturatedSet.has(pk)) || (sk && saturatedSet.has(sk)));
}
export function resolveCoreBranchSires(ctx = APP, g = null, profile = null) {
 const graph = g || buildGraphIndex(ctx);
 const prof = profile || loadStrategyProfile(ctx);
 const ranch = ctx.ranch || [];
 const out = [], seen = new Set();
 const pushSire = (s, tag) => {
 if (!s) return;
 const nk = normKey(s.nameJp || s.nameEn);
 if (!nk || seen.has(nk)) return;
 seen.add(nk);
 out.push({ sire: s, label: tag || stripRanchPrefix(s.nameJp || s.nameEn, ctx).slice(0, 4) });
 };
 if (prof && prof.branches) {
 ['A', 'B', 'C'].forEach((bk) => {
 const b = prof.branches[bk];
 const anc = b && Array.isArray(b.anchors) && b.anchors[0];
 if (!anc) return;
 const hit = ranch.find((h) => normKey(h.nameJp) === normKey(anc)) || graph.lookupHorse(anc);
 if (hit) pushSire(hit, `${bk}:${stripRanchPrefix(anc, ctx).slice(0, 3)}`);
 });
 }
 ranch.filter((h) => h.sex === '牡' && ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus)).forEach((h) => {
 if (out.length >= 4) return;
 const role = getRoleFromNote(h.note), mk = getHorseMark(h);
 if (role === '王牌' || role === '獨苗' || isAceHorse(h) || mk === '★') {
 if (normKey(h.nameJp) !== normKey(prof && prof.sireLineGoal && prof.sireLineGoal.founder)) pushSire(h, '');
 }
 });
 return out.slice(0, 4);
}
function collectPed3AncKeys_(horse, g) {
 const set = new Set();
 if (!horse) return set;
 const addNode = (o) => {
 if (!o || o._yearConflict) return;
 [o.nameJp, o.nameEn].forEach((nm) => {
 const nk = normKey(nm);
 if (!nk) return;
 const als = typeof g.getAliasKeys === 'function' ? g.getAliasKeys(nk) : [nk];
 als.forEach((ak) => set.add(ak));
 });
 };
 addNode(horse);
 const p = g.resolvePed3(horse);
 if (p) [p.f, p.m, p.ff, p.fm, p.mf, p.mm, ...(p.g3Objs || [])].forEach(addNode);
 return set;
}
export function calcSireBranchCompatibility(candSire, branchSires = [], g) {
 const totalBranches = Array.isArray(branchSires) ? branchSires.length : 0;
 if (!candSire || !totalBranches || !g) {
 return { passCount: 0, totalBranches, passBranches: [], blockedBranches: [], label: '-' };
 }
 const candAnc = collectPed3AncKeys_(candSire, g);
 const passBranches = [], blockedBranches = [];
 branchSires.forEach((item) => {
 const bSire = item && item.sire ? item.sire : item;
 const lbl = (item && item.label) || String((bSire && bSire.nameJp) || '?').slice(0, 4);
 const bAnc = collectPed3AncKeys_(bSire, g);
 let overlap = false;
 for (const k of candAnc) { if (bAnc.has(k)) { overlap = true; break; } }
 if (overlap) blockedBranches.push(lbl); else passBranches.push(lbl);
 });
 return {
 passCount: passBranches.length, totalBranches, passBranches, blockedBranches,
 label: `${passBranches.length}/${totalBranches}`
 };
}
export function findOwnedDamSelfBreed(horse, ranch = [], gameYear = APP.gameYear) {
 if (!horse || !horse.damRaw || !Array.isArray(ranch) || !ranch.length) return null;
 const by = Number(horse.birthYear) || 0, gy = Number(gameYear) || 1972;
 const breedYear = by > 1800 ? by - 1 : 0;
 if (breedYear > 0 && breedYear < gy) return null;
 const damKey = normKey(horse.damRaw);
 if (!damKey) return null;
 const hit = ranch.find((m) => {
 if (!m || m.sex !== '牝' || m.ranchStatus !== '在籍中') return false;
 if (normKey(m.nameJp) !== damKey && normKey(m.nameEn) !== damKey) return false;
 const mBy = Number(m.birthYear) || 0;
 if (by > 1800 && mBy > 1800) {
 const ageAtBirth = by - mBy;
 if (ageAtBirth < 4 || ageAtBirth > 23) return false;
 }
 return true;
 });
 if (!hit) return null;
 return {
 mare: hit, breedYear, sireRaw: horse.sireRaw || '',
 label: `🎁自家母馬自產(${breedYear ? `${breedYear}/5 ` : ''}${hit.nameJp}×${horse.sireRaw || '?'})`
 };
}
export function isMareAliveAtSireStudYear(mare, sireBirthYear, profile = null, ctx = APP) {
 if (!mare || mare.sex !== '牝') return false;
 if (!['在籍中', '現役中', '幼駒'].includes(mare.ranchStatus)) return false;
 const vis = shouldShowByFillyPolicy(mare, null, profile, ctx);
 if (!vis.visible) return false;
 const sBy = Number(sireBirthYear) || 0;
 if (sBy <= 1800) return true;
 const mBy = Number(mare.birthYear) || 0;
 if (mBy <= 1800) return true;
 const ageAtStud = (sBy + 4) - mBy;
 return ageAtStud >= 4 && ageAtStud <= 22;
}
export function preRankOutcrossCandidates(cands = [], opts = {}, ctx = APP) {
 const g = opts.graph || buildGraphIndex(ctx);
 const offIdx = opts.offspringIdx || null;
 const gy = Number(opts.gameYear || ctx.gameYear) || 1972;
 const ew = opts.editWindow || ctx.editWindow;
 const preferRareCoat = Boolean(opts.preferRareCoat);
 const limit = Number(opts.limit || 260);
 const scored = (cands || []).map((s) => {
 const kd = Number(s.subOutput || 0);
 const fit3 = calcFit3Total(s);
 const st = isFutureStallionCandidate(s, offIdx, gy, ew);
 const ci = parseCoatInfo(s.coat, ctx, s);
 const coatBoost = preferRareCoat && ci.isRare ? Math.round(ci.maxBonus * 0.5) : 0;
 const preScore = kd * 10 + fit3 * 1.2 + Math.min(20, st.offspringCount) * 1.5 + coatBoost;
 return { sire: s, kd, fit3, offspringCount: st.offspringCount, coatBoost, preScore };
 });
 scored.sort((a, b) => (b.preScore - a.preScore) || (b.kd - a.kd) || (b.fit3 - a.fit3) || (b.offspringCount - a.offspringCount));
 return scored.slice(0, limit).map((x) => x.sire);
}
