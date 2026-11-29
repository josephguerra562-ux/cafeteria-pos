@echo off
chcp 65001 >nul
title Cafeteria POS - caja principal
cd /d "%~dp0"

rem Si ya esta abierta, solo abre el navegador
powershell -NoProfile -Command "try{Invoke-WebRequest http://localhost:5181/api/info -UseBasicParsing -TimeoutSec 2 | Out-Null; exit 0}catch{exit 1}" >nul 2>&1
if %errorlevel%==0 (
  start "" http://localhost:5181
  exit /b
)

rem Motor: el que viene en el paquete (carpeta node) o el instalado en la computadora
set "MOTOR=node"
if exist "%~dp0node\node.exe" set "MOTOR=%~dp0node\node.exe"
if "%MOTOR%"=="node" (
  where node >nul 2>&1
  if errorlevel 1 (
    echo.
    echo  No se encontro el motor de la app ^(carpeta "node"^).
    goto :error
  )
)

if not exist dist\index.html (
  if not exist node_modules (
    echo Preparando la app por primera vez, espera un momento...
    call npm install || goto :error
  )
  call npm run build || goto :error
)

rem Acceso directo en el Escritorio (solo la primera vez)
if exist "%~dp0herramientas\acceso-directo.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0herramientas\acceso-directo.ps1" -SiFalta >nul 2>&1

echo.
echo  La primera vez, Windows puede preguntar si permites el acceso a la red:
echo  marca "Redes privadas" y toca "Permitir" (asi se conectan las tablets).
echo.

rem Abre el navegador solo cuando la caja principal ya responde
start "" /min powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 80;$i++){try{Invoke-WebRequest http://localhost:5181/api/info -UseBasicParsing -TimeoutSec 1 | Out-Null; Start-Process 'http://localhost:5181'; break}catch{Start-Sleep -Milliseconds 400}}"
"%MOTOR%" servidor\servidor.mjs
goto :fin

:error
echo.
echo  Algo fallo al abrir la caja principal. Toma una foto de esta ventana y enviasela a Claude.
:fin
pause
