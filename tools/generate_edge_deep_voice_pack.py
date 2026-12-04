"""生成三套成熟的低频男声正式语音包。

三套声线都使用 Edge 神经语音直接朗读文本，避免 Onyx 把 Check 读浊。
金额只生成游戏允许的 10 的倍数，保持完整加注句与随机口语变体。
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
RAW_ROOT = ROOT / ".tools" / "edge-deep-v8-pack-raw"
OUTPUT_ROOT = ROOT / "assets" / "audio" / "voice" / "neural"
FFMPEG = Path(r"C:\Program Files\File Converter\ffmpeg.exe")

VOICES = {
    "christopher": {
        "voice": "en-US-ChristopherNeural",
        "pitch": "-10Hz",
    },
    "guy": {
        "voice": "en-US-GuyNeural",
        "pitch": "-16Hz",
    },
    "ryan": {
        "voice": "en-GB-RyanNeural",
        "pitch": "-12Hz",
    },
}

BASE_ACTIONS = {
    "check": "Check.",
    "bet": "I'll bet.",
    "call": "I'll call.",
    "raise": "I'll raise.",
    "allin": "I'm all in!",
    "fold": "I fold.",
}

ACTION_VARIANTS = {
    "check-2": "I'll check.",
    "check-3": "No bet.",
    "bet-2": "I'll open.",
    "call-2": "I'm in.",
    "call-3": "Call.",
    "raise-2": "I'm raising.",
    "raise-3": "Raise.",
    "allin-2": "All in!",
    "fold-2": "I'm out.",
    "fold-3": "Not this time.",
}

AMOUNTS = {
    20: "twenty",
    40: "forty",
    50: "fifty",
    60: "sixty",
    80: "eighty",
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

TENS = {
    2: "twenty",
    3: "thirty",
    4: "forty",
    5: "fifty",
    6: "sixty",
    7: "seventy",
    8: "eighty",
    9: "ninety",
}

HUNDREDS = {
    1: "one hundred",
    2: "two hundred",
    3: "three hundred",
    4: "four hundred",
    5: "five hundred",
    6: "six hundred",
    7: "seven hundred",
    8: "eight hundred",
    9: "nine hundred",
}


def below_hundred(value):
    return "ten" if value == 10 else TENS[value // 10]


def amount_words(value):
    """把 10–2000 的整十金额转换成英文读法。"""
    if value in AMOUNTS:
        return AMOUNTS[value]
    if value < 100:
        return below_hundred(value)
    if value < 1000:
        hundreds, remainder = divmod(value, 100)
        parts = [HUNDREDS[hundreds]]
        if remainder:
            parts.append(below_hundred(remainder))
        return " ".join(parts)
    thousands, remainder = divmod(value, 1000)
    parts = ["one thousand" if thousands == 1 else "two thousand"]
    if remainder:
        parts.append(amount_words(remainder))
    return " ".join(parts)


def voice_jobs():
    jobs = dict(BASE_ACTIONS)
    jobs.update(ACTION_VARIANTS)
    for amount, words in AMOUNTS.items():
        jobs[f"bet-{amount}"] = f"I'll bet {words}."
        jobs[f"bet-{amount}-2"] = f"Bet {words}."
        jobs[f"raise-{amount}"] = f"I'll raise it to {words}."
        jobs[f"raise-{amount}-2"] = f"Raise to {words}."
        jobs[f"raise-{amount}-3"] = f"Make it {words}."
    # 当前规则只允许 10 的倍数；覆盖全部合法加注金额。
    for amount in range(10, 2001, 10):
        jobs.setdefault(f"raise-{amount}", f"I'll raise it to {amount_words(amount)}.")
    return jobs


async def generate_one(job, profile, settings, semaphore):
    name, text = job
    raw_path = RAW_ROOT / profile / f"{name}.mp3"
    if raw_path.exists() and raw_path.stat().st_size > 0:
        return
    async with semaphore:
        for attempt in range(4):
            try:
                communicator = edge_tts.Communicate(
                    text,
                    settings["voice"],
                    rate="-4%",
                    pitch=settings["pitch"],
                )
                await communicator.save(str(raw_path))
                print(f"VOICE {profile}/{name}", flush=True)
                return
            except Exception as error:
                if attempt == 3:
                    raise RuntimeError(f"{profile}/{name}: {error}") from error
                await asyncio.sleep(1.5 * (attempt + 1))


def render_one(profile, name):
    raw_path = RAW_ROOT / profile / f"{name}.mp3"
    output_path = OUTPUT_ROOT / profile / f"{name}.mp3"
    if output_path.exists() and output_path.stat().st_size > 0:
        return
    loudness = -13.5 if name == "allin" else -15.0
    compressor = (
        "acompressor=threshold=-18dB:ratio=3.2:attack=2:release=70"
        if name == "allin"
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
    output_path.parent.mkdir(parents=True, exist_ok=True)
    process = subprocess.run(
        [
            str(FFMPEG),
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(raw_path),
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
            str(output_path),
        ],
        capture_output=True,
    )
    if process.returncode != 0:
        raise RuntimeError(
            f"ffmpeg failed for {profile}/{name}: "
            f"{process.stderr.decode('utf-8', errors='replace')}"
        )


async def main():
    if not FFMPEG.exists():
        raise SystemExit(f"找不到 ffmpeg：{FFMPEG}")

    jobs = voice_jobs()
    for profile in VOICES:
        (RAW_ROOT / profile).mkdir(parents=True, exist_ok=True)
        (OUTPUT_ROOT / profile).mkdir(parents=True, exist_ok=True)

    print(f"Generating {len(jobs) * len(VOICES)} voice clips...", flush=True)
    tts_semaphore = asyncio.Semaphore(6)
    tasks = [
        generate_one(job, profile, settings, tts_semaphore)
        for profile, settings in VOICES.items()
        for job in jobs.items()
    ]
    await asyncio.gather(*tasks)

    print("Rendering voice clips...", flush=True)
    total = len(jobs) * len(VOICES)
    rendered = 0
    for profile in VOICES:
        for name in jobs:
            render_one(profile, name)
            rendered += 1
            if rendered % 25 == 0 or rendered == total:
                print(f"RENDER {rendered}/{total}", flush=True)

    manifest = {
        "kind": "edge-deep-voice-pack",
        "version": 8,
        "voices": VOICES,
        "clip_count_per_voice": len(jobs),
        "amount_policy": "raise 10-2000 by 10",
    }
    (OUTPUT_ROOT / "deep-v8-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Complete: {len(jobs)} clips x {len(VOICES)} voices", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
