/**
 * ============================================================================
 * WP10 2026 V5.3 滿血永續版微後端 — 檔案 3/3：03_Sync_Repair_Menu.js
 * 職責：
 * 1. 試算表選單、01 -> 05 全六角同步（P0-5 嚴格不誤抓「在籍中」繁殖馬、已退役馬不續增歲數）
 * 2. V5.3 一鍵修補（清亂碼/補毛色/SP=79空白六角補S+/08新參數補齊/14&9組防呆）
 * 3. 跨表聯動改名 apiRenameHorseCascade_（01/05/09 + 後代父母欄不斷鍊）
 * ============================================================================
 */

const NATIVE_1968_ST_KEYS = new Set([
  'スインフォード', 'swynford', 'ブランドフォード', 'blandford',
  'ハンプトン', 'hampton', 'フェアウェイ', 'fairway',
  'ボワルセル', 'boisroussel', 'リボー', 'ribot',
  'ジェベル', 'djebel', 'オリオール', 'aureole',
  'チャイナロック', 'chinarock', 'シカンブル', 'sicambre',
  'プリンスビオ', 'princebio'
]);

const SAFE_1968_NON_ST_KEYS = new Set([
  'ファイントップ', 'finetop', 'ゲインズボロー', 'gainsborough',
  'ヒンドスタン', 'hindostan', 'ファロス', 'pharos'
]);

const CORRECT_1968_SHIFT_MAP = {
  'northerndancer': '\u2705 1968開局自動確立為 SP (1976年・不斷SP昇華)',
  'ノーザンダンサー': '\u2705 1968開局自動確立為 SP (1976年・不斷SP昇華)',
  'millreef': '\u2705 1968開局自動確立為 SP (1985年・勿手動確立Never Bend)',
  'ミルリーフ': '\u2705 1968開局自動確立為 SP (1985年・勿手動確立Never Bend)',
  'neverbend': '\u26A0\uFE0F 1968開局不自動確立(留ナスルーラSP)；切忌手動確立否則轉ST',
  'ネヴァーベンド': '\u26A0\uFE0F 1968開局不自動確立(留ナスルーラSP)；切忌手動確立否則轉ST',
  'redgod': '\u2705 1968開局保 SP (不自動確立；確立亦為SP)',
  'レッドゴッド': '\u2705 1968開局保 SP (不自動確立；確立亦為SP)',
  'sirgaylord': '\uD83D\uDD34 1976年末自動確立轉 ST（1975前出生為無特性安全，1976後轉ST）',
  'サーゲイロード': '\uD83D\uDD34 1976年末自動確立轉 ST（1975前出生為無特性安全，1976後轉ST）',
  'sadlerswells': '\uD83D\uDD34 1997自動確立轉 ST（先確立母父Bold Reason可救成SP）',
  'サドラーズウェルズ': '\uD83D\uDD34 1997自動確立轉 ST（先確立母父Bold Reason可救成SP）',
  'danehill': '\uD83D\uDD34 2002自動確立轉 ST（1968開局繼承母父His Majesty/Ribot ST）',
  'デインヒル': '\uD83D\uDD34 2002自動確立轉 ST（1968開局繼承母父His Majesty/Ribot ST）',
  'galileo': '\uD83D\uDD34 2014自動確立轉 ST（若Sadler\'s Wells救成SP則跟著變SP）',
  'ガリレオ': '\uD83D\uDD34 2014自動確立轉 ST（若Sadler\'s Wells救成SP則跟著變SP）'
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('\uD83C\uDFC7 WP10 PWA V5.3')
    .addItem('\uD83D\uDD11 產生／檢視 V5.3 API 存取金鑰 (GitHub Pages / Actions 用)', 'menuShowOrInitApiToken')
    .addItem('\uD83D\uDD01 重新產生新 API 金鑰（舊金鑰立即失效）', 'menuRotateApiToken')
    .addSeparator()
    .addItem('\uD83D\uDE80 V5.3 一鍵修補與主庫補全（清亂碼/補毛色/79補S+/02/03/08）', 'menuRunV51Repair')
    .addItem('\uD83D\uDD04 依遊戲年份同步 01 表 \u2192 05 現役賽馬（嚴格不誤抓繁殖馬）', 'menuSyncActiveByYear')
    .addItem('\u2705 套用 01 表 (14組) 與 05 表 (9組) 完整下拉驗證防呆', 'menuApplyValidations')
    .addSeparator()
    .addItem('\uD83D\uDD27 重建精準版 S+A CSV (V5.3 剛性基因＋毛色)', 'repairWP10SACsv')
    .addItem('\uD83D\uDCCD 重新掃描／重設 Drive 主庫與 Meta 指標', 'menuResetDriveFilePointers')
    .addItem('\uD83D\uDCCA 檢查 V5.3 API、9 分頁與 WP10_LIVE_CURRENT 鏡像狀態', 'menuCheckV51Status')
    .addToUi();
}

