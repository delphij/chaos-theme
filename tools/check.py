#!/usr/bin/env python3
"""Self-checks for the Chaos theme.

Catches the classes of mistake this theme has actually shipped, each of which
was found by hand and none of which a build error would have surfaced. Run it
after a build:

    python3 themes/chaos/tools/check.py --public public
    python3 themes/chaos/tools/check.py --content content [--diff|--fix]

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
from concurrent.futures import ProcessPoolExecutor
from contextlib import nullcontext
import html.entities
from html.parser import HTMLParser
import json
import os
import re
import sys
import time
import urllib.parse
import xml.etree.ElementTree as ET
from pathlib import Path

from _md_checks import check_content_markdown, check_series_order
from _progress import Progress, add_progress_args, report_elapsed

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


_PARTIAL_RETURN_RE = re.compile(r'\{\{-?\s*return\b.*?\}\}', re.S)


def check_partial_single_return(theme):
    """Enforce a single trailing `return` in partials while min_version < 0.166.0.

    Hugo before 0.166.0 only rewrites one `return` statement per partial, at
    the end of the file; earlier or multiple returns fail with "wrong number of
    args for return: want 0 got 1".
    """
    theme_toml = theme / 'theme.toml'
    if not theme_toml.exists():
        return
    m_ver = re.search(
        r'(?m)^\s*min_version\s*=\s*["\'](\d+)\.(\d+)\.(\d+)["\']',
        theme_toml.read_text(encoding='utf-8'),
    )
    if not m_ver:
        return
    ver = tuple(int(g) for g in m_ver.groups())
    if ver >= (0, 166, 0):
        notes.append(f'partial-single-return: skipped (min_version {m_ver.group(1)}.{m_ver.group(2)}.{m_ver.group(3)} >= 0.166.0)')
        return
    partials_dir = theme / 'layouts' / '_partials'
    if not partials_dir.is_dir():
        return
    checked = 0
    offenders = []
    for p in sorted(partials_dir.rglob('*')):
        if not p.is_file() or p.suffix not in ('.html', '.xml', '.xsl'):
            continue
        checked += 1
        body = strip_comments(p.read_text(encoding='utf-8', errors='replace'), p.suffix)
        matches = list(_PARTIAL_RETURN_RE.finditer(body))
        if len(matches) > 1:
            offenders.append(f'{p.relative_to(theme)} ({len(matches)} return statements)')
        elif len(matches) == 1 and body[matches[0].end():].strip():
            offenders.append(f'{p.relative_to(theme)} (return is not at end of partial)')
    if offenders:
        fail('partial-single-return',
             f'{len(offenders)} partial(s) violate Hugo <0.166.0 single trailing return rule: '
             f'{"; ".join(offenders[:5])}')
    else:
        notes.append(f'partial-single-return: {checked} partial(s) clean (Hugo <0.166.0 compat)')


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


_NAV_ATTRS_RE = re.compile(r'''([\w:-]+)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))''')
_NAV_RE = re.compile(r'<nav[^>]*main-links[^>]*>(.*?)</nav>', re.S)
_CANONICAL_RE = re.compile(r'<link[^>]*rel=["\']?canonical["\']?[^>]*>', re.I)
_PAGER_RE = re.compile(r'(?:^|/)page/\d+/$')


def _nav_attrs(tag):
    return {m.group(1).lower(): (m.group(2) or m.group(3) or m.group(4) or '')
            for m in _NAV_ATTRS_RE.finditer(tag)}


def _nav_split_url(url):
    """Host (empty when relative) and path, the path ending in a slash and
    a pager folded onto the page it pages."""
    host = ''
    m = re.match(r'[a-z]+://([^/]*)', url, flags=re.I)
    if m:
        host, url = m.group(1), url[m.end():]
    path = (url.split('?')[0].split('#')[0]) or '/'
    if not path.endswith('/'):
        path += '/'
    return host, _PAGER_RE.sub('/', path)


def _check_nav_active_page(where, text):
    """Per-page check for nav-active; returns (has_menu, wrong, unmarked)."""
    nav = _NAV_RE.search(text)
    if not nav:
        return False, [], []
    entries = [_nav_attrs(a) for a in re.findall(r'<a\s[^>]*>', nav.group(1))]
    entries = [a for a in entries if a.get('href')]
    if not entries:
        return False, [], []
    # The canonical link is what the page says its own URL is, and that is
    # what a menu entry has to agree with. A page without one -- 404.html
    # -- has no URL to compare against and is left alone.
    m = _CANONICAL_RE.search(text)
    if not m:
        return False, [], []
    host, own = _nav_split_url(_nav_attrs(m.group(0)).get('href', ''))
    # An off-site entry -- the feed link, someone else's page -- is nobody's
    # current page however its path reads.
    here = [_nav_split_url(a['href']) for a in entries]
    here = [path for h, path in here if h in ('', host)]
    marked = [_nav_split_url(a['href'])[1] for a in entries
              if a.get('aria-current') == 'page']
    mine = [path for path in here if path == own]
    wrong, unmarked = [], []
    if len(marked) > 1:
        wrong.append(f'{where} marks {len(marked)} entries')
    wrong += [f'{where} marks {href}, not {own}' for href in marked if href != own]
    if mine and not marked:
        unmarked.append(f'{where} ({mine[0]})')
    return True, wrong, unmarked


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


def _canonical_base_path(public):
    """Return the site's baseURL path (always ending with '/') from index.html."""
    base = '/'
    home = public / 'index.html'
    if home.exists():
        for tag in re.findall(r'<link\s[^>]*>', home.read_text(encoding='utf-8', errors='replace'), re.I):
            if re.search(r'\brel=["\']?canonical\b', tag, re.I):
                m = re.search(r'\bhref=["\']?([^"\'\s>]+)', tag, re.I)
                if m:
                    base = urllib.parse.urlsplit(m.group(1)).path or '/'
                break
    return base if base.endswith('/') else base + '/'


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
    base = _canonical_base_path(public)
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


_URL_SOURCE_CACHE = {}
_FM_URL_RE = re.compile(r'(?m)^url\s*[:=]\s*["\']?([^"\'\r\n]+)["\']?\s*$')


