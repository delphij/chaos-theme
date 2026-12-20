"""Unit and end-to-end tests for _md_checks.py and check.py --diff/--fix."""

from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

TOOLS_DIR = Path(__file__).resolve().parent
CHECK_PY = TOOLS_DIR / 'check.py'
sys.path.insert(0, str(TOOLS_DIR))

from _md_checks import ENCLOSURE_PAIRS, check_content_markdown, iter_inline_links, unwrap_outer_enclosure


class UnwrapOuterEnclosureTests(unittest.TestCase):
    def test_all_enclosure_pairs(self):
        for o, c in ENCLOSURE_PAIRS.items():
            with self.subTest(pair=f'{o}{c}'):
                self.assertEqual(unwrap_outer_enclosure(f'{o}标题{c}'), (o, '标题', c))

    def test_nested_ruby_preserved(self):
        label = '《[涑]{sù}水记闻》'
        self.assertEqual(unwrap_outer_enclosure(label), ('《', '[涑]{sù}水记闻', '》'))

    def test_outer_emphasis_preserved_inside(self):
        self.assertEqual(unwrap_outer_enclosure('**《书名》**'), ('《', '**书名**', '》'))
        self.assertEqual(unwrap_outer_enclosure('***《书名》***'), ('《', '***书名***', '》'))
        self.assertEqual(unwrap_outer_enclosure('*「词」*'), ('「', '*词*', '」'))
        self.assertEqual(unwrap_outer_enclosure('__『引文』__'), ('『', '__引文__', '』'))
        self.assertEqual(unwrap_outer_enclosure('~~（旧称）~~'), ('（', '~~旧称~~', '）'))
        self.assertEqual(unwrap_outer_enclosure('《**书名**》'), ('《', '**书名**', '》'))

    def test_nested_full_enclosures(self):
        self.assertEqual(unwrap_outer_enclosure('「《书名》」'), ('「《', '书名', '》」'))
        self.assertEqual(unwrap_outer_enclosure('「**《书名》**」'), ('「《', '**书名**', '》」'))

    def test_non_autofixable_cases(self):
        self.assertIsNone(unwrap_outer_enclosure('《宋史》卷三百三《列传》'))
        self.assertIsNone(unwrap_outer_enclosure('（A）（B）'))
        self.assertIsNone(unwrap_outer_enclosure('《续资治通鉴长编》卷一百四十六'))
        self.assertIsNone(unwrap_outer_enclosure('FreeBSD（存档）'))
        self.assertIsNone(unwrap_outer_enclosure('**《甲》**与**《乙》**'))
        self.assertIsNone(unwrap_outer_enclosure('《》'))
        self.assertIsNone(unwrap_outer_enclosure('**《》**'))


class LinkScannerTests(unittest.TestCase):
    def test_nested_ruby_and_paren_url(self):
        line = '据[《[涑]{sù}水记闻》](https://zh.wikisource.org/wiki/涑水記聞/卷10)及[《续资治通鉴长编》](https://zh.wikisource.org/wiki/續資治通鑑長編_(四庫全書本)/卷146)记载。'
        links = list(iter_inline_links(line))
        self.assertEqual(len(links), 2)
        self.assertEqual(links[0][2], '《[涑]{sù}水记闻》')
        self.assertEqual(links[0][3], 'https://zh.wikisource.org/wiki/涑水記聞/卷10')
        self.assertEqual(links[1][2], '《续资治通鉴长编》')
        self.assertEqual(links[1][3], 'https://zh.wikisource.org/wiki/續資治通鑑長編_(四庫全書本)/卷146')

    def test_skips_code_images_footnotes_and_ruby(self):
        line = '`[《代码》](u)` ![《图》](x.png) [^《注》]: foo [《词》]{note} [《正文》](ok)'
        links = list(iter_inline_links(line))
        self.assertEqual([(l[2], l[3]) for l in links], [('《正文》', 'ok')])

    def test_angle_bracket_destination(self):
        line = '[《书名》](<https://example.com/a(b)>)'
        links = list(iter_inline_links(line))
        self.assertEqual([(l[2], l[3]) for l in links], [('《书名》', '<https://example.com/a(b)>')])

    def test_escaped_paren_in_destination(self):
        line = r'[《书名》](https://example.com/a\)b)'
        links = list(iter_inline_links(line))
        self.assertEqual([(l[2], l[3]) for l in links], [('《书名》', r'https://example.com/a\)b')])

    def test_angle_bracket_whitespace_and_quoted_title(self):
        line = '[《甲》]( <https://example.com/a> ) [《乙》](https://example.com "note (1)") [《丙》](https://example.com \'note )\')'
        links = list(iter_inline_links(line))
        self.assertEqual([(l[2], l[3]) for l in links], [
            ('《甲》', ' <https://example.com/a> '),
            ('《乙》', 'https://example.com "note (1)"'),
            ('《丙》', "https://example.com 'note )'"),
        ])

    def test_apostrophe_in_url_not_treated_as_title(self):
        line = "[《书名》](https://en.wikipedia.org/wiki/Murphy's_law_(test))"
        links = list(iter_inline_links(line))
        self.assertEqual([(l[2], l[3]) for l in links], [
            ('《书名》', "https://en.wikipedia.org/wiki/Murphy's_law_(test)"),
        ])


