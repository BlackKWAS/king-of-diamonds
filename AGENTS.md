# AGENTS.md

项目显示名：**方块K / KING OF DIAMONDS**。内部 `NightCardRoom.exe`、应用 ID 和存储键暂保留，避免旧档案和快捷方式迁移风险。

本文件给 AI 协作者（Codex 等）提供项目上下文，开始工作前先读这里。

## 项目

个人练手牌室：五张抽牌、21 点、德州扑克、炸金花、梭哈、十三水、斗地主、跑得快、斗牛和三公。用户是初学者，目标是熟悉游戏制作完整流程。

- 时间盒：1 个月；单机、不联网；使用本地游戏档案，不创建联网账号。
- 工作节奏：周一至周五开发；周六、周日默认完整休息，不领取开发、构建、试玩或验收任务。
- 工作日任务未完成时优先削减 P2，P0 顺延到下一个工作日，不占用周末补工。
- 核心玩法与规则以 `docs/design.md` 为准，改规则必须先更新文档。

## 技术栈

- 当前主版本：Electron 45 + 原生 HTML/CSS/JS，Windows x64 独立桌面软件。
- 桌面入口：`desktop/main.js`；游戏逻辑：`game/5-card-draw/js/engine.js`；界面与动画：`game/5-card-draw/js/game.js`。
- 桌面构建：`desktop/build-portable.ps1`；安装和快捷方式：`desktop/install.ps1`。
- Godot 4.7.2 版保留在 `godot/`，仅作为实验版本，不能覆盖桌面快捷方式或成为默认交付入口。
- 素材：`assets/cards/` 标准扑克牌 PNG（750×1050px）。
- 逻辑与界面分离：`game/5-card-draw/js/engine.js`（纯逻辑）与 `js/game.js`（界面）。
- 多玩法大厅：`game/index.html`；共享牌型/边池在 `game/shared/cards.js`，登牌、十三水、斗牛和三公规则在 `game/shared/play-rules.js`，共享牌桌 UI 在 `game/shared/`。
- 桌面窗口按 1600×1000 设计，窗口缩放时保持 16:10 和比例。
- 桌面快捷方式和安装目录必须指向 Electron 版 `NightCardRoom.exe`。

## 约定

- 开始改代码前先读 `docs/architecture.md` 与 `docs/code-management.md`；大型共享文件改动完成后运行 `node tools/code-health.js`。
- 新规则优先进入玩法目录的纯规则模块，不再把新玩法逻辑继续塞进 `game/shared/casino-ui.js`。
- `artifacts/`、`output/`、`tmp/`、测试预览图和 Godot `.import` 是本地生成物，不进入普通功能提交。
- 当前可玩范围：大厅当前开放德州扑克、21 点和掼蛋；其余八种玩法暂时灰化暂停，保留代码和入口配置。
- 开发优先级：2026-12-03 起优先方块K桌面主项目，梅花7暂停，黑桃7继续暂停扩充。周六、周日休息。
- 每次完成功能修改、构建和安装后，只有用户明确要求查看实机效果时才打开 `NightCardRoom.exe`；自动化测试必须使用 `CARDROOM_TEST=1` 的隐藏、静音窗口，不得自动弹出可见游戏或播放声音。
- 多对话协作分工见 `docs/roles.md`：每个对话先声明职责，只动自己负责的文件。
- 交付代码用中文注释，保持简单可读，用户要能读懂每一行。
- 所有新增玩家可见文案（标题、副标题、说明、按钮辅助语、提示和占位语）必须先交给用户审核，审核通过后再写入游戏。
- 提交信息用中文、简短，一次提交只做一件事。
- 任务状态保持 `TODO.md` 最新。
- 向用户反馈建议、可选方案、待确认项或修改清单时，每一项前面必须带稳定数字编号，便于用户直接回复“改 3”“删除 5”或“1、4 按建议”。同一轮后续回复应沿用原编号，不要无故重排。
- 每次完成功能改动后，必须明确提醒用户亲自测试，并列出建议检查的操作与已知风险。
- 当前测试优先覆盖方块K本次改动涉及的大厅、桌面入口或具体玩法。
- 五张抽牌逻辑改动跑 `engine.test.js`，其界面改动跑 `smoke.js`。
- 玩家档案、初始资金或资金迁移改动跑 `game/shared/player-profile.test.js`；德州买入/离桌返还改动跑 `game/texas-holdem/buy-in.test.js`。
- 桌面入口改动跑 `desktop/smoke.js`。
- 发布统一运行 `desktop/build-portable.ps1`，安装和快捷方式统一运行 `desktop/install.ps1`。
- 共享牌型改动跑 `game/shared/cards.test.js`；登牌、十三水、斗牛和三公规则改动跑 `game/shared/play-rules.test.js`；多玩法改动跑 `game/smoke-games.js`。
- 不再把 Godot 实验版设为默认入口；迁移与回退记录见 `docs/godot-migration.md`。

## 当前进度

M1 可玩原型完成，M2 打磨中。当前安装版本为 `v0.3.0`。当前优先开发方块K。梅花7网页原型和微信小游戏本地工程已完成，后续验收和上架工作暂停。

`poker-match-puzzle` 当前使用 6×7 牌阵，玩家交换相邻牌组成扑克牌型并触发消除、下落和连锁。网页入口为 `game/poker-match-puzzle/index.html`，微信小游戏入口为 `game/poker-match-minigame/game.js`，尚未接入方块K大厅。规则以 `docs/poker-match-puzzle.md` 为准。

`poker-hand-battle` 是独立于方块K的外显项目，显示名已调整为 **黑桃7 / SPADE 7**；内部目录、存储键和代号暂不迁移，避免破坏现有档案。当前暂停规则扩充，只保留回归与阻断修复。结算动画放在中央出牌区，设置提供 `0.5×–2.0×` 速度并本地记忆；只支持完整演示和“点击跳过”，不得自行增加系统“减少动态效果”降级，除非用户明确要求。
