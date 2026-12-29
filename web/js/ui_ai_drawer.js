// WP10 2026 V5.6-P2A — 選配模式4 (M×N熱力矩陣) ＋ AI問診籃 ＋ 強制差異預覽確認版 JSON 回匯視窗
import { APP, gasCall, toast, openModalWithHistory, closeTopModal } from './api.js';
import { escHtml, normKey, invalidateGraph, formatHorseName } from './engine_graph.js';
import { getHorseMark } from './engine_filter_sort.js';
import {
  BRANCH_GOALS_PARAM_KEY, CHRONICLE_PARAM_KEY,
  loadStrategyProfile, upsertScheduleParam, getRoleFromNote
} from './engine_strategy.js';
import {
  MEETING_PROMPTS, buildFounderMacroSnapshot, buildMxNMatrix, buildAICompactPacket,
  loadAISentMap, loadAIExportHistory, recordAIExport, parseAndValidateAIDecisionJson,
  loadBranchGoals, loadSaveChronicle, appendChronicleLine
} from './engine_ai_pack.js';
import { getAssignMap, saveBreedAssignYear, applyBatchRoleChange } from './ui_strategy_bar.js';
import { openWashoutSandboxModal } from './ui_washout_modal.js';

const SYNC_HINT = '他機切換請重整頁面或點 ☁️ 全量重載';
const MX = {
  sireKeys: new Set(), initialized: false,
  marePool: 'core_ranch', meetingType: 'APR_BREED', showHistory: false, lastPacket: null
};

function initDefaultSires_(allSires) {
  if (MX.initialized && MX.sireKeys.size > 0) return;
  MX.initialized = true;
  MX.sireKeys.clear();
  allSires.slice(0, 10).forEach((s) => MX.sireKeys.add(`${normKey(s.nameJp)}_${Number(s.birthYear) || 0}`));
}

