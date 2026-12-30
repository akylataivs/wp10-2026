/**
 * WP10 2026 V5.9.5 — 內建操作指南三入口掛載器 (ui_guide_hook.js)
 * 升級：全部 3 組 MutationObserver 改採 disconnect → 執行 → takeRecords → reconnect，杜絕無效同步旗標空轉。
 */
import { APP } from './api.js';
import { formatHorseName } from './engine_graph.js';
import { initMyRanchExt } from './ui_my_ranch_ext.js';

const GUIDE_URL = './guide.html';
let _guideInited = false;

export function openGuideWindow(hash = '') {
  if (typeof window === 'undefined') return;
  const h = hash ? (hash.startsWith('#') ? hash : '#' + hash) : '';
  window.open(GUIDE_URL + h, '_blank', 'noopener');
}

function mountTopbarGuideBtn_() {
  const quick = document.querySelector('.top-quick');
  if (!quick || document.getElementById('btnOpenGuideTop')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn sm';
  btn.id = 'btnOpenGuideTop';
  btn.title = '開啟完整操作指南（新分頁・不中斷目前操作與待存列）';
  btn.textContent = '📖';
  btn.addEventListener('click', () => openGuideWindow(''));
  const toggleTools = document.getElementById('btnToggleTools');
  if (toggleTools && toggleTools.parentNode === quick) quick.insertBefore(btn, toggleTools);
  else quick.appendChild(btn);
}

function showAdminEmbeddedGuide_(pane, hash = '') {
  const bar = pane.querySelector('.chip-bar');
  if (!bar) return;
  bar.querySelectorAll('[data-as]').forEach((c) => c.classList.toggle('active', c.dataset.as === 'guide'));
  Array.from(pane.children).forEach((el) => {
    if (el === bar || el.id === 'adGuideEmbedBox') return;
    el.style.display = 'none';
  });
  let box = pane.querySelector('#adGuideEmbedBox');
  const h = hash ? (hash.startsWith('#') ? hash : '#' + hash) : '';
  const src = `${GUIDE_URL}?embed=1${h}`;
  if (!box) {
    box = document.createElement('div');
    box.id = 'adGuideEmbedBox';
    box.className = 'card';
    box.style.padding = '8px';
    box.innerHTML = `<div class="card-hd" style="margin-bottom:6px">
      <div class="card-title">📖 WP10 2026 完整操作指南（內嵌瀏覽）</div>
      <div class="ctl-row" style="margin:0;gap:5px">
        <button type="button" class="btn sm primary" id="adGuideJumpMx">📊 矩陣專章</button>
        <button type="button" class="btn sm gold" id="adGuideJumpArm">🔮 軍團選馬專章</button>
        <button type="button" class="btn sm" id="adGuideJumpScn">🧭 情境速查</button>
        <button type="button" class="btn sm success" id="adGuideOpenTab">↗ 新分頁開啟</button>
      </div>
    </div>
    <iframe id="adGuideFrame" src="${src}" title="WP10 操作指南" style="width:100%;height:76vh;min-height:540px;border:1px solid var(--border);border-radius:9px;background:#0b101b"></iframe>`;
    pane.appendChild(box);
    box.querySelector('#adGuideOpenTab')?.addEventListener('click', () => openGuideWindow(''));
    const jumpTo = (anc) => {
      const fr = box.querySelector('#adGuideFrame');
      if (fr) fr.src = `${GUIDE_URL}?embed=1#${anc}`;
    };
    box.querySelector('#adGuideJumpMx')?.addEventListener('click', () => jumpTo('sec-matrix'));
    box.querySelector('#adGuideJumpArm')?.addEventListener('click', () => jumpTo('sec-army'));
    box.querySelector('#adGuideJumpScn')?.addEventListener('click', () => jumpTo('sec-scenarios'));
  } else {
    box.style.display = 'block';
    const fr = box.querySelector('#adGuideFrame');
    if (fr && h) fr.src = src;
  }
}

function patchAdminGuideTab_() {
  const pane = document.getElementById('pane-admin');
  if (!pane) return;
  const bar = pane.querySelector('.chip-bar');
  if (!bar || bar.querySelector('#adGuideTabBtn')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'chip';
  btn.dataset.as = 'guide';
  btn.id = 'adGuideTabBtn';
  btn.textContent = '📖 操作指南';
  btn.addEventListener('click', () => showAdminEmbeddedGuide_(pane));
  bar.appendChild(btn);
}

function patchBreedModeHelpBtns_() {
  const hdr = document.querySelector('#pane-ranch #brModeHeader');
  if (!hdr) return;

  const armCopy = hdr.querySelector('#armCopyTop20');
  if (armCopy && !hdr.querySelector('#armGuideBtn')) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn sm';
    b.id = 'armGuideBtn';
    b.title = '開啟「軍團選種馬／未來高仔出異種接班雷達」超詳細操作指南';
    b.textContent = '❓說明';
    b.addEventListener('click', () => openGuideWindow('#sec-army'));
    armCopy.insertAdjacentElement('afterend', b);
  }

  const mxSolver = hdr.querySelector('#mxOpenSolver');
  if (mxSolver && !hdr.querySelector('#mxGuideBtn')) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn sm';
    b.id = 'mxGuideBtn';
    b.title = '開啟「M×N 全能矩陣 Pro＋採購複判＋F1洗血」超詳細操作指南';
    b.textContent = '❓說明';
    b.addEventListener('click', () => openGuideWindow('#sec-matrix'));
    mxSolver.insertAdjacentElement('afterend', b);
  }
}

