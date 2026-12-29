// WP10 2026 V5.8 — 全站暫存確認寫入 (Staged Commit) ＋ 逐步復原 ＋ 單次 GAS 交易回歸測試 (V580-01~06)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as STG from '../web/js/engine_stage.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;

function mkMockCtx() {
  return {
    gameYear: 1972, scheduleDirty: false, stagedCount: 0,
    revisions: { ranch: 'r1', active: 'a1' },
    ranch: [
      { nameJp: 'アキラディーゼル', birthYear: 1969, sex: '牡', region: 'JP', ranchStatus: '在籍中', note: '原備註' },
      { nameJp: 'Baracala', birthYear: 1972, sex: '牝', region: 'EU', ranchStatus: '待買清單', note: '待買中' }
    ],
    activeHorses: [
      { nameJp: 'アキラディーゼル', birthYear: 1969, sex: '牡', origin: 'JP', note: '原備註' }
    ],
    foals: [
      { foalName: 'オカメ72', birthYear: 1972, sex: '牡', rowIndex: 2, note: '' }
    ],
    scheduleParams: [
      { category: '戰略憲法', key: 'STRATEGY_PROFILE_V1', value: JSON.stringify({ facilityMode: 'NORM_3', homebredFillyPolicy: 'ELITE_ONLY' }), desc: '' }
    ],
    emit() {}
  };
}

