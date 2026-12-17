# dsh-conversation-toolkit-dyb

> 名字后缀 `-dyb` = 大尾巴（山东话读 yǐ bā），作者所有插件统一的后缀。

**对话界面修正包**，不是一个搜索全家桶。一个插件、设置里一行开关，装完只在四处动刀，全部可单独关掉。

## 分支模型

| 分支 | 用途 | 版本 |
|---|---|---|
| `main` | **发布分支**：默认分支，发布包从这里打包 | 0.1.1 + 双击折叠等交互改动 |
| `0.1.0` | **win / mac 兼容代码分支**：两边都从这里拉取、开发和验证 | 0.1.1 + 双击折叠 + 全局搜索等最新改动 |

- 发布包从 `main`（或经 0.1.0 验证后合入的提升）的仓库根目录打包；
- 日常顺序：`0.1.0` 上开发 / mac 设备拉取验证 → 通过后合入 `main` 发布；
- `snbc_win`、`mac`、`publish` 分支已废弃并删除，不要再往它们推送；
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

**3. 搜索当前会话** — `Ctrl+F` / macOS `⌘F` / 会话头部放大镜，面板落在内容区左上角，**下沿可拖高度**；**双击下沿横条折叠到最小高度，再双击还原**，`Esc`（横条聚焦时）回默认 320px。双击面板正文不会触发（不干扰选词/点结果）。

- 精确命中优先；开了「模糊匹配」时再补「字与字之间最多隔 5 个字符」的近似命中，标「近似」；
- 命中折叠内容会自动展开（派发 `beforematch`，让宿主自己展开再滚过去）；
- 高亮用 CSS Custom Highlight API，不往 React 管理的 DOM 插节点；
- **历史加载**：一条都没搜到时自动往更早的历史翻 3 页再搜；也可以点面板底部的「加载更早的消息再搜」手动翻 5 页（走宿主 `inputActions.loadOlder`，翻到没新内容就停）；
- 一个文本节点算一条结果，空格分词要求每个词都命中同一节点；
- **「搜索中…」**：防抖、翻历史、全局请求还没回来时，结果列表底部会多一行带动画的「搜索中…」，搜完自动消失；分批出结果时它始终贴在最后一行。

**分批展示**（不等"全部结果"）：

- 全局搜索：输入后**立刻**显示会话标题 / 路径匹配（本地算，先顶上），宿主的消息内容命中返回后追加在前面（同一会话去重，标题行带「标题匹配」标记）；请求期间「搜索中…」一直在最后一行；
- 当前会话搜索：0 结果翻历史时**每翻一页就重扫一遍**，这一页找到就马上显示并停止继续翻（不再等 3 页全部翻完）；
- 手动「加载更早的消息再搜」同样逐页出结果。

**全局搜索（`Ctrl+Shift+F` / macOS `⇧⌘F`）** —— 一次搜所有会话：

- 走宿主自带的会话搜索索引 `ctx.sessions.search(query, signal)`（不是自己扫 DOM），返回 `{ sessionId, snippet }`；
- 每行显示会话标题（来自 `ctx.sessions.list` 的 `displayTitle`）+ 命中片段（关键词标黄）；
- 点结果 → `ctx.uiWorkspace.openSession(sessionId)` 打开那个会话，并把关键词带过去自动开本地搜索（面板标题栏的模式按钮也能在「当前会话 / 全部会话」之间切换）；
- 全局搜索是宿主的**字面量**索引查询（不参与模糊开关），`hasMore` 时底部提示「还有更多结果，输入更精确的关键词试试」；
- 结果多了有「搜索中…」行兜着，请求可被打断（新输入会 `abort` 上一次）。

> **依赖宿主的会话全文索引（opt-in）**：`Ctrl+Shift+F` 走的是宿主 `ctx.sessions.search`。DSH 基座把 `session-query-sqlite` 的 `openAt` 默认设成 `never`（全文搜索默认关闭）。这种情况下面板会提示「没有开启会话全文索引」，并**退回按会话标题 / 路径匹配**；要能搜消息内容，在 profile 的 `cordis.patch.yml` 里加（或把 `openAt` 从 `never` 改成 `first-search`）：
>
> ```yaml
> - id: session-query-sqlite
>   name: '@deepseek-ai/dsh-session-query-sqlite'
>   config:
>     path: ':memory:'        # 或一个持久的 .db 路径
>     openAt: first-search
> ```
>
> 改完重启（或等配置层刷新）即可。`@deepseek-ai/dsh-experimental-session-search` 这个可选组合包做的就是同一件事。

**4. 拖动调整输入框高度** — 输入框上沿把手，**最小三行、最大 500px**（拖到底就是折叠后的高度）；拖动 / 方向键（`Shift` ×4）/ `Esc` 复位；高度记在浏览器。

**双击输入框上沿的横条 = 折叠到三行**，再双击还原到折叠前的状态（原来是钉住的高度就回到那个高度，原来是自动增高就回到自动），连续双击来回切。所有输入框（主会话、子会话）都是这个行为。双击输入框正文、发送按钮、附件 chip、菜单都不触发——双击选词不受影响。

## 设置

**设置 → 搜索和布局**（独立分区，不再挤在「通用」里），四个开关 + 一个「恢复默认」，改完立即生效（不用保存、不用刷新）。

开关存在**宿主的插件配置**里（`Config` schema，四个 `.volatile()` 布尔字段），所以同一个 profile 换浏览器也是一致的；宿主配置读不到时自动退回 `localStorage`，第一次接上宿主时会把本地已有的值推上去。`localStorage` 仍作为即时渲染的缓存。

分区标题行右上角的 **「+」** 可以把**别的插件 Config 里已有的 boolean 开关**挂到这里（只是新增一个调用位置，不改功能本身）：

