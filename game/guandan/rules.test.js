/* 掼蛋纯规则测试：双副牌、级牌、组合、炸弹和队友让牌。 */
const assert = require('node:assert/strict');
const Rules = require('./rules.js');

function card(rank, suit, copy) {
  const actualSuit = suit || 'S';
  const actualCopy = copy || 1;
  if (rank === '小王' || rank === 'SJ') {
    return {
      id: 'SJ-' + actualCopy,
      rank: '小王',
      suit: 'JOKER',
      copy: actualCopy,
      joker: true,
    };
  }
  if (rank === '大王' || rank === 'BJ') {
    return {
      id: 'BJ-' + actualCopy,
      rank: '大王',
      suit: 'JOKER',
      copy: actualCopy,
      joker: true,
    };
  }
  return {
    id: rank + actualSuit + '-' + actualCopy,
    rank,
    suit: actualSuit,
    copy: actualCopy,
  };
}

function duplicates(rank, count) {
  const suits = ['S', 'H', 'D', 'C'];
  const cards = [];
  for (let index = 0; index < count; index++) {
    cards.push(card(
      rank,
      suits[index % suits.length],
      Math.floor(index / suits.length) + 1
    ));
  }
  return cards;
}

function sequence(ranks, suit) {
  return ranks.map((rank, index) =>
    card(rank, suit || ['S', 'H', 'D', 'C'][index % 4], 1));
}

const deck = Rules.createDeck();
assert.equal(deck.length, 108);
assert.equal(new Set(deck.map(item => item.id)).size, 108);
Rules.RANKS.forEach(rank => {
  assert.equal(deck.filter(item => item.rank === rank).length, 8,
    rank + ' 应有 8 张');
});
assert.equal(deck.filter(item => item.rank === '小王').length, 2);
assert.equal(deck.filter(item => item.rank === '大王').length, 2);

assert.equal(Rules.powerValue(card('A'), '7'), 14);
assert.equal(Rules.powerValue(card('7'), '7'), 15);
assert.equal(Rules.powerValue(card('小王'), '7'), 16);
assert.equal(Rules.powerValue(card('大王'), '7'), 17);

const levelPair = Rules.classify(duplicates('7', 2), '7');
const acePair = Rules.classify(duplicates('A', 2), '7');
assert.equal(levelPair.type, 'pair');
assert.equal(levelPair.rank, 15);
assert.equal(Rules.canBeat(levelPair, acePair), true);
assert.equal(Rules.canBeat(acePair, levelPair), false);

const lowStraight = Rules.classify(
  sequence(['A', '2', '3', '4', '5']), '7');
const highStraight = Rules.classify(
  sequence(['10', 'J', 'Q', 'K', 'A']), '7');
assert.equal(lowStraight.type, 'straight');
assert.equal(lowStraight.rank, 5);
assert.equal(highStraight.rank, 14);
assert.equal(Rules.canBeat(highStraight, lowStraight), true);

const pairStraight = Rules.classify(
  duplicates('3', 2).concat(duplicates('4', 2), duplicates('5', 2)), '7');
assert.equal(pairStraight.type, 'pair_straight');
assert.equal(pairStraight.size, 6);
assert.equal(pairStraight.rank, 5);
assert.equal(Rules.classify(
  duplicates('A', 2)
    .concat(duplicates('2', 2), duplicates('3', 2),
      duplicates('4', 2), duplicates('5', 2)),
  '7'
), null, '连对不使用 A2345 环形顺子');

const steelPlate = Rules.classify(
  duplicates('8', 3).concat(duplicates('9', 3)), '7');
assert.equal(steelPlate.type, 'steel_plate');
assert.equal(steelPlate.size, 6);
assert.equal(steelPlate.rank, 9);

const fullHouse = Rules.classify(
  duplicates('Q', 3).concat(duplicates('2', 2)), '7');
assert.equal(fullHouse.type, 'full_house');
assert.equal(fullHouse.rank, 12);
assert.equal(Rules.canBeat(
  fullHouse,
  Rules.classify(duplicates('J', 3).concat(duplicates('A', 2)), '7')
), true);

const bomb4 = Rules.classify(duplicates('9', 4), '7');
const bomb5 = Rules.classify(duplicates('4', 5), '7');
const bomb6 = Rules.classify(duplicates('3', 6), '7');
const straightFlush = Rules.classify(
  sequence(['9', '10', 'J', 'Q', 'K'], 'S'), '7');
const rocket = Rules.classify([
  card('小王', null, 1),
  card('小王', null, 2),
  card('大王', null, 1),
  card('大王', null, 2),
], '7');
assert.equal(bomb4.type, 'bomb');
assert.equal(Rules.canBeat(bomb5, bomb4), true);
assert.equal(Rules.canBeat(straightFlush, bomb5), true);
assert.equal(Rules.canBeat(bomb6, straightFlush), true);
assert.equal(Rules.canBeat(rocket, bomb6), true);
assert.equal(Rules.canBeat(bomb6, rocket), false);

const generated = Rules.generatePlays([
  ...duplicates('3', 2),
  ...duplicates('4', 2),
  ...duplicates('5', 2),
  ...duplicates('6', 8),
], '7');
assert.ok(generated.some(play => play.type === 'pair_straight'));
assert.ok(generated.some(play => play.type === 'bomb' && play.size === 8));

const teammateResponse = Rules.chooseMove(
  [card('8'), card('9'), card('10')],
  Rules.classify([card('6')], '7'),
  '7',
  {
    seat: 0,
    lastSeat: 2,
    partnerCards: 8,
    opponentMinCards: 9,
  }
);
assert.equal(teammateResponse, null, '队友掌控牌权时默认让牌');

const dangerResponse = Rules.chooseMove(
  [card('8'), card('9'), card('10')],
  Rules.classify([card('6')], '7'),
  '7',
  {
    seat: 0,
    lastSeat: 2,
    partnerCards: 8,
    opponentMinCards: 2,
  }
);
assert.ok(dangerResponse && dangerResponse.length === 1,
  '对手可能出完时应尝试接牌');

const protectedBombResponse = Rules.chooseMove(
  [...duplicates('7', 4), card('8', 'S', 1)],
  Rules.classify([card('6')], '2'),
  '2',
  {
    seat: 0,
    lastSeat: 1,
    partnerCards: 8,
    opponentMinCards: 1,
  }
);
assert.equal(protectedBombResponse.length, 1);
assert.equal(protectedBombResponse[0].rank, '8',
  '普通接牌时不应优先拆炸弹');

assert.equal(Rules.teamOf(0), 0);
assert.equal(Rules.teamOf(1), 1);
assert.equal(Rules.teamOf(2), 0);
assert.equal(Rules.teamOf(3), 1);
assert.equal(Rules.nextLevel('2'), '3');
assert.equal(Rules.nextLevel('A'), '2');

console.log('GUANDAN RULES TEST OK');
