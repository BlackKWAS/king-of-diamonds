#!/usr/bin/env node
/* 按开发边界运行测试套件，默认使用隐藏、静音的桌面测试环境。 */
'use strict';

const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

const suites = {
  logic: [
    'game/5-card-draw/js/engine.test.js',
    'game/shared/cards.test.js',
    'game/shared/play-rules.test.js',
    'game/shared/player-profile.test.js',
    'game/texas-holdem/buy-in.test.js',
    'game/guandan/rules.test.js',
    'game/guandan/engine.test.js',
  ],
  lobby: [
    'game/shared/card-fan-layout.test.js',
    'game/shared/lobby-card-fan.test.js',
  ],
  texas: [
    'game/texas-holdem/buy-in.test.js',
    'game/texas-holdem/buy-in.ui.test.js',
    'game/texas-holdem/slot-entry.test.js',
    'game/texas-holdem/chip-drag.test.js',
  ],
  blackjack: [
    'game/blackjack/chip-drag.test.js',
  ],
  guandan: [
    'game/guandan/rules.test.js',
    'game/guandan/engine.test.js',
    'game/guandan/smoke.js',
  ],
  'poker-hand-battle': [
    'game/poker-hand-battle/rules.test.js',
    'game/poker-hand-battle/simulate.js',
    'game/poker-hand-battle/smoke.js',
  ],
  'poker-match': [
    'game/poker-match-puzzle/rules.test.js',
    'game/poker-match-puzzle/smoke.js',
    'game/poker-match-minigame/progress.test.js',
    'game/poker-match-minigame/audio.test.js',
    'game/poker-match-minigame/smoke.js',
    'game/poker-match-minigame/preview-smoke.js',
  ],
  'five-card': [
    'game/5-card-draw/js/engine.test.js',
    'game/5-card-draw/smoke.js',
  ],
  desktop: [
    'desktop/smoke.js',
  ],
};

suites.quick = [...new Set([
  ...suites.logic,
  ...suites.lobby,
])];

function printHelp() {
  console.log('用法: node tools/run-tests.js <套件>');
  console.log('空参数默认运行 quick。');
  console.log('');
  for (const [name, scripts] of Object.entries(suites)) {
    console.log(`${name.padEnd(10)} ${scripts.length} 项`);
  }
}

const suiteName = process.argv[2] || 'quick';
if (suiteName === '--help' || suiteName === '-h' || suiteName === '--list') {
  printHelp();
  process.exit(0);
}

const scripts = suites[suiteName];
if (!scripts) {
  console.error(`未知测试套件: ${suiteName}`);
  printHelp();
  process.exit(2);
}

const failures = [];
console.log(`TEST SUITE: ${suiteName}`);
console.log(`共 ${scripts.length} 项`);
for (const [index, script] of scripts.entries()) {
  console.log('');
  console.log(`[${index + 1}/${scripts.length}] ${script}`);
  const result = spawnSync(
    process.execPath,
    [path.join(ROOT, script)],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        CARDROOM_TEST: '1',
      },
      stdio: 'inherit',
    }
  );
  if (result.error) {
    failures.push({ script, reason: result.error.message });
  } else if (result.status !== 0) {
    failures.push({
      script,
      reason: `退出码 ${result.status == null ? result.signal : result.status}`,
    });
  }
}

console.log('');
if (failures.length) {
  console.error(`FAILED: ${failures.length} / ${scripts.length}`);
  for (const failure of failures) {
    console.error(`- ${failure.script}: ${failure.reason}`);
  }
  process.exitCode = 1;
} else {
  console.log(`TEST SUITE OK: ${suiteName} (${scripts.length})`);
}

