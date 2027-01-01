// WP10 2026 V6.0.4 — Pure Zero-DOM Matrix HTML View Builders
// 職責：清爽種馬選鈕(無截斷中文)、雙層收合彈性海選條(快選/5源/生年/餘命/競退/預篩)、快選管理/AI匯入彈窗與矩陣熱力表
import { APP } from './api.js';
import { escHtml } from './engine_dict.js';
import { stripRanchPrefix } from './engine_strategy.js';
import { formatHorseName, formatHorseNameHtml } from './engine_graph.js';
import { classifyBreakdownItem } from './engine_breeding_extra.js';
import {
  MAX_MATRIX_SIRES, MATRIX_POOLS, MATRIX_SORTS, MATRIX_PRESETS, MATRIX_PRESETS_MORE,
  buildSireBadgeLabel, formatMareAgeMeta, makeMatrixHorseKey
} from './engine_matrix.js';
import {
  FLEX_SOURCE_DEFS, FLEX_PRECAP_OPTS, FLEX_PRESORT_OPTS, countActiveFlexAdv
} from './engine_matrix_presets.js';
import { MEETING_PROMPTS } from './engine_ai_pack.js';

const optHtml = (pairs, cur) => pairs.map(([k, l]) => `<option value="${escHtml(k)}" ${String(cur) === String(k) ? 'selected' : ''}>${escHtml(l)}</option>`).join('');

export function renderSireChipsHtml(visibleSires = [], selectedKeys = new Set(), localMarks = null, ctx = APP) {
  return `<div class="chip-bar" style="max-height:136px;overflow-y:auto;padding:4px;border:1px solid var(--border);border-radius:7px;margin:0">${(visibleSires || []).map((s) => {
    const k = makeMatrixHorseKey(s), on = selectedKeys.has(k), bd = buildSireBadgeLabel(s, localMarks);
    const disp = formatHorseName(s, { owned: !s._isOutcross }, ctx).primary;
    return `<button type="button" class="chip sm mx-sire-chk ${on ? 'active' : ''}" data-sk="${escHtml(k)}" title="${escHtml(disp)}${escHtml(bd.yrTag)} ${escHtml(s.ranchStatus || '')}｜${escHtml(s.note || '')}">${on ? '✓' : '+'} <span style="opacity:.85;font-size:10px">${escHtml(bd.prefix)}</span> ${escHtml(disp)}${escHtml(bd.yrTag)}</button>`;
  }).join('') || '<span class="muted">無符合種馬</span>'}</div>`;
}

export function renderMatrixModeHeaderHtml(opts = {}, ctx = APP) {
  const {
    macro, isMasterPool, marePool, ps5Cnt, advOpen, meetingType, fullPkt, diffPkt,
    buyScope, checkedSize, buyPkt, logsLen, selectedCount, allSiresLen,
    sireStackMode, sireQuery, showAllSires, visibleSires, sireKeys, localMarks
  } = opts;
  return `<div class="prog-box" style="margin-bottom:6px;font-size:11.5px;border-color:${macro.dAlerts.length ? 'var(--red)' : 'var(--accent)'}">
<div><strong>👑 始祖 3+1 宏觀快照：</strong>${escHtml(macro.lines[0])}</div>
<div class="muted" style="margin-top:2px">${escHtml(macro.lines[1])}｜${escHtml(macro.dStatus)}</div>
</div>
<div class="ctl-row" style="margin-bottom:4px">
<button type="button" class="btn sm ${!isMasterPool ? 'primary' : ''}" id="mxModeOwn">🏠 自家配種</button><button type="button" class="btn sm ${isMasterPool ? 'gold' : ''}" id="mxModeBuy">✏️ 挑可Edit/可買史實母</button><select id="mxMarePool" class="w-auto">${optHtml(MATRIX_POOLS, marePool)}</select>
<button type="button" class="btn sm primary" id="mxToggleAdv">🎛️ PS5絞り込み${ps5Cnt ? `(${ps5Cnt})` : ''} ${advOpen ? '▲' : '▼'}</button>
<select id="mxMeetingSel" class="w-auto">${optHtml(Object.values(MEETING_PROMPTS).map((m) => [m.id, m.label]), meetingType)}</select>
<button type="button" class="btn sm primary" id="mxCopyFull">📋 複製AI戰情包(~${fullPkt.estTokens}t)</button>
<button type="button" class="btn sm gold" id="mxCopyDiff">🔄 差異(${diffPkt.rowCount}列)</button>
<select id="mxBuyScope" class="w-auto">${optHtml([['TOP20', 'Top 20'], ['TOP30', 'Top 30'], ['CHECKED', `僅勾選(${checkedSize})`]], buyScope)}</select>
<button type="button" class="btn sm warn" id="mxCopyBuy">🛒 複製採購複判包(~${buyPkt.estTokens}t)</button>
<button type="button" class="btn sm success" id="mxImportJson">📥 匯入AI決策JSON</button>
<button type="button" class="btn sm" id="mxToggleHist">🕒 歷程(${logsLen}/20)</button>
<button type="button" class="btn sm warn" id="mxOpenWashout">🧪 F1洗血</button>
<button type="button" class="btn sm" id="mxOpenSolver">🎯 5月排程</button>
</div>
<div class="ctl-row" style="margin-bottom:4px;gap:5px">
<span class="filter-lbl">⚡ 免記馬名選種馬 (${selectedCount}/${MAX_MATRIX_SIRES}｜共${allSiresLen}匹)：</span>
<label class="chk-lbl" style="color:${sireStackMode ? 'var(--gold)' : 'var(--muted)'}"><input type="checkbox" id="mxSireStack" ${sireStackMode ? 'checked' : ''} class="w-auto">➕疊加</label>
<input type="search" id="mxSireQuery" value="${escHtml(sireQuery)}" placeholder="搜種馬/備註..." style="width:118px;padding:2px 6px;font-size:11.5px">
<select id="mxSirePresetMore" class="w-auto" style="padding:2px 5px;font-size:11px" title="更多角色/印記/體質快選"><option value="">＋更多快選...</option>${optHtml(MATRIX_PRESETS_MORE, '')}</select><button type="button" class="btn sm gold" id="mxEditAnchors" title="點選設定 3+1 錨點種馬與母馬高齡換血門檻">⚙️設錨點</button>
<button type="button" class="btn sm" id="mxToggleAllSires">${showAllSires ? '▲ 收合' : `▼ 展開(${visibleSires.length})`}</button>
</div>
<div class="chip-bar" style="margin-bottom:4px">${MATRIX_PRESETS.map(([pk, l]) => `<button type="button" class="chip sm mx-sire-preset" data-pk="${pk}">${l}</button>`).join('')}</div>
${showAllSires ? renderSireChipsHtml(visibleSires, sireKeys, localMarks, ctx) : ''}`;
}

