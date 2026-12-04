/* 音效试听页收藏按钮回归：三页都能收藏、计数、打开面板并生成清单。 */
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(
  'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'
);

const pages = [
  'artifacts/engagement-sfx-audition/index.html',
  'artifacts/rising-win-sfx-audition/index.html',
  'artifacts/case-opening-ratchet-audition/index.html',
];

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  try {
    for (const relativePath of pages) {
      await page.goto(pathToFileURL(path.resolve(relativePath)).href, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForSelector('.audio-favorite-toggle');

      const before = await page.evaluate(() => ({
        cards: [...document.querySelectorAll('.track, .card')].filter(card =>
          card.querySelector('audio[src]') && card.querySelector('h3')).length,
        buttons: document.querySelectorAll('.audio-favorite-toggle').length,
        dock: !!document.querySelector('.audio-favorite-dock'),
      }));
      if (before.cards !== before.buttons || !before.dock) {
        errors.push(relativePath + ' 收藏按钮数量与音效卡不一致');
      }

      await page.locator('.audio-favorite-toggle').first().click();
      const after = await page.evaluate(() => ({
        favoriteCards: document.querySelectorAll(
          '.audio-favorite-card').length,
        count: document.querySelector(
          '.audio-favorite-summary strong').textContent,
        pressed: document.querySelector(
          '.audio-favorite-toggle').getAttribute('aria-pressed'),
        stored: JSON.parse(localStorage.getItem(
          'king-of-diamonds-audio-favorites-v1') || '[]').length,
      }));
      if (after.favoriteCards < 1 || after.pressed !== 'true' ||
          Number(after.count) < 1 || after.stored < 1) {
        errors.push(relativePath + ' 收藏状态没有正确保存或显示');
      }

      await page.locator('.audio-favorite-summary').click();
      if (!await page.locator('.audio-favorite-panel').isVisible()) {
        errors.push(relativePath + ' 收藏夹面板没有打开');
      }
      const copied = await page.evaluate(() => {
        const original = navigator.clipboard;
        let value = '';
        if (original && original.writeText) {
          navigator.clipboard.writeText = text => {
            value = text;
            return Promise.resolve();
          };
        }
        document.querySelector(
          '[data-action="copy"]').click();
        return new Promise(resolve => setTimeout(() => resolve({
          clipboardAvailable: !!(original && original.writeText),
          value,
          status: document.querySelector(
            '.audio-favorite-copy-status').textContent,
        }), 30));
      });
      if (!copied.value.includes('方块K 音效收藏') &&
          !copied.status.includes('复制')) {
        errors.push(relativePath + ' 没有生成可复制的收藏清单');
      }
    }
  } catch (error) {
    errors.push(error.stack || error.message);
  } finally {
    await browser.close();
  }

  if (errors.length) {
    console.error('AUDIO FAVORITES FAILED');
    errors.forEach(error => console.error('- ' + error));
    process.exit(1);
  }
  console.log('AUDIO FAVORITES OK');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
