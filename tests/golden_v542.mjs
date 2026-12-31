/**
 * WP10 2026 V5.4.2 — 新增 8 組表單全參數下拉、3格因子防虛計與跨表原子改名守門測試 (V542-01 ~ V542-08)
 * V5.4.3 同步對齊：V542-08 之 5 項下拉驗證改查 gas/01_API_Auth_Lock.js，版號與測試組數放寬支援 V5.4.3 / 84-Group
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as EP from '../web/js/engine_params.js';
import { calcBreedingV51 } from '../web/js/engine_breeding.js';
import { applyCascadeRenameResult_ } from '../web/js/ui_ranch_modal.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;

export function runV542Tests(test, MOCK_CTX) {
  test('V542-01 V5.4.2 體積紅線(02<=34.5KB/03<=35KB)、零DOM零import、零BOM/Mojibake與GAS純BMP', () => {
    const caps = [
      ['gas/01_API_Auth_Lock.js', 35840],
      ['gas/02_Sheets_IO.js', 34500],
      ['gas/03_Sync_Repair_Menu.js', 35840],
      ['web/js/engine_params.js', 38912],
      ['web/js/engine_breeding.js', 38912],
      ['web/js/ui_ranch.js', 38912],
      ['web/js/ui_encyclopedia.js', 38912],
      ['web/js/ui_ranch_modal.js', 38912],
      ['web/js/ui_schedule_modal.js', 38912],
      ['tests/golden_test.mjs', 45000],
      ['tests/golden_v542.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p} exceeds cap: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF'), `UTF-8 BOM found in ${p}`);
      assert.ok(!MOJI_RE.test(raw), `Mojibake found in ${p}`);
      if (p.startsWith('gas/')) {
        for (const ch of raw) assert.ok(ch.codePointAt(0) <= 0xFFFF, `4-byte char in ${p}`);
      }
    });
    const epSrc = fs.readFileSync('web/js/engine_params.js', 'utf8');
    assert.ok(!/document\.|window\./.test(epSrc), 'engine_params.js must be zero-DOM');
    assert.ok(!/^\s*import\s+/m.test(epSrc), 'engine_params.js must have zero imports (strict DAG root)');
  });

  test('V542-02 P0-1 爆發力防虛計：SP/ST 前綴不得觸發活力源化或母父◎（僅真雙能力因子為2）', () => {
    assert.equal(EP.countAbilityFactors('SP スピ'), 1);
    assert.equal(EP.countAbilityFactors('ST スタ'), 1);
    assert.equal(EP.countAbilityFactors('SP系 スピ'), 1);
    assert.equal(EP.countAbilityFactors('SP スピ スピ'), 2);
    assert.equal(EP.countAbilityFactors('SP スピ 根性'), 2);
    assert.equal(EP.countAbilityFactors({ factors: ['SP', 'スピ'] }), 1);
    assert.equal(EP.countAbilityFactors({ factors: ['SP', 'スピ', 'スピ'] }), 2);

    const ctxBase = Object.assign({}, MOCK_CTX, {
      systems: [
        ...MOCK_CTX.systems,
        { jp: '母父SP單因', key: 'SingleFacBms', kind: '子', parentJp: 'ナスルーラ', sysType: 'SP', status: '確立', worldPct: 1.0, blocked: false },
        { jp: '母父SP雙因', key: 'DoubleFacBms', kind: '子', parentJp: 'ナスルーラ', sysType: 'SP', status: '確立', worldPct: 1.0, blocked: false }
      ],
      ranch: [
        ...MOCK_CTX.ranch,
        { nameJp: '非確立單因種馬', birthYear: 1966, sex: '牡', sireRaw: 'セフト', damRaw: '', factorsRaw: 'SP スピ', region: 'JP' },
        { nameJp: '非確立雙因種馬', birthYear: 1966, sex: '牡', sireRaw: 'セフト', damRaw: '', factorsRaw: 'SP スピ 根性', region: 'JP' },
        { nameJp: '母父SP單因', birthYear: 1965, sex: '牡', sireRaw: 'ナスルーラ', damRaw: '', factorsRaw: 'SP スピ', region: 'JP' },
        { nameJp: '母父SP雙因', birthYear: 1965, sex: '牡', sireRaw: 'ナスルーラ', damRaw: '', factorsRaw: 'SP スピ スピ', region: 'JP' }
      ]
    });
    const damSingle = { nameJp: '測試單因母', birthYear: 1971, sex: '牝', sireRaw: '母父SP單因', damRaw: '', region: 'JP' };
    const damDouble = { nameJp: '測試雙因母', birthYear: 1971, sex: '牝', sireRaw: '母父SP雙因', damRaw: '', region: 'JP' };
    const rSingle = calcBreedingV51(ctxBase.ranch.find((x) => x.nameJp === '非確立單因種馬'), damSingle, {}, ctxBase);
    const rDouble = calcBreedingV51(ctxBase.ranch.find((x) => x.nameJp === '非確立雙因種馬'), damDouble, {}, ctxBase);
    assert.ok(rSingle.breakdown.some((b) => b.includes('母父○')), 'SP + 1 ability factor must stay 母父○, NOT 母父◎');
    assert.ok(!rSingle.breakdown.some((b) => b.includes('母父◎')), 'SP + 1 ability factor must NEVER inflate to 母父◎');
    assert.ok(rDouble.breakdown.some((b) => b.includes('母父◎')), 'SP + 2 identical ability factors must earn 母父◎');
    assert.ok(rDouble.explosion > rSingle.explosion, 'True double ability factor must outscore SP+single');

    const damClean = { nameJp: '純架空無系母', birthYear: 1971, sex: '牝', sireRaw: '', damRaw: '', region: 'JP' };
    const rVitSingle = calcBreedingV51({ nameJp: '純架空單因父', birthYear: 1966, sex: '牡', sireRaw: '', damRaw: '', factorsRaw: 'SP スピ', region: 'JP' }, damClean, {}, ctxBase);
    const rVitDouble = calcBreedingV51({ nameJp: '純架空雙因父', birthYear: 1966, sex: '牡', sireRaw: '', damRaw: '', factorsRaw: 'SP スピ 根性', region: 'JP' }, damClean, {}, ctxBase);
    assert.ok(!rVitSingle.breakdown.some((b) => b.includes('活力源化')), 'SP + 1 ability factor must NEVER trigger 活力源化');
    assert.ok(!rVitDouble.breakdown.some((b) => b.includes('活力源化')), 'V6.0.5: unestablished sire self must NOT trigger 活力源化');
  });

  test('V542-03 3 格因子解析與組裝（禁去重、別名轉正、SP系相容與 extra 完整附回）', () => {
    const dup = EP.parseFactorSlots('SP スピ スピ');
    assert.deepEqual(dup, { sys: 'SP', fac1: 'スピ', fac2: 'スピ', extra: [] });
    assert.equal(EP.composeFactorSlots(dup), 'SP スピ スピ');

    const aliasAndExtra = EP.parseFactorSlots('ST系 スピード 勝負根性 柔軟性 謎因子');
    assert.deepEqual(aliasAndExtra, { sys: 'ST', fac1: 'スピ', fac2: '根性', extra: ['柔軟', '謎因子'] });
    assert.equal(EP.composeFactorSlots(aliasAndExtra), 'ST スピ 根性 柔軟 謎因子');
  });

  test('V542-04 気性/脚質正規轉正契約與選妃/查馬百科雙因子＋買入接線守門', () => {
    assert.equal(EP.normalizeTemper('荒'), '荒い');
    assert.equal(EP.normalizeTemper('超激'), '激');
    assert.equal(EP.normalizeRunningStyle('先'), '先行');
    assert.equal(EP.normalizeRunningStyle('逃'), '逃げ');
    assert.equal(EP.normalizeRunningStyle('差'), '差し');
    assert.equal(EP.normalizeRunningStyle('追'), '追込');

    const ur = fs.readFileSync('web/js/ui_ranch.js', 'utf8');
    const en = fs.readFileSync('web/js/ui_encyclopedia.js', 'utf8');
    assert.ok(ur.includes('countAbilityFactors(h) >= 2') && ur.includes('normalizeRunningStyle('));
    assert.ok(en.includes('countAbilityFactors(h) < 2') && en.includes('normalizeRunningStyle('));
  });

  test('V542-05 前端 applyCascadeRenameResult_：revActive判空防洗白 ＋ scheduleDirty局部patch與跨代防誤傷', () => {
    const ctx = {
      scheduleDirty: true,
      revisions: { ranch: '1:oldR', active: '5:keepMe' },
      ranch: [{ nameJp: '舊名', birthYear: 1972 }],
      foals: [],
      activeHorses: [
        { nameJp: '舊名', birthYear: 1972, age: 4, origin: 'JP', schedule: [{ name: '皐月賞', pinned: true }] },
        { nameJp: '真子馬', birthYear: 1975, sireRaw: '舊名', schedule: [{ name: '菊花賞', pinned: true }] },
        { nameJp: '跨代前輩', birthYear: 1965, sireRaw: '舊名', schedule: [] }
      ]
    };
    applyCascadeRenameResult_({
      ranch: [{ nameJp: '新名', birthYear: 1971 }],
      activeHorses: [{ nameJp: '新名', birthYear: 1971, age: 5, schedule: [] }],
      foals: [{ foalName: '新名', birthYear: 1971 }],
      rev: '2:newR',
      revActive: null
    }, { oldName: '舊名', newName: '新名', oldBirthYear: 1972, newBirthYear: 1971, region: 'US' }, ctx);

    assert.equal(ctx.revisions.ranch, '2:newR');
    assert.equal(ctx.revisions.active, '5:keepMe', 'null revActive must NEVER overwrite existing lock');
    assert.equal(ctx.activeHorses[0].nameJp, '新名');
    assert.equal(ctx.activeHorses[0].birthYear, 1971);
    assert.equal(ctx.activeHorses[0].age, 5);
    assert.equal(ctx.activeHorses[0].origin, 'US');
    assert.equal(ctx.activeHorses[0].schedule.length, 1, 'Unsaved schedule must NOT be wiped when scheduleDirty=true');
    assert.equal(ctx.activeHorses[1].sireRaw, '新名', 'Younger child sireRaw must cascade');
    assert.equal(ctx.activeHorses[2].sireRaw, '舊名', 'Older horse (1965 <= 1972) must NOT be corrupted');

    applyCascadeRenameResult_({
      activeHorses: [{ nameJp: '新入廄駒', birthYear: 1974, age: 2, schedule: [] }],
      revActive: '6:newA'
    }, { oldName: '母馬74', newName: '新入廄駒', oldBirthYear: 1974, newBirthYear: 1974, promoteToActive: true }, ctx);
    assert.equal(ctx.revisions.active, '6:newA');
    assert.ok(ctx.activeHorses.some((x) => x.nameJp === '新入廄駒') && ctx.activeHorses[0].schedule.length === 1);
  });

  test('V542-06 01/05 彈窗全參數下拉、extra提示、既有現役馬唯讀鎖名與0值保留＋api熱同步鎖', () => {
    const rm = fs.readFileSync('web/js/ui_ranch_modal.js', 'utf8');
    const sm = fs.readFileSync('web/js/ui_schedule_modal.js', 'utf8');
    const api = fs.readFileSync('web/js/api.js', 'utf8');
    ['rmFacSys', 'rmFac1', 'rmFac2', 'rmFacExtraHint', 'rmMinD', 'rmMaxD', 'applyCascadeRenameResult_'].forEach((tk) => {
      assert.ok(rm.includes(tk), `ui_ranch_modal.js missing ${tk}`);
    });
    assert.ok(sm.includes('keepZeroInt') && sm.includes('syncActiveLocalSafe_') && sm.includes('APP.scheduleDirty') && sm.includes('id="amName"') && sm.includes('readonly') && sm.includes('SHUN_JI_SHO_LIST'));
    assert.ok(api.includes('hot.revisions') && api.includes('APP.scheduleDirty && !confirm'));
  });

  test('V542-07 GAS 02/03 跨表原子改名契約：毛色搬03、雙路徑防撞、rowIdx>=2守門、01局部寫欄與三表跨代守門', () => {
    const g2 = fs.readFileSync('gas/02_Sheets_IO.js', 'utf8');
    const g3 = fs.readFileSync('gas/03_Sync_Repair_Menu.js', 'utf8');
    assert.ok(!g2.includes('const COAT_ABBREV_GAS_'), 'Coat table must be moved out of 02');
    assert.ok(g2.includes('runRanchRenameCascadeHookUnlocked_') && g2.includes('parseCleanInt_(h.minDist, 1600) || 1600'));
    assert.ok(g3.includes('const COAT_ABBREV_GAS_') && g3.includes('function checkRanchTargetCollisionUnlocked_'));
    assert.ok(g3.includes('function cascadeRenameReferencesUnlocked_') && g3.includes('sh01.getRange(rNum, 4, 1, 2).setValues'));
    assert.ok(g3.includes('if (rowIdx >= 2 && (didRename || didChangeYear))') && g3.includes('newRegion: newReg') && g3.includes('childY <= parentY'));
  });

  test('V542-08 GAS 01 19+11組純字串驗證(含0值與三冠勾選框)、03早退前轉正與全站V5.4.x對齊', () => {
    const g1 = fs.readFileSync('gas/01_API_Auth_Lock.js', 'utf8');
    const g3 = fs.readFileSync('gas/03_Sync_Repair_Menu.js', 'utf8');
    const api = fs.readFileSync('web/js/api.js', 'utf8');
    const idx = fs.readFileSync('web/index.html', 'utf8');
    const sw = fs.readFileSync('web/sw.js', 'utf8');
    const mf = fs.readFileSync('web/manifest.json', 'utf8');
    const dp = fs.readFileSync('.github/workflows/deploy_pages.yml', 'utf8');

    assert.ok(g1.includes('mkStrRange_(0, 10, 1)') && g1.includes('mkStrRange_(1000, 3600, 100)'));
    assert.ok(g1.includes('sh.getRange(2, 18, maxRows, 1).setDataValidation(ruleBool)'));
    assert.ok(g1.includes('.slice(0, 200)') && g1.includes('Math.max(100, sh.getLastRow() + 40)'));
    const repBody = g3.slice(g3.indexOf('function runV51MigrationAndRepair'));
    const normPos = repBody.indexOf('normalizeTemperGas_(h.temper)');
    const earlyPos = repBody.indexOf('if (!cands.length) return;');
    assert.ok(normPos > 0 && earlyPos > 0 && normPos < earlyPos, 'Repair norm call must run BEFORE early return inside runV51MigrationAndRepair');
    assert.ok(/V5\.4\.[2-9]/.test(g1) && g3.includes('19組') && g3.includes('11組'));
    assert.ok(/V5\.(4\.[2-9]|5\.[0-9])/.test(api) && /V5\.(4\.[2-9]|5\.[0-9])/.test(idx) && /wp10-v5(4[2-9]|5[0-9])-/.test(sw) && sw.includes('./js/engine_params.js'));
    assert.ok(/V5\.(4\.[2-9]|5\.[0-9])/.test(mf) && /V5\.(4\.[2-9]|5\.[0-9])/.test(dp) && /\b(75|[89]\d|1\d\d)-Group\b/.test(dp));
  });
}
