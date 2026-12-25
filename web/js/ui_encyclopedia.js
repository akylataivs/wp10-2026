/**
 * WP10 2026 V5.2 — 分頁 4：🔍 查馬百科＆原始能力＆⛔封殺連鎖
 * V5.2 升級：
 * 1. 未買外國馬依全域語言顯示英文／雙語（純日本馬不翻）、🔊馬名發音、🎀賽馬娘繁中官譯
 * 2. 展開顯示原始 8 項能力（現有 SP/ST/芝ダ/成長/脚質/気性/特性/ウマソナ/引退年 ＋ 預留 s7 七角）
 * 3. 「✅ 確定買入」於可 Edit 窗口自動轉為 SP 79・全 S+ 並寫入 01 表（含 ＋待買 備選）
 * 4. 「⛔ 封殺」勾選註記（Northern Taste / Sunday Silence 等）預覽影響後代數並寫入 08 表連動屏蔽選妃池
 * 5. 修復 ⚡預演 跳轉選妃自動鎖定 __PREVIEW__；IME 防斷字搜尋＋手機卡片排版
 */

import { APP, gasCall, toast, switchTab } from './api.js';
import {
  escHtml, normKey, getRareCoatCatalog, parseCoatInfo, renderCoatBadgesHtml,
  getOutcrossSiresList, buildGraphIndex, inferRegionFromCountry, compareGojuon,
  renderPedigreeTreeHtml, renderHexStripHtml, invalidateGraph, formatHorseNameHtml,
  formatHorseName, renderUmaBadgeHtml, getBannedRootList, buildBannedDescendantSet,
  previewBanImpact, classifyMasterSource
} from './engine_graph.js';

const E = {
  q: '', sex: 'ALL', yMin: 1965, yMax: 2005, coatChip: 'ALL', smartChip: 'NONE',
  sortBy: 'kodashi', showBanned: true, expKey: '', gen4Map: {}
};
let _shellMounted = false;

function buildAllBossNameSet() {
  const set = new Set();
  const br = APP.meta && APP.meta.bossRadar;
  if (!br || typeof br !== 'object') return set;
  Object.values(br).forEach((yrVal) => {
    const collect = (arr) => arr.forEach((x) => set.add(normKey(typeof x === 'string' ? x : (x.nameJp || x.name || ''))));
    if (Array.isArray(yrVal)) collect(yrVal);
    else if (yrVal && typeof yrVal === 'object') Object.values(yrVal).forEach((v) => { if (Array.isArray(v)) collect(v); });
  });
  return set;
}

function mountEncycShell(pane) {
  pane.innerHTML = `
    <div class="card">
      <div class="card-hd">
        <div class="card-title" id="enTitle">🔍 全量查馬百科</div>
        <span class="muted" id="enSrcInfo" style="font-size:11px"></span>
      </div>
      <div class="chip-bar" id="enCoatChips"></div>
      <div class="chip-bar" id="enSmartChips"></div>
      <div class="ctl-row" style="margin-bottom:0">
        <input type="search" id="enQ" name="wp10_encyc_q" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${escHtml(E.q)}" placeholder="輸入日/英文馬名或父/母馬名..." style="flex:1;min-width:170px">
        <select id="enSex" style="width:auto"><option value="ALL">牡+牝</option><option value="牝">牝</option><option value="牡">牡</option></select>
        <input type="number" id="enYMin" value="${E.yMin}" style="width:68px">~<input type="number" id="enYMax" value="${E.yMax}" style="width:68px">
        <select id="enSort" style="width:auto">
          <option value="kodashi">💎仔出高→低</option>
          <option value="speed">⚡速度高→低</option>
          <option value="year">📅生年舊→新</option>
          <option value="gojuon">🇯🇵PS5五十音</option>
        </select>
        <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="enShowBan" ${E.showBanned?'checked':''} style="width:auto">👁️顯示已封殺</label>
      </div>
    </div>
    <div id="enBanSummary"></div>
    <div id="enListBox"></div>
  `;
  let composing = false, timer = null;
  const inp = pane.querySelector('#enQ');
  inp.addEventListener('compositionstart', () => { composing = true; });
  inp.addEventListener('compositionend', () => { composing = false; E.q = inp.value; renderEncycBody(pane); });
  inp.addEventListener('input', () => { if (composing) return; clearTimeout(timer); timer = setTimeout(() => { E.q = inp.value; renderEncycBody(pane); }, 180); });
  pane.querySelector('#enSex').addEventListener('change', (e) => { E.sex = e.target.value; renderEncycBody(pane); });
  pane.querySelector('#enYMin').addEventListener('change', (e) => { E.yMin = Number(e.target.value) || 1950; renderEncycBody(pane); });
  pane.querySelector('#enYMax').addEventListener('change', (e) => { E.yMax = Number(e.target.value) || 2025; renderEncycBody(pane); });
  pane.querySelector('#enSort').addEventListener('change', (e) => { E.sortBy = e.target.value; renderEncycBody(pane); });
  pane.querySelector('#enShowBan').addEventListener('change', (e) => { E.showBanned = e.target.checked; renderEncycBody(pane); });
  _shellMounted = true;
}

