# 将新增 Kokoro 牌桌声线归一化并编码为游戏使用的 MP3。
# 完整保留原始语音头尾，只做轻量响度处理，避免吞掉开头辅音。

param(
  [string[]]$VoiceProfiles = @('liam', 'ava')
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$rawRoot = Join-Path $root '.tools/kokoro-seat-voice-raw'
$outputRoot = Join-Path $root 'assets/audio/voice/neural'
$python = 'D:\AI\Kokoro-82M\.venv\Scripts\python.exe'

if (-not (Test-Path -LiteralPath $python)) {
  throw "找不到 Kokoro Python：$python"
}

& $python (Join-Path $PSScriptRoot 'encode_wav_to_mp3.py') `
  --input-dir $rawRoot `
  --output-dir $outputRoot `
  --profiles @VoiceProfiles `
  --bitrate 128
