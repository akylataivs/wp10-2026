// WP10 2026 V6.0 — 04_Batch_Actions.js (pure BMP, 4-tier marks + 3 multi-select tasks + auto-clean + staged commit)
const VALID_MARKS_V6_GAS_ = ['\u2605','\u25CE','\u25EF','\u25B3'];
const VALID_TASKS_V6_GAS_ = ['\u5EFA\u7CFB','\u6D17\u8840','\u73CD\u85CF'];
const LEGACY_ROLE_TO_MARK_GAS_ = {'\u738B\u724C':'\u2605','\u5099\u63F4':'\u25CE','\u6E05\u5009':'\u25B3'};
const LEGACY_ROLE_TO_TASK_GAS_ = {'\u5EFA\u7CFB':'\u5EFA\u7CFB','\u526F\u7CFB':'\u5EFA\u7CFB','\u7368\u82D7':'\u5EFA\u7CFB','\u6D17\u8840':'\u6D17\u8840','\u73CD\u85CF':'\u73CD\u85CF'};

function normalizeMarkV6Gas_(m) {
  const s = String(m || '').trim();
  if (s === '\u25B2') return '\u25EF';
  return VALID_MARKS_V6_GAS_.indexOf(s) >= 0 ? s : '';
}

function normalizeTasksV6Gas_(raw) {
  const arr = Array.isArray(raw) ? raw : String(raw || '').split(/[,，、\s]+/);
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const t = String(arr[i] || '').trim();
    const mapped = VALID_TASKS_V6_GAS_.indexOf(t) >= 0 ? t : (LEGACY_ROLE_TO_TASK_GAS_[t] || '');
    if (mapped && out.indexOf(mapped) < 0) out.push(mapped);
  }
  out.sort(function(a, b) { return VALID_TASKS_V6_GAS_.indexOf(a) - VALID_TASKS_V6_GAS_.indexOf(b); });
  return out;
}

function extractNoteStateV6Gas_(noteStr) {
  const raw = String(noteStr || '');
  const mHit = raw.match(/\[\u5370:([\u2605\u25CE\u25EF\u25B2\u25B3])\]/);
  const rHit = raw.match(/\[\u89D2:([^\]]+)\]/);
  const tHit = raw.match(/\[\u4EFB:([^\]]+)\]/);
  const hasAce = raw.indexOf('[\uD83D\uDC51\u4E3B\u529B]') >= 0;
  const legacyRole = rHit ? String(rHit[1] || '').trim() : '';
  let mark = mHit ? normalizeMarkV6Gas_(mHit[1]) : '';
  if (!mark) {
    if (hasAce || legacyRole === '\u738B\u724C') mark = '\u2605';
    else if (LEGACY_ROLE_TO_MARK_GAS_[legacyRole]) mark = LEGACY_ROLE_TO_MARK_GAS_[legacyRole];
  }
  const tasks = normalizeTasksV6Gas_(tHit ? tHit[1] : '');
  if (legacyRole && LEGACY_ROLE_TO_TASK_GAS_[legacyRole]) {
    const lt = LEGACY_ROLE_TO_TASK_GAS_[legacyRole];
    if (tasks.indexOf(lt) < 0) tasks.push(lt);
  }
  tasks.sort(function(a, b) { return VALID_TASKS_V6_GAS_.indexOf(a) - VALID_TASKS_V6_GAS_.indexOf(b); });
  const rest = raw
    .replace(/\[\uD83D\uDC51\u4E3B\u529B\]\s*/g, '')
    .replace(/\[\u5370:[\u2605\u25CE\u25EF\u25B2\u25B3]\]\s*/g, '')
    .replace(/\[\u89D2:[^\]]*\]\s*/g, '')
    .replace(/\[\u4EFB:[^\]]*\]\s*/g, '')
    .replace(/\uFF5C\s*\uFF5C+/g, '\uFF5C')
    .replace(/^\uFF5C+|\uFF5C+$/g, '')
    .trim();
  return { mark: mark, tasks: tasks, rest: rest };
}

function buildCleanNoteV6Gas_(mark, tasks, rest) {
  const parts = [];
  const vm = normalizeMarkV6Gas_(mark);
  const vt = normalizeTasksV6Gas_(tasks);
  if (vm) parts.push('[\u5370:' + vm + ']');
  if (vt.length) parts.push('[\u4EFB:' + vt.join(',') + ']');
  if (rest) parts.push(rest);
  return parts.join(' ').trim();
}

