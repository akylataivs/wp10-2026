/**
 * WP10 2026 V5.0 PWA — 分頁 3：🔍 查馬百科＆5 大先天稀有毛色檢索
 */

import { APP, gasCall, toast, switchTab } from './api.js';
import {
  escHtml, normKey, getRareCoatCatalog, parseCoatInfo, renderCoatBadgesHtml,
  getOutcrossSiresList, buildGraphIndex, inferRegionFromCountry, compareGojuon
} from './engine.js';

const E_STATE = {
  q: '',
  sex: 'ALL',
  yMin: 1965,
  yMax: 2005,
  coatChip: 'ALL',
  smartChip: 'NONE',
  sortBy: 'kodashi',
  expandedKey: ''
};

export function renderEncyclopedia() {
  const pane = document.getElementById('pane-encyclopedia');
  if (!pane) return;

  const master = APP.master || [];
  const rareCat = getRareCoatCatalog();
  const outcrossSet = new Set(getOutcrossSiresList().map((o) => normKey(o.name)));
  const bossSet = new Set();
  if (APP.meta && Array.isArray(APP.meta.bossHorses)) {
    APP.meta.bossHorses.forEach((b) => bossSet.add(normKey(b.nameJp || b.name || b)));
  }
  const graph = buildGraphIndex();
  const yr = APP.gameYear;
  const minEditYear = APP.editWindow === 'BEFORE_APR' ? yr : yr + 1;

  let filtered = master.filter((h) => {
    const by = Number(h.birthYear || 0);
    if (E_STATE.sex !== 'ALL' && h.sex !== E_STATE.sex) return false;
    if (by && (by < E_STATE.yMin || by > E_STATE.yMax)) return false;

    if (E_STATE.q.trim()) {
      const q = E_STATE.q.trim().toLowerCase();
      const hit = String(h.nameJp || '').toLowerCase().includes(q) ||
        String(h.nameEn || '').toLowerCase().includes(q) ||
        String(h.sireRaw || '').toLowerCase().includes(q) ||
        String(h.damRaw || '').toLowerCase().includes(q);
      if (!hit) return false;
    }

    if (E_STATE.coatChip !== 'ALL') {
      const ci = parseCoatInfo(h.coat);
      if (E_STATE.coatChip === 'ANY_RARE' && !ci.isRare) return false;
      if (E_STATE.coatChip !== 'ANY_RARE' && !ci.hits.some((x) => x.key === E_STATE.coatChip)) return false;
    }

    if (E_STATE.smartChip === 'S_TIER' && Number(h.subOutput || 0) < 8) return false;
    if (E_STATE.smartChip === 'OUTCROSS' && !outcrossSet.has(normKey(h.nameJp))) return false;
    if (E_STATE.smartChip === 'EDITABLE' && by < minEditYear) return false;
    if (E_STATE.smartChip === 'BOSS') {
      const isBoss = bossSet.has(normKey(h.nameJp)) || Number(h.speed || 0) >= 74 || h.tier === 'S';
      if (!isBoss) return false;
    }
    if (E_STATE.smartChip === 'NON_ST') {
      const sys = graph.getSysOfHorse(h);
      if (sys && (sys.sysType === 'ST' || sys.blocked)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (E_STATE.sortBy === 'gojuon') return compareGojuon(a.nameJp, b.nameJp);
    if (E_STATE.sortBy === 'year') return (Number(a.birthYear) || 0) - (Number(b.birthYear) || 0);
    return (Number(b.subOutput || 0) - Number(a.subOutput || 0)) || ((Number(b.speed || 0)) - (Number(a.speed || 0)));
  });

  const shown = filtered.slice(0, 80);

  pane.innerHTML = `
    <div class="card">
      <div class="card-hd">
        <div class="card-title">🔍 全量查馬百科（${master.length.toLocaleString()} 筆主庫・命中 ${filtered.length.toLocaleString()} 筆）</div>
        <span class="muted" style="font-size:12px">來源：${escHtml(APP.masterSource)}</span>
      </div>

      <div style="font-size:12px;color:var(--muted);margin-bottom:4px">🌈 5 大先天稀有毛色支援加成快篩（數值由 08 表即時驅動）：</div>
      <div class="chip-bar">
        <button class="chip ${E_STATE.coatChip==='ALL'?'active':''}" data-cc="ALL">全部毛色</button>
        <button class="chip ${E_STATE.coatChip==='ANY_RARE'?'active':''}" data-cc="ANY_RARE">✨ 全部稀有毛色</button>
        ${rareCat.map((c) => `<button class="chip ${E_STATE.coatChip===c.key?'active':''}" data-cc="${c.key}">${c.label} +${c.bonus}%</button>`).join('')}
      </div>

      <div style="font-size:12px;color:var(--muted);margin-bottom:4px">🎯 戰術快篩膠囊：</div>
      <div class="chip-bar">
        <button class="chip ${E_STATE.smartChip==='NONE'?'active':''}" data-sc="NONE">不限</button>
        <button class="chip ${E_STATE.smartChip==='OUTCROSS'?'active':''}" data-sc="OUTCROSS">🌟 08表推薦異質公馬</button>
        <button class="chip ${E_STATE.smartChip==='S_TIER'?'active':''}" data-sc="S_TIER">💎 S級高仔出 (≥8)</button>
        <button class="chip ${E_STATE.smartChip==='BOSS'?'active':''}" data-sc="BOSS">🔥 史實魔王/頂級</button>
        <button class="chip ${E_STATE.smartChip==='NON_ST'?'active':''}" data-sc="NON_ST">🧬 避ST安全系</button>
        <button class="chip ${E_STATE.smartChip==='EDITABLE'?'active':''}" data-sc="EDITABLE">✏️ 本輪可Edit (≥${minEditYear})</button>
      </div>

      <div class="ctl-row">
        <input type="text" id="enQ" value="${escHtml(E_STATE.q)}" placeholder="輸入日/英文馬名或父/母馬名..." style="max-width:240px">
        <select id="enSex" style="width:auto">
          <option value="ALL" ${E_STATE.sex==='ALL'?'selected':''}>牡＋牝</option>
          <option value="牝" ${E_STATE.sex==='牝'?'selected':''}>僅牝馬</option>
          <option value="牡" ${E_STATE.sex==='牡'?'selected':''}>僅牡馬</option>
        </select>
        <input type="number" id="enYMin" value="${E_STATE.yMin}" style="width:78px"> ~ <input type="number" id="enYMax" value="${E_STATE.yMax}" style="width:78px">
        <select id="enSort" style="width:auto">
          <option value="kodashi" ${E_STATE.sortBy==='kodashi'?'selected':''}>💎 仔出高→低</option>
          <option value="year" ${E_STATE.sortBy==='year'?'selected':''}>📅 生年舊→新</option>
          <option value="gojuon" ${E_STATE.sortBy==='gojuon'?'selected':''}>🇯🇵 PS5五十音順</option>
        </select>
      </div>
    </div>

    <div class="tbl-wrap">
      <table>
        <thead><tr><th>馬名 / 生年 / 區域</th><th>毛色與加成</th><th>仔出 / 瞬持消 / 因子</th><th>父馬 / 系統與轉性預警</th><th>一鍵動作</th></tr></thead>
        <tbody>
          ${shown.map((h, i) => {
            const sys = graph.getSysOfHorse(h);
            const sw = graph.getShiftWarn(h);
            const reg = inferRegionFromCountry(h.birthCountry || h.country);
            const key = `${h.nameJp}_${h.birthYear}_${i}`;
            const exp = E_STATE.expandedKey === key;
            const ped = exp ? graph.resolvePed3(h) : null;
            return `<tr>
              <td>
                <strong style="cursor:pointer" class="en-exp" data-k="${escHtml(key)}">${escHtml(h.nameJp)}</strong>
                <div class="muted" style="font-size:11px">${h.birthYear || '?'} ${h.sex}｜<span class="badge b-sp">${reg}</span> ${escHtml(h.nameEn || '')}</div>
              </td>
              <td>${renderCoatBadgesHtml(h.coat, true) || '<span class="muted">-</span>'}</td>
              <td>
                <strong>仔:${h.subOutput || 0}</strong> <span class="muted">(${h.shun||0}/${h.ji||0}/${h.sho||0})</span>
                <div class="muted" style="font-size:11px">${escHtml(Array.isArray(h.factors) ? h.factors.join(' ') : (h.factorsRaw || ''))}</div>
              </td>
              <td>
                <div>父：${escHtml(h.sireRaw || '-')} <span class="badge ${sys && sys.sysType==='ST'?'b-st':'b-sp'}">${sys ? escHtml(sys.jp + ' ' + sys.sysType) : '不明'}</span></div>
                ${sw ? `<div style="color:var(--gold);font-size:11px">${escHtml(sw)}</div>` : ''}
                ${exp && ped ? `<div class="muted" style="font-size:11px;margin-top:4px;border-top:1px dashed var(--border);padding-top:4px">母：${escHtml(h.damRaw||'-')}｜母父：${escHtml(ped.mf?ped.mf.nameJp:'-')}｜父父：${escHtml(ped.ff?ped.ff.nameJp:'-')}</div>` : ''}
              </td>
              <td>
                <div style="display:flex;flex-wrap:wrap;gap:4px">
                  <button class="btn sm success en-wish" data-i="${i}">＋待買</button>
                  ${h.sex === '牡' ? `<button class="btn sm primary en-prev" data-i="${i}">⚡預演父馬</button>` : ''}
                </div>
              </td>
            </tr>`;
          }).join('') || '<tr><td colspan="5" class="muted">查無資料（請確認已載入 WP10_Master_Clean.json.gz 或放寬條件）。</td></tr>'}
        </tbody>
      </table>
    </div>
  `;

  pane.querySelectorAll('[data-cc]').forEach((b) => b.addEventListener('click', () => { E_STATE.coatChip = b.dataset.cc; renderEncyclopedia(); }));
  pane.querySelectorAll('[data-sc]').forEach((b) => b.addEventListener('click', () => { E_STATE.smartChip = b.dataset.sc; renderEncyclopedia(); }));
  pane.querySelector('#enQ')?.addEventListener('input', (e) => { E_STATE.q = e.target.value; renderEncyclopedia(); });
  pane.querySelector('#enSex')?.addEventListener('change', (e) => { E_STATE.sex = e.target.value; renderEncyclopedia(); });
  pane.querySelector('#enYMin')?.addEventListener('change', (e) => { E_STATE.yMin = Number(e.target.value) || 1950; renderEncyclopedia(); });
  pane.querySelector('#enYMax')?.addEventListener('change', (e) => { E_STATE.yMax = Number(e.target.value) || 2025; renderEncyclopedia(); });
  pane.querySelector('#enSort')?.addEventListener('change', (e) => { E_STATE.sortBy = e.target.value; renderEncyclopedia(); });

  pane.querySelectorAll('.en-exp').forEach((el) => el.addEventListener('click', () => {
    E_STATE.expandedKey = E_STATE.expandedKey === el.dataset.k ? '' : el.dataset.k;
    renderEncyclopedia();
  }));

  pane.querySelectorAll('.en-prev').forEach((b) => b.addEventListener('click', () => {
    const h = shown[Number(b.dataset.i)];
    if (!h) return;
    APP.previewSire = h;
    switchTab('ranch');
    toast(`⚡ 已將 ${h.nameJp} 送至選妃引擎作為預演父馬！`);
  }));

  pane.querySelectorAll('.en-wish').forEach((b) => b.addEventListener('click', async () => {
    const h = shown[Number(b.dataset.i)];
    if (!h) return;
    const dup = (APP.ranch || []).some((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
    if (dup) return toast(`ℹ️ ${h.nameJp} 已存在於 01 牧場表`);
    const reg = inferRegionFromCountry(h.birthCountry || h.country);
    APP.ranch.push({
      nameJp: h.nameJp, birthYear: Number(h.birthYear) || APP.gameYear, sex: h.sex || '牝',
      sireRaw: h.sireRaw || '', damRaw: h.damRaw || '', subOutput: Number(h.subOutput) || 0,
      shun: Number(h.shun) || 0, ji: Number(h.ji) || 0, sho: Number(h.sho) || 0,
      factorsRaw: Array.isArray(h.factors) ? h.factors.join(' ') : '',
      valuationWan: 0, rivalBonus: '無', g1Offspring: 0, trackedOffspringSummary: '',
      note: '由V5.0查馬百科加入待買', ranchStatus: '待買清單', editLocation: '競走馬Edit',
      hasTripleCrown: false, region: reg, turf: h.turf || '', dirt: h.dirt || '',
      growth: h.growth || '', uniqueTrait: h.uniqueTrait || '', coat: h.coat || ''
    });
    try {
      await gasCall('saveRanch', { ranchList: APP.ranch });
      APP.emit('ranch');
      toast(`✅ 已加入待買：${h.nameJp}（區域 ${reg}・毛色 ${h.coat || '未標'}）`);
    } catch (err) { toast('❌ 寫入 01 表失敗：' + err.message); }
  }));
}

APP.onChange((reason) => {
  if (reason === 'all' || reason === 'master' || reason === 'bootstrap' || reason === 'time' || reason === 'tab:encyclopedia') {
    renderEncyclopedia();
  }
});
