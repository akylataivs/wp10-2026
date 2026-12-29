// WP10 2026 V5.6-P1A — 回歸測試 (V560-01~08，18 實馬鎖死) | node tests/golden_v560.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as EP from '../web/js/engine_params.js';
import { buildGraphIndex } from '../web/js/engine_pedigree.js';
import { calcBreedingV51 } from '../web/js/engine_breeding.js';
import { formatAgeBadgeText, calcBroodmareRetireCountdown, setMarkTagInNote, getMarkFromNote } from '../web/js/engine_filter_sort.js';
import * as ES from '../web/js/engine_strategy.js';
import { renderHorseSpecsBarHtml, renderHorseCapabilityBlockHtml, renderStrippedShippuHtml, renderRoleBadgeHtml } from '../web/js/ui_specs.js';
const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const mkH = (n,sx,sp,s,f,x={})=>{ const [a,b,c,d,e,p,k]=s.split(','); return Object.assign({ editLocation:'自家架空', nameJp:n, sex:sx, spGrade:sp, shunpatsu:a, konjo:b, junan:c, seishin:d, kashikosa:e, power:p, kenko:k, shun:f[0], ji:f[1], sho:f[2] }, x); };
const BASE = {
 preset:'presetA', gameYear:1972, langMode:'ps5', editFlowMode:true, ranch:[], master:[], extAncestors:[],
 systems:[
  ['ザテトラーク','The Tetrarch','子','ヘロド','SP',0.6,'ヒンドスタン,ターントゥ'],['ヒンドスタン','Hindostan','子','セントサイモン','無',1.7,'ナスルーラ'],
  ['セントサイモン','St. Simon','世','','無',15.4,''],['ナスルーラ','Nasrullah','親','','SP',13.2,''],
  ['ターントゥ','Turn-to','親','','無',3.0,''],['トムフール','Tom Fool','子','ファラリス','無',0.5,''],
  ['プリンスキロ','Princequillo','親','','無',2.0,''],['ハイペリオン','Hyperion','親','','無',5.0,''],['グレイソヴリン','Grey Sovereign','親','','無',3.0,'']
 ].map(([jp,key,kind,parentJp,sysType,worldPct,nicksTargets])=>({ jp,key,kind,parentJp,sysType,status:'確立',worldPct,nicksTargets,blocked:false })),
 ancestors:[{ en:'Sir Gaylord', jp:'サーゲイロード', birthYear:1959, sex:'牡', sireRaw:'Turn-to', damRaw:'Somethingroyal', root:'ターントゥ', shiftWarn:'🔴 1976年末自動確立轉 ST' }],
 breedingParams:[['BLOOD_6',4],['BLOOD_7',6],['BLOOD_8',8],['OUTCROSS_BONUS',1],['FACILITY_LV_PER',1],['NICKS_SINGLE_BONUS',2],['DAMS_SIRE_GOOD',2],['SP_SUBL_LV1',1],['SP_SUBL_LV2',3]].map(([key,presetA])=>({ key,presetA })),
 scheduleParams:[{ key:'ANCESTOR_FOUNDER_NAME', value:'トキノミノル' },{ key:'BANNED_HISTORICAL_HORSES', value:'ノーザンテースト(1971)' }]
};
export function runV560Tests(test, MOCK = BASE) {
 test('V560-01 體積紅線、總重寫<=120KB、零BOM/Moji/DOM/DAG', () => {
  const caps=[['web/js/engine_strategy.js',38912],['web/js/engine_breeding.js',38912],['web/js/engine_filter_sort.js',38912],['web/js/ui_specs.js',38912],['web/css/app.css',30720],['tests/golden_v560.mjs',45000]];
  let tot=0;
  caps.forEach(([p,c])=>{ const sz=fs.statSync(p).size; tot+=sz; assert.ok(sz<=c,`${p}:${sz}>${c}`); const r=fs.readFileSync(p,'utf8'); assert.ok(!r.startsWith('\uFEFF')&&!MOJI_RE.test(r),p); });
  assert.ok(tot<=122880,`Total ${tot}>122880`);
  const es=fs.readFileSync('web/js/engine_strategy.js','utf8'), us=fs.readFileSync('web/js/ui_specs.js','utf8');
  assert.ok(!/document\.|window\./.test(es)&&!/document\.|window\./.test(us));
  assert.ok(!es.includes('engine_graph.js')&&!es.includes('engine_breeding.js')&&!es.includes('engine_filter_sort.js'));
 });
 test('V560-02 三段齊平口徑：ディーゼル(0) vs アロー(10傑+6)', () => {
  const ctx=Object.assign({},MOCK,{ editFlowMode:false }), g=buildGraphIndex(ctx,true);
  const d={ nameJp:'アキラディーゼル', birthYear:1969, sex:'牡', sireRaw:'セフト', editLocation:'自家架空', facilityTop10:'' };
  const a={ nameJp:'アローエクスプレス', birthYear:1967, sex:'牡', sireRaw:'グレイソヴリン', editLocation:'史實無改', facilityTop10:'10傑Lv3(+6)' };
  const m={ nameJp:'基準母馬', birthYear:1965, sex:'牝', sireRaw:'トムフール', editLocation:'史實無改' };
  assert.equal(calcBreedingV51(d,m,{ graph:g, facilityMode:'CURRENT' },ctx).facilityBonus,0);
  assert.equal(calcBreedingV51(a,m,{ graph:g, facilityMode:'CURRENT' },ctx).facilityBonus,6);
  const d3=calcBreedingV51(d,m,{ graph:g },ctx), a3=calcBreedingV51(a,m,{ graph:g },ctx);
  assert.equal(d3.facilityMode,'NORM_3'); assert.equal(d3.facilityBonus,3); assert.equal(a3.facilityBonus,3);
  assert.ok(d3.facilityLabel.includes('補+3')&&a3.facilityLabel.includes('齊平+3(原+6)'));
  assert.equal(calcBreedingV51(d,m,{ graph:g, facilityMode:'NORM_6' },ctx).facilityBonus,6);
  assert.equal(calcBreedingV51(a,m,{ graph:g, facilityMode:'NORM_6' },ctx).facilityBonus,6);
 });
 test('V560-03 有效面板除雷（不誤殺原生架空馬）', () => {
  const ctx=Object.assign({},MOCK,{ editFlowMode:true, scheduleParams:[...(MOCK.scheduleParams||[]),{ key:ES.STRATEGY_PARAM_KEY, value:'{"historicalEditPreset":{"enabled":true,"sp":"79","allSubParams":"S+"}}' }] }), g=buildGraphIndex(ctx,true);
  const ran={ nameJp:'Raise a Native', birthYear:1961, sex:'牡', coat:'栗毛', shunpatsu:'D', konjo:'A', isEditedSPlus:true, editLocation:'競走馬Edit' };
  const six=mkH('アキラシックス','牝','A','F+,S,B,S+,S+,S+,A',[4,6,6],{ birthYear:1970, coat:'鹿毛' });
  const rS=calcBreedingV51(ran,six,{ graph:g },ctx);
  assert.equal(rS.shippuHit,null); assert.equal(rS.strippedShippuHit?.bonus,6);
  const rR=calcBreedingV51(mkH('低瞬父','牡','A','D,S,S,S,S,S,S',[5,5,5],{ birthYear:1970, coat:'黒鹿毛' }),mkH('低瞬母','牝','A','E,A+,S,S,S,S,S',[5,5,5],{ birthYear:1970, coat:'青毛' }),{ graph:g },ctx);
  assert.ok(rR.shippuHit&&rR.shippuHit.bonus===12&&rR.strippedShippuHit===null);
 });
 test('V560-04 18 實馬四段優先序三態燈（含 パントマイム）與真雙因子口徑', () => {
  assert.equal(EP.countAbilityFactors('SP 根性'),1); assert.equal(EP.countAbilityFactors('SP スピ'),1); assert.equal(EP.countAbilityFactors('SP スピ スピ'),2);
  const cs=[
   ['アキラマルティニ','牝','A','S,C,S+,S+,S+,A,S+',[7,6,6],{ factorsRaw:'スピ', uniqueTrait:'魂燃やすビッグレッド', maxExplosion:30, isExtSpecialist:true },'KEEP','MUST_KEEP'],
   ['アキラシサニア','牝','A','S,S+,S+,C,S+,B+,S+',[6,6,5],{ factorsRaw:'SP 柔軟', maxExplosion:29 },'KEEP','MUST_KEEP'],
   ['アキラカンピオーネ','牝','B+','S+,A,B,S,S,S+,S+',[6,6,8],{ factorsRaw:'SP スピ', maxExplosion:31 },'KEEP','MUST_KEEP'],
   ['アキラディーゼル','牡','A','S+,D,S+,S+,S+,A+,S+',[10,6,5],{ factorsRaw:'スピ 瞬発', maxExplosion:31 },'KEEP','MUST_KEEP'],
   ['アキラボイス','牡','A','A+,S+,S+,S+,S+,S+,S+',[3,2,7],{ maxExplosion:32, isUniqueBms:true },'KEEP','MUST_KEEP'],
   ['アキラブーケ','牝','B+','B+,S,D,S+,S+,S+,S+',[6,6,6],{ factorsRaw:'SP スピ', maxExplosion:31 },'HOLD','SAFETY_NET'],
   ['アキラバギー','牝','A','A,S+,B,S+,A+,E,S+',[4,5,5],{ factorsRaw:'SP 気性', uniqueTrait:'魅了する灰の幻影', maxExplosion:25 },'HOLD','SAFETY_NET'],
   ['アキラジラルディラ','牝','B+','S+,S+,D+,S+,S+,S+,S+',[4,3,7],{ factorsRaw:'スピ', maxExplosion:25, isExtSpecialist:true },'HOLD','SAFETY_NET'],
   ['アキラエルベス','牡','A','F,S,S+,S+,B+,S+,S',[6,6,5],{ factorsRaw:'スピ スピ', maxExplosion:30, isUniqueBms:true },'HOLD','SAFETY_NET'],
   ['アキラサファイヤ','牡','B','B+,S+,A+,S+,S,S+,S+',[7,6,10],{ maxExplosion:33, isUniqueBms:true },'HOLD','SAFETY_NET'],
   ['アキラボア','牝','C','A,B+,S+,S+,S+,F+,S+',[7,6,6],{ maxExplosion:31, isExtSpecialist:true },'REJECT','HARD_REJECT'],
   ['アキラオブリック','牝','B+','D,S+,A+,S+,S+,C,S+',[4,6,8],{ factorsRaw:'SP 根性', maxExplosion:29 },'REJECT','HARD_REJECT'],
   ['アキラムネイン','牝','A','A+,G+,A,S+,A,F+,S+',[4,3,4],{ factorsRaw:'SP 柔軟', maxExplosion:28 },'REJECT','HARD_REJECT'],
   ['アキラブロッサム','牝','B','S+,S,D,B+,S+,C+,S+',[3,5,3],{ factorsRaw:'SP スピ', maxExplosion:21 },'REJECT','HARD_REJECT'],
   ['アキラゴレタ','牝','A','S+,E+,S+,C+,S+,S,S+',[6,6,6],{ factorsRaw:'SP スタ', maxExplosion:29 },'REJECT','FALLBACK_REJECT'],
   ['アキラソプラノ','牝','B+','S+,S+,E,A,S+,S+,S+',[7,7,4],{ factorsRaw:'SP スピ', maxExplosion:29 },'REJECT','FALLBACK_REJECT'],
   ['アキラシックス','牝','A','F+,S,B,S+,S+,S+,A',[4,6,6],{ factorsRaw:'SP スピ', maxExplosion:29 },'REJECT','FALLBACK_REJECT'],
   ['アキラパントマイム','牡','A','D+,S+,C,S+,S+,C+,S+',[2,3,8],{ maxExplosion:20 },'REJECT','FALLBACK_REJECT']
  ];
  cs.forEach(([n,sx,sp,s,f,x,t,st])=>{ const r=ES.evaluateFictionalHorse(mkH(n,sx,sp,s,f,x),{},MOCK); assert.equal(r.tier,t,`${n}:${r.tier}`); assert.equal(r.stage,st,`${n}:${r.stage}`); });
 });
 test('V560-05 PS5 架空年齡標籤 ＋ 自家 23 歲定年邊界', () => {
  assert.equal(formatAgeBadgeText(1972,1972,'BEFORE_APR',{ editLocation:'自家架空' }),'0歲🏠架空(不可Edit)');
  assert.equal(formatAgeBadgeText(1972,1972,'BEFORE_APR',{ isHistorical:true }),'0歲✏️史實(可Edit)');
  assert.equal(formatAgeBadgeText(1973,1972,'AFTER_APR'),'-1歲(可Edit)');
  const o22=calcBroodmareRetireCountdown({ birthYear:1950, sex:'牝', ranchStatus:'在籍中', retireBreedYear:1970 },1972);
  assert.equal(o22.seasonsLeft,1); assert.equal(o22.lastBreedYear,1972); assert.equal(o22.retireYear,1973);
  assert.equal(calcBroodmareRetireCountdown({ birthYear:1950, sex:'牝', ranchStatus:'在籍中' },1973).seasonsLeft,0);
  assert.equal(calcBroodmareRetireCountdown({ birthYear:1957, retireBreedYear:1975 },1972).yearsLeft,3);
 });
 test('V560-06 憲法預設、防洗空08、近2季裁切、[角:]/[印:]正交與多型拆解', () => {
  const p=ES.loadStrategyProfile({ scheduleParams:[] });
  assert.equal(p.homebredFillyPolicy,'ELITE_ONLY'); assert.equal(p.facilityMode,'NORM_3');
  assert.equal(p.branches.A.region,'JP'); assert.equal(p.branches.B.region,'US'); assert.equal(p.branches.C.region,'EU');
  assert.equal(ES.upsertScheduleParam([],ES.STRATEGY_PARAM_KEY,p).ok,false);
  assert.equal(ES.upsertScheduleParam(BASE.scheduleParams,ES.STRATEGY_PARAM_KEY,p).ok,true);
  assert.deepEqual(Object.keys(ES.pruneAssignYears({ 1970:{},1971:{},1972:{a:1},1973:{b:2},1974:{} },1972)).sort(),['1972','1973']);
  let n=ES.setRoleTagInNote(ES.setRoleTagInNote(setMarkTagInNote('[👑主力] 注','★'),'建系'),'王牌');
  assert.equal(getMarkFromNote(n),'★'); assert.equal(ES.getRoleFromNote(n),'王牌'); assert.equal((n.match(/\[角:/g)||[]).length,1);
  assert.equal(ES.getRoleFromNote(setMarkTagInNote(n,'')),'王牌');
  assert.deepEqual(ES.normalizeMarkAndRoleArg('★'),{ hasMark:true, mark:'★', hasRole:false, role:'' });
  assert.deepEqual(ES.normalizeMarkAndRoleArg('ROLE:王牌'),{ hasMark:false, mark:'', hasRole:true, role:'王牌' });
  assert.deepEqual(ES.normalizeMarkAndRoleArg({ mark:'◎', role:'建系' }),{ hasMark:true, mark:'◎', hasRole:true, role:'建系' });
  assert.equal(ES.evaluateFictionalHorse(mkH('アキラスカッフ','牡','A','C,A+,S+,S,F,S+,S+',[3,5,4],{ birthYear:1969, sireRaw:'トキノミノル' }),{},BASE).isFounderBuildTool,true);
  assert.equal(ES.evaluateFictionalHorse(mkH('アキラパントマイム','牡','A','D+,S+,C,S+,S+,C+,S+',[2,3,8],{ birthYear:1972, sireRaw:'トキノミノル' }),{},BASE).isFounderBuildTool,false);
 });
 test('V560-07 🔥三件套滿貫（無 ST 紅燈／未來轉 ST 才亮）', () => {
  const ctx=Object.assign({},BASE,{ editFlowMode:false, master:[
   { id:8801, nameJp:'タイホープ母', birthYear:1961, sex:'牝', sireRaw:'ヒンドスタン', damRaw:'M1', ped2:['BR','S1','トムフール','S2'], ped3:['A1','A2','A3','A4','プリンスキロ','A6','ハイペリオン','A8'] },
   { id:8802, nameJp:'SG娘', birthYear:1976, sex:'牝', sireRaw:'サーゲイロード', damRaw:'M2', ped2:['ターントゥ','S1','トムフール','S2'], ped3:['B1','B2','B3','B4','プリンスキロ','B6','ハイペリオン','B8'] }
  ] }), g=buildGraphIndex(ctx,true);
  const tk={ nameJp:'トキノミノル', birthYear:1948, sex:'牡', sireRaw:'ザテトラーク', damRaw:'TM1', ped2:['セフト','TM2','ナスルーラ','TM3'], ped3:['C1','C2','C3','C4','グレイソヴリン','C6','ネイティヴダンサー','C8'], editLocation:'史實無改' };
  const rOk=calcBreedingV51(tk,ctx.master[0],{ graph:g },ctx);
  assert.equal(rOk.isQualityTriple,true); assert.ok(rOk.adviceBadges.some((b)=>b.includes('三件套滿貫')));
  const rBk=calcBreedingV51(tk,ctx.master[1],{ graph:g },ctx);
  assert.equal(rBk.hasFutureSTShift,true); assert.equal(rBk.isQualityTriple,false);
 });
 test('V560-08 [79/S+ 滿改] 摺疊、破洞摘要、政策摺疊與 Copy-Clean CSS', () => {
  const cap=renderHorseCapabilityBlockHtml({ nameJp:'滿改母', spGrade:'79', shunpatsu:'S+', konjo:'S+', power:'S+', junan:'S+', seishin:'S+', kashikosa:'S+', kenko:'S+', editLocation:'繁殖牝馬Edit' });
  assert.ok(cap.includes('[79/S+ 滿改]')&&!cap.includes('<svg'));
  const fH=renderHorseSpecsBarHtml(mkH('アキラマルティニ','牝','A','S,C,S+,S+,S+,A,S+',[7,6,6],{ note:'[角:王牌]' }));
  assert.ok(fH.includes('🟢必留')&&fH.includes('SP:A 洞:根C')&&renderRoleBadgeHtml({ note:'[角:王牌]' }).includes('👑王牌'));
  assert.equal(ES.shouldShowByFillyPolicy(mkH('アキラボア','牝','C','A,B+,S+,S+,S+,F+,S+',[7,6,6]),null,{ homebredFillyPolicy:'ELITE_ONLY' }).visible,false);
  assert.equal(ES.shouldShowByFillyPolicy(mkH('アキラボア','牝','C','A,B+,S+,S+,S+,F+,S+',[7,6,6],{ note:'[印:★]' }),null,{ homebredFillyPolicy:'CULL_ALL' }).visible,true);
  assert.ok(renderStrippedShippuHtml({ label:'🌪️疾風配合 (+6)', reason:'魔改失效' }).includes('mirage-strike'));
  const css=fs.readFileSync('web/css/app.css','utf8');
  assert.ok(css.includes('user-select: none')&&css.includes('.b-max79-cap')&&/@media\s*\(max-width:\s*540px\)/.test(css));
 });
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
 let n=0; console.log('=== WP10 2026 V5.6-P1A Golden Suite ===');
 runV560Tests((id,fn)=>{ fn(); n++; console.log(` [PASS] ${id}`); }, BASE);
 console.log(`\nALL ${n} V5.6-P1A TESTS PASSED!`);
}
