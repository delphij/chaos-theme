---
title: "双语对照：两栏平行文本排版"
date: 2026-11-16
description: "介绍Chaos主题如何使用Markdown定义列表与{.bilingual}（及.even、.wide-ref、.axis修饰类）排印双语对照文章，并兼顾单栏选区复制与窄屏体验。"
categories: ["指南"]
tags: ["Markdown", "中文排版", "双语"]
series: "Chaos 主题指南"
---

翻译笔记、外文演讲摘录与诗词英译常见「两栏并排对照」的版式需求。Chaos延续`{.dialogue}`的设计思路，直接复用标准Markdown定义列表与`{.bilingual}`块属性实现左右对照：宽屏下按语言密度自动分配栏宽并逐段顶部对齐，手机端退化为「先中后外」堆叠，RSS/Atom订阅也能保持天然的可读结构。

<!--more-->

## 语法与设计 {#syntax}

在启用`[markup.goldmark.parser.attribute] block = true`的前提下，将主读语言（通常为简体中文）置于`<dt>`行，将外文对照置于`: <dd>`行，列表末尾附加`{.bilingual}`即可：

- **主左次右（默认`{.bilingual}`）**：中文信息密度高于英文，同等语意下英文篇幅往往是中文的1.3至1.6倍，因此采用`fit-content(44%) minmax(0, 1fr)`：长段散文按约`44% : 56%`分配栏宽，并将右栏外文微缩为`0.9em`、墨色设为`--muted`，使左右两段高度大致持平；遇到短句诗词时左栏则自动收缩到内容宽度，右栏紧随`column-gap`排出，不留大片空白。
- **单栏连贯选区（`bilingual-select.js`）**：按DOM顺序直接拖选会把左右两栏交错选中。处于双栏网格状态时，鼠标从哪一栏起拖就只选那一栏（跨`<!--more-->`分段也可连续选中）；若要同时选中双语，从区块外起拖、按住`Alt`/`Option`或按`Ctrl`/`Cmd+A`即可。

> [!IMPORTANT]
> **左栏自然段必须写成单行**。在Markdown定义列表语法中，
> 「`: `」之前的每一次换行都会被Goldmark解析为一个全新的`<dt>`块级元素，
> 而非段内软换行。若按普通散文习惯在标点处手工折行，
> 同一自然段会被拆成多个独立的`<dt>`节点，在桌面双栏、
> 手机窄屏与RSS/Atom阅读器中都会在手工折行位置生硬断行，无法随栏宽自然重排。
>
> 因此，**左栏（`<dt>`）的每一自然段必须保持为完整的一行**
> （写作时直接开启编辑器的视图软折行；
> 若需像本文这样在代码块中引用展示长单行源码，可在代码围栏后附加`{.wrap}`）。
> 右栏（`: <dd>`）本身是块级容器，
> 可以正常分多行书写并将续行缩进2个空格；
> 不过在启用`eastAsianLineBreaksStyle = 'css3draft'`的站点上，
> 西文手动折行点请落在单词之后，不要把英文逗号`,`或分号`;`留在行尾，
> 否则解析器会将其视作标点断行而省去词间空格。

## 散文对照示例（默认`{.bilingual}`） {#prose}

以下摘录《独立宣言》（1776年）开篇段落，演示默认`44% : 56%`与右栏微缩排版下的多段对齐效果。
Markdown源码如下：

```markdown {.wrap}
在人类历史事件的进程中，当一个民族有必要解除其与另一个民族之间的政治纽带，并在世界列国之中取得自然法则与自然之神所赋予她的独立而平等的地位时，出于对人类舆论的恰当尊重，她应当把促使其独立的缘由昭告天下。
: When in the Course of human events, it becomes necessary for one people to
  dissolve the political bands which have connected them with another, and to
  assume among the powers of the earth, the separate and equal station to which
  the Laws of Nature and of Nature's God entitle them, a decent respect to the
  opinions of mankind requires that they should declare the causes which impel
  them to the separation.

我们认为下面这些真理是不言而喻的：人人生而平等，造物者赋予他们若干不可剥夺的权利，其中包括生命权、自由权和追求幸福的权利。为了保障这些权利，人类才在他们之间建立政府，而政府之正当权力，是经被治理者的同意而产生的。当任何形式的政府对这些目标具破坏作用时，人民便有权力改变或废除它，以建立一个新的政府；其赖以奠基的原则，其组织权力的方式，务使人民认为唯有这样才最可能获得他们的安全与幸福。
: We hold these truths to be self-evident, that all men are created equal, that
  they are endowed by their Creator with certain unalienable Rights, that among
  these are Life, Liberty and the pursuit of Happiness. — That to secure these
  rights, Governments are instituted among Men, deriving their just powers from
  the consent of the governed, — That whenever any Form of Government becomes
  destructive of these ends, it is the Right of the People to alter or to
  abolish it, and to institute new Government, laying its foundation on such
  principles and organizing its powers in such form, as to them shall seem most
  likely to effect their Safety and Happiness.
{.bilingual}
```

