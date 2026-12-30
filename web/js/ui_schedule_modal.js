/**
 * WP10 2026 V6.0 — 排程雙 Modal：
 * 1. openBrickScheduleModal(idx)：積木排程與同週換場 + 一鍵確認鎖定
 * 2. openActiveHorseModal(horse, idx)：改採 V6.0 極簡排程波次覆寫（自動/W1/W2/W3/W4/🌱養生），保留「已退役」判斷
 */

import { APP, gasCall, toast, openModalWithHistory, closeTopModal } from './api.js';
import {
  GRADES, SP_LIST, FIT_LIST, GROWTHS, SHUN_JI_SHO_LIST, DIST_LIST,
  ACTIVE_DENSITY_LIST, REGION_LIST
} from './engine_params.js';
import { escHtml, normKey, invalidateGraph } from './engine_graph.js';
import {
  SCHEDULE_OVERRIDE_LIST, isRetiredActiveHorse,
  buildTripleCrownGroups, isHorseEligibleForRace, hasWeekConflict, calcHorseScheduleStats
} from './engine_schedule.js';

function keepZeroInt(v, defVal) {
  if (v === '' || v === null || v === undefined) return defVal;
  const n = Number(v);
  return isNaN(n) ? defVal : n;
}

function syncActiveLocalSafe_(serverList, mode, targetKey, localObj) {
  if (!Array.isArray(serverList)) return;
  if (!APP.scheduleDirty) { APP.activeHorses = serverList; return; }
  const cur = Array.isArray(APP.activeHorses) ? APP.activeHorses.slice() : [];
  const tk = normKey(targetKey && targetKey.nameJp);
  const ty = Number(targetKey && targetKey.birthYear) || 0;
  const matchIdx = cur.findIndex((a) => normKey(a.nameJp) === tk && (!ty || Number(a.birthYear) === ty));
  if (mode === 'delete') {
    if (matchIdx >= 0) cur.splice(matchIdx, 1);
  } else {
    const fresh = serverList.find((a) => normKey(a.nameJp) === normKey(localObj.nameJp) && (!Number(localObj.birthYear) || Number(a.birthYear) === Number(localObj.birthYear))) || localObj;
    if (matchIdx >= 0) cur[matchIdx] = Object.assign({}, fresh);
    else cur.push(Object.assign({}, fresh));
  }
  APP.activeHorses = cur;
}

