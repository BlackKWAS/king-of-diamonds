$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$releaseRoot = Join-Path $root 'release'
$webRoot = Join-Path $releaseRoot 'NightCardRoom-Web'
$archive = Join-Path $releaseRoot 'NightCardRoom-Web.zip'

$resolvedRoot = [IO.Path]::GetFullPath($root).TrimEnd('\') + '\'
$resolvedWeb = [IO.Path]::GetFullPath($webRoot)
if (-not $resolvedWeb.StartsWith($resolvedRoot, [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Web release path escaped the workspace'
}

if (Test-Path -LiteralPath $webRoot) {
    Remove-Item -LiteralPath $webRoot -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $webRoot | Out-Null

Copy-Item -LiteralPath (Join-Path $root 'game') -Destination $webRoot -Recurse
Copy-Item -LiteralPath (Join-Path $root 'assets') -Destination $webRoot -Recurse

$entry = @'
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta http-equiv="refresh" content="0; url=game/index.html">
  <title>方块K · KING OF DIAMONDS</title>
</head>
<body style="background:#101512;color:#F2E7C9;font-family:sans-serif;padding:40px">
  <p>正在打开方块K...</p>
  <p><a style="color:#D4AF37" href="game/index.html">如果没有自动跳转，请点击这里</a></p>
</body>
</html>
'@
[IO.File]::WriteAllText(
    (Join-Path $webRoot 'START-HERE.html'),
    $entry,
    [Text.UTF8Encoding]::new($false)
)

$readme = @'
KING OF DIAMONDS / 方块K - Web Edition

1. Extract the whole ZIP.
2. Open START-HERE.html in Chrome or Safari.
3. Keep the game and assets folders next to each other.
4. No internet or account is required.

Recommended browser on macOS: Google Chrome.
If Safari blocks local audio or storage, use Chrome.
'@
[IO.File]::WriteAllText(
    (Join-Path $webRoot 'README-Mac.txt'),
    $readme,
    [Text.UTF8Encoding]::new($false)
)

if (Test-Path -LiteralPath $archive) {
    Remove-Item -LiteralPath $archive -Force
}
Compress-Archive -Path (Join-Path $webRoot '*') -DestinationPath $archive -CompressionLevel Optimal
$size = (Get-Item -LiteralPath $archive).Length
Write-Host ("Web package ready: {0} ({1:N1} MB)" -f $archive, ($size / 1MB))
