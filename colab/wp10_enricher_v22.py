# -*- coding: utf-8 -*-
"""
================================================================================
WP10 2026 Colab Pedigree & Subparam Enricher V2.2 (wp10_enricher_v22.py)
================================================================================
永續根治 1960s 歐美冷門母系與日本老母馬血統缺洞、神話污染與跨語斷鍊之離線 ETL：
1. Stage 0 — 舊快取消毒＋主庫外部祖先污染清理＋分源解鎖：
   - 清除舊版 Wikidata 誤撈之古羅馬/王室/希臘神話人物（如 Pompilia -80、Mary Tudor 1496、
     Pharis 父 Hermes、Europa、Andromeda 等）與生年/自迴圈異常節點
   - 將 V2.1 單一 pedChecked=True 升級為分源 checkedSources=["wikidata"]，立刻解鎖過去
     被 Wikidata 查無而永久跳過的數千匹 1930-1970 冷門母馬
2. Stage 1 — 核心名冊獨立七角 (s7) ＋ 34 國後綴同步 ＋ 本地圖譜重建
3. Stage 2A — 日文維基百科 API 批次補外國馬英文名（每批 40 匹約 0.3 秒）
4. Stage 2B — 雙主力「5 代靜態血統表」雪球閉包引擎（零 bs4 依賴，純 stdlib html.parser）：
   - 主力 A：PedigreeQuery (pedigreequery.com) 5 代靜態血統表（一次撈回最多 62 個祖先節點，
     專治 Anthracite / Bolaris / Amazon Warrior / Tamerett / Glance 等歐美冷門母系）
   - 主力 B：netkeiba DB (db.netkeiba.com/horse/ped/{id}/) 5 代靜態血統表（專治 トウメイ /
     トシマンナ 等日本馬與輸入繁殖母馬）
   - 備援 C：Wikidata SPARQL 嚴格馬匹實體批次補漏
   - 雪球排程：依「01 牧場優先 -> 高價值馬 -> 下游影響馬匹數多寡」排序，修 1 匹關鍵老母馬
     直接連帶補滿數十匹後代的 ped2/ped3，且每 20 筆自動斷點存檔
5. Stage 3 — 雙輪 CP1252+Latin1 亂碼歸零斷言 ＋ 自動備份 ＋ 三格式輸出
   (.json / .json.gz / .json.gz.b64)
================================================================================
"""

from __future__ import annotations

import base64
import gzip
import html
from html.parser import HTMLParser
import json
import os
import re
import shutil
import time
import urllib.parse
from datetime import datetime
from typing import Any, Callable, Dict, List, Optional, Set, Tuple

try:
    import requests
except ImportError:
    requests = None

try:
    import openpyxl
except ImportError:
    openpyxl = None


# ============================================================================
# 1. 常數、標準化鍵、污染過濾器與雙輪亂碼清洗（與前端 V5.2.2 100% 同步）
# ============================================================================

COUNTRY_SUFFIX_RE = re.compile(
    r"[\(（]\s*(?:USA|GB|IRE|FR|JPN|JP|AUS|CAN|GER|ITY|NZ|ARG|BRZ|SAF|HK|UAE|"
    r"CHI|SWI|URU|PER|VEN|PAN|KOR|SIN|SPA|SWE|POL|CZE|HUN|AUT|BEL|HOL|DEN|NOR|TUR|IND|MEX|PR)\s*[\)）]",
    re.IGNORECASE,
)
WIKI_DISAMBIG_RE = re.compile(
    r"\s*[\(（]\s*(?:horse|racehorse|thoroughbred|stallion|mare|競走馬|馬|\d{4}\s*horse)\s*[\)）]\s*$",
    re.IGNORECASE,
)
NORM_STRIP_RE = re.compile(r"[\s\u3000.\-'’`·・()（）\[\]【】]")
LATIN_ONLY_RE = re.compile(r"^[A-Za-z0-9\s.'’\-()&,/]+$")
KANA_OR_CJK_RE = re.compile(r"[\u3040-\u30ff\u4e00-\u9faf]")

POLLUTED_ENTITY_RE = re.compile(
    r"(?:\bKing of\b|\bQueen of\b|\bDuke of\b|\bPrince of\b|\bEmperor\b|\bEmpress\b|"
    r"\bHenry VII\b|\bElizabeth of York\b|\bNuma Pompilius\b|\bTatia\b|\bHermes\b|"
    r"\bPhylodameia\b|\bCepheus\b|\bCassiopeia\b|\bAgenor\b|\bAlphesiboea\b|"
    r"\bCisseus\b|\bTelecleia\b|\bNereus\b|\bZeus\b|\bPoseidon\b|\bApollo\b|"
    r"アメリカ合衆国|イギリス国王|ローマ王|神話)",
    re.IGNORECASE,
)

CP1252_REV: Dict[int, int] = {
    0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85,
    0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A,
    0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92,
    0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
    0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C,
    0x017E: 0x9E, 0x0178: 0x9F,
}
MOJI_RE = re.compile(
    r"(?:[\u00c2-\u00f4][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017D\u017E"
    r"\u0192\u02C6\u02DC\u2013-\u2026\u2030\u2039\u203A\u20AC\u2122]+)+"
)

VALID_GRADES = {
    "S+", "S", "A+", "A", "B+", "B", "C+", "C",
    "D+", "D", "E+", "E", "F+", "F", "G+", "G",
}
RARE_COAT_WORDS = ("白毛", "尾花栗毛", "尾花栃栗毛", "尾栗", "尾栃", "芦毛")

COAT_ABBREV_MAP = {"尾栗": "尾花栗毛", "尾花栗": "尾花栗毛", "尾栃": "尾花栃栗毛", "尾栃栗": "尾花栃栗毛", "黒鹿": "黒鹿毛", "青鹿": "青鹿毛", "栃栗": "栃栗毛", "白": "白毛", "芦": "芦毛", "青": "青毛", "鹿": "鹿毛", "栗": "栗毛"}

def normalize_coat_name(raw_coat: Any, horse_name: Any = "") -> str:
    nk = norm_key(horse_name)
    if nk in ("サッカーボーイ", "soccerboy"):
        return "尾花栃栗毛"
    raw = str(raw_coat or "").strip()
    if not raw:
        return ""
    toks = [x.strip() for x in re.split(r"[｜|,，/\s]+", raw) if x.strip() and "派手" not in x]
    base = toks[0] if toks else ""
    return COAT_ABBREV_MAP.get(base, base)
DEFAULT_OMIT_STR = {"", "無", "未設定", "普通", "NON_ST"}
KEEP_ALWAYS_KEYS = {
    "id", "nameJp", "nameEn", "birthYear", "sex",
    "sireRaw", "damRaw", "subOutput", "tier",
}
HTTP_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 "
    "WP10-Pedigree-Enricher/2.2"
)


def norm_key(s: Any) -> str:
    if not s:
        return ""
    stripped = COUNTRY_SUFFIX_RE.sub("", str(s).strip())
    return NORM_STRIP_RE.sub("", stripped.lower())


def clean_mojibake(text: Any) -> str:
    s = "" if text is None else str(text)
    if not s:
        return s
    for _ in range(2):
        def _repl(m: re.Match) -> str:
            seq = m.group(0)
            b = bytearray()
            for ch in seq:
                cp = ord(ch)
                if cp <= 0xFF:
                    b.append(cp)
                elif cp in CP1252_REV:
                    b.append(CP1252_REV[cp])
                else:
                    return seq
            try:
                decoded = b.decode("utf-8", errors="strict")
                return seq if "\ufffd" in decoded else decoded
            except UnicodeDecodeError:
                return seq

        nxt = MOJI_RE.sub(_repl, s)
        if nxt == s:
            break
        s = nxt
    return s


def count_mojibake(text: str) -> int:
    return len(MOJI_RE.findall(text or ""))


def is_foreign_horse(h: Dict[str, Any]) -> bool:
    bc = str(h.get("birthCountry") or h.get("country") or "").strip()
    if bc:
        return bc != "日本" and bc.upper() != "JP"
    srcs = h.get("sources") or []
    if any("海外" in str(x) for x in srcs):
        return True
    aff = str(h.get("affiliation") or "")
    if "海外" in aff or "○外" in aff:
        return True
    return False


def is_clean_english_name(s: Any) -> bool:
    if not s:
        return False
    t = str(s).strip()
    return bool(t and LATIN_ONLY_RE.match(t) and re.search(r"[A-Za-z]{2,}", t))


def clean_horse_label(raw: Any) -> str:
    if not raw:
        return ""
    t = html.unescape(str(raw)).strip()
    t = WIKI_DISAMBIG_RE.sub("", t)
    t = COUNTRY_SUFFIX_RE.sub("", t).strip()
    # 移除 PedigreeQuery/netkeiba 尾端出生年與毛色標籤，如 "Hyperion 1930" 或 "Hyperion (1930)"
    t = re.sub(r"\s*[\(（]\s*\d{4}\s*[\)）]\s*$", "", t)
    t = re.sub(r"\s+\*?\d{4}\s*$", "", t)
    t = re.sub(r"^[\*\s]+", "", t)
    t = re.sub(r"\s+", " ", t).strip()
    return t


def normalize_grade(val: Any) -> str:
    s = str(val or "").strip().upper().replace("＋", "+")
    return s if s in VALID_GRADES else ""


def parse_year(val: Any) -> int:
    if not val:
        return 0
    m = re.search(r"(-?\d{2,4})", str(val))
    return int(m.group(1)) if m else 0


def is_polluted_record(rec: Dict[str, Any], key_hint: str = "") -> Tuple[bool, str]:
    """偵測舊版 Wikidata 誤混入的王室、希臘神話、古羅馬人物與自迴圈異常紀錄。"""
    if not isinstance(rec, dict):
        return True, "not_dict"
    by = 0
    try:
        if rec.get("birthYear") not in (None, ""):
            by = int(rec.get("birthYear"))
    except (ValueError, TypeError):
        by = 0
    if by != 0 and (by < 1700 or by > 2030):
        return True, f"bad_birth_year:{by}"

    fields_to_check = [
        rec.get("nameEn"), rec.get("nameJp"),
        rec.get("sireRaw"), rec.get("damRaw"),
    ]
    p2 = rec.get("ped2")
    if isinstance(p2, list):
        fields_to_check.extend(p2)
    for fval in fields_to_check:
        if fval and POLLUTED_ENTITY_RE.search(str(fval)):
            return True, f"non_horse_entity:{str(fval)[:32]}"

    self_k = norm_key(key_hint or rec.get("nameEn") or rec.get("nameJp") or "")
    sire_k = norm_key(rec.get("sireRaw") or "")
    dam_k = norm_key(rec.get("damRaw") or "")
    if self_k and (sire_k == self_k or dam_k == self_k):
        return True, "self_parent_loop"
    return False, ""


