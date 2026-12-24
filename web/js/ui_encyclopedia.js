/**
 * WP10 2026 V5.1 — 分頁 3：🔍 查馬百科＆5 大先天稀有毛色（修復 Meta.bossRadar 真實鍵名）
 */

import { APP, gasCall, toast, switchTab } from './api.js';
import {
  escHtml, normKey, getRareCoatCatalog, parseCoatInfo, renderCoatBadgesHtml,
  getOutcrossSiresList, buildGraphIndex, inferRegionFromCountry, compareGojuon,
  renderPedigreeTreeHtml, invalidateGraph
} from './engine_graph.js';

const E = { q: '', sex: 'ALL', yMin: 1965, yMax: 2005, coatChip: 'ALL', smartChip: 'NONE', sortBy: 'kodashi', expKey: '' };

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

export function renderEncyclopedia() {
  const pane = document.getElementById('pane-encyclopedia');
  if (!pane) return;

  const master = APP.master || [];
  const rareCat = getRareCoatCatalog(APP);
  const outSet = new Set(getOutcrossSiresList(APP).map((o) => normKey(o.name)));
  const bossSet = buildAllBossNameSet();
  const graph = buildGraphIndex(APP);
  const minEditY = APP.editWindow === 'BEFORE_APR' ? APP.gameYear : APP.gameYear + 1;

  let filtered = master.filter((h) => {
    const by = Number(h.birthYear || 0);
    if (E.sex !== 'ALL' && h.sex !== E.sex) return false;
    if (by && (by < E.yMin || by > E.yMax)) return false;
    if (E.q.trim()) {
      const q = E.q.trim().toLowerCase();
      if (![h.nameJp, h.nameEn, h.sireRaw, h.damRaw].some((x) => String(x || '').toLowerCase().includes(q))) return false;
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
    if (E.smartChip === 'NON_ST') {
      const sys = graph.getSysOfHorse(h);
      if (sys && (sys.sysType === 'ST' || sys.blocked)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (E.sortBy === 'gojuon') return compareGojuon(a.nameJp, b.nameJp);
    if (E.sortBy === 'year') return (Number(a.birthYear) || 0) - (Number(b.birthYear) || 0);
    return (Number(b.subOutput || 0) - Number(a.subOutput || 0)) || (Number(b.speed || 0) - Number(a.speed || 0));
  });

  const shown = filtered.slice(0, 80);

  pane.innerHTML = `
    <div class="card">
      <div class="card-hd">
        <div class="card-title">🔍 全量查馬百科（${master.length.toLocaleString()} 筆・命中 ${filtered.length.toLocaleString()} 筆）</div>
        <span class="muted" style="font-size:11.5px">來源：${escHtml(APP.masterSource)}</span>
      </div>
      <div class="chip-bar">
        <button class="chip ${E.coatChip==='ALL'?'active':''}" data-cc="ALL">全毛色</button>
        <button class="chip ${E.coatChip==='ANY_RARE'?'active':''}" data-cc="ANY_RARE">✨5大稀有毛色</button>
        ${rareCat.map((c) => `<button class="chip ${E.coatChip===c.key?'active':''}" data-cc="${c.key}">${c.label} +${c.bonus}%</button>`).join('')}
      </div>
      <div class="chip-bar">
        <button class="chip ${E.smartChip==='NONE'?'active':''}" data-sc="NONE">不限</button>
        <button class="chip ${E.smartChip==='OUTCROSS'?'active':''}" data-sc="OUTCROSS">🌟08表異質公馬</button>
        <button class="chip ${E.smartChip==='S_TIER'?'active':''}" data-sc="S_TIER">💎高仔出(≥8)</button>
        <button class="chip ${E.smartChip==='BOSS'?'active':''}" data-sc="BOSS">🔥史實魔王(${bossSet.size})</button>
        <button class="chip ${E.smartChip==='NON_ST'?'active':''}" data-sc="NON_ST">🧬避ST安全</button>
        <button class="chip ${E.smartChip==='EDITABLE'?'active':''}" data-sc="EDITABLE">✏️可Edit(≥${minEditY})</button>
      </div>
      <div class="ctl-row">
        <input type="text" id="enQ" value="${escHtml(E.q)}" placeholder="輸入日/英文馬名或父/母馬名..." style="max-width:220px">
        <select id="enSex" style="width:auto"><option value="ALL" ${E.sex==='ALL'?'selected':''}>牡+牝</option><option value="牝" ${E.sex==='牝'?'selected':''}>牝</option><option value="牡" ${E.sex==='牡'?'selected':''}>牡</option></select>
        <input type="number" id="enYMin" value="${E.yMin}" style="width:74px">~<input type="number" id="enYMax" value="${E.yMax}" style="width:74px">
        <select id="enSort" style="width:auto"><option value="kodashi" ${E.sortBy==='kodashi'?'selected':''}>💎仔出高→低</option><option value="year" ${E.sortBy==='year'?'selected':''}>📅生年舊→新</option><option value="gojuon" ${E.sortBy==='gojuon'?'selected':''}>🇯🇵PS5五十音</option></select>
      </div>
    </div>

    <div class="tbl-wrap"><table>
      <thead><tr><th>馬名 / 生年 / 區域</th><th>毛色與支援加成</th><th>仔出 / 瞬持消 / 因子</th><th>父馬 / 系統與轉性預警</th><th>操作</th></tr></thead>
      <tbody>
        ${shown.map((h, i) => {
          const sys = graph.getSysOfHorse(h), sw = graph.getShiftWarn(h), reg = inferRegionFromCountry(h.birthCountry || h.country);
          const k = `${h.nameJp}_${h.birthYear}_${i}`, exp = E.expKey === k;
          return `<tr>
            <td><strong class="en-exp" data-k="${escHtml(k)}" style="cursor:pointer;color:var(--accent)">${escHtml(h.nameJp)}</strong><div class="muted" style="font-size:11px">${h.birthYear||'?'} ${h.sex}｜<span class="badge b-sp">${reg}</span> ${escHtml(h.nameEn||'')}</div></td>
            <td>${renderCoatBadgesHtml(h.coat, true, APP) || '<span class="muted">-</span>'}</td>
            <td><strong>仔:${h.subOutput||0}</strong> <span class="muted">(${h.shun||0}/${h.ji||0}/${h.sho||0})</span><div class="muted" style="font-size:11px">${escHtml(Array.isArray(h.factors)?h.factors.join(' '):(h.factorsRaw||''))}</div></td>
            <td><div>父:${escHtml(h.sireRaw||'-')} <span class="badge ${sys&&sys.sysType==='ST'?'b-st':'b-sp'}">${sys?escHtml(sys.jp+' '+sys.sysType):'不明'}</span></div>${sw?`<div style="color:var(--gold);font-size:11px">${escHtml(sw)}</div>`:''}</td>
            <td style="white-space:nowrap">
              <button class="btn sm en-exp" data-k="${escHtml(k)}">${exp?'▲':'🧬'}</button>
              <button class="btn sm success en-wish" data-i="${i}">＋待買</button>
              ${h.sex === '牡' ? `<button class="btn sm primary en-prev" data-i="${i}">⚡預演</button>` : ''}
            </td>
          </tr>
          ${exp ? `<tr><td colspan="5" style="background:rgba(15,23,42,0.8)">${renderPedigreeTreeHtml(h, APP)}</td></tr>` : ''}`;
        }).join('') || '<tr><td colspan="5" class="muted">查無符合條件馬匹。</td></tr>'}
      </tbody>
    </table></div>
  `;

  pane.querySelectorAll('[data-cc]').forEach((b) => b.addEventListener('click', () => { E.coatChip = b.dataset.cc; renderEncyclopedia(); }));
  pane.querySelectorAll('[data-sc]').forEach((b) => b.addEventListener('click', () => { E.smartChip = b.dataset.sc; renderEncyclopedia(); }));
  pane.querySelector('#enQ')?.addEventListener('input', (e) => { E.q = e.target.value; renderEncyclopedia(); });
  pane.querySelector('#enSex')?.addEventListener('change', (e) => { E.sex = e.target.value; renderEncyclopedia(); });
  pane.querySelector('#enYMin')?.addEventListener('change', (e) => { E.yMin = Number(e.target.value) || 1950; renderEncyclopedia(); });
  pane.querySelector('#enYMax')?.addEventListener('change', (e) => { E.yMax = Number(e.target.value) || 2025; renderEncyclopedia(); });
  pane.querySelector('#enSort')?.addEventListener('change', (e) => { E.sortBy = e.target.value; renderEncyclopedia(); });
  pane.querySelectorAll('.en-exp').forEach((el) => el.addEventListener('click', () => { E.expKey = E.expKey === el.dataset.k ? '' : el.dataset.k; renderEncyclopedia(); }));
  pane.querySelectorAll('.en-prev').forEach((b) => b.addEventListener('click', () => { const h = shown[Number(b.dataset.i)]; if (h) { APP.previewSire = h; switchTab('ranch'); toast(`⚡ 已送 ${h.nameJp} 至選妃預演父馬`); } }));
  pane.querySelectorAll('.en-wish').forEach((b) => b.addEventListener('click', async () => {
    const h = shown[Number(b.dataset.i)]; if (!h) return;
    const reg = inferRegionFromCountry(h.birthCountry || h.country);
    try {
      const r = await gasCall('upsertRanchHorse', {
        horse: {
          nameJp: h.nameJp, birthYear: Number(h.birthYear) || APP.gameYear, sex: h.sex || '牝',
          sireRaw: h.sireRaw || '', damRaw: h.damRaw || '', subOutput: Number(h.subOutput) || 0,
          shun: Number(h.shun) || 0, ji: Number(h.ji) || 0, sho: Number(h.sho) || 0,
          factorsRaw: Array.isArray(h.factors) ? h.factors.join(' ') : '',
          ranchStatus: '待買清單', editLocation: '競走馬Edit', region: reg, turf: h.turf || '', dirt: h.dirt || '',
          growth: h.growth || '', uniqueTrait: h.uniqueTrait || '', coat: h.coat || '', note: '由V5.1查馬百科加入待買'
        }
      });
      if (r.ranch) APP.ranch = r.ranch;
      invalidateGraph(); APP.emit('ranch');
      toast(`✅ 單列 Upsert 加入待買：${h.nameJp} (${reg}・${h.coat || '未標'})`);
    } catch (err) { toast('❌ ' + err.message); }
  }));
}

APP.onChange((reason) => {
  if (['all', 'master', 'bootstrap', 'time', 'tab:encyclopedia'].includes(reason)) renderEncyclopedia();
});
