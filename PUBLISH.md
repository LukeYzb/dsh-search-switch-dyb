# 发布手册 · dsh-search-switch-dyb

面向：把这个包发到 npm，并让 DSH 生态的目录站/索引能搜到。

> 本手册默认 Windows / PowerShell。macOS 设备的接入、测试与发布等价命令见 [NEW-DEVICE.md](./NEW-DEVICE.md)，脚本用 `scripts/publish.sh`。

**当前发布状态（2026-12-31 更新）**：**`dsh-search-switch-dyb@0.2.5` 已发布到 npm**（`registry.npmjs.org`，`latest`；npm 上 `0.2.4` 及更早版本保留）；公开 GitHub 仓库 `https://github.com/LukeYzb/dsh-search-switch-dyb`；`main` 与 `0.2.5` 同一提交；`0.2.4`、`0.2.3`、`0.2.2`、`0.2.1` 保留为历史分支；0.2.5 发布前通过 87 + 274 项测试与 `npm pack --dry-run`；macOS 验证通过（审批卡按钮靠左修复）；DSH 0.4 真机验证仍待补。0.2.5 修复审批卡按钮靠左（覆盖 `.actions` 的 margin-left/order，「记住选择」变体也生效）。

**历史发布状态（2026-12-31）**：**`dsh-search-switch-dyb@0.2.4` 已发布到 npm**（`registry.npmjs.org`，`latest`；npm 上 `0.2.3` 及更早版本保留）；公开 GitHub 仓库 `https://github.com/LukeYzb/dsh-search-switch-dyb`；`main` 与 `0.2.4` 同一提交；`0.2.3`、`0.2.2`、`0.2.1` 保留为历史分支；`0.2.5` 为当前开发分支（自动化测试 87 + 274 通过）；0.2.4 发布前通过 85 + 272 项测试与 `npm pack --dry-run`；DSH 0.4 真机验证仍待补。0.2.4 接入 DSH 0.4 的 `sessions.searchStream`（0.3 保留旧 `sessions.search`），移除 `@` 候选模糊包装，搜索范围改为「会话目录 / 会话内容」两个独立开关，并调淡搜索范围按钮底色。

**历史发布状态（2026-12-30）**：**`dsh-search-switch-dyb@0.2.3` 已发布到 npm**（`registry.npmjs.org`，`latest`；npm 上 `0.2.2`、`0.2.1`、`0.2.0`、`0.1.0` 版本保留）；公开 GitHub 仓库 `https://github.com/LukeYzb/dsh-search-switch-dyb`（`dsh-plugin` topic 已加）；`main` 与 `0.2.3` 同一提交；`0.2.4` 为当前开发分支，`0.2.2`、`0.2.1` 保留为历史分支；0.2.3 发布前通过 81 + 277 项测试与 `npm pack --dry-run`；手动验收通过（0.2.3：Windows 2026-12-28，DSH Desktop 0.15.1 / 核心 0.2.3-alpha.4；0.2.2：Windows 2026-12-25 含 Ctrl+点击引用、macOS 2026-12-25；0.2.1：macOS 2026-12-24；0.2.0：macOS 2026-12-17，DSH Desktop 0.15.0 / 核心 0.2.3-alpha.3）。0.2.2 新增输入框引用快速搜索（Ctrl/Cmd+点击引用文本，替换搜索框内容并搜索当前会话）；0.2.1 新增整段对话搜索（事件窗口：正文 / 推理 / 工具调用与参数 / 工具结果 / 注入上下文）、来源角色筛选、按轮分组、`Ctrl+F` / `Ctrl+Shift+F` 开关、全局结果键盘导航，并修复轮次编号、第 21 条起结果锚点、分组顺序与 DOM 回退工具调用筛选。0.2.0 的搜索范围 / 大小写 / 整词 / 正则 / 最近搜索与干净 profile 的 tarball 安装、`--dump-config`、宿主模块 import / 卸载验证记录保留。**收录与文案**：`awesome-dsh-plugin` 收录 PR #24227 已于 2026-12-18 合并（条目上线）；2026-12-22 宣传语/描述更新 PR #25390 已合并；2026-12-25 市场条目描述更新（加入引用快速搜索）PR #26484 已合并；README / GitHub About / package.json / locale 同步；截图未改动（沿用 0.2.1 的 6 张）。DSH Market 条目已收录，0.2.3 版本通过 npm 自动映射，无需重复提条目 PR。0.2.3 已发布（基于 0.2.2），修复 DSH 0.2.3-alpha.4 的会话流 DOM 锚点（`assistant-step` / `tool-call` / `context` 与 `data-disclosure-row`），新增 7 项测试至 81 + 263，macOS live 验证通过；2026-12-28 跨文本节点锚点修复再增 8 项至 81 + 271（自动化通过，界面已于 2026-12-28 在 DSH Desktop 0.15.1 / 核心 0.2.3-alpha.4 上复验通过），折叠推理展开修复再增 6 项至 81 + 277（自动化通过，界面已于 2026-12-28 在 DSH Desktop 0.15.1 / 核心 0.2.3-alpha.4 上复验通过）。0.2.4 开发分支已创建（基于 0.2.3）：全局内容搜索接入 DSH 0.4 的 `sessions.searchStream`，DSH 0.3 保留旧的 `sessions.search`；移除 `@` 候选模糊包装；自动化测试 85 + 272 通过；DSH 0.4 真机待验证。

