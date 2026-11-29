# Descarga la última versión publicada en GitHub y reemplaza la app (no toca la carpeta "datos")
param([string]$Url = 'https://josephguerra562-ux.github.io/cafeteria-pos/actualizacion.zip')
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
$zip = Join-Path $env:TEMP 'cafeteria-actualizacion.zip'
$tmp = Join-Path $env:TEMP 'cafeteria-actualizacion'
try {
  Invoke-WebRequest -Uri $Url -OutFile $zip -UseBasicParsing
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  if (-not (Test-Path (Join-Path $tmp 'dist\index.html'))) { throw 'El archivo descargado no es una actualizacion valida' }
  # La app compilada se reemplaza completa; el resto de archivos se sobrescribe
  Remove-Item (Join-Path $raiz 'dist') -Recurse -Force -ErrorAction SilentlyContinue
  Copy-Item -Path (Join-Path $tmp '*') -Destination $raiz -Recurse -Force
  Write-Host '  Version nueva instalada.'
  exit 0
} catch {
  Write-Host ('  Error: ' + $_.Exception.Message)
  exit 1
} finally {
  Remove-Item $zip -Force -ErrorAction SilentlyContinue
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
