"""生成低沉男声 v7 对比试听包。

使用本地 Kokoro 生成同一组牌桌短句，再通过不同音高和频段处理
制作四种候选。输出只用于试听，不替换游戏正式声线。
"""

import argparse
import json
import os
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf


ROOT = Path(__file__).resolve().parent.parent
RAW_ROOT = ROOT / ".tools" / "deep-voice-v7-raw"
OUTPUT_ROOT = ROOT / "artifacts" / "deep-voice-audition" / "audio"
FFMPEG = Path(r"C:\Program Files\File Converter\ffmpeg.exe")

PHRASES = {
    "check": "Check.",
    "bet-200": "I'll bet two hundred.",
    "call": "I'll call.",
    "raise-200": "I'll raise it to two hundred.",
    "allin": "All in!",
    "fold": "I fold.",
}

SOURCES = {
    "onyx": {"voice": "am_onyx", "speed": 0.88},
    "michael": {"voice": "am_michael", "speed": 0.90},
}

# pitch 为 1.0 时保持原音高；0.955 约降低一个半音。
# 低频增加胸腔感，中高频保留台词语音清晰度。
STYLES = {
    "onyx-natural": {
        "source": "onyx",
        "pitch": 1.0,
        "low": 0.8,
        "body": 0.2,
        "presence": 1.3,
        "treble": -0.3,
    },
    "onyx-warm": {
        "source": "onyx",
        "pitch": 0.975,
        "low": 1.2,
        "body": 0.5,
        "presence": 1.1,
        "treble": -0.6,
    },
    "onyx-deep": {
        "source": "onyx",
        "pitch": 0.955,
        "low": 1.8,
        "body": 0.7,
        "presence": 1.0,
        "treble": -0.9,
    },
    "michael-mature": {
        "source": "michael",
        "pitch": 0.955,
        "low": 1.5,
        "body": 0.5,
        "presence": 1.2,
        "treble": -0.8,
    },
}


def parse_args():
    parser = argparse.ArgumentParser(description="生成低沉男声对比试听")
    parser.add_argument(
        "--force",
        action="store_true",
        help="覆盖已有 WAV 和 MP3；默认跳过非空文件",
    )
    return parser.parse_args()


def generate_raw(force):
    os.environ["HF_HOME"] = r"D:\AI\Kokoro-82M\hf-cache"
    os.environ["HF_HUB_OFFLINE"] = "1"

    from kokoro import KPipeline

    pipeline = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
    for source_name, settings in SOURCES.items():
        source_dir = RAW_ROOT / source_name
        source_dir.mkdir(parents=True, exist_ok=True)
        for phrase_name, text in PHRASES.items():
            output = source_dir / f"{phrase_name}.wav"
            if output.exists() and output.stat().st_size > 0 and not force:
                print(f"SKIP {source_name}/{output.name}", flush=True)
                continue
            chunks = [
                audio.numpy()
                for _, _, audio in pipeline(
                    text,
                    voice=settings["voice"],
                    speed=settings["speed"],
                )
            ]
            sf.write(output, np.concatenate(chunks), 24000)
            print(f"DONE {source_name}/{output.name}: {text}", flush=True)


def render_sample(source_file, output_file, style, is_allin):
    loudness = -13.5 if is_allin else -15.0
    compressor = (
        "acompressor=threshold=-18dB:ratio=3.2:attack=2:release=70"
        if is_allin
        else "acompressor=threshold=-20dB:ratio=2.8:attack=3:release=80"
    )
    presence = style["presence"] + (0.6 if is_allin else 0.0)
    filters = ",".join([
        "adelay=80:all=1",
        "asetpts=PTS-STARTPTS",
        f"rubberband=pitch={style['pitch']}:tempo=1.0",
        "highpass=f=55",
        f"equalizer=f=180:width_type=o:width=1.0:g={style['low']}",
        f"equalizer=f=420:width_type=o:width=1.1:g={style['body']}",
        f"equalizer=f=2800:width_type=o:width=1.2:g={presence}",
        f"treble=g={style['treble']}",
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
        str(source_file),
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
        str(output_file),
    ], check=True)
    print(f"RENDER {output_file.name}", flush=True)


def render_samples(force):
    OUTPUT_ROOT.mkdir(parents=True, exist_ok=True)
    manifest = {
        "kind": "deep-voice-audition",
        "version": 7,
        "phrases": PHRASES,
        "styles": STYLES,
        "files": [],
    }
    for phrase_name in PHRASES:
        for style_name, style in STYLES.items():
            source_file = RAW_ROOT / style["source"] / f"{phrase_name}.wav"
            output_file = OUTPUT_ROOT / f"{phrase_name}--{style_name}.mp3"
            if not source_file.exists():
                raise FileNotFoundError(source_file)
            if force or not output_file.exists() or output_file.stat().st_size == 0:
                render_sample(
                    source_file,
                    output_file,
                    style,
                    phrase_name == "allin",
                )
            manifest["files"].append({
                "phrase": phrase_name,
                "style": style_name,
                "file": output_file.name,
            })
    manifest_path = OUTPUT_ROOT / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Manifest: {manifest_path}", flush=True)


def main():
    args = parse_args()
    if not FFMPEG.exists():
        raise SystemExit(f"找不到 ffmpeg：{FFMPEG}")
    generate_raw(args.force)
    render_samples(args.force)


if __name__ == "__main__":
    main()
