// WP10 2026 V5.9.2 — 憲法UI條、8角色[角:...]讀寫＋方案A(設王牌自動同步👑主力)與BREED_ASSIGN_V1近2季同步
import { APP, gasCall, toast } from './api.js';
import { stageRoleChange, stageAceChange, stageParamChange } from './engine_stage.js';
import { normKey, escHtml, invalidateGraph, getBannedRootList } from './engine_graph.js';
import {
  STRATEGY_PARAM_KEY, BREED_ASSIGN_PARAM_KEY, FACILITY_MODES, FILLY_POLICIES,
  ROLE_LIST, ROLE_LABELS, ROLE_RANK, PROTECTED_ROLES, loadStrategyProfile, upsertScheduleParam, pruneAssignYears,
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
  const cur = loadStrategyProfile(APP), next = Object.assign({}, cur, patch);
  if (patch.historicalEditPreset) next.historicalEditPreset = Object.assign({}, cur.historicalEditPreset, patch.historicalEditPreset);
  if (patch.sireLineGoal) next.sireLineGoal = Object.assign({}, cur.sireLineGoal, patch.sireLineGoal);
  if (!opts.immediate) {
    const st = stageParamChange(STRATEGY_PARAM_KEY, next, '戰略憲法', 'PS5憲法(V5.6)', 'strategy', `⚖️ 憲法：施設基準 ${next.facilityMode} / 自產母馬 ${next.homebredFillyPolicy}`, {}, APP);
    if (!st.ok) { toast('⚠️ 防誤洗：請先載入08表再改憲法'); return { ok: false, error: st.error }; }
    toast('⚖️ 已暫存憲法設定（點下方確認更新寫入）', 1800);
    return { ok: true, staged: true, profile: next };
  }
  const up = upsertScheduleParam(APP.scheduleParams, STRATEGY_PARAM_KEY, next, '戰略憲法', 'PS5憲法(V5.6)');
  if (!up.ok) { toast('⚠️ 防誤洗：請先載入08表再改憲法'); return { ok: false, error: up.error }; }
  try {
    const r = await gasCall('saveParams', { scheduleParams: up.params });
    APP.scheduleParams = Array.isArray(r.scheduleParams) ? r.scheduleParams : up.params;
    invalidateGraph(); APP.emit('all'); toast(`✅ 憲法已存08表；${SYNC_HINT}`, 3600); return { ok: true, profile: next };
  } catch (e) { toast('❌ 憲法失敗：' + e.message); return { ok: false, error: e.message }; }
}
function patchLocalRole_(items, role) {
  const ks = new Set(items.map((it) => `${normKey(it.nameJp)}_${Number(it.birthYear) || 0}`));
  [APP.ranch, APP.activeHorses].forEach((arr) => { if (Array.isArray(arr)) arr.forEach((h) => { if (ks.has(`${normKey(h.nameJp)}_${Number(h.birthYear) || 0}`)) h.note = setRoleTagInNote(h.note, role); }); });
}
function syncAceForKingRole_(items, ctx = APP) {
  let synced = 0;
  (items || []).forEach((it) => {
    if (!it || !it.nameJp) return;
    const nk = normKey(it.nameJp), yr = Number(it.birthYear) || 0;
    const h01 = (ctx.ranch || []).find((x) => normKey(x.nameJp) === nk && (!yr || Number(x.birthYear) === yr));
    const h05 = !h01 ? (ctx.activeHorses || []).find((x) => normKey(x.nameJp) === nk && (!yr || Number(x.birthYear) === yr)) : null;
    const target = h01 || h05;
    if (target && !String(target.note || '').includes('[👑主力]')) {
      stageAceChange(target, true, h01 ? 'ranch' : 'active', ctx);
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
    const aceSynced = (cr === '王牌' && opts.autoSyncAce !== false) ? syncAceForKingRole_(items, APP) : 0;
    toast(cr
      ? `🏷️ 已暫存角色 [角:${cr}]${aceSynced ? `（同步點亮👑主力×${aceSynced}）` : ''}（${items.length}筆・點下方確認更新寫入）`
      : `已暫存清除角色（${items.length}筆）`, 2000);
    return { ok: true, staged: true, aceSynced };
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
  return `<div class="card strategy-bar" style="padding:7px 10px;margin-bottom:7px;border-color:rgba(99,102,241,0.45)"><div class="ctl-row" style="margin:0;gap:6px"><span class="badge b-purple">⚖️ ${escHtml(p.platform)}憲法</span><label class="chk-lbl">施設基準:<select class="w-auto sb-fac-sel" style="padding:2px 5px;font-size:11.5px">${FACILITY_MODES.map((m) => `<option value="${m}" ${p.facilityMode === m ? 'selected' : ''}>${fL[m]}</option>`).join('')}</select></label><label class="chk-lbl">自產母馬:<select class="w-auto sb-filly-sel" style="padding:2px 5px;font-size:11.5px">${FILLY_POLICIES.map((m) => `<option value="${m}" ${p.homebredFillyPolicy === m ? 'selected' : ''}>${pL[m]}</option>`).join('')}</select></label><span class="badge b-muted">⛔封殺:${banCnt}</span><span class="badge b-sp">建系:${escHtml(p.sireLineGoal.founder)}(${p.sireLineGoal.targetYear})</span>${!ok08 ? '<span class="badge b-warn">⚠️08未載</span>' : ''}<span class="muted" style="font-size:10.5px;margin-left:auto">${SYNC_HINT}</span></div></div>`;
}
export function bindStrategyBar(c, onLocal) {
  if (!c) return;
  c.querySelector('.sb-fac-sel')?.addEventListener('change', async (e) => { await saveStrategyProfileUpdate({ facilityMode: e.target.value }); if (onLocal) onLocal(); });
  c.querySelector('.sb-filly-sel')?.addEventListener('change', async (e) => { await saveStrategyProfileUpdate({ homebredFillyPolicy: e.target.value }); if (onLocal) onLocal(); });
}
