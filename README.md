# dsh-search-switch-dyb

中文 | [English](#english)

> 名字后缀 `-dyb` = 大尾巴（山东话读 yǐ bā），作者所有插件统一的后缀。

**为更合适做出调试。** 以开关控制搜索和布局的界面，包含其他插件已有的开关：一个插件、设置里一行开关，装完只在四处动刀，全部可单独关掉；「+」还能把别的插件已有的开关挂到设置分区里。

## 截图

示意图（`assets/screenshots/`，中英各一套，3200×1800；README 里用绝对地址，npm 页面也能显示）：

![功能总览](https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/screenshots/10-overview.zh.png)

| 搜索：当前会话 / 全部会话（目录 / 内容 / 全部、大小写 / 整词 / 正则） | 设置分区 + 操控开关中心 |
|---|---|
| ![搜索](https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/screenshots/11-search.zh.png) | ![设置](https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/screenshots/12-settings.zh.png) |

## 分支模型

| 分支 | 用途 | 版本 |
|---|---|---|
| `main` | **发布分支**：默认分支，发布包从这里打包（`0.2.0` 已合入） | 0.2.0 |
| `0.2.0` | **win / mac 兼容代码分支**：两边拉取、开发和验证；合入 `main` 后保留 | 0.2.0 |
| `0.1.0` | 旧开发分支（历史保留，不再更新） | 0.2.0 |

- 发布包从 `main` 的仓库根目录打包；
- 日常顺序：在 `0.2.0` 上开发 / mac 设备拉取验证 → 通过后合入 `main`（`0.2.0` 分支保留，继续作为开发/验证分支）；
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
- **搜索范围**：除了「当前会话 / 全部会话」模式，面板上还有「会话目录 / 会话内容 / 会话全部」三种范围 —— 目录只匹配会话标题与路径，内容只搜消息正文，全部两者都搜（全局模式默认「全部」，当前会话默认「内容」）。全局模式下「目录」不调用宿主索引，本机立刻出结果；
- **匹配选项**：`Aa` 区分大小写、`W` 整词（只把 ASCII 字母数字下划线算词内字符，中文不受影响）、`.*` 正则（整句作 pattern，非法正则会提示「正则表达式有误」）；三个选项记在浏览器里（`dsh.conversation-toolkit:find-flags`），下次打开还在；正则模式下不叠加模糊匹配；
- **最近搜索**：空查询时结果区顶部列出最近 8 条（按 Enter / 点结果 / 关面板时记录，`dsh.conversation-toolkit:find-recent`），点一下直接填入再搜，可一键清空；
- **宿主索引的限制**：全局模式的「会话内容」走宿主的字面量索引，区分大小写 / 整词 / 正则只作用于「会话目录」和当前会话的本地查找；正则开启时全局内容部分不查询（面板底部会提示），改用「会话目录」范围即可用正则在会话标题 / 路径里搜；
- **「搜索中…」**：防抖、翻历史、全局请求还没回来时，结果列表底部会多一行带动画的「搜索中…」，搜完自动消失；分批出结果时它始终贴在最后一行。

**分批展示**（不等"全部结果"）：

- 全局搜索：输入后**立刻**显示会话标题 / 路径匹配（本地算，先顶上），宿主的消息内容命中返回后追加在前面（同一会话去重，标题行带「标题匹配」标记）；请求期间「搜索中…」一直在最后一行；
- 当前会话搜索：0 结果翻历史时**每翻一页就重扫一遍**，这一页找到就马上显示并停止继续翻（不再等 3 页全部翻完）；
- 手动「加载更早的消息再搜」同样逐页出结果。

**全局搜索（`Ctrl+Shift+F` / macOS `⇧⌘F`）** —— 一次搜所有会话：

- 走宿主自带的会话搜索索引 `ctx.sessions.search(query, signal)`（不是自己扫 DOM），返回 `{ sessionId, snippet }`；
- 每行显示会话标题（来自 `ctx.sessions.list` 的 `displayTitle`）+ 命中片段（关键词标黄）；
- 点结果 → `ctx.uiWorkspace.openSession(sessionId)` 打开那个会话，并把关键词带过去自动开本地搜索（面板标题栏的模式按钮也能在「当前会话 / 全部会话」之间切换；旁边的范围按钮选择会话目录 / 会话内容 / 会话全部）；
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
- 已添加列表存在 `localStorage`（`dsh.conversation-toolkit:pins`），折叠状态也存在本地。

## 安装

发布版（npm）：

```bash
dsh plugin --profile web add dsh-search-switch-dyb --registry https://registry.npmjs.org
```

本机/源码安装（发布分支以 `link:` 方式接入）：

```bash
git clone --branch main https://github.com/LukeYzb/dsh-search-switch-dyb.git
cd dsh-search-switch-dyb
dsh plugin --profile web add "$PWD" --registry https://registry.npmjs.org
node scripts/dev-link.mjs        # 让宿主半边与测试解析 @deepseek-ai/schemastery
```

macOS 设备开发把 `--branch main` 换成 `--branch 0.2.0`（win / mac 兼容代码分支，两边都从这里拉取）；`snbc_win`、`mac` 分支已删除。`dev-link.mjs` 只在本地 `link:` 安装或跑测试时需要；从 npm 安装会正常装依赖，不需要这一步。

也可以在「设置 → 插件 → 添加插件」里选本目录，效果相同。装完刷新页面或重启 DSH 均可；rc.5 的 client-hmr 会把新启用的插件图推给已经打开的页面，但宿主半边（`index.js` 等）的改动仍需重启或重开插件（见「开发」）。完整设备清单见 [NEW-DEVICE.md](./NEW-DEVICE.md)。

要求 `dsh >= 0.2.2-rc.1 < 0.3.0` 与 Web GUI。无构建步骤、不联网、不调模型。

## 实现要点

- `client.js` 单文件：四个功能各自独立，关掉哪个就卸掉哪个的 DOM / CSS；
- 两个拖拽（面板下沿、输入框上沿）共用同一个 `useVerticalDrag`（pointer capture + 夹紧 + 双击复位 + 方向键）；
- 面板位置跟随会话区（`ResizeObserver` + 窗口 resize），不再有轮询；拖动时也不再显示 px 徽标；
- 选择器只用稳定 `data-*` 属性 + CSS Module 类名后缀（`*="actionRow"` / `*="footerActions"` / `*="footer"`）；
- 「+ 添加开关」的候选来自 `ctx.configForms.describe()`（宿主各插件 Config 的顶层 boolean 字段，label 取 schema description），读写走 `configForms.get(ns).set()`；`index.js` 仍然只有 `Config` 与空的 `apply`，不提供任何路由。

## 已验证 / 未验证

仓库里的 `test/` 是 jsdom + React 18 的测试台，两套脚本 **81 + 223 项检查**全绿（含中英字典键镜像检查）：

- `test/test-toolkit.js`（81 项）：模块形状、四个槽位、四个样式片段；设置行四个开关 + 恢复默认；逐个关掉功能后的 DOM/CSS 变化；搜索（精确 + 5 字内近似、多词、折叠展开、面板拖动与记忆）；历史加载；`@` 模糊。
- `test/test-full.js`（223 项）：中英字典键镜像（防止中文界面漏 key 回退成英文）、搜索中状态、分批展示（标题先出 / 翻一页就出结果）、Ctrl+Shift+F 全局搜索（会话标题 / 打开会话 / hasMore / 索引关闭时的标题回退）；搜索范围（会话目录 / 内容 / 全部 × 当前会话 / 全部会话）、大小写 / 整词 / 正则、最近搜索与选项持久化；包元数据与发布形态；宿主 `Config` schema；宿主配置优先与旧键迁移；5/6 字间隔边界；高亮段数；开关矩阵；输入框高度与三行最小值；双击折叠/还原、折叠态拖拽跟手；搜索面板双击折叠；确认按钮样式；300 条消息下的耗时；恢复默认写宿主；操控开关中心（候选枚举 / 模糊过滤 / 折叠 / 添加移除切换 / 已添加列表恢复 / 中英界面文案）。

真实浏览器观感已由用户在 macOS 上手动验收通过（2026-12-17，DSH Desktop 0.15.0 / 核心 0.2.3-alpha.3，Node 24.21）；干净 profile 的 tarball 安装、卸载链路同样验证通过。Windows 侧由 Windows 设备验收。

## 已知脆弱点

`@` 那半段依赖 `ctx.inputTriggers` 实例上的 `live.sources`（TS `private` 字段，运行时是普通属性）。宿主改成 `#private` 后**只有 `@` 模糊**会静默失效，搜索不受影响；备用方案是改包 `ctx.remote.sessionReferenceResolver.candidates`。

## 开发

`main` 是发布分支，`0.2.0` 是 win / mac 兼容代码分支，两边同一版本 `0.2.0`（旧的 `0.1.0` 分支保留；npm 最新也是 `0.2.0`）。当前功能：双击折叠、三行最小高度、搜索中状态、Ctrl+Shift+F 全局搜索、分批展示、搜索范围与匹配选项（大小写 / 整词 / 正则）、最近搜索、搜索和布局设置与操控开关中心。macOS 适配见 [NEW-DEVICE.md](./NEW-DEVICE.md)：快捷键提示按平台显示 `⌘F`、`scripts/dev-link.mjs`、`scripts/publish.sh` 和设备文档。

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

## English

[中文](#dsh-search-switch-dyb) | English

> The `-dyb` suffix in the name means "big tail" (pronounced yǐ bā in the Shandong dialect); all of the author's plugins share it.

**Switched to fit better.** A switch-controlled search and layout UI for DeepSeek Harness, including switches from other plugins: one plugin, one row of switches in Settings, touching only four places after install, each of which can be turned off on its own; the "+" button can also pin switches that already exist in other plugins into the settings section.

### Screenshots

Illustrative mockups (`assets/screenshots/`, one set in Chinese and one in English, 3200×1800; absolute URLs are used so the images also show up on npm):

![Overview](https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/screenshots/10-overview.en.png)

| Search: this chat / all chats (titles / content / all, case / whole word / regex) | Settings section + switch hub |
|---|---|
| ![Search](https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/screenshots/11-search.en.png) | ![Settings](https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/screenshots/12-settings.en.png) |

### Branch model

| Branch | Purpose | Version |
|---|---|---|
| `main` | **Release branch**: the default branch; release packages are built from it (`0.2.0` merged) | 0.2.0 |
| `0.2.0` | **Windows / macOS compatible development branch**: both devices pull, develop and verify here; kept after merging into `main` | 0.2.0 |
| `0.1.0` | Old development branch (kept for history, no longer updated) | 0.2.0 |

- Release packages are built from the repository root on `main`;
- Daily flow: develop on `0.2.0` / verify on the macOS device → merge into `main` once verified (`0.2.0` is kept as the development/verification branch);
- The `snbc_win`, `mac` and `publish` branches are deprecated and deleted; don't push to them;
- For setting up a new macOS device, see [NEW-DEVICE.md](./NEW-DEVICE.md).

### Two headline features (nothing equivalent on the market)

**1. Decision buttons on the left** — approval, question and plan-review cards are the three kinds of "waiting for your judgement" cards; their action buttons have always sat in the bottom-right corner, far from where the content starts. The plugin moves the button group to the bottom-left:

```
Before                                 After
┌──────────────────────────────┐       ┌──────────────────────────────┐
│ Waiting for approval         │       │ Waiting for approval         │
│ Tool Pwsh requests elevation │       │ Tool Pwsh requests elevation │
│               [Deny] [Allow] │       │ [Deny] [Allow]               │
└──────────────────────────────┘       └──────────────────────────────┘
```

- Approval cards (`[data-approval-key]`): the button row gets `justify-content:flex-start`;
- Question cards (`[data-question-key]`): the footer gets `row-reverse`, so the buttons go to the far left and the page counter stays on the far right;
- Plan-review cards (`[data-plan-review-key]`): reversed the same way.

**2. Fuzzy matching for session candidates in `@`** — the host already scores file candidates by subsequence, but the **session candidates** under `@` only do per-field `includes`, so out-of-order, multi-word or slightly misspelled queries find nothing. The plugin wraps the `@` source's `candidates` and adds fuzzy hits, prefixing their description with "Near ·" so you can tell the plugin added them. File candidates are left untouched.

### The other two (alternatives exist, but our take is handier)

**3. Find in the current chat** — `Ctrl+F` / macOS `⌘F` / the magnifier in the session header; the panel opens at the top-left of the content area, and **its bottom edge can be dragged to resize**; **double-clicking the bottom bar collapses it to the minimum height and double-clicking again restores it**; `Esc` (while the bar is focused) resets it to 320px. Double-clicking the panel body does nothing (it doesn't interfere with selecting text or clicking results).

- Exact hits first; when "Fuzzy matching" is on, near matches with at most 5 characters between characters are appended and tagged "Near";
- Hits inside collapsed content expand automatically (a `beforematch` event is dispatched so the host expands it and we can scroll there);
- Highlights use the CSS Custom Highlight API; no nodes are inserted into the React-managed DOM;
- **History loading**: when nothing is found, it automatically pages 3 older pages and searches again; you can also click "Load earlier messages and search" at the bottom of the panel to page 5 more (through the host's `inputActions.loadOlder`; it stops when no new content arrives);
- One text node counts as one result; whitespace-separated words must all hit the same node;
- **Search scope**: besides the "This chat / All chats" mode, the panel has three scopes: "Chat titles / Chat content / All" — titles match only session titles and paths, content searches only message bodies, All searches both (defaults: "All" in global mode, "Content" in this-chat mode). In global mode "Chat titles" does not call the host index and returns results locally right away;
- **Match options**: `Aa` case-sensitive, `W` whole word (only ASCII letters, digits and underscore count as word characters; Chinese is unaffected), `.*` regex (the whole query is the pattern; an invalid pattern shows "Invalid regular expression"); the three options are stored in the browser (`dsh.conversation-toolkit:find-flags`) and persist across openings; fuzzy matching is not applied in regex mode;
- **Recent searches**: when the query is empty, the top of the result area lists the last 8 searches (recorded on Enter / clicking a result / closing the panel; `dsh.conversation-toolkit:find-recent`); click one to fill it in and search again, or clear them all;
- **Host index limitation**: global "Chat content" goes through the host's literal index, so case / whole word / regex only apply to "Chat titles" and the local find in the current chat; with regex on, the global content part is not queried (the panel shows a note at the bottom) — switch the scope to "Chat titles" to use regex on session titles / paths;
- **"Searching…"**: while debouncing, paging history or waiting for a global request, an animated "Searching…" row stays at the bottom of the result list and disappears when done; when results stream in batches it always stays last.

**Streaming results** (don't wait for "all results"):

- Global search: after typing, session title / path matches show **immediately** (computed locally), and host message hits are prepended once they arrive (deduplicated per session; title rows carry a "Title match" tag); while the request is pending, "Searching…" stays at the last row;
- In-chat search: when 0 results triggers history paging, it **rescans after every page** and shows results as soon as a page hits, then stops paging (no longer waiting for all 3 pages);
- The manual "Load earlier messages and search" also emits results page by page.

**Global search (`Ctrl+Shift+F` / macOS `⇧⌘F`)** — search every chat at once:

- Uses the host's session-search index `ctx.sessions.search(query, signal)` (no DOM scanning of its own), which returns `{ sessionId, snippet }`;
- Each row shows the session title (from `displayTitle` in `ctx.sessions.list`) plus the matching snippet (keywords highlighted in yellow);
- Clicking a result → `ctx.uiWorkspace.openSession(sessionId)` opens that session and carries the query over to open the local search automatically (the mode button in the panel's title bar switches between "This chat / All chats"; the scope buttons next to it pick chat titles / chat content / all);
- Global search is the host's **literal** index query (the fuzzy switch does not apply); when `hasMore`, the bottom hints "More results exist — try a more specific phrase";
- "Searching…" covers slow results, and requests can be interrupted (new input `abort`s the previous one).

> **Depends on the host's session full-text index (opt-in)**: `Ctrl+Shift+F` uses the host's `ctx.sessions.search`. The DSH base sets `session-query-sqlite`'s `openAt` to `never` by default (full-text search off). In that case the panel shows that the session full-text index is disabled and **falls back to session title / path matching**; to search message content, add this to the profile's `cordis.patch.yml` (or change `openAt` from `never` to `first-search`):
>
> ```yaml
> - id: session-query-sqlite
>   name: '@deepseek-ai/dsh-session-query-sqlite'
>   config:
>     path: ':memory:'        # or a persistent .db path
>     openAt: first-search
> ```
>
> Restart (or wait for the config layer to refresh) afterwards. The optional bundle `@deepseek-ai/dsh-experimental-session-search` does the same thing.

**4. Drag to resize the composer** — a handle on the composer's top edge, **minimum three lines, maximum 500px** (dragging to the bottom is the collapsed height); drag / arrow keys (`Shift` ×4) / `Esc` to reset; the height is remembered in the browser.

**Double-clicking the bar on the composer's top edge = collapse to three lines**; double-click again to restore the state before collapsing (a pinned height returns to that height, auto-grow returns to auto), and repeated double-clicks toggle it. This works for every composer (main chat, sub-chats). Double-clicking the composer body, the send button, attachment chips or menus does not trigger it — double-click selection is unaffected.

### Settings

**Settings → Search & Layout** (its own section, no longer squeezed into "General"): four switches plus "Reset to defaults"; changes take effect immediately (no save, no refresh).

The switches live in the **host's plugin config** (the `Config` schema, four `.volatile()` boolean fields), so the same profile behaves the same across browsers; when the host config is unavailable the plugin falls back to `localStorage`, and the first time it connects to the host it pushes the local values up. `localStorage` is kept as an immediate-render cache.

The **"+"** at the top-right of the section header can pin **boolean switches that already exist in other plugins' Config** here (it only adds another place to call them; it doesn't change their behaviour):

- The collapsible "Existing plugin switches" list below can be fuzzy-searched (label / description / plugin id / key); click an item to add it to "Added switches";
- Added switches read and write the source plugin's Config directly (`ctx.configForms`) and follow changes from the source;
- The added list is stored in `localStorage` (`dsh.conversation-toolkit:pins`), and its collapsed state is stored locally too.

### Install

Released version (npm):

```bash
dsh plugin --profile web add dsh-search-switch-dyb --registry https://registry.npmjs.org
```

Local / source install (the release branch is wired in as a `link:`):

```bash
git clone --branch main https://github.com/LukeYzb/dsh-search-switch-dyb.git
cd dsh-search-switch-dyb
dsh plugin --profile web add "$PWD" --registry https://registry.npmjs.org
node scripts/dev-link.mjs        # lets the host half and the tests resolve @deepseek-ai/schemastery
```

On macOS dev machines, replace `--branch main` with `--branch 0.2.0` (the Windows / macOS compatible development branch; both devices pull from it); `snbc_win` and `mac` are deleted. `dev-link.mjs` is only needed for local `link:` installs or running tests; installing from npm resolves dependencies normally and doesn't need it.

You can also pick this directory in "Settings → Plugins → Add plugin"; same result. After installing, refresh the page or restart DSH; rc.5's client-hmr pushes newly enabled plugin graphs to open pages, but changes to the host half (`index.js` etc.) still need a restart or re-enabling the plugin (see "Development"). Full device checklist: [NEW-DEVICE.md](./NEW-DEVICE.md).

Requires `dsh >= 0.2.2-rc.1 < 0.3.0` and the Web GUI. No build step, no network, no model calls.

### Implementation notes

- `client.js` is a single file: each of the four features is independent, and turning one off removes its DOM / CSS;
- The two drags (find panel bottom edge, composer top edge) share one `useVerticalDrag` (pointer capture + clamping + double-click reset + arrow keys);
- The panel follows the conversation area (`ResizeObserver` + window resize), with no polling; no px badge is shown while dragging;
- Selectors rely only on stable `data-*` attributes + CSS Module class suffixes (`*="actionRow"` / `*="footerActions"` / `*="footer"`);
- The candidates for "+ Add switch" come from `ctx.configForms.describe()` (top-level boolean fields of the host's plugin Configs, label from the schema description); reads and writes go through `configForms.get(ns).set()`. `index.js` still only has `Config` and an empty `apply`, and exposes no routes.

### Verified / not verified

The `test/` directory is a jsdom + React 18 test bench; the two scripts pass **81 + 223 checks** (including a zh/en dictionary key-mirror check):

- `test/test-toolkit.js` (81 checks): module shape, four slots, four style parts; the four switches + reset in the settings row; DOM/CSS changes when each feature is turned off; search (exact + within-5-characters fuzzy, multiple words, collapsed expansion, panel drag and memory); history loading; `@` fuzzy matching.
- `test/test-full.js` (223 checks): zh/en dictionary key mirror (so missing keys in the Chinese UI don't fall back to English), "Searching…" state, streaming results (titles first / results as soon as a page hits), Ctrl+Shift+F global search (session titles / opening sessions / hasMore / title fallback when the index is off); search scope (titles / content / all × this chat / all chats), case / whole word / regex, recent searches and option persistence; package metadata and publish shape; host `Config` schema; host config precedence and old-key migration; 5/6-character gap boundaries; highlight span counts; switch matrix; composer height and the three-line minimum; double-click collapse/restore and dragging while collapsed; double-click collapse of the find panel; decision button styles; timing with 300 messages; reset writing to the host; the switch hub (candidate enumeration / fuzzy filtering / collapse / add-remove-toggle / added-list restore / zh-en UI copy).

The real browser look and feel has been manually verified by the user on macOS (2026-12-17, DSH Desktop 0.15.0 / core 0.2.3-alpha.3, Node 24.21); a clean-profile tarball install and uninstall flow has been verified too. Windows-side verification is done on a Windows device.

### Known fragile points

The `@` half depends on `live.sources` on the `ctx.inputTriggers` instance (a TS `private` field that is a plain property at runtime). If the host switches to `#private`, **only `@` fuzzy matching** silently stops working; search is unaffected. The fallback is to patch `ctx.remote.sessionReferenceResolver.candidates`.

### Development

`main` is the release branch and `0.2.0` is the Windows / macOS compatible development branch; both share version `0.2.0` (the old `0.1.0` branch is kept, and npm's latest is `0.2.0` too). Current features: double-click collapse, three-line minimum height, "Searching…" state, Ctrl+Shift+F global search, streaming results, search scope and match options (case / whole word / regex), recent searches, the Search & Layout settings section and the switch hub. For macOS adaptation see [NEW-DEVICE.md](./NEW-DEVICE.md): platform-specific shortcut hints (`⌘F`), `scripts/dev-link.mjs`, `scripts/publish.sh` and the device docs.

First-time dev setup and tests:

```bash
node scripts/dev-link.mjs        # link DSH's bundled @deepseek-ai/schemastery (local link installs only)
cd test
npm install --no-audit --no-fund --registry https://registry.npmjs.org
npm test                         # runs test-toolkit.js and test-full.js in order
```

On Windows, install test dependencies with the PowerShell commands in section 1 of [PUBLISH.md](./PUBLISH.md).

After changing `client.js` (client side), rc.5's `client-hmr` polls the bundle every 0.5 seconds, so open pages hot-swap and a page refresh also picks up the new version; if the page doesn't react, restart DSH. After changing `index.js` (host-side `Config`), `cordis.patch.yml` or `package.json`, restart DSH (or disable + re-enable the plugin on the Plugins page) and verify again. `hmr.root` only covers host-side source modules, not client bundles.

Publishing (macOS) uses `scripts/publish.sh`, with the same arguments as `scripts/publish.ps1`:

```bash
scripts/publish.sh --dry-run
scripts/publish.sh
```