export function openAIDecisionImportModal(onApplied = null) {
  const body = document.getElementById('editModalBody');
  if (!body) return;
  let lastParsed = null;

  body.innerHTML = `<div class="card-hd">
    <div class="card-title">📥 匯入外部 AI 決策 JSON（強制預覽校驗・絕不盲寫）</div>
    <button type="button" class="btn sm" id="aiImpClose">✕</button>
  </div>
  <div class="muted" style="font-size:11.5px;margin-bottom:6px">支援欄位：<code>assignments:[{dam,sire,backup,exp}]</code>、<code>roles:[{horse,role}]</code>、<code>marks:[{horse,mark}]</code>、<code>regionMoves:[{horse,region}]</code>、<code>goalsDone:[id]</code>、<code>chronicleAdd:"..."</code></div>
  <textarea id="aiImpTxt" rows="7" placeholder='貼上 AI 產出的 JSON（含 \`\`\`json 區塊亦可自動剝除）...'></textarea>
  <div class="ctl-row" style="margin-top:7px">
    <button type="button" class="btn primary" id="aiImpParse">🔍 解析並預覽差異</button>
    <button type="button" class="btn success" id="aiImpCommit" disabled>✅ 確認寫入試算表</button>
  </div>
  <div id="aiImpPreview" style="margin-top:8px"></div>`;
  openModalWithHistory('editModal');

  body.querySelector('#aiImpClose')?.addEventListener('click', () => closeTopModal(false));
  const pvBox = body.querySelector('#aiImpPreview');
  const commitBtn = body.querySelector('#aiImpCommit');

  body.querySelector('#aiImpParse')?.addEventListener('click', () => {
    const res = parseAndValidateAIDecisionJson(body.querySelector('#aiImpTxt').value, APP);
    lastParsed = res;
    if (!res.ok) {
      commitBtn.disabled = true;
      pvBox.innerHTML = `<div class="card danger-banner" style="padding:7px">❌ ${escHtml(res.error)}</div>`;
      return;
    }
    commitBtn.disabled = res.totalValidOps === 0;
    pvBox.innerHTML = `<div class="prog-box" style="font-size:12px">
      <div><strong>📋 差異預覽（目標年 ${res.year}｜有效變更 ${res.totalValidOps} 筆｜攔截未命中 ${res.unresolved.length} 筆）：</strong></div>
      ${res.unresolved.length ? `<div style="color:var(--red);margin-top:4px">⚠️ <strong>以下馬名/參數未命中（不會寫入，請修正片假名）：</strong>${res.unresolved.map((u) => `<span class="badge b-danger" style="margin:2px">[${u.type}] ${escHtml(u.name)}：${escHtml(u.reason)}</span>`).join('')}</div>` : '<div class="badge b-ok" style="margin-top:4px">✅ 全部馬名校驗 100% 命中</div>'}
      ${res.assignments.length ? `<div style="margin-top:5px">🔒 <strong>配種鎖定 (${res.assignments.length})：</strong>${res.assignments.map((a) => `${escHtml(a.damName)}→${escHtml(a.sireName)}${a.backupSire ? `(備:${escHtml(a.backupSire)})` : ''}`).join('、')}</div>` : ''}
      ${res.roles.length ? `<div style="margin-top:4px">🏷️ <strong>角色 [角:...] (${res.roles.length})：</strong>${res.roles.map((r) => `${escHtml(r.nameJp)}→${escHtml(r.role || '清除')}`).join('、')}</div>` : ''}
      ${res.marks.length ? `<div style="margin-top:4px">★ <strong>印記 (${res.marks.length})：</strong>${res.marks.map((m) => `${escHtml(m.nameJp)}→${escHtml(m.mark || '清除')}`).join('、')}</div>` : ''}
      ${res.regionMoves.length ? `<div style="margin-top:4px">🌍 <strong>跨洲調度 batchUpdateRegion (${res.regionMoves.length})：</strong>${res.regionMoves.map((m) => `${escHtml(m.nameJp)}:${m.from}→${m.region}`).join('、')}</div>` : ''}
      ${res.goalsDone.length ? `<div style="margin-top:4px">🎯 <strong>勾銷分家目標：</strong>${escHtml(res.goalsDone.join(', '))}</div>` : ''}
      ${res.chronicleAdd ? `<div style="margin-top:4px">📜 <strong>新增編年史：</strong>${escHtml(res.chronicleAdd)}</div>` : ''}
    </div>`;
  });

  commitBtn?.addEventListener('click', async () => {
    if (!lastParsed || !lastParsed.ok || lastParsed.totalValidOps === 0) return;
    commitBtn.disabled = true;
    const p = lastParsed;
    const doneNotes = [];
    try {
      if (p.assignments.length) {
        const am = getAssignMap(p.year);
        p.assignments.forEach((a) => { am[a.damKey] = { sireName: a.sireName, damName: a.damName, backupSire: a.backupSire, exp: a.exp }; });
        await saveBreedAssignYear(am, p.year);
        doneNotes.push(`配種鎖定${p.assignments.length}`);
      }
      if (p.roles.length) {
        const byRole = new Map();
        p.roles.forEach((r) => { if (!byRole.has(r.role)) byRole.set(r.role, []); byRole.get(r.role).push({ nameJp: r.nameJp, birthYear: r.birthYear }); });
        for (const [role, items] of byRole.entries()) await applyBatchRoleChange(items, role);
        doneNotes.push(`角色${p.roles.length}`);
      }
      if (p.marks.length) {
        const byMark = new Map();
        p.marks.forEach((m) => { if (!byMark.has(m.mark)) byMark.set(m.mark, []); byMark.get(m.mark).push({ nameJp: m.nameJp, birthYear: m.birthYear }); });
        for (const [mk, items] of byMark.entries()) {
          const r = await gasCall('batchSetHorseMark', { items, mark: mk, syncToActive: true });
          if (Array.isArray(r.ranch)) APP.ranch = r.ranch;
        }
        doneNotes.push(`印記${p.marks.length}`);
      }
      if (p.regionMoves.length) {
        const byReg = new Map();
        p.regionMoves.forEach((m) => { if (!byReg.has(m.region)) byReg.set(m.region, []); byReg.get(m.region).push({ nameJp: m.nameJp, birthYear: m.birthYear }); });
        for (const [reg, items] of byReg.entries()) {
          const r = await gasCall('batchUpdateRegion', { items, region: reg });
          if (Array.isArray(r.ranch)) APP.ranch = r.ranch;
          if (Array.isArray(r.activeHorses) && !APP.scheduleDirty) APP.activeHorses = r.activeHorses;
        }
        doneNotes.push(`跨洲${p.regionMoves.length}`);
      }
      if (p.goalsDone.length || p.chronicleAdd) {
        let sp = APP.scheduleParams;
        if (p.goalsDone.length) {
          const gs = loadBranchGoals(APP).map((g) => p.goalsDone.includes(g.id) ? Object.assign({}, g, { done: true }) : g);
          const upG = upsertScheduleParam(sp, BRANCH_GOALS_PARAM_KEY, gs, '始祖宏觀', '分家目標看板(V5.6)');
          if (upG.ok) sp = upG.params;
        }
        if (p.chronicleAdd) {
          const ch = appendChronicleLine(loadSaveChronicle(APP), p.chronicleAdd);
          const upC = upsertScheduleParam(sp, CHRONICLE_PARAM_KEY, ch, '始祖宏觀', '存檔編年史15行(V5.6)');
          if (upC.ok) sp = upC.params;
        }
        if (sp !== APP.scheduleParams) {
          const r = await gasCall('saveParams', { scheduleParams: sp });
          APP.scheduleParams = Array.isArray(r.scheduleParams) ? r.scheduleParams : sp;
          doneNotes.push('08表目標/編年史');
        }
      }
      invalidateGraph(); APP.emit('all');
      closeTopModal(false);
      toast(`✅ 已批次套用 AI 決策（${doneNotes.join('・')}）；${SYNC_HINT}`, 4200);
      if (onApplied) onApplied();
    } catch (err) {
      commitBtn.disabled = false;
      toast('❌ 寫入失敗：' + err.message, 5000);
    }
  });
}

