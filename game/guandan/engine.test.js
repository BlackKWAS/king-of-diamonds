/* 掼蛋状态机测试：四名 AI 连续完成多手，检查发牌、回合和升级。 */
const assert = require('node:assert/strict');
const GuandanGame = require('./engine.js');

const bubbles = [];
const game = new GuandanGame({
  render() {},
  showBubble(seat, text) {
    bubbles.push({ seat, text });
  },
}, {
  humanSeat: -1,
});

let completedHands = 0;
let previousLevel = game.level;
for (let hand = 0; hand < 30; hand++) {
  assert.equal(game.startHand(), true);
  assert.equal(game.phase, 'playing');
  const allCards = game.players.flatMap(player => player.hand);
  assert.equal(allCards.length, 108);
  assert.equal(new Set(allCards.map(card => card.id)).size, 108);
  game.players.forEach(player => {
    assert.equal(player.hand.length, 27);
  });

  let steps = 0;
  while (game.phase === 'playing' && steps < 1200) {
    const previousSeat = game.actingSeat;
    const previousCount = game.players.reduce(
      (sum, player) => sum + player.hand.length, 0);
    const acted = game.aiStep();
    assert.equal(acted, true, 'AI 回合不能卡住');
    const nextCount = game.players.reduce(
      (sum, player) => sum + player.hand.length, 0);
    const seatChanged = game.actingSeat !== previousSeat ||
      game.phase === 'settled';
    assert.ok(nextCount < previousCount || seatChanged,
      '每个 AI 动作必须出牌或推进到下一家');
    steps++;
  }
  assert.equal(game.phase, 'settled', '第 ' + (hand + 1) + ' 手未完成');
  assert.ok([0, 1].includes(game.winningTeam));
  assert.notEqual(game.level, previousLevel, '获胜后级牌必须升级');
  previousLevel = game.level;
  completedHands++;
}

assert.equal(completedHands, 30);
assert.ok(bubbles.length > 0, 'AI 出牌和不要时应产生桌面气泡');
assert.equal(game.teamLevels[game.winningTeam], game.level);
assert.equal(game.action('restart'), undefined);
assert.equal(game.level, '2');
assert.equal(game.phase, 'idle');

const hintGame = new GuandanGame({
  render() {},
  showBubble() {},
}, {
  humanSeat: 0,
});
hintGame.startHand();
let hintGuard = 0;
while (hintGame.phase === 'playing' && hintGame.actingSeat !== 0 &&
    hintGuard++ < 20) {
  hintGame.aiStep();
}
if (hintGame.phase === 'playing' && hintGame.actingSeat === 0) {
  hintGame.hint();
  assert.ok(hintGame.lastHint, '提示必须生成可读说明');
  assert.ok(['play', 'pass'].includes(hintGame.lastHint.action));
  assert.ok(hintGame.lastHint.title.length > 0);
  assert.equal(hintGame.state().hintAdvice, hintGame.lastHint);
}

console.log('GUANDAN ENGINE TEST OK');
