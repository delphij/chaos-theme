# Design System, Architecture & Tooling

← Back to [README](../README.md) · [简体中文](../README.zh-CN.md) · [Live Demo](https://delphij.github.io/chaos-theme/)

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
- **LCP & Loading Priorities**: Promotes the first above-the-fold summary image on page 1 of home and list views to `fetchpriority="high"`, loads self-hosted CJK webfont sheets non-blocking via `media="print"` + `data-async-css`, and marks optional scripts (`search.js`, `load-more.js`, `mermaid.js`) `fetchpriority="low"`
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
├── docs/                    # Detailed reference documentation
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
  dialog has nothing to read (see [Client-Side Full-Text Search](integrations.md#client-side-full-text-search))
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
  `strip_xsl_space.sh` and `render_xsl_companions.sh` (see [Readable XML in a
  Post-XSLT Browser](configuration.md#readable-xml-in-a-post-xslt-browser))
- `check.py` — the checks below. Cheap enough to belong in the same build,
  right after `hugo`

**Content tooling**, run by hand while writing rather than by a build:
`fetch_x_embed.py` caches an X embed into `data/x_embeds/`, and `auxmark.py`
preprocesses and expands Markdown under git control. `tools/misc/` holds the
generators of `exampleSite`'s own assets, whose output is committed:
`generate_default_card.py` renders the blueprint social sharing card and
raster favicons (needs `rsvg-convert` and ImageMagick), and
`generate_lorenz_clip.py` renders the specimen's 10-second Lorenz attractor
video, about 60 KB of H.264 (needs Pillow and `ffmpeg`).

**Diagnostics and maintenance**, never part of a build: `search_harness.mjs`,
`check_chroma.py`, `test_browser.mjs`, `test_vertical.mjs`, and
`take_screenshots.mjs`, below.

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
- no unparsed `**` (`unparsed-strong`), nested `<strong>` (`nested-strong`),
  math delimiters (`unparsed-math`), or Markdown links/images (`unparsed-link`)
  in rendered prose, and no KaTeX display
  equations wider than `--max-math-em` (`display-math-width`, needs `--public`)
- CSS and accessibility invariants (`css-a11y-invariants`), guarding `[hidden]`
  vs `display`, sidebar/TOC scroller overflow and hanging punctuation, and
  `sr-only` live-region attributes
- CSS token misuse (`css-border-token`), catching the `--border` shorthand
  used where a single color value (`--border-color`) is expected
- single trailing `return` per partial while `min_version < 0.166.0`
  (`partial-single-return`)
- unencoded whitespace inside quoted `href`/`src` URL attributes
  (`url-whitespace`, needs `--public`)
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
