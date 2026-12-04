# 音效资产审计

审计日期：2026-10-27  
审计范围：`assets/audio/` 与桌面打包流程  
性质：内部发布风险盘点，不构成法律意见。

## 结论先看

1. 当前 `desktop/build-portable.ps1` 会递归复制整个 `assets/`。当前素材树共有 2,434 个音频文件、103.87 MB；未引用音效、原始归档、试听和备份也会被分发。
2. 14 个正式 SFX 都没有保存完整的作者页面、原始下载链接、许可证名称和下载日期，因此目前不能把它们视为已完成授权审计。
3. `casino-ambience.mp3` 来自用户在网上寻找的免费环境素材。用户已于 2026-10-28 确认暂时不用处理版权；现阶段不阻塞音效打磨，公开发布前仍建议补存来源页面和许可证。
4. `voice/paul-newman-preview.mp3` 已于 2026-10-27 删除，并同步清理源码、便携版、安装目录和 ZIP。原文件 SHA-256 为 `643C3C2702C521B113A476CC224AB6ABD1C1B744A5F10C4EDF642DD630C7E1AB`。
5. 正式行动语音与荷官语音由 Edge 神经语音生成。合成结果不等同于传统唱片采样，但公开发行仍应核对微软语音服务条款和输出使用范围，并保留生成记录。

## 正式 SFX

| 文件 | 用途 | 现有来源线索 | 风险状态 |
|------|------|--------------|----------|
| `deal1.mp3` | 换牌点选 | 与 `oxidvideos-taking-playing-card-522520.mp3`、`deal4.mp3` 的 SHA-256 完全一致 | 待核验 |
| `deal2.mp3` | 初始发牌变体 | 只记录为“用户桌面音效文件” | 来源不明 |
| `deal3.mp3` | 初始发牌变体 | `oxidvideos-taking-playing-card-3-522513.mp3` | 待核验 |
| `deal4.mp3` | 初始发牌变体 | 与 `deal1.mp3` 完全一致 | 待核验 |
| `bet.mp3` | 下注 / 跟注 | `oxidvideos-placing-poker-chips-522515.mp3` | 待核验 |
| `raise.mp3` | 加注 | `oxidvideos-placing-poker-chips-522521.mp3` | 待核验 |
| `shuffle.mp3` | 洗牌 | `oxidvideos-shuffling-deck-of-cards-522518.mp3` | 待核验 |
| `win-cashier.mp3` | 真人赢钱 | 只有 `Cashier ka-ching sound effect.mp3` 原名 | 来源不明 |
| `slot-ticker.wav` | 老虎机旋转棘轮 | Mixkit Sound Effects #1061；裁为 80ms 单齿音 | 许可允许电子游戏 |
| `drink.mp3` | 喝酒 | `freesound_community-drink-sip-and-swallow-6974.mp3` | 待核验 |
| `pour.mp3` | 倒酒 | `alex_jauk-pouring-bubbling-liquid-sound-2-447146.mp3` | 待核验 |
| `lighter.mp3` | 点烟 | `freesound_community-cigarette-lighter-46720.mp3` | 待核验 |
| `smoke.mp3` | 吸烟 | `freesound_community-cigarette-suck-107102.mp3` | 待核验 |
| `cough.mp3` | 连续吸烟后咳嗽 | `freesound_community-coughing-cough-89784.mp3` | 待核验 |
| `casino-ambience.mp3` | 循环环境音乐 | 用户确认网上免费素材；具体来源页未留档 | **暂缓；发布前补留来源即可** |

“待核验”表示文件名能指出平台或用户名，但项目内没有对应许可文本、原始页面或下载凭证。

## 语音资产

