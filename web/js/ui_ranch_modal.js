/**
 * WP10 2026 V6.0.7-P2 — 牧場三合一彈窗：
 * 1. openRanchModal(horse, idx)：41 欄全參數下拉化 + 3 格因子 + 白徴(そっくりさん+2)/名牝系(+3/+4)輕量標籤 + 同胎偵測與跨表原子改名
 * 2. openNamingModal(horse, opts)：2 歲入廄命名助手 + 共用 applyCascadeRenameResult_ 防洗白鎖與防蒸發排程
 * 3. openFoalModal(foal)：09_幼駒觀察庫編輯與刪除
 */

import { APP, gasCall, toast, openModalWithHistory, closeTopModal, speakHorseName } from './api.js';
import {
  GRADES, SP_LIST, FIT_LIST, GROWTHS, TEMPER_LIST, RUNNING_STYLE_LIST,
  SYS_FACTOR_LIST, ABILITY_FACTOR_LIST, SHUN_JI_SHO_LIST, VITALITY_LIST,
  DIST_LIST, SUB_OUTPUT_LIST, RANCH_STATUS_LIST, EDIT_LOCATION_LIST,
  RIVAL_BONUS_LIST, STALLION_TIER_LIST, FACILITY_TOP10_LIST, DRAMA_FACTOR_LIST,
  REGION_LIST, FOAL_STATUS_LIST,
  normalizeTemper, normalizeRunningStyle, parseFactorSlots, composeFactorSlots
} from './engine_params.js';
import {
  escHtml, normKey, ALL_10_COATS, normalizeCoatName, inferRegionFromCountry, buildGraphIndex,
  renderPedigreeTreeHtml, invalidateGraph, isAceHorse, toggleAceTagInNote,
  countPs5Chars, generateFoalNameSuggestions, formatHorseName, formatTemporaryFoalName, extractMasterHex7
} from './engine_graph.js';
import {
  WHITE_MARKING_OPTIONS, getWhiteMarkingFromNote, setWhiteMarkingInNote,
  isFamousMareLineFromNote, setFamousMareLineInNote
} from './engine_breeding.js';

const ARCHIVED_STATUS_SET = new Set(['舊檔封存', '已退役售出']);
const INVALID_DAM_KEYS = new Set(['不明', 'unknown', '未設定', 'なし', 'none', '繁殖牝馬', '自家母馬']);

export function findLiveSameFoalMatches(birthYear, damRaw, excludeKey = null, ctx = APP) {
  const y = Number(birthYear) || 0;
  const dk = normKey(damRaw);
  if (y <= 1800 || !dk || dk.length < 2 || INVALID_DAM_KEYS.has(dk)) return [];
  const exNk = excludeKey && excludeKey.nameJp ? normKey(excludeKey.nameJp) : '';
  const exY = excludeKey ? (Number(excludeKey.birthYear) || 0) : 0;
  return (ctx.ranch || []).filter((r) => {
    if (!r || !r.nameJp || ARCHIVED_STATUS_SET.has(String(r.ranchStatus || '').trim())) return false;
    if (exNk && normKey(r.nameJp) === exNk && (!exY || Number(r.birthYear) === exY)) return false;
    return Number(r.birthYear) === y && normKey(r.damRaw) === dk;
  });
}

function optHtml(list, val) {
  const sVal = (val === null || val === undefined) ? '' : String(val);
  const full = (sVal !== '' && !list.includes(sVal)) ? [sVal, ...list] : list;
  return full.map((x) => `<option value="${escHtml(x)}" ${sVal === x ? 'selected' : ''}>${x !== '' ? escHtml(x) : '-'}</option>`).join('');
}

export function applyCascadeRenameResult_(r, opts = {}, ctx = APP) {
  if (!r || typeof r !== 'object') return false;
  if (Array.isArray(r.ranch)) ctx.ranch = r.ranch;
  if (Array.isArray(r.foals)) ctx.foals = r.foals;
  if (ctx.revisions) {
    if (r.rev) ctx.revisions.ranch = r.rev;
    if (r.revRanch) ctx.revisions.ranch = r.revRanch;
    if (r.revActive) ctx.revisions.active = r.revActive;
  }
  let touchedMulti = Boolean(Array.isArray(r.foals));
  if (Array.isArray(r.activeHorses)) {
    touchedMulti = true;
    if (!ctx.scheduleDirty) {
      ctx.activeHorses = r.activeHorses;
    } else {
      const oldName = String(opts.oldName || r.renamedFrom || '').trim();
      const newName = String(opts.newName || '').trim();
      const oldY = Number(opts.oldBirthYear) || 0;
      const newY = Number(opts.newBirthYear) || oldY;
      const parentY = oldY || newY || 0;
      const oldK = normKey(oldName), newK = normKey(newName);
      const didRename = Boolean(oldK && newK && oldK !== newK);
      const didChangeYear = Boolean(oldY > 0 && newY > 0 && oldY !== newY);
      const curList = Array.isArray(ctx.activeHorses) ? ctx.activeHorses : [];
      let foundSelf = false;
      curList.forEach((a) => {
        if (oldK && normKey(a.nameJp) === oldK && (!oldY || Number(a.birthYear) === oldY)) {
          if (didRename) a.nameJp = newName;
          if (didChangeYear) { a.birthYear = newY; a.age = Math.max(2, Number(a.age || 2) + (oldY - newY)); }
          if (opts.region) a.origin = opts.region;
          foundSelf = true;
        }
        if (didRename && normKey(a.sireRaw) === oldK) {
          const childY = Number(a.birthYear) || 0;
          if (!parentY || childY === 0 || childY > parentY) a.sireRaw = newName;
        }
      });
      if (opts.promoteToActive && !foundSelf && newName) {
        const addedSelf = r.activeHorses.find((x) => normKey(x.nameJp) === newK && (!newY || Number(x.birthYear) === newY));
        if (addedSelf) curList.push(Object.assign({}, addedSelf));
      }
      ctx.activeHorses = curList;
    }
  }
  return touchedMulti;
}

