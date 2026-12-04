/* 本地玩家档案的纯逻辑测试：不启动浏览器，用内存 storage 模拟 localStorage。 */
const assert = require('node:assert');
const Profiles = require('./player-profile.js');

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
const store = new Profiles.ProfileStore(storage);

// 1. 第一次打开自动建立普通档案和 admin 管理员档案。
const first = store.getActive();
assert.ok(first, '应自动创建默认档案');
assert.strictEqual(first.name, '本地玩家');
assert.strictEqual(first.role, 'player');
assert.strictEqual(first.economy.coins, 10000);
assert.strictEqual(first.economy.startingFundsGranted, true);
assert.strictEqual(store.list().length, 2);
const admin = store.list().find(profile => profile.role === 'admin');
assert.ok(admin, '应自动创建 admin 管理员档案');
assert.strictEqual(admin.name, 'admin');
assert.strictEqual(store.isAdmin(admin.id), true);
assert.strictEqual(store.isAdmin(first.id), false);
assert.strictEqual(store.hasUnlimitedFunds(admin.id), true);
assert.strictEqual(store.getAvailableCoins(admin.id), Infinity);
assert.strictEqual(store.getAvailableCoins(first.id), 10000);
assert.strictEqual(store.spendCoins(admin.id, 999999999), Infinity);
assert.strictEqual(store.get(admin.id).economy.coins, 10000);
assert.strictEqual(store.addCoins(admin.id, 999999999), Infinity);
assert.strictEqual(store.get(admin.id).economy.coins, 10000);

// 2. 新建档案后自动切换；新档案一律是普通玩家。
const second = store.create('小赌客');
assert.strictEqual(second.role, 'player');
assert.strictEqual(second.economy.coins, 10000);
assert.strictEqual(store.getActiveId(), second.id);
store.addCoins(first.id, 120);
store.addCoins(second.id, 35);
assert.strictEqual(store.get(first.id).economy.coins, 10120);
assert.strictEqual(store.get(second.id).economy.coins, 10035);

// 3. 昵称去空格、限长、空名回退；admin 不允许改名。
store.rename(second.id, '   ');
assert.strictEqual(store.get(second.id).name, '本地玩家');
store.rename(second.id, '一二三四五六七八九十十一十二十三');
assert.strictEqual(store.get(second.id).name.length, 12);
store.rename(admin.id, 'root');
assert.strictEqual(store.get(admin.id).name, 'admin');

// 4. 教程状态按档案隔离。
store.setTutorialSeen(first.id, 'lobby', true);
assert.strictEqual(store.get(first.id).tutorial.seen.lobby, true);
assert.strictEqual(store.get(second.id).tutorial.seen.lobby, undefined);

// 5. 统计只写入指定档案。
store.recordHand(first.id, 'texas-holdem', true, 480);
assert.strictEqual(store.get(first.id).stats.handsPlayed, 1);
assert.strictEqual(store.get(first.id).stats.byGame['texas-holdem'].wins, 1);
assert.strictEqual(store.get(second.id).stats.handsPlayed, 0);
store.recordHand(first.id, 'texas-holdem', true, 920, {
  handName: '葫芦',
  handRank: 110,
});
assert.strictEqual(store.get(first.id).stats.currentWinStreak, 2);
assert.strictEqual(store.get(first.id).stats.longestWinStreak, 2);
assert.strictEqual(store.get(first.id).stats.bestPot, 920);
assert.strictEqual(store.get(first.id).stats.bestHand.name, '葫芦');
store.recordHand(first.id, 'texas-holdem', false, 120, {
  handName: '两对',
  handRank: 70,
});
assert.strictEqual(store.get(first.id).stats.currentWinStreak, 0);
assert.strictEqual(store.get(first.id).stats.longestWinStreak, 2);
assert.strictEqual(store.get(first.id).stats.bestHand.name, '葫芦');

// 6. 重新加载后档案和当前选择都能保留。
const reloaded = new Profiles.ProfileStore(storage);
assert.strictEqual(reloaded.list().length, 3);
assert.strictEqual(reloaded.getActiveId(), second.id);
assert.strictEqual(reloaded.get(first.id).economy.coins, 10120);

// 7. 导出与导入生成新 id，但保留核心数据；导入不能取得管理员权限。
const exported = reloaded.exportProfile(first.id);
const imported = reloaded.importProfile(exported);
assert.ok(imported);
assert.notStrictEqual(imported.id, first.id);
assert.strictEqual(imported.role, 'player');
assert.strictEqual(imported.economy.coins, 10120);
assert.strictEqual(imported.stats.handsPlayed, 3);
assert.strictEqual(imported.stats.bestHand.name, '葫芦');

// 8. admin 不能被删除；普通档案可以删除。
assert.strictEqual(reloaded.delete(admin.id), false);
assert.strictEqual(reloaded.delete(second.id), true);
assert.strictEqual(reloaded.delete(first.id), true);
assert.strictEqual(reloaded.delete(admin.id), false);

// 9. 旧版设置可以复制进当前档案。
storage.setItem('five-card-draw-card-back-design', 'ornate');
reloaded.migrateLegacySettings(['five-card-draw-card-back-design']);
assert.strictEqual(
  reloaded.getActive().settings['five-card-draw-card-back-design'],
  'ornate'
);

// 10. 损坏的存档不会让游戏崩溃，会重新建立普通档案和 admin。
storage.setItem(Profiles.STORAGE_KEY, '{broken');
const recovered = new Profiles.ProfileStore(storage);
assert.strictEqual(recovered.list().length, 2);
assert.strictEqual(recovered.getActive().name, '本地玩家');
assert.ok(recovered.list().some(profile => profile.role === 'admin'));
assert.strictEqual(recovered.isAdmin(recovered.getActiveId()), false);

console.log('PLAYER PROFILE TEST OK');
