/* 扇形手牌共享几何测试。 */
const assert = require('node:assert');
const Fan = require('./card-fan-layout.js');

assert.deepStrictEqual(
  [0, 1, 2, 3, 4].map(index => Fan.stagedAngle(index, 5)),
  [-16, -8, 0, 8, 16]
);
assert.deepStrictEqual(
  [0, 1, 2, 3, 4].map(index => Fan.stagedAngle(index, 1)),
  [0, 0, 0, 0, 16]
);
assert.deepStrictEqual(
  [0, 1, 2, 3, 4].map(index => Fan.stagedAngle(index, 2)),
  [0, 0, 0, 8, 16]
);
assert.deepStrictEqual(
  [0, 1, 2, 3, 4].map(index => Fan.arcPosition(index).angle),
  [-16, -8, 0, 8, 16]
);
assert.strictEqual(Fan.arcPosition(2).sin, 0);
assert.strictEqual(Fan.arcPosition(2).rise, 0);
assert.ok(Fan.arcPosition(0).rise > Fan.arcPosition(1).rise);

console.log('CARD FAN LAYOUT TEST OK');
