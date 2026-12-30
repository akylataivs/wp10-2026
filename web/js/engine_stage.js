/**
 * WP10 2026 V6.0 — Zero-DOM Full-Site Staged Commit & Reversible Undo Engine (engine_stage.js)
 * 新增 stageTasksChange（[任:建系,洗血,珍藏] 複選貼紙暫存）＋ stageMarkChange 採 V6.0 四階清洗寫入。
 */
import { APP, gasCall, toast } from './api.js';
import { normKey } from './engine_dict.js';
import { invalidateGraph, toggleAceTagInNote } from './engine_graph.js';
import { saveLocalMark } from './engine_filter_sort.js';
import {
  getMarkV6, setMarkV6InNote, normalizeMarkV6,
  getTasksFromNote, setTasksInNote, normalizeTasksV6,
  getRoleFromNote, setRoleTagInNote, upsertScheduleParam, ROLE_LIST
} from './engine_strategy.js';

const KIND_META = {
  mark: { icon: '★', name: '印記' },
  tasks: { icon: '🏷️', name: '任務' },
  role: { icon: '🏷️', name: '角色' },
  ace: { icon: '👑', name: '主力' },
  region: { icon: '🌍', name: '移區' },
  wish: { icon: '🛒', name: '待買' },
  buy: { icon: '✅', name: '購入' },
  assign: { icon: '🔒', name: '配種' },
  strategy: { icon: '⚖️', name: '憲法' },
  ban: { icon: '⛔', name: '封殺' }
};

const STATE = {
  ops: new Map(),
  undoStack: [],
  committing: false,
  listeners: new Set()
};

const hKey = (nameJp, birthYear) => `${normKey(nameJp)}_${Number(birthYear) || 0}`;
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const hasAceTag = (note) => String(note || '').includes('[👑主力]') || String(note || '').includes('[印:★]');

function notify_(ctx = APP, emitReason = '') {
  const cnt = STATE.ops.size;
  if (ctx && typeof ctx === 'object') ctx.stagedCount = cnt;
  STATE.listeners.forEach((fn) => { try { fn(cnt); } catch {} });
  if (emitReason && ctx && typeof ctx.emit === 'function') {
    invalidateGraph();
    ctx.emit(emitReason);
  }
}

export function onStageChange(fn) {
  if (typeof fn === 'function') STATE.listeners.add(fn);
  return () => STATE.listeners.delete(fn);
}

export function getStagedCount() { return STATE.ops.size; }
export function isCommittingStaged() { return STATE.committing; }
export function getStagedItems() { return [...STATE.ops.values()]; }
export function isHorseStaged(h) {
  if (!h || !h.nameJp) return false;
  const k = hKey(h.nameJp, h.birthYear);
  for (const op of STATE.ops.values()) {
    if (op.meta && op.meta.horseKey === k) return true;
  }
  return false;
}

export function getStagedSummary() {
  const byKind = {};
  for (const op of STATE.ops.values()) byKind[op.kind] = (byKind[op.kind] || 0) + 1;
  const chips = Object.entries(byKind).map(([k, n]) => ({
    kind: k, count: n, text: `${(KIND_META[k] && KIND_META[k].icon) || '•'}${(KIND_META[k] && KIND_META[k].name) || k}×${n}`
  }));
  return { total: STATE.ops.size, byKind, chips };
}

export function clearStagedSilent(ctx = APP) {
  STATE.ops.clear();
  STATE.undoStack = [];
  STATE.committing = false;
  notify_(ctx, '');
}

function findMatching_(arr, nameJp, birthYear) {
  if (!Array.isArray(arr)) return [];
  const nk = normKey(nameJp), yr = Number(birthYear) || 0;
  return arr.filter((x) => x && normKey(x.nameJp) === nk && (!yr || Number(x.birthYear) === yr));
}

