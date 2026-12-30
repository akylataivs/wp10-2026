// WP10 2026 V5.9.5 — 憲法UI條、3+1錨點種馬點選設定彈窗、8角色[角:...]讀寫＋方案A(設王牌同步👑主力)與BREED_ASSIGN_V1同步
import { APP, gasCall, toast, openModalWithHistory, closeTopModal } from './api.js';
import { stageRoleChange, stageAceChange, stageParamChange } from './engine_stage.js';
import { normKey, escHtml, invalidateGraph, getBannedRootList, getOutcrossSiresList, formatHorseName } from './engine_graph.js';
import {
  STRATEGY_PARAM_KEY, BREED_ASSIGN_PARAM_KEY, MARE_WARN_AGE_PARAM_KEY, MARE_ALERT_AGE_PARAM_KEY, FACILITY_MODES, FILLY_POLICIES, DEFAULT_STRATEGY_PROFILE, getMareRetireAgeThresholds,
  ROLE_LIST, ROLE_LABELS, ROLE_RANK, PROTECTED_ROLES, loadStrategyProfile, normalizeStrategyProfile, upsertScheduleParam, pruneAssignYears,
  setRoleTagInNote, getRoleFromNote, shouldShowByFillyPolicy, evaluateFictionalHorse, suggestRoleFromFictionalEval
} from './engine_strategy.js';
export { ROLE_LIST, ROLE_LABELS, ROLE_RANK, PROTECTED_ROLES, loadStrategyProfile, getRoleFromNote, setRoleTagInNote, suggestRoleFromFictionalEval };

const ASSIGN_LS_PREFIX = 'wp10_v55_breed_assign_';
const SYNC_HINT = '他機切換請重整頁面或點 ☁️ 全量重載';
const lsGet = (k) => { try { return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null; } catch { return null; } };
const lsSet = (k, v) => { try { if (typeof localStorage !== 'undefined') localStorage.setItem(k, String(v)); } catch {} };

function readCloudAssign_(ctx = APP) {
  const r = (ctx.scheduleParams || []).find((p) => p && p.key === BREED_ASSIGN_PARAM_KEY);
  if (!r || !String(r.value || '').trim()) return null;
  try { const o = typeof r.value === 'object' ? r.value : JSON.parse(String(r.value)); return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {}; } catch { return {}; }
}
export function migrateAndGetAssignMap(gameYear = APP.gameYear, ctx = APP) {
  const gy = Number(gameYear) || 1972; let full = readCloudAssign_(ctx), migrated = false;
  if (full === null) {
    full = {};
    [gy, gy + 1].forEach((y) => {
      const raw = lsGet(ASSIGN_LS_PREFIX + y); if (!raw) return;
      try { const p = JSON.parse(raw); if (p && typeof p === 'object' && Object.keys(p).length) { full[String(y)] = p; migrated = true; } } catch {}
    });
  }
  const pruned = pruneAssignYears(full, gy);
  return { fullMap: pruned, yearMap: pruned[String(gy)] ? Object.assign({}, pruned[String(gy)]) : {}, migrated };
}
export const getAssignMap = (yr = APP.gameYear) => migrateAndGetAssignMap(yr, APP).yearMap;

export async function saveBreedAssignYear(yearMap, gameYear = APP.gameYear, opts = {}) {
  const gy = Number(gameYear) || 1972, { fullMap } = migrateAndGetAssignMap(gy, APP);
  const prevLs = lsGet(ASSIGN_LS_PREFIX + gy);
  if (yearMap && Object.keys(yearMap).length) fullMap[String(gy)] = Object.assign({}, yearMap); else delete fullMap[String(gy)];
  const pruned = pruneAssignYears(fullMap, gy);
  lsSet(ASSIGN_LS_PREFIX + gy, JSON.stringify(pruned[String(gy)] || {}));
  if (!opts.immediate) {
    const cnt = Object.keys(pruned[String(gy)] || {}).length;
    const st = stageParamChange(BREED_ASSIGN_PARAM_KEY, pruned, '戰略憲法', '年度配種鎖定(近2季)', 'assign', `🔒 配種鎖定(${gy}年：${cnt}對)`, {
      onUndoExtra: () => lsSet(ASSIGN_LS_PREFIX + gy, prevLs || '{}')
    }, APP);
    if (!st.ok) { toast('⚠️ 08表未載入，鎖定暫存本機'); return { ok: false, localOnly: true, pruned }; }
    toast(`🔒 已暫存 ${gy} 年配種鎖定 (${cnt}對・點下方確認更新寫入)`, 1800);
    return { ok: true, staged: true, pruned };
  }
  const up = upsertScheduleParam(APP.scheduleParams, BREED_ASSIGN_PARAM_KEY, pruned, '戰略憲法', '年度配種鎖定(近2季)');
  if (!up.ok) { toast('⚠️ 08表未載入，鎖定暫存本機'); return { ok: false, localOnly: true, pruned }; }
  try {
    const r = await gasCall('saveParams', { scheduleParams: up.params });
    APP.scheduleParams = Array.isArray(r.scheduleParams) ? r.scheduleParams : up.params;
    toast(`✅ 配種鎖定已存08表(近2季)；${SYNC_HINT}`); return { ok: true, pruned };
  } catch (e) { toast(`⚠️ 本機已更新，雲端失敗：${e.message}`); return { ok: false, error: e.message, pruned }; }
}

