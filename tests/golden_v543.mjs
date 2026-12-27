/**
 * WP10 2026 V5.4.3 — 新增 9 組血統防串台、全站能力對齊與 PS5 八角雷達圖回歸測試 (V543-01 ~ V543-09)
 * 總計：既有 75 組 + 本檔 9 組 = 84 組 (命中 deploy_pages.yml 84-Group)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildGraphIndex, isPlausibleParent, renderPedigreeTreeHtml, formatHorseName } from '../web/js/engine_pedigree.js';
import { classifyMasterSource } from '../web/js/engine_dict.js';
import { buildBannedDescendantSet, isHorseBanned, previewBanImpact } from '../web/js/engine_graph.js';
import * as EP from '../web/js/engine_params.js';
import { calcBreedingV51 } from '../web/js/engine_breeding.js';
import {
  OCTAGON_AXES, gradeToOctTier, spToOctTier,
  renderHorseOctagonHtml, renderHorseSpecsBarHtml, renderHorseCapabilityBlockHtml
} from '../web/js/ui_specs.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;

export function runV543Tests(test, MOCK_CTX) {
  test('V543-01 V5.4.3 全異動檔體積紅線、零BOM/Mojibake、GAS純BMP與零DOM DAG 守門', () => {
    const caps = [
      ['web/js/engine_pedigree.js', 30720],
      ['web/js/engine_dict.js', 20000],
      ['web/js/engine_graph.js', 28672],
      ['web/css/app.css', 30720],
      ['web/js/engine_params.js', 38912],
      ['web/js/engine_breeding.js', 38912],
      ['web/js/ui_specs.js', 38912],
      ['web/js/ui_encyclopedia.js', 38912],
      ['web/js/ui_ranch.js', 38912],
      ['web/js/ui_my_ranch.js', 38912],
      ['web/js/ui_schedule.js', 38912],
      ['web/js/api.js', 38912],
      ['web/sw.js', 38912],
      ['web/index.html', 38912],
      ['gas/01_API_Auth_Lock.js', 35840],
      ['gas/03_Sync_Repair_Menu.js', 35840],
      ['tests/golden_test.mjs', 45000],
      ['tests/golden_v540.mjs', 45000],
      ['tests/golden_v542.mjs', 45000],
      ['tests/golden_v543.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p} exceeds cap: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF'), `BOM found in ${p}`);
      assert.ok(!MOJI_RE.test(raw), `Mojibake found in ${p}`);
      if (p.startsWith('gas/')) {
        for (const ch of raw) assert.ok(ch.codePointAt(0) <= 0xFFFF, `4-byte char in ${p}`);
      }
    });
    const epSrc = fs.readFileSync('web/js/engine_params.js', 'utf8');
    assert.ok(!/document\.|window\./.test(epSrc) && !/^\s*import\s+/m.test(epSrc));
    const usSrc = fs.readFileSync('web/js/ui_specs.js', 'utf8');
    assert.ok(!/document\.|window\./.test(usSrc), 'ui_specs.js must be zero-DOM pure HTML builder');
  });

  test('V543-02 P0-1/P1-3 防跨代異性串台：_isFallback不二次反污染、拔軟回退與單候選短路、raw壓過錯位fallbackName', () => {
    assert.equal(isPlausibleParent({ birthYear: 1970, sex: '牡' }, 1930, '牡', false), false);
    assert.equal(isPlausibleParent({ birthYear: 1920, sex: '牝' }, 1930, '牡', false), false);
    assert.equal(isPlausibleParent({ birthYear: 1927, sex: '牡' }, 1930, '牡', false), true);
    assert.equal(isPlausibleParent({ birthYear: 1928, sex: '牡' }, 1930, '牡', false), false);
    assert.equal(isPlausibleParent({ birthYear: 1933, sex: '牡' }, 1930, '牡', true), true, 'isEstYear allows diff >= -3');
    assert.equal(isPlausibleParent({ birthYear: 1934, sex: '牡' }, 1930, '牡', true), false);

    const ctx = Object.assign({}, MOCK_CTX, {
      master: [
        { id: 9101, nameJp: 'Volta', birthYear: 1972, sex: '牝', sireRaw: 'リボー', ped2: ['セントサイモン', 'BadDam', 'リボー', 'BadDam2'] },
        { id: 9102, nameJp: 'Sun Worship', birthYear: 1985, sex: '牡', sireRaw: 'リボー', ped2: ['リボー', 'X', 'リボー', 'Y'] },
        { id: 9103, nameJp: '古馬テスト', birthYear: 1932, sex: '牡', sireRaw: 'Volta', damRaw: 'Sun Worship' },
        { id: 9104, nameJp: '古馬優先テスト', birthYear: 1932, sex: '牡', sireRaw: 'Volta1912', damRaw: '', ped2: ['WrongFallbackSire', 'M', '', ''] }
      ],
      ancestors: [
        { jp: '古馬テスト', en: 'OldTest', birthYear: 1932, sex: '牡', sireRaw: 'Volta', damRaw: 'Sun Worship' },
        { jp: 'Volta1912', en: 'Volta1912', birthYear: 1912, sex: '牡', sireRaw: 'Valens', damRaw: '' }
      ]
    });
    const g = buildGraphIndex(ctx, true);
    const p3 = g.resolvePed3(ctx.master[2]);
    assert.equal(p3.f.nameJp, 'Volta', 'Unresolvable sire must downgrade to raw Volta');
    assert.equal(p3.f._isFallback, true);
    assert.equal(p3.f.sireRaw, undefined, '_isFallback node must NEVER be re-enriched by 1972 Volta');
    assert.equal(p3.m.nameJp, 'Sun Worship');
    assert.equal(p3.m._isFallback, true);
    assert.equal(g.getSysOfHorse(p3.f), null, 'getSysOfHorse must NOT pull 1972 Ribot ST via _isFallback');

    const p3Pri = g.resolvePed3(ctx.master[3]);
    assert.equal(p3Pri.ff.nameJp, 'Valens', '03 dict raw sire (Valens) must beat outer ped2 WrongFallbackSire');
    assert.equal(p3Pri.ff._isFallback, true);

    // V5.4.3 熱修回歸 1 & 2：封殺父＋母全血脈防雪崩、無生年繼承下界、跨語雙向命中、外部祖先橋樑隔離與 isHorseBanned 精準判定
    const banCtx = Object.assign({}, MOCK_CTX, {
      scheduleParams: [
        ...MOCK_CTX.scheduleParams.filter((p) => p.key !== 'BANNED_HISTORICAL_HORSES'),
        { key: 'BANNED_HISTORICAL_HORSES', value: 'Mr. Prospector(1970)' }
      ],
      extAncestors: [
        { id: 'X901', nameJp: '外祖空年古馬', nameEn: '---', birthYear: 0, sex: '牝', sireRaw: '古馬', sources: ['外部祖先'] },
        { id: 'X902', nameJp: '外祖橋樑母', nameEn: 'BridgeMare', birthYear: 1978, sex: '牝', sireRaw: 'ミスタープロスペクター', sources: ['外部祖先'] },
        { id: 'X903', nameJp: '外祖空年子', birthYear: 0, sex: '牝', sireId: 9501, sources: ['外部祖先'] }
      ],
      master: [
        { id: 9501, nameJp: 'ミスタープロスペクター', nameEn: 'Mr. Prospector', birthYear: 1970, sex: '牡', subOutput: 10, tier: 'S', sources: ['海外馬'] },
        { id: 9502, nameJp: 'プロスペクター娘', nameEn: '---', birthYear: 1978, sex: '牝', sireRaw: 'Mr. Prospector', subOutput: 7, sources: ['日本馬'] },
        { id: 9503, nameJp: '同名古馬', nameEn: 'DupHorse', birthYear: 1920, sex: '牡', sireRaw: 'Nearco', subOutput: 5, sources: ['海外馬'] },
        { id: 9504, nameJp: '同名古馬', nameEn: 'DupHorse', birthYear: 1985, sex: '牡', damRaw: 'プロスペクター娘', subOutput: 8, sources: ['日本馬'] },
        { id: 9505, nameJp: '現代無關馬', birthYear: 2032, sex: '牡', sireRaw: 'Mr. Prospector', subOutput: 6, sources: ['日本馬'] },
        { id: 9506, nameJp: '外祖橋樑後代', birthYear: 1986, sex: '牝', damRaw: 'BridgeMare', subOutput: 7, sources: ['日本馬'] },
        { id: 9507, nameJp: 'StubSon', birthYear: 1979, sex: '牡', sireRaw: 'Mr. Prospector', retireBreedYear: 1995 }
      ]
    });
    const banR = buildBannedDescendantSet(banCtx);
    assert.ok(!banR.bannedKeys.has(''), 'Empty key must NEVER enter bannedKeys');
    assert.ok(!banR.bannedKeyMinYear.has(''), 'Empty key must NEVER enter bannedKeyMinYear');
    for (const [, v] of banR.bannedKeyMinYear) assert.ok(v > 1800, 'bannedKeyMinYear must NEVER store year <= 1800');
    assert.equal(banR.bannedKeyMinYear.get('外祖空年子'), 1973, 'Yearless banned extAncestor must inherit parentYear + 3');
    assert.equal(isHorseBanned(banCtx.master[0], banR), true, 'Root Mr. Prospector must be banned');
    assert.equal(isHorseBanned(banCtx.master[1], banR), true, 'Daughter must be banned');
    assert.equal(isHorseBanned(banCtx.master[2], banR), false, '1920 homonym must NOT be collaterally banned by 1985 descendant');
    assert.equal(isHorseBanned(banCtx.master[3], banR), true, '1985 maternal grandson must be banned');
    assert.equal(isHorseBanned(banCtx.master[4], banR), false, '2032 horse (>40yr gap) must NOT be falsely banned');
    assert.equal(isHorseBanned(banCtx.master[5], banR), true, 'Descendant via extAncestors bridge must be banned');
    assert.equal(banR.count, 4, 'Count must include only 4 playable master horses (exclude extAncestors & isRetireStub)');
    assert.equal(isHorseBanned({ id: 'RANCH_1', nameJp: '同名古馬', birthYear: 1985 }, banR), true);
    assert.equal(isHorseBanned({ id: 'RANCH_2', nameJp: '同名古馬', birthYear: 1920 }, banR), false);
    const enImp = previewBanImpact({ nameEn: 'Mr. Prospector', birthYear: 1970 }, banCtx);
    assert.equal(enImp.count, 4, 'previewBanImpact must support pure English horse without nameJp');
  });

  test('V543-03 P0-2 isFounderSelf 非空交叉自判（滅空字串誤判與純英文始祖漏判）＋ parentId 雙語核驗', () => {
    const ctx = Object.assign({}, MOCK_CTX, {
      systems: [
        ...MOCK_CTX.systems,
        { jp: 'プリンスキロ', key: 'Princequillo', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 2.1, blocked: false },
        { jp: '無英鍵系', key: '', kind: '子', parentJp: 'ナスルーラ', sysType: 'SP', status: '確立', worldPct: 1.0, blocked: false }
      ],
      master: [
        { id: 9201, nameJp: '無英鍵系', nameEn: '', birthYear: 1950, sex: '牡', sireRaw: 'ナスルーラ' },
        { id: 9202, nameJp: '無英鍵後代', nameEn: '', birthYear: 1960, sex: '牡', sireRaw: '無英鍵系' },
        { id: 9203, nameJp: '純英始祖子', birthYear: 1955, sex: '牡', sireRaw: 'Princequillo', damRaw: '' },
        { id: 9204, nameJp: '日本名別名父', nameEn: 'ValidAliasEn', birthYear: 1950, sex: '牡', sireRaw: 'ナスルーラ' },
        { id: 9205, nameJp: '錯位目標', nameEn: 'WrongTarget', birthYear: 1950, sex: '牡', sireRaw: 'リボー' }
      ]
    });
    const g = buildGraphIndex(ctx, true);
    const treeDesc = renderPedigreeTreeHtml({ nameJp: '孫馬', birthYear: 1970, sex: '牡', sireRaw: '無英鍵後代' }, ctx);
    assert.ok(!treeDesc.includes('始祖・無英鍵系</strong>') && !treeDesc.includes('無英鍵後代</strong></div><div class="ped-tags"><span class="badge b-sp" style="font-size:9.5px;padding:0 4px">SP</span><span class="badge b-rare-sys">零細</span><span class="badge b-gen" style="font-size:9.5px;padding:0 4px">始祖・無英鍵系</span>'), 'Descendant with empty nameEn must NOT falsely match empty sys.key');

    const treeEnFounder = renderPedigreeTreeHtml(ctx.master[2], ctx);
    assert.ok(treeEnFounder.includes('始祖・プリンスキロ'), 'Pure English fallback Princequillo must show founder badge');

    const hitByEn = g.lookupParent('ValidAliasEn', 1965, 9204, '牡');
    assert.equal(hitByEn?.id, 9204, 'parentId must accept match via hit.nameEn');
    const rejectMismatch = g.lookupParent('ValidAliasEn', 1965, 9205, '牡');
    assert.equal(rejectMismatch?.id, 9204, 'Mismatched parentId must be rejected and fall back to name search');

    // V5.4.3 熱修回歸 3 & 4：sireretire 殼馬精準隔離、1966 前古母馬零誤殺、雙語純英去重防空鍵
    const stubH = classifyMasterSource({ id: 9601, nameJp: 'Hurricane Sky', birthYear: 1991, sex: '牡', sireRaw: 'Star Watch', retireBreedYear: 1998, sources: ['sireretire'] });
    assert.equal(stubH.isRetireStub, true);
    assert.equal(stubH.sourceKey, 'RETIRE_STUB');
    assert.equal(stubH.region, '-');
    const stubPh = classifyMasterSource({ id: 9602, nameJp: 'PlaceholderStub', birthYear: 1992, sex: '牡', spGrade: '-', s7: '-,-,-,-,-,-,-', coat: '?', damRaw: '—' });
    assert.equal(stubPh.isRetireStub, true);
    const oldBrood = classifyMasterSource({ id: 9603, nameJp: '古母馬', birthYear: 1960, sex: '牝', sireRaw: 'Nearco' });
    assert.equal(oldBrood.isBroodmareOnly, true);
    assert.equal(oldBrood.isRetireStub, false, 'Pre-1966 untagged broodmare must remain BROOD, never stub');
    const normalH = classifyMasterSource({ id: 9604, nameJp: '正常馬', birthYear: 1990, sex: '牡', speed: 70, sources: ['日本馬'] });
    assert.equal(normalH.isRetireStub, false);
    assert.equal(typeof g.getAliasKeys, 'function', 'buildGraphIndex must export getAliasKeys');
    const dupBi = formatHorseName({ nameJp: 'Lochnager', nameEn: 'Lochnager' }, { langMode: 'bilingual', inPedigree: true }, ctx);
    assert.equal(dupBi.primary, 'Lochnager');
    assert.equal(dupBi.secondary, '', 'Bilingual pure-English name must NOT duplicate secondary');
    const symBi = formatHorseName({ nameJp: '---', nameEn: 'ValidEn' }, { langMode: 'bilingual', inPedigree: true }, ctx);
    assert.equal(symBi.secondary, 'ValidEn', 'Placeholder primary must NOT clear distinct secondary');
  });

  test('V543-04 P1-1 parseMasterS7 正序與佔位符白名單過濾 ＋ hasAnyHexValue 防空殼誤判', () => {
    const parsed = EP.parseMasterS7('S,A+,B,-,?,C+,G');
    assert.deepEqual(parsed, { shunpatsu: 'S', konjo: 'A+', power: 'B', junan: '', kenko: '', seishin: 'C+', kashikosa: 'G' });
    assert.equal(EP.normalizeTemper('-'), '');
    assert.equal(EP.normalizeTemper('?'), '');
    assert.equal(EP.normalizeRunningStyle('—'), '');
    assert.equal(EP.hasAnyHexValue({ spGrade: '-', shunpatsu: '-', s7: '-,-,-,-,-,-,-' }), false);
    assert.equal(EP.hasAnyHexValue({ speed: 0, s7: '' }), false);
    assert.equal(EP.hasAnyHexValue({ speed: 72 }), true);
    assert.equal(EP.hasAnyHexValue({ konjo: 'A+' }), true);
  });

  test('V543-05 P1-2 lookupMasterExact 嚴格容差<=1年 ＋ mergeHorseWithMaster SP=79 鎖S+防誤觸疾風/稲妻', () => {
    const ctx = Object.assign({}, MOCK_CTX, {
      master: [
        ...MOCK_CTX.master,
        { id: 9301, nameJp: '魔改測試父', birthYear: 1968, sex: '牡', coat: '黒鹿毛', speed: 68, s7: 'D,S,A,B,A,B,C', stamina: 72 },
        { id: 9302, nameJp: '魔改測試母', birthYear: 1968, sex: '牝', coat: '青毛', speed: 67, s7: 'D+,A+,A,B,A,B,C', stamina: 62 },
        { id: 9303, nameJp: '雙生同名馬', birthYear: 1960, sex: '牝', speed: 60 },
        { id: 9304, nameJp: '雙生同名馬', birthYear: 1980, sex: '牝', speed: 70 }
      ]
    });
    const g = buildGraphIndex(ctx, true);
    assert.equal(g.lookupMasterExact({ nameJp: '雙生同名馬', sex: '牝' }), null, 'Empty birthYear with multi candidates must return null');
    assert.equal(g.lookupMasterExact({ nameJp: '魔改測試父', birthYear: 1970, sex: '牡' }), null, 'Year diff > 1 must return null');
    assert.equal(g.lookupMasterExact({ nameJp: '魔改測試父', birthYear: 1969, sex: '牡' })?.id, 9301, 'Year diff <= 1 must match');

    // SP=79 且空白七角 -> 強制補 S+，不可混入主庫 D 導致 calcBreedingV51 誤觸真疾風(+12)
    const editSire = { nameJp: '魔改測試父', birthYear: 1968, sex: '牡', spGrade: '79', coat: '黒鹿毛' };
    const editDam = { nameJp: '魔改測試母', birthYear: 1968, sex: '牝', spGrade: '79', coat: '青毛' };
    const mergedEdit = EP.mergeHorseWithMaster(editSire, g.lookupMasterExact(editSire));
    assert.equal(mergedEdit.shunpatsu, 'S+');
    assert.equal(mergedEdit.konjo, 'S+');
    const rEdit = calcBreedingV51(editSire, editDam, { graph: g }, ctx);
    assert.equal(rEdit.shippuHit, null, 'SP=79 horse with blank hex7 must NEVER falsely trigger Shippu from master low grades');

    // 非魔改 01 空七角馬 -> 正常回退主庫並觸發真疾風 (+12)
    const rawSire = { nameJp: '魔改測試父', birthYear: 1968, sex: '牡' };
    const rawDam = { nameJp: '魔改測試母', birthYear: 1968, sex: '牝' };
    const rRaw = calcBreedingV51(rawSire, rawDam, { graph: g }, ctx);
    assert.ok(rRaw.shippuHit && rRaw.shippuHit.bonus === 12, 'Unedited ranch horse must fallback to master hex7 & coat');
  });

  test('V543-06 P2-2 6 階耐力距離推估前後端 100% 同源 ＋ UI 誠實標註 (耐力推估)', () => {
    assert.deepEqual(EP.estimateDistRangeFromStamina(85), { minDist: 2000, maxDist: 3400 });
    assert.deepEqual(EP.estimateDistRangeFromStamina(70), { minDist: 1800, maxDist: 3000 });
    assert.deepEqual(EP.estimateDistRangeFromStamina(60), { minDist: 1600, maxDist: 2600 });
    assert.deepEqual(EP.estimateDistRangeFromStamina(50), { minDist: 1400, maxDist: 2200 });
    assert.deepEqual(EP.estimateDistRangeFromStamina(40), { minDist: 1200, maxDist: 1800 });
    assert.deepEqual(EP.estimateDistRangeFromStamina(25), { minDist: 1000, maxDist: 1600 });
    assert.equal(EP.estimateDistRangeFromStamina(0), null);

    const mEst = EP.mergeHorseWithMaster({ nameJp: '耐力馬', stamina: 75 }, null);
    assert.equal(mEst._distEstimated, true);
    assert.equal(mEst.minDist, 1800);
    assert.equal(mEst.maxDist, 3000);
    assert.ok(renderHorseSpecsBarHtml(mEst).includes('1800-3000m') && renderHorseSpecsBarHtml(mEst).includes('(耐力推估)'));

    const g3 = fs.readFileSync('gas/03_Sync_Repair_Menu.js', 'utf8');
    EP.STAMINA_DIST_TIERS.forEach((t) => {
      assert.ok(g3.includes(`minSt: ${t.minSt}, minDist: ${t.minDist}, maxDist: ${t.maxDist}`), `GAS 03 stamina tier mismatch: ${JSON.stringify(t)}`);
    });
  });

  test('V543-07 GAS 01/03 驗證搬遷清乾淨、03移除軟回退與s7白名單補全', () => {
    const g1 = fs.readFileSync('gas/01_API_Auth_Lock.js', 'utf8');
    const g3 = fs.readFileSync('gas/03_Sync_Repair_Menu.js', 'utf8');
    assert.ok(g1.includes('function applyRanchValidations_') && g1.includes('function applyActiveHorseValidations_'));
    assert.ok(!g3.includes('function applyRanchValidations_') && !g3.includes('|| cands[0]'));
    assert.ok(g3.includes('parseMasterS7Gas_') && g3.includes('estimateDistFromStaminaGas_') && g3.includes('VAL_GRADES_.indexOf'));
  });

  test('V543-08 全站 V5.4.3 版號、SW/HTML 快取 ui_specs.js 與 engine_graph.js 向下相容契約', () => {
    const sw = fs.readFileSync('web/sw.js', 'utf8');
    const idx = fs.readFileSync('web/index.html', 'utf8');
    const api = fs.readFileSync('web/js/api.js', 'utf8');
    const eg = fs.readFileSync('web/js/engine_graph.js', 'utf8');
    const dp = fs.readFileSync('.github/workflows/deploy_pages.yml', 'utf8');
    assert.ok(/wp10-v5(43|50)-/.test(sw) && sw.includes('./js/ui_specs.js'));
    assert.ok(/V5\.(4\.3|5\.0)/.test(idx) && idx.includes('./js/ui_specs.js'));
    assert.ok(/V5\.(4\.3|5\.0)/.test(api) && /V5\.(4\.3|5\.0)/.test(dp) && /\b(84|94|102|110)-Group\b/.test(dp));
    assert.ok(eg.includes('renderHexStripHtml'), 'engine_graph.js must preserve renderHexStripHtml for backward compatibility');
  });

  test('V543-09 全站 4 頁統一能力塊 ＋ PS5 八角 SVG 雷達圖順時針 8 軸與空殼不渲染守門', () => {
    const expectedOrder = ['スピード', '勝負根性', 'パワー', '健康', '賢さ', '精神力', '柔軟性', '瞬発力'];
    assert.deepEqual(OCTAGON_AXES.map((a) => a.label), expectedOrder);
    assert.deepEqual(OCTAGON_AXES.map((a) => a.deg), [-90, -45, 0, 45, 90, 135, 180, 225]);

    assert.equal(gradeToOctTier('G'), 1);
    assert.equal(gradeToOctTier('S+'), 16);
    assert.equal(gradeToOctTier(''), 0);
    assert.equal(gradeToOctTier('-'), 0);
    assert.equal(spToOctTier(40), 1);
    assert.equal(spToOctTier(79), 16);
    assert.equal(spToOctTier('S+'), 16);
    assert.equal(spToOctTier('G'), 1);
    assert.ok(spToOctTier(62) > 7 && spToOctTier(62) < 10);

    // 空殼（如 09 幼駒）絕不渲染空雷達圖
    assert.equal(renderHorseOctagonHtml({ nameJp: '09空殼幼駒' }), '');

    const svg = renderHorseOctagonHtml({
      spGrade: '79', konjo: 'S+', power: 'A+', kenko: 'B',
      kashikosa: 'C', seishin: 'D', junan: 'E', shunpatsu: 'S'
    });
    assert.ok(svg.includes('<svg class="oct-svg"') && svg.includes('class="oct-data"') && svg.includes('#fbbf24') && svg.includes('#38bdf8'));
    const axisMatches = [...svg.matchAll(/data-axis="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(axisMatches, expectedOrder, 'SVG labels must strictly follow PS5 clockwise 8-axis order');

    const block = renderHorseCapabilityBlockHtml({
      spGrade: '77', s7: 'S,S+,A+,S,A,S+,A', turf: '◎', dirt: '×',
      minDist: 1600, maxDist: 2400, uniqueTrait: '[固]偉大な 大舞台'
    });
    assert.ok(block.includes('class="hc-cap-block"') && block.includes('<svg class="oct-svg"') && block.includes('[固]偉大な 大舞台'));

    // 4 頁統一匯入 ui_specs.js、單行呼叫 renderHorseCapabilityBlockHtml、展開鈕統一 🧬 血統
    const pages = ['web/js/ui_encyclopedia.js', 'web/js/ui_ranch.js', 'web/js/ui_my_ranch.js', 'web/js/ui_schedule.js'];
    pages.forEach((p) => {
      const src = fs.readFileSync(p, 'utf8');
      assert.ok(src.includes("from './ui_specs.js'"), `${p} must import ui_specs.js`);
      assert.ok(src.includes('renderHorseCapabilityBlockHtml('), `${p} must call renderHorseCapabilityBlockHtml`);
      assert.ok(src.includes('🧬 血統') && src.includes('▲ 收合'), `${p} must unify expand button text`);
      assert.ok(!src.includes('renderHexStripHtml('), `${p} must replace main-card renderHexStripHtml with octagon capability block`);
    });
    const enc = fs.readFileSync('web/js/ui_encyclopedia.js', 'utf8');
    assert.ok(!enc.includes('原始資料庫能力'), 'Encyclopedia expanded area must remove duplicate raw capability header');

    // V5.4.3 熱修回歸 5 & 6：百科/選妃防封殺置頂與殼馬隔離 ＋ 手機八角並排/按鈕同排/350px保護 CSS 守門
    assert.ok(enc.includes('showBanned: false') && enc.includes('isHorseBanned(') && enc.includes('!s.isRetireStub') && enc.includes('namesMatchAlias(') && enc.includes('E.showBanned = true'), 'ui_encyclopedia must hide banned by default, sink banned, isolate stubs & alias-unban');
    const rch = fs.readFileSync('web/js/ui_ranch.js', 'utf8');
    assert.ok(rch.includes('isHorseBanned(') && (rch.match(/isRetireStub/g) || []).length >= 3, 'ui_ranch must exclude isRetireStub in getSires/getDams/renderSireHits and use isHorseBanned');
    const css = fs.readFileSync('web/css/app.css', 'utf8');
    const m540 = css.match(/@media\s*\(max-width:\s*540px\)\s*\{([\s\S]*?)\n\}/);
    assert.ok(m540 && m540[1].includes('flex-direction: row') && m540[1].includes('.oct-svg { width: 124px; height: auto; }') && m540[1].includes('.hc-actions .btn.sm'), 'CSS <=540px must keep octagon side-by-side and compact action buttons');
    assert.ok(/@media\s*\(max-width:\s*350px\)[\s\S]*?flex-direction:\s*column/.test(css), 'CSS <=350px fallback must exist');
  });
}