function menuShowOrInitApiToken() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  let tok = getStoredApiToken_();
  let created = false;
  if (!tok) { tok = generateSecureToken_(); props.setProperty(CONFIG.PROP_API_TOKEN, tok); created = true; }
  ui.alert('WP10 V5.3 API 金鑰管理',
    (created ? '\u2705 已自動產生全新 API 金鑰：\n\n' : '\uD83D\uDD11 目前使用中的 API 金鑰：\n\n') + tok +
    '\n\n請貼入 GitHub Pages 右上角「連線設定」與 GitHub Secrets (WP10_V5_API_TOKEN)。', ui.ButtonSet.OK);
}

function menuRotateApiToken() {
  const ui = SpreadsheetApp.getUi();
  if (ui.alert('確認重設 API 金鑰？', '舊金鑰將立即失效，須同步更新瀏覽器與 GitHub Secret。確定？', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const tok = generateSecureToken_();
  PropertiesService.getScriptProperties().setProperty(CONFIG.PROP_API_TOKEN, tok);
  ui.alert('\u2705 已產生新金鑰', tok, ui.ButtonSet.OK);
}

function menuRunV51Repair() {
  const res = runV51MigrationAndRepair();
  SpreadsheetApp.getUi().alert(res.ok ? '\u2705 V5.3 修補完成' : '\u274C 修補失敗', res.ok ? res.msg : res.error, SpreadsheetApp.getUi().ButtonSet.OK);
}

function menuSyncActiveByYear() {
  const ui = SpreadsheetApp.getUi();
  const p = ui.prompt('依遊戲年份同步現役賽馬 (01 \u2192 05)', '請輸入目前遊戲年份（如 1972 或 1976）：', ui.ButtonSet.OK_CANCEL);
  if (p.getSelectedButton() !== ui.Button.OK) return;
  const yr = parseInt(p.getResponseText().trim(), 10);
  if (!yr || yr < 1968 || yr > 2050) { ui.alert('請輸入有效年份 (1968~2050)'); return; }
  const res = syncActiveHorsesByGameYear(yr);
  ui.alert(res.ok ? '\u2705 同步完成' : '\u274C 同步失敗', res.ok ? res.msg : res.error, ui.ButtonSet.OK);
}

function menuApplyValidations() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
  const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
  if (sh01) applyRanchValidations_(sh01);
  if (sh05) applyActiveHorseValidations_(sh05);
  SpreadsheetApp.getUi().alert('\u2705 已套用 01 表 (14 組含 41 欄毛色) 與 05 表 (9 組含勾選框) 完整下拉防呆！');
}

function menuResetDriveFilePointers() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty(CONFIG.PROP_MASTER_GZ_ID);
  props.deleteProperty(CONFIG.PROP_MASTER_ID);
  props.deleteProperty(CONFIG.PROP_META_ID);
  const gz = resolveDriveFileSmart_(CONFIG.MASTER_GZ_B64_NAME, CONFIG.PROP_MASTER_GZ_ID);
  const m = resolveDriveFileSmart_(CONFIG.MASTER_JSON_NAME, CONFIG.PROP_MASTER_ID);
  const meta = resolveDriveFileSmart_(CONFIG.META_JSON_NAME, CONFIG.PROP_META_ID);
  SpreadsheetApp.getUi().alert('Drive 指標已重掃 (V5.3)',
    '\u2022 .gz.b64：' + (gz ? (gz.getName() + ' (' + (gz.getSize() / 1048576).toFixed(2) + ' MB)') : '未偵測') +
    '\n\u2022 .json：' + (m ? (m.getName() + ' (' + (m.getSize() / 1048576).toFixed(2) + ' MB)') : '未偵測') +
    '\n\u2022 Meta：' + (meta ? (meta.getName() + ' (' + Math.round(meta.getSize() / 1024) + ' KB)') : '未偵測'),
    SpreadsheetApp.getUi().ButtonSet.OK);
}

