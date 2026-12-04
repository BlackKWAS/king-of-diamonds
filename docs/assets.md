# 素材清单与替换指南

最后盘点：2026-10-29

## 总览

| 分类 | 文件数 | 占用 | 运行时是否使用 |
|------|-------:|-----:|----------------|
| `assets/cards/` | 64 | 9.26 MB | 52 张牌面与牌背使用；模板与预览不使用 |
| `assets/audio/` | 2438 | 104.03 MB | 正式 SFX、五套玩家男声、女荷官与试听归档混合；只加载正式路径 |
| `assets/avatars/` | 6 | 1.08 MB | 当前半身像使用；上一版头像保留 |
| `assets/ui/` | 32 | 5.60 MB | 当前牌桌、纹理、道具和筹码使用 |
| `assets/fonts/` | 15 | 1.46 MB | 七套本地字体与授权说明 |
| `assets/animation/` | 8 | 12.51 MB | 当前老虎机视频、海报和旧启动候选 |
| 合计 | 2563 | **133.94 MB** | — |

素材没有构建步骤，全部使用相对路径加载；当前安装包体积主要增量来自语音、候选图和备份素材。

## 扑克牌

| 文件/规则 | 数量与规格 | 用途 | 说明 |
|-----------|------------|------|------|
| `{点数}{花色}.png` | 52 张，750×1050 RGBA | 运行时牌面 | CC0 版本；点数 A、2–10、J、Q、K；花色 S/H/D/C |
| `card_back.png` | 750×1050 RGBA | 默认牌背、桌面牌叠 | 居中垂直长菱形网格、白边、筹码蓝单圈内描边、`KING OF DIAMONDS` |
| `card_back-members-band-{navy,oxblood,forest,graphite}.svg` | 750×1050 矢量 | 四款牌背配色源文件 | 居中垂直长菱形网格、白边、同色单圈内描边、中央单色横带 |
| `card_back-ornate.svg` | 1500×2100 矢量 | 第二款牌背 | 来自同一 CC0 包的奖励牌背，可在设置中切换 |
| `card_template.png` | 750×1050 | 打印模板 | 运行时未引用 |
| `preview.png` | 740×512 | 素材预览 | 运行时未引用 |
| `import_cc0_deck.py` | 导入脚本 | 从 CC0 PNG 包转换 | 自动改名并缩放到 750×1050 |
| `make_legacy_cards.py` | 旧版生成器 | 生成最初的简化牌面 | 不要用它覆盖 CC0 牌面 |
| `LICENSE-CC0.txt` / `SOURCE.md` | 授权与来源 | 发布合规 | CC0 1.0，可商业使用 |

