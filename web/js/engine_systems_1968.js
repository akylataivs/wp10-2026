// WP10 2026 V6.0.6 — Pure Zero-DOM 1968 Opening 49-System Dataset & Direct Sub-System Share Deduction Engine
// 依據 PS5 實機 1968 開局親系統順全表（49系統）建立；支援親系統自動扣除旗下直屬子系統支配率（防 Nasrullah/Hyperion 假流行）
import { normKey } from './engine_dict.js';

// [jp, key, kind, parentJp, sysType, status, worldPct, jpPct, euPct, usPct, blocked]
const RAW_1968 = [
  ['エクリプス', 'Eclipse', '親', '', '無', '確立', 4.8, 5.2, 3.3, 5.9, false],
  ['グレイソヴリン', 'Grey Sovereign', '親', '', '無', '確立', 1.1, 1.3, 1.8, 0.3, false],
  ['スインフォード', 'Swynford', '親', '', 'ST', '確立', 9.7, 12.2, 12.3, 4.7, true],
  ['セントサイモン', 'St. Simon', '親', '', '無', '確立', 16.5, 22.6, 12.9, 14.7, false],
  ['ヒンドスタン', 'Hindostan', '子', 'セントサイモン', '無', '確立', 2.4, 7.2, 0.1, 0.0, false],
  ['ボワルセル', 'Bois Roussel', '子', 'セントサイモン', 'ST', '確立', 2.7, 3.7, 0.6, 3.9, true],
  ['リボー', 'Ribot', '子', 'セントサイモン', 'ST', '確立', 2.1, 0.9, 1.7, 3.9, true],
  ['ターントゥ', 'Turn-to', '親', '', '無', '確立', 1.8, 0.1, 0.1, 5.4, false],
  ['テディ', 'Teddy', '親', '', 'SP', '確立', 5.1, 2.6, 5.9, 7.0, false],
  ['トウルビヨン', 'Tourbillon', '親', '', '無', '確立', 4.7, 3.9, 7.6, 3.2, false],
  ['クレイロン', 'Clarion', '子', 'トウルビヨン', '無', '確立(危)', 0.4, 0.4, 1.0, 0.0, false],
  ['ジェベル', 'Djebel', '子', 'トウルビヨン', 'ST', '確立', 2.6, 3.4, 3.6, 1.0, true],
  ['トムフール', 'Tom Fool', '親', '', '無', '確立', 1.6, 0.0, 0.6, 4.2, false],
  ['ナスルーラ', 'Nasrullah', '親', '', 'SP', '確立', 9.4, 6.0, 8.2, 14.7, false],
  ['ネヴァーセイダイ', 'Never Say Die', '子', 'ナスルーラ', 'SP', '確立', 1.6, 2.8, 2.0, 0.1, false],
  ['プリンスリーギフト', 'Princely Gift', '子', 'ナスルーラ', 'SP', '確立(危)', 0.9, 0.9, 1.9, 0.1, false],
  ['ボールドルーラー', 'Bold Ruler', '子', 'ナスルーラ', 'SP', '確立', 1.9, 0.0, 0.6, 5.3, false],
  ['ニアークティック', 'Nearctic', '親', '', 'SP', '確立(危)', 0.7, 0.1, 0.0, 2.1, false],
  ['ネアルコ', 'Nearco', '親', '', '無', '確立', 16.3, 11.6, 13.2, 25.4, false],
  ['ダンテ', 'Dante', '子', 'ネアルコ', '無', '確立(危)', 0.5, 0.0, 1.3, 0.2, false],
  ['モスボロー', 'Mossborough', '子', 'ネアルコ', '無', '確立(危)', 0.6, 0.7, 0.8, 0.5, false],
  ['ネイティヴダンサー', 'Native Dancer', '親', '', '無', '確立', 1.7, 0.0, 1.3, 3.8, false],
  ['ハイペリオン', 'Hyperion', '親', '', '無', '確立', 12.0, 7.7, 14.6, 14.2, false],
  ['オーエンテューダー', 'Owen Tudor', '子', 'ハイペリオン', 'SP', '確立', 2.2, 1.0, 4.6, 1.1, false],
  ['オリオール', 'Aureole', '子', 'ハイペリオン', 'ST', '確立', 1.8, 0.9, 4.4, 0.1, true],
  ['カーレッド', 'Khaled', '子', 'ハイペリオン', '無', '確立', 1.5, 0.0, 0.6, 3.9, false],
  ['チャイナロック', 'China Rock', '子', 'ハイペリオン', 'ST', '確立(危)', 0.5, 1.6, 0.1, 0.0, true],
  ['ロックフェラ', 'Rockefella', '子', 'ハイペリオン', '無', '確立(危)', 0.9, 1.8, 1.1, 0.0, false],
  ['ハンプトン', 'Hampton', '親', '', 'ST', '確立', 15.3, 11.9, 18.7, 16.3, true],
  ['ゲインズボロー', 'Gainsborough', '子', 'ハンプトン', '無', '確立', 1.3, 3.2, 0.4, 0.4, false],
  ['ファイントップ', 'Fine Top', '子', 'ハンプトン', '無', '確立(危)', 0.2, 0.0, 0.8, 0.0, false],
  ['ヒムヤー', 'Himyar', '親', '', '無', '確立', 2.0, 0.8, 0.0, 5.3, false],
  ['ファラリス', 'Phalaris', '親', '', 'SP', '確立', 30.7, 26.6, 29.2, 37.8, false],
  ['ファロス', 'Pharos', '子', 'ファラリス', '無', '確立', 3.4, 6.5, 3.1, 0.6, false],
  ['フェアウェイ', 'Fairway', '親', '', 'ST', '確立', 6.8, 7.1, 10.9, 2.6, true],
  ['ブランドフォード', 'Blandford', '親', '', 'ST', '確立', 9.4, 12.2, 12.3, 3.8, true],
  ['プリンスローズ', 'Prince Rose', '親', '', '無', '確立', 6.9, 7.5, 6.9, 6.4, false],
  ['シカンブル', 'Sicambre', '子', 'プリンスローズ', 'ST', '確立', 1.9, 2.3, 3.4, 0.0, true],
  ['プリンスキロ', 'Princequillo', '子', 'プリンスローズ', '無', '確立', 2.0, 0.4, 0.5, 5.1, false],
  ['プリンスビオ', 'Prince Bio', '子', 'プリンスローズ', 'ST', '確立(危)', 0.8, 0.9, 1.1, 0.4, true],
  ['ヘロド', 'Herod', '親', '', '無', '確立(危)', 0.6, 1.6, 0.3, 0.0, false],
  ['ザテトラーク', 'The Tetrarch', '子', 'ヘロド', 'SP', '確立(危)', 0.6, 1.6, 0.3, 0.0, false],
  ['ベンドア', 'Bend Or', '親', '', '無', '確立', 39.8, 38.0, 38.7, 44.9, false],
  ['ザボス', 'The Boss', '子', 'ベンドア', 'SP', '確立', 1.6, 2.0, 2.9, 0.1, false],
  ['ライジングフレーム', 'Rising Flame', '子', 'ベンドア', 'SP', '確立(危)', 0.4, 1.4, 0.0, 0.0, false],
  ['マッチェム', 'Matchem', '親', '', '無', '確立', 4.9, 3.8, 6.2, 5.0, false],
  ['マンノウォー', "Man o' War", '子', 'マッチェム', 'SP', '確立', 1.6, 1.8, 0.0, 3.0, false],
  ['レリック', 'Relic', '子', 'マッチェム', 'SP', '確立', 1.2, 0.1, 2.7, 1.0, false],
  ['ロイヤルチャージャー', 'Royal Charger', '親', '', '無', '確立', 2.8, 0.9, 0.7, 7.1, false]
];

