// WP10 2026 V6.0.2 — 👑王牌統一接管舊[👑主力]＋年齡極簡彩色框(16歲)＋「🧹 淘汰選擇」綜合決策引擎與防誤賣保護 (V602-01~07)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as MX from '../web/js/engine_matrix.js';
import * as CT from '../web/js/ui_cull_tab.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtx602 = () => ({
  preset: 'presetA', gameYear: 1976, editWindow: 'AFTER_APR', langMode: 'ps5', editFlowMode: true,
  systems: [
    { jp: 'ザテトラーク', key: 'The Tetrarch', kind: '子', parentJp: 'ヘロド', sysType: 'SP', status: '確立', worldPct: 0.6, blocked: false },
    { jp: 'ナスルーラ', key: 'Nasrullah', kind: '親', parentJp: '', sysType: 'SP', status: '確立', worldPct: 14.0, blocked: false },
    { jp: 'トムフール', key: 'Tom Fool', kind: '親', parentJp: '', sysType: '無', status: '確立', worldPct: 1.2, blocked: false }
  ],
  ancestors: [],
  breedingParams: [
    { key: 'BLOOD_6', presetA: 4 }, { key: 'BLOOD_7', presetA: 6 }, { key: 'BLOOD_8', presetA: 8 },
    { key: 'OUTCROSS_BONUS', presetA: 1 }, { key: 'FACILITY_LV_PER', presetA: 1 }, { key: 'NICKS_SINGLE_BONUS', presetA: 2 }
  ],
  scheduleParams: [{ key: 'ANCESTOR_FOUNDER_NAME', value: 'トキノミノル' }],
  ranch: [
    { nameJp: '舊主力公馬', birthYear: 1971, sex: '牡', sireRaw: 'トキノミノル', ranchStatus: '在籍中', region: 'JP', note: '[👑主力] [印:★]' },
    { nameJp: '新王牌公馬', birthYear: 1972, sex: '牡', sireRaw: 'トキノミノル', ranchStatus: '在籍中', region: 'JP', note: '[👑主力] [角:王牌]' },
    { nameJp: '高齡弱母', birthYear: 1958, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', subOutput: 4, note: '' },
    { nameJp: '防ロスト老母', birthYear: 1959, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', subOutput: 4, note: '' },
    { nameJp: '白毛珍母', birthYear: 1966, sex: '牝', sireRaw: 'トムフール', ranchStatus: '在籍中', region: 'JP', coat: '白毛', subOutput: 5, note: '' },
    { nameJp: '架空硬淘汰牝', birthYear: 1972, sex: '牝', editLocation: '自家架空', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', spGrade: 'C', shunpatsu: 'F', konjo: 'F', junan: 'E', seishin: 'E', kashikosa: 'D', power: 'D', kenko: 'D', note: '' },
    { nameJp: 'ナス偏多3', birthYear: 1968, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', subOutput: 6, note: '' },
    { nameJp: 'ナス偏多4', birthYear: 1968, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', subOutput: 6, note: '' },
    { nameJp: 'ナス偏多5', birthYear: 1968, sex: '牝', sireRaw: 'ナスルーラ', ranchStatus: '在籍中', region: 'JP', subOutput: 6, note: '' }
  ],
  activeHorses: [],
  foals: [],
  master: [
    { id: 9801, nameJp: '防ロスト老母', birthYear: 1959, sex: '牝', birthCountry: '日本', sireRaw: 'ナスルーラ', sources: ['繁殖牝馬'] },
    { id: 9802, nameJp: '未來名駒', birthYear: 1980, sex: '牡', birthCountry: '日本', sireRaw: 'トキノミノル', damRaw: '防ロスト老母', sources: ['日本馬'] }
  ],
  extAncestors: []
});

export function runV602Tests(test) {
  test('V602-01 全 5 檔體積紅線(web<=38KB)、零BOM/Moji/PII、純引擎Zero-DOM 與 sw.js 登錄 ui_cull_tab.js', () => {
    const caps = [
      ['web/js/engine_matrix.js', 38912],
      ['web/js/ui_cull_tab.js', 38912],
      ['web/js/ui_my_ranch_ext.js', 38912],
      ['web/sw.js', 8192],
      ['tests/golden_v602.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
    });
    assert.ok(!/\b(document|window)\./.test(fs.readFileSync('web/js/engine_matrix.js', 'utf8')));
    const sw = fs.readFileSync('web/sw.js', 'utf8');
    assert.ok(sw.includes('./js/ui_cull_tab.js') && sw.includes('./js/ui_my_ranch_ext.js'));
  });

  test('V602-02 👑王牌統一接管舊 [👑主力]：矩陣快選 ROLE_ACE 同時勾選舊主力與新王牌，且移除混淆項', () => {
    const ctx = mkCtx602();
    const sires = ctx.ranch.filter((h) => h.sex === '牡');
    const r = MX.selectSiresByPreset(sires, 'ROLE_ACE', { maxSires: 15 }, ctx);
    assert.equal(r.selectedCount, 2, 'ROLE_ACE must select both [👑主力] and [角:王牌]');
    assert.equal(MX.MATRIX_PRESETS_MORE.length, 12);
    assert.ok(!MX.MATRIX_PRESETS_MORE.some(([k]) => k === 'ACE'), 'Duplicate ACE preset must be removed from MORE dropdown');
    assert.ok(MX.MATRIX_PRESETS_MORE.some(([k]) => k === 'ROLE_CULL'));
    assert.equal(CT.getEffectiveRole(ctx.ranch[0]), '王牌');
  });

  test('V602-03 年齡極簡分色框：只顯示「16歲」，依年齡(≤9/10-13/14-16/17-19/≥20)切換 5 階彩色框並連動08參數', () => {
    const ctx = mkCtx602();
    const s9 = CT.formatAgeBadgeSpec(9, { age: 9, seasonsLeft: 14 }, ctx);
    const s12 = CT.formatAgeBadgeSpec(12, { age: 12, seasonsLeft: 11 }, ctx);
    const s16 = CT.formatAgeBadgeSpec(16, { age: 16, seasonsLeft: 7 }, ctx);
    const s18 = CT.formatAgeBadgeSpec(18, { age: 18, seasonsLeft: 5 }, ctx);
    const s20 = CT.formatAgeBadgeSpec(20, { age: 20, seasonsLeft: 3 }, ctx);
    assert.equal(s16.text, '16歲', 'Must show concise "16歲" only');
    assert.ok(s16.title.includes('剩7季'), 'Full countdown moves to hover tooltip');
    assert.equal(s9.tier, 'young');
    assert.equal(s12.tier, 'prime');
    assert.equal(s16.tier, 'warn');
    assert.equal(s18.tier, 'danger');
    assert.equal(s20.tier, 'critical');
    assert.notEqual(s16.styleCss, s18.styleCss);
    assert.notEqual(s12.styleCss, s16.styleCss);
  });

  test('V602-04 淘汰選擇引擎：完整算出血統/主力爆發/體質/仔出/產出，並嚴格保護 ⚠️防ロスト 與 白毛 不自動勾選清倉', () => {
    const ctx = mkCtx602();
    const res = CT.buildCullAnalysisRows({ scope: 'mares' }, ctx);
    assert.equal(res.refPartners.length, 2, 'Must pick both legacy [👑主力] and [角:王牌] as ace sire pool');
    const byName = Object.fromEntries(res.allRows.map((r) => [r.horse.nameJp, r]));
    assert.equal(byName['高齡弱母'].verdict, 'CULL');
    assert.equal(byName['高齡弱母'].defaultChecked, true);
    assert.equal(byName['架空硬淘汰牝'].verdict, 'CULL');
    assert.equal(byName['架空硬淘汰牝'].defaultChecked, true);
    assert.equal(byName['防ロスト老母'].verdict, 'PROTECT', 'Future historical dam MUST be protected');
    assert.equal(byName['防ロスト老母'].defaultChecked, false);
    assert.equal(byName['白毛珍母'].verdict, 'PROTECT', 'White coat mare MUST be protected');
    assert.equal(byName['白毛珍母'].defaultChecked, false);
    const pkt = CT.buildCullReviewPacket(res, ctx);
    assert.ok(pkt.includes('防ロスト老母') && pkt.includes('高齡弱母'));
  });

  test('V602-05 我的牧場擴充條安全掛載「🧹 淘汰選擇」分頁與年齡彩色框，維持 P0 防當機護欄', () => {
    const ext = fs.readFileSync('web/js/ui_my_ranch_ext.js', 'utf8');
    assert.ok(ext.includes('mrCullTabBtn') && ext.includes('renderCullSubTab') && ext.includes('formatAgeBadgeSpec'));
    assert.ok(ext.includes('withPausedObserver_') && ext.includes('takeRecords()') && ext.includes('v602AgeStyle'));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0.2 Suite ===');
  runV602Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0.2 TESTS PASSED!`);
}
