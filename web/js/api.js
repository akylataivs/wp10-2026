/**
 * WP10 2026 V5.0 PWA — API Client, IndexedDB Cache & Gzip Fast Loader
 */

const CFG_KEY = 'wp10_v5_api_cfg';
const IDB_NAME = 'WP10_V5_DB';
const IDB_STORE = 'kv';

export const APP = {
  version: 'V5.0.0 PWA',
  gameYear: Number(localStorage.getItem('wp10_v5_year') || 1976),
  editWindow: localStorage.getItem('wp10_v5_win') || 'BEFORE_APR',
  connected: false,
  masterSource: '尚未載入',
  sheetName: '',
  ranch: [],
  systems: [],
  ancestors: [],
  breedingParams: [],
  activeHorses: [],
  races: [],
  ps5Templates: [],
  scheduleParams: [],
  foals: [],
  meta: null,
  master: [],
  masterFileInfo: null,
  previewSire: null,
  listeners: new Set(),
  onChange(fn) { this.listeners.add(fn); },
  emit(reason = 'all') {
    this.listeners.forEach((fn) => {
      try { fn(reason); } catch (e) { console.error(e); }
    });
  }
};

export function toast(msg, ms = 3200) {
  const el = document.getElementById('toastBox');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms);
}

export function setBanner(text, pct = '') {
  const box = document.getElementById('loadBanner');
  if (!box) return;
  if (!text) { box.style.display = 'none'; return; }
  box.style.display = 'block';
  document.getElementById('loadBannerText').textContent = text;
  document.getElementById('loadBannerPct').textContent = pct;
}

export function getApiConfig() {
  try { return JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch { return {}; }
}

export function saveApiConfig(gasUrl, apiToken) {
  localStorage.setItem(CFG_KEY, JSON.stringify({
    gasUrl: String(gasUrl || '').trim(),
    apiToken: String(apiToken || '').trim()
  }));
}

// ============================================================================
// IndexedDB Wrapper (Offline Master + Sheets Snapshot)
// ============================================================================

function openIdb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet(key) {
  try {
    const db = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const r = tx.objectStore(IDB_STORE).get(key);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  } catch { return null; }
}

export async function idbSet(key, val) {
  try {
    const db = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch { return false; }
}

export async function idbClearAll() {
  try {
    const db = await openIdb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve(true);
    });
  } catch { return false; }
}

// ============================================================================
// Zero-CORS GAS JSON API Caller (POST text/plain avoids OPTIONS preflight)
// ============================================================================

export async function gasCall(action, payload = {}) {
  const cfg = getApiConfig();
  if (!cfg.gasUrl || !cfg.apiToken) {
    throw new Error('尚未設定 GAS 網址或 API 金鑰，請點右上角「未連線」設定。');
  }
  const res = await fetch(cfg.gasUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    redirect: 'follow',
    body: JSON.stringify({ action, token: cfg.apiToken, payload })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data || !data.ok) throw new Error((data && data.error) || 'API 回傳異常');
  return data;
}

// ============================================================================
// Native Browser Gzip Decompression (0.3s for 2.2MB -> 15MB)
// ============================================================================

async function gunzipBlobToText(blob) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('此瀏覽器不支援 DecompressionStream(gzip)，將改用純 JSON 降級。');
  }
  const ds = new DecompressionStream('gzip');
  const stream = blob.stream().pipeThrough(ds);
  return await new Response(stream).text();
}

