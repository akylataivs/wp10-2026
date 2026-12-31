/**
 * WP10 2026 V5.9.4 PWA — API Client, IndexedDB, Magic Bytes Gzip Guard,
 * 外部祖先零污染三路徑自動分流、P0-7 .gz 異動背景自動偵測更新、全域 Edit流/不修改流開關、
 * History API 返回防誤跳修復 (P0-modal popstate)、全域統一 ESC 關閉與馬名 TTS
 */

const CFG_KEY = 'wp10_v5_api_cfg';
const IDB_NAME = 'WP10_V51_DB';
const IDB_STORE = 'kv';
const lsGet = (k, def = '') => (typeof localStorage !== 'undefined' ? (localStorage.getItem(k) || def) : def);
const lsSet = (k, v) => { if (typeof localStorage !== 'undefined') localStorage.setItem(k, String(v)); };

const TAB_LABELS = {
  commander: '指揮', myranch: '牧場', ranch: '選配',
  encyclopedia: '百科', schedule: '排程', admin: '管理'
};
const LANG_ORDER = ['ps5', 'bilingual', 'jp'];
const LANG_LABELS = { ps5: '🌐 實機', bilingual: '🔤 雙語', jp: '日文' };

export const APP = {
  version: 'V5.5.0 PWA',
  schemaVersion: 55,
  gameYear: Number(lsGet('wp10_v5_year', '1968')),
  editWindow: lsGet('wp10_v5_win', ''),
  preset: lsGet('wp10_v5_preset', 'presetA'),
  langMode: lsGet('wp10_v5_lang', 'ps5'),
  editFlowMode: lsGet('wp10_v5_edit_mode', '1') !== '0',
  scheduleDirty: false,
  stagedCount: 0,
  ttsRate: Math.max(0.5, Math.min(1.2, Number(lsGet('wp10_v5_tts_rate', '0.92')) || 0.92)),
  showZhPhonetic: lsGet('wp10_v5_show_zh_phonetic', '1') !== '0',
  activeTab: 'commander',
  navStack: ['commander'],
  connected: false,
  masterSource: '尚未載入',
  sheetName: '',
  revisions: { ranch: '', active: '' },
  hotDigests: { ranch: '', systems: '', active: '', foals: '' },
  ranch: [], systems: [], ancestors: [], breedingParams: [],
  activeHorses: [], races: [], ps5Templates: [], scheduleParams: [], foals: [],
  meta: null, master: [], extAncestors: [], masterFileInfo: null,
  previewSire: null,
  pendingBreedSire: '',
  pendingFocusActive: '',
  pendingEncycQuery: '',
  pendingMyRanchCat: '',
  comparePool: [],
  listeners: new Set(),
  onChange(fn) { this.listeners.add(fn); },
  emit(reason = 'all') {
    updateTopBadges();
    this.listeners.forEach((fn) => { try { fn(reason); } catch (e) { console.error(e); } });
  }
};

export function isExternalAncestorRecord(h) {
  if (!h || typeof h !== 'object') return false;
  if (Array.isArray(h.sources) && h.sources.includes('外部祖先')) return true;
  return /^X\d+$/.test(String(h.id || ''));
}

export function splitMasterArray(rawArr) {
  const master = [];
  const extAncestors = [];
  const list = Array.isArray(rawArr) ? rawArr : [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== 'object') continue;
    if (isExternalAncestorRecord(item)) extAncestors.push(item);
    else master.push(item);
  }
  return { master, extAncestors, masterCount: master.length, extCount: extAncestors.length, totalCount: master.length + extAncestors.length };
}

function applySplitMaster_(rawArr) {
  const split = splitMasterArray(rawArr);
  APP.master = split.master;
  APP.extAncestors = split.extAncestors;
  return split;
}

function formatMasterCountText_(split) {
  const base = `主庫 ${split.masterCount.toLocaleString()}筆`;
  return split.extCount > 0 ? `${base} + 外祖 ${split.extCount.toLocaleString()}筆` : base;
}

