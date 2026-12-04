/* 德州筹码拖动下注测试：隐藏运行，验证只更新预览、不直接提交。 */
const path = require('node:path');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require(
  'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'
);

async function main() {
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
      window.__SMOKE_PAUSE_AI__ = true;
      sessionStorage.setItem('night-card-room-profile-picked-session', '1');
    });
    await page.goto(pathToFileURL(path.join(
      __dirname, 'index.html'
    )).href, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__casinoGame));
    const gate = page.locator('.profile-modal[data-required="true"]');
    if (await gate.count()) {
      await page.locator(
        '.profile-row:not(:has(.profile-admin-badge))'
      ).first().click();
      await page.waitForFunction(() =>
        document.querySelector('.profile-modal')?.hidden === true);
    }

    await page.evaluate(() => {
      const game = window.__casinoGame;
      game.phase = 'preflop';
      game.actingSeat = 0;
      game.players[0].folded = false;
      game.players[0].allIn = false;
      game.render();
      game.ui.actions.classList.remove('showdown', 'collecting', 'dealing');
      game.ui.togglePlayerActionMenu(true);
    });
    await page.waitForSelector('.shared-bet-chip-tools[data-chip-drag="true"]');
    await page.waitForTimeout(120);
    assert.deepEqual(pageErrors, [], '页面脚本错误：' + pageErrors.join(' | '));
    const screenshotDir = path.resolve(__dirname, '..', '..', 'artifacts',
      'texas-chip-drag');
    fs.mkdirSync(screenshotDir, { recursive: true });
    await page.screenshot({
      path: path.join(screenshotDir, 'bet-ready.png'),
    });

    const action = page.locator('.shared-bet-action[data-chip-drag="true"]');
    const initial = Number(await action.getAttribute('data-bet-value'));
    const chip = page.locator(
      '.shared-bet-chip-tools .shared-bet-chip-add[data-value="10"]'
    );
    const target = page.locator('.shared-table-chip-drop');
    const chipBox = await chip.boundingBox();
    const targetBox = await target.boundingBox();
    assert.ok(chipBox && targetBox, '德州筹码拖动源或落点不存在');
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
    await page.screenshot({
      path: path.join(screenshotDir, 'chip-dragging.png'),
    });
    const dragState = await page.evaluate(() => {
      const target = document.querySelector('.shared-table-chip-drop');
      const felt = document.querySelector('.casino-felt');
      const targetRect = target.getBoundingClientRect();
      const feltRect = felt.getBoundingClientRect();
      return {
        ghostCount:
          document.querySelectorAll('.shared-chip-drag-ghost').length,
        dropReady: target.classList.contains('is-drop-ready'),
        targetInTable:
          targetRect.left >= feltRect.left &&
          targetRect.right <= feltRect.right &&
          targetRect.top >= feltRect.top &&
          targetRect.bottom <= feltRect.bottom,
      };
    });
    assert.equal(dragState.ghostCount, 1, '德州拖动时应出现筹码浮层');
    assert.equal(dragState.dropReady, true, '拖到德州牌桌时落点应高亮');
    assert.equal(dragState.targetInTable, true, '筹码落点必须位于牌桌内');
    await page.mouse.up();
    await page.waitForTimeout(420);

    const result = await page.evaluate(() => ({
      value: Number(document.querySelector('.shared-bet-action')
        ?.dataset.betValue || 0),
      submittedBet: window.__casinoGame.currentBet,
      menuOpen: document.querySelector('.shared-actions')
        ?.classList.contains('player-menu-open'),
      tableChips:
        document.querySelectorAll('.shared-table-chip-stack img').length,
      hasTablePreview: document.querySelector('.shared-table-chip-drop')
        ?.classList.contains('has-bet-preview'),
    }));
    assert.equal(result.value, initial + 10, '拖动筹码只应更新预览金额');
    assert.equal(result.submittedBet, 20, '确认前不能提交德州加注');
    assert.equal(result.menuOpen, true, '拖动后行动菜单应保持打开');
    assert.ok(result.tableChips > 0, '待确认加注筹码应留在德州牌桌上');
    assert.equal(result.hasTablePreview, true, '牌桌应保持筹码预览');
    assert.equal(
      await page.locator('.shared-chip-drag-ghost').count(),
      0,
      '落桌后拖动浮层应移除'
    );
    for (const viewport of [{ width: 1600, height: 1000 },
      { width: 1366, height: 768 }]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(80);
      const dropInTable = await page.evaluate(() => {
        const drop = document.querySelector('.shared-table-chip-drop')
          .getBoundingClientRect();
        const felt = document.querySelector('.casino-felt')
          .getBoundingClientRect();
        return drop.left >= felt.left &&
          drop.right <= felt.right &&
          drop.top >= felt.top &&
          drop.bottom <= felt.bottom;
      });
      assert.equal(dropInTable, true,
        '不同分辨率下德州筹码落点都必须位于牌桌内');
    }
    await page.screenshot({
      path: path.join(screenshotDir, 'bet-added.png'),
    });
    console.log('TEXAS CHIP DRAG OK');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
