/**
 * WP10 2026 V6.0.1 — Pure Zero-DOM Engine 3/3：engine_schedule.js
 * 雙軸連動：8大角色決定波次(王牌→W1、備援/副系/獨苗/建系→W2、洗血/珍藏/未設→W3、清倉→W4)，
 * 同波次內依 5 階印記(★◎◯▲△)細排搶賽優先序！保留 05 表極簡覆寫(自動/W1-W4/🌱養生)與「已退役」保護。
 */
import { APP } from './api.js';
import { normKey, isAceHorse } from './engine_dict.js';
import { getSchedParam, calcFounderGeneration } from './engine_graph.js';
import { MARK_RANK, getHorseMark } from './engine_filter_sort.js';
import { getRoleFromNote } from './engine_strategy.js';

export const SCHEDULE_OVERRIDE_LIST = ['自動', 'W1', 'W2', 'W3', 'W4', '🌱養生'];

export const ROLE_WAVE = {
  'W1': 1, 'W2': 2, 'W3': 3, 'W4': 4, 'W5': 5, '🌱養生': 5,
  '👑主力王牌': 1, '🔥魔改異質種馬': 2, '💎魔改史實母馬': 3,
  '🛡️次等支線': 3, '💰賺錢提款': 4, '🌱育成養生': 5
};

const RANCH_ROLE_TO_WAVE = {
  '王牌': 1, '備援': 2, '副系': 2, '獨苗': 2, '建系': 2,
  '洗血': 3, '珍藏': 3, '清倉': 4
};

export function isRetiredActiveHorse(horse) {
  return Boolean(horse && String(horse.role || '').includes('已退役'));
}

function findRanchPair_(horse, ctx = APP) {
  if (!horse || !horse.nameJp || !Array.isArray(ctx && ctx.ranch)) return null;
  const nk = normKey(horse.nameJp), yr = Number(horse.birthYear) || 0;
  return ctx.ranch.find((r) => r && normKey(r.nameJp) === nk && (!yr || Number(r.birthYear) === yr)) || null;
}

export function resolveActiveHorseWave(horse, ranchRecord = null, ctx = APP) {
  if (!horse) return { wave: 3, markRank: 0, manual: false, retired: false, label: 'W3', overrideVal: '自動' };
  const rawRole = String(horse.role || '').trim();
  if (rawRole.includes('已退役')) return { wave: 9, markRank: 0, manual: true, retired: true, label: '已退役', overrideVal: rawRole };

  const m01 = ranchRecord || findRanchPair_(horse, ctx);
  const mk = getHorseMark(m01) || getHorseMark(horse);
  const markRank = MARK_RANK[mk] || 0;

  if (rawRole === 'W1') return { wave: 1, markRank, manual: true, retired: false, label: 'W1(手動)', overrideVal: 'W1' };
  if (rawRole === 'W2') return { wave: 2, markRank, manual: true, retired: false, label: 'W2(手動)', overrideVal: 'W2' };
  if (rawRole === 'W3') return { wave: 3, markRank, manual: true, retired: false, label: 'W3(手動)', overrideVal: 'W3' };
  if (rawRole === 'W4') return { wave: 4, markRank, manual: true, retired: false, label: 'W4(手動)', overrideVal: 'W4' };
  if (rawRole === '🌱養生' || rawRole === 'W5' || rawRole === '🌱育成養生') {
    return { wave: 5, markRank, manual: true, retired: false, label: '🌱養生', overrideVal: '🌱養生' };
  }

  const rTag = getRoleFromNote(m01 && m01.note) || getRoleFromNote(horse.note);
  if (rTag && RANCH_ROLE_TO_WAVE[rTag]) {
    const w = RANCH_ROLE_TO_WAVE[rTag];
    return { wave: w, markRank, manual: false, retired: false, label: `自動:W${w}(${rTag})`, overrideVal: '自動' };
  }
  if (isAceHorse(m01) || String(horse.note || '').includes('[👑主力]')) {
    return { wave: 1, markRank, manual: false, retired: false, label: '自動:W1(👑主力)', overrideVal: '自動' };
  }
  if (rawRole && ROLE_WAVE[rawRole]) {
    const w = ROLE_WAVE[rawRole];
    return { wave: w, markRank, manual: false, retired: false, label: `W${w}(${rawRole.slice(0, 4)})`, overrideVal: '自動' };
  }
  return { wave: 3, markRank, manual: false, retired: false, label: '自動:W3', overrideVal: '自動' };
}

