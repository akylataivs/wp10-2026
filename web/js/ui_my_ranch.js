/**
 * WP10 2026 V5.3 — 獨立第一級分頁：🏡 我的牧場
 * V5.3 升級：
 * 1. 「🏇 現役馬」補齊 🧬 血統展開按鈕（3/4 代 PS5 血統樹）
 * 2. 「🐴 繁殖母馬」新增批量勾選移區工具列（單次 batchUpdateRegion 一鍵批次移至 JP/US/EU，秒解 JP 37/25 爆格）
 * 3. P0-8 買入連動全域「Edit流 / 原味不改流」開關，非魔改完整帶入主庫原 SP/七角
 * 4. 修正 Windows 旗幟重複字元（JP JP → JP / US / EU）
 */

import { APP, gasCall, toast, switchTab } from './api.js';
import {
  escHtml, normKey, ALL_10_COATS, getRareCoatCatalog, parseCoatInfo, renderCoatBadgesHtml,
  compareGojuon, formatHorseNameHtml, formatHorseName, renderUmaBadgeHtml,
  renderAceAndGenBadgesHtml, isAceHorse, toggleAceTagInNote, renderHexStripHtml, renderPedigreeTreeHtml,
  calcBroodmareCapacityForecast, classifyMasterSource, buildGraphIndex, invalidateGraph,
  buildMasterHexPayload, renderTraitTransitionHtml
} from './engine_graph.js';
import { calcBreedingV51 } from './engine_breeding.js';
import { calcHorseScheduleStats, calcHallOfFameProgress } from './engine_schedule.js';
import { openRanchModal, openNamingModal, openFoalModal } from './ui_ranch_modal.js';
import { openBrickScheduleModal, openActiveHorseModal } from './ui_schedule_modal.js';

const MR = { cat: 'stallions', region: 'ALL', birthYear: 'ALL', coat: 'ALL', sort: 'gojuon', q: '', expKey: '', gen4Map: {}, revMatchKey: '', batchKeys: new Set(), batchTargetReg: 'US' };
let _shellMounted = false;

function regSelectHtml(nameJp, birthYear, curReg) {
  const r = (curReg === 'US' || curReg === 'EU') ? curReg : 'JP';
  return `<select class="reg-sel mr-reg-sel" data-nm="${escHtml(nameJp)}" data-yr="${birthYear}" title="切換日歐美區域（同步01與05）">
    <option value="JP" ${r==='JP'?'selected':''}>JP</option>
    <option value="US" ${r==='US'?'selected':''}>US</option>
    <option value="EU" ${r==='EU'?'selected':''}>EU</option>
  </select>`;
}

function mountMyRanchShell(pane) {
  pane.innerHTML = `
    <div id="mrCapBox"></div>
    <div class="chip-bar" id="mrCatTabs"></div>
    <div class="card" style="padding:8px 10px">
      <div class="ctl-row" style="margin:0">
        <input type="search" id="mrSearchInput" name="wp10_ranch_q" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${escHtml(MR.q)}" placeholder="搜尋日/英文馬名、父/母、備註..." style="flex:1;min-width:150px">
        <select id="mrRegFilter" style="width:auto">
          <option value="ALL">全區</option><option value="JP">JP</option><option value="US">US</option><option value="EU">EU</option>
        </select>
        <select id="mrYearFilter" style="width:auto"><option value="ALL">全生年</option></select>
        <select id="mrCoatFilter" style="width:auto"></select>
        <select id="mrSortSel" style="width:auto">
          <option value="gojuon">PS5五十音</option><option value="year_desc">📅生年新→舊</option><option value="year_asc">📅生年舊→新</option><option value="kodashi">💎仔出高→低</option>
        </select>
        <button class="btn sm primary" id="mrAddBtn">➕ 新增馬匹</button>
      </div>
    </div>
    <div id="mrBatchBar"></div>
    <div id="mrListBox"></div>
  `;
  let composing = false, timer = null;
  const inp = pane.querySelector('#mrSearchInput');
  inp.addEventListener('compositionstart', () => { composing = true; });
  inp.addEventListener('compositionend', () => { composing = false; MR.q = inp.value; renderMyRanchList(); });
  inp.addEventListener('input', () => { if (composing) return; clearTimeout(timer); timer = setTimeout(() => { MR.q = inp.value; renderMyRanchList(); }, 180); });
  pane.querySelector('#mrRegFilter').addEventListener('change', (e) => { MR.region = e.target.value; renderMyRanchList(); });
  pane.querySelector('#mrYearFilter').addEventListener('change', (e) => { MR.birthYear = e.target.value; renderMyRanchList(); });
  pane.querySelector('#mrCoatFilter').addEventListener('change', (e) => { MR.coat = e.target.value; renderMyRanchList(); });
  pane.querySelector('#mrSortSel').addEventListener('change', (e) => { MR.sort = e.target.value; renderMyRanchList(); });
  pane.querySelector('#mrAddBtn').addEventListener('click', () => {
    if (MR.cat === 'active') openActiveHorseModal(null, -1);
    else if (MR.cat === 'foals') openFoalModal(null);
    else openRanchModal(null, -1);
  });
  _shellMounted = true;
}

function matchSearch(h, q) {
  if (!q) return true;
  const low = q.toLowerCase();
  const fmt = formatHorseName(h, {}, APP);
  return [h.nameJp, fmt.meta.en, h.sireRaw, h.damRaw, h.note, h.femaleFamily].some((x) => String(x || '').toLowerCase().includes(low));
}

