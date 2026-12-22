/**
 * WP10 2026 V5.0 PWA — 分頁 2：🧬 選妃引擎（含異質/主庫預演＋稀有毛色遺傳）＆ 41 欄牧場名冊
 */

import { APP, gasCall, toast } from './api.js';
import {
  escHtml, normKey, getSchedParam, getOutcrossSiresList, getRareCoatCatalog,
  parseCoatInfo, renderCoatBadgesHtml, calcBreedingV5, compareGojuon, invalidateGraph
} from './engine.js';

const STATE = {
  subTab: 'breed',
  sireKey: '',
  preset: 'presetA',
  pool: 'ranch_active',
  sortBy: 'explosion',
  coatFilter: 'ALL',
  minKodashi: 0,
  yearMin: 1965,
  yearMax: 1990,
  simTop10: false,
  simTripleCrown: false,
  preferRareCoat: false,
  ranchStatusFilter: 'ACTIVE',
  ranchCoatFilter: 'ALL',
  ranchSort: 'year',
  ranchSearch: '',
  sireSearch: ''
};

function getCandidateSires() {
  const ranchSires = (APP.ranch || []).filter((h) => h.sex === '牡' && !['舊檔封存', '已退役售出'].includes(h.ranchStatus));
  const outcrossCfg = getOutcrossSiresList();
  const futureSires = [];
  const masterMap = new Map();
  (APP.master || []).forEach((h) => {
    if (h.sex === '牡') masterMap.set(normKey(h.nameJp), h);
  });

  outcrossCfg.forEach((o) => {
    const inRanch = ranchSires.some((r) => normKey(r.nameJp) === normKey(o.name));
    if (inRanch) return;
    const found = masterMap.get(normKey(o.name));
    futureSires.push(found
      ? Object.assign({ _group: 'future', _tag: `${o.trait}/${o.region}` }, found)
      : { nameJp: o.name, birthYear: o.birthYear || 1970, sex: '牡', sireRaw: '', damRaw: '', subOutput: 7, region: o.region, _group: 'future', _tag: `${o.trait}/${o.region}` }
    );
  });

  return { ranchSires, futureSires };
}

function resolveSelectedSire(ranchSires, futureSires) {
  if (APP.previewSire && STATE.sireKey === '__PREVIEW__') return APP.previewSire;
  const all = [...ranchSires, ...futureSires];
  const hit = all.find((s) => `${s.nameJp}_${s.birthYear}` === STATE.sireKey);
  if (hit) return hit;
  if (APP.previewSire) { STATE.sireKey = '__PREVIEW__'; return APP.previewSire; }
  if (all.length > 0) { STATE.sireKey = `${all[0].nameJp}_${all[0].birthYear}`; return all[0]; }
  return null;
}

function getCandidateDams() {
  let list = [];
  if (STATE.pool === 'ranch_active') {
    list = (APP.ranch || []).filter((h) => h.sex === '牝' && ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus));
  } else if (STATE.pool === 'ranch_wish') {
    list = (APP.ranch || []).filter((h) => h.sex === '牝' && h.ranchStatus === '待買清單');
  } else {
    const minK = Number(STATE.minKodashi) || 0;
    list = (APP.master || []).filter((h) =>
      h.sex === '牝' &&
      Number(h.subOutput || 0) >= minK &&
      Number(h.birthYear || 0) >= STATE.yearMin &&
      Number(h.birthYear || 0) <= STATE.yearMax
    );
  }
  if (STATE.coatFilter !== 'ALL') {
    list = list.filter((h) => {
      const ci = parseCoatInfo(h.coat);
      if (STATE.coatFilter === 'ANY_RARE') return ci.isRare;
      return ci.hits.some((x) => x.key === STATE.coatFilter);
    });
  }
  return list;
}

