/**
 * WP10 2026 V5.3 — 分頁 6：⚙️ 02系統(新增/熱編)・03始祖(檢視/新增)・04/08參數熱編・09幼駒CRUD・診斷
 */

import { APP, gasCall, toast, idbClearAll, loadMasterData, exportLocalSnapshotJson, syncHotSmart } from './api.js';
import {
  escHtml, renderCoatBadgesHtml, compareGojuon, invalidateGraph,
  getBannedRootList, buildBannedDescendantSet, formatHorseName
} from './engine_graph.js';
import { openFoalModal } from './ui_ranch_modal.js';
import { renderKanaAdminPanel } from './ui_kana_panel.js';

const A = { sub: 'foals', foalSort: 'year_desc', foalYear: 'ALL', sysQ: '', ancQ: '', ancYear: 'ALL', ancSort: 'sheet' };

export function renderAdmin() {
  const pane = document.getElementById('pane-admin');
  if (!pane) return;
  let html = '';

  const getSortedFoals = () => {
    const raw = (APP.foals || []).filter((f) => A.foalYear === 'ALL' || Number(f.birthYear || 0) === Number(A.foalYear));
    return [...raw].sort((a, b) => {
      const aN = a.foalName || a.damRaw, bN = b.foalName || b.damRaw;
      if (A.foalSort === 'gojuon') return compareGojuon(aN, bN);
      if (A.foalSort === 'year_asc') return ((Number(a.birthYear) || 0) - (Number(b.birthYear) || 0)) || compareGojuon(aN, bN);
      return ((Number(b.birthYear) || 0) - (Number(a.birthYear) || 0)) || compareGojuon(aN, bN);
    });
  };
  if (A.sub === 'kana') {
    html = '<div id="adKanaHost"></div>';
  } else if (A.sub === 'foals') {
    const fYears = [...new Set((APP.foals || []).map((f) => Number(f.birthYear || 0)).filter((y) => y > 1800))].sort((a, b) => b - a);
    if (A.foalYear !== 'ALL' && !fYears.includes(Number(A.foalYear))) A.foalYear = 'ALL';
    const foals = getSortedFoals();
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">🐴 09_幼駒觀察庫 (${foals.length} 筆・支援編輯與清理SL捨棄)</div>
        <div class="ctl-row" style="margin:0">
          <select id="adFoalYear" style="width:auto"><option value="ALL">全產年</option>${fYears.map((y)=>`<option value="${y}" ${String(A.foalYear)===String(y)?'selected':''}>${y}年</option>`).join('')}</select>
          <select id="adFoalSort" style="width:auto"><option value="year_desc" ${A.foalSort==='year_desc'?'selected':''}>📅生年新→舊</option><option value="year_asc" ${A.foalSort==='year_asc'?'selected':''}>📅生年舊→新</option><option value="gojuon" ${A.foalSort==='gojuon'?'selected':''}>PS5五十音</option></select>
          <button class="btn sm primary" id="adAddFoal">➕ 新增幼駒</button>
          <button class="btn sm danger" id="adPurgeSL">🧹 清除SL捨棄</button>
        </div>
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>產年 / 胎次幼名</th><th>父 × 母</th><th>性別 / 毛色</th><th>評價 / 印數</th><th>狀態 / 評語</th><th>操作</th></tr></thead>
        <tbody>${foals.map((f, i) => `<tr>
          <td><strong>${escHtml(f.foalName)}</strong><div class="muted">${f.birthYear}年</div></td>
          <td>${escHtml(formatHorseName(f.sireRaw||'-',{},APP).primary)} × ${escHtml(formatHorseName(f.damRaw||'-',{},APP).primary)}</td>
          <td>${f.sex} ${renderCoatBadgesHtml(f.coat, true, APP)}</td>
          <td>${escHtml(f.valuationText||'-')} / ${escHtml(f.marksText||'-')}</td>
          <td><span class="badge b-sp">${escHtml(f.status||'觀察')}</span> <span class="muted" style="font-size:11px">${escHtml(f.note||'')}</span></td>
          <td style="white-space:nowrap">
            <button class="btn sm success ad-prom" data-i="${i}">➕轉01</button>
            <button class="btn sm ad-fedit" data-i="${i}">✏️編/刪</button>
          </td>
        </tr>`).join('') || '<tr><td colspan="6" class="muted">尚無 09 幼駒資料。</td></tr>'}</tbody>
      </table></div>
    </div>`;
  } else if (A.sub === 'systems') {
    const qLow = A.sysQ.trim().toLowerCase();
    const rows = (APP.systems || []).map((s, i) => ({ s, i })).filter(({ s }) => !qLow || s.jp.toLowerCase().includes(qLow) || s.key.toLowerCase().includes(qLow) || String(s.parentJp||'').toLowerCase().includes(qLow));
    html = `<div class="card">
      <div class="card-hd">
        <div class="card-title">🧬 02_動態系統確立控制表 (${(APP.systems||[]).length} 筆・顯示 ${rows.length} 筆)</div>
        <div class="ctl-row" style="margin:0">
          <input type="search" id="adSysQ" name="wp10_sys_q" autocomplete="off" spellcheck="false" value="${escHtml(A.sysQ)}" placeholder="搜尋系統名(按Enter篩選)..." style="width:175px">
          <button class="btn primary" id="adSaveSys">💾 回寫 02 表</button>
        </div>
      </div>

      <details class="acc" style="margin-bottom:8px">
        <summary>➕ 新增已確立子／親系統（如 1976 トキノミノル 確立直錄 02 表）</summary>
        <div class="grid-4" style="margin-top:7px">
          <div class="field"><label>系統日文名 *</label><input type="text" id="nsJp" placeholder="如 トキノミノル"></div>
          <div class="field"><label>英文鍵 *</label><input type="text" id="nsKey" placeholder="如 Tokino Minoru"></div>
          <div class="field"><label>種類</label><select id="nsKind"><option value="子">子系統</option><option value="親">親系統</option><option value="世">世界系統</option></select></div>
          <div class="field"><label>所屬親系統 (子系統填)</label><input type="text" id="nsPar" placeholder="如 ヘロド"></div>
          <div class="field"><label>特性</label><select id="nsType"><option value="SP">SP</option><option value="無">無</option><option value="ST">ST</option></select></div>
          <div class="field"><label>状況</label><input type="text" id="nsStat" value="確立"></div>
          <div class="field"><label>ニックス對象</label><input type="text" id="nsNick" placeholder="如 ヒンドスタン,ボワルセル"></div>
          <div class="field" style="justify-content:flex-end"><button class="btn success" id="nsAddBtn">➕ 寫入新系統</button></div>
        </div>
      </details>

      <div class="tbl-wrap"><table>
        <thead><tr><th>系統名</th><th>種</th><th>所屬親系統</th><th>特性</th><th>世界%</th><th>日本%</th><th>状況</th><th>ニックス對象</th><th>封殺</th></tr></thead>
        <tbody>${rows.map(({ s, i }) => `<tr>
          <td><strong>${escHtml(s.jp)}</strong><div class="muted" style="font-size:10.5px">${escHtml(s.key)}</div></td>
          <td>${escHtml(s.kind)}</td>
          <td><input type="text" class="s-par" data-i="${i}" value="${escHtml(s.parentJp||'')}" style="width:92px"></td>
          <td><select class="s-typ" data-i="${i}" style="width:62px">${['SP','ST','無'].map((t)=>`<option ${s.sysType===t?'selected':''}>${t}</option>`).join('')}</select></td>
          <td><input type="number" step="0.1" class="s-wp" data-i="${i}" value="${s.worldPct||0}" style="width:58px"></td>
          <td><input type="number" step="0.1" class="s-jp" data-i="${i}" value="${s.jpPct||0}" style="width:58px"></td>
          <td><input type="text" class="s-st" data-i="${i}" value="${escHtml(s.status||'')}" style="width:74px"></td>
          <td><input type="text" class="s-nk" data-i="${i}" value="${escHtml(s.nicksTargets||'')}" style="min-width:125px"></td>
          <td><input type="checkbox" class="s-blk" data-i="${i}" ${s.blocked?'checked':''} style="width:auto"></td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>`;
  } else if (A.sub === 'ancestors') {
    const aq = A.ancQ.trim().toLowerCase();
    const aYears = [...new Set((APP.ancestors || []).map((a) => Number(a.birthYear || 0)).filter((y) => y > 1700))].sort((a, b) => b - a);
    if (A.ancYear !== 'ALL' && !aYears.includes(Number(A.ancYear))) A.ancYear = 'ALL';
    const ancList = (APP.ancestors || []).filter((a) => {
      if (A.ancYear !== 'ALL' && Number(a.birthYear || 0) !== Number(A.ancYear)) return false;
      return !aq || [a.en, a.jp, a.sireRaw, a.damRaw, a.root, a.shiftWarn].some((x) => String(x || '').toLowerCase().includes(aq));
    });
    if (A.ancSort === 'year_desc') ancList.sort((a, b) => ((Number(b.birthYear) || 0) - (Number(a.birthYear) || 0)) || compareGojuon(a.jp || a.en, b.jp || b.en));
    else if (A.ancSort === 'year_asc') ancList.sort((a, b) => ((Number(a.birthYear) || 0) - (Number(b.birthYear) || 0)) || compareGojuon(a.jp || a.en, b.jp || b.en));
    else if (A.ancSort === 'gojuon') ancList.sort((a, b) => compareGojuon(a.jp || a.en, b.jp || b.en));
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">📜 03_古典始祖修正字典（${(APP.ancestors||[]).length} 筆・支援查閱與新增）</div></div>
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
      <div class="ctl-row">
        <button class="btn primary" id="anAddBtn">➕ 新增寫入 03 表</button>
        <select id="adAncYear" style="width:auto"><option value="ALL">全生年</option>${aYears.map((y)=>`<option value="${y}" ${String(A.ancYear)===String(y)?'selected':''}>${y}年</option>`).join('')}</select><select id="adAncSort" style="width:auto"><option value="sheet" ${A.ancSort==='sheet'?'selected':''}>預設序</option><option value="year_desc" ${A.ancSort==='year_desc'?'selected':''}>📅生年新→舊</option><option value="year_asc" ${A.ancSort==='year_asc'?'selected':''}>📅生年舊→新</option><option value="gojuon" ${A.ancSort==='gojuon'?'selected':''}>PS5五十音</option></select><input type="search" id="adAncQ" name="wp10_anc_q" autocomplete="off" spellcheck="false" value="${escHtml(A.ancQ)}" placeholder="搜尋既有 03 字典條目..." style="max-width:220px;margin-left:auto">
      </div>
      <div class="tbl-wrap" style="max-height:380px;overflow-y:auto"><table>
        <thead><tr><th>英文名</th><th>日文名</th><th>生年/性</th><th>父 × 母</th><th>系統</th><th>預警/備註</th></tr></thead>
        <tbody>${ancList.slice(0, 120).map((a) => `<tr>
          <td><strong>${escHtml(a.en)}</strong></td>
          <td>${escHtml(a.jp)}</td>
          <td>${a.birthYear||'-'} ${escHtml(a.sex||'')}</td>
          <td style="font-size:11.5px">${escHtml(a.sireRaw||'-')} × ${escHtml(a.damRaw||'-')}</td>
          <td><span class="badge b-sp">${escHtml(a.root||'-')}</span></td>
          <td class="muted" style="font-size:11px">${escHtml(a.shiftWarn || a.note || '')}</td>
        </tr>`).join('') || '<tr><td colspan="6" class="muted">無符合條件之 03 字典紀錄。</td></tr>'}</tbody>
      </table></div>
    </div>`;
  } else if (A.sub === 'params04') {
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">⚖️ 04_配合理論與選妃權重表（A / B / C 三劇本熱編）</div><button class="btn primary" id="adSave04">💾 回寫 04 表</button></div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>分類</th><th>參數名稱 (鍵)</th><th>劇本A</th><th>劇本B</th><th>劇本C</th><th>說明</th></tr></thead>
        <tbody>${(APP.breedingParams || []).map((p, i) => `<tr>
          <td><span class="badge b-sp">${escHtml(p.category)}</span></td>
          <td><strong>${escHtml(p.label)}</strong><div class="mono muted" style="font-size:10.5px">${escHtml(p.key)}</div></td>
          <td><input type="text" class="p04-a" data-i="${i}" value="${escHtml(String(p.presetA??''))}" style="width:68px"></td>
          <td><input type="text" class="p04-b" data-i="${i}" value="${escHtml(String(p.presetB??''))}" style="width:68px"></td>
          <td><input type="text" class="p04-c" data-i="${i}" value="${escHtml(String(p.presetC??''))}" style="width:68px"></td>
          <td class="muted" style="font-size:11px">${escHtml(p.desc)}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>`;
  } else if (A.sub === 'params08') {
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">🎛️ 08_排程與經營總控參數 (${(APP.scheduleParams||[]).length} 筆・含三洲上限/冠名/封殺/稀有毛色)</div><button class="btn primary" id="adSave08">💾 回寫 08 表</button></div>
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
    const banRoots = getBannedRootList(APP);
    const banDesc = buildBannedDescendantSet(APP);
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">🛠️ V5.3 雲端修補、封殺總覽、本機快照與極速同步診斷</div></div>
      <div class="grid-3" style="margin-bottom:9px">
        <div class="prog-box"><div class="muted">主庫來源（自動偵測 .gz 更新）</div><div style="font-weight:700">${escHtml(APP.masterSource)}</div></div>
        <div class="prog-box"><div class="muted">綁定試算表</div><div style="font-weight:700">${escHtml(APP.sheetName || '未連線')}</div></div>
        <div class="prog-box"><div class="muted">MD5 熱指紋 / 樂觀鎖</div><div class="mono" style="font-size:10.5px">01:${escHtml(APP.hotDigests.ranch||'-')}<br>05:${escHtml(APP.hotDigests.active||'-')}</div></div>
      </div>
      <div class="prog-box" style="margin-bottom:9px;font-size:12px">
        ⛔ <strong>封殺源頭 (${banRoots.length}) → 連鎖屏蔽 ${banDesc.count} 匹：</strong>
        ${banRoots.map((r) => `<span class="badge b-danger" style="margin:2px">${escHtml(r.raw)}</span>`).join('') || '<span class="muted">無</span>'}
      </div>
      <div class="ctl-row">
        <button class="btn primary" id="adRepair">🚀 V5.3 一鍵修補（清亂碼＋補毛色＋SP79補S+＋08新參數）</button>
        <button class="btn gold" id="adHotNow">⚡ 立即極速熱同步</button>
        <button class="btn success" id="adBackup">📦 匯出 9 分頁快照 JSON</button>
        <button class="btn warn" id="adReloadGz">⬇️ 清除 IDB 並重載 .gz 主庫</button>
      </div>
    </div>`;
  }

  pane.innerHTML = `
    <div class="chip-bar">
      <button class="chip ${A.sub==='foals'?'active':''}" data-as="foals">🐴 09幼駒 (${(APP.foals||[]).length})</button>
      <button class="chip ${A.sub==='systems'?'active':''}" data-as="systems">🧬 02系統表</button>
      <button class="chip ${A.sub==='ancestors'?'active':''}" data-as="ancestors">📜 03始祖字典</button>
      <button class="chip ${A.sub==='params04'?'active':''}" data-as="params04">⚖️ 04配種權重</button>
      <button class="chip ${A.sub==='params08'?'active':''}" data-as="params08">🎛️ 08總控參數</button>
      <button class="chip ${A.sub==='kana'?'active':''}" data-as="kana">🗣️ 日語＆五十音</button>
      <button class="chip ${A.sub==='diag'?'active':''}" data-as="diag">🛠️ 修補＆診斷</button>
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

  if (A.sub === 'kana') {
    renderKanaAdminPanel(pane.querySelector('#adKanaHost'));
  } else if (A.sub === 'foals') {
    pane.querySelector('#adFoalYear')?.addEventListener('change', (e) => { A.foalYear = e.target.value; renderAdmin(); });
    pane.querySelector('#adFoalSort')?.addEventListener('change', (e) => { A.foalSort = e.target.value; renderAdmin(); });
    pane.querySelector('#adAddFoal')?.addEventListener('click', () => openFoalModal(null));
    pane.querySelector('#adPurgeSL')?.addEventListener('click', async () => {
      if (!confirm('確定清除 09 表全部 SL 捨棄列？')) return;
      try { const r = await gasCall('purgeDiscardedFoals', {}); if (r.foals) APP.foals = r.foals; APP.emit('foals'); toast(`🧹 已清除 ${r.removed || 0} 列`); } catch (e) { toast('❌ ' + e.message); }
    });
    const foals = getSortedFoals();
    pane.querySelectorAll('.ad-prom').forEach((b) => b.addEventListener('click', async () => {
      try { const r = await gasCall('promoteFoal', { foal: foals[Number(b.dataset.i)] }); if (r.ranch) APP.ranch = r.ranch; invalidateGraph(); APP.emit('ranch'); toast('✅ 已轉入 01 幼駒'); } catch (e) { toast('❌ ' + e.message); }
    }));
    pane.querySelectorAll('.ad-fedit').forEach((b) => b.addEventListener('click', () => openFoalModal(foals[Number(b.dataset.i)])));
  } else if (A.sub === 'systems') {
    pane.querySelector('#adSysQ')?.addEventListener('change', (e) => { A.sysQ = e.target.value; renderAdmin(); });
    pane.querySelector('#nsAddBtn')?.addEventListener('click', async () => {
      const sys = {
        jp: pane.querySelector('#nsJp').value.trim(),
        key: pane.querySelector('#nsKey').value.trim(),
        kind: pane.querySelector('#nsKind').value,
        parentJp: pane.querySelector('#nsPar').value.trim(),
        sysType: pane.querySelector('#nsType').value,
        status: pane.querySelector('#nsStat').value.trim() || '確立',
        nicksTargets: pane.querySelector('#nsNick').value.trim()
      };
      if (!sys.jp && !sys.key) return toast('請輸入系統日文名或英文鍵');
      try {
        const r = await gasCall('addSystem', { system: sys });
        if (r.systems) APP.systems = r.systems;
        invalidateGraph(); APP.emit('bootstrap');
        toast(`✅ 已寫入 02 系統表：${sys.jp || sys.key} (${sys.kind}/${sys.sysType})`);
      } catch (e) { toast('❌ ' + e.message); }
    });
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
    pane.querySelector('#adAncYear')?.addEventListener('change', (e) => { A.ancYear = e.target.value; renderAdmin(); });
    pane.querySelector('#adAncSort')?.addEventListener('change', (e) => { A.ancSort = e.target.value; renderAdmin(); });
    pane.querySelector('#adAncQ')?.addEventListener('change', (e) => { A.ancQ = e.target.value; renderAdmin(); });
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
      invalidateGraph();
      try { await gasCall('saveParams', { scheduleParams: APP.scheduleParams }); APP.emit('all'); toast('✅ 08 總控參數已回寫（三洲上限/冠名/封殺即時生效）'); } catch (e) { toast('❌ ' + e.message); }
    });
  } else {
    pane.querySelector('#adRepair')?.addEventListener('click', async () => {
      try { toast('🚀 V5.3 一鍵修補中...'); const r = await gasCall('runRepair'); if (r.ranch) APP.ranch = r.ranch; if (r.systems) APP.systems = r.systems; if (r.scheduleParams) APP.scheduleParams = r.scheduleParams; invalidateGraph(); APP.emit('all'); alert(r.msg || '✅ 修補完成'); } catch (e) { toast('❌ ' + e.message); }
    });
    pane.querySelector('#adHotNow')?.addEventListener('click', () => syncHotSmart(false));
    pane.querySelector('#adBackup')?.addEventListener('click', () => exportLocalSnapshotJson());
    pane.querySelector('#adReloadGz')?.addEventListener('click', async () => { await idbClearAll(); await loadMasterData(true); toast('✅ 已重新下載解壓主庫'); });
  }
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'master', 'foals', 'lang', 'tab:admin'].includes(reason) && APP.activeTab === 'admin') {
    renderAdmin();
  }
});
