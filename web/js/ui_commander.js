/**
 * WP10 2026 V5.0 PWA — 分頁 1：YYYY 年 PS5 年度行動指揮中心（創意①）
 * 集中呈現：3月5週 Edit 倒數卡、年度購馬清單、年末引退搶救雷達、
 *           鍋底錯峰退役建議、始祖三洲 G1 (5/5/5) 配額條、稀有毛色熱潮盤點
 */

import { APP, gasCall, toast, switchTab } from './api.js';
import { escHtml, getSchedParam, getOutcrossSiresList, parseCoatInfo, renderCoatBadgesHtml } from './engine.js';

function calcTriRegionG1Stats() {
  const target = Number(getSchedParam('ANCESTOR_REGION_G1_TARGET', 5)) || 5;
  const raceMap = new Map((APP.races || []).map((r) => [r.name, r]));
  const counts = { JP: 0, EU: 0, US: 0 };

  (APP.activeHorses || []).forEach((h) => {
    if (String(h.role || '').includes('已退役')) return;
    (h.schedule || []).forEach((item) => {
      const rName = typeof item === 'string' ? item : item.name;
      const r = raceMap.get(rName);
      if (r && (r.grade === 'G1' || r.grade === 'Jpn1')) {
        if (r.region === 'JP') counts.JP++;
        else if (r.region === 'EU') counts.EU++;
        else if (r.region === 'US') counts.US++;
      }
    });
  });
  return { target, counts };
}

