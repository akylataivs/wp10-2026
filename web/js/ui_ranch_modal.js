/**
 * WP10 2026 V5.3 — 牧場三合一彈窗：
 * 1. openRanchModal(horse, idx)：41 欄四區編輯 + ⚡一鍵魔改 79 全S+ + P0-8「🧬帶入主庫」完整帶入原SP與7項六角
 * 2. openNamingModal(horse, opts)：2 歲入廄命名助手（アキラトキーマイ / 父ー母ー序）+ 跨表聯動改名
 * 3. openFoalModal(foal)：09_幼駒觀察庫編輯與刪除
 */

import { APP, gasCall, toast, openModalWithHistory, closeTopModal, speakHorseName } from './api.js';
import {
  escHtml, normKey, ALL_10_COATS, normalizeCoatName, parseCoatInfo, inferRegionFromCountry, buildGraphIndex,
  renderPedigreeTreeHtml, invalidateGraph, isAceHorse, toggleAceTagInNote,
  countPs5Chars, generateFoalNameSuggestions, formatHorseName, formatTemporaryFoalName, extractMasterHex7
} from './engine_graph.js';

const GRADES = ['', 'S+', 'S', 'A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'E+', 'E', 'F+', 'F', 'G+', 'G'];
const SP_LIST = ['', '79', '78', '77', '76', '75', '74', '73', '72', '71', '70', '68', '66', '65', '62', '60', '58', '55', '50', ...GRADES.slice(1)];
const FIT_LIST = ['', '◎', '○', '▲', '△', '×'];
const GROWTHS = ['', '早熟', '早め', '普通', '遅め', '晩成', '覚醒', '早熟鍋底', '早め鍋底', '普通鍋底', '遅め鍋底', '晩成鍋底', '覚醒鍋底'];
const FACTORS = ['', 'スピ', 'スタ', 'パワ', '瞬発', '根性', '柔軟', '早熟', '晩成', '気性', '賢さ', '健康'];

function optHtml(list, val) {
  const sVal = String(val || '');
  const full = (sVal && !list.includes(sVal)) ? [sVal, ...list] : list;
  return full.map((x) => `<option value="${escHtml(x)}" ${sVal===x?'selected':''}>${x || '-'}</option>`).join('');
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
    turf: '◎', dirt: '△', minDist: 1600, maxDist: 2400, growth: '早め', temper: '普通', runningStyle: '先',
    region: 'JP', uniqueTrait: '', coat: ''
  };

  const facArr = String(h.factorsRaw || '').trim().split(/[\s,，]+/).filter(Boolean);
  const baseCoat = normalizeCoatName(h.coat, h);
  const aceChecked = isAceHorse(h);

  const sireOpts = [...new Set((APP.ranch || []).filter((x) => x.sex === '牡').map((x) => x.nameJp))];
  const damOpts = [...new Set((APP.ranch || []).filter((x) => x.sex === '牝').map((x) => x.nameJp))];

  const body = document.getElementById('editModalBody');
  body.innerHTML = `
    <div class="card-hd">
      <div class="card-title">${isNew ? '➕ 新增牧場馬匹 (41欄)' : '✏️ 編輯 41 欄：' + escHtml(h.nameJp)}</div>
      <div class="ctl-row" style="margin:0">
        <button class="btn sm gold" id="rmMax79" title="一鍵填入速度 79、7 項全 S+、早め鍋底">⚡ 魔改79全S+</button>
        <button class="btn sm warn" id="rmFillMaster" title="依馬名從 2.1 萬筆主庫帶入父母/仔出/原SP與7項六角/毛色">🧬 帶入主庫</button>
        <button class="btn sm" id="rmClose">✕</button>
      </div>
    </div>

    <datalist id="dlSires">${sireOpts.map((n) => `<option value="${escHtml(n)}">`).join('')}</datalist>
    <datalist id="dlDams">${damOpts.map((n) => `<option value="${escHtml(n)}">`).join('')}</datalist>

    <details class="acc" open>
      <summary>① 基本身分、日歐美區域、👑主力標記、毛色 (41欄) 與狀態</summary>
      <div class="grid-3" style="margin-top:7px">
        <div class="field"><label>馬名 *</label><input type="text" id="rmName" value="${escHtml(h.nameJp)}"></div>
        <div class="field"><label>生年</label><input type="number" id="rmYear" value="${h.birthYear || APP.gameYear}"></div>
        <div class="field"><label>性別</label><select id="rmSex">${optHtml(['牝', '牡'], h.sex)}</select></div>
        <div class="field"><label>父馬名（自動聯結血統）</label><input type="text" id="rmSire" list="dlSires" value="${escHtml(h.sireRaw||'')}"></div>
        <div class="field"><label>母馬名（自動繼承牝系）</label><input type="text" id="rmDam" list="dlDams" value="${escHtml(h.damRaw||'')}"></div>
        <div class="field"><label>狀態標籤</label><select id="rmStatus">${optHtml(['幼駒','現役中','在籍中','待買清單','🌟未來副系種馬','舊檔封存','已退役售出'], h.ranchStatus)}</select></div>
        <div class="field"><label>繫養地 / 區域（連動配種與賽程）</label><select id="rmReg">${optHtml(['JP','US','EU'], h.region || 'JP')}</select></div>
        <div class="field"><label>Edit 位置</label><select id="rmEdit">${optHtml(['自家架空','競走馬Edit','繁殖牝馬Edit','史實無改'], h.editLocation)}</select></div>
        <div class="field"><label>毛色（41欄 AO・10大史實毛色）</label><select id="rmCoatBase">${optHtml(['', ...ALL_10_COATS], baseCoat)}</select></div>
        <div class="field"><label>自家主力標記（配種/牧場金框）</label>
          <label style="display:flex;align-items:center;gap:6px;padding:5px;background:rgba(251,191,36,0.12);border:1px solid var(--gold);border-radius:7px;cursor:pointer">
            <input type="checkbox" id="rmAce" ${aceChecked?'checked':''} style="width:auto"><span>👑 設為自家主力馬</span>
          </label>
        </div>
        <div class="field"><label>備註</label><input type="text" id="rmNote" value="${escHtml(h.note||'')}"></div>
      </div>
    </details>

    <details class="acc" open>
      <summary>② 剛性配種基因（仔出 / 瞬持消 / 雙因子 / 宿敵 / 三冠 / 10傑 / 活力 / 牝系）</summary>
      <div class="grid-4" style="margin-top:7px">
        <div class="field"><label>動態推估仔出</label><input type="number" step="0.5" id="rmSub" value="${h.subOutput||0}"></div>
        <div class="field"><label>瞬適</label><input type="number" id="rmShun" value="${h.shun||0}"></div>
        <div class="field"><label>持適</label><input type="number" id="rmJi" value="${h.ji||0}"></div>
        <div class="field"><label>消適</label><input type="number" id="rmSho" value="${h.sho||0}"></div>
        <div class="field"><label>因子 1</label><select id="rmFac1">${optHtml(FACTORS, facArr[0] || '')}</select></div>
        <div class="field"><label>因子 2</label><select id="rmFac2">${optHtml(FACTORS, facArr[1] || '')}</select></div>
        <div class="field"><label>宿敵繁殖獎勵</label><select id="rmRival">${optHtml(['無','S+','S','A+','A','B'], h.rivalBonus || '無')}</select></div>
        <div class="field"><label>評價額/種付料(萬)</label><input type="number" id="rmVal" value="${h.valuationWan||0}"></div>
        <div class="field"><label>種牡馬因子層級</label><select id="rmSF">${optHtml(['','無','名種牡馬','大種牡馬','世界種牡馬'], h.stallionFactorTier)}</select></div>
        <div class="field"><label>10傑 / 施設Lv</label><select id="rmTop10">${optHtml(['','Lv0','Lv1','Lv2','Lv3','10傑Lv3(+6)'], h.facilityTop10)}</select></div>
        <div class="field"><label>所屬牝系</label><input type="text" id="rmFam" value="${escHtml(h.femaleFamily||'')}"></div>
        <div class="field"><label>ドラマ因子</label><input type="text" id="rmDrama" value="${escHtml(h.dramaFactor||'')}" placeholder="如 有 / A"></div>
        <div class="field"><label>母馬活力 (0~10)</label><input type="number" min="0" max="10" id="rmVit" value="${h.vitality||0}"></div>
        <div class="field"><label>G1產駒數</label><input type="number" id="rmG1Off" value="${h.g1Offspring||0}"></div>
        <div class="field"><label>官方三冠資格</label>
          <label style="display:flex;align-items:center;gap:6px;padding:5px;background:var(--panel-2);border-radius:7px">
            <input type="checkbox" id="rm3C" ${h.hasTripleCrown?'checked':''} style="width:auto"> 具三冠資格
          </label>
        </div>
      </div>
    </details>

    <details class="acc" open>
      <summary>③ 完整賽道能力（SP＋7 項六角、芝/ダ、距離帶、成長/気性/脚質、固有特性）</summary>
      <div class="grid-4" style="margin-top:7px">
        <div class="field"><label>SP</label><select id="rmSP">${optHtml(SP_LIST, h.spGrade)}</select></div>
        <div class="field"><label>瞬発力</label><select id="rmShunp">${optHtml(GRADES, h.shunpatsu)}</select></div>
        <div class="field"><label>勝負根性</label><select id="rmKonjo">${optHtml(GRADES, h.konjo)}</select></div>
        <div class="field"><label>柔軟性</label><select id="rmJunan">${optHtml(GRADES, h.junan)}</select></div>
        <div class="field"><label>精神力</label><select id="rmSeish">${optHtml(GRADES, h.seishin)}</select></div>
        <div class="field"><label>賢さ</label><select id="rmKashi">${optHtml(GRADES, h.kashikosa)}</select></div>
        <div class="field"><label>パワー</label><select id="rmPower">${optHtml(GRADES, h.power)}</select></div>
        <div class="field"><label>健康</label><select id="rmKenko">${optHtml(GRADES, h.kenko)}</select></div>
        <div class="field"><label>芝適性</label><select id="rmTurf">${optHtml(FIT_LIST, h.turf)}</select></div>
        <div class="field"><label>ダート適性</label><select id="rmDirt">${optHtml(FIT_LIST, h.dirt)}</select></div>
        <div class="field"><label>距離下限</label><input type="number" id="rmMinD" value="${h.minDist||''}"></div>
        <div class="field"><label>距離上限</label><input type="number" id="rmMaxD" value="${h.maxDist||''}"></div>
        <div class="field"><label>成長型</label><select id="rmGrow">${optHtml(GROWTHS, h.growth)}</select></div>
        <div class="field"><label>気性</label><select id="rmTemp">${optHtml(['','大人','普通','荒','荒い','激','超激'], h.temper)}</select></div>
        <div class="field"><label>脚質</label><select id="rmStyle">${optHtml(['','大逃','逃','逃げ','先','先行','差','差し','追','追込','自在','自先','自差'], h.runningStyle)}</select></div>
        <div class="field"><label>固有特性</label><input type="text" id="rmTrait" value="${escHtml(h.uniqueTrait||'')}"></div>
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
    </div>
  `;
  openModalWithHistory('editModal');

  const refreshPed = () => {
    const tmp = {
      nameJp: body.querySelector('#rmName').value.trim() || '新馬',
      birthYear: Number(body.querySelector('#rmYear').value) || APP.gameYear,
      sireRaw: body.querySelector('#rmSire').value.trim(),
      damRaw: body.querySelector('#rmDam').value.trim()
    };
    body.querySelector('#rmPedPreview').innerHTML = renderPedigreeTreeHtml(tmp, APP);
  };
  refreshPed();
  body.querySelector('#rmSire').addEventListener('change', refreshPed);
  let _autoRmName = '';
  const syncRmTempName = () => {
    if (!isNew || body.querySelector('#rmStatus').value !== '幼駒') return;
    const d = body.querySelector('#rmDam').value.trim(), y = Number(body.querySelector('#rmYear').value) || APP.gameYear;
    const inp = body.querySelector('#rmName');
    if (d && (!inp.value.trim() || inp.value.trim() === _autoRmName)) { _autoRmName = formatTemporaryFoalName(d, y); inp.value = _autoRmName; }
  };
  body.querySelector('#rmYear').addEventListener('change', syncRmTempName);
  body.querySelector('#rmStatus').addEventListener('change', syncRmTempName);
  body.querySelector('#rmDam').addEventListener('change', () => {
    const damName = body.querySelector('#rmDam').value.trim();
    const damObj = (APP.ranch || []).find((x) => normKey(x.nameJp) === normKey(damName));
    if (damObj && damObj.femaleFamily && !body.querySelector('#rmFam').value.trim()) {
      body.querySelector('#rmFam').value = damObj.femaleFamily;
      toast(`🧬 已自動繼承母馬牝系：${damObj.femaleFamily}`);
    }
    syncRmTempName();
    refreshPed();
  });

  body.querySelector('#rmMax79').addEventListener('click', () => {
    body.querySelector('#rmSP').value = '79';
    ['#rmShunp','#rmKonjo','#rmJunan','#rmSeish','#rmKashi','#rmPower','#rmKenko'].forEach((id) => { body.querySelector(id).value = 'S+'; });
    const gSel = body.querySelector('#rmGrow');
    if (!String(gSel.value).includes('鍋底')) gSel.value = gSel.value ? (gSel.value + '鍋底') : '早め鍋底';
    toast('⚡ 已套用魔改滿配：SP 79・7 項全 S+・鍋底！');
  });

  const setSelectVal = (sel, val) => {
    if (!sel || !val) return;
    const s = String(val);
    if (![...sel.options].some((o) => o.value === s)) {
      const opt = document.createElement('option');
      opt.value = s; opt.textContent = s;
      sel.insertBefore(opt, sel.firstChild);
    }
    sel.value = s;
  };

  body.querySelector('#rmFillMaster').addEventListener('click', () => {
    const nm = body.querySelector('#rmName').value.trim();
    if (!nm) return toast('請先輸入馬名再點「帶入主庫」');
    const g = buildGraphIndex(APP);
    const m = g.lookupHorse(nm, Number(body.querySelector('#rmYear').value) || 0);
    if (!m) return toast(`主庫查無「${nm}」`);
    if (m.birthYear) body.querySelector('#rmYear').value = m.birthYear;
    if (m.sex) body.querySelector('#rmSex').value = m.sex;
    if (m.sireRaw) body.querySelector('#rmSire').value = m.sireRaw;
    if (m.damRaw) body.querySelector('#rmDam').value = m.damRaw;
    if (m.subOutput) body.querySelector('#rmSub').value = m.subOutput;
    if (m.shun) body.querySelector('#rmShun').value = m.shun;
    if (m.ji) body.querySelector('#rmJi').value = m.ji;
    if (m.sho) body.querySelector('#rmSho').value = m.sho;
    if (Array.isArray(m.factors)) { body.querySelector('#rmFac1').value = m.factors[0] || ''; body.querySelector('#rmFac2').value = m.factors[1] || ''; }
    const normC = normalizeCoatName(m.coat, m); if (normC) setSelectVal(body.querySelector('#rmCoatBase'), normC);
    if (m.birthCountry || m.country) body.querySelector('#rmReg').value = inferRegionFromCountry(m.birthCountry || m.country);
    if (m.turf) body.querySelector('#rmTurf').value = m.turf;
    if (m.dirt) body.querySelector('#rmDirt').value = m.dirt;
    if (m.growth) setSelectVal(body.querySelector('#rmGrow'), m.growth);
    if (m.temper) setSelectVal(body.querySelector('#rmTemp'), m.temper);
    if (m.runningStyle) setSelectVal(body.querySelector('#rmStyle'), m.runningStyle);
    if (m.uniqueTrait) body.querySelector('#rmTrait').value = m.uniqueTrait;
    // P0-8 完整帶入主庫原 SP 與 7 項六角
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
    toast(`✅ 已從主庫帶入「${m.nameJp}」剛性基因、原 SP/七角與毛色！`);
  });

  body.querySelector('#rmClose').addEventListener('click', () => closeTopModal(false));

  const collectHorse = (statusOverride = '') => {
    const nm = body.querySelector('#rmName').value.trim();
    const coat = normalizeCoatName(body.querySelector('#rmCoatBase').value, nm);
    const facs = [body.querySelector('#rmFac1').value, body.querySelector('#rmFac2').value].filter(Boolean).join(' ');
    const note = toggleAceTagInNote(body.querySelector('#rmNote').value.trim(), body.querySelector('#rmAce').checked);
    return Object.assign({}, h, {
      nameJp: nm, birthYear: Number(body.querySelector('#rmYear').value) || APP.gameYear,
      sex: body.querySelector('#rmSex').value, sireRaw: body.querySelector('#rmSire').value.trim(),
      damRaw: body.querySelector('#rmDam').value.trim(), ranchStatus: statusOverride || body.querySelector('#rmStatus').value,
      region: body.querySelector('#rmReg').value, editLocation: body.querySelector('#rmEdit').value,
      coat, note,
      subOutput: Number(body.querySelector('#rmSub').value) || 0, shun: Number(body.querySelector('#rmShun').value) || 0,
      ji: Number(body.querySelector('#rmJi').value) || 0, sho: Number(body.querySelector('#rmSho').value) || 0,
      factorsRaw: facs, rivalBonus: body.querySelector('#rmRival').value, valuationWan: Number(body.querySelector('#rmVal').value) || 0,
      stallionFactorTier: body.querySelector('#rmSF').value, facilityTop10: body.querySelector('#rmTop10').value,
      femaleFamily: body.querySelector('#rmFam').value.trim(), dramaFactor: body.querySelector('#rmDrama').value.trim(),
      vitality: Number(body.querySelector('#rmVit').value) || 0, g1Offspring: Number(body.querySelector('#rmG1Off').value) || 0,
      hasTripleCrown: body.querySelector('#rm3C').checked,
      spGrade: body.querySelector('#rmSP').value, shunpatsu: body.querySelector('#rmShunp').value,
      konjo: body.querySelector('#rmKonjo').value, junan: body.querySelector('#rmJunan').value,
      seishin: body.querySelector('#rmSeish').value, kashikosa: body.querySelector('#rmKashi').value,
      power: body.querySelector('#rmPower').value, kenko: body.querySelector('#rmKenko').value,
      turf: body.querySelector('#rmTurf').value, dirt: body.querySelector('#rmDirt').value,
      minDist: Number(body.querySelector('#rmMinD').value) || 0, maxDist: Number(body.querySelector('#rmMaxD').value) || 0,
      growth: body.querySelector('#rmGrow').value, temper: body.querySelector('#rmTemp').value,
      runningStyle: body.querySelector('#rmStyle').value, uniqueTrait: body.querySelector('#rmTrait').value.trim()
    });
  };

  body.querySelector('#rmSave').addEventListener('click', async () => {
    const payloadHorse = collectHorse();
    if (!payloadHorse.nameJp) return toast('請填寫馬名');
    closeTopModal(false);
    try {
      const r = await gasCall('upsertRanchHorse', { horse: payloadHorse, originalKey: origKey });
      if (r.ranch) APP.ranch = r.ranch;
      invalidateGraph(); APP.emit('ranch');
      toast(`✅ 單列 Upsert 成功：${payloadHorse.nameJp}`);
    } catch (err) { toast('❌ 儲存失敗：' + err.message); }
  });

  body.querySelector('#rmArchive')?.addEventListener('click', async () => {
    const payloadHorse = collectHorse('舊檔封存');
    closeTopModal(false);
    try {
      const r = await gasCall('upsertRanchHorse', { horse: payloadHorse, originalKey: origKey });
      if (r.ranch) APP.ranch = r.ranch;
      invalidateGraph(); APP.emit('ranch');
      toast(`📦 已轉封存（血統樹保持連貫）：${payloadHorse.nameJp}`);
    } catch (err) { toast('❌ ' + err.message); }
  });

  body.querySelector('#rmDel')?.addEventListener('click', async () => {
    if (!confirm(`確定永久刪除 ${h.nameJp} (${h.birthYear})？\n按「確定」刪除（若 05 現役表有同馬將一併移除）。`)) return;
    closeTopModal(false);
    try {
      const r = await gasCall('deleteRanchHorse', { nameJp: h.nameJp, birthYear: h.birthYear, alsoDeleteActive: true });
      if (r.ranch) APP.ranch = r.ranch;
      if (r.activeHorses) APP.activeHorses = r.activeHorses;
      invalidateGraph(); APP.emit('all');
      toast(`🗑️ 已刪除 ${h.nameJp}`);
    } catch (err) { toast('❌ ' + err.message); }
  });
}

