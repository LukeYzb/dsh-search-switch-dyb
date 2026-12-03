# dsh-conversation-toolkit-dyb

> 名字后缀 `-dyb` = 大尾巴（山东话读 yǐ bā），作者所有插件统一的后缀。

**对话界面修正包**，不是一个搜索全家桶。一个插件、设置里一行开关，装完只在四处动刀，全部可单独关掉。

## 分支模型

| 分支 | 用途 | 版本 |
|---|---|---|
| `main` | 产品 / 发布 / 设备文档，不放代码 | — |
| `publish` | 发布分支：可发布内容（本分支） | 0.1.1 |
| `mac` | macOS 设备工作分支（与 publish 同步） | 0.1.1 |
| `snbc_win` | Windows 设备开发分支 | 0.1.0 |

- 发布包从 `publish` 的仓库根目录打包；
- 文档改动先落 `main`，再同步到 `publish` / 设备分支；
- macOS 新设备接入见 [NEW-DEVICE.md](./NEW-DEVICE.md)。

## 两条主打（市面没有同类）

**1. 确认按钮靠左** — 审批、提问、计划确认这三类「等你判断」的卡片，操作按钮一直在右下角，离内容起点很远。插件把按钮组挪到左下角：

```
原来                                  现在
┌───────────────────────────┐         ┌───────────────────────────┐
│ 等待审批                   │         │ 等待审批                   │
│ 工具 Pwsh 请求越权执行      │         │ 工具 Pwsh 请求越权执行      │
│             [拒绝] [允许一次]│         │ [拒绝] [允许一次]           │
└───────────────────────────┘         └───────────────────────────┘
```

- 审批卡（`[data-approval-key]`）：按钮行改 `justify-content:flex-start`；
- 提问卡（`[data-question-key]`）：footer `row-reverse`，按钮组到最左、页码留最右；
- 计划确认卡（`[data-plan-review-key]`）：同样的反向。

**2. 会话 `@` 候选的模糊匹配** — 宿主的文件候选本来就做子序列打分，但 `@` 里的**会话候选**只做逐字段 `includes`，乱序、多词、拼错一点都搜不到。插件给 `@` 源的 `candidates` 包一层，补一份模糊命中，并在行描述前标「近似 ·」让你看得出是插件补的。文件候选原样不动。

## 另外两个（有同类，但我们这版更顺手）

**3. 搜索当前会话** — `Ctrl+F` / macOS `⌘F` / 会话头部放大镜，面板落在内容区左上角，**下沿可拖高度**；**双击面板（或把手）折叠到最小高度，再双击还原**，`Esc`（把手聚焦时）回默认 320px。

- 精确命中优先；开了「模糊匹配」时再补「字与字之间最多隔 5 个字符」的近似命中，标「近似」；
- 命中折叠内容会自动展开（派发 `beforematch`，让宿主自己展开再滚过去）；
- 高亮用 CSS Custom Highlight API，不往 React 管理的 DOM 插节点；
- **历史加载**：一条都没搜到时自动往更早的历史翻 3 页再搜；也可以点面板底部的「加载更早的消息再搜」手动翻 5 页（走宿主 `inputActions.loadOlder`，翻到没新内容就停）；
- 一个文本节点算一条结果，空格分词要求每个词都命中同一节点。

**4. 拖动调整输入框高度** — 输入框上沿把手，**最小三行、最大 500px**（拖到底就是折叠后的高度）；拖动 / 方向键（`Shift` ×4）/ `Esc` 复位；高度记在浏览器。

**双击输入框任意位置 = 折叠到三行**，再双击还原到折叠前的状态（原来是钉住的高度就回到那个高度，原来是自动增高就回到自动），连续双击来回切。所有输入框（主会话、子会话）都是这个行为；双击发送按钮、附件 chip、菜单不会触发。双击上沿把手同样切换。

> 代价：折叠手势占用了"双击选词"——双击输入框里的文字会先选中该词再折叠。不想要的话把 `client.js` 里 `onDoubleClick` 的守卫加上 `if (window.getSelection()?.toString()) return;` 即可。

## 设置

**设置 → 通用 → dsh-conversation-toolkit-dyb**，一行四个开关 + 一个「恢复默认」，改完立即生效（不用保存、不用刷新）。

开关存在**宿主的插件配置**里（`Config` schema，四个 `.volatile()` 布尔字段），所以同一个 profile 换浏览器也是一致的；宿主配置读不到时自动退回 `localStorage`，第一次接上宿主时会把本地已有的值推上去。`localStorage` 仍作为即时渲染的缓存。

## 安装

发布版（npm）：

```bash
dsh plugin --profile web add dsh-conversation-toolkit-dyb --registry https://registry.npmjs.org
```

本机/源码安装（发布分支以 `link:` 方式接入）：

