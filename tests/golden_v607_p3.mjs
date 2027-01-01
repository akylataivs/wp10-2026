// WP10 2026 V6.0.7-P3 — 選配＆百科視覺與排序收尾包（矩陣僅勾在籍／仔出置頂大塊／右上角均SP／新版快捷排序／寬螢幕2欄卡片）(V607P3-01~10)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { SORT_FIELD_DEFS, SORT_PRESETS } from '../web/js/engine_filter_sort.js';
import { MATRIX_SORTS, enrichMatrixStats, sortMatrixRows, makeMatrixHorseKey } from '../web/js/engine_matrix.js';
import { renderMatrixTableHtml, renderCellDetailBodyHtml } from '../web/js/engine_matrix_view.js';
import { pickDefaultMatrixSireKeys } from '../web/js/ui_ai_drawer.js';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';
import { buildMxNMatrix } from '../web/js/engine_ai_pack.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtxP3 = () => ({
  preset: 'presetA', gameYear: 1968, editWindow: 'BEFORE_APR', langMode: 'ps5', editFlowMode: true,
  systems: [
    { jp: 'ザテトラーク', key: 'The Tetrarch', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立(危)', worldPct: 0.6, jpPct: 1.6, nicksTargets: 'ヒンドスタン', blocked: false },
    { jp: 'ヘロド', key: 'Herod', kind: '親', parentJp: '', sysType: '無', status: '確立(危)', worldPct: 0.6, jpPct: 1.6, blocked: false },
    { jp: 'ヒンドスタン', key: 'Hindostan', kind: '子', parentJp: 'セントサイモン', sysType: '無', status: '確立', worldPct: 2.4, jpPct: 7.2, blocked: false },
    { jp: 'セントサイモン', key: 'St. Simon', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 16.5, jpPct: 22.6, blocked: false }
  ],
  ancestors: [],
  breedingParams: [
    { key: 'BLOOD_6', presetA: 4 }, { key: 'BLOOD_7', presetA: 6 }, { key: 'BLOOD_8', presetA: 8 },
    { key: 'OUTCROSS_BONUS', presetA: 1 }, { key: 'NICKS_SINGLE_BONUS', presetA: 2 }
  ],
  scheduleParams: [],
  ranch: [
    { nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', sireRaw: 'ザテトラーク', subOutput: 6, speed: 75, factorsRaw: 'スピ 根性', ranchStatus: '在籍中', region: 'JP' }
  ],
  master: [],
  extAncestors: []
});