export function openNamingModal(horse, opts = {}) {
  if (!horse) return;
  const body = document.getElementById('editModalBody');
  let customTail = '';
  let newName = horse.nameJp || '';
  let reg = horse.region || 'JP';
  let promoteToActive = Boolean(opts.defaultPromote || horse.ranchStatus === '幼駒');

  const renderInner = () => {
    const sug = generateFoalNameSuggestions(horse.sireRaw || '', horse.damRaw || '', { customTail }, APP);
    const len = countPs5Chars(newName);
    const dup = newName && normKey(newName) !== normKey(horse.nameJp) && sug.isDuplicate(newName);
    const sireDisp = formatHorseName(horse.sireRaw || '-', {}, APP).primary;
    const damDisp = formatHorseName(horse.damRaw || '-', {}, APP).primary;

    body.innerHTML = `
      <div class="card-hd">
        <div class="card-title">🏷️ 小馬入廄命名／跨表聯動改名</div>
        <button class="btn sm" id="nmClose">✕</button>
      </div>
      <div class="prog-box" style="margin-bottom:8px;font-size:12px">
        <div>原名／胎次：<strong>${escHtml(horse.nameJp)}</strong>（${horse.birthYear}年${horse.sex}）</div>
        <div class="parent-sub">雙親：${escHtml(sireDisp)} × ${escHtml(damDisp)} ｜路線：<span class="badge ${sug.isMainline?'b-ace':'b-warn'}">${sug.isMainline?'👑 自家主線 (アキラ)':'🔥 異質種馬 (父ー母ー尾)'}</span></div>
      </div>

      <div style="font-size:11.5px;color:var(--muted);margin-bottom:4px">✨ 一鍵套用推薦名（已套用 9 字、防 ーー/ッー、第2代去アキラ、五十音自動避撞）：</div>
      <div class="chip-bar">
        ${sug.suggestions.map((s) => `<button type="button" class="chip nm-pick" data-nm="${escHtml(s.name)}">${escHtml(s.label)}：<strong>${escHtml(s.name)}</strong> (${s.len}字)</button>`).join('')}
      </div>

      ${!sug.isMainline ? `<div class="field" style="margin-bottom:8px;max-width:220px">
        <label>異質馬自訂尾字 (1~2 片假名，選填)</label>
        <input type="text" id="nmTail" value="${escHtml(customTail)}" placeholder="如 スカイ / リ">
      </div>` : ''}

      <div class="grid-2" style="margin-bottom:8px">
        <div class="field">
          <label>正式馬名（PS5 上限 9 字）</label>
          <div style="display:flex;gap:5px">
            <input type="text" id="nmInput" value="${escHtml(newName)}" placeholder="輸入或點選上方建議">
            <button type="button" class="btn sm" id="nmSpeak" title="試聽日語發音">🔊</button>
          </div>
          <div style="font-size:11px;margin-top:3px">
            字數：<strong style="color:${len>9?'var(--red)':'var(--green)'}">${len} / 9 字</strong>
            ${len > 9 ? '<span class="badge b-danger">超過 PS5 9字上限!</span>' : ''}
            ${dup ? '<span class="badge b-warn">⚠️ 與既有／史實馬重名</span>' : ''}
          </div>
        </div>
        <div class="field">
          <label>廄舍／繫養區域（連動 01 & 05）</label>
          <select id="nmReg">
            <option value="JP" ${reg==='JP'?'selected':''}>日本 (JP)</option>
            <option value="US" ${reg==='US'?'selected':''}>美國 (US)</option>
            <option value="EU" ${reg==='EU'?'selected':''}>歐洲 (EU)</option>
          </select>
          <label style="display:flex;align-items:center;gap:5px;margin-top:6px;cursor:pointer;font-size:12px">
            <input type="checkbox" id="nmPromote" ${promoteToActive?'checked':''} style="width:auto">
            <span>🏇 同步入廄轉現役（寫入 05 現役表）</span>
          </label>
        </div>
      </div>

      <div class="muted" style="font-size:11px;margin-bottom:9px">
        🛡️ 確認後後端將持鎖原子更新 01/05/09 三表本尊與全部子代父母欄，並在備註留存 <code>[幼名:${escHtml(horse.nameJp)}]</code> 永不斷鍊。
      </div>

      <div class="ctl-row" style="justify-content:flex-end;margin:0">
        <button class="btn primary" id="nmConfirm">✅ 確認定名並跨表聯動更新</button>
      </div>
    `;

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
        const r = await gasCall('renameHorseCascade', {
          oldName: horse.nameJp, newName: finalName, birthYear: horse.birthYear,
          region: reg, promoteToActive, gameYear: APP.gameYear
        });
        if (r.ranch) APP.ranch = r.ranch;
        if (r.activeHorses) APP.activeHorses = r.activeHorses;
        if (r.foals) APP.foals = r.foals;
        invalidateGraph(); APP.emit('all');
        toast(`✅ 定名完成：${finalName}（同步子代引用 ${r.updatedRefs || 0} 處）`);
      } catch (err) { toast('❌ 改名失敗：' + err.message); }
    });
  };
  renderInner();
  openModalWithHistory('editModal');
}

