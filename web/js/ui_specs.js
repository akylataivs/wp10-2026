/**
 * WP10 2026 V6.0.8 — Pure Zero-DOM Shared Capability & PS5 Octagon Radar UI Module (ui_specs.js)
 * 新增選用參數 hideKodashi（避免與卡片置頂大仔出重複）與 compactMax79（將 [79/S+ 滿改] 併入 SP:79⚡ 省高度）
 */

import { escHtml } from './engine_dict.js';
import {
  cleanPlaceholder, cleanHexGrade, parseMasterS7,
  normalizeTemper, normalizeRunningStyle
} from './engine_params.js';
import { isRetireRaceYearValid, isRetireBreedYearValid } from './engine_filter_sort.js';
import { evaluateFictionalHorse, isHistoricalMaxCapsule, getRoleFromNote, ROLE_LABELS } from './engine_strategy.js';

export const OCTAGON_AXES = [
  { key: 'sp', label: 'スピード', short: 'SP', deg: -90 },
  { key: 'konjo', label: '勝負根性', short: '根', deg: -45 },
  { key: 'power', label: 'パワー', short: 'パ', deg: 0 },
  { key: 'kenko', label: '健康', short: '健', deg: 45 },
  { key: 'kashikosa', label: '賢さ', short: '賢', deg: 90 },
  { key: 'seishin', label: '精神力', short: '精', deg: 135 },
  { key: 'junan', label: '柔軟性', short: '柔', deg: 180 },
  { key: 'shunpatsu', label: '瞬発力', short: '瞬', deg: 225 }
];

const GRADE_TIER_MAP = {
  G: 1, 'G+': 2, F: 3, 'F+': 4, E: 5, 'E+': 6, D: 7, 'D+': 8,
  C: 9, 'C+': 10, B: 11, 'B+': 12, A: 13, 'A+': 14, S: 15, 'S+': 16
};

export function gradeToOctTier(raw) {
  const g = cleanHexGrade(raw);
  return g ? (GRADE_TIER_MAP[g] || 0) : 0;
}

export function spToOctTier(raw) {
  const s = cleanPlaceholder(raw);
  if (!s) return 0;
  const up = s.toUpperCase();
  if (GRADE_TIER_MAP[up]) return GRADE_TIER_MAP[up];
  const n = Number(s);
  if (!isFinite(n) || n <= 0) return 0;
  if (n <= 45) return 1;
  if (n >= 79) return 16;
  return Number((1 + ((n - 45) / 34) * 15).toFixed(2));
}

function octValueColor(valStr, isSp) {
  const s = String(valStr || '').trim().toUpperCase();
  if (!s || s === '-') return '#64748b';
  if (s === 'S+' || s === 'S') return '#fbbf24';
  if (s === 'A+' || s === 'A') return '#38bdf8';
  if (isSp) {
    const n = Number(s);
    if (isFinite(n) && n > 0) {
      if (n >= 75) return '#fbbf24';
      if (n >= 70) return '#38bdf8';
      if (n >= 60) return '#e2e8f0';
      return '#64748b';
    }
  }
  if (/^[BC]\+?$/.test(s)) return '#e2e8f0';
  return '#64748b';
}

const NOTE_GRADE_TOKEN = '(S\\+|S|A\\+|A|B\\+|B|C\\+|C|D\\+|D|E\\+|E|F\\+|F|G\\+|G)';
const NOTE_SEP_L = '(?:^|[\\s/・,，、(|（])';
const NOTE_SEP_R = '(?=$|[\\s/・,，、)|）])';
const NOTE_SP_RE = new RegExp(`${NOTE_SEP_L}(?:SP|スピード)\\s*[:：=]?\\s*(S\\+|S|A\\+|A|B\\+|B|C\\+|C|D\\+|D|E\\+|E|F\\+|F|G\\+|G|[4-7][0-9])${NOTE_SEP_R}`, 'i');
const NOTE_HEX_PATTERNS = [
  ['konjo', new RegExp(`${NOTE_SEP_L}(?:勝負根性|根性|根)\\s*[:：=]?\\s*${NOTE_GRADE_TOKEN}${NOTE_SEP_R}`, 'i')],
  ['power', new RegExp(`${NOTE_SEP_L}(?:パワー|パワ|パ)\\s*[:：=]?\\s*${NOTE_GRADE_TOKEN}${NOTE_SEP_R}`, 'i')],
  ['kenko', new RegExp(`${NOTE_SEP_L}(?:健康|健)\\s*[:：=]?\\s*${NOTE_GRADE_TOKEN}${NOTE_SEP_R}`, 'i')],
  ['kashikosa', new RegExp(`${NOTE_SEP_L}(?:賢さ|賢)\\s*[:：=]?\\s*${NOTE_GRADE_TOKEN}${NOTE_SEP_R}`, 'i')],
  ['seishin', new RegExp(`${NOTE_SEP_L}(?:精神力|精神|精)\\s*[:：=]?\\s*${NOTE_GRADE_TOKEN}${NOTE_SEP_R}`, 'i')],
  ['junan', new RegExp(`${NOTE_SEP_L}(?:柔軟性|柔軟|柔)\\s*[:：=]?\\s*${NOTE_GRADE_TOKEN}${NOTE_SEP_R}`, 'i')],
  ['shunpatsu', new RegExp(`${NOTE_SEP_L}(?:瞬発力|瞬発|瞬)\\s*[:：=]?\\s*${NOTE_GRADE_TOKEN}${NOTE_SEP_R}`, 'i')]
];

