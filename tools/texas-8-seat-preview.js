/* 生成 8 人德州手牌位置预览，供桌面布局验收使用。 */
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require(
  'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/' +
  'dependencies/node/node_modules/playwright'
);

const root = path.resolve(__dirname, '..');
const texasUrl = pathToFileURL(
  path.join(root, 'game', 'texas-holdem', 'index.html')
).href;
const output = path.join(root, 'game', 'texas-8-seat-hand-preview.png');
const surfaceOutput = path.join(root, 'game', 'texas-8-seat-surface-preview.png');
const positionsOutput = path.join(root, 'game', 'texas-8-seat-hand-positions.json');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
      deviceScaleFactor: 1,
    });
    await page.addInitScript(() => {
      window.__SMOKE__ = true;
      window.__SMOKE_PAUSE_AI__ = true;
    });
    await page.goto(texasUrl, { waitUntil: 'load' });
    await page.waitForFunction(() => {
      const game = window.__casinoGame;
      return game && game.phase !== 'idle';
    }, null, { timeout: 5000 });
    await page.evaluate(() => {
      const select = document.querySelector('.shared-player-count select');
      select.value = '8';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForFunction(() => {
      const game = window.__casinoGame;
      return game && game.players.length === 8 && game.phase !== 'idle' &&
        !game.ui.dealAnimationActive;
    }, null, { timeout: 5000 });
    await page.waitForTimeout(450);
    await page.evaluate(() => {
      const game = window.__casinoGame;
      game.ui.setAdminEnabled(false);
      game.ui.togglePlayerActionMenu(false);
      game.ui.toggleStatusCard(false);
      game.render();
    });
    await page.waitForTimeout(120);
    const surface = await page.evaluate(() => {
      const scene = document.querySelector('.casino-scene').getBoundingClientRect();
      const relativeRect = rect => ({
        x: Math.round((rect.left - scene.left) / scene.width * 1000) / 10,
        y: Math.round((rect.top - scene.top) / scene.height * 1000) / 10,
        width: Math.round(rect.width / scene.width * 1000) / 10,
        height: Math.round(rect.height / scene.height * 1000) / 10,
      });
      const felt = document.querySelector('.casino-felt').getBoundingClientRect();
      const avatars = [
        document.querySelector('.shared-human-seat .shared-avatar'),
        ...[...document.querySelectorAll('.shared-seat .shared-avatar')]
          .sort((left, right) =>
            Number(left.closest('.shared-seat').dataset.seat) -
            Number(right.closest('.shared-seat').dataset.seat)),
      ].filter(Boolean).map((avatar, index) => {
        const rect = avatar.getBoundingClientRect();
        return {
          index,
          x: Math.round(
            (rect.left + rect.width / 2 - scene.left) / scene.width * 1000
          ) / 10,
          y: Math.round(
            (rect.top + rect.height / 2 - scene.top) / scene.height * 1000
          ) / 10,
        };
      });
      const dealer = document.querySelector('.shared-dealer-disc')
        ?.getBoundingClientRect();
      const hands = [...document.querySelectorAll('.shared-table-hole-cards')]
        .map(holder => {
          const rect = holder.getBoundingClientRect();
          return {
            seat: Number(holder.dataset.seat),
            x: Math.round(
              (rect.left + rect.width / 2 - scene.left) / scene.width * 1000
            ) / 10,
            y: Math.round(
              (rect.top + rect.height / 2 - scene.top) / scene.height * 1000
            ) / 10,
          };
        })
        .sort((left, right) => left.seat - right.seat);
      return {
        width: scene.width,
        height: scene.height,
        aspect: Math.round(scene.width / scene.height * 1000) / 1000,
        table: relativeRect(felt),
        avatars,
        dealer: dealer ? {
          x: Math.round(
            (dealer.left + dealer.width / 2 - scene.left) / scene.width * 1000
          ) / 10,
          y: Math.round(
            (dealer.top + dealer.height / 2 - scene.top) / scene.height * 1000
          ) / 10,
        } : null,
        clip: {
          x: scene.left,
          y: scene.top,
          width: scene.width,
          height: scene.height,
        },
        hands,
      };
    });
    await page.screenshot({ path: surfaceOutput, clip: surface.clip });
    fs.writeFileSync(positionsOutput, JSON.stringify({
      seatCount: 8,
      width: surface.width,
      height: surface.height,
      aspect: surface.aspect,
      table: surface.table,
      avatars: surface.avatars,
      dealer: surface.dealer,
      hands: Object.fromEntries(surface.hands.map(hand => [hand.seat, {
        x: hand.x,
        y: hand.y,
      }])),
    }, null, 2));
    await page.screenshot({ path: output });
    console.log(output);
    console.log(surfaceOutput);
    console.log(positionsOutput);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
