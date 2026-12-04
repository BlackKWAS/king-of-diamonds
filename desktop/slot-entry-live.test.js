/* 安装版老虎机入场检查：在完全隐藏的独立测试窗口中走真实交互流程。 */
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { chromium } = require('C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const appExe = path.join(
  process.env.LOCALAPPDATA,
  'Programs',
  'NightCardRoom',
  'NightCardRoom.exe'
);
const port = 9336;
const child = spawn(appExe, ['--remote-debugging-port=' + port], {
  env: { ...process.env, CARDROOM_TEST: '1' },
  windowsHide: true,
  stdio: 'ignore',
});

function stopApp() {
  const cleanup = [
    '$target = [IO.Path]::GetFullPath($env:CARDROOM_TEST_EXE);',
    "Get-CimInstance Win32_Process -Filter \"Name='NightCardRoom.exe'\" |",
    'Where-Object { $_.ExecutablePath -and',
    '([IO.Path]::GetFullPath($_.ExecutablePath) -eq $target) } |',
    'ForEach-Object { Stop-Process -Id $_.ProcessId -Force',
    '-ErrorAction SilentlyContinue }',
  ].join(' ');
  spawnSync('powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', cleanup], {
      env: { ...process.env, CARDROOM_TEST_EXE: path.resolve(appExe) },
      windowsHide: true,
    });
}

async function waitForDebugger() {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const response = await fetch('http://127.0.0.1:' + port + '/json/list');
      if (response.ok) {
        const tabs = await response.json();
        if (tabs.some(tab => tab.type === 'page')) return;
      }
    } catch (error) { /* 应用仍在启动 */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('安装版调试端口启动超时');
}

