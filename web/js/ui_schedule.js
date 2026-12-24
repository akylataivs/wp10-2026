/**
 * WP10 2026 V5.1 — 分頁 4：🏆 19 槽零撞場現役排程＆52 週月尺甘特圖
 * 完整還原：掃盤儀表板、鍋底錯峰雷達、07套裝總覽、🚀零撞場艦隊入座、⚡四波次田忌、
 *           52週1-12月甘特圖、8格六角條、單馬三冠/實質G1/跨洲/賞金、🧱積木換場、📋複製PS5ローテ
 */

import { APP, gasCall, toast } from './api.js';
import { escHtml, normKey, parseCoatInfo, renderCoatBadgesHtml, renderHexStripHtml } from './engine_graph.js';
import {
  autoScheduleFourWaves, autoSeatZeroCollisionFleet, buildGantt52Weeks,
  calcHorseScheduleStats, calcPotBottomStaggeredRetire, calcFleetDashboardStats,
  buildPs5RotationCopyText
} from './engine_schedule.js';
import { openBrickScheduleModal, openActiveHorseModal } from './ui_schedule_modal.js';

const SC = {
  filterAge: 'ALL',
  showRetired: false,
  useTendency: true,
  g1Only: true,
  show07Gallery: false,
  tplAgeFilter: 'ALL'
};

