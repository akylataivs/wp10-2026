// WP10 2026 V6.0.4 Part 1 — 重開局清舊檔寫死＋種馬卡ABCD點亮＋清除記憶中心＋全站補仔出＋F1去寫死自搜＋CSS美化 回歸測試 (V604P1-01~10)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as ES from '../web/js/engine_strategy.js';
import * as EG from '../web/js/engine_graph.js';
import * as US from '../web/js/ui_specs.js';
import { toggleHorseBranchAnchor } from '../web/js/ui_my_ranch_ext.js';
import { collectDynamicWashoutSires, searchMasterStallions } from '../web/js/ui_washout_modal.js';
import { buildResetScheduleParams, clearLocalBrowserMemory } from '../web/js/ui_admin.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

export function runV604P1Tests(test) {
  test('V604P1-01 Part1 全異動檔體積紅線(engine_graph<=28KB/css<=30KB/web<=38KB/test<=45KB)、零BOM/Moji/PII與Zero-DOM', () => {
    const caps = [
      ['web/index.html', 38912],
      ['web/css/app.css', 30720],
      ['web/js/api.js', 38912],
      ['web/js/engine_strategy.js', 38912],
      ['web/js/engine_graph.js', 28672],
      ['web/js/engine_ai_pack.js', 38912],
      ['web/js/engine_filter_sort.js', 38912],
      ['web/js/engine_washout.js', 38912],
      ['web/js/ui_specs.js', 38912],
      ['web/js/ui_my_ranch_ext.js', 38912],
      ['web/js/ui_washout_modal.js', 38912],
      ['web/js/ui_admin.js', 38912],
      ['web/js/ui_commander.js', 38912],
      ['web/js/ui_cull_tab.js', 38912],
      ['tests/golden_v541.mjs', 45000],
      ['tests/golden_v604_p1.mjs', 45000],
      ['tests/golden_test.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
    });
    ['web/js/engine_strategy.js', 'web/js/engine_graph.js', 'web/js/engine_ai_pack.js', 'web/js/ui_specs.js'].forEach((p) => {
      assert.ok(!/\b(document|window)\./.test(fs.readFileSync(p, 'utf8')), `${p} must be Zero-DOM`);
    });
  });

  test('V604P1-02 去舊檔寫死①：DEFAULT_STRATEGY_PROFILE 3+1 錨點與始祖/目標年全面歸空（開新局絕不復活舊馬）', () => {
    const p = ES.loadStrategyProfile({ scheduleParams: [] });
    assert.equal(p.sireLineGoal.founder, '');
    assert.equal(p.sireLineGoal.targetYear, 0);
    ['A', 'B', 'C', 'D'].forEach((bk) => {
      assert.deepEqual(p.branches[bk].anchors, [], `Branch ${bk} default anchors must be empty`);
    });
  });

  test('V604P1-03 去舊檔寫死②：api.js 與 index.html 預設回到 1968（3月前 BEFORE_APR）且輸出 idbDelete', () => {
    const api = fs.readFileSync('web/js/api.js', 'utf8');
    const idx = fs.readFileSync('web/index.html', 'utf8');
    assert.ok(api.includes("lsGet('wp10_v5_year', '1968')") && api.includes('export async function idbDelete('));
    assert.ok(api.includes("APP.editWindow || 'BEFORE_APR'"));
    assert.ok(idx.includes('id="globalYear" min="1968" max="2045" value="1968"'));
  });

  test('V604P1-04 去舊檔寫死③：封殺留空絕不強制塞回 Northern Taste；始祖留空不硬回傳 トキノミノル；動態剝冠名吃 RANCH_PREFIX_MAIN', () => {
    assert.deepEqual(EG.getBannedRootList({ scheduleParams: [] }), [], 'Empty ban list must return []');
    assert.equal(EG.calcFounderGeneration({ nameJp: 'トキノミノル' }, { scheduleParams: [], ranch: [], master: [], extAncestors: [], ancestors: [], systems: [] }), -1);
    assert.equal(ES.stripRanchPrefix('ホシノディーゼル', { scheduleParams: [{ key: 'RANCH_PREFIX_MAIN', value: 'ホシノ' }] }), 'ディーゼル');
    assert.equal(ES.stripRanchPrefix('アキラディーゼル', { scheduleParams: [] }), 'アキラディーゼル', 'No hardcoded アキラ strip when RANCH_PREFIX_MAIN is unset');
    ['web/js/engine_ai_pack.js', 'web/js/engine_filter_sort.js', 'web/js/engine_washout.js', 'web/js/ui_washout_modal.js', 'web/js/ui_commander.js', 'web/js/ui_cull_tab.js'].forEach((p) => {
      assert.ok(!fs.readFileSync(p, 'utf8').includes("replace(/^アキラ/"), `${p} must not hardcode /^アキラ/`);
    });
  });

  test('V604P1-05 種馬卡 A/B/C/D 一鍵點亮與取消（純吃 08 表、絕不污染其他分家）', () => {
    const ctx = { scheduleParams: [] };
    const rAdd = toggleHorseBranchAnchor('新開局種馬A', 'A', ctx);
    assert.equal(rAdd.added, true);
    assert.deepEqual(rAdd.branches.A.anchors, ['新開局種馬A']);
    assert.deepEqual(rAdd.branches.B.anchors, []);
    const ctx2 = { scheduleParams: [{ key: ES.STRATEGY_PARAM_KEY, value: JSON.stringify({ branches: rAdd.branches }) }] };
    const rDel = toggleHorseBranchAnchor('新開局種馬A', 'A', ctx2);
    assert.equal(rDel.added, false);
    assert.deepEqual(rDel.branches.A.anchors, []);
    const extSrc = fs.readFileSync('web/js/ui_my_ranch_ext.js', 'utf8');
    assert.ok(extSrc.includes('syncStallionAbcdBar_') && extSrc.includes('abcd-bar') && extSrc.includes('saveStrategyProfileUpdate'));
  });

  test('V604P1-06 全站補史實馬仔出：renderHorseSpecsBarHtml 自動顯示 💎仔:N 並依 ≥8/≥7 分色', () => {
    const hi = US.renderHorseSpecsBarHtml({ nameJp: '神馬', subOutput: 9, spGrade: '79' });
    const mid = US.renderHorseSpecsBarHtml({ nameJp: '良馬', subOutput: 7, spGrade: '72' });
    const zero = US.renderHorseSpecsBarHtml({ nameJp: '未填仔出', subOutput: 0, spGrade: '70' });
    assert.ok(hi.includes('💎仔:9') && hi.includes('b-ace'));
    assert.ok(mid.includes('💎仔:7') && mid.includes('b-ok'));
    assert.ok(!zero.includes('💎仔:'));
  });

  test('V604P1-07 F1 洗血徹底拔除寫死 5 匹外父與 10 匹上限，改動態讀 01/08 ＋ 2.1 萬筆全庫自由搜尋', () => {
    const wmSrc = fs.readFileSync('web/js/ui_washout_modal.js', 'utf8');
    assert.ok(!wmSrc.includes("'レイズアネイティヴ'") && !wmSrc.includes('.slice(0, 10)'));
    assert.ok(wmSrc.includes('sbExtSearch') && wmSrc.includes('sb-pick-ext') && wmSrc.includes('searchMasterStallions'));

    const emptyCtx = { ranch: [], scheduleParams: [] };
    assert.deepEqual(collectDynamicWashoutSires(null, emptyCtx), [], 'Fresh save without ranch/08 sires must NOT inject hardcoded 5 stallions');

    const hits = searchMasterStallions('halo', [
      { id: 1, nameJp: 'ヘイロー', nameEn: 'Halo', birthYear: 1969, sex: '牡', sources: ['海外馬'] },
      { id: 'X1', nameJp: 'HaloExt', nameEn: 'HaloExt', birthYear: 1930, sex: '牡', sources: ['外部祖先'] },
      { id: 2, nameJp: 'HaloMare', nameEn: 'HaloMare', birthYear: 1975, sex: '牝', sources: ['海外馬'] }
    ]);
    assert.equal(hits.length, 1);
    assert.equal(hits[0].nameJp, 'ヘイロー');
  });

  test('V604P1-08 系統管理清除記憶中心：buildResetScheduleParams 僅重置 4 顆存檔鍵，完整保留其他 08 參數', () => {
    const sp = [
      { category: '牧場容量上限', key: 'BROOD_CAP_JP', value: 25, desc: 'keep' },
      { category: '戰略憲法', key: ES.STRATEGY_PARAM_KEY, value: '{"branches":{"A":{"anchors":["舊馬"]}}}', desc: '' },
      { category: '戰略憲法', key: ES.BREED_ASSIGN_PARAM_KEY, value: '{"1972":{"m":"s"}}', desc: '' },
      { category: '始祖宏觀', key: ES.BRANCH_GOALS_PARAM_KEY, value: '[{"id":"g1","text":"舊目標"}]', desc: '' },
      { category: '始祖宏觀', key: ES.CHRONICLE_PARAM_KEY, value: '["72:舊大事"]', desc: '' },
      { category: '封殺防線', key: 'BANNED_HISTORICAL_HORSES', value: 'ノーザンテースト(1971)', desc: '' }
    ];
    const rKeepBan = buildResetScheduleParams(sp, { clearBanned: false });
    assert.equal(rKeepBan.find((x) => x.key === 'BROOD_CAP_JP').value, 25);
    assert.equal(rKeepBan.find((x) => x.key === ES.BREED_ASSIGN_PARAM_KEY).value, '{}');
    assert.equal(rKeepBan.find((x) => x.key === ES.BRANCH_GOALS_PARAM_KEY).value, '[]');
    assert.equal(rKeepBan.find((x) => x.key === ES.CHRONICLE_PARAM_KEY).value, '[]');
    assert.deepEqual(JSON.parse(rKeepBan.find((x) => x.key === ES.STRATEGY_PARAM_KEY).value).branches.A.anchors, []);
    assert.equal(rKeepBan.find((x) => x.key === 'BANNED_HISTORICAL_HORSES').value, 'ノーザンテースト(1971)');

    const rClrBan = buildResetScheduleParams(sp, { clearBanned: true });
    assert.equal(rClrBan.find((x) => x.key === 'BANNED_HISTORICAL_HORSES').value, '');
  });

  test('V604P1-09 清除記憶中心 UI 雙層安全護欄（確認字樣解鎖、免改 GAS 複用 saveRanch/saveActive/saveParams/deleteFoal）', () => {
    const ad = fs.readFileSync('web/js/ui_admin.js', 'utf8');
    ['重新開局／記憶資料清除中心', 'adExecLocalReset', 'adExecCloudReset', 'adResetConfirmTxt', '重開新局', 'rcCl01Mode', 'ARCHIVE_ALL', 'DELETE_ALL', 'deleteFoal', 'wp10_v5_api_cfg'].forEach((tok) => {
      assert.ok(ad.includes(tok), `ui_admin.js missing ${tok}`);
    });
    assert.equal(typeof clearLocalBrowserMemory, 'function');
  });

  test('V604P1-10 CSS 美化契約：app.css 具備 A/B/C/D 四色亮燈鈕、清除記憶中心樣式與卡片懸停微調且 <= 30KB', () => {
    const css = fs.readFileSync('web/css/app.css', 'utf8');
    ['.abcd-bar', '.abcd-btn.abcd-a.on', '.abcd-btn.abcd-d.on', '.reset-center-box', '.reset-danger-box'].forEach((tok) => {
      assert.ok(css.includes(tok), `app.css missing ${tok}`);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0.4 Part 1 Golden Suite ===');
  runV604P1Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0.4 PART 1 TESTS PASSED!`);
}
