// WP10 2026 V5.9.5 — Pure Zero-DOM Matrix HTML View Builders
// 新增共用 renderBuyThresholdBarHtml（供本輪模式與全量史實母馬庫共用雙軌仔出門檻）
import { APP } from './api.js';
import { escHtml } from './engine_dict.js';
import { formatHorseName, formatHorseNameHtml } from './engine_graph.js';
import { buildSireBadgeLabel, formatMareAgeMeta } from './engine_matrix.js';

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

export function renderBloodlineStripHtml(bloodInv) {
  if (!bloodInv || !bloodInv.totalMares) return '';
  const chips = bloodInv.sorted.slice(0, 9).map((x) => {
    const cls = x.count >= 4 ? 'b-danger' : (x.count === 1 ? 'b-sp' : 'b-muted');
    return `<span class="badge ${cls}" style="font-size:10px;padding:1px 5px" title="親系統 ${escHtml(x.name)}：在籍/現役/幼駒 ${x.ownedCount}匹 ＋ 待買 ${x.wishCount}匹">${escHtml(x.name.slice(0, 5))} ${x.count}匹${x.count >= 4 ? '多' : ''}</span>`;
  }).join('');
  const exclTxt = bloodInv.excludedCullCount > 0 ? `・已排除清倉${bloodInv.excludedCullCount}匹` : '';
  return `<div class="prog-box" style="margin:5px 0 0;padding:5px 8px;font-size:11px;display:flex;align-items:center;gap:5px;flex-wrap:wrap"><strong>🧬 牧場親系統血統盤點(${bloodInv.totalMares}母${exclTxt})：</strong>${chips}<span class="muted" style="font-size:10px">｜🟢空缺0匹+4分・🔵稀缺1匹+2分・🔴偏多≥4匹扣分</span></div>`;
}