export function parseWeekStr(str) {
  const m = String(str || '').match(/(\d+)\s*月\s*(\d+)\s*週/);
  if (!m) return 0;
  return (parseInt(m[1], 10) - 1) * 4 + parseInt(m[2], 10);
}

export function buildTripleCrownGroups(races = []) {
  const map = new Map();
  races.forEach((r) => {
    if (!r.series) return;
    r.series.split('/').map((x) => x.trim()).filter(Boolean).forEach((sName) => {
      if (!map.has(sName)) map.set(sName, { name: sName, eligible3C: Boolean(r.eligible3C), races: [] });
      const g = map.get(sName);
      if (r.eligible3C) g.eligible3C = true;
      if (!g.races.some((x) => x.name === r.name)) g.races.push(r);
    });
  });
  const list = [];
  map.forEach((g) => {
    g.races.sort((a, b) => a.absWeek - b.absWeek);
    g.needCount = (g.races.length >= 4 && g.name.includes('マイル3冠')) ? 3 : Math.max(3, g.races.length);
    list.push(g);
  });
  return list.sort((a, b) => (b.eligible3C ? 1 : 0) - (a.eligible3C ? 1 : 0) || a.name.localeCompare(b.name, 'ja'));
}

export function isHorseEligibleForRace(horse, race, ctx = APP) {
  const age = Number(horse.age) || 3;
  const ageStr = String(race.ageStr || '');
  if (age === 2) {
    if (!horse.debut2yoApproved) return false;
    const defWk = (horse.origin === 'JP')
      ? getSchedParam('DEBUT_2YO_DEFAULT_JP', '6月3週', ctx)
      : getSchedParam('DEBUT_2YO_DEFAULT_US_EU', '9月2週', ctx);
    const minAbs = parseWeekStr(horse.debut2yoWeek || defWk) || 23;
    if (Number(race.absWeek) < minAbs) return false;
    if (!ageStr.includes('2')) return false;
  } else if (age === 3) {
    if (ageStr === '2' || ageStr.startsWith('2牝') || ageStr.startsWith('2牡')) return false;
    if (ageStr.startsWith('4')) return false;
  } else {
    if (ageStr === '2' || ageStr.startsWith('2牝') || ageStr.startsWith('2牡') || ageStr === '3' || ageStr.startsWith('3牝') || ageStr.startsWith('3牡')) return false;
  }

  if (ageStr.includes('牝') && !ageStr.includes('牡牝') && horse.sex !== '牝') return false;
  if (ageStr.includes('牡') && !ageStr.includes('牡牝') && horse.sex !== '牡') return false;

  const minD = Number(horse.minDist) || 1200;
  const maxD = Number(horse.maxDist) || 3200;
  if (race.distance < minD - 100 || race.distance > maxD + 100) return false;

  const isDirt = String(race.track || '').includes('ダ');
  const fit = isDirt ? String(horse.dirt || '×') : String(horse.turf || '◎');
  if (fit === '×' || fit === '△' || fit === '') return false;
  return true;
}

