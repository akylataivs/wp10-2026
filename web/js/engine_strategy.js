// WP10 2026 V6.0 — Zero-DOM Strategy Profile, 2-Dim Tags (4-Tier Mark ★◎◯△ + 3 Multi-Select Tasks 建系/洗血/珍藏) & PS5 Evaluator
// DAG: api.js, engine_params.js, engine_dict.js, engine_pedigree.js ONLY
import { APP } from './api.js';
import { cleanPlaceholder, cleanHexGrade, parseMasterS7, countAbilityFactors, mergeHorseWithMaster } from './engine_params.js';
import { normKey, classifyMasterSource } from './engine_dict.js';
import { getSchedParam } from './engine_pedigree.js';

export const STRATEGY_PARAM_KEY = 'STRATEGY_PROFILE_V1';
export const BREED_ASSIGN_PARAM_KEY = 'BREED_ASSIGN_V1';
export const BRANCH_GOALS_PARAM_KEY = 'BRANCH_GOALS_V1';
export const CHRONICLE_PARAM_KEY = 'SAVE_CHRONICLE_V1';
export const FACILITY_MODES = ['CURRENT', 'NORM_3', 'NORM_6'];
export const FILLY_POLICIES = ['ELITE_ONLY', 'CULL_ALL'];

// V6.0 兩維度標籤常數
export const MARK_LIST_V6 = ['', '★', '◎', '◯', '△'];
export const MARK_RANK_V6 = { '★': 4, '◎': 3, '◯': 2, '△': 1, '': 0 };
export const MARK_LABELS_V6 = { '★': '★核心主力', '◎': '◎重要戰力', '◯': '◯觀察一般', '△': '△待清倉' };
export const TASK_LIST = ['建系', '洗血', '珍藏'];
export const TASK_LABELS = { '建系': '⚙️建系', '洗血': '🧪洗血', '珍藏': '🎀珍藏' };
export const TASK_SHORT = { '建系': '建', '洗血': '洗', '珍藏': '珍' };
export const PROTECTED_TASKS = Object.freeze(['建系', '洗血', '珍藏']);

// 向下相容常數（舊模組/舊測試零斷裂，建系納入保護）
export const ROLE_LIST = ['', '王牌', '備援', '副系', '獨苗', '建系', '洗血', '珍藏', '清倉'];
export const ROLE_LABELS = {
  '王牌': '👑王牌', '備援': '🛡️備援', '副系': '🌟副系', '獨苗': '🧬獨苗',
  '建系': '⚙️建系', '洗血': '🧪洗血', '珍藏': '🎀珍藏', '清倉': '❌清倉'
};
export const ROLE_RANK = { '王牌': 8, '備援': 7, '副系': 6, '獨苗': 5, '建系': 4, '洗血': 3, '珍藏': 2, '清倉': 1, '': 0 };
export const PROTECTED_ROLES = Object.freeze(['王牌', '備援', '副系', '獨苗', '建系', '洗血', '珍藏']);

const ROLE_RE = /\[角:(王牌|備援|副系|獨苗|建系|洗血|珍藏|清倉)\]/;
const TASK_RE = /\[任:([^\]]+)\]/;
const MARK_RE = /\[印:([★◎◯▲△])\]/;
const LEGACY_ROLE_TO_MARK = { '王牌': '★', '備援': '◎', '清倉': '△' };
const LEGACY_ROLE_TO_TASK = { '建系': '建系', '副系': '建系', '獨苗': '建系', '洗血': '洗血', '珍藏': '珍藏' };
const MARK_SET = new Set(['★', '◎', '◯', '▲', '△']);
const GR = Object.fromEntries(['G','G+','F','F+','E','E+','D','D+','C','C+','B','B+','A','A+','S','S+'].map((g, i) => [g, i]));
const H7 = [['shunpatsu','瞬'],['konjo','根'],['power','パ'],['junan','柔'],['seishin','精'],['kashikosa','賢'],['kenko','健']];

