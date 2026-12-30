// WP10 2026 V5.9-R2 — M×N 矩陣全能選妃＆免記馬名一鍵選組＆採購複判包回歸測試 (V590-01~09)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as MX from '../web/js/engine_matrix.js';
import * as AI from '../web/js/engine_ai_pack.js';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';
import { calcRelativeAge } from '../web/js/engine_filter_sort.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;

const MOCK_V590 = {
  preset: 'presetA', gameYear: 1972, editWindow: 'BEFORE_APR', langMode: 'ps5', editFlowMode: true,
  systems: [
    { jp: 'ザテトラーク', key: 'The Tetrarch', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立', worldPct: 0.6, nicksTargets: 'ヒンドスタン', blocked: false },
    { jp: 'ヒンドスタン', key: 'Hindostan', kind: '子', parentJp: 'セントサイモン', sysType: '無', status: '確立', worldPct: 1.7, blocked: false },
    { jp: 'ナスルーラ', key: 'Nasrullah', kind: '親', parentJp: '', sysType: 'SP', status: '確立', worldPct: 13.2, blocked: false },
    { jp: 'トムフール', key: 'Tom Fool', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 1.4, blocked: false },
    { jp: 'リボー', key: 'Ribot', kind: '子', parentJp: 'セントサイモン', sysType: 'ST', status: '確立', worldPct: 2.5, blocked: true }
  ],
  ancestors: [],
  breedingParams: [
    { key: 'BLOOD_6', presetA: 4 }, { key: 'BLOOD_7', presetA: 6 }, { key: 'BLOOD_8', presetA: 8 },
    { key: 'OUTCROSS_BONUS', presetA: 1 }, { key: 'FACILITY_LV_PER', presetA: 1 }, { key: 'NICKS_SINGLE_BONUS', presetA: 2 }
  ],
  scheduleParams: [{ key: 'ANCESTOR_FOUNDER_NAME', value: 'トキノミノル' }],
  ranch: [
    { nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', sireRaw: 'セフト', ranchStatus: '在籍中', region: 'JP', note: '[👑主力] [印:★]' },
    { nameJp: 'アキラスティール', birthYear: 1971, sex: '牡', sireRaw: 'トキノミノル', ranchStatus: '幼駒', region: 'JP', note: '[👑主力] [角:王牌]' },
    { nameJp: 'アキラエルベス', birthYear: 1969, sex: '牡', sireRaw: 'トキノミノル', ranchStatus: '現役中', region: 'EU', note: '[印:◎] [角:獨苗]' },
    { nameJp: '在籍母A', birthYear: 1966, sex: '牝', sireRaw: 'ヒンドスタン', subOutput: 8, ranchStatus: '在籍中', region: 'JP', note: '[👑主力] [印:★]' }
  ],
  activeHorses: [
    { nameJp: '現役專屬牝馬', birthYear: 1969, age: 3, sex: '牝', sireRaw: 'ナスルーラ', origin: 'JP', role: '💎魔改史實母馬' }
  ],
  master: [
    { id: 8001, nameJp: '今年純繁神母', birthYear: 1968, sex: '牝', birthCountry: '米国', sireRaw: 'トムフール', subOutput: 9, shun: 6, ji: 6, sho: 6, retireRaceYear: 1971, sources: ['繁殖史實馬'] },
    { id: 8002, nameJp: '今年競技幼駒母', birthYear: 1972, sex: '牝', birthCountry: '日本', sireRaw: 'ナスルーラ', subOutput: 8, shun: 7, ji: 7, sho: 5, sources: ['日本馬'] },
    { id: 8003, nameJp: '明年可Edit神胚', birthYear: 1973, sex: '牝', birthCountry: '米国', sireRaw: 'ヒンドスタン', subOutput: 10, shun: 8, ji: 7, sho: 6, sources: ['海外馬'] },
    { id: 8004, nameJp: 'ST黑名單母', birthYear: 1972, sex: '牝', birthCountry: '日本', sireRaw: 'リボー', subOutput: 9, sources: ['日本馬'] }
  ],
  extAncestors: []
};

export function runV590Tests(test, ctxIn = MOCK_V590) {
  test('V590-01 V5.9 體積紅線、零BOM/Moji、engine_matrix 零DOM 與 sw.js 註冊', () => {
    const caps = [
      ['web/js/engine_matrix.js', 38912], ['web/js/engine_ai_pack.js', 38912],
      ['web/js/ui_ai_drawer.js', 38912], ['web/sw.js', 38912], ['tests/golden_v590.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw), p);
    });
    const em = fs.readFileSync('web/js/engine_matrix.js', 'utf8');
    assert.ok(!/document\.|window\./.test(em), 'engine_matrix.js must be Zero-DOM');
    const sw = fs.readFileSync('web/sw.js', 'utf8');
    assert.ok(sw.includes('./js/engine_matrix.js') && sw.includes('wp10-v550-'));
  });

  test('V590-02 拔除 18 匹硬截斷（アキラスティール必可見）、上限 15 匹與 P0-1 防重繪回填', () => {
    assert.equal(MX.MAX_MATRIX_SIRES, 15);
    const uiSrc = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    assert.ok(!uiSrc.includes('allSires.slice(0, 18)'));
    assert.ok(!uiSrc.includes('MX.initialized && MX.sireKeys.size > 0'), 'P0-1: must remove size > 0 re-fill bug');
    assert.ok(uiSrc.includes('MX.initialized || !allSires.length'), 'P0-1: must guard only on initialized || empty');
    const sires22 = Array.from({ length: 22 }, (_, i) => ({
      nameJp: i === 21 ? 'アキラスティール' : `種馬${i + 1}`,
      birthYear: 1968 + (i % 4), sex: '牡', ranchStatus: i < 5 ? '在籍中' : '幼駒',
      region: 'JP', note: i === 21 ? '[👑主力] [印:★]' : ''
    }));
    const rAce = MX.selectSiresByPreset(sires22, 'ACE', {}, ctxIn);
    assert.equal(rAce.selectedCount, 1);
    assert.ok(rAce.keys.has(MX.makeMatrixHorseKey(sires22[21])));
  });

  test('V590-03 免記馬名一鍵批次選種馬（覆蓋/疊加模式＋超過15匹依主力/印記優先裁切）', () => {
    const sires20 = Array.from({ length: 20 }, (_, i) => ({
      nameJp: `アキラ測試${i + 1}`, birthYear: 1970, sex: '牡', ranchStatus: '幼駒',
      region: i % 2 === 0 ? 'JP' : 'EU',
      note: i >= 17 ? '[👑主力] [印:★]' : (i === 0 ? '[角:獨苗]' : '')
    }));
    const rAllYoung = MX.selectSiresByPreset(sires20, 'YOUNG', { maxSires: 15 }, ctxIn);
    assert.equal(rAllYoung.selectedCount, 15);
    assert.equal(rAllYoung.overflowCount, 5);
    assert.ok(rAllYoung.keys.has(MX.makeMatrixHorseKey(sires20[19])));
    const rSolo = MX.selectSiresByPreset(sires20, 'ROLE_SOLE', { stack: false }, ctxIn);
    assert.equal(rSolo.selectedCount, 1);
    const rStack = MX.selectSiresByPreset(sires20, 'ACE', { stack: true, currentKeys: rSolo.keys }, ctxIn);
    assert.equal(rStack.selectedCount, 4);
  });

  test('V590-04 6 軌母馬池：year_buy_both 同時撈出當年繁殖庫＋競技庫並排除 ST 黑名單', () => {
    const g = buildGraphIndex(ctxIn, true);
    const res = MX.resolveMatrixMarePool({ marePool: 'year_buy_both', yearBuySub: 'BOTH', sysFilter: 'NO_ST', graph: g }, ctxIn);
    const names = res.mares.map((m) => m.nameJp);
    assert.ok(names.includes('今年純繁神母') && names.includes('今年競技幼駒母') && names.includes('明年可Edit神胚'));
    assert.ok(!names.includes('ST黑名單母'));
  });

  test('V590-05 P0-2 防跨池 ageChips 污染：切回 core_ranch / year_buy_both 不受 -1歲快篩濾空', () => {
    const g = buildGraphIndex(ctxIn, true);
    const ps5WithAge = { ageChips: new Set(['-1']) };
    const mockMatchPs5 = (h, f) => {
      if (f.ageChips && f.ageChips.size > 0) {
        const age = calcRelativeAge(h.birthYear, ctxIn.gameYear);
        if (f.ageChips.has('-1') && age !== -1) return false;
      }
      return true;
    };
    const rCore = MX.resolveMatrixMarePool({ marePool: 'core_ranch', sysFilter: 'NO_ST', graph: g, ps5: ps5WithAge, matchPs5Fn: mockMatchPs5 }, ctxIn);
    assert.ok(rCore.mares.some((m) => m.nameJp === '在籍母A'), 'core_ranch must ignore master_ps5 ageChips');
    const rBuy = MX.resolveMatrixMarePool({ marePool: 'year_buy_both', yearBuySub: 'BOTH', sysFilter: 'NO_ST', graph: g, ps5: ps5WithAge, matchPs5Fn: mockMatchPs5 }, ctxIn);
    const buyNames = rBuy.mares.map((m) => m.nameJp);
    assert.ok(buyNames.includes('今年純繁神母') && buyNames.includes('今年競技幼駒母') && buyNames.includes('明年可Edit神胚'), 'year_buy_both must ignore master_ps5 ageChips');
    const rMaster = MX.resolveMatrixMarePool({ marePool: 'master_ps5', sysFilter: 'NO_ST', graph: g, ps5: ps5WithAge, matchPs5Fn: mockMatchPs5 }, ctxIn);
    assert.deepEqual(rMaster.mares.map((m) => m.nameJp), ['明年可Edit神胚'], 'master_ps5 must still honor ageChips=-1');
  });

  test('V590-06 enrichMatrixStats＋排序：MAX/AVG/≥26/綜合採購分/點擊種馬欄頭＋軍團體檢列', () => {
    const fakeMatrix = {
      gameYear: 1972, profile: { facilityMode: 'NORM_6' },
      sireMeta: [{ sire: ctxIn.ranch[0], isOwn: true, shortName: 'トキノ' }, { sire: ctxIn.ranch[1], isOwn: true, shortName: 'スティ' }],
      rows: [
        { rowKey: 'a_1972', mare: ctxIn.master[0], effMare: ctxIn.master[0], kodashi: 9, fit3: 18, sysLabel: 'トム無', tags: [], futFoals: [], cells: [{ res: { explosion: 31, forbidden: false, hasBlockedST: false }, isSp2: false }, { res: { explosion: 21, forbidden: false, hasBlockedST: false }, isSp2: false }] },
        { rowKey: 'b_1972', mare: ctxIn.master[1], effMare: ctxIn.master[1], kodashi: 8, fit3: 19, sysLabel: 'ナスSP', tags: [], futFoals: [], cells: [{ res: { explosion: 29, forbidden: false, hasBlockedST: false }, isSp2: true }, { res: { explosion: 29, forbidden: false, hasBlockedST: false }, isSp2: true }] }
      ]
    };
    const enr = MX.enrichMatrixStats(fakeMatrix, { isMasterPool: true }, ctxIn);
    assert.equal(MX.sortMatrixRows(enr.rows, 'max', 'desc')[0].mare.nameJp, '今年純繁神母');
    assert.equal(MX.sortMatrixRows(enr.rows, 'avg', 'desc')[0].mare.nameJp, '今年競技幼駒母');
    assert.equal(MX.sortMatrixRows(enr.rows, 'sire:1', 'desc')[0].mare.nameJp, '今年競技幼駒母');
    assert.equal(enr.sireStats[0].maxExp, 31);
    assert.equal(enr.sireStats[1].cnt28, 1);
  });

  test('V590-07 採購複判包輸出繁殖庫＋競技庫欄位、MAX/AVG/≥26 與 wishAdd 提示', () => {
    const g = buildGraphIndex(ctxIn, true);
    const raw = AI.buildMxNMatrix([ctxIn.ranch[0], ctxIn.ranch[1]], [ctxIn.master[0], ctxIn.master[1]], { graph: g }, ctxIn);
    const enr = MX.enrichMatrixStats(raw, { graph: g, isMasterPool: true }, ctxIn);
    const pkt = MX.buildProcurementReviewPacket(enr, { graph: g, scope: 'TOP20' }, ctxIn);
    assert.equal(pkt.rowCount, 2);
    assert.ok(pkt.text.includes('年度最佳母馬決選') && pkt.text.includes('wishAdd') && pkt.text.includes('|MAX|AVG|≥26|'));
  });

  test('V590-08 AI 決策 JSON wishAdd 校驗（主庫入列、同批去重、現役馬顯示現役中防 undefined）', () => {
    const raw = '```json\n{"year":1972,"wishAdd":[{"horse":"今年純繁神母","birthYear":1968,"mark":"★","note":"百搭神母"},{"horse":"今年純繁神母","birthYear":1968},{"horse":"在籍母A"},{"horse":"現役專屬牝馬"},{"horse":"不存在母馬"}]}\n```';
    const v = AI.parseAndValidateAIDecisionJson(raw, ctxIn);
    assert.equal(v.ok, true);
    assert.equal(v.wishAdd.length, 1, 'Duplicate wishAdd entries must be deduplicated');
    assert.equal(v.wishAdd[0].nameJp, '今年純繁神母');
    assert.equal(v.unresolved.length, 3);
    const actUnr = v.unresolved.find((u) => u.name === '現役專屬牝馬');
    assert.ok(actUnr && actUnr.reason.includes('現役中') && !actUnr.reason.includes('undefined'));
    const pl = MX.buildMasterWishPayload(v.wishAdd[0].horse, { mark: v.wishAdd[0].mark, note: v.wishAdd[0].note }, ctxIn);
    assert.equal(pl.ranchStatus, '待買清單');
    assert.ok(pl.note.includes('[印:★]'));
  });

  test('V590-09 UI 整合契約：P1 換池清勾選、wishAdd 保留 localMarks、暫存提示與主庫剩餘年數', () => {
    const ui = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    assert.ok(ui.includes('mx-sire-preset') && ui.includes('mxSireStack') && ui.includes('mxCopyBuy'));
    assert.ok(ui.includes('mx-th-sort') && ui.includes('mx-cell-det') && ui.includes('mx-add-wish') && ui.includes('軍團體檢'));
    assert.ok(ui.includes('MX.checkedRows.clear()') && ui.includes('mark: w.mark || undefined'));
    assert.ok(ui.includes('點下方確認更新寫入雲端') && ui.includes('r.retCd.isOwnRanch') && ui.includes('r.retCd.yearsLeft'));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V5.9-R2 Golden Suite ===');
  runV590Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); }, MOCK_V590);
  console.log(`\nALL ${n} V5.9-R2 TESTS PASSED!`);
}
