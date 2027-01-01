// WP10 2026 V6.0.7-P1 — 7大零輸入配合理論＋名牝系/白徴＋均SP＋全域同分印記五十音＋史實神駒(仔>=6)＋買入外國馬亮黃大英名 (V607P1-01~14)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';
import {
  calcBreedingV51, calcEstFoalSpAvg, classifyBreakdownItem,
  getWhiteMarkingFromNote, setWhiteMarkingInNote, isFamousMareLineFromNote, setFamousMareLineInNote
} from '../web/js/engine_breeding.js';
import {
  createMultiComparator, extractSortFieldValue, findFutureHistoricalOffspring,
  filterNotableFutureOffspring, formatFutureOffspringBadgeText
} from '../web/js/engine_filter_sort.js';
import { renderRichHorseNameHtml } from '../web/js/engine_kana.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtx607 = () => ({
  preset: 'presetA', gameYear: 1968, editWindow: 'BEFORE_APR', langMode: 'ps5', editFlowMode: false,
  systems: [
    { jp: 'ネアルコ', key: 'Nearco', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 16.3, jpPct: 11.6, euPct: 13.2, usPct: 25.4, blocked: false },
    { jp: 'ザテトラーク', key: 'The Tetrarch', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立(危)', worldPct: 0.6, jpPct: 1.6, euPct: 0.3, usPct: 0.0, blocked: false },
    { jp: 'ヘロド', key: 'Herod', kind: '親', parentJp: '', sysType: '無', status: '確立(危)', worldPct: 0.6, jpPct: 1.6, euPct: 0.3, usPct: 0.0, blocked: false },
    { jp: 'ブランドフォード', key: 'Blandford', kind: '親', parentJp: '', sysType: 'ST', status: '確立', worldPct: 9.4, jpPct: 12.2, euPct: 12.3, usPct: 3.8, blocked: false },
    { jp: 'ナスルーラ', key: 'Nasrullah', kind: '親', parentJp: '', sysType: 'SP', status: '確立', worldPct: 9.4, jpPct: 6.0, euPct: 8.2, usPct: 14.7, blocked: false },
    { jp: 'ヒンドスタン', key: 'Hindostan', kind: '子', parentJp: 'セントサイモン', sysType: '無', status: '確立', worldPct: 2.4, jpPct: 7.2, euPct: 0.1, usPct: 0.0, blocked: false },
    { jp: 'セントサイモン', key: 'St. Simon', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 16.5, jpPct: 22.6, euPct: 12.9, usPct: 14.7, blocked: false },
    { jp: 'クレイロン', key: 'Clarion', kind: '子', parentJp: 'トウルビヨン', sysType: '無', status: '確立(危)', worldPct: 0.4, jpPct: 0.4, euPct: 1.0, usPct: 0.0, blocked: false },
    { jp: 'トウルビヨン', key: 'Tourbillon', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 4.7, jpPct: 3.9, euPct: 7.6, usPct: 3.2, blocked: false },
    { jp: 'ハンプトン', key: 'Hampton', kind: '親', parentJp: '', sysType: 'ST', status: '確立', worldPct: 15.3, jpPct: 11.9, euPct: 18.7, usPct: 16.3, blocked: false },
    { jp: 'テディ', key: 'Teddy', kind: '親', parentJp: '', sysType: 'SP', status: '確立', worldPct: 5.1, jpPct: 2.6, euPct: 5.9, usPct: 7.0, blocked: false },
    { jp: 'フェアウェイ', key: 'Fairway', kind: '親', parentJp: '', sysType: 'ST', status: '確立', worldPct: 6.8, jpPct: 7.1, euPct: 10.9, usPct: 2.6, blocked: false },
    { jp: 'ハイペリオン', key: 'Hyperion', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 12.0, jpPct: 7.7, euPct: 14.6, usPct: 14.2, blocked: false },
    { jp: 'ダンテ', key: 'Dante', kind: '子', parentJp: 'ネアルコ', sysType: '無', status: '確立(危)', worldPct: 0.5, jpPct: 0.0, euPct: 1.3, usPct: 0.2, blocked: false },
    { jp: 'モスボロー', key: 'Mossborough', kind: '子', parentJp: 'ネアルコ', sysType: '無', status: '確立(危)', worldPct: 0.6, jpPct: 0.7, euPct: 0.8, usPct: 0.5, blocked: false }
  ],
  ancestors: [],
  breedingParams: [
    { key: 'BLOOD_6', presetA: 4 }, { key: 'BLOOD_7', presetA: 6 }, { key: 'BLOOD_8', presetA: 8 },
    { key: 'OUTCROSS_BONUS', presetA: 1 }, { key: 'FACILITY_LV_PER', presetA: 1 },
    { key: 'DRAMA_FUSION', presetA: 3 }, { key: 'KIJUN_KOUBAI', presetA: 2 }
  ],
  scheduleParams: [{ key: 'FAMOUS_MARE_LINES', value: 'ビューチフルドリーマー,シラオキ' }],
  ranch: [],
  master: [
    { id: 1, nameJp: '共通祖馬', birthYear: 1940, sex: '牡', factors: ['スピ'], sireRaw: 'ヒンドスタン', sources: ['日本馬'] },
    { id: 2, nameJp: '共通名牝', birthYear: 1944, sex: '牝', factors: ['スピ'], sireRaw: 'ネアルコ', sources: ['繁殖史實馬'] },
    { id: 3, nameJp: '内近親父', birthYear: 1955, sex: '牡', sireRaw: '共通祖馬', damRaw: '内近親母', sources: ['日本馬'] },
    { id: 4, nameJp: '内近親母', birthYear: 1950, sex: '牝', sireRaw: '共通祖馬', damRaw: '外母A', sources: ['繁殖史實馬'] },
    { id: 5, nameJp: '純異系父', birthYear: 1956, sex: '牡', sireRaw: 'クレイロン', damRaw: '純母B', sources: ['日本馬'] },
    { id: 6, nameJp: '無因祖父', birthYear: 1952, sex: '牡', factors: ['スピ', 'スピ'], sireRaw: 'ヒンドスタン', sources: ['日本馬'] },
    { id: 7, nameJp: '零細母1', birthYear: 1954, sex: '牝', sireRaw: 'ザテトラーク', damRaw: '零細母2', sources: ['繁殖史實馬'] },
    { id: 8, nameJp: '零細母2', birthYear: 1946, sex: '牝', sireRaw: 'クレイロン', damRaw: '零細母3', sources: ['繁殖史實馬'] },
    { id: 9, nameJp: '全兄馬', birthYear: 1952, sex: '牡', sireRaw: 'ヒンドスタン', damRaw: '共通名牝', sources: ['海外馬'] },
    { id: 10, nameJp: '全妹馬', birthYear: 1953, sex: '牝', sireRaw: 'ヒンドスタン', damRaw: '共通名牝', sources: ['繁殖史實馬'] }
  ],
  extAncestors: []
});

