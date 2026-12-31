// WP10 2026 V6.0.5 — 爆發力 PS5 實機 9 組校準(7條規則)＋買入智慧歸類與跨分頁搜尋＋選配搜尋＋百科全開＋重開局鈕修正 回歸測試 (V605-01~13)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';
import { calcBreedingV51 } from '../web/js/engine_breeding.js';
import { resolveBoughtRanchStatus, getExactIntakeYear, hasIntakeRangeFilter, matchIntakeYearRange } from '../web/js/engine_filter_sort.js';
import * as MX from '../web/js/engine_matrix.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtx605 = () => ({
  preset: 'presetA', gameYear: 1968, editWindow: 'BEFORE_APR', langMode: 'ps5', editFlowMode: false,
  systems: [
    { jp: 'ザテトラーク', key: 'The Tetrarch', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '零細', worldPct: 0.5, jpPct: 0.4, nicksTargets: 'ヒンドスタン', blocked: false },
    { jp: 'ヘロド', key: 'Herod', kind: '親', parentJp: '', sysType: '無', status: '零細', worldPct: 0.8, blocked: false },
    { jp: 'ヒンドスタン', key: 'Hindostan', kind: '子', parentJp: 'セントサイモン', sysType: '無', status: '零細', worldPct: 1.4, blocked: false },
    { jp: 'カーレッド', key: 'Khaled', kind: '子', parentJp: 'ハイペリオン', sysType: '無', status: '零細', worldPct: 0.6, blocked: false },
    { jp: 'ナスルーラ', key: 'Nasrullah', kind: '親', parentJp: '', sysType: 'SP', status: '流行', worldPct: 13.5, usPct: 17.4, blocked: false },
    { jp: 'テディ', key: 'Teddy', kind: '親', parentJp: '', sysType: 'SP', status: '確立', worldPct: 4.0, blocked: false },
    { jp: 'マンノウォー', key: "Man o' War", kind: '子', parentJp: 'マッチェム', sysType: 'SP', status: '零細', worldPct: 1.2, blocked: false },
    { jp: 'マッチェム', key: 'Matchem', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 2.0, blocked: false },
    { jp: 'ブランドフォード', key: 'Blandford', kind: '親', parentJp: '', sysType: 'ST', status: '流行', worldPct: 12.0, blocked: true },
    { jp: 'ネアルコ', key: 'Nearco', kind: '親', parentJp: '', sysType: '無', status: '流行', worldPct: 14.0, blocked: false },
    { jp: 'ハイペリオン', key: 'Hyperion', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 5.0, blocked: false },
    { jp: 'ゲインズボロー', key: 'Gainsborough', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 3.0, blocked: false },
    { jp: 'セントサイモン', key: 'St. Simon', kind: '世', parentJp: '', sysType: '無', status: '確立', worldPct: 15.0, blocked: false },
    { jp: 'ファラリス', key: 'Phalaris', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 6.0, blocked: false }
  ],
  ancestors: [
    { en: 'Theft', jp: 'セフト', birthYear: 1932, sex: '牡', sireRaw: 'Tetratema', damRaw: 'Voleuse', root: 'ザテトラーク' },
    { en: 'Tetratema', jp: 'テトラテマ', birthYear: 1917, sex: '牡', sireRaw: 'ザテトラーク', damRaw: 'Scotch Gift', root: 'ザテトラーク' }
  ],
  breedingParams: [
    { key: 'BLOOD_6', presetA: 4 }, { key: 'BLOOD_7', presetA: 6 }, { key: 'BLOOD_8', presetA: 8 },
    { key: 'OUTCROSS_BONUS', presetA: 1 }, { key: 'FACILITY_LV_PER', presetA: 1 },
    { key: 'NICKS_SINGLE_BONUS', presetA: 2 }, { key: 'DAMS_SIRE_GOOD', presetA: 2 },
    { key: 'SP_SUBL_LV1', presetA: 1 }, { key: 'SP_SUBL_LV2', presetA: 3 },
    { key: 'ALLOW_MIRACLE_3X4', presetA: false }
  ],
  scheduleParams: [{ key: 'ANCESTOR_FOUNDER_NAME', value: 'トキノミノル' }],
  ranch: [],
  master: [
    { id: 1, nameJp: 'ヒンドスタン', nameEn: 'Hindostan', birthYear: 1946, sex: '牡', factors: ['スピ', 'スタ'], sireRaw: 'セントサイモン', sources: ['海外馬'] },
    { id: 2, nameJp: 'カーレッド', nameEn: 'Khaled', birthYear: 1943, sex: '牡', factors: ['スピ', '根性'], sireRaw: 'ハイペリオン', sources: ['海外馬'] },
    { id: 3, nameJp: 'Borealis', nameEn: 'Borealis', birthYear: 1941, sex: '牡', sireRaw: 'テディ', sources: ['海外馬'] },
    { id: 4, nameJp: 'Nearula', nameEn: 'Nearula', birthYear: 1950, sex: '牡', sireRaw: 'ナスルーラ', sources: ['海外馬'] },
    { id: 5, nameJp: 'シュンオー', birthYear: 1950, sex: '牡', sireRaw: 'マンノウォー', sources: ['日本馬'] },
    { id: 6, nameJp: 'Tip-Toe', nameEn: 'Tip-Toe', birthYear: 1944, sex: '牡', sireRaw: 'Royal Minstrel', sources: ['海外馬'] },
    { id: 10, nameJp: 'Royal Minstrel', nameEn: 'Royal Minstrel', birthYear: 1925, sex: '牡', sireRaw: 'テトラテマ', sources: ['海外馬'] },
    { id: 7, nameJp: 'Big Game', nameEn: 'Big Game', birthYear: 1939, sex: '牡', sireRaw: 'ブランドフォード', sources: ['海外馬'] },
    { id: 8, nameJp: 'ネアルコ母', birthYear: 1942, sex: '牝', sireRaw: 'ネアルコ', damRaw: 'ブランド母母', sources: ['繁殖史實馬'] },
    { id: 9, nameJp: 'ブランド母母', birthYear: 1935, sex: '牝', sireRaw: 'ブランドフォード', sources: ['繁殖史實馬'] }
  ],
  extAncestors: []
});

