================================================================================
WP10 2026 V5.3.1 滿血永續大一統全棧交付包（Frontend V5.3.1 + GAS V5.3.1 + Colab V2.2）
================================================================================
本壓縮包完整合併兩個進度線之全部成果（零衝突、對齊 WP10_LIVE_CURRENT 之 engine_dict.js 解耦架構）：

一、V5.3.1 大一統改動總覽
  [A. 毛色系統雙層根治 ＋ 嚴格疾風/稲妻配合]
  • 自動正規化アホヌラ 2 字簡寫：尾栗→尾花栗毛、尾栃→尾花栃栗毛、黒鹿→黒鹿毛、青鹿→青鹿毛、栃栗→栃栗毛（免重跑 .gz 立即生效）
  • 史實覆寫：サッカーボーイ (1985) 自動補正為 尾花栃栗毛（點擊 🍂尾花栃栗毛 +16% 直接命中）
  • 正式移除 派手な毛色（快捷晶片、01 編輯彈窗、GAS 01 表 41 欄下拉同步移除）；□芦毛 全面改為跨平台 ⚪芦毛
  • 百科與選妃快捷晶片：全毛色｜✨4大稀有毛色｜🤍白毛+30%｜🌾尾花栗毛+16%｜🍂尾花栃栗毛+16%｜⚪芦毛+8%｜🌪️真疾風黑毛組(青/青鹿/黒鹿)
  • 新增「指定毛色 (10色)」下拉選單，可精準篩選全部 10 種史實毛色
  • 全站 4 大頁（百科/選妃/我的牧場/19槽排程）馬卡全面顯示毛色徽章：4大稀有亮色徽章、真疾風黑毛組深墨藍徽章、一般毛色低調灰標籤
  • 爆發力引擎新增嚴格 疾風(+6)/真疾風(+12)（雙親根性≥A且瞬発≤D+）與 稲妻(+6)/真稲妻(+12)（雙親瞬発≥A且根性≤D+），絕不誤傷全 S+ 魔改馬

  [B. 全站 10 項 P0 缺陷根治 ＋ 8 項操作與雙流派升級]
  • P0-1 classifyMasterSource() 讀複數 sources 陣列並排除「外部祖先」節點
  • P0-2 bossRadar 正確拆解（指揮中心三洲魔王可點查百科；百科顯示真實歷代魔王總數不再顯示 1）
  • P0-3 01 牧場馬自動繼承主庫 ped2/ped3、次世代不斷鍊、34 國後綴同步、英日雙向別名、ped3 父馬反掛防 UNK_
  • P0-4 GAS 退役轉 01 保留原備註（[👑主力]/[幼名] 絕不清空）
  • P0-5 GAS 同步現役嚴格排除「在籍中」繁殖馬、已退役馬停增歲數
  • P0-6 19 槽排程未存變更保護（切廄舍國別絕不蒸發本地排程）＋ 現役馬補齊 🧬 血統 3/4 代樹
  • P0-7 .gz 主庫背景 HEAD 自動偵測更新（Colab 推新庫後免手動清快取）
  • P0-8 頂部全域「✏️ Edit流(79/S+) / 🛡️ 原味不改流」開關，原味買馬與帶入主庫完整保留原 SP＋s7 七角
  • P0-9 GAS 千分位數值防截斷；P0-10 始祖條件③ 精準以自家始祖系種馬 founderRegSires 計數
  • 查馬百科全方位複選（同組 OR / 跨組 AND / 重設鈕）＋ 進階能力/因子抽屜（桌機展開、手機收合）
  • 選妃引擎卡片直顯 SP / サ計 / 芝ダ / 因子 / ⭐固有 ＋ 主庫防重複買馬標記 ＋ 我的牧場批次移區 (batchUpdateRegion)
  • 完整保留 WP10_LIVE_CURRENT 的 engine_dict.js 解耦（單檔 <= 38 KB）與搜尋列防密碼管理器自動填入

  [C. Colab Enricher V2.2]
  • 舊快取神話/王室污染消毒 ＋ 05 表 1,022 匹種馬父/母父免爬網回填 ＋ PedigreeQuery/netkeiba 5 代雪球補庫 ＋ 毛色全名正規化（7/7 單測 PASS）

二、部署步驟（1 次覆蓋 Push 一次到位）
  Step 1（覆蓋 Repo）
    解壓後將 gas/、web/、tests/ 覆蓋進本機 GitHub Repo（保留原本的 web/data/ 與 .github/）。

  Step 2（永久修補 GitHub Actions 鏡像觸發盲區 — 3 秒補 2 行）
    開啟您 Repo 內的 .github/workflows/deploy_gas_clasp.yml，在 on.push.paths 下補上 web/** 與 tests/**（不改動任何既有 secrets）：
      on:
        push:
          branches: [ main ]
          paths:
            - 'gas/**'
            - 'web/**'
            - 'tests/**'
            - '.github/workflows/deploy_gas_clasp.yml'
        workflow_dispatch:
    這樣日後即使只改前端，WP10_LIVE_CURRENT 也會 100% 自動同步不再落後！

  Step 3（一次 Push 自動上線）
    git add gas/ web/ tests/ .github/
    git commit -m "feat(v5.3.1): unified coat overhaul, shippu/inazuma, 10 P0 fixes & multi-select encyc"
    git push origin main
    → 等待 Actions 跑完 50/50 黃金測試、clasp 推版、Pages 部署與 WP10_LIVE_CURRENT 同步後，強制重整 PWA（確認左上角為 V5.3.1）。

  Step 4（Colab Enricher V2.2 洗庫）
    將 colab/ 3 檔拖入 Google Drive《Winning post》跑 Cell 1~5，Cell 6 下載新版 .gz 放入 Repo web/data/ 並 push 即大功告成。
