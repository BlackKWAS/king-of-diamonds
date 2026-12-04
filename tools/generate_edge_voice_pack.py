"""使用微软 Edge 神经语音生成完整英语牌桌语音包。

生成时需要联网，游戏运行时只读取本地 MP3。
"""

import asyncio
from pathlib import Path

import edge_tts


VOICES = {
    "andrew": "en-US-AndrewNeural",
    "brian": "en-US-BrianNeural",
}

ACTIONS = {
    "check": "Check.",
    "bet": "I'll bet.",
    "call": "I'll call.",
    "raise": "I'll raise.",
    "allin": "I'm all in!",
    "fold": "I fold.",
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

DEALER_LINES = {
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


async def speak(text, voice, output):
    output.parent.mkdir(parents=True, exist_ok=True)
    communicator = edge_tts.Communicate(
        text,
        voice,
        rate="-4%",
        pitch="-2Hz",
    )
    await communicator.save(str(output))
    print(f"DONE {output.name}: {text}")


async def main():
    root = Path(__file__).resolve().parent.parent
    output_root = root / ".tools" / "edge-voice-raw"

    jobs = []
    for action, text in ACTIONS.items():
        jobs.append((action, text))
    for amount, words in AMOUNTS.items():
        jobs.append((f"bet-{amount}", f"I'll bet {words}."))
        jobs.append((f"raise-{amount}", f"I'll raise it to {words}."))

    for profile, voice in VOICES.items():
        for name, text in jobs:
            await speak(
                text,
                voice,
                output_root / profile / f"{name}.mp3",
            )

    for name, text in DEALER_LINES.items():
        await speak(
            text,
            "en-US-ChristopherNeural",
            output_root / "dealer" / f"{name}.mp3",
        )


if __name__ == "__main__":
    asyncio.run(main())
