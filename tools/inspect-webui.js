/* 临时诊断脚本：读取本地 GPT-SoVITS WebUI 的标签、按钮和输入框结构。 */
const { chromium } = require(
  'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'
);

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto('http://127.0.0.1:9874', {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  await page.waitForTimeout(5000);

  const info = await page.evaluate(() => ({
    title: document.title,
    tabs: [...document.querySelectorAll('button[role=tab], .tab-nav button')]
      .map(button => button.textContent.trim())
      .filter(Boolean),
    labels: [...document.querySelectorAll('label')]
      .map(label => label.textContent.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .slice(0, 60),
    buttons: [...document.querySelectorAll('button')]
      .map(button => button.textContent.trim())
      .filter(Boolean)
      .slice(0, 80),
    textareas: document.querySelectorAll('textarea').length,
    inputs: [...document.querySelectorAll('input')]
      .map(input => ({
        type: input.type,
        placeholder: input.placeholder,
        accept: input.accept,
      }))
      .slice(0, 30),
  }));

  console.log(JSON.stringify(info, null, 2));
  await page.screenshot({
    path: 'D:/游戏相关软件/GPT-SoVITS/voice-work/webui.png',
    fullPage: true,
  });
  await browser.close();
})().catch(error => {
  console.error(error);
  process.exit(1);
});
