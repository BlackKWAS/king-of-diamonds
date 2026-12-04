# 德州扑克玩家姓名

## 简单姓名组

默认使用短、易读、便于英文荷官播报的名字：

- Jack
- John
- Tom
- Sam
- Bill
- Nick
- Joe
- Charlie
- Frank

真人座位统一显示“您”，荷官播报为 “Winner, You.”。

旧版本保存的“彩蛋”姓名设置会自动迁移到简单姓名组，不需要清理本地设置。

## 常见美式姓名组

- James Carter
- Michael Reed
- David Brooks
- Chris Walker
- Daniel Hayes
- Matthew Cole
- Ryan Bennett
- Eric Sullivan
- Alexander Morgan

两套姓名都可以在德州扑克设置中切换。切换只改变显示名和赢家播报，不重置牌局或筹码。

## 语音对应

每位简单姓名和常见姓名都有独立的荷官赢家播报：

- `assets/audio/voice/neural/dealer-detail/winner-name-<name>.mp3`
- 荷官先播报姓名，再播报具体牌型。

生成脚本为 `tools/generate_edge_winner_names.py`，固定使用 `en-US-ChristopherNeural` 声线。

## 声线分工

- 普通玩家统一使用五套男声：Andrew、Brian、Christopher、Guy、Ryan。
- 荷官固定使用英式 Libby 女声。
- 简单和常见姓名组仍全部用于男性普通玩家，不按声线性别切换。
- 荷官播报玩家赢家时会用女声朗读现有男性姓名和详细牌型。