export function renderMasterPs5BarHtml(opts = {}) {
  const { gy, yearMin, yearMax, exactYear, ageChips, regionFilter, hideOwnedOrWish, masterUseTh, th } = opts;
  const isAllY = yearMin <= 1940 && yearMax >= 2030 && exactYear === 'ALL' && ageChips.size === 0;
  const yrs = [['ALL', '單年'], ...Array.from({ length: 76 }, (_, k) => [2030 - k, `${2030 - k}年`])];
  const regSel = `<select id="mxRegF" class="w-auto">${optHtml([['ALL', '全區'], ['JP', 'JP'], ['US', 'US'], ['EU', 'EU']], regionFilter)}</select>`;
  const hideOwn = `<label class="chk-lbl"><input type="checkbox" id="mxHideOwn" ${hideOwnedOrWish ? 'checked' : ''} class="w-auto">隱藏已在籍/待買</label>`;
  return `<div class="chip-bar" style="margin-top:5px"><span class="filter-lbl">🎂(${gy}):</span>${[['-1', `✏️-1歲(${gy + 1}Edit)`], ['0', `🎯0歲(${gy})`], ['-2', '-2歲+'], ['1', '1歲'], ['2+', '2歲+']].map(([k, l]) => `<button type="button" class="chip sm mx-age-chip ${ageChips.has(k) ? 'active' : ''}" data-mage="${k}">${l}</button>`).join('')}<button type="button" class="chip sm mx-age-chip ${isAllY ? 'active' : ''}" data-mage="ALL_YRS">全年代</button>${regSel}<input type="number" id="mxYMin" value="${yearMin}" style="width:62px">~<input type="number" id="mxYMax" value="${yearMax}" style="width:62px"><select id="mxExactYear" class="w-auto">${optHtml(yrs, exactYear)}</select>${hideOwn}<label class="chk-lbl" style="color:var(--gold)" title="於全量史實母馬庫套用純繁/競技雙軌仔出門檻與競技特例放行"><input type="checkbox" id="mxMasterUseTh" ${masterUseTh ? 'checked' : ''} class="w-auto">⚖️套用雙軌仔出</label></div>${masterUseTh ? renderBuyThresholdBarHtml(th) : ''}`;
}

export function renderMatrixFilterBarHtml(opts = {}) {
  const {
    mareQuery = '', sysFilter, onlyScarceBlood, onlyFutureFoal, sim3C, estKijun,
    sortBy, sortLabel, sortDir, displayLimit, checkedSize, bloodInv
  } = opts;
  return `<div class="ctl-row" style="margin-top:5px;margin-bottom:0">
<input type="search" id="mxMareQuery" value="${escHtml(mareQuery)}" placeholder="🔍搜母馬(日/英/父母)..." style="width:142px;padding:2px 6px;font-size:11.5px">
<select id="mxSysF" class="w-auto">${optHtml([['ALL', '系統不限'], ['NO_ST', '🧬排除ST黑名單'], ['PURE_SP', '⚡僅純SP母系']], sysFilter)}</select>
<label class="chk-lbl" style="color:var(--green)"><input type="checkbox" id="mxOnlyScarce" ${onlyScarceBlood ? 'checked' : ''} class="w-auto">🧬僅稀缺血統</label>
<label class="chk-lbl" style="color:var(--gold)"><input type="checkbox" id="mxOnlyFutFoal" ${onlyFutureFoal ? 'checked' : ''} class="w-auto">🎁會生史實駒</label>
<label class="chk-lbl"><input type="checkbox" id="mxSim3C" ${sim3C ? 'checked' : ''} class="w-auto">父3冠</label>
<label class="chk-lbl"><input type="checkbox" id="mxEstKj" ${estKijun ? 'checked' : ''} class="w-auto">基準+2</label>
<span class="filter-lbl">📊排序：</span><select id="mxSortBy" class="w-auto">${optHtml([...MATRIX_SORTS, ...(sortBy.startsWith('sire:') ? [[sortBy, `👆${sortLabel}`]] : [])], sortBy)}</select>
<button type="button" class="btn sm" id="mxSortDir">${sortDir === 'desc' ? '↓高→低' : '↑低→高'}</button>
<select id="mxDispLim" class="w-auto">${optHtml([40, 80, 120, 240, 360].map((n) => [n, `前${n}列`]), displayLimit)}</select>
<button type="button" class="btn sm" id="mxChkTop20">☑勾前20</button>
${checkedSize ? `<button type="button" class="btn sm danger" id="mxChkClear">✕清勾(${checkedSize})</button>` : ''}
<button type="button" class="btn sm" id="mxResetAll">↺重設</button>
</div>${renderBloodlineStripHtml(bloodInv)}`;
}