export function runV607P3Tests(test) {
  test('V607P3-01 全異動檔體積紅線(web<=38KB / css<=30KB / test<=45KB)、零BOM/Moji/PII 與純引擎Zero-DOM', () => {
    const caps = [
      ['web/js/engine_filter_sort.js', 38912],
      ['web/js/engine_matrix.js', 38912],
      ['web/js/engine_matrix_view.js', 38912],
      ['web/js/ui_ai_drawer.js', 38912],
      ['web/js/ui_ranch.js', 38912],
      ['web/js/ui_encyclopedia.js', 38912],
      ['web/css/app.css', 30720],
      ['tests/golden_test.mjs', 45000],
      ['tests/golden_v607_p3.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
    });
    ['web/js/engine_filter_sort.js', 'web/js/engine_matrix.js', 'web/js/engine_matrix_view.js'].forEach((p) => {
      assert.ok(!/\b(document|window)\./.test(fs.readFileSync(p, 'utf8')), `${p} must be Zero-DOM`);
    });
  });

  test('V607P3-02 矩陣初始選種馬修正：預設只勾目前「在籍中」種馬，絕不自動亂勾 08 副系', () => {
    const allSires = [
      { nameJp: 'トキノミノル', birthYear: 1948, sex: '牡', ranchStatus: '在籍中' },
      { nameJp: 'Halo', birthYear: 1969, sex: '牡', _isOutcross: true },
      { nameJp: 'Secretariat', birthYear: 1970, sex: '牡', _isOutcross: true },
      { nameJp: 'Mr. Prospector', birthYear: 1970, sex: '牡', _isOutcross: true }
    ];
    const picked = pickDefaultMatrixSireKeys(allSires, {}, mkCtxP3());
    assert.equal(picked.size, 1, 'Must pick ONLY the 1 in-ranch stallion');
    assert.ok(picked.has(makeMatrixHorseKey(allSires[0])));
    assert.ok(!picked.has(makeMatrixHorseKey(allSires[1])), 'Must NEVER auto-check 08 outcross sires');
  });

  test('V607P3-03 排序欄位與新版 5 顆實用快捷排序（預估SP均標列第1、保留rigid相容）', () => {
    assert.equal(SORT_FIELD_DEFS[0].key, 'estSpAvg');
    assert.ok(SORT_FIELD_DEFS.some((d) => d.key === 'rigid'), 'rigid kept in dropdown for compat');
    assert.equal(SORT_PRESETS.breed_fit3.levels[0].key, 'estSpAvg');
    assert.equal(SORT_PRESETS.edit_gem.levels[0].key, 'kodashi');
    assert.equal(SORT_PRESETS.mark_first.levels[0].key, 'mark');
    assert.equal(SORT_PRESETS.age_sex_kodashi.levels[1].key, 'gojuon');
  });

  test('V607P3-04 M×N 矩陣新增「🎯 最高均SP」排序＋同分依印記(★＞◎＞◯)→五十音內排', () => {
    assert.equal(MATRIX_SORTS[0][0], 'estSp');
    const ctx = mkCtxP3(), g = buildGraphIndex(ctx, true);
    const mA = { nameJp: 'ア母', birthYear: 1961, sex: '牝', sireRaw: 'ヒンドスタン', subOutput: 8, speed: 70, note: '' };
    const mB = { nameJp: 'ワ母', birthYear: 1961, sex: '牝', sireRaw: 'ヒンドスタン', subOutput: 8, speed: 70, note: '[印:★]' };
    const raw = buildMxNMatrix([ctx.ranch[0]], [mA, mB], { graph: g }, ctx);
    const enr = enrichMatrixStats(raw, { graph: g, isMasterPool: false }, ctx);
    assert.ok(enr.rows[0].maxEstSp > 0, 'enrichMatrixStats must compute maxEstSp');
    const sorted = sortMatrixRows(enr.rows, 'estSp', 'desc');
    assert.equal(sorted[0].mare.nameJp, 'ワ母', 'Equal estSp must tie-break by ★ mark first');
  });

  test('V607P3-05 矩陣表與細節彈窗渲染置頂大仔出膠囊 (.kd-pill)、均SP 與高分理論亮標 (.bd-pill)', () => {
    const ctx = mkCtxP3(), g = buildGraphIndex(ctx, true);
    const m1 = { nameJp: '神母九', birthYear: 1961, sex: '牝', sireRaw: 'ヒンドスタン', subOutput: 9, speed: 72 };
    const raw = buildMxNMatrix([ctx.ranch[0]], [m1], { graph: g }, ctx);
    const enr = enrichMatrixStats(raw, { graph: g, isMasterPool: false }, ctx);
    const tblHtml = renderMatrixTableHtml(enr, enr.rows, { sortBy: 'estSp' }, ctx);
    assert.ok(tblHtml.includes('kd-pill kd-gold') && tblHtml.includes('仔9') && tblHtml.includes('均'));
    const detHtml = renderCellDetailBodyHtml(enr.rows[0], enr.rows[0].cells[0], {}, ctx);
    assert.ok(detHtml.includes('均SP:') && detHtml.includes('bd-pill'));
  });

  test('V607P3-06 選配引擎 (ui_ranch.js)：內定均SP排序、右上角改顯均SP、置頂大仔出、點擊開明細彈窗、憲法條進設定', () => {
    const ur = fs.readFileSync('web/js/ui_ranch.js', 'utf8');
    assert.ok(ur.includes("loadSavedSortSpec('breed_v607'") && ur.includes("key:'estSpAvg'"));
    assert.ok(ur.includes('均SP:${res.estSpAvg || 0}') || ur.includes('均SP:${res.estSpAvg||0}'));
    assert.ok(!ur.includes('綜:${res.compositeScore}'));
    assert.ok(ur.includes('renderKodashiPillHtml(cKod)') && ur.includes('openBreedingBreakdownModal('));
    assert.ok(!ur.includes('brGoStratCfg') && !ur.includes('憲法設定') && !ur.includes('renderStrategyBarHtml()'));
    assert.ok(ur.includes('cards-grid-2') && ur.includes('is-expanded'));
  });

  test('V607P3-07 查馬百科 (ui_encyclopedia.js)：內定仔出→均SP排序、置頂大仔出、史實神駒(仔≥6)與寬螢幕2欄卡片', () => {
    const en = fs.readFileSync('web/js/ui_encyclopedia.js', 'utf8');
    assert.ok(en.includes("loadSavedSortSpec('encyc_v607'") && en.includes("key: 'kodashi'") && en.includes("key: 'estSpAvg'"));
    assert.ok(en.includes('renderKodashiPillHtml(h.subOutput)') && en.includes('formatFutureOffspringBadgeText('));
    assert.ok(en.includes('cards-grid-2') && en.includes('is-expanded'));
  });

  test('V607P3-08 寬螢幕 2 欄並排卡片 CSS (.cards-grid-2 / .is-expanded) ＆ 既有 540px/350px RWD 無損', () => {
    const css = fs.readFileSync('web/css/app.css', 'utf8');
    assert.ok(css.includes('.cards-grid-2') && css.includes('grid-column:1/-1') && css.includes('min-width:1120px'));
    const m540 = css.match(/@media\s*\(max-width:\s*540px\)\s*\{([\s\S]*?)\n\}/);
    assert.ok(m540 && m540[1].includes('flex-direction: row') && m540[1].includes('.oct-svg { width: 124px; height: auto; }'));
  });

  test('V607P3-09 ui_ai_drawer.js 預設排序改為 estSp 並呼叫 pickDefaultMatrixSireKeys', () => {
    const ud = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    assert.ok(ud.includes("sortBy: 'estSp'") && ud.includes('pickDefaultMatrixSireKeys('));
  });

  test('V607P3-10 跨版本 CI 體積合計守門 (V5.6-P2B <= 122,880 B)', () => {
    const tot562b = ['web/js/engine_filter_sort.js', 'web/js/ui_encyclopedia.js', 'tests/golden_v562b.mjs']
      .reduce((s, p) => s + fs.statSync(p).size, 0);
    assert.ok(tot562b + 27000 <= 122880, `V562B aggregate estimate too high: ${tot562b + 27000}`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0.7-P3 Breed & Encyc UX Suite ===');
  runV607P3Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0.7-P3 TESTS PASSED!`);
}