const defProfile = () => ({
  version: 1, platform: 'PS5', fictionalEditable: false,
  historicalEditPreset: { enabled: true, sp: '79', allSubParams: 'S+' },
  facilityMode: 'NORM_3', homebredFillyPolicy: 'ELITE_ONLY',
  sireLineGoal: { founder: 'トキノミノル', targetYear: 1975 },
  branches: {
    A: { region: 'JP', label: 'JP親#1', anchors: ['アキラディーゼル'] },
    B: { region: 'US', label: 'US親#2', anchors: ['アキラボイス'] },
    C: { region: 'EU', label: 'EU親#3', anchors: ['アキラエルベス'] },
    D: { region: 'ALL', label: '本家(不升親)', anchors: ['トキノミノル'] }
  }
});
export const DEFAULT_STRATEGY_PROFILE = Object.freeze(defProfile());
export const hasExplicitStrategyProfile = (ctx = APP) =>
  (ctx && Array.isArray(ctx.scheduleParams) ? ctx.scheduleParams : []).some((p) => p && p.key === STRATEGY_PARAM_KEY && String(p.value || '').trim() !== '');

export function normalizeStrategyProfile(raw) {
  const o = defProfile();
  if (!raw || typeof raw !== 'object') return o;
  if (raw.platform === 'PC' || raw.platform === 'PS5') o.platform = raw.platform;
  o.fictionalEditable = o.platform === 'PS5' ? false : Boolean(raw.fictionalEditable);
  const he = raw.historicalEditPreset;
  if (he && typeof he === 'object') {
    if (typeof he.enabled === 'boolean') o.historicalEditPreset.enabled = he.enabled;
    if (he.sp) o.historicalEditPreset.sp = String(he.sp);
    if (he.allSubParams) o.historicalEditPreset.allSubParams = String(he.allSubParams);
  }
  if (FACILITY_MODES.includes(raw.facilityMode)) o.facilityMode = raw.facilityMode;
  if (FILLY_POLICIES.includes(raw.homebredFillyPolicy)) o.homebredFillyPolicy = raw.homebredFillyPolicy;
  const sg = raw.sireLineGoal;
  if (sg && typeof sg === 'object') {
    if (sg.founder) o.sireLineGoal.founder = String(sg.founder).trim();
    const ty = Number(sg.targetYear); if (ty > 1968 && ty <= 2050) o.sireLineGoal.targetYear = ty;
  }
  if (raw.branches && typeof raw.branches === 'object') {
    ['A', 'B', 'C', 'D'].forEach((k) => {
      const b = raw.branches[k]; if (!b || typeof b !== 'object') return;
      o.branches[k] = {
        region: String(b.region || o.branches[k].region),
        label: String(b.label || o.branches[k].label),
        anchors: Array.isArray(b.anchors) ? b.anchors.filter(Boolean).map(String) : o.branches[k].anchors.slice()
      };
    });
  }
  return o;
}

export function loadStrategyProfile(ctx = APP) {
  const raw = getSchedParam(STRATEGY_PARAM_KEY, '', ctx);
  if (!raw) return defProfile();
  if (typeof raw === 'object') return normalizeStrategyProfile(raw);
  try { return normalizeStrategyProfile(JSON.parse(String(raw))); } catch { return defProfile(); }
}

export function upsertScheduleParam(sp, key, value, category = '戰略憲法', desc = '', opts = {}) {
  if (!Array.isArray(sp)) return { ok: false, error: 'SCHEDULE_PARAMS_NOT_LOADED', params: null };
  if (!opts.allowEmpty && !sp.length) return { ok: false, error: 'SCHEDULE_PARAMS_EMPTY_GUARD', params: null };
  const k = String(key || '').trim(); if (!k) return { ok: false, error: 'MISSING_PARAM_KEY', params: null };
  const ser = typeof value === 'string' ? value : JSON.stringify(value);
  const next = sp.map((r) => Object.assign({}, r)), i = next.findIndex((r) => r && r.key === k);
  if (i >= 0) { next[i].value = ser; if (category && !next[i].category) next[i].category = category; if (desc && !next[i].desc) next[i].desc = desc; }
  else next.push({ category, key: k, value: ser, desc });
  return { ok: true, key: k, value: ser, params: next };
}

export function pruneAssignYears(map, gameYear = APP.gameYear) {
  const gy = Number(gameYear) || 1972, keep = new Set([String(gy), String(gy + 1)]), out = {};
  if (!map || typeof map !== 'object') return out;
  Object.keys(map).forEach((yk) => { if (keep.has(String(yk)) && map[yk] && typeof map[yk] === 'object') out[String(yk)] = Object.assign({}, map[yk]); });
  return out;
}

// ==================== V6.0 兩維度讀寫與舊碼自動清洗 ====================
export function normalizeMarkV6(raw) {
  const s = String(raw || '').trim();
  if (s === '▲') return '◯';
  return MARK_LIST_V6.includes(s) ? s : '';
}

