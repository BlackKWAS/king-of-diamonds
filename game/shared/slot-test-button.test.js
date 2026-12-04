/* 游戏内测试按钮：触发一次实时老虎机渲染，并强制管理员三张 K♦。 */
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
      window.__CASINO_FORCE_ADMIN__ = true;
      sessionStorage.setItem('night-card-room-profile-picked-session', '1');
    });
    await page.goto(pathToFileURL(
      path.resolve('game/5-card-draw/index.html')
    ).href, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.desktop-slot-loader', {
      state: 'detached',
      timeout: 9000,
    });
    await page.locator('#testMenuBtn').click();
    const button = page.locator('#testSlotVideo');
    await button.waitFor({ state: 'visible' });
    if (await button.textContent() !== '实时渲染老虎机') {
      errors.push('测试控制台没有实时老虎机渲染按钮');
    }

    await button.click();
    await page.waitForSelector(
      '.desktop-slot-loader:not(.desktop-slot-video-loader) ' +
      '.desktop-slot-loader__reel.is-ready',
      { timeout: 4000 }
    );
    await page.waitForTimeout(180);
    const active = await page.evaluate(() => {
      const loader = document.querySelector(
        '.desktop-slot-loader:not(.desktop-slot-video-loader)'
      );
      const canvases = [...loader.querySelectorAll(
        '.desktop-slot-loader__reel-canvas'
      )];
      const tracks = [...loader.querySelectorAll(
        '.desktop-slot-loader__reel-track'
      )];
      const result = [...loader.querySelectorAll(
        '.desktop-slot-loader__result span'
      )].map(cell => cell.dataset.symbol);
      return {
        videoLoader: !!document.querySelector(
          '.desktop-slot-video-loader'
        ),
        engine: loader.dataset.animationEngine,
        reels: loader.querySelectorAll(
          '.desktop-slot-loader__reel'
        ).length,
        canvases: canvases.length,
        tracks: tracks.length,
        transforms: tracks.map(track =>
          getComputedStyle(track).transform),
        frames: window.__slotLoaderFrames || 0,
        offsets: [...(window.__slotLoaderReelOffsets || [])],
        result,
      };
    });
    await page.waitForTimeout(220);
    const later = await page.evaluate(() => ({
      frames: window.__slotLoaderFrames || 0,
      offsets: [...(window.__slotLoaderReelOffsets || [])],
      transforms: [...document.querySelectorAll(
        '.desktop-slot-loader__reel-track'
      )].map(track => getComputedStyle(track).transform),
    }));
    console.log('realtime slot button:', { active, later });
    if (active.videoLoader || active.reels !== 3 ||
        active.engine !== 'dom' || active.canvases !== 0 ||
        active.tracks !== 3 ||
        !active.transforms.some((transform, index) =>
          transform !== later.transforms[index]) ||
        later.frames <= active.frames ||
        !active.offsets.some((offset, index) =>
          offset !== later.offsets[index]) ||
        active.result.join(',') !== 'K♦,K♦,K♦') {
      errors.push('测试按钮没有触发实时牌轮或管理员三张 K♦');
    }

    await page.waitForSelector(
      '.desktop-slot-loader:not(.desktop-slot-video-loader)',
      { state: 'detached', timeout: 9000 }
    );
    const status = await page.locator('#testStatus').textContent();
    if (!status.includes('实时渲染完成')) {
      errors.push('实时渲染结束后没有更新测试状态');
    }
  } catch (error) {
    errors.push(error.stack || error.message);
  } finally {
    await browser.close();
  }

  if (errors.length) {
    console.error('SLOT TEST BUTTON FAILED');
    errors.forEach(error => console.error('- ' + error));
    process.exit(1);
  }
  console.log('SLOT TEST BUTTON OK');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
