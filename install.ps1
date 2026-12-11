# Installs the reef command on Windows from a GitHub release of Reef.
#
#   irm https://github.com/BIGduzy/Reef/releases/latest/download/install.ps1 | iex
#
# REEF_VERSION picks a release such as v0.1.0 instead of the latest one, and REEF_INSTALL_DIR the
# folder reef goes in instead of %LOCALAPPDATA%\Programs\reef. REEF_DOWNLOAD_URL replaces the
# address of the release files, for a mirror.
$ErrorActionPreference = 'Stop'

$Repo = 'BIGduzy/Reef'
$Asset = 'reef-windows-x64.exe'
$InstallDir = if ($env:REEF_INSTALL_DIR) { $env:REEF_INSTALL_DIR } else { Join-Path $env:LOCALAPPDATA 'Programs\reef' }

if ($env:REEF_DOWNLOAD_URL) {
  $Base = $env:REEF_DOWNLOAD_URL
} elseif ($env:REEF_VERSION) {
  $Base = "https://github.com/$Repo/releases/download/$($env:REEF_VERSION)"
} else {
  $Base = "https://github.com/$Repo/releases/latest/download"
}

$Tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("reef-" + [System.Guid]::NewGuid())
New-Item -ItemType Directory -Path $Tmp | Out-Null
try {
  Write-Host "Downloading $Asset"
  $Exe = Join-Path $Tmp 'reef.exe'
  $Sums = Join-Path $Tmp 'checksums.txt'
  Invoke-WebRequest -UseBasicParsing -Uri "$Base/$Asset" -OutFile $Exe
  Invoke-WebRequest -UseBasicParsing -Uri "$Base/checksums.txt" -OutFile $Sums

  $Expected = Get-Content $Sums |
    ForEach-Object { $Parts = $_ -split '\s+'; if ($Parts[1] -eq $Asset -or $Parts[1] -eq "*$Asset") { $Parts[0] } } |
    Select-Object -First 1
  if (-not $Expected) { throw "checksums.txt has no checksum for $Asset." }
  $Actual = (Get-FileHash -Algorithm SHA256 $Exe).Hash
  if ($Actual.ToLower() -ne $Expected.ToLower()) {
    throw "The download of $Asset is damaged, its checksum doesn't match."
  }

  New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
  Copy-Item -Force $Exe (Join-Path $InstallDir 'reef.exe')
  Write-Host "Installed reef in $InstallDir"

  $UserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not (($UserPath -split ';') -contains $InstallDir)) {
    [Environment]::SetEnvironmentVariable('Path', (@($UserPath, $InstallDir) -join ';').Trim(';'), 'User')
    Write-Host "Added $InstallDir to your PATH. Open a new terminal to use reef."
  } else {
    Write-Host "Run reef in a folder with Mermaid diagrams to open them."
  }
} finally {
  Remove-Item -Recurse -Force $Tmp
}
