/**
 * WP10 2026 V5.3 — 分頁 4：🔍 全量查馬百科（全方位複選篩選器 ＋ 不修改流支援 ＋ ⛔封殺連鎖）
 * V5.3 全面升級：
 * 1. 同組複選 OR（來源庫 / 毛色 / 遺傳因子 / 護符）、跨組交集 AND（避ST / 純SP / 可Edit / [固]特性 / 鍋底 / 異質 / 魔王 / 封殺脈）＋ ↺重設全部篩選
 * 2. P0-2 修復「🔥 歷代魔王」改用 buildBossRadarNameSet(APP.meta) 精準解析真實歷代三洲魔王清單，不再誤顯 (1)
 * 3. 新增可折疊「🎚️ 進階能力與因子篩選」抽屜（桌機預設展開、手機預設收合並顯示已啟用數）：
 *    仔出範圍、速度SP範圍、サ計下限、遺傳因子複選＋雙因子、區域、芝/ダ適性、護符顏色複選
 * 4. P0-8 買入連動全域 APP.editFlowMode 並完整帶入原 SP + s7 七角，同時自動隱藏「外部祖先」節點
 */

import { APP, gasCall, toast, switchTab } from './api.js';
import {
  escHtml, normKey, ALL_10_COATS, getRareCoatCatalog, parseCoatInfo, renderCoatBadgesHtml, normalizeCoatName,
  getOutcrossSiresList, buildGraphIndex, inferRegionFromCountry, compareGojuon,
  renderPedigreeTreeHtml, renderHexStripHtml, invalidateGraph, formatHorseNameHtml,
  formatHorseName, renderUmaBadgeHtml, getBannedRootList, buildBannedDescendantSet,
  previewBanImpact, classifyMasterSource, buildBossRadarNameSet, buildMasterHexPayload, predictEstablishTrait, renderTraitTransitionHtml
} from './engine_graph.js';

const FACTOR_CHIPS = ['スピ', 'スタ', 'パワ', '瞬発', '根性', '柔軟', '早熟', '晩成'];
const AMULET_CHIPS = ['虹', '金', '銀', '銅', '緑', '無'];

const E = {
  q: '',
  sex: 'ALL',
  region: 'ALL',
  yMin: 1965,
  yMax: 2005,
  exactYear: 'ALL',
  sources: new Set(),   // OR: 'BROOD','JP_RACE','OVERSEAS_RACE','SH'
  coats: new Set(),     // OR: 'ANY_RARE','WHITE','FLAXEN_CHESTNUT','FLAXEN_LIVER','GRAY','DARK_SHIPPU'
  exactCoat: 'ALL',
  flags: new Set(),     // AND: 'OUTCROSS','BOSS','NON_ST','PURE_SP','EDITABLE','UNIQUE_TRAIT','POT_BOTTOM','BANNED_ONLY'
  factors: new Set(),   // OR: 'スピ','スタ',...
  doubleFactor: false,
  amulets: new Set(),   // OR: '虹','金','銀','銅','緑','無'
  kMin: 0, kMax: 10,
  spMin: 0, spMax: 99,
  subMin: 0,
  turfMin: 'ALL',       // 'ALL' | 'BEST' (◎) | 'GOOD' (◎/○)
  dirtMin: 'ALL',
  sortBy: 'kodashi',
  showBanned: true,
  advOpen: (typeof window !== 'undefined' ? window.innerWidth >= 769 : true),
  expKey: '',
  gen4Map: {}
};

let _shellMounted = false;

function resetEncycFilters() {
  E.q = ''; E.sex = 'ALL'; E.region = 'ALL'; E.yMin = 1965; E.yMax = 2005; E.exactYear = 'ALL';
  E.sources.clear(); E.coats.clear(); E.exactCoat = 'ALL'; E.flags.clear(); E.factors.clear(); E.amulets.clear();
  E.doubleFactor = false; E.kMin = 0; E.kMax = 10; E.spMin = 0; E.spMax = 99; E.subMin = 0;
  E.turfMin = 'ALL'; E.dirtMin = 'ALL'; E.sortBy = 'kodashi'; E.showBanned = true;
}

function countActiveAdvFilters() {
  let c = 0;
  if (E.kMin > 0 || E.kMax < 10) c++;
  if (E.spMin > 0 || E.spMax < 99) c++;
  if (E.subMin > 0) c++;
  if (E.factors.size > 0 || E.doubleFactor) c++;
  if (E.turfMin !== 'ALL' || E.dirtMin !== 'ALL') c++;
  if (E.amulets.size > 0) c++;
  return c;
}

