// WP10 2026 V6.0.8 — 魔改直寫雲端＋牧場雙欄卡片外顯八角＆標記靠右＋滿寬血統表彩/金/銀馬SVG與7格統計＋三角防史實馬待買小窗 (V608-01~10)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildGraphIndex, renderPedigreeTreeHtml } from '../web/js/engine_pedigree.js';
import {
  classifyPedigreeHorseTier, renderPedigreeHorseIconHtml,
  countPedigreeVitalityTiers, renderPedigreeTierSummaryHtml,
  classifyFutureOffspringAlert, renderOffspringTriHtml
} from '../web/js/engine_breeding_extra.js';
import { renderHorseCapabilityBlockHtml } from '../web/js/ui_specs.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtx608 = () => ({
  preset: 'presetA', gameYear: 1968, editWindow: 'BEFORE_APR', langMode: 'ps5', editFlowMode: true,
  systems: [
    { jp: 'ネアルコ', key: 'Nearco', kind: '世', parentJp: '', sysType: '無', status: '確立', worldPct: 16.3, jpPct: 11.6, blocked: false },
    { jp: 'ナスルーラ', key: 'Nasrullah', kind: '親', parentJp: '', sysType: 'SP', status: '確立', worldPct: 9.4, jpPct: 6.0, blocked: false },
    { jp: 'ヒンドスタン', key: 'Hindostan', kind: '子', parentJp: 'セントサイモン', sysType: '無', status: '確立', worldPct: 2.4, jpPct: 7.2, blocked: false },
    { jp: 'セントサイモン', key: 'St. Simon', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 16.5, jpPct: 22.6, blocked: false },
    { jp: 'ボールドルーラー', key: 'Bold Ruler', kind: '子', parentJp: 'ナスルーラ', sysType: 'SP', status: '確立', worldPct: 1.9, jpPct: 0.0, blocked: false }
  ],
  ancestors: [],
  breedingParams: [],
  scheduleParams: [],
  ranch: [],
  master: [
    { id: 1, nameJp: 'ネアルコ', nameEn: 'Nearco', birthYear: 1935, sex: '牡', sources: ['海外馬'] },
    { id: 2, nameJp: 'ナスルーラ', nameEn: 'Nasrullah', birthYear: 1940, sex: '牡', sireRaw: 'ネアルコ', sources: ['海外馬'] },
    { id: 3, nameJp: 'ボールドルーラー', nameEn: 'Bold Ruler', birthYear: 1954, sex: '牡', sireRaw: 'ナスルーラ', sources: ['海外馬'] },
    { id: 4, nameJp: 'ヒンドスタン', nameEn: 'Hindostan', birthYear: 1946, sex: '牡', sireRaw: 'セントサイモン', sources: ['海外馬'] },
    { id: 5, nameJp: 'セントサイモン', nameEn: 'St. Simon', birthYear: 1936, sex: '牡', sources: ['海外馬'] }
  ],
  extAncestors: []
});

