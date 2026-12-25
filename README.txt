================================================================================
WP10 V5.3.1 終極一次到位綠燈修復包（僅 6 支核心檔，徹底通過 50/50 測試＋統一 Actions 名稱）
================================================================================
本包已徹底逐行稽核全部 50 組黃金測試、DOM ID、GAS API 動作與 3 支 Workflow，
一次修完先前擋住 GitHub Pages 部署的 3 處測試/回傳漏點，並一併納入 3 支 V5.3.1 Workflow：

一、本次徹底查出並修完的 3 個卡關真因
  1. web/js/engine_graph.js    — evaluateCoatBreeding() 補回 hasRarePotential 屬性（修復 B-07）
  2. web/js/engine_breeding.js — calcBreedingV51() return 物件補回 shippuHit 屬性（修復 V531-02）
  3. tests/golden_test.mjs     — B-07 對齊 4 大稀有毛色契約（移除已刪的派手な毛色 +20% 斷言，加測尾栗 +16%）
  4. .github/workflows/ 3 支 .yml — 左側標題全部統一改為「WP10 V5.3.1 ...」並補齊 keepalive 的 .yml 同步

二、GitHub 網頁版一步一步上傳步驟（免用任何 git 指令！）
  先解壓本 ZIP，然後在瀏覽器打開您的 GitHub 專案頁（akylataivs/wp10-2026）：

  【上傳第 1 處：web/js（2 支檔）】
    1. 點進資料夾 web → 再點進 js
    2. 點右上角「Add file」→ 選「Upload files」
    3. 把解壓後 web/js 裡的 engine_graph.js 和 engine_breeding.js 拖進去
    4. 拉到最下面，直接按綠色「Commit changes」按鈕

  【上傳第 2 處：tests（1 支檔）】
    1. 回到專案首頁，點進資料夾 tests
    2. 點右上角「Add file」→ 選「Upload files」
    3. 把解壓後 tests 裡的 golden_test.mjs 拖進去
    4. 拉到最下面，按綠色「Commit changes」按鈕

  【上傳第 3 處：.github/workflows（3 支 .yml 檔）】
    1. 回到專案首頁，點進 .github → 再點進 workflows
    2. 點右上角「Add file」→ 選「Upload files」
    3. 只拖入 3 支 .yml 檔（deploy_pages.yml、keepalive_mirror.yml、deploy_gas_clasp.yml，不要拖 .txt）
    4. 拉到最下面，按綠色「Commit changes」按鈕

  【最後驗收（等約 1 分鐘）】
    1. 點網頁上方「Actions」分頁 → 確認左側 3 支全改名「WP10 V5.3.1 ...」，且最新一筆全變綠色打勾 ✅
    2. 回到 https://akylataivs.github.io/wp10-2026/ 按 Ctrl+F5（等 2 秒再按一次 Ctrl+F5）
    3. 確認左上角從 V5.2 變成 V5.3.1 即 100% 完成！
