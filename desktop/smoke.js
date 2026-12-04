/* 直接启动打包后的 Windows 应用，通过 Electron 调试端口检查真实桌面进程。 */
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { chromium } = require('C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const appExe = process.env.CARDROOM_EXE ||
  path.resolve(__dirname, '..', 'release', 'NightCardRoom', 'NightCardRoom.exe');
const port = 9335;
const child = spawn(appExe, ['--remote-debugging-port=' + port], {
  env: { ...process.env, CARDROOM_TEST: '1' },
  windowsHide: true,
  stdio: 'ignore',
});

function stopTestApp() {
  // Electron 的启动进程可能很快退出并派生子进程。按本次 release 可执行文件
  // 的绝对路径清理整个测试实例，不能按镜像名误杀安装版。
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
  throw new Error('桌面应用调试端口启动超时');
}

(async () => {
  try {
    await waitForDebugger();
    const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
    const context = browser.contexts()[0];
    const page = context.pages()[0];
    await page.waitForLoadState('domcontentloaded');
    const lobby = await page.evaluate(() => {
      const bodyStyle = getComputedStyle(document.body);
      const rootStyle = getComputedStyle(document.documentElement);
      return {
        title: document.title,
        scheme: location.protocol,
        gameCards: document.querySelectorAll('.game-card:not(.upcoming)').length,
        upcomingCards: document.querySelectorAll('.game-card.upcoming').length,
        pausedCards: document.querySelectorAll('.game-card.paused').length,
        palette: {
          felt: rootStyle.getPropertyValue('--palette-felt').trim(),
          ochre: rootStyle.getPropertyValue('--palette-ochre').trim(),
          ivory: rootStyle.getPropertyValue('--palette-ivory').trim(),
          burgundy: rootStyle.getPropertyValue('--palette-burgundy').trim(),
          charcoal: rootStyle.getPropertyValue('--palette-charcoal').trim(),
          emerald: rootStyle.getPropertyValue('--palette-emerald').trim(),
        },
        bodyFont: bodyStyle.fontFamily,
        innerSize: [window.innerWidth, window.innerHeight],
        zoom: window.__desktopZoom || 1,
        quitApi: !!(window.desktopWindow &&
          typeof window.desktopWindow.quitGame === 'function'),
        noVerticalOverflow: document.documentElement.scrollHeight <= window.innerHeight,
      };
    });
    console.log('lobby:', JSON.stringify(lobby));
    if (!lobby.title.includes('方块K') || lobby.gameCards !== 11 ||
        lobby.upcomingCards !== 0 || lobby.pausedCards !== 8) {
      throw new Error('桌面应用没有从完整游戏大厅启动');
    }
    if (lobby.scheme !== 'file:') throw new Error('桌面应用未加载本地文件');
    if (lobby.palette.felt !== '#14432F' || lobby.palette.ochre !== '#D4AF37' ||
        lobby.palette.ivory !== '#F2E7C9' || lobby.palette.burgundy !== '#7A1F2B' ||
        lobby.palette.charcoal !== '#1B1B1F' || lobby.palette.emerald !== '#35D69A') {
      throw new Error('桌面应用调色板未生效');
    }
    if (!lobby.bodyFont.toLowerCase().includes('yahei')) throw new Error('本地字体未加载');
    if (!lobby.quitApi) throw new Error('桌面退出游戏接口未暴露');
    const quitIpc = await page.evaluate(() => window.desktopWindow.quitGame());
    if (quitIpc !== true) throw new Error('桌面退出游戏 IPC 未响应');
    if (!lobby.noVerticalOverflow) throw new Error('游戏大厅出现纵向溢出');
    const fullscreenCheck = await page.evaluate(async () => {
      const api = window.desktopWindow;
      if (!api || typeof api.toggleFullscreen !== 'function') {
        return { available: false };
      }
      const waitForFullscreen = async expected => {
        for (let attempt = 0; attempt < 20; attempt++) {
          if (await api.isFullscreen() === expected) return true;
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        return false;
      };
      const before = await api.isFullscreen();
      const requested = await api.toggleFullscreen();
      await waitForFullscreen(true);
      const during = await api.isFullscreen();
      await api.toggleFullscreen();
      await waitForFullscreen(false);
      const after = await api.isFullscreen();
      return { available: true, before, requested, during, after };
    });
    console.log('fullscreen:', JSON.stringify(fullscreenCheck));
    if (!fullscreenCheck.available || !fullscreenCheck.requested ||
        !fullscreenCheck.during || fullscreenCheck.after) {
      throw new Error('设置中的全屏按钮没有切换到真实窗口全屏');
    }

    const profileGate = await page.evaluate(() => ({
      open: !document.querySelector('.profile-modal')?.hidden,
      required: document.querySelector('.profile-modal')?.dataset.required,
      closeHidden: document.querySelector('.profile-close')?.hidden,
      lobbyInert: document.querySelector('.lobby')?.inert,
      rows: document.querySelectorAll('.profile-row').length,
    }));
    console.log('profile gate:', JSON.stringify(profileGate));
    if (!profileGate.open || profileGate.required !== 'true' ||
        !profileGate.closeHidden || !profileGate.lobbyInert ||
        profileGate.rows < 2) {
      throw new Error('启动时没有强制选择本地档案');
    }
    await page.locator('.profile-row').first().click();
    await page.waitForFunction(() =>
      document.querySelector('.profile-modal')?.hidden === true
    );

    await page.click('[data-lobby-action="start"]');
    await page.waitForSelector('#lobby-game-picker:not([hidden])');
    const menuAccess = await page.evaluate(() => {
      const playable = [...document.querySelectorAll(
        '.lobby-mode-grid .game-card:not(.paused)'
      )];
      const paused = [...document.querySelectorAll(
        '.lobby-mode-grid .game-card.paused'
      )];
      return {
        playable: playable.map(card => ({
          label: card.querySelector('h2')?.textContent.trim(),
          href: card.getAttribute('href'),
        })),
        paused: paused.length,
        pausedWithHref: paused.filter(card => card.hasAttribute('href')).length,
      };
    });
    console.log('menu access:', JSON.stringify(menuAccess));
    const playableByLabel = new Map(menuAccess.playable.map(
      card => [card.label, card.href]
    ));
    if (menuAccess.playable.length !== 3 ||
        playableByLabel.get('德州扑克') !== 'texas-holdem/index.html' ||
        playableByLabel.get('21 点') !== 'blackjack/index.html' ||
        playableByLabel.get('掼蛋') !== 'guandan/index.html' ||
        menuAccess.paused !== 8 || menuAccess.pausedWithHref !== 0) {
      throw new Error('菜单没有正确开放德州扑克、21 点和掼蛋');
    }
    await page.goto(new URL('5-card-draw/index.html', page.url()).href);
    await page.waitForLoadState('load');
    await page.waitForTimeout(250);
    const result = await page.evaluate(() => {
      const avatar = document.querySelector('.seat-marker .avatar').getBoundingClientRect();
      return {
        title: document.title,
        scheme: location.protocol,
        avatar: [avatar.width, avatar.height],
        innerSize: [window.innerWidth, window.innerHeight],
        zoom: window.__desktopZoom || 1,
        noVerticalOverflow: document.documentElement.scrollHeight <= window.innerHeight,
      };
    });
    console.log('game:', JSON.stringify(result));
    if (!result.title.includes('五张抽牌')) throw new Error('大厅无法进入五张抽牌');
    if (result.scheme !== 'file:') throw new Error('游戏页未加载本地文件');
    if (result.avatar[0] < 70 || result.avatar[1] < 70) throw new Error('头像尺寸不足');
    if (!result.noVerticalOverflow) throw new Error('游戏页出现纵向溢出');
    const autoplay = await page.evaluate(async () => {
      const audio = new Audio('../../assets/audio/shuffle.mp3');
      audio.volume = .05;
      try {
        await audio.play();
        await new Promise(resolve => setTimeout(resolve, 120));
        const started = !audio.paused && audio.currentTime > 0;
        audio.pause();
        return { started, currentTime: audio.currentTime };
      } catch (error) {
        return { started: false, error: error.message };
      }
    });
    console.log('autoplay:', JSON.stringify(autoplay));
    // 测试模式窗口是隐藏的，Chromium 可能主动暂停媒体；可见窗口由
    // desktop/audio-autoplay-test.js 单独验证。
    const resizeRequest = await page.evaluate(() =>
      window.desktopWindow.resizeContent(1280, 800));
    await page.waitForTimeout(350);
    const resized = await page.evaluate(() => ({
      innerSize: [window.innerWidth, window.innerHeight],
      zoom: window.__desktopZoom || 0,
      noVerticalOverflow: document.documentElement.scrollHeight <= window.innerHeight,
    }));
    console.log('resized:', JSON.stringify({ resizeRequest, ...resized }));
    if (!resizeRequest || resizeRequest.width < 1278 ||
        resizeRequest.width > 1282 || resizeRequest.height < 798 ||
        resizeRequest.height > 802 || resized.zoom >= result.zoom ||
        resized.innerSize[0] < 1200 ||
        resized.innerSize[1] < 700 || !resized.noVerticalOverflow) {
      throw new Error('窗口等比例缩放失败');
    }
    console.log('DESKTOP SMOKE OK');
    await browser.close();
  } finally {
    stopTestApp();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
