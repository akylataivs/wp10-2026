/**
 * WP10 2026 V5.3 微後端 — 檔案 2/3：02_Sheets_IO.js
 * 職責：01~09 全分頁讀寫、千分位防截斷、單列原子 Upsert/Delete、退役保留原備註與主力標籤、09 轉入 01、02 新增系統
 */

function parseCleanInt_(v, defVal) {
  if (typeof v === 'number' && !isNaN(v)) return Math.round(v);
  const s = String(v === null || v === undefined ? '' : v).replace(/[,\s]/g, '').trim();
  const n = parseInt(s, 10);
  return isNaN(n) ? (defVal || 0) : n;
}

function parseCleanFloat_(v, defVal) {
  if (typeof v === 'number' && !isNaN(v)) return v;
  const s = String(v === null || v === undefined ? '' : v).replace(/[,\s]/g, '').trim();
  const n = parseFloat(s);
  return isNaN(n) ? (defVal || 0) : n;
}

const COAT_ABBREV_GAS_ = {
  '尾栗': '尾花栗毛', '尾花栗': '尾花栗毛', '尾栃': '尾花栃栗毛', '尾栃栗': '尾花栃栗毛', '尾花栃栗': '尾花栃栗毛',
  '黒鹿': '黒鹿毛', '青鹿': '青鹿毛', '栃栗': '栃栗毛', '白': '白毛', '芦': '芦毛', '青': '青毛', '鹿': '鹿毛', '栗': '栗毛'
};

function normalizeCoatName_(rawCoat, horseName) {
  const nk = normKey_(horseName || '');
  if (nk === 'サッカーボーイ' || nk === 'soccerboy') return '尾花栃栗毛';
  const raw = String(rawCoat || '').trim();
  if (!raw) return '';
  const toks = raw.split(/[｜|,，/\s]+/).map(function(x) { return x.trim(); }).filter(function(t) { return t && t.indexOf('派手') < 0; });
  const base = toks[0] || '';
  if (!base) return '';
  return COAT_ABBREV_GAS_[base] || base;
}

function ranchObjToRow_(h) {
  return [
    h.nameJp || '', parseCleanInt_(h.birthYear, 1972), h.sex || '牝', h.sireRaw || '', h.damRaw || '',
    parseCleanFloat_(h.subOutput, 0), parseCleanInt_(h.shun, 0), parseCleanInt_(h.ji, 0), parseCleanInt_(h.sho, 0),
    Array.isArray(h.factors) ? h.factors.join(' ') : (h.factorsRaw || ''),
    parseCleanInt_(h.valuationWan, 0), h.rivalBonus || '無', parseCleanInt_(h.g1Offspring, 0), h.trackedOffspringSummary || '',
    cleanMojibakeText_(h.note || ''), h.ranchStatus || '在籍中', h.editLocation || '',
    Boolean(h.hasTripleCrown), h.stallionFactorTier || '', h.femaleFamily || '', h.facilityTop10 || '',
    parseCleanInt_(h.vitality, 0), h.dramaFactor || '',
    h.spGrade || '', h.shunpatsu || '', h.konjo || '', h.junan || '', h.seishin || '', h.kashikosa || '', h.power || '', h.kenko || '',
    h.turf || '', h.dirt || '', parseCleanInt_(h.minDist, 0) || '', parseCleanInt_(h.maxDist, 0) || '',
    h.growth || '', h.temper || '', h.runningStyle || '', h.region || '', h.uniqueTrait || '', normalizeCoatName_(h.coat, h.nameJp)
  ];
}

function readRanchSheet_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_RANCH);
  if (!sh || sh.getLastRow() < 2) return [];
  const lastCol = Math.min(RANCH_HEADERS_V51.length, Math.max(23, sh.getLastColumn()));
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, lastCol).getValues();
  const list = [];
  for (let i = 0; i < vals.length; i++) {
    const r = vals[i];
    const name = String(r[0] || '').trim();
    if (!name) continue;
    const g = function(idx) { return (idx < r.length && r[idx] !== null && r[idx] !== undefined) ? String(r[idx]).trim() : ''; };
    const n = function(idx) { return (idx < r.length) ? parseCleanInt_(r[idx], 0) : 0; };
    list.push({
      nameJp: name, birthYear: n(1) || 1972, sex: g(2).indexOf('牡') >= 0 ? '牡' : '牝',
      sireRaw: g(3), damRaw: g(4), subOutput: parseCleanFloat_(r[5], 0),
      shun: n(6), ji: n(7), sho: n(8), factorsRaw: g(9), valuationWan: n(10),
      rivalBonus: g(11) || '無', g1Offspring: n(12), trackedOffspringSummary: g(13),
      note: cleanMojibakeText_(g(14)), ranchStatus: g(15) || '在籍中', editLocation: g(16),
      hasTripleCrown: (r[17] === true || g(17).toUpperCase() === 'TRUE' || g(17).indexOf('是') >= 0 || g(17).indexOf('冠') >= 0),
      stallionFactorTier: g(18), femaleFamily: g(19), facilityTop10: g(20), vitality: n(21), dramaFactor: g(22),
      spGrade: g(23), shunpatsu: g(24), konjo: g(25), junan: g(26), seishin: g(27), kashikosa: g(28), power: g(29), kenko: g(30),
      turf: g(31), dirt: g(32), minDist: n(33), maxDist: n(34), growth: g(35), temper: g(36), runningStyle: g(37),
      region: g(38) || 'JP', uniqueTrait: g(39), coat: normalizeCoatName_(g(40), name)
    });
  }
  return list;
}