export function renderAiImportModalShellHtml() {
  return `<div class="card-hd"><div class="card-title">📥 匯入外部 AI 決策 JSON（強制預覽校驗・絕不盲寫）</div><button type="button" class="btn sm" id="aiImpClose">✕</button></div>
<div class="muted" style="font-size:11.5px;margin-bottom:6px">支援：<code>assignments</code>、<code>wishAdd:[{horse,birthYear?,mark?,note?}]</code>、<code>roles</code>、<code>marks</code>、<code>regionMoves</code>、<code>goalsDone</code>、<code>chronicleAdd</code></div>
<textarea id="aiImpTxt" rows="7" placeholder='貼上 AI 產出的 JSON（含 \`\`\`json 區塊亦可自動剝除）...'></textarea>
<div class="ctl-row" style="margin-top:7px"><button type="button" class="btn primary" id="aiImpParse">🔍 解析並預覽差異</button><button type="button" class="btn success" id="aiImpCommit" disabled>✅ 確認寫入／暫存</button></div>
<div id="aiImpPreview" style="margin-top:8px"></div>`;
}

export function renderAiImportPreviewHtml(r, ctx = APP) {
  if (!r.ok) return `<div class="card danger-banner" style="padding:7px">❌ ${escHtml(r.error)}</div>`;
  const mt = 'margin-top:4px';
  const row = (ico, lbl, arr, fn) => arr && arr.length ? `<div style="${mt}">${ico} <strong>${lbl} (${arr.length})：</strong>${arr.map(fn).join('、')}</div>` : '';
  return `<div class="prog-box" style="font-size:12px">
<div><strong>📋 差異預覽（${r.year}年｜有效 ${r.totalValidOps} 筆｜攔截 ${r.unresolved.length} 筆）：</strong></div>
${r.unresolved.length ? `<div style="color:var(--red);margin-top:4px">⚠️ <strong>未命中：</strong>${r.unresolved.map((u) => `<span class="badge b-danger" style="margin:2px">[${u.type}] ${escHtml(u.name)}：${escHtml(u.reason)}</span>`).join('')}</div>` : `<div class="badge b-ok" style="${mt}">✅ 全部馬名校驗 100% 命中</div>`}
${row('🛒', '待買清單(暫存)', r.wishAdd, (w) => { const fn = formatHorseName(w.horse || w, { owned: false }, ctx); return `${escHtml(fn.primary)}${fn.secondary ? `(${escHtml(fn.secondary)})` : ''}(${w.birthYear}${w.mark ? ' ' + w.mark : ''})`; })}
${row('🔒', '配種鎖定', r.assignments, (a) => `${escHtml(a.damName)}→${escHtml(a.sireName)}${a.backupSire ? `(備:${escHtml(a.backupSire)})` : ''}`)}
${row('🏷️', '角色', r.roles, (x) => `${escHtml(x.nameJp)}→${escHtml(x.role || '清除')}`)}
${row('★', '印記', r.marks, (x) => `${escHtml(x.nameJp)}→${escHtml(x.mark || '清除')}`)}
${row('🌍', '跨洲調度', r.regionMoves, (m) => `${escHtml(m.nameJp)}:${m.from}→${m.region}`)}
${r.goalsDone.length ? `<div style="${mt}">🎯 <strong>勾銷目標：</strong>${escHtml(r.goalsDone.join(', '))}</div>` : ''}
${r.chronicleAdd ? `<div style="${mt}">📜 <strong>編年史：</strong>${escHtml(r.chronicleAdd)}</div>` : ''}
</div>`;
}

export function renderHistoryCardHtml(logs = []) {
  return `<div class="card" style="padding:7px 9px"><div class="card-hd" style="margin-bottom:4px"><strong>🕒 AI 戰情包歷程 (${logs.length}/20)</strong></div>${logs.map((lg, i) => `<div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;padding:3px 0;border-bottom:1px solid rgba(39,53,79,0.5)"><span>${escHtml((lg.ts || '').slice(0, 16).replace('T', ' '))}｜${escHtml(lg.meetingType || '')}(${lg.mode})｜${lg.rowCount}母×${(lg.sireNames || []).length}公(~${lg.estTokens}t)</span><button type="button" class="btn sm mx-recopy" data-hi="${i}">📋重貼</button></div>`).join('') || '<div class="muted">尚無紀錄</div>'}</div>`;
}

