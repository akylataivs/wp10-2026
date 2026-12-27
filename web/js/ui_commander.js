/**
 * WP10 2026 V5.5-C — 分頁 1：🧭 YYYY 年 PS5 年度行動指揮中心
 * V5.5-C 升級：
 * 1. 改為「年度行動紅字摘要卡」（🔥本輪最後Edit / 🛒今年到期購馬 / 🔔滿2歲待入廄 / ⏳≥20歲高齡母馬），點擊直跳我的牧場對應子分頁
 * 2. 與我的牧場共用 classifyPurchaseWindow 與 calcBroodmareRetireCountdown 口徑 100% 一致
 * 3. 完整保留三洲始祖條件③雙配額、史實魔王點查百科、3年內引退種馬雙段預判與鍋底錯峰退役
 */

import { APP, gasCall, toast, switchTab } from './api.js';
import {
  escHtml, normKey, getOutcrossSiresList, parseCoatInfo, renderCoatBadgesHtml,
  formatHorseNameHtml, formatHorseName, calcBroodmareCapacityForecast,
  getHistoricalAlertsForYear, buildGraphIndex, invalidateGraph,
  parseBossRadarEntries, buildMasterHexPayload, predictEstablishTrait
} from './engine_graph.js';
import { calcFleetDashboardStats, calcPotBottomStaggeredRetire } from './engine_schedule.js';
import {
  classifyPurchaseWindow, calcBroodmareRetireCountdown, calcRelativeAge
} from './engine_filter_sort.js';

