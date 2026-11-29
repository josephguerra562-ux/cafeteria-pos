@echo off
rem Elige el motor de la app segun el Windows de esta computadora:
rem  - Windows 10/11 de 64 bits: el motor nuevo (carpeta "node")
rem  - Windows 7, 8, 8.1 o de 32 bits: el motor antiguo (carpeta "node-antiguo")
set "MOTOR="
set "WINMAYOR=10"
for /f "tokens=4 delims=[]. " %%a in ('ver') do set "WINMAYOR=%%a"
set "ES64=0"
if /i "%PROCESSOR_ARCHITECTURE%"=="AMD64" set "ES64=1"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "ES64=1"
if defined PROCESSOR_ARCHITEW6432 set "ES64=1"
set "MOTOR_NUEVO=%~dp0..\node\node.exe"
set "MOTOR_ANTIGUO=%~dp0..\node-antiguo\node.exe"
if %WINMAYOR% GEQ 10 if "%ES64%"=="1" if exist "%MOTOR_NUEVO%" set "MOTOR=%MOTOR_NUEVO%"
if not defined MOTOR if exist "%MOTOR_ANTIGUO%" set "MOTOR=%MOTOR_ANTIGUO%"
if not defined MOTOR (
  where node >nul 2>&1
  if not errorlevel 1 set "MOTOR=node"
)