export function openBrickScheduleModal(idx, onUpdated) {
  const horse = APP.activeHorses[idx];
  if (!horse) return;
  const races = APP.races || [];
  const raceMap = new Map(races.map((r) => [r.name, r]));
  const tcGroups = buildTripleCrownGroups(races);
  const body = document.getElementById('editModalBody');
  let addReg = 'ALL', addGrade = 'G1', addQ = '';

  const getOtherUsedSet = () => {
    const set = new Set();
    (APP.activeHorses || []).forEach((h, i) => {
      if (i === idx || isRetiredActiveHorse(h)) return;
      (h.schedule || []).forEach((s) => set.add(typeof s === 'string' ? s : s.name));
    });
    return set;
  };

  const renderInner = () => {
    const usedOther = getOtherUsedSet();
    const st = calcHorseScheduleStats(horse, races);
    const curNames = new Set(st.items.map((x) => x.race.name));

    const addPool = races.filter((r) => {
      if (curNames.has(r.name)) return false;
      if (addReg !== 'ALL' && r.region !== addReg) return false;
      if (addGrade === 'G1' && r.grade !== 'G1' && r.grade !== 'Jpn1') return false;
      if (addGrade === 'G23' && r.grade !== 'G2' && r.grade !== 'G3') return false;
      if (addQ.trim() && !r.name.includes(addQ.trim())) return false;
      return isHorseEligibleForRace(horse, r, APP);
    }).slice(0, 35);

    body.innerHTML = `
    <div class="card-hd">
      <div class="card-title">🧱 積木排程與同週換場：${escHtml(horse.nameJp)} <span class="badge b-sp">${horse.age}歲${horse.sex}・${horse.origin}・${horse.minDist}-${horse.maxDist}m・芝${horse.turf} ダ${horse.dirt}</span></div>
      <button class="btn sm" id="bkClose">✕</button>
    </div>

    <div class="card" style="padding:8px 10px">
      <div class="ctl-row" style="margin-bottom:5px">
        <strong style="font-size:12px">套用 07 表範本：</strong>
        <select id="bkTplSel" style="max-width:270px">
          <option value="">-- 選擇 07 範本疊加 (${APP.ps5Templates.length}套) --</option>
          ${APP.ps5Templates.map((t) => `<option value="${escHtml(t.id)}" ${horse.templateId === t.id ? 'selected' : ''}>${escHtml(t.id)}｜${escHtml(t.name)} (${t.age}歲/${t.sex}/${t.track})</option>`).join('')}
        </select>
        <button class="btn sm primary" id="bkApplyTpl">📥 套用範本</button>
        <button class="btn sm danger" id="bkClearUnpin">🧹 清空未釘選</button>
        <label style="font-size:12px;display:inline-flex;gap:4px;align-items:center;color:${horse.locked ? 'var(--green)' : 'var(--muted)'}">
          <input type="checkbox" id="bkLockHorse" ${horse.locked ? 'checked' : ''} style="width:auto">🔒確認鎖定本馬排程
        </label>
      </div>
      <div style="font-size:11.5px;color:var(--muted);margin-bottom:4px">🏆 官方三冠一鍵原子疊加（金字=+4三冠資格）：</div>
      <div class="chip-bar">
        ${tcGroups.map((g, gi) => {
          const elig = g.races.filter((r) => isHorseEligibleForRace(horse, r, APP)).length;
          if (elig < Math.min(2, g.needCount)) return '';
          const hits = g.races.filter((r) => curNames.has(r.name)).length;
          return `<button class="chip ${hits >= g.needCount ? 'active' : ''} bk-add-tc" data-gi="${gi}" style="${g.eligible3C ? 'border-color:var(--gold)' : ''}">
            ${g.eligible3C ? '🏆' : '🎖️'} ${escHtml(g.name)} (${hits}/${g.needCount})
          </button>`;
        }).join('') || '<span class="muted">目前年齡/場地無可組官方三冠</span>'}
      </div>
    </div>

    <div class="card" style="padding:8px 10px">
      <div class="card-hd" style="margin-bottom:5px">
        <strong style="font-size:12.5px">📅 已排賽事清單（共 ${st.count} 場｜實質G1: ${st.effG1}｜${st.totalPrizeYi} 億）</strong>
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>月週</th><th>賽事</th><th>格/區/距</th><th>同週換場</th><th>釘 / 刪</th></tr></thead>
        <tbody>
          ${st.items.map(({ race, pinned }) => {
            const sameWk = races.filter((r) => r.absWeek === race.absWeek && r.name !== race.name && !curNames.has(r.name) && isHorseEligibleForRace(horse, r, APP));
            return `<tr>
              <td class="mono">${race.month}月${race.week}週</td>
              <td><strong>${escHtml(race.name)}</strong> ${race.eligible3C ? '<span class="badge b-warn">3冠</span>' : ''} ${usedOther.has(race.name) ? '<span class="badge b-danger">⚠️撞隊友</span>' : ''}</td>
              <td>${race.grade}/${race.region}/${race.distance}m</td>
              <td>${sameWk.length ? `<select class="bk-swap" data-old="${escHtml(race.name)}" style="font-size:11.5px;padding:3px 5px"><option value="">-- 換場(${sameWk.length}) --</option>${sameWk.map((sw) => `<option value="${escHtml(sw.name)}">${escHtml(sw.name)} [${sw.grade}/${sw.region}/${sw.distance}m${usedOther.has(sw.name) ? '⚠️撞' : ''}]</option>`).join('')}</select>` : '<span class="muted" style="font-size:11px">-</span>'}</td>
              <td style="white-space:nowrap">
                <button class="btn sm ${pinned ? 'warn' : ''} bk-pin" data-nm="${escHtml(race.name)}">${pinned ? '📌' : '📍'}</button>
                <button class="btn sm danger bk-del" data-nm="${escHtml(race.name)}">✕</button>
              </td>
            </tr>`;
          }).join('') || '<tr><td colspan="5" class="muted">目前尚未排定賽事。</td></tr>'}
        </tbody>
      </table></div>
    </div>

    <div class="card" style="padding:8px 10px">
      <div class="ctl-row">
        <strong style="font-size:12px">🔍 06 賽事總庫手動加賽：</strong>
        <select id="bkReg" style="width:auto">${['ALL', 'JP', 'EU', 'US', 'HK', 'UAE', 'OS'].map((x) => `<option value="${x}" ${addReg === x ? 'selected' : ''}>${x === 'ALL' ? '全6區' : x}</option>`).join('')}</select>
        <select id="bkGrd" style="width:auto"><option value="G1" ${addGrade === 'G1' ? 'selected' : ''}>G1/Jpn1</option><option value="G23" ${addGrade === 'G23' ? 'selected' : ''}>G2/G3</option><option value="ALL" ${addGrade === 'ALL' ? 'selected' : ''}>全部</option></select>
        <input type="text" id="bkQ" value="${escHtml(addQ)}" placeholder="搜尋賽名..." style="max-width:160px">
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:5px;max-height:140px;overflow-y:auto">
        ${addPool.map((r) => {
          const conf = hasWeekConflict(st.items.map((x) => x.race), r, horse, APP);
          const collide = usedOther.has(r.name);
          return `<button class="btn sm bk-add-one" data-nm="${escHtml(r.name)}" style="${collide ? 'border-color:var(--red)' : conf ? 'border-color:var(--gold)' : ''}">
            ＋ ${r.month}月${r.week}週 ${escHtml(r.name)} (${r.grade}/${r.region}${collide ? '⚠️撞' : conf ? '⏱️近' : ''})
          </button>`;
        }).join('') || '<span class="muted" style="font-size:11.5px">無符合條件之可加賽事。</span>'}
      </div>
    </div>

    <div class="ctl-row" style="justify-content:flex-end;margin:0">
      <button class="btn primary" id="bkSaveNow">💾 單列儲存排程回 05 表</button>
    </div>
    `;

    body.querySelector('#bkClose').addEventListener('click', () => { closeTopModal(false); onUpdated?.(); });
    body.querySelector('#bkReg').addEventListener('change', (e) => { addReg = e.target.value; renderInner(); });
    body.querySelector('#bkGrd').addEventListener('change', (e) => { addGrade = e.target.value; renderInner(); });
    body.querySelector('#bkQ').addEventListener('change', (e) => { addQ = e.target.value; renderInner(); });
    body.querySelector('#bkLockHorse').addEventListener('change', (e) => { horse.locked = e.target.checked; });

    body.querySelector('#bkClearUnpin').addEventListener('click', () => {
      horse.schedule = (horse.schedule || []).filter((s) => typeof s === 'object' && s.pinned);
      renderInner();
    });
    body.querySelector('#bkApplyTpl').addEventListener('click', () => {
      const tid = body.querySelector('#bkTplSel').value;
      const tpl = APP.ps5Templates.find((t) => t.id === tid);
      if (!tpl) return toast('請先選取 07 範本');
      horse.templateId = tid;
      const cur = (horse.schedule || []).filter((s) => typeof s === 'object' && s.pinned);
      const curSet = new Set(cur.map((s) => s.name));
      tpl.races.forEach((rn) => {
        const r = raceMap.get(rn);
        if (r && !curSet.has(rn) && isHorseEligibleForRace(horse, r, APP)) { cur.push({ name: r.name, absWeek: r.absWeek, pinned: false }); curSet.add(rn); }
      });
      cur.sort((a, b) => (a.absWeek || 0) - (b.absWeek || 0));
      horse.schedule = cur; renderInner();
      toast(`📥 已套用範本 ${tid}`);
    });
    body.querySelectorAll('.bk-add-tc').forEach((b) => b.addEventListener('click', () => {
      const grp = tcGroups[Number(b.dataset.gi)];
      if (!grp) return;
      const cur = [...(horse.schedule || [])];
      const curSet = new Set(cur.map((s) => typeof s === 'string' ? s : s.name));
      let added = 0;
      grp.races.forEach((r) => {
        if (!curSet.has(r.name) && isHorseEligibleForRace(horse, r, APP)) { cur.push({ name: r.name, absWeek: r.absWeek, pinned: true }); curSet.add(r.name); added++; }
      });
      cur.sort((a, b2) => (a.absWeek || 0) - (b2.absWeek || 0));
      horse.schedule = cur; renderInner();
      toast(`🏆 已疊加 ${grp.name}（新增 ${added} 場並自動釘選）`);
    }));
    body.querySelectorAll('.bk-pin').forEach((b) => b.addEventListener('click', () => {
      const nm = b.dataset.nm;
      horse.schedule = (horse.schedule || []).map((s) => {
        const obj = typeof s === 'string' ? { name: s, absWeek: (raceMap.get(s)?.absWeek || 0), pinned: false } : Object.assign({}, s);
        if (obj.name === nm) obj.pinned = !obj.pinned;
        return obj;
      });
      renderInner();
    }));
    body.querySelectorAll('.bk-del').forEach((b) => b.addEventListener('click', () => {
      horse.schedule = (horse.schedule || []).filter((s) => (typeof s === 'string' ? s : s.name) !== b.dataset.nm);
      renderInner();
    }));
    body.querySelectorAll('.bk-swap').forEach((sel) => sel.addEventListener('change', () => {
      const nr = raceMap.get(sel.value), oldName = sel.dataset.old;
      if (!nr) return;
      horse.schedule = (horse.schedule || []).map((s) => ((typeof s === 'string' ? s : s.name) === oldName) ? { name: nr.name, absWeek: nr.absWeek, pinned: true } : s);
      renderInner();
      toast(`🔄 已同週換場為 ${nr.name}（並自動釘選）`);
    }));
    body.querySelectorAll('.bk-add-one').forEach((b) => b.addEventListener('click', () => {
      const r = raceMap.get(b.dataset.nm);
      if (!r) return;
      horse.schedule = [...(horse.schedule || []), { name: r.name, absWeek: r.absWeek, pinned: true }].sort((a, b2) => (a.absWeek || 0) - (b2.absWeek || 0));
      renderInner();
    }));
    body.querySelector('#bkSaveNow').addEventListener('click', async () => {
      try {
        const res = await gasCall('upsertActiveHorse', { horse, originalKey: { nameJp: horse.nameJp, birthYear: horse.birthYear }, syncToRanch: false });
        syncActiveLocalSafe_(res.activeHorses, 'upsert', { nameJp: horse.nameJp, birthYear: horse.birthYear }, horse);
        closeTopModal(false); APP.emit('active');
        toast(`✅ 已儲存 ${horse.nameJp} 排程（若撞隊友請點頂部「🔧保留鎖定避讓重排」）`);
      } catch (err) { toast('❌ ' + err.message); }
    });
  };
  renderInner();
  openModalWithHistory('editModal', onUpdated);
}