export function renderCommander() {
  const pane = document.getElementById('pane-commander');
  if (!pane) return;
  const yr = APP.gameYear;
  const isBeforeApr = APP.editWindow === 'BEFORE_APR';

  // 1. 3月5週 Edit 倒數卡（待買清單中今年/明年出生、且非自家架空）
  const editTargets = (APP.ranch || []).filter((h) => {
    if (h.ranchStatus !== '待買清單') return false;
    const by = Number(h.birthYear) || 0;
    return isBeforeApr ? (by === yr || by === yr + 1) : (by === yr + 1);
  });

  // 2. 今年度購馬窗口（0歲 JP/國內 or 海外 1 歲）
  const buyThisYear = (APP.ranch || []).filter((h) => {
    if (h.ranchStatus !== '待買清單') return false;
    const by = Number(h.birthYear) || 0;
    const reg = h.region || 'JP';
    return (reg === 'JP' && by === yr) || (reg !== 'JP' && (by === yr || by === yr - 1));
  });

  // 3. 年末引退種馬搶救雷達（從 Meta.sireRetirements 抓 yr ~ yr+3）
  const retireAlerts = [];
  if (APP.meta && Array.isArray(APP.meta.sireRetirements)) {
    APP.meta.sireRetirements.forEach((it) => {
      const ry = Number(it.retireYear || it.year || 0);
      if (ry >= yr && ry <= yr + 3) retireAlerts.push(it);
    });
  }

  // 4. 錯峰退役評估（現役 3~4 歲達 G1 >= 6 勝者）
  const minG1 = Number(getSchedParam('RETIRE_3YO_MIN_G1', 6)) || 6;
  const retireCands = (APP.activeHorses || []).filter((h) => {
    if (String(h.role || '').includes('已退役')) return false;
    return (Number(h.age) >= 3 && Number(h.g1Wins || 0) >= minG1);
  }).sort((a, b) => (b.g1Wins || 0) - (a.g1Wins || 0));

  // 5. 始祖三洲配額條
  const tri = calcTriRegionG1Stats();

  // 6. 牧場稀有毛色戰力盤點
  const rareRanch = (APP.ranch || []).filter((h) => h.ranchStatus !== '舊檔封存' && h.ranchStatus !== '已退役售出' && parseCoatInfo(h.coat).isRare);

  // 7. 未來異質種馬雷達
  const outcross = getOutcrossSiresList();
  const nearOutcross = outcross.filter((o) => !o.birthYear || (o.birthYear >= yr - 5 && o.birthYear <= yr + 8));

  const barHtml = (reg, label) => {
    const c = tri.counts[reg] || 0;
    const pct = Math.min(100, Math.round((c / tri.target) * 100));
    const done = c >= tri.target;
    return `<div class="prog-box">
      <div style="display:flex;justify-content:space-between;font-size:12px">
        <strong>${label}</strong>
        <span class="${done ? 'badge b-ok' : 'badge b-warn'}">${c} / ${tri.target} G1 ${done ? '✅達標' : ''}</span>
      </div>
      <div class="prog-track"><div class="prog-fill ${done ? 'done' : ''}" style="width:${pct}%"></div></div>
    </div>`;
  };

  pane.innerHTML = `
    <div class="card">
      <div class="card-hd">
        <div class="card-title">🧭 ${yr} 年 PS5 年度行動指揮中心 <span class="badge b-sp">${isBeforeApr ? '⏰ 3月5週前（含今年生可Edit）' : '🔒 4月1週後（今年生已鎖Edit）'}</span></div>
        <div class="ctl-row" style="margin:0">
          <button class="btn sm primary" id="cmdSyncActive">🔄 依 ${yr} 年同步現役</button>
          <button class="btn sm" id="cmdGoEncyc">🔍 查馬百科</button>
          <button class="btn sm" id="cmdGoSched">🏆 排程艦隊</button>
        </div>
      </div>
      <div class="grid-4">
        <div class="prog-box"><div class="muted">牧場在籍／現役／幼駒</div><div style="font-size:20px;font-weight:800">${(APP.ranch || []).filter((h) => ['在籍中','現役中','幼駒'].includes(h.ranchStatus)).length} <span class="muted" style="font-size:12px">匹</span></div></div>
        <div class="prog-box"><div class="muted">待買清單／異質規劃</div><div style="font-size:20px;font-weight:800;color:var(--gold)">${(APP.ranch || []).filter((h) => h.ranchStatus === '待買清單').length} <span class="muted" style="font-size:12px">匹</span></div></div>
        <div class="prog-box"><div class="muted">現役艦隊（未退役）</div><div style="font-size:20px;font-weight:800;color:var(--accent)">${(APP.activeHorses || []).filter((h) => !String(h.role||'').includes('已退役')).length} <span class="muted" style="font-size:12px">/ 19 槽</span></div></div>
        <div class="prog-box"><div class="muted">牧場先天稀有毛色</div><div style="font-size:20px;font-weight:800;color:var(--pink)">${rareRanch.length} <span class="muted" style="font-size:12px">匹</span></div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-hd">
        <div class="card-title">🌍 始祖系統三洲 G1 配額條（本季已排定 G1 覆蓋數）</div>
        <span class="muted" style="font-size:12px">目標：JP / EU / US 各 ≥ ${tri.target} 勝（來源：08 表 ANCESTOR_REGION_G1_TARGET）</span>
      </div>
      <div class="grid-3">
        ${barHtml('JP', '🇯🇵 日本 (JP)')}
        ${barHtml('EU', '🇪🇺 歐洲 (EU)')}
        ${barHtml('US', '🇺🇸 美國 (US)')}
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-hd">
          <div class="card-title">⏰ ${yr} 年 Edit 倒數＆購馬待辦 (${buyThisYear.length} 匹)</div>
          <span class="badge b-warn">Edit 窗口：${editTargets.length} 匹</span>
        </div>
        ${buyThisYear.length === 0
          ? '<p class="muted">今年度無待買清單到期馬匹，可至「🔍 查馬百科」探索未來副系母馬或白毛／尾花神馬。</p>'
          : `<div class="tbl-wrap"><table><thead><tr><th>馬名</th><th>生年</th><th>區域</th><th>仔出/毛色</th><th>操作</th></tr></thead><tbody>
              ${buyThisYear.map((h) => `<tr>
                <td><strong>${escHtml(h.nameJp)}</strong><div class="muted" style="font-size:11px">${escHtml(h.sireRaw || '')}</div></td>
                <td>${h.birthYear} (${h.sex})</td>
                <td><span class="badge b-sp">${escHtml(h.region || 'JP')}</span></td>
                <td>仔:${h.subOutput || '?'} ${renderCoatBadgesHtml(h.coat, true)}</td>
                <td><button class="btn sm success cmd-bought" data-name="${escHtml(h.nameJp)}" data-yr="${h.birthYear}">✅ 已購入轉幼駒</button></td>
              </tr>`).join('')}
            </tbody></table></div>`
        }
      </div>

      <div class="card">
        <div class="card-hd">
          <div class="card-title">🚨 年末引退搶救＆鍋底錯峰退役建議</div>
        </div>
        <div style="margin-bottom:10px">
          <strong style="font-size:12.5px;color:var(--gold)">📢 3 年內史實名種馬引退預警 (${yr}~${yr + 3})：</strong>
          ${retireAlerts.length === 0
            ? '<div class="muted" style="font-size:12px;margin-top:4px">目前 Meta 雷達無 3 年內引退事件（或尚未載入 Meta_V44.json）。</div>'
            : `<div style="margin-top:4px;display:flex;flex-wrap:wrap;gap:6px">${retireAlerts.slice(0, 12).map((r) => `<span class="badge b-warn">${r.retireYear || r.year}退 ${escHtml(r.nameJp || r.name || '')}</span>`).join('')}</div>`
          }
        </div>
        <div>
          <strong style="font-size:12.5px;color:var(--green)">🎓 年底達標退役候選（G1 ≥ ${minG1} 勝，母馬建議錯峰 1 匹/年搶唯一雙因子）：</strong>
          ${retireCands.length === 0
            ? '<div class="muted" style="font-size:12px;margin-top:4px">目前現役尚無已標記 G1 ≥ ' + minG1 + ' 勝之馬匹。</div>'
            : `<ul style="margin:6px 0 0 18px;padding:0;font-size:12.5px">${retireCands.slice(0, 6).map((h) => `<li><strong>${escHtml(h.nameJp)}</strong> (${h.age}歲${h.sex}・${escHtml(h.growth)}) — G1 ${h.g1Wins} 勝｜${escHtml(h.role)}</li>`).join('')}</ul>`
          }
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-hd"><div class="card-title">🌟 未來異質種馬／副系佈局雷達（來源：08 表）</div></div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          ${nearOutcross.map((o) => `<span class="badge ${o.trait === 'SP' ? 'b-sp' : 'b-warn'}">${escHtml(o.name)} (${o.birthYear || '?'} / ${o.trait} / ${o.region})</span>`).join('') || '<span class="muted">08 表尚未設定 FUTURE_OUTCROSS_SIRES</span>'}
        </div>
      </div>
      <div class="card">
        <div class="card-hd"><div class="card-title">🌈 牧場先天稀有毛色戰力（競馬熱潮主力）</div></div>
        ${rareRanch.length === 0
          ? '<p class="muted">目前牧場僅標記 0 匹稀有毛色（可至「⚙️ 設定」按「V5.0 一鍵修補與主庫補全」自動補全 41 欄 AO 毛色）。</p>'
          : `<div style="display:flex;flex-wrap:wrap;gap:6px">${rareRanch.map((h) => `<span class="race-pill"><strong>${escHtml(h.nameJp)}</strong> (${h.ranchStatus}) ${renderCoatBadgesHtml(h.coat)}</span>`).join('')}</div>`
        }
      </div>
    </div>
  `;

  pane.querySelector('#cmdGoEncyc')?.addEventListener('click', () => switchTab('encyclopedia'));
  pane.querySelector('#cmdGoSched')?.addEventListener('click', () => switchTab('schedule'));
  pane.querySelector('#cmdSyncActive')?.addEventListener('click', async () => {
    try {
      toast('🔄 正在依 ' + yr + ' 年同步 01 → 05...');
      const r = await gasCall('syncActiveByYear', { gameYear: yr });
      if (r.activeHorses) APP.activeHorses = r.activeHorses;
      APP.emit('active');
      toast(r.msg || '✅ 同步完成');
    } catch (err) { toast('❌ ' + err.message); }
  });

  pane.querySelectorAll('.cmd-bought').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nm = btn.dataset.name, by = Number(btn.dataset.yr);
      const target = APP.ranch.find((h) => h.nameJp === nm && Number(h.birthYear) === by);
      if (!target) return;
      target.ranchStatus = '幼駒';
      try {
        await gasCall('saveRanch', { ranchList: APP.ranch });
        APP.emit('ranch');
        toast(`✅ ${nm} 已轉入「幼駒」並回寫 01 表`);
      } catch (err) { toast('❌ 寫入失敗：' + err.message); }
    });
  });
}

APP.onChange((reason) => {
  if (reason === 'all' || reason === 'bootstrap' || reason === 'time' || reason === 'ranch' || reason === 'active' || reason === 'tab:commander') {
    renderCommander();
  }
});
