"""读取二进制 STL 的基本几何信息。

用于识别 3D 打印筹码的直径、厚度、三角面数量和是否成对。
"""

import argparse
import struct
from pathlib import Path

import numpy as np


TRIANGLE_DTYPE = np.dtype([
    ("normal", "<f4", (3,)),
    ("vertices", "<f4", (3, 3)),
    ("attribute", "<u2"),
])


def read_stl(path):
    with path.open("rb") as stream:
        stream.read(80)
        count = struct.unpack("<I", stream.read(4))[0]
        triangles = np.frombuffer(
            stream.read(count * TRIANGLE_DTYPE.itemsize),
            dtype=TRIANGLE_DTYPE,
        )
    if len(triangles) != count:
        raise ValueError(f"STL 数据不完整：{path.name}")
    return triangles


def main():
    parser = argparse.ArgumentParser(description="检查二进制 STL")
    parser.add_argument("files", nargs="+")
    args = parser.parse_args()

    for filename in args.files:
        path = Path(filename)
        triangles = read_stl(path)
        vertices = triangles["vertices"].reshape(-1, 3)
        lower = vertices.min(axis=0)
        upper = vertices.max(axis=0)
        size = upper - lower
        print(
            f"{path.name}: triangles={len(triangles)} "
            f"size=({size[0]:.3f}, {size[1]:.3f}, {size[2]:.3f}) "
            f"min=({lower[0]:.3f}, {lower[1]:.3f}, {lower[2]:.3f}) "
            f"max=({upper[0]:.3f}, {upper[1]:.3f}, {upper[2]:.3f})"
        )


if __name__ == "__main__":
    main()
