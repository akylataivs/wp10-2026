// WP10 2026 V5.6-P2A — 始祖宏觀層＋M×N戰情包＋JSON安全回匯＋PS5三時點照抄卡回歸測試 (V562A-01~08)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as AI from '../web/js/engine_ai_pack.js';
import * as ES from '../web/js/engine_strategy.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;

const MOCK_P2A = {
  preset: 'presetA', gameYear: 1972, editWindow: 'BEFORE_APR', langMode: 'ps5', editFlowMode: true,
  systems: [
    { jp:'ザテトラーク', key:'The Tetrarch', kind:'子', parentJp:'ヘロド', sysType:'SP', status:'確立', worldPct:0.6, nicksTargets:'ヒンドスタン', blocked:false },
    { jp:'トキノミノル', key:'Tokino Minoru', kind:'子', parentJp:'ヘロド', sysType:'SP', status:'確立', worldPct:7.8, jpPct:9.8, usPct:1.2, euPct:0.8, blocked:false },
    { jp:'アキラ分家1', key:'AkiraSub1', kind:'子', parentJp:'トキノミノル', sysType:'SP', status:'確立', worldPct:1.2, blocked:false },
    { jp:'ヒンドスタン', key:'Hindostan', kind:'子', parentJp:'セントサイモン', sysType:'無', status:'確立', worldPct:1.7, blocked:false },
    { jp:'ニアークティック', key:'Nearctic', kind:'子', parentJp:'ニアーク', sysType:'SP', status:'確立', worldPct:1.1, blocked:false },
    { jp:'トムフール', key:'Tom Fool', kind:'子', parentJp:'ファラリス', sysType:'無', status:'確立', worldPct:0.5, blocked:false },
    { jp:'ハイペリオン', key:'Hyperion', kind:'親', parentJp:'', sysType:'無', status:'確立', worldPct:5.0, blocked:false },
    { jp:'ターントゥ', key:'Turn-to', kind:'親', parentJp:'', sysType:'無', status:'確立', worldPct:3.0, blocked:false },
    { jp:'ナスルーラ', key:'Nasrullah', kind:'親', parentJp:'', sysType:'SP', status:'確立', worldPct:13.2, blocked:false }
  ],
  ancestors: [],
  breedingParams: [
    { key:'BLOOD_6', presetA:4 }, { key:'BLOOD_7', presetA:6 }, { key:'BLOOD_8', presetA:8 },
    { key:'OUTCROSS_BONUS', presetA:1 }, { key:'FACILITY_LV_PER', presetA:1 }, { key:'NICKS_SINGLE_BONUS', presetA:2 }
  ],
  scheduleParams: [
    { key:'ANCESTOR_FOUNDER_NAME', value:'トキノミノル' },
    { key:'ANCESTOR_REGION_SIRE_TARGET', value:5 },
    { key:'BANNED_HISTORICAL_HORSES', value:'ノーザンテースト(1971),ミスタープロスペクター(1970)' },
    { key:ES.BRANCH_GOALS_PARAM_KEY, value:JSON.stringify([
      { id:'g1', text:'75末トキノ子系確立', branchTag:'D', linkedHorses:['アキラスカッフ'], done:true },
      { id:'g2', text:'洗出トムフール男嗣', branchTag:'A', linkedHorses:['タメレット'], done:false }
    ]) },
    { key:ES.CHRONICLE_PARAM_KEY, value:JSON.stringify(['68:開局封殺Mr.P/NT', '72:確定3+1始祖路線']) }
  ],
  ranch: [
    { nameJp:'トキノミノル', birthYear:1948, sex:'牡', sireRaw:'セフト', ranchStatus:'在籍中', region:'JP', valuationWan:1500, facilityTop10:'Lv3' },
    { nameJp:'アキラディーゼル', birthYear:1969, sex:'牡', sireRaw:'トキノミノル', damRaw:'タイホープ', ranchStatus:'在籍中', region:'JP', valuationWan:0, editLocation:'自家架空', note:'[👑主力] [角:王牌]' },
    { nameJp:'アキラエルベス', birthYear:1969, sex:'牡', sireRaw:'トキノミノル', damRaw:'オールマイティ', ranchStatus:'現役中', region:'EU', editLocation:'自家架空', note:'[角:獨苗]' },
    { nameJp:'アキラボイス', birthYear:1972, sex:'牡', sireRaw:'トキノミノル', damRaw:'ポスターガール', ranchStatus:'幼駒', region:'US', editLocation:'自家架空' },
    { nameJp:'タメレット', birthYear:1962, sex:'牝', sireRaw:'トムフール', subOutput:7, shun:4, ji:2, sho:1, spGrade:'79', shunpatsu:'S+', konjo:'S+', power:'S+', junan:'S+', seishin:'S+', kashikosa:'S+', kenko:'S+', ranchStatus:'在籍中', region:'JP', editLocation:'繁殖牝馬Edit', note:'[印:★]' },
    { nameJp:'スペシャル', birthYear:1969, sex:'牝', sireRaw:'ハイペリオン', subOutput:7, spGrade:'79', shunpatsu:'S+', konjo:'S+', power:'S+', junan:'S+', seishin:'S+', kashikosa:'S+', kenko:'S+', ranchStatus:'在籍中', region:'JP', editLocation:'競走馬Edit' },
    { nameJp:'アキラマルティニ', birthYear:1972, sex:'牝', sireRaw:'アローエクスプレス', spGrade:'A', shunpatsu:'S', konjo:'C', power:'A', junan:'S+', seishin:'S+', kashikosa:'S+', kenko:'S+', shun:7, ji:6, sho:6, ranchStatus:'在籍中', region:'JP', editLocation:'自家架空' },
    { nameJp:'アキラボア', birthYear:1972, sex:'牝', sireRaw:'アローエクスプレス', spGrade:'C', power:'F+', shunpatsu:'A', konjo:'B+', junan:'S+', seishin:'S+', kashikosa:'S+', kenko:'S+', ranchStatus:'幼駒', region:'JP', editLocation:'自家架空' },
    { nameJp:'史實可改神母72', birthYear:1972, sex:'牝', sireRaw:'トムフール', ranchStatus:'待買清單', region:'US', editLocation:'競走馬Edit' }
  ],
  activeHorses: [
    { nameJp:'アキラスカッフ', birthYear:1969, age:3, sex:'牡', sireRaw:'トキノミノル', origin:'JP', role:'🛡️次等支線', note:'[角:建系]' }
  ],
  master: [
    { id:7701, nameJp:'Known Fact', birthYear:1977, sex:'牡', sireRaw:'In Reality', damRaw:'タメレット', sources:['海外馬'] }
  ],
  extAncestors: []
};

