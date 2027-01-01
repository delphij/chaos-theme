"""Markdown source checks and safe autofixes for the Chaos theme.

Kept separate from check.py (like _progress.py) and stdlib-only so check.py
remains cheap to run with or without --public.
"""

from dataclasses import dataclass, field
import datetime as dt
import difflib
from pathlib import Path
import re

ENCLOSURE_PAIRS = {
    '《': '》',
    '「': '」',
    '『': '』',
    '（': '）',
    '“': '”',
    '‘': '’',
    '【': '】',
    '〈': '〉',
}

_EMPHASIS_TOKENS = ('**', '__', '~~', '*', '_')
_FENCE_RE = re.compile(r'^ {0,3}(`{3,}|~{3,})')
_HEADING_TEXT_RE = re.compile(r'^( {0,3}#{1,6}\s+)')
_BARE_HEADING_RE = re.compile(r'^ {0,3}#{1,6}\s*$')
_LIST_MARKER_RE = re.compile(r'^( {0,3}(?:[-*+]|\d+[.)])\s+)')
_BQ_PREFIX_RE = re.compile(r'^((?: {0,3}> ?)+)')
_FOOTNOTE_DEF_RE = re.compile(r'^( {0,3}\[\^[^\]]+\]:\s*)')


@dataclass
class MdCheckResult:
    file_count: int = 0
    errors: list[tuple[str, int, str, str]] = field(default_factory=list)
    warnings: list[tuple[str, int, str]] = field(default_factory=list)
    diffs: list[str] = field(default_factory=list)
    fixed_files: int = 0
    fixed_links: int = 0


def _skip_code_span(text: str, start: int) -> int:
    """Given text[start] == '`', return index just past matching closing run, or past the run."""
    n = len(text)
    j = start
    while j < n and text[j] == '`':
        j += 1
    tick_len = j - start
    pos = j
    while pos < n:
        idx = text.find('`', pos)
        if idx == -1:
            return j
        end = idx
        while end < n and text[end] == '`':
            end += 1
        if end - idx == tick_len:
            return end
        pos = end
    return j


def _mask_code_spans(text: str) -> str:
    """Replace matched inline code spans with equal-length spaces for comment scanning."""
    if '`' not in text:
        return text
    n = len(text)
    out = list(text)
    i = 0
    while i < n:
        if text[i] == '\\':
            i += 2
            continue
        if text[i] == '`':
            j = i
            while j < n and text[j] == '`':
                j += 1
            end = _skip_code_span(text, i)
            if end > j:
                for p in range(i, end):
                    out[p] = ' '
            i = end
            continue
        i += 1
    return ''.join(out)


def iter_inline_links(line: str):
    """Yield (start, end, label, dest) for Markdown inline links on a single line.

    Handles nested brackets inside labels (e.g. Chaos ruby `[《[涑]{sù}水记闻》](url)`)
    and balanced parentheses or `<...>` destinations (e.g. Wikisource URLs with
    parentheses), while skipping images (`![...]`), footnotes (`[^...]`),
    escaped characters, and inline code spans.
    """
    n = len(line)
    i = 0
    while i < n:
        ch = line[i]
        if ch == '\\':
            i += 2
            continue
        if ch == '`':
            i = _skip_code_span(line, i)
            continue
        if ch == '[':
            if i > 0 and line[i - 1] == '!':
                i += 1
                continue
            if i + 1 < n and line[i + 1] == '^':
                i += 1
                continue
            depth = 1
            j = i + 1
            while j < n and depth > 0:
                c = line[j]
                if c == '\\':
                    j += 2
                    continue
                if c == '`':
                    j = _skip_code_span(line, j)
                    continue
                if c == '[':
                    depth += 1
                elif c == ']':
                    depth -= 1
                j += 1
            if depth == 0 and j < n and line[j] == '(':
                k = j + 1
                while k < n and line[k] in ' \t':
                    k += 1
                if k < n and line[k] == '<':
                    end_angle = k + 1
                    while end_angle < n:
                        if line[end_angle] == '\\':
                            end_angle += 2
                            continue
                        if line[end_angle] == '>':
                            break
                        end_angle += 1
                    if end_angle < n and line[end_angle] == '>':
                        k = end_angle + 1
                    else:
                        i += 1
                        continue
                pdepth = 1
                while k < n and pdepth > 0:
                    c = line[k]
                    if c == '\\':
                        k += 2
                        continue
                    if c in ('"', "'") and k > j + 1 and line[k - 1] in ' \t':
                        quote = c
                        k += 1
                        while k < n:
                            if line[k] == '\\':
                                k += 2
                                continue
                            if line[k] == quote:
                                k += 1
                                break
                            k += 1
                        continue
                    if c == '(':
                        pdepth += 1
                    elif c == ')':
                        pdepth -= 1
                    k += 1
                if pdepth == 0:
                    label = line[i + 1:j - 1]
                    dest = line[j + 1:k - 1]
                    yield (i, k, label, dest)
                    i = k
                    continue
        i += 1


