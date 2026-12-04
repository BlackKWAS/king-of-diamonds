"""生成可组合的 Andrew / Brian 金额语音片段。

完整金额专用句仍优先使用；未预录的金额由“Raise to”前缀和
百位、千位、5 的倍数片段依次拼成，因此 5–20000 的任意 5 倍数
都能播报具体金额。
"""

import asyncio
from pathlib import Path

import edge_tts


VOICES = {
    "andrew": "en-US-AndrewNeural",
    "brian": "en-US-BrianNeural",
}

ONES = (
    "zero", "one", "two", "three", "four", "five", "six", "seven",
    "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen",
    "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
)
TENS = (
    "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy",
    "eighty", "ninety",
)


def amount_words(value):
    if value < 20:
        return ONES[value]
    if value < 100:
        remainder = value % 10
        text = TENS[value // 10]
        return text if remainder == 0 else text + "-" + ONES[remainder]
    if value < 1000:
        hundreds = value // 100
        remainder = value % 100
        text = ONES[hundreds] + " hundred"
        return text if remainder == 0 else text + " " + amount_words(remainder)
    thousands = value // 1000
    remainder = value % 1000
    text = amount_words(thousands) + " thousand"
    return text if remainder == 0 else text + " " + amount_words(remainder)


def fragment_jobs():
    jobs = {
        "amount-raise-to": "Raise to",
        "amount-bet-prefix": "I'll bet",
    }
    # 5–95 的 5 倍数直接用完整数字词。
    for value in range(5, 100, 5):
        jobs[f"amount-number-{value}"] = amount_words(value)
    # 百位和千位作为可拼接片段。
    for value in range(100, 1000, 100):
        jobs[f"amount-number-{value}"] = amount_words(value)
    for value in range(1000, 20001, 1000):
        jobs[f"amount-number-{value}"] = amount_words(value)
    return jobs


async def speak(name, text, voice, output, semaphore):
    async with semaphore:
        if output.exists() and output.stat().st_size > 0:
            print(f"SKIP {output.parent.name}/{output.name}")
            return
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
                    raise
                await asyncio.sleep(1.5 * (attempt + 1))
                communicator = edge_tts.Communicate(
                    text,
                    voice,
                    rate="-4%",
                    pitch="-2Hz",
                )


async def main():
    root = Path(__file__).resolve().parent.parent
    output_root = root / ".tools" / "edge-amount-fragments-raw"
    jobs = fragment_jobs()
    semaphore = asyncio.Semaphore(3)
    tasks = []
    for profile, voice in VOICES.items():
        profile_dir = output_root / profile
        profile_dir.mkdir(parents=True, exist_ok=True)
        for name, text in jobs.items():
            tasks.append(speak(
                name,
                text,
                voice,
                profile_dir / f"{name}.mp3",
                semaphore,
            ))
    await asyncio.gather(*tasks)
    print(f"Generated or found {len(tasks)} amount fragments")


if __name__ == "__main__":
    asyncio.run(main())