实际排印效果：

在人类历史事件的进程中，当一个民族有必要解除其与另一个民族之间的政治纽带，并在世界列国之中取得自然法则与自然之神所赋予她的独立而平等的地位时，出于对人类舆论的恰当尊重，她应当把促使其独立的缘由昭告天下。
: When in the Course of human events, it becomes necessary for one people to
  dissolve the political bands which have connected them with another, and to
  assume among the powers of the earth, the separate and equal station to which
  the Laws of Nature and of Nature's God entitle them, a decent respect to the
  opinions of mankind requires that they should declare the causes which impel
  them to the separation.

我们认为下面这些真理是不言而喻的：人人生而平等，造物者赋予他们若干不可剥夺的权利，其中包括生命权、自由权和追求幸福的权利。为了保障这些权利，人类才在他们之间建立政府，而政府之正当权力，是经被治理者的同意而产生的。当任何形式的政府对这些目标具破坏作用时，人民便有权力改变或废除它，以建立一个新的政府；其赖以奠基的原则，其组织权力的方式，务使人民认为唯有这样才最可能获得他们的安全与幸福。
: We hold these truths to be self-evident, that all men are created equal, that
  they are endowed by their Creator with certain unalienable Rights, that among
  these are Life, Liberty and the pursuit of Happiness. — That to secure these
  rights, Governments are instituted among Men, deriving their just powers from
  the consent of the governed, — That whenever any Form of Government becomes
  destructive of these ends, it is the Right of the People to alter or to
  abolish it, and to institute new Government, laying its foundation on such
  principles and organizing its powers in such form, as to them shall seem most
  likely to effect their Safety and Happiness.
{.bilingual}

## 等宽诗歌示例（`{.bilingual .even}`） {#even}

