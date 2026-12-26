@echo off
chcp 65001 >nul
set PYTHONUTF8=1
cd /d "%~dp0"
echo ============================================================
echo   WP10 2026 血統補完引擎 V3.0 — Windows 住宅 IP 增量補完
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
if not exist "%INPUT_JSON%" (
  echo [錯誤] 請將 WP10_Master_Clean.json 放在本資料夾或 web\data\！
  pause
  exit /b 1
)
set SNAP_OPT=
for /f "delims=" %%F in ('dir /b /o-d WP10_2026_9Tab_Snapshot_*.json 2^>nul') do (
  if not defined SNAP_OPT set SNAP_OPT=--snapshot "%%F"
)
echo 使用主庫：%INPUT_JSON%
if defined SNAP_OPT echo 偵測到 9 分頁快照：%SNAP_OPT%
echo.
echo [步驟1] 強制先跑 5 馬煙霧探針防封鎖...
%PYCMD% wp10_enricher_v30.py --mode local --smoke-test
if errorlevel 1 (
  echo [中止] 煙霧探針異常，已停止全量抓取以保護住宅 IP！
  pause
  exit /b 1
)
echo.
echo [步驟2] 啟動 5 層漏斗增量補完（每 20 筆原子存檔，可隨時 Ctrl+C 續傳）...
%PYCMD% wp10_enricher_v30.py --mode local --input "%INPUT_JSON%" --cache "_wp10_pedigree_v3_cache.json" --output-dir "out_v540" %SNAP_OPT%
echo.
pause