```bash
git clone --branch publish git@codehub.devcloud.cn-north-4.huaweicloud.com:b4473ce753cd4612a33af528532fd6c3/dsh-conversation-toolkit-dyb.git
cd dsh-conversation-toolkit-dyb
dsh plugin --profile web add "$PWD" --registry https://registry.npmjs.org
node scripts/dev-link.mjs        # 让宿主半边与测试解析 @deepseek-ai/schemastery
```

macOS 设备开发把 `--branch publish` 换成 `--branch mac`，Windows 设备开发换成 `--branch snbc_win`。`dev-link.mjs` 只在本地 `link:` 安装或跑测试时需要；从 npm 安装会正常装依赖，不需要这一步。

也可以在「设置 → 插件 → 添加插件」里选本目录，效果相同。装完刷新页面或重启 DSH 均可；rc.5 的 client-hmr 会把新启用的插件图推给已经打开的页面，但宿主半边（`index.js` 等）的改动仍需重启或重开插件（见「开发」）。完整设备清单见 [NEW-DEVICE.md](./NEW-DEVICE.md)。

要求 `dsh >= 0.2.2-rc.1 < 0.3.0` 与 Web GUI。无构建步骤、不联网、不调模型。

## 实现要点

- `client.js` 单文件：四个功能各自独立，关掉哪个就卸掉哪个的 DOM / CSS；
- 两个拖拽（面板下沿、输入框上沿）共用同一个 `useVerticalDrag`（pointer capture + 夹紧 + 双击复位 + 方向键）；
- 面板位置跟随会话区（`ResizeObserver` + 窗口 resize），不再有轮询；拖动时也不再显示 px 徽标；
- 选择器只用稳定 `data-*` 属性 + CSS Module 类名后缀（`*="actionRow"` / `*="footerActions"` / `*="footer"`）。

## 已验证 / 未验证

仓库里的 `test/` 是 jsdom + React 18 的测试台，两套脚本 **75 + 110 项检查**全绿：

- `test/test-toolkit.js`（75 项）：模块形状、三个槽位、四个样式片段；设置行四个开关 + 恢复默认；逐个关掉功能后的 DOM/CSS 变化；搜索（精确 + 5 字内近似、多词、折叠展开、面板拖动与记忆）；历史加载；`@` 模糊。
- `test/test-full.js`（110 项）：包元数据与发布形态；宿主 `Config` schema；宿主配置优先与旧键迁移；5/6 字间隔边界；高亮段数；开关矩阵；输入框高度；确认按钮样式；300 条消息下的耗时；恢复默认写宿主。

未验证的是真实浏览器里的观感（设置行排版、按钮间距、拖拽手感）——刷新页面后看一眼（必要时重启 DSH）。本机复核环境：macOS 15.6 / arm64、Node 24.19.0、DSH 0.2.2-rc.5，两套测试同样全绿。

## 已知脆弱点

`@` 那半段依赖 `ctx.inputTriggers` 实例上的 `live.sources`（TS `private` 字段，运行时是普通属性）。宿主改成 `#private` 后**只有 `@` 模糊**会静默失效，搜索不受影响；备用方案是改包 `ctx.remote.sessionReferenceResolver.candidates`。

## 开发

`publish` 与 `mac` 都是 `0.1.1`（mac 与 publish 同源）；`snbc_win` 是 `0.1.0` Windows 设备分支；`main` 只放文档。`0.1.1` 相对 0.1.0 增加 macOS 适配：快捷键提示按平台显示 `⌘F`、本地依赖链接脚本 `scripts/dev-link.mjs`、发布脚本 `scripts/publish.sh` 和设备文档 [NEW-DEVICE.md](./NEW-DEVICE.md)，四个功能本身不变。

首次开发准备与测试：

```bash
node scripts/dev-link.mjs        # 链接 DSH 自带的 @deepseek-ai/schemastery（仅本地 link 安装需要）
cd test
npm install --no-audit --no-fund --registry https://registry.npmjs.org
npm test                         # 依次跑 test-toolkit.js 与 test-full.js
```

Windows 上照 [PUBLISH.md](./PUBLISH.md) 第 1 节的 PowerShell 命令装测试依赖即可。

改 `client.js`（客户端）后，rc.5 的 `client-hmr` 每 0.5 秒轮询一次 bundle，已打开的页面会自动热替换，刷新页面也能拿到新版本；页面没反应时再重启 DSH。改 `index.js`（宿主半边的 `Config`）、`cordis.patch.yml` 或 `package.json` 后，重启 DSH（或在插件页把该插件关再开）再验证。`hmr.root` 只覆盖宿主侧源码模块，不负责客户端 bundle。

发布（macOS）用 `scripts/publish.sh`，参数与 `scripts/publish.ps1` 对齐：

```bash
scripts/publish.sh --dry-run
scripts/publish.sh
```
