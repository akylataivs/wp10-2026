/**
 * WP10 2026 V5.2 — Pure Zero-DOM Engine 1/3：engine_graph.js
 * 18 層血統圖譜（防同名撞車＋國籍括號剝除）、全域雙語引擎（未買英文/已買雙語/純日不翻）、
 * 封殺史實馬遞迴屏蔽全後代、自家主力與自動世代、2歲命名助手、三洲繁殖容量預測、
 * 賽馬娘繁中官譯徽章、1968-2015 歷史防線雷達、仿 PS5 緊湊 3/4 代血統樹
 */

import { APP } from './api.js';

export function normKey(s) {
  if (!s) return '';
  const stripped = String(s).trim().replace(/[\(（]\s*(?:USA|GB|IRE|FR|JPN|JP|AUS|CAN|GER|ITY|NZ|ARG|BRZ|SAF|HK|UAE)\s*[\)）]/gi, '');
  return stripped.toLowerCase().replace(/[\s\u3000.\-'’`·・()（）\[\]【】]/g, '');
}

export function escHtml(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function getSchedParam(key, fallback, ctx = APP) {
  const row = (ctx.scheduleParams || []).find((p) => p.key === key);
  if (row && row.value !== '' && row.value !== undefined && row.value !== null) return row.value;
  return fallback;
}

export function getBreedParam(key, preset = 'presetA', fallback = 0, ctx = APP) {
  const row = (ctx.breedingParams || []).find((p) => p.key === key);
  if (!row) return fallback;
  const v = row[preset];
  return (v !== '' && v !== undefined && v !== null) ? v : fallback;
}

export function getOutcrossSiresList(ctx = APP) {
  const raw = String(getSchedParam('FUTURE_OUTCROSS_SIRES', '', ctx) || '');
  if (!raw) return [];
  return raw.split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean).map((entry) => {
    const m = entry.match(/^([^\(（]+)[\(（]?([^\)）]*)[\)）]?$/);
    const name = m ? m[1].trim() : entry;
    const parts = (m ? m[2].trim() : '').split('/').map((x) => x.trim());
    return { name, birthYear: parseInt(parts[0], 10) || 0, trait: parts[1] || 'SP', region: parts[2] || 'US', raw: entry };
  });
}

const FOREIGN_EN_FALLBACK = {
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

export function getRareCoatCatalog(ctx = APP) {
  return [
    { key: 'WHITE', name: '白毛', label: '🤍白毛', badgeCls: 'b-coat-white', bonus: Number(getSchedParam('COAT_BONUS_WHITE', 30, ctx)), dominant: true, dramaA: true, desc: '先天・全毛色最高・顯性遺傳・附帶 A 級ドラマ因子' },
    { key: 'FLASHY', name: '派手な毛色', label: '🌟派手な毛色', badgeCls: 'b-coat-flashy', bonus: Number(getSchedParam('COAT_BONUS_FLASHY', 20, ctx)), dominant: false, dramaA: false, desc: '先天・顯眼／特殊花紋毛色（可與底色並存）' },
    { key: 'FLAXEN_CHESTNUT', name: '尾花栗毛', label: '🌾尾花栗毛', badgeCls: 'b-coat-flaxen', bonus: Number(getSchedParam('COAT_BONUS_FLAXEN_CHESTNUT', 16, ctx)), dominant: false, dramaA: false, desc: '先天・尾花栗毛' },
    { key: 'FLAXEN_LIVER', name: '尾花栃栗毛', label: '🍂尾花栃栗毛', badgeCls: 'b-coat-flaxen', bonus: Number(getSchedParam('COAT_BONUS_FLAXEN_LIVER', 16, ctx)), dominant: false, dramaA: false, desc: '先天・栃栗毛且鬃尾為尾花栗毛' },
    { key: 'GRAY', name: '芦毛', label: '🩶芦毛', badgeCls: 'b-coat-gray', bonus: Number(getSchedParam('COAT_BONUS_GRAY', 8, ctx)), dominant: true, dramaA: false, desc: '先天・芦毛・顯性遺傳' }
  ];
}

export function parseCoatInfo(coatStr, ctx = APP) {
  const raw = String(coatStr || '').trim();
  const cat = getRareCoatCatalog(ctx);
  if (!raw) return { raw: '', baseCoat: '', isFlashy: false, hits: [], maxBonus: 0, isRare: false, isDominant: false, hasDramaA: false };
  const tokens = raw.split(/[｜|,，/\s]+/).map((x) => x.trim()).filter(Boolean);
  const isFlashy = tokens.some((t) => t.includes('派手'));
  const baseCoat = tokens.find((t) => !t.includes('派手')) || raw;
  const hits = [];
  cat.forEach((c) => {
    if (c.key === 'FLASHY') { if (isFlashy) hits.push(c); }
    else if (raw.includes(c.name)) hits.push(c);
  });
  return {
    raw, baseCoat, isFlashy, hits,
    maxBonus: hits.reduce((mx, c) => Math.max(mx, c.bonus), 0),
    isRare: hits.length > 0, isDominant: hits.some((c) => c.dominant), hasDramaA: hits.some((c) => c.dramaA)
  };
}

export function renderCoatBadgesHtml(coatStr, showNormal = false, ctx = APP) {
  const info = parseCoatInfo(coatStr, ctx);
  if (!info.isRare) {
    return (showNormal && info.baseCoat) ? `<span class="badge" style="background:#1e293b;color:#cbd5e1">${escHtml(info.baseCoat)}</span>` : '';
  }
  return info.hits.map((c) => `<span class="badge ${c.badgeCls}" title="${escHtml(c.desc)}">${c.label} +${c.bonus}%</span>`).join(' ');
}

export function evaluateCoatBreeding(sireCoat, damCoat, ctx = APP) {
  const sc = parseCoatInfo(sireCoat, ctx);
  const dc = parseCoatInfo(damCoat, ctx);
  const cat = getRareCoatCatalog(ctx);
  const bonusOf = (k) => (cat.find((x) => x.key === k) || { bonus: 0 }).bonus;
  const notes = [];
  let heatScore = 0;

  if (sc.hits.some((h) => h.key === 'WHITE') || dc.hits.some((h) => h.key === 'WHITE')) {
    const b = bonusOf('WHITE'); notes.push(`🤍 白毛顯性高遺傳 (+${b}%支援・A級ドラマ)`); heatScore += b;
  }
  if (sc.isFlashy || dc.isFlashy) {
    const b = bonusOf('FLASHY'); notes.push(`🌟 派手な毛色花紋機會 (+${b}%支援)`); heatScore += b;
  }
  if (sc.hits.some((h) => h.key.startsWith('FLAXEN')) || dc.hits.some((h) => h.key.startsWith('FLAXEN'))) {
    const b = bonusOf('FLAXEN_CHESTNUT');
    const both = (sc.raw.includes('栗') || sc.raw.includes('尾花')) && (dc.raw.includes('栗') || dc.raw.includes('尾花'));
    notes.push(both ? `🌾 雙栗毛強化尾花遺傳 (+${b}%支援)` : `🌾 尾花栗/栃栗毛血統 (+${b}%支援)`);
    heatScore += both ? b + 2 : b;
  }
  if (sc.hits.some((h) => h.key === 'GRAY') || dc.hits.some((h) => h.key === 'GRAY')) {
    const b = bonusOf('GRAY'); notes.push(`🩶 芦毛顯性遺傳 (+${b}%支援)`); heatScore += b;
  }
  return { notes, heatScore, hasRarePotential: notes.length > 0 };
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

let _graphCache = null;
let _bannedCache = null;
export function invalidateGraph() { _graphCache = null; _bannedCache = null; }

export function buildGraphIndex(ctx = APP, forceRebuild = false) {
  if (!forceRebuild && ctx === APP && _graphCache) return _graphCache;

  const sysByKey = new Map();
  (ctx.systems || []).forEach((s) => {
    const enriched = Object.assign({}, s, {
      isWorld: s.kind === '世', isParent: s.kind === '世' || s.kind === '親',
      isRare: Number(s.worldPct || 0) > 0 && Number(s.worldPct || 0) < 2.0
    });
    [s.jp, s.key, String(s.jp || '').replace(/系$/, '')].forEach((k) => {
      const nk = normKey(k);
      if (nk) sysByKey.set(nk, enriched);
    });
  });

  const byId = new Map();
  const byNameList = new Map();
  const enByJpKey = new Map();
  const ownedKeySet = new Set();

  Object.entries(FOREIGN_EN_FALLBACK).forEach(([jp, en]) => enByJpKey.set(normKey(jp), en));

  const pushHorse = (h, pri) => {
    const obj = Object.assign({ _pri: pri }, h);
    if (h.id !== undefined && h.id !== null && String(h.id) !== '') byId.set(String(h.id), obj);
    const jp = h.nameJp || h.jp || '';
    const en = h.nameEn || h.en || '';
    if (jp && en && /[a-zA-Z]/.test(en)) enByJpKey.set(normKey(jp), en);
    [jp, en].forEach((nm) => {
      const nk = normKey(nm);
      if (!nk) return;
      if (!byNameList.has(nk)) byNameList.set(nk, []);
      byNameList.get(nk).push(obj);
    });
  };

  (ctx.master || []).forEach((h) => pushHorse(h, 1));
  (ctx.ancestors || []).forEach((a) => pushHorse({
    nameJp: a.jp || a.en, nameEn: a.en, birthYear: Number(a.birthYear) || 0, sex: a.sex || '牡',
    sireRaw: a.sireRaw || '', damRaw: a.damRaw || '', root: a.root || '',
    shiftWarn: a.shiftWarn || '', note: a.note || ''
  }, 2));
  (ctx.ranch || []).forEach((r) => {
    pushHorse(r, 3);
    if (['在籍中', '現役中', '幼駒'].includes(r.ranchStatus)) {
      const nk = normKey(r.nameJp);
      if (nk) ownedKeySet.add(nk);
    }
  });

  const lookupParent = (name, childYear = 0, parentId = null, expectedSex = '') => {
    if (parentId !== null && parentId !== undefined && byId.has(String(parentId))) return byId.get(String(parentId));
    const nk = normKey(name);
    if (!nk) return null;
    const cands = byNameList.get(nk);
    if (!cands || !cands.length) return null;
    if (cands.length === 1) return cands[0];

    const cy = Number(childYear) || 0;
    let pool = expectedSex ? cands.filter((c) => !c.sex || c.sex === expectedSex) : cands;
    if (!pool.length) pool = cands;

    if (cy > 1800) {
      const ageValid = pool.filter((c) => {
        const py = Number(c.birthYear) || 0;
        if (!py) return true;
        const diff = cy - py;
        return diff >= 3 && diff <= 35;
      });
      if (ageValid.length) pool = ageValid;
    }
    pool.sort((a, b) => (b._pri - a._pri) || ((Number(b.birthYear) || 0) - (Number(a.birthYear) || 0)));
    return pool[0];
  };

  const lookupHorse = (nameOrObj, hintYear = 0) => {
    if (!nameOrObj) return null;
    if (typeof nameOrObj === 'object') return nameOrObj;
    const nk = normKey(nameOrObj);
    const cands = byNameList.get(nk);
    if (!cands || !cands.length) return null;
    if (hintYear) {
      const exact = cands.find((c) => Math.abs((Number(c.birthYear) || 0) - Number(hintYear)) <= 1);
      if (exact) return exact;
    }
    return [...cands].sort((a, b) => b._pri - a._pri)[0];
  };

  const getSysOfHorse = (horseOrName, depth = 0, childYear = 0) => {
    if (!horseOrName || depth > 18) return null;
    const h = typeof horseOrName === 'string' ? lookupParent(horseOrName, childYear, null, '牡') : horseOrName;
    if (!h) return sysByKey.get(normKey(horseOrName)) || null;
    const direct = sysByKey.get(normKey(h.nameJp)) || sysByKey.get(normKey(h.nameEn)) || sysByKey.get(normKey(h.root));
    if (direct) return direct;
    if (h.sireId || h.sireRaw) {
      const sire = lookupParent(h.sireRaw, h.birthYear, h.sireId, '牡');
      if (sire && sire !== h) return getSysOfHorse(sire, depth + 1, h.birthYear);
      if (h.sireRaw) { const sDirect = sysByKey.get(normKey(h.sireRaw)); if (sDirect) return sDirect; }
    }
    return null;
  };

  const getParentSysName = (sysObj) => {
    if (!sysObj) return '不明';
    return (sysObj.isParent || !sysObj.parentJp) ? (sysObj.jp || sysObj.key) : sysObj.parentJp;
  };

  const getShiftWarn = (horseOrName, depth = 0, childYear = 0) => {
    if (!horseOrName || depth > 5) return '';
    const h = typeof horseOrName === 'string' ? lookupParent(horseOrName, childYear) : horseOrName;
    if (!h) return '';
    const by = Number(h.birthYear) || Number(childYear) || 0;
    const nk = normKey(h.nameJp || h.nameEn);
    if (nk === 'sirgaylord' || nk === 'サーゲイロード') {
      const evalYr = Number(childYear) || by;
      if (evalYr > 0 && evalYr <= 1975) return '✅ 1975前 Sir Gaylord 安全（無特性）';
      return '🔴 1976年末自動確立轉 ST（避開或預扣分）';
    }
    if (h.shiftWarn) return h.shiftWarn;
    if (h.sireRaw) { const sw = getShiftWarn(h.sireRaw, depth + 1, by); if (sw) return sw; }
    return '';
  };

  const resolvePed3 = (h) => {
    const by = Number(h.birthYear) || 0;
    const f = lookupParent(h.sireRaw, by, h.sireId, '牡') || (h.sireRaw ? { nameJp: h.sireRaw } : null);
    const m = lookupParent(h.damRaw, by, h.damId, '牝') || (h.damRaw ? { nameJp: h.damRaw } : null);
    const fBy = f ? (Number(f.birthYear) || (by ? by - 8 : 0)) : 0;
    const mBy = m ? (Number(m.birthYear) || (by ? by - 8 : 0)) : 0;
    const p2 = Array.isArray(h.ped2) ? h.ped2 : [];
    const p3 = Array.isArray(h.ped3) ? h.ped3 : [];
    const pick = (obj, fallbackName, cy, sex) => obj || (fallbackName ? (lookupParent(fallbackName, cy, null, sex) || { nameJp: fallbackName }) : null);

    const ff = pick(f && f.sireRaw ? lookupParent(f.sireRaw, fBy, f.sireId, '牡') : null, p2[0], fBy, '牡');
    const fm = pick(f && f.damRaw ? lookupParent(f.damRaw, fBy, f.damId, '牝') : null, p2[1], fBy, '牝');
    const mf = pick(m && m.sireRaw ? lookupParent(m.sireRaw, mBy, m.sireId, '牡') : null, p2[2], mBy, '牡');
    const mm = pick(m && m.damRaw ? lookupParent(m.damRaw, mBy, m.damId, '牝') : null, p2[3], mBy, '牝');

    const mkG3 = (par, isSire, fb) => {
      const cy = par ? (Number(par.birthYear) || 0) : 0;
      const raw = par ? (isSire ? par.sireRaw : par.damRaw) : '';
      const pid = par ? (isSire ? par.sireId : par.damId) : null;
      return pick(raw || pid ? lookupParent(raw, cy, pid, isSire ? '牡' : '牝') : null, fb, cy, isSire ? '牡' : '牝');
    };

    const g3Objs = [
      mkG3(ff, true, p3[0]), mkG3(ff, false, p3[1]),
      mkG3(fm, true, p3[2]), mkG3(fm, false, p3[3]),
      mkG3(mf, true, p3[4]), mkG3(mf, false, p3[5]),
      mkG3(mm, true, p3[6]), mkG3(mm, false, p3[7])
    ];
    const all14 = [f, m, ff, fm, mf, mm, ...g3Objs];
    const knownCount = all14.filter((x) => x && (x.nameJp || x.nameEn)).length;
    return { f, m, ff, fm, mf, mm, g3Objs, g3: g3Objs.map((x) => x ? (x.nameJp || x.nameEn || '') : ''), knownCount, missingCount: 14 - knownCount };
  };

  const resolvePed4 = (ped3) => {
    const out = [];
    (ped3.g3Objs || []).forEach((o) => {
      const cy = o ? (Number(o.birthYear) || 0) : 0;
      const s = o && (o.sireRaw || o.sireId) ? (lookupParent(o.sireRaw, cy, o.sireId, '牡') || { nameJp: o.sireRaw }) : null;
      const d = o && (o.damRaw || o.damId) ? (lookupParent(o.damRaw, cy, o.damId, '牝') || { nameJp: o.damRaw }) : null;
      out.push(s, d);
    });
    return out;
  };

  const graph = { sysByKey, byId, byNameList, enByJpKey, ownedKeySet, lookupParent, lookupHorse, getSysOfHorse, getParentSysName, getShiftWarn, resolvePed3, resolvePed4 };
  if (ctx === APP) _graphCache = graph;
  return graph;
}

export function isJapaneseOrigin(horse, ctx = APP) {
  if (!horse) return false;
  if (typeof horse === 'string') {
    const s = horse.trim();
    if (/^[a-zA-Z0-9\s.'’\-]+$/.test(s)) return false;
    const g = buildGraphIndex(ctx);
    const m = g.lookupHorse(s);
    if (m) return isJapaneseOrigin(m, ctx);
    return !g.enByJpKey.has(normKey(s));
  }
  const nm = String(horse.nameJp || '');
  const prefix = String(getSchedParam('RANCH_PREFIX_MAIN', 'アキラ', ctx) || 'アキラ');
  if (nm.startsWith(prefix) || horse.editLocation === '自家架空' || /-\d{2}$/.test(nm)) return true;
  if (horse.birthCountry) return String(horse.birthCountry).trim() === '日本';
  if (horse.country) return String(horse.country).trim() === '日本';
  if (Array.isArray(horse.sources) && horse.sources.includes('日本馬') && !horse.nameEn) return true;
  const g = buildGraphIndex(ctx);
  if (horse.nameEn && /[a-zA-Z]/.test(horse.nameEn)) return false;
  if (g.enByJpKey.has(normKey(nm))) return false;
  const masterHit = (ctx.master || []).find((m) => normKey(m.nameJp) === normKey(nm) && (!horse.birthYear || Math.abs(Number(m.birthYear) - Number(horse.birthYear)) <= 1));
  if (masterHit && masterHit.birthCountry) return String(masterHit.birthCountry).trim() === '日本';
  return /^[ぁ-んァ-ヶ一-龥]/.test(nm) && !horse.nameEn;
}

export function getHorseNameMeta(horseOrName, opts = {}, ctx = APP) {
  const g = buildGraphIndex(ctx);
  const obj = typeof horseOrName === 'string' ? (g.lookupHorse(horseOrName) || { nameJp: horseOrName }) : (horseOrName || {});
  const rawJp = String(obj.nameJp || obj.jp || (typeof horseOrName === 'string' ? horseOrName : '')).trim();
  const isRawLatin = rawJp && /^[a-zA-Z0-9\s.'’\-()]+$/.test(rawJp);
  let jp = isRawLatin ? '' : rawJp;
  let en = String(obj.nameEn || obj.en || (isRawLatin ? rawJp : '')).trim();

  const nk = normKey(rawJp || en);
  if (!en && nk && g.enByJpKey.has(nk)) en = g.enByJpKey.get(nk);
  if (!jp && nk && g.byNameList.has(nk)) {
    const hit = g.byNameList.get(nk).find((x) => x.nameJp && !/^[a-zA-Z0-9\s.'’\-()]+$/.test(x.nameJp));
    if (hit) jp = hit.nameJp;
  }
  if (!en && nk && g.byNameList.has(nk)) {
    const hit = g.byNameList.get(nk).find((x) => x.nameEn && /[a-zA-Z]/.test(x.nameEn));
    if (hit) en = hit.nameEn;
  }

  const isJp = isJapaneseOrigin(obj, ctx);
  const owned = opts.owned !== undefined ? Boolean(opts.owned) : g.ownedKeySet.has(nk);
  return { jp: jp || rawJp || en, en: isJp ? '' : en, isJp, owned };
}

export function formatHorseName(horseOrName, opts = {}, ctx = APP) {
  const mode = opts.langMode || ctx.langMode || 'ps5';
  const meta = getHorseNameMeta(horseOrName, opts, ctx);
  if (meta.isJp || !meta.en) return { primary: meta.jp, secondary: '', meta };
  if (mode === 'jp') return { primary: meta.jp, secondary: '', meta };
  if (opts.inPedigree) {
    if (mode === 'ps5') return { primary: meta.owned ? meta.jp : meta.en, secondary: '', meta };
    return { primary: meta.jp, secondary: meta.en, meta };
  }
  if (mode === 'ps5') {
    return meta.owned ? { primary: meta.jp, secondary: meta.en, meta } : { primary: meta.en, secondary: '', meta };
  }
  return meta.owned ? { primary: meta.jp, secondary: meta.en, meta } : { primary: meta.en, secondary: meta.jp, meta };
}

export function formatHorseNameHtml(horseOrName, opts = {}, ctx = APP) {
  const { primary, secondary, meta } = formatHorseName(horseOrName, opts, ctx);
  const sayTarget = meta.jp || primary;
  const tts = opts.withTts ? renderSpeakerBtnHtml(sayTarget) : '';
  const sub = secondary ? `<span class="name-sub">${escHtml(secondary)}</span>` : '';
  return `${escHtml(primary)}${tts}${sub}`;
}

export function getBannedRootList(ctx = APP) {
  const raw = String(getSchedParam('BANNED_HISTORICAL_HORSES', 'ノーザンテースト(1971)', ctx) || '');
  if (!raw.trim()) return [];
  return raw.split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean).map((entry) => {
    const m = entry.match(/^([^\(（]+)[\(（]?(\d{4})?[\)）]?$/);
    const name = m ? m[1].trim() : entry;
    const birthYear = m && m[2] ? parseInt(m[2], 10) : 0;
    return { raw: entry, name, birthYear, key: normKey(name) };
  });
}

export function buildBannedDescendantSet(ctx = APP, customRoots = null) {
  if (!customRoots && ctx === APP && _bannedCache) return _bannedCache;
  const roots = customRoots || getBannedRootList(ctx);
  const bannedKeys = new Set();
  const bannedIds = new Set();
  const g = buildGraphIndex(ctx);

  roots.forEach((r) => {
    const k = normKey(r.name || r);
    if (!k) return;
    bannedKeys.add(k);
    const hit = g.lookupHorse(r.name || r, r.birthYear || 0);
    if (hit) {
      if (hit.id) bannedIds.add(String(hit.id));
      if (hit.nameJp) bannedKeys.add(normKey(hit.nameJp));
      if (hit.nameEn) bannedKeys.add(normKey(hit.nameEn));
    }
    if (g.enByJpKey.has(k)) bannedKeys.add(normKey(g.enByJpKey.get(k)));
  });

  if (bannedKeys.size === 0) {
    const empty = { bannedKeys, bannedIds, count: 0, sTierCount: 0, whiteCount: 0 };
    if (!customRoots && ctx === APP) _bannedCache = empty;
    return empty;
  }

  const master = ctx.master || [];
  let changed = true, loops = 0;
  while (changed && loops < 10) {
    changed = false; loops++;
    for (let i = 0; i < master.length; i++) {
      const h = master[i];
      const hk = normKey(h.nameJp || h.nameEn);
      if (bannedKeys.has(hk) || (h.id && bannedIds.has(String(h.id)))) continue;
      const parents = [h.sireRaw, h.damRaw, ...(Array.isArray(h.ped2) ? h.ped2 : []), ...(Array.isArray(h.ped3) ? h.ped3 : [])];
      const hitId = (h.sireId && bannedIds.has(String(h.sireId))) || (h.damId && bannedIds.has(String(h.damId)));
      const hitName = parents.some((p) => p && bannedKeys.has(normKey(p)));
      if (hitId || hitName) {
        if (hk) bannedKeys.add(hk);
        if (h.nameEn) bannedKeys.add(normKey(h.nameEn));
        if (h.id) bannedIds.add(String(h.id));
        changed = true;
      }
    }
  }

  let count = 0, sTierCount = 0, whiteCount = 0;
  master.forEach((h) => {
    const hk = normKey(h.nameJp || h.nameEn);
    if (bannedKeys.has(hk) || (h.id && bannedIds.has(String(h.id)))) {
      count++;
      if (h.tier === 'S' || Number(h.subOutput || 0) >= 8) sTierCount++;
      if (String(h.coat || '').includes('白毛')) whiteCount++;
    }
  });
  const res = { bannedKeys, bannedIds, count, sTierCount, whiteCount };
  if (!customRoots && ctx === APP) _bannedCache = res;
  return res;
}

export function previewBanImpact(horse, ctx = APP) {
  const entry = horse.birthYear ? `${horse.nameJp}(${horse.birthYear})` : horse.nameJp;
  return buildBannedDescendantSet(ctx, [{ name: horse.nameJp, birthYear: horse.birthYear || 0, raw: entry }]);
}

export function isAceHorse(horse) {
  return Boolean(horse && (String(horse.note || '').includes('[👑主力]') || String(horse.role || '').includes('主力王牌')));
}

export function toggleAceTagInNote(noteStr, enable) {
  const cleaned = String(noteStr || '').replace(/\[👑主力\]\s*/g, '').trim();
  return enable ? (`[👑主力] ${cleaned}`).trim() : cleaned;
}

export function calcFounderGeneration(horse, ctx = APP) {
  if (!horse) return -1;
  const founder = normKey(getSchedParam('ANCESTOR_FOUNDER_NAME', 'トキノミノル', ctx));
  if (!founder) return -1;
  const g = buildGraphIndex(ctx);
  let cur = horse;
  for (let gen = 0; gen <= 12; gen++) {
    const nk = normKey(cur.nameJp || cur.nameEn);
    if (nk === founder) return gen;
    if (!cur.sireRaw && !cur.sireId) return -1;
    const next = g.lookupParent(cur.sireRaw, cur.birthYear, cur.sireId, '牡');
    if (!next) {
      if (normKey(cur.sireRaw) === founder) return gen + 1;
      return -1;
    }
    cur = next;
  }
  return -1;
}

export function renderAceAndGenBadgesHtml(horse, ctx = APP) {
  const parts = [];
  if (isAceHorse(horse)) parts.push('<span class="badge b-ace">👑主力</span>');
  const gen = calcFounderGeneration(horse, ctx);
  if (gen === 0) parts.push('<span class="badge b-gen">始祖</span>');
  else if (gen > 0) parts.push(`<span class="badge b-gen">${gen}代</span>`);
  return parts.join(' ');
}

const GOJUON_SEQ = ['ア','イ','ウ','エ','オ','カ','キ','ク','ケ','コ','サ','シ','ス','セ','ソ','タ','チ','ツ','テ','ト','ナ','ニ','ヌ','ネ','ノ','ハ','ヒ','フ','ヘ','ホ'];
const COMMON_SKIP_PREFIXES = ['マイ', 'ミス', 'ザ', 'レディ', 'サクラ', 'メジロ', 'シンボリ', 'ナリタ'];

export function countPs5Chars(str) { return [...String(str || '').trim()].length; }

export function formatTemporaryFoalName(damName, birthYear) {
  const yy = String(Number(birthYear) || 1972).slice(-2);
  return `${String(damName || '幼駒').trim()}-${yy}`;
}

function toKatakana(str) {
  return String(str || '').trim()
    .replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/[^ァ-ヶー]/g, '');
}

function extractCoreKana(rawName, len, prefixToStrip = '', skipCommon = false) {
  let k = toKatakana(rawName);
  if (prefixToStrip && k.startsWith(prefixToStrip) && k.length > prefixToStrip.length + 1) {
    k = k.slice(prefixToStrip.length);
    const dashIdx = k.indexOf('ー');
    if (dashIdx >= 1 && k.length - dashIdx >= 3 && k.slice(0, dashIdx).length <= 3) {
      const after = k.slice(dashIdx + 1).replace(/ー/g, '');
      if (after.length >= 2) k = after;
    }
  }
  if (skipCommon) {
    for (const p of COMMON_SKIP_PREFIXES) {
      if (k.startsWith(p) && k.length >= p.length + 2) { k = k.slice(p.length); break; }
    }
  }
  let seg = [...k].slice(0, len).join('');
  if (seg.endsWith('ー') || seg.endsWith('ッ')) {
    const ext = [...k].slice(0, len + 1).join('');
    seg = (ext.length > seg.length && !ext.endsWith('ー') && !ext.endsWith('ッ'))
      ? ext
      : seg.replace(/[ーッ]+$/, '');
  }
  return seg || 'ホシ';
}

function joinNoDoubleBar(a, b) {
  const left = String(a || '').replace(/ー+$/, '');
  const right = String(b || '').replace(/^ー+/, '');
  return `${left}ー${right}`.replace(/ーー+/g, 'ー').replace(/ッー/g, 'ツー');
}

export function generateFoalNameSuggestions(sireRaw, damRaw, opts = {}, ctx = APP) {
  const prefix = toKatakana(getSchedParam('RANCH_PREFIX_MAIN', 'アキラ', ctx) || 'アキラ') || 'アキラ';
  const g = buildGraphIndex(ctx);
  const usedNames = new Set();
  (ctx.ranch || []).forEach((h) => usedNames.add(normKey(h.nameJp)));
  (ctx.master || []).forEach((h) => usedNames.add(normKey(h.nameJp)));

  const sireObj = g.lookupHorse(sireRaw) || { nameJp: sireRaw };
  const gen = calcFounderGeneration(sireObj, ctx);
  const isMainline = opts.forceMainline !== undefined
    ? Boolean(opts.forceMainline)
    : (gen >= 0 || toKatakana(sireRaw).startsWith(prefix));

  const customTail = toKatakana(opts.customTail || '').slice(0, 2);
  const pickUnused = (base, addSuffixAlways = false) => {
    const cleanBase = [...base].slice(0, 9).join('');
    if (!addSuffixAlways && !usedNames.has(normKey(cleanBase)) && countPs5Chars(cleanBase) <= 9) return cleanBase;
    const stem = [...cleanBase].slice(0, 8).join('');
    for (const ch of GOJUON_SEQ) {
      const cand = stem + ch;
      if (!usedNames.has(normKey(cand)) && countPs5Chars(cand) <= 9) return cand;
    }
    return cleanBase;
  };

  const results = [];
  if (isMainline) {
    const sCore = extractCoreKana(sireRaw, 2, prefix, false);
    const dCore = extractCoreKana(damRaw, 2, '', false);
    const base1 = `${prefix}${joinNoDoubleBar(sCore, dCore)}`;
    const primary = pickUnused(base1, true);
    results.push({ label: '👑 主線標準 (五十音序)', name: primary, len: countPs5Chars(primary) });
    if (countPs5Chars(base1) <= 9 && !usedNames.has(normKey(base1))) {
      results.push({ label: '👑 主線精簡 (8字首胎)', name: base1, len: countPs5Chars(base1) });
    }
    const dAlt = extractCoreKana(damRaw, 2, '', true);
    if (dAlt !== dCore) {
      const altBase = `${prefix}${joinNoDoubleBar(sCore, dAlt)}`;
      const altName = pickUnused(altBase, true);
      results.push({ label: '✨ 避撞母馬前綴備選', name: altName, len: countPs5Chars(altName) });
    }
  } else {
    const sCore = extractCoreKana(sireRaw, 3, '', false);
    const dCore = extractCoreKana(damRaw, 2, '', false);
    const mid = joinNoDoubleBar(sCore, dCore);
    if (customTail) {
      const custom = [...joinNoDoubleBar(mid, customTail)].slice(0, 9).join('');
      results.push({ label: '🔥 異質自訂尾字', name: custom, len: countPs5Chars(custom) });
    }
    const auto1 = pickUnused(joinNoDoubleBar(mid, ''), true);
    results.push({ label: '🔥 異質標準 (父ー母ー序)', name: auto1, len: countPs5Chars(auto1) });
    const dAlt = extractCoreKana(damRaw, 3, '', true);
    const alt = pickUnused(joinNoDoubleBar(extractCoreKana(sireRaw, 2, '', false), dAlt) + 'ー', true);
    results.push({ label: '✨ 異質避撞備選', name: alt, len: countPs5Chars(alt) });
  }
  return { isMainline, prefix, suggestions: results, isDuplicate: (nm) => usedNames.has(normKey(nm)) };
}

export function calcBroodmareCapacityForecast(ctx = APP) {
  const yr = Number(ctx.gameYear) || 1972;
  const caps = {
    JP: Number(getSchedParam('BROOD_CAP_JP', 25, ctx)) || 25,
    US: Number(getSchedParam('BROOD_CAP_US', 15, ctx)) || 15,
    EU: Number(getSchedParam('BROOD_CAP_EU', 15, ctx)) || 15
  };
  const used = { JP: 0, US: 0, EU: 0 };
  const ownLine = { JP: 0, US: 0, EU: 0 };
  const forecast = { JP: [0, 0, 0], US: [0, 0, 0], EU: [0, 0, 0] };
  const g = buildGraphIndex(ctx);

  (ctx.ranch || []).forEach((h) => {
    if (h.sex !== '牝' || h.ranchStatus !== '在籍中') return;
    const reg = (h.region === 'US' || h.region === 'EU') ? h.region : 'JP';
    used[reg]++;
    if (calcFounderGeneration(h, ctx) >= 0) ownLine[reg]++;
    const m = g.lookupHorse(h.nameJp, h.birthYear);
    const retYr = (m && Number(m.retireBreedYear)) ? Number(m.retireBreedYear) : (Number(h.birthYear || yr) + 20);
    const diff = retYr - yr;
    if (diff >= 0 && diff <= 2) forecast[reg][diff]++;
  });

  return { caps, used, ownLine, forecast, totalCap: caps.JP + caps.US + caps.EU, totalUsed: used.JP + used.US + used.EU, years: [yr, yr + 1, yr + 2] };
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

export function renderPedigreeTreeHtml(h, ctx = APP, opts = {}) {
  const g = buildGraphIndex(ctx);
  const p = g.resolvePed3(h);
  const showGen4 = Boolean(opts.showGen4);
  const treeId = opts.treeId || '';

  const node = (obj, isDam = false) => {
    if (!obj || (!obj.nameJp && !obj.nameEn)) {
      return `<div class="ped-node unk ${isDam ? 'dam' : ''}"><span class="muted">不明</span></div>`;
    }
    const sys = g.getSysOfHorse(obj);
    const isSt = sys && (sys.sysType === 'ST' || sys.blocked);
    const fmt = formatHorseName(obj, { inPedigree: true }, ctx);
    const facs = Array.isArray(obj.factors) ? obj.factors : String(obj.factorsRaw || '').trim().split(/[\s,，]+/).filter(Boolean);
    const tagPills = [];
    if (sys) {
      if (sys.sysType === 'SP' || sys.sysType === 'ST') tagPills.push(`<span class="badge ${isSt ? 'b-st' : 'b-sp'}" style="font-size:9.5px;padding:0 4px">${sys.sysType}</span>`);
      if (sys.isRare) tagPills.push('<span class="badge b-rare-sys">零細</span>');
      if (normKey(sys.jp) !== normKey(obj.nameJp) && normKey(sys.key) !== normKey(obj.nameEn)) {
        tagPills.push(`<span class="muted" style="font-size:10px">${escHtml(sys.jp)}</span>`);
      }
    }
    facs.slice(0, 2).forEach((f) => tagPills.push(`<span class="ped-fac">${escHtml(f)}</span>`));
    return `<div class="ped-node ${isDam ? 'dam' : ''} ${isSt ? 'st' : ''}">
      <div><strong>${escHtml(fmt.primary)}</strong>${fmt.secondary ? ` <span class="muted" style="font-size:10px">${escHtml(fmt.secondary)}</span>` : ''}</div>
      ${tagPills.length ? `<div class="ped-tags">${tagPills.join('')}</div>` : ''}
    </div>`;
  };

  const g4Col = showGen4 ? `<div class="ped-col">${g.resolvePed4(p).map((o, idx) => node(o, idx % 2 === 1)).join('')}</div>` : '';
  const warnBadge = p.missingCount > 0
    ? `<span class="badge b-warn">⚠️ 血統缺 ${p.missingCount}/14 格（待 Colab V2.0 補完）</span>`
    : '<span class="badge b-ok">✅ 3代14格完整</span>';

  return `<div class="ped-wrap">
    <div class="ped-hd">
      <span>🧬 PS5 血統樹（${showGen4 ? '4代' : '3代'}） ${warnBadge}</span>
      ${treeId ? `<button type="button" class="btn sm ped-toggle-g4" data-tid="${escHtml(treeId)}">${showGen4 ? '收合第4代' : '＋展開第4代'}</button>` : ''}
    </div>
    <div class="ped-grid ${showGen4 ? 'gen4' : ''}">
      <div class="ped-col">${node(p.f, false)}${node(p.m, true)}</div>
      <div class="ped-col">${node(p.ff, false)}${node(p.fm, true)}${node(p.mf, false)}${node(p.mm, true)}</div>
      <div class="ped-col">${p.g3Objs.map((o, idx) => node(o, idx % 2 === 1)).join('')}</div>
      ${g4Col}
    </div>
  </div>`;
}
