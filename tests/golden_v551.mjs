/**
 * WP10 2026 V5.5-B — 新增 8 組頂部常駐、選配 3 模式、查馬百科與 PS5 絞り込み面板回歸測試 (V551-01 ~ V551-08)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createDefaultPs5Filter, resetPs5Filter, countActivePs5Filters,
  matchHorsePs5Filter, matchBreedResPs5Filter
} from '../web/js/ui_filter_panel.js';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';
import { calcBreedingWithSimDelta } from '../web/js/engine_breeding.js';
import { buildMasterOffspringIndex, extractSortFieldValue } from '../web/js/engine_filter_sort.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;

export function runV551Tests(test, MOCK_CTX) {
  test('V551-01 V5.5-B 全異動檔體積紅線、零BOM/Mojibake、SW/HTML/Manifest V5.5.0 契約', () => {
    const caps = [
      ['web/index.html', 38912], ['web/sw.js', 38912], ['web/css/app.css', 30720],
      ['web/js/api.js', 38912], ['web/js/engine_breeding.js', 38912], ['web/js/engine_filter_sort.js', 38912],
      ['web/js/ui_filter_panel.js', 38912], ['web/js/ui_ranch_army.js', 38912],
      ['web/js/ui_ranch.js', 38912], ['web/js/ui_encyclopedia.js', 38912], ['tests/golden_v551.mjs', 45000]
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
    assert.ok(idx.includes('V5.5.0') && idx.includes('btnYearPrev') && idx.includes('btnYearNext') && idx.includes('選配引擎'));
    assert.ok(idx.includes('./js/ui_filter_panel.js') && idx.includes('./js/ui_ranch_army.js'));
    assert.ok(sw.includes('wp10-v550-') && sw.includes('./js/ui_filter_panel.js') && sw.includes('./js/ui_ranch_army.js'));
  });

  test('V551-02 頂部常駐 ◀ 1972 ▶ 切年與 3月前/4月後 移出抽屜 ＋ 精準統計膠囊', () => {
    const idx = fs.readFileSync('web/index.html', 'utf8');
    const topQuickPos = idx.indexOf('class="top-quick"');
    const drawerPos = idx.indexOf('id="topDrawer"');
    const winPos = idx.indexOf('id="globalWindow"');
    assert.ok(topQuickPos > 0 && winPos > topQuickPos && winPos < drawerPos, 'globalWindow must be in top-quick, OUTSIDE topDrawer');
    const api = fs.readFileSync('web/js/api.js', 'utf8');
    assert.ok(api.includes('btnYearPrev') && api.includes('btnYearNext') && api.includes('在籍${own}｜待買${wsh}'));
  });

  test('V551-03 PS5 絞り込み面板過濾契約（性別雙勾選、-1歲、瞬消持≥22、因子>1、馬場/距離、零細、祖先後代）', () => {
    const g = buildGraphIndex(MOCK_CTX, true);
    const offIdx = buildMasterOffspringIndex(MOCK_CTX.master);
    const f = createDefaultPs5Filter();
    const h = { nameJp: '測試神胚', birthYear: 1973, sex: '牝', sireRaw: 'ヒンドスタン', subOutput: 9, shun: 8, ji: 8, sho: 7, turf: '◎', dirt: '×', minDist: 1600, maxDist: 2400, uniqueTrait: '[固]名牝', factors: ['スピ', '根性'] };
    const ctxObj = { graph: g, offspringIdx: offIdx, localMarks: {}, gameYear: 1972, editWindow: 'AFTER_APR', appCtx: MOCK_CTX };

    f.sexM = false; f.sexF = true; f.ageChips.add('-1'); f.minKodashi = 8; f.minFit3 = 22;
    f.onlyUnique = true; f.factorMin = '2+'; f.tracks.add('芝◎ダ×'); f.dists.add('クラシック');
    f.ancTarget = 'ヒンドスタン'; f.ancMode = 'sire';
    assert.equal(matchHorsePs5Filter(h, f, ctxObj), true);
    assert.equal(extractSortFieldValue(h, 'factor_cnt', {}), 2);
    assert.ok(countActivePs5Filters(f, false) >= 8);

    f.sexF = false;
    assert.equal(matchHorsePs5Filter(h, f, ctxObj), false, 'Unchecking 牝 must exclude mare');
    resetPs5Filter(f);
    assert.equal(countActivePs5Filters(f, false), 0);
  });

  test('V551-04 PS5 選配結果過濾 ＋ What-If 模擬確立精確差值明細 (deltaItems)', () => {
    const f = createDefaultPs5Filter();
    const mockRes = { explosion: 26, nicksTier: 'FOURTH', inbredPct: 18.75, has3x4: false, has4x3: false, has4x4x4: true, hasFullSiblingInbreed: false, inbredDanger: 2 };
    f.expBands.add('22-28'); f.nicksTiers.add('FOURTH'); f.inbModes.add('4x4x4'); f.maxDanger = '2';
    assert.equal(matchBreedResPs5Filter(mockRes, f), true);
    f.maxDanger = '0';
    assert.equal(matchBreedResPs5Filter(mockRes, f), false);

    const haloDam = { nameJp: 'グッバイヘイロー', birthYear: 1985, sex: '牝', sireRaw: 'ヘイロー', damRaw: 'Pound Foolish', subOutput: 8, region: 'JP' };
    const pack = calcBreedingWithSimDelta(MOCK_CTX.ranch[0], haloDam, { simEstablishedSires: ['ヘイロー'] }, MOCK_CTX);
    assert.ok(pack.deltaExplosion >= 5 && pack.simExplosion > pack.baseExplosion);
    assert.ok(Array.isArray(pack.deltaItems) && pack.deltaItems.some((x) => x.includes('母父◎')));
  });

  test('V551-05 選配引擎 3 模式（1公選母/1母選公/軍團選種馬）＋ 年度指派板 ＋ 移除含封存與毛色優先', () => {
    const ur = fs.readFileSync('web/js/ui_ranch.js', 'utf8');
    const arm = fs.readFileSync('web/js/ui_ranch_army.js', 'utf8');
    assert.ok(ur.includes('sire2dam') && ur.includes('dam2sire') && ur.includes('army') && ur.includes('renderArmyModePanel('));
    assert.ok(ur.includes('brAssignBar') && ur.includes('鎖定今年配這對') && ur.includes('sim-delta-line') && ur.includes('brLoadMore'));
    assert.ok(!ur.includes('brIncArch') && !ur.includes('brPrefCoat') && !ur.includes('毛色優先'));
    assert.ok(arm.includes('evaluateArmySires(') && arm.includes('史實入種馬庫'));
  });

  test('V551-06 查馬百科：預設當年+-1歲、無護符徽章與無護符篩選、隱藏已在籍/待買、雙向移出與+80載入更多', () => {
    const en = fs.readFileSync('web/js/ui_encyclopedia.js', 'utf8');
    assert.ok(en.includes('syncDefaultYearToGame') && en.includes('enHideOwn') && en.includes('en-unwish') && en.includes('enLoadMore'));
    assert.ok(en.includes('formatParentName(') && en.includes('renderSort3BarHtml(') && en.includes('renderPs5PanelHtml('));
    assert.ok(!en.includes('AMULET_CHIPS') && !en.includes('護符') && !en.includes('h.amulet'));
  });

  test('V551-07 去蕪存菁與4大核心模組守門：無評価/種付け料/株/護符/早熟晚成，必含三合一目標+世代分流+入種馬庫+模擬確立', () => {
    const fp = fs.readFileSync('web/js/ui_filter_panel.js', 'utf8');
    assert.ok(!fp.includes('種付け料') && !fp.includes('本株あり') && !fp.includes('余勢株') && !fp.includes('護符') && !fp.includes('早熟') && !fp.includes('晩成'));
    assert.ok(fp.includes('ps5-anc-quick') && fp.includes('ps5-sys-quick') && fp.includes('ps5-ancinp'));
    assert.ok(fp.includes('直仔/直女') && fp.includes('母父直孫') && fp.includes('3代內全後代'));
    assert.ok(fp.includes('史實必入種馬庫') && fp.includes('含可Edit自推種馬') && fp.includes('🔮模擬確立') && fp.includes('因子 > 1'));
  });

  test('V551-08 5級印記與2-3匹並排PK比較完整接線於選配引擎與查馬百科', () => {
    const fp = fs.readFileSync('web/js/ui_filter_panel.js', 'utf8');
    const ur = fs.readFileSync('web/js/ui_ranch.js', 'utf8');
    const en = fs.readFileSync('web/js/ui_encyclopedia.js', 'utf8');
    assert.ok(fp.includes('openCompareModal') && fp.includes('batchSetHorseMark') && fp.includes('★'));
    assert.ok(ur.includes('renderMarkBarHtml(') && ur.includes('openCompareModal('));
    assert.ok(en.includes('renderMarkBarHtml(') && en.includes('openCompareModal('));
  });
}