# ============================================================================
# 2. 診斷報表 & Stage 0 快取消毒／合併／分源解鎖
# ============================================================================

def diagnose_master(
    horses: List[Dict[str, Any]],
    priority_ranch_names: Optional[Set[str]] = None,
    year_min: int = 1955,
    year_max: int = 2005,
) -> Dict[str, Any]:
    total = len(horses)
    playable = [h for h in horses if "外部祖先" not in (h.get("sources") or [])]
    ext_anc = total - len(playable)
    ranch_keys = {norm_key(x) for x in (priority_ranch_names or set()) if x}

    has_s7 = foreign_total = foreign_has_en = ped2_full = ped3_full = 0
    ped_missing_slots_sum = focus_missing_ped = focus_missing_en = 0
    ranch_matched = ranch_ped2_full = ranch_ped3_full = 0

    for h in playable:
        s7 = str(h.get("s7") or "")
        if len([x for x in s7.split(",") if x]) == 7:
            has_s7 += 1
        fgn = is_foreign_horse(h)
        if fgn:
            foreign_total += 1
            if is_clean_english_name(h.get("nameEn")):
                foreign_has_en += 1
        p2 = h.get("ped2") if isinstance(h.get("ped2"), list) else []
        p3 = h.get("ped3") if isinstance(h.get("ped3"), list) else []
        p2_ok = sum(1 for x in p2[:4] if str(x or "").strip())
        p3_ok = sum(1 for x in p3[:8] if str(x or "").strip())
        if p2_ok == 4:
            ped2_full += 1
        if p3_ok == 8:
            ped3_full += 1
        miss = (4 - p2_ok) + (8 - p3_ok)
        ped_missing_slots_sum += miss

        hk = norm_key(h.get("nameJp") or h.get("nameEn"))
        if hk in ranch_keys:
            ranch_matched += 1
            if p2_ok == 4:
                ranch_ped2_full += 1
            if p3_ok == 8:
                ranch_ped3_full += 1

        by = int(h.get("birthYear") or 0)
        if year_min <= by <= year_max:
            if miss > 0:
                focus_missing_ped += 1
            if fgn and not is_clean_english_name(h.get("nameEn")):
                focus_missing_en += 1

    n_play = max(1, len(playable))
    return {
        "totalRecords": total,
        "playableHorses": len(playable),
        "externalAncestors": ext_anc,
        "s7Filled": has_s7,
        "s7CoveragePct": round(has_s7 / n_play * 100, 1),
        "foreignTotal": foreign_total,
        "foreignHasEn": foreign_has_en,
        "foreignEnCoveragePct": round(foreign_has_en / max(1, foreign_total) * 100, 1),
        "ped2Full": ped2_full,
        "ped2CoveragePct": round(ped2_full / n_play * 100, 1),
        "ped3Full": ped3_full,
        "ped3CoveragePct": round(ped3_full / n_play * 100, 1),
        "avgMissingSlots": round(ped_missing_slots_sum / n_play, 2),
        "focusRange": f"{year_min}-{year_max}",
        "focusMissingPed": focus_missing_ped,
        "focusMissingEn": focus_missing_en,
        "ranchMatched": ranch_matched,
        "ranchPed2Full": ranch_ped2_full,
        "ranchPed3Full": ranch_ped3_full,
    }


def sanitize_master_external_ancestors(horses: List[Dict[str, Any]]) -> Dict[str, Any]:
    """清理 WP10_Master_Clean.json 內已被舊版 Wikidata 污染的「外部祖先」節點。"""
    cleaned: List[Dict[str, Any]] = []
    removed_samples: List[str] = []
    removed = 0
    for h in horses:
        if "外部祖先" in (h.get("sources") or []):
            bad, reason = is_polluted_record(h)
            if bad:
                removed += 1
                if len(removed_samples) < 12:
                    removed_samples.append(f"{h.get('nameEn') or h.get('nameJp')} ({reason})")
                continue
        cleaned.append(h)
    horses[:] = cleaned
    return {"pollutedMasterAncestorsRemoved": removed, "samples": removed_samples}


def sanitize_and_merge_caches(
    legacy_cache_path: str = "",
    v2_cache_path: str = "",
    v21_cache_path: str = "",
    v22_cache_path: str = "",
) -> Tuple[Dict[str, Dict[str, Any]], Dict[str, Any]]:
    """
    合併並消毒既有所有版本快取：
    - 剔除所有古羅馬/神話/王室污染條目與空殼
    - 將 V2.1 的 pedChecked=True 轉為分源 checkedSources=["wikidata"]，解鎖 PedigreeQuery / netkeiba 重查
    """
    merged: Dict[str, Dict[str, Any]] = {}
    stats: Dict[str, Any] = {
        "legacyLoaded": 0, "v2Loaded": 0, "v21Loaded": 0, "v22Loaded": 0,
        "pollutedQuarantined": 0, "unlockedFromWikidataMiss": 0, "pollutedSamples": [],
    }

    def _merge_one(k_raw: str, val: Dict[str, Any], default_src: str, is_v21: bool = False):
        if not isinstance(val, dict):
            return
        nk = norm_key(k_raw)
        if not nk:
            return
        bad, reason = is_polluted_record(val, key_hint=k_raw)
        if bad:
            stats["pollutedQuarantined"] += 1
            if len(stats["pollutedSamples"]) < 12:
                stats["pollutedSamples"].append(f"{k_raw} ({reason})")
            return

        en = clean_horse_label(val.get("nameEn") or "")
        if not is_clean_english_name(en):
            en = ""
        jp = clean_horse_label(val.get("nameJp") or "")
        sire = clean_horse_label(val.get("sireRaw") or "")
        dam = clean_horse_label(val.get("damRaw") or "")
        p2 = [clean_horse_label(x) for x in (val.get("ped2") or [])[:4]] if isinstance(val.get("ped2"), list) else []
        checked_srcs: Set[str] = set(val.get("checkedSources") or [])
        if is_v21 and val.get("pedChecked"):
            checked_srcs.add("wikidata")
            if not sire and not dam:
                stats["unlockedFromWikidataMiss"] += 1

        if not (en or sire or dam or any(p2) or checked_srcs):
            return

        cur = merged.setdefault(nk, {})
        if en and not cur.get("nameEn"):
            cur["nameEn"] = en
        if jp and not cur.get("nameJp"):
            cur["nameJp"] = jp
        if sire and not cur.get("sireRaw"):
            cur["sireRaw"] = sire
        if dam and not cur.get("damRaw"):
            cur["damRaw"] = dam
        by = parse_year(val.get("birthYear"))
        if 1700 <= by <= 2030 and not cur.get("birthYear"):
            cur["birthYear"] = by
        if val.get("sex") and not cur.get("sex"):
            cur["sex"] = val["sex"]
        if any(p2):
            cur_p2 = list(cur.get("ped2") or ["", "", "", ""])
            while len(cur_p2) < 4:
                cur_p2.append("")
            for i in range(min(4, len(p2))):
                if not cur_p2[i] and p2[i]:
                    cur_p2[i] = p2[i]
            cur["ped2"] = cur_p2
        if checked_srcs:
            existing_cs = set(cur.get("checkedSources") or [])
            cur["checkedSources"] = sorted(existing_cs | checked_srcs)
        cur.setdefault("source", val.get("source") or default_src)

    for path, stat_key, tag, is_v21 in (
        (legacy_cache_path, "legacyLoaded", "LegacyWikidata", False),
        (v2_cache_path, "v2Loaded", "V2Cache", False),
        (v21_cache_path, "v21Loaded", "V21Wikidata", True),
        (v22_cache_path, "v22Loaded", "V22Snowball", False),
    ):
        if path and os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                raw = json.load(f)
            if isinstance(raw, dict):
                for k, v in raw.items():
                    _merge_one(k, v, tag, is_v21=is_v21)
                    stats[stat_key] += 1

    return merged, stats


# ============================================================================
# 3. Stage 1：核心名冊 s7 七角萃取 ＋ 本地圖譜重建
# ============================================================================

def _find_col(header_map: Dict[str, int], aliases: List[str]) -> int:
    for a in aliases:
        if a in header_map:
            return header_map[a]
    for h_norm, idx in header_map.items():
        for a in aliases:
            if a in h_norm:
                return idx
    return -1


def load_core_roster_subparams(xlsx_path: str) -> Dict[str, List[Dict[str, Any]]]:
    if openpyxl is None:
        raise RuntimeError("請先安裝 openpyxl")
    if not os.path.exists(xlsx_path):
        raise FileNotFoundError(f"找不到核心名冊：{xlsx_path}")

    wb = openpyxl.load_workbook(xlsx_path, read_only=True, data_only=True)
    target_sheets = [nm for nm in wb.sheetnames if any(k in nm for k in ("01_日本", "02_海外", "03_繁殖", "07_超級馬"))]
    index: Dict[str, List[Dict[str, Any]]] = {}

    for sname in target_sheets:
        ws = wb[sname]
        rows_iter = ws.iter_rows(values_only=True)
        try:
            raw_hdr = next(rows_iter)
        except StopIteration:
            continue
        header_map = {}
        for ci, val in enumerate(raw_hdr):
            if val is None:
                continue
            cleaned = re.sub(r"\s+", "", str(val)).strip()
            if cleaned and cleaned not in header_map:
                header_map[cleaned] = ci

        c_name = _find_col(header_map, ["カタカナ馬名", "日本語名", "馬名", "競走馬名"])
        c_en = _find_col(header_map, ["アルファベット馬名", "英語名", "英文名", "欧名", "欧字名", "英名"])
        if c_name == c_en:
            c_name = _find_col(header_map, ["カタカナ馬名", "日本語名", "競走馬名"])
        c_yr = _find_col(header_map, ["生年"])
        c_sex = _find_col(header_map, ["性別", "性"])
        c_s7 = [
            _find_col(header_map, ["瞬発", "瞬発力"]),
            _find_col(header_map, ["根性", "勝負根性"]),
            _find_col(header_map, ["パワ", "パワー"]),
            _find_col(header_map, ["柔軟", "柔軟性"]),
            _find_col(header_map, ["健康"]),
            _find_col(header_map, ["精神", "精神力"]),
            _find_col(header_map, ["賢さ", "賢"]),
        ]
        if (c_name < 0 and c_en < 0) or any(c < 0 for c in c_s7):
            continue

        for row in rows_iter:
            nm = str(row[c_name]).strip() if (c_name >= 0 and c_name < len(row) and row[c_name]) else ""
            en_raw = str(row[c_en]).strip() if (c_en >= 0 and c_en < len(row) and row[c_en]) else ""
            if not nm and not en_raw:
                continue
            grades = [normalize_grade(row[c]) if c < len(row) else "" for c in c_s7]
            if not any(grades):
                continue
            by = 0
            if c_yr >= 0 and c_yr < len(row) and row[c_yr] is not None:
                try:
                    by = int(float(str(row[c_yr]).strip()))
                except ValueError:
                    by = 0
            sex = ""
            if c_sex >= 0 and c_sex < len(row) and row[c_sex]:
                sex = "牡" if "牡" in str(row[c_sex]) else ("牝" if "牝" in str(row[c_sex]) else "")
            en = ""
            if c_en >= 0 and c_en < len(row) and row[c_en]:
                cand_en = clean_horse_label(row[c_en])
                if is_clean_english_name(cand_en):
                    en = cand_en
            rec = {"nameJp": nm, "nameEn": en, "birthYear": by, "sex": sex, "s7": ",".join(grades)}
            for k_raw in (nm, en):
                nk = norm_key(k_raw)
                if nk:
                    index.setdefault(nk, []).append(rec)
    wb.close()
    return index


