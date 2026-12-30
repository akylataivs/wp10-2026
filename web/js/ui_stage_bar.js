/**
 * WP10 2026 V5.8 / V5.9.1 — 全站浮動待存確認條＆變更明細彈窗 (ui_stage_bar.js)
 * V5.9.1 順掛 initGuideHook() 啟用全站操作指南三入口（零改 index.html）
 */
import { APP, toast, openModalWithHistory, closeTopModal } from './api.js';
import { escHtml } from './engine_dict.js';
import {
  getStagedCount, getStagedSummary, getStagedItems, isCommittingStaged,
  onStageChange, undoLastStaged, revertAllStaged, cancelStagedByKey,
  commitAllStaged, clearStagedSilent
} from './engine_stage.js';
import { initGuideHook } from './ui_guide_hook.js';

let _barEl = null;

function openStageDetailModal() {
  const body = document.getElementById('editModalBody');
  if (!body) return;
  const renderBody = () => {
    const items = getStagedItems();
    const busy = isCommittingStaged();
    if (!items.length) { closeTopModal(false); return; }
    body.innerHTML = `
      <div class="card-hd">
        <div class="card-title">📝 待存變更明細（共 ${items.length} 筆・尚未寫入試算表）</div>
        <button class="btn sm" id="stDetClose" title="關閉 (ESC)">✕</button>
      </div>
      <div class="muted" style="font-size:11.5px;margin-bottom:8px">可逐項取消單筆改動，或直接按下方綠色鈕一次寫入雲端。</div>
      <div class="stage-det-list">
        ${items.map((op) => `
          <div class="stage-det-row">
            <div style="min-width:0;flex:1">
              <div style="font-weight:700;font-size:12.5px">${escHtml(op.label)}</div>
              ${op.detail ? `<div class="muted" style="font-size:11px">${escHtml(op.detail)}</div>` : ''}
            </div>
            <button class="btn sm st-cancel-one" data-k="${escHtml(op.opKey)}" ${busy ? 'disabled' : ''}>↩️ 取消</button>
          </div>`).join('')}
      </div>
      <div class="ctl-row" style="margin:10px 0 0;justify-content:flex-end">
        <button class="btn sm danger" id="stDetRevert" ${busy ? 'disabled' : ''}>🗑️ 全部還原</button>
        <button class="btn sm success" id="stDetCommit" ${busy ? 'disabled' : ''}>${busy ? '⏳ 寫入中...' : `💾 確認寫入雲端 (${items.length})`}</button>
      </div>`;
    body.querySelector('#stDetClose')?.addEventListener('click', () => closeTopModal(false));
    body.querySelectorAll('.st-cancel-one').forEach((b) => b.addEventListener('click', () => {
      cancelStagedByKey(b.dataset.k, APP);
      toast('↩️ 已取消該筆暫存變更');
      renderBody();
    }));
    body.querySelector('#stDetRevert')?.addEventListener('click', () => {
      if (!confirm(`確定放棄全部 ${items.length} 筆未存變更並還原？`)) return;
      revertAllStaged(APP);
      toast('🗑️ 已還原全部暫存變更');
      closeTopModal(false);
    });
    body.querySelector('#stDetCommit')?.addEventListener('click', async () => {
      const r = await commitAllStaged(APP);
      if (r.ok) closeTopModal(false);
      else renderBody();
    });
  };
  renderBody();
  openModalWithHistory('editModal');
}

export function renderStageBar() {
  if (typeof document === 'undefined') return;
  if (!_barEl) {
    _barEl = document.getElementById('wp10StageBar');
    if (!_barEl) {
      _barEl = document.createElement('div');
      _barEl.id = 'wp10StageBar';
      _barEl.className = 'stage-bar';
      document.body.appendChild(_barEl);
    }
  }
  const sum = getStagedSummary();
  const busy = isCommittingStaged();
  if (!sum.total) {
    _barEl.classList.remove('open');
    _barEl.innerHTML = '';
    document.body.classList.remove('has-stage-bar');
    return;
  }
  document.body.classList.add('has-stage-bar');
  _barEl.classList.add('open');
  _barEl.innerHTML = `
    <div class="stage-bar-inner">
      <div class="stage-info">
        <strong style="color:var(--gold);font-size:13px">📝 待存 ${sum.total} 筆</strong>
        <div class="stage-chips">${sum.chips.map((c) => `<span class="stage-chip">${escHtml(c.text)}</span>`).join('')}</div>
      </div>
      <div class="stage-actions">
        <button class="btn sm" id="stBtnDetail" ${busy ? 'disabled' : ''}>🔍 明細</button>
        <button class="btn sm warn" id="stBtnUndo" ${busy ? 'disabled' : ''}>↩️ 復原</button>
        <button class="btn sm danger" id="stBtnRevert" ${busy ? 'disabled' : ''}>🗑️ 還原</button>
        <button class="btn sm success" id="stBtnCommit" ${busy ? 'disabled' : ''}>${busy ? '⏳ 寫入雲端中...' : `💾 確認更新 (${sum.total})`}</button>
      </div>
    </div>`;
  _barEl.querySelector('#stBtnDetail')?.addEventListener('click', openStageDetailModal);
  _barEl.querySelector('#stBtnUndo')?.addEventListener('click', () => {
    const r = undoLastStaged(APP);
    if (r.ok) toast(`↩️ 已復原：${r.label}`);
  });
  _barEl.querySelector('#stBtnRevert')?.addEventListener('click', () => {
    if (!confirm(`確定放棄全部 ${sum.total} 筆待存變更並還原至雲端原貌？`)) return;
    revertAllStaged(APP);
    toast(`🗑️ 已還原全部 ${sum.total} 筆暫存變更`);
  });
  _barEl.querySelector('#stBtnCommit')?.addEventListener('click', () => commitAllStaged(APP));
}

function initStageBar() {
  APP.clearStagedOnReload = () => clearStagedSilent(APP);
  onStageChange(() => renderStageBar());
  renderStageBar();
  initGuideHook();
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', (e) => {
      if (getStagedCount() > 0 || APP.scheduleDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }
}

if (typeof window !== 'undefined') {
  if (typeof document !== 'undefined' && document.readyState !== 'loading') initStageBar();
  else window.addEventListener('DOMContentLoaded', initStageBar);
}
