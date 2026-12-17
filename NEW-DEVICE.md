# macOS 设备接入清单

> 面向新 macOS 设备（或重装系统后）接续开发。Windows 设备的日常流程见 [PUBLISH.md](./PUBLISH.md)。
> 仓库：`git@codehub.devcloud.cn-north-4.huaweicloud.com:b4473ce753cd4612a33af528532fd6c3/dsh-conversation-toolkit-dyb.git`

## 0. 本机基线

| 项 | 值 |
|---|---|
| 系统 | macOS 15.6.1，arm64（Apple Silicon） |
| Node | 24.19.0 |
| DSH | 0.2.2-rc.5 |
| 代码分支 | `0.1.0`（win / mac 兼容分支） |
| profile | `~/.dsh/profiles/web` |
| 源码目录 | `~/Desktop/dsh-plugins/dsh-conversation-toolkit-dyb` |

`main` 是发布分支（默认分支）；`0.1.0` 是 win / mac 兼容代码分支，两边都从这里拉取、开发和验证，通过后合入 `main`。`snbc_win`、`mac` 分支已删除。

## 1. 前置检查

| 检查 | 命令 | 期望 |
|---|---|---|
| DSH 可执行 | `dsh --version` | `0.2.2-rc.5`（或 `>=0.2.2-rc.1 <0.3.0`） |
| Node | `node -v` | ≥ 20（本机 24.19.0） |
| Web profile | `ls ~/.dsh/profiles/web/package.json` | 文件存在；没有就先启动一次 DSH web 再关掉 |
| git | `git --version` | 任意 2.x |

## 2. SSH 密钥（每台设备自己生成，不拷私钥）

```bash
ssh-keygen -t ed25519 -C "dsh-conversation-toolkit-dyb@mac" -f ~/.ssh/id_ed25519_codearts
cat ~/.ssh/id_ed25519_codearts.pub
```

把输出的 `ssh-ed25519 AAAA…` 加到 CodeArts：代码托管列表页 → 右上角昵称 → **个人设置 > 代码托管 > SSH 密钥管理** → 添加 SSH 密钥。

`~/.ssh/config` 追加（已有就跳过）：

```
Host codehub.devcloud.cn-north-4.huaweicloud.com
  HostName codehub.devcloud.cn-north-4.huaweicloud.com
  User git
  IdentityFile ~/.ssh/id_ed25519_codearts
  IdentitiesOnly yes
```

首次连接问 `Are you sure you want to continue connecting?` 输 `yes`。用 `ssh -T git@codehub.devcloud.cn-north-4.huaweicloud.com` 自检，看到 `Welcome to CodeArts Repo` 即可。

## 3. 克隆

```bash
mkdir -p ~/Desktop/dsh-plugins
cd ~/Desktop/dsh-plugins
# 普通安装 / 发布：main；开发 / 验证：0.1.0（win、mac 通用）
git clone --branch 0.1.0 git@codehub.devcloud.cn-north-4.huaweicloud.com:b4473ce753cd4612a33af528532fd6c3/dsh-conversation-toolkit-dyb.git
cd dsh-conversation-toolkit-dyb
```

普通安装 / 发布用 `--branch main`；开发和验证用 `--branch 0.1.0`（win、mac 兼容代码分支）。

**克隆后不要移动/改名目录**：profile 里保存的是该目录的绝对 `link:` 路径，移动后插件会加载失败。

## 4. 装进 profile

方式一（图形界面）：**设置 → 插件 → 添加插件**，选本目录。插件管理器会建 `link:` 依赖并把它加进 `dsh.profile.bundles`。

方式二（命令行，等价）：

```bash
dsh plugin --profile web add "$PWD" --registry https://registry.npmjs.org
node scripts/dev-link.mjs
```

`dev-link.mjs` 把 DSH 自带的 `@deepseek-ai/schemastery` 链到本目录的 `node_modules`：本地 `link:` 安装时 pnpm 不会安装被链接包的依赖，而宿主半边 `index.js` 需要它，测试也直接 import `index.js`。发布到 npm 的安装方式会正常装依赖，不需要这一步。

确认宿主组合出插件：

```bash
dsh --profile web --dump-config | grep -i -A5 conversation-toolkit
```

看到 `conversation-toolkit-dyb` 一行即可。`package.json` 里的 `engines.dsh` 与本地版本不匹配时，宿主会拒绝启用。

## 5. 跑测试

```bash
cd test
env -u npm_config_allow_scripts npm install --no-audit --no-fund --registry https://registry.npmjs.org
node test-toolkit.js   # 81 项
node test-full.js     # 216 项
```

