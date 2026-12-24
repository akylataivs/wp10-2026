/**
 * WP10 2026 V5.1 — 分頁 1：🧭 YYYY 年 PS5 年度行動指揮中心
 * 包含：始祖三洲雙配額條（G1 >=5 ＋ 在籍種馬 >=5）、年度史實魔王雷達 (bossRadar[yr])、
 *       3月5週 Edit 倒數＆購馬待辦（走單列 Upsert）、年末引退種馬搶救、鍋底錯峰退役與稀有毛色盤點
 */

import { APP, gasCall, toast, switchTab } from './api.js';
import { escHtml, getOutcrossSiresList, parseCoatInfo, renderCoatBadgesHtml } from './engine_graph.js';
import { calcFleetDashboardStats, calcPotBottomStaggeredRetire } from './engine_schedule.js';

export function renderCommander() {
  const pane = document.getElementById('pane-commander');
  if (!pane) return;
  const yr = APP.gameYear;
  const isBeforeApr = APP.editWindow === 'BEFORE_APR';
  const dash = calcFleetDashboardStats(APP);
  const pot = calcPotBottomStaggeredRetire(APP.activeHorses || [], APP.races || [], APP);

  // Edit 倒數與今年開賣購馬待辦
  const editTargets = (APP.ranch || []).filter((h) => {
    if (h.ranchStatus !== '待買清單') return false;
    const by = Number(h.birthYear) || 0;
    return isBeforeApr ? (by === yr || by === yr + 1) : (by === yr + 1);
  });
  const buyThisYear = (APP.ranch || []).filter((h) => {
    if (h.ranchStatus !== '待買清單') return false;
    const by = Number(h.birthYear) || 0;
    const reg = h.region || 'JP';
    return (reg === 'JP' && by === yr) || (reg !== 'JP' && (by === yr || by === yr - 1));
  });

  // 實機 Meta：bossRadar[yr] 年度史實魔王雷達 ＋ sireRetirements
  const bossEntry = (APP.meta && APP.meta.bossRadar) ? (APP.meta.bossRadar[String(yr)] || APP.meta.bossRadar[yr] || null) : null;
  let bossList = [];
  if (Array.isArray(bossEntry)) bossList = bossEntry;
  else if (bossEntry && typeof bossEntry === 'object') {
    Object.entries(bossEntry).forEach(([k, v]) => {
      if (Array.isArray(v)) v.forEach((x) => bossList.push(typeof x === 'string' ? { region: k, name: x } : Object.assign({ region: k }, x)));
    });
  }

  const retireAlerts = [];
  if (APP.meta && Array.isArray(APP.meta.sireRetirements)) {
    APP.meta.sireRetirements.forEach((it) => {
      const ry = Number(it.retireYear || it.year || 0);
      if (ry >= yr && ry <= yr + 3) retireAlerts.push(it);
    });
  }

  const rareRanch = (APP.ranch || []).filter((h) => !['舊檔封存', '已退役售出'].includes(h.ranchStatus) && parseCoatInfo(h.coat, APP).isRare);
  const outcross = getOutcrossSiresList(APP).filter((o) => !o.birthYear || (o.birthYear >= yr - 5 && o.birthYear <= yr + 10));

  const bar = (lbl, cur, tgt, unit) => {
    const pct = Math.min(100, Math.round((cur / Math.max(1, tgt)) * 100));
    const ok = cur >= tgt;
    return `<div class="prog-box">
      <div style="display:flex;justify-content:space-between;font-size:11.5px">
        <strong>${lbl}</strong>
        <span class="badge ${ok ? 'b-ok' : 'b-warn'}">${cur} / ${tgt} ${unit} ${ok ? '✅' : ''}</span>
      </div>
      <div class="prog-track"><div class="prog-fill ${ok ? 'done' : ''}" style="width:${pct}%"></div></div>
    </div>`;
  };

  pane.innerHTML = `
    <div class="card">
      <div class="card-hd">
        <div class="card-title">🧭 ${yr} 年 PS5 年度行動指揮中心 <span class="badge b-sp">${isBeforeApr ? '⏰ 3月5週前(可Edit今年生)' : '🔒 4月1週後(今年已鎖Edit)'}</span></div>
        <div class="ctl-row" style="margin:0">
          <button class="btn sm primary" id="cmdGoRanch">🧬 選妃引擎</button>
          <button class="btn sm" id="cmdGoEncyc">🔍 查馬百科</button>
          <button class="btn sm" id="cmdGoSched">🏆 52週排程</button>
        </div>
      </div>
      <div class="grid-4">
        <div class="prog-box"><div class="muted">牧場在籍/現役/幼駒</div><div style="font-size:19px;font-weight:800">${(APP.ranch||[]).filter((h)=>['在籍中','現役中','幼駒'].includes(h.ranchStatus)).length} <span class="muted" style="font-size:11px">匹</span></div></div>
        <div class="prog-box"><div class="muted">待買清單（今年窗口）</div><div style="font-size:19px;font-weight:800;color:var(--gold)">${(APP.ranch||[]).filter((h)=>h.ranchStatus==='待買清單').length} <span class="muted" style="font-size:11px">(${buyThisYear.length}匹今年)</span></div></div>
        <div class="prog-box"><div class="muted">現役艦隊 / 07覆蓋</div><div style="font-size:19px;font-weight:800;color:var(--accent)">${dash.activeCount}/19 <span class="muted" style="font-size:11px">(${dash.tplCoveragePct}%)</span></div></div>
        <div class="prog-box"><div class="muted">牧場先天稀有毛色</div><div style="font-size:19px;font-weight:800;color:var(--pink)">${rareRanch.length} <span class="muted" style="font-size:11px">匹</span></div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-hd">
        <div class="card-title">🌍 始祖系統條件③ 雙配額監控（三洲 G1 ≥ ${dash.targetG1} 勝 ＋ 三洲在籍種馬 ≥ ${dash.targetSires} 匹）</div>
        <span class="muted" style="font-size:11.5px">參數來源：08表 ANCESTOR_REGION_G1_TARGET / SIRE_TARGET</span>
      </div>
      <div class="grid-3" style="margin-bottom:7px">
        ${bar('🇯🇵 日本本季實排 G1', dash.regG1.JP, dash.targetG1, '勝')}
        ${bar('🇪🇺 歐洲本季實排 G1', dash.regG1.EU, dash.targetG1, '勝')}
        ${bar('🇺🇸 美國本季實排 G1', dash.regG1.US, dash.targetG1, '勝')}
      </div>
      <div class="grid-3">
        ${bar('🇯🇵 日本在籍種牡馬', dash.regSires.JP, dash.targetSires, '匹')}
        ${bar('🇪🇺 歐洲在籍種牡馬', dash.regSires.EU, dash.targetSires, '匹')}
        ${bar('🇺🇸 美國在籍種牡馬', dash.regSires.US, dash.targetSires, '匹')}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-hd">
          <div class="card-title">⏰ ${yr} 年 Edit 倒數＆年度購馬 (${buyThisYear.length} 匹)</div>
          <span class="badge b-warn">Edit窗口：${editTargets.length}匹</span>
        </div>
        ${buyThisYear.length === 0
          ? '<p class="muted">今年度無到期購馬，可至查馬百科挑選未來副系神母馬或白毛/尾花馬。</p>'
          : `<div class="tbl-wrap"><table><thead><tr><th>馬名 / 父</th><th>生年</th><th>區</th><th>仔出/毛色</th><th>操作</th></tr></thead><tbody>
              ${buyThisYear.map((h) => `<tr>
                <td><strong>${escHtml(h.nameJp)}</strong><div class="muted" style="font-size:11px">${escHtml(h.sireRaw||'')}</div></td>
                <td>${h.birthYear}(${h.sex})</td>
                <td><span class="badge b-sp">${escHtml(h.region||'JP')}</span></td>
                <td>仔:${h.subOutput||'?'} ${renderCoatBadgesHtml(h.coat, true, APP)}</td>
                <td><button class="btn sm success cmd-bought" data-name="${escHtml(h.nameJp)}" data-yr="${h.birthYear}">✅購入轉幼駒</button></td>
              </tr>`).join('')}
            </tbody></table></div>`
        }
      </div>

      <div class="card">
        <div class="card-hd"><div class="card-title">🔥 ${yr} 年史實魔王避雷雷達＆引退搶救</div></div>
        <div style="margin-bottom:8px">
          <strong style="font-size:12px;color:var(--red)">🔥 ${yr} 年史實魔王 (Meta.bossRadar[${yr}])：</strong>
          ${bossList.length === 0
            ? '<div class="muted" style="font-size:11.5px;margin-top:3px">此年份無魔王紀錄（或尚未上傳 WP10_2026_Meta_V44.json）。</div>'
            : `<div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:4px">${bossList.slice(0, 18).map((b) => `<span class="badge b-st">${escHtml(b.region ? '[' + b.region + '] ' : '')}${escHtml(b.nameJp || b.name || b)}</span>`).join('')}</div>`
          }
        </div>
        <div style="margin-bottom:8px">
          <strong style="font-size:12px;color:var(--gold)">📢 3 年內名種馬引退預警 (${yr}~${yr + 3})：</strong>
          ${retireAlerts.length === 0
            ? '<div class="muted" style="font-size:11.5px;margin-top:3px">近 3 年無重點引退種馬。</div>'
            : `<div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:4px">${retireAlerts.slice(0, 12).map((r) => `<span class="badge b-warn">${r.retireYear || r.year}退 ${escHtml(r.nameJp || r.name || '')}</span>`).join('')}</div>`
          }
        </div>
        <div>
          <strong style="font-size:12px;color:var(--green)">💎 鍋底神母馬錯峰退役建議（已贏＋本季實排 G1）：</strong>
          ${pot.soleRetire
            ? `<div style="margin-top:4px;font-size:12px">
                <span class="badge b-ok">👑 推薦今年唯一退役搶雙因子：${escHtml(pot.soleRetire.horse.nameJp)} (累計 ${pot.soleRetire.totalEffG1} 勝)</span>
                ${pot.deferList.length ? `<div class="muted" style="margin-top:3px">⏳ 建議延退避讓：${pot.deferList.map((d) => `${escHtml(d.horse.nameJp)}(${d.totalEffG1}勝)`).join('、')}</div>` : ''}
              </div>`
            : '<div class="muted" style="font-size:11.5px;margin-top:3px">目前現役尚無累計達標之待退母馬。</div>'
          }
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-hd"><div class="card-title">🌟 未來異質種馬／副系佈局（08表）</div></div>
        <div style="display:flex;flex-wrap:wrap;gap:5px">${outcross.map((o) => `<span class="badge ${o.trait==='SP'?'b-sp':'b-warn'}">${escHtml(o.name)} (${o.birthYear||'?'}/${o.trait}/${o.region})</span>`).join('') || '<span class="muted">無</span>'}</div>
      </div>
      <div class="card">
        <div class="card-hd"><div class="card-title">🌈 牧場先天稀有毛色（競馬熱潮戰力）</div></div>
        ${rareRanch.length === 0
          ? '<p class="muted">尚無已標記稀有毛色馬匹（請至管理頁執行 V5.1 一鍵補全）。</p>'
          : `<div style="display:flex;flex-wrap:wrap;gap:5px">${rareRanch.map((h) => `<span class="badge" style="background:var(--panel-2);border:1px solid var(--border)"><strong>${escHtml(h.nameJp)}</strong>(${h.ranchStatus}) ${renderCoatBadgesHtml(h.coat, false, APP)}</span>`).join('')}</div>`
        }
      </div>
    </div>
  `;

  pane.querySelector('#cmdGoRanch')?.addEventListener('click', () => switchTab('ranch'));
  pane.querySelector('#cmdGoEncyc')?.addEventListener('click', () => switchTab('encyclopedia'));
  pane.querySelector('#cmdGoSched')?.addEventListener('click', () => switchTab('schedule'));

  pane.querySelectorAll('.cmd-bought').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nm = btn.dataset.name, by = Number(btn.dataset.yr);
      const t = APP.ranch.find((h) => h.nameJp === nm && Number(h.birthYear) === by);
      if (!t) return;
      const updated = Object.assign({}, t, { ranchStatus: '幼駒' });
      try {
        const r = await gasCall('upsertRanchHorse', { horse: updated, originalKey: { nameJp: nm, birthYear: by } });
        if (r.ranch) APP.ranch = r.ranch;
        APP.emit('ranch');
        toast(`✅ ${nm} 已透過單列 Upsert 轉為「幼駒」並同步 01 表`);
      } catch (err) { toast('❌ ' + err.message); }
    });
  });
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'time', 'ranch', 'active', 'tab:commander'].includes(reason)) renderCommander();
});
