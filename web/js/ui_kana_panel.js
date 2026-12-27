/**
 * WP10 2026 V5.4.1 — 系統管理子頁：🗣️ 日語語速、中文諧音與五十音互動練習表
 * 預設片假名（對齊 WP10 馬名）、支援切換平假名、單字發音、單行連唸、多行勾選連唸、全表連續發音與循環
 */

import { APP, toast, speakHorseName, speakQueue, stopSpeech, setTtsRate, setShowZhPhonetic } from './api.js';
import { escHtml, GOJUON_SECTIONS, kanaToZhPhonetic } from './engine_graph.js';

const KP = {
  script: 'kata',      // 'kata' | 'hira'
  gapSec: 0.5,         // 0.2 ~ 1.5
  loop: false,
  selectedRows: new Set(),
  playing: false
};

function clearSpeakingHighlight(root) {
  if (!root) return;
  root.querySelectorAll('.kana-tile.speaking').forEach((el) => el.classList.remove('speaking'));
}

export function renderKanaAdminPanel(root) {
  if (!root) return;
  const rate = APP.ttsRate || 0.92;
  const showZh = APP.showZhPhonetic !== false;

  root.innerHTML = `
    <div class="card">
      <div class="card-hd">
        <div class="card-title">🗣️ 全站日語語音＆中文諧音設定</div>
        <div class="ctl-row" style="margin:0">
          <button type="button" class="btn sm" id="kpTest1">🔊 試聽 トキノミノル</button>
          <button type="button" class="btn sm" id="kpTest2">🔊 試聽 マイチャーマー72</button>
          <button type="button" class="btn sm warn" id="kpResetRate">↺ 還原 0.92</button>
        </div>
      </div>
      <div class="grid-2">
        <div class="prog-box">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;margin-bottom:4px">
            <strong>🎛️ 全站朗讀語速（預設 0.92x）</strong>
            <span class="badge b-sp mono" id="kpRateLbl">${rate.toFixed(2)}x</span>
          </div>
          <input type="range" id="kpRateRange" min="0.50" max="1.20" step="0.02" value="${rate.toFixed(2)}" style="width:100%">
          <div class="muted" style="font-size:11px;display:flex;justify-content:space-between"><span>0.50 慢速跟讀</span><span>0.92 預設</span><span>1.20 快速</span></div>
        </div>
        <div class="prog-box">
          <label style="display:flex;align-items:center;gap:7px;cursor:pointer;font-weight:700;font-size:12.5px">
            <input type="checkbox" id="kpShowZh" ${showZh ? 'checked' : ''} style="width:auto">
            <span>🔤 顯示馬名正下方淡灰中文諧音（預設開・全站即時生效）</span>
          </label>
          <div class="muted" style="font-size:11px;margin-top:5px">
            預覽：<strong>マイチャーマー72</strong> → <span style="color:#94a3b8">${escHtml(kanaToZhPhonetic('マイチャーマー72'))}</span>（純前端即時轉譯，不寫入資料庫）
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-hd">
        <div class="card-title">🇯🇵 五十音互動練習表（單字／單行／多行／全表連唸）</div>
        <div class="ctl-row" style="margin:0">
          <button type="button" class="chip ${KP.script==='kata'?'active':''}" id="kpScriptKata">片假名(WP10預設)</button>
          <button type="button" class="chip ${KP.script==='hira'?'active':''}" id="kpScriptHira">平假名</button>
        </div>
      </div>

      <div class="ctl-row">
        <span class="filter-lbl">⏱️ 字間停頓：</span>
        <input type="range" id="kpGapRange" min="0.2" max="1.5" step="0.1" value="${KP.gapSec.toFixed(1)}" style="width:110px">
        <span class="badge b-muted mono" id="kpGapLbl">${KP.gapSec.toFixed(1)}s</span>
        <label style="font-size:12px;display:inline-flex;gap:4px;align-items:center;cursor:pointer">
          <input type="checkbox" id="kpLoop" ${KP.loop ? 'checked' : ''} style="width:auto">🔁 循環連唸
        </label>
        <button type="button" class="btn sm primary" id="kpPlayAll">▶️ 全表連唸</button>
        <button type="button" class="btn sm success" id="kpPlaySel">▶️ 唸已勾選行 (${KP.selectedRows.size})</button>
        <button type="button" class="btn sm" id="kpClearSel">取消勾選</button>
        <button type="button" class="btn sm danger" id="kpStop">⏹️ 停止</button>
      </div>

      ${GOJUON_SECTIONS.map((sec) => `
        <div style="margin-top:9px">
          <div style="font-weight:800;font-size:12.5px;color:var(--accent);margin-bottom:5px">${escHtml(sec.title)}</div>
          <div class="kana-sec-rows">
            ${sec.rows.map((row) => `
              <div class="kana-row">
                <div class="kana-row-hd">
                  <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;font-size:11.5px;font-weight:700">
                    <input type="checkbox" class="kp-rchk" data-rid="${escHtml(row.id)}" ${KP.selectedRows.has(row.id)?'checked':''} style="width:auto">
                    <span>${escHtml(row.label)}</span>
                  </label>
                  <button type="button" class="btn sm kp-play-row" data-rid="${escHtml(row.id)}" title="連唸本行">▶</button>
                </div>
                <div class="kana-grid">
                  ${row.cells.map((c, ci) => {
                    if (!c.kata) return '<div class="kana-tile empty"></div>';
                    const ch = KP.script === 'hira' ? c.hira : c.kata;
                    const tid = `${row.id}_${ci}`;
                    return `<button type="button" class="kana-tile" data-tid="${escHtml(tid)}" data-say="${escHtml(c.kata)}">
                      <span class="kt-ch">${escHtml(ch)}</span>
                      <span class="kt-ro">${escHtml(c.romaji)}</span>
                      <span class="kt-zh">${escHtml(c.zh)}</span>
                    </button>`;
                  }).join('')}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `).join('')}
    </div>
  `;

  const rowMap = new Map();
  GOJUON_SECTIONS.forEach((sec) => sec.rows.forEach((r) => rowMap.set(r.id, r)));

  const buildQueueForRowIds = (rowIds) => {
    const items = [];
    rowIds.forEach((rid) => {
      const r = rowMap.get(rid);
      if (!r) return;
      r.cells.forEach((c, ci) => {
        if (!c.kata) return;
        const tid = `${rid}_${ci}`;
        items.push({
          text: c.kata,
          onStart: () => {
            clearSpeakingHighlight(root);
            const tile = root.querySelector(`.kana-tile[data-tid="${tid}"]`);
            if (tile) tile.classList.add('speaking');
          },
          onEnd: () => {
            const tile = root.querySelector(`.kana-tile[data-tid="${tid}"]`);
            if (tile) tile.classList.remove('speaking');
          }
        });
      });
    });
    return items;
  };

  const startQueue = (rowIds, desc) => {
    const q = buildQueueForRowIds(rowIds);
    if (!q.length) return toast('請先勾選至少一行五十音');
    KP.playing = true;
    speakQueue(q, {
      gapMs: Math.round(KP.gapSec * 1000),
      loop: KP.loop,
      onDone: () => { KP.playing = false; clearSpeakingHighlight(root); }
    });
    toast(`🔊 開始連唸：${desc}（語速 ${(APP.ttsRate || 0.92).toFixed(2)}x）`, 2000);
  };

  root.querySelector('#kpRateRange')?.addEventListener('input', (e) => {
    const v = setTtsRate(e.target.value);
    const lbl = root.querySelector('#kpRateLbl');
    if (lbl) lbl.textContent = `${v.toFixed(2)}x`;
  });
  root.querySelector('#kpResetRate')?.addEventListener('click', () => {
    setTtsRate(0.92);
    renderKanaAdminPanel(root);
    toast('↺ 已還原預設語速 0.92x');
  });
  root.querySelector('#kpShowZh')?.addEventListener('change', (e) => {
    setShowZhPhonetic(e.target.checked);
    toast(e.target.checked ? '🔤 已開啟全站淡灰中文諧音' : '已隱藏全站中文諧音');
  });
  root.querySelector('#kpTest1')?.addEventListener('click', () => speakHorseName('トキノミノル'));
  root.querySelector('#kpTest2')?.addEventListener('click', () => speakHorseName('マイチャーマー72'));

  root.querySelector('#kpScriptKata')?.addEventListener('click', () => { KP.script = 'kata'; renderKanaAdminPanel(root); });
  root.querySelector('#kpScriptHira')?.addEventListener('click', () => { KP.script = 'hira'; renderKanaAdminPanel(root); });
  root.querySelector('#kpGapRange')?.addEventListener('input', (e) => {
    KP.gapSec = Math.max(0.2, Math.min(1.5, Number(e.target.value) || 0.5));
    const lbl = root.querySelector('#kpGapLbl');
    if (lbl) lbl.textContent = `${KP.gapSec.toFixed(1)}s`;
  });
  root.querySelector('#kpLoop')?.addEventListener('change', (e) => { KP.loop = e.target.checked; });

  root.querySelectorAll('.kp-rchk').forEach((chk) => chk.addEventListener('change', () => {
    if (chk.checked) KP.selectedRows.add(chk.dataset.rid);
    else KP.selectedRows.delete(chk.dataset.rid);
    const btn = root.querySelector('#kpPlaySel');
    if (btn) btn.textContent = `▶️ 唸已勾選行 (${KP.selectedRows.size})`;
  }));
  root.querySelectorAll('.kp-play-row').forEach((b) => b.addEventListener('click', () => {
    const r = rowMap.get(b.dataset.rid);
    if (r) startQueue([r.id], r.label);
  }));
  root.querySelectorAll('.kana-tile[data-say]').forEach((b) => b.addEventListener('click', () => {
    stopSpeech();
    clearSpeakingHighlight(root);
    b.classList.add('speaking');
    speakHorseName(b.dataset.say);
    setTimeout(() => b.classList.remove('speaking'), 700);
  }));
  root.querySelector('#kpPlayAll')?.addEventListener('click', () => startQueue([...rowMap.keys()], '全部五十音'));
  root.querySelector('#kpPlaySel')?.addEventListener('click', () => startQueue([...KP.selectedRows], `已勾選 ${KP.selectedRows.size} 行`));
  root.querySelector('#kpClearSel')?.addEventListener('click', () => { KP.selectedRows.clear(); renderKanaAdminPanel(root); });
  root.querySelector('#kpStop')?.addEventListener('click', () => { stopSpeech(); KP.playing = false; clearSpeakingHighlight(root); toast('⏹️ 已停止發音'); });
}
