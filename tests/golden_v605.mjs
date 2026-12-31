// WP10 2026 V6.0.5 Golden Regression Tests — 全站精準入庫年區間篩選（方案B常駐＋共用PS5面板3鍵快選）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as EFS from '../web/js/engine_filter_sort.js';
import * as FP from '../web/js/ui_filter_panel.js';
import * as MX from '../web/js/engine_matrix.js';
import * as MV from '../web/js/engine_matrix_view.js';
import * as AI from '../web/js/engine_ai_pack.js';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtx605 = (gy = 1968, ew = 'BEFORE_APR') => ({
  preset: 'presetA', gameYear: gy, editWindow: ew, langMode: 'ps5', editFlowMode: true,
  systems: [
    { jp: 'ヒンドスタン', key: 'Hindostan', kind: '子', parentJp: 'ボワルセル', sysType: '無', status: '確立', worldPct: 1.5, blocked: false },
    { jp: 'ネアルコ', key: 'Nearco', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 5.0, blocked: false },
    { jp: 'ザテトラーク', key: 'The Tetrarch', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立', worldPct: 0.6, blocked: false }
  ],
  ranch: [
    { nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', ranchStatus: '在籍中', region: 'JP', subOutput: 8, note: '[角:王牌]', sireRaw: 'セフト' },
    { nameJp: 'タイホープ', birthYear: 1961, sex: '牝', ranchStatus: '在籍中', region: 'JP', subOutput: 7, sireRaw: 'ヒンドスタン' }
  ],
  master: [
    { id: 1, nameJp: 'オカメ', birthYear: 1958, sex: '牝', birthCountry: '日本', subOutput: 8, retireRaceYear: 1962, retireBreedYear: 1980, sources: ['繁殖史實馬'], sireRaw: 'ヒンドスタン' },
    { id: 2, nameJp: 'レディウエスト', birthYear: 1959, sex: '牝', birthCountry: '日本', subOutput: 7, retireRaceYear: 1964, retireBreedYear: 1981, sources: ['繁殖史實馬'], sireRaw: 'ネアルコ' },
    { id: 3, nameJp: 'タイホープ', birthYear: 1961, sex: '牝', birthCountry: '日本', subOutput: 7, retireRaceYear: 1965, retireBreedYear: 1983, sources: ['繁殖史實馬'], sireRaw: 'ヒンドスタン' },
    { id: 4, nameJp: '今年新入庫馬', birthYear: 1963, sex: '牝', birthCountry: '日本', speed: 70, subOutput: 8, retireRaceYear: 1967, retireBreedYear: 1985, sources: ['日本馬'], sireRaw: 'ネアルコ' },
    { id: 5, nameJp: '未來入庫馬70', birthYear: 1965, sex: '牝', birthCountry: '日本', speed: 70, subOutput: 8, retireRaceYear: 1969, retireBreedYear: 1987, sources: ['日本馬'], sireRaw: 'ネアルコ' },
    { id: 6, nameJp: '無競退年馬62', birthYear: 1962, sex: '牝', birthCountry: '米国', speed: 68, subOutput: 8, sources: ['海外馬'], sireRaw: 'ネアルコ' },
    { id: 7, nameJp: '髒競退年馬61', birthYear: 1961, sex: '牝', birthCountry: '日本', speed: 68, subOutput: 8, retireRaceYear: 1962, sources: ['日本馬'], sireRaw: 'ネアルコ' }
  ],
  activeHorses: [], foals: [], races: [], schedParams: []
});

export function runV605Tests(test) {
  test('V605-01 體積紅線、零BOM/Mojibake/PII 與純引擎 Zero-DOM 契約', () => {
    const caps = [
      ['web/js/engine_filter_sort.js', 38912],
      ['web/js/ui_filter_panel.js', 38912],
      ['web/js/engine_matrix.js', 38912],
      ['web/js/engine_matrix_presets.js', 38912],
      ['web/js/engine_matrix_view.js', 38912],
      ['web/js/ui_ai_drawer.js', 38912],
      ['web/js/ui_ranch.js', 38912],
      ['web/js/ui_ranch_army.js', 38912],
      ['web/js/ui_encyclopedia.js', 38912],
      ['web/js/ui_my_ranch.js', 38912],
      ['tests/golden_v605.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p} exceeds cap: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), `encoding/PII fail: ${p}`);
    });
    ['web/js/engine_filter_sort.js', 'web/js/engine_matrix.js', 'web/js/engine_matrix_presets.js', 'web/js/engine_matrix_view.js'].forEach((p) => {
      assert.ok(!/\b(document|window)\./.test(fs.readFileSync(p, 'utf8')), `Zero-DOM violated in ${p}`);
    });
  });

  test('V605-02 精準入庫年算法：只認有效競退年+1，絕不混入生年+4粗估，並支援牧場馬回查主庫', () => {
    const ctx = mkCtx605(1968);
    assert.equal(EFS.getExactIntakeYear(ctx.master[0]), 1963);
    assert.equal(EFS.getExactIntakeYear(ctx.master[1]), 1965);
    assert.equal(EFS.getExactIntakeYear(ctx.master[2]), 1966);
    assert.equal(EFS.getExactIntakeYear(ctx.master[5]), null, '無競退年必須回傳 null，不可用 1962+4=1966 粗估');
    assert.equal(EFS.getExactIntakeYear(ctx.master[6]), null, '異常競退年(歲差1歲)必須回傳 null');
    assert.equal(EFS.getExactIntakeYear(ctx.ranch[1], ctx.master[2]), 1966, '01牧場馬應能透過 masterHit 解析出 1966 入庫');
  });

  test('V605-03 matchIntakeYearRange 與共用 PS5 篩選狀態整合（含預設排未詳／勾選含未詳／單邊區間）', () => {
    const ctx = mkCtx605(1968), g = buildGraphIndex(ctx, true);
    const f = FP.createDefaultPs5Filter();
    assert.equal(FP.countActivePs5Filters(f), 0);
    f.intakeMin = 1963; f.intakeMax = 1966;
    assert.equal(FP.countActivePs5Filters(f), 1);

    const ctxObj = { graph: g, gameYear: 1968, editWindow: 'BEFORE_APR', appCtx: ctx };
    const hitStrict = ctx.master.filter((h) => FP.matchHorsePs5Filter(h, f, ctxObj)).map((h) => h.nameJp);
    assert.deepEqual(hitStrict, ['オカメ', 'レディウエスト', 'タイホープ'], '預設只含精準 1963~1966，排除無競退年與異常值');

    f.intakeIncludeUnknown = true;
    const hitWithUnk = ctx.master.filter((h) => FP.matchHorsePs5Filter(h, f, ctxObj)).map((h) => h.nameJp);
    assert.ok(hitWithUnk.includes('無競退年馬62') && hitWithUnk.includes('髒競退年馬61'), '勾選含未詳後應納入缺/異常競退年馬');

    // 已入庫(<=1968) 單邊上限測試
    f.intakeMin = null; f.intakeMax = 1968; f.intakeIncludeUnknown = false;
    const hitPast = ctx.master.filter((h) => FP.matchHorsePs5Filter(h, f, ctxObj)).map((h) => h.nameJp);
    assert.deepEqual(hitPast, ['オカメ', 'レディウエスト', 'タイホープ', '今年新入庫馬']);

    FP.resetPs5Filter(f);
    assert.equal(f.intakeMin, null);
    assert.equal(f.intakeMax, null);
    assert.equal(f.intakeIncludeUnknown, false);
  });

  test('V605-04 矩陣雙模式(year_buy_both 與 master_ps5)填寫入庫區間自動放寬單年窗且保留入庫年排序', () => {
    const ctx = mkCtx605(1968), g = buildGraphIndex(ctx, true);
    const f = FP.createDefaultPs5Filter();
    f.intakeMin = 1963; f.intakeMax = 1966;
    const ctxObj = { graph: g, gameYear: 1968, editWindow: 'BEFORE_APR', appCtx: ctx };

    // year_buy_both 預設只有 broodNew + editFoal (1968)，輸入 1963~1966 不得被 1968 單年窗卡成 0 筆
    const poolFlex = MX.resolveMatrixMarePool({
      marePool: 'year_buy_both', gameYear: 1968, editWindow: 'BEFORE_APR', graph: g,
      flexFilter: { sources: { broodActive: false, broodNew: true, raceRetired: false, raceRetiringNow: false, editFoal: true }, yearMode: 'NONE', minBreedYearsLeft: 0 },
      ps5: f, matchPs5Fn: (h, p) => FP.matchHorsePs5Filter(h, p, ctxObj)
    }, ctx);
    assert.deepEqual(poolFlex.mares.map((m) => m.nameJp), ['オカメ', 'レディウエスト', 'タイホープ']);

    // master_ps5 預設 yMin=1968, yMax=1969，輸入 1963~1966 同樣不得卡成 0 筆
    const poolMaster = MX.resolveMatrixMarePool({
      marePool: 'master_ps5', gameYear: 1968, editWindow: 'BEFORE_APR', graph: g,
      yearMin: 1968, yearMax: 1969, exactYear: 'ALL',
      ps5: f, matchPs5Fn: (h, p) => FP.matchHorsePs5Filter(h, p, ctxObj)
    }, ctx);
    assert.deepEqual(poolMaster.mares.map((m) => m.nameJp), ['オカメ', 'レディウエスト', 'タイホープ']);

    // 矩陣排序 intake_year 正常升冪且未知排最後
    const raw = AI.buildMxNMatrix([ctx.ranch[0]], [ctx.master[2], ctx.master[5], ctx.master[0]], { graph: g }, ctx);
    const enr = MX.enrichMatrixStats(raw, { graph: g, isMasterPool: true }, ctx);
    const sorted = MX.sortMatrixRows(enr.rows, 'intake_year', 'asc');
    assert.deepEqual(sorted.map((r) => r.mare.nameJp), ['オカメ', 'タイホープ', '無競退年馬62']);
  });

  test('V605-05 全站排序與 UI 元件契約（共用面板3顆快選＋選配/百科/牧場常駐入庫區間條）', () => {
    assert.ok(EFS.SORT_FIELD_DEFS.some((d) => d.key === 'intake_year'));
    assert.ok(MX.MATRIX_SORTS.some(([k]) => k === 'intake_year'));
    const f = FP.createDefaultPs5Filter();
    const ps5Html = FP.renderPs5PanelHtml(f, { isBreed: false, gameYear: 1968 });
    assert.ok(ps5Html.includes('ps5-inmin') && ps5Html.includes('ps5-inmax') && ps5Html.includes('ps5-inunk'));
    assert.ok(ps5Html.includes('已入庫(≤1968)') && ps5Html.includes('今年新入庫(1968)') && ps5Html.includes('未來1~3年(1969~1971)'));
    const barHtml = FP.renderIntakeRangeBarHtml(f, 'test');
    assert.ok(barHtml.includes('in-min') && barHtml.includes('in-max') && barHtml.includes('in-unk'));

    const st = { yearMin: 1968, yearMax: 1969, exactYear: 'ALL' };
    f.intakeMin = 1963; f.intakeMax = 1966;
    assert.equal(FP.applyIntakeYearAutoWiden(st, f, 1968), true);
    assert.equal(st.yearMin, 1940);
    assert.equal(st.yearMax, 2035);

    ['web/js/ui_ranch.js', 'web/js/ui_ranch_army.js', 'web/js/ui_ai_drawer.js', 'web/js/ui_encyclopedia.js', 'web/js/ui_my_ranch.js'].forEach((p) => {
      const src = fs.readFileSync(p, 'utf8');
      assert.ok(src.includes('renderIntakeRangeBarHtml') && src.includes('bindIntakeRangeBar'), `${p} missing permanent intake bar`);
    });
    assert.ok(MV.renderMatrixFilterBarHtml({ intakeBarHtml: barHtml }).includes('in-min'));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0.5 Golden Suite ===');
  runV605Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0.5 TESTS PASSED!`);
}
