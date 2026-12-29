/**
 * ============================================================================
 * WP10 2026 V5.4.3 滿血永續版微後端 — 檔案 1/3：01_API_Auth_Lock.js
 * 職責：
 * 1. doGet 僅保留無敏 health 存活檢測；所有資料讀寫嚴格走 doPost + Token
 * 2. ScriptProperties API 金鑰常數時間比對（程式碼零硬編碼個資）
 * 3. LockService 併發原子鎖（DocumentLock 寫表 / ScriptLock 隔離鏡像）＋ Revision 樂觀鎖 ＋ MD5 雜湊
 * 4. syncMirror、單馬與批次區域雙向同步 (batchUpdateRegion)、新增系統 (addSystem)、封殺名單、09 幼駒 CRUD
 * 5. loadMasterArrayServer_ 過濾外部祖先 X{n}、雙輪亂碼根治器、34 國後綴 normKey_
 * 6. V5.4.3 平搬承接 01/05 表 19+11 組純字串下拉驗證 (VAL_GRADES_、mkStrRange_、applyRanchValidations_)
 * ============================================================================
 */

const CONFIG = {
  VERSION: 'V5.4.3 PWA-Clasp',
  SCHEMA_VERSION: 54,
  SHEET_RANCH: '01_我的牧場_繁殖母馬',
  SHEET_SYSTEMS: '02_動態系統確立控制表',
  SHEET_ANCESTORS: '03_古典始祖修正字典',
  SHEET_BREED_PARAMS: '04_配合理論與選妃權重表',
  SHEET_ACTIVE: '05_現役賽馬檔案庫',
  SHEET_RACES: '06_賽事總庫_G1G2G3',
  SHEET_PS5_TPL: '07_PS5套裝範本庫',
  SHEET_SCHED_PARAMS: '08_排程與經營總控參數',
  SHEET_FOALS: '09_幼駒觀察庫',
  MIRROR_FOLDER_NAME: 'WP10_LIVE_CURRENT',
  MASTER_GZ_B64_NAME: 'WP10_Master_Clean.json.gz.b64',
  MASTER_JSON_NAME: 'WP10_Master_Clean.json',
  META_JSON_NAME: 'WP10_2026_Meta_V44.json',
  SA_CSV_NAME: 'WP10_實戰精選池_SA.csv',
  CHUNK_SIZE_CHARS: 1800000,
  PROP_API_TOKEN: 'WP10_V5_API_TOKEN',
  PROP_REV_RANCH: 'WP10_REV_RANCH',
  PROP_REV_ACTIVE: 'WP10_REV_ACTIVE',
  PROP_MASTER_GZ_ID: 'WP10_MASTER_GZ_FILE_ID',
  PROP_MASTER_ID: 'WP10_MASTER_JSON_FILE_ID',
  PROP_META_ID: 'WP10_META_JSON_FILE_ID'
};

// 41 欄嚴格契約 (A:AO，前 40 欄不動相容速錄；寫入絕不覆蓋第 42 欄之後的自訂欄)
const RANCH_HEADERS_V51 = [
  '馬名', '生年', '性別', '父馬名', '母馬名',
  '動態推估仔出', '瞬適', '持適', '消適', '因子',
  '評價額_種付料萬', '宿敵繁殖獎勵', 'G1產駒數', '追蹤後代種繁', '備註',
  '狀態標籤', 'Edit位置',
  '三冠資格', '種牡馬因子', '所屬牝系', '10傑_施設Lv', '母馬活力', 'ドラマ因子',
  'SP', '瞬発力', '勝負根性', '柔軟性', '精神力', '賢さ', 'パワー', '健康',
  '芝', 'ダート', '距離下限', '距離上限', '成長型', '気性', '脚質', '繫養地', '固有特性',
  '毛色'
];

const SYSTEMS_HEADERS_V51 = [
  '系統名', '英文鍵', '種類', '所屬親系統', '特性', '状況',
  '世界%', '日本%', '欧州%', '米国%', 'ニックス對象系統', '封殺黑名單'
];

const ACTIVE_HEADERS_V51 = [
  '馬名', '生年', '年齡', '性別', '父馬名', '廄舍國別',
  '速度', '瞬発', '根性', 'パワー', '柔軟', '精神', '賢さ', '健康',
  '芝', 'ダ', '瞬適', '持適', '消適', '最短距離', '最長距離', '成長型',
  '定位', '出賽密度', '2歲新馬核准', '2歲出道週', '鎖定狀態', '套用PS5範本',
  '固有特性', '已贏G1數', '排定賽程JSON', '備註'
];

