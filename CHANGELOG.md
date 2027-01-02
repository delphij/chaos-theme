# Changelog

All notable changes to this theme are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and releases follow
[Semantic Versioning](https://semver.org/).

## Compatibility

From 1.0.0 on, a change that makes an existing site build differently without
the site asking for it -- or stop building -- needs a new major version. What a
site can rely on:

- **Configuration**: the `[params]` keys documented in README.md and docs/,
  and the output format names a site lists under `[outputs]` (`ATOM`,
  `feedxsl`, `sitemapxsl`, `REDIR`, `SECURITY`, `LLMS`).
- **Front matter**: the page variables documented in README.md and docs/.
- **Shortcodes**: `x` and `x_simple`, with their arguments.
- **Overrides**: the i18n keys, and the CSS custom properties in
  `assets/css/tokens.css`, which a site may redefine.
- **Tools**: the command-line options of the scripts in `tools/`.

Partial names, CSS class names and markup structure are not in that list: a
site that overrides a partial or styles a theme class is tied to the version it
was written against.

Raising the minimum Hugo version is a minor release, and is always called out
here.

## [Unreleased]

### Added

- **Flat panorama viewer**: raster images with aspect ratio `>= e` (`~2.718:1`,
  the Hasselblad XPan frame) and width `>= 1000px` are marked
  `data-panorama="true"` at build time (`#pano` / `#nopano` override) and carry
  a small corner badge on screen. The lightbox opens them at full width and
  offers Fit Height (toolbar, bottom hint, double-click or `F`) whenever it
  fills more of the stage and overflows it sideways, upscaling lower-resolution
  panoramas up to `3×` like other small rasters, so every badged panorama has a
  panorama view. A `role="slider"` minimap replaces the filmstrip while a
  zoomed panorama pans, with trackpad, `Shift`+wheel and keyboard panning.
  Images the build could not measure follow the same rule in the lightbox.
- **Self-hosted video through image syntax**: `![Alt](clip.mp4 "Caption")`
  with a page-bundle, static or remote `.mp4` / `.webm` / `.ogv` / `.mov` /
  `.m4v` renders `<video controls playsinline loading="lazy"
  preload="metadata">`, fingerprinted in page bundles for
  `build.publishResources = false`, wrapped in `<figure>` / `<figcaption>` when
  titled, with media fragments (`#t=5`) kept and a direct link in RSS / Atom.
  Videos join the lightbox gallery and filmstrip in article order (`▶` badge,
  scaled to fit the stage, auto-playing unless `prefers-reduced-motion` is set,
  and paused on step or close). On paper each video gives way to one framed,
  localized line (`videoPrint` / `videoPrintTitled`) that links to the file in
  exported PDFs. The specimen carries a 10-second, ~60 KB Lorenz attractor
  clip rendered by `tools/misc/generate_lorenz_clip.py` (Pillow and `ffmpeg`),
  so the example site and the browser tests exercise a real video.
- **`place` shortcode**: an address with Schema.org `Place` microdata
  (optional `GeoCoordinates`) linking to Google Maps or Apple Maps
  (`[params.place]`); a map-pin button opens a popover with Google Maps, Apple
  Maps, the system map app (`geo:`) and address copy, remembering the
  reader's choice locally.
- **Persistent task lists**: checking items in an article's GFM task list is
  remembered per page in `localStorage` as deltas from the Markdown, written
  only after interaction and dropped once back at the defaults, synced across
  tabs, with a status bar and sidebar card offering Reset, Undo and Revert
  session. `taskListPersist` (site or page, default `true`) and
  `{.task-nopersist}` / `{.task-persist}` control it.
- **`assets/css/custom.css` and extension hooks**: an optional site
  stylesheet loaded after the theme's (bundled with SRI in production), and
  empty `head/extend.html` / `foot/extend.html` partials for site additions
  such as analytics, so sites no longer copy theme templates to extend them.
- **`postDate` and `showRevisionCount`**: `[params] postDate = "header"`
  (default), `"footer"` or `"none"` places the creation date, and
  `showRevisionCount = true` adds the Git revision number beside the
  last-modified date (needs `enableGitInfo`).
- **Per-page `showTime`**: front matter `showTime: false` hides the time of
  day on a page (for archival posts without one) while the site keeps it.
- **Opt-in build-time backlinks (`showBacklinks`)**: set `[params]
  showBacklinks = true` to render a "Referenced by" card below `series` on
  main-section articles listing other main-section articles that link to the
  current page (omitting siblings already listed in the same rendered `series`
  navigation card to avoid duplication), computed in one cached pass
  (`_funcs/get-backlinks-map.html`), localized across all 5 languages, and
  omitted in print.
- **Single-bracket stage directions**: `*〔……*`, the open-bracket form of
  period Chinese playscripts, is styled as a stage direction like `*〔……〕*`.
- **New `tools/check.py` checks**: `css-calc-spacing` (missing spaces around
  binary `+` / `-` in `calc()`, `min()`, `max()` and `clamp()` of built CSS,
  the `tdewolff/minify` nested at-rule quirk), `meta-double-escape`,
  `url-whitespace` (unencoded whitespace in `href` / `src`),
  `css-border-token` (`--border` used where a single colour is expected),
  `partial-single-return` (while the minimum Hugo is below 0.166.0),
  `unparsed-link` (raw Markdown link or image syntax leaked into HTML) and a
  non-fatal `series-order` warning (duplicate dates or inverted order within a
  series).
- **Browser regression tests**: `tools/test_browser.mjs` covers selection-share
  placement on desktop and touch, the panorama viewer at desktop and phone
  sizes, lightbox video, the phone filmstrip, and video print output.

### Changed

- **Image strips are justified rows**: two or more lightbox images in one
  paragraph lay out as equal-height rows from each image's build-time aspect
  ratio (`--ar`) instead of a fixed two-column grid, so mixed portrait and
  landscape photos align without gaps; panoramas take a full row, and phones
  stack them in one column.
- **Lightbox filmstrip**: thumbnails use one height with centred crops for
  very wide and very tall images (35mm contact-sheet framing; SVGs uncropped),
  and the strip now also shows in phone portrait, with 44px touch targets and
  the bottom safe area moved onto it. It still steps aside on short landscape
  viewports (`<= 539px` tall) and while a panorama pans.
- **Image pipeline**: WebP sources pass through fingerprinted at full
  resolution instead of being re-encoded; JPEG and other photos are
  auto-oriented from EXIF before resizing (`_funcs/auto-orient-image.html`,
  shared by the HTML, feed and social-card paths); titled standalone images
  become `<figure>` / `<figcaption>` in feeds as on the page when the site sets
  `wrapStandAloneImageWithinParagraph = false`; GIF social-card fallbacks are
  fingerprinted.
- **YAML front matter by default**: the archetype and the primary examples in
  the docs use YAML (`---`), with TOML (`+++`) equivalents kept alongside.
- **Neutral archive summary in Chinese**: `archivesSummary` in `zh-cn` and
  `zh-tw` no longer speaks of technical posts, matching the other languages.
- **`generate_default_card.py` moved to `tools/misc/`**, beside the new clip
  generator: both only regenerate `exampleSite` assets.

### Deprecated

- **`hidePostDate`**: still honoured as `postDate = "none"`; use `postDate`.

### Fixed

- **Print-only text leaking into page text**: the YouTube print card's caption
  and short link were real text in the article, so they reached auto-generated
  summaries, meta descriptions and word counts. Print-only text inside article
  content is now drawn by print.css from a `data-print-text` attribute.
- **Selection share popover off-screen on touch screens**: Hugo's CSS minifier
  reads bare declarations directly inside a nested `@media` as raw text and
  strips the spaces around `+` in `calc()`, which voids the declaration. The
  popover's `bottom` was dropped, so on touch-primary devices it fell below
  the page instead of docking bottom-centre. The print `margin-left` of stage
  directions next to `dl.dialogue` was dropped the same way. Both now sit in a
  `& { ... }` block inside their `@media`, which the minifier parses as rules,
  as the dialogue print rule already did.
- **Builds on Hugo before 0.166.0**: `_funcs/blend-rgb.html` returned from
  more than one place, which those versions reject; it now returns once.
- **CJK spacing pass altering attributes and entities**: opening tags with
  attributes are held aside while spaces are adjusted, and `&entity;`
  prefixes no longer trigger the comma / semicolon space restoration, so URL
  query strings such as `&amp;destination=` survive intact.
- **Long percent-encoded URLs**: bare URL link text may now break between
  `%XX` octets, so such links no longer tear justified CJK lines apart.
- **`x` shortcode blank without a cache**: when no cached embed exists and the
  live fetch fails, the card links to the post, as documented.
- **Duplicate-HTML-entity escaping**: titles and descriptions in
  `render-blockquote.html`, RSS, the meta title and OpenGraph no longer show
  double-escaped entities.
- **`tools/check.py` false positives on custom `url`**: the prose leak check
  finds the source of pages whose front matter sets `url`, so intentional
  escapes there are recognised.

## [1.9.0] - 2026-12-25

Adds opt-in privacy-preserving article and text-selection sharing, per-page
comment opt-out (`comments = false`), permalink-keyed Remark42 threads, and
generated `/css/remark42.css` theming; introduces the screen-only ruby loupe,
targeted vertical commentary, unified hover/pin footnote popovers with
citation-context back-links, a desktop lightbox thumbnail filmstrip,
central-axis bilingual layout (`{.bilingual .axis}`), and unison dialogue
brackets (`dl.dialogue`); splits stylesheets into modular `@layer` files,
raises the Baseline floor to late 2026 (`es2024`), and optimizes LCP,
webfonts, and script priorities; adds `tools/test_browser.mjs` and
`css-a11y-invariants`; upgrades vendored `polyxslt` to `1.1.2`; splits
`README.md` into `docs/` with a concise `README.zh-CN.md`; and lands
accessibility, `code-vars`, dialogue, and print fixes. Requires Hugo 0.158.0
or later, as before.

### Added

- **Share bar (`[params.share] enable = true`)**: an opt-in single-Tab-stop
  toolbar (`role="toolbar"` with `focusgroup="toolbar wrap"` and a
  roving-tabindex fallback) of share controls after the post footer, defaulting
  to all 11 supported targets (`facebook`, `x`, `threads`, `reddit`,
  `linkedin`, `bluesky`, `telegram`, `weibo`, `email`, `copy` and `native`).
  `networks` sets the targets and their order (duplicates and unknown names
  are skipped), `exclude` drops targets case-insensitively without replacing
  the order, `desktopNative` (default `true`) controls whether `native` is
  shown on desktop alongside per-network links (`false` restricts it to
  touch-primary devices when per-network links are present), and front matter
  `share = false` (or `[[cascade]]`) hides the bar on a page. On
  touch-primary devices (`(hover: none) and (pointer: coarse)`) where
  `navigator.share` is available, per-network links are replaced by `native`
  (keeping `copy` if enabled, and falling back to the full list otherwise).
  Each network is a plain link to its own share page, so no third-party script
  is loaded; `modules/share.js` is tree-shaken out of `main.js` via `js.Build`
  when sharing is disabled. Copying swaps the link icon for a tick with a
  brief "Copied!" bubble (no motion under `prefers-reduced-motion`); the bar
  is hidden in print.
- **Share a text selection (`[params.share] selection = true`)**: selecting
  text in an article raises a single-Tab-stop toolbar popover that shares the
  quote, wrapped in the language's quotation marks and cut to 180 characters,
  to the bar's targets that can carry text (all except `facebook` and
  `linkedin`), or copies the quote with the link. It follows the same
  `native` / `desktopNative` behavior on touch-primary and desktop devices,
  sits above the selection or docks bottom-centre on touch screens clear of
  the system selection menu, follows it on scroll, and closes on Escape or
  when the selection is cleared. Brand icons are from Simple Icons (CC0).
