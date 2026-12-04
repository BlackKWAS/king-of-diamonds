/* 21 点筹码拖动下注测试：隐藏运行，验证拖动只加一次且保留按钮输入。 */
const path = require('node:path');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require(
  'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'
);

async function betValue(page) {
  return Number(await page.locator('.shared-bet-action')
    .getAttribute('data-bet-value'));
}

async function dragChip(page, value, targetSelector, screenshotPath) {
  const chip = page.locator(
    '.shared-bet-chip-tools .shared-bet-chip-add[data-value="' + value + '"]'
  );
  const target = page.locator(targetSelector);
  const chipBox = await chip.boundingBox();
  const targetBox = await target.boundingBox();
  assert.ok(chipBox && targetBox, '拖动源或落点不存在');
  await page.mouse.move(
    chipBox.x + chipBox.width / 2,
    chipBox.y + chipBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + targetBox.height / 2,
    { steps: 10 }
  );
  const dragState = await page.evaluate(targetSelector => {
    const target = document.querySelector(targetSelector);
    const felt = document.querySelector('.casino-felt');
    const targetRect = target.getBoundingClientRect();
    const feltRect = felt.getBoundingClientRect();
    return {
      ghostCount: document.querySelectorAll('.shared-chip-drag-ghost').length,
      dropReady: target.classList.contains('is-drop-ready'),
      targetInTable:
        targetRect.left >= feltRect.left &&
        targetRect.right <= feltRect.right &&
        targetRect.top >= feltRect.top &&
        targetRect.bottom <= feltRect.bottom,
    };
  }, targetSelector);
  if (screenshotPath) {
    await page.screenshot({ path: screenshotPath });
  }
  await page.mouse.up();
  return dragState;
}

async function main() {
  const screenshotDir = path.resolve(__dirname, '..', '..', 'artifacts',
    'blackjack-chip-drag');
  fs.mkdirSync(screenshotDir, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
      deviceScaleFactor: 1,
    });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.addInitScript(() => {
      window.__SMOKE__ = true;
      window.__DEFER_SLOT_LOADER__ = true;
      sessionStorage.setItem('night-card-room-profile-picked-session', '1');
    });
    await page.goto(pathToFileURL(path.join(
      __dirname, 'index.html'
    )).href, { waitUntil: 'load' });
    await page.waitForSelector('.shared-bet-chip-tools[data-chip-drag="true"]');
    const gate = page.locator('.profile-modal[data-required="true"]');
    if (await gate.count()) {
      await page.locator(
        '.profile-row:not(:has(.profile-admin-badge))'
      ).first().click();
      await page.waitForFunction(() =>
        document.querySelector('.profile-modal')?.hidden === true);
    }

    const initial = await betValue(page);
    assert.deepEqual(pageErrors, [], '页面脚本错误：' + pageErrors.join(' | '));
    await page.screenshot({
      path: path.join(screenshotDir, 'bet-ready.png'),
    });
    const dragState = await dragChip(
      page,
      10,
      '.shared-table-chip-drop',
      path.join(screenshotDir, 'chip-dragging.png')
    );
    assert.equal(dragState.ghostCount, 1, '拖动时应出现单枚筹码浮层');
    assert.equal(dragState.dropReady, true, '拖到牌桌时落点应高亮');
    assert.equal(dragState.targetInTable, true, '筹码落点必须位于牌桌内');
    await page.waitForTimeout(420);
    const afterDrag = await betValue(page);
    assert.equal(afterDrag, initial + 10, '拖动筹码应只增加一次面额');
    assert.ok(
      await page.locator('.shared-table-chip-stack img').count() > 0,
      '待确认筹码应保留在牌桌上'
    );
    assert.equal(
      await page.locator('.shared-table-chip-drop')
        .evaluate(node => node.classList.contains('has-bet-preview')),
      true,
      '牌桌筹码落点应保持待确认预览'
    );
    assert.equal(
      await page.locator('.shared-chip-drag-ghost').count(),
      0,
      '落桌后拖动浮层应移除'
    );
    await page.screenshot({
      path: path.join(screenshotDir, 'bet-added.png'),
    });

    const rejectedDrag = await dragChip(page, 20, '.shared-actions');
    await page.waitForTimeout(230);
    assert.equal(await betValue(page), afterDrag, '拖出下注区不应改变金额');
    assert.equal(rejectedDrag.dropReady, false, '侧栏不应再作为筹码落点');

    await page.click(
      '.shared-bet-chip-tools .shared-bet-chip-add[data-value="50"]'
    );
    assert.equal(await betValue(page), afterDrag + 50, '原有点击下注应保留');

    await page.locator('.shared-bet-chip-helper', {
      hasText: '撤回一枚',
    }).click();
    assert.equal(await betValue(page), afterDrag, '撤回一枚应恢复上一金额');

    for (const viewport of [{ width: 1600, height: 1000 },
      { width: 1366, height: 768 }]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(80);
      const layout = await page.evaluate(() => {
        const actions = document.querySelector('.shared-actions')
          .getBoundingClientRect();
        const helpers = document.querySelector('.shared-bet-chip-helpers')
          .getBoundingClientRect();
        const drop = document.querySelector('.shared-table-chip-drop')
          .getBoundingClientRect();
        const felt = document.querySelector('.casino-felt')
          .getBoundingClientRect();
        return {
          viewportHeight: innerHeight,
          actionsBottom: actions.bottom,
          helpersBottom: helpers.bottom,
          dropInTable:
            drop.left >= felt.left &&
            drop.right <= felt.right &&
            drop.top >= felt.top &&
            drop.bottom <= felt.bottom,
        };
      });
      assert.ok(layout.actionsBottom <= layout.viewportHeight,
        '下注面板不应超出窗口');
      assert.ok(layout.helpersBottom <= layout.viewportHeight,
        '撤回和重置按钮必须完整可见');
      assert.equal(layout.dropInTable, true,
        '不同分辨率下筹码落点都必须位于牌桌内');
    }

    console.log('BLACKJACK CHIP DRAG OK');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
