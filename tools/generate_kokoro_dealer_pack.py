"""生成荷官使用的赢家牌型播报。

牌型统一使用英语，声线固定为 Onyx，不参与 AI 座位随机分配。
"""

import os
from pathlib import Path

import numpy as np
import soundfile as sf


HAND_LINES = {
    "high-card": "Winning hand: high card.",
    "pair": "Winning hand: pair.",
    "two-pair": "Winning hand: two pair.",
    "three-of-a-kind": "Winning hand: three of a kind.",
    "straight": "Winning hand: straight.",
    "flush": "Winning hand: flush.",
    "full-house": "Winning hand: full house.",
    "four-of-a-kind": "Winning hand: four of a kind.",
    "straight-flush": "Winning hand: straight flush.",
    "royal-flush": "Winning hand: royal flush.",
}


def main():
    # 先设置缓存，再导入 Hugging Face 相关模块，确保离线运行。
    os.environ["HF_HOME"] = r"D:\AI\Kokoro-82M\hf-cache"
    os.environ["HF_HUB_OFFLINE"] = "1"
    from kokoro import KPipeline

    root = Path(__file__).resolve().parent.parent
    output_dir = root / ".tools" / "kokoro-dealer-raw"
    output_dir.mkdir(parents=True, exist_ok=True)
    pipeline = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")

    for key, text in HAND_LINES.items():
        chunks = [
            audio.numpy()
            for _, _, audio in pipeline(text, voice="am_onyx", speed=0.92)
        ]
        sf.write(output_dir / f"{key}.wav", np.concatenate(chunks), 24000)
        print(f"DONE {key}: {text}")


if __name__ == "__main__":
    main()