| 分组 | 文件数 | 当前状态 | 风险与建议 |
|------|-------:|----------|------------|
| Andrew / Brian 行动语音 | 每套 534，共 1,068 | 每套只有 101 条被当前运行时代码直接引用 | Edge 输出条款待核验；未引用的 433×2 条移出安装包 |
| Christopher / Guy / Ryan | 每套 284，共 852 | 三套均接入正式座位池，各含 101 个动作/常用金额与 183 个补充整十加注句 | Edge 输出条款待核验；Check 已通过试听 |
| Libby 女荷官牌型 | 10 | 运行时引用 | Edge 输出条款待核验 |
| Libby 女荷官详细播报 | 360 | 按男性玩家姓名、编号和牌型动态引用 | Edge 输出条款待核验 |
| Ava / Liam / Onyx | 9 | 各 3 条试听，未接入 | 补声库和模型授权后再决定 |
| 实验、旧版、参考声和备份 | 96 | 不参与正式运行 | 移出安装包；高风险试听已退役 |

`voice/style-samples/andrew.mp3` 和 `brian.mp3` 均为 0 字节，属于损坏文件。

另有 24 条低沉男声 v7 对比试听保存在 `artifacts/deep-voice-audition/audio/`，不属于 `assets/audio/`，因此不会随当前打包流程进入安装包。试听选定后再生成正式语音包。

`Check` 已单独增加 4 种音素写法对比，保存在 `artifacts/deep-voice-audition/phoneme-check/`。Kokoro 文本转换给出的标准音素是 `ʧˈɛk.`，实际低沉化后仍有偏浊风险，因此候选加入拆音 `tʃ`、送气 `ʰ` 和共振峰保留处理。

四版 Onyx 音素方案仍未能解决偏浊问题，因此改用 Edge Christopher / Guy / Ryan 三个成熟男声。v8 试听通过后，三套各生成完整正式包，共 852 条，并已加入座位声线池；对话中的 6 句试听仍保留在 `artifacts/deep-voice-audition/edge-deep-v8/`。

## 高端牌室 BGM 候选（2026-10-29）

已从 Free Music Archive 筛选并逐条核对 6 个录音文件本身的许可。试听页为
`artifacts/casino-music-audition/index.html`，完整来源、许可证和 SHA-256
见同目录 `manifest.json`。这些文件尚未进入 `assets/audio/`，没有替换当前
`casino-ambience.mp3`，也没有打包进安装版。

| 本地文件 | 曲目 / 演奏 | 录音许可 | 初步定位 |
|----------|-------------|----------|----------|
| `public-domain/06-satie-gnossiennes-no1.mp3` | Jaan Patterson 演奏 Satie《Gnossiennes No.1》 | Public Domain Mark 1.0 | 首选；深夜贵宾厅、孤独和悬疑感 |
| `public-domain/01-drifting-piano.mp3` | HoliznaCC0《Drifting Piano》 | CC0 1.0 | 首备选；安静、低干扰、适合长循环 |
| `public-domain/04-bach-prelude-bwv853.mp3` | Carlos Gardels 演奏 Bach BWV 853 | Public Domain | 克制、理性的古典气质 |
| `public-domain/05-beethoven-op110.mp3` | Carlos Gardels 演奏 Beethoven Op.110 第一乐章 | Public Domain | 厚重、内省，适合短时高端局 |
| `public-domain/03-death-valley-waltz.mp3` | Lucas Gonze《Death Valley Waltz》 | CC0 1.0 | 荒凉华尔兹，可能偏西部 |
| `public-domain/02-creepy-piano-3.mp3` | HoliznaCC0《Creepy Piano 3》 | CC0 1.0 | 悬疑感强，可能偏恐怖游戏 |

