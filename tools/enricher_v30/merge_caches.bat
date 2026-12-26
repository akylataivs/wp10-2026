@echo off
chcp 65001 >nul
set PYTHONUTF8=1
cd /d "%~dp0"
echo ============================================================
echo   WP10 2026 血統補完引擎 V3.0 — 雙軌快取原子合併與主庫重建
echo ============================================================
where py >nul 2>nul && (set PYCMD=py -3) || (set PYCMD=python)
%PYCMD% --version >nul 2>nul
if errorlevel 1 (
  echo [錯誤] 找不到 Python 3！
  pause
  exit /b 1
)
set INPUT_JSON=WP10_Master_Clean.json
if not exist "%INPUT_JSON%" if exist "..\..\web\data\WP10_Master_Clean.json" set INPUT_JSON=..\..\web\data\WP10_Master_Clean.json
set MERGE_OPT=
if exist "_wp10_pedigree_v3_cache_colab.json" set MERGE_OPT=--merge-cache "_wp10_pedigree_v3_cache_colab.json"
set SNAP_OPT=
for /f "delims=" %%F in ('dir /b /o-d WP10_2026_9Tab_Snapshot_*.json 2^>nul') do (
  if not defined SNAP_OPT set SNAP_OPT=--snapshot "%%F"
)
echo 執行 sourceRank 單調合併、加權 6,000 筆外祖裁切、亂碼歸零檢查與 .gz 壓縮 (<=3.5MB)...
%PYCMD% wp10_enricher_v30.py --export-only --input "%INPUT_JSON%" --cache "_wp10_pedigree_v3_cache.json" %MERGE_OPT% %SNAP_OPT% --output-dir "out_v540"
echo.
echo 產物已輸出至 out_v540\（請將 WP10_Master_Clean.json.gz 放至 GitHub web\data\，.gz.b64 放至 Drive）。
pause
