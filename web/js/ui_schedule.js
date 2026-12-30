/**
 * WP10 2026 V6.0.1 — 分頁 5：🏆 19 槽零撞場現役排程＆52 週月尺甘特圖
 * 升級：8大角色自動分波(同波次內依★◎◯▲△細排) ＋ 現役卡極簡波次覆寫下拉（自動/W1/W2/W3/W4/🌱養生），保留「已退役」保護與 P0-6 防蒸發。
 */

import { APP, gasCall, toast, openModalWithHistory, closeTopModal } from './api.js';
import { mergeHorseWithMaster } from './engine_params.js';
import {
  escHtml, normKey, renderCoatBadgesHtml, buildGraphIndex,
  formatHorseNameHtml, renderUmaBadgeHtml, renderAceAndGenBadgesHtml, isAceHorse,
  compareGojuon, invalidateGraph, renderPedigreeTreeHtml
} from './engine_graph.js';
import {
  SCHEDULE_OVERRIDE_LIST, isRetiredActiveHorse, resolveActiveHorseWave,
  autoScheduleFourWaves, autoSeatZeroCollisionFleet, buildGantt52Weeks,
  calcHorseScheduleStats, calcPotBottomStaggeredRetire, calcFleetDashboardStats,
  buildPs5RotationCopyText, detectScheduleCollisions, resolveCollisionsKeepLocked,
  buildTripleCrownTrophyWall, calcHallOfFameProgress
} from './engine_schedule.js';
import { MARK_RANK, getHorseMark, loadLocalMarks } from './engine_filter_sort.js';
import { isOwnHomebredHorse } from './engine_strategy.js';
import { renderHorseCapabilityBlockHtml } from './ui_specs.js';
import { stageRegionChange } from './engine_stage.js';
import { renderMarkBarHtml, applyHorseMarkChange } from './ui_filter_panel.js';
import { renderRoleSelectHtml, applyHorseRoleChange } from './ui_strategy_bar.js';
import { openBrickScheduleModal, openActiveHorseModal } from './ui_schedule_modal.js';

const SC = {
  filterAge: 'ALL', filterYear: 'ALL', sortBy: 'sheet', showRetired: false, homebredOnly: false, useTendency: true, g1Only: true,
  show07Gallery: false, showTrophyWall: false, tplAgeFilter: 'ALL',
  get dirty() { return Boolean(APP.scheduleDirty); },
  set dirty(v) { APP.scheduleDirty = Boolean(v); },
  expKey: '', gen4Map: {}
};

function getRanchRecord(h) {
  return (APP.ranch || []).find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear)) || null;
}

async function copyRotationText_(txt, taEl = null) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    try { await navigator.clipboard.writeText(txt); return true; } catch {}
  }
  if (taEl) {
    taEl.focus();
    taEl.select();
    try { return Boolean(document.execCommand && document.execCommand('copy')); } catch {}
  }
  return false;
}

