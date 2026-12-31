// WP10 2026 V6.0.4 — 獨立高階沙盤彈窗（🧪 F1 一代洗血模擬器 ＆ 🎯 單年度 5 月衝突排程初稿）
// 徹底拔除寫死 5 匹外父與 10 匹上限：動態讀取 01 種馬／待買／08 副系 ＋ 2.1 萬筆全庫自由搜尋外父
import { APP, toast, openModalWithHistory, closeTopModal } from './api.js';
import { escHtml, normKey, classifyMasterSource, buildGraphIndex, formatHorseName, formatHorseNameHtml, getOutcrossSiresList } from './engine_graph.js';
import { resolveCoreBranchSires } from './engine_filter_sort.js';
import { loadStrategyProfile, getRoleFromNote, stripRanchPrefix } from './engine_strategy.js';
import {
  simulateWashoutDaughter, scanWashoutCandidates, formatWashoutPacketForAI, solveMayBreedingSchedule
} from './engine_washout.js';
import { getAssignMap, saveBreedAssignYear } from './ui_strategy_bar.js';

const SB = {
  tab: 'washout', extSireKey: '', mareKey: '__ALL__',
  extSearch: '', customExtSire: null, focusExtSearch: false,
  assumeGreat: true, simEstablish: true, sim3C: false,
  solverAvoidST: true, solverAllowInb: false, quotaMap: {}, lastSolve: null
};

const fmtOwned_ = (nameOrObj, owned = true) => {
  const fn = formatHorseName(nameOrObj, { owned }, APP);
  return fn.secondary ? `${fn.primary} (${fn.secondary})` : fn.primary;
};

export function collectDynamicWashoutSires(g, ctx = APP, customSire = null) {
  const out = [], seen = new Set();
  const push = (s, tag, owned = false) => {
    if (!s || s.sex !== '牡') return;
    const k = `${normKey(s.nameJp || s.nameEn)}_${Number(s.birthYear) || 0}`;
    if (!k || seen.has(k)) return;
    seen.add(k);
    const disp = formatHorseName(s, { owned }, ctx).primary;
    out.push({ key: k, sire: s, label: `${tag}${disp} (${s.birthYear || '?'})` });
  };
  if (customSire) push(customSire, '🔍', false);
  (ctx.ranch || []).filter((h) => h && h.sex === '牡' && ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus)).forEach((h) => push(h, '🏠', true));
  (ctx.ranch || []).filter((h) => h && h.sex === '牡' && ['待買清單', '🌟未來副系種馬'].includes(h.ranchStatus)).forEach((h) => push(h, '🛒', false));
  getOutcrossSiresList(ctx).forEach((o) => {
    const h = g ? g.lookupHorse(o.name) : null;
    if (h) push(h, '🌟', false);
    else if (o.name) push({ nameJp: o.name, birthYear: o.birthYear || 0, sex: '牡', region: o.region || 'US' }, '🌟', false);
  });
  return out;
}

export function searchMasterStallions(query, master = [], limit = 12) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return [];
  const hits = [];
  for (let i = 0; i < (master || []).length; i++) {
    const h = master[i];
    if (!h || h.sex !== '牡') continue;
    const src = classifyMasterSource(h);
    if (src.isExternalAncestor || src.isRetireStub) continue;
    if (String(h.nameJp || '').toLowerCase().includes(q) || String(h.nameEn || '').toLowerCase().includes(q)) {
      hits.push(h);
      if (hits.length >= limit) break;
    }
  }
  return hits;
}