export function renderCommander() {
  const pane = document.getElementById('pane-commander');
  if (!pane) return;
  const yr = Number(APP.gameYear) || 1972;
  const isBeforeApr = APP.editWindow === 'BEFORE_APR';
  const dash = calcFleetDashboardStats(APP);
  const cap = calcBroodmareCapacityForecast(APP);
  const pot = calcPotBottomStaggeredRetire(APP.activeHorses || [], APP.races || [], APP);
  const histAlerts = getHistoricalAlertsForYear(yr);
  const g = buildGraphIndex(APP);
  const outAll = getOutcrossSiresList(APP);
  const outKeySet = new Set(outAll.map((o) => normKey(o.name)));

  const ranch = APP.ranch || [];
  const wishPool = ranch.filter((h) => ['待買清單', '🌟未來副系種馬'].includes(h.ranchStatus));
  const wishEnriched = wishPool.map((h) => {
    const mHit = g.lookupMasterExact(h);
    return { h, mHit, pw: classifyPurchaseWindow(mHit || h, yr, APP.editWindow) };
  });
  const editTargets = wishEnriched.filter((x) => x.pw.urgency === 'EDIT_NOW');
  const buyThisYear = wishEnriched.filter((x) => x.pw.buyNow);
  const due2yoFoals = ranch.filter((h) => h.ranchStatus === '幼駒' && (calcRelativeAge(h.birthYear, yr) ?? 0) >= 2);
  const agedMares = ranch.filter((h) => h.sex === '牝' && h.ranchStatus === '在籍中' && calcBroodmareRetireCountdown(h, yr, g.lookupMasterExact(h)).level === 'danger');

  const bossList = parseBossRadarEntries(APP.meta, yr);
  const retireAlerts = [];
  if (APP.meta && Array.isArray(APP.meta.sireRetirements)) {
    APP.meta.sireRetirements.forEach((it) => {
      const ry = Number(it.retireYear || it.year || 0);
      if (ry >= yr && ry <= yr + 3) {
        const nm = it.nameJp || it.name || '';
        const isOut = outKeySet.has(normKey(nm));
        const hasTrait = Boolean(String(it.establishTrait || '').trim());
        const pri = (isOut ? 30 : 0) + (hasTrait ? 15 : 0) + (String(it.establishTrait || '').includes('SP') ? 5 : 0) - (ry - yr);
        retireAlerts.push(Object.assign({ _pri: pri, _isOut: isOut }, it));
      }
    });
    retireAlerts.sort((a, b) => b._pri - a._pri || Number(a.retireYear || 0) - Number(b.retireYear || 0));
  }

  const rareRanch = ranch.filter((h) => !['舊檔封存', '已退役售出'].includes(h.ranchStatus) && parseCoatInfo(h.coat, APP, h).isRare);
  const outcross = outAll.filter((o) => !o.birthYear || (o.birthYear >= yr - 5 && o.birthYear <= yr + 10));

  const bar = (lbl, cur, tgt, unit, extraSub = '') => {
    const pct = Math.min(100, Math.round((cur / Math.max(1, tgt)) * 100));
    const ok = cur >= tgt;
    return `<div class="prog-box">
      <div style="display:flex;justify-content:space-between;font-size:11.5px;gap:4px"><strong>${lbl}</strong><span class="badge ${ok ? 'b-ok' : 'b-warn'}">${cur} / ${tgt} ${unit}</span></div>
      <div class="prog-track"><div class="prog-fill ${ok ? 'done' : ''}" style="width:${pct}%"></div></div>
      ${extraSub ? `<div class="muted" style="font-size:10.5px;margin-top:2px">${extraSub}</div>` : ''}
    </div>`;
  };

  const jumpCard = (id, title, cnt, unit, desc, cls, cat) => `<button type="button" class="cmd-jump-card ${cnt > 0 ? cls : ''}" id="${id}" data-jcat="${cat}">
    <div style="font-size:11.5px;font-weight:700">${title}</div>
    <div style="font-size:20px;font-weight:900;margin:2px 0">${cnt} <span style="font-size:11px;font-weight:500">${unit}</span></div>
    <div class="muted" style="font-size:10.5px">${desc}</div>
  </button>`;

  pane.innerHTML = `
    <div class="card">
      <div class="card-hd">
        <div class="card-title">🧭 ${yr} 年 PS5 年度指揮中心 <span class="badge b-sp">${isBeforeApr ? '⏰ 3月5週前(可Edit今年生)' : '🔒 4月1週後(僅明年起)'}</span> <span class="badge ${APP.editFlowMode ? 'b-warn' : 'b-ok'}">${APP.editFlowMode ? '✏️ Edit流' : '🛡️ 原味不改流'}</span></div>
        <div class="ctl-row" style="margin:0">
          <button class="btn sm primary" id="cmdGoMyRanch">🏡 我的牧場</button>
          <button class="btn sm" id="cmdGoRanch">🧬 選配</button>
          <button class="btn sm" id="cmdGoEncyc">🔍 百科</button>
          <button class="btn sm" id="cmdGoSched">🏆 排程</button>
        </div>
      </div>
      <div class="grid-4" style="margin-bottom:8px">
        ${jumpCard('cmdJumpEdit', '🔥 本輪截止 Edit', editTargets.length, '匹', '點此直跳待買／PS5照抄 →', 'urgent-red', 'wish')}
        ${jumpCard('cmdJumpBuy', '🛒 今年到期可買', buyThisYear.length, '匹', '含純繁殖入庫・點此直跳 →', 'urgent-gold', 'wish')}
        ${jumpCard('cmdJumpFoal', '🔔 滿2歲待入廄', due2yoFoals.length, '匹', '點此直跳 01 幼駒命名 →', 'urgent-blue', 'foals01')}
        ${jumpCard('cmdJumpAged', '⏳ 高齡將退母馬', agedMares.length, '匹', '≥20歲或剩≤1年・點此清理 →', 'urgent-red', 'mares')}
      </div>
      <div class="grid-4">
        <div class="prog-box"><div class="muted">牧場在籍/現役/幼駒</div><div style="font-size:16px;font-weight:800">${ranch.filter((h) => ['在籍中', '現役中', '幼駒'].includes(h.ranchStatus)).length} <span class="muted" style="font-size:11px">匹</span></div></div>
        <div class="prog-box"><div class="muted">繁殖母馬 (上限55)</div><div style="font-size:16px;font-weight:800;color:${cap.totalUsed >= 50 ? 'var(--orange)' : 'var(--green)'}">${cap.totalUsed}/55 <span class="muted" style="font-size:10.5px">(JP${cap.used.JP}/US${cap.used.US}/EU${cap.used.EU})</span></div></div>
        <div class="prog-box"><div class="muted">現役艦隊 / 07覆蓋</div><div style="font-size:16px;font-weight:800;color:var(--accent)">${dash.activeCount}/19 <span class="muted" style="font-size:11px">(${dash.tplCoveragePct}%)</span></div></div>
        <div class="prog-box"><div class="muted">先天稀有毛色戰力</div><div style="font-size:16px;font-weight:800;color:var(--pink)">${rareRanch.length} <span class="muted" style="font-size:11px">匹</span></div></div>
      </div>
    </div>

    ${histAlerts.length ? `<div class="card warn-banner">
      <div class="card-hd" style="margin-bottom:5px"><div class="card-title">🚨 1968–2015 關鍵歷史防線雷達</div></div>
      ${histAlerts.map((a) => `<div style="margin-bottom:4px;font-size:12px"><span class="badge ${a.sev === 'danger' ? 'b-danger' : a.sev === 'ok' ? 'b-ok' : 'b-warn'}">${a.year}年 (${a.delta === 0 ? '今年!' : a.delta > 0 ? `${a.delta}年後` : '去年'})</span> <strong>${escHtml(a.title)}</strong> <span class="muted">— ${escHtml(a.desc)}</span></div>`).join('')}
    </div>` : ''}

    ${buyThisYear.length ? `<div class="card">
      <div class="card-hd">
        <div class="card-title">🛒 ${yr} 年到期購馬／繁殖直購快速清單 (${buyThisYear.length} 匹)</div>
        <button class="btn sm primary" id="cmdOpenWishFull">前往待買區完整管理 →</button>
      </div>
      <div class="grid-2">${buyThisYear.map(({ h, pw }) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px 8px;border:1px solid var(--border);border-radius:8px;background:var(--bg)">
        <div>
          <strong>${formatHorseNameHtml(h, { owned: false, withTts: true }, APP)}</strong>
          <div class="muted" style="font-size:11px">${h.birthYear}年${h.sex}｜${h.region || pw.src.region}｜仔:${h.subOutput || '?'}｜${escHtml(pw.sourceLabel)} ${renderCoatBadgesHtml(h.coat, true, APP, h)}</div>
        </div>
        <button class="btn sm success cmd-bought" data-name="${escHtml(h.nameJp)}" data-yr="${h.birthYear}" data-brood="${pw.src.isBroodmareOnly ? '1' : '0'}">✅購入</button>
      </div>`).join('')}</div>
    </div>` : ''}

    <div class="card">
      <div class="card-hd"><div class="card-title">🌍 始祖條件③ 雙配額監控（三洲 G1 ≥ ${dash.targetG1} ＋ 自家始祖系在籍種馬 ≥ ${dash.targetSires}）</div></div>
      <div class="grid-3" style="margin-bottom:6px">${bar('JP 實排 G1', dash.regG1.JP, dash.targetG1, '勝')}${bar('EU 實排 G1', dash.regG1.EU, dash.targetG1, '勝')}${bar('US 實排 G1', dash.regG1.US, dash.targetG1, '勝')}</div>
      <div class="grid-3">${bar('JP 始祖系種馬', dash.founderRegSires.JP, dash.targetSires, '匹', `含副線全牧場：${dash.regSires.JP} 匹`)}${bar('EU 始祖系種馬', dash.founderRegSires.EU, dash.targetSires, '匹', `含副線全牧場：${dash.regSires.EU} 匹`)}${bar('US 始祖系種馬', dash.founderRegSires.US, dash.targetSires, '匹', `含副線全牧場：${dash.regSires.US} 匹`)}</div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-hd"><div class="card-title">🔥 ${yr} 年史實魔王＆3年內重點引退</div></div>
        <div style="margin-bottom:7px">
          <strong style="font-size:12px;color:var(--red)">🔥 ${yr} 年三洲史實魔王（點馬名直查百科）：</strong>
          ${bossList.length === 0 ? '<span class="muted" style="font-size:11.5px">無紀錄</span>'
            : `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">${bossList.map((b) => `<button type="button" class="badge ${b.isSuperBoss ? 'b-danger' : 'b-st'} cmd-boss-jump" data-q="${escHtml(b.nameJp)}" style="cursor:pointer">[${escHtml(b.region)}] ${b.isSuperBoss ? '🔥' : ''}${escHtml(formatHorseName(b.nameJp, { owned: false }, APP).primary)}</button>`).join('')}</div>`}
        </div>
        <div style="margin-bottom:7px">
          <strong style="font-size:12px;color:var(--gold)">📢 3年內具確立價值／重點引退種馬 (${yr}~${yr + 3})：</strong>
          ${retireAlerts.length === 0 ? '<span class="muted" style="font-size:11.5px">無重點引退</span>'
            : `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">${retireAlerts.slice(0, 14).map((r) => { const nm = r.nameJp || r.name || '', tp = predictEstablishTrait(r, APP); return `<button type="button" class="badge ${r._isOut ? 'b-ace' : tp.badgeCls} cmd-boss-jump" data-q="${escHtml(nm)}" title="${escHtml(tp.reason)}" style="cursor:pointer">${r.retireYear || r.year}退 ${escHtml(formatHorseName(nm, { owned: false }, APP).primary)}・${escHtml(tp.label)}</button>`; }).join('')}</div>`}
        </div>
        <div>
          <strong style="font-size:12px;color:var(--green)">💎 鍋底錯峰退役（唯一雙因子席次）：</strong>
          ${pot.soleRetire ? `<div style="margin-top:4px;font-size:12px"><span class="badge b-ok">👑 推薦今年唯一退役：${escHtml(pot.soleRetire.horse.nameJp)} (${pot.soleRetire.totalEffG1}勝)</span>${pot.deferList.length ? `<div class="muted" style="margin-top:2px">⏳ 延退避讓：${pot.deferList.map((d) => `${escHtml(d.horse.nameJp)}(${d.totalEffG1}勝)`).join('、')}</div>` : ''}</div>` : '<span class="muted" style="font-size:11.5px">目前尚無達標待退母馬</span>'}
        </div>
      </div>

      <div class="card">
        <div class="card-hd"><div class="card-title">🌟 未來異質副系 (08表)＆🌈 牧場稀有毛色</div></div>
        <div style="margin-bottom:8px;display:flex;flex-wrap:wrap;gap:5px">${outcross.map((o) => `<span class="badge ${o.trait === 'SP' ? 'b-sp' : 'b-warn'}">${escHtml(formatHorseName(o.name, { owned: false }, APP).primary)} (${o.birthYear || '?'}/${o.trait}/${o.region})</span>`).join('') || '<span class="muted">無</span>'}</div>
        <div style="display:flex;flex-wrap:wrap;gap:5px">${rareRanch.map((h) => `<span class="badge" style="background:var(--panel-2);border:1px solid var(--border)"><strong>${escHtml(h.nameJp)}</strong>(${h.ranchStatus}) ${renderCoatBadgesHtml(h.coat, true, APP, h)}</span>`).join('') || '<span class="muted">尚無已標記稀有毛色馬匹</span>'}</div>
      </div>
    </div>`;

  pane.querySelector('#cmdGoMyRanch')?.addEventListener('click', () => switchTab('myranch'));
  pane.querySelector('#cmdGoRanch')?.addEventListener('click', () => switchTab('ranch'));
  pane.querySelector('#cmdGoEncyc')?.addEventListener('click', () => switchTab('encyclopedia'));
  pane.querySelector('#cmdGoSched')?.addEventListener('click', () => switchTab('schedule'));
  pane.querySelector('#cmdOpenWishFull')?.addEventListener('click', () => { APP.pendingMyRanchCat = 'wish'; switchTab('myranch'); });
  pane.querySelectorAll('[data-jcat]').forEach((b) => b.addEventListener('click', () => { APP.pendingMyRanchCat = b.dataset.jcat; switchTab('myranch'); }));
  pane.querySelectorAll('.cmd-boss-jump').forEach((b) => b.addEventListener('click', () => { APP.pendingEncycQuery = b.dataset.q || ''; switchTab('encyclopedia'); }));
  pane.querySelectorAll('.cmd-bought').forEach((btn) => btn.addEventListener('click', async () => {
    const nm = btn.dataset.name, by = Number(btn.dataset.yr), isBrood = btn.dataset.brood === '1';
    const t = APP.ranch.find((h) => h.nameJp === nm && Number(h.birthYear) === by); if (!t) return;
    const mHit = g.lookupMasterExact(t), minEditY = isBeforeApr ? yr : yr + 1;
    const applyMax = Boolean(APP.editFlowMode) && (by >= minEditY || String(t.editLocation || '').includes('Edit')) && !isBrood;
    const patch = Object.assign({ ranchStatus: isBrood ? '在籍中' : '幼駒' }, buildMasterHexPayload(mHit || t, applyMax));
    try {
      const r = await gasCall('upsertRanchHorse', { horse: Object.assign({}, t, patch), originalKey: { nameJp: nm, birthYear: by } });
      if (r.ranch) APP.ranch = r.ranch;
      invalidateGraph(); APP.emit('ranch'); toast(`✅ 已購入 ${nm} → ${patch.ranchStatus}`);
    } catch (err) { toast('❌ ' + err.message); }
  }));
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'time', 'lang', 'editMode', 'ranch', 'active', 'master', 'tab:commander'].includes(reason) && APP.activeTab === 'commander') renderCommander();
});
