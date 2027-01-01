/**
 * WP10 2026 V5.5-C — 我的牧場獨立子分頁模組：
 * 1. renderWishSubTab：待買清單急迫度分群（🔥3月前最後Edit → 🛒今年可買含純繁殖入庫 → ⏳未來排隊 → 📌往年）、
 *    批次刪除 (batchDeleteRanchHorses)、批次印記 (batchSetHorseMark)、📋 PS5 Edit 照抄模式
 * 2. renderFoals09SubTab：09 幼駒觀察(S/L) 獨立專區（0歲當年胎 / 1歲決選分區 ＋ 明年 19 槽缺口提示 ＋ 直接刪/轉01）
 */

import { APP, gasCall, toast, switchTab } from './api.js';
import {
  mergeHorseWithMaster, hasAnyHexValue, estimateDistRangeFromStamina,
  normalizeTemper, normalizeRunningStyle
} from './engine_params.js';
import {
  escHtml, normKey, compareGojuon, formatHorseNameHtml, renderUmaBadgeHtml,
  renderAceAndGenBadgesHtml, isAceHorse, renderPedigreeTreeHtml,
  renderCoatBadgesHtml, invalidateGraph, buildMasterHexPayload, renderTraitTransitionHtml, buildBossRadarNameSet
} from './engine_graph.js';
import { formatParentName } from './engine_pedigree.js';
import {
  classifyPurchaseWindow, resolveBoughtRanchStatus, formatAgeBadgeText, calcHorseRareMetrics,
  calcRigidGeneScore, findFutureHistoricalOffspring, formatFutureOffspringBadgeText, findOwnedDamSelfBreed, calcRelativeAge, getHorseMark
} from './engine_filter_sort.js';
import { renderHorseCapabilityBlockHtml, renderHorseSplitParts, renderProminentFactorsHtml } from './ui_specs.js';
import { classifyFutureOffspringAlert, renderOffspringTriHtml } from './engine_breeding_extra.js';
import { stageMarkChange, stageRanchUpsert } from './engine_stage.js';
import { renderMarkBarHtml, applyHorseMarkChange } from './ui_filter_panel.js';
import { openRanchModal, openNamingModal, openFoalModal } from './ui_ranch_modal.js';
import { renderKodashiPillHtml, resolveAbcdAnchors, evalMareAgainstAbcd, renderAbcdPillsHtml, openBreedingBreakdownModal, openPedigreeModal, openFutureOffspringModal, renderKpiBarHtml } from './ui_my_ranch_workbench.js';

const PS5_CHK_PREFIX = 'wp10_v55_ps5_copy_chk_';
const getPs5ChkMap = (yr) => { if (typeof localStorage === 'undefined') return {}; try { return JSON.parse(localStorage.getItem(PS5_CHK_PREFIX + yr) || '{}') || {}; } catch { return {}; } };
const setPs5Chk = (yr, k, val) => { if (typeof localStorage === 'undefined') return; const m = getPs5ChkMap(yr); if (val) m[k] = true; else delete m[k]; try { localStorage.setItem(PS5_CHK_PREFIX + yr, JSON.stringify(m)); } catch {} };

const URGENCY_GROUPS = [
  { key: 'EDIT_NOW', title: '🔥 本輪 3月5週前最後 Edit（逾期無法改）', cls: 'danger-banner' },
  { key: 'BUY_NOW', title: '🛒 今年到期可買／純繁殖入庫直購', cls: 'warn-banner' },
  { key: 'FUTURE', title: '⏳ 未來排隊（依入庫／出生年排序）', cls: '' },
  { key: 'PAST', title: '📌 往年／已過期項目（可確認買入或批次清理）', cls: '' }
];

export function classifyWishCategory(h, mHit = null, gameYear = APP.gameYear) {
  if (!h) return 'young';
  const gy = Number(gameYear) || 1968;
  const by = Number(h.birthYear || (mHit && mHit.birthYear)) || 0;
  const age = by > 1800 ? (gy - by) : null;
  if (h.ranchStatus === '🌟未來副系種馬') return 'outcross';
  if (h.sex === '牡') {
    if (age !== null && age <= 1) return 'young';
    return 'outcross';
  }
  const srcArr = (mHit && Array.isArray(mHit.sources)) ? mHit.sources : [];
  const isBrood = srcArr.includes('繁殖史實馬') || srcArr.includes('繁殖牝馬');
  const rr = Number(h.retireRaceYear || (mHit && mHit.retireRaceYear)) || 0;
  if (isBrood || (rr > 1800 && rr < gy) || (age !== null && age >= 2)) return 'mares';
  return 'young';
}

const HEX_KEYS_7 = ['shunpatsu', 'konjo', 'junan', 'seishin', 'kashikosa', 'power', 'kenko'];

