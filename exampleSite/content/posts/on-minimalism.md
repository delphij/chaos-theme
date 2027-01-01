---
title: "少即是多：静态博客的依赖取舍"
date: 2025-10-23
description: "说明Chaos主题在前端依赖与资源体积上的工程取舍，并附各项特性的实测传输尺寸。"
categories: ["理念"]
tags: ["Chaos", "Web", "性能", "设计理念"]
---

以文字为主的博客，真正需要客户端脚本的交互并不多：外观模式切换、移动端导航折叠、
代码与标题链接复制以及目录滚动定位。其余版面与样式，交给现代HTML和CSS标准就足够了。

<!--more-->

## 避免引入冗余依赖

Chaos在依赖上的原则很明确：**凡是标准HTML和CSS能解决的事，不额外引入运行时脚本；凡是构建期能做完的工作，不拖到浏览器里算。**

因此，深浅外观、响应式排版和折叠面板都由原生标准承担；数学公式在构建期直接编译为HTML与[MathML](https://developer.mozilla.org/en-US/docs/Web/MathML)，图片交由Hugo生成多尺寸[WebP](https://zh.wikipedia.org/wiki/WebP)，页面预渲染与跳转过渡依托浏览器原生的[Speculation Rules](https://developer.mozilla.org/en-US/docs/Web/API/Speculation_Rules_API)和[View Transitions](https://developer.mozilla.org/en-US/docs/Web/API/View_Transitions_API)。至于像Mermaid这类体积较大的运行时，只在实际用到它的单页按需加载，不让普通文章跟着背负额外开销。

## 资源尺寸对照

现代Web服务器与浏览器大多支持压缩率更高的[Brotli](https://zh.wikipedia.org/wiki/Brotli)，同时兼容更早的[Gzip](https://zh.wikipedia.org/wiki/Gzip)。以下数据测自`v1.9.0`，随版本演进会略有浮动，可供评估页面开销时参考：

| 资源与特性 | 加载形式 | 原始尺寸 | Gzip压缩 | Brotli压缩 | 说明 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 主题核心样式(CSS) | 基础资源 | 约144 KB | 约29 KB | 约25 KB | 基础配色、中文排版、衬线模式、竖排/米字格/对话/双语中轴/标签页、脚注与Ruby放大镜弹窗、分享栏、批量折叠、深浅色与打印样式 |
| 等宽字体子集(WOFF2) | 基础资源 | 约16 KB | - | - | [Noto Sans Mono](https://fonts.google.com/noto/specimen/Noto+Sans+Mono)拉丁子集，用于代码、日期、阅读统计数字与打印网址（本身已压缩，随样式表预加载） |
| 核心脚本(main.js) | 基础资源 | 约76 KB | 约25 KB | 约22 KB | 深浅色切换、移动端菜单、代码行悬停与复制、图片灯箱（含全景浏览与等高缩略图胶片条）、脚注与Ruby放大镜弹窗、标签页、批量折叠、竖排分页、动态侧边栏、移动端底部目录面板、目录高亮与打印优化（开启可选分享栏时约81 KB / 27 KB / 24 KB） |
| 按需分页加载(load-more.js) | 可选按需 | 约6 KB | 约3 KB | 约2 KB | 开启`loadMore = true`后仅在含下一页的分页列表页按需载入，提供底部弹性拉拽加载与滚动同步URL |
| 交互代码参数(code-vars.js) | 按需加载 | 约10 KB | 约4 KB | 约4 KB | 仅在声明`code_vars`时单页载入，提供交互参数面板与变量联动 |
| 全文检索模块(search.js) | 可选加载 | 约9 KB | 约4 KB | 约4 KB | 离线索引检索驱动，不含按需获取的索引数据文件 |
| KaTeX样式与字体 | 按需加载 | 样式约24 KB | 样式约3 KB | 样式约3 KB | 显示公式时按需下载对应字体切片（每切片约4~27 KB） |
| Mermaid运行时(JS) | 按需加载 | 约2600 KB | 约915 KB | 约724 KB | 仅在正文包含Mermaid图表时单页按需载入 |
| 自托管中文字体(WOFF2) | 可选按需 | 仅载入切片 | - | - | 开启`[params.webfonts]`后，仅在含竖排、衬线或楷体元素的页面按需载入对应汉字切片（WOFF2已内置Brotli压缩） |

> [!NOTE] 关于字体的说明
> - **正文与标题**：默认优先使用系统无衬线字体，不依赖外部网络字体；若启用可选的衬线模式（`bodyFont = "serif"`），则按需预加载内置的[STIX Two Text](https://github.com/stipub/stixfonts)拉丁衬线可变子集（约37 KB）与[IBM Plex Mono](https://github.com/IBM/plex)等宽子集（约17 KB，替代`Noto Sans Mono`），中文部分配合自托管[思源宋体](https://github.com/adobe-fonts/source-han-serif)（`font-display: fallback`）或系统宋体。
> - **等宽字体**：默认无衬线模式下内置精简后的[Noto Sans Mono](https://fonts.google.com/noto/specimen/Noto+Sans+Mono)拉丁字母与数字子集（约16 KB），让代码、日期、阅读统计数字与打印网址保持等宽；因每页都有日期，它随样式表一同预加载，中文注释则回退至系统字体。[WOFF2](https://en.wikipedia.org/wiki/Web_Open_Font_Format)内部已采用Brotli压缩，实际网络传输量基本等同于文件大小。
> - **数学公式**：KaTeX样式表约24 KB；公式中的特殊符号（如积分号、希腊字母）由浏览器按需下载对应的WOFF2字体切片，单片约4 KB至27 KB，一般含公式的页面只需下载两三个切片。
> - **自托管中文字体（可选）**：启用`[params.webfonts]`后，思源宋体（Regular/SemiBold）仅在含竖排容器或启用衬线模式的页面加载，[开元楷体](https://github.com/daizhige-org/kaiyuan-kai)仅在含楷体强调、米字格或竖排旁批的页面加载，且浏览器只会下载该页实际用到的汉字子集切片。
