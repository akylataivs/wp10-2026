/**
 * WP10 2026 V5.1 PWA — API Client, IndexedDB, Magic Bytes Gzip Guard & Revision Lock
 */

const CFG_KEY = 'wp10_v5_api_cfg';
const IDB_NAME = 'WP10_V51_DB';
const IDB_STORE = 'kv';
const lsGet = (k, def = '') => (typeof localStorage !== 'undefined' ? (localStorage.getItem(k) || def) : def);
const lsSet = (k, v) => { if (typeof localStorage !== 'undefined') localStorage.setItem(k, String(v)); };

export const APP = {
  version: 'V5.1.0 PWA',
  schemaVersion: 51,
  gameYear: Number(lsGet('wp10_v5_year', '1976')),
  editWindow: lsGet('wp10_v5_win', ''),
  preset: lsGet('wp10_v5_preset', 'presetA'),
  connected: false,
  masterSource: '尚未載入',
  sheetName: '',
  revisions: { ranch: '', active: '' },
  ranch: [], systems: [], ancestors: [], breedingParams: [],
  activeHorses: [], races: [], ps5Templates: [], scheduleParams: [], foals: [],
  meta: null, master: [], masterFileInfo: null, previewSire: null,
  listeners: new Set(),
  onChange(fn) { this.listeners.add(fn); },
  emit(reason = 'all') {
    updateTopBadges();
    this.listeners.forEach((fn) => { try { fn(reason); } catch (e) { console.error(e); } });
  }
};

const CP1252_REV = {
  0x20AC:0x80, 0x201A:0x82, 0x0192:0x83, 0x201E:0x84, 0x2026:0x85, 0x2020:0x86, 0x2021:0x87,
  0x02C6:0x88, 0x2030:0x89, 0x0160:0x8A, 0x2039:0x8B, 0x0152:0x8C, 0x017D:0x8E, 0x2018:0x91,
  0x2019:0x92, 0x201C:0x93, 0x201D:0x94, 0x2022:0x95, 0x2013:0x96, 0x2014:0x97, 0x02DC:0x98,
  0x2122:0x99, 0x0161:0x9A, 0x203A:0x9B, 0x0153:0x9C, 0x017E:0x9E, 0x0178:0x9F
};
const MOJI_RE = /(?:[\u00c2-\u00f4][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013-\u2026\u2030\u2039\u203A\u20AC\u2122]+)+/g;

export function cleanMojibake(str) {
  let s = String(str === null || str === undefined ? '' : str);
  if (!s) return s; MOJI_RE.lastIndex = 0;
  const dec = new TextDecoder('utf-8', { fatal: true });
  for (let pass = 0; pass < 2; pass++) {
    const next = s.replace(MOJI_RE, (seq) => {
      const bytes = [];
      for (let i = 0; i < seq.length; i++) {
        const cp = seq.charCodeAt(i);
        if (cp <= 0xFF) bytes.push(cp);
        else if (CP1252_REV[cp] !== undefined) bytes.push(CP1252_REV[cp]);
        else return seq;
      }
      try { return dec.decode(new Uint8Array(bytes)); } catch { return seq; }
    });
    if (next === s) break;
    s = next;
  }
  return s;
}

export function toast(msg, ms = 3400) {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('toastBox');
  if (!el) return;
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms);
}

export function setBanner(text, pct = '') {
  if (typeof document === 'undefined') return;
  const box = document.getElementById('loadBanner');
  if (!box) return;
  if (!text) { box.style.display = 'none'; return; }
  box.style.display = 'block';
  document.getElementById('loadBannerText').textContent = text;
  document.getElementById('loadBannerPct').textContent = pct;
}

export function getApiConfig() { try { return JSON.parse(lsGet(CFG_KEY, '{}')); } catch { return {}; } }
export function saveApiConfig(gasUrl, apiToken) { lsSet(CFG_KEY, JSON.stringify({ gasUrl: String(gasUrl||'').trim(), apiToken: String(apiToken||'').trim() })); }