export function renderBuyThresholdBarHtml(th) {
  if (!th) return '';
  return `<div class="ctl-row" style="margin-top:4px;margin-bottom:0;gap:5px">
    <span class="filter-lbl">⚖️雙軌仔出：</span>
    <label class="chk-lbl" title="純繁殖母馬無法參賽拿三冠+4，預設建議≥7">🔒純繁≥<input type="number" id="mxBroodMinK" value="${th.broodMinK}" min="0" max="10" style="width:42px;padding:1px 3px"></label>
    <label class="chk-lbl" title="競技母馬可改79/S+靠戰績抬仔出">🏇競技≥<input type="number" id="mxRaceMinK" value="${th.raceMinK}" min="0" max="10" style="width:42px;padding:1px 3px"></label>
    <label class="chk-lbl" style="color:var(--gold)"><input type="checkbox" id="mxAllowSpec" ${th.allowSpecial ? 'checked' : ''} class="w-auto">⭐競技特例放行(底≥<input type="number" id="mxSpecMinK" value="${th.specialMinK}" min="0" max="10" style="width:38px;padding:1px 2px">)</label>
    ${th.allowSpecial ? `<label class="chk-lbl"><input type="checkbox" id="mxSpecUniq" ${th.specialUnique ? 'checked' : ''} class="w-auto">[固]</label><label class="chk-lbl">計≥<input type="number" id="mxSpecFit3" value="${th.specialFit3}" min="0" max="30" style="width:42px;padding:1px 3px"></label><label class="chk-lbl"><input type="checkbox" id="mxSpecCoat" ${th.specialRareCoat ? 'checked' : ''} class="w-auto">稀有毛</label><label class="chk-lbl"><input type="checkbox" id="mxSpecFac" ${th.specialFactor2 ? 'checked' : ''} class="w-auto">雙因子</label>` : ''}
  </div>`;
}

export function renderFlexScoutBarHtml(opts = {}) {
  const {
    gy = 1972, editTY = 1972, flex = {}, presets = [], activePresetId = '',
    flexAdvOpen = false, useThresholds = true, th = null,
    regionFilter = 'ALL', hideOwnedOrWish = false, staleInfo = null
  } = opts;
  const srcs = (flex && flex.sources) || {};
  const advCnt = countActiveFlexAdv(flex);
  const regOpts = optHtml([['ALL', '全區'], ['JP', 'JP'], ['US', 'US'], ['EU', 'EU']], regionFilter);
  const capOpts = FLEX_PRECAP_OPTS.map((n) => `<option value="${n}" ${Number(flex.preCap || 320) === n ? 'selected' : ''}>預篩前${n}匹</option>`).join('');
  const sortOpts = optHtml(FLEX_PRESORT_OPTS, flex.preSort || 'kodashi');
  const ym = flex.yearMode || 'NONE';
  const relLo = gy + (flex.relMin ?? -10), relHi = gy + (flex.relMax ?? 0);

  const staleHtml = (staleInfo && staleInfo.count > 0)
    ? `<div class="prog-box" style="margin-top:4px;padding:4px 8px;font-size:11px;border-color:var(--gold);color:#fde68a">⚠️ <strong>舊檔年份防呆：</strong>目前年份為 <b>${gy}</b>，但 01 牧場含 ${staleInfo.count} 匹晚於 ${gy + 2} 年出生馬匹（最新 ${staleInfo.maxBirthYear} 生，如 ${escHtml((staleInfo.samples || []).slice(0, 3).join('、'))}），血統庫存與「隱藏已在籍」僅供參考。</div>`
    : '';

  const layer2Html = flexAdvOpen ? `<div class="prog-box" style="margin-top:4px;padding:6px 8px;font-size:11.5px;border-color:rgba(56,189,248,0.4)">
    <div class="ctl-row" style="margin:0 0 4px;gap:5px">
      <span class="filter-lbl">📅生年區間：</span>
      <select id="mxFlexYMode" class="w-auto" style="padding:2px 5px;font-size:11px">
        <option value="NONE" ${ym === 'NONE' ? 'selected' : ''}>不限生年(依5源)</option>
        <option value="ABS" ${ym === 'ABS' ? 'selected' : ''}>絕對生年(起~迄)</option>
        <option value="REL" ${ym === 'REL' ? 'selected' : ''}>相對遊戲年(浮動)</option>
      </select>
      ${ym === 'ABS' ? `<input type="number" id="mxFlexYMin" value="${flex.yearMin ?? ''}" placeholder="起(如1958)" style="width:76px;padding:2px 5px">~<input type="number" id="mxFlexYMax" value="${flex.yearMax ?? ''}" placeholder="迄(如1968)" style="width:76px;padding:2px 5px">` : ''}
      ${ym === 'REL' ? `年<input type="number" id="mxFlexRelMin" value="${flex.relMin ?? -10}" min="-30" max="10" style="width:54px;padding:2px 4px">~<input type="number" id="mxFlexRelMax" value="${flex.relMax ?? 0}" min="-30" max="10" style="width:54px;padding:2px 4px"><span class="muted" style="font-size:10.5px">(=${relLo}~${relHi}生)</span>` : ''}
      <label class="chk-lbl" title="留空代表不限年齡">🎂年齡≤<input type="number" id="mxFlexMaxAge" value="${flex.maxAge ?? ''}" min="1" max="30" placeholder="不限" style="width:52px;padding:2px 4px">歲</label>
      <label class="chk-lbl" title="0=自動剔除已繁退；填4=至少還能配4年；留空=不限">⏳繁退餘命≥<input type="number" id="mxFlexMinBLeft" value="${flex.minBreedYearsLeft ?? ''}" min="0" max="25" placeholder="不限" style="width:50px;padding:2px 4px">年</label>
    </div>
    <div class="ctl-row" style="margin:0;gap:5px">
      <span class="filter-lbl">🏁競退年區間：</span>
      <input type="number" id="mxFlexRRMin" value="${flex.raceRetireMin ?? ''}" placeholder="起(如1968)" style="width:76px;padding:2px 5px">~<input type="number" id="mxFlexRRMax" value="${flex.raceRetireMax ?? ''}" placeholder="迄(如1971)" style="width:76px;padding:2px 5px">
      <span class="filter-lbl" style="margin-left:4px">🚀預篩：</span>
      <select id="mxFlexPreCap" class="w-auto" style="padding:2px 5px;font-size:11px">${capOpts}</select>
      <select id="mxFlexPreSort" class="w-auto" style="padding:2px 5px;font-size:11px">${sortOpts}</select>
      <button type="button" class="btn sm" id="mxFlexClearAdv" style="margin-left:auto">↺清進階</button>
    </div>
  </div>` : '';

  return `<div class="chip-bar" style="margin-top:5px;margin-bottom:3px">
    <span class="filter-lbl">⚡海選快選：</span>
    ${(presets || []).map((p) => `<button type="button" class="chip sm mx-scout-preset ${activePresetId === p.id ? 'active-gold' : ''}" data-pid="${escHtml(p.id)}" title="套用「${escHtml(p.name)}」（絕不改動已勾種馬與PS5進階篩選）">${escHtml(p.name)}</button>`).join('')}
    <button type="button" class="btn sm success" id="mxPresetSave" style="padding:1px 6px;font-size:11px" title="將目前海選條件存為自訂快選（同步08表 MATRIX_PRESETS_V1）">＋存快選</button>
    <button type="button" class="btn sm" id="mxPresetMgr" style="padding:1px 6px;font-size:11px" title="管理／改寫／刪除或還原4顆初始範本">⚙️管理</button>
  </div>
  <div class="ctl-row" style="margin-top:2px;margin-bottom:0;gap:5px">
    <span class="filter-lbl">🎯5源(${gy}・Edit:${editTY}生)：</span>
    ${FLEX_SOURCE_DEFS.map(([k, lbl, tip]) => `<label class="chk-lbl" title="${escHtml(tip)}"><input type="checkbox" class="mx-flex-src w-auto" data-fsrc="${k}" ${srcs[k] ? 'checked' : ''}>${lbl}</label>`).join('')}
    <select id="mxRegF" class="w-auto">${regOpts}</select>
    <label class="chk-lbl"><input type="checkbox" id="mxHideOwn" ${hideOwnedOrWish ? 'checked' : ''} class="w-auto">隱藏已在籍/待買</label>
    <label class="chk-lbl" style="color:var(--gold)"><input type="checkbox" id="mxFlexUseTh" ${useThresholds ? 'checked' : ''} class="w-auto">⚖️雙軌仔出</label>
    <button type="button" class="btn sm ${advCnt ? 'primary' : ''}" id="mxToggleFlexAdv" style="padding:1px 7px;font-size:11px">🎛️進階條件${advCnt ? `(${advCnt})` : ''} ${flexAdvOpen ? '▲' : '▼'}</button>
  </div>${layer2Html}${useThresholds ? renderBuyThresholdBarHtml(th) : ''}${staleHtml}`;
}