def _strip_single_emphasis(text: str):
    """Strip one symmetric outer emphasis marker if not closed in the middle."""
    for tok in _EMPHASIS_TOKENS:
        tlen = len(tok)
        if len(text) <= 2 * tlen:
            continue
        if not (text.startswith(tok) and text.endswith(tok)):
            continue
        inner = text[tlen:-tlen]
        if tok == '*':
            # Reject single '*' if another lone '*' appears inside.
            if re.search(r'(?<!\\)(?<!\*)\*(?!\*)', inner):
                continue
        elif tok == '_':
            if re.search(r'(?<!\\)(?<!_)_(?!_)', inner):
                continue
        elif tok in inner:
            continue
        return tok, inner
    return None


def _is_full_enclosure(text: str) -> bool:
    """True if text opens with a paired delimiter that closes only at the final char."""
    if len(text) < 3:
        return False
    open_ch = text[0]
    close_ch = ENCLOSURE_PAIRS.get(open_ch)
    if close_ch is None or text[-1] != close_ch:
        return False
    depth = 0
    for idx, ch in enumerate(text):
        if ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return idx == len(text) - 1
    return False


def unwrap_outer_enclosure(label: str) -> tuple[str, str, str] | None:
    """Move fully wrapping paired CJK punctuation outside a link label.

    Preserves any symmetric outer emphasis markers inside the link, e.g.
    `[**《书名》**](url)` -> `《[**书名**](url)》`, and unwraps nested full
    enclosures like `[「《书名》」](url)` -> `「《[书名](url)》」`.
    Returns (prefix, new_label, suffix) or None when no safe unwrap applies.
    """
    prefix_parts: list[str] = []
    suffix_parts: list[str] = []
    emph_stack: list[str] = []
    pending_emph: list[str] = []
    cur = label

    while True:
        if _is_full_enclosure(cur):
            emph_stack.extend(pending_emph)
            pending_emph.clear()
            prefix_parts.append(cur[0])
            suffix_parts.append(cur[-1])
            cur = cur[1:-1]
            continue
        stripped = _strip_single_emphasis(cur)
        if stripped is not None:
            tok, inner = stripped
            pending_emph.append(tok)
            cur = inner
            continue
        break

    if not prefix_parts or not cur:
        return None

    for tok in reversed(pending_emph):
        cur = f'{tok}{cur}{tok}'
    for tok in reversed(emph_stack):
        cur = f'{tok}{cur}{tok}'

    return ''.join(prefix_parts), cur, ''.join(reversed(suffix_parts))


def _strip_bq_prefix(line: str) -> tuple[int, str]:
    m = _BQ_PREFIX_RE.match(line)
    if not m:
        return 0, line
    prefix = m.group(1)
    return prefix.count('>'), line[len(prefix):]