function base64ToUint8Array(b64) {
  const bin = atob(b64.replace(/\s+/g, ''));
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

// ============================================================================
// Dual-Track Master Loader:
//   Track 1 (Fastest ~0.3s): GitHub Pages ./data/WP10_Master_Clean.json.gz
//   Track 2 (Cached):        IndexedDB snapshot
//   Track 3 (Fallback):      GAS Drive chunked .gz.b64 or .json
// ============================================================================

export async function loadMasterData(forceRefresh = false) {
  if (!forceRefresh) {
    const cached = await idbGet('master_horses');
    const metaInfo = await idbGet('master_meta');
    if (Array.isArray(cached) && cached.length > 5000) {
      APP.master = cached;
      APP.masterSource = `IndexedDB 本機秒載 (${cached.length.toLocaleString()} 筆${metaInfo ? '・' + metaInfo : ''})`;
      APP.emit('master');
      return;
    }
  }

  // Track 1: Try static ./data/WP10_Master_Clean.json.gz on GitHub Pages
  try {
    setBanner('⚡ 正在從靜態 CDN 秒載 WP10_Master_Clean.json.gz (約 2.2 MB)...', '30%');
    const t0 = performance.now();
    const res = await fetch('./data/WP10_Master_Clean.json.gz', { cache: forceRefresh ? 'reload' : 'default' });
    if (res.ok) {
      const blob = await res.blob();
      setBanner('🧬 瀏覽器原生 Gzip 解壓 21,885 筆全量血統圖譜...', '75%');
      const txt = await gunzipBlobToText(blob);
      const arr = JSON.parse(txt);
      if (Array.isArray(arr) && arr.length > 0) {
        APP.master = arr;
        const sec = ((performance.now() - t0) / 1000).toFixed(2);
        APP.masterSource = `GitHub Pages .gz (${arr.length.toLocaleString()} 筆・${sec}s)`;
        await idbSet('master_horses', arr);
        await idbSet('master_meta', 'GitHub .gz');
        setBanner('');
        APP.emit('master');
        return;
      }
    }
  } catch (err) {
    console.warn('Static .gz unavailable, trying GAS Drive fallback:', err.message);
  }

  // Track 3: GAS Drive fallback (.gz.b64 -> .json)
  const cfg = getApiConfig();
  if (!cfg.gasUrl || !cfg.apiToken) {
    setBanner('');
    APP.masterSource = '尚未載入主庫（請放 .gz 至 web/data/ 或設定 GAS 連線）';
    APP.emit('master');
    return;
  }

  try {
    let idx = 0;
    let total = 1;
    let isGzip = false;
    const parts = [];
    while (idx < total) {
      setBanner(`📡 從 Google Drive 備援載入主庫分片 (${idx + 1}/${total})...`, `${Math.round(((idx + 1) / total) * 90)}%`);
      const chunk = await gasCall('getMasterChunk', { chunkIndex: idx });
      isGzip = Boolean(chunk.isGzip);
      total = chunk.totalChunks || 1;
      parts.push(chunk.data || '');
      idx++;
    }
    const joined = parts.join('');
    let arr = [];
    if (isGzip) {
      const bytes = base64ToUint8Array(joined);
      const txt = await gunzipBlobToText(new Blob([bytes]));
      arr = JSON.parse(txt);
    } else {
      arr = JSON.parse(joined);
    }
    APP.master = arr;
    APP.masterSource = `Drive 備援 ${isGzip ? '.gz.b64' : '.json'} (${arr.length.toLocaleString()} 筆)`;
    await idbSet('master_horses', arr);
    await idbSet('master_meta', isGzip ? 'Drive .gz.b64' : 'Drive .json');
    setBanner('');
    APP.emit('master');
  } catch (err) {
    setBanner('');
    toast('主庫載入失敗：' + err.message, 4500);
  }
}

export async function loadStaticMetaFallback() {
  if (APP.meta) return;
  try {
    const res = await fetch('./data/WP10_2026_Meta_V44.json');
    if (res.ok) APP.meta = await res.json();
  } catch {}
}

export function applyBootstrapPayload(data) {
  APP.sheetName = data.sheetName || '';
  APP.ranch = Array.isArray(data.ranch) ? data.ranch : [];
  APP.systems = Array.isArray(data.systems) ? data.systems : [];
  APP.ancestors = Array.isArray(data.ancestors) ? data.ancestors : [];
  APP.breedingParams = Array.isArray(data.breedingParams) ? data.breedingParams : [];
  APP.activeHorses = Array.isArray(data.activeHorses) ? data.activeHorses : [];
  APP.races = Array.isArray(data.races) ? data.races : [];
  APP.ps5Templates = Array.isArray(data.ps5Templates) ? data.ps5Templates : [];
  APP.scheduleParams = Array.isArray(data.scheduleParams) ? data.scheduleParams : [];
  APP.foals = Array.isArray(data.foals) ? data.foals : [];
  if (data.meta) APP.meta = data.meta;
  APP.masterFileInfo = data.masterFileInfo || null;
}

export function updateConnBadge(state, label) {
  const dot = document.getElementById('connDot');
  const lbl = document.getElementById('connLabel');
  if (dot) dot.className = 'dot ' + state;
  if (lbl) lbl.textContent = label;
}

export async function bootstrapAll(forceMaster = false) {
  // Load offline snapshot immediately for instant render
  const snap = await idbGet('sheets_snapshot');
  if (snap && snap.ranch) {
    applyBootstrapPayload(snap);
    APP.emit('bootstrap');
  }
  await loadStaticMetaFallback();

  const cfg = getApiConfig();
  if (cfg.gasUrl && cfg.apiToken) {
    try {
      updateConnBadge('warn', '同步中...');
      setBanner('☁️ 正在同步 9 分頁雲端試算表...', '20%');
      const data = await gasCall('bootstrap');
      applyBootstrapPayload(data);
      APP.connected = true;
      await idbSet('sheets_snapshot', data);
      updateConnBadge('ok', '已連線');
      setBanner('');
      APP.emit('bootstrap');
    } catch (err) {
      APP.connected = false;
      updateConnBadge('err', '連線異常');
      setBanner('');
      toast('GAS 連線失敗：' + err.message, 4500);
    }
  } else {
    updateConnBadge('warn', '未設定連線');
  }

  await loadMasterData(forceMaster);
}

// ============================================================================
// Global Navigation & Connection Modal Wiring
// ============================================================================

export function switchTab(tabId) {
  document.querySelectorAll('.pane').forEach((el) => el.classList.toggle('active', el.id === 'pane-' + tabId));
  document.querySelectorAll('[data-tab]').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabId));
  APP.emit('tab:' + tabId);
}

