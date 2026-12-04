/* 德州入场回归：选择游戏后不播放老虎机，确认买入后才完整播放。 */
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
      window.__SLOT_ADMIN_EASTER_EGG_FORCE__ = true;
    });
    await page.goto(pathToFileURL(
      path.join(__dirname, 'index.html')
    ).href, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() =>
      document.querySelector('.profile-row') ||
      document.querySelector('.texas-buy-in-panel'),
      null,
      { timeout: 10000 }
    );
    await page.evaluate(() => {
      const store = window.CasinoProfiles.getStore(window.localStorage);
      const admin = store.list().find(profile => profile.role === 'admin');
      if (!admin) throw new Error('缺少管理员档案');
      store.switch(admin.id);
      sessionStorage.setItem(
        'night-card-room-profile-picked-session', '1'
      );
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.texas-buy-in-panel');

    const beforeBuyIn = await page.evaluate(() => {
      const profile = window.CasinoProfiles
        ?.getStore(window.localStorage).getActive();
      return {
        loader: !!document.querySelector('.desktop-slot-loader'),
        modal: !!document.querySelector('.texas-buy-in-panel'),
        deferred: window.__DEFER_SLOT_LOADER__ === true,
        profileName: profile?.name,
        profileRole: profile?.role,
        modalBackdropFilter: getComputedStyle(
          document.querySelector('.texas-buy-in-modal')
        ).backdropFilter,
      };
    });
    console.log('before buy-in:', beforeBuyIn);
    if (beforeBuyIn.loader || !beforeBuyIn.modal || !beforeBuyIn.deferred ||
        beforeBuyIn.modalBackdropFilter !== 'none') {
      errors.push('买入窗口未正确出现，或仍启用高成本背景模糊');
    }

    await page.locator('.texas-buy-in-confirm').click();
    await page.waitForSelector(
      '.desktop-slot-loader.is-visible ' +
      '.desktop-slot-loader__reel.is-ready'
    );
    const afterBuyIn = await page.evaluate(() => {
      const loader = document.querySelector('.desktop-slot-loader.is-visible');
      const canvases = [...loader.querySelectorAll(
        '.desktop-slot-loader__reel-canvas'
      )];
      return {
        loader: !!loader,
        modalGone: !document.querySelector('.texas-buy-in-panel'),
        gameCreated: !!window.__casinoGame,
        adminEasterEgg: window.__slotLoaderAdminEasterEgg === true,
        engine: loader.dataset.animationEngine,
        reels: loader.querySelectorAll('.desktop-slot-loader__reel').length,
        canvases: canvases.map(canvas => [canvas.width, canvas.height]),
        frames: window.__slotLoaderFrames || 0,
        offsets: [...(window.__slotLoaderReelOffsets || [])],
        video: !!loader.querySelector('.desktop-slot-video-loader__video'),
      };
    });
    await page.waitForTimeout(250);
    const afterBuyInLater = await page.evaluate(() => ({
      frames: window.__slotLoaderFrames || 0,
      offsets: [...(window.__slotLoaderReelOffsets || [])],
    }));
    console.log('after buy-in:', afterBuyIn);
    if (!afterBuyIn.loader || !afterBuyIn.modalGone ||
        afterBuyIn.gameCreated || !afterBuyIn.adminEasterEgg ||
        afterBuyIn.engine !== 'canvas' || afterBuyIn.reels !== 3 ||
        afterBuyIn.canvases.length !== 3 || afterBuyIn.video ||
        afterBuyInLater.frames <= afterBuyIn.frames ||
        !afterBuyIn.offsets.some((value, index) =>
          value !== afterBuyInLater.offsets[index])) {
      errors.push('买入确认后没有先播放完整入场动画');
    }

    await page.waitForSelector('.desktop-slot-loader', { state: 'detached' });
    await page.waitForFunction(() => !!window.__casinoGame);
    const finished = await page.evaluate(() => ({
      loaderGone: !document.querySelector('.desktop-slot-loader'),
      gameCreated: !!window.__casinoGame,
    }));
    console.log('after loader:', finished);
    if (!finished.loaderGone || !finished.gameCreated) {
      errors.push('老虎机结束后没有进入德州牌桌');
    }
  } catch (error) {
    errors.push(error.stack || error.message);
  } finally {
    await browser.close();
  }

  if (errors.length) {
    console.error('TEXAS SLOT ENTRY FAILED');
    errors.forEach(error => console.error('- ' + error));
    process.exit(1);
  }
  console.log('TEXAS SLOT ENTRY OK');
})().catch(error => {
  console.error(error);
  process.exit(1);
});
