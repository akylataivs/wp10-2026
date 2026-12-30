// WP10 2026 V6.0 — Zero-DOM Founder 3+1 Macro Snapshot, M×N Matrix, AI War Room Packet, Safe JSON Validator (incl. tasks & wishAdd) & PS5 Cards
import { APP } from './api.js';
import { cleanPlaceholder, mergeHorseWithMaster } from './engine_params.js';
import { normKey, compareGojuon, getHistoricalAlertsForYear, isAceHorse, classifyMasterSource } from './engine_dict.js';
import { buildGraphIndex, getSchedParam, getBannedRootList, getOutcrossSiresList, calcFounderGeneration, formatHorseName } from './engine_graph.js';
import { calcBreedingV51 } from './engine_breeding.js';
import {
  classifyPurchaseWindow, calcBroodmareRetireCountdown, buildMasterOffspringIndex,
  findFutureHistoricalOffspring, calcFit3Total, calcRelativeAge
} from './engine_filter_sort.js';
import {
  BRANCH_GOALS_PARAM_KEY, CHRONICLE_PARAM_KEY, ROLE_LIST, PROTECTED_ROLES, TASK_LIST,
  loadStrategyProfile, upsertScheduleParam, getRoleFromNote,
  getMarkV6, getTasksFromNote, hasTaskInNote, normalizeMarkV6, normalizeTasksV6, isProtectedHorseV6,
  isHorseHistorical, isHistoricalMaxCapsule, evaluateFictionalHorse, formatCompactHoleSummary
} from './engine_strategy.js';

export const AI_HISTORY_KEY = 'wp10_v56_ai_export_logs';
export const AI_SNAPSHOT_KEY = 'wp10_v56_ai_last_snapshot';
export const AI_SENT_KEY = 'wp10_v56_ai_sent_map';
export const MAX_CHRONICLE_LINES = 15;
export const MAX_HISTORY_ENTRIES = 20;

export const MEETING_PROMPTS = {
  MAR_EDIT: {
    id: 'MAR_EDIT', label: '📅 3/4週 Edit＆採購會議',
    prompt: '3/4週 Edit＆採購會議 — 請拍板今年必改史實馬、老母馬汰換(嚴禁誤賣防ロスト)與異質副系佈局，結尾附可匯入JSON'
  },
  APR_BREED: {
    id: 'APR_BREED', label: '📅 4/4週 5月配種全局會議',
    prompt: '4/4週 5月配種全局會議 — 請兼顧3+1分家缺口、本家D不誤升親與最高爆發，輸出本年配種＋備胎JSON'
  },
  DEC_RETIRE: {
    id: 'DEC_RETIRE', label: '📅 12/2週 退役、轉洲與建系會議',
    prompt: '12/2週 退役轉洲與建系會議 — 請裁定唯一雙因子退役母馬、3歲速退工具馬、留4歲王牌與JP⇄US⇄EU跨洲移籍JSON'
  },
  BUY_MARES: {
    id: 'BUY_MARES', label: '🛒 年度最佳母馬決選（繁殖庫＋競技庫）',
    prompt: '年度最佳母馬決選（繁殖庫＋競技庫）— 請從候選矩陣挑出最值得投資的母馬，兼顧純繁即戰力 vs 競技庫79/S+長壽潛力、百搭神母(AVG) vs 核彈專武(MAX)、三洲配置與防ロスト，結尾附 wishAdd JSON 以便一鍵回匯待買清單'
  }
};

const lsGet = (k) => { try { return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null; } catch { return null; } };
const lsSet = (k, v) => { try { if (typeof localStorage !== 'undefined') localStorage.setItem(k, String(v)); } catch {} };

export function loadBranchGoals(ctx = APP) {
  const raw = getSchedParam(BRANCH_GOALS_PARAM_KEY, '', ctx);
  if (!raw) return [];
  try {
    const arr = typeof raw === 'object' ? raw : JSON.parse(String(raw));
    if (!Array.isArray(arr)) return [];
    return arr.filter((x) => x && x.text).map((x, i) => ({
      id: String(x.id || `g_${i + 1}`),
      text: String(x.text).trim(),
      branchTag: String(x.branchTag || 'ALL'),
      linkedHorses: Array.isArray(x.linkedHorses) ? x.linkedHorses.filter(Boolean).map(String) : [],
      done: Boolean(x.done)
    }));
  } catch { return []; }
}

export function loadSaveChronicle(ctx = APP) {
  const raw = getSchedParam(CHRONICLE_PARAM_KEY, '', ctx);
  if (!raw) return [];
  try {
    const arr = typeof raw === 'object' ? raw : JSON.parse(String(raw));
    if (Array.isArray(arr)) return arr.map((s) => String(s || '').trim()).filter(Boolean).slice(-MAX_CHRONICLE_LINES);
  } catch {}
  return String(raw).split(/[\n｜|]+/).map((s) => s.trim()).filter(Boolean).slice(-MAX_CHRONICLE_LINES);
}

export function appendChronicleLine(lines = [], entry = '', maxLines = MAX_CHRONICLE_LINES) {
  const clean = String(entry || '').trim();
  const base = Array.isArray(lines) ? lines.map((s) => String(s || '').trim()).filter(Boolean) : [];
  if (!clean) return base.slice(-maxLines);
  const next = base.filter((x) => x !== clean);
  next.push(clean);
  return next.slice(-maxLines);
}

