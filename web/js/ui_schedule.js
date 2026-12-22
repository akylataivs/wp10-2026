/**
 * WP10 2026 V5.0 PWA — 分頁 4：🏆 19 槽零撞場現役排程＆PS5 ローテーション
 * 修正重點：補齊「🔥魔改異質種馬」四波次定位、2 歲未核准/出道週門檻攔截、
 *           始祖三洲 G1 (5/5/5) 配額條、稀有毛色 🌈熱潮主力標記、一鍵複製 PS5 登錄表
 */

import { APP, gasCall, toast } from './api.js';
import { escHtml, normKey, getSchedParam, parseCoatInfo, renderCoatBadgesHtml } from './engine.js';

const S_STATE = {
  filterAge: 'ALL',
  showRetired: false
};

const ROLE_WAVE = {
  '👑主力王牌': 1,
  '🔥魔改異質種馬': 2,
  '💎魔改史實母馬': 3,
  '🛡️次等支線': 4,
  '💰賺錢提款': 4,
  '🌱育成養生': 5
};

function parseWeekStr(str) {
  const m = String(str || '').match(/(\d+)\s*月\s*(\d+)\s*週/);
  if (!m) return 0;
  return (parseInt(m[1], 10) - 1) * 4 + parseInt(m[2], 10);
}

function getCoatForActive(h) {
  const match = (APP.ranch || []).find((r) => normKey(r.nameJp) === normKey(h.nameJp) && Number(r.birthYear) === Number(h.birthYear));
  return match ? (match.coat || '') : '';
}

function isHorseEligibleForRace(horse, race) {
  const age = Number(horse.age) || 3;
  const ageStr = String(race.ageStr || '');
  // 2 歲出道門檻檢核（修正 V4.5.3 未攔截 2 歲未核准／早於出道週問題）
  if (age === 2) {
    if (!horse.debut2yoApproved) return false;
    const defWeek = (horse.origin === 'JP')
      ? getSchedParam('DEBUT_2YO_DEFAULT_JP', '6月3週')
      : getSchedParam('DEBUT_2YO_DEFAULT_US_EU', '9月2週');
    const minAbs = parseWeekStr(horse.debut2yoWeek || defWeek) || 23;
    if (race.absWeek < minAbs) return false;
    if (!ageStr.includes('2')) return false;
  } else if (age === 3) {
    if (ageStr.includes('2歳') || ageStr === '2') return false;
    if (ageStr.includes('4上') || ageStr === '4') return false;
  } else {
    if (ageStr.includes('2') || ageStr === '3' || ageStr === '3歳' || ageStr === '3牡' || ageStr === '3牝') return false;
  }

  if (ageStr.includes('牝') && horse.sex !== '牝') return false;
  if (ageStr.includes('牡') && horse.sex !== '牡') return false;

  const minD = Number(horse.minDist) || 1200;
  const maxD = Number(horse.maxDist) || 3200;
  if (race.distance < minD - 100 || race.distance > maxD + 100) return false;

  const isDirt = race.track === 'ダ' || race.track.includes('ダ');
  const fit = isDirt ? (horse.dirt || '×') : (horse.turf || '◎');
  if (fit === '×') return false;
  return true;
}

function hasWeekConflict(schedRaces, candidateRace, horse) {
  const allow2Consec = Boolean(getSchedParam('ALLOW_2_CONSECUTIVE_RUNS', getSchedParam('ALLOW_CONSECUTIVE_2_RACES', true)));
  const density = horse.density || '一般';
  const minDomGap = density === '最密集' ? 1 : (density === '寬鬆' ? 3 : 2);
  const minOvGap = density === '寬鬆' ? 3 : 2;

  for (const r of schedRaces) {
    const diff = Math.abs(r.absWeek - candidateRace.absWeek);
    if (diff === 0) return true;
    const crossRegion = r.region !== candidateRace.region;
    const reqGap = crossRegion ? minOvGap : minDomGap;
    if (diff < reqGap) {
      if (!crossRegion && allow2Consec && diff === 1 && density !== '寬鬆') {
        // 禁止 3 連闘：檢查是否已有相鄰第 3 場
        const streak = schedRaces.filter((x) => Math.abs(x.absWeek - candidateRace.absWeek) <= 2);
        if (streak.length >= 2) return true;
      } else {
        return true;
      }
    }
  }
  return false;
}

