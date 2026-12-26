#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
WP10 2026 V5.4.0 — 離線雙軌血統補完引擎 V3.0：外部來源抓取、rowspan 解析、獨立熔斷與 L1 子代反查
獨立置於 tools/enricher_v30/（不進入 WP10_LIVE_CURRENT 鏡像），單檔嚴控 <= 35 KB。
"""

import json
import random
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from typing import Any, Dict, List, Optional, Tuple

try:
    import requests  # type: ignore
except ImportError:
    requests = None

USER_AGENT = "WP10PedigreeResearchBot/3.0 (personal non-commercial thoroughbred pedigree study)"
COUNTRY_SUFFIX_RE = re.compile(
    r"[\(（]\s*(?:USA|GB|IRE|FR|JPN|JP|AUS|CAN|GER|ITY|NZ|ARG|BRZ|SAF|HK|UAE|"
    r"CHI|SWI|URU|PER|VEN|PAN|KOR|SIN|SPA|SWE|POL|CZE|HUN|AUT|BEL|HOL|DEN|NOR|"
    r"TUR|IND|MEX|PR)\s*[\)）]",
    re.I,
)
PLACEHOLDER_SET = {
    "", "-", "--", "---", "?", "??", "不明", "未詳", "なし", "無し",
    "unknown", "n/a", "na", "none", "null", "tbd", "ー", "―", "－",
}
OLD_KANA_MAP = str.maketrans({
    "ヰ": "イ", "ヱ": "エ", "ゐ": "い", "ゑ": "え",
    "ヴ": "ブ", "ァ": "ア", "ィ": "イ", "ゥ": "ウ", "ェ": "エ", "ォ": "オ",
    "ャ": "ヤ", "ュ": "ユ", "ョ": "ヨ", "ッ": "ツ",
})
NETKEIBA_ID_RE = re.compile(r"/horse/(?:ped/)?([0-9A-Za-z]{10})/?")


def scrub_placeholder(val: Any) -> str:
    if val is None:
        return ""
    s = re.sub(r"\s+", " ", str(val)).strip()
    if s.lower() in PLACEHOLDER_SET or s in PLACEHOLDER_SET:
        return ""
    return s


def norm_key(s: Any) -> str:
    txt = scrub_placeholder(s)
    if not txt:
        return ""
    txt = COUNTRY_SUFFIX_RE.sub("", txt)
    txt = txt.lower()
    return re.sub(r"[\s\u3000.\-'’`·・()（）\[\]【】]", "", txt)


def old_kana_variants(name: str) -> List[str]:
    base = scrub_placeholder(name)
    if not base:
        return []
    out = [base]
    alt = base.translate(OLD_KANA_MAP)
    if alt and alt not in out:
        out.append(alt)
    no_suffix = COUNTRY_SUFFIX_RE.sub("", base).strip()
    if no_suffix and no_suffix not in out:
        out.append(no_suffix)
    return out


class SiteBreaker:
    """每站獨立冷卻（2-3秒）＋ 硬封鎖熔斷（403/429/503/連3次Timeout）＋ 軟封鎖熔斷（連10次HTTP 200缺結構標記）。"""

    def __init__(self, site: str, min_delay: float = 2.0, max_delay: float = 3.0, soft_limit: int = 10):
        self.site = site
        self.min_delay = min_delay
        self.max_delay = max_delay
        self.soft_limit = soft_limit
        self.tripped = False
        self.trip_reason = ""
        self.consec_timeouts = 0
        self.consec_soft_miss = 0
        self.last_req_ts = 0.0
        self._session = requests.Session() if requests else None

    def _sleep_if_needed(self) -> None:
        now = time.monotonic()
        wait = random.uniform(self.min_delay, self.max_delay) - (now - self.last_req_ts)
        if wait > 0:
            time.sleep(wait)
        self.last_req_ts = time.monotonic()

    def record_soft_miss(self) -> None:
        self.consec_soft_miss += 1
        if self.consec_soft_miss >= self.soft_limit:
            self.tripped = True
            self.trip_reason = f"soft_block({self.consec_soft_miss}x_empty_200)"

    def record_structure_ok(self) -> None:
        self.consec_soft_miss = 0
        self.consec_timeouts = 0

    def fetch(self, url: str, encoding: str = "utf-8", timeout: float = 15.0) -> Tuple[int, str, bool]:
        """回傳 (http_status, decoded_text, breaker_blocked)。熔斷或異常時 breaker_blocked=True（嚴禁寫入 checkedSources）。"""
        if self.tripped:
            return 0, "", True
        self._sleep_if_needed()
        headers = {"User-Agent": USER_AGENT, "Accept-Language": "ja,en;q=0.8"}
        status = 0
        raw_bytes = b""
        try:
            if self._session is not None:
                resp = self._session.get(url, headers=headers, timeout=timeout)
                status = int(resp.status_code)
                raw_bytes = resp.content
            else:
                req = urllib.request.Request(url, headers=headers, method="GET")
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    status = int(resp.getcode() or 200)
                    raw_bytes = resp.read()
        except urllib.error.HTTPError as e:
            status = int(e.code)
        except Exception as e:
            self.consec_timeouts += 1
            if self.consec_timeouts >= 3:
                self.tripped = True
                self.trip_reason = f"timeout_3x({type(e).__name__})"
            return 0, "", True

        if status in (403, 429, 503):
            self.tripped = True
            self.trip_reason = f"http_{status}"
            return status, "", True
        if status != 200:
            return status, "", False

        self.consec_timeouts = 0
        if encoding.lower() in ("cp51932", "euc-jp", "euc_jp"):
            text = raw_bytes.decode("cp51932", errors="replace")
            if "\ufffd" in text:
                # 嘗試 UTF-8 退避（部分新版頁面已轉 UTF-8）
                alt = raw_bytes.decode("utf-8", errors="replace")
                if alt.count("\ufffd") < text.count("\ufffd"):
                    text = alt
        else:
            text = raw_bytes.decode(encoding, errors="replace")
        return status, text, False


class RowspanTableParser(HTMLParser):
    """解析血統表 <table> 內的 rowspan 網格（支援 4 代 16 列或 5 代 32 列血統樹）。"""

    def __init__(self):
        super().__init__()
        self.tables: List[List[List[str]]] = []
        self._in_table = 0
        self._cur_table: List[List[Tuple[int, str]]] = []
        self._in_tr = False
        self._cur_row: List[Tuple[int, str]] = []
        self._in_cell = False
        self._cell_rowspan = 1
        self._cell_buf: List[str] = []

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        if t == "table":
            self._in_table += 1
            if self._in_table == 1:
                self._cur_table = []
        elif t == "tr" and self._in_table == 1:
            self._in_tr = True
            self._cur_row = []
        elif t in ("td", "th") and self._in_table == 1 and self._in_tr:
            self._in_cell = True
            self._cell_buf = []
            rs = 1
            for k, v in attrs:
                if k.lower() == "rowspan" and v and v.isdigit():
                    rs = max(1, int(v))
            self._cell_rowspan = rs
        elif t == "br" and self._in_cell:
            self._cell_buf.append("\n")

    def handle_data(self, data: str) -> None:
        if self._in_cell:
            self._cell_buf.append(data)

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in ("td", "th") and self._in_cell:
            raw = "".join(self._cell_buf)
            lines = [scrub_placeholder(x) for x in raw.splitlines() if scrub_placeholder(x)]
            text = lines[0] if lines else ""
            self._cur_row.append((self._cell_rowspan, text))
            self._in_cell = False
        elif t == "tr" and self._in_tr:
            if self._cur_row:
                self._cur_table.append(self._cur_row)
            self._in_tr = False
        elif t == "table" and self._in_table > 0:
            if self._in_table == 1 and self._cur_table:
                self.tables.append(self._expand_grid(self._cur_table))
            self._in_table -= 1

    @staticmethod
    def _expand_grid(raw_rows: List[List[Tuple[int, str]]]) -> List[List[str]]:
        grid: List[List[Optional[str]]] = []
        for r_idx, row in enumerate(raw_rows):
            while len(grid) <= r_idx:
                grid.append([])
            c_idx = 0
            for rowspan, text in row:
                while c_idx < len(grid[r_idx]) and grid[r_idx][c_idx] is not None:
                    c_idx += 1
                for dr in range(rowspan):
                    rr = r_idx + dr
                    while len(grid) <= rr:
                        grid.append([])
                    while len(grid[rr]) <= c_idx:
                        grid[rr].append(None)
                    grid[rr][c_idx] = text
                c_idx += 1
        return [[cell or "" for cell in r] for r in grid]


def clean_pedigree_cell(cell_text: str) -> str:
    txt = scrub_placeholder(cell_text)
    if not txt:
        return ""
    txt = re.sub(r"\b(?:18|19|20)\d{2}\b.*$", "", txt).strip()
    txt = re.sub(r"\[[^\]]*\]", "", txt).strip()
    txt = re.sub(r"^\d+\.\s*", "", txt).strip()
    return scrub_placeholder(txt)


def parse_pedigree_table_to_heap(html: str, self_name: str = "") -> Optional[List[str]]:
    """
    解析 4 代 (16列x4欄) 或 5 代 (32列x5欄) HTML rowspan 血統表，
    統一轉為 1-based 二元堆積 tree5（長度固定 64：slot 1=自身, 2=父, 3=母, 2i=父, 2i+1=母）。
    """
    parser = RowspanTableParser()
    parser.feed(html)
    best_grid = None
    for grid in parser.tables:
        nrows = len(grid)
        ncols = max((len(r) for r in grid), default=0)
        if nrows >= 32 and ncols >= 5:
            best_grid = (grid[:32], 5)
            break
        if nrows >= 16 and ncols >= 4 and best_grid is None:
            best_grid = (grid[:16], 4)
    if not best_grid:
        return None
    grid, gens = best_grid
    tree5 = [""] * 64
    tree5[1] = scrub_placeholder(self_name)
    total_rows = 2 ** gens  # 16 or 32
    for g in range(1, gens + 1):
        count = 2 ** g
        step = total_rows // count
        base_idx = count  # 2, 4, 8, 16, 32
        col = g - 1
        for k in range(count):
            row_idx = k * step
            if row_idx < len(grid) and col < len(grid[row_idx]):
                tree5[base_idx + k] = clean_pedigree_cell(grid[row_idx][col])
    if not tree5[2] and not tree5[3]:
        return None
    return tree5


def heap_to_ped_dict(tree5: List[str]) -> Dict[str, Any]:
    """將 1-based 64 格堆積轉為標準血統欄位（sireRaw, damRaw, ped2[4], ped3[8], ped4[16]）。"""
    if not isinstance(tree5, list) or len(tree5) < 32:
        raise ValueError(f"Invalid heap length: {len(tree5) if isinstance(tree5, list) else 'non-list'}")
    out: Dict[str, Any] = {
        "sireRaw": scrub_placeholder(tree5[2]),
        "damRaw": scrub_placeholder(tree5[3]),
        "ped2": [scrub_placeholder(tree5[i]) for i in range(4, 8)],
        "ped3": [scrub_placeholder(tree5[i]) for i in range(8, 16)],
    }
    if len(tree5) >= 64:
        out["ped4"] = [scrub_placeholder(tree5[i]) for i in range(16, 32)]
    return out


def slice_dam_subtree(tree5: List[str]) -> Dict[str, Any]:
    """
    純函式：從子代 5 代表（1-based 長度 64 堆積）安全切出母馬（slot 3）的完整 4 代血統！
    嚴格檢核 len(tree5) == 64，防止 4 代 (32格) 誤傳造成越界錯切。
    母馬堆積映射：
      母自身 = tree5[3]
      母父 = tree5[6], 母母 = tree5[7]
      母之 ped2 (4格) = tree5[12..15]
      母之 ped3 (8格) = tree5[24..31]
      母之 ped4 (16格) = tree5[48..63]
    """
    if not isinstance(tree5, list) or len(tree5) != 64:
        raise ValueError(f"slice_dam_subtree requires 64-slot 5-gen heap, got {len(tree5) if isinstance(tree5, list) else type(tree5)}")
    return {
        "damName": scrub_placeholder(tree5[3]),
        "sireRaw": scrub_placeholder(tree5[6]),
        "damRaw": scrub_placeholder(tree5[7]),
        "ped2": [scrub_placeholder(tree5[i]) for i in range(12, 16)],
        "ped3": [scrub_placeholder(tree5[i]) for i in range(24, 32)],
        "ped4": [scrub_placeholder(tree5[i]) for i in range(48, 64)],
    }


# =========================================================================
# L1 子代反查 5 道防錯切護欄
# =========================================================================
def select_valid_offspring_for_dam(dam: Dict[str, Any], all_horses: List[Dict[str, Any]], max_probes: int = 3) -> List[Dict[str, Any]]:
    """
    護欄①：母子生年鎖 4 <= yC - yM <= 24（上限 26；無生年母馬子代群跨度 <= 20 年否則依父系拆聚類取最大同群）。
    護欄②：最多試前 3 匹子代（優先有明確生年與父名者）。
    """
    dam_keys = {k for k in (norm_key(dam.get("nameJp")), norm_key(dam.get("nameEn"))) if k}
    if not dam_keys:
        return []
    y_m = int(dam.get("birthYear") or 0)
    raw_kids = [
        h for h in all_horses
        if norm_key(h.get("damRaw")) in dam_keys and scrub_placeholder(h.get("sireRaw"))
    ]
    if not raw_kids:
        return []

    if y_m > 1800:
        strict = [k for k in raw_kids if 4 <= (int(k.get("birthYear") or 0) - y_m) <= 24]
        if not strict:
            strict = [k for k in raw_kids if 4 <= (int(k.get("birthYear") or 0) - y_m) <= 26]
        pool = strict
    else:
        dated = [k for k in raw_kids if int(k.get("birthYear") or 0) > 1800]
        if dated:
            years = [int(k["birthYear"]) for k in dated]
            if max(years) - min(years) <= 20:
                pool = dated
            else:
                # 跨度 > 20 年代表同名多母馬：依父系拆聚類並只取跨度 <= 20 年之最大群
                by_sire: Dict[str, List[Dict[str, Any]]] = {}
                for k in dated:
                    sk = norm_key(k.get("sireRaw"))
                    by_sire.setdefault(sk, []).append(k)
                valid_clusters = [
                    grp for grp in by_sire.values()
                    if (max(int(x["birthYear"]) for x in grp) - min(int(x["birthYear"]) for x in grp)) <= 20
                ]
                valid_clusters.sort(key=len, reverse=True)
                pool = valid_clusters[0] if valid_clusters else []
        else:
            pool = raw_kids

    pool.sort(key=lambda x: (1 if int(x.get("birthYear") or 0) > 1800 else 0, int(x.get("birthYear") or 0)), reverse=True)
    return pool[:max_probes]


def verify_l1_offspring_tree(
    dam: Dict[str, Any],
    child: Dict[str, Any],
    fetched_child_year: int,
    tree5: List[str],
) -> Optional[Dict[str, Any]]:
    """
    護欄③：子代本尊雙核 |y(C') - yC| <= 2 且 norm_key(sire(C')) == norm_key(C.sireRaw)。
    護欄④：母父反證鎖（M 已有 sireRaw 時，反切 C'.dam.sire 必命中）。
    護欄⑤：由 slice_dam_subtree(tree5) 統一切分。
    """
    if not tree5 or len(tree5) != 64:
        return None
    yc = int(child.get("birthYear") or 0)
    if yc > 1800 and fetched_child_year > 1800 and abs(fetched_child_year - yc) > 2:
        return None
    if norm_key(tree5[2]) != norm_key(child.get("sireRaw")):
        return None

    sliced = slice_dam_subtree(tree5)
    dam_sire = scrub_placeholder(dam.get("sireRaw"))
    if dam_sire and norm_key(sliced["sireRaw"]) != norm_key(dam_sire):
        return None
    if not sliced["sireRaw"] and not sliced["damRaw"]:
        return None
    return sliced


def resolve_dam_via_l1_results(
    dam: Dict[str, Any],
    verified_slices: List[Dict[str, Any]],
) -> Optional[Tuple[Dict[str, Any], str]]:
    """
    護欄④ 信任階梯裁定：
      - M 已有 sireRaw 且驗證命中，或 >= 2 匹子代反切之 (sireRaw, damRaw) 一致 -> 'l1_multi_verified' (rank 75)
      - M 雙無且僅 1 匹子代精準命中 -> 'l1_single_verified' (rank 58，保留日後直查覆寫彈性)
      - 多子代互打架（不一致）-> 拒絕回傳 None
    """
    if not verified_slices:
        return None
    if len(verified_slices) >= 2:
        keys = {(norm_key(s["sireRaw"]), norm_key(s["damRaw"])) for s in verified_slices}
        if len(keys) > 1:
            return None
        return verified_slices[0], "l1_multi_verified"
    has_dam_sire = bool(scrub_placeholder(dam.get("sireRaw")))
    return verified_slices[0], ("l1_multi_verified" if has_dam_sire else "l1_single_verified")


# =========================================================================
# 外部抓取器：Wiki (Colab/Local) / JBIS / netkeiba / PQ / AllBreed (Local)
# =========================================================================
def _extract_wiki_field(wikitext: str, keys: List[str]) -> str:
    for k in keys:
        m = re.search(rf"^\|\s*{re.escape(k)}\s*=\s*(.+)$", wikitext, re.M | re.I)
        if m:
            raw = m.group(1)
            raw = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]+)\]\]", r"\1", raw)
            raw = re.sub(r"\{\{[^}]+\}\}", "", raw)
            raw = re.sub(r"<[^>]+>", "", raw)
            raw = raw.split("<ref")[0].strip()
            cleaned = clean_pedigree_cell(raw)
            if cleaned:
                return cleaned
    return ""


def fetch_wiki_batch(
    titles: List[str],
    lang: str,
    breaker: SiteBreaker,
) -> Tuple[Dict[str, Dict[str, Any]], int, bool]:
    """Colab 零 403 雲端軌：批次（最多 20 頁）查詢 EN/JA Wikipedia Action API。"""
    if not titles:
        return {}, 200, False
    base = f"https://{lang}.wikipedia.org/w/api.php"
    params = urllib.parse.urlencode({
        "action": "query",
        "prop": "revisions",
        "rvprop": "content",
        "rvslots": "main",
        "redirects": "1",
        "format": "json",
        "titles": "|".join(titles[:20]),
    })
    status, text, blocked = breaker.fetch(f"{base}?{params}", encoding="utf-8")
    if blocked or status != 200:
        return {}, status, blocked
    try:
        data = json.loads(text)
    except Exception:
        breaker.record_soft_miss()
        return {}, status, False
    pages = (data.get("query") or {}).get("pages") or {}
    if not pages:
        breaker.record_soft_miss()
        return {}, status, False
    breaker.record_structure_ok()
    results: Dict[str, Dict[str, Any]] = {}
    for _, page in pages.items():
        if "missing" in page:
            continue
        title = page.get("title") or ""
        revs = page.get("revisions") or []
        if not revs:
            continue
        wikitext = ((revs[0].get("slots") or {}).get("main") or {}).get("*") or revs[0].get("*") or ""
        if not wikitext:
            continue
        sire = _extract_wiki_field(wikitext, ["sire", "父", "父馬"])
        dam = _extract_wiki_field(wikitext, ["dam", "母", "母馬"])
        damsire = _extract_wiki_field(wikitext, ["damsire", "母の父", "母父"])
        grandsire = _extract_wiki_field(wikitext, ["grandsire", "父の父", "父父"])
        foaled = _extract_wiki_field(wikitext, ["foaled", "生年月日", "生年"])
        ym = re.search(r"\b(18\d{2}|19\d{2}|20\d{2})\b", foaled)
        by = int(ym.group(1)) if ym else 0
        if sire or dam:
            results[norm_key(title)] = {
                "title": title,
                "birthYear": by,
                "sireRaw": sire,
                "damRaw": dam,
                "ped2": [grandsire, "", damsire, ""],
                "ped3": [""] * 8,
            }
    return results, status, False


def fetch_jbis(horse: Dict[str, Any], breaker: SiteBreaker) -> Tuple[Optional[Dict[str, Any]], int, bool]:
    """L2 本機軌：JBIS 搜尋（支援舊假名變體）＋ 5 代血統 rowspan 表格解析。"""
    for q in old_kana_variants(horse.get("nameJp") or horse.get("nameEn") or ""):
        url = "https://www.jbis.or.jp/horse/result/?keyword=" + urllib.parse.quote(q)
        status, html, blocked = breaker.fetch(url, encoding="utf-8")
        if blocked:
            return None, status, True
        if status != 200:
            continue
        if "jbis" not in html.lower() and "horse" not in html.lower():
            breaker.record_soft_miss()
            return None, status, breaker.tripped
        breaker.record_structure_ok()
        m = re.search(r'href="(/horse/\d{10}/)"', html)
        if not m:
            continue
        ped_url = "https://www.jbis.or.jp" + m.group(1) + "pedigree/"
        st2, ped_html, blk2 = breaker.fetch(ped_url, encoding="utf-8")
        if blk2:
            return None, st2, True
        tree5 = parse_pedigree_table_to_heap(ped_html, q)
        if tree5:
            data = heap_to_ped_dict(tree5)
            data["_tree5"] = tree5
            return data, st2, False
    return None, 200, False


def fetch_netkeiba(horse: Dict[str, Any], breaker: SiteBreaker) -> Tuple[Optional[Dict[str, Any]], int, bool]:
    """L2 本機軌：netkeiba 10 碼英數 ID（含 cp51932 解碼與 \\ufffd 檢核）。"""
    q = scrub_placeholder(horse.get("nameJp") or horse.get("nameEn") or "")
    if not q:
        return None, 200, False
    enc_q = urllib.parse.quote(q.encode("cp51932", errors="ignore"))
    url = f"https://db.netkeiba.com/?pid=horse_list&word={enc_q}"
    status, html, blocked = breaker.fetch(url, encoding="cp51932")
    if blocked:
        return None, status, True
    if status != 200 or "\ufffd" in html:
        if status == 200 and "netkeiba" not in html.lower():
            breaker.record_soft_miss()
        return None, status, breaker.tripped
    breaker.record_structure_ok()
    m = NETKEIBA_ID_RE.search(html)
    if not m:
        return None, status, False
    hid = m.group(1)
    ped_url = f"https://db.netkeiba.com/horse/ped/{hid}/"
    st2, ped_html, blk2 = breaker.fetch(ped_url, encoding="cp51932")
    if blk2:
        return None, st2, True
    if st2 != 200 or "\ufffd" in ped_html:
        return None, st2, False
    tree5 = parse_pedigree_table_to_heap(ped_html, q)
    if not tree5:
        return None, st2, False
    data = heap_to_ped_dict(tree5)
    data["_tree5"] = tree5
    data["_netkeibaId"] = hid
    return data, st2, False


def fetch_pedigree_fallback(
    horse: Dict[str, Any],
    pq_breaker: SiteBreaker,
    ab_breaker: SiteBreaker,
) -> Tuple[Optional[Dict[str, Any]], str, int, bool]:
    """L3 本機軌：PedigreeQuery 獨立熔斷，熔斷後無縫降級 AllBreedPedigree。"""
    en = scrub_placeholder(horse.get("nameEn") or horse.get("nameJp") or "")
    if not en:
        return None, "", 200, False
    slug = re.sub(r"\s+", "+", COUNTRY_SUFFIX_RE.sub("", en).strip())
    if not pq_breaker.tripped:
        url = f"https://www.pedigreequery.com/{urllib.parse.quote(slug.replace('+', '_').lower())}"
        st, html, blk = pq_breaker.fetch(url, encoding="utf-8")
        if not blk and st == 200:
            if "pedigree" not in html.lower():
                pq_breaker.record_soft_miss()
            else:
                pq_breaker.record_structure_ok()
                tree5 = parse_pedigree_table_to_heap(html, en)
                if tree5:
                    return heap_to_ped_dict(tree5), "pedigreequery", st, False
    if not ab_breaker.tripped:
        url = f"https://www.allbreedpedigree.com/{urllib.parse.quote(slug.replace('+', '_').lower())}"
        st, html, blk = ab_breaker.fetch(url, encoding="utf-8")
        if blk:
            return None, "allbreed", st, True
        if st == 200:
            if "pedigree" not in html.lower():
                ab_breaker.record_soft_miss()
            else:
                ab_breaker.record_structure_ok()
                tree5 = parse_pedigree_table_to_heap(html, en)
                if tree5:
                    return heap_to_ped_dict(tree5), "allbreed", st, False
    return None, "", 200, (pq_breaker.tripped and ab_breaker.tripped)

SMOKE_BENCHMARK_HORSES = [
    {"nameJp": "トウメイ", "nameEn": "Tomei", "birthYear": 1966, "sex": "牝"},
    {"nameJp": "ニアリス", "nameEn": "Nearis", "birthYear": 1954, "sex": "牝"},
    {"nameJp": "タメレット", "nameEn": "Tameret", "birthYear": 1962, "sex": "牝"},
    {"nameJp": "アマゾンウォリアー", "nameEn": "Amazon Warrior", "birthYear": 1960, "sex": "牝"},
    {"nameJp": "グランス", "nameEn": "Glance", "birthYear": 1962, "sex": "牝"},
]


def run_smoke_test(mode: str) -> int:
    """強制 5 馬煙霧探針：逐站印出 HTTP 狀態碼、命中率與熔斷狀態，任一站歸零或 403 立即告警。"""
    print(f"=== WP10 Enricher V3.0 Smoke Test (mode={mode}, 5 benchmark mares) ===")
    wiki_ja = SiteBreaker("wiki_ja", 1.0, 1.5)
    wiki_en = SiteBreaker("wiki_en", 1.0, 1.5)
    jbis_b = SiteBreaker("jbis", 2.0, 2.8)
    nk_b = SiteBreaker("netkeiba", 2.0, 2.8)
    pq_b = SiteBreaker("pedigreequery", 2.0, 3.0)
    ab_b = SiteBreaker("allbreed", 2.0, 3.0)

    ja_hits, ja_st, ja_blk = fetch_wiki_batch([h["nameJp"] for h in SMOKE_BENCHMARK_HORSES], "ja", wiki_ja)
    en_hits, en_st, en_blk = fetch_wiki_batch([h["nameEn"] for h in SMOKE_BENCHMARK_HORSES], "en", wiki_en)
    print(f"[wiki_ja] HTTP={ja_st} blocked={ja_blk} hits={len(ja_hits)}/5")
    print(f"[wiki_en] HTTP={en_st} blocked={en_blk} hits={len(en_hits)}/5")
    if mode == "colab":
        if ja_blk or en_blk or (len(ja_hits) + len(en_hits) == 0):
            print("[ALERT] Colab Wiki 探針異常，請檢查網路或 User-Agent！")
            return 2
        print("[OK] Colab Wiki 雲端軌探針過關。")
        return 0

    stats = {"jbis": 0, "netkeiba": 0, "pq_ab": 0}
    for h in SMOKE_BENCHMARK_HORSES:
        d_j, st_j, blk_j = fetch_jbis(h, jbis_b)
        if d_j:
            stats["jbis"] += 1
        d_n, st_n, blk_n = fetch_netkeiba(h, nk_b)
        if d_n:
            stats["netkeiba"] += 1
        d_p, tag_p, st_p, blk_p = fetch_pedigree_fallback(h, pq_b, ab_b)
        if d_p:
            stats["pq_ab"] += 1
        print(f"  - {h['nameJp']}: JBIS(HTTP={st_j},hit={bool(d_j)},blk={blk_j}) | NK(HTTP={st_n},hit={bool(d_n)},blk={blk_n}) | L3({tag_p or '-'},HTTP={st_p},hit={bool(d_p)},blk={blk_p})")
    print(f"[SUMMARY] JBIS={stats['jbis']}/5 | netkeiba={stats['netkeiba']}/5 | L3={stats['pq_ab']}/5")
    if jbis_b.tripped or nk_b.tripped or sum(stats.values()) == 0:
        print("[ALERT] 偵測到站點 403/軟封鎖或全站命中歸零，請勿啟動全量抓取！")
        return 2
    print("[OK] 本機住宅 IP 探針過關。")
    return 0
