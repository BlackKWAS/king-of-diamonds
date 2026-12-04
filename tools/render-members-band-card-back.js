const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const {
  chromium,
} = require(
  "C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright"
);
const sharp = require(
  "C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp"
);

const root = path.resolve(__dirname, "..");
const cardsDirectory = path.join(root, "assets", "cards");
const conceptsDirectory = path.join(root, "artifacts", "card-back-concepts");

const palettes = {
  navy: {
    label: "筹码蓝",
    top: "#2E4D8F",
    bottom: "#2E4D8F",
  },
  oxblood: {
    label: "筹码红",
    top: "#8A2638",
    bottom: "#8A2638",
  },
  forest: {
    label: "墨绿",
    top: "#315F4C",
    bottom: "#143428",
  },
  graphite: {
    label: "石墨",
    top: "#47545A",
    bottom: "#202A30",
  },
};

function cardBackSvg(palette) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="750" height="1050" viewBox="0 0 750 1050">
  <defs>
    <linearGradient id="band" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${palette.top}"/>
      <stop offset="1" stop-color="${palette.bottom}"/>
    </linearGradient>
    <pattern id="diamondGrid" width="88" height="112" patternUnits="userSpaceOnUse"
             patternTransform="translate(67 21)">
      <path d="M44 0 88 56 44 112 0 56Z"
            fill="none" stroke="#637A82" stroke-width="2.2" opacity=".36"/>
    </pattern>
    <clipPath id="cardClip">
      <rect width="750" height="1050" rx="38"/>
    </clipPath>
  </defs>

  <g clip-path="url(#cardClip)">
    <!-- 白底占绝大多数；菱形网格只作为疏朗的印刷纹理。 -->
    <rect width="750" height="1050" fill="#F5F2E9"/>
    <rect x="52" y="52" width="646" height="946" rx="22"
          fill="url(#diamondGrid)"/>

    <rect x="52" y="52" width="646" height="946" rx="22"
          fill="none" stroke="${palette.top}" stroke-width="3" opacity=".92"/>

    <!-- 单色横带固定在中线；所有配色都保持同一块白色主体。 -->
    <rect x="52" y="424" width="646" height="202" fill="url(#band)"/>
    <path d="M52 422h646M52 628h646" stroke="#A9B7BB" stroke-width="2"/>

    <text x="375" y="540" text-anchor="middle"
          fill="#F4EEE2"
          font-family="Georgia, 'Times New Roman', serif"
          font-size="46"
          font-weight="600"
          letter-spacing="5">KING OF DIAMONDS</text>
    <path d="M315 565h120" stroke="#F1ECE1" stroke-width="3"
          stroke-linecap="round" opacity=".88"/>

    <!-- 上下只保留一组短线和小菱形，避免回到复杂花纹。 -->
    <path d="M294 210h162M334 222h82" stroke="#7F949A" stroke-width="2"
          stroke-linecap="round" opacity=".56"/>
    <path d="M375 186 389 202 375 220 361 202Z" fill="${palette.top}"/>
    <path d="M294 828h162M334 840h82" stroke="#7F949A" stroke-width="2"
          stroke-linecap="round" opacity=".56"/>
    <path d="M375 834 389 850 375 868 361 850Z" fill="${palette.top}"/>
  </g>