两套都应以 `ALL CHECKS PASSED` 结束。

> 在 DSH 的 agent shell 里，环境变量 `npm_config_allow_scripts=pnpm` 会让项目级 `npm install` 报 `EALLOWSCRIPTS`。上面的 `env -u …` 是绕法；在自己的终端里直接 `npm install` 没这个问题。仓库里测试依赖装在 `test/node_modules`，已加入 `.gitignore`。

## 6. 重启与真机验证

浏览器里的 client bundle 由 rc.5 的 client-hmr 每 0.5 秒轮询并热替换，改 `client.js` 通常不用重启；宿主半边 `index.js`、清单或配置改动后重启 DSH（或在插件页关再开）最稳。装好后核对：

- [ ] **设置 → 插件** 里能看到 `dsh-conversation-toolkit-dyb`，开关为启用，图标是放大镜；
- [ ] **设置 → 搜索和布局 / Search & Layout** 出现独立分区，四个开关 + 「恢复默认」，拨动立即生效、刷新后仍保留；
- [ ] 分区右上角 **「+」** 弹出输入框（灰字“输入关键词或干脆描述一下”），下方「已有插件开关」可折叠、可模糊搜索；添加 `dsh-connect` 的「在左侧栏显示渠道中心入口」后出现在「已添加的开关」里，切换它能让「渠道中心」入口出现/消失；本地搜不到时能触发 AI 兜底并给出候选或说明；
- [ ] 会话头部出现放大镜；点开或按 `⌘F`（Windows `Ctrl+F`）搜索当前会话，面板可拖下沿改高度；
- [ ] 输入框上沿出现把手，拖动改高度（最小三行、最大 500px），双击输入框折叠/展开，`Esc` 复位；
- [ ] 搜索面板双击折叠到最小高度、再双击还原，把手双击同样切换；
- [ ] 审批 / 提问 / 计划确认卡片的按钮组在左侧；
- [ ] `@` 会话候选里，乱序或跳字查询能命中，并在描述前标「近似 ·」。

只装好、测试全绿不等于真机观感通过；设置行排版、按钮间距、拖拽手感以真机为准。

## 7. 日常节奏

```bash
git pull --rebase
# …改代码…
cd test && node test-toolkit.js && node test-full.js && cd ..
git add -A
git commit -m "…"
git push
```

- 功能改动落在 `0.1.0`（win / mac 兼容分支），两边各自拉取验证，通过后合入 `main` 发布；文档改动直接落 `main`，再同步到 `0.1.0`；
- 改完 `package.json` 版本要同步 `README.md` / `PUBLISH.md` 里的版本描述（当前 `0.1.0`）；
- 发布用 `scripts/publish.sh`（macOS/Linux）或 `scripts/publish.ps1`（Windows），先跑 `--dry-run`。

## 8. 不要做

- ❌ 从旧设备拷 `~/.dsh/profiles`、`~/.dsh/sessions` —— 路径和 session id 不通用；
- ❌ 拷私钥文件 —— 每台设备自己生成、各自登记公钥；
- ❌ 把 profile 的 `package.json` / `cordis.patch.yml` 提交进仓库 —— 里面是本机 `link:` 绝对路径和本机配置；
- ❌ 提交 `node_modules/`、`test/node_modules/`、`.npm-cache*`、`*.tgz`；
- ❌ 同时用 npm 安装和 `link:` 安装同一插件（同 profile 只留一个来源）；
- ❌ 改完 JS 只按 F5 就断言新代码生效 —— `client.js` 等 client-hmr 热替换（约 0.5 秒），宿主 `index.js` 要重启或重开插件；以真机观感为准。

## 9. 本机特有的坑

- **客户端代码热更新**：rc.5 的 client-hmr 每 0.5 秒轮询 `client.js`，已打开的页面会自动换新 bundle；页面没反应时再重启。宿主半边 `index.js` 不在轮询范围，改完重启 DSH（或插件页关再开）最稳。
- **npm 环境变量**：DSH agent shell 里的 `npm_config_allow_scripts=pnpm` 会阻断项目级安装，见第 5 节。
- **registry**：本机默认 registry 是 `https://registry.npmjs.org/`；如果换到内网机器且默认源不可达，每条 npm 命令都显式带 `--registry`。
- **路径空格**：仓库路径含空格时，`dsh plugin add "$PWD"`、`git clone` 的路径都要加引号；链接目标是绝对路径，别用 `~`。
- **插件管理器与 CLI 不要混装**：两者都是 `link:` 到同一目录时无碍，但不要一份 npm 版、一份 link 版同时启用。