def _check_file(path: Path, rel: str, *, fix: bool, show_diff: bool):
    with open(path, 'r', encoding='utf-8', newline='') as f:
        raw_text = f.read()
    orig_lines = raw_text.splitlines(keepends=True)
    new_lines = list(orig_lines)

    errors: list[tuple[str, int, str, str]] = []
    warnings: list[tuple[str, int, str]] = []
    file_fixed_links = 0

    in_frontmatter = False
    fm_delim = ''
    in_fence = False
    fence_char = ''
    fence_len = 0
    fence_bq_depth = 0
    in_html_comment = False
    prev_bq_depth = 0
    at_block_start = True

    for idx, raw_line in enumerate(orig_lines):
        line_no = idx + 1
        if raw_line.endswith('\r\n'):
            body, eol = raw_line[:-2], '\r\n'
        elif raw_line.endswith('\n'):
            body, eol = raw_line[:-1], '\n'
        elif raw_line.endswith('\r'):
            body, eol = raw_line[:-1], '\r'
        else:
            body, eol = raw_line, ''

        stripped = body.strip()

        # Front matter (must start on line 1)
        if line_no == 1 and stripped in ('---', '+++'):
            in_frontmatter = True
            fm_delim = stripped
            continue
        if in_frontmatter:
            if stripped == fm_delim:
                in_frontmatter = False
                at_block_start = True
            continue

        bq_depth, content_part = _strip_bq_prefix(body)
        bq_stripped = content_part.strip()

        # Fenced code blocks (allowing blockquote prefix)
        if in_fence:
            fm = _FENCE_RE.match(content_part)
            if (
                bq_depth == fence_bq_depth
                and fm
                and fm.group(1)[0] == fence_char
                and len(fm.group(1)) >= fence_len
                and not content_part[fm.end():].strip()
            ):
                in_fence = False
                at_block_start = True
            prev_bq_depth = bq_depth
            continue

        fm = _FENCE_RE.match(content_part)
        if fm:
            marker = fm.group(1)
            # CommonMark §4.5: backtick fence info strings cannot contain backticks.
            if marker[0] != '`' or '`' not in content_part[fm.end():]:
                in_fence = True
                fence_char = marker[0]
                fence_len = len(marker)
                fence_bq_depth = bq_depth
                prev_bq_depth = bq_depth
                continue

        # Multi-line HTML comments (ignore delimiters inside inline code spans)
        masked_content = _mask_code_spans(content_part)
        if in_html_comment:
            if '-->' in masked_content:
                in_html_comment = False
                at_block_start = True
            prev_bq_depth = bq_depth
            continue
        if '<!--' in masked_content:
            # Handle lines that open an unclosed comment after stripping closed ones
            tmp = re.sub(r'<!--.*?-->', '', masked_content)
            if '<!--' in tmp:
                in_html_comment = True
                prev_bq_depth = bq_depth
                continue
            if not tmp.strip():
                at_block_start = True
                prev_bq_depth = bq_depth
                continue

        if not bq_stripped:
            at_block_start = True
            prev_bq_depth = bq_depth
            continue

        line_is_block_start = at_block_start or (bq_depth != prev_bq_depth)
        prev_bq_depth = bq_depth

        # Determine where block text starts on this line for block-start check
        text_offset = len(body) - len(content_part)
        effective_start = text_offset + (len(content_part) - len(content_part.lstrip(' ')))
        hm = _HEADING_TEXT_RE.match(content_part)
        if hm:
            # Headings inherit hanging-punctuation: first and stand alone as blocks.
            at_block_start = True
            line_is_block_start = True
            effective_start = text_offset + hm.end()
        elif _BARE_HEADING_RE.match(content_part):
            at_block_start = True
            line_is_block_start = False
        else:
            at_block_start = False
            lm = _LIST_MARKER_RE.match(content_part)
            if lm:
                line_is_block_start = True
                effective_start = text_offset + lm.end()
            else:
                fnm = _FOOTNOTE_DEF_RE.match(content_part)
                if fnm:
                    line_is_block_start = True
                    effective_start = text_offset + fnm.end()

        # Skip pure HTML comment regions on the line when scanning links
        masked_body = _mask_code_spans(body)
        comment_spans = [(m.start(), m.end()) for m in re.finditer(r'<!--.*?-->', masked_body)]
        replacements: list[tuple[int, int, str]] = []

        for start, end, label, dest in iter_inline_links(body):
            if any(cs <= start < ce for cs, ce in comment_spans):
                continue
            unwrapped = unwrap_outer_enclosure(label)
            if unwrapped is not None:
                prefix, new_label, suffix = unwrapped
                before = body[start:end]
                after = f'{prefix}[{new_label}]({dest}){suffix}'
                errors.append((rel, line_no, before, after))
                replacements.append((start, end, after))
            elif (
                line_is_block_start
                and start == effective_start
                and label
                and label[0] in ENCLOSURE_PAIRS
            ):
                warnings.append((rel, line_no, body[start:end]))

        if replacements:
            updated = body
            for start, end, after in reversed(replacements):
                updated = updated[:start] + after + updated[end:]
            new_lines[idx] = updated + eol
            file_fixed_links += len(replacements)

    diff_text = ''
    changed = new_lines != orig_lines
    if changed and show_diff:
        diff_lines = list(difflib.unified_diff(
            orig_lines,
            new_lines,
            fromfile=f'a/{rel}',
            tofile=f'b/{rel}',
        ))
        diff_text = ''.join(diff_lines)
        if diff_text and not diff_text.endswith('\n'):
            diff_text += '\n'

    if changed and fix:
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.writelines(new_lines)

    return errors, warnings, diff_text, (1 if changed and fix else 0), file_fixed_links


