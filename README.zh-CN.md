# Chaos

[English](README.md) | 简体中文 | [在线示范站点](https://delphij.github.io/chaos-theme/)

一个面向个人博客、Wiki与知识库的极简Hugo主题，注重清晰度、性能与中文排版体验。

| 日间模式 | 夜间模式 |
| --- | --- |
| ![Chaos主题日间模式首页](https://raw.githubusercontent.com/delphij/chaos-theme/main/images/screenshot.png) | ![Chaos主题夜间模式文章页（含KaTeX公式与目录）](https://raw.githubusercontent.com/delphij/chaos-theme/main/images/screenshot-dark.png) |

## 主要特性

- **轻量高性能**：零前端框架依赖；基础样式与核心脚本体积极小，KaTeX、Mermaid、全文检索与交互代码参数均按需加载
- **博客与Wiki/手册双形态**：支持时间线摘要、渐进加载分页（`loadMore = true`）、带摘要紧凑列表（`listStyle = "list"`）与纯目录索引（`listStyle = "index"`），并提供`showBacklinks`构建期反向链接、`code_vars`交互参数、本地持久化的交互任务列表、折叠`[!DETAILS]`卡片与`/llms.txt`
- **传统和色（Wairo）配色**：基于和色大辞典标准色值设计的日间/夜间/跟随系统三态主题，满足WCAG 2.1 AA对比度要求
- **中文排印增强**：`text-autospace`、`text-spacing-trim`、悬挂标点、楷体强调、着重号（`[文字]{.}`）、注音与悬停放大镜（`[汉字]{拼音}`）、米字格字帖（`{.mizige}`）、竖排古籍引文（`{.vertical}`）、对谈/剧本（`{.dialogue}`）与双语对照/中轴排版（`{.bilingual}` / `{.axis}`）
- **阅读与打印体验**：桌面侧边栏目录、窄屏底部抽屉目录与阅读进度条；打印时将脚注与外链统一汇总为编号注释并附带永久链接二维码
- **离线全文检索**：零外部依赖的分层倒排索引检索（内置`jieba`分词与繁简转换表），打开弹窗即搜
- **隐私友好分享与评论**：可选的纯链接分享栏与划词分享气泡（无第三方脚本，未启用时零JS体积）；可选[Remark42](https://remark42.com/)评论系统（支持单页`comments = false`关闭与主题样式表`/css/remark42.css`生成）
- **原生导航与多语言**：支持Speculation Rules预渲染（回退`instant.page`）、`@view-transition`页面过渡、XSLT可读Feed/Sitemap及5种语言（en-us、zh-cn、zh-tw、ja-jp、ko-kr）

## 环境要求

- **Hugo 0.158.0或更高版本**（标准版即可，无需extended）

## 安装

### 作为Hugo Module

```bash
cd your-hugo-site
hugo mod init github.com/you/your-site   # 首次初始化时执行
```

```toml
# hugo.toml
[module]
  [[module.imports]]
    path = 'github.com/delphij/chaos-theme'
```

更新至最新版本：`hugo mod get -u github.com/delphij/chaos-theme`（需本机安装Go工具链）。

### 作为Git Submodule

```bash
cd your-hugo-site
git submodule add https://github.com/delphij/chaos-theme.git themes/chaos
```

```toml
# hugo.toml
theme = 'chaos'
```

### 手动安装

1. 从[最新Release](https://github.com/delphij/chaos-theme/releases)下载`chaos-theme-<version>.tar.xz`
2. 解压至站点的`themes/`目录（会自动解压为`themes/chaos/`）：`tar -xJf chaos-theme-<version>.tar.xz -C themes`
3. 在`hugo.toml`中设置`theme = 'chaos'`

## 快速开始

`exampleSite/hugo.toml`提供了一份完整示例。由于Hugo不会从主题继承`hasCJKLanguage`、`[markup.goldmark.extensions.cjk]`与`[outputs]`，请在站点配置中显式声明：

```toml
baseURL = 'https://example.org/'
locale = 'zh-cn'
defaultContentLanguage = 'zh-cn'
title = 'My Blog'

# 中文站点必选：否则整句会被计为一个词，阅读时长严重偏低且摘要无法截断
hasCJKLanguage = true

# 在解析阶段折叠中文源码软换行（含全角标点后的换行），避免正文出现多余空格
[markup.goldmark.extensions.cjk]
  enable = true
  eastAsianLineBreaks = true
  eastAsianLineBreaksStyle = 'css3draft'
  escapedSpace = true

# 显式列出输出格式以生成feed.xsl、sitemap.xsl与atom.xml
[outputs]
  home = ['HTML', 'ATOM', 'sitemapxsl', 'RSS', 'feedxsl', 'REDIR']
  section = ['HTML']
  taxonomy = ['HTML']
  term = ['HTML']

[params]
  subtitle = "可选副标题，支持**Markdown**"

[menus]
  [[menus.main]]
    identifier = 'home'
    pageRef = '/'
    weight = 10

  [[menus.main]]
    identifier = 'tags'
    pageRef = '/tags'
    weight = 20
```

## 在线示范站点与中文指南

每次推送到`main`都会将`exampleSite/`构建发布到[在线示范站点（GitHub Pages）](https://delphij.github.io/chaos-theme/)，也可在本地通过`hugo server --source exampleSite`预览。示范站点收录了完整的中文使用指南与排版样张：

| 主题 | 在线页面 |
| :--- | :--- |
| 概览与部署 | [主题设计理念与概览](https://delphij.github.io/chaos-theme/posts/hello-chaos/) · [快速安装与部署](https://delphij.github.io/chaos-theme/posts/quick-start/) · [依赖取舍与实测体积](https://delphij.github.io/chaos-theme/posts/on-minimalism/) · [文章元数据与内容控制](https://delphij.github.io/chaos-theme/posts/front-matter-and-metadata/) |
| 中文与文学排版 | [中文混排与注音/着重号](https://delphij.github.io/chaos-theme/posts/chinese-typography/) · [竖排、界栏、抬头与夹注](https://delphij.github.io/chaos-theme/posts/vertical-typesetting/) · [米字格字帖](https://delphij.github.io/chaos-theme/posts/mizige-copybook/) · [双语对照与中轴排版](https://delphij.github.io/chaos-theme/posts/bilingual-parallel-text/) · [对谈与剧本](https://delphij.github.io/chaos-theme/posts/dialogue-and-scripts/) |
| 写作扩展组件 | [提示框、折叠卡片与选项卡](https://delphij.github.io/chaos-theme/posts/alerts-and-callouts/) · [列表与多栏布局](https://delphij.github.io/chaos-theme/posts/lists/) · [行内色卡与语录卡片](https://delphij.github.io/chaos-theme/posts/color-swatches-and-quotes/) · [代码高亮、`code_vars`与Mermaid](https://delphij.github.io/chaos-theme/posts/code-and-diagrams/) · [KaTeX数学公式](https://delphij.github.io/chaos-theme/posts/math-with-katex/) |
| 检索、交互与嵌入 | [全文检索与阅读交互](https://delphij.github.io/chaos-theme/posts/search-and-reading-experience/) · [YouTube与X静态嵌入](https://delphij.github.io/chaos-theme/posts/external-embeds/) |
| 样张页面 | [主题组件样张](https://delphij.github.io/chaos-theme/posts/specimen/) · [中西文混排细节样张](https://delphij.github.io/chaos-theme/posts/typography-specimen/) |

## 英文完整参考文档

如需查阅全部配置项、工具脚本参数与技术细节，请参阅：

- [Configuration & Customization](docs/configuration.md) — `[params]`配置项、Front Matter、内容组织、自定义样式/模板、输出格式与国际化
- [Typography & Markdown Extensions](docs/typography-and-syntax.md) — 数学公式、注音/着重号、色卡/分类记号、提示框、代码与图表、排版扩展与打印规则
- [Search, Sharing, Comments & Embeds](docs/integrations.md) — 离线全文检索架构、分享栏、Remark42（含`/css/remark42.css`与nginx CSP配置）、外部嵌入与`place`地点链接
- [Design System, Architecture & Tooling](docs/development-and-tools.md) — 和色设计系统、性能优化、无障碍、目录结构、`tools/`脚本与贡献指南

## 浏览器支持与许可

主题遵循[Baseline Widely Available](https://web.dev/baseline)基线（截至2026年底约为**Chrome/Edge 126+、Firefox 127+、Safari/iOS 17.5+**），JS语法目标为`es2024`；更新的Web特性仅作渐进增强。

采用[Apache 2.0](LICENSE)许可协议。