function initShell() {
  const yrInput = document.getElementById('globalYear');
  const winSel = document.getElementById('globalWindow');
  yrInput.value = APP.gameYear;
  winSel.value = APP.editWindow;

  yrInput.addEventListener('change', () => {
    APP.gameYear = Math.max(1968, Math.min(2045, Number(yrInput.value) || 1976));
    localStorage.setItem('wp10_v5_year', String(APP.gameYear));
    APP.emit('time');
  });
  winSel.addEventListener('change', () => {
    APP.editWindow = winSel.value;
    localStorage.setItem('wp10_v5_win', APP.editWindow);
    APP.emit('time');
  });

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('btnSyncNow').addEventListener('click', () => bootstrapAll(false));

  const modal = document.getElementById('connModal');
  const openConn = () => {
    const cfg = getApiConfig();
    document.getElementById('cfgGasUrl').value = cfg.gasUrl || '';
    document.getElementById('cfgApiToken').value = cfg.apiToken || '';
    document.getElementById('connTestMsg').textContent = '';
    modal.classList.add('open');
  };
  document.getElementById('btnConnModal').addEventListener('click', openConn);
  document.getElementById('btnCloseConnModal').addEventListener('click', () => modal.classList.remove('open'));
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });

  document.getElementById('btnSaveConn').addEventListener('click', async () => {
    saveApiConfig(document.getElementById('cfgGasUrl').value, document.getElementById('cfgApiToken').value);
    modal.classList.remove('open');
    await bootstrapAll(false);
    toast('✅ 連線設定已儲存並同步');
  });

  document.getElementById('btnTestConn').addEventListener('click', async () => {
    saveApiConfig(document.getElementById('cfgGasUrl').value, document.getElementById('cfgApiToken').value);
    const msg = document.getElementById('connTestMsg');
    msg.textContent = '測試中...';
    try {
      const r = await gasCall('ping');
      msg.textContent = `✅ 連線成功！版本：${r.version}｜試算表：${r.sheetName}`;
    } catch (err) {
      msg.textContent = '❌ 失敗：' + err.message;
    }
  });

  document.getElementById('btnExportCfg').addEventListener('click', async () => {
    const cfg = getApiConfig();
    if (!cfg.gasUrl || !cfg.apiToken) return toast('請先填入網址與金鑰');
    const code = btoa(JSON.stringify(cfg));
    await navigator.clipboard.writeText(code).catch(() => {});
    toast('📋 已複製手機快速匯入碼，可在手機端點「貼上快速匯入碼」');
  });

  document.getElementById('btnImportCfg').addEventListener('click', () => {
    const code = prompt('請貼上由電腦端複製的快速匯入碼：');
    if (!code) return;
    try {
      const cfg = JSON.parse(atob(code.trim()));
      document.getElementById('cfgGasUrl').value = cfg.gasUrl || '';
      document.getElementById('cfgApiToken').value = cfg.apiToken || '';
      saveApiConfig(cfg.gasUrl, cfg.apiToken);
      toast('✅ 已匯入設定，請點「儲存並連線同步」');
    } catch {
      toast('❌ 匯入碼格式無效');
    }
  });

  const editModal = document.getElementById('editModal');
  editModal.addEventListener('click', (e) => { if (e.target === editModal) editModal.classList.remove('open'); });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  bootstrapAll(false);
}

window.addEventListener('DOMContentLoaded', initShell);
