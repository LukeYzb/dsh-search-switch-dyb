# dsh-search-switch-dyb

中文 | [English](#english)

> 名字后缀 `-dyb` = 大尾巴（山东话读 yǐ bā），作者所有插件统一的后缀。

**为更合适做出调试。** 以开关控制搜索和布局的界面，包含其他插件已有的开关：一个插件、四处界面修正，每项都能单独关。除当前 / 全部会话搜索外，还能在输入框里 `Ctrl/Cmd+点击` 引用文本直接搜索；另有 `@` 候选模糊匹配、可拖动输入框高度和确认按钮靠左。设置里一行开关，右上角「+」还能把别的插件已有的开关挂进来。

## 截图

![功能总览](https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/screenshots/10-overview.zh.png)

| 搜索：整段对话 / 全部会话（来源角色、按轮分组、大小写 / 整词 / 正则、键盘导航） | 设置分区 + 操控开关中心 |
|---|---|
| ![搜索](https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/screenshots/11-search.zh.png) | ![设置](https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/screenshots/12-settings.zh.png) |

## 功能

**1. 确认按钮靠左** — 把审批、提问、计划确认卡片的操作按钮从右下角移到左下角。右下角是系统消息弹窗（如 Windows 右下角通知）常出现的位置，两者几乎同时出现时容易点错；按钮挪到左边就避开了。

**2. `@` 会话候选的模糊匹配** — 宿主的 `@` 候选里，会话候选只做逐字段 `includes`，乱序、多词、差一点都搜不到；插件补一层子序列模糊匹配，并在行前标「近似 ·」。文件候选不动。

**3. 搜索** — `Ctrl+F`（`⌘F`）搜当前会话，`Ctrl+Shift+F`（`⇧⌘F`）搜全部会话；会话头部有放大镜入口。面板已开时再按同一个快捷键收起，按另一个快捷键保留查询与范围直接切换模式。

- 范围：会话目录 / 会话内容 / 会话全部；选项：`Aa` 区分大小写、`W` 整词（中文不受影响）、`.*` 正则；自动记录最近 8 条搜索。
- 当前会话：优先搜已加载的整段事件窗口（正文、推理、工具调用与参数、工具结果、注入上下文），按轮分组，可按来源角色筛选；事件窗口不可用时退回扫已加载的 DOM。结果按轮次排序，同轮内精确命中在前、模糊匹配（设置开关）的近似命中在后。折叠内容自动展开；折叠的推理正文在命中结果点击后会先展开对应推理标题行，等正文挂载后再定位。0 结果自动往更早历史翻 3 页。粗体、行内代码、列表等被拆成多个文本节点的富文本命中，也会定位到正确行并逐词高亮。
- 引用快速搜索：Windows / Linux 上 `Ctrl+点击`、macOS 上 `⌘+点击` 输入框里的引用文本，会把引用文本替换进搜索框并搜索当前会话；会临时切回会话内容、全部角色，并关闭正则 / 整词匹配。
- 全局：走宿主 `ctx.sessions.search` 索引，需要 profile 里 `session-query-sqlite` 的 `openAt: first-search`；未开启时提示并退回按会话标题 / 路径匹配。宿主索引是字面量查询，大小写 / 整词 / 正则只作用于会话目录和当前会话。结果支持 `↑` / `↓` 选中、`Enter` 打开，计数显示 `n/m`。
- 高亮用 CSS Custom Highlight API，不插 React DOM；防抖 / 翻页 / 全局请求期间结果末尾显示「搜索中…」；面板下沿可拖，双击横条折叠 / 还原，`Esc` 复位。

**4. 拖动调整输入框高度** — 输入框上沿把手，最小三行、最大 500px；拖动 / 方向键 / `Esc` 复位；双击横条折叠到三行、再双击还原；高度记在浏览器。

## 设置

**设置 → 搜索和布局**：四个开关 + 恢复默认，立即生效。开关存在宿主插件配置（`Config` 里四个 `.volatile()` 布尔字段），换浏览器一致，读不到时退回 `localStorage`。右上角「+」可把别的插件 Config 里已有的 boolean 开关挂到这里，候选可折叠、模糊搜索，读写直接走来源插件。

## 分支

| 分支 | 用途 | 版本 |
|---|---|---|
| `main` | 发布分支，默认分支 | 0.2.2 |
| `0.2.3` | win / mac 兼容开发分支 | 0.2.3 |
| `0.2.2` | 上一版开发分支（已发布） | 0.2.2 |

在 `0.2.3` 开发 / Windows、macOS 验证 → 通过后合入 `main`。`0.2.2` 保留为上一版开发分支（已发布），更早的开发分支历史提交保留在 `main` 中。macOS 新设备与源码安装见 [NEW-DEVICE.md](./NEW-DEVICE.md)。

## 安装

```bash
dsh plugin --profile web add dsh-search-switch-dyb --registry https://registry.npmjs.org
```

要求 `dsh >= 0.2.2-rc.1 < 0.3.0` 与 Web GUI；无构建、不联网、不调模型。本机源码安装（`link:`）见 [NEW-DEVICE.md](./NEW-DEVICE.md)。

## 验证

`test/` 的 jsdom + React 18 测试 **81 + 277 项**全绿（0.2.3 开发分支）；0.2.2 发布前通过 81 + 256 项测试与 `npm pack --dry-run` 自检；0.2.1 发布前通过 81 + 242 项测试与 `npm pack --dry-run` 自检；macOS 手动验收通过（0.2.0：2026-12-17，DSH Desktop 0.15.0 / 核心 0.2.3-alpha.3；0.2.1：2026-12-24 复验通过；0.2.2：2026-12-25 复验通过）；npm tarball 安装 / 卸载在干净 profile 验证通过（0.2.0）；Windows 侧由 Windows 设备验收（0.2.2：2026-12-25 复验通过，含 Ctrl+点击引用）；0.2.3：2026-12-26 修复搜索结果锚点后在 DSH Desktop 0.15.1 / 核心 0.2.3-alpha.4 上 live 验证通过；2026-12-28 跨文本节点锚点与折叠推理展开修复通过 81 + 277 项自动化测试，并在 DSH Desktop 0.15.1 / 核心 0.2.3-alpha.4 上 live 复验通过。

## 已知脆弱点

`@` 模糊依赖 `ctx.inputTriggers` 上运行时可见的 `live.sources`（TS `private` 字段）；宿主改成 `#private` 时只有它静默失效，搜索不受影响。备用方案是改包 `ctx.remote.sessionReferenceResolver.candidates`。

富文本锚点依赖宿主 `[data-chat-flow-key]` / `data-chat-turn` 行结构，并按常见块级标签拼接文本；纯 Markdown 语法命中（如 `**`）或尚未渲染的历史行仍可能没有可定位锚点。

折叠推理展开依赖宿主 `data-variant="think"`、`data-disclosure-row` 以及 `data-chat-node-key` 中的 `turn:step`；宿主改动推理折叠结构时，需要同步更新选择器和测试。

## 开发

```bash
node scripts/dev-link.mjs        # 本地 link 安装或跑测试时解析 @deepseek-ai/schemastery
cd test && npm install --no-audit --no-fund --registry https://registry.npmjs.org
npm test                         # test-toolkit.js + test-full.js
```

Windows 上装测试依赖见 [PUBLISH.md](./PUBLISH.md) 第 1 节。改 `client.js` 后 client-hmr 会热替换，刷新页面也行；改 `index.js` / `cordis.patch.yml` / `package.json` 后重启 DSH 或重开插件。发布用 `scripts/publish.sh`（参数同 `scripts/publish.ps1`）。

## English

[中文](#dsh-search-switch-dyb) | English

> The `-dyb` suffix = "big tail" (yǐ bā in the Shandong dialect); shared by all of the author's plugins.

**Switched to fit better.** A switch-controlled search and layout UI for DeepSeek Harness, including switches from other plugins: one plugin, four UI tweaks, each switchable off. Besides searching this chat or every chat, you can `Ctrl/Cmd+click` a quoted passage in the composer to search it; fuzzy `@` candidates, a draggable composer height and left-aligned decision buttons are also included. One row of switches in Settings, and the "+" in the top-right can pin switches that already exist in other plugins.

### Screenshots

![Overview](https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/screenshots/10-overview.en.png)

| Search: whole chat / all chats (source roles, turn groups, case / whole word / regex, keyboard nav) | Settings section + switch hub |
|---|---|
| ![Search](https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/screenshots/11-search.en.png) | ![Settings](https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/screenshots/12-settings.en.png) |

### Features

**1. Decision buttons on the left** — moves the approval, question and plan-review buttons from the bottom-right to the bottom-left. The bottom-right is where system message popups (e.g. Windows notifications) often appear; when the two show up at almost the same moment it is easy to mis-click, and moving the buttons left gets out of their way.

**2. Fuzzy matching for session candidates in `@`** — in the host's `@` candidates, session candidates only do per-field `includes`, so out-of-order, multi-word or near-miss queries find nothing; the plugin adds subsequence fuzzy matching and tags hits "Near ·" in front of the row. File candidates are untouched.

**3. Search** — `Ctrl+F` (`⌘F`) searches this chat, `Ctrl+Shift+F` (`⇧⌘F`) searches all chats; there is also a magnifier in the session header. Pressing the same shortcut again closes the open panel; pressing the other one keeps the query and scope and switches the mode in place.

- Scope: Chat titles / Chat content / All; options: `Aa` case sensitive, `W` whole word (Chinese is unaffected), `.*` regex; the last 8 searches are recorded automatically.
- This chat: prefers the loaded event window for the whole conversation (text, reasoning, tool calls and arguments, tool results, injected context), grouped by turn and filterable by source role; falls back to scanning the loaded DOM when no event window is available. Results are ordered by turn, with exact hits before fuzzy near hits (a setting, gaps of at most 5 characters) inside each turn. Collapsed content is auto-expanded; a hit inside collapsed reasoning clicks the matching reasoning header first, waits for the body to mount, then anchors. Three older pages are paged automatically when there are no hits. Hits inside rich text split across multiple nodes (bold, inline code, list items) are anchored to the row and highlighted token by token.
- Quote quick search: `Ctrl+click` on Windows/Linux or `⌘+click` on macOS a quoted passage in the composer to replace the search query with that passage and search this chat; it temporarily switches to chat content, all source roles, and turns regex / whole-word matching off.
- All chats: uses the host's `ctx.sessions.search` index; the profile needs `session-query-sqlite` with `openAt: first-search`, otherwise the panel says so and falls back to title / path matching. The host index is a literal query, so case / whole word / regex apply only to chat titles and this chat. Results support `↑` / `↓` selection and `Enter` to open, with an `n/m` counter.
- Highlights use the CSS Custom Highlight API (no DOM nodes inserted into React's tree); an animated "Searching…" row sits at the end of the results during debounce / paging / the global request; drag the panel's bottom edge, double-click the bar to collapse / restore, `Esc` resets.

**4. Drag to resize the composer** — handle on the composer's top edge, minimum three lines, maximum 500px; drag / arrow keys / `Esc` to reset; double-click the bar to collapse to three lines, double-click again to restore; the height is remembered in the browser.

### Settings

**Settings → Search & Layout**: four switches + Reset to defaults, taking effect immediately. The switches live in the host's plugin config (four `.volatile()` boolean fields in `Config`), so they are consistent across browsers, falling back to `localStorage` when the host config is unreadable. The "+" in the top-right pins boolean switches that already exist in other plugins' Config here; candidates are collapsible and fuzzy-searchable, and reads/writes go straight to the source plugin.

### Branches

| Branch | Purpose | Version |
|---|---|---|
| `main` | Release branch, default | 0.2.2 |
| `0.2.3` | Windows / macOS compatible development branch | 0.2.3 |
| `0.2.2` | Previous development branch (released) | 0.2.2 |

Develop on `0.2.3` / verify on Windows and macOS → merge into `main` once verified. `0.2.2` remains as the previous development branch (released); older branches' history remains in `main`. For a new macOS device and source installs, see [NEW-DEVICE.md](./NEW-DEVICE.md).

### Install

```bash
dsh plugin --profile web add dsh-search-switch-dyb --registry https://registry.npmjs.org
```

Requires `dsh >= 0.2.2-rc.1 < 0.3.0` and the Web GUI; no build step, no network, no model calls. For local source installs (`link:`) see [NEW-DEVICE.md](./NEW-DEVICE.md).

### Verification

The `test/` suite (jsdom + React 18) passes **81 + 277 checks** (0.2.3 development branch); 0.2.2 passed 81 + 256 checks and the `npm pack --dry-run` self-check before release; 0.2.1 passed 81 + 242 checks; manual verification on macOS passed (0.2.0: 2026-12-17, DSH Desktop 0.15.0 / core 0.2.3-alpha.3; 0.2.1: re-verified 2026-12-24; 0.2.2: re-verified 2026-12-25); npm tarball install / uninstall was verified in a clean profile (0.2.0); the Windows side is verified on a Windows device (0.2.2: re-verified 2026-12-25, including Ctrl+click quote search); 0.2.3: live-verified on 2026-12-26 against DSH Desktop 0.15.1 / core 0.2.3-alpha.4 after the search-anchor fix; the 2026-12-28 cross-node anchor and collapsed-reasoning expansion fixes passed 81 + 277 automated checks and were live re-verified on DSH Desktop 0.15.1 / core 0.2.3-alpha.4.

### Known fragile points

The `@` fuzzy matching depends on `live.sources` being visible on `ctx.inputTriggers` at runtime (a TS `private` field); if the host switches to `#private`, only that feature silently stops working, search is unaffected. The fallback is to patch `ctx.remote.sessionReferenceResolver.candidates`.

Rich-text anchoring relies on the host's `[data-chat-flow-key]` / `data-chat-turn` row structure and joins text by common block-level tags; pure Markdown-syntax hits (such as `**`) or history rows that are not rendered yet may still have no locatable anchor.

Expanding collapsed reasoning relies on the host's `data-variant="think"`, `data-disclosure-row`, and the `turn:step` suffix in `data-chat-node-key`; if the host changes the reasoning disclosure structure, these selectors and their tests need updating.

### Development

```bash
node scripts/dev-link.mjs        # resolves @deepseek-ai/schemastery for local link installs / tests
cd test && npm install --no-audit --no-fund --registry https://registry.npmjs.org
npm test                         # test-toolkit.js + test-full.js
```

On Windows, install test dependencies with the commands in section 1 of [PUBLISH.md](./PUBLISH.md). After changing `client.js`, client-hmr hot-swaps it and a page refresh works too; after changing `index.js` / `cordis.patch.yml` / `package.json`, restart DSH or re-enable the plugin. Publishing uses `scripts/publish.sh` (same arguments as `scripts/publish.ps1`).
