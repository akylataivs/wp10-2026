// WP10 2026 V6.0.7-P2 — 我的牧場統一 4 燈工作台引擎（點馬名左右雙欄展開＋繁殖母馬ABCD動態明細彈窗＋置頂大仔出＋批次魔改79/S+）
import { APP, openModalWithHistory, closeTopModal, switchTab } from './api.js';
import { mergeHorseWithMaster } from './engine_params.js';
import {
  escHtml, normKey, formatHorseName, formatHorseNameHtml, renderUmaBadgeHtml,
  renderAceAndGenBadgesHtml, isAceHorse, renderPedigreeTreeHtml, renderCoatBadgesHtml,
  renderTraitTransitionHtml, compareGojuon
} from './engine_graph.js';
import { formatParentName } from './engine_pedigree.js';
import {
  calcBreedingV51, classifyBreakdownItem, getWhiteMarkingFromNote, isFamousMareLineFromNote
} from './engine_breeding.js';
import {
  calcRelativeAge, formatAgeBadgeText, calcBroodmareRetireCountdown, calcHorseRareMetrics,
  findFutureHistoricalOffspring, formatFutureOffspringBadgeText, getHorseMark, MARK_RANK
} from './engine_filter_sort.js';
import { buildRanchBloodlineInventory } from './engine_matrix.js';
import { calcHorseScheduleStats, calcHallOfFameProgress } from './engine_schedule.js';
import {
  loadStrategyProfile, buildMax79EditPatch, isOwnHomebredHorse
} from './engine_strategy.js';
import { renderRoleSelectHtml, saveStrategyProfileUpdate } from './ui_strategy_bar.js';
import { renderMarkBarHtml } from './ui_filter_panel.js';
import { renderHorseCapabilityBlockHtml } from './ui_specs.js';
import { stageRanchUpsert } from './engine_stage.js';

const BRANCH_KEYS = ['A', 'B', 'C', 'D'];
const BRANCH_META = {
  A: { label: 'A(JP親#1)', cls: 'abcd-a' },
  B: { label: 'B(US親#2)', cls: 'abcd-b' },
  C: { label: 'C(EU親#3)', cls: 'abcd-c' },
  D: { label: 'D(本家)', cls: 'abcd-d' }
};

export function renderKodashiPillHtml(kdInput) {
  const kd = Number(kdInput) || 0;
  if (kd <= 0) return '<span class="kd-pill kd-muted">仔:-</span>';
  const cls = kd >= 9 ? 'kd-gold' : (kd >= 7 ? 'kd-teal' : (kd === 6 ? 'kd-sky' : 'kd-muted'));
  return `<span class="kd-pill ${cls}" title="仔出 ${kd}">仔${kd}</span>`;
}

export function resolveAbcdAnchors(g, ctx = APP) {
  const prof = loadStrategyProfile(ctx), ranch = ctx.ranch || [], byBranch = {}, configured = [];
  BRANCH_KEYS.forEach((bk) => {
    const names = (prof && prof.branches && prof.branches[bk] && Array.isArray(prof.branches[bk].anchors)) ? prof.branches[bk].anchors : [];
    const resolved = [];
    names.forEach((nm) => {
      const nk = normKey(nm); if (!nk) return;
      const hit = ranch.find((r) => r && r.sex === '牡' && normKey(r.nameJp) === nk)
        || (g && typeof g.lookupHorse === 'function' ? g.lookupHorse(nm, 0) : null);
      if (hit) resolved.push(hit);
    });
    if (resolved.length) { byBranch[bk] = resolved; configured.push(bk); }
  });
  return { byBranch, configured };
}

export function evalMareAgainstAbcd(mare, anchorsPack, g, ctx = APP) {
  const out = { byBranch: {}, bestExp: -99, bestEstSp: 0, bestBranch: '', bestSire: null, bestRes: null, configured: [] };
  if (!mare || !anchorsPack || !anchorsPack.configured || !anchorsPack.configured.length) return out;
  out.configured = anchorsPack.configured.slice();
  anchorsPack.configured.forEach((bk) => {
    let best = null;
    (anchorsPack.byBranch[bk] || []).forEach((sire) => {
      const res = calcBreedingV51(sire, mare, { graph: g, preset: ctx.preset || 'presetA' }, ctx);
      if (!best || res.explosion > best.res.explosion || (res.explosion === best.res.explosion && (res.estSpAvg || 0) > (best.res.estSpAvg || 0))) {
        best = { sire, res, branchKey: bk };
      }
    });
    if (best) {
      out.byBranch[bk] = best;
      if (best.res.explosion > out.bestExp || (best.res.explosion === out.bestExp && (best.res.estSpAvg || 0) > out.bestEstSp)) {
        out.bestExp = best.res.explosion; out.bestEstSp = best.res.estSpAvg || 0;
        out.bestBranch = bk; out.bestSire = best.sire; out.bestRes = best.res;
      }
    }
  });
  return out;
}