function writeRanchSheetUnlocked_(ss, ranchList) {
  let sh = ss.getSheetByName(CONFIG.SHEET_RANCH);
  if (!sh) sh = ss.insertSheet(CONFIG.SHEET_RANCH);
  const colCnt = RANCH_HEADERS_V51.length;
  sh.getRange(1, 1, 1, colCnt).setValues([RANCH_HEADERS_V51]);
  const lastRow = sh.getLastRow();
  if (lastRow >= 2) sh.getRange(2, 1, lastRow - 1, colCnt).clearContent();
  if (Array.isArray(ranchList) && ranchList.length > 0) {
    sh.getRange(2, 1, ranchList.length, colCnt).setValues(ranchList.map(ranchObjToRow_));
  }
  sh.setFrozenRows(1);
  return (ranchList || []).length;
}

function activeObjToRow_(h) {
  const compactSched = Array.isArray(h.schedule) ? h.schedule.map(function(s) {
    if (typeof s === 'string') return { name: s, absWeek: 0, pinned: false };
    return { name: String(s.name || ''), absWeek: parseCleanInt_(s.absWeek, 0), pinned: Boolean(s.pinned) };
  }).filter(function(x) { return x.name !== ''; }) : [];
  return [
    h.nameJp || '', parseCleanInt_(h.birthYear, 1972), parseCleanInt_(h.age, 3), h.sex || '牡', h.sireRaw || '', h.origin || 'JP',
    h.speedGrade || 'A', h.shunpatsu || 'B', h.konjo || 'B', h.power || 'B', h.junan || 'B', h.seishin || 'B+', h.kashikosa || 'B', h.kenko || 'A',
    h.turf || '◎', h.dirt || '×', parseCleanInt_(h.shun, 0), parseCleanInt_(h.ji, 0), parseCleanInt_(h.sho, 0),
    parseCleanInt_(h.minDist, 1600), parseCleanInt_(h.maxDist, 2400), h.growth || '早め',
    h.role || '\uD83D\uDC51主力王牌', h.density || '一般', Boolean(h.debut2yoApproved), h.debut2yoWeek || '',
    Boolean(h.locked), h.templateId || '', h.uniqueTrait || '', parseCleanFloat_(h.g1Wins, 0),
    JSON.stringify(compactSched), cleanMojibakeText_(h.note || '')
  ];
}

function readActiveHorsesSheet_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
  if (!sh || sh.getLastRow() < 2) return [];
  const lastCol = Math.min(ACTIVE_HEADERS_V51.length, sh.getLastColumn());
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, lastCol).getValues();
  return vals.filter(function(r) { return String(r[0] || '').trim() !== ''; }).map(function(r) {
    let sched = [];
    try { const raw = String(r[30] || '').trim(); if (raw) sched = JSON.parse(raw); } catch (e) {}
    return {
      nameJp: String(r[0] || '').trim(), birthYear: parseCleanInt_(r[1], 1972), age: parseCleanInt_(r[2], 3),
      sex: String(r[3] || '牡').indexOf('牝') >= 0 ? '牝' : '牡', sireRaw: String(r[4] || '').trim(),
      origin: String(r[5] || 'JP').trim() || 'JP', speedGrade: String(r[6] || 'A').trim() || 'A',
      shunpatsu: String(r[7] || 'B').trim(), konjo: String(r[8] || 'B').trim(), power: String(r[9] || 'B').trim(),
      junan: String(r[10] || 'B').trim(), seishin: String(r[11] || 'B+').trim(), kashikosa: String(r[12] || 'B').trim(), kenko: String(r[13] || 'A').trim(),
      turf: String(r[14] || '◎').trim(), dirt: String(r[15] || '×').trim(),
      shun: parseCleanInt_(r[16], 5), ji: parseCleanInt_(r[17], 5), sho: parseCleanInt_(r[18], 4),
      minDist: parseCleanInt_(r[19], 1600), maxDist: parseCleanInt_(r[20], 2400), growth: String(r[21] || '早め').trim(),
      role: cleanMojibakeText_(r[22]) || '\uD83D\uDC51主力王牌', density: String(r[23] || '一般').trim(),
      debut2yoApproved: (r[24] === true || String(r[24] || '').toUpperCase() === 'TRUE'), debut2yoWeek: String(r[25] || '').trim(),
      locked: (r[26] === true || String(r[26] || '').toUpperCase() === 'TRUE'), templateId: String(r[27] || '').trim(),
      uniqueTrait: String(r[28] || '').trim(), g1Wins: parseCleanFloat_(r[29], 0),
      schedule: Array.isArray(sched) ? sched : [], note: cleanMojibakeText_(r[31])
    };
  });
}

