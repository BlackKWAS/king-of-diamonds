"""把方块 K 头像的白色背景去掉，生成透明 PNG 和 Windows ICO。

只删除“从图片边缘连通进来”的白色区域，人物脸部、王冠、衣领内部的白色
会被深色描边围住，不会误删。

用法（在项目根目录运行）：
  python tools/make_king_icon.py \
    --src desktop/icon-source/K.png \
    --png desktop/app-icon.png \
    --ico desktop/app-icon.ico \
    --preview desktop/icon-source/preview.png
"""

import argparse
from collections import deque

from PIL import Image

# 判定“背景白”的门槛：三个通道都足够亮，而且接近中性灰。
WHITE_MIN = 236
NEUTRAL_MAX = 12

# 输出 PNG 的边长，和旧图标保持一致。
OUTPUT_SIZE = 512

# Windows 图标常用的多尺寸集合。
ICO_SIZES = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]


def is_background(pixel):
    """判断像素是否接近纯白。"""
    r, g, b, _ = pixel
    return r >= WHITE_MIN and g >= WHITE_MIN and b >= WHITE_MIN and (
        max(r, g, b) - min(r, g, b) <= NEUTRAL_MAX
    )


def build_background_mask(image):
    """从四条边出发做泛洪填充，只标记与外部连通的白色。"""
    width, height = image.size
    pixels = image.load()
    mask = bytearray(width * height)
    queue = deque()

    def push(x, y):
        index = y * width + x
        if not mask[index] and is_background(pixels[x, y]):
            mask[index] = 1
            queue.append((x, y))

    for x in range(width):
        push(x, 0)
        push(x, height - 1)
    for y in range(height):
        push(0, y)
        push(width - 1, y)

    while queue:
        x, y = queue.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < width and 0 <= ny < height:
                push(nx, ny)

    return mask


def build_edge_mask(width, height, background):
    """找出紧挨背景的一圈像素，用来做白色描边的透明过渡。"""
    edge = bytearray(width * height)
    for y in range(height):
        for x in range(width):
            index = y * width + x
            if background[index]:
                continue
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    if dx == 0 and dy == 0:
                        continue
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < width and 0 <= ny < height:
                        if background[ny * width + nx]:
                            edge[index] = 1
                            break
                if edge[index]:
                    break
    return edge


def nearest_core_color(pixels, width, height, x, y, background, edge, radius=4):
    """找边缘像素附近最接近的实心颜色，用来估算真实透明度。"""
    best = None
    best_distance = radius * radius + 1
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            nx, ny = x + dx, y + dy
            if not (0 <= nx < width and 0 <= ny < height):
                continue
            index = ny * width + nx
            if background[index] or edge[index]:
                continue
            distance = dx * dx + dy * dy
            if distance < best_distance:
                best_distance = distance
                best = pixels[nx, ny][:3]
    return best


def remove_white_background(image):
    """返回去白底后的 RGBA 图片。"""
    width, height = image.size
    pixels = image.load()
    background = build_background_mask(image)
    edge = build_edge_mask(width, height, background)
    result = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    output = result.load()

    for y in range(height):
        for x in range(width):
            index = y * width + x
            r, g, b, a = pixels[x, y]

            # 和外部连通的白色：直接透明。
            if background[index]:
                output[x, y] = (0, 0, 0, 0)
                continue

            # 边缘像素：按“和白色混合了多少”反推透明度和原本颜色。
            if edge[index]:
                core = nearest_core_color(pixels, width, height, x, y, background, edge)
                alpha = None
                if core is not None:
                    samples = []
                    for channel, foreground in zip((r, g, b), core):
                        denominator = 255 - foreground
                        if denominator > 25:
                            samples.append((255 - channel) / denominator)
                    if samples:
                        alpha = max(0.0, min(1.0, sum(samples) / len(samples)))

                if alpha is None:
                    output[x, y] = (r, g, b, a)
                elif alpha < 0.06:
                    output[x, y] = (0, 0, 0, 0)
                else:
                    # 反预乘白色，去掉边缘残留的白边。
                    fixed = [
                        max(0, min(255, round((channel - (1 - alpha) * 255) / alpha)))
                        for channel in (r, g, b)
                    ]
                    output[x, y] = (*fixed, round(alpha * 255))
                continue

            # 内部像素保持原样，包括脸部和王冠里的白色。
            output[x, y] = (r, g, b, a)

    return result


def make_preview(icon, path):
    """生成棋盘格 + 深绿底两张预览，方便检查白边。"""
    size = icon.size[0]
    preview = Image.new("RGBA", (size * 2, size), (0, 0, 0, 255))

    # 左半边：灰白棋盘格
    checker = Image.new("RGBA", (size, size), (0, 0, 0, 255))
    draw = checker.load()
    cell = 32
    for y in range(size):
        for x in range(size):
            light = ((x // cell) + (y // cell)) % 2 == 0
            draw[x, y] = (216, 216, 216, 255) if light else (245, 245, 245, 255)

    # 右半边：项目台呢绿
    dark = Image.new("RGBA", (size, size), (20, 67, 47, 255))

    preview.paste(checker, (0, 0))
    preview.paste(dark, (size, 0))
    preview.alpha_composite(icon, (0, 0))
    preview.alpha_composite(icon, (size, 0))
    preview.save(path, "PNG")


def main():
    parser = argparse.ArgumentParser(description="去掉方块 K 的白色背景并生成图标")
    parser.add_argument("--src", required=True, help="原始 K.png")
    parser.add_argument("--png", required=True, help="输出的透明 PNG")
    parser.add_argument("--ico", required=True, help="输出的 Windows ICO")
    parser.add_argument("--preview", help="可选的预览图路径")
    parser.add_argument("--size", type=int, default=OUTPUT_SIZE, help="PNG 输出边长")
    args = parser.parse_args()

    source = Image.open(args.src).convert("RGBA")
    cutout = remove_white_background(source)
    resized = cutout.resize((args.size, args.size), Image.Resampling.LANCZOS)

    resized.save(args.png, "PNG")
    resized.save(args.ico, "ICO", sizes=ICO_SIZES)

    if args.preview:
        make_preview(resized, args.preview)

    # 输出一些统计，方便确认确实去掉了背景。
    alpha = resized.getchannel("A")
    transparent = sum(1 for value in alpha.getdata() if value == 0)
    semi = sum(1 for value in alpha.getdata() if 0 < value < 255)
    total = args.size * args.size
    print(f"输出 PNG: {args.png} ({args.size}x{args.size})")
    print(f"输出 ICO: {args.ico} ({', '.join(f'{w}x{h}' for w, h in ICO_SIZES)})")
    print(f"透明像素: {transparent / total:.1%}，半透明边缘: {semi / total:.1%}")


if __name__ == "__main__":
    main()