export function openBreedingBreakdownModal(sire, dam, res, branchKey = '') {
  if (!res) return;
  const body = document.getElementById('editModalBody');
  if (!body) return;
  const sName = formatHorseName(sire || {}, { owned: true }, APP).primary || (sire && sire.nameJp) || '?';
  const dName = formatHorseName(dam || {}, { owned: true }, APP).primary || (dam && dam.nameJp) || '?';
  const brTag = branchKey ? `<span class="badge b-ace" style="margin-right:5px">${escHtml(BRANCH_META[branchKey]?.label || branchKey)}</span>` : '';
  const sorted = (res.breakdown || []).map((lbl) => ({ lbl, meta: classifyBreakdownItem(lbl) })).sort((a, b) => b.meta.pts - a.meta.pts);
  body.innerHTML = `<div class="card-hd"><div class="card-title">${brTag}💥 配合明細：${escHtml(sName)} × ${escHtml(dName)}</div><button type="button" class="btn sm" id="bdModalClose">✕</button></div>
    <div class="wb-kpi-grid" style="margin-bottom:9px">
      <div class="wb-kpi active"><div class="wb-kpi-lbl">合計爆發力</div><div class="wb-kpi-num" style="color:var(--gold)">${res.forbidden ? '⛔不可' : res.explosion}</div></div>
      <div class="wb-kpi"><div class="wb-kpi-lbl">預估仔馬均SP</div><div class="wb-kpi-num" style="color:#67e8f9">${res.forbidden ? '-' : (res.estSpAvg || 0)}</div></div>
      <div class="wb-kpi"><div class="wb-kpi-lbl">血脈活性 / 近親</div><div class="wb-kpi-num" style="font-size:14px">活性${res.bloodCount || 0}｜${res.inbredPct || 0}%/危${res.inbredDanger || 0}</div></div>
      <div class="wb-kpi"><div class="wb-kpi-lbl">母馬有效仔出</div><div class="wb-kpi-num">${res.effKodashi || (dam && dam.subOutput) || 0}</div></div>
    </div>
    <div class="muted" style="font-size:11px;margin-bottom:5px">🔥 金框＝核心大額理論（≥+6／血脈活性8／奇跡／ラインブリード／底線）｜⭐ 藍框＝重點加分（≥+3／母父◎／ニックス／名牝／そっくりさん）</div>
    <div class="bd-list">${sorted.length ? sorted.map(({ lbl, meta }) => `<div class="bd-pill ${meta.badgeCls}">${meta.tier === 'high' ? '🔥 ' : (meta.tier === 'mid' ? '⭐ ' : '• ')}${escHtml(lbl)}</div>`).join('') : '<span class="muted">無爆發力加成項</span>'}</div>
    ${(res.adviceBadges || []).length ? `<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:4px">${res.adviceBadges.map((a) => `<span class="badge b-ok">${escHtml(a)}</span>`).join('')}</div>` : ''}
    ${(res.warnings || []).length ? `<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:4px">${res.warnings.map((w) => `<span class="badge b-danger">${escHtml(w)}</span>`).join('')}</div>` : ''}
    <div class="ctl-row" style="margin-top:10px;justify-content:flex-end"><button type="button" class="btn sm primary" id="bdGoBreed">🧬 帶入選配引擎</button><button type="button" class="btn sm" id="bdModalOk">關閉</button></div>`;
  openModalWithHistory('editModal');
  body.querySelector('#bdModalClose')?.addEventListener('click', () => closeTopModal(false));
  body.querySelector('#bdModalOk')?.addEventListener('click', () => closeTopModal(false));
  body.querySelector('#bdGoBreed')?.addEventListener('click', () => {
    closeTopModal(false);
    if (sire && sire.nameJp) { APP.previewSire = sire; APP.pendingBreedSire = `${sire.nameJp}_${sire.birthYear || 0}`; }
    switchTab('ranch');
  });
}

export function renderAbcdPillsHtml(abcdRes, mareKey) {
  if (!abcdRes || !abcdRes.configured || !abcdRes.configured.length) {
    return '<span class="muted" style="font-size:10.5px">未設 A~D 錨點</span>';
  }
  const pills = abcdRes.configured.map((bk) => {
    const it = abcdRes.byBranch[bk]; if (!it) return '';
    const exp = it.res.forbidden ? '⛔' : it.res.explosion;
    const hot = !it.res.forbidden && it.res.explosion >= 22;
    return `<button type="button" class="abcd-exp-chip ${BRANCH_META[bk]?.cls || ''} ${hot ? 'hot' : ''}" data-mk="${escHtml(mareKey)}" data-bk="${bk}" title="點開 ${bk} 分家(${escHtml(it.sire.nameJp)})明細｜均SP ${it.res.estSpAvg || 0}">${bk}:${exp}${hot ? '🔥' : ''}</button>`;
  }).join('');
  const spTxt = abcdRes.bestEstSp > 0 ? `<div class="muted" style="font-size:10.5px;margin-top:2px">均SP <b style="color:#67e8f9">${abcdRes.bestEstSp}</b>${abcdRes.bestBranch ? `(${abcdRes.bestBranch})` : ''}</div>` : '';
  return `<div class="abcd-exp-wrap">${pills}</div>${spTxt}`;
}

export function renderWbExpandRowHtml(colSpan, leftHtml, rightHtml) {
  return `<tr class="wb-exp-row"><td colspan="${colSpan}"><div class="wb-detail-grid"><div class="wb-detail-col">${leftHtml}</div><div class="wb-detail-col">${rightHtml}</div></div></td></tr>`;
}

export function renderKpiBarHtml(kpis, curKey) {
  return `<div class="wb-kpi-grid">${kpis.map((k) => `<button type="button" class="wb-kpi ${curKey === k.key ? 'active' : ''}" data-kpi="${escHtml(k.key)}"><div class="wb-kpi-lbl">${k.label}</div><div class="wb-kpi-num" style="color:${k.color || 'var(--txt)'}">${k.count} <span style="font-size:11px;font-weight:500;color:var(--muted)">匹</span></div></button>`).join('')}</div>`;
}

function renderMiniNoteTagsHtml(h) {
  const wm = getWhiteMarkingFromNote(h && h.note), fm = isFamousMareLineFromNote(h && h.note);
  return `${wm ? `<span class="badge b-sp" title="臉部白徴(そっくりさん+2)">白:${escHtml(wm)}</span>` : ''}${fm ? '<span class="badge b-ace" title="名牝系(+3/+4)">名牝</span>' : ''}`;
}

function renderStallionAbcdInlineHtml(horse, prof) {
  const nk = normKey(horse && horse.nameJp);
  return `<span class="abcd-bar" style="margin-left:0">${BRANCH_KEYS.map((bk) => {
    const on = ((prof && prof.branches && prof.branches[bk] && prof.branches[bk].anchors) || []).some((x) => normKey(x) === nk);
    return `<button type="button" class="abcd-btn abcd-${bk.toLowerCase()} wb-abcd-tog ${on ? 'on' : ''}" data-nm="${escHtml(horse.nameJp)}" data-bk="${bk}" title="點亮/取消 ${BRANCH_META[bk].label}">${bk}</button>`;
  }).join('')}</span>`;
}

export function renderMaresWorkbench(ctx) {
  const { box, list, MR, g, offIdx, localMarks, regSelectHtml, buildRevBox, onRerender } = ctx;
  const gy = Number(APP.gameYear) || 1968;
  const anchors = resolveAbcdAnchors(g, APP);
  const bloodInv = buildRanchBloodlineInventory(APP, { includeWish: false, graph: g });
  const enriched = list.map(({ h, idx }) => {
    const mHit = g.lookupMasterExact(h), effH = mergeHorseWithMaster(h, mHit);
    const sys = g.getSysOfHorse(h), rare = calcHorseRareMetrics(h, g, 'AUTO');
    const retCd = calcBroodmareRetireCountdown(h, gy, mHit);
    const futFoals = findFutureHistoricalOffspring(mHit || h, offIdx, gy, 6);
    const abcd = evalMareAgainstAbcd(h, anchors, g, APP), inv = bloodInv.getForHorse(h);
    return {
      h, idx, mHit, effH, sys, rare, retCd, futFoals, abcd, inv,
      isHighSp: abcd.bestEstSp >= 74 || abcd.bestExp >= 22,
      isAged: Boolean(retCd && retCd.age !== null && retCd.age >= 15),
      isProtFoal: futFoals.length > 0, isCrowded: Boolean(inv && inv.count >= 4)
    };
  });
  const kpis = [
    { key: 'ALL', label: '📋 全部在籍母馬', count: enriched.length, color: 'var(--txt)' },
    { key: 'HIGH_SP', label: '🔥 A~D高均SP/22+爆', count: enriched.filter((x) => x.isHighSp).length, color: 'var(--gold)' },
    { key: 'AGED', label: '⚠️ 高齡換血(≥15)', count: enriched.filter((x) => x.isAged).length, color: '#f87171' },
    { key: 'FOAL', label: '🛡️ 史實神駒(仔≥6)', count: enriched.filter((x) => x.isProtFoal).length, color: '#38bdf8' },
    { key: 'CROWD', label: '📦 親系偏多(≥4)', count: enriched.filter((x) => x.isCrowded).length, color: '#fbbf24' }
  ];
  const curKpi = MR.wbKpi || 'ALL';
  let rows = enriched.filter((x) => curKpi === 'HIGH_SP' ? x.isHighSp : (curKpi === 'AGED' ? x.isAged : (curKpi === 'FOAL' ? x.isProtFoal : (curKpi === 'CROWD' ? x.isCrowded : true))));
  const abcdSort = MR.mareAbcdSort || '';
  if (abcdSort) {
    const sc = (x) => abcdSort === 'BEST_EXP' ? x.abcd.bestExp : (abcdSort === 'BEST_SP' ? x.abcd.bestEstSp : (x.abcd.byBranch[abcdSort] ? x.abcd.byBranch[abcdSort].res.explosion : -99));
    rows = rows.slice().sort((a, b) => (sc(b) - sc(a)) || ((MARK_RANK[getHorseMark(b.h, localMarks)] || 0) - (MARK_RANK[getHorseMark(a.h, localMarks)] || 0)) || compareGojuon(a.h.nameJp || '', b.h.nameJp || ''));
  }
  const abcdSortBar = anchors.configured.length ? `<div class="ctl-row" style="margin:5px 0;gap:4px"><span class="filter-lbl">🎯 A~D排序：</span><button type="button" class="chip sm wb-abcd-sort ${!abcdSort ? 'active' : ''}" data-as="">沿用上方</button><button type="button" class="chip sm wb-abcd-sort ${abcdSort === 'BEST_SP' ? 'active-gold' : ''}" data-as="BEST_SP">🎯ABCD最高均SP</button><button type="button" class="chip sm wb-abcd-sort ${abcdSort === 'BEST_EXP' ? 'active' : ''}" data-as="BEST_EXP">💥ABCD最高爆</button>${anchors.configured.map((bk) => `<button type="button" class="chip sm wb-abcd-sort ${abcdSort === bk ? 'active' : ''}" data-as="${bk}">${bk}分家爆</button>`).join('')}</div>` : '';
  const abcdLookup = new Map();
  const tbodyHtml = rows.map((x) => {
    const { h, idx, effH, sys, rare, retCd, futFoals, abcd, inv } = x;
    const k = `r_${idx}`, open = MR.expKey === k, revOpen = MR.revMatchKey === k, bKey = `${h.nameJp}__${h.birthYear}`;
    abcdLookup.set(k, { h, abcd });
    const ageBdg = retCd && retCd.age !== null ? `<span class="badge ${retCd.level === 'danger' ? 'b-danger' : retCd.level === 'warn' ? 'b-warn' : 'b-ok'}" title="${escHtml(retCd.label || '')}">${retCd.age}歲</span>` : `<span class="badge b-sp">${h.birthYear}</span>`;
    const foalBdg = futFoals.length ? `<span class="badge b-danger" title="${escHtml(futFoals.map((f) => `${f.birthYear} ${f.nameJp}(仔${f.subOutput || 0})`).join('、'))}">${escHtml(formatFutureOffspringBadgeText(futFoals, { minKodashi: 6, maxShow: 2 }))}</span>` : '<span class="muted">-</span>';
    const mainRow = `<tr class="wb-row ${isAceHorse(h) ? 'ace-row' : ''} ${open ? 'wb-open' : ''}" data-idx="${idx}">
      <td style="text-align:center"><input type="checkbox" class="mr-bchk w-auto" data-bk="${escHtml(bKey)}" ${MR.batchKeys.has(bKey) ? 'checked' : ''}></td>
      <td style="min-width:185px"><div class="wb-name-line"><span class="wb-name-click mr-exp" data-k="${k}" title="點馬名展開八角與血統">${formatHorseNameHtml(h, { owned: true, withTts: true }, APP)}</span>${renderKodashiPillHtml(effH.subOutput)}${ageBdg}</div><div class="parent-sub">父:${escHtml(formatParentName(h, true, {}, APP).primary)} × 母:${escHtml(formatParentName(h, false, {}, APP).primary)}</div><div style="display:flex;gap:3px;align-items:center;flex-wrap:wrap;margin-top:2px">${renderMarkBarHtml(h, localMarks, idx)}${renderRoleSelectHtml(h, 'r_' + idx)}</div></td>
      <td style="min-width:110px"><div class="hc-meta" style="margin:0">${sys ? `<span class="badge ${sys.sysType === 'ST' ? 'b-st' : 'b-sp'}">${escHtml(sys.jp)} ${sys.sysType}</span>` : ''} ${rare.label ? `<span class="badge b-rare-sys">${escHtml(rare.label)}</span>` : ''} ${inv && inv.count >= 4 ? `<span class="badge b-danger" style="font-size:10px">${escHtml(inv.parentName.slice(0, 5))}:${inv.count}</span>` : ''}</div><div class="muted" style="font-size:10.5px;margin-top:2px">${escHtml(h.femaleFamily || '')} ${renderMiniNoteTagsHtml(h)}</div></td>
      <td style="min-width:138px">${renderAbcdPillsHtml(abcd, k)}</td>
      <td style="min-width:110px"><div style="font-size:11.5px"><b>SP:${escHtml(effH.spGrade || effH.speed || '-')}</b> <span class="muted">瞬${effH.shun || 0}/持${effH.ji || 0}/消${effH.sho || 0}</span></div><div style="display:flex;gap:3px;flex-wrap:wrap;margin-top:2px">${renderCoatBadgesHtml(effH.coat, true, APP, effH)}${h.vitality ? `<span class="badge b-ok">活${h.vitality}</span>` : ''}</div></td>
      <td style="min-width:120px">${foalBdg}</td>
      <td style="white-space:nowrap"><div class="hc-actions" style="margin:0;gap:3px">${regSelectHtml(h.nameJp, h.birthYear, h.region)}<button type="button" class="btn sm mr-exp" data-k="${k}">${open ? '▲ 收合' : '🧬 血統'}</button><button type="button" class="btn sm mr-edit" data-idx="${idx}" title="編輯41欄/白徴/名牝">✏️</button><button type="button" class="btn sm danger mr-del-01" data-idx="${idx}">🗑️</button></div></td>
    </tr>`;
    if (!open) return mainRow;
    const leftCol = `${renderHorseCapabilityBlockHtml(effH)}${h.note ? `<div class="muted" style="font-size:11px;margin-top:4px">${escHtml(h.note)}</div>` : ''}<div class="hc-actions" style="margin-top:6px"><button type="button" class="btn sm primary mr-rev-breed" data-k="${k}">${revOpen ? '▲收合試算' : '💞 反向試算全種馬'}</button><button type="button" class="btn sm mr-edit" data-idx="${idx}">✏️ 編輯41欄</button><button type="button" class="btn sm mr-name-btn" data-idx="${idx}">🏷️ 改名</button></div>${revOpen ? buildRevBox(h, h.region) : ''}`;
    return mainRow + renderWbExpandRowHtml(7, leftCol, renderPedigreeTreeHtml(h, APP, { showGen4: Boolean(MR.gen4Map[k]), treeId: k }));
  }).join('');
  box.innerHTML = `${renderKpiBarHtml(kpis, curKpi)}${abcdSortBar}<div class="tbl-wrap"><table class="wb-tbl"><thead><tr><th style="width:26px">☑</th><th>馬名 / 仔出 / 齡 / 印記</th><th>血統＆牝系</th><th>A~D 爆發(點開明細)</th><th>能力 / 毛色</th><th>史實神駒(仔≥6)</th><th>區域＆動作</th></tr></thead><tbody>${tbodyHtml || '<tr><td colspan="7" class="muted" style="text-align:center;padding:14px">此篩選下無繁殖母馬。</td></tr>'}</tbody></table></div>`;
  box.querySelectorAll('.wb-kpi').forEach((b) => b.addEventListener('click', () => { MR.wbKpi = b.dataset.kpi; onRerender(); }));
  box.querySelectorAll('.wb-abcd-sort').forEach((b) => b.addEventListener('click', () => { MR.mareAbcdSort = b.dataset.as; onRerender(); }));
  box.querySelectorAll('.abcd-exp-chip').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const rec = abcdLookup.get(b.dataset.mk), br = rec && rec.abcd && rec.abcd.byBranch[b.dataset.bk];
    if (br) openBreedingBreakdownModal(br.sire, rec.h, br.res, b.dataset.bk);
  }));
}

export function renderStallionsWorkbench(ctx) {
  const { box, list, ownedMares, MR, g, localMarks, regSelectHtml, onRerender } = ctx;
  const gy = Number(APP.gameYear) || 1968, prof = loadStrategyProfile(APP), anchorSet = new Set();
  BRANCH_KEYS.forEach((bk) => ((prof.branches && prof.branches[bk] && prof.branches[bk].anchors) || []).forEach((n) => anchorSet.add(normKey(n))));
  const enriched = list.map(({ h, idx }) => {
    const effH = mergeHorseWithMaster(h, g.lookupMasterExact(h)), sys = g.getSysOfHorse(h), rare = calcHorseRareMetrics(h, g, 'AUTO');
    const ageVal = calcRelativeAge(h.birthYear, gy);
    let topExp = 0, topSp = 0, sumExp = 0, cnt = 0;
    (ownedMares || []).filter((m) => (m.region || 'JP') === (h.region || 'JP')).forEach((m) => {
      const r = calcBreedingV51(h, m, { graph: g, preset: APP.preset }, APP);
      if (r.forbidden) return;
      cnt++; sumExp += r.explosion;
      if (r.explosion > topExp) topExp = r.explosion;
      if ((r.estSpAvg || 0) > topSp) topSp = r.estSpAvg || 0;
    });
    return { h, idx, effH, sys, rare, ageVal, isAnchor: anchorSet.has(normKey(h.nameJp)), isHighKd: Number(effH.subOutput || 0) >= 7, isOld: ageVal !== null && ageVal >= 20, topExp, topSp, avgExp: cnt ? (sumExp / cnt).toFixed(1) : '-', cnt };
  });
  const kpis = [
    { key: 'ALL', label: '🐎 全部在籍種馬', count: enriched.length, color: 'var(--txt)' },
    { key: 'ANCHOR', label: '👑 A/B/C/D 錨點', count: enriched.filter((x) => x.isAnchor).length, color: 'var(--gold)' },
    { key: 'RARE', label: '🧬 零細血統', count: enriched.filter((x) => x.rare.isRare).length, color: '#38bdf8' },
    { key: 'HIGH_KD', label: '💎 高仔出(≥7)', count: enriched.filter((x) => x.isHighKd).length, color: '#34d399' },
    { key: 'OLD', label: '⏳ 高齡待退(≥20)', count: enriched.filter((x) => x.isOld).length, color: '#f87171' }
  ];
  const curKpi = MR.wbKpi || 'ALL';
  const rows = enriched.filter((x) => curKpi === 'ANCHOR' ? x.isAnchor : (curKpi === 'RARE' ? x.rare.isRare : (curKpi === 'HIGH_KD' ? x.isHighKd : (curKpi === 'OLD' ? x.isOld : true))));
  const tbodyHtml = rows.map(({ h, idx, effH, sys, rare, ageVal, topExp, topSp, avgExp, cnt }) => {
    const k = `r_${idx}`, open = MR.expKey === k, bKey = `${h.nameJp}__${h.birthYear}`;
    const mainRow = `<tr class="wb-row ${isAceHorse(h) ? 'ace-row' : ''} ${open ? 'wb-open' : ''}" data-idx="${idx}">
      <td style="text-align:center"><input type="checkbox" class="mr-bchk w-auto" data-bk="${escHtml(bKey)}" ${MR.batchKeys.has(bKey) ? 'checked' : ''}></td>
      <td style="min-width:185px"><div class="wb-name-line"><span class="wb-name-click mr-exp" data-k="${k}">${formatHorseNameHtml(h, { owned: true, withTts: true }, APP)}</span>${renderKodashiPillHtml(effH.subOutput)}<span class="badge b-sp">${ageVal !== null ? `${ageVal}歲` : h.birthYear}</span></div><div class="parent-sub">父:${escHtml(formatParentName(h, true, {}, APP).primary)} × 母:${escHtml(formatParentName(h, false, {}, APP).primary)}</div><div style="display:flex;gap:3px;align-items:center;flex-wrap:wrap;margin-top:2px">${renderMarkBarHtml(h, localMarks, idx)}${renderRoleSelectHtml(h, 'r_' + idx)}</div></td>
      <td><div class="hc-meta" style="margin:0">${sys ? `<span class="badge ${sys.sysType === 'ST' ? 'b-st' : 'b-sp'}">${escHtml(sys.jp)} ${sys.sysType}</span>` : ''} ${rare.label ? `<span class="badge b-rare-sys">${escHtml(rare.label)}</span>` : ''}</div><div style="margin-top:2px">${renderTraitTransitionHtml(h, APP)} ${renderMiniNoteTagsHtml(h)}</div></td>
      <td><div style="font-size:12px">同區${cnt}母：最高 <b style="color:var(--gold)">${topExp || '-'}</b>｜均${avgExp}</div><div class="muted" style="font-size:10.5px">最高均SP <b style="color:#67e8f9">${topSp || '-'}</b></div></td>
      <td><div style="font-size:11.5px"><b>SP:${escHtml(effH.spGrade || effH.speed || '-')}</b> ${h.facilityTop10 ? `<span class="badge b-purple">${escHtml(h.facilityTop10)}</span>` : ''}</div><div style="display:flex;gap:3px;flex-wrap:wrap;margin-top:2px">${renderCoatBadgesHtml(effH.coat, true, APP, effH)}${h.valuationWan ? `<span class="badge b-warn">${h.valuationWan}萬</span>` : ''}</div></td>
      <td style="white-space:nowrap"><div style="margin-bottom:3px">${renderStallionAbcdInlineHtml(h, prof)}</div><div class="hc-actions" style="margin:0;gap:3px">${regSelectHtml(h.nameJp, h.birthYear, h.region)}<button type="button" class="btn sm primary mr-go-breed" data-key="${escHtml(h.nameJp)}_${h.birthYear}">🧬選配</button><button type="button" class="btn sm mr-exp" data-k="${k}">${open ? '▲ 收合' : '🧬 血統'}</button><button type="button" class="btn sm mr-edit" data-idx="${idx}">✏️</button><button type="button" class="btn sm danger mr-del-01" data-idx="${idx}">🗑️</button></div></td>
    </tr>`;
    if (!open) return mainRow;
    const leftCol = `${renderHorseCapabilityBlockHtml(effH)}${h.note ? `<div class="muted" style="font-size:11px;margin-top:4px">${escHtml(h.note)}</div>` : ''}<div class="hc-actions" style="margin-top:6px"><button type="button" class="btn sm primary mr-go-breed" data-key="${escHtml(h.nameJp)}_${h.birthYear}">🧬 去選配配對</button><button type="button" class="btn sm mr-edit" data-idx="${idx}">✏️ 編輯41欄</button><button type="button" class="btn sm mr-name-btn" data-idx="${idx}">🏷️ 改名</button></div>`;
    return mainRow + renderWbExpandRowHtml(6, leftCol, renderPedigreeTreeHtml(h, APP, { showGen4: Boolean(MR.gen4Map[k]), treeId: k }));
  }).join('');
  box.innerHTML = `${renderKpiBarHtml(kpis, curKpi)}<div class="tbl-wrap"><table class="wb-tbl"><thead><tr><th style="width:26px">☑</th><th>馬名 / 仔出 / 齡 / 印記</th><th>系統＆直屬%</th><th>同區繁殖適配</th><th>能力 / 施設 / 毛色</th><th>3+1 錨點＆動作</th></tr></thead><tbody>${tbodyHtml || '<tr><td colspan="6" class="muted" style="text-align:center;padding:14px">目前無在籍種馬。</td></tr>'}</tbody></table></div>`;
  box.querySelectorAll('.wb-kpi').forEach((b) => b.addEventListener('click', () => { MR.wbKpi = b.dataset.kpi; onRerender(); }));
  box.querySelectorAll('.wb-abcd-tog').forEach((b) => b.addEventListener('click', async () => {
    const nm = b.dataset.nm, bk = b.dataset.bk, nk = normKey(nm), cur = loadStrategyProfile(APP), nextB = {};
    BRANCH_KEYS.forEach((k) => { const s = (cur.branches && cur.branches[k]) || { region: k === 'A' ? 'JP' : (k === 'B' ? 'US' : (k === 'C' ? 'EU' : 'ALL')), label: k, anchors: [] }; nextB[k] = { region: s.region, label: s.label, anchors: Array.isArray(s.anchors) ? s.anchors.slice() : [] }; });
    const arr = nextB[bk].anchors;
    nextB[bk].anchors = arr.some((x) => normKey(x) === nk) ? arr.filter((x) => normKey(x) !== nk) : [...arr, nm];
    await saveStrategyProfileUpdate({ branches: nextB }); onRerender();
  }));
}

export function renderFoals01Workbench(ctx) {
  const { box, f01, MR, g, localMarks, regSelectHtml, buildRevBox, onRerender } = ctx;
  const gy = Number(APP.gameYear) || 1968;
  const enriched = f01.map(({ h, idx }) => ({ h, idx, effF: mergeHorseWithMaster(h, g.lookupMasterExact(h)), age: calcRelativeAge(h.birthYear, gy) }));
  const kpis = [
    { key: 'ALL', label: '🍼 全部01幼駒', count: enriched.length, color: 'var(--txt)' },
    { key: 'DUE', label: '🌟 滿1~2歲待入廄', count: enriched.filter((x) => x.age !== null && x.age >= 1).length, color: 'var(--gold)' },
    { key: 'NEW0', label: '🍼 本年新駒(0歲)', count: enriched.filter((x) => x.age === 0).length, color: '#38bdf8' },
    { key: 'MALE', label: '👑 接班公馬(牡)', count: enriched.filter((x) => x.h.sex === '牡').length, color: '#34d399' },
    { key: 'FEMALE', label: '🐴 留繁母馬(牝)', count: enriched.filter((x) => x.h.sex === '牝').length, color: '#f472b6' }
  ];
  const curKpi = MR.wbKpi || 'ALL';
  const rows = enriched.filter((x) => curKpi === 'DUE' ? (x.age !== null && x.age >= 1) : (curKpi === 'NEW0' ? x.age === 0 : (curKpi === 'MALE' ? x.h.sex === '牡' : (curKpi === 'FEMALE' ? x.h.sex === '牝' : true))));
  const tbodyHtml = rows.map(({ h, idx, effF, age }) => {
    const k = `f01_${idx}`, open = MR.expKey === k, revOpen = MR.revMatchKey === k, ace = isAceHorse(h);
    const mainRow = `<tr class="wb-row ${ace ? 'ace-row' : ''} ${open ? 'wb-open' : ''}" data-idx="${idx}">
      <td style="min-width:185px"><div class="wb-name-line"><span class="wb-name-click mr-exp" data-k="${k}">${formatHorseNameHtml(h, { owned: true, withTts: true }, APP)}</span>${renderKodashiPillHtml(effF.subOutput)}<span class="badge ${age !== null && age >= 2 ? 'b-danger' : 'b-sp'}">${escHtml(formatAgeBadgeText(h.birthYear, gy, APP.editWindow, effF))} ${h.sex}</span></div><div class="parent-sub">父:${escHtml(formatParentName(h, true, {}, APP).primary)} × 母:${escHtml(formatParentName(h, false, {}, APP).primary)}</div><div style="display:flex;gap:3px;align-items:center;flex-wrap:wrap;margin-top:2px">${renderMarkBarHtml(h, localMarks, idx)}${renderRoleSelectHtml(h, 'r_' + idx)}</div></td>
      <td>${h.sex === '牡' ? renderTraitTransitionHtml(h, APP) : ''} ${renderAceAndGenBadgesHtml(h, APP)} ${renderCoatBadgesHtml(effF.coat, true, APP, effF)}</td>
      <td><b>SP:${escHtml(effF.spGrade || effF.speed || '-')}</b> <span class="muted">瞬${effF.shun || 0}/持${effF.ji || 0}/消${effF.sho || 0}</span></td>
      <td style="white-space:nowrap"><div class="hc-actions" style="margin:0;gap:3px">${regSelectHtml(h.nameJp, h.birthYear, h.region)}<button type="button" class="btn sm gold mr-name-btn" data-idx="${idx}">🏷️入廄</button><button type="button" class="btn sm mr-exp" data-k="${k}">${open ? '▲ 收合' : '🧬 血統'}</button><button type="button" class="btn sm mr-edit" data-idx="${idx}">✏️</button><button type="button" class="btn sm danger mr-del-01" data-idx="${idx}">🗑️</button></div></td>
    </tr>`;
    if (!open) return mainRow;
    const leftCol = `${renderHorseCapabilityBlockHtml(effF)}${h.note ? `<div class="muted" style="font-size:11px;margin-top:4px">${escHtml(h.note)}</div>` : ''}<div class="hc-actions" style="margin-top:6px"><button type="button" class="btn sm ${ace ? 'gold' : ''} mr-ace-01" data-idx="${idx}">${ace ? '👑 取消主力' : '👑 設為主力'}</button>${h.sex === '牡' ? `<button type="button" class="btn sm primary mr-prev-f01" data-idx="${idx}">🧬 選配預演</button>` : `<button type="button" class="btn sm primary mr-rev-foal" data-k="${k}">${revOpen ? '▲收合試算' : '💞 反向試算'}</button>`}<button type="button" class="btn sm gold mr-name-btn" data-idx="${idx}">🏷️ 入廄命名</button></div>${revOpen && h.sex === '牝' ? buildRevBox(h, h.region) : ''}`;
    return mainRow + renderWbExpandRowHtml(4, leftCol, renderPedigreeTreeHtml(h, APP, { showGen4: Boolean(MR.gen4Map[k]), treeId: k }));
  }).join('');
  box.innerHTML = `${renderKpiBarHtml(kpis, curKpi)}<div class="tbl-wrap"><table class="wb-tbl"><thead><tr><th>馬名 / 仔出 / 歲別</th><th>預判＆毛色</th><th>能力面板</th><th>區域＆動作</th></tr></thead><tbody>${tbodyHtml || '<tr><td colspan="4" class="muted" style="text-align:center;padding:14px">目前 01 表無幼駒。</td></tr>'}</tbody></table></div>`;
  box.querySelectorAll('.wb-kpi').forEach((b) => b.addEventListener('click', () => { MR.wbKpi = b.dataset.kpi; onRerender(); }));
}

export function renderActivesWorkbench(ctx) {
  const { box, list, ranch, MR, g, localMarks, regSelectHtml, onRerender } = ctx;
  const enriched = list.map(({ h, idx }) => {
    const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
    const st = calcHorseScheduleStats(h, APP.races || []), hof = calcHallOfFameProgress(h, APP.races || []);
    const pedTarget = m01 ? Object.assign({}, m01, { sireRaw: m01.sireRaw || h.sireRaw || '' }) : h;
    const effAct = mergeHorseWithMaster(Object.assign({}, h, { spGrade: h.speedGrade || h.spGrade || '' }), mergeHorseWithMaster(m01 || {}, g.lookupMasterExact(m01 || h)));
    return { h, idx, m01, st, hof, pedTarget, effAct };
  });
  const kpis = [
    { key: 'ALL', label: '🏇 全部現役馬', count: enriched.length, color: 'var(--txt)' },
    { key: 'HOF_GO', label: '🏆 衝金殿堂(<8勝)', count: enriched.filter((x) => !x.hof.ready).length, color: 'var(--gold)' },
    { key: 'READY', label: '💎 已達標可退', count: enriched.filter((x) => x.hof.ready).length, color: '#34d399' },
    { key: 'OLD', label: '🏁 屆齡退役(≥5歲)', count: enriched.filter((x) => Number(x.h.age || 0) >= 5).length, color: '#f87171' }
  ];
  const curKpi = MR.wbKpi || 'ALL';
  const rows = enriched.filter((x) => curKpi === 'HOF_GO' ? !x.hof.ready : (curKpi === 'READY' ? x.hof.ready : (curKpi === 'OLD' ? Number(x.h.age || 0) >= 5 : true)));
  const tbodyHtml = rows.map(({ h, idx, m01, st, hof, pedTarget, effAct }) => {
    const k = `act_${idx}`, open = MR.expKey === k, ace = isAceHorse(h) || isAceHorse(m01);
    const hasAceTag = String(h.note || '').includes('[👑主力]') || Boolean(m01 && String(m01.note || '').includes('[👑主力]'));
    const mainRow = `<tr class="wb-row ${ace ? 'ace-row' : ''} ${open ? 'wb-open' : ''}" data-idx="${idx}">
      <td style="min-width:185px"><div class="wb-name-line"><span class="wb-name-click mr-exp" data-k="${k}">${formatHorseNameHtml(h, { owned: true, withTts: true }, APP)}</span>${renderKodashiPillHtml(effAct.subOutput)}<span class="badge b-sp">${h.age}歲${h.sex}</span></div><div class="parent-sub">父:${escHtml(formatParentName(pedTarget, true, {}, APP).primary)} × 母:${escHtml(formatParentName(pedTarget, false, {}, APP).primary)}</div><div style="display:flex;gap:3px;align-items:center;flex-wrap:wrap;margin-top:2px">${renderMarkBarHtml(m01 || h, localMarks, idx)}${renderRoleSelectHtml(m01 || h, 'a_' + idx)}</div></td>
      <td><span class="badge ${hof.ready ? 'b-ace' : 'b-warn'}">${hof.totalEffG1}/8勝 (${hof.ready ? '達標' : '差' + hof.remaining})</span><div class="muted" style="font-size:10.5px;margin-top:2px">${escHtml(h.role || '')}｜${st.count}戰</div></td>
      <td><b>SP:${escHtml(effAct.spGrade || effAct.speed || '-')}</b> ${effAct.coat ? renderCoatBadgesHtml(effAct.coat, true, APP, effAct) : ''} ${h.sex === '牡' ? renderTraitTransitionHtml(pedTarget, APP) : ''}</td>
      <td style="white-space:nowrap"><div class="hc-actions" style="margin:0;gap:3px">${regSelectHtml(h.nameJp, h.birthYear, h.origin)}<button type="button" class="btn sm primary mr-go-sched" data-nm="${escHtml(h.nameJp)}">🏆甘特</button><button type="button" class="btn sm mr-exp" data-k="${k}">${open ? '▲ 收合' : '🧬 血統'}</button><button type="button" class="btn sm warn mr-retire" data-idx="${idx}">🎓退役</button><button type="button" class="btn sm danger mr-del-act" data-idx="${idx}">🗑️</button></div></td>
    </tr>`;
    if (!open) return mainRow;
    const leftCol = `${renderHorseCapabilityBlockHtml(effAct)}<div class="hc-actions" style="margin-top:6px"><button type="button" class="btn sm ${hasAceTag ? 'gold' : ''} mr-ace-act" data-idx="${idx}">${hasAceTag ? '👑 取消主力' : '👑 設為主力'}</button>${h.sex === '牡' ? `<button type="button" class="btn sm primary mr-prev-act" data-idx="${idx}">🧬 選配預演</button>` : ''}<button type="button" class="btn sm mr-brick" data-idx="${idx}">🧱 積木</button><button type="button" class="btn sm mr-edit-act" data-idx="${idx}">✏️ 六角</button><button type="button" class="btn sm mr-rename-act" data-idx="${idx}">🏷️ 改名</button></div>`;
    return mainRow + renderWbExpandRowHtml(4, leftCol, renderPedigreeTreeHtml(pedTarget, APP, { showGen4: Boolean(MR.gen4Map[k]), treeId: k }));
  }).join('');
  box.innerHTML = `${renderKpiBarHtml(kpis, curKpi)}<div class="tbl-wrap"><table class="wb-tbl"><thead><tr><th>馬名 / 仔出 / 歲別</th><th>金殿堂＆排程</th><th>能力 / 毛色</th><th>區域＆動作</th></tr></thead><tbody>${tbodyHtml || '<tr><td colspan="4" class="muted" style="text-align:center;padding:14px">目前無現役馬。</td></tr>'}</tbody></table></div>`;
  box.querySelectorAll('.wb-kpi').forEach((b) => b.addEventListener('click', () => { MR.wbKpi = b.dataset.kpi; onRerender(); }));
}

export function batchApplyMax79Staged(items, g, ctx = APP) {
  let okCnt = 0, potCnt = 0, skipCnt = 0;
  (items || []).forEach((it) => {
    const h = (ctx.ranch || []).find((r) => r && normKey(r.nameJp) === normKey(it.nameJp) && (!it.birthYear || Number(r.birthYear) === Number(it.birthYear)));
    if (!h) { skipCnt++; return; }
    const mHit = g ? g.lookupMasterExact(h) : null;
    if (isOwnHomebredHorse(h, null, ctx, mHit)) { skipCnt++; return; }
    const patched = buildMax79EditPatch(h, { masterHit: mHit, includePotBottom: true }, ctx);
    if (!patched.ok) { skipCnt++; return; }
    stageRanchUpsert(patched.horse, { nameJp: h.nameJp, birthYear: h.birthYear }, 'buy', ctx);
    okCnt++; if (patched.addedPotBottom) potCnt++;
  });
  return { okCnt, potCnt, skipCnt };
}
