/* 大厅里的本地玩家档案入口：显示当前档案，并支持新建、切换、重命名和删除。 */
(function () {
  'use strict';

  const Profiles = window.CasinoProfiles;
  if (!Profiles) return;
  const SESSION_PICK_KEY = 'night-card-room-profile-picked-session';

  const LEGACY_SETTING_KEYS = [
    'five-card-draw-card-back',
    'five-card-draw-card-back-design',
    'five-card-draw-bgm-enabled',
    'five-card-draw-bgm-volume',
    'five-card-draw-master-volume',
    'five-card-draw-voice-enabled',
    'five-card-draw-voice-volume',
    'night-card-room-hand-hints',
    'night-card-room-showdown-public-opacity',
    'texas-holdem-name-style',
  ];

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function profileFunds(store, profile) {
    return profile.role === 'admin' ?
      '∞' : String(profile.economy.coins);
  }

  function init() {
    const head = document.querySelector('.lobby-head');
    if (!head) return;

    const store = new Profiles.ProfileStore(window.localStorage);
    // 把旧版全局设置复制一份到当前档案；旧键保留，现有功能继续可用。
    store.migrateLegacySettings(LEGACY_SETTING_KEYS);

    const stamp = head.querySelector('.lobby-stamp');
    const actions = el('div', 'lobby-head-actions');
    const chip = el('button', 'profile-chip');
    chip.type = 'button';
    chip.setAttribute('aria-haspopup', 'dialog');
    actions.appendChild(chip);
    if (stamp) {
      stamp.parentNode.insertBefore(actions, stamp);
      actions.appendChild(stamp);
    } else {
      head.appendChild(actions);
    }

    const modal = el('div', 'profile-modal');
    modal.hidden = true;
    const panel = el('section', 'profile-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', '本地玩家档案');

    const headRow = el('div', 'profile-head');
    headRow.appendChild(el('h2', 'profile-title', '本地玩家档案'));
    const closeButton = el('button', 'profile-close', '关闭');
    closeButton.type = 'button';
    headRow.appendChild(closeButton);
    panel.appendChild(headRow);
    panel.appendChild(el('p', 'profile-note',
      '数据只保存在本机，不需要联网登录。教程、金币和统计都会跟着当前档案。' +
      'admin 是本地管理员账号，拥有无限资金，只有它能打开牌桌的测试菜单。'));
    const gateNotice = el('p', 'profile-gate-notice',
      '请选择一个本地档案后进入大厅。');
    gateNotice.hidden = true;
    panel.appendChild(gateNotice);

    const list = el('div', 'profile-list');
    panel.appendChild(list);

    const createForm = el('form', 'profile-form');
    const createInput = document.createElement('input');
    createInput.type = 'text';
    createInput.maxLength = 12;
    createInput.placeholder = '新档案昵称';
    createInput.setAttribute('aria-label', '新档案昵称');
    const createButton = el('button', 'profile-primary', '新建档案');
    createButton.type = 'submit';
    createForm.appendChild(createInput);
    createForm.appendChild(createButton);
    panel.appendChild(createForm);

    const renameForm = el('form', 'profile-form');
    const renameInput = document.createElement('input');
    renameInput.type = 'text';
    renameInput.maxLength = 12;
    renameInput.setAttribute('aria-label', '当前档案昵称');
    const renameButton = el('button', 'profile-secondary', '重命名');
    renameButton.type = 'submit';
    renameForm.appendChild(renameInput);
    renameForm.appendChild(renameButton);
    panel.appendChild(renameForm);

    const deleteButton = el('button', 'profile-danger', '删除当前档案');
    deleteButton.type = 'button';
    panel.appendChild(deleteButton);
    panel.appendChild(el('p', 'profile-footnote',
      'admin 账号不能改名或删除。至少保留一个普通档案。' +
      '删除后无法恢复，重要进度建议先导出备份。'));

    modal.appendChild(panel);
    document.body.appendChild(modal);

    function render() {
      const active = store.getActive();
      if (!active) return;
      chip.textContent = '档案：' + active.name +
        ' · 资金 ' + profileFunds(store, active);
      chip.title = '本地档案：' + active.name;
      list.textContent = '';
      store.list().forEach(profile => {
        const row = el('button',
          'profile-row' + (profile.id === active.id ? ' active' : ''));
        row.type = 'button';
        const nameWrap = el('span', 'profile-row-name-wrap');
        nameWrap.appendChild(el('span', 'profile-row-name', profile.name));
        if (profile.role === 'admin') {
          nameWrap.appendChild(el('span', 'profile-admin-badge', '管理员'));
        }
        row.appendChild(nameWrap);
        row.appendChild(el('span', 'profile-row-meta',
          '资金 ' + profileFunds(store, profile) + ' · ' +
          profile.stats.handsPlayed + ' 手'));
        row.addEventListener('click', () => {
          store.switch(profile.id);
          render();
          if (modal.dataset.required === 'true') {
            try {
              window.sessionStorage.setItem(SESSION_PICK_KEY, '1');
            } catch (error) { /* 本地会话存储不可用时仍允许本次进入 */ }
            closeModal(true);
          }
        });
        list.appendChild(row);
      });
      renameInput.value = active.name;
      const isAdmin = active.role === 'admin';
      renameInput.disabled = isAdmin;
      renameButton.disabled = isAdmin;
      deleteButton.disabled = isAdmin || store.list().length <= 1;
    }

    function openModal(required) {
      const mustChoose = required === true;
      modal.dataset.required = mustChoose ? 'true' : 'false';
      modal.hidden = false;
      gateNotice.hidden = !mustChoose;
      closeButton.hidden = mustChoose;
      const lobby = document.querySelector('.lobby');
      if (lobby) {
        lobby.inert = mustChoose;
        if (mustChoose) lobby.setAttribute('aria-hidden', 'true');
        else lobby.removeAttribute('aria-hidden');
      }
      render();
      const firstRow = list.querySelector('.profile-row');
      if (mustChoose && firstRow) firstRow.focus();
      else createInput.focus();
    }

    function closeModal(force) {
      if (modal.dataset.required === 'true' && force !== true) return;
      modal.hidden = true;
      modal.dataset.required = 'false';
      gateNotice.hidden = true;
      closeButton.hidden = false;
      const lobby = document.querySelector('.lobby');
      if (lobby) {
        lobby.inert = false;
        lobby.removeAttribute('aria-hidden');
      }
    }

    chip.addEventListener('click', () => openModal(false));
    closeButton.addEventListener('click', () => closeModal(false));
    modal.addEventListener('click', event => {
      if (event.target === modal) closeModal(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !modal.hidden) closeModal(false);
    });

    createForm.addEventListener('submit', event => {
      event.preventDefault();
      const name = createInput.value.trim();
      if (!name) return;
      store.create(name);
      createInput.value = '';
      render();
    });

    renameForm.addEventListener('submit', event => {
      event.preventDefault();
      store.rename(store.getActiveId(), renameInput.value);
      render();
    });

    deleteButton.addEventListener('click', async () => {
      const active = store.getActive();
      if (!active || store.list().length <= 1) return;
      const message = '确定删除档案「' + active.name + '」？此操作无法撤销。';
      const ok = window.CasinoDesktopBehavior &&
        typeof window.CasinoDesktopBehavior.confirm === 'function'
        ? await window.CasinoDesktopBehavior.confirm(message)
        : window.confirm(message);
      if (!ok) return;
      store.delete(active.id);
      render();
    });

    render();
    let pickedThisSession = false;
    try {
      pickedThisSession =
        window.sessionStorage.getItem(SESSION_PICK_KEY) === '1';
    } catch (error) { /* 无会话存储时每次启动要求选择 */ }
    if (!pickedThisSession) openModal(true);

    // 供大厅底部“配置”按钮复用同一个档案管理弹窗。
    window.CasinoProfileUI = {
      open: () => openModal(false),
      close: () => closeModal(false),
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
