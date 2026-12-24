/**
 * WP10 2026 V5.1 — 分頁 2：🧬 實機校準選妃引擎＆41 欄牧場名冊
 * 完整還原：來源庫分流(🔒純繁殖/🏇日本/🌍外國)、時間軸、排除ST/純SP、近親過濾、
 *           含舊檔公馬、基準交配預估開關、綜合建議分、8格六角+4代樹展開、列表直接＋待買
 */

import { APP, gasCall, toast } from './api.js';
import {
  escHtml, normKey, getSchedParam, getOutcrossSiresList, getRareCoatCatalog,
  parseCoatInfo, renderCoatBadgesHtml, compareGojuon, classifyMasterSource,
  inferRegionFromCountry, renderHexStripHtml, renderPedigreeTreeHtml, invalidateGraph
} from './engine_graph.js';
import { calcBreedingV51 } from './engine_breeding.js';
import { openRanchModal } from './ui_ranch_modal.js';

const ST = {
  subTab: 'breed',
  sireKey: '',
  sireSearch: '',
  includeArchivedSires: false,
  pool: 'ranch_active',
  sourceSplit: 'ALL',     // ALL | BROOD | JP_RACE | OVERSEAS_RACE
  timeFilter: 'ALL',      // ALL | EDITABLE | BUY_NOW
  sysFilter: 'NO_ST',     // ALL | NO_ST | PURE_SP
  inbredFilter: 'PRESET', // ALL | PRESET | ZERO_ONLY
  coatFilter: 'ALL',
  sortBy: 'explosion',    // explosion | composite | kodashi | gojuon
  minKodashi: 0,
  yearMin: 1965,
  yearMax: 1990,
  simTop10: false,
  sim3C: false,
  estKijun: false,
  preferRareCoat: false,
  expandedKey: '',
  // Roster
  rcStatus: 'ACTIVE',
  rcSex: 'ALL',
  rcCoat: 'ALL',
  rcSort: 'year',
  rcQ: '',
  rcExpIdx: -1
};

function getSires() {
  const ranchSires = (APP.ranch || []).filter((h) => h.sex === '牡' && (ST.includeArchivedSires || !['舊檔封存', '已退役售出'].includes(h.ranchStatus)));
  const mMap = new Map();
  (APP.master || []).forEach((h) => { if (h.sex === '牡') mMap.set(normKey(h.nameJp), h); });
  const futureSires = [];
  getOutcrossSiresList(APP).forEach((o) => {
    if (ranchSires.some((r) => normKey(r.nameJp) === normKey(o.name))) return;
    const f = mMap.get(normKey(o.name));
    futureSires.push(f ? Object.assign({ _tag: `${o.trait}/${o.region}` }, f)
      : { nameJp: o.name, birthYear: o.birthYear || 1970, sex: '牡', subOutput: 7, region: o.region, _tag: `${o.trait}/${o.region}` });
  });
  return { ranchSires, futureSires };
}

function getDams() {
  const yr = APP.gameYear;
  const minEditY = APP.editWindow === 'BEFORE_APR' ? yr : yr + 1;
  let list = [];
  if (ST.pool === 'ranch_active') list = (APP.ranch || []).filter((h) => h.sex === '牝' && ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus));
  else if (ST.pool === 'ranch_wish') list = (APP.ranch || []).filter((h) => h.sex === '牝' && h.ranchStatus === '待買清單');
  else {
    const mk = Number(ST.minKodashi || getSchedParam('DEFAULT_BREED_MIN_KODASHI', 7, APP));
    list = (APP.master || []).filter((h) => {
      if (h.sex !== '牝') return false;
      const by = Number(h.birthYear || 0);
      if (by < ST.yearMin || by > ST.yearMax) return false;
      const ci = parseCoatInfo(h.coat, APP);
      if (Number(h.subOutput || 0) < mk && !ci.hits.some((x) => x.key === 'WHITE')) return false;
      const src = classifyMasterSource(h);
      if (ST.sourceSplit === 'BROOD' && !src.isBroodmareOnly) return false;
      if (ST.sourceSplit === 'JP_RACE' && (src.isBroodmareOnly || src.region !== 'JP')) return false;
      if (ST.sourceSplit === 'OVERSEAS_RACE' && (src.isBroodmareOnly || src.region === 'JP')) return false;
      if (ST.timeFilter === 'EDITABLE' && by < minEditY) return false;
      if (ST.timeFilter === 'BUY_NOW' && src.directBuyYear !== yr && by !== yr) return false;
      return true;
    });
  }
  if (ST.coatFilter !== 'ALL') {
    list = list.filter((h) => {
      const ci = parseCoatInfo(h.coat, APP);
      return ST.coatFilter === 'ANY_RARE' ? ci.isRare : ci.hits.some((x) => x.key === ST.coatFilter);
    });
  }
  return list;
}