const CP1252_REV = {
  0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87,
  0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91,
  0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98,
  0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F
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

export function toast(msg, ms = 3200) {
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
  const t = document.getElementById('loadBannerText');
  const p = document.getElementById('loadBannerPct');
  if (t) t.textContent = text;
  if (p) p.textContent = pct;
}

let _ttsSessionId = 0;
let _ttsTimers = [];
let _activeKaraokeEl = null;

function clearKaraokeState_() {
  _ttsTimers.forEach((t) => clearTimeout(t));
  _ttsTimers = [];
  if (_activeKaraokeEl) {
    _activeKaraokeEl.querySelectorAll('.k-active').forEach((el) => el.classList.remove('k-active'));
    _activeKaraokeEl.classList.remove('tts-playing');
    _activeKaraokeEl = null;
  }
}

export function stopSpeech() {
  _ttsSessionId += 1;
  clearKaraokeState_();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try { window.speechSynthesis.cancel(); } catch {}
  }
}

export function syncZhPhoneticBodyClass() {
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.toggle('hide-zh-phonetic', !APP.showZhPhonetic);
  }
}

export function setTtsRate(rateVal) {
  const r = Math.max(0.5, Math.min(1.2, Number(rateVal) || 0.92));
  APP.ttsRate = Number(r.toFixed(2));
  lsSet('wp10_v5_tts_rate', APP.ttsRate);
  APP.emit('tts');
  return APP.ttsRate;
}

export function setShowZhPhonetic(show) {
  APP.showZhPhonetic = Boolean(show);
  lsSet('wp10_v5_show_zh_phonetic', APP.showZhPhonetic ? '1' : '0');
  syncZhPhoneticBodyClass();
  APP.emit('tts');
  return APP.showZhPhonetic;
}

export function speakHorseName(text, karaokeEl = null) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return toast('此瀏覽器不支援語音發音');
  const s = String(text || '').trim().replace(/([\u3040-\u30ff\u4e00-\u9fafー])-?\d{2}$/, '$1').trim();
  if (!s) return;
  stopSpeech();
  const sid = _ttsSessionId;
  const rate = APP.ttsRate || 0.92;
  try {
    const u = new SpeechSynthesisUtterance(s);
    u.lang = /[a-zA-Z]/.test(s) && !/[\u3040-\u30ff\u4e00-\u9faf]/.test(s) ? 'en-US' : 'ja-JP';
    u.rate = rate;
    const moras = karaokeEl ? [...karaokeEl.querySelectorAll('.k-mora')] : [];
    let boundaryActive = false;
    const highlightIdx = (idx) => {
      if (sid !== _ttsSessionId || !moras.length) return;
      moras.forEach((m, i) => m.classList.toggle('k-active', i === idx));
    };
    if (karaokeEl && moras.length) {
      _activeKaraokeEl = karaokeEl;
      karaokeEl.classList.add('tts-playing');
      highlightIdx(0);
      const stepMs = Math.max(95, Math.round(165 / rate));
      for (let i = 1; i < moras.length; i++) {
        _ttsTimers.push(setTimeout(() => { if (!boundaryActive) highlightIdx(i); }, stepMs * i));
      }
      u.onboundary = (ev) => {
        if (sid !== _ttsSessionId) return;
        const ci = Number(ev.charIndex || 0);
        if (ci > 0) boundaryActive = true;
        let pick = 0;
        for (let i = 0; i < moras.length; i++) {
          if (Number(moras[i].dataset.ci || 0) <= ci) pick = i;
        }
        highlightIdx(pick);
      };
    }
    const finish = () => { if (sid === _ttsSessionId) clearKaraokeState_(); };
    u.onend = finish;
    u.onerror = finish;
    _ttsTimers.push(setTimeout(finish, Math.max(1800, Math.round((s.length * 420) / rate) + 1200)));
    window.speechSynthesis.speak(u);
  } catch (e) { clearKaraokeState_(); toast('發音失敗：' + e.message); }
}

