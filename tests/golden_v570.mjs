// WP10 2026 V5.7 — 🧪 零誤差 F1 一代洗血沙盤 ＆ 🎯 單季 5 月衝突排程初稿回歸測試 (V570-01~08)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';
import * as W from '../web/js/engine_washout.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;

const MOCK_V57 = {
  preset: 'presetA', gameYear: 1972, langMode: 'ps5', editFlowMode: true,
  systems: [
    { jp:'ザテトラーク', key:'The Tetrarch', kind:'子', parentJp:'ヘロド', sysType:'SP', status:'確立', worldPct:0.6, nicksTargets:'ヒンドスタン,ニアークティック', blocked:false },
    { jp:'ヒンドスタン', key:'Hindostan', kind:'子', parentJp:'セントサイモン', sysType:'無', status:'確立', worldPct:1.7, nicksTargets:'ニアークティック', blocked:false },
    { jp:'ライジングフレーム', key:'Rising Flame', kind:'子', parentJp:'ベンドア', sysType:'SP', status:'確立', worldPct:0.4, nicksTargets:'ニアークティック', blocked:false },
    { jp:'ターントゥ', key:'Turn-to', kind:'親', parentJp:'', sysType:'無', status:'確立', worldPct:3.0, nicksTargets:'ニアークティック', blocked:false },
    { jp:'ナスルーラ', key:'Nasrullah', kind:'親', parentJp:'', sysType:'SP', status:'確立', worldPct:13.2, nicksTargets:'ニアークティック', blocked:false },
    { jp:'ネヴァーセイダイ', key:'Never Say Die', kind:'子', parentJp:'ナスルーラ', sysType:'SP', status:'確立', worldPct:1.2, blocked:false },
    { jp:'ニアークティック', key:'Nearctic', kind:'子', parentJp:'ニアーク', sysType:'SP', status:'確立', worldPct:1.0, blocked:false },
    { jp:'カーレッド', key:'Khaled', kind:'子', parentJp:'ハイペリオン', sysType:'無', status:'確立', worldPct:0.8, blocked:false },
    { jp:'トムフール', key:'Tom Fool', kind:'子', parentJp:'ファラリス', sysType:'無', status:'確立', worldPct:0.5, blocked:false },
    { jp:'プリンスキロ', key:'Princequillo', kind:'親', parentJp:'', sysType:'無', status:'確立', worldPct:2.0, blocked:false }
  ],
  ancestors: [{ en:'Theft', jp:'セフト', birthYear:1932, sex:'牡', sireRaw:'ザテトラーク', root:'ザテトラーク' }],
  breedingParams: [
    { key:'BLOOD_6', presetA:4 }, { key:'BLOOD_7', presetA:6 }, { key:'BLOOD_8', presetA:8 },
    { key:'OUTCROSS_BONUS', presetA:1 }, { key:'FACILITY_LV_PER', presetA:1 },
    { key:'NICKS_SINGLE_BONUS', presetA:2 }, { key:'DAMS_SIRE_GOOD', presetA:2 },
    { key:'SP_SUBL_LV1', presetA:1 }, { key:'SP_SUBL_LV2', presetA:3 }, { key:'TRIPLE_CROWN', presetA:4 }
  ],
  scheduleParams: [{ key:'ANCESTOR_FOUNDER_NAME', value:'トキノミノル' }],
  ranch: [], master: [], extAncestors: []
};