function getCoatForActive(h) {
  const m = (APP.ranch || []).find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
  return m ? (m.coat || '') : '';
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
  const races = APP.races || [];
  const dash = calcFleetDashboardStats(APP);
  const pot = calcPotBottomStaggeredRetire(APP.activeHorses || [], races, APP);

  const list = (APP.activeHorses || []).map((h, i) => ({ h, idx: i })).filter(({ h }) => {
    if (!SC.showRetired && String(h.role || '').includes('已退役')) return false;
    if (SC.filterAge === '4+') return Number(h.age) >= 4;
    if (SC.filterAge !== 'ALL') return Number(h.age) === Number(SC.filterAge);
    return true;
  });

  const tplsFiltered = (APP.ps5Templates || []).filter((t) => {
    if (SC.tplAgeFilter === 'ALL') return true;
    if (SC.tplAgeFilter === '4+') return t.age.includes('4');
    return t.age.startsWith(SC.tplAgeFilter);
  });

  pane.innerHTML = `
    <div class="card">
      <div class="card-hd">
        <div class="card-title">📊 19 槽參數化艦隊掃盤儀表板（07表 ${APP.ps5Templates.length} 套・現役 ${dash.activeCount} 匹）</div>
        <div class="ctl-row" style="margin:0">
          <button class="btn sm primary" id="scSeatBtn">🚀 零撞場艦隊自動入座(07表)</button>
          <button class="btn sm warn" id="scAutoBtn">⚡ 四波次田忌補滿</button>
          <button class="btn sm" id="scAddActive">➕ 手動新增現役馬</button>
          <button class="btn sm success" id="scSaveBtn">💾 回寫 05 表(樂觀鎖)</button>
        </div>
      </div>
      <div class="grid-4" style="margin-bottom:8px">
        <div class="prog-box"><div class="muted">07艦隊 G1 覆蓋率</div><div style="font-size:17px;font-weight:800;color:var(--accent)">${dash.tplCoveredCount}/${dash.g1Total} (${dash.tplCoveragePct}%)</div></div>
        <div class="prog-box"><div class="muted">05實排不重複賽數</div><div style="font-size:17px;font-weight:800;color:var(--green)">${dash.liveCoveredCount} <span class="muted" style="font-size:11px">場</span></div></div>
        <div class="prog-box"><div class="muted">已組 +4 官方三冠</div><div style="font-size:17px;font-weight:800;color:var(--gold)">${dash.total3C} <span class="muted" style="font-size:11px">座</span></div></div>
        <div class="prog-box"><div class="muted">本季預估總賞金</div><div style="font-size:17px;font-weight:800;color:var(--orange)">${dash.totalPrizeYi} <span class="muted" style="font-size:11px">億</span></div></div>
      </div>
      <div class="grid-3" style="margin-bottom:8px">
        ${[['JP','🇯🇵 JP'],['EU','🇪🇺 EU'],['US','🇺🇸 US']].map(([k, lbl]) => {
          const c = dash.regG1[k], pct = Math.min(100, Math.round((c / dash.targetG1) * 100));
          return `<div class="prog-box"><div style="display:flex;justify-content:space-between;font-size:11.5px"><span>始祖 ${lbl} G1</span><span class="badge ${c>=dash.targetG1?'b-ok':'b-warn'}">${c}/${dash.targetG1}</span></div><div class="prog-track"><div class="prog-fill ${c>=dash.targetG1?'done':''}" style="width:${pct}%"></div></div></div>`;
        }).join('')}
      </div>
      ${pot.soleRetire ? `<div class="prog-box" style="border-color:var(--gold);margin-bottom:8px;font-size:12px">
        💎 <strong>鍋底錯峰退役雷達（已贏＋本季排程實質G1）：</strong>
        <span class="badge b-ok">👑 今年唯一退役搶雙因子：${escHtml(pot.soleRetire.horse.nameJp)} (${pot.soleRetire.prevG1}+${pot.soleRetire.schedEffG1}=${pot.soleRetire.totalEffG1}勝)</span>
        ${pot.deferList.length ? `｜⏳ 延退避讓：${pot.deferList.map((d) => `${escHtml(d.horse.nameJp)}(${d.totalEffG1}勝)`).join('、')}` : ''}
      </div>` : ''}
      <div class="ctl-row" style="margin-bottom:0">
        ${[['ALL','全齡'],['2','2歲'],['3','3歲'],['4+','4歲+']].map(([k,l])=>`<button class="chip ${SC.filterAge===k?'active':''}" data-sa="${k}">${l}</button>`).join('')}
        <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="scTend" ${SC.useTendency?'checked':''} style="width:auto">賽道傾向加權(瞬/持/消)</label>
        <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="scG1Only" ${SC.g1Only?'checked':''} style="width:auto">嚴格只排G1/Jpn1</label>
        <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="scShowRet" ${SC.showRetired?'checked':''} style="width:auto">顯示已退役</label>
        <button class="btn sm" id="scToggle07">📚 ${SC.show07Gallery ? '收合' : '展開'} 07 艦隊套裝總覽 (${APP.ps5Templates.length})</button>
      </div>
    </div>

    ${SC.show07Gallery ? `<div class="card">
      <div class="card-hd">
        <div class="card-title">📚 07_PS5套裝範本庫總覽</div>
        <div class="chip-bar" style="margin:0">${[['ALL','全部'],['2','2歲'],['3','3歲'],['4+','古馬4+']].map(([k,l])=>`<button class="chip ${SC.tplAgeFilter===k?'active':''}" data-ta="${k}">${l}</button>`).join('')}</div>
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>編號</th><th>範本名稱</th><th>齡/性/場</th><th>區域</th><th>適用定位</th><th>賽事數＆清單</th></tr></thead>
        <tbody>${tplsFiltered.map((t) => `<tr>
          <td><strong>${escHtml(t.id)}</strong></td>
          <td>${escHtml(t.name)}</td>
          <td>${escHtml(t.age)}歲/${escHtml(t.sex)}/${escHtml(t.track)}</td>
          <td><span class="badge b-sp">${escHtml(t.region)}</span></td>
          <td>${escHtml(t.role)}</td>
          <td style="font-size:11px"><strong>${t.races.length}場</strong>：${escHtml(t.races.join(' → '))}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>` : ''}

    ${list.map(({ h, idx }) => {
      const st = calcHorseScheduleStats(h, races);
      const coatStr = getCoatForActive(h);
      const ci = parseCoatInfo(coatStr, APP);
      return `<div class="card">
        <div class="card-hd" style="margin-bottom:4px">
          <div>
            <strong style="font-size:15px">${escHtml(h.nameJp)}</strong>
            <span class="badge b-sp">${h.age}歲${h.sex}</span>
            <span class="badge ${String(h.role||'').includes('異質')?'b-warn':'b-ok'}">${escHtml(h.role)}</span>
            <span class="badge" style="background:#1e293b">${escHtml(h.origin)}｜${h.minDist}-${h.maxDist}m｜芝${h.turf} ダ${h.dirt}｜${escHtml(h.growth)}</span>
            ${h.templateId ? `<span class="badge b-purple">範本:${escHtml(h.templateId)}</span>` : ''}
            ${ci.isRare ? `${renderCoatBadgesHtml(coatStr, false, APP)} <span class="badge b-coat-flashy">🌈熱潮主力</span>` : ''}
            ${h.locked ? '<span class="badge b-warn">🔒鎖定</span>' : ''}
            ${h.age === 2 && !h.debut2yoApproved ? '<span class="badge b-danger">⛔2歲未核准出道</span>' : ''}
          </div>
          <div style="display:flex;gap:4px;flex-wrap:wrap">
            <button class="btn sm primary sc-brick" data-idx="${idx}">🧱積木/換場</button>
            <button class="btn sm sc-copy" data-idx="${idx}">📋複製ローテ</button>
            <button class="btn sm sc-edit" data-idx="${idx}">✏️六角</button>
            ${!String(h.role||'').includes('已退役') ? `<button class="btn sm warn sc-retire" data-idx="${idx}">🎓退役轉01</button>` : ''}
          </div>
        </div>
        ${renderHexStripHtml(h)}
        <div style="display:flex;flex-wrap:wrap;gap:5px;margin:4px 0;font-size:11.5px">
          <span class="badge b-ok">共 ${st.count} 戰（G1:${st.g1} / Jpn1:${st.jpn1} → 實質 ${st.effG1} 勝）</span>
          <span class="badge b-sp">跨 ${st.regions.length} 洲 (${st.regions.join('/') || '-'})</span>
          <span class="badge b-warn">預估 ${st.totalPrizeYi} 億</span>
          ${st.achieved3C.map((tc) => `<span class="badge b-coat-flaxen">👑達成:${escHtml(tc)}</span>`).join('')}
          ${st.progress3C.map((tc) => `<span class="badge b-purple">⏳${escHtml(tc)}</span>`).join('')}
        </div>
        ${renderGanttTableHtml(h, idx, races)}
      </div>`;
    }).join('') || '<div class="card muted">目前 05 現役表無符合條件馬匹。</div>'}
  `;

  pane.querySelectorAll('[data-sa]').forEach((b) => b.addEventListener('click', () => { SC.filterAge = b.dataset.sa; renderSchedule(); }));
  pane.querySelectorAll('[data-ta]').forEach((b) => b.addEventListener('click', () => { SC.tplAgeFilter = b.dataset.ta; renderSchedule(); }));
  pane.querySelector('#scTend')?.addEventListener('change', (e) => { SC.useTendency = e.target.checked; });
  pane.querySelector('#scG1Only')?.addEventListener('change', (e) => { SC.g1Only = e.target.checked; });
  pane.querySelector('#scShowRet')?.addEventListener('change', (e) => { SC.showRetired = e.target.checked; renderSchedule(); });
  pane.querySelector('#scToggle07')?.addEventListener('click', () => { SC.show07Gallery = !SC.show07Gallery; renderSchedule(); });
  pane.querySelector('#scAddActive')?.addEventListener('click', () => openActiveHorseModal(null, -1));

  pane.querySelector('#scSeatBtn')?.addEventListener('click', () => {
    const r = autoSeatZeroCollisionFleet(APP.activeHorses, races, APP.ps5Templates, APP);
    renderSchedule();
    toast(`🚀 零撞場艦隊入座完成（已對號入座 ${r.seated} 匹），滿意請點「💾 回寫 05 表」`);
  });
  pane.querySelector('#scAutoBtn')?.addEventListener('click', () => {
    autoScheduleFourWaves(APP.activeHorses, races, { g1Only: SC.g1Only, useTendency: SC.useTendency }, APP);
    renderSchedule();
    toast('⚡ 四波次田忌零撞場排程完成！滿意請點「💾 回寫 05 表」');
  });
  pane.querySelector('#scSaveBtn')?.addEventListener('click', async () => {
    try {
      await gasCall('saveActive', { activeList: APP.activeHorses, expectedRev: APP.revisions.active });
      APP.emit('active');
      toast('✅ 05 現役賽程已寫回試算表（通過 Revision 樂觀鎖）');
    } catch (err) { toast('❌ ' + err.message, 5000); }
  });

  pane.querySelectorAll('.sc-brick').forEach((b) => b.addEventListener('click', () => openBrickScheduleModal(Number(b.dataset.idx), renderSchedule)));
  pane.querySelectorAll('.sc-edit').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.idx); openActiveHorseModal(APP.activeHorses[i], i); }));
  pane.querySelectorAll('.sc-copy').forEach((b) => b.addEventListener('click', async () => {
    const h = APP.activeHorses[Number(b.dataset.idx)];
    await navigator.clipboard.writeText(buildPs5RotationCopyText(h, races, APP)).catch(() => {});
    toast(`📋 已複製 ${h.nameJp} 的 PS5 ローテーション純文字登錄表！`);
  }));
  pane.querySelectorAll('.sc-retire').forEach((b) => b.addEventListener('click', async () => {
    const h = APP.activeHorses[Number(b.dataset.idx)];
    if (!confirm(`確定讓 ${h.nameJp} 退役並轉入 01 繁殖庫？`)) return;
    try {
      const r = await gasCall('retireActive', { horse: h });
      if (r.ranch) APP.ranch = r.ranch;
      if (r.activeHorses) APP.activeHorses = r.activeHorses;
      APP.emit('all');
      toast(`🎓 ${h.nameJp} 已退役並轉入 01 繁殖庫`);
    } catch (err) { toast('❌ ' + err.message); }
  }));
  pane.querySelectorAll('.sc-del-r').forEach((el) => el.addEventListener('click', () => {
    const idx = Number(el.dataset.idx), nm = el.dataset.nm;
    APP.activeHorses[idx].schedule = (APP.activeHorses[idx].schedule || []).filter((s) => (typeof s === 'string' ? s : s.name) !== nm);
    renderSchedule();
  }));
  pane.querySelectorAll('.sc-pin-r').forEach((el) => el.addEventListener('click', () => {
    const idx = Number(el.dataset.idx), nm = el.dataset.nm;
    APP.activeHorses[idx].schedule = (APP.activeHorses[idx].schedule || []).map((s) => {
      const o = typeof s === 'string' ? { name: s, absWeek: 0, pinned: false } : Object.assign({}, s);
      if (o.name === nm) o.pinned = !o.pinned;
      return o;
    });
    renderSchedule();
  }));
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'active', 'tab:schedule'].includes(reason)) renderSchedule();
});