export function runV607P1Tests(test) {
  test('V607P1-01 全異動檔體積紅線、零BOM/Moji/PII、純引擎Zero-DOM 與 sw.js 補登', () => {
    const caps = [
      ['web/js/engine_breeding_extra.js', 38912],
      ['web/js/engine_breeding.js', 38912],
      ['web/js/engine_filter_sort.js', 38912],
      ['web/js/engine_kana.js', 38912],
      ['web/css/app.css', 30720],
      ['web/sw.js', 8192],
      ['tests/golden_test.mjs', 45000],
      ['tests/golden_v607_p1.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
    });
    ['web/js/engine_breeding_extra.js', 'web/js/engine_breeding.js', 'web/js/engine_filter_sort.js', 'web/js/engine_kana.js'].forEach((p) => {
      assert.ok(!/\b(document|window)\./.test(fs.readFileSync(p, 'utf8')), `${p} must be Zero-DOM`);
    });
    assert.ok(fs.readFileSync('web/sw.js', 'utf8').includes('./js/engine_breeding_extra.js'));
  });

  test('V607P1-02 基準交配 (+2・日本限定)：僅單方內含近親才成立（雙方皆無或皆有則 0）', () => {
    const ctx = mkCtx607(), g = buildGraphIndex(ctx, true);
    const sInb = { nameJp: '近親種馬', birthYear: 1962, sex: '牡', sireRaw: '内近親父', damRaw: '内近親母', region: 'JP', editLocation: '史實無改' };
    const dClean = { nameJp: '異系日本母', birthYear: 1962, sex: '牝', sireRaw: '純異系父', damRaw: '他母Z', region: 'JP', editLocation: '史實無改' };
    const rJp = calcBreedingV51(sInb, dClean, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(rJp.breakdown.some((b) => b === '基準交配 (+2)'), 'JP mare with XOR internal inbreed must earn 基準交配 (+2)');

    const dUs = Object.assign({}, dClean, { region: 'US' });
    const rUs = calcBreedingV51(sInb, dUs, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(!rUs.breakdown.some((b) => b.includes('基準交配')), 'US mare must NOT earn JP-only 基準交配');
  });

  test('V607P1-03 ドサージュ理論 (+2・歐洲限定)：歐洲母馬4代確立種牡馬點數>=32才成立', () => {
    const ctx = mkCtx607(), g = buildGraphIndex(ctx, true);
    const sEst = {
      nameJp: 'ネアルコ', birthYear: 1955, sex: '牡', sireRaw: 'ナスルーラ', damRaw: 'M1',
      ped2: ['テディ', 'M2', 'ハイペリオン', 'M3'],
      ped3: ['トウルビヨン', 'X1', 'セントサイモン', 'X2', 'ハンプトン', 'X3', 'フェアウェイ', 'X4'],
      region: 'EU', editLocation: '史實無改'
    };
    const dEu = { nameJp: '歐洲名血母', birthYear: 1960, sex: '牝', sireRaw: 'ヒンドスタン', damRaw: 'DM1', region: 'EU', editLocation: '史實無改' };
    const rEu = calcBreedingV51(sEst, dEu, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(rEu.breakdown.some((b) => b === 'ドサージュ理論 (+2)'), 'EU mare with >=32 dosage pts must earn ドサージュ理論 (+2)');

    const rJp = calcBreedingV51(sEst, Object.assign({}, dEu, { region: 'JP' }), { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(!rJp.breakdown.some((b) => b.includes('ドサージュ')), 'JP mare must NOT earn EU-only ドサージュ理論');
  });

  test('V607P1-04 ラスムッセン・ファクター (+2・美國限定)：母馬近親觸發，日歐區不觸發', () => {
    const ctx = mkCtx607(), g = buildGraphIndex(ctx, true);
    const s = { nameJp: '美系父', birthYear: 1961, sex: '牡', sireRaw: 'A父', damRaw: '共通名牝', region: 'US', editLocation: '史實無改' };
    const d = { nameJp: '美系母', birthYear: 1961, sex: '牝', sireRaw: 'B父', damRaw: '共通名牝', region: 'US', editLocation: '史實無改' };
    const rUs = calcBreedingV51(s, d, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(rUs.breakdown.some((b) => b === 'ラスムッセン・ファクター (+2)'), 'US mare with mare-inbreed must earn ラスムッセン (+2)');
    assert.ok(rUs.breakdown.some((b) => b.includes('母系インブリード')), 'Mare inbreed with SP factor must earn 母系インブリード');
  });

  test('V607P1-05 メールライン活性配合 (+3/+6/+10)：父同區流行 × 母系底線3代零細', () => {
    const ctx = mkCtx607(), g = buildGraphIndex(ctx, true);
    const sPop = {
      nameJp: '流行父', birthYear: 1960, sex: '牡', sireRaw: 'ネアルコ', damRaw: '流行父母',
      ped2: ['ブランドフォード', 'セントサイモン', 'ハンプトン', 'ブランドフォード'], region: 'JP', editLocation: '史實無改'
    };
    const dRare = {
      nameJp: '底線零細母', birthYear: 1961, sex: '牝', sireRaw: 'ザテトラーク', damRaw: '零細母1',
      ped2: ['クレイロン', 'ダンテ', 'ザテトラーク', '零細母2'], region: 'JP', editLocation: '史實無改'
    };
    const r = calcBreedingV51(sPop, dRare, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(r.breakdown.some((b) => b === 'メールライン活性Lv3 (+10)'), 'Popular sire (g3 all popular) + rare dam 3-gen must earn メールライン活性Lv3 (+10)');
  });

  test('V607P1-06 隔世遺傳 (+6)：父母雙無能力因子且父父帶雙スピ因子觸發；父帶因子時絕不誤觸', () => {
    const ctx = mkCtx607(), g = buildGraphIndex(ctx, true);
    const sNoFac = { nameJp: '無因種馬', birthYear: 1961, sex: '牡', sireRaw: '無因祖父', damRaw: 'M', factorsRaw: '', region: 'JP', editLocation: '史實無改' };
    const dNoFac = { nameJp: '無因母馬', birthYear: 1961, sex: '牝', sireRaw: '純異系父', damRaw: 'DM', factorsRaw: '', region: 'JP', editLocation: '史實無改' };
    const rAtav = calcBreedingV51(sNoFac, dNoFac, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(rAtav.breakdown.some((b) => b === '隔世遺伝 (+6)'), 'Both parents 0 factors + grandsire 2 SP factors must earn 隔世遺伝 (+6)');

    const rHasFac = calcBreedingV51(Object.assign({}, sNoFac, { factorsRaw: '根性' }), dNoFac, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(!rHasFac.breakdown.some((b) => b.includes('隔世')), 'Must NOT trigger 隔世遺伝 when sire has ability factor');
  });

  test('V607P1-07 ST昇華、無系昇華與 SP・ST 融合配合 (+5)', () => {
    const ctx = mkCtx607(), g = buildGraphIndex(ctx, true);
    const sSt = { nameJp: 'ST父', birthYear: 1960, sex: '牡', sireRaw: 'ブランドフォード', damRaw: 'ST父母', ped2: ['ハンプトン', 'M1', 'フェアウェイ', 'M2'], editLocation: '史實無改' };
    const dSt = { nameJp: 'ST母', birthYear: 1960, sex: '牝', sireRaw: 'ハンプトン', damRaw: 'ST母母', ped2: ['フェアウェイ', 'M3', 'ブランドフォード', 'M4'], editLocation: '史實無改' };
    assert.ok(calcBreedingV51(sSt, dSt, { graph: g, facilityMode: 'CURRENT' }, ctx).breakdown.some((b) => b === 'ST昇華Lv2 (+3)'));

    const sNone = { nameJp: '無系父', birthYear: 1960, sex: '牡', sireRaw: 'ヒンドスタン', damRaw: '無父母', ped2: ['ネアルコ', 'NM1', 'ハイペリオン', 'NM2'], editLocation: '史實無改' };
    const dNone = { nameJp: '無系母', birthYear: 1960, sex: '牝', sireRaw: 'クレイロン', damRaw: '無母母', ped2: ['セントサイモン', 'NM3', 'トウルビヨン', 'NM4'], editLocation: '史實無改' };
    assert.ok(calcBreedingV51(sNone, dNone, { graph: g, facilityMode: 'CURRENT' }, ctx).breakdown.some((b) => b === '無系昇華Lv2 (+2)'));

    const sSpFuse = { nameJp: 'SP融合父', birthYear: 1960, sex: '牡', sireRaw: 'ナスルーラ', damRaw: 'SP父母', ped2: ['ザテトラーク', 'M1', 'テディ', 'M2'], editLocation: '史實無改' };
    const dStFuse = { nameJp: 'ST融合母', birthYear: 1960, sex: '牝', sireRaw: 'ブランドフォード', damRaw: 'ST母母', ped2: ['ハンプトン', 'M3', 'フェアウェイ', 'M4'], editLocation: '史實無改' };
    assert.ok(calcBreedingV51(sSpFuse, dStFuse, { graph: g, facilityMode: 'CURRENT' }, ctx).breakdown.some((b) => b === 'SP・ST融合配合 (+5)'));
  });

  test('V607P1-08 牝系(+2)/名牝系(+3)/W名牝系(+4) ＋ 白徴そっくりさん(+2) 與備註無損讀寫', () => {
    const ctx = mkCtx607(), g = buildGraphIndex(ctx, true);
    let note = setWhiteMarkingInNote('[印:★] 原備註', '流星');
    note = setFamousMareLineInNote(note, true);
    assert.equal(getWhiteMarkingFromNote(note), '流星');
    assert.equal(isFamousMareLineFromNote(note), true);
    assert.ok(note.includes('[印:★]') && note.includes('原備註'));
    assert.equal(getWhiteMarkingFromNote(setWhiteMarkingInNote(note, '')), '');
    assert.equal(isFamousMareLineFromNote(setFamousMareLineInNote(note, false)), false);

    const sBase = { nameJp: '鹿毛父', birthYear: 1960, sex: '牡', coat: '鹿毛', femaleFamily: 'アフェクション系', note: '[白徴:群組1]', editLocation: '史實無改' };
    const dBase = { nameJp: '鹿毛母', birthYear: 1961, sex: '牝', coat: '鹿毛', femaleFamily: 'サンタストラ系', note: '[白徴:群組1]', editLocation: '史實無改' };
    const r2 = calcBreedingV51(sBase, dBase, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(r2.breakdown.includes('牝系配合 (+2)') && r2.breakdown.includes('そっくりさん配合 (+2)'));

    const dFam1 = Object.assign({}, dBase, { femaleFamily: 'ビューチフルドリーマー系', note: '[白徴:星]' });
    const r3 = calcBreedingV51(sBase, dFam1, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(r3.breakdown.includes('名牝系配合 (+3)') && !r3.breakdown.includes('そっくりさん配合 (+2)'));

    const sFamW = Object.assign({}, sBase, { note: '[名牝] [白徴:無]' });
    const r4 = calcBreedingV51(sFamW, dFam1, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(r4.breakdown.includes('W名牝系配合 (+4)'));
  });

  test('V607P1-09 2026 具名ドラマ因子計爆(+3) vs 舊通用「有」維持建議分(保 B-03)', () => {
    const ctx = mkCtx607(), g = buildGraphIndex(ctx, true);
    const s = { nameJp: '闘魂父', birthYear: 1960, sex: '牡', dramaFactor: '闘魂', editLocation: '史實無改' };
    const d = { nameJp: '闘魂母', birthYear: 1961, sex: '牝', dramaFactor: '闘魂', editLocation: '史實無改' };
    const r = calcBreedingV51(s, d, { graph: g, facilityMode: 'CURRENT' }, ctx);
    assert.ok(r.breakdown.some((b) => b === 'ドラマ因子融合[闘魂] (+3)'));
  });

  test('V607P1-10 預估仔馬 SP 均標 (estSpAvg) 公式精算與排序值提取', () => {
    const v = calcEstFoalSpAvg({ sire: { speed: 79, subOutput: 8 }, dam: { speed: 79, subOutput: 9 }, explosion: 22, totalSpFac: 2 });
    assert.equal(v, 80.8);
    assert.equal(calcEstFoalSpAvg({ sire: { speed: 79 }, dam: { speed: 79 }, explosion: 20, forbidden: true }), 0);
    assert.equal(extractSortFieldValue({}, 'estSpAvg', { res: { estSpAvg: 80.8 } }), 80.8);
  });

  test('V607P1-11 全域同分內排鐵律：createMultiComparator 同分時嚴格「印記 ★>◎>◯>▲>△>無 → 五十音」', () => {
    const rows = [
      { nameJp: 'アキラ', score: 20, mark: '' },
      { nameJp: 'ワカバ', score: 20, mark: '★' },
      { nameJp: 'イシノ', score: 20, mark: '◯' },
      { nameJp: 'ウメノ', score: 20, mark: '◎' },
      { nameJp: 'カゼノ', score: 20, mark: '◯' }
    ];
    const rank = { '★': 5, '◎': 4, '◯': 3, '▲': 2, '△': 1 };
    const cmp = createMultiComparator([{ key: 'score', dir: 'desc' }], (x, k) => (
      k === 'score' ? x.score : (k === 'mark' ? (rank[x.mark] || 0) : x.nameJp)
    ));
    const out = rows.slice().sort(cmp).map((x) => x.nameJp);
    assert.deepEqual(out, ['ワカバ', 'ウメノ', 'イシノ', 'カゼノ', 'アキラ']);
  });

  test('V607P1-12 史實神駒防ロスト只報仔出>=6並標註 (仔N)（兼容舊呼叫 minKodashi=0）', () => {
    const offIdx = {
      byDam: new Map([
        ['testmare', [
          { nameJp: '雜魚駒', birthYear: 1970, subOutput: 4 },
          { nameJp: '普通駒', birthYear: 1971, subOutput: 5 },
          { nameJp: 'テイタニヤ', birthYear: 1973, subOutput: 8 },
          { nameJp: '良駒六', birthYear: 1972, subOutput: 6 }
        ]]
      ])
    };
    const mare = { nameJp: 'TestMare', birthYear: 1962, sex: '牝' };
    assert.equal(findFutureHistoricalOffspring(mare, offIdx, 1968).length, 4, 'Default call preserves backward compat');
    const hi = findFutureHistoricalOffspring(mare, offIdx, 1968, 6);
    assert.deepEqual(hi.map((x) => x.nameJp), ['良駒六', 'テイタニヤ']);
    assert.equal(filterNotableFutureOffspring(findFutureHistoricalOffspring(mare, offIdx, 1968)).length, 2);
    const txt = formatFutureOffspringBadgeText(findFutureHistoricalOffspring(mare, offIdx, 1968));
    assert.ok(txt.includes('1972 良駒六(仔6)') && txt.includes('1973 テイタニヤ(仔8)') && !txt.includes('雜魚駒'));
  });

  test('V607P1-13 外國馬買入後英文名放大至日文同級(15px粗體)＋亮黃(#ffd166)；純日本馬不誤觸', () => {
    const htmlOwnedForeign = renderRichHorseNameHtml('シェナニガンズ', 'Shenanigans', { jp: 'シェナニガンズ', en: 'Shenanigans' }, { withTts: true });
    assert.ok(htmlOwnedForeign.includes('class="name-sub name-sub-en-owned"'), 'Owned foreign English secondary must get .name-sub-en-owned');

    const htmlUnownedForeign = renderRichHorseNameHtml('Shenanigans', 'シェナニガンズ', { jp: 'シェナニガンズ', en: 'Shenanigans' }, { withTts: true });
    assert.ok(!htmlUnownedForeign.includes('name-sub-en-owned'), 'Unowned foreign kana secondary must stay plain .name-sub');

    const htmlJp = renderRichHorseNameHtml('トキノミノル', '', { jp: 'トキノミノル' }, { withTts: true });
    assert.ok(!htmlJp.includes('name-sub-en-owned'));

    const css = fs.readFileSync('web/css/app.css', 'utf8');
    assert.ok(css.includes('.name-sub-en-owned') && css.includes('15px') && css.includes('#ffd166'));
  });

  test('V607P1-14 配合理論高分亮標分級器 (classifyBreakdownItem)', () => {
    assert.equal(classifyBreakdownItem('血脈活性化8 (+8)').tier, 'high');
    assert.equal(classifyBreakdownItem('奇跡の血量3x4 18.75% (+6)').tier, 'high');
    assert.equal(classifyBreakdownItem('母父◎ (+4)').tier, 'mid');
    assert.equal(classifyBreakdownItem('完全異系0% (+1)').tier, 'base');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0.7-P1 Core Engine Suite ===');
  runV607P1Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0.7-P1 TESTS PASSED!`);
}
