/* 德州买入与资金池的纯逻辑测试。 */
const assert = require('node:assert');
const Profiles = require('../shared/player-profile.js');
const path = require('node:path');

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
}

const storage = new MemoryStorage();
global.localStorage = storage;
require(path.join(__dirname, 'buy-in.js'));
const BuyIn = global.TexasBuyIn;

const store = new Profiles.ProfileStore(storage);
const active = store.getActive();
assert.strictEqual(active.economy.coins, 10000);
assert.strictEqual(BuyIn.MIN_BUY_IN, 600);
assert.strictEqual(BuyIn.MAX_BUY_IN, 2000);
assert.strictEqual(BuyIn.DEFAULT_PLAYER_COUNT, 6);
assert.strictEqual(BuyIn.resolvePlayerCount(1), 2);
assert.strictEqual(BuyIn.resolvePlayerCount(7), 7);
assert.strictEqual(BuyIn.resolvePlayerCount(11), 10);
assert.deepStrictEqual(BuyIn.getBuyInRange(10000), {
  min: 600,
  max: 2000,
  canPlay: true,
  wallet: 10000,
  blindLevelId: 'classic',
  smallBlind: 10,
  bigBlind: 20,
  highStakes: false,
  unlimitedFunds: false,
});
assert.strictEqual(BuyIn.resolveBuyIn(590, 10000), 600);
assert.strictEqual(BuyIn.resolveBuyIn(2500, 10000), 2000);
assert.strictEqual(BuyIn.resolveBuyIn(1999, 10000), 1990);
assert.strictEqual(BuyIn.resolveBlindLevel('advanced').smallBlind, 50);
assert.deepStrictEqual(
  BuyIn.getBuyInRange(10000, 'advanced'),
  {
    min: 3000,
    max: 10000,
    canPlay: true,
    wallet: 10000,
    blindLevelId: 'advanced',
    smallBlind: 50,
    bigBlind: 100,
    highStakes: false,
    unlimitedFunds: false,
  }
);
assert.strictEqual(BuyIn.isHighStakesBlind(499), false);
assert.strictEqual(BuyIn.isHighStakesBlind(500), true);
assert.strictEqual(BuyIn.isHighStakesBlind(2000), true);
assert.strictEqual(BuyIn.resolveBlindLevel('vip').highStakes, false);
assert.strictEqual(BuyIn.resolveBlindLevel('high-roller').highStakes, true);

const session = BuyIn.createSession(store, 2000);
assert.ok(session);
assert.strictEqual(session.getSession().playerCount, 6);
assert.strictEqual(store.getActive().economy.coins, 8000);
session.updateChips(1500);
assert.strictEqual(session.cashOut(), 9500);
assert.strictEqual(session.cashOut(), null);

// 异常退出恢复：返还最后一次记录在桌面的筹码，不重复发放买入。
const second = BuyIn.createSession(store, 1200);
assert.ok(second);
second.updateChips(900);
const reloaded = new Profiles.ProfileStore(storage);
BuyIn.recoverSession(reloaded, storage);
assert.strictEqual(reloaded.getActive().economy.coins, 9200);
assert.strictEqual(storage.getItem(BuyIn.SESSION_KEY), null);

// 高端局需要满足该盲注对应的 30 BB 最低买入，并在会话中保留盲注配置。
const highLevel = BuyIn.resolveBlindLevel('private-high');
assert.strictEqual(highLevel.bigBlind, 4000);
assert.strictEqual(highLevel.highStakes, true);
assert.deepStrictEqual(
  BuyIn.getBuyInRange(1000000, 'high-roller'),
  {
    min: 80000,
    max: 200000,
    canPlay: true,
    wallet: 1000000,
    blindLevelId: 'high-roller',
    smallBlind: 500,
    bigBlind: 1000,
    highStakes: true,
    unlimitedFunds: false,
  }
);
assert.deepStrictEqual(
  BuyIn.getBuyInRange(2000000, 'private-high'),
  {
    min: 320000,
    max: 800000,
    canPlay: true,
    wallet: 2000000,
    blindLevelId: 'private-high',
    smallBlind: 2000,
    bigBlind: 4000,
    highStakes: true,
    unlimitedFunds: false,
  }
);
assert.strictEqual(reloaded.addCoins(active.id, 590800), 600000);
const highSession = BuyIn.createSession(
  reloaded, 320000, highLevel.id, 8
);
assert.ok(highSession);
assert.deepStrictEqual(
  {
    blindLevelId: highSession.getSession().blindLevelId,
    smallBlind: highSession.getSession().smallBlind,
    bigBlind: highSession.getSession().bigBlind,
    highStakes: highSession.getSession().highStakes,
    playerCount: highSession.getSession().playerCount,
  },
  {
    blindLevelId: 'private-high',
    smallBlind: 2000,
    bigBlind: 4000,
    highStakes: true,
    playerCount: 8,
  }
);
highSession.updateChips(100000);
assert.strictEqual(highSession.cashOut(), 380000);

// 管理员资金为无限值，但仍必须显式选择合法的高端盲注和买入额。
const adminProfile = reloaded.list().find(
  profile => profile.role === 'admin'
);
assert.ok(adminProfile);
reloaded.switch(adminProfile.id);
assert.strictEqual(reloaded.getAvailableCoins(adminProfile.id), Infinity);
assert.strictEqual(reloaded.spendCoins(adminProfile.id, 999999999), Infinity);
assert.strictEqual(reloaded.get(adminProfile.id).economy.coins, 10000);
const adminRange = BuyIn.getBuyInRange(
  reloaded.getAvailableCoins(adminProfile.id), 'private-high'
);
assert.strictEqual(adminRange.canPlay, true);
assert.strictEqual(adminRange.max, 800000);
assert.strictEqual(adminRange.unlimitedFunds, true);
const adminSession = BuyIn.createSession(
  reloaded, 320000, 'private-high', 10
);
assert.ok(adminSession);
assert.strictEqual(adminSession.getSession().unlimitedFunds, true);
assert.strictEqual(adminSession.getSession().playerCount, 10);
assert.strictEqual(adminSession.cashOut(), Infinity);
assert.strictEqual(reloaded.get(adminProfile.id).economy.coins, 10000);

console.log('TEXAS BUY-IN TEST OK');