export function parseHexFromNote(note) {
  const s = String(note || '');
  const out = { sp: '', konjo: '', power: '', kenko: '', kashikosa: '', seishin: '', junan: '', shunpatsu: '' };
  if (!s) return out;
  const spM = s.match(NOTE_SP_RE);
  if (spM) out.sp = spM[1].toUpperCase();
  for (const [k, re] of NOTE_HEX_PATTERNS) {
    const m = s.match(re);
    if (m) out[k] = cleanHexGrade(m[1].toUpperCase());
  }
  return out;
}

function getEffectiveHexValues(effH) {
  const h = effH || {};
  const s7 = parseMasterS7(h.s7);
  const nh = parseHexFromNote(h.note);
  const spDisp = cleanPlaceholder(h.spGrade || h.speedGrade || (h.speed ? String(h.speed) : '')) || nh.sp;
  return {
    sp: spDisp,
    konjo: cleanHexGrade(h.konjo) || s7.konjo || nh.konjo || '',
    power: cleanHexGrade(h.power) || s7.power || nh.power || '',
    kenko: cleanHexGrade(h.kenko) || s7.kenko || nh.kenko || '',
    kashikosa: cleanHexGrade(h.kashikosa) || s7.kashikosa || nh.kashikosa || '',
    seishin: cleanHexGrade(h.seishin) || s7.seishin || nh.seishin || '',
    junan: cleanHexGrade(h.junan) || s7.junan || nh.junan || '',
    shunpatsu: cleanHexGrade(h.shunpatsu) || s7.shunpatsu || nh.shunpatsu || ''
  };
}

