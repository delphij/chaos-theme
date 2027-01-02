# Search, Sharing, Comments & Embeds

← Back to [README](../README.md) · [简体中文](../README.zh-CN.md) · [Live Demo](https://delphij.github.io/chaos-theme/)

## Client-Side Full-Text Search

Chaos includes a zero-dependency, privacy-preserving, high-performance client-side full-text search engine powered by an offline inverted index.

### Architecture: Progressive Two-Tier Indexing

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

### 1. Enable in Site Configuration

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

### 2. Generate Search Index During Build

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

### 3. Technical Code & Keyword Preservation

Unlike generic blog themes that strip code, Chaos **fully indexes technical code content**:
- **Inline Code (`` `identifier` ``)**: Variable names, struct members, error constants, and CLI flags are preserved.
- **Code Blocks (```` ```lang ... ``` ````)**: Kernel function names, panic backtraces, data structures (e.g. `fatEntry`, `kmem_alloc`), and configuration blocks are fully searchable.
- **Simplified and Traditional Chinese**: A search in either script finds posts in either. The index holds Traditional characters as their Simplified forms, from the character table of the vendored [OpenCC](https://github.com/BYVoid/OpenCC) (Apache License 2.0), and carries the pairs a query can need, about 5 KB compressed on a blog of 1,950 posts, with a `foldCredit` string naming their source and license. Results show titles as they were written.
- **Misspelt words**: A Latin word of four characters or more that is neither in the index nor the start of a word in it is matched to the words one edit away (a character missing, extra or wrong, or two swapped), at a lower weight: `freebds` finds FreeBSD.
- **Part of a word**: A piece of a CJK word that the index holds whole, such as two characters of a three-character name, matches the words that contain it.
- **Ruby & Emphasis Marks**: Both the base words and the annotations of `[文字]{注音}` / `[文字]^(zhùyīn)` ruby runs are indexed, and `[文字]{.}` emphasis marks unwrap cleanly while fenced and inline code spans stay untouched.
- **CJK Segmentation**: Vendored `jieba` segments mixed Chinese and English prose with domain-specific technical symbol preservation (e.g. `C++`, `C#`, `.NET`, `Google+`, `TCP/IP`).

### 4. Ranking Algorithm & Scoring Weights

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

### 5. Search & Indexing Controls (Front Matter)

Control per-post visibility and ranking via front matter (YAML is recommended for Markdown editor compatibility; TOML is equally supported):

```yaml
---
title: "FreeBSD Kernel Debugging"
date: 2026-09-21T00:00:00-07:00
description: "Practical guide to analyzing kernel crash dumps with kgdb"
tags: ["FreeBSD", "Kernel", "Debugging"]

# Search Controls
deprecated: false    # Set true to demote (0.25x score) and show [Deprecated] badge
searchHidden: false  # Set true to exclude from on-site search (search engines unaffected)
noindex: false       # Set true to hide from search engines, on-site search, and sitemap.xml
---
```

<details>
<summary>TOML equivalent</summary>

```toml
+++
title = "FreeBSD Kernel Debugging"
date = 2026-09-21T00:00:00-07:00
description = "Practical guide to analyzing kernel crash dumps with kgdb"
tags = ["FreeBSD", "Kernel", "Debugging"]
deprecated = false
searchHidden = false
noindex = false
+++
```

</details>

## Social Sharing & Comments

### Opt-In Share Bar & Text-Selection Sharing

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

### Remark42 Comments & Per-Page Opt-Out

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

## Media & Social Embeds

Embed YouTube videos (lazy-loaded 16:9 player on screen, automatically replaced in `@media print` with a compact QR code + `youtu.be/...` reference card, and wrapped with a direct watch link in RSS/Atom feeds):

```markdown
{{< youtube bzkRVzciAZg >}}
{{< youtube id="bzkRVzciAZg" title="Talk Title" start=42 >}}
```

Embed self-hosted video files via standard Markdown image syntax (handled by `render-image.html` rather than a custom shortcode — renders `<video controls playsinline loading="lazy" preload="metadata">`, fingerprints page-bundle videos for `build.publishResources = false`, wraps standalone titled videos in `<figure>`/`<figcaption>` without a duplicate `aria-label`, includes them in chronological lightbox gallery navigation and the filmstrip, swaps the unplayable player frame for a localized text placeholder in `@media print`, and degrades to a direct link in RSS/Atom feeds):

```markdown
![Clip description](/media/clip.mp4)
![Clip description](clip.mp4 "Clip Title")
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

Cached files are stored in `data/x_embeds/` and automatically used by the shortcode when available. When no cached file exists and live oEmbed retrieval fails (such as during offline builds), the `x` / `x_simple` shortcode logs a warning and renders a direct link to the X post inside the card rather than empty output. The tool sanitizes HTML by removing:
- All `<script>` tags (no tracking, no external dependencies)
- Event handlers (`onclick`, `onload`, etc.)
- Iframes and embeds (marked as comments for review)

Benefits:
- **Privacy**: No client-side requests to X, no tracking
- **Performance**: Faster page loads, works offline
- **Reliability**: Content survives if tweets are deleted
- **Version control**: Cached content can be committed to git

### Location Links (`place`)

Link physical locations without hardcoding a single map vendor's URL syntax in Markdown:

```markdown
{{< place "2000 N Shoreline Blvd, Mountain View, CA 94043" >}}
{{< place addr="1401 N Shoreline Blvd, Mountain View, CA 94043" label="Computer History Museum" >}}
{{< place addr="2000 N Shoreline Blvd, Mountain View, CA 94043" mode="search" lat="37.4216" lng="-122.0806" >}}
```

**Parameters** (positional `addr`, optional `label`; or named):
- `addr`: Human-readable street address (also used as the clipboard copy text; required unless both `lat` and `lng` are given).
- `label`: Optional short display text (defaults to `addr`, or `lat, lng` when coordinates only).
- `mode`: `"dir"` (directions, default) or `"search"` (place lookup).
- `lat`, `lng`: Optional WGS-84 coordinates; emitted as Schema.org `GeoCoordinates` and used directly in map URLs.
- `provider`: Optional per-link default HTTPS fallback (`"google"` or `"apple"`, overriding `[params.place] default`).

**Progressive Enhancement:**
- HTML output emits a plain HTTPS link wrapped in Schema.org `Place` microdata (never `<address>`, which HTML reserves for document/article contact info), so readers without JavaScript, RSS/Atom feeds, and printed pages get a clean, working link.
- `modules/place-popover.js` appends a compact trailing map-pin button (bound with Word Joiner so it never orphans). Clicking the address navigates directly to the default (or saved preferred) map; clicking the trailing button opens a top-layer popover offering **Google Maps**, **Apple Maps**, **Android `geo:`** (shown on Android only), and one-click **Copy address**. Choosing a provider persists in `localStorage` (`chaos:place-provider`) and updates all `.place-link` targets on the page.
