// WP10 2026 V6.0.4 Part 2 — 彈性母馬海選(5源/絕對與相對生年/餘命/競退/預篩)＋08表自訂快選＋種馬鈕去截斷中文 回歸測試 (V604-01~10)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as MP from '../web/js/engine_matrix_presets.js';
import * as MX from '../web/js/engine_matrix.js';
import * as MV from '../web/js/engine_matrix_view.js';
import * as AI from '../web/js/engine_ai_pack.js';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtx604 = (gameYear = 1972, editWindow = 'AFTER_APR') => ({
  preset: 'presetA', gameYear, editWindow, langMode: 'ps5', editFlowMode: true,
  systems: [
    { jp: 'ザテトラーク', key: 'The Tetrarch', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立', worldPct: 0.6, blocked: false },
    { jp: 'ナスルーラ', key: 'Nasrullah', kind: '親', parentJp: '', sysType: 'SP', status: '確立', worldPct: 13.2, blocked: false },
    { jp: 'トムフール', key: 'Tom Fool', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 1.4, blocked: false }
  ],
  ancestors: [],
  breedingParams: [
    { key: 'BLOOD_6', presetA: 4 }, { key: 'BLOOD_7', presetA: 6 }, { key: 'BLOOD_8', presetA: 8 },
    { key: 'OUTCROSS_BONUS', presetA: 1 }, { key: 'FACILITY_LV_PER', presetA: 1 }, { key: 'NICKS_SINGLE_BONUS', presetA: 2 }
  ],
  scheduleParams: [{ key: 'ANCESTOR_FOUNDER_NAME', value: 'トキノミノル' }],
  ranch: [
    { nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', sireRaw: 'セフト', ranchStatus: '在籍中', region: 'JP', note: '[👑主力] [角:王牌]' },
    { nameJp: 'アキラ最新幼駒', birthYear: 1972, sex: '牡', sireRaw: 'トキノミノル', ranchStatus: '幼駒', region: 'JP', note: '' }
  ],
  activeHorses: [], foals: [],
  master: [
    { id: 9901, nameJp: '在役純繁65', nameEn: 'BroodAct65', birthYear: 1965, sex: '牝', birthCountry: '米国', sireRaw: 'ナスルーラ', subOutput: 8, retireRaceYear: 1968, retireBreedYear: 1984, sources: ['繁殖史實馬'] },
    { id: 9902, nameJp: '今年純繁68', nameEn: 'BroodNew68', birthYear: 1968, sex: '牝', birthCountry: '米国', sireRaw: 'トムフール', subOutput: 9, retireRaceYear: 1971, retireBreedYear: 1986, sources: ['繁殖史實馬'] },
    { id: 9903, nameJp: '競退轉繁66', nameEn: 'RaceRet66', birthYear: 1966, sex: '牝', birthCountry: '日本', sireRaw: 'ナスルーラ', speed: 70, subOutput: 8, retireRaceYear: 1970, retireBreedYear: 1985, sources: ['日本馬'] },
    { id: 9904, nameJp: '年底轉繁68', nameEn: 'Retiring72', birthYear: 1968, sex: '牝', birthCountry: '米国', sireRaw: 'トムフール', subOutput: 9, retireRaceYear: 1972, retireBreedYear: 1987, sources: ['海外馬'] },
    { id: 9905, nameJp: '空競退競技69', nameEn: 'NoRR69', birthYear: 1969, sex: '牝', birthCountry: '日本', sireRaw: 'ナスルーラ', subOutput: 9, retireRaceYear: 0, retireBreedYear: 0, sources: ['日本馬'] },
    { id: 9906, nameJp: '本輪可Edit73', nameEn: 'Edit73', birthYear: 1973, sex: '牝', birthCountry: '米国', sireRaw: 'トムフール', subOutput: 10, sources: ['海外馬'] },
    { id: 9907, nameJp: '已繁退老母52', nameEn: 'Dead52', birthYear: 1952, sex: '牝', birthCountry: '米国', sireRaw: 'ナスルーラ', subOutput: 9, retireRaceYear: 1955, retireBreedYear: 1970, sources: ['繁殖史實馬'] }
  ],
  extAncestors: []
});

export function runV604Tests(test) {
  test('V604-01 Part2 全異動檔體積紅線(web<=38KB/test<=45KB)、零BOM/Moji/PII、純引擎Zero-DOM與sw.js補登', () => {
    const caps = [
      ['web/js/engine_matrix_presets.js', 38912],
      ['web/js/engine_matrix.js', 38912],
      ['web/js/engine_matrix_view.js', 38912],
      ['web/js/ui_ai_drawer.js', 38912],
      ['web/sw.js', 8192],
      ['tests/golden_v604.mjs', 45000],
      ['tests/golden_test.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
    });
    ['web/js/engine_matrix_presets.js', 'web/js/engine_matrix.js', 'web/js/engine_matrix_view.js'].forEach((p) => {
      assert.ok(!/\b(document|window)\./.test(fs.readFileSync(p, 'utf8')), `${p} must be Zero-DOM`);
    });
    const sw = fs.readFileSync('web/sw.js', 'utf8');
    assert.ok(sw.includes('./js/engine_matrix_presets.js') && sw.includes('./js/engine_matrix_view.js'));
  });

  test('V604-02 5源自由複選＋retireRaceYear=0 空值防呆（絕不誤判為競退轉繁或年底轉繁）', () => {
    const ctx = mkCtx604(1972, 'AFTER_APR'), g = buildGraphIndex(ctx, true);
    const rRet = MX.resolveMatrixMarePool({
      marePool: 'year_buy_both', graph: g,
      flexFilter: { sources: { broodActive: false, broodNew: false, raceRetired: true, raceRetiringNow: false, editFoal: false } }
    }, ctx);
    assert.deepEqual(rRet.mares.map((m) => m.nameJp), ['競退轉繁66'], 'Only rr>1800 && rr<gy matches raceRetired; rr=0 must NOT leak');

    const rNow = MX.resolveMatrixMarePool({
      marePool: 'year_buy_both', graph: g,
      flexFilter: { sources: { broodActive: false, broodNew: false, raceRetired: false, raceRetiringNow: true, editFoal: false } }
    }, ctx);
    assert.deepEqual(rNow.mares.map((m) => m.nameJp), ['年底轉繁68'], 'Only rr===gy matches raceRetiringNow');
    assert.equal(MX.resolveMatrixMarePool({ marePool: 'year_buy_both', graph: g, flexFilter: { sources: { broodActive: false, broodNew: false, raceRetired: true, raceRetiringNow: false, editFoal: false } } }, Object.assign({}, ctx, { master: [{ id: 9999, nameJp: '無速日競66', birthYear: 1966, sex: '牝', birthCountry: '日本', sireRaw: 'ナスルーラ', subOutput: 8, retireRaceYear: 1970, sources: ['日本馬'] }] })).mares.length, 1, '1966 racehorse tagged 日本馬 must never be misclassified as pure broodmare');
  });

  test('V604-03 絕對生年(ABS)與相對生年(REL)＋繁退餘命(0剔除已繁退 / N留餘命)＋競退年區間', () => {
    const ctx = mkCtx604(1972, 'AFTER_APR'), g = buildGraphIndex(ctx, true);
    const rAbs = MX.resolveMatrixMarePool({
      marePool: 'year_buy_both', graph: g,
      flexFilter: {
        sources: { broodActive: true, broodNew: true, raceRetired: true, raceRetiringNow: true, editFoal: true },
        yearMode: 'ABS', yearMin: 1965, yearMax: 1968, minBreedYearsLeft: 0
      }
    }, ctx);
    const namesAbs = rAbs.mares.map((m) => m.nameJp);
    assert.ok(namesAbs.includes('在役純繁65') && namesAbs.includes('今年純繁68') && !namesAbs.includes('已繁退老母52') && !namesAbs.includes('本輪可Edit73'));

    const rRel = MX.resolveMatrixMarePool({
      marePool: 'year_buy_both', graph: g,
      flexFilter: {
        sources: { broodActive: true, broodNew: true, raceRetired: true, raceRetiringNow: true, editFoal: false },
        yearMode: 'REL', relMin: -4, relMax: 0, minBreedYearsLeft: 0
      }
    }, ctx);
    const namesRel = rRel.mares.map((m) => m.nameJp);
    assert.ok(namesRel.includes('今年純繁68') && namesRel.includes('年底轉繁68') && !namesRel.includes('在役純繁65'));

    const rRR = MX.resolveMatrixMarePool({
      marePool: 'year_buy_both', graph: g,
      flexFilter: {
        sources: { broodActive: false, broodNew: false, raceRetired: true, raceRetiringNow: true, editFoal: false },
        raceRetireMin: 1970, raceRetireMax: 1971
      }
    }, ctx);
    assert.deepEqual(rRR.mares.map((m) => m.nameJp), ['競退轉繁66']);
  });

  test('V604-04 預篩上限(120/240/320/360/500)與排法(kodashi/newest)＋撞滿上限回報 preCapped=true', () => {
    const ctx = mkCtx604(1972, 'AFTER_APR'), g = buildGraphIndex(ctx, true);
    const rKod = MX.resolveMatrixMarePool({
      marePool: 'year_buy_both', graph: g, preCap: 2, preSort: 'kodashi',
      flexFilter: { sources: { broodActive: true, broodNew: true, raceRetired: true, raceRetiringNow: true, editFoal: true }, yearMode: 'ABS', yearMin: 1965, yearMax: 1973 }
    }, ctx);
    assert.equal(rKod.mares.length, 2);
    assert.equal(rKod.preCapped, true);
    assert.equal(rKod.mares[0].nameJp, '本輪可Edit73', 'kodashi=10 must rank #1');
  });

  test('V604-05 ⏳年底轉繁與🔄競退轉繁標籤於 enrichMatrixStats 與矩陣表正確渲染', () => {
    const ctx = mkCtx604(1972, 'AFTER_APR'), g = buildGraphIndex(ctx, true);
    const raw = AI.buildMxNMatrix([ctx.ranch[0]], [ctx.master[2], ctx.master[3]], { graph: g }, ctx);
    const enr = MX.enrichMatrixStats(raw, { graph: g, isMasterPool: true }, ctx);
    assert.equal(enr.rows[0].sourceKind, 'RACE_RETIRED');
    assert.ok(enr.rows[0].sourceBadge.includes('🔄競退轉繁'));
    assert.equal(enr.rows[1].sourceKind, 'RACE_RETIRING');
    assert.ok(enr.rows[1].sourceBadge.includes('⏳年底轉繁') && enr.rows[1].tags.includes('⏳年底轉繁'));
  });

  test('V604-06 4顆初始範本與 08 表 MATRIX_PRESETS_V1 讀寫/覆蓋/刪除/還原', () => {
    const defs = MP.getDefaultScoutPresets();
    assert.equal(defs.length, 4);
    const up1 = MP.upsertScoutPreset(defs, { name: '🎯自訂美系', regionFilter: 'US', sysFilter: 'PURE_SP' });
    assert.equal(up1.ok, true);
    assert.equal(up1.mode, 'created');
    assert.equal(up1.presets.length, 5);
    const up2 = MP.upsertScoutPreset(up1.presets, { id: 'sp_bed', name: '⚡純SP母床', regionFilter: 'JP' });
    assert.equal(up2.mode, 'updated');
    assert.equal(up2.presets.find((x) => x.id === 'sp_bed').regionFilter, 'JP');
    const del = MP.deleteScoutPreset(up2.presets, up1.preset.id);
    assert.equal(del.length, 4);

    const ctxWith08 = Object.assign({}, mkCtx604(), {
      scheduleParams: [{ key: MP.MATRIX_PRESETS_PARAM_KEY, value: JSON.stringify(up1.presets) }]
    });
    assert.equal(MP.loadMatrixScoutPresets(ctxWith08).length, 5);
  });

  test('V604-07 套用海選快選嚴格非破壞性：絕不洗掉已勾種馬(sireKeys)與PS5進階條件(ps5)', () => {
    const fakeState = {
      marePool: 'year_buy_both',
      sireKeys: new Set(['トキノミノル_1948', 'ヘイロー_1969']),
      ps5: { minFit3: 20, tracks: new Set(['芝◎ダ×']) },
      regionFilter: 'ALL', sysFilter: 'NO_ST', sortBy: 'max', sortDir: 'desc',
      th: MX.DEFAULT_BUY_THRESHOLDS, flex: MP.DEFAULT_FLEX_FILTER
    };
    const pre = MP.getDefaultScoutPresets().find((p) => p.id === 'sp_bed');
    MP.applyScoutPresetToState(fakeState, pre, MX.normalizeBuyThresholds);
    assert.deepEqual([...fakeState.sireKeys], ['トキノミノル_1948', 'ヘイロー_1969'], 'sireKeys MUST stay untouched');
    assert.equal(fakeState.ps5.minFit3, 20, 'ps5 filter MUST stay untouched');
    assert.equal(fakeState.sysFilter, 'PURE_SP');
    assert.equal(fakeState.activePresetId, 'sp_bed');
  });

  test('V604-08 舊檔年份防呆偵測：切換至1968開局但牧場含1972幼駒即觸發警示', () => {
    const ctx68 = mkCtx604(1968, 'BEFORE_APR');
    const st = MP.detectStaleRanchForYear(ctx68.ranch, 1968);
    assert.equal(st.count, 1);
    assert.equal(st.maxBirthYear, 1972);
    assert.equal(MP.detectStaleRanchForYear(ctx68.ranch, 1972).count, 0);
  });

  test('V604-09 種馬快選按鈕拔除截斷中文諧音（renderSireChipsHtml 零諧音、ui_ai_drawer 零引用 kanaToZhPhonetic）', () => {
    const uiSrc = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    const mvSrc = fs.readFileSync('web/js/engine_matrix_view.js', 'utf8');
    assert.ok(!uiSrc.includes('kanaToZhPhonetic'), 'ui_ai_drawer.js must remove kanaToZhPhonetic from sire buttons');
    assert.ok(!mvSrc.includes('kanaToZhPhonetic'), 'engine_matrix_view.js must NOT render truncated Zh phonetic on sire buttons');
    const html = MV.renderSireChipsHtml([{ nameJp: 'アキラエルベス', birthYear: 1969, region: 'JP', note: '[角:王牌]' }], new Set(), null, mkCtx604());
    assert.ok(html.includes('アキラエルベス(69)') && !html.includes('阿奇拉'));
  });

  test('V604-11 矩陣母馬列新增「何時入庫」徽章（競退+1／純繁入庫／無競退年估算）', () => {
    const ctx = mkCtx604(1968, 'BEFORE_APR'), g = buildGraphIndex(ctx, true);
    const race66 = { id: 9903, nameJp: '競退轉繁66', birthYear: 1966, sex: '牝', birthCountry: '日本', speed: 70, subOutput: 8, retireRaceYear: 1970, sources: ['日本馬'] };
    const brood65 = { id: 9901, nameJp: '在役純繁65', birthYear: 1965, sex: '牝', birthCountry: '米国', subOutput: 8, retireRaceYear: 1968, retireBreedYear: 1984, sources: ['繁殖史實馬'] };
    const noRr66 = { id: 9998, nameJp: '無競退66', birthYear: 1966, sex: '牝', birthCountry: '日本', speed: 68, subOutput: 7, sources: ['日本馬'] };
    const raw = AI.buildMxNMatrix([ctx.ranch[0]], [race66, brood65, noRr66], { graph: g }, ctx);
    const enr = MX.enrichMatrixStats(raw, { graph: g, isMasterPool: true }, ctx);
    assert.ok(enr.rows[0].intakeBadge.includes('1971'));
    assert.ok(enr.rows[1].intakeBadge.includes('1969'));
    assert.ok(enr.rows[2].intakeBadge.includes('1970'));
  });

  test('V604-10 UI 雙層海選條、08表快選暫存、預篩橘字提醒與 V592-V601 舊契約全數共存', () => {
    const ui = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    const mv = fs.readFileSync('web/js/engine_matrix_view.js', 'utf8');
    ['renderFlexScoutBarHtml', 'renderSireChipsHtml', 'mxPresetSave', 'mxPresetMgr', 'mxToggleFlexAdv', '已撞滿預篩上限', 'stageParamChange'].forEach((tok) => {
      assert.ok(ui.includes(tok), `ui_ai_drawer.js missing ${tok}`);
    });
    ['mx-scout-preset', 'mx-flex-src', 'mxFlexYMode', 'mxFlexMaxAge', 'mxFlexMinBLeft', 'mxFlexRRMin', 'mxFlexPreCap', 'mxFlexPreSort'].forEach((tok) => {
      assert.ok(mv.includes(tok), `engine_matrix_view.js missing ${tok}`);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0.4 Part 2 Golden Suite ===');
  runV604Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0.4 TESTS PASSED!`);
}
