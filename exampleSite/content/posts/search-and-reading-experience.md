---
title: "全文检索与阅读交互"
date: 2026-09-21
description: "介绍Chaos主题的离线全文检索、社交分享与划词分享、打印排版与文末二维码、页面即时预渲染与无障碍辅助设计。"
categories: ["指南"]
tags: ["打印", "性能", "搜索", "无障碍"]
series: "Chaos 主题指南"
---

静态博客以文字阅读为主，但随文章积累，离线全文检索、纸质打印排版以及页面平滑导航等辅助支持亦不可或缺。
Chaos在不引入额外前端框架的前提下，提供了若干实用的交互功能。

<!--more-->

> [!TIP]
> 站内离线全文检索需要在执行`hugo`之前运行`python3 themes/chaos/tools/build_search_index.py`生成索引文件（依赖Python 3与`jieba`，可选`opencc`用于繁简索引；未生成索引时搜索入口会提示索引加载失败）。完整构建步骤见[快速安装与部署](../quick-start/#build-script)。

## 站内全文检索

Chaos内置了轻量级的客户端离线全文检索，无需依赖任何第三方外部搜索服务，原生支持中文分词、繁简互通（输入简体或繁体均可命中）、拉丁词单步拼写容错，并完整保留代码片段与`<ruby>`注音词条。

### 快捷键

- `/`：开启搜索界面并聚焦输入框。
- `↑` / `↓`：在检索结果之间切换选中项。
- `Enter`：打开当前选中的文章。
- `Esc`：关闭搜索界面。

### 两层索引设计

为兼顾搜索界面的即时响应与深层正文检索能力，索引采用两层零冗余设计：

1. **第一层（`search-index.json`）**：包含标题、分类、标签与链接等核心元数据及标题/标签倒排索引，体积精简，开启搜索界面时即时就绪。
2. **第二层（`search-index-body.json`）**：仅包含第一层未出现过的正文与代码片段词项，由前端在后台空闲时异步加载并静默合并。

### 索引生成与配置

在部署站点前，运行主题内置的Python脚本生成索引文件：

```bash
python3 themes/chaos/tools/build_search_index.py
```

执行时，脚本会调用`hugo list published`读取实际发布的页面列表，并根据站点配置与主题的数据接口版本自动确定输出路径（默认发布在`/_data/`下的版本化目录中），同时生成核心索引与正文索引；模板也会自动解析同一路径，无需在站点配置中手写索引URL。若站点存在`data/stopwords.txt`，其中的自定义停用词会自动并入默认列表。

默认情况下（`fingerprint = false`），搜索索引与桌面端侧边栏数据（`sidebar.json`，由Hugo自动生成、仅在宽度`>= 1360px`时按需加载）均以固定文件名发布在`/_data/`下，从而避免修改单篇文章时因索引哈希变化导致全站HTML重传；当数据结构发生不兼容变更时，主题会自动升级版本路径绕过旧缓存。建议在Web服务器中为`/_data/`统一配置缓存策略（例如nginx）：

```nginx
location ^~ /_data/ {
    add_header X-Robots-Tag "noindex, nofollow" always;
    add_header Cache-Control "public, max-age=3600, stale-while-revalidate=86400" always;
}
```

若希望由Hugo为搜索索引文件名附加内容哈希以配合永久不可变缓存，可在`[params.search]`中显式设置`fingerprint = true`。

#### 单文件索引选项（`--single-file`）

若不希望拆分为两份文件，可在生成时附加`--single-file`参数：

```bash
python3 themes/chaos/tools/build_search_index.py --single-file
```

此时脚本会将标题、标签、分类以及正文与代码的全部倒排词条合并打包进单个核心索引文件中，且不生成`-body.json`文件。页面的`search.js`脚本完全向下兼容此模式：当检测到不存在第二层索引时，会自动跳过异步请求，直接基于单文件执行全量检索。

**两种模式的工程权衡**：
- **两层索引（默认推荐）**：
  - **优势**：初始加载极快。开启搜索弹窗时仅需下载核心元数据（通常仅占总索引体积的10%～15%），即可立即响应键入；正文索引在后台空闲时静默合并，避免长文较多的站点初次开启时产生网络等待。
  - **代价**：需发起两次独立的静态资源请求，构建过程需同时管理两份索引文件。
- **单文件索引（`--single-file`）**：
  - **优势**：部署结构简单清晰，单次HTTP请求即可获取完整索引，便于静态文件归档或在限制并发请求数的环境下分发。
  - **代价**：随文章数量增加，单次请求的JSON体积相对较大，网络较慢或初次开启搜索时可能产生短暂停顿。

在`hugo.toml`中开启搜索支持与快捷键监听：

```toml
[params.search]
  enable = true
```

> [!NOTE]
> 启用搜索后，页面会按需引入独立的`search.js`，并在首次打开搜索面板时才请求索引数据（各项脚本与资源的具体体积对照见[少即是多：静态博客的依赖取舍](../on-minimalism/)）。

## 社交分享与划词分享 {#social-share}

Chaos提供可选的文末分享栏与划词引用分享工具条（默认关闭）。
所有社交平台目标均为指向各平台分享页面的纯链接，不加载任何第三方脚本或追踪代码；
未启用分享时，`modules/share.js`会在构建期通过`js.Build`从`main.js`中彻底剔除（`0 B`）。

在`hugo.toml`中按需配置：

```toml
[params.share]
  enable = true
  # 可选：指定平台与显示顺序（默认包含全部11个支持目标）
  networks = ["facebook", "x", "threads", "reddit", "linkedin", "bluesky", "telegram", "weibo", "email", "copy", "native"]
  # 可选：在不打乱顺序的前提下排除指定目标（忽略大小写）
  exclude = []
  # 可选：设为false时，若配置了平台链接则仅在触控主设备上显示native
  desktopNative = true
  # 可选：开启划词引用分享浮层
  selection = true
```

若某篇页面或栏目不需要分享栏与划词工具条，可在Front Matter中设`share: false`，
或通过Hugo的`[[cascade]]`批量关闭。

### 支持的分享目标

| 标识符 | 类型 | 划词分享 | 说明 |
| :--- | :--- | :--- | :--- |
| `facebook` | 链接 | 否 | 目标接口仅接受URL并读取Open Graph元信息 |
| `x` | 链接 | 是 | 引用文字截断至180个字符 |
| `threads` | 链接 | 是 | 纯链接分享页 |
| `reddit` | 链接 | 是 | 以引用文字或文章标题作为发帖标题 |
| `linkedin` | 链接 | 否 | 目标接口仅接受URL并读取Open Graph元信息 |
| `bluesky` | 链接 | 是 | 将引用与链接拼入发布文本 |
| `telegram` | 链接 | 是 | 纯链接分享页 |
| `weibo` | 链接 | 是 | 中文界面显示本地化名称「微博」 |
| `email` | `mailto:`链接 | 是 | 空格编码为`%20`以兼容邮件客户端 |
| `copy` | 按钮 | 是 | 复制永久链接（或引用加链接）并给出状态反馈 |
| `native` | 按钮 | 是 | 在支持的浏览器中调用`navigator.share`系统分享 |

### 跨设备适配与键盘操作

- **触控主设备适配**：在满足`(hover: none) and (pointer: coarse)`且支持`navigator.share`的设备上，主题会自动将平台链接替换为`native`按钮（若同时启用`copy`则一并保留）；若浏览器不支持`navigator.share`或禁用JavaScript，则自动回退显示完整列表。
- **桌面端`native`策略**：`desktopNative`默认值为`true`（支持`navigator.share`的桌面浏览器也会显示`native`按钮）；若希望桌面端只展示平台链接，可将其设为`false`。未配置任何平台链接时，`native`会在所有支持`navigator.share`的浏览器上显示。
- **单Tab工具条**：文末分享栏与划词工具条均使用`role="toolbar"`与`focusgroup="toolbar wrap"`（并为不支持原生`focusgroup`的浏览器提供漫游`tabIndex`回退）。按`Tab`进入后可用`←` / `→` / `Home` / `End`在按钮间移动，再按一次`Tab`即可跳过整组控件。

可直接在本页选中一段文字体验划词分享工具条，并在文末查看完整的分享栏。

## 打印与导出PDF

纸质打印或导出PDF时，Chaos会自动隐藏导航栏与交互控件，并对长文引用与代码块做专门的版式重排（屏幕阅读完全不受影响）：

- **统一悬挂注释与可点击网址**：正文中的跨页链接（含外部链接与指向站内其他页面的内部链接；页内`#`锚点保持原样）与Markdown脚注按出现顺序合编为同一组「注释」，于正文之后、标签之前列出，编号悬挂于版心左侧。网址以等宽字体排印并省去默认端口的`https://`前缀与裸域名末尾斜杠，同时在导出的PDF中保留完整的可点击双向跳转。
- **代码块折行与悬挂行号**：带行号代码块在纸面上自动折行并将行号悬挂于左侧栏外；深色模式下的代码与Mermaid图表自动切换为浅色高对比度配色。
- **文末永久链接二维码**：文章末尾附带构建期生成的永久链接二维码（以base64 PNG data URI内联在打印样式变量中，屏幕加载零额外请求且首次打印立即可见）与站点名称，便于纸质读者扫码回到线上原文或参与讨论。

可在本页直接按下`Cmd + P`（或`Ctrl + P`）在浏览器打印预览中查验效果。例如正文中的这些链接：

- 查阅[Hugo官方网站](https://gohugo.io/)或站内的[少即是多：静态博客的依赖取舍](../on-minimalism/)。
- 查阅[MDN Web文档](https://developer.mozilla.org/)。
- 查看[W3C Speculation Rules规范](https://wicg.github.io/nav-speculation/speculation-rules.html)。

## 页面跳转与预渲染

主题利用现代浏览器原生的[Speculation Rules API](https://developer.mozilla.org/en-US/docs/Web/API/Speculation_Rules_API)，在指针悬停或轻触站内链接时预渲染目标页面，配合[CSS View Transitions](https://developer.mozilla.org/en-US/docs/Web/API/View_Transitions_API)实现平滑过渡，无需引入外部路由框架。

## 无障碍辅助

- **跳过导航与键盘可达**：支持首项焦点直达正文（[Skip to content](https://www.w3.org/WAI/WCAG21/Techniques/general/G1)），分享工具条采用单`Tab`停靠点与方向键导航，章节标题聚焦自动浮现复制锚点，代码块仅在横向溢出需要滚动时才纳入`Tab`焦点序列。
- **语义控件与状态播报**：搜索弹窗遵循ARIA 1.2 `combobox`/`listbox`规范并实时播报检索状态与结果数；切换外观模式或复制内容时均通过[`aria-live`](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/ARIA_Live_Regions)区域向辅助设备反馈。
- **色彩对比与高对比模式**：前景色与各级底色严格满足[WCAG 2.1 AA](https://www.w3.org/TR/WCAG21/)对比度要求，并在系统强制颜色模式（`forced-colors`）下自动补齐组件边界。

