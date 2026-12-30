// WP10 2026 V6.0.3 — 04_Batch_Actions.js (+ dual-key birthYear+damRaw tracking) (pure BMP, 8 strategic roles + 5 marks + staged commit)
const VALID_MARKS_GAS_ = ['\u2605','\u25CE','\u25EF','\u25B2','\u25B3'];
const VALID_ROLES_GAS_ = ['\u738B\u724C','\u5099\u63F4','\u526F\u7CFB','\u7368\u82D7','\u5EFA\u7CFB','\u6D17\u8840','\u73CD\u85CF','\u6E05\u5009'];
function parseMarkRoleArgGas_(arg) {
  if (arg && typeof arg === 'object' && !Array.isArray(arg)) {
    const hasMark = Object.prototype.hasOwnProperty.call(arg, 'mark');
    const hasRole = Object.prototype.hasOwnProperty.call(arg, 'role');
    const ms = hasMark ? String(arg.mark || '') : '';
    const rs = hasRole ? String(arg.role || '') : '';
    return { hasMark: hasMark, mark: VALID_MARKS_GAS_.indexOf(ms) >= 0 ? ms : '', hasRole: hasRole, role: VALID_ROLES_GAS_.indexOf(rs) >= 0 ? rs : '' };
  }
  const raw = String(arg || '');
  if (raw.indexOf('ROLE:') === 0) {
    const r = raw.slice(5).trim();
    return { hasMark: false, mark: '', hasRole: true, role: VALID_ROLES_GAS_.indexOf(r) >= 0 ? r : '' };
  }
  return { hasMark: true, mark: VALID_MARKS_GAS_.indexOf(raw) >= 0 ? raw : '', hasRole: false, role: '' };
}
function setMarkTagInNoteGas_(noteStr, mark) {
  const valid = VALID_MARKS_GAS_.indexOf(String(mark || '')) >= 0 ? String(mark) : '';
  const cleaned = String(noteStr || '').replace(/\[\u5370:[\u2605\u25CE\u25EF\u25B2\u25B3]\]\s*/g, '').replace(/\uFF5C\s*\uFF5C+/g, '\uFF5C').replace(/^\uFF5C+|\uFF5C+$/g, '').trim();
  if (!valid) return cleaned;
  const acePrefix = '[\uD83D\uDC51\u4E3B\u529B]';
  if (cleaned.indexOf(acePrefix) === 0) {
    const rest = cleaned.slice(acePrefix.length).trim();
    return acePrefix + ' [\u5370:' + valid + ']' + (rest ? ' ' + rest : '');
  }
  return '[\u5370:' + valid + ']' + (cleaned ? ' ' + cleaned : '');
}
function setRoleTagInNoteGas_(noteStr, role) {
  const valid = VALID_ROLES_GAS_.indexOf(String(role || '')) >= 0 ? String(role) : '';
  const cleaned = String(noteStr || '').replace(/\[\u89D2:[^\]]*\]\s*/g, '').replace(/\uFF5C\s*\uFF5C+/g, '\uFF5C').replace(/^\uFF5C+|\uFF5C+$/g, '').trim();
  if (!valid) return cleaned;
  const m = cleaned.match(/^((?:\[\uD83D\uDC51\u4E3B\u529B\]\s*)?(?:\[\u5370:[\u2605\u25CE\u25EF\u25B2\u25B3]\]\s*)?)(.*)$/);
  const head = (m && m[1] || '').trim(), rest = (m && m[2] || '').trim();
  return head ? (head + ' [\u89D2:' + valid + ']' + (rest ? ' ' + rest : '')) : ('[\u89D2:' + valid + ']' + (rest ? ' ' + rest : ''));
}
function applyMarkRolePatchGas_(prevNote, spec) {
  let out = String(prevNote || '');
  if (spec.hasMark) out = setMarkTagInNoteGas_(out, spec.mark);
  if (spec.hasRole) out = setRoleTagInNoteGas_(out, spec.role);
  return out;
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
  if (sets.exactSet.size === 0 && sets.nameOnlySet.size === 0) return { ok: false, error: '未選取任何要設定印記或角色的馬匹' };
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
    return { ok: true, mark: spec.mark, role: spec.role, updated01: updated01, updated05: updated05, revRanch: revR, revActive: revA, digests: getHotDigests_(ss), ranch: readRanchSheet_(ss), activeHorses: updated05 > 0 ? readActiveHorsesSheet_(ss) : null };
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
        const resolved = resolveRanchUpsertTargetUnlocked_(ss, sh01, horse, orig);
        if (resolved.conflict) throw new Error(resolved.error);
        const targetH = resolved.horse;
        if (resolved.renamedFrom && String(targetH.note || '').indexOf('[幼名:') < 0) {
          targetH.note = ((targetH.note || '') + ' [幼名:' + resolved.renamedFrom + ']').trim();
        }
        const rowArr = ranchObjToRow_(targetH);
        if (resolved.rowIdx >= 2) sh01.getRange(resolved.rowIdx, 1, 1, rowArr.length).setValues([rowArr]);
        else sh01.appendRow(rowArr);
        if (resolved.rowIdx >= 2 && resolved.renamedFrom) {
          const cas = cascadeRenameReferencesUnlocked_(ss, resolved.renamedFrom, targetH.nameJp, resolved.originalKey.birthYear, targetH.birthYear, { skip01SelfRow: resolved.rowIdx, newRegion: targetH.region || '' });
          if (cas.dirty05) touched05 = true;
          if (cas.dirty09) touched09 = true;
        }
        applied.ranchUpserts++; touched01 = true;
      });
    }
    if (notePatches.length) {
      const byExact = {}, byName = {};
      notePatches.forEach(function(np) {
        if (!np || !np.nameJp) return;
        const nk = normKey_(np.nameJp), yr = Number(np.birthYear) || 0;
        if (!nk) return;
        if (yr > 0) byExact[nk + '_' + yr] = np; else byName[nk] = np;
      });
      const applyOneNote_ = function(prev, np) {
        let out = cleanMojibakeText_(prev);
        if (np.hasAce) out = toggleAceTagInNoteGas_(out, Boolean(np.ace));
        if (np.hasMark) out = setMarkTagInNoteGas_(out, np.mark);
        if (np.hasRole) out = setRoleTagInNoteGas_(out, np.role);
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
        if (yr > 0) rExact[nk + '_' + yr] = reg; else rName[nk] = reg;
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
              applied.foals09++; touched09 = true;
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
        else { sh08.appendRow([pu.category || '\u6230\u7565\u61B2\u6CD5', k, val, pu.desc || '']); keyMap[k] = sh08.getLastRow(); }
        applied.params08++; touched08 = true;
      });
    }
    const revR = touched01 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH) : null;
    const revA = touched05 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE) : null;
    return {
      ok: true, applied: applied, revRanch: revR, revActive: revA, digests: getHotDigests_(ss),
      ranch: touched01 ? readRanchSheet_(ss) : null,
      activeHorses: touched05 ? readActiveHorsesSheet_(ss) : null,
      foals: touched09 ? readFoalsSheet_(ss) : null,
      scheduleParams: touched08 ? readScheduleParamsSheet_(ss) : null
    };
  });
}