export function getHorseMaxRaces(horse, ctx = APP) {
  const wInfo = resolveActiveHorseWave(horse, null, ctx);
  if (wInfo.wave === 5) return Number(getSchedParam('MAX_RACES_LOOSE', 6, ctx));
  const overbook = Boolean(getSchedParam('FLEET_OVERBOOK_DELETE_MODE', true, ctx));
  const age = Number(horse.age) || 3;
  if (overbook) {
    if (age === 2) return Number(getSchedParam('FLEET_SWEEP_MAX_2YO', 6, ctx));
    if (age === 3) return Number(getSchedParam('FLEET_SWEEP_MAX_3YO', 22, ctx));
    return Number(getSchedParam('FLEET_SWEEP_MAX_4YO', 18, ctx));
  }
  if (age === 2) return Number(getSchedParam('MAX_RACES_2YO', 4, ctx));
  if (horse.density === '最密集') return Number(getSchedParam('MAX_RACES_DENSE', 14, ctx));
  if (horse.density === '寬鬆') return Number(getSchedParam('MAX_RACES_LOOSE', 6, ctx));
  return Number(getSchedParam('MAX_RACES_MEDIUM', 10, ctx));
}

export function hasWeekConflict(schedRaces, candidateRace, horse, ctx = APP) {
  const allow2 = Boolean(getSchedParam('ALLOW_2_CONSECUTIVE_RUNS', true, ctx));
  const dens = horse.density || '一般';
  const domGap = dens === '最密集' ? Number(getSchedParam('DENSITY_DENSE_DOMESTIC_GAP', 1, ctx))
    : (dens === '寬鬆' ? Number(getSchedParam('DENSITY_LOOSE_MIN_GAP', 3, ctx)) : Number(getSchedParam('DENSITY_MEDIUM_DOMESTIC_GAP', 2, ctx)));
  const ovGap = dens === '寬鬆' ? 3 : Number(getSchedParam('DENSITY_MEDIUM_OVERSEAS_GAP', 2, ctx));

  const sorted = [...schedRaces, candidateRace].sort((a, b) => a.absWeek - b.absWeek);
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0) {
      const prev = sorted[i - 1], cur = sorted[i];
      const diff = cur.absWeek - prev.absWeek;
      if (diff === 0) return true;
      const cross = prev.region !== cur.region;
      const req = cross ? Math.max(2, ovGap) : domGap;
      if (diff < req) {
        if (!cross && allow2 && diff === 1 && dens !== '寬鬆') {
          if (i >= 2 && (prev.absWeek - sorted[i - 2].absWeek) < 2) return true;
          if (i + 1 < sorted.length && (sorted[i + 1].absWeek - cur.absWeek) < 2) return true;
        } else return true;
      }
    }
    if (i >= 2 && (sorted[i].absWeek - sorted[i - 2].absWeek) <= 2) return true;
  }
  return false;
}

function scoreRaceForHorse(horse, race, useTendency, ctx = APP) {
  let sc = (Number(race.prize) || 0) / 1000;
  if (race.grade === 'G1') sc += 60;
  else if (race.grade === 'Jpn1') sc += 32;
  if (race.region && horse.origin && race.region === horse.origin) sc += 14;
  if (race.eligible3C) sc += Number(getSchedParam('WEIGHT_OFFICIAL_3C_ELIGIBLE', 120, ctx)) * 0.4;
  if (race.hasTrait) sc += Number(getSchedParam('WEIGHT_UNIQUE_TRAIT_RACE', 45, ctx));
  if (useTendency && race.tendency) {
    const t = String(race.tendency);
    if (t.includes('瞬')) sc += (Number(horse.shun || 5) * 2.5);
    if (t.includes('持')) sc += (Number(horse.ji || 5) * 2.5);
    if (t.includes('消')) sc += (Number(horse.sho || 4) * 2.5);
  }
  return sc;
}

