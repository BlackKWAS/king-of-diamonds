"""把烟盒照片拆成“烟盒”和“单支香烟”两个透明 PNG。

源图本身已经带透明通道。脚本用两个种子点分别泛洪出烟盒和单支香烟，
只保留各自连通区域，避免两者在画面里上下重叠时互相带进去。

用法（在项目根目录运行）：
  python tools/split_cigarette_assets.py \
    --src "C:/Users/35314/Desktop/下载/christels-cigarette-1841216_1920.png" \
    --pack-out assets/ui/cigarette-pack.png \
    --cigarette-out assets/ui/cigarette.png \
    --preview assets/ui/cigarette-layout-preview.png
"""

import argparse

import numpy as np
from PIL import Image, ImageDraw


def isolate_component(image, alpha, seed, min_area=1000):
    """从种子点泛洪出一个连通区域，返回裁好的 RGBA 图和统计信息。"""
    mask = alpha.point(lambda value: 255 if value > 8 else 0)
    work = mask.copy()
    ImageDraw.floodfill(work, seed, 128, thresh=0)
    component = np.array(work) == 128
    area = int(component.sum())
    if area < min_area:
        raise RuntimeError(f"种子点 {seed} 没找到足够大的连通区域，面积只有 {area}")

    source = np.array(image)
    result = np.zeros_like(source)
    result[component] = source[component]

    ys, xs = np.where(component)
    left, top = int(xs.min()), int(ys.min())
    right, bottom = int(xs.max()) + 1, int(ys.max()) + 1

    cut = Image.fromarray(result, "RGBA").crop((left, top, right, bottom))
    return cut, {
        "bbox": (left, top, right, bottom),
        "size": (right - left, bottom - top),
        "area": area,
    }


def fit_size(image, max_edge):
    """按最长边等比缩小，保持透明背景。"""
    copy = image.copy()
    copy.thumbnail((max_edge, max_edge), Image.Resampling.LANCZOS)
    return copy


def make_layout_preview(pack, cigarette, ashtray, path):
    """按游戏里准备使用的布局生成一张静态预览图。"""
    width, height = 190, 112
    canvas = Image.new("RGBA", (width, height), (20, 67, 47, 255))

    pack_preview = fit_size(pack, 100)
    cigarette_preview = fit_size(cigarette, 120)
    ashtray_preview = fit_size(ashtray, 86)

    canvas.alpha_composite(pack_preview, (0, height - 8 - pack_preview.height))
    canvas.alpha_composite(ashtray_preview, (width - ashtray_preview.width, height - 54))
    canvas.alpha_composite(cigarette_preview, (48, 4))
    canvas.save(path, "PNG")


def main():
    parser = argparse.ArgumentParser(description="拆分烟盒和单支香烟")
    parser.add_argument("--src", required=True, help="原始透明 PNG")
    parser.add_argument("--pack-out", required=True, help="烟盒输出路径")
    parser.add_argument("--cigarette-out", required=True, help="单支香烟输出路径")
    parser.add_argument("--preview", help="可选的布局预览图")
    parser.add_argument("--pack-seed", default="929,701", help="烟盒内部的一个点")
    parser.add_argument("--cigarette-seed", default="1025,1509", help="香烟内部的一个点")
    parser.add_argument("--pack-max", type=int, default=800, help="烟盒最长边")
    parser.add_argument("--cigarette-max", type=int, default=700, help="香烟最长边")
    args = parser.parse_args()

    image = Image.open(args.src).convert("RGBA")
    alpha = image.getchannel("A")

    pack_seed = tuple(int(value) for value in args.pack_seed.split(","))
    cigarette_seed = tuple(int(value) for value in args.cigarette_seed.split(","))

    pack, pack_info = isolate_component(image, alpha, pack_seed)
    cigarette, cigarette_info = isolate_component(image, alpha, cigarette_seed)

    pack = fit_size(pack, args.pack_max)
    cigarette = fit_size(cigarette, args.cigarette_max)
    pack.save(args.pack_out, "PNG")
    cigarette.save(args.cigarette_out, "PNG")

    if args.preview:
        ashtray_path = "assets/ui/cigarette-ashtray.svg"
        try:
            ashtray = Image.open(ashtray_path).convert("RGBA")
        except Exception:
            ashtray = Image.new("RGBA", (1, 1), (0, 0, 0, 0))
        make_layout_preview(pack, cigarette, ashtray, args.preview)

    print(f"烟盒: {args.pack_out} {pack.size}  原连通区域 {pack_info['area']} px")
    print(f"香烟: {args.cigarette_out} {cigarette.size}  原连通区域 {cigarette_info['area']} px")
    if args.preview:
        print(f"预览: {args.preview}")


if __name__ == "__main__":
    main()