export function openRotationCopyModal(horse, races) {
  if (!horse) return;
  const body = document.getElementById('editModalBody');
  const txt = buildPs5RotationCopyText(horse, races, APP);
  if (!body) {
    copyRotationText_(txt).then((ok) => toast(ok ? `📋 已複製 ${horse.nameJp} 的 PS5 ローテーション登錄表！` : '⚠️ 無法開啟彈窗且複製失敗'));
    return;
  }
  const st = calcHorseScheduleStats(horse, races);
  const lineCnt = txt.split('\n').length;
  const rows = Math.max(8, Math.min(20, lineCnt + 1));
  body.innerHTML = `
  <div class="card-hd">
    <div class="card-title">📋 PS5 ローテーション登錄表：${escHtml(horse.nameJp)} <span class="badge b-sp">${escHtml(String(horse.age))}歲${escHtml(horse.sex)}・${escHtml(horse.origin || 'JP')}・${st.count}戰・${st.totalPrizeYi}億</span></div>
    <button class="btn sm" id="rotClose" title="關閉 (ESC)">✕</button>
  </div>
  ${st.count === 0 ? '<div class="muted" style="font-size:12px;margin-bottom:6px">尚未排定賽事，可先點「🧱 積木」或「🚀 零撞場自動入座」。</div>' : ''}
  <div id="rotCopyStatus" class="muted" style="font-size:12px;margin-bottom:6px">已直接顯示完整賽程，正在嘗試同步複製至剪貼簿…</div>
  <textarea id="rotCopyText" readonly rows="${rows}" style="font-family:Consolas,ui-monospace,monospace;font-size:12.5px;line-height:1.55;white-space:pre;overflow-x:auto;resize:vertical">${escHtml(txt)}</textarea>
  <div class="ctl-row" style="margin:8px 0 0;justify-content:flex-end">
    <button class="btn sm" id="rotSelectBtn">🔎 全選文字</button>
    <button class="btn sm primary" id="rotCopyBtn">📋 一鍵複製全部</button>
    <button class="btn sm" id="rotCloseBtn">關閉</button>
  </div>`;
  const ta = body.querySelector('#rotCopyText');
  const statusEl = body.querySelector('#rotCopyStatus');
  const onKey = (e) => {
    if (e.key === 'Escape' && document.getElementById('editModal')?.classList.contains('open')) {
      e.preventDefault();
      closeTopModal(false);
    }
  };
  document.addEventListener('keydown', onKey);
  body.querySelector('#rotClose')?.addEventListener('click', () => closeTopModal(false));
  body.querySelector('#rotCloseBtn')?.addEventListener('click', () => closeTopModal(false));
  body.querySelector('#rotSelectBtn')?.addEventListener('click', () => {
    if (ta) { ta.focus(); ta.select(); }
    toast('🔎 已全選賽程文字');
  });
  body.querySelector('#rotCopyBtn')?.addEventListener('click', async () => {
    const ok = await copyRotationText_(txt, ta);
    if (statusEl) statusEl.textContent = ok ? '✅ 已複製全部賽程文字至剪貼簿！' : '⚠️ 瀏覽器阻擋自動複製，請長按或按 Ctrl+C 手動複製上方文字。';
    toast(ok ? `📋 已複製 ${horse.nameJp} 的 PS5 ローテーション登錄表！` : '⚠️ 複製受限，請手動全選後 Ctrl+C');
  });
  openModalWithHistory('editModal', () => document.removeEventListener('keydown', onKey));
  copyRotationText_(txt, null).then((ok) => {
    if (!statusEl) return;
    statusEl.textContent = ok
      ? '✅ 已直接顯示並同步複製到剪貼簿，可直接對著電視照抄或 Ctrl+V 貼上。'
      : 'ℹ️ 已直接顯示完整賽程；如需貼至他處，請點下方「📋 一鍵複製全部」。';
  });
}

function renderGanttTableHtml(horse, idx, races) {
  const months = buildGantt52Weeks(horse, races, APP);
  return `<div class="gantt-wrap"><table class="gantt-tbl">
    <thead><tr>${months.map((m) => `<th>${m.month}月</th>`).join('')}</tr></thead>
    <tbody><tr>${months.map((m) => `<td>${m.entries.map((en) => {
      if (en.type === 'fly') return `<span class="g-pill fly">${escHtml(en.label)}</span>`;
      if (en.type === 'graze') return `<span class="g-pill graze">${escHtml(en.label)}</span>`;
      const r = en.race;
      const cls = r.eligible3C ? 'g3c' : (r.grade === 'G1' || r.grade === 'Jpn1' ? 'g1' : '');
      return `<span class="g-pill ${cls}" title="${r.month}月${r.week}週 ${escHtml(r.name)} (${r.grade}/${r.region}/${r.distance}m/${r.prize}萬)">
        <span class="xbtn sc-del-r" data-idx="${idx}" data-nm="${escHtml(r.name)}" title="刪除此賽">✕</span>
        <span class="pbtn sc-pin-r" data-idx="${idx}" data-nm="${escHtml(r.name)}" title="釘選/解釘">${en.pinned ? '📌' : '·'}</span>
        ${r.week}w ${r.eligible3C ? '🏆' : ''}${escHtml(r.name)}
      </span>`;
    }).join('')}</td>`).join('')}</tr></tbody>
  </table></div>`;
}

