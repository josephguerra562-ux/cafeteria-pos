# Crea el acceso directo "Cafeteria POS" en el Escritorio (compatible con Windows 7)
param([switch]$SiFalta)
$raiz = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Definition)
$escritorio = [Environment]::GetFolderPath('Desktop')
$ruta = Join-Path $escritorio ('Cafeter' + [char]0x00ED + 'a POS.lnk')
if ($SiFalta -and (Test-Path $ruta)) { exit 0 }
$sh = New-Object -ComObject WScript.Shell
$lnk = $sh.CreateShortcut($ruta)
$lnk.TargetPath = Join-Path $raiz 'iniciar.bat'
$lnk.WorkingDirectory = $raiz
$icono = Join-Path $raiz 'icono.ico'
if (Test-Path $icono) { $lnk.IconLocation = $icono + ',0' }
$lnk.Description = 'Abrir el punto de venta'
$lnk.WindowStyle = 1
$lnk.Save()
