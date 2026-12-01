#!/usr/bin/env python3
"""Self-checks for the Chaos theme.

Catches the classes of mistake this theme has actually shipped, each of which
was found by hand and none of which a build error would have surfaced. Run it
after a build:

    python3 themes/chaos/tools/check.py --public public

Needs nothing but Python 3, which tools/build_search_index.py already requires,
so it is cheap enough to belong in a build rather than in someone's habits: a
site's build script should run it after hugo and before anything
post-processes the output. It is not part of `hugo` itself, and `hugo` alone
still builds the theme.

Hugo already covers what it can, and the build runs it under
--printI18nWarnings --printPathWarnings --panicOnWarning. What is here is what
Hugo has no opinion about.
"""

import argparse
import html.entities
from html.parser import HTMLParser
import json
import re
import sys
import urllib.parse
import xml.etree.ElementTree as ET
from pathlib import Path

from _progress import Progress, add_progress_args

CJK = re.compile(r'[㐀-䶿一-鿿぀-ヿ가-힯]')

failures = []
warnings = []
notes = []


def fail(check, message):
    failures.append((check, message))


def warn(check, message):
    warnings.append((check, message))


def strip_comments(text, suffix):
    """Remove comments so a check sees only what the file actually emits."""
    if suffix in ('.html', '.xsl'):
        # Go template comments, which is where this theme documents itself.
        text = re.sub(r'\{\{-?\s*/\*.*?\*/\s*-?\}\}', '', text, flags=re.S)
        text = re.sub(r'<!--.*?-->', '', text, flags=re.S)
    if suffix in ('.js', '.css', '.html', '.xsl'):
        text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    if suffix == '.js':
        text = re.sub(r'(?m)^\s*//.*$', '', text)
    return text


def check_i18n_parity(theme):
    """Every language file defines exactly the same keys."""
    files = sorted((theme / 'i18n').glob('*.toml'))
    if not files:
        return
    keys = {f.name: {m.group(1) for m in re.finditer(r'(?m)^([A-Za-z0-9_]+)\s*=', f.read_text(encoding='utf-8'))}
            for f in files}
    reference = 'en-us.toml' if 'en-us.toml' in keys else files[0].name
    for name, ks in sorted(keys.items()):
        missing = keys[reference] - ks
        extra = ks - keys[reference]
        if missing:
            fail('i18n-parity', f'{name} is missing {len(missing)}: {", ".join(sorted(missing))}')
        if extra:
            fail('i18n-parity', f'{name} has {len(extra)} not in {reference}: {", ".join(sorted(extra))}')
    notes.append(f'i18n-parity: {len(files)} files, {len(keys[reference])} keys each')


def check_i18n_unused(theme):
    """No translated string that nothing renders.

    Three such strings had accumulated, one of them marking an error path that
    was never built.
    """
    ref = theme / 'i18n' / 'en-us.toml'
    if not ref.exists():
        return
    haystack = '\n'.join(p.read_text(encoding='utf-8', errors='replace')
                         for d in ('layouts', 'assets')
                         for p in (theme / d).rglob('*') if p.is_file())
    unused = [m.group(1) for m in re.finditer(r'(?m)^([A-Za-z0-9_]+)\s*=', ref.read_text(encoding='utf-8'))
              if m.group(1) not in haystack]
    if unused:
        fail('i18n-unused', f'{len(unused)} key(s) nothing references: {", ".join(unused)}')


def check_version_parity(theme):
    """theme.toml and hugo.toml declare the same minimum Hugo version.

    hugo.toml defines min under [module.hugoVersion], while theme.toml
    defines min_version. If one is bumped without the other, users or tools
    reading either file see conflicting minimum version requirements.
    """
    theme_toml = theme / 'theme.toml'
    hugo_toml = theme / 'hugo.toml'
    if not (theme_toml.exists() and hugo_toml.exists()):
        return

    m_theme = re.search(r'(?m)^\s*min_version\s*=\s*["\']([^"\']+)["\']', theme_toml.read_text(encoding='utf-8'))
    m_hugo = re.search(r'(?m)^\s*min\s*=\s*["\']([^"\']+)["\']', hugo_toml.read_text(encoding='utf-8'))

    v_theme = m_theme.group(1) if m_theme else None
    v_hugo = m_hugo.group(1) if m_hugo else None

    if not v_theme:
        fail('version-parity', 'theme.toml is missing min_version')
    elif not v_hugo:
        fail('version-parity', 'hugo.toml is missing [module.hugoVersion].min')
    elif v_theme != v_hugo:
        fail('version-parity', f'minimum Hugo version mismatch: theme.toml has {v_theme}, hugo.toml has {v_hugo}')
    else:
        notes.append(f'version-parity: Hugo >={v_theme}')


def check_no_cjk_literals(theme):
    """No CJK outside comments.

    A five-language theme that falls back to Chinese is worse than one that
    falls back to the untranslated string. Comments are exempt: the palette
    names its colours in Japanese, and several files quote CJK to explain what
    they do.
    """
    offenders = []
    for d in ('layouts', 'assets'):
        for p in sorted((theme / d).rglob('*')):
            if not p.is_file() or p.suffix not in ('.html', '.js', '.css', '.xsl'):
                continue
            body = strip_comments(p.read_text(encoding='utf-8', errors='replace'), p.suffix)
            for n, line in enumerate(body.split('\n'), 1):
                if CJK.search(line):
                    offenders.append(f'{p.relative_to(theme)}:{n}')
    if offenders:
        fail('cjk-literal', f'{len(offenders)}: {", ".join(offenders[:6])}')


