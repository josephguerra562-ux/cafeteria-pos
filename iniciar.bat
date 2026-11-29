@echo off
chcp 65001 >nul
title Cafeteria POS - caja principal
cd /d "%~dp0"

rem Si se abrio directamente dentro del ZIP, Windows lo corre en una carpeta temporal y los datos se perderian
echo "%~dp0" | find /i "\AppData\Local\Temp\" >nul
if not errorlevel 1 goto :sindescomprimir

call "%~dp0herramientas\motor.bat"
if not defined MOTOR goto :sinmotor

if not exist "%~dp0dist\index.html" (
  echo Preparando la app por primera vez, espera un momento...
  if not exist node_modules call npm install
  call npm run build
)

rem Acceso directo en el Escritorio (solo la primera vez)
if exist "%~dp0herramientas\acceso-directo.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0herramientas\acceso-directo.ps1" -SiFalta >nul 2>&1

echo.
echo  La primera vez, Windows puede preguntar si permites el acceso a la red:
echo  marca "Redes privadas" y toca "Permitir" (asi se conectan las tablets).
echo.

rem La caja principal abre el navegador sola cuando esta lista.
rem Si ya estaba abierta en otra ventana, solo abre el navegador y esta ventana se cierra.
"%MOTOR%" servidor\servidor.cjs --abrir
if %errorlevel%==3 exit /b
echo.
echo  La caja principal se detuvo. Si fue un error, toma una foto de esta ventana y enviasela a Claude.
pause
exit /b

:sinmotor
echo.
echo  No se encontro el motor de la app (carpetas "node" o "node-antiguo").
echo  Vuelve a descomprimir el paquete completo o pide ayuda a Claude.
pause
exit /b

:sindescomprimir
echo.
echo  Primero hay que DESCOMPRIMIR el archivo ZIP:
echo   1. Cierra esta ventana.
echo   2. Clic derecho sobre el ZIP y elige "Extraer todo".
echo   3. Mueve la carpeta "CafeteriaPOS" a C:\ y abre "iniciar" desde ahi.
echo.
pause