export function buildWishBoughtHorse(h, gy, g, ctx = APP, forceBrood = null) {
  const mHit = (g && typeof g.lookupMasterExact === 'function') ? g.lookupMasterExact(h) : null;
  const pw = classifyPurchaseWindow(mHit || h, gy, ctx.editWindow);
  const isBrood = forceBrood !== null ? Boolean(forceBrood) : Boolean(pw && pw.src && pw.src.isBroodmareOnly);
  const alreadyMax79 = String(h.spGrade || h.speed || '').trim() === '79'
    && HEX_KEYS_7.every((k) => String(h[k] || '').trim().toUpperCase() === 'S+');
  const applyMax = Boolean(ctx.editFlowMode) || alreadyMax79;
  const srcH = mHit || h;
  const hexPatch = {};
  if (applyMax) {
    Object.assign(hexPatch, buildMasterHexPayload(srcH, true));
  } else {
    const rawHex = buildMasterHexPayload(srcH, false);
    ['spGrade', ...HEX_KEYS_7].forEach((k) => {
      const cur = String(h[k] || '').trim();
      if ((!cur || cur === '-' || cur === '－') && rawHex[k] !== undefined && rawHex[k] !== '') {
        hexPatch[k] = rawHex[k];
      }
    });
  }
  const estDist = (!Number(h.minDist) || !Number(h.maxDist)) ? estimateDistRangeFromStamina(srcH.stamina) : null;
  let nextGrowth = String(h.growth || srcH.growth || '').trim();
  if (Boolean(ctx.editFlowMode) && !nextGrowth.includes('鍋底')) {
    nextGrowth = nextGrowth ? (nextGrowth + '鍋底') : '早め鍋底';
  }
  const updated = Object.assign({}, h, {
    ranchStatus: isBrood ? '在籍中' : resolveBoughtRanchStatus(srcH, gy),
    growth: nextGrowth || h.growth || '',
    editLocation: h.editLocation || (applyMax ? (isBrood ? '繁殖牝馬Edit' : '競走馬Edit') : ''),
    minDist: Number(h.minDist) || (estDist ? estDist.minDist : 0),
    maxDist: Number(h.maxDist) || (estDist ? estDist.maxDist : 0),
    temper: normalizeTemper(h.temper || srcH.temper || ''),
    runningStyle: normalizeRunningStyle(h.runningStyle || srcH.runningStyle || '')
  }, hexPatch);
  return { horse: updated, originalKey: { nameJp: h.nameJp, birthYear: h.birthYear }, isBrood, applyMax, alreadyMax79 };
}

export async function batchBuyWishDirect(items, g, ctx = APP) {
  const gy = Number(ctx.gameYear) || 1972;
  const ranch = ctx.ranch || [];
  const ranchUpserts = [];
  const statusCounts = { 在籍中: 0, 現役中: 0, 幼駒: 0 };
  let maxCount = 0;
  (items || []).forEach((it) => {
    const h = ranch.find((r) => r && normKey(r.nameJp) === normKey(it.nameJp) && (!it.birthYear || Number(r.birthYear) === Number(it.birthYear)));
    if (!h) return;
    const plan = buildWishBoughtHorse(h, gy, g, ctx);
    ranchUpserts.push({ horse: plan.horse, originalKey: plan.originalKey });
    const st = plan.horse.ranchStatus;
    statusCounts[st] = (statusCounts[st] || 0) + 1;
    if (plan.applyMax) maxCount++;
  });
  if (!ranchUpserts.length) return { ok: true, count: 0, statusCounts, maxCount };
  let res;
  try {
    res = await gasCall('commitStagedChanges', { ranchUpserts, notePatches: [], regionMoves: [], foal09Aces: [], paramUpdates: [] });
  } catch (err) {
    if (/未知|unknown|commitStagedChanges|not found/i.test(String(err && err.message || err))) {
      for (const ru of ranchUpserts) res = await gasCall('upsertRanchHorse', { horse: ru.horse, originalKey: ru.originalKey });
    } else throw err;
  }
  if (res && Array.isArray(res.ranch)) ctx.ranch = res.ranch;
  invalidateGraph();
  if (typeof ctx.emit === 'function') ctx.emit('all');
  return { ok: true, count: ranchUpserts.length, statusCounts, maxCount };
}