function parseMarkRoleArgGas_(arg) {
  if (arg && typeof arg === 'object' && !Array.isArray(arg)) {
    const hasMark = Object.prototype.hasOwnProperty.call(arg, 'mark');
    const hasTasks = Object.prototype.hasOwnProperty.call(arg, 'tasks');
    const hasRole = Object.prototype.hasOwnProperty.call(arg, 'role');
    return {
      hasMark: hasMark, mark: hasMark ? normalizeMarkV6Gas_(arg.mark) : '',
      hasTasks: hasTasks, tasks: hasTasks ? normalizeTasksV6Gas_(arg.tasks) : [],
      hasRole: hasRole, role: hasRole ? String(arg.role || '').trim() : ''
    };
  }
  const raw = String(arg || '');
  if (raw.indexOf('TASKS:') === 0) {
    return { hasMark: false, mark: '', hasTasks: true, tasks: normalizeTasksV6Gas_(raw.slice(6)), hasRole: false, role: '' };
  }
  if (raw.indexOf('ROLE:') === 0) {
    return { hasMark: false, mark: '', hasTasks: false, tasks: [], hasRole: true, role: raw.slice(5).trim() };
  }
  return { hasMark: true, mark: normalizeMarkV6Gas_(raw), hasTasks: false, tasks: [], hasRole: false, role: '' };
}

function applyMarkRolePatchGas_(prevNote, spec) {
  const st = extractNoteStateV6Gas_(prevNote);
  let mark = st.mark, tasks = st.tasks.slice();
  if (spec.hasRole) {
    const r = String(spec.role || '').trim();
    if (!r) { tasks = []; }
    else if (LEGACY_ROLE_TO_MARK_GAS_[r]) { mark = LEGACY_ROLE_TO_MARK_GAS_[r]; }
    else if (LEGACY_ROLE_TO_TASK_GAS_[r]) { tasks = normalizeTasksV6Gas_([LEGACY_ROLE_TO_TASK_GAS_[r]]); }
    else { tasks = normalizeTasksV6Gas_(r); }
  }
  if (spec.hasMark) mark = normalizeMarkV6Gas_(spec.mark);
  if (spec.hasTasks) tasks = normalizeTasksV6Gas_(spec.tasks);
  return buildCleanNoteV6Gas_(mark, tasks, st.rest);
}

function buildBatchTargetSets_(items) {
  const list = Array.isArray(items) ? items : [], exactSet = new Set(), nameOnlySet = new Set();
  list.forEach(function(it) {
    if (!it || !it.nameJp) return;
    const nk = normKey_(it.nameJp), yr = Number(it.birthYear) || 0;
    if (!nk) return;
    if (yr > 0) exactSet.add(nk + '_' + yr); else nameOnlySet.add(nk);
  });
  return { exactSet: exactSet, nameOnlySet: nameOnlySet, count: list.length };
}

function apiBatchDeleteRanchHorses_(items, alsoDeleteActive) {
  const sets = buildBatchTargetSets_(items);
  if (sets.exactSet.size === 0 && sets.nameOnlySet.size === 0) return { ok: false, error: '未選取任何要刪除的馬匹' };
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
    if (!sh01 || sh01.getLastRow() < 2) return { ok: false, error: '找不到 01 表或無資料' };
    const nRows = sh01.getLastRow() - 1, ny = sh01.getRange(2, 1, nRows, 2).getValues(), delRows01 = [];
    for (let i = 0; i < nRows; i++) {
      const nk = normKey_(ny[i][0]), yr = Number(ny[i][1]) || 0;
      if (nk && (sets.exactSet.has(nk + '_' + yr) || sets.nameOnlySet.has(nk))) delRows01.push(i + 2);
    }
    delRows01.sort(function(a, b) { return b - a; }).forEach(function(rIdx) { sh01.deleteRow(rIdx); });
    let del05Count = 0, revA = null, actOut = null;
    if (alsoDeleteActive) {
      const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
      if (sh05 && sh05.getLastRow() >= 2) {
        const n5 = sh05.getLastRow() - 1, ny5 = sh05.getRange(2, 1, n5, 2).getValues(), delRows05 = [];
        for (let j = 0; j < n5; j++) {
          const nk5 = normKey_(ny5[j][0]), yr5 = Number(ny5[j][1]) || 0;
          if (nk5 && (sets.exactSet.has(nk5 + '_' + yr5) || sets.nameOnlySet.has(nk5))) delRows05.push(j + 2);
        }
        delRows05.sort(function(a, b) { return b - a; }).forEach(function(rIdx) { sh05.deleteRow(rIdx); });
        del05Count = delRows05.length;
        if (del05Count > 0) { revA = bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE); actOut = readActiveHorsesSheet_(ss); }
      }
    }
    const revR = delRows01.length > 0 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH) : null;
    return { ok: true, deleted01: delRows01.length, deleted05: del05Count, rev: revR, revRanch: revR, revActive: revA, digests: getHotDigests_(ss), ranch: readRanchSheet_(ss), activeHorses: actOut };
  });
}

