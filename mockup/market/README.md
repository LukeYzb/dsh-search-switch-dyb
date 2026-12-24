# 市场介绍图（6 张）

三套场景 × 中英，每张 3200×1800（1600×900 画布 2× 渲染），均为示意图 / mock 数据，不含真实会话内容。

## 文件

- `10-overview.zh.png` / `10-overview.en.png`：四个功能总览（确认按钮靠左、`@` 会话模糊、整段对话搜索、输入框高度）
- `11-search.zh.png` / `11-search.en.png`：当前会话（范围「会话全部」、整段事件窗口、来源角色筛选、按轮分组）与全部会话（范围「会话目录」、键盘导航）双面板；来源角色栏仅在当前会话且范围不是「会话目录」时显示（`⌘F` / `⇧⌘F`）
- `12-settings.zh.png` / `12-settings.en.png`：「搜索和布局」设置分区 + 操控开关中心

## 生成源

`market.html` 是唯一生成源（当前标 `0.2.1`），`?view=overview|search|settings&lang=zh|en`。

Windows（Edge/Chrome 均可）：

```powershell
$edge = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
$base = ([System.Uri](Resolve-Path "mockup\market\market.html")).AbsoluteUri
foreach ($view in "overview","search","settings") {
  $num = @{overview="10-overview";search="11-search";settings="12-settings"}[$view]
  foreach ($lang in "zh","en") {
    & $edge --headless=new --disable-gpu --hide-scrollbars --no-first-run `
      --user-data-dir="$PWD\.tmp-edge-profile" `
      --force-device-scale-factor=2 --window-size=1600,900 `
      --screenshot="$PWD\assets\screenshots\$num.$lang.png" "$base?view=$view&lang=$lang"
  }
}
```

macOS：

```bash
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
for view in overview search settings; do
  case "$view" in
    overview) num=10-overview ;;
    search) num=11-search ;;
    settings) num=12-settings ;;
  esac
  for lang in zh en; do
    "$CHROME" --headless=new --disable-gpu --hide-scrollbars \
      --force-device-scale-factor=2 --window-size=1600,900 \
      --screenshot="assets/screenshots/${num}.${lang}.png" \
      "file://$PWD/mockup/market/market.html?view=${view}&lang=${lang}"
  done
done
```
