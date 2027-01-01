// WP10 2026 V6.0.7-P1 — Pure Zero-DOM Extra Breeding Theories, Light Note Tags, Est. Foal SP Avg & Notable Offspring
// 零改 01 表 41 欄契約：支援 [白徴:...]、[名牝] 輕量備註標籤；補齊 7 大零輸入配合理論＋均SP公式＋史實神駒(仔>=6)標記
import { normKey, escHtml } from './engine_dict.js';

function getSchedParam_(key, fallback, ctx) {
  const r = ((ctx && ctx.scheduleParams) || []).find((p) => p && p.key === key);
  return (r && r.value !== '' && r.value !== undefined && r.value !== null) ? r.value : fallback;
}

export const WHITE_MARKING_OPTIONS = Object.freeze([
  '', '無', '小星', '星', '大星', '流星', '大流星', '作', '白面', '群組1', '群組2', '群組3'
]);

const WHITE_MARK_RE = /\[白徴:([^\]]+)\]/;
const FAMOUS_MARE_RE = /\[名牝(?:系)?\]/;

export function getWhiteMarkingFromNote(note) {
  const m = String(note || '').match(WHITE_MARK_RE);
  return m ? String(m[1] || '').trim() : '';
}

export function setWhiteMarkingInNote(note, val) {
  const clean = String(note || '').replace(/\s*\[白徴:[^\]]*\]/g, '').trim();
  const v = String(val || '').trim();
  if (!v) return clean;
  return clean ? `${clean} [白徴:${v}]` : `[白徴:${v}]`;
}

export function isFamousMareLineFromNote(note) {
  return FAMOUS_MARE_RE.test(String(note || ''));
}

export function setFamousMareLineInNote(note, flag) {
  const clean = String(note || '').replace(/\s*\[名牝(?:系)?\]/g, '').trim();
  if (!flag) return clean;
  return clean ? `${clean} [名牝]` : '[名牝]';
}

function getFamousMareFamilySet_(ctx) {
  const raw = String(getSchedParam_('FAMOUS_MARE_LINES', '', ctx) || '').trim();
  const set = new Set();
  if (!raw) return set;
  raw.split(/[,，、/|;\n]+/).forEach((x) => {
    const k = normKey(String(x || '').replace(/系$/, '').trim());
    if (k) set.add(k);
  });
  return set;
}

function getCleanFemaleFamily_(horse) {
  if (!horse) return '';
  const f = String(horse.femaleFamily || '').trim();
  if (!f || f === '無' || f === '-' || f === 'なし' || f === '不明') return '';
  return f;
}

// 1. 基準交配 (+2・日本限定)：日本區母馬，且父或母「僅單方」血統表內含近親
export function evalKijunKoubai({ sPed, dPed, damRegion, g, evalInbFn }) {
  if (damRegion !== 'JP' || !sPed || !dPed || !g || typeof evalInbFn !== 'function') {
    return { bonus: 0, label: '' };
  }
  const hasInternalInb = (ped) => {
    if (!ped || !ped.f || !ped.m) return false;
    const fPed = g.resolvePed3(ped.f);
    const mPed = g.resolvePed3(ped.m);
    const res = evalInbFn(ped.f, fPed, ped.m, mPed, g);
    return Boolean(res && res.commonNames && res.commonNames.length > 0);
  };
  const sireHas = hasInternalInb(sPed);
  const damHas = hasInternalInb(dPed);
  if (sireHas !== damHas) {
    return { bonus: 2, label: '基準交配 (+2)' };
  }
  return { bonus: 0, label: '' };
}

