// WP10 2026 V5.9.3 — 選項A(親系統血統稀缺+即時勾選+白話+嚴格可Edit) + 選項B(我的牧場快篩/建議角色+12月保護) 回歸測試 (V593-01~10)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as ES from '../web/js/engine_strategy.js';
import * as MX from '../web/js/engine_matrix.js';
import * as AI from '../web/js/engine_ai_pack.js';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';
import { buildSystemRoleSuggestions } from '../web/js/ui_my_ranch_ext.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtx593 = () => ({
  preset: 'presetA', gameYear: 1972, editWindow: 'AFTER_APR', langMode: 'ps5', editFlowMode: true,
  systems: [
    { jp: 'ザテトラーク', key: 'The Tetrarch', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立', worldPct: 0.6, jpPct: 0.4, blocked: false },
    { jp: 'ナスルーラ', key: 'Nasrullah', kind: '親', parentJp: '', sysType: 'SP', status: '確立', worldPct: 13.2, jpPct: 12.0, blocked: false },
    { jp: 'ボールドルーラー', key: 'Bold Ruler', kind: '子', parentJp: 'ナスルーラ', sysType: 'SP', status: '確立', worldPct: 3.1, jpPct: 2.8, blocked: false },
    { jp: 'トムフール', key: 'Tom Fool', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 1.4, jpPct: 0.2, blocked: false },
    { jp: 'マッチェム', key: 'Matchem', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 0.9, jpPct: 0.1, blocked: false }
  ],
  ancestors: [],
  breedingParams: [
    { key: 'BLOOD_6', presetA: 4 }, { key: 'BLOOD_7', presetA: 6 }, { key: 'BLOOD_8', presetA: 8 },
    { key: 'OUTCROSS_BONUS', presetA: 1 }, { key: 'FACILITY_LV_PER', presetA: 1 }, { key: 'NICKS_SINGLE_BONUS', presetA: 2 }
  ],
  scheduleParams: [{ key: 'ANCESTOR_FOUNDER_NAME', value: 'トキノミノル' }],
  ranch: [
    { nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', sireRaw: 'セフト', ranchStatus: '在籍中', region: 'JP', note: '[👑主力]' },
    { nameJp: 'ナス母1', birthYear: 1966, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP' },
    { nameJp: 'ナス母2', birthYear: 1967, sex: '牝', sireRaw: 'ボールドルーラー', ranchStatus: '在籍中', region: 'JP' },
    { nameJp: 'ナス母3', birthYear: 1968, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '現役中', region: 'JP' },
    { nameJp: 'ナス母4', birthYear: 1971, sex: '牝', sireRaw: 'ボールドルーラー', ranchStatus: '待買清單', region: 'US' },
    { nameJp: 'トム母1', birthYear: 1966, sex: '牝', sireRaw: 'トムフール', ranchStatus: '在籍中', region: 'JP' },
    { nameJp: 'アキラ備援淘汰體質', birthYear: 1971, sex: '牝', editLocation: '自家架空', ranchStatus: '在籍中', region: 'JP', spGrade: 'C', shunpatsu: 'F', konjo: 'F', junan: 'F', seishin: 'F', kashikosa: 'F', power: 'F', kenko: 'F', note: '[角:備援]' },
    { nameJp: 'アキラ珍藏白毛', birthYear: 1971, sex: '牝', editLocation: '自家架空', ranchStatus: '幼駒', region: 'JP', spGrade: 'B', shunpatsu: 'C', konjo: 'C', junan: 'C', seishin: 'C', kashikosa: 'C', power: 'C', kenko: 'C', coat: '白毛', note: '' },
    { nameJp: 'アキラ必留未設', birthYear: 1971, sex: '牝', editLocation: '自家架空', ranchStatus: '幼駒', region: 'JP', spGrade: 'A', shunpatsu: 'S', konjo: 'S', junan: 'A', seishin: 'A', kashikosa: 'A', power: 'S', kenko: 'S', note: '' }
  ],
  activeHorses: [],
  master: [
    { id: 9101, nameJp: '當年0歲不可改母', birthYear: 1972, sex: '牝', birthCountry: '日本', sireRaw: 'ナスルーラ', subOutput: 9, shun: 6, ji: 6, sho: 6, sources: ['日本馬'] },
    { id: 9102, nameJp: '明年可改空缺母', birthYear: 1973, sex: '牝', birthCountry: '米国', sireRaw: 'マッチェム', subOutput: 9, shun: 6, ji: 6, sho: 6, sources: ['海外馬'] },
    { id: 9103, nameJp: '後年可改偏多母', birthYear: 1975, sex: '牝', birthCountry: '米国', sireRaw: 'ナスルーラ', subOutput: 9, shun: 6, ji: 6, sho: 6, sources: ['海外馬'] },
    { id: 9104, nameJp: '未來名駒之子', birthYear: 1980, sex: '牡', birthCountry: '米国', sireRaw: 'ヘイロー', damRaw: '明年可改空缺母', sources: ['海外馬'] }
  ],
  extAncestors: []
});

export function runV593Tests(test) {
  test('V593-01 全檔體積紅線、零BOM/Moji/PII、GAS純BMP與純引擎Zero-DOM', () => {
    const caps = [
      ['gas/04_Batch_Actions.js', 35840],
      ['web/js/engine_strategy.js', 38912],
      ['web/js/ui_strategy_bar.js', 38912],
      ['web/js/engine_ai_pack.js', 38912],
      ['web/js/engine_matrix.js', 38912],
      ['web/js/ui_ai_drawer.js', 38912],
      ['web/js/ui_my_ranch_ext.js', 38912],
      ['web/js/ui_guide_hook.js', 38912],
      ['web/sw.js', 38912],
      ['tests/golden_v593.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
      if (p.startsWith('gas/')) {
        for (const ch of raw) assert.ok(ch.codePointAt(0) <= 0xFFFF, `4-byte char in ${p}`);
      }
    });
    ['web/js/engine_strategy.js', 'web/js/engine_ai_pack.js', 'web/js/engine_matrix.js'].forEach((p) => {
      assert.ok(!/\b(document|window)\./.test(fs.readFileSync(p, 'utf8')), `${p} must be Zero-DOM`);
    });
  });

  test('V593-02 牧場親系統血統盤點（ナスルーラ＋ボールドルーラー合併計4匹偏多、トムフール1匹稀缺、マッチェム0匹空缺）', () => {
    const ctx = mkCtx593(), g = buildGraphIndex(ctx, true);
    const inv = MX.buildRanchBloodlineInventory(g, ctx);
    const nas = inv.getForHorse({ sireRaw: 'ナスルーラ' });
    const br = inv.getForHorse({ sireRaw: 'ボールドルーラー' });
    const tf = inv.getForHorse({ sireRaw: 'トムフール' });
    const mc = inv.getForHorse({ sireRaw: 'マッチェム' });
    assert.equal(nas.count, 4);
    assert.equal(br.count, 4, 'Sub-system Bold Ruler must merge into parent system Nasrullah');
    assert.equal(nas.level, 'CROWDED');
    assert.equal(tf.count, 1);
    assert.equal(tf.level, 'SCARCE');
    assert.equal(mc.count, 0);
    assert.equal(mc.level, 'EMPTY');
  });

  test('V593-03 即時勾選血統徽章格式化（0匹→0+1匹稀缺、3匹→3+1匹偏多）', () => {
    assert.equal(MX.formatBloodStockText(0, 0), '🟢空缺(0匹)');
    assert.equal(MX.formatBloodStockText(0, 1), '🔵稀缺(0+1匹)');
    assert.equal(MX.formatBloodStockText(3, 1), '🔴偏多(3+1匹)');
  });

  test('V593-04 嚴格僅可Edit（EDIT_ONLY）與未來1~3年可Edit（EDIT_FUTURE3）精準對齊 4月後鎖', () => {
    const ctx = mkCtx593(), g = buildGraphIndex(ctx, true);
    const rEdit = MX.resolveMatrixMarePool({ marePool: 'year_buy_both', yearBuySub: 'EDIT_ONLY', graph: g }, ctx);
    assert.deepEqual(rEdit.mares.map((m) => m.nameJp), ['明年可改空缺母'], 'AFTER_APR EDIT_ONLY must exclude 1972 0yo and 1975');
    const rFut3 = MX.resolveMatrixMarePool({ marePool: 'year_buy_both', yearBuySub: 'EDIT_FUTURE3', graph: g }, ctx);
    assert.deepEqual(rFut3.mares.map((m) => m.nameJp), ['明年可改空缺母', '後年可改偏多母'], 'EDIT_FUTURE3 must cover 1973..1975');
  });

  test('V593-05 僅稀缺血統（onlyScarceBlood）與會生未來史實駒（onlyFutureFoal）快篩精準過濾', () => {
    const ctx = mkCtx593(), g = buildGraphIndex(ctx, true);
    const offIdx = { byDam: new Map([[MX.makeMatrixHorseKey({ nameJp: '明年可改空缺母' }).split('_')[0], [ctx.master[3]]]]) };
    const rSc = MX.resolveMatrixMarePool({ marePool: 'year_buy_both', yearBuySub: 'EDIT_FUTURE3', onlyScarceBlood: true, graph: g }, ctx);
    assert.deepEqual(rSc.mares.map((m) => m.nameJp), ['明年可改空缺母']);
    const rFf = MX.resolveMatrixMarePool({ marePool: 'year_buy_both', yearBuySub: 'EDIT_FUTURE3', onlyFutureFoal: true, graph: g, offspringIdx: offIdx }, ctx);
    assert.deepEqual(rFf.mares.map((m) => m.nameJp), ['明年可改空缺母']);
  });

  test('V593-06 綜合採購分納入親系統稀缺獎懲：空缺0匹顯著勝過同條件偏多4匹', () => {
    const ctx = mkCtx593(), g = buildGraphIndex(ctx, true);
    const fakeMx = {
      gameYear: 1972, profile: { facilityMode: 'NORM_6' },
      sireMeta: [{ sire: ctx.ranch[0], isOwn: true, shortName: 'トキノ' }],
      rows: [
        { rowKey: 'a_1973', mare: ctx.master[1], effMare: ctx.master[1], kodashi: 9, fit3: 18, sysLabel: 'マッチ無', tags: [], futFoals: [], cells: [{ res: { explosion: 30, forbidden: false, hasBlockedST: false }, isSp2: false }] },
        { rowKey: 'b_1975', mare: ctx.master[2], effMare: ctx.master[2], kodashi: 9, fit3: 18, sysLabel: 'ナスSP', tags: [], futFoals: [], cells: [{ res: { explosion: 30, forbidden: false, hasBlockedST: false }, isSp2: false }] }
      ]
    };
    const enr = MX.enrichMatrixStats(fakeMx, { graph: g, isMasterPool: true }, ctx);
    const byBuy = MX.sortMatrixRows(enr.rows, 'buy', 'desc');
    assert.equal(byBuy[0].mare.nameJp, '明年可改空缺母', 'Empty parent line (+4) + rare (+3) must outscore crowded Nasrullah (-2)');
    const byRare = MX.sortMatrixRows(enr.rows, 'blood_rare', 'desc');
    assert.equal(byRare[0].mare.nameJp, '明年可改空缺母');
  });

  test('V593-07 採購複判包自動附帶牧場親系統盤點與每列同親系頭數', () => {
    const ctx = mkCtx593(), g = buildGraphIndex(ctx, true);
    const raw = AI.buildMxNMatrix([ctx.ranch[0]], [ctx.master[1], ctx.master[2]], { graph: g }, ctx);
    const enr = MX.enrichMatrixStats(raw, { graph: g, isMasterPool: true }, ctx);
    const pkt = MX.buildProcurementReviewPacket(enr, { graph: g, scope: 'TOP20' }, ctx);
    assert.ok(pkt.text.includes('ranchParentBloodlines:') && pkt.text.includes('系(牧場同親系)') && pkt.text.includes('空缺0'));
  });

  test('V593-08 12月清倉卡保護 🛡️備援/🌟副系/🎀珍藏（絕不因系統判定淘汰而誤列入清倉）', () => {
    const ctx = mkCtx593();
    const dec = AI.buildPs5CardDecRetire(ctx);
    assert.ok(!dec.cullCandidates.some((x) => x.horse.nameJp === 'アキラ備援淘汰體質'), 'Protected role 備援 must NEVER appear in cullCandidates');
  });

  test('V593-09 我的牧場 buildSystemRoleSuggestions：僅掃描未設角色自家架空馬並準確建議珍藏/備援', () => {
    const ctx = mkCtx593();
    const sugs = buildSystemRoleSuggestions(ctx.ranch, ctx);
    const byName = Object.fromEntries(sugs.map((x) => [x.nameJp, x.suggestedRole]));
    assert.equal(byName['アキラ珍藏白毛'], '珍藏');
    assert.equal(byName['アキラ必留未設'], '備援');
    assert.equal(byName['アキラ備援淘汰體質'], undefined, 'Horse with existing role must be skipped');
  });

  test('V593-10 介面白話化、雙主戰場鈕、sw.js 登錄與 ui_guide_hook 掛載契約', () => {
    const ui = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    const sb = fs.readFileSync('web/js/ui_strategy_bar.js', 'utf8');
    const gh = fs.readFileSync('web/js/ui_guide_hook.js', 'utf8');
    const sw = fs.readFileSync('web/sw.js', 'utf8');
    assert.ok(ui.includes('mxModeOwn') && ui.includes('mxModeBuy') && ui.includes('mxOnlyScarce') && ui.includes('mxOnlyFutFoal') && ui.includes('refreshBloodBadges_'));
    assert.ok(sb.includes('施設基準:') && sb.includes('自產母馬:') && sb.includes('10傑滿配(全滿+6)'));
    assert.ok(gh.includes("import { initMyRanchExt } from './ui_my_ranch_ext.js'") && gh.includes('initMyRanchExt()'));
    assert.ok(sw.includes('./js/ui_my_ranch_ext.js') && sw.includes('./guide.html'));
    const ext = fs.readFileSync('web/js/ui_my_ranch_ext.js', 'utf8');
    assert.ok(ext.includes('dataset.origIdx') && ext.includes('applyBatchRoleChange('), 'P1-1 restore origIdx & P1-2 Plan A sync');
    assert.ok(!ui.includes("'<div class=\"badge b-ok\" style=\"${S_MT4}\">"), 'P1-3 S_MT4 badge must use template backticks');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V5.9.3 Complete Suite ===');
  runV593Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V5.9.3 TESTS PASSED!`);
}