export function normalizeTasksV6(raw) {
  const arr = Array.isArray(raw) ? raw : String(raw || '').split(/[,，、\s]+/);
  const out = [];
  arr.forEach((x) => {
    const t = String(x || '').trim();
    const mapped = TASK_LIST.includes(t) ? t : (LEGACY_ROLE_TO_TASK[t] || '');
    if (mapped && !out.includes(mapped)) out.push(mapped);
  });
  return out.sort((a, b) => TASK_LIST.indexOf(a) - TASK_LIST.indexOf(b));
}

export function parseNoteV6(noteStr) {
  const raw = String(noteStr || '');
  const mHit = raw.match(MARK_RE);
  const rHit = raw.match(ROLE_RE);
  const tHit = raw.match(TASK_RE);
  const hasAce = raw.includes('[👑主力]');
  const legacyRole = rHit ? rHit[1] : '';
  let mark = mHit ? normalizeMarkV6(mHit[1]) : '';
  if (!mark) {
    if (hasAce || legacyRole === '王牌') mark = '★';
    else if (LEGACY_ROLE_TO_MARK[legacyRole]) mark = LEGACY_ROLE_TO_MARK[legacyRole];
  }
  const tasks = normalizeTasksV6(tHit ? tHit[1] : '');
  if (legacyRole && LEGACY_ROLE_TO_TASK[legacyRole] && !tasks.includes(LEGACY_ROLE_TO_TASK[legacyRole])) {
    tasks.push(LEGACY_ROLE_TO_TASK[legacyRole]);
  }
  tasks.sort((a, b) => TASK_LIST.indexOf(a) - TASK_LIST.indexOf(b));
  const rest = raw
    .replace(/\[👑主力\]\s*/g, '')
    .replace(/\[印:[★◎◯▲△]\]\s*/g, '')
    .replace(/\[角:[^\]]*\]\s*/g, '')
    .replace(/\[任:[^\]]*\]\s*/g, '')
    .replace(/｜\s*｜+/g, '｜')
    .replace(/^｜+|｜+$/g, '')
    .trim();
  return { mark, tasks, rest };
}

export function buildCleanNoteV6(mark, tasks, rest = '') {
  const parts = [];
  const vm = normalizeMarkV6(mark);
  const vt = normalizeTasksV6(tasks);
  if (vm) parts.push(`[印:${vm}]`);
  if (vt.length) parts.push(`[任:${vt.join(',')}]`);
  if (rest) parts.push(String(rest).trim());
  return parts.join(' ').trim();
}

export function getMarkV6(horseOrNote, localMarks = null) {
  if (!horseOrNote) return '';
  if (typeof horseOrNote === 'string') return parseNoteV6(horseOrNote).mark;
  const parsed = parseNoteV6(horseOrNote.note);
  if (parsed.mark) return parsed.mark;
  if (localMarks) {
    const k = `${normKey(horseOrNote.nameJp || horseOrNote.nameEn || horseOrNote.foalName)}_${Number(horseOrNote.birthYear) || 0}`;
    if (localMarks[k]) return normalizeMarkV6(localMarks[k]);
  }
  return '';
}

export function getTasksFromNote(noteStr) {
  return parseNoteV6(noteStr).tasks;
}

export function hasTaskInNote(noteStr, task) {
  return getTasksFromNote(noteStr).includes(task);
}

export function setMarkV6InNote(noteStr, mark) {
  const st = parseNoteV6(noteStr);
  return buildCleanNoteV6(normalizeMarkV6(mark), st.tasks, st.rest);
}

export function setTasksInNote(noteStr, tasks) {
  const st = parseNoteV6(noteStr);
  return buildCleanNoteV6(st.mark, normalizeTasksV6(tasks), st.rest);
}

export function toggleTaskInNote(noteStr, task) {
  const t = TASK_LIST.includes(task) ? task : (LEGACY_ROLE_TO_TASK[task] || '');
  if (!t) return String(noteStr || '');
  const st = parseNoteV6(noteStr);
  const next = st.tasks.includes(t) ? st.tasks.filter((x) => x !== t) : [...st.tasks, t];
  return buildCleanNoteV6(st.mark, next, st.rest);
}

