/* 掼蛋 MVP 纯规则：双副牌、级牌、牌型判断、比较和基础 AI。 */
(function (root) {
  'use strict';

  const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const SUITS = ['S', 'H', 'D', 'C'];
  const NATURAL_VALUE = Object.fromEntries(
    RANKS.map((rank, index) => [rank, index + 2])
  );
  const TYPE_NAME = {
    single: '单张',
    pair: '对子',
    triple: '三条',
    full_house: '三带二',
    straight: '顺子',
    pair_straight: '连对',
    steel_plate: '钢板',
    bomb: '炸弹',
    straight_flush: '同花顺',
    rocket: '四王',
  };

  function createDeck() {
    const deck = [];
    for (let copy = 1; copy <= 2; copy++) {
      SUITS.forEach(suit => {
        RANKS.forEach(rank => {
          deck.push({
            id: rank + suit + '-' + copy,
            rank,
            suit,
            copy,
          });
        });
      });
      deck.push({
        id: 'SJ-' + copy,
        rank: '小王',
        suit: 'JOKER',
        copy,
        joker: true,
      });
      deck.push({
        id: 'BJ-' + copy,
        rank: '大王',
        suit: 'JOKER',
        copy,
        joker: true,
      });
    }
    return deck;
  }

  function shuffle(deck, random) {
    const rng = typeof random === 'function' ? random : Math.random;
    const output = deck.slice();
    for (let index = output.length - 1; index > 0; index--) {
      const target = Math.floor(rng() * (index + 1));
      [output[index], output[target]] = [output[target], output[index]];
    }
    return output;
  }

  function naturalValue(card) {
    if (!card || card.joker) return 0;
    return NATURAL_VALUE[String(card.rank)] || 0;
  }

  function powerValue(card, level) {
    if (!card) return 0;
    if (card.rank === '小王') return 16;
    if (card.rank === '大王') return 17;
    return card.rank === level ? 15 : naturalValue(card);
  }

  function sortCards(cards, level) {
    return cards.slice().sort((left, right) =>
      powerValue(left, level) - powerValue(right, level) ||
      String(left.suit).localeCompare(String(right.suit)) ||
      String(left.id).localeCompare(String(right.id))
    );
  }

  function groupCards(cards) {
    const groups = new Map();
    cards.forEach(card => {
      if (!groups.has(card.rank)) groups.set(card.rank, []);
      groups.get(card.rank).push(card);
    });
    return groups;
  }

  function consecutive(values) {
    return values.every((value, index) =>
      index === 0 || value === values[index - 1] + 1
    );
  }

  function sequenceHigh(values, allowWheel) {
    const sorted = [...new Set(values)].sort((left, right) => left - right);
    if (sorted.length !== values.length) return 0;
    if (allowWheel !== false &&
        sorted.join(',') === '2,3,4,5,14') return 5;
    return consecutive(sorted) ? sorted[sorted.length - 1] : 0;
  }

  function bombTier(combo) {
    if (!combo || !combo.bomb) return 0;
    if (combo.type === 'rocket') return 99;
    if (combo.type === 'straight_flush') return 5.5;
    return combo.size;
  }

  function classify(cards, level) {
    if (!Array.isArray(cards) || !cards.length) return null;
    const sorted = sortCards(cards, level);
    const groups = [...groupCards(sorted).entries()]
      .map(([rank, list]) => ({ rank, cards: list }))
      .sort((left, right) =>
        right.cards.length - left.cards.length ||
        powerValue(right.cards[0], level) - powerValue(left.cards[0], level)
      );
    const count = sorted.length;
    const values = sorted.map(naturalValue).sort((left, right) => left - right);
    const uniqueValues = [...new Set(values)];
    const jokers = sorted.filter(card => card.joker);

    if (count === 4 && jokers.length === 4 &&
        jokers.filter(card => card.rank === '小王').length === 2 &&
        jokers.filter(card => card.rank === '大王').length === 2) {
      return {
        type: 'rocket',
        name: TYPE_NAME.rocket,
        rank: 17,
        size: 4,
        bomb: true,
        cards: sorted,
      };
    }

    if (count >= 4 && groups.length === 1 && !groups[0].cards[0].joker) {
      return {
        type: 'bomb',
        name: TYPE_NAME.bomb,
        rank: powerValue(groups[0].cards[0], level),
        size: count,
        bomb: true,
        cards: sorted,
      };
    }

    if (count === 5 && groups.length === 5 &&
        new Set(sorted.map(card => card.suit)).size === 1 &&
        !jokers.length) {
      const high = sequenceHigh(values);
      if (high) {
        return {
          type: 'straight_flush',
          name: TYPE_NAME.straight_flush,
          rank: high,
          size: 5,
          bomb: true,
          cards: sorted,
        };
      }
    }

    if (count === 5 && groups.length === 2 &&
        groups[0].cards.length === 3 && groups[1].cards.length === 2) {
      return {
        type: 'full_house',
        name: TYPE_NAME.full_house,
        rank: powerValue(groups[0].cards[0], level),
        size: 5,
        bomb: false,
        cards: sorted,
      };
    }

    if (count === 1) {
      return {
        type: 'single',
        name: TYPE_NAME.single,
        rank: powerValue(sorted[0], level),
        size: 1,
        bomb: false,
        cards: sorted,
      };
    }

    if (count === 2 && groups.length === 1) {
      return {
        type: 'pair',
        name: TYPE_NAME.pair,
        rank: powerValue(sorted[0], level),
        size: 2,
        bomb: false,
        cards: sorted,
      };
    }

    if (count === 3 && groups.length === 1) {
      return {
        type: 'triple',
        name: TYPE_NAME.triple,
        rank: powerValue(sorted[0], level),
        size: 3,
        bomb: false,
        cards: sorted,
      };
    }

    if (count >= 5 && groups.length === count && !jokers.length) {
      const high = sequenceHigh(values);
      if (high && uniqueValues.length === count) {
        return {
          type: 'straight',
          name: TYPE_NAME.straight,
          rank: high,
          size: count,
          bomb: false,
          cards: sorted,
        };
      }
    }

    if (count >= 6 && count % 2 === 0 &&
        groups.length === count / 2 &&
        groups.every(group => group.cards.length === 2) &&
        !jokers.length) {
      const high = sequenceHigh(uniqueValues, false);
      if (high) {
        return {
          type: 'pair_straight',
          name: TYPE_NAME.pair_straight,
          rank: high,
          size: count,
          bomb: false,
          cards: sorted,
        };
      }
    }

    if (count >= 6 && count % 3 === 0 &&
        groups.length === count / 3 &&
        groups.every(group => group.cards.length === 3) &&
        !jokers.length) {
      const high = sequenceHigh(uniqueValues, false);
      if (high) {
        return {
          type: 'steel_plate',
          name: TYPE_NAME.steel_plate,
          rank: high,
          size: count,
          bomb: false,
          cards: sorted,
        };
      }
    }

    return null;
  }

  function canBeat(candidate, previous) {
    if (!candidate) return false;
    if (!previous) return true;
    if (candidate.type === 'rocket') return previous.type !== 'rocket';
    if (previous.type === 'rocket') return false;
    if (candidate.bomb || previous.bomb) {
      if (!candidate.bomb) return false;
      if (!previous.bomb) return true;
      const candidateTier = bombTier(candidate);
      const previousTier = bombTier(previous);
      return candidateTier > previousTier ||
        (candidateTier === previousTier && candidate.rank > previous.rank);
    }
    return candidate.type === previous.type &&
      candidate.size === previous.size &&
      candidate.rank > previous.rank;
  }

  function teamOf(seat) {
    return Number(seat) % 2;
  }

  function nextLevel(level) {
    const index = RANKS.indexOf(String(level));
    if (index < 0 || index === RANKS.length - 1) return RANKS[0];
    return RANKS[index + 1];
  }

  function contiguousRuns(values) {
    const sorted = [...new Set(values)].sort((left, right) => left - right);
    const runs = [];
    let current = [];
    sorted.forEach(value => {
      if (!current.length || value === current[current.length - 1] + 1) {
        current.push(value);
      } else {
        if (current.length) runs.push(current);
        current = [value];
      }
    });
    if (current.length) runs.push(current);
    return runs;
  }

  function generatePlays(hand, level) {
    const groups = groupCards(hand);
    const entries = [...groups.entries()]
      .map(([rank, cards]) => ({
        rank,
        cards: sortCards(cards, level),
        value: powerValue(cards[0], level),
      }))
      .sort((left, right) => left.value - right.value);
    const plays = [];
    const seen = new Set();
    const add = cards => {
      const combo = classify(cards, level);
      if (!combo) return;
      const key = combo.type + ':' + combo.size + ':' + combo.rank + ':' +
        combo.cards.map(card => card.id).sort().join('|');
      if (seen.has(key)) return;
      seen.add(key);
      plays.push(combo);
    };

    entries.forEach(entry => {
      add([entry.cards[0]]);
      if (entry.cards.length >= 2) add(entry.cards.slice(0, 2));
      if (entry.cards.length >= 3) add(entry.cards.slice(0, 3));
      for (let size = 4; size <= Math.min(8, entry.cards.length); size++) {
        add(entry.cards.slice(0, size));
      }
    });

    const triples = entries.filter(entry => entry.cards.length >= 3);
    const pairs = entries.filter(entry => entry.cards.length >= 2);
    triples.forEach(triple => {
      pairs
        .filter(pair => pair.rank !== triple.rank)
        .sort((left, right) => left.value - right.value)
        .slice(0, 3)
        .forEach(pair => add(triple.cards.slice(0, 3)
          .concat(pair.cards.slice(0, 2))));
    });

    const naturalEntries = entries
      .filter(entry => !entry.cards[0].joker)
      .map(entry => ({ ...entry, value: naturalValue(entry.cards[0]) }));
    const firstByValue = new Map();
    naturalEntries.forEach(entry => {
      if (!firstByValue.has(entry.value)) firstByValue.set(entry.value, entry);
    });
    const naturalValues = [...firstByValue.keys()];
    contiguousRuns(naturalValues).forEach(run => {
      for (let length = 5; length <= run.length; length++) {
        for (let start = 0; start + length <= run.length; start++) {
          add(run.slice(start, start + length)
            .map(value => firstByValue.get(value).cards[0]));
        }
      }
    });
    if ([2, 3, 4, 5, 14].every(value => firstByValue.has(value))) {
      add([2, 3, 4, 5, 14].map(value =>
        firstByValue.get(value).cards[0]));
    }

    const pairValues = entries
      .filter(entry => !entry.cards[0].joker && entry.cards.length >= 2)
      .map(entry => naturalValue(entry.cards[0]));
    contiguousRuns(pairValues).forEach(run => {
      for (let length = 3; length <= run.length; length++) {
        for (let start = 0; start + length <= run.length; start++) {
          add(run.slice(start, start + length)
            .flatMap(value => firstByValue.get(value).cards.slice(0, 2)));
        }
      }
    });

    const tripleValues = entries
      .filter(entry => !entry.cards[0].joker && entry.cards.length >= 3)
      .map(entry => naturalValue(entry.cards[0]));
    contiguousRuns(tripleValues).forEach(run => {
      for (let length = 2; length <= run.length; length++) {
        for (let start = 0; start + length <= run.length; start++) {
          add(run.slice(start, start + length)
            .flatMap(value => firstByValue.get(value).cards.slice(0, 3)));
        }
      }
    });

    SUITS.forEach(suit => {
      const suited = new Map();
      hand.filter(card => card.suit === suit).forEach(card => {
        const value = naturalValue(card);
        if (value && !suited.has(value)) suited.set(value, card);
      });
      const values = [...suited.keys()].sort((left, right) => left - right);
      contiguousRuns(values).forEach(run => {
        for (let start = 0; start + 5 <= run.length; start++) {
          add(run.slice(start, start + 5).map(value => suited.get(value)));
        }
      });
      if ([2, 3, 4, 5, 14].every(value => suited.has(value))) {
        add([2, 3, 4, 5, 14].map(value => suited.get(value)));
      }
    });

    const smallJokers = hand.filter(card => card.rank === '小王')
      .slice(0, 2);
    const bigJokers = hand.filter(card => card.rank === '大王')
      .slice(0, 2);
    if (smallJokers.length === 2 && bigJokers.length === 2) {
      add(smallJokers.concat(bigJokers));
    }
    return plays;
  }

  function breakPenalty(combo, hand) {
    if (combo.bomb) return 0;
    const counts = new Map();
    hand.forEach(card => {
      if (!counts.has(card.rank)) counts.set(card.rank, 0);
      counts.set(card.rank, counts.get(card.rank) + 1);
    });
    return combo.cards.reduce((sum, card) =>
      sum + (counts.get(card.rank) >= 4 ? 4 : 0), 0);
  }

  function chooseMove(hand, previous, level, context) {
    const options = context || {};
    const candidates = generatePlays(hand, level)
      .filter(play => canBeat(play, previous));
    if (!candidates.length) return null;

    const finishing = candidates.find(play =>
      play.cards.length === hand.length);
    if (finishing) return finishing.cards;

    if (previous && Number.isInteger(options.lastSeat) &&
        Number.isInteger(options.seat) &&
        teamOf(options.lastSeat) === teamOf(options.seat)) {
      const opponentDanger = Number(options.opponentMinCards) <= 3;
      const partnerDanger = Number(options.partnerCards) <= 3;
      if (!opponentDanger || partnerDanger) return null;
    }

    if (!previous) {
      candidates.sort((left, right) =>
        breakPenalty(left, hand) - breakPenalty(right, hand) ||
        Number(left.bomb) - Number(right.bomb) ||
        right.size - left.size ||
        left.rank - right.rank
      );
      return candidates[0].cards;
    }

    const normal = candidates.filter(play => !play.bomb);
    let pool = normal.length ? normal : candidates;
    if (normal.length && Number(options.opponentMinCards) > 3) pool = normal;
    pool.sort((left, right) =>
      breakPenalty(left, hand) - breakPenalty(right, hand) ||
      Number(left.bomb) - Number(right.bomb) ||
      left.rank - right.rank ||
      left.size - right.size
    );
    return pool[0].cards;
  }

  const api = {
    RANKS,
    SUITS,
    createDeck,
    shuffle,
    naturalValue,
    powerValue,
    sortCards,
    classify,
    canBeat,
    bombTier,
    teamOf,
    nextLevel,
    generatePlays,
    chooseMove,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) root.CasinoGuandanRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