- **Per-page comment opt-out (`comments = false`)**: Setting
  `comments = false` in front matter (or via `[[cascade]]`) hides the
  Remark42 thread on a page along with everything that points to it: the
  "join the discussion" link on list pages, the RSS `<comments>` element,
  the footer attribution, the preconnect hint, and the print caption's
  invitation to discuss.
- **Desktop lightbox thumbnail filmstrip**: Shows a clothesline-style bottom
  thumbnail strip on desktop viewports (`>= 769px` wide and `>= 540px` tall)
  for posts with 5+ lightbox images, reusing 360w WebP `srcset` derivatives
  with lazy loading, horizontal wheel scrolling, roving tabindex,
  `Shift+Arrow`/`PageUp`/`PageDown` stepping, and 5-locale
  `lightboxThumbnails` labels.
- **Ruby loupe, targeted vertical commentary, and unified footnote UX**:
  Added a screen-only top-layer magnifying loupe (`modules/ruby-loupe.js`) over
  adjacent `<ruby>` runs (excluding `.mizige`) and vertical
  `.jiazhu`/`.pangpi-text` notes in the source writing mode; added targeted
  vertical notes (`[target]{((note))}` / `[target]{((:note))}`); and unified
  hover-preview and click-to-pin block-start footnote popovers
  (`anchored-popover.js`) with editorial back-links (`↑` / `↑ N.1 N.2`),
  citation-context hover previews, and 5-locale `backToCitation` labels.
- **Generated Remark42 theme stylesheet (`/css/remark42.css`)**: When
  `site.Params.remarkURL` is set, builds a minified, un-fingerprinted
  stylesheet from `tokens.css` (extracting light/dark RGB triplets in pure
  Hugo templates) and `syntax.css` ordered after `@layer remark42`, honoring
  `[params.webfonts]` and `bodyFont` while staying compatible with Remark42's
  default `font-src 'none'` CSP when webfonts are disabled.
- **Central-axis bilingual layout (`{.bilingual .axis}`)**: Adds an invisible
  central vertical gutter with flush-right `<dt>` and flush-left `<dd>`
  aligned on baseline, sharing `dl.bilingual`'s column ratio ladder (`44%`
  default, `.even` `50%`, `.wide-ref` `38%`) via `--bilingual-col1` and
  `--bilingual-*-gap` tokens, collapsing to a stacked flush-left definition
  list on mobile (`<= 768px`).
- **Cross-browser regression harness and CSS/a11y checks**: Added
  zero-dependency `tools/test_browser.mjs` driving Chrome (CDP), Firefox
  (WebDriver BiDi), and Safari Technology Preview (`safaridriver`), plus
  `css-a11y-invariants` in `tools/check.py` guarding `[hidden]` vs `display`,
  vertical sidebar/TOC scrollers, and `sr-only` live regions.

### Changed

- **Lines spoken in unison (`dl.dialogue`)**: consecutive speaker lines before
  one `: ` entry now stack against a hairline square bracket (`┐…┘`) centered
  in the column gap (`1rem` on screen, `0.8rem` in print, `CanvasText` in
  forced-colors mode) with the line's first row centered on the names (up to
  four speakers), instead of aligning with the last name as if the others had
  no line. Names keep the shared right edge; on mobile (`<= 768px`) they run
  inline separated by `、` (or `, ` outside CJK). No Markdown changes are
  needed.
- **Upgraded vendored polyxslt to `1.1.2`**: Replaces `1.1.1` with
  linear-time JavaScript MIME matching in auto mode (preventing quadratic
  regex backtracking) and fixes stalls on external `<script>` elements
  with whitespace-only `type` or trailing-whitespace `language`
  attributes.
- **Modular CSS architecture and shared XSLT chrome**: Split monolithic
  `tokens.css`, `prose.css`, and `main.css` into focused `@layer` modules
  (`fonts.css`, static `tokens.css`, `prose/*.css`, `chrome.css`,
  `components/*.css`, `print.css`) concatenated into the same single
  production `bundle.css`, allowing `sitemap.xsl` to inline only
  `prose/base.css` and `chrome.css` (~46% smaller).
- **Raised Baseline Widely Available floor to late 2026**: Targeted `es2024`
  in `foot/script.html` (`Chrome/Edge 126+`, `Firefox 127+`,
  `Safari/iOS 17.5+`), dropped obsolete runtime guards (Popover API,
  `HTMLDialogElement`, `ResizeObserver`, `IntersectionObserver`,
  `document.fonts`, `matchMedia`, IE SVG `focusable`), and modernized XSL
  inline scripts and `print-footnotes.js`.
- **LCP, webfont, and script loading optimizations**: Promoted the first
  above-the-fold summary image to `fetchpriority="high"` on page 1 of home
  and list views, switched self-hosted CJK webfont sheets to non-blocking
  `media="print"` + `data-async-css` loading, and marked optional scripts
  (`search.js`, `load-more.js`, `mermaid.js`) `fetchpriority="low"`.
- **Unified floating popover and modal styling**: Aligned `.selection-share`,
  copy toasts, `.footnote-popover`, `.tab-menu`, and `.code-var-tooltip` on
  `--ground` / `--popover-border` / `--shadow-popover`, and deduplicated
  shared `<dialog>` frame rules.
- **Static ruby legibility and Chroma v3.1.1 verification**: Raised `<rt>`
  contrast to 92% `--text` (solid `--text` in print) with
  `letter-spacing: 0`, extended `--ruby-leading` to `td`, `th`, and
  `figcaption`, widened vertical `<rt>` clearance, and verified all 85
  Chroma v3.1.1 (Hugo v0.173.0) token classes.
- **Split README and added Chinese quick-start guide**: Extracted deep-dive
  reference sections from `README.md` into `docs/` (`configuration.md`,
  `typography-and-syntax.md`, `integrations.md`, `development-and-tools.md`),
  added a concise `README.zh-CN.md` indexing the live Chinese example site,
  refreshed measured asset sizes in `AGENTS.md` and `on-minimalism.md`, and
  retook `images/{screenshot,screenshot-dark,tn}.png`.

### Fixed

- **Stage directions off the speech axis (`p.stage`)**: between 769px and about
  930px, and inside `[!DETAILS]` cards and tabs, the speaker column moves into
  the measure and pushes the speech right, while stage directions stayed at the
  prose edge. Adjacent short stage directions (`:not(.stage-scene)`) now
  follow the same speech axis without leaking past later sections or narrowing
  full-width scene descriptions; wide screens, print and mobile are unchanged.
