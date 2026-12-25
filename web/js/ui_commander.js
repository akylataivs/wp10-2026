/**
 * WP10 2026 V5.2 — 分頁 1：🧭 YYYY 年 PS5 年度行動指揮中心
 * 包含：始祖三洲雙配額條、#3 3月5週Edit施工檢核單、#9 歷史防線雷達、
 * 雙時間軸今年開賣購馬（買入可Edit自動79全S+）、魔王雷達、鍋底錯峰與稀有毛色盤點
 */

import { APP, gasCall, toast, switchTab } from './api.js';
import {
  escHtml, getOutcrossSiresList, parseCoatInfo, renderCoatBadgesHtml,
  classifyMasterSource, formatHorseNameHtml, formatHorseName, renderUmaBadgeHtml,
  calcBroodmareCapacityForecast, getHistoricalAlertsForYear, buildGraphIndex, invalidateGraph
} from './engine_graph.js';
import { calcFleetDashboardStats, calcPotBottomStaggeredRetire } from './engine_schedule.js';

function getEditCheckMap(yr) {
  try { return JSON.parse(localStorage.getItem(`wp10_edit_chk_${yr}`) || '{}'); } catch { return {}; }
}
function setEditCheck(yr, key, val) {
  const m = getEditCheckMap(yr);
  m[key] = Boolean(val);
  try { localStorage.setItem(`wp10_edit_chk_${yr}`, JSON.stringify(m)); } catch {}
}