// 2. ドサージュ理論 (+2・歐洲限定)：歐洲區母馬，4代血統內已確立系統種牡馬點數合計 >= 32 (父16/祖父8/曾祖父4/高祖父2)
export function evalDosageTheory({ effSire, sPed, dPed, damRegion, g, simMap, getDirectEstFn }) {
  if (damRegion !== 'EU' || !sPed || !dPed || typeof getDirectEstFn !== 'function') {
    return { bonus: 0, points: 0, label: '' };
  }
  const isEst = (o) => {
    if (!o || o._yearConflict || o.sex === '牝') return false;
    const dir = getDirectEstFn(o, g, simMap);
    if (dir) return true;
    const t = String(o.stallionFactorTier || '');
    return t.includes('世界') || t.includes('大種') || t.includes('名種');
  };
  const sg3 = Array.isArray(sPed.g3Objs) ? sPed.g3Objs : [];
  const dg3 = Array.isArray(dPed.g3Objs) ? dPed.g3Objs : [];
  const weighted = [
    [effSire, 16],
    [sPed.f, 8], [dPed.f, 8],
    [sPed.ff, 4], [sPed.mf, 4], [dPed.ff, 4], [dPed.mf, 4],
    [sg3[0], 2], [sg3[2], 2], [sg3[4], 2], [sg3[6], 2],
    [dg3[0], 2], [dg3[2], 2], [dg3[4], 2], [dg3[6], 2]
  ];
  let pts = 0;
  weighted.forEach(([o, w]) => { if (isEst(o)) pts += w; });
  if (pts >= 32) return { bonus: 2, points: pts, label: 'ドサージュ理論 (+2)' };
  return { bonus: 0, points: pts, label: '' };
}

// 3. ラスムッセン・ファクター (+2・美國限定)：美國區母馬，成立牝馬近親或合格全きょうだい近親
export function evalRasmussenFactor({ inb, damRegion }) {
  if (damRegion !== 'US' || !inb) return { bonus: 0, label: '' };
  const hasMareInb = Array.isArray(inb.ancDetails) && inb.ancDetails.some((d) => d && d.isDamLineInb);
  const hasFullSib = Boolean(inb.hasQualifyingFullSibling);
  if (hasMareInb || hasFullSib) {
    return { bonus: 2, label: 'ラスムッセン・ファクター (+2)' };
  }
  return { bonus: 0, label: '' };
}

// 4. メールライン活性配合 (+3/+6/+10)：父同區流行 × 母系底線3代(母/母母/母母母)皆同區零細
export function evalMailLineActive({ sPed, effDam, dPed, sireGen1Sys, sireRegion, damRegion, sysRef, g, simMap, isPopFn, isRareFn, getEffSysFn }) {
  if (!sireGen1Sys || !effDam || !dPed || !sPed) return { bonus: 0, label: '' };
  if (!isPopFn(sireGen1Sys, sireRegion, sysRef)) return { bonus: 0, label: '' };
  const btmNodes = [effDam, dPed.m, dPed.mm];
  const allRareBtm = btmNodes.every((n) => n && !n._yearConflict && isRareFn(getEffSysFn(n, g, simMap), damRegion, sysRef));
  if (!allRareBtm) return { bonus: 0, label: '' };

  const dG3 = [dPed.ff, dPed.fm, dPed.mf, dPed.mm];
  let dKnown = 0, dAllRare = true;
  dG3.forEach((n) => {
    if (!n || n._yearConflict) return;
    const s = getEffSysFn(n, g, simMap);
    if (!s) return;
    dKnown++;
    if (!isRareFn(s, damRegion, sysRef)) dAllRare = false;
  });
  const lv2Ok = dKnown >= 2 && dAllRare;
  const sG3Pop = lv2Ok && [sPed.ff, sPed.fm, sPed.mf, sPed.mm].every((n) => (
    n && !n._yearConflict && isPopFn(getEffSysFn(n, g, simMap), sireRegion, sysRef)
  ));
  if (sG3Pop) return { bonus: 10, label: 'メールライン活性Lv3 (+10)' };
  if (lv2Ok) return { bonus: 6, label: 'メールライン活性Lv2 (+6)' };
  return { bonus: 3, label: 'メールライン活性Lv1 (+3)' };
}

