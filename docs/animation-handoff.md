# 动画开发交接

最后更新：2026-10-27

## 职责边界

动画开发对话负责牌桌动画、动效节奏和可独立拆分的动画资源，不负责玩法规则、AI、牌型、边池、玩家档案或资金结算。

- 可以修改：新增 `game/shared/animation-*.js`、`game/shared/animation-*.css`、独立动画素材文件，以及只追加独立选择器的 CSS。
- 暂不修改：`game/texas-holdem/holdem.js`、`game/shared/casino-ui.js`、`game/5-card-draw/js/game.js`、玩家档案/经济文件和版本文件。
- 如果动画必须修改共享 JS，先等规则与逻辑开发对话完成当前批次，并取得明确批准。
- 规则和逻辑开发对话继续负责规则状态机、AI、筹码守恒、买入、倒计时、透视和日志回放。
- 音效与语音对话继续负责 `assets/audio/` 和音频播放入口。动画只调用现有音效事件，不覆盖音频资产。

## 交接基线

| 项目 | 状态 |
|------|------|
| 已安装并验证的安全动画基线 | `v0.2.56` |
| 交接时工作区版本 | `v0.2.57` 收口中 |
| 安全基线测试 | `MULTI-GAME SMOKE OK`、`DESKTOP SMOKE OK` |
| 交接时未收口功能 | 买入资金池、30 秒思考时间、管理员透视/预知、日志回放 |

`v0.2.57` 的真实源码状态要等规则与逻辑开发对话完成并发布后，再作为新的动画基线。动画开发可以在这之前设计和编写独立模块，但不能并行改写对方正在修改的共享区域。

## 可直接引用的资产

| 资产 | 路径 | 动画用途 | 约束 |
|------|------|---------|------|
| 52 张牌面、两款牌背 | `assets/cards/` | 发牌、翻牌、开扇、摊牌 | 不覆盖、不改名现有牌面 |
| 五种运行筹码 | `assets/ui/chips/` | 下注、飞行、堆叠、倒塌、收池 | 运行面额为 10、20、50、100、500；不启用已停用的 5 点筹码 |
| 真人和对手半身像 | `assets/avatars/` | 行动高亮、气泡、赢家强调 | 不覆盖用户手绘头像；保留原画白纸底 |
| 台呢与玫瑰木纹理 | `assets/ui/baize-green.jpg`、`assets/ui/rosewood-edge.jpg` | 桌边、光影和环境动效 | 同风格可复用，不直接改写原图 |
| 酒杯和香烟素材 | `assets/ui/whiskey-tumbler.png`、`assets/ui/cigarette*.png/svg` | 氛围互动 | 不覆盖用户手绘源素材 |
| 正式 SFX 与语音 | `assets/audio/`、`assets/audio/voice/` | 与动作节拍同步 | 音频资产归音效对话，动画不覆盖 |

新特效优先放入独立目录或使用 `animation-` 前缀的新文件，避免覆盖现有素材。

## 现有动画入口

共享牌桌的主要入口在 `game/shared/casino-ui.js`：

- `CasinoUI.animateDeckCurve()`：牌叠转向和弧形抬升。
- `CasinoUI.collectDealJobs()`：收集阶段产生的发牌任务。
- `CasinoUI.animateDealJobs()`：发牌飞行、悬停和落桌。
- `CasinoUI.animateFanMovement()`：手牌开扇和整理。
- 摊牌、摊牌核心牌前探与高亮相关函数。
- `CasinoUI.animateBetChips()`：下注筹码拆分与飞行。
- `CasinoUI.animateAllInStack()`：大额整堆推出。
- 筹码倒塌、赢家收池和弃牌飞行相关函数。

德州牌局阶段和座位数据由 `game/texas-holdem/holdem.js` 的 `state()` 提供。五张抽牌在 `game/5-card-draw/js/game.js` 中有独立的发牌、开扇、摊牌、筹码和金币喷发实现。

首选接入方式是监听现有状态和 DOM 钩子，不侵入规则状态机。现有 DOM/状态事件：

- 牌局阶段：`setup`、`dealing`、`preflop`、`flop`、`turn`、`river`、`showdown`、`collecting` 等。
- 座位行动、当前行动者、下注额、公共牌和摊牌结果。
- 已存在的 `.shared-*` 类名和 CSS 变量。

## 必须遵守的动画约束

- 不改变规则结算、AI 决策、筹码金额或行动可用性。
- 不遮挡真人手牌、公共牌、操作菜单和底池关键信息。
- 动画开始、结束和清理都要可重入；重开牌桌或切换人数后不能残留节点和计时器。
- 速度倍率和测试模式要继续生效；新增动画不能绕过或阻塞状态推进。
- 所有新增代码写中文注释，保持简单可读。

## 测试命令

动画改动至少运行：

```powershell
node .\game\smoke-games.js
node .\game\5-card-draw\smoke.js
node .\desktop\smoke.js
```

如动画改动触及规则、筹码拆分或筹码守恒，再运行：

```powershell
node .\game\5-card-draw\js\engine.test.js
```

## 动画侧后续工作

1. 等规则与逻辑开发对话确认 `v0.2.57` 收口，再把该版本记录为动画源码基线。
2. 先做不依赖共享 JS 的视觉层动效：行动高亮、状态过渡、赢家强调和环境光效。
3. 再按独立模块方式补筹码、牌张和摊牌的节奏强化，避免改写现有规则驱动逻辑。
4. 每次完成动画后明确提醒用户亲自测试，并列出建议检查的操作与已知风险。