</svg>`;
}

function previewHtml() {
  const cards = Object.entries(palettes).map(([key, palette]) => `
    <article class="card">
      <img src="../../assets/cards/card_back-members-band-${key}.svg"
           alt="${palette.label}牌背">
      <div><b>${palette.label}</b><span>${key.toUpperCase()}</span></div>
    </article>
  `).join("");
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>Members Band 白底牌背配色</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      overflow: hidden;
      background:
        radial-gradient(circle at 50% 30%, rgba(91, 143, 154, .23), transparent 42%),
        radial-gradient(ellipse at center, #14364b 0%, #071c2c 58%, #030b13 100%);
      color: #e8efed;
      font-family: "Segoe UI", "Microsoft YaHei", sans-serif;
    }
    main { width: 1600px; height: 1000px; padding: 46px 64px; }
    header { display: flex; align-items: end; justify-content: space-between; }
    h1 {
      margin: 0;
      font: 56px/1.05 Georgia, "Times New Roman", serif;
      font-weight: 500;
    }
    header p { margin: 9px 0 0; color: #a9c1c5; font-size: 16px; }
    .badge {
      padding: 8px 12px;
      border: 1px solid rgba(126, 210, 189, .55);
      border-radius: 999px;
      color: #7ed2bd;
      font-size: 12px;
      letter-spacing: .12em;
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 27px;
      margin-top: 34px;
    }
    .card {
      padding: 23px;
      border: 1px solid rgba(164, 195, 200, .27);
      border-radius: 9px;
      background: rgba(7, 23, 34, .58);
      text-align: center;
    }
    .card img {
      width: 292px;
      height: 409px;
      filter: drop-shadow(0 22px 25px rgba(0, 0, 0, .48));
    }
    .card div {
      display: flex;
      justify-content: space-between;
      margin-top: 17px;
      color: #e6efed;
      font-size: 15px;
    }
    .card span { color: #8fa9ae; font-size: 11px; letter-spacing: .12em; }
  </style>
</head>
<body>
  <main>
    <header>
      <div>
        <h1>Members Band · Ivory</h1>
        <p>白底占大面积，中央横带使用单色；四种配色只改变横带色相。</p>
      </div>
      <div class="badge">CARD BACK COLORWAYS</div>
    </header>
    <section class="cards">${cards}</section>
  </main>
</body>
</html>`;
}

async function renderCardBack(browser, svgPath, pngPath) {
  const page = await browser.newPage({
    viewport: { width: 750, height: 1050 },
    deviceScaleFactor: 1,
  });
  await page.goto(pathToFileURL(svgPath).href, { waitUntil: "load" });
  await page.screenshot({
    path: pngPath,
    omitBackground: true,
    clip: { x: 0, y: 0, width: 750, height: 1050 },
  });
  await page.close();
}

async function main() {
  await fs.promises.mkdir(conceptsDirectory, { recursive: true });
  const backupPath = path.join(
    conceptsDirectory,
    "backup-before-white-majority-2026-10-27.png"
  );
  const formalPngPath = path.join(cardsDirectory, "card_back.png");
  if (!fs.existsSync(backupPath)) {
    await fs.promises.copyFile(formalPngPath, backupPath);
  }

  for (const [key, palette] of Object.entries(palettes)) {
    const svgPath = path.join(
      cardsDirectory,
      `card_back-members-band-${key}.svg`
    );
    await fs.promises.writeFile(svgPath, cardBackSvg(palette), "utf8");
  }

  const previewPath = path.join(conceptsDirectory, "members-band-ivory-preview.html");
  await fs.promises.writeFile(previewPath, previewHtml(), "utf8");

  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const navySvg = path.join(cardsDirectory, "card_back-members-band-navy.svg");
    const previewPng = path.join(conceptsDirectory, "members-band-navy-v2.png");
    await renderCardBack(browser, navySvg, previewPng);
    await sharp(previewPng).toFile(formalPngPath);
    await sharp(previewPng)
      .resize(180, 252, { fit: "fill" })
      .png()
      .toFile(path.join(conceptsDirectory, "members-band-navy-v2-180.png"));
    await sharp(previewPng)
      .resize(96, 134, { fit: "fill" })
      .png()
      .toFile(path.join(conceptsDirectory, "members-band-navy-v2-96.png"));
    await sharp(previewPng)
      .resize(48, 67, { fit: "fill" })
      .png()
      .toFile(path.join(conceptsDirectory, "members-band-navy-v2-48.png"));

    const page = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
      deviceScaleFactor: 1,
    });
    await page.goto(pathToFileURL(previewPath).href, { waitUntil: "load" });
    await page.screenshot({
      path: path.join(conceptsDirectory, "members-band-ivory-preview.png"),
    });
    await page.close();
  } finally {
    await browser.close();
  }

  console.log("已生成白底单色横带牌背、四种配色与设置预览图。");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