export function openRanchModal(horseObj = null, idx = -1) {
  const isNew = idx < 0;
  const origKey = isNew ? null : { nameJp: horseObj.nameJp, birthYear: horseObj.birthYear };
  const h = horseObj ? Object.assign({}, horseObj) : {
    nameJp: '', birthYear: APP.gameYear, sex: '牝', sireRaw: '', damRaw: '',
    subOutput: 7, shun: 5, ji: 5, sho: 4, factorsRaw: '', valuationWan: 0,
    rivalBonus: '無', g1Offspring: 0, trackedOffspringSummary: '', note: '',
    ranchStatus: '在籍中', editLocation: '自家架空', hasTripleCrown: false,
    stallionFactorTier: '', femaleFamily: '', facilityTop10: '', vitality: 0, dramaFactor: '',
    spGrade: '', shunpatsu: '', konjo: '', junan: '', seishin: '', kashikosa: '', power: '', kenko: '',
    turf: '◎', dirt: '△', minDist: 1600, maxDist: 2400, growth: '早め', temper: '普通', runningStyle: '先行',
    region: 'JP', uniqueTrait: '', coat: ''
  };

  const facSlots = parseFactorSlots(h);
  let preservedExtraFactors = facSlots.extra.slice();
  const baseCoat = normalizeCoatName(h.coat, h);
  const aceChecked = isAceHorse(h);
  const curWhiteMark = getWhiteMarkingFromNote(h.note);
  const curFamousMare = isFamousMareLineFromNote(h.note);

  const sireOpts = [...new Set((APP.ranch || []).filter((x) => x.sex === '牡').map((x) => x.nameJp))];
  const damOpts = [...new Set((APP.ranch || []).filter((x) => x.sex === '牝').map((x) => x.nameJp))];
  const famOpts = [...new Set((APP.ranch || []).map((x) => String(x.femaleFamily || '').trim()).filter(Boolean))];

  const body = document.getElementById('editModalBody');
  body.innerHTML = `
    <div class="card-hd">
      <div class="card-title">${isNew ? '➕ 新增牧場馬匹 (41欄)' : '✏️ 編輯 41 欄：' + escHtml(h.nameJp)}</div>
      <div class="ctl-row" style="margin:0">
        <button class="btn sm gold" id="rmMax79" title="一鍵填入速度 79、7 項全 S+、早め鍋底">⚡ 魔改79全S+</button>
        <button class="btn sm warn" id="rmFillMaster" title="依馬名從 2.1 萬筆主庫帶入父母/仔出/距離/原SP與7項六角/毛色">🧬 帶入主庫</button>
        <button class="btn sm" id="rmClose">✕</button>
      </div>
    </div>
    <div id="rmSameFoalHint" style="display:none;margin-bottom:7px"></div>
    <datalist id="dlSires">${sireOpts.map((n) => `<option value="${escHtml(n)}">`).join('')}</datalist>
    <datalist id="dlDams">${damOpts.map((n) => `<option value="${escHtml(n)}">`).join('')}</datalist>
    <datalist id="dlFams">${famOpts.map((n) => `<option value="${escHtml(n)}">`).join('')}</datalist>
    <details class="acc" open>
      <summary>① 基本身分、日歐美區域、👑主力標記、毛色 (41欄) 與狀態</summary>
      <div class="grid-3" style="margin-top:7px">
        <div class="field"><label>${isNew ? '馬名 *' : '馬名 *（改名自動聯動三表與後代）'}</label><input type="text" id="rmName" value="${escHtml(h.nameJp)}"></div>
        <div class="field"><label>生年</label><input type="number" id="rmYear" value="${h.birthYear || APP.gameYear}"></div>
        <div class="field"><label>性別</label><select id="rmSex">${optHtml(['牝', '牡'], h.sex)}</select></div>
        <div class="field"><label>父馬名（自動聯結血統）</label><input type="text" id="rmSire" list="dlSires" value="${escHtml(h.sireRaw || '')}"></div>
        <div class="field"><label>母馬名（同生年＋同母自動認馬）</label><input type="text" id="rmDam" list="dlDams" value="${escHtml(h.damRaw || '')}"></div>
        <div class="field"><label>狀態標籤</label><select id="rmStatus">${optHtml(RANCH_STATUS_LIST, h.ranchStatus)}</select></div>
        <div class="field"><label>繫養地 / 區域（連動配種與賽程）</label><select id="rmReg">${optHtml(REGION_LIST, h.region || 'JP')}</select></div>
        <div class="field"><label>Edit 位置</label><select id="rmEdit">${optHtml(EDIT_LOCATION_LIST, h.editLocation)}</select></div>
        <div class="field"><label>毛色（41欄 AO・10大史實毛色）</label><select id="rmCoatBase">${optHtml(['', ...ALL_10_COATS], baseCoat)}</select></div>
        <div class="field"><label>自家主力標記（配種/牧場金框）</label>
          <label style="display:flex;align-items:center;gap:6px;padding:5px;background:rgba(251,191,36,0.12);border:1px solid var(--gold);border-radius:7px;cursor:pointer">
            <input type="checkbox" id="rmAce" ${aceChecked ? 'checked' : ''} style="width:auto"><span>👑 設為自家主力馬</span>
          </label>
        </div>
        <div class="field"><label>備註</label><input type="text" id="rmNote" value="${escHtml(h.note || '')}"></div>
      </div>
    </details>
    <details class="acc" open>
      <summary>② 剛性配種基因（仔出 / 瞬持消 / 3格因子 / 白徴 / 名牝 / 三冠 / 活力 / 牝系）</summary>
      <div class="grid-4" style="margin-top:7px">
        <div class="field"><label>動態推估仔出</label><select id="rmSub">${optHtml(SUB_OUTPUT_LIST, String(h.subOutput ?? 0))}</select></div>
        <div class="field"><label>瞬適</label><select id="rmShun">${optHtml(SHUN_JI_SHO_LIST, String(h.shun ?? 0))}</select></div>
        <div class="field"><label>持適</label><select id="rmJi">${optHtml(SHUN_JI_SHO_LIST, String(h.ji ?? 0))}</select></div>
        <div class="field"><label>消適</label><select id="rmSho">${optHtml(SHUN_JI_SHO_LIST, String(h.sho ?? 0))}</select></div>
        <div class="field"><label>系統因子 (SP/ST)</label><select id="rmFacSys">${optHtml(SYS_FACTOR_LIST, facSlots.sys)}</select></div>
        <div class="field"><label>能力因子 1</label><select id="rmFac1">${optHtml(ABILITY_FACTOR_LIST, facSlots.fac1)}</select></div>
        <div class="field"><label>能力因子 2</label><select id="rmFac2">${optHtml(ABILITY_FACTOR_LIST, facSlots.fac2)}</select></div>
        <div class="field"><label>宿敵繁殖獎勵</label><select id="rmRival">${optHtml(RIVAL_BONUS_LIST, h.rivalBonus || '無')}</select></div>
        <div class="field"><label>評價額/種付料(萬)</label><input type="number" id="rmVal" value="${h.valuationWan || 0}"></div>
        <div class="field"><label>種牡馬因子層級</label><select id="rmSF">${optHtml(STALLION_TIER_LIST, h.stallionFactorTier)}</select></div>
        <div class="field"><label>10傑 / 施設Lv</label><select id="rmTop10">${optHtml(FACILITY_TOP10_LIST, h.facilityTop10)}</select></div>
        <div class="field"><label>所屬牝系</label><input type="text" id="rmFam" list="dlFams" value="${escHtml(h.femaleFamily || '')}"></div>
        <div class="field"><label>ドラマ因子</label><select id="rmDrama">${optHtml(DRAMA_FACTOR_LIST, h.dramaFactor || '')}</select></div>
        <div class="field"><label>母馬活力 (0~10)</label><select id="rmVit">${optHtml(VITALITY_LIST, String(h.vitality ?? 0))}</select></div>
        <div class="field"><label>G1產駒數</label><input type="number" id="rmG1Off" value="${h.g1Offspring || 0}"></div>
        <div class="field"><label>官方三冠資格</label>
          <label style="display:flex;align-items:center;gap:6px;padding:5px;background:var(--panel-2);border-radius:7px">
            <input type="checkbox" id="rm3C" ${h.hasTripleCrown ? 'checked' : ''} style="width:auto"> 具三冠資格
          </label>
        </div>
        <div class="field"><label>臉部白徴（そっくりさん+2）</label><select id="rmWhiteMark">${optHtml(WHITE_MARKING_OPTIONS, curWhiteMark)}</select></div>
        <div class="field"><label>名牝系標記（+3/+4）</label>
          <label style="display:flex;align-items:center;gap:6px;padding:5px;background:rgba(56,189,248,0.12);border:1px solid var(--accent);border-radius:7px;cursor:pointer">
            <input type="checkbox" id="rmFamousMare" ${curFamousMare ? 'checked' : ''} style="width:auto"><span>🌟 屬名牝系</span>
          </label>
        </div>
      </div>
      <div id="rmFacExtraHint" style="margin-top:5px;font-size:11.5px;display:${preservedExtraFactors.length ? 'block' : 'none'}">
        <span class="badge b-warn">ℹ️ 保留額外因子：${escHtml(preservedExtraFactors.join(' '))}（存檔自動附回）</span>
      </div>
    </details>
    <details class="acc" open>
      <summary>③ 完整賽道能力（SP＋7 項六角、芝/ダ、距離帶、成長/気性/脚質、固有特性）</summary>
      <div class="grid-4" style="margin-top:7px">
        <div class="field"><label>SP</label><select id="rmSP">${optHtml(['', ...SP_LIST], h.spGrade)}</select></div>
        <div class="field"><label>瞬発力</label><select id="rmShunp">${optHtml(['', ...GRADES], h.shunpatsu)}</select></div>
        <div class="field"><label>勝負根性</label><select id="rmKonjo">${optHtml(['', ...GRADES], h.konjo)}</select></div>
        <div class="field"><label>柔軟性</label><select id="rmJunan">${optHtml(['', ...GRADES], h.junan)}</select></div>
        <div class="field"><label>精神力</label><select id="rmSeish">${optHtml(['', ...GRADES], h.seishin)}</select></div>
        <div class="field"><label>賢さ</label><select id="rmKashi">${optHtml(['', ...GRADES], h.kashikosa)}</select></div>
        <div class="field"><label>パワー</label><select id="rmPower">${optHtml(['', ...GRADES], h.power)}</select></div>
        <div class="field"><label>健康</label><select id="rmKenko">${optHtml(['', ...GRADES], h.kenko)}</select></div>
        <div class="field"><label>芝適性</label><select id="rmTurf">${optHtml(['', ...FIT_LIST], h.turf)}</select></div>
        <div class="field"><label>ダート適性</label><select id="rmDirt">${optHtml(['', ...FIT_LIST], h.dirt)}</select></div>
        <div class="field"><label>距離下限</label><select id="rmMinD">${optHtml(['', ...DIST_LIST], h.minDist ? String(h.minDist) : '')}</select></div>
        <div class="field"><label>距離上限</label><select id="rmMaxD">${optHtml(['', ...DIST_LIST], h.maxDist ? String(h.maxDist) : '')}</select></div>
        <div class="field"><label>成長型</label><select id="rmGrow">${optHtml(['', ...GROWTHS], h.growth)}</select></div>
        <div class="field"><label>気性</label><select id="rmTemp">${optHtml(['', ...TEMPER_LIST], normalizeTemper(h.temper))}</select></div>
        <div class="field"><label>脚質</label><select id="rmStyle">${optHtml(['', ...RUNNING_STYLE_LIST], normalizeRunningStyle(h.runningStyle))}</select></div>
        <div class="field"><label>固有特性</label><input type="text" id="rmTrait" value="${escHtml(h.uniqueTrait || '')}"></div>
      </div>
    </details>
    <details class="acc">
      <summary>④ 即時 PS5 血統樹預覽（隨父母欄位變動更新）</summary>
      <div id="rmPedPreview"></div>
    </details>
    <div class="ctl-row" style="margin-top:10px;justify-content:space-between">
      <div style="display:flex;gap:5px;flex-wrap:wrap">
        ${!isNew ? '<button class="btn warn" id="rmArchive" title="轉為舊檔封存，保留血統樹不斷鍊">📦 轉封存(保血統)</button>' : ''}
        ${!isNew ? '<button class="btn danger" id="rmDel">🗑️ 永久刪除</button>' : ''}
      </div>
      <button class="btn primary" id="rmSave">💾 單列 Upsert 儲存</button>
    </div>`;
  openModalWithHistory('editModal');

  let allowDupFoal = false;
  const refreshSameFoalHint = () => {
    const box = body.querySelector('#rmSameFoalHint');
    if (!box) return;
    if (!isNew) { box.style.display = 'none'; box.innerHTML = ''; return; }
    const nm = body.querySelector('#rmName').value.trim();
    const yr = Number(body.querySelector('#rmYear').value) || 0;
    const dam = body.querySelector('#rmDam').value.trim();
    const nameExact = nm && (APP.ranch || []).some((r) => normKey(r.nameJp) === normKey(nm) && Number(r.birthYear) === yr);
    if (nameExact) { box.style.display = 'none'; box.innerHTML = ''; return; }
    const hits = findLiveSameFoalMatches(yr, dam, origKey, APP);
    if (!hits.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
    box.style.display = 'block';
    if (hits.length === 1) {
      const ex = hits[0];
      box.innerHTML = `<div class="prog-box" style="border-color:var(--gold);font-size:11.5px;display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap"><span>🔄 <strong>偵測到同胎紀錄：</strong>「<b>${escHtml(ex.nameJp)}</b>」（${ex.birthYear}年・母:${escHtml(ex.damRaw)}・${escHtml(ex.ranchStatus)}）— 存檔將自動原地改名覆寫並保留原角色／印記！</span><label class="chk-lbl" style="font-size:11px"><input type="checkbox" id="rmForceNewFoal" ${allowDupFoal ? 'checked' : ''} class="w-auto">強制另存新列</label></div>`;
      box.querySelector('#rmForceNewFoal')?.addEventListener('change', (e) => { allowDupFoal = e.target.checked; });
    } else {
      box.innerHTML = `<div class="prog-box" style="border-color:var(--red);color:var(--red);font-size:11.5px">⚠️ 活馬區已有 ${hits.length} 筆同生年(${yr})＋同母馬(${escHtml(dam)})重複列：${escHtml(hits.map((x) => `${x.nameJp}(${x.ranchStatus})`).join('、'))}。</div>`;
    }
  };
  const updateExtraHint = () => {
    const el = body.querySelector('#rmFacExtraHint'); if (!el) return;
    if (preservedExtraFactors.length) { el.style.display = 'block'; el.innerHTML = `<span class="badge b-warn">ℹ️ 保留額外因子：${escHtml(preservedExtraFactors.join(' '))}（存檔自動附回）</span>`; }
    else { el.style.display = 'none'; el.innerHTML = ''; }
  };
  const refreshPed = () => {
    const tmp = { nameJp: body.querySelector('#rmName').value.trim() || '新馬', birthYear: Number(body.querySelector('#rmYear').value) || APP.gameYear, sireRaw: body.querySelector('#rmSire').value.trim(), damRaw: body.querySelector('#rmDam').value.trim() };
    body.querySelector('#rmPedPreview').innerHTML = renderPedigreeTreeHtml(tmp, APP);
    refreshSameFoalHint();
  };
  refreshPed();
  body.querySelector('#rmName').addEventListener('input', refreshSameFoalHint);
  body.querySelector('#rmSire').addEventListener('change', refreshPed);
  let _autoRmName = '';
  const syncRmTempName = () => {
    if (!isNew || body.querySelector('#rmStatus').value !== '幼駒') return;
    const d = body.querySelector('#rmDam').value.trim(), y = Number(body.querySelector('#rmYear').value) || APP.gameYear;
    const inp = body.querySelector('#rmName');
    if (d && (!inp.value.trim() || inp.value.trim() === _autoRmName)) { _autoRmName = formatTemporaryFoalName(d, y); inp.value = _autoRmName; }
  };
  body.querySelector('#rmYear').addEventListener('change', () => { syncRmTempName(); refreshSameFoalHint(); });
  body.querySelector('#rmStatus').addEventListener('change', () => { syncRmTempName(); refreshSameFoalHint(); });
  body.querySelector('#rmDam').addEventListener('change', () => {
    const damName = body.querySelector('#rmDam').value.trim();
    const damObj = (APP.ranch || []).find((x) => normKey(x.nameJp) === normKey(damName));
    if (damObj && damObj.femaleFamily && !body.querySelector('#rmFam').value.trim()) {
      body.querySelector('#rmFam').value = damObj.femaleFamily;
      toast(`🧬 已自動繼承母馬牝系：${damObj.femaleFamily}`);
    }
    syncRmTempName(); refreshPed();
  });
  body.querySelector('#rmMax79').addEventListener('click', () => {
    body.querySelector('#rmSP').value = '79';
    ['#rmShunp', '#rmKonjo', '#rmJunan', '#rmSeish', '#rmKashi', '#rmPower', '#rmKenko'].forEach((id) => { body.querySelector(id).value = 'S+'; });
    const gSel = body.querySelector('#rmGrow');
    if (!String(gSel.value).includes('鍋底')) gSel.value = gSel.value ? (gSel.value + '鍋底') : '早め鍋底';
    const p = collectHorse();
    if (!p.nameJp) return toast('⚡ 已填滿 79/S+，請先輸入馬名再儲存！');
    commitUpsert(p, '⚡ 魔改79/S+ 並已直接寫入雲端');
  });
  const setSelectVal = (sel, val) => {
    if (!sel || val === null || val === undefined || val === '') return;
    const s = String(val);
    if (![...sel.options].some((o) => o.value === s)) { const opt = document.createElement('option'); opt.value = s; opt.textContent = s; sel.insertBefore(opt, sel.firstChild); }
    sel.value = s;
  };
  body.querySelector('#rmFillMaster').addEventListener('click', () => {
    const nm = body.querySelector('#rmName').value.trim();
    if (!nm) return toast('請先輸入馬名再點「帶入主庫」');
    const g = buildGraphIndex(APP), m = g.lookupHorse(nm, Number(body.querySelector('#rmYear').value) || 0);
    if (!m) return toast(`主庫查無「${nm}」`);
    if (m.birthYear) body.querySelector('#rmYear').value = m.birthYear;
    if (m.sex) body.querySelector('#rmSex').value = m.sex;
    if (m.sireRaw) body.querySelector('#rmSire').value = m.sireRaw;
    if (m.damRaw) body.querySelector('#rmDam').value = m.damRaw;
    if (m.subOutput !== undefined && m.subOutput !== null && m.subOutput !== '') setSelectVal(body.querySelector('#rmSub'), String(m.subOutput));
    if (m.shun !== undefined && m.shun !== null && m.shun !== '') setSelectVal(body.querySelector('#rmShun'), String(m.shun));
    if (m.ji !== undefined && m.ji !== null && m.ji !== '') setSelectVal(body.querySelector('#rmJi'), String(m.ji));
    if (m.sho !== undefined && m.sho !== null && m.sho !== '') setSelectVal(body.querySelector('#rmSho'), String(m.sho));
    const mf = parseFactorSlots(m);
    body.querySelector('#rmFacSys').value = mf.sys || ''; body.querySelector('#rmFac1').value = mf.fac1 || ''; body.querySelector('#rmFac2').value = mf.fac2 || '';
    preservedExtraFactors = mf.extra.slice(); updateExtraHint();
    const normC = normalizeCoatName(m.coat, m); if (normC) setSelectVal(body.querySelector('#rmCoatBase'), normC);
    if (m.birthCountry || m.country) body.querySelector('#rmReg').value = inferRegionFromCountry(m.birthCountry || m.country);
    if (m.turf) body.querySelector('#rmTurf').value = m.turf;
    if (m.dirt) body.querySelector('#rmDirt').value = m.dirt;
    if (m.minDist) setSelectVal(body.querySelector('#rmMinD'), String(m.minDist));
    if (m.maxDist) setSelectVal(body.querySelector('#rmMaxD'), String(m.maxDist));
    if (m.growth) setSelectVal(body.querySelector('#rmGrow'), m.growth);
    if (m.temper) setSelectVal(body.querySelector('#rmTemp'), normalizeTemper(m.temper));
    if (m.runningStyle) setSelectVal(body.querySelector('#rmStyle'), normalizeRunningStyle(m.runningStyle));
    if (m.uniqueTrait) body.querySelector('#rmTrait').value = m.uniqueTrait;
    if (m.speed) setSelectVal(body.querySelector('#rmSP'), String(m.speed));
    const hx = extractMasterHex7(m);
    if (hx.shunpatsu) setSelectVal(body.querySelector('#rmShunp'), hx.shunpatsu);
    if (hx.konjo) setSelectVal(body.querySelector('#rmKonjo'), hx.konjo);
    if (hx.junan) setSelectVal(body.querySelector('#rmJunan'), hx.junan);
    if (hx.seishin) setSelectVal(body.querySelector('#rmSeish'), hx.seishin);
    if (hx.kashikosa) setSelectVal(body.querySelector('#rmKashi'), hx.kashikosa);
    if (hx.power) setSelectVal(body.querySelector('#rmPower'), hx.power);
    if (hx.kenko) setSelectVal(body.querySelector('#rmKenko'), hx.kenko);
    refreshPed();
    toast(`✅ 已從主庫帶入「${m.nameJp}」剛性基因、距離帶、原 SP/七角與毛色！`);
  });
  body.querySelector('#rmClose').addEventListener('click', () => closeTopModal(false));

  const collectHorse = (statusOverride = '') => {
    const nm = body.querySelector('#rmName').value.trim();
    const coat = normalizeCoatName(body.querySelector('#rmCoatBase').value, nm);
    const facs = composeFactorSlots({ sys: body.querySelector('#rmFacSys').value, fac1: body.querySelector('#rmFac1').value, fac2: body.querySelector('#rmFac2').value, extra: preservedExtraFactors });
    let note = toggleAceTagInNote(body.querySelector('#rmNote').value.trim(), body.querySelector('#rmAce').checked);
    note = setWhiteMarkingInNote(note, body.querySelector('#rmWhiteMark').value);
    note = setFamousMareLineInNote(note, body.querySelector('#rmFamousMare').checked);
    const out = Object.assign({}, h, {
      nameJp: nm, birthYear: Number(body.querySelector('#rmYear').value) || APP.gameYear,
      sex: body.querySelector('#rmSex').value, sireRaw: body.querySelector('#rmSire').value.trim(),
      damRaw: body.querySelector('#rmDam').value.trim(), ranchStatus: statusOverride || body.querySelector('#rmStatus').value,
      region: body.querySelector('#rmReg').value, editLocation: body.querySelector('#rmEdit').value,
      coat, note,
      subOutput: Number(body.querySelector('#rmSub').value) || 0,
      shun: Number(body.querySelector('#rmShun').value) || 0,
      ji: Number(body.querySelector('#rmJi').value) || 0,
      sho: Number(body.querySelector('#rmSho').value) || 0,
      factorsRaw: facs, rivalBonus: body.querySelector('#rmRival').value, valuationWan: Number(body.querySelector('#rmVal').value) || 0,
      stallionFactorTier: body.querySelector('#rmSF').value, facilityTop10: body.querySelector('#rmTop10').value,
      femaleFamily: body.querySelector('#rmFam').value.trim(), dramaFactor: body.querySelector('#rmDrama').value,
      vitality: Number(body.querySelector('#rmVit').value) || 0, g1Offspring: Number(body.querySelector('#rmG1Off').value) || 0,
      hasTripleCrown: body.querySelector('#rm3C').checked,
      spGrade: body.querySelector('#rmSP').value, shunpatsu: body.querySelector('#rmShunp').value,
      konjo: body.querySelector('#rmKonjo').value, junan: body.querySelector('#rmJunan').value,
      seishin: body.querySelector('#rmSeish').value, kashikosa: body.querySelector('#rmKashi').value,
      power: body.querySelector('#rmPower').value, kenko: body.querySelector('#rmKenko').value,
      turf: body.querySelector('#rmTurf').value, dirt: body.querySelector('#rmDirt').value,
      minDist: Number(body.querySelector('#rmMinD').value) || 0, maxDist: Number(body.querySelector('#rmMaxD').value) || 0,
      growth: body.querySelector('#rmGrow').value,
      temper: normalizeTemper(body.querySelector('#rmTemp').value),
      runningStyle: normalizeRunningStyle(body.querySelector('#rmStyle').value),
      uniqueTrait: body.querySelector('#rmTrait').value.trim()
    });
    if (allowDupFoal) out._allowDuplicateFoal = true;
    return out;
  };
  const commitUpsert = async (payloadHorse, successLabel) => {
    closeTopModal(false);
    try {
      const r = await gasCall('upsertRanchHorse', { horse: payloadHorse, originalKey: origKey });
      const touchedMulti = applyCascadeRenameResult_(r, { oldName: origKey ? origKey.nameJp : (r.renamedFrom || ''), newName: payloadHorse.nameJp, oldBirthYear: origKey ? origKey.birthYear : payloadHorse.birthYear, newBirthYear: payloadHorse.birthYear, region: payloadHorse.region }, APP);
      invalidateGraph(); APP.emit(touchedMulti ? 'all' : 'ranch');
      if (r.matchedBy === 'birth_dam') toast(`🔄 已自動追蹤同胎「${payloadHorse.nameJp}」（同步 ${r.updatedRefs || 0} 處）`, 3600);
      else if (r.renamed || r.updatedRefs > 0) toast(`✅ ${successLabel}並跨表聯動：${payloadHorse.nameJp}（${r.updatedRefs || 0} 處）`);
      else toast(`✅ ${successLabel}：${payloadHorse.nameJp}`);
    } catch (err) { toast('❌ 儲存失敗：' + err.message, 5000); }
  };
  body.querySelector('#rmSave').addEventListener('click', () => { const p = collectHorse(); if (!p.nameJp) return toast('請填寫馬名'); commitUpsert(p, '單列 Upsert 成功'); });
  body.querySelector('#rmArchive')?.addEventListener('click', () => { const p = collectHorse('舊檔封存'); if (!p.nameJp) return toast('請填寫馬名'); commitUpsert(p, '已轉封存'); });
  body.querySelector('#rmDel')?.addEventListener('click', async () => {
    if (!confirm(`確定永久刪除 ${h.nameJp} (${h.birthYear})？`)) return;
    closeTopModal(false);
    try {
      const r = await gasCall('deleteRanchHorse', { nameJp: h.nameJp, birthYear: h.birthYear, alsoDeleteActive: true });
      if (r.ranch) APP.ranch = r.ranch;
      if (Array.isArray(r.activeHorses)) {
        if (!APP.scheduleDirty) APP.activeHorses = r.activeHorses;
        else APP.activeHorses = (APP.activeHorses || []).filter((a) => !(normKey(a.nameJp) === normKey(h.nameJp) && Number(a.birthYear) === Number(h.birthYear)));
      }
      invalidateGraph(); APP.emit('all'); toast(`🗑️ 已刪除 ${h.nameJp}`);
    } catch (err) { toast('❌ ' + err.message); }
  });
}

export function openNamingModal(horse, opts = {}) {
  if (!horse) return;
  const body = document.getElementById('editModalBody');
  let customTail = '', newName = horse.nameJp || '', reg = horse.region || 'JP';
  let promoteToActive = Boolean(opts.defaultPromote || horse.ranchStatus === '幼駒');
  const renderInner = () => {
    const sug = generateFoalNameSuggestions(horse.sireRaw || '', horse.damRaw || '', { customTail }, APP);
    const len = countPs5Chars(newName);
    const dup = newName && normKey(newName) !== normKey(horse.nameJp) && sug.isDuplicate(newName);
    const sireDisp = formatHorseName(horse.sireRaw || '-', {}, APP).primary;
    const damDisp = formatHorseName(horse.damRaw || '-', {}, APP).primary;
    body.innerHTML = `<div class="card-hd"><div class="card-title">🏷️ 小馬入廄命名／跨表聯動改名</div><button class="btn sm" id="nmClose">✕</button></div>
      <div class="prog-box" style="margin-bottom:8px;font-size:12px"><div>原名／胎次：<strong>${escHtml(horse.nameJp)}</strong>（${horse.birthYear}年${horse.sex}）</div><div class="parent-sub">雙親：${escHtml(sireDisp)} × ${escHtml(damDisp)} ｜路線：<span class="badge ${sug.isMainline ? 'b-ace' : 'b-warn'}">${sug.isMainline ? '👑 自家主線' : '🔥 異質種馬'}</span></div></div>
      <div class="chip-bar">${sug.suggestions.map((s) => `<button type="button" class="chip nm-pick" data-nm="${escHtml(s.name)}">${escHtml(s.label)}：<strong>${escHtml(s.name)}</strong> (${s.len}字)</button>`).join('')}</div>
      ${!sug.isMainline ? `<div class="field" style="margin-bottom:8px;max-width:220px"><label>異質馬自訂尾字</label><input type="text" id="nmTail" value="${escHtml(customTail)}" placeholder="如 スカイ"></div>` : ''}
      <div class="grid-2" style="margin-bottom:8px">
        <div class="field"><label>正式馬名（PS5 上限 9 字）</label><div style="display:flex;gap:5px"><input type="text" id="nmInput" value="${escHtml(newName)}"><button type="button" class="btn sm" id="nmSpeak">🔊</button></div><div style="font-size:11px;margin-top:3px">字數：<strong style="color:${len > 9 ? 'var(--red)' : 'var(--green)'}">${len} / 9 字</strong> ${dup ? '<span class="badge b-warn">⚠️重名</span>' : ''}</div></div>
        <div class="field"><label>廄舍區域</label><select id="nmReg"><option value="JP" ${reg === 'JP' ? 'selected' : ''}>日本 (JP)</option><option value="US" ${reg === 'US' ? 'selected' : ''}>美國 (US)</option><option value="EU" ${reg === 'EU' ? 'selected' : ''}>歐洲 (EU)</option></select><label style="display:flex;align-items:center;gap:5px;margin-top:6px;cursor:pointer;font-size:12px"><input type="checkbox" id="nmPromote" ${promoteToActive ? 'checked' : ''} style="width:auto"><span>🏇 同步入廄轉現役</span></label></div>
      </div>
      <div class="ctl-row" style="justify-content:flex-end;margin:0"><button class="btn primary" id="nmConfirm">✅ 確認定名並跨表聯動更新</button></div>`;
    body.querySelector('#nmClose').addEventListener('click', () => closeTopModal(false));
    body.querySelector('#nmSpeak').addEventListener('click', () => speakHorseName(body.querySelector('#nmInput').value));
    body.querySelectorAll('.nm-pick').forEach((b) => b.addEventListener('click', () => { newName = b.dataset.nm; renderInner(); speakHorseName(newName); }));
    body.querySelector('#nmInput').addEventListener('input', (e) => { newName = e.target.value; });
    body.querySelector('#nmReg').addEventListener('change', (e) => { reg = e.target.value; });
    body.querySelector('#nmPromote').addEventListener('change', (e) => { promoteToActive = e.target.checked; });
    body.querySelector('#nmTail')?.addEventListener('change', (e) => { customTail = e.target.value; renderInner(); });
    body.querySelector('#nmConfirm').addEventListener('click', async () => {
      const finalName = body.querySelector('#nmInput').value.trim();
      if (!finalName) return toast('請輸入正式馬名');
      if (countPs5Chars(finalName) > 9 && !confirm('馬名超過 PS5 9 字上限，仍要儲存嗎？')) return;
      closeTopModal(false);
      try {
        toast('🏷️ 正在執行跨表聯動改名...');
        const r = await gasCall('renameHorseCascade', { oldName: horse.nameJp, newName: finalName, birthYear: horse.birthYear, region: reg, promoteToActive, gameYear: APP.gameYear });
        applyCascadeRenameResult_(r, { oldName: horse.nameJp, newName: finalName, oldBirthYear: horse.birthYear, newBirthYear: horse.birthYear, region: reg, promoteToActive }, APP);
        invalidateGraph(); APP.emit('all');
        toast(`✅ 定名完成：${finalName}（同步 ${r.updatedRefs || 0} 處）`);
      } catch (err) { toast('❌ 改名失敗：' + err.message); }
    });
  };
  renderInner(); openModalWithHistory('editModal');
}

export function openFoalModal(foal = null) {
  const isNew = !foal;
  const f = foal ? Object.assign({}, foal) : { rowIndex: -1, birthYear: APP.gameYear, damRaw: '', sireRaw: '', foalName: '', sex: '牡', coat: '鹿毛', valuationText: '', marksText: '', status: '觀察', note: '' };
  const body = document.getElementById('editModalBody');
  body.innerHTML = `<div class="card-hd"><div class="card-title">${isNew ? '➕ 新增 09 幼駒觀察紀錄' : '✏️ 編輯 09 幼駒：' + escHtml(f.foalName)}</div><button class="btn sm" id="fmClose">✕</button></div>
    <div class="grid-3">
      <div class="field"><label>產年</label><input type="number" id="fmYr" value="${f.birthYear}"></div>
      <div class="field"><label>父馬名 *</label><input type="text" id="fmSire" value="${escHtml(f.sireRaw)}"></div>
      <div class="field"><label>母馬名 *</label><input type="text" id="fmDam" value="${escHtml(f.damRaw)}"></div>
      <div class="field"><label>胎次幼名</label><input type="text" id="fmName" value="${escHtml(f.foalName)}" placeholder="留空自動 母馬72"></div>
      <div class="field"><label>性別</label><select id="fmSex">${optHtml(['牡', '牝'], f.sex)}</select></div>
      <div class="field"><label>毛色</label><select id="fmCoat">${optHtml(['', ...ALL_10_COATS], normalizeCoatName(f.coat))}</select></div>
      <div class="field"><label>評價額</label><input type="text" id="fmVal" value="${escHtml(f.valuationText)}" placeholder="如 3.2億"></div>
      <div class="field"><label>河童/印數</label><input type="text" id="fmMarks" value="${escHtml(f.marksText)}" placeholder="如 ◎4 ○2"></div>
      <div class="field"><label>狀態</label><select id="fmStatus">${optHtml(FOAL_STATUS_LIST, f.status || '觀察')}</select></div>
    </div>
    <div class="field" style="margin-top:7px"><label>牧場長評語／S/L 備註</label><input type="text" id="fmNote" value="${escHtml(f.note)}"></div>
    <div class="ctl-row" style="margin-top:10px;justify-content:space-between">
      ${!isNew ? '<button class="btn danger" id="fmDel">🗑️ 刪除幼駒紀錄</button>' : '<span></span>'}
      <button class="btn primary" id="fmSave">💾 儲存回 09 表</button>
    </div>`;
  openModalWithHistory('editModal');
  let _autoFmName = '';
  const syncFmTempName = () => {
    const d = body.querySelector('#fmDam').value.trim(), y = Number(body.querySelector('#fmYr').value) || APP.gameYear;
    const inp = body.querySelector('#fmName');
    if (d && (!inp.value.trim() || inp.value.trim() === _autoFmName)) { _autoFmName = formatTemporaryFoalName(d, y); inp.value = _autoFmName; }
  };
  body.querySelector('#fmDam').addEventListener('change', syncFmTempName);
  body.querySelector('#fmYr').addEventListener('change', syncFmTempName);
  body.querySelector('#fmClose').addEventListener('click', () => closeTopModal(false));
  body.querySelector('#fmSave').addEventListener('click', async () => {
    const dam = body.querySelector('#fmDam').value.trim(), sire = body.querySelector('#fmSire').value.trim(), yr = Number(body.querySelector('#fmYr').value) || APP.gameYear;
    if (!dam && !sire) return toast('請至少填寫父馬或母馬名');
    const foalObj = { birthYear: yr, damRaw: dam, sireRaw: sire, foalName: body.querySelector('#fmName').value.trim() || formatTemporaryFoalName(dam, yr), sex: body.querySelector('#fmSex').value, coat: body.querySelector('#fmCoat').value, valuationText: body.querySelector('#fmVal').value.trim(), marksText: body.querySelector('#fmMarks').value.trim(), status: body.querySelector('#fmStatus').value, note: body.querySelector('#fmNote').value.trim() };
    closeTopModal(false);
    try { const r = await gasCall('upsertFoal', { foal: foalObj, rowIndex: f.rowIndex }); if (r.foals) APP.foals = r.foals; APP.emit('foals'); toast(`✅ 09 幼駒已儲存：${foalObj.foalName}`); } catch (err) { toast('❌ ' + err.message); }
  });
  body.querySelector('#fmDel')?.addEventListener('click', async () => {
    if (!confirm(`確定刪除 09 幼駒紀錄 ${f.foalName}？`)) return;
    closeTopModal(false);
    try { const r = await gasCall('deleteFoal', { rowIndex: f.rowIndex, foal: f }); if (r.foals) APP.foals = r.foals; APP.emit('foals'); toast(`🗑️ 已刪除 09 幼駒：${f.foalName}`); } catch (err) { toast('❌ ' + err.message); }
  });
}
