/**
 * WP10 2026 V5.5.0 — 110 組黃金實戰回歸測試套件 (GitHub Actions Node v20 自動化守門)
 * 執行方式：node tests/golden_test.mjs（含既有 50 組 ＋ V5.4.0 8 組 ＋ V5.4.1 9 組 ＋ V5.4.2 8 組 ＋ V5.4.3 9 組）
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cleanMojibake } from '../web/js/api.js';
import {
  normKey, buildGraphIndex, parseCoatInfo, evaluateCoatBreeding, compareGojuon,
  formatHorseName, buildBannedDescendantSet, previewBanImpact, calcFounderGeneration,
  generateFoalNameSuggestions, countPs5Chars, calcBroodmareCapacityForecast,
  getUmaTwName, extractMasterHex7, getHistoricalAlertsForYear, toggleAceTagInNote, isAceHorse, classifyMasterSource, parseBossRadarEntries, buildBossRadarNameSet, buildMasterHexPayload, normalizeCoatName, ALL_10_COATS, renderCoatBadgesHtml
} from '../web/js/engine_graph.js';
import { calcBreedingV51 } from '../web/js/engine_breeding.js';
import {
  isHorseEligibleForRace, autoScheduleFourWaves, autoSeatZeroCollisionFleet,
  buildGantt52Weeks, calcHorseScheduleStats, calcPotBottomStaggeredRetire,
  calcFleetDashboardStats, buildPs5RotationCopyText, detectScheduleCollisions,
  resolveCollisionsKeepLocked, buildTripleCrownTrophyWall, calcHallOfFameProgress
} from '../web/js/engine_schedule.js';
import { runV540Tests } from './golden_v540.mjs';
import { runV541Tests } from './golden_v541.mjs';
import { runV542Tests } from './golden_v542.mjs';
import { runV543Tests } from './golden_v543.mjs';
import { runV550Tests } from './golden_v550.mjs';
import { runV551Tests } from './golden_v551.mjs';
import { runV552Tests } from './golden_v552.mjs';
import { runV560Tests } from './golden_v560.mjs';
import { runV562aTests } from './golden_v562a.mjs';
import { runV562bTests } from './golden_v562b.mjs';
import { runV570Tests } from './golden_v570.mjs';
import { runV580Tests } from './golden_v580.mjs';
import { runV604P1Tests } from './golden_v604_p1.mjs';

const MOCK_CTX = {
  preset: 'presetA',
  gameYear: 1976,
  langMode: 'ps5',
  systems: [
    { jp: 'ザテトラーク', key: 'The Tetrarch', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立', worldPct: 0.6, nicksTargets: 'ボワルセル,プリンスローズ,ヒンドスタン', blocked: false },
    { jp: 'ヒンドスタン', key: 'Hindostan', kind: '子', parentJp: 'セントサイモン', sysType: '無', status: '確立', worldPct: 1.7, nicksTargets: '', blocked: false },
    { jp: 'セントサイモン', key: 'St. Simon', kind: '世', parentJp: '', sysType: '無', status: '確立', worldPct: 15.4, nicksTargets: '', blocked: false },
    { jp: 'リボー', key: 'Ribot', kind: '子', parentJp: 'セントサイモン', sysType: 'ST', status: '確立', worldPct: 2.5, nicksTargets: '', blocked: true },
    { jp: 'ナスルーラ', key: 'Nasrullah', kind: '親', parentJp: '', sysType: 'SP', status: '確立', worldPct: 13.2, nicksTargets: '', blocked: false },
    { jp: 'ボールドルーラー', key: 'Bold Ruler', kind: '子', parentJp: 'ナスルーラ', sysType: 'SP', status: '確立', worldPct: 2.9, nicksTargets: '', blocked: false },
    { jp: 'ターントゥ', key: 'Turn-to', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 3.0, nicksTargets: '', blocked: false },
    { jp: 'ネイティヴダンサー', key: 'Native Dancer', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 2.4, nicksTargets: '', blocked: false },
    { jp: 'ハイペリオン', key: 'Hyperion', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 5.0, nicksTargets: '', blocked: false }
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
    { key: 'ANCESTOR_FOUNDER_NAME', value: 'トキノミノル' },
    { key: 'RANCH_PREFIX_MAIN', value: 'アキラ' },
    { key: 'BROOD_CAP_JP', value: 25 },
    { key: 'BROOD_CAP_US', value: 15 },
    { key: 'BROOD_CAP_EU', value: 15 },
    { key: 'BANNED_HISTORICAL_HORSES', value: 'ノーザンテースト(1971),サンデーサイレンス(1986)' },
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
    { nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', sireRaw: 'セフト', damRaw: '第弐タイランツクヰーン', subOutput: 8, factorsRaw: 'スピ 根性', facilityTop10: 'Lv3', ranchStatus: '在籍中', region: 'JP', coat: '鹿毛', hasTripleCrown: false, birthCountry: '日本' },
    { nameJp: 'アキラエルベス', birthYear: 1969, sex: '牡', sireRaw: 'トキノミノル', damRaw: 'オーハヤブサ', subOutput: 8, factorsRaw: 'スピ 柔軟', facilityTop10: 'Lv3', dramaFactor: '有', ranchStatus: '在籍中', region: 'JP', hasTripleCrown: true, note: '[👑主力]' },
    { nameJp: 'オーハヤブサ', birthYear: 1959, sex: '牝', sireRaw: 'ヒンドスタン', damRaw: 'オーマツカゼ', subOutput: 8, shun: 6, ji: 6, sho: 4, factorsRaw: 'スピ', ranchStatus: '在籍中', region: 'JP', coat: '鹿毛', birthCountry: '日本' },
    { nameJp: 'ヘイロー', birthYear: 1969, sex: '牡', sireRaw: 'Hail to Reason', damRaw: 'Cosmah', subOutput: 8, ranchStatus: '在籍中', region: 'US', coat: '黒鹿毛', birthCountry: '米国' },
    { nameJp: 'ハクタイユー', birthYear: 1979, sex: '牡', sireRaw: 'ロングエース', damRaw: 'ホマレブル', subOutput: 7, ranchStatus: '待買清單', region: 'JP', coat: '白毛', birthCountry: '日本' },
    { nameJp: 'アキラ二代', birthYear: 1974, sex: '牡', sireRaw: 'アキラエルベス', damRaw: 'オーハヤブサ', subOutput: 8, ranchStatus: '現役中', region: 'JP' },
    { nameJp: 'マイチャーマー', birthYear: 1969, sex: '牝', sireRaw: 'Poker', damRaw: 'Fair Charmer', subOutput: 10, ranchStatus: '在籍中', region: 'US', birthCountry: '米国' },
    { nameJp: 'トウメイ', birthYear: 1966, sex: '牝', sireRaw: 'ヒンドスタン', damRaw: 'トシマンナ', subOutput: 8, ranchStatus: '在籍中', region: 'JP', birthCountry: '日本' }
  ],
  master: [
    { id: 101, nameJp: '同名父', birthYear: 1955, sex: '牡', sireRaw: 'ナスルーラ' },
    { id: 102, nameJp: '同名父', birthYear: 1988, sex: '牡', sireRaw: 'リボー' },
    { id: 201, nameJp: '同名子', birthYear: 1965, sex: '牡', sireRaw: '同名父' },
    { id: 301, nameJp: 'ノーザンテースト', nameEn: 'Northern Taste', birthYear: 1971, sex: '牡', birthCountry: '米国', subOutput: 9, tier: 'S' },
    { id: 302, nameJp: 'アンバーシャダイ', birthYear: 1977, sex: '牡', sireRaw: 'ノーザンテースト', sireId: 301, birthCountry: '日本', subOutput: 7 },
    { id: 303, nameJp: 'メジロライアン', birthYear: 1987, sex: '牡', sireRaw: 'アンバーシャダイ', sireId: 302, birthCountry: '日本', subOutput: 8, tier: 'S' },
    { id: 401, nameJp: 'サンデーサイレンス', nameEn: 'Sunday Silence', birthYear: 1986, sex: '牡', sireRaw: 'Halo(USA)', birthCountry: '米国', subOutput: 10, tier: 'S' },
    { id: 402, nameJp: 'シラユキヒメ', birthYear: 1996, sex: '牝', sireRaw: 'サンデーサイレンス', sireId: 401, coat: '白毛', subOutput: 7 },
    { id: 403, nameJp: 'ソダシ', birthYear: 2018, sex: '牝', damRaw: 'ブチコ', ped2: ['クロフネ', 'シラユキヒメ', 'キングカメハメハ', 'シラユキヒメ'], coat: '白毛', subOutput: 8, tier: 'S' },
    { id: 501, nameJp: 'シアトルスルー', nameEn: 'Seattle Slew', birthYear: 1974, sex: '牡', birthCountry: '米国', speed: 77, s7: 'S,S+,A+,S,A,S+,A' },
    {
      id: 601, nameJp: 'トウメイ', birthYear: 1966, sex: '牝', birthCountry: '日本', subOutput: 8,
      sireRaw: 'ヒンドスタン', damRaw: 'トシマンナ',
      ped2: ['Bois Roussel', 'Sonibai', 'ライジングフレーム', 'トシハヤ'],
      ped3: ['Vatout', 'Plucky Liege', 'Solario', 'Udaipur', 'The Phoenix', 'Admirable', 'トサミドリ', '第弐トシハヤ']
    },
    {
      id: 602, nameJp: 'グランス', nameEn: 'Glance', birthYear: 1962, sex: '牝', birthCountry: '米国', subOutput: 7,
      sireRaw: 'Grey Sovereign', damRaw: 'Anthracite',
      ped2: ['Nasrullah', 'Kong', 'Hyperion', 'ColdDamX'],
      ped3: ['Nearco', 'Mumtaz Begum', 'Baytown', 'Clang', 'Gainsborough', 'Selene', 'Hyperion', 'ColdDamY']
    }
  ],
  extAncestors: [],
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
function test(id, fn) { fn(); passed++; console.log(` [PASS] ${id}`); }

console.log('=== WP10 2026 V5.5.0 110-Group Golden Regression Suite ===');
const g = buildGraphIndex(MOCK_CTX, true);

test('B-01 トキノミノル×オーハヤブサ (ニックス/底線活性/安全非ST/活力源化/基準交配)', () => {
  const r = calcBreedingV51(MOCK_CTX.ranch[0], MOCK_CTX.ranch[2], { graph: g, estKijun: true }, MOCK_CTX);
  assert.equal(r.forbidden, false);
  assert.equal(r.hasBlockedST, false);
  assert.ok(r.breakdown.some((x) => x.includes('ニックス')));
  assert.ok(r.breakdown.some((x) => x.includes('母父')));
  assert.ok(!r.breakdown.some((x) => x.includes('底線活性')));
  assert.ok(r.breakdown.some((x) => x.includes('基準交配(預估+2)')));
});

test('B-02 雙三冠 (&&) 才給 +4，單方三冠必為 +0', () => {
  const damNo3C = Object.assign({}, MOCK_CTX.ranch[2], { hasTripleCrown: false });
  const damWith3C = Object.assign({}, MOCK_CTX.ranch[2], { hasTripleCrown: true });
  const rSingle = calcBreedingV51(MOCK_CTX.ranch[1], damNo3C, { graph: g }, MOCK_CTX);
  const rDouble = calcBreedingV51(MOCK_CTX.ranch[1], damWith3C, { graph: g }, MOCK_CTX);
  assert.ok(!rSingle.breakdown.some((x) => x.includes('3冠配合')));
  assert.ok(rDouble.breakdown.some((x) => x.includes('3冠配合')));
  assert.equal(rDouble.explosion - rSingle.explosion, 4);
});

test('B-03 活力滿10與ドラマ融合抽離爆發力，計入綜合建議分', () => {
  const damBase = { nameJp: '測試母', birthYear: 1970, sex: '牝', sireRaw: 'ナスルーラ', subOutput: 8, vitality: 0, dramaFactor: '' };
  const damFull = Object.assign({}, damBase, { vitality: 10, dramaFactor: '有' });
  const r1 = calcBreedingV51(MOCK_CTX.ranch[1], damBase, { graph: g }, MOCK_CTX);
  const r2 = calcBreedingV51(MOCK_CTX.ranch[1], damFull, { graph: g }, MOCK_CTX);
  assert.equal(r1.explosion, r2.explosion);
  assert.ok(r2.compositeScore > r1.compositeScore);
  assert.equal(r2.adviceBadges.length, 2);
});

test('B-04 ⛔ 種付不可紅牌（父=母父 & 父父=母父）', () => {
  const gloria = { nameJp: 'グローリアスソング', birthYear: 1976, sex: '牝', sireRaw: 'ヘイロー', subOutput: 10 };
  assert.equal(calcBreedingV51(MOCK_CTX.ranch[3], gloria, { graph: g }, MOCK_CTX).forbidden, true);
  const tokDaughter = { nameJp: 'トキ娘', birthYear: 1968, sex: '牝', sireRaw: 'トキノミノル', subOutput: 9 };
  assert.equal(calcBreedingV51(MOCK_CTX.ranch[1], tokDaughter, { graph: g }, MOCK_CTX).forbidden, true);
});

test('B-05 1968 避 ST ＆ Sir Gaylord 1975前/1976後轉性預警', () => {
  const ribotDam = { nameJp: 'リボー娘', birthYear: 1970, sex: '牝', sireRaw: 'リボー', subOutput: 8 };
  assert.equal(calcBreedingV51(MOCK_CTX.ranch[0], ribotDam, { graph: g }, MOCK_CTX).hasBlockedST, true);
  assert.ok(g.getShiftWarn({ nameJp: 'SG74', birthYear: 1974, sex: '牝', sireRaw: 'サーゲイロード' }).includes('安全'));
  assert.ok(g.getShiftWarn({ nameJp: 'SG77', birthYear: 1977, sex: '牝', sireRaw: 'サーゲイロード' }).includes('轉 ST'));
});

test('B-06 劇本B SP 昇華成立', () => {
  const spSire = { nameJp: 'ボールド系父', birthYear: 1970, sex: '牡', sireRaw: 'ボールドルーラー', damRaw: '母A', ped2: ['ナスルーラ', 'M1', 'ボールドルーラー', 'M2'], ped3: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] };
  const spDam = { nameJp: 'ボールド系母', birthYear: 1970, sex: '牝', sireRaw: 'ボールドルーラー', damRaw: '母B', ped2: ['ナスルーラ', 'M3', 'N1', 'N2'], ped3: ['I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'] };
  const rB = calcBreedingV51(spSire, spDam, { graph: g, preset: 'presetB' }, MOCK_CTX);
  assert.ok(rB.breakdown.some((x) => x.includes('SP昇華')));
});

test('B-07 4 大先天稀有毛色支援加成 (08表參數驅動・移除派手な毛色) 與遺傳推算', () => {
  assert.equal(parseCoatInfo('白毛', MOCK_CTX).maxBonus, 30);
  assert.equal(parseCoatInfo('栗毛｜派手な毛色', MOCK_CTX).maxBonus, 0);
  assert.equal(parseCoatInfo('尾花栗毛', MOCK_CTX).maxBonus, 16);
  assert.equal(parseCoatInfo('尾栗', MOCK_CTX).maxBonus, 16);
  assert.equal(parseCoatInfo('尾花栃栗毛', MOCK_CTX).maxBonus, 16);
  assert.equal(parseCoatInfo('芦毛', MOCK_CTX).maxBonus, 8);
  assert.ok(evaluateCoatBreeding('白毛', '鹿毛', MOCK_CTX).hasRarePotential);
});

test('B-08 父子 3~35 歲防同名馬撞車 & PS5 五十音排序', () => {
  const child = MOCK_CTX.master[2];
  assert.equal(g.lookupParent(child.sireRaw, child.birthYear, null, '牡').birthYear, 1955);
  assert.ok(compareGojuon('アキラ', 'ヘイロー') < 0);
});

const makeFleet = () => [
  { nameJp: 'アキラエルベス', birthYear: 1969, age: 3, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 3000, role: '👑主力王牌', density: '一般', growth: '早め', g1Wins: 0, schedule: [] },
  { nameJp: 'ヘイロー', birthYear: 1969, age: 3, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: '🔥魔改異質種馬', density: '一般', growth: '早め', g1Wins: 0, schedule: [] },
  { nameJp: 'マイチャーマー', birthYear: 1969, age: 3, sex: '牝', origin: 'JP', turf: '×', dirt: '◎', minDist: 1600, maxDist: 2400, role: '💎魔改史實母馬', density: '一般', growth: '早め鍋底', g1Wins: 6, schedule: [] },
  { nameJp: 'ナンバードアカウント', birthYear: 1969, age: 3, sex: '牝', origin: 'JP', turf: '×', dirt: '◎', minDist: 1600, maxDist: 2400, role: '💎魔改史實母馬', density: '一般', growth: '早熟鍋底', g1Wins: 5, schedule: [] },
  { nameJp: 'アキラチャポサ', birthYear: 1970, age: 2, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2500, role: '👑主力王牌', density: '寬鬆', debut2yoApproved: true, debut2yoWeek: '6月3週', g1Wins: 0, schedule: [] },
  { nameJp: '未核准2歳', birthYear: 1970, age: 2, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: '🛡️次等支線', density: '寬鬆', debut2yoApproved: false, debut2yoWeek: '6月3週', g1Wins: 0, schedule: [] }
];

test('S-01 四波次田忌零撞場排程', () => {
  const fl = makeFleet();
  autoScheduleFourWaves(fl, MOCK_CTX.races, { g1Only: true }, MOCK_CTX);
  const seen = new Set();
  fl.forEach((h) => h.schedule.forEach((s) => { assert.ok(!seen.has(s.name)); seen.add(s.name); }));
});

test('S-02 🚀 零撞場艦隊自動入座', () => {
  const fl = makeFleet();
  autoSeatZeroCollisionFleet(fl, MOCK_CTX.races, MOCK_CTX.ps5Templates, MOCK_CTX);
  assert.equal(fl[1].templateId, '3M4');
  assert.equal(fl[2].templateId, '3F3');
});

test('S-03 原子三冠與單馬戰績 (Jpn1=0.5 實質 G1)', () => {
  const fl = makeFleet();
  fl[0].schedule = [{ name: '皐月賞', absWeek: 15 }, { name: '東京優駿（日本ダービー）', absWeek: 20 }, { name: '菊花賞', absWeek: 40 }, { name: 'ジャパンダートクラシック', absWeek: 37 }];
  const st = calcHorseScheduleStats(fl[0], MOCK_CTX.races);
  assert.equal(st.effG1, 3.5);
  assert.equal(st.achieved3C.length, 1);
});

test('S-04 2歲未核准 (0場) ＆ 出道週前攔截', () => {
  const fl = makeFleet();
  autoScheduleFourWaves(fl, MOCK_CTX.races, { g1Only: true }, MOCK_CTX);
  assert.equal(fl[5].schedule.length, 0);
  fl[4].schedule.forEach((s) => assert.ok(s.absWeek >= 23));
});

test('S-05 52週月尺甘特圖 (✈️移動與🌿空檔放牧)', () => {
  const h = makeFleet()[0];
  h.schedule = [{ name: '皐月賞', absWeek: 15 }, { name: '凱旋門賞', absWeek: 37 }];
  const allTypes = buildGantt52Weeks(h, MOCK_CTX.races, MOCK_CTX).flatMap((m) => m.entries.map((e) => e.type));
  assert.ok(allTypes.includes('fly') && allTypes.includes('graze'));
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
  assert.equal(isHorseEligibleForRace(h, MOCK_CTX.races[0], MOCK_CTX), false);
  const txt = buildPs5RotationCopyText(Object.assign({}, makeFleet()[0], { schedule: [{ name: '皐月賞', absWeek: 15 }, { name: '凱旋門賞', absWeek: 37 }] }), MOCK_CTX.races, MOCK_CTX);
  assert.ok(txt.includes('PS5 ローテーション') && txt.includes('✈️海外遠征'));
});

test('D-01 V5.2 關鍵模組與獨立我的牧場檔案完整存在', () => {
  ['gas/01_API_Auth_Lock.js', 'gas/02_Sheets_IO.js', 'gas/03_Sync_Repair_Menu.js', 'web/js/ui_my_ranch.js', 'web/js/ui_ranch_modal.js', 'web/js/ui_schedule_modal.js'].forEach((p) => {
    assert.ok(fs.existsSync(p), 'Missing ' + p);
  });
});

test('D-02 01 表 41 欄契約與 GAS 單檔 <= 35KB 檢查', () => {
  ['gas/01_API_Auth_Lock.js', 'gas/02_Sheets_IO.js', 'gas/03_Sync_Repair_Menu.js'].forEach((p) => {
    const stat = fs.statSync(p);
    assert.ok(stat.size <= 35840, `${p} exceeds 35KB: ${stat.size}`);
    const txt = fs.readFileSync(p, 'utf8');
    for (const ch of txt) assert.ok(ch.codePointAt(0) <= 0xFFFF, `4-byte char found in ${p}`);
  });
  const g1 = fs.readFileSync('gas/01_API_Auth_Lock.js', 'utf8');
  assert.ok(g1.includes("'毛色'") && g1.includes('checkSyncDigest') && g1.includes('renameHorseCascade'));
});

test('D-03 CP1252+Latin1 雙重亂碼清洗歸零驗證', () => {
  assert.equal(cleanMojibake('\u00f0\u0178\u201d\u00a5測試\u00f0\u009f\u0091\u0091'), '🔥測試👑');
});

test('D-04 安全紅線（0 硬編碼 Gmail、doGet 僅 health）', () => {
  const g1 = fs.readFileSync('gas/01_API_Auth_Lock.js', 'utf8');
  assert.ok(!/@gmail\.com/i.test(g1) && g1.includes("action === 'health'"));
});

test('D-05 Service Worker Network-First 策略含 ui_my_ranch.js', () => {
  const sw = fs.readFileSync('web/sw.js', 'utf8');
  assert.ok(sw.includes('__BUILD_HASH__') && sw.includes('ui_my_ranch.js'));
});

test('V52-01 normKey() 自動剝除 (USA)/(GB)/(IRE) 國籍括號不斷鍊', () => {
  assert.equal(normKey('Halo(USA)'), normKey('Halo'));
  assert.equal(normKey('Secretariat (USA)'), normKey('Secretariat'));
  assert.equal(normKey('Grey Sovereign (GB)'), normKey('Grey Sovereign'));
});

test('V52-02 全域雙語鐵律（未買外國馬=英文、已買=雙語、純日本馬絕不翻英文）', () => {
  const unownedForeign = MOCK_CTX.master.find((x) => x.id === 501);
  const f1 = formatHorseName(unownedForeign, { owned: false, langMode: 'ps5' }, MOCK_CTX);
  assert.equal(f1.primary, 'Seattle Slew');
  assert.equal(f1.secondary, '');
  const f2 = formatHorseName(MOCK_CTX.ranch[3], { owned: true, langMode: 'ps5' }, MOCK_CTX);
  assert.equal(f2.primary, 'ヘイロー');
  assert.equal(f2.secondary, 'Halo');
  const f3 = formatHorseName(MOCK_CTX.ranch[0], { owned: true, langMode: 'bilingual' }, MOCK_CTX);
  assert.equal(f3.primary, 'トキノミノル');
  assert.equal(f3.secondary, '');
});

test('V52-03 封殺史實馬遞迴屏蔽全子孫後代（含 Northern Taste 2代孫與 SS 3代白毛ソダシ）', () => {
  const ban = buildBannedDescendantSet(MOCK_CTX);
  assert.ok(ban.bannedKeys.has(normKey('ノーザンテースト')));
  assert.ok(ban.bannedKeys.has(normKey('アンバーシャダイ')), '1st gen NT son must be banned');
  assert.ok(ban.bannedKeys.has(normKey('メジロライアン')), '2nd gen NT grandson must be banned');
  assert.ok(ban.bannedKeys.has(normKey('シラユキヒメ')), 'SS daughter must be banned');
  assert.ok(ban.bannedKeys.has(normKey('ソダシ')), 'SS granddaughter via ped2 must be banned');
  assert.ok(!ban.bannedKeys.has(normKey('シアトルスルー')), 'Unrelated horse must NOT be banned');
  const imp = previewBanImpact(MOCK_CTX.master.find((x) => x.id === 401), MOCK_CTX);
  assert.equal(imp.whiteCount, 2);
});

test('V52-04 血統缺洞絕不虛計「血脈活性化 8」並回傳缺格數', () => {
  const holeDam = { nameJp: '缺洞母馬', birthYear: 1962, sex: '牝', sireRaw: 'ナスルーラ', damRaw: '' };
  const r = calcBreedingV51(MOCK_CTX.ranch[0], holeDam, { graph: g }, MOCK_CTX);
  assert.ok(r.missingPedCount >= 6, 'Must report missing pedigree slots');
  assert.ok(r.bloodCount < 8, 'Missing slots must NOT inflate bloodCount to 8!');
});

test('V52-05 三洲同區配種檢核（JP種馬配US母馬標示 regionMismatch=true）', () => {
  const rSame = calcBreedingV51(MOCK_CTX.ranch[0], MOCK_CTX.ranch[2], { graph: g }, MOCK_CTX);
  const rDiff = calcBreedingV51(MOCK_CTX.ranch[0], MOCK_CTX.ranch[6], { graph: g }, MOCK_CTX);
  assert.equal(rSame.regionMismatch, false);
  assert.equal(rDiff.regionMismatch, true);
});

test('V52-06 自家始祖自動世代計算（始祖0代 / 1代 / 2代）與 👑主力標籤', () => {
  assert.equal(calcFounderGeneration(MOCK_CTX.ranch[0], MOCK_CTX), 0);
  assert.equal(calcFounderGeneration(MOCK_CTX.ranch[1], MOCK_CTX), 1);
  assert.equal(calcFounderGeneration(MOCK_CTX.ranch[5], MOCK_CTX), 2);
  assert.equal(isAceHorse(MOCK_CTX.ranch[1]), true);
  assert.equal(toggleAceTagInNote('備註', true), '[👑主力] 備註');
  assert.equal(toggleAceTagInNote('[👑主力] 備註', false), '備註');
});

test('V52-07 小馬命名助手：主線 アキラトキーマイ / 2代去アキラ / 異質父ー母ー序 / 防ーー與9字上限', () => {
  const s1 = generateFoalNameSuggestions('トキノミノル', 'マイチャーマー', {}, MOCK_CTX);
  assert.equal(s1.isMainline, true);
  assert.ok(s1.suggestions[0].name.startsWith('アキラトキーマイ'));
  assert.ok(countPs5Chars(s1.suggestions[0].name) <= 9);

  const s2 = generateFoalNameSuggestions('アキラエルベス', 'マイチャーマー', {}, MOCK_CTX);
  assert.equal(s2.isMainline, true);
  assert.ok(s2.suggestions[0].name.startsWith('アキラエルーマイ'), 'Gen 2 must strip アキラ prefix!');

  const s3 = generateFoalNameSuggestions('ノーザンダンサー', 'グランス', {}, MOCK_CTX);
  assert.equal(s3.isMainline, false);
  assert.ok(!s3.suggestions[0].name.includes('ーー'), 'Must never produce double dash ーー');
  assert.ok(countPs5Chars(s3.suggestions[0].name) <= 9);
});

test('V52-08 三洲繁殖容量上限（JP25 / US15 / EU15 = 55格）計算正確', () => {
  const cap = calcBroodmareCapacityForecast(MOCK_CTX);
  assert.equal(cap.caps.JP, 25);
  assert.equal(cap.caps.US, 15);
  assert.equal(cap.caps.EU, 15);
  assert.equal(cap.totalCap, 55);
  assert.equal(cap.used.JP, 2);
  assert.equal(cap.used.US, 1);
});

test('V52-09 排程鎖定衝突偵測與「🔧保留鎖定・避讓重排」歸零撞場', () => {
  const fl = makeFleet();
  fl[0].locked = true;
  fl[0].schedule = [{ name: '皐月賞', absWeek: 15, pinned: true }];
  fl[1].locked = false;
  fl[1].schedule = [{ name: '皐月賞', absWeek: 15, pinned: false }];
  assert.equal(detectScheduleCollisions(fl).length, 1);
  const res = resolveCollisionsKeepLocked(fl, MOCK_CTX.races, { g1Only: true }, MOCK_CTX);
  assert.equal(res.afterCount, 0);
  assert.ok(fl[0].schedule.some((s) => s.name === '皐月賞'), 'Locked horse race must remain untouched');
  assert.ok(!fl[1].schedule.some((s) => s.name === '皐月賞'), 'Unlocked horse must avoid collision');
});

test('V52-10 官方 +4 三冠獎盃牆 (#12) 與 8 勝金殿堂達標條 (#15)', () => {
  const fl = makeFleet();
  fl[0].g1Wins = 5;
  fl[0].schedule = [{ name: '皐月賞', absWeek: 15 }, { name: '東京優駿（日本ダービー）', absWeek: 20 }, { name: '菊花賞', absWeek: 40 }];
  const wall = buildTripleCrownTrophyWall(fl, MOCK_CTX.races);
  assert.ok(wall.some((w) => w.name.includes('クラシック3冠') && w.status === 'done'));
  const hof = calcHallOfFameProgress(fl[0], MOCK_CTX.races);
  assert.equal(hof.totalEffG1, 8);
  assert.equal(hof.ready, true);
});

test('V52-11 賽馬娘繁中官譯徽章 (#5) 與歷史事件防線雷達 (#9)', () => {
  assert.equal(getUmaTwName('ハイセイコー'), '俳成功');
  assert.equal(getUmaTwName('シンボリルドルフ'), '魯道夫象徵');
  const alerts1985 = getHistoricalAlertsForYear(1985);
  assert.ok(alerts1985.some((a) => a.year === 1986 && a.title.includes('Sunday Silence')));
});

test('V52-12 主庫 s7 獨立七角精簡字串解析相容驗證', () => {
  const hx = extractMasterHex7(MOCK_CTX.master.find((x) => x.id === 501));
  assert.equal(hx.shunpatsu, 'S');
  assert.equal(hx.konjo, 'S+');
  assert.equal(hx.kenko, 'A');
  assert.equal(hx.seishin, 'S+');
});

test('V52-13 08表異質副系未買時雙語引擎正確反查英文名', () => {
  const f = formatHorseName('ミスタープロスペクター', { owned: false, langMode: 'ps5' }, MOCK_CTX);
  assert.equal(f.primary, 'Mr. Prospector');
  const f2 = formatHorseName('ブラッシンググルーム', { owned: false, langMode: 'ps5' }, MOCK_CTX);
  assert.equal(f2.primary, 'Blushing Groom');
});

test('V522-01 01牧場馬自動繼承主庫 ped2/ped3（トウメイ缺格歸零 14/14 完整）', () => {
  const ranchTomei = MOCK_CTX.ranch[7];
  assert.equal(ranchTomei.ped2, undefined);
  const p = g.resolvePed3(ranchTomei);
  assert.equal(p.missingCount, 0, 'Ranch horse must inherit full 14/14 pedigree from master');
  assert.equal(p.missingGen2Count, 0);
  assert.equal(p.mf.nameJp, 'ライジングフレーム');
});

test('V522-02 自家次世代幼駒跨過牧場母馬不斷鍊（自動繼承母馬 m.ped2 至 g3Objs）', () => {
  const ownFoal = { nameJp: 'アキラトウメイ', birthYear: 1974, sex: '牝', sireRaw: 'トキノミノル', damRaw: 'トウメイ', region: 'JP' };
  const p = g.resolvePed3(ownFoal);
  assert.equal(p.m.nameJp, 'トウメイ');
  assert.equal(p.mf.nameJp, 'ヒンドスタン');
  assert.equal(p.mm.nameJp, 'トシマンナ');
  assert.equal(p.g3Objs[4].nameJp, 'Bois Roussel');
  assert.equal(p.g3Objs[6].nameJp, 'ライジングフレーム');
  assert.equal(p.missingGen2Count, 0);
});

test('V522-03 34國後綴剝除（CHI/SWI/URU）＋ 英日別名雙向橋接解析', () => {
  assert.equal(normKey('Consentida(CHI)'), normKey('Consentida'));
  assert.equal(normKey('Karamea (SWI)'), normKey('Karamea'));
  assert.equal(normKey('El Gran Senor(URU)'), normKey('El Gran Senor'));
  const hitByEn = g.lookupHorse('Glance', 1962);
  assert.ok(hitByEn && hitByEn.nameJp === 'グランス');
});

test('V522-04 ped2 祖輩自動反掛 ped3 父馬，getSysOfHorse() 精準追溯親系統不落入 UNK_', () => {
  const glance = MOCK_CTX.master.find((x) => x.id === 602);
  const p = g.resolvePed3(glance);
  const mmSys = g.getSysOfHorse(p.mm);
  assert.ok(mmSys && mmSys.jp === 'ハイペリオン', 'mm node from ped2 must resolve parent system via ped3 sire!');
});

test('V522-05 兩段式誠實血統提示：不洗版紅字 warnings，改列低調 pedHints', () => {
  const onlyGen4MissDam = {
    nameJp: '祖輩齊全4代缺母', birthYear: 1964, sex: '牝', sireRaw: 'ナスルーラ', damRaw: '某母',
    ped2: ['Nearco', 'Mumtaz Begum', 'Hyperion', 'ColdDamZ'],
    ped3: ['', '', '', '', '', '', '', ''], region: 'JP'
  };
  const r = calcBreedingV51(MOCK_CTX.ranch[0], onlyGen4MissDam, { graph: g }, MOCK_CTX);
  assert.equal(r.missingDamGen2, 0);
  assert.equal(r.missingDamGen3, 8);
  assert.ok(!r.warnings.some((w) => w.includes('母血統缺')), 'Missing ped slots must NOT pollute red warnings');
  assert.ok(r.pedHints.some((h) => h.includes('不影響活性化')), 'Should emit subtle gen4 hint');

  const gen2MissDam = { nameJp: '祖輩缺洞母', birthYear: 1962, sex: '牝', sireRaw: 'ナスルーラ', damRaw: '', region: 'JP' };
  const r2 = calcBreedingV51(MOCK_CTX.ranch[0], gen2MissDam, { graph: g }, MOCK_CTX);
  assert.ok(r2.missingDamGen2 > 0);
  assert.ok(!r2.warnings.some((w) => w.includes('母血統缺')));
  assert.ok(r2.pedHints.some((h) => h.includes('活性化保守計')));
});

test('V522-06 我的牧場「🏇現役馬」卡片已補齊 🧬血統展開按鈕與 3/4 代血統樹', () => {
  const mr = fs.readFileSync('web/js/ui_my_ranch.js', 'utf8');
  assert.ok(mr.includes('act_${idx}') && mr.includes('renderPedigreeTreeHtml(pedTarget'), 'Active horse card must render pedigree tree');
});

test('V522-07 classifyMasterSource() 正確辨識主庫 sources 複數陣列之純繁殖母馬與外部祖先', () => {
  const brood = classifyMasterSource({ nameJp: 'ソング', birthYear: 1964, sex: '牝', speed: 60, birthCountry: '米国', retireRaceYear: 1967, sources: ['繁殖史實馬'] });
  assert.equal(brood.isBroodmareOnly, true);
  assert.equal(brood.isExternalAncestor, false);
  assert.equal(brood.directBuyYear, 1968);
  assert.equal(brood.region, 'US');

  const raceJp = classifyMasterSource({ nameJp: 'トウメイ', birthYear: 1966, sex: '牝', speed: 70, birthCountry: '日本', sources: ['日本馬'] });
  assert.equal(raceJp.isBroodmareOnly, false);
  assert.equal(raceJp.region, 'JP');

  const ext = classifyMasterSource({ nameJp: 'Anthracite', birthYear: 1953, sex: '牝', sources: ['外部祖先'] });
  assert.equal(ext.isBroodmareOnly, false);
  assert.equal(ext.isExternalAncestor, true);
});

test('V53-01 P0-2 bossRadar 解析支援 {region, text:"馬A / 馬B"} 格式並產出完整魔王集合', () => {
  const mockMeta = {
    bossRadar: {
      '1973': [
        { region: 'JP', text: 'タケホープ / ハイセイコー / アンジェリカ' },
        { region: 'US', text: '🔥セクレタリアト / 🔥ミスタープロスペクター / 🔥ダーリア' }
      ]
    }
  };
  const entries = parseBossRadarEntries(mockMeta, 1973);
  assert.equal(entries.length, 6);
  assert.equal(entries.filter((x) => x.isSuperBoss).length, 3);
  const set = buildBossRadarNameSet(mockMeta);
  assert.equal(set.size, 6);
  assert.ok(set.has(normKey('セクレタリアト')) && set.has(normKey('ハイセイコー')));
});

test('V53-02 P0-10 始祖條件③ founderRegSires 嚴格只計自家始祖血脈種馬（不誤計 Halo 副線）', () => {
  const dash = calcFleetDashboardStats(Object.assign({}, MOCK_CTX, { activeHorses: makeFleet() }));
  assert.equal(dash.regSires.JP, 2);
  assert.equal(dash.regSires.US, 1);
  assert.equal(dash.founderRegSires.JP, 2);
  assert.equal(dash.founderRegSires.US, 0);
});

test('V53-03 P0-8 buildMasterHexPayload() 區分 Edit流(79/S+) 與 原味不修改流(原SP+s7七角)', () => {
  const seattle = MOCK_CTX.master.find((x) => x.id === 501);
  const rawHex = buildMasterHexPayload(seattle, false);
  assert.equal(rawHex.spGrade, '77');
  assert.equal(rawHex.shunpatsu, 'S');
  assert.equal(rawHex.konjo, 'S+');
  assert.equal(rawHex.kenko, 'A');
  assert.equal(rawHex.seishin, 'S+');
  const maxHex = buildMasterHexPayload(seattle, true);
  assert.equal(maxHex.spGrade, '79');
  assert.equal(maxHex.shunpatsu, 'S+');
  assert.equal(maxHex.kenko, 'S+');
});

test('V53-04 GAS V5.3 契約（P0-4退役保留base.note / P0-5不誤抓在籍繁殖馬 / P0-9千分位 / batchUpdateRegion / addSystem）', () => {
  const g1 = fs.readFileSync('gas/01_API_Auth_Lock.js', 'utf8');
  const g2 = fs.readFileSync('gas/02_Sheets_IO.js', 'utf8');
  const g3 = fs.readFileSync('gas/03_Sync_Repair_Menu.js', 'utf8');
  assert.ok(g1.includes('batchUpdateRegion') && g1.includes('addSystem') && g1.includes('CHI|SWI|URU'));
  assert.ok(g2.includes('parseCleanInt_') && g2.includes('prevNote') && g2.includes('apiAddSystem_'));
  assert.ok(g3.includes("st === '現役中'") && !g3.includes("st === '在籍中'"));
});

test('V53-05 查馬百科複選篩選＋進階抽屜＋Windows ⚪芦毛與全站 Edit流＋V5.4.x 血統引擎就位', () => {
  const enc = fs.readFileSync('web/js/ui_encyclopedia.js', 'utf8');
  const eg = fs.readFileSync('web/js/engine_graph.js', 'utf8');
  const idx = fs.readFileSync('web/index.html', 'utf8');
  assert.ok(enc.includes('enSourceChips') && enc.includes('enAdvDrawer') && enc.includes('buildBossRadarNameSet'));
  assert.ok(eg.includes('⚪芦毛') && !eg.includes('🩵') && !eg.includes('派手な毛色'));
  assert.ok(idx.includes('globalEditMode') && /V5\.[45]\.[0-9]/.test(idx) && idx.includes('engine_dict.js') && idx.includes('engine_pedigree.js'));
});

test('V53-06 排程頁 P0-6 未存變更防蒸發保護＋現役馬 🧬血統樹＋牧場批次移區就位', () => {
  const sc = fs.readFileSync('web/js/ui_schedule.js', 'utf8');
  const mr = fs.readFileSync('web/js/ui_my_ranch.js', 'utf8');
  const api = fs.readFileSync('web/js/api.js', 'utf8');
  assert.ok(sc.includes('SC.dirty') && sc.includes('!SC.dirty && r.activeHorses') && sc.includes('renderPedigreeTreeHtml(pedTarget'));
  assert.ok(mr.includes('batchUpdateRegion') && mr.includes('mrBatchApply'));
  assert.ok(api.includes('checkRemoteGzFreshnessInBackground') && api.includes('master_gz_sig'));
});

test('V531-01 アホヌラ 2 字毛色簡寫轉全名 ＋ サッカーボーイ 史實覆寫尾花栃栗毛 ＋ 全站 10 色徽章', () => {
  assert.equal(normalizeCoatName('尾栗'), '尾花栗毛');
  assert.equal(normalizeCoatName('尾栃'), '尾花栃栗毛');
  assert.equal(normalizeCoatName('黒鹿'), '黒鹿毛');
  assert.equal(normalizeCoatName('青鹿'), '青鹿毛');
  assert.equal(normalizeCoatName('栃栗'), '栃栗毛');
  assert.equal(normalizeCoatName('栃栗', { nameJp: 'サッカーボーイ' }), '尾花栃栗毛');
  assert.equal(ALL_10_COATS.length, 10);
  const sbInfo = parseCoatInfo('栃栗', MOCK_CTX, { nameJp: 'サッカーボーイ' });
  assert.equal(sbInfo.isRare, true);
  assert.equal(sbInfo.maxBonus, 16);
  assert.ok(renderCoatBadgesHtml('黒鹿', true, MOCK_CTX).includes('b-coat-dark'));
  assert.ok(renderCoatBadgesHtml('鹿毛', true, MOCK_CTX).includes('b-coat-std'));
});

test('V531-02 嚴格 疾風(+6)/真疾風(+12) 與 稲妻(+6)/真稲妻(+12) 判定（絕不誤傷全S+魔改馬）', () => {
  const sireDark = { nameJp: 'TestDarkS', birthYear: 1970, sex: '牡', coat: '黒鹿', shunpatsu: 'D+', konjo: 'A' };
  const damDark = { nameJp: 'TestDarkD', birthYear: 1970, sex: '牝', coat: '青毛', shunpatsu: 'D', konjo: 'S' };
  const resShinShippu = calcBreedingV51(sireDark, damDark, { preset: 'presetA' }, MOCK_CTX);
  assert.ok(resShinShippu.breakdown.some((b) => b.includes('真疾風配合 (+12)')), 'Both dark coats + Konjo>=A & Shun<=D+ -> +12');

  const damBay = Object.assign({}, damDark, { coat: '鹿毛' });
  const resShippu = calcBreedingV51(sireDark, damBay, { preset: 'presetA' }, MOCK_CTX);
  assert.ok(resShippu.breakdown.some((b) => b.includes('疾風配合 (+6)')), 'Mixed coat + Konjo>=A & Shun<=D+ -> +6');

  const sireLight = { nameJp: 'TestLightS', birthYear: 1970, sex: '牡', coat: '白毛', shunpatsu: 'S', konjo: 'D+' };
  const damLight = { nameJp: 'TestLightD', birthYear: 1970, sex: '牝', coat: '芦毛', shunpatsu: 'A', konjo: 'E' };
  const resShinInazuma = calcBreedingV51(sireLight, damLight, { preset: 'presetA' }, MOCK_CTX);
  assert.ok(resShinInazuma.breakdown.some((b) => b.includes('真稲妻配合 (+12)')), 'Both white/gray + Shun>=A & Konjo<=D+ -> +12');

  const editedS = { nameJp: 'EditS', birthYear: 1970, sex: '牡', coat: '黒鹿毛', shunpatsu: 'S+', konjo: 'S+' };
  const editedD = { nameJp: 'EditD', birthYear: 1970, sex: '牝', coat: '青毛', shunpatsu: 'S+', konjo: 'S+' };
  const resEdit = calcBreedingV51(editedS, editedD, { preset: 'presetA' }, MOCK_CTX);
  assert.equal(resEdit.shippuHit, null, 'Full S+ edited horses must NEVER falsely trigger Shippu/Inazuma');
});

test('V531-03 單檔輕量化檢核（engine_graph.js 解耦 engine_dict.js <= 38KB）＋ GAS 01 表移除派手な毛色', () => {
  const egSize = fs.statSync('web/js/engine_graph.js').size;
  const edSize = fs.statSync('web/js/engine_dict.js').size;
  assert.ok(egSize <= 39000 && edSize <= 20000, `engine_graph=${egSize}, engine_dict=${edSize}`);
  const g3 = fs.readFileSync('gas/03_Sync_Repair_Menu.js', 'utf8');
  const rm = fs.readFileSync('web/js/ui_ranch_modal.js', 'utf8');
  assert.ok(!g3.includes('派手な毛色') && !rm.includes('派手な毛色'));
});

runV540Tests(test, MOCK_CTX);
runV541Tests(test, MOCK_CTX);
runV542Tests(test, MOCK_CTX);
runV543Tests(test, MOCK_CTX);
runV550Tests(test, MOCK_CTX);
runV551Tests(test, MOCK_CTX);
runV552Tests(test, MOCK_CTX);
runV560Tests(test);
runV562aTests(test);
runV562bTests(test);
test('V571-01 排程頁 📋ローテ 點擊改為彈窗直接顯示賽程文字＋一鍵複製/全選/ESC', () => {
  const sc = fs.readFileSync('web/js/ui_schedule.js', 'utf8');
  assert.ok(sc.includes('openModalWithHistory') && sc.includes('closeTopModal') && sc.includes('openRotationCopyModal'));
  assert.ok(sc.includes('rotCopyText') && sc.includes('rotCopyBtn') && sc.includes('rotSelectBtn') && sc.includes('openRotationCopyModal(h, races)'));
  assert.ok(sc.includes('escHtml(txt)') && sc.includes("e.key === 'Escape'"));
});

runV570Tests(test);
runV580Tests(test);
runV604P1Tests(test);
for (const [f, fn] of [['golden_v604.mjs','runV604Tests'],['golden_v605.mjs','runV605Tests'],['golden_v607_p1.mjs','runV607P1Tests'],['golden_v607_p2.mjs','runV607P2Tests'],['golden_v607_p3.mjs','runV607P3Tests'],['golden_v608.mjs','runV608Tests'],['golden_v609.mjs','runV609Tests']]) if (fs.existsSync('tests/'+f)) (await import('./'+f))[fn](test);

console.log(`\nALL ${passed} GOLDEN TESTS PASSED! (WP10 2026 V5.5.0)`);