export function detectScheduleCollisions(activeHorses = []) {
  const byRace = new Map();
  activeHorses.forEach((h, idx) => {
    if (isRetiredActiveHorse(h)) return;
    (h.schedule || []).forEach((s) => {
      const rn = typeof s === 'string' ? s : s.name;
      if (!rn) return;
      if (!byRace.has(rn)) byRace.set(rn, []);
      byRace.get(rn).push({ nameJp: h.nameJp, idx, locked: Boolean(h.locked), pinned: Boolean(typeof s === 'object' && s.pinned) });
    });
  });
  const collisions = [];
  byRace.forEach((list, raceName) => { if (list.length > 1) collisions.push({ raceName, horses: list }); });
  return collisions;
}

export function autoScheduleFourWaves(activeHorses, races, opts = {}, ctx = APP) {
  const g1Only = opts.g1Only !== undefined ? Boolean(opts.g1Only) : Boolean(getSchedParam('AUTO_SCHEDULE_G1_ONLY', true, ctx));
  const useTendency = opts.useTendency !== undefined ? Boolean(opts.useTendency) : true;
  const atomic3C = Boolean(getSchedParam('LOCK_OFFICIAL_3C_ATOMIC', true, ctx));

  const raceMap = new Map(races.map((r) => [r.name, r]));
  const usedNames = new Set();
  const working = new Map();

  activeHorses.forEach((h, idx) => {
    if (isRetiredActiveHorse(h) || !h.locked) return;
    const kept = [];
    (h.schedule || []).forEach((s) => {
      const rn = typeof s === 'string' ? s : s.name;
      const r = raceMap.get(rn);
      if (r) { kept.push({ race: r, pinned: Boolean(typeof s === 'object' && s.pinned) }); usedNames.add(r.name); }
    });
    working.set(idx, kept);
  });

  activeHorses.forEach((h, idx) => {
    if (isRetiredActiveHorse(h) || h.locked) return;
    const kept = [];
    (h.schedule || []).forEach((s) => {
      const rn = typeof s === 'string' ? s : s.name;
      const isPin = typeof s === 'object' && Boolean(s.pinned);
      const r = raceMap.get(rn);
      if (r && isPin && !usedNames.has(r.name)) { kept.push({ race: r, pinned: true }); usedNames.add(r.name); }
    });
    working.set(idx, kept);
  });

  const unlockedIdxs = activeHorses
    .map((h, i) => { const w = resolveActiveHorseWave(h, null, ctx); return { h, i, wave: w.wave, markRank: w.markRank }; })
    .filter(({ h }) => !h.locked && !isRetiredActiveHorse(h))
    .sort((a, b) => (a.wave - b.wave) || (b.markRank - a.markRank) || (Number(b.h.age) - Number(a.h.age)));

  const tryAdd = (idx, r) => {
    const h = activeHorses[idx];
    const cur = working.get(idx) || [];
    if (cur.length >= getHorseMaxRaces(h, ctx)) return false;
    if (usedNames.has(r.name)) return false;
    if (!isHorseEligibleForRace(h, r, ctx)) return false;
    if (hasWeekConflict(cur.map((x) => x.race), r, h, ctx)) return false;
    cur.push({ race: r, pinned: false });
    working.set(idx, cur);
    usedNames.add(r.name);
    return true;
  };

  if (atomic3C) {
    const tcGroups = buildTripleCrownGroups(races).filter((g) => g.eligible3C && g.races.length >= 3);
    unlockedIdxs.filter(({ wave }) => wave <= 2).forEach(({ h, i }) => {
      for (const tc of tcGroups) {
        const avail = tc.races.filter((r) => !usedNames.has(r.name) && isHorseEligibleForRace(h, r, ctx));
        if (avail.length < tc.needCount) continue;
        const pick = avail.slice(0, tc.needCount);
        const curRaces = (working.get(i) || []).map((x) => x.race);
        if (curRaces.length + pick.length > getHorseMaxRaces(h, ctx)) continue;
        let ok = true;
        const testArr = [...curRaces];
        for (const r of pick) { if (hasWeekConflict(testArr, r, h, ctx)) { ok = false; break; } testArr.push(r); }
        if (ok) pick.forEach((r) => tryAdd(i, r));
      }
    });
  }

  const pool = races.filter((r) => !g1Only || r.grade === 'G1' || r.grade === 'Jpn1');
  unlockedIdxs.filter(({ wave }) => wave === 3).forEach(({ h, i }) => {
    const cur = working.get(i) || [];
    if (cur.some((x) => x.race.grade === 'G1')) return;
    const easyG1 = pool.filter((r) => r.grade === 'G1' && !usedNames.has(r.name) && isHorseEligibleForRace(h, r, ctx))
      .sort((a, b) => (a.difficulty - b.difficulty) || (b.prize - a.prize));
    for (const r of easyG1) { if (tryAdd(i, r)) break; }
  });

  for (let round = 0; round < 14; round++) {
    let anyAdded = false;
    for (const { h, i } of unlockedIdxs) {
      const cur = working.get(i) || [];
      if (cur.length >= getHorseMaxRaces(h, ctx)) continue;
      const cands = pool.filter((r) => !usedNames.has(r.name) && isHorseEligibleForRace(h, r, ctx))
        .sort((a, b) => scoreRaceForHorse(h, b, useTendency, ctx) - scoreRaceForHorse(h, a, useTendency, ctx));
      for (const r of cands) { if (tryAdd(i, r)) { anyAdded = true; break; } }
    }
    if (!anyAdded) break;
  }

  working.forEach((arr, idx) => {
    arr.sort((a, b) => a.race.absWeek - b.race.absWeek);
    activeHorses[idx].schedule = arr.map((x) => ({ name: x.race.name, absWeek: x.race.absWeek, pinned: Boolean(x.pinned) }));
  });
  return activeHorses;
}