export function buildSaveParamPayload(scheduleParams, key, value, category = '始祖宏觀', desc = '') {
  return upsertScheduleParam(scheduleParams, key, value, category, desc);
}

function matchAnchorBranch_(horse, profile, g, ctx) {
  const branches = (profile && profile.branches) || {};
  const hNames = new Set([normKey(horse.nameJp), normKey(horse.sireRaw)].filter(Boolean));
  const ped = g ? g.resolvePed3(horse) : null;
  if (ped) [ped.f, ped.ff].forEach((n) => { if (n && n.nameJp) hNames.add(normKey(n.nameJp)); });
  for (const bk of ['A', 'B', 'C']) {
    const anchors = (branches[bk] && branches[bk].anchors) || [];
    if (anchors.some((a) => hNames.has(normKey(a)))) return bk;
  }
  const reg = horse.region || horse.origin || 'JP';
  for (const bk of ['A', 'B', 'C']) {
    if (branches[bk] && branches[bk].region === reg && calcFounderGeneration(horse, ctx) >= 2) return bk;
  }
  return 'D';
}

export function buildMareMeritMap(ctx = APP) {
  const byDam = new Map();
  const seen = new Set();
  const addChild = (c) => {
    if (!c || !c.damRaw) return;
    const nm = String(c.nameJp || c.foalName || '').trim();
    const by = Number(c.birthYear) || 0;
    if (!nm) return;
    const ck = `${normKey(nm)}_${by}`;
    if (seen.has(ck)) return;
    seen.add(ck);
    const dk = normKey(c.damRaw);
    if (!dk) return;
    let list = byDam.get(dk);
    if (!list) { list = []; byDam.set(dk, list); }
    const mk = getMarkV6(c);
    list.push({
      nameJp: nm, birthYear: by, sex: c.sex === '牡' ? '牡' : '牝',
      note: c.note || '', mark: mk, role: getRoleFromNote(c.note),
      isElite: isAceHorse(c) || mk === '★' || getRoleFromNote(c.note) === '王牌'
    });
  };
  (ctx.ranch || []).forEach((h) => { if (h && ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus)) addChild(h); });
  (ctx.activeHorses || []).forEach((h) => { if (h && !String(h.role || '').includes('已退役')) addChild(h); });
  (ctx.foals || []).forEach((f) => { if (f && !String(f.status || '').includes('捨棄')) addChild(f); });

  return {
    byDam,
    getForMare(mare) {
      if (!mare) return { total: 0, colts: 0, fillies: 0, names: [], keptDaughterCount: 0, needsDaughter: false, badgeText: '', title: '' };
      const mBy = Number(mare.birthYear) || 0;
      const ks = [normKey(mare.nameJp), normKey(mare.nameEn)].filter(Boolean);
      const kids = [];
      const kSeen = new Set();
      ks.forEach((k) => {
        (byDam.get(k) || []).forEach((c) => {
          if (mBy > 1800 && c.birthYear > 1800 && (c.birthYear - mBy < 4 || c.birthYear - mBy > 26)) return;
          const uid = `${normKey(c.nameJp)}_${c.birthYear}`;
          if (kSeen.has(uid)) return;
          kSeen.add(uid);
          kids.push(c);
        });
      });
      const eliteKids = kids.filter((c) => c.isElite);
      const colts = eliteKids.filter((c) => c.sex === '牡').length;
      const fillies = eliteKids.filter((c) => c.sex === '牝').length;
      const keptDaughterCount = kids.filter((c) => c.sex === '牝' && c.mark !== '△' && c.role !== '清倉').length;
      const total = eliteKids.length;
      const needsDaughter = total >= 2 && keptDaughterCount === 0;
      const names = eliteKids.map((c) => c.nameJp);
      const title = total > 0
        ? `主力產駒共${total}匹（牡${colts} / 牝${fillies}）：${names.join('、')}${needsDaughter ? '｜尚無留用直女，建議留1-2匹直女延續名牝系' : `｜已留直女${keptDaughterCount}匹`}`
        : '';
      return { total, colts, fillies, names, keptDaughterCount, needsDaughter, badgeText: total > 0 ? `🏅優${total}` : '', title };
    }
  };
}

