"""批量把 Kokoro WAV 归一化并编码为 MP3。

不依赖 ffmpeg，避免本机 ffmpeg 参数与 LAME 编码器异常。
完整保留原始语音头尾，只做轻量去直流、响度归一和峰值保护。
"""

import argparse
from pathlib import Path

import lameenc
import numpy as np
import soundfile as sf


def parse_args():
    parser = argparse.ArgumentParser(description="批量编码 Kokoro WAV 为 MP3")
    parser.add_argument("--input-dir", required=True)
    parser.add_argument("--output-dir", required=True)
    parser.add_argument("--profiles", nargs="+", default=None)
    parser.add_argument("--bitrate", type=int, default=128)
    return parser.parse_args()


def normalize_audio(audio, target_rms_db, peak):
    audio = np.asarray(audio, dtype=np.float32)
    audio -= float(audio.mean()) if audio.size else 0.0
    rms = float(np.sqrt(np.mean(np.square(audio)))) if audio.size else 0.0
    if rms <= 1e-6 or peak <= 1e-6:
        return audio

    target_rms = 10 ** (target_rms_db / 20)
    gain = target_rms / rms
    # 先按 RMS 提到目标响度，再用峰值上限防止削波。
    gain = min(gain, .96 / peak)
    return np.clip(audio * gain, -.98, .98)


def main():
    args = parse_args()
    input_root = Path(args.input_dir).resolve()
    output_root = Path(args.output_dir).resolve()
    output_root.mkdir(parents=True, exist_ok=True)

    profiles = args.profiles or sorted(
        path.name for path in input_root.iterdir()
        if path.is_dir() and any(path.glob("*.wav"))
    )
    for profile in profiles:
        profile_input = input_root / profile
        if not profile_input.exists():
            raise SystemExit(f"找不到声线目录：{profile_input}")
        for source in sorted(profile_input.glob("*.wav")):
            audio, sample_rate = sf.read(
                source,
                dtype="float32",
                always_2d=False,
            )
            if getattr(audio, "ndim", 1) > 1:
                audio = audio[:, 0]
            peak = float(np.max(np.abs(audio))) if audio.size else 0.0
            target_rms = -16.5 if source.stem.startswith("allin") else -19.5
            audio = normalize_audio(audio, target_rms, peak)
            pcm = np.round(audio * 32767).astype(np.int16)

            encoder = lameenc.Encoder()
            encoder.set_bit_rate(args.bitrate)
            encoder.set_in_sample_rate(sample_rate)
            encoder.set_channels(1)
            encoder.set_quality(2)
            encoded = encoder.encode(pcm.tobytes())
            encoded += encoder.flush()

            output = output_root / profile / (source.stem + ".mp3")
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_bytes(encoded)
            print(
                f"MP3 {profile}/{output.name} {len(encoded)} bytes",
                flush=True,
            )


if __name__ == "__main__":
    main()
