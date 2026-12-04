"""扫描当前美术素材并生成本地资产管理页面使用的数据文件。"""

from __future__ import annotations

import hashlib
import json
import re
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

from PIL import Image
import xml.etree.ElementTree as ElementTree


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "artifacts" / "art-asset-manager"
SCAN_ROOTS = [
    ROOT / "assets" / "cards",
    ROOT / "assets" / "ui",
    ROOT / "assets" / "avatars",
    ROOT / "assets" / "animation",
    ROOT / "assets" / "fonts",
]
EXTRA_FILES = [
    ROOT / "desktop" / "app-icon.png",
    ROOT / "desktop" / "app-icon.ico",
    ROOT / "desktop" / "app-icon.svg",
    ROOT / "desktop" / "icon-source" / "K.png",
]
ART_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".webp", ".svg", ".mp4", ".webm",
    ".ttf", ".woff2", ".ico",
}
CODE_EXTENSIONS = {
    ".html", ".css", ".js", ".ps1", ".json", ".xml", ".svg",
}
ASSET_PATH_RE = re.compile(
    r"(?:\.\./)*((?:assets|desktop)/[^\"'()\s]+?\.(?:png|jpe?g|webp|svg|mp4|webm|ttf|woff2|ico))",
    re.IGNORECASE,
)
CARD_FACE_RE = re.compile(r"^(?:10|[2-9AJQK])[SHDC]\.png$", re.IGNORECASE)

FONT_FAMILIES = {
    "LeagueGothic-Regular.ttf": ("League Gothic", "400"),
    "LeagueSpartan-Bold.ttf": ("League Spartan", "700"),
    "SmileySans-Oblique.woff2": ("Smiley Sans", "400"),
    "BodoniModa-LatinSubset.woff2": ("Bodoni Moda", "600"),
    "PoiretOne-LatinSubset.woff2": ("Poiret One", "400"),
    "ZCOOLXiaoWei-CNSubset.woff2": ("ZCOOL XiaoWei", "400"),
    "LXGWWenKai-CNSubset.woff2": ("LXGW WenKai Mono TC", "400"),
}


def sha256(path: Path) -> str:
    """按小块计算哈希，避免一次性读取大文件。"""
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest().upper()


def svg_size(path: Path) -> tuple[int | None, int | None]:
    """优先读取 SVG 声明的宽高，缺失时退回 viewBox。"""
    try:
        root = ElementTree.parse(path).getroot()
        width = root.get("width", "")
        height = root.get("height", "")
        if width.replace(".", "", 1).isdigit() and height.replace(".", "", 1).isdigit():
            return round(float(width)), round(float(height))
        view_box = root.get("viewBox", "").replace(",", " ").split()
        if len(view_box) == 4:
            return round(float(view_box[2])), round(float(view_box[3]))
    except (ElementTree.ParseError, ValueError, OSError):
        pass
    return None, None


def image_details(path: Path) -> dict:
    """读取位图尺寸、透明像素比例和中心 Alpha 最低值。"""
    suffix = path.suffix.lower()
    details = {
        "width": None,
        "height": None,
        "format": suffix.lstrip(".").upper(),
        "hasAlpha": False,
        "transparentPercent": None,
        "partialAlphaPercent": None,
        "centerAlphaMin": None,
    }
    if suffix == ".svg":
        width, height = svg_size(path)
        details.update(width=width, height=height)
        details["hasAlpha"] = True
        return details
    if suffix not in {".png", ".jpg", ".jpeg", ".webp", ".ico"}:
        return details
    try:
        with Image.open(path) as image:
            details["width"], details["height"] = image.size
            details["format"] = image.format or details["format"]
            if "A" not in image.getbands():
                return details
            details["hasAlpha"] = True
            alpha = image.convert("RGBA").getchannel("A")
            histogram = alpha.histogram()
            total = max(1, image.width * image.height)
            details["transparentPercent"] = round(
                histogram[0] / total * 100, 2
            )
            details["partialAlphaPercent"] = round(
                sum(histogram[1:255]) / total * 100, 2
            )
            inset_x = round(image.width * .3)
            inset_y = round(image.height * .3)
            center = alpha.crop((
                inset_x,
                inset_y,
                image.width - inset_x,
                image.height - inset_y,
            ))
            details["centerAlphaMin"] = center.getextrema()[0]
    except (OSError, ValueError):
        pass
    return details