export function openWashoutSandboxModal(initialTab = 'washout', onApplied = null) {
  const body = document.getElementById('editModalBody');
  if (!body) return;
  SB.tab = initialTab === 'solver' ? 'solver' : 'washout';
  const gy = Number(APP.gameYear) || 1968;
  const g = buildGraphIndex(APP);
  const prof = loadStrategyProfile(APP);
  const branchSires = resolveCoreBranchSires(APP, g, prof);
  const ranchMares = (APP.ranch || []).filter((h) => h.sex === '牝' && h.ranchStatus === '在籍中');

  const renderInner = () => {
    const extPool = collectDynamicWashoutSires(g, APP, SB.customExtSire);
    if ((!SB.extSireKey || !extPool.some((x) => x.key === SB.extSireKey)) && extPool.length) {
      SB.extSireKey = extPool[0].key;
    }
    const ranchSires = [
      ...(APP.ranch || []).filter((h) => h && h.sex === '牡' && ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus)),
      ...extPool.map((x) => x.sire)
    ].filter((v, i, a) => v && a.findIndex((x) => normKey(x.nameJp) === normKey(v.nameJp)) === i);

    if (SB.tab === 'washout') {
      const extObj = (extPool.find((x) => x.key === SB.extSireKey) || extPool[0] || {}).sire || null;
      const targetMares = SB.mareKey === '__ALL__'
        ? ranchMares
        : ranchMares.filter((m) => `${normKey(m.nameJp)}_${Number(m.birthYear) || 0}` === SB.mareKey);
      const swOpts = {
        graph: g, strategyProfile: prof, facilityMode: prof.facilityMode,
        assumeExtGreatSire: SB.assumeGreat, simExtEstablish: SB.simEstablish, simDaughterTripleCrown: SB.sim3C
      };
      const results = extObj
        ? (SB.mareKey === '__ALL__'
          ? scanWashoutCandidates(extObj, targetMares, branchSires, swOpts, APP).slice(0, 25)
          : targetMares.map((m) => simulateWashoutDaughter(extObj, m, branchSires, swOpts, APP)))
        : [];
      const bCols = branchSires.map((b) => b.label);
      const masterHits = searchMasterStallions(SB.extSearch, APP.master || [], 12);

      body.innerHTML = `<div class="card-hd">
        <div class="card-title">🧪 高階沙盤（零誤差 F1 洗血 ＆ 單季 5 月排程初稿）</div>
        <button type="button" class="btn sm" id="sbClose">✕</button>
      </div>
      <div class="mode-tabs" style="margin-bottom:7px">
        <button type="button" class="mode-tab active" data-sbt="washout">🧪 F1 一代洗血模擬器</button>
        <button type="button" class="mode-tab" data-sbt="solver">🎯 單年度 5 月衝突排程初稿</button>
      </div>
      <div class="ctl-row">
        <span class="filter-lbl">外系公馬：</span>
        <select id="sbExtSel" class="w-auto">${extPool.length ? extPool.map((x) => `<option value="${escHtml(x.key)}" ${SB.extSireKey === x.key ? 'selected' : ''}>${escHtml(x.label)}</option>`).join('') : '<option value="">(尚無牧場/08公馬，請從下方搜尋主庫)</option>'}</select>
        <input type="search" id="sbExtSearch" value="${escHtml(SB.extSearch)}" placeholder="🔍 搜2.1萬筆任一公馬(日/英)..." style="width:185px;padding:3px 7px;font-size:11.5px">
        <span class="filter-lbl">牧場母馬：</span>
        <select id="sbMareSel" class="w-auto"><option value="__ALL__" ${SB.mareKey === '__ALL__' ? 'selected' : ''}>🔍 批次掃描全在籍母馬 (${ranchMares.length}匹)</option>${ranchMares.map((m) => { const mk = `${normKey(m.nameJp)}_${Number(m.birthYear) || 0}`; return `<option value="${escHtml(mk)}" ${SB.mareKey === mk ? 'selected' : ''}>${escHtml(fmtOwned_(m, true))} (仔${m.subOutput || 0})</option>`; }).join('')}</select>
        <button type="button" class="btn sm primary" id="sbCopyWash" style="margin-left:auto">📋 複製洗血試算給AI</button>
      </div>
      ${masterHits.length ? `<div class="chip-bar" style="margin-bottom:5px"><span class="filter-lbl">🔍 主庫公馬命中：</span>${masterHits.map((s, hi) => `<button type="button" class="chip sm sb-pick-ext" data-hi="${hi}">⚡ ${escHtml(formatHorseName(s, { owned: false }, APP).primary)} (${s.birthYear || '?'}・仔${s.subOutput || 0})</button>`).join('')}</div>` : ''}
      <div class="ctl-row" style="margin-bottom:6px">
        <label class="chk-lbl"><input type="checkbox" id="sbSwGreat" ${SB.assumeGreat ? 'checked' : ''} class="w-auto">👑假設外父具大種／雙因子(母父◎+4)</label>
        <label class="chk-lbl"><input type="checkbox" id="sbSwEst" ${SB.simEstablish ? 'checked' : ''} class="w-auto">⚡模擬外父獨立立系(現況➜立系後)</label>
        <label class="chk-lbl"><input type="checkbox" id="sbSw3C" ${SB.sim3C ? 'checked' : ''} class="w-auto">🏆虛擬女兒三冠(+4)</label>
        <span class="badge b-muted">疾風/稲妻鎖死不計(防假水分)</span>
      </div>
      <div class="tbl-wrap" style="max-height:380px;overflow-y:auto"><table>
        <thead><tr><th>外父 × 母馬</th><th>F1爆</th><th>回嫁通分家</th>${bCols.map((c) => `<th style="text-align:center">${escHtml(c)}</th>`).join('')}<th>均回配</th></tr></thead>
        <tbody>${results.map((r) => `<tr>
          <td><strong>${formatHorseNameHtml(r.mare, { owned: true, withTts: true }, APP)}</strong><div class="muted" style="font-size:10px">${escHtml(r.virtualDam.coat)}${r.virtualDam.femaleFamily ? '・名牝' : ''}｜仔${r.mare.subOutput || 0}</div></td>
          <td style="text-align:center;font-weight:700">${r.f1Explosion}</td>
          <td style="text-align:center"><span class="badge ${r.allPass ? 'b-ace' : 'b-sp'}">${escHtml(r.passLabel)}</span></td>
          ${r.branchResults.map((b) => {
            if (b.forbidden) return '<td style="text-align:center;color:var(--red)">⛔</td>';
            if (!b.isOutcross) return `<td style="text-align:center;font-size:10.5px;color:var(--red)" title="${escHtml(b.collided.join('、'))}">❌撞${escHtml((b.collided[0] || '').slice(0, 6))}</td>`;
            const dStr = b.deltaEstablish ? `<span class="muted" style="font-size:10px">(${b.deltaEstablish > 0 ? '+' : ''}${b.deltaEstablish})</span>` : '';
            return `<td style="text-align:center;font-weight:800;color:${b.activeExplosion >= 30 ? 'var(--green)' : 'var(--accent)'}">✅${b.activeExplosion}${dStr}</td>`;
          }).join('')}
          <td style="text-align:center;font-weight:700">${r.avgReturnExp}</td>
        </tr>`).join('') || '<tr><td colspan="8" class="muted">請選擇外系公馬（或從搜尋框點選主庫公馬）與牧場母馬。</td></tr>'}</tbody>
      </table></div>`;

      body.querySelector('#sbClose')?.addEventListener('click', () => closeTopModal(false));
      body.querySelectorAll('[data-sbt]').forEach((b) => b.addEventListener('click', () => { SB.tab = b.dataset.sbt; renderInner(); }));
      body.querySelector('#sbExtSel')?.addEventListener('change', (e) => { SB.extSireKey = e.target.value; renderInner(); });
      body.querySelector('#sbMareSel')?.addEventListener('change', (e) => { SB.mareKey = e.target.value; renderInner(); });
      body.querySelector('#sbSwGreat')?.addEventListener('change', (e) => { SB.assumeGreat = e.target.checked; renderInner(); });
      body.querySelector('#sbSwEst')?.addEventListener('change', (e) => { SB.simEstablish = e.target.checked; renderInner(); });
      body.querySelector('#sbSw3C')?.addEventListener('change', (e) => { SB.sim3C = e.target.checked; renderInner(); });
      const sEl = body.querySelector('#sbExtSearch');
      if (SB.focusExtSearch && sEl) { SB.focusExtSearch = false; sEl.focus(); sEl.setSelectionRange(sEl.value.length, sEl.value.length); }
      let comp = false, tmr = null;
      sEl?.addEventListener('compositionstart', () => { comp = true; });
      sEl?.addEventListener('compositionend', () => { comp = false; SB.extSearch = sEl.value; SB.focusExtSearch = true; renderInner(); });
      sEl?.addEventListener('input', () => { if (comp) return; clearTimeout(tmr); tmr = setTimeout(() => { SB.extSearch = sEl.value; SB.focusExtSearch = true; renderInner(); }, 180); });
      body.querySelectorAll('.sb-pick-ext').forEach((b) => b.addEventListener('click', () => {
        const hit = masterHits[Number(b.dataset.hi)]; if (!hit) return;
        SB.customExtSire = hit;
        SB.extSireKey = `${normKey(hit.nameJp || hit.nameEn)}_${Number(hit.birthYear) || 0}`;
        SB.extSearch = '';
        toast(`🔍 已載入外系公馬：${formatHorseName(hit, { owned: false }, APP).primary}`);
        renderInner();
      }));
      body.querySelector('#sbCopyWash')?.addEventListener('click', async () => {
        const txt = formatWashoutPacketForAI(results, {}, APP);
        await navigator.clipboard.writeText(txt).catch(() => {});
        toast(`📋 已複製 ${results.length} 組 F1 一代洗血試算給 AI！`);
      });
      return;
    }

    const lockedMap = getAssignMap(gy);
    const sireConfigs = ranchSires.map((s) => {
      const k = normKey(s.nameJp);
      const q = SB.quotaMap[k] || { maxQuota: 8, minQuota: 0 };
      return { sire: s, maxQuota: q.maxQuota, minQuota: q.minQuota, branchWeight: getRoleFromNote(s.note) === '王牌' ? 1.5 : 0 };
    });
    const solved = solveMayBreedingSchedule(sireConfigs, ranchMares, lockedMap, {
      graph: g, strategyProfile: prof, gameYear: gy, avoidST: SB.solverAvoidST, allowInbred: SB.solverAllowInb
    }, APP);
    SB.lastSolve = solved;

    body.innerHTML = `<div class="card-hd">
      <div class="card-title">🎯 ${gy} 年 5 月衝突排程初稿（SPFA 最小費用最大流・全軍 ${ranchSires.length} 匹不截斷）</div>
      <button type="button" class="btn sm" id="sbClose">✕</button>
    </div>
    <div class="mode-tabs" style="margin-bottom:7px">
      <button type="button" class="mode-tab" data-sbt="washout">🧪 F1 一代洗血模擬器</button>
      <button type="button" class="mode-tab active" data-sbt="solver">🎯 單年度 5 月衝突排程初稿</button>
    </div>
    <div class="ctl-row" style="margin-bottom:5px">
      <label class="chk-lbl"><input type="checkbox" id="svAvoidSt" ${SB.solverAvoidST ? 'checked' : ''} class="w-auto">排除ST紅燈</label>
      <label class="chk-lbl"><input type="checkbox" id="svAllowInb" ${SB.solverAllowInb ? 'checked' : ''} class="w-auto">允許近親(含奇跡)</label>
      <span class="badge b-ok">總爆發 ${solved.totalExplosion}｜均爆 ${solved.avgExplosion}</span>
      <span class="badge b-sp">🔒鎖定 ${solved.lockedAssignments.length}＋自動 ${solved.solvedAssignments.length}｜未配 ${solved.unassigned.length}</span>
      <button type="button" class="btn sm success" id="svApplyLock" style="margin-left:auto">💾 套用初稿至今年鎖定</button>
    </div>
    <div class="chip-bar" style="margin-bottom:6px">
      ${solved.sireSummary.map((s) => {
        const k = normKey(s.name);
        return `<span class="spec-chip" style="gap:3px"><strong>${escHtml(stripRanchPrefix(s.name, APP).slice(0, 5))}</strong> ${s.total}/${s.maxQuota} <input type="number" class="sv-qmax" data-sk="${escHtml(k)}" value="${s.maxQuota}" min="0" max="30" style="width:40px;padding:1px 3px;font-size:10.5px" title="本年上限"></span>`;
      }).join('')}
    </div>
    <div class="tbl-wrap" style="max-height:330px;overflow-y:auto"><table>
      <thead><tr><th>母馬 (五十音順)</th><th>首選種牡馬</th><th>爆發</th><th>第 2 備胎公馬</th><th>狀態</th></tr></thead>
      <tbody>${solved.assignments.map((a) => `<tr>
        <td><strong>${escHtml(fmtOwned_(a.damName, true))}</strong></td>
        <td style="font-weight:700;color:var(--accent)">${escHtml(fmtOwned_(a.sireName, true))}</td>
        <td style="font-weight:800;color:${a.exp >= 29 ? 'var(--green)' : 'var(--text)'}">${a.exp}${a.qualityTriple ? '🔥' : ''}</td>
        <td class="muted" style="font-size:11px">${escHtml(a.backupSire ? fmtOwned_(a.backupSire, true) : '-')}</td>
        <td><span class="badge ${a.locked ? 'b-ace' : 'b-ok'}">${a.locked ? '🔒原手動鎖定' : '✨自動初稿'}</span></td>
      </tr>`).join('')}</tbody>
    </table></div>`;

    body.querySelector('#sbClose')?.addEventListener('click', () => closeTopModal(false));
    body.querySelectorAll('[data-sbt]').forEach((b) => b.addEventListener('click', () => { SB.tab = b.dataset.sbt; renderInner(); }));
    body.querySelector('#svAvoidSt')?.addEventListener('change', (e) => { SB.solverAvoidST = e.target.checked; renderInner(); });
    body.querySelector('#svAllowInb')?.addEventListener('change', (e) => { SB.solverAllowInb = e.target.checked; renderInner(); });
    body.querySelectorAll('.sv-qmax').forEach((inp) => inp.addEventListener('change', () => {
      const k = inp.dataset.sk, cur = SB.quotaMap[k] || { maxQuota: 8, minQuota: 0 };
      SB.quotaMap[k] = { maxQuota: Math.max(0, Number(inp.value) || 0), minQuota: cur.minQuota };
      renderInner();
    }));
    body.querySelector('#svApplyLock')?.addEventListener('click', async () => {
      if (!confirm(`確定將 ${gy} 年 ${solved.assignments.length} 對配種初稿寫入 BREED_ASSIGN_V1（覆蓋未鎖定母馬）？`)) return;
      await saveBreedAssignYear(solved.assignMap, gy);
      closeTopModal(false);
      if (onApplied) onApplied();
    });
  };
  renderInner();
  openModalWithHistory('editModal');
}
