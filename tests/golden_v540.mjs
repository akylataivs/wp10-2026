/**
 * WP10 2026 V5.4.0 — 新增 8 組共享血統圖譜、零污染分流與防回歸守門測試 (V540-01 ~ V540-08)
 * 由 tests/golden_test.mjs 自動匯入執行，同步確保全倉單檔 <= 45 KB
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { APP, splitMasterArray, isExternalAncestorRecord } from '../web/js/api.js';
import * as EG from '../web/js/engine_graph.js';
import { buildGraphIndex, invalidatePedigreeCache, isJapaneseOrigin } from '../web/js/engine_pedigree.js';

const MOJI_SCAN_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;

export function runV540Tests(test, MOCK_CTX) {
  test('V540-01 三引擎體積紅線、零循環匯入、Mojibake 歸零與 GAS P0-5/P1-1 契約', () => {
    const egSize = fs.statSync('web/js/engine_graph.js').size;
    const epSize = fs.statSync('web/js/engine_pedigree.js').size;
    const edSize = fs.statSync('web/js/engine_dict.js').size;
    const g1Size = fs.statSync('gas/01_API_Auth_Lock.js').size;
    const gtSize = fs.statSync('tests/golden_test.mjs').size;
    const g540Size = fs.statSync('tests/golden_v540.mjs').size;
    assert.ok(egSize <= 25600, `engine_graph.js ${egSize} > 25600`);
    assert.ok(epSize <= 30720, `engine_pedigree.js ${epSize} > 30720`);
    assert.ok(edSize <= 20000, `engine_dict.js ${edSize} > 20000`);
    assert.ok(g1Size <= 35840, `gas/01 ${g1Size} > 35840`);
    assert.ok(gtSize <= 45000 && g540Size <= 45000, `test files exceed 45KB: ${gtSize}/${g540Size}`);

    const epSrc = fs.readFileSync('web/js/engine_pedigree.js', 'utf8');
    assert.ok(!epSrc.includes('engine_graph.js'), 'engine_pedigree.js must NOT import engine_graph.js (DAG)');

    ['web/js/api.js', 'web/index.html', 'web/js/engine_graph.js', 'web/js/engine_pedigree.js', 'web/sw.js'].forEach((p) => {
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF'), `UTF-8 BOM found in ${p}`);
      assert.ok(!MOJI_SCAN_RE.test(raw), `Mojibake residual found in ${p}`);
    });

    const g1Src = fs.readFileSync('gas/01_API_Auth_Lock.js', 'utf8');
    assert.ok(g1Src.includes('isExternalAncestorRecord_') && g1Src.includes('getScriptLock'), 'GAS 01 must filter extAncestors and isolate mirror lock');
  });

  test('V540-02 極簡 8 欄短 ID X{n} 貫穿 4-5 代（resolvePed3/4/5）與 SW/Workflow 契約', () => {
    const ext = [
      { id: 'X1', nameJp: '外祖父3', nameEn: 'ExtG3S', birthYear: 1938, sex: '牡', sireRaw: '外祖父4', damRaw: '外祖母4', sireId: 'X2', damId: 'X3', sources: ['外部祖先'] },
      { id: 'X2', nameJp: '外祖父4', nameEn: 'ExtG4S', birthYear: 1928, sex: '牡', sireRaw: '外祖父5', damRaw: '外祖母5', sireId: 'X4', damId: 'X5', sources: ['外部祖先'] },
      { id: 'X3', nameJp: '外祖母4', nameEn: 'ExtG4D', birthYear: 1930, sex: '牝', sireRaw: '', damRaw: '', sources: ['外部祖先'] },
      { id: 'X4', nameJp: '外祖父5', nameEn: 'ExtG5S', birthYear: 1918, sex: '牡', sireRaw: '', damRaw: '', sources: ['外部祖先'] },
      { id: 'X5', nameJp: '外祖母5', nameEn: 'ExtG5D', birthYear: 1919, sex: '牝', sireRaw: '', damRaw: '', sources: ['外部祖先'] }
    ];
    const ctx = Object.assign({}, MOCK_CTX, {
      extAncestors: ext,
      master: [
        { id: 9001, nameJp: '測試子馬', birthYear: 1970, sex: '牡', sireRaw: '測試父', damRaw: '測試母' },
        { id: 9002, nameJp: '測試父', birthYear: 1960, sex: '牡', sireRaw: '測試祖父', damRaw: '' },
        { id: 9003, nameJp: '測試祖父', birthYear: 1950, sex: '牡', sireRaw: '外祖父3', sireId: 'X1', damRaw: '' }
      ]
    });
    const g = buildGraphIndex(ctx, true);
    const p3 = g.resolvePed3(ctx.master[0]);
    assert.equal(p3.g3Objs[0].id, 'X1');
    const p4 = g.resolvePed4(p3);
    assert.equal(p4.length, 16);
    assert.equal(p4[0].id, 'X2');
    assert.equal(p4[1].id, 'X3');
    const p5 = g.resolvePed5(p4);
    assert.equal(p5.length, 32);
    assert.equal(p5[0].id, 'X4');
    assert.equal(p5[1].id, 'X5');

    const sw = fs.readFileSync('web/sw.js', 'utf8');
    assert.ok(/wp10-v54[01]-/.test(sw) && sw.includes('./js/engine_pedigree.js'));
    const dp = fs.readFileSync('.github/workflows/deploy_pages.yml', 'utf8');
    const dg = fs.readFileSync('.github/workflows/deploy_gas_clasp.yml', 'utf8');
    const km = fs.readFileSync('.github/workflows/keepalive_mirror.yml', 'utf8');
    assert.ok(dp.includes('3.5') && /\b(58|6[6-9]|7\d)-Group\b/.test(dp));
    assert.ok(dg.includes('_SYNC_MANIFEST.txt') && km.includes('_SYNC_MANIFEST.txt'));
    assert.ok(dg.includes('tests/golden_*.mjs') && km.includes('tests/golden_*.mjs'));
  });

  test('V540-03 api.js 三路徑外部祖先零污染分流與封殺統計隔離', () => {
    const raw = [
      { id: 1, nameJp: '遊戲馬A', birthYear: 1970, sex: '牡', sources: ['日本馬'] },
      { id: 'X1', nameJp: '外祖A', birthYear: 1940, sex: '牝', sireRaw: 'サンデーサイレンス', sources: ['外部祖先'] },
      { id: 'X2', nameJp: '外祖B', birthYear: 1935, sex: '牡', sources: [] },
      { id: 2, nameJp: '外祖標記馬', birthYear: 1938, sex: '牝', sources: ['外部祖先'] }
    ];
    const sp = splitMasterArray(raw);
    assert.equal(sp.masterCount, 1);
    assert.equal(sp.extCount, 3);
    assert.equal(isExternalAncestorRecord(raw[1]), true);
    assert.equal(isExternalAncestorRecord(raw[2]), true);
    assert.equal(isExternalAncestorRecord(raw[0]), false);

    // 外部祖先不應膨脹 buildBannedDescendantSet 封殺統計
    const banBefore = EG.buildBannedDescendantSet(MOCK_CTX);
    const ctxWithExt = Object.assign({}, MOCK_CTX, { extAncestors: sp.extAncestors });
    const banAfter = EG.buildBannedDescendantSet(ctxWithExt);
    assert.equal(banAfter.count, banBefore.count);

    const apiSrc = fs.readFileSync('web/js/api.js', 'utf8');
    assert.ok(apiSrc.includes('extAncestors: []') && apiSrc.includes('applySplitMaster_') && apiSrc.includes("idbSet('master_gz_sig', '')"));
  });

  test('V540-04 三層優先權防舊 ID 反殺 ＋ 高層空值保留下層 sireRaw/sireId', () => {
    const ctx = Object.assign({}, MOCK_CTX, {
      extAncestors: [
        { id: 'X10', nameJp: '舊誤父', birthYear: 1940, sex: '牡', sources: ['外部祖先'] },
        { id: 'X11', nameJp: '舊真母', birthYear: 1941, sex: '牝', sources: ['外部祖先'] },
        { id: 'X12', nameJp: '修正新父', birthYear: 1942, sex: '牡', sources: ['外部祖先'] }
      ],
      master: [
        { id: 7001, nameJp: '修正對象馬', birthYear: 1955, sex: '牡', sireRaw: '舊誤父', sireId: 'X10', damRaw: '舊真母', damId: 'X11' }
      ],
      ancestors: [
        // 03 字典只修父、不填母（damRaw 為空）
        { jp: '修正對象馬', en: 'FixTarget', birthYear: 1955, sex: '牡', sireRaw: '修正新父', damRaw: '' }
      ]
    });
    const g = buildGraphIndex(ctx, true);
    const hit = g.lookupHorse('修正對象馬', 1955);
    assert.equal(hit._pri, 3);
    assert.equal(hit.sireRaw, '修正新父');
    assert.equal(hit.sireId, undefined, 'Changed sireRaw in higher tier must discard stale lower sireId');
    assert.equal(hit.damRaw, '舊真母', 'Empty damRaw in higher tier must preserve lower damRaw');
    assert.equal(hit.damId, 'X11', 'Empty damRaw in higher tier must preserve lower damId');
    const p3 = g.resolvePed3(hit);
    assert.equal(p3.f.id, 'X12', 'Must resolve to corrected sire, NOT stale X10');
    assert.equal(p3.m.id, 'X11', 'Must keep preserved dam X11');
  });

  test('V540-05 冷啟動防空快取鎖死 ＋ 1-hop 自迴圈與 2-hop 多跳迴圈截斷', () => {
    const origMaster = APP.master, origExt = APP.extAncestors, origAnc = APP.ancestors;
    try {
      APP.master = []; APP.extAncestors = []; APP.ancestors = [];
      invalidatePedigreeCache();
      const gEmpty = buildGraphIndex(APP);
      assert.equal(gEmpty.lookupHorse('冷啟動測試馬'), null);

      APP.master = [{ id: 8100, nameJp: '冷啟動測試馬', birthYear: 1965, sex: '牡' }];
      const gLoaded = buildGraphIndex(APP);
      assert.ok(gLoaded !== gEmpty && gLoaded.lookupHorse('冷啟動測試馬')?.id === 8100, 'Must auto-rebuild after cold start');
    } finally {
      APP.master = origMaster; APP.extAncestors = origExt; APP.ancestors = origAnc;
      invalidatePedigreeCache();
    }

    // 1-hop 自迴圈 (A -> A) 與 2-hop 迴圈 (LoopA -> LoopB -> LoopA)
    const cycCtx = Object.assign({}, MOCK_CTX, {
      master: [
        { id: 8201, nameJp: '自迴圈馬', birthYear: 1960, sex: '牡', sireRaw: '自迴圈馬', damRaw: '' },
        { id: 8202, nameJp: 'LoopA', birthYear: 1960, sex: '牡', sireRaw: 'LoopB', damRaw: '' },
        { id: 8203, nameJp: 'LoopB', birthYear: 1950, sex: '牡', sireRaw: 'LoopA', damRaw: '' }
      ]
    });
    const gCyc = buildGraphIndex(cycCtx, true);
    const pSelf = gCyc.resolvePed3(cycCtx.master[0]);
    assert.equal(pSelf.f, null, '1-hop self-loop must return null');
    const p2Hop = gCyc.resolvePed3(cycCtx.master[1]);
    assert.equal(p2Hop.f.nameJp, 'LoopB');
    assert.equal(p2Hop.ff, null, '2-hop cycle A->B->A must truncate cleanly at ff=null');
    assert.equal(gCyc.getSysOfHorse(cycCtx.master[1]), null, 'getSysOfHorse must not infinite-loop on cycle');
  });

  test('V540-06 invalidateGraph() 清雙快取 ＋ APP.onChange 切頁/語系零重建', () => {
    const origMaster = APP.master, origAnc = APP.ancestors;
    try {
      APP.master = MOCK_CTX.master;
      APP.ancestors = MOCK_CTX.ancestors;
      EG.invalidateGraph();
      const g1 = buildGraphIndex(APP);
      const seq1 = g1._buildSeq;

      // 切頁、切語系、切年份、切劇本、切Edit、切現役 皆禁止重建圖譜
      ['tab:ranch', 'tab:encyclopedia', 'lang', 'time', 'preset', 'editMode', 'active'].forEach((ev) => {
        APP.emit(ev);
        const gCheck = buildGraphIndex(APP);
        assert.equal(gCheck._buildSeq, seq1, `Event "${ev}" must NOT rebuild pedigree graph!`);
      });

      // ancestors 異動必須重建
      APP.emit('ancestors');
      const g2 = buildGraphIndex(APP);
      assert.ok(g2._buildSeq > seq1, 'Event "ancestors" must invalidate and rebuild pedigree graph');

      // invalidateGraph() 必須清空血統快取
      EG.invalidateGraph();
      const g3 = buildGraphIndex(APP);
      assert.ok(g3._buildSeq > g2._buildSeq, 'invalidateGraph() must clear pedigree cache');
    } finally {
      APP.master = origMaster; APP.ancestors = origAnc;
      EG.invalidateGraph();
    }
  });

  test('V540-07 estYear 級聯防 cy=0 短路、isEstYear 育齡放寬(3..32)與 hintSireName 前置消歧', () => {
    const ctx = Object.assign({}, MOCK_CTX, {
      extAncestors: [
        { id: 'X30', nameJp: '同名母馬', birthYear: 1938, sex: '牝', sireRaw: 'Hyperion', sources: ['外部祖先'] },
        { id: 'X31', nameJp: '同名母馬', birthYear: 1940, sex: '牝', sireRaw: 'Nearco', sources: ['外部祖先'] },
        { id: 'X32', nameJp: '同名母馬', birthYear: 1900, sex: '牝', sireRaw: 'Nearco', sources: ['外部祖先'] },
        { id: 'X33', nameJp: '缺生年母', birthYear: 0, sex: '牝', sireRaw: 'Hyperion', damRaw: '同名母馬', sources: ['外部祖先'] }
      ],
      master: [
        // 子馬生年 1966 -> 缺生年母推估 estYear=1956 (isEstYear=true) -> 同名母馬 X31 (1940, diff=16) 與 X30 (1938, diff=18)，靠 ped3[6]='Nearco' 鎖定 X31
        { id: 8301, nameJp: '無年母之子', birthYear: 1966, sex: '牡', sireRaw: 'ナスルーラ', damRaw: '缺生年母', ped2: ['Nearco', 'M', 'Hyperion', '同名母馬'], ped3: ['', '', '', '', '', '', 'Nearco', ''] }
      ]
    });
    const g = buildGraphIndex(ctx, true);
    const p3 = g.resolvePed3(ctx.master[0]);
    assert.equal(p3.mm.id, 'X31', 'hintSireName=Nearco + estYear cascade must pick X31 (1940) over X30 (1938) & X32 (1900)');

    // 驗證 isEstYear=true 放寬母馬育齡至 32（diff=29 仍不誤殺）
    const wideHit = g.lookupParent('同名母馬', 1967, null, '牝', { isEstYear: true, hintSireName: 'Hyperion' });
    assert.equal(wideHit.id, 'X30');
  });

  test('V540-08 engine_graph.js 100% 舊符號 re-export 契約與 isJapaneseOrigin O(1) 索引查詢', () => {
    const requiredExports = [
      'normKey', 'escHtml', 'ALL_10_COATS', 'DARK_SHIPPU_COATS', 'LIGHT_INAZUMA_COATS',
      'normalizeCoatName', 'getUmaTwName', 'renderUmaBadgeHtml', 'renderSpeakerBtnHtml',
      'gojuonKey', 'compareGojuon', 'inferRegionFromCountry', 'classifyMasterSource',
      'isAceHorse', 'toggleAceTagInNote', 'countPs5Chars', 'formatTemporaryFoalName',
      'getHistoricalAlertsForYear', 'extractMasterHex7', 'renderHexStripHtml',
      'parseBossRadarEntries', 'buildBossRadarNameSet', 'buildMasterHexPayload',
      'getSchedParam', 'invalidatePedigreeCache', 'buildGraphIndex', 'isJapaneseOrigin',
      'getHorseNameMeta', 'formatHorseName', 'formatHorseNameHtml', 'renderPedigreeTreeHtml',
      'getBreedParam', 'getOutcrossSiresList', 'getRareCoatCatalog', 'parseCoatInfo',
      'renderCoatBadgesHtml', 'evaluateCoatBreeding', 'invalidateGraph', 'getBannedRootList',
      'buildBannedDescendantSet', 'previewBanImpact', 'calcFounderGeneration',
      'renderAceAndGenBadgesHtml', 'generateFoalNameSuggestions', 'calcBroodmareCapacityForecast'
    ];
    requiredExports.forEach((sym) => {
      assert.ok(sym in EG, `engine_graph.js missing re-export: ${sym}`);
    });
    assert.equal(isJapaneseOrigin(MOCK_CTX.ranch[0], MOCK_CTX), true);
    assert.equal(isJapaneseOrigin(MOCK_CTX.master.find((x) => x.id === 501), MOCK_CTX), false);
  });
}
