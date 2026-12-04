# 扑克牌素材来源

- 素材包：**Public Domain and CC0 Playing Cards** by Austin Gabriel
- 仓库：https://github.com/AustinGabriel/Public-Domain-and-CC0-Playing-Cards
- 授权：**CC0 1.0 Universal / Public Domain**，可商业使用、修改和再分发，无需署名。
- 原始规格：PNG，1500×2100 RGBA，包含 52 张正牌、红/蓝牌背、Joker 和额外奖励牌。

本项目使用其中的 52 张标准正牌和 `card back blue.png`，通过 `import_cc0_deck.py`
统一转换为 750×1050，并命名为 `AS.png`、`10H.png`、`JD.png` 等运行时文件名。
另外引入奖励牌背 `card back blue 1.svg` 作为 `card_back-ornate.svg`，供设置面板切换。

旧版的程序生成牌面生成器保留为 `make_legacy_cards.py`，不要用它覆盖新牌面。