function openIdb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function idbGet(key) {
  try { const db = await openIdb(); return await new Promise((res, rej) => { const r = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); } catch { return null; }
}
export async function idbSet(key, val) {
  try { const db = await openIdb(); return await new Promise((res, rej) => { const tx = db.transaction(IDB_STORE, 'readwrite'); tx.objectStore(IDB_STORE).put(val, key); tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); }); } catch { return false; }
}
export async function idbClearAll() {
  try { const db = await openIdb(); return await new Promise((res) => { const tx = db.transaction(IDB_STORE, 'readwrite'); tx.objectStore(IDB_STORE).clear(); tx.oncomplete = () => res(true); }); } catch { return false; }
}

export async function gasCall(action, payload = {}) {
  const cfg = getApiConfig();
  if (!cfg.gasUrl || !cfg.apiToken) throw new Error('尚未設定 GAS 網址或 API 金鑰，請點右上角「未連線」設定。');
  const res = await fetch(cfg.gasUrl, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow',
    body: JSON.stringify({ action, token: cfg.apiToken, payload })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data || !data.ok) {
    const errMsg = (data && data.error) || 'API 回傳異常';
    if (String(errMsg).startsWith('REV_CONFLICT:')) toast('⚠️ 雲端資料已由其他視窗/速錄更新，請先點「☁️ 重載」防覆蓋！', 6000);
    throw new Error(errMsg);
  }
  if (data.rev) APP.revisions.ranch = data.rev;
  if (data.revRanch) APP.revisions.ranch = data.revRanch;
  if (data.revActive) APP.revisions.active = data.revActive;
  return data;
}

async function safeParseMaybeGzipBuffer(buf) {
  const u8 = new Uint8Array(buf);
  const isGzipMagic = u8.length >= 2 && u8[0] === 0x1F && u8[1] === 0x8B;
  const text = isGzipMagic
    ? await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
    : new TextDecoder('utf-8').decode(u8);
  return JSON.parse(cleanMojibake(text));
}

