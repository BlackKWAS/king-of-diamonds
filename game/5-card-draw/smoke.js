/* 浏览器冒烟测试：用 Playwright + 系统 Edge 打开原型，自动玩若干步、检查图片加载和报错，并截图。
 * 运行：node smoke.js
 * 测试通过 window.__SMOKE__ 加速动画与 AI 延迟，不影响真实游玩速度。 */
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const GAME_URL = pathToFileURL(path.join(__dirname, 'index.html')).href;
const REQUIRED_UI_ASSETS = [
  'whiskey-tumbler.png',
  'chips/chip-cyan-10.png',
  'chips/chip-green-20.png',
  'chips/chip-blue-50.png',
  'chips/chip-black-100.png',
  'cigarette-pack.png',
  'cigarette-ashtray.svg',
  'cigarette.png',
  'baize-green.jpg',
  'rosewood-edge.jpg',
];

async function visibleButtons(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('#buttons button')]
      .filter(b => !b.disabled)
      .map(b => b.textContent.trim())
  );
}

async function clickButton(page, text) {
  const visibleText = text;
  const clicked = await page.evaluate((t) => {
    const btn = [...document.querySelectorAll('#buttons button')]
      .find(b => !b.disabled &&
        b.textContent.includes(t));
    if (btn) { btn.click(); return true; }
    return false;
  }, visibleText);
  if (!clicked) throw new Error('按钮不可用: ' + text);
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 980, height: 960 } });
  const errors = [];
  for (const name of REQUIRED_UI_ASSETS) {
    const file = path.join(__dirname, '..', '..', 'assets', 'ui', name);
    if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
      errors.push('UI 素材缺失或为空: ' + name);
    }
  }
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(() => { window.__SMOKE__ = true; });

  await page.goto(GAME_URL);
  await page.waitForLoadState('load');
  await page.waitForTimeout(80);
  if (await page.evaluate(() =>
    getComputedStyle(document.getElementById('setup')).display !== 'none')) {
    errors.push('默认未直接进入 5 人桌');
  }
  const avatarCount = await page.evaluate(() =>
    document.querySelectorAll('.avatar').length);
  console.log('avatars:', avatarCount);
  if (avatarCount !== 5) errors.push('5 人桌头像数量不正确: ' + avatarCount);
  const humanAvatar = await page.evaluate(() => {
    const img = document.querySelector('#humanSeatMarker .avatar');
    const rect = img ? img.getBoundingClientRect() : null;
    return {
      src: img ? img.getAttribute('src') : '',
      loaded: !!img && img.complete && img.naturalWidth > 0,
      width: rect ? Math.round(rect.width) : 0,
      height: rect ? Math.round(rect.height) : 0,
    };
  });
  console.log('human avatar:', humanAvatar);
  if (!humanAvatar.src.includes('player.png') || !humanAvatar.loaded ||
      humanAvatar.width !== 136 || humanAvatar.height !== 136) {
    errors.push('玩家手绘半身像未加载');
  }
  const opponentAvatars = await page.evaluate(() => {
    const profiles = window.__seatVoiceProfiles || [];
    return [...document.querySelectorAll('.opp-seat-marker .avatar')].map(img => {
      const seat = Number(img.closest('.opp-seat-marker').dataset.seat);
      return {
        seat,
        profile: profiles[seat] || '',
        src: img.getAttribute('src'),
        loaded: img.complete && img.naturalWidth > 0,
        width: Math.round(img.getBoundingClientRect().width),
        height: Math.round(img.getBoundingClientRect().height),
      };
    });
  });
  console.log('opponent half-body avatars:', opponentAvatars);
  const opponentAvatarPool = new Set(
    opponentAvatars.map(avatar => avatar.src.split('/').pop())
  );
  if (opponentAvatars.length !== 4 ||
      opponentAvatars.some(avatar =>
        !/opponent-(default|hook)\.png$/.test(avatar.src) ||
        !avatar.loaded ||
        avatar.width !== 136 || avatar.height !== 136)) {
    errors.push('普通玩家没有统一使用男性头像');
  }
  if (!opponentAvatarPool.has('opponent-default.png') ||
      !opponentAvatarPool.has('opponent-hook.png')) {
    errors.push('5 人桌没有轮换使用两位对手头像');
  }
  const avatarOverlap = await page.evaluate(() => {
    const rects = [...document.querySelectorAll('.seat-marker .avatar')]
      .map(img => img.getBoundingClientRect());
    let maximum = 0;
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        const width = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const height = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        maximum = Math.max(maximum, Math.round(width * height));
      }
    }
    return maximum;
  });
  console.log('avatar overlap area:', avatarOverlap);
  if (avatarOverlap > 0) errors.push('半身像之间发生遮挡');
  const identityUi = await page.evaluate(() => ({
    appVersion: window.CasinoAppVersion,
    versionBadge: document.getElementById('versionBadge')?.textContent || '',
    uid: document.getElementById('traceWatermark')?.dataset.uid || '',
    opponentUidCount: document.querySelectorAll(
      '#opponents .player-uid'
    ).length,
    collisionDetected: (() => {
      const first = document.getElementById('traceWatermark');
      return first && window.CasinoIdentity ?
        !window.CasinoIdentity.isUnique(first.dataset.uid, new Set()) :
        false;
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
  console.log('identity ui:', identityUi);
  if (!identityUi.appVersion ||
      identityUi.versionBadge !== 'v' + identityUi.appVersion ||
      !/^PUID-[A-F0-9]{16}$/.test(identityUi.uid) ||
      !identityUi.collisionDetected ||
      identityUi.opponentUidCount !== 0 ||
      !identityUi.ledger.includes(identityUi.uid) ||
      new Set(identityUi.ledger).size !== identityUi.ledger.length) {
    errors.push('五张抽牌版本号或玩家 UID 显示不完整');
  }
  const seatOrder = await page.evaluate(() => {
    const scene = document.getElementById('scene');
    const sceneRect = scene.getBoundingClientRect();
    const cx = sceneRect.left + sceneRect.width / 2;
    const cy = sceneRect.top + sceneRect.height / 2;
    const human = document.querySelector('#humanSeatMarker .seat-chair');
    const opponents = [...document.querySelectorAll('.opp-seat-marker')]
      .sort((a, b) => Number(a.dataset.seat) - Number(b.dataset.seat))
      .map(node => node.querySelector('.seat-chair'))
      .filter(Boolean);
    const angles = [human, ...opponents].filter(Boolean).map(chair => {
      const rect = chair.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      return (Math.atan2(x - cx, cy - y) * 180 / Math.PI + 360) % 360;
    });
    let previous = angles[0];
    let valid = angles.length === 5;
    for (let index = 1; index < angles.length; index++) {
      let angle = angles[index];
      while (angle <= previous) angle += 360;
      if (angle - previous > 180) valid = false;
      previous = angle;
    }
    return { valid, angles };
  });
  console.log('seat order:', seatOrder);
  if (!seatOrder.valid) errors.push('玩家座位未按顺时针围成一圈');
  const avatarTableOverlap = await page.evaluate(() => {
    const felt = document.querySelector('.felt').getBoundingClientRect();
    const overlapArea = (a, b) =>
      Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
      Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return [...document.querySelectorAll('.seat-chair')].reduce((sum, chair) => {
      const rect = chair.getBoundingClientRect();
      const framed = {
        left: rect.left - 8,
        right: rect.right + 8,
        top: rect.top - 8,
        bottom: rect.bottom + 8,
      };
      return sum + overlapArea(framed, felt);
    }, 0);
  });
  if (avatarTableOverlap > 1) {
    errors.push('头像画框仍占用圆桌面积: ' + avatarTableOverlap);
  }
  const chairCount = await page.evaluate(() =>
    document.querySelectorAll('.chair-img').length);
  console.log('chairs:', chairCount);
  if (chairCount !== 0) errors.push('椅子仍然显示: ' + chairCount);
  const initialStack = Number(await page.textContent('#playerChips'));
  const aiStyleCount = await page.locator('.ai-style-badge').count();
  console.log('initial stack:', initialStack, 'ai styles:', aiStyleCount);
  if (initialStack !== 5000) errors.push('初始筹码不是 5000');
  if (aiStyleCount !== 4) errors.push('AI 风格数量不是 4');
  const bankCheck = await page.evaluate(() => ({
    hidden: document.getElementById('bankLayer').hidden,
    display: getComputedStyle(document.getElementById('bankLayer')).display,
    stacks: document.querySelectorAll('.bank-stack').length,
    playerChips: Number(document.getElementById('playerChips').textContent),
  }));
  console.log('bank check:', JSON.stringify(bankCheck));
  if (!bankCheck.hidden || bankCheck.display !== 'none' || bankCheck.stacks !== 0 ||
    bankCheck.playerChips !== 5000) {
    errors.push('玩家剩余筹码实体堆未关闭，或数字筹码未保留');
  }
  const deckCards = await page.evaluate(() => document.querySelectorAll('.deck-card').length);
  console.log('deck cards:', deckCards);
  if (deckCards !== 3) errors.push('桌面牌叠数量不正确: ' + deckCards);
  const backPickerCount = await page.locator('.back-swatch').count();
  if (backPickerCount !== 4) errors.push('牌背颜色选项数量不正确: ' + backPickerCount);
  const backDesignCount = await page.locator('.back-design-button').count();
  if (backDesignCount !== 2) {
    errors.push('牌背款式选项数量不正确: ' + backDesignCount);
  }
  const statusPanel = await page.evaluate(() => ({
    phase: document.getElementById('statusPhase')?.textContent || '',
    steps: document.querySelectorAll('#statusProgress .game-status-step').length,
    meta: document.getElementById('statusMeta')?.textContent || '',
  }));
  console.log('game status panel:', statusPanel);
  if (!statusPanel.phase || statusPanel.steps !== 6 ||
      !statusPanel.meta.includes('筹码')) {
    errors.push('右侧牌局状态栏不完整');
  }
  await page.click('#settingsBtn');
  const settingsOpen = await page.evaluate(() =>
    document.getElementById('settingsPanel').style.display !== 'none');
  if (!settingsOpen) errors.push('设置面板未打开');
  const fullscreenLabel = await page.textContent('#fullscreenBtn');
  if (!fullscreenLabel.includes('全屏') || !fullscreenLabel.includes('F11')) {
    errors.push('设置中缺少 F11 全屏按钮');
  }
  const fpsState = await page.evaluate(() => {
    const select = document.getElementById('frameRateSelect');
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
      stored: Number(localStorage.getItem('night-card-room-frame-rate')),
    };
  });
  if (!fpsState.valid || fpsState.low !== 30 ||
      fpsState.reset !== 60 || fpsState.stored !== 60) {
    errors.push('五张抽牌帧率选择没有生效或保存');
  }
  const handHintsLabel = await page.textContent('#handHintsBtn');
  if (!handHintsLabel.includes('牌型提示')) {
    errors.push('设置中缺少牌型提示开关');
  } else {
    await page.click('#handHintsBtn');
    const hintsOff = await page.evaluate(() => ({
      label: document.getElementById('handHintsBtn').textContent,
      stored: localStorage.getItem('night-card-room-hand-hints'),
      rank: document.getElementById('handRank').textContent,
    }));
    await page.click('#handHintsBtn');
    if (!hintsOff.label.includes('关') || hintsOff.stored !== '0' ||
        hintsOff.rank !== '') {
      errors.push('五张抽牌牌型提示开关无效');
    }
  }
  await page.click('.back-swatch[data-back="burgundy"]');
  const cardBackUi = await page.evaluate(() => ({
    key: window.__cardBackKey,
    color: window.__cardBackColor,
    label: document.getElementById('backColorLabel').textContent,
    selected: document.querySelectorAll('.back-swatch.selected').length,
    rootImage: getComputedStyle(document.documentElement)
      .getPropertyValue('--card-back-image').trim(),
    deckImage: getComputedStyle(document.querySelector('.deck-card'))
      .backgroundImage,
    stored: localStorage.getItem('five-card-draw-card-back-color'),
  }));
  console.log('card back ui:', JSON.stringify(cardBackUi));
  if (cardBackUi.key !== 'burgundy' || cardBackUi.color !== 'oxblood' ||
      cardBackUi.label !== '酒红') {
    errors.push('牌背颜色切换未生效');
  }
  if (cardBackUi.selected !== 1 ||
      !cardBackUi.rootImage.includes('card_back-members-band-oxblood.svg') ||
      !cardBackUi.deckImage.includes('card_back-members-band-oxblood.svg') ||
      cardBackUi.stored !== 'oxblood') {
    errors.push('牌背颜色状态未正确同步');
  }
  await page.click('.back-design-button[data-design="ornate"]');
  const cardBackDesignUi = await page.evaluate(() => ({
    design: window.__cardBackDesign,
    file: window.__cardBackFile,
    label: document.getElementById('backDesignLabel').textContent,
    selected: document.querySelectorAll('.back-design-button.selected').length,
    stored: localStorage.getItem('five-card-draw-card-back-design'),
    rootImage: getComputedStyle(document.documentElement)
      .getPropertyValue('--card-back-image').trim(),
    deckImage: getComputedStyle(document.querySelector('.deck-card')).backgroundImage,
  }));
  console.log('card back design ui:', cardBackDesignUi);
  if (cardBackDesignUi.design !== 'ornate' ||
      cardBackDesignUi.file !== 'card_back-ornate.svg' ||
      cardBackDesignUi.label !== '雕花牌背' ||
      cardBackDesignUi.selected !== 1 ||
      cardBackDesignUi.stored !== 'ornate' ||
      !cardBackDesignUi.rootImage.includes('card_back-ornate.svg') ||
      !cardBackDesignUi.deckImage.includes('card_back-ornate.svg')) {
    errors.push('牌背款式切换或持久化未生效');
  }
  const handAvatarLayout = await page.evaluate(() => {
    const avatar = document.querySelector('.hand-avatar').getBoundingClientRect();
    const slots = [...document.querySelectorAll('#playerHand .slot')]
      .map(s => s.getBoundingClientRect());
    return {
      avatarRight: avatar.right,
      leftmostCard: Math.min(...slots.map(r => r.left)),
    };
  });
  if (handAvatarLayout.avatarRight > handAvatarLayout.leftmostCard + 1) {
    errors.push('玩家头像未位于手牌左侧');
  }
  const rankLayout = await page.evaluate(() => {
    const hand = document.getElementById('playerHand').getBoundingClientRect();
    const rank = document.getElementById('handRank').getBoundingClientRect();
    return { handBottom: hand.bottom, rankTop: rank.top };
  });
  if (rankLayout.rankTop < rankLayout.handBottom - 1) {
    errors.push('牌型显示未位于手牌下方');
  }
  const hintLayout = await page.evaluate(() => {
    const hint = document.getElementById('hint').getBoundingClientRect();
    const scene = document.getElementById('scene').getBoundingClientRect();
    return { hintTop: hint.top, sceneBottom: scene.bottom };
  });
  if (hintLayout.hintTop < hintLayout.sceneBottom - 1) {
    errors.push('提示条未移到牌桌下方');
  }
  const rulesLocation = await page.evaluate(() => ({
    left: !!document.querySelector('.log-panel > details'),
    right: !!document.querySelector('.controls-panel > details'),
  }));
  if (!rulesLocation.left || rulesLocation.right) {
    errors.push('规则说明未移到圆桌左侧');
  }
  const tableCheck = await page.evaluate(() => {
    const felt = document.querySelector('.felt').getBoundingClientRect();
    const drink = document.getElementById('drink');
    const smoke = document.getElementById('smokingSet');
    const transform = getComputedStyle(document.querySelector('.felt')).transform;
    return {
      width: felt.width,
      height: felt.height,
      transform,
      drinkHidden: drink.hidden && getComputedStyle(drink).display === 'none',
      smokeHidden: smoke.hidden && getComputedStyle(smoke).display === 'none',
      glassLoaded: (() => {
        const image = drink.querySelector('.glass-body');
        return !!image && image.complete && image.naturalWidth > 0;
      })(),
      smokeLoaded: ['cigarettePack', 'smokeAshtray', 'cigaretteStick']
        .every(id => {
          const image = document.getElementById(id);
          return !!image && image.complete && image.naturalWidth > 0;
        }),
    };
  });
  console.log('table:', JSON.stringify(tableCheck));
  if (tableCheck.width <= tableCheck.height * 1.35 || tableCheck.transform === 'none') {
    errors.push('桌面不是透视椭圆');
  }
  if (!tableCheck.drinkHidden || !tableCheck.smokeHidden) {
    errors.push('酒杯和香烟没有暂时隐藏');
  }
  if (!tableCheck.glassLoaded || !tableCheck.smokeLoaded) {
    errors.push('酒杯或香烟素材未保留加载');
  }
  const potLayout = await page.evaluate(() => ({
    centerVisible: getComputedStyle(document.getElementById('pot')).display !== 'none',
    sideText: document.getElementById('potSide').textContent,
  }));
  if (potLayout.centerVisible || !potLayout.sideText.includes('底池')) {
    errors.push('底池数据未移到侧面');
  }
  await page.evaluate(() => {
    window.__bubbleTexts = [];
    new MutationObserver((muts) => {
      for (const m of muts) {
        for (const n of m.addedNodes) {
          if (n.nodeType === 1 && n.classList && n.classList.contains('action-bubble')) {
            window.__bubbleTexts.push(n.textContent);
          }
        }
      }
    }).observe(document.getElementById('scene'), { childList: true, subtree: true });
  });
  const initialAutoSort = await page.evaluate(() =>
    document.getElementById('autoSortBtn').textContent);
  console.log('auto sort label:', initialAutoSort);
  if (!initialAutoSort.includes('开')) errors.push('自动理牌默认未开启');
  await page.click('#soundBtn');
  if (!(await page.evaluate(() =>
    document.getElementById('soundBtn').textContent)).includes('关')) {
    errors.push('音效开关关闭失败');
  }
  await page.click('#soundBtn');
  if (!(await page.evaluate(() =>
    document.getElementById('soundBtn').textContent)).includes('开')) {
    errors.push('音效开关开启失败');
  }
  await page.evaluate(() => {
    const slider = document.getElementById('bgmVolume');
    slider.value = '27';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const bgmState = await page.evaluate(() => ({
    volume: window.__bgmVolume,
    label: document.getElementById('bgmVolumeValue').textContent,
    stored: Number(localStorage.getItem('five-card-draw-bgm-volume')),
    enabled: window.__bgmEnabled,
  }));
  console.log('BGM settings:', JSON.stringify(bgmState));
  if (Math.abs(bgmState.volume - .27) > .001 || bgmState.label !== '27%' ||
      Math.abs(bgmState.stored - .27) > .001) {
    errors.push('环境音乐音量设置或记忆失败');
  }
  await page.evaluate(() => {
    const slider = document.getElementById('masterVolume');
    slider.value = '64';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const masterState = await page.evaluate(() => ({
    volume: window.__masterVolume,
    label: document.getElementById('masterVolumeValue').textContent,
    stored: Number(localStorage.getItem('five-card-draw-master-volume')),
  }));
  console.log('master volume:', JSON.stringify(masterState));
  if (Math.abs(masterState.volume - .64) > .001 || masterState.label !== '64%' ||
      Math.abs(masterState.stored - .64) > .001) {
    errors.push('总音量设置或记忆失败');
  }
  await page.click('#bgmToggle');
  const bgmToggled = await page.evaluate(() => window.__bgmEnabled);
  if (bgmToggled === bgmState.enabled) errors.push('环境音乐开关无效');
  await page.click('#bgmToggle');
  await page.click('#settingsBtn');
  for (const f of ['deal1.mp3', 'deal2.mp3', 'deal3.mp3', 'deal4.mp3',
    'bet.mp3', 'raise.mp3', 'shuffle.mp3', 'drink.mp3', 'pour.mp3',
    'lighter.mp3', 'smoke.mp3', 'cough.mp3', 'win-cashier.mp3',
    'casino-ambience.mp3']) {
    if (!fs.existsSync(path.join(__dirname, '../../assets/audio', f))) {
      errors.push('缺少音效文件: ' + f);
    }
  }
  await page.click('#testMenuBtn');
  if (!(await page.evaluate(() =>
    document.getElementById('testPanel').style.display !== 'none'))) {
    errors.push('测试菜单未打开');
  }
  const testMenuLayout = await page.evaluate(() => {
    const panel = document.getElementById('testPanel');
    return {
      insideControls: !!panel.closest('.controls-panel'),
      buttonLabel: document.getElementById('testMenuBtn').textContent,
    };
  });
  console.log('test menu layout:', JSON.stringify(testMenuLayout));
  if (!testMenuLayout.insideControls || !testMenuLayout.buttonLabel.includes('收起')) {
    errors.push('测试菜单未在右侧控制栏内展开');
  }
  const chipsBefore = Number(await page.textContent('#playerChips'));
  await page.click('#testAddChips');
  await page.waitForTimeout(80);
  const chipsAfter = Number(await page.textContent('#playerChips'));
  await page.click('#testSpeed');
  await page.click('#testSpeed');
  const speedLabel = await page.textContent('#testSpeed');
  const opponentBeforeText = await page.textContent(
    '.opp-seat-marker[data-seat="1"] .seat-name');
  const opponentBefore = Number(opponentBeforeText.match(/·\s*(\d+)/)?.[1] || 0);
  await page.selectOption('#testOppSeat', '1');
  await page.click('#testAddOppChips');
  await page.waitForTimeout(80);
  const opponentAfterText = await page.textContent(
    '.opp-seat-marker[data-seat="1"] .seat-name');
  const opponentAfter = Number(opponentAfterText.match(/·\s*(\d+)/)?.[1] || 0);
  console.log('test menu:', chipsBefore, '->', chipsAfter, speedLabel);
  console.log('opponent chips:', opponentBefore, '->', opponentAfter);
  if (chipsAfter !== chipsBefore + 500) errors.push('测试加钱失败');
  if (opponentAfter !== opponentBefore + 500) errors.push('测试对手加钱失败');
  if (!speedLabel.includes('×4')) errors.push('测试加速未生效');
  if (!(await page.textContent('#testStatus')).includes('阶段')) {
    errors.push('测试状态未显示');
  }
  const auditionButtons = await page.evaluate(() =>
    [...document.querySelectorAll('#testPanel button')]
      .filter(button => button.textContent.includes('试听')).length);
  console.log('test audition buttons:', auditionButtons);
  if (auditionButtons !== 0) errors.push('测试菜单仍保留音效试听按钮');
  // 用测试菜单重开，把筹码恢复到初始值，避免测试对局过长
  await page.click('#testReset');
  await page.waitForTimeout(120);
  await clickButton(page, '发牌');
  const emptySlotCheck = await page.evaluate(() => {
    const slots = [...document.querySelectorAll('.slot.empty')];
    const shaded = slots.filter((s) => {
      const bg = getComputedStyle(s).backgroundColor;
      return bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent';
    });
    return { count: slots.length, shaded: shaded.length };
  });
  console.log('empty slot check:', JSON.stringify(emptySlotCheck));
  if (emptySlotCheck.count === 0 || emptySlotCheck.shaded > 0) {
    errors.push('未落位的牌位仍有阴影背景');
  }

  const dealerUi = await page.evaluate(() => {
    const buck = document.getElementById('dealerBuck');
    const buckRect = buck?.getBoundingClientRect();
    const feltRect = document.querySelector('.felt')?.getBoundingClientRect();
    const buckDx = buckRect && feltRect
      ? buckRect.left + buckRect.width / 2 - (feltRect.left + feltRect.width / 2)
      : Infinity;
    const buckDy = buckRect && feltRect
      ? buckRect.top + buckRect.height / 2 - (feltRect.top + feltRect.height / 2)
      : Infinity;
    const buckInFelt = !!buckRect && !!feltRect &&
      (buckDx * buckDx) / Math.pow(feltRect.width / 2, 2) +
      (buckDy * buckDy) / Math.pow(feltRect.height / 2, 2) <= 1;
    return {
      fixedDealer: document.querySelectorAll('.dealer').length,
      badgeCount: document.querySelectorAll('.dealer-badge').length,
      buckExists: !!buck,
      buckMark: buck?.textContent.trim() || '',
      buckImages: buck?.querySelectorAll('img').length || 0,
      buckWidth: buckRect ? Math.round(buckRect.width) : 0,
      buckHeight: buckRect ? Math.round(buckRect.height) : 0,
      buckRadius: buck ? parseFloat(getComputedStyle(buck).borderRadius) : 0,
      buckSeat: window.__buckSeat,
      buckMoves: window.__buckMoves || 0,
      buckInFelt,
      removedPropsGone: ['ashtray', 'decanter', 'pocketWatch']
        .every(id => !document.getElementById(id)),
      smokeLoaded: ['cigarettePack', 'smokeAshtray', 'cigaretteStick']
        .every(id => {
          const img = document.getElementById(id);
          return img && img.complete && img.naturalWidth > 0;
        }),
      glassLoaded: (() => {
        const glass = document.querySelector('#drink .glass-body');
        return glass && glass.complete && glass.naturalWidth > 0;
      })(),
    };
  });
  console.log('dealer ui:', JSON.stringify(dealerUi));
  if (dealerUi.fixedDealer !== 0) errors.push('固定荷官未移除');
  if (dealerUi.badgeCount !== 0) errors.push('旧庄家文字徽章仍存在');
  if (!dealerUi.buckExists || dealerUi.buckMark !== 'D' ||
      dealerUi.buckImages !== 0 ||
      Math.abs(dealerUi.buckWidth - dealerUi.buckHeight) > 1 ||
      dealerUi.buckRadius < dealerUi.buckWidth / 2) {
    errors.push('五张抽牌庄位没有使用圆形 D 标识');
  }
  if (dealerUi.buckSeat < 0 || dealerUi.buckMoves < 1) errors.push('庄位标记未绑定座位');
  if (!dealerUi.buckInFelt) errors.push('庄位标记跑到台呢或木边之外');
  if (!dealerUi.removedPropsGone) errors.push('酒瓶、雪茄盒或怀表仍然显示');
  if (!dealerUi.smokeLoaded) errors.push('香烟、烟盒或烟灰缸素材未加载');
  if (!dealerUi.glassLoaded) errors.push('威士忌平底杯素材未加载');

  // 等发牌结束进入看牌阶段，并模拟一次滑动（应只展开一张）
  for (let w = 0; w < 80; w++) {
    const dealt = await page.evaluate(() =>
      document.querySelectorAll('#playerHand .slot img').length === 5 &&
      !document.querySelector('#buttons .waiting'));
    if (dealt) break;
    await page.waitForTimeout(100);
  }
  if (await page.locator('#buttons button', { hasText: '全部展开' }).count()) {
    errors.push('全部展开按钮仍然存在');
  }
  const dealSoundPlays = await page.evaluate(() => window.__dealSoundPlays || 0);
  console.log('deal sound plays:', dealSoundPlays);
  if (dealSoundPlays < 5) errors.push('发牌音效未触发');
  const deckPickups = await page.evaluate(() => window.__deckPickups || 0);
  console.log('deck pickups:', deckPickups);
  if (deckPickups < 1) errors.push('庄家未执行拿起牌叠动作');
  const deckHeldDeals = await page.evaluate(() => window.__deckHeldDeals || 0);
  console.log('deck held while dealing:', deckHeldDeals);
  if (deckHeldDeals < 1) errors.push('庄家未持牌叠发牌');
  const flightDurations = await page.evaluate(() => window.__flightDurations || []);
  const uniqueFlights = new Set(flightDurations).size;
  console.log('flight durations:', flightDurations.length, 'unique', uniqueFlights,
    flightDurations.slice(0, 8));
  if (flightDurations.length < 10 || uniqueFlights < 2) {
    errors.push('发牌飞行时长缺少随机/距离变化');
  }
  const spinProfiles = await page.evaluate(() => window.__dealSpinProfiles || []);
  const spinValues = new Set(spinProfiles.map(profile => profile.spin));
  console.log('deal spin profiles:', spinProfiles.length, 'variants:', spinValues.size,
    spinProfiles.slice(0, 6));
  if (spinProfiles.length < 10 || spinValues.size < 2 ||
      !spinProfiles.some(profile => profile.arc > 0) ||
      !spinProfiles.some(profile => profile.arc < 0)) {
    errors.push('发牌旋转缺少随机方向、圈数或弧线变化');
  }
  const inertiaSets = await page.evaluate(() => window.__dealInertiaSets || 0);
  const inertiaSamples = await page.evaluate(() => window.__dealInertiaSamples || []);
  const inertiaRotations = new Set(inertiaSamples.map(s => s.rot));
  console.log('landing inertia:', inertiaSets, 'rotation variants:', inertiaRotations.size,
    inertiaSamples.slice(0, 6));
  if (inertiaSets < 5 || inertiaRotations.size < 2 ||
      !inertiaSamples.every(sample =>
        sample.duration > 0 && sample.origin === 'center' &&
        sample.mode === 'single-direction-settle' &&
        sample.amplitude > 0 &&
        Math.abs(Math.abs(sample.rot) - sample.amplitude) < .02 &&
        Math.abs(sample.x - sample.rot * .82) < .02 &&
        Math.abs(sample.y - sample.amplitude * .27) < .02)) {
    errors.push('牌落地后未触发惯性旋转与位移');
  }
  const handBox = await page.locator('#playerHand').boundingBox();
  let pileSeen = false;
  if (handBox) {
    const pileTransforms = await page.evaluate(() =>
      [...document.querySelectorAll('#playerHand .slot')]
        .map(s => getComputedStyle(s).transform));
    pileSeen = new Set(pileTransforms).size >= 3;
  }
  const initialDiscardCount = await page.evaluate(() =>
    document.querySelectorAll('#discardPile .discarded-card').length);
  if (initialDiscardCount !== 0) errors.push('新一手开始时弃牌堆没有清空');
  const pileOrder = await page.evaluate(() => {
    const groups = {};
    document.querySelectorAll('#playerHand .slot, #opponents .slot').forEach(slot => {
      const seat = slot.dataset.seat;
      const card = Number(slot.dataset.card);
      if (seat == null || !Number.isInteger(card)) return;
      groups[seat] = groups[seat] || [];
      groups[seat].push({ card, z: Number(getComputedStyle(slot).zIndex) || 0 });
    });
    return Object.fromEntries(Object.entries(groups).map(([seat, cards]) => {
      cards.sort((a, b) => a.card - b.card);
      return [seat, cards.map(item => item.z)];
    }));
  });
  console.log('pile z-order:', JSON.stringify(pileOrder));
  if (Object.keys(pileOrder).length !== 5 ||
      Object.values(pileOrder).some(order =>
        order.length !== 5 || order.some((z, index) => index > 0 && z <= order[index - 1]))) {
    errors.push('发牌牌堆层级没有按落牌顺序递增');
  }
  const handState = () => page.evaluate(() => {
    const slots = [...document.querySelectorAll('#playerHand .slot')];
    const imgs = slots.map(s => s.querySelector('img'));
    const angles = slots.map((s) => {
      const t = getComputedStyle(s).transform;
      if (!t || t === 'none') return 0;
      const m = t.match(/matrix\(([^)]+)\)/);
      if (!m) return 0;
      const p = m[1].split(',').map(Number);
      return Math.round(Math.atan2(p[1], p[0]) * 180 / Math.PI);
    });
    const xs = slots.map(s => s.getBoundingClientRect().x);
    return {
      faces: imgs.filter(i => i && !i.src.includes('card_back')).length,
      angles,
      span: Math.round(Math.max(...xs) - Math.min(...xs)),
      expanded: angles.some(a => Math.abs(a) > 0.5),
      origin: slots[0] ? getComputedStyle(slots[0]).transformOrigin : '',
    };
  });
  if (handBox) {
    const cx = handBox.x + handBox.width / 2;
    const cy = handBox.y + handBox.height / 2;
    // 单击：五张牌全部翻正，但仍叠在一起
    await page.mouse.click(cx, cy);
    await page.waitForTimeout(450);
    const afterClick = await handState();
    console.log('after click:', JSON.stringify(afterClick));
    if (afterClick.faces !== 5) errors.push('点击后应全部翻正: ' + afterClick.faces);
    if (afterClick.expanded) errors.push('点击后不应展开');
    if (!afterClick.origin.startsWith('0px')) {
      errors.push('扇形圆心不是左下角: ' + afterClick.origin);
    }
    const opponentTableHands = await page.evaluate(() => ({
      avatarStacks: document.querySelectorAll('.opp-seat-marker .seat-cards').length,
      panels: [...document.querySelectorAll('#opponents .opp.cards-only')]
        .map(panel => ({
          cards: panel.querySelectorAll('.slot').length,
          backs: [...panel.querySelectorAll('img')]
            .filter(img => img.getAttribute('src').includes('card_back')).length,
        })),
    }));
    console.log('opponent table hands:', opponentTableHands);
    if (opponentTableHands.avatarStacks !== 0 ||
        opponentTableHands.panels.length < 4 ||
        opponentTableHands.panels.some(panel =>
          panel.cards !== 5 || panel.backs !== 5)) {
      errors.push('其他玩家手牌没有统一放在桌面上');
    }
    // 再点一次不应继续展开
    await page.mouse.click(cx, cy);
    await page.waitForTimeout(300);
    const afterClick2 = await handState();
    console.log('after second click:', JSON.stringify(afterClick2));
    if (afterClick2.faces !== 5 || afterClick2.expanded) {
      errors.push('再次点击不应展开手牌');
    }
    // 滑动：开扇第一步（1/5）
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 90, cy, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    const afterSwipe = await handState();
    console.log('after swipe:', JSON.stringify(afterSwipe));
    if (afterSwipe.faces !== 5) errors.push('滑动后手牌应全部翻正');
    if (!afterSwipe.expanded) errors.push('滑动未展开下一张');
    if (afterSwipe.angles[2] !== 0) errors.push('开扇过程中中间牌应保持垂直');
    const movedCards = afterSwipe.angles.filter(angle => Math.abs(angle) > .5).length;
    const spreadCount = await page.evaluate(() => window.__spreadCount || 0);
    if (movedCards !== 1 || spreadCount !== 1) {
      errors.push('一次滑动不应同时展开多张牌: ' +
        afterSwipe.angles.join(',') + ' / ' + spreadCount);
    }

    // 不使用按钮，继续滑动完成剩余四步开扇
    for (let step = 1; step < 5; step++) {
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      await page.mouse.move(cx + 90, cy, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(220);
    }
    // 满扇后再滑一次，形成圆弧
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 90, cy, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    const arcInfo = await page.evaluate(() => {
      const slots = [...document.querySelectorAll('#playerHand .slot')];
      return {
        origins: slots.map(s => getComputedStyle(s).transformOrigin),
        ys: slots.map(s => Math.round(s.getBoundingClientRect().y)),
        angles: slots.map((s) => {
          const t = getComputedStyle(s).transform;
          const m = t.match(/matrix\(([^)]+)\)/);
          if (!m) return 0;
          const p = m[1].split(',').map(Number);
          return Math.round(Math.atan2(p[1], p[0]) * 180 / Math.PI);
        }),
      };
    });
    console.log('arc:', JSON.stringify(arcInfo));
    const swipeHintAfterArc = await page.textContent('#swipeHint');
    if (swipeHintAfterArc.includes('完美圆弧')) {
      errors.push('开扇完成后仍显示完美圆弧文字');
    }
    if (!arcInfo.origins.every(o => o.startsWith('52px'))) {
      errors.push('圆弧模式未使用卡片中心旋转');
    }
    if (Math.max(...arcInfo.ys) - Math.min(...arcInfo.ys) < 5) {
      errors.push('圆弧未形成纵向弧度');
    }
    if (Math.abs(arcInfo.angles[2]) > 1) errors.push('圆弧中间牌不垂直');

    // 切换自动理牌后圆弧不应失效（按钮现在收在设置面板里）
    await page.click('#settingsBtn');
    await page.click('#autoSortBtn');
    await page.waitForTimeout(300);
    const arcAfterSort = await page.evaluate(() => {
      const slots = [...document.querySelectorAll('#playerHand .slot')];
      return {
        origins: slots.map(s => getComputedStyle(s).transformOrigin),
        angles: slots.map((s) => {
          const t = getComputedStyle(s).transform;
          const m = t.match(/matrix\(([^)]+)\)/);
          if (!m) return 0;
          const p = m[1].split(',').map(Number);
          return Math.round(Math.atan2(p[1], p[0]) * 180 / Math.PI);
        }),
      };
    });
    console.log('arc after auto-sort:', JSON.stringify(arcAfterSort));
    if (!arcAfterSort.origins.every(o => o.startsWith('52px')) ||
        arcAfterSort.angles.join(',') !== '-16,-8,0,8,16') {
      errors.push('切换自动理牌后圆弧失效');
    }
    await page.click('#settingsBtn');
    const previousDealer = await page.evaluate(() => {
      const oldDealer = window.__game.dealer;
      window.__game.dealer = 0;
      window.__game.changed();
      return oldDealer;
    });
    await page.waitForTimeout(650);
    const handOcclusion = await page.evaluate(() => {
      const rect = (element) => element.getBoundingClientRect();
      const overlapArea = (a, b) =>
        Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
        Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const cards = [...document.querySelectorAll('#playerHand .slot img')]
        .map(img => rect(img.closest('.slot')));
      const props = {
        glass: rect(document.getElementById('drink')),
        smoke: rect(document.getElementById('smokingSet')),
        buck: rect(document.getElementById('dealerBuck')),
        bank: (() => {
          const bank = document.querySelector('.bank-stack[data-seat="0"]');
          return bank ? rect(bank) : null;
        })(),
      };
      return Object.fromEntries(Object.entries(props).map(([name, propRect]) => [
        name,
        propRect
          ? Math.round(Math.max(0, ...cards.map(cardRect => overlapArea(cardRect, propRect))))
          : 0,
      ]));
    });
    console.log('hand occlusion:', JSON.stringify(handOcclusion));
    if (Object.values(handOcclusion).some(area => area > 0)) {
      errors.push('酒杯、烟盒、庄家标记或玩家筹码遮挡了手牌');
    }
    await page.evaluate((dealer) => {
      window.__game.dealer = dealer;
      window.__game.changed();
    }, previousDealer);
    await page.waitForTimeout(550);

    // 圆弧形成后再滑一次，保持圆弧不变
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 90, cy, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    const arcAgain = await page.evaluate(() =>
      [...document.querySelectorAll('#playerHand .slot')].map((s) => {
        const t = getComputedStyle(s).transform;
        const m = t.match(/matrix\(([^)]+)\)/);
        if (!m) return 0;
        const p = m[1].split(',').map(Number);
        return Math.round(Math.atan2(p[1], p[0]) * 180 / Math.PI);
      }));
    if (arcAgain.join(',') !== arcInfo.angles.join(',')) {
      errors.push('再次滑动后圆弧应保持不变');
    }

    // 开始下注后继续保持圆弧
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('#buttons button')]
        .find(x => x.textContent.includes('开始下注'));
      if (b) b.click();
    });
    await page.waitForTimeout(400);
    const arcAfterBet = await page.evaluate(() => ({
      origins: [...document.querySelectorAll('#playerHand .slot')]
        .map(s => getComputedStyle(s).transformOrigin),
      angles: [...document.querySelectorAll('#playerHand .slot')].map((s) => {
        const t = getComputedStyle(s).transform;
        const m = t.match(/matrix\(([^)]+)\)/);
        if (!m) return 0;
        const p = m[1].split(',').map(Number);
        return Math.round(Math.atan2(p[1], p[0]) * 180 / Math.PI);
      }),
    }));
    if (!arcAfterBet.origins.every(o => o.startsWith('52px'))) {
      errors.push('开始下注后圆弧未保持');
    }
    if (arcAfterBet.angles.join(',') !== '-16,-8,0,8,16') {
      errors.push('下注阶段手牌角度不是圆弧: ' + arcAfterBet.angles.join(','));
    }
  }

  let replaceSeen = false;
  let drawArcSeen = false;
  let replacementFlipSeen = false;
  let fullExchangeSeen = false;
  let fullExchangeViewSeen = false;
  for (let step = 0; step < 900; step++) {
    const newBacks = page.locator('#playerHand .slot.clickable img[src*="card_back"]');
    if (await newBacks.count() > 0) {
      replacementFlipSeen = true;
      await newBacks.last().click();
      await page.waitForTimeout(120);
      if ((await page.evaluate(() => window.__fullExchangeReveals || 0)) > 0) {
        fullExchangeViewSeen = true;
      }
      continue;
    }
    const peekHint = await page.locator('#swipeHint').textContent();
    if (peekHint && peekHint.includes('点击翻开')) {
      const box = await page.locator('#playerHand').boundingBox();
      if (box) {
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForTimeout(80);
        continue;
      }
    }
    const handDragBox = await page.evaluate(() =>
      document.getElementById('playerHand').classList.contains('draggable'));
    if (handDragBox) {
      const box = await page.locator('#playerHand').boundingBox();
      if (box) {
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        await page.mouse.move(cx, cy);
        await page.mouse.down();
        await page.mouse.move(cx + 90, cy, { steps: 6 });
        await page.mouse.up();
        await page.waitForTimeout(90);
        continue;
      }
    }
    const buttons = await visibleButtons(page);
    if (buttons.some(b => b.includes('重新组局'))) break;
    if (buttons.some(b => b.includes('下一手'))) {
      await clickButton(page, '下一手');
    } else if (buttons.some(b => b.includes('发牌'))) {
      await clickButton(page, '发牌');
    } else if (buttons.some(b => b.includes('翻开全部新牌'))) {
      fullExchangeViewSeen = true;
      await clickButton(page, '翻开全部新牌');
    } else if (buttons.some(b => b.includes('摆成圆弧'))) {
      await clickButton(page, '摆成圆弧');
    } else if (buttons.some(b => b.includes('开始下注'))) {
      await clickButton(page, '开始下注');
    } else if (buttons.some(b => b.includes('Check'))) {
      await clickButton(page, 'Check');
    } else if (buttons.some(b => b.includes('跟注'))) {
      await clickButton(page, '跟注');
    } else if (buttons.some(b => b.includes('换牌'))) {
      if (!fullExchangeSeen) {
        if (!drawArcSeen) {
          const clickable = await page.locator('.slot.clickable').count();
          if (clickable > 0) {
            await page.locator('.slot.clickable').last().click();
            await page.waitForTimeout(40);
            const drawCheck = await page.evaluate(() => {
              const slots = [...document.querySelectorAll('#playerHand .slot')];
              const sel = document.querySelector('#playerHand .slot.selected');
              const unsel = slots.filter(s => !s.classList.contains('selected'));
              const sr = sel ? sel.getBoundingClientRect() : null;
              const lift = sr && unsel.length
                ? Math.max(...unsel.map(s => s.getBoundingClientRect().y)) - sr.y : 0;
              return {
                lift: Math.round(lift),
                selectedZ: sel ? Number(getComputedStyle(sel).zIndex) || 0 : -1,
                maxUnselectedZ: unsel.length
                  ? Math.max(...unsel.map(s => Number(getComputedStyle(s).zIndex) || 0)) : 0,
                origin: slots[0] ? getComputedStyle(slots[0]).transformOrigin : '',
              };
            });
            if (drawCheck.lift >= 20 && drawCheck.selectedZ < drawCheck.maxUnselectedZ &&
                drawCheck.origin.startsWith('52px')) {
              drawArcSeen = true;
            }
          }
        }
        await clickButton(page, '全换');
        await page.waitForTimeout(80);
        const fullExchangeState = await page.evaluate(() => ({
          phase: window.__game.phase,
          draws: Number(window.__game.handDraws[0] || 0),
          replacing: document.getElementById('scene').classList.contains('replacing'),
          selected: document.querySelectorAll('#playerHand .slot.selected').length,
        }));
        console.log('full exchange direct submit:', fullExchangeState);
        if (fullExchangeState.draws === 5 && fullExchangeState.phase !== 'draw') {
          fullExchangeSeen = true;
          replaceSeen = replaceSeen || fullExchangeState.replacing;
        } else {
          errors.push('点击全换后仍需再次点击换牌');
        }
        for (let w = 0; w < 40; w++) {
          if (!(await page.evaluate(() =>
            document.getElementById('scene').classList.contains('replacing')))) break;
          await page.waitForTimeout(50);
        }
      } else {
        const clickable = await page.locator('.slot.clickable').count();
        if (clickable > 0) {
          await page.locator('.slot.clickable').last().click();
          await page.waitForTimeout(40);
          const drawCheck = await page.evaluate(() => {
            const slots = [...document.querySelectorAll('#playerHand .slot')];
            const sel = document.querySelector('#playerHand .slot.selected');
            const unsel = slots.filter(s => !s.classList.contains('selected'));
            const sr = sel ? sel.getBoundingClientRect() : null;
            const lift = sr && unsel.length
              ? Math.max(...unsel.map(s => s.getBoundingClientRect().y)) - sr.y : 0;
            return {
              lift: Math.round(lift),
              selectedZ: sel ? Number(getComputedStyle(sel).zIndex) || 0 : -1,
              maxUnselectedZ: unsel.length
                ? Math.max(...unsel.map(s => Number(getComputedStyle(s).zIndex) || 0)) : 0,
              origin: slots[0] ? getComputedStyle(slots[0]).transformOrigin : '',
            };
          });
          if (drawCheck.lift >= 20 && drawCheck.selectedZ < drawCheck.maxUnselectedZ &&
              drawCheck.origin.startsWith('52px')) {
            drawArcSeen = true;
          }
        }
        await clickButton(page, '换牌');
        if (await page.evaluate(() =>
          document.getElementById('scene').classList.contains('replacing'))) {
          replaceSeen = true;
        }
        for (let w = 0; w < 40; w++) {
          if (!(await page.evaluate(() =>
            document.getElementById('scene').classList.contains('replacing')))) break;
          await page.waitForTimeout(50);
        }
      }
    } else if (buttons.some(b => b.includes('不换'))) {
      await clickButton(page, '不换');
    } else if (buttons.some(b => b.includes('弃牌'))) {
      await clickButton(page, '弃牌');
    }
    await page.waitForTimeout(60);
  }

  const imgStats = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('img')];
    return {
      total: imgs.length,
      broken: imgs.filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src),
    };
  });
  console.log('images:', imgStats.total, 'broken:', imgStats.broken.length,
    imgStats.broken.slice(0, 3).join(' '));

  const endState = await page.evaluate(() => ({
    chips: document.getElementById('playerChips').textContent,
    pot: document.getElementById('pot').textContent,
    hint: document.getElementById('hint').textContent,
    handRank: document.getElementById('handRank').textContent,
    oppCount: document.querySelectorAll('.opp').length,
    autoSort: document.getElementById('autoSortBtn').textContent,
    buttons: [...document.querySelectorAll('#buttons button')].map(b => b.textContent),
    logLast: [...document.querySelectorAll('#log div')].slice(-4).map(d => d.textContent),
  }));
  console.log('end state:', JSON.stringify(endState, null, 1));

  const bubbleTexts = await page.evaluate(() => window.__bubbleTexts || []);
  console.log('action bubbles:', bubbleTexts.length, bubbleTexts.slice(0, 6).join(' / '));
  if (!bubbleTexts.length) errors.push('未捕获到 AI 行动气泡');
  const voiceState = await page.evaluate(() => ({
    profiles: window.__seatVoiceProfiles || [],
    lastCue: window.__lastVoiceCue || null,
  }));
  console.log('voice routing:', voiceState);
  const knownVoiceProfiles = [
    'andrew', 'brian', 'christopher', 'guy', 'ryan',
  ];
  if (voiceState.profiles.length !== 5 ||
      new Set(voiceState.profiles).size !== 5 ||
      voiceState.profiles.some(profile => !knownVoiceProfiles.includes(profile))) {
    errors.push('五张抽牌未把五套不同声线分配给所有座位');
  }
  if (!voiceState.lastCue || !voiceState.lastCue.profile ||
      !String(voiceState.lastCue.assetName).startsWith(voiceState.lastCue.action) ||
      voiceState.lastCue.variant < 1) {
    errors.push('五张抽牌行动语音没有使用座位声线');
  }
  const aiDelaySamples = await page.evaluate(() => window.__aiDelaySamples || []);
  const aiDelayVariants = new Set(aiDelaySamples.map(sample => sample.baseDelay));
  console.log('AI thinking delays:', aiDelaySamples.length,
    'variants:', aiDelayVariants.size, aiDelaySamples.slice(0, 6));
  if (aiDelaySamples.length < 3 || aiDelayVariants.size < 2 ||
      aiDelaySamples.some(sample => sample.delay <= 0)) {
    errors.push('AI 思考延迟未触发随机变化');
  }
  console.log('replacement animation seen:', replaceSeen);
  if (!replaceSeen) errors.push('未检测到换牌补牌动画');
  const discardAnimations = await page.evaluate(() => window.__discardAnimationSeen || 0);
  console.log('discard pile animations:', discardAnimations);
  if (discardAnimations < 1) errors.push('换牌时没有把弃牌送入弃牌堆');
  console.log('messy pile seen:', pileSeen);
  if (!pileSeen) errors.push('发牌时未形成杂乱牌堆');
  console.log('draw arc selection seen:', drawArcSeen);
  if (!drawArcSeen) errors.push('换牌阶段未保持圆弧或选中牌未正确上浮');
  console.log('replacement flip seen:', replacementFlipSeen);
  console.log('full exchange seen:', fullExchangeSeen);
  if (!fullExchangeSeen) errors.push('全换按钮未直接提交五张换牌');
  const fullExchangeViews = await page.evaluate(() => window.__fullExchangeViews || 0);
  const fullExchangeReveals = await page.evaluate(() =>
    window.__fullExchangeReveals || 0);
  const fullExchangeArcViews = await page.evaluate(() =>
    window.__fullExchangeArcViews || 0);
  console.log('full exchange view seen:', fullExchangeViewSeen, fullExchangeViews,
    'reveals:', fullExchangeReveals, 'arcs:', fullExchangeArcViews);
  if (fullExchangeReveals > 0) {
    fullExchangeViewSeen = true;
    replacementFlipSeen = true;
  }
  if (!replacementFlipSeen) {
    errors.push('换牌新牌未保持背面或无法点击翻面');
  }
  if (!fullExchangeViewSeen || fullExchangeViews < 1 ||
      fullExchangeReveals < 1 || fullExchangeArcViews < 1) {
    errors.push('全换后未进入开扇/圆弧看牌流程');
  }
  const showdownReveals = await page.evaluate(() => window.__showdownReveals || 0);
  const showdownExpected = await page.evaluate(() =>
    window.__showdownExpectedReveals || 0);
  console.log('showdown card reveals:', showdownReveals);
  if (showdownExpected < 1 || showdownReveals < showdownExpected) {
    errors.push('摊牌没有按实际参与人数逐个翻开');
  }
  const handAnnouncements = await page.evaluate(() =>
    window.__handAnnouncements || 0);
  console.log('hand announcements:', handAnnouncements);
  if (handAnnouncements < 1) errors.push('摊牌未播报牌型');
  const dealerHandAnnouncement = await page.evaluate(() => ({
    announcement: window.__dealerHandAnnouncement || null,
    sequence: window.__dealerVoiceSequence || [],
  }));
  console.log('dealer hand announcement:', dealerHandAnnouncement);
  if (!dealerHandAnnouncement.announcement ||
      !dealerHandAnnouncement.announcement.key ||
      !dealerHandAnnouncement.announcement.name ||
      dealerHandAnnouncement.announcement.playerNumber < 1 ||
      !dealerHandAnnouncement.sequence.some(src =>
        src.endsWith('dealer/winner.mp3')) ||
      !dealerHandAnnouncement.sequence.some(src =>
        src.includes('dealer-detail/winner-player-')) ||
      !dealerHandAnnouncement.sequence.some(src =>
        src.includes('dealer-detail/') && !src.includes('winner-'))) {
    errors.push('五张抽牌女荷官没有完整播报 Winner、玩家编号和牌型');
  }
  const showdownHandsOnTable = await page.evaluate(() =>
    window.__showdownHandsOnTable || 0);
  console.log('showdown hands on table:', showdownHandsOnTable);
  if (showdownHandsOnTable < 1) errors.push('摊牌手牌未展开到桌面');
  const showdownCardWidths = await page.evaluate(() => window.__showdownCardWidths || []);
  const largestShowdownCard = showdownCardWidths.length
    ? Math.max(...showdownCardWidths) : 0;
  console.log('largest showdown card width:', largestShowdownCard);
  if (largestShowdownCard < 82) errors.push('摊牌手牌尺寸太小');
  const showdownBatches = await page.evaluate(() => window.__showdownBatches || []);
  if (!showdownBatches.length || showdownBatches.some(b => b.cards !== 5)) {
    errors.push('摊牌未按整手一次性亮牌');
  }
  const exchangeSoundPlays = await page.evaluate(() => window.__exchangeSoundPlays || 0);
  console.log('exchange sound plays:', exchangeSoundPlays);
  if (exchangeSoundPlays < 1) errors.push('换牌点选音效未触发');
  const shufflePlays = await page.evaluate(() => window.__shuffleSoundPlays || 0);
  console.log('shuffle sound plays:', shufflePlays);
  if (shufflePlays < 1) errors.push('每局结束后未播放洗牌音效');
  const buckMoves = await page.evaluate(() => window.__buckMoves || 0);
  console.log('dealer buck moves:', buckMoves);
  if (buckMoves < 2) errors.push('庄家 Buck 未随下一手庄位移动');

  const shot = path.join(__dirname, 'screenshot.png');
  await page.screenshot({ path: shot });
  console.log('screenshot:', shot);

  await page.evaluate(() => { window.__SMOKE_PAUSE_AI__ = true; });
  const prepareBetState = async (currentBet, chips) => page.evaluate(({ currentBet, chips }) => {
    const g = window.__game;
    g.phase = 'betting';
    g.bettingRound = 1;
    g.currentBet = currentBet;
    g.raises = 0;
    g.actingSeat = 0;
    g.seats[0].chips = chips;
    g.seats[0].invested = 0;
    g.seats[0].allIn = false;
    g.seats[0].folded = false;
    g.changed();
  }, { currentBet, chips });

  await prepareBetState(0, 1000);
  const allInButtonCount = await page.locator('#buttons button')
    .filter({ hasText: 'All-in' }).count();
  if (allInButtonCount !== 0) errors.push('五张抽牌仍显示 All-in 按钮');
  const betButton = page.locator('#buttons .bet-drag-button').first();
  const shortBetLabel = await betButton.textContent();
  await betButton.click();
  const shortBetState = await page.evaluate(() => ({
    currentBet: window.__game.currentBet,
    chips: window.__game.seats[0].chips,
  }));
  console.log('short bet:', shortBetLabel, shortBetState);
  if (!shortBetLabel.includes('下注 20') || shortBetState.currentBet !== 20 ||
      shortBetState.chips !== 980) {
    errors.push('短按下注按钮没有直接下注默认数量');
  }

  await prepareBetState(0, 1000);
  let dragBox = await page.locator('#buttons .bet-drag-button').first().boundingBox();
  if (!dragBox) {
    errors.push('长按下注按钮不可用');
  } else {
    const x = dragBox.x + dragBox.width / 2;
    const y = dragBox.y + dragBox.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(60);
    await page.mouse.move(x, y - 45, { steps: 5 });
    const dragPreview = await page.locator('#buttons .bet-drag-button').textContent();
    const dragGauge = await page.evaluate(() =>
      document.querySelector('#buttons .bet-sizing.dragging')
        ?.style.getPropertyValue('--bet-progress') || '');
    await page.mouse.up();
    await page.waitForTimeout(50);
    const cancelVisible = await page.locator('#buttons .bet-cancel').isVisible();
    await betButton.click();
    await page.waitForTimeout(50);
    const draggedBet = await page.evaluate(() => ({
      currentBet: window.__game.currentBet,
      chips: window.__game.seats[0].chips,
    }));
    console.log('drag bet:', dragPreview, draggedBet, 'gauge:', dragGauge);
    if (!dragPreview.includes('松手') || draggedBet.currentBet <= 20 ||
        draggedBet.currentBet % 10 !== 0 ||
        draggedBet.chips !== 1000 - draggedBet.currentBet ||
        !dragGauge || !cancelVisible) {
      errors.push('长按拖动下注金额失败');
    }
  }

  await prepareBetState(0, 1000);
  dragBox = await page.locator('#buttons .bet-drag-button').first().boundingBox();
  if (dragBox) {
    const x = dragBox.x + dragBox.width / 2;
    const y = dragBox.y + dragBox.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(60);
    await page.mouse.move(x, y - 280, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(40);
    if (!await page.locator('#buttons .bet-cancel').isVisible()) {
      errors.push('长按下注后没有显示取消按钮');
    }
    await page.locator('#buttons .bet-cancel').click();
    const cancelledBet = await page.evaluate(() => window.__game.currentBet);
    if (cancelledBet !== 0) errors.push('取消下注后仍提交了金额');

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(60);
    await page.mouse.move(x, y - 280, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(40);
    await page.locator('#buttons .bet-drag-button').first().click();
    await page.waitForTimeout(50);
    const draggedAllIn = await page.evaluate(() => ({
      currentBet: window.__game.currentBet,
      chips: window.__game.seats[0].chips,
      allIn: window.__game.seats[0].allIn,
    }));
    console.log('drag-to-all-in:', draggedAllIn);
    if (!draggedAllIn.allIn || draggedAllIn.chips !== 0 ||
        draggedAllIn.currentBet !== 1000) {
      errors.push('五张抽牌加注拖到顶没有触发全下');
    }
  }

  await prepareBetState(80, 920);
  const raiseButton = page.locator('#buttons .bet-drag-button').first();
  const shortRaiseLabel = await raiseButton.textContent();
  await raiseButton.click();
  const shortRaiseState = await page.evaluate(() => window.__game.currentBet);
  console.log('short raise:', shortRaiseLabel, shortRaiseState);
  if (!shortRaiseLabel.includes('加注到 100') || shortRaiseState !== 100) {
    errors.push('短按加注按钮没有直接使用最低加注');
  }

  await prepareBetState(80, 920);
  dragBox = await page.locator('#buttons .bet-drag-button').first().boundingBox();
  if (!dragBox) {
    errors.push('长按加注按钮不可用');
  } else {
    const x = dragBox.x + dragBox.width / 2;
    const y = dragBox.y + dragBox.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(60);
    await page.mouse.move(x, y - 30, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(40);
    await page.locator('#buttons .bet-drag-button').first().click();
    await page.waitForTimeout(40);
    const draggedRaise = await page.evaluate(() => window.__game.currentBet);
    console.log('drag raise:', draggedRaise);
    if (draggedRaise <= 100 || draggedRaise > 920 || draggedRaise % 10 !== 0) {
      errors.push('长按拖动加注金额失败');
    }
  }
  const betSoundPlays = await page.evaluate(() => window.__betSoundPlays || 0);
  console.log('bet sound plays:', betSoundPlays);
  if (betSoundPlays < 1) errors.push('下注音效未触发');
  const chipPlacements = await page.evaluate(() => window.__chipPlacements || 0);
  const chipPileMax = await page.evaluate(() => window.__chipPileMax || 0);
  console.log('chip placements:', chipPlacements, 'pile max:', chipPileMax);
  if (chipPlacements < 1 || chipPileMax < 1) errors.push('下注筹码动画未触发');
  const chipSize = await page.evaluate(() => {
    const chip = document.querySelector('.pile-chip');
    const card = document.querySelector('#playerHand .slot');
    if (!chip || !card) return { valid: false };
    const chipWidth = parseFloat(getComputedStyle(chip).width);
    const cardWidth = parseFloat(getComputedStyle(card).width);
    return {
      valid: true,
      diameter: chipWidth,
      ratio: chipWidth / cardWidth,
    };
  });
  console.log('chip size:', chipSize);
  if (!chipSize.valid || chipSize.diameter < 65 ||
      chipSize.diameter > 67 ||
      chipSize.ratio < .62 || chipSize.ratio > .65) {
    errors.push('五张抽牌筹码没有按照 40mm / 63mm 标准牌比例显示');
  }

  await prepareBetState(20, 1000);
  await page.evaluate(() => {
    const game = window.__game;
    game.seats.forEach((seat, index) => {
      if (!index) return;
      seat.folded = false;
      seat.bankrupt = false;
      seat.chips = Math.max(seat.chips, 5000);
    });
    window.__foldAnimationBefore = window.__discardAnimationSeen || 0;
    game.changed();
  });
  await clickButton(page, '弃牌');
  await page.waitForTimeout(900);
  const foldAnimation = await page.evaluate(() => ({
    cards: (window.__discardAnimationSeen || 0) - window.__foldAnimationBefore,
    folded: window.__game.seats[0].folded,
    remainingHand: document.querySelectorAll('#playerHand .slot').length,
    handHidden: document.getElementById('playerHand').hidden,
    hint: document.getElementById('hint').textContent,
  }));
  console.log('fold discard animation:', foldAnimation);
  if (foldAnimation.cards < 5 || !foldAnimation.folded ||
      foldAnimation.remainingHand !== 0 || !foldAnimation.handHidden) {
    errors.push('玩家弃牌后手牌仍留在桌面');
  }
  await page.evaluate(() => {
    const game = window.__game;
    game.handNumber = 99;
    game.phase = 'idle';
    game.result = {
      reason: 'fold',
      winners: [0],
      winner: 0,
      amount: 250,
      payouts: { 0: 250 },
    };
    game.changed();
  });
  await page.waitForTimeout(100);
  const winAmount = await page.evaluate(() => ({
    popups: window.__winAmountPopups || 0,
    amount: window.__lastWinAmount || 0,
    text: document.querySelector('.win-amount-popup')?.textContent || '',
    sounds: window.__winSoundPlays || 0,
    coinBursts: window.__coinBursts || 0,
    coinCoins: window.__coinBurstCoins || 0,
  }));
  console.log('win sound and amount:', winAmount);
  if (winAmount.popups < 1 || winAmount.amount !== 250 ||
      winAmount.text !== '+250' || winAmount.sounds < 1) {
    errors.push('玩家赢钱时没有同时播放音效和弹出金额');
  }
  if (winAmount.coinBursts < 1 || winAmount.coinCoins < 24) {
    errors.push('玩家赢钱时没有触发爆金币');
  }

  const shuffleState = await page.evaluate(() => {
    const g = window.__game;
    g.phase = 'idle';
    g.dealer = 4;
    g.handNumber = 5;
    g.result = { winners: [0], reason: 'showdown' };
    g.seats.forEach(seat => {
      seat.chips = 1000;
      seat.bankrupt = false;
      seat.folded = false;
    });
    g.changed();
    const button = [...document.querySelectorAll('#buttons button')]
      .find(item => item.textContent.includes('洗牌'));
    return { exists: !!button, label: button ? button.textContent : '' };
  });
  console.log('dealer shuffle button:', shuffleState);
  if (!shuffleState.exists || !shuffleState.label.includes('第 6 手')) {
    errors.push('玩家赢牌并接任庄家时没有显示洗牌按钮');
  } else {
    await clickButton(page, '洗牌');
    await page.waitForTimeout(80);
    const nextDeal = await page.evaluate(() => ({
      dealer: window.__game.dealer,
      handNumber: window.__game.handNumber,
    }));
    console.log('next human deal:', nextDeal);
    if (nextDeal.dealer !== 0 || nextDeal.handNumber !== 6) {
      errors.push('洗牌按钮没有直接开始真人坐庄的下一手');
    }
  }

  if (errors.length) {
    console.log('ERRORS:');
    errors.forEach(e => console.log(e));
  }
  if (imgStats.broken.length || errors.length) {
    process.exitCode = 1;
  } else {
    console.log('SMOKE OK');
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