export function renderCommander() {
  const pane = document.getElementById('pane-commander');
  if (!pane) return;
  const yr = APP.gameYear;
  const isBeforeApr = APP.editWindow === 'BEFORE_APR';
  const dash = calcFleetDashboardStats(APP);
  const cap = calcBroodmareCapacityForecast(APP);
  const pot = calcPotBottomStaggeredRetire(APP.activeHorses || [], APP.races || [], APP);
  const histAlerts = getHistoricalAlertsForYear(yr);
  const g = buildGraphIndex(APP);
  const editChk = getEditCheckMap(yr);

  const editTargets = (APP.ranch || []).filter((h) => {
    if (h.ranchStatus !== '待買清單') return false;
    const by = Number(h.birthYear) || 0;
    return isBeforeApr ? (by === yr || by === yr + 1) : (by === yr + 1);
  });

  const buyThisYear = (APP.ranch || []).filter((h) => {
    if (h.ranchStatus !== '待買清單') return false;
    const by = Number(h.birthYear) || 0;
    const reg = h.region || 'JP';
    const mHit = g.lookupHorse(h.nameJp, by);
    const src = classifyMasterSource(mHit || h);
    if (src.isBroodmareOnly) return src.directBuyYear === yr;
    return (reg === 'JP' && by === yr) || (reg !== 'JP' && (by === yr || by === yr - 1));
  });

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
        <span class="badge ${ok ? 'b-ok' : 'b-warn'}">${cur} / ${tgt} ${unit}</span>
      </div>
      <div class="prog-track"><div class="prog-fill ${ok ? 'done' : ''}" style="width:${pct}%"></div></div>
    </div>`;
  };

  pane.innerHTML = `
    <div class="card">
      <div class="card-hd">
        <div class="card-title">🧭 ${yr} 年 PS5 年度指揮中心 <span class="badge b-sp">${isBeforeApr ? '⏰ 3月5週前(可Edit今年生)' : '🔒 4月1週後(僅明年起)'}</span></div>
        <div class="ctl-row" style="margin:0">
          <button class="btn sm primary" id="cmdGoMyRanch">🏡 我的牧場</button>
          <button class="btn sm" id="cmdGoRanch">🧬 選妃</button>
          <button class="btn sm" id="cmdGoEncyc">🔍 百科</button>
          <button class="btn sm" id="cmdGoSched">🏆 排程</button>
        </div>
      </div>
      <div class="grid-4">
        <div class="prog-box"><div class="muted">牧場在籍/現役/幼駒</div><div style="font-size:18px;font-weight:800">${(APP.ranch||[]).filter((h)=>['在籍中','現役中','幼駒'].includes(h.ranchStatus)).length} <span class="muted" style="font-size:11px">匹</span></div></div>
        <div class="prog-box"><div class="muted">繁殖母馬 (三洲上限55)</div><div style="font-size:18px;font-weight:800;color:${cap.totalUsed>=50?'var(--orange)':'var(--green)'}">${cap.totalUsed}/55 <span class="muted" style="font-size:10.5px">(J${cap.used.JP}/U${cap.used.US}/E${cap.used.EU})</span></div></div>
        <div class="prog-box"><div class="muted">現役艦隊 / 07覆蓋</div><div style="font-size:18px;font-weight:800;color:var(--accent)">${dash.activeCount}/19 <span class="muted" style="font-size:11px">(${dash.tplCoveragePct}%)</span></div></div>
        <div class="prog-box"><div class="muted">先天稀有毛色戰力</div><div style="font-size:18px;font-weight:800;color:var(--pink)">${rareRanch.length} <span class="muted" style="font-size:11px">匹</span></div></div>
      </div>
    </div>

    ${histAlerts.length ? `<div class="card warn-banner">
      <div class="card-hd" style="margin-bottom:5px"><div class="card-title">🚨 1968–2015 關鍵歷史防線雷達</div></div>
      ${histAlerts.map((a) => `<div style="margin-bottom:4px;font-size:12px">
        <span class="badge ${a.sev==='danger'?'b-danger':a.sev==='ok'?'b-ok':'b-warn'}">${a.year}年 (${a.delta===0?'今年!':a.delta>0?`${a.delta}年後`:'去年'})</span>
        <strong>${escHtml(a.title)}</strong> <span class="muted">— ${escHtml(a.desc)}</span>
      </div>`).join('')}
    </div>` : ''}

    <div class="card">
      <div class="card-hd"><div class="card-title">🌍 始祖條件③ 雙配額監控（三洲 G1 ≥ ${dash.targetG1} ＋ 在籍種馬 ≥ ${dash.targetSires}）</div></div>
      <div class="grid-3" style="margin-bottom:6px">
        ${bar('🇯🇵 JP 實排 G1', dash.regG1.JP, dash.targetG1, '勝')}
        ${bar('🇪🇺 EU 實排 G1', dash.regG1.EU, dash.targetG1, '勝')}
        ${bar('🇺🇸 US 實排 G1', dash.regG1.US, dash.targetG1, '勝')}
      </div>
      <div class="grid-3">
        ${bar('🇯🇵 JP 在籍種馬', dash.regSires.JP, dash.targetSires, '匹')}
        ${bar('🇪🇺 EU 在籍種馬', dash.regSires.EU, dash.targetSires, '匹')}
        ${bar('🇺🇸 US 在籍種馬', dash.regSires.US, dash.targetSires, '匹')}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-hd"><div class="card-title">⏰ ${yr} 年 Edit 施工檢核單（3月5週截止・${editTargets.length} 匹）</div></div>
        ${editTargets.length === 0
          ? '<p class="muted" style="margin:0">目前待買清單無本輪截止 Edit 目標。</p>'
          : editTargets.map((h) => {
              const k = `${h.nameJp}_${h.birthYear}`;
              const done = Boolean(editChk[k]);
              const isBrood = String(h.editLocation || '').includes('繁殖');
              return `<label style="display:flex;align-items:flex-start;gap:7px;padding:6px;border:1px solid var(--border);border-radius:8px;margin-bottom:5px;opacity:${done?0.55:1};cursor:pointer">
                <input type="checkbox" class="cmd-echk" data-k="${escHtml(k)}" ${done?'checked':''} style="width:auto;margin-top:3px">
                <div style="flex:1">
                  <div><strong>${formatHorseNameHtml(h, { owned: false, withTts: true }, APP)}</strong> ${renderUmaBadgeHtml(h)}</div>
                  <div class="muted" style="font-size:11px">${h.birthYear}年${h.sex}｜<span class="badge b-sp">${h.region||'JP'}</span> <span class="badge ${isBrood?'b-warn':'b-ok'}">${isBrood?'繁殖牝馬Edit':'競走馬Edit→79/全S+/鍋底'}</span> ${renderCoatBadgesHtml(h.coat, false, APP)}</div>
                </div>
              </label>`;
            }).join('')
        }
      </div>

      <div class="card">
        <div class="card-hd">
          <div class="card-title">🛒 ${yr} 年到期購馬／直購 (${buyThisYear.length} 匹)</div>
          <span class="muted" style="font-size:11px">可Edit窗口買入自動帶 SP 79・全S+</span>
        </div>
        ${buyThisYear.length === 0
          ? '<p class="muted" style="margin:0">今年度無到期購馬，可至百科挑選未來副系母馬或稀有毛色。</p>'
          : buyThisYear.map((h) => {
              const mHit = g.lookupHorse(h.nameJp, h.birthYear);
              const src = classifyMasterSource(mHit || h);
              return `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px;border:1px solid var(--border);border-radius:8px;margin-bottom:5px">
                <div>
                  <strong>${formatHorseNameHtml(h, { owned: false, withTts: true }, APP)}</strong>
                  <div class="muted" style="font-size:11px">${h.birthYear}年${h.sex}｜${h.region||'JP'}｜仔:${h.subOutput||'?'} ${src.isBroodmareOnly?'🔒純繁殖':'🏇競賽馬'} ${renderCoatBadgesHtml(h.coat, false, APP)}</div>
                </div>
                <button class="btn sm success cmd-bought" data-name="${escHtml(h.nameJp)}" data-yr="${h.birthYear}" data-brood="${src.isBroodmareOnly?'1':'0'}">✅購入</button>
              </div>`;
            }).join('')
        }
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-hd"><div class="card-title">🔥 ${yr} 年史實魔王＆3年內引退搶救</div></div>
        <div style="margin-bottom:7px">
          <strong style="font-size:12px;color:var(--red)">🔥 史實魔王：</strong>
          ${bossList.length === 0 ? '<span class="muted" style="font-size:11.5px">無紀錄</span>'
            : `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">${bossList.slice(0, 16).map((b) => {
                const disp = formatHorseName(b.nameJp || b.name || b, { owned: false }, APP).primary;
                return `<span class="badge b-st">${escHtml(b.region ? '[' + b.region + '] ' : '')}${escHtml(disp)}</span>`;
              }).join('')}</div>`}
        </div>
        <div style="margin-bottom:7px">
          <strong style="font-size:12px;color:var(--gold)">📢 3年內引退名種馬 (${yr}~${yr + 3})：</strong>
          ${retireAlerts.length === 0 ? '<span class="muted" style="font-size:11.5px">無重點引退</span>'
            : `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">${retireAlerts.slice(0, 12).map((r) => {
                const disp = formatHorseName(r.nameJp || r.name || '', { owned: false }, APP).primary;
                return `<span class="badge b-warn">${r.retireYear || r.year}退 ${escHtml(disp)}</span>`;
              }).join('')}</div>`}
        </div>
        <div>
          <strong style="font-size:12px;color:var(--green)">💎 鍋底錯峰退役（唯一雙因子席次）：</strong>
          ${pot.soleRetire
            ? `<div style="margin-top:4px;font-size:12px"><span class="badge b-ok">👑 推薦今年唯一退役：${escHtml(pot.soleRetire.horse.nameJp)} (${pot.soleRetire.totalEffG1}勝)</span>${pot.deferList.length ? `<div class="muted" style="margin-top:2px">⏳ 延退避讓：${pot.deferList.map((d)=>`${escHtml(d.horse.nameJp)}(${d.totalEffG1}勝)`).join('、')}</div>` : ''}</div>`
            : '<span class="muted" style="font-size:11.5px">目前尚無達標待退母馬</span>'}
        </div>
      </div>

      <div class="card">
        <div class="card-hd"><div class="card-title">🌟 未來異質副系 (08表)＆🌈 牧場稀有毛色</div></div>
        <div style="margin-bottom:8px;display:flex;flex-wrap:wrap;gap:5px">
          ${outcross.map((o) => {
            const disp = formatHorseName(o.name, { owned: false }, APP).primary;
            return `<span class="badge ${o.trait==='SP'?'b-sp':'b-warn'}">${escHtml(disp)} (${o.birthYear||'?'}/${o.trait}/${o.region})</span>`;
          }).join('') || '<span class="muted">無</span>'}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:5px">
          ${rareRanch.map((h) => `<span class="badge" style="background:var(--panel-2);border:1px solid var(--border)"><strong>${escHtml(h.nameJp)}</strong>(${h.ranchStatus}) ${renderCoatBadgesHtml(h.coat, false, APP)}</span>`).join('') || '<span class="muted">尚無已標記稀有毛色馬匹</span>'}
        </div>
      </div>
    </div>
  `;

  pane.querySelector('#cmdGoMyRanch')?.addEventListener('click', () => switchTab('myranch'));
  pane.querySelector('#cmdGoRanch')?.addEventListener('click', () => switchTab('ranch'));
  pane.querySelector('#cmdGoEncyc')?.addEventListener('click', () => switchTab('encyclopedia'));
  pane.querySelector('#cmdGoSched')?.addEventListener('click', () => switchTab('schedule'));
  pane.querySelectorAll('.cmd-echk').forEach((el) => el.addEventListener('change', () => { setEditCheck(yr, el.dataset.k, el.checked); renderCommander(); }));

  pane.querySelectorAll('.cmd-bought').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nm = btn.dataset.name, by = Number(btn.dataset.yr), isBrood = btn.dataset.brood === '1';
      const t = APP.ranch.find((h) => h.nameJp === nm && Number(h.birthYear) === by);
      if (!t) return;
      const minEditY = APP.editWindow === 'BEFORE_APR' ? yr : yr + 1;
      const canEdit = by >= minEditY || String(t.editLocation || '').includes('Edit');
      const patch = { ranchStatus: isBrood ? '在籍中' : '幼駒' };
      if (canEdit && !isBrood) Object.assign(patch, { spGrade: '79', shunpatsu: 'S+', konjo: 'S+', junan: 'S+', seishin: 'S+', kashikosa: 'S+', power: 'S+', kenko: 'S+' });
      try {
        const r = await gasCall('upsertRanchHorse', { horse: Object.assign({}, t, patch), originalKey: { nameJp: nm, birthYear: by } });
        if (r.ranch) APP.ranch = r.ranch;
        invalidateGraph(); APP.emit('ranch');
        toast(`✅ 已購入 ${nm} → ${patch.ranchStatus}${patch.spGrade==='79'?'（自動帶入 SP 79・全S+）':''}`);
      } catch (err) { toast('❌ ' + err.message); }
    });
  });
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'time', 'ranch', 'active', 'lang', 'tab:commander'].includes(reason)) renderCommander();
});
