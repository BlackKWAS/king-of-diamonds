"""生成女声 Check 的自然发音对照。

只统一响度，不改变音高、频段或动态，避免后期处理把 /tʃ/ 做得像 /dʒ/。
"""

import asyncio
import json
import subprocess
import sys
from pathlib import Path

import edge_tts


if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
RAW_ROOT = ROOT / ".tools" / "female-check-v2-raw"
OUTPUT_ROOT = ROOT / "artifacts" / "deep-voice-audition" / "female-check-v2"
FFMPEG = Path(r"C:\Program Files\File Converter\ffmpeg.exe")

VOICES = {
    "ava": "en-US-AvaNeural",
    "emma": "en-US-EmmaNeural",
    "jenny": "en-US-JennyNeural",
    "aria": "en-US-AriaNeural",
    "michelle": "en-US-MichelleNeural",
    "sonia": "en-GB-SoniaNeural",
    "libby": "en-GB-LibbyNeural",
}


def normalize(raw_path, output_path):
    subprocess.run([
        str(FFMPEG),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(raw_path),
        "-af",
        "loudnorm=I=-15:TP=-1.3:LRA=8,aresample=32000",
        "-ac",
        "1",
        "-ar",
        "32000",
        "-codec:a",
        "libmp3lame",
        "-b:a",
        "128k",
        str(output_path),
    ], check=True)


async def main():
    RAW_ROOT.mkdir(parents=True, exist_ok=True)
    OUTPUT_ROOT.mkdir(parents=True, exist_ok=True)
    manifest = {
        "kind": "female-check-natural-audition",
        "text": "Check.",
        "rate": "-4%",
        "pitch": "+0Hz",
        "processing": "loudnorm only",
        "voices": VOICES,
    }
    for name, voice in VOICES.items():
        raw_path = RAW_ROOT / f"{name}.mp3"
        output_path = OUTPUT_ROOT / f"{name}.mp3"
        communicator = edge_tts.Communicate(
            "Check.",
            voice,
            rate="-4%",
            pitch="+0Hz",
        )
        await communicator.save(str(raw_path))
        normalize(raw_path, output_path)
        print(f"DONE {name}: {voice}", flush=True)
    (OUTPUT_ROOT / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    asyncio.run(main())
