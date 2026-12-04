const assert = require('node:assert');
const Cards = require('./cards.js');

function cards(text) {
  return text.split(' ').map(id => ({
    id,
    rank: id.slice(0, -1),
    suit: id.slice(-1),
  }));
}

assert.strictEqual(Cards.evaluate5(cards('AS KS QS JS 10S')).name, '皇家同花顺');
assert.strictEqual(Cards.evaluate5(cards('9H 9D 9C 9S 2H')).name, '四条');
assert.strictEqual(Cards.evaluate5(cards('3S 3H 3D 7C 7H')).name, '葫芦');
assert.strictEqual(Cards.evaluate5(cards('AH 2C 3D 4S 5H')).name, '顺子');
assert.strictEqual(Cards.best5Of7(cards('AS KS QS JS 10S 2H 3C')).name, '皇家同花顺');
assert.strictEqual(Cards.evaluateZhaJinHua(cards('7S 7H 7D')).name, '豹子');
assert.strictEqual(Cards.evaluateZhaJinHua(cards('9H 8H 7H')).name, '同花顺');
assert.strictEqual(Cards.evaluateZhaJinHua(cards('AH 2S 3D')).name, '顺子');

const players = [
  { chips: 900, committed: 100, folded: false, cards: cards('AS KS QS JS 10S') },
  { chips: 800, committed: 200, folded: false, cards: cards('9H 9D 9C 9S 2H') },
  { chips: 950, committed: 50, folded: true, cards: [] },
];
const result = Cards.awardPots(players, hand => Cards.evaluate5(hand));
assert.ok(result.awards.length >= 2);
assert.strictEqual(players[0].chips + players[1].chips + players[2].chips, 3000);

console.log('共享牌型、三张牌与边池测试通过');