const VAL_GRADES_ = ['S+', 'S', 'A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'E+', 'E', 'F+', 'F', 'G+', 'G'];
const VAL_SP_ = ['79', '78', '77', '76', '75', '74', '73', '72', '71', '70', '68', '66', '65', '62', '60', '58', '55', '50'].concat(VAL_GRADES_);
const VAL_GROWTHS_ = ['早熟', '早め', '普通', '遅め', '晩成', '覚醒', '早熟鍋底', '早め鍋底', '普通鍋底', '遅め鍋底', '晩成鍋底', '覚醒鍋底'];

function mkStrRange_(from, to, step) {
  const out = [];
  for (let v = from; v <= to; v += step) out.push(String(v));
  return out;
}

function applyRanchValidations_(sh) {
  const maxRows = Math.max(180, sh.getLastRow() + 40);
  const mk = function(list) { return SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(true).build(); };
  const ruleBool = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  const zeroToTen = mkStrRange_(0, 10, 1), distList = mkStrRange_(1000, 3600, 100);
  const famSet = new Set();
  if (sh.getLastRow() >= 2) {
    sh.getRange(2, 20, sh.getLastRow() - 1, 1).getValues().forEach(function(r) { const f = String(r[0] || '').trim(); if (f) famSet.add(f); });
  }
  const famList = Array.from(famSet).slice(0, 200);
  sh.getRange(2, 3, maxRows, 1).setDataValidation(mk(['牡', '牝']));
  sh.getRange(2, 7, maxRows, 3).setDataValidation(mk(zeroToTen));
  sh.getRange(2, 12, maxRows, 1).setDataValidation(mk(['無', 'S+', 'S', 'A+', 'A', 'B']));
  sh.getRange(2, 16, maxRows, 1).setDataValidation(mk(['幼駒', '現役中', '在籍中', '待買清單', '\uD83C\uDF1F未來副系種馬', '舊檔封存', '已退役售出']));
  sh.getRange(2, 17, maxRows, 1).setDataValidation(mk(['自家架空', '競走馬Edit', '繁殖牝馬Edit', '史實無改']));
  sh.getRange(2, 18, maxRows, 1).setDataValidation(ruleBool);
  sh.getRange(2, 19, maxRows, 1).setDataValidation(mk(['無', '名種牡馬', '大種牡馬', '世界種牡馬']));
  if (famList.length > 0) sh.getRange(2, 20, maxRows, 1).setDataValidation(mk(famList));
  sh.getRange(2, 21, maxRows, 1).setDataValidation(mk(['Lv0', 'Lv1', 'Lv2', 'Lv3', '10傑Lv3(+6)']));
  sh.getRange(2, 22, maxRows, 1).setDataValidation(mk(zeroToTen));
  sh.getRange(2, 24, maxRows, 1).setDataValidation(mk(VAL_SP_));
  sh.getRange(2, 25, maxRows, 7).setDataValidation(mk(VAL_GRADES_));
  sh.getRange(2, 32, maxRows, 2).setDataValidation(mk(['◎', '○', '▲', '△', '×']));
  sh.getRange(2, 34, maxRows, 2).setDataValidation(mk(distList));
  sh.getRange(2, 36, maxRows, 1).setDataValidation(mk(VAL_GROWTHS_));
  sh.getRange(2, 37, maxRows, 1).setDataValidation(mk(['大人', '普通', '荒い', '激']));
  sh.getRange(2, 38, maxRows, 1).setDataValidation(mk(['大逃', '逃げ', '先行', '差し', '追込', '自在', '自先', '自差']));
  sh.getRange(2, 39, maxRows, 1).setDataValidation(mk(['JP', 'EU', 'US']));
  sh.getRange(2, 41, maxRows, 1).setDataValidation(mk(['白毛', '尾花栗毛', '尾花栃栗毛', '芦毛', '青毛', '青鹿毛', '黒鹿毛', '鹿毛', '栗毛', '栃栗毛']));
}

function applyActiveHorseValidations_(sh) {
  const maxRows = Math.max(100, sh.getLastRow() + 40);
  const zeroToTen = mkStrRange_(0, 10, 1), distList = mkStrRange_(1000, 3600, 100);
  const mk = function(list) { return SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(true).build(); };
  const ruleBool = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  sh.getRange(2, 6, maxRows, 1).setDataValidation(mk(['JP', 'US', 'EU']));
  sh.getRange(2, 7, maxRows, 1).setDataValidation(mk(VAL_SP_));
  sh.getRange(2, 8, maxRows, 7).setDataValidation(mk(VAL_GRADES_));
  sh.getRange(2, 15, maxRows, 2).setDataValidation(mk(['◎', '○', '▲', '△', '×']));
  sh.getRange(2, 17, maxRows, 3).setDataValidation(mk(zeroToTen));
  sh.getRange(2, 20, maxRows, 2).setDataValidation(mk(distList));
  sh.getRange(2, 22, maxRows, 1).setDataValidation(mk(VAL_GROWTHS_));
  sh.getRange(2, 23, maxRows, 1).setDataValidation(mk(['\uD83D\uDC51主力王牌', '\uD83D\uDD25魔改異質種馬', '\uD83D\uDC8E魔改史實母馬', '\uD83D\uDEE1\uFE0F次等支線', '\uD83D\uDCB0賺錢提款', '\uD83C\uDF31育成養生', '\uD83C\uDF93已退役']));
  sh.getRange(2, 24, maxRows, 1).setDataValidation(mk(['最密集', '一般', '寬鬆']));
  sh.getRange(2, 25, maxRows, 1).setDataValidation(ruleBool);
  sh.getRange(2, 27, maxRows, 1).setDataValidation(ruleBool);
}

function getStoredApiToken_() {
  return String(PropertiesService.getScriptProperties().getProperty(CONFIG.PROP_API_TOKEN) || '').trim();
}

function generateSecureToken_() {
  const raw = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  return 'wp10_' + raw;
}

function verifyApiToken_(incomingToken) {
  const expected = getStoredApiToken_();
  if (!expected) throw new Error('尚未初始化 API 存取金鑰，請先於試算表選單點「產生／檢視 API 存取金鑰」。');
  const actual = String(incomingToken || '').trim();
  if (!actual || actual.length !== expected.length) throw new Error('API 存取金鑰驗證失敗 (403)。');
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  if (diff !== 0) throw new Error('API 存取金鑰驗證失敗 (403)。');
  return true;
}

function withDocLock_(fn) {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(15000)) throw new Error('試算表正由其他視窗或速錄工具寫入中，請 3 秒後重試（LockService 保護）。');
  try { return fn(); } finally { try { lock.releaseLock(); } catch (ignore) {} }
}

function withMirrorScriptLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Drive 鏡像同步正在進行中，請稍候重試（ScriptLock 隔離保護）。');
  try { return fn(); } finally { try { lock.releaseLock(); } catch (ignore) {} }
}

function computeSheetDigest_(ss, sheetName) {
  const sh = ss.getSheetByName(sheetName);
  if (!sh) return 'missing';
  const rows = sh.getLastRow();
  const cols = sh.getLastColumn();
  if (rows < 2 || cols < 1) return rows + '_' + cols + '_empty';
  const maxC = Math.min(cols, 42);
  const vals = sh.getRange(2, 1, rows - 1, maxC).getDisplayValues();
  let flat = rows + '|' + maxC + '|';
  for (let i = 0; i < vals.length; i++) flat += vals[i].join('\t') + '\n';
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, flat, Utilities.Charset.UTF_8);
  let hex = '';
  for (let j = 0; j < digest.length; j++) {
    const v = (digest[j] < 0 ? digest[j] + 256 : digest[j]).toString(16);
    hex += (v.length === 1 ? '0' : '') + v;
  }
  return rows + '_' + hex.slice(0, 12);
}

function getHotDigests_(ss) {
  return {
    ranch: computeSheetDigest_(ss, CONFIG.SHEET_RANCH),
    systems: computeSheetDigest_(ss, CONFIG.SHEET_SYSTEMS),
    active: computeSheetDigest_(ss, CONFIG.SHEET_ACTIVE),
    foals: computeSheetDigest_(ss, CONFIG.SHEET_FOALS)
  };
}

function getRevisionToken_(ss, propKey, sheetName) {
  const props = PropertiesService.getScriptProperties();
  const rev = String(props.getProperty(propKey) || '1');
  return rev + ':' + computeSheetDigest_(ss, sheetName);
}

function bumpRevisionToken_(ss, propKey, sheetName) {
  const props = PropertiesService.getScriptProperties();
  const next = (parseInt(props.getProperty(propKey) || '1', 10) || 1) + 1;
  props.setProperty(propKey, String(next));
  return next + ':' + computeSheetDigest_(ss, sheetName);
}