对于诗歌、歌词或短句格言，附加`.even`可将左栏上限放宽至`50%`（长段`50% : 50%`等宽，
短诗仍贴合左栏内容宽度），并使右栏使用与正文相同的字号与墨色。
将四言子句拆分为独立的`<dt>`与`: <dd>`条目，即可让每一句中文与对应的英文译行逐行平齐
（下例引用《诗经·关雎》与James Legge英译本；若需在同一行内保留停顿空格，可再附加[`.keep-space`](../chinese-typography/#keep-space)）：

```markdown
关关雎鸠
: Guan-guan go the ospreys,

在河之洲
: On the islet in the river.

窈窕淑女
: The modest, retiring, virtuous, young lady:

君子好逑
: For our prince a good mate she.
{.bilingual .even}
```

实际排印效果：

关关雎鸠
: Guan-guan go the ospreys,

在河之洲
: On the islet in the river.

窈窕淑女
: The modest, retiring, virtuous, young lady:

君子好逑
: For our prince a good mate she.
{.bilingual .even}

## 简注配长文示例（`{.bilingual .wide-ref}`） {#wide-ref}

若左栏只是精炼的条款提要或译注，而右栏需要展示较长的原始条文或文献，
可附加`.wide-ref`将左栏上限收窄至`38%`（长段约`38% : 62%`）。
下例以《世界人权宣言》（1948年）第1、2条的英文原文配中文条款提要；
当左栏或右栏以阿拉伯数字加英文句点起头时，需写作`1\. `转义句点，
以免被Goldmark拆分为有序列表。Markdown源码如下：

```markdown {.wrap}
1\. **自由与平等原则**：人人生而自由，在尊严与权利上一律平等，并应本着手足精神相待。
: 1\. All human beings are born free and equal in dignity and rights. They are
  endowed with reason and conscience and should act towards one another in a
  spirit of brotherhood.

2\. **不歧视原则**：人人皆享有本宣言所载一切权利与自由，不因种族、性别、语言、宗教、政见、出身或所属国家与领土的主权地位而受任何区分。
: 2\. Everyone is entitled to all the rights and freedoms set forth in this
  Declaration, without distinction of any kind, such as
  race, colour, sex, language, religion, political or other
  opinion, national or social origin, property, birth or other
  status. Furthermore, no distinction shall be made on the basis of the
  political, jurisdictional or international status of the country or
  territory to which a person belongs, whether it be
  independent, trust, non-self-governing or under any other
  limitation of sovereignty.
{.bilingual .wide-ref}
```

实际排印效果：

1\. **自由与平等原则**：人人生而自由，在尊严与权利上一律平等，并应本着手足精神相待。
: 1\. All human beings are born free and equal in dignity and rights. They are
  endowed with reason and conscience and should act towards one another in a
  spirit of brotherhood.

2\. **不歧视原则**：人人皆享有本宣言所载一切权利与自由，不因种族、性别、语言、宗教、政见、出身或所属国家与领土的主权地位而受任何区分。
: 2\. Everyone is entitled to all the rights and freedoms set forth in this
  Declaration, without distinction of any kind, such as
  race, colour, sex, language, religion, political or other
  opinion, national or social origin, property, birth or other
  status. Furthermore, no distinction shall be made on the basis of the
  political, jurisdictional or international status of the country or
  territory to which a person belongs, whether it be
  independent, trust, non-self-governing or under any other
  limitation of sovereignty.
{.bilingual .wide-ref}

## 中轴对照示例（`{.bilingual .axis}`） {#axis}

对于短词条、术语表或中英短句对照，附加`.axis`会在两栏之间形成一条不画出来的隐形中轴：
左栏`<dt>`靠右贴紧中轴、右栏`<dd>`靠左贴紧中轴并首行基线对齐，
栏宽沿用与普通双语对照一致的固定比例阶梯（默认`44%`、`.even`严格居中`50%`、`.wide-ref`偏左`38%`），
可保证同页多个分组共享同一条中轴；在窄屏（`<= 768px`）下则自动退化为左对齐的上下堆叠定义列表。Markdown源码如下：

```markdown
KISS
: 保持简单直接（Keep It Simple, Stupid），避免为假想需求引入多余抽象

DRY
: 不要重复自己（Don't Repeat Yourself），同一份事实或样式规则只保留单一来源

Occam's razor
: 如无必要，勿增实体

Bikeshedding
: 琐碎法则：在微不足道的细节上耗费不成比例的讨论时间
{.bilingual .axis .wide-ref}
```

实际排印效果：

KISS
: 保持简单直接（Keep It Simple, Stupid），避免为假想需求引入多余抽象

DRY
: 不要重复自己（Don't Repeat Yourself），同一份事实或样式规则只保留单一来源

Occam's razor
: 如无必要，勿增实体

Bikeshedding
: 琐碎法则：在微不足道的细节上耗费不成比例的讨论时间
{.bilingual .axis .wide-ref}

## 诗节与副歌（`{.bilingual .even .verse}` / `{.chorus}`） {#verse}

排印多段歌词或分节诗时，可在`.even`基础上附加`.verse`收紧节内行距（并在打印时避免单节跨页拆散），与相邻诗节之间的`2rem`段距形成清晰节奏；重复出现的副歌再附加`.chorus`，自动左缩进并退居次级墨色（`--muted`）。下例以苏格兰民谣《友谊地久天长》（*Auld Lang Syne*，1788年，已进入公有领域）首节与副歌演示：

```markdown {.wrap}
怎能忘却旧日良朋，
: Should auld acquaintance be forgot,

从此不再记挂心头？
: And never brought to mind?

怎能忘却旧日良朋，
: Should auld acquaintance be forgot,

以及那逝去的往昔时光？
: And auld lang syne?
{.bilingual .even .verse}

为了逝去的往昔时光，我亲爱的朋友，
: For auld lang syne, my dear,

为了那逝去的往昔时光，
: For auld lang syne,

且再共饮一杯善意之酒，
: We'll tak a cup o' kindness yet,

敬那逝去的往昔时光。
: For auld lang syne.
{.bilingual .even .verse .chorus}
```

实际排印效果：

怎能忘却旧日良朋，
: Should auld acquaintance be forgot,

从此不再记挂心头？
: And never brought to mind?

怎能忘却旧日良朋，
: Should auld acquaintance be forgot,

以及那逝去的往昔时光？
: And auld lang syne?
{.bilingual .even .verse}

为了逝去的往昔时光，我亲爱的朋友，
: For auld lang syne, my dear,

为了那逝去的往昔时光，
: For auld lang syne,

且再共饮一杯善意之酒，
: We'll tak a cup o' kindness yet,

敬那逝去的往昔时光。
: For auld lang syne.
{.bilingual .even .verse .chorus}

## 对照栏语言与打印连字符（`data-ref-lang`） {#ref-lang}

构建期模板会为`dl.bilingual`中的纯ASCII英文`<dd>`自动补上`lang="en"`，使浏览器在打印窄栏时可启用`hyphens: auto`自动断词而不拉出锯齿边缘。若对照原文为带重音符号的欧陆语种或其他非拉丁文字（如法语、德语、孟加拉语、日语），可在块属性中显式声明`data-ref-lang="XX"`（写`data-ref-lang="none"`则跳过标注），将对应`lang`属性透传至每个`<dd>`。下例以拉封丹寓言《乌鸦与狐狸》（1668年，公有领域）开篇四行演示`data-ref-lang="fr"`：

```markdown {.wrap}
乌鸦先生栖息在树梢，
: Maître Corbeau, sur un arbre perché,

口中衔着一块奶酪。
: Tenait en son bec un fromage.

狐狸先生闻到香气，
: Maître Renard, par l'odeur alléché,

便开口向它搭起话来：
: Lui tint à peu près ce langage :
{.bilingual .even .verse data-ref-lang="fr"}
```

实际排印效果：

乌鸦先生栖息在树梢，
: Maître Corbeau, sur un arbre perché,

口中衔着一块奶酪。
: Tenait en son bec un fromage.

狐狸先生闻到香气，
: Maître Renard, par l'odeur alléché,

便开口向它搭起话来：
: Lui tint à peu près ce langage :
{.bilingual .even .verse data-ref-lang="fr"}
