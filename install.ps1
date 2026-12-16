# Installs the reef command on Windows from the release zip this script came in. It installs the
# reef program next to this script and downloads nothing.
#
#   powershell -ExecutionPolicy Bypass -File install.ps1
#
# REEF_INSTALL_DIR picks the folder reef goes in instead of %LOCALAPPDATA%\Programs\reef.
$ErrorActionPreference = 'Stop'

$Program = Join-Path $PSScriptRoot 'reef.exe'
$InstallDir = if ($env:REEF_INSTALL_DIR) { $env:REEF_INSTALL_DIR } else { Join-Path $env:LOCALAPPDATA 'Programs\reef' }

if (-not (Test-Path $Program)) {
  throw 'There is no reef.exe next to this script. Unzip the whole release first.'
}

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
$Installed = Join-Path $InstallDir 'reef.exe'
Copy-Item -Force $Program $Installed
# Windows marks files unzipped from a download as coming from the internet, and then asks before
# each start of the program.
Unblock-File $Installed
Write-Host "Installed reef $(& $Installed --version) in $InstallDir"

$UserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
if (-not (($UserPath -split ';') -contains $InstallDir)) {
  [Environment]::SetEnvironmentVariable('Path', (@($UserPath, $InstallDir) -join ';').Trim(';'), 'User')
  Write-Host "Added $InstallDir to your PATH. Open a new terminal to use reef."
} else {
  Write-Host "Run reef in a folder with Mermaid diagrams to open them."
}