function menuCheckV51Status() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tok = getStoredApiToken_();
  const mInfo = getMasterFileMeta_();
  const mirrorIt = getParentFolder_().getFoldersByName(CONFIG.MIRROR_FOLDER_NAME);
  let mirrorDesc = '尚未同步（Push GitHub 後自動建立）';
  if (mirrorIt.hasNext()) {
    const mf = mirrorIt.next();
    let cnt = 0; const fi = mf.getFiles(); while (fi.hasNext()) { fi.next(); cnt++; }
    mirrorDesc = '\u2705 ' + mf.getName() + '（共 ' + cnt + ' 支最新鏡像檔）';
  }
  const tabs = [CONFIG.SHEET_RANCH, CONFIG.SHEET_SYSTEMS, CONFIG.SHEET_ANCESTORS, CONFIG.SHEET_BREED_PARAMS, CONFIG.SHEET_ACTIVE, CONFIG.SHEET_RACES, CONFIG.SHEET_PS5_TPL, CONFIG.SHEET_SCHED_PARAMS, CONFIG.SHEET_FOALS];
  const lines = [
    '\u26A1 版本：' + CONFIG.VERSION + ' (Schema v' + CONFIG.SCHEMA_VERSION + ')',
    '\uD83D\uDD11 API 金鑰：' + (tok ? '\u2705 已設定（' + tok.slice(0, 9) + '...）' : '\u26A0\uFE0F 未設定'),
    '\uD83E\uDE9E Drive 鏡像：' + mirrorDesc,
    '\uD83E\uDDEC Drive 備援主庫：' + (mInfo ? (mInfo.name + ' (' + mInfo.sizeMB + ' MB)') : '改由 GitHub web/data/ .gz 載入'),
    ''
  ];
  tabs.forEach(function(nm) {
    const sh = ss.getSheetByName(nm);
    lines.push((sh ? '\u2705 ' : '\u26A0\uFE0F 缺 ') + nm + (sh ? (' (' + Math.max(0, sh.getLastRow() - 1) + ' 筆 / ' + sh.getLastColumn() + ' 欄)') : ''));
  });
  SpreadsheetApp.getUi().alert('WP10 V5.3 滿血永續版健檢', lines.join('\n'), SpreadsheetApp.getUi().ButtonSet.OK);
}

