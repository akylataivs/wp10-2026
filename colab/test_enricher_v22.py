# -*- coding: utf-8 -*-
"""Automated regression tests for WP10 2026 Colab Enricher V2.2 (Sanitizer + 5-Gen Snowball)."""

import base64
import gzip
import json
import os
import tempfile
import unittest

import openpyxl
import wp10_enricher_v22 as E


MOCK_PQ_HTML = """
<html><body>
<h1>Anthracite (1953)</h1>
<table class="pedigreetable">
  <tr>
    <td rowspan="4"><a href="/hyperion">Hyperion</a> 1930</td>
    <td rowspan="2"><a href="/gainsborough">Gainsborough</a> 1915</td>
    <td rowspan="1"><a href="/bayardo">Bayardo</a> 1906</td>
  </tr>
  <tr>
    <td rowspan="1"><a href="/rosedrop">Rosedrop</a> 1907</td>
  </tr>
  <tr>
    <td rowspan="2"><a href="/selene">Selene</a> 1919</td>
    <td rowspan="1"><a href="/chaucer">Chaucer</a> 1900</td>
  </tr>
  <tr>
    <td rowspan="1"><a href="/serenissima">Serenissima</a> 1913</td>
  </tr>
  <tr>
    <td rowspan="4"><a href="/coalition">Coalition</a> 1940</td>
    <td rowspan="2"><a href="/precipitation">Precipitation</a> 1933</td>
    <td rowspan="1"><a href="/hurry_on">Hurry On</a> 1913</td>
  </tr>
  <tr>
    <td rowspan="1"><a href="/double_life">Double Life</a> 1926</td>
  </tr>
  <tr>
    <td rowspan="2"><a href="/coalesce">Coalesce</a> 1932</td>
    <td rowspan="1"><a href="/blandford">Blandford</a> 1919</td>
  </tr>
  <tr>
    <td rowspan="1"><a href="/union">Union</a> 1922</td>
  </tr>
</table>
</body></html>
"""

MOCK_NK_HTML = """
<html><body>
<table class="blood_table">
  <tr>
    <td rowspan="4"><a href="/horse/0000000001/">ヒンドスタン</a> 1946</td>
    <td rowspan="2"><a href="/horse/0000000002/">Bois Roussel</a> 1935</td>
    <td rowspan="1"><a href="/horse/0000000003/">Vatout</a> 1926</td>
  </tr>
  <tr>
    <td rowspan="1"><a href="/horse/0000000004/">Plucky Liege</a> 1912</td>
  </tr>
  <tr>
    <td rowspan="2"><a href="/horse/0000000005/">Sonibai</a> 1939</td>
    <td rowspan="1"><a href="/horse/0000000006/">Solario</a> 1922</td>
  </tr>
  <tr>
    <td rowspan="1"><a href="/horse/0000000007/">Udaipur</a> 1929</td>
  </tr>
  <tr>
    <td rowspan="4"><a href="/horse/0000000008/">トシマンナ</a> 1957</td>
    <td rowspan="2"><a href="/horse/0000000009/">ライジングフレーム</a> 1947</td>
    <td rowspan="1"><a href="/horse/0000000010/">The Phoenix</a> 1940</td>
  </tr>
  <tr>
    <td rowspan="1"><a href="/horse/0000000011/">Admirable</a> 1942</td>
  </tr>
  <tr>
    <td rowspan="2"><a href="/horse/0000000012/">トシハヤ</a> 1950</td>
    <td rowspan="1"><a href="/horse/0000000013/">トサミドリ</a> 1946</td>
  </tr>
  <tr>
    <td rowspan="1"><a href="/horse/0000000014/">第弐トシハヤ</a> 1940</td>
  </tr>
</table>
</body></html>
"""