export function speakQueue(items = [], opts = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return toast('此瀏覽器不支援語音發音');
  if (!Array.isArray(items) || !items.length) return;
  stopSpeech();
  const sid = _ttsSessionId;
  const playSessionId = sid;
  const gapMs = Math.max(150, Math.min(2000, Number(opts.gapMs) || 500));
  const loop = Boolean(opts.loop);
  const onDone = typeof opts.onDone === 'function' ? opts.onDone : null;
  let idx = 0;
  const playNext = () => {
    if (playSessionId !== _ttsSessionId) return;
    if (idx >= items.length) {
      if (loop) { idx = 0; }
      else { if (onDone) onDone(); return; }
    }
    const cur = items[idx++];
    const text = String((typeof cur === 'string' ? cur : cur.text) || '').trim();
    if (!text) { playNext(); return; }
    const rate = APP.ttsRate || 0.92;
    if (cur && typeof cur.onStart === 'function') cur.onStart();
    let settled = false;
    const advance = () => {
      if (settled || playSessionId !== _ttsSessionId) return;
      settled = true;
      if (cur && typeof cur.onEnd === 'function') cur.onEnd();
      _ttsTimers.push(setTimeout(playNext, gapMs));
    };
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ja-JP';
      u.rate = rate;
      u.onend = advance;
      u.onerror = advance;
      const watchdogMs = Math.max(1800, Math.round((text.length * 420) / rate) + 1200);
      _ttsTimers.push(setTimeout(advance, watchdogMs));
      window.speechSynthesis.speak(u);
    } catch { advance(); }
  };
  playNext();
}

export function getApiConfig() { try { return JSON.parse(lsGet(CFG_KEY, '{}')); } catch { return {}; } }
export function saveApiConfig(gasUrl, apiToken) { lsSet(CFG_KEY, JSON.stringify({ gasUrl: String(gasUrl || '').trim(), apiToken: String(apiToken || '').trim() })); }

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
export async function idbDelete(key) {
  try { const db = await openIdb(); return await new Promise((res, rej) => { const tx = db.transaction(IDB_STORE, 'readwrite'); tx.objectStore(IDB_STORE).delete(key); tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); }); } catch { return false; }
}
export async function idbClearAll() {
  try { const db = await openIdb(); return await new Promise((res, rej) => { const tx = db.transaction(IDB_STORE, 'readwrite'); tx.objectStore(IDB_STORE).clear(); tx.oncomplete = () => res(true); }); } catch { return false; }
}

