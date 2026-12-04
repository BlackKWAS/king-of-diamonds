"""使用本地 Kokoro-82M 批量生成英文语音。

模型和声库位于 D:\\AI\\Kokoro-82M，不依赖游戏运行时。
"""

import argparse
import os
import time
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro import KPipeline


def parse_args():
    parser = argparse.ArgumentParser(description="批量生成 Kokoro 英文语音")
    parser.add_argument("--text", required=True, help="需要朗读的英文文本")
    parser.add_argument(
        "--voice",
        action="append",
        required=True,
        help="Kokoro 声库名称，可重复传入多个",
    )
    parser.add_argument("--output-dir", required=True, help="WAV 输出目录")
    parser.add_argument("--prefix", default="sample", help="输出文件名前缀")
    parser.add_argument("--speed", type=float, default=0.9, help="语速，建议 0.86–0.96")
    parser.add_argument("--lang-code", default="a", help="a 为美式英语")
    parser.add_argument("--repo-id", default="hexgrad/Kokoro-82M")
    parser.add_argument(
        "--offline",
        action="store_true",
        help="只使用本地缓存，不访问 Hugging Face",
    )
    parser.add_argument(
        "--phonemes",
        action="store_true",
        help="把 --text 直接当作 Kokoro 音素串，跳过英文文本转换",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    if args.offline:
        os.environ["HF_HUB_OFFLINE"] = "1"

    output_dir = Path(args.output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)

    pipeline = KPipeline(lang_code=args.lang_code, repo_id=args.repo_id)
    for voice in args.voice:
        started = time.perf_counter()
        source = pipeline.generate_from_tokens if args.phonemes else pipeline
        chunks = [
            audio.numpy()
            for _, _, audio in source(args.text, voice=voice, speed=args.speed)
        ]
        audio = np.concatenate(chunks)
        output = output_dir / f"{args.prefix}-{voice}.wav"
        sf.write(output, audio, 24000)
        elapsed = time.perf_counter() - started
        print(f"DONE {voice} {elapsed:.2f}s {output}")


if __name__ == "__main__":
    main()
