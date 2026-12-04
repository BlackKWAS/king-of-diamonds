/* 用真实可见的打包窗口检查首次牌桌声音是否被自动播放策略拦截。 */
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { chromium } = require(
  'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'
);

const appExe = path.resolve(__dirname, '..', 'release', 'NightCardRoom',
  'NightCardRoom.exe');
const port = 9337;

async function waitForPage() {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const response = await fetch('http://127.0.0.1:' + port + '/json/list');
      const tabs = response.ok ? await response.json() : [];
      const page = tabs.find(tab => tab.type === 'page');
      if (page) return page;
    } catch (error) { /* 等待应用启动 */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('桌面应用调试端口启动超时');
}

(async () => {
  spawnSync('taskkill', ['/IM', 'NightCardRoom.exe', '/T', '/F'], {
    windowsHide: true,
  });
  const child = spawn(appExe, ['--remote-debugging-port=' + port], {
    windowsHide: false,
    stdio: 'ignore',
  });
  try {
    await waitForPage();
    const browser = await chromium.connectOverCDP(
      'http://127.0.0.1:' + port);
    const page = browser.contexts()[0].pages()[0];
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(700);
    await page.locator('.game-card.spotlight').click({ force: true });
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(350);
    const result = await page.evaluate(async () => {
      const audio = new Audio('../../assets/audio/shuffle.mp3');
      audio.volume = .01;
      try {
        await audio.play();
        await new Promise(resolve => setTimeout(resolve, 180));
        return {
          started: !audio.paused,
          currentTime: audio.currentTime,
          readyState: audio.readyState,
        };
      } catch (error) {
        return { started: false, error: error.message };
      }
    });
    console.log(JSON.stringify(result));
    if (!result.started) process.exitCode = 1;
    await browser.close();
  } finally {
    child.kill();
    spawnSync('taskkill', ['/IM', 'NightCardRoom.exe', '/T', '/F'], {
      windowsHide: true,
    });
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