export function buildFounderMacroSnapshot(ctx = APP, opts = {}) {
  const g = opts.graph || buildGraphIndex(ctx);
  const prof = opts.strategyProfile || loadStrategyProfile(ctx);
  const gy = Number(ctx.gameYear) || 1972;
  const founderName = (prof.sireLineGoal && prof.sireLineGoal.founder) || 'トキノミノル';
  const founderKey = normKey(founderName);
  const sysList = ctx.systems || [];
  const fSys = sysList.find((s) => normKey(s.jp) === founderKey || normKey(s.key) === founderKey) || null;
  const fStatus = fSys ? `${fSys.kind || '子'}/${fSys.status || '確立'}` : '未立';
  const pcts = {
    jp: fSys ? Number(fSys.jpPct || 0) : 0,
    us: fSys ? Number(fSys.usPct || 0) : 0,
    eu: fSys ? Number(fSys.euPct || 0) : 0,
    world: fSys ? Number(fSys.worldPct || 0) : 0
  };

  const ranch = ctx.ranch || [];
  const activeSires = ranch.filter((h) => h.sex === '牡' && h.ranchStatus === '在籍中' && calcFounderGeneration(h, ctx) >= 0);
  const regSires = { JP: 0, US: 0, EU: 0 };
  let totalValuationWan = 0, missingValuationCount = 0;
  activeSires.forEach((h) => {
    const reg = (h.region === 'US' || h.region === 'EU') ? h.region : 'JP';
    regSires[reg]++;
    const v = Number(h.valuationWan || 0);
    if (v > 0) totalValuationWan += v; else missingValuationCount++;
  });

  const branches = {};
  ['A', 'B', 'C', 'D'].forEach((k) => {
    const b = (prof.branches && prof.branches[k]) || { region: k === 'A' ? 'JP' : k === 'B' ? 'US' : k === 'C' ? 'EU' : 'ALL', label: k, anchors: [] };
    branches[k] = { key: k, region: b.region, label: b.label || k, anchors: b.anchors || [], sires: 0, prospects: 0 };
  });
  activeSires.forEach((h) => { branches[matchAnchorBranch_(h, prof, g, ctx)].sires++; });

  const seenProsp = new Set();
  const addProspect = (h) => {
    if (!h || h.sex !== '牡') return;
    const age = calcRelativeAge(h.birthYear, gy);
    if (age === null || age < 0 || age > 3) return;
    if (calcFounderGeneration(h, ctx) < 0) return;
    const k = `${normKey(h.nameJp)}_${Number(h.birthYear) || 0}`;
    if (seenProsp.has(k)) return;
    seenProsp.add(k);
    branches[matchAnchorBranch_(h, prof, g, ctx)].prospects++;
  };
  ranch.filter((h) => ['現役中', '幼駒'].includes(h.ranchStatus)).forEach(addProspect);
  (ctx.activeHorses || []).filter((h) => !String(h.role || '').includes('已退役')).forEach(addProspect);

  const branchDSublines = sysList.filter((s) => s && s.kind === '子' && normKey(s.parentJp) === founderKey && normKey(s.jp) !== founderKey && String(s.status || '').includes('確立')).length;
  const maxRegPct = Math.max(pcts.jp, pcts.us, pcts.eu);
  const dAlerts = [];
  if (maxRegPct >= 9.5) dAlerts.push(`🔴本家D單洲${maxRegPct.toFixed(1)}%≥9.5%(逼近12%升親線)`);
  if (pcts.world >= 7.5) dAlerts.push(`🔴本家D世界${pcts.world.toFixed(1)}%≥7.5%(逼近10%升親線)`);
  if (branchDSublines >= 1) dAlerts.push(`⚠️本家D旗下已立${branchDSublines}支子系(再立第2支將自動升親)`);
  const dStatus = dAlerts.length ? dAlerts.join('；') : '安全(未觸9.5%/7.5%/子系線)';

  const sublines = getOutcrossSiresList(ctx).slice(0, 5).map((o) => {
    const sHit = sysList.find((s) => normKey(s.jp) === normKey(o.name) || normKey(s.key) === normKey(o.name));
    return `${o.name}(${o.region}/${sHit ? sHit.status || '已立' : '未立'})`;
  });
  const radar3y = getHistoricalAlertsForYear(gy).map((a) => `${a.year}:${a.title.replace(/^[^\w\u3040-\u9faf]+/, '').slice(0, 20)}`);
  const goals = loadBranchGoals(ctx);
  const openGoals = goals.filter((x) => !x.done);
  const chronicle = loadSaveChronicle(ctx);
  const valNote = missingValuationCount > 0 ? `(尚有${missingValuationCount}匹未填種付料)` : '';

  const lines = [
    `founder: ${founderName}(${fStatus}) JP:${pcts.jp}%/US:${pcts.us}%/EU:${pcts.eu}%/世:${pcts.world}% | 始祖種馬:${activeSires.length}匹(JP${regSires.JP}/US${regSires.US}/EU${regSires.EU}) 種付料合計:${totalValuationWan}萬${valNote}`,
    `branches: A(${branches.A.region}/${branches.A.anchors[0] || '-'}):種${branches.A.sires}+預${branches.A.prospects} | B(${branches.B.region}/${branches.B.anchors[0] || '-'}):種${branches.B.sires}+預${branches.B.prospects} | C(${branches.C.region}/${branches.C.anchors[0] || '-'}):種${branches.C.sires}+預${branches.C.prospects} | D(本家不升親):種${branches.D.sires}+預${branches.D.prospects}`,
    `branchD_guard: ${dStatus}`,
    `sublines: ${sublines.length ? sublines.join(', ') : '無登記08副系'}`,
    `goals_open: ${openGoals.length ? openGoals.map((x) => `[${x.branchTag}:${x.text}]`).join(' ') : '無未完成目標'}`,
    `radar_3y: ${radar3y.length ? radar3y.join(' | ') : '近3年無重大轉性/魔王事件'}`,
    `chronicle(${chronicle.length}/${MAX_CHRONICLE_LINES}): ${chronicle.length ? chronicle.join(' ｜ ') : '尚無登錄'}`
  ];

  return {
    founderName, fStatus, pcts, activeSireCount: activeSires.length, regSires,
    totalValuationWan, missingValuationCount, branches, branchDSublines, dAlerts, dStatus,
    sublines, radar3y, goals, openGoals, chronicle, lines
  };
}

