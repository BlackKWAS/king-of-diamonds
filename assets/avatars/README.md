# 玩家头像

- `player.png`：真人玩家当前使用的第二版手绘铅笔半身像，保留白纸底和黑线。
- `player-previous.png`：上一版真人头像，保留用于回退。
- `opponent-default.png`：新版黑老大默认对手半身像，保留白纸底和黑线。
- `opponent-default-previous.png`：上一版黑老大原画，保留用于回退。
- `opponent-hook.png`：用户提供的胡克铅笔半身像；与默认对手头像按座位顺序交替，不随机跳图。

替换真人头像时运行 `tools/import-player-portrait.py`；替换默认对手时增加 `--preset opponent`。人物在大尺寸白纸上且空白很多时，可再加 `--auto-crop`。
输出保持 512×620 比例，完整保留半身人物、白纸背景和黑色铅笔线条。