export function resolveCollisionsKeepLocked(activeHorses, races, opts = {}, ctx = APP) {
  const before = detectScheduleCollisions(activeHorses).length;
  autoScheduleFourWaves(activeHorses, races, opts, ctx);
  const after = detectScheduleCollisions(activeHorses);
  return { beforeCount: before, afterCount: after.length, remainingCollisions: after, activeHorses };
}

export function autoSeatZeroCollisionFleet(activeHorses, races, templates, ctx = APP) {
  const raceMap = new Map(races.map((r) => [r.name, r]));
  const usedTpls = new Set();
  const usedRaces = new Set();

  activeHorses.forEach((h) => {
    if (isRetiredActiveHorse(h)) return;
    if (h.locked) {
      if (h.templateId) usedTpls.add(h.templateId);
      (h.schedule || []).forEach((s) => usedRaces.add(typeof s === 'string' ? s : s.name));
    }
  });

  const unlocked = activeHorses
    .map((h, i) => { const w = resolveActiveHorseWave(h, null, ctx); return { h, i, wave: w.wave, markRank: w.markRank }; })
    .filter(({ h }) => !h.locked && !isRetiredActiveHorse(h))
    .sort((a, b) => (a.wave - b.wave) || (b.markRank - a.markRank) || (Number(b.h.age) - Number(a.h.age)));

  let seated = 0;
  unlocked.forEach(({ h, wave }) => {
    const isDirtOnly = (h.turf === '×' || h.turf === '△') && (h.dirt === '◎' || h.dirt === '○');
    const cands = templates.filter((t) => {
      if (usedTpls.has(t.id) || t.id === 'B02') return false;
      const ageOk = (t.age === String(h.age)) || (t.age === '4+' && Number(h.age) >= 4) || (t.age === '3+' && Number(h.age) >= 3);
      if (!ageOk) return false;
      if (t.sex !== '不限' && t.sex !== h.sex) return false;
      if (isDirtOnly && !String(t.track || '').includes('ダ')) return false;
      return true;
    }).sort((a, b) => {
      const aRolePts = a.role === h.role ? 100 : ((ROLE_WAVE[a.role] || 3) === wave ? 80 : 0);
      const bRolePts = b.role === h.role ? 100 : ((ROLE_WAVE[b.role] || 3) === wave ? 80 : 0);
      const aScore = aRolePts + (a.region === h.origin ? 25 : 0) + a.races.filter((rn) => { const r = raceMap.get(rn); return r && !usedRaces.has(rn) && isHorseEligibleForRace(h, r, ctx); }).length * 10;
      const bScore = bRolePts + (b.region === h.origin ? 25 : 0) + b.races.filter((rn) => { const r = raceMap.get(rn); return r && !usedRaces.has(rn) && isHorseEligibleForRace(h, r, ctx); }).length * 10;
      return bScore - aScore;
    });

    if (!cands.length) return;
    const best = cands[0];
    usedTpls.add(best.id);
    h.templateId = best.id;

    const kept = [];
    (h.schedule || []).forEach((s) => {
      if (typeof s === 'object' && s.pinned) {
        const r = raceMap.get(s.name);
        if (r && !usedRaces.has(r.name)) { kept.push({ race: r, pinned: true }); usedRaces.add(r.name); }
      }
    });
    const maxR = getHorseMaxRaces(h, ctx);
    best.races.forEach((rn) => {
      const r = raceMap.get(rn);
      if (!r || usedRaces.has(rn) || kept.length >= maxR) return;
      if (!isHorseEligibleForRace(h, r, ctx)) return;
      if (hasWeekConflict(kept.map((x) => x.race), r, h, ctx)) return;
      kept.push({ race: r, pinned: false });
      usedRaces.add(rn);
    });
    kept.sort((a, b) => a.race.absWeek - b.race.absWeek);
    h.schedule = kept.map((x) => ({ name: x.race.name, absWeek: x.race.absWeek, pinned: x.pinned }));
    seated++;
  });
  return { seated, activeHorses };
}