export async function gasCall(action, payload = {}) {
  const cfg = getApiConfig();
  if (!cfg.gasUrl || !cfg.apiToken) throw new Error('尚未設定 GAS 網址或 API 金鑰，請點右上角連線設定。');
  const res = await fetch(cfg.gasUrl, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow',
    body: JSON.stringify({ action, token: cfg.apiToken, payload })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data || !data.ok) {
    const errMsg = (data && data.error) || 'API 回傳異常';
    if (String(errMsg).startsWith('REV_CONFLICT:')) toast('⚠️ 雲端資料已由其他視窗/速錄更新，請先點「⚡」極速同步！', 6000);
    throw new Error(errMsg);
  }
  if (data.rev) APP.revisions.ranch = data.rev;
  if (data.revRanch) APP.revisions.ranch = data.revRanch;
  if (data.revActive) APP.revisions.active = data.revActive;
  if (data.digests) APP.hotDigests = Object.assign({}, APP.hotDigests, data.digests);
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

function makeGzSignature(headers) {
  if (!headers) return '';
  return [headers.get('etag') || '', headers.get('content-length') || '', headers.get('last-modified') || ''].join('|');
}

async function fetchStaticGzAndStore(forceReload = false) {
  const t0 = performance.now();
  const res = await fetch('./data/WP10_Master_Clean.json.gz', { cache: forceReload ? 'reload' : 'no-cache' });
  if (!res.ok) return null;
  const sig = makeGzSignature(res.headers);
  const arr = await safeParseMaybeGzipBuffer(await res.arrayBuffer());
  if (!Array.isArray(arr) || !arr.length) return null;
  const split = applySplitMaster_(arr);
  APP.masterSource = `GitHub .gz (${formatMasterCountText_(split)}・${((performance.now() - t0) / 1000).toFixed(2)}s)`;
  await idbSet('master_horses', arr);
  await idbSet('master_meta', 'GitHub .gz');
  if (sig && sig !== '||') await idbSet('master_gz_sig', sig);
  return split;
}

async function checkRemoteGzFreshnessInBackground() {
  try {
    const res = await fetch('./data/WP10_Master_Clean.json.gz', { method: 'HEAD', cache: 'no-cache' });
    if (!res.ok) return;
    const remoteSig = makeGzSignature(res.headers);
    if (!remoteSig || remoteSig === '||') return;
    const localSig = await idbGet('master_gz_sig');
    if (localSig && localSig === remoteSig) return;
    const split = await fetchStaticGzAndStore(true);
    if (split) {
      APP.emit('master');
      toast(`🆕 偵測到新版血統主庫（${formatMasterCountText_(split)}），已自動更新！`, 3800);
    }
  } catch {}
}

export async function loadMasterData(forceRefresh = false) {
  if (!forceRefresh) {
    const cached = await idbGet('master_horses');
    const metaInfo = await idbGet('master_meta');
    if (Array.isArray(cached) && cached.length > 5000) {
      const split = applySplitMaster_(cached);
      APP.masterSource = `本機快取 (${formatMasterCountText_(split)}・${metaInfo || 'IDB'})`;
      APP.emit('master');
      checkRemoteGzFreshnessInBackground();
      return;
    }
  }
  try {
    setBanner('⚡ 正在秒載靜態主庫 ./data/WP10_Master_Clean.json.gz...', '35%');
    const split = await fetchStaticGzAndStore(forceRefresh);
    if (split) { setBanner(''); APP.emit('master'); return; }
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
    const split = applySplitMaster_(arr);
    APP.masterSource = `Drive 備援 (${formatMasterCountText_(split)})`;
    await idbSet('master_horses', arr);
    await idbSet('master_meta', isGzip ? 'Drive .gz.b64' : 'Drive .json');
    await idbSet('master_gz_sig', '');
    setBanner(''); APP.emit('master');
  } catch (err) { setBanner(''); toast('主庫載入失敗：' + err.message, 4500); }
}

export async function loadStaticMetaFallback() {
  if (APP.meta) return;
  try { const res = await fetch('./data/WP10_2026_Meta_V44.json', { cache: 'no-cache' }); if (res.ok) APP.meta = JSON.parse(cleanMojibake(await res.text())); } catch {}
}

export function applyBootstrapPayload(data) {
  APP.sheetName = data.sheetName || '';
  if (data.revisions) APP.revisions = Object.assign({ ranch: '', active: '' }, data.revisions);
  if (data.digests) APP.hotDigests = Object.assign({ ranch: '', systems: '', active: '', foals: '' }, data.digests);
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
    APP.editWindow = (pWin && pWin.value === 'AFTER_APR') ? 'AFTER_APR' : 'BEFORE_APR';
    if (typeof document !== 'undefined') { const sel = document.getElementById('globalWindow'); if (sel) sel.value = APP.editWindow; }
  }
}