function syncActiveHorsesByGameYear(gameYearInput) {
  return withDocLock_(function() {
    const yr = parseInt(gameYearInput, 10) || 1972;
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const ranch = readRanchSheet_(ss);
    const actives = readActiveHorsesSheet_(ss);
    const outRow = readScheduleParamsSheet_(ss).find(function(p) { return p.key === 'FUTURE_OUTCROSS_SIRES'; });
    const outSet = new Set();
    if (outRow && outRow.value) {
      String(outRow.value).split(/[,，、\n]+/).forEach(function(it) {
        const c = String(it || '').replace(/[\(（].*$/, '').trim();
        if (c) outSet.add(normKey_(c));
      });
    }
    const actMap = new Map();
    actives.forEach(function(a) { actMap.set(normKey_(a.nameJp) + '_' + (Number(a.birthYear) || 0), a); });
    let added = 0, updated = 0;

    // P0-5 修正：已退役馬停止更新歲數
    actives.forEach(function(a) {
      if (String(a.role || '').indexOf('已退役') >= 0) return;
      if (a.birthYear) { const na = Math.max(2, yr - Number(a.birthYear)); if (na !== a.age) { a.age = na; updated++; } }
    });

    ranch.forEach(function(r) {
      const st = String(r.ranchStatus || '').trim();
      const age = yr - Number(r.birthYear || 0);
      // P0-5 修正：只同步「現役中」或已滿 2~4 歲的「幼駒」，絕不再把「在籍中」繁殖馬誤抓進 05 表！
      const eligible = (st === '現役中') || (st === '幼駒' && age >= 2 && age <= 4);
      if (!eligible) return;

      const nk = normKey_(r.nameJp);
      const isMain = normKey_(r.sireRaw) === normKey_('トキノミノル') || nk.indexOf('アキラ') === 0;
      const isEditMax = String(r.editLocation || '').indexOf('競走馬Edit') >= 0 || r.spGrade === '79' || String(r.note || '').indexOf('魔改') >= 0;
      const isOutcross = outSet.has(nk) || st === '\uD83C\uDF1F未來副系種馬' || String(r.editLocation || '').indexOf('Edit') >= 0 || String(r.note || '').indexOf('異質') >= 0 || String(r.note || '').indexOf('副線') >= 0;
      let role = '\uD83D\uDEE1\uFE0F次等支線';
      if (r.sex === '牝' && (String(r.editLocation || '').indexOf('Edit') >= 0 || String(r.note || '').indexOf('魔改') >= 0)) role = '\uD83D\uDC8E魔改史實母馬';
      else if (r.sex === '牡' && isMain) role = '\uD83D\uDC51主力王牌';
      else if (r.sex === '牡' && isOutcross) role = '\uD83D\uDD25魔改異質種馬';

      const defSp = isEditMax ? '79' : 'A';
      const defSub = isEditMax ? 'S+' : 'A';
      const key = nk + '_' + (Number(r.birthYear) || 0);
      const ex = actMap.get(key);
      if (ex) {
        if (String(ex.role || '').indexOf('已退役') >= 0) return;
        ex.age = Math.max(2, age);
        if (r.spGrade) ex.speedGrade = r.spGrade;
        ['shunpatsu', 'konjo', 'power', 'junan', 'seishin', 'kashikosa', 'kenko', 'turf', 'dirt', 'growth', 'uniqueTrait'].forEach(function(k) { if (r[k]) ex[k] = r[k]; });
        if (r.shun > 0) ex.shun = r.shun;
        if (r.ji > 0) ex.ji = r.ji;
        if (r.sho > 0) ex.sho = r.sho;
        if (r.minDist > 0) ex.minDist = r.minDist;
        if (r.maxDist > 0) ex.maxDist = r.maxDist;
        if (r.region) ex.origin = r.region;
        if (ex.role === '\uD83D\uDEE1\uFE0F次等支線' && role === '\uD83D\uDD25魔改異質種馬') ex.role = role;
        updated++;
      } else {
        const reg = r.region || 'JP';
        const rec = {
          nameJp: r.nameJp, birthYear: Number(r.birthYear) || (yr - 3), age: Math.max(2, age), sex: r.sex || '牡',
          sireRaw: r.sireRaw || '', origin: reg, speedGrade: r.spGrade || defSp,
          shunpatsu: r.shunpatsu || defSub, konjo: r.konjo || defSub, power: r.power || defSub, junan: r.junan || defSub,
          seishin: r.seishin || defSub, kashikosa: r.kashikosa || defSub, kenko: r.kenko || defSub,
          turf: r.turf || '◎', dirt: r.dirt || '△', shun: r.shun || 5, ji: r.ji || 5, sho: r.sho || 4,
          minDist: r.minDist || 1600, maxDist: r.maxDist || 2400, growth: r.growth || (isEditMax ? '早め鍋底' : '早め'),
          role: role, density: age === 2 ? '寬鬆' : '一般', debut2yoApproved: age === 2,
          debut2yoWeek: age === 2 ? (reg === 'JP' ? '6月3週' : '9月2週') : '',
          locked: false, templateId: '', uniqueTrait: r.uniqueTrait || '', g1Wins: 0, schedule: [], note: '由01表(' + yr + '年)自動同步'
        };
        actives.push(rec); actMap.set(key, rec); added++;
      }
    });
    writeActiveHorsesUnlocked_(ss, actives);
    const revA = bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE);
    return { ok: true, msg: '\u2705 依 ' + yr + ' 年同步完成：新增 ' + added + ' 匹、更新 ' + updated + ' 筆（已排除在籍繁殖馬與已退役馬）。', revActive: revA, digests: getHotDigests_(ss), activeHorses: readActiveHorsesSheet_(ss) };
  });
}

