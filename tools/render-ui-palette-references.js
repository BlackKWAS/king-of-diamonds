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
const outputDirectory = path.join(root, "artifacts", "ui-palette-reference");

const themes = [
  {
    key: "sapphire",
    name: "蓝宝石会员室",
    tagline: "更清透的冷蓝玻璃与薄荷行动色",
    colors: ["#061725", "#102B3D", "#7FA7B5", "#123F37", "#5ADBB5", "#EDF3F1"],
    labels: ["INK", "GLASS", "STEEL", "FELT", "ACTION", "PAPER"],
    css: `
      body.casino-body.texas-holdem {
        background:
          repeating-linear-gradient(90deg, rgba(123,177,193,.055) 0 1px, transparent 1px 25vw),
          radial-gradient(ellipse at 50% 22%, rgba(76,142,167,.26), transparent 43%),
          radial-gradient(ellipse at center, #0b293e 0%, #061827 60%, #020910 100%);
      }
      .texas-holdem .casino-felt {
        background: linear-gradient(145deg, rgba(191,213,216,.34), #365665 24%, #0b2230 76%, #030b11);
      }
      .texas-holdem .casino-felt::after {
        background:
          radial-gradient(ellipse at 50% 34%, rgba(89,189,177,.13), rgba(18,71,63,.58) 54%, rgba(4,27,31,.97) 100%),
          linear-gradient(180deg, rgba(28,76,70,.72), rgba(8,35,35,.95)),
          url("../../assets/ui/baize-green.jpg") center / 390px 390px;
      }
      .texas-holdem .shared-actions,
      .texas-holdem .shared-settings-panel {
        border-color: rgba(144,184,197,.58);
        background: linear-gradient(145deg, rgba(15,45,65,.98), rgba(3,15,25,.99));
      }
      .texas-holdem .shared-action-kicker,
      .texas-holdem .shared-status-card .shared-pot-side {
        color: #72ddbe;
      }
      .texas-holdem .shared-action-head::before,
      .texas-holdem .shared-back-gauge::after {
        background: #5adbb5;
      }
      .texas-holdem .shared-bet-action .shared-drag-bet {
        border-color: rgba(105,222,187,.72);
        background: linear-gradient(180deg, #2e7668, #174e45);
      }
      .texas-holdem .shared-actions > button.call {
        border-color: rgba(112,181,217,.72);
        background: linear-gradient(180deg, #285d7a, #14364b);
      }
    `,
  },
  {
    key: "smoked-steel",
    name: "烟熏银灰",
    tagline: "压低蓝色，强调中性金属与桌面层次",
    colors: ["#0A1116", "#1B252B", "#A8B2B4", "#183A2F", "#8BD9BC", "#F1F2ED"],
    labels: ["INK", "GLASS", "STEEL", "FELT", "ACTION", "PAPER"],
    css: `
      body.casino-body.texas-holdem {
        background:
          repeating-linear-gradient(90deg, rgba(170,188,190,.05) 0 1px, transparent 1px 25vw),
          radial-gradient(ellipse at 50% 23%, rgba(124,143,144,.19), transparent 43%),
          radial-gradient(ellipse at center, #19272e 0%, #091318 62%, #030608 100%);
      }
      .texas-holdem .casino-header h1 {
        background: linear-gradient(180deg, #ffffff 0%, #d9dfdc 50%, #8c9998 100%);
        -webkit-background-clip: text;
        background-clip: text;
      }
      .texas-holdem .casino-felt {
        background: linear-gradient(145deg, rgba(210,218,216,.38), #596568 22%, #1a292f 72%, #050b0e);
      }
      .texas-holdem .casino-felt::after {
        background:
          radial-gradient(ellipse at 50% 34%, rgba(105,166,139,.12), rgba(19,65,50,.57) 54%, rgba(5,28,24,.97) 100%),
          linear-gradient(180deg, rgba(27,66,54,.72), rgba(8,30,27,.95)),
          url("../../assets/ui/baize-green.jpg") center / 390px 390px;
      }
      .texas-holdem .shared-actions,
      .texas-holdem .shared-settings-panel {
        border-color: rgba(176,193,195,.62);
        background: linear-gradient(145deg, rgba(29,40,45,.98), rgba(7,15,19,.99));
      }
      .texas-holdem .shared-action-kicker,
      .texas-holdem .shared-status-card .shared-pot-side {
        color: #9ddeca;
      }
      .texas-holdem .shared-action-head::before,
      .texas-holdem .shared-back-gauge::after {
        background: #8bd9bc;
      }
      .texas-holdem .shared-bet-action .shared-drag-bet {
        border-color: rgba(137,216,194,.68);
        background: linear-gradient(180deg, #3b7568, #21483f);
      }
      .texas-holdem .shared-actions > button.call {
        border-color: rgba(174,197,201,.65);
        background: linear-gradient(180deg, #354851, #1b2930);
      }
    `,
  },
  {
    key: "noir-jade",
    name: "黑曜翡翠",
    tagline: "最暗、最私密的夜场方向，绿色作为唯一高光",
    colors: ["#030A0C", "#0C2423", "#96AAA5", "#0B392B", "#63E3B1", "#F4EFE2"],
    labels: ["INK", "GLASS", "STEEL", "FELT", "ACTION", "PAPER"],
    css: `
      body.casino-body.texas-holdem {
        background:
          repeating-linear-gradient(90deg, rgba(105,158,143,.05) 0 1px, transparent 1px 25vw),
          radial-gradient(ellipse at 50% 24%, rgba(55,129,105,.2), transparent 44%),
          radial-gradient(ellipse at center, #0a2422 0%, #051311 62%, #010505 100%);
      }
      .texas-holdem .casino-header h1 {
        background: linear-gradient(180deg, #fbfffb 0%, #d6e4de 52%, #809b90 100%);
        -webkit-background-clip: text;
        background-clip: text;
      }
      .texas-holdem .casino-felt {
        background: linear-gradient(145deg, rgba(180,200,190,.32), #3e544e 22%, #132923 74%, #030c09);
      }
      .texas-holdem .casino-felt::after {
        background:
          radial-gradient(ellipse at 50% 34%, rgba(101,213,174,.14), rgba(13,70,54,.6) 54%, rgba(3,25,20,.98) 100%),
          linear-gradient(180deg, rgba(18,68,52,.75), rgba(5,31,25,.96)),
          url("../../assets/ui/baize-green.jpg") center / 390px 390px;
      }
      .texas-holdem .shared-actions,
      .texas-holdem .shared-settings-panel {
        border-color: rgba(139,166,155,.58);
        background: linear-gradient(145deg, rgba(13,42,38,.98), rgba(2,12,12,.99));
      }
      .texas-holdem .shared-action-kicker,
      .texas-holdem .shared-status-card .shared-pot-side {
        color: #7ce8bd;
      }
      .texas-holdem .shared-action-head::before,
      .texas-holdem .shared-back-gauge::after {
        background: #63e3b1;
      }
      .texas-holdem .shared-bet-action .shared-drag-bet {
        border-color: rgba(106,231,185,.7);
        background: linear-gradient(180deg, #307866, #164d40);
      }
      .texas-holdem .shared-actions > button.call {
        border-color: rgba(137,181,165,.6);
        background: linear-gradient(180deg, #27473f, #142b26);
      }
    `,
  },
];

