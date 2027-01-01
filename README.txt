WP10 2026 V6.0.7 最終熱修包（補齊系統管理憲法頁事件綁定 ＋ 預修繁殖母馬血統盤點參數順序）
打包時間：2027-01-01 11:49:45 +0800

本次修正（僅 2 檔，皆為真 Bug 修復）：
1. `web/js/ui_admin.js`（解決 V607P2-06 報錯＋真功能修復）：
   - 先前打包替換時未對齊 2 空白縮排，漏掉 `A.sub === 'strategy'` 的 `bindStrategyBar()` 事件綁定；現已補齊，點進「⚙️ 系統管理 → ⚖️ 憲法設定」即可正常切換施設基準、自產母馬政策與 3+1 策略。
2. `web/js/ui_my_ranch_workbench.js`（逐函式核對時提前抓出的實機崩潰 Bug）：
   - `buildRanchBloodlineInventory` 參數順序應為 `(g, APP, opts)`，原誤傳 `(APP, opts)` 會在開啟「我的牧場 → 繁殖母馬」時拋錯；已修正為 `buildRanchBloodlineInventory(g, APP, { includeWish: false })`。

部署步驟：
1. 解壓覆蓋這 2 檔至 GitHub 倉庫根目錄。
2. Commit & Push 至 `main` 分支，GitHub Actions 全線回歸測試（含 V607P1~P3 最後 15 組）即會全部綠燈通過並自動部署。
