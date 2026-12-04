/* 德州入场买入：从当前本地档案资金池扣除筹码，离桌时返还剩余筹码。 */
(function (global) {
  'use strict';

  const BLIND_LEVELS = Object.freeze([
    {
      id: 'classic',
      label: '经典桌',
      smallBlind: 10,
      bigBlind: 20,
      description: '默认节奏，适合日常练习',
    },
    {
      id: 'standard',
      label: '标准桌',
      smallBlind: 20,
      bigBlind: 40,
      description: '底池增长更快',
    },
    {
      id: 'advanced',
      label: '进阶桌',
      smallBlind: 50,
      bigBlind: 100,
      description: '适合熟悉规则后的牌局',
    },
    {
      id: 'vip',
      label: '贵宾桌',
      smallBlind: 100,
      bigBlind: 200,
      description: '更大的筹码波动',
    },
    {
      id: 'high-roller',
      label: '豪客桌',
      smallBlind: 500,
      bigBlind: 1000,
      description: '从 500/1000 起使用高级筹码',
    },
    {
      id: 'private-high',
      label: '私人高端局',
      smallBlind: 2000,
      bigBlind: 4000,
      description: '私人高端局，使用高级筹码',
    },
  ]);
  const DEFAULT_BLIND_LEVEL_ID = 'classic';
  const BLIND_LEVEL_SETTING_KEY = 'texas-holdem-blind-level';
  const PLAYER_COUNT_SETTING_KEY = 'texas-holdem-player-count';
  const DEFAULT_PLAYER_COUNT = 6;
  const MIN_PLAYER_COUNT = 2;
  const MAX_PLAYER_COUNT = 10;
  const DEFAULT_BLIND_LEVEL = BLIND_LEVELS[0];
  const SMALL_BLIND = DEFAULT_BLIND_LEVEL.smallBlind;
  const BIG_BLIND = DEFAULT_BLIND_LEVEL.bigBlind;
  const MIN_BUY_IN_BB = 30;
  const MAX_BUY_IN_BB = 100;
  const MIN_BUY_IN = BIG_BLIND * MIN_BUY_IN_BB;
  const MAX_BUY_IN = BIG_BLIND * MAX_BUY_IN_BB;
  const SESSION_KEY = 'night-card-room-texas-buy-in-session';

  function normalizeAmount(value) {
    return Math.max(0, Math.floor((Number(value) || 0) / 10) * 10);
  }

  function formatAmount(value) {
    const amount = Number(value);
    if (amount === Infinity) return '∞';
    if (!Number.isFinite(amount)) return '0';
    return Math.max(0, Math.floor(amount || 0))
      .toLocaleString('zh-CN');
  }

  function isHighStakesBlind(smallBlind) {
    return Number(smallBlind) >= 500;
  }

  function resolvePlayerCount(value) {
    const count = Math.floor(Number(value) || DEFAULT_PLAYER_COUNT);
    return Math.max(MIN_PLAYER_COUNT, Math.min(MAX_PLAYER_COUNT, count));
  }

  function availableCoins(store, profile) {
    if (store && typeof store.getAvailableCoins === 'function') {
      return store.getAvailableCoins(profile.id);
    }
    return Math.max(0, Number(profile.economy.coins) || 0);
  }

  function resolveBlindLevel(value) {
    let level = null;
    if (typeof value === 'string') {
      level = BLIND_LEVELS.find(item => item.id === value) || null;
    } else if (value && typeof value === 'object') {
      const smallBlind = normalizeAmount(value.smallBlind);
      const bigBlind = normalizeAmount(value.bigBlind);
      if (smallBlind > 0 && bigBlind >= smallBlind) {
        level = {
          id: String(value.id || 'custom'),
          label: String(value.label || '自定义桌'),
          smallBlind,
          bigBlind,
          description: String(value.description || '自定义盲注'),
        };
      }
    }
    const resolved = level || DEFAULT_BLIND_LEVEL;
    return Object.assign({}, resolved, {
      highStakes: isHighStakesBlind(resolved.smallBlind),
    });
  }

  function getBuyInRange(funds, blindLevel) {
    const level = resolveBlindLevel(blindLevel);
    const wallet = Math.max(0, normalizeAmount(funds));
    const minimumBb = level.highStakes ? 80 : MIN_BUY_IN_BB;
    const maximumBb = level.highStakes ? 200 : MAX_BUY_IN_BB;
    const minimum = level.bigBlind * minimumBb;
    const tableMaximum = level.bigBlind * maximumBb;
    const maximum = Math.min(tableMaximum, wallet);
    return {
      min: minimum,
      max: maximum,
      canPlay: maximum >= minimum,
      wallet,
      blindLevelId: level.id,
      smallBlind: level.smallBlind,
      bigBlind: level.bigBlind,
      highStakes: level.highStakes,
      unlimitedFunds: !Number.isFinite(Number(funds)),
    };
  }

  function resolveBuyIn(value, funds, blindLevel) {
    const range = getBuyInRange(funds, blindLevel);
    if (!range.canPlay) return range.min;
    return Math.max(range.min, Math.min(range.max, normalizeAmount(value)));
  }

  function readSession(storage) {
    if (!storage) return null;
    try {
      const raw = storage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  function writeSession(storage, session) {
    if (!storage) return;
    try {
      storage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (error) { /* 本地存储不可用时仍允许本局游玩 */ }
  }

  function clearSession(storage) {
    if (!storage) return;
    try {
      storage.removeItem(SESSION_KEY);
    } catch (error) { /* 忽略 */ }
  }

  /* 上次异常关闭时，把最后记录的桌面筹码先退回资金池，避免重复扣款。 */
  function recoverSession(store, storage) {
    const session = readSession(storage);
    if (!session || !store || !session.profileId) return null;
    const profile = store.get(session.profileId);
    if (profile) {
      store.addCoins(session.profileId,
        Math.max(0, normalizeAmount(session.currentChips)));
    }
    clearSession(storage);
    return session;
  }

  function createSession(store, buyIn, blindLevel, playerCount) {
    const profile = store && store.getActive();
    if (!profile) return null;
    const level = resolveBlindLevel(blindLevel);
    const seats = resolvePlayerCount(playerCount);
    const funds = availableCoins(store, profile);
    const range = getBuyInRange(funds, level);
    const amount = resolveBuyIn(buyIn, funds, level);
    if (!range.canPlay || amount > funds ||
        amount < range.min) return null;
    const remaining = store.spendCoins(profile.id, amount);
    if (remaining == null) return null;
    let settled = false;
    const state = {
      profileId: profile.id,
      buyIn: amount,
      currentChips: amount,
      blindLevelId: level.id,
      smallBlind: level.smallBlind,
      bigBlind: level.bigBlind,
      highStakes: level.highStakes,
      unlimitedFunds: range.unlimitedFunds,
      playerCount: seats,
      startedAt: Date.now(),
    };
    writeSession(global.localStorage, state);
    const controller = {
      profileId: profile.id,
      buyIn: amount,
      fundsBefore: range.unlimitedFunds ? Infinity : funds + amount,
      updateChips(chips) {
        state.currentChips = Math.max(0, normalizeAmount(chips));
        writeSession(global.localStorage, state);
      },
      cashOut() {
        if (settled) return null;
        settled = true;
        const nextFunds = store.addCoins(
          state.profileId, state.currentChips
        );
        clearSession(global.localStorage);
        global.__texasBuyInCashOuts =
          (global.__texasBuyInCashOuts || 0) + 1;
        return nextFunds;
      },
      getSession() {
        return Object.assign({}, state, { settled });
      },
    };
    return controller;
  }

  function buildModal(
    store, initialBuyIn, initialBlindLevel, initialPlayerCount
  ) {
    return new Promise(resolve => {
      const profile = store.getActive();
      const funds = availableCoins(store, profile);
      const savedBlind = store.getSetting(
        BLIND_LEVEL_SETTING_KEY, DEFAULT_BLIND_LEVEL_ID
      );
      let blindLevel = resolveBlindLevel(
        initialBlindLevel || savedBlind || DEFAULT_BLIND_LEVEL_ID
      );
      let range = getBuyInRange(funds, blindLevel);
      // 上次保存的档位资金不足时回到默认档，避免弹窗无牌可打。
      if (!range.canPlay && !initialBlindLevel) {
        blindLevel = resolveBlindLevel(DEFAULT_BLIND_LEVEL_ID);
        range = getBuyInRange(funds, blindLevel);
      }
      let playerCount = resolvePlayerCount(
        initialPlayerCount ||
        store.getSetting(PLAYER_COUNT_SETTING_KEY, DEFAULT_PLAYER_COUNT)
      );
      const modal = document.createElement('div');
      modal.className = 'texas-buy-in-modal';
      const panel = document.createElement('section');
      panel.className = 'texas-buy-in-panel';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-label', '德州扑克买入');

      const eyebrow = document.createElement('div');
      eyebrow.className = 'texas-buy-in-eyebrow';
      eyebrow.textContent = 'TEXAS HOLD’EM · BUY-IN';
      const title = document.createElement('h1');
      title.textContent = '买入筹码';
      const intro = document.createElement('p');
      intro.className = 'texas-buy-in-intro';

      const playerRow = document.createElement('label');
      playerRow.className = 'texas-player-count-row';
      const playerLabel = document.createElement('span');
      playerLabel.textContent = '玩家人数';
      const playerSelect = document.createElement('select');
      playerSelect.className = 'texas-player-count-select';
      playerSelect.setAttribute('aria-label', '德州扑克玩家人数（含您）');
      for (let count = MIN_PLAYER_COUNT;
        count <= MAX_PLAYER_COUNT; count++) {
        const option = document.createElement('option');
        option.value = String(count);
        option.textContent = count + ' 人（含您）';
        playerSelect.appendChild(option);
      }
      playerSelect.value = String(playerCount);
      playerSelect.addEventListener('change', () => {
        playerCount = resolvePlayerCount(playerSelect.value);
        playerSelect.value = String(playerCount);
      });
      playerRow.appendChild(playerLabel);
      playerRow.appendChild(playerSelect);

      const blindSection = document.createElement('section');
      blindSection.className = 'texas-blind-section';
      const blindHeading = document.createElement('div');
      blindHeading.className = 'texas-blind-heading';
      blindHeading.textContent = '选择盲注级别';
      const blindGrid = document.createElement('div');
      blindGrid.className = 'texas-blind-levels';
      blindGrid.setAttribute('role', 'group');
      blindGrid.setAttribute('aria-label', '德州扑克盲注级别');

      const amount = document.createElement('div');
      amount.className = 'texas-buy-in-amount';
      const value = document.createElement('strong');
      const detail = document.createElement('span');
      amount.appendChild(value);
      amount.appendChild(detail);

      const rangeInput = document.createElement('input');
      rangeInput.type = 'range';
      rangeInput.step = '10';
      rangeInput.setAttribute('aria-label', '买入筹码');

      const quick = document.createElement('div');
      quick.className = 'texas-buy-in-quick';
      let selected = range.canPlay ?
        resolveBuyIn(initialBuyIn, funds, blindLevel) :
        range.min;

      const wallet = document.createElement('div');
      wallet.className = 'texas-buy-in-wallet';
      const warning = document.createElement('p');
      warning.className = 'texas-buy-in-warning';

      const actions = document.createElement('div');
      actions.className = 'texas-buy-in-actions';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'texas-buy-in-cancel';
      cancel.textContent = '返回大厅';
      const confirm = document.createElement('button');
      confirm.type = 'button';
      confirm.className = 'texas-buy-in-confirm';
      confirm.textContent = '买入并坐下';

      function update(next) {
        selected = resolveBuyIn(next, funds, blindLevel);
        rangeInput.min = String(range.min);
        rangeInput.max = String(Math.max(range.min, range.max));
        rangeInput.disabled = !range.canPlay;
        confirm.disabled = !range.canPlay;
        rangeInput.value = String(selected);
        value.textContent = selected + ' 筹码';
        detail.textContent = Math.round(selected / blindLevel.bigBlind) + ' BB';
        wallet.textContent = '买入后剩余资金：' +
          (range.unlimitedFunds ? '∞' :
            formatAmount(Math.max(0, funds - selected)));
        quick.querySelectorAll('button').forEach(button => {
          button.classList.toggle(
            'active', Number(button.dataset.amount) === selected
          );
        });
        blindGrid.querySelectorAll('button').forEach(button => {
          const active = button.dataset.blindLevel === blindLevel.id;
          button.classList.toggle('active', active);
          button.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      }

      function renderQuickChoices() {
        quick.innerHTML = '';
        const buyInSteps = blindLevel.highStakes ?
          [80, 120, 160, 200] : [30, 50, 75, 100];
        buyInSteps.map(bb => blindLevel.bigBlind * bb)
          .filter(item => range.canPlay && item <= range.max)
          .filter((item, index, list) => list.indexOf(item) === index)
          .forEach(item => {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.amount = String(item);
            button.textContent = Math.round(item / blindLevel.bigBlind) + ' BB';
            button.addEventListener('click', () => update(item));
            quick.appendChild(button);
          });
      }

      function renderBlindLevels() {
        blindGrid.innerHTML = '';
        BLIND_LEVELS.forEach(level => {
          const levelRange = getBuyInRange(funds, level);
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'texas-blind-level';
          button.dataset.blindLevel = level.id;
          button.dataset.tier = level.id;
          button.dataset.highStakes = levelRange.highStakes ? 'true' : 'false';
          button.disabled = !levelRange.canPlay;
          button.setAttribute('aria-pressed', 'false');
          const blinds = document.createElement('strong');
          blinds.textContent = level.smallBlind + ' / ' + level.bigBlind;
          const label = document.createElement('span');
          label.textContent = level.label;
          const note = document.createElement('small');
          note.textContent = levelRange.canPlay ?
            '最低买入 ' + formatAmount(levelRange.min) :
            '需要 ' + formatAmount(levelRange.min) + ' 资金';
          button.appendChild(blinds);
          button.appendChild(label);
          button.appendChild(note);
          if (levelRange.highStakes) {
            const badge = document.createElement('em');
            badge.textContent = level.id === 'private-high' ?
              '顶级筹码' : '高级筹码';
            button.appendChild(badge);
          }
          button.addEventListener('click', () => {
            if (!levelRange.canPlay) return;
            const previousMaximum = range.max;
            blindLevel = resolveBlindLevel(level.id);
            range = getBuyInRange(funds, blindLevel);
            intro.textContent = profile.name + ' · 可用资金 ' +
              formatAmount(funds) + ' · 盲注 ' +
              blindLevel.smallBlind + ' / ' + blindLevel.bigBlind +
              (blindLevel.highStakes ? ' · 高端牌局' : '');
            warning.textContent =
              '买入范围：' + (blindLevel.highStakes ? '80–200' : '30–100') +
              ' BB。离桌时桌面剩余筹码会退回资金池。' +
              (range.unlimitedFunds ? ' 管理员资金无限。' : '') +
              (blindLevel.highStakes ? ' 本桌使用高级筹码。' : '');
            renderQuickChoices();
            update(previousMaximum || range.max);
            rangeInput.focus();
          });
          blindGrid.appendChild(button);
        });
      }

      rangeInput.addEventListener('input', () =>
        update(Number(rangeInput.value)));
      intro.textContent = profile.name + ' · 可用资金 ' +
        formatAmount(funds) + ' · 盲注 ' +
        blindLevel.smallBlind + ' / ' + blindLevel.bigBlind +
        (blindLevel.highStakes ? ' · 高端牌局' : '');
      warning.textContent = range.canPlay ?
        '买入范围：' + (blindLevel.highStakes ? '80–200' : '30–100') +
        ' BB。离桌时桌面剩余筹码会退回资金池。' +
        (range.unlimitedFunds ? ' 管理员资金无限。' : '') +
        (blindLevel.highStakes ? ' 本桌使用高级筹码。' : '') :
        '当前盲注至少需要 ' + formatAmount(range.min) + ' 资金才能入座。';
      renderBlindLevels();
      renderQuickChoices();

      cancel.addEventListener('click', () => {
        modal.remove();
        resolve({
          confirmed: false,
          buyIn: 0,
          blindLevelId: null,
          smallBlind: 0,
          bigBlind: 0,
          highStakes: false,
          playerCount: 0,
          session: null,
        });
      });
      confirm.addEventListener('click', () => {
        const session = createSession(
          store, selected, blindLevel.id, playerCount
        );
        if (!session) {
          warning.textContent = '资金不足或买入失败，请重新选择。';
          return;
        }
        store.setSetting(BLIND_LEVEL_SETTING_KEY, blindLevel.id);
        store.setSetting(PLAYER_COUNT_SETTING_KEY, String(playerCount));
        // 点击确认的同一事件里启动入场动画，避免等待异步返回后才显示。
        const slotLoaderPromise = !global.__SMOKE__ &&
          global.CasinoLoader ?
          global.CasinoLoader.show() :
          Promise.resolve();
        modal.remove();
        resolve({
          confirmed: true,
          buyIn: session.buyIn,
          blindLevelId: blindLevel.id,
          smallBlind: blindLevel.smallBlind,
          bigBlind: blindLevel.bigBlind,
          highStakes: blindLevel.highStakes,
          playerCount,
          session,
          funds: availableCoins(store, store.getActive()),
          slotLoaderPromise,
        });
      });

      actions.appendChild(cancel);
      actions.appendChild(confirm);
      panel.appendChild(eyebrow);
      panel.appendChild(title);
      panel.appendChild(intro);
      panel.appendChild(playerRow);
      panel.appendChild(blindSection);
      blindSection.appendChild(blindHeading);
      blindSection.appendChild(blindGrid);
      panel.appendChild(amount);
      panel.appendChild(rangeInput);
      panel.appendChild(quick);
      panel.appendChild(wallet);
      panel.appendChild(warning);
      panel.appendChild(actions);
      modal.appendChild(panel);
      document.body.appendChild(modal);
      update(selected);
      if (range.canPlay) rangeInput.focus();
    });
  }

  async function open(options) {
    const opts = options || {};
    const store = opts.store;
    if (!store || !store.getActive()) {
      return {
        confirmed: false,
        buyIn: 0,
        blindLevelId: null,
        smallBlind: 0,
        bigBlind: 0,
        highStakes: false,
        playerCount: 0,
        session: null,
      };
    }
    const blindLevel = resolveBlindLevel(opts.initialBlindLevel ||
      store.getSetting(BLIND_LEVEL_SETTING_KEY, DEFAULT_BLIND_LEVEL_ID));
    const activeProfile = store.getActive();
    const funds = availableCoins(store, activeProfile);
    const range = getBuyInRange(
      funds, blindLevel
    );
    const playerCount = resolvePlayerCount(
      opts.initialPlayerCount ||
      store.getSetting(PLAYER_COUNT_SETTING_KEY, DEFAULT_PLAYER_COUNT)
    );
    if (global.__SMOKE__ && range.canPlay) {
      const buyIn = resolveBuyIn(
        opts.initialBuyIn || range.max, range.wallet, blindLevel
      );
      const session = createSession(
        store, buyIn, blindLevel.id, playerCount
      );
      global.__lastBuyIn = {
        buyIn,
        blindLevelId: blindLevel.id,
        smallBlind: blindLevel.smallBlind,
        bigBlind: blindLevel.bigBlind,
        highStakes: blindLevel.highStakes,
        playerCount,
        profileId: store.getActiveId(),
        smoke: true,
      };
      return {
        confirmed: true,
        buyIn,
        blindLevelId: blindLevel.id,
        smallBlind: blindLevel.smallBlind,
        bigBlind: blindLevel.bigBlind,
        highStakes: blindLevel.highStakes,
        playerCount,
        session,
        funds,
      };
    }
    const result = await buildModal(
      store, opts.initialBuyIn, opts.initialBlindLevel,
      opts.initialPlayerCount
    );
    global.__lastBuyIn = {
      buyIn: result.buyIn,
      blindLevelId: result.blindLevelId,
      smallBlind: result.smallBlind,
      bigBlind: result.bigBlind,
      highStakes: result.highStakes,
      playerCount: result.playerCount,
      profileId: store.getActiveId(),
      smoke: false,
    };
    return result;
  }

  global.TexasBuyIn = {
    BLIND_LEVELS,
    DEFAULT_BLIND_LEVEL_ID,
    BLIND_LEVEL_SETTING_KEY,
    PLAYER_COUNT_SETTING_KEY,
    DEFAULT_PLAYER_COUNT,
    MIN_PLAYER_COUNT,
    MAX_PLAYER_COUNT,
    SMALL_BLIND,
    BIG_BLIND,
    MIN_BUY_IN,
    MAX_BUY_IN,
    MIN_BUY_IN_BB,
    MAX_BUY_IN_BB,
    SESSION_KEY,
    resolveBlindLevel,
    resolvePlayerCount,
    isHighStakesBlind,
    getBuyInRange,
    resolveBuyIn,
    recoverSession,
    createSession,
    open,
  };
})(typeof window !== 'undefined' ? window : globalThis);
