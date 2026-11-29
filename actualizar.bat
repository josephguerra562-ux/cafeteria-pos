@echo off
chcp 65001 >nul
title Actualizar Cafeteria POS
cd /d "%~dp0"

powershell -NoProfile -Command "try{Invoke-WebRequest http://localhost:5181/api/info -UseBasicParsing -TimeoutSec 2 | Out-Null; exit 0}catch{exit 1}" >nul 2>&1
if %errorlevel%==0 (
  echo.
  echo  Primero cierra la ventana negra de la caja principal y luego vuelve a abrir este actualizador.
  goto :fin
)

echo.
echo  Descargando la version nueva desde GitHub...
echo  ^(tus ventas, menu e inventario de la carpeta "datos" no se tocan^)
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0herramientas\actualizar.ps1"
if errorlevel 1 goto :error

echo.
echo  Listo, ya tienes la version nueva. Abre "Cafeteria POS" como siempre.
goto :fin

:error
echo.
echo  No se pudo actualizar (revisa el internet). La version anterior sigue funcionando.
:fin
pause
