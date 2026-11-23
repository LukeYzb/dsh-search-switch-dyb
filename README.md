# dsh-conversation-toolkit-dyb

> 名字后缀 `-dyb` = 大尾巴（山东话读 yǐ bā），作者所有插件统一的后缀。

**对话界面修正包**，不是一个搜索全家桶。一个插件、设置里一行开关，装完只在四处动刀，全部可单独关掉。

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

**3. 搜索当前会话** — `Ctrl+F` / 会话头部放大镜，面板落在内容区左上角，**下沿可拖高度**。

- 精确命中优先；开了「模糊匹配」时再补「字与字之间最多隔 5 个字符」的近似命中，标「近似」；
- 命中折叠内容会自动展开（派发 `beforematch`，让宿主自己展开再滚过去）；
- 高亮用 CSS Custom Highlight API，不往 React 管理的 DOM 插节点；
- **历史加载**：一条都没搜到时自动往更早的历史翻 3 页再搜；也可以点面板底部的「加载更早的消息再搜」手动翻 5 页（走宿主 `inputActions.loadOlder`，翻到没新内容就停）；
- 一个文本节点算一条结果，空格分词要求每个词都命中同一节点。

**4. 拖动调整输入框高度** — 输入框上沿把手，80–500px；拖动 / 方向键（`Shift` ×4）/ 双击或 `Esc` 复位；高度记在浏览器。

## 设置

**设置 → 通用 → dsh-conversation-toolkit-dyb**，一行四个开关 + 一个「恢复默认」，改完立即生效（不用保存、不用刷新）。

开关存在**宿主的插件配置**里（`Config` schema，四个 `.volatile()` 布尔字段），所以同一个 profile 换浏览器也是一致的；宿主配置读不到时自动退回 `localStorage`，第一次接上宿主时会把本地已有的值推上去。`localStorage` 仍作为即时渲染的缓存。

## 安装

```bash
dsh plugin --profile web add dsh-conversation-toolkit-dyb
```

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

未验证的是真实浏览器里的观感（设置行排版、按钮间距、拖拽手感）——刷新后看一眼。

## 已知脆弱点

`@` 那半段依赖 `ctx.inputTriggers` 实例上的 `live.sources`（TS `private` 字段，运行时是普通属性）。宿主改成 `#private` 后**只有 `@` 模糊**会静默失效，搜索不受影响；备用方案是改包 `ctx.remote.sessionReferenceResolver.candidates`。

## 开发

工作区已加进 profile 的 HMR 监听列表（`cordis.patch.yml` 的 `hmr.root`），改 `client.js` 刷新即可；改 `index.js`（宿主半边的 `Config`）需要让插件重载一次（插件页关再开）。

跑测试：

```powershell
cd test
npm install --no-audit --no-fund --registry https://registry.npmmirror.com --cache .\.npm-cache react@18.3.1 react-dom@18.3.1 jsdom@24
npm test
```