我一共核查了四件事（2026-11-20，Windows 本机）：

| 项 | 结果 |
|---|---|
| npm 名字 `dsh-search-switch-dyb` | **可用**（registry.npmjs.org 返回 404） |
| registry.npmjs.org 连通 | 通（约 1.4s） |
| 本机 npm 登录态 | **未登录**（`npm whoami` → ENEEDAUTH） |
| 本机默认 registry | `http://maven.xtjc.net/repository/npm-all/`（内网，连不上）→ **每条命令都要显式 `--registry`** |

## 0. 代码仓库（已完成）

仓库已建好：`https://github.com/LukeYzb/dsh-search-switch-dyb`（公开 GitHub 仓库；默认分支 `main` 是发布分支，当前发布 0.2.5；`0.2.5` 与 `main` 同一发布内容；`0.2.4` 是上一版开发分支（已发布）；`0.2.3` 是更早的开发分支（已发布）；`0.2.2` 保留为更早的开发分支；更早的开发分支历史提交保留在 `main` 中）。`package.json` 的 `homepage` / `repository` / `bugs` 已指向它，`LICENSE` 署名是 `yuzhibin`。旧 CodeHub 仓库（`dsh-conversation-toolkit-dyb`）只作内部备份。

发布包一律从 `main` 分支打包；设备分支功能成熟后合入 `main`，合入即视为可发布。

之后改动照常走：

```powershell
git add -A
git commit -m "…"
git push
```

> Windows 本机推送注意：Git 自带的 `sh/ssh` 在 DSH 沙箱里会因命名管道被拦而失败；在你自己终端里直接 `git push` 没这个问题。若在沙箱化的会话里推，把输出重定向到文件（`git push *> push.log`）可以避开管道卡住。macOS 本机在 DSH 会话里 `git push` 正常，已实测。

## 1. 发布前自检（不用登录，随时可跑）

```powershell
cd plugins\dsh-search-switch-dyb
git switch main
git pull --rebase
npm pack --dry-run
```

macOS / Linux：

```bash
cd ~/Desktop/dsh-plugins/dsh-search-switch-dyb
git switch main
git pull --rebase
npm pack --dry-run
```

预期：`index.js`、`client.js`、`cordis.patch.yml`、`icon.svg`、`locale/zh.json`、`locale/en.json`、`README.md`、`LICENSE`、`package.json` 共 9 个文件，约 51 KB，没有 `node_modules`、没有 `.devtest`。

> 依赖说明：宿主半边 `index.js` 用 `@deepseek-ai/schemastery` 声明四个开关的 `Config` schema，已写进 `dependencies`。本地是 `link:` 安装，pnpm 不会给它装依赖，所以开发时用插件目录里的 `node_modules/@deepseek-ai/schemastery` 目录联接指向 DSH 自带的那份（macOS 上 `node scripts/dev-link.mjs` 自动完成）；`npm pack` 会忽略 `node_modules`，发布后由 npm 正常安装。