function checkOptimisticRevision_(ss, propKey, sheetName, clientRev, forceOverwrite) {
  if (forceOverwrite || !clientRev) return;
  const currentRev = getRevisionToken_(ss, propKey, sheetName);
  if (String(clientRev) !== String(currentRev)) {
    throw new Error('REV_CONFLICT: 雲端「' + sheetName + '」已被其他視窗或速錄工具更新（本地版本 ' + clientRev + ' != 雲端 ' + currentRev + '），請先點「\u26A1」同步再存檔！');
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const p = (e && e.parameter) ? e.parameter : {};
  const action = String(p.action || 'health').trim();
  if (action === 'health') {
    return jsonOut_({
      ok: true, version: CONFIG.VERSION, schemaVersion: CONFIG.SCHEMA_VERSION,
      tokenConfigured: Boolean(getStoredApiToken_()), serverTime: new Date().toISOString()
    });
  }
  return jsonOut_({ ok: false, error: 'V5.4 安全策略：除 ?action=health 外一律禁止 GET，請使用 POST JSON API。' });
}

function doPost(e) {
  try {
    let body = {};
    if (e && e.postData && e.postData.contents) body = JSON.parse(e.postData.contents);
    const action = String(body.action || '').trim();
    const token = String(body.token || '').trim();
    const payload = body.payload || {};
    verifyApiToken_(token);
    return jsonOut_(dispatchApiAction_(action, payload));
  } catch (err) {
    return jsonOut_({ ok: false, error: err.message || String(err) });
  }
}

function dispatchApiAction_(action, payload) {
  switch (action) {
    case 'ping':
      return { ok: true, version: CONFIG.VERSION, schemaVersion: CONFIG.SCHEMA_VERSION, sheetName: SpreadsheetApp.getActiveSpreadsheet().getName(), masterFileInfo: getMasterFileMeta_() };
    case 'bootstrap':
    case 'syncSheets':
      return apiLoadBootstrap_();
    case 'checkSyncDigest':
      return apiCheckSyncDigest_();
    case 'syncHot':
      return apiSyncHot_(payload.clientDigests || {});
    case 'getMasterChunk':
      return apiGetMasterChunk_(payload.chunkIndex, payload.chunkSize, payload.forceRaw);
    case 'saveRanch':
      return apiSaveRanch_(payload.ranchList, payload.expectedRev, payload.force);
    case 'upsertRanchHorse':
      return apiUpsertRanchHorse_(payload.horse, payload.originalKey);
    case 'deleteRanchHorse':
      return apiDeleteRanchHorse_(payload.nameJp, payload.birthYear, payload.alsoDeleteActive);
    case 'updateRanchRegion':
      return apiUpdateHorseRegion_(payload.nameJp, payload.birthYear, payload.region);
    case 'batchUpdateRegion':
      return apiBatchUpdateRegion_(payload.items, payload.region);
    case 'batchDeleteRanchHorses':
      return apiBatchDeleteRanchHorses_(payload.items, payload.alsoDeleteActive);
    case 'batchSetHorseMark':
      return apiBatchSetHorseMark_(payload.items, payload.mark, payload.syncToActive);
    case 'commitStagedChanges':
      return apiCommitStagedChanges_(payload);
    case 'renameHorseCascade':
      return apiRenameHorseCascade_(payload);
    case 'saveSystems':
      return apiSaveSystems_(payload.systemsList);
    case 'addSystem':
      return apiAddSystem_(payload.system);
    case 'addAncestor':
      return apiAddAncestor_(payload.ancestor);
    case 'saveParams':
      return apiSaveParams_(payload.breedingParams, payload.scheduleParams);
    case 'saveBannedHorses':
      return apiSaveBannedHorses_(payload.bannedList);
    case 'saveActive':
      return apiSaveActive_(payload.activeList, payload.syncHorse, payload.expectedRev, payload.force);
    case 'upsertActiveHorse':
      return apiUpsertActiveHorse_(payload.horse, payload.originalKey, payload.syncToRanch);
    case 'deleteActiveHorse':
      return apiDeleteActiveHorse_(payload.nameJp, payload.birthYear, payload.alsoDeleteRanch);
    case 'savePs5Templates':
      return apiSavePs5Templates_(payload.templatesList);
    case 'syncActiveByYear':
      return syncActiveHorsesByGameYear(payload.gameYear);
    case 'retireActive':
      return apiRetireActiveHorse_(payload.horse);
    case 'promoteFoal':
      return apiPromoteFoalToRanch_(payload.foal);
    case 'upsertFoal':
      return apiUpsertFoal_(payload.foal, payload.rowIndex);
    case 'deleteFoal':
      return apiDeleteFoal_(payload.rowIndex, payload.foal);
    case 'purgeDiscardedFoals':
      return apiPurgeDiscardedFoals_(payload.birthYear);
    case 'runRepair':
      return runV51MigrationAndRepair();
    case 'saveCustomCsv':
      return apiSaveCustomCsv_(payload.filename, payload.csvString);
    case 'syncMirror':
      return apiSyncDriveMirror_(payload);
    default:
      return { ok: false, error: '未知的 API action：' + action };
  }
}

function apiCheckSyncDigest_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return {
    ok: true, version: CONFIG.VERSION, digests: getHotDigests_(ss),
    revisions: {
      ranch: getRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH),
      active: getRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE)
    },
    serverTime: new Date().toISOString()
  };
}

function apiSyncHot_(clientDigests) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cur = getHotDigests_(ss);
  const changed = [];
  const out = {
    ok: true, version: CONFIG.VERSION, digests: cur,
    revisions: {
      ranch: getRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH),
      active: getRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE)
    },
    changed: changed
  };
  if (!clientDigests || clientDigests.ranch !== cur.ranch) { out.ranch = readRanchSheet_(ss); changed.push('ranch'); }
  if (!clientDigests || clientDigests.systems !== cur.systems) { out.systems = readSystemsSheet_(ss); changed.push('systems'); }
  if (!clientDigests || clientDigests.active !== cur.active) { out.activeHorses = readActiveHorsesSheet_(ss); changed.push('active'); }
  if (!clientDigests || clientDigests.foals !== cur.foals) { out.foals = readFoalsSheet_(ss); changed.push('foals'); }
  return out;
}

function getParentFolder_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const file = DriveApp.getFileById(ss.getId());
  const parents = file.getParents();
  return parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
}

function getFileFolderName_(file) {
  try { const p = file.getParents(); return p.hasNext() ? p.next().getName() : 'My Drive'; } catch (e) { return 'Unknown'; }
}

function getOrCreateSubFolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  if (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) return f; }
  return parent.createFolder(name);
}

function apiSyncDriveMirror_(payload) {
  const files = Array.isArray(payload.files) ? payload.files : [];
  if (!files.length) return { ok: false, error: 'syncMirror 缺少 files 陣列' };
  return withMirrorScriptLock_(function() {
    const base = getParentFolder_();
    const mirrorRoot = getOrCreateSubFolder_(base, CONFIG.MIRROR_FOLDER_NAME);
    const keepNames = new Set();
    let written = 0;
    files.forEach(function(item) {
      const safeName = String(item.name || '').replace(/[\\/:*?"<>|]/g, '_').trim();
      if (!safeName) return;
      keepNames.add(safeName);
      const content = String(item.content || '');
      const it = mirrorRoot.getFilesByName(safeName);
      if (it.hasNext()) it.next().setContent(content);
      else mirrorRoot.createFile(safeName, content, MimeType.PLAIN_TEXT);
      written++;
    });
    if (payload.pruneStale === true) {
      const allIt = mirrorRoot.getFiles();
      while (allIt.hasNext()) { const f = allIt.next(); if (!keepNames.has(f.getName())) f.setTrashed(true); }
    }
    return { ok: true, folder: CONFIG.MIRROR_FOLDER_NAME, written: written, commit: String(payload.commit || ''), syncedAt: new Date().toISOString() };
  });
}

function resolveDriveFileSmart_(filename, propKey) {
  const props = PropertiesService.getScriptProperties();
  const folder = getParentFolder_();
  const sameIt = folder.getFilesByName(filename);
  if (sameIt.hasNext()) { const f = sameIt.next(); if (!f.isTrashed()) { if (propKey) props.setProperty(propKey, f.getId()); return f; } }
  if (propKey) {
    const cid = props.getProperty(propKey);
    if (cid) { try { const cf = DriveApp.getFileById(cid); if (cf && !cf.isTrashed() && cf.getName() === filename) return cf; } catch (ignore) {} }
  }
  const globalIt = DriveApp.getFilesByName(filename);
  let best = null, bestTime = 0;
  while (globalIt.hasNext()) {
    const f = globalIt.next();
    if (f.isTrashed()) continue;
    const nm = f.getName();
    if (nm.indexOf('備份') >= 0 || nm.toLowerCase().indexOf('backup') >= 0) continue;
    const t = f.getLastUpdated().getTime();
    if (t > bestTime) { bestTime = t; best = f; }
  }
  if (best && propKey) props.setProperty(propKey, best.getId());
  return best;
}

const CP1252_REV_MAP_ = {
  0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86,
  0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C,
  0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95,
  0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B,
  0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F
};

function cleanMojibakeText_(s) {
  let txt = String(s === null || s === undefined ? '' : s);
  if (!txt) return '';
  const re = /(?:[\u00c2-\u00f4][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013-\u2026\u2030\u2039\u203A\u20AC\u2122]+)+/g;
  for (let pass = 0; pass < 2; pass++) {
    const next = txt.replace(re, function(seq) {
      try {
        const bytes = [];
        for (let i = 0; i < seq.length; i++) {
          const cp = seq.charCodeAt(i);
          if (cp <= 0xFF) bytes.push(cp);
          else if (CP1252_REV_MAP_[cp] !== undefined) bytes.push(CP1252_REV_MAP_[cp]);
          else return seq;
        }
        const decoded = Utilities.newBlob(bytes).getDataAsString('UTF-8');
        return decoded.indexOf('\uFFFD') >= 0 ? seq : decoded;
      } catch (e) { return seq; }
    });
    if (next === txt) break;
    txt = next;
  }
  return txt.replace(/\s{2,}/g, ' ').trim();
}

function normKey_(s) {
  if (!s) return '';
  const stripped = String(s).trim().replace(/[\(（]\s*(?:USA|GB|IRE|FR|JPN|JP|AUS|CAN|GER|ITY|NZ|ARG|BRZ|SAF|HK|UAE|CHI|SWI|URU|PER|VEN|PAN|KOR|SIN|SPA|SWE|POL|CZE|HUN|AUT|BEL|HOL|DEN|NOR|TUR|IND|MEX|PR)\s*[\)）]/gi, '');
  return stripped.toLowerCase().replace(/[\s\u3000.\-'’`·・()（）\[\]【】]/g, '');
}

function parseParamVal_(v) {
  if (typeof v === 'boolean' || typeof v === 'number') return v;
  const s = String(v === null || v === undefined ? '' : v).trim();
  if (s.toUpperCase() === 'TRUE') return true;
  if (s.toUpperCase() === 'FALSE') return false;
  if (s !== '' && !isNaN(Number(s))) return Number(s);
  return s;
}

function getMasterFileMeta_() {
  const gzFile = resolveDriveFileSmart_(CONFIG.MASTER_GZ_B64_NAME, CONFIG.PROP_MASTER_GZ_ID);
  const rawFile = resolveDriveFileSmart_(CONFIG.MASTER_JSON_NAME, CONFIG.PROP_MASTER_ID);
  const target = gzFile || rawFile;
  if (!target) return null;
  const sizeBytes = target.getSize();
  return {
    name: target.getName(), isGzip: Boolean(gzFile), hasRawFallback: Boolean(rawFile),
    folderName: getFileFolderName_(target), sizeBytes: sizeBytes,
    sizeMB: Number((sizeBytes / 1048576).toFixed(2)),
    updated: Utilities.formatDate(target.getLastUpdated(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss'),
    fingerprint: target.getId() + '_' + sizeBytes + '_' + target.getLastUpdated().getTime() + (gzFile ? '_gz' : '_raw'),
    chunkSizeChars: CONFIG.CHUNK_SIZE_CHARS, estChunks: Math.max(1, Math.ceil(sizeBytes / CONFIG.CHUNK_SIZE_CHARS))
  };
}

function apiLoadBootstrap_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const metaFile = resolveDriveFileSmart_(CONFIG.META_JSON_NAME, CONFIG.PROP_META_ID);
  let metaObj = null;
  if (metaFile) { try { metaObj = JSON.parse(cleanMojibakeText_(metaFile.getBlob().getDataAsString('UTF-8'))); } catch (ignore) {} }
  return {
    ok: true, version: CONFIG.VERSION, schemaVersion: CONFIG.SCHEMA_VERSION, sheetName: ss.getName(),
    digests: getHotDigests_(ss),
    revisions: {
      ranch: getRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH),
      active: getRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE)
    },
    ranch: readRanchSheet_(ss), systems: readSystemsSheet_(ss), ancestors: readAncestorsSheet_(ss),
    breedingParams: readBreedingParamsSheet_(ss), activeHorses: readActiveHorsesSheet_(ss),
    races: readRacesSheet_(ss), ps5Templates: readPs5TemplatesSheet_(ss),
    scheduleParams: readScheduleParamsSheet_(ss), foals: readFoalsSheet_(ss),
    meta: metaObj, masterFileInfo: getMasterFileMeta_()
  };
}

function apiGetMasterChunk_(chunkIndex, chunkSizeOverride, forceRaw) {
  const gzFile = forceRaw ? null : resolveDriveFileSmart_(CONFIG.MASTER_GZ_B64_NAME, CONFIG.PROP_MASTER_GZ_ID);
  const file = gzFile || resolveDriveFileSmart_(CONFIG.MASTER_JSON_NAME, CONFIG.PROP_MASTER_ID);
  if (!file) return { ok: false, error: 'Drive 找不到主庫檔，請放 WP10_Master_Clean.json.gz 至 GitHub web/data/ 或 Drive。' };
  const raw = file.getBlob().getDataAsString('UTF-8');
  const cSize = Math.max(500000, Math.min(2500000, parseInt(chunkSizeOverride, 10) || CONFIG.CHUNK_SIZE_CHARS));
  const idx = Math.max(0, parseInt(chunkIndex, 10) || 0);
  const totalChars = raw.length;
  const totalChunks = Math.max(1, Math.ceil(totalChars / cSize));
  const start = idx * cSize;
  const end = Math.min(totalChars, start + cSize);
  return {
    ok: true, isGzip: Boolean(gzFile), chunkIndex: idx, totalChunks: totalChunks, totalChars: totalChars,
    fingerprint: file.getId() + '_' + file.getSize() + '_' + file.getLastUpdated().getTime() + (gzFile ? '_gz' : '_raw'),
    data: start < totalChars ? raw.slice(start, end) : ''
  };
}

function isExternalAncestorRecord_(h) {
  if (!h || typeof h !== 'object') return true;
  if (Array.isArray(h.sources) && h.sources.indexOf('外部祖先') >= 0) return true;
  return /^X\d+$/.test(String(h.id || ''));
}

function loadMasterArrayServer_() {
  let arr = [];
  const rawFile = resolveDriveFileSmart_(CONFIG.MASTER_JSON_NAME, CONFIG.PROP_MASTER_ID);
  if (rawFile) {
    arr = JSON.parse(rawFile.getBlob().getDataAsString('UTF-8'));
  } else {
    const gzFile = resolveDriveFileSmart_(CONFIG.MASTER_GZ_B64_NAME, CONFIG.PROP_MASTER_GZ_ID);
    if (gzFile) {
      const bytes = Utilities.base64Decode(gzFile.getBlob().getDataAsString('UTF-8').replace(/\s+/g, ''));
      arr = JSON.parse(Utilities.ungzip(Utilities.newBlob(bytes, 'application/x-gzip')).getDataAsString('UTF-8'));
    }
  }
  return Array.isArray(arr) ? arr.filter(function(h) { return !isExternalAncestorRecord_(h); }) : [];
}

function apiUpdateHorseRegion_(nameJp, birthYear, region) {
  const reg = (region === 'US' || region === 'EU') ? region : 'JP';
  if (!nameJp) return { ok: false, error: '缺少馬名' };
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
    const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
    let hit01 = false, hit05 = false;
    if (sh01) { const rIdx = findRowByNameYear_(sh01, nameJp, birthYear); if (rIdx >= 2) { sh01.getRange(rIdx, 39).setValue(reg); hit01 = true; } }
    if (sh05) { const aIdx = findRowByNameYear_(sh05, nameJp, birthYear); if (aIdx >= 2) { sh05.getRange(aIdx, 6).setValue(reg); hit05 = true; } }
    const revR = hit01 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH) : null;
    const revA = hit05 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE) : null;
    return { ok: true, region: reg, revRanch: revR, revActive: revA, digests: getHotDigests_(ss), ranch: hit01 ? readRanchSheet_(ss) : null, activeHorses: hit05 ? readActiveHorsesSheet_(ss) : null };
  });
}