export function calcHorseScheduleStats(horse, races) {
  const raceMap = new Map(races.map((r) => [r.name, r]));
  const items = (horse.schedule || []).map((s) => {
    const rn = typeof s === 'string' ? s : s.name;
    const r = raceMap.get(rn);
    return r ? { race: r, pinned: Boolean(typeof s === 'object' && s.pinned) } : null;
  }).filter(Boolean).sort((a, b) => a.race.absWeek - b.race.absWeek);

  let g1 = 0, jpn1 = 0, g23 = 0, totalPrize = 0;
  const regions = new Set(), schedSet = new Set();
  items.forEach(({ race }) => {
    schedSet.add(race.name);
    if (race.grade === 'G1') g1++; else if (race.grade === 'Jpn1') jpn1++; else g23++;
    totalPrize += Number(race.prize || 0);
    if (race.region) regions.add(race.region);
  });

  const effG1 = g1 + jpn1 * 0.5;
  const tcGroups = buildTripleCrownGroups(races).filter((g) => g.eligible3C);
  const achieved3C = [], progress3C = [];
  tcGroups.forEach((tc) => {
    const hits = tc.races.filter((r) => schedSet.has(r.name)).length;
    if (hits >= tc.needCount) achieved3C.push(tc.name);
    else if (hits >= 2) progress3C.push(`${tc.name}(${hits}/${tc.needCount})`);
  });

  return { count: items.length, g1, jpn1, g23, effG1, totalPrizeYi: Number((totalPrize / 10000).toFixed(2)), regions: [...regions], achieved3C, progress3C, items };
}

export function calcHallOfFameProgress(horse, races) {
  const st = calcHorseScheduleStats(horse, races);
  const prevG1 = Number(horse.g1Wins || 0);
  const totalEffG1 = Number((prevG1 + st.effG1).toFixed(1));
  const target = 8;
  const remaining = Math.max(0, Number((target - totalEffG1).toFixed(1)));
  const pct = Math.min(100, Math.round((totalEffG1 / target) * 100));
  const ready = totalEffG1 >= target;
  const label = ready
    ? (horse.sex === '牡' ? '🏅達8勝金殿堂／滿額種馬就緒' : '🏅達8勝金殿堂／雙因子候選')
    : `距8勝金殿堂還差 ${remaining} 勝${Number(horse.age) === 3 && horse.sex === '牡' ? '（建議留4歲補滿）' : ''}`;
  return { prevG1, schedEffG1: st.effG1, totalEffG1, target, remaining, pct, ready, label };
}

