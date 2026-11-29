# Crea el acceso directo "Cafetería POS" en el Escritorio
param([switch]$SiFalta)
$raiz = Split-Path -Parent $PSScriptRoot
$escritorio = [Environment]::GetFolderPath('Desktop')
$ruta = Join-Path $escritorio 'Cafetería POS.lnk'
if ($SiFalta -and (Test-Path $ruta)) { exit 0 }
$sh = New-Object -ComObject WScript.Shell
$lnk = $sh.CreateShortcut($ruta)
$lnk.TargetPath = Join-Path $raiz 'iniciar.bat'
$lnk.WorkingDirectory = $raiz
if (Test-Path (Join-Path $raiz 'icono.ico')) { $lnk.IconLocation = (Join-Path $raiz 'icono.ico') + ',0' }
$lnk.Description = 'Abrir el punto de venta'
$lnk.WindowStyle = 1
$lnk.Save()
