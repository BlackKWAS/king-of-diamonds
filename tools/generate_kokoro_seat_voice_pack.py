"""使用本地 Kokoro 生成新增牌桌声线。

当前新增两套声线：
- Liam：年轻自然的美式男声。
- Ava：清晰、温暖的美式女声。
- Onyx：低沉、偏磁性的成熟美式男声。

脚本先输出 WAV，再由 build-kokoro-seat-voice-pack.ps1 统一裁尾、调音并转 MP3。
生成过程完全离线，游戏运行时也只读取本地 MP3。
"""

import argparse
import os
from pathlib import Path

import numpy as np
import soundfile as sf


VOICES = {
    "liam": {"voice": "am_liam", "speed": 0.92},
    "ava": {"voice": "af_heart", "speed": 0.92},
    "onyx": {"voice": "am_onyx", "speed": 0.88},
}

ACTIONS = {
    "check": "Check.",
    "bet": "I'll bet.",
    "call": "I'll call.",
    "raise": "I'll raise.",
    "allin": "I'm all in!",
    "fold": "I fold.",
}

ACTION_VARIANTS = {
    "check": {
        2: "I'll check.",
        3: "No bet.",
    },
    "bet": {
        2: "I'll open.",
    },
    "call": {
        2: "I'm in.",
        3: "Call.",
    },
    "raise": {
        2: "I'm raising.",
        3: "Raise.",
    },
    "allin": {
        2: "All in!",
    },
    "fold": {
        2: "I'm out.",
        3: "Not this time.",
    },
}

AMOUNTS = {
    20: "twenty",
    40: "forty",
    50: "fifty",
    60: "sixty",
    80: "eighty",
    95: "ninety-five",
    100: "one hundred",
    120: "one hundred twenty",
    150: "one hundred fifty",
    200: "two hundred",
    250: "two hundred fifty",
    300: "three hundred",
    400: "four hundred",
    500: "five hundred",
    750: "seven hundred fifty",
    1000: "one thousand",
    1500: "one thousand five hundred",
    2000: "two thousand",
}

OVERRIDES = {
    "liam": {"allin": "All in!"},
    "ava": {"allin": "All in!"},
    "onyx": {"allin": "All in!"},
}


def voice_jobs():
    jobs = dict(ACTIONS)
    for action, variants in ACTION_VARIANTS.items():
        for index, text in variants.items():
            jobs[f"{action}-{index}"] = text
    for amount, words in AMOUNTS.items():
        jobs[f"bet-{amount}"] = f"I'll bet {words}."
        jobs[f"bet-{amount}-2"] = f"Bet {words}."
        jobs[f"raise-{amount}"] = f"I'll raise it to {words}."
        jobs[f"raise-{amount}-2"] = f"Raise to {words}."
        jobs[f"raise-{amount}-3"] = f"Make it {words}."
    return jobs


def parse_args():
    parser = argparse.ArgumentParser(description="生成新增 Kokoro 牌桌声线")
    parser.add_argument(
        "--profiles",
        nargs="+",
        choices=sorted(VOICES),
        default=sorted(VOICES),
        help="只生成指定声线",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="覆盖已有 WAV；默认跳过非空文件以便断点续跑",
    )
    parser.add_argument(
        "--names",
        nargs="+",
        help="只生成指定素材名，例如 check raise-200 allin",
    )
    parser.add_argument(
        "--online",
        action="store_true",
        help="允许首次下载缺失的声线包；全部缓存后仍可离线生成",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    os.environ["HF_HOME"] = r"D:\AI\Kokoro-82M\hf-cache"
    if args.online:
        os.environ.pop("HF_HUB_OFFLINE", None)
        os.environ["HF_ENDPOINT"] = "https://hf-mirror.com"
    else:
        os.environ["HF_HUB_OFFLINE"] = "1"
        os.environ.pop("HF_ENDPOINT", None)

    # Hugging Face 缓存模式需在导入模型库前设置。
    from kokoro import KPipeline

    root = Path(__file__).resolve().parent.parent
    output_root = root / ".tools" / "kokoro-seat-voice-raw"
    pipeline = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
    jobs = voice_jobs()
    if args.names:
        missing = [name for name in args.names if name not in jobs]
        if missing:
            raise SystemExit("未知素材名：" + ", ".join(missing))
        jobs = {name: jobs[name] for name in args.names}

    for profile in args.profiles:
        settings = VOICES[profile]
        voice_dir = output_root / profile
        voice_dir.mkdir(parents=True, exist_ok=True)
        for name, text in jobs.items():
            text = OVERRIDES.get(profile, {}).get(name, text)
            output = voice_dir / f"{name}.wav"
            if output.exists() and output.stat().st_size > 0 and not args.force:
                print(f"SKIP {profile}/{name}", flush=True)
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
            print(f"DONE {profile}/{name}: {text}", flush=True)


if __name__ == "__main__":
    main()
