/* 大厅底部操作：游戏选择、设置、玩家配置和收藏统计。 */
(function () {
  'use strict';

  const actionBar = document.querySelector('.lobby-action-bar');
  const gamePicker = document.querySelector('#lobby-game-picker');
  const settingsModal = document.querySelector('#lobby-settings-modal');
  const collectionModal = document.querySelector('#lobby-collection-modal');
  const toast = document.querySelector('.lobby-toast');
  if (!actionBar || !gamePicker || !settingsModal || !collectionModal) return;
  const GAME_LABELS = {
    '5-card-draw': '五张抽牌',
    'texas-holdem': '德州扑克',
    blackjack: '21 点',
    'zha-jin-hua': '炸金花',
    'stud-poker': '梭哈',
    'thirteen-water': '十三水',
    'dou-dizhu': '斗地主',
    'pao-de-kuai': '跑得快',
    bullfight: '斗牛',
    'san-gong': '三公',
  };

  let toastTimer = null;

  function closeModal(modal) {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('lobby-modal-open');
  }

  function openModal(modal) {
    closeModal(gamePicker);
    closeModal(settingsModal);
    closeModal(collectionModal);
    modal.hidden = false;
    document.body.classList.add('lobby-modal-open');
    const close = modal.querySelector('.lobby-modal-close');
    if (close) close.focus();
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 2600);
  }

  function readSetting(store, key, fallback) {
    const value = store.getSetting(key, fallback);
    return value == null || value === '' ? fallback : value;
  }

  function updateSettingLabels() {
    settingsModal.querySelectorAll('[data-profile-setting]').forEach(input => {
      const label = input.closest('.lobby-setting-range')
        .querySelector('output');
      label.textContent = input.value + '%';
    });
  }

  function updateToggle(button, enabled) {
    button.textContent = enabled ? '开' : '关';
    button.classList.toggle('is-off', !enabled);
    button.setAttribute('aria-pressed', enabled ? 'true' : 'false');
  }

  function syncSettings() {
    if (!window.CasinoProfiles) return;
    const store = window.CasinoProfiles.getStore(window.localStorage);
    const sliders = [...settingsModal.querySelectorAll(
      '[data-profile-setting]'
    )];
    sliders.forEach(input => {
      const value = Number(readSetting(
        store,
        input.dataset.profileSetting,
        input.dataset.settingDefault || 0
      ));
      input.value = String(Math.round(
        Math.max(Number(input.min), Math.min(Number(input.max), value * 100))
      ));
    });
    updateSettingLabels();

    settingsModal.querySelectorAll('[data-toggle-setting]').forEach(button => {
      const value = readSetting(
        store,
        button.dataset.toggleSetting,
        '1'
      );
      updateToggle(button, String(value) === '1');
    });
    const frameRate = settingsModal.querySelector('[data-frame-rate]');
    if (frameRate) {
      const value = Number(readSetting(
        store, 'night-card-room-frame-rate', 60
      ));
      frameRate.value = String([30, 60, 120].includes(value) ? value : 60);
      if (window.CasinoFrameRate) {
        window.CasinoFrameRate.set(Number(frameRate.value));
      }
    }
  }

  function openGamePicker() {
    openModal(gamePicker);
  }

  function openSettings() {
    syncSettings();
    openModal(settingsModal);
  }

  function openProfile() {
    closeModal(gamePicker);
    closeModal(settingsModal);
    closeModal(collectionModal);
    if (window.CasinoProfileUI &&
        typeof window.CasinoProfileUI.open === 'function') {
      window.CasinoProfileUI.open();
    }
  }

  function openCollection() {
    if (window.CasinoProfiles) {
      const store = window.CasinoProfiles.getStore(window.localStorage);
      const profile = store.getActive();
      const stats = profile ? profile.stats || {} : {};
      const hands = Number(stats.handsPlayed) || 0;
      const wins = Number(stats.handsWon) || 0;
      const bestHand = stats.bestHand || {};
      collectionModal.querySelector('[data-collection-hands]').textContent =
        String(hands.toLocaleString('zh-CN'));
      collectionModal.querySelector('[data-collection-wins]').textContent =
        String(wins.toLocaleString('zh-CN'));
      collectionModal.querySelector('[data-collection-win-rate]').textContent =
        '胜率 ' + Math.round(wins / Math.max(1, hands) * 100) + '%';
      collectionModal.querySelector('[data-collection-best-pot]').textContent =
        Number(stats.bestPot || 0).toLocaleString('zh-CN');
      collectionModal.querySelector('[data-collection-streak]').textContent =
        String(Number(stats.longestWinStreak) || 0);
      collectionModal.querySelector('[data-collection-best-hand]').textContent =
        bestHand.name || '暂无记录';
      collectionModal.querySelector('[data-collection-note]').textContent =
        profile ? profile.name + ' · 完成一手并进入结算后记录一次' :
          '选择本地档案后开始记录';
      collectionModal.querySelector(
        '[data-collection-best-hand-note]'
      ).textContent = bestHand.name ?
        (GAME_LABELS[bestHand.gameKey] || '牌桌') + ' · 底池 ' +
          Number(bestHand.pot || 0).toLocaleString('zh-CN') :
        '赢下或摊牌后记录';
    }
    openModal(collectionModal);
  }

  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-lobby-action]');
    if (!button) return;
    const action = button.dataset.lobbyAction;
    if (action === 'start') openGamePicker();
    if (action === 'settings') openSettings();
    if (action === 'profile') openProfile();
    if (action === 'favorites') openCollection();
    if (action === 'fullscreen') {
      if (window.desktopWindow &&
          typeof window.desktopWindow.toggleFullscreen === 'function') {
        window.desktopWindow.toggleFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen();
      } else {
        showToast('当前环境不支持全屏切换。');
      }
    }
    if (action === 'quit-game') {
      const confirm = window.CasinoDesktopBehavior &&
        typeof window.CasinoDesktopBehavior.confirm === 'function' ?
        window.CasinoDesktopBehavior.confirm :
        async message => window.confirm(message);
      if (!await confirm('确定退出方块K吗？')) return;
      if (window.desktopWindow &&
          typeof window.desktopWindow.quitGame === 'function') {
        await window.desktopWindow.quitGame();
        return;
      }
      window.close();
      window.setTimeout(() => {
        if (!window.closed) showToast('请从桌面版启动器退出游戏。');
      }, 220);
    }
  });

  [gamePicker, settingsModal, collectionModal].forEach(modal => {
    modal.addEventListener('click', event => {
      if (event.target === modal) closeModal(modal);
      const close = event.target.closest('[data-close-modal]');
      if (close) closeModal(modal);
    });
  });

  settingsModal.addEventListener('input', event => {
    const input = event.target.closest('[data-profile-setting]');
    if (!input || !window.CasinoProfiles) return;
    window.CasinoProfiles.setSetting(
      input.dataset.profileSetting,
      String(Number(input.value) / 100)
    );
    updateSettingLabels();
  });

  settingsModal.addEventListener('click', event => {
    const button = event.target.closest('[data-toggle-setting]');
    if (button && window.CasinoProfiles) {
      const enabled = button.getAttribute('aria-pressed') !== 'true';
      updateToggle(button, enabled);
      window.CasinoProfiles.setSetting(
        button.dataset.toggleSetting,
        enabled ? '1' : '0'
      );
    }
  });
  settingsModal.addEventListener('change', event => {
    const select = event.target.closest('[data-frame-rate]');
    if (!select || !window.CasinoProfiles) return;
    const value = Number(select.value);
    window.CasinoProfiles.setSetting(
      'night-card-room-frame-rate', String(value)
    );
    if (window.CasinoFrameRate) window.CasinoFrameRate.set(value);
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    closeModal(gamePicker);
    closeModal(settingsModal);
    closeModal(collectionModal);
  });

  document.querySelectorAll('[data-app-version]').forEach(node => {
    node.textContent = 'v' + (window.CasinoAppVersion || '0.0.0') +
      ' · 主力玩法优先';
  });
  syncSettings();
})();
