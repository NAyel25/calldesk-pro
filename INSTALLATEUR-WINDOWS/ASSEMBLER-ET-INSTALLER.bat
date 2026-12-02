@echo off
cd /d "%~dp0"
echo Assemblage de CALLDESK PRO en cours...
copy /b CALLDESK-PRO-partie-0.bin+CALLDESK-PRO-partie-1.bin+CALLDESK-PRO-partie-2.bin+CALLDESK-PRO-partie-3.bin+CALLDESK-PRO-partie-4.bin+CALLDESK-PRO-partie-5.bin CALLDESK-PRO-Setup-1.0.0.exe >nul
if errorlevel 1 (
  echo ERREUR : un morceau manque. Verifiez que les 6 fichiers .bin sont dans ce dossier.
  pause
  exit /b 1
)
echo Termine ! Lancement de l installation...
start "" "CALLDESK-PRO-Setup-1.0.0.exe"