def category_for(relative_path: str) -> tuple[str, str]:
    """根据所在目录和文件名返回主分类与子分类。"""
    path = relative_path.replace("\\", "/")
    name = Path(path).name
    if path.startswith("desktop/"):
        return "icon", "应用图标"
    if "/cards/" in path:
        if CARD_FACE_RE.match(name):
            return "cards", "牌面"
        if "card_back" in name:
            return "cards", "牌背"
        if "joker" in name.lower():
            return "cards", "Joker"
        return "cards", "牌组扩展"
    if "/avatars/" in path:
        return "avatars", "头像"
    if "/chips/high-stakes/" in path:
        return "chips", "高级筹码"
    if "/chips/" in path:
        return "chips", "普通筹码"
    if "/animation/" in path:
        return "animation", "动画"
    if "/fonts/" in path:
        return "fonts", "字体"
    return "ui", "牌桌与界面"


def resource_kind(path: Path) -> str:
    """返回网页展示所需的资源类型。"""
    suffix = path.suffix.lower()
    if suffix in {".png", ".jpg", ".jpeg", ".webp", ".svg", ".ico"}:
        return "image"
    if suffix in {".mp4", ".webm"}:
        return "video"
    if suffix in {".ttf", ".woff2"}:
        return "font"
    return "file"


def is_archive_or_reference(relative_path: str) -> tuple[bool, bool]:
    """区分备份目录、历史文件和仅供查看的预览素材。"""
    path = relative_path.replace("\\", "/").lower()
    name = Path(path).name
    archive = (
        "/backup-" in path
        or "/cigarette-backup/" in path
        or "-previous." in name
        or name.startswith("installed-exe-icon")
        or name.startswith("shortcut-icon-check")
    )
    reference = (
        "preview" in name
        or "template" in name
        or name in {"k.png"}
    )
    return archive, reference


def license_for(relative_path: str, name: str) -> tuple[str, list[str]]:
    """给出当前素材来源类型，并返回发布前需要人工确认的风险。"""
    path = relative_path.replace("\\", "/")
    risks = []
    if "/cards/" in path and CARD_FACE_RE.match(name):
        return "CC0 · Austin Gabriel", risks
    if "/cards/" in path and "card_back" in name:
        return "CC0 底图 / 项目内牌背", risks
    if name in {"baize-green.jpg", "rosewood-edge.jpg"}:
        return "CC0 · Poly Haven", risks
    if "/fonts/" in path:
        return "SIL Open Font License 1.1", risks
    if "/chips/" in path:
        return "项目内程序化生成", risks
    if "/animation/" in path:
        return "项目内生成", risks
    if path.startswith("desktop/"):
        return "项目内绘制", risks
    if "/avatars/" in path:
        return "用户提供 / 项目内加工", risks
    if name == "cigarette-pack.png":
        risks.append("包含真实烟酒品牌，公开发布前必须替换")
        return "用户提供，发布风险", risks
    if name == "cigarette-pack-handdrawn.png":
        risks.append("未进入正式运行路径，公开前需确认来源")
        return "用户提供，待确认", risks
    return "项目内素材 / 需按来源文档确认", risks


def collect_code_text() -> str:
    """合并运行代码文本，用于检查素材文件是否被直接引用。"""
    chunks = []
    for base in [ROOT / "game", ROOT / "desktop"]:
        for path in base.rglob("*"):
            if path.is_file() and path.suffix.lower() in CODE_EXTENSIONS:
                try:
                    chunks.append(path.read_text(encoding="utf-8"))
                except UnicodeDecodeError:
                    continue
    return "\n".join(chunks)


