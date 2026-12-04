# 对话线程分工表

> 多对话协作时使用。各对话互相看不到聊天记录，只共享项目文件；每个对话开始前先读本文件，明确职责和文件边界。

## 当前分工

| 对话标题 | 职责 | 负责文件 | 改动后测试 |
|---------|------|---------|-----------|
| 长期工作规划（本对话） | 产品方向、优先级、阶段路线、依赖关系、跨对话交接；不自行发明具体规则数值，不直接实现功能 | `docs/poker-hand-battle-roadmap.md`、`TODO.md` 的主线排序；具体规则文件只做交接引用 | 文档一致性检查 |
| 规则与逻辑开发 | `poker-hand-battle` 具体规则、规则表、固定牌例、状态机与 AI 设计；规则冻结后再承接对应纯逻辑实现 | `docs/poker-hand-battle-rule-matrix.md`、`docs/poker-hand-battle-draft.md`、`docs/poker-hand-battle-demo-scope.md` 的规则部分；冻结后负责独立规则模块 | 规则测试与必要模拟 |
| 动画开发 | 牌桌动画、动效节奏与独立动画模块 | 新增 `game/shared/animation-*.js/css`、独立动画资源；共享 JS 修改前先协调 | 德州/共享牌桌冒烟、五张抽牌冒烟、桌面冒烟 |
| 美术素材准备（精简续接） | 美术风格、历史顾问、UI 配色、手绘参考与资产、大厅视觉与入口外观 | `docs/art-style.md`、`assets/cards/`、`assets/avatars/`、`assets/ui/`、`game/index.html`（仅布局与文案）、`game/shared/lobby.css`、`game/shared/profile.css`、`game/shared/casino.css`（仅视觉） | 大厅/牌桌截图与相关冒烟 |
| 音效与语音 | 音效、环境音乐、行动语音、来源授权与音频运行时 | `assets/audio/`、`docs/assets.md` 音频部分、音频播放函数；与其他对话共用代码文件时先协调 | 音频冒烟、桌面自动播放测试、相关玩法冒烟 |
| 牌型消消乐原型 | 独立网页原型的纯规则、交互、视觉和后续大厅接入 | `game/poker-match-puzzle/`、`docs/poker-match-puzzle.md`；接入大厅时再协调 `game/index.html` | `rules.test.js`、`smoke.js` |
| 梅花7微信小游戏 | Canvas 小游戏适配、触摸输入、微信开发者工具和上架材料 | `game/poker-match-minigame/`；网页规则以 `game/poker-match-puzzle/rules.js` 为准 | `tools/run-tests.js poker-match` |
| 工具与 Skill 调研 | 调研 Codex 技能与开发工具 | 不直接改游戏代码，结论记入 `docs/` | 无 |
| 设计工具调研 | 调研设计软件（如 Figma） | 不直接改游戏代码 | 无 |

新增对话时，在此表加一行，并给它起一个职责清晰的标题。

## 协作规则

1. 每个对话开头固定一句话声明职责，例如“你只负责音效素材，不碰游戏逻辑”。
2. 同一时间只让一个对话改同一批文件；谁在改哪块，在 `TODO.md` 顶部写一行“当前分工”。
3. 改规则必须先更新 `docs/design.md`；改美术必须同步 `docs/art-style.md`。
4. 提交信息用中文、一次提交只做一件事。
5. 完成功能后，提醒用户亲自测试，并列出建议检查的操作和已知风险。
6. 长对话和图片较多的对话按 `docs/conversation-risk-control.md` 主动做精简续接；出现 `413 Payload Too Large` 后停止向原对话续发，保留并归档原对话。
7. 产品规划和规则定义分开：控制对话只决定方向与优先级，具体规则、数值和牌例由「规则与逻辑开发」写入规则文档。
8. 正式实现必须消费已冻结的规则；实现对话发现歧义时先退回规则对话，不自行补规则。

## 建议以后新增的对话角色

- 发布构建：`desktop/build-portable.ps1` 打包、`desktop/install.ps1` 安装与快捷方式、itch.io 上架。
