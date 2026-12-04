/* engine.js 的单元测试，Node 运行：node engine.test.js */
const assert = require('node:assert');
const D = require('./engine.js');

function cards(...ids) {
  return ids.map(id => {
    const suit = id.slice(-1);
    const rank = id.slice(0, -1);
    return { rank, suit, id };
  });
}

function ev(ids) {
  return D.evaluate(cards(...ids.split(' ')));
}

/* 与引擎一致的排序规则：点数从大到小，同点数按 黑桃>红心>方块>梅花 */
function sortedIds(hand) {
  const suitIdx = { S: 0, H: 1, D: 2, C: 3 };
  return hand.slice().sort((a, b) =>
    (D.rankValue(b.rank) - D.rankValue(a.rank)) ||
    (suitIdx[a.suit] - suitIdx[b.suit])
  ).map(c => c.id);
}

// ---- 牌型判定 ----
assert.strictEqual(ev('AS KS QS JS 10S').name, '皇家同花顺');
assert.strictEqual(ev('9S 8S 7S 6S 5S').category, 9);
assert.deepStrictEqual(ev('9S 8S 7S 6S 5S').tiebreak, [9]);
assert.strictEqual(ev('AH 2C 3D 4S 5H').category, 5);
assert.deepStrictEqual(ev('AH 2C 3D 4S 5H').tiebreak, [5]);
assert.deepStrictEqual(ev('9S 9H 9D 9C 2H').tiebreak, [9, 2]);
assert.deepStrictEqual(ev('3S 3H 3D 7C 7H').tiebreak, [3, 7]);
assert.deepStrictEqual(ev('AH 10H 7H 5H 2H').tiebreak, [14, 10, 7, 5, 2]);
assert.deepStrictEqual(ev('QS QH QD 9C 4H').tiebreak, [12, 9, 4]);
assert.deepStrictEqual(ev('JS JH 8D 8C AH').tiebreak, [11, 8, 14]);
assert.deepStrictEqual(ev('7S 7H KD 3C 2H').tiebreak, [7, 13, 3, 2]);
assert.deepStrictEqual(ev('AS 10H 7D 5C 2S').tiebreak, [14, 10, 7, 5, 2]);

// ---- 比较 ----
assert.ok(D.compareHands(ev('9S 9H 9D 9C 2H'), ev('8S 8H 8D 8C AH')) > 0);
assert.ok(D.compareHands(ev('AH 10H 7H 5H 2H'), ev('KH QH 7H 5H 2H')) > 0);
assert.ok(D.compareHands(ev('8S 8H 3D 3C AH'), ev('8D 8C 2S 2H KH')) > 0);
assert.ok(D.compareHands(ev('6S 5H 4D 3C 2H'), ev('AH 2C 3D 4S 5H')) > 0);
assert.strictEqual(D.compareHands(ev('AH 10H 7H 5H 2H'), ev('AD 10D 7D 5D 2D')), 0);

// ---- AI 风格分配 ----
{
  const g = new D.DrawPokerGame();
  g.newGame(5);
  const styles = g.seats.slice(1).map(s => s.aiStyle);
  assert.deepStrictEqual(styles, ['balanced', 'tight', 'aggressive', 'bluffer']);
  assert.ok(styles.every(style => D.AI_STYLES[style] && D.AI_STYLES[style].label));
}

// ---- 玩家自由下注与加注金额 ----
{
  const g = new D.DrawPokerGame();
  g.newGame(3);
  g.phase = 'betting';
  g.dealer = 2;
  g.actingSeat = 0;
  assert.strictEqual(g.playerAction('bet', 15), false);
  assert.strictEqual(g.playerAction('bet', 21), false);
  assert.strictEqual(g.playerAction('bet', 5010), false);
  assert.ok(g.playerAction('bet', 80));
  assert.strictEqual(g.currentBet, 80);
  assert.strictEqual(g.seats[0].invested, 80);
  assert.strictEqual(g.seats[0].chips, 4920);
}

{
  const g = new D.DrawPokerGame();
  g.newGame(2);
  g.phase = 'betting';
  g.dealer = 1;
  g.actingSeat = 0;
  g.currentBet = 50;
  g.seats[0].invested = 50;
  assert.strictEqual(g.playerAction('raise', 65), false);
  assert.strictEqual(g.playerAction('raise', 71), false);
  assert.ok(g.playerAction('raise', 120));
  assert.strictEqual(g.currentBet, 120);
  assert.strictEqual(g.seats[0].invested, 120);
  assert.strictEqual(g.seats[0].chips, 4930);
  assert.strictEqual(g.raises, 1);
}

