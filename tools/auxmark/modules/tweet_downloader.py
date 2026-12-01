#!/usr/bin/env python3
# Copyright 2025 The Hugo Authors
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

"""
X/Twitter Embed Downloader Module for auxmark.

Detects Hugo shortcodes for X/Twitter embeds and pre-caches them locally.

Core Logic:
- HTML sanitization (ScriptStripper)
- Hugo language detection
- Tweet ID extraction
- oEmbed API fetching
- t.co short link expansion
- Cache management

This module contains all the core logic. The standalone fetch_x_embed.py CLI
tool is a thin wrapper that uses this module.
"""

import html
import json
import random
import re
import sys
import threading
import time
from datetime import datetime, timedelta
from html.parser import HTMLParser
from pathlib import Path
from urllib import error, parse, request

from ..core import Action, BaseModule, Job


# =============================================================================
# Core Functions (shared between module and CLI)
# =============================================================================

class ScriptStripper(HTMLParser):
    """HTML parser that removes script tags and sanitizes content."""

    def __init__(self):
        super().__init__()
        self.result = []
        self.skip_tag = False

    def handle_starttag(self, tag, attrs):
        # Skip script tags entirely
        if tag == 'script':
            self.skip_tag = True
            return

        # Remove event handlers (onclick, onload, etc.)
        sanitized_attrs = [
            (key, value) for key, value in attrs
            if not key.startswith('on')
        ]

        # For iframes and img, we might want to keep them but mark for review
        if tag in ('iframe', 'embed'):
            # Comment out iframes (user can decide to restore later)
            self.result.append(f'<!-- iframe removed: {tag} ')
            return

        # Reconstruct tag
        if sanitized_attrs:
            attrs_str = ' '.join(f'{k}="{v}"' for k, v in sanitized_attrs)
            self.result.append(f'<{tag} {attrs_str}>')
        else:
            self.result.append(f'<{tag}>')

    def handle_endtag(self, tag):
        if tag == 'script':
            self.skip_tag = False
            return
        if tag in ('iframe', 'embed'):
            self.result.append(' -->')
            return
        self.result.append(f'</{tag}>')

    def handle_data(self, data):
        if not self.skip_tag:
            self.result.append(data)

    def handle_startendtag(self, tag, attrs):
        if tag == 'script':
            return
        if tag in ('iframe', 'embed'):
            self.result.append(f'<!-- self-closing {tag} removed -->')
            return
        # Remove event handlers
        sanitized_attrs = [(k, v) for k, v in attrs if not k.startswith('on')]
        if sanitized_attrs:
            attrs_str = ' '.join(f'{k}="{v}"' for k, v in sanitized_attrs)
            self.result.append(f'<{tag} {attrs_str} />')
        else:
            self.result.append(f'<{tag} />')

    def get_sanitized_html(self) -> str:
        return ''.join(self.result)


def detect_hugo_language(site_root: Path) -> str | None:
    """
    Detect the Hugo site's language from its config files.

    Reads `locale`, falling back to `languageCode`, which Hugo deprecated in
    0.158.0 in favour of it. Sites on either spelling are handled.

    Maps Hugo language codes to X supported language codes.
    X supported languages: https://developer.x.com/en/docs/x-for-websites/supported-languages
    """
    # X language code mapping (Hugo locale -> X lang parameter)
    lang_map = {
        'ar': 'ar',     # Arabic
        'bn': 'bn',     # Bengali
        'cs': 'cs',     # Czech
        'da': 'da',     # Danish
        'de': 'de',     # German
        'el': 'el',     # Greek
        'en': 'en',     # English
        'en-us': 'en',
        'en-gb': 'en-gb',
        'es': 'es',     # Spanish
        'fa': 'fa',     # Persian
        'fi': 'fi',     # Finnish
        'fil': 'fil',   # Filipino
        'fr': 'fr',     # French
        'he': 'he',     # Hebrew
        'hi': 'hi',     # Hindi
        'hu': 'hu',     # Hungarian
        'id': 'id',     # Indonesian
        'it': 'it',     # Italian
        'ja': 'ja',     # Japanese
        'ja-jp': 'ja',
        'ko': 'ko',     # Korean
        'ko-kr': 'ko',
        'msa': 'msa',   # Malay
        'nl': 'nl',     # Dutch
        'no': 'no',     # Norwegian
        'pl': 'pl',     # Polish
        'pt': 'pt',     # Portuguese
        'ro': 'ro',     # Romanian
        'ru': 'ru',     # Russian
        'sv': 'sv',     # Swedish
        'th': 'th',     # Thai
        'tr': 'tr',     # Turkish
        'uk': 'uk',     # Ukrainian
        'ur': 'ur',     # Urdu
        'vi': 'vi',     # Vietnamese
        'zh-cn': 'zh-cn',  # Simplified Chinese
        'zh-tw': 'zh-tw',  # Traditional Chinese
    }

    # Try to find and read config file
    for config_file in ['hugo.toml', 'config.toml']:
        config_path = site_root / config_file
        if config_path.exists():
            try:
                with open(config_path, 'r', encoding='utf-8') as f:
                    content = f.read()
                    # Simple regex over the config; `locale` wins because a
                    # site migrating from `languageCode` may still carry both.
                    for key in ('locale', 'languageCode'):
                        match = re.search(
                            rf'^\s*{key}\s*=\s*["\']([^"\']+)["\']',
                            content, re.IGNORECASE | re.MULTILINE)
                        if match:
                            hugo_lang = match.group(1).lower()
                            x_lang = lang_map.get(hugo_lang)
                            if x_lang:
                                return x_lang
            except Exception:
                # If we can't read the config, just continue
                pass

    return None


