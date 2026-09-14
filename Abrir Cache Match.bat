@echo off
chcp 65001 >nul
title Cache Match
echo.
echo   ============================================
echo     CACHE MATCH  -  prueba de oficina
echo   ============================================
echo.
set "NOMBRE="
set /p "NOMBRE=  Quien va a probar? (Enter para saltar): "

rem El servidor hace falta porque index.html usa modulos ES: bajo file:// los
rem bloquea CORS. Si ya hay uno escuchando en el 8000, este se cierra solo.
start "Cache Match - servidor" /min powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\servir.ps1"

echo.
echo   Abriendo... ya puedes pasarle el teclado.
powershell -NoProfile -Command "Start-Sleep -Milliseconds 900; Start-Process ('http://localhost:8000/?t=' + [uri]::EscapeDataString('%NOMBRE%'))"
timeout /t 2 >nul
