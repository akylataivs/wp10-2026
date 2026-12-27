/**
 * WP10 2026 V5.5-C — 分頁 6：⚙️ 系統管理
 * V5.5-C 升級：
 * 1. 02 系統表設為預設分頁，補齊 US% / EU% 熱編欄位 ＋ 零細(<2%)/流行(≥10%) 即時色標 ＋ 即時搜尋（免按 Enter）
 * 2. 移除重複的 09 幼駒頁籤（統一歸位我的牧場獨立子分頁）
 * 3. 🛠️ 修補＆診斷新增：「🔎 一鍵掃描同名／年代錯亂祖先」（點馬名直跳百科核對＋複製清單）與折疊抽屜「📦 舊封存紀錄檢視／還原／清空」
 */

import { APP, gasCall, toast, switchTab, idbClearAll, loadMasterData, exportLocalSnapshotJson, syncHotSmart } from './api.js';
import {
  escHtml, compareGojuon, invalidateGraph,
  getBannedRootList, buildBannedDescendantSet
} from './engine_graph.js';
import { evalSystemPopularity, scanPedigreeAnomalies } from './engine_filter_sort.js';
import { renderKanaAdminPanel } from './ui_kana_panel.js';

const A = { sub: 'systems', sysQ: '', ancQ: '', ancYear: 'ALL', ancSort: 'sheet', scanRes: null };

