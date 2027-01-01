// WP10 2026 V6.0.7-P2 — 我的牧場大瘦身＆全工作台化＋繁殖母馬ABCD動態明細＋待買三類分流＋01彈窗白徴/名牝 (V607P2-01~10)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';
import {
  renderKodashiPillHtml, resolveAbcdAnchors, evalMareAgainstAbcd,
  renderAbcdPillsHtml, renderWbExpandRowHtml, batchApplyMax79Staged
} from '../web/js/ui_my_ranch_workbench.js';
import { classifyWishCategory } from '../web/js/ui_my_ranch_sub.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtxP2 = () => ({
  preset: 'presetA', gameYear: 1968, editWindow: 'BEFORE_APR', langMode: 'ps5', editFlowMode: true,
  systems: [
    { jp: 'ザテトラーク', key: 'The Tetrarch', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立(危)', worldPct: 0.6, jpPct: 1.6, nicksTargets: 'ヒンドスタン', blocked: false },
    { jp: 'ヘロド', key: 'Herod', kind: '親', parentJp: '', sysType: '無', status: '確立(危)', worldPct: 0.6, jpPct: 1.6, blocked: false },
    { jp: 'ヒンドスタン', key: 'Hindostan', kind: '子', parentJp: 'セントサイモン', sysType: '無', status: '確立', worldPct: 2.4, jpPct: 7.2, blocked: false },
    { jp: 'セントサイモン', key: 'St. Simon', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 16.5, jpPct: 22.6, blocked: false },
    { jp: 'ナスルーラ', key: 'Nasrullah', kind: '親', parentJp: '', sysType: 'SP', status: '確立', worldPct: 9.4, jpPct: 6.0, usPct: 14.7, blocked: false }
  ],
  ancestors: [],
  breedingParams: [
    { key: 'BLOOD_6', presetA: 4 }, { key: 'BLOOD_7', presetA: 6 }, { key: 'BLOOD_8', presetA: 8 },
    { key: 'OUTCROSS_BONUS', presetA: 1 }, { key: 'NICKS_SINGLE_BONUS', presetA: 2 }
  ],
  scheduleParams: [{
    key: 'STRATEGY_PROFILE_V1',
    value: JSON.stringify({
      branches: {
        A: { region: 'JP', label: 'JP親#1', anchors: ['トキノミノル'] },
        B: { region: 'US', label: 'US親#2', anchors: ['ボールドルーラー'] },
        C: { region: 'EU', label: 'EU親#3', anchors: [] },
        D: { region: 'ALL', label: '本家', anchors: [] }
      }
    })
  }],
  ranch: [
    { nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', sireRaw: 'ザテトラーク', subOutput: 6, speed: 75, factorsRaw: 'スピ 根性', ranchStatus: '在籍中', region: 'JP' },
    { nameJp: 'ボールドルーラー', birthYear: 1954, sex: '牡', sireRaw: 'ナスルーラ', subOutput: 9, speed: 76, factorsRaw: 'スピ', ranchStatus: '在籍中', region: 'US' },
    { nameJp: 'タイホープ', birthYear: 1961, sex: '牝', sireRaw: 'ヒンドスタン', subOutput: 5, speed: 54, ranchStatus: '在籍中', region: 'JP', editLocation: '史實無改' },
    { nameJp: '自家架空牝', birthYear: 1967, sex: '牝', sireRaw: 'トキノミノル', damRaw: 'タイホープ', editLocation: '自家架空', ranchStatus: '在籍中', region: 'JP' }
  ],
  master: [
    { id: 1, nameJp: 'タイホープ', birthYear: 1961, sex: '牝', sireRaw: 'ヒンドスタン', speed: 54, subOutput: 5, sources: ['日本馬'] }
  ],
  extAncestors: []
});

