/* 页面跳转回归：遮罩转场停用后应直接导航，不创建全屏合成层。 */
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--mute-audio'],
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  try {
    await page.addInitScript(() => {
      sessionStorage.setItem('night-card-room-profile-picked-session', '1');
    });
    await page.goto(pathToFileURL(
      path.resolve('game/index.html')
    ).href, { waitUntil: 'load' });
    await page.evaluate(() => {
      document.querySelector(
        'a.game-card[href="texas-holdem/index.html"]'
      ).click();
    });
    await page.waitForURL(url => url.pathname.endsWith(
      'texas-holdem/index.html'
    ), { timeout: 5000 });
    const result = await page.evaluate(() => ({
      transitionNode: !!document.querySelector('.desktop-transition'),
      title: document.title,
    }));
    console.log('direct page navigation:', result);
    if (result.transitionNode || !result.title.includes('德州扑克')) {
      errors.push('页面遮罩转场仍在创建或导航失败');
    }
  } catch (error) {
    errors.push(error.stack || error.message);
  } finally {
    await browser.close();
  }

  if (errors.length) {
    console.error('PAGE TRANSITION FAILED');
    errors.forEach(error => console.error('- ' + error));
    process.exit(1);
  }
  console.log('PAGE TRANSITION OK');
})().catch(error => {
  console.error(error);
  throw error;
});
