// WP10 2026 V6.0.3 — 生年＋母馬名雙鍵認馬＋消除現役卡舊👑主力王牌殘影＋批次角色隨時重調 回歸測試 (V603-01~07)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { isAceHorse } from '../web/js/engine_dict.js';
import { buildSystemRoleSuggestions } from '../web/js/ui_my_ranch_ext.js';
import { findLiveSameFoalMatches } from '../web/js/ui_ranch_modal.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;
const PII_RE = /[A-Za-z0-9._%+-]+@gmail\.com|wp10_[0-9a-f]{16,}/i;

const mkCtx603 = () => ({
  preset: 'presetA', gameYear: 1972, editWindow: 'AFTER_APR', langMode: 'ps5', editFlowMode: true,
  systems: [], ancestors: [], breedingParams: [],
  scheduleParams: [{ key: 'ANCESTOR_FOUNDER_NAME', value: 'トキノミノル' }],
  ranch: [
    { nameJp: 'アキラアデュー', birthYear: 1969, sex: '牡', editLocation: '自家架空', sireRaw: 'トキノミノル', damRaw: 'パロクサイド', ranchStatus: '現役中', spGrade: 'B', shunpatsu: 'S', konjo: 'A+', power: 'S+', junan: 'S', seishin: 'C', kashikosa: 'B', kenko: 'S+', shun: 8, ji: 7, sho: 5, note: '[角:備援]' },
    { nameJp: '舊檔封存同胎', birthYear: 1969, sex: '牡', editLocation: '自家架空', sireRaw: 'トキノミノル', damRaw: 'パロクサイド', ranchStatus: '舊檔封存', note: '' },
    { nameJp: '重複胎A', birthYear: 1971, sex: '牡', editLocation: '自家架空', sireRaw: 'トキノミノル', damRaw: 'タイホープ', ranchStatus: '幼駒', note: '' },
    { nameJp: '重複胎B', birthYear: 1971, sex: '牡', editLocation: '自家架空', sireRaw: 'トキノミノル', damRaw: 'タイホープ', ranchStatus: '現役中', note: '' },
    { nameJp: '史實參考馬', birthYear: 1969, sex: '牝', editLocation: '競走馬Edit', sireRaw: 'Forli', damRaw: 'Thong', ranchStatus: '在籍中', spGrade: '79', note: '' }
  ],
  activeHorses: [], foals: [], master: [], extAncestors: []
});