- **Remark42 thread keyed on the permalink**: the widget now receives the
  page's permalink as `url`, so the same thread shows wherever the page is
  served from. It used to key threads on the browser's address, so a page
  reached without `.html` (Netlify's pretty URLs), with a query string or
  with a trailing slash showed an empty thread, and a comment posted there
  was filed under that address.
- **Stray comment links and Remark42 hints**: Omitted RSS `<comments>`
  elements when `remarkURL` is unset (previously pointing to a non-existent
  `#comments` anchor), and excluded `/_fonts/` webfonts compliance pages
  from Remark42 preconnect hints and footer attribution.
- **Accessibility and focus hardening**: Added 5-locale ARIA labels for code
  copy buttons, scrollable code regions, and data tables; hardened
  narrow-screen modal TOC (`inert`, `checkVisibility()` Tab trap,
  `SEARCH_OPEN_EVENT` handoff); centralized forced-colors focus outlines
  (`--focus-outline`); guarded `[hidden]` on
  `.code-vars-reset`/`.code-vars-badge`; and fixed Safari horizontal
  scrollbars in `.toc-content`/`.sidebar-card` as well as `<br>`-separated
  2-column gallery `:has()` selectors.
- **Lazy `contenteditable` activation in `code-vars`**: Kept unfocused
  `<var class="code-var">` elements as plain inline nodes (`data-editable`)
  and activated `contenteditable` only on non-drag clicks (restoring caret
  position and stripping on `focusout`), preventing broken drag selections
  around variables.
- **Solid print list bullets and vectorized print icons**: Switched filled
  unordered list markers to `background` with `print-color-adjust: exact`
  (and `CanvasText` in forced-colors) to eliminate hollow centers in print,
  and replaced masked `.mizige-char::before` and `.x-logo` print backgrounds
  with direct vector SVGs.

## [1.8.0] - 2026-12-19

Upgrades vendored Mermaid to `13.0.0` (DOM-free Canvas 2D SVG pipeline,
~3.4 MiB down to ~2.5 MiB); adds scroll-driven reading progress, a redesigned
narrow-viewport TOC bottom sheet, and SemiBold (600) typography; introduces
extensible `:` categorical vector markers, named Wairo swatch tokens, and
`.print-collapsed` hints; adds opt-in `showGuestAuthor` compact list
attributions and full-row clickable archive rows; adds `link-wrapped-punct`
checking with `--diff`/`--fix` to `tools/check.py`; inlines print QR codes as
base64 data URIs; and lands Safari, Chromium, Firefox, and print fixes.
Requires Hugo 0.158.0 or later, as before.

### Added

- **Guest author attributions in compact lists (`showGuestAuthor = true`)**:
  Opt-in `[params] showGuestAuthor` (overridable per page or via
  `[[cascade]]`, default `false` in 1.x) displays non-site-owner author names
  after post titles in compact list rows (`archive-row.html`) using pure
  whitespace separation, same font size, `--font-em` (upright KaiTi for CJK /
  true italic for Latin), and `--muted` ink, with on-demand KaiTi webfont
  loading in `head/webfonts.html`.
- **Reading progress and narrow-viewport TOC bottom sheet**: Added pure-CSS
  scroll-driven reading progress scoped to `.post-body` (desktop 2px hairline,
  narrow circular pill ring, and bottom-sheet progress bar), and redesigned the
  narrow-viewport TOC as a bottom-right progress pill and full-width bottom
  sheet with focus management, `dialog` ARIA roles, 44px close target,
  reduced-motion fallbacks, and 5-locale `tocClose` translations.
- **Categorical vector markers, named swatches, and `.print-collapsed` hints**:
  Added the extensible `:` directive domain (default `:m:`) supporting numbered
  slots (`1`–`6`) and 9 classical geometries (4 solid/open `-o` pairs plus
  `cross`, by name or Unicode glyph) with built-in default colors, optional
  `#color` overrides, inline vector `<svg>`, and RSS/Atom Unicode fallbacks;
  added 7 named Wairo swatch tokens (`--swatch-red..gray`); reserved ASCII
  directive prefixes (`# . : ! @ ~ $ =`) in brace-form ruby across
  `typeset-content.html` and `build_search_index.py`; and added 5-locale hover
  tooltips and `@media print` inline hints for `.print-collapsed` disclosures.
- **Markdown link-punctuation check with `--diff` and `--fix`**: Added
  `tools/_md_checks.py` and `tools/test_md_checks.py`, exposing
  `link-wrapped-punct` (error), `link-hanging-punct` (warning for
  non-autofixable block-start opening punctuation), `--diff`, and `--fix` on
  `tools/check.py` with `--content` resolved independently of `--public`.

### Changed

- **Upgraded vendored Mermaid to `13.0.0`**: Replaced Mermaid `11.17.2`
  (~3.4 MiB) with `13.0.0` (~2.5 MiB) using its DOM-free Canvas 2D SVG pipeline
  (`output.cssVariables = false` for Baseline compatibility), tightened
  flowchart node sizing (`minNodeWidth: 0`, `padding: 12`, `rankSpacing: 35`),
  Wairo light/dark and neutral-paper print palettes, and OpenType `"halt"` on
  labels.
- **SemiBold (600) typography and unified navigation highlights**: Switched
  headings, `b`/`strong`, Source Han Serif SC (`SourceHanSerifCN-SemiBold.otf`),
  and IBM Plex Mono bold weights to SemiBold (600), widened paragraph spacing
  to `1.35em`, stepped down nested TOC link size, unified regular-weight active
  highlights with scroll-driven vertical edge-fade masks across TOC, sidebars,
  and series navigation, and kept `code-vars` anchored inside `.post-body`.
- **Unified `.post-author` styling in `post-meta.html`**: Aligned `.post-author`
  on article headers and summary cards with `.archive-post-author` (`--font-em`
  KaiTi / true Latin italic, `--muted` ink, dropped prose dotted underline on
  linked authors with `--primary` on hover/focus), and extended on-demand KaiTi
  webfont loading in `head/webfonts.html` to single pages and summary-card list
  pages displaying authored entries.
- **Full-row clickable archive rows and aligned prose layout**: Stretched
  `.archive-post-title` click area across `.archive-post-row` with `:has()`
  hover/focus styling, moved summary reading stats into `post-meta.html`
  (removing unused `readingStatsParen` across all 5 locales), scoped
  `text-align: justify` to `.post-body` and `.post-summary-content`, unified
  `.meta` spacing and mobile `.post-title` size, kept `.heading-anchor` inside
  heading line-boxes, extended standalone `twitter-tweet` styles to summaries,
  centered sidebar-less `.content-layout`, and aligned `xml-xsl-feed.css`.
- **Inline base64 print QR codes**: Extracted `_funcs/get-qr-style.html` to
  inline scale-2 QR PNGs (~600B) as base64 data URIs inside `--qr` for both
  `page.html` and `youtube-embed.html`, eliminating first-print pseudo-element
  fetch races, keeping screen loads free of extra requests, stopping
  `public/qr/*.png` output, and removing `Disallow: /qr/` from `robots.txt`.

### Fixed

- **Dynamic Mermaid loading in `loadMore` and inline code wrapping**: Loaded
  Mermaid scripts dynamically when `load-more.js` appends `pre.mermaid` onto a
  page that initially had none (shielding pending nodes from v13 auto-run and
  rendering incrementally via `chaos:contentappended`); allowed `<wbr>` after
  single `=` in 16+ char inline `<code>` and aligned `.punct-bind` cap from 24
  to 15 chars.
- **Swatch and disclosure print rendering**: Fixed Chromium/Skia PDF
  tiling-pattern artifacts on opaque color swatches, fell back to solid vector
  fills in `@media print` for alpha hex, fixed `.color-swatch-bind` for short
  nested inline tags (e.g. `**`42`**`), and fixed `.print-collapsed` summary
  flex gap in print.
- **Typesetting post-passes and data URI safety**: Gated Bopomofo tagging,
  tabs, footnote binding, and bilingual language tagging behind `$strip` (and
  forwarded `$feed`) so recursive `.keep-space`/`.vertical` calls never
  double-run them; and held base64 `data:` URIs in LIFO placeholders during
  `typeset-content.html` passes so prose punctuation-spacing rewrites never
  corrupt `;base64,` inside shortcode `style` attributes.
- **Inline code print fragmentation**: Reset `box-decoration-break: slice` on
  `:not(pre) > code` and `:not(pre) > samp` under `@media print` alongside
  `background: none` and `padding: 0`.
- **Multi-line display math in blockquotes**: Stripped leaked blockquote `>`
  prefixes inside multi-line `$$...$$` display math blocks.
- **Cross-browser Safari/Chromium/Firefox fixes**: Switched `.sidebar-tag-item`
  and `.tag-flat-item` to `inline-block` so Safari's inherited
  `hanging-punctuation: first` no longer overlaps tag counts onto labels;
  aligned Mermaid label metrics and awaited `document.fonts.ready` for Safari;
  and fixed Chromium trailing-rAF settle, Safari/Firefox offset-scan scrollspy,
  and `ResizeObserver` auto-scroll.

## [1.7.0] - 2026-12-13

Opt-in serif typography (`bodyFont = "serif"`) with vendored STIX Two Text,
IBM Plex Mono, and Source Han Serif Bold; compact description-aware list views
(`listStyle = "list"`), elastic on-demand pagination (`loadMore = true`), and a
`showHeaderFeed` navbar toggle; SEO `robots.txt`, taxonomy `noindex` defaults,
and richer Schema.org JSON-LD; in-place footnote popovers, expand/collapse-all
disclosure bars, and gallery lightbox zoom/swipe navigation; multi-column
editorial lists and image grids (`{.cols}`), bilingual dialogues, vertical
Bopomofo ruby, and expanded vertical CJK typesetting (`{.vertical}`); plus
parallelized Python tooling, Arphic/OFL webfont `/_fonts/` compliance pages,
upgraded KaTeX (`0.19.1`) and polyxslt (`1.1.1`), and cross-browser print/WebView
fixes. Requires Hugo 0.158.0 or later, as before.

### Added

- **On-demand pagination loading (`loadMore = true`)**: Opt-in progressive
  enhancement (`[params] loadMore = true`, default `false` in 1.x) that
  upgrades the `Next` link on paginated list pages into a centered "Load more"
  button with a quiet scroll hint (`assets/js/load-more.js`), hiding `Previous`
  in enhanced mode and providing elastic rubber-band pull resistance before
  automatically loading the next page when the user keeps pulling downward at
  the bottom (filtering out trackpad/touch momentum tails). Shows a calm Wairo
  loading sheen on slow connections, glides newly fetched batches into place
  under quiet page markers, syncs KaTeX stylesheets and interactive post widgets
  (`chaos:contentappended`), updates the URL bidirectionally on scroll via
  `history.replaceState`, announces progress to screen readers, and preserves
  static `/page/N/` links for no-JS, modified clicks, and search engines.
- **Compact list style with descriptions (`listStyle = "list"`) & list header
  descriptions**: Added `"list"` as a third `listStyle` option alongside
  `"summary"` and `"index"` — renders unpaginated compact rows with explicit
  front-matter `description` beneath titles (never falling back to `.Summary`),
  automatically grouping dated chronological lists exceeding 10 posts across
  multiple years under year headings paired with the year quick-jump sidebar.
  Also renders `.Description` in `page-header.html` for list pages without body
  `.Content`.
- **Header feed link toggle (`showHeaderFeed`)**: Added `[params] showHeaderFeed`
  to control whether the RSS/Atom link appears in the top navigation bar.
  Defaults to `true` in 1.x for backwards compatibility and can be hidden via
  `showHeaderFeed = false` (planned to default to `false` in 2.0); `<head>`
  `<link rel="alternate">` feed autodiscovery is unaffected.
- **Serif typography mode (`bodyFont = "serif"`)**: Opt-in site-wide (or per-page
  front matter) serif typography (`--font-body`) pairing vendored **STIX Two
  Text 2.13b171** (Roman & Italic variable Latin/Pinyin subsets) and **Source
  Han Serif SC** (plus locale-specific Traditional Chinese, Japanese, and Korean
  serif stacks) with vendored **IBM Plex Mono 2.5.0** (verbatim official Latin1
  split) for code, dates, and reading-stats numerals, backed by metric-calibrated
  local Latin, CJK, and monospace CLS fallback overrides. Preloads only the active
  mode's Latin faces (`STIX Two Text` + `IBM Plex Mono` in serif mode, `Noto
  Sans Mono` in default sans mode), normalizes inline monospace x-height via
  `font-size-adjust`, and stays in sync across HTML pages, `feed.xsl`, and
  `sitemap.xsl`.
- **Source Han Serif SC Bold (700) webfont slicing**: Added `fontWeight` and
  `fontDisplay` support to `tools/fetch_webfonts.py` (with `.ready` verification
  parity) and a pinned `SourceHanSerifCN-Bold.otf` entry in
  `assets/data/webfonts.json` (`fontDisplay: "fallback"` for both Regular and
  Bold serif slices).
- **Webfont license compliance & `/_fonts/` index pages**: Strengthened Arphic
  Public License (1999) and SIL OFL 1.1 compliance in `tools/fetch_webfonts.py`
  (`CSS_SCHEMA = 2`, per-font `minorRev` + localized `label` support in
  `assets/data/webfonts.json`): preserves upstream license filenames verbatim
  (e.g., `ARPHICPL.TXT` for Kaiyuan Kai SC instead of renaming to `LICENSE.txt`),
  retains OpenType `nameID` `0–6, 10, 13, 14` and embeds a dated per-file
  modification notice in `nameID 10` of every `.woff2` slice (plus a `/*! ... */`
  provenance header in `font.css`), and writes `assets/_fonts/manifest.json` so
  a Hugo Content Adapter (`content/_content.gotmpl`) renders Chaos-styled
  `/_fonts/index.html` and `/_fonts/<slug>/<version>/index.html` pages
  (`robots: noindex, follow`, `sitemap.disable`, `build.list = "never"`) reusing
  `dl.dialogue.script` and `em.stage` (zero extra CSS) with direct links to
  verbatim license files, `README.txt`, upstream source/version, and complete
  downloadable `.woff2` slice listings. Moved `.ready` build markers into
  `assets/_fonts/<slug>/<version>/.ready` (atomically replacing both `static`
  and `assets` version directories on rebuild) so `public/_fonts/` stays free of
  build dotfiles.
- **SEO, `robots.txt`, taxonomy `noindex` defaults, and richer Schema.org JSON-LD**:
  Centralized meta robots resolution in `_funcs/get-robots.html` (defaulting
  `tags`, `categories`, and `series` taxonomy/term pages to `noindex, follow`
  and omitting them from `sitemap.xml`), added `layouts/robots.txt`, and
  enriched JSON-LD with `[params.schema]` article type mapping (`BlogPosting`,
  `Article`, `TechArticle`), `CreativeWorkSeries` `isPartOf`, category-aware
  `BreadcrumbList`, and extended `[params.author]` `Person` metadata.
- **Expand-all / collapse-all disclosures bar & sidebar widget**: Added synced
  top bar and sticky sidebar card whenever an article contains two or more
  content `<details>` blocks.
- **Lightbox gallery navigation, touch swipe, keyboard shortcuts & pixel zoom**:
  Extended the `<dialog>` lightbox with prev/next gallery controls, touch swipe,
  keyboard shortcuts, full-stage high-resolution display, and live pixel zoom
  ratio readout with click-to-toggle fit/100% zoom.
- **In-place footnote popovers & unified print endnotes**: Added interactive
  footnote popovers with jump-to-footnote links, alongside styled `<hr>` rules
  and unified clickable print endnotes.
- **Homepage pinned posts (`pinned: true`)**: Added support for pinning selected
  posts to the homepage summary stream.
- **Editorial lists (`{.cols}`), responsive image grids (`p.cols`), bilingual
  dialogue & Bopomofo ruby**: Added auto-fitting multi-column lists, pure-CSS
  editorial list markers, responsive `p.cols` image rows, `.dialogue.bilingual`
  with single-column selection lock, right-side vertical Bopomofo ruby in
  horizontal prose, bilingual verse/lang & kinsoku punctuation binding, and
  soft/hideable `.no-dash` quote attributions.
- **Vertical CJK typesetting (`{.vertical}`) enhancements & CDP test harness**:
  Added double-border frames, exact-pitch taitou and caps, vector print grid
  lines, nested ruby/notes inside circle emphasis, ruled frames and side notes,
  orphan attribution sheet prevention, static invariants in `check.py`, and
  `tools/test_vertical.mjs`.
- **Parallelized tooling, `--progress` reporting & static checks**: Parallelized
  `tools/check.py` and `tools/build_search_index.py` with adaptive elapsed
  timing and `--progress`, added `unparsed-math` and `display-math-width` checks
  in `check.py`, and added browser bookmarklet capture import to
  `tools/fetch_x_embed.py`.

### Changed

- **Index-mode homepage sidebar**: Index-style homepages now display the
  browsing guide sidebar with simplified `sidebar.html` dispatch.
- **Webfont pipeline refactoring**: Switched Kaiyuan Kai SC to its npm
  package, adopted table-driven `HAN_TIERS` and lazy `TTFont` cmap loading,
  stabilized build IDs with frozen WOFF2 timestamps, and minified `font.css`.
- **Prose, mobile & `exampleSite` polish**: Styled missing HTML prose elements,
  unified `<details>` disclosures, refined ruby spacing and mobile
  table/diagram layouts, and expanded `exampleSite` guides, palette SVGs, and
  typographic specimens.

- **Accent-tinted text selection (`--selection-bg`)**: Added a translucent
  `--accent` wash for `::selection` (18% light / 28% dark via `light-dark()`
  and `color-mix()`) without overriding text color, preserving syntax ink
  legibility and respecting `forced-colors` system highlights.
- **Fingerprinted SVG and GIF image URLs**: Page-bundle SVGs (original or
  `svgAdapt`-transformed) and unresized GIFs in `render-image.html` and
  `feed/image.html` are now fingerprinted via Hugo's `fingerprint` pipe so
  updated diagrams bust `immutable` caches without manual file renames.
- **Updated vendored and self-hosted dependencies**: Upgraded **KaTeX** from
  `0.19.0` to `0.19.1`, **polyxslt** from `1.1.0` to `1.1.1` (bug fixes, spec
  conformance fixes, and strict-mode hardening), and **Kaiyuan Kai SC**
  (`webfonts.json`) from `v0.0.1` to `v0.0.3` (slice version bumped to `1` for
  clean cache invalidation).

### Fixed

- **Subpath `baseURL` handling for `.adapted.svg`**: Stripped
  `site.Home.RelPermalink` before calling `resources.FromString` in
  `render-image.html` so adapted SVG URLs do not duplicate a subpath prefix.
- **Justification, ruby leading, and mobile `chws` in dialogue/bilingual lists**:
  Scoped `dl { text-align: start; }` to `dl:not(.dialogue, .bilingual)` so
  primary CJK prose columns in interview dialogues and parallel-text blocks
  inherit desktop justification while reference columns, scripts, and narrow
  containers stay ragged-right; extended `:has(ruby)` leading compensation to
  `<dt>` elements; and restored inherited `"chws" 1` punctuation trimming on
  mobile dialogue stage cues (`font-feature-settings: inherit`).
- **Print layout fixes**: Deduplicated print notes, decoded UTF-8 URLs in print
  endnotes, rendered wrapped code continuation arrows as vector SVGs, and
  prevented flex-column fragmentation overlap on vertical sheets.
- **Vertical CJK, typography & TOC fixes**: Widened standalone ruby/emphasis
  column pitch to `3em` for WebKit, kept vertical column rules aligned under
  mobile WebView text zoom, added `--font-ruby` for full combining diacritic
  coverage, matched quote-by attributions after any preceding block element, and
  rendered inline KaTeX math in the table of contents.
- **Hugo < 0.166 & release tarball CI compatibility**: Switched
  `get-body-font.html` to a single `return` for Hugo < 0.166 and passed
  `--enableGitInfo` in CI so release tarballs build cleanly without `.git`.

## [1.6.0] - 2026-11-28

Scoped vertical CJK typesetting (`{.vertical}`) with woodblock pagination and
cinnabar KaiTi side notes; an opt-in self-hosted CJK webfont pipeline
(`[params.webfonts]`); pure-Markdown `[!TAB]` panels, responsive `.table-wrap`
scrolling, collapsible callouts / `[!DETAILS]`, and a native `<dialog>` image
lightbox with pinch/wheel zoom; copybook character grids (`{.mizige}`),
dialogue/script/bilingual layouts, and interactive task lists; versioned
`/_data/v1/` static data endpoints with dynamic desktop sidebar and tag counts;
active top-nav and sidebar indicators; native `color-scheme` + `light-dark()`
dark mode; and cross-browser Safari/Android fixes. Requires Hugo 0.158.0 or
later, as before. Sites using client-side search should review the `/_data/v1/`
default path notes below when upgrading.

### Added

- `pagerScope` and `pagerOrder`: control which regular pages an article's pager
  steps through and in what order. `pagerScope` accepts `"section"` (default,
  the article's own Hugo section), `"mainSections"` (the site's main-section
  pages; pages outside them fall back to their section's chronological
  neighbours), or `"site"` (every listed regular page across the site,
  including root-level pages unless excluded with `build: { list: never }`;
  branch-bundle section index pages are not part of the chain). `pagerOrder`
  accepts `"date"` (default, newest first), `"section"` (grouped by Hugo
  section content path — directories with `_index.md` — and alphabetical by
  title within each section), `"category"` (grouped by each page's first
  category in the site's locale-aware title order, with unlisted categories and
  uncategorized pages at the end, and alphabetical by title within each group),
  or `"title"` (alphabetical by title across the scope), switching ARIA labels
  to neutral previous/next wording for non-chronological orders.
- **Pure-Markdown tabbed panels (`> [!TAB]`)**: Consecutive `> [!TAB] Title`
  blocks are grouped at build time (`_funcs/typeset-tabs.html`) into a single-row
  ARIA tablist with `hidden="until-found"` panels (`beforematch` sync for
  Find-in-Page), automatic synchronization across groups sharing the same sorted
  title set (opt out with `{.nogroup}`, or link subsets with `{group="..."}`),
  CSS scroll-driven edge fades (`overscroll-behavior-x: contain`), an external
  `⋯` native `popover` jump menu when tabs overflow, and flat titled sections in
  print and Atom/RSS feeds.
- **Responsive table wrapper (`.table-wrap`)**: HTML Markdown tables are wrapped
  in a focusable horizontal scroll container with `overscroll-behavior-x: contain`
  and scroll-driven edge fades so wide tables stay within the article measure on
  narrow screens without affecting `{.fixed}` equal-width tables or feeds.
- **Subtle inline code tint**: Inline `<code>` / `<samp>` in running prose now
  carry an adaptive backdrop (`4.5%` light / `8%` dark of `--text`) so short
  tokens and CJK markup snippets read clearly on any ground, while headings,
  navigation/TOC, callout/table/tab labels, and print stay unboxed.
- **Table `caption` and `.fixed` layout**: Markdown tables now support
  `{caption="..."}` (emitted as a styled `<caption>` above the table rather than
  an HTML attribute) and `{.fixed}` (`table-layout: fixed` equal-width columns
  with multi-line wrapping headers and punctuation-trimmed parenthetical
  qualifiers).
- **Build-time SVG theme adaptation (`svgAdapt`)**: Page-bundle SVGs are adapted
  at build time by default — injecting a missing `viewBox` from numeric
  `width`/`height`, stripping a full-canvas pure-white background `<rect>`, and
  inverting luminance in dark mode via `.svg-adapt` while leaving source `.svg`
  files untouched. Opt out per-image with `#raw`, per-page with
  `svgAdapt: false`, or site-wide with `params.svgAdapt = false`.
- **Interactive hanging task lists (`taskListChecked`)**: GFM task list items
  (`- [ ]` / `- [x]`) now drop their bullet only on checkbox items (so mixed
  lists keep regular bullets and share one text margin), hang a theme-matched
  `appearance: none` checkbox in the left marker gutter across light, dark, and
  print modes, and become clickable in-session via `modules/task-list.js`.
  Checked-item styling defaults to `"none"` and can be set to `"muted"` or
  `"strikethrough"` site-wide, per page (`taskListChecked`), or per list
  (`{.task-plain}`, `{.task-muted}`, `{.task-strike}`).
- **`tools/check.py` `unparsed-strong` / `nested-strong` checks**: Detects
  unparsed Markdown `**` leaking into rendered HTML prose as well as nested
  `<strong>` caused by cross-paired CJK/punctuation emphasis boundaries, while
  skipping code/math subtrees and allowing intentional `\*\*` escapes in source
  Markdown (auto-detected next to `--public` or via `--content`).
- **`tools/check.py` `schema-jsonld` check**: Validates every
  `<script type="application/ld+json">` block across the built site for JSON
  syntax and required Schema.org fields (`BreadcrumbList`, `BlogPosting`, and
  `WebSite`), catching empty breadcrumb names/URLs, non-sequential positions,
  and duplicate consecutive URLs at build time.
- **Auto-detected favicons and web manifest (`head/icons.html`)**: Automatically
  emits `<link>` tags (via `relURL`) for `static/favicon.ico` (`sizes="32x32"`),
  `static/favicon.svg` (`type="image/svg+xml"`), `static/apple-touch-icon.png`,
  and `static/site.webmanifest` whenever present, cached once per build via
  `partialCached`.
- **Auto-titled internal links**: Leaving the label empty on an internal
  Markdown link (e.g. `[](/notes/t/dkim/)` or `[](../other-post/)`) resolves
  the target page's `.Title` at build time across HTML, Atom, and RSS outputs,
  and emits a build warning if the target page cannot be found.
- **Collapsible callouts and `[!DETAILS]` disclosure blocks**: Any alert type
  with Hugo's native `-` (collapsed) or `+` (expanded) fold sign (e.g.
  `> [!NOTE]- Title`), as well as the new neutral `> [!DETAILS] Title` type
  (collapsed by default, matching the `--ground`/`--ground-head` panel style),
  now renders as a native `<details>`/`<summary>` disclosure card with a
  rotating chevron mask, progressive `::details-content` height animation,
  and intact browser Find-in-Page support.