function shortSysLabel_(name, type, isRare) {
  const n = String(name || '不明').replace(/系$/, '').slice(0, 4);
  const t = type === 'SP' ? 'SP' : (type === 'ST' ? 'ST' : '無');
  return `${n}${t}${isRare ? '零' : ''}`;
}

export function buildMxNMatrix(sires = [], mares = [], opts = {}, ctx = APP) {
  const g = opts.graph || buildGraphIndex(ctx);
  const prof = opts.strategyProfile || loadStrategyProfile(ctx);
  const gy = Number(ctx.gameYear) || 1972;
  const offIdx = opts.offspringIdx || buildMasterOffspringIndex(ctx.master || []);
  const calcOpts = {
    graph: g, preset: ctx.preset || 'presetA',
    facilityMode: opts.facilityMode || prof.facilityMode || 'NORM_3',
    strategyProfile: prof,
    simTripleCrown: Boolean(opts.simTripleCrown),
    estKijun: Boolean(opts.estKijun),
    simEstablishedSires: Array.isArray(opts.simEstablishedSires) ? opts.simEstablishedSires : []
  };

  const sireMeta = (sires || []).filter(Boolean).map((s) => {
    const isOwn = calcFounderGeneration(s, ctx) >= 0 || String(s.editLocation || '') === '自家架空';
    const shortName = String(s.nameJp || s.nameEn || '?').replace(/^アキラ/, '').slice(0, 4);
    return { sire: s, isOwn, shortName };
  });

  const rows = (mares || []).filter(Boolean).map((m) => {
    const mHit = g.lookupMasterExact(m);
    const effM = mergeHorseWithMaster(m, mHit);
    const isHist = isHorseHistorical(m, mHit);
    const isMax = isHist && isHistoricalMaxCapsule(effM, mHit, prof, ctx);
    const fictEv = !isHist ? evaluateFictionalHorse(effM, { strategyProfile: prof }, ctx) : null;
    const retCd = calcBroodmareRetireCountdown(m, gy, mHit);
    const futFoals = findFutureHistoricalOffspring(mHit || m, offIdx, gy);
    const sys = g.getSysOfHorse(m);
    const fit3 = calcFit3Total(effM);
    const mark = getMarkV6(m);
    const tasks = getTasksFromNote(m.note);

    let bestOwn = null, bestExt = null, anyTriple = false, anyStripped = false;
    const cells = sireMeta.map((sm) => {
      const res = calcBreedingV51(sm.sire, m, calcOpts, ctx);
      const valid = !res.forbidden && !res.hasBlockedST;
      if (valid) {
        if (sm.isOwn && (!bestOwn || res.explosion > bestOwn.exp)) bestOwn = { name: sm.shortName, exp: res.explosion };
        if (!sm.isOwn && (!bestExt || res.explosion > bestExt.exp)) bestExt = { name: sm.shortName, exp: res.explosion };
      }
      if (res.isQualityTriple) anyTriple = true;
      if (res.strippedShippuHit) anyStripped = true;
      const isSp2 = (res.breakdown || []).some((b) => b.includes('SP昇華Lv2') || b.includes('SP昇華Lv3'));
      return { sire: sm.sire, shortName: sm.shortName, isOwn: sm.isOwn, res, isSp2 };
    });

    const outcrossSurpass = Boolean(bestExt && (!bestOwn || bestExt.exp > bestOwn.exp));
    const topParts = [];
    if (bestOwn) topParts.push(`自:${bestOwn.name}${bestOwn.exp}`);
    if (bestExt) topParts.push(`外:${bestExt.name}${bestExt.exp}${outcrossSurpass ? '⚡' : ''}`);
    const topCode = topParts.join('/') || '-';

    const stateStr = isMax ? '[79/S+]' : (!isHist ? formatCompactHoleSummary(effM, fictEv) : `SP:${cleanPlaceholder(effM.spGrade || effM.speed || '?')}`);
    const facShort = cleanPlaceholder(effM.factorsRaw || (Array.isArray(effM.factors) ? effM.factors.join(' ') : '')).slice(0, 8);
    const tags = [];
    if (mark) tags.push(`印:${mark}`);
    if (tasks.length) tags.push(`任:${tasks.join(',')}`);
    if (fictEv && fictEv.tier !== 'UNKNOWN') tags.push(fictEv.label);
    if (anyTriple) tags.push('三件套');
    if (outcrossSurpass) tags.push('外反超');
    if (anyStripped) tags.push('已除疾風');
    if (cleanPlaceholder(effM.femaleFamily)) tags.push('名牝');
    if (futFoals.length) tags.push(`⚠️${futFoals[0].birthYear}生${futFoals[0].nameJp}`);

    return {
      mare: m, effMare: effM, isHist, isMax, fictEv, retCd, futFoals,
      sysLabel: shortSysLabel_(sys ? sys.jp : '不明', sys ? sys.sysType : '無', Boolean(sys && sys.isRare)),
      fit3, kodashi: Number(effM.subOutput || 0), facShort, stateStr,
      cells, bestOwn, bestExt, outcrossSurpass, topCode, tags,
      rowKey: `${normKey(m.nameJp)}_${Number(m.birthYear) || 0}`
    };
  });

  return { gameYear: gy, profile: prof, sireMeta, rows, calcOpts };
}