export async function saveStrategyProfileUpdate(patch = {}, opts = {}) {
  const cur = loadStrategyProfile(APP);
  const merged = Object.assign({}, cur, patch);
  if (patch.historicalEditPreset) merged.historicalEditPreset = Object.assign({}, cur.historicalEditPreset, patch.historicalEditPreset);
  if (patch.sireLineGoal) merged.sireLineGoal = Object.assign({}, cur.sireLineGoal, patch.sireLineGoal);
  if (patch.branches && typeof patch.branches === 'object') {
    merged.branches = Object.assign({}, cur.branches);
    ['A', 'B', 'C', 'D'].forEach((bk) => {
      if (patch.branches[bk]) merged.branches[bk] = Object.assign({}, cur.branches[bk], patch.branches[bk]);
    });
  }
  const next = normalizeStrategyProfile(merged);
  const bSum = ['A', 'B', 'C', 'D'].map((bk) => `${bk}:${(next.branches[bk]?.anchors || []).length}`).join('/');
  const stageLabel = patch.branches && !patch.facilityMode && !patch.homebredFillyPolicy
    ? `🌿 3+1錨點(${bSum})`
    : `⚖️ 憲法：施設基準 ${next.facilityMode} / 自產母馬 ${next.homebredFillyPolicy}`;
  if (!opts.immediate) {
    const st = stageParamChange(STRATEGY_PARAM_KEY, next, '戰略憲法', 'PS5憲法(V5.6)', 'strategy', stageLabel, {}, APP);
    if (!st.ok) { toast('⚠️ 防誤洗：請先載入08表再改憲法'); return { ok: false, error: st.error }; }
    invalidateGraph(); APP.emit('all');
    toast(`⚖️ 已暫存${patch.branches ? ' 3+1 錨點' : '憲法設定'}（點下方確認更新寫入）`, 1800);
    return { ok: true, staged: true, profile: next };
  }
  const up = upsertScheduleParam(APP.scheduleParams, STRATEGY_PARAM_KEY, next, '戰略憲法', 'PS5憲法(V5.6)');
  if (!up.ok) { toast('⚠️ 防誤洗：請先載入08表再改憲法'); return { ok: false, error: up.error }; }
  try {
    const r = await gasCall('saveParams', { scheduleParams: up.params });
    APP.scheduleParams = Array.isArray(r.scheduleParams) ? r.scheduleParams : up.params;
    invalidateGraph(); APP.emit('all'); toast(`✅ ${patch.branches ? '3+1錨點' : '憲法'}已存08表；${SYNC_HINT}`, 3600); return { ok: true, profile: next };
  } catch (e) { toast('❌ 憲法失敗：' + e.message); return { ok: false, error: e.message }; }
}