function upsertOp_(opKey, kind, label, detail, baseline, nextVal, meta, equalFn) {
  const prev = STATE.ops.get(opKey);
  const base = prev ? prev.baseline : baseline;
  const isSame = equalFn ? equalFn(base, nextVal) : (JSON.stringify(base) === JSON.stringify(nextVal));
  if (isSame) STATE.ops.delete(opKey);
  else STATE.ops.set(opKey, { opKey, kind, label, detail, baseline: base, nextVal, meta });
}

function restoreOpMap_(snapOps) {
  STATE.ops.clear();
  snapOps.forEach((v, k) => STATE.ops.set(k, v));
}

function snapshotOps_() {
  const m = new Map();
  STATE.ops.forEach((v, k) => m.set(k, Object.assign({}, v)));
  return m;
}

export function stageMarkChange(items = [], mark = '', opts = {}, ctx = APP) {
  const list = (Array.isArray(items) ? items : []).filter((it) => it && it.nameJp);
  if (!list.length) return { ok: false, count: 0 };
  const validMark = normalizeMarkV6(mark);
  const opsSnap = snapshotOps_();
  const prevRecs = [];

  list.forEach((it) => {
    const nm = it.nameJp, yr = Number(it.birthYear) || 0, hk = hKey(nm, yr);
    const rHits = findMatching_(ctx.ranch, nm, yr);
    const aHits = findMatching_(ctx.activeHorses, nm, yr);
    const curMark = getMarkV6((rHits[0] && rHits[0].note) || (aHits[0] && aHits[0].note) || it.note || '');
    prevRecs.push({
      nm, yr, curMark,
      rNotes: rHits.map((h) => [h, h.note]),
      aNotes: aHits.map((h) => [h, h.note])
    });
    rHits.forEach((h) => { h.note = setMarkV6InNote(h.note, validMark); });
    aHits.forEach((h) => { h.note = setMarkV6InNote(h.note, validMark); });
    saveLocalMark({ nameJp: nm, birthYear: yr }, validMark);
    upsertOp_(
      `mark:${hk}`, 'mark',
      `★ 印記：${nm} → ${validMark || '清除'}`,
      `${curMark || '無'} → ${validMark || '無'}`,
      curMark, validMark,
      { horseKey: hk, nameJp: nm, birthYear: yr, syncToActive: opts.syncToActive !== false }
    );
  });

  STATE.undoStack.push({
    label: list.length === 1 ? `印記 ${list[0].nameJp}` : `批次印記 (${list.length}匹)`,
    emit: 'all',
    undo: () => {
      prevRecs.forEach((pr) => {
        pr.rNotes.forEach(([h, n]) => { h.note = n; });
        pr.aNotes.forEach(([h, n]) => { h.note = n; });
        saveLocalMark({ nameJp: pr.nm, birthYear: pr.yr }, pr.curMark);
      });
      restoreOpMap_(opsSnap);
    }
  });
  notify_(ctx, opts.silentEmit ? '' : 'all');
  return { ok: true, count: list.length, mark: validMark, staged: true };
}

export function stageTasksChange(items = [], tasks = [], opts = {}, ctx = APP) {
  const list = (Array.isArray(items) ? items : []).filter((it) => it && it.nameJp);
  if (!list.length) return { ok: false, count: 0 };
  const vt = normalizeTasksV6(tasks);
  const opsSnap = snapshotOps_();
  const prevRecs = [];

  list.forEach((it) => {
    const nm = it.nameJp, yr = Number(it.birthYear) || 0, hk = hKey(nm, yr);
    const rHits = findMatching_(ctx.ranch, nm, yr);
    const aHits = findMatching_(ctx.activeHorses, nm, yr);
    const curTasks = getTasksFromNote((rHits[0] && rHits[0].note) || (aHits[0] && aHits[0].note) || it.note || '');
    prevRecs.push({
      rNotes: rHits.map((h) => [h, h.note]),
      aNotes: aHits.map((h) => [h, h.note])
    });
    rHits.forEach((h) => { h.note = setTasksInNote(h.note, vt); });
    aHits.forEach((h) => { h.note = setTasksInNote(h.note, vt); });
    upsertOp_(
      `tasks:${hk}`, 'tasks',
      `🏷️ 任務：${nm} → ${vt.length ? `[任:${vt.join(',')}]` : '清除'}`,
      `${curTasks.join(',') || '無'} → ${vt.join(',') || '無'}`,
      curTasks, vt,
      { horseKey: hk, nameJp: nm, birthYear: yr, syncToActive: opts.syncToActive !== false }
    );
  });

  STATE.undoStack.push({
    label: list.length === 1 ? `任務 ${list[0].nameJp}` : `批次任務 (${list.length}匹)`,
    emit: 'all',
    undo: () => {
      prevRecs.forEach((pr) => {
        pr.rNotes.forEach(([h, n]) => { h.note = n; });
        pr.aNotes.forEach(([h, n]) => { h.note = n; });
      });
      restoreOpMap_(opsSnap);
    }
  });
  notify_(ctx, opts.silentEmit ? '' : 'all');
  return { ok: true, count: list.length, tasks: vt, staged: true };
}