export function computeMatrixRowHash(row) {
  const s = `${row.rowKey}|${row.kodashi}|${row.stateStr}|${row.topCode}|${row.cells.map((c) => c.res.forbidden ? 'X' : c.res.explosion).join(',')}|${row.tags.join(',')}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}

export function loadLastSnapshot() { try { return JSON.parse(lsGet(AI_SNAPSHOT_KEY) || '{}') || {}; } catch { return {}; } }
export function loadAISentMap() { try { return JSON.parse(lsGet(AI_SENT_KEY) || '{}') || {}; } catch { return {}; } }
export function loadAIExportHistory() { try { const a = JSON.parse(lsGet(AI_HISTORY_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } }

export function recordAIExport(entry, rowHashes = {}) {
  const ts = new Date().toISOString();
  const logs = loadAIExportHistory();
  logs.unshift(Object.assign({ ts }, entry));
  lsSet(AI_HISTORY_KEY, JSON.stringify(logs.slice(0, MAX_HISTORY_ENTRIES)));
  const snap = Object.assign(loadLastSnapshot(), rowHashes);
  lsSet(AI_SNAPSHOT_KEY, JSON.stringify(snap));
  const sent = loadAISentMap();
  Object.keys(rowHashes).forEach((k) => { sent[k] = ts.slice(0, 10); });
  lsSet(AI_SENT_KEY, JSON.stringify(sent));
  return { ts, historyCount: Math.min(logs.length, MAX_HISTORY_ENTRIES) };
}

export function buildAICompactPacket(matrix, opts = {}, ctx = APP) {
  const prof = (matrix && matrix.profile) || loadStrategyProfile(ctx);
  const gy = (matrix && matrix.gameYear) || Number(ctx.gameYear) || 1972;
  const mode = opts.mode === 'DIFF_ONLY' ? 'DIFF_ONLY' : 'FULL';
  const mt = MEETING_PROMPTS[opts.meetingType] || MEETING_PROMPTS.APR_BREED;
  const macro = opts.macro || buildFounderMacroSnapshot(ctx, { strategyProfile: prof, graph: opts.graph });
  const banRoots = getBannedRootList(ctx).map((b) => b.name).join(',') || '無';
  const prevSnap = opts.prevSnapshot || loadLastSnapshot();

  const rowHashes = {};
  const targetRows = [];
  let omittedCount = 0;
  (matrix.rows || []).forEach((r) => {
    const rh = computeMatrixRowHash(r);
    rowHashes[r.rowKey] = rh;
    if (mode === 'DIFF_ONLY' && prevSnap[r.rowKey] === rh) { omittedCount++; return; }
    targetRows.push(r);
  });

  const sireCols = (matrix.sireMeta || []).map((s) => s.shortName);
  const hdr = [
    `--- # [${mt.prompt}]`,
    `saveYear: ${gy} | platform: ${prof.platform}(fictional_no_edit) | histEdit: 79/S+ | fillyPolicy: ${prof.homebredFillyPolicy} | mode: ${mode}`,
    `ban: ${banRoots} | scoreRule: ${matrix.calcOpts.facilityMode}, stripMirage(疾風/稲妻)`,
    ...macro.lines,
    '---'
  ];

  const mdHdr = `|馬名|齡/餘季|仔|系|計|因/狀態|${sireCols.join('|')}|自/外TOP|標記/防ロスト|`;
  const mdSep = `|${Array(sireCols.length + 8).fill('---').join('|')}|`;
  const mdRows = targetRows.map((r) => {
    const agePart = r.retCd && r.retCd.age !== null
      ? (r.retCd.isOwnRanch && r.retCd.age >= 20 ? `${r.retCd.age}歲/剩${r.retCd.seasonsLeft}季` : `${r.retCd.age}歲`)
      : (r.isHist ? '-' : '架空');
    const scoreCells = r.cells.map((c) => c.res.forbidden ? '-' : `${c.res.explosion}${c.isSp2 ? '★' : ''}${c.res.hasBlockedST || c.res.hasFutureSTShift ? '🔴' : ''}`);
    const facState = [r.facShort, r.stateStr].filter(Boolean).join(' ');
    return `|${r.mare.nameJp}|${agePart}|${r.kodashi}|${r.sysLabel}|${r.fit3}|${facState || '-'}|${scoreCells.join('|')}|${r.topCode}|${r.tags.join(',') || '-'}|`;
  });

  const body = mdRows.length ? [mdHdr, mdSep, ...mdRows] : ['(無異動列 — 與上次快照 100% 相同)'];
  const text = [...hdr, ...body].join('\n');
  return { text, rowCount: targetRows.length, omittedCount, estTokens: Math.ceil(text.length * 0.55), rowHashes, macro, meetingType: mt.id, mode };
}

