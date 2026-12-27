/**
 * WP10 2026 V5.5-A 微後端 — 檔案 4/4：04_Batch_Actions.js
 * 職責：單鎖原子批次刪除 (batchDeleteRanchHorses) 與批次設定 5 級印記 (batchSetHorseMark)
 * 嚴格遵守 01 表 41 欄 (A:AO) 契約與純 BMP 無 4-byte emoji 紅線
 */

const VALID_MARKS_GAS_ = ['\u2605', '\u25CE', '\u25EF', '\u25B2', '\u25B3'];

function setMarkTagInNoteGas_(noteStr, mark) {
  const valid = VALID_MARKS_GAS_.indexOf(String(mark || '')) >= 0 ? String(mark) : '';
  const cleaned = String(noteStr || '')
    .replace(/\[印:[\u2605\u25CE\u25EF\u25B2\u25B3]\]\s*/g, '')
    .replace(/｜\s*｜+/g, '｜')
    .replace(/^｜+|｜+$/g, '')
    .trim();
  if (!valid) return cleaned;
  const acePrefix = '[\uD83D\uDC51主力]';
  if (cleaned.indexOf(acePrefix) === 0) {
    const rest = cleaned.slice(acePrefix.length).trim();
    return acePrefix + ' [印:' + valid + ']' + (rest ? ' ' + rest : '');
  }
  return '[印:' + valid + ']' + (cleaned ? ' ' + cleaned : '');
}

function buildBatchTargetSets_(items) {
  const list = Array.isArray(items) ? items : [];
  const exactSet = new Set();
  const nameOnlySet = new Set();
  list.forEach(function(it) {
    if (!it || !it.nameJp) return;
    const nk = normKey_(it.nameJp);
    const yr = Number(it.birthYear) || 0;
    if (!nk) return;
    if (yr > 0) exactSet.add(nk + '_' + yr);
    else nameOnlySet.add(nk);
  });
  return { exactSet: exactSet, nameOnlySet: nameOnlySet, count: list.length };
}

function apiBatchDeleteRanchHorses_(items, alsoDeleteActive) {
  const sets = buildBatchTargetSets_(items);
  if (sets.exactSet.size === 0 && sets.nameOnlySet.size === 0) {
    return { ok: false, error: '未選取任何要刪除的馬匹' };
  }
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
    if (!sh01 || sh01.getLastRow() < 2) return { ok: false, error: '找不到 01 表或無資料' };

    const nRows = sh01.getLastRow() - 1;
    const ny = sh01.getRange(2, 1, nRows, 2).getValues();
    const delRows01 = [];
    for (let i = 0; i < nRows; i++) {
      const nk = normKey_(ny[i][0]);
      const yr = Number(ny[i][1]) || 0;
      if (nk && (sets.exactSet.has(nk + '_' + yr) || sets.nameOnlySet.has(nk))) {
        delRows01.push(i + 2);
      }
    }
    delRows01.sort(function(a, b) { return b - a; }).forEach(function(rIdx) { sh01.deleteRow(rIdx); });

    let del05Count = 0, revA = null, actOut = null;
    if (alsoDeleteActive) {
      const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
      if (sh05 && sh05.getLastRow() >= 2) {
        const n5 = sh05.getLastRow() - 1;
        const ny5 = sh05.getRange(2, 1, n5, 2).getValues();
        const delRows05 = [];
        for (let j = 0; j < n5; j++) {
          const nk5 = normKey_(ny5[j][0]);
          const yr5 = Number(ny5[j][1]) || 0;
          if (nk5 && (sets.exactSet.has(nk5 + '_' + yr5) || sets.nameOnlySet.has(nk5))) {
            delRows05.push(j + 2);
          }
        }
        delRows05.sort(function(a, b) { return b - a; }).forEach(function(rIdx) { sh05.deleteRow(rIdx); });
        del05Count = delRows05.length;
        if (del05Count > 0) {
          revA = bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE);
          actOut = readActiveHorsesSheet_(ss);
        }
      }
    }

    const revR = delRows01.length > 0 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH) : null;
    return {
      ok: true, deleted01: delRows01.length, deleted05: del05Count,
      rev: revR, revRanch: revR, revActive: revA, digests: getHotDigests_(ss),
      ranch: readRanchSheet_(ss), activeHorses: actOut
    };
  });
}

function apiBatchSetHorseMark_(items, mark, syncToActive) {
  const sets = buildBatchTargetSets_(items);
  if (sets.exactSet.size === 0 && sets.nameOnlySet.size === 0) {
    return { ok: false, error: '未選取任何要設定印記的馬匹' };
  }
  const safeMark = VALID_MARKS_GAS_.indexOf(String(mark || '')) >= 0 ? String(mark) : '';
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
    let updated01 = 0, updated05 = 0;

    if (sh01 && sh01.getLastRow() >= 2) {
      const nRows = sh01.getLastRow() - 1;
      const ny = sh01.getRange(2, 1, nRows, 2).getValues();
      const noteCol = sh01.getRange(2, 15, nRows, 1).getValues();
      for (let i = 0; i < nRows; i++) {
        const nk = normKey_(ny[i][0]);
        const yr = Number(ny[i][1]) || 0;
        if (nk && (sets.exactSet.has(nk + '_' + yr) || sets.nameOnlySet.has(nk))) {
          const prev = cleanMojibakeText_(noteCol[i][0]);
          const next = setMarkTagInNoteGas_(prev, safeMark);
          if (next !== prev) { noteCol[i][0] = next; updated01++; }
        }
      }
      if (updated01 > 0) sh01.getRange(2, 15, nRows, 1).setValues(noteCol);
    }

    if (syncToActive) {
      const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
      if (sh05 && sh05.getLastRow() >= 2) {
        const n5 = sh05.getLastRow() - 1;
        const ny5 = sh05.getRange(2, 1, n5, 2).getValues();
        const note5 = sh05.getRange(2, 32, n5, 1).getValues();
        for (let j = 0; j < n5; j++) {
          const nk5 = normKey_(ny5[j][0]);
          const yr5 = Number(ny5[j][1]) || 0;
          if (nk5 && (sets.exactSet.has(nk5 + '_' + yr5) || sets.nameOnlySet.has(nk5))) {
            const prev5 = cleanMojibakeText_(note5[j][0]);
            const next5 = setMarkTagInNoteGas_(prev5, safeMark);
            if (next5 !== prev5) { note5[j][0] = next5; updated05++; }
          }
        }
        if (updated05 > 0) sh05.getRange(2, 32, n5, 1).setValues(note5);
      }
    }

    const revR = updated01 > 0 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH) : null;
    const revA = updated05 > 0 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE) : null;
    return {
      ok: true, mark: safeMark, updated01: updated01, updated05: updated05,
      revRanch: revR, revActive: revA, digests: getHotDigests_(ss),
      ranch: readRanchSheet_(ss), activeHorses: updated05 > 0 ? readActiveHorsesSheet_(ss) : null
    };
  });
}
