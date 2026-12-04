# 把完整加注金额句统一调音并编码为游戏使用的 MP3。

param(
  [string[]]$VoiceProfiles = @('andrew', 'brian')
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$rawRoot = Join-Path $root '.tools/edge-full-raise-amounts-raw'
$outputRoot = Join-Path $root 'assets/audio/voice/neural'
$ffmpeg = 'C:\Program Files\File Converter\ffmpeg.exe'

if (-not (Test-Path -LiteralPath $ffmpeg)) {
  throw "找不到 ffmpeg：$ffmpeg"
}

$filter = 'adelay=80:all=1,highpass=f=60,' +
  'equalizer=f=2500:width_type=o:width=1.2:g=1.5,' +
  'acompressor=threshold=-20dB:ratio=2.5:attack=2:release=70,' +
  'loudnorm=I=-15:TP=-1.3:LRA=8,aresample=32000'

foreach ($profile in $VoiceProfiles) {
  $rawDir = Join-Path $rawRoot $profile
  if (-not (Test-Path -LiteralPath $rawDir)) { continue }
  $outputDir = Join-Path $outputRoot $profile
  New-Item -ItemType Directory -Path $outputDir -Force | Out-Null
  Get-ChildItem -LiteralPath $rawDir -Filter 'raise-*.mp3' -File | ForEach-Object {
    $output = Join-Path $outputDir $_.Name
    & $ffmpeg -y -hide_banner -loglevel error -i $_.FullName `
      -af $filter -ac 1 -ar 32000 -codec:a libmp3lame -b:a 128k $output
  }
  Write-Host "Raise amount voice: $profile"
}
