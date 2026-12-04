# 本地字体

本项目运行时不需要访问 Google Fonts 或其他在线字体服务。

| 文件 | 用途 | 授权 |
|------|------|------|
| `LeagueGothic-Regular.ttf` | 美式窄体英文标题、数字 | SIL Open Font License 1.1 |
| `LeagueSpartan-Bold.ttf` | 英文副标题、强调文字 | SIL Open Font License 1.1 |
| `SmileySans-Oblique.woff2` | 中文海报标题 | SIL Open Font License 1.1 |
| `BodoniModa-LatinSubset.woff2` | 奢华英文衬线标题 | SIL Open Font License 1.1 |
| `PoiretOne-LatinSubset.woff2` | Art Deco 英文小标题与标签 | SIL Open Font License 1.1 |
| `ZCOOLXiaoWei-CNSubset.woff2` | 中文优雅衬线标题 | SIL Open Font License 1.1 |
| `LXGWWenKai-CNSubset.woff2` | 中文叙事、邀请函式说明 | SIL Open Font License 1.1 |

来源：

- https://fonts.google.com/specimen/League+Gothic
- https://fonts.google.com/specimen/League+Spartan
- https://github.com/atelier-anchor/smiley-sans
- https://fonts.google.com/specimen/Bodoni+Moda
- https://fonts.google.com/specimen/Poiret+One
- https://fonts.google.com/specimen/ZCOOL+XiaoWei
- https://github.com/lxgw/LxgwWenkaiTC

新增字体按大厅和档案界面当前使用的文字生成 WOFF2 字符子集；正文缺失字符会
自动回退到微软雅黑。重新增加大量界面文案时，应同步重建对应子集。

`OFL-*.txt` 是随字体保留的完整授权文本。发布时可以连同游戏分发这些字体，但不要单独出售字体文件。
