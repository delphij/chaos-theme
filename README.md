# Chaos

English | [简体中文](README.zh-CN.md) | [Live Demo](https://delphij.github.io/chaos-theme/)

A minimalist Hugo theme for personal blogs, wikis, and knowledge bases — designed for clarity, performance, and excellent CJK typography support.

| Light | Dark |
| --- | --- |
| ![Chaos theme homepage in light mode](https://raw.githubusercontent.com/delphij/chaos-theme/main/images/screenshot.png) | ![Chaos theme article page in dark mode, with KaTeX math and table of contents](https://raw.githubusercontent.com/delphij/chaos-theme/main/images/screenshot-dark.png) |

Screenshots are taken from the bundled [example site](#example-site).

## Features

- **Performance-focused**: Lightweight with minimal dependencies, no JavaScript frameworks
- **Blog & Wiki / Reference Modes**: Supports chronological blog feeds with optional `loadMore = true` on-demand pagination, mixed list views with explicit article descriptions (`listStyle = "list"`), and compact directory-style wikis or cheatsheets (`listStyle = "index"`, `alwaysShowLastmod`, `showRevisionCount`, `postDate = "footer"`, auto-titled internal links `[](/path/)`, opt-in build-time backlinks `showBacklinks`, collapsible `[!DETAILS]` blocks, interactive `code_vars`, locally persisted task lists, and opt-in `/llms.txt`)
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
publishes the example site to [GitHub Pages](https://delphij.github.io/chaos-theme/), where the [component specimen](https://delphij.github.io/chaos-theme/posts/specimen/), [typography specimen](https://delphij.github.io/chaos-theme/posts/typography-specimen/), and feature demos (written in Chinese) can be explored live or compared with a local build.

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

## Documentation

| Guide | Contents |
| :--- | :--- |
| [Configuration & Customization](docs/configuration.md) | `[params]`, front matter, taxonomies, custom CSS/layouts, output formats & post-XSLT XML, i18n |
| [Typography & Markdown Extensions](docs/typography-and-syntax.md) | KaTeX, ruby/loupe & emphasis dots, swatches/markers, alerts, code/Mermaid/`code_vars`, vertical CJK, dialogue, bilingual/axis, mizige, tables/footnotes, print, TOC |
| [Search, Sharing, Comments & Embeds](docs/integrations.md) | Two-tier offline full-text search, opt-in share bar & selection popover, Remark42 + `/css/remark42.css` + nginx CSP, YouTube, cached X & `place` location links |
| [Design System, Architecture & Tooling](docs/development-and-tools.md) | *Wairo* color palette, performance, WCAG 2.1 AA accessibility, project structure, `tools/` (`check.py`, `check_chroma.py`, `search_harness.mjs`, `test_browser.mjs`, `take_screenshots.mjs`), contributing |

A concise Chinese quick-start guide is also available in [README.zh-CN.md](README.zh-CN.md).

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

## License

Apache 2.0 License - see LICENSE file for details.

## Credits

- Built with [Hugo](https://gohugo.io/)
- Syntax highlighting by [Chroma](https://github.com/alecthomas/chroma)
- Math rendering by [KaTeX](https://katex.org/)
- Instant navigation by [instant.page](https://instant.page/)
- Comment system support for [Remark42](https://remark42.com/)
- Brand share icons from [Simple Icons](https://simpleicons.org/) (CC0)