function renderEncycBody(pane) {
  const master = APP.master || [];
  const rareCat = getRareCoatCatalog(APP);
  const outSet = new Set(getOutcrossSiresList(APP).map((o) => normKey(o.name)));
  const bossSet = buildAllBossNameSet();
  const graph = buildGraphIndex(APP);
  const banRoots = getBannedRootList(APP);
  const banRootKeys = new Set(banRoots.map((r) => r.key));
  const banDesc = buildBannedDescendantSet(APP);
  const minEditY = APP.editWindow === 'BEFORE_APR' ? APP.gameYear : APP.gameYear + 1;

  let filtered = master.filter((h) => {
    const by = Number(h.birthYear || 0);
    const hk = normKey(h.nameJp || h.nameEn);
    const isBanned = banDesc.bannedKeys.has(hk) || (h.id && banDesc.bannedIds.has(String(h.id)));
    if (!E.showBanned && isBanned) return false;
    if (E.sex !== 'ALL' && h.sex !== E.sex) return false;
    if (by && (by < E.yMin || by > E.yMax)) return false;
    if (E.q.trim()) {
      const q = E.q.trim().toLowerCase();
      const fn = formatHorseName(h, { owned: false }, APP);
      if (![h.nameJp, h.nameEn, fn.meta.en, h.sireRaw, h.damRaw].some((x) => String(x || '').toLowerCase().includes(q))) return false;
    }
    if (E.coatChip !== 'ALL') {
      const ci = parseCoatInfo(h.coat, APP);
      if (E.coatChip === 'ANY_RARE' && !ci.isRare) return false;
      if (E.coatChip !== 'ANY_RARE' && !ci.hits.some((x) => x.key === E.coatChip)) return false;
    }
    if (E.smartChip === 'S_TIER' && Number(h.subOutput || 0) < 8) return false;
    if (E.smartChip === 'OUTCROSS' && !outSet.has(normKey(h.nameJp))) return false;
    if (E.smartChip === 'EDITABLE' && by < minEditY) return false;
    if (E.smartChip === 'BOSS' && !bossSet.has(normKey(h.nameJp)) && Number(h.speed || 0) < 75 && h.tier !== 'S') return false;
    if (E.smartChip === 'NON_ST') { const sys = graph.getSysOfHorse(h); if (sys && (sys.sysType === 'ST' || sys.blocked)) return false; }
    if (E.smartChip === 'BANNED_ONLY' && !isBanned) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (E.sortBy === 'gojuon') return compareGojuon(a.nameJp, b.nameJp);
    if (E.sortBy === 'year') return (Number(a.birthYear) || 0) - (Number(b.birthYear) || 0);
    if (E.sortBy === 'speed') return (Number(b.speed || 0) - Number(a.speed || 0)) || (Number(b.subOutput || 0) - Number(a.subOutput || 0));
    return (Number(b.subOutput || 0) - Number(a.subOutput || 0)) || (Number(b.speed || 0) - Number(a.speed || 0));
  });

  const shown = filtered.slice(0, 80);
  pane.querySelector('#enTitle').textContent = `🔍 全量查馬百科（${master.length.toLocaleString()} 筆・命中 ${filtered.length.toLocaleString()} 筆）`;
  pane.querySelector('#enSrcInfo').textContent = `來源：${APP.masterSource}`;
  pane.querySelector('#enSex').value = E.sex;
  pane.querySelector('#enSort').value = E.sortBy;

  pane.querySelector('#enCoatChips').innerHTML = `
    <button class="chip ${E.coatChip==='ALL'?'active':''}" data-cc="ALL">全毛色</button>
    <button class="chip ${E.coatChip==='ANY_RARE'?'active':''}" data-cc="ANY_RARE">✨5大稀有毛色</button>
    ${rareCat.map((c) => `<button class="chip ${E.coatChip===c.key?'active':''}" data-cc="${c.key}">${c.label} +${c.bonus}%</button>`).join('')}
  `;
  pane.querySelector('#enSmartChips').innerHTML = `
    <button class="chip ${E.smartChip==='NONE'?'active':''}" data-sc="NONE">不限</button>
    <button class="chip ${E.smartChip==='OUTCROSS'?'active':''}" data-sc="OUTCROSS">🌟08異質公馬</button>
    <button class="chip ${E.smartChip==='S_TIER'?'active':''}" data-sc="S_TIER">💎高仔出(≥8)</button>
    <button class="chip ${E.smartChip==='BOSS'?'active':''}" data-sc="BOSS">🔥史實魔王(${bossSet.size})</button>
    <button class="chip ${E.smartChip==='NON_ST'?'active':''}" data-sc="NON_ST">🧬避ST安全</button>
    <button class="chip ${E.smartChip==='EDITABLE'?'active':''}" data-sc="EDITABLE">✏️可Edit(≥${minEditY})</button>
    <button class="chip ${E.smartChip==='BANNED_ONLY'?'active':''}" data-sc="BANNED_ONLY">⛔已封殺脈(${banDesc.count})</button>
  `;
  pane.querySelectorAll('[data-cc]').forEach((b) => b.addEventListener('click', () => { E.coatChip = b.dataset.cc; renderEncycBody(pane); }));
  pane.querySelectorAll('[data-sc]').forEach((b) => b.addEventListener('click', () => { E.smartChip = b.dataset.sc; renderEncycBody(pane); }));

  const banBox = pane.querySelector('#enBanSummary');
  banBox.innerHTML = banRoots.length
    ? `<div class="card danger-banner" style="padding:7px 10px;font-size:12px">
        ⛔ <strong>封殺防線啟用中（已連鎖屏蔽 ${banDesc.count} 匹後代退出選妃池）：</strong>
        ${banRoots.map((r) => `<span class="badge b-danger" style="margin:2px">${escHtml(formatHorseName(r.name, { owned: false }, APP).primary)}${r.birthYear?`(${r.birthYear})`:''}</span>`).join('')}
      </div>`
    : '';

  const box = pane.querySelector('#enListBox');
  box.innerHTML = `<div class="horse-card-list">${shown.map((h, i) => {
    const sys = graph.getSysOfHorse(h), sw = graph.getShiftWarn(h);
    const src = classifyMasterSource(h);
    const hk = normKey(h.nameJp || h.nameEn);
    const isRootBan = banRootKeys.has(hk);
    const isDescBan = !isRootBan && (banDesc.bannedKeys.has(hk) || (h.id && banDesc.bannedIds.has(String(h.id))));
    const k = `${h.nameJp}_${h.birthYear}_${i}`, exp = E.expKey === k;
    const canEdit = Number(h.birthYear || 0) >= minEditY;
    const sireDisp = formatHorseName(h.sireRaw || '-', {}, APP).primary;
    const damDisp = h.damRaw ? formatHorseName(h.damRaw, {}, APP).primary : '-';

    return `<div class="horse-card ${isRootBan||isDescBan?'banned-card':''}">
      <div class="hc-top">
        <div style="min-width:0;flex:1">
          <strong class="en-exp" data-k="${escHtml(k)}" style="cursor:pointer;color:var(--accent);font-size:14px">${formatHorseNameHtml(h, { owned: false, withTts: true }, APP)}</strong>
          <span class="muted" style="font-size:11.5px">(${h.birthYear||'?'} ${h.sex})</span>
          ${renderUmaBadgeHtml(h)}
          ${isRootBan ? '<span class="badge b-danger">⛔已封殺源頭</span>' : (isDescBan ? '<span class="badge b-st">⛔封殺後代(已屏蔽)</span>' : '')}
          <div class="parent-sub">父:${escHtml(sireDisp)} × 母:${escHtml(damDisp)}</div>
        </div>
        <div class="hc-score">
          <span class="badge b-sp">${src.region}</span>
          <span class="badge b-ok">仔:${h.subOutput||0}</span>
        </div>
      </div>

      <div class="hc-meta">
        ${sys ? `<span class="badge ${sys.sysType==='ST'?'b-st':'b-sp'}">${escHtml(sys.jp)} ${sys.sysType}</span>` : '<span class="badge">系統不明</span>'}
        <span class="muted" style="font-size:11px">SP:${h.speed||'-'}｜ST:${h.stamina||'-'}｜サ計:${h.subTotal||'-'}｜瞬${h.shun||0}/持${h.ji||0}/消${h.sho||0}</span>
        ${renderCoatBadgesHtml(h.coat, true, APP)}
        <span class="badge ${src.isBroodmareOnly?'b-warn':'b-purple'}">${src.isBroodmareOnly?`🔒純繁殖(直購${src.directBuyYear})`:`🏇競賽馬`}</span>
      </div>
      ${sw ? `<div style="color:var(--gold);font-size:11px">${escHtml(sw)}</div>` : ''}

      <div class="hc-actions">
        <button class="btn sm en-exp" data-k="${escHtml(k)}">${exp?'▲ 收合':'🧬 能力＆血統'}</button>
        <button class="btn sm success en-wish" data-i="${i}">＋待買</button>
        <button class="btn sm gold en-buy" data-i="${i}" title="${canEdit&&!src.isBroodmareOnly?'可Edit窗口買入自動填入SP 79・全S+':'保留原始能力買入'}">✅ 確定買入${canEdit&&!src.isBroodmareOnly?'(79/S+)':''}</button>
        ${h.sex === '牡' ? `<button class="btn sm primary en-prev" data-i="${i}">⚡ 預演配種</button>` : ''}
        <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center;margin-left:auto;cursor:pointer;color:${isRootBan?'var(--red)':'var(--muted)'}">
          <input type="checkbox" class="en-ban-chk" data-i="${i}" ${isRootBan?'checked':''} style="width:auto">⛔封殺
        </label>
      </div>

      ${exp ? `<div style="margin-top:7px;padding-top:6px;border-top:1px solid var(--border)">
        <div style="font-size:11.5px;color:var(--muted);margin-bottom:3px">📊 原始資料庫能力（確定買入可Edit馬後自動轉為 SP 79・全S+）：</div>
        ${renderHexStripHtml(h)}
        <div class="hc-meta" style="font-size:11px">
          <span class="badge" style="background:#1e293b">芝:${h.turf||'-'} ダ:${h.dirt||'-'}</span>
          <span class="badge" style="background:#1e293b">成長:${escHtml(h.growth||'-')} (${escHtml(h.growthPower||'-')})</span>
          <span class="badge" style="background:#1e293b">脚質:${escHtml(h.runningStyle||'-')}｜気性:${escHtml(h.temper||'-')}</span>
          ${h.retireRaceYear ? `<span class="badge b-sp">競退:${h.retireRaceYear}</span>` : ''}
          ${h.retireBreedYear ? `<span class="badge b-sp">繁退:${h.retireBreedYear}</span>` : ''}
          ${h.uniqueTrait ? `<span class="badge b-warn">特性:${escHtml(h.uniqueTrait)}</span>` : ''}
          ${h.umaSona ? `<span class="badge b-purple">ウマソナ:${escHtml(h.umaSona)}</span>` : ''}
          ${Array.isArray(h.factors) && h.factors.length ? `<span class="badge b-ok">因子:${escHtml(h.factors.join(' '))}</span>` : ''}
        </div>
        ${renderPedigreeTreeHtml(h, APP, { showGen4: Boolean(E.gen4Map[k]), treeId: k })}
      </div>` : ''}
    </div>`;
  }).join('') || '<div class="card muted">查無符合條件馬匹。</div>'}</div>`;

  box.querySelectorAll('.en-exp').forEach((el) => el.addEventListener('click', () => { E.expKey = E.expKey === el.dataset.k ? '' : el.dataset.k; renderEncycBody(pane); }));
  box.querySelectorAll('.ped-toggle-g4').forEach((b) => b.addEventListener('click', () => { E.gen4Map[b.dataset.tid] = !E.gen4Map[b.dataset.tid]; renderEncycBody(pane); }));

  // 修復百科 ⚡預演 跳轉未切定 __PREVIEW__ 的 Bug
  box.querySelectorAll('.en-prev').forEach((b) => b.addEventListener('click', () => {
    const h = shown[Number(b.dataset.i)];
    if (!h) return;
    APP.previewSire = h;
    APP.pendingBreedSire = '__PREVIEW__';
    switchTab('ranch');
    toast(`⚡ 已送 ${formatHorseName(h, { owned: false }, APP).primary} 至選妃預演父馬`);
  }));

  const saveHorse = async (h, isBuyNow) => {
    const src = classifyMasterSource(h);
    const canEdit = Number(h.birthYear || 0) >= minEditY;
    const applyMax = isBuyNow && !src.isBroodmareOnly && canEdit;
    const status = isBuyNow ? (src.isBroodmareOnly ? '在籍中' : '幼駒') : '待買清單';
    const payload = {
      nameJp: h.nameJp, birthYear: Number(h.birthYear) || APP.gameYear, sex: h.sex || '牝',
      sireRaw: h.sireRaw || '', damRaw: h.damRaw || '', subOutput: Number(h.subOutput) || 0,
      shun: Number(h.shun) || 0, ji: Number(h.ji) || 0, sho: Number(h.sho) || 0,
      factorsRaw: Array.isArray(h.factors) ? h.factors.join(' ') : '',
      ranchStatus: status, editLocation: src.isBroodmareOnly ? '繁殖牝馬Edit' : '競走馬Edit',
      region: src.region || inferRegionFromCountry(h.birthCountry || h.country),
      turf: h.turf || '', dirt: h.dirt || '', growth: h.growth || '',
      temper: h.temper || '', runningStyle: h.runningStyle || '',
      uniqueTrait: h.uniqueTrait || '', coat: h.coat || '',
      note: isBuyNow ? 'V5.2查馬百科確定買入' : 'V5.2查馬百科加入待買'
    };
    if (applyMax) {
      Object.assign(payload, { spGrade: '79', shunpatsu: 'S+', konjo: 'S+', junan: 'S+', seishin: 'S+', kashikosa: 'S+', power: 'S+', kenko: 'S+' });
    } else if (h.speed) {
      payload.spGrade = String(h.speed);
    }
    try {
      const r = await gasCall('upsertRanchHorse', { horse: payload });
      if (r.ranch) APP.ranch = r.ranch;
      invalidateGraph(); APP.emit('ranch');
      toast(`✅ ${isBuyNow ? '確定買入' : '加入待買'}：${h.nameJp} (${payload.region}${applyMax ? '・已自動套用 SP 79/全S+' : ''})`);
    } catch (err) { toast('❌ ' + err.message); }
  };

  box.querySelectorAll('.en-wish').forEach((b) => b.addEventListener('click', () => { const h = shown[Number(b.dataset.i)]; if (h) saveHorse(h, false); }));
  box.querySelectorAll('.en-buy').forEach((b) => b.addEventListener('click', () => { const h = shown[Number(b.dataset.i)]; if (h) saveHorse(h, true); }));

  // ⛔ 封殺史實馬連鎖屏蔽全子孫
  box.querySelectorAll('.en-ban-chk').forEach((chk) => chk.addEventListener('change', async () => {
    const h = shown[Number(chk.dataset.i)];
    if (!h) return;
    const entry = h.birthYear ? `${h.nameJp}(${h.birthYear})` : h.nameJp;
    const curRoots = getBannedRootList(APP).map((r) => r.raw);
    let nextList = [];
    if (chk.checked) {
      const imp = previewBanImpact(h, APP);
      const disp = formatHorseName(h, { owned: false }, APP).primary;
      const ok = confirm(`確定封殺 ${disp} (${h.birthYear || '?'})？\n\n💥 連鎖影響試算：將連帶屏蔽共 ${imp.count} 匹血脈後代退出選妃池（含 S 級/高仔出 ${imp.sTierCount} 匹、白毛 ${imp.whiteCount} 匹）。`);
      if (!ok) { chk.checked = false; return; }
      nextList = [...new Set([...curRoots, entry])];
    } else {
      nextList = curRoots.filter((x) => normKey(x.replace(/\(\d{4}\)/, '')) !== normKey(h.nameJp));
    }
    try {
      const r = await gasCall('saveBannedHorses', { bannedList: nextList });
      if (r.scheduleParams) APP.scheduleParams = r.scheduleParams;
      invalidateGraph(); APP.emit('all');
      toast(chk.checked ? `⛔ 已封殺 ${h.nameJp} 並屏蔽其全體後代` : `✅ 已解除 ${h.nameJp} 封殺狀態`);
    } catch (err) { chk.checked = !chk.checked; toast('❌ 儲存封殺名單失敗：' + err.message); }
  }));
}

export function renderEncyclopedia() {
  const pane = document.getElementById('pane-encyclopedia');
  if (!pane) return;
  if (!_shellMounted) mountEncycShell(pane);
  renderEncycBody(pane);
}

APP.onChange((reason) => {
  if (['all', 'master', 'bootstrap', 'time', 'lang', 'tab:encyclopedia'].includes(reason)) renderEncyclopedia();
});
