#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
WP10 2026 V5.4.0 — 雙軌 5 層離線血統補完引擎 V3.0 核心（Colab 雲端軌 ＋ Windows 住宅 IP 本機軌）
職責：Stage 0 清毒與 V2.1 解鎖、--snapshot 讀 03 字典、L0 3 輪雙語級聯內部收斂、
sourceRank 複合可信度單調覆寫原子快取合併、加權反向可達 6,000 筆外祖裁切與後綁 ID、
雙輪亂碼歸零斷言（不誤殺歐語重音字）、--smoke-test 5 馬探針與 --self-test 零網路驗證。
"""

import argparse
import base64
import gzip
import json
import os
import re
import sys
import tempfile
import time
from typing import Any, Dict, List, Optional, Set, Tuple

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wp10_sources_v30 import (
    SiteBreaker,
    fetch_jbis,
    fetch_netkeiba,
    fetch_pedigree_fallback,
    fetch_wiki_batch,
    heap_to_ped_dict,
    norm_key,
    parse_pedigree_table_to_heap,
    resolve_dam_via_l1_results,
    run_smoke_test,
    scrub_placeholder,
    select_valid_offspring_for_dam,
    slice_dam_subtree,
    verify_l1_offspring_tree,
)

SOURCE_RANK: Dict[str, int] = {
    "dict03": 100,
    "master_game": 90,
    "jbis_verified": 85,
    "netkeiba_verified": 80,
    "wiki_verified": 78,
    "l1_multi_verified": 75,
    "l1_single_verified": 58,
    "jbis_fuzzy": 50,
    "netkeiba_fuzzy": 48,
    "wiki_fuzzy": 45,
    "pedigreequery": 40,
    "allbreed": 30,
    "legacy_v2": 10,
}

# Mojibake 斷言：只攔實質 CP1252/Latin1 雙重亂碼與 \ufffd，絕不誤殺合法歐洲重音字（Éclair, Château）
MOJI_DETECT_RE = re.compile(
    r"(?:[\u00c2-\u00f4][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017D\u017E"
    r"\u0192\u02C6\u02DC\u2013-\u2026\u2030\u2039\u203A\u20AC\u2122]+|\uFFFD)"
)
MAX_GZ_BYTES = int(3.5 * 1024 * 1024)  # 3,670,016 bytes


def is_external_ancestor(h: Dict[str, Any]) -> bool:
    if not isinstance(h, dict):
        return False
    srcs = h.get("sources")
    if isinstance(srcs, list) and "外部祖先" in srcs:
        return True
    return bool(re.match(r"^X\d+$", str(h.get("id") or "")))


def horse_cache_key(h: Dict[str, Any]) -> str:
    nk = norm_key(h.get("nameJp") or h.get("nameEn"))
    by = int(h.get("birthYear") or 0)
    return f"{nk}:{by}" if by > 1800 else nk


def stage0_scrub_records(records: List[Dict[str, Any]], cache: Dict[str, Any]) -> Tuple[List[Dict[str, Any]], int]:
    """Stage 0：清洗佔位符垃圾值（避免被 master_game(90) 鎖死）並解鎖 legacy_v2 舊快取。"""
    cleaned = []
    scrubbed_fields = 0
    for rec in records:
        h = dict(rec)
        for fld in ("sireRaw", "damRaw"):
            old_v = h.get(fld)
            new_v = scrub_placeholder(old_v)
            if (old_v or "") != new_v:
                scrubbed_fields += 1
            h[fld] = new_v
        for arr_fld, expected_len in (("ped2", 4), ("ped3", 8)):
            if isinstance(h.get(arr_fld), list):
                arr = [scrub_placeholder(x) for x in h[arr_fld][:expected_len]]
                if any(arr):
                    h[arr_fld] = arr + [""] * (expected_len - len(arr))
                else:
                    h[arr_fld] = []
        cleaned.append(h)

    entries = cache.setdefault("entries", {})
    for entry in entries.values():
        if isinstance(entry, dict):
            checked = entry.get("checkedSources")
            if isinstance(checked, list) and entry.get("maxRank", 0) <= SOURCE_RANK["legacy_v2"]:
                entry["checkedSources"] = []
    return cleaned, scrubbed_fields


def load_snapshot_context(snapshot_path: Optional[str]) -> Dict[str, List[Dict[str, Any]]]:
    if not snapshot_path or not os.path.exists(snapshot_path):
        return {"ranch": [], "systems": [], "ancestors": []}
    with open(snapshot_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    return {
        "ranch": data.get("ranch") if isinstance(data.get("ranch"), list) else [],
        "systems": data.get("systems") if isinstance(data.get("systems"), list) else [],
        "ancestors": data.get("ancestors") if isinstance(data.get("ancestors"), list) else [],
    }


def _merge_slot(entry: Dict[str, Any], field: str, value: str, source_tag: str) -> bool:
    val = scrub_placeholder(value)
    if not val:
        return False
    rank = SOURCE_RANK.get(source_tag, 10)
    ranks = entry.setdefault("ranks", {})
    cur_rank = int(ranks.get(field, 0))
    if rank > cur_rank or (rank == cur_rank and not scrub_placeholder(entry.get(field))):
        entry[field] = val
        ranks[field] = rank
        entry["maxRank"] = max(int(entry.get("maxRank", 0)), rank)
        return True
    return False


def merge_ped_into_entry(entry: Dict[str, Any], ped: Dict[str, Any], source_tag: str) -> int:
    changed = 0
    if _merge_slot(entry, "sireRaw", ped.get("sireRaw", ""), source_tag):
        changed += 1
    if _merge_slot(entry, "damRaw", ped.get("damRaw", ""), source_tag):
        changed += 1
    for i, val in enumerate((ped.get("ped2") or [])[:4]):
        if _merge_slot(entry, f"ped2_{i}", val, source_tag):
            changed += 1
    for i, val in enumerate((ped.get("ped3") or [])[:8]):
        if _merge_slot(entry, f"ped3_{i}", val, source_tag):
            changed += 1
    if ped.get("birthYear") and not entry.get("birthYear"):
        entry["birthYear"] = int(ped["birthYear"])
    if ped.get("nameEn") and not entry.get("nameEn"):
        entry["nameEn"] = scrub_placeholder(ped["nameEn"])
    if ped.get("nameJp") and not entry.get("nameJp"):
        entry["nameJp"] = scrub_placeholder(ped["nameJp"])
    return changed


def merge_two_caches(base_cache: Dict[str, Any], incoming_cache: Dict[str, Any]) -> Dict[str, Any]:
    """逐格依 sourceRank 單調合併兩份快取（高權重勝出，絕不以低權重覆蓋高權重）。"""
    out = {"version": "3.0", "entries": {}}
    for src_cache in (base_cache, incoming_cache):
        for key, ent in (src_cache.get("entries") or {}).items():
            if not isinstance(ent, dict):
                continue
            dst = out["entries"].setdefault(key, {
                "nameJp": ent.get("nameJp", ""),
                "nameEn": ent.get("nameEn", ""),
                "birthYear": int(ent.get("birthYear") or 0),
                "sex": ent.get("sex", ""),
                "ranks": {},
                "checkedSources": [],
                "maxRank": 0,
            })
            if not dst["nameJp"] and ent.get("nameJp"):
                dst["nameJp"] = ent["nameJp"]
            if not dst["nameEn"] and ent.get("nameEn"):
                dst["nameEn"] = ent["nameEn"]
            if not dst["birthYear"] and ent.get("birthYear"):
                dst["birthYear"] = int(ent["birthYear"])
            if not dst["sex"] and ent.get("sex"):
                dst["sex"] = ent["sex"]
            ent_ranks = ent.get("ranks") or {}
            for fld, rnk in ent_ranks.items():
                val = scrub_placeholder(ent.get(fld, ""))
                if not val:
                    continue
                cur_r = int(dst["ranks"].get(fld, 0))
                if int(rnk) > cur_r or (int(rnk) == cur_r and not dst.get(fld)):
                    dst[fld] = val
                    dst["ranks"][fld] = int(rnk)
                    dst["maxRank"] = max(int(dst["maxRank"]), int(rnk))
            seen_s = set(dst["checkedSources"])
            for s in (ent.get("checkedSources") or []):
                if s not in seen_s:
                    dst["checkedSources"].append(s)
                    seen_s.add(s)
    return out


def load_cache_file(path: str) -> Dict[str, Any]:
    if not path or not os.path.exists(path):
        return {"version": "3.0", "entries": {}}
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def atomic_save_cache(path: str, mem_cache: Dict[str, Any]) -> Dict[str, Any]:
    """寫前重讀磁碟逐格合併 -> .tmp -> flush+fsync -> os.replace（含 Windows 鎖檔 3 次短退避重試）。"""
    disk_cache = load_cache_file(path)
    merged = merge_two_caches(disk_cache, mem_cache)
    parent = os.path.dirname(os.path.abspath(path)) or "."
    os.makedirs(parent, exist_ok=True)
    tmp_path = f"{path}.{os.getpid()}.tmp"
    with open(tmp_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(merged, f, ensure_ascii=False, separators=(",", ":"))
        f.flush()
        os.fsync(f.fileno())

    delays = (0.2, 0.5, 1.0)
    last_err: Optional[Exception] = None
    for attempt in range(len(delays) + 1):
        try:
            os.replace(tmp_path, path)
            return merged
        except (PermissionError, OSError) as e:
            last_err = e
            if attempt < len(delays):
                time.sleep(delays[attempt])
    try:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
    except OSError:
        pass
    raise last_err  # type: ignore


def run_l0_internal_convergence(
    game_horses: List[Dict[str, Any]],
    dict03: List[Dict[str, Any]],
    cache: Dict[str, Any],
) -> int:
    """L0 3 輪雙語級聯內部收斂：先以 03 字典 (100) 與主庫 (90) 種入快取，再 3 輪級聯推導缺漏 ped2/ped3。"""
    entries = cache.setdefault("entries", {})
    by_nk: Dict[str, Dict[str, Any]] = {}

    def _index(ent: Dict[str, Any]) -> None:
        for nm in (ent.get("nameJp"), ent.get("nameEn")):
            nk = norm_key(nm)
            if nk and nk not in by_nk:
                by_nk[nk] = ent

    for a in dict03:
        rec = {
            "nameJp": scrub_placeholder(a.get("jp") or a.get("nameJp") or a.get("en")),
            "nameEn": scrub_placeholder(a.get("en") or a.get("nameEn")),
            "birthYear": int(a.get("birthYear") or 0),
            "sex": a.get("sex") or "牡",
            "sireRaw": scrub_placeholder(a.get("sireRaw")),
            "damRaw": scrub_placeholder(a.get("damRaw")),
        }
        k = horse_cache_key(rec)
        if not k:
            continue
        ent = entries.setdefault(k, {"nameJp": rec["nameJp"], "nameEn": rec["nameEn"], "birthYear": rec["birthYear"], "sex": rec["sex"], "ranks": {}, "checkedSources": [], "maxRank": 0})
        merge_ped_into_entry(ent, rec, "dict03")
        _index(ent)

    for h in game_horses:
        k = horse_cache_key(h)
        if not k:
            continue
        ent = entries.setdefault(k, {"nameJp": h.get("nameJp", ""), "nameEn": h.get("nameEn", ""), "birthYear": int(h.get("birthYear") or 0), "sex": h.get("sex", ""), "ranks": {}, "checkedSources": [], "maxRank": 0})
        merge_ped_into_entry(ent, h, "master_game")
        _index(ent)

    filled = 0
    for _round in range(3):
        round_hits = 0
        for ent in list(entries.values()):
            s_ent = by_nk.get(norm_key(ent.get("sireRaw")))
            d_ent = by_nk.get(norm_key(ent.get("damRaw")))
            if s_ent:
                if _merge_slot(ent, "ped2_0", s_ent.get("sireRaw", ""), "master_game"): round_hits += 1
                if _merge_slot(ent, "ped2_1", s_ent.get("damRaw", ""), "master_game"): round_hits += 1
                for idx in range(4):
                    if _merge_slot(ent, f"ped3_{idx}", s_ent.get(f"ped2_{idx}", ""), "master_game"): round_hits += 1
            if d_ent:
                if _merge_slot(ent, "ped2_2", d_ent.get("sireRaw", ""), "master_game"): round_hits += 1
                if _merge_slot(ent, "ped2_3", d_ent.get("damRaw", ""), "master_game"): round_hits += 1
                for idx in range(4):
                    if _merge_slot(ent, f"ped3_{idx + 4}", d_ent.get(f"ped2_{idx}", ""), "master_game"): round_hits += 1
        filled += round_hits
        if round_hits == 0:
            break
    return filled


def prune_and_export_external_ancestors(
    game_horses: List[Dict[str, Any]],
    cache: Dict[str, Any],
    snapshot_ctx: Dict[str, List[Dict[str, Any]]],
    max_ext: int = 6000,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    P0-4 實作：加權反向可達裁切（Weighted Reverse-Reachability）保留前 max_ext 筆極簡 8 欄位外部祖先，
    並於裁切定案後最後一步條件式掛載同名 sireId/damId（零懸空指標）。
    """
    game_keys: Set[str] = set()
    for h in game_horses:
        for nm in (h.get("nameJp"), h.get("nameEn")):
            nk = norm_key(nm)
            if nk:
                game_keys.add(nk)

    # 收集外部祖先候選池（僅保留至少具備父或母之外部節點，或被直接引用者）
    ext_by_nk: Dict[str, Dict[str, Any]] = {}
    for ent in (cache.get("entries") or {}).values():
        if not isinstance(ent, dict):
            continue
        jp = scrub_placeholder(ent.get("nameJp"))
        en = scrub_placeholder(ent.get("nameEn"))
        nk = norm_key(jp or en)
        if not nk or nk in game_keys:
            continue
        if not (scrub_placeholder(ent.get("sireRaw")) or scrub_placeholder(ent.get("damRaw"))):
            continue
        if nk not in ext_by_nk:
            ext_by_nk[nk] = {
                "nameJp": jp or en,
                "nameEn": en,
                "birthYear": int(ent.get("birthYear") or 0),
                "sex": ent.get("sex") or "",
                "sireRaw": scrub_placeholder(ent.get("sireRaw")),
                "damRaw": scrub_placeholder(ent.get("damRaw")),
                "sources": ["外部祖先"],
            }

    # 反向可達加權評分
    scores: Dict[str, int] = {nk: 0 for nk in ext_by_nk}
    era_refs: Dict[str, int] = {nk: 0 for nk in ext_by_nk}

    def _walk_5gen(start_names: List[str], weight_g14: int, weight_g5: int, is_era_1955_85: bool = False) -> None:
        frontier = [norm_key(n) for n in start_names if norm_key(n)]
        visited: Set[str] = set()
        for gen in range(1, 6):
            next_frontier: List[str] = []
            w = weight_g14 if gen <= 4 else weight_g5
            for nk in frontier:
                if not nk or nk in visited:
                    continue
                visited.add(nk)
                node = ext_by_nk.get(nk)
                if node:
                    scores[nk] = scores.get(nk, 0) + w
                    if is_era_1955_85:
                        era_refs[nk] = era_refs.get(nk, 0) + 1
                    for pn in (node["sireRaw"], node["damRaw"]):
                        pnk = norm_key(pn)
                        if pnk and pnk not in visited:
                            next_frontier.append(pnk)
            frontier = next_frontier

    # 1. 永保層來源：snapshot 內 01 牧場、02 系統始祖、03 修正字典 (+10,000)
    vip_seeds: List[str] = []
    for r in snapshot_ctx.get("ranch", []):
        vip_seeds.extend([r.get("sireRaw", ""), r.get("damRaw", "")] + list(r.get("ped2") or []) + list(r.get("ped3") or []))
    for s in snapshot_ctx.get("systems", []):
        vip_seeds.extend([s.get("jp", ""), s.get("key", "")])
    for a in snapshot_ctx.get("ancestors", []):
        vip_seeds.extend([a.get("jp", ""), a.get("en", ""), a.get("sireRaw", ""), a.get("damRaw", "")])
    _walk_5gen(vip_seeds, 10000, 10000)

    # 2. 全遊戲馬引用（Gen 1-4 = 2x, Gen 5 = 1x；1955-1985 出生被引用 >= 3 次升級永保層 +10,000）
    for h in game_horses:
        by = int(h.get("birthYear") or 0)
        in_era = 1955 <= by <= 1985
        seeds = [h.get("sireRaw", ""), h.get("damRaw", "")] + list(h.get("ped2") or []) + list(h.get("ped3") or [])
        _walk_5gen(seeds, 2, 1, is_era_1955_85=in_era)

    for nk, cnt in era_refs.items():
        if cnt >= 3:
            scores[nk] = scores.get(nk, 0) + 10000

    ranked_nks = sorted(
        ext_by_nk.keys(),
        key=lambda nk: (-scores.get(nk, 0), -ext_by_nk[nk]["birthYear"], ext_by_nk[nk]["nameJp"]),
    )[:max_ext]

    retained_ext: List[Dict[str, Any]] = []
    for idx, nk in enumerate(ranked_nks, start=1):
        rec = dict(ext_by_nk[nk])
        rec["id"] = f"X{idx}"
        retained_ext.append(rec)

    # 最後一步：裁切定案後才執行同名候選 >= 2 筆之條件式 sireId/damId 掛載（清除任何指向被淘汰節點之殘留 ID）
    all_final = list(game_horses) + retained_ext
    valid_ids = {str(h.get("id")) for h in all_final if h.get("id") is not None and str(h.get("id")) != ""}
    by_name_all: Dict[str, List[Dict[str, Any]]] = {}
    for h in all_final:
        for nm in (h.get("nameJp"), h.get("nameEn")):
            nk = norm_key(nm)
            if nk:
                by_name_all.setdefault(nk, []).append(h)

    def _pick_disambig_id(parent_name: str, child_year: int, expected_sex: str) -> Optional[Any]:
        cands = by_name_all.get(norm_key(parent_name)) or []
        if len(cands) < 2:
            return None
        pool = [c for c in cands if not c.get("sex") or c.get("sex") == expected_sex] or cands
        if child_year > 1800:
            max_age = 26 if expected_sex == "牝" else 35
            aged = [c for c in pool if not int(c.get("birthYear") or 0) or (3 <= child_year - int(c["birthYear"]) <= max_age)]
            if aged:
                pool = aged
        pool.sort(key=lambda c: abs((child_year - int(c.get("birthYear") or 0)) - 10) if child_year > 1800 and int(c.get("birthYear") or 0) > 1800 else 999)
        return pool[0].get("id") if pool else None

    for h in all_final:
        cy = int(h.get("birthYear") or 0)
        for raw_k, id_k, sex in (("sireRaw", "sireId", "牡"), ("damRaw", "damId", "牝")):
            cur_id = h.get(id_k)
            if cur_id is not None and str(cur_id) not in valid_ids:
                h.pop(id_k, None)
            pname = scrub_placeholder(h.get(raw_k))
            if pname and not h.get(id_k):
                did = _pick_disambig_id(pname, cy, sex)
                if did is not None:
                    h[id_k] = did

    return game_horses, retained_ext