export function stageRoleChange(items = [], role = '', opts = {}, ctx = APP) {
  const list = (Array.isArray(items) ? items : []).filter((it) => it && it.nameJp);
  if (!list.length) return { ok: false, count: 0 };
  const cr = ROLE_LIST.includes(String(role || '')) ? String(role) : '';
  const opsSnap = snapshotOps_();
  const prevRecs = [];

  list.forEach((it) => {
    const nm = it.nameJp, yr = Number(it.birthYear) || 0, hk = hKey(nm, yr);
    const rHits = findMatching_(ctx.ranch, nm, yr);
    const aHits = findMatching_(ctx.activeHorses, nm, yr);
    const curRole = getRoleFromNote((rHits[0] && rHits[0].note) || (aHits[0] && aHits[0].note) || it.note || '');
    prevRecs.push({
      rNotes: rHits.map((h) => [h, h.note]),
      aNotes: aHits.map((h) => [h, h.note])
    });
    rHits.forEach((h) => { h.note = setRoleTagInNote(h.note, cr); });
    aHits.forEach((h) => { h.note = setRoleTagInNote(h.note, cr); });
    upsertOp_(
      `role:${hk}`, 'role',
      `🏷️ 角色：${nm} → ${cr ? `[角:${cr}]` : '清除'}`,
      `${curRole || '無'} → ${cr || '無'}`,
      curRole, cr,
      { horseKey: hk, nameJp: nm, birthYear: yr, syncToActive: opts.syncToActive !== false }
    );
  });

  STATE.undoStack.push({
    label: list.length === 1 ? `角色 ${list[0].nameJp}` : `批次角色 (${list.length}匹)`,
    emit: 'all',
    undo: () => {
      prevRecs.forEach((pr) => {
        pr.rNotes.forEach(([h, n]) => { h.note = n; });
        pr.aNotes.forEach(([h, n]) => { h.note = n; });
      });
      restoreOpMap_(opsSnap);
    }
  });
  notify_(ctx, opts.silentEmit ? '' : 'all');
  return { ok: true, count: list.length, role: cr, staged: true };
}