def extract_tweet_id(input_str: str) -> str | None:
    """
    Extract tweet ID from various input formats.

    Supports:
    - https://x.com/username/status/1234567890
    - https://twitter.com/username/status/1234567890
    - 1234567890 (raw ID)
    """
    # If it's already just digits, return it
    if input_str.isdigit():
        return input_str

    # Try to extract from URL
    patterns = [
        r'(?:x\.com|twitter\.com)/\w+/status/(\d+)',
        r'status/(\d+)',
    ]

    for pattern in patterns:
        match = re.search(pattern, input_str)
        if match:
            return match.group(1)

    return None


class HostThrottle:
    """
    Spaces out requests to the same host, across threads and callers.

    Each call reserves the next free slot for its host and sleeps until then,
    so the lock is never held while sleeping. This covers every request the
    module makes, whether it comes from the auxmark worker pool or from a
    fetch_x_embed.py batch, and t.co lookups as well as oEmbed calls.
    """

    def __init__(self, interval: float = 1.0):
        self.interval = interval
        self._next_slot: dict[str, float] = {}
        self._lock = threading.Lock()

    def wait(self, url: str) -> None:
        host = parse.urlparse(url).netloc
        with self._lock:
            now = time.monotonic()
            start = max(now, self._next_slot.get(host, now))
            self._next_slot[host] = start + self.interval
        if start > now:
            time.sleep(start - now)


throttle = HostThrottle()

RETRYABLE_STATUS = (429, 500, 502, 503, 504)
MAX_RETRY_AFTER = 300.0


def _retry_after(e: error.HTTPError) -> float | None:
    """Seconds requested by a Retry-After header, if it holds a number."""
    value = e.headers.get('Retry-After', '') if e.headers else ''
    try:
        return min(max(float(value), 0.0), MAX_RETRY_AFTER)
    except ValueError:
        return None  # Absent, or an HTTP date; fall back to our own backoff


def request_with_retry(
    url: str,
    do_request,
    what: str,
    max_retries: int = 3,
    retry_delay: float = 1.0,
    retry_backoff: float = 2.0
):
    """
    Call do_request() with per-host throttling and exponential backoff.

    Network errors and HTTP 429/5xx are retried, waiting at least as long as
    a Retry-After header asks, with a little jitter so parallel workers do
    not retry in lockstep. Other HTTP errors are permanent. Returns whatever
    do_request() returns, or None once it gives up.
    """
    delay = retry_delay

    for attempt in range(max_retries):
        throttle.wait(url)
        try:
            result = do_request()
            if attempt > 0:
                print(f"  ✓ Fetched {what} on attempt {attempt + 1}", file=sys.stderr)
            return result
        except error.HTTPError as e:
            last_error = f"HTTP {e.code}: {e.reason}"
            should_retry = e.code in RETRYABLE_STATUS
            wait = max(delay, _retry_after(e) or 0.0)
        except (error.URLError, OSError) as e:
            last_error = str(getattr(e, 'reason', e))
            should_retry = True
            wait = delay

        if not should_retry:
            print(f"  ✗ Permanent error for {what} ({last_error}), not retrying", file=sys.stderr)
            return None
        if attempt == max_retries - 1:
            print(f"  ✗ {what}: failed after {max_retries} attempts: {last_error}", file=sys.stderr)
            return None

        wait *= random.uniform(1.0, 1.25)
        print(f"  ⚠ {what}: attempt {attempt + 1}/{max_retries} failed: {last_error}", file=sys.stderr)
        print(f"    Retrying in {wait:.1f}s...", file=sys.stderr)
        time.sleep(wait)
        delay *= retry_backoff

    return None


