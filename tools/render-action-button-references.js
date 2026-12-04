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
const outputDirectory = path.join(root, "artifacts", "action-button-reference");

const themes = [
  {
    key: "member-glass",
    name: "会员玻璃",
    note: "冷静的蓝灰层级，只让加注成为绿色主按钮",
    colors: ["#0B2332", "#8CA8AE", "#E9DDD5", "#4A80A0", "#65D8B8"],
    labels: ["PANEL", "BORDER", "DANGER", "SECONDARY", "PRIMARY"],
    css: `
      .texas-holdem .shared-actions {
        border-color: rgba(150,183,190,.58);
        background: linear-gradient(145deg, rgba(15,42,57,.98), rgba(3,14,22,.99));
      }
      .texas-holdem .shared-actions > button.danger {
        color: #e7d8dc;
        border-color: rgba(177,133,143,.46);
        background: linear-gradient(180deg, rgba(43,50,56,.96), rgba(16,26,32,.98));
      }
      .texas-holdem .shared-actions > button.call {
        color: #edf7fb;
        border-color: rgba(115,169,195,.6);
        background: linear-gradient(180deg, #23516b, #122d3f);
      }
      .texas-holdem .shared-bet-action {
        border-color: rgba(129,164,172,.34);
        background: rgba(5,20,30,.72);
      }
      .texas-holdem .shared-bet-action .shared-drag-bet {
        color: #f3fbf8;
        border-color: rgba(111,224,191,.7);
        background: linear-gradient(180deg, #317969, #17483f);
      }
    `,
  },
  {
    key: "silver-minimal",
    name: "银灰极简",
    note: "按钮全部收成中性玻璃，只有加注用浅银高亮",
    colors: ["#141E23", "#AAB6B7", "#D7DEDB", "#8FA4A7", "#E7ECE7"],
    labels: ["PANEL", "BORDER", "TEXT", "SECONDARY", "PRIMARY"],
    css: `
      .texas-holdem .shared-actions {
        border-color: rgba(187,201,201,.62);
        background: linear-gradient(145deg, rgba(28,39,44,.98), rgba(6,12,15,.99));
        box-shadow: inset 0 0 0 1px rgba(255,255,255,.035), 0 24px 54px rgba(0,0,0,.72);
      }
      .texas-holdem .shared-action-kicker { color: #c5d0ce; }
      .texas-holdem .shared-action-head::before { background: #c5d0ce; }
      .texas-holdem .shared-actions > button.danger {
        color: #d7dedb;
        border-color: rgba(142,158,161,.48);
        background: transparent;
      }
      .texas-holdem .shared-actions > button.call {
        color: #f1f4f1;
        border-color: rgba(193,204,203,.66);
        background: rgba(43,54,58,.72);
      }
      .texas-holdem .shared-bet-action {
        border-color: rgba(175,190,191,.3);
        background: rgba(17,26,29,.72);
      }
      .texas-holdem .shared-bet-action .shared-drag-bet {
        color: #111a1e;
        border-color: rgba(239,243,239,.86);
        background: linear-gradient(180deg, #f3f5f0, #cbd4d0);
        box-shadow: 0 5px 16px rgba(0,0,0,.42);
      }
      .texas-holdem .shared-action-pot-dot {
        border-color: rgba(216,226,224,.7);
        background: #172125;
      }
    `,
  },
  {
    key: "sapphire-command",
    name: "蓝宝石指挥台",
    note: "加深蓝色主体，让可点击区域更像一体化仪表盘",
    colors: ["#0A2B42", "#75A6BB", "#F1DEE2", "#3A7899", "#63DFC0"],
    labels: ["PANEL", "BORDER", "DANGER", "SECONDARY", "PRIMARY"],
    css: `
      .texas-holdem .shared-actions {
        border-color: rgba(119,171,194,.74);
        background:
          radial-gradient(circle at 80% 0%, rgba(72,145,177,.17), transparent 36%),
          linear-gradient(145deg, rgba(10,45,67,.99), rgba(2,14,25,.99));
        box-shadow: inset 0 0 0 1px rgba(214,237,244,.045), 0 24px 58px rgba(0,0,0,.72);
      }
      .texas-holdem .shared-action-kicker { color: #65dbc1; }
      .texas-holdem .shared-actions > button.danger {
        color: #eadce0;
        border-color: rgba(180,135,145,.52);
        background: linear-gradient(180deg, rgba(49,66,78,.95), rgba(18,33,45,.98));
      }
      .texas-holdem .shared-actions > button.call {
        color: #f1fbff;
        border-color: rgba(113,185,218,.76);
        background: linear-gradient(180deg, #347ba0, #143e5b);
      }
      .texas-holdem .shared-bet-action {
        border-color: rgba(117,166,187,.4);
        background: rgba(4,25,39,.78);
      }
      .texas-holdem .shared-bet-action .shared-drag-bet {
        color: #f1fffb;
        border-color: rgba(119,237,204,.8);
        background: linear-gradient(180deg, #3f9e88, #1b5d50);
      }
      .texas-holdem .shared-action-pot-dot {
        border-color: rgba(136,200,212,.72);
        background: #092b3e;
      }
    `,
  },
  {
    key: "noir-jade",
    name: "黑曜翡翠",
    note: "接近纯黑的操作区，以细边框和单一薄荷色控制焦点",
    colors: ["#071411", "#607C73", "#D8CDD0", "#28443E", "#68E5B5"],
    labels: ["PANEL", "BORDER", "DANGER", "SECONDARY", "PRIMARY"],
    css: `
      .texas-holdem .shared-actions {
        border-color: rgba(117,145,134,.62);
        background: linear-gradient(145deg, rgba(10,31,27,.99), rgba(2,8,8,.99));
        box-shadow: inset 0 0 0 1px rgba(221,240,232,.035), 0 24px 54px rgba(0,0,0,.76);
      }
      .texas-holdem .shared-action-kicker { color: #71e7bb; }
      .texas-holdem .shared-action-head::before { background: #71e7bb; }
      .texas-holdem .shared-actions > button.danger {
        color: #dfd3d6;
        border-color: rgba(151,119,128,.48);
        background: rgba(12,20,21,.76);
      }
      .texas-holdem .shared-actions > button.call {
        color: #e2f2ed;
        border-color: rgba(109,154,141,.56);
        background: rgba(30,53,47,.74);
      }
      .texas-holdem .shared-bet-action {
        border-color: rgba(105,148,135,.36);
        background: rgba(4,17,15,.82);
      }
      .texas-holdem .shared-bet-action .shared-drag-bet {
        color: #f0fff8;
        border-color: rgba(112,235,188,.74);
        background: transparent;
        box-shadow: inset 0 0 0 1px rgba(112,235,188,.12);
      }
      .texas-holdem .shared-action-pot-dot {
        border-color: rgba(129,180,162,.72);
        background: #06120f;
      }
    `,
  },
];

