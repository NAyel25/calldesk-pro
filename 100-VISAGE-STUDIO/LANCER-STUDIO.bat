@echo off
title 100 VISAGE STUDIO
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas installe. Telechargez la version LTS sur https://nodejs.org puis relancez ce fichier.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installation des dependances (premiere fois uniquement)...
  call npm install
)
echo Compilation de l'application...
call npm run build
start "" http://localhost:8787
echo 100 VISAGE STUDIO tourne sur http://localhost:8787  (fermez cette fenetre pour arreter)
node server/index.js
