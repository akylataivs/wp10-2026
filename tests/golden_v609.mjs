// WP10 2026 V6.0.9 — 極簡高質感雙欄卡片＋大字八角點開編輯＋因子置頂高亮＋入庫年＋淘汰批次刪除 (V609-01~08)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  renderHorseSpecsBarHtml, renderHorseOctagonHtml, renderProminentFactorsHtml
} from '../web/js/ui_specs.js';
import { buildWishBoughtHorse } from '../web/js/ui_my_ranch_sub.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

export function runV609Tests(test) {
  test('V609-01 全異動檔體積紅線(web<=38KB/css<=30KB/test<=45KB)、零BOM/Moji/PII 與 ui_specs Zero-DOM', () => {
    const caps = [
      ['web/js/ui_specs.js', 38912],
      ['web/js/ui_my_ranch_workbench.js', 38912],
      ['web/js/ui_my_ranch.js', 38912],
      ['web/js/ui_my_ranch_sub.js', 38912],
      ['web/js/ui_cull_tab.js', 38912],
      ['web/css/app.css', 30720],
      ['tests/golden_test.mjs', 45000],
      ['tests/golden_v609.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
    });
    assert.ok(!/\b(document|window)\./.test(fs.readFileSync('web/js/ui_specs.js', 'utf8')));
  });

  test('V609-02 移除「自家定年:YYYY」並將「競退:1966」改顯示為「入庫:1967」', () => {
    const html = renderHorseSpecsBarHtml({
      nameJp: 'Shenanigans', birthYear: 1963, sex: '牝', ranchStatus: '在籍中',
      retireRaceYear: 1966, speed: 79, subOutput: 10
    });
    assert.ok(!html.includes('自家定年'), 'Must NOT display 自家定年');
    assert.ok(html.includes('入庫:1967') && !html.includes('>競退:1966<'), 'Must convert retireRaceYear 1966 to 入庫:1967');
  });

  test('V609-03 因子置頂高亮膠囊 (renderProminentFactorsHtml) ＋ hideFactors 去重複', () => {
    const h = { nameJp: 'Test', factorsRaw: 'スピ 根性', speed: 75 };
    const pill = renderProminentFactorsHtml(h);
    assert.ok(pill.includes('fac-pill fac-hi') && pill.includes('🧬スピ 根性'));
    const barHide = renderHorseSpecsBarHtml(h, { hideFactors: true });
    assert.ok(!barHide.includes('因:スピ'), 'hideFactors must omit duplicate factor badge in specs bar');
  });

  test('V609-04 八角雷達圖文字放大 (font-size>=12 / value>=13) 並擴大 viewBox 防裁切', () => {
    const svg = renderHorseOctagonHtml({ spGrade: '79', shunpatsu: 'S+', konjo: 'S+', power: 'S+', junan: 'S+', seishin: 'S+', kashikosa: 'S+', kenko: 'S+' });
    assert.ok(svg.includes('viewBox="0 0 196 166"') && svg.includes('font-size="12.5"') && svg.includes('font-size="13.5"'));
  });

  test('V609-05 牧場雙欄卡片極簡化：移除單卡刪除/編輯鈕與星圈五鈕，改點擊八角圖觸發編輯＋批次操作條管理印記/角色/區域', () => {
    const wb = fs.readFileSync('web/js/ui_my_ranch_workbench.js', 'utf8');
    const sub = fs.readFileSync('web/js/ui_my_ranch_sub.js', 'utf8');
    assert.ok(wb.includes('mr-card-oct mr-edit') && wb.includes('mr-card-oct mr-edit-act') && wb.includes('renderProminentFactorsHtml('));
    assert.ok(!wb.includes('mr-del-01') && !wb.includes('mr-del-act'), 'Individual delete buttons removed from workbench cards');
    assert.ok(sub.includes('mr-card-oct mr-edit') && sub.includes('renderProminentFactorsHtml('));
  });

  test('V609-06 批次處理條支援種牡馬/繁殖母馬/01幼駒/現役馬全分頁（含區域/印記下拉/角色下拉）', () => {
    const mr = fs.readFileSync('web/js/ui_my_ranch.js', 'utf8');
    assert.ok(mr.includes('const renderRanchBatchBar =') && mr.includes('renderRanchBatchBar(list, false)') && mr.includes('renderRanchBatchBar(f01, true)') && mr.includes('renderRanchBatchBar(list, true)'));
  });

  test('V609-07 淘汰選擇分頁 (ui_cull_tab.js) 支援「🗑️ 批次刪除已勾選」並呼叫 batchDeleteRanchHorses', () => {
    const ct = fs.readFileSync('web/js/ui_cull_tab.js', 'utf8');
    assert.ok(ct.includes('id="cullBatchDelBtn"') && ct.includes("gasCall('batchDeleteRanchHorses'") && ct.includes('受保護馬'));
  });

  test('V609-08 app.css 包含因子置頂高亮 (.fac-pill.fac-hi)、八角可點懸停 (.mr-card-oct:hover) 與 9 套舊版 CSS 契約', () => {
    const css = fs.readFileSync('web/css/app.css', 'utf8');
    for (const tk of ['.fac-pill', '.fac-pill.fac-hi', '.mr-card-oct:hover', '.reg-pill', '.mk-pill', 'user-select: none', 'cursor: not-allowed', '.name-sub-en-owned', '#ffd166', '.cards-grid-2', 'min-width:1120px']) {
      assert.ok(css.includes(tk), `app.css missing ${tk}`);
    }
  });
  test('V609-09 待買批次買入 (buildWishBoughtHorse)：Edit流有勾一律滿改79/S+鍋底(含純繁/1967前)＋沒勾也絕不洗掉已有79/S+', () => {
    const ctxOn = { gameYear: 1968, editWindow: 'BEFORE_APR', editFlowMode: true };
    const pFoal = buildWishBoughtHorse({ nameJp: 'Numbered Account', birthYear: 1969, sex: '牝', ranchStatus: '待買清單', growth: '早熟', sources: ['海外馬'] }, 1968, null, ctxOn);
    assert.equal(pFoal.horse.ranchStatus, '幼駒');
    assert.equal(pFoal.applyMax, true);
    assert.equal(String(pFoal.horse.spGrade), '79');
    assert.equal(pFoal.horse.shunpatsu, 'S+');
    assert.equal(pFoal.horse.growth, '早熟鍋底');

    const pActive = buildWishBoughtHorse({ nameJp: '現役三歲', birthYear: 1965, sex: '牝', ranchStatus: '待買清單', retireRaceYear: 1969, sources: ['日本馬'], speed: 68 }, 1968, null, ctxOn);
    assert.equal(pActive.horse.ranchStatus, '現役中');
    assert.equal(pActive.applyMax, true);
    assert.equal(String(pActive.horse.spGrade), '79');

    const pBrood = buildWishBoughtHorse({ nameJp: '純繁母', birthYear: 1961, sex: '牝', ranchStatus: '待買清單', sources: ['繁殖史實馬'] }, 1968, null, ctxOn);
    assert.equal(pBrood.horse.ranchStatus, '在籍中');
    assert.equal(pBrood.applyMax, true);
    assert.equal(String(pBrood.horse.spGrade), '79');
    assert.equal(pBrood.horse.kenko, 'S+');

    const ctxOff = { gameYear: 1968, editWindow: 'BEFORE_APR', editFlowMode: false };
    const preEdited = {
      nameJp: '已魔改母', birthYear: 1962, sex: '牝', ranchStatus: '待買清單', sources: ['繁殖史實馬'],
      spGrade: '79', shunpatsu: 'S+', konjo: 'S+', junan: 'S+', seishin: 'S+', kashikosa: 'S+', power: 'S+', kenko: 'S+',
      speed: 62, s7: 'CCCCCCB'
    };
    const pKeep = buildWishBoughtHorse(preEdited, 1968, null, ctxOff);
    assert.equal(pKeep.alreadyMax79, true);
    assert.equal(String(pKeep.horse.spGrade), '79');
    assert.equal(pKeep.horse.shunpatsu, 'S+');

    const pRaw = buildWishBoughtHorse({ nameJp: '原味母', birthYear: 1962, sex: '牝', ranchStatus: '待買清單', sources: ['繁殖史實馬'], speed: 62, s7: 'CCCCCCB' }, 1968, null, ctxOff);
    assert.equal(pRaw.applyMax, false);
    assert.notEqual(String(pRaw.horse.spGrade), '79');
  });

  test('V609-10 待買批次條具備「✅ 批次買入」直寫按鈕(含 confirm)且「☑️ 全選本頁」僅勾目前篩選可見馬匹', () => {
    const sub = fs.readFileSync('web/js/ui_my_ranch_sub.js', 'utf8');
    assert.ok(sub.includes('id="mrBatchBuyBtn"') && sub.includes('batchBuyWishDirect(') && sub.includes('if (!confirm(msg)) return;'));
    assert.ok(sub.includes('const visItems = MR.wishPs5Copy ? editable : rows;') && sub.includes('visItems.forEach(({ h }) => MR.batchKeys.add'));
    assert.ok(!sub.includes('list.forEach(({ h }) => MR.batchKeys.add'), 'Select-all must use filtered visItems, NOT full list');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0.9 Clean Dual-Card & Cull Batch Delete Suite ===');
  runV609Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0.9 TESTS PASSED!`);
}