Mixkit 的 8 条 Noir Jazz / Lounge 初选已排除。其
[Stock Music Free License](https://mixkit.co/license/modal/musicFree/)
明确把 Video Games 列入 Not Allowed。文件隔离在
`artifacts/casino-music-audition/rejected-mixkit/`，不得接入游戏。

注意：作曲进入公共领域不等于现代录音自动进入公共领域。本表使用的是
FMA 页面对录音文件明确标注的 CC0、Public Domain 或 Public Domain Mark。
选定曲目后仍需做无缝循环、淡入淡出和游戏内音量匹配。

## 五张抽牌点唱机本地参考曲（2026-10-29）

用户提供的 Kenny Rogers《The Gambler》Bilibili 视频已提取为本地备用 MP3：

- 视频：`av270552332`，约 3:32.25，当前页面显示稿件不可见。
- 提取音频：`artifacts/five-card-jukebox/private/kenny-rogers-the-gambler.mp3`。
- 规格：MP3 44.1kHz 立体声 192 kb/s；源 AAC 仅约 65 kb/s。
- 文件来源、SHA-256、歌曲元数据和授权判断见同目录 `manifest.json`。

《The Gambler》不是公共领域作品。歌曲由 Don Schlitz 创作、Kenny Rogers 演唱，
1978 年美国原专辑由 United Artists 发行，后续商业再发行可见 Capitol Records
Nashville。Bilibili 视频和本地文件本身不提供词曲授权或录音母带授权。

该文件只保存在非运行时归档目录，**没有进入 `assets/audio/`、游戏代码或安装包**。
取得词曲出版授权与 Kenny Rogers 录音母带授权前，不得接入游戏、公开演示或随测试包
分发。没有授权时的稳妥替代仍是项目中的公共领域 BGM 候选或另行制作的原创曲。

## 参与感短音效候选（2026-10-29）

从 Mixkit Sound Effects 筛选 11 个短音效，保存在
`artifacts/engagement-sfx-audition/`。试听页为 `index.html`，来源 ID、时长、
用途、预览 URL 和许可记录见同目录 `manifest.json`。

另补 6 个爆金币专项候选：Clinking coins、Gold coin prize、Magical coin win、
Coin win notification、Casino jackpot alarm and coins、Winning a coin。
其中 17.89 秒的 jackpot 音效只适合剪出开头 2–4 秒。

候选按奖励层级划分：

- 操作与牌感：Poker card flick、Poker card placement。
- 筹码：Coins handling。
- 奖励：Payout award ding、Small win、Winning chimes、Casino reward。
- 稀有目标：Achievement bell。
- 高压/揭晓：Metallic sweep suspense、Deep heartbeat impact、Fast cinematic whoosh。

Mixkit Sound Effects Free License 明确允许商业项目、电子游戏和修改后再分发；
不得把音效单独作为素材库转售。当前仅使用预览 MP3 做选型，未进入
`assets/audio/`、运行时代码或安装包。

长悬念参考音效移动到 `artifacts/engagement-sfx-audition/long-references/`。
这些文件长 11–94 秒，不适合作为即时提示，只适合后续剪辑开场或过场高潮段。

## 上扬激励音效候选（2026-10-29）

用户确认保留爆金币方向，同时明确需要类似 `Small win`、`Winning chimes`
的上扬、激励反馈。已在 `artifacts/rising-win-sfx-audition/` 收录：

- 2 条已认可基准：Small win、Winning chimes。
- 14 条新候选：Winning swoosh、Video game win、Final level bonus、
  Melodic bonus collect、Fantasy game success、Positive game alert、
  Unlock game notification、Instant win、Completion of a level、
  Game experience level increased、Game level completed、
  Achievement completed、Bubbly achievement tone、Quick positive notification。

所有候选时长 1.38–4.55 秒，均来自 Mixkit Sound Effects Free License。
试听页为 `index.html`，来源 ID、许可、时长和分组见 `manifest.json`。
当前仅使用预览 MP3 做选型，尚未替换 `assets/audio/` 中的正式文件。

## 开箱棘轮音效候选（2026-10-29）

用户需要类似 CS:GO 开箱转轮的机械棘轮感。项目未使用 CS:GO 的原始音频、
界面或代码，只借鉴通用的“密集 tick → 逐渐放慢 → 金属锁定”交互节奏。

候选保存在 `artifacts/case-opening-ratchet-audition/`，包含 11 条 Mixkit
Sound Effects 预览和 1 个程序化节奏演示。首选组合：

- Clock ticker single：0.89 秒，单次 tick。
- Gear metallic lock sound：1.15 秒，最终停格。
- Fast wall clock ticking / Ticking counter：可剪作高速前段底噪。
- Slot machine wheel：仅供节奏对照，语义太直白，不建议直接使用。

计划节奏为前段约 35–45ms 一次，后段逐步拉长到约 300ms，最后一次 tick
后留 180–260ms 再播放金属锁定声。当前只试听，未接入任何开箱或抽奖界面。

2026-10-29 已将 `Clock ticker single` 裁成 `assets/audio/slot-ticker.wav`
并接入正式视频老虎机：播放期间约 45–200ms 触发一次，视频结束时停止 tick，
随后再播放 `win-cashier.mp3`。原始 WAV SHA-256 为
`9CF60400CE57EE568213E09D76B31308113B1E29A41F10BDE790394E86B61D63`，
裁切后 SHA-256 为
`CC89EEDFA6FB2CDA713E88A91151C88819E5B4A1C7662125154BAE101FC5590F`。

## 音效试听收藏夹（2026-10-29）

参与感、上扬激励和开箱棘轮三个试听页已接入共用收藏功能：

- 每张音效卡提供“☆ 收藏 / ★ 已收藏”按钮。
- 右下角收藏夹显示已选数量和条目，可逐条移除或清空。
- “复制收藏清单”会生成标题、页面和文件路径，可直接粘贴给 Codex。
- 收藏保存在浏览器本地 `localStorage`，不会进入游戏运行时。

共用实现位于 `artifacts/audio-audition-favorites.css` 和
`artifacts/audio-audition-favorites.js`；专项回归脚本为
`tools/audio-audition-favorites-smoke.js`。

## 废案处理

| 对象 | 数量/占用 | 建议 |
|------|-----------|------|
| 原始音效归档与 ZIP | 19 个文件、1.80 MB | 保留在本地来源档案，不进入安装包；补录来源后保留一份原文件即可 |
| Andrew / Brian 未引用金额语音 | 866 个、31.44 MB | 先移入非运行时归档，不直接删除；保留生成脚本和文件名清单 |
| 实验、旧版和备份语音 | 96 个、4.48 MB | 移入非运行时归档 |
| Ava / Liam / Onyx 试听 | 9 个、约 0.22 MB | 等待声线方案确定，未定前不进入安装包 |
| 旧版 `deal-*.wav` / `land-*.wav` | 6 个、74.9 KB | 可删除或归档；`make_deal_sounds.py` 可重新生成 |
| 未使用筹码变体 | 4 个 | `522523` 与 `(1)` 完全重复，只保留一个候选；`522517` 和硬币声待选型后处理 |
| 0 字节 style sample | 2 个 | 可直接删除，但没有恢复价值 |

明确可回收候选共 993 个文件、约 37.79 MB。该数字包含原始归档和试听，不等于全部可以永久删除。

## 建议执行顺序

1. 先改打包流程：建立运行时音频白名单，只复制正式 SFX 与当前可达的语音文件；归档、试听和备份不再进入安装包。
2. 建立 `docs/audio-sources.md`：每项记录文件名、SHA-256、作者、原始 URL、许可证、下载日期和发布范围。
3. 当前暂缓处理 `casino-ambience.mp3`；优先补齐 `win-cashier.mp3`、`deal2.mp3` 的权利链，无法证明来源时替换或停止使用。
4. 核对 Edge 神经语音输出用于离线桌面软件再分发的条款；保留生成工具、声线名称和服务使用记录。
5. 用户确认后，把废案移到非运行时归档，再删除完全重复文件和 0 字节文件。执行前先提交当前工作区或建立恢复点。

## 已完成的只读验收

- 代码静态引用的 222 个基础语音路径全部存在。
- 38 个审计页播放器全部能读取音频元数据。
- 当前素材树共 2,434 个音频文件、103.87 MB；五套普通玩家男声和 Libby 女荷官均已纳入共享语音路由测试。
- 未删除、移动或覆盖任何现有音频。