export function stageAceChange(horse, nextAce, targetType = 'ranch', ctx = APP) {
  if (!horse) return { ok: false };
  const en = Boolean(nextAce);
  const opsSnap = snapshotOps_();
  if (targetType === 'foal09') {
    const nm = horse.foalName || horse.nameJp || '';
    const rIdx = Number(horse.rowIndex) || 0;
    const prevNote = horse.note || '';
    const curAce = hasAceTag(prevNote);
    const nextNote = toggleAceTagInNote(prevNote, en);
    horse.note = nextNote;
    const opKey = `foal09ace:${rIdx || normKey(nm)}`;
    upsertOp_(
      opKey, 'ace',
      `👑 09主力：${nm} → ${en ? '設為主力' : '取消主力'}`,
      `${curAce ? '主力' : '一般'} → ${en ? '主力' : '一般'}`,
      { ace: curAce, note: prevNote },
      { ace: en, note: nextNote },
      { targetType: 'foal09', rowIndex: rIdx, foalRef: horse, foalSnap: clone(horse) },
      (a, b) => Boolean(a && a.ace) === Boolean(b && b.ace)
    );
    STATE.undoStack.push({
      label: `09主力 ${nm}`,
      emit: 'foals',
      undo: () => { horse.note = prevNote; restoreOpMap_(opsSnap); }
    });
    notify_(ctx, 'foals');
    return { ok: true, ace: en, staged: true };
  }

  const nm = horse.nameJp || '', yr = Number(horse.birthYear) || 0, hk = hKey(nm, yr);
  const rHits = findMatching_(ctx.ranch, nm, yr);
  const aHits = findMatching_(ctx.activeHorses, nm, yr);
  const curAce = rHits.some((h) => hasAceTag(h.note)) || aHits.some((h) => hasAceTag(h.note)) || hasAceTag(horse.note);
  const rNotes = rHits.map((h) => [h, h.note]);
  const aNotes = aHits.map((h) => [h, h.note]);
  rHits.forEach((h) => { h.note = toggleAceTagInNote(h.note, en); });
  aHits.forEach((h) => { h.note = toggleAceTagInNote(h.note, en); });
  upsertOp_(
    `ace:${hk}`, 'ace',
    `👑 主力：${nm} → ${en ? '設為主力' : '取消主力'}`,
    `${curAce ? '主力' : '一般'} → ${en ? '主力' : '一般'}`,
    curAce, en,
    { horseKey: hk, nameJp: nm, birthYear: yr, targetType, syncToActive: true }
  );
  STATE.undoStack.push({
    label: `主力 ${nm}`,
    emit: 'all',
    undo: () => {
      rNotes.forEach(([h, n]) => { h.note = n; });
      aNotes.forEach(([h, n]) => { h.note = n; });
      restoreOpMap_(opsSnap);
    }
  });
  notify_(ctx, 'all');
  return { ok: true, ace: en, staged: true };
}

export function stageRegionChange(items = [], region = 'JP', ctx = APP) {
  const list = (Array.isArray(items) ? items : []).filter((it) => it && it.nameJp);
  if (!list.length) return { ok: false, count: 0 };
  const reg = (region === 'US' || region === 'EU') ? region : 'JP';
  const opsSnap = snapshotOps_();
  const prevRecs = [];

  list.forEach((it) => {
    const nm = it.nameJp, yr = Number(it.birthYear) || 0, hk = hKey(nm, yr);
    const rHits = findMatching_(ctx.ranch, nm, yr);
    const aHits = findMatching_(ctx.activeHorses, nm, yr);
    const curReg = (rHits[0] && rHits[0].region) || (aHits[0] && aHits[0].origin) || it.region || it.origin || 'JP';
    prevRecs.push({
      rRegs: rHits.map((h) => [h, h.region]),
      aRegs: aHits.map((h) => [h, h.origin])
    });
    rHits.forEach((h) => { h.region = reg; });
    aHits.forEach((h) => { h.origin = reg; });
    upsertOp_(
      `region:${hk}`, 'region',
      `🌍 移區：${nm} → ${reg}`,
      `${curReg} → ${reg}`,
      curReg, reg,
      { horseKey: hk, nameJp: nm, birthYear: yr }
    );
  });

  STATE.undoStack.push({
    label: list.length === 1 ? `移區 ${list[0].nameJp}` : `批次移區 (${list.length}匹→${reg})`,
    emit: 'all',
    undo: () => {
      prevRecs.forEach((pr) => {
        pr.rRegs.forEach(([h, r]) => { h.region = r; });
        pr.aRegs.forEach(([h, r]) => { h.origin = r; });
      });
      restoreOpMap_(opsSnap);
    }
  });
  notify_(ctx, 'all');
  return { ok: true, count: list.length, region: reg, staged: true };
}

