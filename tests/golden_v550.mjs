/**
 * WP10 2026 V5.5-A — 新增 10 組核心底層引擎回歸測試 (V550-01 ~ V550-10)
 * 涵蓋：體積/編碼/BMP/零DOM守門、lookupParent歲差優先與1930古典假年免疫、近代雙親串台隔離與formatParentName防誤翻、
 * 路徑遮罩近親與3×4/4×3/4×4×4/全きょうだい精算、4階連鎖Nicks、模擬未來副系確立加乘、
 * 軍團選種馬跑分與達標適配率、5級印記+3層多重排序、分區零細/剛性基因/相對年齡/繁殖雙時窗、祖先後代追蹤/防誤殺史實駒/異常掃描器
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildGraphIndex, isPlausibleParent, isClassicalFakeYear1930,
  formatParentName, renderPedigreeTreeHtml
} from '../web/js/engine_pedigree.js';
import {
  calcBreedingV51, calcBreedingWithSimDelta, evalInbreedingMasked, evaluateArmySires
} from '../web/js/engine_breeding.js';
import * as EFS from '../web/js/engine_filter_sort.js';
import { renderHorseSpecsBarHtml } from '../web/js/ui_specs.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;

export function runV550Tests(test, MOCK_CTX) {
  test('V550-01 V5.5-A 全異動檔體積紅線、零BOM/Mojibake、GAS純BMP與零DOM/DAG守門', () => {
    const caps = [
      ['web/js/engine_pedigree.js', 30720],
      ['web/js/engine_breeding.js', 38912],
      ['web/js/engine_filter_sort.js', 38912],
      ['web/js/ui_specs.js', 38912],
      ['gas/01_API_Auth_Lock.js', 35840],
      ['gas/04_Batch_Actions.js', 35840],
      ['tests/golden_test.mjs', 45000],
      ['tests/golden_v550.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p} exceeds cap: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF'), `BOM in ${p}`);
      assert.ok(!MOJI_RE.test(raw), `Mojibake in ${p}`);
      if (p.startsWith('gas/')) {
        for (const ch of raw) assert.ok(ch.codePointAt(0) <= 0xFFFF, `4-byte char in ${p}`);
      }
    });
    const efsSrc = fs.readFileSync('web/js/engine_filter_sort.js', 'utf8');
    assert.ok(!/document\.|window\./.test(efsSrc), 'engine_filter_sort.js must be zero-DOM');
    const g1 = fs.readFileSync('gas/01_API_Auth_Lock.js', 'utf8');
    const g4 = fs.readFileSync('gas/04_Batch_Actions.js', 'utf8');
    assert.ok(g1.includes('batchDeleteRanchHorses') && g1.includes('batchSetHorseMark'));
    assert.ok(g4.includes('apiBatchDeleteRanchHorses_') && g4.includes('apiBatchSetHorseMark_') && g4.includes('withDocLock_'));
  });

  test('V550-02 lookupParent 歲差優先(8~14歲贏來源權重) ＋ 1930 古典假年免疫 ＋ 血統樹(生年)與⚠️年代異常', () => {
    const ctx = Object.assign({}, MOCK_CTX, {
      extAncestors: [
        { id: 'X801', nameJp: '真父同名馬', birthYear: 1950, sex: '牡', sources: ['外部祖先'] },
        { id: 'X802', nameJp: 'Dark Ronald', birthYear: 1930, sex: '牡', sources: ['外部祖先'] }
      ],
      master: [
        { id: 9701, nameJp: '真父同名馬', birthYear: 1935, sex: '牡', sources: ['日本馬'] },
        { id: 9702, nameJp: '歲差檢驗子', birthYear: 1960, sex: '牡', sireRaw: '真父同名馬', damRaw: '' },
        { id: 9703, nameJp: '古典測試子', birthYear: 1920, sex: '牡', sireRaw: 'Dark Ronald', sireId: 'X802' },
        { id: 9704, nameJp: '異常歲差父', birthYear: 1957, sex: '牡', sources: ['日本馬'] },
        { id: 9705, nameJp: '異常歲差子', birthYear: 1960, sex: '牡', sireRaw: '異常歲差父', sireId: 9704 }
      ]
    });
    const g = buildGraphIndex(ctx, true);
    const hit = g.lookupParent('真父同名馬', 1960, null, '牡');
    assert.equal(hit.id, 'X801', 'Age gap 10yr (extAncestor _pri=1) must beat 25yr (master _pri=2)');

    assert.equal(isClassicalFakeYear1930(ctx.extAncestors[1]), true);
    assert.equal(isClassicalFakeYear1930({ id: 500, birthYear: 1930 }), false);
    assert.equal(isPlausibleParent(ctx.extAncestors[1], 1920, '牡', false), true, '1930 fake classical year must NOT be rejected for 1920 child');

    const treeClassic = renderPedigreeTreeHtml(ctx.master[2], ctx);
    assert.ok(treeClassic.includes('(古典)') && !treeClassic.includes('⚠️年代異常'), '1930 classical ancestor must display (古典) without false alarm');
    const treeNorm = renderPedigreeTreeHtml(ctx.master[1], ctx);
    assert.ok(treeNorm.includes('(1950)'), 'Normal ancestor must display (birthYear)');
    const treeBad = renderPedigreeTreeHtml(ctx.master[4], ctx);
    assert.ok(treeBad.includes('(1957)') && treeBad.includes('⚠️年代異常'), '3-year parent gap must display ⚠️年代異常');
  });

  test('V550-03 リンカーン(1963) 近代雙親串台隔離 ＋ フランケル(1957 JP牝) formatParentName 防誤翻 Frankel', () => {
    const ctx = Object.assign({}, MOCK_CTX, {
      systems: [
        ...MOCK_CTX.systems,
        { jp: 'グレイソヴリン', key: 'Grey Sovereign', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 3.1, blocked: false }
      ],
      master: [
        { id: 9801, nameJp: 'トニービン', nameEn: 'Tony Bin', birthYear: 1983, sex: '牡', sireRaw: 'グレイソヴリン', sources: ['海外馬'] },
        { id: 9802, nameJp: 'バレークイーン', nameEn: 'Ballet Queen', birthYear: 1988, sex: '牝', sources: ['海外馬'] },
        {
          id: 9803, nameJp: 'リンカーン', birthYear: 1963, sex: '牝', birthCountry: '日本',
          sireRaw: 'ヤマニンモアー', damRaw: 'ハクツバメ',
          ped2: ['ヒンドスタン', 'トキノタカラ', 'トニービン', 'バレークイーン'],
          ped3: ['', '', '', '', 'カンパラ', 'セヴァーンブリッジ', 'サドラーズウェルズ', 'サンプリンセス'],
          retireRaceYear: 1967, retireBreedYear: 2012, sources: ['繁殖史實馬']
        },
        { id: 9804, nameJp: 'フランケル', birthYear: 1957, sex: '牝', birthCountry: '日本', sources: ['繁殖史實馬'] },
        { id: 9805, nameJp: 'フランケル', nameEn: 'Frankel', birthYear: 2008, sex: '牡', birthCountry: '英国', sources: ['海外馬'] },
        { id: 9806, nameJp: 'ハククイン', birthYear: 1966, sex: '牝', birthCountry: '日本', sireRaw: 'ヒンドスタン', damRaw: 'フランケル', sources: ['日本馬'] }
      ]
    });
    const g = buildGraphIndex(ctx, true);
    const p3 = g.resolvePed3(ctx.master[2]);
    assert.equal(p3.mf._yearConflict, true, 'Modern Tony Bin in 1963 Lincoln ped2 must be isolated');
    assert.equal(p3.mm._yearConflict, true, 'Modern Ballet Queen in 1963 Lincoln ped2 must be isolated');
    assert.equal(p3.g3Objs[4], null, 'Downstream ped3 under isolated pair must be cut off');
    assert.equal(g.getSysOfHorse(p3.m), null, '1950s mare Hakutsubame must NOT inherit Grey Sovereign from isolated Tony Bin');
    const linTree = renderPedigreeTreeHtml(ctx.master[2], ctx);
    assert.ok(linTree.includes('⛔年代衝突已隔離'));

    const damFmt = formatParentName(ctx.master[5], false, { langMode: 'ps5' }, ctx);
    assert.equal(damFmt.primary, 'フランケル', '1957 JP mare フランケル must NEVER be mis-translated to 2008 Frankel');
    const specsHtml = renderHorseSpecsBarHtml(ctx.master[2]);
    assert.ok(specsHtml.includes('⚠️繁退異常:2012'), '49yo retireBreedYear must render red anomaly badge');
  });

  test('V550-04 路徑遮罩近親防膨脹(2×3不重算3×4) ＋ 奇跡の血量 3×4 / 4×3 / 4×4×4 ＋ 全きょうだい', () => {
    const ctx = Object.assign({}, MOCK_CTX, {
      master: [
        { id: 9901, nameJp: '共通祖X', birthYear: 1950, sex: '牡', sireRaw: '祖父F', damRaw: '祖母M', factors: ['スピ'] },
        { id: 9902, nameJp: '祖父F', birthYear: 1940, sex: '牡' },
        { id: 9903, nameJp: '祖母M', birthYear: 1940, sex: '牝' },
        { id: 9904, nameJp: '全兄A', birthYear: 1960, sex: '牡', sireRaw: '祖父F', damRaw: '祖母M' },
        { id: 9905, nameJp: '全妹B', birthYear: 1961, sex: '牝', sireRaw: '祖父F', damRaw: '祖母M' }
      ]
    });
    const g = buildGraphIndex(ctx, true);

    // 2×3 命中共通祖X，絕不可把祖父F/祖母M在 3×4 重複累加
    const s23 = { nameJp: 'S23', birthYear: 1970, sex: '牡', sireRaw: '共通祖X', damRaw: 'D_A', ped2: ['祖父F', '祖母M', 'U1', 'U2'], ped3: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8'] };
    const d23 = { nameJp: 'D23', birthYear: 1970, sex: '牝', sireRaw: 'D_S', damRaw: 'D_M', ped2: ['共通祖X', 'U3', 'U4', 'U5'], ped3: ['祖父F', '祖母M', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8'] };
    const r23 = evalInbreedingMasked(s23, g.resolvePed3(s23), d23, g.resolvePed3(d23), g);
    assert.equal(r23.inbredPct, 37.5, '2x3 must be strictly 25%+12.5%=37.5%, never inflated by 3x4 parents');
    assert.equal(r23.has3x4, false, 'Masked 3x4 parents of 2x3 ancestor must NOT trigger has3x4');

    // 4×4×4 奇跡の血量 (6.25% × 3 = 18.75%，舊版錯算 25%)
    const s444 = { nameJp: 'S444', birthYear: 1974, sex: '牡', sireRaw: 'SF1', damRaw: 'SM1', ped2: ['SFF', 'SFM', 'SMF', 'SMM'], ped3: ['共通祖X', 'P2', 'P3', 'P4', '共通祖X', 'P6', 'P7', 'P8'] };
    const d444 = { nameJp: 'D444', birthYear: 1974, sex: '牝', sireRaw: 'DF1', damRaw: 'DM1', ped2: ['DFF', 'DFM', 'DMF', 'DMM'], ped3: ['Q1', 'Q2', '共通祖X', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8'] };
    const r444 = calcBreedingV51(s444, d444, { graph: g, preset: 'presetB' }, ctx);
    assert.equal(r444.inbredPct, 18.75, '4x4x4 must equal exact 18.75%');
    assert.equal(r444.has4x4x4, true);
    assert.equal(r444.isMiracleBlood, true);
    assert.ok(r444.breakdown.some((x) => x.includes('4x4x4')));

    // 3×4 與 4×3
    const s34 = { nameJp: 'S34', birthYear: 1974, sex: '牡', sireRaw: 'SF2', damRaw: 'SM2', ped2: ['共通祖X', 'Z2', 'Z3', 'Z4'] };
    const r34 = calcBreedingV51(s34, d444, { graph: g, preset: 'presetB' }, ctx);
    assert.equal(r34.has3x4, true);
    assert.equal(r34.inbredPct, 18.75);
    const r43 = calcBreedingV51(d444, s34, { graph: g, preset: 'presetB' }, ctx);
    assert.equal(r43.has4x3, true);
    assert.equal(r43.inbredPct, 18.75);

    // 全きょうだいインブリード (父=全兄A 牡 × 母=全妹B 牝)
    const sFs = { nameJp: 'SFS', birthYear: 1974, sex: '牡', sireRaw: '全兄A', damRaw: 'K1' };
    const dFs = { nameJp: 'DFS', birthYear: 1974, sex: '牝', sireRaw: 'K2', damRaw: '全妹B' };
    const rFs = evalInbreedingMasked(sFs, g.resolvePed3(sFs), dFs, g.resolvePed3(dFs), g);
    assert.equal(rFs.hasFullSiblingInbreed, true);
  });

  test('V550-05 4 階連鎖 Nicks（フォース +8 / トリプル +6 / ダブル +4 / シングル +2 / なし）', () => {
    const ctx = Object.assign({}, MOCK_CTX, {
      systems: [
        ...MOCK_CTX.systems,
        { jp: 'ニックス父系', key: 'NicksSireSys', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立', worldPct: 1.5, nicksTargets: 'ヒンドスタン,ナスルーラ,ターントゥ,ハイペリオン', blocked: false }
      ],
      master: [
        { id: 9920, nameJp: 'ニックス父馬', birthYear: 1966, sex: '牡', sireRaw: 'ニックス父系' },
        { id: 9921, nameJp: '母4代母', birthYear: 1942, sex: '牝', sireRaw: 'ハイペリオン' },
        { id: 9922, nameJp: '母3代母', birthYear: 1952, sex: '牝', sireRaw: 'ターントゥ', damRaw: '母4代母', damId: 9921 },
        { id: 9923, nameJp: '母2代母', birthYear: 1960, sex: '牝', sireRaw: 'ナスルーラ', damRaw: '母3代母', damId: 9922 },
        { id: 9924, nameJp: 'フォース母馬', birthYear: 1969, sex: '牝', sireRaw: 'ヒンドスタン', damRaw: '母2代母', damId: 9923 },
        { id: 9925, nameJp: 'ダブル母馬', birthYear: 1969, sex: '牝', sireRaw: 'ヒンドスタン', damRaw: '無系母2', ped2: ['ヒンドスタン', 'X', 'ナスルーラ', '無系3'] }
      ]
    });
    const g = buildGraphIndex(ctx, true);
    const r4 = calcBreedingV51(ctx.master[0], ctx.master[4], { graph: g, preset: 'presetA' }, ctx);
    assert.equal(r4.nicksTier, 'FOURTH');
    assert.equal(r4.nicksLabel, 'フォース');
    assert.equal(r4.nicksBonus, 8);
    assert.ok(r4.breakdown.some((b) => b.includes('フォースニックス (+8)')));

    const r2 = calcBreedingV51(ctx.master[0], ctx.master[5], { graph: g, preset: 'presetA' }, ctx);
    assert.equal(r2.nicksTier, 'DOUBLE');
    assert.equal(r2.nicksBonus, 4);
  });

  test('V550-06 模擬未來副系確立 (Halo/Secretariat)：不改 02 表即可試算 母父◎+4 與 SP昇華加乘差值', () => {
    const haloDaughter = { nameJp: 'グッバイヘイロー', birthYear: 1985, sex: '牝', sireRaw: 'ヘイロー', damRaw: 'Pound Foolish', subOutput: 8, region: 'JP' };
    const delta = calcBreedingWithSimDelta(MOCK_CTX.ranch[0], haloDaughter, { simEstablishedSires: ['ヘイロー'] }, MOCK_CTX);
    assert.ok(delta.deltaExplosion >= 5, `Simulated Halo establishment should add 母父◎(+4)+SP昇華(+1)+活力源化, got +${delta.deltaExplosion}`);
    assert.ok(delta.sim.breakdown.some((b) => b.includes('母父◎(模擬確立)')));
    assert.ok(!MOCK_CTX.systems.some((s) => s.jp === 'ヘイロー'), 'Original ctx.systems must remain untouched');
  });

  test('V550-07 軍團選種馬跑分引擎 evaluateArmySires()：達標適配率優先、過濾禁配與 ST', () => {
    const dams = [MOCK_CTX.ranch[2], MOCK_CTX.ranch[6], MOCK_CTX.ranch[7]];
    const sires = [
      { nameJp: '優良異質種馬', birthYear: 1970, sex: '牡', sireRaw: 'ナスルーラ', subOutput: 9, region: 'JP', facilityTop10: 'Lv3' },
      { nameJp: '禁配種馬', birthYear: 1959, sex: '牡', sireRaw: 'ヒンドスタン', subOutput: 10, region: 'JP' }
    ];
    const ranked = evaluateArmySires(sires, dams, { highExpThreshold: 12 }, MOCK_CTX);
    assert.equal(ranked.length, 2);
    assert.equal(ranked[0].sire.nameJp, '優良異質種馬');
    assert.equal(ranked[0].validCount, 3);
    assert.equal(ranked[1].validCount, 1, 'Forbidden dams with same sire ヒンドスタン must be excluded');
    assert.ok(ranked[0].topMatches.length <= 5 && ranked[0].avgExplosion > 0);
  });

  test('V550-08 遊戲同款 5 級印記 (★◎◯▲△) 備註無損讀寫 ＋ 3 層多重排序引擎', () => {
    const n1 = EFS.setMarkTagInNote('[👑主力] 原本備註', '★');
    assert.equal(n1, '[👑主力] [印:★] 原本備註');
    assert.equal(EFS.getMarkFromNote(n1), '★');
    const n2 = EFS.setMarkTagInNote(n1, '◎');
    assert.equal(n2, '[👑主力] [印:◎] 原本備註');
    assert.equal(EFS.setMarkTagInNote(n2, ''), '[👑主力] 原本備註');

    const horses = [
      { nameJp: 'ア馬', birthYear: 1973, sex: '牝', subOutput: 9, note: '' },
      { nameJp: 'イ馬', birthYear: 1973, sex: '牡', subOutput: 7, note: '[印:★]' },
      { nameJp: 'ウ馬', birthYear: 1973, sex: '牡', subOutput: 9, note: '' },
      { nameJp: 'エ馬', birthYear: 1972, sex: '牡', subOutput: 8, note: '' }
    ];
    const cmp = EFS.createMultiComparator(
      [{ key: 'age', dir: 'asc' }, { key: 'sex', dir: 'asc' }, { key: 'kodashi', dir: 'desc' }],
      (h, k) => EFS.extractSortFieldValue(h, k, { gameYear: 1972 })
    );
    const sorted = [...horses].sort(cmp);
    assert.deepEqual(sorted.map((x) => x.nameJp), ['ウ馬', 'イ馬', 'ア馬', 'エ馬'], 'Age(-1 first) -> Sex(牡 first) -> Kodashi(9>7)');
  });

  test('V550-09 分區零細(含0%與未填分離)、瞬消持總分/距離/馬場分類、相對年齡(-1歲可Edit)與純繁殖雙時窗', () => {
    const ctx = Object.assign({}, MOCK_CTX, {
      systems: [
        ...MOCK_CTX.systems,
        { jp: '日零細系', key: 'JpRare', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立', worldPct: 5.0, jpPct: 0.0, euPct: 4.0, usPct: 1.0, blocked: false },
        { jp: '未填支配系', key: 'NoPct', kind: '子', parentJp: 'ヘロド', sysType: '無', status: '確立', worldPct: 0, jpPct: 0, euPct: 0, usPct: 0, blocked: false }
      ]
    });
    const g = buildGraphIndex(ctx, true);
    const rJp = EFS.evalSystemPopularity(g.sysByKey.get('日零細系'), 'JP', 'JP');
    assert.equal(rJp.isRare, true, 'JP 0.0% when worldPct=5.0% must be recognized as RARE');
    const rUnk = EFS.evalSystemPopularity(g.sysByKey.get('未填支配系'), 'JP', 'JP');
    assert.equal(rUnk.status, 'UNKNOWN', 'All-zero unpopulated row must be UNKNOWN, not mixed with true 0% rare');

    assert.equal(EFS.calcRelativeAge(1973, 1972), -1);
    const pwBrood = EFS.classifyPurchaseWindow({ nameJp: '純繁母', birthYear: 1973, sex: '牝', retireRaceYear: 1976, sources: ['繁殖史實馬'] }, 1972, 'AFTER_APR');
    assert.equal(pwBrood.canEdit, true, '1973 pure broodmare in 1972 AFTER_APR must be editable before birth');
    assert.equal(pwBrood.buyYear, 1977, 'Pure broodmare buyYear must be retireRaceYear + 1');

    const hFit = { shun: 8, ji: 8, sho: 7, turf: '◎', dirt: '×', minDist: 1600, maxDist: 2400 };
    assert.equal(EFS.calcFit3Total(hFit), 23);
    assert.equal(EFS.classifyTrackCombo(hFit), '芝◎ダ×');
    assert.equal(EFS.classifyDistCategory(hFit), 'クラシック');
    assert.ok(renderHorseSpecsBarHtml(hFit).includes('(計23)') && renderHorseSpecsBarHtml(hFit).includes('b-ace'));
  });

  test('V550-10 祖先/系統後代追蹤、入種馬庫判定、防誤殺史實產駒與一鍵異常掃描器', () => {
    const ctx = Object.assign({}, MOCK_CTX, {
      master: [
        ...MOCK_CTX.master,
        { id: 9950, nameJp: 'ハクタイユー母', birthYear: 1970, sex: '牝', sources: ['繁殖史實馬'] },
        { id: 9951, nameJp: 'ハクタイユー', birthYear: 1979, sex: '牡', sireRaw: 'ロングエース', damRaw: 'ハクタイユー母', retireBreedYear: 2002, sources: ['日本馬'] },
        { id: 9952, nameJp: '繁退異常馬', birthYear: 1963, sex: '牝', retireBreedYear: 2012, sources: ['繁殖史實馬'] }
      ]
    });
    const g = buildGraphIndex(ctx, true);
    const idx = EFS.buildMasterOffspringIndex(ctx.master);

    const futFoals = EFS.findFutureHistoricalOffspring(ctx.master.find((x) => x.id === 9950), idx, 1972);
    assert.equal(futFoals.length, 1);
    assert.equal(futFoals[0].nameJp, 'ハクタイユー');

    const studFlag = EFS.isFutureStallionCandidate(ctx.master.find((x) => x.id === 9951), idx, 1972, 'AFTER_APR');
    assert.equal(studFlag.isHistoricalStud, true);
    assert.equal(studFlag.isEditableStud, true);

    assert.equal(EFS.matchAncestorOrSystem(ctx.master.find((x) => x.id === 402), { target: 'Sunday Silence', mode: 'sire' }, g), true);
    assert.equal(EFS.matchAncestorOrSystem(MOCK_CTX.ranch[2], { target: 'セントサイモン', mode: 'system' }, g), true);

    const scan = EFS.scanPedigreeAnomalies(ctx);
    assert.ok(scan.retireAnomalies.some((x) => x.nameJp === '繁退異常馬' && x.value === 2012));
  });
}
