# 将 Kokoro 原始 WAV 转为游戏使用的 MP3。
# 保留每个单词完整起音，只裁掉首尾多余静音，并统一响度。

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$rawRoot = Join-Path $root '.tools/kokoro-voice-raw'
$outputRoot = Join-Path $root 'assets/audio/voice/kokoro'
$ffmpeg = 'C:\Program Files\File Converter\ffmpeg.exe'
$invariant = [System.Globalization.CultureInfo]::InvariantCulture

if (-not (Test-Path -LiteralPath $ffmpeg)) {
  throw "找不到 ffmpeg：$ffmpeg"
}

foreach ($profile in @('onyx', 'michael')) {
  $rawDir = Join-Path $rawRoot $profile
  $outputDir = Join-Path $outputRoot $profile
  New-Item -ItemType Directory -Path $outputDir -Force | Out-Null

  Get-ChildItem -LiteralPath $rawDir -Filter '*.wav' -File |
    Where-Object { $_.Name -notlike '*-strong-am_*' } |
    ForEach-Object {
      $lines = & $ffmpeg -hide_banner -nostats -i $_.FullName `
        -af 'silencedetect=noise=-40dB:d=0.04' -f null NUL 2>&1

      $silences = @()
      foreach ($line in $lines) {
        if ($line -match 'silence_start:\s*([0-9.]+)') {
          $silences += [pscustomobject]@{
            Start = [double]$Matches[1]
            End = $null
          }
        } elseif ($line -match 'silence_end:\s*([0-9.]+)' -and $silences.Count -gt 0) {
          $silences[-1].End = [double]$Matches[1]
        }
      }

      # 始终从 0 开始。Kokoro 原始文件本身留有短暂气息停顿，
      # 不再根据音量裁切，避免把轻声起音或辅音误判成静音。
      $start = 0.0

      $durationLine = $lines | Select-String 'Duration:\s*([0-9:.]+)' |
        Select-Object -First 1
      $duration = 0.0
      if ($durationLine -and $durationLine.Matches.Count -gt 0) {
        $duration = [TimeSpan]::Parse($durationLine.Matches[0].Groups[1].Value).TotalSeconds
      }

      $end = $duration
      if ($silences.Count -gt 0) {
        $last = $silences[-1]
        if ($null -ne $last.End -and $last.End -ge ($duration - 0.08)) {
          # 语音结束后保留约 120ms，让尾音自然收住。
          $end = [Math]::Min($duration, $last.Start + 0.12)
        }
      }

      $startText = $start.ToString('0.###', $invariant)
      $endText = $end.ToString('0.###', $invariant)
      $isAllIn = $_.BaseName -eq 'allin'
      # Michael 的首词偏年轻、偏薄；整体压低约一个半音并补充胸腔频段，
      # 让开头和后续低音保持同一种成熟质感。Onyx 保持原样。
      $profileTone = if ($profile -eq 'michael') {
        'rubberband=pitch=0.955:tempo=1.0,' +
        'equalizer=f=200:width_type=o:width=1.0:g=1.5,treble=g=-0.8,'
      } else {
        ''
      }
      $post = if ($isAllIn) {
        'adelay=80:all=1,highpass=f=55,equalizer=f=180:width_type=o:width=1.0:g=1.5,' +
        'equalizer=f=2500:width_type=o:width=1.2:g=2,' +
        'acompressor=threshold=-18dB:ratio=3.2:attack=2:release=70,' +
        'loudnorm=I=-13.5:TP=-1.0:LRA=6,aresample=32000'
      } else {
        'adelay=80:all=1,highpass=f=60,equalizer=f=2500:width_type=o:width=1.2:g=1.5,' +
        'acompressor=threshold=-20dB:ratio=2.5:attack=2:release=70,' +
        'loudnorm=I=-15:TP=-1.3:LRA=8,aresample=32000'
      }

      $filter = "atrim=start=$startText`:end=$endText,asetpts=PTS-STARTPTS,$profileTone$post"
      $output = Join-Path $outputDir ($_.BaseName + '.mp3')
      & $ffmpeg -y -hide_banner -loglevel error -i $_.FullName `
        -af $filter -ac 1 -ar 32000 -codec:a libmp3lame -b:a 128k $output
      Write-Host "Kokoro voice: $profile/$($_.BaseName).mp3"
    }
}
