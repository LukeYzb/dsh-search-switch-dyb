# 发布手册 · dsh-conversation-toolkit-dyb

面向：把这个包发到 npm，并让 DSH 生态的目录站/索引能搜到。

我一共核查了四件事（2026-11-20 本机）：

| 项 | 结果 |
|---|---|
| npm 名字 `dsh-conversation-toolkit-dyb` | **可用**（registry.npmjs.org 返回 404） |
| registry.npmjs.org 连通 | 通（约 1.4s） |
| 本机 npm 登录态 | **未登录**（`npm whoami` → ENEEDAUTH） |
| 本机默认 registry | `http://maven.xtjc.net/repository/npm-all/`（内网，连不上）→ **每条命令都要显式 `--registry`** |

## 0. 先换掉两个占位符

| 位置 | 现在 | 改成 |
|---|---|---|
| `package.json` 的 `homepage` / `repository` / `bugs` | `https://github.com/<OWNER>/dsh-conversation-toolkit-dyb…` | 你的 GitHub 账号 |
| `LICENSE` | `Copyright (c) 2026 yuzhibin` | 你的署名 |

`scripts/publish.ps1` 会检查 `<OWNER>` 还在就直接中止。

## 1. 发布前自检（不用登录，随时可跑）

```powershell
cd plugins\dsh-conversation-toolkit-dyb
npm pack --dry-run
```

预期：`index.js`、`client.js`、`cordis.patch.yml`、`icon.svg`、`locale/zh.json`、`locale/en.json`、`README.md`、`LICENSE`、`package.json` 共 9 个文件，二十来 KB，没有 `node_modules`、没有 `.devtest`。

> 依赖说明：宿主半边 `index.js` 用 `@deepseek-ai/schemastery` 声明四个开关的 `Config` schema，已写进 `dependencies`。本地是 `link:` 安装，pnpm 不会给它装依赖，所以开发时用插件目录里的 `node_modules/@deepseek-ai/schemastery` 目录联接指向 DSH 自带的那份；`npm pack` 会忽略 `node_modules`，发布后由 npm 正常安装。

再确认 DSH 侧能认这个包（干净 profile 装一次本地目录）：

```powershell
dsh plugin --profile pubcheck add F:\AI-deepseek\插件开发 - 搜索和布局调整\plugins\dsh-conversation-toolkit-dyb --registry https://registry.npmjs.org
dsh --profile pubcheck --dump-config | Select-String conversation-toolkit
```

看到 `conversation-toolkit` 这一行就说明 bundle patch、entry id、模块路径都能被宿主组合出来。

## 2. 发到 npm

```powershell
npm login --registry https://registry.npmjs.org
npm whoami --registry https://registry.npmjs.org
npm publish --registry https://registry.npmjs.org
```

或者直接跑脚本（带上第 0 步的检查、pack 自检、whoami、publish、发后回读版本）：

```powershell
powershell -ExecutionPolicy Bypass -File plugins\dsh-conversation-toolkit-dyb\scripts\publish.ps1
```

注意事项：

- 本机 `.npmrc` 指向内网死源，**不传 `--registry` 会打到 `maven.xtjc.net` 然后超时**；
- 账号开了 2FA 会要一次一次性密码；CI 里发要 `--otp=`;
- 非 scoped 包默认就是 public，`--access public` 可以不加；
- 发布不可撤销（24 小时内可 `npm unpublish` 一次，之后只能发新版本）。

## 3. GitHub 仓库（收录的前提）

```powershell
cd plugins\dsh-conversation-toolkit-dyb
git init
git add .
git commit -m "dsh-conversation-toolkit-dyb 0.1.0"
git branch -M main
git remote add origin https://github.com/<OWNER>/dsh-conversation-toolkit-dyb.git
git push -u origin main
```

然后在仓库设置里加 topic：**`dsh-plugin`**（生态雷达靠它扫）。

再把第 0 步的 `repository` / `homepage` / `bugs` 填成真实地址，补一次提交、发 0.1.1（或先在本地改好再发 0.1.0）。

## 4. 怎么被搜到

DSH 没有官方商店，「发现」有两条路：

1. **目录/索引站**：`awesome-dsh-plugin` 的 `index.json`（也是插件页「发现 → 索引源」可以加的那个源，`https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json`）由 GitHub topic `dsh-plugin` 自动扫描生成；dshfind / dshbase / dsh-plugins.tech 这些目录站也是抓 topic 和 npm。
2. **人工收录 PR**：给 awesome-dsh-plugin 提 PR，硬性要求是——公开仓库、仓库创建满 1 天、带 `dsh-plugin` topic、包里有 `dsh.bundle.patch`、README 描述和代码一致。我们这几项都满足（只差仓库和时间）。
3. **npm 搜索**：`keywords` 里已经放了 `dsh-plugin`、`dsh`、`deepseek-harness`，搜「dsh conversation」能命中。

不建议做的：刷星、重复发同功能包。目录站有自动化审计，重复提交会掉可信度。

## 5. 发布后验证（在别人机器上等价于）

```powershell
dsh plugin --profile web add dsh-conversation-toolkit-dyb --registry https://registry.npmjs.org
```

装完刷新页面：会话头部出现放大镜、设置 → 通用多一行「dsh-conversation-toolkit-dyb」四个开关。

回滚：插件页把 bundle 取消勾选即可；彻底删掉用 `dsh plugin --profile web remove dsh-conversation-toolkit-dyb`。

## 6. 版本与兼容

- 现在是 `0.1.0`。加功能 → `0.2.0`；只修 bug → `0.1.1`。
- `engines.dsh` 写的是 `>=0.2.2-rc.1 <0.3.0`：DSH 0.3 会有破坏性变更，到时候先在本机对着 0.3 跑一遍 `.devtest/test-toolkit.js` 和真机，再放宽/收紧这个范围。
- 依赖的三个宿主侧东西都是「稳定面」：`data-*` 属性、CSS 变量、三个 slot（`conversation.session.header.utilities` / `conversation.input.overlay` / `settings.general.item`）。宿主改 slot 名会直接让功能消失，但不会崩，属于可预期降级。

## 7. 为什么不发另外三个包

| 包 | 结论 |
|---|---|
| `dsh-conversation-find` | **npm 名字已被占用**（0.3.4，另一个作者的同名搜索插件）；功能已并入 toolkit |
| `dsh-decision-actions-left` | 名字空着，但功能只是 toolkit 里的三条 CSS，单独发没有价值 |
| `dsh-composer-resize` | 名字空着，但生态里已有两个同类（GitHub 上的 ayachinene285 等）；功能已并入 toolkit |

要单独发也可以，先解决 `dsh-conversation-find` 的重名问题（改名或加 scope），否则会顶掉别人的包名。
