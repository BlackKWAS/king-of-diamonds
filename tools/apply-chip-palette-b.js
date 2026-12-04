const fs = require("node:fs");
const path = require("node:path");
const sharp = require(
  "C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp"
);

const root = path.resolve(__dirname, "..");
const assetDirectory = path.join(root, "assets", "ui", "chips");
const candidateDirectory = path.join(
  root,
  "artifacts",
  "pokerchip-candidate",
  "palette-b"
);
const backupDirectory = path.join(
  root,
  "artifacts",
  "pokerchip-candidate",
  "backup-before-palette-b-2026-10-27"
);
const flatPurpleSource = path.join(
  root,
  "artifacts",
  "pokerchip-candidate",
  "backup-before-premium-recolor-2026-10-27.png"
);

const chips = [
  {
    file: "chip-cyan-10.png",
    target: "#2E4D8F",
  },
  {
    file: "chip-green-20.png",
    target: "#176347",
  },
  {
    file: "chip-blue-50.png",
    target: "#8A2638",
  },
  {
    file: "chip-black-100.png",
    target: "#171A1D",
  },
  {
    file: "chip-purple-500.png",
    target: "#5B1665",
    source: flatPurpleSource,
  },
];

function rgb(hex) {
  const value = hex.replace("#", "");
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ];
}

function findSourceBase(data) {
  const saturated = [];
  const dark = [];
  for (let offset = 0; offset < data.length; offset += 4) {
    if (data[offset + 3] < 220) continue;
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    const maximum = Math.max(red, green, blue);
    const minimum = Math.min(red, green, blue);
    if (maximum - minimum > 40) saturated.push([red, green, blue]);
    if (maximum < 70) dark.push([red, green, blue]);
  }
  const samples = saturated.length ? saturated : dark;
  const channels = [0, 0, 0];
  for (const sample of samples) {
    channels[0] += sample[0];
    channels[1] += sample[1];
    channels[2] += sample[2];
  }
  return channels.map(channel => channel / Math.max(1, samples.length));
}

function recolor(data, info, targetHex) {
  const target = rgb(targetHex);
  const marking = rgb("#EFE4D1");
  const sourceBase = findSourceBase(data);
  const sourceMark = [236, 236, 236];
  const sourceVector = sourceMark.map((value, index) =>
    sourceBase[index] - value
  );
  const targetVector = marking.map((value, index) =>
    target[index] - value
  );
  const divisor = sourceVector.reduce(
    (sum, value) => sum + value * value,
    0
  ) || 1;

  for (let offset = 0; offset < data.length; offset += 4) {
    if (data[offset + 3] === 0) continue;
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    const coverage = Math.max(0, Math.min(1, (
      (red - sourceMark[0]) * sourceVector[0] +
      (green - sourceMark[1]) * sourceVector[1] +
      (blue - sourceMark[2]) * sourceVector[2]
    ) / divisor));
    data[offset] = Math.round(
      marking[0] + targetVector[0] * coverage
    );
    data[offset + 1] = Math.round(
      marking[1] + targetVector[1] * coverage
    );
    data[offset + 2] = Math.round(
      marking[2] + targetVector[2] * coverage
    );
  }
}

async function main() {
  await fs.promises.mkdir(candidateDirectory, { recursive: true });
  await fs.promises.mkdir(backupDirectory, { recursive: true });

  for (const chip of chips) {
    const assetPath = path.join(assetDirectory, chip.file);
    const backupPath = path.join(backupDirectory, chip.file);
    if (!fs.existsSync(backupPath)) {
      await fs.promises.copyFile(assetPath, backupPath);
    }

    const sourcePath =
      chip.source && fs.existsSync(chip.source) ? chip.source : backupPath;
    const { data, info } = await sharp(sourcePath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    recolor(data, info, chip.target);

    await sharp(data, { raw: info })
      .png({ compressionLevel: 9 })
      .toFile(path.join(candidateDirectory, chip.file));
    console.log(path.join(candidateDirectory, chip.file));
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