export function buildTripleCrownTrophyWall(activeHorses = [], races = []) {
  const tcGroups = buildTripleCrownGroups(races).filter((g) => g.eligible3C);
  const live = activeHorses.filter((h) => !isRetiredActiveHorse(h));
  return tcGroups.map((tc) => {
    const runners = [];
    live.forEach((h) => {
      const set = new Set((h.schedule || []).map((s) => typeof s === 'string' ? s : s.name));
      const hits = tc.races.filter((r) => set.has(r.name)).length;
      if (hits >= tc.needCount) runners.push({ nameJp: h.nameJp, hits, done: true });
      else if (hits >= 1) runners.push({ nameJp: h.nameJp, hits, done: false });
    });
    runners.sort((a, b) => (b.done ? 1 : 0) - (a.done ? 1 : 0) || b.hits - a.hits);
    const top = runners[0] || null;
    return { name: tc.name, needCount: tc.needCount, raceNames: tc.races.map((r) => r.name), status: top && top.done ? 'done' : (top ? 'prog' : 'open'), top, runners };
  });
}

export function buildGantt52Weeks(horse, races, ctx = APP) {
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, entries: [] }));
  const { items } = calcHorseScheduleStats(horse, races);
  const grazeGap = Number(getSchedParam('AUTO_GRAZE_EMPTY_GAP_MIN', 4, ctx)) || 4;
  const stayGap = Number(getSchedParam('OVERSEAS_STAY_GAP_MAX', 4, ctx)) || 4;

  let prev = null;
  items.forEach(({ race, pinned }, schedIdx) => {
    const needFly = race.region && race.region !== horse.origin && (!prev || prev.region !== race.region || (race.absWeek - prev.absWeek) > stayGap);
    if (needFly && race.absWeek > 1) {
      const flyM = Math.max(1, Math.min(12, Math.ceil((race.absWeek - 1) / 4)));
      months[flyM - 1].entries.push({ type: 'fly', label: `✈️移動(${race.region})` });
    }
    if (prev && (race.absWeek - prev.absWeek) >= grazeGap) {
      const midW = Math.floor((prev.absWeek + race.absWeek) / 2);
      const gm = Math.max(1, Math.min(12, Math.ceil(midW / 4)));
      months[gm - 1].entries.push({ type: 'graze', label: '🌿放牧' });
    }
    const mIdx = Math.max(0, Math.min(11, (race.month || Math.ceil(race.absWeek / 4)) - 1));
    months[mIdx].entries.push({ type: 'race', race, pinned, schedIdx });
    prev = race;
  });
  return months;
}

export function calcPotBottomStaggeredRetire(activeHorses, races, ctx = APP) {
  const minG1 = Number(getSchedParam('RETIRE_3YO_MIN_G1', 6, ctx)) || 6;
  const cands = activeHorses
    .filter((h) => h.sex === '牝' && !isRetiredActiveHorse(h) && Number(h.age) >= 3)
    .map((h) => {
      const st = calcHorseScheduleStats(h, races);
      return { horse: h, isPotBottom: String(h.growth || '').includes('鍋底'), prevG1: Number(h.g1Wins || 0), schedEffG1: st.effG1, totalEffG1: Number(h.g1Wins || 0) + st.effG1 };
    })
    .filter((x) => x.totalEffG1 >= minG1)
    .sort((a, b) => (b.isPotBottom ? 1 : 0) - (a.isPotBottom ? 1 : 0) || (b.totalEffG1 - a.totalEffG1));
  return { soleRetire: cands.length > 0 ? cands[0] : null, deferList: cands.slice(1) };
}