export function updateTopBadges() {
  if (typeof document === 'undefined') return;
  const bS = document.getElementById('badgeSheetStat'), bM = document.getElementById('badgeMasterStat');
  if (bS) { const rch = APP.ranch || []; const own = rch.filter((h) => ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus)).length; const wsh = rch.filter((h) => ['待買清單', '🌟未來副系種馬'].includes(h.ranchStatus)).length; const act = (APP.activeHorses || []).filter((h) => !String(h.role || '').includes('已退役')).length; bS.textContent = `📊 在籍${own}｜待買${wsh}｜役${act}｜幼${(APP.foals || []).length}`; }
  if (bM) {
    const mLen = (APP.master || []).length;
    const eLen = (APP.extAncestors || []).length;
    bM.textContent = `🧬 ${mLen ? mLen.toLocaleString() + '筆' + (eLen ? `+祖${eLen.toLocaleString()}` : '') : '待載'}`;
  }
  const bL = document.getElementById('btnLangCycle');
  if (bL) bL.textContent = LANG_LABELS[APP.langMode] || '🌐 實機';
  const em = document.getElementById('globalEditMode');
  const emLbl = document.getElementById('lblEditMode');
  if (em) em.checked = Boolean(APP.editFlowMode);
  if (emLbl) emLbl.textContent = APP.editFlowMode ? '✏️ Edit流(79/S+)' : '🛡️ 原味不改流';
  const backBtn = document.getElementById('btnNavBack');
  if (backBtn) {
    if (APP.navStack.length > 1) {
      const prev = APP.navStack[APP.navStack.length - 2];
      backBtn.textContent = `← 回${TAB_LABELS[prev] || '上頁'}`;
      backBtn.style.display = 'inline-flex';
    } else {
      backBtn.style.display = 'none';
    }
  }
}

export function updateConnBadge(state, label) {
  if (typeof document === 'undefined') return;
  const dot = document.getElementById('connDot'), lbl = document.getElementById('connLabel');
  if (dot) dot.className = 'dot ' + state;
  if (lbl) lbl.textContent = label;
}

export function exportLocalSnapshotJson() {
  const snap = {
    exportedAt: new Date().toISOString(), version: APP.version, gameYear: APP.gameYear, sheetName: APP.sheetName,
    ranch: APP.ranch, systems: APP.systems, ancestors: APP.ancestors, breedingParams: APP.breedingParams,
    activeHorses: APP.activeHorses, races: APP.races, ps5Templates: APP.ps5Templates, scheduleParams: APP.scheduleParams, foals: APP.foals
  };
  const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `WP10_2026_9Tab_Snapshot_${APP.gameYear}_${new Date().toISOString().slice(0, 10)}.json`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('📦 已匯出目前 9 分頁完整快照 JSON！');
}

