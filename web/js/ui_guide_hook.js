/**
 * WP10 2026 V5.9.1 — 內建操作指南三入口掛載器 (ui_guide_hook.js)
 * 1. 全站頂部列常駐「📖」按鈕（開新分頁 ./guide.html，絕不中斷操作與 V5.8 待存列）
 * 2. 系統管理第 7 子分頁「📖 操作指南」（內嵌 iframe 預覽＋新分頁／矩陣／軍團直達鍵）
 * 3. 選配引擎 模式3（軍團選種馬）與 模式4（M×N 矩陣）標題列旁「❓說明」錨點直連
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
  btn.title = '開啟 V5.9.1 完整操作指南（新分頁・不中斷目前操作與待存列）';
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
      <div class="card-title">📖 WP10 2026 V5.9.1 完整操作指南（內嵌瀏覽）</div>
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

  // Mode 3: 軍團選種馬 / 未來高仔出異種接班雷達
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

  // Mode 4: M×N 全能矩陣＆AI包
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
  // Rare coat badges: <strong>nameJp</strong> inside badge spans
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
  // Pot-bottom soleRetire badge: "👑 推薦今年唯一退役：NAME (X勝)"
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

export function initGuideHook() {
  if (_guideInited || typeof document === 'undefined') return;
  _guideInited = true;
  mountTopbarGuideBtn_();
  patchAdminGuideTab_();
  patchBreedModeHelpBtns_();
  initMyRanchExt();
  patchCommanderBilingual_();

  if (typeof MutationObserver !== 'undefined') {
    const obsOpts = { childList: true, subtree: true };
    const adminPane = document.getElementById('pane-admin');
    if (adminPane) {
      let aGuard = false;
      new MutationObserver(() => {
        if (aGuard) return;
        aGuard = true;
        try { patchAdminGuideTab_(); } finally { aGuard = false; }
      }).observe(adminPane, obsOpts);
    }
    const ranchPane = document.getElementById('pane-ranch');
    if (ranchPane) {
      let rGuard = false;
      new MutationObserver(() => {
        if (rGuard) return;
        rGuard = true;
        try { patchBreedModeHelpBtns_(); } finally { rGuard = false; }
      }).observe(ranchPane, obsOpts);
    }
    const cmdPane = document.getElementById('pane-commander');
    if (cmdPane) {
      let cGuard = false;
      new MutationObserver(() => {
        if (cGuard) return;
        cGuard = true;
        try { patchCommanderBilingual_(); } finally { cGuard = false; }
      }).observe(cmdPane, obsOpts);
    }
  }

  if (APP && typeof APP.onChange === 'function') {
    APP.onChange((reason) => {
      if (reason === 'tab:admin' || reason === 'all') setTimeout(patchAdminGuideTab_, 0);
      if (reason === 'tab:ranch' || reason === 'all') setTimeout(patchBreedModeHelpBtns_, 0);
      if (['tab:commander', 'lang', 'all', 'bootstrap', 'master', 'time', 'ranch', 'editMode'].includes(reason)) setTimeout(patchCommanderBilingual_, 0);
    });
  }
}