// 5. 一般／母系／全兄妹近親爆發力 ＋ 隔世遺傳 (父母雙無能力因子，取祖父スピード因子×3)
export function evalInbreedAndAtavism({ effSire, sPed, effDam, dPed, inb, countAllFacFn, countSpFacFn }) {
  const items = [];
  let bonus = 0;
  if (inb && Array.isArray(inb.commonNames) && inb.commonNames.length > 0 && !inb.isMiracleBlood) {
    const pct = Number(inb.inbredPct || 0);
    let pctPts = 0;
    if (pct >= 31.25) pctPts = 5;
    else if (pct >= 25) pctPts = 4;
    else if (pct >= 18.75) pctPts = 3;
    else if (pct >= 12.5) pctPts = 1;

    let damLineSpPts = 0, sireLineSpPts = 0;
    (inb.ancDetails || []).forEach((d) => {
      const sp = Number(d && d.spFacCount) || 0;
      if (sp <= 0) return;
      if (d.isDamLineInb) damLineSpPts += sp * 4;
      else sireLineSpPts += sp * 3;
    });
    const inbTotal = pctPts + damLineSpPts + sireLineSpPts;
    if (inbTotal > 0) {
      bonus += inbTotal;
      const lbl = damLineSpPts > 0 ? '母系インブリード' : 'インブリード';
      items.push(`${lbl} (+${inbTotal})`);
    }
  }
  if (inb && inb.hasQualifyingFullSibling) {
    bonus += 3;
    items.push('全きょうだいインブリード (+3)');
  }
  // 隔世遺傳：嚴格限定父母雙方皆無能力因子，由父父(優先)或母父帶能力因子觸發，スピード因子每顆 +3
  if (countAllFacFn(effSire) === 0 && countAllFacFn(effDam) === 0) {
    const gp = (sPed && sPed.f && countAllFacFn(sPed.f) >= 1)
      ? sPed.f
      : ((dPed && dPed.f && countAllFacFn(dPed.f) >= 1) ? dPed.f : null);
    if (gp) {
      const gpSp = countSpFacFn(gp);
      if (gpSp > 0) {
        const av = gpSp * 3;
        bonus += av;
        items.push(`隔世遺伝 (+${av})`);
      }
    }
  }
  return { bonus, items };
}

// 6. ST昇華 / 無系昇華 / SP・ST 融合配合
export function evalSystemSublimationExtra({
  sireGen1Sys, damGen1Sys, sffSys, smfSys, dffSys, dmfSys,
  gen3Anc8, missingGen3Slots, effDam, dPed, g, simMap, getEffSysFn, countAllFacFn
}) {
  const items = [];
  let bonus = 0;
  const sType = sireGen1Sys ? (sireGen1Sys.sysType || '無') : '';
  const dType = damGen1Sys ? (damGen1Sys.sysType || '無') : '';

  // 6a. ST 昇華配合（父=ST系、母=ST系或帶能力因子）
  if (sType === 'ST' && (dType === 'ST' || countAllFacFn(effDam) >= 1)) {
    const damMomStOk = Boolean((dmfSys && dmfSys.sysType === 'ST') || countAllFacFn(dPed && dPed.m) >= 1);
    const gen2AllST = [sffSys, smfSys, dffSys].every((s) => s && s.sysType === 'ST') && damMomStOk;
    const gen3AllST = gen2AllST && missingGen3Slots === 0 && gen3Anc8.every((a, idx) => {
      const s = getEffSysFn(a, g, simMap);
      return Boolean((s && s.sysType === 'ST') || ((idx === 5 || idx === 7) && countAllFacFn(a) >= 1));
    });
    if (gen3AllST) { bonus += 5; items.push('ST昇華Lv3 (+5)'); }
    else if (gen2AllST) { bonus += 3; items.push('ST昇華Lv2 (+3)'); }
    else { bonus += 1; items.push('ST昇華Lv1 (+1)'); }
  }

  // 6b. 無系昇華配合（父、母與 2 代 4 格皆為「無」特性）
  if (sType === '無' && dType === '無') {
    const g2AllNone = [sffSys, smfSys, dffSys, dmfSys].every((s) => s && (s.sysType || '無') === '無');
    if (g2AllNone) {
      const g3AllNone = missingGen3Slots === 0 && gen3Anc8.every((a) => {
        const s = getEffSysFn(a, g, simMap);
        return Boolean(s && (s.sysType || '無') === '無');
      });
      if (g3AllNone) { bonus += 3; items.push('無系昇華Lv3 (+3)'); }
      else { bonus += 2; items.push('無系昇華Lv2 (+2)'); }
    }
  }

  // 6c. SP・ST 融合配合（父與母為相反 SP/ST，且 2 代 4 線皆為 SP 或 ST 且雙側兼具）
  if ((sType === 'SP' && dType === 'ST') || (sType === 'ST' && dType === 'SP')) {
    const g2Types = [sffSys, smfSys, dffSys, dmfSys].map((s) => (s ? (s.sysType || '無') : ''));
    const allSpSt = g2Types.every((t) => t === 'SP' || t === 'ST');
    if (allSpSt && g2Types.includes('SP') && g2Types.includes('ST')) {
      bonus += 5;
      items.push('SP・ST融合配合 (+5)');
    }
  }
  return { bonus, items };
}