// V6.0.3 Dual-Key Identity Engine: Key1 (nameJp + birthYear) -> Key2 (birthYear + damRaw on live rows)
const ARCHIVED_RANCH_STATUSES_GAS_ = ['\u820A\u6A94\u5C01\u5B58', '\u5DF2\u9000\u5F79\u552E\u51FA'];
const INVALID_DAM_KEYS_GAS_ = new Set(['\u4E0D\u660E', 'unknown', '\u672A\u8A2D\u5B9A', '\u306A\u3057', 'none', '\u7E41\u6B96\u725D\u99AC', '\u81EA\u5BB6\u6BCD\u99AC']);

function isLiveRanchStatusGas_(statusStr) {
  const s = String(statusStr || '').trim();
  return ARCHIVED_RANCH_STATUSES_GAS_.indexOf(s) < 0;
}
function findLiveRowsByBirthDam_(sh01, birthYear, damRaw, excludeRowIdx) {
  const out = [];
  if (!sh01 || sh01.getLastRow() < 2) return out;
  const targetY = parseCleanInt_(birthYear, 0);
  const damK = normKey_(damRaw);
  if (targetY <= 1800 || !damK || damK.length < 2 || INVALID_DAM_KEYS_GAS_.has(damK)) return out;
  const nRows = sh01.getLastRow() - 1;
  const maxC = Math.min(16, sh01.getLastColumn());
  const vals = sh01.getRange(2, 1, nRows, maxC).getValues();
  for (let i = 0; i < nRows; i++) {
    const rNum = i + 2;
    if (rNum === excludeRowIdx) continue;
    const rName = String(vals[i][0] || '').trim();
    if (!rName) continue;
    const rYear = parseCleanInt_(vals[i][1], 0);
    const rDam = maxC >= 5 ? normKey_(vals[i][4]) : '';
    const rStatus = maxC >= 16 ? String(vals[i][15] || '').trim() : '';
    if (rYear === targetY && rDam === damK && isLiveRanchStatusGas_(rStatus)) {
      out.push({ row: rNum, name: rName, year: rYear, status: rStatus || '\u5728\u7C4D\u4E2D' });
    }
  }
  return out;
}
function mergeNotePreserveMetaGas_(prevNote, nextNote) {
  const prev = cleanMojibakeText_(prevNote || '');
  let out = cleanMojibakeText_(nextNote || '');
  if (!prev) return out;
  const aceTag = '[\uD83D\uDC51\u4E3B\u529B]';
  if (prev.indexOf(aceTag) >= 0 && out.indexOf(aceTag) < 0) out = toggleAceTagInNoteGas_(out, true);
  const prevMark = prev.match(/\[\u5370:([\u2605\u25CE\u25EF\u25B2\u25B3])\]/);
  if (prevMark && !/\[\u5370:[\u2605\u25CE\u25EF\u25B2\u25B3]\]/.test(out)) out = setMarkTagInNoteGas_(out, prevMark[1]);
  const prevRole = prev.match(/\[\u89D2:([^\]]+)\]/);
  if (prevRole && !/\[\u89D2:[^\]]+\]/.test(out)) out = setRoleTagInNoteGas_(out, prevRole[1]);
  return out;
}
function mergeRanchPreserveFieldsGas_(prevObj, nextObj) {
  if (!prevObj) return Object.assign({}, nextObj);
  const merged = Object.assign({}, prevObj, nextObj);
  const strKeep = [
    'sireRaw', 'damRaw', 'factorsRaw', 'editLocation', 'stallionFactorTier', 'femaleFamily',
    'facilityTop10', 'dramaFactor', 'trackedOffspringSummary', 'spGrade', 'shunpatsu', 'konjo',
    'junan', 'seishin', 'kashikosa', 'power', 'kenko', 'turf', 'dirt', 'growth', 'temper',
    'runningStyle', 'region', 'uniqueTrait', 'coat'
  ];
  strKeep.forEach(function(k) {
    const nv = String(nextObj[k] === null || nextObj[k] === undefined ? '' : nextObj[k]).trim();
    if (!nv && prevObj[k]) merged[k] = prevObj[k];
  });
  const numKeep = ['subOutput', 'shun', 'ji', 'sho', 'valuationWan', 'g1Offspring', 'vitality', 'minDist', 'maxDist'];
  numKeep.forEach(function(k) {
    const nv = Number(nextObj[k] || 0);
    if ((!isFinite(nv) || nv <= 0) && Number(prevObj[k] || 0) > 0) merged[k] = prevObj[k];
  });
  if ((!nextObj.rivalBonus || nextObj.rivalBonus === '\u7121') && prevObj.rivalBonus && prevObj.rivalBonus !== '\u7121') merged.rivalBonus = prevObj.rivalBonus;
  if (!nextObj.hasTripleCrown && prevObj.hasTripleCrown) merged.hasTripleCrown = true;
  merged.note = mergeNotePreserveMetaGas_(prevObj.note, nextObj.note);
  return merged;
}
function resolveRanchUpsertTargetUnlocked_(ss, sh01, horse, originalKey) {
  const hasExplicitOrig = Boolean(originalKey && originalKey.nameJp);
  const searchName = hasExplicitOrig ? originalKey.nameJp : horse.nameJp;
  const searchYear = hasExplicitOrig ? originalKey.birthYear : horse.birthYear;
  const rowIdx = findRowByNameYear_(sh01, searchName, searchYear);
  if (rowIdx >= 2) {
    return { rowIdx: rowIdx, horse: horse, originalKey: originalKey, matchedBy: 'name_year', renamedFrom: '' };
  }
  if (!hasExplicitOrig && horse._allowDuplicateFoal !== true) {
    const hits = findLiveRowsByBirthDam_(sh01, horse.birthYear, horse.damRaw, -1);
    if (hits.length === 1) {
      const hit = hits[0];
      const prevObj = readRanchSheet_(ss).find(function(r) {
        return normKey_(r.nameJp) === normKey_(hit.name) && Number(r.birthYear) === Number(hit.year);
      }) || null;
      const mergedHorse = mergeRanchPreserveFieldsGas_(prevObj, horse);
      return {
        rowIdx: hit.row,
        horse: mergedHorse,
        originalKey: { nameJp: hit.name, birthYear: hit.year },
        matchedBy: 'birth_dam',
        renamedFrom: normKey_(hit.name) !== normKey_(horse.nameJp) ? hit.name : ''
      };
    }
    if (hits.length >= 2) {
      const names = hits.map(function(x) { return x.name + '(' + x.status + ')'; }).join('\u3001');
      return {
        conflict: true,
        candidates: hits,
        error: '\u5075\u6E2C\u5230\u6D3B\u99AC\u5340\u5DF2\u6709 ' + hits.length + ' \u7B46\u540C\u751F\u5E74(' + horse.birthYear + ')\uFF0B\u540C\u6BCD\u99AC(' + horse.damRaw + ')\u7D00\u9304\uFF1A' + names + '\u3002\u8ACB\u5148\u5C07\u4E0D\u9700\u8981\u7684\u820A\u5217\u6539\u70BA\u300C\u820A\u6A94\u5C01\u5B58\u300D\u6216\u522A\u9664\u5F8C\u518D\u5B58\u6A94\u3002'
      };
    }
  }
  return { rowIdx: -1, horse: horse, originalKey: originalKey, matchedBy: 'insert', renamedFrom: '' };
}