function collectAnchorCandidates_(ctx = APP) {
  const seen = new Set(), out = [];
  const push = (nameJp, meta) => {
    const nm = String(nameJp || '').trim();
    const nk = normKey(nm);
    if (!nk || seen.has(nk)) return;
    seen.add(nk);
    out.push(Object.assign({ nameJp: nm, key: nk }, meta));
  };
  const stOrder = { '在籍中': 1, '現役中': 2, '幼駒': 3, '待買清單': 4, '🌟未來副系種馬': 5 };
  const ranchMales = (ctx.ranch || []).filter((h) => h && h.sex === '牡' && !['舊檔封存', '已退役售出'].includes(h.ranchStatus));
  ranchMales.sort((a, b) => ((stOrder[a.ranchStatus] || 9) - (stOrder[b.ranchStatus] || 9)) || ((Number(b.birthYear) || 0) - (Number(a.birthYear) || 0)));
  ranchMales.forEach((h) => {
    const fn = formatHorseName(h, { owned: true }, ctx);
    push(h.nameJp, {
      display: fn.secondary ? `${fn.primary} (${fn.secondary})` : fn.primary,
      birthYear: Number(h.birthYear) || 0,
      region: h.region || 'JP',
      status: h.ranchStatus || '在籍中',
      role: getRoleFromNote(h.note),
      isOutcross: false
    });
  });
  getOutcrossSiresList(ctx).forEach((o) => {
    const fn = formatHorseName(o.name, { owned: false }, ctx);
    push(o.name, {
      display: fn.secondary ? `${fn.primary} (${fn.secondary})` : fn.primary,
      birthYear: Number(o.birthYear) || 0,
      region: o.region || 'JP',
      status: '08副系',
      role: '副系',
      isOutcross: true
    });
  });
  return out;
}

