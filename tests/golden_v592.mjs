// WP10 2026 V5.9.2-Part1 — 8大戰略角色＋方案A(王牌同步👑主力)＋矩陣三燈快篩＆角色→★細排回歸測試 (V592-01~08)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as ES from '../web/js/engine_strategy.js';
import * as MX from '../web/js/engine_matrix.js';
import * as STG from '../web/js/engine_stage.js';
import { applyBatchRoleChange } from '../web/js/ui_strategy_bar.js';
import { APP } from '../web/js/api.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkFict = (nameJp, sex, sp, subs, extra = {}) => {
  const [shunpatsu, konjo, junan, seishin, kashikosa, power, kenko] = subs.split(',');
  return Object.assign({
    nameJp, birthYear: 1971, sex, editLocation: '自家架空', ranchStatus: '在籍中', region: 'JP',
    spGrade: sp, shunpatsu, konjo, junan, seishin, kashikosa, power, kenko, shun: 6, ji: 6, sho: 6, note: ''
  }, extra);
};

export function runV592Tests(test) {
  test('V592-01 Part1 6 檔體積紅線、總重寫<=120KB、零BOM/Moji/PII、GAS純BMP與純引擎零DOM', () => {
    const caps = [
      ['gas/04_Batch_Actions.js', 35840],
      ['web/js/engine_strategy.js', 38912],
      ['web/js/ui_strategy_bar.js', 38912],
      ['web/js/engine_matrix.js', 38912],
      ['web/js/ui_ai_drawer.js', 38912],
      ['tests/golden_v592.mjs', 45000]
    ];
    let tot = 0;
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      tot += sz;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
      if (p.startsWith('gas/')) {
        for (const ch of raw) assert.ok(ch.codePointAt(0) <= 0xFFFF, `4-byte char in ${p}`);
      }
    });
    assert.ok(tot <= 122880, `Total bytes ${tot} > 122880`);
    ['web/js/engine_strategy.js', 'web/js/engine_matrix.js'].forEach((p) => {
      assert.ok(!/\b(document|window)\./.test(fs.readFileSync(p, 'utf8')), `${p} must be Zero-DOM`);
    });
  });

  test('V592-02 8 大角色常數、ROLE_RANK 與 GAS 04 白名單 100% 同步（含備援/副系/珍藏）', () => {
    const expected = ['', '王牌', '備援', '副系', '獨苗', '建系', '洗血', '珍藏', '清倉'];
    assert.deepEqual(ES.ROLE_LIST, expected);
    ['王牌', '備援', '副系', '獨苗', '建系', '洗血', '珍藏', '清倉'].forEach((r) => {
      assert.ok(ES.ROLE_LABELS[r], `Missing label for ${r}`);
      assert.ok(ES.ROLE_RANK[r] > 0, `Missing rank for ${r}`);
      const tagged = ES.setRoleTagInNote('[👑主力] [印:★] 測試', r);
      assert.equal(ES.getRoleFromNote(tagged), r);
    });
    assert.ok(ES.ROLE_RANK['王牌'] > ES.ROLE_RANK['備援'] && ES.ROLE_RANK['備援'] > ES.ROLE_RANK['副系']);
    const g4 = fs.readFileSync('gas/04_Batch_Actions.js', 'utf8');
    ['\\u5099\\u63F4', '\\u526F\\u7CFB', '\\u73CD\\u85CF'].forEach((esc) => {
      assert.ok(g4.includes(esc), `GAS 04 missing role escape ${esc}`);
    });
  });

  test('V592-03 ELITE_ONLY 憲法保護新角色（備援/副系/珍藏絕不被摺疊）', () => {
    const prof = { homebredFillyPolicy: 'ELITE_ONLY' };
    ['備援', '副系', '珍藏'].forEach((r) => {
      const badFilly = mkFict(`測試${r}牝`, '牝', 'C', 'F,F,F,F,F,F,F', { note: `[角:${r}]` });
      const vis = ES.shouldShowByFillyPolicy(badFilly, null, prof, {});
      assert.equal(vis.visible, true, `Protected role ${r} must stay visible under ELITE_ONLY`);
      assert.equal(vis.reason, 'MANUAL_KEEP');
    });
    const plainBad = mkFict('無角色淘汰牝', '牝', 'C', 'F,F,F,F,F,F,F');
    assert.equal(ES.shouldShowByFillyPolicy(plainBad, null, prof, {}).visible, false);
  });

  test('V592-04 suggestRoleFromFictionalEval：系統三燈＋稀有毛色建議角色精準分流', () => {
    const keepH = mkFict('必留馬', '牝', 'A', 'S,S,A,A,A,S,S');
    assert.equal(ES.suggestRoleFromFictionalEval(keepH).role, '備援');
    const whiteH = mkFict('白毛馬', '牝', 'B', 'C,C,C,C,C,C,C', { coat: '白毛' });
    assert.equal(ES.suggestRoleFromFictionalEval(whiteH).role, '珍藏');
    const holdTraitH = mkFict('固有保底馬', '牝', 'B', 'A,A,A,A,A,A,A', { uniqueTrait: '[固]大舞台' });
    assert.equal(ES.suggestRoleFromFictionalEval(holdTraitH).role, '珍藏');
    const rejH = mkFict('淘汰馬', '牝', 'C', 'F,F,F,F,F,F,F');
    assert.equal(ES.suggestRoleFromFictionalEval(rejH).role, '清倉');
  });

  test('V592-05 方案 A：設角色為「👑王牌」自動同步點亮 [👑主力]，其他角色不亂動主力標籤', async () => {
    const prevRanch = APP.ranch, prevAct = APP.activeHorses;
    try {
      APP.ranch = [
        mkFict('測試王牌馬', '牡', 'A', 'S,S,S,S,S,S,S'),
        mkFict('測試備援馬', '牡', 'A', 'S,S,S,S,S,S,S')
      ];
      APP.activeHorses = [];
      STG.clearStagedSilent(APP);
      const r1 = await applyBatchRoleChange([{ nameJp: '測試王牌馬', birthYear: 1971 }], '王牌');
      assert.equal(r1.aceSynced, 1);
      assert.ok(APP.ranch[0].note.includes('[角:王牌]') && APP.ranch[0].note.includes('[👑主力]'));
      const r2 = await applyBatchRoleChange([{ nameJp: '測試備援馬', birthYear: 1971 }], '備援');
      assert.equal(r2.aceSynced, 0);
      assert.ok(APP.ranch[1].note.includes('[角:備援]') && !APP.ranch[1].note.includes('[👑主力]'));
      STG.clearStagedSilent(APP);
    } finally {
      APP.ranch = prevRanch;
      APP.activeHorses = prevAct;
    }
  });

  test('V592-06 矩陣免記馬名選種馬：新增備援/副系/珍藏 與 🟢必留/🟡保底快選', () => {
    const sires = [
      mkFict('アキラ備援', '牡', 'A', 'S,S,A,A,A,S,S', { note: '[角:備援]' }),
      mkFict('ヘイロー副', '牡', 'A', 'A,A,A,A,A,A,A', { note: '[角:副系]' }),
      mkFict('白毛珍藏', '牡', 'B', 'A,A,A,A,A,A,A', { note: '[角:珍藏]', uniqueTrait: '[固]奇跡' })
    ];
    assert.equal(MX.selectSiresByPreset(sires, 'ROLE_BACKUP').selectedCount, 1);
    assert.equal(MX.selectSiresByPreset(sires, 'ROLE_SUBLINE').selectedCount, 1);
    assert.equal(MX.selectSiresByPreset(sires, 'ROLE_TREASURE').selectedCount, 1);
    assert.equal(MX.selectSiresByPreset(sires, 'TIER_KEEP').selectedCount, 2);
    assert.equal(MX.selectSiresByPreset(sires, 'TIER_HOLD').selectedCount, 1);
  });

  test('V592-07 矩陣母馬池支援 UNSET 未設角色、8 大角色、系統三燈快篩與「角色→★細排」', () => {
    const ctx = {
      gameYear: 1972, ranch: [
        mkFict('王牌◎母', '牝', 'A', 'S,S,A,A,A,S,S', { note: '[印:◎] [角:王牌]' }),
        mkFict('王牌★母', '牝', 'A', 'S,S,A,A,A,S,S', { note: '[印:★] [角:王牌]' }),
        mkFict('備援★母', '牝', 'A', 'S,S,A,A,A,S,S', { note: '[印:★] [角:備援]' }),
        mkFict('淘汰未設母', '牝', 'C', 'F,F,F,F,F,F,F', { note: '' })
      ], master: []
    };
    const rUnset = MX.resolveMatrixMarePool({ marePool: 'all_ranch', ranchRole: 'UNSET' }, ctx);
    assert.deepEqual(rUnset.mares.map((m) => m.nameJp), ['淘汰未設母']);
    const rKeep = MX.resolveMatrixMarePool({ marePool: 'all_ranch', fictTier: 'KEEP' }, ctx);
    assert.equal(rKeep.mares.length, 3);
    const rRej = MX.resolveMatrixMarePool({ marePool: 'all_ranch', fictTier: 'REJECT' }, ctx);
    assert.deepEqual(rRej.mares.map((m) => m.nameJp), ['淘汰未設母']);

    const rows = ctx.ranch.map((m) => ({ mare: m, maxExp: 25, avgExp: 25, kodashi: 7 }));
    const sorted = MX.sortMatrixRows(rows, 'role_mark', 'desc').map((r) => r.mare.nameJp);
    assert.deepEqual(sorted, ['王牌★母', '王牌◎母', '備援★母', '淘汰未設母']);
  });

  test('V592-08 UI 整合契約：ui_ai_drawer.js 掛載 mxFictTier、UNSET 角色與共用常數瘦身', () => {
    const ui = fs.readFileSync('web/js/ui_ai_drawer.js', 'utf8');
    assert.ok(ui.includes('MATRIX_POOLS') && ui.includes('MATRIX_PRESETS') && ui.includes('mxFictTier') && ui.includes("'UNSET'"));
    assert.ok(!ui.includes("['王牌', '獨苗', '建系', '洗血', '清倉']"), 'Must use dynamic ROLE_LIST instead of hardcoded 5 roles');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V5.9.2-Part1 Golden Suite ===');
  const pending = [];
  runV592Tests((id, fn) => pending.push([id, fn]));
  for (const [id, fn] of pending) { await fn(); n++; console.log(`  [PASS] ${id}`); }
  console.log(`\nALL ${n} V5.9.2-Part1 TESTS PASSED!`);
}