(async () => {
  try {
    await waitForDebugger();
    const browser = await chromium.connectOverCDP(
      'http://127.0.0.1:' + port
    );
    const context = browser.contexts()[0];
    const page = context.pages()[0];
    await page.addInitScript(() => {
      window.__SLOT_ADMIN_EASTER_EGG_FORCE__ = true;
    });
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(() =>
      document.querySelector('.profile-row') ||
      location.pathname.endsWith('game/index.html'),
      null,
      { timeout: 8000 }
    );
    if (await page.locator('.profile-row').count()) {
      await page.locator('.profile-row').first().click();
    }
    await page.evaluate(() => {
      const store = window.CasinoProfiles.getStore(window.localStorage);
      const admin = store.list().find(profile => profile.role === 'admin');
      if (admin) store.switch(admin.id);
    });
    await page.waitForFunction(() =>
      location.pathname.endsWith('game/index.html'));
    await page.evaluate(() => {
      window.CasinoPageTransition.navigate('texas-holdem/index.html');
    });
    await page.waitForURL(url => url.pathname.endsWith(
      'texas-holdem/index.html'
    ), { timeout: 5000 });
    await page.waitForSelector('.texas-buy-in-panel', { timeout: 5000 });
    const before = await page.evaluate(() => ({
      loader: !!document.querySelector('.desktop-slot-loader'),
      smoke: window.__SMOKE__ === true,
      deferred: window.__DEFER_SLOT_LOADER__ === true,
      reducedMotion: matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches,
    }));
    console.log('live before buy-in:', before);

    await page.locator('.texas-buy-in-confirm').click();
    const startedAt = Date.now();
    await page.waitForSelector(
      '.desktop-slot-loader.is-visible ' +
      '.desktop-slot-loader__reel.is-ready',
      { timeout: 2000 }
    );
    await page.waitForTimeout(400);
    const visible = await page.evaluate(() => {
      const loader = document.querySelector('.desktop-slot-loader');
      const style = loader ? getComputedStyle(loader) : null;
      const canvases = [...document.querySelectorAll(
        '.desktop-slot-loader__reel-canvas'
      )];
      return {
        className: loader?.className,
        opacity: style?.opacity,
        display: style?.display,
        visibility: style?.visibility,
        zIndex: style?.zIndex,
        engine: loader?.dataset.animationEngine,
        reels: loader?.querySelectorAll(
          '.desktop-slot-loader__reel'
        ).length || 0,
        canvases: canvases.map(canvas => [canvas.width, canvas.height]),
        frames: window.__slotLoaderFrames || 0,
        offsets: [...(window.__slotLoaderReelOffsets || [])],
        adminEasterEgg: window.__slotLoaderAdminEasterEgg === true,
        video: !!document.querySelector(
          '.desktop-slot-video-loader__video'
        ),
        gameCreated: !!window.__casinoGame,
      };
    });
    await page.screenshot({
      path: path.resolve('artifacts/slot-loading-preview/live-frame-1.png'),
    });
    await page.waitForTimeout(500);
    const later = await page.evaluate(() => ({
      frames: window.__slotLoaderFrames || 0,
      offsets: [...(window.__slotLoaderReelOffsets || [])],
    }));
    await page.screenshot({
      path: path.resolve('artifacts/slot-loading-preview/live-frame-2.png'),
    });
    console.log('live after buy-in:', visible);
    console.log('live 500ms later:', later);
    if (Number(visible.opacity) < .99 ||
        !visible.adminEasterEgg || visible.engine !== 'canvas' ||
        visible.reels !== 3 || visible.canvases.length !== 3 ||
        visible.video || later.frames <= visible.frames ||
        !visible.offsets.some((value, index) =>
          value !== later.offsets[index])) {
      throw new Error('安装版实时老虎机没有持续播放');
    }
    await page.waitForSelector('.desktop-slot-loader', {
      state: 'detached',
      timeout: 8000,
    });
    const finished = await page.evaluate(() => ({
      gameCreated: !!window.__casinoGame,
      loader: !!document.querySelector('.desktop-slot-loader'),
    }));
    console.log('live finished:', {
      ...finished,
      elapsed: Date.now() - startedAt,
    });

    await page.locator('.header-test-button').click();
    await page.locator('[data-test-action="slot-video"]').click();
    await page.waitForSelector(
      '.desktop-slot-loader:not(.desktop-slot-video-loader) ' +
      '.desktop-slot-loader__reel.is-ready',
      { timeout: 4000 }
    );
    const realtime = await page.evaluate(() => {
      const loader = document.querySelector(
        '.desktop-slot-loader:not(.desktop-slot-video-loader)'
      );
      const canvases = [...loader.querySelectorAll(
        '.desktop-slot-loader__reel-canvas'
      )];
      const tracks = [...loader.querySelectorAll(
        '.desktop-slot-loader__reel-track'
      )];
      return {
        videoLoader: !!document.querySelector(
          '.desktop-slot-video-loader'
        ),
        reels: loader?.querySelectorAll(
          '.desktop-slot-loader__reel'
        ).length || 0,
        engine: loader?.dataset.animationEngine,
        canvases: canvases.length,
        tracks: tracks.length,
        transforms: tracks.map(track =>
          getComputedStyle(track).transform),
        frames: window.__slotLoaderFrames || 0,
        offsets: [...(window.__slotLoaderReelOffsets || [])],
        result: [...loader.querySelectorAll(
          '.desktop-slot-loader__result span'
        )].map(cell => cell.dataset.symbol),
      };
    });
    await page.waitForTimeout(220);
    const realtimeLater = await page.evaluate(() => ({
      frames: window.__slotLoaderFrames || 0,
      offsets: [...(window.__slotLoaderReelOffsets || [])],
      transforms: [...document.querySelectorAll(
        '.desktop-slot-loader__reel-track'
      )].map(track => getComputedStyle(track).transform),
    }));
    console.log('live realtime button:', { realtime, realtimeLater });
    if (realtime.videoLoader || realtime.reels !== 3 ||
        realtime.engine !== 'dom' || realtime.canvases !== 0 ||
        realtime.tracks !== 3 ||
        realtimeLater.frames <= realtime.frames ||
        !realtime.transforms.some((transform, index) =>
          transform !== realtimeLater.transforms[index]) ||
        realtime.result.join(',') !== 'K♦,K♦,K♦') {
      throw new Error('测试菜单按钮没有触发管理员实时渲染');
    }
    await page.waitForSelector(
      '.desktop-slot-loader:not(.desktop-slot-video-loader)',
      { state: 'detached', timeout: 9000 }
    );
    await browser.close();
  } finally {
    stopApp();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