export function isProtectedHorseV6(horse, localMarks = null) {
  if (!horse) return false;
  const mk = getMarkV6(horse, localMarks);
  if (mk === '★' || mk === '◎') return true;
  return getTasksFromNote(horse.note).length > 0;
}

export function isCullHorseV6(horse, localMarks = null) {
  if (!horse) return false;
  return getMarkV6(horse, localMarks) === '△';
}

// 向下相容舊角色 API（既有元件與測試不中斷）
export const getRoleFromNote = (note) => {
  const m = String(note || '').match(ROLE_RE);
  if (m) return m[1];
  const tasks = getTasksFromNote(note);
  if (tasks.length) return tasks[0];
  return '';
};

export function setRoleTagInNote(note, role) {
  const valid = ROLE_LIST.includes(String(role || '')) ? String(role || '') : '';
  const cl = String(note || '').replace(/\[角:[^\]]*\]\s*/g, '').replace(/｜\s*｜+/g, '｜').replace(/^｜+|｜+$/g, '').trim();
  if (!valid) return cl;
  const hm = cl.match(/^((?:\[👑主力\]\s*)?(?:\[印:[★◎◯▲△]\]\s*)?)(.*)$/);
  const hd = (hm && hm[1] || '').trim(), rest = (hm && hm[2] || '').trim();
  return hd ? `${hd} [角:${valid}]${rest ? ' ' + rest : ''}`.trim() : `[角:${valid}]${rest ? ' ' + rest : ''}`.trim();
}

export function normalizeMarkAndRoleArg(arg) {
  if (arg && typeof arg === 'object' && !Array.isArray(arg)) {
    const hm = Object.prototype.hasOwnProperty.call(arg, 'mark'), hr = Object.prototype.hasOwnProperty.call(arg, 'role');
    const ht = Object.prototype.hasOwnProperty.call(arg, 'tasks');
    const ms = hm ? String(arg.mark || '') : '', rs = hr ? String(arg.role || '') : '';
    return {
      hasMark: hm, mark: MARK_SET.has(ms) ? normalizeMarkV6(ms) : '',
      hasRole: hr, role: ROLE_LIST.includes(rs) ? rs : '',
      hasTasks: ht, tasks: ht ? normalizeTasksV6(arg.tasks) : []
    };
  }
  const raw = String(arg || '');
  if (raw.startsWith('TASKS:')) return { hasMark: false, mark: '', hasRole: false, role: '', hasTasks: true, tasks: normalizeTasksV6(raw.slice(6)) };
  if (raw.startsWith('ROLE:')) { const rs = raw.slice(5).trim(); return { hasMark: false, mark: '', hasRole: true, role: ROLE_LIST.includes(rs) ? rs : '', hasTasks: false, tasks: [] }; }
  return { hasMark: true, mark: MARK_SET.has(raw) ? normalizeMarkV6(raw) : '', hasRole: false, role: '', hasTasks: false, tasks: [] };
}

export function isOwnHomebredHorse(h, m01 = null, ctx = APP, mHit = null) {
  if (!h) return false;
  const src = m01 || h;
  const nm = normKey(src.nameJp || h.nameJp || h.foalName || '');
  const founder = normKey(getSchedParam('ANCESTOR_FOUNDER_NAME', 'トキノミノル', ctx));
  if (founder && nm === founder) return false;
  const el = String(src.editLocation || h.editLocation || '').trim();
  if (el === '自家架空') return true;
  if (el === '競走馬Edit' || el === '繁殖牝馬Edit' || el === '史實無改') return false;
  if (isHorseHistorical(src, mHit)) return false;
  const pfx = String(getSchedParam('RANCH_PREFIX_MAIN', 'アキラ', ctx) || 'アキラ').trim();
  const raw = String(src.nameJp || h.nameJp || h.foalName || '').trim();
  if (pfx && raw.startsWith(pfx)) return true;
  const note = `${src.note || ''} ${h.note || ''}`;
  if (/自家架空|自家生産|自家生產|自家産|自家產|天然牧場/.test(note)) return true;
  if (h.foalName && !mHit) return true;
  return !mHit;
}

export function isHorseHistorical(h, mHit = null) {
  if (!h) return false;
  if (typeof h.isHistorical === 'boolean') return h.isHistorical;
  const el = String(h.editLocation || '').trim();
  if (el === '自家架空') return false;
  if (el === '競走馬Edit' || el === '繁殖牝馬Edit' || el === '史實無改') return true;
  if (mHit && !classifyMasterSource(mHit).isRetireStub) return true;
  return Boolean(/^\d+$/.test(String(h.id || '').trim()) && Array.isArray(h.sources) && !h.sources.includes('自家'));
}

