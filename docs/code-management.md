# 方块K 代码管理流程

本流程用于控制工作区、测试、提交和重构节奏。架构边界见 [architecture.md](architecture.md)。

## 每次开发前

1. 读 `AGENTS.md`、本文和 `docs/architecture.md`。
2. 运行 `git status --short`，确认是否混有其他对话或昨天未提交的改动。
3. 只声明一个本次要完成的边界，例如“德州合法动作”或“大厅手牌布局”。
4. 找到该边界对应的测试；没有测试时先补最小场景测试。

## 开发与测试

推荐的最小闭环：

```text
场景测试
  → 修改一个模块
  → 相关专项测试
  → 相关冒烟测试
  → 查看 diff
  → 更新日志
```

测试选择：

| 改动 | 至少运行 |
|---|---|
| 五张抽牌规则 | `node game/5-card-draw/js/engine.test.js` |
| 五张抽牌界面 | `node game/5-card-draw/smoke.js` |
| 共享牌型 | `node game/shared/cards.test.js` |
| 共享登牌/三张规则 | `node game/shared/play-rules.test.js` |
| 扑克牌型肉鸽 Demo | `node game/poker-hand-battle/rules.test.js` 与 `node game/poker-hand-battle/smoke.js` |
| 大厅 | `node game/shared/lobby-card-fan.test.js` 与 `node game/smoke-games.js` |
| 德州规则或买入 | 对应测试后运行 `node game/smoke-games.js` |
| 桌面入口 | `node desktop/smoke.js` |
| 大型重构 | 专项测试 + 相关冒烟 + `node tools/code-health.js` |

常用套件：

```powershell
node .\tools\run-tests.js --list
node .\tools\run-tests.js quick
node .\tools\run-tests.js lobby
node .\tools\run-tests.js texas
node .\tools\run-tests.js five-card
node .\tools\run-tests.js desktop
```

自动化测试必须使用隐藏、静音窗口。只有用户明确要求实机预览时才打开可见游戏。

## 工作区规则

- 不把截图、录屏、发布包、临时调试文件混入功能提交。
- `artifacts/`、`output/`、`tmp/`、测试预览图和 Godot `.import` 文件已由 `.gitignore` 排除。
- 新素材需要保留来源、授权和替换说明；未知授权素材不能进入发布包。
- 已跟踪文件即使后来符合忽略规则，也不会自动退出版本控制；需要专门提交处理。
- 发现有价值的生成物时，先说明用途，再决定它是发布附件、测试基线还是直接丢弃。

## Git 规则

- 开发分支使用 `codex/` 前缀。
- 一个提交只处理一件事；提交前检查暂存列表。
- 提交信息用中文、简短、可搜索，例如：

```text
提取德州合法动作
修复大厅开扇顺序
归档测试截图忽略规则
```

- 不使用“每日源码备份”代替正常的小提交。备份提交只用于用户明确要求的时间点快照。
- 发布版本以 `VERSION`、`desktop/package.json` 和桌面行为模块中的版本为联合来源，发布前统一读取，不靠记忆。
- 不自动提交大型二进制素材或整个工作区；如需提交，先按类型和用途分组。

## 重构规则

- 采用渐进迁移，不整体重写。
- 先移动纯函数，再移动状态，再改 UI。
- 一次只把一条职责移出大型文件。
- 旧入口可以是薄适配层，但不能再复制一份新规则。
- 新共享模块必须有测试和实际调用方。
- 现有测试未覆盖的行为，先写场景测试锁定结果。

第一批试点固定为德州扑克：

1. 合法动作与最小加注。
2. 一次动作后的下注轮状态。
3. 主池、边池和摊牌结算。
4. AI 观察快照与决策接口。
5. UI 事件适配。

其他玩法只做共享代码回归，不在同一提交中扩大范围。

## 代码健康检查

运行：

```powershell
node .\tools\code-health.js
```

输出包括：

- 生产代码和测试代码行数。
- 超过 `1000 / 2000 / 3000` 行的文件。
- 全局测试钩子数量。
- `setTimeout` / `setInterval` 数量。
- 当前最需要优先拆分的大型文件。

该脚本用于观察趋势，不会自动改代码。重构验收时要保证指标至少不恶化，目标模块应有明确下降。当前快照见 [code-health-baseline.md](code-health-baseline.md)。

## 每日收尾

- 更新 `TODO.md` 的完成项和下一步。
- 更新 `CHANGELOG.md` 与 `docs/changelog/YYYY-MM-DD.md`。
- 记录实际运行的测试，失败项必须说明是本次引入还是既有问题。
- 明确列出需要用户亲自测试的操作和已知风险。
- 检查 `git diff --check`，确认没有空白错误和误提交的生成物。

