# WP10 2026 V6.0.4 Part 2 — Review Pack

## 交付清單 (7 檔)
| 檔案路徑 | 類型 | 大小 | 核心變更 |
|---|---|---:|---|
| `web/js/engine_matrix_presets.js` | 新增 | 16.19 KB | 5源自由複選(含空值防呆)、絕對/相對生年、年齡/繁退餘命/競退區間、可調預篩上限與排序、08表 `MATRIX_PRESETS_V1` 讀寫與非破壞性套用、舊檔年份防呆 |
| `web/js/engine_matrix.js` | 修改 | 35.34 KB | 接入 `flexFilter` / `preCap` / `preSort`（向下 100% 相容舊呼叫）；補齊 `⏳年底轉繁` 與 `🔄競退轉繁` 標籤 |
| `web/js/engine_matrix_view.js` | 修改 | 33.06 KB | 新增清爽種馬鈕（拔除截斷中文諧音）、雙層收合海選條、快選管理彈窗與矩陣控制列 HTML 渲染 |
| `web/js/ui_ai_drawer.js` | 修改 | 34.28 KB | 移除 `kanaToZhPhonetic`、接通雙層海選與 08 表自訂快選暫存、撞滿預篩上限亮橘字提醒 |
| `web/sw.js` | 修改 | 1.95 KB | 補登 `./js/engine_matrix_presets.js` |
| `tests/golden_v604.mjs` | 新增 | 12.49 KB | 10 組同步回歸測試 (V604-01 ~ V604-10) |
| `tests/golden_test.mjs` | 修改 | 43.49 KB | 2 行接線匯入並執行 `runV604Tests(test)` |

## 驗收重點
1. 進入「選配引擎 → M×N矩陣＆AI包」，確認種馬按鈕不再顯示截斷 6 字中文諧音。
2. 切換至「挑可Edit/可買史實母」，點選 4 顆初始快選（⚡純SP母床／💎高仔跳板／🎬開局前≤68／✏️本輪Edit），確認已勾選種馬與 PS5 進階篩選不會被洗掉。
3. 展開「🎛️進階條件」調整生年區間／年齡／繁退餘命／競退年／預篩上限，點「＋存快選」後確認底部待存條出現 `MATRIX_PRESETS_V1` 並可寫入 08 表。
4. 觸發預篩截斷時確認摘要列顯示橘字提醒；切至早期年份（如 1968）且牧場含未來馬匹時確認顯示舊檔防呆黃框。
