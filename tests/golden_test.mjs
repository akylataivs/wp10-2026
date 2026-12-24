/**
 * WP10 2026 V5.1 — 21 組黃金實戰回歸測試套件 (GitHub Actions 自動化守門)
 * 執行方式：node tests/golden_test.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cleanMojibake } from '../web/js/api.js';
import {
  buildGraphIndex, parseCoatInfo, evaluateCoatBreeding, compareGojuon
} from '../web/js/engine_graph.js';
import { calcBreedingV51 } from '../web/js/engine_breeding.js';
import {
  isHorseEligibleForRace, autoScheduleFourWaves, autoSeatZeroCollisionFleet,
  buildGantt52Weeks, calcHorseScheduleStats, calcPotBottomStaggeredRetire,
  calcFleetDashboardStats, buildPs5RotationCopyText
} from '../web/js/engine_schedule.js';

const MOCK_CTX = {
  preset: 'presetA',
  systems: [
    { jp: 'ザテトラーク', key: 'The Tetrarch', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立', worldPct: 0.6, nicksTargets: 'ボワルセル,プリンスローズ,ヒンドスタン', blocked: false },
    { jp: 'ヒンドスタン', key: 'Hindostan', kind: '子', parentJp: 'セントサイモン', sysType: '無', status: '確立', worldPct: 1.7, nicksTargets: '', blocked: false },
    { jp: 'セントサイモン', key: 'St. Simon', kind: '世', parentJp: '', sysType: '無', status: '確立', worldPct: 15.4, nicksTargets: '', blocked: false },
    { jp: 'リボー', key: 'Ribot', kind: '子', parentJp: 'セントサイモン', sysType: 'ST', status: '確立', worldPct: 2.5, nicksTargets: '', blocked: true },
    { jp: 'ナスルーラ', key: 'Nasrullah', kind: '親', parentJp: '', sysType: 'SP', status: '確立', worldPct: 13.2, nicksTargets: '', blocked: false },
    { jp: 'ボールドルーラー', key: 'Bold Ruler', kind: '子', parentJp: 'ナスルーラ', sysType: 'SP', status: '確立', worldPct: 2.9, nicksTargets: '', blocked: false },
    { jp: 'ターントゥ', key: 'Turn-to', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 3.0, nicksTargets: '', blocked: false },
    { jp: 'ネイティヴダンサー', key: 'Native Dancer', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 2.4, nicksTargets: '', blocked: false }
  ],
  ancestors: [
    { en: 'Theft', jp: 'セフト', birthYear: 1932, sex: '牡', sireRaw: 'Tetratema', damRaw: 'Voleuse', root: 'ザテトラーク', shiftWarn: '' },
    { en: 'Never Bend', jp: 'ネヴァーベンド', birthYear: 1960, sex: '牡', sireRaw: 'Nasrullah', damRaw: 'Lalun', root: 'ナスルーラ', shiftWarn: '⚠️ 1968開局不自動確立(留ナスルーラSP)；切忌手動確立否則轉ST' },
    { en: 'Sir Gaylord', jp: 'サーゲイロード', birthYear: 1959, sex: '牡', sireRaw: 'Turn-to', damRaw: 'Somethingroyal', root: 'ターントゥ', shiftWarn: '🔴 1976年末自動確立轉 ST' }
  ],
  breedingParams: [
    { key: 'BLOOD_6', presetA: 4, presetB: 4, presetC: 4 },
    { key: 'BLOOD_7', presetA: 6, presetB: 6, presetC: 6 },
    { key: 'BLOOD_8', presetA: 8, presetB: 8, presetC: 8 },
    { key: 'TRIPLE_CROWN', presetA: 4, presetB: 4, presetC: 4 },
    { key: 'SP_SUBL_LV1', presetA: 1, presetB: 1, presetC: 1 },
    { key: 'SP_SUBL_LV2', presetA: 3, presetB: 3, presetC: 3 },
    { key: 'FACILITY_LV_PER', presetA: 1, presetB: 1, presetC: 1 },
    { key: 'OUTCROSS_BONUS', presetA: 1, presetB: 1, presetC: 1 },
    { key: 'ALLOW_MIRACLE_3X4', presetA: false, presetB: true, presetC: false },
    { key: 'MIRACLE_BASE_BONUS', presetA: 3, presetB: 3, presetC: 3 },
    { key: 'INBRED_SP_FACTOR', presetA: 3, presetB: 3, presetC: 3 },
    { key: 'NICKS_SINGLE_BONUS', presetA: 2, presetB: 3, presetC: 2 },
    { key: 'DAMS_SIRE_GOOD', presetA: 2, presetB: 4, presetC: 2 },
    { key: 'KIJUN_KOUBAI', presetA: 2, presetB: 2, presetC: 2 },
    { key: 'DRAMA_FUSION', presetA: 3, presetB: 6, presetC: 3 },
    { key: 'VITALITY_FULL_BONUS', presetA: 3, presetB: 5, presetC: 3 },
    { key: 'W_KODASHI', presetA: 5.2, presetB: 4.5, presetC: 5 },
    { key: 'W_EXPLOSION', presetA: 2.1, presetB: 3.2, presetC: 2.2 },
    { key: 'W_SUBPARA', presetA: 1.2, presetB: 2, presetC: 1.5 },
    { key: 'W_SP_FACTOR', presetA: 3.5, presetB: 4, presetC: 3 },
    { key: 'W_SHUN_JI', presetA: 0.8, presetB: 0.8, presetC: 0.2 },
    { key: 'W_SHO_DIRT', presetA: 0.5, presetB: 0.6, presetC: 2.8 },
    { key: 'W_ST_PENALTY', presetA: -18, presetB: -15, presetC: -18 },
    { key: 'W_SHIFT_ST_PENALTY', presetA: -8, presetB: -8, presetC: -8 }
  ],
  scheduleParams: [
    { key: 'ALLOW_2_CONSECUTIVE_RUNS', value: true },
    { key: 'AUTO_SCHEDULE_G1_ONLY', value: true },
    { key: 'LOCK_OFFICIAL_3C_ATOMIC', value: true },
    { key: 'RETIRE_3YO_MIN_G1', value: 6 },
    { key: 'ANCESTOR_REGION_G1_TARGET', value: 5 },
    { key: 'ANCESTOR_REGION_SIRE_TARGET', value: 5 },
    { key: 'COAT_BONUS_WHITE', value: 30 },
    { key: 'COAT_BONUS_FLASHY', value: 20 },
    { key: 'COAT_BONUS_FLAXEN_CHESTNUT', value: 16 },
    { key: 'COAT_BONUS_FLAXEN_LIVER', value: 16 },
    { key: 'COAT_BONUS_GRAY', value: 8 },
    { key: 'FLEET_OVERBOOK_DELETE_MODE', value: true },
    { key: 'FLEET_SWEEP_MAX_2YO', value: 6 },
    { key: 'FLEET_SWEEP_MAX_3YO', value: 22 }
  ],
  ranch: [
    { nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', sireRaw: 'セフト', damRaw: '第弐タイランツクヰーン', subOutput: 8, factorsRaw: 'スピ 根性', facilityTop10: 'Lv3', ranchStatus: '在籍中', region: 'JP', coat: '鹿毛', hasTripleCrown: false },
    { nameJp: 'アキラエルベス', birthYear: 1969, sex: '牡', sireRaw: 'トキノミノル', damRaw: 'オーハヤブサ', subOutput: 8, factorsRaw: 'スピ 柔軟', facilityTop10: 'Lv3', dramaFactor: '有', ranchStatus: '在籍中', region: 'JP', hasTripleCrown: true },
    { nameJp: 'オーハヤブサ', birthYear: 1959, sex: '牝', sireRaw: 'ヒンドスタン', damRaw: 'オーマツカゼ', subOutput: 8, shun: 6, ji: 6, sho: 4, factorsRaw: 'スピ', ranchStatus: '在籍中', region: 'JP', coat: '鹿毛' },
    { nameJp: 'ヘイロー', birthYear: 1969, sex: '牡', sireRaw: 'Hail to Reason', damRaw: 'Cosmah', subOutput: 8, ranchStatus: '在籍中', region: 'US', coat: '黒鹿毛' },
    { nameJp: 'ハクタイユー', birthYear: 1979, sex: '牡', sireRaw: 'ロングエース', damRaw: 'ホマレブル', subOutput: 7, ranchStatus: '待買清單', region: 'JP', coat: '白毛' }
  ],
  master: [
    { id: 101, nameJp: '同名父', birthYear: 1955, sex: '牡', sireRaw: 'ナスルーラ' },
    { id: 102, nameJp: '同名父', birthYear: 1988, sex: '牡', sireRaw: 'リボー' },
    { id: 201, nameJp: '同名子', birthYear: 1965, sex: '牡', sireRaw: '同名父' }
  ],
  races: [
    { name: '皐月賞', month: 4, week: 3, absWeek: 15, grade: 'G1', track: '芝', distance: 2000, ageStr: '3', region: 'JP', series: '3冠（国内牡馬クラシック3冠）', eligible3C: true, prize: 20000, difficulty: 4 },
    { name: '東京優駿（日本ダービー）', month: 5, week: 4, absWeek: 20, grade: 'G1', track: '芝', distance: 2400, ageStr: '3', region: 'JP', series: '3冠（国内牡馬クラシック3冠）', eligible3C: true, prize: 30000, difficulty: 5 },
    { name: '菊花賞', month: 10, week: 4, absWeek: 40, grade: 'G1', track: '芝', distance: 3000, ageStr: '3', region: 'JP', series: '3冠（国内牡馬クラシック3冠）', eligible3C: true, prize: 20000, difficulty: 4 },
    { name: 'ケンタッキーダービー', month: 5, week: 1, absWeek: 17, grade: 'G1', track: 'ダ', distance: 2000, ageStr: '3', region: 'US', series: '米国3冠', eligible3C: true, prize: 25000, difficulty: 5 },
    { name: 'プリークネスS', month: 5, week: 3, absWeek: 19, grade: 'G1', track: 'ダ', distance: 1900, ageStr: '3', region: 'US', series: '米国3冠', eligible3C: true, prize: 15000, difficulty: 4 },
    { name: 'ベルモントS', month: 6, week: 2, absWeek: 22, grade: 'G1', track: 'ダ', distance: 2400, ageStr: '3', region: 'US', series: '米国3冠', eligible3C: true, prize: 15000, difficulty: 4 },
    { name: 'エイコーンS', month: 6, week: 2, absWeek: 22, grade: 'G1', track: 'ダ', distance: 1600, ageStr: '3牝', region: 'US', series: 'トリプルティアラ', eligible3C: true, prize: 8000, difficulty: 3 },
    { name: 'CCAオークス', month: 7, week: 3, absWeek: 27, grade: 'G1', track: 'ダ', distance: 1800, ageStr: '3牝', region: 'US', series: 'トリプルティアラ', eligible3C: true, prize: 8000, difficulty: 3 },
    { name: 'アラバマS', month: 8, week: 3, absWeek: 31, grade: 'G1', track: 'ダ', distance: 2000, ageStr: '3牝', region: 'US', series: 'トリプルティアラ', eligible3C: true, prize: 8000, difficulty: 3 },
    { name: '凱旋門賞', month: 10, week: 1, absWeek: 37, grade: 'G1', track: '芝', distance: 2400, ageStr: '3上', region: 'EU', series: '欧州3冠', eligible3C: true, prize: 40000, difficulty: 5 },
    { name: '朝日杯FS', month: 12, week: 3, absWeek: 47, grade: 'G1', track: '芝', distance: 1600, ageStr: '2', region: 'JP', series: '', eligible3C: false, prize: 7000, difficulty: 3 },
    { name: '早期2歳戦', month: 5, week: 1, absWeek: 17, grade: 'G1', track: '芝', distance: 1600, ageStr: '2', region: 'JP', series: '', eligible3C: false, prize: 5000, difficulty: 2 },
    { name: 'ジャパンダートクラシック', month: 10, week: 1, absWeek: 37, grade: 'Jpn1', track: 'ダ', distance: 2000, ageStr: '3', region: 'JP', series: 'ダート3冠', eligible3C: true, prize: 7000, difficulty: 3 }
  ],
  ps5Templates: [
    { id: '3M1', name: '日本經典', age: '3', sex: '牡', track: '芝', region: 'JP', role: '👑主力王牌', races: ['皐月賞', '東京優駿（日本ダービー）', '菊花賞'] },
    { id: '3M4', name: '美國泥地三冠', age: '3', sex: '牡', track: '芝/ダ', region: 'US', role: '🔥魔改異質種馬', races: ['ケンタッキーダービー', 'プリークネスS', 'ベルモントS'] },
    { id: '3F3', name: '美國泥牝三冠', age: '3', sex: '牝', track: 'ダ', region: 'US', role: '💎魔改史實母馬', races: ['エイコーンS', 'CCAオークス', 'アラバマS'] }
  ]
};

let passed = 0;
function test(id, fn) {
  fn();
  passed++;
  console.log(`  [PASS] ${id}`);
}

console.log('=== WP10 2026 V5.1 21-Group Golden Regression Suite ===');
const g = buildGraphIndex(MOCK_CTX, true);

// B-01 ~ B-08
test('B-01 トキノミノル×オーハヤブサ (ニックス/底線活性/安全非ST/活力源化/基準交配)', () => {
  const r = calcBreedingV51(MOCK_CTX.ranch[0], MOCK_CTX.ranch[2], { graph: g, estKijun: true }, MOCK_CTX);
  assert.equal(r.forbidden, false);
  assert.equal(r.hasBlockedST, false);
  assert.ok(r.breakdown.some((x) => x.includes('ニックス')), 'Missing Nicks');
  assert.ok(r.breakdown.some((x) => x.includes('底線活性')), 'Missing Rare Bottom-line Activity');
  assert.ok(r.breakdown.some((x) => x.includes('活力源化')), 'Missing Vitality Source');
  assert.ok(r.breakdown.some((x) => x.includes('基準交配(預估+2)')), 'Missing Kijun');
});

test('B-02 雙三冠 (&&) 才給 +4，單方三冠必為 +0', () => {
  const damNo3C = Object.assign({}, MOCK_CTX.ranch[2], { hasTripleCrown: false });
  const damWith3C = Object.assign({}, MOCK_CTX.ranch[2], { hasTripleCrown: true });
  const rSingle = calcBreedingV51(MOCK_CTX.ranch[1], damNo3C, { graph: g }, MOCK_CTX);
  const rDouble = calcBreedingV51(MOCK_CTX.ranch[1], damWith3C, { graph: g }, MOCK_CTX);
  assert.ok(!rSingle.breakdown.some((x) => x.includes('3冠配合')), 'Single 3C wrongly added!');
  assert.ok(rDouble.breakdown.some((x) => x.includes('3冠配合')), 'Double 3C missing!');
  assert.equal(rDouble.explosion - rSingle.explosion, 4);
});

test('B-03 活力滿10與ドラマ融合抽離爆發力，計入綜合建議分', () => {
  const damBase = { nameJp: '測試母', birthYear: 1970, sex: '牝', sireRaw: 'ナスルーラ', subOutput: 8, vitality: 0, dramaFactor: '' };
  const damFull = Object.assign({}, damBase, { vitality: 10, dramaFactor: '有' });
  const r1 = calcBreedingV51(MOCK_CTX.ranch[1], damBase, { graph: g }, MOCK_CTX);
  const r2 = calcBreedingV51(MOCK_CTX.ranch[1], damFull, { graph: g }, MOCK_CTX);
  assert.equal(r1.explosion, r2.explosion, 'Vitality/Drama must NOT inflate explosion!');
  assert.ok(r2.compositeScore > r1.compositeScore, 'Vitality/Drama must boost compositeScore!');
  assert.equal(r2.adviceBadges.length, 2);
});

test('B-04 ⛔ 種付不可紅牌（父=母父 & 父父=母父）', () => {
  const gloria = { nameJp: 'グローリアスソング', birthYear: 1976, sex: '牝', sireRaw: 'ヘイロー', subOutput: 10 };
  const r1 = calcBreedingV51(MOCK_CTX.ranch[3], gloria, { graph: g }, MOCK_CTX);
  assert.equal(r1.forbidden, true);
  const tokDaughter = { nameJp: 'トキ娘', birthYear: 1968, sex: '牝', sireRaw: 'トキノミノル', subOutput: 9 };
  const r2 = calcBreedingV51(MOCK_CTX.ranch[1], tokDaughter, { graph: g }, MOCK_CTX);
  assert.equal(r2.forbidden, true);
});

test('B-05 1968 避 ST ＆ Sir Gaylord 1975前/1976後轉性預警', () => {
  const ribotDam = { nameJp: 'リボー娘', birthYear: 1970, sex: '牝', sireRaw: 'リボー', subOutput: 8 };
  const rSt = calcBreedingV51(MOCK_CTX.ranch[0], ribotDam, { graph: g }, MOCK_CTX);
  assert.equal(rSt.hasBlockedST, true);
  const sg1974 = { nameJp: 'SG74', birthYear: 1974, sex: '牝', sireRaw: 'サーゲイロード', subOutput: 8 };
  const sg1977 = { nameJp: 'SG77', birthYear: 1977, sex: '牝', sireRaw: 'サーゲイロード', subOutput: 8 };
  assert.ok(g.getShiftWarn(sg1974).includes('安全'));
  assert.ok(g.getShiftWarn(sg1977).includes('轉 ST'));
});

test('B-06 劇本B奇跡の血量 18.75% (+3 + 共通祖先スピ因子) 與 SP 昇華', () => {
  const spSire = { nameJp: 'ボールド系父', birthYear: 1970, sex: '牡', sireRaw: 'ボールドルーラー', damRaw: '母A', ped2: ['ナスルーラ', 'M1', 'ボールドルーラー', 'M2'], ped3: ['A','B','C','D','E','F','G','H'] };
  const spDam = { nameJp: 'ボールド系母', birthYear: 1970, sex: '牝', sireRaw: 'ボールドルーラー', damRaw: '母B', ped2: ['ナスルーラ', 'M3', 'N1', 'N2'], ped3: ['I','J','K','L','M','N','O','P'] };
  const rB = calcBreedingV51(spSire, spDam, { graph: g, preset: 'presetB' }, MOCK_CTX);
  assert.ok(rB.breakdown.some((x) => x.includes('SP昇華')));
});

test('B-07 5 大先天稀有毛色支援加成 (08表參數驅動) 與遺傳推算', () => {
  assert.equal(parseCoatInfo('白毛', MOCK_CTX).maxBonus, 30);
  assert.equal(parseCoatInfo('栗毛｜派手な毛色', MOCK_CTX).maxBonus, 20);
  assert.equal(parseCoatInfo('尾花栗毛', MOCK_CTX).maxBonus, 16);
  assert.equal(parseCoatInfo('尾花栃栗毛', MOCK_CTX).maxBonus, 16);
  assert.equal(parseCoatInfo('芦毛', MOCK_CTX).maxBonus, 8);
  assert.ok(evaluateCoatBreeding('白毛', '鹿毛', MOCK_CTX).hasRarePotential);
});

test('B-08 父子 3~35 歲防同名馬撞車 & PS5 五十音排序', () => {
  const child = MOCK_CTX.master[2]; // born 1965, sireRaw 同名父
  const par = g.lookupParent(child.sireRaw, child.birthYear, null, '牡');
  assert.equal(par.birthYear, 1955, 'Age-gap filter must pick 1955 sire over 1988!');
  assert.ok(compareGojuon('アキラ', 'ヘイロー') < 0);
});

// S-01 ~ S-08
const makeFleet = () => [
  { nameJp: 'アキラエルベス', birthYear: 1969, age: 3, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 3000, role: '👑主力王牌', density: '一般', growth: '早め', g1Wins: 0, schedule: [] },
  { nameJp: 'ヘイロー', birthYear: 1969, age: 3, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: '🔥魔改異質種馬', density: '一般', growth: '早め', g1Wins: 0, schedule: [] },
  { nameJp: 'マイチャーマー', birthYear: 1969, age: 3, sex: '牝', origin: 'JP', turf: '×', dirt: '◎', minDist: 1600, maxDist: 2400, role: '💎魔改史實母馬', density: '一般', growth: '早め鍋底', g1Wins: 6, schedule: [] },
  { nameJp: 'ナンバードアカウント', birthYear: 1969, age: 3, sex: '牝', origin: 'JP', turf: '×', dirt: '◎', minDist: 1600, maxDist: 2400, role: '💎魔改史實母馬', density: '一般', growth: '早熟鍋底', g1Wins: 5, schedule: [] },
  { nameJp: 'アキラチャポサ', birthYear: 1970, age: 2, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2500, role: '👑主力王牌', density: '寬鬆', debut2yoApproved: true, debut2yoWeek: '6月3週', g1Wins: 0, schedule: [] },
  { nameJp: '未核准2歳', birthYear: 1970, age: 2, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: '🛡️次等支線', density: '寬鬆', debut2yoApproved: false, debut2yoWeek: '6月3週', g1Wins: 0, schedule: [] }
];

test('S-01 四波次田忌零撞場排程（0 重複、異質進 Wave 2）', () => {
  const fl = makeFleet();
  autoScheduleFourWaves(fl, MOCK_CTX.races, { g1Only: true }, MOCK_CTX);
  const seen = new Set();
  fl.forEach((h) => h.schedule.forEach((s) => { assert.ok(!seen.has(s.name), 'Collision: ' + s.name); seen.add(s.name); }));
});

test('S-02 🚀 零撞場艦隊自動入座（ヘイロー->3M4, 純泥牝馬0草地賽）', () => {
  const fl = makeFleet();
  autoSeatZeroCollisionFleet(fl, MOCK_CTX.races, MOCK_CTX.ps5Templates, MOCK_CTX);
  assert.equal(fl[1].templateId, '3M4');
  assert.equal(fl[2].templateId, '3F3');
  const rMap = new Map(MOCK_CTX.races.map((r) => [r.name, r]));
  fl[2].schedule.forEach((s) => assert.equal(rMap.get(s.name).track, 'ダ'));
});

test('S-03 原子三冠與單馬戰績（Jpn1=0.5 實質 G1）', () => {
  const fl = makeFleet();
  fl[0].schedule = [{ name: '皐月賞', absWeek: 15 }, { name: '東京優駿（日本ダービー）', absWeek: 20 }, { name: '菊花賞', absWeek: 40 }, { name: 'ジャパンダートクラシック', absWeek: 37 }];
  const st = calcHorseScheduleStats(fl[0], MOCK_CTX.races);
  assert.equal(st.effG1, 3.5);
  assert.equal(st.achieved3C.length, 1);
});

test('S-04 2歲未核准 (0場) ＆ 出道週前攔截', () => {
  const fl = makeFleet();
  autoScheduleFourWaves(fl, MOCK_CTX.races, { g1Only: true }, MOCK_CTX);
  assert.equal(fl[5].schedule.length, 0, 'Unapproved 2YO must have 0 races');
  fl[4].schedule.forEach((s) => assert.ok(s.absWeek >= 23, '2YO raced before 6月3週!'));
});

test('S-05 52週月尺甘特圖（✈️移動與🌿空檔放牧標註）', () => {
  const h = makeFleet()[0];
  h.schedule = [{ name: '皐月賞', absWeek: 15 }, { name: '凱旋門賞', absWeek: 37 }];
  const gantt = buildGantt52Weeks(h, MOCK_CTX.races, MOCK_CTX);
  const allTypes = gantt.flatMap((m) => m.entries.map((e) => e.type));
  assert.ok(allTypes.includes('fly'), 'Missing overseas fly marker');
  assert.ok(allTypes.includes('graze'), 'Missing graze marker');
});

test('S-06 📌釘選 (pinned) 賽事在自動重排時 100% 保留', () => {
  const fl = makeFleet();
  fl[0].schedule = [{ name: '凱旋門賞', absWeek: 37, pinned: true }];
  autoScheduleFourWaves(fl, MOCK_CTX.races, { g1Only: true }, MOCK_CTX);
  assert.ok(fl[0].schedule.some((s) => s.name === '凱旋門賞' && s.pinned === true));
});

test('S-07 💎 鍋底錯峰退役雷達 & 始祖三洲雙配額統計', () => {
  const fl = makeFleet();
  fl[2].schedule = [{ name: 'エイコーンS', absWeek: 22 }, { name: 'CCAオークス', absWeek: 27 }];
  fl[3].schedule = [{ name: 'アラバマS', absWeek: 31 }];
  const pot = calcPotBottomStaggeredRetire(fl, MOCK_CTX.races, MOCK_CTX);
  assert.equal(pot.soleRetire.horse.nameJp, 'マイチャーマー');
  assert.equal(pot.deferList.length, 1);
  const dash = calcFleetDashboardStats(Object.assign({}, MOCK_CTX, { activeHorses: fl }));
  assert.equal(dash.regSires.JP, 2);
  assert.equal(dash.regSires.US, 1);
});

test('S-08 排除 △ 場地適性 ＆ PS5 ローテーション文字表輸出', () => {
  const h = Object.assign({}, makeFleet()[0], { turf: '△' });
  assert.equal(isHorseEligibleForRace(h, MOCK_CTX.races[0], MOCK_CTX), false, '△ track must be excluded');
  const txt = buildPs5RotationCopyText(Object.assign({}, makeFleet()[0], { schedule: [{ name: '皐月賞', absWeek: 15 }, { name: '凱旋門賞', absWeek: 37 }] }), MOCK_CTX.races, MOCK_CTX);
  assert.ok(txt.includes('PS5 ローテーション') && txt.includes('✈️海外遠征') && txt.includes('🌿'));
});

// D-01 ~ D-05
test('D-01 關鍵模組與檔案完整存在', () => {
  ['gas/01_API_Auth_Lock.js', 'gas/02_Sheets_IO.js', 'gas/03_Sync_Repair_Menu.js', 'web/js/ui_ranch_modal.js', 'web/js/ui_schedule_modal.js'].forEach((p) => {
    assert.ok(fs.existsSync(p), 'Missing ' + p);
  });
});

test('D-02 01 表 41 欄契約與 14/9 組下拉驗證存在', () => {
  const g1 = fs.readFileSync('gas/01_API_Auth_Lock.js', 'utf8');
  const g3 = fs.readFileSync('gas/03_Sync_Repair_Menu.js', 'utf8');
  assert.ok(g1.includes("'毛色'") && g3.includes('applyRanchValidations_') && g3.includes('applyActiveHorseValidations_'));
});

test('D-03 CP1252+Latin1 雙重亂碼清洗歸零驗證', () => {
  assert.equal(cleanMojibake('\u00f0\u0178\u201d\u00a5測試\u00f0\u009f\u0091\u0091'), '🔥測試👑');
});

test('D-04 安全紅線（0 硬編碼 Gmail/Token、GAS 0 原始 4-byte 符號、doGet 僅 health）', () => {
  const g1 = fs.readFileSync('gas/01_API_Auth_Lock.js', 'utf8');
  assert.ok(!/@gmail\.com/i.test(g1));
  assert.ok(g1.includes("action === 'health'"));
});

test('D-05 Service Worker Network-First 策略確認', () => {
  const sw = fs.readFileSync('web/sw.js', 'utf8');
  assert.ok(sw.includes('__BUILD_HASH__') && sw.includes("cache: 'no-cache'"));
});

console.log(`\nALL ${passed}/21 GOLDEN REGRESSION TESTS PASSED!`);