let _lastAutoSyncTs = 0;
export async function syncHotSmart(silent = false) {
  const cfg = getApiConfig();
  if (!cfg.gasUrl || !cfg.apiToken) return false;
  try {
    const t0 = performance.now();
    const chk = await gasCall('checkSyncDigest');
    const nd = chk.digests || {};
    const od = APP.hotDigests || {};
    const diffKeys = ['ranch', 'systems', 'active', 'foals'].filter((k) => nd[k] && nd[k] !== od[k]);
    if (!diffKeys.length) {
      if (!silent) toast(`✅ 雲端已是最新（${((performance.now() - t0) / 1000).toFixed(2)}s）`, 2000);
      return false;
    }
    const prevRanchCnt = APP.ranch.length;
    const prevFoalCnt = APP.foals.length;
    const hot = await gasCall('syncHot', { clientDigests: od });
    if (Array.isArray(hot.ranch)) APP.ranch = hot.ranch;
    if (Array.isArray(hot.systems)) APP.systems = hot.systems;
    if (Array.isArray(hot.activeHorses) && !APP.scheduleDirty) APP.activeHorses = hot.activeHorses;
    if (Array.isArray(hot.foals)) APP.foals = hot.foals;
    if (hot.revisions) {
      if (hot.revisions.ranch) APP.revisions.ranch = hot.revisions.ranch;
      if (hot.revisions.active && !APP.scheduleDirty) APP.revisions.active = hot.revisions.active;
    }
    if (hot.digests) APP.hotDigests = Object.assign({}, APP.hotDigests, hot.digests);
    const snap = await idbGet('sheets_snapshot');
    if (snap) {
      snap.ranch = APP.ranch; snap.systems = APP.systems; snap.activeHorses = APP.activeHorses; snap.foals = APP.foals;
      snap.digests = APP.hotDigests; snap.revisions = APP.revisions;
      await idbSet('sheets_snapshot', snap);
    }
    APP.emit('all');
    const sec = ((performance.now() - t0) / 1000).toFixed(2);
    const notes = [];
    if (hot.changed?.includes('ranch')) { const d = APP.ranch.length - prevRanchCnt; notes.push(`01牧場${d >= 0 ? '+' + d : d}`); }
    if (hot.changed?.includes('active')) notes.push('05現役');
    if (hot.changed?.includes('systems')) notes.push('02系統');
    if (hot.changed?.includes('foals')) { const d = APP.foals.length - prevFoalCnt; notes.push(`09幼駒${d >= 0 ? '+' + d : d}`); }
    toast(`⚡ 極速熱同步 (${sec}s)：${notes.join('・') || '已更新'}`, 3600);
    return true;
  } catch (err) {
    if (!silent) toast('❌ 熱同步失敗：' + err.message, 4000);
    return false;
  }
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

let _modalCloseCb = null;
let _lastExitBackTs = 0;
let _ignoreModalPopCount = 0;

export function _resetModalHistoryStateForTest() {
  _modalCloseCb = null;
  _ignoreModalPopCount = 0;
}

export function _handlePopstateEvent(ctx = APP) {
  if (_ignoreModalPopCount > 0) {
    _ignoreModalPopCount -= 1;
    return 'ignored_modal_pop';
  }
  if (closeTopModal(true)) return 'closed_modal';
  if (ctx.navStack.length > 1) {
    ctx.navStack.pop();
    const prev = ctx.navStack[ctx.navStack.length - 1] || 'commander';
    switchTab(prev, { fromPop: true });
    return 'nav_back';
  }
  const now = Date.now();
  if (now - _lastExitBackTs > 2200) {
    _lastExitBackTs = now;
    if (typeof history !== 'undefined' && history.pushState) {
      history.pushState({ wp10: 'tab', tabId: ctx.activeTab }, '');
    }
    toast('已回到首頁；2 秒內再按一次返回鍵才離開網頁', 2000);
    return 'exit_guard';
  }
  return 'allow_exit';
}

export function openModalWithHistory(modalId, onClose = null) {
  const m = document.getElementById(modalId);
  if (!m) return;
  m.classList.add('open');
  _modalCloseCb = { modalId, onClose };
  const alreadyModalState = typeof history !== 'undefined' && history.state && history.state.wp10 === 'modal';
  if (!alreadyModalState && typeof history !== 'undefined' && history.pushState) {
    history.pushState({ wp10: 'modal', modalId }, '');
  }
}

export function closeTopModal(fromPop = false) {
  const openModal = document.querySelector('.modal-bg.open');
  if (!openModal) return false;
  openModal.classList.remove('open');
  const cb = _modalCloseCb && _modalCloseCb.modalId === openModal.id ? _modalCloseCb.onClose : null;
  _modalCloseCb = null;
  if (cb) try { cb(); } catch {}
  if (!fromPop && typeof history !== 'undefined' && history.state && history.state.wp10 === 'modal') {
    _ignoreModalPopCount += 1;
    history.back();
  }
  return true;
}

export function switchTab(tabId, opts = {}) {
  stopSpeech();
  const fromPop = Boolean(opts.fromPop);
  if (!document.getElementById('pane-' + tabId)) tabId = 'commander';
  APP.activeTab = tabId;
  if (!fromPop) {
    if (APP.navStack[APP.navStack.length - 1] !== tabId) {
      APP.navStack.push(tabId);
      if (APP.navStack.length > 20) APP.navStack.shift();
      if (typeof history !== 'undefined' && history.pushState) {
        history.pushState({ wp10: 'tab', tabId }, '');
      }
    }
  }
  document.querySelectorAll('.pane').forEach((el) => el.classList.toggle('active', el.id === 'pane-' + tabId));
  document.querySelectorAll('[data-tab]').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabId));
  if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'instant' });
  updateTopBadges();
  APP.emit('tab:' + tabId);
}

export function navBack() {
  if (closeTopModal(false)) return;
  if (APP.navStack.length > 1) {
    if (typeof history !== 'undefined' && history.state && history.state.wp10 === 'tab') {
      history.back();
      return;
    }
    APP.navStack.pop();
    const prev = APP.navStack[APP.navStack.length - 1] || 'commander';
    switchTab(prev, { fromPop: true });
  }
}