export const SYSTEMS_1968_INIT = Object.freeze(RAW_1968.map(([jp, key, kind, parentJp, sysType, status, worldPct, jpPct, euPct, usPct, blocked]) => Object.freeze({
  jp, key, kind, isParent: kind === '親' || kind === '世', parentJp, sysType, status,
  worldPct, jpPct, euPct, usPct, nicksTargets: '', blocked
})));

function toUniqueSystems_(systemsOrMap) {
  if (!systemsOrMap) return [];
  if (Array.isArray(systemsOrMap)) return systemsOrMap;
  if (systemsOrMap instanceof Map) {
    const seen = new Set(), out = [];
    systemsOrMap.forEach((v) => { if (v && !seen.has(v)) { seen.add(v); out.push(v); } });
    return out;
  }
  return [];
}

function readPctField_(s, region) {
  if (!s) return 0;
  if (region === 'JP') return Number(s.jpPct || 0);
  if (region === 'US') return Number(s.usPct || 0);
  if (region === 'EU') return Number(s.euPct || 0);
  return Number(s.worldPct || 0);
}

/**
 * 計算系統於指定區域的「直屬子系統支配率」：
 * - 子系統：直接回傳自身區域%
 * - 親／世界系統：自動扣除所有直屬子系統（kind==='子' 且 parentJp===本系統）的該區%
 */