export function renderCellDetailBodyHtml(row, cell, opts = {}, ctx = APP) {
  const res = cell.res, simPack = opts.simPack || null;
  const isMasterPool = Boolean(opts.isMasterPool), canLock = Boolean(opts.canLock), sameLock = Boolean(opts.sameLock);
  const bInfo = row.bloodInfo, mi = row.meritInfo, sp = row.specialInfo;
  const sFn = formatHorseName(cell.sire, { owned: !cell.sire._isOutcross }, ctx);
  const mFn = formatHorseName(row.mare, { owned: !isMasterPool }, ctx);
  const sDisp = sFn.secondary ? `${sFn.primary} (${sFn.secondary})` : sFn.primary;
  const mDisp = mFn.secondary ? `${mFn.primary} (${mFn.secondary})` : mFn.primary;
  const futTxt = (row.futFoals || []).slice(0, 4).map((f) => {
    const ff = formatHorseName(f, { owned: false }, ctx);
    return `${f.birthYear} ${escHtml(ff.primary)}${ff.secondary ? `(${escHtml(ff.secondary)})` : ''}`;
  }).join('、');

  return `<div class="card-hd"><div class="card-title">🔬 配種明細：${escHtml(sDisp)} × ${escHtml(mDisp)}</div><button type="button" class="btn sm" id="mxDetClose">✕</button></div>
<div class="prog-box" style="font-size:12px">
<div class="ctl-row" style="justify-content:space-between;margin:0 0 5px">
<div><strong>爆發力：<span style="font-size:18px;color:${res.forbidden ? 'var(--red)' : (res.explosion >= 29 ? 'var(--green)' : 'var(--accent)')}">${res.forbidden ? '⛔種付不可' : res.explosion}</span></strong>｜綜 ${res.compositeScore}｜近親 ${res.inbredPct}%/危${res.inbredDanger}</div>
<div style="display:flex;gap:4px;flex-wrap:wrap"><span class="badge b-purple">${escHtml(row.sourceBadge)}</span> <span class="badge b-ok">仔:${row.kodashi}</span> <span class="badge b-sp">${escHtml(row.sysLabel)}</span>${sp ? `<span class="badge b-ace">⭐${escHtml(sp.specialLabel)}</span>` : ''}${mi && mi.total > 0 ? `<span class="badge b-ace" title="${escHtml(mi.title)}">${escHtml(mi.badgeText)}</span>` : ''}${bInfo ? `<span class="badge ${bInfo.count === 0 ? 'b-ok' : (bInfo.count >= 4 ? 'b-danger' : 'b-muted')}">${escHtml(bInfo.parentName)}:${escHtml(bInfo.badgeText)}</span>` : ''}</div>
</div>
${simPack && simPack.deltaExplosion > 0 ? `<div class="sim-delta-line">🔮 模擬確立：現 <b>${simPack.baseExplosion}</b> ➜ 確立後 <b>${simPack.simExplosion}</b> (+${simPack.deltaExplosion}) ${escHtml(simPack.deltaItems.join(' '))}</div>` : ''}
<div style="margin-top:5px"><strong>配合理論明細：</strong>${(res.breakdown || []).map((b) => `<span class="badge b-muted" style="margin:2px">${escHtml(b)}</span>`).join('') || '基礎配對'}</div>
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
    const srcCls = r.sourceKind === 'BROOD' ? 'b-warn' : (r.sourceKind === 'SH' ? 'b-ace' : (r.sourceKind.startsWith('RACE') ? 'b-purple' : 'b-muted'));
    const bi = r.bloodInfo, mi = r.meritInfo, sp = r.specialInfo;
    const bCls = !bi ? 'b-muted' : (bi.count === 0 ? 'b-ok' : (bi.count === 1 ? 'b-sp' : (bi.count >= 4 ? 'b-danger' : 'b-muted')));
    const cdTxt = formatMareAgeMeta(r.retCd);
    const asg = !isMasterPool ? assignMap[r.rowKey] : null;
    const asgShort = asg ? String(asg.sireName || '').replace(/^アキラ/, '').slice(0, 5) : '';
    const nameHtml = formatHorseNameHtml(r.mare, { owned: !isMasterPool, withTts: true }, ctx);
    return `<tr>
<td style="${S_CTR}"><input type="checkbox" class="mx-row-chk w-auto" data-rk="${escHtml(r.rowKey)}" ${checkedRows.has(r.rowKey) ? 'checked' : ''}></td>
<td><strong style="color:var(--text)">${nameHtml}</strong> <span class="badge ${srcCls}" style="${S_BDG}">${escHtml(r.sourceBadge)}</span>${asg ? ` <span class="badge b-ok" style="${S_BDG}" title="已鎖定配對：${escHtml(asg.sireName)}">🔒已配:${escHtml(asgShort)}</span>` : ''}${sp ? ` <span class="badge b-ace" style="${S_BDG}">⭐${escHtml(sp.specialLabel)}</span>` : ''}${mi && mi.total > 0 ? ` <span class="badge b-ace" style="${S_BDG}" title="${escHtml(mi.title)}">${escHtml(mi.badgeText)}</span>` : ''}${mi && mi.needsDaughter ? ` <span class="badge b-warn" style="${S_BDG}" title="尚無留用直女，建議留1-2匹直女延續名牝系">🌱缺直女延系</span>` : ''}${bi ? ` <span class="badge ${bCls} mx-bld-bdg" data-psys="${escHtml(bi.parentKey)}" data-base="${bi.count}" style="${S_BDG}" title="牧場同親系統(${escHtml(bi.parentName)})現有母馬數(不含清倉)；勾選列會即時+1">${escHtml(bi.badgeText)}</span>` : ''}${r.inRanchStatus && isMasterPool ? ` <span class="badge ${r.inRanchStatus === '待買清單' ? 'b-warn' : 'b-ok'}" style="${S_BDG}">${r.inRanchStatus === '待買清單' ? '已待買' : '已在籍'}</span>` : ''}${sentMap[r.rowKey] ? ` <span class="badge b-ok" style="${S_BDG}">✅AI</span>` : ''}<div class="muted" style="font-size:10px">${r.mare.birthYear || '?'}・${r.region}｜${cdTxt}｜仔${r.kodashi}｜${escHtml(r.sysLabel)}｜計${r.fit3}｜${escHtml(r.stateStr)}</div></td>
<td style="${S_CTR};font-weight:800;color:${r.maxExp >= 29 ? 'var(--green)' : (r.maxExp >= 26 ? 'var(--accent)' : 'var(--text)')}">${r.maxExp || '-'}<div class="muted" style="font-size:9.5px">≥26:${r.cnt26}</div></td>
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