export function parseAndValidateAIDecisionJson(rawText, ctx = APP) {
  const txt = String(rawText || '').trim();
  if (!txt) return { ok: false, error: '請貼上 AI 回覆的決策 JSON' };
  let jsonStr = txt;
  const fenced = txt.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) jsonStr = fenced[1].trim();
  else {
    const first = txt.indexOf('{'), last = txt.lastIndexOf('}');
    if (first >= 0 && last > first) jsonStr = txt.slice(first, last + 1);
  }
  let parsed;
  try { parsed = JSON.parse(jsonStr); } catch (e) { return { ok: false, error: `JSON 解析失敗：${e.message}` }; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, error: '根節點必須為 JSON 物件' };

  const ranch = ctx.ranch || [], actives = ctx.activeHorses || [], master = ctx.master || [];
  const findHorse = (nm) => {
    const nk = normKey(nm);
    if (!nk) return null;
    return ranch.find((h) => normKey(h.nameJp) === nk || normKey(h.nameEn) === nk)
      || actives.find((h) => normKey(h.nameJp) === nk) || null;
  };
  const findMasterHorse = (nm, by) => {
    const nk = normKey(nm);
    if (!nk) return null;
    const yr = Number(by) || 0;
    const hits = master.filter((h) => {
      if (!h) return false;
      const src = classifyMasterSource(h);
      return !src.isExternalAncestor && !src.isRetireStub && (normKey(h.nameJp) === nk || normKey(h.nameEn) === nk);
    });
    if (!hits.length) return null;
    if (yr > 1800) { const ex = hits.find((h) => Number(h.birthYear) === yr); if (ex) return ex; }
    return hits.find((h) => h.sex === '牝') || hits[0];
  };
  const validMarks = new Set(['', '★', '◎', '◯', '▲', '△']);
  const validRegs = new Set(['JP', 'US', 'EU']);
  const assignments = [], roles = [], tasks = [], marks = [], regionMoves = [], wishAdd = [], unresolved = [];

  (Array.isArray(parsed.assignments) ? parsed.assignments : []).forEach((it) => {
    if (!it || !it.dam || !it.sire) return;
    const damObj = findHorse(it.dam);
    if (!damObj) { unresolved.push({ type: 'assignment', name: String(it.dam), reason: '牧場查無此母馬(請核對片假名)' }); return; }
    assignments.push({
      damKey: `${normKey(damObj.nameJp)}_${Number(damObj.birthYear) || 0}`,
      damName: damObj.nameJp, sireName: String(it.sire).trim(),
      backupSire: String(it.backup || it.backupSire || '').trim(), exp: Number(it.exp) || 0
    });
  });
  (Array.isArray(parsed.tasks) ? parsed.tasks : []).forEach((it) => {
    if (!it || !it.horse) return;
    const h = findHorse(it.horse);
    if (!h) { unresolved.push({ type: 'tasks', name: String(it.horse), reason: '01/05表查無此馬' }); return; }
    const rawArr = Array.isArray(it.tasks) ? it.tasks : (it.task ? [it.task] : []);
    const clean = normalizeTasksV6(rawArr);
    if (rawArr.length && !clean.length) { unresolved.push({ type: 'tasks', name: String(it.horse), reason: `無效任務:${rawArr.join(',')}` }); return; }
    tasks.push({ nameJp: h.nameJp, birthYear: Number(h.birthYear) || 0, tasks: clean });
  });
  (Array.isArray(parsed.roles) ? parsed.roles : []).forEach((it) => {
    if (!it || !it.horse) return;
    const h = findHorse(it.horse), r = String(it.role || '').trim();
    if (!h) { unresolved.push({ type: 'role', name: String(it.horse), reason: '01/05表查無此馬' }); return; }
    if (!ROLE_LIST.includes(r)) { unresolved.push({ type: 'role', name: String(it.horse), reason: `無效角色:${r}` }); return; }
    roles.push({ nameJp: h.nameJp, birthYear: Number(h.birthYear) || 0, role: r });
  });
  (Array.isArray(parsed.marks) ? parsed.marks : []).forEach((it) => {
    if (!it || !it.horse) return;
    const h = findHorse(it.horse), m = String(it.mark || '').trim();
    if (!h) { unresolved.push({ type: 'mark', name: String(it.horse), reason: '01/05表查無此馬' }); return; }
    if (!validMarks.has(m)) { unresolved.push({ type: 'mark', name: String(it.horse), reason: `無效印記:${m}` }); return; }
    marks.push({ nameJp: h.nameJp, birthYear: Number(h.birthYear) || 0, mark: normalizeMarkV6(m) });
  });
  (Array.isArray(parsed.regionMoves) ? parsed.regionMoves : []).forEach((it) => {
    if (!it || !it.horse) return;
    const h = findHorse(it.horse), reg = String(it.region || '').trim().toUpperCase();
    if (!h) { unresolved.push({ type: 'regionMove', name: String(it.horse), reason: '01/05表查無此馬' }); return; }
    if (!validRegs.has(reg)) { unresolved.push({ type: 'regionMove', name: String(it.horse), reason: `無效洲別:${reg}` }); return; }
    regionMoves.push({ nameJp: h.nameJp, birthYear: Number(h.birthYear) || 0, from: h.region || h.origin || 'JP', region: reg });
  });
  const seenWishKeys = new Set();
  (Array.isArray(parsed.wishAdd) ? parsed.wishAdd : []).forEach((it) => {
    const rawNm = typeof it === 'string' ? it : (it && (it.horse || it.name || it.nameJp));
    if (!rawNm) return;
    const by = typeof it === 'object' && it ? Number(it.birthYear || 0) : 0;
    const mk = typeof it === 'object' && it && it.mark ? String(it.mark).trim() : '';
    const reg = typeof it === 'object' && it && it.region ? String(it.region).trim().toUpperCase() : '';
    const note = typeof it === 'object' && it && it.note ? String(it.note).trim() : 'AI複判推薦待買';
    if (mk && !validMarks.has(mk)) { unresolved.push({ type: 'wishAdd', name: String(rawNm), reason: `無效印記:${mk}` }); return; }
    if (reg && !validRegs.has(reg)) { unresolved.push({ type: 'wishAdd', name: String(rawNm), reason: `無效洲別:${reg}` }); return; }
    const existing = findHorse(rawNm);
    if (existing && !['舊檔封存', '已退役售出'].includes(existing.ranchStatus)) {
      unresolved.push({ type: 'wishAdd', name: String(rawNm), reason: `牧場已有(${existing.ranchStatus || '現役中'})` }); return;
    }
    const mHit = findMasterHorse(rawNm, by);
    if (!mHit) { unresolved.push({ type: 'wishAdd', name: String(rawNm), reason: '史實主庫查無此馬(請核對片假名/英文名)' }); return; }
    const wk = `${normKey(mHit.nameJp)}_${Number(mHit.birthYear) || 0}`;
    if (seenWishKeys.has(wk)) return;
    seenWishKeys.add(wk);
    wishAdd.push({ horse: mHit, nameJp: mHit.nameJp, birthYear: Number(mHit.birthYear) || 0, sex: mHit.sex || '牝', mark: normalizeMarkV6(mk), region: reg, note });
  });

  const goalsDone = Array.isArray(parsed.goalsDone) ? parsed.goalsDone.map(String).filter(Boolean) : [];
  const chronicleAdd = String(parsed.chronicleAdd || '').trim();
  const totalValidOps = assignments.length + tasks.length + roles.length + marks.length + regionMoves.length + wishAdd.length + goalsDone.length + (chronicleAdd ? 1 : 0);
  return {
    ok: true, year: Number(parsed.year) || Number(ctx.gameYear) || 1972,
    assignments, tasks, roles, marks, regionMoves, wishAdd, goalsDone, chronicleAdd, unresolved, totalValidOps
  };
}