function apiBatchUpdateRegion_(items, region) {
  const reg = (region === 'US' || region === 'EU') ? region : 'JP';
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return { ok: false, error: '未選取任何要移區的馬匹' };
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const keySet = new Set(list.map(function(it) { return normKey_(it.nameJp) + '_' + (Number(it.birthYear) || 0); }));
    const nameOnlySet = new Set(list.filter(function(it) { return !Number(it.birthYear); }).map(function(it) { return normKey_(it.nameJp); }));
    let moved01 = 0, moved05 = 0;

    const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
    if (sh01 && sh01.getLastRow() >= 2) {
      const nRows = sh01.getLastRow() - 1;
      const ny = sh01.getRange(2, 1, nRows, 2).getValues();
      const regCol = sh01.getRange(2, 39, nRows, 1).getValues();
      for (let i = 0; i < nRows; i++) {
        const nk = normKey_(ny[i][0]);
        const yr = Number(ny[i][1]) || 0;
        if (keySet.has(nk + '_' + yr) || nameOnlySet.has(nk)) {
          if (String(regCol[i][0] || '') !== reg) { regCol[i][0] = reg; moved01++; }
        }
      }
      if (moved01 > 0) sh01.getRange(2, 39, nRows, 1).setValues(regCol);
    }

    const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
    if (sh05 && sh05.getLastRow() >= 2) {
      const nRows5 = sh05.getLastRow() - 1;
      const ny5 = sh05.getRange(2, 1, nRows5, 2).getValues();
      const origCol = sh05.getRange(2, 6, nRows5, 1).getValues();
      for (let i = 0; i < nRows5; i++) {
        const nk = normKey_(ny5[i][0]);
        const yr = Number(ny5[i][1]) || 0;
        if (keySet.has(nk + '_' + yr) || nameOnlySet.has(nk)) {
          if (String(origCol[i][0] || '') !== reg) { origCol[i][0] = reg; moved05++; }
        }
      }
      if (moved05 > 0) sh05.getRange(2, 6, nRows5, 1).setValues(origCol);
    }

    const revR = moved01 > 0 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH) : null;
    const revA = moved05 > 0 ? bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE) : null;
    return {
      ok: true, region: reg, moved01: moved01, moved05: moved05,
      revRanch: revR, revActive: revA, digests: getHotDigests_(ss),
      ranch: readRanchSheet_(ss), activeHorses: moved05 > 0 ? readActiveHorsesSheet_(ss) : null
    };
  });
}