export function renderSchedule() {
  const pane = document.getElementById('pane-schedule');
  if (!pane) return;
  const g = buildGraphIndex(APP);
  const races = APP.races || [];
  const dash = calcFleetDashboardStats(APP);
  const pot = calcPotBottomStaggeredRetire(APP.activeHorses || [], races, APP);
  const collisions = detectScheduleCollisions(APP.activeHorses || []);
  const trophyWall = buildTripleCrownTrophyWall(APP.activeHorses || [], races);

  const actYears = [...new Set((APP.activeHorses || []).map((h) => Number(h.birthYear || 0)).filter((y) => y > 1800))].sort((a, b) => b - a);
  if (SC.filterYear !== 'ALL' && !actYears.includes(Number(SC.filterYear))) SC.filterYear = 'ALL';
  const list = (APP.activeHorses || []).map((h, i) => ({ h, idx: i })).filter(({ h }) => {
    if (!SC.showRetired && isRetiredActiveHorse(h)) return false;
    if (SC.filterYear !== 'ALL' && Number(h.birthYear || 0) !== Number(SC.filterYear)) return false;
    if (SC.homebredOnly) { const m01 = getRanchRecord(h); if (!isOwnHomebredHorse(h, m01, APP, g.lookupMasterExact(m01 || h))) return false; }
    if (SC.filterAge === '4+') return Number(h.age) >= 4;
    if (SC.filterAge !== 'ALL') return Number(h.age) === Number(SC.filterAge);
    return true;
  });
  const localMarks = loadLocalMarks();
  const gy = Number(APP.gameYear) || 1972;
  const ageMismatchList = (APP.activeHorses || []).filter((h) => !isRetiredActiveHorse(h) && Number(h.birthYear) > 1800 && Number(h.age) !== (gy - Number(h.birthYear)));
  if (SC.sortBy === 'mark') list.sort((a, b) => ((MARK_RANK[getHorseMark(getRanchRecord(b.h) || b.h, localMarks)] || 0) - (MARK_RANK[getHorseMark(getRanchRecord(a.h) || a.h, localMarks)] || 0)) || ((Number(b.h.birthYear) || 0) - (Number(a.h.birthYear) || 0)) || compareGojuon(a.h.nameJp, b.h.nameJp));
  else if (SC.sortBy === 'wave') list.sort((a, b) => { const wa = resolveActiveHorseWave(a.h, getRanchRecord(a.h), APP), wb = resolveActiveHorseWave(b.h, getRanchRecord(b.h), APP); return (wa.wave - wb.wave) || (wb.markRank - wa.markRank) || compareGojuon(a.h.nameJp, b.h.nameJp); });
  else if (SC.sortBy === 'year_desc') list.sort((a, b) => ((Number(b.h.birthYear) || 0) - (Number(a.h.birthYear) || 0)) || compareGojuon(a.h.nameJp, b.h.nameJp));
  else if (SC.sortBy === 'year_asc') list.sort((a, b) => ((Number(a.h.birthYear) || 0) - (Number(b.h.birthYear) || 0)) || compareGojuon(a.h.nameJp, b.h.nameJp));
  else if (SC.sortBy === 'gojuon') list.sort((a, b) => compareGojuon(a.h.nameJp, b.h.nameJp));

  const tplsFiltered = (APP.ps5Templates || []).filter((t) => {
    if (SC.tplAgeFilter === 'ALL') return true;
    if (SC.tplAgeFilter === '4+') return t.age.includes('4');
    return t.age.startsWith(SC.tplAgeFilter);
  });

  const done3cCnt = trophyWall.filter((x) => x.status === 'done').length;

  pane.innerHTML = `
  ${SC.dirty ? `<div class="card warn-banner" style="padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
    <div>⚠️ <strong>排程尚有未儲存變更</strong>（切換廄舍國別也不會洗掉，請完成後按「💾 回寫 05 表」保存至雲端）</div>
    <button class="btn sm success" id="scSaveBtnBanner">💾 立即回寫 05 表</button>
  </div>` : ''}

  ${ageMismatchList.length ? `<div class="card warn-banner" style="padding:7px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div>📅 <strong>偵測到 ${ageMismatchList.length} 匹現役馬年齡與目前年份 (${gy}年) 不符</strong>（切年後建議同步現役年齡）</div><button class="btn sm primary" id="scSyncAgeBtn">🔄 立即同步現役</button></div>` : ''}

  ${collisions.length ? `<div class="card danger-banner">
    <div class="card-hd" style="margin-bottom:5px">
      <div class="card-title">⚠️ 偵測到 ${collisions.length} 場自家馬撞場！</div>
      <button class="btn sm gold" id="scResolveCol">🔧 保留鎖定・自動重排其餘馬歸零衝突</button>
    </div>
    <div style="font-size:11.5px">${collisions.slice(0, 8).map((c) => `<span class="badge b-danger" style="margin:2px">${escHtml(c.raceName)}：${c.horses.map((x) => `${escHtml(x.nameJp)}${x.locked ? '🔒' : ''}`).join(' vs ')}</span>`).join('')}</div>
  </div>` : ''}

  <div class="card">
    <div class="card-hd">
      <div class="card-title">📊 19 槽艦隊掃盤儀表（07表 ${APP.ps5Templates.length} 套・現役 ${dash.activeCount} 匹）</div>
      <div class="ctl-row" style="margin:0">
        <button class="btn sm primary" id="scSeatBtn">🚀 零撞場自動入座</button>
        <button class="btn sm warn" id="scAutoBtn">⚡ 保留鎖定四波重排</button>
        <button class="btn sm" id="scAddActive">➕ 新增現役</button>
        <button class="btn sm ${SC.dirty ? 'gold' : 'success'}" id="scSaveBtn">💾 回寫 05 表${SC.dirty ? '*' : ''}</button>
      </div>
    </div>
    <div class="grid-4" style="margin-bottom:7px">
      <div class="prog-box"><div class="muted">07艦隊 G1 覆蓋</div><div style="font-size:16px;font-weight:800;color:var(--accent)">${dash.tplCoveredCount}/${dash.g1Total} (${dash.tplCoveragePct}%)</div></div>
      <div class="prog-box"><div class="muted">05實排不重複賽數</div><div style="font-size:16px;font-weight:800;color:var(--green)">${dash.liveCoveredCount} <span class="muted" style="font-size:11px">場</span></div></div>
      <div class="prog-box"><div class="muted">已組 +4 官方三冠</div><div style="font-size:16px;font-weight:800;color:var(--gold)">${done3cCnt}/${trophyWall.length} <span class="muted" style="font-size:11px">座</span></div></div>
      <div class="prog-box"><div class="muted">本季預估總賞金</div><div style="font-size:16px;font-weight:800;color:var(--orange)">${dash.totalPrizeYi} <span class="muted" style="font-size:11px">億</span></div></div>
    </div>
    <div class="grid-3" style="margin-bottom:7px">
      ${[['JP', 'JP'], ['EU', 'EU'], ['US', 'US']].map(([k, lbl]) => {
        const c = dash.regG1[k], pct = Math.min(100, Math.round((c / dash.targetG1) * 100));
        return `<div class="prog-box"><div style="display:flex;justify-content:space-between;font-size:11.5px"><span>始祖 ${lbl} G1</span><span class="badge ${c >= dash.targetG1 ? 'b-ok' : 'b-warn'}">${c}/${dash.targetG1}</span></div><div class="prog-track"><div class="prog-fill ${c >= dash.targetG1 ? 'done' : ''}" style="width:${pct}%"></div></div></div>`;
      }).join('')}
    </div>
    ${pot.soleRetire ? `<div class="prog-box" style="border-color:var(--gold);margin-bottom:7px;font-size:12px">
      💎 <strong>鍋底錯峰退役雷達：</strong>
      <span class="badge b-ok">👑 今年唯一退役：${escHtml(pot.soleRetire.horse.nameJp)} (${pot.soleRetire.totalEffG1}勝)</span>
      ${pot.deferList.length ? `｜⏳ 延退避讓：${pot.deferList.map((d) => `${escHtml(d.horse.nameJp)}(${d.totalEffG1}勝)`).join('、')}` : ''}
    </div>` : ''}
    <div class="ctl-row" style="margin-bottom:0">
      ${[['ALL', '全齡'], ['2', '2歲'], ['3', '3歲'], ['4+', '4歲+']].map(([k, l]) => `<button class="chip ${SC.filterAge === k ? 'active' : ''}" data-sa="${k}">${l}</button>`).join('')}
      <select id="scYearF" style="width:auto" title="依出生年篩選現役馬"><option value="ALL">全生年</option>${actYears.map((y) => `<option value="${y}" ${String(SC.filterYear) === String(y) ? 'selected' : ''}>${y}年</option>`).join('')}</select>
      <select id="scSortSel" style="width:auto" title="現役馬排序"><option value="sheet" ${SC.sortBy === 'sheet' ? 'selected' : ''}>實表序</option><option value="wave" ${SC.sortBy === 'wave' ? 'selected' : ''}>⚡排程波次(W1→W5)</option><option value="mark" ${SC.sortBy === 'mark' ? 'selected' : ''}>★印記優先</option><option value="year_desc" ${SC.sortBy === 'year_desc' ? 'selected' : ''}>📅生年新→舊</option><option value="year_asc" ${SC.sortBy === 'year_asc' ? 'selected' : ''}>📅生年舊→新</option><option value="gojuon" ${SC.sortBy === 'gojuon' ? 'selected' : ''}>PS5五十音</option></select>
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="scTend" ${SC.useTendency ? 'checked' : ''} style="width:auto">賽道傾向加權</label>
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="scG1Only" ${SC.g1Only ? 'checked' : ''} style="width:auto">只排G1/Jpn1</label>
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="scShowRet" ${SC.showRetired ? 'checked' : ''} style="width:auto">含已退役</label>
      <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center;color:var(--green)"><input type="checkbox" id="scHomeOnly" ${SC.homebredOnly ? 'checked' : ''} style="width:auto">🏠只看自家馬(1代+)</label>
      <button class="btn sm ${SC.showTrophyWall ? 'gold' : ''}" id="scToggleTrophy">🏆 ${SC.showTrophyWall ? '收合' : '展開'} +4三冠獎盃牆 (${done3cCnt}/${trophyWall.length})</button>
      <button class="btn sm" id="scToggle07">📚 ${SC.show07Gallery ? '收合' : '展開'} 07範本 (${APP.ps5Templates.length})</button>
    </div>
  </div>

  ${SC.showTrophyWall ? `<div class="card">
    <div class="card-hd"><div class="card-title">🏆 官方 17 組 +4 三冠年度獎盃牆（空缺可派次級馬撿漏）</div></div>
    <div class="trophy-grid">
      ${trophyWall.map((tw) => `<div class="trophy-item ${tw.status}">
        <div style="font-weight:700">${tw.status === 'done' ? '👑' : tw.status === 'prog' ? '⏳' : '⚪'} ${escHtml(tw.name)}</div>
        <div class="muted" style="font-size:10.5px;margin-top:2px">${tw.top ? `${escHtml(tw.top.nameJp)} (${tw.top.hits}/${tw.needCount})` : `尚無人報名（需${tw.needCount}場）`}</div>
      </div>`).join('') || '<span class="muted">尚無 06 三冠資料</span>'}
    </div>
  </div>` : ''}

  ${SC.show07Gallery ? `<div class="card">
    <div class="card-hd">
      <div class="card-title">📚 07_PS5套裝範本庫總覽</div>
      <div class="chip-bar" style="margin:0">${[['ALL', '全部'], ['2', '2歲'], ['3', '3歲'], ['4+', '古馬4+']].map(([k, l]) => `<button class="chip ${SC.tplAgeFilter === k ? 'active' : ''}" data-ta="${k}">${l}</button>`).join('')}</div>
    </div>
    <div class="tbl-wrap"><table>
      <thead><tr><th>編號</th><th>範本名稱</th><th>齡/性/場</th><th>區域</th><th>適用定位</th><th>賽事清單</th></tr></thead>
      <tbody>${tplsFiltered.map((t) => `<tr>
        <td><strong>${escHtml(t.id)}</strong></td><td>${escHtml(t.name)}</td>
        <td>${escHtml(t.age)}歲/${escHtml(t.sex)}/${escHtml(t.track)}</td>
        <td><span class="badge b-sp">${escHtml(t.region)}</span></td>
        <td>${escHtml(t.role)}</td>
        <td style="font-size:11px"><strong>${t.races.length}場</strong>：${escHtml(t.races.join(' → '))}</td>
      </tr>`).join('')}</tbody>
    </table></div>
  </div>` : ''}

  ${list.map(({ h, idx }) => {
    const st = calcHorseScheduleStats(h, races);
    const hof = calcHallOfFameProgress(h, races);
    const m01 = getRanchRecord(h);
    const wInfo = resolveActiveHorseWave(h, m01, APP);
    const k = `sc_${idx}`, openPed = SC.expKey === k;
    const pedTarget = m01 ? Object.assign({}, m01, { sireRaw: m01.sireRaw || h.sireRaw || '' }) : h;
    const mHit = g.lookupMasterExact(m01 || h);
    const merged01Master = mergeHorseWithMaster(m01 || {}, mHit);
    const effSc = mergeHorseWithMaster(Object.assign({}, h, { spGrade: h.speedGrade || h.spGrade || '' }), merged01Master);
    const coatStr = effSc.coat || '';
    const isFocus = APP.pendingFocusActive && normKey(APP.pendingFocusActive) === normKey(h.nameJp);
    const waveCtrlHtml = wInfo.retired
      ? `<span class="badge b-muted">🎓${escHtml(h.role)}</span>`
      : `<select class="reg-sel sc-wave-sel" data-idx="${idx}" title="排程波次覆寫（預設「自動」依 8 大角色分波、同波依 ★◎◯▲△ 細排；例外如王牌神母讓路可手動選 W2/W3 或 🌱養生）">${SCHEDULE_OVERRIDE_LIST.map((ov) => `<option value="${escHtml(ov)}" ${wInfo.overrideVal === ov ? 'selected' : ''}>${ov === '自動' ? escHtml(wInfo.label) : escHtml(ov)}</option>`).join('')}</select>`;
    return `<div class="card ${h.locked ? 'locked-card' : (isAceHorse(h) || isAceHorse(m01) ? 'ace-card' : '')}" ${isFocus ? 'id="scFocusedCard"' : ''}>
      <div class="card-hd" style="margin-bottom:4px">
        <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center">
          <strong style="font-size:15px">${formatHorseNameHtml(h, { owned: true, withTts: true }, APP)}</strong>
          ${renderMarkBarHtml(m01 || h, localMarks, idx)} ${renderRoleSelectHtml(m01 || h, idx)} ${renderAceAndGenBadgesHtml(m01 || h, APP)} ${renderUmaBadgeHtml(h)}
          <span class="badge b-sp">${h.age}歲${h.sex}</span>
          <select class="reg-sel sc-reg-sel" data-idx="${idx}" title="切換廄舍國別（同步 01 表，絕不覆蓋未存排程）">
            <option value="JP" ${(h.origin || 'JP') === 'JP' ? 'selected' : ''}>JP</option>
            <option value="US" ${h.origin === 'US' ? 'selected' : ''}>US</option>
            <option value="EU" ${h.origin === 'EU' ? 'selected' : ''}>EU</option>
          </select>
          ${waveCtrlHtml}
          ${h.templateId ? `<span class="badge b-purple">範本:${escHtml(h.templateId)}</span>` : ''}
          ${coatStr ? renderCoatBadgesHtml(coatStr, true, APP, effSc) : ''}
          ${h.age === 2 && !h.debut2yoApproved ? '<span class="badge b-danger">⛔2歲未核准</span>' : ''}
        </div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center">
          <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center;padding:3px 7px;border-radius:7px;border:1px solid ${h.locked ? 'var(--green)' : 'var(--border)'};background:${h.locked ? 'rgba(52,211,153,0.16)' : 'var(--panel-2)'};cursor:pointer">
            <input type="checkbox" class="sc-lock-chk" data-idx="${idx}" ${h.locked ? 'checked' : ''} style="width:auto"><span>${h.locked ? '🔒已鎖定排程' : '🔓鎖定排程'}</span>
          </label>
          <button class="btn sm primary sc-brick" data-idx="${idx}">🧱積木</button>
          <button class="btn sm sc-ped" data-k="${k}">${openPed ? '▲ 收合' : '🧬 血統'}</button>
          <button class="btn sm sc-copy" data-idx="${idx}">📋ローテ</button>
          <button class="btn sm sc-edit" data-idx="${idx}">✏️六角</button>
          ${!wInfo.retired ? `<button class="btn sm warn sc-retire" data-idx="${idx}">🎓退役轉01</button>` : ''}
        </div>
      </div>
      ${renderHorseCapabilityBlockHtml(effSc)}
      <div class="prog-box" style="padding:5px 8px;margin:4px 0">
        <div style="display:flex;justify-content:space-between;font-size:11px;flex-wrap:wrap;gap:4px">
          <span><strong>${escHtml(hof.label)}</strong>（已贏 ${hof.prevG1} + 本季 ${hof.schedEffG1} = ${hof.totalEffG1}/8）</span>
          <span>共 ${st.count} 戰｜跨 ${st.regions.length} 洲 (${st.regions.join('/') || '-'})｜預估 ${st.totalPrizeYi} 億</span>
        </div>
        <div class="prog-track" style="height:5px"><div class="prog-fill ${hof.ready ? 'done' : ''}" style="width:${hof.pct}%"></div></div>
      </div>
      ${st.achieved3C.length || st.progress3C.length ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin:3px 0">
        ${st.achieved3C.map((tc) => `<span class="badge b-coat-flaxen">👑達成:${escHtml(tc)}</span>`).join('')}
        ${st.progress3C.map((tc) => `<span class="badge b-purple">⏳${escHtml(tc)}</span>`).join('')}
      </div>` : ''}
      ${openPed ? renderPedigreeTreeHtml(pedTarget, APP, { showGen4: Boolean(SC.gen4Map[k]), treeId: k }) : ''}
      ${renderGanttTableHtml(h, idx, races)}
    </div>`;
  }).join('') || '<div class="card muted">目前 05 現役表無符合條件馬匹。</div>'}
  `;

  if (APP.pendingFocusActive) {
    const el = pane.querySelector('#scFocusedCard');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    APP.pendingFocusActive = '';
  }

  const doSaveAll = async () => {
    try {
      await gasCall('saveActive', { activeList: APP.activeHorses, expectedRev: APP.revisions.active });
      SC.dirty = false;
      APP.emit('active');
      toast('✅ 05 現役賽程已寫回試算表（通過樂觀鎖）');
    } catch (err) { toast('❌ ' + err.message, 5000); }
  };

  pane.querySelectorAll('[data-sa]').forEach((b) => b.addEventListener('click', () => { SC.filterAge = b.dataset.sa; renderSchedule(); }));
  pane.querySelector('#scYearF')?.addEventListener('change', (e) => { SC.filterYear = e.target.value; renderSchedule(); });
  pane.querySelector('#scSortSel')?.addEventListener('change', (e) => { SC.sortBy = e.target.value; renderSchedule(); });
  pane.querySelectorAll('[data-ta]').forEach((b) => b.addEventListener('click', () => { SC.tplAgeFilter = b.dataset.ta; renderSchedule(); }));
  pane.querySelector('#scTend')?.addEventListener('change', (e) => { SC.useTendency = e.target.checked; });
  pane.querySelector('#scG1Only')?.addEventListener('change', (e) => { SC.g1Only = e.target.checked; });
  pane.querySelector('#scShowRet')?.addEventListener('change', (e) => { SC.showRetired = e.target.checked; renderSchedule(); });
  pane.querySelector('#scHomeOnly')?.addEventListener('change', (e) => { SC.homebredOnly = e.target.checked; renderSchedule(); });
  pane.querySelector('#scToggle07')?.addEventListener('click', () => { SC.show07Gallery = !SC.show07Gallery; renderSchedule(); });
  pane.querySelector('#scToggleTrophy')?.addEventListener('click', () => { SC.showTrophyWall = !SC.showTrophyWall; renderSchedule(); });
  pane.querySelector('#scAddActive')?.addEventListener('click', () => openActiveHorseModal(null, -1));
  pane.querySelector('#scSaveBtn')?.addEventListener('click', doSaveAll);
  pane.querySelector('#scSyncAgeBtn')?.addEventListener('click', async () => { if (SC.dirty && !confirm('排程尚有未存草稿，同步現役將覆蓋未存排程，確定繼續？')) return; try { toast(`🔄 依 ${gy} 年同步現役...`); const r = await gasCall('syncActiveByYear', { gameYear: gy }); if (r.activeHorses) { APP.activeHorses = r.activeHorses; SC.dirty = false; } APP.emit('active'); toast(r.msg || '✅ 同步完成'); } catch (e) { toast('❌ ' + e.message); } });
  pane.querySelectorAll('.mark-btn').forEach((b) => b.addEventListener('click', async () => { const h = APP.activeHorses[Number(b.dataset.mki)]; if (!h) return; const m01 = getRanchRecord(h); await applyHorseMarkChange(m01 || h, b.dataset.mk, true); renderSchedule(); }));
  pane.querySelectorAll('.role-tag-sel').forEach((sel) => sel.addEventListener('change', async () => { const h = APP.activeHorses[Number(sel.dataset.rkey)]; if (!h) return; const m01 = getRanchRecord(h); await applyHorseRoleChange(m01 || h, sel.value); renderSchedule(); }));
  pane.querySelectorAll('.sc-wave-sel').forEach((sel) => sel.addEventListener('change', () => {
    const i = Number(sel.dataset.idx);
    if (!APP.activeHorses[i] || isRetiredActiveHorse(APP.activeHorses[i])) return;
    APP.activeHorses[i].role = sel.value;
    SC.dirty = true;
    renderSchedule();
    toast(`⚡ ${APP.activeHorses[i].nameJp} 排程波次設為「${sel.value}」（記得回寫 05 表）`, 1800);
  }));
  pane.querySelector('#scSaveBtnBanner')?.addEventListener('click', doSaveAll);

  pane.querySelector('#scResolveCol')?.addEventListener('click', () => {
    const r = resolveCollisionsKeepLocked(APP.activeHorses, races, { g1Only: SC.g1Only, useTendency: SC.useTendency }, APP);
    SC.dirty = true;
    renderSchedule();
    toast(r.afterCount === 0 ? `✅ 已保留所有鎖定排程，並重排消除全部 ${r.beforeCount} 場撞場！請點「💾 回寫 05 表」`
      : `⚠️ 已消除 ${r.beforeCount - r.afterCount} 場衝突，剩餘 ${r.afterCount} 場發生在兩匹「皆已鎖定」馬之間`);
  });

  pane.querySelector('#scSeatBtn')?.addEventListener('click', () => {
    const r = autoSeatZeroCollisionFleet(APP.activeHorses, races, APP.ps5Templates, APP);
    SC.dirty = true;
    renderSchedule();
    toast(`🚀 零撞場艦隊入座完成（對號入座 ${r.seated} 匹，已鎖定馬不動），滿意請點「💾 回寫 05 表」`);
  });

  pane.querySelector('#scAutoBtn')?.addEventListener('click', () => {
    autoScheduleFourWaves(APP.activeHorses, races, { g1Only: SC.g1Only, useTendency: SC.useTendency }, APP);
    SC.dirty = true;
    renderSchedule();
    toast('⚡ 已保留鎖定馬與釘選場次，完成其餘馬四波次重排！請記得回寫 05 表');
  });

  pane.querySelectorAll('.sc-lock-chk').forEach((chk) => chk.addEventListener('change', () => {
    const i = Number(chk.dataset.idx);
    APP.activeHorses[i].locked = chk.checked;
    SC.dirty = true;
    renderSchedule();
    toast(chk.checked ? `🔒 已鎖定 ${APP.activeHorses[i].nameJp} 排程（重排時絕不動）` : `🔓 已解鎖 ${APP.activeHorses[i].nameJp}`);
  }));

  // P0-6 防蒸發：若本地排程尚未回寫，切換廄舍國別時僅暫存更新本地 origin（絕不於 !SC.dirty && r.activeHorses 之外覆蓋未存排程）
  pane.querySelectorAll('.sc-reg-sel').forEach((sel) => sel.addEventListener('change', () => {
    const h = APP.activeHorses[Number(sel.dataset.idx)];
    if (!h) return;
    const reg = sel.value;
    stageRegionChange([{ nameJp: h.nameJp, birthYear: h.birthYear, origin: h.origin }], reg, APP);
    toast(`🌍 已暫存切換廄舍：${h.nameJp} → ${reg}（點下方確認更新）`, 1800);
  }));

  pane.querySelectorAll('.sc-ped').forEach((b) => b.addEventListener('click', () => { SC.expKey = SC.expKey === b.dataset.k ? '' : b.dataset.k; renderSchedule(); }));
  pane.querySelectorAll('.ped-toggle-g4').forEach((b) => b.addEventListener('click', () => { SC.gen4Map[b.dataset.tid] = !SC.gen4Map[b.dataset.tid]; renderSchedule(); }));
  pane.querySelectorAll('.sc-brick').forEach((b) => b.addEventListener('click', () => openBrickScheduleModal(Number(b.dataset.idx), renderSchedule)));
  pane.querySelectorAll('.sc-edit').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.idx); openActiveHorseModal(APP.activeHorses[i], i); }));
  pane.querySelectorAll('.sc-copy').forEach((b) => b.addEventListener('click', () => {
    const h = APP.activeHorses[Number(b.dataset.idx)];
    openRotationCopyModal(h, races);
  }));
  pane.querySelectorAll('.sc-retire').forEach((b) => b.addEventListener('click', async () => {
    const h = APP.activeHorses[Number(b.dataset.idx)];
    if (!confirm(`確定讓 ${h.nameJp} 退役並轉入 01 繁殖庫？（將保留原 01 表印記與任務）`)) return;
    try {
      const r = await gasCall('retireActive', { horse: h });
      if (r.ranch) APP.ranch = r.ranch;
      if (r.activeHorses) APP.activeHorses = r.activeHorses;
      SC.dirty = false;
      invalidateGraph(); APP.emit('all');
      toast(`🎓 ${h.nameJp} 已退役並轉入 01 繁殖庫`);
    } catch (err) { toast('❌ ' + err.message); }
  }));
  pane.querySelectorAll('.sc-del-r').forEach((el) => el.addEventListener('click', () => {
    const idx = Number(el.dataset.idx), nm = el.dataset.nm;
    APP.activeHorses[idx].schedule = (APP.activeHorses[idx].schedule || []).filter((s) => (typeof s === 'string' ? s : s.name) !== nm);
    SC.dirty = true;
    renderSchedule();
  }));
  pane.querySelectorAll('.sc-pin-r').forEach((el) => el.addEventListener('click', () => {
    const idx = Number(el.dataset.idx), nm = el.dataset.nm;
    APP.activeHorses[idx].schedule = (APP.activeHorses[idx].schedule || []).map((s) => {
      const o = typeof s === 'string' ? { name: s, absWeek: 0, pinned: false } : Object.assign({}, s);
      if (o.name === nm) o.pinned = !o.pinned;
      return o;
    });
    SC.dirty = true;
    renderSchedule();
  }));
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'time', 'lang', 'ranch', 'active', 'schedule', 'tab:schedule'].includes(reason)) renderSchedule();
});