export function calcDirectSystemPct(sys, systemsOrMap = null, region = 'JP') {
  if (!sys) return { pct: null, rawPct: null, subPct: 0, isParentDeducted: false, pctKnown: false };
  const wp = Number(sys.worldPct || 0), jp = Number(sys.jpPct || 0), eu = Number(sys.euPct || 0), us = Number(sys.usPct || 0);
  const hasReg = jp > 0 || eu > 0 || us > 0;
  const pctKnown = Boolean(sys.pctKnown || wp > 0 || hasReg);
  if (!pctKnown) return { pct: null, rawPct: null, subPct: 0, isParentDeducted: false, pctKnown: false };

  const effReg = (region === 'WORLD' || !hasReg) ? 'WORLD' : region;
  const rawPct = readPctField_(sys, effReg);
  const isPar = Boolean(sys.isParent || sys.kind === '親' || sys.kind === '世');
  if (!isPar) {
    return { pct: Number(rawPct.toFixed(2)), rawPct: Number(rawPct.toFixed(2)), subPct: 0, isParentDeducted: false, pctKnown: true };
  }

  const list = toUniqueSystems_(systemsOrMap);
  if (!list.length) {
    return { pct: Number(rawPct.toFixed(2)), rawPct: Number(rawPct.toFixed(2)), subPct: 0, isParentDeducted: false, pctKnown: true };
  }
  const pKeys = new Set([normKey(sys.jp), normKey(sys.key), normKey(String(sys.jp || '').replace(/系$/, ''))].filter(Boolean));
  let subPct = 0, childCnt = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (!c || c === sys || c.isParent || c.kind === '親' || c.kind === '世') continue;
    const cpk = normKey(String(c.parentJp || '').replace(/系$/, ''));
    if (!cpk || !pKeys.has(cpk)) continue;
    subPct += readPctField_(c, effReg);
    childCnt++;
  }
  const direct = childCnt > 0 ? Math.max(0, rawPct - subPct) : rawPct;
  return {
    pct: Number(direct.toFixed(2)),
    rawPct: Number(rawPct.toFixed(2)),
    subPct: Number(subPct.toFixed(2)),
    isParentDeducted: childCnt > 0 && subPct > 0,
    pctKnown: true
  };
}

/**
 * 將 1968 PS5 實機 49 系統支配率無損同步至既有 02 系統表（100% 保留原本已設的ニックス對象）
 */
export function mergeSystems1968Preset(existingSystems = []) {
  const existList = Array.isArray(existingSystems) ? existingSystems : [];
  const existByKey = new Map();
  existList.forEach((s) => {
    if (!s) return;
    const k1 = normKey(s.jp), k2 = normKey(s.key);
    if (k1) existByKey.set(k1, s);
    if (k2) existByKey.set(k2, s);
  });

  const usedOld = new Set();
  const out = [];
  let updatedCount = 0, addedCount = 0;

  SYSTEMS_1968_INIT.forEach((p) => {
    const hit = existByKey.get(normKey(p.jp)) || existByKey.get(normKey(p.key)) || null;
    if (hit) {
      usedOld.add(hit);
      updatedCount++;
      out.push(Object.assign({}, hit, {
        jp: p.jp, key: hit.key || p.key, kind: p.kind, isParent: p.isParent,
        parentJp: p.parentJp, sysType: p.sysType, status: p.status,
        worldPct: p.worldPct, jpPct: p.jpPct, euPct: p.euPct, usPct: p.usPct,
        nicksTargets: hit.nicksTargets || '',
        blocked: p.blocked
      }));
    } else {
      addedCount++;
      out.push(Object.assign({}, p));
    }
  });

  // 保留 02 表中其他自訂／未來系統（不誤刪）
  let keptExtra = 0;
  existList.forEach((s) => {
    if (s && !usedOld.has(s)) { out.push(Object.assign({}, s)); keptExtra++; }
  });
  return { systems: out, updatedCount, addedCount, keptExtra };
}

export function formatSystems1968Tsv(list = SYSTEMS_1968_INIT) {
  const hdr = ['系統名', '英文鍵', '種類', '所屬親系統', '特性', '状況', '世界%', '日本%', '欧州%', '米国%', 'ニックス對象系統', '封殺黑名單'].join('\t');
  const rows = (list || []).map((s) => [
    s.jp || '', s.key || '', s.kind || '子',
    (s.kind === '親' || s.kind === '世' || s.isParent) ? '-----' : (s.parentJp || ''),
    s.sysType || '無', s.status || '確立',
    s.worldPct ?? 0, s.jpPct ?? 0, s.euPct ?? 0, s.usPct ?? 0,
    s.nicksTargets || '', s.blocked ? 'TRUE' : 'FALSE'
  ].join('\t'));
  return [hdr, ...rows].join('\n');
}
