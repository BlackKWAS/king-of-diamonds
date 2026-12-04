/* 掼蛋浏览器冒烟：真实入口、四人两队、手牌交互和完整一局。 */
const path = require('node:path');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require(
  'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'
);

async function clickAction(page, text) {
  const button = page.locator('.shared-actions button', { hasText: text })
    .first();
  if (!await button.count() || await button.isDisabled()) return false;
  await button.click();
  return true;
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
      deviceScaleFactor: 1,
    });
    const pageErrors = [];
    const resourceErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('requestfailed', request => resourceErrors.push(request.url()));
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

    assert.deepEqual(pageErrors, [], '页面脚本错误：' + pageErrors.join(' | '));
    assert.deepEqual(resourceErrors, [],
      '掼蛋资源加载失败：' + resourceErrors.join(' | '));
    assert.equal(await page.locator('.casino-header h1').textContent(), '掼蛋');
    assert.equal(await page.locator('.shared-seat').count(), 3);
    assert.equal(
      await page.evaluate(() => window.__casinoGame.players.length),
      4
    );
    assert.equal(await clickAction(page, '开始'), true, '无法点击开始');
    await page.waitForTimeout(80);

    const opening = await page.evaluate(() => {
      const game = window.__casinoGame;
      const hand = document.querySelector('.shared-player-hand');
      const handRect = hand.getBoundingClientRect();
      const feltRect = document.querySelector('.casino-felt')
        .getBoundingClientRect();
      const actions = document.querySelector('.shared-actions');
      const topSeat = document.querySelector(
        '.shared-seat[data-seat="2"]'
      ).getBoundingClientRect();
      const topChair = document.querySelector(
        '.shared-seat[data-seat="2"] .shared-chair'
      ).getBoundingClientRect();
      const leftSeat = document.querySelector(
        '.shared-seat[data-seat="1"]'
      ).getBoundingClientRect();
      const rightSeat = document.querySelector(
        '.shared-seat[data-seat="3"]'
      ).getBoundingClientRect();
      const slots = [...hand.querySelectorAll('.shared-card-slot')]
        .map(slot => slot.getBoundingClientRect());
      return {
        phase: game.phase,
        level: game.level,
        handCounts: game.players.map(player => player.hand.length),
        teams: game.players.map(player => player.team),
        cardCount:
          document.querySelectorAll('.shared-player-hand .shared-card-slot')
            .length,
        humanTeam:
          document.querySelector('.shared-human-seat')?.classList
            .contains('team-0'),
        partnerTeam:
          document.querySelector('.shared-seat[data-seat="2"]')?.classList
            .contains('team-0'),
        opponentTeams: [
          document.querySelector('.shared-seat[data-seat="1"]')?.classList
            .contains('team-1'),
          document.querySelector('.shared-seat[data-seat="3"]')?.classList
            .contains('team-1'),
        ],
        playerCountHidden: (() => {
          const row = document.querySelector('.shared-player-count');
          return row?.hidden &&
            getComputedStyle(row).display === 'none';
        })(),
        dealerHidden: (() => {
          const dealer = document.querySelector('.shared-dealer-npc');
          return dealer?.hidden &&
            getComputedStyle(dealer).display === 'none';
        })(),
        rackRows: new Set(slots.map(rect => Math.round(rect.top))).size,
        rackInside: slots.every(rect =>
          rect.left >= handRect.left - 1 &&
          rect.right <= handRect.right + 1
        ),
        squareTable: Math.abs(feltRect.width - feltRect.height) <= 1,
        actionsVisible:
          getComputedStyle(actions).visibility === 'visible' &&
          Number(getComputedStyle(actions).opacity) > .9,
        dealFlights: window.__guandanDealFlights || 0,
        squareSeats:
          topSeat.top >= 0 && topChair.top >= 0 &&
          Math.abs((leftSeat.top + leftSeat.height / 2) -
            (rightSeat.top + rightSeat.height / 2)) <= 2,
      };
    });
    assert.equal(opening.phase, 'playing');
    assert.equal(opening.level, '2');
    assert.deepEqual(opening.handCounts, [27, 27, 27, 27]);
    assert.deepEqual(opening.teams, [0, 1, 0, 1]);
    assert.equal(opening.cardCount, 27, '玩家手牌没有显示 27 张');
    assert.equal(opening.humanTeam, true);
    assert.equal(opening.partnerTeam, true);
    assert.deepEqual(opening.opponentTeams, [true, true]);
    assert.equal(opening.playerCountHidden, true, '固定四人模式不应显示人数下拉框');
    assert.equal(opening.dealerHidden, true, '掼蛋不应显示常驻荷官');
    assert.equal(opening.rackRows, 3, '27 张手牌应排成三排');
    assert.equal(opening.rackInside, true, '手牌三排不能超出牌架');
    assert.equal(opening.squareTable, true, '掼蛋牌桌必须是正方形');
    assert.equal(opening.actionsVisible, true, '掼蛋行动区必须始终可见');
    assert.ok(opening.dealFlights >= 4, '开局应向四家播放发牌动画');
    assert.equal(opening.squareSeats, true, '掼蛋四人座位必须对称且顶部不裁切');
    await page.screenshot({
      path: path.join(__dirname, 'guandan-opening.png'),
    });
    for (const viewport of [{ width: 1600, height: 1000 },
      { width: 1366, height: 768 }]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(80);
      const layout = await page.evaluate(() => {
        const hand = document.querySelector('.shared-player-hand')
          .getBoundingClientRect();
        const scene = document.querySelector('.casino-scene')
          .getBoundingClientRect();
        const actions = document.querySelector('.shared-actions')
          .getBoundingClientRect();
        return {
          noOverflow:
            document.documentElement.scrollHeight <= innerHeight,
          handInside:
            hand.left >= scene.left &&
            hand.right <= scene.right &&
            hand.top >= scene.top &&
            hand.bottom <= scene.bottom,
          actionsInside:
            actions.top >= 0 &&
            actions.right <= innerWidth &&
            actions.bottom <= innerHeight,
        };
      });
      assert.equal(layout.noOverflow, true, '掼蛋页面不应出现滚动条');
      assert.equal(layout.handInside, true,
        '不同分辨率下 27 张手牌必须位于牌桌场景内');
      assert.equal(layout.actionsInside, true,
        '不同分辨率下操作按钮必须位于窗口内');
    }
    await page.setViewportSize({ width: 1600, height: 1000 });

    await page.evaluate(() => {
      const game = window.__casinoGame;
      let guard = 0;
      while (game.phase === 'playing' && game.actingSeat !== 0 &&
          guard++ < 80) {
        game.aiStep();
      }
      game.render();
    });
    await page.waitForSelector(
      '.shared-player-hand .shared-card-slot',
      { timeout: 5000 }
    );
    await page.locator('.shared-player-hand .shared-card-slot').first()
      .click({ position: { x: 8, y: 28 } });
    await page.waitForTimeout(40);
    assert.equal(
      await page.locator(
        '.shared-player-hand .shared-card-slot.selected'
      ).count(),
      1,
      '玩家无法点选掼蛋手牌'
    );
    await page.evaluate(() => {
      window.__casinoGame.selected = [];
      window.__casinoGame.render();
    });
    assert.equal(await clickAction(page, '提示'), true, '无法使用提示');
    assert.equal(
      await page.locator('.guandan-hint-card').isVisible(),
      true,
      'AI提示说明没有显示'
    );
    assert.ok(
      (await page.locator('.guandan-hint-title').innerText()).length > 0
    );

    const result = await page.evaluate(() => {
      const game = window.__casinoGame;
      const rules = window.CasinoGuandanRules;
      game.selected = [];
      game.ui.showBubble = function () {};
      let guard = 0;
      while (game.phase === 'playing' && guard++ < 2400) {
        const seat = game.actingSeat;
        const player = game.players[seat];
        const move = rules.chooseMove(
          player.hand,
          game.lastPlay && game.lastPlay.combo,
          game.level,
          game.moveContext(seat)
        );
        if (move) game.playCards(seat, move);
        else game.pass(seat);
      }
      return {
        guard,
        phase: game.phase,
        winner: game.winner,
        winningTeam: game.winningTeam,
        level: game.level,
        teamLevels: game.teamLevels.slice(),
        cardsLeft: game.players.map(player => player.hand.length),
      };
    });
    assert.equal(result.phase, 'settled', '完整一局没有结算');
    assert.ok(result.winner >= 0 && result.winner < 4);
    assert.ok([0, 1].includes(result.winningTeam));
    assert.notEqual(result.level, '2', '获胜队伍没有升级');
    assert.equal(result.teamLevels[result.winningTeam], result.level);
    assert.equal(result.cardsLeft[result.winner], 0);
    assert.ok(result.guard < 2400, '完整一局超过安全步数');

    await page.evaluate(() =>
      window.__casinoGame.ui.render(window.__casinoGame.state()));
    await page.screenshot({
      path: path.join(__dirname, 'guandan-preview.png'),
    });

    const tutorialPage = await browser.newPage({
      viewport: { width: 1600, height: 1000 },
    });
    tutorialPage.on('pageerror', error => pageErrors.push(error.message));
    await tutorialPage.addInitScript(() => {
      window.__SMOKE__ = true;
      window.__DEFER_SLOT_LOADER__ = true;
      window.__SMOKE_PAUSE_AI__ = true;
      sessionStorage.setItem('night-card-room-profile-picked-session', '1');
    });
    await tutorialPage.goto(pathToFileURL(path.join(
      __dirname, 'index.html'
    )).href + '?tutorial=1', { waitUntil: 'load' });
    await tutorialPage.waitForSelector('.guandan-tutorial:not([hidden])');
    assert.match(
      await tutorialPage.locator('.guandan-tutorial-body').innerText(),
      /对家是队友/
    );
    await tutorialPage.screenshot({
      path: path.join(__dirname, 'guandan-tutorial.png'),
    });
    for (let step = 1; step < 5; step++) {
      await tutorialPage.locator(
        '.guandan-tutorial-actions [data-action="next"]'
      ).click();
    }
    await tutorialPage.locator(
      '.guandan-tutorial-actions [data-action="next"]'
    ).click();
    await tutorialPage.waitForFunction(
      () => document.querySelector('.guandan-tutorial').hidden === true
    );
    assert.equal(
      await tutorialPage.evaluate(() => window.__casinoGame.phase),
      'playing'
    );
    console.log('GUANDAN SMOKE OK');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
