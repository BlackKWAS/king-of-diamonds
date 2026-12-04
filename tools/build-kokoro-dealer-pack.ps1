# 将荷官牌型播报原始 WAV 转为游戏使用的 MP3。

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$rawDir = Join-Path $root '.tools/kokoro-dealer-raw'
$outputDir = Join-Path $root 'assets/audio/voice/dealer'
$ffmpeg = 'C:\Program Files\File Converter\ffmpeg.exe'

if (-not (Test-Path -LiteralPath $ffmpeg)) {
  throw "找不到 ffmpeg：$ffmpeg"
}
New-Item -ItemType Directory -Path $outputDir -Force | Out-Null

$filter = 'adelay=80:all=1,highpass=f=60,' +
  'equalizer=f=2500:width_type=o:width=1.2:g=1.5,' +
  'acompressor=threshold=-20dB:ratio=2.5:attack=2:release=70,' +
  'loudnorm=I=-15:TP=-1.3:LRA=8,aresample=32000'

Get-ChildItem -LiteralPath $rawDir -Filter '*.wav' -File | ForEach-Object {
  $output = Join-Path $outputDir ($_.BaseName + '.mp3')
  & $ffmpeg -y -hide_banner -loglevel error -i $_.FullName `
    -af $filter -ac 1 -ar 32000 -codec:a libmp3lame -b:a 128k $output
  Write-Host "Dealer hand voice: $($_.BaseName).mp3"
}