function boardSvg() {
  const cellWidth = 850;
  const cellHeight = 590;
  const cards = themes.map((theme, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const left = 50 + column * cellWidth;
    const top = 125 + row * cellHeight;
    const swatches = theme.colors.map((color, colorIndex) => {
      const x = left + 465 + colorIndex * 70;
      return `
        <rect x="${x}" y="${top + 274}" width="42" height="42" rx="4"
              fill="${color}" stroke="rgba(224,236,233,.34)"/>
        <text x="${x + 21}" y="${top + 334}" text-anchor="middle"
              fill="#a8babb" font-family="Arial, sans-serif"
              font-size="8">${theme.labels[colorIndex]}</text>
        <text x="${x + 21}" y="${top + 349}" text-anchor="middle"
              fill="#d0dcda" font-family="Arial, sans-serif"
              font-size="8">${color}</text>
      `;
    }).join("");
    return `
      <rect x="${left}" y="${top}" width="${cellWidth - 24}" height="${cellHeight - 22}"
            rx="12" fill="#091a26" stroke="rgba(157,190,195,.24)"/>
      <text x="${left + 458}" y="${top + 80}" fill="#eff5f2"
            font-family="Microsoft YaHei, Segoe UI, sans-serif"
            font-size="27" font-weight="600">${theme.name}</text>
      <text x="${left + 458}" y="${top + 119}" fill="#95adb0"
            font-family="Microsoft YaHei, Segoe UI, sans-serif"
            font-size="14">${theme.note}</text>
      <text x="${left + 458}" y="${top + 205}" fill="#72d9c0"
            font-family="Segoe UI, sans-serif" font-size="11"
            letter-spacing="2">ACTION HIERARCHY</text>
      ${swatches}
    `;
  }).join("");
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="1760" height="1370">
      <rect width="1760" height="1370" fill="#041019"/>
      <text x="54" y="65" fill="#f2f5f1"
            font-family="Georgia, serif" font-size="38">Player Action · Button Studies</text>
      <text x="54" y="98" fill="#9cb4b7"
            font-family="Microsoft YaHei, Segoe UI, sans-serif"
            font-size="15">同一动态行动卡 · 四套按钮层级 · 不改变布局与交互</text>
      ${cards}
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
    await page.waitForTimeout(100);

    const panelImages = [];
    for (const theme of themes) {
      await page.evaluate(css => {
        document.getElementById('button-preview-style')?.remove();
        const style = document.createElement('style');
        style.id = 'button-preview-style';
        style.textContent = css;
        document.head.appendChild(style);
      }, theme.css);
      await page.waitForTimeout(80);
      const panelPath = path.join(outputDirectory, `${theme.key}.png`);
      await page.locator('.shared-actions').screenshot({ path: panelPath });
      panelImages.push(panelPath);
    }
    await page.close();

    const composites = [];
    for (let index = 0; index < panelImages.length; index++) {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const left = 50 + column * 850 + 22;
      const top = 125 + row * 590 + 18;
      const image = await sharp(panelImages[index])
        .resize(360, 476, { fit: "contain" })
        .toBuffer();
      composites.push({ input: image, left, top });
    }

    await sharp(Buffer.from(boardSvg()))
      .composite(composites)
      .png()
      .toFile(path.join(outputDirectory, "action-button-reference-board.png"));
  } finally {
    await browser.close();
  }
  console.log("已生成四套玩家行动按钮参考图。");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