export const isHistoricalEditEnabled = (ctx = APP, prof = null) =>
  hasExplicitStrategyProfile(ctx) ? Boolean((prof || loadStrategyProfile(ctx)).historicalEditPreset?.enabled) : Boolean(ctx && ctx.editFlowMode);

export function isHorseEditedMax(h, prof = null, mHit = null, ctx = APP) {
  if (!h) return false;
  if (typeof h.isEditedSPlus === 'boolean') return h.isEditedSPlus;
  const el = String(h.editLocation || '').trim();
  if (el === '自家架空' || el === '史實無改') return false;
  if (String(h.spGrade || '').trim() === '79') return true;
  return isHistoricalEditEnabled(ctx, prof) && (el === '競走馬Edit' || el === '繁殖牝馬Edit' || isHorseHistorical(h, mHit));
}

export function resolveEffectiveHorse(h, mHit = null, prof = null, opts = {}, ctx = APP) {
  const merged = mergeHorseWithMaster(h || {}, mHit || null), p = prof || loadStrategyProfile(ctx), isHist = isHorseHistorical(h, mHit);
  if ((opts && opts.useEffectivePanel === false) || !isHorseEditedMax(h, p, mHit, ctx)) return Object.assign(merged, { _isHistorical: isHist, _isEditedMax: false });
  const sub = p.historicalEditPreset?.allSubParams || 'S+', sp = p.historicalEditPreset?.sp || '79';
  return Object.assign(merged, { spGrade: sp, speed: Number(sp) || 79, shunpatsu: sub, konjo: sub, power: sub, junan: sub, seishin: sub, kashikosa: sub, kenko: sub, _isHistorical: isHist, _isEditedMax: true });
}

export function isHistoricalMaxCapsule(h, mHit = null, prof = null, ctx = APP) {
  if (!h || String(h.editLocation || '').trim() === '自家架空') return false;
  if (cleanPlaceholder(h.spGrade || h.speedGrade || (h.speed ? String(h.speed) : '')) !== '79') return false;
  const s7 = parseMasterS7(h.s7);
  if (H7.every(([k]) => (cleanHexGrade(h[k]) || s7[k] || '') === 'S+') || h._isEditedMax) return true;
  return isHorseEditedMax(h, prof, mHit, ctx) && H7.every(([k]) => !cleanHexGrade(h[k]) && !s7[k]);
}

export function resolveFacilityBonus(effSire, opts = {}, perLv = 1, prof = null, ctx = APP) {
  const p = prof || loadStrategyProfile(ctx), fs = String((effSire && effSire.facilityTop10) || '');
  const rawBonus = (fs.includes('10傑') || fs.includes('+6')) ? perLv * 6 : (fs.includes('Lv3') ? perLv * 3 : (fs.includes('Lv2') ? perLv * 2 : (fs.includes('Lv1') ? perLv : 0)));
  const mode = opts.simTop10 ? 'NORM_6' : (FACILITY_MODES.includes(opts.facilityMode) ? opts.facilityMode : (p.facilityMode || 'NORM_3'));
  const bonus = (opts.simTop10 || mode === 'NORM_6') ? perLv * 6 : (mode === 'NORM_3' ? perLv * 3 : rawBonus);
  let label = '';
  if (bonus > 0) {
    if (opts.simTop10 || mode === 'CURRENT' || rawBonus === bonus) label = `種馬施設/10傑 (+${bonus})`;
    else if (mode === 'NORM_3') label = rawBonus === 0 ? `種馬施設/10傑 補+3 (+${bonus})` : `種馬施設/10傑 ${rawBonus > bonus ? '齊平' : '補'}+3(原+${rawBonus}) (+${bonus})`;
    else label = `種馬施設/10傑 齊平+6(原+${rawBonus}) (+${bonus})`;
  }
  return { mode, rawBonus, bonus, delta: bonus - rawBonus, label };
}

function spToRank(raw) {
  const s = cleanPlaceholder(raw).toUpperCase(); if (!s) return -1;
  if (GR[s] !== undefined) return GR[s];
  const n = Number(s); if (!isFinite(n) || n <= 0) return -1;
  return n >= 79 ? 15 : n >= 75 ? 14 : n >= 72 ? 13 : n >= 70 ? 12 : n >= 67 ? 11 : n >= 64 ? 10 : n >= 61 ? 9 : n >= 58 ? 8 : n >= 55 ? 7 : n >= 52 ? 6 : 4;
}