def check_no_url_attr_i18n(theme):
    """No translated UI string inside a URL-typed attribute.

    Go's html/template classifies any attribute whose name contains a
    hyphen- or underscore-delimited token from {url, uri, src, href} (such as
    data-url-badge) as contentTypeURL, and percent-encodes non-ASCII characters
    into %e5%8f... without a warning.
    """
    pattern = re.compile(
        r'\b([\w:-]*(?:^|[-_:])(?:url|uri|src|href)(?:$|[-_:])[\w:-]*)\s*=\s*"[^"]*\{\{-?\s*T\s+',
        re.I,
    )
    offenders = []
    for p in sorted((theme / 'layouts').rglob('*.html')):
        body = strip_comments(p.read_text(encoding='utf-8', errors='replace'), '.html')
        for m in pattern.finditer(body):
            n = body[:m.start()].count('\n') + 1
            offenders.append(f'{p.relative_to(theme)}:{n} ({m.group(1)})')
    if offenders:
        fail('url-attr-i18n',
             f'{len(offenders)} translated string(s) in URL-typed attribute(s) '
             f'(html/template percent-encodes non-ASCII there): {", ".join(offenders)}')


def check_no_authored_inline_js(theme):
    """Scripts the theme writes live in assets/, not inside a template.

    The Mermaid glue sat inline for as long as it did because nothing said
    otherwise: it never reached js.Build, so it had no syntax target, no source
    map, no integrity hash, and could not be linted. Short blocks are fine --
    config objects, JSON-LD, a vendored loader -- so this only objects once a
    block is long enough to be code worth building.
    """
    limit = 8
    for p in sorted((theme / 'layouts').rglob('*')):
        if not p.is_file() or p.suffix not in ('.html', '.xsl'):
            continue
        text = p.read_text(encoding='utf-8', errors='replace')
        for m in re.finditer(r'<script([^>]*)>(.*?)</script>', text, flags=re.S):
            attrs, body = m.group(1), m.group(2)
            if 'src=' in attrs or 'ld+json' in attrs or 'speculationrules' in attrs:
                continue
            # A block that is one template action is a file from assets/.
            if len(re.sub(r'\{\{.*?\}\}', '', body, flags=re.S).strip(' \n\t[]<!CDATA') or '') == 0:
                continue
            lines = [l for l in body.strip().split('\n') if l.strip()]
            if len(lines) > limit:
                n = text[:m.start()].count('\n') + 1
                fail('inline-js', f'{p.relative_to(theme)}:{n} has {len(lines)} lines of script; '
                                  f'put it in assets/js/ and load it through foot/script.html')


def check_nav_active(public):
    """The menu's active entry is the page's own.

    `aria-current="page"` is a per-page statement, so any template that renders
    the header once and reuses it -- partialCached keyed on anything but the
    page -- ships one page's highlight to every other page, silently and
    nondeterministically, because Hugo renders pages in parallel. Nothing in a
    build objects: the markup is valid, just wrong, and wrong in a way that
    reaches screen readers.

    The converse is checked too, because it is the same statement read the
    other way and it is what an unresolvable menu says: entries configured
    with `url` rather than `pageRef` carry no page for Hugo to compare, so
    `IsMenuCurrent` is false everywhere and no page ever marks its own entry.
    """
    attrs_re = re.compile(r'''([\w:-]+)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))''')
    nav_re = re.compile(r'<nav[^>]*main-links[^>]*>(.*?)</nav>', re.S)
    canonical_re = re.compile(r'<link[^>]*rel=["\']?canonical["\']?[^>]*>', re.I)
    pager_re = re.compile(r'(?:^|/)page/\d+/$')

    def attrs(tag):
        return {m.group(1).lower(): (m.group(2) or m.group(3) or m.group(4) or '')
                for m in attrs_re.finditer(tag)}

    def split_url(url):
        """Host (empty when relative) and path, the path ending in a slash and
        a pager folded onto the page it pages."""
        host = ''
        m = re.match(r'[a-z]+://([^/]*)', url, flags=re.I)
        if m:
            host, url = m.group(1), url[m.end():]
        path = (url.split('?')[0].split('#')[0]) or '/'
        if not path.endswith('/'):
            path += '/'
        return host, pager_re.sub('/', path)

    checked = 0
    wrong, unmarked = [], []
    for f in sorted(public.rglob('*.html')):
        text = f.read_text(encoding='utf-8', errors='replace')
        nav = nav_re.search(text)
        if not nav:
            continue
        entries = [attrs(a) for a in re.findall(r'<a\s[^>]*>', nav.group(1))]
        entries = [a for a in entries if a.get('href')]
        if not entries:
            continue
        # The canonical link is what the page says its own URL is, and that is
        # what a menu entry has to agree with. A page without one -- 404.html
        # -- has no URL to compare against and is left alone.
        m = canonical_re.search(text)
        if not m:
            continue
        host, own = split_url(attrs(m.group(0)).get('href', ''))
        where = f.relative_to(public)
        # An off-site entry -- the feed link, someone else's page -- is nobody's
        # current page however its path reads.
        here = [split_url(a['href']) for a in entries]
        here = [path for h, path in here if h in ('', host)]
        marked = [split_url(a['href'])[1] for a in entries
                  if a.get('aria-current') == 'page']
        mine = [path for path in here if path == own]
        checked += 1
        if len(marked) > 1:
            wrong.append(f'{where} marks {len(marked)} entries')
        wrong += [f'{where} marks {href}, not {own}' for href in marked if href != own]
        if mine and not marked:
            unmarked.append(f'{where} ({mine[0]})')
    # One failure per kind: a header rendered once gets every page wrong, and a
    # menu Hugo cannot resolve misses every page it names. Either way the list
    # is as long as the site, and the first few say all of it.
    if wrong:
        fail('nav-active', f'{len(wrong)} page(s) mark a menu entry that is not their own '
                           f'-- is the header partialCached? {"; ".join(wrong[:3])}')
    if unmarked:
        fail('nav-active', f'{len(unmarked)} page(s) leave their own menu entry unmarked; '
                           f'entries need pageRef rather than url for Hugo to recognise '
                           f'them: {"; ".join(unmarked[:3])}')
    notes.append(f'nav-active: {checked} page(s) with a menu')