- **Native `<dialog>` image lightbox**: Left-clicking any article image opens a
  zero-dependency modal preview with pointer-anchored wheel/trackpad/multi-touch
  pinch zoom (`100%`–`800%`, resizing layout dimensions so SVG vectors and
  high-resolution photos stay sharp), single-finger drag-to-pan, desktop
  double-click and touch double-tap zoom toggle, keyboard zoom (`+`/`-`/`0`),
  full-viewport mobile layout with 44px touch targets, localized controls across
  all 5 languages, `Esc`/backdrop dismiss, and a direct original-file link.
- **Versioned static data API (`/_data/v1/`) with dynamic desktop sidebar and
  article tag counts**: Static JSON endpoints now live under a versioned prefix
  (`/_data/v1/` by default, configurable via `[params.data] prefix = "_data"`
  and versioned by the theme-owned schema contract in `assets/chaos_api.json`).
  The homepage browsing-guide sidebar is published once as
  `/_data/v1/sidebar.json` and loaded on desktop viewports (`>= 1360px`) by
  `assets/js/modules/sidebar.js`, avoiding duplicated sidebar markup across
  paginated pages; article-footer tag counts are published as
  `/_data/v1/tag-counts.json` (omitting `count == 1` entries for compactness)
  and appended during browser idle time by `assets/js/modules/tag-counts.js`
  without churning older article HTML on new posts. `tools/check.py` now automatically validates
  all published `/_data/v1/*.json` endpoints against `assets/chaos_api.json`.
