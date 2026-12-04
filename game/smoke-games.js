/* 多玩法浏览器冒烟测试：大厅、九种共享牌桌、AI、下注和规则状态机。 */
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const url = name => pathToFileURL(path.join(__dirname, name, 'index.html')).href;

async function actionButton(page, text) {
  return page.locator('.shared-actions button', { hasText: text }).first();
}

async function clickAction(page, text) {
  let button = await actionButton(page, text);
  if (await button.count() && !await button.isVisible()) {
    await ensureTexasActionMenuOpen(page);
    button = await actionButton(page, text);
  }
  if (await button.count() && await button.isVisible()) {
    await button.click();
    return true;
  }
  return false;
}

async function ensureTexasActionMenuOpen(page) {
  await page.evaluate(() => {
    const ui = window.__casinoGame && window.__casinoGame.ui;
    const game = window.__casinoGame;
    const humanSeat = document.querySelector('.shared-human-seat');
    if (!game || !ui || !humanSeat) return;
    if (!humanSeat.classList.contains('has-player-actions')) {
      if (!['preflop', 'flop', 'turn', 'river'].includes(game.phase)) {
        game.phase = 'preflop';
      }
      game.players[0].folded = false;
      game.players[0].allIn = false;
      game.actingSeat = 0;
      game.render();
    }
    if (ui && ui.playerActionsAvailable) {
      ui.togglePlayerActionMenu(true);
    } else {
      humanSeat.click();
    }
  });
  await page.waitForTimeout(230);
}

async function ensureTexasStatusOpen(page) {
  await page.evaluate(() => {
    const ui = window.__casinoGame && window.__casinoGame.ui;
    if (ui) ui.toggleStatusCard(true);
  });
  await page.waitForTimeout(230);
}

async function selectPlayerCount(page, count, texasOnly) {
  if (texasOnly) {
    await page.evaluate(value => {
      // 德州人数已移到买入窗口；测试通过同一 onAction 入口驱动内部重开。
      window.__casinoGame.ui.onAction('setPlayers', Number(value));
    }, count);
  } else {
    await page.selectOption('.shared-player-count select', String(count));
  }
  await page.waitForTimeout(80);
}

async function completeStartupProfileGate(page) {
  const gate = page.locator('.profile-modal[data-required="true"]');
  if (await gate.count()) {
    // 资金扣除回归必须使用普通档案，避免管理员无限资金改变预期余额。
    await page.locator(
      '.profile-row:not(:has(.profile-admin-badge))'
    ).first().click();
    await page.waitForFunction(() =>
      document.querySelector('.profile-modal')?.hidden === true
    );
  }
}

async function checkPotOnSide(page, title, errors) {
  const layout = await page.evaluate(() => {
    const center = document.querySelector('.shared-pot');
    const side = document.querySelector('.shared-pot-side');
    return {
      centerDisplay: center ? getComputedStyle(center).display : '',
      sideDisplay: side ? getComputedStyle(side).display : '',
      sideText: side ? side.textContent : '',
    };
  });
  if (layout.centerDisplay !== 'none' ||
      layout.sideDisplay === 'none' ||
      !layout.sideText.trim()) {
    errors.push(title + ' 底池/桌上注额数据未移到侧面');
  }
}

async function checkSeatOrder(page, title, errors) {
  const result = await page.evaluate(() => {
    const scene = document.querySelector('.casino-scene');
    if (!scene) return { valid: false, reason: '缺少牌桌场景' };
    const sceneRect = scene.getBoundingClientRect();
    const cx = sceneRect.left + sceneRect.width / 2;
    const cy = sceneRect.top + sceneRect.height / 2;
    const human = document.querySelector('.shared-human-seat .shared-chair');
    const opponents = [...document.querySelectorAll('.shared-seat')]
      .sort((a, b) => Number(a.dataset.seat) - Number(b.dataset.seat))
      .map(node => node.querySelector('.shared-chair'))
      .filter(Boolean);
    const chairs = [human, ...opponents].filter(Boolean);
    if (chairs.length < 2) return { valid: false, reason: '座位数量不足' };
    const overlapArea = (a, b) =>
      Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
      Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    const chairRects = chairs.map(chair => chair.getBoundingClientRect());
    for (let left = 0; left < chairRects.length; left++) {
      for (let right = left + 1; right < chairRects.length; right++) {
        if (overlapArea(chairRects[left], chairRects[right]) > 1) {
          return { valid: false, reason: '头像相互重叠' };
        }
      }
    }
    const angles = chairs.map(chair => {
      const rect = chair.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      return (Math.atan2(x - cx, cy - y) * 180 / Math.PI + 360) % 360;
    });
    let previous = angles[0];
    for (let index = 1; index < angles.length; index++) {
      let angle = angles[index];
      while (angle <= previous) angle += 360;
      if (angle - previous > 180) {
        return { valid: false, reason: '座位顺序逆时针跳转', angles };
      }
      previous = angle;
    }
    return { valid: true, angles };
  });
  if (!result.valid) {
    errors.push(title + ' 玩家座位未按顺时针围桌: ' + result.reason);
  }
}

async function checkTexasSeatSymmetry(page, title, errors) {
  const result = await page.evaluate(() => {
    const scene = document.querySelector('.casino-scene');
    if (!scene || !window.CasinoUI) {
      return { valid: false, reason: '缺少德州座位布局' };
    }
    const sceneRect = scene.getBoundingClientRect();
    const layouts = [];
    for (let count = 2; count <= 10; count++) {
      const points = window.CasinoUI.seatPointsForCount(count, 'texas');
      const unmatched = points.filter((point, index) => {
        const selfMirror = Math.abs(point[0] - 50) < 1.5;
        return !selfMirror && !points.some((other, otherIndex) =>
          otherIndex !== index &&
          Math.abs(point[0] + other[0] - 100) < 1.5 &&
          Math.abs(point[1] - other[1]) < 1.5);
      });
      const centerTop = points.filter(point =>
        Math.abs(point[0] - 50) < 12 && point[1] < 25).length;
      layouts.push({
        count,
        pointCount: points.length,
        unmatched: unmatched.length,
        centerTop,
      });
    }
    const chairRects = [
      document.querySelector('.shared-human-seat .shared-chair'),
      ...[...document.querySelectorAll('.shared-seat .shared-chair')],
    ].filter(Boolean).map(chair => chair.getBoundingClientRect());
    const actual = chairRects.map(rect => ({
      x: (rect.left + rect.width / 2 - sceneRect.left) /
        sceneRect.width * 100,
      y: (rect.top + rect.height / 2 - sceneRect.top) /
        sceneRect.height * 100,
    }));
    const actualUnmatched = actual.filter((point, index) => {
      const selfMirror = Math.abs(point.x - 50) < 1.5;
      return !selfMirror && !actual.some((other, otherIndex) =>
        otherIndex !== index &&
        Math.abs(point.x + other.x - 100) < 2.5 &&
        Math.abs(point.y - other.y) < 3.5);
    });
    return {
      valid: true,
      layouts,
      actualCount: actual.length,
      actualUnmatched: actualUnmatched.length,
    };
  });
  console.log(title + ' seat symmetry:', result);
  if (!result.valid ||
      result.layouts.some(layout =>
        layout.pointCount !== layout.count ||
        layout.unmatched !== 0 ||
        layout.centerTop !== 0) ||
      result.actualUnmatched !== 0) {
    errors.push(title + ' 玩家座位没有沿荷官中轴左右对称');
  }
}

async function checkActionPanelLayout(page, title, errors) {
  const available = await page.evaluate(() =>
    window.__casinoGame && window.__casinoGame.ui.playerActionsAvailable);
  if (!available) {
    await page.evaluate(() => {
      const game = window.__casinoGame;
      game.actingSeat = 0;
      if (game.phase === 'idle') game.phase = 'preflop';
      game.render();
    });
    await page.waitForTimeout(40);
  }
  const menuWasOpen = await page.evaluate(() =>
    document.querySelector('.shared-actions')
      ?.classList.contains('player-menu-open'));
  if (!menuWasOpen) await ensureTexasActionMenuOpen(page);
  const layout = await page.evaluate(() => {
    const panel = document.querySelector('.shared-actions');
    const scene = document.querySelector('.casino-scene');
    const casinoLayout = document.querySelector('.casino-layout');
    const human = document.querySelector('.shared-human-seat');
    if (!panel || !scene || !casinoLayout || !human) {
      return { valid: false, reason: '缺少行动区、牌桌或真人座位' };
    }
    const panelRect = panel.getBoundingClientRect();
    const sceneRect = scene.getBoundingClientRect();
    const layoutRect = casinoLayout.getBoundingClientRect();
    const fold = panel.querySelector('button.danger');
    const foldRect = fold ? fold.getBoundingClientRect() : null;
    const actionHead = panel.querySelector('.shared-action-head');
    const actionTitle = panel.querySelector('.shared-action-title');
    const actionFooter = panel.querySelector('.shared-action-footer');
    return {
      valid: true,
      width: Math.round(panelRect.width),
      height: Math.round(panelRect.height),
      panelRect: {
        left: Math.round(panelRect.left),
        top: Math.round(panelRect.top),
        right: Math.round(panelRect.right),
        bottom: Math.round(panelRect.bottom),
      },
      layoutRect: {
        left: Math.round(layoutRect.left),
        top: Math.round(layoutRect.top),
        right: Math.round(layoutRect.right),
        bottom: Math.round(layoutRect.bottom),
      },
      viewport: [window.innerWidth, window.innerHeight],
      rightGap: Math.round(window.innerWidth - panelRect.right),
      bottomGap: Math.round(window.innerHeight - panelRect.bottom),
      insideLayout: panelRect.left >= layoutRect.left - 1 &&
        panelRect.right <= layoutRect.right + 1 &&
        panelRect.top >= layoutRect.top - 1 &&
        panelRect.bottom <= layoutRect.bottom + 1,
      insideViewport: panelRect.left >= 0 &&
        panelRect.right <= window.innerWidth &&
        panelRect.top >= 0 &&
        panelRect.bottom <= window.innerHeight,
      nearBottomRight: window.innerHeight - panelRect.bottom < 36 &&
        (window.innerWidth - panelRect.right < 36 ||
          window.innerWidth - panelRect.right < 520),
      menuOpen: panel.classList.contains('player-menu-open'),
      menuVisible: getComputedStyle(panel).visibility,
      preview: panel.classList.contains('preview'),
      foldVisible: !!foldRect && foldRect.top >= panelRect.top - 1 &&
        foldRect.bottom <= panelRect.bottom + 1,
      actionHead: !!actionHead,
      actionKicker: actionHead?.querySelector('.shared-action-kicker')
        ?.textContent.trim() || '',
      actionTitle: actionTitle?.textContent.trim() || '',
      actionFooter: !!actionFooter,
      actionMeta: actionFooter?.querySelector('.shared-action-table-meta')
        ?.textContent.trim() || '',
    };
  });
  console.log(title + ' action panel:', layout);
  if (!layout.valid || !layout.insideViewport ||
      !layout.menuOpen ||
      (!layout.preview && layout.menuVisible !== 'visible') ||
      !layout.foldVisible ||
      !layout.actionHead ||
      !layout.actionKicker.includes('TABLE') ||
      !layout.actionTitle ||
      !layout.actionFooter ||
      !layout.actionMeta.includes('POT') ||
      !layout.actionMeta.includes('PLAYERS') ||
      !layout.nearBottomRight) {
    errors.push(title + ' 行动区没有放在右下空闲区或遮挡了玩家: ' +
      JSON.stringify(layout));
  }
  if (!menuWasOpen) {
    await page.evaluate(() => {
      const ui = window.__casinoGame && window.__casinoGame.ui;
      if (ui) ui.togglePlayerActionMenu(false);
    });
    await page.waitForTimeout(230);
  }
}

async function checkTexasAutoActionMenu(page, errors) {
  const result = await page.evaluate(() => {
    const game = window.__casinoGame;
    const ui = game && game.ui;
    if (!game || !ui) return { valid: false, reason: '游戏或界面未初始化' };
    const original = {
      actingSeat: game.actingSeat,
      phase: game.phase,
      folded: game.players[0].folded,
      allIn: game.players[0].allIn,
    };
    const menuOpen = () => document.querySelector('.shared-actions')
      ?.classList.contains('player-menu-open');
    const ariaOpen = () => document.querySelector('.shared-human-seat')
      ?.getAttribute('aria-expanded') === 'true';
    const menuVisible = () => getComputedStyle(
      document.querySelector('.shared-actions')).visibility === 'visible';

    game.phase = 'preflop';
    game.players[0].folded = false;
    game.players[0].allIn = false;
    game.actingSeat = 1;
    game.render();
    ui.togglePlayerActionMenu(false);
    const closedDuringOpponent = !menuOpen() && !ariaOpen();

    game.actingSeat = 0;
    game.render();
    const openedOnFirstEntry = menuOpen() && ariaOpen() && menuVisible();

    ui.togglePlayerActionMenu(false);
    game.render();
    const stayedClosedAfterManualClose = !menuOpen() && !ariaOpen();

    game.actingSeat = 1;
    game.render();
    game.actingSeat = 0;
    game.render();
    const openedOnNextEntry = menuOpen() && ariaOpen() && menuVisible();
    const fanWasEnabled = ui.fanCanReveal;
    ui.fanCanReveal = false;
    document.querySelector('.shared-player-hand').dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true })
    );
    ui.fanCanReveal = fanWasEnabled;
    const keptOpenWhenLookingAtCards = menuOpen() && ariaOpen();
    ui.startHumanTurnClock('smoke-turn');
    const initialSeconds = Number(ui.turnClock.dataset.seconds);
    ui.setTurnClockForTest(10);
    const reminder10 = {
      visible: !ui.dealerReminder.hidden,
      text: ui.dealerReminder.textContent,
      source: ui.dealerReminderAudio?.getAttribute('src') || '',
    };
    ui.setTurnClockForTest(5);
    const countdownWarning = ui.turnClock.classList.contains('warning') &&
      ui.turnClock.textContent.includes('5 秒后自动行动');
    const reminder5 = {
      visible: !ui.dealerReminder.hidden,
      urgent: ui.dealerReminder.classList.contains('urgent'),
      text: ui.dealerReminder.textContent,
      source: ui.dealerReminderAudio?.getAttribute('src') || '',
    };
    ui.clearHumanTurnClock();

    game.actingSeat = original.actingSeat;
    game.phase = original.phase;
    game.players[0].folded = original.folded;
    game.players[0].allIn = original.allIn;
    game.render();
    return {
      valid: true,
      closedDuringOpponent,
      openedOnFirstEntry,
      stayedClosedAfterManualClose,
      openedOnNextEntry,
      keptOpenWhenLookingAtCards,
      initialSeconds,
      countdownWarning,
      reminder10,
      reminder5,
    };
  });
  console.log('texas auto action menu:', result);
  if (!result.valid || !result.closedDuringOpponent ||
      !result.openedOnFirstEntry || !result.stayedClosedAfterManualClose ||
      !result.openedOnNextEntry || !result.keptOpenWhenLookingAtCards ||
      result.initialSeconds > 30 || result.initialSeconds < 29 ||
      !result.countdownWarning ||
      !result.reminder10.visible ||
      !result.reminder10.text.includes('10 秒') ||
      !result.reminder10.source.endsWith('dealer/timer-10.mp3') ||
      !result.reminder5.visible ||
      !result.reminder5.urgent ||
      !result.reminder5.text.includes('5 秒') ||
      !result.reminder5.source.endsWith('dealer/timer-5.mp3')) {
    errors.push('德州真人回合没有在进入轮次时自动展开行动菜单，或重复渲染会强制重开');
  }
}