function apiSaveBannedHorses_(bannedList) {
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh08 = ss.getSheetByName(CONFIG.SHEET_SCHED_PARAMS) || ss.insertSheet(CONFIG.SHEET_SCHED_PARAMS);
    const valStr = Array.isArray(bannedList) ? bannedList.filter(Boolean).join(',') : String(bannedList || '');
    const lastR = sh08.getLastRow();
    let hit = -1;
    if (lastR >= 2) {
      const keys = sh08.getRange(2, 2, lastR - 1, 1).getValues();
      for (let i = 0; i < keys.length; i++) { if (String(keys[i][0] || '').trim() === 'BANNED_HISTORICAL_HORSES') { hit = i + 2; break; } }
    }
    if (hit >= 2) sh08.getRange(hit, 3).setValue(valStr);
    else sh08.appendRow(['封殺防線', 'BANNED_HISTORICAL_HORSES', valStr, '已封殺史實馬清單（逗號分隔），前端圖譜遞迴屏蔽其所有後代退出選妃池']);
    return { ok: true, scheduleParams: readScheduleParamsSheet_(ss) };
  });
}

function apiUpsertFoal_(foal, rowIndex) {
  if (!foal || (!foal.damRaw && !foal.sireRaw)) return { ok: false, error: '缺少雙親資料' };
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(CONFIG.SHEET_FOALS);
    if (!sh) return { ok: false, error: '找不到 09_幼駒觀察庫' };
    const m = getFoalsColMap_(sh);
    const cols = Math.max(10, sh.getLastColumn());
    const targetRow = Number(rowIndex) || -1;
    const fillRow = function(rowVals) {
      if (m.cYear >= 0) rowVals[m.cYear] = Number(foal.birthYear) || 1972;
      if (m.cDam >= 0) rowVals[m.cDam] = foal.damRaw || '';
      if (m.cSire >= 0) rowVals[m.cSire] = foal.sireRaw || '';
      if (m.cName >= 0) rowVals[m.cName] = foal.foalName || (foal.damRaw + String(foal.birthYear || 1972).slice(-2));
      if (m.cSex >= 0) rowVals[m.cSex] = foal.sex || '牡';
      if (m.cCoat >= 0) rowVals[m.cCoat] = foal.coat || '';
      if (m.cVal >= 0) rowVals[m.cVal] = foal.valuationText || '';
      if (m.cMarks >= 0) rowVals[m.cMarks] = foal.marksText || '';
      if (m.cStatus >= 0) rowVals[m.cStatus] = foal.status || '觀察';
      if (m.cNote >= 0) rowVals[m.cNote] = cleanMojibakeText_(foal.note || '');
      return rowVals;
    };
    if (targetRow >= 2 && targetRow <= sh.getLastRow()) {
      const rv = fillRow(sh.getRange(targetRow, 1, 1, cols).getValues()[0]);
      sh.getRange(targetRow, 1, 1, cols).setValues([rv]);
    } else {
      sh.getRange(sh.getLastRow() + 1, 1, 1, cols).setValues([fillRow(new Array(cols).fill(''))]);
    }
    return { ok: true, digests: getHotDigests_(ss), foals: readFoalsSheet_(ss) };
  });
}