function matchFitMin(val, rule) {
  if (rule === 'ALL') return true;
  const s = String(val || '').trim();
  if (rule === 'BEST') return s === '◎';
  if (rule === 'GOOD') return s === '◎' || s === '○';
  return true;
}

function mountEncycShell(pane) {
  pane.innerHTML = `
    <div class="card">
      <div class="card-hd">
        <div class="card-title" id="enTitle">🔍 全量查馬百科</div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <span class="muted" id="enSrcInfo" style="font-size:11px"></span>
          <button class="btn sm" id="enResetAll" title="一鍵清空全部篩選條件">↺ 重設篩選</button>
        </div>
      </div>

      <div class="chip-bar" id="enSourceChips"></div>
      <div class="chip-bar" id="enCoatChips"></div>
      <div class="chip-bar" id="enFlagChips"></div>

      <div class="ctl-row" style="margin-bottom:4px">
        <input type="search" id="enQ" name="wp10_encyc_q" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${escHtml(E.q)}" placeholder="搜日/英馬名、父/母、特性或ウマソナ..." style="flex:1;min-width:170px">
        <select id="enSex" style="width:auto"><option value="ALL">牡+牝</option><option value="牝">牝</option><option value="牡">牡</option></select>
        <select id="enReg" style="width:auto"><option value="ALL">全區</option><option value="JP">JP</option><option value="US">US</option><option value="EU">EU</option></select>
        <select id="enExactCoat" style="width:auto" title="精準篩選任一史實毛色 (10色)"><option value="ALL">指定毛色(10色)</option>${ALL_10_COATS.map((c)=>`<option value="${c}">${c}</option>`).join('')}</select>
        <div style="display:inline-flex;align-items:center;gap:4px">
          <input type="number" id="enYMin" value="${E.yMin}" style="width:62px">
          <span class="muted">~</span>
          <input type="number" id="enYMax" value="${E.yMax}" style="width:62px">
          <select id="enExactYear" style="width:auto" title="快速鎖定單一生年"><option value="ALL">指定單年</option>${Array.from({length:66},(_,k)=>2025-k).map((y)=>`<option value="${y}">${y}年</option>`).join('')}</select>
        </div>
        <select id="enSort" style="width:auto">
          <option value="kodashi">💎仔出高→低</option>
          <option value="speed">⚡速度SP高→低</option>
          <option value="subtotal">📊サ計高→低</option>
          <option value="year_desc">📅生年新→舊</option>
          <option value="year">📅生年舊→新</option>
          <option value="gojuon">PS5五十音</option>
        </select>
        <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="enShowBan" ${E.showBanned?'checked':''} style="width:auto">👁️顯示已封殺</label>
        <button type="button" class="btn sm" id="enToggleAdv">🎚️ 進階能力/因子</button>
      </div>

      <div id="enAdvDrawer" class="adv-box" style="display:${E.advOpen?'block':'none'}"></div>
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
  pane.querySelector('#enReg').addEventListener('change', (e) => { E.region = e.target.value; renderEncycBody(pane); });
  pane.querySelector('#enExactCoat').addEventListener('change', (e) => { E.exactCoat = e.target.value; renderEncycBody(pane); });
  pane.querySelector('#enYMin').addEventListener('change', (e) => { E.yMin = Number(e.target.value) || 1940; E.exactYear = 'ALL'; renderEncycBody(pane); });
  pane.querySelector('#enYMax').addEventListener('change', (e) => { E.yMax = Number(e.target.value) || 2030; E.exactYear = 'ALL'; renderEncycBody(pane); });
  pane.querySelector('#enExactYear').addEventListener('change', (e) => { E.exactYear = e.target.value; renderEncycBody(pane); });
  pane.querySelector('#enSort').addEventListener('change', (e) => { E.sortBy = e.target.value; renderEncycBody(pane); });
  pane.querySelector('#enShowBan').addEventListener('change', (e) => { E.showBanned = e.target.checked; renderEncycBody(pane); });
  pane.querySelector('#enToggleAdv').addEventListener('click', () => { E.advOpen = !E.advOpen; renderEncycBody(pane); });
  pane.querySelector('#enResetAll').addEventListener('click', () => {
    resetEncycFilters();
    inp.value = '';
    pane.querySelector('#enYMin').value = E.yMin;
    pane.querySelector('#enYMax').value = E.yMax;
    renderEncycBody(pane);
    toast('↺ 已重設百科全部篩選條件');
  });
  _shellMounted = true;
}

function renderAdvDrawer(pane) {
  const box = pane.querySelector('#enAdvDrawer');
  const advCnt = countActiveAdvFilters();
  const tog = pane.querySelector('#enToggleAdv');
  if (tog) tog.textContent = `🎚️ 進階能力/因子${advCnt ? ` (${advCnt}項)` : ''} ${E.advOpen ? '▲' : '▼'}`;
  box.style.display = E.advOpen ? 'block' : 'none';
  if (!E.advOpen) return;

  box.innerHTML = `
    <div class="ctl-row" style="margin-bottom:6px">
      <span class="filter-lbl">💎仔出：</span>
      <input type="number" id="enKMin" value="${E.kMin}" min="0" max="10" style="width:52px">~<input type="number" id="enKMax" value="${E.kMax}" min="0" max="10" style="width:52px">
      <button type="button" class="chip sm ${E.kMin===7&&E.kMax===10?'active':''}" id="enK7">≥7</button>
      <button type="button" class="chip sm ${E.kMin===8&&E.kMax===10?'active':''}" id="enK8">≥8</button>

      <span class="filter-lbl" style="margin-left:6px">⚡速度SP：</span>
      <input type="number" id="enSpMin" value="${E.spMin}" min="0" max="99" style="width:54px">~<input type="number" id="enSpMax" value="${E.spMax}" min="0" max="99" style="width:54px">
      <button type="button" class="chip sm ${E.spMin===70&&E.spMax===99?'active':''}" id="enSp70">≥70</button>
      <button type="button" class="chip sm ${E.spMin===75&&E.spMax===99?'active':''}" id="enSp75">≥75</button>

      <span class="filter-lbl" style="margin-left:6px">📊サ計≥</span>
      <input type="number" id="enSubMin" value="${E.subMin}" min="0" max="120" style="width:56px">

      <span class="filter-lbl" style="margin-left:6px">芝：</span>
      <select id="enTurfMin" style="width:auto"><option value="ALL" ${E.turfMin==='ALL'?'selected':''}>不限</option><option value="BEST" ${E.turfMin==='BEST'?'selected':''}>◎</option><option value="GOOD" ${E.turfMin==='GOOD'?'selected':''}>○以上</option></select>
      <span class="filter-lbl">ダ：</span>
      <select id="enDirtMin" style="width:auto"><option value="ALL" ${E.dirtMin==='ALL'?'selected':''}>不限</option><option value="BEST" ${E.dirtMin==='BEST'?'selected':''}>◎</option><option value="GOOD" ${E.dirtMin==='GOOD'?'selected':''}>○以上</option></select>
    </div>

    <div class="chip-bar" style="margin-bottom:5px">
      <span class="filter-lbl">🧬因子(複選OR)：</span>
      <button type="button" class="chip sm ${E.doubleFactor?'active-gold':''}" id="enDblFac">💎雙因子(≥2)</button>
      ${FACTOR_CHIPS.map((f) => `<button type="button" class="chip sm ${E.factors.has(f)?'active':''}" data-efac="${f}">${f}</button>`).join('')}
    </div>

    <div class="chip-bar" style="margin-bottom:0">
      <span class="filter-lbl">🏷️護符(複選OR)：</span>
      ${AMULET_CHIPS.map((a) => `<button type="button" class="chip sm ${E.amulets.has(a)?'active':''}" data-eamu="${a}">${a==='無'?'無札':a+'札'}</button>`).join('')}
    </div>
  `;

  box.querySelector('#enKMin').addEventListener('change', (e) => { E.kMin = Number(e.target.value) || 0; renderEncycBody(pane); });
  box.querySelector('#enKMax').addEventListener('change', (e) => { E.kMax = Number(e.target.value) || 10; renderEncycBody(pane); });
  box.querySelector('#enK7').addEventListener('click', () => { E.kMin = (E.kMin===7 && E.kMax===10) ? 0 : 7; E.kMax = 10; renderEncycBody(pane); });
  box.querySelector('#enK8').addEventListener('click', () => { E.kMin = (E.kMin===8 && E.kMax===10) ? 0 : 8; E.kMax = 10; renderEncycBody(pane); });
  box.querySelector('#enSpMin').addEventListener('change', (e) => { E.spMin = Number(e.target.value) || 0; renderEncycBody(pane); });
  box.querySelector('#enSpMax').addEventListener('change', (e) => { E.spMax = Number(e.target.value) || 99; renderEncycBody(pane); });
  box.querySelector('#enSp70').addEventListener('click', () => { E.spMin = (E.spMin===70 && E.spMax===99) ? 0 : 70; E.spMax = 99; renderEncycBody(pane); });
  box.querySelector('#enSp75').addEventListener('click', () => { E.spMin = (E.spMin===75 && E.spMax===99) ? 0 : 75; E.spMax = 99; renderEncycBody(pane); });
  box.querySelector('#enSubMin').addEventListener('change', (e) => { E.subMin = Number(e.target.value) || 0; renderEncycBody(pane); });
  box.querySelector('#enTurfMin').addEventListener('change', (e) => { E.turfMin = e.target.value; renderEncycBody(pane); });
  box.querySelector('#enDirtMin').addEventListener('change', (e) => { E.dirtMin = e.target.value; renderEncycBody(pane); });
  box.querySelector('#enDblFac').addEventListener('click', () => { E.doubleFactor = !E.doubleFactor; renderEncycBody(pane); });
  box.querySelectorAll('[data-efac]').forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.efac;
    if (E.factors.has(f)) E.factors.delete(f); else E.factors.add(f);
    renderEncycBody(pane);
  }));
  box.querySelectorAll('[data-eamu]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.eamu;
    if (E.amulets.has(a)) E.amulets.delete(a); else E.amulets.add(a);
    renderEncycBody(pane);
  }));
}

function renderEncycBody(pane) {
  if (APP.pendingEncycQuery) {
    E.q = APP.pendingEncycQuery;
    E.yMin = 1940; E.yMax = 2030;
    APP.pendingEncycQuery = '';
    const inp = pane.querySelector('#enQ');
    if (inp) inp.value = E.q;
    pane.querySelector('#enYMin').value = E.yMin;
    pane.querySelector('#enYMax').value = E.yMax;
  }

  const allMaster = APP.master || [];
  const playableMaster = allMaster.filter((h) => !classifyMasterSource(h).isExternalAncestor);
  const rareCat = getRareCoatCatalog(APP);
  const outSet = new Set(getOutcrossSiresList(APP).map((o) => normKey(o.name)));
  const bossSet = buildBossRadarNameSet(APP.meta);
  const graph = buildGraphIndex(APP);
  const banRoots = getBannedRootList(APP);
  const banRootKeys = new Set(banRoots.map((r) => r.key));
  const banDesc = buildBannedDescendantSet(APP);
  const minEditY = APP.editWindow === 'BEFORE_APR' ? APP.gameYear : APP.gameYear + 1;

  let filtered = playableMaster.filter((h) => {
    const by = Number(h.birthYear || 0);
    const hk = normKey(h.nameJp || h.nameEn);
    const src = classifyMasterSource(h);
    const isBanned = banDesc.bannedKeys.has(hk) || (h.id && banDesc.bannedIds.has(String(h.id)));

    if (E.flags.has('BANNED_ONLY')) { if (!isBanned) return false; }
    else if (!E.showBanned && isBanned) return false;

    if (E.sources.size > 0 && !E.sources.has(src.sourceKey)) return false;
    if (E.sex !== 'ALL' && h.sex !== E.sex) return false;
    if (E.region !== 'ALL' && src.region !== E.region) return false;
    if (E.exactYear !== 'ALL') { if (by !== Number(E.exactYear)) return false; }
    else if (by && (by < E.yMin || by > E.yMax)) return false;

    // 數值區間（仔出 / SP / サ計 / 場地）
    const kd = Number(h.subOutput || 0);
    if (kd < E.kMin || kd > E.kMax) return false;
    const sp = Number(h.speed || 0);
    if (E.spMin > 0 && sp < E.spMin) return false;
    if (E.spMax < 99 && sp > E.spMax) return false;
    if (E.subMin > 0 && Number(h.subTotal || 0) < E.subMin) return false;
    if (!matchFitMin(h.turf, E.turfMin) || !matchFitMin(h.dirt, E.dirtMin)) return false;

    // 因子複選 (OR) & 雙因子
    const facs = Array.isArray(h.factors) ? h.factors.filter(Boolean) : String(h.factorsRaw || '').trim().split(/[\s,，]+/).filter(Boolean);
    if (E.doubleFactor && facs.length < 2) return false;
    if (E.factors.size > 0 && !facs.some((f) => [...E.factors].some((t) => f.includes(t)))) return false;

    // 護符複選 (OR)
    if (E.amulets.size > 0) {
      const am = String(h.amulet || '無').trim() || '無';
      if (!E.amulets.has(am)) return false;
    }

    // 毛色複選 (OR) + 指定 10 色精準下拉
    const ci = parseCoatInfo(h.coat, APP, h);
    if (E.exactCoat !== 'ALL' && ci.baseCoat !== E.exactCoat) return false;
    if (E.coats.size > 0) {
      const hitCoat = [...E.coats].some((ck) => {
        if (ck === 'ANY_RARE') return ci.isRare;
        if (ck === 'DARK_SHIPPU') return ci.isDarkShippu;
        return ci.hits.some((x) => x.key === ck);
      });
      if (!hitCoat) return false;
    }

    // 戰略標籤複選 (AND)
    if (E.flags.has('OUTCROSS') && !outSet.has(normKey(h.nameJp))) return false;
    if (E.flags.has('EDITABLE') && by < minEditY) return false;
    if (E.flags.has('BOSS') && !bossSet.has(normKey(h.nameJp)) && !bossSet.has(normKey(h.nameEn))) return false;
    if (E.flags.has('UNIQUE_TRAIT') && !String(h.uniqueTrait || '').includes('[固]')) return false;
    if (E.flags.has('POT_BOTTOM') && !/鍋|覚醒/.test(String(h.growth || ''))) return false;
    if (E.flags.has('NON_ST') || E.flags.has('PURE_SP')) {
      const sys = graph.getSysOfHorse(h);
      if (E.flags.has('NON_ST') && sys && (sys.sysType === 'ST' || sys.blocked)) return false;
      if (E.flags.has('PURE_SP') && (!sys || sys.sysType !== 'SP' || sys.blocked)) return false;
    }
    if (E.flags.has('EST_SP') || E.flags.has('NO_EST_ST')) {
      const tp = predictEstablishTrait(h, APP);
      if (E.flags.has('EST_SP') && !(tp.targetType === 'SP' && ['ESTABLISHED', 'LOCKED_SP', 'EST_SP'].includes(tp.status))) return false;
      if (E.flags.has('NO_EST_ST') && (tp.currentType === 'ST' || ['AUTO_ST', 'BAN_ST', 'EST_ST', 'CONDITIONAL'].includes(tp.status))) return false;
    }

    if (E.q.trim()) {
      const q = E.q.trim().toLowerCase();
      const fn = formatHorseName(h, { owned: false }, APP);
      if (![h.nameJp, h.nameEn, fn.meta.en, h.sireRaw, h.damRaw, h.uniqueTrait, h.umaSona].some((x) => String(x || '').toLowerCase().includes(q))) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (E.sortBy === 'gojuon') return compareGojuon(a.nameJp, b.nameJp);
    if (E.sortBy === 'year_desc') return ((Number(b.birthYear) || 0) - (Number(a.birthYear) || 0)) || compareGojuon(a.nameJp, b.nameJp);
    if (E.sortBy === 'year' || E.sortBy === 'year_asc') return ((Number(a.birthYear) || 0) - (Number(b.birthYear) || 0)) || compareGojuon(a.nameJp, b.nameJp);
    if (E.sortBy === 'speed') return (Number(b.speed || 0) - Number(a.speed || 0)) || (Number(b.subOutput || 0) - Number(a.subOutput || 0));
    if (E.sortBy === 'subtotal') return (Number(b.subTotal || 0) - Number(a.subTotal || 0)) || (Number(b.speed || 0) - Number(a.speed || 0));
    return (Number(b.subOutput || 0) - Number(a.subOutput || 0)) || (Number(b.speed || 0) - Number(a.speed || 0));
  });

  const shown = filtered.slice(0, 80);
  pane.querySelector('#enTitle').textContent = `🔍 全量查馬百科（${playableMaster.length.toLocaleString()} 筆可玩・命中 ${filtered.length.toLocaleString()} 筆）`;
  pane.querySelector('#enSrcInfo').textContent = `來源：${APP.masterSource}`;
  pane.querySelector('#enSex').value = E.sex;
  pane.querySelector('#enReg').value = E.region;
  pane.querySelector('#enExactCoat').value = E.exactCoat;
  pane.querySelector('#enExactYear').value = String(E.exactYear);
  pane.querySelector('#enSort').value = E.sortBy;
  pane.querySelector('#enShowBan').checked = E.showBanned;

  // 1. 來源庫複選 (OR)
  pane.querySelector('#enSourceChips').innerHTML = `
    <span class="filter-lbl">來源庫(複選OR)：</span>
    <button class="chip ${E.sources.size===0?'active':''}" data-esrc="ALL">全部來源</button>
    <button class="chip ${E.sources.has('BROOD')?'active':''}" data-esrc="BROOD">🔒純繁殖</button>
    <button class="chip ${E.sources.has('JP_RACE')?'active':''}" data-esrc="JP_RACE">🏇日本競賽</button>
    <button class="chip ${E.sources.has('OVERSEAS_RACE')?'active':''}" data-esrc="OVERSEAS_RACE">🌍海外競賽</button>
    <button class="chip ${E.sources.has('SH')?'active':''}" data-esrc="SH">⚡超級馬SH</button>
  `;
  pane.querySelectorAll('[data-esrc]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.esrc;
    if (k === 'ALL') E.sources.clear();
    else if (E.sources.has(k)) E.sources.delete(k);
    else E.sources.add(k);
    if (E.sources.has('BROOD') && E.yMin >= 1965) { E.yMin = 1955; pane.querySelector('#enYMin').value = 1955; }
    renderEncycBody(pane);
  }));

  // 2. 毛色複選 (OR) — 4 大稀有 + 真疾風黑毛組
  pane.querySelector('#enCoatChips').innerHTML = `
    <span class="filter-lbl">毛色(複選OR)：</span>
    <button class="chip ${E.coats.size===0?'active':''}" data-cc="ALL">全毛色</button>
    <button class="chip ${E.coats.has('ANY_RARE')?'active':''}" data-cc="ANY_RARE">✨4大稀有毛色</button>
    ${rareCat.map((c) => `<button class="chip ${E.coats.has(c.key)?'active':''}" data-cc="${c.key}">${c.label} +${c.bonus}%</button>`).join('')}
    <button class="chip ${E.coats.has('DARK_SHIPPU')?'active':''}" data-cc="DARK_SHIPPU" title="真疾風配合對象：青毛／青鹿毛／黒鹿毛">🌪️真疾風黑毛組(青/青鹿/黒鹿)</button>
  `;
  pane.querySelectorAll('[data-cc]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.cc;
    if (k === 'ALL') E.coats.clear();
    else if (E.coats.has(k)) E.coats.delete(k);
    else E.coats.add(k);
    renderEncycBody(pane);
  }));

  // 3. 戰略條件複選 (AND)
  const flagDefs = [
    ['NON_ST', '🧬避ST安全'],
    ['PURE_SP', '⚡僅純SP系'],
    ['EST_SP', '⚡確立SP系'],
    ['NO_EST_ST', '🚫排除確立轉ST'],
    ['EDITABLE', `✏️可Edit(≥${minEditY})`],
    ['UNIQUE_TRAIT', '⭐含[固]特性'],
    ['POT_BOTTOM', '🍲鍋底/覚醒'],
    ['OUTCROSS', '🌟08異質公馬'],
    ['BOSS', `🔥歷代魔王(${bossSet.size})`],
    ['BANNED_ONLY', `⛔已封殺脈(${banDesc.count})`]
  ];
  pane.querySelector('#enFlagChips').innerHTML = `
    <span class="filter-lbl">條件(複選AND)：</span>
    <button class="chip ${E.flags.size===0?'active':''}" data-sc="ALL">不限</button>
    ${flagDefs.map(([k, l]) => `<button class="chip ${E.flags.has(k)?'active':''}" data-sc="${k}">${l}</button>`).join('')}
  `;
  pane.querySelectorAll('[data-sc]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.sc;
    if (k === 'ALL') E.flags.clear();
    else if (E.flags.has(k)) E.flags.delete(k);
    else E.flags.add(k);
    renderEncycBody(pane);
  }));

  renderAdvDrawer(pane);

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
    const willMaxBuy = Boolean(APP.editFlowMode) && canEdit && !src.isBroodmareOnly;
    const sireDisp = formatHorseName(h.sireRaw || '-', {}, APP).primary;
    const damDisp = h.damRaw ? formatHorseName(h.damRaw, {}, APP).primary : '-';
    const facs = Array.isArray(h.factors) ? h.factors.filter(Boolean) : [];
    const isBoss = bossSet.has(normKey(h.nameJp)) || bossSet.has(normKey(h.nameEn));

    return `<div class="horse-card ${isRootBan||isDescBan?'banned-card':''}">
      <div class="hc-top">
        <div style="min-width:0;flex:1">
          <strong style="color:var(--accent);font-size:14px">${formatHorseNameHtml(h, { owned: false, withTts: true }, APP)}</strong>
          <span class="muted" style="font-size:11.5px">(${h.birthYear||'?'} ${h.sex})</span>
          ${isBoss ? '<span class="badge b-danger">🔥魔王</span>' : ''}
          ${renderUmaBadgeHtml(h)}
          ${isRootBan ? '<span class="badge b-danger">⛔已封殺源頭</span>' : (isDescBan ? '<span class="badge b-st">⛔封殺後代(已屏蔽)</span>' : '')}
          <div class="parent-sub">父:${escHtml(sireDisp)} × 母:${escHtml(damDisp)}</div>
        </div>
        <div class="hc-score">
          ${h.amulet && h.amulet !== '無' ? `<span class="badge b-warn">${escHtml(h.amulet)}札</span>` : ''}
          <span class="badge b-sp">${src.region}</span>
          <span class="badge b-ok">仔:${h.subOutput||0}</span>
        </div>
      </div>

      <div class="hc-meta">
        ${sys ? `<span class="badge ${sys.sysType==='ST'?'b-st':'b-sp'}">${escHtml(sys.jp)} ${sys.sysType}</span>` : '<span class="badge b-muted">系統不明</span>'}
        ${h.sex === '牡' ? renderTraitTransitionHtml(h, APP) : ''}
        <span class="badge ${Number(h.speed)>=75?'b-ace':Number(h.speed)>=70?'b-warn':'b-muted'}">SP:${h.speed||'-'}</span>
        <span class="muted" style="font-size:11px">ST:${h.stamina||'-'}｜サ計:${h.subTotal||'-'}｜芝${h.turf||'-'}ダ${h.dirt||'-'}｜瞬${h.shun||0}/持${h.ji||0}/消${h.sho||0}</span>
        ${facs.length ? `<span class="badge b-purple">因:${escHtml(facs.join(' '))}</span>` : ''}
        ${String(h.uniqueTrait||'').includes('[固]') ? '<span class="badge b-warn">⭐固有</span>' : ''}
        ${renderCoatBadgesHtml(h.coat, true, APP, h)}
        <span class="badge ${src.isBroodmareOnly?'b-warn':src.isSuperHorse?'b-ace':'b-purple'}">${src.isBroodmareOnly?`🔒純繁殖(直購${src.directBuyYear})`:(src.isSuperHorse?'⚡超級馬SH':'🏇競賽馬')}</span>
      </div>
      ${sw ? `<div style="color:var(--gold);font-size:11px">${escHtml(sw)}</div>` : ''}

      <div class="hc-actions">
        <button class="btn sm en-exp" data-k="${escHtml(k)}">${exp?'▲ 收合':'🧬 能力＆血統'}</button>
        <button class="btn sm success en-wish" data-i="${i}">＋待買</button>
        <button class="btn sm gold en-buy" data-i="${i}" title="${willMaxBuy?'Edit流：買入自動填入SP 79・全S+':'保留主庫原始SP與7項六角'}">✅ 確定買入${willMaxBuy?'(79/S+)':'(原能力)'}</button>
        ${h.sex === '牡' ? `<button class="btn sm primary en-prev" data-i="${i}">⚡ 預演配種</button>` : ''}
        <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center;margin-left:auto;cursor:pointer;color:${isRootBan?'var(--red)':'var(--muted)'}">
          <input type="checkbox" class="en-ban-chk" data-i="${i}" ${isRootBan?'checked':''} style="width:auto">⛔封殺
        </label>
      </div>

      ${exp ? `<div style="margin-top:7px;padding-top:6px;border-top:1px solid var(--border)">
        <div style="font-size:11.5px;color:var(--muted);margin-bottom:3px">📊 原始資料庫能力：</div>
        ${renderHexStripHtml(h)}
        <div class="hc-meta" style="font-size:11px">
          <span class="badge" style="background:#1e293b">芝:${h.turf||'-'} ダ:${h.dirt||'-'}</span>
          <span class="badge" style="background:#1e293b">成長:${escHtml(h.growth||'-')} (${escHtml(h.growthPower||'-')})</span>
          <span class="badge" style="background:#1e293b">脚質:${escHtml(h.runningStyle||'-')}｜気性:${escHtml(h.temper||'-')}</span>
          ${h.retireRaceYear ? `<span class="badge b-sp">競退:${h.retireRaceYear}</span>` : ''}
          ${h.retireBreedYear ? `<span class="badge b-sp">繁退:${h.retireBreedYear}</span>` : ''}
          ${h.uniqueTrait ? `<span class="badge b-warn">特性:${escHtml(h.uniqueTrait)}</span>` : ''}
          ${h.umaSona ? `<span class="badge b-purple">ウマソナ:${escHtml(h.umaSona)}</span>` : ''}
          ${facs.length ? `<span class="badge b-ok">因子:${escHtml(facs.join(' '))}</span>` : ''}
        </div>
        ${renderPedigreeTreeHtml(h, APP, { showGen4: Boolean(E.gen4Map[k]), treeId: k })}
      </div>` : ''}
    </div>`;
  }).join('') || '<div class="card muted">查無符合條件馬匹（可點右上角「↺ 重設篩選」）。</div>'}</div>`;

  box.querySelectorAll('.en-exp').forEach((el) => el.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('.tts-btn, .tts-karaoke')) return; E.expKey = E.expKey === el.dataset.k ? '' : el.dataset.k; renderEncycBody(pane); }));
  box.querySelectorAll('.ped-toggle-g4').forEach((b) => b.addEventListener('click', () => { E.gen4Map[b.dataset.tid] = !E.gen4Map[b.dataset.tid]; renderEncycBody(pane); }));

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
    const applyMax = isBuyNow && Boolean(APP.editFlowMode) && !src.isBroodmareOnly && canEdit;
    const status = isBuyNow ? (src.isBroodmareOnly ? '在籍中' : '幼駒') : '待買清單';
    const hexPatch = buildMasterHexPayload(h, applyMax);
    const payload = Object.assign({
      nameJp: h.nameJp, birthYear: Number(h.birthYear) || APP.gameYear, sex: h.sex || '牝',
      sireRaw: h.sireRaw || '', damRaw: h.damRaw || '', subOutput: Number(h.subOutput) || 0,
      shun: Number(h.shun) || 0, ji: Number(h.ji) || 0, sho: Number(h.sho) || 0,
      factorsRaw: Array.isArray(h.factors) ? h.factors.join(' ') : '',
      ranchStatus: status, editLocation: !APP.editFlowMode ? '史實無改' : (src.isBroodmareOnly ? '繁殖牝馬Edit' : '競走馬Edit'),
      region: src.region || inferRegionFromCountry(h.birthCountry || h.country),
      turf: h.turf || '', dirt: h.dirt || '', growth: h.growth || '',
      temper: h.temper || '', runningStyle: h.runningStyle || '',
      uniqueTrait: h.uniqueTrait || '', coat: normalizeCoatName(h.coat, h),
      note: isBuyNow ? 'V5.3查馬百科確定買入' : 'V5.3查馬百科加入待買'
    }, hexPatch);
    try {
      const r = await gasCall('upsertRanchHorse', { horse: payload });
      if (r.ranch) APP.ranch = r.ranch;
      invalidateGraph(); APP.emit('ranch');
      toast(`✅ ${isBuyNow ? '確定買入' : '加入待買'}：${h.nameJp} (${payload.region}${applyMax ? '・已自動套用 SP 79/全S+' : '・保留原能力'})`);
    } catch (err) { toast('❌ ' + err.message); }
  };

  box.querySelectorAll('.en-wish').forEach((b) => b.addEventListener('click', () => { const h = shown[Number(b.dataset.i)]; if (h) saveHorse(h, false); }));
  box.querySelectorAll('.en-buy').forEach((b) => b.addEventListener('click', () => { const h = shown[Number(b.dataset.i)]; if (h) saveHorse(h, true); }));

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
  if (['all', 'master', 'bootstrap', 'time', 'lang', 'editMode', 'tab:encyclopedia'].includes(reason) && APP.activeTab === 'encyclopedia') {
    renderEncyclopedia();
  }
});