async function checkTexasDealer(page, errors) {
  await page.evaluate(() => {
    const ui = window.__casinoGame && window.__casinoGame.ui;
    if (ui && ui.statusExpanded) ui.toggleStatusCard(false);
  });
  await page.waitForTimeout(230);
  const dealerNpc = await page.locator('.shared-dealer-npc').count();
  if (dealerNpc !== 1 ||
      !(await page.locator('.shared-dealer-npc').isVisible())) {
    errors.push('德州扑克缺少常驻荷官');
    return;
  }
  const dealerDisc = await page.evaluate(() => {
    const npc = document.querySelector('.shared-dealer-npc');
    const disc = npc && npc.querySelector('.shared-dealer-disc');
    const rect = disc ? disc.getBoundingClientRect() : null;
    const token = document.querySelector('.shared-dealer-token');
    const tokenRect = token ? token.getBoundingClientRect() : null;
    const scene = document.querySelector('.casino-scene').getBoundingClientRect();
    const felt = document.querySelector('.casino-felt').getBoundingClientRect();
    const community = document.querySelector('.shared-community')
      ?.getBoundingClientRect();
    const discard = document.querySelector('.shared-discard-pile')
      ?.getBoundingClientRect();
    const hint = document.querySelector('.shared-hint')
      ?.getBoundingClientRect();
    const humanSeat = document.querySelector('.shared-human-seat');
    const humanRect = humanSeat?.getBoundingClientRect();
    const handRect = document.querySelector('.shared-player-zone')
      ?.getBoundingClientRect();
    const headerRect = document.querySelector('.casino-header')
      ?.getBoundingClientRect();
    const title = document.querySelector('.casino-header h1');
    const titleRect = title?.getBoundingClientRect();
    const playerCount = window.__casinoGame
      ? window.__casinoGame.players.length : 0;
    const evenPlayers = playerCount > 0 && playerCount % 2 === 0;
    const opponentSeats = [...document.querySelectorAll('.shared-seat')]
      .map(node => node.getBoundingClientRect());
    const avatarRects = [...document.querySelectorAll(
      '.shared-seat .shared-avatar, .shared-human-seat .shared-avatar'
    )].map(avatar => avatar.getBoundingClientRect());
    const overlaps = disc ? avatarRects.some(other => {
      return Math.max(0, Math.min(rect.right, other.right) - Math.max(rect.left, other.left)) *
        Math.max(0, Math.min(rect.bottom, other.bottom) - Math.max(rect.top, other.top)) > 1;
    }) : true;
    return {
      disc: !!disc,
      titleCenterError: titleRect && headerRect ? Math.abs(
        titleRect.left + titleRect.width / 2 -
        (headerRect.left + headerRect.width / 2)
      ) : 999,
      titleDecorated: title ? getComputedStyle(title, '::before').content !==
        'none' : false,
      portraits: npc ? npc.querySelectorAll('img, .shared-chair').length : -1,
      width: rect ? Math.round(rect.width) : 0,
      height: rect ? Math.round(rect.height) : 0,
      radius: disc ? parseFloat(getComputedStyle(disc).borderRadius) : 0,
      mark: disc ? disc.textContent.trim() : '',
      token: !!token,
      tokenDisplay: token ? getComputedStyle(token).display : '',
      tokenImages: token ? token.querySelectorAll('img').length : -1,
      tokenWidth: tokenRect ? Math.round(tokenRect.width) : 0,
      tokenHeight: tokenRect ? Math.round(tokenRect.height) : 0,
      tokenRadius: token ? parseFloat(getComputedStyle(token).borderRadius) : 0,
      tokenMark: token ? token.textContent.trim() : '',
      seatMarkers: [...document.querySelectorAll(
        '.shared-seat-markers .shared-blind-badge'
      )].map(marker => marker.textContent.trim()),
      overlaps,
      dealerCentered: rect ? Math.abs(
        rect.left + rect.width / 2 - (scene.left + scene.width / 2)) < 3 : false,
      handAlignedToSeat: !!handRect && !!humanRect &&
        Math.abs(handRect.left + handRect.width / 2 -
          (humanRect.left + humanRect.width / 2)) < 4,
      handOnDealerAxis: !!handRect && !evenPlayers &&
        Math.abs(handRect.left + handRect.width / 2 -
          (scene.left + scene.width / 2)) < 4,
      dealerAboveTable: rect ? rect.bottom <= felt.top + 8 : false,
      topCenterPlayers: avatarRects.filter(other =>
        other.left < scene.left + scene.width / 2 + 90 &&
        other.right > scene.left + scene.width / 2 - 90 &&
        other.top < felt.top + 40).length,
      feltTop: Math.round(felt.top),
      feltBottom: Math.round(felt.bottom),
      flatCapsuleTable: (() => {
        const style = getComputedStyle(
          document.querySelector('.casino-felt'));
        return parseFloat(style.borderTopLeftRadius) >= felt.height / 2 - 1 &&
          !style.transform.includes('matrix3d') &&
          felt.width / felt.height > 1.6;
      })(),
      communityAtTop: !!community && community.top >= felt.top - 4 &&
        community.bottom < felt.top + felt.height * .45,
      noTexasGuide: !document.querySelector('.texas-community-guide'),
      discardNearDealer: !!discard && !!rect &&
        discard.left + discard.width / 2 > rect.left + rect.width / 2 - 4 &&
        discard.left + discard.width / 2 < rect.right + 260,
      discardInsideTable: !!discard && (() => {
        const cx = discard.left + discard.width / 2;
        const cy = discard.top + discard.height / 2;
        const radius = felt.height / 2;
        const capCenterX = Math.max(
          felt.left + radius, Math.min(cx, felt.right - radius));
        return Math.hypot(cx - capCenterX, cy - (felt.top + radius)) <= radius;
      })(),
      humanAtBottom: !!humanRect && (evenPlayers ?
        humanRect.left + humanRect.width / 2 > scene.left + scene.width * .60 &&
          humanRect.bottom > scene.top + scene.height * .65 :
        Math.abs(humanRect.left + humanRect.width / 2 -
          (scene.left + scene.width / 2)) < 4 &&
          humanRect.bottom > scene.top + scene.height * .9),
      evenPlayers,
      hintAboveDealer: !!hint && !!rect && hint.bottom <= rect.top,
      hintPlayerOverlap: hint ? avatarRects.filter(other =>
        Math.max(0, Math.min(hint.right, other.right) - Math.max(hint.left, other.left)) *
        Math.max(0, Math.min(hint.bottom, other.bottom) - Math.max(hint.top, other.top))
        > 1).length : -1,
      activeRound: window.__casinoGame && window.__casinoGame.dealer >= 0,
    };
  });
  console.log('texas dealer disc:', dealerDisc);
  await ensureTexasStatusOpen(page);
  const dealerRestart = await page.evaluate(() => {
    const button = document.querySelector(
      '.shared-status-card .shared-dealer-restart');
    return {
      count: document.querySelectorAll(
        '.shared-status-card .shared-dealer-restart').length,
      text: button ? button.textContent.trim() : '',
      label: button ? button.getAttribute('aria-label') : '',
      visible: !!button && getComputedStyle(button).visibility !== 'hidden',
    };
  });
  await page.click('.shared-dealer-npc');
  console.log('texas dealer restart:', dealerRestart);
  if (dealerRestart.count !== 1 || dealerRestart.text !== '重开' ||
      dealerRestart.label !== '重新开桌' ||
      !dealerRestart.visible) {
    errors.push('德州“重新开桌”没有放进荷官状态面板');
  }
  const bubbleCheck = await page.evaluate(() => {
    const ui = window.__casinoGame.ui;
    ui.scene.querySelectorAll('.shared-bubble').forEach(node => node.remove());
    ui.showBubble(1, '测试气泡一');
    ui.showBubble(2, '测试气泡二');
    ui.showBubble(0, '玩家行动');
    const bubbles = ui.scene.querySelectorAll('.shared-bubble').length;
    const sample = ui.scene.querySelector('.shared-bubble');
    const style = sample ? getComputedStyle(sample) : null;
    const humanBubble = ui.scene.querySelector(
      '.shared-bubble[data-seat="0"]');
    const sceneRect = ui.scene.getBoundingClientRect();
    const humanRect = humanBubble ? humanBubble.getBoundingClientRect() : null;
    const metrics = {
      fontSize: style ? parseFloat(style.fontSize) : 0,
      borderWidth: style ? parseFloat(style.borderTopWidth) : 0,
      animationName: style ? style.animationName : '',
      humanInside: !!humanRect &&
        humanRect.left >= sceneRect.left && humanRect.right <= sceneRect.right &&
        humanRect.top >= sceneRect.top && humanRect.bottom <= sceneRect.bottom,
    };
    ui.scene.querySelectorAll('.shared-bubble').forEach(node => node.remove());
    return { bubbles, holdMs: ui.bubbleConfiguredHoldMs, ...metrics };
  });
  console.log('shared bubble timing:', bubbleCheck);
  if (bubbleCheck.bubbles !== 3 || bubbleCheck.holdMs < 2000 ||
      bubbleCheck.fontSize < 13 || bubbleCheck.borderWidth < 2 ||
      !bubbleCheck.animationName.includes('shared-bubble-alert') ||
      !bubbleCheck.humanInside) {
    errors.push('玩家行动气泡不够醒目、越界或会互相清除');
  }
  const winSoundCheck = await page.evaluate(() => {
    const ui = window.__casinoGame.ui;
    const before = window.__winSoundPlays || 0;
    window.__winSoundTestIndex = (window.__winSoundTestIndex || 999990) + 1;
    const state = {
      phase: 'settled',
      handNumber: window.__winSoundTestIndex,
      seats: [{ winner: true }],
      result: { winners: [0] },
    };
    ui.maybePlayWinSound(state);
    ui.maybePlayWinSound(state);
    return (window.__winSoundPlays || 0) - before;
  });
  console.log('win sound plays:', winSoundCheck);
  if (winSoundCheck !== 1) errors.push('真人胜利音效没有每手只播放一次');
  if (!dealerDisc.disc || dealerDisc.portraits !== 0 ||
      dealerDisc.titleCenterError > 2 || !dealerDisc.titleDecorated ||
      Math.abs(dealerDisc.width - dealerDisc.height) > 1 ||
      dealerDisc.radius < dealerDisc.width / 2 ||
      dealerDisc.mark !== 'D' || dealerDisc.overlaps ||
      !dealerDisc.token || dealerDisc.tokenDisplay !== 'none' ||
      dealerDisc.tokenImages !== 0 ||
      (dealerDisc.activeRound &&
        (dealerDisc.seatMarkers.filter(label => label === 'BTN').length !== 1 ||
          dealerDisc.seatMarkers.filter(label => label === 'SB').length !== 1 ||
          dealerDisc.seatMarkers.filter(label => label === 'BB').length !== 1)) ||
      !dealerDisc.dealerCentered || !dealerDisc.dealerAboveTable ||
      !dealerDisc.flatCapsuleTable ||
      !dealerDisc.handAlignedToSeat ||
      dealerDisc.topCenterPlayers !== 0 ||
      !dealerDisc.communityAtTop || !dealerDisc.noTexasGuide ||
      !dealerDisc.discardNearDealer || !dealerDisc.discardInsideTable ||
      !dealerDisc.humanAtBottom || !dealerDisc.hintAboveDealer ||
      dealerDisc.hintPlayerOverlap !== 0) {
    errors.push('德州荷官、公共牌、弃牌堆或玩家底部位置错误');
  }
  const statusBefore = await page.evaluate(() => {
    const card = document.querySelector('.shared-status-card');
    return {
      hidden: card.classList.contains('dealer-expanded') === false,
      ariaHidden: card.getAttribute('aria-hidden'),
      expanded: document.querySelector('.shared-dealer-npc')
        .getAttribute('aria-expanded'),
    };
  });
  await page.click('.shared-dealer-npc');
  await page.waitForTimeout(500);
  const statusOpen = await page.evaluate(() => {
    const card = document.querySelector('.shared-status-card');
    const rect = card.getBoundingClientRect();
    const dealer = document.querySelector('.shared-dealer-disc').getBoundingClientRect();
    const community = document.querySelector('.shared-card-row').getBoundingClientRect();
    const hint = document.querySelector('.shared-hint');
    const avatars = [...document.querySelectorAll(
      '.shared-seat .shared-avatar, .shared-human-seat .shared-avatar'
    )].map(node => node.getBoundingClientRect());
    const header = document.querySelector('.casino-header').getBoundingClientRect();
    const phase = card.querySelector('.shared-status-phase').getBoundingClientRect();
    const meta = card.querySelector('.shared-status-meta').getBoundingClientRect();
    const playerCount = card.querySelector('.shared-player-count')
      .getBoundingClientRect();
    const overlapArea = (left, right) =>
      Math.max(0, Math.min(left.right, right.right) - Math.max(left.left, right.left)) *
      Math.max(0, Math.min(left.bottom, right.bottom) - Math.max(left.top, right.top));
    return {
      expanded: card.classList.contains('dealer-expanded'),
      ariaHidden: card.getAttribute('aria-hidden'),
      dealerExpanded: document.querySelector('.shared-dealer-npc')
        .getAttribute('aria-expanded'),
      visible: getComputedStyle(card).visibility,
      hintHidden: getComputedStyle(hint).visibility === 'hidden',
      belowHeader: rect.top >= header.bottom - 1,
      rowsStacked: meta.top >= phase.bottom - 1,
      playerRowFits: playerCount.right <= rect.right + 1 &&
        playerCount.left >= rect.left - 1,
      overlaps: avatars.concat([dealer, community]).filter(other =>
        overlapArea(rect, other) > 1).length,
    };
  });
  await page.click('.shared-dealer-npc');
  await page.waitForTimeout(500);
  const statusClosed = await page.evaluate(() => ({
    expanded: document.querySelector('.shared-status-card')
      .classList.contains('dealer-expanded'),
    ariaHidden: document.querySelector('.shared-status-card')
      .getAttribute('aria-hidden'),
  }));
  console.log('texas dealer status popover:', {
    statusBefore,
    statusOpen,
    statusClosed,
  });
  if (!statusBefore.hidden || statusBefore.ariaHidden !== 'true' ||
      statusBefore.expanded !== 'false' ||
      !statusOpen.expanded || statusOpen.ariaHidden !== 'false' ||
      statusOpen.dealerExpanded !== 'true' ||
      statusOpen.visible !== 'visible' || !statusOpen.hintHidden ||
      !statusOpen.belowHeader || !statusOpen.rowsStacked ||
      !statusOpen.playerRowFits ||
      statusOpen.overlaps !== 0 ||
      statusClosed.expanded || statusClosed.ariaHidden !== 'true') {
    errors.push('德州牌局状态栏没有默认收起、点击荷官展开或遮挡玩家');
  }
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];
  const desktopPage = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  await desktopPage.goto(url(''));
  await desktopPage.waitForTimeout(700);
  const desktopLobby = await desktopPage.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    scrollHeight: document.documentElement.scrollHeight,
    playable: document.querySelectorAll('.game-card').length,
  }));
  console.log('desktop lobby:', JSON.stringify(desktopLobby));
  if (desktopLobby.scrollHeight > desktopLobby.height) {
    errors.push('1600×1000 大厅出现纵向溢出');
  }
  const profileUi = await desktopPage.evaluate(() => {
    const modal = document.querySelector('.profile-modal');
    const chip = document.querySelector('.profile-chip');
    const closeButton = document.querySelector('.profile-close');
    const lobby = document.querySelector('.lobby');
    if (!chip || !modal || !closeButton || !lobby) return { chip: false };
    const forcedAtStart = !modal.hidden &&
      modal.dataset.required === 'true' &&
      closeButton.hidden && lobby.inert;
    modal.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
    }));
    const staysOpenAfterDismissAttempts = !modal.hidden &&
      modal.dataset.required === 'true' && lobby.inert;
    const rowsBefore = document.querySelectorAll('.profile-row').length;
    const form = document.querySelector('.profile-form');
    const input = form.querySelector('input');
    input.value = 'UI测试档案';
    form.requestSubmit();
    const names = [...document.querySelectorAll('.profile-row-name')]
      .map(node => node.textContent);
    const testRow = [...document.querySelectorAll('.profile-row')]
      .find(row => row.textContent.includes('UI测试档案'));
    if (testRow) testRow.click();
    const selectedAtStart = modal.hidden && !lobby.inert &&
      window.sessionStorage.getItem(
        'night-card-room-profile-picked-session') === '1';
    chip.click();
    const result = {
      chip: true,
      chipText: chip.textContent,
      modalOpen: !!modal && !modal.hidden,
      forcedAtStart,
      staysOpenAfterDismissAttempts,
      selectedAtStart,
      reopenedFromChip: !modal.hidden &&
        modal.dataset.required === 'false' && !closeButton.hidden,
      rowsBefore,
      names,
      adminBadges: document.querySelectorAll('.profile-admin-badge').length,
      hasAdminRow: [...document.querySelectorAll('.profile-row')].some(row =>
        row.textContent.includes('admin') &&
        row.textContent.includes('管理员')),
      desktopShell: document.documentElement.classList.contains('desktop-shell'),
      userSelect: getComputedStyle(document.body).userSelect,
    };
    const danger = document.querySelector('.profile-danger');
    if (danger && !danger.disabled) {
      danger.click();
      result.confirmOpen = !!document.querySelector('.desktop-confirm-modal');
      const cancel = document.querySelector('.desktop-confirm-cancel');
      if (cancel) cancel.click();
      result.confirmClosed = !document.querySelector('.desktop-confirm-modal');
    }
    // 清理测试档案，避免影响后面的牌桌页面。
    localStorage.removeItem('night-card-room-profiles');
    localStorage.removeItem('night-card-room-active-profile');
    sessionStorage.removeItem('night-card-room-profile-picked-session');
    return result;
  });
  console.log('lobby profile ui:', profileUi);
  if (!profileUi.chip || !profileUi.modalOpen ||
      !profileUi.forcedAtStart ||
      !profileUi.staysOpenAfterDismissAttempts ||
      !profileUi.selectedAtStart ||
      !profileUi.reopenedFromChip ||
      profileUi.rowsBefore < 1 ||
      !profileUi.names.includes('UI测试档案') ||
      !profileUi.chipText.includes('10000') ||
      profileUi.adminBadges < 1 || !profileUi.hasAdminRow ||
      !profileUi.desktopShell || profileUi.userSelect !== 'none' ||
      !profileUi.confirmOpen || !profileUi.confirmClosed) {
    errors.push('大厅本地档案入口没有正常创建或切换档案');
  }
  await desktopPage.screenshot({ path: path.join(__dirname, 'lobby-1600-preview.png') });
  await desktopPage.close();

  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', error => {
    errors.push('pageerror: ' + error.message);
    console.log('PAGEERROR:', error.stack || error.message);
  });
  page.on('console', message => {
    if (message.type() === 'error') {
      errors.push('console: ' + message.text());
      console.log('CONSOLE ERROR:', message.text());
    }
  });
  page.on('requestfailed', request => {
    const reason = request.failure()?.errorText || '';
    // 切换页面或连续语音时会主动取消排队中的音频，这不是资源缺失。
    if (reason.includes('ERR_ABORTED')) return;
    errors.push('requestfailed: ' + request.url());
    console.log('REQUEST FAILED:', request.url(), reason);
  });
  await page.addInitScript(() => {
    window.__SMOKE__ = true;
    window.__SMOKE_PAUSE_AI__ = true;
    window.__miniCardLandingAnimations = 0;
    document.addEventListener('DOMContentLoaded', () => {
      new MutationObserver(records => {
        records.forEach(record => {
          if (record.type !== 'attributes' || record.attributeName !== 'class') {
            return;
          }
          const target = record.target;
          if (target.matches('.shared-table-hole-cards .shared-mini-cards img') &&
              target.classList.contains('shared-dealt-landed')) {
            window.__miniCardLandingAnimations += 1;
          }
        });
      }).observe(document.body, {
        subtree: true,
        attributes: true,
        attributeFilter: ['class'],
      });
    });
  });

  await page.goto(url(''));
  await page.waitForTimeout(100);
  await completeStartupProfileGate(page);
  const links = await page.locator('.game-card').count();
  const pausedLinks = await page.locator('.game-card.paused').count();
  const playableLinks = await page.locator(
    '.game-card:not(.paused):not(.upcoming)'
  ).count();
  const upcomingLinks = await page.locator('.game-card.upcoming').count();
  console.log('lobby game links:', links, 'playable:', playableLinks,
    'upcoming:', upcomingLinks);
  if (links !== 11 || playableLinks !== 3 || upcomingLinks !== 0) {
    errors.push('游戏大厅可玩/待开发入口数量错误');
  }
  if (pausedLinks !== 8) errors.push('游戏大厅暂停玩法数量错误');
  const fanInitial = await page.evaluate(() => ({
    cards: document.querySelectorAll('.hero-fan-card').length,
    backs: document.querySelectorAll('.hero-fan-back').length,
    faces: document.querySelectorAll('.hero-fan-face').length,
    step: Number(document.querySelector('.hero-card-stack')
      .dataset.fanStep || 0),
    hint: document.querySelector('.hero-card-hint')?.textContent || '',
    transforms: [...document.querySelectorAll('.hero-fan-card')]
      .map(card => card.style.transform),
    topFace: document.querySelector(
      '.hero-fan-card:last-child .hero-fan-face'
    )?.getAttribute('src') || '',
  }));
  if (fanInitial.cards !== 5 || fanInitial.backs !== 0 ||
      fanInitial.faces !== 5 || fanInitial.step !== 0 ||
      !fanInitial.hint.includes('点击开扇') ||
      new Set(fanInitial.transforms).size !== 1 ||
      !fanInitial.topFace.endsWith('/AD.png')) {
    errors.push('大厅手牌没有以五张正面牌开始');
  } else {
    await page.click('.hero-card-stack');
    await page.waitForTimeout(35);
    const fanAnimations = await page.evaluate(() =>
      [...document.querySelectorAll('.hero-fan-card')]
        .reduce((sum, card) => sum + card.getAnimations().length, 0));
    if (fanAnimations === 0) {
      errors.push('大厅手牌开扇时发生瞬移，没有位移动画');
    }
    const fanFirstStep = await page.evaluate(() =>
      [...document.querySelectorAll('.hero-fan-card')]
        .map(card => card.style.transform));
    if (fanFirstStep[4] === fanInitial.transforms[4] ||
        fanFirstStep.slice(0, 4).some(
          (transform, index) => transform !== fanInitial.transforms[index]
        )) {
      errors.push('大厅第一次开扇没有先展开最上面的 A♦');
    }
    for (let step = 1; step < 6; step++) {
      await page.click('.hero-card-stack');
      await page.waitForTimeout(35);
    }
    const fanArc = await page.evaluate(() => ({
      step: Number(document.querySelector('.hero-card-stack')
        .dataset.fanStep || 0),
      arc: document.querySelector('.hero-card-stack')
        .dataset.fanArc,
      transforms: [...document.querySelectorAll('.hero-fan-card')]
        .map(card => card.style.transform),
    }));
    if (fanArc.step !== 5 || fanArc.arc !== 'true' ||
        new Set(fanArc.transforms).size !== 5) {
      errors.push('大厅五张手牌没有完成逐张开扇和圆弧');
    }
    await page.screenshot({
      path: path.join(__dirname, 'lobby-card-fan-preview.png'),
    });
    await page.locator('.hero-card-stack').press('Home');
  }
  const primaryOrder = await page.evaluate(() =>
    [...document.querySelectorAll(
      '.lobby-mode-grid .game-card:nth-child(-n + 3)'
    )]
      .map(card => ({
        href: card.getAttribute('href'),
        label: card.querySelector('h2')?.textContent.trim(),
        tag: card.querySelector('.tag')?.textContent.trim(),
      })));
  console.log('lobby primary order:', primaryOrder);
  if (primaryOrder[0]?.label !== '五张抽牌扑克' ||
      primaryOrder[1]?.href !== 'texas-holdem/index.html' ||
      primaryOrder[2]?.label !== '21 点' ||
      primaryOrder[2]?.href !== 'blackjack/index.html' ||
      primaryOrder[1]?.tag !== '完整可玩') {
    errors.push('大厅暂停入口或德州入口状态错误');
  }
  await page.screenshot({ path: path.join(__dirname, 'lobby-preview.png') });
  const gamePicker = await page.locator('#lobby-game-picker').count();
  const primaryVisible = await page.locator(
    '.lobby-mode-grid .game-card:visible'
  ).count();
  if (gamePicker !== 1 || primaryVisible !== 0) {
    errors.push('开始游戏的模式选择器没有默认收起');
  } else {
    await page.click('[data-lobby-action="start"]');
    await page.waitForTimeout(120);
    const modeCount = await page.locator(
      '.lobby-mode-grid .game-card:visible'
    ).count();
    if (modeCount !== 11) {
      errors.push('开始游戏没有展示完整十一种模式');
    }
    await page.screenshot({
      path: path.join(__dirname, 'lobby-secondary-preview.png'),
    });
    await page.click('[data-close-modal="game-picker"]');
  }
  await page.click('[data-lobby-action="settings"]');
  await page.waitForTimeout(80);
  if (!await page.locator('#lobby-settings-modal').isVisible()) {
    errors.push('大厅选项按钮没有打开设置');
  }
  if (!await page.locator('[data-lobby-action="quit-game"]').isVisible()) {
    errors.push('大厅设置没有退出游戏按钮');
  }
  const lobbyFps = await page.evaluate(() => {
    const select = document.querySelector(
      '.lobby-settings-modal [data-frame-rate]'
    );
    if (!select) return { valid: false };
    select.value = '30';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    const low = window.CasinoFrameRate.get();
    select.value = '60';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return {
      valid: true,
      low,
      reset: window.CasinoFrameRate.get(),
    };
  });
  if (!lobbyFps.valid || lobbyFps.low !== 30 || lobbyFps.reset !== 60) {
    errors.push('大厅设置中的帧率选择没有生效');
  }
  await page.click('[data-close-modal="settings"]');
  await page.click('[data-lobby-action="profile"]');
  await page.waitForTimeout(80);
  if (!await page.locator('.profile-modal').isVisible()) {
    errors.push('大厅配置按钮没有打开玩家档案');
  }
  await page.click('.profile-close');
  await page.click('[data-lobby-action="favorites"]');
  await page.waitForTimeout(40);
  const collectionState = await page.evaluate(() => ({
    visible: !document.querySelector('#lobby-collection-modal').hidden,
    hands: document.querySelector('[data-collection-hands]').textContent,
    wins: document.querySelector('[data-collection-wins]').textContent,
    winRate: document.querySelector('[data-collection-win-rate]').textContent,
    bestPot: document.querySelector('[data-collection-best-pot]').textContent,
    streak: document.querySelector('[data-collection-streak]').textContent,
    bestHand: document.querySelector(
      '[data-collection-best-hand]'
    ).textContent,
    note: document.querySelector('[data-collection-note]').textContent,
  }));
  if (!collectionState.visible ||
      !/^\d+$/.test(collectionState.hands) ||
      !/^\d+$/.test(collectionState.wins) ||
      !/^胜率 \d+%$/.test(collectionState.winRate) ||
      !/^[\d,]+$/.test(collectionState.bestPot) ||
      !/^\d+$/.test(collectionState.streak) ||
      !collectionState.bestHand.trim() ||
      !collectionState.note.trim()) {
    errors.push('大厅收藏面板统计不完整');
  }
  await page.screenshot({
    path: path.join(__dirname, 'lobby-collection-preview.png'),
  });
  await page.click('[data-close-modal="collection"]');

  const modes = [
    ['blackjack', '21 点'],
    ['texas-holdem', '德州扑克'],
    ['zha-jin-hua', '炸金花'],
    ['stud-poker', '梭哈'],
  ];
  for (const [folder, title] of modes) {
    await page.goto(url(folder));
    await page.waitForTimeout(120);
    const header = await page.locator('.casino-header h1').textContent();
    if (header !== title) errors.push(folder + ' 标题错误');
    const logDefault = await page.evaluate(() => ({
      hidden: document.querySelector('.casino-log').hidden,
      layoutHidden: document.querySelector('.casino-layout')
        .classList.contains('logs-hidden'),
    }));
    if (!logDefault.hidden || !logDefault.layoutHidden) {
      errors.push(folder + ' 牌局日志没有默认关闭');
    }
    if (folder === 'texas-holdem') {
      const scrollState = await page.evaluate(() => ({
        pageOverflowX: document.documentElement.scrollWidth > window.innerWidth,
        pageOverflowY: document.documentElement.scrollHeight > window.innerHeight,
        bodyOverflow: getComputedStyle(document.body).overflow,
        actionMenuOpen: document.querySelector('.shared-actions')
          .classList.contains('player-menu-open'),
        actionMenuVisibility: getComputedStyle(
          document.querySelector('.shared-actions')).visibility,
      }));
      console.log('texas page scroll:', scrollState);
      if (scrollState.pageOverflowX || scrollState.pageOverflowY ||
          scrollState.bodyOverflow !== 'hidden' ||
          (scrollState.actionMenuOpen &&
            scrollState.actionMenuVisibility !== 'visible') ||
          (!scrollState.actionMenuOpen &&
            scrollState.actionMenuVisibility !== 'hidden')) {
        errors.push('德州页面出现滚动区域或玩家操作菜单可见状态错误');
      }
      await checkTexasAutoActionMenu(page, errors);
    }
    await checkPotOnSide(page, title, errors);
    if (folder === 'texas-holdem') {
      await checkActionPanelLayout(page, title, errors);
    }
    const progressSteps = await page.locator('.shared-progress-step').count();
    const progressExpected = folder === 'zha-jin-hua' ? 7 :
      (folder === 'blackjack' ? 4 : 5);
    console.log(folder, 'progress steps:', progressSteps);
    if (progressSteps !== progressExpected) errors.push(folder + ' 阶段进度条不完整');
    const initialPlayers = await page.evaluate(() =>
      window.__casinoGame.players.length);
    const expectedDefault = {
      blackjack: 5, 'texas-holdem': 6, 'zha-jin-hua': null, 'stud-poker': 2,
    }[folder];
    console.log(folder, 'default players:', initialPlayers);
    if (folder === 'zha-jin-hua') {
      if (initialPlayers < 4 || initialPlayers > 6) {
        errors.push('炸金花默认人数不在 4–6 人范围');
      }
    } else if (initialPlayers !== expectedDefault) {
      errors.push(folder + ' 默认人数错误: ' + initialPlayers);
    }
    const identityUi = await page.evaluate(() => ({
      appVersion: window.CasinoAppVersion,
      versionBadge: document.querySelector(
        '.casino-version-badge'
      )?.textContent || '',
      uid: document.querySelector(
        '.casino-player-watermark'
      )?.dataset.uid || '',
      aiUidCount: document.querySelectorAll('.shared-seat-uid').length - 1,
      profileId: window.__texasProfileStore ?
        window.__texasProfileStore.getActiveId() : null,
      collisionDetected: (() => {
        const first = document.querySelector('.casino-player-watermark');
        return first && window.CasinoIdentity ?
          !window.CasinoIdentity.isUnique(
            first.dataset.uid, new Set()
          ) : false;
      })(),
      ledger: (() => {
        try {
          return JSON.parse(localStorage.getItem(
            'night-card-room-uid-ledger'
          ) || '[]');
        } catch (error) {
          return [];
        }
      })(),
    }));
    if (!identityUi.appVersion ||
        identityUi.versionBadge !== 'v' + identityUi.appVersion ||
        !/^PUID-[A-F0-9]{16}$/.test(identityUi.uid) ||
        !identityUi.collisionDetected ||
        (identityUi.profileId &&
          identityUi.uid === identityUi.profileId) ||
        identityUi.aiUidCount !== 0 ||
        !identityUi.ledger.includes(identityUi.uid) ||
        new Set(identityUi.ledger).size !== identityUi.ledger.length) {
      errors.push(folder + ' 版本号或玩家 UID 显示不完整');
    }
    if (folder === 'texas-holdem') {
      const buyInState = await page.evaluate(() => ({
        last: window.__lastBuyIn,
        startChips: window.__casinoGame.startChips,
        smallBlind: window.__casinoGame.smallBlind,
        bigBlind: window.__casinoGame.bigBlind,
        blindLevelId: window.__casinoGame.blindLevelId,
        highStakes: window.__casinoGame.highStakes,
        playerCount: window.__casinoGame.seatCount,
        playerCountRowHidden: window.__casinoGame.ui.playerCountRow.hidden,
        min: window.TexasBuyIn.MIN_BUY_IN,
        max: window.TexasBuyIn.MAX_BUY_IN,
        range: window.TexasBuyIn.getBuyInRange(
          window.__texasProfileStore.getActive().economy.coins + 2000),
        funds: window.__texasProfileStore.getActive().economy.coins,
        controller: window.__texasBuyInController?.getSession(),
        highChipPreview: (() => {
          const ui = window.__casinoGame.ui;
          const original = ui.highStakesChipMode;
          ui.setHighStakesChipMode(true);
          const chips = ui.chipBreakdown(4000);
          const quickChips = ui.chipCatalogue()
            .filter(denomination => denomination.quick !== false)
            .slice()
            .reverse();
          const catalogue = ui.chipCatalogue();
          const sceneClass = ui.scene.classList.contains(
            'shared-high-stakes-chips'
          );
          ui.setHighStakesChipMode(original);
          return {
            values: chips.map(chip => chip.value),
            sources: chips.map(chip => chip.image.split('/').pop()),
            total: chips.reduce((sum, chip) => sum + chip.value, 0),
            catalogueValues: catalogue
              .filter(chip => chip.value >= 1000)
              .map(chip => chip.value),
            quickValues: quickChips.map(chip => chip.value),
            quickSources: quickChips.map(chip => chip.image.split('/').pop()),
            sceneClass,
          };
        })(),
      }));
      console.log('texas buy-in state:', buyInState);
      if (!buyInState.last || buyInState.last.buyIn !== 2000 ||
          buyInState.startChips !== 2000 || buyInState.min !== 600 ||
          buyInState.max !== 2000 || !buyInState.range.canPlay ||
          buyInState.smallBlind !== 10 || buyInState.bigBlind !== 20 ||
          buyInState.blindLevelId !== 'classic' ||
          buyInState.highStakes !== false ||
          buyInState.last.smallBlind !== 10 ||
          buyInState.last.bigBlind !== 20 ||
          buyInState.last.blindLevelId !== 'classic' ||
          !buyInState.controller || buyInState.controller.buyIn !== 2000 ||
          buyInState.last.playerCount !== 6 ||
          buyInState.playerCount !== 6 ||
          buyInState.playerCountRowHidden !== true ||
          buyInState.controller.playerCount !== 6 ||
          buyInState.controller.smallBlind !== 10 ||
          buyInState.controller.bigBlind !== 20 ||
          buyInState.highChipPreview.total !== 4000 ||
          buyInState.highChipPreview.values.some(value => value < 50) ||
          buyInState.highChipPreview.values.join(',') !== '2000,2000' ||
          buyInState.highChipPreview.sources.join(',') !==
            'chip-emerald-2000.png,chip-emerald-2000.png' ||
          buyInState.highChipPreview.catalogueValues.join(',') !==
            '50000,10000,5000,2000,1000' ||
          buyInState.highChipPreview.quickValues.join(',') !==
            '1000,2000,5000,10000,50000' ||
          buyInState.highChipPreview.quickSources.join(',') !==
            'chip-marble-white-1000.png,chip-emerald-2000.png,' +
            'chip-ultramarine-5000.png,chip-deep-red-10000.png,' +
            'chip-marble-black-50000.png' ||
          !buyInState.highChipPreview.sceneClass ||
          (buyInState.controller &&
            !buyInState.controller.unlimitedFunds &&
            buyInState.funds !== 8000)) {
        errors.push('德州进入前买入或资金池扣除不正确');
      }
    }
    if (folder === 'texas-holdem') await checkTexasDealer(page, errors);
    if (folder === 'texas-holdem') {
      const voiceState = await page.evaluate(() => {
        const ui = window.__casinoGame.ui;
        ui.voiceEnabled = true;
        ui.voiceAnnouncements = true;
        ui.ensureSeatVoiceProfiles(window.__casinoGame.players.length);
        const profiles = ui.seatVoiceProfiles.slice();
        ui.playVoice('raise', {
          seat: 1, amount: 200, pot: 120, chips: 1800, emotion: 'confident',
        });
        const firstRaise = window.__lastVoiceCue;
        ui.playVoice('raise', {
          seat: 1, amount: 70, pot: 120, chips: 1600,
        });
        const composedRaise = window.__lastVoiceCue;
        ui.playVoice('allin', {
          seat: 2, amount: 2000, pot: 900, chips: 0,
          emotion: 'excited', intensity: 1,
        });
        const allIn = window.__lastVoiceCue;
        ui.playVoice('raise', {
          seat: 1, amount: 40, pot: 160, chips: 1500,
        });
        const stableRaise = window.__lastVoiceCue;
        return {
          profiles,
          seatCount: window.__casinoGame.players.length,
          firstRaise,
          composedRaise,
          allIn,
          stableRaise,
          checkVariants: ui.ensureVoicePool(profiles[1], 'check').length,
          raiseVariants: ui.ensureVoicePool(profiles[1], 'raise-200').length,
          profileAudio: ['christopher', 'guy', 'ryan'].map(profile => ({
            profile,
            check: ui.ensureVoicePool(profile, 'check').length,
            raise70: ui.ensureVoicePool(profile, 'raise-70').length,
          })),
        };
      });
      console.log('texas voice routing:', voiceState);
      if (voiceState.profiles.length !== voiceState.seatCount ||
          !voiceState.profiles.includes('andrew') ||
          !voiceState.profiles.includes('brian') ||
          !voiceState.profiles.includes('christopher') ||
          !voiceState.profiles.includes('guy') ||
          !voiceState.profiles.includes('ryan')) {
        errors.push('德州扑克未把五套普通玩家男声分配给所有座位');
      }
      if (voiceState.profileAudio.some(profile =>
          profile.check !== 3 || profile.raise70 !== 1)) {
        errors.push('新增声线缺少 Check 变体或动态加注语音');
      }
      if (voiceState.firstRaise.assetName !== 'raise-200' ||
          voiceState.firstRaise.profile !== voiceState.profiles[1]) {
        errors.push('德州扑克加注金额没有命中专用语音');
      }
      if (voiceState.composedRaise.assetName !== 'raise-70' ||
          voiceState.composedRaise.amount !== 70 ||
          voiceState.composedRaise.composed ||
          (voiceState.composedRaise.segments || []).length) {
        errors.push('未预录金额没有直接使用完整加注句');
      }
      if (voiceState.stableRaise.profile !== voiceState.profiles[1]) {
        errors.push('同一德州扑克座位切换了音色');
      }
      if (voiceState.checkVariants < 2 || voiceState.raiseVariants < 2) {
        errors.push('德州口语变体没有加载');
      }
      if (voiceState.allIn.emotion !== 'excited' ||
          voiceState.allIn.intensity < .88 ||
          voiceState.allIn.playbackRate < .99) {
        errors.push('All-in 语音没有进入高情绪强度');
      }
      await page.click('.shared-settings-button');
      const backOptionCount = await page.locator('.shared-back-option').count();
      await page.click('.shared-back-option[data-design="ornate"]');
      const sharedBackState = await page.evaluate(() => ({
        design: window.__sharedCardBackDesign,
        file: window.__sharedCardBackFile,
        rootImage: getComputedStyle(document.documentElement)
          .getPropertyValue('--card-back-image').trim(),
        stored: window.CasinoProfiles &&
          window.CasinoProfiles.getSetting
          ? window.CasinoProfiles.getSetting(
            'five-card-draw-card-back-design', null)
          : localStorage.getItem('five-card-draw-card-back-design'),
      }));
      await page.click('.shared-back-option[data-design="classic"]');
      const backColorOptionCount =
        await page.locator('.shared-back-color').count();
      await page.click('.shared-back-color[data-color="oxblood"]');
      const sharedBackColorState = await page.evaluate(() => ({
        color: window.__sharedCardBackColor,
        file: window.__sharedCardBackFile,
        rootImage: getComputedStyle(document.documentElement)
          .getPropertyValue('--card-back-image').trim(),
        stored: window.CasinoProfiles &&
          window.CasinoProfiles.getSetting
          ? window.CasinoProfiles.getSetting(
            'five-card-draw-card-back-color', null)
          : localStorage.getItem('five-card-draw-card-back-color'),
        selected: document.querySelectorAll('.shared-back-color.selected').length,
      }));
      const nameStyleButton = page.getByLabel('切换德州玩家名字风格');
      const nameStyleButtonExists = await nameStyleButton.count() === 1;
      await nameStyleButton.click();
      const commonNames = await page.evaluate(() => ({
        style: window.__casinoGame.nameStyle,
        human: window.__casinoGame.players[0].name,
        names: window.__casinoGame.players.slice(1).map(player => player.name),
        profiles: window.__casinoGame.ui.seatVoiceProfiles.slice(1),
        avatars: window.__casinoGame.players.slice(1).map(player => player.avatar || ''),
        label: document.querySelector(
          '[aria-label="切换德州玩家名字风格"]').textContent,
      }));
      await nameStyleButton.click();
      const simpleNames = await page.evaluate(() => ({
        style: window.__casinoGame.nameStyle,
        human: window.__casinoGame.players[0].name,
        names: window.__casinoGame.players.slice(1).map(player => player.name),
        profiles: window.__casinoGame.ui.seatVoiceProfiles.slice(1),
        avatars: window.__casinoGame.players.slice(1).map(player => player.avatar || ''),
        label: document.querySelector(
          '[aria-label="切换德州玩家名字风格"]').textContent,
      }));
      await page.click('.shared-settings-close');
      console.log('shared card back:', backOptionCount, sharedBackState);
      console.log('texas common names:', commonNames);
      console.log('texas simple names:', simpleNames);
      if (backOptionCount !== 2 ||
          sharedBackState.design !== 'ornate' ||
          sharedBackState.file !== 'card_back-ornate.svg' ||
          !sharedBackState.rootImage.includes('card_back-ornate.svg') ||
          sharedBackState.stored !== 'ornate') {
        errors.push('共享牌桌设置未应用第二款牌背');
      }
      if (backColorOptionCount !== 4 ||
          sharedBackColorState.color !== 'oxblood' ||
          sharedBackColorState.file !== 'card_back-members-band-oxblood.svg' ||
          !sharedBackColorState.rootImage.includes(
            'card_back-members-band-oxblood.svg') ||
          sharedBackColorState.stored !== 'oxblood' ||
          sharedBackColorState.selected !== 1) {
        errors.push('共享牌桌设置未应用酒红会员色带');
      }
      if (!nameStyleButtonExists || commonNames.style !== 'common' ||
          commonNames.human !== '您' ||
          new Set(commonNames.names).size !== commonNames.names.length ||
          commonNames.names.some(name =>
            !['James Carter', 'Michael Reed', 'David Brooks',
              'Chris Walker', 'Daniel Hayes', 'Matthew Cole',
              'Ryan Bennett', 'Eric Sullivan', 'Alexander Morgan'].includes(name)) ||
          commonNames.profiles.includes('libby') ||
          commonNames.avatars.some(Boolean) ||
          commonNames.label !== '玩家名字：常见') {
        errors.push('德州普通玩家没有统一使用男性姓名和头像');
      }
      if (simpleNames.style !== 'simple' ||
          simpleNames.human !== '您' ||
          new Set(simpleNames.names).size !== simpleNames.names.length ||
          simpleNames.names.some(name => name.length > 8) ||
          simpleNames.names.some((name, index) =>
            !['Jack', 'John', 'Tom', 'Sam', 'Bill', 'Nick',
                'Joe', 'Charlie', 'Frank'].includes(name)) ||
          simpleNames.profiles.includes('libby') ||
          simpleNames.avatars.some(Boolean) ||
          simpleNames.label !== '玩家名字：简单') {
        errors.push('德州普通玩家没有统一使用男性姓名和头像');
      }
    }
    if (await page.locator('.shared-player-count select').count() !== 1) {
      errors.push(folder + ' 缺少人数选择');
    } else {
      if (folder === 'texas-holdem') {
        const countRowHidden = await page.evaluate(() =>
          document.querySelector('.shared-player-count')?.hidden === true);
        if (!countRowHidden) {
          errors.push('德州进入牌桌后仍显示人数选择');
        }
        await page.evaluate(() =>
          window.__casinoGame.action('setPlayers', 10));
      } else {
        await selectPlayerCount(page, 10, false);
      }
      const tenPlayers = await page.evaluate(() => ({
        count: window.__casinoGame.players.length,
        names: window.__casinoGame.players.slice(1).map(player => player.name),
        humanName: window.__casinoGame.players[0].name,
      }));
      console.log(folder, 'max players:', tenPlayers.count);
      const wrongNames = folder === 'texas-holdem' ?
        new Set(tenPlayers.names).size !== 9 ||
          tenPlayers.names.some(name => !/^[A-Za-z .'-]+$/.test(name)) ||
          tenPlayers.humanName !== '您' :
        tenPlayers.names.some(name => !name.includes(
          folder === 'stud-poker' ? '法国赌神皮尔卡松' : '玩家'));
      if (tenPlayers.count !== 10 || wrongNames) {
        errors.push(folder + ' 无法组成 10 人桌或对手名称错误');
      }
      if (folder === 'texas-holdem') {
        await checkTexasDealer(page, errors);
        await checkSeatOrder(page, title + ' 10 人桌', errors);
        await checkTexasSeatSymmetry(page, title + ' 10 人桌', errors);
      }
      if (folder === 'texas-holdem') {
        await checkActionPanelLayout(page, title + ' 10 人桌', errors);
      }
      if (folder === 'texas-holdem') {
        await page.evaluate(value =>
          window.__casinoGame.action('setPlayers', value), initialPlayers);
      } else {
        await selectPlayerCount(page, initialPlayers, false);
      }
    }
    await checkSeatOrder(page, title, errors);
    if (folder === 'texas-holdem') {
      await checkTexasSeatSymmetry(page, title, errors);
    }
    if (folder === 'texas-holdem') {
      await ensureTexasStatusOpen(page);
      await page.evaluate(() => {
        window.__casinoGame.action('setPlayers', 4);
        window.__casinoGame.action('start');
      });
      await page.waitForFunction(
        () => window.__casinoGame &&
          window.__casinoGame.players.length === 4 &&
          window.__casinoGame.phase !== 'idle',
        null,
        { timeout: 3000 }
      );
      const actionMenuAfterStart = await page.evaluate(() => ({
        open: document.querySelector('.shared-actions')
          ?.classList.contains('player-menu-open') || false,
        dealing: document.querySelector('.shared-actions')
          ?.classList.contains('dealing') || false,
        actingSeat: window.__casinoGame.actingSeat,
      }));
      if (actionMenuAfterStart.open &&
          (actionMenuAfterStart.dealing || actionMenuAfterStart.actingSeat !== 0)) {
        errors.push('德州玩家操作菜单在发牌或对手回合被错误展开');
      }
      await page.waitForTimeout(32);
      await page.screenshot({ path: path.join(__dirname, 'texas-dealing-preview.png') });
      await page.waitForTimeout(220);
      const shufflePlays = await page.evaluate(() =>
        window.__texasShufflePlays || 0);
      console.log('texas shuffle before deal:', shufflePlays);
      if (shufflePlays < 1) {
        errors.push('德州荷官发牌前没有播放洗牌音效');
      }
      const deckAim = await page.evaluate(() => ({
        angles: window.__dealAimAngles || [],
        currentAngle: Number(document.querySelector('.shared-deck')
          ?.dataset.aimAngle || 0),
        settled: document.querySelector('.shared-deck')
          ?.dataset.dealSettled === 'true',
        curveSettled: document.querySelector('.shared-deck')
          ?.dataset.curveSettled === 'true',
        curveSeen: window.__deckCurveSeen === true,
        curveTurns: window.__deckCurveTurns || [],
        transform: getComputedStyle(
          document.querySelector('.shared-deck')).transform,
      }));
      console.log('texas deck aiming:', deckAim);
      if (new Set(deckAim.angles).size < 3 ||
          deckAim.angles.some(angle => !Number.isFinite(angle)) ||
          !deckAim.settled || deckAim.currentAngle !== 0 ||
          !deckAim.curveSeen || !deckAim.curveSettled ||
          deckAim.curveTurns.length < 3 ||
          deckAim.curveTurns.some(turn =>
            !Number.isFinite(turn.curveX) ||
            !Number.isFinite(turn.curveY) ||
            Math.hypot(turn.curveX, turn.curveY) < 2) ||
          deckAim.transform === 'none') {
        errors.push('德州荷官牌叠没有沿曲线转向玩家再发牌');
      }
      const texasFour = await page.evaluate(() => ({
        players: window.__casinoGame.players.length,
        seatCount: window.__casinoGame.seatCount,
        countRowHidden: document.querySelector(
          '.shared-player-count'
        ).hidden,
      }));
      console.log('texas 4-player start:', texasFour);
      if (texasFour.players !== 4 || texasFour.seatCount !== 4 ||
          !texasFour.countRowHidden) {
        errors.push('德州扑克 4 人桌开局人数错误或人数选择未隐藏');
      }
      const tableHoleCards = await page.evaluate(() => {
        const felt = document.querySelector('.casino-felt').getBoundingClientRect();
        const holders = [...document.querySelectorAll('.shared-table-hole-cards')];
        const cards = holders.flatMap(holder =>
          [...holder.querySelectorAll('.shared-mini-cards img')]);
        const outside = cards.filter(card => {
          const rect = card.getBoundingClientRect();
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          const radius = felt.height / 2;
          const capCenterX = Math.max(
            felt.left + radius, Math.min(x, felt.right - radius));
          return Math.hypot(x - capCenterX, y - (felt.top + radius)) > radius;
        }).length;
        const discard = document.querySelector('.shared-discard-pile')
          ?.getBoundingClientRect();
        const discardOverlap = discard ? cards.reduce((sum, card) => {
          const rect = card.getBoundingClientRect();
          return sum + Math.max(0,
            Math.min(rect.right, discard.right) - Math.max(rect.left, discard.left)) *
            Math.max(0,
              Math.min(rect.bottom, discard.bottom) - Math.max(rect.top, discard.top));
        }, 0) : 0;
        const handAngles = holders.map(holder =>
          Number(holder.dataset.handAngle));
        const scene = document.querySelector('.casino-scene')
          .getBoundingClientRect();
        const seatCount = holders.length + 1;
        const points = window.CasinoUI.seatPointsForCount(seatCount, 'texas');
        const positionErrors = holders.map(holder => {
          const point = points[Number(holder.dataset.seat)];
          const rect = holder.getBoundingClientRect();
          const expectedX = scene.left + scene.width *
            (50 + (point[0] - 50) * .64) / 100;
          const expectedY = scene.top + scene.height *
            (50 + (point[1] - 50) * .64) / 100;
          return Math.hypot(
            rect.left + rect.width / 2 - expectedX,
            rect.top + rect.height / 2 - expectedY
          );
        });
        const expectedAngles = holders.map(holder => {
          const point = points[Number(holder.dataset.seat)];
          const x = 50 + (point[0] - 50) * .64;
          const y = 50 + (point[1] - 50) * .64;
          const towardCenter = Math.atan2(50 - y, 50 - x) * 180 / Math.PI;
          let normalized = towardCenter + 90;
          while (normalized > 180) normalized -= 360;
          while (normalized < -180) normalized += 360;
          return Math.round(normalized);
        });
        const angleErrors = handAngles.map((angle, index) => {
          let difference = Math.abs(angle - expectedAngles[index]);
          if (difference > 180) difference = 360 - difference;
          return difference;
        });
        return {
          holders: holders.length,
          cards: cards.length,
          seatMiniCards: document.querySelectorAll(
            '.shared-seat .shared-mini-cards').length,
          outside,
          discardOverlap: Math.round(discardOverlap),
          handAngles,
          landingAnimations: window.__miniCardLandingAnimations || 0,
          flightScales: window.__miniCardFlightScales || [],
          maxRingPositionError: Math.max(...positionErrors, 0),
          maxHandAngleError: Math.max(...angleErrors, 0),
        };
      });
      console.log('texas opponent table cards:', tableHoleCards);
      if (tableHoleCards.holders !== 3 || tableHoleCards.cards !== 6 ||
          tableHoleCards.seatMiniCards !== 0 || tableHoleCards.outside !== 0 ||
          tableHoleCards.discardOverlap > 1 ||
          tableHoleCards.maxRingPositionError > 2 ||
          tableHoleCards.maxHandAngleError > 1 ||
          tableHoleCards.landingAnimations !== 0 ||
          !tableHoleCards.flightScales.length ||
          tableHoleCards.flightScales.some(sample =>
            Math.abs(sample.scale - sample.expected) > .001) ||
          tableHoleCards.handAngles.some(angle => angle === 0) ||
          new Set(tableHoleCards.handAngles).size < 2) {
        errors.push('德州其他玩家底牌没有随头像均匀环绕圆桌或与弃牌堆过近');
      }
      for (const crowdedCount of [8, 10]) {
        await selectPlayerCount(page, crowdedCount, true);
        await page.waitForFunction(expected => {
          const game = window.__casinoGame;
          return game && game.players.length === expected &&
            game.phase !== 'idle';
        }, crowdedCount, { timeout: 3000 });
        await page.waitForTimeout(100);
        const crowdedDiscard = await page.evaluate(() => {
          const scene = document.querySelector('.casino-scene');
          const sceneRect = scene.getBoundingClientRect();
          const discard = document.querySelector('.shared-discard-pile')
            .getBoundingClientRect();
          const holders = [...document.querySelectorAll(
            '.shared-table-hole-cards')];
          const cards = holders.flatMap(holder =>
            [...holder.querySelectorAll('.shared-mini-cards img')]);
          const overlap = cards.reduce((sum, card) => {
            const rect = card.getBoundingClientRect();
            return sum + Math.max(0,
              Math.min(rect.right, discard.right) - Math.max(rect.left, discard.left)) *
              Math.max(0,
                Math.min(rect.bottom, discard.bottom) - Math.max(rect.top, discard.top));
          }, 0);
          const points = window.CasinoUI.seatPointsForCount(
            window.__casinoGame.players.length, 'texas');
          const positionErrors = holders.map(holder => {
            const point = points[Number(holder.dataset.seat)];
            const rect = holder.getBoundingClientRect();
            let expectedHandX;
            let expectedHandY;
            if (window.__casinoGame.players.length === 8) {
              [expectedHandX, expectedHandY] =
                window.CasinoUI.texasEightSeatHandPoint(
                  Number(holder.dataset.seat));
            } else {
              const seatAngle = Math.atan2(
                (point[1] - 56) / 50,
                (point[0] - 50) / 44
              );
              expectedHandX = Math.max(14, Math.min(86,
                50 + Math.cos(seatAngle) * 44));
              expectedHandY = Math.max(24, Math.min(64,
                44 + Math.sin(seatAngle) * 20));
            }
            const expectedX = sceneRect.left + sceneRect.width *
              expectedHandX / 100;
            const expectedY = sceneRect.top + sceneRect.height *
              expectedHandY / 100;
            return Math.hypot(
              rect.left + rect.width / 2 - expectedX,
              rect.top + rect.height / 2 - expectedY);
          });
          return {
            players: window.__casinoGame.players.length,
            cards: cards.length,
            overlap: Math.round(overlap),
            maxPositionError: Math.max(...positionErrors, 0),
            manySeats: scene.classList.contains('many-seats'),
            discardLeft: Math.round(discard.left),
            discardTop: Math.round(discard.top),
          };
        });
        console.log('texas crowded discard clearance:', crowdedCount,
          crowdedDiscard);
        if (crowdedDiscard.players !== crowdedCount ||
            crowdedDiscard.cards !== (crowdedCount - 1) * 2 ||
            !crowdedDiscard.manySeats ||
            crowdedDiscard.overlap > 1 ||
            crowdedDiscard.maxPositionError > 2) {
          errors.push(crowdedCount +
            ' 人桌弃牌堆遮挡其他玩家手牌或多人桌布局未生效');
        }
      }
      await selectPlayerCount(page, 4, true);
      await page.waitForFunction(() => {
        const game = window.__casinoGame;
        return game && game.players.length === 4 && game.phase !== 'idle';
      }, null, { timeout: 3000 });
      await page.waitForTimeout(100);
      const perspective = await page.evaluate(() => {
        const button = document.querySelector('.shared-test-action.peek-hands');
        const faceUpCount = () => [...document.querySelectorAll(
          '.shared-table-hole-cards .shared-mini-cards img'
        )].filter(img => !img.getAttribute('src').includes('card_back')).length;
        const cardCount = () => document.querySelectorAll(
          '.shared-table-hole-cards .shared-mini-cards img').length;
        const styleCount = () => document.querySelectorAll(
          '.shared-seat .style-pill').length;
        const predictedCount = () => document.querySelectorAll(
          '.shared-predicted-winner-badge').length;
        const ui = window.__casinoGame.ui;
        ui.setAdminEnabled(false);
        window.__casinoGame.render();
        const nonAdminStyles = styleCount();
        const nonAdminPredictions = predictedCount();
        ui.setAdminEnabled(true);
        const before = faceUpCount();
        button.click();
        const on = {
          faces: faceUpCount(),
          cards: cardCount(),
          styles: styleCount(),
          predictions: predictedCount(),
          text: button.textContent.trim(),
          pressed: button.getAttribute('aria-pressed'),
        };
        button.click();
        const off = {
          faces: faceUpCount(),
          styles: styleCount(),
          text: button.textContent.trim(),
          pressed: button.getAttribute('aria-pressed'),
        };
        const futureButton = document.querySelector(
          '.shared-test-action.future-winner');
        const futureBefore = {
          text: futureButton.textContent.trim(),
          pressed: futureButton.getAttribute('aria-pressed'),
          predictions: predictedCount(),
        };
        futureButton.click();
        const futureOff = {
          text: futureButton.textContent.trim(),
          pressed: futureButton.getAttribute('aria-pressed'),
          predictions: predictedCount(),
        };
        futureButton.click();
        const futureOn = {
          text: futureButton.textContent.trim(),
          pressed: futureButton.getAttribute('aria-pressed'),
          predictions: predictedCount(),
        };
        return {
          before, on, off, nonAdminStyles, nonAdminPredictions,
          futureBefore, futureOff, futureOn,
        };
      });
      console.log('texas perspective toggle:', perspective);
      if (perspective.before !== 0 ||
          perspective.on.faces !== perspective.on.cards ||
          perspective.nonAdminStyles !== 0 ||
          perspective.nonAdminPredictions !== 0 ||
          perspective.on.styles < 1 ||
          perspective.on.predictions < 1 ||
          perspective.futureBefore.text !== '预知：开' ||
          perspective.futureBefore.pressed !== 'true' ||
          perspective.futureBefore.predictions < 1 ||
          perspective.futureOff.text !== '预知：关' ||
          perspective.futureOff.pressed !== 'false' ||
          perspective.futureOff.predictions !== 0 ||
          perspective.futureOn.text !== '预知：开' ||
          perspective.futureOn.pressed !== 'true' ||
          perspective.futureOn.predictions < 1 ||
          perspective.off.styles !== 0 ||
          perspective.on.text !== '透视：开' ||
          perspective.on.pressed !== 'true' ||
          perspective.off.faces !== 0 ||
          perspective.off.text !== '透视：关' ||
          perspective.off.pressed !== 'false') {
        errors.push('德州透视开关没有正确显示或恢复所有玩家手牌');
      }
      const measureHumanHandClearance = () => page.evaluate(() => {
        const union = nodes => nodes.length ? nodes.reduce((bounds, node) => {
          const rect = node.getBoundingClientRect();
          return {
            left: Math.min(bounds.left, rect.left),
            top: Math.min(bounds.top, rect.top),
            right: Math.max(bounds.right, rect.right),
            bottom: Math.max(bounds.bottom, rect.bottom),
          };
        }, { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }) :
          { left: 0, top: 0, right: 0, bottom: 0 };
        const overlap = (left, right) =>
          Math.max(0, Math.min(left.right, right.right) - Math.max(left.left, right.left)) *
          Math.max(0, Math.min(left.bottom, right.bottom) - Math.max(left.top, right.top));
        const hand = union([...document.querySelectorAll(
          '.shared-player-hand .shared-card-slot')]);
        const avatar = document.querySelector(
          '.shared-human-seat .shared-chair').getBoundingClientRect();
        return {
          players: window.__casinoGame.players.length,
          potOverlap: Math.round([...document.querySelectorAll('.shared-pile-chip')]
            .reduce((sum, node) => sum + overlap(hand, node.getBoundingClientRect()), 0)),
          opponentOverlap: Math.round([...document.querySelectorAll(
            '.shared-table-hole-cards .shared-mini-cards img')]
            .reduce((sum, node) => sum + overlap(hand, node.getBoundingClientRect()), 0)),
          avatarOverlap: Math.round(overlap(hand, avatar)),
        };
      });
      await page.evaluate(() => { window.__SMOKE_PAUSE_AI__ = true; });
      const evenHandClearance = await measureHumanHandClearance();
      await selectPlayerCount(page, 5, true);
      await page.waitForFunction(() =>
        window.__casinoGame.players.length === 5 &&
        window.__casinoGame.phase !== 'idle', null, { timeout: 3000 });
      await page.waitForTimeout(180);
      const oddHandClearance = await measureHumanHandClearance();
      console.log('texas human hand clearance:', {
        evenHandClearance,
        oddHandClearance,
      });
      if (evenHandClearance.potOverlap > 1 ||
          evenHandClearance.opponentOverlap > 1 ||
          evenHandClearance.avatarOverlap > 1 ||
          oddHandClearance.potOverlap > 1 ||
          oddHandClearance.opponentOverlap > 1 ||
          oddHandClearance.avatarOverlap > 1) {
        errors.push('德州真人手牌仍遮挡底池、其他玩家底牌或本人头像');
      }
      await selectPlayerCount(page, 4, true);
      await page.waitForFunction(() =>
        window.__casinoGame.players.length === 4 &&
        window.__casinoGame.phase !== 'idle', null, { timeout: 3000 });
      await checkTexasDealer(page, errors);
      await checkTexasSeatSymmetry(page, title + ' 4 人桌', errors);
      const blindMarkers = await page.evaluate(() =>
        [...document.querySelectorAll('.shared-blind-badge')]
          .filter(badge => !badge.hidden)
          .map(badge => {
            const rect = badge.getBoundingClientRect();
            const style = getComputedStyle(badge);
            return {
              text: badge.textContent.trim(),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
              fontSize: parseFloat(style.fontSize),
              borderWidth: parseFloat(style.borderTopWidth),
            };
          })
          .sort((left, right) => left.text.localeCompare(right.text)));
      console.log('texas blind markers:', blindMarkers);
      if (blindMarkers.map(marker => marker.text).join(',') !== 'BB,BTN,SB' ||
          blindMarkers.some(marker =>
            marker.width < 34 || marker.height < 20 ||
            marker.fontSize < 12 || marker.borderWidth < 2)) {
        errors.push('德州桌面没有同时标出 BTN、SB 和 BB');
      }
      const turnHandoffStart = await page.evaluate(() => {
        const game = window.__casinoGame;
        const ui = game.ui;
        const from = game.actingSeat;
        const player = game.players[from];
        const action = game.callAmount(player) > 0 ? 'call' : 'check';
        const seatNode = seat => seat === 0 ? ui.humanSeat :
          ui.seatsBox.querySelector('.shared-seat[data-seat="' + seat + '"]');
        game.actPlayer(from, action);
        const to = game.actingSeat;
        return {
          from,
          to,
          oldActive: seatNode(from)?.classList.contains('active'),
          nextActive: seatNode(to)?.classList.contains('active'),
        };
      });
      await page.waitForTimeout(75);
      const turnHandoffEnd = await page.evaluate(({ from, to }) => {
        const ui = window.__casinoGame.ui;
        const seatNode = seat => seat === 0 ? ui.humanSeat :
          ui.seatsBox.querySelector('.shared-seat[data-seat="' + seat + '"]');
        return {
          oldActive: seatNode(from)?.classList.contains('active'),
          nextActive: seatNode(to)?.classList.contains('active'),
        };
      }, turnHandoffStart);
      console.log('texas turn handoff:', { turnHandoffStart, turnHandoffEnd });
      if (!turnHandoffStart.oldActive || turnHandoffStart.nextActive ||
          turnHandoffEnd.oldActive || !turnHandoffEnd.nextActive) {
        errors.push('德州行动高亮没有在气泡出现后延迟交给下一位玩家');
      }
      await page.waitForTimeout(140);
      const texasChips = await page.evaluate(() => {
        const chips = [...document.querySelectorAll('.shared-pile-chip')];
        const blindChips = chips.filter(chip => chip.dataset.blindRole);
        const blindRects = blindChips.map(chip => chip.getBoundingClientRect());
        const card = document.querySelector('.shared-player-hand .shared-card-slot');
        return {
          pile: chips.length,
          flying: document.querySelectorAll('.shared-flying-chip').length,
          deals: window.__sharedDealAnimations || 0,
          chipDiameter: chips.length ?
            parseFloat(getComputedStyle(chips[0]).width) : 0,
          cardWidth: card ? parseFloat(getComputedStyle(card).width) : 0,
          chipCardRatio: chips.length && card ?
            parseFloat(getComputedStyle(chips[0]).width) /
              parseFloat(getComputedStyle(card).width) : 0,
          blindChipCount: blindChips.length,
          blindSpreadX: blindRects.length ? Math.round(Math.max(
            ...blindRects.map(rect => rect.left + rect.width / 2)) -
            Math.min(...blindRects.map(rect => rect.left + rect.width / 2))) : 0,
          blindSpreadY: blindRects.length ? Math.round(Math.max(
            ...blindRects.map(rect => rect.top + rect.height / 2)) -
            Math.min(...blindRects.map(rect => rect.top + rect.height / 2))) : 0,
        };
      });
      console.log('texas chip animation:', texasChips);
      if (texasChips.pile < 1 && texasChips.flying < 1) {
        errors.push('德州扑克下注没有筹码动画');
      }
      if (texasChips.deals < 8) {
        errors.push('德州扑克底牌没有从荷官逐张发出');
      }
      if (texasChips.chipDiameter < 50 || texasChips.chipDiameter > 52 ||
          texasChips.chipCardRatio < .62 ||
          texasChips.chipCardRatio > .65) {
        errors.push('德州筹码没有按照 40mm / 63mm 的标准牌比例显示');
      }
      if (texasChips.blindChipCount < 2 ||
          texasChips.blindSpreadX > 30 ||
          texasChips.blindSpreadY > 16) {
        errors.push('初始大小盲筹码没有相对整齐地集中在桌心');
      }
      const potQuickView = await page.evaluate(() => {
        const game = window.__casinoGame;
        const pile = document.querySelector('.shared-chip-pile');
        pile.click();
        const popup = document.querySelector('.shared-pot-quick-view');
        const popupRect = popup.getBoundingClientRect();
        const dealerRect = document.querySelector('.shared-dealer-disc')
          .getBoundingClientRect();
        return {
          pot: Number(pile.dataset.pot),
          text: popup.textContent,
          visible: popup.classList.contains('visible'),
          views: window.__potQuickViews || 0,
          nearDealer: Math.abs(
            popupRect.left + popupRect.width / 2 -
            (dealerRect.left + dealerRect.width / 2)
          ) < 2 && popupRect.bottom <= dealerRect.top,
        };
      });
      console.log('texas pot quick view:', potQuickView);
      if (!potQuickView.pot || !potQuickView.text.includes(String(potQuickView.pot)) ||
          !potQuickView.visible || potQuickView.views < 1 ||
          !potQuickView.nearDealer) {
        errors.push('点击底池筹码没有快速显示当前底池数量');
      }
      const flightPlan = await page.evaluate(() => {
        const ui = window.__casinoGame.ui;
        ui.chipLayer.innerHTML = '';
        ui.clearPileChips();
        ui.animateBetChips(1, 115, false);
        const flying = [...ui.chipLayer.querySelectorAll('.shared-flying-chip')];
        return {
          chips: flying.length,
          starts: new Set(flying.map(chip =>
            chip.style.left + '|' + chip.style.top)).size,
          midpoints: new Set(flying.map(chip =>
            chip.dataset.flightMidX + '|' + chip.dataset.flightMidY)).size,
          targets: new Set(flying.map(chip =>
            chip.dataset.flightTargetX + '|' + chip.dataset.flightTargetY)).size,
          modes: new Set(flying.map(chip => chip.dataset.flightMode)).size,
          directRandom: flying.every(chip =>
            chip.dataset.flightMode === 'direct-random'),
        };
      });
      console.log('texas chip flight plan:', flightPlan);
      if (flightPlan.chips < 2 || flightPlan.starts !== 1 ||
          flightPlan.midpoints < 2 || flightPlan.targets < 2 ||
          flightPlan.modes !== 1 || !flightPlan.directRandom) {
        errors.push('筹码没有直接飞向筹码堆内随机落点');
      }
      await page.waitForTimeout(120);
      await page.evaluate(() => {
        const ui = window.__casinoGame.ui;
        ui.chipLayer.innerHTML = '';
        ui.clearPileChips();
      });
      const pilePhysics = await page.evaluate(() => {
        const ui = window.__casinoGame.ui;
        const original = {
          html: ui.chipPile.innerHTML,
          left: ui.chipPile.style.left,
          top: ui.chipPile.style.top,
          width: ui.chipPile.style.width,
          height: ui.chipPile.style.height,
        };
        const denomination = {
          value: 10,
          image: '../../assets/ui/chips/chip-cyan-10.png',
        };
        const measure = count => {
          ui.clearPileChips();
          for (let index = 0; index < count; index++) {
            ui.addPileChip(denomination);
          }
          const chips = [...ui.chipPile.querySelectorAll('.shared-pile-chip')];
          const width = parseFloat(ui.chipPile.style.width) || 0;
          const height = parseFloat(ui.chipPile.style.height) || 0;
          const anchors = new Map();
          const positions = chips.map(chip => ({
            x: parseFloat(chip.style.left),
            y: parseFloat(chip.style.top),
            z: Number(chip.style.zIndex) || 0,
          }));
          chips.forEach(chip => {
            const anchor = Number(chip.dataset.pileAnchor);
            anchors.set(anchor, (anchors.get(anchor) || 0) + 1);
          });
          const layers = chips.map(chip => Number(chip.dataset.pileLayer) || 0);
          const stackLevels = chips.map(chip =>
            Number(chip.dataset.pileStackLevel) || 0);
          const stackScales = chips.map(chip =>
            parseFloat(chip.style.getPropertyValue('--chip-stack-scale')) || 1);
          const stackLevelCounts = stackLevels.reduce((counts, level) => {
            counts[level] = (counts[level] || 0) + 1;
            return counts;
          }, {});
          const stackLevelOrder = Object.keys(stackLevelCounts)
            .map(Number).sort((left, right) => left - right);
          const stackLevelsDescending = stackLevelOrder.every((level, index) =>
            index === 0 ||
            stackLevelCounts[stackLevelOrder[index - 1]] >=
              stackLevelCounts[level]);
          const zRanges = new Map();
          chips.forEach(chip => {
            const level = Number(chip.dataset.pileStackLevel) || 0;
            const z = Number(chip.style.zIndex) || 0;
            const range = zRanges.get(level) || { min: z, max: z };
            range.min = Math.min(range.min, z);
            range.max = Math.max(range.max, z);
            zRanges.set(level, range);
          });
          const zIndexByStackLevel = stackLevelOrder.every((level, index) => {
            if (!index) return true;
            const previous = zRanges.get(stackLevelOrder[index - 1]);
            const current = zRanges.get(level);
            return previous.max < current.min;
          });
          const chipSize = chips.length ?
            parseFloat(getComputedStyle(chips[0]).width) || 55 : 55;
          const chipPadding = chipSize / 2;
          const outsideChips = chips.filter(chip => {
            const x = parseFloat(chip.style.left);
            const y = parseFloat(chip.style.top);
            return x < chipPadding || x > width - chipPadding ||
              y < chipPadding || y > height - chipPadding;
          }).length;
          let overlapPairs = 0;
          let disconnectedChips = 0;
          positions.forEach((point, index) => {
            let overlapsEarlier = index === 0;
            for (let earlier = 0; earlier < index; earlier++) {
              const other = positions[earlier];
              const distance = Math.hypot(point.x - other.x, point.y - other.y);
              if (distance < chipSize) {
                overlapPairs += 1;
                overlapsEarlier = true;
              }
            }
            if (!overlapsEarlier) disconnectedChips += 1;
          });
          const averageX = positions.reduce((sum, point) => sum + point.x, 0) /
            Math.max(1, positions.length);
          const averageY = positions.reduce((sum, point) => sum + point.y, 0) /
            Math.max(1, positions.length);
          const clusterWidth = positions.length ? Math.max(
            ...positions.map(point => point.x)) -
            Math.min(...positions.map(point => point.x)) : 0;
          const clusterHeight = positions.length ? Math.max(
            ...positions.map(point => point.y)) -
            Math.min(...positions.map(point => point.y)) : 0;
          const zIndexMonotonic = positions.every((point, index) =>
            index === 0 || point.z > positions[index - 1].z);
          return {
            width,
            height,
            chipCount: chips.length,
            uniqueAnchors: anchors.size,
            stackedAnchors: [...anchors.values()].filter(value => value > 1).length,
            maxLayer: layers.length ? Math.max(...layers) : 0,
            stackLevelCounts,
            stackLevelsDescending,
            zIndexByStackLevel,
            hasStackPerspective:
              Math.max(...stackScales) - Math.min(...stackScales) > .01,
            uniquePositions: new Set(chips.map(chip =>
              chip.style.left + '|' + chip.style.top)).size,
            outsideChips,
            overlapPairs,
            disconnectedChips,
            clusterWidth,
            clusterHeight,
            centerOffsetX: averageX - width / 2,
            centerOffsetY: averageY - height / 2,
            zIndexMonotonic,
          };
        };
        const small = measure(4);
        const medium = measure(12);
        const large = measure(36);
        const settled = [...ui.chipPile.querySelectorAll(
          '.shared-pile-chip')].map(chip => ({
          x: parseFloat(chip.style.left),
          y: parseFloat(chip.style.top),
          z: Number(chip.style.zIndex) || 0,
          }));
        ui.addPileChip(denomination);
        const newChipElements = [...ui.chipPile.querySelectorAll(
          '.shared-pile-chip')];
        const newestChip = newChipElements[newChipElements.length - 1];
        const newestPosition = {
          x: parseFloat(newestChip.style.left),
          y: parseFloat(newestChip.style.top),
          z: Number(newestChip.style.zIndex) || 0,
        };
        const afterNewChip = newChipElements.slice(0, settled.length).map(chip => ({
          x: parseFloat(chip.style.left),
          y: parseFloat(chip.style.top),
          z: Number(chip.style.zIndex) || 0,
          }));
        const oldChipPush = Math.max(...settled.map((point, index) =>
          Math.hypot(point.x - afterNewChip[index].x,
            point.y - afterNewChip[index].y)));
        const newestChipDiameter =
          parseFloat(getComputedStyle(newestChip).width) || 55;
        const newChipOverlapsOld = settled.some(point =>
          Math.hypot(newestPosition.x - point.x,
            newestPosition.y - point.y) < newestChipDiameter);
        const newChipOnTop = settled.every(point => newestPosition.z > point.z);
        ui.clearPileChips();
        ui.chipPile.innerHTML = original.html;
        ui.chipPile.style.left = original.left;
        ui.chipPile.style.top = original.top;
        ui.chipPile.style.width = original.width;
        ui.chipPile.style.height = original.height;
        return {
          small,
          medium,
          large,
          oldChipPush,
          newChipOverlapsOld,
          newChipOnTop,
        };
      });
      console.log('texas pile physics:', pilePhysics);
      if (pilePhysics.large.width < pilePhysics.small.width ||
          pilePhysics.large.height < pilePhysics.small.height ||
          pilePhysics.large.width < 560 ||
          pilePhysics.large.height < 120 ||
          pilePhysics.small.uniquePositions < 3 ||
          pilePhysics.medium.uniqueAnchors !== 1 ||
          pilePhysics.medium.disconnectedChips > 5 ||
          pilePhysics.medium.clusterWidth < 50 ||
          pilePhysics.large.uniqueAnchors !== 1 ||
          pilePhysics.large.maxLayer < 35 ||
          !pilePhysics.large.stackLevelsDescending ||
          !pilePhysics.large.zIndexByStackLevel ||
          !pilePhysics.large.hasStackPerspective ||
          pilePhysics.large.overlapPairs > 560 ||
          pilePhysics.large.disconnectedChips > 6 ||
          pilePhysics.large.clusterWidth <
            pilePhysics.small.clusterWidth + 70 ||
          pilePhysics.large.clusterHeight <
            pilePhysics.small.clusterHeight + 35 ||
          pilePhysics.large.clusterWidth < 170 ||
          pilePhysics.large.clusterWidth > 420 ||
          pilePhysics.large.clusterHeight < 55 ||
          pilePhysics.large.clusterHeight > 160 ||
          Math.abs(pilePhysics.large.centerOffsetX) > 20 ||
          Math.abs(pilePhysics.large.centerOffsetY) > 100 ||
          !pilePhysics.large.zIndexMonotonic ||
          pilePhysics.large.outsideChips !== 0 ||
          pilePhysics.oldChipPush > .1 ||
          !pilePhysics.newChipOverlapsOld ||
          !pilePhysics.newChipOnTop) {
        errors.push('底池筹码没有随数量扩大为连续单堆，或新筹码层级关系错误');
      }
      const allInStack = await page.evaluate(() => {
        const ui = window.__casinoGame.ui;
        const before = window.__allInPushAnimations || 0;
        ui.animateBetChips(0, 150, true);
        const stack = document.querySelector('.shared-allin-stack');
        return {
          stacks: document.querySelectorAll('.shared-allin-stack').length,
          chips: stack ? stack.querySelectorAll('.shared-allin-chip').length : 0,
          flying: document.querySelectorAll('.shared-flying-chip').length,
          pushes: (window.__allInPushAnimations || 0) - before,
        };
      });
      console.log('texas all-in stack:', allInStack);
      if (allInStack.stacks !== 1 || allInStack.chips < 2 ||
          allInStack.flying !== 0 || allInStack.pushes !== 1) {
        errors.push('德州全下没有使用整堆推出动画');
      }
      await page.waitForTimeout(110);
      await page.evaluate(() => {
        const ui = window.__casinoGame.ui;
        ui.clearPileChips();
        window.__disableChipAutoCollapse = true;
        const denomination = {
          value: 10,
          image: '../../assets/ui/chips/chip-cyan-10.png',
        };
        for (let index = 0; index < 70; index++) {
          ui.addPileChip(denomination, 1);
        }
        window.__forceChipPileCollapse = true;
        ui.schedulePileCollapse(1);
      });
      await page.waitForTimeout(360);
      const chipCollapse = await page.evaluate(() => {
        const chips = [...document.querySelector('.shared-pile-chip')
          ? window.__casinoGame.ui.chipPile.querySelectorAll('.shared-pile-chip')
          : []];
        const collapsed = chips.filter(chip =>
          chip.classList.contains('is-collapsed'));
        return {
          collapses: window.__chipPileCollapses || 0,
          collapsed: collapsed.length,
          active: !!window.__casinoGame.ui.chipCollapseActive,
          topLevel: chips.reduce((highest, chip) => Math.max(
            highest,
            Number(chip.dataset.pileStackLevel) || 0
          ), 0),
          moved: collapsed.some(chip =>
            chip.dataset.pileCollapsed === 'true' &&
            Number(chip.style.zIndex) < 1000),
        };
      });
      console.log('texas chip collapse:', chipCollapse);
      if (chipCollapse.collapses < 1 || chipCollapse.collapsed < 1 ||
          chipCollapse.active || !chipCollapse.moved) {
        errors.push('德州高筹码塔没有按撞击方向倾倒并落下');
      }
      await page.evaluate(() => {
        window.__disableChipAutoCollapse = false;
        window.__forceChipPileCollapse = false;
        window.__casinoGame.ui.clearPileChips();
      });
      await page.evaluate(() => {
        const ui = window.__casinoGame.ui;
        ui.chipLayer.innerHTML = '';
        ui.clearPileChips();
      });
      const largeBetStack = await page.evaluate(() => {
        const ui = window.__casinoGame.ui;
        const before = window.__largeBetPushAnimations || 0;
        ui.animateBetChips(1, 4990, false);
        const stack = document.querySelector('.shared-allin-stack');
        return {
          stacks: document.querySelectorAll('.shared-allin-stack').length,
          chips: stack ? stack.querySelectorAll('.shared-allin-chip').length : 0,
          flying: document.querySelectorAll('.shared-flying-chip').length,
          pushes: (window.__largeBetPushAnimations || 0) - before,
        };
      });
      console.log('texas large bet stack:', largeBetStack);
      if (largeBetStack.stacks !== 1 || largeBetStack.chips < 12 ||
          largeBetStack.flying !== 0 || largeBetStack.pushes !== 1) {
        errors.push('德州大额普通下注没有复用整堆推出动画');
      }
      await page.waitForTimeout(110);
      await page.evaluate(() => {
        const ui = window.__casinoGame.ui;
        ui.chipLayer.innerHTML = '';
        ui.clearPileChips();
      });
      await page.click('.shared-settings-button');
      const handHintsToggle = page.locator(
        '.shared-settings-panel .shared-bgm-toggle',
        { hasText: '牌型提示' }
      );
      if (await handHintsToggle.count() !== 1) {
        errors.push('共享设置缺少牌型提示开关');
      } else {
        await handHintsToggle.click();
        const hintsOff = await page.evaluate(() => ({
          label: [...document.querySelectorAll(
            '.shared-settings-panel .shared-bgm-toggle'
          )].find(button => button.textContent.includes('牌型提示')).textContent,
          rank: document.querySelector('.shared-player-rank').textContent,
          stored: window.CasinoProfiles &&
            window.CasinoProfiles.getSetting
            ? window.CasinoProfiles.getSetting(
              'night-card-room-hand-hints', null)
            : localStorage.getItem('night-card-room-hand-hints'),
        }));
        await handHintsToggle.click();
        if (!hintsOff.label.includes('关') || hintsOff.rank !== '' ||
            hintsOff.stored !== '0') {
          errors.push('关闭牌型提示后仍显示当前牌型');
        }
      }
      await page.click('.shared-settings-close');
      await page.evaluate(() => window.__casinoGame.endStreet());
      await page.waitForTimeout(180);
      const texasCommunityDeals = await page.evaluate(() => ({
        deals: window.__sharedDealAnimations || 0,
        burns: window.__sharedBurnCards || 0,
        community: document.querySelectorAll('.shared-card-row img').length,
        flying: document.querySelectorAll('.shared-flying-card').length,
        discard: document.querySelectorAll('.shared-discarded-card').length,
        flopBatches: window.__flopBatchAnimations || 0,
      }));
      console.log('texas community deal:', texasCommunityDeals);
      if (texasCommunityDeals.deals - texasChips.deals < 4 ||
          texasCommunityDeals.burns < 1 ||
          texasCommunityDeals.community !== 3 ||
          texasCommunityDeals.discard < 1 ||
          texasCommunityDeals.flopBatches < 1) {
        errors.push('德州翻牌前没有先烧牌并以三张背牌整组翻开');
      }
      const opponentCommunityOverlap = await page.evaluate(() => {
        const community = document.querySelector(
          '.shared-card-row').getBoundingClientRect();
        return [...document.querySelectorAll(
          '.shared-table-hole-cards .shared-mini-cards img'
        )].reduce((sum, card) => {
          const rect = card.getBoundingClientRect();
          return sum + Math.max(0, Math.min(rect.right, community.right) -
            Math.max(rect.left, community.left)) *
            Math.max(0, Math.min(rect.bottom, community.bottom) -
              Math.max(rect.top, community.top));
        }, 0);
      });
      if (opponentCommunityOverlap > 1) {
        errors.push('德州其他玩家底牌遮挡公共牌');
      }
      await page.evaluate(() => window.__casinoGame.endStreet());
      await page.waitForTimeout(100);
      const texasTurnDeals = await page.evaluate(() => ({
        deals: window.__sharedDealAnimations || 0,
        burns: window.__sharedBurnCards || 0,
        community: document.querySelectorAll('.shared-card-row img').length,
        discard: document.querySelectorAll('.shared-discarded-card').length,
      }));
      await page.evaluate(() => window.__casinoGame.endStreet());
      await page.waitForTimeout(100);
      const texasRiverDeals = await page.evaluate(() => ({
        deals: window.__sharedDealAnimations || 0,
        burns: window.__sharedBurnCards || 0,
        community: document.querySelectorAll('.shared-card-row img').length,
        discard: document.querySelectorAll('.shared-discarded-card').length,
      }));
      console.log('texas turn/river deals:', texasTurnDeals, texasRiverDeals);
      if (texasTurnDeals.deals - texasCommunityDeals.deals < 2 ||
          texasRiverDeals.deals - texasTurnDeals.deals < 2 ||
          texasRiverDeals.community !== 5 ||
          texasRiverDeals.burns < 3 || texasRiverDeals.discard < 3) {
        errors.push('德州转牌或河牌前没有执行烧牌步骤');
      }
      const tableChipZone = await page.evaluate(() => {
        const ui = window.__casinoGame.ui;
        const original = {
          html: ui.chipPile.innerHTML,
          left: ui.chipPile.style.left,
          top: ui.chipPile.style.top,
          width: ui.chipPile.style.width,
          height: ui.chipPile.style.height,
        };
        ui.clearPileChips();
        const denomination = {
          value: 10,
          image: '../../assets/ui/chips/chip-cyan-10.png',
        };
        for (let index = 0; index < 36; index++) {
          ui.addPileChip(denomination);
        }
        const felt = ui.scene.querySelector('.casino-felt').getBoundingClientRect();
        const community = document.querySelector(
          '.shared-card-row').getBoundingClientRect();
        const chipRects = [...ui.chipPile.querySelectorAll(
          '.shared-pile-chip')].map(chip => chip.getBoundingClientRect());
        const overlapArea = (left, right) =>
          Math.max(0, Math.min(left.right, right.right) -
            Math.max(left.left, right.left)) *
          Math.max(0, Math.min(left.bottom, right.bottom) -
            Math.max(left.top, right.top));
        const centerX = felt.left + felt.width / 2;
        const centerY = felt.top + felt.height / 2;
        const pileRect = ui.chipPile.getBoundingClientRect();
        const outsideTable = chipRects.filter(rect => {
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          const radius = felt.height / 2;
          const capCenterX = Math.max(
            felt.left + radius, Math.min(x, felt.right - radius));
          return Math.hypot(x - capCenterX, y - (felt.top + radius)) >
            radius - 2;
        }).length;
        const result = {
          width: parseFloat(ui.chipPile.style.width) || 0,
          height: parseFloat(ui.chipPile.style.height) || 0,
          feltWidth: felt.width,
          communityOverlap: chipRects.reduce(
            (sum, rect) => sum + overlapArea(rect, community), 0),
          outsideTable,
          chipCount: chipRects.length,
          centerOffsetX: Math.round(pileRect.left + pileRect.width / 2 - centerX),
          centerOffsetY: Math.round(pileRect.top + pileRect.height / 2 - centerY),
        };
        ui.clearPileChips();
        ui.chipPile.innerHTML = original.html;
        ui.chipPile.style.left = original.left;
        ui.chipPile.style.top = original.top;
        ui.chipPile.style.width = original.width;
        ui.chipPile.style.height = original.height;
        return result;
      });
      console.log('texas table chip zone:', tableChipZone);
      if (tableChipZone.chipCount !== 36 ||
          tableChipZone.width < tableChipZone.feltWidth * .72 ||
          tableChipZone.height < 120 ||
          tableChipZone.outsideTable > 0 ||
          Math.abs(tableChipZone.centerOffsetX) > 2 ||
          Math.abs(tableChipZone.centerOffsetY) > 100) {
        errors.push('底池筹码范围没有覆盖胶囊桌安全区或遮挡了公共牌');
      }
      await page.evaluate(() => {
        const game = window.__casinoGame;
        if (!['preflop', 'flop', 'turn', 'river'].includes(game.phase)) {
          game.phase = 'preflop';
        }
        if (game.players[0]) {
          game.players[0].folded = false;
          game.players[0].allIn = false;
        }
        game.actingSeat = 0;
        game.render();
      });
      await page.waitForTimeout(60);
      await ensureTexasActionMenuOpen(page);
      await page.screenshot({
        path: path.join(__dirname, 'texas-chip-bet-preview.png'),
      });
      const chipBetBefore = await page.evaluate(() => ({
        stack: document.querySelectorAll('.shared-bet-chip-visual img').length,
        additions: document.querySelectorAll('.shared-bet-chip-add').length,
        quickValues: [...document.querySelectorAll('.shared-bet-chip-add')]
          .map(button => Number(button.dataset.value)).sort((left, right) => left - right),
        quickSources: [...document.querySelectorAll('.shared-bet-chip-add img')]
          .map(img => img.getAttribute('src').split('/').pop()),
        quickImagesLoaded: [...document.querySelectorAll('.shared-bet-chip-add img')]
          .every(img => img.complete && img.naturalWidth > 0),
        royalPurpleChip: document.querySelectorAll(
          '.shared-bet-chip-add img.shared-royal-purple').length,
        helpers: document.querySelectorAll('.shared-bet-chip-helper').length,
        helperColor: getComputedStyle(
          document.querySelector('.shared-bet-chip-helper')).color,
        helperFont: parseFloat(getComputedStyle(
          document.querySelector('.shared-bet-chip-helper')).fontSize),
        chipLabelColor: getComputedStyle(
          document.querySelector('.shared-bet-chip-add')).color,
        value: Number(document.querySelector('.shared-bet-action')
          ?.dataset.betValue || 0),
        submitted: window.__casinoGame.currentBet,
      }));
      if (chipBetBefore.stack < 1 || chipBetBefore.additions !== 5 ||
          chipBetBefore.quickValues.join(',') !== '10,20,50,100,500' ||
          chipBetBefore.quickSources.sort().join(',') !== [
            'chip-black-100.png',
            'chip-blue-50.png',
            'chip-cyan-10.png',
            'chip-green-20.png',
            'chip-purple-500.png',
          ].join(',') ||
          !chipBetBefore.quickImagesLoaded ||
          chipBetBefore.royalPurpleChip !== 1 ||
          chipBetBefore.helpers !== 2 || chipBetBefore.helperFont < 10 ||
          chipBetBefore.helperColor.includes('0, 0, 0') ||
          chipBetBefore.chipLabelColor.includes('0, 0, 0')) {
        errors.push('德州下注没有使用具象筹码控件');
      }
      if (chipBetBefore.additions >= 5) {
        await page.click('.shared-bet-chip-add[data-value="20"]');
        const chipBetAfter = await page.evaluate(() => ({
          value: Number(document.querySelector('.shared-bet-action')
            ?.dataset.betValue || 0),
          stack: document.querySelectorAll('.shared-bet-chip-visual img').length,
          submitted: window.__casinoGame.currentBet,
        }));
        await page.click('.shared-bet-chip-helper');
        const chipBetUndone = await page.evaluate(() => Number(
          document.querySelector('.shared-bet-action')?.dataset.betValue || 0
        ));
        console.log('texas chip bet:', chipBetBefore, chipBetAfter, chipBetUndone);
        if (chipBetAfter.value <= chipBetBefore.value ||
            chipBetAfter.submitted !== chipBetBefore.submitted ||
            chipBetUndone !== chipBetBefore.value) {
          errors.push('筹码加减、撤回或未提交状态不正确');
        }
        const longPressButton = page.locator('.shared-drag-bet').first();
        const longPressBox = await longPressButton.boundingBox();
        if (longPressBox) {
          const x = longPressBox.x + longPressBox.width / 2;
          const y = longPressBox.y + longPressBox.height / 2;
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.waitForTimeout(60);
          await page.mouse.up();
          await page.waitForTimeout(30);
          const longPressAllIn = await page.evaluate(() => {
            const game = window.__casinoGame;
            const human = game.players[0];
            return {
              value: Number(document.querySelector('.shared-bet-action')
                ?.dataset.betValue || 0),
              maximum: human.chips + human.bet,
              label: document.querySelector('.shared-drag-bet')
                ?.textContent || '',
              cancelVisible: !!document.querySelector(
                '.shared-bet-cancel:not([hidden])'),
              submitted: game.currentBet,
            };
          });
          console.log('texas long-press all-in:', longPressAllIn);
          if (longPressAllIn.value !== longPressAllIn.maximum ||
              longPressAllIn.submitted === longPressAllIn.maximum ||
              !longPressAllIn.label.includes('确认') ||
              !longPressAllIn.cancelVisible) {
            errors.push('长按加注按钮没有进入可取消的全下确认状态');
          }
          await page.evaluate(() => {
            const ui = window.__casinoGame.ui;
            window.__longPressOriginalSubmit = ui.submitPlayerAction;
            ui.submitPlayerAction = function (action, value) {
              window.__longPressSubmission = { action, value };
            };
          });
          await page.click('.shared-drag-bet');
          await page.waitForTimeout(30);
          const longPressSubmission = await page.evaluate(() => {
            const ui = window.__casinoGame.ui;
            const submission = window.__longPressSubmission || null;
            if (window.__longPressOriginalSubmit) {
              ui.submitPlayerAction = window.__longPressOriginalSubmit;
            }
            delete window.__longPressOriginalSubmit;
            delete window.__longPressSubmission;
            return {
              submission,
              cancelHidden: document.querySelector('.shared-bet-cancel')?.hidden,
            };
          });
          console.log('texas long-press confirm:', longPressSubmission);
          if (!longPressSubmission.submission ||
              longPressSubmission.submission.action !== 'raise' ||
              longPressSubmission.submission.value !== longPressAllIn.maximum ||
              !longPressSubmission.cancelHidden) {
            errors.push('长按全下第二次点击没有提交最大加注金额');
          }
        }
      }
      await page.evaluate(() => window.__casinoGame.actPlayer(0, 'fold'));
      await page.waitForTimeout(180);
      const texasFold = await page.evaluate(() => ({
        folded: window.__casinoGame.players[0].folded,
        hand: document.querySelectorAll(
          '.shared-player-hand .shared-card-slot').length,
        faces: [...document.querySelectorAll(
          '.shared-player-hand .shared-card-slot img')]
          .filter(img => !img.getAttribute('src').includes('card_back')).length,
        discard: document.querySelectorAll('.shared-discarded-card').length,
        hidden: document.querySelector('.shared-player-hand').hidden,
        label: document.querySelector('.shared-player-cards-label').textContent,
      }));
      console.log('texas fold:', texasFold);
      if (!texasFold.folded || texasFold.hand !== 0 || texasFold.faces !== 0 ||
          !texasFold.hidden || texasFold.discard < 2) {
        errors.push('德州弃牌后手牌仍显示或未飞入弃牌堆');
      }
      const showdownDebug = await page.evaluate(() => {
        const game = window.__casinoGame;
        const predicted = game.state().predictedWinner;
        if (game.phase !== 'river') {
          game.actingSeat = null;
          game.runBoardOut();
        } else {
          game.showdown();
        }
        const state = game.state();
        return {
          predicted,
          phase: state.phase,
          handNumber: state.handNumber,
          winners: state.result && state.result.winners,
          cards: state.seats.map(seat => seat.cards.length),
          folded: state.seats.map(seat => seat.folded),
          enabled: game.ui.animateShowdowns,
          lastHand: game.ui.lastShowdownHand,
          pendingHand: game.ui.pendingShowdownHand,
        };
      });
      console.log('texas showdown debug:', showdownDebug);
      if (!showdownDebug.predicted ||
          showdownDebug.predicted.winners.slice().sort().join(',') !==
            (showdownDebug.winners || []).slice().sort().join(',')) {
        errors.push('德州预知功能没有命中本手最终赢家');
      }
      await page.waitForTimeout(80);
      const showdownActive = await page.evaluate(() => ({
        stage: !!document.querySelector('.shared-showdown-stage.visible'),
        overlayCoversViewport: (() => {
          const stage = document.querySelector('.shared-showdown-stage.visible');
          if (!stage) return false;
          const rect = stage.getBoundingClientRect();
          return Math.abs(rect.left) < 1 && Math.abs(rect.top) < 1 &&
            Math.abs(rect.right - innerWidth) < 1 &&
            Math.abs(rect.bottom - innerHeight) < 1;
        })(),
        revealedHands: document.querySelectorAll(
          '.shared-showdown-board-hand.revealed').length,
        bestCards: document.querySelectorAll(
          '.shared-showdown-board-hand.revealed .shared-showdown-board-cards img').length,
        activeCoreLifts: [...document.querySelectorAll(
          '.shared-showdown-board-hand.revealed .showdown-score-core'
        )].reduce((sum, card) => sum + card.getAnimations()
          .filter(animation => animation.__showdownLift).length, 0),
        status: document.querySelector('.shared-showdown-board-status')?.textContent || '',
      }));
      console.log('texas showdown active:', showdownActive);
      if (!showdownActive.stage || !showdownActive.overlayCoversViewport ||
          showdownActive.revealedHands < 1 ||
          showdownActive.bestCards !== showdownActive.revealedHands * 5 ||
          showdownActive.activeCoreLifts < 1 ||
          !showdownActive.status) {
        errors.push('德州摊牌没有按五张抽牌样式展开最佳五张');
      }
      await page.waitForTimeout(100);
      await page.screenshot({
        path: path.join(__dirname, 'texas-showdown-step-preview.png'),
      });
      await page.waitForFunction(
        () => (window.__showdownAnimationComplete || 0) >= 1,
        null,
        { timeout: 3000 }
      );
      await page.waitForTimeout(800);
      const showdownResult = await page.evaluate(() => ({
        configuredPublicOpacity: parseFloat(getComputedStyle(
          document.documentElement).getPropertyValue(
          '--showdown-public-opacity')) || 0,
        hands: document.querySelectorAll('.shared-showdown-board-hand').length,
        revealed: document.querySelectorAll(
          '.shared-showdown-board-hand.revealed').length,
        cards: document.querySelectorAll(
          '.shared-showdown-board-cards img').length,
        winners: document.querySelectorAll(
          '.shared-showdown-board-hand.winner').length,
        scoringCards: document.querySelectorAll(
          '.shared-showdown-board-cards img.showdown-scoring-card').length,
        holeSources: document.querySelectorAll(
          '.shared-showdown-board-cards img.showdown-hole-source').length,
        holeSourceOpacities: [...document.querySelectorAll(
          '.shared-showdown-board-cards img.showdown-hole-source'
        )].map(img => parseFloat(getComputedStyle(img).opacity)),
        publicSourceOpacities: [...document.querySelectorAll(
          '.shared-showdown-board-cards img:not(.showdown-hole-source)'
        )].map(img => parseFloat(getComputedStyle(img).opacity)),
        scoringOutlineStyles: [...document.querySelectorAll(
          '.shared-showdown-board-cards img.showdown-scoring-card'
        )].map(img => getComputedStyle(img).outlineStyle),
        coreLiftCount: window.__showdownCoreLiftAnimations || 0,
        coreAnimationTraces: [...document.querySelectorAll(
          '.shared-showdown-board-cards img.showdown-score-core'
        )].map(img => img.dataset.showdownLift || ''),
        kickerAnimations: [...document.querySelectorAll(
          '.shared-showdown-board-cards img.showdown-scoring-card:not(.showdown-score-core)'
        )].flatMap(img => img.getAnimations()),
        cardShadows: [...document.querySelectorAll(
          '.shared-showdown-board-cards img'
        )].map(img => ({
          boxShadow: getComputedStyle(img).boxShadow,
          filter: getComputedStyle(img).filter,
        })),
        scoreGroups: [...document.querySelectorAll(
          '.shared-showdown-board-hand'
        )].map(hand => ({
          category: Number(hand.dataset.evaluationCategory),
          count: Number(hand.dataset.scoreCoreCount),
          rendered: hand.querySelectorAll(
            '.shared-showdown-board-cards img.showdown-score-core').length,
        })),
        scoreCoreLifts: [...document.querySelectorAll(
          '.shared-showdown-board-cards img.showdown-score-core'
        )].map(img => Math.round(-new DOMMatrixReadOnly(
          getComputedStyle(img).transform).m42)),
        scoreCoreScales: [...document.querySelectorAll(
          '.shared-showdown-board-cards img.showdown-score-core'
        )].map(img => new DOMMatrixReadOnly(
          getComputedStyle(img).transform).m11),
        cardGaps: [...document.querySelectorAll('.shared-showdown-board-cards')]
          .flatMap(row => {
            const rects = [...row.querySelectorAll('img')]
              .map(img => img.getBoundingClientRect())
              .sort((left, right) => left.left - right.left);
            return rects.slice(1).map((rect, index) =>
              Math.round(rect.left - rects[index].right));
          }),
        kickerOffsets: [...document.querySelectorAll(
          '.shared-showdown-board-cards img.showdown-scoring-card:not(.showdown-score-core)'
        )].map(img => Math.round(-new DOMMatrixReadOnly(
          getComputedStyle(img).transform).m42)),
        rowCounts: [...document.querySelectorAll('.shared-showdown-board-cards')]
          .map(row => row.querySelectorAll('img').length),
        winnerRowCounts: [...document.querySelectorAll(
          '.shared-showdown-board-hand.winner'
        )].map(row => row.querySelectorAll(
          '.shared-showdown-board-cards img').length),
        winnerCardAnimations: [...document.querySelectorAll(
          '.shared-showdown-board-hand.winner .shared-showdown-board-cards'
        )].map(row => getComputedStyle(row).animationName),
        winnerCardOutlines: [...document.querySelectorAll(
          '.shared-showdown-board-hand.winner .shared-showdown-board-cards img'
        )].map(img => getComputedStyle(img).outlineColor),
        tableCardOpacities: {
          community: parseFloat(getComputedStyle(
            document.querySelector('.shared-community')).opacity),
          mini: parseFloat(getComputedStyle(
            document.querySelector('.shared-mini-cards')).opacity),
          player: parseFloat(getComputedStyle(
            document.querySelector('.shared-player-zone')).opacity),
        },
        sortedRows: [...document.querySelectorAll('.shared-showdown-board-cards')]
          .map(row => [...row.querySelectorAll('img')]
            .map(img => window.CasinoCards.value({ rank: img.dataset.rank }))),
        oldHoleLifts: document.querySelectorAll(
          '.shared-showdown-board-cards img.from-hole').length,
        avatarMiniCounts: [...document.querySelectorAll(
          '.shared-table-hole-cards .shared-mini-cards'
        )].map(cards => cards.querySelectorAll('img').length),
        stages: window.__showdownAnimationStages || 0,
      }));
      console.log('texas showdown result:', showdownResult);
      const dealerHandAnnouncement = await page.evaluate(() => ({
        announcement: window.__dealerHandAnnouncement || null,
        sequence: window.__dealerVoiceSequence || [],
      }));
      console.log('texas dealer hand announcement:', dealerHandAnnouncement);
      if (!dealerHandAnnouncement.announcement ||
          !dealerHandAnnouncement.announcement.key ||
          !dealerHandAnnouncement.announcement.name ||
          dealerHandAnnouncement.announcement.playerNumber < 1 ||
          !dealerHandAnnouncement.announcement.playerName ||
          !dealerHandAnnouncement.announcement.winnerSource?.endsWith(
            'dealer/winner.mp3') ||
          dealerHandAnnouncement.sequence.length < 3 ||
          !dealerHandAnnouncement.sequence.some(src =>
            src.endsWith('dealer/winner.mp3')) ||
          !dealerHandAnnouncement.sequence.some(src =>
            src.includes('dealer-detail/winner-')) ||
          !dealerHandAnnouncement.sequence.some(src =>
            src.includes('dealer-detail/') &&
            !src.includes('winner-'))) {
        errors.push('德州扑克女荷官没有完整播报 Winner、玩家姓名和牌型');
      }
      if (showdownResult.hands < 2 ||
          showdownResult.revealed !== showdownResult.hands ||
          showdownResult.cards !== showdownResult.hands * 5 ||
          showdownResult.winners < 1 || showdownResult.stages < 2 ||
          showdownResult.scoringCards !== showdownResult.cards ||
          showdownResult.holeSources < 1 ||
          showdownResult.holeSourceOpacities.some(opacity => opacity < .99) ||
          showdownResult.publicSourceOpacities.some(opacity =>
            Math.abs(opacity - showdownResult.configuredPublicOpacity) > .01) ||
          showdownResult.scoringOutlineStyles.some(style => style !== 'none') ||
          showdownResult.coreLiftCount <
            showdownResult.scoreGroups.reduce((sum, group) => sum + group.count, 0) ||
          showdownResult.coreAnimationTraces.some(kind =>
            !kind) ||
          showdownResult.kickerAnimations.length !== 0 ||
          showdownResult.cardShadows.some(shadow =>
            shadow.boxShadow !== 'none' ||
            !shadow.filter.includes('drop-shadow')) ||
          showdownResult.scoreGroups.some((group, index) =>
            group.count !== group.rendered ||
            group.count !== [5, 2, 4, 3, 5, 5, 5, 4, 5][group.category] ||
            showdownResult.rowCounts[index] !== 5) ||
          showdownResult.scoreCoreLifts.some(lift => lift < 26) ||
          showdownResult.scoreCoreScales.some(scale =>
            scale < .99 || scale > 1.01) ||
          showdownResult.cardGaps.some(gap => gap < 4) ||
          showdownResult.kickerOffsets.some(offset =>
            offset < -8 || offset > -4) ||
          showdownResult.rowCounts.some(count => count !== 5) ||
          showdownResult.winnerRowCounts.some(count => count !== 5) ||
          showdownResult.winnerCardAnimations.some(name => name !== 'none') ||
          showdownResult.winnerCardOutlines.some(color =>
            color.includes('53, 214, 154')) ||
          Math.abs(showdownResult.tableCardOpacities.community -
            showdownResult.configuredPublicOpacity) > .01 ||
          showdownResult.tableCardOpacities.mini > .01 ||
          showdownResult.tableCardOpacities.player < .99 ||
          showdownResult.sortedRows.some(row =>
            row.some((rank, index) => index > 0 && rank > row[index - 1])) ||
          showdownResult.oldHoleLifts !== 0 ||
          showdownResult.avatarMiniCounts.some(count => count !== 2)) {
        errors.push('德州摊牌没有整理并凸起核心牌，或公共牌/底牌透明度不正确');
      }
      await page.screenshot({
        path: path.join(__dirname, 'texas-showdown-result-preview.png'),
      });
      const potAlreadyCollected = await page.evaluate(() =>
        (window.__potCollections || 0) > 0);
      if (!potAlreadyCollected) {
        await page.waitForFunction(
          () => window.__casinoGame.ui.potCollectionActive,
          null,
          { timeout: 5000 }
        );
      }
      await page.waitForTimeout(20);
      const activeScoops = await page.locator('.shared-chip-scoop').count();
      await page.screenshot({
        path: path.join(__dirname, 'texas-pot-collection-preview.png'),
      });
      await page.waitForFunction(
        () => !window.__casinoGame.ui.showdownAnimationActive,
        null,
        { timeout: 5000 }
      );
      const potCollection = await page.evaluate(() => ({
        collections: window.__potCollections || 0,
        chips: window.__potCollectionChips || 0,
        scoops: window.__potCollectionScoops || 0,
        pile: document.querySelectorAll('.shared-pile-chip').length,
        restoredHandCards: document.querySelectorAll(
          '.shared-player-hand .shared-card-slot').length,
        playerZoneOpacity: parseFloat(getComputedStyle(
          document.querySelector('.shared-player-zone')).opacity),
      }));
      console.log('texas pot collection:', potCollection);
      if (potCollection.collections < 1 ||
          potCollection.chips < 1 || potCollection.scoops < 1 ||
          ![0, 2].includes(potCollection.restoredHandCards) ||
          potCollection.playerZoneOpacity < .99) {
        errors.push('德州赢家抱走筹码的收池动画未完成');
      }
      await page.waitForTimeout(140);
      const autoNextHand = await page.evaluate(() => ({
        handNumber: window.__casinoGame.handNumber,
        phase: window.__casinoGame.phase,
      }));
      console.log('texas auto next hand:', showdownDebug.handNumber, autoNextHand);
      if (autoNextHand.handNumber !== showdownDebug.handNumber + 1 ||
          !['preflop', 'flop', 'turn', 'river'].includes(autoNextHand.phase)) {
        errors.push('德州收池后没有自动开始下一手');
      }
      await page.evaluate(() => window.__casinoGame.action('restart'));
      await page.evaluate(() => window.__casinoGame.action('setPlayers', 6));
      await page.waitForTimeout(60);
      await page.click('.shared-test-button');
      const autoplaySelect = page.locator('.shared-test-action.autoplay');
      if (await autoplaySelect.count() !== 1) {
        errors.push('德州测试菜单缺少高级托管');
      } else {
        await autoplaySelect.selectOption('libratus');
        await page.waitForTimeout(240);
        await page.evaluate(() => {
          const game = window.__casinoGame;
          if (game.phase === 'idle') game.startHand();
          game.actingSeat = 0;
          game.render();
        });
        await page.waitForFunction(() => {
          const game = window.__casinoGame;
          const human = game && game.players[0];
          return !!human && (human.acted || human.folded || human.allIn ||
            game.actingSeat !== 0);
        }, null, { timeout: 2500 }).catch(() => {});
        const autoplayState = await page.evaluate(() => {
          const game = window.__casinoGame;
          const human = game.players[0];
          return {
            algorithm: document.querySelector(
              '.shared-test-action.autoplay').value,
            algorithmInGame: game.advancedAlgorithm,
            reason: game.lastAdvancedReason || '',
            reasonVisible: !document.querySelector('.shared-ai-reason').hidden,
            handNumber: game.handNumber,
            acted: human.acted,
            folded: human.folded,
            allIn: human.allIn,
            phase: game.phase,
            revealed: window.__advancedHandReveals || 0,
            faceCards: [...document.querySelectorAll(
              '.shared-player-hand .shared-card-slot img'
            )].filter(img => !img.getAttribute('src').includes('card_back')).length,
          };
        });
        console.log('texas advanced autoplay:', autoplayState);
        if (autoplayState.algorithm !== 'libratus' ||
            autoplayState.algorithmInGame !== 'libratus' ||
            !autoplayState.reason.includes('Libratus') ||
            !autoplayState.reasonVisible ||
            autoplayState.handNumber < 1 ||
            (!autoplayState.acted && !autoplayState.folded &&
             !autoplayState.allIn) || autoplayState.revealed < 1 ||
            (autoplayState.faceCards < 1 && !autoplayState.folded)) {
          errors.push('德州高级托管算法选择、决策理由或自动行动没有生效');
        }
        await autoplaySelect.selectOption({ value: '' });
      }
      const coolerHandButton = page.locator(
        '.shared-test-action.cooler-hand');
      if (await coolerHandButton.count() !== 1) {
        errors.push('德州测试菜单缺少下一手冤家牌');
      } else {
        const coolerCheck = await page.evaluate(() => {
          window.__SMOKE_PAUSE_AI__ = true;
          const game = window.__casinoGame;
          const Cards = window.CasinoCards;
          const expectedOpponents = [
            ['8D', '9D'],
            ['QC', 'QS'],
            ['AC', 'AS'],
            ['JC', 'JS'],
            ['10C', '10S'],
            ['KS', '8S'],
            ['KH', '6H'],
            ['KC', '6C'],
            ['6D', '7D'],
          ];
          const probeHand = count => {
            game.setPlayerCount(count);
            game.toggleGuaranteedWin();
            const guaranteedBeforeCooler = game.guaranteedWinNextHand;
            game.action('testCoolerHand');
            const coolerArmed = {
              guaranteed: game.guaranteedWinNextHand,
              cooler: game.coolerHandNextHand,
              stateCooler: game.state().testCoolerHand,
              buttonText: document.querySelector(
                '.shared-test-action.cooler-hand')?.textContent.trim(),
              guaranteedButtonText: document.querySelector(
                '.shared-test-action.guaranteed-win')?.textContent.trim(),
            };
            game.startHand();
            const probe = game.deck.slice();
            probe.pop();
            const community = [];
            community.push(probe.pop(), probe.pop(), probe.pop());
            probe.pop();
            community.push(probe.pop());
            probe.pop();
            community.push(probe.pop());
            const evaluations = game.players.map(player =>
              Cards.best5Of7(player.hole.concat(community)));
            const bestEvaluation = evaluations.reduce((best, hand) =>
              !best || Cards.compareEvaluations(hand, best) > 0 ? hand : best,
            null);
            const winners = evaluations
              .map((hand, seat) =>
                Cards.compareEvaluations(hand, bestEvaluation) === 0 ? seat : -1)
              .filter(seat => seat >= 0);
            const allIds = community.concat(...game.players.map(player =>
              player.hole)).map(card => card.id);
            return {
              count,
              guaranteedBeforeCooler,
              coolerArmed,
              coolerResult: {
                guaranteedAfterDeal: game.guaranteedWinNextHand,
                coolerAfterDeal: game.coolerHandNextHand,
                humanHole: game.players[0].hole.map(card => card.id).sort(),
                opponentHoles: game.players.slice(1)
                  .map(player => player.hole.map(card => card.id)),
                community: community.map(card => card.id),
                names: evaluations.map(hand => hand.name),
                categories: evaluations.map(hand => hand.category),
                winners,
                uniqueCards: new Set(allIds).size === allIds.length,
              },
            };
          };
          const noFoldProbe = (() => {
            game.setPlayerCount(6);
            game.action('testCoolerHand');
            game.startHand();
            const modelActions = ['cepheus', 'libratus', 'pluribus'].map(key => {
              game.setAdvancedAlgorithm(key);
              return game.resolveAiDecision(
                game.players[1], { action: 'fold' }
              ).action;
            });
            let guard = 0;
            while (['preflop', 'flop', 'turn', 'river'].includes(game.phase) &&
                guard++ < 300) {
              if (game.actingSeat === 0) {
                const human = game.players[0];
                const toCall = game.callAmount(human);
                game.actPlayer(
                  0,
                  toCall === 0 ? 'check' :
                    (human.chips >= toCall ? 'call' : 'allin')
                );
              } else if (!game.aiStep()) {
                break;
              }
            }
            return {
              active: game.coolerHandActive,
              modelActions,
              phase: game.phase,
              folded: game.players.slice(1).map(player => player.folded),
              guard,
            };
          })();
          return {
            probes: [probeHand(10), probeHand(6), probeHand(2)],
            expectedOpponents,
            noFoldProbe,
          };
        });
        console.log('texas cooler hand:', coolerCheck.probes.map(probe => ({
          count: probe.count,
          holes: [probe.coolerResult.humanHole, ...probe.coolerResult.opponentHoles],
          community: probe.coolerResult.community,
          names: probe.coolerResult.names,
          winners: probe.coolerResult.winners,
          uniqueCards: probe.coolerResult.uniqueCards,
        })));
        const invalidProbe = coolerCheck.probes.find(probe => {
          const result = probe.coolerResult;
          const expectedOpponents = coolerCheck.expectedOpponents
            .slice(0, probe.count - 1);
          return !probe.guaranteedBeforeCooler ||
            !probe.coolerArmed.cooler ||
            probe.coolerArmed.guaranteed ||
            !probe.coolerArmed.stateCooler ||
            !probe.coolerArmed.buttonText.includes('已准备') ||
            !probe.coolerArmed.guaranteedButtonText.includes('下一手稳赢牌') ||
            result.guaranteedAfterDeal ||
            result.coolerAfterDeal ||
            result.humanHole.join(',') !== 'AD,KD' ||
            result.community.join(',') !== 'QD,JD,10D,AH,QH' ||
            result.names[0] !== '皇家同花顺' ||
            result.categories[0] !== 8 ||
            result.winners.join(',') !== '0' ||
            !result.uniqueCards ||
            result.categories.slice(1).some(category => category < 4) ||
            result.opponentHoles.some((hole, index) =>
              !expectedOpponents[index] ||
              hole.join(',') !== expectedOpponents[index].join(','));
        });
        if (invalidProbe) {
          errors.push('德州冤家牌没有按指定牌序发牌，或真人不是唯一赢家');
        }
        console.log('texas cooler no-fold:', coolerCheck.noFoldProbe);
        if (!coolerCheck.noFoldProbe.active ||
            coolerCheck.noFoldProbe.phase !== 'settled' ||
            coolerCheck.noFoldProbe.modelActions.some(action => action === 'fold') ||
            coolerCheck.noFoldProbe.folded.some(Boolean) ||
            coolerCheck.noFoldProbe.guard >= 300) {
          errors.push('冤家牌模式下仍有 AI 模型主动弃牌或牌局未进入摊牌');
        }
        await page.evaluate(() => {
          window.__casinoGame.action('restart');
          window.__casinoGame.setPlayerCount(6);
        });
      }
      const guaranteedWinButton = page.locator(
        '.shared-test-action.guaranteed-win');
      if (await guaranteedWinButton.count() !== 1) {
        errors.push('德州测试菜单缺少下一手稳赢牌');
      } else {
        const armed = await page.evaluate(() => {
          window.__SMOKE_PAUSE_AI__ = true;
          const game = window.__casinoGame;
          game.action('restart');
          game.toggleGuaranteedWin();
          const enabled = game.state().testGuaranteedWin;
          game.startHand();
          return enabled;
        });
        await page.waitForTimeout(40);
        const riggedDeal = await page.evaluate(() => {
          const game = window.__casinoGame;
          return {
            hole: game.players[0].hole.map(card => card ? card.id : 'UNDEFINED').sort(),
            deckLeft: game.deck.length,
            deckIds: game.deck.map(card => card ? card.id : 'UNDEFINED'),
            holes: game.players.map(player =>
              player.hole.map(card => card ? card.id : 'UNDEFINED')),
            armed: game.state().testGuaranteedWin,
          };
        });
        console.log('texas rigged deal before board:', riggedDeal);
        const riggedResult = await page.evaluate(() => {
          const game = window.__casinoGame;
          game.players.forEach(player => { player.committed = 20; });
          game.runBoardOut();
          return {
            community: game.community.map(card =>
              card ? card.id : 'UNDEFINED').sort(),
            winners: game.result ? game.result.winners : [],
            playerCards: game.players[0].cards.map(card =>
              card ? card.id : 'UNDEFINED'),
            humanHand: document.querySelectorAll(
              '.shared-player-hand .shared-card-slot').length,
            humanOutlines: document.querySelectorAll(
              '.shared-player-hand .shared-card-slot[data-showdown-hole="true"]').length,
            humanLabel: document.querySelector(
              '.shared-player-cards-label').textContent,
          };
        });
        console.log('texas guaranteed win:', { armed, riggedDeal, riggedResult });
        if (!armed || riggedDeal.armed ||
            riggedDeal.hole.join(',') !== 'AH,AS' ||
            riggedResult.community.join(',') !== '2C,4D,7H,AC,AD' ||
            !riggedResult.winners.includes(0) ||
            !riggedResult.playerCards.includes('AH') ||
            !riggedResult.playerCards.includes('AS') ||
            riggedResult.humanHand !== 2 ||
            riggedResult.humanOutlines !== 2 ||
            !riggedResult.humanLabel.includes('摊牌底牌')) {
          errors.push('德州下一手稳赢牌测试没有生成有效四 A 牌局');
        }
        await page.waitForFunction(
          () => !!document.querySelector('.shared-showdown-stage.visible'),
          null,
          { timeout: 3000 }
        );
        await page.waitForTimeout(250);
        const riggedShowdown = await page.evaluate(() => ({
          stage: !!document.querySelector('.shared-showdown-stage.visible'),
          rows: document.querySelectorAll('.shared-showdown-board-hand').length,
          rowCounts: [...document.querySelectorAll('.shared-showdown-board-cards')]
            .map(row => row.querySelectorAll('img').length),
          winnerRows: document.querySelectorAll(
            '.shared-showdown-board-hand.winner').length,
          quadsCore: [...document.querySelectorAll(
            '.shared-showdown-board-hand'
          )].find(hand => hand.textContent.includes('四条'))?.querySelectorAll(
            '.showdown-score-core').length ?? 0,
          quadsKickers: [...document.querySelectorAll(
            '.shared-showdown-board-hand'
          )].find(hand => hand.textContent.includes('四条'))?.querySelectorAll(
            '.showdown-scoring-card:not(.showdown-score-core)').length ?? 0,
          handCards: document.querySelectorAll(
            '.shared-player-hand .shared-card-slot').length,
          outlined: document.querySelectorAll(
            '.shared-player-hand .shared-card-slot[data-showdown-hole="true"]').length,
          playerZoneOpacity: parseFloat(getComputedStyle(
            document.querySelector('.shared-player-zone')).opacity),
          communityOpacity: parseFloat(getComputedStyle(
            document.querySelector('.shared-community')).opacity),
          configuredPublicOpacity: parseFloat(getComputedStyle(
            document.documentElement).getPropertyValue(
            '--showdown-public-opacity')) || 0,
        }));
        console.log('texas rigged showdown view:', riggedShowdown);
        if (!riggedShowdown.stage || riggedShowdown.rows < 2 ||
            riggedShowdown.rowCounts.some(count => count !== 5) ||
            riggedShowdown.quadsCore !== 4 ||
            riggedShowdown.quadsKickers !== 1 ||
            riggedShowdown.handCards !== 2 || riggedShowdown.outlined !== 2 ||
            riggedShowdown.playerZoneOpacity < .99 ||
            Math.abs(riggedShowdown.communityOpacity -
              riggedShowdown.configuredPublicOpacity) > .01) {
          errors.push('重新开桌后的稳赢牌摊牌没有显示最佳五张或描边底牌');
        }
        await page.waitForTimeout(450);
        await page.screenshot({
          path: path.join(__dirname, 'texas-guaranteed-showdown-preview.png'),
        });
      }
      await page.waitForFunction(
        () => !window.__casinoGame.ui.showdownAnimationActive,
        null,
        { timeout: 5000 }
      );
      await page.click('.shared-test-button');
      await page.evaluate(() => {
        window.__SMOKE_PAUSE_AI__ = true;
        window.__casinoGame.action('restart');
        window.__casinoGame.ui.animateDeals = false;
        window.__casinoGame.startHand();
        window.__casinoGame.players.slice(1).forEach(player => {
          player.folded = true;
        });
        window.__casinoGame.settleFold(window.__casinoGame.players[0]);
      });
      await page.waitForFunction(
        () => !!document.querySelector('.shared-settlement-stage.visible'),
        null,
        { timeout: 3000 }
      );
      const settlementNotice = await page.evaluate(() => ({
        title: document.querySelector('.shared-settlement-title')?.textContent || '',
        meta: document.querySelector('.shared-settlement-meta')?.textContent || '',
      }));
      console.log('texas fold settlement notice:', settlementNotice);
      if (!settlementNotice.title.includes('获胜') ||
          !settlementNotice.meta.includes('其他玩家已弃牌')) {
        errors.push('德州全体弃牌后缺少本手结果界面');
      }
      await page.waitForFunction(
        () => !window.__casinoGame.ui.showdownAnimationActive,
        null,
        { timeout: 5000 }
      );
      await page.evaluate(() => window.__casinoGame.action('restart'));
      await page.waitForTimeout(60);
      const skipAndSpeed = await page.evaluate(() => {
        window.__SMOKE_PAUSE_AI__ = true;
        const game = window.__casinoGame;
        const ui = game.ui;
        ui.animateDeals = false;
        game.startHand();
        const before = game.phase;
        document.querySelector('.shared-test-action.skip-phase').click();
        const after = game.phase;
        const speedButton = [...document.querySelectorAll(
          '.shared-test-action'
        )].find(button => button.textContent.includes('速度 ×'));
        for (let index = 0; index < 4; index++) speedButton.click();
        return {
          before,
          after,
          speed: window.__casinoTestSpeed,
          speedLabel: speedButton.textContent,
          hasSkip: !!document.querySelector('.shared-test-action.skip-phase'),
        };
      });
      console.log('texas skip phase and speed:', skipAndSpeed);
      if (!skipAndSpeed.hasSkip || skipAndSpeed.before !== 'preflop' ||
          skipAndSpeed.after !== 'flop' || skipAndSpeed.speed !== 16 ||
          !skipAndSpeed.speedLabel.includes('×16')) {
        errors.push('德州测试菜单跳过阶段或 16 倍速未生效');
      }
      await page.evaluate(() => {
        const game = window.__casinoGame;
        game.action('restart');
        window.__casinoTestSpeed = 1;
        game.ui.testSpeedIndex = 0;
        const speedButton = [...document.querySelectorAll(
          '.shared-test-action'
        )].find(button => button.textContent.includes('速度 ×'));
        if (speedButton) speedButton.textContent = '速度 ×1';
      });
      await page.waitForTimeout(60);
    }
    const stack = await page.locator('.shared-human-seat .shared-seat-stack').textContent();
    const styles = await page.locator('.style-pill').count();
    console.log(folder, stack, 'ai styles', styles);
    const expectedStack = folder === 'texas-holdem' ? 2000 : 5000;
    if (!stack.includes(String(expectedStack))) {
      errors.push(folder + ' 初始筹码不是 ' + expectedStack);
    }
    if (styles !== 0) {
      errors.push(folder + ' AI 类型显示权限或数量不一致');
    }
    const sharedPortraits = await page.evaluate(() => {
      const seats = [...document.querySelectorAll('.shared-seat')];
      const profiles = window.__casinoGame.ui.seatVoiceProfiles || [];
      return {
        chairs: document.querySelectorAll('.shared-chair img.chair').length,
        humanSrc: document.querySelector('.shared-human-seat .shared-avatar')
          ?.getAttribute('src') || '',
        opponentSrcs: seats.map(seat =>
          seat.querySelector('.shared-avatar').getAttribute('src')),
        opponentProfiles: seats.map(seat =>
          profiles[Number(seat.dataset.seat)] || ''),
        opponentSizes: seats.map(seat => {
          const rect = seat.querySelector('.shared-avatar').getBoundingClientRect();
          return [Math.round(rect.width), Math.round(rect.height)];
        }),
      };
    });
    console.log(folder, 'portraits:', JSON.stringify(sharedPortraits));
    if (sharedPortraits.chairs !== 0) errors.push(folder + ' 仍显示椅子');
      if (!sharedPortraits.humanSrc.includes('player.png') ||
        sharedPortraits.opponentSrcs.length !== initialPlayers - 1 ||
        sharedPortraits.opponentProfiles.includes('libby') ||
        sharedPortraits.opponentSrcs.some(src =>
          !/opponent-(default|hook)\.png$/.test(src)) ||
        sharedPortraits.opponentSizes.some(size => size[0] !== 112 || size[1] !== 112)) {
      errors.push(folder + ' 普通玩家没有统一使用男性头像');
    }
    const avatarTableOverlap = await page.evaluate(() => {
      const felt = document.querySelector('.casino-felt').getBoundingClientRect();
      const inTexas = document.body.classList.contains('texas-holdem');
      return [...document.querySelectorAll('.shared-chair')]
        .filter(chair => !(inTexas && chair.closest('.shared-human-seat')))
        .reduce((sum, chair) => {
        const rect = chair.getBoundingClientRect();
        const framed = {
          left: rect.left - 6,
          right: rect.right + 6,
          top: rect.top - 6,
          bottom: rect.bottom + 6,
        };
        let inside = 0;
        for (let xStep = 0; xStep <= 8; xStep++) {
          for (let yStep = 0; yStep <= 8; yStep++) {
            const x = framed.left + (framed.right - framed.left) * xStep / 8;
            const y = framed.top + (framed.bottom - framed.top) * yStep / 8;
            const radius = felt.height / 2;
            const capCenterX = Math.max(
              felt.left + radius, Math.min(x, felt.right - radius));
            if (Math.hypot(x - capCenterX, y - (felt.top + radius)) <= radius) {
              inside++;
            }
          }
        }
        return sum + inside;
        }, 0);
    });
    // 允许圆弧座位亚像素抗锯齿产生 8px² 内的边缘误差。
    if (avatarTableOverlap > 8) {
      errors.push(folder + ' 头像画框仍占用圆桌面积: ' + avatarTableOverlap);
    }
    if (await page.locator('.shared-drink').count() !== 1 ||
        await page.locator('.shared-drink').isVisible()) {
      errors.push(folder + ' 酒杯没有暂时隐藏');
    }
    if (await page.locator('.shared-settings-button').count() !== 1) {
      errors.push(folder + ' 缺少声音设置按钮');
    } else {
      const settingsPlacement = await page.evaluate(() => {
        const button = document.querySelector('.shared-settings-button');
        const rect = button.getBoundingClientRect();
        return {
          inHeader: !!button.closest('.casino-header'),
          inControls: !!button.closest('.casino-controls'),
          nearTop: rect.top < 90,
          nearRight: rect.right > window.innerWidth - 40,
          modalHidden: document.querySelector('.shared-settings-modal').hidden,
        };
      });
      if (!settingsPlacement.inHeader || settingsPlacement.inControls ||
          !settingsPlacement.nearTop || !settingsPlacement.nearRight ||
          !settingsPlacement.modalHidden) {
        errors.push(folder + ' 设置按钮没有放在右上角或设置窗口默认未关闭');
      }
      await page.click('.shared-settings-button');
      const fullscreenLabel = await page.textContent('.shared-fullscreen-button');
      if (!fullscreenLabel.includes('全屏') || !fullscreenLabel.includes('F11')) {
        errors.push(folder + ' 设置中缺少 F11 全屏按钮');
      }
      if (await page.locator('.shared-quit-button').textContent() !== '退出游戏') {
        errors.push(folder + ' 设置中缺少退出游戏按钮');
      }
      const fpsState = await page.evaluate(() => {
        const select = document.querySelector('.shared-frame-rate-select');
        if (!select) return { valid: false };
        select.value = '30';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        const low = window.CasinoFrameRate.get();
        select.value = '60';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        return {
          valid: true,
          low,
          reset: window.CasinoFrameRate.get(),
          stored: Number(window.CasinoProfiles ?
            window.CasinoProfiles.getSetting(
              'night-card-room-frame-rate', 60
            ) :
            localStorage.getItem('night-card-room-frame-rate')),
        };
      });
      if (!fpsState.valid || fpsState.low !== 30 ||
          fpsState.reset !== 60 || fpsState.stored !== 60) {
        errors.push(folder + ' 设置中的帧率选择没有生效或保存');
      }
      await page.evaluate(() => {
        const slider = document.querySelector(
          '.shared-settings-panel input[aria-label="环境音乐音量"]');
        slider.value = '33';
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        const master = document.querySelector(
          '.shared-settings-panel input[aria-label="游戏总音量"]');
        master.value = '64';
        master.dispatchEvent(new Event('input', { bubbles: true }));
        const showdownOpacity = document.querySelector(
          '.shared-settings-panel input[aria-label="摊牌公共牌可见度"]');
        showdownOpacity.value = '72';
        showdownOpacity.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const sharedBgm = await page.evaluate(() => ({
        visible: !document.querySelector('.shared-settings-modal').hidden,
        role: document.querySelector('.shared-settings-panel').getAttribute('role'),
        label: document.querySelectorAll('.shared-volume-label span:last-child')[1].textContent,
        stored: Number(localStorage.getItem('five-card-draw-bgm-volume')),
        masterStored: Number(localStorage.getItem('five-card-draw-master-volume')),
        showdownOpacityStored: Number(localStorage.getItem(
          'night-card-room-showdown-public-opacity')),
        showdownOpacityCss: Number(getComputedStyle(
          document.documentElement).getPropertyValue(
          '--showdown-public-opacity')),
      }));
      console.log(folder, 'BGM settings:', JSON.stringify(sharedBgm));
      if (!sharedBgm.visible || sharedBgm.role !== 'dialog' ||
          sharedBgm.label !== '33%' ||
          Math.abs(sharedBgm.stored - .33) > .001 ||
          Math.abs(sharedBgm.masterStored - .64) > .001 ||
          Math.abs(sharedBgm.showdownOpacityStored - .72) > .001 ||
          Math.abs(sharedBgm.showdownOpacityCss - .72) > .001) {
        errors.push(folder + ' 环境音乐设置失败');
      }
      await page.click('.shared-settings-close');
    }
    const rulePanels = await page.evaluate(() => ({
      log: document.querySelectorAll('.casino-log .casino-rules').length,
      settings: document.querySelectorAll(
        '.shared-settings-panel .casino-rules').length,
    }));
    if (rulePanels.log !== 0 || rulePanels.settings !== 1) {
      errors.push(folder + ' 规则说明没有放进设置窗口');
    }
    if (await page.locator('.shared-test-button').count() !== 1) {
      errors.push(folder + ' 缺少共享测试菜单');
    } else {
      await page.click('.shared-test-button');
      const chipsBefore = await page.evaluate(() => window.__casinoGame.players[0].chips);
      const selfChipsButton = page.locator(
        '.shared-test-grid button', { hasText: '给自己 +500' }
      ).first();
      await selfChipsButton.click();
      await page.waitForTimeout(40);
      const chipsAfter = await page.evaluate(() => window.__casinoGame.players[0].chips);
      await page.selectOption('select[aria-label="测试对手"]', '1');
      const opponentBefore = await page.evaluate(() => window.__casinoGame.players[1].chips);
      const opponentChipsButton = page.locator(
        '.shared-test-grid button', { hasText: '给对手 +500' }
      ).first();
      await opponentChipsButton.click();
      await page.waitForTimeout(40);
      const opponentAfter = await page.evaluate(() => window.__casinoGame.players[1].chips);
      const speedButton = page.locator(
        '.shared-test-grid button', { hasText: '速度 ×' }
      ).first();
      await speedButton.click();
      await speedButton.click();
      const speedLabel = await speedButton.textContent();
      console.log(folder, 'test menu:', chipsBefore, '->', chipsAfter,
        opponentBefore, '->', opponentAfter, speedLabel);
      if (chipsAfter !== chipsBefore + 500 ||
          opponentAfter !== opponentBefore + 500 ||
          !speedLabel.includes('×4')) {
        errors.push(folder + ' 共享测试菜单功能异常');
      }
      const logButton = page.locator('.shared-test-action.log-toggle');
      if (await logButton.count() !== 1) {
        errors.push(folder + ' 测试菜单缺少牌局日志开关');
      } else {
        await logButton.click();
        const logOn = await page.evaluate(() => ({
          visible: !document.querySelector('.casino-log').hidden,
          layoutHidden: document.querySelector('.casino-layout')
            .classList.contains('logs-hidden'),
          label: document.querySelector(
            '.shared-test-action.log-toggle').textContent,
          replayEntries: document.querySelectorAll(
            '.shared-replay-entry').length,
          holeEntries: [...document.querySelectorAll(
            '.shared-replay-line'
          )].filter(node => node.textContent.includes('底牌')).length,
          snapshots: document.querySelectorAll(
            '.shared-replay-snapshot').length,
        }));
        await logButton.click();
        const logOff = await page.evaluate(() => ({
          hidden: document.querySelector('.casino-log').hidden,
          layoutHidden: document.querySelector('.casino-layout')
            .classList.contains('logs-hidden'),
          label: document.querySelector(
            '.shared-test-action.log-toggle').textContent,
        }));
        if (!logOn.visible || logOn.layoutHidden ||
            !logOn.label.includes('开') ||
            !logOff.hidden || !logOff.layoutHidden ||
            !logOff.label.includes('关')) {
          errors.push(folder + ' 测试菜单牌局日志开关失效');
        }
        if (folder === 'texas-holdem' &&
            (logOn.replayEntries < 3 || logOn.holeEntries < 2 ||
              logOn.snapshots < logOn.replayEntries)) {
          errors.push('德州牌局日志没有记录各玩家底牌和可回放快照');
        }
      }
      await page.locator('.shared-test-action.danger').click();
      await page.waitForTimeout(60);
      await page.click('.shared-test-button');
    }

    if (folder === 'blackjack') {
      const betButton = page.locator('.shared-drag-bet').first();
      if (await betButton.count() !== 1) {
        errors.push('21 点缺少拖动下注按钮');
      } else {
        const box = await betButton.boundingBox();
        if (box) {
          const x = box.x + box.width / 2;
          const y = box.y + box.height / 2;
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.waitForTimeout(60);
          await page.mouse.move(x, y - 30, { steps: 4 });
          await page.mouse.up();
          await page.waitForTimeout(40);
          await page.locator('.shared-drag-bet').first().click();
          await page.waitForTimeout(40);
        }
      }
      await page.waitForTimeout(80);
      const cards = await page.locator('.shared-player-hand img').count();
      const dealerCards = await page.locator('.shared-community img').count();
      console.log('blackjack cards:', cards, dealerCards);
      if (cards !== 2 || dealerCards !== 2) errors.push('21 点初始发牌数量错误');
      const blackjackBet = await page.evaluate(() => window.__casinoGame.players[0].bet);
      console.log('blackjack human bet:', blackjackBet);
      if (blackjackBet <= 20 || blackjackBet % 10 !== 0) {
        errors.push('21 点长按拖动下注未生效');
      }
      await clickAction(page, '停牌');
    } else {
      if (folder === 'texas-holdem') {
        await page.waitForFunction(
          () => window.__casinoGame &&
            window.__casinoGame.phase !== 'idle',
          null,
          { timeout: 3000 }
        );
      } else if (!await clickAction(page, '开始下一手')) {
        errors.push(title + '无法开始牌局');
      }
      await page.evaluate((forcedPhase) => {
        const game = window.__casinoGame;
        if (!game) return;
        game.actingSeat = 0;
        if (forcedPhase) game.phase = forcedPhase;
        game.render();
      }, folder === 'texas-holdem' ? 'preflop' :
        (folder === 'zha-jin-hua' ? 'betting' : 'street'));
      await page.waitForTimeout(50);
      if (folder === 'texas-holdem') {
        await checkActionPanelLayout(page, title + ' 行动阶段', errors);
        const actionStyles = await page.evaluate(() => {
          const game = window.__casinoGame;
          const ui = game.ui;
          const originalBet = game.currentBet;
          const originalHumanBet = game.players[0].bet;
          const readStyles = () => {
            ui.togglePlayerActionMenu(true);
            const styleOf = selector => {
              const node = document.querySelector(selector);
              if (!node) return null;
              const style = getComputedStyle(node);
              return {
                background: style.backgroundImage + ' ' + style.backgroundColor,
                border: style.borderColor,
                color: style.color,
              };
            };
            return {
              fold: styleOf('.shared-actions > button.danger'),
              check: styleOf('.shared-actions > button.check'),
              call: styleOf('.shared-actions > button.call'),
              raise: styleOf('.shared-bet-action.raise .shared-drag-bet'),
            };
          };
          game.currentBet = originalHumanBet;
          game.render();
          const checkState = readStyles();
          game.currentBet = Math.max(originalBet, originalHumanBet + 20);
          game.render();
          const callState = readStyles();
          game.currentBet = originalBet;
          game.render();
          ui.togglePlayerActionMenu(false);
          return { checkState, callState };
        });
        console.log('texas action color hierarchy:', actionStyles);
        const checkStyles = actionStyles.checkState;
        const callStyles = actionStyles.callState;
        const visibleStyles = [
          checkStyles.fold, checkStyles.check, checkStyles.raise,
          callStyles.call,
        ];
        if (visibleStyles.some(style => !style) ||
            new Set(visibleStyles.map(style =>
              style.background + '|' + style.border
            )).size !== visibleStyles.length) {
          errors.push('德州玩家行动按钮没有形成弃牌、过牌、跟注、加注的主次配色');
        }
      }
      if (['texas-holdem', 'zha-jin-hua'].includes(folder)) {
        if (folder === 'zha-jin-hua') {
          if (!await clickAction(page, '看牌')) errors.push('炸金花无法看牌');
          await page.waitForTimeout(50);
        }
        const hand = page.locator('.shared-player-hand');
        const handBox = await hand.boundingBox();
        if (handBox) {
          await page.mouse.click(handBox.x + handBox.width / 2, handBox.y + handBox.height / 2);
          await page.waitForTimeout(70);
        }
        const fanAfterClick = await page.evaluate(() => {
          const slots = [...document.querySelectorAll('.shared-player-hand .shared-card-slot')];
          return {
            cards: slots.length,
            faces: slots.filter(slot => slot.querySelector('img.shared-face-card')).length,
            visible: slots.filter(slot => getComputedStyle(slot).opacity !== '0').length,
          };
        });
        console.log(folder, 'fan after click:', fanAfterClick);
        if (fanAfterClick.faces !== fanAfterClick.cards || fanAfterClick.visible !== 1) {
          errors.push(title + ' 点击看牌后没有只展开第一张');
        }
        const fanAnimationAfterClick = await page.evaluate(() =>
          window.__fanAnimationCount || 0);
        if (fanAnimationAfterClick < 1) {
          errors.push(title + ' 点击展开没有动画');
        }
        if (handBox) {
          const x = handBox.x + handBox.width / 2;
          const y = handBox.y + handBox.height / 2;
          const swipes = folder === 'zha-jin-hua' ? 2 : 1;
          for (let swipe = 0; swipe < swipes; swipe++) {
            await page.mouse.move(x, y);
            await page.mouse.down();
            await page.mouse.move(x + 80, y, { steps: 5 });
            await page.mouse.up();
            await page.waitForTimeout(60);
          }
          const visibleAfterSwipe = await page.evaluate(() =>
            [...document.querySelectorAll('.shared-player-hand .shared-card-slot')]
              .filter(slot => getComputedStyle(slot).opacity !== '0').length);
          console.log(folder, 'fan visible after swipe:', visibleAfterSwipe);
          if (visibleAfterSwipe !== fanAfterClick.cards) {
            errors.push(title + ' 滑动没有逐张展开全部手牌');
          }
          const fanAnimationAfterSwipe = await page.evaluate(() =>
            window.__fanAnimationCount || 0);
          if (fanAnimationAfterSwipe <= fanAnimationAfterClick) {
            errors.push(title + ' 滑动开扇没有过渡动画');
          }
        }
      }
      if (['texas-holdem', 'zha-jin-hua', 'stud-poker'].includes(folder) &&
          await page.locator('.shared-drag-bet').count() !== 1) {
        errors.push(title + ' 缺少拖动加注按钮');
      }
      const allInButtons = await page.locator('.shared-actions button.allin').count();
      if (allInButtons !== 0) errors.push(title + '仍显示 All-in 按钮');
      if (['texas-holdem', 'zha-jin-hua', 'stud-poker'].includes(folder)) {
        if (folder === 'texas-holdem') await ensureTexasActionMenuOpen(page);
        const dragButton = page.locator('.shared-drag-bet').first();
        const box = await dragButton.boundingBox();
        if (box) {
          const x = box.x + box.width / 2;
          const y = box.y + box.height / 2;
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.waitForTimeout(60);
          await page.mouse.move(x, y - 400, { steps: 6 });
          await page.mouse.up();
          await page.waitForTimeout(40);
          await page.locator('.shared-drag-bet').first().click();
          await page.waitForTimeout(40);
        }
        const allInState = await page.evaluate(() => ({
          allIn: !!window.__casinoGame.players[0].allIn,
          chips: window.__casinoGame.players[0].chips,
        }));
        console.log('raise-to-all-in:', JSON.stringify(allInState));
        if (!allInState.allIn || allInState.chips !== 0) {
          errors.push(title + '加注拖到顶没有触发全下');
        }
      }
    }
    const simulation = await page.evaluate((mode) => {
      const game = window.__casinoGame;
      const problems = [];
      game.render = function () {};
      game.ui.showBubble = function () {};
      let completed = 0;
      const chipsTotal = () => game.players.reduce((sum, player) => sum + player.chips, 0) + game.pot;
      const guardLoop = (fn, label) => {
        let guard = 0;
        while (guard++ < 12000) {
          if (fn()) break;
        }
        if (guard >= 12000) problems.push(label + ' 状态机超时');
      };

      if (mode === 'blackjack') {
        game.action('restart');
        for (let hand = 0; hand < 8; hand++) {
          game.startRound();
          guardLoop(() => {
            if (game.phase === 'settled' || game.phase === 'over') return true;
            if (game.phase === 'playing') {
              if (game.turn === 0) {
                if (game.total(game.players[0].cards) < 17) game.hit(0);
                else game.stand(0);
              } else if (!game.aiStep()) {
                problems.push('21点 AI 回合卡住');
                return true;
              }
              return false;
            }
            problems.push('21点未知阶段 ' + game.phase);
            return true;
          }, '21点第' + hand + '手');
          if (game.players.some(player => player.chips < 0)) {
            problems.push('21点出现负筹码');
          }
          completed++;
          if (game.players[0].chips < 20) {
            game.action('restart');
          }
        }
      } else {
        game.action('restart');
        for (let hand = 0; hand < 8; hand++) {
          game.startHand();
          guardLoop(() => {
            if (game.phase === 'settled' || game.phase === 'over') return true;
            const chipped = game.players.reduce((sum, player) => sum + player.chips, 0) + game.pot;
            if (chipped !== game.players.length * game.startChips) {
              problems.push(mode + ' 筹码不守恒 ' + chipped);
              return true;
            }
            if (game.actingSeat === 0) {
              const me = game.players[0];
              if (mode === 'texas-holdem') {
                const toCall = game.callAmount(me);
                if (hand % 3 === 0) game.actPlayer(0, 'allin');
                else if (toCall > 240) game.actPlayer(0, 'fold');
                else if (toCall === 0) game.actPlayer(0, Math.random() < .18 ? 'raise' : 'check',
                  game.raiseTarget(me));
                else game.actPlayer(0, 'call');
              } else if (mode === 'zha-jin-hua') {
                if (!me.seen) game.actPlayer(0, 'look');
                else if (hand % 3 === 0) game.actPlayer(0, 'allin');
                else game.actPlayer(0, Math.random() < .2 ? 'raise' : 'call');
              } else {
                const toCall = game.callAmount(me);
                if (hand % 3 === 0) game.actPlayer(0, 'allin');
                else if (toCall > 180) game.actPlayer(0, 'fold');
                else if (toCall === 0) game.actPlayer(0, Math.random() < .2 ? 'raise' : 'check',
                  game.raiseTarget(me));
                else game.actPlayer(0, 'call');
              }
            } else if (!game.aiStep()) {
              problems.push(mode + ' AI 回合卡住，阶段 ' + game.phase + '，座位 ' + game.actingSeat);
              return true;
            }
            return false;
          }, mode + '第' + hand + '手');
          const total = game.players.reduce((sum, player) => sum + player.chips, 0) + game.pot;
          if (total !== game.players.length * game.startChips &&
              game.phase === 'settled') {
            problems.push(mode + ' 结算筹码不守恒 ' + total);
          }
          completed++;
          if (game.players[0].chips < 30 || game.phase === 'over') {
            game.action('restart');
          }
        }
      }
      return { completed, problems, chips: game.players.map(player => player.chips) };
    }, folder);
    console.log('simulation:', folder, JSON.stringify(simulation));
    if (simulation.completed < 8 || simulation.problems.length) {
      errors.push(folder + ' 多局模拟失败: ' + simulation.problems.join(' / '));
    }
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(__dirname, folder + '-preview.png') });
  }

  const newModes = [
    ['thirteen-water', '十三水', 4, 4],
    ['dou-dizhu', '斗地主', 3, 3],
    ['pao-de-kuai', '跑得快', 3, 4],
    ['guandan', '掼蛋', 4, 4],
    ['bullfight', '斗牛', 5, 10],
    ['san-gong', '三公', 5, 10],
  ];
  for (const [folder, title, defaultPlayers, maxPlayers] of newModes) {
    await page.goto(url(folder));
    await page.waitForTimeout(120);
    const header = await page.locator('.casino-header h1').textContent();
    if (header !== title) errors.push(folder + ' 标题错误');
    await checkPotOnSide(page, title, errors);
    const initialPlayers = await page.evaluate(() => window.__casinoGame.players.length);
    console.log(folder, 'default players:', initialPlayers);
    if (initialPlayers !== defaultPlayers) errors.push(folder + ' 默认人数错误');
    if (await page.locator('.shared-test-button').count() !== 1) {
      errors.push(folder + ' 缺少共享测试菜单');
    } else {
      await page.click('.shared-test-button');
      const speedButton = page.locator(
        '.shared-test-grid button', { hasText: '速度 ×' }
      ).first();
      await speedButton.click();
      await speedButton.click();
      if (!(await speedButton.textContent()).includes('×4')) {
        errors.push(folder + ' 测试倍速未生效');
      }
      await page.locator('.shared-test-action.danger').click();
      await page.waitForTimeout(50);
      await page.click('.shared-test-button');
    }
    if (maxPlayers !== defaultPlayers) {
      await page.selectOption('.shared-player-count select', String(maxPlayers));
      await page.waitForTimeout(60);
      const count = await page.evaluate(() => window.__casinoGame.players.length);
      if (count !== maxPlayers) errors.push(folder + ' 最大人数错误');
      if (maxPlayers === 10) {
        await checkSeatOrder(page, title, errors);
      }
      await page.selectOption('.shared-player-count select', String(defaultPlayers));
      await page.waitForTimeout(60);
    }
    await checkSeatOrder(page, title, errors);

    // 玩家视角交互检查：确认新玩法不是只有规则引擎，页面按钮和选牌也能操作。
    if (folder === 'thirteen-water') {
      if (!await clickAction(page, '下一手')) errors.push('十三水无法点击开局');
      await page.waitForTimeout(60);
      const thirteenCardCount = await page.locator('.shared-player-hand .shared-card-slot').count();
      if (thirteenCardCount !== 13) {
        errors.push('十三水开局未显示 13 张牌');
        console.log('thirteen-water state:', await page.evaluate(() => ({
          phase: window.__casinoGame && window.__casinoGame.phase,
          pending: window.__casinoGame && window.__casinoGame.pending.length,
          buttons: [...document.querySelectorAll('.shared-actions button')]
            .map(button => button.textContent),
        })));
      } else {
        for (const cardIndex of [4, 3, 2]) {
          await page.locator('.shared-player-hand .shared-card-slot').nth(cardIndex)
            .click({ position: { x: 8, y: 30 } });
          await page.waitForTimeout(15);
        }
        if (await page.locator('.shared-player-hand .shared-card-slot.selected').count() !== 3) {
          errors.push('十三水无法点选手牌');
        }
        if (!await clickAction(page, '把选中的 3 张')) {
          errors.push('十三水无法放入前墩');
        }
        if (await page.locator('.shared-player-hand .shared-card-slot').count() !== 10) {
          errors.push('十三水放入前墩后待分牌数错误');
        }
      }
      await page.evaluate(() => window.__casinoGame.action('restart'));
    } else if (folder === 'guandan') {
      if (!await clickAction(page, '开始')) errors.push('掼蛋无法点击开始');
      await page.waitForTimeout(60);
      const guandanCards = await page.locator(
        '.shared-player-hand .shared-card-slot').count();
      if (guandanCards !== 27) {
        errors.push('掼蛋开局手牌数量错误');
      } else {
        await page.evaluate(() => {
          const game = window.__casinoGame;
          game.actingSeat = 0;
          game.ui.render(game.state());
        });
        await page.locator('.shared-player-hand .shared-card-slot').first()
          .click({ position: { x: 8, y: 28 } });
        await page.waitForTimeout(30);
        if (await page.locator(
          '.shared-player-hand .shared-card-slot.selected'
        ).count() !== 1) {
          errors.push('掼蛋无法点选手牌');
        }
      }
      await page.evaluate(() => window.__casinoGame.action('restart'));
    } else if (folder === 'pao-de-kuai') {
      if (!await clickAction(page, '下一手')) errors.push('跑得快无法点击开局');
      await page.waitForTimeout(60);
      const pdkCards = await page.locator('.shared-player-hand .shared-card-slot').count();
      if (pdkCards !== 17) {
        errors.push('跑得快开局手牌数量错误');
        console.log('pao-de-kuai state:', await page.evaluate(() => ({
          phase: window.__casinoGame && window.__casinoGame.phase,
          hand: window.__casinoGame && window.__casinoGame.players[0].hand.length,
          buttons: [...document.querySelectorAll('.shared-actions button')]
            .map(button => button.textContent),
        })));
      } else {
        await page.evaluate(() => {
          const game = window.__casinoGame;
          game.actingSeat = 0;
          game.ui.render(game.state());
        });
        await page.locator('.shared-player-hand .shared-card-slot').first()
          .click({ position: { x: 8, y: 30 } });
        await page.waitForTimeout(30);
        if (await page.locator('.shared-player-hand .shared-card-slot.selected').count() !== 1) {
          errors.push('跑得快无法点选手牌');
        }
      }
      await page.evaluate(() => window.__casinoGame.action('restart'));
      await page.selectOption('.shared-player-count select', '2');
      await page.waitForTimeout(40);
      if (!await clickAction(page, '下一手')) errors.push('跑得快 2 人桌无法开局');
      await page.waitForTimeout(60);
      const pdkLayout = await page.evaluate(() => {
        const hand = document.querySelector('.shared-player-hand').getBoundingClientRect();
        const scene = document.querySelector('.casino-scene').getBoundingClientRect();
        return {
          cards: document.querySelectorAll(
            '.shared-player-hand .shared-card-slot').length,
          handLeft: Math.round(hand.left),
          handRight: Math.round(hand.right),
          sceneLeft: Math.round(scene.left),
          sceneRight: Math.round(scene.right),
        };
      });
      console.log('pao-de-kuai 2-player layout:', pdkLayout);
      if (pdkLayout.cards !== 26 ||
          pdkLayout.handLeft < pdkLayout.sceneLeft ||
          pdkLayout.handRight > pdkLayout.sceneRight) {
        errors.push('跑得快 2 人桌 26 张手牌溢出牌桌');
      }
      await page.evaluate(() => window.__casinoGame.action('restart'));
      await page.selectOption('.shared-player-count select', '3');
      await page.waitForTimeout(40);
    } else if (folder === 'dou-dizhu') {
      if (!await clickAction(page, '下一手')) errors.push('斗地主无法点击开局');
      await page.waitForTimeout(60);
      const ddzCards = await page.locator('.shared-player-hand .shared-card-slot').count();
      if (ddzCards !== 17) {
        errors.push('斗地主开局手牌数量错误');
        console.log('dou-dizhu state:', await page.evaluate(() => ({
          phase: window.__casinoGame && window.__casinoGame.phase,
          hand: window.__casinoGame && window.__casinoGame.players[0].hand.length,
          buttons: [...document.querySelectorAll('.shared-actions button')]
            .map(button => button.textContent),
        })));
      }
      await page.evaluate(() => window.__casinoGame.action('restart'));
    } else {
      const startText = folder === 'bullfight' || folder === 'san-gong' ? '下一局' : '';
      if (startText && !await clickAction(page, startText)) {
        errors.push(title + '无法点击开局');
      }
      await page.waitForTimeout(60);
      const expectedCards = folder === 'bullfight' ? 5 : 3;
      if (await page.locator('.shared-player-hand .shared-card-slot').count() !== expectedCards) {
        errors.push(title + '发牌数量错误');
      }
      if (!await clickAction(page, '开牌比大小')) errors.push(title + '无法点击开牌');
      await page.evaluate(() => window.__casinoGame.humanAction('restart'));
    }

    let simulation;
    if (folder === 'thirteen-water') {
      simulation = await page.evaluate(() => {
        const game = window.__casinoGame;
        const problems = [];
        game.render = function () {};
        let completed = 0;
        for (let hand = 0; hand < 4; hand++) {
          game.action('start');
          if (game.phase !== 'arranging') {
            problems.push('十三水未进入分道阶段');
            break;
          }
          if (!game.autoArrange()) problems.push('十三水自动分道失败');
          if (!game.confirmArrangement() || game.phase !== 'settled') {
            problems.push('十三水无法完成比牌');
            break;
          }
          completed++;
          game.action('start');
        }
        return {
          completed,
          problems,
          chips: game.players.map(player => player.chips),
          cards: game.players[0].hand.length,
        };
      });
    } else if (folder === 'guandan') {
      simulation = await page.evaluate(() => {
        const game = window.__casinoGame;
        const rules = window.CasinoGuandanRules;
        const problems = [];
        game.render = function () {};
        game.ui.showBubble = function () {};
        let completed = 0;
        for (let hand = 0; hand < 8; hand++) {
          game.action('start');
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
          if (game.phase !== 'settled') {
            problems.push('掼蛋第 ' + (hand + 1) + ' 手未结算');
            break;
          }
          completed++;
        }
        return {
          completed,
          problems,
          chips: game.players.map(player => player.chips),
          level: game.level,
        };
      });
    } else if (folder === 'dou-dizhu' || folder === 'pao-de-kuai') {
      simulation = await page.evaluate((mode) => {
        const game = window.__casinoGame;
        const problems = [];
        game.render = function () {};
        game.ui.showBubble = function () {};
        let completed = 0;
        for (let hand = 0; hand < 4; hand++) {
          game.action('start');
          let guard = 0;
          while (game.phase === 'bidding' && guard++ < 20) {
            if (game.bidTurn === 0) game.bid(0, true);
            else game.aiStep();
          }
          guard = 0;
          while (game.phase === 'playing' && guard++ < 12000) {
            if (game.actingSeat === 0) {
              const move = window.PlayRules.chooseMove(
                game.players[0].hand,
                game.lastPlay && game.lastPlay.combo,
                'balanced'
              );
              if (move) game.playCards(0, move);
              else game.pass(0);
            } else if (!game.aiStep()) {
              problems.push(mode + ' AI 回合卡住');
              break;
            }
          }
          if (game.phase !== 'settled') {
            problems.push(mode + ' 未完成结算，阶段 ' + game.phase);
            break;
          }
          const total = game.players.reduce((sum, player) => sum + player.chips, 0) + game.pot;
          if (total !== game.players.length * game.startChips) {
            problems.push(mode + ' 筹码不守恒 ' + total);
          }
          completed++;
          if (game.players[0].chips < 10) break;
        }
        return { completed, problems, chips: game.players.map(player => player.chips) };
      }, folder);
    } else {
      simulation = await page.evaluate((mode) => {
        const game = window.__casinoGame;
        const problems = [];
        game.render = function () {};
        let completed = 0;
        for (let hand = 0; hand < 6; hand++) {
          if (game.phase === 'over') break;
          game.humanAction('start', 20);
          if (game.phase !== 'reveal') {
            problems.push(mode + ' 未进入开牌阶段');
            break;
          }
          game.humanAction('reveal');
          if (game.phase !== 'settled') {
            problems.push(mode + ' 未完成结算');
            break;
          }
          const total = game.players.reduce((sum, player) => sum + player.chips, 0) + game.pot;
          if (total !== game.players.length * game.startChips) {
            problems.push(mode + ' 筹码不守恒 ' + total);
          }
          if (game.players.some(player => player.chips < 0)) {
            problems.push(mode + ' 出现负筹码');
          }
          completed++;
        }
        return { completed, problems, chips: game.players.map(player => player.chips) };
      }, folder);
    }
    console.log('simulation:', folder, JSON.stringify(simulation));
    if (simulation.problems.length || simulation.completed < 3) {
      errors.push(folder + ' 多局模拟失败: ' + simulation.problems.join(' / '));
    }
    await page.evaluate(() => {
      const game = window.__casinoGame;
      if (game) game.ui.render(game.state());
    });
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(__dirname, folder + '-preview.png') });
  }

  console.log('images:', await page.locator('img').count());
  if (errors.length) {
    console.error('ERRORS');
    errors.forEach(error => console.error(error));
    process.exitCode = 1;
  } else {
    console.log('MULTI-GAME SMOKE OK');
  }
  await browser.close();
})().catch(error => {
  console.error(error);
  process.exit(1);
});