function writeActiveHorsesUnlocked_(ss, list) {
  let sh = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
  if (!sh) sh = ss.insertSheet(CONFIG.SHEET_ACTIVE);
  const colCnt = ACTIVE_HEADERS_V51.length;
  sh.getRange(1, 1, 1, colCnt).setValues([ACTIVE_HEADERS_V51]);
  const lastRow = sh.getLastRow();
  if (lastRow >= 2) sh.getRange(2, 1, lastRow - 1, colCnt).clearContent();
  if (Array.isArray(list) && list.length > 0) sh.getRange(2, 1, list.length, colCnt).setValues(list.map(activeObjToRow_));
  return (list || []).length;
}

function readSystemsSheet_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_SYSTEMS);
  if (!sh || sh.getLastRow() < 2) return [];
  const lastCol = Math.min(12, sh.getLastColumn());
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, lastCol).getValues();
  return vals.filter(function(r) { return String(r[0] || r[1] || '').trim() !== ''; }).map(function(r) {
    const kind = String(r[2] || '子').trim();
    const rawType = String(r[4] || '無').replace(/系$/, '').trim();
    return {
      jp: String(r[0] || '').trim(), key: String(r[1] || r[0] || '').trim(),
      kind: kind, isParent: (kind === '世' || kind === '親'),
      parentJp: String(r[3] || '').replace(/^-+$/, '').trim(),
      sysType: (rawType === 'SP' || rawType === 'ST') ? rawType : '無',
      status: String(r[5] || '').trim(),
      worldPct: parseCleanFloat_(r[6], 0), jpPct: parseCleanFloat_(r[7], 0), euPct: parseCleanFloat_(r[8], 0), usPct: parseCleanFloat_(r[9], 0),
      nicksTargets: lastCol >= 11 ? String(r[10] || '').trim() : '',
      blocked: lastCol >= 12 ? (r[11] === true || String(r[11] || '').toUpperCase() === 'TRUE' || String(r[11] || '').indexOf('封') >= 0) : false
    };
  });
}

function writeSystemsSheetUnlocked_(ss, list) {
  let sh = ss.getSheetByName(CONFIG.SHEET_SYSTEMS);
  if (!sh) sh = ss.insertSheet(CONFIG.SHEET_SYSTEMS);
  const colCnt = SYSTEMS_HEADERS_V51.length;
  sh.getRange(1, 1, 1, colCnt).setValues([SYSTEMS_HEADERS_V51]);
  const lastRow = sh.getLastRow();
  if (lastRow >= 2) sh.getRange(2, 1, lastRow - 1, colCnt).clearContent();
  if (Array.isArray(list) && list.length > 0) {
    const rows = list.map(function(s) {
      return [
        s.jp || s.key || '', s.key || s.jp || '', s.kind || (s.isParent ? '親' : '子'),
        (s.kind === '世' || s.kind === '親' || s.isParent) ? '-----' : (s.parentJp || ''),
        (s.sysType === 'SP' || s.sysType === 'ST') ? s.sysType : '無', s.status || '',
        parseCleanFloat_(s.worldPct, 0), parseCleanFloat_(s.jpPct, 0), parseCleanFloat_(s.euPct, 0), parseCleanFloat_(s.usPct, 0),
        s.nicksTargets || '', Boolean(s.blocked)
      ];
    });
    sh.getRange(2, 1, rows.length, colCnt).setValues(rows);
  }
  return (list || []).length;
}

function apiAddSystem_(sys) {
  if (!sys || (!sys.jp && !sys.key)) return { ok: false, error: '請至少填寫系統日文名或英文鍵' };
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const list = readSystemsSheet_(ss);
    const kind = String(sys.kind || '子').trim();
    const jp = String(sys.jp || sys.key).trim();
    const key = String(sys.key || sys.jp).trim();
    const sysType = (sys.sysType === 'SP' || sys.sysType === 'ST') ? sys.sysType : '無';
    const rec = {
      jp: jp, key: key, kind: kind, isParent: (kind === '世' || kind === '親'),
      parentJp: (kind === '世' || kind === '親') ? '' : String(sys.parentJp || '').trim(),
      sysType: sysType, status: String(sys.status || '確立').trim(),
      worldPct: parseCleanFloat_(sys.worldPct, 0), jpPct: parseCleanFloat_(sys.jpPct, 0),
      euPct: parseCleanFloat_(sys.euPct, 0), usPct: parseCleanFloat_(sys.usPct, 0),
      nicksTargets: String(sys.nicksTargets || '').trim(),
      blocked: Boolean(sys.blocked || sysType === 'ST')
    };
    const idx = list.findIndex(function(x) { return normKey_(x.jp) === normKey_(jp) && x.kind === kind; });
    if (idx >= 0) list[idx] = rec;
    else list.push(rec);
    writeSystemsSheetUnlocked_(ss, list);
    return { ok: true, mode: idx >= 0 ? 'update' : 'insert', systems: readSystemsSheet_(ss), digests: getHotDigests_(ss) };
  });
}