- **Opt-in `/llms.txt` outline (`LLMS` output format)**: Add `"LLMS"` to
  `[outputs] home` to publish a `llmstxt.org`-compatible Markdown site outline
  at `/llms.txt`, with an optional `[params.llms] limit` cap for large sites.
- **Scoped vertical CJK typesetting (`{.vertical}`)**: Independent
  `writing-mode: vertical-rl` containers with optional black/cinnabar column
  rules (`.ruled`, `.red-ruled`), honorific elevation (`^`/`^^` 抬头 and
  full-width U+3000 挪抬), balanced two-column warichu (`((...))`), cinnabar
  KaiTi interlinear side notes (`((:...))` / `.side-notes`), hollow circle
  marks (`[text]{o}`), inline size shifts (`[text]{+}` / `[text]{-}`), vertical
  Pinyin and upright Bopomofo ruby (CLREQ 3.3.3.2), automatic multi-sheet
  pagination (`modules/vertical-sheets.js`), and a one-click horizontal reading
  toggle.
- **Opt-in self-hosted CJK webfont pipeline (`[params.webfonts]`)**:
  `tools/fetch_webfonts.py` slices Source Han Serif SC and Kaiyuan Kai SC in
  parallel by deterministic `jieba` character frequency (cached by SHA-512
  base32 digests, with `--cleanup`), while `_partials/head/webfonts.html` loads
  fingerprinted `font.css` stylesheets non-blocking only on pages that use
  `.vertical` or KaiTi (`<em>`, `<i>`, `.mizige`, `.pangpi`).
- **Copybook character grids (`{.mizige}`)**, **dialogue/script & bilingual
  layouts (`{.dialogue}`, `{.script}`, `{.bilingual}`, `{.quote}`)**, **inline
  hex color swatches**, **soft code wrapping (`{.wrap}`, `{.nowrap}`,
  `codeWrap`)**, **`{.keep-space}`**, **responsive YouTube embeds with print
  QR**, **per-page author/license/copyright overrides**, and **index
  `listStyle` / `hidePostDate` / `hideReadingStats` / `alwaysShowLastmod`**
  options.
- **Active navigation & browsing-guide sidebar indicators**: Desktop top
  navigation links share the 2px `--primary` `::after` bottom indicator with
  `[!TAB]` buttons (highlighting non-home ancestor sections for `/categories/*`,
  `/tags/*`, and `/series/*` while keeping single article pages quiet, and
  switching to the sidebar/TOC row highlight in the mobile drawer);
  `modules/sidebar.js` highlights the active category or popular tag (folding
  `/page/N/` pagination suffixes).

### Changed

- **Stop bundling `favicon.ico` and `images/default-card.png` in theme
  `static/`**: Moved the demo favicon suite and a new light drafting-blueprint
  default social card to `exampleSite/static/` so downstream sites are no
  longer polluted with theme-branded files in `public/`. `get-page-images.html`
  now falls back to `images/default-card.png` only when the site provides
  `static/images/default-card.png` (otherwise Open Graph / JSON-LD omit the
  image and Twitter Cards degrade to `summary`).