export function runV580Tests(test) {
  test('V580-01 V5.8 全異動檔體積紅線、零BOM/Moji、GAS純BMP與 engine_stage 零DOM', () => {
    const caps = [
      ['gas/01_API_Auth_Lock.js', 35840], ['gas/04_Batch_Actions.js', 35840],
      ['web/index.html', 38912], ['web/sw.js', 38912], ['web/css/app.css', 30720],
      ['web/js/api.js', 38912], ['web/js/engine_stage.js', 38912], ['web/js/ui_stage_bar.js', 38912],
      ['web/js/ui_filter_panel.js', 38912], ['web/js/ui_strategy_bar.js', 38912],
      ['web/js/ui_my_ranch.js', 38912], ['web/js/ui_my_ranch_sub.js', 38912],
      ['web/js/ui_ranch.js', 38912], ['web/js/ui_ranch_army.js', 38912],
      ['web/js/ui_encyclopedia.js', 38912], ['web/js/ui_commander.js', 38912],
      ['web/js/ui_schedule.js', 38912], ['tests/golden_v580.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw), p);
      if (p.startsWith('gas/')) {
        for (const ch of raw) assert.ok(ch.codePointAt(0) <= 0xFFFF, `4-byte char in ${p}`);
      }
    });
    const es = fs.readFileSync('web/js/engine_stage.js', 'utf8');
    assert.ok(!/document\.|window\./.test(es), 'engine_stage.js must be Zero-DOM');
  });

  test('V580-02 A級暫存（主力/印記/角色/移區/憲法）同目標還原自動抵銷為 0', () => {
    const ctx = mkMockCtx();
    STG.clearStagedSilent(ctx);
    STG.stageAceChange(ctx.ranch[0], true, 'ranch', ctx);
    assert.equal(STG.getStagedCount(), 1);
    assert.ok(ctx.ranch[0].note.includes('[👑主力]') && ctx.activeHorses[0].note.includes('[👑主力]'));
    STG.stageAceChange(ctx.ranch[0], false, 'ranch', ctx);
    assert.equal(STG.getStagedCount(), 0, 'Toggling ace back to original must auto-cancel staged op');

    STG.stageRegionChange([{ nameJp: 'アキラディーゼル', birthYear: 1969 }], 'US', ctx);
    assert.equal(ctx.ranch[0].region, 'US');
    assert.equal(ctx.activeHorses[0].origin, 'US');
    STG.stageRegionChange([{ nameJp: 'アキラディーゼル', birthYear: 1969 }], 'JP', ctx);
    assert.equal(STG.getStagedCount(), 0, 'Moving region back to JP must auto-cancel');
  });

  test('V580-03 逐步復原 (undoLastStaged) 與全部還原 (revertAllStaged) 精準無損', () => {
    const ctx = mkMockCtx();
    STG.clearStagedSilent(ctx);
    STG.stageMarkChange([{ nameJp: 'アキラディーゼル', birthYear: 1969 }], '★', {}, ctx);
    STG.stageRoleChange([{ nameJp: 'アキラディーゼル', birthYear: 1969 }], '王牌', {}, ctx);
    STG.stageRegionChange([{ nameJp: 'アキラディーゼル', birthYear: 1969 }], 'EU', ctx);
    assert.equal(STG.getStagedCount(), 3);
    STG.undoLastStaged(ctx);
    assert.equal(ctx.ranch[0].region, 'JP');
    assert.equal(STG.getStagedCount(), 2);
    STG.revertAllStaged(ctx);
    assert.equal(STG.getStagedCount(), 0);
    assert.equal(ctx.ranch[0].note, '原備註');
    assert.equal(ctx.activeHorses[0].note, '原備註');
  });

  test('V580-04 B級 ＋待買 / ✅購入 暫存與復原（新增移除、轉在籍退回待買）', () => {
    const ctx = mkMockCtx();
    STG.clearStagedSilent(ctx);
    STG.stageRanchUpsert({ nameJp: 'Danzig', birthYear: 1977, sex: '牡', ranchStatus: '待買清單', region: 'US' }, null, 'wish', ctx);
    assert.equal(ctx.ranch.length, 3);
    STG.stageRanchUpsert(Object.assign({}, ctx.ranch[1], { ranchStatus: '幼駒' }), { nameJp: 'Baracala', birthYear: 1972 }, 'buy', ctx);
    assert.equal(ctx.ranch[1].ranchStatus, '幼駒');
    assert.equal(STG.getStagedCount(), 2);

    const payload = STG.buildCommitPayload(ctx);
    assert.equal(payload.ranchUpserts.length, 2);

    STG.revertAllStaged(ctx);
    assert.equal(ctx.ranch.length, 2, 'Newly staged wish horse must be removed on revert');
    assert.equal(ctx.ranch[1].ranchStatus, '待買清單', 'Staged purchase must revert to 待買清單');
  });

  test('V580-05 單次交易 buildCommitPayload 合併同馬 印記+角色+主力 為單一 notePatch ＋ 09/08 打包', () => {
    const ctx = mkMockCtx();
    STG.clearStagedSilent(ctx);
    STG.stageMarkChange([{ nameJp: 'アキラディーゼル', birthYear: 1969 }], '★', {}, ctx);
    STG.stageRoleChange([{ nameJp: 'アキラディーゼル', birthYear: 1969 }], '王牌', {}, ctx);
    STG.stageAceChange(ctx.ranch[0], true, 'ranch', ctx);
    STG.stageAceChange(ctx.foals[0], true, 'foal09', ctx);
    STG.stageParamChange('BANNED_HISTORICAL_HORSES', 'Halo(1969)', '封殺防線', '', 'ban', '封殺', {}, ctx);
    const p = STG.buildCommitPayload(ctx);
    assert.equal(p.notePatches.length, 1);
    assert.equal(p.notePatches[0].hasMark, true);
    assert.equal(p.notePatches[0].hasRole, true);
    assert.equal(p.notePatches[0].hasAce, true);
    assert.equal(p.foal09Aces.length, 1);
    assert.equal(p.paramUpdates.length, 1);
    STG.clearStagedSilent(ctx);
  });

  test('V580-06 GAS commitStagedChanges 與全站 UI/SW/HTML/CSS 掛載契約', () => {
    const g1 = fs.readFileSync('gas/01_API_Auth_Lock.js', 'utf8');
    const g4 = fs.readFileSync('gas/04_Batch_Actions.js', 'utf8');
    const sw = fs.readFileSync('web/sw.js', 'utf8');
    const idx = fs.readFileSync('web/index.html', 'utf8');
    const css = fs.readFileSync('web/css/app.css', 'utf8');
    const api = fs.readFileSync('web/js/api.js', 'utf8');
    assert.ok(g1.includes("case 'commitStagedChanges':") && g4.includes('function apiCommitStagedChanges_'));
    assert.ok(sw.includes('./js/engine_stage.js') && sw.includes('./js/ui_stage_bar.js'));
    assert.ok(idx.includes('./js/engine_stage.js') && idx.includes('./js/ui_stage_bar.js'));
    assert.ok(css.includes('.stage-bar') && css.includes('body.has-stage-bar'));
    assert.ok(api.includes('stagedCount: 0') && api.includes('clearStagedOnReload'));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V5.8 Golden Suite ===');
  runV580Tests((id, fn) => { fn(); n++; console.log(` [PASS] ${id}`); });
  console.log(`\nALL ${n} V5.8 TESTS PASSED!`);
}