export function openFoalModal(foal = null) {
  const isNew = !foal;
  const f = foal ? Object.assign({}, foal) : {
    rowIndex: -1, birthYear: APP.gameYear, damRaw: '', sireRaw: '', foalName: '',
    sex: '牡', coat: '鹿毛', valuationText: '', marksText: '', status: '觀察', note: ''
  };
  const body = document.getElementById('editModalBody');
  body.innerHTML = `
    <div class="card-hd">
      <div class="card-title">${isNew ? '➕ 新增 09 幼駒觀察紀錄' : '✏️ 編輯 09 幼駒：' + escHtml(f.foalName)}</div>
      <button class="btn sm" id="fmClose">✕</button>
    </div>
    <div class="grid-3">
      <div class="field"><label>產年</label><input type="number" id="fmYr" value="${f.birthYear}"></div>
      <div class="field"><label>父馬名 *</label><input type="text" id="fmSire" value="${escHtml(f.sireRaw)}"></div>
      <div class="field"><label>母馬名 *</label><input type="text" id="fmDam" value="${escHtml(f.damRaw)}"></div>
      <div class="field"><label>胎次幼名（預設 母馬72）</label><input type="text" id="fmName" value="${escHtml(f.foalName)}" placeholder="留空自動 母馬72"></div>
      <div class="field"><label>性別</label><select id="fmSex">${optHtml(['牡','牝'], f.sex)}</select></div>
      <div class="field"><label>毛色</label><select id="fmCoat">${optHtml(['', ...ALL_10_COATS], normalizeCoatName(f.coat))}</select></div>
      <div class="field"><label>評價額</label><input type="text" id="fmVal" value="${escHtml(f.valuationText)}" placeholder="如 3.2億"></div>
      <div class="field"><label>河童/印數</label><input type="text" id="fmMarks" value="${escHtml(f.marksText)}" placeholder="如 ◎4 ○2"></div>
      <div class="field"><label>狀態</label><select id="fmStatus">${optHtml(['觀察','🔮預跑已驗','✅定案','🗑️SL捨棄'], f.status || '觀察')}</select></div>
    </div>
    <div class="field" style="margin-top:7px"><label>牧場長評語／S/L 預跑探查能力備註</label><input type="text" id="fmNote" value="${escHtml(f.note)}"></div>
    <div class="ctl-row" style="margin-top:10px;justify-content:space-between">
      ${!isNew ? '<button class="btn danger" id="fmDel">🗑️ 刪除幼駒紀錄</button>' : '<span></span>'}
      <button class="btn primary" id="fmSave">💾 儲存回 09 表</button>
    </div>
  `;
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
    const dam = body.querySelector('#fmDam').value.trim();
    const sire = body.querySelector('#fmSire').value.trim();
    const yr = Number(body.querySelector('#fmYr').value) || APP.gameYear;
    if (!dam && !sire) return toast('請至少填寫父馬或母馬名');
    const foalObj = {
      birthYear: yr, damRaw: dam, sireRaw: sire,
      foalName: body.querySelector('#fmName').value.trim() || formatTemporaryFoalName(dam, yr),
      sex: body.querySelector('#fmSex').value, coat: body.querySelector('#fmCoat').value,
      valuationText: body.querySelector('#fmVal').value.trim(), marksText: body.querySelector('#fmMarks').value.trim(),
      status: body.querySelector('#fmStatus').value, note: body.querySelector('#fmNote').value.trim()
    };
    closeTopModal(false);
    try {
      const r = await gasCall('upsertFoal', { foal: foalObj, rowIndex: f.rowIndex });
      if (r.foals) APP.foals = r.foals;
      APP.emit('foals');
      toast(`✅ 09 幼駒已儲存：${foalObj.foalName}`);
    } catch (err) { toast('❌ ' + err.message); }
  });
  body.querySelector('#fmDel')?.addEventListener('click', async () => {
    if (!confirm(`確定刪除 09 幼駒紀錄 ${f.foalName}？`)) return;
    closeTopModal(false);
    try {
      const r = await gasCall('deleteFoal', { rowIndex: f.rowIndex, foal: f });
      if (r.foals) APP.foals = r.foals;
      APP.emit('foals');
      toast(`🗑️ 已刪除 09 幼駒：${f.foalName}`);
    } catch (err) { toast('❌ ' + err.message); }
  });
}
