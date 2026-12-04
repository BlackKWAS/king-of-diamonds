"""生成动作与金额语音的口语变体。"""

import asyncio
from pathlib import Path

import edge_tts


VOICES = {
    "andrew": "en-US-AndrewNeural",
    "brian": "en-US-BrianNeural",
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


def variant_jobs():
    jobs = {}
    for action, variants in ACTION_VARIANTS.items():
        for index, text in variants.items():
            jobs[f"{action}-{index}"] = text
    for amount, words in AMOUNTS.items():
        jobs[f"bet-{amount}-2"] = f"Bet {words}."
        jobs[f"raise-{amount}-2"] = f"Raise to {words}."
        jobs[f"raise-{amount}-3"] = f"Make it {words}."
    return jobs


async def speak(text, voice, output, semaphore):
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
            except Exception as error:
                if attempt >= 3:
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
    output_root = root / ".tools" / "edge-voice-raw"
    jobs = variant_jobs()
    semaphore = asyncio.Semaphore(2)
    tasks = []
    for profile, voice in VOICES.items():
        output_root.joinpath(profile).mkdir(parents=True, exist_ok=True)
        for name, text in jobs.items():
            tasks.append(speak(
                text,
                voice,
                output_root / profile / f"{name}.mp3",
                semaphore,
            ))
    await asyncio.gather(*tasks)
    print(f"Generated {len(tasks)} voice variants")


if __name__ == "__main__":
    asyncio.run(main())
