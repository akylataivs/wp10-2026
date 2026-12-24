/**
 * WP10 2026 V5.1 — 41 欄牧場馬匹四區手風琴編輯器（單列原子 Upsert + 🧬帶入主庫 + 父母自動聯結）
 */

import { APP, gasCall, toast } from './api.js';
import {
  escHtml, normKey, parseCoatInfo, inferRegionFromCountry,
  buildGraphIndex, renderPedigreeTreeHtml, invalidateGraph
} from './engine_graph.js';

const GRADES = ['', 'S+', 'S', 'A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'E+', 'E', 'F+', 'F', 'G+', 'G'];
const SP_LIST = ['', '79', '78', '75', '70', '65', ...GRADES.slice(1)];
const FIT_LIST = ['', '◎', '○', '▲', '△', '×'];
const GROWTHS = ['', '早熟', '早め', '普通', '遅め', '晩成', '覚醒', '早熟鍋底', '早め鍋底', '普通鍋底', '遅め鍋底', '晩成鍋底', '覚醒鍋底'];
const FACTORS = ['', 'スピ', 'スタ', 'パワ', '瞬発', '根性', '柔軟', '早熟', '晩成', '気性', '賢さ', '健康'];

function optHtml(list, val) {
  return list.map((x) => `<option value="${escHtml(x)}" ${String(val||'')===x?'selected':''}>${x || '-'}</option>`).join('');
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
  const ci = parseCoatInfo(h.coat, APP);
  const baseCoat = ci.baseCoat && !ci.baseCoat.includes('派手') ? ci.baseCoat : '';

  const sireOpts = [...new Set((APP.ranch || []).filter((x) => x.sex === '牡').map((x) => x.nameJp))];
  const damOpts = [...new Set((APP.ranch || []).filter((x) => x.sex === '牝').map((x) => x.nameJp))];

  const modal = document.getElementById('editModal');
  const body = document.getElementById('editModalBody');
  body.innerHTML = `
    <div class="card-hd">
      <div class="card-title">${isNew ? '➕ 新增牧場馬匹（完整 41 欄四區編輯）' : '✏️ 編輯 41 欄：' + escHtml(h.nameJp)}</div>
      <div class="ctl-row" style="margin:0">
        <button class="btn sm warn" id="rmFillMaster" title="依輸入的馬名從 21,885 筆主庫自動帶入父母/仔出/毛色/基因">🧬 帶入主庫基因</button>
        <button class="btn sm" id="rmClose">✕</button>
      </div>
    </div>

    <datalist id="dlSires">${sireOpts.map((n) => `<option value="${escHtml(n)}">`).join('')}</datalist>
    <datalist id="dlDams">${damOpts.map((n) => `<option value="${escHtml(n)}">`).join('')}</datalist>

    <details class="acc" open>
      <summary>① 基本身分、父母聯結、毛色 (41欄 AO) 與狀態</summary>
      <div class="grid-3" style="margin-top:7px">
        <div class="field"><label>馬名 *</label><input type="text" id="rmName" value="${escHtml(h.nameJp)}"></div>
        <div class="field"><label>生年</label><input type="number" id="rmYear" value="${h.birthYear || APP.gameYear}"></div>
        <div class="field"><label>性別</label><select id="rmSex">${optHtml(['牝', '牡'], h.sex)}</select></div>
        <div class="field"><label>父馬名（支援自動聯結）</label><input type="text" id="rmSire" list="dlSires" value="${escHtml(h.sireRaw||'')}"></div>
        <div class="field"><label>母馬名（選取自動繼承牝系）</label><input type="text" id="rmDam" list="dlDams" value="${escHtml(h.damRaw||'')}"></div>
        <div class="field"><label>狀態標籤</label><select id="rmStatus">${optHtml(['幼駒','現役中','在籍中','待買清單','🌟未來副系種馬','舊檔封存','已退役售出'], h.ranchStatus)}</select></div>
        <div class="field"><label>繫養地</label><select id="rmReg">${optHtml(['JP','EU','US'], h.region || 'JP')}</select></div>
        <div class="field"><label>Edit 位置</label><select id="rmEdit">${optHtml(['自家架空','競走馬Edit','繁殖牝馬Edit','史實無改'], h.editLocation)}</select></div>
        <div class="field"><label>基礎毛色（41欄 AO）</label><select id="rmCoatBase">${optHtml(['','白毛','尾花栗毛','尾花栃栗毛','芦毛','鹿毛','黒鹿毛','青鹿毛','青毛','栗毛','栃栗毛'], baseCoat)}</select></div>
        <div class="field"><label>先天特殊花紋 (+20%)</label>
          <label style="display:flex;align-items:center;gap:6px;padding:6px;background:var(--panel-2);border-radius:7px;cursor:pointer">
            <input type="checkbox" id="rmCoatFlashy" ${ci.isFlashy?'checked':''} style="width:auto"><span>🌟 派手な毛色</span>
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
        <div class="field"><label>ドラマ因子</label><input type="text" id="rmDrama" value="${escHtml(h.dramaFactor||'')}" placeholder="如 有 / A / 雷嵐"></div>
        <div class="field"><label>母馬活力 (0~10)</label><input type="number" min="0" max="10" id="rmVit" value="${h.vitality||0}"></div>
        <div class="field"><label>G1產駒數</label><input type="number" id="rmG1Off" value="${h.g1Offspring||0}"></div>
        <div class="field"><label>官方三冠資格</label>
          <label style="display:flex;align-items:center;gap:6px;padding:6px;background:var(--panel-2);border-radius:7px">
            <input type="checkbox" id="rm3C" ${h.hasTripleCrown?'checked':''} style="width:auto"> 具三冠資格
          </label>
        </div>
      </div>
    </details>

    <details class="acc">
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
        <div class="field"><label>気性</label><select id="rmTemp">${optHtml(['','大人','普通','荒','激'], h.temper)}</select></div>
        <div class="field"><label>脚質</label><select id="rmStyle">${optHtml(['','大逃','逃','先','差','追','自在'], h.runningStyle)}</select></div>
        <div class="field"><label>固有特性</label><input type="text" id="rmTrait" value="${escHtml(h.uniqueTrait||'')}"></div>
      </div>
    </details>

    <details class="acc" open>
      <summary>④ 即時 4 代血統圖譜預覽（隨父母欄位變動即時更新）</summary>
      <div id="rmPedPreview"></div>
    </details>

    <div class="ctl-row" style="margin-top:10px;justify-content:flex-end">
      ${!isNew ? '<button class="btn danger" id="rmDel">🗑️ 單列刪除</button>' : ''}
      <button class="btn primary" id="rmSave">💾 單列 Upsert 儲存（絕不覆蓋他機速錄）</button>
    </div>
  `;
  modal.classList.add('open');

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
  body.querySelector('#rmDam').addEventListener('change', () => {
    const damName = body.querySelector('#rmDam').value.trim();
    const damObj = (APP.ranch || []).find((x) => normKey(x.nameJp) === normKey(damName));
    if (damObj && damObj.femaleFamily && !body.querySelector('#rmFam').value.trim()) {
      body.querySelector('#rmFam').value = damObj.femaleFamily;
      toast(`🧬 已自動繼承母馬牝系：${damObj.femaleFamily}`);
    }
    refreshPed();
  });

  // 🧬 一鍵帶入主庫基因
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
    if (Array.isArray(m.factors)) {
      body.querySelector('#rmFac1').value = m.factors[0] || '';
      body.querySelector('#rmFac2').value = m.factors[1] || '';
    }
    if (m.coat) body.querySelector('#rmCoatBase').value = m.coat;
    if (m.birthCountry || m.country) body.querySelector('#rmReg').value = inferRegionFromCountry(m.birthCountry || m.country);
    if (m.turf) body.querySelector('#rmTurf').value = m.turf;
    if (m.dirt) body.querySelector('#rmDirt').value = m.dirt;
    if (m.growth) body.querySelector('#rmGrow').value = m.growth;
    if (m.uniqueTrait) body.querySelector('#rmTrait').value = m.uniqueTrait;
    refreshPed();
    toast(`✅ 已從主庫帶入「${m.nameJp}」完整剛性基因與毛色！`);
  });

  body.querySelector('#rmClose').addEventListener('click', () => modal.classList.remove('open'));
  body.querySelector('#rmSave').addEventListener('click', async () => {
    const nm = body.querySelector('#rmName').value.trim();
    if (!nm) return toast('請填寫馬名');
    const bc = body.querySelector('#rmCoatBase').value;
    const isFl = body.querySelector('#rmCoatFlashy').checked;
    const coat = isFl ? (bc ? `${bc}｜派手な毛色` : '派手な毛色') : bc;
    const facs = [body.querySelector('#rmFac1').value, body.querySelector('#rmFac2').value].filter(Boolean).join(' ');

    const payloadHorse = Object.assign({}, h, {
      nameJp: nm, birthYear: Number(body.querySelector('#rmYear').value) || APP.gameYear,
      sex: body.querySelector('#rmSex').value, sireRaw: body.querySelector('#rmSire').value.trim(),
      damRaw: body.querySelector('#rmDam').value.trim(), ranchStatus: body.querySelector('#rmStatus').value,
      region: body.querySelector('#rmReg').value, editLocation: body.querySelector('#rmEdit').value,
      coat, note: body.querySelector('#rmNote').value.trim(),
      subOutput: Number(body.querySelector('#rmSub').value) || 0,
      shun: Number(body.querySelector('#rmShun').value) || 0,
      ji: Number(body.querySelector('#rmJi').value) || 0,
      sho: Number(body.querySelector('#rmSho').value) || 0,
      factorsRaw: facs, rivalBonus: body.querySelector('#rmRival').value,
      valuationWan: Number(body.querySelector('#rmVal').value) || 0,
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
    modal.classList.remove('open');
    try {
      const r = await gasCall('upsertRanchHorse', { horse: payloadHorse, originalKey: origKey });
      if (r.ranch) APP.ranch = r.ranch;
      invalidateGraph();
      APP.emit('ranch');
      toast(`✅ 單列 Upsert 成功：${nm}`);
    } catch (err) { toast('❌ 儲存失敗：' + err.message); }
  });

  body.querySelector('#rmDel')?.addEventListener('click', async () => {
    if (!confirm(`確定單列刪除 ${h.nameJp} (${h.birthYear})？`)) return;
    modal.classList.remove('open');
    try {
      const r = await gasCall('deleteRanchHorse', { nameJp: h.nameJp, birthYear: h.birthYear });
      if (r.ranch) APP.ranch = r.ranch;
      invalidateGraph();
      APP.emit('ranch');
      toast(`🗑️ 已刪除 ${h.nameJp}`);
    } catch (err) { toast('❌ ' + err.message); }
  });
}