function readAncestorsSheet_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_ANCESTORS);
  if (!sh || sh.getLastRow() < 2) return [];
  const lastCol = Math.min(9, sh.getLastColumn());
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, lastCol).getValues();
  return vals.filter(function(r) { return String(r[0] || r[1] || '').trim() !== ''; }).map(function(r) {
    return {
      en: String(r[0] || '').trim(), jp: String(r[1] || '').trim(),
      birthYear: parseCleanInt_(r[2], 0), sex: String(r[3] || '牡').indexOf('牝') >= 0 ? '牝' : '牡',
      sireRaw: String(r[4] || '').trim(), damRaw: String(r[5] || '').trim(),
      root: String(r[6] || '').trim(), note: cleanMojibakeText_(r[7]),
      shiftWarn: lastCol >= 9 ? cleanMojibakeText_(r[8]) : ''
    };
  });
}

function readBreedingParamsSheet_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_BREED_PARAMS);
  if (!sh || sh.getLastRow() < 2) return [];
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, Math.min(7, sh.getLastColumn())).getValues();
  return vals.filter(function(r) { return String(r[1] || '').trim() !== ''; }).map(function(r) {
    return {
      category: String(r[0] || '').trim(), key: String(r[1] || '').trim(), label: String(r[2] || '').trim(),
      presetA: parseParamVal_(r[3]), presetB: parseParamVal_(r[4]), presetC: parseParamVal_(r[5]), desc: String(r[6] || '').trim()
    };
  });
}

function readScheduleParamsSheet_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_SCHED_PARAMS);
  if (!sh || sh.getLastRow() < 2) return [];
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, Math.min(4, sh.getLastColumn())).getValues();
  return vals.filter(function(r) { return String(r[1] || '').trim() !== ''; }).map(function(r) {
    return { category: String(r[0] || '').trim(), key: String(r[1] || '').trim(), value: parseParamVal_(r[2]), desc: String(r[3] || '').trim() };
  });
}

function readRacesSheet_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_RACES);
  if (!sh || sh.getLastRow() < 2) return [];
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, Math.min(17, sh.getLastColumn())).getValues();
  return vals.filter(function(r) { return String(r[3] || '').trim() !== ''; }).map(function(r, idx) {
    return {
      id: 1000 + idx, month: parseCleanInt_(r[0], 1), week: parseCleanInt_(r[1], 1), absWeek: parseCleanInt_(r[2], 1),
      name: String(r[3] || '').trim(), grade: String(r[4] || 'G1').trim(), track: String(r[5] || '芝').trim(),
      distance: parseCleanInt_(r[6], 1600), ageStr: String(r[7] || '3上').trim(), countryName: String(r[8] || '日本').trim(),
      region: String(r[9] || 'JP').trim(), series: String(r[10] || '').trim(), eligible3C: String(r[11] || '無').trim() === '是(+4)',
      virtualSeries: String(r[12] || '').trim(), tendency: String(r[13] || '').trim(),
      prize: parseCleanInt_(r[14], 0), hasTrait: (r[15] === true || String(r[15] || '').toUpperCase() === 'TRUE'), difficulty: parseCleanInt_(r[16], 3)
    };
  });
}

function readPs5TemplatesSheet_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_PS5_TPL);
  if (!sh || sh.getLastRow() < 2) return [];
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, Math.min(10, sh.getLastColumn())).getValues();
  return vals.filter(function(r) { return String(r[0] || '').trim() !== ''; }).map(function(r) {
    return {
      id: String(r[0] || '').trim(), name: cleanMojibakeText_(r[1]), age: String(r[2] || '').trim(),
      sex: String(r[3] || '不限').trim(), track: String(r[4] || '芝').trim(), distRange: String(r[5] || '').trim(),
      region: String(r[6] || 'JP').trim(), role: cleanMojibakeText_(r[7]),
      races: String(r[8] || '').split('|').map(function(x) { return x.trim(); }).filter(Boolean), note: cleanMojibakeText_(r[9])
    };
  });
}

