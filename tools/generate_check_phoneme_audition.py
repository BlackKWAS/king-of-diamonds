"""生成 Check 的四种音素写法对比。

目标是把英语 /tʃɛk/ 的起始塞擦音做清楚，避免低沉化后听成 /dʒæk/。
所有候选使用同一 Onyx 声线和同一后期处理，只改变音素写法。
"""

import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf


ROOT = Path(__file__).resolve().parent.parent
RAW_ROOT = ROOT / ".tools" / "kokoro-check-v8-raw"
OUTPUT_ROOT = ROOT / "artifacts" / "deep-voice-audition" / "phoneme-check"
FFMPEG = Path(r"C:\Program Files\File Converter\ffmpeg.exe")

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

# ʧ 是 Kokoro 使用的单音素；tʃ 则强制拆出清齿龈塞音和清龈后擦音。
PHONEME_CANDIDATES = {
    "standard": {
        "phonemes": "ʧˈɛk.",
        "ipa": "/tʃɛk/",
        "description": "Kokoro 标准单音素，保留原始声学写法。",
    },
    "split": {
        "phonemes": "tʃˈɛk.",
        "ipa": "/tʃɛk/",
        "description": "拆成 t + ʃ，强化清辅音起音。",
    },
    "aspirated": {
        "phonemes": "ʧʰˈɛk.",
        "ipa": "/tʃʰɛk/",
        "description": "在标准塞擦音后加入送气，减少浊化成 J 的可能。",
    },
    "split-aspirated": {
        "phonemes": "tʃʰˈɛk.",
        "ipa": "/tʃʰɛk/",
        "description": "同时拆音并加入送气，起音最明确。",
    },
}


def render_mp3(source, output):
    filters = ",".join([
        "adelay=80:all=1",
        "asetpts=PTS-STARTPTS",
        # 保留共振峰可以避免降调后元音和辅音一起发闷。
        "rubberband=pitch=0.985:tempo=1.0:formant=preserved",
        "highpass=f=70",
        "equalizer=f=180:width_type=o:width=1.0:g=1.0",
        "equalizer=f=420:width_type=o:width=1.1:g=0.7",
        "equalizer=f=3200:width_type=o:width=1.1:g=2.2",
        "treble=g=-0.3",
        "acompressor=threshold=-20dB:ratio=2.8:attack=2:release=70",
        "loudnorm=I=-15:TP=-1.3:LRA=8",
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


def main():
    if not FFMPEG.exists():
        raise SystemExit(f"找不到 ffmpeg：{FFMPEG}")

    os.environ["HF_HOME"] = r"D:\AI\Kokoro-82M\hf-cache"
    os.environ["HF_HUB_OFFLINE"] = "1"

    from kokoro import KPipeline

    RAW_ROOT.mkdir(parents=True, exist_ok=True)
    OUTPUT_ROOT.mkdir(parents=True, exist_ok=True)
    pipeline = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")

    manifest = {
        "kind": "check-phoneme-audition",
        "voice": "am_onyx",
        "speed": 0.88,
        "processing": {
            "pitch": 0.985,
            "formant": "preserved",
            "stress": "primary",
        },
        "candidates": {},
    }

    for name, candidate in PHONEME_CANDIDATES.items():
        raw_path = RAW_ROOT / f"{name}.wav"
        output_path = OUTPUT_ROOT / f"{name}.mp3"
        chunks = [
            audio.numpy()
            for _, _, audio in pipeline.generate_from_tokens(
                candidate["phonemes"],
                voice="am_onyx",
                speed=0.88,
            )
        ]
        sf.write(raw_path, np.concatenate(chunks), 24000)
        render_mp3(raw_path, output_path)
        manifest["candidates"][name] = {
            **candidate,
            "file": output_path.name,
        }
        print(f"DONE {name}: {candidate['phonemes']}", flush=True)

    manifest_path = OUTPUT_ROOT / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Manifest: {manifest_path}", flush=True)


if __name__ == "__main__":
    main()