function apiDeleteFoal_(rowIndex, foal) {
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(CONFIG.SHEET_FOALS);
    if (!sh || sh.getLastRow() < 2) return { ok: false, error: '09 幼駒庫無資料' };
    let idx = Number(rowIndex) || -1;
    if (idx < 2 || idx > sh.getLastRow()) {
      const hit = readFoalsSheet_(ss).find(function(x) {
        return foal && Number(x.birthYear) === Number(foal.birthYear) && normKey_(x.damRaw) === normKey_(foal.damRaw) && normKey_(x.sireRaw) === normKey_(foal.sireRaw);
      });
      if (hit) idx = hit.rowIndex;
    }
    if (idx < 2) return { ok: false, error: '找不到對應幼駒列' };
    sh.deleteRow(idx);
    return { ok: true, digests: getHotDigests_(ss), foals: readFoalsSheet_(ss) };
  });
}

function apiPurgeDiscardedFoals_(birthYear) {
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(CONFIG.SHEET_FOALS);
    if (!sh || sh.getLastRow() < 2) return { ok: true, removed: 0, foals: [] };
    const yr = Number(birthYear) || 0;
    const toDel = readFoalsSheet_(ss).filter(function(f) {
      const isDisc = String(f.status || '').indexOf('捨棄') >= 0 || String(f.status || '').toUpperCase().indexOf('SL') >= 0;
      return isDisc && (!yr || Number(f.birthYear) === yr);
    }).map(function(f) { return f.rowIndex; }).sort(function(a, b) { return b - a; });
    toDel.forEach(function(rIdx) { sh.deleteRow(rIdx); });
    return { ok: true, removed: toDel.length, digests: getHotDigests_(ss), foals: readFoalsSheet_(ss) };
  });
}

function apiSaveCustomCsv_(filename, csvString) {
  const safeName = String(filename || 'WP10_Export.csv').replace(/[\\/:*?"<>|]/g, '_');
  const folder = getParentFolder_(), it = folder.getFilesByName(safeName);
  const file = it.hasNext() ? it.next().setContent(csvString) : folder.createFile(safeName, csvString, MimeType.CSV);
  return { ok: true, name: file.getName(), url: file.getUrl() };
}

function repairWP10SACsv() {
  const allHorses = loadMasterArrayServer_();
  if (!allHorses.length) throw new Error('Drive 找不到主庫檔');
  const esc = function(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
  const sa = allHorses.filter(function(h) { return h.tier === 'S' || h.tier === 'A'; });
  const rows = [['ID', '剛性分級', '日文馬名', '英文馬名', '生年', '性別', '毛色', '仔出', '瞬', '持', '消', '因子', '父馬名', '母馬名'].join(',')];
  sa.forEach(function(h) {
    rows.push([h.id || '', h.tier || '', esc(h.nameJp), esc(h.nameEn), h.birthYear || '', h.sex || '', esc(h.coat), h.subOutput || 0, h.shun || 0, h.ji || 0, h.sho || 0, esc(Array.isArray(h.factors) ? h.factors.join(' ') : ''), esc(h.sireRaw), esc(h.damRaw)].join(','));
  });
  apiSaveCustomCsv_(CONFIG.SA_CSV_NAME, '\uFEFF' + rows.join('\n'));
  const msg = '\u2705 V5.4.3 S+A CSV 重建完成！共 ' + sa.length + ' 筆。';
  try { SpreadsheetApp.getUi().alert(msg); } catch (ignore) {}
  return { ok: true, msg: msg };
}