export function runV607P2Tests(test) {
  test('V607P2-01 全異動檔體積紅線(web<=38KB / css<=30KB / sw<=8KB / test<=45KB)、零BOM/Moji/PII 與 sw.js 補登', () => {
    const caps = [
      ['web/js/ui_my_ranch_workbench.js', 38912],
      ['web/js/ui_my_ranch.js', 38912],
      ['web/js/ui_my_ranch_sub.js', 38912],
      ['web/js/ui_ranch_modal.js', 38912],
      ['web/js/ui_admin.js', 38912],
      ['web/css/app.css', 30720],
      ['web/sw.js', 8192],
      ['tests/golden_test.mjs', 45000],
      ['tests/golden_v607_p2.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
    });
    assert.ok(fs.readFileSync('web/sw.js', 'utf8').includes('./js/ui_my_ranch_workbench.js'));
  });

  test('V607P2-02 置頂大仔出膠囊 4 階色塊 (仔9-10金 / 仔7-8青綠 / 仔6淺藍 / <=5灰)', () => {
    assert.ok(renderKodashiPillHtml(9).includes('kd-gold') && renderKodashiPillHtml(9).includes('仔9'));
    assert.ok(renderKodashiPillHtml(7).includes('kd-teal') && renderKodashiPillHtml(7).includes('仔7'));
    assert.ok(renderKodashiPillHtml(6).includes('kd-sky') && renderKodashiPillHtml(6).includes('仔6'));
    assert.ok(renderKodashiPillHtml(5).includes('kd-muted'));
  });

  test('V607P2-03 繁殖母馬 ABCD 錨點自動解析、對算爆發/均SP與膠囊隱藏未設分家', () => {
    const ctx = mkCtxP2(), g = buildGraphIndex(ctx, true);
    const anchors = resolveAbcdAnchors(g, ctx);
    assert.deepEqual(anchors.configured, ['A', 'B']);
    const ev = evalMareAgainstAbcd(ctx.ranch[2], anchors, g, ctx);
    assert.ok(ev.byBranch.A && ev.byBranch.B && !ev.byBranch.C && !ev.byBranch.D);
    assert.ok(ev.bestEstSp > 0);
    const html = renderAbcdPillsHtml(ev, 'r_2');
    assert.ok(html.includes('data-bk="A"') && html.includes('data-bk="B"') && !html.includes('data-bk="C"') && html.includes('均SP'));
  });

  test('V607P2-04 點馬名展開為左右雙欄布局 (.wb-detail-grid)，消除右側大塊空白', () => {
    const rowHtml = renderWbExpandRowHtml(7, '<div>LEFT</div>', '<div>RIGHT</div>');
    assert.ok(rowHtml.includes('class="wb-exp-row"') && rowHtml.includes('class="wb-detail-grid"') && rowHtml.includes('LEFT') && rowHtml.includes('RIGHT'));
    const css = fs.readFileSync('web/css/app.css', 'utf8');
    assert.ok(css.includes('.wb-detail-grid') && css.includes('grid-template-columns'));
  });

  test('V607P2-05 我的牧場大瘦身：移除總覽大框與常駐憲法條、改1行小膠囊＋大字置頂分頁列', () => {
    const mr = fs.readFileSync('web/js/ui_my_ranch.js', 'utf8');
    assert.ok(!mr.includes('我的牧場總覽'), 'Bulky overview card must be removed');
    assert.ok(!mr.includes('renderStrategyBarHtml()'), 'Constitution bar must NOT render permanently in My Ranch');
    assert.ok(mr.includes('id="mrTopStrip"') && !mr.includes('mrGoStratCfg') && !mr.includes('憲法設定') && mr.includes('mr-tabs-lg') && mr.includes('APP.onChange(') && mr.includes("'tab:myranch'"));
    assert.ok(mr.includes('mrBatchMax79Btn') && mr.includes('batchApplyMax79Staged'));
  });

  test('V607P2-06 PS5 憲法條完整收納進系統管理「⚖️ 憲法設定」子分頁並支援直跳', () => {
    const ad = fs.readFileSync('web/js/ui_admin.js', 'utf8');
    assert.ok(ad.includes("A.sub === 'strategy'") && ad.includes('APP.pendingAdminSub') && ad.includes('renderStrategyBarHtml()') && ad.includes('bindStrategyBar('));
  });

  test('V607P2-07 待買清單三類分流 (母馬 / 異質副系公馬 / 小馬) 與年齡/時機快篩契約', () => {
    assert.equal(classifyWishCategory({ sex: '牝', birthYear: 1961 }, { sources: ['繁殖史實馬'] }, 1968), 'mares');
    assert.equal(classifyWishCategory({ sex: '牝', birthYear: 1968 }, { sources: ['海外馬'] }, 1968), 'young');
    assert.equal(classifyWishCategory({ sex: '牡', birthYear: 1969, ranchStatus: '🌟未來副系種馬' }, null, 1968), 'outcross');
    assert.equal(classifyWishCategory({ sex: '牡', birthYear: 1969, ranchStatus: '待買清單' }, null, 1968), 'young');
    assert.equal(classifyWishCategory({ sex: '牡', birthYear: 1964, ranchStatus: '待買清單' }, null, 1968), 'outcross');

    const sub = fs.readFileSync('web/js/ui_my_ranch_sub.js', 'utf8');
    assert.ok(sub.includes('wb-wcat') && sub.includes('wb-wage') && sub.includes('EDIT_M1') && sub.includes('AGE_0') && sub.includes('AGE_1'));
  });

  test('V607P2-08 01 編輯彈窗新增「臉部白徴」下拉 (#rmWhiteMark) 與「名牝系」勾選 (#rmFamousMare) 且零改 41 欄', () => {
    const rm = fs.readFileSync('web/js/ui_ranch_modal.js', 'utf8');
    assert.ok(rm.includes('id="rmWhiteMark"') && rm.includes('id="rmFamousMare"') && rm.includes('setWhiteMarkingInNote') && rm.includes('setFamousMareLineInNote'));
  });

  test('V607P2-09 批次魔改79/S+ 安全護欄：自動跳過自家架空馬、只魔改史實馬', () => {
    const ctx = mkCtxP2(), g = buildGraphIndex(ctx, true);
    const res = batchApplyMax79Staged([
      { nameJp: 'タイホープ', birthYear: 1961 },
      { nameJp: '自家架空牝', birthYear: 1967 }
    ], g, ctx);
    assert.equal(res.okCnt, 1, 'Historical mare must be staged for Max79');
    assert.equal(res.skipCnt, 1, 'Homebred fictional mare must be protected and skipped');
  });

  test('V607P2-10 繁殖母馬 ABCD 動態明細彈窗與高分理論亮標契約', () => {
    const wb = fs.readFileSync('web/js/ui_my_ranch_workbench.js', 'utf8');
    assert.ok(wb.includes('openBreedingBreakdownModal') && wb.includes('classifyBreakdownItem') && wb.includes('wb-abcd-sort') && wb.includes('abcd-exp-chip'));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0.7-P2 My Ranch Workbench Suite ===');
  runV607P2Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0.7-P2 TESTS PASSED!`);
}
