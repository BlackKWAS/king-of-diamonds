$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$release = Join-Path $root 'release/NightCardRoom'
$releaseExe = Join-Path $release 'NightCardRoom.exe'
if (-not (Test-Path -LiteralPath $releaseExe)) {
  throw 'Portable build not found. Run desktop/build-portable.ps1 first.'
}

$running = Get-Process NightCardRoom -ErrorAction SilentlyContinue
if ($running) {
  throw 'Night Card Room is running. Close it before installing an update.'
}

$programs = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs'
$installDir = Join-Path $programs 'NightCardRoom'
New-Item -ItemType Directory -Force $programs | Out-Null

if (-not (Test-Path -LiteralPath $installDir)) {
  Copy-Item -LiteralPath $release -Destination $installDir -Recurse
} else {
  $installRoot = [IO.Path]::GetFullPath($installDir).TrimEnd('\') + '\'
  $destApp = [IO.Path]::GetFullPath((Join-Path $installDir 'resources\app'))
  if (-not $destApp.StartsWith($installRoot, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Unsafe application path'
  }
  Remove-Item -LiteralPath $destApp -Recurse -Force
  Copy-Item -LiteralPath (Join-Path $release 'resources\app') `
    -Destination (Join-Path $installDir 'resources') -Recurse
  Copy-Item -LiteralPath $releaseExe `
    -Destination (Join-Path $installDir 'NightCardRoom.exe') -Force
}

$target = Join-Path $installDir 'NightCardRoom.exe'
$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutName = ([char]0x65B9) + ([char]0x5757) + 'K' + '.lnk'
$oldShortcutName = ([char]0x591C) + ([char]0x534A) + ([char]0x724C) +
  ([char]0x5BA4) + '.lnk'
$oldShortcutPath = Join-Path $desktop $oldShortcutName
if (Test-Path -LiteralPath $oldShortcutPath) {
  Remove-Item -LiteralPath $oldShortcutPath -Force
}
$shortcutPath = Join-Path $desktop $shortcutName
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $target
$shortcut.WorkingDirectory = $installDir
$shortcut.IconLocation = "$target,0"
$shortcut.Description = 'KING OF DIAMONDS - Ten Local Card Games'
$shortcut.Save()

Write-Host "Installed: $installDir" -ForegroundColor Green
Write-Host "Shortcut: $shortcutPath" -ForegroundColor Green