- **Native `color-scheme` & `light-dark()` dark mode**: Migrated theme palette
  switching to `<meta name="color-scheme">` paired with CSS `light-dark()`,
  aligned viewport units to `dvw`/`dvh`, and switched prose link underlines to
  native `text-decoration` with `text-underline-offset`.

- **Search index default output path moved to `assets/_data/v1/` and
  `params.search.fingerprint` now defaults to `false`**:
  `tools/build_search_index.py` now defaults to writing
  `assets/_data/v1/search-index.json` and `assets/_data/v1/search-index-body.json`
  (with `"schema": 1`) when invoked without `--output`, and templates publish
  them at fixed URLs by default (matching `sidebar.json`) so editing one post
  does not rewrite every HTML page on the site. Set `params.search.fingerprint
  = true` to opt back in to content-hashed search index URLs. Existing sites
  that still pass `--output assets/search-index.json` continue to work via the
  template's legacy fallback (with a deprecation notice on `stderr`), but when
  upgrading it is recommended to:
  1. Remove `--content content --output assets/search-index.json` from your
     build script and invoke `python3 themes/chaos/tools/build_search_index.py`
     with no arguments (and delete any stale root `assets/search-index*.json`).
  2. Remove any hardcoded `indexURL = "/search-index.json"` under
     `[params.search]` so the template resolves `/_data/v1/search-index.json`
     automatically.
  3. Add `assets/_data/` to `.gitignore`.
  4. Configure your web server cache/robots rule (e.g. nginx
     `location ^~ /_data/`) to cover `/_data/` (both search indexes and
     `sidebar.json`) instead of `/search-index*.json`.
- **Mermaid `securityLevel` tightened to `'strict'`** in `assets/js/mermaid.js`.
- **Modern web standards & accessibility polish**: Converted screen typography
  tokens from `px` to `rem`, added progressive CSS `scroll-target-group: auto`
  TOC scrollspy with `IntersectionObserver` fallback, added `<search>` landmark
  and `labelColon` i18n punctuation across all 5 locales, stripped duplicate
  summary-image links in list cards, replaced `aria-label` overrides on
  "Read more" / "More posts" links with `.sr-only` suffixes for WCAG 2.5.3
  Label in Name compliance, linked "Join discussion" to `#comments`, bound
  search combobox `aria-controls` dynamically, added explicit `for`/`id` labels
  in `code_vars`, and removed redundant role/sort words from `<nav>` and
  sitemap table header labels.

### Fixed

- `index.rss.xml`: handle scalar string values for `categories` and `tags` in
  front matter instead of failing with a template range error.
- `_partials/schema.html`: skip unrendered parent sections/taxonomies
  (`build.render: never`, empty `.Permalink` or title) when generating
  `BreadcrumbList` JSON-LD, plainify/trim crumb names, prevent consecutive
  duplicate URLs, and include `term` and nested `section` pages as the leaf
  crumb.
- **Hanging gutters inside bounded containers**: introduced an inherited
  `--prose-outdent` token (set to `0` alongside `--code-ln-bg: var(--code-bg)`
  on `blockquote` and `details.alert`) so unwrapped code line numbers,
  `{.wrap}` code counters, print line numbers, and `dl.dialogue` lists stay
  inside quote, callout, and `[!DETAILS]` disclosure cards instead of being
  clipped or crossing container borders.
- **Horizontal & vertical ruby / Bopomofo typography**: added `ruby-align:
  center`, `ruby-overhang: auto`, and `--font-bopomofo` so all four tone marks
  stay on CJK sans-serif; replaced absolute `<rt>` positioning in `.vertical`
  with column `inline-flex` + zero-size `flex` `<rt>` + `translateX()` to work
  around WebKit forcing `<rt>` to `position: static` while preserving Blink
  baselines and spacing; raised vertical Pinyin (`0.48em`), Bopomofo
  (`0.36em`), and cinnabar side notes (`0.62em` KaiTi), and re-ran side-note
  collision placement on `document.fonts` `loadingdone` to prevent overlaps
  after deferred webfont slices load on mobile Safari and Chrome Android.
- **Safari narrow table scrollbar**: added `overflow-x: clip` on
  `.table-wrap > table` (restored to `visible` in print) so trailing full-width
  CJK closing punctuation overhang no longer leaks ~4px into `.table-wrap`.
- **Mobile navigation drawer background**: switched collapsed `nav.main-links`
  from `--surface` (pure white in light mode) to `--ground` to match the warm
  paper palette and mobile TOC drawer.
- **Math & CJK typesetting edge cases**: shielded KaTeX subtrees from prose
  regex passes, enabled inline math line-breaking, stripped orphan footnote
  references from truncated summaries, and preserved Goldmark `css3draft` soft
  breaks around ASCII punctuation and inline tags.

## [1.5.0] - 2026-11-14

A timeline and chapter card for series; Chinese and Japanese emphasis in
KaiTi and Mincho, with emphasis marks (`[text]{.}`) separate from bold;
code parameters that follow into inline code, section-link anchors on
headings and paired row hover on numbered code blocks; and printouts with
hanging line and note numbers and clickable monospace URLs. Requires Hugo
0.158.0 or later, as before. Sites that use ruby annotations or emphasis
marks should rebuild their search index with this version's
`build_search_index.py`.

### Added

- A dedicated timeline view for the `/series/` taxonomy index: one section per
  series, the series ordered by their latest post, and each series' posts
  newest first like every other list, labelled with `series_title` where set.
  On narrow screens the posts are grouped under year headings and show `MM-DD`,
  as on the archives page.
- `showTime`: whether dates show the time of day (`HH:MM`), for the whole site
  at once. The default, `"auto"`, shows it unless every dated page has the same
  time of day, as on a site whose front matter gives dates alone; `true` and
  `false` force it.
- Code parameters (`code_vars`) also update inline code in the prose,
  outside headings, so a command quoted in a sentence follows the reader's
  values and can be edited in place like the code blocks. `code_vars_inline: false` in
  front matter keeps an article's prose as written.
- An end-of-article series navigation card (`series-nav`), oldest first, read
  as a table of contents.
- Section-link copy anchors on article headings (`h2`–`h6`), revealed on hover
  or keyboard focus: clicking copies the section URL (preserving any active
  `code_vars` query parameters) and updates the location hash in place (new
  i18n key `copyHeadingLink`).
- Row hover highlight on numbered code blocks (new property
  `--code-line-hover`), paired across the hanging line number and its code line
  on mouse hover so tracking wide code horizontally keeps the line number lit
  while still letting a highlighted (`hl`) or diff row show through.
- Emphasis marks (`[text]{.}` in prose, rendered as `<em class="em-dot">`):
  upright body type with filled dots under the text in Chinese, sesame marks
  over right in Japanese, and filled dots over right in Korean, degrading to
  plain `<em>` in feed readers without the stylesheet.
- Locale-aware CJK emphasis (`--font-em`) on `em` and `i`: Latin text keeps
  true italic while Chinese switches to optical-weight KaiTi with a serif
  fallback (`size-adjust: 106%`), Japanese to upright Mincho, and Korean to
  synthesized oblique, leaving full-width CJK punctuation on the body sans-serif
  so OpenType punctuation kerning continues to apply.
- `tools/take_screenshots.mjs` retakes `images/screenshot.png`,
  `images/screenshot-dark.png` and `images/tn.png` from `exampleSite` with
  headless Chrome; it needs Node, but no npm packages.

### Changed

- A Markdown image renders as a plain `<img>` with a WebP srcset, without the
  `<picture>`, the WebP `<source>` and the full-size copy in the source's own
  format that only browsers without WebP read. Every browser at the theme's
  floor reads WebP; one fewer derivative is generated and published per JPEG
  or PNG.
- The `x_simple` shortcode no longer inlines Hugo's `<style>` block with fixed
  colours (and `services.x.disableInlineCSS` no longer matters): the theme
  styles the card itself, as it already did for `x`.
- Every `<time>` is set in the monospace stack (`--font-mono`), and digits in
  `.reading-stats` use the same bundled Noto Sans Mono face (`U+0030-0039`,
  with surrounding prose kept on `--font-sans`), so the Noto Sans Mono subset
  (about 16 KB) is now loaded, and preloaded, on every page instead of only on
  pages with code.
- `**bold**` (`strong`) in articles now changes font weight alone, without
  drawing emphasis dots under every character; use `[text]{.}` for emphasis
  marks.