export function buildPs5CardMarEdit(ctx = APP) {
  const gy = Number(ctx.gameYear) || 1972, g = buildGraphIndex(ctx);
  const items = (ctx.ranch || [])
    .filter((h) => ['待買清單', '🌟未來副系種馬', '幼駒'].includes(h.ranchStatus))
    .map((h) => {
      const mHit = g.lookupMasterExact(h), isHist = isHorseHistorical(h, mHit);
      return { horse: h, isHist, pw: classifyPurchaseWindow(mHit || h, gy, ctx.editWindow || 'BEFORE_APR') };
    })
    .filter((x) => x.isHist && x.pw.canEdit)
    .sort((a, b) => ((Number(a.horse.birthYear) || 0) - (Number(b.horse.birthYear) || 0)) || ((a.horse.sex === '牡' ? 1 : 2) - (b.horse.sex === '牡' ? 1 : 2)) || compareGojuon(a.horse.nameJp, b.horse.nameJp));
  const lines = [`【PS5 3/4週 Edit＆採購照抄卡｜${gy}年・共${items.length}匹（已自動排除PS5不可改架空馬）】`];
  items.forEach((x, i) => {
    const mode = x.pw.src.isBroodmareOnly ? '繁殖牝馬Edit' : '競走馬Edit(79/S+鍋底)';
    lines.push(`${String(i + 1).padStart(2, '0')}. ${x.horse.birthYear} ${x.horse.sex}｜${formatHorseName(x.horse, { owned: false }, ctx).primary} [${x.horse.region || x.pw.src.region}] → ${mode}`);
  });
  return { items, copyText: lines.join('\n') };
}

export function buildPs5CardMayBreed(ctx = APP, assignMap = {}) {
  const gy = Number(ctx.gameYear) || 1972;
  const mares = (ctx.ranch || []).filter((h) => h.sex === '牝' && h.ranchStatus === '在籍中').sort((a, b) => compareGojuon(a.nameJp, b.nameJp));
  const items = mares.map((m) => {
    const asg = assignMap[`${normKey(m.nameJp)}_${Number(m.birthYear) || 0}`] || null;
    return { mare: m, sireName: asg ? asg.sireName : '(未鎖定)', backupSire: asg ? (asg.backupSire || '') : '', exp: asg ? (asg.exp || 0) : 0, locked: Boolean(asg) };
  });
  const lines = [`【PS5 5/1週 五十音順配種照抄卡｜${gy}年・共${items.length}匹（已鎖定${items.filter((x) => x.locked).length}對）】`];
  items.forEach((x, i) => {
    lines.push(`${String(i + 1).padStart(2, '0')}. [${x.mare.region || 'JP'}] ${x.mare.nameJp} → ${x.sireName}${x.exp ? ` (爆${x.exp})` : ''}${x.backupSire ? `（備:${x.backupSire}）` : ''}`);
  });
  return { items, copyText: lines.join('\n') };
}