// 7. 牝系／名牝系／W名牝系配合 (+2/+3/+4) ＋ 白徴そっくりさん配合 (+2)
export function evalMareLineAndSokkuri({ effSire, effDam, ctx }) {
  const items = [];
  let bonus = 0;

  const sFam = getCleanFemaleFamily_(effSire);
  const dFam = getCleanFemaleFamily_(effDam);
  if (sFam && dFam) {
    const famousSet = getFamousMareFamilySet_(ctx);
    const sFamous = isFamousMareLineFromNote(effSire.note) || famousSet.has(normKey(sFam.replace(/系$/, '')));
    const dFamous = isFamousMareLineFromNote(effDam.note) || famousSet.has(normKey(dFam.replace(/系$/, '')));
    if (sFamous && dFamous) { bonus += 4; items.push('W名牝系配合 (+4)'); }
    else if (sFamous || dFamous) { bonus += 3; items.push('名牝系配合 (+3)'); }
    else { bonus += 2; items.push('牝系配合 (+2)'); }
  }

  const sCoat = String((effSire && effSire.coat) || '').trim();
  const dCoat = String((effDam && effDam.coat) || '').trim();
  const sWm = getWhiteMarkingFromNote(effSire && effSire.note);
  const dWm = getWhiteMarkingFromNote(effDam && effDam.note);
  if (sCoat && dCoat && sCoat === dCoat && sWm && dWm && sWm === dWm) {
    bonus += 2;
    items.push('そっくりさん配合 (+2)');
  }
  return { bonus, items };
}

// 8. WP10 2026 ドラマ因子配合（具名同名因子計入爆發 +3；舊通用「有」維持建議分不破 B-03）
export function evalDramaFactorV2026({ effSire, effDam, preset, ctx, getBreedParamFn }) {
  const sDrama = String((effSire && effSire.dramaFactor) || '').trim();
  const dDrama = String((effDam && effDam.dramaFactor) || '').trim();
  if (!sDrama || !dDrama || sDrama === '無' || dDrama === '無') {
    return { explosionAdd: 0, breakdownLabel: '', adviceAdd: 0, adviceLabel: '' };
  }
  const dv = Number(getBreedParamFn('DRAMA_FUSION', preset, 3, ctx));
  if (sDrama !== '有' && dDrama !== '有' && sDrama === dDrama) {
    return { explosionAdd: dv, breakdownLabel: `ドラマ因子融合[${sDrama}] (+${dv})`, adviceAdd: 0, adviceLabel: '' };
  }
  return { explosionAdd: 0, breakdownLabel: '', adviceAdd: dv, adviceLabel: `⚡ ドラマ融合 (建議+${dv}・不計爆發)` };
}

// 9. 預估仔馬 SP 均標（均SP = (父SP+母SP)/3 + (父仔出+母仔出)*0.85 + 爆發力*0.55 + 雙親SP因子數*0.8）
function readSpNum_(h) {
  if (!h) return 55;
  if (Number(h.speed) > 0) return Number(h.speed);
  const g = String(h.spGrade || h.speedGrade || '').trim();
  const n = parseInt(g, 10);
  if (!isNaN(n) && n > 0) return n;
  const map = { 'S+': 79, S: 76, 'A+': 74, A: 72, 'B+': 70, B: 68, 'C+': 66, C: 64, 'D+': 62, D: 60 };
  return map[g] || 55;
}

export function calcEstFoalSpAvg({ sire, dam, explosion, totalSpFac = 0, forbidden = false }) {
  if (forbidden) return 0;
  const sSp = readSpNum_(sire);
  const dSp = readSpNum_(dam);
  const sKd = Number((sire && sire.subOutput) || 0);
  const dKd = Number((dam && dam.subOutput) || 0);
  const exp = Math.max(0, Number(explosion) || 0);
  const spf = Math.max(0, Number(totalSpFac) || 0);
  const val = ((sSp + dSp) / 3) + (sKd + dKd) * 0.85 + exp * 0.55 + spf * 0.8;
  return Number(val.toFixed(1));
}