// ---- All-in 与边池 ----
{
  const g = new D.DrawPokerGame();
  g.newGame(3);
  g.phase = 'betting';
  g.dealer = 2;
  g.actingSeat = 0;
  g.seats[0].chips = 120;
  assert.ok(g.playerAction('allin'));
  assert.strictEqual(g.seats[0].chips, 0);
  assert.strictEqual(g.seats[0].allIn, true);
  assert.strictEqual(g.currentBet, 120);
  assert.strictEqual(g.actingSeat, 1);
}

{
  const g = new D.DrawPokerGame();
  g.newGame(3);
  g.seats[0].chips = 950;
  g.seats[1].chips = 900;
  g.seats[2].chips = 800;
  g.seats[0].committed = 50;
  g.seats[1].committed = 100;
  g.seats[2].committed = 200;
  g.seats[0].hand = cards('AS', 'KS', 'QS', 'JS', '10S');
  g.seats[1].hand = cards('9H', '9D', '9C', '9S', '2H');
  g.seats[2].hand = cards('AH', 'AD', '7C', '4S', '3H');
  g.pot = 350;
  g.showdown();
  assert.strictEqual(g.seats[0].chips, 1100);
  assert.strictEqual(g.seats[1].chips, 1000);
  assert.strictEqual(g.seats[2].chips, 900);
  assert.strictEqual(g.result.sidePots.length, 3);
}

// ---- 换牌全换规则 ----
{
  const g = new D.DrawPokerGame();
  assert.ok(g.newGame(2));
  g.deck = D.buildDeck();
  g.seats[0].hand = cards('2C', '3D', '4H', '5S', 'AS');
  g.seats[1].hand = cards('6C', '7D', '8H', '9S', '10H');
  g.phase = 'draw';
  assert.strictEqual(g.maxDiscard(), 5);
  assert.strictEqual(g.playerDiscard([0, 1, 2, 3, 4, 6]), true); // 越界下标被忽略，仍全换
  assert.strictEqual(g.seats[0].hand.length, 5);
}

// ---- 自动理牌 ----
{
  const g = new D.DrawPokerGame();
  g.newGame(2);
  g.seats[0].hand = cards('2C', 'AS', '10H', 'KD', '3S');
  g.setAutoSortHand(true);
  assert.strictEqual(g.getState().autoSortHand, true);
  assert.deepStrictEqual(g.seats[0].hand.map(c => c.id), ['AS', 'KD', '10H', '3S', '2C']);
  g.setAutoSortHand(false);
  assert.strictEqual(g.getState().autoSortHand, false);
}

{
  const g = new D.DrawPokerGame();
  g.newGame(2);
  g.setAutoSortHand(true);
  g.startRound();
  assert.deepStrictEqual(g.seats[0].hand.map(c => c.id), sortedIds(g.seats[0].hand));
}

{
  const g = new D.DrawPokerGame();
  g.newGame(2);
  g.deck = D.buildDeck();
  g.seats[0].hand = cards('2C', '7D', 'AS', '10H', 'KD');
  g.seats[1].hand = cards('3H', '4S', '5C', '6D', '8S');
  g.phase = 'draw';
  g.setAutoSortHand(true);
  assert.ok(g.playerDiscard([0, 1]));
  assert.strictEqual(g.seats[0].hand.length, 5);
  assert.deepStrictEqual(g.seats[0].hand.map(c => c.id), sortedIds(g.seats[0].hand));
}

// ---- 换牌完成后通告每人换牌张数 ----
{
  const g = new D.DrawPokerGame();
  g.newGame(3);
  g.deck = D.buildDeck();
  g.seats[0].hand = cards('2C', '3D', '4H', '7S', '9C');
  g.seats[1].hand = cards('8S', '8H', 'KD', 'QC', '2H');
  g.seats[2].hand = cards('6C', '7D', '8H', '9S', '10H');
  g.phase = 'draw';
  assert.ok(g.playerDiscard([0, 1, 2]));
  assert.strictEqual(g.logs[g.logs.length - 2],
    '换牌完成：你换 3 张，玩家1换 2 张，玩家2没换');
}

{
  const g = new D.DrawPokerGame();
  g.newGame(3);
  g.deck = D.buildDeck();
  g.seats[0].hand = cards('2C', '3D', '4H', '7S', '9C');
  g.seats[1].hand = cards('8S', '8H', 'KD', 'QC', '2H');
  g.seats[2].hand = cards('6C', '7D', '8H', '9S', '10H');
  g.seats[2].folded = true; // 已弃牌的玩家不参与通告
  g.phase = 'draw';
  assert.ok(g.playerDiscard([0, 1, 2]));
  assert.strictEqual(g.logs[g.logs.length - 2], '换牌完成：你换 3 张，玩家1换 2 张');
}