function base64ToUint8Array(b64) {
  const bin = atob(b64.replace(/\s+/g, ''));
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

export async function loadMasterData(forceRefresh = false) {
  if (!forceRefresh) {
    const cached = await idbGet('master_horses');
    const metaInfo = await idbGet('master_meta');
    if (Array.isArray(cached) && cached.length > 5000) {
      APP.master = cached; APP.masterSource = `本機快取 (${cached.length.toLocaleString()}筆・${metaInfo || 'IDB'})`; APP.emit('master'); return;
    }
  }
  try {
    setBanner('⚡ 正在秒載靜態主庫 ./data/WP10_Master_Clean.json.gz...', '35%');
    const t0 = performance.now();
    const res = await fetch('./data/WP10_Master_Clean.json.gz', { cache: forceRefresh ? 'reload' : 'default' });
    if (res.ok) {
      const arr = await safeParseMaybeGzipBuffer(await res.arrayBuffer());
      if (Array.isArray(arr) && arr.length > 0) {
        APP.master = arr;
        APP.masterSource = `GitHub .gz (${arr.length.toLocaleString()}筆・${((performance.now() - t0) / 1000).toFixed(2)}s)`;
        await idbSet('master_horses', arr); await idbSet('master_meta', 'GitHub .gz');
        setBanner(''); APP.emit('master'); return;
      }
    }
  } catch (err) { console.warn('Static .gz unavailable, fallback to GAS:', err.message); }

  const cfg = getApiConfig();
  if (!cfg.gasUrl || !cfg.apiToken) { setBanner(''); APP.masterSource = '未載入'; APP.emit('master'); return; }
  try {
    let idx = 0, total = 1, isGzip = false; const parts = [];
    while (idx < total) {
      setBanner(`📡 Drive 備援分片 (${idx + 1}/${total})...`, `${Math.round(((idx + 1) / total) * 90)}%`);
      const ch = await gasCall('getMasterChunk', { chunkIndex: idx });
      isGzip = Boolean(ch.isGzip); total = ch.totalChunks || 1; parts.push(ch.data || ''); idx++;
    }
    const joined = parts.join('');
    const arr = isGzip ? await safeParseMaybeGzipBuffer(base64ToUint8Array(joined).buffer) : JSON.parse(cleanMojibake(joined));
    APP.master = arr; APP.masterSource = `Drive 備援 (${arr.length.toLocaleString()}筆)`;
    await idbSet('master_horses', arr); await idbSet('master_meta', isGzip ? 'Drive .gz.b64' : 'Drive .json');
    setBanner(''); APP.emit('master');
  } catch (err) { setBanner(''); toast('主庫載入失敗：' + err.message, 4500); }
}

export async function loadStaticMetaFallback() {
  if (APP.meta) return;
  try { const res = await fetch('./data/WP10_2026_Meta_V44.json'); if (res.ok) APP.meta = JSON.parse(cleanMojibake(await res.text())); } catch {}
}

export function applyBootstrapPayload(data) {
  APP.sheetName = data.sheetName || '';
  if (data.revisions) APP.revisions = Object.assign({ ranch: '', active: '' }, data.revisions);
  APP.ranch = Array.isArray(data.ranch) ? data.ranch : [];
  APP.systems = Array.isArray(data.systems) ? data.systems : [];
  APP.ancestors = Array.isArray(data.ancestors) ? data.ancestors : [];
  APP.breedingParams = Array.isArray(data.breedingParams) ? data.breedingParams : [];
  APP.activeHorses = Array.isArray(data.activeHorses) ? data.activeHorses : [];
  APP.races = Array.isArray(data.races) ? data.races : [];
  APP.ps5Templates = Array.isArray(data.ps5Templates) ? data.ps5Templates : [];
  APP.scheduleParams = Array.isArray(data.scheduleParams) ? data.scheduleParams : [];
  APP.foals = Array.isArray(data.foals) ? data.foals : [];
  if (data.meta) { try { APP.meta = JSON.parse(cleanMojibake(JSON.stringify(data.meta))); } catch { APP.meta = data.meta; } }
  APP.masterFileInfo = data.masterFileInfo || null;
  if (!APP.editWindow) {
    const pWin = APP.scheduleParams.find((p) => p.key === 'DEFAULT_EDIT_WINDOW_MODE');
    APP.editWindow = (pWin && pWin.value === 'BEFORE_APR') ? 'BEFORE_APR' : 'AFTER_APR';
    if (typeof document !== 'undefined') { const sel = document.getElementById('globalWindow'); if (sel) sel.value = APP.editWindow; }
  }
}

export function updateTopBadges() {
  if (typeof document === 'undefined') return;
  const bS = document.getElementById('badgeSheetStat'), bM = document.getElementById('badgeMasterStat');
  if (bS) { const act = (APP.activeHorses||[]).filter((h) => !String(h.role||'').includes('已退役')).length; bS.textContent = `📊 牧${(APP.ranch||[]).length}/役${act}/範${(APP.ps5Templates||[]).length}`; }
  if (bM) bM.textContent = `🧬 ${(APP.master||[]).length ? APP.master.length.toLocaleString() + '筆' : '待載'}`;
}

export function updateConnBadge(state, label) {
  if (typeof document === 'undefined') return;
  const dot = document.getElementById('connDot'), lbl = document.getElementById('connLabel');
  if (dot) dot.className = 'dot ' + state;
  if (lbl) lbl.textContent = label;
}

export function exportLocalSnapshotJson() {
  const snap = { exportedAt: new Date().toISOString(), version: APP.version, gameYear: APP.gameYear, sheetName: APP.sheetName,
    ranch: APP.ranch, systems: APP.systems, ancestors: APP.ancestors, breedingParams: APP.breedingParams,
    activeHorses: APP.activeHorses, races: APP.races, ps5Templates: APP.ps5Templates, scheduleParams: APP.scheduleParams, foals: APP.foals };
  const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `WP10_2026_9Tab_Snapshot_${APP.gameYear}_${new Date().toISOString().slice(0, 10)}.json`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('📦 已匯出目前 9 分頁完整快照 JSON！');
}

export async function bootstrapAll(forceMaster = false) {
  const snap = await idbGet('sheets_snapshot');
  if (snap && snap.ranch) { applyBootstrapPayload(snap); APP.emit('bootstrap'); }
  await loadStaticMetaFallback();
  const cfg = getApiConfig();
  if (cfg.gasUrl && cfg.apiToken) {
    try {
      updateConnBadge('warn', '同步中...'); setBanner('☁️ 同步 9 分頁試算表...', '25%');
      const data = await gasCall('bootstrap');
      applyBootstrapPayload(data); APP.connected = true; await idbSet('sheets_snapshot', data);
      updateConnBadge('ok', '已連線'); setBanner(''); APP.emit('bootstrap');
    } catch (err) { APP.connected = false; updateConnBadge('err', '連線異常'); setBanner(''); toast('GAS 連線失敗：' + err.message, 4500); }
  } else { updateConnBadge('warn', '未連線'); }
  await loadMasterData(forceMaster);
}

export function switchTab(tabId) {
  document.querySelectorAll('.pane').forEach((el) => el.classList.toggle('active', el.id === 'pane-' + tabId));
  document.querySelectorAll('[data-tab]').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabId));
  APP.emit('tab:' + tabId);
}

