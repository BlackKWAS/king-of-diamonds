# 1930s–1940s 美式宣传海报字体建议

## 结论

首选组合：

> 当前项目已采用下表方案，并通过 `game/shared/fonts.css` 从本地加载。

| 用途 | 字体 | 特点 |
|------|------|------|
| 英文标题、游戏英文名 | **League Gothic** | 窄体全大写，适合大字号、多字标题和数字 |
| 数字、筹码/注额强调 | **League Spartan** | 20 世纪早期美国几何无衬线风格，粗体识别度高 |
| 奢华英文副标题 | **Bodoni Moda** | 高对比衬线，适合大字号和模式英文名 |
| Art Deco 英文标签 | **Poiret One** | 几何细线，适合 KICKER、版本章和短标签 |
| 中文标题 | **Smiley Sans / 得意黑** | 字身窄、略斜，带手绘美术字气质，适合海报标题 |
| 中文优雅标题 | **ZCOOL XiaoWei / 站酷小薇体** | 宋体气质，适合牌厅、章节和高端模式名 |
| 中文叙事文字 | **LXGW WenKai / 霞鹜文楷** | 手写印刷感，适合邀请函、氛围说明和档案短文案 |
| 中文备选标题 | **ZCOOL QingKe HuangYou / 站酷庆科黄油体** | 粗壮、活泼，更像商业招牌与老式海报 |
| 正文与日志 | **Noto Sans SC** 或系统“微软雅黑” | 长时间阅读清晰，避免装饰字体影响操作 |

不建议整套界面只使用装饰标题字体。实际版式应为：

- 中文大标题：得意黑，粗体或倾斜小角度。
- 英文副标题：League Gothic，全大写，收紧字距。
- 奢华英文副标题：Bodoni Moda，只用于大字号，不承担长时间阅读。
- Art Deco 标签：Poiret One，用于短英文标签，不用于按钮正文。
- 中文优雅标题：站酷小薇体，适合牌厅与模式名。
- 中文叙事：霞鹜文楷，只用于短说明，不用于操作按钮。
- “21”“1000”“ALL-IN”：League Spartan 粗体，或 League Gothic 超大字。
- 大厅主营导航可使用英文大标题，中文保留为小号辅助说明；用户仍能直接辨认入口含义。
- 牌桌操作按钮继续使用中文和正文中文字体；规则、日志和按钮外的说明使用 Noto Sans SC / 微软雅黑。

## 字体来源

- League Gothic：https://fonts.google.com/specimen/League+Gothic
  - 原型为 Morris Fuller Benton 于 1903 年为 American Type Founders 设计的 Alternate Gothic。
  - 授权：SIL Open Font License 1.1。
- League Spartan：https://fonts.google.com/specimen/League+Spartan
  - Google Fonts 将其描述为基于 20 世纪早期美国几何无衬线体的设计。
  - 授权：SIL Open Font License 1.1。
- Smiley Sans / 得意黑：https://github.com/atelier-anchor/smiley-sans
  - 窄而略斜的中文黑体，细节参考手绘美术字。
  - 授权：SIL Open Font License 1.1。
- Bodoni Moda：https://fonts.google.com/specimen/Bodoni+Moda
  - 高对比奢华衬线，只用于大字号英文副标题。
  - 授权：SIL Open Font License 1.1。
- Poiret One：https://fonts.google.com/specimen/Poiret+One
  - 几何细线 Art Deco 字体，用于短标签和装饰性英文。
  - 授权：SIL Open Font License 1.1。
- ZCOOL XiaoWei / 站酷小薇体：https://fonts.google.com/specimen/ZCOOL+XiaoWei
  - 中文优雅衬线，用于牌厅与模式标题。
  - 授权：SIL Open Font License 1.1。
- LXGW WenKai Mono TC / 霞鹜文楷等宽繁体版：https://fonts.google.com/specimen/LXGW+WenKai+Mono+TC
  - 中文叙事手写印刷感，用于短说明与邀请函式文案。
  - 授权：SIL Open Font License 1.1。
- ZCOOL QingKe HuangYou：https://fonts.google.com/specimen/ZCOOL+QingKe+HuangYou
  - 中文海报标题备选。
  - 授权：SIL Open Font License 1.1。
- Noto Sans SC：https://fonts.google.com/noto/specimen/Noto+Sans+SC
  - 用于正文和说明文字。

## 离线使用建议

游戏要求不联网，因此不要运行时链接 Google Fonts CDN。应下载字体文件到 `assets/fonts/`，用本地 `@font-face` 加载，并保留 OFL 授权文本。

中文字体完整文件较大。发布前建议用 `pyftsubset` 只保留游戏实际使用的汉字、标点和数字，生成 WOFF2；英文标题字体可直接保留完整文件。

建议最终 CSS：

```css
--font-display-latin: "League Gothic", "League Spartan", Impact, sans-serif;
--font-display-serif: "Bodoni Moda", Georgia, "Times New Roman", serif;
--font-display-deco: "Poiret One", "League Gothic", sans-serif;
--font-numeric: "League Spartan", "League Gothic", "Arial Narrow", sans-serif;
--font-display-cn: "Smiley Sans", "ZCOOL QingKe HuangYou", "Microsoft YaHei", sans-serif;
--font-display-cn-serif: "ZCOOL XiaoWei", "Smiley Sans", "Microsoft YaHei", serif;
--font-narrative-cn: "LXGW WenKai Mono TC", "KaiTi", "Microsoft YaHei", serif;
--font-body: "Noto Sans SC", "Microsoft YaHei", sans-serif;
```

WPA/Federal Art Project 海报大量使用手绘几何字母，并没有一款可统称为“WPA 官方字体”的现成字库；上述字体属于接近该视觉语言的现代开源替代。