def check_feed_whitespace(public):
    """No template indentation inside the feeds.

    A render hook's output goes verbatim into .Content, which the feeds carry
    inside CDATA, and the XML minifier does not descend into character data --
    so a pretty-printed hook ships its indentation to every reader. Only the
    HTML page hid this, because --minify collapses it there.

    Space-indented tags are the signature: this theme's templates indent with
    spaces, while hand-written HTML in posts uses tabs.

    Only the CDATA sections are scanned. The feed's own elements are indented
    too unless the site was built with --minify, and that indentation is
    harmless -- counting it made the check fail on every unminified build.
    """
    for name in ('atom.xml', 'index.xml'):
        f = public / name
        if not f.exists():
            continue
        text = f.read_text(encoding='utf-8', errors='replace')
        hits = [h for cdata in re.findall(r'<!\[CDATA\[(.*?)\]\]>', text, re.S)
                for h in re.findall(r'\n +<[a-zA-Z/]', cdata)]
        if hits:
            fail('feed-whitespace', f'{name} carries {len(hits)} space-indented tag(s); '
                                    f'a template is emitting whitespace into .Content')
        else:
            notes.append(f'feed-whitespace: {name} clean')


def check_xsl_wellformed(public):
    """Every XSLT stylesheet the site ships parses as XML.

    Their CSS is inlined into the XSL, and a stray `&` from CSS nesting or a
    `<` in a stylesheet made both unparseable while Hugo built them without
    complaint; a browser then shows a parse error instead of the page.
    _funcs/get-xsl-css.html escapes them now; this keeps it that way.
    """
    for f in sorted(public.glob('*.xsl')):
        try:
            ET.parse(f)
        except ET.ParseError as e:
            fail('xsl-wellformed', f'{f.name}: {e}')
        else:
            notes.append(f'xsl-wellformed: {f.name}')


def check_search_links(public):
    """Every search result links a page the build published.

    build_search_index.py asks Hugo for the URLs before the build, so a build
    run with another baseURL or environment can publish elsewhere. It once
    worked the URLs out itself, and kept the case of CVE-2024-4317.md where
    Hugo publishes cve-2024-4317/, a 404 for that result. A case-insensitive
    file system -- macOS by default -- serves the wrong spelling anyway, so
    the comparison is against the directory names as written, not against
    what opens.
    """
    # search-index.json (or search-index.<hash>.json) at root or under params.data
    indexes = sorted(
        p for p in public.rglob('search-index*.json')
        if not p.name.startswith('search-index-body')
    )
    if not indexes:
        notes.append('search-links: no search index')
        return
    published = {'/' + f.parent.relative_to(public).as_posix() + '/' if f.parent != public else '/'
                 for f in public.rglob('index.html')}
    # The index links under the baseURL's path, which the output does not
    # contain: the home page's canonical link says what that path is.
    base = '/'
    home = public / 'index.html'
    if home.exists():
        for tag in re.findall(r'<link\s[^>]*>', home.read_text(encoding='utf-8', errors='replace'), re.I):
            if re.search(r'\brel=["\']?canonical\b', tag, re.I):
                m = re.search(r'\bhref=["\']?([^"\'\s>]+)', tag, re.I)
                if m:
                    base = urllib.parse.urlsplit(m.group(1)).path or '/'
                break
    for f in indexes:
        docs = json.loads(f.read_text(encoding='utf-8')).get('docs', [])
        missing = []
        for doc in docs:
            path = urllib.parse.unquote(urllib.parse.urlsplit(doc.get('url', '')).path)
            # Outside the baseURL's path is outside the site, wherever the
            # rest of it would lead.
            if not path.startswith(base) or '/' + path[len(base):] not in published:
                missing.append(doc.get('url', ''))
        if missing:
            fail('search-links', f'{f.name}: {len(missing)} search result(s) link a page that was not '
                                 f'published -- was the index built for the same baseURL as the site? '
                                 f'{"; ".join(missing[:3])}')
        else:
            notes.append(f'search-links: {f.name}, {len(docs)} result(s)')


