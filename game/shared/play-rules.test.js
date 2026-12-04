const assert = require('node:assert');
const Rules = require('./play-rules.js');

function cards(text) {
  return text.split(' ').map(id => ({
    id,
    rank: id.slice(0, -1),
    suit: id.slice(-1),
  }));
}

assert.strictEqual(Rules.classifyPlay(cards('3S')).type, 'single');
assert.strictEqual(Rules.classifyPlay(cards('7S 7H')).type, 'pair');
assert.strictEqual(Rules.classifyPlay(cards('3S 4H 5D 6C 7S')).type, 'straight');
assert.strictEqual(Rules.classifyPlay(cards('8S 8H 8D 3C')).type, 'triple_single');
assert.strictEqual(Rules.classifyPlay(cards('9S 9H 9D 4C 4S')).type, 'triple_pair');
assert.strictEqual(
  Rules.canBeat(Rules.classifyPlay(cards('10S')), Rules.classifyPlay(cards('9H'))),
  true
);
assert.strictEqual(
  Rules.canBeat(Rules.classifyPlay(cards('3S 3H 3D 3C')), Rules.classifyPlay(cards('AS'))),
  true
);

const thirteen = cards(
  'AS AH AD AC 2S 2H 3S 3H 4S 4H 5S 5H 6S'
);
const groups = Rules.autoArrangeThirteen(thirteen);
assert.ok(groups);
assert.strictEqual(groups.front.length, 3);
assert.strictEqual(groups.middle.length, 5);
assert.strictEqual(groups.back.length, 5);
assert.strictEqual(Rules.validateThirteen(groups), true);

assert.strictEqual(Rules.evaluateBull(cards('10S JS QS 3H 7D')).name, '牛牛');
assert.strictEqual(Rules.evaluateBull(cards('10S JS QC AH 8D')).name, '牛9');
assert.strictEqual(Rules.evaluateBull(cards('AS 3H 5D 7C 9S')).name, '无牛');
assert.strictEqual(Rules.evaluateSanGong(cards('JS QH KD')).name, '三公');
assert.strictEqual(Rules.evaluateSanGong(cards('6S 7H 8D')).name, '1点');

console.log('登牌、十三水、斗牛和三公规则测试通过');
