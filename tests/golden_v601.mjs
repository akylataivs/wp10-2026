// WP10 2026 V6.0.1 — P0 防當機＋雙軸還原(8角色×5印記細排＋建系防摺疊)＋05自動分波/覆寫/防退役復活＋血統盤點預設僅計已持有＋母馬高齡參數(14/17歲) 回歸測試 (V601-01~12)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as ES from '../web/js/engine_strategy.js';
import * as SC from '../web/js/engine_schedule.js';
import * as MX from '../web/js/engine_matrix.js';
import * as MV from '../web/js/engine_matrix_view.js';
import * as AI from '../web/js/engine_ai_pack.js';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';
import { observeSafe_ } from '../web/js/ui_guide_hook.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtx601 = () => ({
  preset: 'presetA', gameYear: 1972, editWindow: 'AFTER_APR', langMode: 'ps5', editFlowMode: true,
  systems: [
    { jp: 'ザテトラーク', key: 'The Tetrarch', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立', worldPct: 0.6, blocked: false },
    { jp: 'ナスルーラ', key: 'Nasrullah', kind: '親', parentJp: '', sysType: 'SP', status: '確立', worldPct: 13.2, blocked: false },
    { jp: 'ボールドルーラー', key: 'Bold Ruler', kind: '子', parentJp: 'ナスルーラ', sysType: 'SP', status: '確立', worldPct: 3.1, blocked: false },
    { jp: 'トムフール', key: 'Tom Fool', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 1.4, blocked: false }
  ],
  ancestors: [],
  breedingParams: [
    { key: 'BLOOD_6', presetA: 4 }, { key: 'BLOOD_7', presetA: 6 }, { key: 'BLOOD_8', presetA: 8 },
    { key: 'OUTCROSS_BONUS', presetA: 1 }, { key: 'FACILITY_LV_PER', presetA: 1 }, { key: 'NICKS_SINGLE_BONUS', presetA: 2 }
  ],
  scheduleParams: [{ key: 'ANCESTOR_FOUNDER_NAME', value: 'トキノミノル' }],
  ranch: [
    { nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', sireRaw: 'セフト', ranchStatus: '在籍中', region: 'JP', note: '[👑主力] [印:★] [角:王牌]' },
    { nameJp: '已持有ナス母1', birthYear: 1966, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', note: '' },
    { nameJp: '已持有ナス母2', birthYear: 1969, sex: '牝', sireRaw: 'ボールドルーラー', ranchStatus: '現役中', region: 'JP', note: '' },
    { nameJp: '未來秘書處女待買', birthYear: 1978, sex: '牝', sireRaw: 'ボールドルーラー', ranchStatus: '待買清單', region: 'US', note: '' },
    { nameJp: '清倉ナス母', birthYear: 1965, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', note: '[角:清倉]' },
    { nameJp: '十七歲老母', birthYear: 1955, sex: '牝', sireRaw: 'トムフール', ranchStatus: '在籍中', region: 'JP', note: '' },
    { nameJp: '建系架空牝', birthYear: 1971, sex: '牝', editLocation: '自家架空', sireRaw: 'トキノミノル', ranchStatus: '在籍中', region: 'JP', spGrade: 'C', shunpatsu: 'F', konjo: 'F', junan: 'F', seishin: 'F', kashikosa: 'F', power: 'F', kenko: 'F', note: '[角:建系]' }
  ],
  activeHorses: [
    { nameJp: '王牌星公', birthYear: 1969, age: 3, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: '自動', note: '[👑主力] [印:★] [角:王牌]', schedule: [] },
    { nameJp: '王牌圈公', birthYear: 1969, age: 3, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: '自動', note: '[👑主力] [印:◯] [角:王牌]', schedule: [] },
    { nameJp: '王牌母讓路', birthYear: 1969, age: 3, sex: '牝', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: 'W3', note: '[👑主力] [印:★] [角:王牌]', schedule: [] },
    { nameJp: '副系建系公', birthYear: 1969, age: 3, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: '自動', note: '[印:◎] [角:副系]', schedule: [] },
    { nameJp: '養生鍋底馬', birthYear: 1968, age: 4, sex: '牝', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: '🌱養生', note: '[角:備援]', schedule: [] },
    { nameJp: '已退役舊馬', birthYear: 1966, age: 6, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: '🎓已退役', note: '[角:王牌]', schedule: [] }
  ],
  foals: [],
  master: [
    { id: 9701, nameJp: 'ラフィアン', nameEn: 'Ruffian', birthYear: 1972, sex: '牝', birthCountry: '米国', sireRaw: 'トムフール', subOutput: 5, shun: 8, ji: 7, sho: 7, uniqueTrait: '[固]超高速逃', sources: ['海外馬'] },
    { id: 9702, nameJp: '高仔競技72', nameEn: 'TopRace72', birthYear: 1972, sex: '牝', birthCountry: '米国', sireRaw: 'ナスルーラ', subOutput: 7, shun: 6, ji: 6, sho: 6, sources: ['海外馬'] },
    { id: 9703, nameJp: '普通低仔5', nameEn: 'Weak5', birthYear: 1972, sex: '牝', birthCountry: '日本', sireRaw: 'ナスルーラ', subOutput: 5, shun: 4, ji: 4, sho: 4, sources: ['日本馬'] }
  ],
  extAncestors: []
});

export function runV601Tests(test) {
  test('V601-01 全 17 檔體積紅線(gas<=35KB / engine_dict<=20KB / web<=38KB)、零BOM/Moji/PII、GAS純BMP與純引擎Zero-DOM', () => {
    const caps = [
      ['gas/04_Batch_Actions.js', 35840],
      ['web/js/engine_dict.js', 20000],
      ['web/js/engine_strategy.js', 38912],
      ['web/js/engine_stage.js', 38912],
      ['web/js/engine_schedule.js', 38912],
      ['web/js/engine_ai_pack.js', 38912],
      ['web/js/engine_matrix.js', 38912],
      ['web/js/engine_matrix_view.js', 38912],
      ['web/js/ui_filter_panel.js', 38912],
      ['web/js/ui_strategy_bar.js', 38912],
      ['web/js/ui_my_ranch_ext.js', 38912],
      ['web/js/ui_guide_hook.js', 38912],
      ['web/js/ui_commander.js', 38912],
      ['web/js/ui_ai_drawer.js', 38912],
      ['web/js/ui_schedule.js', 38912],
      ['web/js/ui_schedule_modal.js', 38912],
      ['tests/golden_v601.mjs', 45000]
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
    ['web/js/engine_dict.js', 'web/js/engine_strategy.js', 'web/js/engine_schedule.js', 'web/js/engine_ai_pack.js', 'web/js/engine_matrix.js', 'web/js/engine_matrix_view.js'].forEach((p) => {
      assert.ok(!/\b(document|window)\./.test(fs.readFileSync(p, 'utf8')), `${p} must be Zero-DOM`);
    });
  });

  test('V601-02 P0 防當機根治：ui_my_ranch_ext.js 強制 disconnect/takeRecords/冪等寫入＋observeSafe_ 絕不無窮重入', () => {
    const ext = fs.readFileSync('web/js/ui_my_ranch_ext.js', 'utf8');
    assert.ok(ext.includes('withPausedObserver_') && ext.includes('_mrObs.disconnect()') && ext.includes('takeRecords()'));
    assert.ok(ext.includes('isSelfBarMutation_') && ext.includes('setTextIfDiff_') && ext.includes('orderChanged'));

    const prevMO = globalThis.MutationObserver;
    let runCnt = 0;
    try {
      let active = false, savedCb = null;
      globalThis.MutationObserver = class FakeMO {
        constructor(cb) { savedCb = cb; }
        observe() { active = true; }
        disconnect() { active = false; }
        takeRecords() { return []; }
      };
      const el = { id: 'pane-test' };
      observeSafe_(el, () => { runCnt++; if (active) savedCb([{ target: el }]); });
      savedCb([{ target: el }]);
      assert.equal(runCnt, 1);
    } finally {
      globalThis.MutationObserver = prevMO;
    }
  });

  test('V601-03 雙軸完整保留：8大角色＋5階印記(★◎◯▲△)＋⚙️建系納入 ELITE_ONLY 與 12月清倉保護', () => {
    assert.deepEqual(ES.ROLE_LIST, ['', '王牌', '備援', '副系', '獨苗', '建系', '洗血', '珍藏', '清倉']);
    assert.ok(ES.PROTECTED_ROLES.includes('建系'));
    const ctx = mkCtx601();
    const vis = ES.shouldShowByFillyPolicy(ctx.ranch[6], null, { homebredFillyPolicy: 'ELITE_ONLY' }, ctx);
    assert.equal(vis.visible, true, '建系 filly must stay visible under ELITE_ONLY');
    const fp = fs.readFileSync('web/js/ui_filter_panel.js', 'utf8');
    assert.ok(fp.includes("['★', '◎', '◯', '▲', '△']"), '5-tier mark bar must stay intact for intra-role fine sorting');
  });

  test('V601-04 血統盤點預設僅計「已持有且已出生」母馬（排除未來待買秘書處直女），勾選 includeWish 才計入', () => {
    const ctx = mkCtx601(), g = buildGraphIndex(ctx, true);
    const invOwned = MX.buildRanchBloodlineInventory(g, ctx);
    assert.equal(invOwned.includeWish, false);
    assert.equal(invOwned.excludedWishCount, 1);
    assert.equal(invOwned.excludedCullCount, 1);
    assert.equal(invOwned.getForHorse({ sireRaw: 'ナスルーラ' }).count, 2, 'Must count only owned Nasrullah mares, NOT future wishlist Secretariat daughter');
    assert.equal(invOwned.getForHorse({ sireRaw: 'ナスルーラ' }).wishRefCount, 1);

    const invWithWish = MX.buildRanchBloodlineInventory(g, ctx, { includeWish: true });
    assert.equal(invWithWish.getForHorse({ sireRaw: 'ナスルーラ' }).count, 3);
  });

  test('V601-05 母馬高齡換血門檻參數化（預設 14 黃 / 17 紅，可由 08 表自訂）同步矩陣與 12 月清倉卡', () => {
    const ctx = mkCtx601();
    assert.deepEqual(ES.getMareRetireAgeThresholds(ctx), { warnAge: 14, alertAge: 17 });
    assert.equal(ES.evalMareAgeLevel({ age: 17, seasonsLeft: 6 }, ctx), 'danger');
    assert.equal(ES.evalMareAgeLevel({ age: 14, seasonsLeft: 9 }, ctx), 'warn');
    assert.equal(ES.evalMareAgeLevel({ age: 13, seasonsLeft: 10 }, ctx), 'ok');
    assert.equal(MX.formatMareAgeMeta({ age: 17, isOwnRanch: true, seasonsLeft: 6 }, ctx), '17歲・剩6季');
    assert.equal(MX.formatMareAgeMeta({ age: 10, isOwnRanch: true, seasonsLeft: 13 }, ctx), '10歲');
    const dec = AI.buildPs5CardDecRetire(ctx);
    assert.ok(dec.cullCandidates.some((x) => x.horse.nameJp === '十七歲老母' && x.reason.includes('17歲')));

    ctx.scheduleParams.push({ key: ES.MARE_ALERT_AGE_PARAM_KEY, value: '19' }, { key: ES.MARE_WARN_AGE_PARAM_KEY, value: '16' });
    assert.deepEqual(ES.getMareRetireAgeThresholds(ctx), { warnAge: 16, alertAge: 19 });
    assert.equal(ES.evalMareAgeLevel({ age: 17, seasonsLeft: 6 }, ctx), 'warn');
  });

  test('V601-06 05 現役排程雙軸連動：8角色分波＋同波次內依★◎◯▲△細排＋手動覆寫(W3/🌱養生)＋已退役不復活', () => {
    const ctx = mkCtx601();
    const wStar = SC.resolveActiveHorseWave(ctx.activeHorses[0], null, ctx);
    const wCir = SC.resolveActiveHorseWave(ctx.activeHorses[1], null, ctx);
    const wOver = SC.resolveActiveHorseWave(ctx.activeHorses[2], null, ctx);
    const wSub = SC.resolveActiveHorseWave(ctx.activeHorses[3], null, ctx);
    const wRest = SC.resolveActiveHorseWave(ctx.activeHorses[4], null, ctx);
    const wRet = SC.resolveActiveHorseWave(ctx.activeHorses[5], null, ctx);
    assert.equal(wStar.wave, 1);
    assert.equal(wCir.wave, 1);
    assert.ok(wStar.markRank > wCir.markRank, '★ must outrank ◯ inside same Wave 1');
    assert.equal(wOver.wave, 3, 'Manual W3 override lets ★ mare yield to colts');
    assert.equal(wSub.wave, 2, '副系 auto -> Wave 2');
    assert.equal(wRest.wave, 5);
    assert.equal(wRet.retired, true);
    assert.equal(SC.isRetiredActiveHorse(ctx.activeHorses[5]), true);
  });

  test('V601-07 修復 V53-06 契約：ui_schedule.js 完整保留 SC.dirty、!SC.dirty && r.activeHorses 與 renderPedigreeTreeHtml', () => {
    const sc = fs.readFileSync('web/js/ui_schedule.js', 'utf8');
    assert.ok(sc.includes('SC.dirty') && sc.includes('!SC.dirty && r.activeHorses') && sc.includes('renderPedigreeTreeHtml(pedTarget'));
    assert.ok(sc.includes('sc-wave-sel') && sc.includes('renderRoleSelectHtml'));
  });

  test('V601-08 矩陣快選瘦身 11 主鈕＋12 更多快選＋全量庫雙軌仔出門檻＋血統含待買開關', () => {
    assert.equal(MX.MATRIX_PRESETS.length, 11);
    assert.equal(MX.MATRIX_PRESETS_MORE.length, 12);
    const ctx = mkCtx601(), g = buildGraphIndex(ctx, true);
    const rOn = MX.resolveMatrixMarePool({
      marePool: 'master_ps5', yearMin: 1972, yearMax: 1972,
      applyThresholdsInMaster: true, buyThresholds: MX.DEFAULT_BUY_THRESHOLDS, graph: g
    }, ctx);
    const nms = rOn.mares.map((m) => m.nameJp);
    assert.ok(nms.includes('ラフィアン') && nms.includes('高仔競技72') && !nms.includes('普通低仔5'));

    const ui = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    const mv = fs.readFileSync('web/js/engine_matrix_view.js', 'utf8');
    assert.ok(ui.includes('mxSirePresetMore') && ui.includes('mxBloodIncWish') && ui.includes('mxMasterUseTh') && ui.includes('mxEditAnchors'));
    assert.ok(mv.includes('mxBloodIncWish') && mv.includes('renderBuyThresholdBarHtml'));
  });

  test('V601-09 憲法彈窗整合 3+1 錨點與母馬高齡門檻編輯＋指揮中心動態顯示高齡門檻', () => {
    const sb = fs.readFileSync('web/js/ui_strategy_bar.js', 'utf8');
    const cmd = fs.readFileSync('web/js/ui_commander.js', 'utf8');
    assert.ok(sb.includes('openBranchAnchorsModal') && sb.includes('baWarnAge') && sb.includes('baAlertAge'));
    assert.ok(cmd.includes('cmdEditAnchors') && cmd.includes('getMareRetireAgeThresholds') && cmd.includes('evalMareAgeLevel'));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0.1 Complete Suite ===');
  runV601Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0.1 TESTS PASSED!`);
}
