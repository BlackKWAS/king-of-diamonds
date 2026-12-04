/* 多玩法共享牌桌界面。规则引擎只提供状态，不直接操作 DOM。 */
(function (global) {
  'use strict';

  const CARD_DIR = '../../assets/cards/';
  const AVATAR_DIR = '../../assets/avatars/';
  // AI 头像池按座位顺序稳定轮换，避免每次重绘时随机跳图。
  const AI_AVATAR_FILES = [
    'opponent-default.png',
    'opponent-hook.png',
  ];
  const CARD_BACK_DESIGNS = {
    classic: '会员色带',
    ornate: '雕花牌背',
  };
  const CARD_BACK_COLORS = {
    navy: {
      label: '筹码蓝',
      file: 'card_back.png',
      preview: '#2E4D8F',
    },
    oxblood: {
      label: '筹码红',
      file: 'card_back-members-band-oxblood.svg',
      preview: '#8A2638',
    },
    forest: {
      label: '墨绿',
      file: 'card_back-members-band-forest.svg',
      preview: 'linear-gradient(180deg, #315F4C, #143428)',
    },
    graphite: {
      label: '石墨',
      file: 'card_back-members-band-graphite.svg',
      preview: 'linear-gradient(180deg, #47545A, #202A30)',
    },
  };
  const DEALER_HAND_SOUNDS = {
    '高牌': 'high-card',
    '一对': 'pair',
    '两对': 'two-pair',
    '三条': 'three-of-a-kind',
    '顺子': 'straight',
    '同花': 'flush',
    '葫芦': 'full-house',
    '四条': 'four-of-a-kind',
    '同花顺': 'straight-flush',
    '皇家同花顺': 'royal-flush',
    '豹子': 'three-of-a-kind',
    '金花': 'flush',
    '单张': 'high-card',
    '对子': 'pair',
  };
  const DEALER_DETAIL_DIR = '../../assets/audio/voice/neural/dealer-detail/';
  const WINNER_NAME_VOICE_KEYS = new Set([
    'aces-malone',
    'alexander-morgan',
    'bill',
    'charlie',
    'chris-walker',
    'cincinnati-jack',
    'cool-hand-cain',
    'daniel-hayes',
    'david-brooks',
    'dead-man-dalton',
    'eric-sullivan',
    'frank',
    'james-carter',
    'jack',
    'joe',
    'john',
    'lone-star-mccoy',
    'matthew-cole',
    'maverick-cole',
    'michael-reed',
    'nick',
    'pocket-king',
    'riverboat-reed',
    'ryan-bennett',
    'sam',
    'the-mechanic',
    'tom',
  ]);
  let activeCardBackDesign = null;
  let activeCardBackColor = null;

  function dealerDetailKey(evaluation) {
    if (!evaluation) return null;
    const name = evaluation.name;
    const values = (evaluation.tiebreak || []).map(Number);
    const first = values[0] || 14;
    if (name === '皇家同花顺') return 'royal-flush';
    if (name === '高牌' || name === '单张') return 'high-card-' + first;
    if (name === '一对' || name === '对子') return 'pair-' + first;
    if (name === '两对') return 'two-pair-' + first + '-' + (values[1] || 2);
    if (name === '三条' || name === '豹子') return 'three-' + first;
    if (name === '顺子') return 'straight-' + first;
    if (name === '同花' || name === '金花') return 'flush-' + first;
    if (name === '葫芦') return 'full-house-' + first + '-' + (values[1] || 2);
    if (name === '四条') return 'four-' + first;
    if (name === '同花顺') return 'straight-flush-' + first;
    return null;
  }

  function winnerIntroKey(name, seat) {
    const text = String(name || '').trim();
    if (text === '您' || text === '你' || text === 'You') return 'winner-you';
    if (/^[A-Za-z0-9 .'-]+$/.test(text)) {
      const slug = text.toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      if (WINNER_NAME_VOICE_KEYS.has(slug)) return 'winner-name-' + slug;
    }
    return 'winner-player-' + (Math.max(0, Number(seat) || 0) + 1);
  }
  const CHIP_DENOMINATIONS = [
    { value: 500, image: '../../assets/ui/chips/chip-purple-500.png' },
    { value: 100, image: '../../assets/ui/chips/chip-black-100.png' },
    { value: 50, image: '../../assets/ui/chips/chip-blue-50.png' },
    { value: 20, image: '../../assets/ui/chips/chip-green-20.png' },
    { value: 10, image: '../../assets/ui/chips/chip-cyan-10.png' },
  ];
  const HAND_RANKS = {
    '皇家同花顺': 140,
    '同花顺': 130,
    '四条': 120,
    '葫芦': 110,
    '同花': 100,
    '金花': 100,
    '顺子': 90,
    '三条': 80,
    '两对': 70,
    '一对': 60,
    '高牌': 50,
    '单张': 50,
    '牛牛': 45,
    '三公': 44,
    '豹子': 43,
  };
  /*
   * 高端德州局使用专属材质筹码。
   * 五枚高级筹码负责主要下注；旧筹码只用于 1K 以下的找零，
   * 但不会出现在快选按钮中。
   */
  const HIGH_STAKES_CHIP_DENOMINATIONS = [
    {
      value: 50000,
      image: '../../assets/ui/chips/high-stakes/chip-marble-black-50000.png',
    },
    {
      value: 10000,
      image: '../../assets/ui/chips/high-stakes/chip-deep-red-10000.png',
    },
    {
      value: 5000,
      image: '../../assets/ui/chips/high-stakes/chip-ultramarine-5000.png',
    },
    {
      value: 2000,
      image: '../../assets/ui/chips/high-stakes/chip-emerald-2000.png',
    },
    {
      value: 1000,
      image: '../../assets/ui/chips/high-stakes/chip-marble-white-1000.png',
    },
    ...CHIP_DENOMINATIONS.map(denomination => Object.assign(
      {},
      denomination,
      { quick: false }
    )),
  ];
  // 单次下注拆出的实体筹码达到这个数量时，改用整堆推出动画。
  const LARGE_BET_STACK_CHIP_COUNT = 12;
  // 德州筹码达到这个层数后，新的撞击可能把高处的筹码碰倒。
  const TEXAS_PILE_COLLAPSE_LEVEL = 6;
  const VOICE_ROOT = '../../assets/audio/voice/neural/';
  const VOICE_PROFILES = [
    'andrew',
    'brian',
    'christopher',
    'guy',
    'ryan',
  ];
  const VOICE_ACTIONS = ['check', 'bet', 'call', 'raise', 'allin', 'fold'];
  const VOICE_ACTION_VARIANTS = {
    check: 3,
    bet: 2,
    call: 3,
    raise: 3,
    allin: 2,
    fold: 3,
  };
  const VOICE_AMOUNT_VARIANTS = { bet: 2, raise: 3 };
  const VOICE_AMOUNT_VALUES = [
    20, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500, 750,
    1000, 1500, 2000,
  ];
  /*
   * 座位 0 固定为玩家，其余编号按顺时针排列：
   * 左下（玩家）→ 左侧 → 顶部 → 右侧，避免玩家序号在桌子两边来回跳。
   */
  const SEAT_POINTS_BY_COUNT = {
    2: [[7.2, 94], [50, 2]],
    3: [[7.2, 94], [7.2, 20], [92.8, 44]],
    4: [[7.2, 94], [7.2, 20], [50, 2], [92.8, 44]],
    5: [[7.2, 94], [7.2, 42], [50, 2], [92.8, 20], [92.8, 62]],
    6: [[7.2, 94], [7.2, 55], [7.2, 20], [50, 2], [92.8, 20], [92.8, 62]],
    7: [[7.2, 94], [7.2, 55], [7.2, 20], [50, 2], [92.8, 20], [92.8, 45], [92.8, 70]],
    8: [[7.2, 94], [7.2, 55], [7.2, 20], [30, 2], [70, 2], [92.8, 20], [92.8, 45], [92.8, 70]],
    9: [[7.2, 94], [7.2, 55], [7.2, 20], [30, 2], [50, 2], [70, 2], [92.8, 20], [92.8, 45], [92.8, 70]],
    10: [[7.2, 94], [7.2, 55], [7.2, 30], [7.2, 5], [30, 2], [50, 2], [70, 2], [92.8, 20], [92.8, 45], [92.8, 70]],
  };
  /* 德州把正上方 270° 留给荷官，其余玩家围绕椭圆桌均匀坐下。 */
  function texasSeatPointsForCount(count) {
    const safeCount = Math.max(2, Math.min(10, Number(count) || 6));
    // 2 人桌改成上下对坐：真人在正下方、对手在正上方，
    // 避免真人被排到右下角后手牌超出屏幕或压住操作区。
    if (safeCount === 2) return [[50, 99], [50, 30]];
    /*
     * 荷官占据正上方一个桌边位置，玩家与荷官共同等角分布。
     * 偶数玩家从右下角起排，奇数玩家正中一人位于正下方；
     * 去除荷官位置后，所有玩家仍严格左右镜像且相邻间距一致。
     */
    const slotCount = safeCount + 1;
    const step = 360 / slotCount;
    const dealerAngle = 270;
    const angles = [];
    for (let slot = 1; slot < slotCount; slot++) {
      angles.push((dealerAngle + slot * step + 360) % 360);
    }
    angles.sort((left, right) => left - right);

    const startTarget = safeCount % 2 === 0 ? 62 : 90;
    const distanceToTarget = angle => {
      const direct = Math.abs(angle - startTarget);
      return Math.min(direct, 360 - direct);
    };
    let startIndex = 0;
    for (let index = 1; index < angles.length; index++) {
      if (distanceToTarget(angles[index]) <
          distanceToTarget(angles[startIndex])) {
        startIndex = index;
      }
    }
    const orderedAngles = angles.slice(startIndex).concat(
      angles.slice(0, startIndex));
    return orderedAngles.map(angle => {
      const radians = angle * Math.PI / 180;
      const y = Math.max(8, Math.min(99, 56 + Math.sin(radians) * 50));
      return [
        Math.round((50 + Math.cos(radians) * 44) * 10) / 10,
        Math.round(y * 10) / 10,
      ];
    });
  }

  /*
   * 21 点玩家沿半圆桌外沿排成弧线：
   * 真人位于左下起点，其他玩家沿两侧上行，中间留给庄家牌面。
   */
  function blackjackSeatPointsForCount(count) {
    const safeCount = Math.max(2, Math.min(10, Number(count) || 5));
    if (safeCount === 2) return [[20, 78], [80, 78]];
    const points = [[9, 79]];
    const opponentCount = safeCount - 1;
    const leftCount = Math.ceil(opponentCount / 2);
    const rightCount = opponentCount - leftCount;
    const leftAngles = leftCount === 1 ? [120] :
      Array.from({ length: leftCount }, (_, index) =>
        150 - index * 50 / (leftCount - 1));
    const rightAngles = rightCount === 0 ? [] :
      (rightCount === 1 ? [60] :
        Array.from({ length: rightCount }, (_, index) =>
          80 - index * 50 / (rightCount - 1)));
    for (const degrees of leftAngles.concat(rightAngles)) {
      const angle = degrees * Math.PI / 180;
      points.push([
        Math.round((50 + Math.cos(angle) * 42) * 10) / 10,
        Math.round((57 - Math.sin(angle) * 22) * 10) / 10,
      ]);
    }
    return points;
  }

  function guandanSeatPointsForCount(count) {
    if (Number(count) !== 4) {
      return SEAT_POINTS_BY_COUNT[4];
    }
    // 玩家左下、队友正上、两名对手左右对称。
    return [[7.2, 94], [7.2, 48], [50, 14], [92.8, 48]];
  }

  /*
   * 8 人桌使用用户校准点反推出的同心手牌环。
   * 角度顺序与 texasSeatPointsForCount(8) 的座位 0–7 一致。
   */
  const TEXAS_EIGHT_SEAT_ANGLES = [70, 110, 150, 190, 230, 310, 350, 30];
  const TEXAS_EIGHT_SEAT_HAND_RING = {
    centerX: 49.56,
    centerY: 48.65,
    radiusX: 38.99,
    radiusY: 29.22,
  };

  function texasEightSeatHandPoint(index) {
    const angle = TEXAS_EIGHT_SEAT_ANGLES[index] * Math.PI / 180;
    return [
      Math.round((TEXAS_EIGHT_SEAT_HAND_RING.centerX +
        Math.cos(angle) * TEXAS_EIGHT_SEAT_HAND_RING.radiusX) * 10) / 10,
      Math.round((TEXAS_EIGHT_SEAT_HAND_RING.centerY +
        Math.sin(angle) * TEXAS_EIGHT_SEAT_HAND_RING.radiusY) * 10) / 10,
    ];
  }

  function seatPointsForCount(count, layout) {
    const safeCount = Math.max(2, Math.min(10, Number(count) || 5));
    const points = layout === 'texas'
      ? texasSeatPointsForCount(safeCount)
      : (layout === 'blackjack'
        ? blackjackSeatPointsForCount(safeCount)
        : (layout === 'guandan'
          ? guandanSeatPointsForCount(safeCount)
          : SEAT_POINTS_BY_COUNT[safeCount]));
    return points.map(point => point.slice());
  }

  function normalizeAngle(angle) {
    let value = Number(angle) || 0;
    while (value > 180) value -= 360;
    while (value < -180) value += 360;
    return value;
  }

  /* 牌面顶端朝向桌心：上家旋转 180°，左右两家旋转约 ±90°。 */
  function radialHandAngle(point, center) {
    const cx = center ? center[0] : 50;
    const cy = center ? center[1] : 50;
    const towardCenter = Math.atan2(cy - point[1], cx - point[0]) * 180 / Math.PI;
    return Math.round(normalizeAngle(towardCenter + 90));
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* 所有合法加注金额都使用完整句子，保持同一条语句的自然连读。 */
  function voiceAmountPlan(action, amount) {
    const value = Math.round(Number(amount) || 0);
    if ((action !== 'bet' && action !== 'raise') ||
        value <= 0 || value % 10 !== 0) {
      return null;
    }
    if (VOICE_AMOUNT_VALUES.includes(value)) {
      return {
        action,
        amount: value,
        assetName: action + '-' + value,
      };
    }
    if (action === 'raise' && value <= 2000) {
      return {
        action,
        amount: value,
        assetName: action + '-' + value,
      };
    }
    return null;
  }

  /* 把筹码规模折算成 0–1 强度，同时为未来的表情系统预留 emotion 字段。 */
  function voiceIntensity(action, cue) {
    const amount = Math.max(0, Number(cue.amount) || 0);
    const pot = Math.max(0, Number(cue.pot) || 0);
    const chips = Math.max(1, Number(cue.chips) || 1);
    const explicit = Number(cue.intensity);
    let intensity = Number.isFinite(explicit) ? explicit :
      Math.min(1, amount / Math.max(80, pot + amount));
    const emotion = String(cue.emotion || '').toLowerCase();
    if (emotion === 'excited' || emotion === 'angry' || emotion === 'confident') {
      intensity += .12;
    } else if (emotion === 'tense') {
      intensity += .06;
    } else if (emotion === 'frustrated') {
      intensity += .04;
    }
    if (action === 'allin') intensity = Math.max(.88, intensity);
    if (amount > chips * .6) intensity += .08;
    return Math.max(0, Math.min(1, intensity));
  }

  /* 设置优先跟随当前本地档案；没有档案模块时退回旧版全局键。 */
  function readProfileSetting(key, fallback) {
    if (global.CasinoProfiles &&
        typeof global.CasinoProfiles.getSetting === 'function') {
      try {
        return global.CasinoProfiles.getSetting(key, fallback);
      } catch (error) { /* 继续尝试旧存储 */ }
    }
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : raw;
    } catch (error) {
      return fallback;
    }
  }

  function writeProfileSetting(key, value) {
    if (global.CasinoProfiles &&
        typeof global.CasinoProfiles.setSetting === 'function') {
      try {
        return global.CasinoProfiles.setSetting(key, value);
      } catch (error) { /* 继续尝试旧存储 */ }
    }
    try {
      localStorage.setItem(key, String(value));
    } catch (error) { /* file:// 或隐私模式 */ }
    return value;
  }

  /* 读取本地音量：没存过时返回默认值，避免 Number(null) 把音量变成 0。 */
  function readSavedVolume(key, fallback) {
    const raw = readProfileSetting(key, fallback);
    if (raw == null || raw === '') return fallback;
    const value = Number(raw);
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
  }

  function entryCard(entry) {
    return entry && entry.card ? entry.card : entry;
  }

  function cardFace(entry) {
    if (entry && typeof entry.faceUp === 'boolean') return entry.faceUp;
    return true;
  }

  function cardFile(card) {
    if (!card) return cardBackFile();
    if (card.joker || card.suit === 'JOKER') {
      const small = card.rank === '小王' ||
        String(card.id).startsWith('SJ') ||
        String(card.id).includes('small');
      return small ? 'joker-small.svg' : 'joker-big.svg';
    }
    return String(card.rank) + String(card.suit) + '.png';
  }

  function savedCardBackDesign() {
    return readProfileSetting('five-card-draw-card-back-design', 'classic');
  }

  function savedCardBackColor() {
    return readProfileSetting('five-card-draw-card-back-color', 'navy');
  }

  function cardBackFileFor(design, color) {
    if (design === 'ornate') return 'card_back-ornate.svg';
    const palette = CARD_BACK_COLORS[color] || CARD_BACK_COLORS.navy;
    return palette.file;
  }

  /* 与五张抽牌共用牌背款式；会员色带另有独立配色设置。 */
  function cardBackFile() {
    const design = activeCardBackDesign || savedCardBackDesign();
    const color = activeCardBackColor || savedCardBackColor();
    return cardBackFileFor(design, color);
  }

  /* 摊牌时按点数从高到低整理最佳五张，对子、三条会自然靠在一起。 */
  function sortShowdownCards(cards) {
    const CardInfo = global.CasinoCards;
    return cards.slice().sort((left, right) => {
      const rankDifference = CardInfo.value(right) - CardInfo.value(left);
      return rankDifference || String(left.suit).localeCompare(String(right.suit));
    });
  }

  /*
   * 找出决定牌型等级的核心牌：
   * 对子只标两张同点牌，三条标三张，四条标四张；顺子、同花、葫芦等标全部五张。
   */
  function showdownScoreCore(evaluation) {
    if (!evaluation || !evaluation.cards) return new Set();
    const CardInfo = global.CasinoCards;
    if ([0, 4, 5, 6, 8].includes(evaluation.category)) {
      return new Set(evaluation.cards.map(card => card.id));
    }
    const ranks = evaluation.category === 2
      ? evaluation.tiebreak.slice(0, 2)
      : [evaluation.tiebreak[0]];
    return new Set(evaluation.cards
      .filter(card => ranks.includes(CardInfo.value(card)))
      .map(card => card.id));
  }

  /* 只有当前本地档案是 admin 才开放测试菜单。
   * 冒烟测试默认放行，保持现有自动测试可运行。 */
  function isAdminProfile() {
    if (global.__CASINO_FORCE_ADMIN__ === true) return true;
    if (global.__CASINO_FORCE_ADMIN__ === false) return false;
    if (global.__SMOKE__) return true;
    try {
      const raw = global.localStorage.getItem('night-card-room-profiles');
      const activeId = global.localStorage.getItem('night-card-room-active-profile');
      if (!raw || !activeId) return false;
      const state = JSON.parse(raw);
      const profile = (state.profiles || [])
        .find(item => item.id === activeId);
      return !!profile && profile.role === 'admin';
    } catch (err) {
      return false;
    }
  }

  class CasinoUI {
    static thinkingDelay(options) {
      const opts = options || {};
      if (window.__SMOKE__) return 25;
      let minimum = opts.facing ? 1500 : 1100;
      let maximum = opts.facing ? 2900 : 2000;
      if (Number(opts.round) > 1) {
        minimum += 120;
        maximum += 260;
      }
      if (Number(opts.pressure) >= .15) {
        minimum += 320;
        maximum += 560;
      }
      if (opts.style === 'tight') {
        minimum += 220;
        maximum += 220;
      } else if (opts.style === 'aggressive') {
        minimum -= 140;
        maximum -= 160;
      } else if (opts.style === 'bluffer') {
        minimum += 70;
        maximum += 160;
      } else if (opts.style === 'station') {
        // 跟注站像在反复纠结，思考时间略长。
        minimum += 300;
        maximum += 420;
      }
      maximum = Math.min(3100, maximum);
      minimum = Math.max(900, Math.min(minimum, maximum - 260));
      const delay = minimum + Math.random() * (maximum - minimum);
      const speed = Math.max(1, Number(global.__casinoTestSpeed) || 1);
      return Math.max(40, Math.round(delay / speed));
    }

    constructor(options) {
      const opts = options || {};
      this.title = opts.title || '牌桌';
      this.subtitle = opts.subtitle || '';
      this.allowPlayerCountChange = opts.allowPlayerCountChange !== false;
      this.rules = opts.rules || '';
      this.onAction = opts.onAction || function () {};
      this.onCardClick = opts.onCardClick || function () {};
      this.onAutoplayToggle = typeof opts.onAutoplayToggle === 'function' ?
        opts.onAutoplayToggle : null;
      this.adminEnabled = opts.adminEnabled != null ?
        !!opts.adminEnabled : isAdminProfile();
      // 冒烟测试保留普通默认状态，避免自动托管打乱测试时序。
      this.adminDefaults = this.adminEnabled && !global.__SMOKE__;
      this.autoplayEnabled = false;
      this.autoplayAlgorithm = '';
      this.guaranteedWinTest = !!opts.guaranteedWinTest;
      this.coolerHandTest = !!opts.coolerHandTest;
      this.peekAllHands = this.adminDefaults;
      this.futureWinnerEnabled = true;
      this.showDealer = !!opts.showDealer;
      this.texasLayout = !!opts.texasLayout;
      this.blackjackLayout = !!opts.blackjackLayout;
      this.animateDeals = !!opts.animateDeals;
      this.animateShowdowns = !!opts.animateShowdowns;
      this.showdownHoleOnly = !!opts.showdownHoleOnly;
      this.showDiscardPile = !!opts.showDiscardPile;
      this.fanEnabled = !!opts.enableFan;
      // 仅在指定玩法启用从筹码堆拖动下注，避免一次改动影响全部牌桌。
      this.chipDragBetting = !!opts.chipDragBetting;
      this.guandanLayout = !!opts.guandanLayout;
      this.voiceAnnouncements = !!opts.voiceAnnouncements;
      this.fanRevealed = false;
      this.fanStep = 0;
      this.fanSignature = '';
      this.fanCardCount = 0;
      this.fanCanReveal = false;
      this.lastState = null;
      this.lastCardCount = 0;
      this.lastDealHand = null;
      this.lastCommunityCount = 0;
      this.deckAimAngle = 0;
      this.dealAnimationActive = false;
      this.dealAnimationPromise = Promise.resolve();
      this.showdownAnimationActive = false;
      this.showdownAnimationPromise = Promise.resolve();
      this.lastShowdownHand = null;
      this.pendingShowdownHand = null;
      this.potCollectionActive = false;
      this.potCollectionPromise = Promise.resolve();
      this.lastCollectedHand = null;
      this.pendingPotCollectionHand = null;
      this.bubbleHoldMs = window.__SMOKE__ ? 320 : 2300;
      this.bubbleFadeMs = window.__SMOKE__ ? 140 : 450;
      this.bubbleConfiguredHoldMs = 2300;
      this.lastPot = 0;
      this.lastWinSoundHand = null;
      this.lastCommitted = [];
      this.pendingBlindSeats = new Map();
      this.lastChipHand = null;
      this.pileCollapseTimer = null;
      this.pendingPileCollapseSeat = null;
      this.potQuickTimeout = null;
      this.humanTurnDeadline = 0;
      this.humanTurnTimer = null;
      this.humanTurnInterval = null;
      this.pilePhysicsFrame = null;
      this.pileZone = null;
      this.lastFolded = [];
      this.drinkBusy = false;
      this.drinkCooldownUntil = 0;
      this.dealAudios = [
        new Audio('../../assets/audio/deal2.mp3'),
        new Audio('../../assets/audio/deal3.mp3'),
        new Audio('../../assets/audio/deal4.mp3'),
      ];
      this.shuffleAudio = new Audio('../../assets/audio/shuffle.mp3');
      this.shuffleAudio.preload = 'auto';
      this.betAudio = new Audio('../../assets/audio/bet.mp3');
      this.winAudio = new Audio('../../assets/audio/win-cashier.mp3');
      this.dealerWinnerAudio =
        new Audio('../../assets/audio/voice/neural/dealer/winner.mp3');
      this.dealerWinnerAudio.preload = 'auto';
      this.drinkAudio = new Audio('../../assets/audio/drink.mp3');
      this.voiceAudios = {};
      this.voiceIndex = {};
      this.seatVoiceProfiles = [];
      this.dealerHandAudios = {};
      this.dealerDetailAudios = {};
      this.lastDealerHandAnnouncement = null;
      this.lastActiveSeat = null;
      this.turnHandoffTimer = null;
      this.turnHandoffToken = 0;
      this.playerActionMenuOpen = false;
      this.playerActionsAvailable = false;
      this.profileSettlementOpen = false;
      this.highStakesChipMode = false;
      this.humanUid = global.CasinoIdentity ?
        global.CasinoIdentity.playerUid() :
        'PUID-' + Date.now().toString(36).toUpperCase();
      global.__playerUids = { 0: this.humanUid };
      this.cardBackDesign = 'classic';
      this.cardBackColor = 'navy';
      const savedBackDesign =
        readProfileSetting('five-card-draw-card-back-design', 'classic');
      if (CARD_BACK_DESIGNS[savedBackDesign]) {
        this.cardBackDesign = savedBackDesign;
      }
      const savedBackColor =
        readProfileSetting('five-card-draw-card-back-color', 'navy');
      if (CARD_BACK_COLORS[savedBackColor]) {
        this.cardBackColor = savedBackColor;
      }
      if (this.voiceAnnouncements) {
        VOICE_PROFILES.forEach(profile => {
          this.voiceAudios[profile] = {};
          this.voiceIndex[profile] = 0;
        });
      }
      this.bgmAudio = new Audio('../../assets/audio/casino-ambience.mp3');
      this.bgmAudio.loop = true;
      this.bgmEnabled = true;
      this.bgmVolume = .18;
      this.masterVolume = 1;
      this.voiceEnabled = true;
      this.voiceVolume = .85;
      this.showHandHints = true;
      this.showdownPublicOpacity = .55;
      this.frameRate = Math.max(30, Math.min(120,
        Number(readProfileSetting('night-card-room-frame-rate', 60)) || 60
      ));
      if (global.CasinoFrameRate) {
        this.frameRate = global.CasinoFrameRate.set(this.frameRate);
      }
      // 牌局日志默认收起；管理员需要时再从测试菜单手动打开。
      this.logsEnabled = false;
      this.desktopFullscreen = false;
      this.statusExpanded = false;
      this.testSpeeds = [1, 2, 4, 8, 16];
      this.testSpeedIndex = Math.max(0, this.testSpeeds.indexOf(
        Math.max(1, Number(global.__casinoTestSpeed) || 1)
      ));
      this.seatPoints = seatPointsForCount(5);
      this.bgmVolume = readSavedVolume('five-card-draw-bgm-volume', .18);
      const enabled = readProfileSetting('five-card-draw-bgm-enabled', null);
      if (enabled != null) this.bgmEnabled = enabled === '1';
      this.masterVolume = readSavedVolume('five-card-draw-master-volume', 1);
      const handHints = readProfileSetting('night-card-room-hand-hints', null);
      if (handHints != null) this.showHandHints = handHints === '1';
      this.showdownPublicOpacity = readSavedVolume(
        'night-card-room-showdown-public-opacity', .55);
      if (this.voiceAnnouncements) {
        const voiceEnabled = readProfileSetting(
          'five-card-draw-voice-enabled', null);
        if (voiceEnabled != null) this.voiceEnabled = voiceEnabled === '1';
        this.voiceVolume = readSavedVolume('five-card-draw-voice-volume', .85);
      }
      document.documentElement.style.setProperty(
        '--card-back-image',
        'url("' + CARD_DIR + cardBackFile() + '")'
      );
      this.build();
      this.applyCardBackDesign(this.cardBackDesign, false);
      if (window.__SMOKE__) this.applyBgmSettings();
      else setTimeout(() => this.applyBgmSettings(), 240);
      this.applyHandHintSettings();
      this.applyShowdownSettings();
      if (this.voiceAnnouncements) this.applyVoiceSettings();
      document.addEventListener('pointerdown', () => {
        if (this.bgmEnabled && this.bgmAudio.paused) this.applyBgmSettings();
      }, { once: true });
    }

    setRules(text) {
      this.rules = String(text || '');
      if (this.rulesBody) this.rulesBody.textContent = this.rules;
    }

    setSubtitle(text) {
      this.subtitle = String(text || '');
      if (this.subtitleNode) this.subtitleNode.textContent = this.subtitle;
    }

    setHighStakesChipMode(enabled) {
      this.highStakesChipMode = !!enabled;
      if (this.scene) {
        this.scene.classList.toggle(
          'shared-high-stakes-chips', this.highStakesChipMode
        );
        this.scene.dataset.chipMode =
          this.highStakesChipMode ? 'high-stakes' : 'standard';
      }
    }

    recordProfileHand(state) {
      if (!state || state.phase !== 'settled') {
        this.profileSettlementOpen = false;
        return;
      }
      if (this.profileSettlementOpen || !window.CasinoProfiles) return;
      this.profileSettlementOpen = true;
      const store = window.CasinoProfiles.getStore(window.localStorage);
      const profile = store.getActive();
      if (!profile) return;
      const result = state.result || {};
      const awards = Array.isArray(result.awards) ? result.awards : [];
      const awardWinners = awards.flatMap(award => award.winners || []);
      const winners = Array.isArray(result.winners) ?
        result.winners : awardWinners;
      const won = result.winner === 0 || winners.includes(0) ||
        !!(state.seats && state.seats[0] && state.seats[0].winner);
      const rankText = String(state.playerRank || '')
        .replace(/^当前牌型：/, '').trim();
      const seatLabel = String(
        state.seats && state.seats[0] ? state.seats[0].label || '' : ''
      ).replace(/\s*(赢|输)$/, '').trim();
      const handName = [rankText, seatLabel].find(name =>
        name && !/已弃牌|等待|摊牌中/.test(name)
      ) || '';
      const handKey = Object.keys(HAND_RANKS).find(
        key => handName.startsWith(key)
      );
      const awardTotal = awards.reduce(
        (sum, award) => sum + Math.max(0, Number(award.amount) || 0), 0
      );
      const pot = Math.max(
        Number(state.pot) || 0,
        Number(result.pot) || 0,
        Number(result.totalPot) || 0,
        awardTotal
      );
      const parts = window.location.pathname.split('/').filter(Boolean);
      const gameIndex = parts.lastIndexOf('game');
      const gameKey = gameIndex >= 0 && parts[gameIndex + 1] ?
        parts[gameIndex + 1] : 'card-room';
      store.recordHand(profile.id, gameKey, won, pot, {
        handName,
        handRank: handKey ? HAND_RANKS[handKey] : 0,
      });
    }

    build() {
      const root = document.getElementById('app');
      root.innerHTML = '';
      root.className = 'casino-page';

      const header = el('header', 'casino-header');
      const lobby = el('a', '', '← 游戏大厅');
      lobby.href = '../index.html';
      header.appendChild(lobby);
      header.appendChild(el('h1', '', this.title));
      const headerRight = el('div', 'casino-header-right');
      this.subtitleNode = el('div', 'subtitle', this.subtitle);
      headerRight.appendChild(this.subtitleNode);
      this.testButton = el('button', 'shared-test-button header-test-button', '测试');
      this.testButton.setAttribute('aria-expanded', 'false');
      this.testButton.hidden = !this.adminEnabled;
      this.testButton.style.display = this.adminEnabled ? '' : 'none';
      headerRight.appendChild(this.testButton);
      this.settingsButton = el('button', 'shared-settings-button', '设置');
      this.settingsButton.setAttribute('aria-expanded', 'false');
      headerRight.appendChild(this.settingsButton);
      header.appendChild(headerRight);
      root.appendChild(header);

      const layout = el('div', 'casino-layout logs-hidden');
      this.layout = layout;
      const logPanel = el('aside', 'casino-log');
      logPanel.hidden = !this.logsEnabled;
      this.logPanel = logPanel;
      this.logBox = el('div', 'casino-log-list');
      logPanel.appendChild(this.logBox);
      const rules = el('details', 'casino-rules casino-rules-left');
      rules.appendChild(el('summary', '', '当前玩法规则'));
      this.rulesBody = el('p', '', this.rules);
      rules.appendChild(this.rulesBody);
      layout.appendChild(logPanel);

      const main = el('main', 'casino-main');
      const scene = el('div', 'casino-scene');
      this.scene = scene;
      scene.appendChild(el('div', 'casino-felt'));
      this.tableChipDrop = el('div', 'shared-table-chip-drop');
      this.tableChipDrop.setAttribute('aria-hidden', 'true');
      this.tableChipStack = el('div', 'shared-table-chip-stack');
      this.tableChipDrop.appendChild(this.tableChipStack);
      scene.appendChild(this.tableChipDrop);
      this.seatsBox = el('div');
      scene.appendChild(this.seatsBox);
      this.tableHoleCardsLayer = el('div', 'shared-table-hole-cards-layer');
      scene.appendChild(this.tableHoleCardsLayer);
      this.community = el('div', 'shared-community');
      this.communityLabel = el('div', 'shared-community-label');
      this.communityCards = el('div', 'shared-card-row');
      this.community.appendChild(this.communityLabel);
      this.community.appendChild(this.communityCards);
      scene.appendChild(this.community);
      this.pot = el('div', 'shared-pot', '底池 0');
      scene.appendChild(this.pot);
      this.chipPile = el('div', 'shared-chip-pile');
      scene.insertBefore(this.chipPile, this.pot);
      this.potQuickView = el('div', 'shared-pot-quick-view');
      this.potQuickView.setAttribute('role', 'status');
      this.potQuickView.setAttribute('aria-live', 'polite');
      scene.appendChild(this.potQuickView);
      if (this.texasLayout) {
        this.chipPile.tabIndex = 0;
        this.chipPile.setAttribute('role', 'button');
        this.chipPile.setAttribute('aria-label', '查看当前底池');
        this.chipPile.title = '点击查看当前底池';
        this.chipPile.addEventListener('click', () => this.showPotQuickView());
        this.chipPile.addEventListener('keydown', event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          this.showPotQuickView();
        });
      }
      this.chipLayer = el('div', 'shared-chip-layer');
      scene.appendChild(this.chipLayer);
      this.coinLayer = el('div', 'shared-coin-layer');
      scene.appendChild(this.coinLayer);
      const deck = el('div', 'shared-deck');
      this.deck = deck;
      deck.appendChild(el('span'));
      deck.appendChild(el('span'));
      scene.appendChild(deck);
      this.discardPile = el('div', 'shared-discard-pile empty');
      this.discardPile.appendChild(el('div', 'shared-discard-cards'));
      this.discardPile.appendChild(el('div', 'shared-discard-label', '弃牌堆'));
      this.discardPile.hidden = !this.showDiscardPile;
      scene.appendChild(this.discardPile);
      this.discardLayer = el('div', 'shared-discard-layer');
      scene.appendChild(this.discardLayer);
      this.buck = el('div', 'shared-dealer-token');
      this.buck.setAttribute('role', 'img');
      this.buck.setAttribute('aria-label', '庄家按钮位');
      this.buck.appendChild(el('span', 'shared-dealer-token-mark', 'D'));
      this.buck.hidden = this.texasLayout;
      scene.appendChild(this.buck);

      this.dealerNpc = el('div', 'shared-dealer-npc');
      const dealerDisc = el('div', 'shared-dealer-disc');
      this.dealerDisc = dealerDisc;
      dealerDisc.setAttribute('role', 'img');
      dealerDisc.setAttribute('aria-label', '常驻荷官');
      dealerDisc.appendChild(el('span', 'shared-dealer-mark', 'D'));
      this.dealerNpc.appendChild(dealerDisc);
      this.dealerNpc.appendChild(el('div', 'shared-dealer-label', '荷官 · DEALER'));
      this.dealerReminder = el('div', 'shared-dealer-reminder');
      this.dealerReminder.hidden = true;
      this.dealerReminder.setAttribute('role', 'status');
      this.dealerReminder.setAttribute('aria-live', 'polite');
      this.dealerNpc.appendChild(this.dealerReminder);
      this.dealerNpc.hidden = !this.showDealer;
      if (this.texasLayout) {
        this.dealerNpc.classList.add('dealer-status-toggle');
        this.dealerNpc.tabIndex = 0;
        this.dealerNpc.setAttribute('role', 'button');
        this.dealerNpc.setAttribute('aria-expanded', 'false');
        this.dealerNpc.setAttribute('aria-label', '荷官，点击查看牌局状态');
        this.dealerNpc.title = '点击展开或收起牌局状态';
        this.dealerNpc.addEventListener('click', () => this.toggleStatusCard());
        this.dealerNpc.addEventListener('keydown', event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          this.toggleStatusCard();
        });
      }
      scene.appendChild(this.dealerNpc);

      this.humanSeat = el('div', 'shared-human-seat');
      const humanChair = el('div', 'shared-chair');
      const humanAvatar = el('img', 'shared-avatar');
      humanAvatar.src = AVATAR_DIR + 'player.png';
      humanAvatar.alt = '你的半身像';
      humanChair.appendChild(humanAvatar);
      this.humanSeat.appendChild(humanChair);
      this.humanName = el('div', 'shared-seat-name', '你');
      this.humanUidNode = el(
        'div', 'shared-seat-uid',
        'UID ' + (global.CasinoIdentity ?
          global.CasinoIdentity.short(this.humanUid) : this.humanUid)
      );
      this.humanUidNode.dataset.uid = this.humanUid;
      this.humanStack = el('div', 'shared-seat-stack', '筹码 1000');
      this.humanMarkers = el('div', 'shared-seat-markers');
      this.humanSeat.appendChild(this.humanName);
      this.humanSeat.appendChild(this.humanUidNode);
      this.humanSeat.appendChild(this.humanStack);
      this.humanSeat.appendChild(this.humanMarkers);
      if (this.texasLayout) {
        this.humanSeat.classList.add('player-actions-toggle');
        this.humanSeat.tabIndex = 0;
        this.humanSeat.setAttribute('role', 'button');
        this.humanSeat.setAttribute(
          'aria-label', '你的头像，点击打开玩家操作菜单'
        );
        this.humanSeat.setAttribute('aria-expanded', 'false');
        this.humanSeat.title = '点击打开或收起玩家操作';
        this.humanSeat.addEventListener('click', () => {
          if (this.playerActionsAvailable) this.togglePlayerActionMenu();
        });
        this.humanSeat.addEventListener('keydown', event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          if (this.playerActionsAvailable) this.togglePlayerActionMenu();
        });
      }
      scene.appendChild(this.humanSeat);

      const playerZone = el('div', 'shared-player-zone');
      this.playerZone = playerZone;
      this.playerCardsLabel = el('div', 'shared-player-cards-label');
      this.playerHand = el('div', 'shared-player-hand');
      this.playerRank = el('div', 'shared-player-rank');
      playerZone.appendChild(this.playerCardsLabel);
      playerZone.appendChild(this.playerHand);
      playerZone.appendChild(this.playerRank);
      scene.appendChild(playerZone);
      if (this.fanEnabled) {
        let fanPointer = null;
        this.playerHand.addEventListener('pointerdown', event => {
          if (!this.fanCanReveal) return;
          fanPointer = { x: event.clientX, y: event.clientY, id: event.pointerId };
          this.playerHand.setPointerCapture(event.pointerId);
        });
        this.playerHand.addEventListener('pointerup', event => {
          if (!fanPointer || !this.fanCanReveal) return;
          const beforeRects = [...this.playerHand.querySelectorAll('.shared-card-slot')]
            .map(slot => slot.getBoundingClientRect());
          const distance = Math.hypot(
            event.clientX - fanPointer.x,
            event.clientY - fanPointer.y
          );
          if (distance < 24 && !this.fanRevealed) {
            this.fanRevealed = true;
            this.fanStep = 0;
          } else if (distance >= 24) {
            if (!this.fanRevealed) {
              this.fanRevealed = true;
              this.fanStep = 0;
            } else {
              this.fanStep = Math.min(this.fanCardCount - 1, this.fanStep + 1);
            }
          }
          fanPointer = null;
          if (this.lastState) {
            this.render(this.lastState);
            requestAnimationFrame(() => this.animateFanMovement(beforeRects));
          }
        });
        this.playerHand.addEventListener('pointercancel', () => {
          fanPointer = null;
        });
      }

      this.drink = el('div', 'shared-drink');
      this.drink.title = '点一下喝一口';
      const glass = el('div', 'glass');
      const glassBody = el('img', 'glass-body');
      glassBody.src = '../../assets/ui/whiskey-tumbler.png';
      glassBody.alt = '';
      glass.appendChild(glassBody);
      this.drinkLabel = el('div', 'drink-label', '喝一口');
      this.drink.appendChild(glass);
      this.drink.appendChild(this.drinkLabel);
      this.drink.addEventListener('click', () => this.sipDrink());
      scene.appendChild(this.drink);
      this.drink.hidden = true;
      main.appendChild(scene);
      this.hint = el('div', 'shared-hint');
      main.appendChild(this.hint);
      this.turnClock = el('div', 'shared-turn-clock');
      this.turnClock.hidden = true;
      this.turnClock.setAttribute('role', 'timer');
      this.turnClock.setAttribute('aria-live', 'polite');
      this.dealerReminderAudio = null;
      this.dealerReminderHideTimer = null;
      this.lastTurnReminderSecond = 0;
      main.appendChild(this.turnClock);
      layout.appendChild(main);

      const controls = el('aside', 'casino-controls');
      const statusCard = el('div', 'shared-status-card');
      this.statusCard = statusCard;
      if (this.texasLayout) {
        statusCard.setAttribute('aria-label', '牌局状态');
        statusCard.setAttribute('aria-hidden', 'true');
      }
      this.statusPhase = el('div', 'shared-status-phase', '准备中');
      this.statusMeta = el('div', 'shared-status-meta');
      statusCard.appendChild(this.statusPhase);
      statusCard.appendChild(this.statusMeta);
      this.progress = el('div', 'shared-progress');
      statusCard.appendChild(this.progress);
      this.potSide = el('div', 'shared-pot-side', '底池 0');
      statusCard.appendChild(this.potSide);
      this.playerCountRow = el('label', 'shared-player-count');
      this.playerCountRow.appendChild(
        el('span', '', this.texasLayout ? '人数' : '玩家人数'));
      this.playerCountSelect = document.createElement('select');
      this.playerCountSelect.setAttribute('aria-label', '玩家人数');
      this.playerCountRow.appendChild(this.playerCountSelect);
      if (this.texasLayout) {
        this.dealerRestartButton = el(
          'button',
          'shared-dealer-restart',
          '重开'
        );
        this.dealerRestartButton.type = 'button';
        this.dealerRestartButton.title = '重新开桌';
        this.dealerRestartButton.setAttribute('aria-label', '重新开桌');
        this.dealerRestartButton.addEventListener('click', event => {
          event.preventDefault();
          event.stopPropagation();
          this.toggleStatusCard(false);
          this.onAction('restart');
        });
        this.playerCountRow.appendChild(this.dealerRestartButton);
      }
      this.playerCountRow.hidden = true;
      statusCard.appendChild(this.playerCountRow);
      this.turnBanner = el('div', 'shared-turn-banner', '等待行动');
      statusCard.appendChild(this.turnBanner);
      this.statusAiReason = el('div', 'shared-status-ai-reason');
      this.statusAiReason.hidden = true;
      statusCard.appendChild(this.statusAiReason);
      root.appendChild(statusCard);
      this.settingsModal = el('div', 'shared-settings-modal');
      this.settingsModal.hidden = true;
      this.settingsPanel = el('section',
        'shared-settings-panel shared-settings-window');
      this.settingsPanel.setAttribute('role', 'dialog');
      this.settingsPanel.setAttribute('aria-modal', 'true');
      this.settingsPanel.setAttribute('aria-label', '游戏设置');
      const settingsHead = el('div', 'shared-settings-head');
      settingsHead.appendChild(el('div', 'shared-settings-title', '游戏设置'));
      this.settingsClose = el('button', 'shared-settings-close', '关闭');
      this.settingsClose.type = 'button';
      settingsHead.appendChild(this.settingsClose);
      this.settingsPanel.appendChild(settingsHead);
      const masterLabel = el('label', 'shared-volume-label');
      masterLabel.appendChild(el('span', '', '总音量'));
      this.masterVolumeValue = el('span', '', '100%');
      masterLabel.appendChild(this.masterVolumeValue);
      this.settingsPanel.appendChild(masterLabel);
      this.masterSlider = document.createElement('input');
      this.masterSlider.type = 'range';
      this.masterSlider.min = '0';
      this.masterSlider.max = '100';
      this.masterSlider.step = '1';
      this.masterSlider.value = '100';
      this.masterSlider.setAttribute('aria-label', '游戏总音量');
      this.settingsPanel.appendChild(this.masterSlider);
      const volumeLabel = el('label', 'shared-volume-label');
      volumeLabel.appendChild(el('span', '', '环境音乐'));
      this.bgmVolumeValue = el('span', '', '18%');
      volumeLabel.appendChild(this.bgmVolumeValue);
      this.settingsPanel.appendChild(volumeLabel);
      this.bgmSlider = document.createElement('input');
      this.bgmSlider.type = 'range';
      this.bgmSlider.min = '0';
      this.bgmSlider.max = '100';
      this.bgmSlider.step = '1';
      this.bgmSlider.value = '18';
      this.bgmSlider.setAttribute('aria-label', '环境音乐音量');
      this.settingsPanel.appendChild(this.bgmSlider);
      this.bgmToggle = el('button', 'shared-bgm-toggle', '环境音乐：开');
      this.settingsPanel.appendChild(this.bgmToggle);
      if (this.voiceAnnouncements) {
        const voiceLabel = el('label', 'shared-volume-label');
        voiceLabel.appendChild(el('span', '', '语音播报'));
        this.voiceVolumeValue = el('span', '', '85%');
        voiceLabel.appendChild(this.voiceVolumeValue);
        this.settingsPanel.appendChild(voiceLabel);
        this.voiceSlider = document.createElement('input');
        this.voiceSlider.type = 'range';
        this.voiceSlider.min = '0';
        this.voiceSlider.max = '100';
        this.voiceSlider.step = '1';
        this.voiceSlider.value = '85';
        this.voiceSlider.setAttribute('aria-label', '语音播报音量');
        this.settingsPanel.appendChild(this.voiceSlider);
        this.voiceToggle = el('button', 'shared-bgm-toggle', '语音播报：开');
        this.settingsPanel.appendChild(this.voiceToggle);
      }
      const backTitle = el('div', 'shared-back-title', '牌背款式');
      this.settingsPanel.appendChild(backTitle);
      const backOptions = el('div', 'shared-back-options');
      [
        { key: 'classic', label: '会员色带' },
        { key: 'ornate', label: '雕花牌背' },
      ].forEach(option => {
        const button = el('button', 'shared-back-option', option.label);
        button.type = 'button';
        button.dataset.design = option.key;
        button.classList.toggle('selected', option.key === this.cardBackDesign);
        button.setAttribute('aria-pressed',
          option.key === this.cardBackDesign ? 'true' : 'false');
        button.addEventListener('click', () => {
          this.applyCardBackDesign(option.key, true);
        });
        backOptions.appendChild(button);
      });
      this.settingsPanel.appendChild(backOptions);
      const colorTitle = el('div', 'shared-back-title', '会员色带配色');
      this.settingsPanel.appendChild(colorTitle);
      const colorOptions = el('div', 'shared-back-colors');
      Object.entries(CARD_BACK_COLORS).forEach(([key, option]) => {
        const button = el('button', 'shared-back-color');
        button.type = 'button';
        button.dataset.color = key;
        button.setAttribute('aria-label', '牌背配色：' + option.label);
        const swatch = el('span', 'shared-back-color-preview');
        swatch.style.setProperty('--back-color-preview', option.preview);
        button.appendChild(swatch);
        button.appendChild(el('span', 'shared-back-color-label', option.label));
        button.addEventListener('click', () => {
          this.applyCardBackColor(key, true);
        });
        colorOptions.appendChild(button);
      });
      this.settingsPanel.appendChild(colorOptions);
      if (this.texasLayout) {
        this.nameStyleToggle = el(
          'button',
          'shared-bgm-toggle',
          '玩家名字：简单'
        );
        this.nameStyleToggle.type = 'button';
        this.nameStyleToggle.setAttribute('aria-label', '切换德州玩家名字风格');
        this.nameStyleToggle.addEventListener('click', () => {
          this.onAction(
            'setNameStyle',
            this.nameStyle === 'common' ? 'simple' : 'common'
          );
        });
        this.settingsPanel.appendChild(this.nameStyleToggle);
      }
      this.handHintsToggle = el('button', 'shared-bgm-toggle',
        '牌型提示：开');
      this.settingsPanel.appendChild(this.handHintsToggle);
      const showdownLabel = el('label', 'shared-volume-label');
      showdownLabel.appendChild(el('span', '', '摊牌公共牌可见度'));
      this.showdownOpacityValue = el('span', '', '55%');
      showdownLabel.appendChild(this.showdownOpacityValue);
      this.settingsPanel.appendChild(showdownLabel);
      this.showdownOpacitySlider = document.createElement('input');
      this.showdownOpacitySlider.type = 'range';
      this.showdownOpacitySlider.min = '10';
      this.showdownOpacitySlider.max = '100';
      this.showdownOpacitySlider.step = '1';
      this.showdownOpacitySlider.value = '55';
      this.showdownOpacitySlider.setAttribute('aria-label', '摊牌公共牌可见度');
      this.settingsPanel.appendChild(this.showdownOpacitySlider);
      const frameRateLabel = el('label', 'shared-volume-label');
      frameRateLabel.appendChild(el('span', '', '游戏帧率'));
      this.frameRateSelect = document.createElement('select');
      this.frameRateSelect.className = 'shared-frame-rate-select';
      this.frameRateSelect.setAttribute('aria-label', '游戏帧率');
      [30, 60, 120].forEach(fps => {
        const option = document.createElement('option');
        option.value = String(fps);
        option.textContent = fps + ' FPS';
        this.frameRateSelect.appendChild(option);
      });
      this.frameRateSelect.value = String(this.frameRate);
      frameRateLabel.appendChild(this.frameRateSelect);
      this.settingsPanel.appendChild(frameRateLabel);
      this.fullscreenButton = el('button', 'shared-fullscreen-button', '全屏（F11）');
      this.settingsPanel.appendChild(this.fullscreenButton);
      this.quitButton = el('button', 'shared-quit-button', '退出游戏');
      this.settingsPanel.appendChild(this.quitButton);
      this.settingsPanel.appendChild(rules);
      this.testPanel = el('div', 'shared-test-panel');
      this.testPanel.style.display = 'none';
      this.testPanel.hidden = !this.adminEnabled;
      this.testPanel.appendChild(el('div', 'shared-test-title', '测试控制台'));
      this.testStatus = el('div', 'shared-test-status', '等待牌局');
      this.testPanel.appendChild(this.testStatus);
      this.aiReason = el('div', 'shared-ai-reason');
      this.aiReason.hidden = true;
      this.testPanel.appendChild(this.aiReason);
      const testHuman = el('button', 'shared-test-action', '给自己 +500');
      const testOpponent = el('button', 'shared-test-action', '给对手 +500');
      this.testOpponentSelect = document.createElement('select');
      this.testOpponentSelect.setAttribute('aria-label', '测试对手');
      const testSpeed = el('button', 'shared-test-action', '速度 ×1');
      this.testSkipPhaseButton = this.texasLayout ?
        el('button', 'shared-test-action skip-phase', '跳过当前阶段') : null;
      const testRestart = el('button', 'shared-test-action danger', '重新开桌');
      const testSlotEngine = document.createElement('select');
      testSlotEngine.className = 'shared-test-action';
      testSlotEngine.setAttribute('aria-label', '实时老虎机渲染引擎');
      [
        { value: 'dom', label: '实时引擎：DOM' },
        { value: 'canvas', label: '实时引擎：Canvas' },
        { value: 'web', label: '实时引擎：Web Anim' },
      ].forEach(option => {
        const item = document.createElement('option');
        item.value = option.value;
        item.textContent = option.label;
        testSlotEngine.appendChild(item);
      });
      const testSlotVideo = el(
        'button', 'shared-test-action slot-video-test',
        '实时渲染老虎机'
      );
      testSlotVideo.type = 'button';
      testSlotVideo.dataset.testAction = 'slot-video';
      const testGrid = el('div', 'shared-test-grid');
      testGrid.appendChild(testSlotEngine);
      testGrid.appendChild(testSlotVideo);
      testGrid.appendChild(testHuman);
      testGrid.appendChild(this.testOpponentSelect);
      testGrid.appendChild(testOpponent);
      testGrid.appendChild(testSpeed);
      if (this.testSkipPhaseButton) {
        this.testSkipPhaseButton.type = 'button';
        this.testSkipPhaseButton.addEventListener('click', () =>
          this.onAction('skipPhase'));
        testGrid.appendChild(this.testSkipPhaseButton);
      }
      if (this.onAutoplayToggle) {
        // 三档托管算法：关闭 / Cepheus / Libratus / Pluribus。
        this.autoplaySelect = document.createElement('select');
        this.autoplaySelect.className = 'shared-test-action autoplay';
        this.autoplaySelect.setAttribute('aria-label', '高级托管算法');
        [
          { value: '', label: '高级托管：关' },
          { value: 'cepheus', label: 'Cepheus · 平衡' },
          { value: 'libratus', label: 'Libratus · 针对' },
          { value: 'pluribus', label: 'Pluribus · 多人' },
        ].forEach(option => {
          const item = document.createElement('option');
          item.value = option.value;
          item.textContent = option.label;
          this.autoplaySelect.appendChild(item);
        });
        testGrid.appendChild(this.autoplaySelect);
      }
      if (this.guaranteedWinTest) {
        this.guaranteedWinButton = el('button',
          'shared-test-action guaranteed-win', '下一手稳赢牌');
        this.guaranteedWinButton.type = 'button';
        this.guaranteedWinButton.setAttribute('aria-pressed', 'false');
        this.guaranteedWinButton.addEventListener('click', () => {
          if (!this.adminEnabled) return;
          this.onAction('testGuaranteedWin');
        });
        testGrid.appendChild(this.guaranteedWinButton);
      }
      if (this.coolerHandTest) {
        this.coolerHandButton = el('button',
          'shared-test-action cooler-hand', '下一手冤家牌');
        this.coolerHandButton.type = 'button';
        this.coolerHandButton.setAttribute('aria-pressed', 'false');
        this.coolerHandButton.addEventListener('click', () => {
          if (!this.adminEnabled) return;
          this.onAction('testCoolerHand');
        });
        testGrid.appendChild(this.coolerHandButton);
      }
      this.peekHandsButton = el(
        'button', 'shared-test-action peek-hands',
        this.peekAllHands ? '透视：开' : '透视：关');
      this.peekHandsButton.type = 'button';
      this.peekHandsButton.setAttribute(
        'aria-pressed', this.peekAllHands ? 'true' : 'false');
      this.peekHandsButton.classList.toggle('active', this.peekAllHands);
      this.peekHandsButton.addEventListener('click', () => {
        if (!this.adminEnabled) return;
        this.setPeekAllHands(!this.peekAllHands);
      });
      testGrid.appendChild(this.peekHandsButton);
      this.futureWinnerButton = el(
        'button', 'shared-test-action future-winner', '预知：开');
      this.futureWinnerButton.type = 'button';
      this.futureWinnerButton.setAttribute('aria-pressed', 'true');
      this.futureWinnerButton.classList.add('active');
      this.futureWinnerButton.addEventListener('click', () => {
        if (!this.adminEnabled) return;
        this.setFutureWinnerEnabled(!this.futureWinnerEnabled);
      });
      testGrid.appendChild(this.futureWinnerButton);
      this.logToggleButton = el('button',
        'shared-test-action log-toggle',
        '牌局日志：' + (this.logsEnabled ? '开' : '关'));
      this.logToggleButton.type = 'button';
      this.logToggleButton.setAttribute(
        'aria-pressed', this.logsEnabled ? 'true' : 'false');
      this.logToggleButton.classList.toggle('active', this.logsEnabled);
      testGrid.appendChild(this.logToggleButton);
      testGrid.appendChild(testRestart);
      this.testPanel.appendChild(testGrid);
      this.actions = el('div', 'shared-actions');
      if (this.texasLayout) this.actions.classList.add('player-action-menu');
      controls.appendChild(this.actions);
      layout.appendChild(controls);
      root.appendChild(layout);
      root.appendChild(this.testPanel);
      this.setLogsEnabled(this.logsEnabled);
      this.settingsModal.appendChild(this.settingsPanel);
      root.appendChild(this.settingsModal);
      this.versionBadge = el(
        'div', 'casino-version-badge',
        'v' + (global.CasinoAppVersion || '0.0.0')
      );
      root.appendChild(this.versionBadge);
      this.playerWatermark = el(
        'div', 'casino-player-watermark',
        '玩家水印 · ' + this.humanUid
      );
      this.playerWatermark.dataset.uid = this.humanUid;
      this.playerWatermark.title = '玩家 UID：' + this.humanUid;
      root.appendChild(this.playerWatermark);
      this.settingsButton.addEventListener('click', () => {
        if (this.settingsModal.hidden) this.openSettings();
        else this.closeSettings();
      });
      document.addEventListener('pointerdown', event => {
        if (!this.texasLayout || !this.statusExpanded) return;
        if (this.statusCard.contains(event.target) ||
            this.dealerNpc.contains(event.target)) return;
        this.toggleStatusCard(false);
      });
      document.addEventListener('pointerdown', event => {
        if (!this.texasLayout || !this.playerActionMenuOpen) return;
        if (this.actions.contains(event.target) ||
            this.humanSeat.contains(event.target) ||
            this.playerZone.contains(event.target)) return;
        this.togglePlayerActionMenu(false);
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && this.statusExpanded) {
          this.toggleStatusCard(false);
        }
        if (event.key === 'Escape' && this.playerActionMenuOpen) {
          this.togglePlayerActionMenu(false);
        }
      });
      this.settingsClose.addEventListener('click', () => this.closeSettings());
      this.settingsModal.addEventListener('click', event => {
        if (event.target === this.settingsModal) this.closeSettings();
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !this.settingsModal.hidden) {
          this.closeSettings();
        }
      });
      this.testButton.addEventListener('click', () => {
        if (!this.adminEnabled) return;
        const opening = this.testPanel.style.display === 'none';
        this.testPanel.style.display = opening ? 'block' : 'none';
        this.testButton.classList.toggle('active', opening);
        this.testButton.setAttribute('aria-expanded', opening ? 'true' : 'false');
        if (opening) {
          this.closeSettings();
        }
      });
      testHuman.addEventListener('click', () => this.addTestChips(0));
      testSlotVideo.addEventListener('click', async () => {
        if (!this.adminEnabled) return;
        if (!global.CasinoLoader ||
            typeof global.CasinoLoader.showRealtime !== 'function') {
          this.testStatus.textContent = '实时老虎机渲染器不可用';
          return;
        }
        this.testStatus.textContent = '正在实时渲染老虎机…';
        await global.CasinoLoader.showRealtime({
          admin: true,
          engine: testSlotEngine.value,
        });
        this.testStatus.textContent = '老虎机实时渲染完成';
      });
      testOpponent.addEventListener('click', () =>
        this.addTestChips(Number(this.testOpponentSelect.value)));
      testSpeed.addEventListener('click', () => {
        if (!this.adminEnabled) return;
        this.testSpeedIndex = (this.testSpeedIndex + 1) % this.testSpeeds.length;
        global.__casinoTestSpeed = this.testSpeeds[this.testSpeedIndex];
        testSpeed.textContent = '速度 ×' + global.__casinoTestSpeed;
      });
      if (this.autoplaySelect) {
        this.autoplaySelect.addEventListener('change', () => {
          if (!this.adminEnabled) {
            this.autoplaySelect.value = '';
            return;
          }
          const algorithm = this.autoplaySelect.value;
          this.autoplayAlgorithm = algorithm;
          this.autoplayEnabled = !!algorithm;
          this.autoplaySelect.classList.toggle('active', this.autoplayEnabled);
          this.onAutoplayToggle(this.autoplayEnabled, algorithm);
        });
      }
      this.logToggleButton.addEventListener('click', () => {
        this.setLogsEnabled(!this.logsEnabled);
      });
      testRestart.addEventListener('click', () => this.restartTestGame());
      testSpeed.textContent = '速度 ×' + this.testSpeeds[this.testSpeedIndex];
      this.bgmSlider.addEventListener('input', () => {
        this.bgmVolume = Number(this.bgmSlider.value) / 100;
        this.applyBgmSettings();
        this.saveBgmSettings();
      });
      this.masterSlider.addEventListener('input', () => {
        this.masterVolume = Number(this.masterSlider.value) / 100;
        this.applyBgmSettings();
        this.saveBgmSettings();
      });
      this.bgmToggle.addEventListener('click', () => {
        this.bgmEnabled = !this.bgmEnabled;
        this.applyBgmSettings();
        this.saveBgmSettings();
      });
      if (this.voiceAnnouncements) {
        this.voiceSlider.addEventListener('input', () => {
          this.voiceVolume = Number(this.voiceSlider.value) / 100;
          this.applyVoiceSettings();
          this.saveVoiceSettings();
        });
        this.voiceToggle.addEventListener('click', () => {
          this.voiceEnabled = !this.voiceEnabled;
          this.applyVoiceSettings();
          this.saveVoiceSettings();
        });
      }
      this.handHintsToggle.addEventListener('click', () => {
        this.showHandHints = !this.showHandHints;
        this.applyHandHintSettings();
        writeProfileSetting('night-card-room-hand-hints',
          this.showHandHints ? '1' : '0');
        if (this.lastState) this.render(this.lastState);
      });
      this.showdownOpacitySlider.addEventListener('input', () => {
        this.showdownPublicOpacity =
          Number(this.showdownOpacitySlider.value) / 100;
        this.applyShowdownSettings();
        writeProfileSetting('night-card-room-showdown-public-opacity',
          String(this.showdownPublicOpacity));
      });
      this.frameRateSelect.addEventListener('change', () => {
        this.applyFrameRate(Number(this.frameRateSelect.value), true);
      });
      this.fullscreenButton.addEventListener('click', () => this.toggleFullscreen());
      this.quitButton.addEventListener('click', () => this.quitGame());
      document.addEventListener('fullscreenchange', () => this.renderFullscreenButton());
      this.renderFullscreenButton();
      this.playerCountSelect.addEventListener('change', () => {
        this.onAction('setPlayers', Number(this.playerCountSelect.value));
      });
      this.applyBgmSettings();
      this.applyHandHintSettings();
      if (global.desktopWindow && global.desktopWindow.onFullscreenChange) {
        global.desktopWindow.onFullscreenChange(active =>
          this.renderFullscreenButton(active));
      }
      if (global.desktopWindow && global.desktopWindow.isFullscreen) {
        global.desktopWindow.isFullscreen().then(active =>
          this.renderFullscreenButton(active)).catch(() => {});
      }
    }

    setLogsEnabled(enabled) {
      this.logsEnabled = !!enabled;
      this.layout.classList.toggle('logs-hidden', !this.logsEnabled);
      this.logPanel.hidden = !this.logsEnabled;
      if (this.logToggleButton) {
        this.logToggleButton.textContent =
          '牌局日志：' + (this.logsEnabled ? '开' : '关');
        this.logToggleButton.classList.toggle('active', this.logsEnabled);
        this.logToggleButton.setAttribute(
          'aria-pressed',
          this.logsEnabled ? 'true' : 'false'
        );
      }
    }

    openSettings() {
      this.settingsModal.hidden = false;
      this.settingsButton.classList.add('active');
      this.settingsButton.setAttribute('aria-expanded', 'true');
      this.testPanel.style.display = 'none';
      this.testButton.classList.remove('active');
      this.testButton.setAttribute('aria-expanded', 'false');
      this.settingsClose.focus();
    }

    closeSettings() {
      this.settingsModal.hidden = true;
      this.settingsButton.classList.remove('active');
      this.settingsButton.setAttribute('aria-expanded', 'false');
    }

    applyFrameRate(value, persist) {
      this.frameRate = global.CasinoFrameRate ?
        global.CasinoFrameRate.set(value) :
        (Number(value) === 120 ? 120 : (Number(value) === 30 ? 30 : 60));
      if (this.frameRateSelect) {
        this.frameRateSelect.value = String(this.frameRate);
      }
      if (persist) {
        writeProfileSetting(
          'night-card-room-frame-rate', String(this.frameRate)
        );
      }
      return this.frameRate;
    }

    async quitGame() {
      const confirm = window.CasinoDesktopBehavior &&
        typeof window.CasinoDesktopBehavior.confirm === 'function' ?
        window.CasinoDesktopBehavior.confirm :
        async message => window.confirm(message);
      const accepted = await confirm(
        '确定退出方块K吗？当前桌面筹码会先按离桌规则结算。'
      );
      if (!accepted) return;
      this.quitButton.disabled = true;
      this.quitButton.textContent = '正在退出…';
      if (global.desktopWindow &&
          typeof global.desktopWindow.quitGame === 'function') {
        await global.desktopWindow.quitGame();
        return;
      }
      window.close();
      setTimeout(() => {
        if (window.closed) return;
        this.quitButton.disabled = false;
        this.quitButton.textContent = '请从桌面版退出';
      }, 220);
    }

    /* 切换本地档案后刷新测试菜单权限；也供自动化测试使用。 */
    setAdminEnabled(enabled) {
      this.adminEnabled = !!enabled;
      this.applyAdminVisibility();
      return this.adminEnabled;
    }

    applyAdminVisibility() {
      if (this.testButton) {
        this.testButton.hidden = !this.adminEnabled;
        this.testButton.style.display = this.adminEnabled ? '' : 'none';
        this.testButton.setAttribute(
          'aria-hidden', this.adminEnabled ? 'false' : 'true'
        );
      }
      if (this.testPanel) {
        this.testPanel.hidden = !this.adminEnabled;
        if (!this.adminEnabled) {
          this.testPanel.style.display = 'none';
          if (this.testButton) {
            this.testButton.classList.remove('active');
            this.testButton.setAttribute('aria-expanded', 'false');
          }
        }
      }
    }

    addTestChips(seat) {
      if (!this.adminEnabled) return;
      const game = global.__casinoGame;
      const player = game && game.players && game.players[seat];
      if (!player) return;
      player.chips += 500;
      if ('bankrupt' in player) player.bankrupt = false;
      if (typeof game.render === 'function') game.render();
    }

    restartTestGame() {
      if (!this.adminEnabled) return;
      const game = global.__casinoGame;
      if (!game) return;
      if (typeof game.action === 'function') game.action('restart');
      else if (typeof game.humanAction === 'function') game.humanAction('restart');
    }

    renderFullscreenButton(activeOverride) {
      if (!this.fullscreenButton) return;
      const active = typeof activeOverride === 'boolean'
        ? activeOverride : !!document.fullscreenElement;
      this.desktopFullscreen = active;
      this.fullscreenButton.textContent = active ? '退出全屏（F11）' : '全屏（F11）';
      this.fullscreenButton.classList.toggle('active', active);
    }

    async toggleFullscreen() {
      try {
        if (global.desktopWindow && global.desktopWindow.toggleFullscreen) {
          const active = await global.desktopWindow.toggleFullscreen();
          this.renderFullscreenButton(active);
        } else if (document.fullscreenElement) {
          await document.exitFullscreen();
        } else {
          await document.documentElement.requestFullscreen();
        }
      } catch (error) {
        // Electron 主进程仍可通过 F11 切换全屏。
      }
      this.renderFullscreenButton();
    }

    applyBgmSettings() {
      if (!this.bgmAudio) return;
      this.bgmAudio.volume = this.bgmVolume * this.masterVolume;
      if (this.bgmEnabled) {
        if (this.bgmAudio.paused) {
          const play = this.bgmAudio.play();
          if (play && play.catch) play.catch(() => {});
        }
      } else {
        this.bgmAudio.pause();
      }
      this.bgmSlider.value = String(Math.round(this.bgmVolume * 100));
      this.bgmVolumeValue.textContent = Math.round(this.bgmVolume * 100) + '%';
      this.masterSlider.value = String(Math.round(this.masterVolume * 100));
      this.masterVolumeValue.textContent = Math.round(this.masterVolume * 100) + '%';
      this.bgmToggle.textContent = '环境音乐：' + (this.bgmEnabled ? '开' : '关');
      this.bgmToggle.classList.toggle('on', this.bgmEnabled);
      this.bgmToggle.setAttribute('aria-pressed', this.bgmEnabled ? 'true' : 'false');
    }

    saveBgmSettings() {
      writeProfileSetting('five-card-draw-bgm-volume', String(this.bgmVolume));
      writeProfileSetting('five-card-draw-bgm-enabled', this.bgmEnabled ? '1' : '0');
      writeProfileSetting('five-card-draw-master-volume', String(this.masterVolume));
    }

    applyVoiceSettings() {
      if (!this.voiceToggle || !this.voiceSlider) return;
      this.voiceSlider.value = String(Math.round(this.voiceVolume * 100));
      this.voiceVolumeValue.textContent = Math.round(this.voiceVolume * 100) + '%';
      this.voiceToggle.textContent = '语音播报：' + (this.voiceEnabled ? '开' : '关');
      this.voiceToggle.classList.toggle('on', this.voiceEnabled);
      this.voiceToggle.setAttribute('aria-pressed', this.voiceEnabled ? 'true' : 'false');
    }

    saveVoiceSettings() {
      writeProfileSetting('five-card-draw-voice-enabled',
        this.voiceEnabled ? '1' : '0');
      writeProfileSetting('five-card-draw-voice-volume',
        String(this.voiceVolume));
    }

    applyCardBackDesign(key, persist) {
      if (!CARD_BACK_DESIGNS[key]) return;
      this.cardBackDesign = key;
      activeCardBackDesign = key;
      const file = cardBackFileFor(key, this.cardBackColor);
      document.documentElement.style.setProperty(
        '--card-back-image',
        'url("' + CARD_DIR + file + '")'
      );
      this.settingsPanel.querySelectorAll('.shared-back-option')
        .forEach(button => {
          const active = button.dataset.design === key;
          button.classList.toggle('selected', active);
          button.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      this.settingsPanel.querySelectorAll('.shared-back-color')
        .forEach(button => {
          const active = key === 'classic' &&
            button.dataset.color === this.cardBackColor;
          button.classList.toggle('selected', active);
          button.setAttribute('aria-pressed', active ? 'true' : 'false');
          button.disabled = key !== 'classic';
        });
      if (this.scene) {
        this.scene.querySelectorAll('img').forEach(image => {
          const source = image.getAttribute('src') || '';
          if (source.includes('card_back')) {
            image.src = CARD_DIR + file;
          }
        });
      }
      window.__sharedCardBackDesign = key;
      window.__sharedCardBackColor = this.cardBackColor;
      window.__sharedCardBackFile = file;
      if (persist) {
        writeProfileSetting('five-card-draw-card-back-design', key);
      }
    }

    applyCardBackColor(key, persist) {
      if (!CARD_BACK_COLORS[key]) return;
      this.cardBackColor = key;
      activeCardBackColor = key;
      this.applyCardBackDesign('classic', persist);
      if (persist) {
        writeProfileSetting('five-card-draw-card-back-color', key);
      }
    }

    ensureSeatVoiceProfiles(count) {
      const safeCount = Math.max(2, Math.min(10, Number(count) || 2));
      if (this.seatVoiceProfiles.length === safeCount) return;
      // 洗牌后轮流分配，同桌人数足够时六套声线都会出现，且每个座位固定一种。
      const choices = VOICE_PROFILES.slice();
      for (let index = choices.length - 1; index > 0; index--) {
        const swap = Math.floor(Math.random() * (index + 1));
        [choices[index], choices[swap]] = [choices[swap], choices[index]];
      }
      const assigned = [];
      while (assigned.length < safeCount) assigned.push(...choices);
      this.seatVoiceProfiles = assigned.slice(0, safeCount);
      window.__seatVoiceProfiles = this.seatVoiceProfiles.slice();
    }

    playVoice(action, cue) {
      if (!this.voiceAnnouncements || !this.voiceEnabled) return;
      const options = cue || {};
      const seat = Math.max(0, Number(options.seat) || 0);
      const seatCount = this.lastState && this.lastState.seats
        ? this.lastState.seats.length : seat + 1;
      this.ensureSeatVoiceProfiles(Math.max(seatCount, seat + 1));
      const profile = this.seatVoiceProfiles[seat] || VOICE_PROFILES[0];
      const amountPlan = voiceAmountPlan(action, options.amount);
      const assetName = amountPlan ? amountPlan.assetName : action;
      const pool = this.ensureVoicePool(profile, assetName) ||
        this.ensureVoicePool(profile, action);
      if (!pool || !pool.length) return;
      window.__voicePlays = (window.__voicePlays || 0) + 1;
      try {
        const variant = pool[Math.floor(Math.random() * pool.length)];
        const audio = variant.cloneNode();
        const intensity = voiceIntensity(action, options);
        const emotion = options.emotion || (action === 'allin' ? 'excited' : 'neutral');
        audio.volume = Math.max(0, Math.min(1,
          this.voiceVolume * this.masterVolume *
          (.88 + Math.random() * .06 + intensity * .22)
        ));
        // 情绪只改变力度，不再拖慢语速；All-in 反而要更短促有力。
        audio.playbackRate = Math.max(.97, Math.min(1.05,
          (action === 'allin' ? 1.01 : .975) + Math.random() * .03
        ));
        audio.preservesPitch = true;
        window.__lastVoiceCue = {
          action,
          assetName,
          amount: Math.round(Number(options.amount) || 0),
          variant: pool.indexOf(variant) + 1,
          seat,
          profile,
          emotion,
          intensity,
          playbackRate: audio.playbackRate,
        };
        const play = audio.play();
        if (play && play.catch) play.catch(() => {});
      } catch (error) { /* 浏览器可能禁止未交互音频 */ }
    }

    ensureVoicePool(profile, assetName) {
      if (!assetName) return null;
      this.voiceAudios[profile] = this.voiceAudios[profile] || {};
      const bank = this.voiceAudios[profile];
      if (bank[assetName]) return bank[assetName];
      const amountMatch = assetName.match(/^(bet|raise)-(\d+)$/);
      const amountValue = amountMatch ? Number(amountMatch[2]) : 0;
      const count = amountMatch
        ? (VOICE_AMOUNT_VALUES.includes(amountValue)
          ? (VOICE_AMOUNT_VARIANTS[amountMatch[1]] || 1)
          : 1)
        : (VOICE_ACTION_VARIANTS[assetName] || 1);
      const pool = [];
      for (let index = 1; index <= count; index++) {
        const suffix = index === 1 ? '' : '-' + index;
        const audio = new Audio(
          VOICE_ROOT + profile + '/' + assetName + suffix + '.mp3'
        );
        audio.preload = 'auto';
        pool.push(audio);
      }
      bank[assetName] = pool;
      return pool;
    }

    /* 荷官用固定声线：先报赢家编号，再报具体牌型。 */
    playDealerHandVoice(evaluation, seat, playerName) {
      if (!this.voiceEnabled) return;
      const key = dealerDetailKey(evaluation);
      const playerNumber = Math.max(1, Number(seat) + 1);
      const introKey = winnerIntroKey(playerName, seat);
      let introBase = this.dealerDetailAudios[introKey];
      if (!introBase) {
        introBase = new Audio(DEALER_DETAIL_DIR + introKey + '.mp3');
        introBase.preload = 'auto';
        this.dealerDetailAudios[introKey] = introBase;
      }
      let detailBase = this.dealerDetailAudios[key];
      if (!detailBase && key) {
        const fallbackName = DEALER_HAND_SOUNDS[evaluation.name];
        const detailPath = key === 'straight-4' && fallbackName
          ? '../../assets/audio/voice/neural/dealer/' + fallbackName + '.mp3'
          : DEALER_DETAIL_DIR + key + '.mp3';
        detailBase = new Audio(detailPath);
        detailBase.preload = 'auto';
        this.dealerDetailAudios[key] = detailBase;
      }
      if (!this.dealerWinnerAudio || !introBase || !detailBase) return;
      try {
        const winner = this.dealerWinnerAudio.cloneNode();
        const intro = introBase.cloneNode();
        const detail = detailBase.cloneNode();
        const volume = Math.max(0, Math.min(1,
          this.voiceVolume * this.masterVolume * .94
        ));
        winner.volume = volume;
        intro.volume = volume;
        detail.volume = volume;
        winner.preservesPitch = true;
        intro.preservesPitch = true;
        detail.preservesPitch = true;
        intro.addEventListener('ended', () => {
          setTimeout(() => {
            const play = detail.play();
            if (play && play.catch) play.catch(() => {});
          }, 120);
        }, { once: true });
        winner.addEventListener('ended', () => {
          const play = intro.play();
          if (play && play.catch) play.catch(() => {});
        }, { once: true });
        const play = winner.play();
        if (play && play.catch) play.catch(() => {});
        window.__dealerHandAnnouncement = {
          playerNumber,
          playerName: playerName || '',
          key,
          name: evaluation && evaluation.name,
          winnerSource: this.dealerWinnerAudio.getAttribute('src') ||
            this.dealerWinnerAudio.src,
        };
        window.__dealerVoiceSequence =
          (window.__dealerVoiceSequence || []).concat([
            this.dealerWinnerAudio.getAttribute('src') ||
              this.dealerWinnerAudio.src,
            introBase.getAttribute('src') || introBase.src,
            detailBase.getAttribute('src') || detailBase.src,
          ]);
      } catch (error) { /* 浏览器可能禁止未交互音频 */ }
    }

    applyHandHintSettings() {
      if (!this.handHintsToggle) return;
      this.handHintsToggle.textContent =
        '牌型提示：' + (this.showHandHints ? '开' : '关');
      this.handHintsToggle.classList.toggle('on', this.showHandHints);
      this.handHintsToggle.setAttribute(
        'aria-pressed',
        this.showHandHints ? 'true' : 'false'
      );
    }

    applyShowdownSettings() {
      const opacity = Math.max(.1, Math.min(1,
        Number(this.showdownPublicOpacity) || .55));
      this.showdownPublicOpacity = opacity;
      document.documentElement.style.setProperty(
        '--showdown-public-opacity',
        String(opacity)
      );
      if (this.showdownOpacitySlider) {
        this.showdownOpacitySlider.value = String(Math.round(opacity * 100));
      }
      if (this.showdownOpacityValue) {
        this.showdownOpacityValue.textContent = Math.round(opacity * 100) + '%';
      }
    }

    sipDrink() {
      const now = Date.now();
      if (this.drinkBusy || now < this.drinkCooldownUntil) return;
      this.drinkBusy = true;
      this.drinkCooldownUntil = now + 2500;
      this.drink.classList.add('drinking');
      try {
        const audio = this.drinkAudio.cloneNode();
        audio.volume = .42 * this.masterVolume;
        const play = audio.play();
        if (play && play.catch) play.catch(() => {});
      } catch (error) { /* 浏览器可能禁止未交互音频 */ }
      setTimeout(() => {
        this.drink.classList.remove('drinking');
        this.drinkBusy = false;
        this.drinkLabel.textContent = '冷却中…';
        setTimeout(() => {
          if (Date.now() >= this.drinkCooldownUntil) {
            this.drinkLabel.textContent = '再喝一口';
          }
        }, Math.max(0, this.drinkCooldownUntil - Date.now()));
      }, 850);
    }

    playDeal() {
      const base = this.dealAudios[Math.floor(Math.random() * this.dealAudios.length)];
      try {
        const audio = base.cloneNode();
        audio.volume = .32 * this.masterVolume;
        audio.playbackRate = .96 + Math.random() * .08;
        const play = audio.play();
        if (play && play.catch) play.catch(() => {});
      } catch (error) { /* 忽略自动播放限制 */ }
    }

    /* 每手第一张牌飞出前先让荷官洗牌，避免洗牌声与发牌声重叠。 */
    playShuffleLead() {
      window.__texasShufflePlays = (window.__texasShufflePlays || 0) + 1;
      let waitMs = window.__SMOKE__ ? 1 : 850;
      try {
        const audio = this.shuffleAudio.cloneNode();
        audio.volume = .38 * this.masterVolume;
        audio.playbackRate = .97 + Math.random() * .04;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          waitMs = Math.min(1400, Math.max(700, audio.duration * 680));
        }
        const play = audio.play();
        if (play && play.catch) play.catch(() => {});
      } catch (error) { /* 忽略自动播放限制 */ }
      return waitMs;
    }

    /*
     * 牌叠转向目标时沿浅弧抬升，并在接近目标角度时轻微过冲再回正。
     * 这里用 Web Animations 单独绘帧，避免 CSS transition 把转向压成直线。
     */
    animateDeckCurve(aimAngle, duration) {
      const targetAngle = normalizeAngle(aimAngle);
      if (!this.deck) return Promise.resolve(targetAngle);
      const startAngle = Number.isFinite(this.deckAimAngle) ?
        this.deckAimAngle : 0;
      const turnDelta = normalizeAngle(targetAngle - startAngle);
      const endAngle = startAngle + turnDelta;
      const direction = Math.sign(turnDelta) || 1;
      const reducedMotion = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const turnDuration = reducedMotion ? 1 :
        Math.max(window.__SMOKE__ ? 8 : 80, Number(duration) || 150);
      const curveX = Math.min(14, 5 + Math.abs(turnDelta) * .035) * direction;
      const lift = Math.min(12, 5 + Math.abs(turnDelta) * .025);
      const overshoot = Math.min(7, 1.5 + Math.abs(turnDelta) * .045) * direction;
      const base = 'translate(-50%, -50%)';
      const finalTransform =
        base + ' rotate(' + endAngle.toFixed(1) + 'deg)';

      this.deck.dataset.dealSettled = 'false';
      this.deck.dataset.curveSettled = 'false';
      this.deck.classList.add('deck-curving');
      window.__deckCurveSeen = true;
      window.__deckCurveTurns = window.__deckCurveTurns || [];
      window.__deckCurveTurns.push({
        startAngle: Math.round(startAngle),
        aimAngle: Math.round(targetAngle),
        curveX: Math.round(curveX),
        curveY: -Math.round(lift),
        duration: turnDuration,
      });

      const settle = () => {
        this.deck.style.transform = finalTransform;
        this.deck.dataset.aimAngle = String(Math.round(targetAngle));
        this.deck.dataset.curveSettled = 'true';
        this.deck.classList.remove('deck-curving');
        this.deckAimAngle = endAngle;
      };

      if (typeof this.deck.animate !== 'function') {
        settle();
        return Promise.resolve(targetAngle);
      }

      const animation = this.deck.animate([
        {
          offset: 0,
          transform: base + ' translate(0, 0) rotate(' +
            startAngle.toFixed(1) + 'deg) scale(1)',
          filter: 'drop-shadow(0 4px 5px rgba(0, 0, 0, .5))',
        },
        {
          offset: .22,
          transform: base + ' translate(' + (curveX * .36).toFixed(2) +
            'px, ' + (-lift * .78).toFixed(2) + 'px) rotate(' +
            (startAngle + turnDelta * .18).toFixed(1) + 'deg) scale(1.035)',
          filter: 'drop-shadow(0 8px 9px rgba(0, 0, 0, .46))',
        },
        {
          offset: .58,
          transform: base + ' translate(' + curveX.toFixed(2) +
            'px, ' + (-lift).toFixed(2) + 'px) rotate(' +
            (startAngle + turnDelta * .64).toFixed(1) + 'deg) scale(1.05)',
          filter: 'drop-shadow(0 10px 12px rgba(0, 0, 0, .42))',
        },
        {
          offset: .82,
          transform: base + ' translate(' + (curveX * .34).toFixed(2) +
            'px, ' + (-lift * .32).toFixed(2) + 'px) rotate(' +
            (endAngle + overshoot).toFixed(1) + 'deg) scale(1.025)',
          filter: 'drop-shadow(0 7px 9px rgba(0, 0, 0, .46))',
        },
        {
          offset: 1,
          transform: finalTransform + ' scale(1)',
          filter: 'drop-shadow(0 4px 5px rgba(0, 0, 0, .5))',
        },
      ], {
        duration: turnDuration,
        easing: 'linear',
      });

      return new Promise(resolve => {
        animation.onfinish = () => {
          animation.oncancel = null;
          try {
            if (typeof animation.commitStyles === 'function') {
              animation.commitStyles();
            }
          } catch (error) { /* 旧 Chromium 可能不支持提交动画样式 */ }
          animation.cancel();
          settle();
          resolve(targetAngle);
        };
        animation.oncancel = () => {
          settle();
          resolve(targetAngle);
        };
      });
    }

    toggleStatusCard(force) {
      if (!this.texasLayout || !this.statusCard) return;
      const next = typeof force === 'boolean' ? force : !this.statusExpanded;
      this.statusExpanded = next;
      this.statusCard.classList.toggle('dealer-expanded', next);
      this.statusCard.setAttribute('aria-hidden', next ? 'false' : 'true');
      this.dealerNpc.setAttribute('aria-expanded', next ? 'true' : 'false');
      if (this.hint) this.hint.classList.toggle('dealer-status-open', next);
      if (next) this.clearDealerReminder(false);
    }

    clearDealerReminder(resetSequence) {
      if (this.dealerReminderHideTimer) {
        clearTimeout(this.dealerReminderHideTimer);
        this.dealerReminderHideTimer = null;
      }
      if (this.dealerReminderAudio) {
        this.dealerReminderAudio.pause();
        this.dealerReminderAudio.currentTime = 0;
        this.dealerReminderAudio = null;
      }
      if (this.dealerReminder) {
        this.dealerReminder.hidden = true;
        this.dealerReminder.textContent = '';
        this.dealerReminder.classList.remove('urgent');
      }
      if (resetSequence) this.lastTurnReminderSecond = 0;
    }

    showDealerTurnReminder(seconds) {
      if (!this.dealerReminder || ![10, 5].includes(seconds) ||
          this.lastTurnReminderSecond === seconds) {
        return;
      }
      this.lastTurnReminderSecond = seconds;
      this.dealerReminder.textContent = seconds === 5
        ? '最后 5 秒，请立即行动'
        : '还有 10 秒，请尽快决定';
      this.dealerReminder.classList.toggle('urgent', seconds === 5);
      this.dealerReminder.hidden = false;
      if (this.dealerReminderHideTimer) {
        clearTimeout(this.dealerReminderHideTimer);
      }
      if (seconds === 10) {
        this.dealerReminderHideTimer = setTimeout(() => {
          if (this.dealerReminder) this.dealerReminder.hidden = true;
        }, 2800);
      }
      global.__dealerTurnReminders = global.__dealerTurnReminders || [];
      global.__dealerTurnReminders.push(seconds);
      if (this.voiceEnabled && this.voiceAnnouncements) {
        if (this.dealerReminderAudio) this.dealerReminderAudio.pause();
        const audio = new Audio(VOICE_ROOT + 'dealer/timer-' + seconds + '.mp3');
        audio.volume = Math.max(0, Math.min(1,
          this.voiceVolume * this.masterVolume));
        this.dealerReminderAudio = audio;
        const play = audio.play();
        if (play && play.catch) play.catch(() => {});
      }
    }

    clearHumanTurnClock() {
      if (this.humanTurnTimer) {
        clearTimeout(this.humanTurnTimer);
        this.humanTurnTimer = null;
      }
      if (this.humanTurnInterval) {
        clearInterval(this.humanTurnInterval);
        this.humanTurnInterval = null;
      }
      this.humanTurnDeadline = 0;
      this.humanTurnKey = '';
      this.clearDealerReminder(true);
      if (this.turnClock) {
        this.turnClock.hidden = true;
        this.turnClock.classList.remove('warning');
        this.turnClock.textContent = '';
      }
    }

    updateHumanTurnClock() {
      if (!this.turnClock || !this.humanTurnDeadline) return;
      const remaining = Math.max(
        0, Math.ceil((this.humanTurnDeadline - Date.now()) / 1000)
      );
      this.turnClock.hidden = false;
      this.turnClock.classList.toggle('warning', remaining <= 5);
      this.turnClock.textContent = remaining <= 5
        ? remaining + ' 秒后自动行动'
        : '思考时间 ' + remaining + ' 秒';
      this.turnClock.dataset.seconds = String(remaining);
      this.showDealerTurnReminder(remaining);
    }

    startHumanTurnClock(turnKey) {
      this.clearHumanTurnClock();
      const limitMs = 30000;
      this.humanTurnDeadline = Date.now() + limitMs;
      this.humanTurnKey = turnKey;
      this.updateHumanTurnClock();
      this.humanTurnInterval = setInterval(
        () => this.updateHumanTurnClock(), 250
      );
      if (!window.__SMOKE__) {
        this.humanTurnTimer = setTimeout(() => {
          this.turnClock.textContent = '思考超时，自动行动';
          global.__humanTurnTimeouts =
            (global.__humanTurnTimeouts || 0) + 1;
          this.onAction('timeout');
        }, limitMs);
      }
    }

    syncHumanTurnClock(state, activeSeat, humanTurnStarted) {
      if (!this.texasLayout) return;
      const humanTurn = activeSeat === 0 &&
        ['preflop', 'flop', 'turn', 'river'].includes(state.phase) &&
        !!(state.seats && state.seats[0]) &&
        !state.seats[0].folded && !state.seats[0].allIn;
      if (!humanTurn) {
        if (this.humanTurnDeadline) this.clearHumanTurnClock();
        return;
      }
      const turnKey = [
        state.handNumber,
        state.phase,
        state.currentBet,
        state.seats[0].chips,
      ].join(':');
      if (humanTurnStarted || !this.humanTurnDeadline ||
          this.humanTurnKey !== turnKey) {
        this.startHumanTurnClock(turnKey);
      } else {
        this.updateHumanTurnClock();
      }
    }

    setTurnClockForTest(seconds) {
      if (!this.turnClock) return false;
      const value = Math.max(1, Number(seconds) || 1);
      if (this.humanTurnTimer) clearTimeout(this.humanTurnTimer);
      if (this.humanTurnInterval) clearInterval(this.humanTurnInterval);
      this.humanTurnDeadline = Date.now() + value * 1000;
      this.humanTurnKey = 'test:' + value;
      this.clearDealerReminder(true);
      this.updateHumanTurnClock();
      this.humanTurnInterval = setInterval(
        () => this.updateHumanTurnClock(), 100
      );
      this.humanTurnTimer = setTimeout(() => {
        global.__humanTurnTimeouts =
          (global.__humanTurnTimeouts || 0) + 1;
        this.onAction('timeout');
      }, value * 1000);
      return true;
    }

    showPotQuickView() {
      if (!this.texasLayout || !this.potQuickView || !this.chipPile) return;
      const pot = Math.max(0, Number(this.lastState && this.lastState.pot) || 0);
      if (!pot) return;
      const sceneRect = this.scene.getBoundingClientRect();
      const dealerRect = this.dealerDisc.getBoundingClientRect();
      this.potQuickView.textContent = '底池 ' + pot;
      this.potQuickView.style.left =
        (dealerRect.left + dealerRect.width / 2 - sceneRect.left) + 'px';
      this.potQuickView.style.top =
        (dealerRect.top - sceneRect.top - 7) + 'px';
      this.potQuickView.classList.remove('visible');
      void this.potQuickView.offsetWidth;
      this.potQuickView.classList.add('visible');
      if (this.potQuickTimeout) clearTimeout(this.potQuickTimeout);
      this.potQuickTimeout = setTimeout(() => {
        this.potQuickView.classList.remove('visible');
        this.potQuickTimeout = null;
      }, window.__SMOKE__ ? 320 : 1500);
      global.__potQuickViews = (global.__potQuickViews || 0) + 1;
    }

    togglePlayerActionMenu(force) {
      if (!this.texasLayout || !this.actions) return;
      const next = typeof force === 'boolean' ? force : !this.playerActionMenuOpen;
      this.playerActionMenuOpen = next && this.playerActionsAvailable;
      this.actions.classList.toggle('player-menu-open', this.playerActionMenuOpen);
      this.humanSeat.setAttribute(
        'aria-expanded', this.playerActionMenuOpen ? 'true' : 'false'
      );
    }

    setPeekAllHands(force) {
      if (!this.adminEnabled) return false;
      const next = typeof force === 'boolean' ? force : !this.peekAllHands;
      this.peekAllHands = next;
      this.peekHandsButton.textContent = next ? '透视：开' : '透视：关';
      this.peekHandsButton.classList.toggle('active', next);
      this.peekHandsButton.setAttribute('aria-pressed', next ? 'true' : 'false');
      if (this.lastState) this.render(this.lastState);
      return next;
    }

    setFutureWinnerEnabled(force) {
      if (!this.adminEnabled) return false;
      const next = typeof force === 'boolean' ? force : !this.futureWinnerEnabled;
      this.futureWinnerEnabled = next;
      this.futureWinnerButton.textContent = next ? '预知：开' : '预知：关';
      this.futureWinnerButton.classList.toggle('active', next);
      this.futureWinnerButton.setAttribute('aria-pressed', next ? 'true' : 'false');
      if (this.lastState) this.render(this.lastState);
      return next;
    }

    submitPlayerAction(action, value) {
      // 玩家做出选择后直接收起头像菜单，桌面只保留动作结果。
      this.clearHumanTurnClock();
      this.togglePlayerActionMenu(false);
      this.onAction(action, value);
    }

    collectDealJobs(state) {
      if (!this.animateDeals || !this.showDealer || !this.dealerDisc) return [];
      const community = state.community || [];
      const seats = state.seats || [];
      const handChanged = state.handNumber !== this.lastDealHand;
      const communityAdded = !handChanged &&
        community.length > this.lastCommunityCount;
      const jobs = [];

      if (handChanged && state.phase === 'preflop') {
        const dealer = Number.isInteger(state.dealer) && state.dealer >= 0 ?
          state.dealer : 0;
        const order = [];
        for (let step = 1; step <= seats.length; step++) {
          const seat = (dealer + step) % seats.length;
          if (!seats[seat].folded && (seats[seat].cards || []).length) {
            order.push(seat);
          }
        }
        for (let cardIndex = 0; cardIndex < 2; cardIndex++) {
          order.forEach(seat => {
            if ((seats[seat].cards || [])[cardIndex]) {
              jobs.push({ kind: 'hole', seat, cardIndex });
            }
          });
        }
      } else if (communityAdded) {
        let cursor = this.lastCommunityCount;
        const addBurn = () => jobs.push({ kind: 'burn' });
        const addCommunity = end => {
          for (let cardIndex = cursor; cardIndex < end; cardIndex++) {
            jobs.push({ kind: 'community', cardIndex });
          }
        };
        // 德州每次发翻牌、转牌和河牌之前，荷官都先烧一张暗牌。
        if (cursor < 3 && community.length >= 3) {
          addBurn();
          jobs.push({ kind: 'community-batch', cardIndexes: [0, 1, 2] });
          cursor = 3;
        }
        if (cursor < 4 && community.length >= 4) {
          addBurn();
          addCommunity(4);
          cursor = 4;
        }
        if (cursor < 5 && community.length >= 5) {
          addBurn();
          addCommunity(5);
        }
      }

      if (state.handNumber != null) this.lastDealHand = state.handNumber;
      this.lastCommunityCount = community.length;
      return jobs;
    }

    dealTargetNode(job) {
      if (job.kind === 'community') {
        return this.communityCards.querySelectorAll('img')[job.cardIndex] || null;
      }
      if (job.seat === 0) {
        const slot = this.playerHand.querySelectorAll('.shared-card-slot')[job.cardIndex];
        return slot ? slot.querySelector('img') : null;
      }
      const seat = this.scene.querySelector(
        '.shared-table-hole-cards[data-seat="' + job.seat + '"] .shared-mini-cards'
      );
      return seat ? (seat.querySelectorAll('img')[job.cardIndex] || null) : null;
    }

    animateDealJobs(state) {
      const handChanged = state.handNumber !== this.lastDealHand;
      const jobs = this.collectDealJobs(state);
      if (!jobs.length) return false;
      if (handChanged && this.texasLayout) this.toggleStatusCard(false);
      const sceneRect = this.scene.getBoundingClientRect();
      const dealerRect = this.dealerDisc.getBoundingClientRect();
      const prepared = jobs.map((job, index) => {
        const burn = job.kind === 'burn';
        const batch = job.kind === 'community-batch';
        const target = burn || batch ? null : this.dealTargetNode(job);
        const targets = batch
          ? [...this.communityCards.querySelectorAll('img')].slice(0, 3)
          : [];
        if (!burn && !batch && !target) return null;
        if (batch && targets.length !== 3) return null;
        const rect = burn ?
          this.discardPile.getBoundingClientRect() :
          (batch ? this.communityCards.getBoundingClientRect() :
            target.getBoundingClientRect());
        if (!rect.width || !rect.height) return null;
        return { job, target, targets, targetRect: rect, index };
      }).filter(Boolean);
      if (!prepared.length) return false;

      prepared.forEach(item => {
        if (item.target) item.target.style.visibility = 'hidden';
        item.targets.forEach(target => {
          target.style.visibility = 'hidden';
        });
      });
      this.dealAnimationActive = true;
      this.actions.classList.add('dealing');
      this.dealerNpc.classList.add('dealing');
      const fast = !!window.__SMOKE__;
      const speed = Math.max(1, Number(window.__casinoTestSpeed) || 1);
      const duration = fast ? 36 : Math.max(140, Math.round(560 / speed));
      const gap = fast ? 8 : Math.max(36, Math.round(210 / speed));
      const startX = dealerRect.left + dealerRect.width / 2 - sceneRect.left;
      const startY = dealerRect.top + dealerRect.height / 2 - sceneRect.top;
      const shuffleLead = handChanged && state.phase === 'preflop' ?
        this.playShuffleLead() : 0;

      this.dealAnimationPromise = new Promise(resolve => {
        let started = 0;
        let landed = 0;
        const finish = () => {
          this.dealAnimationActive = false;
          this.actions.classList.remove('dealing');
          this.dealerNpc.classList.remove('dealing');
          if (this.deck) {
            this.deck.style.transform = 'translate(-50%, -50%) rotate(0deg)';
            this.deck.dataset.aimAngle = '0';
            this.deck.dataset.dealSettled = 'true';
            this.deck.dataset.curveSettled = 'true';
            this.deck.classList.remove('deck-curving');
            this.deckAimAngle = 0;
          }
          resolve();
        };
        const launchNext = () => {
          if (started >= prepared.length) return;
          const item = prepared[started++];
          if (item.job.kind === 'community-batch') {
            const targetX = item.targetRect.left + item.targetRect.width / 2 -
              sceneRect.left;
            const targetY = item.targetRect.top + item.targetRect.height / 2 -
              sceneRect.top;
            const dx = targetX - startX;
            const dy = targetY - startY;
            const aimAngle = normalizeAngle(
              Math.atan2(dy, dx) * 180 / Math.PI + 90
            );
            if (this.deck) {
              this.deck.dataset.lastAimAngle = String(Math.round(aimAngle));
              this.deck.dataset.dealSettled = 'false';
            }
            const group = el('div', 'shared-flop-flight-group');
            group.style.left = startX + 'px';
            group.style.top = startY + 'px';
            item.targets.forEach((target, cardIndex) => {
              const back = el('span', 'shared-flop-back-card');
              back.style.left = (cardIndex * 3) + 'px';
              back.style.top = (cardIndex * 4) + 'px';
              back.style.zIndex = String(cardIndex + 1);
              back.style.backgroundImage =
                'url("' + CARD_DIR + cardBackFile() + '")';
              back.style.filter = 'var(--card-back-filter, none)';
              group.appendChild(back);
            });
            this.scene.appendChild(group);
            this.playDeal();
            window.__sharedDealAnimations =
              (window.__sharedDealAnimations || 0) + 3;
            window.__flopBatchAnimations =
              (window.__flopBatchAnimations || 0) + 1;
            this.dealerDisc.animate([
              { transform: 'scale(1)' },
              { transform: 'scale(.86) translateY(-4px)' },
              { transform: 'scale(1)' },
            ], { duration: Math.min(220, duration), easing: 'ease-out' });
            const turnDuration = fast ? 8 :
              Math.max(90, Math.round(165 / speed));
            const releaseDelay = fast ? 0 :
              Math.max(14, Math.round(28 / speed));
            const flightDuration = fast ? 70 :
              Math.max(320, Math.round(720 / speed));
            const spreadDuration = fast ? 80 :
              Math.max(240, Math.round(340 / speed));
            this.animateDeckCurve(aimAngle, turnDuration).then(() => {
              const release = () => {
                const flight = group.animate([
                  {
                    transform: 'translate(-50%, -50%) rotate(' +
                      (aimAngle + 5) + 'deg) scale(.86)',
                  },
                  {
                    offset: .62,
                    transform: 'translate(-50%, calc(-50% - 54px)) translate(' +
                      (dx * .62) + 'px, ' + (dy * .62) + 'px) rotate(' +
                      (aimAngle * .25) + 'deg) scale(1)',
                  },
                  {
                    transform: 'translate(-50%, -50%) translate(' +
                      dx + 'px, ' + dy + 'px) rotate(0deg) scale(.9)',
                  },
                ], {
                  duration: flightDuration,
                  easing: 'cubic-bezier(.18, .76, .3, 1)',
                  fill: 'forwards',
                });
                flight.onfinish = () => {
                  group.remove();
                  item.targets.forEach(target => {
                    target.style.visibility = '';
                    const targetRect = target.getBoundingClientRect();
                    const stackDx = targetX - (targetRect.left +
                      targetRect.width / 2 - sceneRect.left);
                    const stackDy = targetY - (targetRect.top +
                      targetRect.height / 2 - sceneRect.top);
                    target.classList.add('shared-flop-flipping');
                    const flip = target.animate([
                      {
                        opacity: .82,
                        transform: 'translate(' + stackDx + 'px, ' +
                          stackDy + 'px) rotateY(90deg) scale(.84)',
                      },
                      {
                        offset: .46,
                        opacity: 1,
                        transform: 'translate(' + stackDx * .72 + 'px, ' +
                          stackDy * .72 + 'px) rotateY(0deg) scale(.96)',
                      },
                      {
                        opacity: 1,
                        transform: 'none',
                      },
                    ], {
                      duration: spreadDuration,
                      easing: 'cubic-bezier(.2, .72, .3, 1)',
                      fill: 'both',
                    });
                    flip.onfinish = () => {
                      target.classList.remove('shared-flop-flipping');
                      flip.cancel();
                    };
                  });
                  landed += 1;
                  if (landed === prepared.length) finish();
                };
              };
              if (fast) release();
              else setTimeout(release, releaseDelay);
            });
            if (started < prepared.length) {
              setTimeout(
                launchNext,
                Math.max(
                  fast ? 20 : gap,
                  turnDuration + releaseDelay + flightDuration + spreadDuration
                )
              );
            }
            return;
          }
          const targetX = item.targetRect.left + item.targetRect.width / 2 - sceneRect.left;
          const targetY = item.targetRect.top + item.targetRect.height / 2 - sceneRect.top;
          const dx = targetX - startX;
          const dy = targetY - startY;
          const aimAngle = normalizeAngle(
            Math.atan2(dy, dx) * 180 / Math.PI + 90
          );
          if (this.deck) {
            this.deck.dataset.lastAimAngle = String(Math.round(aimAngle));
            this.deck.dataset.dealSettled = 'false';
          }
          window.__lastDealAimAngle = Math.round(aimAngle);
          window.__dealAimAngles = window.__dealAimAngles || [];
          window.__dealAimAngles.push(Math.round(aimAngle));
          const targetPoint = [
            targetX / sceneRect.width * 100,
            targetY / sceneRect.height * 100,
          ];
          const felt = this.scene.querySelector('.casino-felt')
            ?.getBoundingClientRect();
          const tableCenter = felt ? [
            (felt.left + felt.width / 2 - sceneRect.left) /
              sceneRect.width * 100,
            (felt.top + felt.height / 2 - sceneRect.top) /
              sceneRect.height * 100,
          ] : [50, 50];
          const handAngle = item.job.kind === 'hole' ?
            radialHandAngle(targetPoint, tableCenter) : 0;
          const isTableHoleCard = item.job.kind === 'hole' && item.job.seat !== 0;
          const localRotationMatch = /rotate\(([-\d.]+)deg\)/
            .exec((item.target && item.target.style.transform) || '');
          const localRotation = localRotationMatch
            ? Number(localRotationMatch[1])
            : 0;
          /*
           * 桌面小牌只有 32×45，飞牌基础尺寸是 54×76。
           * 末端必须按真实目标尺寸缩小，并用目标牌自身的扇角收尾。
           */
          const landingScale = isTableHoleCard
            ? Math.min(
              item.targetRect.width / 54,
              item.targetRect.height / 76
            )
            : .82;
          if (isTableHoleCard) {
            window.__miniCardFlightScales =
              window.__miniCardFlightScales || [];
            window.__miniCardFlightScales.push({
              scale: landingScale,
              expected: Math.min(
                item.targetRect.width / 54,
                item.targetRect.height / 76
              ),
            });
          }
          const approachScale = landingScale +
            (Math.max(.96, landingScale) - landingScale) * .45;
          const source = item.job.kind === 'burn' ?
            CARD_DIR + cardBackFile() : (item.target.currentSrc || item.target.src);
          const release = () => {
            const flying = el('div', 'shared-flying-card');
            flying.style.left = startX + 'px';
            flying.style.top = startY + 'px';
            flying.style.backgroundImage = 'url("' + source + '")';
            if (source.includes('card_back')) {
              flying.style.filter = 'var(--card-back-filter, none)';
            }
            this.scene.appendChild(flying);
            this.playDeal();
            window.__sharedDealAnimations = (window.__sharedDealAnimations || 0) + 1;
            this.dealerDisc.animate([
              { transform: 'scale(1)' },
              { transform: 'scale(.88) translateY(-3px)' },
              { transform: 'scale(1)' },
            ], { duration: Math.min(180, duration), easing: 'ease-out' });
            const startRotate = aimAngle + (item.index % 2 ? -4 : 4);
            const endRotate = handAngle + (item.job.kind === 'hole' ?
              (isTableHoleCard
                ? localRotation
                : ((item.index % 3) - 1) * 2) : 0);
            const animation = flying.animate([
              {
                opacity: 0,
                transform: 'translate(-50%, -50%) rotate(' +
                  startRotate + 'deg) scale(.82)',
              },
              {
                opacity: 1,
                offset: .12,
                transform: 'translate(-50%, -50%) rotate(' +
                  (startRotate * .55) + 'deg) scale(.9)',
              },
              {
                opacity: 1,
                offset: .72,
                transform: 'translate(-50%, -50%) translate(' +
                  (dx * .72) + 'px, ' + (dy * .62 - 54) + 'px) rotate(' +
                  (startRotate * .2 + endRotate * .8) + 'deg) scale(' +
                  approachScale.toFixed(3) + ')',
              },
              {
                opacity: 1,
                transform: 'translate(-50%, -50%) translate(' + dx + 'px, ' +
                  dy + 'px) rotate(' + endRotate + 'deg) scale(' +
                  landingScale.toFixed(3) + ')',
              },
            ], {
              duration,
              easing: 'cubic-bezier(.18, .76, .3, 1)',
              fill: 'forwards',
            });
            const land = () => {
              flying.remove();
              if (item.job.kind === 'burn') {
                this.addSharedDiscardCard();
                window.__sharedBurnCards = (window.__sharedBurnCards || 0) + 1;
              } else {
                item.target.style.visibility = '';
                // 桌面小牌已经按目标尺寸和角度飞到终点，不再叠加入场缩放。
                if (!isTableHoleCard) {
                  item.target.classList.add('shared-dealt-landed');
                  setTimeout(() =>
                    item.target.classList.remove('shared-dealt-landed'), 180);
                }
              }
              landed += 1;
              if (landed === prepared.length) finish();
            };
            animation.onfinish = land;
          };
          const turnDuration = fast ? 8 :
            Math.max(90, Math.round(165 / speed));
          const releaseDelay = fast ? 0 :
            Math.max(14, Math.round(28 / speed));
          // 牌叠先沿曲线完成瞄准，再释放飞牌。
          this.animateDeckCurve(aimAngle, turnDuration).then(() => {
            if (fast) release();
            else setTimeout(release, releaseDelay);
          });
          if (started < prepared.length) {
            setTimeout(
              launchNext,
              Math.max(fast ? 20 : gap, turnDuration + releaseDelay)
            );
          }
        };
        if (shuffleLead > 0) setTimeout(launchNext, shuffleLead);
        else launchNext();
      });
      return true;
    }

    maybeAnimateShowdown(state) {
      if (!this.animateShowdowns || state.phase !== 'settled' ||
          !state.result || state.handNumber == null ||
          state.handNumber === this.lastShowdownHand ||
          state.handNumber === this.pendingShowdownHand) return false;
      const Cards = global.CasinoCards;
      if (!Cards || typeof Cards.best5Of7 !== 'function' ||
          typeof Cards.compareEvaluations !== 'function') return false;
      const contenders = (state.seats || []).map(seat => {
        const cards = (seat.cards || []).map(entryCard).filter(Boolean);
        if (seat.folded || cards.length < 7) return null;
        const evaluation = Cards.best5Of7(cards);
        if (!evaluation) return null;
        evaluation.cards = sortShowdownCards(evaluation.cards);
        return {
          seat: seat.index == null ? state.seats.indexOf(seat) : seat.index,
          name: seat.name || '玩家',
          cards,
          hole: cards.slice(0, 2),
          evaluation,
        };
      }).filter(Boolean);
      if (contenders.length < 2) {
        this.lastShowdownHand = state.handNumber;
        this.pendingShowdownHand = state.handNumber;
        this.showdownAnimationActive = true;
        this.actions.classList.add('showdown');
        this.showdownAnimationPromise = new Promise(resolve =>
          this.runSettlementNotice(state, resolve));
        return true;
      }
      this.pendingShowdownHand = state.handNumber;
      this.lastShowdownHand = state.handNumber;
      this.showdownAnimationActive = true;
      this.actions.classList.add('showdown');
      const ranked = contenders.slice().sort((left, right) =>
        Cards.compareEvaluations(right.evaluation, left.evaluation));
      this.showdownAnimationPromise = new Promise(resolve => {
        const start = () => this.runShowdownAnimation(state, ranked, resolve);
        if (this.dealAnimationActive) {
          this.dealAnimationPromise.then(() => {
            setTimeout(start, window.__SMOKE__ ? 0 : 120);
          });
        } else {
          requestAnimationFrame(start);
        }
      });
      return true;
    }

    runShowdownAnimation(state, contenders, resolve) {
      if (this.showdownStage) this.showdownStage.remove();
      this.scene.classList.add('showdown-mode');
      const stage = el('div', 'shared-showdown-stage shared-showdown-board-stage');
      const heading = el('div', 'shared-showdown-board-heading');
      const headingTitle = el('div', 'shared-showdown-eyebrow',
        'SHOWDOWN · 摊牌比牌');
      const headingStatus = el('div', 'shared-showdown-board-status');
      heading.appendChild(headingTitle);
      heading.appendChild(headingStatus);
      const board = el('div', 'shared-showdown-board');
      board.classList.toggle('many', contenders.length >= 7);
      board.dataset.count = String(contenders.length);
      stage.appendChild(heading);
      stage.appendChild(board);
      this.scene.appendChild(stage);
      this.showdownStage = stage;
      requestAnimationFrame(() => stage.classList.add('visible'));

      const speed = Math.max(1, Number(global.__casinoTestSpeed) || 1);
      const stepDuration = window.__SMOKE__ ? 90 :
        Math.max(650, Math.round(820 / speed));
      const finalDuration = window.__SMOKE__ ? 1600 :
        Math.max(4200, Math.round(5200 / speed));
      const awards = new Map();
      (state.result.awards || []).forEach(award => {
        (award.winners || []).forEach(winner => {
          awards.set(winner, (awards.get(winner) || 0) + Number(award.amount || 0));
        });
      });
      const winnerSet = new Set(state.result.winners || []);
      const handNodes = contenders.map(item => {
        const hand = el('div', 'shared-showdown-board-hand');
        const itemHoleIds = new Set(item.hole.map(card => card.id));
        const scoreCoreIds = showdownScoreCore(item.evaluation);
        hand.dataset.evaluationCategory = String(item.evaluation.category);
        hand.dataset.scoreCoreCount = String(scoreCoreIds.size);
        const cards = el('div', 'shared-showdown-board-cards');
        item.evaluation.cards.forEach((card, index) => {
          const img = document.createElement('img');
          img.src = CARD_DIR + cardFile(card);
          img.alt = card.id;
          img.title = card.id;
          img.dataset.rank = card.rank;
          img.dataset.fromHole = itemHoleIds.has(card.id) ? 'true' : 'false';
          img.classList.add('showdown-scoring-card');
          if (itemHoleIds.has(card.id)) {
            img.classList.add('showdown-hole-source');
          }
          if (scoreCoreIds.has(card.id)) {
            img.classList.add('showdown-score-core');
          }
          cards.appendChild(img);
        });
        const label = el('div', 'shared-showdown-board-label');
        label.appendChild(el('span', '', item.name + ' · ' + item.evaluation.name));
        if (winnerSet.has(item.seat)) {
          label.appendChild(el('span', 'shared-showdown-board-prize',
            '+' + (awards.get(item.seat) || 0)));
        }
        hand.appendChild(cards);
        hand.appendChild(label);
        board.appendChild(hand);
        return { hand, item };
      });

      let step = 0;
      const showNext = () => {
        if (step >= handNodes.length) {
          const winnerEntry = handNodes.find(entry => winnerSet.has(entry.item.seat));
          const announcement = winnerEntry ?
            (state.handNumber + ':' + winnerEntry.item.seat + ':' +
              winnerEntry.item.evaluation.name) : '';
          if (winnerEntry && announcement !== this.lastDealerHandAnnouncement) {
            this.lastDealerHandAnnouncement = announcement;
            this.playDealerHandVoice(
              winnerEntry.item.evaluation,
              winnerEntry.item.seat,
              winnerEntry.item.name
            );
          }
          handNodes.forEach(entry => {
            if (winnerSet.has(entry.item.seat)) {
              entry.hand.classList.add('winner');
              this.animateShowdownCoreLift(entry.hand, true);
            }
          });
          headingTitle.textContent = 'SHOWDOWN RESULT · 比牌结果';
          headingStatus.textContent =
            contenders.length + ' 位玩家亮牌完成 · 赢家已高亮';
          global.__showdownAnimationComplete =
            (global.__showdownAnimationComplete || 0) + 1;
          setTimeout(() => {
            stage.classList.remove('visible');
            setTimeout(() => {
              stage.remove();
              this.scene.classList.remove('showdown-mode');
              if (this.showdownStage === stage) this.showdownStage = null;
              this.startPotCollection(state).then(() => {
                this.showdownAnimationActive = false;
                this.actions.classList.remove('showdown', 'collecting');
                resolve();
              });
            }, window.__SMOKE__ ? 0 : 300);
          }, finalDuration);
          return;
        }
        const entry = handNodes[step++];
        entry.hand.classList.add('revealed');
        requestAnimationFrame(() => {
          requestAnimationFrame(() => this.animateShowdownCoreLift(entry.hand));
        });
        headingStatus.textContent = step + ' / ' + handNodes.length +
          ' · ' + entry.item.name + ' ' + entry.item.evaluation.name;
        global.__showdownAnimationStages =
          (global.__showdownAnimationStages || 0) + 1;
        setTimeout(showNext, stepDuration);
      };
      showNext();
    }

    animateShowdownCoreLift(hand, winner) {
      if (!hand) return;
      const cards = [...hand.querySelectorAll(
        '.shared-showdown-board-cards img.showdown-score-core'
      )];
      const reduceMotion = global.matchMedia &&
        global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      cards.forEach((card, index) => {
        card.getAnimations().forEach(animation => animation.cancel());
        if (reduceMotion) return;
        const animation = card.animate([
          { transform: 'translateY(6px)' },
          {
            transform: winner ?
              'translateY(-46px)' :
              'translateY(-40px)',
            offset: .44,
          },
          {
            transform: winner ?
              'translateY(-24px)' :
              'translateY(-23px)',
            offset: .7,
          },
          { transform: 'translateY(-30px)' },
        ], {
          duration: winner ? 620 : 760,
          delay: winner ? index * 34 : 80 + index * 56,
          easing: 'cubic-bezier(.18, .78, .24, 1)',
          fill: 'none',
        });
        animation.__showdownLift = winner ? 'winner' : 'reveal';
        card.dataset.showdownLift = winner ? 'winner' : 'reveal';
        // 动画结束后固定回落到静态凸起位置，避免浏览器在连续重播时
        // 暂时使用上一帧，导致同组核心牌高度不一致。
        animation.onfinish = () => {
          card.style.transform = 'translateY(-30px)';
        };
      });
      global.__showdownCoreLiftAnimations =
        (global.__showdownCoreLiftAnimations || 0) + cards.length;
    }

    runSettlementNotice(state, resolve) {
      if (this.showdownStage) this.showdownStage.remove();
      this.scene.classList.add('showdown-mode');
      const stage = el('div',
        'shared-showdown-stage shared-settlement-stage');
      const panel = el('div', 'shared-settlement-panel');
      panel.appendChild(el('div', 'shared-showdown-eyebrow',
        'HAND RESULT · 本手结束'));
      const winners = state.result && state.result.winners || [];
      const winnerNames = winners
        .map(index => state.seats[index] && state.seats[index].name)
        .filter(Boolean);
      const amount = (state.result && state.result.awards || [])
        .reduce((sum, award) => sum + Number(award.amount || 0), 0);
      panel.appendChild(el('div', 'shared-settlement-title',
        winnerNames.length ? winnerNames.join('、') + ' 获胜' : '本手结束'));
      panel.appendChild(el('div', 'shared-settlement-meta',
        '其他玩家已弃牌 · 赢得 ' + amount));
      stage.appendChild(panel);
      this.scene.appendChild(stage);
      this.showdownStage = stage;
      requestAnimationFrame(() => stage.classList.add('visible'));
      const speed = Math.max(1, Number(global.__casinoTestSpeed) || 1);
      const duration = window.__SMOKE__ ? 250 :
        Math.max(2200, Math.round(3200 / speed));
      setTimeout(() => {
        stage.classList.remove('visible');
        setTimeout(() => {
          stage.remove();
          this.scene.classList.remove('showdown-mode');
          if (this.showdownStage === stage) this.showdownStage = null;
          this.startPotCollection(state).then(() => {
            this.showdownAnimationActive = false;
            this.actions.classList.remove('showdown', 'collecting');
            resolve();
          });
        }, window.__SMOKE__ ? 0 : 260);
      }, duration);
    }

    maybeCollectPot(state) {
      if (state.phase !== 'settled' || !state.result ||
          state.handNumber == null ||
          state.handNumber === this.lastCollectedHand ||
          state.handNumber === this.pendingPotCollectionHand ||
          this.potCollectionActive) return false;
      const total = (state.result.awards || [])
        .reduce((sum, award) => sum + Number(award.amount || 0), 0);
      if (total <= 0) {
        this.lastCollectedHand = state.handNumber;
        return false;
      }
      this.pendingPotCollectionHand = state.handNumber;
      if (!this.showdownAnimationActive) this.startPotCollection(state);
      return true;
    }

    startPotCollection(state) {
      const hand = state.handNumber;
      if (hand != null && hand === this.lastCollectedHand) {
        return Promise.resolve();
      }
      if (hand != null) this.lastCollectedHand = hand;
      this.pendingPotCollectionHand = null;
      const awards = state.result && state.result.awards || [];
      const payouts = new Map();
      awards.forEach(award => {
        const winners = award.winners || [];
        if (!winners.length) return;
        const share = Math.floor(Number(award.amount || 0) / winners.length);
        const remainder = Number(award.amount || 0) - share * winners.length;
        winners.forEach((winner, index) => {
          payouts.set(winner, (payouts.get(winner) || 0) +
            share + (index === 0 ? remainder : 0));
        });
      });
      if (!payouts.size || !this.chipLayer || !this.chipPile) {
        this.clearPileChips();
        return Promise.resolve();
      }

      this.potCollectionActive = true;
      this.actions.classList.add('collecting');
      this.playBet();
      const sceneRect = this.scene.getBoundingClientRect();
      const pileRect = this.chipPile.getBoundingClientRect();
      const sourceX = pileRect.left + pileRect.width / 2 - sceneRect.left;
      const sourceY = pileRect.top + pileRect.height / 2 - sceneRect.top;
      const groups = [];
      payouts.forEach((amount, seatIndex) => {
        const target = seatIndex === 0 ? this.humanSeat :
          this.scene.querySelector('.shared-seat[data-seat="' + seatIndex + '"]');
        if (!target) return;
        const rect = target.getBoundingClientRect();
        const chips = this.visualChipSample(amount, 12);
        if (!chips.length) {
          const catalogue = this.chipCatalogue();
          chips.push(catalogue[catalogue.length - 1]);
        }
        groups.push({
          seatIndex,
          amount,
          chips,
          targetX: rect.left + rect.width / 2 - sceneRect.left,
          targetY: rect.top + Math.min(rect.height * .72, 118) - sceneRect.top,
        });
      });
      if (!groups.length) {
        this.clearPileChips();
        this.potCollectionActive = false;
        this.actions.classList.remove('collecting');
        return Promise.resolve();
      }

      const fast = !!window.__SMOKE__;
      const speed = Math.max(1, Number(global.__casinoTestSpeed) || 1);
      const duration = fast ? 110 : Math.max(620, Math.round(1100 / speed));
      const gap = fast ? 20 : Math.max(100, Math.round(180 / speed));
      /*
       * 桌心筹码堆是实体，不通过半透明淡出来模拟收走。
       * 在同一位置交接给完整的收池筹码，避免玩家看到筹码“变玻璃”。
       */
      this.chipPile.getAnimations().forEach(animation => animation.cancel());
      this.chipPile.style.opacity = '1';
      this.chipPile.style.visibility = 'hidden';
      this.potCollectionPromise = new Promise(resolve => {
        let landed = 0;
        groups.forEach((group, groupIndex) => {
          setTimeout(() => {
            const scoop = el('div', 'shared-chip-scoop');
            scoop.style.left = sourceX + 'px';
            scoop.style.top = sourceY + 'px';
            group.chips.forEach((denomination, index) => {
              const chip = document.createElement('img');
              chip.className = 'shared-scoop-chip';
              if (denomination.value === 500) {
                chip.classList.add('shared-royal-purple');
              }
              chip.dataset.chipValue = String(denomination.value);
              chip.src = denomination.image;
              chip.alt = '';
              const column = index % 4;
              const row = Math.floor(index / 4);
              chip.style.left = (10 + column * 15 + (index % 2) * 3) + 'px';
              chip.style.top = (8 + row * 8 + (index % 3) * 2) + 'px';
              chip.style.zIndex = String(index + 1);
              chip.style.setProperty('--scoop-rotate',
                ((index * 17) % 28 - 14) + 'deg');
              scoop.appendChild(chip);
            });
            this.chipLayer.appendChild(scoop);
            const dx = group.targetX - sourceX;
            const dy = group.targetY - sourceY;
            const direction = groupIndex % 2 ? -1 : 1;
            const animation = scoop.animate([
              {
                transform: 'translate(-50%, -50%) rotate(0deg) scale(.72)',
              },
              {
                offset: .12,
                transform: 'translate(-50%, -50%) rotate(' +
                  (direction * 2) + 'deg) scale(1)',
              },
              {
                offset: .55,
                transform: 'translate(-50%, -50%) translate(' +
                  (dx * .48) + 'px, ' + (dy * .34 - 44) + 'px) rotate(' +
                  (direction * 8) + 'deg) scale(1.06)',
              },
              {
                offset: .86,
                transform: 'translate(-50%, -50%) translate(' +
                  dx + 'px, ' + (dy - 12) + 'px) rotate(' +
                  (direction * 3) + 'deg) scale(.94)',
              },
              {
                transform: 'translate(-50%, -50%) translate(' +
                  dx + 'px, ' + dy + 'px) rotate(0deg) scale(.8)',
              },
            ], {
              duration,
              easing: 'cubic-bezier(.18, .72, .3, 1)',
              fill: 'forwards',
            });
            animation.onfinish = () => {
              scoop.remove();
              landed += 1;
              global.__potCollectionChips =
                (global.__potCollectionChips || 0) + group.chips.length;
              global.__potCollectionScoops =
                (global.__potCollectionScoops || 0) + 1;
              const payout = el('div', 'shared-pot-payout', '+' + group.amount);
              payout.style.left = group.targetX + 'px';
              payout.style.top = group.targetY + 'px';
              this.scene.appendChild(payout);
              setTimeout(() => payout.remove(), fast ? 260 : 1100);
              if (landed === groups.length) {
                this.chipPile.getAnimations().forEach(animation => animation.cancel());
                this.clearPileChips();
                this.chipPile.style.opacity = '1';
                this.potCollectionActive = false;
                this.actions.classList.remove('collecting');
                global.__potCollections = (global.__potCollections || 0) + 1;
                resolve();
              }
            };
          }, groupIndex * gap);
        });
      });
      return this.potCollectionPromise;
    }

    visualChipSample(amount, limit) {
      const chips = this.chipBreakdown(amount);
      if (chips.length <= limit) return chips.slice().reverse();
      const sample = [];
      for (let index = 0; index < limit; index++) {
        const source = Math.min(chips.length - 1,
          Math.floor(index * chips.length / limit));
        sample.push(chips[chips.length - 1 - source]);
      }
      return sample;
    }

    playBet() {
      try {
        const audio = this.betAudio.cloneNode();
        audio.volume = .48 * this.masterVolume;
        const play = audio.play();
        if (play && play.catch) play.catch(() => {});
      } catch (error) { /* 忽略 */ }
    }

    playWin() {
      try {
        const audio = this.winAudio.cloneNode();
        audio.volume = .72 * this.masterVolume;
        audio.playbackRate = 1;
        const play = audio.play();
        if (play && play.catch) play.catch(() => {});
        global.__winSoundPlays = (global.__winSoundPlays || 0) + 1;
      } catch (error) { /* 忽略自动播放限制 */ }
    }

    maybePlayWinSound(state) {
      if (!state || (state.phase !== 'settled' && state.phase !== 'over')) return;
      const human = state.seats && state.seats[0];
      const resultWinners = state.result && state.result.winners || [];
      const humanWon = !!human && (!!human.winner || resultWinners.includes(0));
      const key = state.handNumber != null ? state.handNumber :
        (state.round != null ? 'r' + state.round : null);
      if (!humanWon || key == null || key === this.lastWinSoundHand) return;
      this.lastWinSoundHand = key;
      this.playWin();
      const awards = state.result && state.result.awards || [];
      let amount = 0;
      awards.forEach(award => {
        if ((award.winners || []).includes(0)) {
          amount += Number(award.amount || 0);
        }
      });
      this.burstCoins(Math.min(90, 28 + Math.floor(amount / 25)));
    }

    burstCoins(count) {
      if (!this.coinLayer || !this.scene) return;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
      const sceneRect = this.scene.getBoundingClientRect();
      const potRect = this.pot ? this.pot.getBoundingClientRect() : null;
      const x = potRect && potRect.width
        ? potRect.left + potRect.width / 2 - sceneRect.left
        : sceneRect.width / 2;
      const y = potRect && potRect.height
        ? potRect.top + potRect.height / 2 - sceneRect.top
        : sceneRect.height * .5;
      const total = Math.max(24, Math.min(90, Math.round(count || 40)));
      const fast = !!window.__SMOKE__;

      const flash = el('span', 'shared-coin-flash');
      flash.style.left = x + 'px';
      flash.style.top = y + 'px';
      this.coinLayer.appendChild(flash);
      setTimeout(() => flash.remove(), fast ? 380 : 700);

      for (let i = 0; i < total; i++) {
        const coin = el('span', 'shared-coin-burst');
        const size = 12 + Math.random() * 10;
        coin.style.width = size + 'px';
        coin.style.height = size + 'px';
        coin.style.left = x + 'px';
        coin.style.top = y + 'px';
        this.coinLayer.appendChild(coin);

        const angle = -Math.PI / 2 + (Math.random() - .5) * Math.PI * .95;
        const speed = 150 + Math.random() * 280;
        const vx = Math.cos(angle) * speed;
        const vy = Math.sin(angle) * speed;
        const gravity = 520 + Math.random() * 280;
        const rotation = (Math.random() - .5) * 900;
        const duration = fast ? 320 : 900 + Math.random() * 650;
        const delay = fast ? 0 : Math.random() * 140;
        const animation = coin.animate([
          {
            transform: 'translate(-50%, -50%) translate(0, 0) rotate(0deg) scale(.3)',
            opacity: 0,
            offset: 0
          },
          {
            transform: 'translate(-50%, -50%) translate(' +
              (vx * .55) + 'px, ' + (vy * .75) + 'px) rotate(' +
              (rotation * .45) + 'deg) scale(1.08)',
            opacity: 1,
            offset: .35
          },
          {
            transform: 'translate(-50%, -50%) translate(' +
              vx + 'px, ' + (vy + gravity) + 'px) rotate(' +
              rotation + 'deg) scale(.72)',
            opacity: 0,
            offset: 1
          }
        ], {
          duration,
          delay,
          easing: 'cubic-bezier(.15, .7, .35, 1)',
          fill: 'both'
        });
        animation.onfinish = () => coin.remove();
      }

      window.__coinBursts = (window.__coinBursts || 0) + 1;
      window.__coinBurstCoins = (window.__coinBurstCoins || 0) + total;
    }

    chipCatalogue() {
      return this.highStakesChipMode ?
        HIGH_STAKES_CHIP_DENOMINATIONS : CHIP_DENOMINATIONS;
    }

    chipBreakdown(amount) {
      let remain = Math.max(0, Math.floor(Number(amount) || 0));
      const chips = [];
      this.chipCatalogue().forEach(denomination => {
        while (remain >= denomination.value) {
          chips.push(denomination);
          remain -= denomination.value;
        }
      });
      return chips;
    }

    /* 生成筹码落地朝向；范围足够看出随机，又不会让面值倒置难读。 */
    randomChipRotation(maxAngle) {
      const limit = Math.max(1, Number(maxAngle) || 22);
      return Number(((Math.random() * 2 - 1) * limit).toFixed(1));
    }

    /* 筹码初始朝向使用完整圆周；飞行过程中只叠加一个小角度变化。 */
    randomChipFacing() {
      return Number((Math.random() * 360).toFixed(1));
    }

    normalizeChipRotation(angle) {
      const value = Number(angle) || 0;
      return Number((((value % 360) + 360) % 360).toFixed(1));
    }

    /*
     * All-in 整堆不能只用最大面额贪心拆分，否则 2000 会变成四枚 500。
     * 这里在金额完全不变的前提下，把筹码数量控制在约 6–28 枚，
     * 并尽量接近高低面额混合的真实牌桌分布。
     */
    visualAllInChipBreakdown(amount) {
      const units = Math.floor(Math.max(0, Number(amount) || 0) / 10);
      if (!units) return [];
      if (this.highStakesChipMode) return this.chipBreakdown(amount);
      const targetCount = Math.min(
        28,
        Math.max(5, Math.round(Math.sqrt(units) * 1.5)),
        units
      );
      const extraUnits = units - targetCount;
      const idealCounts = [
        targetCount * .12,
        targetCount * .19,
        targetCount * .23,
        targetCount * .21,
      ];
      let best = null;

      /*
       * 每枚筹码先视作 10，再把升级量分配到 500 / 100 / 50 / 20。
       * 四者相对 10 的增量为 49 / 9 / 4 / 1 个 10 点单位。
       */
      for (let count500 = 0;
        count500 <= Math.min(targetCount, Math.floor(extraUnits / 49));
        count500++
      ) {
        const after500 = extraUnits - 49 * count500;
        for (let count100 = 0;
          count100 <= Math.min(targetCount - count500,
            Math.floor(after500 / 9));
          count100++
        ) {
          const after100 = after500 - 9 * count100;
          for (let count50 = 0;
            count50 <= Math.min(
              targetCount - count500 - count100,
              Math.floor(after100 / 4)
            );
            count50++
          ) {
            const count20 = after100 - 4 * count50;
            const used = count500 + count100 + count50 + count20;
            if (used > targetCount) continue;
            const count10 = targetCount - used;
            const counts = [count500, count100, count50, count20];
            const score = counts.reduce((sum, count, index) =>
              sum + Math.pow(count - idealCounts[index], 2), 0);
            if (!best || score < best.score) {
              best = {
                score,
                count500,
                count100,
                count50,
                count20,
                count10,
              };
            }
          }
        }
      }

      if (!best) return this.chipBreakdown(amount);
      const chips = [];
      const append = (value, count) => {
        const denomination = this.chipCatalogue().find(item =>
          item.value === value);
        for (let index = 0; index < count && denomination; index++) {
          chips.push(denomination);
        }
      };
      append(500, best.count500);
      append(100, best.count100);
      append(50, best.count50);
      append(20, best.count20);
      append(10, best.count10);
      return chips;
    }

    addPileChip(
      denomination, sourceSeat, landingOverride, rotationOverride, metadata
    ) {
      if (!this.chipPile) return null;
      // 这里只防止异常数据无限增加 DOM，不再用容量上限淘汰旧筹码。
      if (this.chipPile.children.length >= 180) return null;
      const spread = this.ensurePileZone();
      const count = this.chipPile.children.length + 1;
      this.chipPile.dataset.count = String(count);

      const chip = el('span', 'shared-pile-chip');
      const landing = landingOverride || (this.texasLayout
        ? this.findTexasPileLandingSpot(spread, sourceSeat)
        : this.findPileLandingSpot(spread, sourceSeat));
      chip.style.left = landing.x + 'px';
      chip.style.top = landing.y + 'px';
      chip.style.setProperty('--chip-image', 'url("' + denomination.image + '")');
      const rotation = rotationOverride != null
        ? Number(rotationOverride)
        : this.randomChipFacing();
      chip.style.setProperty('--chip-rotate', rotation.toFixed(1) + 'deg');
      chip.dataset.pileRotation = rotation.toFixed(1);
      chip.dataset.pileAnchor = String(landing.anchor);
      chip.dataset.pileLayer = String(landing.layer);
      const stackLevel = Math.max(0, Number(landing.stackLevel) || 0);
      chip.dataset.pileStackLevel = String(stackLevel);
      chip.dataset.chipValue = String(denomination.value);
      if (denomination.value === 500) {
        chip.classList.add('shared-royal-purple');
      }
      if (metadata && metadata.blindRole) {
        chip.dataset.blindRole = metadata.blindRole;
      }
      chip.style.zIndex = this.texasLayout
        ? String(1000 + stackLevel * 1000 + count)
        : String(50 + landing.anchor * 3 + landing.layer);
      chip.style.setProperty(
        '--chip-stack-scale',
        Math.max(.78, 1 - stackLevel * .025).toFixed(3)
      );
      this.chipPile.appendChild(chip);
      // 整堆推出需要先完成逐枚散开，再统一判断是否撞倒高处筹码。
      if (!(metadata && metadata.deferCollapse)) {
        this.schedulePileCollapse(sourceSeat);
      }
      return chip;
    }

    /*
     * 多名玩家的筹码可能在同一状态更新中同时飞来。
     * 用短暂防抖合并本轮落桌，等最后一批筹码稳定后再统一倒塌一次。
     */
    schedulePileCollapse(sourceSeat, delay) {
      if (!this.texasLayout || !this.chipPile) return;
      this.pendingPileCollapseSeat = sourceSeat;
      if (this.pileCollapseTimer) clearTimeout(this.pileCollapseTimer);
      const wait = Number.isFinite(delay) ? delay :
        (window.__SMOKE__ ? 0 : 80);
      this.pileCollapseTimer = setTimeout(() => {
        this.pileCollapseTimer = null;
        if (this.chipCollapseActive) {
          this.schedulePileCollapse(this.pendingPileCollapseSeat, 90);
          return;
        }
        const seat = this.pendingPileCollapseSeat;
        this.pendingPileCollapseSeat = null;
        this.maybeCollapseTexasPile(seat);
      }, wait);
    }

    /*
     * 高筹码塔被新筹码撞到后，顶端数层沿投掷方向倾倒。
     * 倾倒后的筹码落到更低的散落层级，之后可以重新参与堆叠。
     */
    maybeCollapseTexasPile(sourceSeat) {
      if (!this.texasLayout || !this.chipPile || this.chipCollapseActive) return;
      const chips = [...this.chipPile.querySelectorAll('.shared-pile-chip')]
        .filter(chip => !chip.classList.contains('is-collapsed'));
      const highestLevel = chips.reduce((highest, chip) =>
        Math.max(highest, Number(chip.dataset.pileStackLevel) || 0), 0);
      if (highestLevel < TEXAS_PILE_COLLAPSE_LEVEL) return;
      const collapseChance = Math.min(
        .72, .16 + (highestLevel - TEXAS_PILE_COLLAPSE_LEVEL) * .08
      );
      if (!(global.__forceChipPileCollapse) &&
          global.__disableChipAutoCollapse) return;
      if (!(global.__forceChipPileCollapse) &&
          Math.random() > collapseChance) return;
      global.__forceChipPileCollapse = false;
      this.collapseTexasPile(chips.filter(chip =>
        (Number(chip.dataset.pileStackLevel) || 0) >=
          TEXAS_PILE_COLLAPSE_LEVEL - 1
      ), sourceSeat);
    }

    collapseTexasPile(topChips, sourceSeat) {
      if (!topChips.length || this.chipCollapseActive) return;
      this.chipCollapseActive = true;
      const chipDiameter = parseFloat(getComputedStyle(this.chipPile)
        .getPropertyValue('--shared-chip-diameter')) || 51;
      const pileRect = this.chipPile.getBoundingClientRect();
      const source = sourceSeat === 0
        ? this.humanSeat.getBoundingClientRect()
        : this.scene.querySelector('.shared-seat[data-seat="' + sourceSeat + '"]')
          ?.getBoundingClientRect();
      const pileCenterX = pileRect.left + pileRect.width / 2;
      const pileCenterY = pileRect.top + pileRect.height / 2;
      let direction = Math.random() * Math.PI * 2;
      if (source) {
        const dx = pileCenterX - (source.left + source.width / 2);
        const dy = pileCenterY - (source.top + source.height / 2);
        if (Math.hypot(dx, dy) > 1) direction = Math.atan2(dy, dx);
      }
      const width = parseFloat(this.chipPile.style.width) || pileRect.width;
      const height = parseFloat(this.chipPile.style.height) || pileRect.height;
      const fallingChips = topChips.slice(-36);
      const fast = !!window.__SMOKE__;
      let finished = 0;
      fallingChips.forEach((chip, index) => {
        const currentX = parseFloat(chip.style.left) || width / 2;
        const currentY = parseFloat(chip.style.top) || height / 2;
        const spreadAngle = direction + (Math.random() - .5) * .9;
        const distance = chipDiameter * (1.4 + Math.random() * 2.8);
        const targetX = Math.max(
          chipDiameter / 2,
          Math.min(width - chipDiameter / 2,
            currentX + Math.cos(spreadAngle) * distance)
        );
        const targetY = Math.max(
          chipDiameter / 2,
          Math.min(height - chipDiameter / 2,
            currentY + Math.sin(spreadAngle) * distance)
        );
        const dx = targetX - currentX;
        const dy = targetY - currentY;
        const rotation = parseFloat(
          chip.style.getPropertyValue('--chip-rotate')) || 0;
        const scale = parseFloat(
          chip.style.getPropertyValue('--chip-stack-scale')) || 1;
        const fallRotation = rotation + (Math.random() < .5 ? -1 : 1) *
          (120 + Math.random() * 180);
        const animation = chip.animate([
          {
            transform: 'translate(0, 0) rotate(' + rotation +
              'deg) scale(' + scale + ')',
          },
          {
            offset: .46,
            transform: 'translate(' + dx * .58 + 'px, ' +
              (dy * .4 - chipDiameter * .9) + 'px) rotate(' +
              (rotation + (fallRotation - rotation) * .45) + 'deg) scale(' +
              scale + ')',
          },
          {
            transform: 'translate(' + dx + 'px, ' + dy + 'px) rotate(' +
              fallRotation + 'deg) scale(1)',
          },
        ], {
          duration: fast ? 120 : 520 + Math.random() * 280,
          delay: fast ? index * 2 : index * 18,
          easing: 'cubic-bezier(.2, .72, .28, 1)',
          fill: 'forwards',
        });
        animation.onfinish = () => {
          chip.style.left = targetX + 'px';
          chip.style.top = targetY + 'px';
          chip.style.setProperty('--chip-rotate', fallRotation.toFixed(1) + 'deg');
          chip.style.setProperty('--chip-stack-scale', '1');
          chip.dataset.pileStackLevel = '0';
          chip.dataset.pileCollapsed = 'true';
          chip.style.zIndex = String(500 + index);
          chip.classList.add('is-collapsed');
          animation.cancel();
          finished += 1;
          if (finished === fallingChips.length) {
            this.chipCollapseActive = false;
            global.__chipPileCollapses =
              (global.__chipPileCollapses || 0) + 1;
            global.__collapsedChipCount =
              (global.__collapsedChipCount || 0) + finished;
          }
        };
      });
      this.playBet();
    }

    /*
     * 筹码区只在首枚筹码或窗口尺寸变化时建立。
     * 后续加入筹码不再重算区域，从根源上杜绝整堆一起挪位。
     */
    ensurePileZone() {
      const sceneRect = this.scene.getBoundingClientRect();
      const sceneSignature = [
        Math.round(sceneRect.width),
        Math.round(sceneRect.height),
      ].join('x');
      if (this.pileZone && this.pileZone.sceneSignature === sceneSignature) {
        return this.pileZone;
      }
      const spread = this.pileSpreadForCount(64);

      const oldZone = this.pileZone;
      if (oldZone && this.chipPile.children.length) {
        [...this.chipPile.children].forEach(chip => {
          const localX = parseFloat(chip.style.left) ||
            oldZone.width / 2;
          const localY = parseFloat(chip.style.top) ||
            oldZone.height / 2;
          const ratioX = (localX - oldZone.width / 2) /
            Math.max(1, oldZone.width / 2);
          const ratioY = (localY - oldZone.height / 2) /
            Math.max(1, oldZone.height / 2);
          chip.style.left = (spread.width / 2 + ratioX * spread.width / 2) + 'px';
          chip.style.top = (spread.height / 2 + ratioY * spread.height / 2) + 'px';
        });
      }

      spread.sceneSignature = sceneSignature;
      this.pileZone = spread;
      this.pileAnchors = this.texasLayout
        ? [{ x: spread.width / 2, y: spread.height / 2 }]
        : this.buildPileAnchors(spread);
      this.chipPile.style.left = spread.left + 'px';
      this.chipPile.style.top = spread.top + 'px';
      this.chipPile.style.width = spread.width + 'px';
      this.chipPile.style.height = spread.height + 'px';
      return spread;
    }

    /* 由内向外生成筹码柱锚点，前几枚保持聚拢，数量多时再占用外圈。 */
    buildPileAnchors(spread) {
      const centerX = spread.width / 2;
      const centerY = spread.height / 2;
      const radiusX = Math.max(28, spread.width / 2 - 24);
      const radiusY = Math.max(24, spread.height / 2 - 24);
      const anchors = [{ x: centerX, y: centerY }];
      const rings = [
        { count: 4, radius: .42, start: -Math.PI / 4 },
        { count: 8, radius: .70, start: -Math.PI / 2 },
        { count: 8, radius: .92, start: -Math.PI * 3 / 8 },
      ];
      rings.forEach(ring => {
        for (let index = 0; index < ring.count; index++) {
          const angle = ring.start + Math.PI * 2 * index / ring.count;
          anchors.push({
            x: centerX + Math.cos(angle) * radiusX * ring.radius,
            y: centerY + Math.sin(angle) * radiusY * ring.radius,
          });
        }
      });
      return anchors;
    }

    /*
     * 德州筹码按层堆积，不把所有高度混在一起随机摆放。
     * 底层容量最大，越往上越小；超过预设层数后每层只叠一枚，
     * 这样大底池仍能继续堆高，而不会把顶层重新摊平。
     */
    texasPileStackLevel(index) {
      const capacities = [30, 14, 9, 6, 4, 3, 2, 1];
      let remaining = Math.max(0, Number(index) || 0);
      for (let level = 0; level < capacities.length; level++) {
        if (remaining < capacities[level]) return level;
        remaining -= capacities[level];
      }
      return capacities.length + remaining;
    }

    texasPileLevelScale(level) {
      return Math.max(.12, 1 - Math.max(0, Number(level) || 0) * .28);
    }

    /*
     * 德州底池只形成一叠筹码，而不是多根分开的筹码柱。
     * 堆的面积随数量增加，筹码仍围绕同一堆心叠压；
     * 旧筹码位置不动，新筹码的遮挡关系由加入顺序决定。
     */
    findTexasPileLandingSpot(
      spread, sourceSeat, layerOverride, plannedPositions
    ) {
      const centerX = spread.width / 2;
      const centerY = spread.height / 2;
      const layer = Number.isInteger(layerOverride)
        ? Math.max(0, layerOverride)
        : this.chipPile.children.length;
      if (layer === 0) {
        return { x: centerX, y: centerY, anchor: 0, layer: 0 };
      }

      const existing = [...this.chipPile.children].map(chip => ({
        x: parseFloat(chip.style.left) || centerX,
        y: parseFloat(chip.style.top) || centerY,
      })).concat(plannedPositions || []);
      const existingCenterX = existing.reduce(
        (sum, chip) => sum + chip.x, 0) / Math.max(1, existing.length);
      const existingCenterY = existing.reduce(
        (sum, chip) => sum + chip.y, 0) / Math.max(1, existing.length);
      const imbalanceX = existingCenterX - centerX;
      const imbalanceY = existingCenterY - centerY;
      const chipDiameter = parseFloat(getComputedStyle(this.chipPile)
        .getPropertyValue('--shared-chip-diameter')) ||
        parseFloat(getComputedStyle(this.chipPile).width) || 51;
      const stackLevel = this.texasPileStackLevel(layer);
      const levelScale = this.texasPileLevelScale(stackLevel);
      const countScale = Math.sqrt(layer + 1);
      const maxRadiusX = Math.min(
        spread.width * .5,
        60 + countScale * 30
      );
      const maxRadiusY = Math.min(
        spread.height * .38,
        20 + countScale * 8
      );
      const levelRadiusX = maxRadiusX * levelScale;
      const levelRadiusY = maxRadiusY * levelScale;
      const levelJitterX = Math.min(12, stackLevel * 1.2);
      const levelLiftY = Math.min(18, stackLevel * 2.2);
      let best = null;
      let bestScore = -Infinity;

      /*
       * 当前层在各自的椭圆面积内随机落位，再按与已有筹码的距离评分。
       * 底层允许较松的自然铺开；上层半径逐层缩小，形成下宽上窄的山丘。
       * 角度和半径都带随机量，避免出现中心旋转对称的规则图案。
       */
      for (let attempt = 0; attempt < 16; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const radialFraction = Math.sqrt(Math.random());
        const candidate = {
          x: centerX + Math.cos(angle) * levelRadiusX * radialFraction +
            (Math.random() - .5) * levelJitterX,
          y: centerY + Math.sin(angle) * levelRadiusY * radialFraction -
            levelLiftY,
          anchor: 0,
          layer,
          stackLevel,
        };
        let nearest = chipDiameter;
        existing.forEach(other => {
          const distance = Math.hypot(
            candidate.x - other.x, candidate.y - other.y
          );
          nearest = Math.min(nearest, distance);
        });
        const baseGap = .62 + Math.min(.16, layer / 120 * .16);
        const targetGap = chipDiameter *
          (stackLevel === 0 ? baseGap : .42);
        const tooFar = Math.max(0, nearest - chipDiameter * 1.06);
        const tooClose = Math.max(0, chipDiameter * .18 - nearest);
        const balancePenalty = (
          (candidate.x - centerX) * imbalanceX / Math.max(1, maxRadiusX) +
          (candidate.y - centerY) * imbalanceY / Math.max(1, maxRadiusY)
        ) / chipDiameter;
        const score = -Math.abs(nearest - targetGap) -
          tooFar * 4 - tooClose * 1.4 - balancePenalty * chipDiameter * .8;
        if (score > bestScore) {
          bestScore = score;
          best = candidate;
        }
      }
      return best;
    }

    /*
     * 大小盲是开局基础注，不参与普通底池的随机铺开。
     * SB、BB 各形成一个小筹码堆，两者在桌心左右并排。
     */
    findBlindPileLandingSpot(spread, blindRole, localIndex, layerOverride) {
      const centerX = spread.width / 2;
      const centerY = spread.height / 2;
      const side = blindRole === 'sb' ? -1 : 1;
      const index = Math.max(0, Number(localIndex) || 0);
      return {
        x: centerX + side * 7 + index * .8,
        y: centerY + 3 - index * 1.6,
        anchor: 0,
        layer: Number.isInteger(layerOverride) ? layerOverride : 0,
      };
    }

    measurePileZone() {
      const sceneRect = this.scene.getBoundingClientRect();
      const pileRect = this.chipPile.getBoundingClientRect();
      return {
        left: pileRect.left - sceneRect.left,
        top: pileRect.top - sceneRect.top,
        width: pileRect.width || 116,
        height: pileRect.height || 50,
      };
    }

    findPileLandingSpot(spread, sourceSeat) {
      const chips = [...this.chipPile.children];
      const centerX = spread.width / 2;
      const centerY = spread.height / 2;
      if (!chips.length) {
        const first = this.pileAnchors[0] || { x: centerX, y: centerY };
        return {
          x: first.x,
          y: first.y,
          anchor: 0,
          layer: 0,
        };
      }
      const anchors = this.pileAnchors || this.buildPileAnchors(spread);
      const layers = new Array(anchors.length).fill(0);
      chips.forEach(chip => {
        const anchor = Number(chip.dataset.pileAnchor);
        if (Number.isInteger(anchor) && layers[anchor] != null) {
          layers[anchor] += 1;
        }
      });
      const activeCount = Math.min(
        anchors.length,
        Math.max(1, Math.ceil((chips.length + 1) / 2))
      );
      let minimumLayer = Infinity;
      for (let index = 0; index < activeCount; index++) {
        minimumLayer = Math.min(minimumLayer, layers[index]);
      }
      const candidates = [];
      for (let index = 0; index < activeCount; index++) {
        if (layers[index] === minimumLayer) candidates.push(index);
      }
      const sourceIndex = Math.max(0, Number(sourceSeat) || 0);
      const anchorIndex = candidates[
        (chips.length + sourceIndex) % Math.max(1, candidates.length)
      ] || 0;
      const anchor = anchors[anchorIndex];
      const layer = layers[anchorIndex];
      const jitter = Math.min(3.2, .7 + layer * .35);
      return {
        x: anchor.x + (Math.random() - .5) * jitter,
        y: anchor.y + (Math.random() - .5) * jitter,
        anchor: anchorIndex,
        layer,
      };
    }

    pileSpreadForCount(count) {
      const sceneRect = this.scene.getBoundingClientRect();
      const tableRect = this.scene.querySelector('.casino-felt')
        ?.getBoundingClientRect();
      const communityRect = this.community?.getBoundingClientRect();
      const safe = tableRect || sceneRect;
      const safeLeft = safe.left - sceneRect.left + safe.width * .035;
      const safeRight = safe.right - sceneRect.left - safe.width * .035;
      const safeTop = Math.max(
        safe.top - sceneRect.top + safe.height * .34,
        communityRect ? communityRect.bottom - sceneRect.top + 14 :
          safe.top - sceneRect.top + safe.height * .45
      );
      const safeBottom = Math.min(
        safe.bottom - sceneRect.top - safe.height * .045
      );
      const availableWidth = Math.max(240, safeRight - safeLeft);
      const availableHeight = Math.max(110, safeBottom - safeTop);
      const size = Math.sqrt(Math.max(1, Number(count) || 1));
      const pressure = Math.min(1, size / 6);
      const width = Math.min(availableWidth,
        Math.max(180, availableWidth * (.26 + pressure * .69)));
      let height = Math.min(availableHeight,
        Math.max(96, availableHeight * (.32 + pressure * .65)));
      if (this.texasLayout) {
        /*
         * 德州底池以整张桌面的几何中心为堆心。
         * 筹码层允许覆盖其他桌面元素，不再根据公共牌或手牌压缩位置。
         */
        const centerX = safe.left - sceneRect.left + safe.width / 2;
        const centerY = safe.top - sceneRect.top + safe.height / 2;
        return {
          left: centerX - safe.width * .47,
          top: centerY - safe.height * .44,
          width: Math.round(safe.width * .94),
          height: Math.round(safe.height * .88),
        };
      }
      return {
        left: safeLeft + (availableWidth - width) / 2,
        top: safeTop + (availableHeight - height) / 2,
        width: Math.round(width),
        height: Math.round(height),
      };
    }

    schedulePilePhysics() {
      if (this.pilePhysicsFrame != null) return;
      this.pilePhysicsFrame = requestAnimationFrame(() => {
        this.pilePhysicsFrame = null;
        this.resolvePileCollisions(24, true);
        global.__pilePhysicsSettles = (global.__pilePhysicsSettles || 0) + 1;
      });
    }

    resolvePileCollisions(iterations, animate) {
      if (!this.chipPile) return [];
      const chips = [...this.chipPile.children];
      if (!chips.length) return [];
      if (this.texasLayout) {
        // 德州筹码是有意叠压的一堆，不能再做圆与圆之间的强制分离。
        chips.forEach((chip, index) => {
          chip.style.zIndex = String(1000 + index + 1);
        });
        return chips.map(chip => ({
          x: parseFloat(chip.style.left) || 0,
          y: parseFloat(chip.style.top) || 0,
        }));
      }
      const width = parseFloat(this.chipPile.style.width) || 116;
      const height = parseFloat(this.chipPile.style.height) || 50;
      const radius = 19;
      const minimumDistance = Math.max(20,
        30 - Math.max(0, chips.length - 10) * .22);
      const before = chips.map(chip => ({
        x: parseFloat(chip.style.left) || width / 2,
        y: parseFloat(chip.style.top) || height / 2,
        rotate: parseFloat(chip.style.getPropertyValue('--chip-rotate')) || 0,
      }));
      const isNew = chips.map(chip => chip.dataset.pileNew === 'true');
      const positions = before.map(point => ({ x: point.x, y: point.y }));
      const centerX = width / 2;
      const centerY = height / 2;
      const ellipseX = Math.max(1, width / 2 - radius);
      const ellipseY = Math.max(1, height / 2 - radius);
      let collisions = 0;

      for (let pass = 0; pass < iterations; pass++) {
        for (let left = 0; left < positions.length; left++) {
          for (let right = left + 1; right < positions.length; right++) {
            const a = positions[left];
            const b = positions[right];
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let distance = Math.hypot(dx, dy);
            if (distance >= minimumDistance) continue;
            if (distance < .001) {
              const angle = Math.random() * Math.PI * 2;
              dx = Math.cos(angle);
              dy = Math.sin(angle);
              distance = .001;
            }
            let pushA = (minimumDistance - distance) / 2;
            let pushB = pushA;
            if (isNew[left] !== isNew[right]) {
              // 新筹码承担主要位移，旧筹码只传递少量碰撞冲量。
              const correction = minimumDistance - distance;
              pushA = isNew[left] ? correction * .88 : correction * .12;
              pushB = isNew[right] ? correction * .88 : correction * .12;
            }
            const nx = dx / distance;
            const ny = dy / distance;
            a.x -= nx * pushA;
            a.y -= ny * pushA;
            b.x += nx * pushB;
            b.y += ny * pushB;
            collisions++;
          }
        }
        positions.forEach(point => {
          point.x = Math.max(radius, Math.min(width - radius, point.x));
          point.y = Math.max(radius, Math.min(height - radius, point.y));
          const nx = (point.x - centerX) / ellipseX;
          const ny = (point.y - centerY) / ellipseY;
          const distance = Math.hypot(nx, ny);
          if (distance > 1) {
            point.x = centerX + nx / distance * ellipseX;
            point.y = centerY + ny / distance * ellipseY;
          }
        });
      }

      chips.forEach((chip, index) => {
        const point = positions[index];
        const previous = before[index];
        if (!isNew[index]) {
          const movedX = point.x - previous.x;
          const movedY = point.y - previous.y;
          const moved = Math.hypot(movedX, movedY);
          if (moved > 2) {
            point.x = previous.x + movedX / moved * 2;
            point.y = previous.y + movedY / moved * 2;
          }
        }
        chip.style.left = point.x.toFixed(1) + 'px';
        chip.style.top = point.y.toFixed(1) + 'px';
        chip.style.zIndex = String(20 + Math.round(point.y) + index);
        delete chip.dataset.pileNew;
        const dx = previous.x - point.x;
        const dy = previous.y - point.y;
        if (animate && Math.hypot(dx, dy) > .4) {
          const rotate = parseFloat(
            chip.style.getPropertyValue('--chip-rotate')) || 0;
          chip.getAnimations().forEach(animation => animation.cancel());
          chip.animate([
            {
              transform: 'translate(' + dx.toFixed(1) + 'px, ' +
                dy.toFixed(1) + 'px) rotate(' + previous.rotate + 'deg) scale(1.035)',
            },
            {
              transform: 'translate(' + (-dx * .06).toFixed(1) + 'px, ' +
                (-dy * .06).toFixed(1) + 'px) rotate(' +
                (rotate + Math.sign(dx || 1) * 2.5) + 'deg) scale(1.018)',
              offset: .72,
            },
            { transform: 'rotate(' + rotate + 'deg) scale(1)' },
          ], {
            duration: 130 + Math.min(80, Math.hypot(dx, dy) * 4),
            easing: 'cubic-bezier(.2, .72, .28, 1)',
          });
        }
      });
      global.__pileCollisionHits =
        (global.__pileCollisionHits || 0) + collisions;
      return positions;
    }

    clearPileChips() {
      this.chipCollapseActive = false;
      this.pendingPileCollapseSeat = null;
      if (this.pileCollapseTimer) {
        clearTimeout(this.pileCollapseTimer);
        this.pileCollapseTimer = null;
      }
      if (this.pilePhysicsFrame != null) {
        cancelAnimationFrame(this.pilePhysicsFrame);
        this.pilePhysicsFrame = null;
      }
      if (this.chipPile) this.chipPile.innerHTML = '';
      if (this.chipPile) {
        this.chipPile.style.left = '';
        this.chipPile.style.top = '';
        this.chipPile.style.width = '';
        this.chipPile.style.height = '';
        this.chipPile.style.opacity = '1';
        this.chipPile.style.visibility = '';
        delete this.chipPile.dataset.count;
      }
      this.pileZone = null;
      this.pileAnchors = null;
    }

    animateAllInStack(
      chips, seatIndex, startX, startY, targetX, targetY, options
    ) {
      if (!chips.length) return;
      const stack = el('div', 'shared-allin-stack');
      const stackChips = chips.slice(0, 28);
      const sourceRotations = [];
      stackChips.forEach((denomination, index) => {
        const img = document.createElement('img');
        img.className = 'shared-allin-chip';
        if (denomination.value === 500) {
          img.classList.add('shared-royal-purple');
        }
        img.dataset.chipValue = String(denomination.value);
        img.src = denomination.image;
        img.alt = denomination.value + ' 筹码';
        img.style.left = ((index % 4) * 9 + (Math.random() - .5) * 3) + 'px';
        img.style.top = (Math.floor(index / 4) * 7 + (Math.random() - .5) * 3) + 'px';
        img.style.zIndex = String(index + 1);
        const rotation = this.randomChipFacing();
        sourceRotations.push(rotation);
        img.style.transform = 'rotate(' + rotation + 'deg)';
        stack.appendChild(img);
      });
      stack.style.left = startX + 'px';
      stack.style.top = startY + 'px';
      this.chipLayer.appendChild(stack);
      const dx = targetX - startX;
      const dy = targetY - startY;
      const duration = window.__SMOKE__ ? 80 :
        Math.max(420, 680 / Math.max(1, Number(global.__casinoTestSpeed) || 1));
      const animation = stack.animate([
        { transform: 'translate(-50%, -50%) translate(0, 0) rotate(0deg) scale(.94)' },
        {
          transform: 'translate(-50%, -50%) translate(' + (dx * .58) + 'px, ' +
            (dy * .58 - 28) + 'px) rotate(-7deg) scale(1.06)',
          offset: .58,
        },
        {
          transform: 'translate(-50%, -50%) translate(' + dx + 'px, ' +
            dy + 'px) rotate(-2deg) scale(.84)',
        },
      ], {
        duration,
        easing: 'cubic-bezier(.2, .72, .25, 1)',
        fill: 'forwards',
      });
      animation.onfinish = () => {
        /*
         * 整堆到达桌心后不能直接删掉再随机生成筹码。
         * 先记录每枚实体筹码当前的真实位置，再建立目标筹码，
         * 从该位置错峰散开；这样整组与散堆之间没有瞬移。
         */
        const sceneRect = this.scene.getBoundingClientRect();
        const spread = this.ensurePileZone();
        const pileRect = this.chipPile.getBoundingClientRect();
        const pileLeft = pileRect.left - sceneRect.left;
        const pileTop = pileRect.top - sceneRect.top;
        const origins = [...stack.querySelectorAll('.shared-allin-chip')]
          .map((img, index) => {
            const rect = img.getBoundingClientRect();
            return {
              x: rect.left + rect.width / 2 - sceneRect.left,
              y: rect.top + rect.height / 2 - sceneRect.top,
              // 整堆结尾有 -2° 倾斜，散开首帧要包含父容器的实际角度。
              rotation: (sourceRotations[index] || 0) - 2,
            };
          });
        global.__lastAllInSettlement = {
          origins: origins.map(point => ({
            x: point.x,
            y: point.y,
          })),
        };
        const blindRole = options && options.blindRole;
        const plannedBatch = [];
        const plannedChips = chips.map((denomination, index) => {
          const planned = this.texasLayout
            ? (blindRole
              ? this.findBlindPileLandingSpot(
                spread, blindRole, index, this.chipPile.children.length + index)
              : this.findTexasPileLandingSpot(
                spread, seatIndex, this.chipPile.children.length + index,
                plannedBatch))
            : null;
          if (planned) plannedBatch.push({ x: planned.x, y: planned.y });
          return { denomination, planned, index };
        });
        const settling = [];
        plannedChips.forEach(item => {
          const origin = origins[item.index] || {
            x: targetX,
            y: targetY,
            rotation: this.randomChipFacing(),
          };
          const rotationDelta = this.randomChipRotation(28);
          const flightEndRotation = origin.rotation + rotationDelta;
          const rotation = this.normalizeChipRotation(flightEndRotation);
          const chip = this.addPileChip(
            item.denomination,
            seatIndex,
            item.planned,
            rotation,
            Object.assign({
              deferCollapse: true,
            }, blindRole ? { blindRole } : {})
          );
          if (!chip) return;
          const landing = item.planned || { x: 0, y: 0 };
          const finalX = pileLeft + landing.x;
          const finalY = pileTop + landing.y;
          const dx = origin.x - finalX;
          const dy = origin.y - finalY;
          const finalScale = parseFloat(
            chip.style.getPropertyValue('--chip-stack-scale')) || 1;
          const startScale = .84 / finalScale;
          const lift = Math.min(12, 4 + Math.hypot(dx, dy) * .07);
          const settleDistance = Math.hypot(dx, dy);
          const duration = window.__SMOKE__ ? 80 : Math.max(
            150,
            (220 + Math.min(110, settleDistance * .75)) /
              Math.max(1, Number(global.__casinoTestSpeed) || 1)
          );
          const settleAnimation = chip.animate([
            {
              transform: 'translate(' + dx.toFixed(1) + 'px, ' +
                dy.toFixed(1) + 'px) rotate(' + origin.rotation +
                'deg) scale(' + startScale.toFixed(3) + ')',
              opacity: 1,
            },
            {
              offset: .58,
              transform: 'translate(' + (dx * .52).toFixed(1) + 'px, ' +
                (dy * .48 - lift).toFixed(1) + 'px) rotate(' +
                (origin.rotation + rotationDelta * .52) +
                'deg) scale(' + (1 - (1 - finalScale) * .45).toFixed(3) + ')',
              opacity: 1,
            },
            {
              transform: 'translate(0, 0) rotate(' + flightEndRotation +
                'deg) scale(' + finalScale.toFixed(3) + ')',
              opacity: 1,
            },
          ], {
            duration,
            delay: window.__SMOKE__ ? item.index : Math.min(90, item.index * 5),
            easing: 'cubic-bezier(.18, .76, .3, 1)',
            fill: 'both',
          });
          chip.dataset.allInSettling = 'true';
          settling.push({ chip, animation: settleAnimation });
        });
        stack.remove();
        let finished = 0;
        const finishSettling = () => {
          finished += 1;
          if (finished !== settling.length) return;
          global.__allInSettleAnimations =
            (global.__allInSettleAnimations || 0) + finished;
          this.schedulePileCollapse(seatIndex);
        };
        if (!settling.length) {
          this.schedulePileCollapse(seatIndex);
          return;
        }
        settling.forEach(item => {
          item.animation.onfinish = () => {
            delete item.chip.dataset.allInSettling;
            item.chip.dataset.allInSettled = 'true';
            item.animation.cancel();
            finishSettling();
          };
        });
      };
      global.__allInPushAnimations = (global.__allInPushAnimations || 0) + 1;
      if (options && !options.allIn) {
        global.__largeBetPushAnimations =
          (global.__largeBetPushAnimations || 0) + 1;
      }
    }

    animateBetChips(seatIndex, amount, allIn, options) {
      const chipOptions = options || {};
      const source = seatIndex === 0
        ? this.humanSeat.getBoundingClientRect()
        : this.scene.querySelector('.shared-seat[data-seat="' + seatIndex + '"]')
          ?.getBoundingClientRect();
      if (!source || !this.chipPile || !this.chipLayer) return;
      // 先建立筹码落点容器，避免第一笔下注仍瞄准默认的左上角尺寸。
      const spread = this.ensurePileZone();
      const sceneRect = this.scene.getBoundingClientRect();
      const pileRect = this.chipPile.getBoundingClientRect();
      const startX = source.left + source.width / 2 - sceneRect.left;
      const startY = source.top + source.height / 2 - sceneRect.top;
      const targetX = pileRect.left + pileRect.width / 2 - sceneRect.left;
      const targetY = pileRect.top + pileRect.height / 2 - sceneRect.top;
      const pileLeft = pileRect.left - sceneRect.left;
      const pileTop = pileRect.top - sceneRect.top;
      const chips = allIn
        ? this.visualAllInChipBreakdown(amount)
        : this.chipBreakdown(amount);
      if (allIn || chips.length >= LARGE_BET_STACK_CHIP_COUNT) {
        this.animateAllInStack(
          chips,
          seatIndex,
          startX,
          startY,
          targetX,
          targetY,
          Object.assign({}, chipOptions, { allIn: !!allIn })
        );
        return;
      }
      const blindRole = chipOptions.blindRole || null;
      const plannedBatch = [];
      chips.forEach((denomination, index) => {
        const chip = el('span', 'shared-flying-chip');
        chip.style.setProperty('--chip-image', 'url("' + denomination.image + '")');
        chip.dataset.chipValue = String(denomination.value);
        if (denomination.value === 500) {
          chip.classList.add('shared-royal-purple');
        }
        chip.style.left = startX + 'px';
        chip.style.top = startY + 'px';
        this.chipLayer.appendChild(chip);
        const layer = this.chipPile.children.length + index;
        const planned = this.texasLayout
          ? (blindRole
            ? this.findBlindPileLandingSpot(
              spread, blindRole, index, layer)
            : this.findTexasPileLandingSpot(
              spread, seatIndex, layer, plannedBatch))
          : null;
        if (planned) plannedBatch.push({ x: planned.x, y: planned.y });
        const chipTargetX = planned ? pileLeft + planned.x : targetX;
        const chipTargetY = planned ? pileTop + planned.y : targetY;
        const jitterX = this.texasLayout ? 0 : (Math.random() - .5) * 18;
        const jitterY = this.texasLayout ? 0 : (Math.random() - .5) * 12;
        const travelX = chipTargetX - startX + jitterX;
        const travelY = chipTargetY - startY + jitterY;
        const travelDistance = Math.max(1, Math.hypot(travelX, travelY));
        const arcOffset = Math.min(42, travelDistance * .08);
        const arcX = -travelY / travelDistance * arcOffset;
        const arcY = travelX / travelDistance * arcOffset - 18;
        const midTargetX = startX + travelX * .58 + arcX;
        const midTargetY = startY + travelY * .58 + arcY;
        const initialRotation = this.randomChipFacing();
        const rotationDelta = this.randomChipRotation(28);
        const plannedRotation = this.normalizeChipRotation(
          initialRotation + rotationDelta
        );
        const flightRotation = initialRotation + rotationDelta;
        const spinDirection = Math.sign(rotationDelta) || 1;
        chip.dataset.flightMidX = String(Math.round(midTargetX));
        chip.dataset.flightMidY = String(Math.round(midTargetY));
        chip.dataset.flightTargetX = String(Math.round(chipTargetX));
        chip.dataset.flightTargetY = String(Math.round(chipTargetY));
        chip.dataset.flightMode = this.texasLayout ? 'direct-random' : 'direct';
        chip.dataset.flightStartRotation = initialRotation.toFixed(1);
        chip.dataset.flightLandingRotation = plannedRotation.toFixed(1);
        chip.dataset.flightRotationDelta = rotationDelta.toFixed(1);
        chip.dataset.flightSpinDirection = spinDirection < 0 ? 'ccw' : 'cw';
        const duration = window.__SMOKE__ ? 45 : 480;
        const animation = chip.animate([
          {
            transform: 'translate(-50%, -50%) translate(0, 0) rotate(' +
              initialRotation + 'deg) scale(1)',
          },
          {
            transform: 'translate(-50%, -50%) translate(' +
              (midTargetX - startX) + 'px, ' +
              (midTargetY - startY) + 'px) rotate(' +
              (initialRotation + rotationDelta * .55) + 'deg) scale(1.06)',
            offset: .55,
          },
          {
            transform: 'translate(-50%, -50%) translate(' +
              travelX + 'px, ' + travelY + 'px) rotate(' +
              flightRotation + 'deg) scale(1)',
          },
        ], {
          duration,
          delay: window.__SMOKE__ ? index * 3 : index * 35,
          easing: 'cubic-bezier(.18, .72, .28, 1)',
          fill: 'forwards',
        });
        animation.onfinish = () => {
          chip.remove();
          this.addPileChip(
            denomination,
            seatIndex,
            planned,
            plannedRotation,
            blindRole ? { blindRole } : null
          );
        };
      });
    }

    updateChipAnimations(state) {
      const seats = state.seats || [];
      const hand = state.handNumber == null ? this.lastChipHand : state.handNumber;
      if (hand !== this.lastChipHand) {
        this.lastChipHand = hand;
        this.lastCommitted = seats.map(() => 0);
        this.pendingBlindSeats = new Map();
        if (state.smallBlindSeat != null) {
          this.pendingBlindSeats.set(state.smallBlindSeat, 'sb');
        }
        if (state.bigBlindSeat != null) {
          this.pendingBlindSeats.set(state.bigBlindSeat, 'bb');
        }
        this.clearPileChips();
      }
      const committed = seats.map(seat => Number(seat.committed || 0));
      if (this.lastCommitted.length !== committed.length) {
        this.lastCommitted = committed.slice();
      }
      committed.forEach((amount, seat) => {
        const delta = amount - (this.lastCommitted[seat] || 0);
        if (delta > 0) {
          const blindRole = this.pendingBlindSeats.get(seat);
          this.animateBetChips(
            seat,
            delta,
            !!(seats[seat] && seats[seat].allIn),
            blindRole ? { blindRole } : null
          );
          if (blindRole) this.pendingBlindSeats.delete(seat);
        }
      });
      this.lastCommitted = committed.slice();
      if ((state.phase === 'idle' || state.phase === 'over' || state.phase === 'settled') &&
          !Number(state.pot || 0) &&
          !this.showdownAnimationActive &&
          !this.potCollectionActive &&
          state.handNumber !== this.pendingPotCollectionHand) {
        this.clearPileChips();
      }
    }

    clearSharedDiscardPile() {
      if (!this.discardPile) return;
      this.discardPile.querySelector('.shared-discard-cards').innerHTML = '';
      this.discardPile.classList.add('empty');
      this.discardPile.querySelector('.shared-discard-label').textContent = '弃牌堆';
    }

    addSharedDiscardCard() {
      if (!this.discardPile) return;
      const cards = this.discardPile.querySelector('.shared-discard-cards');
      const count = cards.children.length + 1;
      const card = el('span', 'shared-discarded-card');
      card.style.setProperty('--discard-x', (((count * 5) % 7) - 3) + 'px');
      card.style.setProperty('--discard-y', (-((count * 3) % 6)) + 'px');
      card.style.setProperty('--discard-rot', (((count * 13) % 15) - 7) + 'deg');
      cards.appendChild(card);
      this.discardPile.classList.remove('empty');
      this.discardPile.querySelector('.shared-discard-label').textContent =
        '弃牌堆 · ' + count;
    }

    animateSeatFoldToPile(seat, handCount) {
      if (!this.discardLayer || !this.discardPile) return;
      const sceneRect = this.scene.getBoundingClientRect();
      const pileRect = this.discardPile.getBoundingClientRect();
      let sourceNodes;
      if (seat === 0) {
        sourceNodes = [...this.playerHand.querySelectorAll('.shared-card-slot')];
      } else {
        sourceNodes = [...this.scene.querySelectorAll(
          '.shared-table-hole-cards[data-seat="' + seat + '"] .shared-mini-cards img'
        )];
      }
      const sourceRects = sourceNodes.map(node => node.getBoundingClientRect());
      const seatRect = seat === 0
        ? this.humanSeat.getBoundingClientRect()
        : this.scene.querySelector('.shared-seat[data-seat="' + seat + '"]')
          ?.getBoundingClientRect();
      const count = Math.max(1, Number(handCount) || 2);
      let remaining = count;
      for (let index = 0; index < count; index++) {
        const start = sourceRects[index] || seatRect;
        if (!start) {
          remaining -= 1;
          continue;
        }
        const chip = el('span', 'shared-fold-card');
        chip.style.left = (start.left + start.width / 2 - sceneRect.left) + 'px';
        chip.style.top = (start.top + start.height / 2 - sceneRect.top) + 'px';
        this.discardLayer.appendChild(chip);
        const targetX = pileRect.left + pileRect.width / 2 - sceneRect.left;
        const targetY = pileRect.top + pileRect.height / 2 - sceneRect.top;
        const dx = targetX - (start.left + start.width / 2 - sceneRect.left);
        const dy = targetY - (start.top + start.height / 2 - sceneRect.top);
        const duration = window.__SMOKE__ ? 45 : 440;
        const spin = (index % 2 ? -1 : 1) * (120 + index * 18);
        const animation = chip.animate([
          { transform: 'translate(-50%, -50%) rotate(0deg) scale(1)' },
          {
            transform: 'translate(calc(-50% + ' + dx * .55 + 'px), calc(-50% + ' +
              (dy * .55 - 35) + 'px)) rotate(' + spin * .55 + 'deg) scale(1.08)',
            offset: .5,
          },
          {
            transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' +
              dy + 'px)) rotate(' + spin + 'deg) scale(.78)',
          },
        ], {
          duration,
          delay: window.__SMOKE__ ? index * 4 : index * 18,
          easing: 'cubic-bezier(.2, .7, .3, 1)',
          fill: 'forwards',
        });
        animation.onfinish = () => {
          chip.remove();
          this.addSharedDiscardCard();
          remaining -= 1;
        };
      }
      return remaining;
    }

    updateDiscardAnimations(state) {
      if (!this.showDiscardPile) return;
      const seats = state.seats || [];
      const hand = state.handNumber == null ? state.handNumber : state.handNumber;
      if (hand !== this.lastDiscardHand) {
        this.lastDiscardHand = hand;
        this.lastFolded = seats.map(seat => !!seat.folded);
        this.clearSharedDiscardPile();
        return;
      }
      if (this.lastFolded.length !== seats.length) {
        this.lastFolded = seats.map(() => false);
      }
      seats.forEach((seat, index) => {
        if (seat.folded && !this.lastFolded[index]) {
          this.animateSeatFoldToPile(index, seat.cards ? seat.cards.length : 2);
        }
      });
      this.lastFolded = seats.map(seat => !!seat.folded);
    }

    showBubble(seat, text, actionKey, audioCue) {
      if (actionKey) {
        this.playVoice(actionKey, Object.assign({ seat }, audioCue || {}));
      }
      this.scene.querySelectorAll(
        '.shared-bubble[data-seat="' + seat + '"]'
      ).forEach(node => node.remove());
      const point = this.seatPoints[seat] || [50, 36];
      const bubble = el('div', 'shared-bubble', text);
      bubble.dataset.seat = String(seat);
      if (actionKey) {
        bubble.dataset.action = actionKey;
        bubble.classList.add('action-' + actionKey);
      }
      const below = point[1] < 28;
      if (below) bubble.classList.add('bubble-below');
      bubble.style.left = point[0] + '%';
      bubble.style.top = (point[1] + (below ? 10 : -8)) + '%';
      this.scene.appendChild(bubble);
      setTimeout(() => {
        bubble.style.transition = 'opacity .35s ease';
        bubble.style.opacity = '0';
      }, this.bubbleHoldMs);
      setTimeout(() => bubble.remove(),
        this.bubbleHoldMs + this.bubbleFadeMs);
    }

    seatNode(seat, index) {
      const node = el('div', 'shared-seat' +
        (seat.active ? ' active' : '') +
        (seat.folded ? ' folded' : '') +
        (seat.bankrupt ? ' bankrupt' : '') +
        (seat.winner ? ' winner' : '') +
        (seat.team != null ? ' team-' + seat.team : ''));
      node.dataset.seat = String(index);
      const point = this.seatPoints[index] || [50, 28];
      node.style.left = point[0] + '%';
      node.style.top = point[1] + '%';
      if (this.texasLayout) {
        /*
         * 圆形头像按座位径向向外让出桌面边缘。
         * 越靠下的座位需要更大的纵向偏移，避免头像边框压到台呢。
         */
        const dx = point[0] - 50;
        const dy = point[1] - 56;
        const distance = Math.max(.001, Math.hypot(dx, dy));
        const outwardPixels = 12;
        node.style.setProperty(
          '--texas-seat-shift-x',
          (dx / distance * outwardPixels).toFixed(1) + 'px'
        );
        node.style.setProperty(
          '--texas-seat-shift-y',
          (dy / distance * outwardPixels).toFixed(1) + 'px'
        );
      }
      const chairBox = el('div', 'shared-chair');
      const avatar = el('img', 'shared-avatar');
      const avatarFile = seat.avatar ||
        AI_AVATAR_FILES[(Math.max(1, index) - 1) % AI_AVATAR_FILES.length];
      avatar.src = avatarFile.startsWith('../../')
        ? avatarFile
        : AVATAR_DIR + avatarFile;
      avatar.alt = seat.name + '对手半身像';
      chairBox.appendChild(avatar);
      node.appendChild(chairBox);

      const name = el('div', 'shared-seat-name', seat.name || ('对手' + index));
      if (this.adminEnabled && this.peekAllHands && seat.styleLabel) {
        name.appendChild(el('span', 'style-pill', seat.styleLabel));
      }
      node.appendChild(name);
      const chips = seat.bankrupt ? '出局' : ('筹码 ' + (seat.chips == null ? '-' : seat.chips));
      node.appendChild(el('div', 'shared-seat-stack', chips +
        (seat.allIn ? ' · All-in' : '') + (seat.folded ? ' · 已弃牌' : '')));
      const markers = seat.markers || (seat.blindLabel ?
        [{ label: seat.blindLabel, kind: seat.blindLabel.toLowerCase() }] : []);
      if (markers.length) {
        const markerBox = el('div', 'shared-seat-markers');
        markers.forEach(marker => {
          markerBox.appendChild(el('div', 'shared-blind-badge ' +
            marker.kind, marker.label));
        });
        node.appendChild(markerBox);
      }
      if (this.adminEnabled && this.futureWinnerEnabled &&
          seat.predictedWinner) {
        const prediction = el('div', 'shared-predicted-winner-badge',
          '预知赢家');
        node.appendChild(prediction);
      }
      node.appendChild(el('div', 'shared-seat-label', seat.label || ''));

      return node;
    }

    applyTurnHighlight(activeSeat, previousActiveSeat, state) {
      if (!this.texasLayout) {
        this.lastActiveSeat = activeSeat;
        return;
      }
      if (this.turnHandoffTimer) {
        clearTimeout(this.turnHandoffTimer);
        this.turnHandoffTimer = null;
      }
      const token = ++this.turnHandoffToken;
      const allSeats = [this.humanSeat, ...this.seatsBox.querySelectorAll('.shared-seat')];
      allSeats.forEach(node => node.classList.remove(
        'active', 'turn-hold', 'turn-handoff-out', 'turn-handoff-in'));
      const seatNode = index => {
        if (index === 0) return this.humanSeat;
        return this.seatsBox.querySelector(
          '.shared-seat[data-seat="' + index + '"]');
      };
      const nextNode = activeSeat >= 0 ? seatNode(activeSeat) : null;
      const previousNode = previousActiveSeat >= 0 ?
        seatNode(previousActiveSeat) : null;
      const shouldHandoff = previousActiveSeat != null &&
        previousActiveSeat !== activeSeat && previousNode && nextNode &&
        !['idle', 'settled', 'over'].includes(state.phase);
      this.lastActiveSeat = activeSeat;
      if (!shouldHandoff) {
        if (nextNode) nextNode.classList.add('active');
        return;
      }

      // 行动气泡先出现，旧玩家的高亮停留片刻后再交给下一位。
      previousNode.classList.add('active', 'turn-hold');
      const holdMs = window.__SMOKE__ ? 30 : 520;
      this.turnHandoffTimer = setTimeout(() => {
        if (token !== this.turnHandoffToken) return;
        this.turnHandoffTimer = null;
        previousNode.classList.remove('active', 'turn-hold');
        previousNode.classList.add('turn-handoff-out');
        nextNode.classList.add('active', 'turn-handoff-in');
        setTimeout(() => {
          previousNode.classList.remove('turn-handoff-out');
          nextNode.classList.remove('turn-handoff-in');
        }, window.__SMOKE__ ? 30 : 430);
      }, holdMs);
    }

    tableHoleCardsNode(seat, index) {
      const holder = el('div', 'shared-table-hole-cards' +
        (seat.winner ? ' winner' : '') +
        (seat.folded ? ' folded' : ''));
      holder.dataset.seat = String(index);
      const point = this.seatPoints[index] || [50, 25];
      /*
       * 4–7 人桌保持原有紧凑环；8–10 人桌改为更宽的桌缘环，
       * 横向更靠近头像，纵向收进桌面上下边界，避免手牌散落到桌外。
       */
      const manySeats = this.seatPoints.length >= 8;
      let handX = 50 + (point[0] - 50) * .64;
      let handY = 50 + (point[1] - 50) * .64;
      if (this.seatPoints.length === 8) {
        [handX, handY] = texasEightSeatHandPoint(index);
      } else if (manySeats) {
        /*
         * 保持头像环的座位角度，再缩成一个更扁的小椭圆：
         * 横向半径仍接近头像环，纵向半径缩到 20，形成桌面内圈。
         */
        const seatAngle = Math.atan2(
          (point[1] - 56) / 50,
          (point[0] - 50) / 44
        );
        handX = Math.max(14, Math.min(86,
          50 + Math.cos(seatAngle) * 44));
        handY = Math.max(24, Math.min(64,
          44 + Math.sin(seatAngle) * 20));
      }
      const handPoint = [handX, handY];
      holder.style.left = handPoint[0] + '%';
      holder.style.top = handPoint[1] + '%';
      const handAngle = radialHandAngle(handPoint, [50, 50]);
      holder.style.setProperty('--hand-angle', handAngle + 'deg');
      holder.dataset.handAngle = String(handAngle);
      const cards = el('div', 'shared-mini-cards');
      const miniEntries = seat.holeCards || seat.cards || [];
      const miniSpacing = miniEntries.length > 13 ? 5 : 12;
      miniEntries.forEach((entry, cardIndex) => {
        const img = document.createElement('img');
        const card = entryCard(entry);
        const faceUp = this.peekAllHands || cardFace(entry);
        img.src = CARD_DIR + (faceUp && card ? cardFile(card) : cardBackFile());
        img.alt = faceUp && card ? card.id : '牌背';
        if (faceUp && card) img.classList.add('shared-face-card');
        img.style.left = (cardIndex * miniSpacing) + 'px';
        img.style.zIndex = String(cardIndex + 1);
        img.style.transform = 'rotate(' +
          ((cardIndex - (miniEntries.length - 1) / 2) * 2.2) + 'deg)';
        cards.appendChild(img);
      });
      holder.appendChild(cards);
      return holder;
    }

    avoidTableHoleCardOverlap() {
      if (!this.tableHoleCardsLayer.children.length) return;
      const sceneRect = this.scene.getBoundingClientRect();
      const feltRect = this.scene.querySelector('.casino-felt')
        ?.getBoundingClientRect();
      const communityRect = this.communityCards.getBoundingClientRect();
      if (!communityRect.width || !communityRect.height) return;
      const gap = 10;
      [...this.tableHoleCardsLayer.children].forEach(holder => {
        const rect = holder.getBoundingClientRect();
        const overlap = Math.max(0,
          Math.min(rect.right, communityRect.right + gap) -
            Math.max(rect.left, communityRect.left - gap)) *
          Math.max(0,
            Math.min(rect.bottom, communityRect.bottom + gap) -
              Math.max(rect.top, communityRect.top - gap));
        if (!overlap) return;
        const currentX = rect.left + rect.width / 2;
        const currentY = rect.top + rect.height / 2;
        const candidates = [
          [communityRect.left - gap - rect.width / 2, currentY],
          [communityRect.right + gap + rect.width / 2, currentY],
          [currentX, communityRect.bottom + gap + rect.height / 2],
          [currentX, communityRect.top - gap - rect.height / 2],
        ];
        const insideTable = point => {
          if (!feltRect) return true;
          const nx = (point[0] - (feltRect.left + feltRect.width / 2)) /
            (feltRect.width / 2);
          const ny = (point[1] - (feltRect.top + feltRect.height / 2)) /
            (feltRect.height / 2);
          return nx * nx + ny * ny <= .94;
        };
        const valid = candidates
          .filter(point => point[0] >= sceneRect.left + rect.width / 2 &&
            point[0] <= sceneRect.right - rect.width / 2 &&
            point[1] >= sceneRect.top + rect.height / 2 &&
            point[1] <= sceneRect.bottom - rect.height / 2 &&
            insideTable(point))
          .sort((left, right) =>
            Math.hypot(left[0] - currentX, left[1] - currentY) -
            Math.hypot(right[0] - currentX, right[1] - currentY));
        if (!valid.length) return;
        holder.style.left =
          ((valid[0][0] - sceneRect.left) / sceneRect.width * 100) + '%';
        holder.style.top =
          ((valid[0][1] - sceneRect.top) / sceneRect.height * 100) + '%';
      });
    }

    renderHumanCards(state) {
      this.lastState = state;
      const seat = (state.seats && state.seats[0]) || { cards: [] };
      const showdownHoleCards = this.showdownHoleOnly &&
        state.phase === 'settled' && seat.holeCards
        ? seat.holeCards : null;
      const cards = (showdownHoleCards || seat.cards || []).slice();
      const selectedCards = new Set(state.selectedCards || []);
      this.playerHand.innerHTML = '';
      const justFolded = !!seat.folded && !this.lastHumanFolded;
      this.lastHumanFolded = !!seat.folded;
      if (!seat.folded) this.foldedHandHidden = false;
      const hideFoldedHand = !!seat.folded && !!this.foldedHandHidden;
      this.playerHand.hidden = hideFoldedHand;
      if (hideFoldedHand) {
        this.playerHand.classList.remove('fan-mode');
        this.fanCanReveal = false;
        this.fanCardCount = 0;
        this.playerCardsLabel.textContent = '已弃牌 · 手牌已进入弃牌堆';
        this.playerRank.textContent = '';
        this.humanName.textContent = (seat.name || '你') + ' · 已弃牌';
        this.humanStack.textContent = '筹码 ' + (seat.chips == null ? '-' : seat.chips);
        return;
      }
      const count = cards.length;
      const multiRowRack = this.guandanLayout && count > 18 &&
        !showdownHoleCards;
      const cardsPerRow = multiRowRack ? Math.ceil(count / 3) : count;
      const center = (count - 1) / 2;
      const signature = cards.map(entry => {
        const card = entryCard(entry);
        return card ? card.id : 'back';
      }).join('|');
      if (signature !== this.fanSignature) {
        this.fanSignature = signature;
        this.fanRevealed = false;
        this.fanStep = 0;
      }
      const hasFaceUpCard = cards.some(entry => cardFace(entry));
      const fanMode = this.fanEnabled && count > 1 &&
        hasFaceUpCard && state.phase !== 'settled' && !seat.folded;
      const visibleFanCount = Math.min(count, this.fanStep + 1);
      this.fanCardCount = count;
      this.fanCanReveal = fanMode;
      this.playerHand.classList.toggle('fan-mode', fanMode);
      const spacing = count <= 3 ? 76 :
        (count <= 5 ? 60 : (count <= 13 ? 38 : (count <= 20 ? 29 : 21)));
      cards.forEach((entry, index) => {
        const slot = el('div', 'shared-card-slot');
        const card = entryCard(entry);
        const showFace = fanMode ? (this.fanRevealed && cardFace(entry)) : cardFace(entry);
        const img = document.createElement('img');
        img.src = CARD_DIR + (showFace && card ? cardFile(card) : cardBackFile());
        img.alt = showFace && card ? card.id : '牌背';
        img.draggable = false;
        if (showFace && card) img.classList.add('shared-face-card');
        slot.appendChild(img);
        const hiddenByFan = fanMode && this.fanRevealed && index >= visibleFanCount;
        let angle;
        let x;
        let y;
        if (multiRowRack) {
          const row = Math.floor(index / cardsPerRow);
          const rowStart = row * cardsPerRow;
          const rowCount = Math.min(cardsPerRow, count - rowStart);
          const rowIndex = index - rowStart;
          const rowCenter = (rowCount - 1) / 2;
          angle = 0;
          x = (rowIndex - rowCenter) * 46;
          y = row * 64;
        } else if (fanMode && this.fanRevealed) {
          if (hiddenByFan) {
            angle = 0;
            x = 0;
          } else {
            const shownCenter = (visibleFanCount - 1) / 2;
            angle = (index - shownCenter) * 7;
            x = (index - shownCenter) * 68;
          }
        } else {
          angle = count <= 5 ? (index - center) * 7 :
            (count <= 13 ? (index - center) * 1.4 : (index - center) * .8);
          x = (index - center) * spacing;
        }
        const selected = selectedCards.has(index);
        if (!multiRowRack) {
          y = Math.abs(index - center) * (count <= 5 ? 3 : 1);
        }
        if (selected) y -= 22;
        // 选中的牌抬起但保持在后续牌下方，露出上半部且不阻挡继续点选。
        slot.style.zIndex = String(selected ? 1 :
          (hiddenByFan ? 100 - index : 10 + index));
        slot.style.transform = 'translateX(calc(-50% + ' + x + 'px)) translateY(' +
          y + 'px) rotate(' + angle + 'deg)';
        slot.dataset.cardIndex = String(index);
        if (showdownHoleCards) slot.dataset.showdownHole = 'true';
        if (state.cardsClickable) {
          slot.classList.add('clickable');
          if (selected) slot.classList.add('selected');
          slot.addEventListener('click', () => this.onCardClick(index));
        }
        if (hiddenByFan) {
          slot.classList.add('fan-hidden');
        }
        this.playerHand.appendChild(slot);
      });
      const fanHint = fanMode
        ? (!this.fanRevealed ? ' · 点击看牌' :
          (this.fanStep < count - 1 ? ' · 滑动开扇' : ' · 手牌已展开'))
        : '';
      this.playerCardsLabel.textContent = (state.playerCardsLabel || '') +
        (showdownHoleCards ? ' · 摊牌底牌' : '') + fanHint;
      this.playerRank.textContent = this.showHandHints ?
        (state.playerRank || '') : '';
      this.humanName.textContent = (seat.name || '你') +
        (seat.folded ? ' · 已弃牌' : '') +
        (seat.allIn ? ' · All-in' : '');
      this.humanStack.textContent = '筹码 ' + (seat.chips == null ? '-' : seat.chips);
      this.humanMarkers.innerHTML = '';
      const humanMarkers = seat.markers || (seat.blindLabel ?
        [{ label: seat.blindLabel, kind: seat.blindLabel.toLowerCase() }] : []);
      humanMarkers.forEach(marker => {
        this.humanMarkers.appendChild(el('div', 'shared-blind-badge ' +
          marker.kind, marker.label));
      });
      if (this.adminEnabled && this.futureWinnerEnabled &&
          seat.predictedWinner) {
        this.humanMarkers.appendChild(el(
          'div', 'shared-predicted-winner-badge', '预知赢家'
        ));
      }
      this.humanMarkers.hidden = !this.humanMarkers.children.length;
      if (justFolded) {
        // 先让弃牌动画从原手牌位置起飞，下一帧再清空玩家手牌区域。
        requestAnimationFrame(() => {
          this.foldedHandHidden = true;
          if (this.lastState) this.renderHumanCards(this.lastState);
        });
      }
    }

    animateFanMovement(beforeRects) {
      if (!beforeRects || !beforeRects.length) return;
      const slots = [...this.playerHand.querySelectorAll('.shared-card-slot')];
      let animated = 0;
      slots.forEach((slot, index) => {
        if (slot.classList.contains('fan-hidden') || !beforeRects[index]) return;
        const after = slot.getBoundingClientRect();
        const before = beforeRects[index];
        const dx = before.left - after.left;
        const dy = before.top - after.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        const targetTransform = getComputedStyle(slot).transform;
        slot.animate([
          {
            opacity: .45,
            transform: 'translate(' + dx + 'px, ' + dy + 'px) ' +
              (targetTransform === 'none' ? '' : targetTransform),
          },
          {
            opacity: 1,
            transform: targetTransform === 'none' ? 'none' : targetTransform,
          },
        ], {
          duration: window.__SMOKE__ ? 45 : (window.__casinoTestSpeed ? 260 / window.__casinoTestSpeed : 260),
          easing: 'cubic-bezier(.2, .72, .28, 1)',
        });
        animated += 1;
      });
      if (animated) {
        window.__fanAnimationCount = (window.__fanAnimationCount || 0) + animated;
      }
    }

    revealHumanHand() {
      if (!this.lastState || !this.lastState.seats || !this.lastState.seats[0]) {
        return false;
      }
      const cards = this.lastState.seats[0].cards || [];
      if (!cards.length || this.lastState.phase === 'settled') return false;
      const beforeRects = [...this.playerHand.querySelectorAll('.shared-card-slot')]
        .map(slot => slot.getBoundingClientRect());
      this.fanRevealed = true;
      this.fanStep = Math.max(0, cards.length - 1);
      this.renderHumanCards(this.lastState);
      requestAnimationFrame(() => this.animateFanMovement(beforeRects));
      global.__advancedHandReveals = (global.__advancedHandReveals || 0) + 1;
      return true;
    }

    updateCards(state) {
      this.communityCards.innerHTML = '';
      const community = state.community || [];
      community.forEach(entry => {
        const card = entryCard(entry);
        const img = document.createElement('img');
        img.src = CARD_DIR + (cardFace(entry) && card ? cardFile(card) : cardBackFile());
        img.alt = cardFace(entry) && card ? card.id : '牌背';
        if (cardFace(entry) && card) img.classList.add('shared-face-card');
        this.communityCards.appendChild(img);
      });
      this.communityLabel.textContent = state.communityLabel || '';
      this.community.style.display = community.length || state.communityLabel ? 'flex' : 'none';
    }

    clearTableChipPreview() {
      if (!this.tableChipStack || !this.tableChipDrop) return;
      this.tableChipStack.innerHTML = '';
      this.tableChipDrop.classList.remove(
        'has-bet-preview', 'is-visible', 'is-drop-ready',
        'is-receiving-chip'
      );
    }

    renderTableChipPreview(chips) {
      if (!this.tableChipStack || !this.tableChipDrop) return;
      this.tableChipStack.innerHTML = '';
      const visibleChips = Array.isArray(chips) ? chips.slice(0, 10) : [];
      visibleChips.forEach((denomination, index) => {
        const image = document.createElement('img');
        if (denomination.value === 500) {
          image.classList.add('shared-royal-purple');
        }
        image.dataset.chipValue = String(denomination.value);
        image.src = denomination.image;
        image.alt = '';
        image.style.zIndex = String(index + 1);
        this.tableChipStack.appendChild(image);
      });
      this.tableChipDrop.classList.toggle(
        'has-bet-preview', visibleChips.length > 0
      );
      this.tableChipDrop.dataset.chipCount = String(visibleChips.length);
    }

    chipPointInsideTable(event) {
      const felt = this.scene &&
        this.scene.querySelector('.casino-felt');
      if (!felt) return false;
      const rect = felt.getBoundingClientRect();
      return event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
    }

    renderActions(state, openForHumanTurn) {
      this.actions.innerHTML = '';
      this.clearTableChipPreview();
      this.actions.classList.toggle('preview', !!state.actionsPreview);
      const actionItems = Array.isArray(state.actions) ? state.actions : [];
      this.playerActionsAvailable = this.texasLayout &&
        actionItems.length > 0;
      this.humanSeat.classList.toggle(
        'has-player-actions', this.playerActionsAvailable
      );
      if (!this.playerActionsAvailable) {
        this.togglePlayerActionMenu(false);
      } else if (openForHumanTurn) {
        // 每次真正轮到真人时自动展开；同一回合内手动关闭后不再反复弹出。
        this.togglePlayerActionMenu(true);
      }
      let actionTitle = null;
      if (this.texasLayout && actionItems.length) {
        const inputAction = actionItems.find(action => action.input);
        const callAction = actionItems.find(action => action.action === 'call');
        const checkAction = actionItems.find(action => action.action === 'check');
        let title = 'YOUR MOVE';
        let description = '选择你的下一步行动。';
        if (inputAction) {
          title = 'RAISE TO ' + inputAction.input.value;
          description = '调节筹码后确认加注；长按并向上拖动可直接全下。';
        } else if (callAction) {
          const amount = String(callAction.label || '').match(/\d+/);
          title = 'CALL' + (amount ? ' ' + amount[0] : '');
          description = '跟注当前下注，继续保留在这手牌中。';
        } else if (checkAction) {
          title = 'CHECK';
          description = '无需新增投入，继续进入下一阶段。';
        }

        const head = el('div', 'shared-action-head');
        head.appendChild(el(
          'div',
          'shared-action-kicker',
          'TABLE ' + String(state.handNumber || 1).padStart(2, '0') +
            (state.actionsPreview ? ' · NEXT TURN' : ' · YOUR MOVE')
        ));
        actionTitle = el('div', 'shared-action-title', title);
        head.appendChild(actionTitle);
        head.appendChild(el('div', 'shared-action-copy',
          state.actionsPreview ? '等待对手行动 · 操作预览' : description));
        this.actions.appendChild(head);
      }
      if (this.texasLayout && state.actionsPreview) {
        this.actions.appendChild(el(
          'div', 'shared-actions-preview-note', '等待轮到你 · 操作预览'
        ));
      }
      actionItems.forEach(action => {
        if (action.input) {
          const actionKind = action.kind || '';
          const wrapper = el('div', 'shared-bet-action ' + actionKind);
          wrapper.appendChild(el('div', 'shared-bet-caption',
            action.input.caption || '金额'));
          const chipVisual = el('div', 'shared-bet-chip-visual');
          const chipTotal = el('div', 'shared-bet-chip-total');
          wrapper.appendChild(chipVisual);
          wrapper.appendChild(chipTotal);
          const chipTools = el('div', 'shared-bet-chip-tools');
          const chipHelpers = el('div', 'shared-bet-chip-helpers');
          const chipDragEnabled = this.chipDragBetting && !action.disabled;
          if (chipDragEnabled) {
            wrapper.dataset.chipDrag = 'true';
            chipTools.dataset.chipDrag = 'true';
          }
          const button = el('button',
            'shared-drag-bet ' + actionKind, action.label || '确认');
          button.dataset.labelZh = action.label || '确认';
          const gauge = el('div', 'shared-bet-gauge');
          gauge.setAttribute('aria-hidden', 'true');
          const cancelButton = el('button', 'shared-bet-cancel', '取消');
          cancelButton.type = 'button';
          cancelButton.hidden = true;
          const minimum = Number(action.input.min);
          const maximum = Number(action.input.max);
          const step = Number(action.input.step || 10);
          const defaultValue = Math.max(minimum,
            Math.min(maximum, Number(action.input.value != null ? action.input.value : minimum)));
          let value = defaultValue;
          let pointerActive = false;
          let adjusting = false;
          let pendingConfirm = false;
          let pointerId = null;
          let startY = 0;
          let startValue = value;
          let holdTimer = null;
          let suppressClick = false;
          const chipSteps = [];
          const renderChipStack = function () {
            chipVisual.innerHTML = '';
            const chips = this.chipBreakdown(value);
            chips.slice(0, 12).forEach((denomination, index) => {
              const img = document.createElement('img');
              if (denomination.value === 500) {
                img.classList.add('shared-royal-purple');
              }
              img.dataset.chipValue = String(denomination.value);
              img.src = denomination.image;
              img.alt = denomination.value + ' 筹码';
              img.style.zIndex = String(index + 1);
              chipVisual.appendChild(img);
            });
            chipTotal.textContent = '筹码合计 ' + value;
            wrapper.dataset.betValue = String(value);
            this.renderTableChipPreview(chips);
          }.bind(this);
          const renderValue = function () {
            button.textContent = pendingConfirm
              ? '确认 ' + (action.label || '确认') + ' ' + value
              : (adjusting ? '松手 ' : '') + (action.label || '确认') + ' ' + value;
            if (actionTitle) actionTitle.textContent = 'RAISE TO ' + value;
            const progress = maximum === minimum ? 0 :
              (value - minimum) / (maximum - minimum) * 100;
            wrapper.style.setProperty('--bet-progress', progress.toFixed(1) + '%');
            renderChipStack();
          };
          const setValue = function (next, preserveSteps) {
            const snapped = minimum + Math.round((next - minimum) / step) * step;
            value = Math.max(minimum, Math.min(maximum, snapped));
            if (!preserveSteps) chipSteps.length = 0;
            renderValue();
          };
          const addChipValue = function (amount) {
            const before = value;
            setValue(value + amount, true);
            if (value > before) chipSteps.push(value - before);
          };
          const chipPointInsideDrop = function (event) {
            return this.chipPointInsideTable(event);
          }.bind(this);
          this.chipCatalogue().filter(denomination =>
            denomination.quick !== false
          ).slice().reverse().forEach(denomination => {
            const chipButton = el('button', 'shared-bet-chip-add');
            chipButton.type = 'button';
            chipButton.dataset.value = String(denomination.value);
            if (chipDragEnabled) {
              chipButton.dataset.chipDraggable = 'true';
              chipButton.style.setProperty(
                '--chip-stack-image',
                'url("' + denomination.image + '")'
              );
            }
            const chipImage = document.createElement('img');
            if (denomination.value === 500) {
              chipImage.classList.add('shared-royal-purple');
            }
            chipImage.dataset.chipValue = String(denomination.value);
            chipImage.src = denomination.image;
            chipImage.alt = '';
            chipButton.appendChild(chipImage);
            chipButton.appendChild(el('span', '', '+' + denomination.value));
            chipButton.addEventListener('click', function (event) {
              event.stopPropagation();
              if (chipButton.dataset.suppressClick === '1') {
                delete chipButton.dataset.suppressClick;
                event.preventDefault();
                return;
              }
              addChipValue(denomination.value);
            });
            if (chipDragEnabled) {
              let drag = null;
              chipButton.addEventListener('pointerdown', function (event) {
                if (event.button !== 0 || pendingConfirm || chipButton.disabled) {
                  return;
                }
                drag = {
                  id: event.pointerId,
                  startX: event.clientX,
                  startY: event.clientY,
                  moved: false,
                  ghost: null,
                };
                chipButton.setPointerCapture(event.pointerId);
              });
              chipButton.addEventListener('pointermove', function (event) {
                if (!drag || drag.id !== event.pointerId) return;
                const distance = Math.hypot(
                  event.clientX - drag.startX,
                  event.clientY - drag.startY
                );
                if (!drag.moved && distance < 7) return;
                event.preventDefault();
                if (!drag.moved) {
                  drag.moved = true;
                  chipButton.classList.add('is-chip-dragging');
                  wrapper.classList.add('chip-drag-active');
                  this.tableChipDrop.classList.add('is-visible');
                  const ghost = el('div', 'shared-chip-drag-ghost');
                  const ghostImage = document.createElement('img');
                  ghostImage.src = denomination.image;
                  ghostImage.alt = '';
                  ghost.appendChild(ghostImage);
                  document.body.appendChild(ghost);
                  drag.ghost = ghost;
                }
                drag.ghost.style.left = event.clientX + 'px';
                drag.ghost.style.top = event.clientY + 'px';
                this.tableChipDrop.classList.toggle(
                  'is-drop-ready', chipPointInsideDrop(event)
                );
              }.bind(this));
              const finishChipDrag = function (event, cancelled) {
                if (!drag || drag.id !== event.pointerId) return;
                const moved = drag.moved;
                const ghost = drag.ghost;
                const accepted = !cancelled && chipPointInsideDrop(event);
                chipButton.classList.remove('is-chip-dragging');
                wrapper.classList.remove('chip-drag-active');
                this.tableChipDrop.classList.remove('is-drop-ready');
                if (chipButton.hasPointerCapture(event.pointerId)) {
                  chipButton.releasePointerCapture(event.pointerId);
                }
                drag = null;
                if (!moved) return;
                chipButton.dataset.suppressClick = '1';
                window.setTimeout(() => {
                  if (chipButton.dataset.suppressClick === '1') {
                    delete chipButton.dataset.suppressClick;
                  }
                }, 80);
                if (!ghost) return;
                const target = accepted ? this.tableChipDrop : chipButton;
                const targetRect = target.getBoundingClientRect();
                const dx = targetRect.left + targetRect.width / 2 - event.clientX;
                const dy = targetRect.top + targetRect.height / 2 - event.clientY;
                const reduced = window.matchMedia &&
                  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                const animation = reduced ? null : ghost.animate([
                  {
                    opacity: 1,
                    transform: 'translate(-50%, -50%) rotate(8deg) scale(1.05)',
                  },
                  {
                    opacity: accepted ? 0 : .4,
                    transform: 'translate(calc(-50% + ' + dx +
                      'px), calc(-50% + ' + dy + 'px)) rotate(0deg) scale(.58)',
                  },
                ], {
                  duration: accepted ? 190 : 150,
                  easing: 'cubic-bezier(.2,.72,.28,1)',
                });
                const finish = () => {
                  ghost.remove();
                  this.tableChipDrop.classList.remove('is-visible');
                  if (!accepted) return;
                  this.tableChipDrop.classList.add('is-receiving-chip');
                  window.setTimeout(() => {
                    this.tableChipDrop.classList.remove('is-receiving-chip');
                  }, 220);
                  addChipValue(denomination.value);
                  this.playBet();
                };
                if (animation) animation.finished.then(finish).catch(finish);
                else finish();
              }.bind(this);
              chipButton.addEventListener('pointerup', function (event) {
                finishChipDrag(event, false);
              });
              chipButton.addEventListener('pointercancel', function (event) {
                finishChipDrag(event, true);
              });
            }
            chipTools.appendChild(chipButton);
          });
          const undoButton = el('button', 'shared-bet-chip-helper', '撤回一枚');
          const resetButton = el('button', 'shared-bet-chip-helper', '重置');
          undoButton.type = 'button';
          resetButton.type = 'button';
          undoButton.addEventListener('click', function (event) {
            event.stopPropagation();
            const amount = chipSteps.pop();
            if (amount) setValue(value - amount, true);
          });
          resetButton.addEventListener('click', function (event) {
            event.stopPropagation();
            setValue(defaultValue, false);
          });
          chipHelpers.appendChild(undoButton);
          chipHelpers.appendChild(resetButton);
          button.disabled = !!action.disabled;
          button.setAttribute('aria-label', (action.input.caption || '金额') +
            '，点击使用默认值 ' + defaultValue +
            '，长按自动拉到全下，继续上下拖动可调整');
          button.addEventListener('pointerdown', function (event) {
            if (pendingConfirm) return;
            if (event.button !== 0 || button.disabled) return;
            event.preventDefault();
            pointerActive = true;
            adjusting = false;
            pointerId = event.pointerId;
            startY = event.clientY;
            startValue = value;
            button.setPointerCapture(pointerId);
            holdTimer = setTimeout(function () {
              adjusting = true;
              wrapper.classList.add('dragging');
              setValue(maximum, true);
              renderValue();
            }, window.__SMOKE__ ? 30 : 320);
          });
          button.addEventListener('pointermove', function (event) {
            if (!pointerActive || !adjusting) return;
            const span = window.__SMOKE__ ? 240 : 360;
            setValue(startValue + (startY - event.clientY) / span * (maximum - minimum));
          });
          const finishPointer = function (commit) {
            if (!pointerActive) return;
            const wasAdjusting = adjusting;
            pointerActive = false;
            adjusting = false;
            clearTimeout(holdTimer);
            holdTimer = null;
            wrapper.classList.remove('dragging');
            if (pointerId != null && button.hasPointerCapture(pointerId)) {
              button.releasePointerCapture(pointerId);
            }
            pointerId = null;
            if (commit && wasAdjusting) {
              pendingConfirm = true;
              suppressClick = true;
              cancelButton.hidden = false;
              wrapper.classList.remove('dragging');
              wrapper.classList.add('pending');
              renderValue();
            } else if (commit) {
              this.submitPlayerAction(action.action, value);
            } else {
              setValue(defaultValue, false);
            }
          }.bind(this);
          button.addEventListener('pointerup', function () { finishPointer(true); });
          button.addEventListener('pointercancel', function () { finishPointer(false); });
          button.addEventListener('click', function (event) {
            if (suppressClick) {
              suppressClick = false;
              event.preventDefault();
              return;
            }
            if (pendingConfirm && !button.disabled) {
              pendingConfirm = false;
              cancelButton.hidden = true;
              wrapper.classList.remove('pending');
              this.submitPlayerAction(action.action, value);
            } else if (event.detail === 0 && !button.disabled) {
              this.submitPlayerAction(action.action, defaultValue);
            }
          }.bind(this));
          cancelButton.addEventListener('click', function () {
            pointerActive = false;
            adjusting = false;
            pendingConfirm = false;
            cancelButton.hidden = true;
            wrapper.classList.remove('dragging', 'pending');
            setValue(defaultValue, false);
          });
          renderValue();
          wrapper.appendChild(chipTools);
          wrapper.appendChild(button);
          wrapper.appendChild(chipHelpers);
          wrapper.appendChild(gauge);
          wrapper.appendChild(cancelButton);
          this.actions.appendChild(wrapper);
          return;
        }
        const button = el('button', action.kind || '', action.label);
        button.dataset.labelZh = action.label || '';
        button.disabled = !!action.disabled;
        button.addEventListener('click', () =>
          this.submitPlayerAction(action.action, action.value));
        this.actions.appendChild(button);
      });
      if (this.texasLayout && actionItems.length) {
        const footer = el('div', 'shared-action-footer');
        const potDots = el('span', 'shared-action-pot-dots');
        for (let index = 0; index < 3; index++) {
          potDots.appendChild(el('span', 'shared-action-pot-dot'));
        }
        footer.appendChild(potDots);
        footer.appendChild(el(
          'span',
          'shared-action-table-meta',
          'POT ' + Number(state.pot || 0) +
            ' · ' + ((state.seats && state.seats.length) || 0) + ' PLAYERS'
        ));
        this.actions.appendChild(footer);
      }
      if (!actionItems.length && state.turn) {
        this.actions.appendChild(el('div', 'shared-waiting', state.turn));
      }
      this.turnBanner.textContent = state.turn || '等待行动';
    }

    positionDealerToken(state) {
      if (this.texasLayout) {
        // 德州按钮位改用座位旁的 BTN 徽章，桌面不再绘制圆形 D 标记。
        this.buck.style.display = 'none';
        return;
      }
      if (state.dealer == null || state.dealer < 0) {
        this.buck.style.display = 'none';
        return;
      }
      this.buck.style.display = 'block';
      requestAnimationFrame(() => {
        const felt = this.scene.querySelector('.casino-felt').getBoundingClientRect();
        const scene = this.scene.getBoundingClientRect();
        const cx = felt.left - scene.left + felt.width / 2;
        const cy = felt.top - scene.top + felt.height / 2;
        const rx = felt.width / 2;
        const ry = felt.height / 2;
        let x;
        let y;
        if (state.dealer === 0) {
          const handCards = [...this.playerHand.querySelectorAll('img')];
          if (handCards.length) {
            const rects = handCards.map(img => img.getBoundingClientRect());
            const left = Math.min(...rects.map(rect => rect.left));
            const top = Math.min(...rects.map(rect => rect.top));
            const bottom = Math.max(...rects.map(rect => rect.bottom));
            x = left - scene.left - 52;
            y = (top + bottom) / 2 - scene.top;
          }
        }
        if (x == null) {
          const seat = this.seatPoints[state.dealer] || [50, 10];
          const sx = scene.width * seat[0] / 100;
          const sy = scene.height * seat[1] / 100;
          const angle = Math.atan2((sy - cy) / ry, (sx - cx) / rx);
          x = cx + Math.cos(angle) * rx * .76;
          y = cy + Math.sin(angle) * ry * .76;
        }
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny > .9) {
          const scale = Math.sqrt(.9 / (nx * nx + ny * ny));
          x = cx + (x - cx) * scale;
          y = cy + (y - cy) * scale;
        }
        this.buck.style.left = (x / scene.width * 100) + '%';
        this.buck.style.top = (y / scene.height * 100) + '%';
      });
    }

    /* 显示当前托管算法的决策理由；传空字符串即隐藏。 */
    setAiReason(text) {
      const reason = text || '';
      if (this.aiReason) {
        this.aiReason.hidden = !reason;
        this.aiReason.textContent = reason;
      }
      if (this.statusAiReason) {
        this.statusAiReason.hidden = !reason;
        this.statusAiReason.textContent = reason;
      }
    }

    render(state) {
      if (state.handNumber === 0) {
        // 重新开桌或切换人数后，新牌局会再次从第 1 手开始；同步清空上局动画标记。
        this.lastShowdownHand = null;
        this.pendingShowdownHand = null;
        this.lastCollectedHand = null;
        this.pendingPotCollectionHand = null;
        this.lastDealHand = null;
        this.lastCommunityCount = 0;
        this.lastWinSoundHand = null;
        this.lastCardCount = 0;
        this.lastPot = 0;
        this.lastActiveSeat = null;
        this.profileSettlementOpen = false;
      }
      const seats = state.seats || [];
      const activeSeat = seats.findIndex(seat => seat.active);
      const previousActiveSeat = this.lastActiveSeat;
      const humanTurnStarted = this.texasLayout &&
        activeSeat === 0 &&
        previousActiveSeat !== 0 &&
        !!state.actions && state.actions.length > 0 &&
        !state.actionsPreview &&
        !['idle', 'settled', 'over'].includes(state.phase);
      if (this.voiceAnnouncements) this.ensureSeatVoiceProfiles(seats.length);
      this.seatPoints = seatPointsForCount(
        seats.length,
        this.texasLayout ? 'texas' :
          (this.blackjackLayout ? 'blackjack' :
            (this.guandanLayout ? 'guandan' : 'default'))
      );
      this.scene.classList.toggle('many-seats', seats.length >= 8);
      const evenSeats = this.texasLayout && seats.length % 2 === 0;
      this.scene.classList.toggle('even-players', evenSeats);
      document.body.classList.toggle('texas-even-seats', evenSeats);
      this.humanSeat.style.left = this.seatPoints[0][0] + '%';
      this.humanSeat.style.top = this.seatPoints[0][1] + '%';
      this.humanSeat.classList.remove('team-0', 'team-1');
      if (seats[0] && seats[0].team != null) {
        this.humanSeat.classList.add('team-' + seats[0].team);
      }
      this.humanSeat.style.transform = this.texasLayout ?
        'translate(-50%, calc(-115px + ' +
          (evenSeats ? 0 : 18) + 'px))' :
        'translate(-50%, -100%)';
      this.playerZone.style.left = this.texasLayout ?
        this.seatPoints[0][0] + '%' : '';
      this.seatsBox.innerHTML = '';
      this.tableHoleCardsLayer.innerHTML = '';
      for (let index = 1; index < seats.length; index++) {
        this.seatsBox.appendChild(this.seatNode(seats[index], index));
        this.tableHoleCardsLayer.appendChild(
          this.tableHoleCardsNode(seats[index], index));
      }
      this.renderHumanCards(state);
      this.applyTurnHighlight(activeSeat, previousActiveSeat, state);
      this.updateCards(state);
      this.syncHumanTurnClock(state, activeSeat, humanTurnStarted);
      this.renderActions(state, humanTurnStarted);
      this.statusPhase.textContent = state.phaseLabel || state.phase || '牌局';
      this.statusMeta.textContent = state.status || '';
      this.progress.innerHTML = '';
      (state.progress || []).forEach((label, index) => {
        const step = el('span', 'shared-progress-step' +
          (index === state.progressIndex ? ' active' : '') +
          (index < state.progressIndex ? ' complete' : ''), label);
        this.progress.appendChild(step);
      });
      if (state.playerCounts && this.allowPlayerCountChange) {
        const { min, max, current } = state.playerCounts;
        this.playerCountRow.hidden = false;
        const signature = min + ':' + max;
        if (this.playerCountSelect.dataset.signature !== signature) {
          this.playerCountSelect.innerHTML = '';
          for (let count = min; count <= max; count++) {
            const option = document.createElement('option');
            option.value = String(count);
            option.textContent = count + ' 人';
            this.playerCountSelect.appendChild(option);
          }
          this.playerCountSelect.dataset.signature = signature;
        }
        this.playerCountSelect.value = String(current || seats.length);
      } else {
        this.playerCountRow.hidden = true;
      }
      if (this.nameStyleToggle) {
        this.nameStyle = state.nameStyle || 'simple';
        this.nameStyleToggle.textContent =
          '玩家名字：' + (state.nameStyleLabel ||
            (this.nameStyle === 'common' ? '常见' : '简单'));
      }
      this.hint.textContent = state.hint || '';
      this.pot.innerHTML = '';
      this.pot.appendChild(document.createTextNode(
        (state.potLabel || '底池') + ' ' + (state.pot || 0)));
      if (state.currentBet != null && state.currentBet > 0) {
        this.pot.appendChild(el('small', '', '　当前注 ' + state.currentBet));
      }
      this.potSide.textContent = this.pot.textContent;
      if (this.texasLayout && this.chipPile) {
        const potValue = Math.max(0, Number(state.pot) || 0);
        this.chipPile.classList.toggle('empty', potValue === 0);
        this.chipPile.dataset.pot = String(potValue);
        this.chipPile.setAttribute(
          'aria-label',
          potValue ? '当前底池 ' + potValue + '，点击查看' : '当前没有底池筹码'
        );
      }

      this.logBox.innerHTML = '';
      const replay = (state.replay || []).slice(-80);
      if (replay.length) {
        const suitSymbols = { S: '♠', H: '♥', D: '♦', C: '♣' };
        const cardText = id => String(id || '').replace(
          /^(10|[2-9AJQK])([SHDC])$/,
          (match, rank, suit) => rank + (suitSymbols[suit] || suit)
        );
        replay.forEach(event => {
          const entry = el('div', 'shared-replay-entry' +
            (event.seat === 0 ? ' human-action' : ''));
          const head = el('div', 'shared-replay-head',
            '#' + event.handNumber + ' · ' + event.phase +
            ' · 底池 ' + event.pot);
          const line = el('div', 'shared-replay-line', event.text);
          const details = document.createElement('details');
          details.className = 'shared-replay-snapshot';
          const summary = document.createElement('summary');
          summary.textContent = '牌桌快照';
          details.appendChild(summary);
          const board = el('div', 'shared-replay-board',
            '公共牌：' + (event.community.length ?
              event.community.map(cardText).join(' ') : '无'));
          details.appendChild(board);
          (event.players || []).forEach(player => {
            const row = el('div', 'shared-replay-player' +
              (player.folded ? ' folded' : ''));
            row.textContent = player.name + '：' +
              (player.hole.length ?
                player.hole.map(cardText).join(' ') : '无底牌') +
              ' · 筹码 ' + player.chips +
              (player.folded ? ' · 已弃牌' : '');
            details.appendChild(row);
          });
          entry.appendChild(head);
          entry.appendChild(line);
          entry.appendChild(details);
          this.logBox.appendChild(entry);
        });
      } else {
        (state.logs || []).slice(-30).forEach(line => {
          this.logBox.appendChild(el('div', '', line));
        });
      }
      this.logBox.scrollTop = this.logBox.scrollHeight;
      this.positionDealerToken(state);
      const animatedDeal = this.animateDealJobs(state);
      this.maybeAnimateShowdown(state);
      this.maybeCollectPot(state);
      this.maybePlayWinSound(state);
      this.updateChipAnimations(state);
      this.updateDiscardAnimations(state);
      this.recordProfileHand(state);
      if (this.testSkipPhaseButton) {
        this.testSkipPhaseButton.disabled =
          !['preflop', 'flop', 'turn', 'river'].includes(state.phase) ||
          this.dealAnimationActive || this.showdownAnimationActive;
      }
      if (this.testStatus) {
        this.testStatus.textContent = '阶段：' + (state.phaseLabel || state.phase || '-') +
          ' · 玩家：' + seats.length + ' · 底池：' + (state.pot || 0) +
          (state.testGuaranteedWin ? ' · 稳赢牌已准备' : '') +
          (state.testCoolerHand ? ' · 冤家牌已准备' : '');
      }
      if (this.guaranteedWinButton) {
        const armed = !!state.testGuaranteedWin;
        this.guaranteedWinButton.textContent =
          armed ? '稳赢牌：下一手已准备' : '下一手稳赢牌';
        this.guaranteedWinButton.classList.toggle('active', armed);
        this.guaranteedWinButton.setAttribute(
          'aria-pressed',
          armed ? 'true' : 'false'
        );
      }
      if (this.coolerHandButton) {
        const armed = !!state.testCoolerHand;
        this.coolerHandButton.textContent =
          armed ? '冤家牌：下一手已准备' : '下一手冤家牌';
        this.coolerHandButton.classList.toggle('active', armed);
        this.coolerHandButton.setAttribute(
          'aria-pressed',
          armed ? 'true' : 'false'
        );
      }
      if (this.testOpponentSelect) {
        const opponents = seats.slice(1);
        const signature = opponents.map(seat => seat.name).join('|');
        if (this.testOpponentSelect.dataset.signature !== signature) {
          const previous = this.testOpponentSelect.value;
          this.testOpponentSelect.innerHTML = '';
          opponents.forEach((seat, index) => {
            const option = document.createElement('option');
            option.value = String(index + 1);
            option.textContent = seat.name;
            this.testOpponentSelect.appendChild(option);
          });
          this.testOpponentSelect.dataset.signature = signature;
          if (previous && opponents[Number(previous) - 1]) {
            this.testOpponentSelect.value = previous;
          }
        }
      }

      const cardCount = seats.reduce((sum, seat) => sum + ((seat.cards && seat.cards.length) || 0), 0) +
        (state.community || []).length;
      if (cardCount > this.lastCardCount && !animatedDeal) this.playDeal();
      if ((state.pot || 0) > this.lastPot) this.playBet();
      this.lastCardCount = cardCount;
      this.lastPot = state.pot || 0;
    }
  }

  CasinoUI.seatPointsForCount = seatPointsForCount;
  CasinoUI.texasEightSeatHandPoint = texasEightSeatHandPoint;
  global.CasinoUI = CasinoUI;
})(window);