export function cycleLangMode() {
  const i = LANG_ORDER.indexOf(APP.langMode);
  APP.langMode = LANG_ORDER[(i + 1) % LANG_ORDER.length];
  lsSet('wp10_v5_lang', APP.langMode);
  updateTopBadges();
  APP.emit('lang');
  const desc = APP.langMode === 'ps5' ? '🌐 實機同步（未買外國馬＆血統樹顯英文）'
    : (APP.langMode === 'bilingual' ? '🔤 雙語並列（外國馬日英同顯）' : '純日文精簡');
  toast(`顯示模式：${desc}`, 2200);
}

function initShell() {
  const yr = document.getElementById('globalYear'), wn = document.getElementById('globalWindow'), pr = document.getElementById('globalPreset');
  const em = document.getElementById('globalEditMode');
  if (yr) yr.value = APP.gameYear;
  if (wn) wn.value = APP.editWindow || 'BEFORE_APR';
  if (pr) pr.value = APP.preset;
  if (em) em.checked = APP.editFlowMode;
  updateTopBadges();

  if (typeof history !== 'undefined' && history.replaceState) {
    history.replaceState({ wp10: 'root', tabId: 'commander' }, '');
    history.pushState({ wp10: 'tab', tabId: 'commander' }, '');
  }
  window.addEventListener('popstate', () => _handlePopstateEvent(APP));

  // V5.9.4: Single global capture-phase Escape handler (prevents leaked modal listeners double-closing)
  document.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' && document.querySelector('.modal-bg.open')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeTopModal(false);
    }
  }, { capture: true });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && APP.connected) {
      const now = Date.now();
      if (now - _lastAutoSyncTs > 15000) {
        _lastAutoSyncTs = now;
        syncHotSmart(true);
      }
    }
  });

  syncZhPhoneticBodyClass();
  document.addEventListener('click', (e) => {
    const ttsEl = e.target && e.target.closest ? e.target.closest('.tts-btn, .tts-karaoke') : null;
    if (ttsEl) {
      e.preventDefault();
      e.stopPropagation();
      const row = ttsEl.closest('.tts-name-row');
      const kEl = ttsEl.classList.contains('tts-karaoke') ? ttsEl : (row ? row.querySelector('.tts-karaoke') : null);
      speakHorseName(ttsEl.dataset.say || (kEl ? kEl.dataset.say : ''), kEl);
    }
  }, { capture: true });

  const setGameYear = (ny) => {
    APP.gameYear = Math.max(1968, Math.min(2045, Number(ny) || 1968));
    if (yr) yr.value = APP.gameYear;
    lsSet('wp10_v5_year', APP.gameYear);
    APP.emit('time');
  };
  yr?.addEventListener('change', () => setGameYear(yr.value));
  document.getElementById('btnYearPrev')?.addEventListener('click', () => setGameYear(APP.gameYear - 1));
  document.getElementById('btnYearNext')?.addEventListener('click', () => setGameYear(APP.gameYear + 1));
  wn?.addEventListener('change', () => { APP.editWindow = wn.value; lsSet('wp10_v5_win', APP.editWindow); APP.emit('time'); });
  pr?.addEventListener('change', () => { APP.preset = pr.value; lsSet('wp10_v5_preset', APP.preset); APP.emit('preset'); });
  em?.addEventListener('change', () => {
    APP.editFlowMode = em.checked;
    lsSet('wp10_v5_edit_mode', em.checked ? '1' : '0');
    APP.emit('editMode');
    toast(em.checked ? '✏️ 已切為「開局前Edit流」：可Edit馬買入自動填入 SP 79・全S+' : '🛡️ 已切為「原味不修改流」：買入一律保留原 SP 與原始七角', 2800);
  });
  document.getElementById('btnLangCycle')?.addEventListener('click', cycleLangMode);
  document.getElementById('btnNavBack')?.addEventListener('click', navBack);
  document.getElementById('btnHotSync')?.addEventListener('click', () => { if (APP.stagedCount > 0 && !confirm(`尚有 ${APP.stagedCount} 筆待存變更未寫入雲端，熱同步將會放棄這些暫存，確定繼續？`)) return; if (APP.stagedCount > 0) APP.clearStagedOnReload?.(); syncHotSmart(false); });
  document.getElementById('btnToggleTools')?.addEventListener('click', () => document.getElementById('topDrawer')?.classList.toggle('open'));
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  document.getElementById('btnSyncNow')?.addEventListener('click', () => { if (APP.stagedCount > 0 && !confirm(`尚有 ${APP.stagedCount} 筆待存變更未寫入雲端，全量重載將會放棄這些暫存，確定繼續？`)) return; if (APP.stagedCount > 0) APP.clearStagedOnReload?.(); bootstrapAll(false); });
  document.getElementById('btnSyncActiveTop')?.addEventListener('click', async () => {
    if (APP.scheduleDirty && !confirm('排程頁尚有未存草稿，同步現役將覆蓋目前未存排程，確定繼續？')) return;
    try {
      toast(`🔄 依 ${APP.gameYear} 年同步 01 → 05...`);
      const r = await gasCall('syncActiveByYear', { gameYear: APP.gameYear });
      if (r.activeHorses) { APP.activeHorses = r.activeHorses; APP.scheduleDirty = false; }
      APP.emit('active');
      toast(r.msg || '✅ 同步完成');
    } catch (e) { toast('❌ ' + e.message); }
  });

  const modal = document.getElementById('connModal');
  document.getElementById('btnConnModal')?.addEventListener('click', () => {
    const c = getApiConfig();
    document.getElementById('cfgGasUrl').value = c.gasUrl || '';
    document.getElementById('cfgApiToken').value = c.apiToken || '';
    document.getElementById('connTestMsg').textContent = '';
    openModalWithHistory('connModal');
  });
  document.getElementById('btnCloseConnModal')?.addEventListener('click', () => closeTopModal(false));
  modal?.addEventListener('click', (e) => { if (e.target === modal) closeTopModal(false); });
  document.getElementById('btnSaveConn')?.addEventListener('click', async () => { saveApiConfig(document.getElementById('cfgGasUrl').value, document.getElementById('cfgApiToken').value); closeTopModal(false); await bootstrapAll(false); toast('✅ 已連線同步'); });
  document.getElementById('btnTestConn')?.addEventListener('click', async () => { saveApiConfig(document.getElementById('cfgGasUrl').value, document.getElementById('cfgApiToken').value); const m = document.getElementById('connTestMsg'); m.textContent = '測試中...'; try { const r = await gasCall('ping'); m.textContent = `✅ ${r.version}｜試算表：${r.sheetName}`; } catch (e) { m.textContent = '❌ ' + e.message; } });
  document.getElementById('btnExportCfg')?.addEventListener('click', async () => { const c = getApiConfig(); if (!c.gasUrl || !c.apiToken) return toast('請先填入網址與金鑰'); await navigator.clipboard.writeText(btoa(JSON.stringify(c))).catch(() => {}); toast('📋 已複製手機快速匯入碼'); });
  document.getElementById('btnImportCfg')?.addEventListener('click', () => { const code = prompt('貼上快速匯入碼：'); if (!code) return; try { const c = JSON.parse(atob(code.trim())); document.getElementById('cfgGasUrl').value = c.gasUrl || ''; document.getElementById('cfgApiToken').value = c.apiToken || ''; saveApiConfig(c.gasUrl, c.apiToken); toast('✅ 已匯入，請按儲存並連線'); } catch { toast('❌ 格式無效'); } });
  document.getElementById('editModal')?.addEventListener('click', (e) => { if (e.target.id === 'editModal') closeTopModal(false); });

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  bootstrapAll(false);
}
if (typeof window !== 'undefined') window.addEventListener('DOMContentLoaded', initShell);