function getFoalsColMap_(sh) {
  const hdrs = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(function(h) { return String(h || '').trim(); });
  const fc = function(keys) {
    for (let i = 0; i < hdrs.length; i++) for (let k = 0; k < keys.length; k++) if (hdrs[i].indexOf(keys[k]) >= 0) return i;
    return -1;
  };
  return {
    hdrs: hdrs,
    cYear: fc(['產年', '生年']), cDam: fc(['母馬', '繁殖']), cSire: fc(['種牡馬', '父馬']), cName: fc(['幼駒名', '馬名']),
    cSex: fc(['性別']), cCoat: fc(['毛色']), cVal: fc(['評價額', '金額']), cMarks: fc(['◎數', '印數', '河童', '印']),
    cNote: fc(['牧場長', '評語', '註解', '備註']), cStatus: fc(['狀態', '定案', '判定'])
  };
}

function readFoalsSheet_(ss) {
  const sh = ss.getSheetByName(CONFIG.SHEET_FOALS);
  if (!sh || sh.getLastRow() < 2) return [];
  const all = sh.getRange(1, 1, sh.getLastRow(), Math.max(1, sh.getLastColumn())).getValues();
  const m = getFoalsColMap_(sh);
  const out = [];
  for (let r = 1; r < all.length; r++) {
    const row = all[r];
    const g = function(ci) { return (ci >= 0 && ci < row.length && row[ci] !== null && row[ci] !== undefined) ? String(row[ci]).trim() : ''; };
    const dam = g(m.cDam), sire = g(m.cSire);
    if (!dam && !sire) continue;
    const yr = parseCleanInt_(g(m.cYear), 1972);
    out.push({
      rowIndex: r + 1, birthYear: yr, damRaw: dam, sireRaw: sire,
      foalName: g(m.cName) || (dam + String(yr).slice(-2)),
      sex: g(m.cSex).indexOf('牝') >= 0 ? '牝' : '牡', coat: g(m.cCoat),
      valuationText: g(m.cVal), marksText: g(m.cMarks), status: cleanMojibakeText_(g(m.cStatus)), note: cleanMojibakeText_(g(m.cNote))
    });
  }
  return out;
}

function findRowByNameYear_(sh, nameJp, birthYear) {
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return -1;
  const vals = sh.getRange(2, 1, lastRow - 1, 2).getValues();
  const targetK = normKey_(nameJp);
  const targetY = Number(birthYear) || 0;
  for (let i = 0; i < vals.length; i++) {
    if (normKey_(vals[i][0]) === targetK && (!targetY || Number(vals[i][1]) === targetY)) return i + 2;
  }
  return -1;
}

function apiUpsertRanchHorse_(horse, originalKey) {
  if (!horse || !horse.nameJp) return { ok: false, error: '缺少馬名' };
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(CONFIG.SHEET_RANCH) || ss.insertSheet(CONFIG.SHEET_RANCH);
    const searchName = (originalKey && originalKey.nameJp) ? originalKey.nameJp : horse.nameJp;
    const searchYear = (originalKey && originalKey.birthYear) ? originalKey.birthYear : horse.birthYear;
    const rowIdx = findRowByNameYear_(sh, searchName, searchYear);
    const rowData = ranchObjToRow_(horse);
    if (rowIdx >= 2) sh.getRange(rowIdx, 1, 1, RANCH_HEADERS_V51.length).setValues([rowData]);
    else sh.getRange(sh.getLastRow() + 1, 1, 1, RANCH_HEADERS_V51.length).setValues([rowData]);
    const rev = bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH);
    return { ok: true, mode: rowIdx >= 2 ? 'update' : 'insert', rev: rev, digests: getHotDigests_(ss), ranch: readRanchSheet_(ss) };
  });
}

function apiDeleteRanchHorse_(nameJp, birthYear, alsoDeleteActive) {
  if (!nameJp) return { ok: false, error: '缺少刪除目標馬名' };
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(CONFIG.SHEET_RANCH);
    if (!sh) return { ok: false, error: '找不到 01 表' };
    const rowIdx = findRowByNameYear_(sh, nameJp, birthYear);
    if (rowIdx < 2) return { ok: false, error: '找不到該馬匹列：' + nameJp };
    sh.deleteRow(rowIdx);
    const revR = bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH);
    let actOut = null, revA = null;
    if (alsoDeleteActive) {
      const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
      const aIdx = sh05 ? findRowByNameYear_(sh05, nameJp, birthYear) : -1;
      if (aIdx >= 2) {
        sh05.deleteRow(aIdx);
        revA = bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE);
        actOut = readActiveHorsesSheet_(ss);
      }
    }
    return { ok: true, rev: revR, revActive: revA, digests: getHotDigests_(ss), ranch: readRanchSheet_(ss), activeHorses: actOut };
  });
}

function apiSaveRanch_(list, expectedRev, force) {
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    checkOptimisticRevision_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH, expectedRev, force);
    const count = writeRanchSheetUnlocked_(ss, list);
    const rev = bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH);
    return { ok: true, count: count, rev: rev, digests: getHotDigests_(ss) };
  });
}

