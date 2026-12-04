# 专业动画导入与运行时架构

更新时间：2026-10-28

## 结论

当前 Electron + HTML/CSS/JS 架构可以导入专业动画，不需要换引擎。

但建议先加一层统一的动画播放接口，把游戏事件、动画播放和具体格式解耦。否则 Lottie、Spine、Rive、视频和 CSS 动画会各自散落在 `casino-ui.js`、`game.js` 里，后期难以维护和测试。

## 常见格式与用途

| 软件/格式 | 运行时 | 适合 |
|-----------|--------|------|
| After Effects + Lottie/Bodymovin | `lottie-web` | 标题、Logo、777 特效、UI 动效 |
| Spine | Spine Runtime | 荷官、红桃J、角色动作和换装 |
| Rive | Rive Runtime | 吉祥物、交互状态机、表情 |
| DragonBones | DragonBones Runtime | 2D 骨骼动画，开源方案 |
| Blender / glTF | Three.js / Babylon.js | 3D 筹码、桌面、镜头，成本较高 |
| 序列帧 / 雪碧图 | Canvas / DOM | 短小特效、像素风 |
| WebM / MP4 | 原生 video | 开场、过场、宣传片 |

## 当前架构的影响

### 优势

- 逻辑与界面已经分离，`engine.js` / `holdem.js` 不直接操作 DOM。
- Electron 内置 Chromium 支持 Canvas、WebGL、Web Animations、WebM 和大多数动画运行时。
- 现有牌桌已经有 Promise 等待发牌/摊牌动画，说明异步动画流程可扩展。

### 需要补的地方

- 现在动画直接写在 `casino-ui.js` / `game.js`，没有统一播放器接口。
- 动画和游戏状态容易互相等待，需要明确“什么时候锁操作、什么时候释放”。
- 导入素材会增加安装包体积和内存，需要预加载、懒加载和释放。
- 自动化测试需要“快速/跳过动画”模式。

## 推荐分层

```text
engine.js / holdem.js（纯规则）
        ↓ 事件
TableController（牌桌状态和操作锁）
        ↓
AnimationDirector（统一播放、排队、跳过、完成）
        ↓
CSS/WAAPI / Lottie / Spine / Rive / Video 适配器
```

### AnimationDirector 接口

- `play(name, context)`：播放一个动画。
- `stop(name)`：停止。
- `skip()`：跳过当前动画。
- `wait(name)`：等待完成。
- `setEnabled(false)`：测试/减少动态效果时快速结束。
- `dispose()`：释放运行器和资源。

### 素材清单

每个动画登记：

- 名称和版本。
- 格式与运行时。
- 画布尺寸、锚点、循环方式。
- 时长和可跳过点。
- 触发事件。
- 是否允许同时播放。
- 文件大小和许可。

### 奖励反馈时限

- 玩家操作到第一次明确反馈：目标不超过 `5 秒`。
- 单击、选牌和筹码点击立即响应，目标 `100–300ms`。
- 胜负与奖励结果先以文字、数字、图标或音效确认，再播放长演出。
- 超过 5 秒的演出必须可跳过，且不得锁住下一局或退出操作。
- 多个奖励动画使用队列或合并展示，禁止串行阻塞。
- “减少动态效果”下直接显示最终结果，不能只剩动画占位。

## 推荐使用方式

- 牌面、筹码、按钮的简单移动继续用 CSS/WAAPI，成本最低。
- 红桃J、红桃Q 荷官的角色动作优先用 Spine 或 Rive。
- 标题、777、成就、UI 特效用 Lottie。
- 开场和高额局过场用 Lottie 或短 WebM，必须有跳过。
- 不要把所有动画都做成视频；频繁触发的动画会拖慢节奏、增大体积。

## 看板娘与老虎机动画状态

- 红桃Q：`idle`、`blink`、`greet`、`deal`、`win`、`concerned`、`waiting`。
- 红桃J：`idle`、`wave`、`explain`、`celebrate`。
- 老虎机：`sleepy`、`idle`、`wake`、`spin`、`smallWin`、`bigWin`、`empty`、`cooldown`。
- 所有待机动画低频、低音量，不主动打断牌局；页面隐藏时暂停。
- 动画状态由共享事件触发，角色和老虎机不直接读取游戏规则。

## 性能与发布

- 动画资源按需加载，不进入首屏关键路径。
- 切换桌面/窗口隐藏时暂停动画。
- 每个动画有体积预算；发布前用白名单打包，不把源工程和试听文件带进去。
- Steam Deck/低配机测试帧率和内存。
- Spine 需要商业授权；Rive/Lottie 的运行时和素材授权要逐项记录。

## 迁移步骤

1. 先定义动画事件和时长预算。
2. 建立 `AnimationDirector` 和 CSS 适配器，把现有动画逐步接入。
3. 选一个 Lottie UI 特效做试点。
4. 再选红桃J 或红桃Q 做 Spine/Rive 角色试点。
5. 通过后再批量导入，不要一开始全量重做。

## 排期

- P2/P3，动画素材准备后先做架构和试点。
- 和角色/教程、开场动画、Steam 发布准备一起推进。
