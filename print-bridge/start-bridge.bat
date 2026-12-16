@echo off
title Pizza Hub OS - Pont d'Impression 80mm (ESC/POS)
cd /d "%~dp0"
if "%PRINTER_IP%"=="" set PRINTER_IP=192.168.1.200
if "%PRINTER_PORT%"=="" set PRINTER_PORT=9100
if "%BRIDGE_PORT%"=="" set BRIDGE_PORT=9100
echo Demarrage du Pont d'Impression Pizza Hub OS...
echo Imprimante cible : %PRINTER_IP%:%PRINTER_PORT%
node bridge.js
pause