function toggleAceTagInNoteGas_(noteStr, enable) {
  const tag = '[\uD83D\uDC51主力]';
  const cleaned = String(noteStr || '')
    .replace(/\[\uD83D\uDC51主力\]\s*/g, '')
    .replace(/｜\s*｜+/g, '｜')
    .replace(/^｜+|｜+$/g, '')
    .trim();
  return enable ? (tag + (cleaned ? ' ' + cleaned : '')) : cleaned;
}

function apiUpsertActiveHorse_(horse, originalKey, syncToRanch) {
  if (!horse || !horse.nameJp) return { ok: false, error: '缺少現役馬名' };
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(CONFIG.SHEET_ACTIVE) || ss.insertSheet(CONFIG.SHEET_ACTIVE);
    const sName = (originalKey && originalKey.nameJp) ? originalKey.nameJp : horse.nameJp;
    const sYear = (originalKey && originalKey.birthYear) ? originalKey.birthYear : horse.birthYear;
    const rowIdx = findRowByNameYear_(sh, sName, sYear);
    if (horse._noteOnly === true) {
      if (rowIdx < 2) return { ok: false, error: '05 表找不到現役馬：' + horse.nameJp };
      sh.getRange(rowIdx, 32).setValue(cleanMojibakeText_(horse.note || ''));
      const revA = bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE);
      let ranchOut = null, revR = null;
      if (syncToRanch) {
        const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
        const rIdx = sh01 ? findRowByNameYear_(sh01, horse.nameJp, horse.birthYear) : -1;
        if (rIdx >= 2) {
          const prev01Note = cleanMojibakeText_(sh01.getRange(rIdx, 15).getValue());
          const next01Note = toggleAceTagInNoteGas_(prev01Note, Boolean(horse._aceEnable));
          sh01.getRange(rIdx, 15).setValue(next01Note);
          revR = bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH);
          ranchOut = readRanchSheet_(ss);
        }
      }
      return { ok: true, mode: 'noteOnly', revActive: revA, revRanch: revR, digests: getHotDigests_(ss), activeHorses: readActiveHorsesSheet_(ss), ranch: ranchOut };
    }
    const rowData = activeObjToRow_(horse);
    if (rowIdx >= 2) sh.getRange(rowIdx, 1, 1, ACTIVE_HEADERS_V51.length).setValues([rowData]);
    else sh.getRange(sh.getLastRow() + 1, 1, 1, ACTIVE_HEADERS_V51.length).setValues([rowData]);
    const revA = bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE);

    let ranchOut = null, revR = null;
    if (syncToRanch) {
      const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
      const rIdx = sh01 ? findRowByNameYear_(sh01, horse.nameJp, horse.birthYear) : -1;
      if (rIdx >= 2) {
        const target = readRanchSheet_(ss).find(function(r) { return normKey_(r.nameJp) === normKey_(horse.nameJp) && Number(r.birthYear) === Number(horse.birthYear); });
        if (target) {
          ['speedGrade', 'shunpatsu', 'konjo', 'power', 'junan', 'seishin', 'kashikosa', 'kenko', 'turf', 'dirt', 'growth', 'uniqueTrait'].forEach(function(k) {
            const rk = k === 'speedGrade' ? 'spGrade' : k;
            if (horse[k]) target[rk] = horse[k];
          });
          if (Number(horse.shun) > 0) target.shun = Number(horse.shun);
          if (Number(horse.ji) > 0) target.ji = Number(horse.ji);
          if (Number(horse.sho) > 0) target.sho = Number(horse.sho);
          if (Number(horse.minDist) > 0) target.minDist = Number(horse.minDist);
          if (Number(horse.maxDist) > 0) target.maxDist = Number(horse.maxDist);
          if (horse.origin) target.region = horse.origin;
          sh01.getRange(rIdx, 1, 1, RANCH_HEADERS_V51.length).setValues([ranchObjToRow_(target)]);
          revR = bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH);
          ranchOut = readRanchSheet_(ss);
        }
      }
    }
    return { ok: true, revActive: revA, revRanch: revR, digests: getHotDigests_(ss), activeHorses: readActiveHorsesSheet_(ss), ranch: ranchOut };
  });
}

function apiDeleteActiveHorse_(nameJp, birthYear, alsoDeleteRanch) {
  if (!nameJp) return { ok: false, error: '缺少現役馬名' };
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
    if (!sh05) return { ok: false, error: '找不到 05 現役表' };
    const aIdx = findRowByNameYear_(sh05, nameJp, birthYear);
    if (aIdx < 2) return { ok: false, error: '05 表找不到：' + nameJp };
    sh05.deleteRow(aIdx);
    const revA = bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE);
    let ranchOut = null, revR = null;
    if (alsoDeleteRanch) {
      const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
      const rIdx = sh01 ? findRowByNameYear_(sh01, nameJp, birthYear) : -1;
      if (rIdx >= 2) { sh01.deleteRow(rIdx); revR = bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH); ranchOut = readRanchSheet_(ss); }
    }
    return { ok: true, revActive: revA, revRanch: revR, digests: getHotDigests_(ss), activeHorses: readActiveHorsesSheet_(ss), ranch: ranchOut };
  });
}