export function buildPs5CardDecRetire(ctx = APP) {
  const gy = Number(ctx.gameYear) || 1972, prof = loadStrategyProfile(ctx), macro = buildFounderMacroSnapshot(ctx, { strategyProfile: prof });
  const doneLinked = new Set();
  macro.goals.filter((g) => g.done).forEach((g) => g.linkedHorses.forEach((nm) => doneLinked.add(normKey(nm))));

  const speedRetire3yo = [];
  (ctx.activeHorses || []).filter((h) => !String(h.role || '').includes('已退役')).forEach((h) => {
    const isBuild = hasTaskInNote(h.note, '建系'), isDoneTool = doneLinked.has(normKey(h.nameJp));
    const age = Number(h.age) || (calcRelativeAge(h.birthYear, gy) || 0);
    if (h.sex === '牡' && (isBuild || isDoneTool) && age >= 3) {
      speedRetire3yo.push({ horse: h, reason: isDoneTool ? '分家目標已打勾完工→速退清倉' : '3歲⚙️建系工具→速退墊支配率' });
    }
  });

  const meritMap = buildMareMeritMap(ctx);
  const cullCandidates = [];
  (ctx.ranch || []).forEach((h) => {
    if (['舊檔封存', '已退役售出'].includes(h.ranchStatus)) return;
    const mk = getMarkV6(h), tasks = getTasksFromNote(h.note), role = getRoleFromNote(h.note);
    const fictEv = String(h.editLocation || '') === '自家架空' ? evaluateFictionalHorse(h, { strategyProfile: prof }, ctx) : null;
    const retCd = (h.sex === '牝' && h.ranchStatus === '在籍中') ? calcBroodmareRetireCountdown(h, gy) : null;
    const merit = h.sex === '牝' ? meritMap.getForMare(h) : { total: 0 };
    const hasTaskProtect = tasks.length > 0;
    const isProtected = isProtectedHorseV6(h) || PROTECTED_ROLES.includes(role) || merit.total >= 2;
    const isExplicitCull = (mk === '△' || role === '清倉') && !hasTaskProtect && merit.total < 2;
    if (isExplicitCull || (!isProtected && (doneLinked.has(normKey(h.nameJp)) || (fictEv && fictEv.tier === 'REJECT'))) || (retCd && retCd.seasonsLeft === 0)) {
      cullCandidates.push({
        horse: h,
        reason: doneLinked.has(normKey(h.nameJp)) ? '目標已達標清倉' : (retCd && retCd.seasonsLeft === 0 ? '23歲定年引退' : (fictEv && fictEv.tier === 'REJECT' ? `架空${fictEv.compactSummary}` : '標記△待清倉'))
      });
    }
  });

  const target = Number(getSchedParam('ANCESTOR_REGION_SIRE_TARGET', 5, ctx)) || 5;
  const deficitRegs = ['JP', 'US', 'EU'].filter((r) => macro.regSires[r] < target);
  const surplusRegs = ['JP', 'US', 'EU'].filter((r) => macro.regSires[r] > target);
  const regionTransfers = [];
  if (deficitRegs.length && surplusRegs.length) {
    (ctx.ranch || []).filter((h) => h.sex === '牡' && h.ranchStatus === '在籍中' && surplusRegs.includes(h.region || 'JP') && calcFounderGeneration(h, ctx) >= 0 && !isAceHorse(h))
      .slice(0, deficitRegs.length * 2)
      .forEach((h, idx) => {
        const toReg = deficitRegs[idx % deficitRegs.length];
        regionTransfers.push({ nameJp: h.nameJp, birthYear: Number(h.birthYear) || 0, from: h.region || 'JP', to: toReg, reason: `補齊${toReg}始祖種馬(${macro.regSires[toReg]}/${target})` });
      });
  }

  const lines = [
    `【PS5 12/4週 速退清倉＆跨洲調度卡｜${gy}年】`,
    `三洲始祖種馬：JP ${macro.regSires.JP}/${target}｜US ${macro.regSires.US}/${target}｜EU ${macro.regSires.EU}/${target}`,
    `[1] 3歲速退／完工工具公馬 (${speedRetire3yo.length}匹)：` + (speedRetire3yo.map((x) => `${x.horse.nameJp}(${x.reason})`).join('、') || '無'),
    `[2] 建議清倉／定年名單 (${cullCandidates.length}匹)：` + (cullCandidates.map((x) => `${x.horse.nameJp}(${x.reason})`).join('、') || '無'),
    `[3] 跨洲移籍建議 JP⇄US⇄EU (${regionTransfers.length}匹)：` + (regionTransfers.map((x) => `${x.nameJp}:${x.from}→${x.to}`).join('、') || '三洲配置均衡')
  ];
  return { speedRetire3yo, cullCandidates, regionTransfers, regSires: macro.regSires, target, copyText: lines.join('\n') };
}