function autoScheduleFourWaves() {
  const raceMap = new Map((APP.races || []).map((r) => [r.name, r]));
  const g1Only = Boolean(getSchedParam('AUTO_SCHEDULE_G1_ONLY', getSchedParam('AUTO_FILL_G1_ONLY', true)));
  const usedRaceNames = new Set();

  // 先把已鎖定馬匹占用的賽事記錄下來
  (APP.activeHorses || []).forEach((h) => {
    if (String(h.role || '').includes('已退役')) return;
    if (h.locked) {
      (h.schedule || []).forEach((s) => usedRaceNames.add(typeof s === 'string' ? s : s.name));
    }
  });

  // 依四波次排序未鎖定馬匹
  const unlocked = (APP.activeHorses || [])
    .filter((h) => !h.locked && !String(h.role || '').includes('已退役'))
    .sort((a, b) => (ROLE_WAVE[a.role] || 4) - (ROLE_WAVE[b.role] || 4) || (Number(b.age) - Number(a.age)));

  const candidatePool = (APP.races || [])
    .filter((r) => !g1Only || r.grade === 'G1' || r.grade === 'Jpn1')
    .sort((a, b) => (b.eligible3C ? 1 : 0) - (a.eligible3C ? 1 : 0) || (b.prize - a.prize));

  unlocked.forEach((h) => {
    const maxR = h.age === 2
      ? Number(getSchedParam('FLEET_SWEEP_MAX_2YO', 6))
      : (h.age === 3 ? Number(getSchedParam('FLEET_SWEEP_MAX_3YO', 14)) : Number(getSchedParam('FLEET_SWEEP_MAX_4YO', 12)));
    const picked = [];

    // 若已指定 07 表 PS5 範本，優先嘗試填入範本內未撞場賽事
    if (h.templateId) {
      const tpl = (APP.ps5Templates || []).find((t) => t.id === h.templateId);
      if (tpl) {
        (tpl.races || []).forEach((rn) => {
          const r = raceMap.get(rn);
          if (r && !usedRaceNames.has(r.name) && isHorseEligibleForRace(h, r) && !hasWeekConflict(picked, r, h)) {
            picked.push(r);
            usedRaceNames.add(r.name);
          }
        });
      }
    }

    for (const r of candidatePool) {
      if (picked.length >= maxR) break;
      if (usedRaceNames.has(r.name)) continue;
      if (!isHorseEligibleForRace(h, r)) continue;
      if (hasWeekConflict(picked, r, h)) continue;
      picked.push(r);
      usedRaceNames.add(r.name);
    }

    picked.sort((a, b) => a.absWeek - b.absWeek);
    h.schedule = picked.map((r) => ({ name: r.name, absWeek: r.absWeek, month: r.month, week: r.week, grade: r.grade, region: r.region, distance: r.distance }));
  });
}

function buildPs5RotationCopyText(horse) {
  const raceMap = new Map((APP.races || []).map((r) => [r.name, r]));
  const items = (horse.schedule || []).map((s) => {
    const rn = typeof s === 'string' ? s : s.name;
    return raceMap.get(rn) || s;
  }).filter((r) => r && r.name).sort((a, b) => (a.absWeek || 0) - (b.absWeek || 0));

  const lines = [
    `【PS5 ローテーション登錄表】${horse.nameJp} (${horse.age}歲${horse.sex}・${horse.origin}・${horse.role})`,
    `距離帶：${horse.minDist}-${horse.maxDist}m｜場地：芝${horse.turf} ダ${horse.dirt}｜共 ${items.length} 戰`,
    '----------------------------------------'
  ];
  let prev = null;
  items.forEach((r, idx) => {
    if (prev && (r.absWeek - prev.absWeek) >= Number(getSchedParam('AUTO_GRAZE_EMPTY_GAP_MIN', 4))) {
      lines.push('   🌿 建議空檔放牧（回復疲勞／調子）');
    }
    const fly = (r.region && r.region !== horse.origin && (!prev || prev.region !== r.region)) ? '✈️海外遠征 ' : '';
    const c3 = r.eligible3C ? ' 🏆3冠' : '';
    lines.push(`${String(idx + 1).padStart(2, '0')}. ${r.month || '?'}月${r.week || '?'}週｜${fly}${r.name} [${r.grade}/${r.region}/${r.distance}m]${c3}`);
    prev = r;
  });
  return lines.join('\n');
}