def resolve_reference(reference: str) -> Path:
    """把代码中的相对路径归一化为项目根目录下的路径。"""
    clean = reference.split("?", 1)[0].split("#", 1)[0]
    marker = clean.find("assets/")
    if marker < 0:
        marker = clean.find("desktop/")
    if marker < 0:
        return ROOT / clean
    return ROOT / clean[marker:]


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    files = []
    for base in SCAN_ROOTS:
        for path in base.rglob("*"):
            if path.is_file() and path.suffix.lower() in ART_EXTENSIONS:
                files.append(path)
    files.extend(path for path in EXTRA_FILES if path.is_file())
    files = sorted(set(files), key=lambda path: path.as_posix().lower())

    code_text = collect_code_text()
    referenced_paths = set()
    missing_references = []
    for match in ASSET_PATH_RE.finditer(code_text):
        reference = match.group(1).replace("\\", "/")
        target = resolve_reference(reference)
        relative = target.relative_to(ROOT).as_posix()
        if target.exists():
            referenced_paths.add(relative)
        elif relative not in {item["path"] for item in missing_references}:
            missing_references.append({
                "path": relative,
                "reference": match.group(0),
            })

    items = []
    hashes = defaultdict(list)
    for path in files:
        relative = path.relative_to(ROOT).as_posix()
        name = path.name
        category, subtype = category_for(relative)
        archive, reference_asset = is_archive_or_reference(relative)
        license_name, license_risks = license_for(relative, name)
        digest = sha256(path)
        hashes[digest].append(relative)
        details = image_details(path)
        direct_references = code_text.count(name)
        dynamic_runtime = bool(CARD_FACE_RE.match(name)) or bool(
            re.match(r"card_back-members-band-(?:forest|graphite|navy|oxblood)\.svg$", name)
        )
        runtime = relative in referenced_paths or direct_references > 0 or dynamic_runtime
        if archive:
            status = "archive"
        elif reference_asset:
            status = "reference"
        elif runtime:
            status = "runtime"
        else:
            status = "unused"

        preview = "../../" + relative
        if category == "animation" and path.suffix.lower() in {".mp4", ".webm"}:
            stem = path.stem
            poster = path.with_name(stem + "-poster.jpg")
            if poster.exists():
                preview = "../../" + poster.relative_to(ROOT).as_posix()
        if path.suffix.lower() == ".ico" and (ROOT / "desktop/app-icon.png").exists():
            preview = "../../desktop/app-icon.png"

        font_family = None
        if category == "fonts" and name in FONT_FAMILIES:
            font_family = FONT_FAMILIES[name][0]

        warnings = list(license_risks)
        if status == "unused":
            warnings.append("代码中未找到直接引用")
        if archive:
            warnings.append("备份或历史文件")
        if path.stat().st_size >= 2 * 1024 * 1024:
            warnings.append("单文件超过 2 MB")

        items.append({
            "id": relative,
            "path": relative,
            "name": name,
            "category": category,
            "subtype": subtype,
            "kind": resource_kind(path),
            "preview": preview,
            "size": path.stat().st_size,
            "modified": datetime.fromtimestamp(
                path.stat().st_mtime
            ).astimezone().isoformat(timespec="seconds"),
            "hash": digest,
            "references": direct_references,
            "runtime": runtime,
            "archive": archive,
            "status": status,
            "fontFamily": font_family,
            "license": license_name,
            "warnings": warnings,
            **details,
        })

    duplicate_groups = [
        group for group in hashes.values() if len(group) > 1
    ]
    duplicate_members = {
        path for group in duplicate_groups for path in group
    }
    for item in items:
        if item["path"] in duplicate_members:
            item["warnings"].append("存在完全相同的重复文件")
            item["duplicate"] = True
            item["duplicatePeers"] = next(
                group for group in duplicate_groups if item["path"] in group
            )
        else:
            item["duplicate"] = False
            item["duplicatePeers"] = []

    status_counts = Counter(item["status"] for item in items)
    category_counts = Counter(item["category"] for item in items)
    missing_references.sort(key=lambda item: item["path"])
    payload = {
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "items": items,
        "missingReferences": missing_references,
        "duplicateGroups": duplicate_groups,
        "summary": {
            "total": len(items),
            "totalBytes": sum(item["size"] for item in items),
            "runtime": status_counts["runtime"],
            "unused": status_counts["unused"],
            "archive": status_counts["archive"],
            "reference": status_counts["reference"],
            "duplicateGroups": len(duplicate_groups),
            "missingReferences": len(missing_references),
            "categories": dict(category_counts),
        },
    }
    manifest_json = json.dumps(payload, ensure_ascii=False, indent=2)
    (OUTPUT / "manifest.json").write_text(manifest_json, encoding="utf-8")
    (OUTPUT / "manifest.js").write_text(
        "/* 由 tools/build-art-asset-manager-data.py 自动生成。 */\n"
        "window.ART_ASSET_MANIFEST = "
        + manifest_json
        + ";\n",
        encoding="utf-8",
    )
    print(json.dumps(payload["summary"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
