/**
 * WP10 2026 V5.0 PWA — 分頁 5：⚙️ 系統確立・04/08 參數熱編・09 幼駒觀察庫・快取診斷
 */

import { APP, gasCall, toast, idbClearAll, loadMasterData } from './api.js';
import { escHtml, renderCoatBadgesHtml, compareGojuon, invalidateGraph } from './engine.js';

const A_STATE = {
  sub: 'foals',
  foalSort: 'year'
};

export function renderAdmin() {
  const pane = document.getElementById('pane-admin');
  if (!pane) return;

  let bodyHtml = '';

  if (A_STATE.sub === 'foals') {
    const foals = [...(APP.foals || [])];
    if (A_STATE.foalSort === 'gojuon') foals.sort((a, b) => compareGojuon(a.foalName || a.damRaw, b.foalName || b.damRaw));
    else foals.sort((a, b) => (Number(b.birthYear) - Number(a.birthYear)));

    bodyHtml = `
      <div class="card">
        <div class="card-hd">
          <div class="card-title">🐴 09_幼駒觀察庫（共 ${foals.length} 筆 S/L 幼駒紀錄）</div>
          <select id="adFoalSort" style="width:auto">
            <option value="year" ${A_STATE.foalSort==='year'?'selected':''}>產年新→舊</option>
            <option value="gojuon" ${A_STATE.foalSort==='gojuon'?'selected':''}>🇯🇵 PS5五十音順</option>
          </select>
        </div>
        <div class="tbl-wrap">
          <table>
            <thead><tr><th>產年 / 幼駒名</th><th>父 × 母</th><th>毛色 / 性別</th><th>評價額 / 印數</th><th>狀態 / 評語</th><th>操作</th></tr></thead>
            <tbody>
              ${foals.map((f, i) => `<tr>
                <td><strong>${escHtml(f.foalName)}</strong><div class="muted">${f.birthYear}年</div></td>
                <td>${escHtml(f.sireRaw)} × ${escHtml(f.damRaw)}</td>
                <td>${f.sex} ${renderCoatBadgesHtml(f.coat, true)}</td>
                <td>${escHtml(f.valuationText || '-')} / ${escHtml(f.marksText || '-')}</td>
                <td><span class="badge b-sp">${escHtml(f.status || '觀察中')}</span> <span class="muted" style="font-size:11.5px">${escHtml(f.note || '')}</span></td>
                <td><button class="btn sm success ad-promote" data-i="${i}">➕ 轉入 01 幼駒</button></td>
              </tr>`).join('') || '<tr><td colspan="6" class="muted">目前 09_幼駒觀察庫尚無紀錄（截圖速錄幼駒後會自動顯示於此）。</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (A_STATE.sub === 'systems') {
    bodyHtml = `
      <div class="card">
        <div class="card-hd">
          <div class="card-title">🧬 02_動態系統確立控制表 (${(APP.systems||[]).length} 筆)</div>
          <button class="btn primary" id="adSaveSys">💾 回寫 02 表</button>
        </div>
        <div class="tbl-wrap">
          <table>
            <thead><tr><th>系統名</th><th>種類</th><th>特性</th><th>状況</th><th>ニックス對象系統</th><th>封殺黑名單</th></tr></thead>
            <tbody>
              ${(APP.systems || []).map((s, i) => `<tr>
                <td><strong>${escHtml(s.jp)}</strong> <span class="muted">${escHtml(s.key)}</span></td>
                <td>${escHtml(s.kind)}</td>
                <td><select class="sys-type" data-i="${i}" style="width:72px">${['SP','ST','無'].map((t)=>`<option ${s.sysType===t?'selected':''}>${t}</option>`).join('')}</select></td>
                <td><input type="text" class="sys-st" data-i="${i}" value="${escHtml(s.status)}" style="width:110px"></td>
                <td><input type="text" class="sys-nk" data-i="${i}" value="${escHtml(s.nicksTargets)}" style="min-width:150px"></td>
                <td><input type="checkbox" class="sys-blk" data-i="${i}" ${s.blocked?'checked':''} style="width:auto"></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (A_STATE.sub === 'params') {
    bodyHtml = `
      <div class="card">
        <div class="card-hd">
          <div class="card-title">🎚️ 08_排程與經營總控參數（含 5 大稀有毛色與未來異質種馬）</div>
          <button class="btn primary" id="adSaveParams">💾 回寫 08 表參數</button>
        </div>
        <div class="tbl-wrap">
          <table>
            <thead><tr><th>分類</th><th>參數鍵</th><th>設定值</th><th>說明</th></tr></thead>
            <tbody>
              ${(APP.scheduleParams || []).map((p, i) => `<tr>
                <td><span class="badge b-sp">${escHtml(p.category)}</span></td>
                <td class="mono" style="font-size:12px">${escHtml(p.key)}</td>
                <td><input type="text" class="p08-val" data-i="${i}" value="${escHtml(String(p.value ?? ''))}" style="min-width:170px"></td>
                <td class="muted" style="font-size:11.5px">${escHtml(p.desc)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="card">
        <div class="card-hd"><div class="card-title">🛠️ V5.0 雲端維護、自動補全與快取診斷</div></div>
        <div class="grid-2" style="margin-bottom:12px">
          <div class="prog-box">
            <div class="muted">目前主庫資料來源</div>
            <div style="font-weight:700;margin-top:4px">${escHtml(APP.masterSource)}</div>
          </div>
          <div class="prog-box">
            <div class="muted">雲端綁定試算表</div>
            <div style="font-weight:700;margin-top:4px">${escHtml(APP.sheetName || '尚未連線')} (${APP.connected ? '🟢 線上' : '🟡 離線/快取'})</div>
          </div>
        </div>
        <div class="ctl-row">
          <button class="btn primary" id="adRunRepair">🚀 執行 V5.0 一鍵修補與主庫補全（補 41 欄毛色＋4 匹副系母馬基因）</button>
          <button class="btn warn" id="adReloadGz">⬇️ 清除本機 IndexedDB 快取並重載 .gz 主庫</button>
        </div>
        <p class="muted" style="font-size:12px;margin-bottom:0">
          提示：程式碼零硬編碼個資。若要更換 API 金鑰，請在 Google 試算表點選單「🏇 WP10 PWA V5.0 → 🔁 重新產生新 API 金鑰」，再點右上角「已連線」更新即可。
        </p>
      </div>
    `;
  }

  pane.innerHTML = `
    <div class="chip-bar">
      <button class="chip ${A_STATE.sub==='foals'?'active':''}" data-asub="foals">🐴 09 幼駒觀察庫 (${(APP.foals||[]).length})</button>
      <button class="chip ${A_STATE.sub==='systems'?'active':''}" data-asub="systems">🧬 02 系統確立表</button>
      <button class="chip ${A_STATE.sub==='params'?'active':''}" data-asub="params">🎚️ 08 參數熱編 (${(APP.scheduleParams||[]).length})</button>
      <button class="chip ${A_STATE.sub==='diag'?'active':''}" data-asub="diag">🛠️ 修補＆快取診斷</button>
    </div>
    ${bodyHtml}
  `;

  pane.querySelectorAll('[data-asub]').forEach((b) => b.addEventListener('click', () => { A_STATE.sub = b.dataset.asub; renderAdmin(); }));

  if (A_STATE.sub === 'foals') {
    pane.querySelector('#adFoalSort')?.addEventListener('change', (e) => { A_STATE.foalSort = e.target.value; renderAdmin(); });
    const foals = [...(APP.foals || [])];
    if (A_STATE.foalSort === 'gojuon') foals.sort((a, b) => compareGojuon(a.foalName || a.damRaw, b.foalName || b.damRaw));
    else foals.sort((a, b) => (Number(b.birthYear) - Number(a.birthYear)));
    pane.querySelectorAll('.ad-promote').forEach((b) => b.addEventListener('click', async () => {
      const foal = foals[Number(b.dataset.i)];
      if (!foal) return;
      try {
        const r = await gasCall('promoteFoal', { foal });
        if (r.ranch) APP.ranch = r.ranch;
        APP.emit('ranch');
        toast(`✅ 已將 ${r.nameJp} 轉入 01 牧場（幼駒）！`);
      } catch (err) { toast('❌ ' + err.message); }
    }));
  } else if (A_STATE.sub === 'systems') {
    pane.querySelector('#adSaveSys')?.addEventListener('click', async () => {
      pane.querySelectorAll('.sys-type').forEach((el) => { APP.systems[Number(el.dataset.i)].sysType = el.value; });
      pane.querySelectorAll('.sys-st').forEach((el) => { APP.systems[Number(el.dataset.i)].status = el.value.trim(); });
      pane.querySelectorAll('.sys-nk').forEach((el) => { APP.systems[Number(el.dataset.i)].nicksTargets = el.value.trim(); });
      pane.querySelectorAll('.sys-blk').forEach((el) => { APP.systems[Number(el.dataset.i)].blocked = el.checked; });
      invalidateGraph();
      try {
        await gasCall('saveSystems', { systemsList: APP.systems });
        APP.emit('bootstrap');
        toast('✅ 02 系統確立表已回寫');
      } catch (err) { toast('❌ ' + err.message); }
    });
  } else if (A_STATE.sub === 'params') {
    pane.querySelector('#adSaveParams')?.addEventListener('click', async () => {
      pane.querySelectorAll('.p08-val').forEach((el) => {
        const raw = el.value.trim();
        let val = raw;
        if (raw.toUpperCase() === 'TRUE') val = true;
        else if (raw.toUpperCase() === 'FALSE') val = false;
        else if (raw !== '' && !isNaN(Number(raw))) val = Number(raw);
        APP.scheduleParams[Number(el.dataset.i)].value = val;
      });
      try {
        await gasCall('saveParams', { scheduleParams: APP.scheduleParams });
        APP.emit('all');
        toast('✅ 08 表參數已熱編回寫（毛色加成與異質種馬即時生效）');
      } catch (err) { toast('❌ ' + err.message); }
    });
  } else {
    pane.querySelector('#adRunRepair')?.addEventListener('click', async () => {
      try {
        toast('🚀 執行 V5.0 一鍵修補與主庫補全中...');
        const r = await gasCall('runRepair');
        if (r.ranch) APP.ranch = r.ranch;
        if (r.systems) APP.systems = r.systems;
        if (r.ancestors) APP.ancestors = r.ancestors;
        invalidateGraph();
        APP.emit('all');
        alert(r.msg || '✅ 修補完成');
      } catch (err) { toast('❌ ' + err.message); }
    });
    pane.querySelector('#adReloadGz')?.addEventListener('click', async () => {
      await idbClearAll();
      await loadMasterData(true);
      toast('✅ 已重新下載並解壓主庫！');
    });
  }
}

APP.onChange((reason) => {
  if (reason === 'all' || reason === 'bootstrap' || reason === 'master' || reason === 'tab:admin') {
    renderAdmin();
  }
});