function openActiveModal(horse, idx) {
  const modal = document.getElementById('editModal');
  const body = document.getElementById('editModalBody');
  const tpls = APP.ps5Templates || [];

  body.innerHTML = `
    <div class="card-hd">
      <div class="card-title">✏️ 編輯現役馬：${escHtml(horse.nameJp)}</div>
      <button class="btn sm" id="amClose">✕</button>
    </div>
    <div class="grid-3">
      <div class="field"><label>定位（含🔥魔改異質種馬）</label>
        <select id="amRole">${['👑主力王牌','🔥魔改異質種馬','💎魔改史實母馬','🛡️次等支線','💰賺錢提款','🌱育成養生','🎓已退役'].map((r) => `<option ${horse.role===r?'selected':''}>${r}</option>`).join('')}</select>
      </div>
      <div class="field"><label>廄舍國別</label>
        <select id="amOrig">${['JP','EU','US'].map((o) => `<option ${horse.origin===o?'selected':''}>${o}</option>`).join('')}</select>
      </div>
      <div class="field"><label>出賽密度</label>
        <select id="amDens">${['最密集','一般','寬鬆'].map((d) => `<option ${horse.density===d?'selected':''}>${d}</option>`).join('')}</select>
      </div>
      <div class="field"><label>最短 / 最長距離</label>
        <div style="display:flex;gap:4px">
          <input type="number" id="amMinD" value="${horse.minDist||1600}">
          <input type="number" id="amMaxD" value="${horse.maxDist||2400}">
        </div>
      </div>
      <div class="field"><label>芝 / ダ 適性</label>
        <div style="display:flex;gap:4px">
          <select id="amTurf">${['◎','○','▲','△','×'].map((x) => `<option ${horse.turf===x?'selected':''}>${x}</option>`).join('')}</select>
          <select id="amDirt">${['◎','○','▲','△','×'].map((x) => `<option ${horse.dirt===x?'selected':''}>${x}</option>`).join('')}</select>
        </div>
      </div>
      <div class="field"><label>已贏 G1 勝數</label><input type="number" id="amG1" value="${horse.g1Wins||0}"></div>
      <div class="field"><label>套用 07 表 PS5 範本 (${tpls.length} 套)</label>
        <select id="amTpl">
          <option value="">不指定（全自動）</option>
          ${tpls.map((t) => `<option value="${escHtml(t.id)}" ${horse.templateId===t.id?'selected':''}>${escHtml(t.id)} - ${escHtml(t.name)}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>2 歲新馬核准 / 出道週</label>
        <div style="display:flex;gap:6px;align-items:center">
          <input type="checkbox" id="am2yo" ${horse.debut2yoApproved?'checked':''} style="width:auto">
          <input type="text" id="am2wk" value="${escHtml(horse.debut2yoWeek||'6月3週')}" placeholder="如 6月3週">
        </div>
      </div>
      <div class="field"><label>鎖定排程</label>
        <label style="display:flex;align-items:center;gap:6px;padding:7px;background:var(--bg);border:1px solid var(--border);border-radius:8px">
          <input type="checkbox" id="amLock" ${horse.locked?'checked':''} style="width:auto"> 鎖定不被重排覆蓋
        </label>
      </div>
    </div>
    <div class="field" style="margin-top:8px"><label>備註</label><input type="text" id="amNote" value="${escHtml(horse.note||'')}"></div>
    <div class="ctl-row" style="margin-top:12px;justify-content:flex-end">
      <button class="btn warn" id="amRetire">🎓 退役並轉入 01 繁殖庫</button>
      <button class="btn primary" id="amSave">💾 儲存並同步 05/01 表</button>
    </div>
  `;
  modal.classList.add('open');

  body.querySelector('#amClose').addEventListener('click', () => modal.classList.remove('open'));
  body.querySelector('#amSave').addEventListener('click', async () => {
    Object.assign(APP.activeHorses[idx], {
      role: body.querySelector('#amRole').value,
      origin: body.querySelector('#amOrig').value,
      density: body.querySelector('#amDens').value,
      minDist: Number(body.querySelector('#amMinD').value) || 1600,
      maxDist: Number(body.querySelector('#amMaxD').value) || 2400,
      turf: body.querySelector('#amTurf').value,
      dirt: body.querySelector('#amDirt').value,
      g1Wins: Number(body.querySelector('#amG1').value) || 0,
      templateId: body.querySelector('#amTpl').value,
      debut2yoApproved: body.querySelector('#am2yo').checked,
      debut2yoWeek: body.querySelector('#am2wk').value.trim(),
      locked: body.querySelector('#amLock').checked,
      note: body.querySelector('#amNote').value.trim()
    });
    modal.classList.remove('open');
    try {
      const r = await gasCall('saveActive', { activeList: APP.activeHorses, syncHorse: APP.activeHorses[idx] });
      if (r.ranch) APP.ranch = r.ranch;
      APP.emit('active');
      toast(`✅ 已更新 ${horse.nameJp}`);
    } catch (err) { toast('❌ 儲存失敗：' + err.message); }
  });

  body.querySelector('#amRetire').addEventListener('click', async () => {
    if (!confirm(`確定讓 ${horse.nameJp} 退役並自動轉入 01 繁殖庫（在籍中）？`)) return;
    modal.classList.remove('open');
    try {
      const r = await gasCall('retireActive', { horse: APP.activeHorses[idx] });
      if (r.ranch) APP.ranch = r.ranch;
      if (r.activeHorses) APP.activeHorses = r.activeHorses;
      APP.emit('all');
      toast(`🎓 ${horse.nameJp} 已退役並轉入 01 表繁殖庫！`);
    } catch (err) { toast('❌ 退役轉入失敗：' + err.message); }
  });
}

export function renderSchedule() {
  const pane = document.getElementById('pane-schedule');
  if (!pane) return;

  const raceMap = new Map((APP.races || []).map((r) => [r.name, r]));
  const targetG1 = Number(getSchedParam('ANCESTOR_REGION_G1_TARGET', 5)) || 5;
  const regCounts = { JP: 0, EU: 0, US: 0 };

  (APP.activeHorses || []).forEach((h) => {
    if (String(h.role || '').includes('已退役')) return;
    (h.schedule || []).forEach((s) => {
      const r = raceMap.get(typeof s === 'string' ? s : s.name);
      if (r && (r.grade === 'G1' || r.grade === 'Jpn1') && regCounts[r.region] !== undefined) regCounts[r.region]++;
    });
  });

  const list = (APP.activeHorses || []).map((h, i) => ({ h, idx: i })).filter(({ h }) => {
    if (!S_STATE.showRetired && String(h.role || '').includes('已退役')) return false;
    if (S_STATE.filterAge !== 'ALL') {
      if (S_STATE.filterAge === '4+' && Number(h.age) < 4) return false;
      if (S_STATE.filterAge !== '4+' && Number(h.age) !== Number(S_STATE.filterAge)) return false;
    }
    return true;
  });

  pane.innerHTML = `
    <div class="card">
      <div class="card-hd">
        <div class="card-title">🏆 19 槽零撞場現役排程（${list.length} 匹・07 表 ${APP.ps5Templates.length} 套範本）</div>
        <div class="ctl-row" style="margin:0">
          <button class="btn primary" id="scAutoBtn">⚡ 四波次零撞場自動排滿</button>
          <button class="btn success" id="scSaveBtn">💾 回寫 05 現役表</button>
        </div>
      </div>
      <div class="grid-3" style="margin-bottom:10px">
        ${[['JP','🇯🇵 JP'],['EU','🇪🇺 EU'],['US','🇺🇸 US']].map(([k, lbl]) => {
          const c = regCounts[k], pct = Math.min(100, Math.round((c / targetG1) * 100));
          return `<div class="prog-box"><div style="display:flex;justify-content:space-between;font-size:12px"><span>始祖 ${lbl} G1</span><span class="badge ${c>=targetG1?'b-ok':'b-warn'}">${c}/${targetG1}</span></div><div class="prog-track"><div class="prog-fill ${c>=targetG1?'done':''}" style="width:${pct}%"></div></div></div>`;
        }).join('')}
      </div>
      <div class="chip-bar">
        ${[['ALL','全部年齡'],['2','2歲新馬'],['3','3歲主力'],['4+','4歲以上']].map(([k, lbl]) => `<button class="chip ${S_STATE.filterAge===k?'active':''}" data-sa="${k}">${lbl}</button>`).join('')}
        <label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;margin-left:8px"><input type="checkbox" id="scShowRet" ${S_STATE.showRetired?'checked':''} style="width:auto">顯示已退役</label>
      </div>
    </div>

    ${list.map(({ h, idx }) => {
      const coatStr = getCoatForActive(h);
      const ci = parseCoatInfo(coatStr);
      const sched = Array.isArray(h.schedule) ? h.schedule : [];
      return `<div class="card">
        <div class="card-hd">
          <div>
            <strong>${escHtml(h.nameJp)}</strong>
            <span class="badge b-sp">${h.age}歲${h.sex}</span>
            <span class="badge ${String(h.role||'').includes('異質')?'b-warn':'b-ok'}">${escHtml(h.role)}</span>
            <span class="badge" style="background:#1e293b">${escHtml(h.origin)}｜${h.minDist}-${h.maxDist}m｜芝${h.turf} ダ${h.dirt}</span>
            ${ci.isRare ? `${renderCoatBadgesHtml(coatStr)} <span class="badge b-coat-flashy">🌈熱潮主力</span>` : ''}
            ${h.locked ? '<span class="badge b-warn">🔒已鎖定</span>' : ''}
            ${h.age === 2 && !h.debut2yoApproved ? '<span class="badge b-danger">⛔2歲未核准出道</span>' : ''}
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            <button class="btn sm sc-copy" data-idx="${idx}">📋 複製PS5ローテ</button>
            <button class="btn sm sc-edit" data-idx="${idx}">✏️ 編輯</button>
          </div>
        </div>
        <div style="margin-top:4px">
          ${sched.length === 0
            ? '<span class="muted" style="font-size:12px">尚未排賽（點上方「⚡ 四波次零撞場自動排滿」或於編輯套用 07 表範本）。</span>'
            : sched.map((s, si) => {
                const rn = typeof s === 'string' ? s : s.name;
                const r = raceMap.get(rn) || s;
                return `<span class="race-pill ${r.grade==='G1'||r.grade==='Jpn1'?'g1':''}">
                  ${r.month||'?'}月${r.week||'?'}週 <strong>${escHtml(rn)}</strong> (${r.region||''}/${r.distance||''}m)
                  <span class="xbtn sc-del-r" data-idx="${idx}" data-si="${si}" title="刪除此賽">✕</span>
                </span>`;
              }).join('')
          }
        </div>
      </div>`;
    }).join('') || '<div class="card muted">目前 05 現役表無符合條件之馬匹。</div>'}
  `;

  pane.querySelectorAll('[data-sa]').forEach((b) => b.addEventListener('click', () => { S_STATE.filterAge = b.dataset.sa; renderSchedule(); }));
  pane.querySelector('#scShowRet')?.addEventListener('change', (e) => { S_STATE.showRetired = e.target.checked; renderSchedule(); });

  pane.querySelector('#scAutoBtn')?.addEventListener('click', () => {
    autoScheduleFourWaves();
    renderSchedule();
    toast('⚡ 已完成四波次零撞場排程！滿意請點「💾 回寫 05 現役表」');
  });

  pane.querySelector('#scSaveBtn')?.addEventListener('click', async () => {
    try {
      await gasCall('saveActive', { activeList: APP.activeHorses });
      APP.emit('active');
      toast('✅ 05 現役賽馬與排程已全部寫回雲端試算表');
    } catch (err) { toast('❌ 回寫失敗：' + err.message); }
  });

  pane.querySelectorAll('.sc-edit').forEach((b) => b.addEventListener('click', () => {
    const idx = Number(b.dataset.idx);
    openActiveModal(APP.activeHorses[idx], idx);
  }));

  pane.querySelectorAll('.sc-copy').forEach((b) => b.addEventListener('click', async () => {
    const h = APP.activeHorses[Number(b.dataset.idx)];
    const txt = buildPs5RotationCopyText(h);
    await navigator.clipboard.writeText(txt).catch(() => {});
    toast(`📋 已複製 ${h.nameJp} 的 PS5 ローテーション登錄清單！`);
  }));

  pane.querySelectorAll('.sc-del-r').forEach((el) => el.addEventListener('click', () => {
    const idx = Number(el.dataset.idx), si = Number(el.dataset.si);
    APP.activeHorses[idx].schedule.splice(si, 1);
    renderSchedule();
  }));
}

APP.onChange((reason) => {
  if (reason === 'all' || reason === 'bootstrap' || reason === 'active' || reason === 'tab:schedule') {
    renderSchedule();
  }
});
