/**
 * WP10 2026 V6.0.7-P1 — Pure Zero-DOM Engine：engine_kana.js
 * 職責：
 * 1. 日文馬名發音尾碼年份清洗 stripFoalYearForTts（支援 母馬72 與 母馬-72，不誤傷純英文名數字）
 * 2. 音拍切分 tokenizeKanaMoras（拗音合 1 拍、促音/長音獨立計拍，精準寫入 data-ci 對齊 onboundary）
 * 3. 片/平假名繁體中文諧音轉譯 kanaToZhPhonetic / toZhPhonetic（支援清音/濁音/半濁音/拗音/外來語擴展音）
 * 4. 合法 HTML5 Phrasing Elements 富馬名渲染 renderRichHorseNameHtml（買入外國馬英文副名自動掛 .name-sub-en-owned 亮黃放大）
 * 5. 五十音互動練習表結構化資料 GOJUON_SECTIONS
 */

import { escHtml } from './engine_dict.js';

const KANA_RE = /[\u3040-\u30ff]/;
const JP_FOAL_YEAR_RE = /([\u3040-\u30ff\u4e00-\u9fafー])-?\d{2}$/;
const SMALL_COMBINE_RE = /^[ァィゥェォャュョヮぁぃぅぇぉゃゅょゎ]$/;

function toKata(str) {
  return String(str || '').replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
}

export function stripFoalYearForTts(str) {
  const s = String(str || '').trim();
  if (!s) return '';
  return s.replace(JP_FOAL_YEAR_RE, '$1').trim();
}

export function tokenizeKanaMoras(rawStr) {
  const s = String(rawStr || '');
  const tokens = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    const next = i + 1 < s.length ? s[i + 1] : '';
    let text = ch;
    let len = 1;
    if (next && SMALL_COMBINE_RE.test(next) && KANA_RE.test(ch) && ch !== 'ッ' && ch !== 'っ' && ch !== 'ー') {
      text = ch + next;
      len = 2;
    }
    const speakable = /[A-Za-z0-9\u3040-\u30ff\u4e00-\u9fafー]/.test(text);
    tokens.push({ text, ci: i, len, speakable });
    i += len;
  }
  return tokens;
}

const KANA2_ZH = {
  'キャ':'恰','キュ':'丘','キョ':'喬','シャ':'夏','シュ':'修','ショ':'肖',
  'チャ':'查','チュ':'丘','チョ':'喬','ニャ':'尼亞','ニュ':'紐','ニョ':'尼約',
  'ヒャ':'希亞','ヒュ':'休','ヒョ':'希約','ミャ':'米亞','ミュ':'謬','ミョ':'米約',
  'リャ':'里亞','リュ':'流','リョ':'里約','ギャ':'嘎亞','ギュ':'古優','ギョ':'哥約',
  'ジャ':'賈','ジュ':'朱','ジョ':'喬','ビャ':'比亞','ビュ':'比優','ビョ':'比約',
  'ピャ':'皮亞','ピュ':'皮優','ピョ':'皮約',
  'ヴァ':'瓦','ヴィ':'維','ヴェ':'韋','ヴォ':'沃','ヴュ':'維優',
  'ファ':'法','フィ':'菲','フェ':'費','フォ':'佛','フュ':'夫優',
  'ティ':'提','ディ':'迪','トゥ':'圖','ドゥ':'杜','テュ':'提優','デュ':'杜優',
  'チェ':'切','シェ':'謝','ジェ':'傑','ウィ':'威','ウェ':'韋','ウォ':'沃',
  'ツァ':'察','ツィ':'齊','ツェ':'采','ツォ':'錯','クァ':'夸','クィ':'奎','クェ':'奎','クォ':'闊',
  'グァ':'瓜','イェ':'耶','スィ':'西','ズィ':'茲'
};