// 10. 配合理論高分亮標分級器（供 P2 動態明細視窗高亮顯示 血脈活性8 / 奇跡 / ラインブリード 等）
export function classifyBreakdownItem(label) {
  const s = String(label || '');
  const m = s.match(/\(\+(\d+)/);
  const pts = m ? Number(m[1]) : 0;
  if (pts >= 6 || /血脈活性化8|奇跡の血量|ラインブリード|ボトムライン|メールライン|真疾風|真稲妻/.test(s)) {
    return { tier: 'high', pts, badgeCls: 'bd-high' };
  }
  if (pts >= 3 || /母父◎|ニックス|完全型|3冠|名牝|SP・ST融合|隔世|そっくり/.test(s)) {
    return { tier: 'mid', pts, badgeCls: 'bd-mid' };
  }
  return { tier: 'base', pts, badgeCls: 'bd-base' };
}

// 11. 未來史實神駒過濾（預設只報仔出 >= 6 並附註 (仔N)）
export const DEFAULT_NOTABLE_FOAL_KODASHI = 6;

export function filterNotableFutureOffspring(foals = [], minKodashi = DEFAULT_NOTABLE_FOAL_KODASHI) {
  const minK = Number(minKodashi) || 0;
  return (Array.isArray(foals) ? foals : []).filter((c) => Number((c && c.subOutput) || 0) >= minK);
}

export function formatFutureOffspringTag(foal) {
  if (!foal) return '';
  const yr = foal.birthYear ? `${foal.birthYear}` : '';
  const nm = foal.nameJp || foal.nameEn || '?';
  const kd = Number(foal.subOutput || 0);
  return `${yr ? yr + ' ' : ''}${nm}${kd > 0 ? `(仔${kd})` : ''}`;
}

export function formatFutureOffspringBadgeText(foals = [], opts = {}) {
  const minK = opts.minKodashi !== undefined ? Number(opts.minKodashi) : DEFAULT_NOTABLE_FOAL_KODASHI;
  const maxShow = Number(opts.maxShow || 2);
  const list = filterNotableFutureOffspring(foals, minK);
  if (!list.length) return '';
  const shown = list.slice(0, maxShow).map(formatFutureOffspringTag).join('、');
  return list.length > maxShow ? `⚠️防ロスト:${shown}等${list.length}匹` : `⚠️防ロスト:${shown}`;
}
// 12. V6.0.8 血統表彩/金/銀馬分級＋輕量內嵌 SVG 馬頭圖示＋3代7格活力源化統計
export function classifyPedigreeHorseTier(obj, g) {
  if (!obj || obj._yearConflict || obj.sex === '牝') return '';
  const tierTxt = String(obj.stallionFactorTier || '');
  if (tierTxt.includes('世界')) return 'WORLD';
  if (g && g.sysByKey) {
    const keys = [obj.nameJp, obj.nameEn].filter(Boolean);
    for (let i = 0; i < keys.length; i++) {
      const nk = normKey(keys[i]);
      const aliases = typeof g.getAliasKeys === 'function' ? g.getAliasKeys(nk) : [nk];
      for (let j = 0; j < aliases.length; j++) {
        const hit = g.sysByKey.get(aliases[j]);
        if (hit && !String(hit.status || '').includes('未確立')) {
          if (hit.isWorld || hit.kind === '世') return 'WORLD';
          if (hit.isParent || hit.kind === '親') return 'GREAT';
          return 'FAMOUS';
        }
      }
    }
  }
  if (tierTxt.includes('大種')) return 'GREAT';
  if (tierTxt.includes('名種')) return 'FAMOUS';
  return '';
}

const HORSE_HEAD_PATH = 'M11.8 2.2c-.9.2-1.8.8-2.4 1.5L7.6 2.9 7 4.6c-1.5.7-2.6 2.1-3.1 3.7l-1.4 2.1c-.4.6-.1 1.4.6 1.6l1.7.4c.5.1 1-.1 1.3-.5l1-1.3.4 3.2h5.3c.7-2.3 1-5 .6-7.6-.2-1.7-.7-3.1-1.6-4z';

export function renderPedigreeHorseIconHtml(tier) {
  if (!tier) return '';
  const meta = tier === 'WORLD'
    ? { cls: 'tier-world', title: '彩馬（世界系統・大種牡馬因子＋母父額外+1）', fill: 'url(#wp10RainbowHorse)' }
    : (tier === 'GREAT'
      ? { cls: 'tier-great', title: '金馬（親系統・大種牡馬因子）', fill: '#fbbf24' }
      : { cls: 'tier-famous', title: '銀馬（子系統・名種牡馬因子）', fill: '#e2e8f0' });
  const defs = tier === 'WORLD'
    ? '<defs><linearGradient id="wp10RainbowHorse" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f472b6"/><stop offset="35%" stop-color="#fbbf24"/><stop offset="70%" stop-color="#34d399"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient></defs>'
    : '';
  return `<svg class="ped-horse-ico ${meta.cls}" viewBox="0 0 16 16" width="14" height="14" aria-label="${meta.title}"><title>${meta.title}</title>${defs}<path d="${HORSE_HEAD_PATH}" fill="${meta.fill}" stroke="#0f172a" stroke-width="0.7"/></svg>`;
}

export function countPedigreeVitalityTiers(ped3, g) {
  const out = { world: 0, great: 0, famous: 0, total: 0 };
  if (!ped3 || !g) return out;
  const g3 = Array.isArray(ped3.g3Objs) ? ped3.g3Objs : [];
  const slots7 = [ped3.f, ped3.ff, ped3.mf, g3[0], g3[2], g3[4], g3[6]];
  slots7.forEach((o) => {
    const t = classifyPedigreeHorseTier(o, g);
    if (t === 'WORLD') { out.world++; out.total++; }
    else if (t === 'GREAT') { out.great++; out.total++; }
    else if (t === 'FAMOUS') { out.famous++; out.total++; }
  });
  return out;
}

export function renderPedigreeTierSummaryHtml(counts) {
  if (!counts) return '';
  const w = Number(counts.world) || 0, g = Number(counts.great) || 0, f = Number(counts.famous) || 0;
  const tot = Number(counts.total) || (w + g + f);
  return `<span class="ped-tier-sum" title="3代內會算進活力源化的7格種牡馬（彩馬計為大種牡馬因子）">`
    + (w > 0 ? `<span class="ped-sum-chip tier-world">🌈彩:${w}</span>` : '')
    + `<span class="ped-sum-chip tier-great">🥇金:${g}</span>`
    + `<span class="ped-sum-chip tier-famous">🥈銀:${f}</span>`
    + `<span class="muted" style="font-size:10.5px">活力源${tot}/7</span></span>`;
}

// 13. V6.0.8 三角防史實馬警告（一般神駒仔>=6 黃三角；魔王級 bossRadar 或仔>=9 紅金魔王三角）
export function classifyFutureOffspringAlert(foals = [], bossSet = null, minKodashi = DEFAULT_NOTABLE_FOAL_KODASHI) {
  const minK = Number(minKodashi) || 0;
  const isBossHorse = (f) => {
    if (!f) return false;
    if (Number(f.subOutput || 0) >= 9) return true;
    if (bossSet && typeof bossSet.has === 'function') {
      const k1 = normKey(f.nameJp), k2 = normKey(f.nameEn);
      if ((k1 && bossSet.has(k1)) || (k2 && bossSet.has(k2))) return true;
    }
    return false;
  };
  const list = (Array.isArray(foals) ? foals : [])
    .filter((f) => f && (Number(f.subOutput || 0) >= minK || isBossHorse(f)))
    .map((f) => Object.assign({}, f, { _isBossFoal: isBossHorse(f) }))
    .sort((a, b) => (Number(b._isBossFoal) - Number(a._isBossFoal)) || (Number(b.subOutput || 0) - Number(a.subOutput || 0)) || ((Number(a.birthYear) || 0) - (Number(b.birthYear) || 0)));
  const bossCount = list.filter((x) => x._isBossFoal).length;
  const hoverText = list.length
    ? `🛡️ 未來史實神駒 (${list.length}匹・點擊快選待買)：\n` + list.slice(0, 8).map((f) => `${f._isBossFoal ? '👑魔王 ' : '• '}${f.birthYear || '?'} ${f.nameJp || f.nameEn || '?'} (${f.sex || '?'}${Number(f.subOutput || 0) > 0 ? `・仔${f.subOutput}` : ''})`).join('\n')
    : '';
  return { list, count: list.length, hasBoss: bossCount > 0, bossCount, hoverText };
}

export function renderOffspringTriHtml(alertObj, mareKey = '') {
  if (!alertObj || !alertObj.count) return '';
  const cls = alertObj.hasBoss ? 'tri-boss' : 'tri-warn';
  const icon = alertObj.hasBoss ? `🔺👑${alertObj.count}` : `⚠️${alertObj.count}`;
  return `<button type="button" class="foal-tri-btn ${cls}" data-fk="${escHtml(mareKey)}" title="${escHtml(alertObj.hoverText)}">${icon}</button>`;
}
