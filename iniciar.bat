@echo off
chcp 65001 >nul
title Cafeteria POS
cd /d "%~dp0"

rem Si ya esta abierta, solo abre el navegador
powershell -NoProfile -Command "try{Invoke-WebRequest http://localhost:5181 -UseBasicParsing -TimeoutSec 2 | Out-Null; exit 0}catch{exit 1}" >nul 2>&1
if %errorlevel%==0 (
  start "" http://localhost:5181
  exit /b
)

if not exist node_modules (
  echo Preparando la app por primera vez, espera un momento...
  call npm install || goto :error
)
if not exist dist\index.html (
  call npm run build || goto :error
)

echo.
echo  ==========================================================
echo   CAFETERIA POS esta funcionando
echo   En esta PC:  http://localhost:5181
echo   En tablet o celular (mismo WiFi), usa una de estas:
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do for /f "tokens=*" %%b in ("%%a") do echo      http://%%b:5181
echo.
echo   No cierres esta ventana mientras uses la app.
echo  ==========================================================
echo.

rem Abre el navegador solo cuando la app ya responde
start "" /min powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 80;$i++){try{Invoke-WebRequest http://localhost:5181 -UseBasicParsing -TimeoutSec 1 | Out-Null; Start-Process 'http://localhost:5181'; break}catch{Start-Sleep -Milliseconds 400}}"
call npx vite preview
goto :fin

:error
echo.
echo  Algo fallo al preparar la app. Toma una foto de esta ventana y enviasela a Claude.
:fin
pause