export function stageRanchUpsert(horsePayload, originalKey = null, kind = 'wish', ctx = APP) {
  if (!horsePayload || !horsePayload.nameJp) return { ok: false };
  if (!Array.isArray(ctx.ranch)) ctx.ranch = [];
  const sName = (originalKey && originalKey.nameJp) || horsePayload.nameJp;
  const sYear = Number((originalKey && originalKey.birthYear) || horsePayload.birthYear) || 0;
  const hk = hKey(sName, sYear);
  const opsSnap = snapshotOps_();

  const existIdx = ctx.ranch.findIndex((r) => r && normKey(r.nameJp) === normKey(sName) && (!sYear || Number(r.birthYear) === sYear));
  const prevExisted = existIdx >= 0;
  const prevClone = prevExisted ? clone(ctx.ranch[existIdx]) : null;
  const nextObj = clone(horsePayload);

  if (prevExisted) ctx.ranch[existIdx] = nextObj;
  else ctx.ranch.push(nextObj);

  const opKey = `ranch:${hk}`;
  const isBuy = kind === 'buy';
  upsertOp_(
    opKey, isBuy ? 'buy' : 'wish',
    `${isBuy ? '✅ 購入' : '🛒 待買'}：${nextObj.nameJp} (${nextObj.birthYear || '?'}) → ${nextObj.ranchStatus || ''}`,
    prevExisted ? `${prevClone.ranchStatus || '原狀態'} → ${nextObj.ranchStatus || ''}` : `新增至 ${nextObj.ranchStatus || '待買清單'}`,
    { existed: prevExisted, row: prevClone },
    { existed: true, row: clone(nextObj) },
    { horseKey: hk, nameJp: nextObj.nameJp, birthYear: Number(nextObj.birthYear) || 0, originalKey: originalKey ? clone(originalKey) : null },
    (a, b) => Boolean(a && a.existed) === Boolean(b && b.existed) && JSON.stringify(a && a.row) === JSON.stringify(b && b.row)
  );

  STATE.undoStack.push({
    label: `${isBuy ? '購入' : '待買'} ${nextObj.nameJp}`,
    emit: 'ranch',
    undo: () => {
      const idx = ctx.ranch.findIndex((r) => r && normKey(r.nameJp) === normKey(nextObj.nameJp) && (!sYear || Number(r.birthYear) === sYear));
      if (prevExisted) {
        if (idx >= 0) ctx.ranch[idx] = clone(prevClone);
        else ctx.ranch.push(clone(prevClone));
      } else if (idx >= 0) {
        ctx.ranch.splice(idx, 1);
      }
      restoreOpMap_(opsSnap);
    }
  });
  notify_(ctx, 'ranch');
  return { ok: true, horse: nextObj, staged: true };
}

export function stageParamChange(paramKey, value, category, desc, kind, label, opts = {}, ctx = APP) {
  if (!paramKey) return { ok: false };
  const valStr = typeof value === 'string' ? value : JSON.stringify(value);
  const opsSnap = snapshotOps_();
  const prevParams = Array.isArray(ctx.scheduleParams) ? clone(ctx.scheduleParams) : [];
  const existRow = prevParams.find((p) => p && p.key === paramKey);
  const prevVal = existRow ? String(existRow.value || '') : null;

  const up = upsertScheduleParam(ctx.scheduleParams, paramKey, valStr, category || '戰略憲法', desc || '');
  if (!up.ok) return { ok: false, error: up.error };
  ctx.scheduleParams = up.params;

  upsertOp_(
    `param:${paramKey}`, kind || 'strategy',
    label || `⚙️ 參數：${paramKey}`,
    desc || paramKey,
    prevVal, valStr,
    { paramKey, category: category || '戰略憲法', desc: desc || '', onUndoExtra: opts.onUndoExtra || null }
  );

  STATE.undoStack.push({
    label: label || paramKey,
    emit: 'all',
    undo: () => {
      ctx.scheduleParams = prevParams;
      if (typeof opts.onUndoExtra === 'function') { try { opts.onUndoExtra(); } catch {} }
      restoreOpMap_(opsSnap);
    }
  });
  notify_(ctx, opts.silentEmit ? '' : 'all');
  return { ok: true, params: ctx.scheduleParams, staged: true };
}