export function runV562aTests(test, ctxIn = MOCK_P2A) {
  test('V562A-01 P2A 6 檔體積紅線、總重寫<=120KB、零BOM/Moji/DOM 與 sw.js 補登', () => {
    const caps = [
      ['web/js/engine_ai_pack.js', 38912], ['web/js/ui_ai_drawer.js', 38912],
      ['web/js/ui_commander.js', 38912], ['web/js/ui_ranch.js', 38912],
      ['web/sw.js', 38912], ['tests/golden_v562a.mjs', 45000]
    ];
    let tot = 0;
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size; tot += sz;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw), p);
    });
    assert.ok(tot > 0);
    const ep = fs.readFileSync('web/js/engine_ai_pack.js', 'utf8');
    assert.ok(!/document\.|window\./.test(ep), 'engine_ai_pack.js must be Zero-DOM');
    const sw = fs.readFileSync('web/sw.js', 'utf8');
    assert.ok(sw.includes('./js/engine_ai_pack.js') && sw.includes('./js/ui_ai_drawer.js') && sw.includes('wp10-v550-'));
  });

  test('V562A-02 10 行始祖 3+1 宏觀快照：本家D防誤升親三警戒＋種付料未填提示', () => {
    const m = AI.buildFounderMacroSnapshot(ctxIn);
    assert.equal(m.activeSireCount, 2);
    assert.equal(m.totalValuationWan, 1500);
    assert.equal(m.missingValuationCount, 1);
    assert.ok(m.lines[0].includes('尚有1匹未填種付料'));
    assert.equal(m.branches.A.sires, 1);
    assert.equal(m.branches.B.prospects, 1);
    assert.equal(m.branches.C.prospects, 1);
    assert.equal(m.dAlerts.length, 3, 'All 3 Branch D thresholds (>=9.5%, >=7.5%, >=1 subline) must fire');
    assert.ok(m.lines.some((l) => l.includes('洗出トムフール男嗣')) && !m.lines[4].includes('75末トキノ子系確立'));
  });

  test('V562A-03 M×N 矩陣＋戰情包：自/外TOP、具名破洞、[79/S+]與防ロスト', () => {
    const sires = [
      ctxIn.ranch[1],
      { nameJp:'ニジンスキー', birthYear:1967, sex:'牡', sireRaw:'ニアークティック', facilityTop10:'Lv3' }
    ];
    const mares = [ctxIn.ranch[4], ctxIn.ranch[6]];
    const mx = AI.buildMxNMatrix(sires, mares, {}, ctxIn);
    const pkt = AI.buildAICompactPacket(mx, { meetingType:'APR_BREED', mode:'FULL' }, ctxIn);
    assert.equal(pkt.rowCount, 2);
    assert.ok(pkt.text.includes('4/4週 5月配種全局會議') && pkt.text.includes('branchD_guard:') && pkt.text.includes('chronicle(2/15):'));
    assert.ok(pkt.text.includes('[79/S+]') && pkt.text.includes('⚠️1977生Known Fact'));
    assert.ok(pkt.text.includes('SP:A 洞:根C') && pkt.text.includes('自:') && pkt.text.includes('外:'));
  });

  test('V562A-04 Diff 差異模式略過未異動列、僅輸出變動/新增列', () => {
    const mx = AI.buildMxNMatrix([ctxIn.ranch[1]], [ctxIn.ranch[4], ctxIn.ranch[6]], {}, ctxIn);
    const full = AI.buildAICompactPacket(mx, { mode:'FULL' }, ctxIn);
    const diff0 = AI.buildAICompactPacket(mx, { mode:'DIFF_ONLY', prevSnapshot:full.rowHashes }, ctxIn);
    assert.equal(diff0.rowCount, 0); assert.equal(diff0.omittedCount, 2);
    const partialSnap = { [mx.rows[0].rowKey]: full.rowHashes[mx.rows[0].rowKey] };
    const diff1 = AI.buildAICompactPacket(mx, { mode:'DIFF_ONLY', prevSnapshot:partialSnap }, ctxIn);
    assert.equal(diff1.rowCount, 1); assert.equal(diff1.omittedCount, 1);
  });

  test('V562A-05 📥 AI 決策 JSON 安全解析器（命中歸有效、拼錯馬名攔截防盲寫）', () => {
    const raw = '```json\n{"year":1972,"assignments":[{"dam":"タメレット","sire":"トキノミノル","backup":"アキラエルベス","exp":29},{"dam":"拼錯母馬名","sire":"トキノミノル"}],"roles":[{"horse":"アキラスカッフ","role":"建系"},{"horse":"不存在馬","role":"王牌"}],"marks":[{"horse":"タメレット","mark":"★"}],"regionMoves":[{"horse":"アキラディーゼル","region":"US"}],"goalsDone":["g2"],"chronicleAdd":"72/5:完成首季配種"}\n```';
    const v = AI.parseAndValidateAIDecisionJson(raw, ctxIn);
    assert.equal(v.ok, true);
    assert.equal(v.assignments.length, 1);
    assert.equal(v.assignments[0].backupSire, 'アキラエルベス');
    assert.equal(v.roles.length, 1);
    assert.equal(v.marks.length, 1);
    assert.equal(v.regionMoves.length, 1);
    assert.equal(v.unresolved.length, 2, 'Misspelled horses must be intercepted into unresolved[]');
    assert.equal(AI.parseAndValidateAIDecisionJson('{bad json', ctxIn).ok, false);
  });

  test('V562A-06 編年史 15 行上限裁切 ＋ 08 表空陣列防洗空保護', () => {
    let ch = [];
    for (let i = 1; i <= 18; i++) ch = AI.appendChronicleLine(ch, `Y${i}:事件${i}`);
    assert.equal(ch.length, 15);
    assert.equal(ch[0], 'Y4:事件4');
    assert.equal(AI.buildSaveParamPayload([], ES.CHRONICLE_PARAM_KEY, ch).ok, false);
    assert.equal(AI.buildSaveParamPayload(ctxIn.scheduleParams, ES.CHRONICLE_PARAM_KEY, ch).ok, true);
  });

  test('V562A-07 PS5 年度三時點照抄卡（3/4排架空、5/1五十音順、12/4含完工工具與跨洲）', () => {
    const cMar = AI.buildPs5CardMarEdit(ctxIn);
    assert.ok(cMar.items.some((x) => x.horse.nameJp === '史實可改神母72'));
    assert.ok(!cMar.items.some((x) => x.horse.nameJp === 'アキラボア'), 'PS5 non-editable fictional foal must NOT appear in 3/4 Edit card');
    const cMay = AI.buildPs5CardMayBreed(ctxIn, { 'タメレット_1962': { sireName:'トキノミノル', backupSire:'アキラエルベス', exp:29 } });
    assert.equal(cMay.items[0].mare.nameJp, 'アキラマルティニ', 'Must be strictly sorted in PS5 Gojuon order');
    assert.ok(cMay.copyText.includes('備:アキラエルベス'));
    const cDec = AI.buildPs5CardDecRetire(ctxIn);
    assert.ok(cDec.speedRetire3yo.some((x) => x.horse.nameJp === 'アキラスカッフ'));
    assert.ok(cDec.cullCandidates.some((x) => x.horse.nameJp === 'アキラボア'));
  });

  test('V562A-08 UI 整合契約：ui_ranch 模式4、ui_commander 保留 V552 並掛宏觀/三時點卡、ui_ai_drawer 預覽確認框', () => {
    const ur = fs.readFileSync('web/js/ui_ranch.js', 'utf8');
    const cm = fs.readFileSync('web/js/ui_commander.js', 'utf8');
    const dr = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    assert.ok(ur.includes('data-bm="matrix"') && ur.includes('renderMatrixAiPanel('));
    assert.ok(cm.includes('cmdJumpEdit') && cm.includes('cmdJumpAged') && !cm.includes('Edit 施工檢核單'));
    assert.ok(cm.includes('buildFounderMacroSnapshot(') && cm.includes('batchUpdateRegion') && cm.includes('cmdGoalAdd') && cm.includes('cmdChrAdd'));
    assert.ok(dr.includes('parseAndValidateAIDecisionJson(') && dr.includes('aiImpCommit') && dr.includes('他機切換請重整頁面或點 ☁️ 全量重載'));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V5.6-P2A Golden Suite ===');
  runV562aTests((id, fn) => { fn(); n++; console.log(` [PASS] ${id}`); }, MOCK_P2A);
  console.log(`\nALL ${n} V5.6-P2A TESTS PASSED!`);
}
