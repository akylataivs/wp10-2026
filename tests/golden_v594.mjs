// WP10 2026 V5.9.4 — 彈窗防誤跳＋全域ESC＋雙語齊全＋嚴格單年可Edit＋可調雙軌仔出/特例＋除假倒數＋清倉排除血統＋🏅優X(公母皆計) 回歸測試 (V594-01~12)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as API from '../web/js/api.js';
import * as AI from '../web/js/engine_ai_pack.js';
import * as MX from '../web/js/engine_matrix.js';
import * as MV from '../web/js/engine_matrix_view.js';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtx = (editWindow = 'BEFORE_APR') => ({
  preset: 'presetA', gameYear: 1972, editWindow, langMode: 'ps5', editFlowMode: true,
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
    { nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', sireRaw: 'セフト', ranchStatus: '在籍中', region: 'JP', note: '[👑主力]' },
    { nameJp: 'タイホープ', birthYear: 1960, sex: '牝', sireRaw: 'トムフール', ranchStatus: '在籍中', region: 'JP', note: '' },
    { nameJp: 'アキラ優牡1', birthYear: 1969, sex: '牡', sireRaw: 'トキノミノル', damRaw: 'タイホープ', ranchStatus: '現役中', region: 'JP', note: '[👑主力]' },
    { nameJp: 'アキラ優牝2', birthYear: 1970, sex: '牝', sireRaw: 'トキノミノル', damRaw: 'タイホープ', ranchStatus: '幼駒', region: 'JP', note: '[角:王牌]' },
    { nameJp: '舊檔假兒子', birthYear: 1968, sex: '牡', sireRaw: 'トキノミノル', damRaw: 'タイホープ', ranchStatus: '舊檔封存', region: 'JP', note: '[👑主力]' },
    { nameJp: '清倉ナス母', birthYear: 1961, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', note: '[角:清倉]' },
    { nameJp: '現役ナス母', birthYear: 1966, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', note: '' },
    { nameJp: '優2無女母', birthYear: 1959, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', note: '' },
    { nameJp: '無女優牡A', birthYear: 1969, sex: '牡', sireRaw: 'トキノミノル', damRaw: '優2無女母', ranchStatus: '現役中', region: 'JP', note: '[👑主力]' },
    { nameJp: '無女優牡B', birthYear: 1970, sex: '牡', sireRaw: 'トキノミノル', damRaw: '優2無女母', ranchStatus: '幼駒', region: 'JP', note: '[👑主力]' }
  ],
  activeHorses: [], foals: [],
  master: [
    { id: 9401, nameJp: 'ラフィアン', nameEn: 'Ruffian', birthYear: 1972, sex: '牝', birthCountry: '米国', sireRaw: 'トムフール', subOutput: 5, shun: 8, ji: 7, sho: 7, uniqueTrait: '[固]超高速逃', sources: ['海外馬'] },
    { id: 9402, nameJp: '今年競技高仔7', nameEn: 'TopRace72', birthYear: 1972, sex: '牝', birthCountry: '米国', sireRaw: 'ナスルーラ', subOutput: 7, shun: 6, ji: 6, sho: 6, sources: ['海外馬'] },
    { id: 9403, nameJp: '隔年1973母', nameEn: 'NextYear73', birthYear: 1973, sex: '牝', birthCountry: '米国', sireRaw: 'トムフール', subOutput: 9, shun: 7, ji: 7, sho: 7, sources: ['海外馬'] },
    { id: 9404, nameJp: '今年純繁6', nameEn: 'Brood6', birthYear: 1968, sex: '牝', birthCountry: '米国', sireRaw: 'トムフール', subOutput: 6, retireRaceYear: 1971, retireBreedYear: 1986, sources: ['繁殖史實馬'] },
    { id: 9405, nameJp: '今年純繁7', nameEn: 'Brood7', birthYear: 1968, sex: '牝', birthCountry: '米国', sireRaw: 'トムフール', subOutput: 7, retireRaceYear: 1971, retireBreedYear: 1986, sources: ['繁殖史實馬'] },
    { id: 9406, nameJp: '普通低仔5', nameEn: 'Weak5', birthYear: 1972, sex: '牝', birthCountry: '日本', sireRaw: 'ナスルーラ', subOutput: 5, shun: 4, ji: 4, sho: 4, sources: ['日本馬'] }
  ],
  extAncestors: []
});

export function runV594Tests(test) {
  test('V594-01 全 9 檔體積紅線、零BOM/Moji/PII、純引擎 Zero-DOM 與 sw.js 登錄', () => {
    const caps = [
      ['web/js/api.js', 38912], ['web/js/engine_ai_pack.js', 38912],
      ['web/js/engine_matrix.js', 38912], ['web/js/engine_matrix_view.js', 38912],
      ['web/js/ui_ai_drawer.js', 38912], ['web/js/ui_my_ranch_ext.js', 38912],
      ['web/js/ui_washout_modal.js', 38912], ['web/js/ui_guide_hook.js', 38912],
      ['web/sw.js', 38912], ['tests/golden_v594.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
    });
    ['web/js/engine_ai_pack.js', 'web/js/engine_matrix.js', 'web/js/engine_matrix_view.js'].forEach((p) => {
      assert.ok(!/\b(document|window)\./.test(fs.readFileSync(p, 'utf8')), `${p} must be Zero-DOM`);
    });
    assert.ok(fs.readFileSync('web/sw.js', 'utf8').includes('./js/engine_matrix_view.js'));
  });

  test('V594-02 P0 彈窗關閉防誤跳上一頁（closeTopModal 觸發 popstate 絕不彈出 navStack）', () => {
    const fakeModal = { id: 'editModal', classList: { _s: new Set(['open']), add(k){this._s.add(k);}, remove(k){this._s.delete(k);}, contains(k){return this._s.has(k);} } };
    const prevDoc = globalThis.document, prevHist = globalThis.history;
    let backCalled = 0;
    try {
      globalThis.document = { querySelector: () => (fakeModal.classList.contains('open') ? fakeModal : null), getElementById: () => fakeModal };
      globalThis.history = { state: { wp10: 'modal', modalId: 'editModal' }, back() { backCalled++; this.state = { wp10: 'tab', tabId: 'ranch' }; }, pushState(st) { this.state = st; } };
      API._resetModalHistoryStateForTest();
      const mockCtx = { navStack: ['commander', 'ranch'], activeTab: 'ranch' };
      assert.equal(API.closeTopModal(false), true);
      assert.equal(backCalled, 1);
      assert.equal(API._handlePopstateEvent(mockCtx), 'ignored_modal_pop');
      assert.deepEqual(mockCtx.navStack, ['commander', 'ranch'], 'Tab stack must NOT roll back on modal close');
    } finally {
      globalThis.document = prevDoc;
      globalThis.history = prevHist;
    }
  });

  test('V594-03 全域統一 ESC 捕獲關閉契約與 navBack 同步退回 history', () => {
    const apiSrc = fs.readFileSync('web/js/api.js', 'utf8');
    assert.ok(apiSrc.includes("e.key === 'Escape'") && apiSrc.includes('e.isComposing') && apiSrc.includes('e.stopImmediatePropagation()') && apiSrc.includes('{ capture: true }'));
    assert.ok(apiSrc.includes("history.state.wp10 === 'tab'") && apiSrc.includes('history.back()'));
  });

  test('V594-04 嚴格單年可Edit：1972/3月前只列 1972、1972/4月後只列 1973', () => {
    const cMar = mkCtx('BEFORE_APR'), gMar = buildGraphIndex(cMar, true);
    assert.equal(MX.getEditTargetYear(1972, 'BEFORE_APR'), 1972);
    const rMar = MX.resolveMatrixMarePool({ marePool: 'year_buy_both', yearBuySub: 'EDIT_ONLY_1Y', graph: gMar }, cMar);
    const marNames = rMar.mares.map((m) => m.nameJp);
    assert.ok(marNames.includes('今年競技高仔7') && !marNames.includes('隔年1973母'), 'BEFORE_APR must exclude 1973');

    const cApr = mkCtx('AFTER_APR'), gApr = buildGraphIndex(cApr, true);
    assert.equal(MX.getEditTargetYear(1972, 'AFTER_APR'), 1973);
    const rApr = MX.resolveMatrixMarePool({ marePool: 'year_buy_both', yearBuySub: 'EDIT_ONLY_1Y', graph: gApr }, cApr);
    assert.deepEqual(rApr.mares.map((m) => m.nameJp), ['隔年1973母'], 'AFTER_APR must strictly return 1973 only');
  });

  test('V594-05 雙軌可調仔出門檻（純繁>=7 / 競技>=7）＋ 特例放行 Ruffian(仔5+[固]/計22)', () => {
    const cMar = mkCtx('BEFORE_APR'), gMar = buildGraphIndex(cMar, true);
    const rDef = MX.resolveMatrixMarePool({ marePool: 'year_buy_both', yearBuySub: 'EDIT_1Y_PLUS_BROOD', buyThresholds: MX.DEFAULT_BUY_THRESHOLDS, graph: gMar }, cMar);
    const names = rDef.mares.map((m) => m.nameJp);
    assert.ok(names.includes('ラフィアン'), 'Ruffian (kodashi 5 + [固] + fit3 22) must pass via special exception');
    assert.ok(names.includes('今年純繁7') && !names.includes('今年純繁6'), 'Broodmare threshold 7 must include 7 and exclude 6');
    assert.ok(!names.includes('普通低仔5'), 'Plain kodashi 5 mare must be filtered out');

    const rNoSpec = MX.resolveMatrixMarePool({ marePool: 'year_buy_both', yearBuySub: 'EDIT_1Y_PLUS_BROOD', buyThresholds: { broodMinK: 8, raceMinK: 7, allowSpecial: false }, graph: gMar }, cMar);
    const nsNames = rNoSpec.mares.map((m) => m.nameJp);
    assert.ok(!nsNames.includes('ラフィアン') && !nsNames.includes('今年純繁7'));
  });

  test('V594-06 移除假早死倒數（未買純繁不顯剩X季/剩X年，自家馬僅≥20歲顯示）', () => {
    const cMar = mkCtx('BEFORE_APR'), gMar = buildGraphIndex(cMar, true);
    const raw = AI.buildMxNMatrix([cMar.ranch[0]], [cMar.master[3], cMar.master[4]], { graph: gMar }, cMar);
    const enr = MX.enrichMatrixStats(raw, { graph: gMar, isMasterPool: true }, cMar);
    assert.ok(!enr.rows[0].sourceBadge.includes('剩'), 'Must NOT display fake seasonsLeft on unowned pure broodmare');
    assert.ok(enr.rows[0].sourceBadge.includes('今年可買'));
    assert.equal(MX.formatMareAgeMeta({ age: 10, isOwnRanch: true, seasonsLeft: 13 }), '10歲');
    assert.equal(MX.formatMareAgeMeta({ age: 20, isOwnRanch: true, seasonsLeft: 3 }), '20歲・剩3季');
    assert.equal(MX.formatMareAgeMeta({ age: 0, isOwnRanch: false, yearsLeft: 14 }), '0歲');
  });

  test('V594-07 血統偏多(X匹) 自動排除 [角:清倉] 母馬（先標清倉即釋放血統額度）', () => {
    const cMar = mkCtx('BEFORE_APR'), gMar = buildGraphIndex(cMar, true);
    const inv = MX.buildRanchBloodlineInventory(gMar, cMar);
    assert.equal(inv.excludedCullCount, 1);
    assert.equal(inv.getForHorse({ sireRaw: 'ナスルーラ' }).count, 2, 'Should count 現役ナス母 + 優2無女母, excluding 清倉ナス母');
  });

  test('V594-08 🏅優X 口徑②（公母皆計・排除舊檔封存）＋ 🌱缺直女延系提醒 ＋ 12月清倉保護', () => {
    const cMar = mkCtx('BEFORE_APR');
    const mm = AI.buildMareMeritMap(cMar);
    const tai = mm.getForMare(cMar.ranch[1]);
    assert.equal(tai.total, 2, 'Must count both colt & filly, excluding 舊檔封存');
    assert.equal(tai.colts, 1);
    assert.equal(tai.fillies, 1);
    assert.equal(tai.needsDaughter, false, 'Has kept daughter アキラ優牝2');

    const noD = mm.getForMare(cMar.ranch[7]);
    assert.equal(noD.total, 2);
    assert.equal(noD.needsDaughter, true, '2 elite sons and 0 daughters must trigger 🌱缺直女延系');

    const dec = AI.buildPs5CardDecRetire(Object.assign({}, cMar, { ranch: cMar.ranch.map((h) => h.nameJp === '優2無女母' ? Object.assign({}, h, { note: '[印:△]' }) : h) }));
    assert.ok(!dec.cullCandidates.some((x) => x.horse.nameJp === '優2無女母'), '🏅優2+ mare must be protected from accidental Dec cull');
  });

  test('V594-09 矩陣視圖雙語英文顯示＋🔒已配徽章＋🏅優X與⭐特例渲染', () => {
    const cMar = mkCtx('BEFORE_APR'), gMar = buildGraphIndex(cMar, true);
    const raw = AI.buildMxNMatrix([cMar.ranch[0]], [cMar.master[0]], { graph: gMar }, cMar);
    const spMap = new Map([[MX.makeMatrixHorseKey(cMar.master[0]), { isSpecial: true, specialLabel: '特例(固有/計22)' }]]);
    const enr = MX.enrichMatrixStats(raw, { graph: gMar, isMasterPool: true, specialMap: spMap }, cMar);
    const htmlMaster = MV.renderMatrixTableHtml(enr, enr.rows, { isMasterPool: true }, cMar);
    assert.ok(htmlMaster.includes('Ruffian'), 'Unowned foreign mare in ps5 mode must display English name Ruffian');
    assert.ok(htmlMaster.includes('⭐特例(固有/計22)') && !htmlMaster.includes('剩14'));

    const rawOwn = AI.buildMxNMatrix([cMar.ranch[0]], [cMar.ranch[7]], { graph: gMar }, cMar);
    const enrOwn = MX.enrichMatrixStats(rawOwn, { graph: gMar, isMasterPool: false }, cMar);
    const rk = enrOwn.rows[0].rowKey;
    const htmlOwn = MV.renderMatrixTableHtml(enrOwn, enrOwn.rows, { isMasterPool: false, assignMap: { [rk]: { sireName: 'トキノミノル' } } }, cMar);
    assert.ok(htmlOwn.includes('🔒已配:') && htmlOwn.includes('🏅優2') && htmlOwn.includes('🌱缺直女延系'));
  });

  test('V594-10 AI 採購複判包雙語輸出（日文(English)）＋排除清倉註記', () => {
    const cMar = mkCtx('BEFORE_APR'), gMar = buildGraphIndex(cMar, true);
    const raw = AI.buildMxNMatrix([cMar.ranch[0]], [cMar.master[0]], { graph: gMar }, cMar);
    const enr = MX.enrichMatrixStats(raw, { graph: gMar, isMasterPool: true }, cMar);
    const pkt = MX.buildProcurementReviewPacket(enr, { graph: gMar, isMasterPool: true }, cMar);
    assert.ok(pkt.text.includes('ラフィアン(Ruffian)') && pkt.text.includes('exclude_清倉'));
  });

  test('V594-11 洗血沙盤與指揮中心雙語契約＋我的牧場 🏅優X 擴充掛載', () => {
    const wm = fs.readFileSync('web/js/ui_washout_modal.js', 'utf8');
    const gh = fs.readFileSync('web/js/ui_guide_hook.js', 'utf8');
    const ext = fs.readFileSync('web/js/ui_my_ranch_ext.js', 'utf8');
    assert.ok(wm.includes('fmtOwned_') && wm.includes('formatHorseNameHtml('));
    assert.ok(gh.includes('patchCommanderBilingual_') && gh.includes("'bootstrap'") && gh.includes("'master'") && gh.includes("getElementById('pane-commander')"));
    assert.ok(ext.includes('buildMareMeritMap') && ext.includes('mr-merit-bdg') && ext.includes('🌱缺直女延系'));
  });

  test('V594-12 UI 雙軌仔出＆動態年份控制契約就位', () => {
    const ui = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    ['mxBroodMinK', 'mxRaceMinK', 'mxAllowSpec', 'mxSpecMinK', 'mxSpecFit3', 'mxSpecUniq', 'getYearBuySubLabel', 'engine_matrix_view.js'].forEach((tok) => {
      assert.ok(ui.includes(tok), `ui_ai_drawer.js missing ${tok}`);
    });
    const impM = ui.match(/import\s*\{([\s\S]*?)\}\s*from\s*'\.\/engine_matrix\.js'/);
    assert.ok(impM && impM[1].includes('buildSireBadgeLabel'), 'P0-1: ui_ai_drawer.js must import buildSireBadgeLabel from ./engine_matrix.js');
    assert.ok(ui.includes('saveMxTh_(MX.th)'), 'P1-2: reset must restore MX.th');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V5.9.4 Complete Suite ===');
  runV594Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V5.9.4 TESTS PASSED!`);
}
