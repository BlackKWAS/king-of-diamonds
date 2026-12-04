/* 本地玩家档案：为教程、金币、统计、成就和商店提供统一的玩家身份。
 * 数据只保存在本机，不联网、不登录。 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'night-card-room-profiles';
  const ACTIVE_KEY = 'night-card-room-active-profile';
  const SCHEMA_VERSION = 1;
  const DEFAULT_NAME = '本地玩家';
  const MAX_NAME_LENGTH = 12;
  const STARTING_FUNDS = 10000;

  function now() {
    return Date.now();
  }

  function makeId() {
    return 'p_' + Date.now().toString(36) + '_' +
      Math.random().toString(36).slice(2, 8);
  }

  /* 昵称去掉首尾空格，最多 12 个字；空昵称回退到默认名。 */
  function normalizeName(name) {
    const text = String(name == null ? '' : name).trim().slice(0, MAX_NAME_LENGTH);
    return text || DEFAULT_NAME;
  }

  /* 新档案的完整结构。后续功能只在这个结构上扩字段，不另起一套存档。 */
  function createProfile(name, id) {
    const time = now();
    return {
      id: id || makeId(),
      name: normalizeName(name),
      role: 'player',
      avatar: 'player',
      createdAt: time,
      updatedAt: time,
      economy: {
        coins: STARTING_FUNDS,
        totalEarned: STARTING_FUNDS,
        totalSpent: 0,
        startingFundsGranted: true,
      },
      stats: {
        handsPlayed: 0,
        handsWon: 0,
        currentWinStreak: 0,
        bestPot: 0,
        longestWinStreak: 0,
        bestHand: {
          name: '',
          rank: 0,
          pot: 0,
          gameKey: '',
          achievedAt: 0,
        },
        byGame: {},
      },
      achievements: {},
      unlocks: {
        items: [],
        equipped: {},
      },
      tutorial: {
        seen: {},
        completed: false,
      },
      settings: {},
    };
  }

  function emptyState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      activeProfileId: null,
      profiles: [],
    };
  }

  class ProfileStore {
    constructor(storage) {
      this.storage = storage || null;
      this.state = emptyState();
      this.load();
      this.ensureDefault();
      this.ensureAdminProfile();
    }

    /* 读取整份档案数据；损坏时先回到空状态，再由 ensureDefault 建默认档案。 */
    load() {
      if (!this.storage) return;
      try {
        const raw = this.storage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.profiles)) {
            this.state = this.migrate(parsed);
          }
        }
        const activeId = this.storage.getItem(ACTIVE_KEY);
        if (activeId) this.state.activeProfileId = activeId;
      } catch (err) {
        this.state = emptyState();
      }
    }

    /* 旧存档迁移入口：当前版本补齐字段，以后按 schemaVersion 逐步升级。 */
    migrate(raw) {
      const state = emptyState();
      state.activeProfileId = raw.activeProfileId || null;
      state.profiles = (raw.profiles || []).map(item => {
        const profile = createProfile(item.name, item.id);
        profile.avatar = item.avatar || profile.avatar;
        profile.role = item.role === 'admin' ? 'admin' : 'player';
        profile.createdAt = Number(item.createdAt) || profile.createdAt;
        profile.updatedAt = Number(item.updatedAt) || profile.updatedAt;
        profile.economy = Object.assign(profile.economy, item.economy || {});
        if (!item.economy || item.economy.startingFundsGranted !== true) {
          // 旧档案没有资金池标记时补足一次起始资金。
          profile.economy.coins = Math.max(
            STARTING_FUNDS, Number(profile.economy.coins) || 0
          );
          profile.economy.totalEarned = Math.max(
            Number(profile.economy.totalEarned) || 0,
            profile.economy.coins
          );
          profile.economy.startingFundsGranted = true;
        }
        profile.stats = Object.assign(profile.stats, item.stats || {});
        profile.stats.byGame = Object.assign(
          {}, (item.stats && item.stats.byGame) || {}
        );
        profile.stats.currentWinStreak =
          Math.max(0, Number(profile.stats.currentWinStreak) || 0);
        profile.stats.bestHand = Object.assign(
          profile.stats.bestHand,
          (item.stats && item.stats.bestHand) || {}
        );
        profile.achievements = Object.assign({}, item.achievements || {});
        profile.unlocks = Object.assign(profile.unlocks, item.unlocks || {});
        profile.tutorial = Object.assign(profile.tutorial, item.tutorial || {});
        profile.settings = Object.assign({}, item.settings || {});
        return profile;
      });
      return state;
    }

    save() {
      if (!this.storage) return;
      try {
        this.storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
        if (this.state.activeProfileId) {
          this.storage.setItem(ACTIVE_KEY, this.state.activeProfileId);
        }
      } catch (err) {
        // 存储已满或被禁用时，继续使用内存中的档案，不让游戏崩溃。
      }
    }

    /* 保证至少有一个档案，并且当前档案一定存在。 */
    ensureDefault() {
      if (!this.state.profiles.length) {
        const profile = createProfile(DEFAULT_NAME);
        this.state.profiles.push(profile);
        this.state.activeProfileId = profile.id;
      } else if (!this.get(this.state.activeProfileId)) {
        this.state.activeProfileId = this.state.profiles[0].id;
      }
      this.save();
      return this.getActive();
    }

    /* 内置一个名为 admin 的本地管理员档案；它只用于开启测试菜单。 */
    ensureAdminProfile() {
      let admin = this.state.profiles.find(profile => profile.role === 'admin');
      if (!admin) {
        admin = createProfile('admin');
        admin.role = 'admin';
        this.state.profiles.unshift(admin);
        this.save();
      }
      return admin;
    }

    list() {
      return this.state.profiles.slice();
    }

    get(id) {
      return this.state.profiles.find(profile => profile.id === id) || null;
    }

    getActive() {
      return this.get(this.state.activeProfileId);
    }

    getActiveId() {
      return this.state.activeProfileId;
    }

    isAdmin(id) {
      const profile = this.get(id || this.state.activeProfileId);
      return !!profile && profile.role === 'admin';
    }

    hasUnlimitedFunds(id) {
      return this.isAdmin(id);
    }

    getAvailableCoins(id) {
      const profile = this.get(id || this.state.activeProfileId);
      if (!profile) return null;
      return profile.role === 'admin' ?
        Infinity : Math.max(0, Number(profile.economy.coins) || 0);
    }

    /* 设置按当前档案保存；没有值时返回调用方给的默认值。 */
    getSetting(key, fallback) {
      const profile = this.getActive();
      if (!profile || !key) return fallback;
      return profile.settings[key] == null ? fallback : profile.settings[key];
    }

    setSetting(key, value) {
      const profile = this.getActive();
      if (!profile || !key) return null;
      profile.settings[key] = value;
      profile.updatedAt = now();
      this.save();
      return value;
    }

    create(name) {
      const profile = createProfile(name);
      this.state.profiles.push(profile);
      this.state.activeProfileId = profile.id;
      this.save();
      return profile;
    }

    switch(id) {
      if (!this.get(id)) return null;
      this.state.activeProfileId = id;
      this.save();
      return this.getActive();
    }

    rename(id, name) {
      const profile = this.get(id);
      if (!profile) return null;
      // 管理员档案固定叫 admin，避免改名后找不到测试入口。
      if (profile.role === 'admin') return profile;
      profile.name = normalizeName(name);
      profile.updatedAt = now();
      this.save();
      return profile;
    }

    /* 至少保留一个档案，避免玩家把当前进度删到无处可存。 */
    delete(id) {
      const profile = this.get(id);
      if (!profile || profile.role === 'admin') return false;
      if (this.state.profiles.length <= 1) return false;
      const index = this.state.profiles.findIndex(profile => profile.id === id);
      if (index < 0) return false;
      this.state.profiles.splice(index, 1);
      if (this.state.activeProfileId === id) {
        this.state.activeProfileId = this.state.profiles[0].id;
      }
      this.save();
      return true;
    }

    update(id, patch) {
      const profile = this.get(id);
      if (!profile || !patch) return null;
      Object.assign(profile, patch);
      profile.updatedAt = now();
      this.save();
      return profile;
    }

    /* 教程状态按档案记录，切换档案时不会串。 */
    setTutorialSeen(profileId, key, value) {
      const profile = this.get(profileId);
      if (!profile) return null;
      profile.tutorial.seen[key] = !!value;
      if (Object.values(profile.tutorial.seen).every(Boolean)) {
        profile.tutorial.completed = true;
      }
      profile.updatedAt = now();
      this.save();
      return profile.tutorial;
    }

    /* 金币和牌桌筹码分开；这里只保存长期货币。 */
    addCoins(profileId, amount) {
      const profile = this.get(profileId);
      if (!profile) return null;
      const value = Number(amount) || 0;
      if (profile.role === 'admin') return Infinity;
      profile.economy.coins = Math.max(0, profile.economy.coins + value);
      if (value > 0) profile.economy.totalEarned += value;
      if (value < 0) profile.economy.totalSpent += Math.abs(value);
      profile.updatedAt = now();
      this.save();
      return profile.economy.coins;
    }

    /* 原子式检查并扣除一笔买入；余额不足时不做任何修改。 */
    spendCoins(profileId, amount) {
      const profile = this.get(profileId);
      if (!profile) return null;
      const value = Math.max(0, Math.floor(Number(amount) || 0));
      if (profile.role === 'admin') return Infinity;
      if (value > profile.economy.coins) return null;
      profile.economy.coins -= value;
      profile.economy.totalSpent += value;
      profile.updatedAt = now();
      this.save();
      return profile.economy.coins;
    }

    /* 记录一手牌的结果，给统计和成就系统预留数据。 */
    recordHand(profileId, gameKey, won, pot, details) {
      const profile = this.get(profileId);
      if (!profile) return null;
      profile.stats.handsPlayed += 1;
      if (won) {
        profile.stats.handsWon += 1;
        profile.stats.currentWinStreak =
          (Number(profile.stats.currentWinStreak) || 0) + 1;
        profile.stats.longestWinStreak = Math.max(
          Number(profile.stats.longestWinStreak) || 0,
          profile.stats.currentWinStreak
        );
      } else {
        profile.stats.currentWinStreak = 0;
      }
      const potValue = Number(pot) || 0;
      if (potValue > profile.stats.bestPot) {
        profile.stats.bestPot = potValue;
      }
      const key = String(gameKey || 'unknown');
      const game = profile.stats.byGame[key] ||
        (profile.stats.byGame[key] = { hands: 0, wins: 0 });
      game.hands += 1;
      if (won) game.wins += 1;
      const meta = details || {};
      const handName = String(meta.handName || '').trim();
      const handRank = Math.max(0, Number(meta.handRank) || 0);
      const previousBest = profile.stats.bestHand || {};
      if (handName && handRank > 0 && (
        handRank > (Number(previousBest.rank) || 0) ||
        (handRank === (Number(previousBest.rank) || 0) &&
          potValue > (Number(previousBest.pot) || 0))
      )) {
        profile.stats.bestHand = {
          name: handName,
          rank: handRank,
          pot: potValue,
          gameKey: key,
          achievedAt: now(),
        };
      }
      profile.updatedAt = now();
      this.save();
      return profile.stats;
    }

    exportProfile(id) {
      const profile = this.get(id);
      return profile ? JSON.stringify(profile, null, 2) : '';
    }

    /* 导入时生成新 id，避免覆盖同 id 的本地档案。 */
    importProfile(json) {
      try {
        const data = JSON.parse(json);
        if (!data || !data.name) return null;
        const profile = createProfile(data.name);
        profile.avatar = data.avatar || profile.avatar;
        // 导入的数据一律按普通玩家处理，不能通过导入取得管理员权限。
        profile.role = 'player';
        profile.economy = Object.assign(profile.economy, data.economy || {});
        if (!data.economy || data.economy.startingFundsGranted !== true) {
          profile.economy.coins = Math.max(
            STARTING_FUNDS, Number(profile.economy.coins) || 0
          );
          profile.economy.startingFundsGranted = true;
        }
        profile.stats = Object.assign(profile.stats, data.stats || {});
        profile.stats.byGame = Object.assign(
          {}, (data.stats && data.stats.byGame) || {}
        );
        profile.stats.currentWinStreak =
          Math.max(0, Number(profile.stats.currentWinStreak) || 0);
        profile.stats.bestHand = Object.assign(
          createProfile(data.name).stats.bestHand,
          (data.stats && data.stats.bestHand) || {}
        );
        profile.achievements = Object.assign({}, data.achievements || {});
        profile.unlocks = Object.assign(profile.unlocks, data.unlocks || {});
        profile.tutorial = Object.assign(profile.tutorial, data.tutorial || {});
        profile.settings = Object.assign({}, data.settings || {});
        this.state.profiles.push(profile);
        this.state.activeProfileId = profile.id;
        this.save();
        return profile;
      } catch (err) {
        return null;
      }
    }

    /* 把旧版全局设置复制进当前档案，旧键保留，现有代码继续可用。 */
    migrateLegacySettings(keys) {
      if (!this.storage) return null;
      const profile = this.getActive();
      if (!profile) return null;
      (keys || []).forEach(key => {
        const value = this.storage.getItem(key);
        if (value != null && profile.settings[key] == null) {
          profile.settings[key] = value;
        }
      });
      profile.updatedAt = now();
      this.save();
      return profile.settings;
    }
  }

  const api = {
    ProfileStore,
    createProfile,
    normalizeName,
    STORAGE_KEY,
    ACTIVE_KEY,
    SCHEMA_VERSION,
    DEFAULT_NAME,
    STARTING_FUNDS,
  };

  /* 每个页面只保留一个共享 ProfileStore，避免设置读写时反复重建。 */
  let sharedStore = null;
  function getStore(storage) {
    const target = storage || (root && root.localStorage);
    if (!sharedStore || sharedStore.storage !== target) {
      sharedStore = new ProfileStore(target);
    }
    return sharedStore;
  }

  function getSetting(key, fallback) {
    return getStore().getSetting(key, fallback);
  }

  function setSetting(key, value) {
    return getStore().setSetting(key, value);
  }

  api.getStore = getStore;
  api.getSetting = getSetting;
  api.setSetting = setSetting;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) root.CasinoProfiles = api;
})(typeof window !== 'undefined' ? window : globalThis);