def assert_zero_mojibake(records: List[Dict[str, Any]]) -> None:
    """雙輪亂碼歸零斷言：僅攔截實質 Mojibake 與 \\ufffd，合法歐語重音字（Éclair, Château）安全放行。"""
    hits = []
    for idx, rec in enumerate(records):
        for k, v in rec.items():
            vals = v if isinstance(v, list) else [v]
            for item in vals:
                if isinstance(item, str) and MOJI_DETECT_RE.search(item):
                    hits.append((idx, rec.get("nameJp", ""), k, item[:40]))
                    if len(hits) >= 10:
                        break
    if hits:
        raise RuntimeError(f"Mojibake assertion failed ({len(hits)} samples): {hits[:5]}")


def export_master_bundle(
    game_horses: List[Dict[str, Any]],
    retained_ext: List[Dict[str, Any]],
    out_dir: str,
) -> Dict[str, Any]:
    os.makedirs(out_dir, exist_ok=True)
    ext_pool = list(retained_ext)
    gz_bytes = b""
    combined: List[Dict[str, Any]] = []
    # 硬控 .gz <= 3.5 MB，若超標則自動按末尾低分漸進裁切外祖至達標
    while True:
        combined = list(game_horses) + ext_pool
        assert_zero_mojibake(combined)
        raw_json = json.dumps(combined, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        gz_bytes = gzip.compress(raw_json, compresslevel=9)
        if len(gz_bytes) <= MAX_GZ_BYTES or not ext_pool:
            break
        ext_pool = ext_pool[: max(0, len(ext_pool) - 500)]
    if len(gz_bytes) > MAX_GZ_BYTES:
        raise RuntimeError(f"WP10_Master_Clean.json.gz exceeds 3.5 MB cap even with 0 extAncestors: {len(gz_bytes)}")

    json_path = os.path.join(out_dir, "WP10_Master_Clean.json")
    gz_path = os.path.join(out_dir, "WP10_Master_Clean.json.gz")
    b64_path = os.path.join(out_dir, "WP10_Master_Clean.json.gz.b64")
    with open(json_path, "wb") as f:
        f.write(raw_json)
    with open(gz_path, "wb") as f:
        f.write(gz_bytes)
    with open(b64_path, "wb") as f:
        f.write(base64.b64encode(gz_bytes))
    return {
        "game_count": len(game_horses),
        "ext_count": len(ext_pool),
        "json_bytes": len(raw_json),
        "gz_bytes": len(gz_bytes),
        "gz_mb": round(len(gz_bytes) / 1048576, 3),
    }


def run_self_test() -> int:
    """零網路完整單元自檢：Stage 0、5代 rowspan 合成表、slice_dam_subtree 越界鎖、L1 5護欄、sourceRank 矩陣、原子合併、加權6000裁切與歐語重音字放行。"""
    print("=== WP10 Enricher V3.0 Zero-Network Self-Test ===")

    # 1. Stage 0 佔位符清零與 V2.1 解鎖
    raw = [{"id": 1, "nameJp": "テスト馬", "birthYear": 1965, "sireRaw": "-", "damRaw": "不明", "ped2": ["Unknown", "N/A", "", "---"]}]
    c0 = {"version": "3.0", "entries": {"k1": {"maxRank": 10, "checkedSources": ["jbis"]}}}
    cleaned, n_scrub = stage0_scrub_records(raw, c0)
    assert cleaned[0]["sireRaw"] == "" and cleaned[0]["damRaw"] == "" and cleaned[0]["ped2"] == []
    assert n_scrub >= 2 and c0["entries"]["k1"]["checkedSources"] == []
    print(" [PASS] ST-01 Stage 0 佔位符清零與 V2.1 舊快取解鎖")

    # 2. 合成 5 代 (32列x5欄) rowspan HTML -> 64格堆積 -> slice_dam_subtree + 32格越界防呆
    rows_html = []
    for r in range(32):
        tds = []
        if r % 16 == 0:
            tds.append(f'<td rowspan="16">{"Sire1" if r == 0 else "Dam1"}</td>')
        if r % 8 == 0:
            tds.append(f'<td rowspan="8">G2_{r // 8}</td>')
        if r % 4 == 0:
            tds.append(f'<td rowspan="4">G3_{r // 4}</td>')
        if r % 2 == 0:
            tds.append(f'<td rowspan="2">G4_{r // 2}</td>')
        tds.append(f'<td>G5_{r}</td>')
        rows_html.append("<tr>" + "".join(tds) + "</tr>")
    synth_html = "<table>" + "".join(rows_html) + "</table>"
    tree5 = parse_pedigree_table_to_heap(synth_html, "ChildHorse")
    assert tree5 is not None and len(tree5) == 64
    assert tree5[2] == "Sire1" and tree5[3] == "Dam1"
    dam_sub = slice_dam_subtree(tree5)
    assert dam_sub["damName"] == "Dam1" and dam_sub["sireRaw"] == "G2_2" and dam_sub["damRaw"] == "G2_3"
    assert dam_sub["ped2"] == ["G3_4", "G3_5", "G3_6", "G3_7"]
    assert len(dam_sub["ped3"]) == 8 and dam_sub["ped3"][0] == "G4_8" and dam_sub["ped3"][7] == "G4_15"
    try:
        slice_dam_subtree([""] * 32)
        raise AssertionError("32-slot array must raise ValueError")
    except ValueError:
        pass
    print(" [PASS] ST-02 5代 rowspan 合成表解析、64格堆積切母樹與 32 格越界攔截")

    # 3. L1 子代反查 5 道防錯切護欄
    dam = {"nameJp": "Dam1", "birthYear": 1955, "sex": "牝", "sireRaw": "G2_2"}
    kids = [
        {"nameJp": "TooOldKid", "birthYear": 1957, "damRaw": "Dam1", "sireRaw": "Sire1"},
        {"nameJp": "ValidKid1", "birthYear": 1965, "damRaw": "Dam1", "sireRaw": "Sire1"},
        {"nameJp": "ValidKid2", "birthYear": 1967, "damRaw": "Dam1", "sireRaw": "Sire1"},
    ]
    picked = select_valid_offspring_for_dam(dam, kids)
    assert len(picked) == 2 and all(k["nameJp"] != "TooOldKid" for k in picked)
    assert verify_l1_offspring_tree(dam, picked[0], 1975, tree5) is None  # 年差 > 2 攔截
    ok_slice = verify_l1_offspring_tree(dam, picked[0], 1966, tree5)
    assert ok_slice is not None and ok_slice["sireRaw"] == "G2_2"
    dam_wrong_sire = {"nameJp": "Dam1", "birthYear": 1955, "sex": "牝", "sireRaw": "WrongSire"}
    assert verify_l1_offspring_tree(dam_wrong_sire, picked[0], 1966, tree5) is None  # 母父反證鎖攔截
    dam_blank = {"nameJp": "Dam1", "birthYear": 1955, "sex": "牝", "sireRaw": ""}
    _, rank_single = resolve_dam_via_l1_results(dam_blank, [ok_slice])  # type: ignore
    _, rank_multi = resolve_dam_via_l1_results(dam_blank, [ok_slice, ok_slice])  # type: ignore
    assert rank_single == "l1_single_verified" and rank_multi == "l1_multi_verified"
    print(" [PASS] ST-03 L1 子代反查 5 道護欄與 multi/single 權重階梯")

    # 4. sourceRank 單調覆寫與磁碟原子合併
    c_a = {"version": "3.0", "entries": {"x": {"nameJp": "X", "sireRaw": "LowSire", "ranks": {"sireRaw": 40}, "checkedSources": ["pq"], "maxRank": 40}}}
    c_b = {"version": "3.0", "entries": {"x": {"nameJp": "X", "sireRaw": "HighSire", "damRaw": "WikiDam", "ranks": {"sireRaw": 85, "damRaw": 78}, "checkedSources": ["jbis"], "maxRank": 85}}}
    with tempfile.TemporaryDirectory() as td:
        cpath = os.path.join(td, "_cache.json")
        atomic_save_cache(cpath, c_a)
        merged = atomic_save_cache(cpath, c_b)
        assert merged["entries"]["x"]["sireRaw"] == "HighSire" and merged["entries"]["x"]["damRaw"] == "WikiDam"
        # 低權重不得反蓋高權重
        c_low = {"version": "3.0", "entries": {"x": {"nameJp": "X", "sireRaw": "AllBreedWrong", "ranks": {"sireRaw": 30}, "maxRank": 30}}}
        merged2 = atomic_save_cache(cpath, c_low)
        assert merged2["entries"]["x"]["sireRaw"] == "HighSire"
    print(" [PASS] ST-04 sourceRank 複合單調覆寫與原子落盤合併")

    # 5. 加權 6,000 筆裁切（永保層 + 防懸空 ID）與歐語重音字亂碼斷言
    game = [
        {"id": 1, "nameJp": "トキノミノル", "birthYear": 1948, "sex": "牡", "sireRaw": "VipExt", "damRaw": "Éclair"},
        {"id": 2, "nameJp": "Château", "birthYear": 1965, "sex": "牝", "sireRaw": "NormalExt", "damRaw": ""},
    ]
    ext_cache = {"version": "3.0", "entries": {
        "vipext": {"nameJp": "VipExt", "birthYear": 1930, "sex": "牡", "sireRaw": "EvictedParent", "damRaw": "", "ranks": {"sireRaw": 85}, "maxRank": 85},
        "normalext": {"nameJp": "NormalExt", "birthYear": 1950, "sex": "牡", "sireRaw": "RootA", "damRaw": "", "ranks": {"sireRaw": 85}, "maxRank": 85},
        "evictedparent": {"nameJp": "EvictedParent", "birthYear": 1920, "sex": "牡", "sireRaw": "DeepX", "damRaw": "", "ranks": {"sireRaw": 40}, "maxRank": 40},
    }}
    snap = {"ranch": [{"nameJp": "トキノミノル", "sireRaw": "VipExt"}], "systems": [], "ancestors": []}
    g_out, e_out = prune_and_export_external_ancestors(game, ext_cache, snap, max_ext=1)
    assert len(e_out) == 1 and e_out[0]["nameJp"] == "VipExt" and e_out[0]["id"] == "X1"
    assert "sireId" not in e_out[0], "Evicted parent must NOT leave dangling sireId"
    assert_zero_mojibake(g_out + e_out)  # Éclair & Château 合法放行
    try:
        assert_zero_mojibake([{"nameJp": "Bad\ufffdHorse"}])
        raise AssertionError("Must catch \\ufffd")
    except RuntimeError:
        pass
    print(" [PASS] ST-05 加權裁切永保層、防懸空指標與合法歐語重音字斷言")
    print("\nALL 5 ENRICHER V3.0 SELF-TESTS PASSED!")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="WP10 2026 雙軌 5 層血統補完引擎 V3.0")
    ap.add_argument("--mode", choices=("colab", "local"), default="local")
    ap.add_argument("--input", default="WP10_Master_Clean.json")
    ap.add_argument("--output-dir", default="out_v540")
    ap.add_argument("--cache", default="_wp10_pedigree_v3_cache.json")
    ap.add_argument("--snapshot", default="")
    ap.add_argument("--merge-cache", default="")
    ap.add_argument("--max-ext", type=int, default=6000)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--smoke-test", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--export-only", action="store_true")
    args = ap.parse_args()

    if args.self_test:
        return run_self_test()
    if args.smoke_test:
        return run_smoke_test(args.mode)

    cache = load_cache_file(args.cache)
    if args.merge_cache:
        other = load_cache_file(args.merge_cache)
        cache = atomic_save_cache(args.cache, other)
        print(f"[MERGE] 已原子合併 {args.merge_cache} -> {args.cache}（共 {len(cache['entries'])} 筆快取）")

    if not os.path.exists(args.input):
        print(f"[ERROR] 找不到主庫檔：{args.input}")
        return 1

    with open(args.input, "r", encoding="utf-8") as f:
        raw_master = json.load(f)
    game_raw = [h for h in raw_master if not is_external_ancestor(h)]
    game_horses, n_scrub = stage0_scrub_records(game_raw, cache)
    snap_ctx = load_snapshot_context(args.snapshot)
    l0_hits = run_l0_internal_convergence(game_horses, snap_ctx["ancestors"], cache)
    print(f"[Stage0+L0] 遊戲馬={len(game_horses)} | 清毒={n_scrub} 格 | 03字典={len(snap_ctx['ancestors'])} | L0內部收斂={l0_hits} 格")

    if not args.export_only:
        targets = [
            h for h in game_horses
            if not (scrub_placeholder(h.get("sireRaw")) and scrub_placeholder(h.get("damRaw"))
                    and len([x for x in (h.get("ped2") or []) if scrub_placeholder(x)]) == 4
                    and len([x for x in (h.get("ped3") or []) if scrub_placeholder(x)]) == 8)
        ]
        if args.limit > 0:
            targets = targets[: args.limit]
        print(f"[RUN] 模式={args.mode} | 待補完馬匹={len(targets)}")
        wiki_ja = SiteBreaker("wiki_ja", 1.0, 1.5)
        wiki_en = SiteBreaker("wiki_en", 1.0, 1.5)
        jbis_b = SiteBreaker("jbis", 2.0, 3.0)
        nk_b = SiteBreaker("netkeiba", 2.0, 3.0)
        pq_b = SiteBreaker("pedigreequery", 2.2, 3.2)
        ab_b = SiteBreaker("allbreed", 2.2, 3.2)

        entries = cache.setdefault("entries", {})
        processed = 0
        # 批次查 Wikipedia（Colab 與 Local 皆先跑零 403 Wiki 層）
        for i in range(0, len(targets), 20):
            batch = targets[i : i + 20]
            ja_titles = [h["nameJp"] for h in batch if h.get("nameJp") and "wiki_ja" not in (entries.get(horse_cache_key(h), {}).get("checkedSources") or [])]
            en_titles = [h["nameEn"] for h in batch if h.get("nameEn") and "wiki_en" not in (entries.get(horse_cache_key(h), {}).get("checkedSources") or [])]
            ja_res, _, ja_blk = fetch_wiki_batch(ja_titles, "ja", wiki_ja) if ja_titles else ({}, 200, False)
            en_res, _, en_blk = fetch_wiki_batch(en_titles, "en", wiki_en) if en_titles else ({}, 200, False)
            for h in batch:
                k = horse_cache_key(h)
                ent = entries.setdefault(k, {"nameJp": h.get("nameJp", ""), "nameEn": h.get("nameEn", ""), "birthYear": int(h.get("birthYear") or 0), "sex": h.get("sex", ""), "ranks": {}, "checkedSources": [], "maxRank": 0})
                if not ja_blk and h.get("nameJp"):
                    hit = ja_res.get(norm_key(h["nameJp"]))
                    if hit:
                        tag = "wiki_verified" if (not hit["birthYear"] or not ent["birthYear"] or abs(hit["birthYear"] - ent["birthYear"]) <= 2) else "wiki_fuzzy"
                        merge_ped_into_entry(ent, hit, tag)
                    if "wiki_ja" not in ent["checkedSources"]:
                        ent["checkedSources"].append("wiki_ja")
                if not en_blk and h.get("nameEn"):
                    hit = en_res.get(norm_key(h["nameEn"]))
                    if hit:
                        tag = "wiki_verified" if (not hit["birthYear"] or not ent["birthYear"] or abs(hit["birthYear"] - ent["birthYear"]) <= 2) else "wiki_fuzzy"
                        merge_ped_into_entry(ent, hit, tag)
                    if "wiki_en" not in ent["checkedSources"]:
                        ent["checkedSources"].append("wiki_en")
                processed += 1
            if processed % 20 == 0:
                cache = atomic_save_cache(args.cache, cache)

        # 本機住宅 IP 軌：L1 子代反查 + L2 JBIS/netkeiba + L3 PQ/AllBreed
        if args.mode == "local":
            for idx, h in enumerate(targets, start=1):
                k = horse_cache_key(h)
                ent = entries.setdefault(k, {"nameJp": h.get("nameJp", ""), "nameEn": h.get("nameEn", ""), "birthYear": int(h.get("birthYear") or 0), "sex": h.get("sex", ""), "ranks": {}, "checkedSources": [], "maxRank": 0})
                # L1 子代反查（優先用於缺血統母馬）
                if h.get("sex") == "牝" and not ent.get("ped2_2") and "l1_offspring" not in ent["checkedSources"]:
                    kids = select_valid_offspring_for_dam(h, game_horses, max_probes=3)
                    slices = []
                    for kid in kids:
                        kd, _, blk = fetch_jbis(kid, jbis_b) if not jbis_b.tripped else (None, 0, True)
                        if kd and kd.get("_tree5"):
                            sl = verify_l1_offspring_tree(h, kid, int(kid.get("birthYear") or 0), kd["_tree5"])
                            if sl:
                                slices.append(sl)
                    res_l1 = resolve_dam_via_l1_results(h, slices)
                    if res_l1:
                        merge_ped_into_entry(ent, res_l1[0], res_l1[1])
                    if not jbis_b.tripped:
                        ent["checkedSources"].append("l1_offspring")

                if "jbis" not in ent["checkedSources"] and not jbis_b.tripped:
                    jd, _, blk = fetch_jbis(h, jbis_b)
                    if not blk:
                        if jd:
                            merge_ped_into_entry(ent, jd, "jbis_verified")
                        ent["checkedSources"].append("jbis")

                if "netkeiba" not in ent["checkedSources"] and not nk_b.tripped:
                    nd, _, blk = fetch_netkeiba(h, nk_b)
                    if not blk:
                        if nd:
                            merge_ped_into_entry(ent, nd, "netkeiba_verified")
                        ent["checkedSources"].append("netkeiba")

                if "l3_ped" not in ent["checkedSources"] and not (pq_b.tripped and ab_b.tripped):
                    pd, tag, _, blk = fetch_pedigree_fallback(h, pq_b, ab_b)
                    if not blk:
                        if pd and tag:
                            merge_ped_into_entry(ent, pd, tag)
                        ent["checkedSources"].append("l3_ped")

                if idx % 20 == 0:
                    cache = atomic_save_cache(args.cache, cache)
        cache = atomic_save_cache(args.cache, cache)

    # 套用快取至遊戲馬並執行加權 6,000 筆外祖裁切與匯出
    entries = cache.get("entries") or {}
    for h in game_horses:
        ent = entries.get(horse_cache_key(h))
        if not ent:
            continue
        if scrub_placeholder(ent.get("sireRaw")):
            h["sireRaw"] = ent["sireRaw"]
        if scrub_placeholder(ent.get("damRaw")):
            h["damRaw"] = ent["damRaw"]
        p2 = [scrub_placeholder(ent.get(f"ped2_{i}")) for i in range(4)]
        if any(p2):
            h["ped2"] = p2
        p3 = [scrub_placeholder(ent.get(f"ped3_{i}")) for i in range(8)]
        if any(p3):
            h["ped3"] = p3

    g_final, ext_final = prune_and_export_external_ancestors(game_horses, cache, snap_ctx, max_ext=args.max_ext)
    summary = export_master_bundle(g_final, ext_final, args.output_dir)
    print(f"[EXPORT DONE] 主庫={summary['game_count']} + 外祖={summary['ext_count']} | .gz={summary['gz_mb']} MB ({summary['gz_bytes']} B) -> {args.output_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
