#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
build_search_index.py: Offline search index generator for Chaos theme.

Scans Hugo content directory, extracts post metadata, performs Chinese & English
tokenization using Jieba, and generates a compact inverted index JSON file
for client-side full-text search. The index is two strings, the terms and
their posting lists (see pack_index); assets/js/search.js is the decoder.

Traditional Chinese characters are indexed as their Simplified forms, from the
vendored OpenCC character table (see load_fold_table), so that a query in
either script finds a post in either. The pairs a query may need go into the
index for search.js to fold the query with.
"""

import argparse
from concurrent.futures import ProcessPoolExecutor
from contextlib import nullcontext
import csv
import json
import os
import re
import subprocess
import sys
import time
import warnings
from collections import defaultdict
from urllib.parse import urlsplit

from _progress import Progress, add_progress_args, report_elapsed

# Suppress invalid escape sequence warnings from vendored jieba on Python 3.12+
warnings.filterwarnings("ignore", category=SyntaxWarning, module=".*jieba.*")

# Try importing system-installed jieba first; fallback to vendored copy
try:
    import jieba
except ImportError:
    script_dir = os.path.dirname(os.path.abspath(__file__))
    vendor_dir = os.path.join(script_dir, "vendor")
    if os.path.exists(os.path.join(vendor_dir, "jieba")):
        sys.path.insert(0, vendor_dir)
        import jieba
    else:
        sys.stderr.write(
            "Error: 'jieba' not found in system Python or themes/chaos/tools/vendor/jieba.\n"
        )
        sys.exit(1)

OPENCC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "vendor", "opencc")

# Goes into an index beside the pairs taken from the table, which are a part of
# OpenCC redistributed: its Apache License asks that whoever receives them is
# told where they are from and under what terms.
FOLD_CREDIT = (
    "fold: Traditional to Simplified Chinese character pairs from "
    "TSCharacters.txt of OpenCC {version} (https://github.com/BYVoid/OpenCC), "
    "Copyright the OpenCC authors, licensed under the Apache License, "
    "Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0)"
)


def load_fold_table(directory: str = OPENCC_DIR):
    """Reads OpenCC's TSCharacters.txt as ({traditional: simplified}, version).

    A line is a character, a tab, and its Simplified forms separated by
    spaces, the usual one first; that one is taken. Which form is right depends
    on the word, and OpenCC settles it with a phrase table. An index needs
    only that the text and the query fold alike, so the first form will do:
    at worst two words become one term, and a query finds both.

    A pair with a character outside the Basic Multilingual Plane is left out.
    search.js folds a string one UTF-16 unit at a time and relies on the
    result being as long as the original, to highlight a match in a title as
    it was written.
    """
    table = {}
    with open(os.path.join(directory, "TSCharacters.txt"), "r", encoding="utf-8") as f:
        for line in f:
            if line.startswith("#") or "\t" not in line:
                continue
            key, values = line.rstrip("\n").split("\t", 1)
            value = values.split(" ")[0]
            if len(key) != 1 or len(value) != 1 or key == value:
                continue
            if ord(key) > 0xFFFF or ord(value) > 0xFFFF:
                continue
            table[key] = value
    with open(os.path.join(directory, "VERSION"), "r", encoding="utf-8") as f:
        version = f.read().strip()
    return table, version


# Regular expression for exact cryptographic hashes (MD5, SHA-1, SHA-256)
HEX_HASH_RE = re.compile(r"^[0-9a-fA-F]{32}$|^[0-9a-fA-F]{40}$|^[0-9a-fA-F]{64}$")


def load_stopwords_file(filepath: str) -> set:
    """Reads stopwords from file, ignoring comments starting with '#' and blank lines."""
    words = set()
    if not filepath or not os.path.isfile(filepath):
        return words
    try:
        with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                words.add(line.lower())
    except Exception as e:
        sys.stderr.write(f"Warning: Failed to read stopwords from {filepath}: {e}\n")
    return words


# Emphasis-dot [text]{.}, color swatches [label]{#hex|#color} / []{#hex},
# categorical markers [label]{:marker} / {:m:marker}, and ruby [base]{rt} /
# [base]^{rt} / [base]^(rt) (brace-form ruby reserves # . : ! @ ~ $ =),
# expanded for the page by typeset-content.html, whose patterns these mirror.
#
# The bracketed text excludes "[" as well as "]". Without that, a ruby run
# inside link text, "[[義]{ぎ}[訓]{くん}](url)", matched from the link's own
# "[" and took "[義" as the first base. The link pass happened to repair it,
# but any other stray "[" before a ruby on the line ("[注：[经]{工}…") would
# leak into the indexed word.
EM_DOT_RE = re.compile(r"\[((?:\x00\d+\x00|[^\[\]\x00\n]){1,32})\]\{\.\}")
# A swatch label counts held inline code as one unit, as the template does.
_SWATCH_COLOR = r"#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4}|red|orange|yellow|green|blue|purple|gray)"
_MARKER_TOKEN = r"(?:circle-o|circle|diamond-o|diamond|triangle-o|triangle|square-o|square|cross|[●○◆◇▲△■□×]|[1-6])"
COLOR_SWATCH_RE = re.compile(
    rf"\[((?:\x00\d+\x00|[^\[\]\x00\n]){{0,64}})\]"
    rf"\{{(?:{_SWATCH_COLOR}|:(?:m:)?{_MARKER_TOKEN}(?:{_SWATCH_COLOR})?)\}}"
)
RUBY_UNIT_RE = re.compile(
    r"\[([^\[\]\n]{1,32})\](?:\^?\{([^#.:!@~$=}\n][^}\n]{0,31})\}|\^\(([^)\n]{1,32})\))"
)
RUBY_RUN_RE = re.compile(
    r"(?:\[[^\[\]\n]{1,32}\](?:\^?\{[^#.:!@~$=}\n][^}\n]{0,31}\}|\^\([^)\n]{1,32}\)))+"
)

# Fenced blocks and inline code spans, which prose-only rewrites must not
# touch. The page never expands [text]{.} or ruby there (typeset-content.html
# skips <pre> and <code>), and code is full of the same shape: a regex such as
# [0-9]{2} or a call such as handlers[cmd](ctx) would otherwise be rewritten as
# ruby or a Markdown link, losing the literal the index keeps code for.
#
# Fences are anchored at line start with backreferenced length (\1 / \2, and no
# backticks in a backtick fence's info string per CommonMark 4.5), so a 4-tick
# fence wrapping ``` examples or a mid-line ```` ```text ```` inline code span
# cannot close early or invert prose/code parity across the rest of the post.
CODE_SPAN_RE = re.compile(
    r"^[ \t>]*(`{3,})[^`\n]*\n[\s\S]*?(?:^[ \t>]*\1`*[ \t]*$|\Z)"
    r"|^[ \t>]*(~{3,})[^\n]*\n[\s\S]*?(?:^[ \t>]*\2~*[ \t]*$|\Z)"
    r"|(?<!`)(`+)(?!`)[^\n]+?(?<!`)\3(?!`)",
    re.MULTILINE,
)
HTML_TAG_RE = re.compile(r"<!--[\s\S]*?-->|</?[A-Za-z][^>\n]*>")


def outside_code(text: str, fn) -> str:
    """Applies fn to prose while holding code fences and spans in placeholders."""
    spans = []

    def _stash(m: re.Match) -> str:
        idx = len(spans)
        spans.append(m.group(0))
        return f"\n\x00{idx}\x00\n" if "\n" in m.group(0) else f"\x00{idx}\x00"

    cleaned = fn(CODE_SPAN_RE.sub(_stash, text.replace("\x00", "")))
    return re.sub(r"\x00(\d+)\x00", lambda m: spans[int(m.group(1))], cleaned)


def clean_markdown(text: str) -> str:
    """Strips Markdown syntax, shortcodes, and HTML tags from text."""
    # Unwrap ruby runs [经]{工}[验]{伤} -> keep base "经验" contiguous in place
    # and append joined annotations ("工伤", "biàn tài") so both layers are indexed.
    ruby_notes = []

    def _unwrap_ruby(match: re.Match) -> str:
        units = list(RUBY_UNIT_RE.finditer(match.group(0)))
        bases = "".join(u.group(1) for u in units)
        notes = [u.group(2) or u.group(3) for u in units]
        sep = "" if all(not re.search(r"[A-Za-z0-9]", n) for n in notes) else " "
        ruby_notes.append(sep.join(notes))
        return bases

    def _unwrap_links(s: str) -> str:
        s = re.sub(r"!\[[^\[\]\n]*\]\([^)\n]*\)", " ", s)
        return re.sub(r"\[([^\[\]\n]*)\]\([^)\n]*\)", r"\1", s)

    def _clean_prose(prose: str) -> str:
        # Remove Hugo shortcodes {{< ... >}} or {{% ... %}}
        prose = re.sub(r"\{\{[%<].*?[%>]\}\}", " ", prose)
        # Remove HTML comments and tags without eating "< 2" inequalities across lines
        prose = HTML_TAG_RE.sub(" ", prose)
        # Unwrap inner links/images, color swatches, then ruby and [text]{.}
        # (code is in \x00N\x00 placeholders, so [`code`](url) and [text `code`]{.}
        # unwrap cleanly while literal [x]{2} or arr[i](x) inside code stays
        # untouched), then outer links.
        prose = _unwrap_links(prose)
        prose = COLOR_SWATCH_RE.sub(r"\1", prose)
        prose = RUBY_RUN_RE.sub(_unwrap_ruby, prose)
        prose = EM_DOT_RE.sub(r"\1", prose)
        prose = _unwrap_links(prose)
        # Strip Goldmark block/heading attribute lists ({.dialogue}, {#custom-id})
        return re.sub(
            r"(?:^[ \t]*|\s)\{[.#][A-Za-z0-9_.-]+(?:\s+[^}\n]*)?\}[ \t]*$",
            " ",
            prose,
            flags=re.MULTILINE,
        )

    text = outside_code(text, _clean_prose)
    if ruby_notes:
        text = f"{text} {' '.join(ruby_notes)}"
    # Remove code fence markers (```lang {opts} ... ```) while preserving technical code content
    text = re.sub(
        r"^[ \t>]*(?:`{3,}|~{3,})[a-zA-Z0-9_\-\.+]*(?:[ \t]+\{[^}\n]*\})?[ \t]*$",
        " ",
        text,
        flags=re.MULTILINE,
    )
    text = re.sub(r"(?:`{3,}|~{3,})[a-zA-Z0-9_\-\.]*", " ", text)
    # Remove inline code backticks while preserving code identifier text
    text = re.sub(r"`([^`]+)`", r" \1 ", text)
    text = re.sub(r"`", " ", text)
    # Remove headings marker
    text = re.sub(r"^[#\s]+", " ", text, flags=re.MULTILINE)
    # Remove blockquotes, table borders, bold/italic markers
    text = re.sub(r"[*_~>|=-]", " ", text)
    # Collapse multiple whitespaces
    return re.sub(r"\s+", " ", text).strip()


def parse_frontmatter(content: str):
    """Extracts the front matter fields the index needs, and the body.

    Read with regular expressions rather than a YAML or TOML parser, so that
    the script needs nothing beyond the standard library and the vendored
    jieba. That covers what posts are written with -- `key: value` or
    `key = value`, inline arrays and YAML block lists -- and not nested tables
    or multi-line strings.
    """
    fm_match = re.match(r"^(?:---|\+\+\+)\s*\n([\s\S]*?)\n(?:---|\+\+\+)\s*\n([\s\S]*)$", content)
    if not fm_match:
        return {}, content

    fm_raw, body = fm_match.groups()

    def unquote(value: str) -> str:
        return value.strip("\"' ")

    def scalar(key: str) -> str:
        """The value of `key` (a regex, so `a|b` reads either), or an empty string."""
        m = re.search(rf'^(?:{key})\s*[:=]\s*["\']?(.*?)["\']?\s*$', fm_raw, re.MULTILINE | re.IGNORECASE)
        return unquote(m.group(1)) if m else ""

    def flag(key: str) -> bool:
        return scalar(key).lower() == "true"

    def items(key: str) -> list:
        """The values of an inline array `key: [a, b]`, or of a YAML block list."""
        m = re.search(rf"^[ \t]*{key}\s*[:=]\s*\[(.*?)\]", fm_raw, re.MULTILINE | re.DOTALL | re.IGNORECASE)
        if m:
            values = m.group(1).split(",")
        else:
            m = re.search(rf"^[ \t]*{key}[ \t]*:[ \t]*\n((?:[ \t]*-[ \t]+.*(?:\n|$))+)", fm_raw, re.MULTILINE | re.IGNORECASE)
            values = re.findall(r"^[ \t]*-[ \t]+(.*)$", m.group(1), re.MULTILINE) if m else []
        return [unquote(v) for v in values if unquote(v)]

    meta = {
        "description": scalar("description"),
        "lastmod": scalar("lastmod"),
        "tags": items("tags"),
        "categories": items("categories"),
        # Three ways to keep a post out, or down. noindex / private / robots:
        # out of search engines and of this index alike.
        "noindex": flag("noindex") or flag("private") or "noindex" in scalar("robots").lower(),
        # searchHidden / search_hidden / search = false: out of this index only.
        "search_hidden": flag("searchHidden") or flag("search_hidden") or scalar("search").lower() == "false",
        # deprecated / outdated: indexed, but ranked lower and badged.
        "deprecated": flag("deprecated") or flag("outdated"),
    }
    return meta, body


def published_pages(site_dir: str, hugo: str, base_url: str) -> list:
    """The pages Hugo publishes, from `hugo list published`.

    Asked of Hugo rather than worked out here: Hugo alone knows the site's
    final configuration -- baseURL, [permalinks], disablePathToLower -- and
    how it turns a file name, a slug or a url into a path. A page it does not
    list is one it does not publish: a draft, or one dated in the future or
    past its expiry date. Each row carries the page's file, relative to the
    site, its title, its date and its permalink.
    """
    env = {**os.environ, "HUGO_BASEURL": base_url} if base_url else None
    try:
        result = subprocess.run([hugo, "list", "published", "--source", site_dir],
                                env=env, capture_output=True, text=True, encoding="utf-8")
    except OSError as e:
        sys.exit(f"Error: cannot run {hugo}: {e}")
    if result.returncode != 0:
        sys.exit(f"Error: `{hugo} list published` failed:\n{result.stderr.strip()}")
    # Regular pages only, not sections or the home page; and Markdown, which
    # is what this script knows how to read.
    return [row for row in csv.DictReader(result.stdout.splitlines())
            if row["kind"] == "page" and row["path"].endswith(".md")]


def load_site_params(site_dir: str, hugo: str) -> dict:
    """Reads the merged Hugo site params (including theme defaults) via `hugo config`."""
    try:
        result = subprocess.run([hugo, "config", "--format", "json", "--source", site_dir],
                                capture_output=True, text=True, encoding="utf-8")
        if result.returncode == 0:
            cfg = json.loads(result.stdout)
            return cfg.get("params") or {}
    except (OSError, ValueError):
        pass
    return {}


def load_theme_api_version(script_dir: str) -> int:
    """Reads the theme-owned data API schema version from assets/chaos_api.json."""
    api_path = os.path.join(os.path.dirname(script_dir), "assets", "chaos_api.json")
    try:
        with open(api_path, "r", encoding="utf-8") as f:
            return int(json.load(f).get("version", 1))
    except (OSError, ValueError, TypeError):
        return 1


def data_prefix_from_params(params: dict, api_version: int) -> str:
    """Derives the versioned static data prefix (e.g. '_data/v1') from params.data.prefix and theme API version."""
    data_cfg = params.get("data")
    prefix = "_data"
    if isinstance(data_cfg, dict) and "prefix" in data_cfg:
        prefix = str(data_cfg["prefix"]).strip("/")
    version = f"v{api_version}"
    return f"{prefix}/{version}" if prefix else version


def git_lastmod_dates(site_dir: str) -> dict:
    """Returns {repo-relative-path: 'YYYY-MM-DD'} from git history (latest commit per file)."""
    try:
        result = subprocess.run(
            ["git", "-C", site_dir, "log", "--format=::%cs", "--name-only"],
            capture_output=True, text=True, encoding="utf-8",
        )
    except OSError:
        return {}
    if result.returncode != 0:
        return {}
    dates = {}
    current = ""
    for line in result.stdout.splitlines():
        if line.startswith("::"):
            current = line[2:].strip()
        elif line and current and line not in dates:
            dates[line] = current
    return dates


# Common technical terms with symbols that should be preserved intact
TECH_SYMBOLS = [
    "google+", "c++", "c#", ".net", "notepad++", "g++", "clang++", "tcp/ip"
]


def is_valid_token(w: str, stop_words: set) -> bool:
    """Evaluates if a token is valid for the search inverted index.

    Filters out:
    1. Pure punctuation or strings lacking any alphanumeric or CJK character.
    2. Words in the active stop words set.
    3. Machine-generated hashes (MD5, SHA-1, SHA-256) and extreme token lengths (> 64).
    4. Pure integers whose significant digits < 3 (filters 0-9 and leading-zero fragments,
       while preserving HTTP status codes like 404, RFC numbers like 821/3522, and years).
    5. Anything holding whitespace, which separates the terms in the index.
    """
    if not w or w in stop_words:
        return False
    # Terms are joined by spaces in the index, so none may hold whitespace
    if any(ch.isspace() for ch in w):
        return False
    # Must contain at least one semantic character (CJK, Latin letter, or digit)
    if not re.search(r"[\u4e00-\u9fa5a-zA-Z0-9]", w):
        return False
    # Exclude machine hashes and extreme run lengths
    if len(w) > 64 or HEX_HASH_RE.match(w):
        return False
    # Pure numbers: require at least 3 significant digits
    if w.isdigit():
        if len(w.lstrip("0")) < 3:
            return False
    return True


# The 64 digits of a posting list. assets/js/search.js holds the same string.
POSTING_DIGITS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_"


def encode_postings(doc_ids: list) -> str:
    """Encodes ascending doc ids as text: the gap from each id to the next, less one.

    A gap is written least significant digit first in base 32; a digit with 32
    added has another after it. Nearby ids -- most of them, in a list sorted by
    date -- take one character each instead of a decimal number and a comma.
    """
    out = []
    prev = -1
    for doc_id in doc_ids:
        gap = doc_id - prev - 1
        prev = doc_id
        while gap > 31:
            out.append(POSTING_DIGITS[32 | (gap & 31)])
            gap >>= 5
        out.append(POSTING_DIGITS[gap])
    return "".join(out)


def pack_index(index: dict, fold: dict = None, credit: str = "", sent: set = None) -> dict:
    """Packs {term: [doc ids]} into two space-joined strings, in the same order.

    Two strings parse far faster in the browser than an array per term, and
    search.js decodes a posting list only when a query asks for its term. The
    terms are sorted so that the same content always builds the same file.

    With fold, the index also gets the pairs of it that a query could need:
    those whose Simplified character is in one of these terms, as one string
    of the two characters of each pair in turn. A Traditional character whose
    Simplified form is in no term matches nothing folded or not. sent holds
    the Traditional characters an earlier tier has already given, which are
    skipped here and added to.
    """
    terms = sorted(index)
    packed = {
        "terms": " ".join(terms),
        "postings": " ".join(encode_postings(index[term]) for term in terms),
    }
    if fold:
        used = set(packed["terms"])
        pairs = sorted(
            (trad, simp) for trad, simp in fold.items()
            if simp in used and (sent is None or trad not in sent)
        )
        if pairs:
            packed["fold"] = "".join(trad + simp for trad, simp in pairs)
            packed["foldCredit"] = credit
            if sent is not None:
                sent.update(trad for trad, _ in pairs)
    return packed


_TECH_SYM_RE = re.compile(r"\b[a-zA-Z0-9_\-\.]+(?:\+\+|[+#])")

_WORKER_STATE: dict = {}


def tokenize(text: str, stop_words: set, fold: dict = None) -> set:
    """Segments text into lowercase searchable tokens, skipping stop words and invalid tokens.

    fold is a str.translate table. Folding comes before segmentation: jieba's
    dictionary is of Simplified words, and cuts those better.
    """
    tokens = set()
    if not text:
        return tokens
    if fold:
        text = text.translate(fold)

    # Pre-extract alphanumeric tokens with technical symbols (e.g. Google+, C++, C#, .NET)
    for sym in _TECH_SYM_RE.findall(text):
        s = sym.lower()
        if is_valid_token(s, stop_words):
            tokens.add(s)

    for word in jieba.cut_for_search(text):
        w = word.strip().lower()
        if is_valid_token(w, stop_words):
            tokens.add(w)
    return tokens


def _init_tokenize_worker(
    stop_words: set,
    fold_ords: dict,
    custom_words: list[str],
    max_body_chars: int,
) -> None:
    jieba.setLogLevel(30)  # logging.WARNING: keep stderr clean for progress bar
    for w in TECH_SYMBOLS:
        jieba.add_word(w)
    for w in custom_words:
        jieba.add_word(w)
    _WORKER_STATE["stop_words"] = stop_words
    _WORKER_STATE["fold_ords"] = fold_ords
    _WORKER_STATE["max_body_chars"] = max_body_chars


def _tokenize_chunk(chunk: list[tuple[int, tuple[str, ...], str]]) -> list[tuple[int, set, set]]:
    stop_words = _WORKER_STATE["stop_words"]
    fold_ords = _WORKER_STATE["fold_ords"]
    max_body_chars = _WORKER_STATE["max_body_chars"]
    out = []
    for doc_id, tier1_texts, body in chunk:
        tier1_tokens = set()
        for text in tier1_texts:
            tier1_tokens |= tokenize(text, stop_words, fold_ords)
        if max_body_chars > 0:
            body = body[:max_body_chars]
        body_tokens = tokenize(body, stop_words, fold_ords)
        out.append((doc_id, tier1_tokens, body_tokens - tier1_tokens))
    return out



def main():
    parser = argparse.ArgumentParser(description="Build offline search index for Chaos theme.")
    parser.add_argument("--content", default="content", help="Path to Hugo content directory (default: content)")
    parser.add_argument("--output", default="", help="Path to output Tier 1 / core search-index.json (default: assets/<params.data.prefix>/v<schema>/search-index.json)")
    parser.add_argument("--output-body", default="", help="Path to output Tier 2 / body search-index.json (default: auto derived as <stem>-body.json)")
    parser.add_argument("--single-file", action="store_true", help="Generate legacy monolithic single-file index instead of two-tier")
    parser.add_argument("--base-url", default="", help="baseURL to publish under, overriding the site's (default: the site's)")
    parser.add_argument("--hugo", default="hugo", help="Hugo executable, asked for each page's URL (default: hugo)")
    parser.add_argument("--max-body-chars", type=int, default=0, help="Max body characters to index per post; 0 indexes the whole body (default: 0)")
    parser.add_argument("--stopwords", default="", help="Path to custom stopwords file (overrides default)")
    parser.add_argument("--extra-stopwords", default="", help="Path to extra stopwords file (augments default)")
    parser.add_argument("--keep-traditional", action="store_true", help="Index Traditional Chinese characters as written instead of as their Simplified forms")
    parser.add_argument("--use-lastmod", action="store_true", help='Store lastmod instead of creation date in search results (auto-enabled when params.postDate is "footer" or "none", or deprecated hidePostDate = true)')
    parser.add_argument("--jobs", "-j", type=int, default=os.cpu_count() or 1, help="Parallel worker processes for tokenization (default: CPU count)")
    add_progress_args(parser)
    args = parser.parse_args()
    started = time.monotonic()

    content_dir = os.path.abspath(args.content)
    if not os.path.isdir(content_dir):
        sys.stderr.write(f"Content directory not found: {content_dir}\n")
        sys.exit(1)

    script_dir = os.path.dirname(os.path.abspath(__file__))
    api_version = load_theme_api_version(script_dir)
    site_dir = os.path.dirname(content_dir)
    site_params = load_site_params(site_dir, args.hugo)
    data_prefix = data_prefix_from_params(site_params, api_version)
    default_output_path = os.path.abspath(
        os.path.join(site_dir, "assets", *([data_prefix] if data_prefix else []), "search-index.json")
    )
    if args.output:
        output_path = os.path.abspath(args.output)
        legacy_output_path = os.path.abspath(os.path.join(site_dir, "assets", "search-index.json"))
        if output_path == legacy_output_path and output_path != default_output_path:
            rel_default = os.path.relpath(default_output_path, site_dir)
            sys.stderr.write(
                f"Warning (deprecated): --output {args.output} writes to the legacy root assets/ path. "
                f"Drop --output (and --content content) so the index is written to {rel_default} "
                f"(and remove any hardcoded params.search.indexURL in your site config).\n"
            )
    else:
        output_path = default_output_path
    if args.output_body:
        output_body_path = os.path.abspath(args.output_body)
    else:
        root, ext = os.path.splitext(output_path)
        output_body_path = f"{root}-body{ext or '.json'}"

    default_stopwords_file = os.path.join(script_dir, "stopwords.txt")

    # --stopwords replaces the theme's list outright, so the site's own
    # data/stopwords.txt is added only to the default one.
    stop_words = load_stopwords_file(args.stopwords or default_stopwords_file)
    if not args.stopwords:
        auto_site_stopwords = os.path.join(os.path.dirname(content_dir), "data", "stopwords.txt")
        site_words = load_stopwords_file(auto_site_stopwords)
        if site_words:
            print(f"Loaded {len(site_words)} extra stopwords from {auto_site_stopwords}")
            stop_words.update(site_words)

    if args.extra_stopwords:
        extra_words = load_stopwords_file(args.extra_stopwords)
        if extra_words:
            print(f"Loaded {len(extra_words)} extra stopwords from {args.extra_stopwords}")
            stop_words.update(extra_words)

    # Stop words are matched after folding, so they are folded as well.
    fold, fold_credit = {}, ""
    if not args.keep_traditional:
        fold, opencc_version = load_fold_table()
        fold_credit = FOLD_CREDIT.format(version=opencc_version)
        stop_words = {"".join(fold.get(ch, ch) for ch in word) for word in stop_words}
    fold_ords = str.maketrans(fold)

    pages = published_pages(site_dir, args.hugo, args.base_url)
    post_date = str(site_params.get("postdate") or "").strip().lower()
    use_lastmod = (
        args.use_lastmod
        or post_date in ("footer", "none")
        or (not post_date and bool(site_params.get("hidepostdate")))
    )
    git_dates = git_lastmod_dates(site_dir) if use_lastmod else {}

    print(f"Active stop words: {len(stop_words)} terms")
    print(f"Reading the {len(pages)} pages Hugo publishes from {site_dir}...")

    parsed_posts = []
    custom_words = set()
    with Progress("reading", total=len(pages), mode=args.progress, unit="pages") as prog:
        for page in prog.iter(pages):
            filepath = os.path.join(site_dir, page["path"])
            try:
                with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
                    content = f.read()
            except Exception as e:
                sys.stderr.write(f"Warning: Failed to read {filepath}: {e}\n")
                continue

            meta, body = parse_frontmatter(content)
            if meta.get("noindex", False) or meta.get("search_hidden", False):
                continue

            title = page["title"].strip() or os.path.splitext(os.path.basename(filepath))[0]
            # Hugo's zero date is a page without one. When postDate is "footer"/"none"
            # (or deprecated hidePostDate = true), prefer front-matter lastmod, then
            # git's last commit date, then date.
            date = "" if page["date"].startswith("0001-") else page["date"][:10]
            if use_lastmod:
                fm_mod = meta.get("lastmod", "").strip()[:10]
                git_mod = git_dates.get(page["path"], "")
                date = fm_mod or git_mod or date
            tags = meta.get("tags", [])
            # A tag with a symbol in it (C++, C#) is taught to jieba as one word.
            # Every post is read before any is tokenized below, so the word holds
            # in all of them, whichever post carried the tag.
            for tag in tags:
                if any(ch in tag for ch in "+#"):
                    custom_words.add(tag.strip().lower())
            categories = meta.get("categories", [])

            clean_body = clean_markdown(body)
            # Only retain summary if explicitly set in front matter to keep docs payload compact
            summary = meta.get("description", "").strip()

            parsed_posts.append({
                "title": title,
                # A path, not the absolute permalink, so the index works on any host.
                "url": urlsplit(page["permalink"]).path,
                "date": date,
                "summary": summary,
                "tags": tags,
                "categories": categories,
                "clean_body": clean_body,
                "deprecated": meta.get("deprecated", False),
            })

    # Newest first, and a post's position is its doc id. search.js breaks a tie
    # in score by the lower id, so by the newer post; and posts on a subject
    # tend to come close together in time, which keeps the gaps in a posting
    # list small.
    parsed_posts.sort(key=lambda p: (p["date"] or "", p["title"]), reverse=True)

    # Two tiers, so that the dialog is usable after a small download. Tier 1
    # has the documents and the terms of their titles, tags and categories;
    # tier 2 the terms of their bodies, several times the size, which
    # search.js fetches afterwards.
    docs = []
    tier1_index = defaultdict(list)
    tier2_index = defaultdict(list)
    work_items = []

    for doc_id, post in enumerate(parsed_posts):
        doc_entry = {
            "title": post["title"],
            "url": post["url"],
            "date": post["date"],
            "tags": post["tags"],
        }
        if post["summary"]:
            doc_entry["summary"] = post["summary"]
        if post.get("deprecated"):
            doc_entry["deprecated"] = True
        docs.append(doc_entry)
        work_items.append((doc_id, (post["title"], *post["tags"], *post["categories"]), post["clean_body"]))

    sorted_custom = sorted(custom_words)
    chunk_size = 32
    chunks = [work_items[i:i + chunk_size] for i in range(0, len(work_items), chunk_size)]
    worker_count = 1 if len(work_items) < 128 or args.jobs <= 1 else min(args.jobs, len(chunks))

    with Progress("indexing", total=len(parsed_posts), mode=args.progress, unit="posts") as prog:
        if worker_count == 1:
            _init_tokenize_worker(stop_words, fold_ords, sorted_custom, args.max_body_chars)
        with (
            ProcessPoolExecutor(
                max_workers=worker_count,
                initializer=_init_tokenize_worker,
                initargs=(stop_words, fold_ords, sorted_custom, args.max_body_chars),
            )
            if worker_count > 1
            else nullcontext()
        ) as pool:
            stream = map(_tokenize_chunk, chunks) if pool is None else pool.map(_tokenize_chunk, chunks)
            for chunk_res in stream:
                for doc_id, tier1_tokens, tier2_tokens in chunk_res:
                    for token in tier1_tokens:
                        tier1_index[token].append(doc_id)
                    # A term the post has in tier 1 stays out of its tier 2 list: search.js
                    # joins a term's two lists, and a doc id in both would be counted twice.
                    for token in tier2_tokens:
                        tier2_index[token].append(doc_id)
                prog.update(len(chunk_res))

    if args.single_file:
        # The same two tiers in one file. A term's lists do not overlap, but
        # their ids interleave, and encode_postings wants them ascending.
        for token, doc_ids in tier2_index.items():
            tier1_index[token] = sorted(tier1_index[token] + doc_ids)

    def write_index(path: str, payload: dict) -> float:
        """Writes one index file and returns its size in KB."""
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
        return os.path.getsize(path) / 1024

    # The body index leaves out the pairs the core one has: search.js has
    # loaded the core index by the time it reads this one.
    fold_sent = set()
    t1_size_kb = write_index(output_path, {"schema": api_version, "docs": docs, **pack_index(tier1_index, fold, fold_credit, fold_sent)})

    if args.single_file:
        print("Successfully generated monolithic search index:")
        print(f"  - Total indexed posts: {len(docs)}")
        print(f"  - Total unique terms:  {len(tier1_index)}")
        print(f"  - Output file:         {output_path} ({t1_size_kb:.1f} KB)")
    else:
        t2_size_kb = write_index(output_body_path, {"schema": api_version, **pack_index(tier2_index, fold, fold_credit, fold_sent)})
        print("Successfully generated two-tier search index:")
        print(f"  - Total indexed posts: {len(docs)}")
        print(f"  - Tier 1 (Core):       {output_path} ({t1_size_kb:.1f} KB, {len(tier1_index)} terms)")
        print(f"  - Tier 2 (Body):       {output_body_path} ({t2_size_kb:.1f} KB, {len(tier2_index)} terms)")
    report_elapsed(started)


if __name__ == "__main__":
    main()