export function renderMatrixAiPanel(pane, ST, ctxBag) {
  const { graph, offIdx, siresPack, onRerender } = ctxBag;
  const prof = loadStrategyProfile(APP);
  const allSires = [...siresPack.aceOwnSires, ...siresPack.ownedSires, ...siresPack.youngOwnSires, ...siresPack.futureSires];
  initDefaultSires_(allSires);

  pane.querySelector('#brPreviewBanner').innerHTML = '';
  pane.querySelector('#brMasterCtrls').innerHTML = '';
  pane.querySelector('#brFilterCtrls').innerHTML = '';
  pane.querySelector('#brSortBar').innerHTML = '';
  pane.querySelector('#brAdvDrawer').style.display = 'none';
  pane.querySelector('#brAssignBar').innerHTML = '';

  const selectedSires = allSires.filter((s) => MX.sireKeys.has(`${normKey(s.nameJp)}_${Number(s.birthYear) || 0}`)).slice(0, 10);
  const allMares = (APP.ranch || []).filter((h) => {
    if (h.sex !== '牝') return false;
    if (MX.marePool === 'core_ranch') return h.ranchStatus === '在籍中' && (['★', '◎'].includes(getHorseMark(h)) || ['王牌', '獨苗', '洗血'].includes(getRoleFromNote(h.note)) || Number(h.subOutput || 0) >= 7);
    if (MX.marePool === 'all_plus_young') return ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus);
    return h.ranchStatus === '在籍中';
  });

  const macro = buildFounderMacroSnapshot(APP, { graph, strategyProfile: prof });
  const matrix = buildMxNMatrix(selectedSires, allMares, { graph, offspringIdx: offIdx, strategyProfile: prof, facilityMode: prof.facilityMode }, APP);
  const sentMap = loadAISentMap();
  const logs = loadAIExportHistory();
  const fullPkt = buildAICompactPacket(matrix, { meetingType: MX.meetingType, mode: 'FULL', macro, graph }, APP);
  const diffPkt = buildAICompactPacket(matrix, { meetingType: MX.meetingType, mode: 'DIFF_ONLY', macro, graph }, APP);

  pane.querySelector('#brModeHeader').innerHTML = `
    <div class="prog-box" style="margin-bottom:6px;font-size:11.5px;border-color:${macro.dAlerts.length ? 'var(--red)' : 'var(--accent)'}">
      <div><strong>👑 始祖 3+1 宏觀快照（將自動隨戰情包附帶）：</strong>${escHtml(macro.lines[0])}</div>
      <div class="muted" style="margin-top:2px">${escHtml(macro.lines[1])}｜${escHtml(macro.dStatus)}</div>
    </div>
    <div class="ctl-row" style="margin-bottom:5px">
      <span class="filter-lbl">🐴 母馬池：</span>
      <select id="mxMarePool" class="w-auto">
        <option value="core_ranch" ${MX.marePool === 'core_ranch' ? 'selected' : ''}>👑 核心主力(★/◎/仔≥7)</option>
        <option value="all_ranch" ${MX.marePool === 'all_ranch' ? 'selected' : ''}>🏠 全體在籍繁殖母馬</option>
        <option value="all_plus_young" ${MX.marePool === 'all_plus_young' ? 'selected' : ''}>🌱 在籍＋現役＋幼駒母馬</option>
      </select>
      <span class="filter-lbl">🎯 會議模板：</span>
      <select id="mxMeetingSel" class="w-auto">
        ${Object.values(MEETING_PROMPTS).map((m) => `<option value="${m.id}" ${MX.meetingType === m.id ? 'selected' : ''}>${escHtml(m.label)}</option>`).join('')}
      </select>
      <button type="button" class="btn sm primary" id="mxCopyFull">📋 複製AI戰情包 (~${fullPkt.estTokens} tok)</button>
      <button type="button" class="btn sm gold" id="mxCopyDiff">🔄 僅複製差異 (${diffPkt.rowCount}列)</button>
      <button type="button" class="btn sm success" id="mxImportJson">📥 匯入AI決策JSON</button>
      <button type="button" class="btn sm" id="mxToggleHist">🕒 歷程(${logs.length}/20)</button><button type="button" class="btn sm warn" id="mxOpenWashout">🧪 F1洗血沙盤</button><button type="button" class="btn sm" id="mxOpenSolver">🎯 5月排程初稿</button>
    </div>
    <div class="chip-bar" style="margin-bottom:0">
      <span class="filter-lbl">🐎 勾選種馬 (${selectedSires.length}/10)：</span>
      ${allSires.slice(0, 18).map((s) => {
        const k = `${normKey(s.nameJp)}_${Number(s.birthYear) || 0}`, on = MX.sireKeys.has(k);
        return `<button type="button" class="chip sm mx-sire-chk ${on ? 'active' : ''}" data-sk="${escHtml(k)}">${on ? '✓' : '+'} ${escHtml(formatHorseName(s, { owned: true }, APP).primary)}</button>`;
      }).join('')}
    </div>`;

  pane.querySelector('#brSummaryLine').innerHTML = `📊 M×N 熱力矩陣：<strong>${selectedSires.length} 種馬 × ${allMares.length} 母馬</strong>（口徑:${escHtml(prof.facilityMode)}・已自動除疾風水分）｜<span class="muted">綠字≥29・藍字26–28・★SP昇華Lv2・⚡外系反超</span>`;

  const listBox = pane.querySelector('#brResultList');
  const histHtml = MX.showHistory ? `<div class="card" style="padding:8px 10px"><div class="card-hd" style="margin-bottom:4px"><strong>🕒 最近 AI 戰情包匯出歷程 (${logs.length}/20)</strong></div>${logs.length ? logs.map((lg, i) => `<div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;padding:3px 0;border-bottom:1px solid rgba(39,53,79,0.5)"><span>${escHtml((lg.ts || '').slice(0, 16).replace('T', ' '))}｜${escHtml(lg.meetingType || '')} (${lg.mode})｜${lg.rowCount}母×${(lg.sireNames || []).length}公 (~${lg.estTokens}tok)</span><button type="button" class="btn sm mx-recopy" data-hi="${i}">📋重貼</button></div>`).join('') : '<div class="muted" style="font-size:11px">尚無匯出紀錄。</div>'}</div>` : '';

  listBox.innerHTML = `${histHtml}<div class="card" style="padding:6px"><div class="tbl-wrap"><table>
    <thead><tr><th>母馬 (齡/仔/系)</th><th>狀態</th>${matrix.sireMeta.map((s) => `<th style="text-align:center">${escHtml(s.shortName)}</th>`).join('')}<th>自/外 TOP</th><th>標記/防ロスト</th></tr></thead>
    <tbody>${matrix.rows.map((r) => `<tr>
      <td><strong>${escHtml(r.mare.nameJp)}</strong>${sentMap[r.rowKey] ? ` <span class="badge b-ok" title="已送AI:${sentMap[r.rowKey]}">✅AI</span>` : ''}<div class="muted" style="font-size:10px">${r.retCd && r.retCd.age !== null ? `${r.retCd.age}歲・剩${r.retCd.seasonsLeft}季` : '-'}｜仔${r.kodashi}｜${escHtml(r.sysLabel)}｜計${r.fit3}</div></td>
      <td style="font-size:10.5px;white-space:nowrap">${escHtml(r.stateStr)}</td>
      ${r.cells.map((c) => {
        if (c.res.forbidden) return '<td style="text-align:center;color:var(--muted)">-</td>';
        const ex = c.res.explosion;
        const col = (c.res.hasBlockedST || c.res.hasFutureSTShift) ? 'var(--red)' : (ex >= 29 ? 'var(--green)' : (ex >= 26 ? 'var(--accent)' : 'var(--text)'));
        return `<td style="text-align:center;font-weight:${ex >= 26 ? '800' : '500'};color:${col}" title="${escHtml(c.res.breakdown.join(' / '))}">${ex}${c.isSp2 ? '★' : ''}${c.res.isQualityTriple ? '🔥' : ''}${c.res.hasBlockedST || c.res.hasFutureSTShift ? '🔴' : ''}</td>`;
      }).join('')}
      <td style="font-size:11px;white-space:nowrap;font-weight:700;color:${r.outcrossSurpass ? 'var(--gold)' : 'var(--text)'}">${escHtml(r.topCode)}</td>
      <td style="font-size:10.5px">${escHtml(r.tags.join('、') || '-')}</td>
    </tr>`).join('') || '<tr><td colspan="12" class="muted">目前母馬池為空，請切換上方母馬池。</td></tr>'}</tbody>
  </table></div></div>`;

  pane.querySelector('#mxMarePool')?.addEventListener('change', (e) => { MX.marePool = e.target.value; onRerender(); });
  pane.querySelector('#mxMeetingSel')?.addEventListener('change', (e) => { MX.meetingType = e.target.value; onRerender(); });
  pane.querySelector('#mxToggleHist')?.addEventListener('click', () => { MX.showHistory = !MX.showHistory; onRerender(); });
  pane.querySelector('#mxImportJson')?.addEventListener('click', () => openAIDecisionImportModal(onRerender));
  pane.querySelector('#mxOpenWashout')?.addEventListener('click', () => openWashoutSandboxModal('washout', onRerender));
  pane.querySelector('#mxOpenSolver')?.addEventListener('click', () => openWashoutSandboxModal('solver', onRerender));
  pane.querySelectorAll('.mx-sire-chk').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.sk;
    if (MX.sireKeys.has(k)) MX.sireKeys.delete(k);
    else if (MX.sireKeys.size >= 10) return toast('最多同時勾選 10 匹種馬');
    else MX.sireKeys.add(k);
    onRerender();
  }));
  const doCopy = async (pkt) => {
    await navigator.clipboard.writeText(pkt.text).catch(() => {});
    recordAIExport({ meetingType: pkt.meetingType, mode: pkt.mode, sireNames: selectedSires.map((s) => s.nameJp), rowCount: pkt.rowCount, estTokens: pkt.estTokens, payload: pkt.text }, pkt.rowHashes);
    toast(`📋 已複製 ${pkt.mode === 'DIFF_ONLY' ? '差異' : '完整'}AI戰情包（${pkt.rowCount}母×${selectedSires.length}公・~${pkt.estTokens} tok）`);
    onRerender();
  };
  pane.querySelector('#mxCopyFull')?.addEventListener('click', () => doCopy(fullPkt));
  pane.querySelector('#mxCopyDiff')?.addEventListener('click', () => doCopy(diffPkt));
  listBox.querySelectorAll('.mx-recopy').forEach((b) => b.addEventListener('click', async () => {
    const lg = logs[Number(b.dataset.hi)];
    if (!lg || !lg.payload) return;
    await navigator.clipboard.writeText(lg.payload).catch(() => {});
    toast('📋 已從歷程重貼戰情包至剪貼簿');
  }));
}