export function undoLastStaged(ctx = APP) {
  const step = STATE.undoStack.pop();
  if (!step) return { ok: false };
  step.undo();
  notify_(ctx, step.emit || 'all');
  return { ok: true, label: step.label, remaining: STATE.ops.size };
}

export function revertAllStaged(ctx = APP) {
  const n = STATE.ops.size;
  if (!n && !STATE.undoStack.length) return { ok: false, reverted: 0 };
  while (STATE.undoStack.length) {
    const step = STATE.undoStack.pop();
    if (step && typeof step.undo === 'function') step.undo();
  }
  STATE.ops.clear();
  notify_(ctx, 'all');
  return { ok: true, reverted: n };
}

export function cancelStagedByKey(opKey, ctx = APP) {
  const op = STATE.ops.get(opKey);
  if (!op) return { ok: false };
  const m = op.meta || {};
  if (op.kind === 'mark') {
    findMatching_(ctx.ranch, m.nameJp, m.birthYear).forEach((h) => { h.note = setMarkV6InNote(h.note, op.baseline); });
    findMatching_(ctx.activeHorses, m.nameJp, m.birthYear).forEach((h) => { h.note = setMarkV6InNote(h.note, op.baseline); });
    saveLocalMark({ nameJp: m.nameJp, birthYear: m.birthYear }, op.baseline);
  } else if (op.kind === 'tasks') {
    findMatching_(ctx.ranch, m.nameJp, m.birthYear).forEach((h) => { h.note = setTasksInNote(h.note, op.baseline); });
    findMatching_(ctx.activeHorses, m.nameJp, m.birthYear).forEach((h) => { h.note = setTasksInNote(h.note, op.baseline); });
  } else if (op.kind === 'role') {
    findMatching_(ctx.ranch, m.nameJp, m.birthYear).forEach((h) => { h.note = setRoleTagInNote(h.note, op.baseline); });
    findMatching_(ctx.activeHorses, m.nameJp, m.birthYear).forEach((h) => { h.note = setRoleTagInNote(h.note, op.baseline); });
  } else if (op.kind === 'ace') {
    if (m.targetType === 'foal09' && m.foalRef) m.foalRef.note = op.baseline.note;
    else {
      findMatching_(ctx.ranch, m.nameJp, m.birthYear).forEach((h) => { h.note = toggleAceTagInNote(h.note, Boolean(op.baseline)); });
      findMatching_(ctx.activeHorses, m.nameJp, m.birthYear).forEach((h) => { h.note = toggleAceTagInNote(h.note, Boolean(op.baseline)); });
    }
  } else if (op.kind === 'region') {
    findMatching_(ctx.ranch, m.nameJp, m.birthYear).forEach((h) => { h.region = op.baseline; });
    findMatching_(ctx.activeHorses, m.nameJp, m.birthYear).forEach((h) => { h.origin = op.baseline; });
  } else if (op.kind === 'wish' || op.kind === 'buy') {
    const idx = (ctx.ranch || []).findIndex((r) => r && normKey(r.nameJp) === normKey(m.nameJp) && (!m.birthYear || Number(r.birthYear) === m.birthYear));
    if (op.baseline && op.baseline.existed && op.baseline.row) {
      if (idx >= 0) ctx.ranch[idx] = clone(op.baseline.row);
      else ctx.ranch.push(clone(op.baseline.row));
    } else if (idx >= 0) {
      ctx.ranch.splice(idx, 1);
    }
  } else if (opKey.startsWith('param:')) {
    if (op.baseline === null) {
      ctx.scheduleParams = (ctx.scheduleParams || []).filter((p) => p && p.key !== m.paramKey);
    } else {
      const up = upsertScheduleParam(ctx.scheduleParams, m.paramKey, op.baseline, m.category, m.desc);
      if (up.ok) ctx.scheduleParams = up.params;
    }
    if (typeof m.onUndoExtra === 'function') { try { m.onUndoExtra(); } catch {} }
  }
  STATE.ops.delete(opKey);
  if (!STATE.ops.size) STATE.undoStack = [];
  notify_(ctx, 'all');
  return { ok: true, remaining: STATE.ops.size };
}