- 下方「已有插件开关」可折叠，可模糊搜索（名称 / 描述 / 插件 id / key），点击即添加到「已添加的开关」；
- 已添加的开关直接读写来源插件的 Config（`ctx.configForms`），并跟随来源的值变化；
- 本地搜不到时可让 AI 结合整句话分析（宿主 `/plugins/conversation-toolkit-dyb/ai-switch` 调默认模型），AI 只能从候选清单里选，客户端还会二次校验；
- 已添加列表存在 `localStorage`（`dsh.conversation-toolkit:pins`），折叠状态也存在本地。

## 安装

发布版（npm）：

```bash
dsh plugin --profile web add dsh-conversation-toolkit-dyb --registry https://registry.npmjs.org
```

本机/源码安装（发布分支以 `link:` 方式接入）：

```bash
git clone --branch main git@codehub.devcloud.cn-north-4.huaweicloud.com:b4473ce753cd4612a33af528532fd6c3/dsh-conversation-toolkit-dyb.git
cd dsh-conversation-toolkit-dyb
dsh plugin --profile web add "$PWD" --registry https://registry.npmjs.org
node scripts/dev-link.mjs        # 让宿主半边与测试解析 @deepseek-ai/schemastery
```

macOS 设备开发把 `--branch main` 换成 `--branch 0.1.0`（win / mac 兼容代码分支，两边都从这里拉取）；`snbc_win`、`mac` 分支已删除。`dev-link.mjs` 只在本地 `link:` 安装或跑测试时需要；从 npm 安装会正常装依赖，不需要这一步。

也可以在「设置 → 插件 → 添加插件」里选本目录，效果相同。装完刷新页面或重启 DSH 均可；rc.5 的 client-hmr 会把新启用的插件图推给已经打开的页面，但宿主半边（`index.js` 等）的改动仍需重启或重开插件（见「开发」）。完整设备清单见 [NEW-DEVICE.md](./NEW-DEVICE.md)。

要求 `dsh >= 0.2.2-rc.1 < 0.3.0` 与 Web GUI。无构建步骤；只有「+」里的 AI 兜底会调用一次宿主默认模型（本地有匹配时不调）。

## 实现要点

- `client.js` 单文件：四个功能各自独立，关掉哪个就卸掉哪个的 DOM / CSS；
- 两个拖拽（面板下沿、输入框上沿）共用同一个 `useVerticalDrag`（pointer capture + 夹紧 + 双击复位 + 方向键）；
- 面板位置跟随会话区（`ResizeObserver` + 窗口 resize），不再有轮询；拖动时也不再显示 px 徽标；
- 选择器只用稳定 `data-*` 属性 + CSS Module 类名后缀（`*="actionRow"` / `*="footerActions"` / `*="footer"`）；
- 「+ 添加开关」的候选来自 `ctx.configForms.describe()`（宿主各插件 Config 的顶层 boolean 字段，label 取 schema description；volatile 与否都标出来），读写走 `configForms.get(ns).set()`；AI 兜底由 `index.js` 的宿主路由 `POST /plugins/conversation-toolkit-dyb/ai-switch` 调 `ctx.llm.stream`，只接受 loopback 请求。

## 已验证 / 未验证

仓库里的 `test/` 是 jsdom + React 18 的测试台，两套脚本 **81 + 216 项检查**全绿：

- `test/test-toolkit.js`（81 项）：模块形状、三个槽位、四个样式片段；设置行四个开关 + 恢复默认；逐个关掉功能后的 DOM/CSS 变化；搜索（精确 + 5 字内近似、多词、折叠展开、面板拖动与记忆）；历史加载；`@` 模糊。
- `test/test-full.js`（216 项）：搜索中状态、分批展示（标题先出 / 翻一页就出结果）、Ctrl+Shift+F 全局搜索（会话标题 / 打开会话 / hasMore / 索引关闭时的标题回退）；包元数据与发布形态；宿主 `Config` schema；宿主配置优先与旧键迁移；5/6 字间隔边界；高亮段数；开关矩阵；输入框高度与三行最小值；双击折叠/还原、折叠态拖拽跟手；搜索面板双击折叠；确认按钮样式；300 条消息下的耗时；恢复默认写宿主；操控开关中心（候选枚举 / 模糊过滤 / 折叠 / 添加移除切换 / 已添加列表恢复 / 中英占位文案）、AI 兜底（0 命中触发 / 载荷 / 伪造结果剔除 / 无结果 / 降级）与宿主 AI 路由（loopback 守卫、默认模型、提示词、503 降级）。

真实浏览器观感已由用户在 macOS 上手动验收通过（2026-12-17，DSH Desktop 0.15.0 / 核心 0.2.3-alpha.3，Node 24.21）；干净 profile 的 tarball 安装、卸载链路同样验证通过。Windows 侧由 Windows 设备验收。

## 已知脆弱点

`@` 那半段依赖 `ctx.inputTriggers` 实例上的 `live.sources`（TS `private` 字段，运行时是普通属性）。宿主改成 `#private` 后**只有 `@` 模糊**会静默失效，搜索不受影响；备用方案是改包 `ctx.remote.sessionReferenceResolver.candidates`。

## 开发

`main` 是发布分支，`0.1.0` 是 win / mac 兼容代码分支（最新功能都在这里：双击折叠、三行最小高度、搜索中状态、Ctrl+Shift+F 全局搜索、分批展示等）。`0.1.1` 相对 0.1.0 增加 macOS 适配：快捷键提示按平台显示 `⌘F`、本地依赖链接脚本 `scripts/dev-link.mjs`、发布脚本 `scripts/publish.sh` 和设备文档 [NEW-DEVICE.md](./NEW-DEVICE.md)，四个功能本身不变。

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