def fetch_oembed(
    tweet_id: str,
    defang: bool = True,
    lang: str | None = None,
    max_retries: int = 3,
    retry_delay: float = 1.0,
    retry_backoff: float = 2.0,
    timeout: int = 30
) -> dict | None:
    """
    Fetch oEmbed data from X's public API with retry logic.

    Args:
        tweet_id: The tweet ID to fetch
        defang: If True, request omit_script to avoid receiving script tags
        lang: X language code (e.g., 'en', 'zh-cn')
        max_retries: Maximum number of retry attempts
        retry_delay: Initial delay between retries (seconds)
        retry_backoff: Multiplier for exponential backoff
        timeout: Request timeout in seconds
    """
    tweet_url = f'https://x.com/i/status/{tweet_id}'

    # Build query parameters
    params = {'url': tweet_url}

    # Only request omit_script if we're going to defang anyway
    if defang:
        params['omit_script'] = 'true'

    if lang:
        params['lang'] = lang

    query = parse.urlencode(params)
    oembed_url = f'https://publish.x.com/oembed?{query}'

    def do_request():
        with request.urlopen(oembed_url, timeout=timeout) as response:
            return response.read()

    body = request_with_retry(oembed_url, do_request, f"tweet {tweet_id}",
                              max_retries, retry_delay, retry_backoff)
    if body is None:
        return None

    try:
        return json.loads(body.decode('utf-8'))
    except json.JSONDecodeError as e:
        print(f"  ✗ Error decoding JSON response: {e}", file=sys.stderr)
        return None


def sanitize_html(html: str) -> str:
    """Remove scripts and sanitize HTML content."""
    parser = ScriptStripper()
    parser.feed(html)
    return parser.get_sanitized_html()


TCO_URL_RE = re.compile(r'https?://t\.co/[A-Za-z0-9]+')


