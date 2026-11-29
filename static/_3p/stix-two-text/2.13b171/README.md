# STIX Two Text (Latin subset)

- **Project**: [STIX Two Fonts](https://github.com/stipub/stixfonts) (also mirrored at [Google Fonts](https://fonts.google.com/specimen/STIX+Two+Text))
- **Version**: 2.13b171
- **License**: SIL Open Font License 1.1 (see `LICENSE`). The upstream copyright
  line reserves only `"TM Math"` as a Reserved Font Name, so the subset keeps
  the original `"STIX Two Text"` family name; glyph outlines are upstream's and
  are not modified.
- **Purpose**: Latin/numeral layer for serif typography (`bodyFont = "serif"`,
  `--font-serif`) — paired with `Source Han Serif SC` for CJK text and KaTeX
  for mathematical formulas.

## Why a subset

`unicode-range` restricts these two variable fonts (Roman and Italic, `wght`
400–700) to Latin-1, Latin Extended-A (covering Pinyin and Japanese romanization
macrons), Pinyin caron/diaeresis vowels, and common typographic/math punctuation,
keeping CJK ideographs and full-width CJK punctuation off this face so they fall
straight through to the CJK serif font with working `halt`/`chws` trimming.
Each WOFF2 file is ~37–41 KB and carries the full 400–700 weight axis, avoiding
synthetic bolding and synthetic italics.

## How to Update

Requires `fonttools[woff]` (`pip install 'fonttools[woff]'` or Homebrew `fonttools`):

```bash
VERSION=2.13b171
RANGES="U+0000-00FF,U+0100-017F,U+01CE,U+01D0,U+01D2,U+01D4,U+01D6,U+01D8,U+01DA,U+01DC,U+2010-2015,U+2018-2022,U+2026,U+2030,U+2032-2033,U+20AC,U+2122,U+2190-2193,U+2212,U+2248,U+2260,U+2264-2265"
FEATURES="kern,liga,clig,calt,ccmp,locl,tnum,lnum,onum,pnum,sups,subs,frac"
DEST="themes/chaos/static/_3p/stix-two-text/${VERSION}"

mkdir -p "${DEST}"
curl -fsSL -o /tmp/STIXTwoText.ttf \
  "https://raw.githubusercontent.com/google/fonts/main/ofl/stixtwotext/STIXTwoText%5Bwght%5D.ttf"
curl -fsSL -o /tmp/STIXTwoText-Italic.ttf \
  "https://raw.githubusercontent.com/google/fonts/main/ofl/stixtwotext/STIXTwoText-Italic%5Bwght%5D.ttf"
curl -fsSL -o "${DEST}/LICENSE" \
  "https://raw.githubusercontent.com/google/fonts/main/ofl/stixtwotext/OFL.txt"

pyftsubset /tmp/STIXTwoText.ttf \
  --unicodes="${RANGES}" \
  --flavor=woff2 \
  --layout-features="${FEATURES}" \
  --output-file="${DEST}/stix-two-text-latin.woff2"

pyftsubset /tmp/STIXTwoText-Italic.ttf \
  --unicodes="${RANGES}" \
  --flavor=woff2 \
  --layout-features="${FEATURES}" \
  --output-file="${DEST}/stix-two-text-italic-latin.woff2"
```

Keep `unicode-range` in the `@font-face` rules in `assets/css/tokens.css` in
sync with `RANGES` above.

## Caching

The versioned path makes these files safe to serve with
`Cache-Control: public, max-age=31536000, immutable`. If the subset changes
while upstream stays at `2.13b171` — widening `unicode-range`, changing
retained OpenType features, or altering axis ranges — copy the directory to a
new name (`2.13b171-2`, `2.13b171-3`, ...) and update the URLs in
`assets/css/tokens.css` and `layouts/_partials/head/webfont-links.html`. Never re-subset
in place.

Do not gzip/brotli woff2 on the wire; it is already Brotli-compressed internally.

The `@font-face` rules deliberately omit a `local()` source: a locally installed
copy (such as macOS Supplemental `STIXTwoText.ttf`) varies by OS release and
browser anti-fingerprinting policies, and would clash with `<link rel="preload">`
(which downloads the WOFF2 regardless of `local()` matches).
