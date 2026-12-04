# wb-capsule (v1.6.4)

WorkBuddy 专属的 **实时上下文与缓存仪表盘 + 增强模型选择菜单 + 可切皮肤与 `@_crisjav` 同款 Dither Waves 点阵波纹扫屏转场 & 3D 微倾动效**（支持 **macOS** 与 **Windows** 双平台，零第三方依赖，不修改 WorkBuddy 安装包本体）。

## 核心特性

1. **底栏上下文胶囊 & 增强悬浮面板**
   - 实时显示当前对话 **上下文占用百分比**、**已用 / 总量 / 剩余可用 Token**（超 75% 变黄、90% 变红）。
   - **5 类真实构成圆点清单**：系统提示词 / 对话 / 工具 / MCP / 技能，搭配彩色分段进度条，一眼看清上下文占用来源。
   - **双层缓存监控**：本次缓存命中率（含未命中次数与 3/4 分钟冷热提醒）+ **会话累计缓存命中率**。
   - **速率与积分**：显示最近一次耗时、实时 / 平均生成速率（`tok/s`）以及本对话累计积分消耗。
2. **增强模型选择菜单 & 流光思考强度滑块**
   - 彩色品牌圆点 + 当前思考强度高亮 + 全部模型分组展示（自动滚动选中项居中，支持一键切换「只看常用 / 全部」）。
   - 完整保留原生标签（`订阅优先`、`限时免费`、`夜间折扣`、积分倍率与促销折扣价）、悬停模型说明及 **「配置自定义模型」** 入口。
   - **上下文窗口滑动胶囊**：支持 `300K / 600K / 1M` 一键切换，带 420ms 发光圆角滑块平滑过渡动效，状态零延迟同步到 WorkBuddy 输入框。
   - **思考强度滑块 + 思考开关**：点击/拖动滑块或按键盘 `← / →` 实时切换档位；「思考 开/关」自动记忆原档位；随时可点 **「原生菜单」**（或 `Shift + 点击` 模型按钮）呼出 WorkBuddy 原生菜单，关闭即刻恢复。
3. **4 套整卡皮肤 × `@_crisjav` 同款 Dither Waves 点阵波纹转场 × 6 套配色（面板内一键切换）**
   - **整卡皮肤**：`◆ 曜石暗夜` / `❖ 毛玻璃` / `⚡ 赛博霓虹` / `⌘ 复古终端`（自动适配系统深/浅色模式）。
   - **全卡 Dither Wave Sweep 扫屏转场**：打开面板或切换模型 / 上下文窗口 / 思考开关 / 皮肤配色时，一道彩色 4×4 Bayer 像素点阵波纹瞬间扫过整张卡片并平滑溶解消散成新状态（复刻 `@_crisjav` 在 `uxpilot.ai/labs` 分享的动态 UI 卡片转场）。
   - **常驻点阵海浪 & 3D 微倾互动**：`≋ 点阵海浪`（上下文卡 56px 头图 + 模型菜单 38px 头图 + 思考滑块三处联动 + 鼠标移过卡片 3D 视差微倾晃动与物理涌浪）/ `〰 声波点阵` / `✦ 星云流光`（静谧模式关闭扫屏与倾斜；弹窗关闭自动停止渲染，零后台耗电）。
   - **配色主题**：`跟随模型` / `粉紫星云` / `极光青蓝` / `赛博翠绿` / `暖橙星芒` / `星云紫罗兰`。

---

## 快速安装

> 零 npm 依赖。安装脚本会自动查找系统 Node.js（≥ 22.5），未安装时会自动复用 WorkBuddy 内置的便携版 Node.js。

### macOS
1. 下载本仓库（或从 [Releases](../../releases) 下载最新 zip 并解压），在终端进入目录运行：
   ```bash
   sh install-mac.sh
   ```
2. 按 `⌘Q` 彻底退出当前的 WorkBuddy，双击「应用程序」里的 **`WorkBuddy-CDP.app`** 打开即可生效。
   - 建议将程序坞（Dock）中的 WorkBuddy 图标替换为 `WorkBuddy-CDP.app`。

### Windows
1. 下载本仓库（或从 [Releases](../../releases) 下载最新 zip 并解压），直接双击 **`install-win.bat`**。
2. 彻底退出 WorkBuddy（包括右下角托盘图标右键退出），双击桌面上新生成的 **`WorkBuddy-CDP`** 快捷方式打开即可生效。
   - 如需固定到任务栏，右键桌面 `WorkBuddy-CDP` 快捷方式 →「固定到任务栏」。

---

## 一键更新（无需重启 WorkBuddy）

支持两种一键更新方式（Mac 与 Windows 双平台通用，自动拉取 GitHub 最新版、做语法校验并在失败时自动回滚）：

1. **WorkBuddy 界面内一键更新（推荐）**
   - 后台守护每 **3 天**静默检查一次 GitHub 最新版本（持久化记录上次检查时间，不频繁请求；带 API 限流自动回退）；
   - 发现新版本时，**底栏模型选择按钮上会主动亮起一个绿色小更新图标（`↑`）** 提醒，点开模型菜单底栏点击 **`● 更新 vX.Y.Z`** 即可自动下载、语法校验并在 2~3 秒内热加载最新版（平时也可以随时点击底栏 **`更新`** 手动立刻检测）。
2. **双平台一键更新脚本**
   - **macOS**：终端运行 `sh ~/.workbuddy-capsule/update-mac.sh`（或仓库内 `sh update-mac.sh`）
   - **Windows**：直接双击 `%USERPROFILE%\.workbuddy-capsule\update-win.bat`（或解压包内 `update-win.bat`）

---

## 卸载方法

- **macOS**：运行 `sh ~/.workbuddy-capsule/uninstall-mac.sh`（或仓库内 `sh uninstall-mac.sh`）
- **Windows**：双击 `%USERPROFILE%\.workbuddy-capsule\uninstall-win.bat`（或解压包内 `uninstall-win.bat`）

卸载仅移除本插件后台守护、启动器快捷方式与 `~/.workbuddy-capsule` 目录，**不会触碰 WorkBuddy 本体与任何对话数据**。

---

## 常见问题

- **WorkBuddy 自动更新后胶囊不见了怎么办？**
  - 自动更新后客户端默认会以无调试参数重启，无需重装本插件——彻底退出 WorkBuddy 后，再用 **`WorkBuddy-CDP`** 重新打开即可恢复。
- **会修改 WorkBuddy 安装包或上传数据吗？**
  - 不会。本工具仅通过本机调试端口（CDP）做纯前端 Shadow DOM 无侵入注入，只读本机对话数据库与日志，不修改安装包，不向任何外部服务器发送数据。
- **日志文件在哪？**
  - macOS：`~/.workbuddy-capsule/daemon.log`
  - Windows：`%USERPROFILE%\.workbuddy-capsule\daemon.log`

---

## 致谢与免责声明

- **灵感致谢**：底栏胶囊仪表盘与思考强度滑块交互灵感参考自开源项目 [Lumidarin/agy-capsule](https://github.com/Lumidarin/agy-capsule)（MIT）；点阵波浪动效视觉灵感参考自 [@_crisjav](https://x.com/_crisjav) 的 `dithercn` Waves。本项目全部代码均为面向 WorkBuddy 独立从零实现。
- **免责声明**：本项目为非官方社区增强工具，与 WorkBuddy 官方无任何隶属关系，按 MIT 协议开源提供。