牌面来源：Austin Gabriel 的 [Public Domain and CC0 Playing Cards](https://github.com/AustinGabriel/Public-Domain-and-CC0-Playing-Cards)。
原始图片为 1500×2100 RGBA，包含 52 张正牌、红/蓝牌背、Joker 和奖励牌；本项目使用 52 张正牌，正式牌背已替换为原创白底 Members Band。

由于 J/Q/K 牌面带有精细插画，整套牌面约 9.26MB。若后续做网页发布版，可再转 WebP 或做 PNG 量化压缩。

替换要求：

- 建议保持 750×1050（5:7）和透明圆角，文件名不变即可直接替换。
- 52 张牌的角标位置、字号和花色必须一致，否则扇形重叠时会显得参差。
- 如果换了命名或改为 WebP/JPG，需要修改 `game/5-card-draw/js/game.js` 里的 `IMG_DIR` 与 `cardImg()`。
- 打印版建议 300 DPI，并保留安全边距；`card_template.png` 可作为参考。
- 共享牌桌设置可为会员色带选择筹码蓝、筹码红、墨绿或石墨单色横带；筹码蓝使用 10 点筹码色 `#2E4D8F`，筹码红使用 50 点筹码色 `#8A2638`。白底垂直菱形网格保持居中并采用较清晰的蓝灰线，白边只保留同色单圈内描边。
- 牌背款式通过 `five-card-draw-card-back-design` 保存在本地；共享玩法会读取同一设置。当前提供会员色带与雕花两款，`classic` 键名保留以兼容旧设置。
- 会员色带配色通过 `five-card-draw-card-back-color` 保存在本地；旧设置没有该字段时默认使用海军蓝。

## 音频

音频部分自 2026-10-27 起由“音效与语音”对话维护。当前共 2437 个文件、约 104.03 MB：

| 层级 | 文件数 | 占用 | 运行时状态 |
|------|-------:|-----:|------------|
| `assets/audio/` 根目录 | 22 | 2.97 MB | 14 个正式 SFX；6 个旧 WAV、README 和生成脚本不加载 |
| `assets/audio/incoming/` | 19 | 1.80 MB | 17 个原始文件、1 个 ZIP 和说明；只作来源归档，不加载 |
| `assets/audio/voice/` | 2396 | 99.26 MB | 含五套玩家男声、女荷官、试听和备份 |
| `assets/audio/voice/neural/` | 2300 | 94.78 MB | 当前运行时语音来源 |

| 文件 | 角色 | 时长 | 峰值 | 状态 |
|------|------|-----:|-----:|------|
| `deal1.mp3` | 换牌点选 | 0.624s | 0.902 | 使用 |
| `deal2.mp3` | 初始发牌变体 | 0.504s | 0.287 | 使用 |
| `deal3.mp3` | 初始发牌变体 | 0.360s | 1.000 | 使用 |
| `deal4.mp3` | 初始发牌变体 | 0.624s | 0.902 | 使用；与 `deal1` 波形基本相同 |
| `bet.mp3` | 下注 / 跟注 | 0.408s | 1.000 | 使用；音量已压缩 |
| `raise.mp3` | 加注 | 0.768s | 1.000 | 使用；音调略高、音量更高 |
| `shuffle.mp3` | 每手结束洗牌 | 0.648s | 1.000 | 使用 |
| `drink.mp3` | 点击酒杯喝酒 | 2.592s | 0.287 | 使用；已做响度补偿 |
| `pour.mp3` | 空杯续杯倒酒 | 7.056s | 1.000 | 使用；播放约 2 秒后淡出 |
| `lighter.mp3` | 点烟打火机 | — | — | 使用 |
| `smoke.mp3` | 吸烟吸入 | — | — | 使用 |
| `cough.mp3` | 连续抽烟后咳嗽 | — | — | 使用 |
| `win-cashier.mp3` | 方块K真人赢钱收银机声 | — | — | 使用；牌桌每手一次、旧老虎机结束一次；梅花7已改用 Kenney CC0 音效 |
| `slot-ticker.wav` | 老虎机旋转棘轮 tick | 0.080s | — | 使用；随视频进度减速，视频结束停止 |
| `casino-ambience.mp3` | 循环环境音乐 | 约 3 分钟 | — | 使用；默认低音量 |
| `deal-1/2/3.wav` | 程序生成发牌声 | 0.097–0.121s | ~0.72 | **未使用**（旧版） |
| `land-1/2/3.wav` | 程序生成落桌声 | 0.180s | ~0.66 | **未使用**（旧版） |
| `make_deal_sounds.py` | 默认音效生成器 | — | — | 工具，不参与运行时 |

生产声线目录：

| 目录 | 文件数 | 占用 | 用途 |
|------|-------:|-----:|------|
| `voice/neural/andrew/` | 534 | 18.15 MB | 玩家行动、随机口语和金额单句；含未全部引用的生成余量 |
| `voice/neural/brian/` | 534 | 20.72 MB | 玩家行动、随机口语和金额单句；含未全部引用的生成余量 |
| `voice/neural/christopher/` | 284 | 12.80 MB | 美式成熟男声，Check 起音清晰 |
| `voice/neural/guy/` | 284 | 12.95 MB | 更厚实的美式低沉男声 |
| `voice/neural/ryan/` | 284 | 12.80 MB | 带颗粒感的英式成熟男声 |
| `voice/neural/dealer/` | 13 | 0.64 MB | Libby 女荷官牌型、Winner 和倒计时提醒 |
| `voice/neural/dealer-detail/` | 360 | 16.58 MB | Libby 女荷官赢家姓名、编号和详细牌型 |

`liam/`、`onyx/` 目前各有 3 条试听，尚未接入正式声线池；其他 `*-samples/`、`check-variants/` 和 `backup-*` 为试听或回退素材。五套玩家男声会按座位稳定随机分配，荷官固定使用 Libby 女声。

替换要求：

- 建议 MP3/WAV、48kHz；时长保持接近，避免节奏突变。
- 同名覆盖即可，不需要改代码；新增文件则需要更新 `game.js` 顶部的 `DEAL_SOUNDS`、`BET_SOUNDS`、`RAISE_SOUNDS`、`EXCHANGE_SOUNDS`、`SHUFFLE_SOUNDS`。
- 音量在不同文件中差异较大时，在对应 `play*Sound()` 中调整 `volume` 或 `DEAL_GAINS`。
- `assets/audio/incoming/` 是预留的素材收件目录，可以放原文件，确认后再改名接入。
- 用户提供的素材来源记录在 `assets/audio/README.md`；当前缺少原始链接和明确授权条款，作为公开发布阻塞项。
- 2026-10-27 静态核对：代码直接引用的 14 个正式 SFX，以及行动、常用金额、荷官牌型和赢家编号共 222 个语音路径均存在。

## 头像、座椅与牌室道具

| 文件 | 规格 | 用途 |
|------|------|------|
| `assets/avatars/player.png` | 512×620 RGB | 真人玩家完整手绘半身像，保留白纸底和黑色铅笔线 |
| `assets/avatars/opponent-default.png` | 512×620 RGB | 新版黑老大默认对手半身像，与胡克头像按座位交替 |
| `assets/avatars/opponent-default-previous.png` | 512×620 RGB | 上一版黑老大头像，保留回退 |
| `assets/avatars/opponent-hook.png` | 512×620 RGB | 用户提供的胡克铅笔半身像，保留白纸底 |
| `assets/ui/whiskey-tumbler.png` | 283×319 | 玩家手绘、透明背景的可点击威士忌平底杯杯体 |
| `assets/ui/chips/chip-red-5.png` | 512×512 | 5 点筹码源文件；当前完全停用，仅保留供以后替换 |
| `assets/ui/chips/chip-cyan-10.png` | 512×512 | 深蓝 10 点筹码，继续用于下注拆分、飞行和底池动画 |
| `assets/ui/chips/chip-green-20.png` | 512×512 | 墨绿 20 点平面筹码 |
| `assets/ui/chips/chip-blue-50.png` | 512×512 | 酒红 50 点平面筹码，文件名沿用旧资产名 |
| `assets/ui/chips/chip-black-100.png` | 512×512 | 石墨黑 100 点平面筹码 |
| `assets/ui/chips/chip-purple-500.png` | 512×512 | 无金环、无额外高光的深皇家紫 500 点筹码 |
| `assets/ui/chips/high-stakes/chip-marble-white-1000.png` | 512×512 | 高端对局 1K 筹码，白大理石与深墨面值 |
| `assets/ui/chips/high-stakes/chip-emerald-2000.png` | 512×512 | 高端对局 2K 翡翠筹码 |
| `assets/ui/chips/high-stakes/chip-ultramarine-5000.png` | 512×512 | 高端对局 5K 群青筹码 |
| `assets/ui/chips/high-stakes/chip-deep-red-10000.png` | 512×512 | 高端对局 10K 深红筹码 |
| `assets/ui/chips/high-stakes/chip-marble-black-50000.png` | 512×512 | 高端对局 50K 黑大理石筹码 |
| `assets/ui/chips/high-stakes/preview.png` | 1900×650 | 当前 500 与五种高端筹码及 51px 游戏尺寸验收图 |
| `assets/ui/cigarette-pack.png` | 434×703 | 用户提供的透明背景烟盒；含真实品牌，公开分发前必须替换 |
| `assets/ui/cigarette-ashtray.svg` | 180×112 | 香烟互动使用的烟灰缸 |
| `assets/ui/cigarette.png` | 263×41 | 玩家手绘、透明背景的香烟本体 |
| `assets/ui/baize-green.jpg` | 1024×1024 | 绿色细密织纹，深色混合后台呢 |
| `assets/ui/rosewood-edge.jpg` | 1024×1024 | 玫瑰木圆边纹理 |

替换建议：

- 半身像保持 512×620，完整人物居中，保留原画白纸底和黑色铅笔线。
- 默认对手映射在 `game.js` 和 `game/shared/casino-ui.js`：AI 头像池按座位顺序稳定轮换 `opponent-default.png`、`opponent-hook.png`，重绘时不随机跳图。
- 烟灰缸仍为透明 SVG；筹码使用分层模板导出的六枚完整 PNG；酒杯和香烟使用用户手绘素材，烟盒使用用户提供的临时品牌图片。酒杯不再叠加液面或高光。
- 当前筹码使用 10、20、50、100、皇家紫 500 五种运行面额；5 点筹码暂时完全停用。下注、飞行筹码、底池和下注图例都引用 `assets/ui/chips/` 下的同名文件。运行配色采用 B 经典牌室方案：10 深蓝、20 墨绿、50 酒红、100 石墨黑、500 深紫；象牙色标记保持不变。`tools/apply-chip-palette-b.js` 负责统一换色，换色前文件备份在 `artifacts/pokerchip-candidate/backup-before-palette-b-2026-10-27/`。
- 高端对局筹码位于 `assets/ui/chips/high-stakes/`，通过共享筹码目录接入私人高端局的快选、下注拆分、飞行动画、All-in 堆叠和收池；普通桌继续使用 10–500 筹码。1K/50K 使用程序化大理石脉络，2K 使用八向切面翡翠，5K 使用青金石色带和细矿物点，10K 使用放射暗纹深红；原白色彩边统一映射为金属金。中心使用独立光照补面，避免旧 `500` 笔画留下浅影；全部面值统一采用旧版 50K 的 136px 字号，不缩放、不压缩字距。
- 两张桌面纹理来自 Poly Haven 的 CC0 素材。作者、原始页面、授权与 SHA-256 记录在 [UI 素材来源](../assets/ui/SOURCES.md)。
- 绿色素材本身是细密绿色织物，并非物理羊毛台呢扫描；它经过 CSS 深绿混合后用作牌桌台呢。若以后找到更合适的无缝羊毛台呢，可同名替换 `baize-green.jpg`。

## 目前由 CSS/HTML 绘制的视觉

这些仍由代码绘制，但已不再是主要视觉短板：

- 绿色桌面：图片纹理 + CSS 深色叠层、内阴影与玫瑰木外圈。
- 筹码/底池：使用 `assets/ui/chips/` 中六枚完整 PNG，包含色斑、金环、数字、纹理和阴影。
- 酒杯：手绘透明杯体 + CSS 倾斜动画，不叠加液面、气泡或高光。
- 香烟：SVG 烟盒、烟灰缸和香烟本体；取烟、燃烧、烟雾与烟蒂由 CSS/JavaScript 动画控制。
- 房间背景：`body` 的径向渐变。
- 按钮、动作气泡、日志、牌型文字：HTML/CSS。

如果继续做照片级牌桌，下一阶段可增加筹码侧边与翻面精灵、烟灰和蒸汽粒子、酒瓶与玻璃杯折射，以及有年代感的房间背景。

## 应用图标

| 文件 | 规格 | 用途 |
|------|------|------|
| `desktop/app-icon.png` | 512×512 RGBA | Electron 窗口图标，打包时复制进 app 资源 |
| `desktop/app-icon.ico` | 16 / 24 / 32 / 48 / 64 / 128 / 256 | Windows 可执行文件图标，由 rcedit 写入 |
| `desktop/icon-source/K.png` | 300×300 原图 | 图标源文件，保留供以后重做 |
| `desktop/icon-backup/` | 旧版 PNG / ICO / SVG | 换图标前的备份 |

重新生成透明图标：

```powershell
python tools/make_king_icon.py --src desktop/icon-source/K.png --png desktop/app-icon.png --ico desktop/app-icon.ico --preview desktop/icon-source/preview.png
```

脚本只删除从图片边缘连通进来的白色，人物脸部、王冠和衣领内部的白色不会被误删。

## 替换优先级

1. **52 张牌面 + 牌背**：视觉占比最大，统一风格收益最高。
2. **5 个半身像**：角色辨识度和氛围；椅子已移除。
3. **桌面绒布/木边/筹码**：提升真实感，但需要同时改 CSS。
4. **酒杯与房间背景**：细节装饰。
5. **商店页图标、封面、截图**：发布前准备。

## 替换后检查

1. 浏览器强制刷新，确认没有旧缓存。
2. 运行 `cd game/5-card-draw && node smoke.js`，检查图片是否损坏、音效是否触发。
3. 特别检查 5 人桌：五个半身像是否互不重叠，AI 手牌、牌叠和桌面牌是否仍在正确区域。
4. 音频替换后先在测试菜单“试听发牌/下注/加注/换牌/洗牌”，确认音量和时长。
5. 公开使用前检查素材授权，避免使用品牌牌背、赌场 Logo 或未授权字体。

## 代码引用位置

- 牌面与牌背：`game/5-card-draw/js/game.js` 的 `IMG_DIR`、`cardImg()`。
- 头像：`index.html` 的真人头像；`game.js` 的 AI 头像路径。
- 音频：`game.js` 顶部音频数组和各个 `play*Sound()` 函数。
- 桌面/酒杯/年代道具布局：`index.html` 的 CSS 样式。
- 庄家标记位置：`game.js` 的 `renderDealerBuck()`。