def _source_markdown_prose(public, content, html_file):
    """Return Markdown source text for `html_file` with code blocks/spans stripped."""
    if not content:
        return ''
    rel = html_file.relative_to(public)
    parts = rel.parts[:-1] if rel.name == 'index.html' else rel.with_suffix('').parts
    candidates = []
    base = content.joinpath(*parts) if parts else content
    if base.is_dir():
        candidates.extend(sorted(base.glob('index*.md')))
        candidates.extend(sorted(base.glob('_index*.md')))
    md_file = base.with_suffix('.md') if parts else None
    if md_file and md_file.is_file():
        candidates.append(md_file)
    chunks = []
    for src in candidates:
        if not src.is_file():
            continue
        raw = src.read_text(encoding='utf-8', errors='replace')
        raw = re.sub(r'(?m)^```.*?^```', '', raw, flags=re.S)
        raw = re.sub(r'`[^`\n]+`', '', raw)
        chunks.append(raw)
    return '\n'.join(chunks)


def check_unparsed_strong(public, content=None):
    """No unparsed Markdown `**` or misparsed nested `<strong>` in rendered prose.

    Under CommonMark flanking delimiter rules, `**` adjacent to both a CJK
    character and punctuation (such as `的**[link](url)**`, `大写**`M`**`,
    `**Box 3（...）**与`, or `**3%–5%**的`) fails to open or close emphasis:
    - When a single bold span fails, literal `**` leaks into the HTML.
    - When two or more bold spans share a block and an earlier closing `**`
      fails right-flanking (becoming a nested opener instead), Goldmark
      consumes all `**` into nested `<strong>...<strong>...</strong>...</strong>`
      with zero literal `**` left behind.

    To avoid false positives on intentional literal asterisks:
    - Code, pre, script, style, math/katex, and SVG subtrees are skipped.
    - Outside `<strong>`, only paired `(?<!*)**(?!*)` (two or more within the
      same block element) are flagged, so lone `**` markers and `***`/`****`
      runs are ignored; inside `<strong>`, even a single `**` is flagged.
    - When a `content/` directory is available (via `--content` or inferred
      next to `--public`), escaped `\\*\\*` in the corresponding Markdown
      source is subtracted so intentional `\\*\\*` in prose is never flagged.
    """
    skip_tags = {'code', 'pre', 'script', 'style', 'textarea', 'title', 'math', 'svg'}
    block_tags = {'p', 'li', 'td', 'th', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
                  'summary', 'dd', 'dt', 'figcaption', 'blockquote'}
    star_re = re.compile(r'(?<!\*)\*\*(?!\*)')

    class BlockStarParser(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.skip_depth = 0
            self.skip_stack = []
            self.blocks = []
            self.strong_stack = []
            self.hits = []
            self.nested_hits = []

        def handle_starttag(self, tag, attrs):
            attr_map = dict(attrs)
            classes = set((attr_map.get('class') or '').split())
            is_skip = tag in skip_tags or 'katex' in classes
            self.skip_stack.append(is_skip)
            if is_skip:
                self.skip_depth += 1
            elif self.skip_depth == 0:
                if tag in block_tags:
                    self.blocks.append([])
                elif tag == 'br':
                    if self.blocks:
                        self.blocks[-1].append('\n')
                    if self.strong_stack:
                        self.strong_stack[-1][0].append('\n')
                if tag == 'strong':
                    if self.strong_stack:
                        self.strong_stack[-1][1] = True
                    self.strong_stack.append([[], False])

        def handle_endtag(self, tag):
            if self.skip_stack:
                if self.skip_stack.pop():
                    self.skip_depth = max(0, self.skip_depth - 1)
                    return
            if self.skip_depth != 0:
                return
            if tag == 'strong' and self.strong_stack:
                chunks, has_nested = self.strong_stack.pop()
                text = ''.join(chunks)
                if self.strong_stack:
                    self.strong_stack[-1][0].append(text)
                if has_nested and not self.strong_stack:
                    snippet = re.sub(r'\s+', ' ', text).strip()[:60]
                    self.nested_hits.append(snippet)
                elif not self.strong_stack:
                    matches = list(star_re.finditer(text))
                    if len(matches) == 1:
                        m = matches[0]
                        snippet = text[max(0, m.start() - 16):min(len(text), m.end() + 24)].strip()
                        snippet = re.sub(r'\s+', ' ', snippet)
                        self.hits.append((1, snippet))
            if tag in block_tags and self.blocks:
                text = ''.join(self.blocks.pop())
                matches = list(star_re.finditer(text))
                if len(matches) >= 2:
                    m = matches[0]
                    snippet = text[max(0, m.start() - 16):min(len(text), m.end() + 24)].strip()
                    snippet = re.sub(r'\s+', ' ', snippet)
                    self.hits.append((len(matches), snippet))

        def handle_data(self, data):
            if self.skip_depth == 0:
                if self.blocks:
                    self.blocks[-1].append(data)
                if self.strong_stack:
                    self.strong_stack[-1][0].append(data)

    def count_escaped_in_source(html_file):
        raw = _source_markdown_prose(public, content, html_file)
        return len(re.findall(r'\\\*\\\*', raw)) if raw else 0

    checked = 0
    offenders = []
    nested_offenders = []
    for f in sorted(public.rglob('*.html')):
        checked += 1
        parser = BlockStarParser()
        parser.feed(f.read_text(encoding='utf-8', errors='replace'))
        where = f.relative_to(public)
        if parser.nested_hits:
            nested_offenders.append(f'{where} ({parser.nested_hits[0]!r})')
        if parser.hits:
            total_stars = sum(n for n, _ in parser.hits)
            if total_stars > count_escaped_in_source(f):
                offenders.append(f'{where} ({parser.hits[0][1]!r})')

    if offenders:
        fail('unparsed-strong',
             f'{len(offenders)} page(s) have unparsed `**` in prose '
             f'(use `[**text**](url)`, move punctuation outside `**`, or add `\\ `): '
             f'{"; ".join(offenders[:5])}')
    if nested_offenders:
        fail('nested-strong',
             f'{len(nested_offenders)} page(s) have nested `<strong>` (usually a cross-paired CJK `**` boundary; '
             f'move punctuation outside `**` or add `\\ `): '
             f'{"; ".join(nested_offenders[:5])}')
    if not offenders and not nested_offenders:
        notes.append(f'unparsed-strong: {checked} page(s) clean')


def check_unparsed_math(public, content=None):
    """No unparsed math delimiters or LaTeX environments in rendered prose.

    Goldmark's passthrough block parser can be interrupted by Markdown block
    constructs inside a `$$...$$` block (for example a line starting with
    `- `, `* `, `> `, `# `, or a blank line), splitting the formula into raw
    paragraphs/lists and leaking literal `$$` and `\\begin{...}` into the HTML
    without any Hugo warning.

    To avoid false positives:
    - Code, pre, script, style, textarea, title, math, svg, and `.katex`
      subtrees are skipped.
    - `(?<!$)\\$\\$(?!$)` ignores `$$$` runs (such as price ratings).
    - When `content/` is available, escaped `\\$\\$` in the corresponding
      Markdown source is subtracted so intentional `\\$\\$` in prose is allowed.
    """
    skip_tags = {'code', 'pre', 'script', 'style', 'textarea', 'title', 'math', 'svg'}
    dollar_re = re.compile(r'(?<!\$)\$\$(?!\$)')
    latex_re = re.compile(r'\\(?:begin|end)\{[A-Za-z*]+\}|\\[()]')

    class MathLeakParser(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.skip_depth = 0
            self.skip_stack = []
            self.dollar_hits = []
            self.latex_hits = []

        def handle_starttag(self, tag, attrs):
            classes = set((dict(attrs).get('class') or '').split())
            is_skip = tag in skip_tags or 'katex' in classes
            self.skip_stack.append(is_skip)
            if is_skip:
                self.skip_depth += 1

        def handle_endtag(self, tag):
            if self.skip_stack:
                if self.skip_stack.pop():
                    self.skip_depth = max(0, self.skip_depth - 1)

        def handle_data(self, data):
            if self.skip_depth != 0:
                return
            for m in dollar_re.finditer(data):
                snippet = data[max(0, m.start() - 16):min(len(data), m.end() + 24)].strip()
                self.dollar_hits.append(re.sub(r'\s+', ' ', snippet))
            for m in latex_re.finditer(data):
                snippet = data[max(0, m.start() - 16):min(len(data), m.end() + 24)].strip()
                self.latex_hits.append(re.sub(r'\s+', ' ', snippet))

    checked = 0
    offenders = []
    for f in sorted(public.rglob('*.html')):
        checked += 1
        parser = MathLeakParser()
        parser.feed(f.read_text(encoding='utf-8', errors='replace'))
        where = f.relative_to(public)
        hits = list(parser.latex_hits)
        if parser.dollar_hits:
            raw = _source_markdown_prose(public, content, f)
            escaped = len(re.findall(r'\\\$\\\$', raw)) if raw else 0
            if len(parser.dollar_hits) > escaped:
                hits = parser.dollar_hits + hits
        if hits:
            offenders.append(f'{where} ({hits[0]!r})')

    if offenders:
        fail('unparsed-math',
             f'{len(offenders)} page(s) have unparsed math delimiters or LaTeX in prose '
             f'(check for Markdown block markers like `- ` inside `$$...$$`): '
             f'{"; ".join(offenders[:5])}')
    else:
        notes.append(f'unparsed-math: {checked} page(s) clean')


def check_schema_jsonld(public):
    """Every JSON-LD block parses cleanly and satisfies required Schema.org fields.

    A parent section or taxonomy configured with `build.render: never` and no
    front-matter `title` (for example a suppressed `/categories/_index.md`)
    still resolves via `site.GetPage`, but has an empty `.Permalink` and
    `.Title`. Appending it unconditionally emitted `{"name": "", "item": ""}`,
    which Google Search Console flags as missing `name`/`item.name` in
    `itemListElement`. Validates `BreadcrumbList`, `BlogPosting`, and `WebSite`
    so broken structured data is caught at build time rather than by crawlers.
    """
    ld_re = re.compile(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', re.S | re.I)

    def non_empty_str(val):
        return isinstance(val, str) and bool(val.strip())

    def is_http_url(val):
        return isinstance(val, str) and val.startswith(('http://', 'https://')) and len(val) > 8

    def has_entity_name(val):
        if isinstance(val, dict):
            return non_empty_str(val.get('name'))
        if isinstance(val, list) and val:
            return all(isinstance(v, dict) and non_empty_str(v.get('name')) for v in val)
        return False

    blocks = 0
    pages = 0
    issues = []
    for f in sorted(public.rglob('*.html')):
        text = f.read_text(encoding='utf-8', errors='replace')
        matches = list(ld_re.finditer(text))
        if not matches:
            continue
        pages += 1
        where = f.relative_to(public)
        for m in matches:
            try:
                data = json.loads(m.group(1))
            except json.JSONDecodeError as e:
                issues.append(f'{where} (invalid JSON: {e.msg})')
                continue
            objs = data if isinstance(data, list) else [data]
            for obj in objs:
                blocks += 1
                if not isinstance(obj, dict):
                    issues.append(f'{where} (JSON-LD entry is not an object)')
                    continue
                kind = obj.get('@type')
                if not non_empty_str(kind):
                    issues.append(f'{where} (missing @type)')
                    continue
                if kind == 'BreadcrumbList':
                    items = obj.get('itemListElement')
                    if not isinstance(items, list) or not items:
                        issues.append(f'{where} (BreadcrumbList has empty itemListElement)')
                        continue
                    prev_url = None
                    for idx, entry in enumerate(items, 1):
                        if not isinstance(entry, dict):
                            issues.append(f'{where} (BreadcrumbList position {idx} is not an object)')
                            break
                        if entry.get('@type') != 'ListItem':
                            issues.append(f'{where} (BreadcrumbList position {idx} has @type {entry.get("@type")!r})')
                            break
                        pos = entry.get('position')
                        if type(pos) is not int or pos != idx:
                            issues.append(f'{where} (BreadcrumbList expected position {idx}, got {pos!r})')
                            break
                        item = entry.get('item')
                        item_url = item.get('@id') if isinstance(item, dict) else item
                        item_name = item.get('name') if isinstance(item, dict) else None
                        if not non_empty_str(entry.get('name')) and not non_empty_str(item_name):
                            issues.append(f'{where} (BreadcrumbList position {idx} missing name)')
                            break
                        if item is not None or idx < len(items):
                            if not is_http_url(item_url):
                                issues.append(f'{where} (BreadcrumbList position {idx} has invalid item URL {item_url!r})')
                                break
                            if item_url == prev_url:
                                issues.append(f'{where} (BreadcrumbList position {idx} duplicates previous URL {item_url!r})')
                                break
                            prev_url = item_url
                elif kind == 'BlogPosting':
                    if not non_empty_str(obj.get('headline')):
                        issues.append(f'{where} (BlogPosting missing headline)')
                    if not is_http_url(obj.get('url')):
                        issues.append(f'{where} (BlogPosting has invalid url {obj.get("url")!r})')
                    me = obj.get('mainEntityOfPage')
                    if me is not None:
                        me_id = me.get('@id') if isinstance(me, dict) else me
                        if not is_http_url(me_id):
                            issues.append(f'{where} (BlogPosting has invalid mainEntityOfPage {me_id!r})')
                    for role in ('author', 'publisher'):
                        if role in obj and not has_entity_name(obj[role]):
                            issues.append(f'{where} (BlogPosting {role} missing name)')
                elif kind == 'WebSite':
                    if not non_empty_str(obj.get('name')):
                        issues.append(f'{where} (WebSite missing name)')
                    if not is_http_url(obj.get('url')):
                        issues.append(f'{where} (WebSite has invalid url {obj.get("url")!r})')
    if issues:
        fail('schema-jsonld', f'{len(issues)} issue(s) in JSON-LD structured data: {"; ".join(issues[:5])}')
    else:
        notes.append(f'schema-jsonld: {blocks} block(s) across {pages} page(s) clean')


_JSON_TYPES = {'int': int, 'str': str, 'list': list, 'dict': dict}


def _check_fields(obj, spec, ctx, issues):
    if not isinstance(obj, dict):
        issues.append(f'{ctx}: expected object')
        return
    for key, tname in spec.items():
        if key not in obj:
            issues.append(f'{ctx}: missing required key {key!r}')
            continue
        val = obj[key]
        expected = _JSON_TYPES[tname]
        if not isinstance(val, expected) or (expected is int and isinstance(val, bool)):
            issues.append(f'{ctx}.{key}: expected {tname}, got {type(val).__name__}')


def check_data_api_schemas(theme: Path, public: Path):
    """Validates published static data API JSON payloads against data/chaos_api.json.

    Additive fields are allowed without bumping the version; missing or
    retyped required fields fail the build so breaking changes cannot ship
    silently under an old version path.
    """
    contract_path = theme / 'assets' / 'chaos_api.json'
    if not contract_path.exists():
        fail('data-api-schema', f'missing schema contract: {contract_path}')
        return
    contract = json.loads(contract_path.read_text(encoding='utf-8'))
    version = int(contract['version'])
    endpoints = contract['endpoints']

    targets = []
    version_dir = f'v{version}'
    for f in sorted(public.rglob('*.json')):
        name = f.name
        in_api_dir = f.parent == public or f.parent.name == version_dir
        if in_api_dir and re.fullmatch(r'sidebar(?:-[a-z0-9-]+)?\.json', name):
            targets.append(('sidebar', f))
        elif name.startswith('search-index-body') and name.endswith('.json'):
            targets.append(('search-index-body', f))
        elif name.startswith('search-index') and name.endswith('.json'):
            targets.append(('search-index', f))
        elif in_api_dir and re.fullmatch(r'tag-counts(?:-[a-z0-9-]+)?\.json', name):
            targets.append(('tag-counts', f))

    if not targets:
        notes.append(f'data-api-schema: v{version}, no endpoints published')
        return

    issues = []
    for kind, path in targets:
        rel = path.relative_to(public).as_posix()
        spec = endpoints[kind]
        try:
            data = json.loads(path.read_text(encoding='utf-8'))
        except ValueError as e:
            issues.append(f'{rel}: invalid JSON ({e})')
            continue

        _check_fields(data, spec['required'], rel, issues)
        if isinstance(data, dict) and data.get('schema') != version:
            issues.append(f'{rel}: schema={data.get("schema")!r}, expected {version}')

        if kind == 'sidebar' and isinstance(data.get('widgets'), list):
            for i, w in enumerate(data['widgets']):
                wctx = f'{rel}#widgets[{i}]'
                _check_fields(w, spec['widget_required'], wctx, issues)
                if isinstance(w, dict) and isinstance(w.get('items'), list):
                    for j, item in enumerate(w['items']):
                        _check_fields(item, spec['item_required'], f'{wctx}.items[{j}]', issues)
                if isinstance(w, dict) and 'more' in w:
                    _check_fields(w['more'], spec['more_required'], f'{wctx}.more', issues)
        elif kind == 'search-index' and isinstance(data.get('docs'), list):
            for i, doc in enumerate(data['docs']):
                _check_fields(doc, spec['doc_required'], f'{rel}#docs[{i}]', issues)
        elif kind == 'tag-counts' and isinstance(data.get('counts'), dict):
            for k, v in data['counts'].items():
                if not isinstance(v, int) or isinstance(v, bool) or v < 2:
                    issues.append(f'{rel}#counts[{k!r}]: expected int >= 2, got {v!r}')

    if issues:
        fail('data-api-schema', f'{len(issues)} issue(s): {"; ".join(issues[:5])}')
    else:
        notes.append(f'data-api-schema: v{version}, {len(targets)} file(s) clean')


def check_display_math_width(public, max_em=26.0):
    """Warn on wide KaTeX display equations likely to overflow narrow viewports.

    KaTeX sets white-space: nowrap on display math, so long single-line chains
    force horizontal scrolling on phones (where a ~375px viewport fits roughly
    18-20em of display math). Because KaTeX embeds a complete MathML tree
    inside every .katex-display block, we can estimate visual width in em
    without a headless browser: <mfrac> takes max(num, den), <mtable> takes
    the sum of column maxima across aligned rows, and scripts scale by 0.7.

    This is an advisory check (warnings only, never fails the build), because
    font metrics are approximate and some formulas (wide roots or matrices)
    cannot be split.
    """
    if max_em <= 0:
        notes.append('display-math-width: skipped (--max-math-em <= 0)')
        return

    xml_entities = {'amp', 'lt', 'gt', 'quot', 'apos'}
    named_ent_re = re.compile(r'&([A-Za-z][A-Za-z0-9]+);')
    unquoted_attr_re = re.compile(r'(\s[\w:-]+)=([^"\'\s>]+)')
    display_re = re.compile(r'<span class="?katex-display"?>.*?(<math\b.*?</math>)', re.S)

    def _fix_entity(m):
        name = m.group(1)
        if name in xml_entities:
            return m.group(0)
        ch = html.entities.html5.get(name + ';')
        if ch and len(ch) == 1:
            return f'&#{ord(ch)};'
        return m.group(0)

    def _text_em(s):
        w = 0.0
        for ch in s:
            if ch.isspace():
                w += 0.25
            elif CJK.match(ch):
                w += 1.0
            elif ch in 'il1.,|!:;':
                w += 0.32
            elif ch in 'mwMW':
                w += 0.78
            else:
                w += 0.54
        return w

    def _mml_em(el, scale=1.0):
        tag = el.tag.split('}')[-1]
        if tag == 'annotation':
            return 0.0
        if tag == 'mspace':
            m = re.match(r'([0-9.]+)em', el.attrib.get('width', ''))
            return float(m.group(1)) * scale if m else 0.0
        if tag in ('mi', 'mn', 'mtext'):
            return _text_em((el.text or '').strip()) * scale
        if tag == 'mo':
            t = (el.text or '').strip()
            if t in ('=', '≈', '≠', '≤', '≥', '<', '>', '∈', '→', '⇒', '⟺', '≡'):
                return (_text_em(t) + 0.55) * scale
            if t in ('+', '−', '-', '×', '⋅', '·', '±'):
                return (_text_em(t) + 0.44) * scale
            if t in (',', ';'):
                return 0.45 * scale
            return (_text_em(t) + 0.1) * scale
        kids = list(el)
        if tag == 'mfrac':
            return max((_mml_em(k, scale * 0.9) for k in kids), default=0.0) + 0.3 * scale
        if tag == 'msqrt':
            return sum(_mml_em(k, scale) for k in kids) + 0.9 * scale
        if tag == 'mroot':
            return (_mml_em(kids[0], scale) if kids else 0.0) + 1.0 * scale
        if tag in ('msub', 'msup'):
            base = _mml_em(kids[0], scale) if len(kids) > 0 else 0.0
            scr = _mml_em(kids[1], scale * 0.7) if len(kids) > 1 else 0.0
            return base + scr
        if tag == 'msubsup':
            base = _mml_em(kids[0], scale) if len(kids) > 0 else 0.0
            s1 = _mml_em(kids[1], scale * 0.7) if len(kids) > 1 else 0.0
            s2 = _mml_em(kids[2], scale * 0.7) if len(kids) > 2 else 0.0
            return base + max(s1, s2)
        if tag in ('mover', 'munder', 'munderover'):
            return max((_mml_em(k, scale * (1.0 if i == 0 else 0.7)) for i, k in enumerate(kids)), default=0.0)
        if tag == 'mtable':
            rows = [r for r in kids if r.tag.split('}')[-1] == 'mtr']
            if not rows:
                return 0.0
            col_w = []
            for r in rows:
                cells = [c for c in r if c.tag.split('}')[-1] == 'mtd']
                for ci, c in enumerate(cells):
                    cw = _mml_em(c, scale)
                    if ci >= len(col_w):
                        col_w.append(cw)
                    else:
                        col_w[ci] = max(col_w[ci], cw)
            return sum(col_w) + max(0, len(col_w) - 1) * 0.4 * scale
        return sum(_mml_em(k, scale) for k in kids)

    total = 0
    wide = []
    for f in sorted(public.rglob('index.html')):
        text = f.read_text(encoding='utf-8', errors='replace')
        if 'katex-display' not in text:
            continue
        rel = f.parent.relative_to(public).as_posix() + '/' if f.parent != public else '/'
        for m in display_re.finditer(text):
            total += 1
            mml = unquoted_attr_re.sub(r'\1="\2"', m.group(1))
            mml = named_ent_re.sub(_fix_entity, mml)
            try:
                root = ET.fromstring(mml)
            except ET.ParseError:
                continue
            w = _mml_em(root)
            if w > max_em:
                ann = root.find('.//{*}annotation')
                tex = ' '.join((ann.text or '').split()) if ann is not None else ''
                if len(tex) > 64:
                    tex = tex[:61] + '...'
                wide.append((w, rel, tex))

    if wide:
        wide.sort(reverse=True)
        for w, rel, tex in wide:
            warn('display-math-width', f'{rel} (~{w:.1f}em > {max_em:g}em): {tex}')
    elif total:
        notes.append(f'display-math-width: {total} display equation(s) <= ~{max_em:g}em')
    else:
        notes.append('display-math-width: no display equations')


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--public', type=Path, default=None,
                    help='built site, for the checks that read output (default: skip them)')
    ap.add_argument('--content', type=Path, default=None,
                    help='site content directory, to allow intentional \\*\\* escapes (default: <public>/../content if present)')
    ap.add_argument('--max-math-em', type=float, default=26.0,
                    help='advisory width threshold in em for KaTeX display equations (0 disables; default: 26)')
    add_progress_args(ap)
    args = ap.parse_args()

    theme = Path(__file__).resolve().parent.parent

    tasks = [
        ('i18n-parity', lambda: check_i18n_parity(theme)),
        ('i18n-unused', lambda: check_i18n_unused(theme)),
        ('version-parity', lambda: check_version_parity(theme)),
        ('cjk-literal', lambda: check_no_cjk_literals(theme)),
        ('url-attr-i18n', lambda: check_no_url_attr_i18n(theme)),
        ('authored-inline-js', lambda: check_no_authored_inline_js(theme)),
    ]
    if args.public:
        public = args.public.resolve()
        content = args.content.resolve() if args.content else (
            public.parent / 'content' if (public.parent / 'content').is_dir() else None
        )
        tasks.extend([
            ('feed-whitespace', lambda: check_feed_whitespace(public)),
            ('xsl-wellformed', lambda: check_xsl_wellformed(public)),
            ('nav-active', lambda: check_nav_active(public)),
            ('search-links', lambda: check_search_links(public)),
            ('data-api-schema', lambda: check_data_api_schemas(theme, public)),
            ('unparsed-strong', lambda: check_unparsed_strong(public, content)),
            ('unparsed-math', lambda: check_unparsed_math(public, content)),
            ('schema-jsonld', lambda: check_schema_jsonld(public)),
            ('display-math-width', lambda: check_display_math_width(public, args.max_math_em)),
        ])
    else:
        notes.append('feed-whitespace: skipped (no --public)')
        notes.append('xsl-wellformed: skipped (no --public)')
        notes.append('nav-active: skipped (no --public)')
        notes.append('search-links: skipped (no --public)')
        notes.append('data-api-schema: skipped (no --public)')
        notes.append('unparsed-strong: skipped (no --public)')
        notes.append('unparsed-math: skipped (no --public)')
        notes.append('schema-jsonld: skipped (no --public)')
        notes.append('display-math-width: skipped (no --public)')

    with Progress('check', total=len(tasks), mode=args.progress, unit='checks') as prog:
        for name, fn in tasks:
            prog.set_detail(name)
            fn()
            prog.update(1, detail=name)

    for n in notes:
        print(f'  ok    {n}')
    for check, message in warnings:
        print(f'  warn  {check}: {message}')
    for check, message in failures:
        print(f'  FAIL  {check}: {message}', file=sys.stderr)

    if failures:
        print(f'\n{len(failures)} check(s) failed', file=sys.stderr)
        return 1
    if warnings:
        print(f'\nall checks passed ({len(warnings)} warning(s))')
    else:
        print(f'\nall checks passed')
    return 0


if __name__ == '__main__':
    sys.exit(main())