export function openBranchAnchorsModal(onSaved = null) {
  const body = document.getElementById('editModalBody');
  if (!body) return;
  const prof = loadStrategyProfile(APP);
  const draft = {};
  ['A', 'B', 'C', 'D'].forEach((bk) => {
    const b = (prof.branches && prof.branches[bk]) || DEFAULT_STRATEGY_PROFILE.branches[bk];
    draft[bk] = { region: b.region || 'JP', label: b.label || bk, anchors: Array.isArray(b.anchors) ? b.anchors.slice() : [] };
  });
  const candidates = collectAnchorCandidates_(APP);
  const ageDraft = Object.assign({}, getMareRetireAgeThresholds(APP));
  const uiSt = { q: '', reg: 'ALL' };

  const hasAnchor = (bk, name) => draft[bk].anchors.some((x) => normKey(x) === normKey(name));
  const toggleAnchor = (bk, name) => {
    const nm = String(name || '').trim(), nk = normKey(nm);
    if (!nk) return;
    if (hasAnchor(bk, nm)) draft[bk].anchors = draft[bk].anchors.filter((x) => normKey(x) !== nk);
    else draft[bk].anchors.push(nm);
  };

  const renderModal = () => {
    const qLow = uiSt.q.trim().toLowerCase();
    const filtered = candidates.filter((c) => {
      if (uiSt.reg === 'OUT' && !c.isOutcross) return false;
      if (['JP', 'US', 'EU'].includes(uiSt.reg) && c.region !== uiSt.reg) return false;
      if (qLow && !`${c.nameJp} ${c.display} ${c.status} ${c.role}`.toLowerCase().includes(qLow)) return false;
      return true;
    });
    const bCards = ['A', 'B', 'C', 'D'].map((bk) => {
      const b = draft[bk];
      return `<div class="prog-box" style="padding:6px 8px">
        <div class="ctl-row" style="margin:0 0 5px;gap:4px">
          <span class="badge b-sp">${bk}</span>
          <input type="text" class="ba-lbl" data-bk="${bk}" value="${escHtml(b.label)}" style="flex:1;min-width:70px;padding:2px 5px;font-size:11.5px">
          <select class="ba-reg w-auto" data-bk="${bk}" style="padding:2px 4px;font-size:11px">${['JP', 'US', 'EU', 'ALL'].map((rg) => `<option value="${rg}" ${b.region === rg ? 'selected' : ''}>${rg}</option>`).join('')}</select>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:4px;min-height:24px">${b.anchors.length ? b.anchors.map((nm) => `<span class="badge b-ok" style="display:inline-flex;align-items:center;gap:3px">${escHtml(nm)}<button type="button" class="ba-rm" data-bk="${bk}" data-nm="${escHtml(nm)}" style="border:none;background:none;color:inherit;cursor:pointer;padding:0 2px;font-weight:700">✕</button></span>`).join('') : '<span class="muted" style="font-size:11px">未指派錨點（下方點選加入）</span>'}</div>
      </div>`;
    }).join('');

    body.innerHTML = `<div class="card-hd">
      <div class="card-title">🌿 始祖 3+1 分家錨點種馬設定（免改 JSON・即時連動矩陣與指揮中心）</div>
      <button type="button" class="btn sm" id="baClose">✕</button>
    </div>
    <div class="muted" style="font-size:11px;margin-bottom:6px">A/B/C 為三洲預定升親分家、D 為本家（不升親）；每條分家皆可加入多匹種馬，按矩陣「🌿3+1錨點」會一次勾選全部錨點＋始祖。</div>
    <div class="grid-2" style="margin-bottom:7px">${bCards}</div>
    <div class="prog-box" style="padding:6px 8px;margin-bottom:7px;font-size:11.5px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
      <strong>⏳ 母馬高齡換血門檻 (08表)：</strong>
      <label class="chk-lbl">黃燈預警 ≥<input type="number" id="baWarnAge" value="${ageDraft.warnAge}" min="10" max="21" style="width:46px;padding:1px 4px">歲</label>
      <label class="chk-lbl" style="color:var(--red)">紅燈換血 ≥<input type="number" id="baAlertAge" value="${ageDraft.alertAge}" min="12" max="22" style="width:46px;padding:1px 4px">歲</label>
      <span class="muted" style="font-size:10.5px">（預設 14/17 歲・同步指揮中心、牧場、矩陣與12月清倉卡）</span>
    </div>
    <div class="ctl-row" style="margin-bottom:6px;gap:5px">
      <span class="filter-lbl">➕ 手動補錄：</span>
      <select id="baManualBk" class="w-auto" style="padding:2px 5px;font-size:11.5px"><option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option></select>
      <input type="text" id="baManualNm" placeholder="輸入種馬日文名（支援未來馬）..." style="flex:1;min-width:140px;padding:3px 6px;font-size:11.5px">
      <button type="button" class="btn sm primary" id="baManualAdd">＋加入</button>
    </div>
    <div class="ctl-row" style="margin-bottom:5px;gap:5px">
      <span class="filter-lbl">⚡ 點選牧場公馬／08副系 (${filtered.length}/${candidates.length})：</span>
      <input type="search" id="baSearch" value="${escHtml(uiSt.q)}" placeholder="搜馬名/角色..." style="width:140px;padding:2px 6px;font-size:11.5px">
      <select id="baRegF" class="w-auto" style="padding:2px 5px;font-size:11.5px">${[['ALL', '全部'], ['JP', 'JP'], ['US', 'US'], ['EU', 'EU'], ['OUT', '08副系']].map(([v, l]) => `<option value="${v}" ${uiSt.reg === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </div>
    <div class="tbl-wrap" style="max-height:220px;overflow-y:auto"><table>
      <thead><tr><th>候選種馬</th><th>區/狀態</th><th style="text-align:center">指派分家 (點擊切換)</th></tr></thead>
      <tbody>${filtered.slice(0, 80).map((c) => `<tr>
        <td><strong>${escHtml(c.display)}</strong>${c.birthYear ? ` <span class="muted" style="font-size:10.5px">(${String(c.birthYear).slice(-2)})</span>` : ''}${c.role ? ` <span class="badge b-muted" style="font-size:9.5px">${escHtml(c.role)}</span>` : ''}</td>
        <td class="muted" style="font-size:11px;white-space:nowrap">${escHtml(c.region)}・${escHtml(c.status)}</td>
        <td style="text-align:center;white-space:nowrap">${['A', 'B', 'C', 'D'].map((bk) => {
          const on = hasAnchor(bk, c.nameJp);
          return `<button type="button" class="chip sm ba-tog ${on ? 'active' : ''}" data-bk="${bk}" data-nm="${escHtml(c.nameJp)}" style="padding:1px 7px;margin:0 1px">${on ? '✓' : '+'}${bk}</button>`;
        }).join('')}</td>
      </tr>`).join('') || '<tr><td colspan="3" class="muted">無符合候選公馬，可使用上方「手動補錄」。</td></tr>'}</tbody>
    </table></div>
    <div class="ctl-row" style="margin-top:8px;justify-content:space-between">
      <button type="button" class="btn sm warn" id="baResetDef">↺ 還原預設4匹</button>
      <div style="display:flex;gap:5px">
        <button type="button" class="btn sm" id="baCancel">取消</button>
        <button type="button" class="btn sm primary" id="baSaveStage">💾 暫存至待存條</button>
        <button type="button" class="btn sm success" id="baSaveNow">⚡ 立即寫入08表</button>
      </div>
    </div>`;

    body.querySelector('#baClose')?.addEventListener('click', () => closeTopModal(false));
    body.querySelector('#baCancel')?.addEventListener('click', () => closeTopModal(false));
    body.querySelector('#baWarnAge')?.addEventListener('change', (e) => { ageDraft.warnAge = Math.max(10, Math.min(21, parseInt(e.target.value, 10) || 14)); });
    body.querySelector('#baAlertAge')?.addEventListener('change', (e) => { ageDraft.alertAge = Math.max(12, Math.min(22, parseInt(e.target.value, 10) || 17)); });
    body.querySelectorAll('.ba-lbl').forEach((el) => el.addEventListener('input', (e) => { draft[e.target.dataset.bk].label = e.target.value; }));
    body.querySelectorAll('.ba-reg').forEach((el) => el.addEventListener('change', (e) => { draft[e.target.dataset.bk].region = e.target.value; }));
    body.querySelectorAll('.ba-rm').forEach((b) => b.addEventListener('click', () => { toggleAnchor(b.dataset.bk, b.dataset.nm); renderModal(); }));
    body.querySelectorAll('.ba-tog').forEach((b) => b.addEventListener('click', () => { toggleAnchor(b.dataset.bk, b.dataset.nm); renderModal(); }));
    body.querySelector('#baManualAdd')?.addEventListener('click', () => {
      const bk = body.querySelector('#baManualBk').value;
      const nm = body.querySelector('#baManualNm').value.trim();
      if (!nm) return toast('請輸入馬名');
      if (!hasAnchor(bk, nm)) draft[bk].anchors.push(nm);
      renderModal();
    });
    const sEl = body.querySelector('#baSearch');
    let comp = false;
    sEl?.addEventListener('compositionstart', () => { comp = true; });
    sEl?.addEventListener('compositionend', () => { comp = false; uiSt.q = sEl.value; renderModal(); const n = body.querySelector('#baSearch'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
    sEl?.addEventListener('input', () => { if (comp) return; uiSt.q = sEl.value; renderModal(); const n = body.querySelector('#baSearch'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
    body.querySelector('#baRegF')?.addEventListener('change', (e) => { uiSt.reg = e.target.value; renderModal(); });
    body.querySelector('#baResetDef')?.addEventListener('click', () => {
      ['A', 'B', 'C', 'D'].forEach((bk) => {
        const d = DEFAULT_STRATEGY_PROFILE.branches[bk];
        draft[bk] = { region: d.region, label: d.label, anchors: d.anchors.slice() };
      });
      renderModal();
    });
    const doSave = async (immediate) => {
      const al = Math.max(12, Math.min(22, Number(ageDraft.alertAge) || 17));
      const wn = Math.min(al, Math.max(10, Math.min(21, Number(ageDraft.warnAge) || 14)));
      const curAge = getMareRetireAgeThresholds(APP);
      if (wn !== curAge.warnAge || al !== curAge.alertAge) {
        if (!immediate) {
          stageParamChange(MARE_WARN_AGE_PARAM_KEY, String(wn), '牧場換血', '母馬高齡黃燈預警歲數(預設14)', 'strategy', `⏳ 母馬預警≥${wn}歲`, { silentEmit: true }, APP);
          stageParamChange(MARE_ALERT_AGE_PARAM_KEY, String(al), '牧場換血', '母馬高齡紅燈換血歲數(預設17)', 'strategy', `⏳ 母馬換血≥${al}歲`, { silentEmit: true }, APP);
        } else {
          let sp = APP.scheduleParams;
          const u1 = upsertScheduleParam(sp, MARE_WARN_AGE_PARAM_KEY, String(wn), '牧場換血', '母馬高齡黃燈預警歲數(預設14)');
          if (u1.ok) sp = u1.params;
          const u2 = upsertScheduleParam(sp, MARE_ALERT_AGE_PARAM_KEY, String(al), '牧場換血', '母馬高齡紅燈換血歲數(預設17)');
          if (u2.ok) APP.scheduleParams = u2.params;
        }
      }
      const r = await saveStrategyProfileUpdate({ branches: draft }, { immediate });
      if (r && r.ok) { closeTopModal(false); if (onSaved) onSaved(); }
    };
    body.querySelector('#baSaveStage')?.addEventListener('click', () => doSave(false));
    body.querySelector('#baSaveNow')?.addEventListener('click', () => doSave(true));
  };

  renderModal();
  openModalWithHistory('editModal');
}

function patchLocalRole_(items, role) {
  const ks = new Set(items.map((it) => `${normKey(it.nameJp)}_${Number(it.birthYear) || 0}`));
  [APP.ranch, APP.activeHorses].forEach((arr) => { if (Array.isArray(arr)) arr.forEach((h) => { if (ks.has(`${normKey(h.nameJp)}_${Number(h.birthYear) || 0}`)) h.note = setRoleTagInNote(h.note, role); }); });
}
function syncAceForRole_(items, enableAce, ctx = APP) {
  let synced = 0;
  (items || []).forEach((it) => {
    if (!it || !it.nameJp) return;
    const nk = normKey(it.nameJp), yr = Number(it.birthYear) || 0;
    const h01 = (ctx.ranch || []).find((x) => normKey(x.nameJp) === nk && (!yr || Number(x.birthYear) === yr));
    const h05 = (ctx.activeHorses || []).find((x) => normKey(x.nameJp) === nk && (!yr || Number(x.birthYear) === yr));
    const target = h01 || h05;
    const hasAce = Boolean((h01 && String(h01.note || '').includes('[👑主力]')) || (h05 && String(h05.note || '').includes('[👑主力]')));
    if (target && (enableAce ? !hasAce : hasAce)) {
      stageAceChange(target, enableAce, h01 ? 'ranch' : 'active', ctx);
      synced++;
    }
  });
  return synced;
}
export async function applyBatchRoleChange(items = [], role = '', opts = {}) {
  if (!items.length) return { ok: false };
  const cr = ROLE_LIST.includes(String(role || '')) ? String(role || '') : '';
  if (!opts.immediate) {
    stageRoleChange(items, cr, { syncToActive: true }, APP);
    const autoSync = opts.autoSyncAce !== false;
    const aceSynced = autoSync && cr === '王牌' ? syncAceForRole_(items, true, APP) : 0;
    const aceCleared = autoSync && cr && cr !== '王牌' ? syncAceForRole_(items, false, APP) : 0;
    toast(cr
      ? `🏷️ 已暫存角色 [角:${cr}]${aceSynced ? `（同步點亮👑主力×${aceSynced}）` : (aceCleared ? `（同步卸除舊👑主力×${aceCleared}）` : '')}（${items.length}筆・點下方確認更新寫入）`
      : `已暫存清除角色（${items.length}筆）`, 2000);
    return { ok: true, staged: true, aceSynced, aceCleared };
  }
  try {
    const r = await gasCall('batchSetHorseMark', { items, mark: { role: cr }, syncToActive: true });
    if (Array.isArray(r.ranch)) APP.ranch = r.ranch;
    if (Array.isArray(r.activeHorses) && !APP.scheduleDirty) APP.activeHorses = r.activeHorses;
    else if (APP.scheduleDirty) patchLocalRole_(items, cr);
    invalidateGraph(); APP.emit('all');
    toast(cr ? `✅ 角色[角:${cr}]已雙寫(${r.updated01 || r.updated05 || items.length}筆)` : '✅ 已清除[角:...]');
    return { ok: true, res: r };
  } catch (e) { patchLocalRole_(items, cr); toast(`⚠️ 角色離線暫存(${e.message})`); return { ok: false, error: e.message }; }
}
export const applyHorseRoleChange = (h, role) => (!h || !h.nameJp) ? Promise.resolve({ ok: false }) : applyBatchRoleChange([{ nameJp: h.nameJp, birthYear: Number(h.birthYear) || 0 }], role);

export function renderRoleSelectHtml(h, key) {
  const cur = getRoleFromNote(h && h.note);
  return `<select class="reg-sel role-tag-sel" data-rkey="${escHtml(String(key))}" title="[角:...]8大角色(雙寫01/05・設👑王牌自動同步👑主力)">${ROLE_LIST.map((r) => `<option value="${escHtml(r)}" ${cur === r ? 'selected' : ''}>${r ? escHtml(ROLE_LABELS[r] || r) : '角:無'}</option>`).join('')}</select>`;
}
export function evaluateMyRanchFillyView(list, prof = null, ctx = APP) {
  const p = prof || loadStrategyProfile(ctx), visible = [], folded = [];
  list.forEach((it) => {
    const h = it.h || it;
    if (h.sex === '牝' && String(h.editLocation || '').trim() === '自家架空') {
      const ev = evaluateFictionalHorse(h, { strategyProfile: p }, ctx), v = shouldShowByFillyPolicy(h, ev, p, ctx);
      if (v.visible) visible.push(it); else folded.push(Object.assign({ _fictEval: ev, _foldReason: v.reason }, it));
    } else visible.push(it);
  });
  return { visible, folded, policy: p.homebredFillyPolicy };
}
export function renderFoldedFilliesHtml(folded, policy) {
  if (!folded || !folded.length) return '';
  return `<details class="acc" style="margin-top:8px"><summary>🧹 依憲法(${escHtml(policy)})摺疊之架空清倉區 (${folded.length}匹)</summary><div class="muted" style="font-size:11.5px;margin-top:4px">${folded.map(({ h, _fictEval }) => `<span class="badge b-fict-reject" style="margin:2px">${escHtml(h.nameJp)} ${_fictEval ? escHtml(_fictEval.compactSummary) : ''}</span>`).join('')}</div></details>`;
}
export function renderStrategyBarHtml() {
  const p = loadStrategyProfile(APP), banCnt = getBannedRootList(APP).length, ok08 = Array.isArray(APP.scheduleParams) && APP.scheduleParams.length > 0;
  const fL = { CURRENT: '現況實際(0/3/6)', NORM_3: '普通滿級(齊平+3)', NORM_6: '10傑滿配(全滿+6)' }, pL = { ELITE_ONLY: '只留菁英(摺疊淘汰)', CULL_ALL: '全數清倉(洗血用)' };
  const ancCnt = ['A', 'B', 'C', 'D'].reduce((s, bk) => s + ((p.branches && p.branches[bk] && p.branches[bk].anchors) ? p.branches[bk].anchors.length : 0), 0);
  return `<div class="card strategy-bar" style="padding:7px 10px;margin-bottom:7px;border-color:rgba(99,102,241,0.45)"><div class="ctl-row" style="margin:0;gap:6px"><span class="badge b-purple">⚖️ ${escHtml(p.platform)}憲法</span><label class="chk-lbl">施設基準:<select class="w-auto sb-fac-sel" style="padding:2px 5px;font-size:11.5px">${FACILITY_MODES.map((m) => `<option value="${m}" ${p.facilityMode === m ? 'selected' : ''}>${fL[m]}</option>`).join('')}</select></label><label class="chk-lbl">自產母馬:<select class="w-auto sb-filly-sel" style="padding:2px 5px;font-size:11.5px">${FILLY_POLICIES.map((m) => `<option value="${m}" ${p.homebredFillyPolicy === m ? 'selected' : ''}>${pL[m]}</option>`).join('')}</select></label><span class="badge b-muted">⛔封殺:${banCnt}</span><span class="badge b-sp">建系:${escHtml(p.sireLineGoal.founder)}(${p.sireLineGoal.targetYear})</span><button type="button" class="btn sm gold sb-anchors-btn" style="padding:1px 7px;font-size:11px" title="點選設定始祖 3+1 錨點種馬與母馬高齡換血門檻(預設14/17歲)">⚙️3+1/高齡(${ancCnt})</button>${!ok08 ? '<span class="badge b-warn">⚠️08未載</span>' : ''}<span class="muted" style="font-size:10.5px;margin-left:auto">${SYNC_HINT}</span></div></div>`;
}
export function bindStrategyBar(c, onLocal) {
  if (!c) return;
  c.querySelector('.sb-fac-sel')?.addEventListener('change', async (e) => { await saveStrategyProfileUpdate({ facilityMode: e.target.value }); if (onLocal) onLocal(); });
  c.querySelector('.sb-filly-sel')?.addEventListener('change', async (e) => { await saveStrategyProfileUpdate({ homebredFillyPolicy: e.target.value }); if (onLocal) onLocal(); });
  c.querySelector('.sb-anchors-btn')?.addEventListener('click', () => openBranchAnchorsModal(onLocal));
}