export function calcFleetDashboardStats(ctx = APP) {
  const races = ctx.races || [];
  const tpls = ctx.ps5Templates || [];
  const actives = (ctx.activeHorses || []).filter((h) => !isRetiredActiveHorse(h));
  const raceMap = new Map(races.map((r) => [r.name, r]));

  const g1Total = races.filter((r) => r.grade === 'G1' || r.grade === 'Jpn1').length;
  const tplCovered = new Set();
  tpls.forEach((t) => (t.races || []).forEach((rn) => { if (raceMap.has(rn)) tplCovered.add(rn); }));

  const liveCovered = new Set();
  const regG1 = { JP: 0, EU: 0, US: 0 };
  let total3C = 0, totalPrizeWan = 0;

  actives.forEach((h) => {
    const st = calcHorseScheduleStats(h, races);
    total3C += st.achieved3C.length;
    totalPrizeWan += st.totalPrizeYi * 10000;
    st.items.forEach(({ race }) => {
      liveCovered.add(race.name);
      if ((race.grade === 'G1' || race.grade === 'Jpn1') && regG1[race.region] !== undefined) regG1[race.region]++;
    });
  });

  const regSires = { JP: 0, EU: 0, US: 0 };
  const founderRegSires = { JP: 0, EU: 0, US: 0 };
  (ctx.ranch || []).forEach((r) => {
    if (r.sex === '牡' && r.ranchStatus === '在籍中') {
      const reg = r.region || 'JP';
      if (regSires[reg] !== undefined) regSires[reg]++;
      if (founderRegSires[reg] !== undefined && calcFounderGeneration(r, ctx) >= 0) founderRegSires[reg]++;
    }
  });

  return {
    g1Total, tplCoveredCount: tplCovered.size, tplCoveragePct: g1Total ? Math.round((tplCovered.size / g1Total) * 100) : 0,
    liveCoveredCount: liveCovered.size, activeCount: actives.length, total3C,
    totalPrizeYi: Number((totalPrizeWan / 10000).toFixed(2)),
    targetG1: Number(getSchedParam('ANCESTOR_REGION_G1_TARGET', 5, ctx)) || 5,
    targetSires: Number(getSchedParam('ANCESTOR_REGION_SIRE_TARGET', 5, ctx)) || 5,
    regG1, regSires, founderRegSires
  };
}

export function buildPs5RotationCopyText(horse, races, ctx = APP) {
  const { items } = calcHorseScheduleStats(horse, races);
  const grazeGap = Number(getSchedParam('AUTO_GRAZE_EMPTY_GAP_MIN', 4, ctx)) || 4;
  const wInfo = resolveActiveHorseWave(horse, null, ctx);
  const lines = [
    `【PS5 ローテーション登錄表】${horse.nameJp} (${horse.age}歲${horse.sex}・${horse.origin}・${wInfo.label})`,
    `距離帶：${horse.minDist}-${horse.maxDist}m｜場地：芝${horse.turf} ダ${horse.dirt}｜共 ${items.length} 戰`,
    '----------------------------------------'
  ];
  let prev = null;
  items.forEach(({ race, pinned }, idx) => {
    if (prev && (race.absWeek - prev.absWeek) >= grazeGap) lines.push('  🌿 建議空檔放牧（回復疲勞／調子）');
    const fly = (race.region && race.region !== horse.origin && (!prev || prev.region !== race.region)) ? '✈️海外遠征 ' : '';
    lines.push(`${String(idx + 1).padStart(2, '0')}. ${race.month}月${race.week}週｜${fly}${race.name} [${race.grade}/${race.region}/${race.distance}m]${race.eligible3C ? ' 🏆3冠' : ''}${pinned ? ' 📌' : ''}`);
    prev = race;
  });
  return lines.join('\n');
}
