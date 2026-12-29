// WP10 2026 V5.6-P2B — 🔮 未來高仔出異種接班雷達＋百科輕濾網回歸測試 (V562B-01~08)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';
import * as EFS from '../web/js/engine_filter_sort.js';
import { buildOutcrossTop20Packet } from '../web/js/ui_ranch_army.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;

const MOCK_P2B = {
  preset: 'presetA', gameYear: 1972, editWindow: 'BEFORE_APR', langMode: 'ps5', editFlowMode: true,
  systems: [
    { jp:'ザテトラーク', key:'The Tetrarch', kind:'子', parentJp:'ヘロド', sysType:'SP', status:'確立', worldPct:0.6, blocked:false },
    { jp:'ヒンドスタン', key:'Hindostan', kind:'子', parentJp:'セントサイモン', sysType:'無', status:'確立', worldPct:1.7, blocked:false },
    { jp:'ライジングフレーム', key:'Rising Flame', kind:'子', parentJp:'ベンドア', sysType:'SP', status:'確立', worldPct:0.4, blocked:false },
    { jp:'ナスルーラ', key:'Nasrullah', kind:'親', parentJp:'', sysType:'SP', status:'確立', worldPct:13.2, blocked:false },
    { jp:'ターントゥ', key:'Turn-to', kind:'親', parentJp:'', sysType:'無', status:'確立', worldPct:3.0, blocked:false },
    { jp:'マンノウォー', key:"Man o' War", kind:'子', parentJp:'マッチェム', sysType:'SP', status:'確立', worldPct:0.8, blocked:false },
    { jp:'マッチェム', key:'Matchem', kind:'親', parentJp:'', sysType:'SP', status:'確立', worldPct:1.2, blocked:false },
    { jp:'トムフール', key:'Tom Fool', kind:'子', parentJp:'ファラリス', sysType:'無', status:'確立', worldPct:0.5, blocked:false },
    { jp:'ファイントップ', key:'Fine Top', kind:'子', parentJp:'ダンテ', sysType:'無', status:'確立', worldPct:0.6, blocked:false },
    { jp:'フェアウェイ', key:'Fairway', kind:'親', parentJp:'', sysType:'ST', status:'確立', worldPct:1.1, blocked:true }
  ],
  ancestors: [{ en:'Theft', jp:'セフト', birthYear:1932, sex:'牡', sireRaw:'ザテトラーク', root:'ザテトラーク' }], breedingParams: [],
  scheduleParams: [{ key:'ANCESTOR_FOUNDER_NAME', value:'トキノミノル' }],
  ranch: [
    { nameJp:'アキラディーゼル', birthYear:1969, sex:'牡', sireRaw:'トキノミノル', damRaw:'タイホープ', ped2:['セフト','D1','ヒンドスタン','D2'], ranchStatus:'在籍中', region:'JP', note:'[👑主力] [角:王牌]' },
    { nameJp:'アキラエルベス', birthYear:1969, sex:'牡', sireRaw:'トキノミノル', damRaw:'オールマイティ', ped2:['セフト','E1','ライジングフレーム','E2'], ranchStatus:'在籍中', region:'EU', note:'[角:獨苗]' },
    { nameJp:'アキラボイス', birthYear:1972, sex:'牡', sireRaw:'トキノミノル', damRaw:'ポスターガール', ped2:['セフト','V1','ナスルーラ','V2'], ranchStatus:'幼駒', region:'US', note:'[角:王牌]' },
    { nameJp:'アキラサファイヤ', birthYear:1971, sex:'牡', sireRaw:'トキノミノル', damRaw:'ファストターン', ped2:['セフト','S1','ターントゥ','S2'], ranchStatus:'幼駒', region:'JP', note:'[角:獨苗]' },
    { nameJp:'タメレット', birthYear:1962, sex:'牝', sireRaw:'トムフール', ranchStatus:'在籍中', region:'JP', subOutput:7 },
    { nameJp:'老母馬1954', birthYear:1954, sex:'牝', sireRaw:'トムフール', ranchStatus:'在籍中', region:'JP', subOutput:7 },
    { nameJp:'現役神母1969', birthYear:1969, sex:'牝', sireRaw:'トムフール', ranchStatus:'現役中', region:'JP', subOutput:9, editLocation:'競走馬Edit' },
    { nameJp:'留用幼駒1972', birthYear:1972, sex:'牝', sireRaw:'アローエクスプレス', ranchStatus:'幼駒', region:'JP', editLocation:'自家架空', spGrade:'A', shunpatsu:'S', konjo:'C', power:'A', junan:'S+', seishin:'S+', kashikosa:'S+', kenko:'S+', shun:7, ji:6, sho:6 },
    { nameJp:'淘汰幼駒ボア', birthYear:1972, sex:'牝', sireRaw:'アローエクスプレス', ranchStatus:'幼駒', region:'JP', editLocation:'自家架空', spGrade:'C', power:'F+', shunpatsu:'A', konjo:'B+', junan:'S+', seishin:'S+', kashikosa:'S+', kenko:'S+', shun:7, ji:6, sho:6 }
  ],
  master: [
    { id:7601, nameJp:'Relaunch', birthYear:1976, sex:'牡', sireRaw:'In Reality', damRaw:'Foggy Note', ped2:['マンノウォー','R1','R2','R3'], subOutput:7, shun:7, ji:6, sho:6, coat:'芦毛', sources:['海外馬'] },
    { id:7701, nameJp:'Known Fact', birthYear:1977, sex:'牡', sireRaw:'In Reality', damRaw:'タメレット', ped2:['マンノウォー','K1','トムフール','K2'], subOutput:8, shun:7, ji:7, sho:6, sources:['海外馬'] },
    { id:7801, nameJp:'FairwayST', birthYear:1978, sex:'牡', sireRaw:'フェアウェイ', damRaw:'M9', subOutput:9, sources:['海外馬'] }
  ],
  extAncestors: []
};

