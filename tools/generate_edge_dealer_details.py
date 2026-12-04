"""生成荷官的详细赢家播报：玩家编号 + 具体牌型点数。"""

import asyncio
import os
from itertools import combinations, permutations
from pathlib import Path

import edge_tts


RANKS = {
    2: ("two", "twos"),
    3: ("three", "threes"),
    4: ("four", "fours"),
    5: ("five", "fives"),
    6: ("six", "sixes"),
    7: ("seven", "sevens"),
    8: ("eight", "eights"),
    9: ("nine", "nines"),
    10: ("ten", "tens"),
    11: ("jack", "jacks"),
    12: ("queen", "queens"),
    13: ("king", "kings"),
    14: ("Ace", "aces"),
}


def jobs():
    result = {}
    for player in range(1, 11):
        result[f"winner-player-{player}"] = f"Winner, Player {player}."
    for value, (single, plural) in RANKS.items():
        result[f"high-card-{value}"] = f"High card, {single} high."
        result[f"pair-{value}"] = f"Pair of {plural}."
        result[f"three-{value}"] = f"Three {plural}."
        result[f"four-{value}"] = f"Four {plural}."
        result[f"flush-{value}"] = f"Flush, {single} high."
    for high in [3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]:
        single = RANKS[high][0]
        result[f"straight-{high}"] = f"Straight, {single} high."
        result[f"straight-flush-{high}"] = f"Straight flush, {single} high."
    for high, low in combinations(range(14, 1, -1), 2):
        result[f"two-pair-{high}-{low}"] = (
            f"Two pair, {RANKS[high][1]} and {RANKS[low][1]}."
        )
    for triple, pair in permutations(range(2, 15), 2):
        result[f"full-house-{triple}-{pair}"] = (
            f"Full house, {RANKS[triple][1]} full of {RANKS[pair][1]}."
        )
    result["royal-flush"] = "Royal flush."
    return result


async def speak(name, text, output_dir, semaphore):
    async with semaphore:
        communicator = edge_tts.Communicate(
            text,
            "en-US-ChristopherNeural",
            rate="-4%",
            pitch="-2Hz",
        )
        await communicator.save(str(output_dir / f"{name}.mp3"))
        print(f"DONE {name}: {text}")


async def main():
    root = Path(__file__).resolve().parent.parent
    output_dir = root / ".tools" / "edge-dealer-detail-raw"
    output_dir.mkdir(parents=True, exist_ok=True)
    all_jobs = jobs()
    selected_prefixes = tuple(filter(None, os.environ.get(
        "EDGE_DEALER_PREFIXES", "").split(",")))
    if selected_prefixes:
        all_jobs = {
            name: text for name, text in all_jobs.items()
            if name.startswith(selected_prefixes)
        }
    semaphore = asyncio.Semaphore(4)
    await asyncio.gather(*[
        speak(name, text, output_dir, semaphore)
        for name, text in all_jobs.items()
    ])
    print(f"Generated {len(all_jobs)} dealer detail clips")


if __name__ == "__main__":
    asyncio.run(main())