export function renderWishSubTab(ctx) {
  const { batchBar, box, list, MR, g, offIdx, localMarks, regSelectHtml, onDeleteRanch, onRerender } = ctx;
  const gy = Number(APP.gameYear) || 1972;

  // 先計算目前篩選結果，讓「☑️ 全選本頁」精準只勾選目前畫面可見的馬匹
  const editable = MR.wishPs5Copy
    ? list.map(({ h, idx }) => ({ h, idx, pw: classifyPurchaseWindow(g.lookupMasterExact(h) || h, gy, APP.editWindow) }))
      .filter(({ pw }) => pw.canEdit)
      .sort((a, b) => ((Number(a.h.birthYear) || 0) - (Number(b.h.birthYear) || 0)) || ((a.h.sex === '牡' ? 1 : 2) - (b.h.sex === '牡' ? 1 : 2)) || compareGojuon(a.h.nameJp, b.h.nameJp))
    : [];

  let enriched = [], catPool = [], agePool = [], kpis = [], rows = [];
  const wCat = MR.wishSubCat || 'ALL', wAge = MR.wishAgeChip || 'ALL', wUrg = MR.wbKpi || 'ALL';
  const matchAge = (x, key) => {
    if (key === 'ALL') return true;
    if (key === 'EDIT_M1') return x.pw.urgency === 'EDIT_NOW' || x.age === -1;
    if (key === 'AGE_0') return x.age === 0;
    if (key === 'AGE_1') return x.age === 1;
    if (key === 'AGE_2P') return x.age !== null && x.age >= 2;
    if (key === 'BUY_NOW') return x.pw.urgency === 'BUY_NOW';
    return true;
  };
  if (!MR.wishPs5Copy) {
    const anchors = resolveAbcdAnchors(g, APP);
    enriched = list.map(({ h, idx }) => {
      const mHit = g.lookupMasterExact(h), effH = mergeHorseWithMaster(h, mHit);
      const pw = classifyPurchaseWindow(mHit || h, gy, APP.editWindow);
      const age = calcRelativeAge(h.birthYear, gy);
      const wc = classifyWishCategory(h, mHit, gy);
      const abcd = h.sex === '牝' ? evalMareAgainstAbcd(effH, anchors, g, APP) : null;
      const selfBreed = h.sex === '牡' ? findOwnedDamSelfBreed(mHit || h, APP.ranch || [], gy) : null;
      return { h, idx, mHit, effH, pw, age, wCat: wc, abcd, selfBreed };
    });
    catPool = wCat === 'ALL' ? enriched : enriched.filter((x) => x.wCat === wCat);
    agePool = catPool.filter((x) => matchAge(x, wAge));
    kpis = [
      { key: 'ALL', label: '🛒 篩後全部待買', count: agePool.length, color: 'var(--txt)' },
      { key: 'BUY_NOW', label: '🔴 今年必買/入庫', count: agePool.filter((x) => x.pw.urgency === 'BUY_NOW').length, color: '#f87171' },
      { key: 'EDIT_NOW', label: '✏️ 今年Edit(-1歲)', count: agePool.filter((x) => x.pw.urgency === 'EDIT_NOW').length, color: 'var(--gold)' },
      { key: 'FUTURE', label: '⏳ 未來排隊預約', count: agePool.filter((x) => x.pw.urgency === 'FUTURE').length, color: '#38bdf8' },
      { key: 'PAST', label: '⚠️ 已過期待清', count: agePool.filter((x) => x.pw.urgency === 'PAST').length, color: '#94a3b8' }
    ];
    rows = wUrg === 'ALL' ? agePool : agePool.filter((x) => x.pw.urgency === wUrg);
  }
  const visItems = MR.wishPs5Copy ? editable : rows;

  batchBar.innerHTML = `<div class="batch-bar">
    <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">
      <strong style="font-size:12px">🛒 待買批次（已選 ${MR.batchKeys.size} 匹）</strong>
      <button class="btn sm" id="mrSelAllVis" ${visItems.length ? '' : 'disabled'}>☑️ 全選本頁 (${visItems.length})</button>
      ${MR.batchKeys.size ? '<button class="btn sm" id="mrSelClear">✕ 取消全選</button>' : ''}
      <button class="btn sm ${MR.wishPs5Copy ? 'gold' : 'primary'}" id="mrTogglePs5Copy">${MR.wishPs5Copy ? '📋 返回一般卡片' : '📋 PS5 Edit 照抄模式'}</button>
    </div>
    <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">
      <button class="btn sm success" id="mrBatchBuyBtn" ${MR.batchKeys.size ? '' : 'disabled'} title="將已勾選待買馬匹依年齡/繁殖狀態自動歸類並直接寫入雲端">✅ 批次買入 (${MR.batchKeys.size})</button>
      <select id="mrBatchMarkSel" class="w-auto"><option value="">清除印記</option>${['★', '◎', '◯', '▲', '△'].map((m) => `<option value="${m}" ${MR.batchTargetMark === m ? 'selected' : ''}>印:${m}</option>`).join('')}</select>
      <button class="btn sm warn" id="mrBatchMarkBtn" ${MR.batchKeys.size ? '' : 'disabled'}>★ 套用印記</button>
      <button class="btn sm danger" id="mrBatchDelBtn" ${MR.batchKeys.size ? '' : 'disabled'}>🗑️ 批次刪除</button>
    </div>
  </div>`;

  batchBar.querySelector('#mrSelAllVis')?.addEventListener('click', () => {
    visItems.forEach(({ h }) => MR.batchKeys.add(`${h.nameJp}__${h.birthYear}`));
    onRerender();
  });
  batchBar.querySelector('#mrSelClear')?.addEventListener('click', () => { MR.batchKeys.clear(); onRerender(); });
  batchBar.querySelector('#mrTogglePs5Copy')?.addEventListener('click', () => { MR.wishPs5Copy = !MR.wishPs5Copy; onRerender(); });
  batchBar.querySelector('#mrBatchMarkSel')?.addEventListener('change', (e) => { MR.batchTargetMark = e.target.value; });
  const collectSel = () => [...MR.batchKeys].map((bk) => { const [nameJp, by] = bk.split('__'); return { nameJp, birthYear: Number(by) || 0 }; });

  batchBar.querySelector('#mrBatchBuyBtn')?.addEventListener('click', async () => {
    const items = collectSel(); if (!items.length) return;
    const ranch = APP.ranch || [];
    const plans = [];
    const stCnt = { 在籍中: 0, 現役中: 0, 幼駒: 0 };
    let maxCnt = 0;
    items.forEach((it) => {
      const h = ranch.find((r) => r && normKey(r.nameJp) === normKey(it.nameJp) && (!it.birthYear || Number(r.birthYear) === Number(it.birthYear)));
      if (!h) return;
      const p = buildWishBoughtHorse(h, gy, g, APP);
      plans.push(p);
      stCnt[p.horse.ranchStatus] = (stCnt[p.horse.ranchStatus] || 0) + 1;
      if (p.applyMax) maxCnt++;
    });
    if (!plans.length) return toast('⚠️ 找不到對應的待買馬匹');
    const statSummary = Object.entries(stCnt).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n} 匹`).join('／');
    const namesPreview = plans.slice(0, 8).map((p) => `${p.horse.nameJp}(${p.horse.birthYear})`).join('、') + (plans.length > 8 ? ` 等共 ${plans.length} 匹` : '');
    const msg = `確定將已勾選的 ${plans.length} 匹待買馬匹「批次買入並直接寫入雲端」？\n${namesPreview}\n\n自動歸類：${statSummary}${maxCnt ? `\n⚡ 其中 ${maxCnt} 匹套用 Edit流 79/S+ 滿改` : ''}`;
    if (!confirm(msg)) return;
    const btn = batchBar.querySelector('#mrBatchBuyBtn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ 寫入中...'; }
    try {
      const res = await batchBuyWishDirect(items, g, APP);
      MR.batchKeys.clear();
      toast(`✅ 已批次買入 ${res.count} 匹並寫入雲端（${statSummary}）`, 3500);
      onRerender();
    } catch (e) {
      toast('❌ 批次買入失敗：' + e.message, 4500);
      onRerender();
    }
  });

  batchBar.querySelector('#mrBatchMarkBtn')?.addEventListener('click', () => {
    const items = collectSel(); if (!items.length) return;
    stageMarkChange(items, MR.batchTargetMark, { syncToActive: true }, APP); // V5.8 staged batchSetHorseMark
    MR.batchKeys.clear();
    toast(`★ 已暫存批次印記「${MR.batchTargetMark || '無'}」共 ${items.length} 匹（點下方確認更新）`, 2000);
  });

  batchBar.querySelector('#mrBatchDelBtn')?.addEventListener('click', async () => {
    const items = collectSel(); if (!items.length) return;
    if (!confirm(`確定永久刪除已勾選的 ${items.length} 匹待買馬匹？`)) return;
    try {
      const r = await gasCall('batchDeleteRanchHorses', { items, alsoDeleteActive: false });
      if (r.ranch) APP.ranch = r.ranch;
      MR.batchKeys.clear(); invalidateGraph(); APP.emit('ranch');
      toast(`🗑️ 已批次刪除 ${r.deleted01 || items.length} 匹待買馬匹`);
    } catch (e) { toast('❌ 批次刪除失敗：' + e.message); }
  });

  if (MR.wishPs5Copy) {
    const chkMap = getPs5ChkMap(gy);
    const doneCnt = editable.filter(({ h }) => chkMap[`${h.nameJp}_${h.birthYear}`]).length;
    box.innerHTML = `<div class="card">
      <div class="card-hd">
        <div class="card-title">📋 ${gy} 年 PS5 Edit 照抄模式（進度 ${doneCnt}/${editable.length}・生年→公母→五十音）</div>
        ${doneCnt ? '<button class="btn sm danger" id="ps5ClrChk">🧹 重設勾選</button>' : ''}
      </div>
      <div class="muted" style="font-size:11.5px;margin-bottom:8px">嚴格依 PS5 遊戲內 Edit 列表序排列，改完一匹打勾自動記住進度。</div>
      ${editable.length === 0 ? '<div class="muted">目前待買清單無本輪可 Edit 目標。</div>'
        : editable.map(({ h, idx, pw }, i) => {
          const ck = `${h.nameJp}_${h.birthYear}`, done = Boolean(chkMap[ck]);
          const guide = pw.src.isBroodmareOnly ? '🔒 繁殖牝馬Edit（出生前改好・退役隔年入庫直購）' : '🏇 競走馬Edit → SP 79・7項全S+・鍋底';
          return `<label class="ps5-copy-row ${done ? 'done' : ''}">
            <input type="checkbox" class="ps5-copy-chk w-auto" data-ck="${escHtml(ck)}" ${done ? 'checked' : ''} style="margin-top:4px">
            <div style="flex:1;min-width:0">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
                <strong style="font-size:15px;color:var(--accent)">${i + 1}. ${formatHorseNameHtml(h, { owned: false, withTts: true }, APP)}</strong>
                <div><span class="badge b-sp">${h.birthYear} ${h.sex}</span> <span class="badge b-purple">${h.region || pw.src.region}</span> ${renderCoatBadgesHtml(h.coat, true, APP, h)}</div>
              </div>
              <div style="font-size:11.5px;margin-top:3px;color:${pw.src.isBroodmareOnly ? 'var(--gold)' : 'var(--green)'}">${guide}</div>
              <div class="muted" style="font-size:11px;margin-top:2px">${escHtml(pw.sourceLabel)}${h.note ? '｜' + escHtml(h.note.slice(0, 60)) : ''}</div>
            </div>
            <button type="button" class="btn sm danger mr-del-01" data-idx="${idx}" title="移除待買">🗑️</button>
          </label>`;
        }).join('')}
    </div>`;
    box.querySelector('#ps5ClrChk')?.addEventListener('click', () => { try { localStorage.removeItem(PS5_CHK_PREFIX + gy); } catch {} onRerender(); });
    box.querySelectorAll('.ps5-copy-chk').forEach((chk) => chk.addEventListener('change', () => { setPs5Chk(gy, chk.dataset.ck, chk.checked); onRerender(); }));
    box.querySelectorAll('.mr-del-01').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onDeleteRanch(Number(b.dataset.idx)); }));
    return;
  }

  const subCatBar = `<div class="ctl-row" style="margin:0 0 6px;gap:5px">
    <button type="button" class="chip sm wb-wcat ${wCat === 'ALL' ? 'active' : ''}" data-wc="ALL">📋 全部 (${enriched.length})</button>
    <button type="button" class="chip sm wb-wcat ${wCat === 'mares' ? 'active' : ''}" data-wc="mares">🐴 母馬 (${enriched.filter((x) => x.wCat === 'mares').length})</button>
    <button type="button" class="chip sm wb-wcat ${wCat === 'outcross' ? 'active-gold' : ''}" data-wc="outcross">🌟 異質/副系公馬 (${enriched.filter((x) => x.wCat === 'outcross').length})</button>
    <button type="button" class="chip sm wb-wcat ${wCat === 'young' ? 'active' : ''}" data-wc="young">🍼 小馬(幼駒/現役) (${enriched.filter((x) => x.wCat === 'young').length})</button>
  </div>
  <div class="ctl-row" style="margin:0 0 7px;gap:4px">
    <span class="filter-lbl">⚡ 年齡/時機：</span>
    ${[['ALL', '全時機'], ['EDIT_M1', '✏️-1歲Edit'], ['AGE_0', '🍼0歲'], ['AGE_1', '🌱1歲'], ['AGE_2P', '🏇2歲+'], ['BUY_NOW', '🔴今年必買']].map(([k, l]) => `<button type="button" class="chip sm wb-wage ${wAge === k ? 'active' : ''}" data-wa="${k}">${l} (${catPool.filter((x) => matchAge(x, k)).length})</button>`).join('')}
  </div>`;
  const bossSet = buildBossRadarNameSet(APP.meta);
  const abcdLookup = new Map(), foalLookup = new Map();
  const cardsHtml = rows.map(({ h, idx, mHit, effH, pw, abcd, selfBreed }) => {
    const k = `r_${idx}`, bKey = `${h.nameJp}__${h.birthYear}`;
    if (abcd) abcdLookup.set(k, { h: effH, abcd });
    const sys = g.getSysOfHorse(h), rare = calcHorseRareMetrics(h, g, 'AUTO');
    const willMaxBuy = Boolean(APP.editFlowMode) || (String(h.spGrade || h.speed || '').trim() === '79' && HEX_KEYS_7.every((k) => String(h[k] || '').trim().toUpperCase() === 'S+'));
    const rawFoals = h.sex === '牝' ? findFutureHistoricalOffspring(mHit || h, offIdx, gy, 0) : [];
    const foalAlert = classifyFutureOffspringAlert(rawFoals, bossSet, 6);
    if (foalAlert.count) foalLookup.set(k, { h: effH, foals: foalAlert.list });
    const evalHtml = h.sex === '牝' ? renderAbcdPillsHtml(abcd, k) : (selfBreed ? `<div style="margin-top:2px"><span class="badge b-ace">🎁免費自產:${escHtml(selfBreed.damName)}(${selfBreed.breedYear}/5)</span></div>` : '');
    const actAdvice = pw.urgency === 'EDIT_NOW' ? '<span class="badge b-danger">✏️ 3月前Edit</span>' : (pw.urgency === 'BUY_NOW' ? '<span class="badge b-warn">🔴 今年直購</span>' : (pw.urgency === 'PAST' ? '<span class="badge b-muted">⚠️ 已過期</span>' : `<span class="badge b-sp">⏳ ${escHtml(pw.sourceLabel)}</span>`));
    const sp = renderHorseSplitParts(effH, { masterHit: mHit, hideKodashi: true, compactMax79: true, hideFactors: true });
    const regC = (h.region === 'US' || h.region === 'EU') ? h.region : 'JP';
    const mk = getHorseMark(h, localMarks);
    const mkPill = mk ? `<span class="mk-pill ${mk === '★' ? 'mk-star' : (mk === '◎' ? 'mk-dbl' : (mk === '◯' ? 'mk-cir' : 'mk-tri'))}">${mk}</span>` : '';
    return `<div class="horse-card mr-dual-card ${isAceHorse(h) ? 'ace-card' : ''}">
      <div class="mr-card-hd">
        <div class="mr-card-left">
          <div class="wb-name-line">
            <input type="checkbox" class="mr-bchk w-auto" data-bk="${escHtml(bKey)}" ${MR.batchKeys.has(bKey) ? 'checked' : ''}>
            <span class="wb-name-click mr-wish-ped" data-idx="${idx}" title="點馬名開 3/4 代血統樹">${formatHorseNameHtml(h, { owned: false, withTts: true }, APP)}</span>
          </div>
          <div class="parent-sub">父:${escHtml(formatParentName(h, true, {}, APP).primary)} × 母:${escHtml(formatParentName(h, false, {}, APP).primary)}</div>
          <div class="mr-l-row mr-hero-row">${renderKodashiPillHtml(effH.subOutput)}${renderProminentFactorsHtml(effH)}<span class="badge ${pw.canEdit ? 'b-ok' : 'b-muted'}">${h.birthYear}・${escHtml(formatAgeBadgeText(h.birthYear, gy, APP.editWindow))} ${h.sex}</span>${renderOffspringTriHtml(foalAlert, k)}<span class="reg-pill reg-${regC.toLowerCase()}">${regC}</span>${mkPill}</div>
          <div class="mr-l-row">${actAdvice}<button class="btn sm success mr-buy-now" data-idx="${idx}" data-brood="${pw.src.isBroodmareOnly ? '1' : '0'}">✅買入${willMaxBuy ? '(79)' : ''}</button>${h.sex === '牡' ? `<button class="btn sm primary mr-prev-sire" data-idx="${idx}">⚡預演</button>` : ''}${sys ? `<span class="badge ${sys.sysType === 'ST' ? 'b-st' : 'b-sp'}">${escHtml(sys.jp)} ${sys.sysType}</span>` : ''}${rare.label ? `<span class="badge b-rare-sys">${escHtml(rare.label)}</span>` : ''}${h.sex === '牡' ? renderTraitTransitionHtml(h, APP) : ''}${renderCoatBadgesHtml(effH.coat, true, APP, effH)}</div>
          ${evalHtml}
        </div>
        ${sp.octHtml ? `<div class="mr-card-right mr-card-oct mr-edit" data-idx="${idx}" title="點擊八角圖編輯 41 欄">${sp.octHtml}</div>` : ''}
      </div>
      ${sp.specsHtml ? `<div class="mr-spec-box">${sp.specsHtml}</div>` : ''}
    </div>`;
  }).join('');
  box.innerHTML = `${subCatBar}${renderKpiBarHtml(kpis, wUrg)}<div class="horse-card-list cards-grid-2">${cardsHtml || '<div class="card muted is-expanded">目前待買清單查無符合條件之馬匹。</div>'}</div>`;
  box.querySelectorAll('.wb-wcat').forEach((b) => b.addEventListener('click', () => { MR.wishSubCat = b.dataset.wc; MR.wbKpi = 'ALL'; onRerender(); }));
  box.querySelectorAll('.wb-wage').forEach((b) => b.addEventListener('click', () => { MR.wishAgeChip = b.dataset.wa; onRerender(); }));
  box.querySelectorAll('.wb-kpi').forEach((b) => b.addEventListener('click', () => { MR.wbKpi = b.dataset.kpi; onRerender(); }));
  box.querySelectorAll('.abcd-exp-chip').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const rec = abcdLookup.get(b.dataset.mk), br = rec && rec.abcd && rec.abcd.byBranch[b.dataset.bk];
    if (br) openBreedingBreakdownModal(br.sire, rec.h, br.res, b.dataset.bk);
  }));
  box.querySelectorAll('.foal-tri-btn').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const rec = foalLookup.get(b.dataset.fk);
    if (rec) openFutureOffspringModal(rec.h, rec.foals, bossSet, onRerender);
  }));
  box.querySelectorAll('.mr-wish-ped').forEach((b) => b.addEventListener('click', (e) => {
    if (e.target?.closest?.('.tts-btn,.tts-karaoke')) return;
    const i = Number(b.dataset.idx), h = APP.ranch[i]; if (!h) return;
    openPedigreeModal(h, { owned: false, onEdit: () => openRanchModal(APP.ranch[i], i), onRename: () => openNamingModal(APP.ranch[i]) });
  }));
  box.querySelectorAll('.mr-bchk').forEach((chk) => chk.addEventListener('change', () => { if (chk.checked) MR.batchKeys.add(chk.dataset.bk); else MR.batchKeys.delete(chk.dataset.bk); onRerender(); }));
  box.querySelectorAll('.mark-btn').forEach((b) => b.addEventListener('click', async () => { const h = APP.ranch[Number(b.dataset.mki)]; if (!h) return; await applyHorseMarkChange(h, b.dataset.mk, true); onRerender(); }));
  box.querySelectorAll('.mr-prev-sire').forEach((b) => b.addEventListener('click', () => { const h = APP.ranch[Number(b.dataset.idx)]; if (!h) return; APP.previewSire = h; APP.pendingBreedSire = '__PREVIEW__'; switchTab('ranch'); toast(`⚡ 已送 ${h.nameJp} 進入選配預演`); }));
  box.querySelectorAll('.mr-buy-now').forEach((b) => b.addEventListener('click', async () => {
    const h = APP.ranch[Number(b.dataset.idx)]; if (!h) return;
    const plan = buildWishBoughtHorse(h, gy, g, APP, b.dataset.brood === '1');
    stageRanchUpsert(plan.horse, plan.originalKey, 'buy', APP);
    toast(`✅ 已暫存買入 ${h.nameJp} → ${plan.horse.ranchStatus}（點下方確認更新）`, 2000);
  }));
  box.querySelectorAll('.mr-del-01').forEach((b) => b.addEventListener('click', () => onDeleteRanch(Number(b.dataset.idx))));
  box.querySelectorAll('.mr-exp').forEach((b) => b.addEventListener('click', (e) => { if (e.target?.closest?.('.tts-btn,.tts-karaoke')) return; MR.expKey = MR.expKey === b.dataset.k ? '' : b.dataset.k; onRerender(); }));
  box.querySelectorAll('.ped-toggle-g4').forEach((b) => b.addEventListener('click', () => { MR.gen4Map[b.dataset.tid] = !MR.gen4Map[b.dataset.tid]; onRerender(); }));
  box.querySelectorAll('.mr-edit').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.idx); openRanchModal(APP.ranch[i], i); }));
  box.querySelectorAll('.mr-name-btn').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.idx); openNamingModal(APP.ranch[i]); }));
}
export function renderFoals09SubTab(ctx) {
  const { batchBar, box, f09, foals01, MR, localMarks, buildRevBox, onToggleAce09, onRerender } = ctx;
  const gy = Number(APP.gameYear) || 1972;
  batchBar.innerHTML = '';

  const next2yoM = foals01.filter(({ h }) => Number(h.birthYear) === gy - 1 && h.sex === '牡').length;
  const next2yoF = foals01.filter(({ h }) => Number(h.birthYear) === gy - 1 && h.sex === '牝').length;
  const gapM = Math.max(0, 4 - next2yoM), gapF = Math.max(0, 4 - next2yoF);

  const renderCard = (f, fi) => {
    const fObj = { nameJp: f.foalName, birthYear: f.birthYear, sex: f.sex, sireRaw: f.sireRaw, damRaw: f.damRaw, note: f.note, coat: f.coat, region: f.region || 'JP' };
    const ace = isAceHorse(f), rk = `f09_${fi}`, revOpen = MR.revMatchKey === rk;
    return `<div class="horse-card ${ace ? 'ace-card' : ''}">
      <div class="hc-top">
        <div>
          <strong>${formatHorseNameHtml(fObj, { owned: true, withTts: true }, APP)}</strong>
          ${ace ? '<span class="badge b-ace">👑主力</span>' : ''} ${f.sex === '牡' ? renderTraitTransitionHtml(fObj, APP) : ''}
          <span class="badge b-sp">${f.birthYear}・${escHtml(formatAgeBadgeText(f.birthYear, gy, APP.editWindow))} ${f.sex}</span>
          ${renderCoatBadgesHtml(f.coat, true, APP, f)}
          <div class="parent-sub">父:${escHtml(formatParentName(fObj, true, {}, APP).primary)} × 母:${escHtml(formatParentName(fObj, false, {}, APP).primary)}</div>
        </div>
        <div style="display:flex;gap:4px;align-items:center">${renderMarkBarHtml(fObj, localMarks, fi)}<span class="badge ${String(f.status).includes('定案') ? 'b-ok' : String(f.status).includes('捨棄') ? 'b-danger' : 'b-warn'}">${escHtml(f.status || '觀察')}</span></div>
      </div>
      ${renderHorseCapabilityBlockHtml(fObj)}
      <div class="muted" style="font-size:11.5px;margin-top:4px">評價：${escHtml(f.valuationText || '-')}｜印數：${escHtml(f.marksText || '-')} ${f.note ? '｜' + escHtml(f.note) : ''}</div>
      <div class="hc-actions">
        <button class="btn sm ${ace ? 'gold' : ''} mr-ace-09" data-fi="${fi}">${ace ? '👑 取消主力' : '👑 設為主力'}</button>
        ${f.sex === '牡' ? `<button class="btn sm primary mr-prev-f09" data-fi="${fi}">🧬 選配預演</button>` : `<button class="btn sm primary mr-rev-foal" data-k="${rk}">${revOpen ? '▲收合試算' : '💞 反向試算'}</button>`}
        <button class="btn sm success mr-prom09" data-fi="${fi}">➕ 轉入01</button>
        <button class="btn sm mr-edit09" data-fi="${fi}">✏️ 編輯</button>
        <button class="btn sm danger mr-del09" data-fi="${fi}">🗑️ 刪</button>
      </div>
      ${revOpen && f.sex === '牝' ? buildRevBox(fObj, fObj.region) : ''}
    </div>`;
  };

  const g0 = f09.map((f, fi) => ({ f, fi })).filter(({ f }) => Number(f.birthYear) === gy);
  const g1 = f09.map((f, fi) => ({ f, fi })).filter(({ f }) => Number(f.birthYear) === gy - 1);
  const gOther = f09.map((f, fi) => ({ f, fi })).filter(({ f }) => Number(f.birthYear) !== gy && Number(f.birthYear) !== gy - 1);

  box.innerHTML = `<div class="card" style="padding:8px 10px">
    <div class="card-hd" style="margin-bottom:4px">
      <div class="card-title">🔮 09_幼駒觀察庫 / S/L 探查獨立專區（${f09.length} 筆）</div>
      <div style="display:flex;gap:5px"><button class="btn sm primary" id="mrAddFoal09">➕ 手動記幼駒</button><button class="btn sm danger" id="mrPurgeSL">🧹 清除SL捨棄列</button></div>
    </div>
    <div class="prog-box" style="font-size:11.5px">
      🏆 <strong>明年 19 槽 2 歲梯隊缺口提示（目標每屆 4牡＋4牝）：</strong>
      01 表目前 1 歲（${gy - 1}生）已留 <b>${next2yoM} 牡 / ${next2yoF} 牝</b> →
      <span class="badge ${gapM ? 'b-warn' : 'b-ok'}">公馬${gapM ? `缺 ${gapM} 匹` : '已滿額'}</span>
      <span class="badge ${gapF ? 'b-warn' : 'b-ok'}">母馬${gapF ? `缺 ${gapF} 匹` : '已滿額'}</span>
    </div>
  </div>
  <div class="wish-grp-hd">🐣 0 歲當年胎（${gy} 生・S/L 探查中：${g0.length} 筆）</div>
  <div class="horse-card-list" style="margin-bottom:9px">${g0.map(({ f, fi }) => renderCard(f, fi)).join('') || '<div class="card muted">尚無 0 歲當年胎紀錄。</div>'}</div>
  <div class="wish-grp-hd">🎯 1 歲入廄決選（${gy - 1} 生・決定留牧或 8 月拍賣：${g1.length} 筆）</div>
  <div class="horse-card-list" style="margin-bottom:9px">${g1.map(({ f, fi }) => renderCard(f, fi)).join('') || '<div class="card muted">尚無 1 歲決選紀錄。</div>'}</div>
  ${gOther.length ? `<div class="wish-grp-hd">🗂️ 其他產年紀錄（${gOther.length} 筆）</div><div class="horse-card-list">${gOther.map(({ f, fi }) => renderCard(f, fi)).join('')}</div>` : ''}`;

  box.querySelector('#mrAddFoal09')?.addEventListener('click', () => openFoalModal(null));
  box.querySelector('#mrPurgeSL')?.addEventListener('click', async () => {
    if (!confirm('確定清除 09 表所有標記「SL捨棄」的資料列？')) return;
    try { const r = await gasCall('purgeDiscardedFoals', {}); if (r.foals) APP.foals = r.foals; APP.emit('foals'); toast(`🧹 已清除 ${r.removed || 0} 列 SL 捨棄幼駒`); } catch (e) { toast('❌ ' + e.message); }
  });
  box.querySelectorAll('.mark-btn').forEach((b) => b.addEventListener('click', async () => {
    const f = f09[Number(b.dataset.mki)]; if (!f) return;
    await applyHorseMarkChange({ nameJp: f.foalName, birthYear: f.birthYear, note: f.note }, b.dataset.mk, false);
    onRerender();
  }));
  box.querySelectorAll('.mr-ace-09').forEach((b) => b.addEventListener('click', () => onToggleAce09(f09[Number(b.dataset.fi)])));
  box.querySelectorAll('.mr-prev-f09').forEach((b) => b.addEventListener('click', () => {
    const f = f09[Number(b.dataset.fi)]; if (!f) return;
    APP.previewSire = { nameJp: f.foalName, birthYear: f.birthYear, sex: '牡', sireRaw: f.sireRaw, damRaw: f.damRaw, coat: f.coat, note: f.note, region: f.region || 'JP', ranchStatus: '幼駒' };
    APP.pendingBreedSire = '__PREVIEW__'; switchTab('ranch'); toast(`🧬 已送 ${f.foalName} 進選配預演`);
  }));
  box.querySelectorAll('.mr-rev-foal').forEach((b) => b.addEventListener('click', () => { MR.revMatchKey = MR.revMatchKey === b.dataset.k ? '' : b.dataset.k; onRerender(); }));
  box.querySelectorAll('.mr-prom09').forEach((b) => b.addEventListener('click', async () => {
    const f = f09[Number(b.dataset.fi)];
    try { const r = await gasCall('promoteFoal', { foal: f }); if (r.ranch) APP.ranch = r.ranch; invalidateGraph(); APP.emit('ranch'); toast(`✅ 已轉入 01 幼駒：${f.foalName}`); } catch (e) { toast('❌ ' + e.message); }
  }));
  box.querySelectorAll('.mr-edit09').forEach((b) => b.addEventListener('click', () => openFoalModal(f09[Number(b.dataset.fi)])));
  box.querySelectorAll('.mr-del09').forEach((b) => b.addEventListener('click', async () => {
    const f = f09[Number(b.dataset.fi)]; if (!f || !confirm(`確定從 09 幼駒觀察庫刪除「${f.foalName}」？`)) return;
    try { const r = await gasCall('deleteFoal', { rowIndex: f.rowIndex, foal: f }); if (r.foals) APP.foals = r.foals; APP.emit('foals'); toast(`🗑️ 已刪除 09 幼駒：${f.foalName}`); } catch (e) { toast('❌ ' + e.message); }
  }));
}