export function runV562bTests(test, ctxIn = MOCK_P2B) {
  test('V562B-01 P2B 4 檔體積紅線、總重寫<=120KB、零BOM/Moji 與 engine_filter_sort 零DOM', () => {
    const caps = [
      ['web/js/engine_filter_sort.js', 38912], ['web/js/ui_ranch_army.js', 38912],
      ['web/js/ui_encyclopedia.js', 38912], ['tests/golden_v562b.mjs', 45000]
    ];
    let tot = 0;
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size; tot += sz;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw), p);
    });
    assert.ok(tot <= 122880, `P2B total ${tot} > 122880`);
    const efs = fs.readFileSync('web/js/engine_filter_sort.js', 'utf8');
    assert.ok(!/document\.|window\./.test(efs));
  });

  test('V562B-02 修復 260 筆截斷 Bug：先依仔出/剛性/直仔數預排再切 260，1978 神種不被切掉', () => {
    const dummy = Array.from({ length: 300 }, (_, i) => ({ nameJp:`雜魚${i}`, birthYear:1970, sex:'牡', subOutput:3, shun:2, ji:2, sho:2 }));
    const gem = { nameJp:'Relaunch神種', birthYear:1978, sex:'牡', subOutput:9, shun:8, ji:8, sho:7, coat:'白毛' };
    const ranked = EFS.preRankOutcrossCandidates([...dummy, gem], { limit: 260, preferRareCoat: true }, ctxIn);
    assert.equal(ranked.length, 260);
    assert.equal(ranked[0].nameJp, 'Relaunch神種', 'Late-year high-kodashi stallion MUST rank #1 before slicing 260');
  });

  test('V562B-03 5 脈黃金異質親系包＋フェアウェイ非ST阻斷 ST＋排除我家飽和親系', () => {
    const g = buildGraphIndex(ctxIn, true);
    assert.equal(EFS.DEFAULT_GOLDEN_OUTCROSS_KEYS.length, 5);
    assert.equal(EFS.matchGoldenOutcrossLine(ctxIn.master[0], EFS.DEFAULT_GOLDEN_OUTCROSS_KEYS, g)?.key, 'MATCHEM');
    assert.equal(EFS.matchGoldenOutcrossLine(ctxIn.master[2], ['FAIRWAY'], g), null, 'ST Fairway must be blocked by nonStOnly');
    const sat = EFS.getCoreSaturatedParentLines(ctxIn, g);
    assert.equal(EFS.isHorseInSaturatedLines(ctxIn.ranch[0], sat.keys, g), true);
    assert.equal(EFS.isHorseInSaturatedLines(ctxIn.master[0], sat.keys, g), false, 'Matchem must NOT be marked saturated');
  });

  test('V562B-04 父脈通分家 (X/4) 客觀 3 代避撞檢查（Matchem 4/4、Nasrullah 避ボイス）', () => {
    const g = buildGraphIndex(ctxIn, true);
    const branches = EFS.resolveCoreBranchSires(ctxIn, g);
    assert.equal(branches.length, 4);
    const cMat = EFS.calcSireBranchCompatibility(ctxIn.master[0], branches, g);
    assert.equal(cMat.passCount, 4);
    assert.equal(cMat.label, '4/4');
    const cNas = EFS.calcSireBranchCompatibility({ nameJp:'ナスルーラ子', birthYear:1975, sex:'牡', sireRaw:'ナスルーラ' }, branches, g);
    assert.equal(cNas.passCount, 3, 'Nasrullah stallion should collide only with Akira Voice branch');
  });

  test('V562B-05 🎁 自家母馬免費自產反查（1977 Known Fact 命中在籍 タメレット → 1976/5）', () => {
    const hit = EFS.findOwnedDamSelfBreed(ctxIn.master[1], ctxIn.ranch, 1972);
    assert.ok(hit && hit.mare.nameJp === 'タメレット' && hit.breedYear === 1976);
    assert.ok(hit.label.includes('🎁自家母馬自產(1976/5 タメレット×In Reality)'));
    assert.equal(EFS.findOwnedDamSelfBreed(ctxIn.master[0], ctxIn.ranch, 1972), null);
  });

  test('V562B-06 時空對齊（1978種馬預估1982進種：排除28歲老母馬與淘汰ボア，納入現役1969與留用幼駒1972）', () => {
    assert.equal(EFS.isMareAliveAtSireStudYear(ctxIn.ranch[5], 1978, null, ctxIn), false, '1954 mare is 28yo in 1982 -> excluded');
    assert.equal(EFS.isMareAliveAtSireStudYear(ctxIn.ranch[6], 1978, null, ctxIn), true, '1969 active mare is 13yo in 1982 -> included');
    assert.equal(EFS.isMareAliveAtSireStudYear(ctxIn.ranch[7], 1978, null, ctxIn), true, '1972 kept foal is 10yo in 1982 -> included');
    assert.equal(EFS.isMareAliveAtSireStudYear(ctxIn.ranch[8], 1978, null, ctxIn), false, '1972 rejected foal (SP C) must be excluded');
  });

  test('V562B-07 Top 20 異種候選包 AI 輸出格式驗證', () => {
    const txt = buildOutcrossTop20Packet([{
      sire: ctxIn.master[1], _reg: 'US', _kd: 8, _fit3: 20, _offCnt: 12,
      _trait: { label: '現況SP➜確立⚡SP' }, _branch: { label: '4/4' },
      fitRatePct: 85, avgExplosion: 30.2, outcrossRatePct: 100,
      _golden: { key: 'MATCHEM' }, _selfBreed: { label: '🎁自家母馬自產(1976/5 タメレット×In Reality)' }, _coatRare: false
    }], { yMin: 1975, yMax: 1982, route: 'COM_RIDE', timeAlign: true }, ctxIn);
    assert.ok(txt.includes('Known Fact') && txt.includes('4/4') && txt.includes('🎁自家母馬自產'));
  });

  test('V562B-08 UI 契約守門：ui_ranch_army 保留 V551 並含雙路線/時空對齊/Top20；ui_encyclopedia 含輕濾網', () => {
    const arm = fs.readFileSync('web/js/ui_ranch_army.js', 'utf8');
    const enc = fs.readFileSync('web/js/ui_encyclopedia.js', 'utf8');
    assert.ok(arm.includes('evaluateArmySires(') && arm.includes('史實入種馬庫') && arm.includes('ST.armyMinKodashi ?? 7') && !arm.includes('ST.armyMinKodashi || 7'));
    assert.ok(arm.includes('COM_RIDE') && arm.includes('PS5_HIDDEN') && arm.includes('armTimeAlign') && arm.includes('armCopyTop20') && arm.includes('父脈通分家'));
    assert.ok(enc.includes('NEXT_WIN') && enc.includes('EXCL_SAT') && enc.includes('findOwnedDamSelfBreed(') && enc.includes('直仔'));
    assert.ok(enc.includes('showBanned: false') && enc.includes('enSourceChips') && enc.includes('renderCoatBadgesHtml'));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V5.6-P2B Golden Suite ===');
  runV562bTests((id, fn) => { fn(); n++; console.log(` [PASS] ${id}`); }, MOCK_P2B);
  console.log(`\nALL ${n} V5.6-P2B TESTS PASSED!`);
}
