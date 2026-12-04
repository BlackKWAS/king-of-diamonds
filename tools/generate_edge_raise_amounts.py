"""为 5–2000 内所有 5 的倍数生成完整“Raise to …”句子。

完整句子比数字片段拼接更连续自然。已存在的语音文件会跳过，
因此常用金额原有的多种语气不会被覆盖。
"""

import asyncio
from pathlib import Path

import edge_tts

from generate_edge_amount_fragments import VOICES, amount_words


async def speak(value, voice, output, semaphore):
    async with semaphore:
        if output.exists() and output.stat().st_size > 0:
            return
        text = f"Raise to {amount_words(value)}."
        communicator = edge_tts.Communicate(
            text,
            voice,
            rate="-4%",
            pitch="-2Hz",
        )
        for attempt in range(4):
            try:
                await communicator.save(str(output))
                print(f"DONE {output.parent.name}/{output.name}: {text}")
                return
            except Exception:
                if attempt == 3:
                    print(f"FAILED {output.parent.name}/{output.name}")
                    return
                await asyncio.sleep(1.5 * (attempt + 1))
                communicator = edge_tts.Communicate(
                    text,
                    voice,
                    rate="-4%",
                    pitch="-2Hz",
                )


async def main():
    root = Path(__file__).resolve().parent.parent
    raw_root = root / ".tools" / "edge-full-raise-amounts-raw"
    final_root = root / "assets" / "audio" / "voice" / "neural"
    # 完整金额句数量较多；单条失败不会中断批次，后续重跑会自动补齐。
    semaphore = asyncio.Semaphore(4)
    tasks = []
    for profile, voice in VOICES.items():
        raw_dir = raw_root / profile
        raw_dir.mkdir(parents=True, exist_ok=True)
        final_dir = final_root / profile
        for value in range(5, 2001, 5):
            name = f"raise-{value}.mp3"
            if (final_dir / name).exists():
                continue
            tasks.append(speak(
                value,
                voice,
                raw_dir / name,
                semaphore,
            ))
    if not tasks:
        print("All raise amount files already exist")
        return
    await asyncio.gather(*tasks)
    print(f"Generated or found {len(tasks)} full raise amount clips")


if __name__ == "__main__":
    asyncio.run(main())