def inject_s7_from_core_roster(horses: List[Dict[str, Any]], roster_idx: Dict[str, List[Dict[str, Any]]]) -> Dict[str, int]:
    s7_added = en_added = 0
    for h in horses:
        if "外部祖先" in (h.get("sources") or []):
            continue
        cands = None
        for probe in (h.get("nameJp"), h.get("nameEn")):
            nk = norm_key(probe)
            if nk and nk in roster_idx:
                cands = roster_idx[nk]
                break
        if not cands:
            continue
        by = int(h.get("birthYear") or 0)
        sex = str(h.get("sex") or "")
        match = next(
            (c for c in cands if by and c["birthYear"] and abs(by - c["birthYear"]) <= 1 and (not sex or not c["sex"] or sex == c["sex"])),
            cands[0],
        )
        if match.get("s7") and h.get("s7") != match["s7"]:
            h["s7"] = match["s7"]
            s7_added += 1
        if match.get("nameEn") and is_foreign_horse(h) and not is_clean_english_name(h.get("nameEn")):
            h["nameEn"] = match["nameEn"]
            en_added += 1
    return {"s7Injected": s7_added, "enInjectedFromRoster": en_added}


def _split_05_name_cell(raw: Any) -> Tuple[str, str]:
    """拆分 05 表「系統名/ アルファベット馬名」欄位，回傳 (nameJp, nameEn)。"""
    s = html.unescape(str(raw or "")).strip()
    if not s:
        return "", ""
    # 常見格式：「ボールドラッド Bold Lad (IRE)」或「トキノミノル」
    m = re.match(r"^([^\x00-\x7F]+?)(?:[\s\u3000\r\n]+([A-Za-z][A-Za-z0-9\s.'’\-()&]+))?$", s)
    if m:
        jp = clean_horse_label(m.group(1))
        en = clean_horse_label(m.group(2) or "")
        return jp, (en if is_clean_english_name(en) else "")
    cleaned = clean_horse_label(s)
    if is_clean_english_name(cleaned):
        return "", cleaned
    return cleaned, ""


def _split_05_sire_bms_cell(raw: Any) -> Tuple[str, str]:
    """拆分 05 表「父名/ 母父名」欄位，回傳 (sireRaw, bmsRaw)。"""
    s = html.unescape(str(raw or "")).strip()
    if not s:
        return "", ""
    # 先剝除 ('77) 等年份消歧義括號與國籍後綴
    s = re.sub(r"[\(（]\s*['’]?\d{2,4}\s*[\)）]", "", s)
    s = COUNTRY_SUFFIX_RE.sub("", s)
    parts = [clean_horse_label(x) for x in re.split(r"[\r\n\s\u3000/／]+", s) if clean_horse_label(x)]
    if not parts:
        return "", ""
    sire = parts[0]
    bms = parts[1] if len(parts) >= 2 else ""
    return sire, bms


def load_05_system_sire_bms(xlsx_path: str) -> List[Dict[str, Any]]:
    """
    免爬網讀取《WP10_2026_核心名冊篩選表.xlsx》的「05_系統特性與父因子」
    （亦完全相容《WP10_2026_資料總表.xlsx》的「keitoutokusei_table1」），
    抽出 1,022 匹古典與現役種牡馬的 (日文名, 英文名, 生年, 父名, 母父名)。
    """
    if openpyxl is None:
        raise RuntimeError("請先安裝 openpyxl")
    if not os.path.exists(xlsx_path):
        raise FileNotFoundError(f"找不到檔案：{xlsx_path}")

    wb = openpyxl.load_workbook(xlsx_path, read_only=True, data_only=True)
    target_sheets = [
        nm for nm in wb.sheetnames
        if ("05_系統" in nm) or ("keitoutokusei" in nm.lower())
    ]
    records: List[Dict[str, Any]] = []
    for sname in target_sheets:
        ws = wb[sname]
        rows_iter = ws.iter_rows(values_only=True)
        try:
            raw_hdr = next(rows_iter)
        except StopIteration:
            continue
        header_map = {}
        for ci, val in enumerate(raw_hdr):
            if val is None:
                continue
            cleaned = re.sub(r"\s+", "", str(val)).strip()
            if cleaned and cleaned not in header_map:
                header_map[cleaned] = ci

        c_name = _find_col(header_map, ["系統名", "アルファベット馬名", "馬名"])
        c_yr = _find_col(header_map, ["生年"])
        c_sb = _find_col(header_map, ["父名/母父名", "父名", "母父名"])
        if c_name < 0 or c_sb < 0:
            continue

        for row in rows_iter:
            raw_nm = row[c_name] if c_name < len(row) else None
            raw_sb = row[c_sb] if c_sb < len(row) else None
            if not raw_nm or not raw_sb:
                continue
            jp, en = _split_05_name_cell(raw_nm)
            sire, bms = _split_05_sire_bms_cell(raw_sb)
            if not (jp or en) or not (sire or bms):
                continue
            by = 0
            if c_yr >= 0 and c_yr < len(row) and row[c_yr] is not None:
                try:
                    by = int(float(str(row[c_yr]).strip()))
                except ValueError:
                    by = 0
            records.append({
                "nameJp": jp or en,
                "nameEn": en,
                "birthYear": by,
                "sex": "牡",
                "sireRaw": sire,
                "bmsRaw": bms,
            })
    wb.close()
    return records


def inject_05_system_bms(
    horses: List[Dict[str, Any]],
    sys_records: List[Dict[str, Any]],
) -> Dict[str, int]:
    """
    將 05 表種牡馬的 (英文名, 父名, 母父名=ped2[2]) 零爬網回填至主庫與外部祖先節點：
    1. 命中主庫種馬 -> 補齊缺少的 nameEn、sireRaw、ped2[2] (外祖父/母父)
    2. 若該種馬有母馬節點且母馬缺 sireRaw -> 同步回填母馬父名，讓所有同母兄弟姐妹一起受益
    3. 主庫尚未收錄之古典種馬 -> 建立為「外部祖先」節點（含 sireRaw 與 ped2[2]）
    """
    by_id, by_name = build_local_lookup(horses)
    en_filled = sire_filled = bms_filled = dam_sire_filled = anc_added = 0

    for rec in sys_records:
        by = int(rec.get("birthYear") or 0)
        sire = rec.get("sireRaw") or ""
        bms = rec.get("bmsRaw") or ""
        en = rec.get("nameEn") or ""
        jp = rec.get("nameJp") or ""

        cands: List[Dict[str, Any]] = []
        seen_ids: Set[int] = set()
        for probe in (jp, en):
            nk = norm_key(probe)
            for h in (by_name.get(nk) or []):
                if id(h) not in seen_ids:
                    seen_ids.add(id(h))
                    cands.append(h)

        matched: Optional[Dict[str, Any]] = None
        if cands:
            pool = [c for c in cands if not c.get("sex") or c.get("sex") == "牡"] or cands
            if by > 1800:
                yr_ok = [c for c in pool if not int(c.get("birthYear") or 0) or abs(int(c["birthYear"]) - by) <= 2]
                if yr_ok:
                    pool = yr_ok
            matched = pool[0]

        if matched is not None:
            if en and is_foreign_horse(matched) and not is_clean_english_name(matched.get("nameEn")):
                matched["nameEn"] = en
                en_filled += 1
            if sire and not matched.get("sireRaw"):
                matched["sireRaw"] = sire
                sire_filled += 1
            if bms:
                p2 = list(matched.get("ped2") or ["", "", "", ""])
                while len(p2) < 4:
                    p2.append("")
                if not str(p2[2] or "").strip():
                    p2[2] = bms
                    matched["ped2"] = p2
                    bms_filled += 1
                # 若此種馬已有 damRaw 且母馬在圖譜中缺 sireRaw，順手補上母馬之父（即本馬母父）
                if matched.get("damRaw"):
                    dam_obj = lookup_parent_age_safe(by_id, by_name, matched.get("damRaw"), by, matched.get("damId"), "牝")
                    if dam_obj is not None and not dam_obj.get("sireRaw"):
                        dam_obj["sireRaw"] = bms
                        dam_sire_filled += 1
        else:
            anc_node: Dict[str, Any] = {
                "nameJp": jp or en,
                "nameEn": en,
                "birthYear": by,
                "sex": "牡",
                "sireRaw": sire,
                "damRaw": "",
                "sources": ["外部祖先"],
            }
            if bms:
                anc_node["ped2"] = ["", "", bms, ""]
            horses.append(anc_node)
            for nm in (anc_node["nameJp"], anc_node["nameEn"]):
                nk = norm_key(nm)
                if nk:
                    by_name.setdefault(nk, []).append(anc_node)
            anc_added += 1

    return {
        "enFilledFrom05": en_filled,
        "sireFilledFrom05": sire_filled,
        "bmsFilledFrom05": bms_filled,
        "damSirePropagatedFrom05": dam_sire_filled,
        "ancestorsAddedFrom05": anc_added,
    }


def build_local_lookup(horses: List[Dict[str, Any]]) -> Tuple[Dict[str, Dict[str, Any]], Dict[str, List[Dict[str, Any]]]]:
    by_id: Dict[str, Dict[str, Any]] = {}
    by_name: Dict[str, List[Dict[str, Any]]] = {}
    for h in horses:
        if h.get("id") is not None and str(h.get("id")) != "":
            by_id[str(h["id"])] = h
        for nm in (h.get("nameJp"), h.get("nameEn")):
            nk = norm_key(nm)
            if nk:
                by_name.setdefault(nk, []).append(h)
    return by_id, by_name