function patchCommanderBilingual_() {
  if (typeof document === 'undefined' || APP.langMode === 'jp') return;
  const pane = document.getElementById('pane-commander');
  if (!pane) return;
  pane.querySelectorAll('.card span.badge > strong').forEach((el) => {
    if (el.dataset.v594Bi) return;
    const raw = (el.textContent || '').trim();
    if (!raw || !/[\u3040-\u30ff]/.test(raw)) return;
    const fn = formatHorseName(raw, { owned: true }, APP);
    if (fn.secondary) {
      el.textContent = `${fn.primary} (${fn.secondary})`;
      el.dataset.v594Bi = '1';
    }
  });
  pane.querySelectorAll('.card span.badge.b-ok').forEach((el) => {
    if (el.dataset.v594Bi) return;
    const txt = el.textContent || '';
    const m = txt.match(/^(👑 推薦今年唯一退役：)([^\s(]+)(.*)$/);
    if (!m) return;
    const fn = formatHorseName(m[2], { owned: true }, APP);
    if (fn.secondary) {
      el.textContent = `${m[1]}${fn.primary} (${fn.secondary})${m[3]}`;
      el.dataset.v594Bi = '1';
    }
  });
}

export function observeSafe_(el, fn) {
  if (!el || typeof MutationObserver === 'undefined') return null;
  const opts = { childList: true, subtree: true };
  let busy = false;
  const obs = new MutationObserver(() => {
    if (busy) return;
    busy = true;
    obs.disconnect();
    try {
      fn();
    } finally {
      if (typeof obs.takeRecords === 'function') obs.takeRecords();
      obs.observe(el, opts);
      busy = false;
    }
  });
  obs.observe(el, opts);
  return obs;
}

export function initGuideHook() {
  if (_guideInited || typeof document === 'undefined') return;
  _guideInited = true;
  mountTopbarGuideBtn_();
  patchAdminGuideTab_();
  patchBreedModeHelpBtns_();
  initMyRanchExt();
  patchCommanderBilingual_();

  observeSafe_(document.getElementById('pane-admin'), patchAdminGuideTab_);
  observeSafe_(document.getElementById('pane-ranch'), patchBreedModeHelpBtns_);
  observeSafe_(document.getElementById('pane-commander'), patchCommanderBilingual_);

  if (APP && typeof APP.onChange === 'function') {
    APP.onChange((reason) => {
      if (reason === 'tab:admin' || reason === 'all') setTimeout(patchAdminGuideTab_, 0);
      if (reason === 'tab:ranch' || reason === 'all') setTimeout(patchBreedModeHelpBtns_, 0);
      if (['tab:commander', 'lang', 'all', 'bootstrap', 'master', 'time', 'ranch', 'editMode'].includes(reason)) {
        setTimeout(patchCommanderBilingual_, 0);
      }
    });
  }
}