export function renderPresetManagerBodyHtml(presets = []) {
  return `<div class="card-hd">
    <div class="card-title">⚙️ 管理母馬海選快選（同步 08 表 MATRIX_PRESETS_V1・最多 12 組）</div>
    <button type="button" class="btn sm" id="pmClose">✕</button>
  </div>
  <div class="muted" style="font-size:11.5px;margin-bottom:6px">4 顆初始範本皆可自由改寫或刪除；任何異動皆會進入底部待存條，按「確認更新」即寫入 08 表跨裝置同步。</div>
  <div class="tbl-wrap" style="max-height:300px;overflow-y:auto"><table>
    <thead><tr><th>快選名稱</th><th>規則摘要</th><th style="text-align:center">操作</th></tr></thead>
    <tbody>${(presets || []).map((p) => {
      const f = p.flex || {}, s = f.sources || {};
      const srcCnt = Object.values(s).filter(Boolean).length;
      const yTxt = f.yearMode === 'ABS' ? `${f.yearMin || '?'}~${f.yearMax || '?'}生` : (f.yearMode === 'REL' ? `年${f.relMin}~${f.relMax}` : '單年/依源');
      return `<tr>
        <td><strong>${escHtml(p.name)}</strong>${p.builtIn ? ' <span class="badge b-muted" style="font-size:9.5px">初始</span>' : ''}</td>
        <td class="muted" style="font-size:11px">${srcCnt || '全'}源｜${escHtml(yTxt)}｜${escHtml(p.sysFilter)}｜預篩${f.preCap || 320}</td>
        <td style="text-align:center;white-space:nowrap">
          <button type="button" class="btn sm primary pm-overwrite" data-pid="${escHtml(p.id)}" title="以目前畫面海選條件覆蓋此組">💾覆蓋</button>
          <button type="button" class="btn sm danger pm-del" data-pid="${escHtml(p.id)}">🗑️刪</button>
        </td>
      </tr>`;
    }).join('')}</tbody>
  </table></div>
  <div class="ctl-row" style="margin-top:8px;justify-content:space-between">
    <button type="button" class="btn sm warn" id="pmRestoreDef">↺ 還原 4 組預設範本</button>
    <button type="button" class="btn sm" id="pmDone">關閉</button>
  </div>`;
}

