/* 统一屏蔽网页浏览器的默认行为；输入框和日志仍允许正常选中/右键。 */
(function () {
  'use strict';

  const FRAME_RATE_SETTING_KEY = 'night-card-room-frame-rate';
  const FRAME_RATE_OPTIONS = [30, 60, 120];
  const nativeRequestAnimationFrame =
    window.requestAnimationFrame.bind(window);
  const nativeCancelAnimationFrame =
    window.cancelAnimationFrame.bind(window);
  let targetFrameRate = 60;
  let nextAnimationId = 0;
  let nativeFrameHandle = null;
  let lastFrameTime = -Infinity;
  const animationQueue = [];

  function normalizeFrameRate(value) {
    const fps = Number(value);
    return FRAME_RATE_OPTIONS.includes(fps) ? fps : 60;
  }

  function runAnimationFrame(timestamp) {
    nativeFrameHandle = null;
    if (!animationQueue.length) return;
    const interval = 1000 / targetFrameRate;
    if (lastFrameTime === -Infinity) lastFrameTime = timestamp - interval;
    if (timestamp - lastFrameTime + .25 >= interval) {
      const batch = animationQueue.splice(0);
      lastFrameTime = timestamp;
      batch.forEach(item => {
        try {
          item.callback(timestamp);
        } catch (error) {
          window.setTimeout(() => { throw error; }, 0);
        }
      });
    }
    if (animationQueue.length) {
      nativeFrameHandle = nativeRequestAnimationFrame(runAnimationFrame);
    }
  }

  function requestFrame(callback) {
    if (typeof callback !== 'function') {
      throw new TypeError('requestAnimationFrame callback must be a function');
    }
    const id = ++nextAnimationId;
    animationQueue.push({ id, callback });
    if (nativeFrameHandle == null) {
      nativeFrameHandle = nativeRequestAnimationFrame(runAnimationFrame);
    }
    return id;
  }

  function cancelFrame(id) {
    const index = animationQueue.findIndex(item => item.id === id);
    if (index >= 0) animationQueue.splice(index, 1);
    if (!animationQueue.length && nativeFrameHandle != null) {
      nativeCancelAnimationFrame(nativeFrameHandle);
      nativeFrameHandle = null;
    }
  }

  function setFrameRate(value) {
    targetFrameRate = normalizeFrameRate(value);
    lastFrameTime = -Infinity;
    document.documentElement.dataset.renderFps = String(targetFrameRate);
    return targetFrameRate;
  }

  window.requestAnimationFrame = requestFrame;
  window.cancelAnimationFrame = cancelFrame;
  window.CasinoFrameRate = {
    key: FRAME_RATE_SETTING_KEY,
    options: FRAME_RATE_OPTIONS.slice(),
    get() {
      return targetFrameRate;
    },
    set: setFrameRate,
  };

  const APP_VERSION = '0.3.0';
  const UID_LEDGER_KEY = 'night-card-room-uid-ledger';
  const PLAYER_WATERMARK_UID_KEY = 'night-card-room-player-watermark-uid';
  let cachedPlayerWatermarkUid = null;

  function randomUid(prefix) {
    const random = window.crypto &&
      typeof window.crypto.randomUUID === 'function' ?
      window.crypto.randomUUID().replace(/-/g, '').slice(0, 16) :
      Array.from({ length: 4 }, () =>
        Math.random().toString(16).slice(2, 6)).join('');
    return String(prefix || 'UID').toUpperCase() + '-' + random.toUpperCase();
  }

  function readUidLedger() {
    try {
      const parsed = JSON.parse(
        window.localStorage.getItem(UID_LEDGER_KEY) || '[]'
      );
      return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
    } catch (error) {
      return [];
    }
  }

  function rememberIssuedUid(uid) {
    try {
      const ledger = readUidLedger();
      ledger.push(uid);
      window.localStorage.setItem(
        UID_LEDGER_KEY, JSON.stringify(ledger.slice(-1000))
      );
    } catch (error) { /* 本地存储不可用时仍由当前 Set 防碰撞 */ }
  }

  function isUidUnique(uid, seen) {
    const value = String(uid || '');
    if (!value) return false;
    if (seen && typeof seen.has === 'function' && seen.has(value)) {
      return false;
    }
    return !readUidLedger().includes(value);
  }

  function createUniqueUid(prefix, seen) {
    const activeSeen = seen && typeof seen.add === 'function' ?
      seen : new Set();
    for (let attempt = 0; attempt < 16; attempt++) {
      const uid = randomUid(prefix);
      if (!isUidUnique(uid, activeSeen)) continue;
      activeSeen.add(uid);
      rememberIssuedUid(uid);
      return uid;
    }
    throw new Error('无法签发唯一玩家 UID');
  }

  function playerWatermarkUid() {
    if (cachedPlayerWatermarkUid) return cachedPlayerWatermarkUid;
    try {
      const saved = window.localStorage.getItem(PLAYER_WATERMARK_UID_KEY);
      if (saved && /^PUID-[A-F0-9]{16}$/.test(saved)) {
        cachedPlayerWatermarkUid = saved;
        if (!readUidLedger().includes(saved)) rememberIssuedUid(saved);
        return saved;
      }
      const uid = createUniqueUid('PUID', new Set());
      window.localStorage.setItem(PLAYER_WATERMARK_UID_KEY, uid);
      cachedPlayerWatermarkUid = uid;
      return uid;
    } catch (error) {
      cachedPlayerWatermarkUid = createUniqueUid('PUID', new Set());
      return cachedPlayerWatermarkUid;
    }
  }

  window.CasinoAppVersion = APP_VERSION;
  window.CasinoIdentity = {
    create: randomUid,
    key: UID_LEDGER_KEY,
    playerKey: PLAYER_WATERMARK_UID_KEY,
    isUnique: isUidUnique,
    createUnique: createUniqueUid,
    playerUid: playerWatermarkUid,
    short(uid, length) {
      const text = String(uid || '');
      const max = Math.max(6, Number(length) || 19);
      if (text.length <= max) return text;
      return text.slice(0, max) + '…';
    },
  };

  const desktopScriptUrl = document.currentScript &&
    document.currentScript.src;
  const ALLOW_SELECT = [
    'input', 'textarea', '[contenteditable="true"]',
    '.casino-log-list', '[data-allow-select]',
  ].join(',');

  function isAllowed(target) {
    return !!(target && target.closest && target.closest(ALLOW_SELECT));
  }

  function block(event) {
    event.preventDefault();
    return false;
  }

  function confirmDialog(message, options) {
    const opts = options || {};
    return new Promise(resolve => {
      const modal = document.createElement('div');
      modal.className = 'desktop-confirm-modal';
      const panel = document.createElement('section');
      panel.className = 'desktop-confirm-panel';
      panel.setAttribute('role', 'alertdialog');
      panel.setAttribute('aria-modal', 'true');
      const text = document.createElement('p');
      text.className = 'desktop-confirm-message';
      text.textContent = String(message || '');
      const actions = document.createElement('div');
      actions.className = 'desktop-confirm-actions';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'desktop-confirm-cancel';
      cancel.textContent = opts.cancelLabel || '取消';
      const accept = document.createElement('button');
      accept.type = 'button';
      accept.className = 'desktop-confirm-accept';
      accept.textContent = opts.confirmLabel || '确认';
      actions.appendChild(cancel);
      actions.appendChild(accept);
      panel.appendChild(text);
      panel.appendChild(actions);
      modal.appendChild(panel);
      document.body.appendChild(modal);

      function finish(value) {
        document.removeEventListener('keydown', onKeyDown, true);
        modal.remove();
        resolve(value);
      }
      function onKeyDown(event) {
        if (event.key === 'Escape') {
          event.preventDefault();
          finish(false);
        } else if (event.key === 'Enter') {
          event.preventDefault();
          finish(true);
        }
      }
      cancel.addEventListener('click', () => finish(false));
      accept.addEventListener('click', () => finish(true));
      modal.addEventListener('click', event => {
        if (event.target === modal) finish(false);
      });
      document.addEventListener('keydown', onKeyDown, true);
      accept.focus();
    });
  }

  document.documentElement.classList.add('desktop-shell');

  /*
   * 加载层使用 Canvas 绘制三轴牌轮，避免 52 张牌重复生成大量 DOM。
   * 三个转轮依次停止，使用标准 52 张牌池，不接入任何经济系统。
   */
  const SLOT_LOADER_FADE_MS = 260;
  const SLOT_REEL_STOP_MS = [1500, 2100, 4300];
  // 第三轴 4.3 秒停止后保留约 1.5 秒，让玩家看清三张结果牌。
  const SLOT_LOADER_FINISH_MS = 5800;
  const SLOT_RANKS = [
    'A', '2', '3', '4', '5', '6', '7',
    '8', '9', '10', 'J', 'Q', 'K',
  ];
  const SLOT_SUITS = [
    { suit: '♠', code: 'S' },
    { suit: '♥', code: 'H' },
    { suit: '♦', code: 'D' },
    { suit: '♣', code: 'C' },
  ];
  const SLOT_SYMBOLS = SLOT_SUITS.flatMap(suit =>
    SLOT_RANKS.map(rank => ({
      rank,
      suit: suit.suit,
      code: rank + suit.code,
    }))
  );
  let slotLoader = null;
  let slotRealtimeTimer = null;
  let slotRealtimeAnimations = [];
  let slotLoaderPromise = null;
  let slotLoaderResolve = null;
  let slotLoaderReelTimers = [];
  let slotLoaderFinishTimer = null;
  let slotLoaderSoundPlayedAt = 0;
  let slotLoaderTickTimer = null;
  let slotLoaderTickPool = [];
  let slotLoaderTickPoolIndex = 0;

  function slotWinVolume() {
    /* 加载层播放在进入牌桌前，读取当前档案的总音量；失败时保持默认音量。 */
    let raw = null;
    try {
      if (window.CasinoProfiles &&
          typeof window.CasinoProfiles.getSetting === 'function') {
        raw = window.CasinoProfiles.getSetting(
          'five-card-draw-master-volume', 1);
      } else {
        raw = window.localStorage.getItem('five-card-draw-master-volume');
      }
    } catch (error) { /* 本地存储不可用时使用默认音量 */ }
    const value = Number(raw);
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
  }

  function playSlotWinSound() {
    /* 老虎机停轮并进入淡出时播放玩家赢钱声，作为“入座成功”的奖励反馈。 */
    if (window.__SLOT_LOADER_PREVIEW_MUTED__ === true) return;
    const now = Date.now();
    if (now - slotLoaderSoundPlayedAt < 1000) return;
    slotLoaderSoundPlayedAt = now;
    window.__slotLoaderWinSoundPlays =
      (window.__slotLoaderWinSoundPlays || 0) + 1;
    window.__slotLoaderWinSoundPlayedAt = now;
    try {
      const source = new URL(
        '../../assets/audio/win-cashier.mp3',
        desktopScriptUrl || window.location.href
      ).href;
      const audio = new Audio(source);
      audio.volume = .72 * slotWinVolume();
      audio.playbackRate = 1;
      window.__slotLoaderWinSoundSource = source;
      const play = audio.play();
      if (play && play.catch) play.catch(() => {});
    } catch (error) { /* 自动播放受限时不影响进入牌桌 */ }
  }

  function stopSlotLoaderTicks() {
    if (slotLoaderTickTimer) {
      window.clearTimeout(slotLoaderTickTimer);
      slotLoaderTickTimer = null;
    }
    if (window.__slotLoaderTickStartedAt) {
      window.__slotLoaderTickStoppedAt = Date.now();
    }
  }

  function playSlotLoaderTick(progress) {
    if (window.__SLOT_LOADER_PREVIEW_MUTED__ === true) return;
    try {
      if (!slotLoaderTickPool.length) {
        const source = new URL(
          '../../assets/audio/slot-ticker.wav',
          desktopScriptUrl || window.location.href
        ).href;
        // 80ms 单齿音只需要 3 个播放器，避免转动时反复创建音频对象。
        slotLoaderTickPool = Array.from({ length: 3 }, () => {
          const player = new Audio(source);
          player.preload = 'auto';
          return player;
        });
      }
      const audio = slotLoaderTickPool[
        slotLoaderTickPoolIndex++ % slotLoaderTickPool.length
      ];
      if (!audio.paused) audio.pause();
      audio.currentTime = 0;
      audio.volume = Math.max(0,
        (.36 - progress * .07) * slotWinVolume());
      audio.playbackRate = .98 + Math.random() * .04;
      window.__slotLoaderTickSource = audio.src;
      const play = audio.play();
      if (play && play.catch) play.catch(() => {});
    } catch (error) { /* 音效失败不影响转轮 */ }
  }

  function randomSlotSymbol() {
    const values = new Uint32Array(1);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(values);
      return SLOT_SYMBOLS[values[0] % SLOT_SYMBOLS.length];
    }
    return SLOT_SYMBOLS[
      Math.floor(Math.random() * SLOT_SYMBOLS.length)
    ];
  }

  function slotCardSource(symbol) {
    return new URL(
      '../../assets/cards/' + symbol.code + '.png',
      desktopScriptUrl
    ).href;
  }

  function slotCardImage(symbol) {
    return '<img class="desktop-slot-loader__card" src="' +
      slotCardSource(symbol) + '" alt="" draggable="false">';
  }

  function slotReel(index, engine) {
    const shift = (index * 11) % SLOT_SYMBOLS.length;
    const ordered = SLOT_SYMBOLS.slice(shift)
      .concat(SLOT_SYMBOLS.slice(0, shift));
    if (engine === 'canvas') {
      return '<div class="desktop-slot-loader__reel" ' +
        'data-reel="' + index + '">' +
          '<canvas class="desktop-slot-loader__reel-canvas" ' +
            'width="200" height="236" aria-hidden="true"></canvas>' +
        '</div>';
    }
    const cards = ordered.concat(ordered).map(symbol =>
      '<span class="desktop-slot-loader__symbol" data-symbol="' +
        symbol.rank + symbol.suit + '">' +
        slotCardImage(symbol) +
      '</span>').join('');
    return '<div class="desktop-slot-loader__reel" ' +
      'data-reel="' + index + '">' +
        '<div class="desktop-slot-loader__reel-track">' + cards + '</div>' +
      '</div>';
  }

  function loadSlotCards() {
    window.__slotLoaderCardsLoaded = 0;
    return Promise.all(SLOT_SYMBOLS.map(symbol => new Promise(resolve => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => {
        window.__slotLoaderCardsLoaded += 1;
        resolve(image);
      };
      image.onerror = () => resolve(null);
      image.src = slotCardSource(symbol);
    })));
  }

  function createSlotLoader(options) {
    const opts = options || {};
    const engine = ['dom', 'canvas', 'web'].includes(opts.engine) ?
      opts.engine : 'dom';
    const node = document.createElement('section');
    node.className = 'desktop-slot-loader';
    node.classList.toggle('casino-force-motion', opts.forceMotion === true);
    node.dataset.animationEngine = engine;
    node.setAttribute('role', 'status');
    node.setAttribute('aria-live', 'polite');
    node.setAttribute('aria-label', '牌桌加载中');
    node.innerHTML =
      '<div class="desktop-slot-loader__ambient"></div>' +
      '<div class="desktop-slot-loader__machine">' +
        '<div class="desktop-slot-loader__crown">' +
          '<i></i><i></i><i></i><i></i><i></i>' +
          '<span>KING OF DIAMONDS</span>' +
          '<i></i><i></i><i></i><i></i><i></i>' +
        '</div>' +
        '<div class="desktop-slot-loader__window">' +
          slotReel(0, engine) + slotReel(1, engine) +
          slotReel(2, engine) +
          '<div class="desktop-slot-loader__result" aria-hidden="true">' +
            '<span></span><span></span><span></span>' +
          '</div>' +
        '</div>' +
        '<div class="desktop-slot-loader__console">' +
          '<span class="desktop-slot-loader__mark">K♦</span>' +
          '<span class="desktop-slot-loader__status">' +
            '<span class="desktop-slot-loader__status-text">' +
              '正在布置牌桌' +
            '</span>' +
            '<span class="desktop-slot-loader__dots">' +
              '<i></i><i></i><i></i>' +
            '</span>' +
          '</span>' +
        '</div>' +
        '<div class="desktop-slot-loader__lever" aria-hidden="true">' +
          '<i class="desktop-slot-loader__lever-stem"></i>' +
          '<i class="desktop-slot-loader__lever-knob"></i>' +
        '</div>' +
      '</div>';
    return node;
  }

  function rollSlotResult(forceTripleK) {
    if (!slotLoader) return [];
    const forcedKing = SLOT_SYMBOLS.find(symbol =>
      symbol.rank === 'K' && symbol.suit === '♦');
    const cells = [...slotLoader.querySelectorAll(
      '.desktop-slot-loader__result span'
    )];
    const result = cells.map(cell => {
      const symbol = forceTripleK ? forcedKing : randomSlotSymbol();
      cell.dataset.symbol = symbol.rank + symbol.suit;
      cell.innerHTML = slotCardImage(symbol);
      return symbol.rank + symbol.suit;
    });
    window.__slotLoaderResult = result;
    return result;
  }

  function finishSlotLoader() {
    if (!slotLoader || !slotLoader.isConnected) return;
    const node = slotLoader;
    slotLoader = null;
    const resolve = slotLoaderResolve;
    slotLoaderPromise = null;
    slotLoaderResolve = null;
    slotLoaderReelTimers.forEach(timer => window.clearTimeout(timer));
    slotLoaderReelTimers = [];
    window.clearTimeout(slotLoaderFinishTimer);
    window.clearInterval(slotRealtimeTimer);
    slotRealtimeAnimations.forEach(animation => animation.cancel());
    slotRealtimeAnimations = [];
    stopSlotLoaderTicks();
    node.classList.add('is-finished');
    playSlotWinSound();
    window.setTimeout(() => {
      node.remove();
      if (resolve) resolve();
    }, SLOT_LOADER_FADE_MS + 40);
  }

  function showSlotLoader(options) {
    const opts = options || {};
    if (window.__SMOKE__ || !document.body) return Promise.resolve();
    if (slotLoader && slotLoader.isConnected) return slotLoaderPromise;
    slotLoaderPromise = new Promise(resolve => {
      slotLoaderResolve = resolve;
    });
    slotLoader = createSlotLoader(opts);
    slotLoader.classList.add('is-visible');
    document.body.appendChild(slotLoader);

    const engine = slotLoader.dataset.animationEngine || 'dom';
    const reels = [...slotLoader.querySelectorAll(
      '.desktop-slot-loader__reel'
    )];
    const tracks = [...slotLoader.querySelectorAll(
      '.desktop-slot-loader__reel-track'
    )];
    const canvases = [...slotLoader.querySelectorAll(
      '.desktop-slot-loader__reel-canvas'
    )];
    const contexts = canvases.map(canvas => canvas.getContext('2d', {
      alpha: true,
      desynchronized: true,
    }));
    const resultCells = [...slotLoader.querySelectorAll(
      '.desktop-slot-loader__result span'
    )];
    const stopped = [false, false, false];
    window.__slotLoaderStopOrder = [];
    window.__slotLoaderSettledAt = 0;
    window.__slotLoaderStartedAt = 0;
    window.__slotLoaderTickPlays = 0;
    window.__slotLoaderTickStartedAt = 0;
    window.__slotLoaderTickStoppedAt = 0;
    window.__slotLoaderResultMotionFrames = [0, 0, 0];
    window.__realtimeSlotEngine = engine;
    window.__slotLoaderAdminEasterEgg = opts.admin === true;
    window.__slotLoaderDeck = SLOT_SYMBOLS.map(
      symbol => symbol.rank + symbol.suit
    );
    rollSlotResult(opts.admin === true);

    function drawCurvedCard(context, image, cardWidth, y) {
      const slices = 12;
      const sourceSlice = image.height / slices;
      for (let slice = 0; slice < slices; slice++) {
        const local = slice / (slices - 1) - .5;
        const widthScale = 1 - .065 * local * local;
        const destinationWidth = cardWidth * widthScale;
        context.drawImage(
          image,
          0,
          slice * sourceSlice,
          image.width,
          sourceSlice + 1,
          (200 - destinationWidth) / 2,
          y + slice * 212 / slices,
          destinationWidth,
          212 / slices + .6
        );
      }
    }

    function drawReel(index, elapsed) {
      if (engine === 'web') return;
      if (stopped[index]) return;
      const cycle = SLOT_SYMBOLS.length * 118;
      const speeds = [.72, -.78, .66];
      const rawOffset = elapsed * speeds[index] + index * 74;
      const offset = ((rawOffset % cycle) + cycle) % cycle;
      window.__slotLoaderReelOffsets[index] = offset;
      tracks[index].style.transform = 'translate3d(0, ' +
        (-offset).toFixed(2) + 'px, 0)';
    }

    function drawCanvasReel(index, images, elapsed) {
      if (stopped[index]) return;
      const canvas = canvases[index];
      const context = contexts[index];
      if (!canvas || !context) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      const shift = (index * 11) % SLOT_SYMBOLS.length;
      const ordered = SLOT_SYMBOLS.slice(shift)
        .concat(SLOT_SYMBOLS.slice(0, shift));
      const cycle = 236 * ordered.length;
      const speeds = [.72, -.78, .66];
      const rawOffset = elapsed * speeds[index] + index * 148;
      const offset = ((rawOffset % cycle) + cycle) % cycle;
      const baseIndex = Math.floor(offset / 236);
      const partial = offset - baseIndex * 236;
      window.__slotLoaderReelOffsets[index] = offset;
      for (let lane = -1; lane <= 2; lane++) {
        const symbolIndex = (
          baseIndex + lane + ordered.length
        ) % ordered.length;
        const image = images[
          SLOT_SYMBOLS.indexOf(ordered[symbolIndex])
        ];
        const y = lane * 236 - partial + (236 - 212) / 2;
        if (!image) continue;
        drawCurvedCard(
          context,
          image,
          212 * image.width / image.height,
          y
        );
      }
    }

    function animateCanvasResult(index, images) {
      if (engine !== 'canvas') return;
      const canvas = canvases[index];
      const context = contexts[index];
      const symbolCode = (window.__slotLoaderResult || [])[index];
      const symbolIndex = SLOT_SYMBOLS.findIndex(symbol =>
        symbol.rank + symbol.suit === symbolCode);
      const image = images[symbolIndex];
      if (!canvas || !context || !image) return;

      // 先把停轴前的牌轮画到临时画布，再让旧画面淡出、结果牌滑入。
      const snapshot = document.createElement('canvas');
      snapshot.width = canvas.width;
      snapshot.height = canvas.height;
      snapshot.getContext('2d').drawImage(canvas, 0, 0);
      const duration = 420;
      const startedAt = performance.now();

      function reveal() {
        if (!slotLoader || !slotLoader.isConnected) return;
        const raw = Math.min(1, (performance.now() - startedAt) / duration);
        const eased = 1 - Math.pow(1 - raw, 3);
        context.clearRect(0, 0, canvas.width, canvas.height);

        context.save();
        context.globalAlpha = 1 - eased;
        context.filter = 'blur(' + (eased * 4).toFixed(2) + 'px)';
        context.drawImage(snapshot, 0, 0);
        context.restore();

        context.save();
        context.globalAlpha = .22 + eased * .78;
        context.filter = 'blur(' + ((1 - eased) * 5).toFixed(2) + 'px)';
        drawCurvedCard(
          context,
          image,
          212 * image.width / image.height,
          (236 - 212) / 2 + (1 - eased) * 96
        );
        context.restore();
        window.__slotLoaderResultMotionFrames[index] += 1;

        if (raw < 1) window.setTimeout(reveal, 1000 / 60);
      }

      reveal();
    }

    function stopReel(index, images) {
      if (!slotLoader) return;
      stopped[index] = true;
      animateCanvasResult(index, images);
      window.__slotLoaderStopOrder.push(index + 1);
      reels[index].classList.add('is-stopped');
      if (slotRealtimeAnimations[index]) {
        slotRealtimeAnimations[index].pause();
      }
      resultCells[index].classList.add('is-revealed');
      const statusText = slotLoader.querySelector(
        '.desktop-slot-loader__status-text'
      );
      if (statusText && index < 2) {
        statusText.textContent = [
          '第一轴锁定',
          '第二轴锁定',
        ][index];
      }
      if (index === SLOT_REEL_STOP_MS.length - 1) {
        window.clearInterval(slotRealtimeTimer);
        slotRealtimeAnimations.forEach(animation => animation.pause());
        stopSlotLoaderTicks();
        slotLoader.classList.add('is-settling');
        window.__slotLoaderSettledAt = Date.now();
        if (statusText) statusText.textContent = '准备入座';
      }
    }

    function startSequence(images) {
      if (!slotLoader) return;
      reels.forEach(reel => reel.classList.add('is-ready'));
      window.__slotLoaderStartedAt = Date.now();
      window.__slotLoaderFrames = 0;
      window.__slotLoaderReelOffsets = [0, 0, 0];
      const startedAt = performance.now();
      if (reducedMotion() && opts.forceMotion !== true) {
        stopped.fill(true);
        reels.forEach(reel => {
          reel.classList.add('is-ready', 'is-stopped');
        });
        resultCells.forEach(cell => cell.classList.add('is-revealed'));
        slotLoader.classList.add('is-settling');
        slotLoaderFinishTimer = window.setTimeout(finishSlotLoader, 1200);
        return;
      }
      window.__slotLoaderTickStartedAt = Date.now();
      function scheduleSlotTick() {
        if (!slotLoader || !slotLoader.isConnected) return;
        const activeReels = stopped.filter(value => !value).length;
        if (!activeReels) {
          stopSlotLoaderTicks();
          return;
        }
        const elapsed = Date.now() - window.__slotLoaderTickStartedAt;
        const progress = Math.max(0, Math.min(1,
          elapsed / SLOT_REEL_STOP_MS[SLOT_REEL_STOP_MS.length - 1]));
        window.__slotLoaderTickPlays += 1;
        playSlotLoaderTick(progress);
        // 转轮还在时保持快速棘轮；每停一轴，再额外放慢一档。
        const interval = 45 + Math.pow(progress, 2.35) * 155 +
          (3 - activeReels) * 28;
        slotLoaderTickTimer = window.setTimeout(scheduleSlotTick, interval);
      }
      scheduleSlotTick();
      if (engine === 'web' && tracks.length) {
        const distances = [-SLOT_SYMBOLS.length * 118, 1];
        const durations = [14000, 17000, 19000];
        slotRealtimeAnimations = tracks.map((track, index) =>
          track.animate([
            { transform: 'translate3d(0, 0, 0)' },
            {
              transform: 'translate3d(0, ' +
                distances[0] + 'px, 0)',
            },
          ], {
            duration: durations[index],
            iterations: Infinity,
            easing: 'linear',
            direction: index === 1 ? 'reverse' : 'normal',
          })
        );
      }
      const drawFrame = () => {
        if (!slotLoader) return;
        const elapsed = performance.now() - startedAt;
        if (engine === 'canvas') {
          canvases.forEach((_canvas, index) =>
            drawCanvasReel(index, images, elapsed));
        } else {
          tracks.forEach((_track, index) =>
            drawReel(index, elapsed));
        }
        window.__slotLoaderFrames += 1;
      };
      if (engine !== 'web') {
        drawFrame();
        const fps = Math.max(30, Math.min(120,
          Number(opts.fps) || 30
        ));
        slotRealtimeTimer = window.setInterval(
          drawFrame,
          Math.round(1000 / fps)
        );
      }
      slotLoaderReelTimers = SLOT_REEL_STOP_MS.map((delay, index) =>
        window.setTimeout(() => stopReel(index, images), delay));
      slotLoaderFinishTimer = window.setTimeout(
        finishSlotLoader,
        SLOT_LOADER_FINISH_MS
      );
    }

    loadSlotCards().then(startSequence);
    return slotLoaderPromise;
  }

  /*
   * 页面转场由共享桌面层统一处理。
   * 链接点击先播放离场遮罩，下一页读取会话标记后从 K♦ 亮场展开。
   */
  const TRANSITION_KEY = 'king-of-diamonds-page-transition';
  let transitionNode = null;
  let transitionTimer = null;

  function reducedMotion() {
    if (window.__CASINO_FORCE_MOTION__ === true) return false;
    return !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function transitionShell() {
    if (transitionNode && transitionNode.isConnected) return transitionNode;
    transitionNode = document.createElement('div');
    transitionNode.className = 'desktop-transition';
    transitionNode.setAttribute('aria-hidden', 'true');
    transitionNode.innerHTML =
      '<div class="desktop-transition__glow"></div>' +
      '<div class="desktop-transition__rule"></div>' +
      '<div class="desktop-transition__brand">' +
        '<span class="desktop-transition__mark">K♦</span>' +
        '<span class="desktop-transition__title">KING OF DIAMONDS</span>' +
      '</div>';
    document.body.appendChild(transitionNode);
    return transitionNode;
  }

  function clearTransition() {
    if (transitionTimer) {
      clearTimeout(transitionTimer);
      transitionTimer = null;
    }
    if (!transitionNode) return;
    transitionNode.classList.remove(
      'is-active', 'is-covering', 'is-revealing');
    transitionNode.setAttribute('aria-hidden', 'true');
  }

  function navigate(href) {
    const target = new URL(href, window.location.href);
    window.location.assign(target.href);
  }

  function revealIncomingTransition() {
    // 页面遮罩转场已停用，避免全屏合成层干扰实时动画诊断。
  }

  function whenReady(callback) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', callback, { once: true });
      return;
    }
    callback();
  }

  function waitForRequiredProfile() {
    const modal = document.querySelector('.profile-modal');
    if (!modal || modal.hidden || modal.dataset.required !== 'true') {
      return Promise.resolve();
    }
    return new Promise(resolve => {
      const observer = new MutationObserver(() => {
        if (modal.hidden || modal.dataset.required !== 'true') {
          observer.disconnect();
          resolve();
        }
      });
      observer.observe(modal, {
        attributes: true,
        attributeFilter: ['hidden', 'data-required'],
      });
    });
  }

  function startLobbyChipMotion(startupLoader) {
    // 启动遮罩和强制档案弹窗消失后，再从第一帧开始，避免动画被盖住。
    Promise.resolve(startupLoader)
      // 档案模块也监听 DOMContentLoaded；延后一个任务再读取它创建的弹窗。
      .then(() => new Promise(resolve => window.setTimeout(resolve, 0)))
      .then(waitForRequiredProfile)
      .then(() => {
        const animation = window.LobbyChipMotion;
        if (animation && typeof animation.restart === 'function') {
          animation.restart();
        }
      });
  }

  function internalAnchor(anchor, event) {
    if (!anchor || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || anchor.target ||
        anchor.hasAttribute('download') ||
        anchor.dataset.pageTransition === 'off') {
      return null;
    }
    const href = anchor.getAttribute('href');
    if (!href || href.startsWith('#')) return null;
    const target = new URL(anchor.href, window.location.href);
    if (target.protocol !== window.location.protocol) return null;
    if (target.href === window.location.href) return null;
    return target;
  }

  window.CasinoPageTransition = {
    navigate,
    reveal: revealIncomingTransition,
  };

  document.addEventListener('contextmenu', event => {
    if (!isAllowed(event.target)) block(event);
  }, true);

  document.addEventListener('selectstart', event => {
    if (!isAllowed(event.target)) block(event);
  }, true);

  document.addEventListener('dragstart', event => {
    if (event.target && event.target.tagName === 'IMG' &&
        !event.target.closest('[data-allow-drag]')) {
      block(event);
    }
  }, true);

  document.addEventListener('dragover', block, true);
  document.addEventListener('drop', block, true);

  document.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey) block(event);
  }, { passive: false, capture: true });

  document.addEventListener('auxclick', event => {
    if (event.button === 1) block(event);
  }, true);

  document.addEventListener('keydown', event => {
    const key = String(event.key || '').toLowerCase();
    const modifier = event.ctrlKey || event.metaKey;
    const typing = event.target && event.target.closest &&
      event.target.closest('input, textarea, [contenteditable="true"]');

    if (modifier && ['+', '=', '-', '0', 'r', 'p', 's'].includes(key)) {
      block(event);
      return;
    }
    if (event.key === 'F5' ||
        (event.altKey && (event.key === 'ArrowLeft' ||
          event.key === 'ArrowRight'))) {
      block(event);
      return;
    }
    if (event.key === 'Backspace' && !typing) block(event);
  }, true);

  window.CasinoDesktopBehavior = {
    enabled: true,
    isAllowed,
    confirm: confirmDialog,
  };

  const ADMIN_TRIPLE_K_CHANCE = 1;

  function activeProfileIsAdmin() {
    try {
      const store = window.CasinoProfiles &&
        typeof window.CasinoProfiles.getStore === 'function' ?
        window.CasinoProfiles.getStore(window.localStorage) :
        null;
      const profile = store && typeof store.getActive === 'function' ?
        store.getActive() :
        null;
      return !!(profile && profile.role === 'admin');
    } catch (error) {
      return false;
    }
  }

  function shouldShowAdminTripleK(options) {
    if (options && options.admin === true) return true;
    if (typeof window.__SLOT_ADMIN_EASTER_EGG_FORCE__ === 'boolean') {
      return window.__SLOT_ADMIN_EASTER_EGG_FORCE__ &&
        activeProfileIsAdmin();
    }
    return activeProfileIsAdmin() &&
      Math.random() < ADMIN_TRIPLE_K_CHANCE;
  }

  function showEntrySlotLoader(options) {
    const opts = options || {};
    return showSlotLoader({
      ...opts,
      engine: 'canvas',
      admin: shouldShowAdminTripleK(opts),
      forceMotion: true,
      fps: 60,
    });
  }

  window.CasinoLoader = {
    show: showEntrySlotLoader,
    showRealtime: showSlotLoader,
    hide: finishSlotLoader,
    hideRealtime: finishSlotLoader,
  };

  whenReady(() => {
    let savedFrameRate = 60;
    try {
      savedFrameRate = window.CasinoProfiles &&
        typeof window.CasinoProfiles.getSetting === 'function' ?
        window.CasinoProfiles.getSetting(FRAME_RATE_SETTING_KEY, 60) :
        window.localStorage.getItem(FRAME_RATE_SETTING_KEY) || 60;
    } catch (error) { /* 本地存储不可用时保持 60 FPS */ }
    setFrameRate(savedFrameRate);
    const startupLoader = window.__DEFER_SLOT_LOADER__ ?
      Promise.resolve() : showEntrySlotLoader();
    startLobbyChipMotion(startupLoader);
  });
})();