const KANA1_ZH = {
  'ア':'阿','イ':'伊','ウ':'烏','エ':'耶','オ':'歐',
  'カ':'卡','キ':'奇','ク':'庫','ケ':'凱','コ':'可',
  'サ':'薩','シ':'西','ス':'蘇','セ':'塞','ソ':'索',
  'タ':'塔','チ':'奇','ツ':'茲','テ':'特','ト':'托',
  'ナ':'那','ニ':'尼','ヌ':'努','ネ':'內','ノ':'諾',
  'ハ':'哈','ヒ':'希','フ':'夫','ヘ':'黑','ホ':'霍',
  'マ':'瑪','ミ':'米','ム':'姆','メ':'梅','モ':'莫',
  'ヤ':'亞','ユ':'優','ヨ':'約',
  'ラ':'拉','リ':'里','ル':'魯','レ':'雷','ロ':'羅',
  'ワ':'瓦','ヲ':'歐','ン':'恩',
  'ガ':'嘎','ギ':'吉','グ':'古','ゲ':'蓋','ゴ':'哥',
  'ザ':'札','ジ':'吉','ズ':'茲','ゼ':'澤','ゾ':'佐',
  'ダ':'達','ヂ':'吉','ヅ':'茲','デ':'德','ド':'多',
  'バ':'巴','ビ':'比','ブ':'布','ベ':'貝','ボ':'波',
  'パ':'帕','ピ':'皮','プ':'普','ペ':'佩','ポ':'波',
  'ヴ':'烏',
  'ァ':'阿','ィ':'伊','ゥ':'烏','ェ':'耶','ォ':'歐',
  'ャ':'亞','ュ':'優','ョ':'約','ヮ':'瓦',
  'ッ':'‧','ー':'—'
};

