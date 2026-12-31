/**
 * WP10 2026 V5.9.5 — 分頁 1：🧭 YYYY 年 PS5 年度行動指揮中心
 * 新增：始祖 3+1 卡片標題列「⚙️ 設錨點」按鈕＋四分家即時顯示錨點種馬清單，點開彈窗直接勾選增刪。
 */
import { APP, gasCall, toast, switchTab } from './api.js';
import { stageRanchUpsert } from './engine_stage.js';
import {
  escHtml, normKey, getOutcrossSiresList, parseCoatInfo, renderCoatBadgesHtml,
  formatHorseNameHtml, formatHorseName, calcBroodmareCapacityForecast,
  getHistoricalAlertsForYear, buildGraphIndex, invalidateGraph,
  parseBossRadarEntries, buildMasterHexPayload, predictEstablishTrait
} from './engine_graph.js';
import { calcFleetDashboardStats, calcPotBottomStaggeredRetire } from './engine_schedule.js';
import { classifyPurchaseWindow, resolveBoughtRanchStatus, calcBroodmareRetireCountdown, calcRelativeAge } from './engine_filter_sort.js';
import { BRANCH_GOALS_PARAM_KEY, CHRONICLE_PARAM_KEY, upsertScheduleParam, loadStrategyProfile, getMareRetireAgeThresholds, evalMareAgeLevel, stripRanchPrefix } from './engine_strategy.js';
import { buildFounderMacroSnapshot, loadBranchGoals, loadSaveChronicle, appendChronicleLine, buildPs5CardMarEdit, buildPs5CardMayBreed, buildPs5CardDecRetire } from './engine_ai_pack.js';
import { getAssignMap, openBranchAnchorsModal } from './ui_strategy_bar.js';
import { openAIDecisionImportModal } from './ui_ai_drawer.js';
const CMD_STATE = { cardTab: 'may' };
const SYNC_HINT = '他機切換請重整頁面或點 ☁️ 全量重載';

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
  const prof = loadStrategyProfile(APP);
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
  const ageTh = getMareRetireAgeThresholds(APP);
  const agedMares = ranch.filter((h) => h.sex === '牝' && h.ranchStatus === '在籍中' && evalMareAgeLevel(calcBroodmareRetireCountdown(h, yr, g.lookupMasterExact(h)), APP) === 'danger');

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
  const macro = buildFounderMacroSnapshot(APP, { graph: g });
  const cMar = buildPs5CardMarEdit(APP);
  const cMay = buildPs5CardMayBreed(APP, getAssignMap(yr));
  const cDec = buildPs5CardDecRetire(APP);
  const curCard = CMD_STATE.cardTab === 'mar' ? cMar : (CMD_STATE.cardTab === 'dec' ? cDec : cMay);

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
    <div class="muted" style="font-size:10px">${desc}</div>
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
      ${jumpCard('cmdJumpAged', '⏳ 高齡將退母馬', agedMares.length, '匹', '≥${ageTh.alertAge}歲或剩≤1年・點此清理 →', 'urgent-red', 'mares')}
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
    <div class="card" style="border-color:${macro.dAlerts.length ? 'var(--red)' : 'rgba(99,102,241,0.5)'}">
      <div class="card-hd">
        <div class="card-title">👑 始祖 3+1 宏觀健康度＆本家 D 防誤升親</div>
        <div style="display:flex;gap:4px"><button class="btn sm gold" id="cmdEditAnchors" title="點選設定 A/B/C/D 錨點種馬">⚙️ 設錨點</button><button class="btn sm primary" id="cmdGoMatrix">📊 戰情包</button><button class="btn sm success" id="cmdAiImp">📥 匯入AI JSON</button></div>
      </div>
      <div class="prog-box" style="font-size:11.5px;margin-bottom:6px">
        <div><strong>${escHtml(macro.founderName)} (${escHtml(macro.fStatus)})</strong>｜JP ${macro.pcts.jp}% / US ${macro.pcts.us}% / EU ${macro.pcts.eu}% / 世 ${macro.pcts.world}%</div>
        <div class="muted">始祖在籍種馬 ${macro.activeSireCount} 匹・種付料合計 ${macro.totalValuationWan} 萬${macro.missingValuationCount ? ` <span style="color:var(--gold)">(尚有 ${macro.missingValuationCount} 匹未填種付料)</span>` : ''}</div>
        <div style="margin-top:3px;color:${macro.dAlerts.length ? 'var(--red)' : 'var(--green)'}">${escHtml(macro.dStatus)}</div>
      </div>
      <div class="grid-4" style="margin-bottom:7px">
        ${['A', 'B', 'C', 'D'].map((bk) => {
          const b = macro.branches[bk];
          const ancs = (prof.branches && prof.branches[bk] && prof.branches[bk].anchors) || [];
          const ancShort = ancs.map((n) => stripRanchPrefix(n, APP).slice(0, 5)).join('・') || '未設';
          return `<div class="prog-box" style="padding:5px 7px" title="${escHtml(ancs.join('、') || '尚未指派錨點種馬')}"><div style="font-size:11px;font-weight:700">${bk}:${escHtml(b.label)}</div><div style="font-size:13px;font-weight:800;color:var(--accent)">種${b.sires} <span class="muted" style="font-size:11px">+預${b.prospects}</span></div><div class="muted" style="font-size:9.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">⚓${escHtml(ancShort)}</div></div>`;
        }).join('')}
      </div>
      <div style="font-size:12px;font-weight:700;margin-bottom:4px">🎯 分家目標達成看板（打勾自動觸發 12 月清倉・未勾自動入 AI 包）</div>
      <div style="margin-bottom:6px">${macro.goals.map((gl) => `<div style="display:flex;align-items:center;gap:5px;font-size:11.5px;padding:2px 0"><input type="checkbox" class="cmd-goal-chk w-auto" data-gid="${escHtml(gl.id)}" ${gl.done ? 'checked' : ''}><span class="badge b-sp">${escHtml(gl.branchTag)}</span><span style="${gl.done ? 'text-decoration:line-through;opacity:0.6' : ''}">${escHtml(gl.text)}${gl.linkedHorses.length ? ` <span class="muted">[${escHtml(gl.linkedHorses.join('/'))}]</span>` : ''}</span><button type="button" class="btn sm danger cmd-goal-del" data-gid="${escHtml(gl.id)}" style="margin-left:auto;padding:0 5px">✕</button></div>`).join('') || '<div class="muted" style="font-size:11px">尚無登錄分家目標</div>'}</div>
      <div class="ctl-row" style="margin-bottom:7px">
        <select id="cmdGoalBranch" class="w-auto" style="padding:2px 5px;font-size:11px"><option value="ALL">全局</option><option value="A">A(JP)</option><option value="B">B(US)</option><option value="C">C(EU)</option><option value="D">D(本家)</option></select>
        <input type="text" id="cmdGoalTxt" placeholder="新增目標(如:75末子系確立)" style="flex:1;min-width:110px;padding:3px 6px;font-size:11.5px">
        <input type="text" id="cmdGoalLink" placeholder="綁定馬(逗號)" style="width:95px;padding:3px 6px;font-size:11.5px">
        <button type="button" class="btn sm primary" id="cmdGoalAdd">＋目標</button>
      </div>
      <div style="font-size:12px;font-weight:700;margin-bottom:3px">📜 存檔編年史 (${macro.chronicle.length}/15 行・跨對話防失憶)</div>
      <div class="prog-box" style="font-size:11px;max-height:90px;overflow-y:auto;margin-bottom:5px">${macro.chronicle.map((ln, ci) => `<div style="display:flex;justify-content:space-between;gap:4px"><span>• ${escHtml(ln)}</span><button type="button" class="btn sm cmd-chr-del" data-ci="${ci}" style="padding:0 4px;font-size:10px">✕</button></div>`).join('') || '<span class="muted">尚無里程碑紀錄</span>'}</div>
      <div class="ctl-row" style="margin:0"><input type="text" id="cmdChrInp" placeholder="新增1行大事記(如:75末:トキノ子系確立)" style="flex:1;padding:3px 6px;font-size:11.5px"><button type="button" class="btn sm" id="cmdChrAdd">＋記一行</button></div>
    </div>

    <div class="card">
      <div class="card-hd">
        <div class="card-title">📋 PS5 年度三時點照抄卡</div>
        <button type="button" class="btn sm primary" id="cmdCopyPs5Card">📋 複製本卡</button>
      </div>
      <div class="chip-bar" style="margin-bottom:6px">
        <button type="button" class="chip sm ${CMD_STATE.cardTab === 'mar' ? 'active' : ''}" data-ctab="mar">📅 3/4週 Edit (${cMar.items.length})</button>
        <button type="button" class="chip sm ${CMD_STATE.cardTab === 'may' ? 'active' : ''}" data-ctab="may">📅 5/1週 五十音配種 (${cMay.items.filter((x) => x.locked).length}/${cMay.items.length})</button>
        <button type="button" class="chip sm ${CMD_STATE.cardTab === 'dec' ? 'active' : ''}" data-ctab="dec">📅 12/4週 速退＆跨洲 (${cDec.regionTransfers.length})</button>
      </div>
      <pre class="prog-box mono" style="font-size:11px;white-space:pre-wrap;max-height:235px;overflow-y:auto;margin:0">${escHtml(curCard.copyText)}</pre>
      ${CMD_STATE.cardTab === 'dec' && cDec.regionTransfers.length ? `<div class="ctl-row" style="margin-top:6px;margin-bottom:0"><button type="button" class="btn sm gold" id="cmdExecTransfers">🌍 一鍵執行 ${cDec.regionTransfers.length} 匹跨洲調度 (batchUpdateRegion)</button></div>` : ''}
    </div>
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
  pane.querySelector('#cmdGoMatrix')?.addEventListener('click', () => { APP.pendingBreedMode = 'matrix'; switchTab('ranch'); });
  pane.querySelector('#cmdEditAnchors')?.addEventListener('click', () => openBranchAnchorsModal(renderCommander));
  pane.querySelector('#cmdAiImp')?.addEventListener('click', () => openAIDecisionImportModal(renderCommander));
  pane.querySelectorAll('[data-ctab]').forEach((b) => b.addEventListener('click', () => { CMD_STATE.cardTab = b.dataset.ctab; renderCommander(); }));
  pane.querySelector('#cmdCopyPs5Card')?.addEventListener('click', async () => { await navigator.clipboard.writeText(curCard.copyText).catch(() => {}); toast('📋 已複製 PS5 照抄卡！'); });
  pane.querySelector('#cmdExecTransfers')?.addEventListener('click', async () => {
    if (!cDec.regionTransfers.length || !confirm(`確定執行 ${cDec.regionTransfers.length} 匹種馬跨洲調度？`)) return;
    try {
      const byReg = new Map();
      cDec.regionTransfers.forEach((t) => { if (!byReg.has(t.to)) byReg.set(t.to, []); byReg.get(t.to).push({ nameJp: t.nameJp, birthYear: t.birthYear }); });
      for (const [reg, items] of byReg.entries()) {
        const r = await gasCall('batchUpdateRegion', { items, region: reg });
        if (Array.isArray(r.ranch)) APP.ranch = r.ranch;
        if (Array.isArray(r.activeHorses) && !APP.scheduleDirty) APP.activeHorses = r.activeHorses;
      }
      invalidateGraph(); APP.emit('all'); toast('✅ 已完成年底跨洲調度！');
    } catch (e) { toast('❌ ' + e.message); }
  });
  const save08Key = async (key, val, desc) => {
    const up = upsertScheduleParam(APP.scheduleParams, key, val, '始祖宏觀', desc);
    if (!up.ok) return toast('⚠️ 防誤洗：請先載入 08 表再寫入');
    try {
      const r = await gasCall('saveParams', { scheduleParams: up.params });
      APP.scheduleParams = Array.isArray(r.scheduleParams) ? r.scheduleParams : up.params;
      APP.emit('all'); toast(`✅ 已存 08 表；${SYNC_HINT}`);
    } catch (e) { toast('❌ ' + e.message); }
  };
  pane.querySelector('#cmdGoalAdd')?.addEventListener('click', () => {
    const text = pane.querySelector('#cmdGoalTxt').value.trim(); if (!text) return toast('請輸入目標內容');
    const branchTag = pane.querySelector('#cmdGoalBranch').value;
    const linkedHorses = pane.querySelector('#cmdGoalLink').value.split(/[,，、/]+/).map((s) => s.trim()).filter(Boolean);
    const next = [...loadBranchGoals(APP), { id: `g_${Date.now().toString(36)}`, text, branchTag, linkedHorses, done: false }];
    save08Key(BRANCH_GOALS_PARAM_KEY, next, '分家目標看板(V5.6)');
  });
  pane.querySelectorAll('.cmd-goal-chk').forEach((chk) => chk.addEventListener('change', () => {
    const next = loadBranchGoals(APP).map((gl) => gl.id === chk.dataset.gid ? Object.assign({}, gl, { done: chk.checked }) : gl);
    save08Key(BRANCH_GOALS_PARAM_KEY, next, '分家目標看板(V5.6)');
  }));
  pane.querySelectorAll('.cmd-goal-del').forEach((b) => b.addEventListener('click', () => {
    const next = loadBranchGoals(APP).filter((gl) => gl.id !== b.dataset.gid);
    save08Key(BRANCH_GOALS_PARAM_KEY, next, '分家目標看板(V5.6)');
  }));
  pane.querySelector('#cmdChrAdd')?.addEventListener('click', () => {
    const v = pane.querySelector('#cmdChrInp').value.trim(); if (!v) return toast('請輸入大事記');
    save08Key(CHRONICLE_PARAM_KEY, appendChronicleLine(loadSaveChronicle(APP), v), '存檔編年史15行(V5.6)');
  });
  pane.querySelectorAll('.cmd-chr-del').forEach((b) => b.addEventListener('click', () => {
    const arr = loadSaveChronicle(APP); arr.splice(Number(b.dataset.ci), 1);
    save08Key(CHRONICLE_PARAM_KEY, arr, '存檔編年史15行(V5.6)');
  }));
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
    const patch = Object.assign({ ranchStatus: isBrood ? '在籍中' : resolveBoughtRanchStatus(mHit || t, yr) }, buildMasterHexPayload(mHit || t, applyMax));
    stageRanchUpsert(Object.assign({}, t, patch), { nameJp: nm, birthYear: by }, 'buy', APP);
    toast(`✅ 已暫存購入 ${nm} → ${patch.ranchStatus}（點下方確認更新）`, 2000);
  }));
}

APP.onChange((reason) => {
  if (['all', 'bootstrap', 'time', 'lang', 'editMode', 'ranch', 'active', 'foals', 'schedule', 'tab:commander'].includes(reason)) renderCommander();
});
