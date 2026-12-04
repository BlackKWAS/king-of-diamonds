# 动画对话当前交接

更新时间：2026-10-30

## 当前版本

- 项目与安装版：`v0.3.0`
- DeepSeek provider：`deepseek`
- 旧动画对话因 `413 Payload Too Large` 已停止。

## 文件边界

- 大厅推筹码运行时：`game/shared/lobby-chip-motion.js`
- 大厅样式：`game/shared/lobby.css`
- 页面入口：`game/index.html`
- 启动与档案流程：`game/shared/desktop-behavior.js`
- 专项测试：`game/shared/lobby-chip-motion.test.js`
- 独立候选：`game/shared/lobby-chip-row-flow.js` 和
  `assets/animation/lobby-chip-row-flow-preview.html`

独立候选尚未接入大厅，不得自动替换正式推筹码背景。

## 已确认

- 大厅筹码运动已经改为单一全屏 Canvas，不再使用多层 CSS 列和全屏混合光效。
- 正式 Electron 窗口曾出现 Web Animations 状态为运行但时间轴停在 `0ms`；当前改为 `requestAnimationFrame` 直接移动唯一 Canvas。
- 系统“减少动态效果”不再暂停大厅筹码背景。
- 筹码背景沿左上方 `60°` 单向连续移动，并按两列图案周期无缝循环。
- 档案弹窗显示期间动画立即开始并持续运行。
- 每列筹码使用预渲染条带，每帧约 50 次贴图；背景内部按 75% 分辨率绘制。
- `lobby-chip-motion.test.js` 通过，画面变化率约 39.3%。
- 隐藏桌面冒烟通过；可见 Edge 实测约 52 FPS，帧间隔集中在 19.4–20.5ms。
- 用户仍需在正式安装版中确认观感，不能再靠局部 PrintWindow 截图判断。

## 下一轮唯一任务

只检查正式安装版大厅中推筹码动画是否真实可见：

1. 最多读取上述 4 个运行时文件。
2. 最多运行一次专项测试和一次隐藏桌面冒烟。
3. 不做长截图循环、不做 DPI 诊断、不生成新视频、不扩展其他动画。
4. 若仍不可见，优先改为单一全屏 Canvas 或单层 CSS 动画，减少合成层。
5. 修复后只构建、安装，不自动打开游戏。
6. 用不超过 8 行汇报根因、改动文件、测试和实机检查点。

## 上下文控制

- 每轮最多 5 次工具调用。
- 不粘贴完整工具输出，只保留结论。
- 不重复展示历史截图。
- 不再分析旧对话历史。
- 只处理用户当轮指定的一个动画任务。
- 遇到 413 立即停止，不再重试。