export function buildCommitPayload(ctx = APP) {
  const ranchUpserts = [];
  const noteMap = new Map();
  const regionMoves = [];
  const foal09Aces = [];
  const paramUpdates = [];

  const getNotePatch = (m) => {
    const k = m.horseKey;
    if (!noteMap.has(k)) noteMap.set(k, { nameJp: m.nameJp, birthYear: m.birthYear, hasMark: false, mark: '', hasTasks: false, tasks: [], hasRole: false, role: '', hasAce: false, ace: false, syncToActive: true });
    return noteMap.get(k);
  };

  for (const op of STATE.ops.values()) {
    const m = op.meta || {};
    if (op.kind === 'wish' || op.kind === 'buy') {
      const curRow = findMatching_(ctx.ranch, m.nameJp, m.birthYear)[0] || (op.nextVal && op.nextVal.row);
      if (curRow) ranchUpserts.push({ horse: clone(curRow), originalKey: m.originalKey || null });
    } else if (op.kind === 'mark') {
      const np = getNotePatch(m);
      np.hasMark = true; np.mark = op.nextVal;
      if (m.syncToActive === false) np.syncToActive = false;
    } else if (op.kind === 'tasks') {
      const np = getNotePatch(m);
      np.hasTasks = true; np.tasks = Array.isArray(op.nextVal) ? op.nextVal.slice() : [];
      if (m.syncToActive === false) np.syncToActive = false;
    } else if (op.kind === 'role') {
      const np = getNotePatch(m);
      np.hasRole = true; np.role = op.nextVal;
    } else if (op.kind === 'ace') {
      if (m.targetType === 'foal09') {
        foal09Aces.push({ foal: clone(m.foalRef || m.foalSnap), rowIndex: m.rowIndex });
      } else {
        const np = getNotePatch(m);
        np.hasAce = true; np.ace = Boolean(op.nextVal);
      }
    } else if (op.kind === 'region') {
      regionMoves.push({ nameJp: m.nameJp, birthYear: m.birthYear, region: op.nextVal });
    } else if (op.opKey.startsWith('param:')) {
      paramUpdates.push({ key: m.paramKey, value: op.nextVal, category: m.category, desc: m.desc });
    }
  }

  return {
    ranchUpserts,
    notePatches: [...noteMap.values()],
    regionMoves,
    foal09Aces,
    paramUpdates
  };
}