function runV51MigrationAndRepair() {
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const allHorses = loadMasterArrayServer_();
    const mMap = new Map();
    allHorses.forEach(function(h) {
      [h.nameJp, h.nameEn].forEach(function(nm) {
        const nk = normKey_(nm); if (!nk) return;
        if (!mMap.has(nk)) mMap.set(nk, []); mMap.get(nk).push(h);
      });
    });

    const ranch = readRanchSheet_(ss);
    let enriched = 0, coatsFilled = 0, notesCleaned = 0, hex79Filled = 0;
    const hexKeys = ['shunpatsu', 'konjo', 'junan', 'seishin', 'kashikosa', 'power', 'kenko'];
    ranch.forEach(function(h) {
      const cleaned = cleanMojibakeText_(h.note);
      if (cleaned !== (h.note || '')) { h.note = cleaned; notesCleaned++; }
      if (String(h.spGrade || '').trim() === '79') {
        let filled = false;
        hexKeys.forEach(function(hk) { if (!String(h[hk] || '').trim()) { h[hk] = 'S+'; filled = true; } });
        if (filled) hex79Filled++;
      }
      const cands = mMap.get(normKey_(h.nameJp)) || [];
      if (!cands.length) return;
      const m = cands.find(function(c) { return c.sex === h.sex && Math.abs((Number(c.birthYear) || 0) - (Number(h.birthYear) || 0)) <= 1; }) || cands[0];
      if (!m) return;
      let ch = false;
      if (!h.sireRaw && m.sireRaw) { h.sireRaw = m.sireRaw; ch = true; }
      if (!h.damRaw && m.damRaw) { h.damRaw = m.damRaw; ch = true; }
      if ((!h.subOutput || Number(h.subOutput) === 0) && Number(m.subOutput) > 0) { h.subOutput = Number(m.subOutput); ch = true; }
      if (Number(h.shun) === 0 && Number(h.ji) === 0 && Number(h.sho) === 0 && (Number(m.shun) > 0 || Number(m.ji) > 0 || Number(m.sho) > 0)) {
        h.shun = Number(m.shun) || 0; h.ji = Number(m.ji) || 0; h.sho = Number(m.sho) || 0; ch = true;
      }
      if (!h.factorsRaw && Array.isArray(m.factors) && m.factors.length) { h.factorsRaw = m.factors.join(' '); ch = true; }
      const normC = normalizeCoatName_(h.coat || m.coat, h.nameJp); if (normC && normC !== (h.coat || '')) { h.coat = normC; coatsFilled++; ch = true; }
      if (!h.turf && m.turf) { h.turf = m.turf; ch = true; }
      if (!h.dirt && m.dirt) { h.dirt = m.dirt; ch = true; }
      if (!h.growth && m.growth) { h.growth = m.growth; ch = true; }
      if (!h.uniqueTrait && m.uniqueTrait) { h.uniqueTrait = m.uniqueTrait; ch = true; }
      if (ch) {
        h.note = String(h.note || '').replace(/\(待GAS一鍵補全主庫剛性基因\)|\(待GAS補全主庫剛性基因\)/g, '(主庫已補全)');
        enriched++;
      }
    });
    writeRanchSheetUnlocked_(ss, ranch);
    const revR = bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH);
    const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH); if (sh01) applyRanchValidations_(sh01);
    const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE); if (sh05) applyActiveHorseValidations_(sh05);

    const systems = readSystemsSheet_(ss);
    let stFixed = 0;
    systems.forEach(function(s) {
      const k1 = normKey_(String(s.jp || '').replace(/系$/, '')), k2 = normKey_(String(s.key || '').replace(/系$/, ''));
      if (SAFE_1968_NON_ST_KEYS.has(k1) || SAFE_1968_NON_ST_KEYS.has(k2)) { if (s.blocked) { s.blocked = false; stFixed++; } return; }
      if ((NATIVE_1968_ST_KEYS.has(k1) || NATIVE_1968_ST_KEYS.has(k2)) && !s.blocked) { s.blocked = true; stFixed++; }
    });
    if (stFixed > 0) writeSystemsSheetUnlocked_(ss, systems);

    const sh03 = ss.getSheetByName(CONFIG.SHEET_ANCESTORS);
    let ancFixed = 0;
    if (sh03 && sh03.getLastRow() >= 2) {
      const rng = sh03.getRange(2, 1, sh03.getLastRow() - 1, Math.max(9, sh03.getLastColumn()));
      const vals = rng.getValues();
      for (let i = 0; i < vals.length; i++) {
        const cw = CORRECT_1968_SHIFT_MAP[normKey_(vals[i][0])] || CORRECT_1968_SHIFT_MAP[normKey_(vals[i][1])];
        if (cw && String(vals[i][8] || '').trim() !== cw) { vals[i][8] = cw; ancFixed++; }
      }
      if (ancFixed > 0) rng.setValues(vals);
    }

    const sh08 = ss.getSheetByName(CONFIG.SHEET_SCHED_PARAMS);
    let p08Added = 0;
    if (sh08) {
      const keys = new Set(readScheduleParamsSheet_(ss).map(function(p) { return p.key; }));
      [
        ['始祖系統目標', 'ANCESTOR_REGION_SIRE_TARGET', 5, '始祖條件③：直屬不昇親分支三洲(JP/EU/US)各自現役種馬達標數(預設5)'],
        ['始祖系統目標', 'ANCESTOR_FOUNDER_NAME', 'トキノミノル', '自家始祖種牡馬名稱（自動計算後代 1代/2代/3代 與主線命名）'],
        ['命名規則', 'RANCH_PREFIX_MAIN', 'アキラ', '自家主線冠名（預設 アキラ；格式 アキラ父前2ー母前2）'],
        ['牧場容量上限', 'BROOD_CAP_JP', 25, '日本牧場繁殖母馬格數上限（實機最多 25 格）'],
        ['牧場容量上限', 'BROOD_CAP_US', 15, '美國牧場繁殖母馬格數上限（實機最多 15 格）'],
        ['牧場容量上限', 'BROOD_CAP_EU', 15, '歐洲牧場繁殖母馬格數上限（實機最多 15 格）'],
        ['封殺防線', 'BANNED_HISTORICAL_HORSES', 'ノーザンテースト(1971)', '已封殺史實馬清單（逗號分隔），圖譜自動遞迴屏蔽全子孫退出選妃池'],
        ['選妃預設', 'ESTIMATE_KIJUN_KOUBAI', false, 'TRUE時預設開啟基準交配(預估+2)；FALSE維持保守實機估算']
      ].forEach(function(r) { if (!keys.has(r[1])) { sh08.appendRow(r); p08Added++; } });
    }

    return {
      ok: true, revRanch: revR, digests: getHotDigests_(ss),
      msg: '\u2705 V5.3 一鍵修補完成！01表補全 ' + enriched + ' 匹（毛色 ' + coatsFilled + '、SP=79補全S+ ' + hex79Filled + ' 匹、清亂碼 ' + notesCleaned + '）、02表ST ' + stFixed + '、03表轉性 ' + ancFixed + '、08表新增 ' + p08Added + ' 參數。',
      ranch: readRanchSheet_(ss), systems: readSystemsSheet_(ss), ancestors: readAncestorsSheet_(ss), scheduleParams: readScheduleParamsSheet_(ss)
    };
  });
}

