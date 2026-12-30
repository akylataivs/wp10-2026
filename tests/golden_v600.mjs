// WP10 2026 V6.0 — 兩維度標籤大整併(4階印記★◎◯△＋3複選任務⚙️建系/🧪洗血/🎀珍藏)＋05自動分波/覆寫/防退役復活＋V5.9.5防當機＆雙軌門檻＆3+1錨點 回歸測試 (V600-01~14)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as DICT from '../web/js/engine_dict.js';
import * as ES from '../web/js/engine_strategy.js';
import * as STG from '../web/js/engine_stage.js';
import * as SC from '../web/js/engine_schedule.js';
import * as MX from '../web/js/engine_matrix.js';
import * as MV from '../web/js/engine_matrix_view.js';
import * as AI from '../web/js/engine_ai_pack.js';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';
import { observeSafe_ } from '../web/js/ui_guide_hook.js';
import { APP } from '../web/js/api.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtx600 = () => ({
  preset: 'presetA', gameYear: 1972, editWindow: 'AFTER_APR', langMode: 'ps5', editFlowMode: true,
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
    { nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', sireRaw: 'セフト', ranchStatus: '在籍中', region: 'JP', note: '[印:★]' },
    { nameJp: '舊三角馬', birthYear: 1970, sex: '牝', editLocation: '自家架空', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', spGrade: 'B', shunpatsu: 'A', konjo: 'A', junan: 'A', seishin: 'A', kashikosa: 'A', power: 'A', kenko: 'A', note: '[印:▲] 觀察中' },
    { nameJp: '清倉三角母', birthYear: 1966, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', note: '[印:△]' },
    { nameJp: '現役ナス母', birthYear: 1967, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', note: '[印:◎]' },
    { nameJp: '白毛建系公', birthYear: 1971, sex: '牡', editLocation: '自家架空', sireRaw: 'トキノミノル', ranchStatus: '現役中', region: 'JP', coat: '白毛', note: '[印:◯] [任:建系,珍藏]' },
    { nameJp: '建系保護牝', birthYear: 1971, sex: '牝', editLocation: '自家架空', sireRaw: 'トキノミノル', ranchStatus: '在籍中', region: 'JP', spGrade: 'C', shunpatsu: 'F', konjo: 'F', junan: 'F', seishin: 'F', kashikosa: 'F', power: 'F', kenko: 'F', note: '[任:建系]' }
  ],
  activeHorses: [
    { nameJp: '白毛建系公', birthYear: 1971, age: 3, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: '自動', note: '[印:◯] [任:建系,珍藏]', schedule: [] },
    { nameJp: '星神母讓路', birthYear: 1971, age: 3, sex: '牝', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: 'W3', note: '[印:★]', schedule: [] },
    { nameJp: '養生鍋底馬', birthYear: 1970, age: 4, sex: '牝', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: '🌱養生', note: '[印:◎]', schedule: [] },
    { nameJp: '已退役舊馬', birthYear: 1968, age: 4, sex: '牡', origin: 'JP', turf: '◎', dirt: '◎', minDist: 1600, maxDist: 2400, role: '已退役(轉01)', note: '[印:★]', schedule: [] }
  ],
  foals: [],
  master: [
    { id: 9601, nameJp: 'ラフィアン', nameEn: 'Ruffian', birthYear: 1972, sex: '牝', birthCountry: '米国', sireRaw: 'トムフール', subOutput: 5, shun: 8, ji: 7, sho: 7, uniqueTrait: '[固]超高速逃', sources: ['海外馬'] },
    { id: 9602, nameJp: '高仔競技72', nameEn: 'TopRace72', birthYear: 1972, sex: '牝', birthCountry: '米国', sireRaw: 'ナスルーラ', subOutput: 7, shun: 6, ji: 6, sho: 6, sources: ['海外馬'] },
    { id: 9603, nameJp: '普通低仔5', nameEn: 'Weak5', birthYear: 1972, sex: '牝', birthCountry: '日本', sireRaw: 'ナスルーラ', subOutput: 5, shun: 4, ji: 4, sho: 4, sources: ['日本馬'] }
  ],
  extAncestors: []
});

export function runV600Tests(test) {
  test('V600-01 全 17 檔體積紅線(含 engine_dict<=20KB / gas<=35KB / web<=38KB)、零BOM/Moji/PII、GAS純BMP與純引擎Zero-DOM', () => {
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
      ['tests/golden_v600.mjs', 45000]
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

  test('V600-02 舊碼讀取相容：▲→◯(絕不映△)、[👑主力]/[角:王牌]→★、備援→◎、清倉→△、副系/獨苗→建系', () => {
    assert.equal(ES.getMarkV6('[印:▲] 備註'), '◯', 'Old ▲ MUST map to ◯, never △');
    assert.equal(ES.getMarkV6('[👑主力] 舊馬'), '★');
    assert.equal(ES.getMarkV6('[角:王牌] 舊馬'), '★');
    assert.equal(ES.getMarkV6('[角:備援] 舊馬'), '◎');
    assert.equal(ES.getMarkV6('[角:清倉] 舊馬'), '△');
    assert.deepEqual(ES.getTasksFromNote('[角:副系] 舊馬'), ['建系']);
    assert.deepEqual(ES.getTasksFromNote('[角:獨苗] 舊馬'), ['建系']);
    assert.deepEqual(ES.getTasksFromNote('[角:珍藏] 舊馬'), ['珍藏']);
  });

  test('V600-03 任務貼紙支援多選 [任:建系,珍藏] 且寫入自動清洗舊標籤（零殘留 [👑主力]/[角:...]/[印:▲]）', () => {
    const n1 = ES.setTasksInNote('[👑主力] [印:▲] [角:副系] 自訂備註', ['建系', '珍藏']);
    assert.equal(n1, '[印:◯] [任:建系,珍藏] 自訂備註');
    const n2 = ES.toggleTaskInNote(n1, '洗血');
    assert.equal(n2, '[印:◯] [任:建系,洗血,珍藏] 自訂備註');
    const n3 = ES.setMarkV6InNote('[👑主力] [角:獨苗] 原註', '★');
    assert.equal(n3, '[印:★] [任:建系] 原註');
    assert.equal(DICT.isAceHorse({ note: '[印:★]' }), true);
    assert.equal(DICT.toggleAceTagInNote('備註', true), '[👑主力] 備註');
  });

  test('V600-04 ELITE_ONLY 防摺疊與 12 月清倉：⚙️建系 / 🧪洗血 / 🎀珍藏 三任務全面受保護', () => {
    const ctx = mkCtx600();
    const prof = { homebredFillyPolicy: 'ELITE_ONLY' };
    ['建系', '洗血', '珍藏'].forEach((t) => {
      const f = Object.assign({}, ctx.ranch[5], { note: `[任:${t}]` });
      const vis = ES.shouldShowByFillyPolicy(f, null, prof, ctx);
      assert.equal(vis.visible, true, `Task ${t} must be protected under ELITE_ONLY`);
    });
    const dec = AI.buildPs5CardDecRetire(ctx);
    assert.ok(!dec.cullCandidates.some((x) => x.horse.nameJp === '建系保護牝'), 'Task 建系 must be protected from Dec cull');
    assert.ok(!dec.cullCandidates.some((x) => x.horse.nameJp === '舊三角馬'), 'Old ▲ mapped to ◯ must NOT be culled');
    assert.ok(dec.cullCandidates.some((x) => x.horse.nameJp === '清倉三角母'), 'Explicit △ mare must be in cullCandidates');
  });

  test('V600-05 血統盤點自動排除 [印:△] 待清倉母馬，不誤扣偏多額度', () => {
    const ctx = mkCtx600(), g = buildGraphIndex(ctx, true);
    const inv = MX.buildRanchBloodlineInventory(g, ctx);
    assert.equal(inv.excludedCullCount, 1);
    assert.equal(inv.getForHorse({ sireRaw: 'ナスルーラ' }).count, 2, 'Counts 舊三角馬(◯) + 現役ナス母(◎), excludes 清倉三角母(△)');
  });

  test('V600-06 05 現役排程自動分波(★→W1 / ◎或建系→W2 / ◯→W3 / △→W4)＋手動覆寫(W3/🌱養生)＋已退役嚴格保留', () => {
    const ctx = mkCtx600();
    assert.equal(SC.resolveActiveHorseWave(ctx.activeHorses[0], ctx.ranch[4], ctx).wave, 2, '◯ + ⚙️建系 auto -> W2');
    assert.equal(SC.resolveActiveHorseWave(ctx.activeHorses[1], null, ctx).wave, 3, '★ mare manually overridden to W3');
    assert.equal(SC.resolveActiveHorseWave(ctx.activeHorses[2], null, ctx).wave, 5, '🌱養生 -> W5');
    assert.equal(SC.isRetiredActiveHorse(ctx.activeHorses[3]), true, '已退役 must NEVER be resurrected');
    assert.equal(SC.resolveActiveHorseWave(ctx.activeHorses[3], null, ctx).retired, true);
    assert.equal(SC.getHorseMaxRaces(ctx.activeHorses[2], ctx), 6, '🌱養生 uses loose race cap');
  });

  test('V600-07 engine_stage.js stageTasksChange 支援暫存、合併 payload 與單項取消還原', () => {
    const prevR = APP.ranch, prevA = APP.activeHorses;
    try {
      APP.ranch = [{ nameJp: '測試貼紙馬', birthYear: 1971, sex: '牡', ranchStatus: '在籍中', note: '[印:◎] 測試' }];
      APP.activeHorses = [];
      STG.clearStagedSilent(APP);
      STG.stageTasksChange([{ nameJp: '測試貼紙馬', birthYear: 1971 }], ['建系', '珍藏'], { silentEmit: true }, APP);
      assert.equal(APP.ranch[0].note, '[印:◎] [任:建系,珍藏] 測試');
      const pl = STG.buildCommitPayload(APP);
      assert.equal(pl.notePatches.length, 1);
      assert.equal(pl.notePatches[0].hasTasks, true);
      assert.deepEqual(pl.notePatches[0].tasks, ['建系', '珍藏']);
      STG.undoLastStaged(APP);
      assert.equal(APP.ranch[0].note, '[印:◎] 測試');
    } finally {
      STG.clearStagedSilent(APP);
      APP.ranch = prevR; APP.activeHorses = prevA;
    }
  });

  test('V600-08 矩陣快選瘦身 11 主鈕＋6 更多快選＋TASK_LINE/WASH/TREASURE 精準篩選', () => {
    assert.equal(MX.MATRIX_PRESETS.length, 11);
    assert.ok(MX.MATRIX_PRESETS_MORE.length >= 5);
    const ctx = mkCtx600();
    assert.equal(MX.selectSiresByPreset(ctx.ranch, 'TASK_LINE', {}, ctx).selectedCount, 1);
    assert.equal(MX.selectSiresByPreset(ctx.ranch, 'TASK_TREASURE', {}, ctx).selectedCount, 1);
    assert.equal(MX.selectSiresByPreset(ctx.ranch, 'MARK_STAR', {}, ctx).selectedCount, 1);
  });

  test('V600-09 AI JSON 匯入器支援 tasks 多選＋marks(▲自動轉◯)', () => {
    const ctx = mkCtx600();
    const raw = JSON.stringify({
      year: 1972,
      marks: [{ horse: '白毛建系公', mark: '▲' }],
      tasks: [{ horse: '白毛建系公', tasks: ['建系', '洗血', '珍藏'] }]
    });
    const res = AI.parseAndValidateAIDecisionJson(raw, ctx);
    assert.equal(res.ok, true);
    assert.equal(res.marks[0].mark, '◯');
    assert.deepEqual(res.tasks[0].tasks, ['建系', '洗血', '珍藏']);
  });

  test('V600-10 V5.9.5 繼承驗證：全量史實母馬庫雙軌仔出門檻＋Ruffian特例放行＋MutationObserver 防無窮重入', () => {
    const ctx = mkCtx600(), g = buildGraphIndex(ctx, true);
    const rOn = MX.resolveMatrixMarePool({
      marePool: 'master_ps5', yearMin: 1972, yearMax: 1972,
      applyThresholdsInMaster: true, buyThresholds: MX.DEFAULT_BUY_THRESHOLDS, graph: g
    }, ctx);
    const nms = rOn.mares.map((m) => m.nameJp);
    assert.ok(nms.includes('ラフィアン') && nms.includes('高仔競技72') && !nms.includes('普通低仔5'));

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

  test('V600-11 GAS 04 純 BMP 兩維度寫入契約（支援 tasks / [任:...] / ▲→◯ / commitStagedChanges hasTasks）', () => {
    const g4 = fs.readFileSync('gas/04_Batch_Actions.js', 'utf8');
    ['VALID_MARKS_V6_GAS_', 'VALID_TASKS_V6_GAS_', 'normalizeTasksV6Gas_', 'buildCleanNoteV6Gas_', 'np.hasTasks', '\\u4EFB:'].forEach((tok) => {
      assert.ok(g4.includes(tok), `gas/04_Batch_Actions.js missing ${tok}`);
    });
  });

  test('V600-12 UI 完整掛載契約（4階印記鈕、牧場3貼紙卡片升級、矩陣更多快選＋3+1錨點、排程波次覆寫）', () => {
    const fp = fs.readFileSync('web/js/ui_filter_panel.js', 'utf8');
    const ext = fs.readFileSync('web/js/ui_my_ranch_ext.js', 'utf8');
    const ui = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    const sc = fs.readFileSync('web/js/ui_schedule.js', 'utf8');
    const sb = fs.readFileSync('web/js/ui_strategy_bar.js', 'utf8');
    assert.ok(fp.includes("['★', '◎', '◯', '△']") && !fp.includes("['★', '◎', '◯', '▲', '△']"));
    assert.ok(ext.includes('syncCardTaskPills_') && ext.includes('withPausedObserver_') && ext.includes('isSelfBarMutation_'));
    assert.ok(ui.includes('mxSirePresetMore') && ui.includes('mxMasterUseTh') && ui.includes('mxEditAnchors'));
    assert.ok(sc.includes('sc-wave-sel') && sc.includes('renderTaskPillsHtml') && sc.includes('isRetiredActiveHorse'));
    assert.ok(sb.includes('openBranchAnchorsModal') && sb.includes('applyHorseTaskToggle'));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0 Complete Suite ===');
  runV600Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0 TESTS PASSED!`);
}