export function renderBloodlineStripHtml(bloodInv) {
  if (!bloodInv) return '';
  const chips = (bloodInv.sorted || []).slice(0, 9).map((x) => {
    const cls = x.count >= 4 ? 'b-danger' : (x.count === 1 ? 'b-sp' : 'b-muted');
    const wRef = bloodInv.includeWish ? x.wishCount : ((bloodInv.wishOnlyCounts && bloodInv.wishOnlyCounts.get(x.key)) || 0);
    const tip = `親系統 ${x.name}：已持有(在籍/現役/幼駒) ${x.ownedCount}匹${wRef > 0 ? `｜待買參考 ${wRef}匹` : ''}`;
    return `<span class="badge ${cls}" style="font-size:10px;padding:1px 5px" title="${escHtml(tip)}">${escHtml(x.name.slice(0, 5))} ${x.count}匹${x.count >= 4 ? '多' : ''}</span>`;
  }).join('');
  const scopeParts = [];
  if (bloodInv.excludedCullCount > 0) scopeParts.push(`排除清倉${bloodInv.excludedCullCount}`);
  if (!bloodInv.includeWish && bloodInv.excludedWishCount > 0) scopeParts.push(`不含待買${bloodInv.excludedWishCount}`);
  if (bloodInv.includeWish) scopeParts.push('含待買模擬');
  const scopeTxt = scopeParts.length ? `・${scopeParts.join('・')}` : '';
  return `<div class="prog-box" style="margin:5px 0 0;padding:5px 8px;font-size:11px;display:flex;align-items:center;gap:5px;flex-wrap:wrap"><strong>🧬 牧場親系統盤點(${bloodInv.totalMares}母${scopeTxt})：</strong>${chips || '<span class="muted">無已持有母馬</span>'}<label class="chk-lbl" style="margin-left:4px;font-size:10.5px;color:${bloodInv.includeWish ? 'var(--gold)' : 'var(--muted)'}" title="預設只計已持有且已出生母馬，勾選後才併入待買清單模擬"><input type="checkbox" id="mxBloodIncWish" ${bloodInv.includeWish ? 'checked' : ''} class="w-auto">含待買</label><span class="muted" style="font-size:10px">｜🟢空缺0匹+4分・🔵稀缺1匹+2分・🔴偏多≥4匹扣分</span></div>`;
}

function kdPillMv_(k) {
  const n = Number(k) || 0;
  if (n <= 0) return '<span class="kd-pill kd-muted">仔-</span>';
  const c = n >= 9 ? 'kd-gold' : (n >= 7 ? 'kd-teal' : (n === 6 ? 'kd-sky' : 'kd-muted'));
  return `<span class="kd-pill ${c}">仔${n}</span>`;
}

export function renderCellDetailBodyHtml(row, cell, opts = {}, ctx = APP) {
  const res = cell.res, simPack = opts.simPack || null;
  const isMasterPool = Boolean(opts.isMasterPool), canLock = Boolean(opts.canLock), sameLock = Boolean(opts.sameLock);
  const bInfo = row.bloodInfo, mi = row.meritInfo, sp = row.specialInfo;
  const sFn = formatHorseName(cell.sire, { owned: !cell.sire._isOutcross }, ctx);
  const mFn = formatHorseName(row.mare, { owned: !isMasterPool }, ctx);
  const sDisp = sFn.secondary ? `${sFn.primary} (${sFn.secondary})` : sFn.primary;
  const mDisp = mFn.secondary ? `${mFn.primary} (${mFn.secondary})` : mFn.primary;
  const futTxt = (row.futFoals || []).filter((f) => Number(f.subOutput || 0) >= 6).slice(0, 4).map((f) => {
    const ff = formatHorseName(f, { owned: false }, ctx);
    const kdTag = Number(f.subOutput || 0) > 0 ? `(仔${f.subOutput})` : '';
    return `${f.birthYear} ${escHtml(ff.primary)}${ff.secondary ? `(${escHtml(ff.secondary)})` : ''}${kdTag}`;
  }).join('、');

  return `<div class="card-hd"><div class="card-title">🔬 配種明細：${escHtml(sDisp)} × ${escHtml(mDisp)}</div><button type="button" class="btn sm" id="mxDetClose">✕</button></div>
<div class="prog-box" style="font-size:12px">
<div class="ctl-row" style="justify-content:space-between;margin:0 0 5px">
<div><strong>爆發力：<span style="font-size:18px;color:${res.forbidden ? 'var(--red)' : (res.explosion >= 29 ? 'var(--green)' : 'var(--accent)')}">${res.forbidden ? '⛔種付不可' : res.explosion}</span></strong>｜均SP:<strong style="color:#67e8f9">${res.estSpAvg || 0}</strong>｜近親 ${res.inbredPct}%/危${res.inbredDanger}</div>
<div style="display:flex;gap:4px;flex-wrap:wrap"><span class="badge b-purple">${escHtml(row.sourceBadge)}</span> <span class="badge b-ok">仔:${row.kodashi}</span> <span class="badge b-sp">${escHtml(row.sysLabel)}</span>${sp ? `<span class="badge b-ace">⭐${escHtml(sp.specialLabel)}</span>` : ''}${mi && mi.total > 0 ? `<span class="badge b-ace" title="${escHtml(mi.title)}">${escHtml(mi.badgeText)}</span>` : ''}${bInfo ? `<span class="badge ${bInfo.count === 0 ? 'b-ok' : (bInfo.count >= 4 ? 'b-danger' : 'b-muted')}">${escHtml(bInfo.parentName)}:${escHtml(bInfo.badgeText)}</span>` : ''}</div>
</div>
${simPack && simPack.deltaExplosion > 0 ? `<div class="sim-delta-line">🔮 模擬確立：現 <b>${simPack.baseExplosion}</b> ➜ 確立後 <b>${simPack.simExplosion}</b> (+${simPack.deltaExplosion}) ${escHtml(simPack.deltaItems.join(' '))}</div>` : ''}
<div style="margin-top:5px"><strong>配合理論明細：</strong><div class="bd-list" style="margin-top:4px">${(res.breakdown || []).map((b) => { const m = classifyBreakdownItem(b); return `<span class="bd-pill ${m.badgeCls}">${m.tier === 'high' ? '🔥 ' : (m.tier === 'mid' ? '⭐ ' : '')}${escHtml(b)}</span>`; }).join('') || '<span class="muted">基礎配對</span>'}</div></div>
${res.strippedShippuHit ? `<div style="margin-top:4px;color:var(--gold)">⚡ 已自動扣除疾風/稲妻假水分：${escHtml(res.strippedShippuHit.label)}</div>` : ''}
${(res.warnings || []).map((w) => `<div style="color:var(--red);margin-top:3px">⚠️ ${escHtml(w)}</div>`).join('')}
${futTxt ? `<div style="margin-top:4px;color:var(--gold)">🛡️ 未來史實駒：${futTxt}</div>` : ''}
</div>
<div class="ctl-row" style="margin-top:8px;justify-content:flex-end">
${canLock ? `<button type="button" class="btn sm ${sameLock ? 'warn' : 'success'}" id="mxDetLock">${sameLock ? '↩️ 取消今年配對' : '✅ 鎖定今年配這對'}</button>` : ''}
${isMasterPool ? '<button type="button" class="btn sm success" id="mxDetWish">＋待買</button><button type="button" class="btn sm gold" id="mxDetBuy">✅直買</button>' : ''}
<button type="button" class="btn sm" id="mxDetDone">關閉</button>
</div>`;
}