function renderMyRanchList() {
  const pane = document.getElementById('pane-myranch');
  if (!pane) return;
  const cap = calcBroodmareCapacityForecast(APP);
  const rareCat = getRareCoatCatalog(APP);
  const ranch = APP.ranch || [];
  const actives = (APP.activeHorses || []).map((h, i) => ({ h, idx: i })).filter(({ h }) => !String(h.role || '').includes('已退役'));

  const stallions = ranch.map((h, i) => ({ h, idx: i })).filter(({ h }) => h.sex === '牡' && h.ranchStatus === '在籍中');
  const mares = ranch.map((h, i) => ({ h, idx: i })).filter(({ h }) => h.sex === '牝' && h.ranchStatus === '在籍中');
  const foals01 = ranch.map((h, i) => ({ h, idx: i })).filter(({ h }) => h.ranchStatus === '幼駒');
  const foals09 = APP.foals || [];
  const wishes = ranch.map((h, i) => ({ h, idx: i })).filter(({ h }) => ['待買清單', '🌟未來副系種馬'].includes(h.ranchStatus));
  const archived = ranch.map((h, i) => ({ h, idx: i })).filter(({ h }) => ['舊檔封存', '已退役售出'].includes(h.ranchStatus));

  const capBar = (reg) => {
    const u = cap.used[reg], c = cap.caps[reg], own = cap.ownLine[reg], fc = cap.forecast[reg];
    const pct = Math.min(100, Math.round((u / Math.max(1, c)) * 100));
    return `<div class="prog-box">
      <div style="display:flex;justify-content:space-between;font-size:11.5px"><strong>${reg} 繁殖母馬</strong><span class="badge ${u>=c?'b-danger':u>=c-3?'b-warn':'b-ok'}">${u} / ${c} 格</span></div>
      <div class="prog-track"><div class="prog-fill ${u>=c?'warn':''}" style="width:${pct}%"></div></div>
      <div class="muted" style="font-size:10.5px;margin-top:3px">自家直女:${own}｜3年預計空缺: ${cap.years[0]}年+${fc[0]} / ${cap.years[1]}年+${fc[1]} / ${cap.years[2]}年+${fc[2]}</div>
    </div>`;
  };
  pane.querySelector('#mrCapBox').innerHTML = `<div class="card" style="padding:9px 10px">
    <div class="card-hd" style="margin-bottom:6px"><div class="card-title">🏡 我的牧場總覽（繁殖合計 ${cap.totalUsed}/${cap.totalCap} 格・在籍種馬 ${stallions.length} 匹）</div></div>
    <div class="grid-3">${capBar('JP')}${capBar('US')}${capBar('EU')}</div>
  </div>`;

  pane.querySelector('#mrCatTabs').innerHTML = [
    ['stallions', `🐎 種牡馬 (${stallions.length})`], ['mares', `🐴 繁殖母馬 (${mares.length})`],
    ['active', `🏇 現役馬 (${actives.length})`], ['foals', `🍼 幼駒/小馬 (${foals01.length}+${foals09.length})`],
    ['wish', `🛒 待買 (${wishes.length})`], ['archived', `📦 封存 (${archived.length})`]
  ].map(([k, l]) => `<button class="chip ${MR.cat===k?'active':''}" data-cat="${k}">${l}</button>`).join('');
  pane.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { MR.cat = b.dataset.cat; MR.birthYear = 'ALL'; MR.batchKeys.clear(); renderMyRanchList(); }));

  const curCatHorses = MR.cat === 'active' ? actives.map((x) => x.h)
    : MR.cat === 'foals' ? [...foals01.map((x) => x.h), ...foals09]
    : (MR.cat === 'stallions' ? stallions : MR.cat === 'mares' ? mares : MR.cat === 'wish' ? wishes : archived).map((x) => x.h);
  const yrOpts = [...new Set(curCatHorses.map((x) => Number(x.birthYear || 0)).filter((y) => y > 1800))].sort((a, b) => b - a);
  if (MR.birthYear !== 'ALL' && !yrOpts.includes(Number(MR.birthYear))) MR.birthYear = 'ALL';
  const ySel = pane.querySelector('#mrYearFilter');
  ySel.innerHTML = `<option value="ALL">全生年</option>${yrOpts.map((y) => `<option value="${y}">${y}年</option>`).join('')}`;
  ySel.value = String(MR.birthYear);

  const cSel = pane.querySelector('#mrCoatFilter');
  cSel.innerHTML = `<option value="ALL">全毛色</option><option value="ANY_RARE">✨4大稀有</option><option value="DARK_SHIPPU">🌪️真疾風黑毛組</option>${rareCat.map((c) => `<option value="${c.key}">${c.label}</option>`).join('')}<optgroup label="指定10色">${ALL_10_COATS.map((c) => `<option value="EXACT:${c}">${c}</option>`).join('')}</optgroup>`;
  cSel.value = MR.coat;
  pane.querySelector('#mrRegFilter').value = MR.region;
  pane.querySelector('#mrSortSel').value = MR.sort;

  const batchBar = pane.querySelector('#mrBatchBar');
  const box = pane.querySelector('#mrListBox');
  const q = MR.q.trim();
  const filterItem = (h, regField = 'region') => {
    const r = h[regField] || 'JP';
    if (MR.region !== 'ALL' && r !== MR.region) return false;
    if (MR.birthYear !== 'ALL' && Number(h.birthYear || 0) !== Number(MR.birthYear)) return false;
    if (MR.coat !== 'ALL') {
      const ci = parseCoatInfo(h.coat, APP, h);
      if (MR.coat === 'ANY_RARE' && !ci.isRare) return false;
      else if (MR.coat === 'DARK_SHIPPU' && !ci.isDarkShippu) return false;
      else if (MR.coat.startsWith('EXACT:') && ci.baseCoat !== MR.coat.slice(6)) return false;
      else if (MR.coat !== 'ANY_RARE' && MR.coat !== 'DARK_SHIPPU' && !MR.coat.startsWith('EXACT:') && !ci.hits.some((x) => x.key === MR.coat)) return false;
    }
    return matchSearch(h, q);
  };
  const sortByRule = (aObj, bObj) => {
    const aN = aObj.nameJp || aObj.foalName || '', bN = bObj.nameJp || bObj.foalName || '';
    if (MR.sort === 'year_desc') return ((Number(bObj.birthYear) || 0) - (Number(aObj.birthYear) || 0)) || compareGojuon(aN, bN);
    if (MR.sort === 'year_asc') return ((Number(aObj.birthYear) || 0) - (Number(bObj.birthYear) || 0)) || compareGojuon(aN, bN);
    if (MR.sort === 'kodashi') return ((Number(bObj.subOutput) || 0) - (Number(aObj.subOutput) || 0)) || compareGojuon(aN, bN);
    return compareGojuon(aN, bN);
  };
  const sortItems = (arr) => arr.sort((a, b) => sortByRule(a.h, b.h));

  const g = buildGraphIndex(APP);
  const ownedSiresAll = stallions.map((x) => x.h);
  const buildRevBox = (damObj, reg) => {
    const ranked = ownedSiresAll.filter((s) => (s.region || 'JP') === (reg || 'JP'))
      .map((s) => ({ s, res: calcBreedingV51(s, damObj, { preset: APP.preset }, APP) }))
      .sort((a, b) => b.res.explosion - a.res.explosion);
    return `<div class="prog-box" style="margin-top:6px"><div style="font-size:11.5px;font-weight:700;margin-bottom:4px">💞 同區 (${reg||'JP'}) 種馬反向排行：</div>${ranked.length ? ranked.map(({ s, res }) => `<div style="display:flex;justify-content:space-between;font-size:11.5px;padding:3px 0;border-bottom:1px solid rgba(39,53,79,0.5)"><span><strong>${escHtml(formatHorseName(s, { owned: true }, APP).primary)}</strong> ${renderAceAndGenBadgesHtml(s, APP)}</span><span>${res.forbidden ? '<span class="badge b-danger">⛔不可</span>' : `<strong style="color:var(--gold)">爆發 ${res.explosion}</strong> <span class="muted">(綜:${res.compositeScore})</span>`}</span></div>`).join('') : '<div class="muted" style="font-size:11px">該區無在籍種馬。</div>'}</div>`;
  };

  if (MR.cat === 'active') {
    batchBar.innerHTML = '';
    const list = sortItems(actives.filter(({ h }) => {
      const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
      return filterItem(Object.assign({ coat: m01 ? m01.coat : '', damRaw: m01 ? m01.damRaw : '' }, h), 'origin');
    }));
    box.innerHTML = `<div class="horse-card-list">${list.map(({ h, idx }) => {
      const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
      const k = `act_${idx}`, open = MR.expKey === k;
      const st = calcHorseScheduleStats(h, APP.races || []);
      const hof = calcHallOfFameProgress(h, APP.races || []);
      const ace = isAceHorse(h) || isAceHorse(m01);
      const sireDisp = formatHorseName(h.sireRaw || (m01 ? m01.sireRaw : '') || '-', {}, APP).primary;
      const damDisp = m01 && m01.damRaw ? formatHorseName(m01.damRaw, {}, APP).primary : '-';
      const pedTarget = m01
        ? Object.assign({}, m01, { sireRaw: m01.sireRaw || h.sireRaw || '' })
        : h;
      return `<div class="horse-card ${ace?'ace-card':''}">
        <div class="hc-top">
          <div><strong>${formatHorseNameHtml(h, { owned: true, withTts: true }, APP)}</strong> ${renderAceAndGenBadgesHtml(m01 || h, APP)} ${renderUmaBadgeHtml(h)}<div class="parent-sub">父:${escHtml(sireDisp)} × 母:${escHtml(damDisp)}</div></div>
          <div style="display:flex;align-items:center;gap:4px">${regSelectHtml(h.nameJp, h.birthYear, h.origin)}<span class="badge b-sp">${h.age}歲${h.sex}</span></div>
        </div>
        <div class="hc-meta">
          <span class="badge b-ok">${escHtml(h.role)}</span>
          ${h.sex === '牡' ? renderTraitTransitionHtml(pedTarget, APP) : ''}
          <span class="badge" style="background:#1e293b">${h.minDist}-${h.maxDist}m｜芝${h.turf} ダ${h.dirt}｜${escHtml(h.growth)}</span>
          ${m01 ? renderCoatBadgesHtml(m01.coat, true, APP, m01) : ''}
          <span class="badge ${hof.ready?'b-ace':'b-warn'}">${hof.totalEffG1}/8勝 (${hof.ready?'達標':'差'+hof.remaining})</span>
        </div>
        ${renderHexStripHtml(h)}
        <div class="hc-actions">
          <button class="btn sm ${String(h.note||'').includes('[👑主力]')||(m01&&String(m01.note||'').includes('[👑主力]'))?'gold':''} mr-ace-act" data-idx="${idx}">${String(h.note||'').includes('[👑主力]')||(m01&&String(m01.note||'').includes('[👑主力]'))?'👑 取消主力':'👑 設為主力'}</button>
          ${h.sex === '牡' ? `<button class="btn sm primary mr-prev-act" data-idx="${idx}">🧬 預演選妃</button>` : ''}
          <button class="btn sm primary mr-go-sched" data-nm="${escHtml(h.nameJp)}">🏆 甘特 (${st.count}戰)</button>
          <button class="btn sm mr-brick" data-idx="${idx}">🧱 積木</button>
          <button class="btn sm mr-exp" data-k="${k}">${open?'▲收合':'🧬 血統'}</button>
          <button class="btn sm mr-edit-act" data-idx="${idx}">✏️ 六角</button>
          <button class="btn sm mr-rename-act" data-idx="${idx}">🏷️ 改名</button>
          <button class="btn sm warn mr-retire" data-idx="${idx}">🎓 退役</button>
          <button class="btn sm danger mr-del-act" data-idx="${idx}">🗑️ 刪</button>
        </div>
        ${open ? renderPedigreeTreeHtml(pedTarget, APP, { showGen4: Boolean(MR.gen4Map[k]), treeId: k }) : ''}
      </div>`;
    }).join('') || '<div class="card muted">目前無符合條件之現役馬。</div>'}</div>`;

    box.querySelectorAll('.mr-ace-act').forEach((b) => b.addEventListener('click', async () => {
      const h = APP.activeHorses[Number(b.dataset.idx)]; if (!h) return;
      const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
      const curTag = String(h.note || '').includes('[👑主力]') || Boolean(m01 && String(m01.note || '').includes('[👑主力]'));
      const nextAce = !curTag;
      const next05Note = toggleAceTagInNote(h.note, nextAce);
      try {
        const r = await gasCall('upsertActiveHorse', {
          horse: { nameJp: h.nameJp, birthYear: h.birthYear, note: next05Note, _noteOnly: true, _aceEnable: nextAce },
          originalKey: { nameJp: h.nameJp, birthYear: h.birthYear }, syncToRanch: true
        });
        if (APP.scheduleDirty) h.note = next05Note;
        else if (r.activeHorses) APP.activeHorses = r.activeHorses;
        if (r.ranch) APP.ranch = r.ranch;
        invalidateGraph(); APP.emit('all');
        toast(nextAce ? `👑 ${h.nameJp} 已設為主力（不影響排程草稿）` : `已取消 ${h.nameJp} 主力標記`);
      } catch (e) { toast('❌ ' + e.message); }
    }));
    box.querySelectorAll('.mr-prev-act').forEach((b) => b.addEventListener('click', () => {
      const h = APP.activeHorses[Number(b.dataset.idx)]; if (!h) return;
      const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
      APP.previewSire = m01 || Object.assign({ region: h.origin || 'JP', ranchStatus: '現役中' }, h);
      APP.pendingBreedSire = '__PREVIEW__'; switchTab('ranch'); toast(`🧬 已送 ${h.nameJp} 進選妃預演`);
    }));
    box.querySelectorAll('.mr-go-sched').forEach((b) => b.addEventListener('click', () => { APP.pendingFocusActive = b.dataset.nm; switchTab('schedule'); }));
    box.querySelectorAll('.mr-brick').forEach((b) => b.addEventListener('click', () => openBrickScheduleModal(Number(b.dataset.idx), renderMyRanchList)));
    box.querySelectorAll('.mr-edit-act').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.idx); openActiveHorseModal(APP.activeHorses[i], i); }));
    box.querySelectorAll('.mr-rename-act').forEach((b) => b.addEventListener('click', () => {
      const a = APP.activeHorses[Number(b.dataset.idx)];
      const m01 = ranch.find((r) => normKey(r.nameJp) === normKey(a.nameJp) && Number(r.birthYear) === Number(a.birthYear));
      openNamingModal(m01 || Object.assign({ region: a.origin }, a), { defaultPromote: false });
    }));
    box.querySelectorAll('.mr-retire').forEach((b) => b.addEventListener('click', async () => {
      const h = APP.activeHorses[Number(b.dataset.idx)];
      if (!confirm(`確定讓 ${h.nameJp} 退役並轉入 01 繁殖庫？（將保留原 01 表備註與主力標記）`)) return;
      try { const r = await gasCall('retireActive', { horse: h }); if (r.ranch) APP.ranch = r.ranch; if (r.activeHorses) APP.activeHorses = r.activeHorses; invalidateGraph(); APP.emit('all'); toast(`🎓 ${h.nameJp} 已退役轉 01`); } catch (e) { toast('❌ ' + e.message); }
    }));
    box.querySelectorAll('.mr-del-act').forEach((b) => b.addEventListener('click', async () => {
      const h = APP.activeHorses[Number(b.dataset.idx)];
      if (!confirm(`確定從 05 現役表刪除 ${h.nameJp}？（保留 01 表紀錄）`)) return;
      try { const r = await gasCall('deleteActiveHorse', { nameJp: h.nameJp, birthYear: h.birthYear, alsoDeleteRanch: false }); if (r.activeHorses) APP.activeHorses = r.activeHorses; APP.emit('active'); toast(`🗑️ 已自 05 表移除 ${h.nameJp}`); } catch (e) { toast('❌ ' + e.message); }
    }));
  } else if (MR.cat === 'foals') {
    batchBar.innerHTML = '';

    const f01 = sortItems(foals01.filter(({ h }) => filterItem(h)));
    const f09 = foals09.filter((f) => {
      if (MR.birthYear !== 'ALL' && Number(f.birthYear || 0) !== Number(MR.birthYear)) return false;
      return !q || [f.foalName, f.sireRaw, f.damRaw, f.note].some((x) => String(x || '').toLowerCase().includes(q.toLowerCase()));
    }).sort(sortByRule);

    box.innerHTML = `
      <div class="card-hd"><strong style="font-size:13px">🍼 01 表自家幼駒 (${f01.length} 匹・2歲點「🏷️入廄命名」自動聯動轉現役)</strong></div>
      <div class="horse-card-list" style="margin-bottom:10px">${f01.map(({ h, idx }) => {
        const k = `f01_${idx}`, open = MR.expKey === k, revOpen = MR.revMatchKey === k, ace = isAceHorse(h);
        return `<div class="horse-card ${ace?'ace-card':''}">
          <div class="hc-top">
            <div><strong>${formatHorseNameHtml(h, { owned: true, withTts: true }, APP)}</strong> ${renderAceAndGenBadgesHtml(h, APP)} ${h.sex==='牡'?renderTraitTransitionHtml(h, APP):''} ${renderCoatBadgesHtml(h.coat, true, APP, h)}<div class="parent-sub">父:${escHtml(formatHorseName(h.sireRaw||'-',{},APP).primary)} × 母:${escHtml(formatHorseName(h.damRaw||'-',{},APP).primary)}</div></div>
            <div style="display:flex;gap:4px;align-items:center">${regSelectHtml(h.nameJp, h.birthYear, h.region)}<span class="badge b-sp">${h.birthYear} ${h.sex}</span></div>
          </div>
          ${h.spGrade ? renderHexStripHtml(h) : ''}
          ${h.note ? `<div class="muted" style="font-size:11px;margin-top:3px">${escHtml(h.note)}</div>` : ''}
          <div class="hc-actions">
            <button class="btn sm ${ace?'gold':''} mr-ace-01" data-idx="${idx}">${ace?'👑 取消主力':'👑 設為主力'}</button>
            ${h.sex === '牡' ? `<button class="btn sm primary mr-prev-f01" data-idx="${idx}">🧬 預演選妃</button>` : `<button class="btn sm primary mr-rev-foal" data-k="${k}">${revOpen?'▲收合試算':'💞 反向試算'}</button>`}
            <button class="btn sm gold mr-name-btn" data-idx="${idx}">🏷️ 入廄命名</button>
            <button class="btn sm mr-exp" data-k="${k}">${open?'▲收合':'🧬血統'}</button>
            <button class="btn sm mr-edit" data-idx="${idx}">✏️ 編輯</button>
          </div>
          ${revOpen && h.sex === '牝' ? buildRevBox(h, h.region) : ''}
          ${open ? renderPedigreeTreeHtml(h, APP, { showGen4: Boolean(MR.gen4Map[k]), treeId: k }) : ''}
        </div>`;
      }).join('') || '<div class="card muted">目前 01 表無幼駒。</div>'}</div>

      <div class="card-hd">
        <strong style="font-size:13px">🔮 09_幼駒觀察庫 / S/L 探查胎次 (${f09.length} 筆)</strong>
        <div style="display:flex;gap:5px"><button class="btn sm primary" id="mrAddFoal09">➕ 手動記幼駒</button><button class="btn sm danger" id="mrPurgeSL">🧹 清除SL捨棄列</button></div>
      </div>
      <div class="horse-card-list">${f09.map((f, fi) => {
        const fObj = { nameJp: f.foalName, birthYear: f.birthYear, sex: f.sex, sireRaw: f.sireRaw, damRaw: f.damRaw, note: f.note, coat: f.coat, region: f.region || 'JP' };
        const ace = isAceHorse(f), rk = `f09_${fi}`, revOpen = MR.revMatchKey === rk;
        return `<div class="horse-card ${ace?'ace-card':''}">
        <div class="hc-top">
          <div><strong>${formatHorseNameHtml(fObj, { owned: true, withTts: true }, APP)}</strong> ${ace?'<span class="badge b-ace">👑主力</span>':''} ${f.sex==='牡'?renderTraitTransitionHtml(fObj, APP):''} <span class="badge b-sp">${f.birthYear} ${f.sex}</span> ${renderCoatBadgesHtml(f.coat, true, APP, f)}<div class="parent-sub">父:${escHtml(formatHorseName(f.sireRaw||'-',{},APP).primary)} × 母:${escHtml(formatHorseName(f.damRaw||'-',{},APP).primary)}</div></div>
          <span class="badge ${String(f.status).includes('定案')?'b-ok':String(f.status).includes('捨棄')?'b-danger':'b-warn'}">${escHtml(f.status||'觀察')}</span>
        </div>
        <div class="muted" style="font-size:11.5px;margin-top:4px">評價：${escHtml(f.valuationText||'-')}｜印數：${escHtml(f.marksText||'-')} ${f.note ? '｜' + escHtml(f.note) : ''}</div>
        <div class="hc-actions">
          <button class="btn sm ${ace?'gold':''} mr-ace-09" data-fi="${fi}">${ace?'👑 取消主力':'👑 設為主力'}</button>
          ${f.sex === '牡' ? `<button class="btn sm primary mr-prev-f09" data-fi="${fi}">🧬 預演選妃</button>` : `<button class="btn sm primary mr-rev-foal" data-k="${rk}">${revOpen?'▲收合試算':'💞 反向試算'}</button>`}
          <button class="btn sm success mr-prom09" data-fi="${fi}">➕ 轉入01</button>
          <button class="btn sm mr-edit09" data-fi="${fi}">✏️ 編輯/刪除</button>
        </div>
        ${revOpen && f.sex === '牝' ? buildRevBox(fObj, fObj.region) : ''}
      </div>`;
      }).join('') || '<div class="card muted">09 幼駒觀察庫目前無紀錄。</div>'}</div>
    `;
    box.querySelector('#mrAddFoal09')?.addEventListener('click', () => openFoalModal(null));
    box.querySelector('#mrPurgeSL')?.addEventListener('click', async () => {
      if (!confirm('確定清除 09 表所有標記「SL捨棄」的資料列？')) return;
      try { const r = await gasCall('purgeDiscardedFoals', {}); if (r.foals) APP.foals = r.foals; APP.emit('foals'); toast(`🧹 已清除 ${r.removed || 0} 列 SL 捨棄幼駒`); } catch (e) { toast('❌ ' + e.message); }
    });
    box.querySelectorAll('.mr-ace-01').forEach((b) => b.addEventListener('click', async () => {
      const h = APP.ranch[Number(b.dataset.idx)]; if (!h) return;
      const nextAce = !isAceHorse(h), upd = Object.assign({}, h, { note: toggleAceTagInNote(h.note, nextAce) });
      try { const r = await gasCall('upsertRanchHorse', { horse: upd, originalKey: { nameJp: h.nameJp, birthYear: h.birthYear } }); if (r.ranch) APP.ranch = r.ranch; invalidateGraph(); APP.emit('ranch'); toast(nextAce ? `👑 ${h.nameJp} 已設為主力` : `已取消 ${h.nameJp} 主力`); } catch (e) { toast('❌ ' + e.message); }
    }));
    box.querySelectorAll('.mr-ace-09').forEach((b) => b.addEventListener('click', async () => {
      const f = f09[Number(b.dataset.fi)]; if (!f) return;
      const nextAce = !isAceHorse(f), upd = Object.assign({}, f, { note: toggleAceTagInNote(f.note, nextAce) });
      try { const r = await gasCall('upsertFoal', { foal: upd, rowIndex: f.rowIndex }); if (r.foals) APP.foals = r.foals; APP.emit('foals'); toast(nextAce ? `👑 ${f.foalName} 已設為主力` : `已取消 ${f.foalName} 主力`); } catch (e) { toast('❌ ' + e.message); }
    }));
    box.querySelectorAll('.mr-prev-f01').forEach((b) => b.addEventListener('click', () => {
      const h = APP.ranch[Number(b.dataset.idx)]; if (!h) return;
      APP.previewSire = h; APP.pendingBreedSire = '__PREVIEW__'; switchTab('ranch'); toast(`🧬 已送 ${h.nameJp} 進選妃預演`);
    }));
    box.querySelectorAll('.mr-prev-f09').forEach((b) => b.addEventListener('click', () => {
      const f = f09[Number(b.dataset.fi)]; if (!f) return;
      APP.previewSire = { nameJp: f.foalName, birthYear: f.birthYear, sex: '牡', sireRaw: f.sireRaw, damRaw: f.damRaw, coat: f.coat, note: f.note, region: f.region || 'JP', ranchStatus: '幼駒' };
      APP.pendingBreedSire = '__PREVIEW__'; switchTab('ranch'); toast(`🧬 已送 ${f.foalName} 進選妃預演`);
    }));
    box.querySelectorAll('.mr-rev-foal').forEach((b) => b.addEventListener('click', () => { MR.revMatchKey = MR.revMatchKey === b.dataset.k ? '' : b.dataset.k; renderMyRanchList(); }));
    box.querySelectorAll('.mr-prom09').forEach((b) => b.addEventListener('click', async () => {
      const f = f09[Number(b.dataset.fi)];
      try { const r = await gasCall('promoteFoal', { foal: f }); if (r.ranch) APP.ranch = r.ranch; invalidateGraph(); APP.emit('ranch'); toast(`✅ 已轉入 01 幼駒：${f.foalName}`); } catch (e) { toast('❌ ' + e.message); }
    }));
    box.querySelectorAll('.mr-edit09').forEach((b) => b.addEventListener('click', () => openFoalModal(f09[Number(b.dataset.fi)])));
  } else {
    const rawPool = MR.cat === 'stallions' ? stallions : MR.cat === 'mares' ? mares : MR.cat === 'wish' ? wishes : archived;
    const list = sortItems(rawPool.filter(({ h }) => filterItem(h)));
    const isOwned = MR.cat === 'stallions' || MR.cat === 'mares';

    const allowBatch = MR.cat === 'mares' || MR.cat === 'stallions';

    if (allowBatch) {
      batchBar.innerHTML = `<div class="batch-bar">
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <strong style="font-size:12px">🌍 批次移區（已勾選 ${MR.batchKeys.size} 匹）</strong>
          <button class="btn sm" id="mrSelAllVis">☑️ 全選本頁 (${list.length})</button>
          ${MR.batchKeys.size ? '<button class="btn sm" id="mrSelClear">✕ 取消全選</button>' : ''}
        </div>
        <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">
          <span class="muted" style="font-size:11.5px">移至：</span>
          <select id="mrBatchRegSel" style="width:auto">
            <option value="JP" ${MR.batchTargetReg==='JP'?'selected':''}>JP</option>
            <option value="US" ${MR.batchTargetReg==='US'?'selected':''}>US</option>
            <option value="EU" ${MR.batchTargetReg==='EU'?'selected':''}>EU</option>
          </select>
          <button class="btn sm primary" id="mrBatchApply" ${MR.batchKeys.size?'':'disabled'}>🚀 套用批次移區</button>
        </div>
      </div>`;
      batchBar.querySelector('#mrSelAllVis')?.addEventListener('click', () => {
        list.forEach(({ h }) => MR.batchKeys.add(`${h.nameJp}__${h.birthYear}`));
        renderMyRanchList();
      });
      batchBar.querySelector('#mrSelClear')?.addEventListener('click', () => { MR.batchKeys.clear(); renderMyRanchList(); });
      batchBar.querySelector('#mrBatchRegSel')?.addEventListener('change', (e) => { MR.batchTargetReg = e.target.value; });
      batchBar.querySelector('#mrBatchApply')?.addEventListener('click', async () => {
        if (!MR.batchKeys.size) return toast('請先勾選要移區的馬匹');
        const items = [...MR.batchKeys].map((bk) => { const [nameJp, by] = bk.split('__'); return { nameJp, birthYear: Number(by) || 0 }; });
        try {
          toast(`🌍 正在批次移轉 ${items.length} 匹至 ${MR.batchTargetReg}...`);
          const r = await gasCall('batchUpdateRegion', { items, region: MR.batchTargetReg });
          if (r.ranch) APP.ranch = r.ranch;
          if (r.activeHorses && !APP.scheduleDirty) APP.activeHorses = r.activeHorses;
          MR.batchKeys.clear();
          invalidateGraph(); APP.emit('all');
          toast(`✅ 已批次移轉 ${r.moved01 || items.length} 匹至 ${MR.batchTargetReg}！`);
        } catch (e) { toast('❌ 批次移區失敗：' + e.message); }
      });
    } else {
      batchBar.innerHTML = '';
    }

    box.innerHTML = `<div class="horse-card-list">${list.map(({ h, idx }) => {
      const k = `r_${idx}`, open = MR.expKey === k, revOpen = MR.revMatchKey === k;
      const bKey = `${h.nameJp}__${h.birthYear}`;
      const sys = g.getSysOfHorse(h);
      const mHit = g.lookupHorse(h.nameJp, h.birthYear);
      const src = classifyMasterSource(mHit || h);
      const minEditY = APP.editWindow === 'BEFORE_APR' ? APP.gameYear : APP.gameYear + 1;
      const canEdit = Number(h.birthYear) >= minEditY || String(h.editLocation || '').includes('Edit');
      const willMaxBuy = Boolean(APP.editFlowMode) && !src.isBroodmareOnly && canEdit;

      const revHtml = (revOpen && MR.cat === 'mares') ? buildRevBox(h, h.region) : '';

      return `<div class="horse-card ${isAceHorse(h)?'ace-card':''}">
        <div class="hc-top">
          <div style="display:flex;gap:7px;align-items:flex-start;min-width:0;flex:1">
            ${allowBatch ? `<input type="checkbox" class="mr-bchk" data-bk="${escHtml(bKey)}" ${MR.batchKeys.has(bKey)?'checked':''} style="width:auto;margin-top:4px" title="勾選以批次移區">` : ''}
            <div style="min-width:0;flex:1">
              <strong>${formatHorseNameHtml(h, { owned: isOwned, withTts: true }, APP)}</strong> ${renderAceAndGenBadgesHtml(h, APP)} ${renderUmaBadgeHtml(h)}
              <div class="parent-sub">父:${escHtml(formatHorseName(h.sireRaw||'-',{},APP).primary)} × 母:${escHtml(formatHorseName(h.damRaw||'-',{},APP).primary)}</div>
            </div>
          </div>
          <div style="display:flex;gap:4px;align-items:center">${regSelectHtml(h.nameJp, h.birthYear, h.region)}<span class="badge b-sp">${h.birthYear} ${h.sex}</span></div>
        </div>
        <div class="hc-meta">
          ${sys ? `<span class="badge ${sys.sysType==='ST'?'b-st':'b-sp'}">${escHtml(sys.jp)} ${sys.sysType}</span>` : ''}
          ${h.sex === '牡' ? renderTraitTransitionHtml(h, APP) : ''}
          <span class="badge b-ok">仔:${h.subOutput||0}</span>
          <span class="muted" style="font-size:11px">瞬${h.shun||0}/持${h.ji||0}/消${h.sho||0}</span>
          ${h.valuationWan ? `<span class="badge b-warn">${h.valuationWan}萬</span>` : ''}
          ${h.facilityTop10 ? `<span class="badge b-purple">${escHtml(h.facilityTop10)}</span>` : ''}
          ${h.vitality ? `<span class="badge b-ok">活力${h.vitality}</span>` : ''}
          ${renderCoatBadgesHtml(h.coat, true, APP, h)}
          ${MR.cat==='wish' ? `<span class="badge b-warn">${src.isBroodmareOnly?`🔒直購${src.directBuyYear}`:`🏇開賣${h.birthYear}`}</span>` : ''}
        </div>
        ${h.spGrade ? renderHexStripHtml(h) : ''}
        ${h.note ? `<div class="muted" style="font-size:11px">${escHtml(h.note.slice(0, 90))}</div>` : ''}
        <div class="hc-actions">
          ${MR.cat === 'stallions' ? `<button class="btn sm primary mr-go-breed" data-key="${escHtml(h.nameJp)}_${h.birthYear}">🧬 去選妃配對</button>` : ''}
          ${MR.cat === 'mares' ? `<button class="btn sm primary mr-rev-breed" data-k="${k}">${revOpen?'▲收合試算':'💞 反向試算全種馬'}</button>` : ''}
          ${MR.cat === 'wish' ? `<button class="btn sm success mr-buy-now" data-idx="${idx}" data-brood="${src.isBroodmareOnly?'1':'0'}">✅ 確定買入${willMaxBuy?'(79/S+)':'(原能力)'}</button>` : ''}
          ${MR.cat === 'wish' && h.sex === '牡' ? `<button class="btn sm primary mr-prev-sire" data-idx="${idx}">⚡ 預演配種</button>` : ''}
          <button class="btn sm mr-exp" data-k="${k}">${open?'▲收合':'🧬 血統'}</button>
          <button class="btn sm mr-edit" data-idx="${idx}">✏️ 編輯</button>
          <button class="btn sm mr-name-btn" data-idx="${idx}">🏷️ 改名</button>
        </div>
        ${revHtml}
        ${open ? renderPedigreeTreeHtml(h, APP, { showGen4: Boolean(MR.gen4Map[k]), treeId: k }) : ''}
      </div>`;
    }).join('') || '<div class="card muted">此分類查無符合條件之馬匹。</div>'}</div>`;

    box.querySelectorAll('.mr-bchk').forEach((chk) => chk.addEventListener('change', () => {
      if (chk.checked) MR.batchKeys.add(chk.dataset.bk);
      else MR.batchKeys.delete(chk.dataset.bk);
      renderMyRanchList();
    }));
    box.querySelectorAll('.mr-go-breed').forEach((b) => b.addEventListener('click', () => { APP.pendingBreedSire = b.dataset.key; switchTab('ranch'); }));
    box.querySelectorAll('.mr-rev-breed').forEach((b) => b.addEventListener('click', () => { MR.revMatchKey = MR.revMatchKey === b.dataset.k ? '' : b.dataset.k; renderMyRanchList(); }));
    box.querySelectorAll('.mr-prev-sire').forEach((b) => b.addEventListener('click', () => {
      const h = APP.ranch[Number(b.dataset.idx)]; if (!h) return;
      APP.previewSire = h; APP.pendingBreedSire = '__PREVIEW__'; switchTab('ranch'); toast(`⚡ 已送 ${h.nameJp} 進入選妃預演`);
    }));
    box.querySelectorAll('.mr-buy-now').forEach((b) => b.addEventListener('click', async () => {
      const h = APP.ranch[Number(b.dataset.idx)]; if (!h) return;
      const isBrood = b.dataset.brood === '1';
      const mHit = g.lookupHorse(h.nameJp, h.birthYear);
      const minEditY = APP.editWindow === 'BEFORE_APR' ? APP.gameYear : APP.gameYear + 1;
      const canEdit = Number(h.birthYear) >= minEditY || String(h.editLocation || '').includes('Edit');
      const applyMax = Boolean(APP.editFlowMode) && !isBrood && canEdit;
      const hexPatch = buildMasterHexPayload(mHit || h, applyMax);
      const updated = Object.assign({}, h, { ranchStatus: isBrood ? '在籍中' : '幼駒' }, hexPatch);
      try {
        const r = await gasCall('upsertRanchHorse', { horse: updated, originalKey: { nameJp: h.nameJp, birthYear: h.birthYear } });
        if (r.ranch) APP.ranch = r.ranch;
        invalidateGraph(); APP.emit('ranch');
        toast(`✅ 已買入 ${h.nameJp} → ${updated.ranchStatus}${applyMax?'（自動帶入 SP 79・全S+）':'（已帶入主庫原始能力）'}`);
      } catch (e) { toast('❌ ' + e.message); }
    }));
  }

  box.querySelectorAll('.mr-reg-sel').forEach((sel) => sel.addEventListener('change', async () => {
    const nm = sel.dataset.nm, yr = Number(sel.dataset.yr), reg = sel.value;
    try {
      const r = await gasCall('updateRanchRegion', { nameJp: nm, birthYear: yr, region: reg });
      if (r.ranch) APP.ranch = r.ranch;
      if (r.activeHorses && !APP.scheduleDirty) APP.activeHorses = r.activeHorses;
      invalidateGraph(); APP.emit('all');
      toast(`🌍 ${nm} 已切換至 ${reg}（01 & 05 同步完成）`);
    } catch (e) { toast('❌ 切換區域失敗：' + e.message); }
  }));
  box.querySelectorAll('.mr-exp').forEach((b) => b.addEventListener('click', () => { MR.expKey = MR.expKey === b.dataset.k ? '' : b.dataset.k; renderMyRanchList(); }));
  box.querySelectorAll('.ped-toggle-g4').forEach((b) => b.addEventListener('click', () => { MR.gen4Map[b.dataset.tid] = !MR.gen4Map[b.dataset.tid]; renderMyRanchList(); }));
  box.querySelectorAll('.mr-edit').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.idx); openRanchModal(APP.ranch[i], i); }));
  box.querySelectorAll('.mr-name-btn').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.idx); openNamingModal(APP.ranch[i]); }));
}

export function renderMyRanch() {
  const pane = document.getElementById('pane-myranch');
  if (!pane) return;
  if (!_shellMounted) mountMyRanchShell(pane);
  renderMyRanchList();
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'master', 'ranch', 'active', 'foals', 'systems', 'time', 'lang', 'editMode', 'preset', 'tab:myranch'].includes(reason) && APP.activeTab === 'myranch') {
    renderMyRanch();
  }
});
