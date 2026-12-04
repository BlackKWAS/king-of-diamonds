const fs = require("node:fs");
const path = require("node:path");
const sharp = require(
  "C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp"
);

const root = path.resolve(__dirname, "..");
const assetPath = path.join(root, "assets", "ui", "chips", "chip-purple-500.png");
const candidateDirectory = path.join(root, "artifacts", "pokerchip-candidate");
const candidatePath = path.join(
  candidateDirectory,
  "chip-purple-premium-flat.png"
);
const backupPath = path.join(
  candidateDirectory,
  "backup-before-premium-recolor-2026-10-27.png"
);

function mix(from, to, amount) {
  return from.map((channel, index) =>
    Math.round(channel + (to[index] - channel) * amount)
  );
}

function tintPremiumPurple(data, info) {
  const center = [105, 28, 121];
  const middle = [73, 16, 87];
  const edge = [43, 7, 56];
  const { width, height } = info;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const red = data[offset];
      const green = data[offset + 1];
      const blue = data[offset + 2];
      const alpha = data[offset + 3];
      if (alpha === 0) continue;

      const purple =
        red > 55 &&
        blue > 55 &&
        blue > green * 1.35 &&
        red > green * 1.15;

      if (purple) {
        const distance = Math.hypot(x - width / 2, y - height / 2);
        const progress = Math.min(1, Math.max(0, (distance - 52) / 170));
        const color =
          progress < 0.5
            ? mix(center, middle, progress * 2)
            : mix(middle, edge, (progress - 0.5) * 2);

        // 左上角保持很轻的明暗变化，但不增加高光或立体厚度。
        const lift = Math.max(
          0,
          1 - Math.hypot(x - 184, y - 176) / 330
        ) * 9;
        data[offset] = Math.min(255, color[0] + lift);
        data[offset + 1] = Math.min(255, color[1] + lift * 0.55);
        data[offset + 2] = Math.min(255, color[2] + lift * 0.7);
      } else {
        const light =
          red > 140 &&
          green > 140 &&
          blue > 140 &&
          Math.max(red, green, blue) - Math.min(red, green, blue) < 42;
        if (light) {
          // 把冷白印刷标记轻微调成象牙色，统一上一版的高级配色。
          data[offset] = Math.round(red * 0.99);
          data[offset + 1] = Math.round(green * 0.94);
          data[offset + 2] = Math.round(blue * 0.85);
        }
      }
    }
  }
}

async function main() {
  await fs.promises.mkdir(candidateDirectory, { recursive: true });
  if (!fs.existsSync(backupPath)) {
    await fs.promises.copyFile(assetPath, backupPath);
  }

  const { data, info } = await sharp(assetPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  tintPremiumPurple(data, info);

  // 金色内环是平面细线，不增加金属高光或 3D 边缘。
  const goldRing = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
      <circle cx="256" cy="256" r="174"
              fill="none" stroke="#B48A3A" stroke-width="3"/>
    </svg>
  `);

  await sharp(data, { raw: info })
    .composite([{ input: goldRing, blend: "over" }])
    .png({ compressionLevel: 9 })
    .toFile(candidatePath);

  console.log(candidatePath);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
