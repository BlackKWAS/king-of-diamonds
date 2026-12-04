const fs = require("node:fs");
const path = require("node:path");
const sharp = require(
  "C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp"
);

const root = path.resolve(__dirname, "..");
const chipDirectory = path.join(root, "assets", "ui", "chips");
const outputDirectory = path.join(root, "artifacts", "chip-palette-reference");
const sourceBackupDirectory = path.join(
  root,
  "artifacts",
  "pokerchip-candidate",
  "backup-before-palette-b-2026-10-27"
);

const palettes = [
  {
    key: "members-club",
    title: "会员俱乐部",
    subtitle: "MUTED JEWEL · 最贴合当前牌桌",
    marking: "#EFE4D1",
    colors: ["#2E6673", "#275B46", "#722534", "#22272C", "#5B1665"],
  },
  {
    key: "heritage",
    title: "经典牌室",
    subtitle: "HERITAGE · 更清楚的面额区分",
    marking: "#F1E8D8",
    colors: ["#2E4D8F", "#176347", "#8A2638", "#171A1D", "#5B1665"],
  },
  {
    key: "nocturne",
    title: "夜色金属",
    subtitle: "NOCTURNE · 更冷、更克制的暗色组",
    marking: "#DCE2DF",
    colors: ["#1F5660", "#425B3D", "#682735", "#2A3035", "#5B1665"],
  },
];

const sourceFiles = [
  "chip-cyan-10.png",
  "chip-green-20.png",
  "chip-blue-50.png",
  "chip-black-100.png",
  "chip-purple-500.png",
];

function hexToRgb(hex) {
  const value = hex.replace("#", "");
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function recolorChip(data, info, targetHex, markingHex) {
  const target = hexToRgb(targetHex);
  const marking = hexToRgb(markingHex);

  for (let offset = 0; offset < data.length; offset += 4) {
    const alpha = data[offset + 3];
    if (alpha === 0) continue;

    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    const luminance = (red + green + blue) / 3;
    const isMark = max - min < 24 && max > 92;
    const color = isMark ? marking : target;
    const lightFactor = isMark
      ? 0.82 + Math.min(1, luminance / 235) * 0.18
      : 0.86 + Math.min(1, luminance / 230) * 0.18;

    data[offset] = Math.min(255, Math.round(color[0] * lightFactor));
    data[offset + 1] = Math.min(255, Math.round(color[1] * lightFactor));
    data[offset + 2] = Math.min(255, Math.round(color[2] * lightFactor));
  }
}

async function makeChip(sourceName, targetHex, markingHex, outputPath) {
  if (sourceName === "chip-purple-500.png") {
    await sharp(path.join(chipDirectory, sourceName))
      .resize(190, 190, { fit: "contain" })
      .png()
      .toFile(outputPath);
    return;
  }

  const backupSource = path.join(sourceBackupDirectory, sourceName);
  const sourcePath = fs.existsSync(backupSource)
    ? backupSource
    : path.join(chipDirectory, sourceName);
  const { data, info } = await sharp(sourcePath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  recolorChip(data, info, targetHex, markingHex);
  await sharp(data, { raw: info })
    .resize(190, 190, { fit: "contain" })
    .png()
    .toFile(outputPath);
}

async function main() {
  await fs.promises.mkdir(outputDirectory, { recursive: true });
  const rows = [];
  const denominations = ["10", "20", "50", "100", "500"];

  for (let rowIndex = 0; rowIndex < palettes.length; rowIndex++) {
    const palette = palettes[rowIndex];
    const paletteDirectory = path.join(outputDirectory, palette.key);
    await fs.promises.mkdir(paletteDirectory, { recursive: true });

    const rowChips = [];
    for (let index = 0; index < sourceFiles.length; index++) {
      const chipPath = path.join(
        paletteDirectory,
        `chip-${denominations[index]}.png`
      );
      await makeChip(
        sourceFiles[index],
        palette.colors[index],
        palette.marking,
        chipPath
      );
      rowChips.push(chipPath);
    }
    rows.push({ palette, chips: rowChips });
  }

  const width = 1800;
  const height = 1080;
  const rowTop = [164, 466, 768];
  const composites = [];
  const labels = [];

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const top = rowTop[rowIndex];
    const { palette, chips } = rows[rowIndex];
    labels.push(`
      <rect x="48" y="${top - 38}" width="1704" height="264"
            rx="16" fill="#0b2434" stroke="rgba(173,201,205,.28)"/>
      <text x="78" y="${top + 34}" fill="#eef4f2"
            font-family="Microsoft YaHei, Segoe UI, sans-serif"
            font-size="32" font-weight="600">${palette.title}</text>
      <text x="78" y="${top + 70}" fill="#80cdb9"
            font-family="Segoe UI, sans-serif"
            font-size="14" letter-spacing="2">${palette.subtitle}</text>
    `);

    for (let index = 0; index < chips.length; index++) {
      const x = 430 + index * 258;
      composites.push({ input: chips[index], left: x, top: top - 10 });
      labels.push(`
        <text x="${x + 95}" y="${top + 220}" text-anchor="middle"
              fill="#e8efed" font-family="Segoe UI, sans-serif"
              font-size="20" font-weight="700">${denominations[index]}</text>
        <text x="${x + 95}" y="${top + 246}" text-anchor="middle"
              fill="#8fa9ae" font-family="Segoe UI, sans-serif"
              font-size="13" letter-spacing="1">${palette.colors[index].toUpperCase()}</text>
      `);
    }
  }

  const overlay = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="${width}" height="${height}" fill="#05131e"/>
      <rect x="48" y="38" width="1704" height="86" rx="12"
            fill="rgba(13,43,59,.72)" stroke="rgba(164,195,200,.25)"/>
      <text x="78" y="82" fill="#f1f5f2"
            font-family="Georgia, 'Times New Roman', serif"
            font-size="34">Chip Color References</text>
      <text x="78" y="108" fill="#9bb5b8"
            font-family="Microsoft YaHei, Segoe UI, sans-serif"
            font-size="15">平面造型不变 · 白色标记统一为象牙或冷银 · 500 深皇家紫保持不变</text>
      ${labels.join("")}
    </svg>
  `);

  await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: "#05131e",
    },
  })
    .composite([{ input: overlay }, ...composites])
    .png()
    .toFile(path.join(outputDirectory, "chip-color-references.png"));

  console.log(path.join(outputDirectory, "chip-color-references.png"));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