class TestEnricherV22(unittest.TestCase):
    def test_01_pollution_quarantine_and_v21_unlock(self):
        with tempfile.TemporaryDirectory() as td:
            leg = os.path.join(td, "legacy.json")
            v21 = os.path.join(td, "v21.json")
            with open(leg, "w", encoding="utf-8") as f:
                json.dump({
                    "pompilia": {"birthYear": -80, "sireRaw": "Numa Pompilius", "damRaw": "Tatia"},
                    "marytudor": {"nameEn": "Mary Tudor", "birthYear": 1496, "sireRaw": "Henry VII of England"},
                    "pharis": {"nameEn": "Pharis", "birthYear": 1943, "sireRaw": "Hermes", "damRaw": "Phylodameia"},
                    "validmare": {"nameEn": "Anthracite", "birthYear": 1953, "sireRaw": "Hyperion", "damRaw": "Coalition"},
                }, f)
            with open(v21, "w", encoding="utf-8") as f:
                json.dump({
                    "bolaris": {"pedChecked": True, "queriedAt": "2026-12-25"},
                }, f)
            merged, st = E.sanitize_and_merge_caches(leg, "", v21, "")
            self.assertEqual(st["pollutedQuarantined"], 3)
            self.assertEqual(st["unlockedFromWikidataMiss"], 1)
            self.assertNotIn("pompilia", merged)
            self.assertNotIn("marytudor", merged)
            self.assertNotIn("pharis", merged)
            self.assertIn("validmare", merged)
            self.assertEqual(merged["bolaris"]["checkedSources"], ["wikidata"])
            self.assertNotIn("PedigreeQuery", merged["bolaris"]["checkedSources"])

    def test_02_sanitize_master_external_ancestors(self):
        horses = [
            {"id": 1, "nameJp": "グランス", "birthYear": 1962, "sex": "牝", "sources": ["海外馬"]},
            {"nameEn": "Andromeda", "birthYear": 1947, "sireRaw": "Cepheus, King of Aethiopia", "sources": ["外部祖先"]},
            {"nameEn": "Hyperion", "birthYear": 1930, "sireRaw": "Gainsborough", "damRaw": "Selene", "sources": ["外部祖先"]},
        ]
        res = E.sanitize_master_external_ancestors(horses)
        self.assertEqual(res["pollutedMasterAncestorsRemoved"], 1)
        self.assertEqual(len(horses), 2)

    def test_03_pedigreequery_static_table_snowball_explode(self):
        parsed = E.parse_pedigreequery_html(MOCK_PQ_HTML, "Anthracite", expected_year=1953)
        self.assertIn("anthracite", parsed)
        self.assertEqual(parsed["anthracite"]["sireRaw"], "Hyperion")
        self.assertEqual(parsed["anthracite"]["damRaw"], "Coalition")
        self.assertEqual(parsed["anthracite"]["ped2"], ["Gainsborough", "Selene", "Precipitation", "Coalesce"])
        # Snowball exploded child nodes too!
        self.assertEqual(parsed["hyperion"]["sireRaw"], "Gainsborough")
        self.assertEqual(parsed["coalition"]["sireRaw"], "Precipitation")
        self.assertEqual(parsed["coalition"]["damRaw"], "Coalesce")
        # Wrong birth year homonym must be rejected
        self.assertEqual(E.parse_pedigreequery_html(MOCK_PQ_HTML, "Anthracite", expected_year=1999), {})

    def test_04_netkeiba_static_table_and_search_parser(self):
        parsed = E.parse_netkeiba_ped_html(MOCK_NK_HTML, "トウメイ", expected_year=1966)
        self.assertIn(E.norm_key("トウメイ"), parsed)
        self.assertEqual(parsed[E.norm_key("トウメイ")]["sireRaw"], "ヒンドスタン")
        self.assertEqual(parsed[E.norm_key("トウメイ")]["damRaw"], "トシマンナ")
        self.assertEqual(parsed[E.norm_key("トシマンナ")]["sireRaw"], "ライジングフレーム")
        self.assertEqual(parsed[E.norm_key("トシマンナ")]["damRaw"], "トシハヤ")

        mock_search = '<tr><td><a href="/horse/1966100123/" title="トウメイ">トウメイ</a></td><td>1966</td></tr>'
        self.assertEqual(E.parse_netkeiba_search_best_id(mock_search, "トウメイ", 1966), "1966100123")

    def test_05_full_snowball_pipeline_and_export(self):
        with tempfile.TemporaryDirectory() as td:
            xlsx = os.path.join(td, "WP10_2026_核心名冊篩選表.xlsx")
            wb = openpyxl.Workbook()
            ws = wb.active
            ws.title = "02_海外史實競走馬"
            ws.append(["馬名", "生年", "性別", "瞬発", "根性", "パワ", "柔軟", "健康", "精神", "賢さ"])
            ws.append(["グランス", 1962, "牝", "B+", "A", "B", "C+", "A", "B+", "C"])
            wb.save(xlsx)

            horses = [
                {
                    "id": 1, "nameJp": "グランス", "nameEn": "Glance", "birthYear": 1962, "sex": "牝",
                    "birthCountry": "米国", "subOutput": 7, "tier": "A",
                    "sireRaw": "Grey Sovereign", "damRaw": "Anthracite",
                    "ped2": ["Nasrullah", "Kong", "", ""],
                    "ped3": ["Nearco", "Mumtaz Begum", "Baytown", "Clang", "", "", "", ""],
                },
                {
                    "id": 2, "nameJp": "トウメイ", "birthYear": 1966, "sex": "牝",
                    "birthCountry": "日本", "subOutput": 8, "tier": "S",
                    "sireRaw": "ヒンドスタン", "damRaw": "トシマンナ",
                    "ped2": ["Bois Roussel", "Sonibai", "", ""],
                    "ped3": ["Vatout", "Plucky Liege", "Solario", "Udaipur", "", "", "", ""],
                },
            ]
            st1 = E.inject_s7_from_core_roster(horses, E.load_core_roster_subparams(xlsx))
            self.assertEqual(st1["s7Injected"], 1)

            cache = {}
            cache_p = os.path.join(td, "v22_cache.json")

            def fake_pq(name, yr):
                if E.norm_key(name) == "anthracite":
                    return E.parse_pedigreequery_html(MOCK_PQ_HTML, "Anthracite", 1953)
                return {}

            def fake_nk(name, yr):
                if E.norm_key(name) == E.norm_key("トウメイ"):
                    return E.parse_netkeiba_ped_html(MOCK_NK_HTML, "トウメイ", 1966)
                return {}

            res = E.run_snowball_enrichment(
                horses, cache, cache_p,
                priority_ranch_names={"グランス", "トウメイ"},
                pq_fetcher=fake_pq, nk_fetcher=fake_nk, wd_fetcher=lambda items: {},
            )
            self.assertGreaterEqual(res["pqHits"], 1)
            self.assertGreaterEqual(res["nkHits"], 1)

            glance = next(h for h in horses if h.get("id") == 1)
            tomei = next(h for h in horses if h.get("id") == 2)
            self.assertEqual(glance["ped2"], ["Nasrullah", "Kong", "Hyperion", "Coalition"])
            self.assertEqual(glance["ped3"][4:], ["Gainsborough", "Selene", "Precipitation", "Coalesce"])
            self.assertEqual(tomei["ped2"], ["Bois Roussel", "Sonibai", "ライジングフレーム", "トシハヤ"])
            self.assertEqual(tomei["ped3"][4:], ["The Phoenix", "Admirable", "トサミドリ", "第弐トシハヤ"])

            exp = E.export_slim_master_and_meta(horses, td, backup=False)
            self.assertEqual(exp["residualMojibake"], 0)
            with gzip.open(os.path.join(td, "WP10_Master_Clean.json.gz"), "rt", encoding="utf-8") as gz:
                loaded = json.load(gz)
            self.assertGreaterEqual(len(loaded), 4)
            with open(os.path.join(td, "WP10_Master_Clean.json.gz.b64"), "r", encoding="ascii") as b64f:
                raw_gz = base64.b64decode(b64f.read())
                self.assertEqual(raw_gz[:2], b"\x1f\x8b")


    def test_06_05_sheet_sire_and_bms_backfill(self):
        with tempfile.TemporaryDirectory() as td:
            xlsx = os.path.join(td, "WP10_2026_核心名冊篩選表.xlsx")
            wb = openpyxl.Workbook()
            ws = wb.active
            ws.title = "05_系統特性與父因子"
            ws.append(["系統名/ アルファベット馬名", "確立 特性", "継承元", "生年", "通常 引退", "28歳 到達", "父名/ 母父名", "初期 因子", "備考"])
            ws.append(["トキノミノル", "SP", "②父系", 1948, "-", 1976, "セフト ソルデニス", "スピ 根性", "スペシャル種牡馬"])
            ws.append(["ボールドラッド Bold Lad (IRE)", "SP", "②父系", 1964, 1979, 1992, "ボールドルーラー デモクラティック", "スピ", ""])
            ws.append(["サーゲイロード Sir Gaylord", "ST", "③固有", 1959, 1979, 1987, "ターントゥ プリンスキロ", "スピ スタ", ""])
            wb.save(xlsx)

            rows = E.load_05_system_sire_bms(xlsx)
            self.assertEqual(len(rows), 3)
            self.assertEqual(rows[1]["nameJp"], "ボールドラッド")
            self.assertEqual(rows[1]["nameEn"], "Bold Lad")
            self.assertEqual(rows[1]["sireRaw"], "ボールドルーラー")
            self.assertEqual(rows[1]["bmsRaw"], "デモクラティック")

            horses = [
                {
                    "id": 10, "nameJp": "トキノミノル", "birthYear": 1948, "sex": "牡",
                    "birthCountry": "日本", "sireRaw": "セフト", "damRaw": "第弐タイランツクヰーン",
                    "ped2": ["Tetratema", "Voleuse", "", ""],
                },
                {
                    "id": 11, "nameJp": "第弐タイランツクヰーン", "birthYear": 1938, "sex": "牝",
                    "birthCountry": "日本", "sireRaw": "", "damRaw": "",
                },
                {
                    "id": 12, "nameJp": "ボールドラッド", "birthYear": 1964, "sex": "牡",
                    "birthCountry": "愛国", "sireRaw": "", "damRaw": "",
                },
            ]
            st = E.inject_05_system_bms(horses, rows)
            self.assertEqual(st["bmsFilledFrom05"], 2)
            self.assertEqual(st["damSirePropagatedFrom05"], 1)
            self.assertEqual(st["enFilledFrom05"], 1)
            self.assertEqual(st["ancestorsAddedFrom05"], 1)
            self.assertEqual(horses[0]["ped2"][2], "ソルデニス")
            self.assertEqual(horses[1]["sireRaw"], "ソルデニス")
            self.assertEqual(horses[2]["nameEn"], "Bold Lad")
            self.assertEqual(horses[2]["sireRaw"], "ボールドルーラー")
            self.assertEqual(horses[2]["ped2"][2], "デモクラティック")


    def test_07_coat_normalization_and_soccer_boy_override(self):
        self.assertEqual(E.normalize_coat_name("尾栗"), "尾花栗毛")
        self.assertEqual(E.normalize_coat_name("尾栃"), "尾花栃栗毛")
        self.assertEqual(E.normalize_coat_name("黒鹿"), "黒鹿毛")
        self.assertEqual(E.normalize_coat_name("青鹿"), "青鹿毛")
        self.assertEqual(E.normalize_coat_name("栃栗"), "栃栗毛")
        self.assertEqual(E.normalize_coat_name("栃栗", "サッカーボーイ"), "尾花栃栗毛")
        self.assertEqual(E.normalize_coat_name("鹿毛｜派手な毛色"), "鹿毛")


if __name__ == "__main__":
    unittest.main(verbosity=2)
