/* 界面与交互层：绿色圆桌，每手由庄家担任荷官。
 * 发牌时牌从庄家座位逐张飞向各座位（只更新目标位置，避免整页重绘闪烁）；
 * 玩家手牌为扇形，看牌阶段逐张展开；含 AI 延迟、实时牌型与自动理牌。 */
(function () {
  'use strict';

  const FanLayout = window.CasinoCardFanLayout;
  const IMG_DIR = '../../assets/cards/';
  const AVATAR_DIR = '../../assets/avatars/';
  // AI 头像池按座位顺序稳定轮换。
  const AI_AVATAR_FILES = [
    'opponent-default.png',
    'opponent-hook.png',
  ];
  const FAST = typeof window !== 'undefined' && window.__SMOKE__ === true;
  const FLY_BASE = FAST ? 18 : 230;
  const FLY_PER_PX = FAST ? 0.03 : 0.3;
  const DEAL_GAP = FAST ? 8 : 65;
  const BUBBLE_MS = FAST ? 120 : 1400; // AI 行动气泡停留时间
  // 键名继续保留，兼容已经保存的本地设置；颜色改为独立牌背文件。
  const CARD_BACK_STYLES = {
    blue: {
      label: '海军蓝',
      color: 'navy',
      file: 'card_back.png',
    },
    burgundy: {
      label: '酒红',
      color: 'oxblood',
      file: 'card_back-members-band-oxblood.svg',
    },
    green: {
      label: '墨绿',
      color: 'forest',
      file: 'card_back-members-band-forest.svg',
    },
    charcoal: {
      label: '石墨',
      color: 'graphite',
      file: 'card_back-members-band-graphite.svg',
    },
  };
  const CARD_BACK_DESIGNS = {
    classic: { label: '会员色带' },
    ornate: { label: '雕花牌背', file: 'card_back-ornate.svg' },
  };
  const CHIP_DENOMINATIONS = [
    { value: 500, color: '#5B1665', label: '紫 500', image: '../../assets/ui/chips/chip-purple-500.png' },
    { value: 100, color: '#171A1D', label: '黑 100', image: '../../assets/ui/chips/chip-black-100.png' },
    { value: 50, color: '#8A2638', label: '红 50', image: '../../assets/ui/chips/chip-blue-50.png' },
    { value: 20, color: '#176347', label: '绿 20', image: '../../assets/ui/chips/chip-green-20.png' },
    { value: 10, color: '#2E4D8F', label: '蓝 10', image: '../../assets/ui/chips/chip-cyan-10.png' },
  ];
  const SHOW_PLAYER_CHIP_BANKS = false; // 暂时关闭剩余筹码实体堆，保留数字与下注飞行动画
  const BANK_POS = {
    1: [[10, 72], [50, 34]],
    2: [[10, 72], [30, 34], [70, 34]],
    3: [[10, 72], [15, 34], [50, 34], [85, 34]],
    4: [[10, 72], [15, 34], [30, 34], [70, 34], [85, 34]],
  };
  let cardBackKey = 'blue';
  let cardBackDesign = 'classic';
  const identity = window.CasinoIdentity;
  const HUMAN_UID = identity ?
    identity.playerUid() :
    'PUID-' + Date.now().toString(36).toUpperCase();
  window.__playerUids = { 0: HUMAN_UID };

  function uidLabel(uid) {
    return 'UID ' + (identity ? identity.short(uid) : uid);
  }
  const versionBadge = document.getElementById('versionBadge');
  if (versionBadge) {
    versionBadge.textContent = 'v' + (window.CasinoAppVersion || '0.0.0');
  }
  const playerUid = document.getElementById('playerUid');
  if (playerUid) {
    playerUid.textContent = uidLabel(HUMAN_UID);
    playerUid.dataset.uid = HUMAN_UID;
  }
  const traceWatermark = document.getElementById('traceWatermark');
  if (traceWatermark) {
    traceWatermark.textContent = '玩家水印 · ' + HUMAN_UID;
    traceWatermark.dataset.uid = HUMAN_UID;
    traceWatermark.title = '玩家 UID：' + HUMAN_UID;
  }

  const OPP_POS = {
    1: [[50, 40]],
    2: [[30, 46], [70, 46]],
    3: [[28, 52], [50, 34], [72, 52]],
    4: [[27, 54], [30, 34], [70, 34], [73, 54]],
  };

  /* 座位在桌外，按玩家编号顺时针排列；玩家固定左下角。 */
  const SEAT_POS = {
    1: [[92.8, 20]],
    2: [[7, 30], [92.8, 30]],
    3: [[7, 34], [7, 2], [92.8, 30]],
    4: [[7, 36], [7, 2], [92.8, 2], [92.8, 36]],
  };

  const AUDIO_DIR = '../../assets/audio/';
  // 初始发牌使用 deal2/deal3/deal4；deal1 改为换牌点选音效
  const DEAL_SOUNDS = ['deal2.mp3', 'deal3.mp3', 'deal4.mp3'];
  const DEAL_GAINS = [3, 0.8, 0.9]; // 按峰值统一响度
  const LAND_SOUNDS = []; // 已包含落手感，默认不再叠加第二层
  const BET_SOUNDS = ['bet.mp3']; // 下注 / 跟注 / 加注
  const RAISE_SOUNDS = ['raise.mp3']; // 加注
  const EXCHANGE_SOUNDS = ['deal1.mp3']; // 点选要换的牌
  const SHUFFLE_SOUNDS = ['shuffle.mp3']; // 每手结束后的洗牌
  const WIN_SOUNDS = ['win-cashier.mp3']; // 真人赢下本手
  const DRINK_SOUNDS = ['drink.mp3']; // 点击酒杯喝酒
  const POUR_SOUNDS = ['pour.mp3']; // 续杯倒酒
  const LIGHTER_SOUNDS = ['lighter.mp3']; // 点烟打火机
  const SMOKE_SOUNDS = ['smoke.mp3']; // 吸烟吸入
  const COUGH_SOUNDS = ['cough.mp3']; // 短时间连续抽烟后的咳嗽
  const BGM_SOURCE = AUDIO_DIR + 'casino-ambience.mp3';
  const VOICE_DIR = AUDIO_DIR + 'voice/';
  const VOICE_ROOT = VOICE_DIR + 'neural/';
  const DEALER_VOICE_DIR = VOICE_ROOT + 'dealer/';
  const DEALER_DETAIL_DIR = VOICE_ROOT + 'dealer-detail/';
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
  };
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
  let soundEnabled = true;
  let dealSoundIndex = 0;
  let landSoundIndex = 0;
  let betSoundIndex = 0;
  let raiseSoundIndex = 0;
  let exchangeSoundIndex = 0;
  let shuffleSoundIndex = 0;
  let winSoundIndex = 0;
  let lastWinSoundHand = 0;
  let lastProfileHand = 0;
  let drinkSoundIndex = 0;
  let pourSoundIndex = 0;
  let lighterSoundIndex = 0;
  let smokeSoundIndex = 0;
  let coughSoundIndex = 0;
  const dealAudioPool = [];
  const landAudioPool = [];
  const betAudioPool = [];
  const raiseAudioPool = [];
  const exchangeAudioPool = [];
  const shuffleAudioPool = [];
  const winAudioPool = [];
  const drinkAudioPool = [];
  const pourAudioPool = [];
  const lighterAudioPool = [];
  const smokeAudioPool = [];
  const coughAudioPool = [];
  let bgmAudio = null;
  let bgmEnabled = true;
  let bgmVolume = .18;
  let masterVolume = 1;
  let voiceEnabled = true;
  let voiceVolume = .85;
  let handHintsEnabled = true;
  const voiceAudioPool = {};
  const dealerHandAudioPool = {};
  const dealerDetailAudioPool = {};
  let dealerWinnerAudio = null;
  let seatVoiceProfiles = [];
  if (typeof Audio !== 'undefined') {
    DEAL_SOUNDS.forEach(function (name) {
      const audio = new Audio(AUDIO_DIR + name);
      audio.preload = 'auto';
      dealAudioPool.push(audio);
    });
    LAND_SOUNDS.forEach(function (name) {
      const audio = new Audio(AUDIO_DIR + name);
      audio.preload = 'auto';
      landAudioPool.push(audio);
    });
    BET_SOUNDS.forEach(function (name) {
      const audio = new Audio(AUDIO_DIR + name);
      audio.preload = 'auto';
      betAudioPool.push(audio);
    });
    RAISE_SOUNDS.forEach(function (name) {
      const audio = new Audio(AUDIO_DIR + name);
      audio.preload = 'auto';
      raiseAudioPool.push(audio);
    });
    EXCHANGE_SOUNDS.forEach(function (name) {
      const audio = new Audio(AUDIO_DIR + name);
      audio.preload = 'auto';
      exchangeAudioPool.push(audio);
    });
    SHUFFLE_SOUNDS.forEach(function (name) {
      const audio = new Audio(AUDIO_DIR + name);
      audio.preload = 'auto';
      shuffleAudioPool.push(audio);
    });
    WIN_SOUNDS.forEach(function (name) {
      const audio = new Audio(AUDIO_DIR + name);
      audio.preload = 'auto';
      winAudioPool.push(audio);
    });
    DRINK_SOUNDS.forEach(function (name) {
      const audio = new Audio(AUDIO_DIR + name);
      audio.preload = 'auto';
      drinkAudioPool.push(audio);
    });
    POUR_SOUNDS.forEach(function (name) {
      const audio = new Audio(AUDIO_DIR + name);
      audio.preload = 'auto';
      pourAudioPool.push(audio);
    });
    LIGHTER_SOUNDS.forEach(function (name) {
      const audio = new Audio(AUDIO_DIR + name);
      audio.preload = 'auto';
      lighterAudioPool.push(audio);
    });
    SMOKE_SOUNDS.forEach(function (name) {
      const audio = new Audio(AUDIO_DIR + name);
      audio.preload = 'auto';
      smokeAudioPool.push(audio);
    });
    COUGH_SOUNDS.forEach(function (name) {
      const audio = new Audio(AUDIO_DIR + name);
      audio.preload = 'auto';
      coughAudioPool.push(audio);
    });
    VOICE_PROFILES.forEach(function (profile) {
      voiceAudioPool[profile] = {};
      VOICE_ACTIONS.forEach(function (action) {
        voiceAudioPool[profile][action] = [];
        const count = VOICE_ACTION_VARIANTS[action] || 1;
        for (let index = 1; index <= count; index++) {
          const suffix = index === 1 ? '' : '-' + index;
          const audio = new Audio(
            VOICE_ROOT + profile + '/' + action + suffix + '.mp3');
          audio.preload = 'auto';
          voiceAudioPool[profile][action].push(audio);
        }
      });
      VOICE_AMOUNT_VALUES.forEach(function (amount) {
        ['bet', 'raise'].forEach(function (action) {
          const name = action + '-' + amount;
          voiceAudioPool[profile][name] = [];
          const count = VOICE_AMOUNT_VARIANTS[action] || 1;
          for (let index = 1; index <= count; index++) {
            const suffix = index === 1 ? '' : '-' + index;
            const audio = new Audio(
              VOICE_ROOT + profile + '/' + name + suffix + '.mp3');
            audio.preload = 'auto';
            voiceAudioPool[profile][name].push(audio);
          }
        });
      });
    });
    Object.keys(DEALER_HAND_SOUNDS).forEach(function (name) {
      const key = DEALER_HAND_SOUNDS[name];
      const audio = new Audio(DEALER_VOICE_DIR + key + '.mp3');
      audio.preload = 'auto';
      dealerHandAudioPool[key] = audio;
    });
    for (let player = 1; player <= 10; player++) {
      const key = 'winner-player-' + player;
      const audio = new Audio(DEALER_DETAIL_DIR + key + '.mp3');
      audio.preload = 'auto';
      dealerDetailAudioPool[key] = audio;
    }
    dealerWinnerAudio = new Audio(DEALER_VOICE_DIR + 'winner.mp3');
    dealerWinnerAudio.preload = 'auto';
    bgmAudio = new Audio(BGM_SOURCE);
    bgmAudio.preload = 'auto';
    bgmAudio.loop = true;
  }

  const selected = new Set();
  let handRevealed = false; // 是否已把所有牌翻到正面
  let spreadCount = 0;      // 已展开的牌数（从最上面的牌开始）
  let justRevealed = false; // 本次渲染是否播放全手翻牌动画
  let flipAnimIndex = -1;   // 正在翻面的单张补牌
  let flipBusy = false;
  let arcMode = false;      // 完全展开后再滑一次，摆成圆弧
  const dealtKeys = new Set();
  let dealQueue = [];
  let dealIdx = 0;
  let dealTimer = null;
  let deckTimer = null;
  let aiTimer = null;
  let aiTimerSeat = null;
  let aiTimerSpeed = null;
  let lastActionId = 0;
  let lastBetActionId = 0;
  let lastVoiceActionId = 0;
  let lastHandVoiceAnnouncement = '';
  let lastShuffleHand = 0;
  let lastChipHand = 0;
  let lastDealerKey = null;
  let buckReflowTimer = null;
  let replaceAnim = null; // 换牌补牌动画状态
  let pendingFlips = new Set(); // 换牌后需要玩家点击翻开的新牌下标
  let fullExchangeView = false; // 全换后的新牌走一遍看牌/开扇/圆弧流程
  let showdownState = null;     // 摊牌逐张翻开状态
  let lastHandSwipeAt = 0;      // 一次拖动只允许展开一张
  let discardPileCount = 0;
  let speedFactor = 1;    // 测试速度倍率
  const SPEED_STEPS = [1, 2, 4];
  let speedIndex = 0;
  let autoPlayEnabled = false; // AI 托管
  let autoTimer = null;
  let fullAutoEnabled = false;
  let fullAutoRestartTimer = null;
  let autoDrawPlan = [];
  let autoDrawHand = -1;
  let foldAnimationBusy = false;

  // game 创建时会立刻触发 render，以上状态必须先声明
  const game = new DrawPoker.DrawPokerGame({
    onChange: render,
    onLog: function () {},
    aiAllIn: !FAST,
  });
  if (FAST) window.__game = game;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function cardImg(card, faceUp) {
    const img = document.createElement('img');
    const file = faceUp ? card.id + '.png' : cardBackDesignFile();
    img.src = IMG_DIR + file;
    img.alt = faceUp ? card.id : '牌背';
    img.draggable = false;
    if (!faceUp) img.classList.add('card-back-img');
    else img.classList.add('card-face-img');
    return img;
  }

  function cardBackDesignFile() {
    const design = CARD_BACK_DESIGNS[cardBackDesign] || CARD_BACK_DESIGNS.classic;
    return design.file;
  }

  /* 纸片离手声：3 个文件轮换 + 随机音高，后期直接替换同名文件即可 */
  function playDealSound() {
    if (!soundEnabled) return;
    window.__dealSoundPlays = (window.__dealSoundPlays || 0) + 1;
    if (!dealAudioPool.length) return;
    const idx = dealSoundIndex % dealAudioPool.length;
    const base = dealAudioPool[idx];
    const gain = DEAL_GAINS[idx] || 1;
    dealSoundIndex += 1;
    try {
      const audio = base.cloneNode();
      audio.volume = Math.min(0.95, (0.3 + Math.random() * 0.08) * gain) * masterVolume;
      audio.playbackRate = 0.97 + Math.random() * 0.06;
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

  /* 落桌轻拍声：单独一层，让发牌更像真实纸牌 */
  function playLandSound() {
    if (!soundEnabled) return;
    if (!landAudioPool.length) return;
    window.__landSoundPlays = (window.__landSoundPlays || 0) + 1;
    const base = landAudioPool[landSoundIndex % landAudioPool.length];
    landSoundIndex += 1;
    try {
      const audio = base.cloneNode();
      audio.volume = (0.18 + Math.random() * 0.1) * masterVolume;
      audio.playbackRate = 0.94 + Math.random() * 0.14;
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

  /* 下注音效：硬币落桌 */
  function playBetSound() {
    if (!soundEnabled || !betAudioPool.length) return;
    window.__betSoundPlays = (window.__betSoundPlays || 0) + 1;
    const base = betAudioPool[betSoundIndex % betAudioPool.length];
    betSoundIndex += 1;
    try {
      const audio = base.cloneNode();
      audio.volume = (FAST ? 0.46 : 0.42 + Math.random() * 0.08) * masterVolume;
      audio.playbackRate = FAST ? 1 : 0.98 + Math.random() * 0.05;
      window.__lastBetRate = audio.playbackRate;
      window.__lastBetVolume = audio.volume;
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

  /* 换牌点选音效：点击要换掉的牌时播放 */
  function playExchangeSound() {
    if (!soundEnabled || !exchangeAudioPool.length) return;
    window.__exchangeSoundPlays = (window.__exchangeSoundPlays || 0) + 1;
    const base = exchangeAudioPool[exchangeSoundIndex % exchangeAudioPool.length];
    exchangeSoundIndex += 1;
    try {
      const audio = base.cloneNode();
      audio.volume = (0.28 + Math.random() * 0.08) * masterVolume;
      audio.playbackRate = 0.97 + Math.random() * 0.06;
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

  /* 加注音效：连续筹码落桌声 */
  function playRaiseSound() {
    if (!soundEnabled || !raiseAudioPool.length) return;
    window.__raiseSoundPlays = (window.__raiseSoundPlays || 0) + 1;
    const base = raiseAudioPool[raiseSoundIndex % raiseAudioPool.length];
    raiseSoundIndex += 1;
    try {
      const audio = base.cloneNode();
      audio.volume = (FAST ? 0.58 : 0.52 + Math.random() * 0.1) * masterVolume;
      audio.playbackRate = FAST ? 1.08 : 1.06 + Math.random() * 0.04; // 音调略高于跟注
      window.__lastRaiseRate = audio.playbackRate;
      window.__lastRaiseVolume = audio.volume;
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

  /* 每手结束后的洗牌声 */
  function playShuffleSound() {
    if (!soundEnabled || !shuffleAudioPool.length) return;
    window.__shuffleSoundPlays = (window.__shuffleSoundPlays || 0) + 1;
    const base = shuffleAudioPool[shuffleSoundIndex % shuffleAudioPool.length];
    shuffleSoundIndex += 1;
    try {
      const audio = base.cloneNode();
      audio.volume = (0.34 + Math.random() * 0.06) * masterVolume;
      audio.playbackRate = 0.97 + Math.random() * 0.05;
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

  function playWinSound() {
    if (!soundEnabled || !winAudioPool.length) return;
    window.__winSoundPlays = (window.__winSoundPlays || 0) + 1;
    const base = winAudioPool[winSoundIndex % winAudioPool.length];
    winSoundIndex += 1;
    try {
      const audio = base.cloneNode();
      audio.volume = .72 * masterVolume;
      audio.playbackRate = 1;
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

  /* 老虎机式爆金币：从底池位置向上喷发，动画结束自动清理 */
  function burstCoins(count) {
    const scene = document.getElementById('scene');
    const layer = document.getElementById('coinBurstLayer');
    const pot = document.getElementById('pot');
    if (!scene || !layer || !pot) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const sceneRect = scene.getBoundingClientRect();
    const potRect = pot.getBoundingClientRect();
    const x = potRect.width
      ? potRect.left + potRect.width / 2 - sceneRect.left
      : sceneRect.width / 2;
    const y = potRect.height
      ? potRect.top + potRect.height / 2 - sceneRect.top
      : sceneRect.height * .5;
    const total = Math.max(24, Math.min(90, Math.round(count || 40)));

    const flash = document.createElement('span');
    flash.className = 'coin-flash';
    flash.style.left = x + 'px';
    flash.style.top = y + 'px';
    layer.appendChild(flash);
    setTimeout(function () { flash.remove(); }, FAST ? 380 : 700);

    for (let i = 0; i < total; i++) {
      const coin = document.createElement('span');
      coin.className = 'coin-burst';
      const size = 12 + Math.random() * 10;
      coin.style.width = size + 'px';
      coin.style.height = size + 'px';
      coin.style.left = x + 'px';
      coin.style.top = y + 'px';
      layer.appendChild(coin);

      const angle = -Math.PI / 2 + (Math.random() - .5) * Math.PI * .95;
      const speed = 150 + Math.random() * 280;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      const gravity = 520 + Math.random() * 280;
      const rotation = (Math.random() - .5) * 900;
      const duration = FAST ? 320 : 900 + Math.random() * 650;
      const delay = FAST ? 0 : Math.random() * 140;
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
      animation.onfinish = function () { coin.remove(); };
    }

    window.__coinBursts = (window.__coinBursts || 0) + 1;
    window.__coinBurstCoins = (window.__coinBurstCoins || 0) + total;
  }
  window.__burstCoins = burstCoins;

  /* 喝酒音效：啜饮 + 吞咽 */
  function playDrinkSound() {
    if (!soundEnabled || !drinkAudioPool.length) return;
    window.__drinkSoundPlays = (window.__drinkSoundPlays || 0) + 1;
    const base = drinkAudioPool[drinkSoundIndex % drinkAudioPool.length];
    drinkSoundIndex += 1;
    try {
      const audio = base.cloneNode();
      audio.volume = (0.78 + Math.random() * 0.06) * masterVolume;
      audio.playbackRate = 0.98 + Math.random() * 0.04;
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

  /* 倒酒音效：原音频较长，续杯时播放约 2 秒后淡出 */
  function playPourSound() {
    if (!soundEnabled || !pourAudioPool.length) return;
    window.__pourSoundPlays = (window.__pourSoundPlays || 0) + 1;
    const base = pourAudioPool[pourSoundIndex % pourAudioPool.length];
    pourSoundIndex += 1;
    try {
      const audio = base.cloneNode();
      audio.volume = 0.48 * masterVolume;
      audio.playbackRate = 1;
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
      setTimeout(function () {
        const started = Date.now();
        const fade = setInterval(function () {
          const t = (Date.now() - started) / 500;
          if (t >= 1) {
            clearInterval(fade);
            audio.pause();
            audio.currentTime = 0;
          } else {
            audio.volume = Math.max(0, 0.48 * (1 - t)) * masterVolume;
          }
        }, 50);
      }, 1600);
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

  /* 点烟打火机音效：短促的火石 / 咔嗒声 */
  function playLighterSound() {
    if (!soundEnabled || !lighterAudioPool.length) return;
    window.__lighterSoundPlays = (window.__lighterSoundPlays || 0) + 1;
    const base = lighterAudioPool[lighterSoundIndex % lighterAudioPool.length];
    lighterSoundIndex += 1;
    try {
      const audio = base.cloneNode();
      audio.volume = 0.55 * masterVolume;
      audio.playbackRate = 1;
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

  /* 吸烟吸入音效 */
  function playSmokeSound() {
    if (!soundEnabled || !smokeAudioPool.length) return;
    window.__smokeSoundPlays = (window.__smokeSoundPlays || 0) + 1;
    const base = smokeAudioPool[smokeSoundIndex % smokeAudioPool.length];
    smokeSoundIndex += 1;
    try {
      const audio = base.cloneNode();
      audio.volume = 0.6 * masterVolume;
      audio.playbackRate = 1;
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

  function playCoughSound() {
    if (!soundEnabled || !coughAudioPool.length) return;
    window.__coughSoundPlays = (window.__coughSoundPlays || 0) + 1;
    const base = coughAudioPool[coughSoundIndex % coughAudioPool.length];
    coughSoundIndex += 1;
    try {
      const audio = base.cloneNode();
      audio.volume = .68 * masterVolume;
      audio.playbackRate = .96 + Math.random() * .06;
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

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
    const options = cue || {};
    const amount = Math.max(0, Number(options.amount) || 0);
    const pot = Math.max(0, Number(options.pot) || 0);
    const chips = Math.max(1, Number(options.chips) || 1);
    const explicit = Number(options.intensity);
    let intensity = Number.isFinite(explicit) ? explicit :
      Math.min(1, amount / Math.max(80, pot + amount));
    const emotion = String(options.emotion || '').toLowerCase();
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

  /* 洗牌后轮流分配六套声线，同桌人数足够时全部出现且每名玩家固定一种。 */
  function ensureSeatVoiceProfiles(count) {
    const safeCount = Math.max(2, Math.min(5, Number(count) || 2));
    if (seatVoiceProfiles.length === safeCount) return seatVoiceProfiles;
    const choices = VOICE_PROFILES.slice();
    for (let index = choices.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1));
      const value = choices[index];
      choices[index] = choices[swap];
      choices[swap] = value;
    }
    const assigned = [];
    while (assigned.length < safeCount) assigned.push.apply(assigned, choices);
    seatVoiceProfiles = assigned.slice(0, safeCount);
    window.__seatVoiceProfiles = seatVoiceProfiles.slice();
    return seatVoiceProfiles;
  }

  function playVoice(action, amount, seat, cue) {
    if (!voiceEnabled) return;
    const options = Object.assign({
      amount: amount,
      seat: seat,
    }, cue || {});
    const seatIndex = Math.max(0, Number(seat) || 0);
    const profiles = ensureSeatVoiceProfiles(Math.max(seatIndex + 1,
      game && game.seats ? game.seats.length : 0));
    const profile = profiles[seatIndex] || VOICE_PROFILES[0];
    const amountPlan = voiceAmountPlan(action, options.amount);
    const assetName = amountPlan ? amountPlan.assetName : action;
    const voiceBank = voiceAudioPool[profile] || {};
    let pool = voiceBank[assetName];
    if (!pool && /^raise-\d+$/.test(assetName)) {
      const amountValue = Number(
        assetName.replace(/^raise-/, '')
      );
      const count = VOICE_AMOUNT_VALUES.includes(amountValue)
        ? VOICE_AMOUNT_VARIANTS.raise
        : 1;
      pool = [];
      for (let index = 1; index <= count; index++) {
        const suffix = index === 1 ? '' : '-' + index;
        const audio = new Audio(
          VOICE_ROOT + profile + '/' + assetName + suffix + '.mp3'
        );
        audio.preload = 'auto';
        pool.push(audio);
      }
      voiceBank[assetName] = pool;
    }
    pool = pool || voiceBank[action];
    if (!pool || !pool.length) return;
    window.__voicePlays = (window.__voicePlays || 0) + 1;
    try {
      const variant = pool[Math.floor(Math.random() * pool.length)];
      const audio = variant.cloneNode();
      const intensity = voiceIntensity(action, options);
      const emotion = options.emotion ||
        (action === 'allin' ? 'excited' : 'neutral');
      audio.volume = Math.max(0, Math.min(1,
        voiceVolume * masterVolume *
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
        seat: seatIndex,
        profile,
        emotion,
        intensity,
        playbackRate: audio.playbackRate,
      };
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 静默失败，不影响游戏 */ }
  }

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

  function dealerDetailAudio(key) {
    if (!key) return null;
    if (!dealerDetailAudioPool[key]) {
      const audio = new Audio(DEALER_DETAIL_DIR + key + '.mp3');
      audio.preload = 'auto';
      dealerDetailAudioPool[key] = audio;
    }
    return dealerDetailAudioPool[key];
  }

  /* 荷官使用固定声线：先报赢家编号，再报具体牌型。 */
  function playDealerHandVoice(evaluation, seat) {
    if (!voiceEnabled) return;
    const detailKey = dealerDetailKey(evaluation);
    const detailBase = dealerDetailAudio(detailKey);
    const playerNumber = Math.max(1, Number(seat) + 1);
    const introBase = dealerDetailAudioPool['winner-player-' + playerNumber];
    if (!dealerWinnerAudio || !detailBase || !introBase) return;
    try {
      const winner = dealerWinnerAudio.cloneNode();
      const intro = introBase.cloneNode();
      const detail = detailBase.cloneNode();
      const volume = Math.max(0, Math.min(1, voiceVolume * masterVolume * .94));
      winner.volume = volume;
      intro.volume = volume;
      detail.volume = volume;
      winner.preservesPitch = true;
      intro.preservesPitch = true;
      detail.preservesPitch = true;
      const playDetail = function () {
        const play = detail.play();
        if (play && play.catch) play.catch(function () {});
      };
      intro.addEventListener('ended', function () {
        setTimeout(playDetail, 120);
      }, { once: true });
      winner.addEventListener('ended', function () {
        const play = intro.play();
        if (play && play.catch) play.catch(function () {});
      }, { once: true });
      const play = winner.play();
      if (play && play.catch) play.catch(function () {});
      window.__dealerHandAnnouncement = {
        playerNumber,
        key: detailKey,
        name: evaluation.name,
        winnerSource: dealerWinnerAudio.getAttribute('src') || dealerWinnerAudio.src,
      };
      window.__dealerVoiceSequence = (window.__dealerVoiceSequence || []).concat([
        dealerWinnerAudio.getAttribute('src') || dealerWinnerAudio.src,
        introBase.getAttribute('src') || introBase.src,
        detailBase.getAttribute('src') || detailBase.src,
      ]);
    } catch (error) { /* 浏览器可能禁止未交互音频 */ }
  }

  /* 读取本地音量：没存过时返回默认值，避免 Number(null) 把音量变成 0。 */
  function readSavedVolume(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw == null || raw === '') return fallback;
      const value = Number(raw);
      return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function loadBgmSettings() {
    try {
      bgmVolume = readSavedVolume('five-card-draw-bgm-volume', bgmVolume);
      const savedEnabled = localStorage.getItem('five-card-draw-bgm-enabled');
      if (savedEnabled != null) bgmEnabled = savedEnabled === '1';
      masterVolume = readSavedVolume('five-card-draw-master-volume', masterVolume);
    } catch (e) { /* file:// 或隐私模式 */ }
    applyBgmSettings();
  }

  function applyBgmSettings() {
    if (bgmAudio) {
      bgmAudio.volume = bgmVolume * masterVolume;
      if (bgmEnabled) {
        if (bgmAudio.paused) {
          const play = bgmAudio.play();
          if (play && play.catch) play.catch(function () {});
        }
        window.__bgmPlaying = !bgmAudio.paused;
      } else {
        bgmAudio.pause();
        window.__bgmPlaying = false;
      }
    }
    window.__bgmVolume = bgmVolume;
    window.__bgmEnabled = bgmEnabled;
    window.__masterVolume = masterVolume;
    const slider = document.getElementById('bgmVolume');
    const valueLabel = document.getElementById('bgmVolumeValue');
    const toggle = document.getElementById('bgmToggle');
    const masterSlider = document.getElementById('masterVolume');
    const masterLabel = document.getElementById('masterVolumeValue');
    if (slider) slider.value = String(Math.round(bgmVolume * 100));
    if (valueLabel) valueLabel.textContent = Math.round(bgmVolume * 100) + '%';
    if (masterSlider) masterSlider.value = String(Math.round(masterVolume * 100));
    if (masterLabel) masterLabel.textContent = Math.round(masterVolume * 100) + '%';
    if (toggle) {
      toggle.textContent = '环境音乐：' + (bgmEnabled ? '开' : '关');
      toggle.classList.toggle('on', bgmEnabled);
      toggle.setAttribute('aria-pressed', bgmEnabled ? 'true' : 'false');
    }
  }

  function saveBgmSettings() {
    try {
      localStorage.setItem('five-card-draw-bgm-volume', String(bgmVolume));
      localStorage.setItem('five-card-draw-bgm-enabled', bgmEnabled ? '1' : '0');
      localStorage.setItem('five-card-draw-master-volume', String(masterVolume));
    } catch (e) { /* 静默失败 */ }
  }

  function renderSoundBtn() {
    const btn = document.getElementById('soundBtn');
    if (!btn) return;
    btn.textContent = '音效：' + (soundEnabled ? '开' : '关');
    btn.classList.toggle('on', soundEnabled);
  }

  function renderVoiceBtn() {
    const btn = document.getElementById('voiceBtn');
    if (!btn) return;
    btn.textContent = '语音播报：' + (voiceEnabled ? '开' : '关');
    btn.classList.toggle('on', voiceEnabled);
    btn.setAttribute('aria-pressed', voiceEnabled ? 'true' : 'false');
  }

  function saveVoiceSettings() {
    try {
      localStorage.setItem('five-card-draw-voice-enabled', voiceEnabled ? '1' : '0');
      localStorage.setItem('five-card-draw-voice-volume', String(voiceVolume));
    } catch (e) { /* 静默失败 */ }
  }

  function loadVoiceSettings() {
    try {
      const savedEnabled = localStorage.getItem('five-card-draw-voice-enabled');
      if (savedEnabled != null) voiceEnabled = savedEnabled === '1';
      voiceVolume = readSavedVolume('five-card-draw-voice-volume', voiceVolume);
    } catch (e) { /* file:// 或隐私模式 */ }
    applyVoiceSettings();
  }

  function applyVoiceSettings() {
    const slider = document.getElementById('voiceVolume');
    const label = document.getElementById('voiceVolumeValue');
    if (slider) slider.value = String(Math.round(voiceVolume * 100));
    if (label) label.textContent = Math.round(voiceVolume * 100) + '%';
    renderVoiceBtn();
  }

  function renderHandHintsBtn() {
    const btn = document.getElementById('handHintsBtn');
    if (!btn) return;
    btn.textContent = '牌型提示：' + (handHintsEnabled ? '开' : '关');
    btn.classList.toggle('on', handHintsEnabled);
    btn.setAttribute('aria-pressed', handHintsEnabled ? 'true' : 'false');
  }

  function saveHandHintSettings() {
    try {
      localStorage.setItem('night-card-room-hand-hints', handHintsEnabled ? '1' : '0');
    } catch (e) { /* 静默失败 */ }
  }

  function loadHandHintSettings() {
    try {
      const saved = localStorage.getItem('night-card-room-hand-hints');
      if (saved != null) handHintsEnabled = saved === '1';
    } catch (e) { /* file:// 或隐私模式 */ }
    renderHandHintsBtn();
  }

  function stopTimers() {
    if (dealTimer) { clearTimeout(dealTimer); dealTimer = null; }
    if (deckTimer) { clearTimeout(deckTimer); deckTimer = null; }
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    aiTimerSeat = null;
    aiTimerSpeed = null;
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    if (replaceAnim && replaceAnim.timer) clearTimeout(replaceAnim.timer);
    if (showdownState && showdownState.timer) clearTimeout(showdownState.timer);
    showdownState = null;
    replaceAnim = null;
    const scene = document.getElementById('scene');
    if (scene) scene.classList.remove('replacing');
  }

  /* 摊牌：按玩家依次亮出整手牌并报出牌型，全部亮完才显示结果 */
  function manageShowdown(s) {
    if (s.phase === 'showdown') {
      if (!showdownState) {
        pendingFlips.clear();
        const order = s.order;
        showdownState = {
          order,
          revealed: new Set(),
          animatedSeats: new Set(),
          index: 0,
          total: order.length,
          complete: order.length === 0,
          timer: null,
        };
        window.__showdownExpectedReveals =
          (window.__showdownExpectedReveals || 0) + order.length;
        if (!showdownState.complete) {
          showdownState.timer = setTimeout(revealShowdownStep,
            (FAST ? 10 : 350) / speedFactor);
        }
      }
    } else if (showdownState) {
      if (showdownState.timer) clearTimeout(showdownState.timer);
      showdownState = null;
    }
  }

  function revealShowdownStep() {
    const st = showdownState;
    if (!st) return;
    st.timer = null;
    if (st.index >= st.total) {
      st.complete = true;
      render(game.getState());
      return;
    }
    const seat = st.order[st.index];
    st.revealed.add(seat);
    st.index += 1;
    if (st.index >= st.total) st.complete = true;
    window.__showdownReveals = (window.__showdownReveals || 0) + 1;
    window.__handAnnouncements = (window.__handAnnouncements || 0) + 1;
    window.__showdownBatches = window.__showdownBatches || [];
    window.__showdownBatches.push({ seat, cards: 5 });
    render(game.getState());
    if (!st.complete) {
      st.timer = setTimeout(revealShowdownStep, (FAST ? 15 : 650) / speedFactor);
    }
  }

  function render(s) {
    const setup = document.getElementById('setup');
    const table = document.getElementById('table');
    const isSetup = s.phase === 'setup';
    setup.style.display = 'none';
    table.style.display = isSetup ? 'none' : 'block';
    if (isSetup) { stopTimers(); return; }

    const scene = document.getElementById('scene');
    scene.classList.toggle('showdown-mode', s.phase === 'showdown');
    manageShowdown(s);
    renderOpponents(s);
    renderShowdownHands(s);
    manageChipPile(s);
    maybeShowActionBubble(s);
    maybePlayBetSound(s);
    maybePlayVoice(s);
    maybeAnnounceWinningHand(s);
    maybePlayShuffleSound(s);
    maybePlayWinSound(s);
    maybeRecordProfileHand(s);
    const potText = '底池 ' + s.pot +
      (s.currentBet ? '　当前注 ' + s.currentBet : '');
    document.getElementById('pot').textContent = potText;
    document.getElementById('potSide').textContent = potText;
    document.getElementById('playerChips').textContent = s.seats[0].chips;
    renderStatusPanel(s);
    renderPlayerHand(s);
    renderPlayerBanks(s);
    renderDealerBuck(s);
    if (!buckReflowTimer) {
      buckReflowTimer = setTimeout(function () {
        buckReflowTimer = null;
        renderDealerBuck(game.getState());
      }, FAST ? 35 : 380);
    }
    renderLabels(s);
    renderHandRank(s);
    renderSwipeHint(s);
    renderHint(s);
    renderAutoSort(s);
    renderButtons(s);
    renderLog(s);
    renderTestStatus(s);
    renderTestButtons();
    scheduleAi(s);
    scheduleAutoPlay(s);
  }

  /* ---------- 扇形手牌 ---------- */

  /* 以牌的左下角为旋转圆心：
   * 未展开时全部叠在同一位置；按展开进度等比放大角度，
   * 任何阶段都关于中轴对称，中间一张始终垂直（完全展开为 -16°/-8°/0°/8°/16°） */
  function fanTransform(angle, lifted) {
    const lift = lifted ? -26 : 0;
    return 'translate(-82px, ' + lift + 'px) rotate(' + angle + 'deg)';
  }

  /* 逐张揭牌：未轮到的牌完全叠在原位，每次只新增一张可见牌。 */
  function stagedFanTransform(index, count) {
    return fanTransform(FanLayout.stagedAngle(index, count), false);
  }

  /* 完美圆弧：卡片中心落在半径为 R 的圆上，角度沿弧线均匀分布 */
  function arcTransform(i, lifted) {
    const R = 460;
    const geometry = FanLayout.arcPosition(i);
    const dx = R * geometry.sin;
    const dy = R * geometry.rise + (lifted ? -34 : 0);
    return 'translate(calc(-50% + ' + dx.toFixed(1) + 'px), ' +
      dy.toFixed(1) + 'px) rotate(' + geometry.angle + 'deg)';
  }

  /* 发牌时的“乱堆”位置：确定性随机，避免每帧抖动 */
  function pileHash(n) {
    const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function pileOffset(seed, spreadX, spreadY, spreadRot) {
    const r1 = pileHash(seed);
    const r2 = pileHash(seed + 1.7);
    const r3 = pileHash(seed + 3.1);
    return {
      dx: (r1 - 0.5) * spreadX,
      dy: (r2 - 0.5) * spreadY,
      rot: (r3 - 0.5) * spreadRot,
    };
  }

  function humanPileTransform(i, hand) {
    const p = pileOffset(hand * 10 + i + 1, 46, 24, 38);
    return 'translate(calc(-50% + ' + p.dx.toFixed(1) + 'px), ' +
      p.dy.toFixed(1) + 'px) rotate(' + p.rot.toFixed(1) + 'deg)';
  }

  function oppPileTransform(seat, card, hand) {
    const p = pileOffset(hand * 100 + seat * 10 + card + 1, 18, 12, 42);
    return 'translate(calc(-50% + ' + p.dx.toFixed(1) + 'px), ' + p.dy.toFixed(1) +
      'px) rotate(' + p.rot.toFixed(1) + 'deg)';
  }

  function renderStatusPanel(s) {
    const phase = document.getElementById('statusPhase');
    const meta = document.getElementById('statusMeta');
    const progress = document.getElementById('statusProgress');
    if (!phase || !meta || !progress) return;
    const dealer = s.seats && s.seats[s.dealer];
    const actor = s.actingSeat != null && s.seats ? s.seats[s.actingSeat] : null;
    const phaseLabels = {
      dealing: '发牌中',
      peek: '整理与看牌',
      betting: s.bettingRound === 2 ? '第二轮下注' : '第一轮下注',
      draw: '选择换牌',
      showdown: '摊牌比牌',
      idle: '本手结束',
      over: '游戏结束',
    };
    phase.textContent = s.phase === 'idle' && s.handNumber === 0 ?
      '等待开局' : (phaseLabels[s.phase] || '准备中');
    const turnText = actor
      ? (actor.isHuman ? '轮到你行动' : actor.name + ' 行动中')
      : (s.phase === 'peek' ? '点击手牌开始看牌' : '等待下一步');
    meta.textContent = s.handNumber === 0
      ? '第 0 手 · 你的筹码 ' + s.seats[0].chips + ' · 点击发牌开始'
      : '第 ' + s.handNumber + ' 手 · 庄家 ' +
        (dealer ? dealer.name : '-') + ' · 你的筹码 ' + s.seats[0].chips +
        ' · ' + turnText;
    const steps = ['发牌', '看牌', '下注一', '换牌', '下注二', '摊牌'];
    let activeIndex = 5;
    if (s.phase === 'dealing') activeIndex = 0;
    else if (s.phase === 'peek') activeIndex = 1;
    else if (s.phase === 'betting' && s.bettingRound === 1) activeIndex = 2;
    else if (s.phase === 'draw') activeIndex = 3;
    else if (s.phase === 'betting' && s.bettingRound === 2) activeIndex = 4;
    progress.innerHTML = '';
    steps.forEach(function (label, index) {
      const step = el('span', 'game-status-step' +
        (index === activeIndex ? ' active' : '') +
        (index < activeIndex ? ' complete' : ''), label);
      progress.appendChild(step);
    });
  }

  function renderPlayerHand(s) {
    const me = s.seats[0];
    const box = document.getElementById('playerHand');
    const showdownRevealDone = s.phase !== 'showdown' ||
      !showdownState || showdownState.complete;
    box.innerHTML = '';
    box.classList.remove('flip-all');
    box.hidden = !!me.folded;
    if (me.folded) {
      box.classList.remove('draggable');
      return;
    }
    box.classList.toggle('draggable',
      (s.phase === 'peek' || fullExchangeView) &&
      (!handRevealed || spreadCount < 5 || !arcMode));

    // 换牌补牌动画期间：显示弃牌前的牌，被弃掉的格子留空等待新牌飞入
    if (replaceAnim && replaceAnim.active) {
      box.classList.remove('draggable');
      for (let i = 0; i < 5; i++) {
        const c = replaceAnim.preHand[i];
        const slot = el('div', 'slot');
        slot.dataset.seat = '0';
        slot.dataset.card = String(i);
        slot.style.zIndex = String(10 + i);
        slot.style.transformOrigin = '50% 50%';
        slot.style.transform = arcTransform(i);
        if (c && !replaceAnim.hidden.has(i)) slot.appendChild(cardImg(c, true));
        else slot.classList.add('empty');
        box.appendChild(slot);
      }
      return;
    }
    for (let i = 0; i < 5; i++) {
      const c = me.hand[i];
      const slot = el('div', 'slot');
      slot.dataset.seat = '0';
      slot.dataset.card = String(i);
      slot.style.zIndex = String(pendingFlips.has(i)
        ? 100 + i
        : ((s.phase === 'dealing' || (s.phase === 'peek' && !handRevealed))
          ? 10 + i
          : 10 + i + (s.phase === 'draw' && !selected.has(i) ? 20 : 0)));

      if (!c) {
        slot.classList.add('empty');
        slot.style.transform = fanTransform(0, false);
        box.appendChild(slot);
        continue;
      }

      if (s.phase === 'dealing') {
        slot.style.transformOrigin = '50% 50%';
        slot.style.transform = humanPileTransform(i, s.handNumber);
        if (dealtKeys.has('0:' + i)) slot.appendChild(cardImg(c, false));
        else slot.classList.add('empty');
      } else if (s.phase === 'peek' || fullExchangeView) {
        if (!handRevealed && !fullExchangeView) {
          slot.style.transformOrigin = '50% 50%';
          slot.style.transform = humanPileTransform(i, s.handNumber);
        } else if (handRevealed && arcMode) {
          slot.style.transformOrigin = '50% 50%';
          slot.style.transform = arcTransform(i);
        } else {
          slot.style.transformOrigin = 'left bottom';
          slot.style.transform = stagedFanTransform(i, spreadCount);
        }
        slot.appendChild(cardImg(c, handRevealed));
      } else if (s.phase === 'draw' && !me.folded) {
        slot.classList.add('clickable');
        slot.style.transformOrigin = '50% 50%';
        slot.style.transform = arcTransform(i, selected.has(i));
        if (selected.has(i)) slot.classList.add('selected');
        slot.onclick = function () { toggleSelect(i, s); };
        slot.appendChild(cardImg(c, true));
      } else {
        if (arcMode) {
          slot.style.transformOrigin = '50% 50%';
          slot.style.transform = arcTransform(i);
        } else {
          slot.style.transform = fanTransform((i - 2) * 8, false);
        }
        if (pendingFlips.has(i)) {
          slot.classList.add('clickable');
          slot.onclick = function () { flipPendingCard(i); };
          slot.appendChild(cardImg(c, false));
        } else {
          slot.appendChild(cardImg(c, true));
          if (flipAnimIndex === i) {
            const face = slot.querySelector('img');
            if (face) {
              face.style.transform = 'rotateY(90deg)';
              requestAnimationFrame(function () {
                face.style.transform = 'rotateY(0deg)';
              });
            }
          }
        }
      }

      if (showdownRevealDone && s.result && s.result.reason === 'showdown' &&
          s.result.winners && s.result.winners.includes(0)) {
        slot.classList.add('winner');
      }
      box.appendChild(slot);
    }
    if (justRevealed) {
      box.classList.add('flip-all');
      justRevealed = false;
    }
    if (flipAnimIndex >= 0) flipAnimIndex = -1;
  }

  /* 点击：五张牌同时翻到正面，但仍叠在一起，只有最上面一张可见 */
  function revealHand() {
    if ((game.phase !== 'peek' && !fullExchangeView) || handRevealed || flipBusy) return;
    flipBusy = true;
    const slots = document.querySelectorAll('#playerHand .slot');
    slots.forEach(function (slot) {
      slot.style.transformOrigin = 'left bottom';
      slot.style.transform = fanTransform(0, false);
    });
    document.querySelectorAll('#opponents .slot.small').forEach(function (slot) {
      slot.style.transform = '';
    });
    document.querySelectorAll('#opponents .opp-cards').forEach(function (row) {
      row.classList.remove('piling');
    });
    setTimeout(function () {
      const imgs = document.querySelectorAll('#playerHand .slot img');
      imgs.forEach(function (img) { img.style.transform = 'rotateY(90deg)'; });
      setTimeout(function () {
        handRevealed = true;
        justRevealed = true;
        if (fullExchangeView) {
          window.__fullExchangeReveals = (window.__fullExchangeReveals || 0) + 1;
        }
        render(game.getState());
        flipBusy = false;
      }, FAST ? 20 : 90);
    }, FAST ? 30 : 260 / speedFactor);
  }

  /* 换牌补到的牌：点击后翻到正面 */
  function flipPendingCard(i) {
    if (!pendingFlips.has(i) || flipBusy) return;
    flipBusy = true;
    const slots = fullExchangeView ?
      [...document.querySelectorAll('#playerHand .slot.clickable')] :
      [document.querySelector('#playerHand .slot[data-card="' + i + '"]')];
    slots.forEach(function (slot) {
      const img = slot && slot.querySelector('img');
      if (img) img.style.transform = 'rotateY(90deg)';
    });
    setTimeout(function () {
      if (fullExchangeView) {
        pendingFlips.clear();
        handRevealed = true;
        spreadCount = 0;
        arcMode = false;
        justRevealed = true;
        window.__fullExchangeReveals = (window.__fullExchangeReveals || 0) + 1;
      } else {
        pendingFlips.delete(i);
        flipAnimIndex = i;
      }
      render(game.getState());
      flipBusy = false;
    }, FAST ? 20 : 90);
  }

  /* 滑动：一张一张开扇，满五张后再接圆弧 */
  function spreadNextCard() {
    if ((game.phase !== 'peek' && !fullExchangeView) || !handRevealed ||
        spreadCount >= 5) return;
    const now = performance.now();
    if (now - lastHandSwipeAt < (FAST ? 50 : 280)) return;
    lastHandSwipeAt = now;
    spreadCount += 1;
    animateSpread();
    updatePeekUI();
  }

  function animateSpread() {
    const slots = document.querySelectorAll('#playerHand .slot');
    for (let i = 0; i < 5; i++) {
      const slot = slots[i];
      if (!slot) continue;
      slot.style.transformOrigin = 'left bottom';
      slot.style.transform = stagedFanTransform(i, spreadCount);
      slot.style.zIndex = String(10 + i);
    }
    window.__spreadCount = spreadCount;
    setTimeout(function () { renderDealerBuck(game.getState()); }, FAST ? 20 : 320);
  }

  function animateArc() {
    const slots = document.querySelectorAll('#playerHand .slot');
    for (let i = 0; i < 5; i++) {
      const slot = slots[i];
      if (!slot) continue;
      slot.style.transformOrigin = '50% 50%';
      slot.style.transform = arcTransform(i);
    }
    setTimeout(function () { renderDealerBuck(game.getState()); }, FAST ? 20 : 320);
  }

  /* 只更新看牌相关的提示与按钮，不重绘手牌，避免闪烁 */
  function updatePeekUI() {
    const s = game.getState();
    renderHandRank(s);
    renderSwipeHint(s);
    renderHint(s);
    renderButtons(s);
  }

  function toggleSelect(i, s) {
    if (s.phase !== 'draw') return;
    if (selected.has(i)) selected.delete(i);
    else if (selected.size < s.maxDiscard) {
      selected.add(i);
      playExchangeSound();
    }
    render(s);
  }

  /* ---------- 桌面筹码与面值 ---------- */

  function chipBreakdown(amount) {
    let remain = Math.max(0, Math.floor(Number(amount) || 0));
    const chips = [];
    for (const denomination of CHIP_DENOMINATIONS) {
      while (remain >= denomination.value) {
        chips.push(denomination);
        remain -= denomination.value;
      }
    }
    return { chips, remainder: remain };
  }

  function bankColumns(amount) {
    const breakdown = chipBreakdown(amount);
    const box = el('div', 'bank-columns');
    for (const denomination of CHIP_DENOMINATIONS) {
      let count = breakdown.chips.filter(chip => chip.value === denomination.value).length;
      while (count > 0) {
        const visible = Math.min(6, count);
        const column = el('div', 'bank-column');
        column.style.setProperty('--stack-height', (50 + (visible - 1) * 6) + 'px');
        for (let chipIndex = 0; chipIndex < visible; chipIndex++) {
          const chip = el('span', 'bank-chip');
          chip.style.setProperty('--chip-color', denomination.color);
          chip.style.setProperty('--chip-image', 'url("' + denomination.image + '")');
          chip.style.setProperty('--chip-bottom', (chipIndex * 6) + 'px');
          chip.dataset.value = String(denomination.value);
          chip.title = denomination.label + ' × ' + visible;
          column.appendChild(chip);
        }
        column.appendChild(el('span', 'bank-denom', String(denomination.value)));
        box.appendChild(column);
        count -= visible;
      }
    }
    return { box, remainder: breakdown.remainder };
  }

  function renderPlayerBanks(s) {
    const layer = document.getElementById('bankLayer');
    if (!layer) return;
    layer.innerHTML = '';
    layer.hidden = !SHOW_PLAYER_CHIP_BANKS;
    layer.style.display = SHOW_PLAYER_CHIP_BANKS ? '' : 'none';
    if (!SHOW_PLAYER_CHIP_BANKS) return;
    const positions = BANK_POS[s.seats.length - 1] || BANK_POS[1];
    s.seats.forEach(function (seat, index) {
      const pos = positions[index] || [50, 22];
      const stack = el('div', 'bank-stack' + (seat.chips <= 0 ? ' empty' : ''));
      stack.dataset.seat = String(index);
      stack.dataset.chips = String(seat.chips);
      stack.style.left = pos[0] + '%';
      stack.style.top = pos[1] + '%';
      const columns = bankColumns(seat.chips);
      stack.appendChild(columns.box);
      if (columns.remainder > 0) {
        stack.appendChild(el('span', 'bank-denom', '余 ' + columns.remainder));
      }
      stack.appendChild(el('span', 'bank-total', String(seat.chips)));
      layer.appendChild(stack);
    });
  }

  /* ---------- 对手座位 ---------- */

  function renderDealerBuck(s) {
    const buck = document.getElementById('dealerBuck');
    if (!buck || !s.seats || !s.seats.length || s.dealer < 0) return;
    const scene = document.getElementById('scene');
    const felt = scene && scene.querySelector('.felt');
    if (!scene || !felt) return;
    const seatPos = s.dealer === 0
      ? [16, 82]
      : ((SEAT_POS[s.seats.length - 1] || SEAT_POS[1])[s.dealer - 1] || [50, 0.5]);
    // 以透视椭圆的归一化半径定位在内沿；外部椅子坐标只用于决定方向。
    const sceneRect = scene.getBoundingClientRect();
    const feltRect = felt.getBoundingClientRect();
    const cx = feltRect.left - sceneRect.left + feltRect.width / 2;
    const cy = feltRect.top - sceneRect.top + feltRect.height / 2;
    const sx = sceneRect.width * seatPos[0] / 100;
    const sy = sceneRect.height * seatPos[1] / 100;
    const rx = feltRect.width / 2;
    const ry = feltRect.height / 2;
    const angle = Math.atan2((sy - cy) / ry, (sx - cx) / rx);
    let bx = cx + Math.cos(angle) * rx * 0.78;
    let by = cy + Math.sin(angle) * ry * 0.78;

    // 庄家位于真人位置时，固定到手牌左侧；不靠遮挡手牌来显示庄位。
    const cardRects = [...document.querySelectorAll('#playerHand .slot img')]
      .map(function (img) { return img.closest('.slot').getBoundingClientRect(); });
    if (s.dealer === 0 && cardRects.length) {
      const safeLeft = Math.min(...cardRects.map(function (r) { return r.left; }));
      const safeTop = Math.min(...cardRects.map(function (r) { return r.top; }));
      const safeBottom = Math.max(...cardRects.map(function (r) { return r.bottom; }));
      const buckW = buck.offsetWidth || 50;
      bx = safeLeft - sceneRect.left - buckW / 2 - 54;
      by = safeTop - sceneRect.top - 8;
    }
    buck.style.left = (bx / sceneRect.width * 100).toFixed(2) + '%';
    buck.style.top = (by / sceneRect.height * 100).toFixed(2) + '%';
    buck.dataset.dealer = String(s.dealer);
    const dealerName = s.seats[s.dealer] ? s.seats[s.dealer].name : '庄家';
    buck.alt = '庄家：' + dealerName;
    buck.title = '本手庄家：' + dealerName;
    window.__buckSeat = s.dealer;
    const dealerKey = s.handNumber + ':' + s.dealer;
    if (lastDealerKey !== dealerKey) {
      lastDealerKey = dealerKey;
      window.__buckMoves = (window.__buckMoves || 0) + 1;
    }
  }

  function renderOpponents(s) {
    const box = document.getElementById('opponents');
    const seatLayer = document.getElementById('seatLayer');
    box.innerHTML = '';
    seatLayer.innerHTML = '';
    const oppCount = s.seats.length - 1;
    const cardLayout = OPP_POS[oppCount] || OPP_POS[1];
    const seatLayout = SEAT_POS[oppCount] || SEAT_POS[1];

    s.seats.forEach((se, idx) => {
      if (se.isHuman) return;
      const cardPos = cardLayout[idx - 1] || [50, 24];
      const seatPos = seatLayout[idx - 1] || [50, 0.5];
      const showdownActive = !!(s.result && s.result.reason === 'showdown');
      const showdownDone = showdownActive && (!showdownState || showdownState.complete);
      const seatRevealed = showdownState ?
        showdownState.revealed.has(idx) : showdownDone;
      const acting = s.phase === 'betting' && s.actingSeat === idx;
      const status = se.bankrupt ? '（出局）' :
        (se.folded ? '（弃牌）' : (se.allIn ? '（All-in）' : ''));
      const onTable = !se.folded && se.hand.length > 0 &&
        s.phase !== 'showdown';

      // 玩家座位在桌外：半身像 + 名字/筹码
      const marker = el('div', 'seat-marker opp-seat-marker' +
        (acting ? ' acting' : '') +
        (se.folded ? ' folded' : '') +
        (se.bankrupt ? ' bankrupt' : ''));
      marker.style.left = seatPos[0] + '%';
      marker.style.top = seatPos[1] + '%';
      marker.dataset.seat = String(idx);
      const seatChair = el('div', 'seat-chair');
      const avatar = el('img', 'avatar opp-avatar');
    avatar.src = AVATAR_DIR +
      AI_AVATAR_FILES[(Math.max(1, idx) - 1) % AI_AVATAR_FILES.length];
    avatar.alt = se.name + '对手半身像';
      seatChair.appendChild(avatar);
      marker.appendChild(seatChair);
      const nameLine = el('div', 'seat-name',
        se.name + ' · ' + se.chips + status);
      if (se.aiStyleLabel) nameLine.appendChild(el('span', 'ai-style-badge', se.aiStyleLabel));
      marker.appendChild(nameLine);
      let handLabel = '';
      if (showdownActive && seatRevealed && s.result.evals && s.result.evals[idx]) {
        handLabel = s.result.evals[idx].name;
      }
      marker.appendChild(el('div', 'seat-hand', handLabel));

      seatLayer.appendChild(marker);

      // 其他玩家手牌始终放在各自面前的桌面上。
      if (onTable) {
      const panel = el('div', 'opp cards-only' +
        (se.folded ? ' folded' : '') +
        (se.bankrupt ? ' bankrupt' : ''));
      panel.style.left = cardPos[0] + '%';
      panel.style.top = cardPos[1] + '%';
      panel.dataset.seat = String(idx);

      const cards = el('div', 'opp-cards');
      const showPiles = s.phase === 'dealing' ||
        (s.phase === 'peek' && !handRevealed);
      if (showPiles) cards.classList.add('piling');
      for (let k = 0; k < 5; k++) {
        const c = se.hand[k];
        const slot = el('div', 'slot small');
        slot.dataset.seat = String(idx);
        slot.dataset.card = String(k);
        if (showPiles) {
          slot.style.transform = oppPileTransform(idx, k, s.handNumber);
          slot.style.zIndex = String(10 + k);
        }
        const visible = !(s.phase === 'dealing') || dealtKeys.has(idx + ':' + k);
        const revealAllCards = showdownActive && (showdownDone || seatRevealed);
        if (c && visible) slot.appendChild(cardImg(c, revealAllCards));
        else slot.classList.add('empty');
        if (revealAllCards && showdownDone && s.result.winners &&
            s.result.winners.includes(idx)) {
          slot.classList.add('winner');
        }
        cards.appendChild(slot);
      }
      panel.appendChild(cards);
      box.appendChild(panel);
      }
    });
  }

  /* 摊牌时把 AI 整手牌展开到桌面中央 */
  function renderShowdownHands(s) {
    const layer = document.getElementById('showdownLayer');
    layer.innerHTML = '';
    if (s.phase !== 'showdown' || !s.result || !showdownState) return;
    const done = showdownState.complete;
    let count = 0;
    showdownState.order.forEach(function (seat) {
      if (seat === 0 || !showdownState.revealed.has(seat)) return;
      const se = s.seats[seat];
      const ev = s.result.evals && s.result.evals[seat];
      if (!ev) return;
      const hand = el('div', 'showdown-hand' +
        (done && s.result.winners && s.result.winners.includes(seat) ? ' winner' : ''));
      if (showdownState.animatedSeats.has(seat)) hand.classList.add('settled');
      else showdownState.animatedSeats.add(seat);
      const cards = el('div', 'showdown-cards');
      se.hand.forEach(function (c, k) {
        const img = cardImg(c, true);
        img.classList.add('showdown-card');
        img.style.animationDelay = (k * 45) + 'ms';
        cards.appendChild(img);
      });
      hand.appendChild(cards);
      hand.appendChild(el('div', 'sd-label', se.name + ' · ' + ev.name));
      layer.appendChild(hand);
      count += 1;
    });
    layer.style.gridTemplateColumns = count <= 1 ? '1fr' : 'repeat(2, minmax(0, 1fr))';
    layer.dataset.count = String(count);
    if (count > 0) {
      window.__showdownHandsOnTable =
        Math.max(window.__showdownHandsOnTable || 0, count);
      requestAnimationFrame(function () {
        const widths = [...layer.querySelectorAll('.showdown-card')]
          .map(card => Math.round(card.getBoundingClientRect().width));
        if (widths.length) {
          window.__showdownCardWidths = (window.__showdownCardWidths || [])
            .concat(widths);
        }
      });
    }
  }

  function clearDiscardPile() {
    const pile = document.getElementById('discardPile');
    const cards = document.getElementById('discardCards');
    const label = document.getElementById('discardLabel');
    if (!pile || !cards) return;
    discardPileCount = 0;
    cards.innerHTML = '';
    pile.classList.add('empty');
    if (label) label.textContent = '弃牌堆';
    window.__discardPileCount = 0;
  }

  function addDiscardToPile() {
    const pile = document.getElementById('discardPile');
    const cards = document.getElementById('discardCards');
    const label = document.getElementById('discardLabel');
    if (!pile || !cards) return;
    discardPileCount += 1;
    pile.classList.remove('empty');
    const card = el('div', 'discarded-card');
    const x = ((discardPileCount * 7) % 9) - 4;
    const y = -((discardPileCount * 3) % 7);
    const rot = ((discardPileCount * 17) % 17) - 8;
    card.style.setProperty('--discard-x', x + 'px');
    card.style.setProperty('--discard-y', y + 'px');
    card.style.setProperty('--discard-rot', rot + 'deg');
    card.style.zIndex = String(20 + discardPileCount);
    cards.appendChild(card);
    if (label) label.textContent = '弃牌堆 · ' + discardPileCount;
    window.__discardPileCount = discardPileCount;
  }

  function flyDiscardCard(source, done) {
    const scene = document.getElementById('scene');
    const pile = document.getElementById('discardPile');
    if (!scene || !pile) {
      done();
      return;
    }
    const sr = scene.getBoundingClientRect();
    const target = pile.getBoundingClientRect();
    const startX = source.left + source.width / 2 - sr.left;
    const startY = source.top + source.height / 2 - sr.top;
    const dx = target.left + target.width / 2 - sr.left - startX;
    const dy = target.top + target.height / 2 - sr.top - startY;
    const duration = FAST ? 20 : 260 / speedFactor;
    const spin = (discardPileCount % 2 === 0 ? 1 : -1) * (110 + Math.random() * 70);
    const card = el('div', 'fly-card discard-fly');
    card.style.width = '58px';
    card.style.height = '81px';
    card.style.left = startX + 'px';
    card.style.top = startY + 'px';
    card.style.transform = 'translate(-50%, -50%) rotate(0deg) scale(1.18)';
    card.style.transition = 'transform ' + duration + 'ms cubic-bezier(.2,.62,.28,1)';
    scene.appendChild(card);
    requestAnimationFrame(function () {
      card.style.transform =
        'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) ' +
        'rotate(' + spin + 'deg) scale(.72)';
    });
    playDealSound();
    setTimeout(function () {
      card.remove();
      addDiscardToPile();
      window.__discardAnimationSeen = (window.__discardAnimationSeen || 0) + 1;
      done();
    }, duration + 8);
  }

  function animateDiscards(jobs, done) {
    if (!jobs.length) {
      done();
      return;
    }
    let index = 0;
    const step = function () {
      if (index >= jobs.length) {
        done();
        return;
      }
      flyDiscardCard(jobs[index++], function () {
        setTimeout(step, (FAST ? 5 : 35) / speedFactor);
      });
    };
    step();
  }

  function seatDiscardJobs(seat) {
    let nodes = [];
    if (seat === 0) {
      nodes = [...document.querySelectorAll('#playerHand .slot')];
    } else {
      nodes = [
        ...document.querySelectorAll(
          '.opp-seat-marker[data-seat="' + seat + '"] .seat-cards .mini-card'
        ),
        ...document.querySelectorAll(
          '.opp[data-seat="' + seat + '"] .slot'
        ),
      ];
    }
    return nodes
      .map(node => node.getBoundingClientRect())
      .filter(rect => rect.width > 0 && rect.height > 0)
      .slice(0, 5);
  }

  function animateSeatFold(seat, done) {
    const jobs = seatDiscardJobs(seat);
    if (!jobs.length) {
      done();
      return;
    }
    // 停牌弃牌是一整手同时扔出，不走换牌阶段的一张接一张队列。
    let remaining = jobs.length;
    jobs.forEach(function (job) {
      flyDiscardCard(job, function () {
        remaining -= 1;
        if (remaining === 0) done();
      });
    });
  }

  /* ---------- 发牌：庄家逐张飞牌，不做整页重绘 ---------- */

  function startDealAnimation(s) {
    stopTimers();
    clearDiscardPile();
    dealtKeys.clear();
    pendingFlips.clear();
    fullExchangeView = false;
    dealQueue = [];
    const start = (s.dealer + 1) % s.seatCount; // 从庄家左侧开始发牌
    for (let k = 0; k < 5; k++) {
      for (let o = 0; o < s.seatCount; o++) {
        dealQueue.push({ seat: (start + o) % s.seatCount, card: k });
      }
    }
    dealIdx = 0;
    render(game.getState());
    startDeckPickup(s);
  }

  function dealNext() {
    if (game.phase !== 'dealing') return;
    if (dealIdx >= dealQueue.length) {
      dealTimer = setTimeout(function () {
        if (game.phase !== 'dealing') return;
        returnDeckToTable();
        game.finishDeal();
      }, (FAST ? 18 : 240) / speedFactor);
      return;
    }
    const item = dealQueue[dealIdx++];
    const from = getDeckRect();
    const scene = document.getElementById('scene');
    const slot = document.querySelector(
      '.slot[data-seat="' + item.seat + '"]' + '[data-card="' + item.card + '"]');
    if (!from || !scene || !slot) {
      dealTimer = setTimeout(dealNext, DEAL_GAP / speedFactor);
      return;
    }
    const spinDirection = Math.random() < .5 ? -1 : 1;
    const spinTurns = Math.random() < .16 ? 360 : 180;
    const spin = spinDirection * spinTurns;
    playDealSound();
    const flyDuration = flyCard(from, slot.getBoundingClientRect(),
      item.seat === 0, spin);
    dealTimer = setTimeout(function () {
      placeCard(item.seat, item.card);
      dealTimer = setTimeout(dealNext, DEAL_GAP / speedFactor);
    }, flyDuration);
  }

  /* 落牌：只更新目标格子，不重绘页面（消除闪烁） */
  function placeCard(seat, k) {
    const slot = document.querySelector(
      '.slot[data-seat="' + seat + '"]' + '[data-card="' + k + '"]');
    const card = game.seats[seat] && game.seats[seat].hand[k];
    if (!slot || !card) return;
    slot.style.zIndex = String(50 + k);
    slot.classList.remove('empty');
    slot.innerHTML = '';
    const img = cardImg(card, false);
    slot.appendChild(img);
    addLandingInertia(img, seat === 0, (seat + k) % 2 === 0 ? 1 : -1);
    dealtKeys.add(seat + ':' + k);
    playLandSound();
  }

  /* 牌落地后的惯性：先过冲，轻微回弹，再回到牌堆中的最终位置 */
  function addLandingInertia(img, big, direction) {
    if (!img) return;
    const scale = big ? 1 : .48;
    // 唯一随机量是旋转幅度；位移按幅度等比推导，旋转围绕牌的中心。
    const amplitude = (3.5 + Math.random() * 5.5) * scale;
    const rot = (direction || 1) * amplitude;
    const x = rot * .82;
    const y = amplitude * .27;
    const duration = Math.max(FAST ? 18 : 170, (FAST ? 24 : 260) / speedFactor);
    img.style.setProperty('--inertia-x', x.toFixed(2) + 'px');
    img.style.setProperty('--inertia-y', y.toFixed(2) + 'px');
    img.style.setProperty('--inertia-rot', rot.toFixed(2) + 'deg');
    img.style.setProperty('--inertia-duration', Math.round(duration) + 'ms');
    img.classList.add('card-land-inertia');
    img.dataset.inertiaX = x.toFixed(2);
    img.dataset.inertiaY = y.toFixed(2);
    img.dataset.inertiaRot = rot.toFixed(2);
    window.__dealInertiaSets = (window.__dealInertiaSets || 0) + 1;
    window.__dealInertiaSamples = window.__dealInertiaSamples || [];
    window.__dealInertiaSamples.push({
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      rot: Number(rot.toFixed(2)),
      amplitude: Number(amplitude.toFixed(2)),
      origin: 'center',
      mode: 'single-direction-settle',
      duration: Math.round(duration),
    });
    img.addEventListener('animationend', function () {
      img.style.transform =
        'translate(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px) ' +
        'rotate(' + rot.toFixed(2) + 'deg)';
      img.classList.remove('card-land-inertia');
    }, { once: true });
  }

  function flyCard(from, to, big, spin) {
    const scene = document.getElementById('scene');
    const sr = scene.getBoundingClientRect();
    const dx = (to.left + to.width / 2) - (from.left + from.width / 2);
    const dy = (to.top + to.height / 2) - (from.top + from.height / 2);
    const distance = Math.hypot(dx, dy);
    let dur = (FLY_BASE + distance * FLY_PER_PX) * (0.85 + Math.random() * 0.3);
    dur = Math.max(FAST ? 15 : 200, Math.min(FAST ? 70 : 900, dur)) / speedFactor;
    window.__flightDurations = window.__flightDurations || [];
    window.__flightDurations.push(Math.round(dur));
    const card = el('div', 'fly-card');
    const width = big ? 84 : 38;
    const height = big ? 118 : 53;
    card.style.width = width + 'px';
    card.style.height = height + 'px';
    card.style.left = (from.left + from.width / 2 - sr.left) + 'px';
    card.style.top = (from.top + from.height / 2 - sr.top) + 'px';
    const startX = -width / 2;
    const startY = -height / 2;
    card.style.transform =
      'translate(' + startX + 'px, ' + startY + 'px) rotate(0deg)';
    scene.appendChild(card);

    const length = Math.max(1, Math.hypot(dx, dy));
    const arcSide = Math.random() < .5 ? -1 : 1;
    const arc = (big ? 12 : 6) * arcSide;
    const arcX = (-dy / length) * arc;
    const arcY = (dx / length) * arc - (big ? 12 : 6);
    const makeTransform = function (x, y, rotation, scale) {
      return 'translate(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px) ' +
        'rotate(' + rotation.toFixed(2) + 'deg) scale(' + scale.toFixed(3) + ')';
    };
    const frames = [
      { transform: makeTransform(startX, startY, 0, 1), offset: 0 },
      {
        transform: makeTransform(
          startX + dx * .48 + arcX,
          startY + dy * .46 + arcY,
          spin * .46,
          1.045
        ),
        offset: .5,
      },
      {
        transform: makeTransform(
          startX + dx * .94,
          startY + dy * .96,
          spin * 1.055,
          .995
        ),
        offset: .84,
      },
      {
        transform: makeTransform(startX + dx, startY + dy, spin, 1),
        offset: 1,
      },
    ];
    if (typeof card.animate === 'function') {
      card.animate(frames, {
        duration: dur,
        easing: 'linear',
        fill: 'forwards',
      });
    } else {
      card.style.transition = 'transform ' + dur + 'ms cubic-bezier(.2, .6, .35, 1)';
      requestAnimationFrame(function () {
        card.style.transform = makeTransform(startX + dx, startY + dy, spin, 1);
      });
    }
    window.__dealSpinProfiles = window.__dealSpinProfiles || [];
    window.__dealSpinProfiles.push({
      spin: Math.round(spin),
      arc: Number(arc.toFixed(2)),
      duration: Math.round(dur),
      big: !!big,
    });
    setTimeout(function () { card.remove(); }, dur + 12);
    return dur;
  }

  /* 牌叠：庄家先拿起，再放回桌面，从牌堆发牌 */
  function setDeckPosition(x, y) {
    const deck = document.getElementById('deck');
    if (!deck) return;
    deck.style.left = x + '%';
    deck.style.top = y + '%';
  }

  function getDealerSeatPos(s) {
    if (s.dealer === 0) return [4, 74];
    const layout = SEAT_POS[s.seatCount - 1] || SEAT_POS[1];
    return layout[s.dealer - 1] || [50, 0.5];
  }

  function getDeckRect() {
    const deck = document.getElementById('deck');
    return deck ? deck.getBoundingClientRect() : null;
  }

  function startDeckPickup(s) {
    window.__deckPickups = (window.__deckPickups || 0) + 1;
    moveDeckToDealer(s, function () {
      dealTimer = setTimeout(dealNext, (FAST ? 10 : 120) / speedFactor);
    });
  }

  function moveDeckToDealer(s, done) {
    setDeckPosition(50, 36);
    const dealerPos = getDealerSeatPos(s);
    const move = FAST ? 30 : 300 / speedFactor;
    deckTimer = setTimeout(function () {
      setDeckPosition(dealerPos[0], dealerPos[1]);
      deckTimer = setTimeout(function () {
        window.__deckHeldDeals = (window.__deckHeldDeals || 0) + 1;
        if (done) done();
      }, move);
    }, 30);
  }

  function returnDeckToTable() {
    setDeckPosition(50, 36);
  }

  /* 换牌补牌：弃牌后由庄家逐张把新牌飞进手牌位置 */
  function startReplaceAnimation(indices) {
    const pre = game.getState();
    const humanSources = indices.map(function (index) {
      const slot = document.querySelector('#playerHand .slot[data-card="' + index + '"]');
      return slot ? slot.getBoundingClientRect() : null;
    }).filter(Boolean);
    replaceAnim = {
      active: true,
      preHand: pre.seats[0].hand.slice(),
      hidden: new Set(indices),
      targets: indices.slice(),
      fullExchange: indices.length === 5,
      timer: null,
    };
    document.getElementById('scene').classList.add('replacing');
    game.playerDiscard(indices); // 触发渲染：旧手牌保留，弃牌位置留空
    const keepIds = new Set(pre.seats[0].hand
      .filter((c, i) => !indices.includes(i))
      .map(c => c.id));
    replaceAnim.newIdx = game.seats[0].hand
      .map((c, i) => (keepIds.has(c.id) ? -1 : i))
      .filter(i => i >= 0);
    const discardJobs = humanSources.slice();
    for (let seat = 1; seat < game.seatCount; seat++) {
      const count = Number(game.handDraws[seat] || 0);
      if (!count) continue;
      const tableHand = document.querySelector('.opp[data-seat="' + seat + '"]');
      const source = tableHand ? tableHand.getBoundingClientRect() : humanSources[0];
      if (!source) continue;
      for (let i = 0; i < count; i++) {
        discardJobs.push({
          left: source.left + source.width / 2 + (i - 2) * 7,
          top: source.top + source.height / 2 + i * 3,
          width: 44,
          height: 62,
        });
      }
    }
    animateDiscards(discardJobs, function () {
      moveDeckToDealer(game.getState(), animateReplacements);
    });
  }

  function animateReplacements() {
    const anim = replaceAnim;
    if (!anim || !anim.active) return;
    let i = 0;
    const from = getDeckRect();
    const step = function () {
      if (!replaceAnim || replaceAnim !== anim || !anim.active) return;
      if (i >= anim.targets.length) {
        returnDeckToTable();
        if (anim.fullExchange) {
          pendingFlips.clear();
          fullExchangeView = true;
          handRevealed = false;
          spreadCount = 0;
          arcMode = false;
          justRevealed = false;
          window.__fullExchangeViews = (window.__fullExchangeViews || 0) + 1;
        } else {
          pendingFlips = new Set(anim.newIdx || []);
        }
        document.getElementById('scene').classList.remove('replacing');
        replaceAnim = null;
        render(game.getState());
        return;
      }
      const idx = anim.targets[i++];
      const slot = document.querySelector('#playerHand .slot[data-card="' + idx + '"]');
      if (!slot || !from) {
        anim.timer = setTimeout(step, DEAL_GAP / speedFactor);
        return;
      }
      playDealSound();
      const flyDuration = flyCard(from, slot.getBoundingClientRect(), true,
        (i % 2 === 0) ? 180 : -180);
      anim.timer = setTimeout(function () {
        if (!replaceAnim || replaceAnim !== anim) return;
        const landed = document.querySelector('#playerHand .slot[data-card="' + idx + '"]');
        if (landed) {
          landed.innerHTML = '';
          const landedCard = cardImg(null, false);
          landed.appendChild(landedCard);
          addLandingInertia(landedCard, true, idx % 2 === 0 ? -1 : 1);
          playLandSound();
        }
        anim.timer = setTimeout(step, 90 / speedFactor);
      }, flyDuration);
    };
    anim.timer = setTimeout(step, (FAST ? 20 : 180) / speedFactor);
  }

  /* ---------- 其余界面 ---------- */

  /* AI 也像真人一样思考：简单过牌较快，面对下注或大注时明显更慢 */
  function aiThinkingDelay(s) {
    if (FAST) return 18 + Math.round(Math.random() * 14);
    const actor = s.actingSeat != null ? s.seats[s.actingSeat] : null;
    if (!actor) return 1200;
    const toCall = s.currentBet - actor.invested;
    let minimum = toCall > 0 ? 1700 : 1200;
    let maximum = toCall > 0 ? 3100 : 2100;
    const pressure = actor.chips > 0 ? s.currentBet / actor.chips : 0;
    if (pressure >= .15) {
      minimum += 350;
      maximum += 650;
    }
    if (s.bettingRound > 1) {
      minimum += 120;
      maximum += 280;
    }
    if (actor.aiStyle === 'tight') {
      minimum += 220;
      maximum += 260;
    } else if (actor.aiStyle === 'aggressive') {
      minimum -= 140;
      maximum -= 160;
    } else if (actor.aiStyle === 'bluffer') {
      minimum += 80;
      maximum += 180;
    }
    maximum = Math.min(3100, maximum);
    minimum = Math.max(900, Math.min(minimum, maximum - 300));
    return Math.round(minimum + Math.random() * (maximum - minimum));
  }

  function scheduleAi(s) {
    if (window.__SMOKE_PAUSE_AI__) {
      if (aiTimer) clearTimeout(aiTimer);
      aiTimer = null;
      aiTimerSeat = null;
      aiTimerSpeed = null;
      return;
    }
    if (!s.aiPending || (replaceAnim && replaceAnim.active)) {
      if (aiTimer) clearTimeout(aiTimer);
      aiTimer = null;
      aiTimerSeat = null;
      aiTimerSpeed = null;
      return;
    }
    // 同一名 AI 的等待不会被普通界面重绘反复重置。
    if (aiTimer && aiTimerSeat === s.actingSeat && aiTimerSpeed === speedFactor) return;
    if (aiTimer) clearTimeout(aiTimer);
    aiTimerSeat = s.actingSeat;
    aiTimerSpeed = speedFactor;
    const delay = aiThinkingDelay(s) / speedFactor;
    window.__aiDelaySamples = window.__aiDelaySamples || [];
    window.__aiDelaySamples.push({
      seat: s.actingSeat,
      delay: Math.round(delay),
      baseDelay: Math.round(delay * speedFactor),
      speed: speedFactor,
    });
    aiTimer = setTimeout(function () {
      aiTimer = null;
      aiTimerSeat = null;
      aiTimerSpeed = null;
      const actingSeat = game.actingSeat;
      const lastActionId = game.lastAction ? game.lastAction.id : 0;
      const discardJobs = actingSeat == null ? [] : seatDiscardJobs(actingSeat);
      game.stepAi();
      if (actingSeat != null && game.lastAction &&
          game.lastAction.id !== lastActionId &&
          game.lastAction.action === 'fold' && discardJobs.length) {
        animateDiscards(discardJobs, function () {});
      }
    }, delay);
  }

  /* AI 每次行动时，在对应座位旁显示动作气泡 */
  function maybeShowActionBubble(s) {
    const act = s.lastAction;
    if (!act || act.seat === 0 || act.id === lastActionId) return;
    lastActionId = act.id;

    const scene = document.getElementById('scene');
    const layout = SEAT_POS[s.seats.length - 1] || SEAT_POS[1];
    const pos = layout[act.seat - 1] || [50, 0.5];
    scene.querySelectorAll('.action-bubble[data-seat="' + act.seat + '"]')
      .forEach(function (b) { b.remove(); });

    const bubble = el('div', 'action-bubble', act.text);
    bubble.dataset.seat = String(act.seat);
    bubble.style.left = pos[0] + '%';
    bubble.style.top = (pos[1] + 8) + '%';
    scene.appendChild(bubble);

    setTimeout(function () { bubble.classList.add('fade'); }, BUBBLE_MS - 450);
    setTimeout(function () { bubble.remove(); }, BUBBLE_MS);
  }

  /* 每次下注/跟注/加注（真人和 AI）播放一次硬币声 */
  function maybePlayBetSound(s) {
    const act = s.lastAction;
    if (!act || act.id === lastBetActionId) return;
    lastBetActionId = act.id;
    if (act.action === 'bet' || act.action === 'call') {
      playBetSound();
      animateBetChips(act.seat, act.action, act.amount);
    } else if (act.action === 'raise') {
      playRaiseSound();
      animateBetChips(act.seat, act.action, act.amount);
    }
  }

  /* 每次玩家/AI 行动播放对应的英文语音播报 */
  function maybePlayVoice(s) {
    const act = s.lastAction;
    if (!act || act.id === lastVoiceActionId) return;
    lastVoiceActionId = act.id;
    if (VOICE_ACTIONS.includes(act.action)) {
      const actor = s.seats[act.seat];
      const voiceAmount = act.action === 'raise' ? s.currentBet : act.amount;
      playVoice(act.action, voiceAmount, act.seat, {
        amount: voiceAmount,
        pot: s.pot,
        chips: actor ? actor.chips : 0,
        emotion: act.emotion || (
          act.action === 'allin' ? 'excited' :
            (act.action === 'fold' ? 'frustrated' : 'neutral')
        ),
        intensity: act.intensity,
      });
    }
  }

  /* 摊牌全部亮完后再报出赢家牌型，同一手只播一次。 */
  function maybeAnnounceWinningHand(s) {
    if (s.phase !== 'showdown' || !showdownState || !showdownState.complete ||
        !s.result || s.result.reason !== 'showdown' ||
        !s.result.winners || !s.result.winners.length) return;
    const winner = s.result.winners[0];
    const evaluation = s.result.evals && s.result.evals[winner];
    if (!evaluation) return;
    const signature = s.handNumber + ':' + winner + ':' + evaluation.name;
    if (signature === lastHandVoiceAnnouncement) return;
    lastHandVoiceAnnouncement = signature;
    playDealerHandVoice(evaluation, winner);
  }

  function getSeatSourceRect(seat) {
    const target = seat === 0
      ? document.querySelector('.human-marker')
      : document.querySelector('.opp-seat-marker[data-seat="' + seat + '"]');
    return target ? target.getBoundingClientRect() : null;
  }

  function addPileChip(color, value) {
    const pile = document.getElementById('chipPile');
    if (!pile) return;
    if (pile.children.length >= 26) pile.firstChild.remove();
    const chip = el('span', 'pile-chip');
    chip.style.left = Math.round(Math.random() *
      Math.max(1, pile.clientWidth - 75)) + 'px';
    chip.style.top = Math.round(Math.random() *
      Math.max(1, pile.clientHeight - 75)) + 'px';
    chip.style.setProperty('--chip-color', color);
    const denomination = CHIP_DENOMINATIONS.find(item => item.value === value);
    if (denomination) {
      chip.style.setProperty('--chip-image', 'url("' + denomination.image + '")');
    }
    chip.dataset.value = String(value || '');
    pile.appendChild(chip);
    window.__chipPileMax = Math.max(window.__chipPileMax || 0, pile.children.length);
  }

  function clearChipPile() {
    const pile = document.getElementById('chipPile');
    if (pile) pile.innerHTML = '';
  }

  function manageChipPile(s) {
    if (s.phase === 'dealing' && s.handNumber !== lastChipHand) {
      lastChipHand = s.handNumber;
      clearChipPile();
      for (let i = 0; i < s.seatCount; i++) {
        addPileChip('#315B9D', 10);
      }
    }
    if ((s.phase === 'idle' || s.phase === 'over') && s.pot === 0) {
      clearChipPile();
    }
  }

  function animateBetChips(seat, action, amount) {
    const source = getSeatSourceRect(seat);
    const pile = document.getElementById('chipPile');
    const layer = document.getElementById('chipLayer');
    const scene = document.getElementById('scene');
    if (!source || !pile || !layer || !scene) return;
    const sr = scene.getBoundingClientRect();
    const pr = pile.getBoundingClientRect();
    const startX = source.left + source.width / 2 - sr.left;
    const startY = source.top + source.height / 2 - sr.top;
    const targetX = pr.left + pr.width / 2 - sr.left;
    const targetY = pr.top + pr.height / 2 - sr.top;
    const breakdown = chipBreakdown(amount).chips;
    const movingChips = breakdown.length ? breakdown :
      [{ color: '#315B9D', value: 10 }];
    for (let i = 0; i < movingChips.length; i++) {
      const denomination = movingChips[i];
      const chip = el('div', 'bet-chip');
      chip.style.setProperty('--chip-color', denomination.color);
      chip.style.setProperty('--chip-image', 'url("' + denomination.image + '")');
      chip.dataset.value = String(denomination.value);
      chip.style.left = (startX + (Math.random() - 0.5) * 18) + 'px';
      chip.style.top = (startY + (Math.random() - 0.5) * 14) + 'px';
      chip.style.transform = 'translate(-50%, -50%)';
      layer.appendChild(chip);
      const dx = targetX - startX + (Math.random() - 0.5) * 26;
      const dy = targetY - startY + (Math.random() - 0.5) * 10;
      const dur = (FAST ? 30 : 520) / speedFactor;
      const animation = chip.animate([
        { transform: 'translate(-50%, -50%) translate(0, 0) rotate(0deg) scale(1)' },
        { transform: 'translate(-50%, -50%) translate(' + (dx / 2) + 'px, ' +
          (dy / 2 - 26) + 'px) rotate(130deg) scale(1.15)', offset: 0.5 },
        { transform: 'translate(-50%, -50%) translate(' + dx + 'px, ' + dy +
          'px) rotate(260deg) scale(.9)' },
      ], { duration: dur, delay: i * dur * 0.18, easing: 'cubic-bezier(.2, .7, .3, 1)', fill: 'forwards' });
      animation.onfinish = function () {
        chip.remove();
        addPileChip(denomination.color, denomination.value);
      };
      window.__chipPlacements = (window.__chipPlacements || 0) + 1;
    }
  }

  /* 每手结束只洗一次牌：摊牌全部翻开、弃牌结算或游戏结束时触发 */
  function maybePlayShuffleSound(s) {
    if (!s || !s.handNumber) return;
    const handEnded = s.phase === 'idle' || s.phase === 'over' ||
      (s.phase === 'showdown' && showdownState && showdownState.complete);
    if (!handEnded || s.handNumber === lastShuffleHand) return;
    lastShuffleHand = s.handNumber;
    playShuffleSound();
  }

  function maybePlayWinSound(s) {
    if (!s || !s.result || !Array.isArray(s.result.winners) ||
        !s.result.winners.includes(0) || !s.handNumber ||
        s.handNumber === lastWinSoundHand) return;
    const revealDone = s.phase === 'idle' || s.phase === 'over' ||
      (s.phase === 'showdown' && showdownState && showdownState.complete);
    if (!revealDone) return;
    lastWinSoundHand = s.handNumber;
    playWinSound();
    showWinAmount(s);
  }

  function maybeRecordProfileHand(s) {
    if (!s || !s.result || !s.handNumber ||
        s.handNumber === lastProfileHand) return;
    const revealDone = s.phase === 'idle' || s.phase === 'over' ||
      (s.phase === 'showdown' && showdownState && showdownState.complete);
    if (!revealDone || !window.CasinoProfiles) return;
    lastProfileHand = s.handNumber;
    const store = window.CasinoProfiles.getStore(window.localStorage);
    const profile = store.getActive();
    if (!profile) return;
    const winners = Array.isArray(s.result.winners) ?
      s.result.winners : [];
    const evaluation = s.result.evals && s.result.evals[0];
    const handName = evaluation && evaluation.name || '';
    const ranks = {
      '皇家同花顺': 140,
      '同花顺': 130,
      '四条': 120,
      '葫芦': 110,
      '同花': 100,
      '顺子': 90,
      '三条': 80,
      '两对': 70,
      '一对': 60,
      '高牌': 50,
    };
    const rankKey = Object.keys(ranks).find(key =>
      handName.startsWith(key)
    );
    const payout = Number(
      (s.result.payouts && s.result.payouts[0]) || s.result.amount || 0
    );
    store.recordHand(
      profile.id,
      '5-card-draw',
      winners.includes(0),
      Math.max(Number(s.pot) || 0, payout),
      {
        handName,
        handRank: rankKey ? ranks[rankKey] : 0,
      }
    );
  }

  function showWinAmount(s) {
    const amount = Number(
      (s.result.payouts && s.result.payouts[0]) || s.result.amount || 0
    );
    if (amount <= 0) return;
    const scene = document.getElementById('scene');
    if (!scene) return;
    const popup = el('div', 'win-amount-popup', '+' + amount);
    scene.appendChild(popup);
    window.__winAmountPopups = (window.__winAmountPopups || 0) + 1;
    window.__lastWinAmount = amount;
    burstCoins(Math.min(90, 28 + Math.floor(amount / 25)));
    setTimeout(function () { popup.remove(); }, FAST ? 320 : 1800);
  }

  function renderLabels(s) {
    const showdownActive = !!(s.result && s.result.reason === 'showdown');
    const revealDone = showdownActive &&
      (!showdownState || showdownState.complete);
    const humanRevealed = showdownActive &&
      (!showdownState || showdownState.complete || showdownState.revealed.has(0));
    const label = document.getElementById('playerLabel');
    const ann = document.getElementById('humanHandAnnouncement');
    if (s.phase === 'showdown' && s.seats[0].folded) {
      label.textContent = '你已弃牌';
      ann.textContent = '';
    } else if (s.phase === 'showdown' && !humanRevealed) {
      label.textContent = '摊牌中…';
      ann.textContent = '';
    } else if (humanRevealed) {
      const name = s.result.evals && s.result.evals[0] ? s.result.evals[0].name : '';
      label.textContent = '你：' + name +
        (revealDone ? (s.result.winners && s.result.winners.includes(0) ? '　赢' : '　输') : '');
      ann.textContent = name;
    } else {
      label.textContent = s.seats[0].folded ? '你已弃牌' : '';
      ann.textContent = '';
    }
  }

  function renderHandRank(s) {
    const rank = document.getElementById('handRank');
    if (!handHintsEnabled) {
      rank.textContent = '';
      return;
    }
    if (s.seats[0].folded) {
      rank.textContent = '';
      return;
    }
    if (fullExchangeView && !handRevealed) {
      rank.textContent = '牌型：翻开新牌后显示';
      return;
    }
    if (pendingFlips.size > 0 && s.phase !== 'peek') {
      rank.textContent = '牌型：翻开新牌后显示';
      return;
    }
    if (replaceAnim && replaceAnim.active) {
      rank.textContent = '牌型：补牌中…';
      return;
    }
    if (s.phase === 'showdown' && showdownState &&
        !showdownState.complete && !showdownState.revealed.has(0)) {
      rank.textContent = '牌型：等待亮牌';
      return;
    }
    const hand = s.seats[0].hand;
    if (s.phase === 'dealing' || hand.length !== 5) { rank.textContent = ''; return; }
    if (s.phase === 'peek' && !handRevealed) {
      rank.textContent = '牌型：点击翻牌后显示';
      return;
    }
    rank.textContent = '牌型：' + DrawPoker.evaluate(hand).name;
  }

  function renderHint(s) {
    const box = document.getElementById('hint');
    if (s.seats[0].folded) {
      box.textContent = '你已弃牌，手牌已进入弃牌堆';
      return;
    }
    if (fullExchangeView) {
      if (!handRevealed) box.textContent = '点击新牌，翻开全部手牌';
      else if (spreadCount < 5) {
        box.textContent = '按住滑动开扇（已展开 ' + spreadCount + '/5）';
      } else if (!arcMode) {
        box.textContent = '再滑动一次，把新牌摆成圆弧';
      } else {
        box.textContent = '';
      }
      return;
    }
    if (pendingFlips.size > 0 && s.phase === 'betting') {
      box.textContent = '点击新牌翻面（剩余 ' + pendingFlips.size + ' 张）';
      return;
    }
    if (replaceAnim && replaceAnim.active) {
      box.textContent = '弃牌与补牌中…';
      return;
    }
    if (s.phase === 'idle') {
      const humanShuffles = s.result && Array.isArray(s.result.winners) &&
        s.result.winners.includes(0) && (s.dealer + 1) % s.seatCount === 0;
      box.textContent = '第 ' + s.handNumber + ' 手结束，点击「' +
        (humanShuffles ? '洗牌' : '发牌') + '」开始下一手';
    } else if (s.phase === 'dealing') {
      box.textContent = '庄家发牌中…';
    } else if (s.phase === 'peek') {
      if (!handRevealed) box.textContent = '点击手牌，整理并翻开五张牌';
      else if (spreadCount < 5) box.textContent = '按住手牌滑动开扇，逐张查看（已展开 ' + spreadCount + '/5）';
      else if (!arcMode) box.textContent = '再滑动一次，把牌摆成完美圆弧';
      else box.textContent = '已看完手牌，点击「开始下注」';
    } else if (s.phase === 'betting') {
      const actor = s.actingSeat != null ? s.seats[s.actingSeat] : null;
      box.textContent = actor
        ? (actor.isHuman ? '轮到你行动' : actor.name + ' 行动中…')
        : '';
    } else if (s.phase === 'draw') {
      box.textContent = '点选要换的牌，0–5 张均可（可全换）';
    } else if (s.phase === 'showdown') {
      if (showdownState && !showdownState.complete) {
        box.textContent = '摊牌中… ' + showdownState.index + '/' +
          showdownState.total + ' 家';
      } else {
        const humanShuffles = s.result && Array.isArray(s.result.winners) &&
          s.result.winners.includes(0) && (s.dealer + 1) % s.seatCount === 0;
        box.textContent = humanShuffles ?
          '你赢得本手，点击「洗牌」并开始下一手' :
          '摊牌结束，点击「下一手」继续';
      }
    } else if (s.phase === 'over') {
      box.textContent = s.seats[0].chips > 0
        ? '游戏结束，你赢光了对手！'
        : '游戏结束，你的筹码输光了';
    }
  }

  function renderAutoSort(s) {
    const btn = document.getElementById('autoSortBtn');
    btn.textContent = '自动理牌：' + (s.autoSortHand ? '开' : '关');
    btn.classList.toggle('on', s.autoSortHand);
  }

  function renderSwipeHint(s) {
    const hint = document.getElementById('swipeHint');
    if (s.seats[0].folded || (s.phase !== 'peek' && !fullExchangeView)) {
      hint.textContent = '';
    } else if (!handRevealed) {
      hint.textContent = '点击翻开全部手牌';
    } else if (spreadCount < 5) {
      hint.textContent = '⇠ 按住手牌滑动开扇（' + spreadCount + '/5）⇢';
    } else if (!arcMode) {
      hint.textContent = '⇠ 再滑动一次成圆弧 ⇢';
    } else {
      hint.textContent = '';
    }
  }

  function renderButtons(s) {
    const box = document.getElementById('buttons');
    box.innerHTML = '';
    if (replaceAnim && replaceAnim.active) {
      box.appendChild(el('span', 'waiting', '弃牌与补牌中…'));
      return;
    }
    function add(label, fn, disabled) {
      const b = el('button', null, label);
      b.dataset.labelZh = label;
      b.disabled = !!disabled;
      b.onclick = fn;
      box.appendChild(b);
    }
    function startsHumanDealAfterWin() {
      return !!(s.result && Array.isArray(s.result.winners) &&
        s.result.winners.includes(0) && s.seatCount > 0 &&
        (s.dealer + 1) % s.seatCount === 0);
    }
    function startNextHand() {
      selected.clear();
      pendingFlips.clear();
      fullExchangeView = false;
      handRevealed = false;
      spreadCount = 0;
      justRevealed = false;
      arcMode = false;
      game.startRound();
      startDealAnimation(game.getState());
    }
    function addAmount(caption, min, max, verb, fn) {
      const group = el('span', 'bet-sizing');
      group.title = 'Click for the default amount; hold and drag vertically to adjust.';
      group.appendChild(el('span', 'bet-caption', caption));
      const button = el('button', 'bet-drag-button', verb + ' ' + min);
      button.type = 'button';
      button.setAttribute('aria-label', caption + '. Click to bet ' + min +
        '. Hold and drag vertically; up increases, down decreases.');
      const gauge = el('span', 'bet-gauge');
      gauge.setAttribute('aria-hidden', 'true');
      const cancelButton = el('button', 'bet-cancel', '取消');
      cancelButton.type = 'button';
      cancelButton.hidden = true;
      let value = min;
      let pointerActive = false;
      let adjusting = false;
      let pendingConfirm = false;
      let pointerId = null;
      let startY = 0;
      let startValue = min;
      let holdTimer = null;
      let suppressClick = false;
      const setValue = function (next) {
        const snapped = min + Math.round((next - min) / 10) * 10;
        value = Math.max(min, Math.min(max, snapped));
        const progress = max === min ? 0 : (value - min) / (max - min) * 100;
        group.style.setProperty('--bet-progress', progress.toFixed(1) + '%');
        button.textContent = pendingConfirm
          ? '确认 ' + verb + ' ' + value
          : (adjusting ? '松手 ' : '') + verb + ' ' + value;
      };
      button.addEventListener('pointerdown', function (event) {
        if (pendingConfirm) return;
        if (event.button !== 0) return;
        event.preventDefault();
        pointerActive = true;
        adjusting = false;
        pointerId = event.pointerId;
        startY = event.clientY;
        startValue = value;
        button.setPointerCapture(pointerId);
        holdTimer = setTimeout(function () {
          adjusting = true;
          group.classList.add('dragging');
          setValue(startValue);
        }, FAST ? 30 : 320);
      });
      button.addEventListener('pointermove', function (event) {
        if (!pointerActive || !adjusting) return;
        const span = FAST ? 240 : 360;
        const travel = (startY - event.clientY) / span * (max - min);
        setValue(startValue + travel);
      });
      const finishPointer = function (commit) {
        if (!pointerActive) return;
        const wasAdjusting = adjusting;
        pointerActive = false;
        adjusting = false;
        clearTimeout(holdTimer);
        holdTimer = null;
        group.classList.remove('dragging');
        if (pointerId != null && button.hasPointerCapture(pointerId)) {
          button.releasePointerCapture(pointerId);
        }
        pointerId = null;
        if (commit && wasAdjusting) {
          pendingConfirm = true;
          suppressClick = true;
          cancelButton.hidden = false;
          group.classList.remove('dragging');
          group.classList.add('pending');
          setValue(value);
        } else if (commit) {
          fn(value);
        } else {
          setValue(min);
        }
      };
      button.addEventListener('pointerup', function () { finishPointer(true); });
      button.addEventListener('pointercancel', function () { finishPointer(false); });
      button.addEventListener('click', function (event) {
        if (suppressClick) {
          suppressClick = false;
          event.preventDefault();
          return;
        }
        if (pendingConfirm) {
          pendingConfirm = false;
          cancelButton.hidden = true;
          group.classList.remove('pending');
          fn(value);
        } else if (event.detail === 0) {
          fn(min);
        }
      });
      cancelButton.addEventListener('click', function () {
        pointerActive = false;
        adjusting = false;
        pendingConfirm = false;
        cancelButton.hidden = true;
        group.classList.remove('dragging', 'pending');
        value = min;
        setValue(value);
      });
      group.appendChild(button);
      group.appendChild(gauge);
      group.appendChild(cancelButton);
      setValue(value);
      box.appendChild(group);
    }

    if (s.phase === 'idle') {
      add((startsHumanDealAfterWin() ? '洗牌' : '发牌') +
        ' · 第 ' + (s.handNumber + 1) + ' 手',
        startNextHand);
    } else if (s.phase === 'dealing') {
      box.appendChild(el('span', 'waiting', '庄家发牌中…'));
    } else if (s.phase === 'peek') {
      add('开始下注', function () { game.startBetting(); }, !handRevealed);
    } else if (s.phase === 'betting') {
      if (fullExchangeView) {
        if (!handRevealed) {
          add('翻开全部新牌', function () { revealHand(); });
        } else {
          add('摆成圆弧', function () {
            spreadCount = 5;
            arcMode = true;
            animateArc();
            fullExchangeView = false;
            render(game.getState());
          }, spreadCount < 5);
        }
        return;
      }
      if (s.actingSeat === 0 && pendingFlips.size > 0) {
        box.appendChild(el('span', 'waiting', '请点击新牌翻面'));
        return;
      }
      if (s.actingSeat != null && s.seats[s.actingSeat].isHuman) {
        const me = s.seats[0];
        const toCall = s.currentBet - me.invested;
        if (s.currentBet === 0) {
          add('Check（过牌）', function () { game.playerAction('check'); });
          if (me.chips >= s.bet) {
            addAmount('下注金额', s.bet, me.chips, '下注', function (amount) {
              game.playerAction('bet', amount);
            });
          }
        } else {
          add('跟注 ' + toCall, function () { game.playerAction('call'); }, me.chips < toCall);
          const minimumRaise = s.currentBet + s.bet;
          const maximumRaise = me.invested + me.chips;
          if (s.raises < s.maxRaises && maximumRaise >= minimumRaise) {
            addAmount('加注到', minimumRaise, maximumRaise, '加注到', function (target) {
              game.playerAction('raise', target);
            });
          }
        }
        add('弃牌', function () {
          if (foldAnimationBusy) return;
          foldAnimationBusy = true;
          animateSeatFold(0, function () {
            foldAnimationBusy = false;
            game.playerAction('fold');
          });
        });
      } else {
        const actor = s.actingSeat != null ? s.seats[s.actingSeat] : null;
        box.appendChild(el('span', 'waiting', actor ? actor.name + ' 行动中…' : '等待中…'));
      }
    } else if (s.phase === 'draw') {
      add('全换', function () {
        const indices = [0, 1, 2, 3, 4];
        selected.clear();
        playExchangeSound();
        startReplaceAnimation(indices);
      });
      add('换牌（' + selected.size + ' 张）', function () {
        const idx = [...selected];
        selected.clear();
        if (idx.length === 0) { game.playerDiscard([]); return; }
        startReplaceAnimation(idx);
      }, selected.size > s.maxDiscard);
      add('不换，直接继续', function () {
        selected.clear();
        game.playerDiscard([]);
      });
    } else if (s.phase === 'showdown') {
      if (showdownState && !showdownState.complete) {
        box.appendChild(el('span', 'waiting', '摊牌中…'));
      } else if (startsHumanDealAfterWin()) {
        add('洗牌', function () {
          selected.clear();
          game.finishShowdown();
          startNextHand();
        });
      } else {
        add('下一手', function () {
          selected.clear();
          game.finishShowdown();
        });
      }
    } else if (s.phase === 'over') {
      add('再来一局（' + s.seatCount + ' 人）', function () {
        selected.clear();
        pendingFlips.clear();
        fullExchangeView = false;
        handRevealed = false;
        spreadCount = 0;
        justRevealed = false;
        arcMode = false;
        lastShuffleHand = 0;
        lastProfileHand = 0;
        game.newGame(s.seatCount);
      });
      add('重新组局', function () {
        selected.clear();
        pendingFlips.clear();
        fullExchangeView = false;
        handRevealed = false;
        spreadCount = 0;
        justRevealed = false;
        arcMode = false;
        lastShuffleHand = 0;
        lastProfileHand = 0;
        game.newGame(5);
      });
    }
  }

  function renderLog(s) {
    const box = document.getElementById('log');
    box.innerHTML = '';
    for (const line of s.logs) box.appendChild(el('div', null, line));
    box.scrollTop = box.scrollHeight;
  }

  /* ---------- 测试菜单 ---------- */

  function renderTestStatus(s) {
    const box = document.getElementById('testStatus');
    if (!box) return;
    const names = {
      setup: '组局', idle: '待发牌', dealing: '发牌中', peek: '看牌',
      betting: '下注', draw: '换牌', showdown: '摊牌', over: '结束',
    };
    box.textContent = '阶段: ' + (names[s.phase] || s.phase) +
      ' | 第 ' + (s.handNumber || 0) + ' 手' +
      ' | 你 ' + (s.seats[0] ? s.seats[0].chips : '-') +
      ' | 底池 ' + s.pot;
  }

  function renderTestButtons() {
    const speed = document.getElementById('testSpeed');
    if (speed) speed.textContent = '速度 ×' + speedFactor;
    const auto = document.getElementById('testAutoPlay');
    if (auto) auto.textContent = 'AI 托管：' + (autoPlayEnabled ? '开' : '关');
    const fullAuto = document.getElementById('testFullAuto');
    if (fullAuto) fullAuto.textContent = '全自动：' + (fullAutoEnabled ? '开' : '关');
    const oppSelect = document.getElementById('testOppSeat');
    if (oppSelect) {
      const state = game.getState();
      [...oppSelect.options].forEach(function (option) {
        const seat = game.seats[Number(option.value)];
        option.disabled = !seat;
        option.textContent = '对手' + option.value +
          (seat ? ' · ' + seat.chips : '（未入座）');
      });
      if (oppSelect.selectedOptions[0] && oppSelect.selectedOptions[0].disabled) {
        const first = [...oppSelect.options].find(function (option) { return !option.disabled; });
        if (first) oppSelect.value = first.value;
      }
    }
  }

  /* AI 托管：通过真实 UI 点击/滑动推进，保留动画 */
  const AUTO_STEP = FAST ? 40 : 380;

  function scheduleAutoPlay(s) {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    if (!autoPlayEnabled) {
      autoDrawPlan = [];
      autoDrawHand = -1;
      return;
    }
    if (s.phase === 'over') {
      if (fullAutoEnabled) {
        scheduleFullAutoRestart();
        return;
      }
      autoPlayEnabled = false;
      renderTestButtons();
      return;
    }
    queueAutoPlay();
  }

  function queueAutoPlay() {
    if (autoTimer) clearTimeout(autoTimer);
    autoTimer = setTimeout(autoTick, Math.max(30, AUTO_STEP / speedFactor));
  }

  function markAutoAction() {
    window.__autoUiActions = (window.__autoUiActions || 0) + 1;
  }

  function autoButton(text) {
    const btn = [...document.querySelectorAll('#buttons button')]
      .find(b => !b.disabled && b.textContent.includes(text));
    if (!btn) return false;
    btn.click();
    markAutoAction();
    return true;
  }

  function simulateHandPointer(type, dx) {
    const hand = document.getElementById('playerHand');
    if (!hand) return false;
    const r = hand.getBoundingClientRect();
    const options = {
      bubbles: true,
      clientX: r.left + r.width / 2 + (dx || 0),
      clientY: r.top + r.height / 2,
      pointerId: 71,
      pointerType: 'mouse',
      isPrimary: true,
      buttons: type === 'pointerup' ? 0 : 1,
    };
    try {
      hand.dispatchEvent(new PointerEvent(type, options));
      return true;
    } catch (err) {
      return false;
    }
  }

  function autoTapHand() {
    if (!simulateHandPointer('pointerdown', 0)) return false;
    simulateHandPointer('pointerup', 0);
    markAutoAction();
    return true;
  }

  function autoSwipeHand() {
    if (!simulateHandPointer('pointerdown', 0)) return false;
    simulateHandPointer('pointermove', 90);
    simulateHandPointer('pointerup', 90);
    markAutoAction();
    return true;
  }

  function autoClickPendingFlip() {
    const backs = [...document.querySelectorAll('#playerHand .slot.clickable')]
      .filter(s => s.querySelector('img[src*="card_back"]'));
    if (!backs.length) return false;
    backs[backs.length - 1].click();
    markAutoAction();
    return true;
  }

  function autoPlayDraw(st) {
    if (autoDrawHand !== st.handNumber) {
      autoDrawHand = st.handNumber;
      const flags = DrawPoker.aiDecideDraw(game.seats[0].hand);
      autoDrawPlan = flags.map((f, i) => (f ? i : -1)).filter(i => i >= 0);
      if (autoDrawPlan.length === 0) {
        autoButton('不换');
        return;
      }
      if (autoDrawPlan.length === 5 && autoButton('全换')) {
        autoDrawPlan = [];
        return;
      }
    }
    if (autoDrawPlan.length) {
      const idx = autoDrawPlan.shift();
      const slot = document.querySelectorAll('#playerHand .slot')[idx];
      if (slot) {
        slot.click();
        markAutoAction();
        return;
      }
    }
    if (!autoButton('换牌')) autoButton('不换');
  }

  function autoPlayBetting(st) {
    const seat = st.seats[0];
    const ev = DrawPoker.evaluate(seat.hand);
    const toCall = st.currentBet - seat.invested;
    const d = DrawPoker.aiDecision(ev, toCall, st.raises, st.maxRaises, Math.random);
    const chips = seat.chips;
    let label;
    if (st.currentBet === 0) {
      label = (d === 'raise' && chips >= st.bet) ? '下注' : 'Check';
    } else if (d === 'raise' && chips >= toCall + st.bet && st.raises < st.maxRaises) {
      label = '加注到';
    } else if (d === 'fold') {
      label = '弃牌';
    } else if (chips >= toCall) {
      label = '跟注';
    } else {
      label = '弃牌';
    }
    if (!autoButton(label)) autoButton('Check') || autoButton('跟注') || autoButton('弃牌');
  }

  function autoTick() {
    autoTimer = null;
    if (!autoPlayEnabled) return;
    const st = game.getState();
    if (st.phase === 'over') {
      if (fullAutoEnabled) {
        scheduleFullAutoRestart();
        return;
      }
      autoPlayEnabled = false;
      renderTestButtons();
      return;
    }
    if (replaceAnim && replaceAnim.active) {
      queueAutoPlay();
      return;
    }
    if (flipBusy) {
      queueAutoPlay();
      return;
    }
    if (st.phase === 'dealing') {
      queueAutoPlay();
      return;
    }
    if (st.phase === 'idle') {
      autoButton('发牌');
    } else if (st.phase === 'peek') {
      if (!handRevealed) autoTapHand();
      else if (spreadCount < 5) autoSwipeHand();
      else if (!arcMode) autoSwipeHand();
      else autoButton('开始下注');
    } else if (st.phase === 'betting') {
      if (fullExchangeView) {
        if (!handRevealed) autoTapHand();
        else if (spreadCount < 5) autoSwipeHand();
        else if (!arcMode) autoSwipeHand();
      } else if (pendingFlips.size > 0) {
        autoClickPendingFlip();
      } else if (st.actingSeat === 0) {
        autoPlayBetting(st);
      }
    } else if (st.phase === 'draw') {
      autoPlayDraw(st);
    } else if (st.phase === 'showdown') {
      if (!showdownState || showdownState.complete) autoButton('下一手');
    }
    if (autoPlayEnabled) queueAutoPlay();
  }

  function scheduleFullAutoRestart() {
    if (!fullAutoEnabled || fullAutoRestartTimer) return;
    fullAutoRestartTimer = setTimeout(function () {
      fullAutoRestartTimer = null;
      if (!fullAutoEnabled) return;
      selected.clear();
      pendingFlips.clear();
      fullExchangeView = false;
      handRevealed = false;
      spreadCount = 0;
      justRevealed = false;
      arcMode = false;
      discardPileCount = 0;
      game.newGame(5);
      autoDrawPlan = [];
      autoDrawHand = -1;
      renderTestButtons();
      render(game.getState());
    }, FAST ? 80 : 1800);
  }

  document.querySelectorAll('#setupButtons button').forEach(function (b) {
    b.onclick = function () {
      selected.clear();
      pendingFlips.clear();
      fullExchangeView = false;
      handRevealed = false;
      spreadCount = 0;
      justRevealed = false;
      arcMode = false;
      lastShuffleHand = 0;
      lastProfileHand = 0;
      game.newGame(Number(b.dataset.n));
    };
  });

  document.getElementById('autoSortBtn').onclick = function () {
    selected.clear();
    pendingFlips.clear();
    fullExchangeView = false;
    justRevealed = false;
    game.setAutoSortHand(!game.autoSortHand);
  };
  const logToggle = document.getElementById('logToggle');
  const logContent = document.getElementById('logContent');
  logToggle.onclick = function () {
    const opening = logContent.hidden;
    logContent.hidden = !opening;
    logToggle.textContent = (opening ? '▾' : '▸') + ' 牌局日志';
    logToggle.setAttribute('aria-expanded', opening ? 'true' : 'false');
  };

  renderSoundBtn();
  document.getElementById('soundBtn').onclick = function () {
    soundEnabled = !soundEnabled;
    renderSoundBtn();
  };

  document.getElementById('voiceBtn').onclick = function () {
    voiceEnabled = !voiceEnabled;
    applyVoiceSettings();
    saveVoiceSettings();
  };
  document.getElementById('voiceVolume').addEventListener('input', function () {
    voiceVolume = Number(this.value) / 100;
    applyVoiceSettings();
    saveVoiceSettings();
  });
  loadVoiceSettings();
  document.getElementById('handHintsBtn').onclick = function () {
    handHintsEnabled = !handHintsEnabled;
    renderHandHintsBtn();
    saveHandHintSettings();
    render(game.getState());
  };
  loadHandHintSettings();

  const fullscreenBtn = document.getElementById('fullscreenBtn');
  function renderFullscreenBtn() {
    const active = !!document.fullscreenElement;
    fullscreenBtn.textContent = active ? '退出全屏（F11）' : '全屏（F11）';
    fullscreenBtn.classList.toggle('on', active);
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (error) {
      // Electron 主进程仍可通过 F11 切换全屏。
    }
    renderFullscreenBtn();
  }
  fullscreenBtn.onclick = toggleFullscreen;
  document.addEventListener('fullscreenchange', renderFullscreenBtn);
  renderFullscreenBtn();

  function applyCardBack(key, persist) {
    const style = CARD_BACK_STYLES[key] || CARD_BACK_STYLES.blue;
    cardBackKey = CARD_BACK_STYLES[key] ? key : 'blue';
    document.documentElement.style.setProperty('--card-back-filter', 'none');
    if (cardBackDesign === 'classic') {
      document.documentElement.style.setProperty(
        '--card-back-image',
        'url("' + IMG_DIR + style.file + '")'
      );
      document.querySelectorAll('img.card-back-img').forEach(function (img) {
        img.src = IMG_DIR + style.file;
      });
    }
    document.documentElement.dataset.cardBack = cardBackKey;
    const label = document.getElementById('backColorLabel');
    if (label) label.textContent = style.label;
    document.querySelectorAll('.back-swatch').forEach(function (button) {
      const active = button.dataset.back === cardBackKey;
      button.classList.toggle('selected', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    window.__cardBackKey = cardBackKey;
    window.__cardBackColor = style.color;
    window.__cardBackChanges = (window.__cardBackChanges || 0) + 1;
    if (persist) {
      try {
        localStorage.setItem('five-card-draw-card-back', cardBackKey);
        localStorage.setItem('five-card-draw-card-back-color', style.color);
      } catch (err) { /* file:// */ }
    }
  }

  function applyCardBackDesign(key, persist) {
    const design = CARD_BACK_DESIGNS[key] || CARD_BACK_DESIGNS.classic;
    cardBackDesign = CARD_BACK_DESIGNS[key] ? key : 'classic';
    const colorStyle = CARD_BACK_STYLES[cardBackKey] || CARD_BACK_STYLES.blue;
    const file = cardBackDesign === 'ornate' ? design.file : colorStyle.file;
    document.documentElement.style.setProperty(
      '--card-back-image',
      'url("' + IMG_DIR + file + '")'
    );
    document.documentElement.style.setProperty('--card-back-filter', 'none');
    document.documentElement.dataset.cardBackDesign = cardBackDesign;
    const label = document.getElementById('backDesignLabel');
    if (label) label.textContent = design.label;
    document.querySelectorAll('.back-design-button').forEach(function (button) {
      const active = button.dataset.design === cardBackDesign;
      button.classList.toggle('selected', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('img.card-back-img').forEach(function (img) {
      img.src = IMG_DIR + file;
    });
    window.__cardBackDesign = cardBackDesign;
    window.__cardBackFile = file;
    window.__cardBackDesignChanges =
      (window.__cardBackDesignChanges || 0) + 1;
    if (persist) {
      try {
        localStorage.setItem('five-card-draw-card-back-design', cardBackDesign);
      } catch (err) { /* file:// 或其他禁用存储的环境 */ }
    }
  }

  document.querySelectorAll('.back-swatch').forEach(function (button) {
    button.onclick = function () {
      applyCardBack(button.dataset.back, true);
    };
  });
  document.querySelectorAll('.back-design-button').forEach(function (button) {
    button.onclick = function () {
      applyCardBackDesign(button.dataset.design, true);
    };
  });

  let savedCardBack = 'blue';
  try {
    const savedColor = localStorage.getItem('five-card-draw-card-back-color');
    const styleKeyByColor = {
      navy: 'blue',
      oxblood: 'burgundy',
      forest: 'green',
      graphite: 'charcoal',
    };
    savedCardBack = styleKeyByColor[savedColor] ||
      localStorage.getItem('five-card-draw-card-back') ||
      'blue';
  } catch (err) { /* file:// 或其他禁用存储的环境继续使用默认值 */ }
  applyCardBack(savedCardBack, false);
  let savedCardBackDesign = 'classic';
  try {
    savedCardBackDesign =
      localStorage.getItem('five-card-draw-card-back-design') || 'classic';
  } catch (err) { /* file:// 或其他禁用存储的环境继续使用默认值 */ }
  applyCardBackDesign(savedCardBackDesign, false);

  const frameRateSelect = document.getElementById('frameRateSelect');
  let savedFrameRate = 60;
  try {
    savedFrameRate = Number(
      localStorage.getItem('night-card-room-frame-rate')
    ) || 60;
  } catch (err) { /* 本地存储不可用时保持 60 FPS */ }
  if (window.CasinoFrameRate) {
    savedFrameRate = window.CasinoFrameRate.set(savedFrameRate);
  }
  frameRateSelect.value = String(savedFrameRate);
  frameRateSelect.addEventListener('change', function () {
    const value = window.CasinoFrameRate ?
      window.CasinoFrameRate.set(this.value) : Number(this.value);
    this.value = String(value);
    try {
      localStorage.setItem('night-card-room-frame-rate', String(value));
    } catch (err) { /* 忽略本地存储限制 */ }
  });

  const settingsBtn = document.getElementById('settingsBtn');
  const settingsPanel = document.getElementById('settingsPanel');
  settingsBtn.onclick = function () {
    const opening = settingsPanel.style.display === 'none';
    settingsPanel.style.display = opening ? 'block' : 'none';
    settingsBtn.classList.toggle('on', opening);
    settingsBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
    if (opening) {
      const testPanel = document.getElementById('testPanel');
      const testButton = document.getElementById('testMenuBtn');
      testPanel.style.display = 'none';
      testButton.classList.remove('on');
      testButton.textContent = '测试菜单';
    }
  };

  document.getElementById('bgmVolume').addEventListener('input', function () {
    bgmVolume = Number(this.value) / 100;
    applyBgmSettings();
    saveBgmSettings();
  });
  document.getElementById('masterVolume').addEventListener('input', function () {
    masterVolume = Number(this.value) / 100;
    applyBgmSettings();
    saveBgmSettings();
  });
  document.getElementById('bgmToggle').onclick = function () {
    bgmEnabled = !bgmEnabled;
    applyBgmSettings();
    saveBgmSettings();
  };
  loadBgmSettings();
  document.addEventListener('pointerdown', function () {
    if (bgmEnabled && bgmAudio && bgmAudio.paused) applyBgmSettings();
  }, { once: true });

  /* 测试菜单交互 */
  document.getElementById('testMenuBtn').onclick = function () {
    const panel = document.getElementById('testPanel');
    const opening = panel.style.display === 'none';
    panel.style.display = opening ? 'block' : 'none';
    this.classList.toggle('on', opening);
    this.textContent = opening ? '收起测试菜单' : '测试菜单';
    if (opening) {
      settingsPanel.style.display = 'none';
      settingsBtn.classList.remove('on');
      settingsBtn.setAttribute('aria-expanded', 'false');
    }
    renderTestStatus(game.getState());
    renderTestButtons();
  };

  document.getElementById('testAddChips').onclick = function () {
    if (game.seats.length) game.addChips(0, 500);
  };

  document.getElementById('testSlotVideo').onclick = async function () {
    const status = document.getElementById('testStatus');
    if (!window.CasinoLoader ||
        typeof window.CasinoLoader.showRealtime !== 'function') {
      status.textContent = '实时老虎机渲染器不可用';
      return;
    }
    status.textContent = '正在实时渲染老虎机…';
    await window.CasinoLoader.showRealtime({
      admin: true,
      engine: document.getElementById('testSlotEngine').value,
    });
    status.textContent = '老虎机实时渲染完成';
  };

  document.getElementById('testAddOppChips').onclick = function () {
    const select = document.getElementById('testOppSeat');
    const seat = Number(select.value);
    if (game.seats[seat]) game.addChips(seat, 500);
  };

  document.getElementById('testSkipPeek').onclick = function () {
    if (game.phase !== 'peek') return;
    handRevealed = true;
    spreadCount = 5;
    arcMode = true;
    justRevealed = false;
    game.startBetting();
  };

  document.getElementById('testSpeed').onclick = function () {
    speedIndex = (speedIndex + 1) % SPEED_STEPS.length;
    speedFactor = SPEED_STEPS[speedIndex];
    renderTestButtons();
    render(game.getState());
  };

  document.getElementById('testAutoPlay').onclick = function () {
    autoPlayEnabled = !autoPlayEnabled;
    if (autoPlayEnabled) fullAutoEnabled = false;
    renderTestButtons();
    if (autoPlayEnabled) render(game.getState());
    else {
      autoDrawPlan = [];
      autoDrawHand = -1;
      if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    }
  };

  document.getElementById('testFullAuto').onclick = function () {
    fullAutoEnabled = !fullAutoEnabled;
    autoPlayEnabled = fullAutoEnabled;
    if (fullAutoRestartTimer) {
      clearTimeout(fullAutoRestartTimer);
      fullAutoRestartTimer = null;
    }
    renderTestButtons();
    if (autoPlayEnabled) render(game.getState());
    else {
      autoDrawPlan = [];
      autoDrawHand = -1;
      if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    }
  };

  document.getElementById('testReset').onclick = function () {
    autoPlayEnabled = false;
    fullAutoEnabled = false;
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    if (fullAutoRestartTimer) {
      clearTimeout(fullAutoRestartTimer);
      fullAutoRestartTimer = null;
    }
    selected.clear();
    pendingFlips.clear();
    handRevealed = false;
    spreadCount = 0;
    justRevealed = false;
    arcMode = false;
    lastShuffleHand = 0;
    lastProfileHand = 0;
    renderTestButtons();
    game.newGame(5);
  };

  /* 点击翻正全部手牌；滑动开扇，每次展开下一张 */
  const handBox = document.getElementById('playerHand');
  let drag = null;
  handBox.addEventListener('pointerdown', function (e) {
    if (game.phase !== 'peek' && !fullExchangeView) return;
    e.preventDefault();
    drag = { x: e.clientX, y: e.clientY, used: false };
    handBox.classList.add('dragging');
    if (handBox.setPointerCapture) {
      try { handBox.setPointerCapture(e.pointerId); } catch (err) { /* 合成手势 */ }
    }
  });
  handBox.addEventListener('pointermove', function (e) {
    if (!drag || (game.phase !== 'peek' && !fullExchangeView) || drag.used) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 34) {
      drag.used = true;
      if (!handRevealed) revealHand();
      else if (spreadCount < 5) spreadNextCard();
      else if (!arcMode) {
        const now = performance.now();
        if (now - lastHandSwipeAt < (FAST ? 50 : 280)) return;
        lastHandSwipeAt = now;
        arcMode = true;
        animateArc();
        if (fullExchangeView) {
          fullExchangeView = false;
          window.__fullExchangeArcViews = (window.__fullExchangeArcViews || 0) + 1;
          render(game.getState());
        } else {
          updatePeekUI();
        }
      }
    }
  });
  function endDrag() {
    if (!drag) return;
    // 单击只负责翻正全部手牌；之后靠滑动开扇
    if (!drag.used && !handRevealed) revealHand();
    drag = null;
    handBox.classList.remove('dragging');
  }
  handBox.addEventListener('pointerup', endDrag);
  handBox.addEventListener('pointercancel', endDrag);
  handBox.addEventListener('dragstart', function (e) { e.preventDefault(); });

  /* 酒杯互动：只做手绘空杯的啜饮动画，不影响牌局。 */
  const drinkEl = document.getElementById('drink');
  const drinkLabel = document.getElementById('drinkLabel');
  let drinkBusy = false;
  let drinkCooldownUntil = 0;

  function drinkAction() {
    const now = Date.now();
    if (drinkBusy || now < drinkCooldownUntil) return;
    drinkBusy = true;
    drinkCooldownUntil = now + 2500;
    playDrinkSound();
    window.__drinkSips = (window.__drinkSips || 0) + 1;
    drinkLabel.textContent = '喝一口…';
    drinkEl.classList.add('drinking');
    setTimeout(function () {
      drinkEl.classList.remove('drinking');
      drinkBusy = false;
      drinkLabel.textContent = '冷却中…';
      setTimeout(function () {
        if (Date.now() >= drinkCooldownUntil) drinkLabel.textContent = '再喝一口';
      }, Math.max(0, drinkCooldownUntil - Date.now()));
    }, 880);
  }

  drinkEl.addEventListener('click', drinkAction);

  /* 抽烟互动：取烟 → 移到烟灰缸 → 点燃冒烟 → 留下烟蒂。 */
  const smokingSet = document.getElementById('smokingSet');
  const smokeLabel = document.getElementById('smokeLabel');
  const smokingButts = document.getElementById('smokingButts');
  let smokingBusy = false;
  let recentSmokeCompletions = [];
  let smokeCoughCooldownUntil = 0;

  function maybeCoughAfterSmoking() {
    const now = Date.now();
    recentSmokeCompletions = recentSmokeCompletions
      .filter(timestamp => now - timestamp <= 45000);
    recentSmokeCompletions.push(now);
    if (recentSmokeCompletions.length < 3 || now < smokeCoughCooldownUntil) return;
    recentSmokeCompletions = [];
    smokeCoughCooldownUntil = now + 90000;
    window.__coughTriggers = (window.__coughTriggers || 0) + 1;
    playCoughSound();
  }

  function addSmokedButt() {
    if (!smokingButts) return;
    if (smokingButts.children.length >= 5) smokingButts.firstChild.remove();
    const butt = el('span', 'smoked-butt');
    butt.style.left = Math.round(Math.random() * 30) + 'px';
    butt.style.top = Math.round(Math.random() * 9) + 'px';
    butt.style.setProperty('--butt-rot', Math.round(-16 + Math.random() * 32) + 'deg');
    smokingButts.appendChild(butt);
  }

  function smokeAction() {
    if (!smokingSet || smokingBusy) return;
    smokingBusy = true;
    window.__smokeStarts = (window.__smokeStarts || 0) + 1;
    smokingSet.classList.remove('active', 'lit');
    void smokingSet.offsetWidth;
    smokingSet.classList.add('drawing');
    smokeLabel.textContent = '取一支…';

    setTimeout(function () {
      smokingSet.classList.remove('drawing');
      smokingSet.classList.add('active');
      smokeLabel.textContent = '移向烟灰缸…';
    }, FAST ? 70 : 520);

    setTimeout(function () {
      smokingSet.classList.add('lit');
      smokeLabel.textContent = '抽烟中…';
      playLighterSound();
    }, FAST ? 150 : 1050);

    setTimeout(function () {
      playSmokeSound();
    }, FAST ? 320 : 1400);

    setTimeout(function () {
      smokingSet.classList.remove('active', 'lit', 'drawing');
      addSmokedButt();
      window.__smokeCount = (window.__smokeCount || 0) + 1;
      maybeCoughAfterSmoking();
      smokeLabel.textContent = '抽完了';
      setTimeout(function () {
        smokeLabel.textContent = '再来一支';
        smokingBusy = false;
      }, FAST ? 130 : 1200);
    }, FAST ? 760 : 5500);
  }

  if (smokingSet) {
    smokingSet.addEventListener('click', smokeAction);
    smokingSet.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        smokeAction();
      }
    });
  }

  window.addEventListener('resize', function () {
    renderDealerBuck(game.getState());
  });

  // 默认直接开 5 人桌，无需先选择人数
  game.newGame(5);
})();