function apiRenameHorseCascade_(p) {
  const oldName = String((p && p.oldName) || '').trim();
  const newName = String((p && p.newName) || '').trim();
  const birthYear = Number((p && p.birthYear) || 0);
  const newRegion = (p && (p.region === 'US' || p.region === 'EU' || p.region === 'JP')) ? p.region : '';
  const promoteActive = Boolean(p && p.promoteToActive);
  const gameYear = Number((p && p.gameYear) || 1972);
  if (!oldName || !newName) return { ok: false, error: '缺少原馬名或新馬名' };
  return withDocLock_(function() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const oldK = normKey_(oldName);
    let updatedRefs = 0;
    let targetRanch = null;
    const sh01 = ss.getSheetByName(CONFIG.SHEET_RANCH);
    if (sh01 && sh01.getLastRow() >= 2) {
      const list01 = readRanchSheet_(ss);
      let dirty01 = false;
      list01.forEach(function(h) {
        if (normKey_(h.nameJp) === oldK && (!birthYear || Number(h.birthYear) === birthYear)) {
          h.nameJp = newName;
          if (newRegion) h.region = newRegion;
          if (promoteActive && (h.ranchStatus === '幼駒' || h.ranchStatus === '待買清單')) h.ranchStatus = '現役中';
          if (oldName !== newName && String(h.note || '').indexOf('[幼名:') < 0) h.note = ((h.note || '') + ' [幼名:' + oldName + ']').trim();
          targetRanch = h; dirty01 = true;
        }
        if (normKey_(h.sireRaw) === oldK) { h.sireRaw = newName; updatedRefs++; dirty01 = true; }
        if (normKey_(h.damRaw) === oldK) { h.damRaw = newName; updatedRefs++; dirty01 = true; }
      });
      if (dirty01) writeRanchSheetUnlocked_(ss, list01);
    }
    const sh05 = ss.getSheetByName(CONFIG.SHEET_ACTIVE);
    if (sh05) {
      const list05 = readActiveHorsesSheet_(ss);
      let dirty05 = false, found05 = false;
      list05.forEach(function(a) {
        if (normKey_(a.nameJp) === oldK && (!birthYear || Number(a.birthYear) === birthYear)) {
          a.nameJp = newName; if (newRegion) a.origin = newRegion; found05 = true; dirty05 = true;
        }
        if (normKey_(a.sireRaw) === oldK) { a.sireRaw = newName; updatedRefs++; dirty05 = true; }
      });
      if (promoteActive && !found05 && targetRanch) {
        const age = Math.max(2, gameYear - Number(targetRanch.birthYear || gameYear - 2));
        const isEdit = String(targetRanch.editLocation || '').indexOf('Edit') >= 0 || targetRanch.spGrade === '79';
        const defSub = isEdit ? 'S+' : 'A';
        list05.push({
          nameJp: newName, birthYear: Number(targetRanch.birthYear) || (gameYear - 2), age: age,
          sex: targetRanch.sex || '牡', sireRaw: targetRanch.sireRaw || '', origin: newRegion || targetRanch.region || 'JP',
          speedGrade: targetRanch.spGrade || (isEdit ? '79' : 'A'),
          shunpatsu: targetRanch.shunpatsu || defSub, konjo: targetRanch.konjo || defSub, power: targetRanch.power || defSub,
          junan: targetRanch.junan || defSub, seishin: targetRanch.seishin || defSub, kashikosa: targetRanch.kashikosa || defSub, kenko: targetRanch.kenko || defSub,
          turf: targetRanch.turf || '◎', dirt: targetRanch.dirt || '△', shun: targetRanch.shun || 5, ji: targetRanch.ji || 5, sho: targetRanch.sho || 4,
          minDist: targetRanch.minDist || 1600, maxDist: targetRanch.maxDist || 2400, growth: targetRanch.growth || '早め',
          role: targetRanch.sex === '牡' ? '\uD83D\uDC51主力王牌' : '\uD83D\uDEE1\uFE0F次等支線',
          density: age === 2 ? '寬鬆' : '一般', debut2yoApproved: age === 2,
          debut2yoWeek: (newRegion || targetRanch.region || 'JP') === 'JP' ? '6月3週' : '9月2週',
          locked: false, templateId: '', uniqueTrait: targetRanch.uniqueTrait || '', g1Wins: 0, schedule: [],
          note: '2歲入廄定名轉入 [幼名:' + oldName + ']'
        });
        dirty05 = true;
      }
      if (dirty05) writeActiveHorsesUnlocked_(ss, list05);
    }
    const sh09 = ss.getSheetByName(CONFIG.SHEET_FOALS);
    if (sh09 && sh09.getLastRow() >= 2) {
      const m = getFoalsColMap_(sh09);
      const rng = sh09.getRange(2, 1, sh09.getLastRow() - 1, sh09.getLastColumn());
      const vals = rng.getValues();
      let dirty09 = false;
      for (let i = 0; i < vals.length; i++) {
        if (m.cName >= 0 && normKey_(vals[i][m.cName]) === oldK && (!birthYear || Number(vals[i][m.cYear]) === birthYear)) { vals[i][m.cName] = newName; dirty09 = true; }
        if (m.cSire >= 0 && normKey_(vals[i][m.cSire]) === oldK) { vals[i][m.cSire] = newName; updatedRefs++; dirty09 = true; }
        if (m.cDam >= 0 && normKey_(vals[i][m.cDam]) === oldK) { vals[i][m.cDam] = newName; updatedRefs++; dirty09 = true; }
      }
      if (dirty09) rng.setValues(vals);
    }
    const revR = bumpRevisionToken_(ss, CONFIG.PROP_REV_RANCH, CONFIG.SHEET_RANCH);
    const revA = bumpRevisionToken_(ss, CONFIG.PROP_REV_ACTIVE, CONFIG.SHEET_ACTIVE);
    return {
      ok: true, oldName: oldName, newName: newName, updatedRefs: updatedRefs,
      revRanch: revR, revActive: revA, digests: getHotDigests_(ss),
      ranch: readRanchSheet_(ss), activeHorses: readActiveHorsesSheet_(ss), foals: readFoalsSheet_(ss)
    };
  });
}

