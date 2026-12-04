# 去掉金额片段首尾多余静音并统一响度，方便在游戏中无缝拼接。

param(
  [string[]]$VoiceProfiles = @('andrew', 'brian')
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$rawRoot = Join-Path $root '.tools/edge-amount-fragments-raw'
$outputRoot = Join-Path $root 'assets/audio/voice/neural'
$ffmpeg = 'C:\Program Files\File Converter\ffmpeg.exe'

if (-not (Test-Path -LiteralPath $ffmpeg)) {
  throw "找不到 ffmpeg：$ffmpeg"
}

$filter = 'silenceremove=start_periods=1:start_duration=0.03:start_threshold=-48dB,' +
  'areverse,silenceremove=start_periods=1:start_duration=0.06:start_threshold=-48dB,areverse,' +
  'adelay=35:all=1,highpass=f=70,' +
  'equalizer=f=2500:width_type=o:width=1.2:g=1.2,' +
  'acompressor=threshold=-20dB:ratio=2.5:attack=2:release=70,' +
  'loudnorm=I=-15:TP=-1.3:LRA=8,aresample=32000'

foreach ($profile in $VoiceProfiles) {
  $rawDir = Join-Path $rawRoot $profile
  $outputDir = Join-Path $outputRoot $profile
  New-Item -ItemType Directory -Path $outputDir -Force | Out-Null

  Get-ChildItem -LiteralPath $rawDir -Filter 'amount-*.mp3' -File | ForEach-Object {
    $output = Join-Path $outputDir ($_.BaseName + '.mp3')
    & $ffmpeg -y -hide_banner -loglevel error -i $_.FullName `
      -af $filter -ac 1 -ar 32000 -codec:a libmp3lame -b:a 128k $output
    Write-Host "Amount fragment: $profile/$($_.BaseName).mp3"
  }
}