export function runV603Tests(test) {
  test('V603-01 全 7 檔體積紅線(gas<=35KB / engine_dict<=20KB / web<=38KB)、GAS純BMP、Zero-DOM與零BOM/Moji/PII', () => {
    const caps = [
      ['gas/02_Sheets_IO.js', 35840],
      ['gas/04_Batch_Actions.js', 35840],
      ['web/js/engine_dict.js', 20000],
      ['web/js/ui_strategy_bar.js', 38912],
      ['web/js/ui_my_ranch_ext.js', 38912],
      ['web/js/ui_ranch_modal.js', 38912],
      ['tests/golden_v603.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p}: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF') && !MOJI_RE.test(raw) && !PII_RE.test(raw), p);
      if (p.startsWith('gas/')) {
        for (const ch of raw) assert.ok(ch.codePointAt(0) <= 0xFFFF, `4-byte char in ${p}`);
      }
    });
    assert.ok(!/\b(document|window)\./.test(fs.readFileSync('web/js/engine_dict.js', 'utf8')));
  });

  test('V603-02 isAceHorse 修正：明確設為 [角:備援] 等非王牌時不被舊 05 表「👑主力王牌」硬蓋成主力', () => {
    assert.equal(isAceHorse({ role: '👑主力王牌', note: '[角:備援]' }), false);
    assert.equal(isAceHorse({ role: '👑主力王牌', note: '[角:清倉]' }), false);
    assert.equal(isAceHorse({ role: '👑主力王牌', note: '' }), true, 'Legacy 05-sheet without explicit role still counts as ace');
    assert.equal(isAceHorse({ role: '自動', note: '[角:王牌]' }), true);
    assert.equal(isAceHorse({ role: 'W1', note: '[角:備援]' }), true, 'Manual W1 override takes precedence');
  });

  test('V603-03 批次角色調整支援「隨時可重調」：預設僅未設、帶 includeAssigned 可重調全頁已設馬與史實馬', () => {
    const ctx = mkCtx603();
    const onlyUnset = buildSystemRoleSuggestions(ctx.ranch, ctx);
    assert.ok(!onlyUnset.some((x) => x.nameJp === 'アキラアデュー'), 'Default keeps legacy unset-only behavior');
    const allOwn = buildSystemRoleSuggestions(ctx.ranch, ctx, { includeAssigned: true });
    assert.ok(allOwn.some((x) => x.nameJp === 'アキラアデュー' && x.curRole === '備援'), 'includeAssigned must expose already-assigned horses for re-editing');
    const allWithHist = buildSystemRoleSuggestions(ctx.ranch, ctx, { includeAssigned: true, includeHistorical: true });
    assert.ok(allWithHist.some((x) => x.nameJp === '史實參考馬'), 'includeHistorical must expose historical horses');
  });

  test('V603-04 前端同胎偵測：排除舊檔封存、命中單胎給改名覆寫提示、命中多胎攔截提醒', () => {
    const ctx = mkCtx603();
    const hit1 = findLiveSameFoalMatches(1969, 'パロクサイド(USA)', null, ctx);
    assert.equal(hit1.length, 1);
    assert.equal(hit1[0].nameJp, 'アキラアデュー', 'Must ignore 舊檔封存 and match live foal ignoring (USA)');
    const hit2 = findLiveSameFoalMatches(1971, 'タイホープ', null, ctx);
    assert.equal(hit2.length, 2, 'Must detect duplicate live foals');
    assert.equal(findLiveSameFoalMatches(1971, '不明', null, ctx).length, 0, 'Must ignore invalid placeholder dam');
  });

  test('V603-05 GAS 雙鍵認馬實碼沙盒驗證：生年＋母馬名自動改名追蹤、保留舊角色/印記/繁殖欄、排除封存與攔截多胎', () => {
    const g4 = fs.readFileSync('gas/04_Batch_Actions.js', 'utf8');
    const sandbox = {
      normKey_: (s) => String(s || '').trim().replace(/[\(（]\s*(?:USA|GB|IRE|FR|JPN)\s*[\)）]/gi, '').toLowerCase().replace(/[\s.\-'’·・()（）\[\]]/g, ''),
      parseCleanInt_: (v, d) => { const n = parseInt(String(v ?? '').replace(/[,\s]/g, ''), 10); return isNaN(n) ? (d || 0) : n; },
      cleanMojibakeText_: (s) => String(s || '').trim(),
      toggleAceTagInNoteGas_: (n, en) => { const c = String(n || '').replace(/\[\uD83D\uDC51主力\]\s*/g, '').trim(); return en ? ('[\uD83D\uDC51主力]' + (c ? ' ' + c : '')) : c; },
      findRowByNameYear_: (sh, nm, yr) => {
        const idx = sh._rows.findIndex((r) => sandbox.normKey_(r[0]) === sandbox.normKey_(nm) && (!yr || Number(r[1]) === Number(yr)));
        return idx >= 0 ? idx + 2 : -1;
      },
      readRanchSheet_: (ss) => ss._ranchObjs
    };
    vm.createContext(sandbox);
    vm.runInContext(g4, sandbox);

    const mkRow = (name, yr, dam, status) => {
      const a = new Array(16).fill('');
      a[0] = name; a[1] = yr; a[4] = dam; a[15] = status;
      return a;
    };
    const fakeSheet = {
      _rows: [
        mkRow('アキラ舊名', 1972, 'タイホープ', '現役中'),
        mkRow('アキラ舊檔封存', 1972, 'タイホープ', '舊檔封存'),
        mkRow('重複A', 1973, 'グランス', '幼駒'),
        mkRow('重複B', 1973, 'グランス', '現役中')
      ],
      getLastRow() { return this._rows.length + 1; },
      getLastColumn() { return 16; },
      getRange(r, c, nr, nc) { return { getValues: () => this._rows.slice(r - 2, r - 2 + nr).map((row) => row.slice(c - 1, c - 1 + nc)) }; }
    };
    const fakeSs = {
      _ranchObjs: [
        { nameJp: 'アキラ舊名', birthYear: 1972, damRaw: 'タイホープ', sireRaw: 'トキノミノル', femaleFamily: '名牝系A', subOutput: 8, coat: '黒鹿毛', note: '[\uD83D\uDC51主力] [印:★] [角:王牌]' }
      ]
    };

    const r1 = sandbox.resolveRanchUpsertTargetUnlocked_(fakeSs, fakeSheet, { nameJp: 'アキラ新名', birthYear: 1972, damRaw: 'タイホープ(USA)', spGrade: 'A', note: '重玩改名' }, null);
    assert.equal(r1.matchedBy, 'birth_dam');
    assert.equal(r1.rowIdx, 2);
    assert.equal(r1.renamedFrom, 'アキラ舊名');
    assert.equal(r1.horse.femaleFamily, '名牝系A', 'Must preserve previous femaleFamily');
    assert.equal(r1.horse.subOutput, 8, 'Must preserve previous subOutput when incoming is empty/0');
    assert.ok(r1.horse.note.includes('[印:★]') && r1.horse.note.includes('[角:王牌]') && r1.horse.note.includes('[\uD83D\uDC51主力]'), 'Must preserve ace/mark/role tags');

    const r2 = sandbox.resolveRanchUpsertTargetUnlocked_(fakeSs, fakeSheet, { nameJp: '新馬73', birthYear: 1973, damRaw: 'グランス' }, null);
    assert.equal(r2.conflict, true, 'Must refuse blind overwrite when >=2 live rows share birthYear+damRaw');
  });

  test('V603-06 雙向同步主力＋現役卡波次去殘影契約＋02表與ui_ranch_modal整合檢查', () => {
    const sb = fs.readFileSync('web/js/ui_strategy_bar.js', 'utf8');
    const ext = fs.readFileSync('web/js/ui_my_ranch_ext.js', 'utf8');
    const g2 = fs.readFileSync('gas/02_Sheets_IO.js', 'utf8');
    const rm = fs.readFileSync('web/js/ui_ranch_modal.js', 'utf8');
    assert.ok(sb.includes('syncAceForRole_') && sb.includes('aceCleared'), 'Role change away from 王牌 must clear legacy [👑主力]');
    assert.ok(ext.includes('syncActiveCardWaveBadge_') && ext.includes('resolveActiveHorseWave') && ext.includes('sugApplySysDiff'));
    assert.ok(g2.includes('resolveRanchUpsertTargetUnlocked_') && g2.includes('out.matchedBy'));
    assert.ok(rm.includes('findLiveSameFoalMatches') && rm.includes('rmSameFoalHint') && rm.includes('_allowDuplicateFoal'));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0; console.log('=== WP10 2026 V6.0.3 Suite ===');
  runV603Tests((id, fn) => { fn(); n++; console.log(`  [PASS] ${id}`); });
  console.log(`\nALL ${n} V6.0.3 TESTS PASSED!`);
}