- Inline `<code>` receives `<wbr>` break opportunities from 16 characters up
  (down from 24; bare URL links stay at 24), and delimiters (`.`, `/`, `\`,
  `?`, `#`, `_`, `::`, `->`) now open the continued line by URL convention
  rather than trailing the broken line, while keeping decimals, version ranges,
  CLI `--flag=value` switches and IPv6 `::` addresses intact.
- The reading stats after a summary's read-more link take their parentheses
  from the new i18n key `readingStatsParen`: full-width `（…）` with no
  leading space in Chinese and Japanese, ` (…)` in English and Korean.
  `readingStats` itself is unchanged, so a site overriding it keeps working.
- In print, cross-page internal links are numbered and listed under "Notes"
  alongside external links, while same-page `#anchor` jumps stay unmarked. URLs
  in the notes list, bare URL links in the body, and the end-of-article
  permalink caption render as clickable monospace links (`--font-mono`) with
  standard-port `https://` and bare-origin trailing `/` stripped from the
  visible text, keeping the full `href` in exported PDFs.

### Fixed

- Headings, post titles, metadata and series navigation keep start alignment on
  article pages, rather than inheriting `text-align: justify` and stretching
  the lines of multi-line titles across the full width.
- Callout headings (`.alert-heading`) stay in inline flow instead of a flex
  row, avoiding unwrapped flex columns and `0.35em` gaps around inline `<code>`,
  `<em>`, `<a>`, `<ruby>` and `<wbr>`, drop their bottom margin when the heading
  is the alert's only content, and preserve inline Markdown in custom titles
  joined to CJK body text under `eastAsianLineBreaks`.
- Mobile `768px` layout breakpoints are scoped to `@media screen`, so Blink's
  A4/Letter printable viewport (~680–703px) keeps desktop prose justification,
  spacing and hanging list markers instead of triggering mobile overrides.
- Numbered code blocks wrap long lines in print and hang per-row CSS counters
  (`--ln-start`) in the left margin across Blink and WebKit, matching the
  hanging note numbers of `#print-references ol`.
- CJK punctuation trimming (`text-spacing-trim: normal`, `"chws" 1`,
  `line-break: strict`) extends to post summaries and styled feed entries, drops
  the unparsed `text-spacing: auto-spaces normal` declaration, and turns off
  `text-autospace` and OpenType punctuation features inside `<pre>` blocks so
  full-width characters and ASCII tables keep monospace alignment.
- `typeset-content.html` skips inline `<code>` during ruby and CJK whitespace
  passes, preserves typed spaces next to symbol-edged `<code>`/`<kbd>`/`<samp>`
  adjacent to ideographs, collapses CJK-to-CJK spaces across single-character
  runs, and places a `<wbr>` ahead of the final CJK break unit before
  ASCII-leading inline tags so Blink's cross-element `text-autospace` overflow
  fallback cannot rewind an entire CJK run and open a justification river.
- `tools/build_search_index.py` indexes both the base words and the annotations
  of `<ruby>` runs and unwraps `[text]{.}` emphasis marks while holding fenced
  and multi-backtick inline code spans in placeholders so code literals and `<`
  inequalities across lines are never rewritten.
- Atom entries link their author to `params.author.url`, the key the README
  and the JSON-LD use; they read `author.uri`, which no site sets, and fell
  back to the home page.
- The RSS and Atom feeds carry the same pages: `services.rss.limit` when the
  site sets one, otherwise 25. Atom was capped at 25 whatever the limit.
- The sitemap honours Hugo's `sitemap: { disable: true }` front matter.
- A section page's post count is the number of posts it lists, not of its
  direct children.
- Links in an X post no longer draw two lines on hover, an underline over
  the base link's bottom border: links in the post's text are prose links,
  and the byline link is a plain link, grey until hovered.
- `user-select` carries its `-webkit-` prefix, which Safari at the supported
  floor still needs.
- No more deprecation notices from Hugo 0.169: the feeds and the page title no
  longer read `.Params.date` or `.Params.title`, and the language falls back
  through `Language.Locale` instead of the deprecated `LanguageCode`.
- Keyboard navigation and WAI-ARIA compliance across interactive controls:
  `Tab` skips Chroma's line-number `<pre>`, and a code `<pre>` is a Tab stop
  only while its lines overflow and need scrolling (the line-number table is
  presentational); clicking prose and pressing `Space` no longer outlines
  `<main>`; the search modal uses a valid ARIA 1.2 combobox/listbox with
  `aria-activedescendant` and reads out loading, failure and the result count
  through a live region of its own (new i18n key `searchResultCount`); TOC, pager,
  post-tag group, overlay focus-out, feed URL copy and sitemap filter/sort
  controls expose standard landmark and state semantics.

### Deprecated

- The `excludedTypes` parameter, which now logs a warning when set. It still
  works, and its default still keeps root-level pages (type `page`) out of
  section and term lists; both go in the next major version. To publish a
  page but keep it out of every list, use Hugo's own `build: { list: never }`.

### Removed

- The undocumented `hidden` front matter variable, which only some lists
  honoured; use `build: { list: never }`.

## [1.4.0] - 2026-11-08

Code blocks whose hostnames, paths and versions a reader can change in
place; feeds and a sitemap that write every time in UTC and show it in the
reader's own time zone; and comments that open in the page's theme.
Requires Hugo 0.158.0 or later, as before.

### Added

- Interactive code parameters (`code_vars` in front matter). A post can list
  named parameters with their default values and descriptions; a collapsible
  parameter panel is placed above the first matching code block, and matching
  literals inside highlighted code blocks (except blocks with
  `{code_vars="false"}`) are wrapped in `<var class="code-var">` (including
  regex-escaped `\.` and pipe-separated `a|b|c` variants) and kept in sync
  across the page, the copy button and the URL query string, with a warning
  banner and per-block status badges when values are modified or pre-filled from
  a link (new i18n keys `codeVarsTitle`, `codeVarsHint`, `codeVarsUrlNotice`,
  `codeVarsReset`, `codeVarModified`, `codeVarsModifiedBadge` and
  `codeVarsUrlBadge`; new properties `--code-var-bg`, `--code-var-hover-bg`,
  `--code-var-border` and `--code-var-hover-border`).

### Changed

- The RSS feed and the sitemap write their times in UTC, as the Atom feed
  already did. They used the build machine's offset, so the same instant was
  spelled differently depending on where and when the site was built, and
  string order was not time order across a DST change. The instants are
  unchanged. The styled feed and sitemap pages show these times in the
  reader's time zone, with the UTC time as the tooltip.
- The sitemap page breaks ties in time in a fixed order: posts, pages,
  categories, then tags; posts newest path first, the others alphabetically.
  Sorting by time in either direction keeps that order for ties.
- Article text is justified again, and no longer sets `text-wrap: pretty`.
  Start alignment left a ragged right edge wherever a line ended on trimmed
  punctuation or a Latin run, and WebKit's `pretty` broke lines early across
  the whole paragraph, which made it worse.

### Fixed

- A diagram printed from a dark page is in Mermaid's light palette. Mermaid
  writes its node and edge-label fills into the SVG, which is printed even
  with background graphics off, so a dark diagram printed as dark blocks.
  Diagrams are no longer split across pages, and do not take the print
  background of code blocks.
- The site subtitle in the header no longer collapses to 220px between 768px
  and 960px. Its width is now `35em`, and it shrinks with the viewport down
  to the mobile layout.
- Remark42 comments open in the page's theme. The widget used to load
  light and switch to dark only after it reported ready, so on a dark page the
  comments came up light first, or stayed light if the switch was lost.
  `theme.js` no longer resends the theme on a timer after the widget loads:
  a change made before the widget script runs goes into `remark_config`, and
  one made while the comments are loading is sent again once they first
  report their height.

## [1.3.0] - 2026-10-14

A printed article that ends with its permalink as a QR code; search
results that link each page where Hugo publishes it; and Chinese and
Japanese UI strings that leave the gap between CJK and Latin text to CSS.
Requires Hugo 0.158.0 or later, as before. The search index must be
rebuilt with this version's `build_search_index.py`, which now runs `hugo`.

### Added

- A printed article ends with its permalink, as a QR code and in full. The
  codes are generated at build time into `qr/`, one small PNG per page, and
  are fetched only when a page is printed. A caption says what scanning is
  for: reading online, and joining the discussion where comments are enabled
  (new i18n keys `printPermalink` and `printPermalinkDiscuss`). The site's
  title is printed with it, as print hides the header and footer that name
  the site. The screen is unchanged.
- `check.py --public` checks that every search result links a published page.

### Changed

- The Chinese and Japanese UI strings no longer type a space between CJK and
  Latin text or numbers: `text-autospace` adds a narrower gap where CSS
  renders them, as it does in posts. Their parentheticals take full-width
  parentheses, `全部标签（A-Z）`. Where CSS does not reach -- a page title, a
  tooltip, the search box placeholder -- the two now meet without a gap.
- KaTeX 0.19.0 replaces 0.18.9. Its stylesheet falls back to the browser's
  math font before Times New Roman for a character the KaTeX fonts lack. The
  fonts are unchanged.
- polyxslt 1.1.0 replaces 1.0.0. A transformation takes less time, by 35 to
  55 % in polyxslt's own benchmark of a feed and a sitemap stylesheet. The
  html output method no longer adds `<meta charset>` to a `<head>` that
  lacks one; `feed.xsl` writes its own, so the rendered feed is the same.

### Fixed

- The X logo of an embedded post is printed. It is painted as a masked
  background, which browsers leave out of print unless the reader turns on
  background graphics.
- `build_search_index.py` linked a post at its file name as written, where
  Hugo lowercases it: `CVE-2024-4317.md` is published as `cve-2024-4317/`, and
  its search result was a 404 on a server with a case-sensitive file system.
  The tool no longer works URLs out itself: it indexes the pages `hugo list
  published` reports, with the URL, title and date Hugo gives each, so `slug`,
  `url`, `[permalinks]` and the site's configuration apply as in the build,
  and a title with escaped quotes in it is no longer cut short at them. It
  needs `hugo` on the `PATH`, or `--hugo`. `--base-url` defaults to the site's
  `baseURL` rather than `/`, and a post Hugo does not publish -- a draft, or
  one dated in the future or past its expiry -- is no longer indexed. The
  search index must be rebuilt.

## [1.2.0] - 2026-10-03

A search that reads both Chinese scripts, forgives a misspelt word and loads
an index half the size; a deeper dark palette, with panels and embeds as
blocks of ground; and links that stay inside a site deployed under a subpath.
Requires Hugo 0.158.0 or later, as before. The search index must be rebuilt
with this version's `build_search_index.py`.

### Added

- A specimen page in the example site, `posts/specimen/`, with every component
  the theme renders on one page. Every push to `main`, and a manual run of the
  CI workflow, publishes the example site to GitHub Pages.
- `search.fingerprint = false` publishes the search indexes from `assets/` at
  fixed URLs. Every page embeds their URLs, so with a fingerprint any post edit
  changes every page; without one, the server must have browsers revalidate the
  two files. README.md has an nginx example. The default is unchanged.
- A search in Simplified or Traditional Chinese finds posts in either script.
  `build_search_index.py` indexes Traditional characters as their Simplified
  forms, from the character table of OpenCC 1.4.2, now vendored in
  `tools/vendor/opencc/`, and puts the pairs a query can need in the index,
  where `search.js` folds the query with them. `--keep-traditional` turns this
  off. An index built earlier still works, without the folding.
- A misspelt Latin word in a search is matched to the terms one edit away: a
  character missing, extra or wrong, or two swapped, so `freebds` finds
  FreeBSD. Only for a word of four characters or more that is neither a term
  nor the start of one, so no search that found something before changes.
- The stop words `build_search_index.py` leaves out of the index are in
  `tools/stopwords.txt`, and a site's own `data/stopwords.txt` is added to
  them. `--extra-stopwords` adds another file, and `--stopwords` replaces the
  theme's list. The indexer also leaves out MD5, SHA-1 and SHA-256 digests,
  words longer than 64 characters, and numbers of fewer than three
  significant digits.
- `tools/search_harness.mjs --old-index` and `--old-body` give the `--compare`
  script its own index, for a change to the index format.

### Changed

- In print, an article's footnotes and its external links are numbered as one
  sequence and listed together as "Notes" (注释), after the text and before
  the tags. They were two lists, both counting from 1 and separated by the
  tags, headed "References" (参考文献) though the second held link URLs. A
  link inside a footnote now has its URL in brackets after it instead of a
  note of its own. The screen is unchanged. The `printReferences` i18n key
  keeps its name; a site that overrides it should reword it to match.
- The search indexes hold their terms and posting lists as two strings, with
  each posting list gap-encoded, instead of an object of arrays. On a blog of
  1,950 posts the body index went from 1.8 MB to 0.9 MB (527 KB to 432 KB with
  Brotli) and loads in about a third of the time; results are unchanged. An
  index must be rebuilt with this version's `build_search_index.py`: `search.js`
  reports one from an earlier version as an unsupported format.
- `build_search_index.py` indexes the whole body of a post. It stopped at 6,000
  characters, so a word further into a long post could not be found.
  `--max-body-chars` still sets a limit, and `0`, now the default, means none.
- Sidebar panels, the table of contents, X embeds, the pagination and
  code-copy buttons and the feed address box are blocks of ground with no
  hairline border, as quotes and callouts already were: panels and embeds on
  `--ground` instead of a bordered `--surface`. In forced-colours mode they
  take a system-colour border.
- The labels of the table of contents and the sidebar panels, and the X
  embed's source row, are bands of a new `--ground-head` across the block's
  full width: the same warm tint as `--ground`, a step deeper. A panel's
  first label caps it and the rest divide it.
- The sticky header, on the site and on the feed and sitemap pages, is frosted
  glass again: `--bg` at 82% over a 16px backdrop blur, in place of the opaque
  ground of 1.1.0.
- The dark palette is deeper, so the page does not glow at night: `--bg` is
  `#151514`, and the surfaces, grounds, callout grounds and code ground step
  down with it, keeping their tiers. Headings are 白鼠 `#DCDDDD`, body text
  `#CFCFCE` and secondary text `#989896`; the table header is `#2D2C28`.
  Strings in code are 白群 `#83CCD2` and variables 飴色 `#DEB068`, so that no
  syntax colour is brighter than body text on the deeper ground. A site
  that redefines only some of the dark colour properties should check them
  against the new ones.

### Fixed

- A site deployed under a subpath (`baseURL = "https://example.org/blog/"`)
  had links that left it: a category link whose term page was not found by
  its urlized name, which is every non-Latin category; the "all categories"
  and "all tags" links in the sidebars; the home links on the 404, feed and
  sitemap pages; the Atom feed's `id` and author `uri`; the Mermaid script;
  the default social image; and the fallback search index URL. All of them
  were built from a path with a leading slash, which `relURL` and `absURL`
  resolve against the host rather than the `baseURL`.
- `build_search_index.py --base-url` did not prefix a page whose front matter
  sets `url`, so under a subpath its search result linked outside the site.
- A reader in dark mode saw a white flash on every navigation: the page was
  painted light and turned dark once `main.js` ran. The mode is now set in
  `<head>`, before the first paint.
- The X logo in an embed was inline SVG, which reached the feeds with the
  post: most readers dropped it, and one that kept it drew it at the full
  column width. It is drawn in CSS now, so a feed carries no logo and the site
  looks as before.
- A search for a word with a hyphen, an underscore or a full stop in it found
  nothing: `utf-8`, `x86_64`, `node.js`. The index holds the words between
  them, and the query was looked up whole.
- A search for part of a CJK word the index holds whole found unrelated posts:
  two characters of a three-character name were looked up one character at a
  time. A piece of the query that is no term but is inside one now matches the
  terms that hold it, weighted like a prefix.
- `build_search_index.py` indexed each `_index.md` as a post, with a URL that
  does not exist.
- `build_search_index.py` took every list in a post's front matter for its
  tags when they were written as a YAML block list, and read no categories
  written that way.
- A search term could be highlighted inside an HTML entity of a result's title
  or summary, breaking the entity.

## [1.1.0] - 2026-09-27

A new palette and code colours, feeds that render without browser XSLT, and
fixes to code fences and callouts. Requires Hugo 0.158.0 or later, as before.

### Added

- The Atom and RSS feeds load [polyxslt](https://github.com/delphij/polyxslt)
  1.0.0, so a browser without XSLT still renders them through `feed.xsl`. A
  browser that has XSLT never requests it, and feed readers ignore the element.
- auxmark and `fetch_x_embed.py` replace the t.co short links in a cached X
  embed with their destinations, so readers are not sent through X first.
  `--no-expand-links`, or `expand_links = false` in `.auxmark.toml`, keeps the
  short links. The cached JSON is still X's response as received.
- CSS custom properties a site may redefine: `--ground` (quotes, table stripes
  and quiet chrome), `--blockquote-bg`, `--radius-card`, `--table-head-bg` and
  `--table-head-fg`, and the syntax roles `--syntax-text`, `-keyword`,
  `-string`, `-constant`, `-function`, `-variable`, `-tag`, `-comment`,
  `-line-hl`, `-inserted-bg` and `-deleted-bg`.
- `tools/check_chroma.py` compares `syntax.css` with the classes the installed
  Chroma emits and checks the code inks' contrast in both modes. Run it after a
  Hugo upgrade; `assets/css/syntax-upgrade.md` describes the procedure.
- `tools/check.py` checks that the XSL stylesheets still parse as XML.

### Changed

- A new palette in traditional colours at their published values, light and
  dark. The dark mode is a warm charcoal with off-white ink. Every text colour
  clears 4.5:1 on each ground it is used on. README.md documents the roles.
- Quotes, callouts, embeds and the feed and sitemap banners share one card
  style: a tinted ground with no accent rail and an 8px radius. `--radius`
  remains, as an alias of `--radius-card`.
- Table headers take `--table-head-bg` and `--table-head-fg` instead of
  `--paper`. A site that redefined `--paper` to style its tables should
  redefine these instead.
- Code is coloured by role through the `--syntax-*` properties, the same in
  both modes apart from the colours. `syntax-dark.css` is gone.
- Keyboard focus is the link blue in both modes, and every transition and
  animation honours `prefers-reduced-motion`.
- The sticky header has an opaque ground instead of a blur. The search dialog
  is restyled, keeps its input's focus ring, and its close button is a 44px
  target.
- The element defaults and Markdown components are in `prose.css`, shared by
  the site and the feed and sitemap pages, which used to carry their own
  copies.
- `render_xsl_companions.sh` skips a document that loads polyxslt, and removes
  a companion an earlier build left beside it. Out of the box only the sitemap
  gets a companion now. A server set up as README.md describes needs no change:
  a feed without a companion is served as XML.
- The tweet downloader spaces its requests at least `request_interval` seconds
  (default 1) apart per host, `fetch_x_embed.py --batch` included, and its
  retries honour `Retry-After`.

### Fixed

- A code fence's `hl_lines` highlighted the line below the one asked for, and
  nothing with `linenostart`. Its own `linenos` lost to the default.
- With `eastAsianLineBreaks`, a callout's body became its title, and a custom
  title swallowed the text below it.
- Firefox showed feed entries as literal markup and drew no feed icon.
- A feed entry title containing `<` was parsed as markup.
- Lists inside a feed entry took nested-list markers.
- Consecutive highlighted code blocks touched, and a line-numbered block hung
  into the margin in print.

## [1.0.0] - 2026-09-23

First stable release. Requires Hugo 0.158.0 or later, standard edition.

### Added

- Hugo Module support: import `github.com/delphij/chaos-theme` instead of
  adding a submodule.
- A table render hook, so Markdown tables are the same on every supported Hugo
  version and in the feeds.
- A `series` translation in all five languages.
- Continuous integration: the example site is built under `--panicOnWarning`
  with the minimum and the latest Hugo, then checked with `tools/check.py`.
- Release tarballs: pushing a `v*` tag publishes a GitHub release with a
  `chaos-theme-<tag>.tar.xz` that extracts to `chaos/`, and this file's
  section for the version as its notes.

### Changed

- The theme's `hugo.toml` keeps only settings Hugo merges from a theme. The
  site-level keys it used to carry (`baseURL`, `title`, `locale`,
  `hasCJKLanguage`, `[outputs]`) were never read; `exampleSite/hugo.toml` is
  the configuration to start from.
- README screenshots use absolute URLs, so they show on themes.gohugo.io.

### Fixed

- Tables in the Atom and RSS feeds no longer carry Hugo's pretty-printing
  indentation.
- A section or taxonomy the theme has no translation for (`pages`, `notes`)
  no longer logs a missing-translation warning on every build.
- `tools/check.py` no longer reports the feeds' own indentation as leaked
  template whitespace when the site is built without `--minify`.

[Unreleased]: https://github.com/delphij/chaos-theme/compare/v1.9.0...HEAD
[1.9.0]: https://github.com/delphij/chaos-theme/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/delphij/chaos-theme/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/delphij/chaos-theme/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/delphij/chaos-theme/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/delphij/chaos-theme/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/delphij/chaos-theme/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/delphij/chaos-theme/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/delphij/chaos-theme/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/delphij/chaos-theme/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/delphij/chaos-theme/releases/tag/v1.0.0