def _source_by_frontmatter_url(content, rel_url):
    """Lazily index Markdown files by explicit front-matter `url:` for custom permalinks."""
    key = content.resolve()
    table = _URL_SOURCE_CACHE.get(key)
    if table is None:
        table = {}
        for md in content.rglob('*.md'):
            try:
                head = md.read_text(encoding='utf-8', errors='replace')[:2048]
            except OSError:
                continue
            lines = head.splitlines()
            if not lines:
                continue
            delim = lines[0].strip()
            if delim not in ('---', '+++'):
                continue
            fm_lines = []
            for ln in lines[1:]:
                if ln.strip() == delim:
                    break
                fm_lines.append(ln)
            m = _FM_URL_RE.search('\n'.join(fm_lines))
            if not m:
                continue
            raw_url = m.group(1).strip().replace('\\"', '"').replace('\\\\', '\\')
            norm = '/' + raw_url.strip('/') + '/' if raw_url.strip('/') else '/'
            table[norm] = md
        _URL_SOURCE_CACHE[key] = table
    return table.get(rel_url)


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
    if not candidates and parts:
        rel_url = '/' + '/'.join(parts) + '/'
        mapped = _source_by_frontmatter_url(content, rel_url)
        if mapped and mapped.is_file():
            candidates.append(mapped)
    chunks = []
    for src in candidates:
        if not src.is_file():
            continue
        raw = src.read_text(encoding='utf-8', errors='replace')
        raw = re.sub(r'(?m)^```.*?^```', '', raw, flags=re.S)
        raw = re.sub(r'`[^`\n]+`', '', raw)
        chunks.append(raw)
    return '\n'.join(chunks)


_SKIP_TAGS = {'code', 'pre', 'script', 'style', 'textarea', 'title', 'math', 'svg'}
_BLOCK_TAGS = {'p', 'li', 'td', 'th', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
               'summary', 'dd', 'dt', 'figcaption', 'blockquote'}
_STAR_RE = re.compile(r'(?<!\*)\*\*(?!\*)')
_DOLLAR_RE = re.compile(r'(?<!\$)\$\$(?!\$)')
_LATEX_RE = re.compile(r'\\(?:begin|end)\{[A-Za-z*]+\}|\\[()]')
_LINK_LEAK_RE = re.compile(
    r'!\[[^\]\n]{0,200}\]\([^\s)\n]'
    r'|\[[^\]\n]{1,200}\]\((?:https?://|mailto:|/|#|\.\.?/'
    r'|[^\s()"\n]+\.(?:webp|png|jpe?g|gif|svg|pdf|html?|md|mp4|webm)\b)',
    re.I,
)


def _match_snippet(text, m):
    raw = text[max(0, m.start() - 16):min(len(text), m.end() + 24)].strip()
    return re.sub(r'\s+', ' ', raw)


class _ProseLeakParser(HTMLParser):
    """Single-pass HTML prose scanner for unparsed `**`, nested `<strong>`,
    unparsed math delimiters / LaTeX environments, and unparsed Markdown
    links or images."""

    def __init__(self, check_strong=True, check_math=True, check_link=True):
        super().__init__(convert_charrefs=True)
        self.check_strong = check_strong
        self.check_math = check_math
        self.check_link = check_link
        self.skip_depth = 0
        self.skip_stack = []
        self.blocks = []
        self.strong_stack = []
        self.star_hits = []
        self.nested_hits = []
        self.dollar_hits = []
        self.latex_hits = []
        self.link_hits = []

    def handle_starttag(self, tag, attrs):
        classes = set((dict(attrs).get('class') or '').split())
        is_skip = tag in _SKIP_TAGS or 'katex' in classes
        self.skip_stack.append(is_skip)
        if is_skip:
            self.skip_depth += 1
        elif self.skip_depth == 0 and (self.check_strong or self.check_link):
            if tag in _BLOCK_TAGS:
                self.blocks.append([])
            elif tag == 'br':
                if self.blocks:
                    self.blocks[-1].append('\n')
                if self.check_strong and self.strong_stack:
                    self.strong_stack[-1][0].append('\n')
            if self.check_strong and tag == 'strong':
                if self.strong_stack:
                    self.strong_stack[-1][1] = True
                self.strong_stack.append([[], False])

    def handle_endtag(self, tag):
        if self.skip_stack and self.skip_stack.pop():
            self.skip_depth = max(0, self.skip_depth - 1)
            return
        if self.skip_depth != 0 or not (self.check_strong or self.check_link):
            return
        if self.check_strong and tag == 'strong' and self.strong_stack:
            chunks, has_nested = self.strong_stack.pop()
            text = ''.join(chunks)
            if self.strong_stack:
                self.strong_stack[-1][0].append(text)
            elif has_nested:
                self.nested_hits.append(re.sub(r'\s+', ' ', text).strip()[:60])
            else:
                matches = list(_STAR_RE.finditer(text))
                if len(matches) == 1:
                    self.star_hits.append((1, _match_snippet(text, matches[0])))
        if tag in _BLOCK_TAGS and self.blocks:
            text = ''.join(self.blocks.pop())
            if self.check_strong:
                matches = list(_STAR_RE.finditer(text))
                if len(matches) >= 2:
                    self.star_hits.append((len(matches), _match_snippet(text, matches[0])))
            if self.check_link:
                for m in _LINK_LEAK_RE.finditer(text):
                    self.link_hits.append(_match_snippet(text, m))

    def handle_data(self, data):
        if self.skip_depth != 0:
            return
        if self.check_strong or self.check_link:
            if self.blocks:
                self.blocks[-1].append(data)
            if self.check_strong and self.strong_stack:
                self.strong_stack[-1][0].append(data)
        if self.check_math:
            for m in _DOLLAR_RE.finditer(data):
                self.dollar_hits.append(_match_snippet(data, m))
            for m in _LATEX_RE.finditer(data):
                self.latex_hits.append(_match_snippet(data, m))


def _check_prose_leaks_page(f, where, text, public, content):
    """Per-page check for unparsed `**`, nested `<strong>`, math, and link leaks."""
    want_strong = '**' in text or '<strong' in text
    want_math = '$$' in text or '\\' in text
    want_link = '](' in text
    if not want_strong and not want_math and not want_link:
        return None, None, None, None
    parser = _ProseLeakParser(check_strong=want_strong, check_math=want_math, check_link=want_link)
    parser.feed(text)

    raw = None
    if parser.star_hits or parser.dollar_hits or parser.link_hits:
        raw = _source_markdown_prose(public, content, f)

    nested = f'{where} ({parser.nested_hits[0]!r})' if parser.nested_hits else None
    strong_off = None
    if parser.star_hits:
        total_stars = sum(n for n, _ in parser.star_hits)
        escaped = len(re.findall(r'\\\*\\\*', raw)) if raw else 0
        if total_stars > escaped:
            strong_off = f'{where} ({parser.star_hits[0][1]!r})'

    math_hits = list(parser.latex_hits)
    if parser.dollar_hits:
        escaped = len(re.findall(r'\\\$\\\$', raw)) if raw else 0
        if len(parser.dollar_hits) > escaped:
            math_hits = parser.dollar_hits + math_hits
    math_off = f'{where} ({math_hits[0]!r})' if math_hits else None

    link_off = None
    if parser.link_hits:
        escaped = len(re.findall(r'\\\]\(', raw)) if raw else 0
        if len(parser.link_hits) > escaped:
            link_off = f'{where} ({parser.link_hits[0]!r})'
    return strong_off, nested, math_off, link_off


