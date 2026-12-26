@echo off
chcp 65001 >nul
set PYTHONUTF8=1
cd /d "%~dp0"
echo ============================================================
echo   WP10 2026 血統補完引擎 V3.0 — 5 匹基準老馬煙霧探針
echo ============================================================
where py >nul 2>nul && (set PYCMD=py -3) || (set PYCMD=python)
%PYCMD% --version >nul 2>nul
if errorlevel 1 (
  echo [錯誤] 找不到 Python 3，請先安裝 Python 3.10 以上版本！
  pause
  exit /b 1
)
echo [1/2] 執行零網路核心自檢 (--self-test)...
%PYCMD% wp10_enricher_v30.py --self-test
if errorlevel 1 (
  echo [錯誤] 核心自檢未通過，中止煙霧探針！
  pause
  exit /b 1
)
echo.
echo [2/2] 執行本機住宅 IP 5 馬煙霧探針 (--smoke-test)...
%PYCMD% wp10_enricher_v30.py --mode local --smoke-test
echo.
pause