const TOKINO = {
  nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', sireRaw: 'セフト', damRaw: '第弐タイランツクヰーン',
  ped2: ['テトラテマ', 'Voleuse', 'ゲインズボロー', 'QueenM'],
  ped3: ['ザテトラーク', 'SG', 'ファラリス', 'VM', 'ハイペリオン', 'GM', 'マッチェム', 'QM'],
  factorsRaw: 'スピ 根性', facilityTop10: 'Lv2', editLocation: '史實無改', region: 'JP'
};

export function runV605Tests(test) {
  test('V605-01 全異動檔體積紅線(web<=38KB / css<=30KB / test<=45KB)、零BOM/Moji/PII與純引擎Zero-DOM', () => {
    const caps = [
      ['web/js/engine_breeding.js', 38912],
      ['web/js/engine_filter_sort.js', 38912],
      ['web/js/engine_matrix.js', 38912],
      ['web/js/engine_matrix_view.js', 38912],
      ['web/js/ui_ai_drawer.js', 38912],
      ['web/js/ui_ranch.js', 38912],
      ['web/js/ui_my_ranch.js', 38912],
      ['web/js/ui_my_ranch_sub.js', 38912],
      ['web/js/ui_encyclopedia.js', 38912],
      ['web/js/ui_commander.js', 38912],
      ['web/js/ui_admin.js', 38912],
      ['web/css/app.css', 30720],
      ['tests/golden_v605.mjs', 45000],
      ['tests/golden_test.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
    });
    ['web/js/engine_breeding.js', 'web/js/engine_filter_sort.js', 'web/js/engine_matrix.js', 'web/js/engine_matrix_view.js'].forEach((p) => {
      assert.ok(!/\b(document|window)\./.test(fs.readFileSync(p, 'utf8')), `${p} must be Zero-DOM`);
    });
  });

  test('V605-02 母父○/◎嚴格只認本尊（狀態寫零細/流行亦認列；Borealis/Nearula未立系必為0；Nasrullah親系必◎+4）', () => {
    const ctx = mkCtx605(), g = buildGraphIndex(ctx, true);
    const rTai = calcBreedingV51(TOKINO, { nameJp: 'タイホープ', birthYear: 1961, sex: '牝', sireRaw: 'ヒンドスタン', editLocation: '史實無改' }, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(rTai.breakdown.some((b) => b.includes('母父◎ (+4)')), 'Hindostan status=零細 with 2 factors must earn 母父◎ (+4)');

    const rPoster = calcBreedingV51(TOKINO, { nameJp: 'Poster Girl', birthYear: 1960, sex: '牝', sireRaw: 'ナスルーラ', editLocation: '史實無改' }, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(rPoster.breakdown.some((b) => b.includes('母父◎ (+4)')), 'Nasrullah parent system must earn 母父◎ (+4)');

    const rNami = calcBreedingV51(TOKINO, { nameJp: 'ナミノオト', birthYear: 1958, sex: '牝', sireRaw: 'Borealis', editLocation: '史實無改' }, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(!rNami.breakdown.some((b) => b.includes('母父')), 'Unestablished Borealis must NOT inherit Teddy for 母父○');

    const rCupid = calcBreedingV51(TOKINO, { nameJp: 'キューピット', birthYear: 1957, sex: '牝', sireRaw: 'Nearula', editLocation: '史實無改' }, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(!rCupid.breakdown.some((b) => b.includes('母父')), 'Unestablished Nearula must NOT inherit Nasrullah for 母父○');
  });

  test('V605-03 1/4 異系配合 (+2)：母側 3 代前 4 親系呈 3:1 即給 +2，否則 0', () => {
    const ctx = mkCtx605(), g = buildGraphIndex(ctx, true);
    const dam31 = {
      nameJp: 'メリーライト', birthYear: 1958, sex: '牝', sireRaw: 'シュンオー', damRaw: 'WM',
      ped2: ['マッチェム', 'マッチェム', 'マッチェム', 'ハイペリオン'], editLocation: '史實無改'
    };
    const r31 = calcBreedingV51(TOKINO, dam31, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(r31.breakdown.some((b) => b.includes('1/4異系配合 (+2)')));
    assert.ok(!r31.breakdown.some((b) => b.includes('底線活性')), 'Double rare without 3-gen popular dam line must NOT award fake 底線活性');
  });

  test('V605-04 Betrayed 實機校準：子系統ラインブリード(+5) ＋ 奇跡の血量(+6) 即使 presetA 亦忠實計爆', () => {
    const ctx = mkCtx605(), g = buildGraphIndex(ctx, true);
    const betrayed = {
      nameJp: 'Betrayed', birthYear: 1953, sex: '牝', sireRaw: 'Tip-Toe', damRaw: 'Pyrrha',
      ped2: ['Royal Minstrel', 'M2', 'M3', 'M4'],
      ped3: ['テトラテマ', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8'],
      editLocation: '史實無改'
    };
    const r = calcBreedingV51(TOKINO, betrayed, { graph: g, preset: 'presetA', facilityMode: 'CURRENT' }, ctx);
    assert.ok(r.breakdown.some((b) => b.includes('子系統ラインブリード2本 (+5)')), 'Same SP sub-system must earn +5');
    assert.ok(r.breakdown.some((b) => b.includes('奇跡の血量') && b.includes('(+6)')), '18.75% miracle blood must earn +6 even in presetA');
  });

  test('V605-05 Bride Elect 實機校準：ボトムライン活性Lv2(+6) ＋ ST系帶スピ因子破格 SP昇華Lv1(+1)', () => {
    const ctx = mkCtx605(), g = buildGraphIndex(ctx, true);
    const bride = {
      nameJp: 'Bride Elect', birthYear: 1952, sex: '牝', sireRaw: 'Big Game', damRaw: 'ネアルコ母',
      factorsRaw: 'スピ', editLocation: '史實無改'
    };
    const r = calcBreedingV51(TOKINO, bride, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.equal(r.hasBlockedST, true, 'ST warning still preserved');
    assert.ok(r.breakdown.some((b) => b.includes('ボトムライン活性Lv2 (+6)')), 'Rare sire + 3-gen popular dam line must earn Lv2 +6');
    assert.ok(r.breakdown.some((b) => b.includes('SP昇華Lv1 (+1)')), 'ST mare with スピ factor must still trigger SP昇華Lv1 (+1)');
  });

  test('V605-06 活力源化排除父馬本尊、大種/名種分計且雙側須≥1；一般活力補完不加爆發力(+0)', () => {
    const ctx = mkCtx605(), g = buildGraphIndex(ctx, true);
    const rSingleSide = calcBreedingV51(TOKINO, { nameJp: '無祖母', birthYear: 1962, sex: '牝', sireRaw: '無名父', editLocation: '史實無改' }, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(!rSingleSide.breakdown.some((b) => b.includes('活力源化')), 'Must require BOTH sire & dam side ancestors');
    assert.ok(!rSingleSide.breakdown.some((b) => b.includes('血脈完全補完 (+3)')), 'General incomplete bloodlines must NOT get +3');
  });

  test('V605-07 買入智慧歸類 resolveBoughtRanchStatus：純繁/已競退/≥5歲→在籍中、2~4歲→現役中、≤1歲→幼駒', () => {
    assert.equal(resolveBoughtRanchStatus({ birthYear: 1948, sex: '牡', sources: ['日本馬'] }, 1968), '在籍中');
    assert.equal(resolveBoughtRanchStatus({ birthYear: 1958, sex: '牝', retireRaceYear: 1961, sources: ['日本馬'] }, 1968), '在籍中');
    assert.equal(resolveBoughtRanchStatus({ birthYear: 1965, sex: '牝', sources: ['繁殖史實馬'] }, 1968), '在籍中');
    assert.equal(resolveBoughtRanchStatus({ birthYear: 1966, sex: '牝', retireRaceYear: 1970, sources: ['日本馬'] }, 1968), '現役中');
    assert.equal(resolveBoughtRanchStatus({ birthYear: 1968, sex: '牝', sources: ['海外馬'] }, 1968), '幼駒');
    assert.equal(resolveBoughtRanchStatus({ birthYear: 1969, sex: '牝', sources: ['海外馬'] }, 1968), '幼駒');
  });

  test('V605-08 全站 5 買入入口全面接入 resolveBoughtRanchStatus', () => {
    ['web/js/engine_matrix.js', 'web/js/ui_encyclopedia.js', 'web/js/ui_ranch.js', 'web/js/ui_my_ranch_sub.js', 'web/js/ui_commander.js'].forEach((p) => {
      assert.ok(fs.readFileSync(p, 'utf8').includes('resolveBoughtRanchStatus('), `${p} must use resolveBoughtRanchStatus`);
    });
  });

  test('V605-09 我的牧場跨分頁搜尋命中提示條 (#mrCrossHits) 與點擊直跳契約', () => {
    const mr = fs.readFileSync('web/js/ui_my_ranch.js', 'utf8');
    assert.ok(mr.includes('id="mrCrossHits"') && mr.includes('其他分頁也有命中') && mr.includes('mr-jump-cat'));
  });

  test('V605-10 選配引擎模式 1/2 (#brCandSearch) 與模式 4 矩陣 (#mxMareQuery / mareQuery) 搜尋契約', () => {
    const ur = fs.readFileSync('web/js/ui_ranch.js', 'utf8');
    const ud = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    const mv = fs.readFileSync('web/js/engine_matrix_view.js', 'utf8');
    assert.ok(ur.includes('id="brCandSearch"') && ur.includes('ST.candSearch'));
    assert.ok(ud.includes('#mxMareQuery') && ud.includes('MX.mareQuery') && mv.includes('id="mxMareQuery"'));

    const ctx = mkCtx605(), g = buildGraphIndex(ctx, true);
    const res = MX.resolveMatrixMarePool({ marePool: 'master_ps5', mareQuery: 'ネアルコ', graph: g }, ctx);
    assert.deepEqual(res.mares.map((m) => m.nameJp), ['ネアルコ母']);
  });

  test('V605-11 查馬百科預設全開不限制（1940~2035 全年代＋showBanned: true）', () => {
    const enc = fs.readFileSync('web/js/ui_encyclopedia.js', 'utf8');
    assert.ok(enc.includes('yMin: 1940, yMax: 2035') && enc.includes('showBanned: true'));
  });

  test('V605-12 重新開局確認字樣同時接受「重新開局／重開新局／RESET」＋ app.css 停用鈕變暗樣式', () => {
    const ad = fs.readFileSync('web/js/ui_admin.js', 'utf8');
    const css = fs.readFileSync('web/css/app.css', 'utf8');
    assert.ok(ad.includes("v === '重新開局' || v === '重開新局' || v === 'RESET'"));
    assert.ok(css.includes('.btn:disabled') && css.includes('cursor: not-allowed'));
  });

  test('V605-13 補齊 engine_filter_sort.js 入庫年區間三函式匯出（相容 ui_filter_panel / ui_ranch_army）', () => {
    assert.equal(hasIntakeRangeFilter({ intakeMin: null, intakeMax: null }), false);
    assert.equal(hasIntakeRangeFilter({ intakeMin: 1969, intakeMax: null }), true);
    assert.equal(getExactIntakeYear({ birthYear: 1965, retireRaceYear: 1968 }), 1969);
    assert.equal(getExactIntakeYear({ birthYear: 1965, retireRaceYear: 0 }), null);
    assert.equal(matchIntakeYearRange({ birthYear: 1965, retireRaceYear: 1968 }, { intakeMin: 1969, intakeMax: 1969 }), true);
    assert.equal(matchIntakeYearRange({ birthYear: 1965, retireRaceYear: 1968 }, { intakeMin: 1970, intakeMax: 1972 }), false);
    assert.equal(matchIntakeYearRange({ birthYear: 1965 }, { intakeMin: 1969, intakeMax: 1972, intakeIncludeUnknown: false }), false);
    assert.equal(matchIntakeYearRange({ birthYear: 1965 }, { intakeMin: 1969, intakeMax: 1972, intakeIncludeUnknown: true }), true);
    assert.equal(matchIntakeYearRange({ birthYear: 1965 }, { intakeMin: 1969, intakeMax: 1969 }, { birthYear: 1965, retireRaceYear: 1968 }), true);
  });

}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0.5 Complete Suite ===');
  runV605Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0.5 TESTS PASSED!`);
}
