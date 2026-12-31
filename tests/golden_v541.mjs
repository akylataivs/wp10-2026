/**
 * WP10 2026 V5.4.1 — 新增 9 組守門回歸測試 (V541-01 ~ V541-09)
 * 涵蓋：體積/DAG/零DOM、無連字號幼名與GAS對齊、10+實戰馬名諧音與拍數、非字首主力與05防蒸發、
 * 雙段系統特性推算與產駒預判、發音解耦與合法HTML5、牧場/選妃/百科/指揮/五十音介面、全站5頁生年篩選與雙向排序
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  stripFoalYearForTts, tokenizeKanaMoras, kanaToZhPhonetic, renderRichHorseNameHtml, GOJUON_SECTIONS
} from '../web/js/engine_kana.js';
import {
  formatTemporaryFoalName, isJapaneseOrigin, toggleAceTagInNote, isAceHorse,
  predictEstablishTrait, predictOffspringEstablishTrait, renderTraitTransitionHtml, renderOffspringTraitBadgeHtml
} from '../web/js/engine_graph.js';

const MOJI_RE = /(?:\u00f0\u009f|\u00f0\u0178|\u00c3[\u0080-\u00bf]|\uFFFD)/;

export function runV541Tests(test, MOCK_CTX) {
  test('V541-01 新增模組體積、零DOM、嚴格DAG、零BOM/Mojibake 與 GAS 純BMP紅線', () => {
    const caps = [
      ['web/js/engine_kana.js', 38912], ['web/js/ui_kana_panel.js', 38912],
      ['web/js/engine_dict.js', 20000], ['web/js/engine_graph.js', 28672],
      ['web/js/engine_pedigree.js', 30720], ['web/js/api.js', 38912],
      ['web/js/ui_my_ranch.js', 38912], ['web/js/ui_ranch.js', 38912],
      ['web/js/ui_ranch_modal.js', 38912], ['web/js/ui_encyclopedia.js', 38912],
      ['web/js/ui_commander.js', 38912], ['web/js/ui_schedule.js', 38912],
      ['web/js/ui_admin.js', 38912], ['gas/01_API_Auth_Lock.js', 35840],
      ['gas/02_Sheets_IO.js', 35840], ['tests/golden_v541.mjs', 45000]
    ];
    caps.forEach(([p, cap]) => {
      const sz = fs.statSync(p).size;
      assert.ok(sz <= cap, `${p} exceeds cap: ${sz} > ${cap}`);
      const raw = fs.readFileSync(p, 'utf8');
      assert.ok(!raw.startsWith('\uFEFF'), `BOM found in ${p}`);
      assert.ok(!MOJI_RE.test(raw), `Mojibake found in ${p}`);
      if (p.startsWith('gas/')) {
        for (const ch of raw) assert.ok(ch.codePointAt(0) <= 0xFFFF, `4-byte char in ${p}`);
      }
    });
    const ekSrc = fs.readFileSync('web/js/engine_kana.js', 'utf8');
    assert.ok(!/document\.|window\./.test(ekSrc), 'engine_kana.js must be zero-DOM');
    assert.ok(!ekSrc.includes('engine_graph.js') && !ekSrc.includes('engine_pedigree.js'), 'engine_kana.js must follow DAG');
  });

  test('V541-02 未命名幼駒無連字號「母馬72」、1972預設起始年與 GAS 01/02 同源去連字號', () => {
    assert.equal(formatTemporaryFoalName('マイチャーマー', 1972), 'マイチャーマー72');
    assert.equal(isJapaneseOrigin({ nameJp: 'マイチャーマー72' }, MOCK_CTX), true);
    assert.equal(isJapaneseOrigin({ nameJp: 'マイチャーマー-72' }, MOCK_CTX), true);
    assert.equal(isJapaneseOrigin({ nameJp: 'Model 72', nameEn: 'Model 72' }, MOCK_CTX), false);
    const g1 = fs.readFileSync('gas/01_API_Auth_Lock.js', 'utf8');
    const g2 = fs.readFileSync('gas/02_Sheets_IO.js', 'utf8');
    assert.ok(!g1.includes("damRaw + '-' +"), 'gas/01 must not append hyphen');
    assert.ok(!g2.includes("dam + '-' +") && !g2.includes("damRaw + '-' +"), 'gas/02 must not append hyphen');
    const api = fs.readFileSync('web/js/api.js', 'utf8');
    const idx = fs.readFileSync('web/index.html', 'utf8');
    assert.ok((api.includes("lsGet('wp10_v5_year', '1968')") || api.includes("lsGet('wp10_v5_year', '1972')")) && (idx.includes('value="1968"') || idx.includes('value="1972"')));
  });

  test('V541-03 10+ 組實戰代表馬名 TTS 清洗、音拍切分與繁中諧音黃金鎖定', () => {
    assert.equal(stripFoalYearForTts('マイチャーマー72'), 'マイチャーマー');
    assert.equal(stripFoalYearForTts('マイチャーマー-72'), 'マイチャーマー');
    assert.equal(stripFoalYearForTts('Model 72'), 'Model 72');
    assert.equal(stripFoalYearForTts('Secretariat73'), 'Secretariat73');

    const samples = [
      ['マイチャーマー72', 6, '瑪伊查—瑪—'],
      ['マイチャーマー-72', 6, '瑪伊查—瑪—'],
      ['トキノミノル', 6, '托奇諾米諾魯'],
      ['ディープインパクト', 8, '迪—普伊恩帕庫托'],
      ['シュヴァルグラン', 6, '修瓦魯古拉恩'],
      ['フォーティナイナー', 7, '佛—提那伊那—'],
      ['オグリキャップ', 6, '歐古里恰‧普'],
      ['スペシャルウィーク', 7, '蘇佩夏魯威—庫'],
      ['シェイクスピア', 6, '謝伊庫蘇皮阿'],
      ['アキラエルベス', 7, '阿奇拉耶魯貝蘇']
    ];
    samples.forEach(([nm, expectMoras, expectZh]) => {
      const clean = stripFoalYearForTts(nm);
      const moras = tokenizeKanaMoras(clean).filter((m) => m.speakable);
      assert.equal(moras.length, expectMoras, `Mora count mismatch for ${nm}: got ${moras.length}`);
      assert.equal(kanaToZhPhonetic(nm), expectZh, `Zh phonetic mismatch for ${nm}: got ${kanaToZhPhonetic(nm)}`);
    });
    assert.equal(kanaToZhPhonetic('Model 72'), '');
    assert.equal(GOJUON_SECTIONS.length, 3);
  });

  test('V541-04 09轉01非字首[👑主力]清除防殘留「｜」＋ GAS 02 _noteOnly 單格原子與 SC.dirty 雙向代理', () => {
    const promoted1 = '09幼駒庫轉入｜印:◎4｜[👑主力] 評語';
    const promoted2 = '09幼駒庫轉入｜[👑主力]';
    assert.equal(isAceHorse({ note: promoted1 }), true);
    assert.equal(toggleAceTagInNote(promoted1, false), '09幼駒庫轉入｜印:◎4｜評語');
    assert.equal(toggleAceTagInNote(promoted2, false), '09幼駒庫轉入');
    assert.equal(toggleAceTagInNote('備註', true), '[👑主力] 備註');

    const g2 = fs.readFileSync('gas/02_Sheets_IO.js', 'utf8');
    assert.ok(g2.includes('horse._noteOnly === true') && g2.includes('if (rowIdx < 2)') && g2.includes('getRange(rowIdx, 32)'));
    const sc = fs.readFileSync('web/js/ui_schedule.js', 'utf8');
    assert.ok(sc.includes('get dirty()') && sc.includes('APP.scheduleDirty'));
    const api = fs.readFileSync('web/js/api.js', 'utf8');
    assert.ok(api.includes('scheduleDirty: false') && api.includes('!APP.scheduleDirty'));
  });

  test('V541-05 系統特性雙段預判 Layer 1/2A/2B/2C/3（含缺欄位補查與誠實推估分級）', () => {
    const pEst = predictEstablishTrait({ nameJp: 'ナスルーラ' }, MOCK_CTX);
    assert.equal(pEst.status, 'ESTABLISHED');
    assert.equal(pEst.certainty, 'CERTAIN');

    const pNd = predictEstablishTrait({ nameJp: 'ノーザンダンサー' }, MOCK_CTX);
    assert.equal(pNd.status, 'LOCKED_SP');
    assert.equal(pNd.targetType, 'SP');

    const pNb = predictEstablishTrait({ nameJp: 'ネヴァーベンド' }, MOCK_CTX);
    assert.equal(pNb.status, 'BAN_ST');
    assert.equal(pNb.currentType, 'SP');

    const pSg = predictEstablishTrait({ nameJp: 'サーゲイロード' }, MOCK_CTX);
    assert.equal(pSg.status, 'AUTO_ST');
    assert.equal(pSg.targetType, 'ST');

    const pSw = predictEstablishTrait({ nameJp: 'サドラーズウェルズ' }, MOCK_CTX);
    assert.equal(pSw.status, 'CONDITIONAL');

    const pHalo = predictEstablishTrait({ nameJp: 'ヘイロー' }, MOCK_CTX);
    assert.equal(pHalo.status, 'LOCKED_SP');

    // Layer 3: 父系SP優先（不因母父ST直接降級）、父系無看自身スピ因子優先於母父、誠實標示推估
    const fictSpHorse = { nameJp: '架空父SP子', sex: '牡', sireRaw: 'ナスルーラ', damRaw: 'リボー娘' };
    const fictSp = predictEstablishTrait(fictSpHorse, MOCK_CTX);
    assert.equal(fictSp.status, 'EST_SP');
    assert.equal(fictSp.certainty, 'ESTIMATED');
    assert.ok(fictSp.label.includes('推估'));

    const fictOwnSp = predictEstablishTrait({ nameJp: '架空無系スピ子', sex: '牡', sireRaw: 'ヒンドスタン', factorsRaw: 'スピ' }, MOCK_CTX);
    assert.equal(fictOwnSp.status, 'EST_SP');
    assert.equal(fictOwnSp.certainty, 'ESTIMATED');

    const fictConflict = predictEstablishTrait({ nameJp: '架空父SP帶スタ', sex: '牡', sireRaw: 'ナスルーラ', factorsRaw: 'スタ' }, MOCK_CTX);
    assert.equal(fictConflict.status, 'CONDITIONAL');
    assert.ok(renderTraitTransitionHtml(fictSpHorse, MOCK_CTX).includes('推估⚡SP'));
  });

  test('V541-06 產駒確立預判完整串接父馬未來轉性（Sir Gaylord / Never Bend / Sadler / 母父繼承）', () => {
    const damSp = { nameJp: '測試SP母', birthYear: 1970, sex: '牝', sireRaw: 'ナスルーラ' };
    const damSt = { nameJp: '測試ST母', birthYear: 1970, sex: '牝', sireRaw: 'リボー' };

    const oSg = predictOffspringEstablishTrait({ nameJp: 'サーゲイロード' }, damSp, MOCK_CTX);
    assert.equal(oSg.level, 'danger');
    assert.ok(oSg.label.includes('轉ST'));

    const oNb = predictOffspringEstablishTrait({ nameJp: 'ネヴァーベンド' }, damSp, MOCK_CTX);
    assert.equal(oNb.level, 'warn');
    assert.ok(oNb.label.includes('禁手動確立'));

    const oSw = predictOffspringEstablishTrait({ nameJp: 'サドラーズウェルズ' }, damSp, MOCK_CTX);
    assert.equal(oSw.level, 'warn');

    const oBmsSp = predictOffspringEstablishTrait({ nameJp: '架空無系父', sireRaw: 'ヒンドスタン' }, damSp, MOCK_CTX);
    assert.equal(oBmsSp.level, 'sp');
    assert.ok(oBmsSp.label.includes('母父SP'));

    const oBmsSt = predictOffspringEstablishTrait({ nameJp: '架空無系父', sireRaw: 'ヒンドスタン' }, damSt, MOCK_CTX);
    assert.equal(oBmsSt.level, 'danger');
    assert.ok(renderOffspringTraitBadgeHtml({ nameJp: 'サーゲイロード' }, damSp, MOCK_CTX).includes('b-st'));
  });

  test('V541-07 發音解耦、合法HTML5 <span> phrasing、全域諧音CSS、SW新殼層與看門狗契約', () => {
    const html = renderRichHorseNameHtml('マイチャーマー72', 'My Charmer', { jp: 'マイチャーマー72' }, { withTts: true });
    assert.ok(!html.includes('<div'), 'Must use phrasing <span>, NEVER <div> inside <strong>');
    assert.ok(html.includes('tts-name-block') && html.includes('tts-karaoke') && html.includes('data-ci="0"') && html.includes('zh-phonetic'));

    const api = fs.readFileSync('web/js/api.js', 'utf8');
    assert.ok(api.includes('e.preventDefault()') && api.includes('e.stopPropagation()') && api.includes('capture: true'));
    assert.ok(api.includes('playSessionId') && api.includes('watchdogMs') && api.includes('hide-zh-phonetic'));

    const sw = fs.readFileSync('web/sw.js', 'utf8');
    assert.ok(sw.includes('./js/engine_kana.js') && sw.includes('./js/ui_kana_panel.js'));

    const ur = fs.readFileSync('web/js/ui_ranch.js', 'utf8');
    const en = fs.readFileSync('web/js/ui_encyclopedia.js', 'utf8');
    assert.ok(!ur.includes('<strong class="br-exp"'), 'ui_ranch must detach br-exp from horse name');
    assert.ok(!en.includes('<strong class="en-exp"'), 'ui_encyclopedia must detach en-exp from horse name');
  });

  test('V541-08 牧場主力聯動、選妃3表聚合置頂主力、百科確立篩選、指揮中心雙段預警與五十音管理頁', () => {
    const mr = fs.readFileSync('web/js/ui_my_ranch.js', 'utf8');
    const ur = fs.readFileSync('web/js/ui_ranch.js', 'utf8');
    const en = fs.readFileSync('web/js/ui_encyclopedia.js', 'utf8');
    const cm = fs.readFileSync('web/js/ui_commander.js', 'utf8');
    const ad = fs.readFileSync('web/js/ui_admin.js', 'utf8');
    assert.ok(mr.includes('mr-ace-act') && mr.includes('mr-ace-01') && mr.includes('mr-ace-09') && mr.includes('_noteOnly: true'));
    assert.ok(ur.includes('aceOwnSires') && ur.includes('自家主力種馬／預備種馬') && ur.includes('brOnlyAce'));
    assert.ok(en.includes('EST_SP') && en.includes('NO_EST_ST') && en.includes('renderTraitTransitionHtml'));
    assert.ok(cm.includes('predictEstablishTrait'));
    assert.ok(ad.includes('renderKanaAdminPanel') && ad.includes('日語＆五十音'));
  });

  test('V541-09 全站 5 頁生年篩選選擇與雙向生年排序（year_desc / year_asc 或對等鍵）＋ 五十音次排序與 38KB 紅線', () => {
    const checks = [
      ['web/js/ui_my_ranch.js', ['mrYearFilter', 'year_desc', 'year_asc', 'compareGojuon']],
      ['web/js/ui_ranch.js', ['brOwnYearF', 'brExactYear', 'year_desc', 'year_asc', 'compareGojuon']],
      ['web/js/ui_encyclopedia.js', ['enExactYear', 'year_desc', "E.sortBy === 'year'", 'compareGojuon']],
      ['web/js/ui_schedule.js', ['scYearF', 'scSortSel', 'year_desc', 'year_asc', 'compareGojuon']],
      ['web/js/ui_admin.js', ['adAncYear', 'year_desc', 'year_asc', 'compareGojuon']]
    ];
    checks.forEach(([fp, tokens]) => {
      assert.ok(fs.statSync(fp).size <= 38912, `${fp} exceeds 38KB`);
      const src = fs.readFileSync(fp, 'utf8');
      tokens.forEach((tk) => assert.ok(src.includes(tk), `${fp} missing birthYear filter/sort token: ${tk}`));
    });
  });
}
