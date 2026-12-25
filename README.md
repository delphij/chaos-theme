# Chaos

A minimalist Hugo theme for personal blogs, wikis, and knowledge bases — designed for clarity, performance, and excellent CJK typography support.

| Light | Dark |
| --- | --- |
| ![Chaos theme homepage in light mode](https://raw.githubusercontent.com/delphij/chaos-theme/main/images/screenshot.png) | ![Chaos theme article page in dark mode, with KaTeX math and table of contents](https://raw.githubusercontent.com/delphij/chaos-theme/main/images/screenshot-dark.png) |

Screenshots are taken from the bundled [example site](#example-site).

## Features

- **Performance-focused**: Lightweight with minimal dependencies, no JavaScript frameworks
- **Blog & Wiki / Reference Modes**: Supports chronological blog feeds with optional `loadMore = true` on-demand pagination, mixed list views with explicit article descriptions (`listStyle = "list"`), and compact directory-style wikis or cheatsheets (`listStyle = "index"`, `alwaysShowLastmod`, `hidePostDate`, auto-titled internal links `[](/path/)`, collapsible `[!DETAILS]` blocks, interactive `code_vars`, and opt-in `/llms.txt`)
- **Dark/Light/Auto Mode**: Three-state toggle (🌓 Auto / ☀️ Light / 🌙 Dark) with live real-time OS preference synchronization
- **Japanese Traditional Color Palette**: Built from classical 和色 (*Wairo*) at their published values — 生成り色 (*Kinari-iro*), 墨 (*Sumi*), 蘇芳 (*Suō*), 藍色 (*Ai-iro*) and 練色 (*Neri-iro*) by day; 白鼠 (*Shiro-nezumi*), 退紅 (*Arazome*) and 浅縹 (*Asa-hanada*) by night — with WCAG AA contrast targets
- **Responsive Design**: Mobile-first layout with hamburger menu and restrained overlays
- **Table of Contents**: Automatic TOC for article pages with a sticky desktop sidebar, scroll-driven reading progress, active section highlighting, and a narrow-viewport bottom sheet
- **Instant Page Transitions & Prerendering**: Native 0ms navigation via W3C Speculation Rules API with fallback to [instant.page](https://instant.page/)
- **View Transitions**: Native cross-document transitions between pages via CSS `@view-transition`
- **Print-Ready Articles**: Footnotes and cross-page links printed as one numbered list of clickable notes, hanging code line numbers with wrapped lines, and a QR permalink at the end of the printout
- **Chinese Typography**: Modern CSS features for CJK text (`text-autospace`, `text-spacing-trim`, `hanging-punctuation`, locale-aware `--font-em` emphasis, and `text-emphasis` marks)
- **Mathematics Support**: Built-in KaTeX integration for scientific content
- **SEO & Licensing**: Comprehensive OpenGraph (with territory-cased locale, primary image alt, and alternates), Twitter Cards, Schema.org (JSON-LD `WebSite`, `BlogPosting`/`Article`/`TechArticle` with `isPartOf` series links, and `BreadcrumbList`), multilingual hreflang and default-language x-default clusters, W3C-compliant XML sitemap, `robots.txt` template with default `noindex, follow` on taxonomy/term pages, and machine-readable CC licensing support
- **Accessible**: WCAG 2.1 AA compliant with skip-to-content links, ARIA labels, screen reader announcements, and reduced-motion support
- **Privacy-Preserving Sharing**: Opt-in article and text-selection share toolbars using plain URL intents (zero third-party scripts, tree-shaken when disabled), single-Tab keyboard navigation, and mobile `navigator.share` adaptation
- **Optional Comments**: Built-in [Remark42](https://remark42.com/) support with per-page `comments = false` (and `[[cascade]]`) opt-out
- **Multilingual**: Native i18n support for 5 languages (EN, zh-CN, zh-TW, JA, KO) with automatic hreflang links, localized SEO metadata, and x-default navigation paths

## Requirements

- Hugo 0.158.0 or later (standard version, extended not required)

## Installation

### As a Hugo Module

```bash
cd your-hugo-site
hugo mod init github.com/you/your-site   # once, if the site is not a module yet
```

```toml
# hugo.toml
[module]
  [[module.imports]]
    path = 'github.com/delphij/chaos-theme'
```

`hugo mod get -u github.com/delphij/chaos-theme` updates to the latest release.
A Go toolchain must be installed for Hugo Modules to work.

### As a Git Submodule

```bash
cd your-hugo-site
git submodule add https://github.com/delphij/chaos-theme.git themes/chaos
```

```toml
# hugo.toml
theme = 'chaos'
```

### Manual Installation

1. Download `chaos-theme-<version>.tar.xz` from the
   [latest release](https://github.com/delphij/chaos-theme/releases)
2. Extract it in your site's `themes/` directory; it unpacks to `chaos/`:
   `tar -xJf chaos-theme-<version>.tar.xz -C themes`
3. Set `theme = 'chaos'` in your site's `hugo.toml`

The tool paths in this README (`themes/chaos/tools/...`) assume one of the last
two. With Hugo Modules, run the tools from a checkout of this repository.

## Example Site

The `exampleSite/` directory holds a small demo blog that exercises the theme's features: Chinese typography, ruby annotations, KaTeX math, alerts, syntax highlighting, Mermaid diagrams, taxonomies, and archives. Run it from the theme's root directory:

```bash
hugo server --source exampleSite
```

`posts/specimen/` and `posts/typography-specimen/` are specimen pages rather
than guides: the first sets every component the theme renders in a fixed order
on one page, and the second sets full-length mixed CJK/Latin technical prose to
check justification, punctuation trimming, optical KaiTi weight, `<wbr>` break
points and list alignment in both colour modes. Every push to `main`
publishes the example site to GitHub Pages, where the specimens as last pushed
can be compared with a local build.

## Quick Start

`exampleSite/hugo.toml` is a complete configuration to start from. The settings
a site must make itself, because Hugo does not take them from a theme:

```toml
baseURL = 'https://example.org/'
locale = 'zh-cn'
defaultContentLanguage = 'zh-cn'
title = 'My Blog'

# Required for CJK content: without it Hugo counts a whole Chinese sentence as
# one word, so the reading stats are an order of magnitude too low and
# .Summary never truncates -- list pages print whole articles. The theme
# cannot set this for you; Hugo does not inherit it from theme config.
hasCJKLanguage = true

# Collapse soft line breaks inside CJK paragraphs at parse time (including
# after full-width punctuation via 'css3draft'), so wrapped source lines do not
# turn into mid-sentence spaces in HTML or feeds.
[markup.goldmark.extensions.cjk]
  enable = true
  eastAsianLineBreaks = true
  eastAsianLineBreaksStyle = 'css3draft'
  escapedSpace = true

# Hugo does not inherit [outputs] from a theme, so name the formats here or
# /feed.xsl, /sitemap.xsl and /atom.xml are never built.
[outputs]
  home = ['HTML', 'ATOM', 'sitemapxsl', 'RSS', 'feedxsl', 'REDIR']
  section = ['HTML']
  taxonomy = ['HTML']
  term = ['HTML']

[params]
  subtitle = "Optional subtitle with **Markdown** support"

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

## Configuration Options

### Site Parameters

```toml
[params]
  # Optional subtitle displayed in site header (supports Markdown)
  subtitle = "Your site description"
  # Optional homepage & /llms.txt meta description (falls back to subtitle, then title)
  # description = "Concise overview of the site for search engines and AI agents"

  # Remark42 comment system (optional; disable per page with comments = false
  # in front matter or via [[cascade]])
  remarkURL = "https://remark.example.com"
  remarkSiteId = "remark"              # Default: "remark"
  remarkLocale = "zh"                  # Default: "zh"
  remarkNoFooter = "true"              # Default: "true"

  # Content filtering
  mainSections = ["posts"]             # Sections to display on homepage
  # excludedTypes = ["page"]           # Deprecated: use build.list in front matter
  # unpaginatedSections = ["archives"] # Sections whose layout renders its own
                                       # complete listing, so the theme must not
                                       # paginate them (default: ["archives"])

  # Routing (optional)
  # Emitted as host redirect rules in /redirects.txt; the "from" URLs are also
  # kept out of the sitemap. Useful when a section URL has moved, e.g. a site
  # that lists its posts at /archives/ instead of /posts/:
  # redirects = [{ from = "/posts/", to = "/archives/" }]
  # archiveBreadcrumbSections = ["posts"] # Sections whose Schema.org breadcrumb
                                          # points at /archives/ instead of the
                                          # section page (pairs with the above)

  # Taxonomy display controls (optional)
  excludedCategories = ["CategoryToHide"] # Hide from homepage "Core Categories"
  excludedTags = ["TagToHide"]           # Hide from homepage & /tags/ "Popular Tags"
  # featuredCategories = ["Category1", "Category2"] # Optional pinned list for "Core Categories" (sorted dynamically by recent activity)
  # featuredCategoriesRecentYears = 5    # Time window in years to prioritize active categories (default: 5, set 0 for all-time count)

  # Timestamp display control (optional)
  # Controls whether post timestamps display hours and minutes (HH:MM).
  # Site-wide: either every date shows HH:MM or none does. By default
  # (omitted or "auto"), times are shown only if the dated pages do not all
  # share one time of day (a site whose front matter gives dates alone).
  # Set true to always show HH:MM, or false to show only YYYY-MM-DD.
  # showTime = true

  # Header feed link display control (optional; default: true in 1.x)
  # Controls whether the RSS/Atom link appears in the top navigation bar.
  # Planned to default to false in 2.0; set false to hide it while keeping
  # <link rel="alternate"> feed autodiscovery in <head>.
  # showHeaderFeed = true

  # Article pager navigation (optional)
  # pagerScope = "section"               # "section" (default): article's own Hugo section;
                                         # "mainSections": site's main-section pages
                                         # (pages outside them fall back to "section");
                                         # "site": all listed regular pages across the site
                                         # (set build: { list: never } to exclude a page)
  # pagerOrder = "date"                  # "date" (default): newest first;
                                         # "section": grouped by Hugo section
                                         # (_index.md), A-Z by title;
                                         # "category": grouped by first category
                                         # (uncategorized last), A-Z by title;
                                         # "title": A-Z by title across the scope

  # Code block soft wrapping (optional, disabled by default)
  # codeWrap = true                      # Soft-wrap fenced code blocks by default (override per page with `codeWrap`, or per fence with `{.wrap}` / `{.nowrap}`)

  # Checked task list item styling (optional; default: "none")
  # taskListChecked = "none"             # "none" (checkbox only), "muted", or "strikethrough" (override per page with `taskListChecked`, or per list with `{.task-plain}` / `{.task-muted}` / `{.task-strike}`)

  # Site typography style (optional; default: "sans")
  # bodyFont = "sans"                    # "sans" (default) or "serif" (STIX Two Text + Source Han Serif SC site-wide, paired with IBM Plex Mono for code/dates while ruby, footnote refs and micro buttons stay sans-serif; overridable per page in front matter)

  # Wiki / reference-site presentation options (optional, disabled by default)
  # hidePostDate = true                  # Omit publication date from post metadata and compact index rows
  # hideReadingStats = true              # Omit word count and reading time from posts and summaries
  # alwaysShowLastmod = true             # Always show last-modified time in post footer (falling back to date)
  # listStyle = "index"                  # "summary" (default): summary cards with pagination;
                                         # "list": unpaginated compact rows showing explicit front-matter
                                         # description (auto-grouped by year with year quick-jump sidebar
                                         # when > 10 dated posts span multiple years);
                                         # "index": pure compact directory without descriptions.
                                         # Overridable per page or via Hugo [[cascade]] (e.g., target
                                         # `kind = "term"` to keep summary cards on `/` while listing
                                         # category/tag/series pages compactly)
  # categoryPreviewCount = 10            # Preview posts per category on /categories/ and index-style homepages
                                         # (default: 10; 0 shows all posts)
  # loadMore = true                      # Progressive on-demand pagination on paginated list pages
                                         # (shows centered "Load more" + hint, auto-loads on continued
                                         # bottom scroll, syncs URL bidirectionally; static /page/N/ kept for SEO/no-JS)
  # showGuestAuthor = true               # Show non-site-owner author after titles in compact list rows
                                         # (separated by whitespace, rendered in --font-em / --muted;
                                         # overridable per page or via Hugo [[cascade]])

  # Static data API path prefix (optional; default: "_data")
  # The schema version segment (e.g. "v1") is owned by the theme in assets/chaos_api.json.
  # [params.data]
  #   prefix = "_data"

  # /llms.txt Markdown outline (opt-in via `[outputs] home = [..., "LLMS"]`)
  # [params.llms]
  #   limit = 0                        # Max pages to list (0 = all main-section pages)

  # Search engine indexing & robots.txt (set `enableRobotsTXT = true` at top level to publish /robots.txt)
  # noindexTaxonomies = ["tags", "categories", "series"] # Taxonomy/term pages defaulting to `noindex, follow` and omitted from sitemap.xml

  # Schema.org JSON-LD options (optional)
  # [params.schema]
  #   defaultArticleType = "BlogPosting" # Or "Article" / "TechArticle"
  #   breadcrumb = "auto"                # "auto" | "category" | "section"
  #   [params.schema.categoryTypes]
  #     tech = "TechArticle"
  #
  # Author entity metadata (optional; `alternateName`, `jobTitle`, `description`,
  # `sameAs`, and `knowsAbout` enrich Person JSON-LD on WebSite and articles)
  # [params.author]
  #   name = "Author Name"
  #   url = "https://example.org/about/"
  #   alternateName = "handle"
  #   sameAs = ["https://github.com/example"]
  #   knowsAbout = ["Topic"]

  # Share bar at the end of each article (optional, disabled by default).
  # Plain links to each network's own share page: no third-party script.
  # `networks` picks the targets and their order (defaults to all 11 supported
  # targets below). `exclude` drops targets from the effective list
  # (case-insensitive) without replacing the order. "copy" copies the
  # permalink, and "native" opens the system share sheet where supported. On
  # touch-primary screens with navigator.share, per-network links are replaced
  # by "native" (keeping "copy" if enabled). Set `desktopNative = false` to
  # hide "native" on desktop when per-network links are present. Front matter
  # `share = false` (or `[[cascade]]`) hides it on a page. `selection = true`
  # adds a popover beside selected article text, sharing the quote to the same
  # targets (less facebook and linkedin, which cannot carry text).
  # [params.share]
  #   enable = true
  #   networks = ["facebook", "x", "threads", "reddit", "linkedin", "bluesky", "telegram", "weibo", "email", "copy", "native"]
  #   exclude = []
  #   desktopNative = true
  #   selection = false

  # Client-side full-text search (optional, disabled by default)
  [params.search]
    enable = true                      # Enable search button and '/' hotkey
    # fingerprint = true               # Add content hashes to index URLs (default: false)

[params.social]
  facebook_app_id = "..."
  facebook_admin = "..."
```

### Front Matter

Basic post configuration:

```toml
+++
date = '2024-01-15'
draft = false
title = 'Article Title'
description = 'SEO meta description'
categories = ['Category1']
tags = ['tag1', 'tag2']
series = ['Series Name']               # Group related posts; renders a series nav card
series_title = 'Part Subtitle'         # Optional cleaner title shown in the series nav card
author = 'Author Name'                 # Optional per-page author (string or { name, url }); overrides site default
license = 'Public domain'              # Optional per-page license note shown in post footer & Atom <rights>; also hides the site copyright in the page footer
licenseURL = 'https://creativecommons.org/publicdomain/zero/1.0/' # Optional per-page <link rel="license"> & JSON-LD license; "" omits it, and so does a `license` note without one
copyright = '© Author Name'            # Optional per-page footer copyright (markdown); "" omits it

# Indexing & Deprecation controls (optional)
deprecated = false                     # Set true to demote in on-site search and display [Deprecated] badge
searchHidden = false                   # Set true to exclude from on-site search (search engines unaffected)
noindex = false                        # Set true to exclude from search engines, on-site search, and sitemap
robots = ""                            # Explicit meta robots override (e.g. "noindex, follow")
schemaType = ""                        # Override JSON-LD @type (e.g. "Article", "TechArticle")
build = { list = 'never' }             # Hugo built-in: publish the page but keep it out of every list

# Comments & Sharing (optional)
# comments = false                     # Hide the Remark42 thread (and links to it) on this page
# share = false                        # Hide the share bar and selection popover on this page
+++
```

## Content Organization

### Directory Structure

```
content/
├── posts/                             # Blog posts
│   └── my-first-post.md
├── pages/                             # Static pages
│   └── about.md
└── archives/                          # Archive page
    └── _index.md
```

### Taxonomies

The theme supports the following taxonomies:

- **tags**: Post tags for topic-based organization
- **categories**: Broader content categorization
- **series**: Group related posts together
- **keywords**: SEO-focused keywords (prioritized in Schema.org metadata)

## Special Features

All Markdown extensions and typography rules described below are demonstrated side-by-side in `exampleSite/content/posts/specimen/` (component overview) and `exampleSite/content/posts/typography-specimen/` (mixed CJK/Latin prose).

### Mathematics

The theme includes KaTeX support for rendering mathematical expressions (loaded only on pages that use math). Enable the passthrough extension in your configuration:

```toml
[markup.goldmark.extensions.passthrough]
  enable = true
  [markup.goldmark.extensions.passthrough.delimiters]
    block = [['$$', '$$']]
    inline = [['\(', '\)']]
```

Then use the delimiters in your content:

```markdown
Inline math: \(E = mc^2\)

Display math:
$$
\int_{-\infty}^{\infty} e^{-x^2} dx = \sqrt{\pi}
$$
```

Inline formulas are wrapped in `.math-inline` (`display: inline`) so KaTeX's internal `.katex-base` segments can break naturally at operators (`+`, `-`, `=`, `×`) without creating justification rivers in CJK prose. `typeset-content.html` strips author-typed spaces between CJK and inline formulas, applies uniform proportional margins (`.math-gap-start` / `.math-gap-end`) next to CJK characters (not punctuation), and binds short formulas (single-base, or 2-base up to 10 visible characters) with adjacent CJK punctuation in `.math-bind` (`white-space: nowrap`); longer multi-base formulas carry a trailing word joiner (`U+2060`) for Safari and Firefox. Display formulas are centered and horizontally scrollable on narrow viewports.

### Ruby Annotations & CJK Emphasis Marks

For Chinese/Japanese ruby annotations, semantic glosses (*gikun* / 义训), and CJK emphasis dots (着重号):

```markdown
[漢字]{かんじ}
[汉字]^{hàn zì}
[汉字]^(hàn zì)
[临时方案]{永久线上架构}
[着重]{.}
```

- **Ruby (`<ruby>` + `<rt>` + `<rp>`)**: `[base]{annotation}`, `[base]^{annotation}`, and `[base]^(annotation)` render `<rt>` above the base text at `0.52em`; a paragraph, list item, `<dt>`, `<dd>`, table cell, or `<figcaption>` holding ruby takes `--ruby-leading` (0.15) more leading on every line, so the annotated line does not open a gap of its own, and emits `<rp>（</rp>...<rp>）</rp>` as a parenthetical fallback in RSS/Atom feeds or browsers without ruby support. The base text accepts up to 32 characters (without `[`, `]`, or newlines). Brace-form annotations starting with the reserved ASCII directive prefixes `# . : ! @ ~ $ =` are skipped so theme extensions cannot collide with ruby (use `[base]^(...)` for literal symbol-leading glosses). On screen, `modules/ruby-loupe.js` opens a top-layer magnifying card (`popover="auto"`) on hover or tap over a ruby run (or vertical `.jiazhu` / `.pangpi-text` notes) in the source's writing mode without shifting surrounding text.
- **Emphasis dots (`.em-dot`)**: `[text]{.}` renders upright body type at normal weight with filled dots under the text in Chinese, filled dots over it in Korean (`드러냄표`), and sesame marks (`傍点`) over it in Japanese; it degrades to plain `<em>` in feed readers. Up to 32 inline units (including inline `<code>`, links, and `<ruby>`) are supported inside `[...]{.}`, and link underlines automatically pad downward (`0.4em`) so they do not collide with under-dots.
- **Bold vs. italic (`**bold**` / `*italic*` / `***bold italic***`)**: `**bold**` increases font weight without adding emphasis dots; `*italic*` keeps true italic for Latin text and switches Chinese characters to upright KaiTi/serif (with optical weight and `106%` scale compensation so paragraph gray level stays uniform), Japanese Kana/Kanji to upright Mincho, and Korean Hangul to synthesized oblique (`--font-em`).

### Inline Color Swatches & Categorical Markers

Chaos separates inline `[...]{...}` syntax into three strict domains and reserves ASCII directive prefixes (`# . : ! @ ~ $ =`) in Ruby so future extensions never collide with annotations:

- **`#` Color swatches (`[label]{#hex}` / `[label]{#color}`)** render plain square chips for presenting design palettes and color values, accepting 3-, 4-, 6-, or 8-digit CSS hex codes or 7 named theme colors (`#red`, `#orange`, `#yellow`, `#green`, `#blue`, `#purple`, `#gray`).
- **`.` Typography modifiers** stay reserved strictly for inline text styling (currently `[text]{.}` emphasis dots), keeping `.` free for future inline classes.
- **`:` Extensible directives (default namespace `:m:` for categorical markers)** render geometric symbols (`[label]{:marker}` / `[]{:marker}`, equivalent to `{:m:marker}`) for distinguishing items in prose, checklists, and legends. Pick **one** paradigm per article:
  - **Numbered slots (`:1`–`:6` / `:m:1`–`:m:6`)**: zero-mental-load qualitative cycle (`1` blue `○`, `2` green `◆`, `3` orange `▲`, `4` purple `□`, `5` red `×`, `6` gray `●`).
  - **Classical geometries (9 markers, English name or Unicode glyph)**: four solid/open (`-o`) pairs plus `cross`—`circle`/`●` & `circle-o`/`○` (blue), `diamond`/`◆` & `diamond-o`/`◇` (green), `triangle`/`▲` & `triangle-o`/`△` (orange), `square`/`■` & `square-o`/`□` (purple), and `cross`/`×` (red).
  - Append `#color` (`{:diamond#blue}`, `{:▲#9E3D3F}`, `{:m:1#red}`) only when overriding the default color to match an external chart's fixed palette.

```markdown
[蘇芳色]{#9E3D3F}
[]{#165E83}`#165E83`
[半透山吹]{#F8B50055}
[第一组]{:1}
[浅层锚点]{:diamond}
[]{:circle-o}`42`
[外部配色覆盖]{:▲#blue}
```

- `[label]{#color}` and `[label]{:marker}` render a `0.8em` chip (or `0.88em` optically matched vector glyph for `diamond`, `diamond-o`, `triangle`, `triangle-o`, and `cross`) before `label` while keeping `label` in the surrounding text color. Hex swatches set `title="#hex"` on hover; named swatches and categorical markers omit the tooltip and adapt automatically to light mode, dark mode, and print via `--swatch-*` tokens. The label holds up to 64 characters without `[`, `]`, or newlines; inline markup such as `**bold**` or `` `code` `` counts as one character per tag, so `` [`#9E3D3F`]{#9E3D3F} `` works.
- `[]{#color}` / `[]{:marker}` renders a standalone chip (`aria-hidden="true"`), useful right before a ruby-annotated color name or a checklist item.
- Because every categorical marker pairs color with a distinct geometry, lists stay distinguishable in grayscale/B&W print and for color-vision deficiency (WCAG 1.4.1). In RSS/Atom feeds, markers degrade cleanly to Unicode geometric symbols (`●`, `○`, `◆`, `◇`, `▲`, `△`, `■`, `□`, `×`) wrapped in `.color-swatch-fallback`.
- Every chip is bound to what follows it without adding copyable text to the DOM, so it never ends a line on its own while a long label can still wrap. A short unit (one character, an entity, a short nested tag like ``**`42`**``, or a ruby, inline code or tag of up to 15 characters) is bound whole; before a longer `**bold**`, link or inline code the chip moves inside that element and binds to its first character only, e.g. ``[]{#165E83}`/usr/local/share/very/long` `` keeps the chip with `/`. A ruby base longer than 15 characters, or a space typed after `[]{#hex}` before Latin text, leaves the chip unbound.
- Opaque swatches use solid `background-color` (and non-box shapes use pure inline `<svg>` or CSS borders) so print/PDF stays crisp and vector without tiling-pattern artifacts. Only alpha hex codes (`#RGBA`, `#RRGGBBAA`) add `.color-swatch-alpha` for a screen checkerboard underneath, falling back to solid vector alpha fill in `@media print`; a hairline border separates near-ground swatches on both light and dark surfaces, and `forced-colors` preserves the true fill. Swatch and marker tags are matched before ruby so `#color` and `:marker` are never treated as `<rt>` glosses, and `tools/build_search_index.py` strips `{#color}` / `{:marker}` so only the label is indexed.
- Do not end a heading with a `#` swatch: Goldmark reads a trailing `{#9E3D3F}` as the heading's ID (`## 蘇芳色[]{#9E3D3F}` becomes `<h2 id="9E3D3F">`). Move it away from the end, or follow it with an explicit ID (`## [蘇芳]{#9E3D3F}色 {#suou}`). (`:` markers such as `{:diamond}` do not collide with Goldmark heading attributes.)

### CJK Typography & Soft Line Breaks

When `markup.goldmark.extensions.cjk` is enabled with `eastAsianLineBreaksStyle = "css3draft"`, source line breaks between East Asian characters and after full-width punctuation are collapsed at parse time without introducing stray spaces. Post-rendering typesetting (`layouts/_partials/_funcs/typeset-content.html`, shared with HTML and Atom/RSS feeds) additionally:

- Removes author-typed spaces between CJK and Latin/alphanumeric runs or prose tags (`strong`, `em`, `del`, `mark`, `a`, `ruby`), letting CSS `text-autospace: normal` supply a narrower proportional gap (~`2px` at `16px`).
- Preserves an author-typed space next to inline `<code>`, `<kbd>`, or `<samp>` when the adjacent character inside the code span is a symbol (such as `` `--bare` ``, `` `/usr/local` ``, or `` `sh(1)` ``), because `text-autospace` does not insert a gap between an ideograph and a symbol; adjacent full-width CJK punctuation still drops extra spaces.
- Inserts zero-width `<wbr>` break opportunities inside inline `<code>` of 16+ characters and bare URL links of 24+ characters (placing delimiters such as `.`, `/`, `\`, `?`, `#`, `_`, `::`, `->` at the start of the next line while keeping `./`, `../`, `~/`, `/.`, `://`, `..`, and IPv6 `::` intact), and bounds Blink's cross-tag `text-autospace` overflow fallback before inline elements opening with ASCII letters or digits.

### Alerts/Callouts

Create styled alert boxes using GitHub-style blockquote markers (`render-blockquote.html`):

```markdown
> [!NOTE]
> Background information and supplementary notes.

> [!TIP]
> Helpful tips and practical recommendations.

> [!IMPORTANT]
> Key prerequisites readers should know.

> [!WARNING]
> Warnings requiring extra attention.

> [!CAUTION]
> Operations with serious consequences.

> [!HISTORICAL]
> Archived or superseded content kept for reference.

> [!DISCLAIMER]
> Disclaimer notice.

> [!NOTE] Custom Alert Title
> Optional custom title on the marker line, with body paragraphs below.

> [!DETAILS] Background details (collapsed by default)
> Neutral disclosure card (`<details class="alert alert-details">`),
> matching the `code_vars` panel aesthetic. Use `[!DETAILS]+` to start
> expanded.

> [!TIP]- Collapsible alert (collapsed by default)
> Append `-` (collapsed) or `+` (expanded) to any alert type to render
> it as a native `<details>` disclosure block.

> [!TAB] TOML
> Consecutive `[!TAB] Title` blocks are grouped automatically into an
> ARIA tablist (`hidden="until-found"` panels, keyboard navigation, and
> automatic synchronization across groups sharing the same sorted title
> set; opt out with `{.nogroup}` or force-link subsets with
> `{group="name"}`).
```

Each alert renders as a tinted Wairo card (`blockquote.alert`) at full body font size (unlike regular blockquotes, which are `0.95em`) with a localized heading and emoji (`NOTE` / `HISTORICAL` in indigo, `TIP` in forest green, `IMPORTANT` in persimmon amber, `WARNING` / `DISCLAIMER` in crimson rose, `CAUTION` in iris violet). Adding a `-` or `+` fold sign after `[!TYPE]`, or using the neutral `[!DETAILS]` type (which collapses by default and uses `--ground`/`--ground-head` without an emoji), renders a native `<details>`/`<summary>` disclosure card so secondary technical details stay out of the way while remaining searchable via browser Find-in-Page and expanding automatically in print. Adding `{.print-collapsed}` keeps an optional disclosure (such as a long plotting script) collapsed in print as a quiet muted line with a localized online-version hint (and a hover tooltip on screen); readers who expand it manually or via "Expand all" still print its full body. Consecutive `[!TAB] Title` blocks render as a single-row tabbed card with scroll-driven edge fades and an external `⋯` native popover jump menu when the tablist overflows, while degrading to flat titled sections in print and Atom/RSS feeds. When `eastAsianLineBreaks` is enabled, keep `[!TYPE]` (and any optional custom title) on its own line and start body paragraphs on subsequent `>` lines.

### Auto-Titled Internal Links

Leaving the label empty on an internal Markdown link (`[](/notes/t/dkim/)` or `[](../other-post/)`) automatically resolves the target page's `.Title` at build time in HTML, Atom, and RSS outputs, so cross-references stay in sync if the target page is renamed. An unresolved internal target with empty link text emits a Hugo warning (which fails builds run with `--panicOnWarning`).

### Code Blocks & Mermaid Diagrams

Fenced code blocks are rendered via Chroma (`render-codeblock.html`) with role-based traditional colors and a copy button:

````markdown
```c {hl_lines=[8,9], linenostart=10}
/* 5 or more lines show line numbers automatically */
```

```sh {linenos=false}
# Force line numbers off
```

```markdown {.wrap}
Long single-line prose or log output that soft-wraps visually while copying as one line
```

```mermaid
flowchart LR
    A[Markdown] --> B[Hugo]
```
````

- **Automatic line numbers**: Line numbers are enabled automatically when a fenced block has 5 or more lines, and omitted for shorter snippets unless `linenos` is set explicitly. Code blocks disable `text-autospace`, `text-spacing-trim`, and OpenType `chws` so box-drawing characters and full-width columns stay aligned.
- **Opt-in soft wrapping (`{.wrap}` / `codeWrap`)**: Disabled by default so code indentation and ASCII tables stay intact; adding `{.wrap}` to a fence soft-wraps long lines inside the measure with a `2ch` hanging continuation indent and a leading `↪` wrap indicator on each continuation row, while preserving unbroken single-line text when copied or drag-selected and tracking logical line numbers via a per-row CSS counter. With `anchorlinenos`, a wrapped block switches to Chroma's inline line numbers so the number links and their fragment targets stay visible. Set `codeWrap = true` under `[params]` (or `codeWrap` in a page's front matter) to make soft wrapping the default, and use `{.nowrap}` on individual fences to opt out.
- **Mermaid diagrams**: Fences with language `mermaid` emit `<pre class="mermaid">` and load `mermaid.js` on demand in matching light/dark theme colors; Atom/RSS feeds render the diagram source with a notice linking back to the article.

### Interactive Code Parameters

Articles containing shell scripts or configuration snippets can declare editable parameters in front matter under `code_vars`:

```yaml
code_vars:
  - name: zone
    default: "sjc.example.net"
    desc: "Target parent zone"
  - name: subs
    default: "guest iot tiot t ut"
    desc: "Subdomains to merge (space-separated)"
  - name: primary
    default: "192.0.2.1"
    desc: "Primary DNS server IP"
```

- **Clean source & feeds**: Code blocks in Markdown keep the literal default values (`sjc.example.net`, `192.0.2.1`), so RSS/Atom feeds and no-JS readers see runnable default examples with no template markers.
- **Parameter panel & synchronized code blocks**: When `code_vars` is present, `assets/js/code-vars.js` (loaded only on pages with `code_vars`) places a collapsible parameter panel above the first matching code block and wraps matching literals inside `.highlight` code blocks into `<var class="code-var">` (including regex-escaped `\.` and pipe-delimited `a|b|c` variants). Editing a parameter in the panel—or directly in a code block on desktop—updates every occurrence across the page and the copy-button output, and persists committed non-default values in the URL query string (`?zone=...`), marking modified code blocks with a status badge.
- **Inline code follows**: Matching literals in the prose's inline code (outside headings, which the table of contents repeats) follow the values too, and can be edited in place like the code blocks. An article whose prose discusses the literal values themselves sets `code_vars_inline: false` in front matter to leave its prose as written.
- **Excluding output blocks**: Add `{code_vars="false"}` to a code fence (e.g. ```` ```text {code_vars="false"} ````) to keep historical command output or log excerpts from being treated as editable parameters.

### Responsive Images

All markdown images are handled automatically by the custom render hook:

```markdown
![Alt text](image.jpg)
```

- **Page bundle images**: Automatically processed into responsive `<img>` elements with WebP `srcset` conversion (animated GIFs stay GIFs), multiple viewport resolutions (360px, 640px, 960px, 1232px), 1x/2x DPR variants, and explicit `width`/`height` to eliminate Cumulative Layout Shift (CLS). Every browser at the theme's floor reads WebP, so no `<picture>` wrapper or duplicate fallback format is generated.
- **SVG diagrams (`svgAdapt`)**: Page-bundle SVGs are adapted at build time by default (adding a missing `viewBox` from numeric `width`/`height`, stripping a full-canvas pure-white background `<rect>`, and inverting luminance in dark mode via `.svg-adapt` while keeping the source `.svg` untouched) and fingerprinted across HTML and Atom/RSS feeds (as are unresized GIFs) so updated graphics safely bust `immutable` caches. Disable `svgAdapt` per-image with a `#raw` fragment (`![Logo](logo.svg#raw)`), per-page with `svgAdapt: false` in front matter, or site-wide with `svgAdapt = false` under `[params]`.
- **Image Lightbox**: Left-clicking any article image opens a zero-dependency native `<dialog>` preview overlay with gallery navigation (`ArrowLeft`/`ArrowRight`/`Home`/`End`, `Shift+Arrow`/`PageUp`/`PageDown` fast stepping, touch swipe), a clothesline-style desktop thumbnail filmstrip for posts with 5+ images, pointer-anchored wheel/pinch zoom (`100%`–`800%`), drag-to-pan when zoomed, double-click zoom toggle, keyboard zoom (`+`/`-`/`0`), localized controls, `Esc`/backdrop dismiss, and a direct original-file link (`↗`); modifier/middle-clicks and no-JS environments retain the plain `<a href>`.
- **Static & relative paths**: Fall back to lazy-loaded `<img>` elements with subpath-aware `relURL` resolution, ignoring empty destinations.
- **Remote images & data URIs**: Rendered with native `loading="lazy"` and `decoding="async"`.

### Media & Social Embeds

Embed YouTube videos (lazy-loaded 16:9 player on screen, automatically replaced in `@media print` with a compact QR code + `youtu.be/...` reference card, and wrapped with a direct watch link in RSS/Atom feeds):

```markdown
{{< youtube bzkRVzciAZg >}}
{{< youtube id="bzkRVzciAZg" title="Talk Title" start=42 >}}
```

Embed X/Twitter posts:

```markdown
{{< x user="username" id="1234567890" >}}
```

**Privacy-Enhanced Caching** (Recommended):

To avoid live API calls and remove tracking scripts, pre-cache tweets using the included tool:

```bash
# Fetch and cache a single tweet (removes scripts, no tracking)
python3 themes/chaos/tools/fetch_x_embed.py https://x.com/username/status/1234567890

# Or use just the tweet ID
python3 themes/chaos/tools/fetch_x_embed.py 1234567890

# Batch process from a file (one URL or ID per line)
python3 themes/chaos/tools/fetch_x_embed.py --batch tweets.txt

# Refresh an existing cached tweet
python3 themes/chaos/tools/fetch_x_embed.py --refresh 1234567890
```

Cached files are stored in `data/x_embeds/` and automatically used by the shortcode when available. The tool sanitizes HTML by removing:
- All `<script>` tags (no tracking, no external dependencies)
- Event handlers (`onclick`, `onload`, etc.)
- Iframes and embeds (marked as comments for review)

Benefits:
- **Privacy**: No client-side requests to X, no tracking
- **Performance**: Faster page loads, works offline
- **Reliability**: Content survives if tweets are deleted
- **Version control**: Cached content can be committed to git

### Tables, Lists, Footnotes & Headings

- **Tables (`render-table.html`)**: Rendered cleanly across HTML and Atom/RSS feeds without extra indentation whitespace (keeping Hugo's `.WordCount` accurate for CJK cells), styled with `tabular-nums`, striped rows, an inverted/raised header row, and a `.table-wrap` horizontal scroll container (`overscroll-behavior-x: contain` with scroll-driven edge fades) on narrow screens. Table attribute lists placed immediately after a table (`{.class #id}`) are forwarded onto `<table>`; `{caption="..."}` emits a styled `<caption>` above the table, and `{.fixed}` switches to equal-width columns (`table-layout: fixed`) with multi-line wrapping headers (`thead th { white-space: normal }`).
- **Lists & blockquotes**: Unlike prose paragraphs (which are justified on desktop), lists, definition lists (`Term\n: Description`), task lists (`- [x]`), and blockquotes stay left-aligned (`text-align: start`) with `tabular-nums` hanging markers so numbers and technical identifiers align cleanly. Task list items drop the bullet only on checkbox items (so mixed lists keep regular bullets and share one text margin), hang the checkbox in the left marker gutter, and become clickable in-session via `modules/task-list.js`. Checked-item text styling is configurable via `params.taskListChecked` (`"none"` default, `"muted"`, or `"strikethrough"`), overridable per page in front matter or per list with `{.task-plain}`, `{.task-muted}`, or `{.task-strike}`.
- **Vertical CJK blocks (`{.vertical}`)**: Append `{.vertical}` to a blockquote or paragraph for a scoped traditional `writing-mode: vertical-rl` card (`1.25rem` Songti/Mincho serif on the quiet borderless blockquote surface, with `text-spacing-trim: space-first` and `"vchw" 1` vertical contextual punctuation squeezing where supported by the font, leaving surrounding horizontal prose, navigation, code, and feeds untouched). Supports optional inter-column hairlines (`{.vertical .ruled}` for 乌丝栏, `{.vertical .ruled .red-ruled}` for 朱丝栏), custom sheet dimensions (`rows=N` for characters per column, `height="28em"`, or `cols=N` for columns per sheet; `vertical-sheets.js` continuously flows paragraphs across vertically stacked sheets with CJK kinsoku split adjustments, no horizontal scrollbar, and a per-block "Switch to horizontal" toggle that degrades the card to a horizontal blockquote with inline parenthetical notes), optional opening column titles (`title="..."`, indented two characters by default or flush-top with `.title-flush`, without polluting the page TOC), `— Attribution` colophons (`p.quote-by`), honorific elevation (full-width space `　` for 挪抬, leading `^` / `^^` for 单抬 / 双抬 protruding into the top margin), inline double-column notes (`((note))` -> `.jiazhu`, or interlinear right-gutter commentary via `((:note))` / `{.side-notes}` -> `.pangpi`, plus `[target]{((note))}` / `[target]{((:note))}` to bind a note to its phrase for start alignment and paired loupe display; all degrading to `（note）` in feeds), and hollow circle marks (`[text]{o}` alongside `[text]{.}` emphasis dots, plus `[text]{+}` / `[text]{-}` for inline larger/smaller characters such as inscriptions or right-offset humble self-references).
- **Opt-in serif mode (`bodyFont = "serif"`)**: Off by default (`"sans"`). Setting `bodyFont = "serif"` in `[params]` (or per page in front matter) switches the site default typography (`--font-body`) to vendored **STIX Two Text** (Roman & Italic variable Latin/Pinyin subset) plus **Source Han Serif SC** (or locale-appropriate CJK serif), and pairs code/dates with vendored **IBM Plex Mono** — backed by metric-calibrated Latin, CJK, and monospace local fallback overrides to prevent CLS, preloading `STIX Two Text` Roman + `IBM Plex Mono` Regular instead of `Noto Sans Mono`, and normalizing inline monospace x-height via `font-size-adjust`. Applies consistently across HTML pages, `feed.xsl`, and `sitemap.xsl` while keeping ruby glosses, footnote markers, and micro buttons in `--font-sans`.
- **Opt-in self-hosted CJK webfonts (`[params.webfonts]`)**: Off by default (zero external requests; desktop OSes keep using local KaiTi/Songti stacks). Set `[params.webfonts] enable = true` in site config and run `python3 themes/chaos/tools/fetch_webfonts.py` once before `hugo` to assemble same-origin `.woff2` slices under `static/_fonts/` from the pinned SHA-512 descriptor in `assets/data/webfonts.json` (overridable per site). Pre-sliced `type: "npm"` entries use only the Python 3 standard library; `type: "otf"` entries (Kaiyuan Kai SC and Adobe's `SourceHanSerifCN-Regular.otf` / `SourceHanSerifCN-SemiBold.otf` with configurable `fontWeight` and `fontDisplay`, sliced with `vert`/`vrt2`/`vhal`/`vkrn` preserved, core ASCII/CJK punctuation locked in slice `0`, and Han characters ranked deterministically into frequency-tiered `base32hex`-named slices using the theme's vendored `jieba` word-frequency table with Python's built-in GB2312 level-1/2 fallback) require `fonttools` and `brotli` (`pip install fonttools brotli`) on the initial build. Subsequent runs verify `.ready` markers and skip with zero network calls or extra dependencies, while upstream downloads are cached with SHA-512 verification in `${XDG_CACHE_HOME:-~/.cache}/chaos-webfonts/`. Add `static/_fonts/` and `assets/_fonts/` to `.gitignore` to keep generated font assets out of Git.
- **Standalone quotes (`blockquote.quote`)**: Append `{.quote}` below a blockquote to style it as an epigraph/quote card (`1.05em` body with generous padding); when the blockquote has multiple paragraphs and its final paragraph opens with a dash (`— Author`, `——作者`, `―` or `--`), `render-blockquote.html` marks that paragraph `p.quote-by` and it is right-aligned in `--muted` at `0.85em` as the attribution. A final paragraph without the dash stays part of the quote.
- **Dialogue (`dl.dialogue`)**: Append `{.dialogue}` directly below a Markdown definition list (requires `[markup.goldmark.parser.attribute] block = true`, enabled in the theme config) for a monochrome Japanese *taidan*/*gikyoku* editorial layout: semibold `--heading` speaker labels by default for interviews, or subdued `--muted` stage cues via `{.dialogue .script}` (with left-aligned speech and tighter turn spacing) for playscripts and placeholder codes (`p1`/`p2`). Italicized parenthetical or tortoise-shell bracketed stage directions (`*（…）*`, `*〔…〕*`) are automatically tagged with `<em class="stage">` for smaller `--muted` typography, while long standalone scene descriptions (60+ chars including brackets, or explicit `{.stage-scene}`) receive `p.stage.stage-scene` to keep body size and ink (explicit `{.stage}` opts out of the length promotion). Consecutive speaker lines before one `: ` entry (`A\nB\n: Line`) mark a line spoken in unison: on desktop and print the names stack against a hairline square bracket (`┐…┘`) centered in the column gap with the line's first row centered on the stack (up to four speakers), and on mobile (`<= 768px`) the names run inline separated by `、` (or `, ` in non-CJK locales). On desktop, tablet, and print (outside blockquotes), speaker labels hang into the available left margin—compressing smoothly from `5.5em` to `4.2em` and gliding into the measure as viewport space narrows—so consecutive dialogue blocks always share one vertical speech axis; mobile (`<= 768px`) stacks speaker above speech.
- **Series navigation (`.series-nav`)**: Posts sharing a `series` taxonomy term render an end-of-article table of contents ordered chronologically (`ByDate`) with an in-series `Previous` / `Next` pager at the bottom of the card.
- **Bilingual parallel text (`dl.bilingual`)**: Append `{.bilingual}` below a definition list (`Primary\n: Reference`) for side-by-side two-column parallel prose using `fit-content(N%) minmax(0, 1fr)` (`44%` cap, `~44% : 56%`, with `0.9em`/`--muted` reference column by default so dense Chinese and verbose English balance while short-line poetry keeps column 2 snug at `column-gap`; `{.bilingual .even}` for a `50%` cap with equal typography; or `{.bilingual .wide-ref}` for a `38%` cap), stacking primary-above-reference on mobile (`<= 768px`). Combining with dialogue (`{.dialogue .bilingual}` or `{.dialogue .script .bilingual}`) keeps speaker labels in `<dt>` (hanging in the left gutter on desktop/print) and pairs consecutive `: ` entries (`dd:nth-of-type(odd)` primary, `dd:nth-of-type(even)` reference) side by side, also supporting `.even` and `.wide-ref`. `bilingual-select.js` locks drag-selection to the column where the pointer starts while the columns are side by side (hold `Alt`/`Option`, start outside the list, or press `Ctrl`/`Cmd+A` to select both).
- **Keep spaces (`{.keep-space}`)**: Append `{.keep-space}` to a paragraph, blockquote, list, or definition list to exempt it from `typeset-content.html` CJK whitespace stripping (e.g., poetic caesura spaces), including spaces next to inline tags; ruby, emphasis dots and `<wbr>` still apply. The block must not contain a nested element of its own kind (e.g. a sublist inside a keep-space list).
- **Copybook character grid (`p.mizige`)**: Append `{.mizige}` below a paragraph (e.g. `[守株待兔]{shǒu zhū dài tù}\n{.mizige}`) to set its characters in centered, cinnabar-ruled *mi-zi-ge* (`米字格`) copybook squares (`72px` on desktop, `60px` on mobile, `41pt` in print) using metric-calibrated Regular KaiTi (`--font-mizige`, `74%` cell ratio) with upright sans-serif `<rt>` glosses centered above each square; whole-word ruby splits 1-to-1 when character and space-separated syllable counts match, unequal multi-character glosses span adjacent cells, punctuated clauses stay grouped (`4+4` with hanging end punctuation, falling back to `text-wrap: balance` within an overflowing clause), and following explanations stay in normal body paragraphs. The grid holds plain characters, ruby (hand-written `<ruby>` included, normalized to the same cells) and footnote references only: a hard line break (`<br>`) becomes a clause break like an ideographic space (`　`), and other inline markup (`*em*`, links, inline code) keeps its text but loses its tags, and `[字]{.}` loses its emphasis dots, since neither could straddle cells and clause breaks as valid HTML.
- **Footnotes & summary divider**: Standard Markdown footnotes (`[^id]`) appear at the bottom of the article with editorial back-links (`↑`, or `↑ N.1 N.2` for notes cited more than once). On screen, `modules/footnote-popover.js` opens a top-layer popover on the block-start side when hovering a marker (click to pin/unpin), and hovering a back-link previews the citing sentence with a clickable marker that jumps back to the citation; when printing, footnotes and cross-page links are unified into one numbered "Notes" list. Place `<!--more-->` on its own line to control where post list summaries truncate.
- **Custom heading IDs**: Append `{#custom-id}` to a heading (e.g. `## My Section {#my-section}`) for stable anchor links and TOC targets.

### Client-Side Full-Text Search

Chaos includes a zero-dependency, privacy-preserving, high-performance client-side full-text search engine powered by an offline inverted index.

#### Architecture: Progressive Two-Tier Indexing

To balance instant interaction speed with full technical recall, Chaos uses a **two-tier zero-redundancy indexing model**:

1. **Tier 1 — Core Index (`search-index.json`)**:
   - Contains compact document metadata (`id`, `title`, `url`, `date`, `tags`, `categories`, and explicit front matter `description`) plus an inverted index for Title and Tags.
   - Designed for instant interaction (typically ~10–15% of the total index size, achieving an ~85% reduction in initial payload). The modal opens and becomes immediately searchable without user-perceptible delay.
2. **Tier 2 — Body Index (`search-index-body.json`)**:
   - Contains incremental inverted index postings extracted from post bodies and code blocks.
   - **Zero Redundancy**: Posting lists for terms already matched in a post's Title or Tag are strictly omitted (`P_T1(w) ∩ P_T2(w) = ∅`), and document metadata is never duplicated.
   - Streamed asynchronously in the background via `requestIdleCallback` after the modal opens; merges into the memory index in <15ms without blocking user keystrokes.

Both files hold their inverted index as two strings rather than an object of arrays: the terms, and one posting list per term in the same order, both joined by spaces. A posting list is the gaps between ascending document ids as base-32 digits, mostly one character per document. The browser parses two strings instead of one array per term, and `search.js` decodes a posting list only when a query asks for its term. The format is private to `build_search_index.py` and `search.js`, which change together: rebuild the index after updating the theme.

```
┌─────────────────────────────────────────────────────────────┐
│  Tier 1 (Core Index)               ~10–15% of total index   │
│  ├─ docs: [ {id, title, date, url, tags, description} ]     │
│  └─ terms, postings: doc ids from Title/Tags/Categories     │
└──────────────────────────────┬──────────────────────────────┘
                               │ Immediate modal open (TTI < 50ms)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│  Tier 2 (Body Index)               Remaining body postings  │
│  └─ terms, postings: doc ids ONLY in Body/Code              │
└─────────────────────────────────────────────────────────────┘
                               ▲ Background idle stream & merge
```

#### 1. Enable in Site Configuration

Add to `config.toml` (or `hugo.toml`):

```toml
[params.search]
  enable = true
  # Optional: add content hashes to index URLs (default: false)
  # fingerprint = true
```

Every page embeds the search index URLs. By default (`fingerprint = false`),
both the search indexes (`search-index.json`, `search-index-body.json`) and the
homepage browsing-guide payload (`sidebar.json`, or `sidebar-<lang>.json` on
multilingual sites) are published at fixed URLs under `/_data/v1/`, so editing
one post changes only that post's page instead of rewriting every HTML file on
the site (which matters for incremental deploys such as `rsync` or CDN cache
invalidation). Breaking schema changes bump the theme-owned version in
`assets/chaos_api.json` (`v1` -> `v2`) to bypass stale caches immediately. Set
`fingerprint = true` only if your host serves immutable long-term caches across
the whole site and you want hashed search index URLs at the cost of updating
every page on post edits.

**Dynamic desktop sidebar (`sidebar.json`) & article tag counts (`tag-counts.json`)**:
Both payloads are generated automatically by Hugo at build time (no external
script required) and served at fixed URLs under `/_data/v1/` (with a language
suffix on multilingual sites). On desktop viewports (`>= 1360px`),
`modules/sidebar.js` fetches `sidebar.json` lazily to populate the
browsing-guide card without duplicating sidebar markup across paginated list
pages; narrow viewports never issue a request, and without JavaScript (or on
fetch failure) the `<aside hidden>` element stays collapsed with no empty
shell. On article pages with tags, `modules/tag-counts.js` fetches
`tag-counts.json` during idle time (omitting single-use tags to stay compact,
defaulting missing keys to `1`) and appends ` (N)` to each footer tag link so
publishing one post never rewrites older articles' HTML.

For nginx, one location block covers all `/_data/` payloads:

```nginx
location ^~ /_data/ {
    add_header X-Robots-Tag "noindex, nofollow" always;
    add_header Cache-Control "public, max-age=3600, stale-while-revalidate=86400" always;
}
```

> **Upgrading from an older Chaos release (`assets/search-index*.json`)**: The
> templates still fall back to legacy `assets/search-index*.json` if present,
> so existing builds will not break. To adopt `/_data/v1/`, drop `--output
> assets/search-index.json` from your build script (run
> `build_search_index.py` with no arguments), remove any hardcoded `indexURL =
> "/search-index.json"` from `[params.search]`, delete stale
> `assets/search-index*.json`, add `assets/_data/` to `.gitignore`, and point
> your server cache rule at `/_data/` as shown above.

#### 2. Generate Search Index During Build

Run the offline indexing tool against your Hugo content directory (with no
`--output` flag, it reads `params.data.prefix` from `hugo config` and the
theme's schema version from `assets/chaos_api.json`):

```bash
python3 themes/chaos/tools/build_search_index.py
```

**Tool Options:**
| Option | Default | Description |
| :--- | :--- | :--- |
| `--content` | `content` | Path to Hugo content directory |
| `--output` | `assets/_data/v1/search-index.json` | Path to Tier 1 core search index (auto-derived from `params.data.prefix` and `assets/chaos_api.json`) |
| `--output-body` | `<stem>-body.json` | Path to Tier 2 body search index (defaults to `assets/_data/v1/search-index-body.json`) |
| `--single-file` | `false` | Generate a legacy single monolithic index file instead of two-tier |
| `--max-body-chars` | `0` | Maximum body characters to index per post; `0` indexes the whole body. A limit makes the index smaller, and words past it unfindable |
| `--base-url` | the site's `baseURL` | `baseURL` to link posts under, for a build that overrides the site's own (`hugo -b`). A path such as `/blog/` is enough |
| `--hugo` | `hugo` | Hugo executable to ask for each post's URL |
| `--stopwords` | `tools/stopwords.txt` | Path to a custom stop-words file replacing the theme's default list (`data/stopwords.txt` in the site is still added) |
| `--extra-stopwords` | none | Path to an extra stop-words file augmented onto the default list |
| `--keep-traditional` | `false` | Index Traditional Chinese characters as written, not as their Simplified forms. A search then finds only posts in the script of the query |

The tool indexes the Markdown pages that `hugo list published`, run on the directory above `--content`, reports, and takes each one's URL, title and date from it. So `slug`, `url`, `[permalinks]` and the site's other settings apply as they do in the build, and a post Hugo does not publish (a draft, or one dated in the future or past its expiry) is left out of the index. Hugo reads its `HUGO_*` environment variables there as in the build, so a build for another environment (`hugo -e staging`) runs the tool with `HUGO_ENVIRONMENT=staging`.

#### 3. Technical Code & Keyword Preservation

Unlike generic blog themes that strip code, Chaos **fully indexes technical code content**:
- **Inline Code (`` `identifier` ``)**: Variable names, struct members, error constants, and CLI flags are preserved.
- **Code Blocks (```` ```lang ... ``` ````)**: Kernel function names, panic backtraces, data structures (e.g. `fatEntry`, `kmem_alloc`), and configuration blocks are fully searchable.
- **Simplified and Traditional Chinese**: A search in either script finds posts in either. The index holds Traditional characters as their Simplified forms, from the character table of the vendored [OpenCC](https://github.com/BYVoid/OpenCC) (Apache License 2.0), and carries the pairs a query can need, about 5 KB compressed on a blog of 1,950 posts, with a `foldCredit` string naming their source and license. Results show titles as they were written.
- **Misspelt words**: A Latin word of four characters or more that is neither in the index nor the start of a word in it is matched to the words one edit away (a character missing, extra or wrong, or two swapped), at a lower weight: `freebds` finds FreeBSD.
- **Part of a word**: A piece of a CJK word that the index holds whole, such as two characters of a three-character name, matches the words that contain it.
- **Ruby & Emphasis Marks**: Both the base words and the annotations of `[文字]{注音}` / `[文字]^(zhùyīn)` ruby runs are indexed, and `[文字]{.}` emphasis marks unwrap cleanly while fenced and inline code spans stay untouched.
- **CJK Segmentation**: Vendored `jieba` segments mixed Chinese and English prose with domain-specific technical symbol preservation (e.g. `C++`, `C#`, `.NET`, `Google+`, `TCP/IP`).

#### 4. Ranking Algorithm & Scoring Weights

Client-side ranking in `search.js` combines BM25-style IDF with multi-field coordinate boosting:

1. **Smoothed BM25-IDF**: Rare, discriminative keywords (e.g. error codes, specific APIs) receive significantly higher base scores than pervasive words:
   $$\text{IDF} = \max\left(0.6, \ln\left(1 + \frac{N - \text{df} + 0.5}{\text{df} + 0.5}\right)\right)$$
2. **Multi-Field Boosting**:
   - **Exact Title Match**: `+120` pts
   - **Title Consecutive Phrase**: `+60` pts
   - **Tag Consecutive Phrase**: `+45` pts
   - **Summary Phrase Match**: `+25` pts
   - **Token in Title**: `+18` pts (extra `+6` pts if at title start)
   - **Token in Tag**: `+12` pts
   - **Token in Body**: Base IDF score (`~0.6` to `8` pts)
3. **Coordinate Coverage Bonus**: When querying multiple terms, documents matching all terms receive `+35` pts and are multiplied by `(0.5 + 0.5 * coverage)`.
4. **Outdated Demotion**: Documents marked `deprecated` receive a `0.25x` score multiplier.
5. **Tie-Breaking**: Matches with equal scores rank newer posts first.

#### 5. Search & Indexing Controls (Front Matter)

Control per-post visibility and ranking via TOML/YAML front matter:

```toml
+++
title = "FreeBSD Kernel Debugging"
date = 2026-09-21T00:00:00-07:00
description = "Practical guide to analyzing kernel crash dumps with kgdb"
tags = ["FreeBSD", "Kernel", "Debugging"]

# Search Controls
deprecated = false   # Set true to demote (0.25x score) and show [Deprecated] badge
searchHidden = false # Set true to exclude from on-site search (search engines unaffected)
noindex = false      # Set true to hide from search engines, on-site search, and sitemap.xml
+++
```

### Social Sharing & Comments

#### Opt-In Share Bar & Text-Selection Sharing

Enable the share bar at the end of each article and the optional popover for sharing selected text:

```toml
[params.share]
  enable = true
  # Optional: choose targets and display order (defaults to all 11 below)
  networks = ["facebook", "x", "threads", "reddit", "linkedin", "bluesky", "telegram", "weibo", "email", "copy", "native"]
  # Optional: drop targets from the effective list (case-insensitive)
  exclude = []
  # Optional: set false to hide "native" on desktop when network links exist
  desktopNative = true
  # Optional: offer to share selected text inside the article body
  selection = true
```

To hide both on a specific page or section, set `share = false` in front matter or via `[[cascade]]`.

Supported targets:

| Identifier | Type | Text-selection popover | Notes |
| --- | --- | --- | --- |
| `facebook` | Link | No | Endpoint accepts a URL only and reads Open Graph tags |
| `x` | Link | Yes | Quotes truncated to 180 characters |
| `threads` | Link | Yes | Plain intent URL |
| `reddit` | Link | Yes | Uses the quote or page title as submission title |
| `linkedin` | Link | No | Endpoint accepts a URL only and reads Open Graph tags |
| `bluesky` | Link | Yes | Sends quote and URL in the compose text |
| `telegram` | Link | Yes | Plain share URL |
| `weibo` | Link | Yes | Localized label in CJK locales |
| `email` | `mailto:` link | Yes | Spaces encoded as `%20` for mail client compatibility |
| `copy` | Button | Yes | Copies permalink (or quote + permalink) with feedback |
| `native` | Button | Yes | Opens `navigator.share` where supported |

Design and accessibility details:

- **Zero third-party scripts**: Every network target is a plain link to that service's share page; no external SDK, tracking pixel, or CSP exception is added.
- **Compile-time tree-shaking**: `assets/js/modules/share.js` is bundled into `main.js` behind the `__CHAOS_SHARE__` `js.Build` define, so sites with sharing disabled ship `0 B` of share JavaScript.
- **Single Tab stop**: Both `.post-share` and `.selection-share` use `role="toolbar"` with `focusgroup="toolbar wrap"` and a roving-tabindex fallback (`ArrowLeft`/`ArrowRight`, `Home`/`End`, RTL-aware) for browsers without native `focusgroup`.
- **Feedback & modes**: Copy actions announce status via an `aria-live` region and show a brief bubble without shifting `aria-label`; animations honor `prefers-reduced-motion`; icons respect `forced-colors: active`; both toolbars are omitted in print.
- **Responsive `native` handling**: On touch-primary screens (`(hover: none) and (pointer: coarse)`) where `navigator.share` is available, per-network links are replaced by `native` (keeping `copy` if enabled, and falling back to the full list when unsupported). On desktop, `native` is shown wherever `navigator.share` exists unless `desktopNative = false` is set. When no per-network links are configured, `native` appears wherever `navigator.share` is available.

#### Remark42 Comments & Per-Page Opt-Out

Configure `[params]` `remarkURL`, `remarkSiteId`, `remarkLocale`, and `remarkNoFooter` to embed self-hosted [Remark42](https://remark42.com/) comments. Set `comments = false` in front matter (or via `[[cascade]]`) to disable comments on a page; doing so removes:

- the Remark42 widget at the bottom of the page,
- the "join the discussion" link on list-page summary cards,
- the item's `<comments>` element in RSS,
- the Remark42 footer attribution and `<link rel="preconnect">` hint, and
- the discussion invitation in the print footer QR caption.

When `remarkURL` is set, Chaos also builds a minified, un-fingerprinted stylesheet at `/css/remark42.css` derived directly from `assets/css/tokens.css`, `assets/css/syntax.css`, `bodyFont`, and `[params.webfonts]`, ready to serve as Remark42's `/web/custom.css`. When `[params.webfonts]` is disabled, no `@font-face` or `url()` rules are emitted, so Remark42's default `font-src 'none'` CSP works unchanged. When `[params.webfonts]` is enabled, absolute `@font-face` URLs are included for the site's active fonts; allow the site origin in Remark42's `font-src` CSP header on `/web/iframe.html` and serve `.woff2` files with `Access-Control-Allow-Origin` pointing at the Remark42 origin (or `"*"`).

Example nginx configuration when the blog and Remark42 share the same host (adjust paths, upstream address, and domains to match your setup):

```nginx
# In the remark.example.com server block
location = /web/custom.css {
    alias /var/www/blog.example.com/css/remark42.css;
    default_type text/css;
    etag on;
    expires off;
    add_header Cache-Control "public, max-age=0, must-revalidate" always;
    add_header X-Content-Type-Options "nosniff" always;
}

# Only needed when [params.webfonts] is enabled.
# Tighten img-src to 'self' if EXT_IMG_PROXY is enabled on Remark42.
location = /web/iframe.html {
    proxy_redirect          off;
    proxy_set_header        X-Real-IP $remote_addr;
    proxy_set_header        X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header        X-Forwarded-Proto $scheme;
    proxy_set_header        Host $http_host;
    proxy_pass              http://127.0.0.1:8080/web/iframe.html;

    expires off;
    proxy_hide_header Content-Security-Policy;
    add_header Content-Security-Policy "default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'; frame-src 'self' mailto:; img-src *; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' https://blog.example.com; object-src 'none'; frame-ancestors 'self' https://*.example.com;" always;
}

# Let Remark42's own no-cache + ETag headers handle revalidation (avoid expires max)
location /web/ {
    proxy_redirect          off;
    proxy_set_header        X-Real-IP $remote_addr;
    proxy_set_header        X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header        X-Forwarded-Proto $scheme;
    proxy_set_header        Host $http_host;
    proxy_pass              http://127.0.0.1:8080/web/;

    expires off;
}

# In the blog.example.com server block
# Hide the internal stylesheet on the blog origin (Remark42 reads it from disk via alias)
location = /css/remark42.css {
    return 404;
}

# Only needed when [params.webfonts] is enabled.
# To restrict CORS to Remark42 only, replace "*" with "https://remark.example.com"
# and add `add_header Vary "Origin" always;`.
location ^~ /_fonts/ {
    expires off;
    add_header Cache-Control "public, max-age=31536000, immutable" always;

    location ~* \.woff2$ {
        add_header Access-Control-Allow-Origin "*" always;
    }
}

location ~* ^/_3p/.*\.woff2$ {
    expires off;
    add_header Cache-Control "public, max-age=31536000, immutable" always;
    add_header Access-Control-Allow-Origin "*" always;
}
```

> **Note:** In nginx, defining `add_header` inside a `location` overrides inherited server-level headers (such as `Strict-Transport-Security`) unless `add_header_inherit merge;` is enabled or those headers are repeated inside the location block. If the blog and Remark42 run on different hosts, sync `css/remark42.css` to the Remark42 host (or proxy it from the blog origin) and omit the `return 404;` rule if proxying.

## Design System & Aesthetics

Chaos draws inspiration from Japanese editorial minimalism and traditional papercraft (*Washi* / 和紙), blending Eastern understatement with the crisp typography demanded by in-depth systems engineering essays.

### Color Palette (和色 *Wairo*)

Accents and ink use traditional colours at the values published in
[和色大辞典](https://www.colordic.org/w). Sources disagree on many of these
colours (墨 alone ranges from `#1C1C1C` to `#595857`), so that one reference
is used throughout, and a colour tuned away from it drops the name. Quiet
grounds, whose lightness must land on a contrast tier, are tints described
by what they derive from.

| Role | Light | Dark |
| :--- | :--- | :--- |
| Page / floating surface | 生成り色 `#FBFAF5` / 白 `#FFFFFF` | `#151514` / `#1B1B19` |
| Headings | 暗黒色 `#16160E` | 白鼠 `#DCDDDD` |
| Body / secondary text | 黒 `#2B2B2B` / 墨 `#595857` | `#CFCFCE` / `#989896` |
| Primary accent / hover | 蘇芳 `#9E3D3F` / 葡萄茶 `#6C2C2F` | 退紅 `#D69090` / 薄柿 `#D4ACAD` |
| Blue accent and links / hover | 藍色 `#165E83` / 紺色 `#223A70` | 浅縹 `#84B9CB` / 秘色色 `#ABCED8` |
| Active and hover ground | 練色 `#EDE4CD` | `#252320` |
| Quote, panel and chrome ground | `#F5F2EB` (tint toward 練色) | `#1F1E1C` |
| Panel label and embed header band | `#EEEAE0` (the same tint, a step deeper) | `#292825` |
| Table header | 黒 bar, 生成り色 text | `#2D2C28` bar, 白鼠 text |
| Callout inks | 藍色, 千歳緑, 柿茶, 蘇芳, 菖蒲色 | 浅縹, 薄青, 伽羅色, 退紅, 藤紫 |
| Callout grounds | 月白, tint, tint, 薄桜, tint | tints |
| Code variable slot / modified underline | `#E6E6E6` with 墨 / 蘇芳 | `#262626` with `#989896` / 退紅 |
| Highlight | 山吹色 at 25% | 山吹色 at 16% |

Dark mode keeps the roles rather than inverting the values: a deep,
near-neutral charcoal page that does not glow at night, grey rather than white
ink, and each accent swapped
for a paler colour of the same family (蘇芳 → 退紅, 藍 → 浅縹). The dark
accents and callout inks share one lightness band, so none glares over the
others. Tinted grounds share one tier per mode, about 1.07:1 against the
page in light mode and 1.10:1 in dark; code sits at the same or one step
above in light mode and just under the tier in dark, and the dark table header
at 1.31:1. Every text colour clears 4.5:1 on each ground it is used on.

### Shapes and hierarchy

- Content cards (quotes, callouts, embeds), sidebar panels and the search dialog
  share `--radius-card` (8px). Controls use 4–6px corners; edge-to-edge mobile
  drawers stay square. `--radius` remains an alias for the card radius.
- Edges are made by blocks of ground, not by lines. Quotes, callouts, embeds,
  sidebar panels and buttons sit on a quiet tinted ground with no hairline
  around them; `--surface` is kept for what floats above the page (the search
  dialog, the mobile menu) and for input fields. A block's heading is a band
  of a deeper ground, `--ground-head`, across its full width, like the title
  slip on a book cover: the labels of the table of contents and the sidebar
  panels, the first capping the panel and the rest dividing it, and the
  source row of an X embed. The lines that remain are structure, not frames:
  the table grid and the bottom edge of the sticky header. Forced-colour mode
  drops the grounds, so each of these blocks takes a system-colour border
  there.
- Quotes and callouts use quiet tinted grounds without accent rails. Callouts
  retain explicit titles and icons, with matching coloured headings; colour is
  not the only indication of meaning. The feed uses the same treatment.
- Code blocks, including plain preformatted text, keep rectangular neutral
  grounds. Inline code remains unboxed. Syntax colours are tuned separately for
  legibility, including highlighted lines. Both modes share font weights and
  styles; changing the colour scheme must not change the code typography.
- Article lists remain separated by whitespace; a list entry does not need a
  box merely because cards elsewhere are rounded. Tables retain their grid.
- Search uses tinted input and footer areas, an open results area and filled
  selection states rather than separator rules or outlined badges. Focus
  outlines remain visible; forced-colour mode restores essential boundaries.
- Sticky headers are frosted glass: the page ground at 82% over a 16px
  backdrop blur, so scrolling content shows through faintly. Over the page's
  own grounds the header text keeps its contrast; a strongly contrasting image
  passing underneath can take secondary text below 4.5:1 until it scrolls on.
  Shadows are reserved for floating controls and overlays.

### Accessibility

Target WCAG AA: normal text at least 4.5:1, and essential graphical indicators
at least 3:1. Decorative card boundaries can remain subtle. Prose links retain
underlines, keyboard focus has a visible outline, and reduced-motion preferences
suppress transitions. Avoid lowering text opacity to create hierarchy: use the
secondary-text token instead. Token checks do not replace keyboard, zoom,
screen-reader and cross-browser testing of the rendered pages.

## Customization

### Syntax Highlighting

Code is coloured by role — keyword, string, constant, function, variable,
tag, comment — following GitHub's grouping and staying near its hues, so code
reads as it does on github.com, but in traditional colours:

| Role | Light | Dark |
| :--- | :--- | :--- |
| Keyword, operator, `#include` | 紅海老茶 `#A73836` | 紅梅色 `#F2A0A1` |
| String, included file | 紺青 `#192F60` | 白群 `#83CCD2` |
| Constant, number, escape | 瑠璃色 `#1E50A2` | 勿忘草色 `#89C3EB` |
| Function, builtin, attribute | 菖蒲色 `#674196` | 薄葡萄 `#C0A2C7` |
| Variable, class, entity | 唐茶 `#783C1D` | 飴色 `#DEB068` |
| Markup tag | 千歳緑 `#316745` | 柳色 `#A8C97F` |
| Comment, line number | 墨 `#595857` | `#989896` |

Highlighted lines take a 山吹色 wash, as `<mark>` does, and hovered rows in
numbered blocks take `--code-line-hover` across both the hanging line number
and the code column. The dark inks share one lightness band at lower chroma
than GitHub Dark's, which is what keeps them from glaring. The roles are
`--syntax-*` properties in `tokens.css`, and `syntax.css` maps Chroma's token
classes onto them: override a role to recolour code, not the classes. After
upgrading Hugo, follow `assets/css/syntax-upgrade.md` and run
`tools/check_chroma.py`.

Chroma must emit classes rather than inline styles:

```toml
[markup.highlight]
  noClasses = false
```

### Custom Layouts

Override any template by creating the same file path in your site's `layouts/` directory:

```
your-site/
└── layouts/
    ├── _default/
    │   └── single.html           # Override single page template
    └── partials/
        └── footer.html           # Override footer
```

### Custom CSS

The theme's stylesheets are in cascade layers (`chaos.reset`, `chaos.tokens`,
`chaos.base`, `chaos.syntax`, `chaos.components`), and unlayered CSS beats any
layer. A stylesheet your site adds after the theme's (for example from an
overridden `layouts/_partials/head.html`) therefore wins with a plain selector
-- no `!important`, no matching the theme's specificity. To change a colour,
redefine its custom property from `tokens.css` on `:root` (or `html.dark`).

## Output Formats

The theme provides multiple output formats:

- **HTML**: Standard web pages
- **ATOM**: Feed with XSLT stylesheet
- **RSS**: RSS 2.0 feed
- **Sitemap**: XML sitemap with XSLT
- **Redirects**: Redirect mapping for aliases
- **Security.txt**: RFC 9116 security vulnerability disclosure metadata (`/.well-known/security.txt`)
- **LLMS**: Opt-in `/llms.txt` Markdown site outline following `llmstxt.org` (add `"LLMS"` to `[outputs] home`; optionally cap entries with `[params.llms] limit`)

Configure in `config.toml`:

```toml
[outputs]
  home = ["HTML", "ATOM", "RSS", "SECURITY"]

[params.security]
  enable = true
  contact = "mailto:security@example.com"
  languages = "zh, en"
```

### Readable XML in a Post-XSLT Browser

The feeds and the sitemap carry an `<?xml-stylesheet?>` instruction, which is
what makes `feed.xsl` and `sitemap.xsl` render them as readable pages rather
than raw XML. Browsers are removing the XSLT engine behind that: Chrome stops
running XSLT on stable in 158 (November 2026) and removes it in 176, and
Firefox and WebKit have signalled the same.

The theme keeps them readable by two routes, chosen by what each document is
allowed to contain:

- **The feeds** (`atom.xml`, `index.xml`) load
  [polyxslt](https://github.com/delphij/polyxslt) through an XHTML `<script>`
  element. A browser without XSLT still runs that script, and polyxslt
  applies `feed.xsl` in its place. A browser that still has XSLT never
  requests it. That is the browser's doing, not a check in polyxslt: once
  it sees `<?xml-stylesheet?>` ahead of the root element, the feed's own
  elements never enter a live document. Blink and WebKit stop building the
  document there; Gecko builds the tree detached and hands it to the XSLT
  processor. So the script never runs, not even when the transform fails.
  The output of `feed.xsl` does not include the element either. Feed readers
  ignore it as a foreign extension element. Nothing is needed on the server.
- **The sitemap** has to stay a plain sitemaps.org document, so it cannot
  carry a script. It gets a static HTML companion rendered at build time by
  `tools/render_xsl_companions.sh`, which the server hands to browsers.

Run the post-build step after `hugo`, on the built site:

```bash
hugo --minify
sh themes/chaos/tools/post_build.sh public
```

`post_build.sh` is the only entry point a site's build script needs: it runs
the theme's post-build steps in the order they require, so a step added later
reaches every site without each one editing its own build script. Today that
is `strip_xsl_space.sh` followed by `render_xsl_companions.sh`; both are
idempotent and either can still be run on its own.

`strip_xsl_space.sh` removes the whitespace Hugo's minifier cannot: it has no
minifier for `application/xslt+xml`, and routing the stylesheet through the XML
one instead silently trims text nodes that have content, which in XSLT destroys
`<xsl:text> </xsl:text>` -- the only way to emit a literal space. The script
strips whitespace-only text nodes and nothing else, through `xsl:strip-space`,
which is what an XSLT processor already does with a stylesheet when it loads
one, so the rendered output is unchanged. About 11% off each stylesheet.

For every XML output carrying an `<?xml-stylesheet?>` instruction it runs that
stylesheet with `xsltproc` and writes the result beside the XML, e.g.
`public/sitemap.xml.html`. Nothing needs to list which outputs exist: the
documents name their own stylesheets, and a document that loads polyxslt is
recognised by its `<script>` element and skipped (any companion an earlier
build left for it is removed). Requires `xsltproc` (macOS ships it; FreeBSD
`textproc/libxslt`, Debian `xsltproc`).

The server then serves the companion to browser navigations and the untouched
XML to everything else, so `/sitemap.xml` stays one URL that is readable to
people and unchanged for crawlers. In nginx:

```nginx
map $http_sec_fetch_dest $xslc_nav { default ""; document ".html"; }

location ~ \.xml$ {
    add_header Vary "Sec-Fetch-Dest";
    try_files $uri$xslc_nav $uri =404;
}
```

`Sec-Fetch-Dest` is added by the browser's own network stack, cannot be forged
by page script, and is absent from every non-browser HTTP client, so robots
never reach the HTML branch. (A second `map` on `$http_user_agent` can force
anything self-identifying as a robot back to the XML, for the case of a crawler
that renders through a headless browser.) The second `try_files` candidate is
the XML itself: a document without a companion -- the feeds, or anything when
the render step never ran -- is served as is. The block can therefore match
every `.xml`; a site that wants the `Vary` header only where it matters can
narrow it to `location = /sitemap.xml`.

Note that an `add_header` in this block suppresses any `add_header` inherited
from `server{}`, so repeat the site's other headers there if it has any.

Either way the `.xsl` file stays the single source of truth: the companion is
rendered from it and polyxslt runs it, so there is no second copy of the design
to drift out of step.

## Printing

The theme provides optimized print output for articles, ensuring a clean and readable experience:

- **Print-Friendly Layout**: Automatically hides navigation, interactive elements, and other non-essential components, and keeps desktop prose layout (`768px` mobile breakpoints apply to screen only).
- **Notes**: The article's Markdown footnotes and its cross-page links (both external links and links to other pages on the site, leaving same-page `#anchor` links unmarked) are numbered as one sequence, in the order they appear, and listed together under "Notes" after the text and before the tags, with note numbers hanging in the left margin. A footnote's note is its text; a link's note is its clickable URL in `--font-mono` (with standard-port `https://` and bare-origin `/` stripped from the visible text), and a link inside a footnote has its URL set in brackets after it rather than a note of its own. Each mark in the text links to its note and each note links back, which an exported PDF keeps. Only the printout changes: on screen the footnotes stay as written.
- **Permalink QR Code**: A printed article ends with its permalink as a build-time QR code (inlined as a base64 PNG data URI, so screen loads make no extra requests and first print never races a fetch) and clickable URL alongside the site's title.
- **Smart Code Block Wrapping & Pagination**: Code blocks wrap long lines instead of clipping, hang per-row line numbers in the left margin, keep blocks shorter than 14 lines together on one page, and break longer blocks naturally across pages with minimum 7 lines on each side.
- **Light-Mode Colours**: Code and Mermaid diagrams print in light-mode colours whatever mode the reader is in, all meeting WCAG AA.
- **Optimized Typography**: Adjusts font sizes, line spacing, and page breaks for optimal readability on paper.

## Mobile Navigation

On screens ≤768px, the navigation menu automatically switches to a hamburger menu:

- **Floating Surface**: Elevated `--surface` drawer beneath the frosted-glass sticky header
- **Overlay Design**: Menu floats over content instead of pushing it down
- **Smart Interactions**:
  - Click hamburger icon (☰) to toggle menu
  - Click outside or on a link to close
  - Press Escape key to close
- **Accessibility**: Full keyboard navigation with focus management

The menu includes all configured navigation items, plus the RSS/Atom feed link when `showHeaderFeed` is enabled (default `true` in 1.x; planned to default to `false` in 2.0).

## Table of Contents

Article pages automatically display a table of contents when the content has sufficient headings (h2, h3, h4):

- **Desktop (≥1360px)**: Sticky sidebar on the right side
  - Remains visible while scrolling with a pure-CSS 2px reading-progress hairline and vertical scroll edge fades
  - Shows active section highlighting
  - Article width: 780px (`--content-width`) alongside a 280px TOC sidebar
  - Centered single column when TOC is absent

- **Tablet/Mobile (<1360px)**: Reading-progress pill and bottom sheet
  - Article width: up to 780px (`--content-width`) centered in the viewport
  - Circular reading-progress pill in the bottom-right corner
  - Click to open/close a full-width bottom sheet (`dialog` ARIA roles, 44px close target, focus management, and reduced-motion fallbacks)
  - Close by tapping outside, selecting a link, pressing Escape, or clicking the close button

**Active Section Highlighting**:
- Uses Intersection Observer API for efficient scroll tracking
- Current section highlighted in primary color
- Smooth transitions between sections

**Accessibility**:
- Full keyboard navigation support
- ARIA labels and states
- Focus management on open/close
- Screen reader compatible

## Internationalization

The theme includes translations for:
- English (en-US)
- Simplified Chinese (zh-CN)
- Traditional Chinese (zh-TW)
- Japanese (ja-JP)
- Korean (ko-KR)

Add custom translations in `i18n/` directory:

```toml
# i18n/en-US.toml
[readMore]
other = "Read more"

[joinDiscussion]
other = "Join the discussion"
```

## Performance

The theme is optimized for performance with modern best practices:

### Page Load & Navigation
- **Instant Prerendering**: Integrates W3C Speculation Rules API for native 0ms background prerendering, with seamless fallback to [instant.page](https://instant.page/) 5.2.0 on older browsers
- **View Transitions**: Native cross-document view transitions (`@view-transition { navigation: auto; }`) for smooth app-like page transitions without JavaScript router overhead
- **Minimal JavaScript**: Small vanilla ES module baseline covering theme switching, mobile menu, code and section-link copy, TOC scrollspy, and print reference formatting. Optional modules (client-side search, interactive code parameters, on-demand Mermaid) load independently only when enabled or needed
- **Partial Caching**: Static head assets and footer cached per language for faster rendering (the header renders per page so its menu marks the current entry)
- **Preconnect Links**: Early connection to external services (comment server)


### CSS Performance
- **Shared Prose & Chrome Rules**: `prose/base.css` and `chrome.css` serve both the site and the XSLT-rendered feed and sitemap; `feed.xsl` adds the prose extension sheets (`prose/*.css`), while `sitemap.xsl` leaves them out instead of inlining unused article styles
- **CSS Containment**: Applied to isolated components (`.toc`, `.alert`) for optimized rendering
- **Specific Transitions**: Only animates properties that change (not `transition: all`)
- **Modern Viewport Units**: Uses `dvh` (dynamic viewport height) for mobile-friendly layouts
- **CSS Variables**: Centralized theming tokens for consistency and maintainability
- **Production Build**: Minified and fingerprinted with Subresource Integrity (SRI)

### JavaScript Optimization
- **Cached DOM References**: Query elements once at initialization, reuse throughout
- **Modern DOM Methods**: Uses `replaceChildren()` and `append()` for batch operations
- **Optimized Intersection Observer**: Tracks current active element, reduces DOM operations by ~80%
- **Consolidated Event Listeners**: Single handlers for click-outside and Escape key events
- **Helper Functions**: DRY patterns with reusable utilities (`setupOverlayToggle`, `checkMediaQuery`)
- **Speculation Rules Scoping**: Prerendering rules are cleanly scoped via `relURL` (supporting subpath baseURL deployments), with an `instant.page` fallback for older browsers

### Content Delivery
- **Lazy Loading**: Images load on-demand with `async` decoding
- **WebP Conversion**: Automatic WebP `srcset` generation for page-bundle images (animated GIFs preserved)
- **Responsive Images**: Multiple resolutions and DPR variants; bundle images include explicit dimensions to prevent CLS
- **Universal Image Fallback**: Seamless fallback for static and non-bundle images with native lazy loading
- **Layout Stability**: Proper content width constraints prevent layout shifts from long code blocks

### SEO & Metadata Architecture
- **Mobile Viewport Compliance**: Strict `<meta name="viewport" content="width=device-width, initial-scale=1">` standards
- **Clean 404 Pages**: Automatic suppression of canonical links on 404 status pages to avoid search crawler confusion
- **Multilingual hreflang & x-default**: Seamless cross-language discovery cluster for translated articles, pointing `x-default` consistently to the default content language
- **W3C-Compliant XML Sitemap**: Namespaced with `xmlns:xhtml` and multilingual alternate links
- **Rich Structured Data**: Complete Schema.org JSON-LD (WebSite, BlogPosting, BreadcrumbList) with full publisher and author metadata
- **Standardized Social Cards**: OpenGraph `og:locale` normalized to `language_TERRITORY`, with primary card `og:image:alt` and `twitter:image:alt`

### Interaction Performance
- **Efficient Animations**: Hardware-accelerated backdrop-filter for glass effects
- **Smart Scroll Tracking**: Intersection Observer API instead of scroll events for TOC
- **Reduced Motion Support**: Respects `prefers-reduced-motion` for accessibility

## Browser Support

The theme targets [Baseline Widely Available](https://web.dev/baseline): web
platform features that have worked in every major engine for at least 30
months. As of late 2026 that is roughly **Chrome/Edge 126+, Firefox 127+ and
Safari/iOS 17.5+**. The floor moves with the calendar, not with a pinned
browser list.

- **Widely available features are used without fallbacks** when doing so buys
  something real (less code, simpler CSS, better behaviour). Browsers below the
  floor are not broken on purpose, but they are not preserved at a cost either.
- **Newer features are progressive enhancements only**: the page must work
  without them (e.g. view transitions, Speculation Rules with the instant.page
  fallback, `text-wrap`, CJK `text-autospace`).
- **JavaScript syntax** is lowered by esbuild to `es2024`, set in
  `layouts/_partials/foot/script.html`. Runtime APIs are not polyfilled and are
  held to the same Baseline rule.

**Known Limitations:**
- Chrome/Edge: for longer multi-base inline formulas that break internally across lines, Blink may still break between the final `.katex-base` (`inline-block`) and trailing CJK punctuation despite `U+2060`. Short inline formulas (single-base, or 2-base up to 10 visible characters) are bound with `.math-bind` and work across Chrome, Safari, and Firefox.

## Accessibility

**WCAG 2.1 AA Compliant:**
- Semantic HTML5 elements (`<nav>`, `<article>`, `<button>`, `<aside>`, `<dialog>`)
- ARIA labels, landmarks, and states (`aria-label`, `aria-expanded`, `aria-current`, ARIA 1.2 combobox/listbox search modal with live-region result announcements)
- Full keyboard navigation:
  - Tab/Shift+Tab for navigation (code blocks join the Tab order only when horizontally overflowing; heading copy anchors reveal on keyboard focus)
  - Escape key closes mobile menu, TOC overlay, and search dialog
  - Focus returns to trigger button on close
- Focus indicators on all interactive elements, with `forced-colors` boundaries
- Alt text on all images
- Color contrast exceeds WCAG AA standards
- Screen reader compatible

## Development

### Commands

```bash
# Development server with drafts
hugo server -D

# Production-like preview
hugo server

# Build with verbose output
hugo --verbose

# Production build
hugo --gc --minify

# Preview the theme itself using the bundled example site
hugo server --source exampleSite
```

### Project Structure

```
themes/chaos/
├── archetypes/              # Content templates
├── assets/
│   ├── css/                 # Source CSS files
│   └── js/                  # Source JavaScript
├── exampleSite/             # Demo site (hugo server --source exampleSite)
├── i18n/                    # Translation files
├── images/                  # Theme screenshots
├── layouts/
│   ├── _default/            # Default templates
│   ├── _markup/             # Markdown render hooks
│   ├── _partials/           # Reusable components
│   └── _shortcodes/         # Content shortcodes
├── static/
│   └── _3p/                 # Third-party dependencies
│       └── katex/           # KaTeX for math rendering
├── tools/                   # Build steps, content tooling, checks (below)
├── go.mod                   # Hugo Module definition
└── hugo.toml                # Theme defaults and minimum Hugo version
```

`assets/js/` holds one entry point per thing the browser loads: `main.js`,
which imports the feature modules in `assets/js/modules/`, plus `search.js`,
`code-vars.js`, `mermaid.js` and `load-more.js`, each loaded only on pages that need it.

### `tools/`

Three kinds of script live here, and the difference matters when wiring up a
site's build.

**Build steps.** A site's build script runs these, and parts of the theme do
not work without them:

- `build_search_index.py` — the offline search index, without which the search
  dialog has nothing to read (see *Client-Side Full-Text Search* above)
- `fetch_webfonts.py` — optional, only needed when `[params.webfonts] enable = true`
  is set in site config. Run it **before `hugo`** so `static/_fonts/` and
  `assets/_fonts/` (including `manifest.json`) are ready before Hugo builds
  fingerprinted `font.css` sheets and `/_fonts/` license/directory `index.html`
  pages (via the theme's Content Adapter). Preserves upstream license filenames
  verbatim (`ARPHICPL.TXT`, `LICENSE.txt`) and embeds a dated per-file
  modification notice in OpenType `nameID 10` of every `.woff2` slice. Verified
  slices skip offline with stdlib-only Python; upstream archives are cached with
  SHA-512 verification in `${XDG_CACHE_HOME:-~/.cache}/chaos-webfonts/`
- `post_build.sh` — the single post-build entry point, which runs
  `strip_xsl_space.sh` and `render_xsl_companions.sh` (see *Readable XML in a
  Post-XSLT Browser* above)
- `check.py` — the checks below. Cheap enough to belong in the same build,
  right after `hugo`

**Content tooling**, run by hand while writing rather than by a build:
`fetch_x_embed.py` caches an X embed into `data/x_embeds/`, `auxmark.py`
preprocesses and expands Markdown under git control, and
`generate_default_card.py` renders `exampleSite`'s blueprint social sharing
card and raster favicons.

**Diagnostics and maintenance**, never part of a build: `search_harness.mjs`,
`check_chroma.py` and `take_screenshots.mjs`, below.

`hugo` alone still builds the theme. None of this is a dependency of the
theme's templates — the build steps produce content and post-process output,
and a site that skips them gets a working site with less in it.

#### `check.py`

Covers the classes of mistake Hugo has no opinion about, and
every one of them shipped here at some point without failing a build:

```bash
python3 themes/chaos/tools/check.py --public public

# Check or auto-fix Markdown source rules without building:
python3 themes/chaos/tools/check.py --content content
python3 themes/chaos/tools/check.py --content content --diff
python3 themes/chaos/tools/check.py --content content --fix
```

- the five i18n files define the same keys
- no translated string that nothing renders
- `theme.toml` and `hugo.toml` declare the same minimum Hugo version
- no CJK outside comments, so a five-language theme never falls back to
  Chinese
- no translated UI string inside a URL-typed attribute (`data-*-url-*`)
- no authored script over eight lines left inline in a template, where
  `js.Build` cannot reach it
- no space-indented tag in a built feed, the signature of a template shipping
  its indentation through CDATA (needs `--public`)
- every built `.xsl` parses as XML: their CSS is inlined, and an unescaped
  `&` or `<` in it breaks the page in the browser while Hugo builds happily
  (needs `--public`)
- every page's menu marks that page's own entry as current, and only that one
  — a header rendered once and reused marks the wrong entry everywhere, and
  menu entries configured with `url` instead of `pageRef` mark none at all
  (needs `--public`)
- every search result links a page the build published, by the directory
  name as written, so a miscased link fails even on a case-insensitive file
  system, and an index built for another `baseURL` fails too (needs
  `--public`)
- every published versioned data API file under `/_data/v<N>/` conforms to
  the theme-owned schema contract in `assets/chaos_api.json` (needs `--public`)
- no unparsed `**` (`unparsed-strong`) or math delimiters (`unparsed-math`) in
  rendered prose, and no KaTeX display equations wider than `--max-math-em`
  (`display-math-width`, needs `--public`)
- vertical CJK print invariants (`vertical-invariants`) and rendered
  `.vertical` HTML hygiene (`vertical-html`, needs `--public`)
- `sitemap.xml` / `robots.txt` consistency (`sitemap-robots`) and Schema.org
  JSON-LD validation (`schema-jsonld`, needs `--public`)
- no Markdown link wraps paired CJK punctuation such as `[《title》](url)`
  (`link-wrapped-punct`, needs `--content` or a sibling `content/` of
  `--public`; pass `--diff` to preview or `--fix` to move paired punctuation
  outside the link in place), plus a warning (`link-hanging-punct`) when a
  non-autofixable link opens a block with hanging punctuation

Exit status is 1 on failure, so a build script can stop on it.

#### `check_chroma.py`

Run after upgrading Hugo, or after changing the syntax colours. It compares
`syntax.css` with the token classes the installed Hugo's Chroma emits, and
reports classes that are new and unmapped, gone, or reassigned to another
token, structural classes `prose/code.css` no longer matches, and any `--syntax-*`
ink under 4.5:1 on the code ground, a hovered row, a code-variable slot, or a
highlighted line in either mode:

```bash
python3 themes/chaos/tools/check_chroma.py
```

It needs the `hugo` that builds the site. The procedure around it, including
the visual pass no script replaces, is in `assets/css/syntax-upgrade.md`.

#### `search_harness.mjs`

Runs `assets/js/search.js` against a real index in
a stubbed DOM, to see what a query returns or to check a change against the
version it replaces:

```bash
# What does this query match?
node themes/chaos/tools/search_harness.mjs \
  --index assets/_data/v1/search-index.json --query "some term"

# Did a change to search.js alter any ranking?
git -C themes/chaos show HEAD:assets/js/search.js > /tmp/search-old.js
node themes/chaos/tools/search_harness.mjs \
  --index assets/_data/v1/search-index.json --body assets/_data/v1/search-index-body.json \
  --compare /tmp/search-old.js
```

When the change is to the index format too, the old `search.js` needs an index
from the old `build_search_index.py`: pass it as `--old-index` and `--old-body`.

With no `--query`, queries are derived from the index itself, sampled across
the frequency range plus a multi-token query, a single character and one
string that matches nothing — so nothing about any particular site is baked
in. Pass `--body` when comparing: the core index alone matches so little that
most queries return a single result, and a single result cannot show a change
in ranking. The tool says so when that happens rather than reporting a
reassuring "identical".

#### `take_screenshots.mjs`

Retakes the specimen images from `exampleSite`: `images/screenshot.png` (the
home page, light), `images/tn.png` (the same view at 900×600) and
`images/screenshot-dark.png` (the KaTeX post, dark). Run it after a visible
change, so the screenshots on themes.gohugo.io show the theme as it is:

```bash
node themes/chaos/tools/take_screenshots.mjs [--chrome /path/to/chrome]
```

It builds the example site with `hugo` into a temporary directory, serves it
on a loopback port, and drives headless Chrome over the DevTools Protocol with
Node's built-in WebSocket -- no npm packages. Chrome is found from `--chrome`,
then `$CHROME_BIN`, then the usual macOS locations and names on `$PATH`.

#### `test_browser.mjs`

Runs a cross-browser regression suite against `exampleSite` (viewport ×
light/dark matrix, XSLT feed/sitemap, search, `code_vars`, Mermaid dark
re-render, narrow modal TOC focus handoff, tabs sync, footnote popovers,
ruby loupe, lightbox, vertical typesetting, and print styles) using Node's built-in
`WebSocket` and `fetch` — no npm packages:

```bash
node themes/chaos/tools/test_browser.mjs [--browsers chrome,firefox,safari] [--screenshots dir]
```

Auto-detects installed browsers (using Safari Technology Preview's
`safaridriver` on macOS and Firefox's built-in WebDriver BiDi).

`search_harness.mjs`, `test_vertical.mjs` (a CDP vertical typesetting
regression harness), `test_browser.mjs`, and `take_screenshots.mjs` are the
things here that need Node, and no site build should run any of them.

## Dependencies

### Included (Vendored)

All dependencies are vendored in `static/_3p/` and `tools/vendor/` to ensure reliability and privacy:

- **KaTeX 0.19.1**: Mathematical typesetting for scientific content
- **instant.page 5.2.0**: Link prefetching for near-instant page transitions
- **Mermaid 13.0.0**: Diagram and flowchart generation from text
- **Noto Sans Mono 2.014** (SIL Open Font License 1.1): Monospace font subset for code blocks, dates, reading-stats digits, and print URLs in default `sans` mode
- **STIX Two Text 2.13b171** (SIL Open Font License 1.1): Variable Roman and Italic Latin/Pinyin serif subsets for optional `bodyFont = "serif"` mode
- **IBM Plex Mono 2.5.0** (SIL Open Font License 1.1, verbatim official Latin1 split): Humanist slab-accented monospace subsets paired with optional `bodyFont = "serif"` mode
- **polyxslt 1.1.2**: XSLT 1.0 in the browser, so the feeds stay readable once browsers drop native XSLT
- **jieba 0.42.1**: Chinese text segmentation for offline search index generator (in `tools/vendor/jieba/`)
- **OpenCC 1.4.2** (character table only): Traditional to Simplified Chinese characters for the offline search index generator (in `tools/vendor/opencc/`)

### Optional (Self-Hosted CJK Webfonts, `[params.webfonts] enable = true`)

Fetched and sliced into `static/_fonts/` on demand by `tools/fetch_webfonts.py` from pinned SHA-512 descriptors in `assets/data/webfonts.json` (not vendored in Git):

- **Kaiyuan Kai SC 0.0.3** (Arphic Public License 1999): Simplified Chinese KaiTi for copybook grids (`.mizige`) and CJK emphasis (`<em>`)
- **Source Han Serif CN 2.003R** (SIL Open Font License 1.1, Regular 400 + SemiBold 600): Simplified Chinese Songti/Mincho with full vertical OpenType tables (`vert`/`vrt2`/`vhal`/`vkrn`) for vertical CJK blocks (`{.vertical}`) and optional `bodyFont = "serif"` mode

### No External Dependencies

- No npm packages required
- No JavaScript frameworks
- No external CDNs (except optional comment system)
- No build tools beyond Hugo for the site itself; two optional helpers run on the built output (`python3` for the search index, `xsltproc` for the sitemap companion)
- All assets self-hosted for performance and privacy

## Contributing

Contributions are welcome! Please follow these guidelines:

1. Follow the existing code style (2-space indentation for HTML/TOML)
2. Test changes with `hugo server`
3. Ensure the example site builds cleanly, and the self-checks pass:
   ```bash
   hugo --source exampleSite --destination /tmp/chaos-public \
     --gc --minify --panicOnWarning --printI18nWarnings
   python3 tools/check.py --public /tmp/chaos-public
   ```
   CI runs the same with the minimum and the latest Hugo release.
4. Update documentation for new features, and add an entry to `CHANGELOG.md`
5. Use conventional commit messages (`feat:`, `fix:`, `docs:`, etc.)

## License

Apache 2.0 License - see LICENSE file for details.

## Credits

- Built with [Hugo](https://gohugo.io/)
- Syntax highlighting by [Chroma](https://github.com/alecthomas/chroma)
- Math rendering by [KaTeX](https://katex.org/)
- Instant navigation by [instant.page](https://instant.page/)
- Comment system support for [Remark42](https://remark42.com/)
- Brand share icons from [Simple Icons](https://simpleicons.org/) (CC0)