export function runV608Tests(test) {
  test('V608-01 全異動檔體積紅線(pedigree<=30KB/css<=30KB/web<=38KB/test<=45KB)、零BOM/Moji/PII 與嚴格無環 DAG', () => {
    const caps = [
      ['web/js/engine_breeding_extra.js', 38912],
      ['web/js/engine_pedigree.js', 30720],
      ['web/js/ui_specs.js', 38912],
      ['web/js/ui_ranch_modal.js', 38912],
      ['web/js/ui_my_ranch_workbench.js', 38912],
      ['web/js/ui_my_ranch.js', 38912],
      ['web/js/ui_my_ranch_sub.js', 38912],
      ['web/js/ui_encyclopedia.js', 38912],
      ['web/css/app.css', 30720],
      ['tests/golden_test.mjs', 45000],
      ['tests/golden_v608.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
    });
    const ebe = fs.readFileSync('web/js/engine_breeding_extra.js', 'utf8');
    const ped = fs.readFileSync('web/js/engine_pedigree.js', 'utf8');
    const sp = fs.readFileSync('web/js/ui_specs.js', 'utf8');
    assert.ok(!ebe.includes('engine_graph.js') && !ebe.includes('engine_pedigree.js'), 'engine_breeding_extra must NOT import engine_graph/pedigree (DAG)');
    assert.ok(!ped.includes('engine_graph.js'), 'engine_pedigree must NOT import engine_graph (DAG)');
    [ebe, ped, sp].forEach((s) => assert.ok(!/\b(document|window)\./.test(s), 'Pure modules must be Zero-DOM'));
  });

  test('V608-02 血統表彩馬(世界)/金馬(親)/銀馬(子)分級與內嵌 SVG 馬頭圖示渲染', () => {
    const ctx = mkCtx608(), g = buildGraphIndex(ctx, true);
    assert.equal(classifyPedigreeHorseTier({ nameJp: 'ネアルコ', sex: '牡' }, g), 'WORLD');
    assert.equal(classifyPedigreeHorseTier({ nameJp: 'ナスルーラ', sex: '牡' }, g), 'GREAT');
    assert.equal(classifyPedigreeHorseTier({ nameJp: 'ボールドルーラー', sex: '牡' }, g), 'FAMOUS');
    assert.equal(classifyPedigreeHorseTier({ nameJp: 'ネアルコ', sex: '牝' }, g), '');
    assert.ok(renderPedigreeHorseIconHtml('WORLD').includes('wp10RainbowHorse') && renderPedigreeHorseIconHtml('WORLD').includes('tier-world'));
    assert.ok(renderPedigreeHorseIconHtml('GREAT').includes('#fbbf24') && renderPedigreeHorseIconHtml('GREAT').includes('tier-great'));
    assert.ok(renderPedigreeHorseIconHtml('FAMOUS').includes('#e2e8f0') && renderPedigreeHorseIconHtml('FAMOUS').includes('tier-famous'));
  });

  test('V608-03 3代內7格種牡馬活力源化統計與 renderPedigreeTreeHtml 彩/金/銀圖示掛載', () => {
    const ctx = mkCtx608(), g = buildGraphIndex(ctx, true);
    const foal = {
      nameJp: '名血幼駒', birthYear: 1966, sex: '牡',
      sireRaw: 'ボールドルーラー', damRaw: '名血母',
      ped2: ['ナスルーラ', 'M1', 'ヒンドスタン', 'M2'],
      ped3: ['ネアルコ', 'X1', 'X2', 'X3', 'セントサイモン', 'X4', 'X5', 'X6']
    };
    const p3 = g.resolvePed3(foal);
    const cnt = countPedigreeVitalityTiers(p3, g);
    assert.equal(cnt.world, 1);
    assert.equal(cnt.great, 2);
    assert.equal(cnt.famous, 2);
    assert.equal(cnt.total, 5);
    const sumHtml = renderPedigreeTierSummaryHtml(cnt);
    assert.ok(sumHtml.includes('🌈彩:1') && sumHtml.includes('🥇金:2') && sumHtml.includes('🥈銀:2') && sumHtml.includes('活力源5/7'));
    const treeHtml = renderPedigreeTreeHtml(foal, ctx);
    assert.ok(treeHtml.includes('ped-horse-ico tier-world') && treeHtml.includes('ped-horse-ico tier-great') && treeHtml.includes('ped-horse-ico tier-famous') && treeHtml.includes('活力源5/7'));
  });

  test('V608-04 防史實馬三角警告分類：一般神駒(仔>=6)黃三角⚠️ vs 魔王級(bossRadar或仔>=9)紅金魔王三角🔺👑', () => {
    const bossSet = new Set(['テンポイント']);
    const foals = [
      { nameJp: '雜魚馬', birthYear: 1970, sex: '牡', subOutput: 4 },
      { nameJp: '良駒六', birthYear: 1971, sex: '牡', subOutput: 6 },
      { nameJp: '良駒七', birthYear: 1972, sex: '牝', subOutput: 7 }
    ];
    const normAl = classifyFutureOffspringAlert(foals, bossSet, 6);
    assert.equal(normAl.count, 2);
    assert.equal(normAl.hasBoss, false);
    assert.ok(renderOffspringTriHtml(normAl, 'k1').includes('tri-warn') && renderOffspringTriHtml(normAl, 'k1').includes('⚠️2'));

    const bossAl = classifyFutureOffspringAlert([...foals, { nameJp: 'テンポイント', birthYear: 1973, sex: '牡', subOutput: 8 }], bossSet, 6);
    assert.equal(bossAl.count, 3);
    assert.equal(bossAl.hasBoss, true);
    assert.ok(bossAl.hoverText.includes('👑魔王') && renderOffspringTriHtml(bossAl, 'k2').includes('tri-boss') && renderOffspringTriHtml(bossAl, 'k2').includes('🔺👑3'));
  });

  test('V608-05 ui_specs.js 新增 hideKodashi / compactMax79 去重複參數，預設 100% 向下相容', () => {
    const h = { nameJp: 'Song', spGrade: '79', shunpatsu: 'S+', konjo: 'S+', power: 'S+', junan: 'S+', seishin: 'S+', kashikosa: 'S+', kenko: 'S+', subOutput: 10, editLocation: '繁殖牝馬Edit' };
    const defHtml = renderHorseCapabilityBlockHtml(h);
    assert.ok(defHtml.includes('💎仔:10') && defHtml.includes('[79/S+ 滿改]'), 'Default must preserve legacy output');
    const cmpHtml = renderHorseCapabilityBlockHtml(h, { hideKodashi: true, compactMax79: true });
    assert.ok(!cmpHtml.includes('💎仔:10') && !cmpHtml.includes('[79/S+ 滿改]') && cmpHtml.includes('SP:79⚡'), 'Compact dual-card mode must dedupe kodashi & merge max79');
  });

  test('V608-06 按下魔改直接寫入雲端契約：彈窗 #rmMax79、單匹 ⚡79 (applySingleMax79Direct) 與批次 batchApplyMax79Direct', () => {
    const rm = fs.readFileSync('web/js/ui_ranch_modal.js', 'utf8');
    const mr = fs.readFileSync('web/js/ui_my_ranch.js', 'utf8');
    const wb = fs.readFileSync('web/js/ui_my_ranch_workbench.js', 'utf8');
    assert.ok(rm.includes("commitUpsert(p, '⚡ 魔改79/S+ 並已直接寫入雲端')"));
    assert.ok(mr.includes('batchApplyMax79Direct(') && mr.includes('applySingleMax79Direct(') && mr.includes('.mr-max79-one'));
    assert.ok(wb.includes('export async function applySingleMax79Direct') && wb.includes('export async function batchApplyMax79Direct'));
  });

  test('V608-07 我的牧場雙欄並排卡片、標記靠右、圖4外顯與點馬名跳滿寬血統表彈窗契約', () => {
    const wb = fs.readFileSync('web/js/ui_my_ranch_workbench.js', 'utf8');
    const sub = fs.readFileSync('web/js/ui_my_ranch_sub.js', 'utf8');
    assert.ok(wb.includes('mr-dual-card') && wb.includes('mr-card-right') && wb.includes('cards-grid-2') && wb.includes('openPedigreeModal'));
    assert.ok(wb.includes('hideKodashi: true, compactMax79: true'));
    assert.ok(sub.includes('mr-dual-card') && sub.includes('mr-card-right') && sub.includes('cards-grid-2') && sub.includes('openPedigreeModal'));
  });

  test('V608-08 三角防史實馬點擊快選待買彈窗 (openFutureOffspringModal) 接線至牧場、待買與查馬百科', () => {
    const wb = fs.readFileSync('web/js/ui_my_ranch_workbench.js', 'utf8');
    const sub = fs.readFileSync('web/js/ui_my_ranch_sub.js', 'utf8');
    const en = fs.readFileSync('web/js/ui_encyclopedia.js', 'utf8');
    assert.ok(wb.includes('export function openFutureOffspringModal') && wb.includes('fo-add-wish') && wb.includes('renderOffspringTriHtml('));
    assert.ok(sub.includes('openFutureOffspringModal(') && sub.includes('renderOffspringTriHtml('));
    assert.ok(en.includes('openFutureOffspringModal(') && en.includes('renderOffspringTriHtml('));
  });

  test('V608-09 app.css 包含雙欄標記靠右、滿寬彈窗、彩/金/銀馬與魔王三角樣式，且不破壞任何舊版 CSS 契約', () => {
    const css = fs.readFileSync('web/css/app.css', 'utf8');
    for (const tk of ['.mr-card-right', '.modal-wide', '.foal-tri-btn', '.tri-boss', '.ped-horse-ico', '.ped-node.tier-world', '.ped-node.tier-great', '.ped-node.tier-famous', 'user-select: none', 'cursor: not-allowed', '.name-sub-en-owned', '#ffd166', '.cards-grid-2']) {
      assert.ok(css.includes(tk), `app.css missing ${tk}`);
    }
  });

  test('V608-10 V5.6-P2B 4 檔 CI 體積合計守門 (<= 122,880 B)', () => {
    const tot = ['web/js/engine_filter_sort.js', 'web/js/ui_encyclopedia.js', 'tests/golden_v562b.mjs']
      .reduce((s, p) => s + fs.statSync(p).size, 0);
    assert.ok(tot + 27000 <= 122880, `V562B aggregate too high: ${tot + 27000}`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0.8 Dual-Card & Pedigree Icons Suite ===');
  runV608Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0.8 TESTS PASSED!`);
}
