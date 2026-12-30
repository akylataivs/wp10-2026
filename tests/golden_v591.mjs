// WP10 2026 V5.9.1 — 內建操作指南三入口掛載＋離線快取＋矩陣/軍團專章回歸測試 (V591-01~05)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

export function runV591Tests(test) {
  test('V591-01 V5.9.1 全異動檔體積紅線、零BOM/Moji/PII 守門', () => {
    const caps = [
      ['web/js/ui_guide_hook.js', 38912],
      ['web/js/ui_stage_bar.js', 38912],
      ['web/sw.js', 38912],
      ['tests/golden_v591.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
    });
    const gd = fs.readFileSync('web/guide.html', 'utf8');
    assert.ok(!gd.startsWith('\uFEFF') && !MOJI_RE.test(gd) && !PII_RE.test(gd), 'web/guide.html encoding/PII guard');
  });

  test('V591-02 web/guide.html 涵蓋 V5.9 矩陣專章、軍團選馬專章、F1洗血與內嵌模式支援', () => {
    const gd = fs.readFileSync('web/guide.html', 'utf8');
    ['id="sec-matrix"', 'id="sec-washout"', 'id="sec-army"', 'id="sec-scenarios"', 'embed-mode', '免記馬名', '15 匹', 'wishAdd', '軍團體檢', '父脈通分家', '黃金異質親系包', '時空對齊', '自家母馬自產'].forEach((tok) => {
      assert.ok(gd.includes(tok), `web/guide.html missing required content: ${tok}`);
    });
  });

  test('V591-03 ui_guide_hook.js 完整實裝三入口（頂部📖、系統管理內嵌子分頁、模式3/4 ❓說明）', () => {
    const gh = fs.readFileSync('web/js/ui_guide_hook.js', 'utf8');
    assert.ok(gh.includes('btnOpenGuideTop') && gh.includes('./guide.html'), 'Entry 1: topbar button');
    assert.ok(gh.includes('adGuideTabBtn') && gh.includes('adGuideEmbedBox') && gh.includes('?embed=1'), 'Entry 2: admin embedded tab');
    assert.ok(gh.includes('armGuideBtn') && gh.includes('#sec-army') && gh.includes('mxGuideBtn') && gh.includes('#sec-matrix'), 'Entry 3: mode 3 & 4 anchor help');
  });

  test('V591-04 ui_stage_bar.js 保留全部 V5.8 契約並掛載 initGuideHook()', () => {
    const sb = fs.readFileSync('web/js/ui_stage_bar.js', 'utf8');
    assert.ok(sb.includes("import { initGuideHook } from './ui_guide_hook.js'") && sb.includes('initGuideHook()'));
    assert.ok(sb.includes('renderStageBar') && sb.includes('commitAllStaged') && sb.includes('clearStagedOnReload'));
  });

  test('V591-05 web/sw.js 補登 ./guide.html 與 ./js/ui_guide_hook.js 且守住既有相容契約', () => {
    const sw = fs.readFileSync('web/sw.js', 'utf8');
    assert.ok(sw.includes('wp10-v550-__BUILD_HASH__'));
    assert.ok(sw.includes('./guide.html') && sw.includes('./js/ui_guide_hook.js'));
    assert.ok(sw.includes('./js/engine_matrix.js') && sw.includes('./js/engine_stage.js') && sw.includes('./js/ui_stage_bar.js'));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V5.9.1 Guide Suite ===');
  runV591Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V5.9.1 TESTS PASSED!`);
}