export function evaluateFictionalHorse(horse, opts = {}, ctx = APP) {
  const h = horse || {}, s7 = parseMasterS7(h.s7);
  const spRaw = cleanPlaceholder(h.spGrade || h.speedGrade || (h.speed ? String(h.speed) : '')), spRank = spToRank(spRaw);
  const subs = H7.map(([k, lbl]) => { const g = cleanHexGrade(h[k]) || s7[k] || ''; return { key: k, short: lbl, grade: g, rank: g ? GR[g] : -1 }; }).filter((x) => x.rank >= 0);
  const fit3 = (Number(h.shun) || 0) + (Number(h.ji) || 0) + (Number(h.sho) || 0);
  const abilFactorCnt = countAbilityFactors(h), roleTag = getRoleFromNote(h.note), prof = opts.strategyProfile || loadStrategyProfile(ctx);
  const isMale = h.sex === '牡', isMare = h.sex === '牝';
  const uniqueBms = Boolean(opts.isUniqueBms || h.isUniqueBms || roleTag === '獨苗' || hasTaskInNote(h.note, '建系'));
  const extSpec = Boolean(opts.isExtSpecialist || h.isExtSpecialist);
  const hasRareTrait = opts.hasRareTrait !== undefined ? Boolean(opts.hasRareTrait) : Boolean(cleanPlaceholder(h.uniqueTrait));
  const maxExp = Number(opts.maxExplosion !== undefined ? opts.maxExplosion : (h.maxExplosion || 0));
  const isFounderBuildTool = Boolean(isMale && prof.sireLineGoal && h.sireRaw && normKey(h.sireRaw) === normKey(prof.sireLineGoal.founder) && Number(h.birthYear) > 1800 && (Number(h.birthYear) + 3) < Number(prof.sireLineGoal.targetYear));
  if (spRank < 0 && !subs.length) return { tier: 'UNKNOWN', stage: 'NO_DATA', light: '⚪', label: '⚪待填面板', spRaw: '', cntE: 0, cntDp: 0, cntCp: 0, fit3, abilFactorCnt, holes: [], reasons: ['尚無原生能力資料'], isFounderBuildTool, compactSummary: '待填' };
  const cntE = subs.filter((x) => x.rank <= 5).length, cntDp = subs.filter((x) => x.rank <= 7).length, cntCp = subs.filter((x) => x.rank <= 9).length;
  const holes = subs.filter((x) => x.rank <= 9).sort((a, b) => a.rank - b.rank).map((x) => `${x.short}${x.grade}`);
  const compactSummary = `SP:${spRaw || '?'} ${holes.length ? `洞:${holes.join('/')}` : '零洞'}`;
  const mk = (tier, stage, light, label, reasons) => ({ tier, stage, light, label, spRaw, cntE, cntDp, cntCp, fit3, abilFactorCnt, holes, reasons, isFounderBuildTool, compactSummary });
  const rej = [];
  if (spRank >= 0 && spRank <= 8) rej.push(`SP<=${spRaw}`);
  if (cntE >= 2 && !(isMale && uniqueBms)) rej.push(`<=E+破洞${cntE}格`);
  if (cntDp >= 3) rej.push(`<=D+瑕疵${cntDp}格`);
  if (isMare && spRank >= 0 && spRank <= 10 && cntDp >= 1) rej.push('牝SP<=B有洞');
  if (isMare && spRank >= 0 && spRank <= 11 && cntDp >= 1 && cntCp >= 2) rej.push('牝SP<=B+且D+&C+');
  if (rej.length) return mk('REJECT', 'HARD_REJECT', '🔴', '🔴硬否決', rej);
  if (cntE === 0 && ((spRank >= 12 && cntDp === 0 && cntCp <= 1) || (spRank >= 12 && cntDp <= 1 && cntCp <= 1 && fit3 >= 17) || (spRank >= 11 && cntCp === 0 && fit3 >= 17))) {
    return mk('KEEP', 'MUST_KEEP', '🟢', '🟢必留', ['零<=E+洞', compactSummary, fit3 >= 17 ? `計${fit3}` : ''].filter(Boolean));
  }
  const hold = [];
  if (maxExp >= 30) hold.push(`爆${maxExp}>=30`);
  if (hasRareTrait) hold.push('稀有固有');
  if (abilFactorCnt >= 2) hold.push(`雙能力因子(${abilFactorCnt})`);
  if (uniqueBms) hold.push('空缺母父/建系');
  if (extSpec) hold.push('外父專武');
  if (isMale && fit3 >= 20) hold.push(`公馬計${fit3}>=20`);
  if (hold.length) return mk('HOLD', 'SAFETY_NET', '🟡', '🟡保底', hold);
  return mk('REJECT', 'FALLBACK_REJECT', '🔴', '🔴淘汰', ['未達必留且無保底項']);
}