function initShell() {
  const yr = document.getElementById('globalYear'), wn = document.getElementById('globalWindow'), pr = document.getElementById('globalPreset');
  if (yr) yr.value = APP.gameYear;
  if (wn) wn.value = APP.editWindow || 'AFTER_APR';
  if (pr) pr.value = APP.preset;
  yr?.addEventListener('change', () => { APP.gameYear = Math.max(1968, Math.min(2045, Number(yr.value) || 1976)); lsSet('wp10_v5_year', APP.gameYear); APP.emit('time'); });
  wn?.addEventListener('change', () => { APP.editWindow = wn.value; lsSet('wp10_v5_win', APP.editWindow); APP.emit('time'); });
  pr?.addEventListener('change', () => { APP.preset = pr.value; lsSet('wp10_v5_preset', APP.preset); APP.emit('preset'); });
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  document.getElementById('btnSyncNow')?.addEventListener('click', () => bootstrapAll(false));
  document.getElementById('btnSyncActiveTop')?.addEventListener('click', async () => {
    try { toast(`🔄 依 ${APP.gameYear} 年同步 01 → 05...`); const r = await gasCall('syncActiveByYear', { gameYear: APP.gameYear }); if (r.activeHorses) APP.activeHorses = r.activeHorses; APP.emit('active'); toast(r.msg || '✅ 同步完成'); } catch (e) { toast('❌ ' + e.message); }
  });
  const modal = document.getElementById('connModal');
  document.getElementById('btnConnModal')?.addEventListener('click', () => { const c = getApiConfig(); document.getElementById('cfgGasUrl').value = c.gasUrl||''; document.getElementById('cfgApiToken').value = c.apiToken||''; document.getElementById('connTestMsg').textContent = ''; modal.classList.add('open'); });
  document.getElementById('btnCloseConnModal')?.addEventListener('click', () => modal.classList.remove('open'));
  modal?.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
  document.getElementById('btnSaveConn')?.addEventListener('click', async () => { saveApiConfig(document.getElementById('cfgGasUrl').value, document.getElementById('cfgApiToken').value); modal.classList.remove('open'); await bootstrapAll(false); toast('✅ 已連線同步'); });
  document.getElementById('btnTestConn')?.addEventListener('click', async () => { saveApiConfig(document.getElementById('cfgGasUrl').value, document.getElementById('cfgApiToken').value); const m = document.getElementById('connTestMsg'); m.textContent = '測試中...'; try { const r = await gasCall('ping'); m.textContent = `✅ ${r.version}｜試算表：${r.sheetName}`; } catch (e) { m.textContent = '❌ ' + e.message; } });
  document.getElementById('btnExportCfg')?.addEventListener('click', async () => { const c = getApiConfig(); if (!c.gasUrl||!c.apiToken) return toast('請先填入網址與金鑰'); await navigator.clipboard.writeText(btoa(JSON.stringify(c))).catch(()=>{}); toast('📋 已複製手機快速匯入碼'); });
  document.getElementById('btnImportCfg')?.addEventListener('click', () => { const code = prompt('貼上快速匯入碼：'); if (!code) return; try { const c = JSON.parse(atob(code.trim())); document.getElementById('cfgGasUrl').value = c.gasUrl||''; document.getElementById('cfgApiToken').value = c.apiToken||''; saveApiConfig(c.gasUrl, c.apiToken); toast('✅ 已匯入，請按儲存並連線'); } catch { toast('❌ 格式無效'); } });
  document.getElementById('editModal')?.addEventListener('click', (e) => { if (e.target.id === 'editModal') e.target.classList.remove('open'); });
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
  bootstrapAll(false);
}
if (typeof window !== 'undefined') window.addEventListener('DOMContentLoaded', initShell);