再确认 DSH 侧能认这个包（干净 profile 装一次本地目录）：

```powershell
dsh plugin --profile pubcheck add F:\AI-deepseek\插件开发 - 搜索和布局调整\plugins\dsh-search-switch-dyb --registry https://registry.npmjs.org
dsh --profile pubcheck --dump-config | Select-String search-switch
```

macOS / Linux：

```bash
dsh plugin --profile pubcheck add "$PWD" --registry https://registry.npmjs.org
dsh --profile pubcheck --dump-config | grep search-switch
```

看到 `search-switch` 这一行就说明 bundle patch、entry id、模块路径都能被宿主组合出来。

## 2. 发到 npm

```powershell
npm login --registry https://registry.npmjs.org
npm whoami --registry https://registry.npmjs.org
npm publish --registry https://registry.npmjs.org
```

或者直接跑脚本（带上第 0 步的检查、pack 自检、whoami、publish、发后回读版本）：

```powershell
powershell -ExecutionPolicy Bypass -File plugins\dsh-search-switch-dyb\scripts\publish.ps1
```

macOS / Linux：

```bash
scripts/publish.sh --dry-run
scripts/publish.sh
```

注意事项：

- Windows 本机 `.npmrc` 指向内网死源，**不传 `--registry` 会打到 `maven.xtjc.net` 然后超时**；macOS 本机默认已是 `https://registry.npmjs.org/`，见 [NEW-DEVICE.md](./NEW-DEVICE.md)；
- 账号开了 2FA 会要一次一次性密码；CI 里发要 `--otp=`;
- 非 scoped 包默认就是 public，`--access public` 可以不加；
- 发布不可撤销（24 小时内可 `npm unpublish` 一次，之后只能发新版本）。
- 新版本刚发出时 registry 可能先只显示 `0.0.0-stage` 占位（`latest` 暂时指向它），约 1–2 分钟后才挂上真实版本；这期间再 `npm publish` 会返回 409，不要重复发。回查：`npm view dsh-search-switch-dyb versions dist-tags --registry https://registry.npmjs.org`；
- 发布 24 小时内 `dsh plugin add` 必须写明确版本（如 `dsh-search-switch-dyb@0.2.4`），否则 pnpm 会跳过太新的版本。

## 3. 代码仓库（GitHub）

GitHub 公开仓库：`https://github.com/LukeYzb/dsh-search-switch-dyb`。

`main` 是默认分支兼发布分支；当前 `main` 与 `0.2.5` 为同一发布内容（见第 0 节）。**收录前提**：仓库公开、创建满 1 天、带 `dsh-plugin` topic、有 `dsh.bundle`（已满足；topic 在 GitHub 仓库 Settings → Topics 里加）。

```powershell
git remote add github https://github.com/LukeYzb/dsh-search-switch-dyb.git
git push github main
git push github 0.2.4
```

`main` 供目录站 / npm 生态查看代码；开发分支 `0.2.4` 可选镜像。`dsh-plugin` topic 必须加（生态雷达靠它扫）。

## 4. 怎么被搜到

DSH 没有官方商店，「发现」有两条路：