class CheckContentMarkdownTests(unittest.TestCase):
    def _write(self, root: Path, rel: str, text: str) -> Path:
        p = root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        with open(p, 'w', encoding='utf-8', newline='') as f:
            f.write(text)
        return p

    def test_skips_frontmatter_fences_comments_and_handles_crlf(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            src = (
                '---\r\n'
                'title: "[《标题》](https://example.com)"\r\n'
                '---\r\n'
                '\r\n'
                '```markdown\r\n'
                '[《代码块》](https://example.com)\r\n'
                '```\r\n'
                '\r\n'
                '> ~~~markdown\r\n'
                '> [《引用代码块》](https://example.com)\r\n'
                '> ~~~\r\n'
                '\r\n'
                '<!--\r\n'
                '[《多行注释》](https://example.com)\r\n'
                '-->\r\n'
                '\r\n'
                '<!-- [《单行注释》](https://example.com) -->\r\n'
                '\r\n'
                '[《宋史》](u1)[《续资治通鉴长编》](u2)\r\n'
                '\r\n'
                '据[《[涑]{sù}水记闻》](https://zh.wikisource.org/wiki/涑水記聞/卷10)与[**《书名》**](u3)和[「《嵌套》」](u4)。\r\n'
            )
            p = self._write(root, 'post.md', src)
            res = check_content_markdown(root, fix=True, show_diff=True)
            self.assertEqual(len(res.errors), 5)
            self.assertEqual(res.fixed_files, 1)
            self.assertEqual(res.fixed_links, 5)
            self.assertEqual(len(res.warnings), 0)

            with open(p, 'r', encoding='utf-8', newline='') as f:
                updated = f.read()
            self.assertIn('\r\n', updated)
            self.assertIn('《[宋史](u1)》《[续资治通鉴长编](u2)》\r\n', updated)
            self.assertIn('《[[涑]{sù}水记闻](https://zh.wikisource.org/wiki/涑水記聞/卷10)》', updated)
            self.assertIn('《[**书名**](u3)》', updated)
            self.assertIn('「《[嵌套](u4)》」', updated)
            # Untouched regions
            self.assertIn('title: "[《标题》](https://example.com)"', updated)
            self.assertIn('[《代码块》](https://example.com)', updated)
            self.assertIn('[《引用代码块》](https://example.com)', updated)
            self.assertIn('[《多行注释》](https://example.com)', updated)
            self.assertIn('[《单行注释》](https://example.com)', updated)

    def test_toml_frontmatter_and_hanging_punct_warning(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            src = (
                '+++\n'
                'title = "[《标题》](https://example.com)"\n'
                '+++\n'
                '\n'
                '[《续资治通鉴长编》卷一百四十六](u1)开篇。\n'
                '\n'
                '句中提到[《续资治通鉴长编》卷一百四十六](u1)不报错也不警告。\n'
                '\n'
                '- [《宋史》卷三百三《列传》](u2)\n'
                '\n'
                '> [（A）（B）](u3)\n'
            )
            self._write(root, 'post.md', src)
            res = check_content_markdown(root)
            self.assertEqual(res.errors, [])
            self.assertEqual([(w[1], w[2]) for w in res.warnings], [
                (5, '[《续资治通鉴长编》卷一百四十六](u1)'),
                (9, '[《宋史》卷三百三《列传》](u2)'),
                (11, '[（A）（B）](u3)'),
            ])

    def test_triple_backtick_inline_and_comment_in_code(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            src = (
                '```inline``` [《代码行》](u1)\n'
                '\n'
                '注释标记 `<!--` 不应吞掉后续行。\n'
                '\n'
                '[《后续链接》](u2)\n'
                '\n'
                '`<!--` [《夹在代码注释标记间》](u3) `-->`\n'
            )
            p = self._write(root, 'post.md', src)
            res = check_content_markdown(root, fix=True)
            self.assertEqual(res.fixed_links, 3)
            updated = p.read_text(encoding='utf-8')
            self.assertIn('```inline``` 《[代码行](u1)》', updated)
            self.assertIn('《[后续链接](u2)》', updated)
            self.assertIn('`<!--` 《[夹在代码注释标记间](u3)》 `-->`', updated)

    def test_heading_block_start_hanging_punct_warning(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            self._write(root, 'post.md', '## [《宋史》卷三百三《列传》](u1)\n\n### 标题中段[《宋史》卷三百三](u2)\n')
            res = check_content_markdown(root)
            self.assertEqual(res.errors, [])
            self.assertEqual([(w[1], w[2]) for w in res.warnings], [
                (1, '[《宋史》卷三百三《列传》](u1)'),
            ])

    def test_cli_error_cases_and_combined_diff_fix(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            # Non-existent --content fails instead of reporting 0 files clean
            missing = root / 'does-not-exist'
            r_missing = subprocess.run(
                [sys.executable, str(CHECK_PY), '--content', str(missing)],
                capture_output=True, text=True,
            )
            self.assertEqual(r_missing.returncode, 1)
            self.assertIn('not a directory', r_missing.stderr)

            # --fix without --content or --public fails
            r_nofix = subprocess.run(
                [sys.executable, str(CHECK_PY), '--fix'],
                capture_output=True, text=True,
            )
            self.assertEqual(r_nofix.returncode, 1)
            self.assertIn('requires --content', r_nofix.stderr)

            # --diff --fix prints diff, applies fix, and exits 0
            p = self._write(root, 'a.md', '[《书名》](u)\n')
            r_both = subprocess.run(
                [sys.executable, str(CHECK_PY), '--content', str(root), '--diff', '--fix'],
                capture_output=True, text=True,
            )
            self.assertEqual(r_both.returncode, 0, r_both.stderr)
            self.assertIn('--- a/a.md', r_both.stdout)
            self.assertIn('《[书名](u)》', r_both.stdout)
            self.assertEqual(p.read_text(encoding='utf-8'), '《[书名](u)》\n')

    def test_cli_check_diff_fix_idempotent(self):
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            p = self._write(
                root,
                'posts/demo.md',
                '---\ntitle: demo\n---\n\n[《岳阳楼记》](https://zh.wikipedia.org/wiki/岳陽樓記)是名篇。\n',
            )
            # 1. --content fails with exit 1
            r1 = subprocess.run(
                [sys.executable, str(CHECK_PY), '--content', str(root)],
                capture_output=True, text=True,
            )
            self.assertEqual(r1.returncode, 1, r1.stderr)
            self.assertIn('link-wrapped-punct', r1.stderr)

            # 2. --content --diff prints unified diff, does not modify, exits 1
            r2 = subprocess.run(
                [sys.executable, str(CHECK_PY), '--content', str(root), '--diff'],
                capture_output=True, text=True,
            )
            self.assertEqual(r2.returncode, 1)
            self.assertIn('--- a/posts/demo.md', r2.stdout)
            self.assertIn('+++ b/posts/demo.md', r2.stdout)
            self.assertIn('《[岳阳楼记](https://zh.wikipedia.org/wiki/岳陽樓記)》', r2.stdout)
            self.assertIn('[《岳阳楼记》]', p.read_text(encoding='utf-8'))

            # 3. --content --fix rewrites and exits 0
            r3 = subprocess.run(
                [sys.executable, str(CHECK_PY), '--content', str(root), '--fix'],
                capture_output=True, text=True,
            )
            self.assertEqual(r3.returncode, 0, r3.stderr)
            self.assertIn('fixed 1 link(s) in 1 file(s)', r3.stdout)
            self.assertEqual(
                p.read_text(encoding='utf-8'),
                '---\ntitle: demo\n---\n\n《[岳阳楼记](https://zh.wikipedia.org/wiki/岳陽樓記)》是名篇。\n',
            )

            # 4. Second --content run exits 0 (idempotent)
            r4 = subprocess.run(
                [sys.executable, str(CHECK_PY), '--content', str(root)],
                capture_output=True, text=True,
            )
            self.assertEqual(r4.returncode, 0, r4.stderr)
            self.assertIn('link-wrapped-punct: 1 file(s) clean', r4.stdout)


if __name__ == '__main__':
    unittest.main()