_LD_RE = re.compile(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', re.S | re.I)


def _non_empty_str(val):
    return isinstance(val, str) and bool(val.strip())


def _is_http_url(val):
    return isinstance(val, str) and val.startswith(('http://', 'https://')) and len(val) > 8


def _has_entity_name(val):
    if isinstance(val, dict):
        return _non_empty_str(val.get('name'))
    if isinstance(val, list) and val:
        return all(isinstance(v, dict) and _non_empty_str(v.get('name')) for v in val)
    return False


def _check_schema_jsonld_page(where, text):
    """Per-page JSON-LD check; returns (has_ld, blocks, issues)."""
    if 'application/ld+json' not in text:
        return False, 0, []
    matches = list(_LD_RE.finditer(text))
    if not matches:
        return False, 0, []
    blocks = 0
    issues = []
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
            if not _non_empty_str(kind):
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
                    if not _non_empty_str(entry.get('name')) and not _non_empty_str(item_name):
                        issues.append(f'{where} (BreadcrumbList position {idx} missing name)')
                        break
                    if item is not None or idx < len(items):
                        if not _is_http_url(item_url):
                            issues.append(f'{where} (BreadcrumbList position {idx} has invalid item URL {item_url!r})')
                            break
                        if item_url == prev_url:
                            issues.append(f'{where} (BreadcrumbList position {idx} duplicates previous URL {item_url!r})')
                            break
                        prev_url = item_url
            elif kind in ('BlogPosting', 'Article', 'TechArticle'):
                if not _non_empty_str(obj.get('headline')):
                    issues.append(f'{where} ({kind} missing headline)')
                if not _is_http_url(obj.get('url')):
                    issues.append(f'{where} ({kind} has invalid url {obj.get("url")!r})')
                me = obj.get('mainEntityOfPage')
                if me is not None:
                    me_id = me.get('@id') if isinstance(me, dict) else me
                    if not _is_http_url(me_id):
                        issues.append(f'{where} ({kind} has invalid mainEntityOfPage {me_id!r})')
                for role in ('author', 'publisher'):
                    if role in obj and not _has_entity_name(obj[role]):
                        issues.append(f'{where} ({kind} {role} missing name)')
            elif kind == 'WebSite':
                if not _non_empty_str(obj.get('name')):
                    issues.append(f'{where} (WebSite missing name)')
                if not _is_http_url(obj.get('url')):
                    issues.append(f'{where} (WebSite has invalid url {obj.get("url")!r})')
    return True, blocks, issues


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


_XML_ENTITIES = {'amp', 'lt', 'gt', 'quot', 'apos'}
_NAMED_ENT_RE = re.compile(r'&([A-Za-z][A-Za-z0-9]+);')
_UNQUOTED_ATTR_RE = re.compile(r'(\s[\w:-]+)=([^"\'\s>]+)')
_DISPLAY_MATH_RE = re.compile(r'<span class="?katex-display"?>.*?(<math\b.*?</math>)', re.S)


def _fix_xml_entity(m):
    name = m.group(1)
    if name in _XML_ENTITIES:
        return m.group(0)
    ch = html.entities.html5.get(name + ';')
    if ch and len(ch) == 1:
        return f'&#{ord(ch)};'
    return m.group(0)


def _math_text_em(s):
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
        return _math_text_em((el.text or '').strip()) * scale
    if tag == 'mo':
        t = (el.text or '').strip()
        if t in ('=', '≈', '≠', '≤', '≥', '<', '>', '∈', '→', '⇒', '⟺', '≡'):
            return (_math_text_em(t) + 0.55) * scale
        if t in ('+', '−', '-', '×', '⋅', '·', '±'):
            return (_math_text_em(t) + 0.44) * scale
        if t in (',', ';'):
            return 0.45 * scale
        return (_math_text_em(t) + 0.1) * scale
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


def _check_display_math_width_page(f, text, public, max_em):
    """Per-page display-math-width check; returns (total, wide)."""
    if max_em <= 0 or f.name != 'index.html' or 'katex-display' not in text:
        return 0, []
    rel = f.parent.relative_to(public).as_posix() + '/' if f.parent != public else '/'
    total = 0
    wide = []
    for m in _DISPLAY_MATH_RE.finditer(text):
        total += 1
        mml = _UNQUOTED_ATTR_RE.sub(r'\1="\2"', m.group(1))
        mml = _NAMED_ENT_RE.sub(_fix_xml_entity, mml)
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
    return total, wide


_META_KEYS = {
    'description', 'og:description', 'twitter:description',
    'og:title', 'twitter:title', 'og:site_name', 'article:tag',
}
_DOUBLE_ESCAPED_ENTITY_RE = re.compile(
    r'&amp;(?:#\d+|#x[0-9a-fA-F]+|quot|apos|rsquo|lsquo|rdquo|ldquo|nbsp|mdash|ndash);'
)


def _check_meta_entities_page(where, text):
    """Detect double-escaped HTML entities inside <meta content=...> attributes."""
    if '<meta' not in text or '&amp;' not in text:
        return []
    hits = []
    for tag in re.findall(r'<meta\s[^>]*>', text, re.I):
        attrs = _nav_attrs(tag)
        key = (attrs.get('name') or attrs.get('property') or '').lower()
        if key not in _META_KEYS:
            continue
        content = attrs.get('content', '')
        m = _DOUBLE_ESCAPED_ENTITY_RE.search(content)
        if m:
            hits.append(f'{where} ({key}: {m.group(0)})')
    return hits


_SCRIPT_STYLE_RE = re.compile(r'<(script|style)\b[^>]*>.*?</\1>', re.I | re.S)
_URL_TAG_RE = re.compile(r'<(?:a|area|img|link|source|iframe)\b[^>]*>', re.I)
_URL_QUOTED_ATTR_RE = re.compile(r'''\b(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')''', re.I)
_URL_EXEMPT_SCHEME_RE = re.compile(r'^(?:data|mailto|tel|javascript):', re.I)
_URL_WS_RE = re.compile(r'[ \t\r\n]')


def _check_url_attr_whitespace_page(where, text):
    """Detect unencoded whitespace inside quoted href/src URL attributes."""
    if 'href=' not in text.lower() and 'src=' not in text.lower():
        return []
    cleaned = _SCRIPT_STYLE_RE.sub('', text)
    hits = []
    for tag in _URL_TAG_RE.findall(cleaned):
        for m in _URL_QUOTED_ATTR_RE.finditer(tag):
            attr = m.group(1).lower()
            val = m.group(2) if m.group(2) is not None else m.group(3)
            if _URL_EXEMPT_SCHEME_RE.match(val.lstrip()):
                continue
            if _URL_WS_RE.search(val):
                snippet = val if len(val) <= 80 else val[:77] + '...'
                hits.append(f'{where} ({attr}="{snippet}")')
    return hits


def _empty_html_stats():
    return {
        'count': 0,
        'nav_checked': 0, 'nav_wrong': [], 'nav_unmarked': [],
        'strong_offenders': [], 'nested_offenders': [],
        'math_offenders': [],
        'link_offenders': [],
        'ld_pages': 0, 'ld_blocks': 0, 'ld_issues': [],
        'math_total': 0, 'math_wide': [],
        'meta_double_escaped': [],
        'url_whitespace': [],
    }


def _scan_html_chunk(task):
    """Map worker: read each HTML file once and run all 6 per-page checks."""
    paths, public, content, max_em = task
    out = _empty_html_stats()
    out['count'] = len(paths)
    for f in paths:
        text = f.read_text(encoding='utf-8', errors='replace')
        where = f.relative_to(public)

        has_menu, wrong, unmarked = _check_nav_active_page(where, text)
        if has_menu:
            out['nav_checked'] += 1
            out['nav_wrong'].extend(wrong)
            out['nav_unmarked'].extend(unmarked)

        strong_off, nested, math_off, link_off = _check_prose_leaks_page(f, where, text, public, content)
        if strong_off:
            out['strong_offenders'].append(strong_off)
        if nested:
            out['nested_offenders'].append(nested)
        if math_off:
            out['math_offenders'].append(math_off)
        if link_off:
            out['link_offenders'].append(link_off)

        has_ld, blocks, issues = _check_schema_jsonld_page(where, text)
        if has_ld:
            out['ld_pages'] += 1
            out['ld_blocks'] += blocks
            out['ld_issues'].extend(issues)

        mtotal, mwide = _check_display_math_width_page(f, text, public, max_em)
        out['math_total'] += mtotal
        out['math_wide'].extend(mwide)

        meta_hits = _check_meta_entities_page(where, text)
        if meta_hits:
            out['meta_double_escaped'].extend(meta_hits)

        url_ws_hits = _check_url_attr_whitespace_page(where, text)
        if url_ws_hits:
            out['url_whitespace'].extend(url_ws_hits)
    return out


def check_html_pages(public, content=None, max_em=26.0, jobs=1, progress_mode='auto'):
    """Single-pass parallel map-reduce across all rendered HTML pages."""
    html_files = sorted(public.rglob('*.html'))
    total_files = len(html_files)
    chunk_size = 64
    chunks = [
        (html_files[i:i + chunk_size], public, content, max_em)
        for i in range(0, total_files, chunk_size)
    ]

    totals = _empty_html_stats()
    worker_count = max(1, min(jobs, len(chunks))) if chunks else 1
    with Progress('html-checks', total=total_files, mode=progress_mode, unit='pages') as prog:
        with (ProcessPoolExecutor(max_workers=worker_count) if worker_count > 1 else nullcontext()) as pool:
            stream = map(_scan_html_chunk, chunks) if pool is None else pool.map(_scan_html_chunk, chunks)
            for res in stream:
                for k, v in res.items():
                    totals[k] += v
                prog.update(res['count'])

    if totals['nav_wrong']:
        fail('nav-active', f'{len(totals["nav_wrong"])} page(s) mark a menu entry that is not their own '
                           f'-- is the header partialCached? {"; ".join(totals["nav_wrong"][:3])}')
    if totals['nav_unmarked']:
        fail('nav-active', f'{len(totals["nav_unmarked"])} page(s) leave their own menu entry unmarked; '
                           f'entries need pageRef rather than url for Hugo to recognise '
                           f'them: {"; ".join(totals["nav_unmarked"][:3])}')
    notes.append(f'nav-active: {totals["nav_checked"]} page(s) with a menu')

    if totals['strong_offenders']:
        fail('unparsed-strong',
             f'{len(totals["strong_offenders"])} page(s) have unparsed `**` in prose '
             f'(use `[**text**](url)`, move punctuation outside `**`, or add `\\ `): '
             f'{"; ".join(totals["strong_offenders"][:5])}')
    if totals['nested_offenders']:
        fail('nested-strong',
             f'{len(totals["nested_offenders"])} page(s) have nested `<strong>` (usually a cross-paired CJK `**` boundary; '
             f'move punctuation outside `**` or add `\\ `): '
             f'{"; ".join(totals["nested_offenders"][:5])}')
    if not totals['strong_offenders'] and not totals['nested_offenders']:
        notes.append(f'unparsed-strong: {total_files} page(s) clean')

    if totals['math_offenders']:
        fail('unparsed-math',
             f'{len(totals["math_offenders"])} page(s) have unparsed math delimiters or LaTeX in prose '
             f'(check for Markdown block markers like `- ` inside `$$...$$`): '
             f'{"; ".join(totals["math_offenders"][:5])}')
    else:
        notes.append(f'unparsed-math: {total_files} page(s) clean')

    if totals['link_offenders']:
        fail('unparsed-link',
             f'{len(totals["link_offenders"])} page(s) have unparsed Markdown links or images in prose: '
             f'{"; ".join(totals["link_offenders"][:5])}')
    else:
        notes.append(f'unparsed-link: {total_files} page(s) clean')

    if totals['ld_issues']:
        fail('schema-jsonld', f'{len(totals["ld_issues"])} issue(s) in JSON-LD structured data: {"; ".join(totals["ld_issues"][:5])}')
    else:
        notes.append(f'schema-jsonld: {totals["ld_blocks"]} block(s) across {totals["ld_pages"]} page(s) clean')

    if max_em <= 0:
        notes.append('display-math-width: skipped (--max-math-em <= 0)')
    elif totals['math_wide']:
        totals['math_wide'].sort(reverse=True)
        for w, rel, tex in totals['math_wide']:
            warn('display-math-width', f'{rel} (~{w:.1f}em > {max_em:g}em): {tex}')
    elif totals['math_total']:
        notes.append(f'display-math-width: {totals["math_total"]} display equation(s) <= ~{max_em:g}em')
    else:
        notes.append('display-math-width: no display equations')

    if totals['meta_double_escaped']:
        fail('meta-double-escape',
             f'{len(totals["meta_double_escaped"])} meta tag(s) contain double-escaped HTML entities: '
             f'{"; ".join(totals["meta_double_escaped"][:5])}')
    else:
        notes.append(f'meta-double-escape: {total_files} page(s) clean')

    if totals['url_whitespace']:
        fail('url-whitespace',
             f'{len(totals["url_whitespace"])} URL attribute(s) contain unencoded whitespace: '
             f'{"; ".join(totals["url_whitespace"][:5])}')
    else:
        notes.append(f'url-whitespace: {total_files} page(s) clean')


def check_vertical_invariants(theme):
    """Guard vertical typesetting CSS/JS against known cross-browser regressions.

    Covers regressions found in Chrome, Firefox, and Safari print/screen tests:
    - Print `.vertical.ruled` must use opaque colors, `background-attachment: scroll`,
      and `print-color-adjust: exact` (avoiding Safari CoreGraphics black PDFs).
    - `vertical-sheets.js` must ceil column budgets (avoiding empty trailing columns
      in Chrome) and keep paged sheet widths in `em` (scaling cleanly to 11pt print).
    """
    print_css_path = theme / 'assets' / 'css' / 'print.css'
    vs_js = theme / 'assets' / 'js' / 'modules' / 'vertical-sheets.js'
    if not (print_css_path.exists() and vs_js.exists()):
        return

    css = print_css_path.read_text(encoding='utf-8')
    m_print = re.search(r'@layer\s+chaos\.components\s*\{[\s\S]*$', css)
    if not m_print:
        fail('vertical-invariants', 'print.css is missing @media print block')
        return
    print_css = m_print.group(0)
    m_ruled = re.search(r'\.vertical\s*\{[\s\S]*?&\.ruled\s*\{([\s\S]*?)\n\s*\}', print_css)
    if not m_ruled:
        fail('vertical-invariants', 'print.css @media print is missing .vertical &.ruled block')
    else:
        ruled_body = strip_comments(m_ruled.group(1), '.css')
        if 'print-color-adjust: exact' not in ruled_body:
            fail('vertical-invariants', 'print .vertical.ruled missing print-color-adjust: exact')
        if 'background-attachment: scroll' not in ruled_body:
            fail('vertical-invariants', 'print .vertical.ruled missing background-attachment: scroll')
        if 'color-mix(' in ruled_body:
            fail('vertical-invariants', 'print .vertical.ruled must not use color-mix() (Safari PDF bug)')
        if 'transparent' in ruled_body:
            fail('vertical-invariants', 'print .vertical.ruled must use opaque #FFFFFF instead of transparent (Safari PDF bug)')
        if '--_rule-pitch: var(--vertical-col)' not in ruled_body:
            fail('vertical-invariants', 'print .vertical.ruled must lock --_rule-pitch to var(--vertical-col) (avoid print probe drift)')

    if 'max-height: var(--_print-h)' not in print_css:
        fail('vertical-invariants', 'print .vertical-book.is-paged must raise max-height alongside height (Gecko 11pt spill)')

    js = vs_js.read_text(encoding='utf-8')
    if 'Math.ceil(cols * colW + padX)' not in js:
        fail('vertical-invariants', 'vertical-sheets.js getSheetBudget must use Math.ceil to prevent empty trailing columns')
    if 's.style.width = widthEm' not in js:
        fail('vertical-invariants', 'vertical-sheets.js must set paged sheet width in em for print scale invariance')
    if 'target = curP;' not in js:
        fail('vertical-invariants', 'vertical-sheets.js must sync target = curP after recursive flowNodes()')

    notes.append('vertical-invariants: CSS print rules and JS pagination guards clean')


def _extract_css_bodies(css, selector_re):
    """Return list of brace-balanced rule bodies for every match of selector_re."""
    bodies = []
    for m in re.finditer(selector_re, css):
        brace = css.find('{', m.end() - 1)
        if brace == -1:
            continue
        depth = 0
        for i in range(brace, len(css)):
            if css[i] == '{':
                depth += 1
            elif css[i] == '}':
                depth -= 1
                if depth == 0:
                    bodies.append(css[brace + 1:i])
                    break
    return bodies


def check_css_a11y_invariants(theme):
    """Guard CSS and templates against regressions caught in cross-browser audits.

    - Any `[hidden]`-toggled component that declares a non-none `display:` must
      also declare `&[hidden] { display: none; }` so author display rules do not
      defeat the UA `[hidden]` stylesheet.
    - Vertical sidebar/TOC scrollers must declare `overflow-x: hidden` (and
      `hanging-punctuation: none` on `.toc-content`) so Safari's inherited
      hanging punctuation cannot induce horizontal scrollbars, and keep the
      edge-fade scrollability cue paired with hidden native scrollbars.
    - Screen-reader-only `role="status"` live regions must explicitly declare
      `aria-live="polite"` and `aria-atomic="true"` for consistent AT behavior.
    """
    code_ui_path = theme / 'assets' / 'css' / 'components' / 'code-ui.css'
    overlays_path = theme / 'assets' / 'css' / 'components' / 'overlays.css'
    sidebar_path = theme / 'assets' / 'css' / 'components' / 'sidebar.css'
    layout_path = theme / 'assets' / 'css' / 'components' / 'layout.css'
    blocks_path = theme / 'assets' / 'css' / 'prose' / 'blocks.css'
    if not all(p.exists() for p in (code_ui_path, overlays_path, sidebar_path, layout_path, blocks_path)):
        return

    code_ui_css = strip_comments(code_ui_path.read_text(encoding='utf-8'), '.css')
    overlays_css = strip_comments(overlays_path.read_text(encoding='utf-8'), '.css')
    sidebar_css = strip_comments(sidebar_path.read_text(encoding='utf-8'), '.css')
    layout_css = strip_comments(layout_path.read_text(encoding='utf-8'), '.css')
    blocks_css = strip_comments(blocks_path.read_text(encoding='utf-8'), '.css')

    ok = True
    hidden_checks = [
        ('components/code-ui.css', code_ui_css, '.code-vars-reset', r'(?m)^\s*\.code-vars-reset\s*\{'),
        ('components/code-ui.css', code_ui_css, '.code-vars-badge', r'(?m)^\s*\.code-vars-badge\s*\{'),
        ('components/code-ui.css', code_ui_css, '.code-var-tooltip', r'(?m)^\s*\.code-var-tooltip\s*\{'),
        ('components/overlays.css', overlays_css, '.image-lightbox-nav', r'(?m)^\s*\.image-lightbox-nav\s*\{'),
        ('components/overlays.css', overlays_css, '.image-lightbox-strip', r'(?m)^\s*\.image-lightbox-strip\s*\{'),
        ('prose/blocks.css', blocks_css, '> .tab-more', r'(?m)^\s*>\s*\.tab-more\s*\{'),
        ('components/layout.css', layout_css, '.task-bar', r'(?m)^\s*\.task-bar\s*\{'),
        ('components/layout.css', layout_css, '.toc-task-card', r'(?m)^\s*\.toc-task-card\s*\{'),
        ('components/layout.css', layout_css, '.task-action-btn', r'(?m)^\s*\.task-action-btn\s*\{'),
    ]
    for fname, css, label, pat in hidden_checks:
        bodies = _extract_css_bodies(css, pat)
        if not bodies:
            fail('css-a11y-invariants', f'{fname}: rule block not found for {label}')
            ok = False
            continue
        combined = '\n'.join(bodies)
        declares_visible_display = bool(re.search(r'\bdisplay:\s*(?!none\b)[a-z-]+', combined))
        # Also detect grouped display rules (e.g. `.code-copy-btn, .code-var-tooltip { display: inline-flex; }`).
        if not declares_visible_display:
            escaped = re.escape(label.split()[-1])
            for m in re.finditer(r'(?m)^[^{};]*' + escaped + r'\b[^{};]*\{', css):
                grp_bodies = _extract_css_bodies(css[m.start():], r'^' + re.escape(m.group(0)))
                if grp_bodies and re.search(r'\bdisplay:\s*(?!none\b)[a-z-]+', grp_bodies[0]):
                    declares_visible_display = True
                    break
        if declares_visible_display and not re.search(r'&\[hidden\]\s*\{[^}]*\bdisplay:\s*none\b', combined):
            fail('css-a11y-invariants', f'{fname}: {label} sets display without &[hidden] {{ display: none; }}')
            ok = False

    side_panel_bodies = _extract_css_bodies(sidebar_css, r'\.toc,\s*\.sidebar-card\s*\{')
    if not side_panel_bodies or 'overflow-x: hidden' not in side_panel_bodies[0] or 'overflow-y: auto' not in side_panel_bodies[0]:
        fail('css-a11y-invariants', 'components/sidebar.css: .toc, .sidebar-card must pair overflow-y: auto with overflow-x: hidden')
        ok = False

    toc_bodies = _extract_css_bodies(sidebar_css, r'(?m)^  \.toc-content\s*\{')
    if not toc_bodies:
        fail('css-a11y-invariants', 'components/sidebar.css: .toc-content rule block not found')
        ok = False
    else:
        tb = toc_bodies[0]
        if 'overflow-x: hidden' not in tb or 'overflow-y: auto' not in tb:
            fail('css-a11y-invariants', 'components/sidebar.css: .toc-content must pair overflow-y: auto with overflow-x: hidden')
            ok = False
        if 'hanging-punctuation: none' not in tb:
            fail('css-a11y-invariants', 'components/sidebar.css: .toc-content must set hanging-punctuation: none (Safari horizontal overflow)')
            ok = False

    scroll_fade_bodies = _extract_css_bodies(sidebar_css, r'@supports\s*\(animation-timeline:\s*scroll\(\)\)\s*\{')
    paired_fade = [b for b in scroll_fade_bodies if '.toc-content' in b and '.sidebar-card' in b]
    if not paired_fade:
        fail('css-a11y-invariants', 'components/sidebar.css: missing @supports (animation-timeline: scroll()) block for .toc-content/.sidebar-card')
        ok = False
    else:
        fb = paired_fade[0]
        if 'scrollbar-width: none' not in fb or not re.search(r'&::-webkit-scrollbar\s*\{[^}]*\bdisplay:\s*none\b', fb):
            fail('css-a11y-invariants', 'components/sidebar.css: scroll-fade .toc-content/.sidebar-card must hide native scrollbars')
            ok = False

    layouts = theme / 'layouts'
    if layouts.is_dir():
        tag_re = re.compile(r'<[a-zA-Z][\w:-]*\b[^>]*>')
        for tpl in sorted(layouts.rglob('*')):
            if tpl.suffix not in ('.html', '.xsl'):
                continue
            text = tpl.read_text(encoding='utf-8', errors='replace')
            for tm in tag_re.finditer(text):
                tag = tm.group(0)
                if 'sr-only' in tag and re.search(r'\brole="status"', tag):
                    if 'aria-live="polite"' not in tag or 'aria-atomic="true"' not in tag:
                        rel = tpl.relative_to(theme)
                        fail('css-a11y-invariants', f'{rel}: sr-only role="status" missing aria-live="polite" or aria-atomic="true"')
                        ok = False

    if ok:
        notes.append('css-a11y-invariants: [hidden], sidebar scroll, and live-region guards clean')


_BORDER_TOKEN_MISUSE_RE = re.compile(
    r'\b(?:solid|dashed|dotted|double)\s+var\(--border\)'
    r'|\bborder(?:-[a-z]+)*-color\s*:[^;{}]*var\(--border\)'
    r'|\bcolor-mix\([^)]*var\(--border\)',
    re.I,
)


def check_css_token_usage(theme):
    """Catch `--border` shorthand misused where a single color value is expected."""
    css_dir = theme / 'assets' / 'css'
    if not css_dir.is_dir():
        return
    files = sorted(css_dir.rglob('*.css'))
    offenders = []
    for f in files:
        body = strip_comments(f.read_text(encoding='utf-8', errors='replace'), '.css')
        rel = f.relative_to(theme)
        for m in _BORDER_TOKEN_MISUSE_RE.finditer(body):
            line = body.count('\n', 0, m.start()) + 1
            offenders.append(f'{rel}:{line} ({m.group(0).strip()})')
    if offenders:
        fail('css-border-token',
             f'{len(offenders)} misuse(s) of `--border` shorthand as a color value '
             f'(use `--border-color` instead): {"; ".join(offenders[:5])}')
    else:
        notes.append(f'css-border-token: {len(files)} stylesheet(s) clean')


def check_vertical_html(public):
    """Verify rendered <blockquote class="vertical"> blocks have no unparsed syntax,
    no unbound line-start-forbidden punctuation after atomic inlines, and no 1+1
    split on 2-character jiazhu notes."""
    vblock_re = re.compile(r'<blockquote\b[^>]*\bclass="[^"]*\bvertical\b[^"]*"[^>]*>[\s\S]*?</blockquote>')
    unparsed_re = re.compile(r'\(\([^\n()]{1,80}\)\)|\]\{[o+-]\}|\]\{\(\(')
    bound_re = re.compile(
        r'<span class=(?:"(?:v-bind|ruby-bpmf-bind)"|v-bind|ruby-bpmf-bind)>'
        r'(?:<span class=(?:"(?:jiazhu|pangpi)"|jiazhu|pangpi)(?:\s[^>]*)?>(?:[^<]|</?span[^>]*>)*</span>'
        r'|<ruby>(?:[^<]|</?(?:rp|rt|span)[^>]*>)*</ruby>|[^<])*</span>'
    )
    unbound_punct_re = re.compile(
        r'(?:<span class=(?:"(?:jiazhu|pangpi)"|jiazhu|pangpi)(?:\s[^>]*)?>(?:[^<]|</?span[^>]*>)*</span>'
        r'|<ruby>(?:[^<]|</?(?:rp|rt|span)[^>]*>)*</ruby>)'
        r'[）」』》”’，。、；：！？]'
    )
    jiazhu_re = re.compile(
        r'<span class=(?:"jiazhu"|jiazhu)(?:\s[^>]*)?>(?:<span class=(?:"jiazhu-rp"|jiazhu-rp)>[^<]*</span>)?'
        r'<span class=(?:"jiazhu-col"|jiazhu-col)>([^<]*)</span>'
        r'<span class=(?:"jiazhu-col"|jiazhu-col)>([^<]*)</span>'
    )

    checked_blocks = 0
    for html_file in sorted(public.rglob('*.html')):
        text = html_file.read_text(encoding='utf-8', errors='replace')
        if 'vertical' not in text:
            continue
        rel = html_file.relative_to(public)
        for m in vblock_re.finditer(text):
            checked_blocks += 1
            block = m.group(0)
            if unparsed_re.search(block):
                fail('vertical-html', f'{rel}: unparsed vertical markup in blockquote.vertical')
            stripped = bound_re.sub('', block)
            if unbound_punct_re.search(stripped):
                fail('vertical-html', f'{rel}: unbound CJK closing punctuation after atomic inline in blockquote.vertical')
            for jm in jiazhu_re.finditer(block):
                if len(jm.group(1)) + len(jm.group(2)) <= 2:
                    fail('vertical-html', f'{rel}: <=2-char jiazhu split into two columns ({jm.group(1)}|{jm.group(2)})')

    notes.append(f'vertical-html: {checked_blocks} vertical block(s) clean')


def check_minified_css_math(public):
    """Fail if minified CSS strips required whitespace around binary + or - in math functions.

    Hugo's CSS minifier (tdewolff/minify) parses bare declarations directly
    inside nested at-rules as selectors and strips spaces around `+` inside
    calc(), turning `calc(a + b)` into invalid `calc(a+b)` which browsers drop.
    """
    css_sources = []
    for f in sorted(public.rglob('*.css')):
        css_sources.append((f.relative_to(public), f.read_text(encoding='utf-8', errors='replace')))
    for f in sorted(public.rglob('*.xsl')):
        text = f.read_text(encoding='utf-8', errors='replace')
        styles = re.findall(r'<style\b[^>]*>(.*?)</style>', text, re.I | re.S)
        if styles:
            unescaped = '\n'.join(html.unescape(s) for s in styles)
            css_sources.append((f.relative_to(public), unescaped))

    math_re = re.compile(r'\b(?:calc|min|max|clamp)\(')
    bad_plus_re = re.compile(r'(?<![\s(,eE])\+|\+(?!\s)')
    bad_plus_sci_re = re.compile(r'[0-9][eE]\+[0-9]')
    bad_plus_unary_re = re.compile(r'(?<=[(,])\+(?=[0-9.])')
    bad_minus_re = re.compile(r'(?<=\))-(?!-)|(?<=[0-9]%)-(?!-)|(?<![\s(])-(?=\()')

    total_exprs = 0
    hits = []
    for rel, css in css_sources:
        css_nc = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
        for m in math_re.finditer(css_nc):
            i = m.end()
            depth = 1
            while i < len(css_nc) and depth > 0:
                ch = css_nc[i]
                if ch == '(':
                    depth += 1
                elif ch == ')':
                    depth -= 1
                i += 1
            expr = css_nc[m.start():i]
            total_exprs += 1
            # Remove valid scientific-notation exponents and unary plus before scanning `+`.
            scrubbed = bad_plus_sci_re.sub('', expr)
            scrubbed = bad_plus_unary_re.sub('', scrubbed)
            if bad_plus_re.search(scrubbed) or bad_minus_re.search(expr):
                hits.append(f'{rel}: {expr}')

    if hits:
        fail('css-calc-spacing',
             f'{len(hits)} math expr(s) missing required whitespace around + or - '
             f'(wrap declarations inside nested at-rules in `& {{ ... }}`): '
             f'{"; ".join(hits[:5])}')
    else:
        notes.append(f'css-calc-spacing: {len(css_sources)} stylesheet(s), {total_exprs} math expr(s) clean')


def check_sitemap_robots(public):
    """Every URL in sitemap.xml is built and indexable, and robots.txt names User-agent and Sitemap."""
    sm_path = public / 'sitemap.xml'
    if sm_path.exists():
        base = _canonical_base_path(public)
        try:
            tree = ET.parse(sm_path)
        except ET.ParseError as e:
            fail('sitemap-robots', f'sitemap.xml parse error: {e}')
        else:
            locs = [el.text.strip() for el in tree.findall('.//{*}loc') if el.text]
            missing = []
            noindexed = []
            for loc in locs:
                path = urllib.parse.unquote(urllib.parse.urlsplit(loc).path)
                if not path.startswith(base):
                    missing.append(loc)
                    continue
                rel = path[len(base):].strip('/')
                if rel:
                    cand = public / rel
                    target = cand if cand.is_file() else (cand / 'index.html')
                else:
                    target = public / 'index.html'
                if not target.exists():
                    missing.append(loc)
                    continue
                html_text = target.read_text(encoding='utf-8', errors='replace')
                for tag in re.findall(r'<meta\s[^>]*>', html_text, re.I):
                    attrs = _nav_attrs(tag)
                    if attrs.get('name', '').lower() == 'robots' and 'noindex' in attrs.get('content', '').lower():
                        noindexed.append(loc)
                        break
            if missing:
                fail('sitemap-robots', f'sitemap.xml has {len(missing)} missing URL(s): {"; ".join(missing[:3])}')
            if noindexed:
                fail('sitemap-robots', f'sitemap.xml lists {len(noindexed)} noindex URL(s): {"; ".join(noindexed[:3])}')
            if not missing and not noindexed:
                notes.append(f'sitemap-robots: {len(locs)} sitemap URL(s) clean')

    robots_path = public / 'robots.txt'
    if robots_path.exists():
        rtext = robots_path.read_text(encoding='utf-8', errors='replace').strip()
        if not rtext:
            fail('sitemap-robots', 'robots.txt is empty')
        elif not re.search(r'(?im)^User-agent:\s*\S+', rtext):
            fail('sitemap-robots', 'robots.txt is missing User-agent directive')
        elif not re.search(r'(?im)^Sitemap:\s*\S+', rtext):
            fail('sitemap-robots', 'robots.txt is missing Sitemap directive')
        else:
            notes.append('sitemap-robots: robots.txt clean')


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--public', type=Path, default=None,
                    help='built site, for the checks that read output (default: skip them)')
    ap.add_argument('--content', type=Path, default=None,
                    help='site content directory, for Markdown source checks and intentional \\*\\* escapes (default: <public>/../content if present)')
    ap.add_argument('--diff', action='store_true',
                    help='print unified diffs for safe automatic Markdown fixes without modifying files (unless --fix is also passed)')
    ap.add_argument('--fix', action='store_true',
                    help='apply safe automatic Markdown fixes to --content files in place')
    ap.add_argument('--max-math-em', type=float, default=26.0,
                    help='advisory width threshold in em for KaTeX display equations (0 disables; default: 26)')
    ap.add_argument('--jobs', '-j', type=int, default=os.cpu_count() or 1,
                    help='parallel worker processes for HTML page checks (default: CPU count)')
    add_progress_args(ap)
    args = ap.parse_args()
    started = time.monotonic()

    theme = Path(__file__).resolve().parent.parent
    public = args.public.resolve() if args.public else None
    content = args.content.resolve() if args.content else (
        public.parent / 'content' if public and (public.parent / 'content').is_dir() else None
    )

    check_i18n_parity(theme)
    check_i18n_unused(theme)
    check_version_parity(theme)
    check_partial_single_return(theme)
    check_no_cjk_literals(theme)
    check_no_url_attr_i18n(theme)
    check_no_authored_inline_js(theme)
    check_vertical_invariants(theme)
    check_css_a11y_invariants(theme)
    check_css_token_usage(theme)
    if content:
        if args.content is not None and not content.is_dir():
            fail('link-wrapped-punct', f'--content path is not a directory: {content}')
        else:
            md_res = check_content_markdown(content, fix=args.fix, show_diff=args.diff)
            if args.diff and md_res.diffs:
                for diff_text in md_res.diffs:
                    sys.stdout.write(diff_text)
            if args.fix:
                if md_res.fixed_links:
                    notes.append(f'link-wrapped-punct: fixed {md_res.fixed_links} link(s) in {md_res.fixed_files} file(s)')
                else:
                    notes.append(f'link-wrapped-punct: {md_res.file_count} file(s) clean')
            elif md_res.errors:
                samples = [f'{rel}:{ln}: {before} -> {after}' for rel, ln, before, after in md_res.errors[:5]]
                fail('link-wrapped-punct',
                     f'{len(md_res.errors)} link(s) wrap paired CJK punctuation '
                     f'(move paired punctuation outside [link]; run with --diff / --fix): '
                     f'{"; ".join(samples)}')
            else:
                notes.append(f'link-wrapped-punct: {md_res.file_count} file(s) clean')
            for rel, ln, snippet in md_res.warnings:
                warn('link-hanging-punct', f'{rel}:{ln}: block-start link opens with hanging punctuation ({snippet})')
            series_count, series_warnings = check_series_order(content)
            for msg in series_warnings:
                warn('series-order', msg)
            notes.append(f'series-order: {series_count} series checked')
    elif args.fix or args.diff:
        fail('link-wrapped-punct', '--fix/--diff requires --content (or --public with sibling content/)')
    else:
        notes.append('link-wrapped-punct: skipped (no --content)')

    if public:
        check_feed_whitespace(public)
        check_xsl_wellformed(public)
        check_search_links(public)
        check_data_api_schemas(theme, public)
        check_minified_css_math(public)
        check_sitemap_robots(public)
        check_html_pages(public, content, args.max_math_em, args.jobs, args.progress)
        check_vertical_html(public)
    else:
        notes.append('feed-whitespace: skipped (no --public)')
        notes.append('xsl-wellformed: skipped (no --public)')
        notes.append('nav-active: skipped (no --public)')
        notes.append('search-links: skipped (no --public)')
        notes.append('data-api-schema: skipped (no --public)')
        notes.append('css-calc-spacing: skipped (no --public)')
        notes.append('sitemap-robots: skipped (no --public)')
        notes.append('unparsed-strong: skipped (no --public)')
        notes.append('unparsed-math: skipped (no --public)')
        notes.append('unparsed-link: skipped (no --public)')
        notes.append('schema-jsonld: skipped (no --public)')
        notes.append('display-math-width: skipped (no --public)')
        notes.append('meta-double-escape: skipped (no --public)')
        notes.append('url-whitespace: skipped (no --public)')

    for n in notes:
        print(f'  ok    {n}')
    for check, message in warnings:
        print(f'  warn  {check}: {message}')
    for check, message in failures:
        print(f'  FAIL  {check}: {message}', file=sys.stderr)

    if failures:
        print(f'\n{len(failures)} check(s) failed', file=sys.stderr)
        rc = 1
    else:
        suffix = f' ({len(warnings)} warning(s))' if warnings else ''
        print(f'\nall checks passed{suffix}')
        rc = 0
    report_elapsed(started)
    return rc


if __name__ == '__main__':
    sys.exit(main())
