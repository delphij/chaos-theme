# Configuration & Customization

← Back to [README](../README.md) · [简体中文](../README.zh-CN.md) · [Live Demo](https://delphij.github.io/chaos-theme/)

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
  # Site-wide default: either every date shows HH:MM or none does. By default
  # (omitted or "auto"), times are shown only if the dated pages do not all
  # share one time of day (a site whose front matter gives dates alone).
  # Set true to always show HH:MM, or false to show only YYYY-MM-DD.
  # Individual pages can override this with `showTime: true` or `false` in front matter.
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

  # Checked task list item styling & local persistence (optional)
  # taskListChecked = "none"             # "none" (checkbox only), "muted", or "strikethrough" (override per page with `taskListChecked`, or per list with `{.task-plain}` / `{.task-muted}` / `{.task-strike}`)
  # taskListPersist = true               # Persist task-list deltas locally in localStorage on article pages (default: true; never cookies or URLs; override per page with `taskListPersist`, or per list with `{.task-nopersist}` / `{.task-persist}`)

  # Site typography style (optional; default: "sans")
  # bodyFont = "sans"                    # "sans" (default) or "serif" (STIX Two Text + Source Han Serif SC site-wide, paired with IBM Plex Mono for code/dates while ruby, footnote refs and micro buttons stay sans-serif; overridable per page in front matter)

  # Wiki / reference-site presentation options (optional, disabled by default)
  # postDate = "header"                  # Where to show the creation date (.Date):
                                         # "header" (default): under post titles (.meta) and in compact index/list rows;
                                         # "footer": omit from header/lists and show in .post-footer alongside last-modified;
                                         # "none": hide everywhere.
                                         # ("footer"/"none" also switch build_search_index.py to lastmod;
                                         # deprecated `hidePostDate = true` aliases `postDate = "none"`)
  # hideReadingStats = true              # Omit word count and reading time from posts and summaries
  # alwaysShowLastmod = true             # Always show last-modified time in post footer (falling back to date)
  # showRevisionCount = true             # Show Git revision number (len .GitInfo.Ancestors) in post footer (requires enableGitInfo = true)
  # showBacklinks = true                 # Render a build-time "Referenced by" card on main-section articles listing other articles that link here, omitting siblings already listed in the same series card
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

  # Default fallback provider and mode for the `place` shortcode (optional)
  # [params.place]
  #   default = "google"               # "google" (default) | "apple"
  #   mode = "dir"                     # "dir" (default) | "search"

  # Client-side full-text search (optional, disabled by default)
  [params.search]
    enable = true                      # Enable search button and '/' hotkey
    # fingerprint = true               # Add content hashes to index URLs (default: false)

[params.social]
  facebook_app_id = "..."
  facebook_admin = "..."
```

### Front Matter

Chaos supports both YAML (`---`) and TOML (`+++`) front matter natively. **YAML is recommended** for compatibility with common Markdown editors (Obsidian, Typora, VS Code, GitHub previews) and readability for non-technical authors, while TOML is equally supported.

To enable native Markdown image captions (`![alt](img.jpg "caption")` rendered as `<figure>/<figcaption>` without an enclosing `<p>`), set this in your site's `hugo.toml` (Hugo ignores overriding this built-in default from a theme config):

```toml
[markup.goldmark.parser]
  wrapStandAloneImageWithinParagraph = false
```

Basic post configuration:

```yaml
---
date: 2024-01-15
draft: false
title: "Article Title"
description: "SEO meta description"
categories: ["Category1"]
tags: ["tag1", "tag2"]
series: ["Series Name"]                # Group related posts; renders a series nav card
series_title: "Part Subtitle"          # Optional cleaner title shown in the series nav card
author: "Author Name"                  # Optional per-page author (string or { name, url }); overrides site default
license: "Public domain"               # Optional per-page license note shown in post footer & Atom <rights>; also hides the site copyright in the page footer
licenseURL: "https://creativecommons.org/publicdomain/zero/1.0/" # Optional per-page <link rel="license"> & JSON-LD license; "" omits it, and so does a `license` note without one
copyright: "© Author Name"             # Optional per-page footer copyright (markdown); "" omits it

# Indexing & Deprecation controls (optional)
deprecated: false                      # Set true to demote in on-site search and display [Deprecated] badge
searchHidden: false                    # Set true to exclude from on-site search (search engines unaffected)
noindex: false                         # Set true to exclude from search engines, on-site search, and sitemap
robots: ""                             # Explicit meta robots override (e.g. "noindex, follow")
schemaType: ""                         # Override JSON-LD @type (e.g. "Article", "TechArticle")
build:
  list: never                          # Hugo built-in: publish the page but keep it out of every list

# Comments & Sharing (optional)
# comments: false                      # Hide the Remark42 thread (and links to it) on this page
# share: false                         # Hide the share bar and selection popover on this page

# Presentation & Listing overrides (optional)
pinned: false                          # Pin the post to the top of list pages with a [Pinned] badge
# showTime: false                      # Override site showTime on this page (true/false)
# bodyFont: "serif"                    # Override site bodyFont ("sans" or "serif") on this page
# codeWrap: true                       # Override site codeWrap soft wrapping on this page
# taskListChecked: "muted"             # Override site taskListChecked ("none", "muted", or "strikethrough")
# taskListPersist: false               # Override site taskListPersist (default: true; per-list `{.task-nopersist}` / `{.task-persist}`)
# svgAdapt: false                      # Disable dark-mode SVG luminance adaptation on this page
---
```

<details>
<summary>TOML equivalent</summary>

```toml
+++
date = "2024-01-15"
draft = false
title = "Article Title"
description = "SEO meta description"
categories = ["Category1"]
tags = ["tag1", "tag2"]
series = ["Series Name"]
series_title = "Part Subtitle"
author = "Author Name"
license = "Public domain"
licenseURL = "https://creativecommons.org/publicdomain/zero/1.0/"
copyright = "© Author Name"
deprecated = false
searchHidden = false
noindex = false
robots = ""
schemaType = ""
build = { list = "never" }
# comments = false
# share = false
pinned = false
# showTime = false
# bodyFont = "serif"
# codeWrap = true
# taskListChecked = "muted"
# taskListPersist = false
# svgAdapt = false
+++
```

</details>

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
layer. Place site-specific overrides in `assets/css/custom.css` in your site
repository: `head/css.html` picks it up automatically after the theme's
stylesheets (as a separate `<link>` in development, and concatenated, minified,
and SRI-fingerprinted into `css/bundle.css` in production), so plain selectors
win with no `!important`, no matching the theme's specificity, and no template
override to maintain across upgrades. To change a colour, redefine its custom
property from `tokens.css` on `:root` (or `html.dark`).

### Head & Footer Hooks

To inject site-specific analytics, verification `<meta>` tags, or custom
scripts without overriding `head.html` or `baseof.html`, add either empty hook
partial in your site repository:

- `layouts/_partials/head/extend.html` — rendered at the end of `<head>`
- `layouts/_partials/foot/extend.html` — rendered just before `</body>`

For example, to enable Google Analytics (GA4) in production builds only, set
`[services.googleAnalytics] id = "G-XXXXXXXXXX"` in `hugo.toml` and create
`layouts/_partials/head/extend.html`:

```go-html-template
{{- if hugo.IsProduction }}
  {{- template "_internal/google_analytics.html" . }}
{{- end }}
```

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