export function renderRanch() {
  const pane = document.getElementById('pane-ranch');
  if (!pane) return;
  const rareCat = getRareCoatCatalog(APP);
  let bodyHtml = '';

  if (ST.subTab === 'breed') {
    const { ranchSires, futureSires } = getSires();
    const allSires = [...ranchSires, ...futureSires];
    let sire = null;
    if (APP.previewSire && ST.sireKey === '__PREVIEW__') sire = APP.previewSire;
    else sire = allSires.find((s) => `${s.nameJp}_${s.birthYear}` === ST.sireKey) || APP.previewSire || allSires[0] || null;
    if (sire && !ST.sireKey) ST.sireKey = sire === APP.previewSire ? '__PREVIEW__' : `${sire.nameJp}_${sire.birthYear}`;

    const dams = getDams();
    let rows = sire ? dams.map((d) => ({
      dam: d,
      src: classifyMasterSource(d),
      res: calcBreedingV51(sire, d, { preset: APP.preset, simTop10: ST.simTop10, simTripleCrown: ST.sim3C, estKijun: ST.estKijun }, APP)
    })) : [];

    rows = rows.filter(({ res }) => {
      if (ST.sysFilter === 'NO_ST' && res.hasBlockedST) return false;
      if (ST.sysFilter === 'PURE_SP' && res.damSysType !== 'SP') return false;
      if (ST.inbredFilter === 'ZERO_ONLY' && res.inbredPct > 0) return false;
      if (ST.inbredFilter === 'PRESET' && res.inbredPct > 0 && !res.isMiracleBlood) return false;
      return true;
    });

    rows.sort((a, b) => {
      if (ST.sortBy === 'gojuon') return compareGojuon(a.dam.nameJp, b.dam.nameJp);
      if (a.res.forbidden !== b.res.forbidden) return a.res.forbidden ? 1 : -1;
      if (ST.sortBy === 'composite') return b.res.compositeScore - a.res.compositeScore;
      if (ST.sortBy === 'kodashi') return (b.res.effKodashi - a.res.effKodashi) || (b.res.explosion - a.res.explosion);
      const diff = b.res.explosion - a.res.explosion;
      if (ST.preferRareCoat && Math.abs(diff) <= 2 && b.res.coatEval.heatScore !== a.res.coatEval.heatScore) {
        return b.res.coatEval.heatScore - a.res.coatEval.heatScore;
      }
      return diff || (b.res.compositeScore - a.res.compositeScore);
    });

    const masterSireHits = ST.sireSearch.trim().length >= 2
      ? (APP.master || []).filter((h) => h.sex === '牡' && (String(h.nameJp||'').includes(ST.sireSearch.trim()) || String(h.nameEn||'').toLowerCase().includes(ST.sireSearch.trim().toLowerCase()))).slice(0, 10)
      : [];

    bodyHtml = `
      <div class="card">
        <div class="grid-3">
          <div class="field"><label>選擇種牡馬（在籍 / 未來異質 / 主庫預演）</label>
            <select id="brSireSel">
              ${APP.previewSire ? `<optgroup label="🌍 主庫自選預演"><option value="__PREVIEW__" ${ST.sireKey==='__PREVIEW__'?'selected':''}>⚡ ${escHtml(APP.previewSire.nameJp)} (${APP.previewSire.birthYear})</option></optgroup>` : ''}
              <optgroup label="🏠 牧場種牡馬 (${ranchSires.length})">${ranchSires.map((s) => `<option value="${escHtml(s.nameJp)}_${s.birthYear}" ${ST.sireKey===`${s.nameJp}_${s.birthYear}`?'selected':''}>${escHtml(s.nameJp)} (${s.birthYear}・${s.ranchStatus})</option>`).join('')}</optgroup>
              <optgroup label="🌟 08表異質副系 (${futureSires.length})">${futureSires.map((s) => `<option value="${escHtml(s.nameJp)}_${s.birthYear}" ${ST.sireKey===`${s.nameJp}_${s.birthYear}`?'selected':''}>🌟 ${escHtml(s.nameJp)} (${s.birthYear}・${s._tag||''})</option>`).join('')}</optgroup>
            </select>
          </div>
          <div class="field"><label>🔍 搜尋 21,885 筆任一史實公馬預演</label><input type="text" id="brSireSearch" value="${escHtml(ST.sireSearch)}" placeholder="如 Mr. Prospector / Halo"></div>
          <div class="field"><label>候選母馬池＆排序</label>
            <div style="display:flex;gap:5px">
              <select id="brPool">
                <option value="ranch_active" ${ST.pool==='ranch_active'?'selected':''}>🏠 牧場在籍/現役</option>
                <option value="ranch_wish" ${ST.pool==='ranch_wish'?'selected':''}>🛒 待買清單</option>
                <option value="master" ${ST.pool==='master'?'selected':''}>🌍 全量史實庫</option>
              </select>
              <select id="brSort">
                <option value="explosion" ${ST.sortBy==='explosion'?'selected':''}>💥 爆發力</option>
                <option value="composite" ${ST.sortBy==='composite'?'selected':''}>⭐ 04綜合分</option>
                <option value="kodashi" ${ST.sortBy==='kodashi'?'selected':''}>💎 仔出優先</option>
                <option value="gojuon" ${ST.sortBy==='gojuon'?'selected':''}>🇯🇵 PS5五十音</option>
              </select>
            </div>
          </div>
        </div>
        ${masterSireHits.length ? `<div class="chip-bar" style="margin-top:6px">${masterSireHits.map((s) => `<button class="chip br-pick-m" data-name="${escHtml(s.nameJp)}" data-yr="${s.birthYear}">⚡ 預演 ${escHtml(s.nameJp)} (${s.birthYear})</button>`).join('')}</div>` : ''}

        ${ST.pool === 'master' ? `<div class="chip-bar" style="margin-top:8px">
          ${[['ALL','全部來源'],['BROOD','🔒純繁殖母馬庫(不可練高)'],['JP_RACE','🏇日本競賽馬(可練高)'],['OVERSEAS_RACE','🌍外國競賽馬(可練高)']].map(([k,l])=>`<button class="chip ${ST.sourceSplit===k?'active':''}" data-src="${k}">${l}</button>`).join('')}
          <select id="brTimeF" style="width:auto"><option value="ALL" ${ST.timeFilter==='ALL'?'selected':''}>全年代</option><option value="EDITABLE" ${ST.timeFilter==='EDITABLE'?'selected':''}>✏️本輪可Edit</option><option value="BUY_NOW" ${ST.timeFilter==='BUY_NOW'?'selected':''}>🛒今年開賣/直購</option></select>
          <span class="muted">仔≥</span><input type="number" id="brMinK" value="${ST.minKodashi || getSchedParam('DEFAULT_BREED_MIN_KODASHI', 7, APP)}" style="width:54px">
          <input type="number" id="brYMin" value="${ST.yearMin}" style="width:68px">~<input type="number" id="brYMax" value="${ST.yearMax}" style="width:68px">
        </div>` : ''}

        <div class="ctl-row" style="margin-top:7px">
          <select id="brSysF" style="width:auto"><option value="ALL" ${ST.sysFilter==='ALL'?'selected':''}>系統不限</option><option value="NO_ST" ${ST.sysFilter==='NO_ST'?'selected':''}>🧬排除ST黑名單</option><option value="PURE_SP" ${ST.sysFilter==='PURE_SP'?'selected':''}>⚡僅純SP母系</option></select>
          <select id="brInbF" style="width:auto"><option value="ALL" ${ST.inbredFilter==='ALL'?'selected':''}>近親不限</option><option value="PRESET" ${ST.inbredFilter==='PRESET'?'selected':''}>依劇本近親</option><option value="ZERO_ONLY" ${ST.inbredFilter==='ZERO_ONLY'?'selected':''}>嚴格0%異系</option></select>
          <select id="brCoatF" style="width:auto"><option value="ALL" ${ST.coatFilter==='ALL'?'selected':''}>全毛色</option><option value="ANY_RARE" ${ST.coatFilter==='ANY_RARE'?'selected':''}>✨5大稀有毛色</option>${rareCat.map((c)=>`<option value="${c.key}" ${ST.coatFilter===c.key?'selected':''}>${c.label}+${c.bonus}%</option>`).join('')}</select>
          <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="brIncArch" ${ST.includeArchivedSires?'checked':''} style="width:auto">含封存公馬</label>
          <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="brSimTop10" ${ST.simTop10?'checked':''} style="width:auto">模擬10傑(+6)</label>
          <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="brSim3C" ${ST.sim3C?'checked':''} style="width:auto">模擬父3冠</label>
          <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="brEstKj" ${ST.estKijun?'checked':''} style="width:auto">基準交配(預估+2)</label>
          <label style="font-size:11.5px;display:inline-flex;gap:3px;align-items:center"><input type="checkbox" id="brPrefCoat" ${ST.preferRareCoat?'checked':''} style="width:auto">🌈毛色熱潮優先</label>
        </div>
        ${sire ? `<div class="muted" style="font-size:11.5px">配對父馬：<strong>${escHtml(sire.nameJp)}</strong> (${sire.birthYear}) ${renderCoatBadgesHtml(sire.coat, true, APP)}｜劇本：<strong>${APP.preset}</strong>｜命中 <strong>${rows.length}</strong> 匹（顯示前 80）</div>` : ''}
      </div>

      <div class="tbl-wrap"><table>
        <thead><tr><th>母馬 / 來源 / 毛色</th><th>爆發 / 綜合</th><th>仔出 / 適性</th><th>成立細項（實機校準）</th><th>遺傳熱潮 / 警訊 / 操作</th></tr></thead>
        <tbody>
          ${rows.slice(0, 80).map(({ dam, src, res }, idx) => {
            const key = `${dam.nameJp}_${dam.birthYear}_${idx}`;
            const exp = ST.expandedKey === key;
            return `<tr>
              <td>
                <strong class="br-exp" data-k="${escHtml(key)}" style="cursor:pointer;color:var(--accent)">${escHtml(dam.nameJp)}</strong> <span class="muted">(${dam.birthYear})</span>
                <div style="margin-top:2px">
                  ${renderCoatBadgesHtml(dam.coat, true, APP)}
                  ${ST.pool==='master' ? `<span class="badge ${src.isBroodmareOnly?'b-warn':'b-purple'}">${src.isBroodmareOnly?`🔒純繁殖(直購${src.directBuyYear})`:`🏇${src.region}競賽馬`}</span>` : ''}
                </div>
                <div class="muted" style="font-size:11px">父:${escHtml(dam.sireRaw||'-')}｜${escHtml(dam.growth||'')}</div>
              </td>
              <td>
                ${res.forbidden ? '<span class="badge b-danger">⛔種付不可</span>' : `<div style="font-size:17px;font-weight:800;color:${res.explosion>=22?'var(--gold)':res.explosion>=15?'var(--green)':'var(--accent)'}">${res.explosion}</div><div class="muted" style="font-size:11px">綜:${res.compositeScore}</div>`}
              </td>
              <td><strong>${res.effKodashi}</strong><div class="muted" style="font-size:11px">瞬${dam.shun||0}/持${dam.ji||0}/消${dam.sho||0}</div></td>
              <td>
                <span class="badge ${res.damSysType==='ST'?'b-st':'b-sp'}">${escHtml(res.damSysName)}(${res.damSysType})</span>
                <span class="muted" style="font-size:11px"> 近親:${res.inbredPct}%</span>
                <div class="muted" style="font-size:11px;margin-top:2px">${res.breakdown.join(' ・ ') || '基礎配對'}</div>
                ${res.adviceBadges.map((a) => `<span class="badge b-ok" style="margin-top:2px">${escHtml(a)}</span>`).join(' ')}
              </td>
              <td>
                ${res.warnings.map((w) => `<div style="color:var(--red);font-size:11px">${escHtml(w)}</div>`).join('')}
                ${res.coatEval.notes.map((n) => `<div style="color:var(--gold);font-size:11px">${escHtml(n)}</div>`).join('')}
                <div style="margin-top:4px;display:flex;gap:4px">
                  <button class="btn sm br-exp" data-k="${escHtml(key)}">${exp?'▲收合':'🧬血統/能力'}</button>
                  ${ST.pool==='master' ? `<button class="btn sm success br-add-wish" data-i="${idx}">＋待買</button>` : ''}
                </div>
              </td>
            </tr>
            ${exp ? `<tr><td colspan="5" style="background:rgba(15,23,42,0.8)">${renderHexStripHtml(dam)}${renderPedigreeTreeHtml(dam, APP)}</td></tr>` : ''}`;
          }).join('') || '<tr><td colspan="5" class="muted">查無符合條件母馬。</td></tr>'}
        </tbody>
      </table></div>
    `;
  } else {
    // 41-Col Ranch Roster with sex filter, accordion 8-hex + 4-gen tree, single-row Upsert editor
    let list = (APP.ranch || []).map((h, i) => ({ h, idx: i }));
    if (ST.rcStatus === 'ACTIVE') list = list.filter(({ h }) => ['幼駒', '現役中', '在籍中', '🌟未來副系種馬'].includes(h.ranchStatus));
    else if (ST.rcStatus !== 'ALL') list = list.filter(({ h }) => h.ranchStatus === ST.rcStatus);
    if (ST.rcSex !== 'ALL') list = list.filter(({ h }) => h.sex === ST.rcSex);
    if (ST.rcCoat === 'ANY_RARE') list = list.filter(({ h }) => parseCoatInfo(h.coat, APP).isRare);
    else if (ST.rcCoat !== 'ALL') list = list.filter(({ h }) => parseCoatInfo(h.coat, APP).hits.some((x) => x.key === ST.rcCoat));
    if (ST.rcQ.trim()) {
      const q = ST.rcQ.trim().toLowerCase();
      list = list.filter(({ h }) => String(h.nameJp||'').toLowerCase().includes(q) || String(h.sireRaw||'').toLowerCase().includes(q) || String(h.note||'').toLowerCase().includes(q));
    }
    list.sort((a, b) => ST.rcSort === 'gojuon' ? compareGojuon(a.h.nameJp, b.h.nameJp) : (Number(b.h.birthYear) - Number(a.h.birthYear)));

    bodyHtml = `
      <div class="card">
        <div class="ctl-row">
          <input type="text" id="rcQ" value="${escHtml(ST.rcQ)}" placeholder="搜尋馬名/父馬/備註" style="max-width:190px">
          <select id="rcStatus" style="width:auto">
            <option value="ACTIVE" ${ST.rcStatus==='ACTIVE'?'selected':''}>現行在籍/現役/幼駒</option>
            <option value="待買清單" ${ST.rcStatus==='待買清單'?'selected':''}>🛒待買清單</option>
            <option value="🌟未來副系種馬" ${ST.rcStatus==='🌟未來副系種馬'?'selected':''}>🌟未來副系</option>
            <option value="ALL" ${ST.rcStatus==='ALL'?'selected':''}>全部 (${(APP.ranch||[]).length})</option>
          </select>
          <select id="rcSex" style="width:auto"><option value="ALL" ${ST.rcSex==='ALL'?'selected':''}>牡+牝</option><option value="牝" ${ST.rcSex==='牝'?'selected':''}>牝</option><option value="牡" ${ST.rcSex==='牡'?'selected':''}>牡</option></select>
          <select id="rcCoat" style="width:auto"><option value="ALL" ${ST.rcCoat==='ALL'?'selected':''}>全毛色</option><option value="ANY_RARE" ${ST.rcCoat==='ANY_RARE'?'selected':''}>✨5大稀有</option>${rareCat.map((c)=>`<option value="${c.key}" ${ST.rcCoat===c.key?'selected':''}>${c.label}</option>`).join('')}</select>
          <select id="rcSort" style="width:auto"><option value="year" ${ST.rcSort==='year'?'selected':''}>生年新→舊</option><option value="gojuon" ${ST.rcSort==='gojuon'?'selected':''}>🇯🇵PS5五十音</option></select>
          <button class="btn primary" id="rcAddBtn">➕ 新增馬匹</button>
          <button class="btn warn" id="rcRepairBtn">🚀 一鍵補全基因/毛色</button>
        </div>
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>馬名 / 生年</th><th>狀態 / 區</th><th>毛色 (41欄)</th><th>仔出 / 瞬持消</th><th>父馬 / 備註</th><th>操作</th></tr></thead>
        <tbody>
          ${list.map(({ h, idx }) => {
            const open = ST.rcExpIdx === idx;
            return `<tr>
              <td><strong>${escHtml(h.nameJp)}</strong> <span class="muted">(${h.birthYear} ${h.sex})</span></td>
              <td><span class="badge b-sp">${escHtml(h.ranchStatus)}</span> <span class="muted">${escHtml(h.region||'JP')}</span></td>
              <td>${renderCoatBadgesHtml(h.coat, true, APP) || '<span class="muted">-</span>'}</td>
              <td><strong>${h.subOutput||0}</strong> <span class="muted">(${h.shun||0}/${h.ji||0}/${h.sho||0})</span></td>
              <td><div style="font-size:11.5px">${escHtml(h.sireRaw||'-')}</div><div class="muted" style="font-size:11px">${escHtml(String(h.note||'').slice(0,55))}</div></td>
              <td style="white-space:nowrap">
                <button class="btn sm rc-exp" data-idx="${idx}">${open?'▲':'🧬'}</button>
                <button class="btn sm rc-edit" data-idx="${idx}">✏️編輯</button>
              </td>
            </tr>
            ${open ? `<tr><td colspan="6" style="background:rgba(15,23,42,0.8)">${renderHexStripHtml(h)}${renderPedigreeTreeHtml(h, APP)}</td></tr>` : ''}`;
          }).join('')}
        </tbody>
      </table></div>
    `;
  }

  pane.innerHTML = `
    <div class="chip-bar">
      <button class="chip ${ST.subTab==='breed'?'active':''}" id="subBreed">🧬 實機校準選妃引擎</button>
      <button class="chip ${ST.subTab==='roster'?'active':''}" id="subRoster">🏡 41 欄牧場名冊 (${(APP.ranch||[]).length})</button>
    </div>
    ${bodyHtml}
  `;

  pane.querySelector('#subBreed').addEventListener('click', () => { ST.subTab = 'breed'; renderRanch(); });
  pane.querySelector('#subRoster').addEventListener('click', () => { ST.subTab = 'roster'; renderRanch(); });

  if (ST.subTab === 'breed') {
    const bind = (id, ev, fn) => pane.querySelector(id)?.addEventListener(ev, (e) => { fn(e); renderRanch(); });
    bind('#brSireSel', 'change', (e) => { ST.sireKey = e.target.value; });
    bind('#brSireSearch', 'input', (e) => { ST.sireSearch = e.target.value; });
    bind('#brPool', 'change', (e) => { ST.pool = e.target.value; });
    bind('#brSort', 'change', (e) => { ST.sortBy = e.target.value; });
    bind('#brTimeF', 'change', (e) => { ST.timeFilter = e.target.value; });
    bind('#brMinK', 'change', (e) => { ST.minKodashi = Number(e.target.value) || 0; });
    bind('#brYMin', 'change', (e) => { ST.yearMin = Number(e.target.value) || 1960; });
    bind('#brYMax', 'change', (e) => { ST.yearMax = Number(e.target.value) || 2005; });
    bind('#brSysF', 'change', (e) => { ST.sysFilter = e.target.value; });
    bind('#brInbF', 'change', (e) => { ST.inbredFilter = e.target.value; });
    bind('#brCoatF', 'change', (e) => { ST.coatFilter = e.target.value; });
    bind('#brIncArch', 'change', (e) => { ST.includeArchivedSires = e.target.checked; });
    bind('#brSimTop10', 'change', (e) => { ST.simTop10 = e.target.checked; });
    bind('#brSim3C', 'change', (e) => { ST.sim3C = e.target.checked; });
    bind('#brEstKj', 'change', (e) => { ST.estKijun = e.target.checked; });
    bind('#brPrefCoat', 'change', (e) => { ST.preferRareCoat = e.target.checked; });
    pane.querySelectorAll('[data-src]').forEach((b) => b.addEventListener('click', () => { ST.sourceSplit = b.dataset.src; renderRanch(); }));
    pane.querySelectorAll('.br-pick-m').forEach((b) => b.addEventListener('click', () => {
      const f = (APP.master || []).find((h) => h.nameJp === b.dataset.name && Number(h.birthYear) === Number(b.dataset.yr));
      if (f) { APP.previewSire = f; ST.sireKey = '__PREVIEW__'; ST.sireSearch = ''; renderRanch(); toast(`⚡ 已預演父馬：${f.nameJp}`); }
    }));
    pane.querySelectorAll('.br-exp').forEach((el) => el.addEventListener('click', () => {
      ST.expandedKey = ST.expandedKey === el.dataset.k ? '' : el.dataset.k; renderRanch();
    }));
    // Direct ＋待買 from master breeding table (single-row Upsert)
    const damsShown = getDams();
    pane.querySelectorAll('.br-add-wish').forEach((b) => b.addEventListener('click', async () => {
      const rowEl = b.closest('tr');
      const nameTxt = rowEl?.querySelector('strong.br-exp')?.textContent?.trim();
      const dam = damsShown.find((d) => d.nameJp === nameTxt);
      if (!dam) return;
      const reg = inferRegionFromCountry(dam.birthCountry || dam.country);
      try {
        const r = await gasCall('upsertRanchHorse', {
          horse: {
            nameJp: dam.nameJp, birthYear: Number(dam.birthYear) || APP.gameYear, sex: '牝',
            sireRaw: dam.sireRaw || '', damRaw: dam.damRaw || '', subOutput: Number(dam.subOutput) || 0,
            shun: Number(dam.shun) || 0, ji: Number(dam.ji) || 0, sho: Number(dam.sho) || 0,
            factorsRaw: Array.isArray(dam.factors) ? dam.factors.join(' ') : '',
            ranchStatus: '待買清單', editLocation: '競走馬Edit', region: reg, coat: dam.coat || '', note: '由V5.1選妃加入待買'
          }
        });
        if (r.ranch) APP.ranch = r.ranch;
        invalidateGraph(); APP.emit('ranch');
        toast(`✅ 已加入待買：${dam.nameJp} (${reg}・${dam.coat || '未標'})`);
      } catch (err) { toast('❌ ' + err.message); }
    }));
  } else {
    const bind = (id, ev, fn) => pane.querySelector(id)?.addEventListener(ev, (e) => { fn(e); renderRanch(); });
    bind('#rcQ', 'input', (e) => { ST.rcQ = e.target.value; });
    bind('#rcStatus', 'change', (e) => { ST.rcStatus = e.target.value; });
    bind('#rcSex', 'change', (e) => { ST.rcSex = e.target.value; });
    bind('#rcCoat', 'change', (e) => { ST.rcCoat = e.target.value; });
    bind('#rcSort', 'change', (e) => { ST.rcSort = e.target.value; });
    pane.querySelector('#rcAddBtn')?.addEventListener('click', () => openRanchModal(null, -1));
    pane.querySelector('#rcRepairBtn')?.addEventListener('click', async () => {
      try { toast('🚀 執行一鍵補全中...'); const r = await gasCall('runRepair'); if (r.ranch) APP.ranch = r.ranch; invalidateGraph(); APP.emit('all'); toast(r.msg || '✅ 完成'); } catch (e) { toast('❌ ' + e.message); }
    });
    pane.querySelectorAll('.rc-exp').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.idx); ST.rcExpIdx = ST.rcExpIdx === i ? -1 : i; renderRanch(); }));
    pane.querySelectorAll('.rc-edit').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.idx); openRanchModal(APP.ranch[i], i); }));
  }
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'master', 'ranch', 'preset', 'time', 'tab:ranch'].includes(reason)) {
    if (['ranch', 'master', 'bootstrap'].includes(reason)) invalidateGraph();
    renderRanch();
  }
});