def check_content_markdown(content: Path, *, fix: bool = False, show_diff: bool = False) -> MdCheckResult:
    """Scan all Markdown files under `content` for link-punctuation issues."""
    result = MdCheckResult()
    if not content.is_dir():
        return result

    md_files = sorted(content.rglob('*.md'))
    result.file_count = len(md_files)
    for path in md_files:
        rel = path.relative_to(content).as_posix()
        errs, warns, diff_text, fixed_file, fixed_links = _check_file(
            path, rel, fix=fix, show_diff=show_diff
        )
        result.errors.extend(errs)
        result.warnings.extend(warns)
        if diff_text:
            result.diffs.append(diff_text)
        result.fixed_files += fixed_file
        result.fixed_links += fixed_links
    return result


_CN_DIGITS = {
    '零': 0, '一': 1, '二': 2, '三': 3, '四': 4,
    '五': 5, '六': 6, '七': 7, '八': 8, '九': 9,
}


def _parse_cn_or_int(raw: str) -> int | None:
    s = raw.strip()
    if s.isdigit():
        return int(s)
    if s == '十':
        return 10
    if '十' in s:
        left, right = s.split('十', 1)
        tens = _CN_DIGITS.get(left) if left else 1
        ones = _CN_DIGITS.get(right) if right else 0
        if tens is not None and ones is not None:
            return tens * 10 + ones
    if len(s) == 1 and s in _CN_DIGITS:
        return _CN_DIGITS[s]
    return None


def _strip_fm_scalar(val: str) -> str:
    val = val.strip()
    if len(val) >= 2 and val[0] == val[-1] and val[0] in ('"', "'"):
        inner = val[1:-1]
        if val[0] == '"':
            inner = inner.replace('\\"', '"').replace('\\\\', '\\')
        return inner.strip()
    return val


def _parse_fm_array(val: str) -> list[str]:
    val = val.strip()
    if val.startswith('[') and val.endswith(']'):
        inner = val[1:-1].strip()
        if not inner:
            return []
        items = re.findall(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|[^,]+', inner)
        return [s for s in (_strip_fm_scalar(it) for it in items) if s]
    single = _strip_fm_scalar(val)
    return [single] if single else []


def _parse_iso_date(raw: str) -> tuple[dt.datetime, str] | None:
    s = _strip_fm_scalar(raw)
    if not s:
        return None
    m_date = re.match(r'^(\d{4}-\d{2}-\d{2})$', s)
    if m_date:
        d = dt.date.fromisoformat(m_date.group(1))
        return dt.datetime(d.year, d.month, d.day, tzinfo=dt.timezone.utc), s
    iso = s[:-1] + '+00:00' if s.endswith('Z') else s
    try:
        parsed = dt.datetime.fromisoformat(iso)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=dt.timezone.utc)
    return parsed.astimezone(dt.timezone.utc), s


def _parse_frontmatter(text: str) -> dict[str, object] | None:
    lines = text.splitlines()
    if not lines:
        return None
    delim = lines[0].strip()
    if delim not in ('---', '+++'):
        return None
    is_yaml = delim == '---'
    end_idx = None
    for i in range(1, len(lines)):
        if lines[i].strip() == delim:
            end_idx = i
            break
    if end_idx is None:
        return None

    data: dict[str, object] = {}
    fm_lines = lines[1:end_idx]
    i = 0
    while i < len(fm_lines):
        line = fm_lines[i]
        sep = ':' if is_yaml else '='
        m = re.match(rf'^([A-Za-z_][A-Za-z0-9_-]*)\s*{re.escape(sep)}\s*(.*)$', line)
        if not m:
            i += 1
            continue
        key, rest = m.group(1).lower(), m.group(2).strip()
        if key == 'series':
            if is_yaml and not rest:
                items: list[str] = []
                j = i + 1
                while j < len(fm_lines):
                    lm = re.match(r'^\s+-\s+(.+)$', fm_lines[j])
                    if not lm:
                        break
                    item = _strip_fm_scalar(lm.group(1))
                    if item:
                        items.append(item)
                    j += 1
                data[key] = items
                i = j
                continue
            data[key] = _parse_fm_array(rest)
        elif key in ('title', 'series_title', 'date'):
            data[key] = _strip_fm_scalar(rest)
        elif key == 'draft':
            data[key] = rest.lower() == 'true'
        i += 1
    return data