function boardSvg() {
  const rowHeight = 548;
  const rows = themes.map((theme, index) => {
    const top = 132 + index * rowHeight;
    const swatches = theme.colors.map((color, colorIndex) => {
      const x = 980 + colorIndex * 92;
      return `
        <rect x="${x}" y="${top + 235}" width="58" height="58" rx="5"
              fill="${color}" stroke="rgba(230,240,238,.36)"/>
        <text x="${x + 29}" y="${top + 316}" text-anchor="middle"
              fill="#8fa7aa" font-family="Arial, sans-serif"
              font-size="10" letter-spacing="1">${theme.labels[colorIndex]}</text>
        <text x="${x + 29}" y="${top + 333}" text-anchor="middle"
              fill="#b7c8c9" font-family="Arial, sans-serif"
              font-size="9">${color}</text>
      `;
    }).join("");
    return `
      <g>
        <rect x="42" y="${top - 26}" width="1720" height="514" rx="13"
              fill="#091b28" stroke="rgba(157,190,195,.24)"/>
        <text x="900" y="${top + 60}" fill="#f0f5f2"
              font-family="Microsoft YaHei, Segoe UI, sans-serif"
              font-size="32" font-weight="600">${theme.name}</text>
        <text x="900" y="${top + 99}" fill="#90abb0"
              font-family="Microsoft YaHei, Segoe UI, sans-serif"
              font-size="16">${theme.tagline}</text>
        ${swatches}
      </g>
    `;
  }).join("");
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1800">
      <rect width="1800" height="1800" fill="#041019"/>
      <text x="54" y="70" fill="#f2f5f1"
            font-family="Georgia, serif" font-size="38">UI Palette References</text>
      <text x="54" y="103" fill="#9cb4b7"
            font-family="Microsoft YaHei, Segoe UI, sans-serif"
            font-size="15">同一牌桌布局 · 三套冷色会员室方向 · 用游戏截图直接比较</text>
      ${rows}
    </svg>
  `;
}

async function main() {
  await fs.promises.mkdir(outputDirectory, { recursive: true });
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
      deviceScaleFactor: 1,
    });
    await page.addInitScript(() => {
      window.__SMOKE__ = true;
      window.__SMOKE_PAUSE_AI__ = true;
    });
    await page.goto(
      pathToFileURL(path.resolve(
        root,
        "game",
        "texas-holdem",
        "index.html"
      )).href,
      { waitUntil: "load" }
    );
    await page.waitForFunction(() => !!window.__casinoGame);
    await page.evaluate(() => window.__casinoGame.startHand());
    await page.waitForTimeout(450);
    await page.evaluate(() => {
      const game = window.__casinoGame;
      game.phase = 'preflop';
      game.actingSeat = 0;
      game.players[0].folded = false;
      game.players[0].allIn = false;
      game.render();
      game.ui.togglePlayerActionMenu(true);
    });

    const screenshots = [];
    for (const theme of themes) {
      await page.evaluate(css => {
        document.getElementById('palette-preview-style')?.remove();
        const style = document.createElement('style');
        style.id = 'palette-preview-style';
        style.textContent = css;
        document.head.appendChild(style);
      }, theme.css);
      await page.waitForTimeout(100);
      const imagePath = path.join(outputDirectory, `${theme.key}.png`);
      await page.screenshot({ path: imagePath });
      screenshots.push(imagePath);
    }
    await page.close();

    const composites = [];
    for (let index = 0; index < screenshots.length; index++) {
      const top = 132 + index * 548;
      const thumbnail = await sharp(screenshots[index])
        .resize(780, 488, { fit: "cover" })
        .toBuffer();
      composites.push({ input: thumbnail, left: 58, top: top - 9 });
    }

    await sharp(Buffer.from(boardSvg()))
      .composite(composites)
      .png()
      .toFile(path.join(outputDirectory, "ui-palette-reference-board.png"));
  } finally {
    await browser.close();
  }
  console.log("已生成三套 UI 配色参考与对比总览。");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