export function openActiveHorseModal(horseObj = null, idx = -1) {
  const isNew = idx < 0;
  const origKey = isNew ? null : { nameJp: horseObj.nameJp, birthYear: horseObj.birthYear };
  const h = horseObj ? Object.assign({}, horseObj) : {
    nameJp: '', birthYear: APP.gameYear - 3, age: 3, sex: '牡', sireRaw: 'トキノミノル', origin: 'JP',
    speedGrade: 'A', shunpatsu: 'A', konjo: 'A', power: 'A', junan: 'A', seishin: 'A', kashikosa: 'A', kenko: 'A',
    turf: '◎', dirt: '△', shun: 5, ji: 5, sho: 4, minDist: 1600, maxDist: 2400, growth: '早め',
    role: '自動', density: '一般', debut2yoApproved: false, debut2yoWeek: '6月3週',
    locked: false, templateId: '', uniqueTrait: '', g1Wins: 0, schedule: [], note: ''
  };
  const opt = (arr, v) => {
    const sv = (v === null || v === undefined) ? '' : String(v);
    const full = (sv !== '' && !arr.includes(sv)) ? [sv, ...arr] : arr;
    return full.map((x) => `<option value="${escHtml(x)}" ${sv === x ? 'selected' : ''}>${escHtml(x)}</option>`).join('');
  };
  const roleChoices = isRetiredActiveHorse(h) ? [h.role, ...SCHEDULE_OVERRIDE_LIST] : SCHEDULE_OVERRIDE_LIST;
  const roleVal = isRetiredActiveHorse(h) ? h.role : (SCHEDULE_OVERRIDE_LIST.includes(h.role) ? h.role : '自動');
  const body = document.getElementById('editModalBody');
  const roAttr = !isNew ? 'readonly style="opacity:0.75;cursor:not-allowed"' : '';

  body.innerHTML = `
  <div class="card-hd">
    <div class="card-title">${isNew ? '➕ 手動新增現役賽馬 (05表)' : '✏️ 編輯現役馬全六角與波次：' + escHtml(h.nameJp)}</div>
    <div class="ctl-row" style="margin:0">
      <button class="btn sm gold" id="amMax79">⚡ 魔改79全S+</button>
      <button class="btn sm" id="amClose">✕</button>
    </div>
  </div>
  ${!isNew ? '<div class="muted" style="font-size:11px;margin-bottom:6px">🔒 改名或修正生年請由 01 牧場編輯或命名助手執行，自動聯動三表與後代（此處鎖定防 01/05 斷鍊）。</div>' : ''}
  <div class="grid-4">
    <div class="field"><label>馬名 *</label><input type="text" id="amName" value="${escHtml(h.nameJp)}" ${roAttr}></div>
    <div class="field"><label>生年</label><input type="number" id="amYr" value="${h.birthYear}" ${roAttr}></div>
    <div class="field"><label>年齡</label><input type="number" id="amAge" value="${h.age}"></div>
    <div class="field"><label>性別</label><select id="amSex">${opt(['牡', '牝'], h.sex)}</select></div>
    <div class="field"><label>父馬名</label><input type="text" id="amSire" value="${escHtml(h.sireRaw || '')}"></div>
    <div class="field"><label>排程波次覆寫</label><select id="amRole">${opt(roleChoices, roleVal)}</select></div>
    <div class="field"><label>廄舍國別 (JP/US/EU)</label><select id="amOrig">${opt(REGION_LIST, h.origin)}</select></div>
    <div class="field"><label>出賽密度</label><select id="amDens">${opt(ACTIVE_DENSITY_LIST, h.density)}</select></div>
    <div class="field"><label>SP速度</label><select id="amSP">${opt(SP_LIST, h.speedGrade)}</select></div>
    <div class="field"><label>瞬発</label><select id="amShunp">${opt(GRADES, h.shunpatsu)}</select></div>
    <div class="field"><label>根性</label><select id="amKonjo">${opt(GRADES, h.konjo)}</select></div>
    <div class="field"><label>パワー</label><select id="amPower">${opt(GRADES, h.power)}</select></div>
    <div class="field"><label>柔軟</label><select id="amJunan">${opt(GRADES, h.junan)}</select></div>
    <div class="field"><label>精神</label><select id="amSeish">${opt(GRADES, h.seishin)}</select></div>
    <div class="field"><label>賢さ</label><select id="amKashi">${opt(GRADES, h.kashikosa)}</select></div>
    <div class="field"><label>健康</label><select id="amKenko">${opt(GRADES, h.kenko)}</select></div>
    <div class="field"><label>芝 / ダ</label><div style="display:flex;gap:4px"><select id="amTurf">${opt(FIT_LIST, h.turf)}</select><select id="amDirt">${opt(FIT_LIST, h.dirt)}</select></div></div>
    <div class="field"><label>瞬 / 持 / 消</label><div style="display:flex;gap:3px"><select id="amShun">${opt(SHUN_JI_SHO_LIST, h.shun ?? 5)}</select><select id="amJi">${opt(SHUN_JI_SHO_LIST, h.ji ?? 5)}</select><select id="amSho">${opt(SHUN_JI_SHO_LIST, h.sho ?? 4)}</select></div></div>
    <div class="field"><label>最短 / 最長距離</label><div style="display:flex;gap:3px"><select id="amMinD">${opt(DIST_LIST, h.minDist || 1600)}</select><select id="amMaxD">${opt(DIST_LIST, h.maxDist || 2400)}</select></div></div>
    <div class="field"><label>成長型（含鍋底）</label><select id="amGrow">${opt(GROWTHS, h.growth)}</select></div>
    <div class="field"><label>已贏 G1 數</label><input type="number" step="0.5" id="amG1" value="${h.g1Wins || 0}"></div>
    <div class="field"><label>套用 07 範本</label><select id="amTpl"><option value="">自動</option>${APP.ps5Templates.map((t) => `<option value="${escHtml(t.id)}" ${h.templateId === t.id ? 'selected' : ''}>${escHtml(t.id)}-${escHtml(t.name)}</option>`).join('')}</select></div>
    <div class="field"><label>2歲核准 / 出道週</label><div style="display:flex;gap:5px;align-items:center"><input type="checkbox" id="am2yo" ${h.debut2yoApproved ? 'checked' : ''} style="width:auto"><input type="text" id="am2wk" value="${escHtml(h.debut2yoWeek || '6月3週')}"></div></div>
    <div class="field"><label>固有特性</label><input type="text" id="amTrait" value="${escHtml(h.uniqueTrait || '')}"></div>
  </div>
  <div class="ctl-row" style="margin-top:8px">
    <input type="text" id="amNote" value="${escHtml(h.note || '')}" placeholder="備註..." style="flex:1">
    <label style="font-size:12px;display:inline-flex;gap:4px;align-items:center"><input type="checkbox" id="amLock" ${h.locked ? 'checked' : ''} style="width:auto">🔒鎖定排程</label>
    <label style="font-size:12px;display:inline-flex;gap:4px;align-items:center"><input type="checkbox" id="amSync01" checked style="width:auto">🔄同步更新 01 表能力與區域</label>
  </div>
  <div class="ctl-row" style="justify-content:space-between;margin-top:10px">
    ${!isNew ? '<button class="btn danger" id="amDel">🗑️ 刪除現役馬 (05表)</button>' : '<span></span>'}
    <button class="btn primary" id="amSave">💾 單列 Upsert 儲存</button>
  </div>
  `;
  openModalWithHistory('editModal');

  body.querySelector('#amMax79').addEventListener('click', () => {
    body.querySelector('#amSP').value = '79';
    ['#amShunp', '#amKonjo', '#amPower', '#amJunan', '#amSeish', '#amKashi', '#amKenko'].forEach((id) => { body.querySelector(id).value = 'S+'; });
    const gSel = body.querySelector('#amGrow');
    if (!String(gSel.value).includes('鍋底')) gSel.value = gSel.value ? (gSel.value + '鍋底') : '早め鍋底';
    toast('⚡ 已套用魔改滿配：SP 79・7 項全 S+・鍋底！');
  });

  body.querySelector('#amClose').addEventListener('click', () => closeTopModal(false));
  body.querySelector('#amSave').addEventListener('click', async () => {
    const nm = body.querySelector('#amName').value.trim();
    if (!nm) return toast('請輸入馬名');
    const updated = Object.assign({}, h, {
      nameJp: isNew ? nm : h.nameJp,
      birthYear: isNew ? (Number(body.querySelector('#amYr').value) || (APP.gameYear - 3)) : h.birthYear,
      age: Number(body.querySelector('#amAge').value) || 3, sex: body.querySelector('#amSex').value,
      sireRaw: body.querySelector('#amSire').value.trim(), role: body.querySelector('#amRole').value,
      origin: body.querySelector('#amOrig').value, density: body.querySelector('#amDens').value,
      speedGrade: body.querySelector('#amSP').value, shunpatsu: body.querySelector('#amShunp').value,
      konjo: body.querySelector('#amKonjo').value, power: body.querySelector('#amPower').value,
      junan: body.querySelector('#amJunan').value, seishin: body.querySelector('#amSeish').value,
      kashikosa: body.querySelector('#amKashi').value, kenko: body.querySelector('#amKenko').value,
      turf: body.querySelector('#amTurf').value, dirt: body.querySelector('#amDirt').value,
      shun: keepZeroInt(body.querySelector('#amShun').value, 0),
      ji: keepZeroInt(body.querySelector('#amJi').value, 0),
      sho: keepZeroInt(body.querySelector('#amSho').value, 0),
      minDist: keepZeroInt(body.querySelector('#amMinD').value, 1600) || 1600,
      maxDist: keepZeroInt(body.querySelector('#amMaxD').value, 2400) || 2400,
      growth: body.querySelector('#amGrow').value, g1Wins: Number(body.querySelector('#amG1').value) || 0,
      templateId: body.querySelector('#amTpl').value, debut2yoApproved: body.querySelector('#am2yo').checked,
      debut2yoWeek: body.querySelector('#am2wk').value.trim(), uniqueTrait: body.querySelector('#amTrait').value.trim(),
      note: body.querySelector('#amNote').value.trim(), locked: body.querySelector('#amLock').checked
    });
    const sync01 = body.querySelector('#amSync01').checked;
    closeTopModal(false);
    try {
      const r = await gasCall('upsertActiveHorse', { horse: updated, originalKey: origKey, syncToRanch: sync01 });
      syncActiveLocalSafe_(r.activeHorses, 'upsert', origKey || { nameJp: updated.nameJp, birthYear: updated.birthYear }, updated);
      if (r.ranch) APP.ranch = r.ranch;
      invalidateGraph(); APP.emit('all');
      toast(`✅ 已儲存 ${updated.nameJp}${sync01 ? '（已同步 01 表）' : ''}`);
    } catch (err) { toast('❌ ' + err.message); }
  });

  body.querySelector('#amDel')?.addEventListener('click', async () => {
    if (!confirm(`確定自 05 現役表刪除 ${h.nameJp}？（保留 01 牧場表紀錄）`)) return;
    closeTopModal(false);
    try {
      const r = await gasCall('deleteActiveHorse', { nameJp: h.nameJp, birthYear: h.birthYear, alsoDeleteRanch: false });
      syncActiveLocalSafe_(r.activeHorses, 'delete', { nameJp: h.nameJp, birthYear: h.birthYear }, h);
      APP.emit('active');
      toast(`🗑️ 已刪除現役馬：${h.nameJp}`);
    } catch (err) { toast('❌ ' + err.message); }
  });
}
