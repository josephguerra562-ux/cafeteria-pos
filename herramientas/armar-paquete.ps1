# Arma el paquete para la computadora del local: no necesita instalar nada.
# Uso: powershell -ExecutionPolicy Bypass -File herramientas\armar-paquete.ps1
param([string]$Destino = [Environment]::GetFolderPath('Desktop'))
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

cmd /c "npm run build" | Out-Host
if ($LASTEXITCODE -ne 0) { throw 'No se pudo compilar la app' }

$nodeExe = (Get-Command node).Source
$version = (& $nodeExe -v)
$tmp = Join-Path $env:TEMP 'cafeteria-paquete'
if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
$p = Join-Path $tmp 'CafeteriaPOS'
New-Item -ItemType Directory -Force (Join-Path $p 'node') | Out-Null
New-Item -ItemType Directory -Force (Join-Path $p 'herramientas') | Out-Null

Copy-Item (Join-Path $raiz 'dist') $p -Recurse
Copy-Item (Join-Path $raiz 'servidor') $p -Recurse
Copy-Item (Join-Path $raiz 'iniciar.bat'), (Join-Path $raiz 'actualizar.bat') $p
Copy-Item (Join-Path $raiz 'herramientas\acceso-directo.ps1'), (Join-Path $raiz 'herramientas\actualizar.ps1') (Join-Path $p 'herramientas')
Copy-Item (Join-Path $raiz 'herramientas\LEEME-PRIMERO.txt') $p
if (Test-Path (Join-Path $raiz 'icono.ico')) { Copy-Item (Join-Path $raiz 'icono.ico') $p }
Copy-Item $nodeExe (Join-Path $p 'node\node.exe')
Set-Content -Path (Join-Path $p 'node\ACERCA.txt') -Encoding UTF8 -Value "Node.js $version (https://nodejs.org) - licencia MIT. Es el motor que hace funcionar la caja principal."

$zip = Join-Path $Destino 'CafeteriaPOS-para-el-local.zip'
if (Test-Path $zip) { Remove-Item $zip -Force }
# tar de Windows crea un ZIP estandar (Compress-Archive usa barras invertidas que otros programas no leen bien)
tar.exe -a -c -f $zip -C $tmp CafeteriaPOS
if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear el ZIP' }
Remove-Item $tmp -Recurse -Force
$mb = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Write-Host "Paquete listo: $zip ($mb MB, Node $version)"