function apiSaveActive_(activeList, syncHorse, expectedRev, force) {
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    checkOptimisticRevision_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE, expectedRev, force);
    const count = writeActiveHorsesUnlocked_(ss, activeList);
    const revA = bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE);
    return { ok: true, count: count, revActive: revA, digests: getHotDigests_(ss) };
  });
}

function apiSaveSystems_(list) {
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    return { ok: true, count: writeSystemsSheetUnlocked_(ss, list), digests: getHotDigests_(ss) };
  });
}

function apiAddAncestor_(anc) {
  if (!anc || (!anc.en && !anc.jp)) return { ok: false, error: '至少須填寫英文名或日文名' };
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(CONFIG.SHEET_ANCESTORS);
    if (!sh) return { ok: false, error: '找不到 03_古典始祖修正字典' };
    sh.appendRow([anc.en || '', anc.jp || '', parseCleanInt_(anc.birthYear, 0) || '', anc.sex || '牡', anc.sireRaw || '', anc.damRaw || '', anc.root || '', anc.note || '', anc.shiftWarn || '']);
    return { ok: true, ancestors: readAncestorsSheet_(ss) };
  });
}

function apiSaveParams_(breedingParams, scheduleParams) {
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (Array.isArray(breedingParams) && breedingParams.length > 0) {
      const sh04 = ss.getSheetByName(CONFIG.SHEET_BREED_PARAMS) || ss.insertSheet(CONFIG.SHEET_BREED_PARAMS);
      const rows04 = [['分類', '參數鍵', '參數名稱', '劇本A_建系衝刺(預設)', '劇本B_造神爆發', '劇本C_泥地特化', '說明']].concat(
        breedingParams.map(function(p) { return [p.category || '', p.key || '', p.label || '', p.presetA, p.presetB, p.presetC, p.desc || '']; })
      );
      sh04.getRange(1, 1, Math.max(sh04.getLastRow(), rows04.length), 7).clearContent();
      sh04.getRange(1, 1, rows04.length, 7).setValues(rows04);
      sh04.setFrozenRows(1);
    }
    if (Array.isArray(scheduleParams) && scheduleParams.length > 0) {
      const sh08 = ss.getSheetByName(CONFIG.SHEET_SCHED_PARAMS) || ss.insertSheet(CONFIG.SHEET_SCHED_PARAMS);
      const rows08 = [['分類', '參數鍵', '設定值', '說明與實戰影響']].concat(
        scheduleParams.map(function(p) { return [p.category || '', p.key || '', p.value, p.desc || '']; })
      );
      sh08.getRange(1, 1, Math.max(sh08.getLastRow(), rows08.length), 4).clearContent();
      sh08.getRange(1, 1, rows08.length, 4).setValues(rows08);
      sh08.setFrozenRows(1);
    }
    return { ok: true, scheduleParams: readScheduleParamsSheet_(ss) };
  });
}

function apiSavePs5Templates_(list) {
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(CONFIG.SHEET_PS5_TPL) || ss.insertSheet(CONFIG.SHEET_PS5_TPL);
    const headers = ['範本編號', '範本名稱', '適用年齡', '性別', '場地', '距離帶', '主區域', '適用定位', '賽事清單(直線分隔)', '說明', '場數(公式)', '總賞金萬(公式)', '賽名防呆檢核(公式)'];
    sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), headers.length).clearContent();
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    if (Array.isArray(list) && list.length > 0) {
      const out = list.map(function(t, idx) {
        const r = idx + 2;
        return [
          t.id || '', t.name || '', t.age || '', t.sex || '不限', t.track || '芝', t.distRange || '', t.region || 'JP', t.role || '',
          Array.isArray(t.races) ? t.races.join('|') : (t.races || ''), t.note || '',
          '=IF(I' + r + '="",0,COUNTA(SPLIT(I' + r + ',"|")))',
          '=IF(I' + r + '="",0,SUM(ARRAYFORMULA(IFERROR(VLOOKUP(TRIM(SPLIT(I' + r + ',"|")),\'06_賽事總庫_G1G2G3\'!$D$2:$O$500,12,FALSE),0))))',
          '=IF(I' + r + '="","-",IF(SUM(ARRAYFORMULA(IF(ISNA(MATCH(TRIM(SPLIT(I' + r + ',"|")),\'06_賽事總庫_G1G2G3\'!$D$2:$D$500,0)),1,0)))=0,"\u2705 全數命中","\u26A0\uFE0F 有賽名打錯"))'
        ];
      });
      sh.getRange(2, 1, out.length, headers.length).setValues(out);
    }
    sh.setFrozenRows(1);
    return { ok: true, count: (list || []).length };
  });
}

