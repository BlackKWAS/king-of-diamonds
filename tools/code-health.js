#!/usr/bin/env node
/* 代码健康基线：统计大型文件、测试钩子和定时器，不自动修改代码。 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SOURCE_ROOTS = ['game', 'desktop', 'tools'];
const SOURCE_EXTENSIONS = new Set(['.js', '.css', '.html', '.ps1', '.py']);
const SKIP_DIRECTORIES = new Set([
  '.git',
  '.tools',
  'artifacts',
  'node_modules',
  'output',
  'release',
  'tmp',
]);
const THRESHOLDS = {
  note: 1000,
  review: 2000,
  critical: 3000,
};

function collectFiles(directory, files = []) {
  if (!fs.existsSync(directory)) return files;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (SKIP_DIRECTORIES.has(entry.name)) continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      collectFiles(fullPath, files);
      continue;
    }
    if (!SOURCE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      continue;
    }
    files.push(fullPath);
  }
  return files;
}

function countLines(text) {
  if (!text) return 0;
  return (text.match(/\n/g) || []).length + 1;
}

function isTestFile(relativePath) {
  return /(?:^|\/)(?:smoke(?:-[^/]*)?\.js|[^/]+\.test\.js)$/i.test(
    relativePath
  );
}

function classify(lines) {
  if (lines > THRESHOLDS.critical) return 'critical';
  if (lines > THRESHOLDS.review) return 'review';
  if (lines > THRESHOLDS.note) return 'note';
  return 'normal';
}

const absoluteFiles = SOURCE_ROOTS.flatMap(root =>
  collectFiles(path.join(ROOT, root))
);
const files = absoluteFiles.map(filePath => {
  const relativePath = path.relative(ROOT, filePath).replaceAll('\\', '/');
  const text = fs.readFileSync(filePath, 'utf8');
  return {
    path: relativePath,
    lines: countLines(text),
    bytes: Buffer.byteLength(text),
    test: isTestFile(relativePath),
    globalHooks: (text.match(/\b(?:window|global)\.__/g) || []).length,
    timers:
      (text.match(/\bsetTimeout\s*\(/g) || []).length +
      (text.match(/\bsetInterval\s*\(/g) || []).length,
  };
});

const production = files.filter(file => !file.test);
const tests = files.filter(file => file.test);
const bySize = list => list.slice().sort((left, right) =>
  right.lines - left.lines || left.path.localeCompare(right.path)
);
const productionBySize = bySize(production);
const testsBySize = bySize(tests);
const filesByClass = level => production.filter(file =>
  classify(file.lines) === level
);
const totalLines = list => list.reduce((sum, file) => sum + file.lines, 0);

const result = {
  generatedAt: new Date().toISOString(),
  roots: SOURCE_ROOTS,
  thresholds: THRESHOLDS,
  totals: {
    sourceFiles: files.length,
    productionFiles: production.length,
    testFiles: tests.length,
    productionLines: totalLines(production),
    testLines: totalLines(tests),
  },
  debt: {
    note: filesByClass('note').map(file => file.path),
    review: filesByClass('review').map(file => file.path),
    critical: filesByClass('critical').map(file => file.path),
    globalHooks: files.reduce((sum, file) => sum + file.globalHooks, 0),
    timers: files.reduce((sum, file) => sum + file.timers, 0),
  },
  largestProduction: productionBySize.slice(0, 15),
  largestTests: testsBySize.slice(0, 10),
};

if (process.argv.includes('--json')) {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  process.exit(0);
}

console.log('CODE HEALTH');
console.log('===========');
console.log(`生产文件 ${result.totals.productionFiles} 个 / ` +
  `${result.totals.productionLines} 行`);
console.log(`测试与冒烟 ${result.totals.testFiles} 个 / ` +
  `${result.totals.testLines} 行`);
console.log(`全局测试钩子 ${result.debt.globalHooks} 处；` +
  `定时器 ${result.debt.timers} 处`);
console.log(`阈值：${THRESHOLDS.note} / ${THRESHOLDS.review} / ` +
  `${THRESHOLDS.critical} 行`);
console.log(`高优先级文件 ${result.debt.critical.length} 个；` +
  `需拆分审查 ${result.debt.review.length} 个；` +
  `需说明 ${result.debt.note.length} 个`);
console.log('');
console.log('最大的生产文件：');
for (const file of result.largestProduction) {
  console.log(
    `${String(file.lines).padStart(5)}  ` +
    `${classify(file.lines).padEnd(8)}  ${file.path}`
  );
}
console.log('');
console.log('最大的测试与冒烟文件：');
for (const file of result.largestTests) {
  console.log(
    `${String(file.lines).padStart(5)}  ` +
    `${classify(file.lines).padEnd(8)}  ${file.path}`
  );
}

