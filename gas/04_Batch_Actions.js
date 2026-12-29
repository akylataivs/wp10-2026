// WP10 2026 V5.6-P1B — 04_Batch_Actions.js (pure BMP, polymorphic payload.mark for 0-line 01_API)
const VALID_MARKS_GAS_ = ['\u2605','\u25CE','\u25EF','\u25B2','\u25B3'];
const VALID_ROLES_GAS_ = ['\u738B\u724C','\u7368\u82D7','\u5EFA\u7CFB','\u6D17\u8840','\u6E05\u5009'];
function parseMarkRoleArgGas_(arg) {
if (arg && typeof arg === 'object' && !Array.isArray(arg)) {
const hasMark = Object.prototype.hasOwnProperty.call(arg,'mark');
const hasRole = Object.prototype.hasOwnProperty.call(arg,'role');
const ms = hasMark ? String(arg.mark || '') : '';
const rs = hasRole ? String(arg.role || '') : '';
return {hasMark: hasMark,mark: VALID_MARKS_GAS_.indexOf(ms) >= 0 ? ms : '',hasRole: hasRole,role: VALID_ROLES_GAS_.indexOf(rs) >= 0 ? rs : ''};
}
const raw = String(arg || '');
if (raw.indexOf('ROLE:') === 0) {
const r = raw.slice(5).trim();
return {hasMark: false,mark: '',hasRole: true,role: VALID_ROLES_GAS_.indexOf(r) >= 0 ? r : ''};
}
return {hasMark: true,mark: VALID_MARKS_GAS_.indexOf(raw) >= 0 ? raw : '',hasRole: false,role: ''};
}
function setMarkTagInNoteGas_(noteStr,mark) {
const valid = VALID_MARKS_GAS_.indexOf(String(mark || '')) >= 0 ? String(mark) : '';
const cleaned = String(noteStr || '').replace(/\[\u5370:[\u2605\u25CE\u25EF\u25B2\u25B3]\]\s*/g,'').replace(/\uFF5C\s*\uFF5C+/g,'\uFF5C').replace(/^\uFF5C+|\uFF5C+$/g,'').trim();
if (!valid) return cleaned;
const acePrefix = '[\uD83D\uDC51\u4E3B\u529B]';
if (cleaned.indexOf(acePrefix) === 0) {
const rest = cleaned.slice(acePrefix.length).trim();
return acePrefix + ' [\u5370:' + valid + ']' + (rest ? ' ' + rest : '');
}
return '[\u5370:' + valid + ']' + (cleaned ? ' ' + cleaned : '');
}
function setRoleTagInNoteGas_(noteStr,role) {
const valid = VALID_ROLES_GAS_.indexOf(String(role || '')) >= 0 ? String(role) : '';
const cleaned = String(noteStr || '').replace(/\[\u89D2:[^\]]*\]\s*/g,'').replace(/\uFF5C\s*\uFF5C+/g,'\uFF5C').replace(/^\uFF5C+|\uFF5C+$/g,'').trim();
if (!valid) return cleaned;
const m = cleaned.match(/^((?:\[\uD83D\uDC51\u4E3B\u529B\]\s*)?(?:\[\u5370:[\u2605\u25CE\u25EF\u25B2\u25B3]\]\s*)?)(.*)$/);
const head = (m && m[1] || '').trim(),rest = (m && m[2] || '').trim();
return head ? (head + ' [\u89D2:' + valid + ']' + (rest ? ' ' + rest : '')) : ('[\u89D2:'+ valid + ']' + (rest ? ' ' + rest : ''));
}
function applyMarkRolePatchGas_(prevNote,spec) {
let out = String(prevNote || '');
if (spec.hasMark) out = setMarkTagInNoteGas_(out,spec.mark);
if (spec.hasRole) out = setRoleTagInNoteGas_(out,spec.role);
return out;
}
function buildBatchTargetSets_(items) {
const list = Array.isArray(items) ? items : [],exactSet = new Set(),nameOnlySet = new Set();
list.forEach(function(it) {
if (!it || !it.nameJp) return;
const nk = normKey_(it.nameJp),yr = Number(it.birthYear) || 0;
if (!nk) return;
if (yr > 0) exactSet.add(nk + '_' + yr);else nameOnlySet.add(nk);
});
return {exactSet: exactSet,nameOnlySet: nameOnlySet,count: list.length};
}
function apiBatchDeleteRanchHorses_(items,alsoDeleteActive) {
const sets = buildBatchTargetSets_(items);
if (sets.exactSet.size === 0 && sets.nameOnlySet.size === 0) return {ok: false,error: '未選取任何要刪除的馬匹'};
return withDocLock_(function() {
const ss = SpreadsheetApp.getActiveSpreadsheet(),sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
if (!sh01 || sh01.getLastRow() < 2) return {ok: false,error: '找不到 01 表或無資料'};
const nRows = sh01.getLastRow() - 1,ny = sh01.getRange(2,1,nRows,2).getValues(),delRows01 = [];
for (let i = 0;i < nRows;i++) {
const nk = normKey_(ny[i][0]),yr = Number(ny[i][1]) || 0;
if (nk && (sets.exactSet.has(nk + '_' + yr) || sets.nameOnlySet.has(nk))) delRows01.push(i + 2);
}
delRows01.sort(function(a,b) {return b - a;}).forEach(function(rIdx) {sh01.deleteRow(rIdx);});
let del05Count = 0,revA = null,actOut = null;
if (alsoDeleteActive) {
const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
if (sh05 && sh05.getLastRow() >= 2) {
const n5 = sh05.getLastRow() - 1,ny5 = sh05.getRange(2,1,n5,2).getValues(),delRows05 = [];
for (let j = 0;j < n5;j++) {
const nk5 = normKey_(ny5[j][0]),yr5 = Number(ny5[j][1]) || 0;
if (nk5 && (sets.exactSet.has(nk5 + '_' + yr5) || sets.nameOnlySet.has(nk5))) delRows05.push(j + 2);
}
delRows05.sort(function(a,b) {return b - a;}).forEach(function(rIdx) {sh05.deleteRow(rIdx);});
del05Count = delRows05.length;
if (del05Count > 0) {revA = bumpRevisionToken_(ss,CONFIG.PROP_REV_ACTIVE,CONFIG.SHEET_ACTIVE);actOut = readActiveHorsesSheet_(ss);}
}
}
const revR = delRows01.length > 0 ? bumpRevisionToken_(ss,CONFIG.PROP_REV_RANCH,CONFIG.SHEET_RANCH) : null;
return {ok: true,deleted01: delRows01.length,deleted05: del05Count,rev: revR,revRanch: revR,revActive: revA,digests: getHotDigests_(ss),ranch: readRanchSheet_(ss),activeHorses: actOut};
});
}
function apiBatchSetHorseMark_(items,mark,syncToActive) {
const sets = buildBatchTargetSets_(items);
if (sets.exactSet.size === 0 && sets.nameOnlySet.size === 0) return {ok: false,error: '未選取任何要設定印記或角色的馬匹'};
const spec = parseMarkRoleArgGas_(mark);
return withDocLock_(function() {
const ss = SpreadsheetApp.getActiveSpreadsheet(),sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
let updated01 = 0,updated05 = 0;
if (sh01 && sh01.getLastRow() >= 2) {
const nRows = sh01.getLastRow() - 1,ny = sh01.getRange(2,1,nRows,2).getValues(),noteCol = sh01.getRange(2,15,nRows,1).getValues();
for (let i = 0;i < nRows;i++) {
const nk = normKey_(ny[i][0]),yr = Number(ny[i][1]) || 0;
if (nk && (sets.exactSet.has(nk + '_' + yr) || sets.nameOnlySet.has(nk))) {
const prev = cleanMojibakeText_(noteCol[i][0]),next = applyMarkRolePatchGas_(prev,spec);
if (next !== prev) {noteCol[i][0] = next;updated01++;}
}
}
if (updated01 > 0) sh01.getRange(2,15,nRows,1).setValues(noteCol);
}
if (syncToActive) {
const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
if (sh05 && sh05.getLastRow() >= 2) {
const n5 = sh05.getLastRow() - 1,ny5 = sh05.getRange(2,1,n5,2).getValues(),note5 = sh05.getRange(2,32,n5,1).getValues();
for (let j = 0;j < n5;j++) {
const nk5 = normKey_(ny5[j][0]),yr5 = Number(ny5[j][1]) || 0;
if (nk5 && (sets.exactSet.has(nk5 + '_' + yr5) || sets.nameOnlySet.has(nk5))) {
const prev5 = cleanMojibakeText_(note5[j][0]),next5 = applyMarkRolePatchGas_(prev5,spec);
if (next5 !== prev5) {note5[j][0] = next5;updated05++;}
}
}
if (updated05 > 0) sh05.getRange(2,32,n5,1).setValues(note5);
}
}
const revR = updated01 > 0 ? bumpRevisionToken_(ss,CONFIG.PROP_REV_RANCH,CONFIG.SHEET_RANCH) : null;
const revA = updated05 > 0 ? bumpRevisionToken_(ss,CONFIG.PROP_REV_ACTIVE,CONFIG.SHEET_ACTIVE) : null;
return {ok: true,mark: spec.mark,role: spec.role,updated01: updated01,updated05: updated05,revRanch: revR,revActive: revA,digests: getHotDigests_(ss),ranch: readRanchSheet_(ss),activeHorses: updated05 > 0 ? readActiveHorsesSheet_(ss) : null};
});
}