class _NoRedirect(request.HTTPRedirectHandler):
    """Surface redirects as HTTPError instead of following them."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def resolve_tco(
    url: str,
    max_retries: int = 3,
    retry_delay: float = 1.0,
    retry_backoff: float = 2.0,
    timeout: int = 30
) -> str | None:
    """
    Resolve a t.co short link to its destination.

    X offers no free API for this, but t.co itself answers a non-browser
    client with a plain 301 whose Location is the destination. Only that one
    hop is taken: the destination is what the author linked to, even if it
    is itself a redirect.
    """
    opener = request.build_opener(_NoRedirect)
    req = request.Request(url, method='HEAD', headers={'User-Agent': 'auxmark'})

    def do_request():
        try:
            with opener.open(req, timeout=timeout):
                return ''  # A 2xx means t.co did not redirect
        except error.HTTPError as e:
            if e.code not in (301, 302, 303, 307, 308):
                raise
            location = e.headers.get('Location', '')
            if parse.urlparse(location).scheme in ('http', 'https'):
                return location
            return ''

    return request_with_retry(url, do_request, url,
                              max_retries, retry_delay, retry_backoff) or None


def expand_tco_links(html_content: str, **retry_opts) -> str:
    """
    Replace t.co short links in embed HTML with their destinations.

    The oEmbed HTML uses the t.co URL as both the href and the link text, so
    every occurrence is replaced. Links that fail to resolve are left as-is.
    retry_opts are passed on to resolve_tco().
    """
    expanded = {}
    for url in dict.fromkeys(TCO_URL_RE.findall(html_content)):
        target = resolve_tco(url, **retry_opts)
        if target:
            expanded[url] = html.escape(target, quote=True)
        else:
            print(f"  ⚠ Could not expand {url}, keeping it", file=sys.stderr)

    if not expanded:
        return html_content
    return TCO_URL_RE.sub(lambda m: expanded.get(m.group(0), m.group(0)), html_content)


def save_embed_data(
    tweet_id: str,
    oembed_data: dict,
    data_dir: Path,
    defang: bool = True,
    expand_links: bool = True,
    **retry_opts
) -> None:
    """
    Save oEmbed data to data directory.

    retry_opts (max_retries, retry_delay, retry_backoff, timeout) apply to
    the t.co lookups made when expand_links is set.
    """
    # Ensure directory exists
    data_dir.mkdir(parents=True, exist_ok=True)

    # Save full JSON (the unmodified oEmbed response)
    json_path = data_dir / f'{tweet_id}.json'
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump(oembed_data, f, ensure_ascii=False, indent=2)

    # Save HTML (sanitized if defang=True)
    if 'html' in oembed_data:
        html_content = oembed_data['html']
        if defang:
            html_content = sanitize_html(html_content)
        if expand_links:
            html_content = expand_tco_links(html_content, **retry_opts)

        html_path = data_dir / f'{tweet_id}.html'
        with open(html_path, 'w', encoding='utf-8') as f:
            f.write(html_content)


# Compact browser bookmarklet that extracts the focused tweet from a logged-in
# X/Twitter page's DOM and copies a clean JSON payload to the clipboard.
# Touches only visible DOM text (no cookies, no network requests, no API calls).
BOOKMARKLET_JS = (
    "javascript:(()=>{const m=location.pathname.match(/^\\/([^/]+)\\/status\\/(\\d+)/);"
    "if(!m){alert('Open a single X status page first.');return;}"
    "const[,h,id]=m;"
    "const arts=[...document.querySelectorAll('article[data-testid=\"tweet\"]')];"
    "const art=arts.find(a=>a.querySelector(`a[href*=\"/status/${id}\"] time`))||"
    "arts.find(a=>a.querySelector(`a[href*=\"/status/${id}\"]`))||arts[0];"
    "if(!art){alert('Could not find tweet element on this page.');return;}"
    "const txt=el=>{if(!el)return'';let s='';const w=n=>{"
    "if(n.nodeType===3)s+=n.nodeValue;"
    "else if(n.nodeName==='IMG')s+=n.getAttribute('alt')||'';"
    "else if(n.nodeName==='BR')s+='\\n';"
    "else for(const c of n.childNodes)w(c);};w(el);return s.trim();};"
    "const uEl=art.querySelector('[data-testid=\"User-Name\"] a');"
    "const tEl=art.querySelector('[data-testid=\"tweetText\"]');"
    "const tm=art.querySelector(`a[href*=\"/status/${id}\"] time`)||art.querySelector('time');"
    "const data={url:`https://x.com/${h}/status/${id}`,author_name:txt(uEl)||h,"
    "author_handle:h,text:txt(tEl),datetime:tm?.getAttribute('datetime')||'',"
    "date_text:tm?.textContent?.trim()||'',lang:tEl?.getAttribute('lang')||''};"
    "const out=JSON.stringify(data,null,2);"
    "(navigator.clipboard?.writeText(out)||Promise.reject())"
    ".then(()=>alert(`Copied X embed JSON for @${h}/${id}`))"
    ".catch(()=>prompt('Copy X embed JSON:',out));})()"
)


def build_oembed_from_capture(
    capture: dict,
    site_lang: str | None = None
) -> tuple[str, dict]:
    """
    Build a standard oEmbed-compatible dict from browser-captured tweet JSON.

    Expected keys: url (or id), text; optional: author_name, author_handle,
    datetime, date_text, lang.
    """
    raw_url = str(capture.get('url') or capture.get('id') or '').strip()
    tweet_id = extract_tweet_id(raw_url)
    if not tweet_id:
        raise ValueError(f"Could not extract tweet ID from '{raw_url}'")

    handle = str(capture.get('author_handle') or '').strip().lstrip('@')
    if not handle:
        m = re.search(r'(?:x\.com|twitter\.com)/([^/]+)/status/\d+', raw_url)
        handle = m.group(1) if m else 'unknown'

    canonical_url = f'https://x.com/{handle}/status/{tweet_id}'
    author_url = f'https://x.com/{handle}'
    author_name = str(capture.get('author_name') or handle).strip()
    text = str(capture.get('text') or '').strip()
    if not text:
        raise ValueError("Captured tweet JSON has empty 'text'")

    tweet_lang = str(capture.get('lang') or '').strip()
    data_lang = site_lang or tweet_lang or 'en'

    date_label = str(capture.get('date_text') or '').strip()
    iso_dt = str(capture.get('datetime') or '').strip()
    if not date_label and iso_dt:
        date_label = iso_dt[:10]
    if not date_label:
        date_label = canonical_url

    p_lang_attr = f' lang="{html.escape(tweet_lang, quote=True)}"' if tweet_lang else ''
    escaped_text = html.escape(text).replace('\r\n', '\n').replace('\n', '<br>')
    embed_html = (
        f'<blockquote class="twitter-tweet" data-lang="{html.escape(data_lang, quote=True)}">'
        f'<p{p_lang_attr} dir="ltr">{escaped_text}</p>'
        f'&mdash; {html.escape(author_name)} (@{html.escape(handle)}) '
        f'<a href="{html.escape(canonical_url, quote=True)}">{html.escape(date_label)}</a>'
        f'</blockquote>\n\n'
    )

    oembed_data = {
        'url': canonical_url,
        'author_name': author_name,
        'author_url': author_url,
        'html': embed_html,
        'width': 550,
        'height': None,
        'type': 'rich',
        'provider_name': 'X',
        'provider_url': 'https://x.com',
        'version': '1.0',
        'source': 'browser-capture',
    }
    if iso_dt:
        oembed_data['datetime'] = iso_dt
    return tweet_id, oembed_data


def process_captured_tweet(
    capture: dict,
    data_dir: Path,
    site_root: Path | None = None,
    defang: bool = True,
    force: bool = False,
    expand_links: bool = True,
    assume_yes: bool = False
) -> bool:
    """
    Preview, confirm, and save a browser-captured tweet into `data_dir`.
    """
    site_lang = detect_hugo_language(site_root) if site_root else None
    try:
        tweet_id, oembed_data = build_oembed_from_capture(capture, site_lang=site_lang)
    except ValueError as e:
        print(f"Error: {e}", file=sys.stderr)
        return False

    json_path = data_dir / f'{tweet_id}.json'
    if json_path.exists() and not force:
        print(f"Tweet {tweet_id} already cached. Use --refresh to overwrite.")
        return True

    handle = oembed_data['author_url'].rsplit('/', 1)[-1]
    date_preview = capture.get('date_text') or capture.get('datetime') or '(unknown)'
    print(f"Tweet:  {oembed_data['url']}")
    print(f"Author: {oembed_data['author_name']} (@{handle})")
    print(f"Date:   {date_preview}")
    print(f"Text:\n{capture.get('text', '').strip()}\n")

    if not assume_yes:
        try:
            answer = input(f"Save to {data_dir / f'{tweet_id}.{{json,html}}'}? [y/N] ").strip().lower()
        except EOFError:
            answer = ''
        if answer not in ('y', 'yes'):
            print("Cancelled.")
            return False

    save_embed_data(
        tweet_id,
        oembed_data,
        data_dir,
        defang=defang,
        expand_links=expand_links
    )
    print(f"Saved JSON: {data_dir / f'{tweet_id}.json'}")
    print(f"Saved HTML: {data_dir / f'{tweet_id}.html'} (defanged={defang})")
    return True


def process_single_tweet(
    tweet_input: str,
    data_dir: Path,
    site_root: Path | None = None,
    defang: bool = True,
    lang: str | None = None,
    force: bool = False,
    max_retries: int = 3,
    retry_delay: float = 1.0,
    retry_backoff: float = 2.0,
    timeout: int = 30,
    expand_links: bool = True
) -> bool:
    """
    Process a single tweet URL or ID.

    Args:
        tweet_input: Tweet URL or ID
        data_dir: Directory to save cache files
        site_root: Hugo site root for language detection
        defang: Remove scripts and tracking
        lang: Language code (auto-detected if None and site_root provided)
        force: Force refresh even if cached
        max_retries: Maximum number of retry attempts
        retry_delay: Initial delay between retries (seconds)
        retry_backoff: Multiplier for exponential backoff
        timeout: Request timeout in seconds
        expand_links: Replace t.co short links with their destinations

    Returns:
        True if successful, False otherwise
    """
    tweet_id = extract_tweet_id(tweet_input)
    if not tweet_id:
        print(f"Error: Could not extract tweet ID from '{tweet_input}'", file=sys.stderr)
        return False

    # Check if already cached
    json_path = data_dir / f'{tweet_id}.json'
    if json_path.exists() and not force:
        print(f"Tweet {tweet_id} already cached. Use --refresh to update.")
        return True

    # Auto-detect language if needed
    if lang is None and site_root:
        lang = detect_hugo_language(site_root)
        if lang:
            print(f"Detected Hugo languageCode -> X lang: {lang}")

    print(f"Fetching tweet {tweet_id}...")
    oembed_data = fetch_oembed(
        tweet_id,
        defang=defang,
        lang=lang,
        max_retries=max_retries,
        retry_delay=retry_delay,
        retry_backoff=retry_backoff,
        timeout=timeout
    )

    if oembed_data:
        save_embed_data(tweet_id, oembed_data, data_dir, defang,
                        expand_links=expand_links,
                        max_retries=max_retries,
                        retry_delay=retry_delay,
                        retry_backoff=retry_backoff,
                        timeout=timeout)
        print(f"Saved JSON: {data_dir / f'{tweet_id}.json'}")
        print(f"Saved HTML: {data_dir / f'{tweet_id}.html'} (defanged={defang})")
        return True
    else:
        print(f"Failed to fetch tweet {tweet_id}", file=sys.stderr)
        return False


def process_batch(
    batch_file: Path,
    data_dir: Path,
    site_root: Path | None = None,
    defang: bool = True,
    force: bool = False,
    expand_links: bool = True,
    progress=None
) -> bool:
    """
    Process multiple tweets from a file (one URL/ID per line).

    Args:
        batch_file: Path to file containing tweet URLs/IDs
        data_dir: Directory to save cache files
        site_root: Hugo site root for language detection
        defang: Remove scripts and tracking
        force: Force refresh even if cached
        expand_links: Replace t.co short links with their destinations
        progress: Optional Progress reporter from _progress.py

    Returns:
        True if all succeeded, False if any failed
    """
    if not batch_file.exists():
        print(f"Error: Batch file '{batch_file}' not found", file=sys.stderr)
        return False

    with open(batch_file, 'r', encoding='utf-8') as f:
        lines = [line.strip() for line in f if line.strip() and not line.startswith('#')]

    items = progress.iter(lines, total=len(lines)) if progress is not None else lines
    success_count = 0
    for line in items:
        if process_single_tweet(line, data_dir, site_root, defang, lang=None, force=force,
                                expand_links=expand_links):
            success_count += 1

    print(f"\nProcessed {success_count}/{len(lines)} tweets successfully")
    return success_count == len(lines)


def fetch_tweet_cached(
    tweet_id: str,
    data_dir: Path,
    site_root: Path | None = None,
    defang: bool = True,
    cache_max_age_days: int = 30,
    force_refresh: bool = False,
    max_retries: int = 3,
    retry_delay: float = 1.0,
    retry_backoff: float = 2.0,
    timeout: int = 30,
    expand_links: bool = True
) -> bool:
    """
    Fetch and cache a tweet (module-friendly interface).

    This function is designed to be called by the auxmark tweet_downloader module.
    It checks cache age and only fetches if needed.

    Args:
        tweet_id: The tweet ID to fetch
        data_dir: Path to data directory (e.g., site_root/data/x_embeds)
        site_root: Path to Hugo site root (for language detection)
        defang: Remove scripts and tracking (default: True)
        cache_max_age_days: Maximum age of cache in days (default: 30)
        force_refresh: Force re-fetch even if cache exists (default: False)
        max_retries: Maximum number of retry attempts
        retry_delay: Initial delay between retries (seconds)
        retry_backoff: Multiplier for exponential backoff
        timeout: Request timeout in seconds
        expand_links: Replace t.co short links with their destinations

    Returns:
        True if successful (cached or fetched), False otherwise
    """
    json_path = data_dir / f'{tweet_id}.json'

    # Check if cache exists and is fresh
    if json_path.exists() and not force_refresh:
        try:
            age = datetime.now() - datetime.fromtimestamp(json_path.stat().st_mtime)
            if age < timedelta(days=cache_max_age_days):
                # Cache is fresh, skip
                return True
        except Exception:
            # If we can't check age, proceed to fetch
            pass

    # Fetch and save
    return process_single_tweet(
        tweet_id,
        data_dir,
        site_root=site_root,
        defang=defang,
        lang=None,  # Will be auto-detected
        force=force_refresh,
        max_retries=max_retries,
        retry_delay=retry_delay,
        retry_backoff=retry_backoff,
        timeout=timeout,
        expand_links=expand_links
    )


# =============================================================================
# BaseModule Implementation
# =============================================================================


class TweetDownloaderModule(BaseModule):
    """Module for downloading and caching X/Twitter embeds."""

    name = "tweet_downloader"
    description = "Cache X/Twitter embeds locally"
    # Use .* for now, optimize later
    regex = re.compile(r".*")

    # Optimized regex (for future use):
    # regex = re.compile(r'\{\{<\s*x\s+user="[^"]+"\s+id="[^"]+"\s*>\}\}')

    def __init__(self, config: dict | None = None):
        """Initialize tweet downloader module."""
        super().__init__(config)

        # Configuration defaults
        self.cache_max_age_days = self.config.get('cache_max_age_days', 30)
        self.defang = self.config.get('defang', True)
        self.max_retries = self.config.get('max_retries', 3)
        self.retry_delay = self.config.get('retry_delay', 1.0)
        self.retry_backoff = self.config.get('retry_backoff', 2.0)
        self.timeout = self.config.get('timeout', 30)
        self.expand_links = self.config.get('expand_links', True)
        throttle.interval = self.config.get('request_interval', 1.0)

        # Detect paths
        self.git_root = self._find_git_root()
        if self.git_root:
            self.data_dir = self.git_root / 'data' / 'x_embeds'
            self.data_dir.mkdir(parents=True, exist_ok=True)
        else:
            print("Warning: Could not detect git root for tweet_downloader", file=sys.stderr)
            self.data_dir = None

    def _find_git_root(self) -> Path | None:
        """Find git repository root."""
        import subprocess
        try:
            result = subprocess.run(
                ['git', 'rev-parse', '--show-toplevel'],
                capture_output=True,
                text=True,
                check=True
            )
            return Path(result.stdout.strip())
        except Exception:
            return None

    def probe(self, file_path: Path, line_no: int, line: str) -> tuple[Action, dict]:
        """
        Detect Hugo X/Twitter shortcode.

        Looks for: {{< x user="username" id="1234567890" >}}
        """
        if self.data_dir is None:
            return (Action.IGNORE, {})

        # Simple pattern matching for Hugo shortcode
        # Pattern: {{< x user="..." id="..." >}}
        match = re.search(r'\{\{<\s*x\s+user="([^"]+)"\s+id="([^"]+)"\s*>\}\}', line)

        if match:
            user = match.group(1)
            tweet_id_str = match.group(2)

            # Validate that id is numeric
            tweet_id = extract_tweet_id(tweet_id_str)
            if not tweet_id:
                return (Action.IGNORE, {})

            # Request preprocessing only (no postprocessing needed)
            metadata = {
                'user': user,
                'tweet_id': tweet_id
            }

            return (Action.TAG_WITH_PREPROCESS_ONLY, metadata)

        return (Action.IGNORE, {})

    def preprocess(self, job: Job) -> bool:
        """
        Fetch and cache tweet data.

        Uses fetch_x_embed.py's module interface.
        """
        if self.data_dir is None:
            print("Error: data_dir not initialized", file=sys.stderr)
            return False

        tweet_id = job.metadata.get('tweet_id')
        if not tweet_id:
            print(f"Error: No tweet_id in job metadata", file=sys.stderr)
            return False

        print(f"  Fetching tweet {tweet_id}...")

        try:
            success = fetch_tweet_cached(
                tweet_id=tweet_id,
                data_dir=self.data_dir,
                site_root=self.git_root,
                defang=self.defang,
                cache_max_age_days=self.cache_max_age_days,
                force_refresh=False,
                max_retries=self.max_retries,
                retry_delay=self.retry_delay,
                retry_backoff=self.retry_backoff,
                timeout=self.timeout,
                expand_links=self.expand_links
            )

            if success:
                print(f"  ✓ Tweet {tweet_id} cached successfully")
            else:
                print(f"  ✗ Failed to cache tweet {tweet_id}", file=sys.stderr)

            return success

        except Exception as e:
            print(f"  ✗ Error caching tweet {tweet_id}: {e}", file=sys.stderr)
            return False

    def postprocess(self, file_path: Path) -> bool:
        """
        No post-processing needed.

        Hugo shortcodes read cached data directly.
        """
        return True
