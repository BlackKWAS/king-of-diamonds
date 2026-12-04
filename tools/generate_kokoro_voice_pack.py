"""生成游戏使用的 Onyx / Michael 双声线语音素材。

输出为 WAV 原始文件，随后由 ffmpeg 统一转成 MP3。
每个声线包含通用动作语音，以及常见下注、加注金额的完整句子。
"""

import os
from pathlib import Path

import numpy as np
import soundfile as sf


VOICES = {
    "onyx": "am_onyx",
    "michael": "am_michael",
}

ACTIONS = {
    "check": "Check.",
    "bet": "I'll bet.",
    "call": "I'll call.",
    "raise": "I'll raise.",
    "allin": "I'm all in!",
    "fold": "I fold.",
}

# 少数声线对首词特别敏感，可在这里覆盖单句，不影响另一个声线。
VOICE_ACTION_OVERRIDES = {
    "michael": {
        "allin": "All in!",
    },
}

# 只生成适合完整朗读的常见档位；其他金额回退到通用动作语音。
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


def main():
    # 模型、声库和英文音素依赖均已缓存，生成时保持完全离线。
    os.environ["HF_HOME"] = r"D:\AI\Kokoro-82M\hf-cache"
    os.environ["HF_HUB_OFFLINE"] = "1"

    # huggingface_hub 会在导入时读取缓存配置，因此必须放在环境变量之后导入。
    from kokoro import KPipeline

    root = Path(__file__).resolve().parent.parent
    output_root = root / ".tools" / "kokoro-voice-raw"
    output_root.mkdir(parents=True, exist_ok=True)
    pipeline = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")

    jobs = []
    for action, text in ACTIONS.items():
        jobs.append((action, text))
    for amount, words in AMOUNTS.items():
        jobs.append((f"bet-{amount}", f"I'll bet {words}."))
        jobs.append((f"raise-{amount}", f"I'll raise it to {words}."))

    for profile, voice in VOICES.items():
        voice_dir = output_root / profile
        voice_dir.mkdir(parents=True, exist_ok=True)
        for name, text in jobs:
            text = VOICE_ACTION_OVERRIDES.get(profile, {}).get(name, text)
            chunks = [
                audio.numpy()
                for _, _, audio in pipeline(text, voice=voice, speed=0.9)
            ]
            output = voice_dir / f"{name}.wav"
            sf.write(output, np.concatenate(chunks), 24000)
            print(f"DONE {profile}/{name}: {text}")


if __name__ == "__main__":
    main()