export function renderHorseOctagonHtml(effH, opts = {}) {
  if (!effH) return '';
  const vals = getEffectiveHexValues(effH);
  const tiers = OCTAGON_AXES.map((ax) => (ax.key === 'sp' ? spToOctTier(vals.sp) : gradeToOctTier(vals[ax.key])));
  const hasData = tiers.some((t) => t > 0);
  if (!hasData && !opts.allowEmpty) return '';

  const W = 196, H = 166, cx = 98, cy = 83, R = 41;
  const pt = (deg, r) => {
    const rad = (deg * Math.PI) / 180;
    return [cx + Math.cos(rad) * r, cy + Math.sin(rad) * r];
  };
  const fmtPt = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;

  const gridRings = [0.25, 0.5, 0.75, 1.0].map((frac, idx) => {
    const pts = OCTAGON_AXES.map((ax) => fmtPt(pt(ax.deg, R * frac))).join(' ');
    const op = idx === 3 ? '0.58' : '0.32';
    return `<polygon points="${pts}" fill="none" stroke="#94a3b8" stroke-opacity="${op}" stroke-width="${idx === 3 ? '1' : '0.75'}"/>`;
  }).join('');

  const spokes = OCTAGON_AXES.map((ax) => {
    const [x2, y2] = pt(ax.deg, R);
    return `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#94a3b8" stroke-opacity="0.28" stroke-width="0.7"/>`;
  }).join('');

  const dataPtsArr = OCTAGON_AXES.map((ax, i) => pt(ax.deg, R * (tiers[i] / 16)));
  const dataPoly = hasData
    ? `<polygon class="oct-data" points="${dataPtsArr.map(fmtPt).join(' ')}" fill="rgba(52,211,153,0.34)" stroke="#4ade80" stroke-width="1.6" stroke-linejoin="round"/>`
    : `<text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="9" fill="#64748b">未登錄</text>`;
  const dots = hasData ? dataPtsArr.map((p, i) => tiers[i] > 0 ? `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2" fill="#4ade80"/>` : '').join('') : '';

  const labels = OCTAGON_AXES.map((ax) => {
    const rawV = vals[ax.key] || '-';
    const col = octValueColor(rawV, ax.key === 'sp');
    const isHi = col === '#fbbf24' || col === '#38bdf8';
    let lx = cx, ly = cy, anchor = 'middle';
    if (ax.deg === -90) { lx = cx; ly = cy - R - 13; anchor = 'middle'; }
    else if (ax.deg === 90) { lx = cx; ly = cy + R + 21; anchor = 'middle'; }
    else if (ax.deg === 0) { lx = cx + R + 7; ly = cy + 4; anchor = 'start'; }
    else if (ax.deg === 180) { lx = cx - R - 7; ly = cy + 4; anchor = 'end'; }
    else if (ax.deg === -45) { lx = cx + R * 0.72 + 7; ly = cy - R * 0.72 - 3; anchor = 'start'; }
    else if (ax.deg === 45) { lx = cx + R * 0.72 + 7; ly = cy + R * 0.72 + 12; anchor = 'start'; }
    else if (ax.deg === 135) { lx = cx - R * 0.72 - 7; ly = cy + R * 0.72 + 12; anchor = 'end'; }
    else { lx = cx - R * 0.72 - 7; ly = cy - R * 0.72 - 3; anchor = 'end'; }
    return `<text class="oct-lbl" data-axis="${escHtml(ax.label)}" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" font-size="12.5" font-weight="700" fill="#cbd5e1">${escHtml(ax.short)}<tspan fill="${col}" font-size="13.5" font-weight="${isHi ? '900' : '700'}" dx="2">${escHtml(rawV)}</tspan><title>${escHtml(ax.label)}: ${escHtml(rawV)}</title></text>`;
  }).join('');

  return `<svg class="oct-svg" viewBox="0 0 ${W} ${H}" width="166" height="141" role="img" aria-label="PS5 八角能力雷達圖">${gridRings}${spokes}${dataPoly}${dots}${labels}</svg>`;
}

export function renderRoleBadgeHtml(horse) {
  const role = getRoleFromNote(horse && horse.note);
  if (!role) return '';
  return `<span class="badge b-role-tag">${escHtml(ROLE_LABELS[role] || ('角:' + role))}</span>`;
}

export function renderFictionalEvalBadgeHtml(horse, opts = {}) {
  const ev = opts.evalRes || evaluateFictionalHorse(horse, opts);
  const cls = ev.tier === 'KEEP' ? 'b-fict-keep' : (ev.tier === 'HOLD' ? 'b-fict-hold' : (ev.tier === 'REJECT' ? 'b-fict-reject' : 'b-muted'));
  const parts = [`<span class="badge ${cls}" title="${escHtml(ev.reasons.join(' / '))}">${escHtml(ev.label)}</span>`];
  if (ev.compactSummary && ev.tier !== 'UNKNOWN') parts.push(`<span class="spec-chip">${escHtml(ev.compactSummary)}</span>`);
  if (ev.isFounderBuildTool) parts.push('<span class="badge b-warn">⚙️建系工具</span>');
  return parts.join('');
}

export function renderStrippedShippuHtml(strippedHit) {
  if (!strippedHit || !strippedHit.label) return '';
  return `<span class="mirage-strike" title="${escHtml(strippedHit.reason || '魔改失效')}">${escHtml(strippedHit.label)} (${escHtml(strippedHit.reason || '失效')})</span>`;
}

