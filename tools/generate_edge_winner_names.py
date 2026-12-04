"""生成德州扑克简单玩家名字和常见姓名的荷官播报。"""

import asyncio
from pathlib import Path

import edge_tts


NAMES = {
    "winner-you": "You",
    "winner-name-jack": "Jack",
    "winner-name-john": "John",
    "winner-name-tom": "Tom",
    "winner-name-sam": "Sam",
    "winner-name-bill": "Bill",
    "winner-name-nick": "Nick",
    "winner-name-joe": "Joe",
    "winner-name-charlie": "Charlie",
    "winner-name-frank": "Frank",
    "winner-name-james-carter": "James Carter",
    "winner-name-michael-reed": "Michael Reed",
    "winner-name-david-brooks": "David Brooks",
    "winner-name-chris-walker": "Chris Walker",
    "winner-name-daniel-hayes": "Daniel Hayes",
    "winner-name-matthew-cole": "Matthew Cole",
    "winner-name-ryan-bennett": "Ryan Bennett",
    "winner-name-eric-sullivan": "Eric Sullivan",
    "winner-name-alexander-morgan": "Alexander Morgan",
}


async def speak(name, spoken_name, output_dir, semaphore):
    async with semaphore:
        output = output_dir / f"{name}.mp3"
        if output.exists() and output.stat().st_size > 0:
            print(f"SKIP {name}")
            return
        communicator = edge_tts.Communicate(
            f"Winner, {spoken_name}.",
            "en-US-ChristopherNeural",
            rate="-4%",
            pitch="-2Hz",
        )
        await communicator.save(str(output))
        print(f"DONE {name}: Winner, {spoken_name}.")


async def main():
    root = Path(__file__).resolve().parent.parent
    output_dir = root / ".tools" / "edge-dealer-detail-raw"
    output_dir.mkdir(parents=True, exist_ok=True)
    semaphore = asyncio.Semaphore(3)
    await asyncio.gather(*[
        speak(name, spoken, output_dir, semaphore)
        for name, spoken in NAMES.items()
    ])


if __name__ == "__main__":
    asyncio.run(main())