const BRANCHES = [
  { label:'デ', sire:{ nameJp:'アキラディーゼル', birthYear:1969, sex:'牡', sireRaw:'トキノミノル', damRaw:'タイホープ', ped2:['セフト','D1','ヒンドスタン','D2'], ped3:['ZA','ZB','ZC','ZD','H1','H2','H3','H4'], hasTripleCrown:true } },
  { label:'サ', sire:{ nameJp:'アキラサファイヤ', birthYear:1971, sex:'牡', sireRaw:'トキノミノル', damRaw:'ファストターン', ped2:['セフト','S1','ターントゥ','S2'], ped3:['ZA','ZB','ZC','ZD','T1','T2','T3','T4'], hasTripleCrown:true } },
  { label:'ボ', sire:{ nameJp:'アキラボイス', birthYear:1972, sex:'牡', sireRaw:'トキノミノル', damRaw:'ポスターガール', ped2:['セフト','V1','ナスルーラ','V2'], ped3:['ZA','ZB','ZC','ZD','N1','N2','N3','N4'], hasTripleCrown:true } },
  { label:'エ', sire:{ nameJp:'アキラエルベス', birthYear:1969, sex:'牡', sireRaw:'トキノミノル', damRaw:'オールマイティ', ped2:['セフト','E1','ライジングフレーム','E2'], ped3:['ZA','ZB','ZC','ZD','R1','R2','R3','R4'], hasTripleCrown:true } }
];

const NIJINSKY = { nameJp:'ニジンスキー', birthYear:1967, sex:'牡', sireRaw:'ニアークティック', damRaw:'Flaming Page', ped2:['NIJ_FF','NIJ_FM','NIJ_MF','NIJ_MM'], subOutput:9, shun:8, ji:7, sho:6, coat:'鹿毛', factorsRaw:'スピ' };
const HALO = { nameJp:'ヘイロー', birthYear:1969, sex:'牡', sireRaw:'ターントゥ', damRaw:'Cosmah', ped2:['HAL_FF','HAL_FM','HAL_MF','HAL_MM'], subOutput:9, coat:'黒鹿毛' };
const AMAZON = { nameJp:'アマゾンウォリアー', birthYear:1960, sex:'牝', sireRaw:'カーレッド', damRaw:'AM_M', ped2:['KH_F','KH_M','AM_MF','AM_MM'], ped3:['K1','K2','K3','K4','プリンスキロ','A6','トムフール','A8'], subOutput:9, coat:'鹿毛', femaleFamily:'サンタストラ' };
const TOMEI = { nameJp:'トウメイ', birthYear:1966, sex:'牝', sireRaw:'ネヴァーセイダイ', damRaw:'TM_M', ped2:['ナスルーラ','NSD_M','TM_MF','TM_MM'], ped3:['NS1','NS2','NS3','NS4','T5','T6','トムフール','T8'], subOutput:7, coat:'鹿毛' };