def lookup_parent_age_safe(
    by_id: Dict[str, Dict[str, Any]],
    by_name: Dict[str, List[Dict[str, Any]]],
    name: Any,
    child_year: int = 0,
    parent_id: Any = None,
    expected_sex: str = "",
) -> Optional[Dict[str, Any]]:
    if parent_id is not None and str(parent_id) in by_id:
        return by_id[str(parent_id)]
    nk = norm_key(name)
    if not nk:
        return None
    cands = by_name.get(nk)
    if not cands:
        return None
    if len(cands) == 1:
        return cands[0]
    pool = [c for c in cands if not expected_sex or not c.get("sex") or c.get("sex") == expected_sex] or cands
    if child_year > 1800:
        valid = [c for c in pool if not int(c.get("birthYear") or 0) or 3 <= (child_year - int(c["birthYear"])) <= 35]
        if valid:
            pool = valid
    pool.sort(
        key=lambda c: (
            1 if (c.get("sireRaw") or c.get("damRaw")) else 0,
            0 if "外部祖先" in (c.get("sources") or []) else 1,
            int(c.get("birthYear") or 0),
        ),
        reverse=True,
    )
    return pool[0]


def rebuild_ped2_ped3_from_graph(horses: List[Dict[str, Any]]) -> Dict[str, int]:
    by_id, by_name = build_local_lookup(horses)
    filled_slots = horses_improved = 0

    def _disp(obj: Optional[Dict[str, Any]], fb: str) -> str:
        if not obj:
            return clean_horse_label(fb)
        if is_foreign_horse(obj) and is_clean_english_name(obj.get("nameEn")):
            return obj["nameEn"]
        return clean_horse_label(obj.get("nameJp") or obj.get("nameEn") or fb)

    for h in horses:
        if "外部祖先" in (h.get("sources") or []):
            continue
        by = int(h.get("birthYear") or 0)
        f = lookup_parent_age_safe(by_id, by_name, h.get("sireRaw"), by, h.get("sireId"), "牡")
        m = lookup_parent_age_safe(by_id, by_name, h.get("damRaw"), by, h.get("damId"), "牝")
        f_by = int(f.get("birthYear") or (by - 8 if by else 0)) if f else 0
        m_by = int(m.get("birthYear") or (by - 8 if by else 0)) if m else 0

        old_p2 = list(h.get("ped2") or [])
        old_p3 = list(h.get("ped3") or [])
        p2 = [(old_p2[i] if i < len(old_p2) else "") or "" for i in range(4)]
        p3 = [(old_p3[i] if i < len(old_p3) else "") or "" for i in range(8)]

        g2_specs = [
            (f, "sireRaw", "sireId", f_by, "牡", 0),
            (f, "damRaw", "damId", f_by, "牝", 1),
            (m, "sireRaw", "sireId", m_by, "牡", 2),
            (m, "damRaw", "damId", m_by, "牝", 3),
        ]
        g2_objs: List[Optional[Dict[str, Any]]] = [None, None, None, None]
        local_added = 0

        for par, raw_k, id_k, py, sx, idx in g2_specs:
            obj = None
            if par and (par.get(raw_k) or par.get(id_k)):
                obj = lookup_parent_age_safe(by_id, by_name, par.get(raw_k), py, par.get(id_k), sx)
                cand = _disp(obj, str(par.get(raw_k) or ""))
                if not p2[idx] and cand:
                    p2[idx] = cand
                    local_added += 1
            if obj is None and p2[idx]:
                obj = lookup_parent_age_safe(by_id, by_name, p2[idx], py, None, sx)
            g2_objs[idx] = obj

        for par_obj, base_idx in ((f, 0), (m, 4)):
            if par_obj and isinstance(par_obj.get("ped2"), list):
                for j in range(min(4, len(par_obj["ped2"]))):
                    cand = clean_horse_label(par_obj["ped2"][j])
                    if not p3[base_idx + j] and cand:
                        p3[base_idx + j] = cand
                        local_added += 1

        for gi, g2 in enumerate(g2_objs):
            g2_by = int(g2.get("birthYear") or 0) if g2 else 0
            for offset, raw_k, id_k, sx in ((0, "sireRaw", "sireId", "牡"), (1, "damRaw", "damId", "牝")):
                p3_idx = gi * 2 + offset
                if p3[p3_idx]:
                    continue
                if g2 and (g2.get(raw_k) or g2.get(id_k)):
                    g3_obj = lookup_parent_age_safe(by_id, by_name, g2.get(raw_k), g2_by, g2.get(id_k), sx)
                    cand = _disp(g3_obj, str(g2.get(raw_k) or ""))
                    if cand:
                        p3[p3_idx] = cand
                        local_added += 1

        if local_added > 0:
            h["ped2"] = p2
            h["ped3"] = p3
            filled_slots += local_added
            horses_improved += 1

    return {"horsesImproved": horses_improved, "slotsFilled": filled_slots}


# ============================================================================
# 4. Stage 2A：日文維基百科 API 批次補外國馬英文名
# ============================================================================

def parse_jawiki_langlinks_response(data: Dict[str, Any]) -> Dict[str, str]:
    out: Dict[str, str] = {}
    q = data.get("query") or {}
    alias_to_orig: Dict[str, List[str]] = {}
    for arr_key in ("normalized", "redirects"):
        for item in q.get(arr_key) or []:
            frm, to = item.get("from"), item.get("to")
            if frm and to:
                alias_to_orig.setdefault(to, []).append(frm)
                if frm in alias_to_orig:
                    alias_to_orig[to].extend(alias_to_orig[frm])

    for page in (q.get("pages") or {}).values():
        title = page.get("title") or ""
        lls = page.get("langlinks") or []
        if not lls:
            continue
        en_raw = lls[0].get("*") or lls[0].get("title") or ""
        en_clean = clean_horse_label(en_raw)
        if not is_clean_english_name(en_clean):
            continue
        for t in [title] + alias_to_orig.get(title, []):
            base_jp = clean_horse_label(t)
            if base_jp:
                out[norm_key(base_jp)] = en_clean
    return out


def fetch_jawiki_en_names_batch(
    jp_names: List[str],
    batch_size: int = 40,
    sleep_sec: float = 0.25,
    timeout: int = 15,
) -> Dict[str, str]:
    if requests is None or not jp_names:
        return {}
    sess = requests.Session()
    sess.headers.update({"User-Agent": HTTP_UA})
    found: Dict[str, str] = {}
    unique_names = list(dict.fromkeys(x.strip() for x in jp_names if x and KANA_OR_CJK_RE.search(x)))

    for suffix in ("", "_(競走馬)"):
        targets = unique_names if not suffix else [nm for nm in unique_names if norm_key(nm) not in found]
        for i in range(0, len(targets), batch_size):
            chunk = [f"{nm}{suffix}" for nm in targets[i : i + batch_size]]
            params = {
                "action": "query",
                "titles": "|".join(chunk),
                "prop": "langlinks",
                "lllang": "en",
                "lllimit": "500",
                "redirects": "1",
                "format": "json",
            }
            try:
                r = sess.get("https://ja.wikipedia.org/w/api.php", params=params, timeout=timeout)
                if r.status_code == 200:
                    found.update(parse_jawiki_langlinks_response(r.json()))
            except Exception:
                pass
            time.sleep(sleep_sec)
    return found


# ============================================================================
# 5. Stage 2B：零依賴 5 代血統靜態表解析器（PedigreeQuery + netkeiba DB）
# ============================================================================

class _PedigreeTableParser(HTMLParser):
    """通用 HTML 5 代 rowspan 血統表解析器（支援 PedigreeQuery 與 netkeiba）。"""

    def __init__(self, target_table_classes: Tuple[str, ...]):
        super().__init__(convert_charrefs=True)
        self.target_classes = target_table_classes
        self.in_table = False
        self.table_depth = 0
        self.in_tr = False
        self.in_td = False
        self.cur_row: List[Dict[str, Any]] = []
        self.cur_cell: Optional[Dict[str, Any]] = None
        self.in_a = False
        self.rows: List[List[Dict[str, Any]]] = []

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]):
        ad = {k.lower(): (v or "") for k, v in attrs}
        if tag == "table":
            cls = ad.get("class", "").lower()
            if not self.in_table and any(tc in cls for tc in self.target_classes):
                self.in_table = True
                self.table_depth = 1
                self.rows = []
            elif self.in_table:
                self.table_depth += 1
            return
        if not self.in_table:
            return
        if tag == "tr":
            self.in_tr = True
            self.cur_row = []
        elif tag in ("td", "th") and self.in_tr:
            self.in_td = True
            try:
                rs = max(1, int(ad.get("rowspan", "1") or "1"))
            except ValueError:
                rs = 1
            self.cur_cell = {"rowspan": rs, "links": [], "text_parts": []}
        elif tag == "a" and self.in_td and self.cur_cell is not None:
            self.in_a = True
            self.cur_cell["links"].append({"href": ad.get("href", ""), "text": ""})

    def handle_endtag(self, tag: str):
        if tag == "table" and self.in_table:
            self.table_depth -= 1
            if self.table_depth <= 0:
                self.in_table = False
            return
        if not self.in_table:
            return
        if tag == "a" and self.in_a:
            self.in_a = False
        elif tag in ("td", "th") and self.in_td and self.cur_cell is not None:
            self.in_td = False
            self.cur_row.append(self.cur_cell)
            self.cur_cell = None
        elif tag == "tr" and self.in_tr:
            self.in_tr = False
            if self.cur_row:
                self.rows.append(self.cur_row)

    def handle_data(self, data: str):
        if not (self.in_table and self.in_td and self.cur_cell is not None):
            return
        txt = data.strip()
        if not txt:
            return
        self.cur_cell["text_parts"].append(txt)
        if self.in_a and self.cur_cell["links"]:
            self.cur_cell["links"][-1]["text"] += (" " if self.cur_cell["links"][-1]["text"] else "") + txt


def _extract_cell_horse_info(cell: Dict[str, Any]) -> Tuple[str, int, str]:
    """從單一血統格抽出 (主名, 出生年, 備用英文名)。"""
    raw_text = " ".join(cell.get("text_parts") or [])
    m_yr = re.search(r"\b(1[789]\d{2}|20[0-2]\d)\b", raw_text)
    yr = int(m_yr.group(1)) if m_yr else 0

    cand_names: List[str] = []
    for lk in cell.get("links") or []:
        t = clean_horse_label(lk.get("text") or "")
        if t and len(t) >= 2 and not re.match(r"^(?:\d+|[A-Za-z]\d+|\d+-[a-z]|血統|産駒)$", t):
            cand_names.append(t)
    if not cand_names and cell.get("text_parts"):
        first = clean_horse_label(cell["text_parts"][0])
        if first and len(first) >= 2:
            cand_names.append(first)

    if not cand_names:
        return "", yr, ""

    primary = cand_names[0]
    alt_en = ""
    for cn in cand_names[1:]:
        if is_clean_english_name(cn) and norm_key(cn) != norm_key(primary):
            alt_en = cn
            break
    if not alt_en and not is_clean_english_name(primary):
        m_en = re.search(r"([A-Za-z][A-Za-z0-9\s.'’\-]{2,40})", raw_text)
        if m_en:
            en_c = clean_horse_label(m_en.group(1))
            if is_clean_english_name(en_c) and not re.match(r"^(?:USA|GB|IRE|FR|JPN|AUS|CAN|GER|ITY|NZ)$", en_c, re.I):
                alt_en = en_c
    return primary, yr, alt_en


