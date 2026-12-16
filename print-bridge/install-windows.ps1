<#
.SYNOPSIS
    Pizza Hub OS — Installeur 1-Clic Print Bridge 80mm pour Windows
    Configure le démarrage automatique silencieux au lancement de Windows et démarre le pont local (port 9100).
#>
$ErrorActionPreference = 'Stop'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$BridgeJs = Join-Path $Here 'bridge.js'

Write-Host "=== Installation Pizza Hub Print Bridge 80mm (Windows) ===" -ForegroundColor Cyan

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Host "Node.js n'est pas installe. Telechargez Node.js LTS sur https://nodejs.org puis relancez ce script." -ForegroundColor Red
    exit 1
}

$printerIp = Read-Host "Adresse IP de votre imprimante thermique 80mm [defaut: 192.168.1.200]"
if ([string]::IsNullOrWhiteSpace($printerIp)) { $printerIp = "192.168.1.200" }

$startupDir = [Environment]::GetFolderPath('Startup')
$launcherVbs = Join-Path $startupDir 'PizzaHubPrintBridge.vbs'
$cmd = "cmd /c set PRINTER_IP=$printerIp && node `"$BridgeJs`""
$vbsContent = "Set WshShell = CreateObject(`"WScript.Shell`")`r`nWshShell.Run `"$cmd`", 0, False`r`n"
Set-Content -Path $launcherVbs -Value $vbsContent -Encoding ASCII

Start-Process -FilePath "wscript.exe" -ArgumentList "`"$launcherVbs`""
Start-Sleep -Seconds 2

try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:9100/health" -TimeoutSec 3
    Write-Host "OK : Print Bridge actif (v$($health.version)) -> $($health.default_printer)" -ForegroundColor Green
    Write-Host "Demarrage automatique configure dans : $launcherVbs" -ForegroundColor Green
} catch {
    Write-Host "Le pont demarre en arriere-plan. Verifiez http://127.0.0.1:9100/health dans quelques secondes." -ForegroundColor Yellow
}