export function suggestV6TagsFromFictionalEval(horse, ev = null, opts = {}, ctx = APP) {
  if (!horse) return { mark: '', tasks: [], reason: '無馬匹資料' };
  const r = ev || evaluateFictionalHorse(horse, opts, ctx);
  const coat = String(horse.coat || '');
  if (/白毛|尾花/.test(coat)) return { mark: '◎', tasks: ['珍藏'], reason: `稀有毛色(${coat})→◎＋🎀珍藏` };
  if (r.tier === 'KEEP') return { mark: '◎', tasks: [], reason: `🟢必留(${r.compactSummary})→◎重要戰力` };
  if (r.tier === 'HOLD') {
    const isSpec = r.abilFactorCnt >= 2 || Boolean(cleanPlaceholder(horse.uniqueTrait));
    return isSpec
      ? { mark: '◯', tasks: ['珍藏'], reason: `🟡保底(${r.reasons.join('/')})→◯＋🎀珍藏` }
      : { mark: '◎', tasks: [], reason: `🟡保底(${r.reasons.join('/')})→◎戰力留用` };
  }
  if (r.tier === 'REJECT') return { mark: '△', tasks: [], reason: `🔴${r.reasons.join('/')}→△待清倉` };
  return { mark: '', tasks: [], reason: '⚪待填面板・略過' };
}

export function suggestRoleFromFictionalEval(horse, ev = null, opts = {}, ctx = APP) {
  if (!horse) return { role: '', reason: '無馬匹資料' };
  const r = ev || evaluateFictionalHorse(horse, opts, ctx);
  const coat = String(horse.coat || '');
  if (/白毛|尾花/.test(coat)) return { role: '珍藏', reason: `稀有毛色(${coat})建議珍藏` };
  if (r.tier === 'KEEP') return { role: '備援', reason: `🟢必留(${r.compactSummary})→備援留用` };
  if (r.tier === 'HOLD') {
    const isSpec = r.abilFactorCnt >= 2 || Boolean(cleanPlaceholder(horse.uniqueTrait));
    return isSpec ? { role: '珍藏', reason: `🟡保底(${r.reasons.join('/')})→珍藏留用` } : { role: '備援', reason: `🟡保底(${r.reasons.join('/')})→備援留用` };
  }
  if (r.tier === 'REJECT') return { role: '清倉', reason: `🔴${r.reasons.join('/')}→建議清倉` };
  return { role: '', reason: '⚪待填面板・略過' };
}

export const formatCompactHoleSummary = (h, ev = null) => (ev || evaluateFictionalHorse(h)).compactSummary || '';

export function shouldShowByFillyPolicy(h, ev = null, prof = null, ctx = APP) {
  if (!h || h.sex !== '牝') return { visible: true, reason: 'NOT_FILLY' };
  if (isHorseHistorical(h, null)) return { visible: true, reason: 'HISTORICAL' };
  const mk = getMarkV6(h), tasks = getTasksFromNote(h.note), role = getRoleFromNote(h.note);
  if (mk === '★' || mk === '◎' || tasks.length > 0 || PROTECTED_ROLES.includes(role)) {
    return { visible: true, reason: 'MANUAL_KEEP' };
  }
  const p = prof || loadStrategyProfile(ctx);
  if (p.homebredFillyPolicy === 'CULL_ALL') return { visible: false, reason: 'POLICY_CULL_ALL' };
  const r = ev || evaluateFictionalHorse(h, { strategyProfile: p }, ctx);
  const keep = r.tier === 'KEEP' || r.tier === 'HOLD' || r.tier === 'UNKNOWN';
  return { visible: keep, reason: keep ? `FICT_${r.tier}` : 'FICT_REJECT' };
}