def _extract_5gen_edges_from_rows(
    root_name: str,
    root_year: int,
    rows: List[List[Dict[str, Any]]],
    source_tag: str,
) -> Dict[str, Dict[str, Any]]:
    """
    將標準 5 代血統表（32 列，rowspan 16/8/4/2/1）展開為完整的「每節點 -> (sire, dam, ped2)」字典。
    單次解析最多可同時補齊 31 個血統節點（含 root 與其前 4 代全部父/母關係，涵蓋全部 5 代 62 位祖先）！
    """
    if not rows:
        return {}

    # 建立 row_idx -> {gen_level (1..5): cell} 的正規網格
    # 每個 rowspan 對應世代：16 -> gen1 (2格), 8 -> gen2 (4格), 4 -> gen3 (8格), 2 -> gen4 (16格), 1 -> gen5 (32格)
    total_rows = len(rows)
    if total_rows < 4:
        return {}

    # 依實際最大 rowspan 自動推算總列數倍率（支援 32 列 5 代或 16 列 4 代）
    max_rs = max((c["rowspan"] for r in rows for c in r), default=1)
    if max_rs >= 16:
        rs_to_gen = {16: 1, 8: 2, 4: 3, 2: 4, 1: 5}
        grid_rows = 32
    elif max_rs >= 8:
        rs_to_gen = {8: 1, 4: 2, 2: 3, 1: 4}
        grid_rows = 16
    elif max_rs >= 4:
        rs_to_gen = {4: 1, 2: 2, 1: 3}
        grid_rows = 8
    else:
        return {}

    # 建立二維佔用表，依 HTML rowspan 規則精準定位每個儲存格到 (row_idx, col_gen)
    max_cols = max(rs_to_gen.values())
    occupied = [[False] * max_cols for _ in range(max(grid_rows, total_rows))]
    gen_slots: Dict[int, List[Optional[Dict[str, Any]]]] = {
        g: [None] * (2 ** g) for g in range(1, max_cols + 1)
    }

    for r_idx, row in enumerate(rows[:grid_rows]):
        col_ptr = 0
        for cell in row:
            while col_ptr < max_cols and occupied[r_idx][col_ptr]:
                col_ptr += 1
            if col_ptr >= max_cols:
                break
            rs = cell["rowspan"]
            gen = col_ptr + 1
            span_expected = max(1, grid_rows // (2 ** gen))
            slot_idx = r_idx // span_expected
            if 0 <= slot_idx < len(gen_slots[gen]) and gen_slots[gen][slot_idx] is None:
                nm, yr, alt_en = _extract_cell_horse_info(cell)
                if nm:
                    gen_slots[gen][slot_idx] = {
                        "name": nm,
                        "birthYear": yr,
                        "altEn": alt_en,
                        "sex": "牡" if (slot_idx % 2 == 0) else "牝",
                    }
            for dr in range(rs):
                if r_idx + dr < len(occupied):
                    occupied[r_idx + dr][col_ptr] = True
            col_ptr += 1

    out: Dict[str, Dict[str, Any]] = {}

    def _put_node(
        node_name: str,
        node_year: int,
        node_sex: str,
        alt_en: str,
        sire_obj: Optional[Dict[str, Any]],
        dam_obj: Optional[Dict[str, Any]],
        p2_objs: List[Optional[Dict[str, Any]]],
    ):
        clean_nm = clean_horse_label(node_name)
        nk = norm_key(clean_nm)
        if not nk:
            return
        sire_nm = clean_horse_label(sire_obj["name"]) if sire_obj else ""
        dam_nm = clean_horse_label(dam_obj["name"]) if dam_obj else ""
        p2_list = [clean_horse_label(o["name"]) if o else "" for o in p2_objs[:4]]
        if not (sire_nm or dam_nm or any(p2_list)):
            return

        # 父子年齡差合理性防呆（3..35 歲）
        if node_year > 1800:
            if sire_obj and sire_obj.get("birthYear") and not (3 <= node_year - sire_obj["birthYear"] <= 35):
                sire_nm = ""
            if dam_obj and dam_obj.get("birthYear") and not (3 <= node_year - dam_obj["birthYear"] <= 35):
                dam_nm = ""

        en_val = clean_nm if is_clean_english_name(clean_nm) else (alt_en if is_clean_english_name(alt_en) else "")
        jp_val = clean_nm if KANA_OR_CJK_RE.search(clean_nm) else ""
        rec = {
            "source": source_tag,
            "nameEn": en_val,
            "nameJp": jp_val,
            "birthYear": node_year if 1700 <= node_year <= 2030 else 0,
            "sex": node_sex,
            "sireRaw": sire_nm,
            "damRaw": dam_nm,
            "ped2": p2_list if any(p2_list) else [],
            "checkedSources": [source_tag],
        }
        bad, _ = is_polluted_record(rec, key_hint=clean_nm)
        if bad:
            return
        out[nk] = rec

    # 1. Root horse -> gen1 (sire, dam) + gen2 (ped2)
    g1 = gen_slots.get(1, [None, None])
    g2 = gen_slots.get(2, [None, None, None, None])
    _put_node(root_name, root_year, "", "", g1[0], g1[1], g2)

    # 2. Snowball explode: every node in gen 1..(max_cols-1) -> its sire, dam, ped2
    for g in range(1, max_cols):
        cur_lvl = gen_slots.get(g, [])
        nxt_lvl = gen_slots.get(g + 1, [])
        nxt2_lvl = gen_slots.get(g + 2, []) if (g + 2) <= max_cols else []
        for idx, node in enumerate(cur_lvl):
            if not node:
                continue
            s_obj = nxt_lvl[idx * 2] if idx * 2 < len(nxt_lvl) else None
            d_obj = nxt_lvl[idx * 2 + 1] if idx * 2 + 1 < len(nxt_lvl) else None
            p2_slice = (
                [nxt2_lvl[idx * 4 + j] if idx * 4 + j < len(nxt2_lvl) else None for j in range(4)]
                if nxt2_lvl
                else []
            )
            _put_node(node["name"], node.get("birthYear", 0), node.get("sex", ""), node.get("altEn", ""), s_obj, d_obj, p2_slice)

    return out


def parse_pedigreequery_html(html_text: str, horse_name: str, expected_year: int = 0) -> Dict[str, Dict[str, Any]]:
    """解析 PedigreeQuery 5 代血統頁 HTML，驗證生年並展開全 5 代雪球節點。"""
    if not html_text:
        return {}
    # 從標題或馬名資訊列抽出生年做同名防撞驗證
    m_head = re.search(r"<h1[^>]*>(.*?)</h1>", html_text, re.IGNORECASE | re.DOTALL)
    head_txt = re.sub(r"<[^>]+>", " ", m_head.group(1)) if m_head else ""
    m_yr = re.search(r"\b(1[789]\d{2}|20[0-2]\d)\b", head_txt)
    page_yr = int(m_yr.group(1)) if m_yr else 0
    if expected_year > 1800 and page_yr > 1800 and abs(page_yr - expected_year) > 5:
        return {}

    parser = _PedigreeTableParser(("pedigreetable",))
    parser.feed(html_text)
    if not parser.rows:
        return {}
    return _extract_5gen_edges_from_rows(horse_name, page_yr or expected_year, parser.rows, "PedigreeQuery")


def parse_pedigreequery_disambig_links(html_text: str, expected_year: int = 0) -> List[str]:
    """當 PedigreeQuery 回傳同名馬消歧義清單時，挑出最接近生年的子頁 slug。"""
    if not html_text:
        return []
    # PedigreeQuery 同名頁連結格式如 href="/anthracite2" 旁附生年 1953
    cands: List[Tuple[int, str]] = []
    for m in re.finditer(r'href="/([a-z0-9_+%\-]+)"[^>]*>([^<]{2,50})</a>([^<\n]{0,60})', html_text, re.IGNORECASE):
        slug, label, tail = m.group(1), m.group(2).strip(), m.group(3)
        if slug.lower() in ("index.php", "pro", "forum", "help", "login", "register"):
            continue
        m_y = re.search(r"\b(1[789]\d{2}|20[0-2]\d)\b", label + " " + tail)
        yr = int(m_y.group(1)) if m_y else 0
        diff = abs(yr - expected_year) if (expected_year > 1800 and yr > 1800) else 99
        cands.append((diff, slug))
    cands.sort(key=lambda x: x[0])
    return [slug for _, slug in cands[:3]]


def parse_netkeiba_ped_html(html_text: str, horse_name: str, expected_year: int = 0) -> Dict[str, Dict[str, Any]]:
    """解析 netkeiba DB (/horse/ped/{id}/) 5 代靜態血統表。"""
    if not html_text:
        return {}
    parser = _PedigreeTableParser(("blood_table",))
    parser.feed(html_text)
    if not parser.rows:
        return {}
    return _extract_5gen_edges_from_rows(horse_name, expected_year, parser.rows, "netkeiba")


def parse_netkeiba_search_best_id(html_text: str, expected_name: str, expected_year: int = 0) -> str:
    """從 netkeiba 搜尋結果頁挑出最吻合馬名與生年的 10 碼 horse_id。"""
    if not html_text:
        return ""
    nk_target = norm_key(expected_name)
    cands: List[Tuple[int, int, str]] = []
    for m in re.finditer(
        r'href="(?:https://db\.netkeiba\.com)?/horse/(\d{10})/"[^>]*title="([^"]+)"(.*?)</tr>',
        html_text,
        re.IGNORECASE | re.DOTALL,
    ):
        hid, title, row_tail = m.group(1), html.unescape(m.group(2)).strip(), m.group(3)
        exact = 0 if norm_key(title) == nk_target else 1
        m_y = re.search(r"\b(1[89]\d{2}|20[0-2]\d)\b", row_tail)
        yr = int(m_y.group(1)) if m_y else 0
        ydiff = abs(yr - expected_year) if (expected_year > 1800 and yr > 1800) else 20
        cands.append((exact, ydiff, hid))
    if not cands:
        # 單筆直跳頁：直接抓 canonical /horse/(\d{10})/
        m_direct = re.search(r'/horse/(?:ped/)?(\d{10})/', html_text)
        return m_direct.group(1) if m_direct else ""
    cands.sort(key=lambda x: (x[0], x[1]))
    best = cands[0]
    if best[0] == 1 and best[1] > 5:
        return ""
    return best[2]


class PedigreeQueryClient:
    """PedigreeQuery 5 代靜態血統表客戶端（含同名馬消歧義與禮貌限速）。"""

    BASE = "https://www.pedigreequery.com/"

    def __init__(self, sleep_sec: float = 0.8, timeout: int = 18):
        self.sleep_sec = sleep_sec
        self.timeout = timeout
        self.session = requests.Session() if requests is not None else None
        if self.session is not None:
            self.session.headers.update({"User-Agent": HTTP_UA, "Accept-Language": "en-US,en;q=0.9"})

    @staticmethod
    def to_slug(name: str) -> str:
        s = clean_horse_label(name).lower()
        s = re.sub(r"['’]", "", s)
        s = re.sub(r"[^a-z0-9]+", "+", s).strip("+")
        return s

    def fetch_5gen(self, query_name: str, expected_year: int = 0) -> Dict[str, Dict[str, Any]]:
        if self.session is None or not is_clean_english_name(query_name):
            return {}
        slug = self.to_slug(query_name)
        if not slug:
            return {}
        try:
            r = self.session.get(self.BASE + slug, timeout=self.timeout)
            time.sleep(self.sleep_sec)
            if r.status_code != 200:
                return {}
            txt = r.text
            res = parse_pedigreequery_html(txt, query_name, expected_year)
            if res:
                return res
            # 若遇同名消歧義頁或年代不合，嘗試最接近生年的子頁 slug
            alt_slugs = parse_pedigreequery_disambig_links(txt, expected_year)
            for aslug in alt_slugs:
                if aslug.lower() == slug.lower():
                    continue
                r2 = self.session.get(self.BASE + aslug, timeout=self.timeout)
                time.sleep(self.sleep_sec)
                if r2.status_code == 200:
                    res2 = parse_pedigreequery_html(r2.text, query_name, expected_year)
                    if res2:
                        return res2
        except Exception:
            pass
        return {}


class NetkeibaPedClient:
    """netkeiba DB 5 代靜態血統表客戶端（專補日本馬與輸入繁殖母馬）。"""

    def __init__(self, sleep_sec: float = 0.9, timeout: int = 18):
        self.sleep_sec = sleep_sec
        self.timeout = timeout
        self.session = requests.Session() if requests is not None else None
        if self.session is not None:
            self.session.headers.update({"User-Agent": HTTP_UA, "Accept-Language": "ja,en;q=0.8"})

    @staticmethod
    def _decode_nk(resp: Any) -> str:
        raw = resp.content
        for enc in ("euc_jp", "utf-8", "cp932"):
            try:
                return raw.decode(enc)
            except UnicodeDecodeError:
                continue
        return resp.text

    def fetch_5gen(self, query_name: str, expected_year: int = 0) -> Dict[str, Dict[str, Any]]:
        if self.session is None or not query_name:
            return {}
        try:
            q_enc = urllib.parse.quote(clean_horse_label(query_name).encode("euc_jp", errors="ignore"))
            url = f"https://db.netkeiba.com/?pid=horse_list&word={q_enc}&match=1"
            r = self.session.get(url, timeout=self.timeout)
            time.sleep(self.sleep_sec)
            if r.status_code != 200:
                return {}
            hid = parse_netkeiba_search_best_id(self._decode_nk(r), query_name, expected_year)
            if not hid:
                return {}
            r_ped = self.session.get(f"https://db.netkeiba.com/horse/ped/{hid}/", timeout=self.timeout)
            time.sleep(self.sleep_sec)
            if r_ped.status_code != 200:
                return {}
            return parse_netkeiba_ped_html(self._decode_nk(r_ped), query_name, expected_year)
        except Exception:
            return {}


# ============================================================================
# 6. Wikidata SPARQL 備援（嚴格馬匹實體 + 污染攔截）
# ============================================================================

def _sparql_escape_literal(s: str) -> str:
    return s.replace("\\", "\\\\").replace('"', '\\"').replace("\n", " ").strip()


def build_wikidata_sparql_query(names: List[str], lang: str = "en") -> str:
    vals = " ".join(f'"{_sparql_escape_literal(n)}"@{lang}' for n in names if n.strip())
    return f"""
SELECT DISTINCT ?qName ?enLabel ?jaLabel ?birth ?sireEn ?sireJa ?damEn ?damJa ?ffEn ?fmEn ?mfEn ?mmEn WHERE {{
  VALUES ?qName {{ {vals} }}
  VALUES ?horseType {{ wd:Q726 wd:Q210826 wd:Q2442470 }}
  ?h rdfs:label ?qName .
  ?h wdt:P31 ?horseType .
  OPTIONAL {{ ?h wdt:P569 ?birth . }}
  OPTIONAL {{ ?h rdfs:label ?enLabel . FILTER(LANG(?enLabel) = "en") }}
  OPTIONAL {{ ?h rdfs:label ?jaLabel . FILTER(LANG(?jaLabel) = "ja") }}
  OPTIONAL {{
    ?h wdt:P22 ?f .
    OPTIONAL {{ ?f rdfs:label ?sireEn . FILTER(LANG(?sireEn) = "en") }}
    OPTIONAL {{ ?f rdfs:label ?sireJa . FILTER(LANG(?sireJa) = "ja") }}
    OPTIONAL {{ ?f wdt:P22 ?ff . ?ff rdfs:label ?ffEn . FILTER(LANG(?ffEn) = "en") }}
    OPTIONAL {{ ?f wdt:P25 ?fm . ?fm rdfs:label ?fmEn . FILTER(LANG(?fmEn) = "en") }}
  }}
  OPTIONAL {{
    ?h wdt:P25 ?m .
    OPTIONAL {{ ?m rdfs:label ?damEn . FILTER(LANG(?damEn) = "en") }}
    OPTIONAL {{ ?m rdfs:label ?damJa . FILTER(LANG(?damJa) = "ja") }}
    OPTIONAL {{ ?m wdt:P22 ?mf . ?mf rdfs:label ?mfEn . FILTER(LANG(?mfEn) = "en") }}
    OPTIONAL {{ ?m wdt:P25 ?mm . ?mm rdfs:label ?mmEn . FILTER(LANG(?mmEn) = "en") }}
  }}
}}
""".strip()


def parse_wikidata_bindings(
    bindings: List[Dict[str, Any]],
    expected_years: Optional[Dict[str, int]] = None,
) -> Dict[str, Dict[str, Any]]:
    exp = expected_years or {}
    grouped: Dict[str, List[Dict[str, Any]]] = {}

    def _v(row: Dict[str, Any], key: str) -> str:
        obj = row.get(key)
        return clean_horse_label(obj.get("value")) if isinstance(obj, dict) and obj.get("value") else ""

    for row in bindings:
        qn = _v(row, "qName")
        nk = norm_key(qn)
        if not nk:
            continue
        en = _v(row, "enLabel")
        jp = _v(row, "jaLabel")
        sire = _v(row, "sireEn") or _v(row, "sireJa")
        dam = _v(row, "damEn") or _v(row, "damJa")
        p2 = [_v(row, "ffEn"), _v(row, "fmEn"), _v(row, "mfEn"), _v(row, "mmEn")]
        by = parse_year((row.get("birth") or {}).get("value"))
        rec = {
            "source": "Wikidata_V22",
            "nameEn": en if is_clean_english_name(en) else "",
            "nameJp": jp,
            "birthYear": by,
            "sireRaw": sire,
            "damRaw": dam,
            "ped2": p2 if any(p2) else [],
            "checkedSources": ["wikidata"],
        }
        bad, _ = is_polluted_record(rec, key_hint=qn)
        if bad:
            continue
        grouped.setdefault(nk, []).append(rec)

    best_map: Dict[str, Dict[str, Any]] = {}
    for nk, cands in grouped.items():
        ey = exp.get(nk, 0)

        def _score(c: Dict[str, Any]) -> Tuple[int, int, int]:
            yr_score = 0
            if ey > 1800 and c["birthYear"] > 1800:
                diff = abs(ey - c["birthYear"])
                yr_score = 100 - min(diff, 100) if diff <= 12 else -50
            ped_score = (2 if c["sireRaw"] else 0) + (2 if c["damRaw"] else 0) + sum(1 for x in c["ped2"] if x)
            lang_score = (1 if c["nameEn"] else 0) + (1 if c["nameJp"] else 0)
            return (yr_score, ped_score, lang_score)

        cands.sort(key=_score, reverse=True)
        best_map[nk] = cands[0]
    return best_map


class WikidataBatchClient:
    ENDPOINT = "https://query.wikidata.org/sparql"

    def __init__(self, batch_size: int = 35, sleep_sec: float = 0.6, timeout: int = 35):
        self.batch_size = batch_size
        self.sleep_sec = sleep_sec
        self.timeout = timeout
        self.session = requests.Session() if requests is not None else None
        if self.session is not None:
            self.session.headers.update({"User-Agent": HTTP_UA, "Accept": "application/sparql-results+json"})

    def _run_batch(self, names: List[str], lang: str, expected_years: Dict[str, int]) -> Dict[str, Dict[str, Any]]:
        if not names or self.session is None:
            return {}
        sparql = build_wikidata_sparql_query(names, lang=lang)
        for attempt in range(3):
            try:
                r = self.session.post(self.ENDPOINT, data={"query": sparql}, timeout=self.timeout)
                if r.status_code == 200:
                    bindings = ((r.json()).get("results") or {}).get("bindings") or []
                    return parse_wikidata_bindings(bindings, expected_years)
                if r.status_code in (429, 500, 502, 503, 504):
                    time.sleep(2.0 * (attempt + 1))
            except Exception:
                time.sleep(1.5 * (attempt + 1))
        if len(names) > 10:
            mid = len(names) // 2
            left = self._run_batch(names[:mid], lang, expected_years)
            time.sleep(self.sleep_sec)
            left.update(self._run_batch(names[mid:], lang, expected_years))
            return left
        return {}

    def query_many(self, items: List[Dict[str, Any]]) -> Dict[str, Dict[str, Any]]:
        en_items = [x for x in items if is_clean_english_name(x["queryName"])]
        ja_items = [x for x in items if not is_clean_english_name(x["queryName"]) and KANA_OR_CJK_RE.search(x["queryName"])]
        exp_years = {x["key"]: int(x.get("birthYear") or 0) for x in items}
        results: Dict[str, Dict[str, Any]] = {}
        for lang, grp in (("en", en_items), ("ja", ja_items)):
            for i in range(0, len(grp), self.batch_size):
                chunk = grp[i : i + self.batch_size]
                names = [clean_horse_label(x["queryName"]) for x in chunk]
                results.update(self._run_batch(names, lang, exp_years))
                time.sleep(self.sleep_sec)
        return results


# ============================================================================
# 7. 雪球優先排程、快取寫回與多源閉包總控
# ============================================================================

def build_snowball_queue(
    horses: List[Dict[str, Any]],
    priority_ranch_names: Optional[Set[str]] = None,
    year_min: int = 1955,
    year_max: int = 2005,
    max_targets: int = 1500,
) -> List[Dict[str, Any]]:
    """
    依「牧場優先 (P1) -> 高價值馬 (P2) -> 其餘區間馬 (P3) -> 下游影響馬匹數多寡 (impact)」
    自動抽出最值得抓取 5 代血統表的斷鍊根節點！
    """
    ranch_keys = {norm_key(x) for x in (priority_ranch_names or set()) if x}
    by_id, by_name = build_local_lookup(horses)
    tasks: Dict[str, Dict[str, Any]] = {}

    def _add(name: str, birth_year: int, sex: str, pri: int, is_jp: bool, reason: str):
        clean_nm = clean_horse_label(name)
        nk = norm_key(clean_nm)
        if not nk:
            return
        cur = tasks.get(nk)
        if cur:
            cur["priority"] = min(cur["priority"], pri)
            cur["impact"] += 1
            if not cur["birthYear"] and birth_year > 1800:
                cur["birthYear"] = birth_year
            if is_clean_english_name(clean_nm) and not is_clean_english_name(cur["queryName"]):
                cur["queryName"] = clean_nm
            return
        tasks[nk] = {
            "key": nk,
            "queryName": clean_nm,
            "birthYear": birth_year,
            "sex": sex,
            "priority": pri,
            "impact": 1,
            "isJp": is_jp,
            "reason": reason,
        }

    for h in horses:
        if "外部祖先" in (h.get("sources") or []):
            continue
        by = int(h.get("birthYear") or 0)
        hk = norm_key(h.get("nameJp") or h.get("nameEn"))
        in_ranch = hk in ranch_keys
        is_rare_coat = any(w in str(h.get("coat") or "") for w in RARE_COAT_WORDS)
        is_high_val = (h.get("tier") in ("S", "A")) or (float(h.get("subOutput") or 0) >= 6) or is_rare_coat
        in_window = year_min <= by <= year_max
        if not in_ranch and not in_window:
            continue
        pri = 1 if in_ranch else (2 if is_high_val else 3)

        p2 = h.get("ped2") if isinstance(h.get("ped2"), list) else []
        p3 = h.get("ped3") if isinstance(h.get("ped3"), list) else []
        miss_p2 = sum(1 for i in range(4) if i >= len(p2) or not str(p2[i] or "").strip())
        miss_p3 = sum(1 for i in range(8) if i >= len(p3) or not str(p3[i] or "").strip())
        if miss_p2 == 0 and miss_p3 == 0:
            continue

        # 本馬若為牧場主力且缺格，直接查本馬 5 代（一次補齊 62 位祖先）
        if in_ranch and (miss_p2 > 0 or miss_p3 >= 2):
            q_self = h.get("nameEn") if is_clean_english_name(h.get("nameEn")) else (h.get("nameJp") or "")
            _add(q_self, by, str(h.get("sex") or ""), 1, not is_foreign_horse(h), "ranch_self")

        # 追查斷鍊父/母（最省請求數的雪球根節點）
        for par_name, par_id, sx in ((h.get("sireRaw"), h.get("sireId"), "牡"), (h.get("damRaw"), h.get("damId"), "牝")):
            if not par_name:
                continue
            p_obj = lookup_parent_age_safe(by_id, by_name, par_name, by, par_id, sx)
            if p_obj is None or (not p_obj.get("sireRaw") and not p_obj.get("damRaw")):
                q_nm = (p_obj.get("nameEn") if (p_obj and is_clean_english_name(p_obj.get("nameEn"))) else (p_obj.get("nameJp") if p_obj else str(par_name)))
                p_is_jp = (not is_clean_english_name(q_nm)) and bool(KANA_OR_CJK_RE.search(q_nm))
                _add(q_nm, int(p_obj.get("birthYear") or (max(0, by - 9) if by else 0)) if p_obj else (max(0, by - 9) if by else 0), sx, pri, p_is_jp, f"parent_of_{h.get('nameJp')}")

        # 追查缺第 3 代 (ped3) 之祖輩節點
        for idx, g2_name in enumerate(p2[:4]):
            if not str(g2_name or "").strip():
                continue
            need_g3 = (idx * 2 >= len(p3) or not str(p3[idx * 2] or "").strip()) or (idx * 2 + 1 >= len(p3) or not str(p3[idx * 2 + 1] or "").strip())
            if not need_g3:
                continue
            sx = "牡" if idx % 2 == 0 else "牝"
            g2_obj = lookup_parent_age_safe(by_id, by_name, g2_name, max(0, by - 9) if by else 0, None, sx)
            if g2_obj is None or (not g2_obj.get("sireRaw") and not g2_obj.get("damRaw")):
                q_nm = (g2_obj.get("nameEn") if (g2_obj and is_clean_english_name(g2_obj.get("nameEn"))) else (g2_obj.get("nameJp") if g2_obj else str(g2_name)))
                g2_is_jp = (not is_clean_english_name(q_nm)) and bool(KANA_OR_CJK_RE.search(q_nm))
                _add(q_nm, int(g2_obj.get("birthYear") or (max(0, by - 18) if by else 0)) if g2_obj else (max(0, by - 18) if by else 0), sx, pri + 1, g2_is_jp, f"gp_of_{h.get('nameJp')}")

    ordered = sorted(tasks.values(), key=lambda t: (t["priority"], -t["impact"], -(t["birthYear"] or 0), t["key"]))
    return ordered[:max_targets]


def _merge_snowball_into_cache(cache: Dict[str, Dict[str, Any]], discovered: Dict[str, Dict[str, Any]]) -> int:
    new_hits = 0
    for k, rec in discovered.items():
        bad, _ = is_polluted_record(rec, key_hint=k)
        if bad:
            continue
        cur = cache.get(k)
        if not cur:
            cache[k] = dict(rec)
            new_hits += 1
            continue
        changed = False
        for fld in ("nameEn", "nameJp", "sireRaw", "damRaw", "sex"):
            if rec.get(fld) and not cur.get(fld):
                cur[fld] = rec[fld]
                changed = True
        if rec.get("birthYear") and not cur.get("birthYear"):
            cur["birthYear"] = rec["birthYear"]
            changed = True
        if rec.get("ped2"):
            cp2 = list(cur.get("ped2") or ["", "", "", ""])
            while len(cp2) < 4:
                cp2.append("")
            for i in range(min(4, len(rec["ped2"]))):
                if not cp2[i] and rec["ped2"][i]:
                    cp2[i] = rec["ped2"][i]
                    changed = True
            if any(cp2):
                cur["ped2"] = cp2
        cs = set(cur.get("checkedSources") or []) | set(rec.get("checkedSources") or [])
        if cs:
            cur["checkedSources"] = sorted(cs)
        if changed:
            new_hits += 1
    return new_hits


def apply_snowball_cache_to_horses(
    horses: List[Dict[str, Any]],
    cache: Dict[str, Dict[str, Any]],
    queue_hint: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """將快取內所有 5 代雪球節點寫回 horses 與外部祖先節點，並連跑兩輪圖譜級聯回填。"""
    _, by_name = build_local_lookup(horses)
    q_by_key = {x["key"]: x for x in (queue_hint or [])}
    en_updated = parent_filled = anc_added = 0

    for k, info in cache.items():
        if not isinstance(info, dict):
            continue
        bad, _ = is_polluted_record(info, key_hint=k)
        if bad:
            continue
        en = clean_horse_label(info.get("nameEn") or "")
        if not is_clean_english_name(en):
            en = ""
        sire = clean_horse_label(info.get("sireRaw") or "")
        dam = clean_horse_label(info.get("damRaw") or "")
        p2 = [clean_horse_label(x) for x in (info.get("ped2") or [])[:4]] if isinstance(info.get("ped2"), list) else []
        if not (en or sire or dam or any(p2)):
            continue

        existing_list = by_name.get(k) or []
        if existing_list:
            for h in existing_list:
                if en and is_foreign_horse(h) and not is_clean_english_name(h.get("nameEn")):
                    h["nameEn"] = en
                    en_updated += 1
                if sire and not h.get("sireRaw"):
                    h["sireRaw"] = sire
                    parent_filled += 1
                if dam and not h.get("damRaw"):
                    h["damRaw"] = dam
                    parent_filled += 1
                if any(p2):
                    cur_p2 = list(h.get("ped2") or ["", "", "", ""])
                    while len(cur_p2) < 4:
                        cur_p2.append("")
                    for i in range(min(4, len(p2))):
                        if not cur_p2[i] and p2[i]:
                            cur_p2[i] = p2[i]
                    h["ped2"] = cur_p2
        elif sire or dam or any(p2):
            qh = q_by_key.get(k) or {}
            nm_jp = clean_horse_label(info.get("nameJp") or "") or en or qh.get("queryName") or k
            anc_node = {
                "nameJp": nm_jp,
                "nameEn": en or (nm_jp if is_clean_english_name(nm_jp) else ""),
                "birthYear": int(info.get("birthYear") or qh.get("birthYear") or 0),
                "sex": info.get("sex") or qh.get("sex") or "",
                "sireRaw": sire,
                "damRaw": dam,
                "sources": ["外部祖先"],
            }
            if any(p2):
                anc_node["ped2"] = p2
            horses.append(anc_node)
            by_name.setdefault(k, []).append(anc_node)
            anc_added += 1

    # 連跑 2 輪本地圖譜回填（讓新加入的第 2~4 代外部祖先完整級聯至所有後代 ped2/ped3）
    g1 = rebuild_ped2_ped3_from_graph(horses)
    g2 = rebuild_ped2_ped3_from_graph(horses)
    return {
        "enUpdated": en_updated,
        "parentFilled": parent_filled,
        "externalAncestorsAdded": anc_added,
        "graphBackfillSlots": g1["slotsFilled"] + g2["slotsFilled"],
        "graphBackfillHorses": max(g1["horsesImproved"], g2["horsesImproved"]),
    }


def run_snowball_enrichment(
    horses: List[Dict[str, Any]],
    cache: Dict[str, Dict[str, Any]],
    cache_save_path: str,
    priority_ranch_names: Optional[Set[str]] = None,
    year_min: int = 1955,
    year_max: int = 2005,
    max_pq_targets: int = 300,
    max_nk_targets: int = 120,
    max_wd_targets: int = 300,
    checkpoint_every: int = 20,
    pq_fetcher: Optional[Callable[[str, int], Dict[str, Dict[str, Any]]]] = None,
    nk_fetcher: Optional[Callable[[str, int], Dict[str, Dict[str, Any]]]] = None,
    wd_fetcher: Optional[Callable[[List[Dict[str, Any]]], Dict[str, Dict[str, Any]]]] = None,
    progress_cb: Optional[Callable[[str], None]] = None,
) -> Dict[str, Any]:
    """
    多源 5 代雪球閉包總控：
    1. 先用快取內既有節點跑一次圖譜級聯
    2. 英文外國馬/祖先 -> PedigreeQuery 5 代靜態表（每 20 筆自動斷點存檔＋雪球跳過已解鎖節點）
    3. 日文馬/日本母系 -> netkeiba DB 5 代靜態表（每 20 筆自動斷點存檔）
    4. 剩餘漏網者 -> Wikidata SPARQL 批次補漏
    """
    def _log(msg: str):
        if progress_cb:
            progress_cb(msg)

    def _save_ckpt():
        if cache_save_path:
            tmp = cache_save_path + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(cache, f, ensure_ascii=False, separators=(",", ":"))
            os.replace(tmp, cache_save_path)

    pq_fn = pq_fetcher or PedigreeQueryClient().fetch_5gen
    nk_fn = nk_fetcher or NetkeibaPedClient().fetch_5gen
    wd_fn = wd_fetcher or WikidataBatchClient().query_many

    apply_snowball_cache_to_horses(horses, cache)
    queue = build_snowball_queue(
        horses, priority_ranch_names=priority_ranch_names,
        year_min=year_min, year_max=year_max, max_targets=max(max_pq_targets, max_nk_targets, max_wd_targets) * 3,
    )

    pq_queried = pq_hits = pq_nodes = 0
    nk_queried = nk_hits = nk_nodes = 0
    wd_queried = wd_hits = 0

    # --- Track A: PedigreeQuery (英文名 / 歐美冷門母系 5 代雪球) ---
    pq_cands = [
        t for t in queue
        if is_clean_english_name(t["queryName"])
        and "PedigreeQuery" not in (cache.get(t["key"]) or {}).get("checkedSources", [])
        and not ((cache.get(t["key"]) or {}).get("sireRaw") and (cache.get(t["key"]) or {}).get("damRaw"))
    ][:max_pq_targets]

    for i, t in enumerate(pq_cands, 1):
        # 雪球檢查：前面某匹馬的 5 代血統表可能已經順便把本馬解出來了！
        cur_c = cache.get(t["key"]) or {}
        if cur_c.get("sireRaw") and cur_c.get("damRaw"):
            continue
        pq_queried += 1
        found_map = pq_fn(t["queryName"], int(t.get("birthYear") or 0)) or {}
        if found_map:
            pq_hits += 1
            pq_nodes += _merge_snowball_into_cache(cache, found_map)
        rec = cache.setdefault(t["key"], {})
        rec["checkedSources"] = sorted(set(rec.get("checkedSources") or []) | {"PedigreeQuery"})
        if i % checkpoint_every == 0:
            _save_ckpt()
            _log(f"[PedigreeQuery] {i}/{len(pq_cands)} 命中={pq_hits} 雪球新增節點={pq_nodes}")

    _save_ckpt()
    apply_snowball_cache_to_horses(horses, cache, queue_hint=queue)

    # --- Track B: netkeiba DB (日本馬與輸入繁殖母馬 5 代雪球) ---
    queue2 = build_snowball_queue(
        horses, priority_ranch_names=priority_ranch_names,
        year_min=year_min, year_max=year_max, max_targets=max_nk_targets * 3,
    )
    nk_cands = [
        t for t in queue2
        if (t["isJp"] or t["priority"] == 1)
        and "netkeiba" not in (cache.get(t["key"]) or {}).get("checkedSources", [])
        and not ((cache.get(t["key"]) or {}).get("sireRaw") and (cache.get(t["key"]) or {}).get("damRaw"))
    ][:max_nk_targets]

    for i, t in enumerate(nk_cands, 1):
        cur_c = cache.get(t["key"]) or {}
        if cur_c.get("sireRaw") and cur_c.get("damRaw"):
            continue
        nk_queried += 1
        found_map = nk_fn(t["queryName"], int(t.get("birthYear") or 0)) or {}
        if found_map:
            nk_hits += 1
            nk_nodes += _merge_snowball_into_cache(cache, found_map)
        rec = cache.setdefault(t["key"], {})
        rec["checkedSources"] = sorted(set(rec.get("checkedSources") or []) | {"netkeiba"})
        if i % checkpoint_every == 0:
            _save_ckpt()
            _log(f"[netkeiba] {i}/{len(nk_cands)} 命中={nk_hits} 雪球新增節點={nk_nodes}")

    _save_ckpt()
    apply_snowball_cache_to_horses(horses, cache, queue_hint=queue2)

    # --- Track C: Wikidata SPARQL 批次補漏 ---
    queue3 = build_snowball_queue(
        horses, priority_ranch_names=priority_ranch_names,
        year_min=year_min, year_max=year_max, max_targets=max_wd_targets * 2,
    )
    wd_cands = [
        t for t in queue3
        if "wikidata" not in (cache.get(t["key"]) or {}).get("checkedSources", [])
        and not ((cache.get(t["key"]) or {}).get("sireRaw") and (cache.get(t["key"]) or {}).get("damRaw"))
    ][:max_wd_targets]

    if wd_cands:
        wd_queried = len(wd_cands)
        wd_map = wd_fn(wd_cands) or {}
        wd_hits = _merge_snowball_into_cache(cache, wd_map)
        for t in wd_cands:
            rec = cache.setdefault(t["key"], {})
            rec["checkedSources"] = sorted(set(rec.get("checkedSources") or []) | {"wikidata"})
        _save_ckpt()

    final_apply = apply_snowball_cache_to_horses(horses, cache, queue_hint=queue3)
    return {
        "pqQueried": pq_queried, "pqHits": pq_hits, "pqSnowballNodes": pq_nodes,
        "nkQueried": nk_queried, "nkHits": nk_hits, "nkSnowballNodes": nk_nodes,
        "wdQueried": wd_queried, "wdHits": wd_hits,
        "applied": final_apply,
    }


# ============================================================================
# 8. Stage 3：雙輪亂碼歸零瘦身與三格式輸出 (.json / .json.gz / .json.gz.b64)
# ============================================================================

def slim_horse_record(h: Dict[str, Any]) -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    for k, v in h.items():
        if v is None:
            continue
        if k not in KEEP_ALWAYS_KEYS:
            if v is False:
                continue
            if isinstance(v, list):
                if len(v) == 0 or all((x == "" or x is None) for x in v):
                    continue
                if k not in ("ped2", "ped3"):
                    v = [clean_mojibake(x) if isinstance(x, str) else x for x in v if x != "" and x is not None]
                    if not v:
                        continue
                else:
                    v = [clean_mojibake(x) if isinstance(x, str) else "" for x in v]
            elif isinstance(v, str):
                s = clean_mojibake(v.strip())
                if s in DEFAULT_OMIT_STR:
                    continue
                v = s
            elif isinstance(v, (int, float)):
                if k in ("shun", "ji", "sho", "speed", "stamina", "subTotal", "editCP") and v == 0:
                    continue
        else:
            if isinstance(v, str):
                v = clean_mojibake(v.strip())
                if k == "nameEn" and v == "":
                    continue
            if k == "subOutput" and isinstance(v, float) and v.is_integer():
                v = int(v)
        out[k] = v
    return out


def export_slim_master_and_meta(
    horses: List[Dict[str, Any]],
    work_dir: str,
    meta_path: Optional[str] = None,
    backup: bool = True,
) -> Dict[str, Any]:
    os.makedirs(work_dir, exist_ok=True)
    master_json = os.path.join(work_dir, "WP10_Master_Clean.json")
    master_gz = os.path.join(work_dir, "WP10_Master_Clean.json.gz")
    master_b64 = os.path.join(work_dir, "WP10_Master_Clean.json.gz.b64")

    if backup and os.path.exists(master_json):
        bdir = os.path.join(work_dir, "WP10_2026備份資料")
        os.makedirs(bdir, exist_ok=True)
        stamp = datetime.now().strftime("%Y%m%d_%H%M")
        shutil.copy2(master_json, os.path.join(bdir, f"WP10_Master_Clean_V22前備份_{stamp}.json"))

    slimmed = [slim_horse_record(h) for h in horses]
    raw_str = clean_mojibake(json.dumps(slimmed, ensure_ascii=False, separators=(",", ":")))
    rem = count_mojibake(raw_str)
    if rem != 0:
        raise AssertionError(f"Master JSON 殘留 {rem} 處亂碼，中止寫出！")

    with open(master_json, "w", encoding="utf-8", newline="\n") as f:
        f.write(raw_str)

    gz_bytes = gzip.compress(raw_str.encode("utf-8"), compresslevel=9)
    assert gz_bytes[:2] == b"\x1f\x8b", "Invalid Gzip Magic Bytes!"
    with open(master_gz, "wb") as f:
        f.write(gz_bytes)

    with open(master_b64, "w", encoding="ascii", newline="\n") as f:
        f.write(base64.b64encode(gz_bytes).decode("ascii"))

    meta_kb = 0.0
    if meta_path and os.path.exists(meta_path):
        with open(meta_path, "r", encoding="utf-8") as f:
            m_clean = clean_mojibake(f.read())
        if count_mojibake(m_clean) != 0:
            raise AssertionError("Meta JSON 仍含殘留亂碼！")
        m_obj = json.loads(m_clean)
        m_obj["version"] = "V5.2.2-Enricher-2.2"
        m_obj["cleanedAt"] = datetime.now().strftime("%Y-%m-%d %H:%M")
        with open(meta_path, "w", encoding="utf-8", newline="\n") as f:
            f.write(json.dumps(m_obj, ensure_ascii=False, separators=(",", ":")))
        meta_kb = round(os.path.getsize(meta_path) / 1024.0, 1)

    return {
        "records": len(slimmed),
        "jsonMB": round(os.path.getsize(master_json) / 1048576.0, 2),
        "gzMB": round(os.path.getsize(master_gz) / 1048576.0, 2),
        "b64MB": round(os.path.getsize(master_b64) / 1048576.0, 2),
        "metaKB": meta_kb,
        "residualMojibake": 0,
    }