_ORD_DAY_RE = re.compile(
    r'(?:Day\s*|(?<![A-Za-z])D)(\d{1,2})(?:\s*&\s*\d{1,2})?(?:\s*[（(]\s*([一二三四五六七八九十]+|\d{1,2})\s*[）)])?(?=[\s:：)）\-–—]|$)',
    re.I,
)
_ORD_NUM_RE = re.compile(r'(?<![A-Za-z0-9])[（(]\s*([一二三四五六七八九十]+|\d{1,2})\s*[）)]')
_ORD_PART_RE = re.compile(r'[（(]\s*(上|中|下)\s*[）)]')
_PART_RANK = {'上': 1, '中': 2, '下': 3}


def _extract_ordinal(label: str) -> tuple[str, int, int] | None:
    m_day = _ORD_DAY_RE.search(label)
    if m_day:
        day_num = int(m_day.group(1))
        sub = _parse_cn_or_int(m_day.group(2)) if m_day.group(2) else 0
        if sub is not None:
            return ('day', day_num, sub)
    m_num = _ORD_NUM_RE.search(label)
    if m_num:
        val = _parse_cn_or_int(m_num.group(1))
        if val is not None:
            return ('num', val, 0)
    m_part = _ORD_PART_RE.search(label)
    if m_part:
        return ('part', _PART_RANK[m_part.group(1)], 0)
    return None


def check_series_order(content: Path) -> tuple[int, list[str]]:
    """Warn on duplicate timestamps or inverted numbered titles within a series.

    Returns (series_count, warning_messages).
    """
    if not content.is_dir():
        return 0, []

    groups: dict[str, list[tuple[dt.datetime, str, str, str, str]]] = {}
    for path in sorted(content.rglob('*.md')):
        try:
            text = path.read_text(encoding='utf-8')
        except OSError:
            continue
        fm = _parse_frontmatter(text)
        if not fm or fm.get('draft'):
            continue
        series_list = fm.get('series')
        if not isinstance(series_list, list) or not series_list:
            continue
        date_raw = fm.get('date')
        if not isinstance(date_raw, str):
            continue
        parsed_date = _parse_iso_date(date_raw)
        if not parsed_date:
            continue
        date_utc, date_str = parsed_date
        title = str(fm.get('title') or path.stem)
        series_title = str(fm.get('series_title') or '')
        rel = path.relative_to(content).as_posix()
        for name in series_list:
            groups.setdefault(name, []).append((date_utc, date_str, rel, title, series_title))

    checked = 0
    warnings: list[str] = []
    for name, entries in sorted(groups.items()):
        if len(entries) < 2:
            continue
        checked += 1

        # 1. Duplicate exact timestamps inside the same series.
        by_ts: dict[dt.datetime, list[tuple[str, str]]] = {}
        for date_utc, date_str, _rel, title, series_title in entries:
            by_ts.setdefault(date_utc, []).append((date_str, series_title or title))
        for _ts, items in sorted(by_ts.items()):
            if len(items) >= 2:
                sample = '; '.join(lbl for _, lbl in items[:4])
                more = f' (+{len(items) - 4} more)' if len(items) > 4 else ''
                warnings.append(
                    f'series "{name}": identical date {items[0][0]} on {len(items)} pages ({sample}{more})'
                )

        # 2. Out-of-order numbered titles when sorted by (date, path).
        ordered = sorted(entries, key=lambda e: (e[0], e[2]))
        prev_ord: tuple[str, int, int] | None = None
        prev_label = ''
        for _date_utc, _date_str, _rel, title, series_title in ordered:
            label = series_title or title
            cur_ord = _extract_ordinal(label) or (
                _extract_ordinal(title) if series_title else None
            )
            if cur_ord is None:
                continue
            if prev_ord is not None and prev_ord[0] == cur_ord[0]:
                if cur_ord[1:] < prev_ord[1:]:
                    warnings.append(
                        f'series "{name}": "{prev_label}" precedes "{label}" by date'
                    )
            prev_ord = cur_ord
            prev_label = label

    return checked, warnings
