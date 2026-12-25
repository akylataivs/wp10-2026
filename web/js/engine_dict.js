/**
 * WP10 2026 V5.2.1 — Pure Zero-DOM Engine 0/3：engine_dict.js
 * 基礎標準化與靜態字典模組（與 engine_graph.js 解耦，確保全站單檔 <= 38 KB）：
 * - normKey (自動剝除 (USA)/(GB)/(IRE) 等國籍括號) & escHtml
 * - 外國名馬英日補全對照 (FOREIGN_EN_FALLBACK) & 賽馬娘繁中官譯字典 (UMA_TW_DICT)
 * - PS5 五十音排序器 (gojuonKey/compareGojuon)、國別推斷與來源分類
 * - 自家主力標籤、PS5 九字檢查、歷史防線雷達 (#9)、s7 獨立七角與 8 格六角條
 */

export function normKey(s) {
  if (!s) return '';
  const stripped = String(s).trim().replace(/[\(（]\s*(?:USA|GB|IRE|FR|JPN|JP|AUS|CAN|GER|ITY|NZ|ARG|BRZ|SAF|HK|UAE)\s*[\)）]/gi, '');
  return stripped.toLowerCase().replace(/[\s\u3000.\-'’`·・()（）\[\]【】]/g, '');
}

export function escHtml(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export const FOREIGN_EN_FALLBACK = {
  'ミスタープロスペクター': 'Mr. Prospector', 'ブラッシンググルーム': 'Blushing Groom',
  'ヘイロー': 'Halo', 'セクレタリアト': 'Secretariat', 'シアトルスルー': 'Seattle Slew',
  'ノーザンダンサー': 'Northern Dancer', 'ノーザンテースト': 'Northern Taste',
  'サンデーサイレンス': 'Sunday Silence', 'ニジンスキー': 'Nijinsky', 'ミルリーフ': 'Mill Reef',
  'リファール': 'Lyphard', 'リヴァーマン': 'Riverman', 'アレッジド': 'Alleged',
  'ヌレイエフ': 'Nureyev', 'ロベルト': 'Roberto', 'ダンジグ': 'Danzig',
  'サドラーズウェルズ': "Sadler's Wells", 'デインヒル': 'Danehill', 'ガリレオ': 'Galileo',
  'ストームキャット': 'Storm Cat', 'ボールドルーラー': 'Bold Ruler', 'ナスルーラ': 'Nasrullah',
  'ターントゥ': 'Turn-to', 'ネイティヴダンサー': 'Native Dancer', 'サーゲイロード': 'Sir Gaylord',
  'ネヴァーベンド': 'Never Bend', 'レッドゴッド': 'Red God', 'リボー': 'Ribot',
  'グレイソヴリン': 'Grey Sovereign', 'ブリガディアジェラード': 'Brigadier Gerard',
  'アローエクスプレス': 'Arrow Express', 'マイチャーマー': 'My Charmer',
  'ナンバードアカウント': 'Numbered Account', 'グランス': 'Glance', 'アマゾンウォリアー': 'Amazon Warrior',
  'サムシングロイヤル': 'Somethingroyal', 'コスマー': 'Cosmah', 'グローリアスソング': 'Glorious Song',
  'テルリングア': 'Terlingua', 'ウィークエンドサプライズ': 'Weekend Surprise',
  'グッバイヘイロー': 'Goodbye Halo', 'アファームド': 'Affirmed', 'アリダー': 'Alydar',
  'シャーペンアップ': 'Sharpen Up', 'フォーティナイナー': 'Forty Niner', 'デピュティミニスター': 'Deputy Minister',
  'キングマンボ': 'Kingmambo', 'ゴーンウエスト': 'Gone West', 'エーピーインディ': 'A.P. Indy',
  'アンブライドルド': 'Unbridled', 'シャーリーハイツ': 'Shirley Heights', 'ダンシングブレーヴ': 'Dancing Brave',
  'トニービン': 'Tony Bin', 'ブライアンズタイム': "Brian's Time", 'ドバイミレニアム': 'Dubai Millennium',
  'フランケル': 'Frankel', 'シーザスターズ': 'Sea The Stars', 'モンジュー': 'Montjeu'
};

const UMA_TW_DICT = {
  'ハイセイコー': '俳成功', 'マルゼンスキー': '丸善斯基', 'ミスターシービー': '千明代表',
  'カツラギエース': '葛城王牌', 'シンボリルドルフ': '魯道夫象徵', 'シリウスシンボリ': '天狼星象徵',
  'メジロラモーヌ': '目白高峰', 'タマモクロス': '玉藻十字', 'オグリキャップ': '小栗帽',
  'イナリワン': '稻荷一', 'スーパークリーク': '超級小溪', 'ヤエノムテキ': '八重無敵',
  'バンブーメモリー': '青竹回憶', 'メジロマックイーン': '目白麥昆', 'メジロライアン': '目白賴恩',
  'アイネスフウジン': '艾尼斯風神', 'ダイタクヘリオス': '大拓太陽神', 'トウカイテイオー': '東海帝皇',
  'ミホノブルボン': '美浦波旁', 'ライスシャワー': '米浴', 'ナイスネイチャ': '優秀素質',
  'ツインターボ': '雙渦輪', 'マチカネタンホイザ': '待兼詩歌劇', 'ウイニングチケット': '勝利獎券',
  'ビワハヤヒデ': '琵琶晨光', 'ナリタタイシン': '成田大進', 'サクラバクシンオー': '櫻花驀進王',
  'ニシノフラワー': '西野花', 'ナリタブライアン': '成田白仁', 'ヒシアマゾン': '菱亞馬遜',
  'マヤノトップガン': '重砲', 'フジキセキ': '富士奇石', 'タイキシャトル': '大樹快車',
  'エアグルーヴ': '氣槽', 'サイレンススズカ': '無聲鈴鹿', 'メジロドーベル': '目白多伯',
  'スペシャルウィーク': '特別週', 'エルコンドルパサー': '神鷹', 'グラスワンダー': '草上飛',
  'セイウンスカイ': '星雲天空', 'キングヘイロー': '帝王光輝', 'テイエムオペラオー': '好歌劇',
  'メイショウドトウ': '名將怒濤', 'アグネスデジタル': '愛麗數碼', 'アグネスタキオン': '愛麗速子',
  'マンハッタンカフェ': '曼城茶座', 'ジャングルポケット': '森林寶穴', 'シンボリクリスエス': '吉兆',
  'タニノギムレット': '谷野美酒', 'スティルインラブ': '依然愛你', 'スイープトウショウ': '東商變革',
  'ウオッカ': '伏特加', 'ダイワスカーレット': '大和赤驥', 'アストンマーチャン': '真弓快車',
  'スマートファルコン': '醒目飛鷹', 'エスポワールシチー': '希望之城', 'オルフェーヴル': '黃金巨匠',
  'ジェンティルドンナ': '貴婦人', 'ゴールドシップ': '黃金船', 'キタサンブラック': '北部玄駒',
  'サトノダイヤモンド': '里見光鑽', 'シュヴァルグラン': '高尚駿逸', 'アーモンドアイ': '杏目',
  'クロノジェネシス': '創世駒', 'コントレイル': '鐵鳥翱天', 'デアリングタクト': '謀勇兼備'
};

export function getUmaTwName(nameJp) {
  if (!nameJp) return '';
  return UMA_TW_DICT[String(nameJp).trim()] || UMA_TW_DICT[normKey(nameJp)] || '';
}

export function renderUmaBadgeHtml(horse) {
  const tw = getUmaTwName(horse && (horse.nameJp || horse));
  return tw ? `<span class="badge b-uma" title="賽馬娘繁中官譯">🎀${escHtml(tw)}</span>` : '';
}

export function renderSpeakerBtnHtml(nameToSpeak) {
  const s = String(nameToSpeak || '').trim();
  if (!s) return '';
  return `<button type="button" class="tts-btn" data-say="${escHtml(s)}" title="播放馬名發音">🔊</button>`;
}

const DAKUTEN = {
  'ガ':'カ','ギ':'キ','グ':'ク','ゲ':'ケ','ゴ':'コ','ザ':'サ','ジ':'シ','ズ':'ス','ゼ':'セ','ゾ':'ソ',
  'ダ':'タ','ヂ':'チ','ヅ':'ツ','デ':'テ','ド':'ト','バ':'ハ','ビ':'ヒ','ブ':'フ','ベ':'ヘ','ボ':'ホ',
  'パ':'ハ','ピ':'ヒ','プ':'フ','ペ':'ヘ','ポ':'ホ','ヴ':'ウ',
  'ァ':'ア','ィ':'イ','ゥ':'ウ','ェ':'エ','ォ':'オ','ッ':'ツ','ャ':'ヤ','ュ':'ユ','ョ':'ヨ','ヮ':'ワ'
};

export function gojuonKey(str) {
  let s = String(str || '').trim().replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === 'ー' && out.length) { out += out[out.length - 1]; continue; }
    out += DAKUTEN[c] || c;
  }
  return out;
}

export function compareGojuon(a, b) { return gojuonKey(a).localeCompare(gojuonKey(b), 'ja'); }

export function inferRegionFromCountry(birthCountry) {
  const s = String(birthCountry || '').trim();
  if (!s || s === '日本' || s.toUpperCase() === 'JP') return 'JP';
  if (/米国|アメリカ|USA|US|加|カナダ|南米|アルゼンチン|ブラジル/i.test(s)) return 'US';
  if (/英|仏|愛|独|伊|欧|欧州|EU|GB|FR|IRE|GER|ITY|豪|NZ/i.test(s)) return 'EU';
  return 'US';
}

export function classifyMasterSource(h) {
  const src = String(h.source || h.category || h.pool || '').toLowerCase();
  const isBroodmareOnly = Boolean(h.broodmareOnly || h.isBroodmareOnly || src.includes('brood') || src.includes('繁殖') || (!h.speed && !h.spGrade && h.sex === '牝' && Number(h.birthYear || 0) <= 1966));
  const reg = inferRegionFromCountry(h.birthCountry || h.country || h.region);
  const retireY = Number(h.retireRaceYear || h.retireYear || 0);
  const directBuyYear = retireY ? (retireY + 1) : (h.birthYear ? (Number(h.birthYear) + 4) : 0);
  return { isBroodmareOnly, region: reg, directBuyYear };
}

export function isAceHorse(horse) {
  return Boolean(horse && (String(horse.note || '').includes('[👑主力]') || String(horse.role || '').includes('主力王牌')));
}

export function toggleAceTagInNote(noteStr, enable) {
  const cleaned = String(noteStr || '').replace(/\[👑主力\]\s*/g, '').trim();
  return enable ? (`[👑主力] ${cleaned}`).trim() : cleaned;
}

export const GOJUON_SEQ = ['ア','イ','ウ','エ','オ','カ','キ','ク','ケ','コ','サ','シ','ス','セ','ソ','タ','チ','ツ','テ','ト','ナ','ニ','ヌ','ネ','ノ','ハ','ヒ','フ','ヘ','ホ'];
export const COMMON_SKIP_PREFIXES = ['マイ', 'ミス', 'ザ', 'レディ', 'サクラ', 'メジロ', 'シンボリ', 'ナリタ'];

export function countPs5Chars(str) { return [...String(str || '').trim()].length; }

export function formatTemporaryFoalName(damName, birthYear) {
  const yy = String(Number(birthYear) || 1972).slice(-2);
  return `${String(damName || '幼駒').trim()}-${yy}`;
}

const HISTORICAL_MILESTONES = [
  { year: 1976, sev: 'danger', title: 'サーゲイロード (Sir Gaylord) 年末自動轉 ST', desc: '1976 年起出生之 Sir Gaylord 直仔轉 ST；並確認 トキノミノル 子系統確立進度。' },
  { year: 1979, sev: 'ok', title: '🤍 白毛始祖 ハクタイユー (1979) 登場', desc: '3月5週前確認 Edit，買進後於 US 繁殖洗出白毛直女嫁入 アキラ 本家。' },
  { year: 1986, sev: 'danger', title: '⛔ Sunday Silence (1986) 出生封殺防線', desc: '務必買斷／封殺 Sunday Silence，防止 1995-2000 吞噬日本 20% 支配率；百科請確認已勾選封殺。' },
  { year: 1989, sev: 'warn', title: '🌟 Halo (ヘイロー) 美區確立檢核', desc: '視美區支配率決定是否開啟 Private 或補 1 駒保底 SP 確立。' },
  { year: 1997, sev: 'danger', title: "⛔ Sadler's Wells 自動確立轉 ST", desc: '若無救成 SP（先確立 Bold Reason）請全面迴避或封殺。' },
  { year: 2000, sev: 'ok', title: '👑 トキノミノル「始祖系統」大滿貫目標年', desc: '確認三親分家 A(JP)/B(US)/C(EU) 與直屬本家 D（三洲各≥5種馬與≥5 G1）、世界 25% 與ドラマ 200pt。' },
  { year: 2002, sev: 'danger', title: '⛔ Danehill (デインヒル) 自動確立轉 ST', desc: '1968 開局繼承母父 Ribot ST，注意避雷。' },
  { year: 2014, sev: 'danger', title: '⛔ Galileo (ガリレオ) 自動確立轉 ST', desc: "若 Sadler's Wells 未救成 SP 則同步轉 ST。" }
];

export function getHistoricalAlertsForYear(gameYear) {
  const yr = Number(gameYear) || 1972;
  return HISTORICAL_MILESTONES.filter((e) => e.year >= yr - 1 && e.year <= yr + 3).map((e) => Object.assign({}, e, { delta: e.year - yr }));
}

export function extractMasterHex7(h) {
  if (!h) return {};
  if (h.shunpatsu || h.konjo || h.power || h.junan || h.seishin || h.kashikosa || h.kenko) return h;
  if (typeof h.s7 === 'string' && h.s7.includes(',')) {
    const p = h.s7.split(',');
    return { shunpatsu: p[0], konjo: p[1], power: p[2], junan: p[3], kenko: p[4], seishin: p[5], kashikosa: p[6] };
  }
  return {};
}

export function renderHexStripHtml(h) {
  const hx = extractMasterHex7(h);
  const sp = h.spGrade || h.speedGrade || (h.speed ? String(h.speed) : '-');
  const items = [
    ['SP', sp], ['瞬', hx.shunpatsu], ['根', hx.konjo], ['パ', hx.power],
    ['柔', hx.junan], ['精', hx.seishin], ['賢', hx.kashikosa], ['健', hx.kenko]
  ];
  return `<div class="hex-strip">${items.map(([k, v]) => {
    const val = String(v || '-');
    const isMax = val === '79' || val === 'S+';
    const cls = isMax ? 'max79' : (/^(S|7[5-8]|A\+)/.test(val) ? 'hi' : (/^[EFG]/.test(val) ? 'lo' : ''));
    return `<span class="hex-cell ${cls}">${k}<b>${escHtml(val)}</b></span>`;
  }).join('')}</div>`;
}