function apiSaveCustomCsv_(filename, csvString) {
  const safeName = String(filename || 'WP10_Export.csv').replace(/[\\/:*?"<>|]/g, '_');
  const folder = getParentFolder_();
  const it = folder.getFilesByName(safeName);
  const file = it.hasNext() ? it.next().setContent(csvString) : folder.createFile(safeName, csvString, MimeType.CSV);
  return { ok: true, name: file.getName(), url: file.getUrl() };
}

function repairWP10SACsv() {
  const allHorses = loadMasterArrayServer_();
  if (!allHorses.length) throw new Error('Drive 找不到主庫檔');
  const esc = function(v) { return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"'; };
  const sa = allHorses.filter(function(h) { return h.tier === 'S' || h.tier === 'A'; });
  const rows = [['ID', '剛性分級', '日文馬名', '英文馬名', '生年', '性別', '毛色', '仔出', '瞬', '持', '消', '因子', '父馬名', '母馬名'].join(',')];
  sa.forEach(function(h) {
    rows.push([h.id || '', h.tier || '', esc(h.nameJp), esc(h.nameEn), h.birthYear || '', h.sex || '', esc(h.coat), h.subOutput || 0, h.shun || 0, h.ji || 0, h.sho || 0, esc(Array.isArray(h.factors) ? h.factors.join(' ') : ''), esc(h.sireRaw), esc(h.damRaw)].join(','));
  });
  apiSaveCustomCsv_(CONFIG.SA_CSV_NAME, '\uFEFF' + rows.join('\n'));
  const msg = '\u2705 V5.3 S+A CSV 重建完成！共 ' + sa.length + ' 筆。';
  try { SpreadsheetApp.getUi().alert(msg); } catch (ignore) {}
  return { ok: true, msg: msg };
}

function applyRanchValidations_(sh) {
  const maxRows = Math.max(180, sh.getLastRow() + 40);
  const mk = function(list) { return SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(true).build(); };
  const grades = ['S+', 'S', 'A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'E+', 'E', 'F+', 'F', 'G+', 'G'];
  const spList = ['79', '78', '75', '70', '65'].concat(grades);
  sh.getRange(2, 3, maxRows, 1).setDataValidation(mk(['牡', '牝']));
  sh.getRange(2, 12, maxRows, 1).setDataValidation(mk(['無', 'S+', 'S', 'A+', 'A', 'B']));
  sh.getRange(2, 16, maxRows, 1).setDataValidation(mk(['幼駒', '現役中', '在籍中', '待買清單', '\uD83C\uDF1F未來副系種馬', '舊檔封存', '已退役售出']));
  sh.getRange(2, 17, maxRows, 1).setDataValidation(mk(['自家架空', '競走馬Edit', '繁殖牝馬Edit', '史實無改']));
  sh.getRange(2, 19, maxRows, 1).setDataValidation(mk(['無', '名種牡馬', '大種牡馬', '世界種牡馬']));
  sh.getRange(2, 21, maxRows, 1).setDataValidation(mk(['Lv0', 'Lv1', 'Lv2', 'Lv3', '10傑Lv3(+6)']));
  sh.getRange(2, 24, maxRows, 1).setDataValidation(mk(spList));
  sh.getRange(2, 25, maxRows, 7).setDataValidation(mk(grades));
  sh.getRange(2, 32, maxRows, 2).setDataValidation(mk(['◎', '○', '▲', '△', '×']));
  sh.getRange(2, 36, maxRows, 1).setDataValidation(mk(['早熟', '早め', '普通', '遅め', '晩成', '覚醒', '早熟鍋底', '早め鍋底', '普通鍋底', '遅め鍋底', '晩成鍋底', '覚醒鍋底']));
  sh.getRange(2, 37, maxRows, 1).setDataValidation(mk(['大人', '普通', '荒', '激']));
  sh.getRange(2, 38, maxRows, 1).setDataValidation(mk(['大逃', '逃', '先', '差', '追', '自在']));
  sh.getRange(2, 39, maxRows, 1).setDataValidation(mk(['JP', 'EU', 'US']));
  sh.getRange(2, 41, maxRows, 1).setDataValidation(mk(['白毛', '尾花栗毛', '尾花栃栗毛', '芦毛', '青毛', '青鹿毛', '黒鹿毛', '鹿毛', '栗毛', '栃栗毛']));
}

function applyActiveHorseValidations_(sh) {
  const grades = ['S+', 'S', 'A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'E+', 'E', 'F+', 'F', 'G+', 'G'];
  const spList = ['79', '78', '75', '70', '65'].concat(grades);
  const mk = function(list) { return SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(true).build(); };
  const ruleBool = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  sh.getRange(2, 6, 100, 1).setDataValidation(mk(['JP', 'US', 'EU']));
  sh.getRange(2, 7, 100, 1).setDataValidation(mk(spList));
  sh.getRange(2, 8, 100, 7).setDataValidation(mk(grades));
  sh.getRange(2, 15, 100, 2).setDataValidation(mk(['◎', '○', '▲', '△', '×']));
  sh.getRange(2, 22, 100, 1).setDataValidation(mk(['早熟', '早め', '普通', '遅め', '晩成', '覚醒', '早熟鍋底', '早め鍋底', '普通鍋底', '遅め鍋底', '晩成鍋底', '覚醒鍋底']));
  sh.getRange(2, 23, 100, 1).setDataValidation(mk(['\uD83D\uDC51主力王牌', '\uD83D\uDD25魔改異質種馬', '\uD83D\uDC8E魔改史實母馬', '\uD83D\uDEE1\uFE0F次等支線', '\uD83D\uDCB0賺錢提款', '\uD83C\uDF31育成養生', '\uD83C\uDF93已退役']));
  sh.getRange(2, 24, 100, 1).setDataValidation(mk(['最密集', '一般', '寬鬆']));
  sh.getRange(2, 25, 100, 1).setDataValidation(ruleBool);
  sh.getRange(2, 27, 100, 1).setDataValidation(ruleBool);
}
