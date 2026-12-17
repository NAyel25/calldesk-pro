@echo off
chcp 65001 >nul
title FADER FM - installation du plugin VST3
echo.
echo  ============================================
echo     FADER FM - installation du plugin VST3
echo  ============================================
echo.
echo  Le plugin va etre copie dans :
echo    C:\Program Files\Common Files\VST3\FADER FM.vst3
echo.
echo  (Windows va demander l'autorisation administrateur.)
echo.
pause

set "SRC=%~dp0FADER FM.vst3"
if not exist "%SRC%" (
  echo  ERREUR : dossier "FADER FM.vst3" introuvable a cote de ce fichier.
  pause
  exit /b 1
)

net session >nul 2>&1
if %errorlevel% neq 0 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b 0
)

if not exist "C:\Program Files\Common Files\VST3" mkdir "C:\Program Files\Common Files\VST3"
xcopy "%SRC%" "C:\Program Files\Common Files\VST3\FADER FM.vst3\" /E /I /Y >nul
if %errorlevel% neq 0 (
  echo  ERREUR pendant la copie.
  pause
  exit /b 1
)
echo.
echo  OK : plugin installe. Relancez votre logiciel (FL Studio, Ableton, Reaper, Cubase...)
echo  et lancez une recherche de nouveaux plugins si besoin.
echo.
pause