export function renderHorseSpecsBarHtml(effH, opts = {}) {
  if (!effH) return '';
  const h = effH;
  const pills = [];
  if (opts.showRoleBadge !== false) {
    const rb = renderRoleBadgeHtml(h);
    if (rb) pills.push(rb);
  }
  if (opts.isQualityTriple || h.isQualityTriple) pills.push('<span class="badge b-triple">🔥三件套滿貫</span>');
  const isFictTagged = opts.showFictionalEval === true || h.editLocation === '自家架空' || h.isHistorical === false;
  if (isFictTagged && opts.showFictionalEval !== false) {
    pills.push(renderFictionalEvalBadgeHtml(h, opts));
  }
  if (opts.strippedShippuHit) pills.push(renderStrippedShippuHtml(opts.strippedShippuHit));
  const spRaw = cleanPlaceholder(h.spGrade || h.speedGrade || (h.speed ? String(h.speed) : '')) || parseHexFromNote(h.note).sp;
  if (spRaw) {
    const spNum = Number(spRaw);
    const spCls = (spRaw === '79' || spRaw.toUpperCase() === 'S+' || spRaw.toUpperCase() === 'S' || (isFinite(spNum) && spNum >= 75))
      ? 'b-ace'
      : ((spRaw.toUpperCase() === 'A+' || spRaw.toUpperCase() === 'A' || (isFinite(spNum) && spNum >= 70)) ? 'b-sp' : 'b-muted');
    const maxMark = (opts.compactMax79 && opts._isMax79) ? '⚡' : '';
    pills.push(`<span class="badge ${spCls}"${maxMark ? ' title="已魔改 79/S+ 滿配"' : ''}>SP:${escHtml(spRaw)}${maxMark}</span>`);
  }
  const kd = Number(h.subOutput) || 0;
  if (kd > 0 && !opts.hideKodashi) {
    const kdCls = kd >= 8 ? 'badge b-ace' : (kd >= 7 ? 'badge b-ok' : 'spec-chip');
    pills.push(`<span class="${kdCls}" title="仔出（產駒能力遺傳基準值）">💎仔:${kd}</span>`);
  }
  if (Number(h.stamina) > 0) pills.push(`<span class="spec-chip">ST:${Number(h.stamina)}</span>`);
  if (Number(h.subTotal) > 0) pills.push(`<span class="spec-chip">サ計:${Number(h.subTotal)}</span>`);
  const turf = cleanPlaceholder(h.turf), dirt = cleanPlaceholder(h.dirt);
  if (turf || dirt) pills.push(`<span class="spec-chip">芝${escHtml(turf || '-')} ダ${escHtml(dirt || '-')}</span>`);

  const minD = Number(h.minDist) || 0, maxD = Number(h.maxDist) || 0;
  if (minD > 0 && maxD > 0) {
    pills.push(`<span class="spec-chip">${minD}-${maxD}m${h._distEstimated ? '<span class="muted">(耐力推估)</span>' : ''}</span>`);
  } else if (maxD > 0) {
    pills.push(`<span class="spec-chip">~${maxD}m</span>`);
  }
  const shun = Number(h.shun) || 0, ji = Number(h.ji) || 0, sho = Number(h.sho) || 0;
  const fit3 = shun + ji + sho;
  if (fit3 > 0) {
    const fitCls = fit3 >= 22 ? 'badge b-ace' : (fit3 >= 18 ? 'badge b-sp' : 'spec-chip');
    pills.push(`<span class="${fitCls}">瞬${shun}/持${ji}/消${sho} (計${fit3})</span>`);
  }

  const growth = cleanPlaceholder(h.growth), gp = cleanPlaceholder(h.growthPower);
  if (growth) pills.push(`<span class="spec-chip">成長:${escHtml(growth)}${gp ? `(${escHtml(gp)})` : ''}</span>`);
  const temper = normalizeTemper(h.temper), style = normalizeRunningStyle(h.runningStyle);
  if (temper) pills.push(`<span class="spec-chip">気:${escHtml(temper)}</span>`);
  if (style) pills.push(`<span class="spec-chip">脚:${escHtml(style)}</span>`);

  const facStr = cleanPlaceholder(h.factorsRaw) || (Array.isArray(h.factors) ? h.factors.filter(Boolean).join(' ') : '');
  if (facStr && !opts.hideFactors) pills.push(`<span class="badge b-purple">因:${escHtml(facStr)}</span>`);
  if (h.hasTripleCrown) pills.push('<span class="badge b-ace">👑三冠</span>');
  const fam = cleanPlaceholder(h.femaleFamily);
  if (fam) pills.push(`<span class="badge b-uma">牝系:${escHtml(fam)}</span>`);
  const drama = cleanPlaceholder(h.dramaFactor);
  if (drama && drama !== '無') pills.push(`<span class="badge b-warn">ドラマ:${escHtml(drama)}</span>`);
  const uma = cleanPlaceholder(h.umaSona);
  if (uma) pills.push(`<span class="badge b-purple">ウマソナ:${escHtml(uma)}</span>`);

  const by = Number(h.birthYear) || 0;
  const rr = Number(h.retireRaceYear) || 0, rb = Number(h.retireBreedYear) || 0;
  if (rr > 0) {
    if (by > 1800 && !isRetireRaceYearValid(by, rr)) pills.push(`<span class="badge b-danger" title="生年${by}與競退${rr}歲差異常">⚠️競退異常:${rr}</span>`);
    else pills.push(`<span class="spec-chip" title="史實競退 ${rr} 年 → 隔年入庫">入庫:${rr + 1}</span>`);
  }
  if (!(h.ranchStatus === '在籍中' && h.sex === '牝') && rb > 0) {
    if (by > 1800 && !isRetireBreedYearValid(by, rb, h.sex || '牝', rr)) pills.push(`<span class="badge b-danger" title="生年${by}與繁退${rb}歲差異常">⚠️繁退異常:${rb}</span>`);
    else pills.push(`<span class="spec-chip">繁退:${rb}</span>`);
  }

  const trait = cleanPlaceholder(h.uniqueTrait);
  const traitHtml = trait
    ? `<div class="hc-traits-line"><span class="spec-tr-lbl">${trait.includes('[固]') ? '⭐特性：' : '特性：'}</span>${escHtml(trait)}</div>`
    : '';

  if (!pills.length && !traitHtml) return '';
  return `${pills.length ? `<div class="hc-specs-bar">${pills.join('')}</div>` : ''}${traitHtml}`;
}

