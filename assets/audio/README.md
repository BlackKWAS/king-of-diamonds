# 发牌音效

## 对话归属

- 2026-10-27 起：音效与语音由“音效与语音”对话接管。
- 美术对话保留画面、头像、牌背和牌桌道具；不再修改 `assets/audio/`。
- 本目录包含正式运行素材、语音生成物、来源归档和试听备份。替换正式音效时，以根目录同名文件为准；`incoming/`、`voice/*-samples/` 和 `voice/backup-*` 不参与运行时加载。

## 桌面音效归档（2026-10-23）

桌面上的 17 个音效原文件已按类别整理到 `incoming/desktop-sfx-2026-10-23/`，并打包为 `incoming/desktop-sfx-2026-10-23.zip`。归档目录只用于素材收件，不参与游戏运行时加载；每个文件对应的目标文件名见归档目录里的 `README.md`。桌面源文件已在归档校验后移入回收站，可从回收站恢复。

当前声音分工：

- `deal2.mp3` / `deal3.mp3` / `deal4.mp3`：初始发牌的三个随机变体（纸片滑动、短促牌声、落手声）。
- `deal1.mp3`：换牌阶段点击要换的牌时的点选音效。
- `bet.mp3`：下注 / 跟注时的筹码落桌声。
- `raise.mp3`：加注时的连续筹码落桌声。
- `shuffle.mp3`：每手结束后的洗牌声。
- `win-cashier.mp3`：方块K真人玩家赢下本手以及老虎机入座动画结束时的收银机/现金声；梅花7不再使用该来源不明文件。
- `slot-ticker.wav`：老虎机视频旋转期间的机械棘轮 tick；随播放进度从约 45ms 一次逐渐拉长到约 200ms，视频结束时停止。
- `drink.mp3`：点击酒杯喝酒时的啜饮与吞咽声。
- `pour.mp3`：空杯续杯时的倒酒/气泡声（播放约 2 秒后淡出）。
- `lighter.mp3`：点烟时的打火机/火石声。
- `smoke.mp3`：吸烟时的吸入声。
- `cough.mp3`：45 秒内连续抽完 3 支烟后的咳嗽声。
- `casino-ambience.mp3`：从用户提供的赌场环境视频中提取的 3 分钟循环环境音乐。
- 跟注音量较大；加注在跟注基础上再提高音量，并略微提高音调，确保两者能清楚区分。

替换方式：直接覆盖同名文件即可，无需改代码。游戏内会轻微随机调整音高和音量，并做响度补偿。

下注音效：

- 该文件由用户提供的 `oxidvideos-placing-poker-chips-522515.mp3` 重命名而来；公开发布前请确认素材授权。
- `raise.mp3` 由用户提供的 `oxidvideos-placing-poker-chips-522521.mp3` 重命名而来；同样请确认授权。
- `deal3.mp3` 由用户提供的 `oxidvideos-taking-playing-card-3-522513.mp3` 重命名而来。
- `deal4.mp3` 由用户提供的 `oxidvideos-taking-playing-card-522520.mp3` 重命名而来（波形与 `deal1.mp3` 基本相同）。
- `shuffle.mp3` 由用户提供的 `oxidvideos-shuffling-deck-of-cards-522518.mp3` 重命名而来。
- `win-cashier.mp3` 由用户提供的 `Cashier ka-ching sound effect.mp3` 重命名而来；请确认公开发布授权。
- `slot-ticker.wav` 选自 Mixkit Sound Effects #1061 `Clock ticker single`，裁为 80ms 单齿音；Mixkit Sound Effects Free License 明确允许电子游戏。原始 WAV SHA-256 为 `9CF60400CE57EE568213E09D76B31308113B1E29A41F10BDE790394E86B61D63`，当前裁切文件 SHA-256 为 `CC89EEDFA6FB2CDA713E88A91151C88819E5B4A1C7662125154BAE101FC5590F`。
- `drink.mp3` 由用户提供的 `freesound_community-drink-sip-and-swallow-6974.mp3` 重命名而来；请确认授权。
- `pour.mp3` 由用户提供的 `alex_jauk-pouring-bubbling-liquid-sound-2-447146.mp3` 重命名而来；请确认授权。
- `lighter.mp3` 由用户提供的 `freesound_community-cigarette-lighter-46720.mp3` 重命名而来；请确认授权。
- `smoke.mp3` 由用户提供的 `freesound_community-cigarette-suck-107102.mp3` 重命名而来；请确认授权。
- `cough.mp3` 由用户提供的 `freesound_community-coughing-cough-89784.mp3` 重命名而来；请确认授权。
- `casino-ambience.mp3` 由用户提供的 `【白噪音_环境音】2小时_赌场玩纸牌_氛围声.550778219.mp4` 提取音频后压缩。用户于 2026-10-28 确认这是网上找到的免费素材，暂时不用处理版权；公开发布前仍建议补存来源页面和许可证。

保留的旧文件：

- `deal-1.wav` ~ `deal-3.wav`：程序生成的纸片摩擦声。
- `land-1.wav` ~ `land-3.wav`：程序生成的落桌轻拍声。
- 如需恢复两层音效，可把 `game/5-card-draw/js/game.js` 中的 `DEAL_SOUNDS` / `LAND_SOUNDS` 改回这些文件名。

建议格式：MP3 / WAV、时长 0.2–0.8 秒；替换后保持文件名不变。

## 英语语音

- 普通玩家声线有五套：`andrew`、`brian`、`christopher`、`guy`、`ryan`。
- 新增低沉男声来自 Edge 成熟男声，统一降调并补充低频：Christopher `-10Hz`、Guy `-16Hz`、Ryan `-12Hz`。
- 荷官固定使用 Edge Libby 英式女声，保持自然音高且只做响度归一化；10 条牌型、360 条详细赢家播报及 Winner / 10 秒 / 5 秒提示全部为女声。
- Winner 前导采用直接情绪版：“Winner is!” → 0.52 秒悬念停顿，再衔接赢家姓名或编号。
- 每套新声线包含 284 条：6 个基础动作、10 个随机口语、常用下注金额，以及 10–2000 每个整十金额的完整加注句。
- 动作同名文件为第一变体，`-2` / `-3` 后缀为口语随机变体。
- 新声线只生成游戏允许的 10 的倍数；Andrew / Brian 旧目录仍保留每个 5 倍数的历史生成文件。
- 固定荷官详细牌型播报在 `voice/neural/dealer-detail/`。
- `voice/neural/onyx/` 当前只有 Check、Raise 95、All-in 三段低沉男声试听，尚未加入正式声线池。
- `voice/paul-newman-preview.mp3` 已于 2026-10-27 删除；源文件、当前便携版、安装目录和 ZIP 中均已清理。
- 游戏运行时只读取本地 MP3，不需要联网。
- 旧版 Kokoro 语音已移到项目 `.tools/` 作为回退备份。

## 发布前必须处理

- 外部音效的来源目前只记录到原文件名，没有作者主页、原始下载页和明确授权条款。
- OxidVideos、Freesound、收银机音效和赌场环境视频在公开发布前必须逐项确认商业使用权限。
- 当前 `assets/audio/` 共 2437 个文件、约 104.03 MB，其中包含收件归档、试听和备份；正式打包时应确认哪些实验文件会进入安装包。
