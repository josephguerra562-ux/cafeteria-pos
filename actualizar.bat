@echo off
chcp 65001 >nul
title Actualizar Cafeteria POS
cd /d "%~dp0"
call "%~dp0herramientas\motor.bat"
if not defined MOTOR echo No se encontro el motor de la app. & pause & exit /b
"%MOTOR%" herramientas\actualizar.cjs & pause & exit /b