export function renderHorseCapabilityBlockHtml(effH, opts = {}) {
  if (!effH) return '';
  const isMax79 = isHistoricalMaxCapsule(effH, opts.masterHit || null);
  const specHtml = renderHorseSpecsBarHtml(effH, Object.assign({}, opts, { _isMax79: isMax79 }));
  if (opts.collapseMax79 === true && isMax79) {
    return `<div class="hc-cap-block hc-cap-collapsed"><span class="badge b-max79-cap">[79/S+ 滿改]</span><div class="hc-spec-col">${specHtml}</div></div>`;
  }
  const octTarget = isMax79
    ? Object.assign({}, effH, { spGrade: '79', shunpatsu: 'S+', konjo: 'S+', power: 'S+', junan: 'S+', seishin: 'S+', kashikosa: 'S+', kenko: 'S+' })
    : effH;
  const octHtml = renderHorseOctagonHtml(octTarget, { allowEmpty: opts.allowEmpty !== false });
  const maxBadge = (isMax79 && !opts.compactMax79) ? '<div style="margin-bottom:4px"><span class="badge b-max79-cap">[79/S+ 滿改]</span></div>' : '';
  if (!octHtml && !specHtml) return '';
  if (!octHtml) return `<div class="hc-cap-block hc-cap-textonly"><div class="hc-spec-col">${maxBadge}${specHtml}</div></div>`;
  return `<div class="hc-cap-block"><div class="hc-oct-wrap">${octHtml}</div><div class="hc-spec-col">${maxBadge}${specHtml}</div></div>`;
}
export function renderHorseSplitParts(effH, opts = {}) {
  if (!effH) return { octHtml: '', specsHtml: '', isMax79: false };
  const isMax79 = isHistoricalMaxCapsule(effH, opts.masterHit || null);
  const specsHtml = renderHorseSpecsBarHtml(effH, Object.assign({}, opts, { _isMax79: isMax79 }));
  const octTarget = isMax79
    ? Object.assign({}, effH, { spGrade: '79', shunpatsu: 'S+', konjo: 'S+', power: 'S+', junan: 'S+', seishin: 'S+', kashikosa: 'S+', kenko: 'S+' })
    : effH;
  const octHtml = renderHorseOctagonHtml(octTarget, { allowEmpty: opts.allowEmpty !== false });
  return { octHtml, specsHtml, isMax79 };
}
export function renderProminentFactorsHtml(effH) {
  if (!effH) return '';
  const facStr = cleanPlaceholder(effH.factorsRaw) || (Array.isArray(effH.factors) ? effH.factors.filter(Boolean).join(' ') : '');
  if (!facStr) return '';
  const tokens = facStr.split(/[\s,，、/]+/).filter(Boolean);
  const hasSp = /スピ|speed/i.test(facStr);
  const isHi = hasSp || tokens.length >= 2;
  return `<span class="fac-pill ${isHi ? 'fac-hi' : ''}" title="重要遺傳因子：${escHtml(facStr)}">🧬${escHtml(facStr)}</span>`;
}