export function runV570Tests(test, ctxIn = MOCK_V57) {
  test('V570-01 V5.7 5 檔體積紅線、總重寫<=120KB、零BOM/Moji/DOM 與零動 ui_ranch_modal.js', () => {
    const caps = [
      ['web/js/engine_washout.js', 38912], ['web/js/ui_washout_modal.js', 38912],
      ['web/js/ui_ai_drawer.js', 38912], ['web/sw.js', 38912], ['tests/golden_v570.mjs', 45000]
    ];
    let tot = 0;
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size; tot += sz;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw), p);
    });
    assert.ok(tot <= 122880, `V5.7 total ${tot} > 122880`);
    const ew = fs.readFileSync('web/js/engine_washout.js', 'utf8');
    assert.ok(!/document\.|window\./.test(ew), 'engine_washout.js must be Zero-DOM');
    const rm = fs.readFileSync('web/js/ui_ranch_modal.js', 'utf8');
    assert.ok(!rm.includes('engine_washout') && !rm.includes('ui_washout_modal'), 'Red-line ui_ranch_modal.js MUST NOT be touched');
    const sw = fs.readFileSync('web/sw.js', 'utf8');
    assert.ok(sw.includes('./js/engine_washout.js') && sw.includes('./js/ui_washout_modal.js') && sw.includes('wp10-v550-'));
  });

  test('V570-02 Nijinsky×アマゾンウォリアー 四線全通(4/4) vs Nijinsky×トウメイ 三線避ボイス(3/4撞Nasrullah)', () => {
    const g = buildGraphIndex(ctxIn, true);
    const rAmz = W.simulateWashoutDaughter(NIJINSKY, AMAZON, BRANCHES, { graph:g, assumeExtGreatSire:true, simExtEstablish:false }, ctxIn);
    assert.equal(rAmz.outcrossCount, 4, 'Nijinsky x Amazon daughter must clear all 4 branches (4/4)');
    assert.equal(rAmz.allPass, true);
    assert.equal(rAmz.branchResults[0].activeRes.shippuHit, null, 'Virtual daughter must NEVER trigger Shippu/Inazuma');

    const rTom = W.simulateWashoutDaughter(NIJINSKY, TOMEI, BRANCHES, { graph:g, assumeExtGreatSire:true, simExtEstablish:false }, ctxIn);
    assert.equal(rTom.outcrossCount, 3, 'Nijinsky x Tomei daughter must clear 3/4 and collide with Voice on Nasrullah');
    const voiceRes = rTom.branchResults.find((b) => b.label === 'ボ');
    assert.equal(voiceRes.isOutcross, false);
    assert.ok(voiceRes.collided.some((c) => c.includes('ナスルーラ')));
  });

  test('V570-03 雙獨立開關拆解：外父大種母父◎(+4) 與 外父獨立立系(Halo轉SP) 精準獨立生效', () => {
    const g = buildGraphIndex(ctxIn, true);
    // Nijinsky already in established Nearctic: assumeExtGreatSire=false (母父○ +2) vs true (母父◎ +4 + 活力源化 +1)
    const rOff = W.simulateWashoutDaughter(NIJINSKY, AMAZON, [BRANCHES[0]], { graph:g, assumeExtGreatSire:false, simExtEstablish:false }, ctxIn);
    const rGreat = W.simulateWashoutDaughter(NIJINSKY, AMAZON, [BRANCHES[0]], { graph:g, assumeExtGreatSire:true, simExtEstablish:false }, ctxIn);
    assert.ok(rGreat.branchResults[0].nowExplosion - rOff.branchResults[0].nowExplosion >= 2, 'assumeExtGreatSire must upgrade 母父○->母父◎ (+2+)');
    assert.ok(rGreat.branchResults[0].resNow.breakdown.some((b) => b.includes('母父◎')));

    // Halo (Turn-to 無 -> SP on establish): simExtEstablish=true must gain SP昇華 on SP branch sire (Elves)
    const rHalo = W.simulateWashoutDaughter(HALO, AMAZON, [BRANCHES[3]], { graph:g, assumeExtGreatSire:true, simExtEstablish:true }, ctxIn);
    assert.ok(rHalo.branchResults[0].resEst.breakdown.some((b) => b.includes('SP昇華')), 'Halo establishing as SP must unlock SP昇華');
    assert.ok(rHalo.branchResults[0].deltaEstablish > 0);
  });

  test('V570-04 虛擬女兒三冠開關 (+4) 與 4 階 Nicks 精確傳遞 dPed.g3Objs[6]', () => {
    const g = buildGraphIndex(ctxIn, true);
    const rNo3 = W.simulateWashoutDaughter(NIJINSKY, AMAZON, [BRANCHES[0]], { graph:g, simDaughterTripleCrown:false }, ctxIn);
    const r3C = W.simulateWashoutDaughter(NIJINSKY, AMAZON, [BRANCHES[0]], { graph:g, simDaughterTripleCrown:true }, ctxIn);
    assert.equal(r3C.branchResults[0].activeExplosion - rNo3.branchResults[0].activeExplosion, 4, 'Daughter triple crown must add exact +4');
    const built = W.buildVirtualDaughter(NIJINSKY, AMAZON, { graph:g }, ctxIn);
    assert.equal(built.gProxy.resolveDamGen4Sire(built.vdPed)?.nameJp, 'トムフール', 'Dam Gen-4 sire must resolve exact mare dPed.g3Objs[6]');
  });

  test('V570-05 批次洗血掃描排序與 AI 封包格式化', () => {
    const g = buildGraphIndex(ctxIn, true);
    const list = W.scanWashoutCandidates(NIJINSKY, [TOMEI, AMAZON], BRANCHES, { graph:g }, ctxIn);
    assert.equal(list[0].mare.nameJp, 'アマゾンウォリアー', '4/4 Amazon must outrank 3/4 Tomei');
    const txt = W.formatWashoutPacketForAI(list, {}, ctxIn);
    assert.ok(txt.includes('F1 一代洗血沙盤') && txt.includes('4/4全通👑') && txt.includes('❌'));
  });

  test('V570-06 SPFA 單季 5 月排程解算器：最大化總爆發、嚴守上限/保底配額並附第 2 備胎', () => {
    const g = buildGraphIndex(ctxIn, true);
    const mA = Object.assign({}, AMAZON, { nameJp:'母馬A', birthYear:1962, ranchStatus:'在籍中' });
    const mB = Object.assign({}, TOMEI, { nameJp:'母馬B', birthYear:1963, ranchStatus:'在籍中' });
    const mC = { nameJp:'母馬C', birthYear:1956, sex:'牝', sireRaw:'トムフール', subOutput:9, ranchStatus:'在籍中' };
    const cfg = [
      { sire: BRANCHES[0].sire, maxQuota: 1, minQuota: 0 },
      { sire: BRANCHES[1].sire, maxQuota: 2, minQuota: 1 },
      { sire: NIJINSKY, maxQuota: 2, minQuota: 0 }
    ];
    const sol = W.solveMayBreedingSchedule(cfg, [mA, mB, mC], {}, { graph:g }, ctxIn);
    assert.equal(sol.assignments.length, 3);
    assert.equal(sol.unassigned.length, 0);
    const s0 = sol.sireSummary.find((x) => x.name === 'アキラディーゼル');
    const s1 = sol.sireSummary.find((x) => x.name === 'アキラサファイヤ');
    assert.ok(s0.total <= 1, 'maxQuota=1 must be strictly respected');
    assert.ok(s1.total >= 1, 'minQuota=1 must be guaranteed');
    assert.ok(sol.assignments.every((a) => Boolean(a.backupSire)), 'Each solved mare with multiple options must include backupSire');
  });

  test('V570-07 手動 🔒 鎖定配對即時保留並扣除公馬容量後重算其餘母馬', () => {
    const g = buildGraphIndex(ctxIn, true);
    const m1 = Object.assign({}, AMAZON, { nameJp:'鎖定母', birthYear:1962, ranchStatus:'在籍中' });
    const m2 = Object.assign({}, TOMEI, { nameJp:'自由母', birthYear:1963, ranchStatus:'在籍中' });
    const cfg = [
      { sire: BRANCHES[0].sire, maxQuota: 1, minQuota: 0 },
      { sire: BRANCHES[3].sire, maxQuota: 2, minQuota: 0 }
    ];
    const lockedMap = { '鎖定母_1962': { sireName:'アキラディーゼル', damName:'鎖定母', exp:30 } };
    const sol = W.solveMayBreedingSchedule(cfg, [m1, m2], lockedMap, { graph:g }, ctxIn);
    assert.equal(sol.lockedAssignments.length, 1);
    assert.equal(sol.solvedAssignments.length, 1);
    assert.equal(sol.solvedAssignments[0].sireName, 'アキラエルベス', 'Diesel quota (1) consumed by lock, so free mare must go to Elves');
  });

  test('V570-08 UI 掛載契約：入口掛於綠燈檔 ui_ai_drawer.js、獨立 ui_washout_modal.js', () => {
    const dr = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    const wm = fs.readFileSync('web/js/ui_washout_modal.js', 'utf8');
    assert.ok(dr.includes('openWashoutSandboxModal') && dr.includes('mxOpenWashout') && dr.includes('mxOpenSolver'));
    assert.ok(wm.includes('simulateWashoutDaughter(') && wm.includes('solveMayBreedingSchedule(') && wm.includes('saveBreedAssignYear('));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V5.7 Golden Suite ===');
  runV570Tests((id, fn) => { fn(); n++; console.log(` [PASS] ${id}`); }, MOCK_V57);
  console.log(`\nALL ${n} V5.7 TESTS PASSED!`);
}
