/**
 * WP10 2026 V5.1 — 分頁 5：⚙️ 02系統・03始祖・04/08參數熱編・09幼駒觀察庫・快照備份
 */

import { APP, gasCall, toast, idbClearAll, loadMasterData, exportLocalSnapshotJson } from './api.js';
import { escHtml, renderCoatBadgesHtml, compareGojuon, invalidateGraph } from './engine_graph.js';

const A = { sub: 'foals', foalSort: 'year', sysQ: '' };

export function renderAdmin() {
  const pane = document.getElementById('pane-admin');
  if (!pane) return;
  let html = '';

  if (A.sub === 'foals') {
    const foals = [...(APP.foals || [])];
    if (A.foalSort === 'gojuon') foals.sort((a, b) => compareGojuon(a.foalName || a.damRaw, b.foalName || b.damRaw));
    else foals.sort((a, b) => Number(b.birthYear) - Number(a.birthYear));
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">🐴 09_幼駒觀察庫 (${foals.length} 筆)</div>
        <select id="adFoalSort" style="width:auto"><option value="year" ${A.foalSort==='year'?'selected':''}>產年新→舊</option><option value="gojuon" ${A.foalSort==='gojuon'?'selected':''}>🇯🇵PS5五十音順</option></select>
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>產年 / 幼駒名</th><th>父 × 母</th><th>性別 / 毛色</th><th>評價額 / 印數</th><th>狀態 / 評語</th><th>操作</th></tr></thead>
        <tbody>${foals.map((f, i) => `<tr>
          <td><strong>${escHtml(f.foalName)}</strong><div class="muted">${f.birthYear}年</div></td>
          <td>${escHtml(f.sireRaw)} × ${escHtml(f.damRaw)}</td>
          <td>${f.sex} ${renderCoatBadgesHtml(f.coat, true, APP)}</td>
          <td>${escHtml(f.valuationText||'-')} / ${escHtml(f.marksText||'-')}</td>
          <td><span class="badge b-sp">${escHtml(f.status||'觀察')}</span> <span class="muted" style="font-size:11px">${escHtml(f.note||'')}</span></td>
          <td><button class="btn sm success ad-prom" data-i="${i}">➕轉入01幼駒</button></td>
        </tr>`).join('') || '<tr><td colspan="6" class="muted">尚無 09 幼駒資料。</td></tr>'}</tbody>
      </table></div>
    </div>`;
  } else if (A.sub === 'systems') {
    const rows = (APP.systems || []).map((s, i) => ({ s, i })).filter(({ s }) => !A.sysQ.trim() || s.jp.includes(A.sysQ.trim()) || s.key.toLowerCase().includes(A.sysQ.trim().toLowerCase()));
    html = `<div class="card">
      <div class="card-hd">
        <div class="card-title">🧬 02_動態系統確立控制表 (${(APP.systems||[]).length} 筆)</div>
        <div class="ctl-row" style="margin:0">
          <input type="text" id="adSysQ" value="${escHtml(A.sysQ)}" placeholder="搜尋系統名..." style="width:150px">
          <button class="btn primary" id="adSaveSys">💾 回寫 02 表</button>
        </div>
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>系統名</th><th>種類</th><th>所屬親系統</th><th>特性</th><th>世界%</th><th>日本%</th><th>状況</th><th>ニックス對象</th><th>封殺</th></tr></thead>
        <tbody>${rows.map(({ s, i }) => `<tr>
          <td><strong>${escHtml(s.jp)}</strong><div class="muted" style="font-size:10.5px">${escHtml(s.key)}</div></td>
          <td>${escHtml(s.kind)}</td>
          <td><input type="text" class="s-par" data-i="${i}" value="${escHtml(s.parentJp||'')}" style="width:95px"></td>
          <td><select class="s-typ" data-i="${i}" style="width:62px">${['SP','ST','無'].map((t)=>`<option ${s.sysType===t?'selected':''}>${t}</option>`).join('')}</select></td>
          <td><input type="number" step="0.1" class="s-wp" data-i="${i}" value="${s.worldPct||0}" style="width:60px"></td>
          <td><input type="number" step="0.1" class="s-jp" data-i="${i}" value="${s.jpPct||0}" style="width:60px"></td>
          <td><input type="text" class="s-st" data-i="${i}" value="${escHtml(s.status||'')}" style="width:76px"></td>
          <td><input type="text" class="s-nk" data-i="${i}" value="${escHtml(s.nicksTargets||'')}" style="min-width:130px"></td>
          <td><input type="checkbox" class="s-blk" data-i="${i}" ${s.blocked?'checked':''} style="width:auto"></td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>`;
  } else if (A.sub === 'ancestors') {
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">📜 03_古典始祖修正字典（${(APP.ancestors||[]).length} 筆・支援新增）</div></div>
      <div class="grid-4" style="margin-bottom:8px">
        <div class="field"><label>英文名 *</label><input type="text" id="anEn" placeholder="如 Halo"></div>
        <div class="field"><label>日文名 *</label><input type="text" id="anJp" placeholder="如 ヘイロー"></div>
        <div class="field"><label>生年</label><input type="number" id="anYr" placeholder="1969"></div>
        <div class="field"><label>性別</label><select id="anSex"><option>牡</option><option>牝</option></select></div>
        <div class="field"><label>父馬名</label><input type="text" id="anSire"></div>
        <div class="field"><label>母馬名</label><input type="text" id="anDam"></div>
        <div class="field"><label>所屬系統</label><input type="text" id="anRoot"></div>
        <div class="field"><label>1968轉性預警 / 備註</label><input type="text" id="anWarn"></div>
      </div>
      <button class="btn primary" id="anAddBtn">➕ 新增寫入 03 表</button>
    </div>`;
  } else if (A.sub === 'params04') {
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">⚖️ 04_配合理論與選妃權重表（A / B / C 三劇本熱編）</div><button class="btn primary" id="adSave04">💾 回寫 04 表</button></div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>分類</th><th>參數名稱 (鍵)</th><th>劇本A_建系</th><th>劇本B_造神</th><th>劇本C_泥地</th><th>說明</th></tr></thead>
        <tbody>${(APP.breedingParams || []).map((p, i) => `<tr>
          <td><span class="badge b-sp">${escHtml(p.category)}</span></td>
          <td><strong>${escHtml(p.label)}</strong><div class="mono muted" style="font-size:10.5px">${escHtml(p.key)}</div></td>
          <td><input type="text" class="p04-a" data-i="${i}" value="${escHtml(String(p.presetA??''))}" style="width:72px"></td>
          <td><input type="text" class="p04-b" data-i="${i}" value="${escHtml(String(p.presetB??''))}" style="width:72px"></td>
          <td><input type="text" class="p04-c" data-i="${i}" value="${escHtml(String(p.presetC??''))}" style="width:72px"></td>
          <td class="muted" style="font-size:11px">${escHtml(p.desc)}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>`;
  } else if (A.sub === 'params08') {
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">🎚️ 08_排程與經營總控參數 (${(APP.scheduleParams||[]).length} 筆・含5大稀有毛色與異質種馬)</div><button class="btn primary" id="adSave08">💾 回寫 08 表</button></div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>分類</th><th>參數鍵</th><th>設定值</th><th>說明</th></tr></thead>
        <tbody>${(APP.scheduleParams || []).map((p, i) => `<tr>
          <td><span class="badge b-sp">${escHtml(p.category)}</span></td>
          <td class="mono" style="font-size:11.5px">${escHtml(p.key)}</td>
          <td><input type="text" class="p08-v" data-i="${i}" value="${escHtml(String(p.value??''))}" style="min-width:170px"></td>
          <td class="muted" style="font-size:11px">${escHtml(p.desc)}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>`;
  } else {
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">🛠️ V5.1 雲端修補、本機快照備份與快取診斷</div></div>
      <div class="grid-3" style="margin-bottom:10px">
        <div class="prog-box"><div class="muted">主庫來源</div><div style="font-weight:700">${escHtml(APP.masterSource)}</div></div>
        <div class="prog-box"><div class="muted">綁定試算表</div><div style="font-weight:700">${escHtml(APP.sheetName || '未連線')}</div></div>
        <div class="prog-box"><div class="muted">樂觀鎖版本</div><div class="mono" style="font-size:11px">01:${escHtml(APP.revisions.ranch||'-')}<br>05:${escHtml(APP.revisions.active||'-')}</div></div>
      </div>
      <div class="ctl-row">
        <button class="btn primary" id="adRepair">🚀 V5.1 一鍵修補與主庫補全（清亂碼＋補毛色＋14/9組防呆）</button>
        <button class="btn success" id="adBackup">📦 匯出目前 9 分頁快照 JSON（本機還原點）</button>
        <button class="btn warn" id="adReloadGz">⬇️ 清除 IndexedDB 並重載 .gz 主庫</button>
      </div>
    </div>`;
  }

  pane.innerHTML = `
    <div class="chip-bar">
      <button class="chip ${A.sub==='foals'?'active':''}" data-as="foals">🐴 09幼駒 (${(APP.foals||[]).length})</button>
      <button class="chip ${A.sub==='systems'?'active':''}" data-as="systems">🧬 02系統表</button>
      <button class="chip ${A.sub==='ancestors'?'active':''}" data-as="ancestors">📜 03始祖字典</button>
      <button class="chip ${A.sub==='params04'?'active':''}" data-as="params04">⚖️ 04配種權重</button>
      <button class="chip ${A.sub==='params08'?'active':''}" data-as="params08">🎚️ 08總控參數</button>
      <button class="chip ${A.sub==='diag'?'active':''}" data-as="diag">🛠️ 修補＆備份</button>
    </div>
    ${html}
  `;

  pane.querySelectorAll('[data-as]').forEach((b) => b.addEventListener('click', () => { A.sub = b.dataset.as; renderAdmin(); }));

  const parseInp = (raw) => {
    const s = String(raw || '').trim();
    if (s.toUpperCase() === 'TRUE') return true;
    if (s.toUpperCase() === 'FALSE') return false;
    return (s !== '' && !isNaN(Number(s))) ? Number(s) : s;
  };

  if (A.sub === 'foals') {
    pane.querySelector('#adFoalSort')?.addEventListener('change', (e) => { A.foalSort = e.target.value; renderAdmin(); });
    const foals = [...(APP.foals || [])];
    if (A.foalSort === 'gojuon') foals.sort((a, b) => compareGojuon(a.foalName || a.damRaw, b.foalName || b.damRaw));
    else foals.sort((a, b) => Number(b.birthYear) - Number(a.birthYear));
    pane.querySelectorAll('.ad-prom').forEach((b) => b.addEventListener('click', async () => {
      try { const r = await gasCall('promoteFoal', { foal: foals[Number(b.dataset.i)] }); if (r.ranch) APP.ranch = r.ranch; APP.emit('ranch'); toast('✅ 已轉入 01 幼駒'); } catch (e) { toast('❌ ' + e.message); }
    }));
  } else if (A.sub === 'systems') {
    pane.querySelector('#adSysQ')?.addEventListener('input', (e) => { A.sysQ = e.target.value; renderAdmin(); });
    pane.querySelector('#adSaveSys')?.addEventListener('click', async () => {
      pane.querySelectorAll('.s-par').forEach((el) => { APP.systems[Number(el.dataset.i)].parentJp = el.value.trim(); });
      pane.querySelectorAll('.s-typ').forEach((el) => { APP.systems[Number(el.dataset.i)].sysType = el.value; });
      pane.querySelectorAll('.s-wp').forEach((el) => { APP.systems[Number(el.dataset.i)].worldPct = Number(el.value) || 0; });
      pane.querySelectorAll('.s-jp').forEach((el) => { APP.systems[Number(el.dataset.i)].jpPct = Number(el.value) || 0; });
      pane.querySelectorAll('.s-st').forEach((el) => { APP.systems[Number(el.dataset.i)].status = el.value.trim(); });
      pane.querySelectorAll('.s-nk').forEach((el) => { APP.systems[Number(el.dataset.i)].nicksTargets = el.value.trim(); });
      pane.querySelectorAll('.s-blk').forEach((el) => { APP.systems[Number(el.dataset.i)].blocked = el.checked; });
      invalidateGraph();
      try { await gasCall('saveSystems', { systemsList: APP.systems }); APP.emit('bootstrap'); toast('✅ 02 系統表已回寫'); } catch (e) { toast('❌ ' + e.message); }
    });
  } else if (A.sub === 'ancestors') {
    pane.querySelector('#anAddBtn')?.addEventListener('click', async () => {
      const anc = {
        en: pane.querySelector('#anEn').value.trim(), jp: pane.querySelector('#anJp').value.trim(),
        birthYear: Number(pane.querySelector('#anYr').value) || '', sex: pane.querySelector('#anSex').value,
        sireRaw: pane.querySelector('#anSire').value.trim(), damRaw: pane.querySelector('#anDam').value.trim(),
        root: pane.querySelector('#anRoot').value.trim(), shiftWarn: pane.querySelector('#anWarn').value.trim()
      };
      if (!anc.en && !anc.jp) return toast('請輸入英文名或日文名');
      try { const r = await gasCall('addAncestor', { ancestor: anc }); if (r.ancestors) APP.ancestors = r.ancestors; invalidateGraph(); APP.emit('bootstrap'); toast('✅ 已寫入 03 古典始祖字典'); } catch (e) { toast('❌ ' + e.message); }
    });
  } else if (A.sub === 'params04') {
    pane.querySelector('#adSave04')?.addEventListener('click', async () => {
      pane.querySelectorAll('.p04-a').forEach((el) => { APP.breedingParams[Number(el.dataset.i)].presetA = parseInp(el.value); });
      pane.querySelectorAll('.p04-b').forEach((el) => { APP.breedingParams[Number(el.dataset.i)].presetB = parseInp(el.value); });
      pane.querySelectorAll('.p04-c').forEach((el) => { APP.breedingParams[Number(el.dataset.i)].presetC = parseInp(el.value); });
      try { await gasCall('saveParams', { breedingParams: APP.breedingParams }); APP.emit('all'); toast('✅ 04 配合理論與權重表已回寫'); } catch (e) { toast('❌ ' + e.message); }
    });
  } else if (A.sub === 'params08') {
    pane.querySelector('#adSave08')?.addEventListener('click', async () => {
      pane.querySelectorAll('.p08-v').forEach((el) => { APP.scheduleParams[Number(el.dataset.i)].value = parseInp(el.value); });
      try { await gasCall('saveParams', { scheduleParams: APP.scheduleParams }); APP.emit('all'); toast('✅ 08 總控參數已回寫（毛色加成與異質種馬即時生效）'); } catch (e) { toast('❌ ' + e.message); }
    });
  } else {
    pane.querySelector('#adRepair')?.addEventListener('click', async () => {
      try { toast('🚀 V5.1 一鍵修補中...'); const r = await gasCall('runRepair'); if (r.ranch) APP.ranch = r.ranch; if (r.systems) APP.systems = r.systems; if (r.scheduleParams) APP.scheduleParams = r.scheduleParams; invalidateGraph(); APP.emit('all'); alert(r.msg || '✅ 修補完成'); } catch (e) { toast('❌ ' + e.message); }
    });
    pane.querySelector('#adBackup')?.addEventListener('click', () => exportLocalSnapshotJson());
    pane.querySelector('#adReloadGz')?.addEventListener('click', async () => { await idbClearAll(); await loadMasterData(true); toast('✅ 已重新下載解壓主庫'); });
  }
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'master', 'tab:admin'].includes(reason)) renderAdmin();
});