1. **目录/索引站**：`awesome-dsh-plugin` 的目录数据（插件页「发现 → 索引源」可加的源）由 GitHub topic `dsh-plugin` 扫描；dshfind / dshbase / dsh-plugins.tech 这些目录站也是抓 topic 和 npm。
2. **人工收录 PR（当前流程）**：给 `awesome-dsh-plugin/awesome-dsh-plugin` 提一个 PR，只新增一个文件 `data/plugins/LukeYzb__dsh-search-switch-dyb.yml`：
   ```yaml
   url: https://github.com/LukeYzb/dsh-search-switch-dyb
   name: LukeYzb/dsh-search-switch-dyb
   category: ui
   description:
     en: 'Switched to fit better: a switch-controlled search and layout UI for DeepSeek Harness, including switches from other plugins — find in this chat or every chat (title/content, case, whole-word, regex, recent searches), Ctrl/Cmd+click a quoted passage to search it, a draggable composer height, and left-aligned decision buttons.'
     zh: '为更合适做出调试：以开关控制搜索和布局的界面，包含其他插件已有的开关——当前会话 / 全部会话搜索（标题、内容或两者，区分大小写、整词、正则、最近搜索）、输入框引用文本快速搜索（Ctrl/Cmd+点击）、可拖动输入框高度、确认按钮靠左。'
   icon: https://raw.githubusercontent.com/LukeYzb/dsh-search-switch-dyb/main/assets/icon-256.png
   ```
   CI 自动检查：文件名必须由 `url` 推出（`owner__repo.yml`）、`url` 必须是 github.com、`category` 合法、`description.en` 必填单行、仓库声明 `dsh.bundle`、**仓库创建满 1 天**。不要手改 README，不要写 `npm:` 字段（npm 映射自动采集）。一个 PR 最多 3 条。可选 `icon:`（GitHub 托管的 PNG/JPG/WebP，**不收 SVG**）。

   PR 用仓库自带的 `.github/pull_request_template.md` 勾选清单；「仓库满 1 天」这一项在未满时会红叉，但 gate 结论会自动重跑（不需要推空提交）——按我们的创建时间（2026-12-17 15:52 北京时间），最早 2026-12-18 15:52 自动转绿。截图不走 PR：仓库根目录的 `screenshots.json` 列出 1–8 张图（本仓库已加 6 张），市场卡片自动读取。
3. **npm 搜索**：`keywords` 里已有 `dsh-plugin`、`dsh`、`deepseek-harness`。

不建议做的：刷星、重复发同功能包。目录站有自动化审计，重复提交会掉可信度。

## 5. 发布后验证（在别人机器上等价于）

```powershell
dsh plugin --profile web add dsh-search-switch-dyb --registry https://registry.npmjs.org
```

macOS / Linux 同一条命令（shell 里直接跑即可）。

装完刷新页面：会话头部出现放大镜、设置里多一个独立分区「搜索和布局 / Search & Layout」（四个开关 + 恢复默认 + 右上角「+」可挂别的插件已有的开关）。

回滚：插件页把 bundle 取消勾选即可；彻底删掉用 `dsh plugin --profile web remove dsh-search-switch-dyb`。

## 6. 版本与兼容

- 版本策略：npm 最新已发 **`0.2.5`**（`0.2.4`、`0.2.3`、`0.2.2`、`0.2.1`、`0.2.0`、`0.1.0` 保留）；`main` 与 `0.2.5` 为当前发布内容；之后只修 bug → 补丁号，加功能 → 次版本号。
- `engines.dsh` 写的是 `>=0.3.0-rc.2 <0.5.0-0`，同时支持 DSH 0.3 和 0.4：0.3 走 `ctx.sessions.search`，0.4 走 `sessions.searchStream`；0.4 还须补实机验证。DSH 0.2.x 留在 `0.2.3`。
- 依赖的宿主侧稳定面：`data-*` 属性、CSS 变量、四个 slot（`conversation.session.header.utilities` / `conversation.input.overlay` / `settings.section` / `settings.section.icon`）；全局搜索在 0.3 用 `ctx.sessions.search`、在 0.4 用 `sessions.searchStream`；操控开关中心用 `configForms` 服务（读写其他插件的 Config）。宿主改这些名字会直接让对应功能消失，但不会崩，属于可预期降级。

## 7. 为什么不发另外三个包

| 包 | 结论 |
|---|---|
| `dsh-conversation-find` | **npm 名字已被占用**（0.3.4，另一个作者的同名搜索插件）；功能已并入 toolkit |
| `dsh-decision-actions-left` | 名字空着，但功能只是 toolkit 里的三条 CSS，单独发没有价值 |
| `dsh-composer-resize` | 名字空着，但生态里已有两个同类（GitHub 上的 ayachinene285 等）；功能已并入 toolkit |

要单独发也可以，先解决 `dsh-conversation-find` 的重名问题（改名或加 scope），否则会顶掉别人的包名。