export function renderAdmin() {
  const pane = document.getElementById('pane-admin');
  if (!pane) return;
  let html = '';

  if (A.sub === 'kana') {
    html = '<div id="adKanaHost"></div>';
  } else if (A.sub === 'systems') {
    const qLow = A.sysQ.trim().toLowerCase();
    const rows = (APP.systems || []).map((s, i) => ({ s, i })).filter(({ s }) => !qLow || s.jp.toLowerCase().includes(qLow) || s.key.toLowerCase().includes(qLow) || String(s.parentJp || '').toLowerCase().includes(qLow));
    const popBadge = (s) => {
      const w = evalSystemPopularity(s, 'WORLD', 'JP'), jp = evalSystemPopularity(s, 'JP', 'JP');
      if (w.isRare || jp.isRare) return `<span class="badge b-rare-sys">🧬零細${jp.isRare && jp.pctKnown ? `(JP${jp.pct}%)` : ''}</span>`;
      if (w.isPopular || jp.isPopular) return '<span class="badge b-warn">🔥流行</span>';
      return '';
    };
    html = `<div class="card">
      <div class="card-hd">
        <div class="card-title">🧬 02_動態系統確立控制表 (${(APP.systems || []).length} 筆・顯示 ${rows.length} 筆)</div>
        <div class="ctl-row" style="margin:0">
          <input type="search" id="adSysQ" name="wp10_sys_q" autocomplete="off" spellcheck="false" value="${escHtml(A.sysQ)}" placeholder="即時搜尋系統名..." style="width:170px">
          <button class="btn primary" id="adSaveSys">💾 回寫 02 表</button>
        </div>
      </div>

      <details class="acc" style="margin-bottom:8px">
        <summary>➕ 新增已確立子／親系統（如 1976 トキノミノル 確立直錄 02 表）</summary>
        <div class="grid-4" style="margin-top:7px">
          <div class="field"><label>系統日文名 *</label><input type="text" id="nsJp" placeholder="如 トキノミノル"></div>
          <div class="field"><label>英文鍵 *</label><input type="text" id="nsKey" placeholder="如 Tokino Minoru"></div>
          <div class="field"><label>種類</label><select id="nsKind"><option value="子">子系統</option><option value="親">親系統</option><option value="世">世界系統</option></select></div>
          <div class="field"><label>所屬親系統</label><input type="text" id="nsPar" placeholder="如 ヘロド"></div>
          <div class="field"><label>特性</label><select id="nsType"><option value="SP">SP</option><option value="無">無</option><option value="ST">ST</option></select></div>
          <div class="field"><label>状況</label><input type="text" id="nsStat" value="確立"></div>
          <div class="field"><label>ニックス對象</label><input type="text" id="nsNick" placeholder="如 ヒンドスタン,ボワルセル"></div>
          <div class="field" style="justify-content:flex-end"><button class="btn success" id="nsAddBtn">➕ 寫入新系統</button></div>
        </div>
      </details>

      <div class="tbl-wrap"><table>
        <thead><tr><th>系統名</th><th>種</th><th>所屬親系統</th><th>特性</th><th>世界%</th><th>JP%</th><th>EU%</th><th>US%</th><th>状況</th><th>ニックス對象</th><th>封殺</th></tr></thead>
        <tbody id="adSysTbody">${rows.map(({ s, i }) => `<tr>
          <td><strong>${escHtml(s.jp)}</strong> ${popBadge(s)}<div class="muted" style="font-size:10.5px">${escHtml(s.key)}</div></td>
          <td>${escHtml(s.kind)}</td>
          <td><input type="text" class="s-par" data-i="${i}" value="${escHtml(s.parentJp || '')}" style="width:86px"></td>
          <td><select class="s-typ" data-i="${i}" style="width:58px">${['SP', 'ST', '無'].map((t) => `<option ${s.sysType === t ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
          <td><input type="number" step="0.1" class="s-wp" data-i="${i}" value="${s.worldPct || 0}" style="width:54px"></td>
          <td><input type="number" step="0.1" class="s-jp" data-i="${i}" value="${s.jpPct || 0}" style="width:54px"></td>
          <td><input type="number" step="0.1" class="s-eu" data-i="${i}" value="${s.euPct || 0}" style="width:54px"></td>
          <td><input type="number" step="0.1" class="s-us" data-i="${i}" value="${s.usPct || 0}" style="width:54px"></td>
          <td><input type="text" class="s-st" data-i="${i}" value="${escHtml(s.status || '')}" style="width:68px"></td>
          <td><input type="text" class="s-nk" data-i="${i}" value="${escHtml(s.nicksTargets || '')}" style="min-width:115px"></td>
          <td><input type="checkbox" class="s-blk w-auto" data-i="${i}" ${s.blocked ? 'checked' : ''}></td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>`;
  } else if (A.sub === 'ancestors') {
    const aq = A.ancQ.trim().toLowerCase();
    const aYears = [...new Set((APP.ancestors || []).map((a) => Number(a.birthYear || 0)).filter((y) => y > 1700))].sort((a, b) => b - a);
    if (A.ancYear !== 'ALL' && !aYears.includes(Number(A.ancYear))) A.ancYear = 'ALL';
    const ancList = (APP.ancestors || []).filter((a) => (A.ancYear === 'ALL' || Number(a.birthYear || 0) === Number(A.ancYear)) && (!aq || [a.en, a.jp, a.sireRaw, a.damRaw, a.root, a.shiftWarn].some((x) => String(x || '').toLowerCase().includes(aq))));
    if (A.ancSort === 'year_desc') ancList.sort((a, b) => ((Number(b.birthYear) || 0) - (Number(a.birthYear) || 0)) || compareGojuon(a.jp || a.en, b.jp || b.en));
    else if (A.ancSort === 'year_asc') ancList.sort((a, b) => ((Number(a.birthYear) || 0) - (Number(b.birthYear) || 0)) || compareGojuon(a.jp || a.en, b.jp || b.en));
    else if (A.ancSort === 'gojuon') ancList.sort((a, b) => compareGojuon(a.jp || a.en, b.jp || b.en));
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">📜 03_古典始祖修正字典（${(APP.ancestors || []).length} 筆）</div></div>
      <div class="grid-4" style="margin-bottom:8px">
        <div class="field"><label>英文名 *</label><input type="text" id="anEn" placeholder="如 Halo"></div>
        <div class="field"><label>日文名 *</label><input type="text" id="anJp" placeholder="如 ヘイロー"></div>
        <div class="field"><label>生年</label><input type="number" id="anYr" placeholder="1969"></div>
        <div class="field"><label>性別</label><select id="anSex"><option>牡</option><option>牝</option></select></div>
        <div class="field"><label>父馬名</label><input type="text" id="anSire"></div>
        <div class="field"><label>母馬名</label><input type="text" id="anDam"></div>
        <div class="field"><label>所屬系統</label><input type="text" id="anRoot"></div>
        <div class="field"><label>轉性預警 / 備註</label><input type="text" id="anWarn"></div>
      </div>
      <div class="ctl-row">
        <button class="btn primary" id="anAddBtn">➕ 新增寫入 03 表</button>
        <select id="adAncYear" class="w-auto"><option value="ALL">全生年</option>${aYears.map((y) => `<option value="${y}" ${String(A.ancYear) === String(y) ? 'selected' : ''}>${y}年</option>`).join('')}</select>
        <select id="adAncSort" class="w-auto"><option value="sheet" ${A.ancSort === 'sheet' ? 'selected' : ''}>預設序</option><option value="year_desc" ${A.ancSort === 'year_desc' ? 'selected' : ''}>📅生年新→舊</option><option value="year_asc" ${A.ancSort === 'year_asc' ? 'selected' : ''}>📅生年舊→新</option><option value="gojuon" ${A.ancSort === 'gojuon' ? 'selected' : ''}>PS5五十音</option></select>
        <input type="search" id="adAncQ" name="wp10_anc_q" autocomplete="off" spellcheck="false" value="${escHtml(A.ancQ)}" placeholder="搜尋 03 字典..." style="max-width:220px;margin-left:auto">
      </div>
      <div class="tbl-wrap" style="max-height:380px;overflow-y:auto"><table>
        <thead><tr><th>英文名</th><th>日文名</th><th>生年/性</th><th>父 × 母</th><th>系統</th><th>預警/備註</th></tr></thead>
        <tbody>${ancList.slice(0, 120).map((a) => `<tr><td><strong>${escHtml(a.en)}</strong></td><td>${escHtml(a.jp)}</td><td>${a.birthYear || '-'} ${escHtml(a.sex || '')}</td><td style="font-size:11.5px">${escHtml(a.sireRaw || '-')} × ${escHtml(a.damRaw || '-')}</td><td><span class="badge b-sp">${escHtml(a.root || '-')}</span></td><td class="muted" style="font-size:11px">${escHtml(a.shiftWarn || a.note || '')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">無符合條件之 03 字典紀錄。</td></tr>'}</tbody>
      </table></div>
    </div>`;
  } else if (A.sub === 'params04') {
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">⚖️ 04_配合理論與選配權重表（A / B / C 三劇本熱編）</div><button class="btn primary" id="adSave04">💾 回寫 04 表</button></div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>分類</th><th>參數名稱 (鍵)</th><th>劇本A</th><th>劇本B</th><th>劇本C</th><th>說明</th></tr></thead>
        <tbody>${(APP.breedingParams || []).map((p, i) => `<tr><td><span class="badge b-sp">${escHtml(p.category)}</span></td><td><strong>${escHtml(p.label)}</strong><div class="mono muted" style="font-size:10.5px">${escHtml(p.key)}</div></td><td><input type="text" class="p04-a" data-i="${i}" value="${escHtml(String(p.presetA ?? ''))}" style="width:68px"></td><td><input type="text" class="p04-b" data-i="${i}" value="${escHtml(String(p.presetB ?? ''))}" style="width:68px"></td><td><input type="text" class="p04-c" data-i="${i}" value="${escHtml(String(p.presetC ?? ''))}" style="width:68px"></td><td class="muted" style="font-size:11px">${escHtml(p.desc)}</td></tr>`).join('')}</tbody>
      </table></div>
    </div>`;
  } else if (A.sub === 'params08') {
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">🎛️ 08_排程與經營總控參數 (${(APP.scheduleParams || []).length} 筆)</div><button class="btn primary" id="adSave08">💾 回寫 08 表</button></div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>分類</th><th>參數鍵</th><th>設定值</th><th>說明</th></tr></thead>
        <tbody>${(APP.scheduleParams || []).map((p, i) => `<tr><td><span class="badge b-sp">${escHtml(p.category)}</span></td><td class="mono" style="font-size:11.5px">${escHtml(p.key)}</td><td><input type="text" class="p08-v" data-i="${i}" value="${escHtml(String(p.value ?? ''))}" style="min-width:170px"></td><td class="muted" style="font-size:11px">${escHtml(p.desc)}</td></tr>`).join('')}</tbody>
      </table></div>
    </div>`;
  } else {
    const banRoots = getBannedRootList(APP), banDesc = buildBannedDescendantSet(APP);
    const archivedList = (APP.ranch || []).filter((h) => ['舊檔封存', '已退役售出'].includes(h.ranchStatus));
    const sr = A.scanRes;
    html = `<div class="card">
      <div class="card-hd"><div class="card-title">🛠️ V5.5 雲端修補、同名／年代錯亂掃描、舊封存整理與診斷</div></div>
      <div class="grid-3" style="margin-bottom:9px">
        <div class="prog-box"><div class="muted">主庫來源（自動偵測 .gz 更新）</div><div style="font-weight:700">${escHtml(APP.masterSource)}</div></div>
        <div class="prog-box"><div class="muted">綁定試算表</div><div style="font-weight:700">${escHtml(APP.sheetName || '未連線')}</div></div>
        <div class="prog-box"><div class="muted">MD5 熱指紋</div><div class="mono" style="font-size:10.5px">01:${escHtml(APP.hotDigests.ranch || '-')}<br>05:${escHtml(APP.hotDigests.active || '-')}</div></div>
      </div>
      <div class="prog-box" style="margin-bottom:9px;font-size:12px">⛔ <strong>封殺源頭 (${banRoots.length}) → 連鎖屏蔽 ${banDesc.count} 匹：</strong>${banRoots.map((r) => `<span class="badge b-danger" style="margin:2px">${escHtml(r.raw)}</span>`).join('') || '<span class="muted">無</span>'}</div>
      <div class="ctl-row">
        <button class="btn primary" id="adScanPed">🔎 一鍵掃描同名／年代錯亂祖先</button>
        <button class="btn" id="adRepair">🚀 雲端一鍵修補</button>
        <button class="btn gold" id="adHotNow">⚡ 立即極速熱同步</button>
        <button class="btn success" id="adBackup">📦 匯出 9 分頁快照</button>
        <button class="btn warn" id="adReloadGz">⬇️ 重載 .gz 主庫</button>
      </div>

      ${sr ? `<div class="prog-box" style="margin-top:8px">
        <div class="card-hd" style="margin-bottom:5px">
          <strong style="font-size:12.5px">🔎 掃描完成（共檢驗 ${sr.scannedCount.toLocaleString()} 筆｜歲差/串台 ${sr.yearAnomalies.length}｜退役異常 ${sr.retireAnomalies.length}｜無ID同名碰撞 ${sr.homonymNoId.length}）</strong>
          <button class="btn sm" id="adCopyScan">📋 複製異常清單</button>
        </div>
        ${sr.totalIssues === 0 ? '<div class="badge b-ok">✅ 全庫零異常！血統與退役年 100% 乾淨。</div>' : `
          ${sr.yearAnomalies.length ? `<div style="margin-bottom:6px"><strong style="font-size:11.5px;color:var(--red)">⚠️ 父子歲差異常／近代串台 (${sr.yearAnomalies.length})：</strong><div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:3px">${sr.yearAnomalies.slice(0, 40).map((x) => `<button type="button" class="badge b-danger ad-jump-en" data-q="${escHtml(x.nameJp)}" style="cursor:pointer">[${x.srcTag}] ${escHtml(x.nameJp)}(${x.birthYear}) ${x.role}:${escHtml(x.target)} ${escHtml(x.reason)}</button>`).join('')}</div></div>` : ''}
          ${sr.retireAnomalies.length ? `<div style="margin-bottom:6px"><strong style="font-size:11.5px;color:var(--gold)">⚠️ 競退／繁退年異常 (${sr.retireAnomalies.length})：</strong><div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:3px">${sr.retireAnomalies.slice(0, 40).map((x) => `<button type="button" class="badge b-warn ad-jump-en" data-q="${escHtml(x.nameJp)}" style="cursor:pointer">[${x.srcTag}] ${escHtml(x.nameJp)}(${x.birthYear}) ${x.field}:${x.value} (${x.diff}歲)</button>`).join('')}</div></div>` : ''}
          ${sr.homonymNoId.length ? `<div><strong style="font-size:11.5px;color:var(--accent)">ℹ️ 無 ID 多生年同名碰撞 (${sr.homonymNoId.length})：</strong><div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:3px">${sr.homonymNoId.slice(0, 40).map((x) => `<button type="button" class="badge b-sp ad-jump-en" data-q="${escHtml(x.nameJp)}" style="cursor:pointer">[${x.srcTag}] ${escHtml(x.nameJp)}(${x.birthYear}) ${x.role}:${escHtml(x.target)} [${x.years.join('/')}]</button>`).join('')}</div></div>` : ''}
        `}
      </div>` : ''}

      <details class="acc" style="margin-top:9px">
        <summary>📦 舊封存紀錄檢視／還原／清空（共 ${archivedList.length} 筆・已移出我的牧場主介面）</summary>
        <div style="margin-top:7px">
          ${archivedList.length ? `<div class="ctl-row"><button class="btn sm danger" id="adPurgeArch">🗑️ 一鍵清空全部 ${archivedList.length} 筆舊封存</button></div>
          <div class="tbl-wrap" style="max-height:240px;overflow-y:auto"><table>
            <thead><tr><th>馬名</th><th>生年/性</th><th>原狀態</th><th>區域</th><th>操作</th></tr></thead>
            <tbody>${archivedList.map((h, ai) => `<tr><td><strong>${escHtml(h.nameJp)}</strong></td><td>${h.birthYear} ${h.sex}</td><td>${escHtml(h.ranchStatus)}</td><td>${escHtml(h.region || 'JP')}</td><td style="white-space:nowrap"><button class="btn sm success ad-rest-arch" data-ai="${ai}">↩️還原在籍</button> <button class="btn sm danger ad-del-arch" data-ai="${ai}">🗑️刪</button></td></tr>`).join('')}</tbody>
          </table></div>` : '<div class="muted" style="font-size:11.5px">目前 01 表無任何舊封存紀錄。</div>'}
        </div>
      </details>
    </div>`;
  }

  pane.innerHTML = `<div class="chip-bar">
    <button class="chip ${A.sub === 'systems' ? 'active' : ''}" data-as="systems">🧬 02系統表</button>
    <button class="chip ${A.sub === 'ancestors' ? 'active' : ''}" data-as="ancestors">📜 03始祖字典</button>
    <button class="chip ${A.sub === 'params04' ? 'active' : ''}" data-as="params04">⚖️ 04配種權重</button>
    <button class="chip ${A.sub === 'params08' ? 'active' : ''}" data-as="params08">🎛️ 08總控參數</button>
    <button class="chip ${A.sub === 'kana' ? 'active' : ''}" data-as="kana">🗣️ 日語＆五十音</button>
    <button class="chip ${A.sub === 'diag' ? 'active' : ''}" data-as="diag">🛠️ 修補＆診斷</button>
  </div>${html}`;

  pane.querySelectorAll('[data-as]').forEach((b) => b.addEventListener('click', () => { A.sub = b.dataset.as; renderAdmin(); }));

  const parseInp = (raw) => { const s = String(raw || '').trim(); if (s.toUpperCase() === 'TRUE') return true; if (s.toUpperCase() === 'FALSE') return false; return (s !== '' && !isNaN(Number(s))) ? Number(s) : s; };

  if (A.sub === 'kana') {
    renderKanaAdminPanel(pane.querySelector('#adKanaHost'));
  } else if (A.sub === 'systems') {
    let comp = false, tmr = null;
    const sInp = pane.querySelector('#adSysQ');
    const applySysQ = () => { A.sysQ = sInp.value; renderAdmin(); const el = pane.querySelector('#adSysQ'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } };
    sInp?.addEventListener('compositionstart', () => { comp = true; });
    sInp?.addEventListener('compositionend', () => { comp = false; applySysQ(); });
    sInp?.addEventListener('input', () => { if (comp) return; clearTimeout(tmr); tmr = setTimeout(applySysQ, 200); });
    pane.querySelector('#nsAddBtn')?.addEventListener('click', async () => {
      const sys = { jp: pane.querySelector('#nsJp').value.trim(), key: pane.querySelector('#nsKey').value.trim(), kind: pane.querySelector('#nsKind').value, parentJp: pane.querySelector('#nsPar').value.trim(), sysType: pane.querySelector('#nsType').value, status: pane.querySelector('#nsStat').value.trim() || '確立', nicksTargets: pane.querySelector('#nsNick').value.trim() };
      if (!sys.jp && !sys.key) return toast('請輸入系統日文名或英文鍵');
      try { const r = await gasCall('addSystem', { system: sys }); if (r.systems) APP.systems = r.systems; invalidateGraph(); APP.emit('bootstrap'); toast(`✅ 已寫入 02 系統表：${sys.jp || sys.key}`); } catch (e) { toast('❌ ' + e.message); }
    });
    pane.querySelector('#adSaveSys')?.addEventListener('click', async () => {
      pane.querySelectorAll('.s-par').forEach((el) => { APP.systems[Number(el.dataset.i)].parentJp = el.value.trim(); });
      pane.querySelectorAll('.s-typ').forEach((el) => { APP.systems[Number(el.dataset.i)].sysType = el.value; });
      pane.querySelectorAll('.s-wp').forEach((el) => { APP.systems[Number(el.dataset.i)].worldPct = Number(el.value) || 0; });
      pane.querySelectorAll('.s-jp').forEach((el) => { APP.systems[Number(el.dataset.i)].jpPct = Number(el.value) || 0; });
      pane.querySelectorAll('.s-eu').forEach((el) => { APP.systems[Number(el.dataset.i)].euPct = Number(el.value) || 0; });
      pane.querySelectorAll('.s-us').forEach((el) => { APP.systems[Number(el.dataset.i)].usPct = Number(el.value) || 0; });
      pane.querySelectorAll('.s-st').forEach((el) => { APP.systems[Number(el.dataset.i)].status = el.value.trim(); });
      pane.querySelectorAll('.s-nk').forEach((el) => { APP.systems[Number(el.dataset.i)].nicksTargets = el.value.trim(); });
      pane.querySelectorAll('.s-blk').forEach((el) => { APP.systems[Number(el.dataset.i)].blocked = el.checked; });
      invalidateGraph();
      try { await gasCall('saveSystems', { systemsList: APP.systems }); APP.emit('bootstrap'); toast('✅ 02 系統表（含世界/JP/EU/US%）已回寫'); } catch (e) { toast('❌ ' + e.message); }
    });
  } else if (A.sub === 'ancestors') {
    pane.querySelector('#adAncYear')?.addEventListener('change', (e) => { A.ancYear = e.target.value; renderAdmin(); });
    pane.querySelector('#adAncSort')?.addEventListener('change', (e) => { A.ancSort = e.target.value; renderAdmin(); });
    pane.querySelector('#adAncQ')?.addEventListener('change', (e) => { A.ancQ = e.target.value; renderAdmin(); });
    pane.querySelector('#anAddBtn')?.addEventListener('click', async () => {
      const anc = { en: pane.querySelector('#anEn').value.trim(), jp: pane.querySelector('#anJp').value.trim(), birthYear: Number(pane.querySelector('#anYr').value) || '', sex: pane.querySelector('#anSex').value, sireRaw: pane.querySelector('#anSire').value.trim(), damRaw: pane.querySelector('#anDam').value.trim(), root: pane.querySelector('#anRoot').value.trim(), shiftWarn: pane.querySelector('#anWarn').value.trim() };
      if (!anc.en && !anc.jp) return toast('請輸入英文名或日文名');
      try { const r = await gasCall('addAncestor', { ancestor: anc }); if (r.ancestors) APP.ancestors = r.ancestors; invalidateGraph(); APP.emit('bootstrap'); toast('✅ 已寫入 03 古典始祖字典'); } catch (e) { toast('❌ ' + e.message); }
    });
  } else if (A.sub === 'params04') {
    pane.querySelector('#adSave04')?.addEventListener('click', async () => {
      pane.querySelectorAll('.p04-a').forEach((el) => { APP.breedingParams[Number(el.dataset.i)].presetA = parseInp(el.value); });
      pane.querySelectorAll('.p04-b').forEach((el) => { APP.breedingParams[Number(el.dataset.i)].presetB = parseInp(el.value); });
      pane.querySelectorAll('.p04-c').forEach((el) => { APP.breedingParams[Number(el.dataset.i)].presetC = parseInp(el.value); });
      try { await gasCall('saveParams', { breedingParams: APP.breedingParams }); APP.emit('all'); toast('✅ 04 配種權重表已回寫'); } catch (e) { toast('❌ ' + e.message); }
    });
  } else if (A.sub === 'params08') {
    pane.querySelector('#adSave08')?.addEventListener('click', async () => {
      pane.querySelectorAll('.p08-v').forEach((el) => { APP.scheduleParams[Number(el.dataset.i)].value = parseInp(el.value); });
      invalidateGraph();
      try { await gasCall('saveParams', { scheduleParams: APP.scheduleParams }); APP.emit('all'); toast('✅ 08 總控參數已回寫'); } catch (e) { toast('❌ ' + e.message); }
    });
  } else {
    const archivedList = (APP.ranch || []).filter((h) => ['舊檔封存', '已退役售出'].includes(h.ranchStatus));
    pane.querySelector('#adScanPed')?.addEventListener('click', () => {
      const t0 = performance.now();
      A.scanRes = scanPedigreeAnomalies(APP, 120);
      renderAdmin();
      toast(`🔎 掃描完成 (${((performance.now() - t0) / 1000).toFixed(2)}s)：發現 ${A.scanRes.totalIssues} 處異常`);
    });
    pane.querySelector('#adCopyScan')?.addEventListener('click', async () => {
      if (!A.scanRes) return;
      const lines = [
        ...A.scanRes.yearAnomalies.map((x) => `[歲差/串台][${x.srcTag}] ${x.nameJp}(${x.birthYear}) ${x.role}:${x.target} ${x.reason}`),
        ...A.scanRes.retireAnomalies.map((x) => `[退役異常][${x.srcTag}] ${x.nameJp}(${x.birthYear}) ${x.field}:${x.value}`),
        ...A.scanRes.homonymNoId.map((x) => `[無ID同名][${x.srcTag}] ${x.nameJp}(${x.birthYear}) ${x.role}:${x.target} [${x.years.join('/')}]`)
      ];
      await navigator.clipboard.writeText(lines.join('\n')).catch(() => {});
      toast(`📋 已複製 ${lines.length} 筆異常清單`);
    });
    pane.querySelectorAll('.ad-jump-en').forEach((b) => b.addEventListener('click', () => { APP.pendingEncycQuery = b.dataset.q || ''; switchTab('encyclopedia'); }));
    pane.querySelector('#adPurgeArch')?.addEventListener('click', async () => {
      if (!confirm(`確定永久清空全部 ${archivedList.length} 筆舊封存紀錄？`)) return;
      try {
        const items = archivedList.map((h) => ({ nameJp: h.nameJp, birthYear: h.birthYear }));
        const r = await gasCall('batchDeleteRanchHorses', { items, alsoDeleteActive: false });
        if (r.ranch) APP.ranch = r.ranch;
        invalidateGraph(); APP.emit('ranch'); renderAdmin(); toast(`🗑️ 已清空 ${r.deleted01 || items.length} 筆舊封存`);
      } catch (e) { toast('❌ ' + e.message); }
    });
    pane.querySelectorAll('.ad-rest-arch').forEach((b) => b.addEventListener('click', async () => {
      const h = archivedList[Number(b.dataset.ai)]; if (!h) return;
      try { const r = await gasCall('upsertRanchHorse', { horse: Object.assign({}, h, { ranchStatus: '在籍中' }), originalKey: { nameJp: h.nameJp, birthYear: h.birthYear } }); if (r.ranch) APP.ranch = r.ranch; invalidateGraph(); APP.emit('ranch'); renderAdmin(); toast(`↩️ 已還原在籍：${h.nameJp}`); } catch (e) { toast('❌ ' + e.message); }
    }));
    pane.querySelectorAll('.ad-del-arch').forEach((b) => b.addEventListener('click', async () => {
      const h = archivedList[Number(b.dataset.ai)]; if (!h || !confirm(`確定永久刪除 ${h.nameJp}？`)) return;
      try { const r = await gasCall('deleteRanchHorse', { nameJp: h.nameJp, birthYear: h.birthYear, alsoDeleteActive: false }); if (r.ranch) APP.ranch = r.ranch; invalidateGraph(); APP.emit('ranch'); renderAdmin(); toast(`🗑️ 已刪除：${h.nameJp}`); } catch (e) { toast('❌ ' + e.message); }
    }));
    pane.querySelector('#adRepair')?.addEventListener('click', async () => {
      try { toast('🚀 雲端一鍵修補中...'); const r = await gasCall('runRepair'); if (r.ranch) APP.ranch = r.ranch; if (r.systems) APP.systems = r.systems; if (r.scheduleParams) APP.scheduleParams = r.scheduleParams; invalidateGraph(); APP.emit('all'); alert(r.msg || '✅ 修補完成'); } catch (e) { toast('❌ ' + e.message); }
    });
    pane.querySelector('#adHotNow')?.addEventListener('click', () => syncHotSmart(false));
    pane.querySelector('#adBackup')?.addEventListener('click', () => exportLocalSnapshotJson());
    pane.querySelector('#adReloadGz')?.addEventListener('click', async () => { await idbClearAll(); await loadMasterData(true); toast('✅ 已重載主庫'); });
  }
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'master', 'foals', 'lang', 'tab:admin'].includes(reason) && APP.activeTab === 'admin') renderAdmin();
});