function apiBatchSetHorseMark_(items, mark, syncToActive) {
  const sets = buildBatchTargetSets_(items);
  if (sets.exactSet.size === 0 && sets.nameOnlySet.size === 0) return { ok: false, error: '未選取任何要設定印記或任務的馬匹' };
  const spec = parseMarkRoleArgGas_(mark);
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
    let updated01 = 0, updated05 = 0;
    if (sh01 && sh01.getLastRow() >= 2) {
      const nRows = sh01.getLastRow() - 1, ny = sh01.getRange(2, 1, nRows, 2).getValues(), noteCol = sh01.getRange(2, 15, nRows, 1).getValues();
      for (let i = 0; i < nRows; i++) {
        const nk = normKey_(ny[i][0]), yr = Number(ny[i][1]) || 0;
        if (nk && (sets.exactSet.has(nk + '_' + yr) || sets.nameOnlySet.has(nk))) {
          const prev = cleanMojibakeText_(noteCol[i][0]), next = applyMarkRolePatchGas_(prev, spec);
          if (next !== prev) { noteCol[i][0] = next; updated01++; }
        }
      }
      if (updated01 > 0) sh01.getRange(2, 15, nRows, 1).setValues(noteCol);
    }
    if (syncToActive) {
      const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
      if (sh05 && sh05.getLastRow() >= 2) {
        const n5 = sh05.getLastRow() - 1, ny5 = sh05.getRange(2, 1, n5, 2).getValues(), note5 = sh05.getRange(2, 32, n5, 1).getValues();
        for (let j = 0; j < n5; j++) {
          const nk5 = normKey_(ny5[j][0]), yr5 = Number(ny5[j][1]) || 0;
          if (nk5 && (sets.exactSet.has(nk5 + '_' + yr5) || sets.nameOnlySet.has(nk5))) {
            const prev5 = cleanMojibakeText_(note5[j][0]), next5 = applyMarkRolePatchGas_(prev5, spec);
            if (next5 !== prev5) { note5[j][0] = next5; updated05++; }
          }
        }
        if (updated05 > 0) sh05.getRange(2, 32, n5, 1).setValues(note5);
      }
    }
    const revR = updated01 > 0 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH) : null;
    const revA = updated05 > 0 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE) : null;
    return { ok: true, mark: spec.mark, tasks: spec.tasks, role: spec.role, updated01: updated01, updated05: updated05, revRanch: revR, revActive: revA, digests: getHotDigests_(ss), ranch: readRanchSheet_(ss), activeHorses: updated05 > 0 ? readActiveHorsesSheet_(ss) : null };
  });
}

