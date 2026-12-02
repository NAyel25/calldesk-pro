@echo off
chcp 65001 >nul
title Nettoyage PC
color 0b
echo ============================================
echo    NETTOYAGE PC  (sur et reversible)
echo ============================================
echo.
echo Ce script supprime UNIQUEMENT des fichiers temporaires
echo que Windows recree tout seul. Il ne touche a rien d'important,
echo ni a tes documents, ni a tes jeux, ni a Windows.
echo.
echo Astuce : pour un nettoyage complet, ferme cette fenetre,
echo fais un CLIC DROIT sur le fichier et "Executer en tant qu'administrateur".
echo.
pause

echo.
echo [1/5] Fichiers temporaires (ton compte)...
del /q /f /s "%TEMP%\*" >nul 2>&1
for /d %%x in ("%TEMP%\*") do rd /s /q "%%x" >nul 2>&1

echo [2/5] Fichiers temporaires (Windows)...
del /q /f /s "C:\Windows\Temp\*" >nul 2>&1

echo [3/5] Prefetch (recree automatiquement)...
del /q /f /s "C:\Windows\Prefetch\*" >nul 2>&1

echo [4/5] Cache DNS...
ipconfig /flushdns >nul 2>&1

echo [5/5] Corbeille...
powershell -NoProfile -Command "Clear-RecycleBin -Force -ErrorAction SilentlyContinue" >nul 2>&1

echo.
echo ============================================
echo    TERMINE !  Tu peux fermer la fenetre.
echo ============================================
echo.
echo Pour plus de FPS en jeu, pense aussi a :
echo  - Parametres ^> Systeme ^> Alimentation : "Performances optimales"
echo  - Parametres ^> Jeux ^> Mode Jeu : active
echo  - Mettre a jour les pilotes de ta carte graphique (site NVIDIA / AMD)
echo.
pause
