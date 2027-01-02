# Typography & Markdown Extensions

← Back to [README](../README.md) · [简体中文](../README.zh-CN.md) · [Live Demo](https://delphij.github.io/chaos-theme/)

All Markdown extensions and typography rules described below are demonstrated side-by-side in `exampleSite/content/posts/specimen/` (component overview) and `exampleSite/content/posts/typography-specimen/` (mixed CJK/Latin prose).

## Mathematics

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

## Ruby Annotations & CJK Emphasis Marks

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

## Inline Color Swatches & Categorical Markers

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

## CJK Typography & Soft Line Breaks

When `markup.goldmark.extensions.cjk` is enabled with `eastAsianLineBreaksStyle = "css3draft"`, source line breaks between East Asian characters and after full-width punctuation are collapsed at parse time without introducing stray spaces. Post-rendering typesetting (`layouts/_partials/_funcs/typeset-content.html`, shared with HTML and Atom/RSS feeds) additionally:

- Removes author-typed spaces between CJK and Latin/alphanumeric runs or prose tags (`strong`, `em`, `del`, `mark`, `a`, `ruby`), letting CSS `text-autospace: normal` supply a narrower proportional gap (~`2px` at `16px`).
- Preserves an author-typed space next to inline `<code>`, `<kbd>`, or `<samp>` when the adjacent character inside the code span is a symbol (such as `` `--bare` ``, `` `/usr/local` ``, or `` `sh(1)` ``), because `text-autospace` does not insert a gap between an ideograph and a symbol; adjacent full-width CJK punctuation still drops extra spaces.
- Inserts zero-width `<wbr>` break opportunities inside inline `<code>` of 16+ characters and bare URL links of 24+ characters (placing delimiters such as `.`, `/`, `\`, `?`, `#`, `_`, `::`, `->` at the start of the next line while keeping `./`, `../`, `~/`, `/.`, `://`, `..`, and IPv6 `::` intact), and bounds Blink's cross-tag `text-autospace` overflow fallback before inline elements opening with ASCII letters or digits.

## Alerts/Callouts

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

Each alert renders as a tinted Wairo card (`blockquote.alert`) at full body font size (unlike regular blockquotes, which are `0.95em`) with a localized heading and emoji (`NOTE` / `HISTORICAL` in indigo, `TIP` in forest green, `IMPORTANT` in persimmon amber, `WARNING` / `DISCLAIMER` in crimson rose, `CAUTION` in iris violet). Adding a `-` or `+` fold sign after `[!TYPE]`, or using the neutral `[!DETAILS]` type (which collapses by default and uses `--ground`/`--ground-head` without an emoji), renders a native `<details>`/`<summary>` disclosure card so secondary technical details stay out of the way while remaining searchable via browser Find-in-Page and expanding automatically in print. Adding `{.print-collapsed}` keeps an optional disclosure (such as a long plotting script) collapsed in print as a quiet muted line with a localized online-version hint (and a hover tooltip on screen); readers who expand it manually or via "Expand all" still print its full body. When an article contains two or more collapsible disclosures (`details:not(.code-vars-details)`), `modules/details-toggle.js` automatically mounts a compact "Expand all / Collapse all" control bar below the article header and a separate card below the sticky TOC on wide screens. Consecutive `[!TAB] Title` blocks render as a single-row tabbed card with scroll-driven edge fades and an external `⋯` native popover jump menu when the tablist overflows, while degrading to flat titled sections in print and Atom/RSS feeds. When `eastAsianLineBreaks` is enabled, keep `[!TYPE]` (and any optional custom title) on its own line and start body paragraphs on subsequent `>` lines.

## Auto-Titled Internal Links

Leaving the label empty on an internal Markdown link (`[](/notes/t/dkim/)` or `[](../other-post/)`) automatically resolves the target page's `.Title` at build time in HTML, Atom, and RSS outputs, so cross-references stay in sync if the target page is renamed. An unresolved internal target with empty link text emits a Hugo warning (which fails builds run with `--panicOnWarning`).

## Code Blocks & Mermaid Diagrams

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

## Interactive Code Parameters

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

## Responsive Images

All markdown images are handled automatically by the custom render hook:

```markdown
![Alt text](image.jpg)
```

- **Page bundle images**: Automatically processed into responsive `<img>` elements with WebP `srcset` conversion (animated GIFs stay GIFs), multiple viewport resolutions (360px, 640px, 960px, 1232px), 1x/2x DPR variants, and explicit `width`/`height` to eliminate Cumulative Layout Shift (CLS). Non-GIF/non-PNG/non-WebP raster sources are auto-oriented from EXIF metadata via `images.AutoOrient` (via `_funcs/auto-orient-image.html`), WebP sources pass through fingerprinted at full resolution with zero double-encoding, and PNG sources stay lossless PNG for lightbox zoom. Every browser at the theme's floor reads WebP, so no `<picture>` wrapper or duplicate fallback format is generated.
- **Native Markdown captions (`<figure>/<figcaption>`)**: When your site sets `[markup.goldmark.parser] wrapStandAloneImageWithinParagraph = false` in `hugo.toml`, a standalone Markdown image with a title (`![Alt](image.webp "Caption text")`) renders as a clean semantic `<figure>` with `<figcaption>` and no enclosing `<p>`, while multi-image paragraphs remain bare inside `<p>` for the justified image gallery.
- **SVG diagrams (`svgAdapt`)**: Page-bundle SVGs are adapted at build time by default (adding a missing `viewBox` from numeric `width`/`height`, stripping a full-canvas pure-white background `<rect>`, and inverting luminance in dark mode via `.svg-adapt` while keeping the source `.svg` untouched) and fingerprinted across HTML and Atom/RSS feeds (as are unresized GIFs) so updated graphics safely bust `immutable` caches. Disable `svgAdapt` per-image with a `#raw` fragment (`![Logo](logo.svg#raw)`), per-page with `svgAdapt: false` in front matter, or site-wide with `svgAdapt = false` under `[params]`.
- **Image Lightbox**: Left-clicking any article image opens a zero-dependency native `<dialog>` preview overlay with gallery navigation (`ArrowLeft`/`ArrowRight`/`Home`/`End`, `Shift+Arrow`/`PageUp`/`PageDown` fast stepping, touch swipe), inline article `<video>` playback in chronological order (scaled to fit the stage, auto-playing unless `prefers-reduced-motion` is set, and pausing on step or close), a uniform-height thumbnail filmstrip for posts with 5+ media items (compact 44px+ touch targets in mobile portrait, automatically tucked away on short landscape viewports `<= 539px` tall; centered `object-fit: cover` crops for ultra-wide panoramas and ultra-tall portraits; SVGs uncropped; video frames carry a `▶` badge), pointer-anchored wheel/pinch zoom (`100%`–`800%`), drag-to-pan when zoomed, double-click zoom toggle, keyboard zoom (`+`/`-`/`0`), localized controls, `Esc`/backdrop dismiss, and a direct original-file link (`↗`); modifier/middle-clicks and no-JS environments retain the plain `<a href>`.
- **Flat Panorama Support**: Raster images with aspect ratio `>= e` (`~2.718:1`, matching Hasselblad XPan `65:24`) and `width >= 1000px` are automatically marked `data-panorama="true"` (override with `#pano` or `#nopano` URL fragments) and display a subtle corner badge on screen (hidden in print); the lightbox applies the same rule to images the build could not measure, so a badge and the panorama viewer always go together. Opening a panorama starts with the full-width overview; whenever Fit Height expands the image horizontally beyond the stage (allowing up to `3×` upscaling on lower-resolution panoramas), a labeled Fit Height toggle appears in both the toolbar and at the bottom of the stage (also toggled via double-click or `F`). Entering Fit Height mode (or zooming any panorama wider than the stage) swaps the bottom thumbnail filmstrip for an interactive minimap scrub bar and enables horizontal trackpad/`Shift`+wheel/keyboard-arrow panning (`Shift`+Arrow steps between gallery images).
- **Justified image galleries**: Two or more consecutive lightbox images inside a plain paragraph (adjacent or separated by `<br>`) automatically arrange into justified equal-height Flexbox rows using each image's build-time aspect ratio (`--ar`), so mixed portrait and landscape photos align flush with zero bottom void, panoramas span a full row, and mobile (`<= 768px`) stacks single-column.
- **Self-hosted videos (`![Alt](clip.mp4 "Caption")`)**: Page-bundle, static, or remote `.mp4` / `.webm` / `.ogv` / `.mov` / `.m4v` files referenced with standard Markdown image syntax render as `<video controls playsinline loading="lazy" preload="metadata">` (fingerprinted when in a page bundle for `build.publishResources = false` compatibility, wrapped in `<figure>`/`<figcaption>` when standalone with a title without duplicate `aria-label`, kept unwrapped inline so native controls work directly and out of justified photo rows, included chronologically inside the lightbox gallery and filmstrip with a `▶` badge — scaled to fit the stage, auto-playing unless `prefers-reduced-motion` is set, and pausing on step or close — replaced in `@media print` by one framed, localized line (linked in exported PDFs and drawn from `data-print-text` so the text never reaches summaries, meta descriptions, or word counts), and degraded to a direct link in RSS/Atom feeds). Media fragments such as `#t=5` are preserved.
- **Static & relative paths**: Fall back to lazy-loaded `<img>` elements with subpath-aware `relURL` resolution, ignoring empty destinations.
- **Remote images & data URIs**: Rendered with native `loading="lazy"` and `decoding="async"`.

## Tables, Lists, Footnotes & Headings

- **Tables (`render-table.html`)**: Rendered cleanly across HTML and Atom/RSS feeds without extra indentation whitespace (keeping Hugo's `.WordCount` accurate for CJK cells), styled with `tabular-nums`, striped rows, an inverted/raised header row, and a `.table-wrap` horizontal scroll container (`overscroll-behavior-x: contain` with scroll-driven edge fades) on narrow screens. Table attribute lists placed immediately after a table (`{.class #id}`) are forwarded onto `<table>`; `{caption="..."}` emits a styled `<caption>` above the table, and `{.fixed}` switches to equal-width columns (`table-layout: fixed`) with multi-line wrapping headers (`thead th { white-space: normal }`).
- **Lists & blockquotes**: Unlike prose paragraphs (which are justified on desktop), lists, definition lists (`Term\n: Description`), task lists (`- [x]`), and blockquotes stay left-aligned (`text-align: start`) with `tabular-nums` hanging markers so numbers and technical identifiers align cleanly. Task list items drop the bullet only on checkbox items (so mixed lists keep regular bullets and share one text margin), hang the checkbox in the left marker gutter, and become clickable via `modules/task-list.js`. On article pages, checkbox changes persist locally as Markdown deltas in `localStorage` (keyed by `chaos:task:<RelPermalink>` and a footnote-renumber-safe item text hash; nothing is written until a reader clicks a checkbox, returning all items to defaults removes the entry, entries are capped at 50 pages by recency, changes sync across tabs via `storage` and bfcache `pageshow` events, and cookies/URLs are never touched). An expanded invisible hit target covers the checkbox gutter across desktop and touch pointers without turning prose text into a click target. A compact bar above the first persistable list (placed outside enclosing `<details>` blocks, with a matching card below the sticky TOC on wide screens) appears only when items diverge from their defaults or await undo after reset, offering Reset/Undo, Revert session (with hover/focus preview of affected items), and a saved-date reminder after 30+ days. Configure defaults via `params.taskListPersist` (`true` by default; overridable per page in front matter or per list with `{.task-nopersist}` / `{.task-persist}`). Checked-item text styling is configurable via `params.taskListChecked` (`"none"` default, `"muted"`, or `"strikethrough"`), overridable per page in front matter or per list with `{.task-plain}`, `{.task-muted}`, or `{.task-strike}`. Appending `{.cols}` to an unordered or ordered list arranges short items into an auto-fit multi-column grid (customizable via `style="--col-min: 13rem"`, tucking markers inside each cell on `ol.cols`) that collapses to a single column on narrow viewports.
- **Vertical CJK blocks (`{.vertical}`)**: Append `{.vertical}` to a blockquote or paragraph for a scoped traditional `writing-mode: vertical-rl` card (`1.25rem` Songti/Mincho serif on the quiet borderless blockquote surface, with `text-spacing-trim: space-first` and `"vchw" 1` vertical contextual punctuation squeezing where supported by the font, leaving surrounding horizontal prose, navigation, code, and feeds untouched). Supports optional inter-column hairlines (`{.vertical .ruled}` for 乌丝栏, `{.vertical .ruled .red-ruled}` for 朱丝栏), custom sheet dimensions (`rows=N` for characters per column, `height="28em"`, or `cols=N` for columns per sheet; `vertical-sheets.js` continuously flows paragraphs across vertically stacked sheets with CJK kinsoku split adjustments, no horizontal scrollbar, and a per-block "Switch to horizontal" toggle that degrades the card to a horizontal blockquote with inline parenthetical notes), optional opening column titles (`title="..."`, indented two characters by default or flush-top with `.title-flush`, without polluting the page TOC), `— Attribution` colophons (`p.quote-by`), honorific elevation (full-width space `　` for 挪抬, leading `^` / `^^` for 单抬 / 双抬 protruding into the top margin), inline double-column notes (`((note))` -> `.jiazhu`, or interlinear right-gutter commentary via `((:note))` / `{.side-notes}` -> `.pangpi`, plus `[target]{((note))}` / `[target]{((:note))}` to bind a note to its phrase for start alignment and paired loupe display; all degrading to `（note）` in feeds), and hollow circle marks (`[text]{o}` alongside `[text]{.}` emphasis dots, plus `[text]{+}` / `[text]{-}` for inline larger/smaller characters such as inscriptions or right-offset humble self-references).
- **Opt-in serif mode (`bodyFont = "serif"`)**: Off by default (`"sans"`). Setting `bodyFont = "serif"` in `[params]` (or per page in front matter) switches the site default typography (`--font-body`) to vendored **STIX Two Text** (Roman & Italic variable Latin/Pinyin subset) plus **Source Han Serif SC** (or locale-appropriate CJK serif), and pairs code/dates with vendored **IBM Plex Mono** — backed by metric-calibrated Latin, CJK, and monospace local fallback overrides to prevent CLS, preloading `STIX Two Text` Roman + `IBM Plex Mono` Regular instead of `Noto Sans Mono`, and normalizing inline monospace x-height via `font-size-adjust`. Applies consistently across HTML pages, `feed.xsl`, and `sitemap.xsl` while keeping ruby glosses, footnote markers, and micro buttons in `--font-sans`.
- **Opt-in self-hosted CJK webfonts (`[params.webfonts]`)**: Off by default (zero external requests; desktop OSes keep using local KaiTi/Songti stacks). Set `[params.webfonts] enable = true` in site config and run `python3 themes/chaos/tools/fetch_webfonts.py` once before `hugo` to assemble same-origin `.woff2` slices under `static/_fonts/` from the pinned SHA-512 descriptor in `assets/data/webfonts.json` (overridable per site). Pre-sliced `type: "npm"` entries use only the Python 3 standard library; `type: "otf"` entries (Kaiyuan Kai SC and Adobe's `SourceHanSerifCN-Regular.otf` / `SourceHanSerifCN-SemiBold.otf` with configurable `fontWeight` and `fontDisplay`, sliced with `vert`/`vrt2`/`vhal`/`vkrn` preserved, core ASCII/CJK punctuation locked in slice `0`, and Han characters ranked deterministically into frequency-tiered `base32hex`-named slices using the theme's vendored `jieba` word-frequency table with Python's built-in GB2312 level-1/2 fallback) require `fonttools` and `brotli` (`pip install fonttools brotli`) on the initial build. Subsequent runs verify `.ready` markers and skip with zero network calls or extra dependencies, while upstream downloads are cached with SHA-512 verification in `${XDG_CACHE_HOME:-~/.cache}/chaos-webfonts/`. Add `static/_fonts/` and `assets/_fonts/` to `.gitignore` to keep generated font assets out of Git.
- **Standalone quotes (`blockquote.quote`)**: Append `{.quote}` below a blockquote to style it as an epigraph/quote card (`1.05em` body with generous padding); when the blockquote has multiple paragraphs and its final paragraph opens with a dash (`— Author`, `——作者`, `―` or `--`), `render-blockquote.html` marks that paragraph `p.quote-by` and it is right-aligned in `--muted` at `0.85em` as the attribution. A final paragraph without the dash stays part of the quote.
- **Dialogue (`dl.dialogue`)**: Append `{.dialogue}` directly below a Markdown definition list (requires `[markup.goldmark.parser.attribute] block = true`, enabled in the theme config) for a monochrome Japanese *taidan*/*gikyoku* editorial layout: semibold `--heading` speaker labels by default for interviews, or subdued `--muted` stage cues via `{.dialogue .script}` (with left-aligned speech and tighter turn spacing) for playscripts and placeholder codes (`p1`/`p2`). Italicized parenthetical or tortoise-shell bracketed stage directions (`*（…）*`, `*〔…〕*`) are automatically tagged with `<em class="stage">` for smaller `--muted` typography, while long standalone scene descriptions (60+ chars including brackets, or explicit `{.stage-scene}`) receive `p.stage.stage-scene` to keep body size and ink (explicit `{.stage}` opts out of the length promotion). Consecutive speaker lines before one `: ` entry (`A\nB\n: Line`) mark a line spoken in unison: on desktop and print the names stack against a hairline square bracket (`┐…┘`) centered in the column gap with the line's first row centered on the stack (up to four speakers), and on mobile (`<= 768px`) the names run inline separated by `、` (or `, ` in non-CJK locales). On desktop, tablet, and print (outside blockquotes), speaker labels hang into the available left margin—compressing smoothly from `5.5em` to `4.2em` and gliding into the measure as viewport space narrows—so consecutive dialogue blocks always share one vertical speech axis; mobile (`<= 768px`) stacks speaker above speech.
- **Series navigation (`.series-nav`)**: Posts sharing a `series` taxonomy term render an end-of-article table of contents ordered chronologically (`ByDate`) with an in-series `Previous` / `Next` pager at the bottom of the card.
- **Bilingual parallel text (`dl.bilingual`)**: Append `{.bilingual}` below a definition list (`Primary\n: Reference`) for side-by-side two-column parallel prose using `fit-content(N%) minmax(0, 1fr)` (`44%` cap, `~44% : 56%`, with `0.9em`/`--muted` reference column by default so dense Chinese and verbose English balance while short-line poetry keeps column 2 snug at `column-gap`; `{.bilingual .even}` for a `50%` cap with equal typography; or `{.bilingual .wide-ref}` for a `38%` cap), stacking primary-above-reference on mobile (`<= 768px`). Adding `{.axis}` (`{.bilingual .axis}`) switches to fixed column widths (`minmax(0, N%) minmax(0, 1fr)`) with flush-right `<dt>` and flush-left `<dd>` aligned on baseline along an invisible vertical gutter—sharing the same `44%` / `.even` `50%` / `.wide-ref` `38%` ratio ladder so consecutive lists align on one spine—and collapses to a stacked flush-left definition list on mobile (`<= 768px`). Combining with dialogue (`{.dialogue .bilingual}` or `{.dialogue .script .bilingual}`) keeps speaker labels in `<dt>` (hanging in the left gutter on desktop/print) and pairs consecutive `: ` entries (`dd:nth-of-type(odd)` primary, `dd:nth-of-type(even)` reference) side by side, also supporting `.even` and `.wide-ref`. `bilingual-select.js` locks drag-selection to the column where the pointer starts while the columns are side by side (hold `Alt`/`Option`, start outside the list, or press `Ctrl`/`Cmd+A` to select both).
- **Keep spaces (`{.keep-space}`)**: Append `{.keep-space}` to a paragraph, blockquote, list, or definition list to exempt it from `typeset-content.html` CJK whitespace stripping (e.g., poetic caesura spaces), including spaces next to inline tags; ruby, emphasis dots and `<wbr>` still apply. The block must not contain a nested element of its own kind (e.g. a sublist inside a keep-space list).
- **Copybook character grid (`p.mizige`)**: Append `{.mizige}` below a paragraph (e.g. `[守株待兔]{shǒu zhū dài tù}\n{.mizige}`) to set its characters in centered, cinnabar-ruled *mi-zi-ge* (`米字格`) copybook squares (`72px` on desktop, `60px` on mobile, `41pt` in print) using metric-calibrated Regular KaiTi (`--font-mizige`, `74%` cell ratio) with upright sans-serif `<rt>` glosses centered above each square; whole-word ruby splits 1-to-1 when character and space-separated syllable counts match, unequal multi-character glosses span adjacent cells, punctuated clauses stay grouped (`4+4` with hanging end punctuation, falling back to `text-wrap: balance` within an overflowing clause), and following explanations stay in normal body paragraphs. The grid holds plain characters, ruby (hand-written `<ruby>` included, normalized to the same cells) and footnote references only: a hard line break (`<br>`) becomes a clause break like an ideographic space (`　`), and other inline markup (`*em*`, links, inline code) keeps its text but loses its tags, and `[字]{.}` loses its emphasis dots, since neither could straddle cells and clause breaks as valid HTML.
- **Footnotes & summary divider**: Standard Markdown footnotes (`[^id]`) appear at the bottom of the article with editorial back-links (`↑`, or `↑ N.1 N.2` for notes cited more than once). On screen, `modules/footnote-popover.js` opens a top-layer popover on the block-start side when hovering a marker (click to pin/unpin), and hovering a back-link previews the citing sentence with a clickable marker that jumps back to the citation; when printing, footnotes and cross-page links are unified into one numbered "Notes" list. Place `<!--more-->` on its own line to control where post list summaries truncate.
- **Custom heading IDs**: Append `{#custom-id}` to a heading (e.g. `## My Section {#my-section}`) for stable anchor links and TOC targets.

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