function apiCommitStagedChanges_(payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  const ranchUpserts = Array.isArray(p.ranchUpserts) ? p.ranchUpserts : [];
  const notePatches = Array.isArray(p.notePatches) ? p.notePatches : [];
  const regionMoves = Array.isArray(p.regionMoves) ? p.regionMoves : [];
  const foal09Aces = Array.isArray(p.foal09Aces) ? p.foal09Aces : [];
  const paramUpdates = Array.isArray(p.paramUpdates) ? p.paramUpdates : [];
  if (!ranchUpserts.length && !notePatches.length && !regionMoves.length && !foal09Aces.length && !paramUpdates.length) {
    return { ok: true, applied: { ranchUpserts: 0, notes01: 0, notes05: 0, regions01: 0, regions05: 0, foals09: 0, params08: 0 } };
  }
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const applied = { ranchUpserts: 0, notes01: 0, notes05: 0, regions01: 0, regions05: 0, foals09: 0, params08: 0 };
    let touched01 = false, touched05 = false, touched08 = false, touched09 = false;

    if (ranchUpserts.length) {
      const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH) || ss.insertSheet(CONFIG.SHEET_RANCH);
      ranchUpserts.forEach(function(item) {
        const horse = item && item.horse ? item.horse : null;
        if (!horse || !horse.nameJp) return;
        const orig = item.originalKey || null;
        const sName = (orig && orig.nameJp) ? orig.nameJp : horse.nameJp;
        const sYear = (orig && orig.birthYear) ? orig.birthYear : horse.birthYear;
        const rowIdx = findRowByNameYear_(sh01, sName, sYear);
        const rowArr = ranchObjToRow_(horse);
        if (rowIdx >= 2) sh01.getRange(rowIdx, 1, 1, rowArr.length).setValues([rowArr]);
        else sh01.appendRow(rowArr);
        applied.ranchUpserts++;
        touched01 = true;
      });
    }

    if (notePatches.length) {
      const byExact = {}, byName = {};
      notePatches.forEach(function(np) {
        if (!np || !np.nameJp) return;
        const nk = normKey_(np.nameJp), yr = Number(np.birthYear) || 0;
        if (!nk) return;
        if (yr > 0) byExact[nk + '_' + yr] = np;
        else byName[nk] = np;
      });
      const applyOneNote_ = function(prev, np) {
        let out = cleanMojibakeText_(prev);
        if (np.hasAce) {
          const stA = extractNoteStateV6Gas_(out);
          out = buildCleanNoteV6Gas_(np.ace ? '\u2605' : (stA.mark === '\u2605' ? '' : stA.mark), stA.tasks, stA.rest);
        }
        if (np.hasMark || np.hasTasks || np.hasRole) {
          out = applyMarkRolePatchGas_(out, {
            hasMark: Boolean(np.hasMark), mark: np.mark,
            hasTasks: Boolean(np.hasTasks), tasks: np.tasks,
            hasRole: Boolean(np.hasRole), role: np.role
          });
        }
        return out;
      };
      const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
      if (sh01 && sh01.getLastRow() >= 2) {
        const nRows = sh01.getLastRow() - 1;
        const ny = sh01.getRange(2, 1, nRows, 2).getValues();
        const noteCol = sh01.getRange(2, 15, nRows, 1).getValues();
        let ch01 = 0;
        for (let i = 0; i < nRows; i++) {
          const nk = normKey_(ny[i][0]), yr = Number(ny[i][1]) || 0;
          const np = (nk && (byExact[nk + '_' + yr] || byName[nk])) || null;
          if (!np) continue;
          const prev = cleanMojibakeText_(noteCol[i][0]), next = applyOneNote_(prev, np);
          if (next !== prev) { noteCol[i][0] = next; ch01++; }
        }
        if (ch01 > 0) { sh01.getRange(2, 15, nRows, 1).setValues(noteCol); applied.notes01 = ch01; touched01 = true; }
      }
      const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
      if (sh05 && sh05.getLastRow() >= 2) {
        const n5 = sh05.getLastRow() - 1;
        const ny5 = sh05.getRange(2, 1, n5, 2).getValues();
        const note5 = sh05.getRange(2, 32, n5, 1).getValues();
        let ch05 = 0;
        for (let j = 0; j < n5; j++) {
          const nk5 = normKey_(ny5[j][0]), yr5 = Number(ny5[j][1]) || 0;
          const np = (nk5 && (byExact[nk5 + '_' + yr5] || byName[nk5])) || null;
          if (!np || np.syncToActive === false) continue;
          const prev5 = cleanMojibakeText_(note5[j][0]), next5 = applyOneNote_(prev5, np);
          if (next5 !== prev5) { note5[j][0] = next5; ch05++; }
        }
        if (ch05 > 0) { sh05.getRange(2, 32, n5, 1).setValues(note5); applied.notes05 = ch05; touched05 = true; }
      }
    }

    if (regionMoves.length) {
      const rExact = {}, rName = {};
      regionMoves.forEach(function(rm) {
        if (!rm || !rm.nameJp) return;
        const nk = normKey_(rm.nameJp), yr = Number(rm.birthYear) || 0;
        const reg = (rm.region === 'US' || rm.region === 'EU') ? rm.region : 'JP';
        if (!nk) return;
        if (yr > 0) rExact[nk + '_' + yr] = reg;
        else rName[nk] = reg;
      });
      const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
      if (sh01 && sh01.getLastRow() >= 2) {
        const nRows = sh01.getLastRow() - 1;
        const ny = sh01.getRange(2, 1, nRows, 2).getValues();
        const regCol = sh01.getRange(2, 39, nRows, 1).getValues();
        let mv01 = 0;
        for (let i = 0; i < nRows; i++) {
          const nk = normKey_(ny[i][0]), yr = Number(ny[i][1]) || 0;
          const reg = (nk && (rExact[nk + '_' + yr] || rName[nk])) || '';
          if (reg && String(regCol[i][0] || '') !== reg) { regCol[i][0] = reg; mv01++; }
        }
        if (mv01 > 0) { sh01.getRange(2, 39, nRows, 1).setValues(regCol); applied.regions01 = mv01; touched01 = true; }
      }
      const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
      if (sh05 && sh05.getLastRow() >= 2) {
        const n5 = sh05.getLastRow() - 1;
        const ny5 = sh05.getRange(2, 1, n5, 2).getValues();
        const reg5 = sh05.getRange(2, 6, n5, 1).getValues();
        let mv05 = 0;
        for (let j = 0; j < n5; j++) {
          const nk5 = normKey_(ny5[j][0]), yr5 = Number(ny5[j][1]) || 0;
          const reg = (nk5 && (rExact[nk5 + '_' + yr5] || rName[nk5])) || '';
          if (reg && String(reg5[j][0] || '') !== reg) { reg5[j][0] = reg; mv05++; }
        }
        if (mv05 > 0) { sh05.getRange(2, 6, n5, 1).setValues(reg5); applied.regions05 = mv05; touched05 = true; }
      }
    }

    if (foal09Aces.length) {
      const sh09 = ss.getSheetByName(CONFIG.SHEET_FOALS);
      if (sh09 && sh09.getLastRow() >= 2) {
        const m = getFoalsColMap_(sh09);
        const noteColIdx = m.cNote >= 0 ? (m.cNote + 1) : -1;
        if (noteColIdx > 0) {
          foal09Aces.forEach(function(item) {
            const rIdx = Number(item && item.rowIndex) || 0;
            if (rIdx >= 2 && rIdx <= sh09.getLastRow() && item.foal) {
              sh09.getRange(rIdx, noteColIdx).setValue(cleanMojibakeText_(item.foal.note || ''));
              applied.foals09++;
              touched09 = true;
            }
          });
        }
      }
    }

    if (paramUpdates.length) {
      const sh08 = ss.getSheetByName(CONFIG.SHEET_SCHED_PARAMS) || ss.insertSheet(CONFIG.SHEET_SCHED_PARAMS);
      const lastR = sh08.getLastRow();
      const keyMap = {};
      if (lastR >= 2) {
        const keys = sh08.getRange(2, 2, lastR - 1, 1).getValues();
        for (let i = 0; i < keys.length; i++) {
          const k = String(keys[i][0] || '').trim();
          if (k) keyMap[k] = i + 2;
        }
      }
      paramUpdates.forEach(function(pu) {
        if (!pu || !pu.key) return;
        const k = String(pu.key).trim();
        const val = typeof pu.value === 'string' ? pu.value : JSON.stringify(pu.value);
        if (keyMap[k]) sh08.getRange(keyMap[k], 3).setValue(val);
        else {
          sh08.appendRow([pu.category || '\u6230\u7565\u61B2\u6CD5', k, val, pu.desc || '']);
          keyMap[k] = sh08.getLastRow();
        }
        applied.params08++;
        touched08 = true;
      });
    }

    const revR = touched01 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH) : null;
    const revA = touched05 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE) : null;
    return {
      ok: true,
      applied: applied,
      revRanch: revR,
      revActive: revA,
      digests: getHotDigests_(ss),
      ranch: touched01 ? readRanchSheet_(ss) : null,
      activeHorses: touched05 ? readActiveHorsesSheet_(ss) : null,
      foals: touched09 ? readFoalsSheet_(ss) : null,
      scheduleParams: touched08 ? readScheduleParamsSheet_(ss) : null
    };
  });
}