function apiPromoteFoalToRanch_(foal) {
  if (!foal || (!foal.damRaw && !foal.foalName)) return { ok: false, error: '缺少幼駒資料' };
  const yr = parseCleanInt_(foal.birthYear, 1972);
  const name = String(foal.foalName || (foal.damRaw + String(yr).slice(-2))).trim();
  return apiUpsertRanchHorse_({
    nameJp: name, birthYear: yr, sex: foal.sex === '牝' ? '牝' : '牡', sireRaw: foal.sireRaw || '', damRaw: foal.damRaw || '',
    subOutput: 0, shun: 0, ji: 0, sho: 0, factorsRaw: '',
    valuationWan: parseCleanInt_(String(foal.valuationText || '').replace(/[^\d]/g, ''), 0),
    rivalBonus: '無', g1Offspring: 0, trackedOffspringSummary: '',
    note: '09幼駒庫轉入' + (foal.marksText ? ('｜印:' + foal.marksText) : '') + (foal.note ? ('｜' + foal.note) : ''),
    ranchStatus: '幼駒', editLocation: '自家架空', hasTripleCrown: false, region: foal.region || 'JP', coat: foal.coat || ''
  }, null);
}

function apiRetireActiveHorse_(h) {
  if (!h || !h.nameJp) return { ok: false, error: '缺少現役馬資料' };
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
    const rIdx = findRowByNameYear_(sh01, h.nameJp, h.birthYear);
    const base = readRanchSheet_(ss).find(function(r) { return normKey_(r.nameJp) === normKey_(h.nameJp) && Number(r.birthYear) === Number(h.birthYear); }) || {};
    // P0-4 修正：保留原 01 表備註（含 [主力] 標籤與 [幼名:...]），追加退役紀錄絕不覆蓋清空！
    const retireTag = '\uD83C\uDF93現役轉入・G1:' + (h.g1Wins || 0) + '勝';
    const prevNote = String(base.note || '').trim();
    const actNote = String(h.note || '').trim();
    const noteParts = [];
    if (prevNote) noteParts.push(prevNote);
    if (prevNote.indexOf('現役轉入') < 0) noteParts.push(retireTag);
    if (actNote && prevNote.indexOf(actNote) < 0 && actNote.indexOf('由01表') < 0) noteParts.push(actNote);
    const mergedNote = noteParts.join('｜');

    const merged = Object.assign({}, base, {
      nameJp: h.nameJp, birthYear: parseCleanInt_(h.birthYear, 1972), sex: h.sex || base.sex || '牡',
      sireRaw: h.sireRaw || base.sireRaw || '', damRaw: base.damRaw || '', ranchStatus: '在籍中',
      spGrade: h.speedGrade || base.spGrade || '', shunpatsu: h.shunpatsu || base.shunpatsu || '',
      konjo: h.konjo || base.konjo || '', power: h.power || base.power || '',
      junan: h.junan || base.junan || '', seishin: h.seishin || base.seishin || '',
      kashikosa: h.kashikosa || base.kashikosa || '', kenko: h.kenko || base.kenko || '',
      turf: h.turf || base.turf || '', dirt: h.dirt || base.dirt || '',
      shun: parseCleanInt_(h.shun, 0) || base.shun || 0, ji: parseCleanInt_(h.ji, 0) || base.ji || 0, sho: parseCleanInt_(h.sho, 0) || base.sho || 0,
      minDist: parseCleanInt_(h.minDist, 0) || base.minDist || 0, maxDist: parseCleanInt_(h.maxDist, 0) || base.maxDist || 0,
      growth: h.growth || base.growth || '', region: h.origin || base.region || 'JP',
      uniqueTrait: h.uniqueTrait || base.uniqueTrait || '', coat: h.coat || base.coat || '',
      note: mergedNote
    });
    if (rIdx >= 2) sh01.getRange(rIdx, 1, 1, RANCH_HEADERS_V51.length).setValues([ranchObjToRow_(merged)]);
    else sh01.getRange(sh01.getLastRow() + 1, 1, 1, RANCH_HEADERS_V51.length).setValues([ranchObjToRow_(merged)]);
    const revR = bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH);
    const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
    const aIdx = findRowByNameYear_(sh05, h.nameJp, h.birthYear);
    if (aIdx >= 2) { sh05.getRange(aIdx, 23).setValue('\uD83C\uDF93已退役'); sh05.getRange(aIdx, 27).setValue(true); }
    const revA = bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE);
    return { ok: true, revRanch: revR, revActive: revA, digests: getHotDigests_(ss), ranch: readRanchSheet_(ss), activeHorses: readActiveHorsesSheet_(ss) };
  });
}
