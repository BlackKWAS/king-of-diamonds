"""输出 3MF 俯视预览中各筹码和彩色连通区域的包围盒。"""

from collections import deque
import sys

import numpy as np
from PIL import Image


def mask_for(image, name):
    alpha = image[:, :, 3]
    rgb = image[:, :, :3].astype(int)
    red, green, blue = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    visible = alpha > 10
    if name == "object":
        return visible
    if name == "red":
        return visible & (red > 150) & (red > green * 1.8) & (red > blue * 1.8)
    if name == "blue":
        return visible & (blue > 90) & (blue > red * 1.35) & (blue > green * 1.15)
    if name == "green":
        return visible & (green > 90) & (green > red * 1.35) & (green > blue * 1.1)
    if name == "black":
        return visible & (red < 90) & (green < 90) & (blue < 90)
    raise ValueError(name)


def connected_components(mask):
    """用四邻域找出独立筹码，避免依赖 scipy。"""
    height, width = mask.shape
    visited = np.zeros_like(mask, dtype=bool)
    components = []
    for y, x in np.argwhere(mask):
        if visited[y, x]:
            continue
        queue = deque([(int(y), int(x))])
        visited[y, x] = True
        pixels = []
        while queue:
            current_y, current_x = queue.popleft()
            pixels.append((current_y, current_x))
            for next_y, next_x in (
                (current_y - 1, current_x),
                (current_y + 1, current_x),
                (current_y, current_x - 1),
                (current_y, current_x + 1),
            ):
                if (
                    0 <= next_y < height
                    and 0 <= next_x < width
                    and mask[next_y, next_x]
                    and not visited[next_y, next_x]
                ):
                    visited[next_y, next_x] = True
                    queue.append((next_y, next_x))
        rows = [pixel[0] for pixel in pixels]
        columns = [pixel[1] for pixel in pixels]
        components.append((
            min(rows),
            max(rows) + 1,
            min(columns),
            max(columns) + 1,
            len(pixels),
        ))
    return components


def main():
    image = np.asarray(Image.open(sys.argv[1]).convert("RGBA"))
    for name in ("object", "red", "blue", "green", "black"):
        for top, bottom, left, right, area in connected_components(
            mask_for(image, name)
        ):
            if area < 120:
                continue
            print(
                f"{name}: area={area} "
                f"box=({left},{top})-({right},{bottom}) "
                f"center=({(left + right) / 2:.1f},{(top + bottom) / 2:.1f}) "
                f"size=({right - left}x{bottom - top})"
            )


if __name__ == "__main__":
    main()
