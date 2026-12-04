param(
  [string]$ElectronVersion = '45.0.0'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$appVersion = (Get-Content -LiteralPath (Join-Path $root 'VERSION') -Raw).Trim()
$windowsVersion = $appVersion + '.0'
$cache = Join-Path $root 'desktop/.cache'
$releaseRoot = Join-Path $root 'release'
$releaseDir = Join-Path $releaseRoot 'NightCardRoom'
$portableExtras = [string](Join-Path $root 'desktop/portable-extras')
$electronZip = Join-Path $cache "electron-v$ElectronVersion-win32-x64.zip"
$rcedit = Join-Path $cache 'rcedit-x64.exe'

New-Item -ItemType Directory -Force $cache | Out-Null

if (-not (Test-Path -LiteralPath $electronZip)) {
  $electronUrl = "https://github.com/electron/electron/releases/download/v$ElectronVersion/electron-v$ElectronVersion-win32-x64.zip"
  Write-Host "Downloading Electron $ElectronVersion..." -ForegroundColor Cyan
  & curl.exe -fL --max-time 600 $electronUrl -o $electronZip
  if ($LASTEXITCODE -ne 0) { throw 'Electron download failed' }
}

if (-not (Test-Path -LiteralPath $rcedit)) {
  Write-Host 'Downloading rcedit...' -ForegroundColor Cyan
  & curl.exe -fL --max-time 120 'https://github.com/electron/rcedit/releases/download/v2.0.0/rcedit-x64.exe' -o $rcedit
  if ($LASTEXITCODE -ne 0) { throw 'rcedit download failed' }
}

$resolvedRoot = [IO.Path]::GetFullPath($root).TrimEnd('\') + '\'
$resolvedRelease = [IO.Path]::GetFullPath($releaseDir)
if (-not $resolvedRelease.StartsWith($resolvedRoot, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'Release path escaped the workspace'
}

if (Test-Path -LiteralPath $releaseDir) {
  Write-Host 'Removing previous portable build...' -ForegroundColor Yellow
  Remove-Item -LiteralPath $releaseDir -Recurse -Force
}
New-Item -ItemType Directory -Force $releaseDir | Out-Null

Write-Host 'Extracting Electron...' -ForegroundColor Cyan
Expand-Archive -LiteralPath $electronZip -DestinationPath $releaseDir

$resources = Join-Path $releaseDir 'resources'
$defaultApp = Join-Path $resources 'default_app.asar'
if (Test-Path -LiteralPath $defaultApp) {
  Remove-Item -LiteralPath $defaultApp -Force
}

$appResources = Join-Path $resources 'app'
New-Item -ItemType Directory -Force $appResources | Out-Null
Copy-Item -LiteralPath (Join-Path $root 'desktop/main.js') -Destination $appResources
Copy-Item -LiteralPath (Join-Path $root 'desktop/preload.js') -Destination $appResources
Copy-Item -LiteralPath (Join-Path $root 'desktop/package.json') -Destination $appResources
Copy-Item -LiteralPath (Join-Path $root 'desktop/app-icon.png') -Destination $appResources
Copy-Item -LiteralPath (Join-Path $root 'desktop/README.txt') -Destination $appResources
Copy-Item -LiteralPath (Join-Path $root 'game') -Destination $appResources -Recurse
Copy-Item -LiteralPath (Join-Path $root 'assets') -Destination $appResources -Recurse

$electronExe = Join-Path $releaseDir 'electron.exe'
$appExe = Join-Path $releaseDir 'NightCardRoom.exe'
Move-Item -LiteralPath $electronExe -Destination $appExe

# 便携包附带的启动脚本和试玩说明，重新构建时自动保留。
if (Test-Path -LiteralPath $portableExtras) {
  Copy-Item -Path (Join-Path $portableExtras '*') -Destination $releaseDir -Force
}

Write-Host 'Writing Windows icon and metadata...' -ForegroundColor Cyan
& $rcedit $appExe `
  --set-icon (Join-Path $root 'desktop/app-icon.ico') `
  --set-file-version $windowsVersion `
  --set-product-version $windowsVersion `
  --set-version-string 'ProductName' 'KING OF DIAMONDS' `
  --set-version-string 'FileDescription' 'KING OF DIAMONDS - Ten Local Card Games' `
  --set-version-string 'CompanyName' 'Private Card Room'
if ($LASTEXITCODE -ne 0) { throw 'rcedit failed' }

# rcedit 会先返回，后台仍在改写 Electron 主程序；等待文件完整落盘后再打包。
$deadline = [DateTime]::UtcNow.AddSeconds(60)
do {
  Start-Sleep -Milliseconds 250
  $appFile = Get-Item -LiteralPath $appExe
  $ready = $appFile.Length -ge 100MB -and
    $appFile.VersionInfo.FileVersion -eq $windowsVersion
} while (-not $ready -and [DateTime]::UtcNow -lt $deadline)
if (-not $ready) {
  throw "Packaged executable did not finalize: $($appFile.Length) bytes, " +
    "version $($appFile.VersionInfo.FileVersion)"
}

$archive = Join-Path $releaseRoot ("NightCardRoom-v{0}-Windows-x64.zip" -f $appVersion)
if (Test-Path -LiteralPath $archive) {
  Remove-Item -LiteralPath $archive -Force
}
Compress-Archive -Path (Join-Path $releaseDir '*') -DestinationPath $archive -CompressionLevel Optimal

$sizeMb = [math]::Round(((Get-ChildItem -LiteralPath $releaseDir -Recurse -File |
  Measure-Object Length -Sum).Sum / 1MB), 1)
Write-Host "Portable build ready: $releaseDir ($sizeMb MB)" -ForegroundColor Green
Write-Host "Archive: $archive" -ForegroundColor Green