function openRanchModal(horseObj = null, idx = -1) {
  const isNew = idx < 0;
  const h = horseObj ? Object.assign({}, horseObj) : {
    nameJp: '', birthYear: APP.gameYear, sex: '牝', sireRaw: '', damRaw: '',
    subOutput: 7, shun: 5, ji: 5, sho: 4, factorsRaw: '', valuationWan: 0,
    rivalBonus: '無', ranchStatus: '在籍中', editLocation: '自家架空',
    hasTripleCrown: false, facilityTop10: '', vitality: 0, dramaFactor: '',
    region: 'JP', uniqueTrait: '', coat: '', note: ''
  };
  const ci = parseCoatInfo(h.coat);
  const baseCoatVal = ci.baseCoat && !ci.baseCoat.includes('派手') ? ci.baseCoat : '';

  const body = document.getElementById('editModalBody');
  body.innerHTML = `
    <div class="card-hd">
      <div class="card-title">${isNew ? '➕ 新增牧場馬匹（41 欄含毛色）' : '✏️ 編輯：' + escHtml(h.nameJp)}</div>
      <button class="btn sm" id="mClose">✕</button>
    </div>
    <div class="grid-3">
      <div class="field"><label>馬名 *</label><input type="text" id="rmName" value="${escHtml(h.nameJp)}"></div>
      <div class="field"><label>生年</label><input type="number" id="rmYear" value="${h.birthYear || APP.gameYear}"></div>
      <div class="field"><label>性別</label><select id="rmSex"><option value="牝" ${h.sex==='牝'?'selected':''}>牝</option><option value="牡" ${h.sex==='牡'?'selected':''}>牡</option></select></div>
      <div class="field"><label>父馬名</label><input type="text" id="rmSire" value="${escHtml(h.sireRaw||'')}"></div>
      <div class="field"><label>母馬名</label><input type="text" id="rmDam" value="${escHtml(h.damRaw||'')}"></div>
      <div class="field"><label>狀態標籤</label>
        <select id="rmStatus">${['幼駒','現役中','在籍中','待買清單','🌟未來副系種馬','舊檔封存','已退役售出'].map((s)=>`<option ${h.ranchStatus===s?'selected':''}>${s}</option>`).join('')}</select>
      </div>
      <div class="field"><label>仔出</label><input type="number" step="0.5" id="rmSub" value="${h.subOutput||0}"></div>
      <div class="field"><label>瞬 / 持 / 消</label>
        <div style="display:flex;gap:4px">
          <input type="number" id="rmShun" value="${h.shun||0}" placeholder="瞬">
          <input type="number" id="rmJi" value="${h.ji||0}" placeholder="持">
          <input type="number" id="rmSho" value="${h.sho||0}" placeholder="消">
        </div>
      </div>
      <div class="field"><label>因子</label><input type="text" id="rmFac" value="${escHtml(h.factorsRaw||'')}"></div>
      <div class="field"><label>繫養地</label>
        <select id="rmReg">${['JP','EU','US'].map((r)=>`<option ${(h.region||'JP')===r?'selected':''}>${r}</option>`).join('')}</select>
      </div>
      <div class="field"><label>Edit 位置</label>
        <select id="rmEdit">${['自家架空','競走馬Edit','繁殖牝馬Edit','史實無改'].map((x)=>`<option ${h.editLocation===x?'selected':''}>${x}</option>`).join('')}</select>
      </div>
      <div class="field"><label>10傑 / 施設Lv</label>
        <select id="rmTop10">${['','Lv0','Lv1','Lv2','Lv3','10傑Lv3(+6)'].map((x)=>`<option ${(h.facilityTop10||'')===x?'selected':''}>${x||'未設定'}</option>`).join('')}</select>
      </div>
      <div class="field"><label>基礎毛色（41欄 AO）</label>
        <select id="rmCoatBase">
          <option value="">未設定</option>
          ${['白毛','尾花栗毛','尾花栃栗毛','芦毛','鹿毛','黒鹿毛','青鹿毛','青毛','栗毛','栃栗毛'].map((c)=>`<option value="${c}" ${baseCoatVal===c?'selected':''}>${c}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>特殊花紋（先天 +20%）</label>
        <label style="display:flex;align-items:center;gap:6px;padding:7px;background:var(--bg);border:1px solid var(--border);border-radius:8px;cursor:pointer">
          <input type="checkbox" id="rmCoatFlashy" ${ci.isFlashy?'checked':''} style="width:auto">
          <span>🌟 持有「派手な毛色」(+20%)</span>
        </label>
      </div>
      <div class="field"><label>三冠 / 活力</label>
        <div style="display:flex;gap:8px;align-items:center;padding-top:4px">
          <label style="display:flex;align-items:center;gap:4px"><input type="checkbox" id="rm3C" ${h.hasTripleCrown?'checked':''} style="width:auto"> 3冠(+4)</label>
          <input type="number" id="rmVit" value="${h.vitality||0}" min="0" max="10" style="width:65px" title="母馬活力(滿10觸發)">
        </div>
      </div>
    </div>
    <div class="field" style="margin-top:8px"><label>備註</label><input type="text" id="rmNote" value="${escHtml(h.note||'')}"></div>
    <div class="ctl-row" style="margin-top:12px;justify-content:flex-end">
      ${!isNew ? '<button class="btn danger" id="rmDel">🗑️ 刪除</button>' : ''}
      <button class="btn primary" id="rmSave">💾 儲存回寫 01 表</button>
    </div>
  `;
  const modal = document.getElementById('editModal');
  modal.classList.add('open');

  body.querySelector('#mClose').addEventListener('click', () => modal.classList.remove('open'));
  body.querySelector('#rmSave').addEventListener('click', async () => {
    const nm = body.querySelector('#rmName').value.trim();
    if (!nm) return toast('請填寫馬名');
    const baseC = body.querySelector('#rmCoatBase').value;
    const isFl = body.querySelector('#rmCoatFlashy').checked;
    const coatCombined = isFl ? (baseC ? `${baseC}｜派手な毛色` : '派手な毛色') : baseC;

    const updated = Object.assign({}, h, {
      nameJp: nm,
      birthYear: Number(body.querySelector('#rmYear').value) || APP.gameYear,
      sex: body.querySelector('#rmSex').value,
      sireRaw: body.querySelector('#rmSire').value.trim(),
      damRaw: body.querySelector('#rmDam').value.trim(),
      ranchStatus: body.querySelector('#rmStatus').value,
      subOutput: Number(body.querySelector('#rmSub').value) || 0,
      shun: Number(body.querySelector('#rmShun').value) || 0,
      ji: Number(body.querySelector('#rmJi').value) || 0,
      sho: Number(body.querySelector('#rmSho').value) || 0,
      factorsRaw: body.querySelector('#rmFac').value.trim(),
      region: body.querySelector('#rmReg').value,
      editLocation: body.querySelector('#rmEdit').value,
      facilityTop10: body.querySelector('#rmTop10').value === '未設定' ? '' : body.querySelector('#rmTop10').value,
      hasTripleCrown: body.querySelector('#rm3C').checked,
      vitality: Number(body.querySelector('#rmVit').value) || 0,
      coat: coatCombined,
      note: body.querySelector('#rmNote').value.trim()
    });
    if (isNew) APP.ranch.push(updated);
    else APP.ranch[idx] = updated;
    invalidateGraph();
    modal.classList.remove('open');
    try {
      await gasCall('saveRanch', { ranchList: APP.ranch });
      APP.emit('ranch');
      toast(`✅ 已儲存 ${nm} 並同步至 01 表（含 41 欄毛色）`);
    } catch (err) { toast('❌ 儲存失敗：' + err.message); }
  });

  body.querySelector('#rmDel')?.addEventListener('click', async () => {
    if (!confirm(`確定從 01 表刪除 ${h.nameJp}？`)) return;
    APP.ranch.splice(idx, 1);
    invalidateGraph();
    modal.classList.remove('open');
    try {
      await gasCall('saveRanch', { ranchList: APP.ranch });
      APP.emit('ranch');
      toast(`🗑️ 已刪除 ${h.nameJp}`);
    } catch (err) { toast('❌ 刪除失敗：' + err.message); }
  });
}

export function renderRanch() {
  const pane = document.getElementById('pane-ranch');
  if (!pane) return;

  const { ranchSires, futureSires } = getCandidateSires();
  const selectedSire = resolveSelectedSire(ranchSires, futureSires);
  const rareCat = getRareCoatCatalog();

  let contentHtml = '';
  if (STATE.subTab === 'breed') {
    const dams = getCandidateDams();
    const results = selectedSire ? dams.map((d) => ({
      dam: d,
      res: calcBreedingV5(selectedSire, d, {
        preset: STATE.preset,
        simTop10: STATE.simTop10,
        simTripleCrown: STATE.simTripleCrown
      })
    })) : [];

    results.sort((a, b) => {
      if (STATE.sortBy === 'gojuon') return compareGojuon(a.dam.nameJp, b.dam.nameJp);
      if (a.res.forbidden !== b.res.forbidden) return a.res.forbidden ? 1 : -1;
      if (STATE.sortBy === 'kodashi') {
        if (b.res.effKodashi !== a.res.effKodashi) return b.res.effKodashi - a.res.effKodashi;
        return b.res.explosion - a.res.explosion;
      }
      const expDiff = b.res.explosion - a.res.explosion;
      if (STATE.preferRareCoat && Math.abs(expDiff) <= 2) {
        if (b.res.coatEval.heatScore !== a.res.coatEval.heatScore) return b.res.coatEval.heatScore - a.res.coatEval.heatScore;
      }
      if (expDiff !== 0) return expDiff;
      return b.res.effKodashi - a.res.effKodashi;
    });

    const masterSireHits = STATE.sireSearch.trim().length >= 2
      ? (APP.master || []).filter((h) => h.sex === '牡' && (String(h.nameJp||'').includes(STATE.sireSearch.trim()) || String(h.nameEn||'').toLowerCase().includes(STATE.sireSearch.trim().toLowerCase()))).slice(0, 12)
      : [];

    contentHtml = `
      <div class="card">
        <div class="grid-3">
          <div class="field">
            <label>選擇種牡馬（在籍 / 未來異質 / 主庫預演）</label>
            <select id="brSireSel">
              ${APP.previewSire ? `<optgroup label="🌍 主庫自選預演公馬"><option value="__PREVIEW__" ${STATE.sireKey==='__PREVIEW__'?'selected':''}>⚡ ${escHtml(APP.previewSire.nameJp)} (${APP.previewSire.birthYear})</option></optgroup>` : ''}
              <optgroup label="🏠 牧場在籍／現役種馬 (${ranchSires.length})">
                ${ranchSires.map((s) => `<option value="${escHtml(s.nameJp)}_${s.birthYear}" ${STATE.sireKey===`${s.nameJp}_${s.birthYear}`?'selected':''}>${escHtml(s.nameJp)} (${s.birthYear}・${s.ranchStatus})</option>`).join('')}
              </optgroup>
              <optgroup label="🌟 08表未來異質／副系種馬 (${futureSires.length})">
                ${futureSires.map((s) => `<option value="${escHtml(s.nameJp)}_${s.birthYear}" ${STATE.sireKey===`${s.nameJp}_${s.birthYear}`?'selected':''}>🌟 ${escHtml(s.nameJp)} (${s.birthYear}・${s._tag||''})</option>`).join('')}
              </optgroup>
            </select>
          </div>
          <div class="field">
            <label>🔍 搜尋主庫 21,885 筆任一公馬直接預演</label>
            <input type="text" id="brSireSearch" value="${escHtml(STATE.sireSearch)}" placeholder="輸入日/英文公馬名，如 Halo / Secretariat">
          </div>
          <div class="field">
            <label>候選母馬池＆排序</label>
            <div style="display:flex;gap:6px">
              <select id="brPool">
                <option value="ranch_active" ${STATE.pool==='ranch_active'?'selected':''}>🏠 牧場在籍/現役母馬</option>
                <option value="ranch_wish" ${STATE.pool==='ranch_wish'?'selected':''}>🛒 待買清單母馬</option>
                <option value="master" ${STATE.pool==='master'?'selected':''}>🌍 全量主庫史實母馬</option>
              </select>
              <select id="brSort">
                <option value="explosion" ${STATE.sortBy==='explosion'?'selected':''}>💥 爆發力優先</option>
                <option value="kodashi" ${STATE.sortBy==='kodashi'?'selected':''}>💎 仔出優先</option>
                <option value="gojuon" ${STATE.sortBy==='gojuon'?'selected':''}>🇯🇵 PS5五十音順</option>
              </select>
            </div>
          </div>
        </div>
        ${masterSireHits.length > 0 ? `<div class="chip-bar" style="margin-top:8px">${masterSireHits.map((s) => `<button class="chip br-pick-master" data-name="${escHtml(s.nameJp)}" data-yr="${s.birthYear}">⚡ 預演 ${escHtml(s.nameJp)} (${s.birthYear}) ${s.coat||''}</button>`).join('')}</div>` : ''}

        <div class="ctl-row" style="margin-top:10px">
          <select id="brPreset" style="width:auto">
            <option value="presetA" ${STATE.preset==='presetA'?'selected':''}>劇本A：建系衝刺</option>
            <option value="presetB" ${STATE.preset==='presetB'?'selected':''}>劇本B：造神爆發</option>
            <option value="presetC" ${STATE.preset==='presetC'?'selected':''}>劇本C：泥地特化</option>
          </select>
          <select id="brCoatFilter" style="width:auto">
            <option value="ALL" ${STATE.coatFilter==='ALL'?'selected':''}>全部毛色</option>
            <option value="ANY_RARE" ${STATE.coatFilter==='ANY_RARE'?'selected':''}>✨ 僅顯示5大先天稀有毛色</option>
            ${rareCat.map((c) => `<option value="${c.key}" ${STATE.coatFilter===c.key?'selected':''}>${c.label} (+${c.bonus}%)</option>`).join('')}
          </select>
          ${STATE.pool === 'master' ? `
            <span class="muted">最低仔出</span><input type="number" id="brMinK" value="${STATE.minKodashi || getSchedParam('DEFAULT_BREED_MIN_KODASHI', 7)}" style="width:62px">
            <span class="muted">生年</span><input type="number" id="brYMin" value="${STATE.yearMin}" style="width:72px">~<input type="number" id="brYMax" value="${STATE.yearMax}" style="width:72px">
          ` : ''}
          <label style="display:inline-flex;align-items:center;gap:4px;font-size:12.5px"><input type="checkbox" id="brSimTop10" ${STATE.simTop10?'checked':''} style="width:auto">模擬10傑Lv3(+6)</label>
          <label style="display:inline-flex;align-items:center;gap:4px;font-size:12.5px"><input type="checkbox" id="brSim3C" ${STATE.simTripleCrown?'checked':''} style="width:auto">模擬3冠(+4)</label>
          <label style="display:inline-flex;align-items:center;gap:4px;font-size:12.5px"><input type="checkbox" id="brPreferCoat" ${STATE.preferRareCoat?'checked':''} style="width:auto">🌈 稀有毛色熱潮優先</label>
        </div>
        ${selectedSire ? `<div class="muted" style="font-size:12px">目前配對父馬：<strong>${escHtml(selectedSire.nameJp)}</strong> (${selectedSire.birthYear}) ${renderCoatBadgesHtml(selectedSire.coat, true)}｜共評估 <strong>${results.length}</strong> 匹母馬（顯示前 80 筆）</div>` : ''}
      </div>

      <div class="tbl-wrap">
        <table>
          <thead><tr><th>母馬（毛色與生年）</th><th>爆發力</th><th>實效仔出</th><th>系統＆成立細項</th><th>遺傳熱潮／警訊</th></tr></thead>
          <tbody>
            ${results.slice(0, 80).map(({ dam, res }) => `<tr>
              <td>
                <strong>${escHtml(dam.nameJp)}</strong> <span class="muted">(${dam.birthYear})</span>
                <div style="margin-top:2px">${renderCoatBadgesHtml(dam.coat, true)} <span class="muted" style="font-size:11px">父:${escHtml(dam.sireRaw||'')}</span></div>
              </td>
              <td>${res.forbidden ? '<span class="badge b-danger">⛔ 種付不可</span>' : `<span style="font-size:17px;font-weight:800;color:${res.explosion>=20?'var(--gold)':res.explosion>=14?'var(--green)':'var(--accent)'}">${res.explosion}</span>`}</td>
              <td><strong>${res.effKodashi}</strong><div class="muted" style="font-size:11px">瞬${dam.shun||0}/持${dam.ji||0}/消${dam.sho||0}</div></td>
              <td>
                <span class="badge ${res.damSysType==='ST'?'b-st':'b-sp'}">${escHtml(res.damSysName)} (${res.damSysType})</span>
                <div class="muted" style="font-size:11.5px;margin-top:3px">${res.breakdown.join(' ・ ') || '無特殊配合'}</div>
              </td>
              <td>
                ${res.warnings.map((w) => `<div style="color:var(--red);font-size:11.5px">${escHtml(w)}</div>`).join('')}
                ${res.coatEval.notes.map((n) => `<div style="color:var(--gold);font-size:11.5px">${escHtml(n)}</div>`).join('')}
              </td>
            </tr>`).join('') || '<tr><td colspan="5" class="muted">尚無符合條件之候選母馬，請先同步試算表或放寬篩選條件。</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  } else {
    // 41-Col Ranch Roster
    let list = (APP.ranch || []).map((h, i) => ({ h, idx: i }));
    if (STATE.ranchStatusFilter === 'ACTIVE') list = list.filter(({ h }) => ['幼駒', '現役中', '在籍中', '🌟未來副系種馬'].includes(h.ranchStatus));
    else if (STATE.ranchStatusFilter !== 'ALL') list = list.filter(({ h }) => h.ranchStatus === STATE.ranchStatusFilter);
    if (STATE.ranchCoatFilter === 'ANY_RARE') list = list.filter(({ h }) => parseCoatInfo(h.coat).isRare);
    else if (STATE.ranchCoatFilter !== 'ALL') list = list.filter(({ h }) => parseCoatInfo(h.coat).hits.some((x) => x.key === STATE.ranchCoatFilter));
    if (STATE.ranchSearch.trim()) {
      const q = STATE.ranchSearch.trim().toLowerCase();
      list = list.filter(({ h }) => String(h.nameJp||'').toLowerCase().includes(q) || String(h.sireRaw||'').toLowerCase().includes(q) || String(h.note||'').toLowerCase().includes(q));
    }
    list.sort((a, b) => STATE.ranchSort === 'gojuon' ? compareGojuon(a.h.nameJp, b.h.nameJp) : (Number(b.h.birthYear) - Number(a.h.birthYear)));

    contentHtml = `
      <div class="card">
        <div class="ctl-row">
          <input type="text" id="rcSearch" value="${escHtml(STATE.ranchSearch)}" placeholder="搜尋馬名 / 父馬 / 備註" style="max-width:200px">
          <select id="rcStatus" style="width:auto">
            <option value="ACTIVE" ${STATE.ranchStatusFilter==='ACTIVE'?'selected':''}>現行在籍/現役/幼駒</option>
            <option value="待買清單" ${STATE.ranchStatusFilter==='待買清單'?'selected':''}>🛒 待買清單</option>
            <option value="🌟未來副系種馬" ${STATE.ranchStatusFilter==='🌟未來副系種馬'?'selected':''}>🌟 未來副系種馬</option>
            <option value="ALL" ${STATE.ranchStatusFilter==='ALL'?'selected':''}>全部狀態 (${(APP.ranch||[]).length})</option>
          </select>
          <select id="rcCoat" style="width:auto">
            <option value="ALL" ${STATE.ranchCoatFilter==='ALL'?'selected':''}>全部毛色</option>
            <option value="ANY_RARE" ${STATE.ranchCoatFilter==='ANY_RARE'?'selected':''}>✨ 5大稀有毛色</option>
            ${rareCat.map((c) => `<option value="${c.key}" ${STATE.ranchCoatFilter===c.key?'selected':''}>${c.label}</option>`).join('')}
          </select>
          <select id="rcSort" style="width:auto">
            <option value="year" ${STATE.ranchSort==='year'?'selected':''}>生年新→舊</option>
            <option value="gojuon" ${STATE.ranchSort==='gojuon'?'selected':''}>🇯🇵 PS5五十音順</option>
          </select>
          <button class="btn primary" id="rcAddBtn">➕ 新增馬匹</button>
        </div>
      </div>
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>馬名 / 生年 / 性別</th><th>狀態 / 區域</th><th>毛色 (41欄 AO)</th><th>仔出 / 瞬持消</th><th>父馬 / 備註</th><th>操作</th></tr></thead>
          <tbody>
            ${list.map(({ h, idx }) => `<tr>
              <td><strong>${escHtml(h.nameJp)}</strong> <span class="muted">(${h.birthYear} ${h.sex})</span></td>
              <td><span class="badge b-sp">${escHtml(h.ranchStatus)}</span> <span class="muted">${escHtml(h.region||'JP')}</span></td>
              <td>${renderCoatBadgesHtml(h.coat, true) || '<span class="muted">-</span>'}</td>
              <td><strong>${h.subOutput||0}</strong> <span class="muted">(${h.shun||0}/${h.ji||0}/${h.sho||0})</span></td>
              <td><div style="font-size:12px">${escHtml(h.sireRaw||'')}</div><div class="muted" style="font-size:11px">${escHtml(String(h.note||'').slice(0,55))}</div></td>
              <td><button class="btn sm rc-edit" data-idx="${idx}">✏️ 編輯</button></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  pane.innerHTML = `
    <div class="chip-bar">
      <button class="chip ${STATE.subTab==='breed'?'active':''}" id="subBreed">🧬 實機爆發力選妃引擎</button>
      <button class="chip ${STATE.subTab==='roster'?'active':''}" id="subRoster">🏡 41 欄牧場名冊 (${(APP.ranch||[]).length})</button>
    </div>
    ${contentHtml}
  `;

  pane.querySelector('#subBreed').addEventListener('click', () => { STATE.subTab = 'breed'; renderRanch(); });
  pane.querySelector('#subRoster').addEventListener('click', () => { STATE.subTab = 'roster'; renderRanch(); });

  if (STATE.subTab === 'breed') {
    pane.querySelector('#brSireSel')?.addEventListener('change', (e) => { STATE.sireKey = e.target.value; renderRanch(); });
    pane.querySelector('#brSireSearch')?.addEventListener('input', (e) => { STATE.sireSearch = e.target.value; renderRanch(); });
    pane.querySelectorAll('.br-pick-master').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = (APP.master || []).find((h) => h.nameJp === btn.dataset.name && Number(h.birthYear) === Number(btn.dataset.yr));
        if (found) { APP.previewSire = found; STATE.sireKey = '__PREVIEW__'; STATE.sireSearch = ''; renderRanch(); toast(`⚡ 已切換預演種馬：${found.nameJp}`); }
      });
    });
    pane.querySelector('#brPool')?.addEventListener('change', (e) => { STATE.pool = e.target.value; renderRanch(); });
    pane.querySelector('#brSort')?.addEventListener('change', (e) => { STATE.sortBy = e.target.value; renderRanch(); });
    pane.querySelector('#brPreset')?.addEventListener('change', (e) => { STATE.preset = e.target.value; renderRanch(); });
    pane.querySelector('#brCoatFilter')?.addEventListener('change', (e) => { STATE.coatFilter = e.target.value; renderRanch(); });
    pane.querySelector('#brMinK')?.addEventListener('change', (e) => { STATE.minKodashi = Number(e.target.value) || 0; renderRanch(); });
    pane.querySelector('#brYMin')?.addEventListener('change', (e) => { STATE.yearMin = Number(e.target.value) || 1965; renderRanch(); });
    pane.querySelector('#brYMax')?.addEventListener('change', (e) => { STATE.yearMax = Number(e.target.value) || 1995; renderRanch(); });
    pane.querySelector('#brSimTop10')?.addEventListener('change', (e) => { STATE.simTop10 = e.target.checked; renderRanch(); });
    pane.querySelector('#brSim3C')?.addEventListener('change', (e) => { STATE.simTripleCrown = e.target.checked; renderRanch(); });
    pane.querySelector('#brPreferCoat')?.addEventListener('change', (e) => { STATE.preferRareCoat = e.target.checked; renderRanch(); });
  } else {
    pane.querySelector('#rcSearch')?.addEventListener('input', (e) => { STATE.ranchSearch = e.target.value; renderRanch(); });
    pane.querySelector('#rcStatus')?.addEventListener('change', (e) => { STATE.ranchStatusFilter = e.target.value; renderRanch(); });
    pane.querySelector('#rcCoat')?.addEventListener('change', (e) => { STATE.ranchCoatFilter = e.target.value; renderRanch(); });
    pane.querySelector('#rcSort')?.addEventListener('change', (e) => { STATE.ranchSort = e.target.value; renderRanch(); });
    pane.querySelector('#rcAddBtn')?.addEventListener('click', () => openRanchModal(null, -1));
    pane.querySelectorAll('.rc-edit').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        openRanchModal(APP.ranch[idx], idx);
      });
    });
  }
}

APP.onChange((reason) => {
  if (reason === 'all' || reason === 'bootstrap' || reason === 'master' || reason === 'ranch' || reason === 'tab:ranch') {
    if (reason === 'ranch' || reason === 'master' || reason === 'bootstrap') invalidateGraph();
    renderRanch();
  }
});