// ---- 庄家轮转：第一手庄家应为 0 号位 ----
{
  const g = new D.DrawPokerGame();
  g.newGame(2);
  g.startRound();
  assert.strictEqual(g.dealer, 0);
  assert.strictEqual(g.handNumber, 1);
}

// ---- 多人摊牌平分底池 ----
{
  const g = new D.DrawPokerGame();
  g.newGame(3);
  g.dealer = 2; // 行动顺序 0,1,2
  g.seats[0].hand = cards('AH', 'KD', 'QC', '10S', '2C');
  g.seats[1].hand = cards('AD', 'KH', 'QD', '10H', '2D');
  g.seats[2].hand = cards('2S', '3H', '4D', '5C', '7S');
  g.seats[0].committed = 30;
  g.seats[1].committed = 30;
  g.seats[2].committed = 30;
  g.pot = 90;
  g.showdown();
  assert.deepStrictEqual(g.result.winners.sort(), [0, 1]);
  assert.strictEqual(g.seats[0].chips, 5045);
  assert.strictEqual(g.seats[1].chips, 5045);
  assert.strictEqual(g.seats[2].chips, 5000);
  assert.strictEqual(g.seats[0].chips + g.seats[1].chips + g.seats[2].chips, 15090);
}

// ---- 整局模拟：真人用与 AI 相同的策略自动打完，2–5 人桌各 100 局 ----
function autoPlay(game) {
  if (game.aiTurnPending()) { game.stepAi(); return true; }
  const s = game.getState();
  if (s.phase === 'setup') throw new Error('尚未开桌');
  if (s.phase === 'idle') { game.startRound(); return true; }
  if (s.phase === 'dealing') { game.finishDeal(); return true; }
  if (s.phase === 'peek') { game.startBetting(); return true; }
  if (s.phase === 'showdown') { game.finishShowdown(); return true; }
  if (s.phase === 'over') return false;
  if (s.phase === 'draw') {
    const flags = D.aiDecideDraw(game.seats[0].hand);
    const idx = flags.map((f, i) => (f ? i : -1)).filter(i => i >= 0);
    return game.playerDiscard(idx);
  }
  if (s.phase === 'betting') {
    if (s.actingSeat == null || !s.seats[s.actingSeat].isHuman) {
      throw new Error('AI 应已自动行动，不应轮空');
    }
    const hand = game.seats[0].hand;
    const ev = D.evaluate(hand);
    const seat = s.seats[0];
    const toCall = s.currentBet - seat.invested;
    const d = D.aiDecision(ev, toCall, s.raises, s.maxRaises, Math.random);
    const chips = seat.chips;
    if (s.currentBet === 0) {
      if (d === 'raise' && chips >= s.bet) return game.playerAction('bet');
      return game.playerAction('check');
    }
    if (d === 'raise' && chips >= toCall + s.bet && s.raises < s.maxRaises) {
      return game.playerAction('raise');
    }
    if (d === 'fold') return game.playerAction('fold');
    if (chips >= toCall) return game.playerAction('call');
    return game.playerAction('fold');
  }
  throw new Error('未处理的状态: ' + s.phase);
}

for (const n of [2, 3, 4, 5]) {
  let maxHands = 0;
  for (let gIdx = 0; gIdx < 100; gIdx++) {
    const g = new D.DrawPokerGame();
    assert.ok(g.newGame(n), '开桌失败 n=' + n);
    let guard = 0;
    while (g.phase !== 'over') {
      assert.ok(autoPlay(g), '行动被拒绝，状态卡住');
      const s = g.getState();
      const total = s.seats.reduce((a, se) => a + se.chips, 0) + s.pot;
      assert.strictEqual(total, n * 5000, '筹码不守恒');
      for (const se of s.seats) assert.ok(se.chips >= 0, '筹码为负');
      if (++guard > 50000) throw new Error('模拟超时 n=' + n);
    }
    maxHands = Math.max(maxHands, g.handNumber);
  }
  console.log(n + ' 人桌 100 局模拟通过（单局最多 ' + maxHands + ' 手）');
}

// ---- 自动理牌开启的整局模拟（3 人桌 30 局） ----
{
  for (let gIdx = 0; gIdx < 30; gIdx++) {
    const g = new D.DrawPokerGame();
    g.newGame(3);
    g.setAutoSortHand(true);
    let guard = 0;
    while (g.phase !== 'over') {
      assert.ok(autoPlay(g), '自动理牌下行动被拒绝');
      const s = g.getState();
      assert.deepStrictEqual(s.seats[0].hand.map(c => c.id), sortedIds(s.seats[0].hand));
      if (++guard > 50000) throw new Error('模拟超时');
    }
  }
  console.log('自动理牌开启的 3 人桌 30 局模拟通过');
}

console.log('牌型判定、比较、全换规则、自动理牌、庄家轮转、底池平分、2–5 人模拟全部通过');
