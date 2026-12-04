"""生成 Edge 成熟男声 v8 对比试听。

Onyx 对 Check 的起音不稳定，因此改用会按文本正常读 /tʃɛk/ 的
Edge 男声，再通过音高、低频和响度处理得到低沉质感。
"""

import asyncio
import json
import subprocess
from pathlib import Path

import edge_tts


ROOT = Path(__file__).resolve().parent.parent
RAW_ROOT = ROOT / ".tools" / "edge-deep-v8-raw"
OUTPUT_ROOT = ROOT / "artifacts" / "deep-voice-audition" / "edge-deep-v8"
FFMPEG = Path(r"C:\Program Files\File Converter\ffmpeg.exe")

PHRASES = {
    "check": "Check.",
    "bet-200": "I'll bet two hundred.",
    "call": "I'll call.",
    "raise-200": "I'll raise it to two hundred.",
    "allin": "All in!",
    "fold": "I fold.",
}

VOICES = {
    "christopher-low": {
        "voice": "en-US-ChristopherNeural",
        "pitch": "-10Hz",
        "description": "美式成熟男声，最接近低沉荷官质感。",
    },
    "guy-low": {
        "voice": "en-US-GuyNeural",
        "pitch": "-16Hz",
        "description": "美式男声，降低音高后更厚实，咬字偏直接。",
    },
    "ryan-low": {
        "voice": "en-GB-RyanNeural",
        "pitch": "-12Hz",
        "description": "英式成熟男声，颗粒感更强，但口音与前两者不同。",
    },
}


def render_mp3(source, output, is_allin):
    loudness = -13.5 if is_allin else -15.0
    compressor = (
        "acompressor=threshold=-18dB:ratio=3.2:attack=2:release=70"
        if is_allin
        else "acompressor=threshold=-20dB:ratio=2.8:attack=3:release=80"
    )
    filters = ",".join([
        "highpass=f=55",
        "equalizer=f=180:width_type=o:width=1.0:g=1.4",
        "equalizer=f=420:width_type=o:width=1.1:g=0.4",
        "equalizer=f=3000:width_type=o:width=1.2:g=1.6",
        "treble=g=-0.4",
        compressor,
        f"loudnorm=I={loudness}:TP=-1.3:LRA=8",
        "aresample=32000",
    ])
    subprocess.run([
        str(FFMPEG),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(source),
        "-af",
        filters,
        "-ac",
        "1",
        "-ar",
        "32000",
        "-codec:a",
        "libmp3lame",
        "-b:a",
        "128k",
        str(output),
    ], check=True)


async def main():
    if not FFMPEG.exists():
        raise SystemExit(f"找不到 ffmpeg：{FFMPEG}")

    RAW_ROOT.mkdir(parents=True, exist_ok=True)
    OUTPUT_ROOT.mkdir(parents=True, exist_ok=True)
    manifest = {
        "kind": "edge-deep-voice-audition",
        "version": 8,
        "phrases": PHRASES,
        "voices": VOICES,
        "files": [],
    }

    for voice_name, settings in VOICES.items():
        raw_dir = RAW_ROOT / voice_name
        output_dir = OUTPUT_ROOT / voice_name
        raw_dir.mkdir(parents=True, exist_ok=True)
        output_dir.mkdir(parents=True, exist_ok=True)
        for phrase_name, text in PHRASES.items():
            raw_path = raw_dir / f"{phrase_name}.mp3"
            output_path = output_dir / f"{phrase_name}.mp3"
            communicator = edge_tts.Communicate(
                text,
                settings["voice"],
                rate="-4%",
                pitch=settings["pitch"],
            )
            await communicator.save(str(raw_path))
            render_mp3(raw_path, output_path, phrase_name == "allin")
            manifest["files"].append({
                "voice": voice_name,
                "phrase": phrase_name,
                "file": f"{voice_name}/{phrase_name}.mp3",
            })
            print(f"DONE {voice_name}/{phrase_name}: {text}", flush=True)

    manifest_path = OUTPUT_ROOT / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Manifest: {manifest_path}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
