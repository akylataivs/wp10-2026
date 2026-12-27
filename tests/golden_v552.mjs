/**
 * WP10 2026 V5.5-C — 新增 8 組我的牧場大瘦身、指揮中心、排程與系統管理回歸測試 (V552-01 ~ V552-08)
 * 總計：102 組 + 本檔 8 組 = 110 組 (命中 deploy_pages.yml 110-Group)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { calcBreedingV51 } from '../web/js/engine_breeding.js';
import {
  calcBroodmareRetireCountdown, findFutureHistoricalOffspring, buildMasterOffspringIndex
} from '../web/js/engine_filter_sort.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;

export function runV552Tests(test, MOCK_CTX) {
  test('V552-01 V5.5-C 全異動檔體積紅線、零BOM/Mojibake 與 SW/HTML 掛載 ui_my_ranch_sub.js', () => {
    const caps = [
      ['web/js/ui_my_ranch.js', 38912],
      ['web/js/ui_my_ranch_sub.js', 38912],
      ['web/js/ui_commander.js', 38912],
      ['web/js/ui_schedule.js', 38912],
      ['web/js/ui_admin.js', 38912],
      ['web/css/app.css', 30720],
      ['web/index.html', 38912],
      ['web/sw.js', 38912],
      ['tests/golden_v552.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p} exceeds cap: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF'), `BOM in ${p}`);
      assert.ok(!MOJI_RE.test(raw), `Mojibake in ${p}`);
    });
    const idx = fs.readFileSync('web/index.html', 'utf8');
    const sw = fs.readFileSync('web/sw.js', 'utf8');
    assert.ok(idx.includes('./js/ui_my_ranch_sub.js') && sw.includes('./js/ui_my_ranch_sub.js'));
  });

  test('V552-02 我的牧場 6 乾淨子分頁（移除封存頁、09幼駒觀察獨立子分頁）＋ 全分類 🗑️刪 ＋ 多重排序與印記', () => {
    const mr = fs.readFileSync('web/js/ui_my_ranch.js', 'utf8');
    const sub = fs.readFileSync('web/js/ui_my_ranch_sub.js', 'utf8');
    assert.ok(mr.includes("'foals01'") && mr.includes("'foals09'") && mr.includes("'wish'") && !mr.includes("'archived'"));
    assert.ok(mr.includes('mr-del-01') && mr.includes('mr-del-act') && sub.includes('mr-del-01') && sub.includes('mr-del09'));
    assert.ok(mr.includes('renderSort3BarHtml(') && mr.includes('renderMarkBarHtml(') && mr.includes('mrSexM') && mr.includes('mrSexF'));
    assert.ok(mr.includes('formatParentName(') && sub.includes('formatParentName('));
  });

  test('V552-03 繁殖母馬高齡換血倒數（免疫異常繁退年）＋ ⚠️未來有史實產駒防誤殺紅標', () => {
    const cdWarn = calcBroodmareRetireCountdown({ birthYear: 1957, retireBreedYear: 1975 }, 1972);
    assert.equal(cdWarn.age, 15);
    assert.equal(cdWarn.yearsLeft, 3);
    assert.equal(cdWarn.level, 'warn');

    const cdBadRb = calcBroodmareRetireCountdown({ birthYear: 1963, retireBreedYear: 2012 }, 1972);
    assert.equal(cdBadRb.isEstimated, true, '49yo abnormal retireBreedYear must be ignored');
    assert.equal(cdBadRb.retireYear, 1985);

    const offIdx = buildMasterOffspringIndex([
      { id: 1, nameJp: '未來名馬', birthYear: 1979, sex: '牡', damRaw: '測試名母', sources: ['日本馬'] }
    ]);
    const fut = findFutureHistoricalOffspring({ nameJp: '測試名母', birthYear: 1970, sex: '牝' }, offIdx, 1972);
    assert.equal(fut.length, 1);

    const mr = fs.readFileSync('web/js/ui_my_ranch.js', 'utf8');
    assert.ok(mr.includes('calcBroodmareRetireCountdown(') && mr.includes('findFutureHistoricalOffspring(') && mr.includes('防ロスト'));
  });

  test('V552-04 待買清單急迫度分群 ＋ 批次刪除/批次打印記 ＋ 📋PS5 Edit 照抄模式', () => {
    const sub = fs.readFileSync('web/js/ui_my_ranch_sub.js', 'utf8');
    assert.ok(sub.includes('EDIT_NOW') && sub.includes('BUY_NOW') && sub.includes('FUTURE'));
    assert.ok(sub.includes('batchDeleteRanchHorses') && sub.includes('batchSetHorseMark'));
    assert.ok(sub.includes('PS5 Edit 照抄模式') && sub.includes('ps5-copy-chk') && sub.includes('compareGojuon'));
  });

  test('V552-05 09幼駒觀察獨立子分頁：0歲/1歲分區 ＋ 明年 19 槽 4牡+4牝 缺口提示 ＋ 直接刪按鈕', () => {
    const sub = fs.readFileSync('web/js/ui_my_ranch_sub.js', 'utf8');
    assert.ok(sub.includes('0 歲當年胎') && sub.includes('1 歲入廄決選') && sub.includes('明年 19 槽 2 歲梯隊缺口提示'));
    assert.ok(sub.includes('mr-del09') && sub.includes('deleteFoal'));
  });

  test('V552-06 指揮中心：移除雞肋 Edit 施工檢核單，改為 4 張年度紅字行動卡直跳我的牧場子分頁', () => {
    const cm = fs.readFileSync('web/js/ui_commander.js', 'utf8');
    assert.ok(!cm.includes('Edit 施工檢核單') && !cm.includes('wp10_edit_chk_'));
    assert.ok(cm.includes('cmdJumpEdit') && cm.includes('cmdJumpBuy') && cm.includes('cmdJumpFoal') && cm.includes('cmdJumpAged'));
    assert.ok(cm.includes('APP.pendingMyRanchCat') && cm.includes('classifyPurchaseWindow('));
  });

  test('V552-07 19槽排程：接上 5 級印記與印記排序 ＋ 切年年齡錯位提醒與一鍵同步現役', () => {
    const sc = fs.readFileSync('web/js/ui_schedule.js', 'utf8');
    assert.ok(sc.includes('renderMarkBarHtml(') && sc.includes('MARK_RANK') && sc.includes('ageMismatchList') && sc.includes('scSyncAgeBtn'));
  });

  test('V552-08 系統管理：預設 02 系統表(補 US%/EU% 與即時搜尋)、刪重複 09 頁、🔎一鍵異常掃描與 📦舊封存抽屜', () => {
    const ad = fs.readFileSync('web/js/ui_admin.js', 'utf8');
    assert.ok(ad.includes("sub: 'systems'") && !ad.includes("data-as=\"foals\"") && !ad.includes('09_幼駒觀察庫'));
    assert.ok(ad.includes('class="s-eu"') && ad.includes('class="s-us"') && ad.includes('EU%') && ad.includes('US%'));
    assert.ok(ad.includes('scanPedigreeAnomalies(') && ad.includes('adScanPed') && ad.includes('adCopyScan'));
    assert.ok(ad.includes('舊封存紀錄檢視') && ad.includes('adPurgeArch') && ad.includes('batchDeleteRanchHorses'));
  });

  test('V552-09 修復ヘイロー等種馬因3代祖母含ST(Blandford)導致「排除ST黑名單」全滅 0 匹之回歸守門', () => {
    const ctx = Object.assign({}, MOCK_CTX, {
      systems: [
        ...MOCK_CTX.systems,
        { jp: 'ブランドフォード', key: 'Blandford', kind: '親', parentJp: '', sysType: 'ST', status: '確立', worldPct: 2.0, blocked: true }
      ],
      extAncestors: [
        { id: 'X701', nameJp: 'Almahmoud', birthYear: 1947, sex: '牝', sireRaw: 'ブランドフォード', sources: ['外部祖先'] }
      ],
      master: [
        ...MOCK_CTX.master,
        { id: 9980, nameJp: 'Cosmah', birthYear: 1953, sex: '牝', sireRaw: 'Cosmic Bomb', damRaw: 'Almahmoud', damId: 'X701', sources: ['繁殖史實馬'] },
        { id: 9981, nameJp: 'HaloTest', birthYear: 1969, sex: '牡', sireRaw: 'ターントゥ', damRaw: 'Cosmah', damId: 9980, sources: ['海外馬'] }
      ]
    });
    const safeDam = { nameJp: '安全SP母馬', birthYear: 1975, sex: '牝', sireRaw: 'ナスルーラ', damRaw: '無關母', subOutput: 8 };
    const stDam = { nameJp: '真ST父系母馬', birthYear: 1975, sex: '牝', sireRaw: 'リボー', damRaw: '無關母', subOutput: 8 };

    const rSafe = calcBreedingV51(ctx.master.find((x) => x.id === 9981), safeDam, {}, ctx);
    assert.equal(rSafe.gen3HasST, true, 'Halo mm=Almahmoud->Blandford ST should be tracked in gen3HasST');
    assert.equal(rSafe.hasBlockedST, false, 'Sire 3rd-gen ST ancestor MUST NOT falsely mark safe dam as hasBlockedST');
    assert.equal(rSafe.sireHasBlockedST, false, 'Halo sire line (Turn-to) is not ST');

    const rSt = calcBreedingV51(ctx.master.find((x) => x.id === 9981), stDam, {}, ctx);
    assert.equal(rSt.hasBlockedST, true, 'Mare whose own sire line is Ribot ST MUST still be flagged hasBlockedST');
  });
}