export function kanaToZhPhonetic(rawStr) {
  const clean = stripFoalYearForTts(rawStr);
  if (!clean || !KANA_RE.test(clean)) return '';
  const k = toKata(clean);
  let out = '';
  let i = 0;
  while (i < k.length) {
    const pair = k.slice(i, i + 2);
    if (pair.length === 2 && KANA2_ZH[pair]) {
      out += KANA2_ZH[pair];
      i += 2;
      continue;
    }
    const ch = k[i];
    if (KANA1_ZH[ch]) {
      out += KANA1_ZH[ch];
    } else if (/[\s・·\-／/]/.test(ch)) {
      out += ' ';
    } else if (/[\u4e00-\u9faf]/.test(ch)) {
      out += ch;
    }
    i += 1;
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

export const toZhPhonetic = kanaToZhPhonetic;

export function renderRichHorseNameHtml(primary, secondary = '', meta = {}, opts = {}) {
  const pri = String(primary || '').trim();
  const sec = String(secondary || '').trim();
  const rawSay = (meta && meta.jp) ? meta.jp : pri;
  const cleanSay = stripFoalYearForTts(rawSay);
  const isOwnedForeignEn = Boolean(sec && !KANA_RE.test(sec) && /[A-Za-z]/.test(sec));
  const subCls = isOwnedForeignEn ? 'name-sub name-sub-en-owned' : 'name-sub';
  const subHtml = sec ? `<span class="${subCls}">${escHtml(sec)}</span>` : '';

  if (!opts.withTts) {
    return `${escHtml(pri)}${subHtml}`;
  }

  const kanaSrc = KANA_RE.test(pri) ? pri : (KANA_RE.test(sec) ? sec : (KANA_RE.test(rawSay) ? rawSay : ''));
  const zh = (opts.showZhPhonetic !== false && kanaSrc) ? kanaToZhPhonetic(kanaSrc) : '';
  const zhHtml = zh ? `<span class="zh-phonetic">${escHtml(zh)}</span>` : '';

  let priInner = escHtml(pri);
  if (KANA_RE.test(pri)) {
    const sayForPri = stripFoalYearForTts(pri);
    const tail = pri.slice(sayForPri.length);
    const moras = tokenizeKanaMoras(sayForPri);
    const moraSpans = moras.map((m) => (
      m.speakable
        ? `<span class="k-mora" data-ci="${m.ci}">${escHtml(m.text)}</span>`
        : `<span class="k-sep">${escHtml(m.text)}</span>`
    )).join('');
    priInner = `<span class="tts-karaoke" data-say="${escHtml(sayForPri)}" title="點擊發音並逐拍高亮">${moraSpans}${tail ? `<span class="k-tail">${escHtml(tail)}</span>` : ''}</span>`;
  } else if (cleanSay) {
    priInner = `<span class="tts-karaoke" data-say="${escHtml(cleanSay)}" title="點擊播放馬名發音">${escHtml(pri)}</span>`;
  }

  const btnHtml = cleanSay
    ? `<button type="button" class="tts-btn" data-say="${escHtml(cleanSay)}" title="播放馬名發音">🔊</button>`
    : '';

  return `<span class="tts-name-block"><span class="tts-name-row">${priInner}${btnHtml}</span>${subHtml}${zhHtml}</span>`;
}

function mkRow(id, label, items) {
  return {
    id,
    label,
    cells: items.map(([kata, hira, romaji]) => ({
      kata, hira, romaji, zh: kata ? kanaToZhPhonetic(kata) : ''
    }))
  };
}

export const GOJUON_SECTIONS = [
  {
    key: 'seion',
    title: '清音（46音）',
    rows: [
      mkRow('a', 'ア行', [['ア','あ','a'],['イ','い','i'],['ウ','う','u'],['エ','え','e'],['オ','お','o']]),
      mkRow('ka', 'カ行', [['カ','か','ka'],['キ','き','ki'],['ク','く','ku'],['ケ','け','ke'],['コ','こ','ko']]),
      mkRow('sa', 'サ行', [['サ','さ','sa'],['シ','し','shi'],['ス','す','su'],['セ','せ','se'],['ソ','そ','so']]),
      mkRow('ta', 'タ行', [['タ','た','ta'],['チ','ち','chi'],['ツ','つ','tsu'],['テ','て','te'],['ト','と','to']]),
      mkRow('na', 'ナ行', [['ナ','な','na'],['ニ','に','ni'],['ヌ','ぬ','nu'],['ネ','ね','ne'],['ノ','の','no']]),
      mkRow('ha', 'ハ行', [['ハ','は','ha'],['ヒ','ひ','hi'],['フ','ふ','fu'],['ヘ','へ','he'],['ホ','ほ','ho']]),
      mkRow('ma', 'マ行', [['マ','ま','ma'],['ミ','み','mi'],['ム','む','mu'],['メ','め','me'],['モ','も','mo']]),
      mkRow('ya', 'ヤ行', [['ヤ','や','ya'],['','',''],['ユ','ゆ','yu'],['','',''],['ヨ','よ','yo']]),
      mkRow('ra', 'ラ行', [['ラ','ら','ra'],['リ','り','ri'],['ル','る','ru'],['レ','れ','re'],['ロ','ろ','ro']]),
      mkRow('wa', 'ワ行', [['ワ','わ','wa'],['','',''],['ヲ','を','o'],['','',''],['ン','ん','n']])
    ]
  },
  {
    key: 'dakuon',
    title: '濁音・半濁音（25音）',
    rows: [
      mkRow('ga', 'ガ行', [['ガ','が','ga'],['ギ','ぎ','gi'],['グ','ぐ','gu'],['ゲ','げ','ge'],['ゴ','ご','go']]),
      mkRow('za', 'ザ行', [['ザ','ざ','za'],['ジ','じ','ji'],['ズ','ず','zu'],['ゼ','ぜ','ze'],['ゾ','ぞ','zo']]),
      mkRow('da', 'ダ行', [['ダ','だ','da'],['ヂ','ぢ','ji'],['ヅ','づ','zu'],['デ','で','de'],['ド','ど','do']]),
      mkRow('ba', 'バ行', [['バ','ば','ba'],['ビ','び','bi'],['ブ','ぶ','bu'],['ベ','べ','be'],['ボ','ぼ','bo']]),
      mkRow('pa', 'パ行', [['パ','ぱ','pa'],['ピ','ぴ','pi'],['プ','ぷ','pu'],['ペ','ぺ','pe'],['ポ','ぽ','po']])
    ]
  },
  {
    key: 'yoon',
    title: '常用拗音・賽馬外來擴展音',
    rows: [
      mkRow('kya', 'キャ行', [['キャ','きゃ','kya'],['キュ','きゅ','kyu'],['キョ','きょ','kyo'],['ギャ','ぎゃ','gya'],['ギュ','ぎゅ','gyu']]),
      mkRow('sha', 'シャ行', [['シャ','しゃ','sha'],['シュ','しゅ','shu'],['ショ','しょ','sho'],['ジャ','じゃ','ja'],['ジュ','じゅ','ju']]),
      mkRow('cha', 'チャ行', [['チャ','ちゃ','cha'],['チュ','ちゅ','chu'],['チョ','ちょ','cho'],['ジョ','じょ','jo'],['チェ','ちぇ','che']]),
      mkRow('nya', 'ニャ・ヒャ', [['ニャ','にゃ','nya'],['ニュ','にゅ','nyu'],['ヒャ','ひゃ','hya'],['ヒュ','ひゅ','hyu'],['ミャ','みゃ','mya']]),
      mkRow('rya', 'リャ・ビャ', [['リャ','りゃ','rya'],['リュ','りゅ','ryu'],['リョ','りょ','ryo'],['ビャ','びゃ','bya'],['ピャ','ぴゃ','pya']]),
      mkRow('ext1', '外來V/F', [['ヴァ','ヴぁ','va'],['ヴィ','ヴぃ','vi'],['ヴェ','ヴぇ','ve'],['ファ','ふぁ','fa'],['フィ','ふぃ','fi']]),
      mkRow('ext2', '外來T/D/S', [['フェ','ふぇ','fe'],['フォ','ふぉ','fo'],['ティ','てぃ','ti'],['ディ','でぃ','di'],['シェ','しぇ','she']])
    ]
  }
];