async function commitLegacyFallback_(payload, ctx = APP) {
  let lastRanch = null, lastActive = null, lastFoals = null, lastParams = null;
  for (const ru of payload.ranchUpserts) {
    const r = await gasCall('upsertRanchHorse', { horse: ru.horse, originalKey: ru.originalKey || undefined });
    if (Array.isArray(r.ranch)) lastRanch = r.ranch;
  }
  for (const np of payload.notePatches) {
    if (np.hasMark || np.hasTasks || np.hasRole) {
      const arg = {};
      if (np.hasMark) arg.mark = np.mark;
      if (np.hasTasks) arg.tasks = np.tasks;
      if (np.hasRole) arg.role = np.role;
      const r = await gasCall('batchSetHorseMark', { items: [{ nameJp: np.nameJp, birthYear: np.birthYear }], mark: arg, syncToActive: np.syncToActive !== false });
      if (Array.isArray(r.ranch)) lastRanch = r.ranch;
      if (Array.isArray(r.activeHorses)) lastActive = r.activeHorses;
    }
    if (np.hasAce) {
      const aHit = findMatching_(ctx.activeHorses, np.nameJp, np.birthYear)[0];
      if (aHit) {
        const r = await gasCall('upsertActiveHorse', { horse: { nameJp: np.nameJp, birthYear: np.birthYear, note: aHit.note, _noteOnly: true, _aceEnable: np.ace }, syncToRanch: true });
        if (Array.isArray(r.ranch)) lastRanch = r.ranch;
        if (Array.isArray(r.activeHorses)) lastActive = r.activeHorses;
      } else {
        const rHit = findMatching_(ctx.ranch, np.nameJp, np.birthYear)[0];
        if (rHit) {
          const r = await gasCall('upsertRanchHorse', { horse: rHit, originalKey: { nameJp: rHit.nameJp, birthYear: rHit.birthYear } });
          if (Array.isArray(r.ranch)) lastRanch = r.ranch;
        }
      }
    }
  }
  const byReg = new Map();
  payload.regionMoves.forEach((rm) => {
    if (!byReg.has(rm.region)) byReg.set(rm.region, []);
    byReg.get(rm.region).push({ nameJp: rm.nameJp, birthYear: rm.birthYear });
  });
  for (const [reg, items] of byReg.entries()) {
    const r = await gasCall('batchUpdateRegion', { items, region: reg });
    if (Array.isArray(r.ranch)) lastRanch = r.ranch;
    if (Array.isArray(r.activeHorses)) lastActive = r.activeHorses;
  }
  for (const f of payload.foal09Aces) {
    const r = await gasCall('upsertFoal', { foal: f.foal, rowIndex: f.rowIndex });
    if (Array.isArray(r.foals)) lastFoals = r.foals;
  }
  if (payload.paramUpdates.length && Array.isArray(ctx.scheduleParams) && ctx.scheduleParams.length) {
    const r = await gasCall('saveParams', { scheduleParams: ctx.scheduleParams });
    if (Array.isArray(r.scheduleParams)) lastParams = r.scheduleParams;
  }
  return { ok: true, legacyFallback: true, ranch: lastRanch, activeHorses: lastActive, foals: lastFoals, scheduleParams: lastParams };
}

export async function commitAllStaged(ctx = APP) {
  if (STATE.committing) return { ok: false, busy: true };
  const total = STATE.ops.size;
  if (!total) return { ok: true, committed: 0 };
  STATE.committing = true;
  notify_(ctx, '');
  const payload = buildCommitPayload(ctx);
  try {
    let res;
    try {
      res = await gasCall('commitStagedChanges', payload);
    } catch (err) {
      const msg = String((err && err.message) || err || '');
      if (/未知|unknown|commitStagedChanges|not found/i.test(msg)) {
        res = await commitLegacyFallback_(payload, ctx);
      } else {
        throw err;
      }
    }
    if (Array.isArray(res.ranch)) ctx.ranch = res.ranch;
    if (Array.isArray(res.activeHorses) && !ctx.scheduleDirty) ctx.activeHorses = res.activeHorses;
    if (Array.isArray(res.foals)) ctx.foals = res.foals;
    if (Array.isArray(res.scheduleParams)) ctx.scheduleParams = res.scheduleParams;
    if (res.revRanch && ctx.revisions) ctx.revisions.ranch = res.revRanch;
    if (res.revActive && ctx.revisions) ctx.revisions.active = res.revActive;
    if (res.digests) ctx.hotDigests = res.digests;

    STATE.ops.clear();
    STATE.undoStack = [];
    STATE.committing = false;
    notify_(ctx, 'all');
    toast(`💾 已一次寫入雲端共 ${total} 筆變更！${res.legacyFallback ? '（舊版GAS相容模式）' : ''}`, 3200);
    return { ok: true, committed: total, res };
  } catch (e) {
    STATE.committing = false;
    notify_(ctx, '');
    toast(`❌ 寫入失敗（暫存仍完整保留，可重試）：${e.message || e}`, 4500);
    return { ok: false, error: (e && e.message) || String(e) };
  }
}