export function renderMatrixTableHtml(matrix, shownRows, opts = {}, ctx = APP) {
  const S_BDG = 'font-size:9.5px;padding:1px 4px', S_CTR = 'text-align:center';
  const localMarks = opts.localMarks || null, sentMap = opts.sentMap || {};
  const assignMap = opts.assignMap || {};
  const checkedRows = opts.checkedRows instanceof Set ? opts.checkedRows : new Set();
  const isMasterPool = Boolean(opts.isMasterPool), sortBy = opts.sortBy || 'max', sortDir = opts.sortDir || 'desc';
  const arr = (k) => sortBy === k ? (sortDir === 'desc' ? '▼' : '▲') : '';
  const sireCnt = (matrix.sireMeta || []).length;

  return `<div class="card" style="padding:6px"><div class="tbl-wrap"><table>
<thead><tr>
<th style="width:24px;${S_CTR}">☑</th>
<th>母馬 (來源/血統庫存/齡/仔/系)</th>
<th class="mx-th-sort" data-sk="max" style="cursor:pointer;${S_CTR}" title="依最高爆發排序">最高${arr('max')}</th>
<th class="mx-th-sort" data-sk="avg" style="cursor:pointer;${S_CTR}" title="依平均爆發排序">平均${arr('avg')}</th>
${(matrix.sireMeta || []).map((sm, si) => {
    const bd = buildSireBadgeLabel(sm.sire, localMarks);
    const sFn = formatHorseName(sm.sire, { owned: !sm.sire._isOutcross }, ctx);
    const sTip = `${sFn.primary}${sFn.secondary ? ` (${sFn.secondary})` : ''}`;
    return `<th class="mx-th-sort" data-sk="sire:${si}" style="${S_CTR};cursor:pointer;white-space:nowrap" title="點擊依 ${escHtml(sTip)} 排序｜${escHtml(bd.prefix)}${escHtml(bd.yrTag)}｜${escHtml(sm.sire.note || '')}"><div style="font-size:9.5px;opacity:.75">${escHtml(bd.prefix)}${escHtml(bd.yrTag)}</div>${escHtml(sm.shortName)}${arr(`sire:${si}`)}</th>`;
  }).join('')}
<th>自/外 TOP</th><th>標記/動作</th>
</tr></thead>
<tbody>${shownRows.map((r, ri) => {
    const srcCls = (r.sourceKind === 'BROOD' || r.sourceKind === 'RACE_RETIRING') ? 'b-warn'
      : (r.sourceKind === 'SH' ? 'b-ace' : (r.sourceKind === 'RACE_RETIRED' ? 'b-sp' : (r.sourceKind.startsWith('RACE') ? 'b-purple' : 'b-muted')));
    const bi = r.bloodInfo, mi = r.meritInfo, sp = r.specialInfo;
    const bCls = !bi ? 'b-muted' : (bi.count === 0 ? 'b-ok' : (bi.count === 1 ? 'b-sp' : (bi.count >= 4 ? 'b-danger' : 'b-muted')));
    const cdTxt = formatMareAgeMeta(r.retCd, ctx);
    const asg = !isMasterPool ? assignMap[r.rowKey] : null;
    const asgShort = asg ? stripRanchPrefix(asg.sireName || '', ctx).slice(0, 5) : '';
    const nameHtml = formatHorseNameHtml(r.mare, { owned: !isMasterPool, withTts: true }, ctx);
    const bTip = bi ? `牧場同親系統(${bi.parentName})已持有母馬數${bi.wishRefCount ? `（另待買${bi.wishRefCount}匹不扣分）` : ''}；勾選列會即時+1` : '';
    return `<tr>
<td style="${S_CTR}"><input type="checkbox" class="mx-row-chk w-auto" data-rk="${escHtml(r.rowKey)}" ${checkedRows.has(r.rowKey) ? 'checked' : ''}></td>
<td><div class="wb-name-line"><strong style="color:var(--text)">${nameHtml}</strong>${kdPillMv_(r.kodashi)}<span class="badge ${srcCls}" style="${S_BDG}">${escHtml(r.sourceBadge)}</span>${r.intakeBadge ? ` <span class="badge ${escHtml(r.intakeClass || 'b-muted')}" style="${S_BDG}" title="${escHtml(r.intakeTitle || '')}">${escHtml(r.intakeBadge)}</span>` : ''}${asg ? ` <span class="badge b-ok" style="${S_BDG}" title="已鎖定配對：${escHtml(asg.sireName)}">🔒已配:${escHtml(asgShort)}</span>` : ''}${sp ? ` <span class="badge b-ace" style="${S_BDG}">⭐${escHtml(sp.specialLabel)}</span>` : ''}${mi && mi.total > 0 ? ` <span class="badge b-ace" style="${S_BDG}" title="${escHtml(mi.title)}">${escHtml(mi.badgeText)}</span>` : ''}${mi && mi.needsDaughter ? ` <span class="badge b-warn" style="${S_BDG}" title="尚無留用直女，建議留1-2匹直女延續名牝系">🌱缺直女延系</span>` : ''}${bi ? ` <span class="badge ${bCls} mx-bld-bdg" data-psys="${escHtml(bi.parentKey)}" data-base="${bi.count}" style="${S_BDG}" title="${escHtml(bTip)}">${escHtml(bi.badgeText)}</span>` : ''}${r.inRanchStatus && isMasterPool ? ` <span class="badge ${r.inRanchStatus === '待買清單' ? 'b-warn' : 'b-ok'}" style="${S_BDG}">${r.inRanchStatus === '待買清單' ? '已待買' : '已在籍'}</span>` : ''}${sentMap[r.rowKey] ? ` <span class="badge b-ok" style="${S_BDG}">✅AI</span>` : ''}</div><div class="muted" style="font-size:10px">${r.mare.birthYear || '?'}・${r.region}｜${cdTxt}｜${escHtml(r.sysLabel)}｜計${r.fit3}｜${escHtml(r.stateStr)}</div></td>
<td style="${S_CTR};font-weight:800;color:${r.maxExp >= 29 ? 'var(--green)' : (r.maxExp >= 26 ? 'var(--accent)' : 'var(--text)')}">${r.maxExp || '-'}<div style="font-size:9.5px;color:#67e8f9">均${r.maxEstSp || '-'}</div></td>
<td style="${S_CTR};font-weight:700;color:${r.avgExp >= 27 ? 'var(--gold)' : 'var(--text)'}">${r.avgExp || '-'}</td>
${r.cells.map((c, ci) => {
      if (c.res.forbidden) return `<td class="mx-cell-det" data-ri="${ri}" data-ci="${ci}" style="${S_CTR};color:var(--muted);cursor:pointer">-</td>`;
      const ex = c.res.explosion, bad = c.res.hasBlockedST || c.res.hasFutureSTShift;
      const isLockedCell = Boolean(asg && asg.sireName === c.sire.nameJp);
      const col = bad ? 'var(--red)' : (ex >= 29 ? 'var(--green)' : (ex >= 26 ? 'var(--accent)' : 'var(--text)'));
      return `<td class="mx-cell-det" data-ri="${ri}" data-ci="${ci}" style="${S_CTR};cursor:pointer;font-weight:${ex >= 26 ? '800' : '500'};color:${col};${isLockedCell ? 'outline:2px solid var(--green);outline-offset:-2px;border-radius:4px;' : ''}" title="${escHtml(c.res.breakdown.join(' / '))}">${isLockedCell ? '🔒' : ''}${ex}${c.isSp2 ? '★' : ''}${c.res.isQualityTriple ? '🔥' : ''}${bad ? '🔴' : ''}</td>`;
    }).join('')}
<td style="font-size:10.5px;white-space:nowrap;font-weight:700;color:${r.outcrossSurpass ? 'var(--gold)' : 'var(--text)'}">${escHtml(r.topCode)}</td>
<td style="font-size:10.5px"><div>${escHtml(r.tags.join('、') || '-')}</div>${isMasterPool && !r.inRanchStatus ? `<button type="button" class="btn sm success mx-add-wish" data-ri="${ri}" style="margin-top:2px;padding:1px 5px;font-size:10px">＋待買</button>` : ''}</td>
</tr>`;
  }).join('') || `<tr><td colspan="${sireCnt + 6}" class="muted">目前母馬池無符合條件對象。</td></tr>`}</tbody>
${shownRows.length && matrix.sireStats && matrix.sireStats.length ? `<tfoot><tr style="background:rgba(56,189,248,0.08);font-size:10.5px;font-weight:700">
<td colspan="2">📊 軍團體檢（最高/平均/≥28數）</td><td colspan="2" style="${S_CTR}" class="muted">${matrix.rows.length}母</td>
${matrix.sireStats.map((st) => `<td style="${S_CTR};color:${st.orphanWarn ? 'var(--red)' : (st.cnt28 >= 3 ? 'var(--green)' : 'var(--text)')}" title="${st.orphanWarn ? '孤兒種馬：本池無≥26適配母馬' : `高${st.maxExp}/均${st.avgExp}/≥26:${st.cnt26}/≥28:${st.cnt28}`}"><div>${st.maxExp}/${st.avgExp}</div><div style="font-size:9.5px">${st.orphanWarn ? '⚠️缺母' : `≥28:${st.cnt28}`}</div></td>`).join('')}
<td colspan="2" class="muted">⚠️紅字=缺適配母馬</td>
</tr></tfoot>` : ''}
</table></div></div>`;
}
