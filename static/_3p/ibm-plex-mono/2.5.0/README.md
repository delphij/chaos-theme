# IBM Plex Mono (Official Latin1 split)

- **Project**: [IBM Plex](https://github.com/IBM/plex) (`@ibm/plex-mono`)
- **Version**: 2.5.0 (font internal version `2.005`)
- **License**: SIL Open Font License 1.1 (see `LICENSE`). IBM Corp. reserves
  `"Plex"` as a Reserved Font Name; these `.woff2` files are redistributed
  **verbatim** from the official `@ibm/plex-mono` release (unmodified Original
  Version), so keeping the `"IBM Plex Mono"` family name complies with OFL 1.1.
- **Purpose**: Humanist slab-accented monospace layer for `--font-mono` when
  `bodyFont = "serif"` is enabled — pairing gently with `STIX Two Text` and
  `Source Han Serif SC` while staying crisp for shell, config, and source code.

## Why the official Latin1 split

The official `@ibm/plex-mono` release ships pre-split `Latin1` WOFF2 subsets
(~17 KB Regular, ~17 KB SemiBold, ~19 KB Italic) covering ASCII, Latin-1, and
typographic punctuation, leaving CJK comments inside code blocks to fall straight
through to the CJK body/system font.

## How to Update

```bash
VERSION=2.5.0
DEST="themes/chaos/static/_3p/ibm-plex-mono/${VERSION}"
BASE="https://cdn.jsdelivr.net/npm/@ibm/plex-mono@${VERSION}"

mkdir -p "${DEST}"
curl -fsSL -o "${DEST}/LICENSE" "${BASE}/LICENSE.txt"
for style in Regular SemiBold Italic; do
  curl -fsSL -o "${DEST}/IBMPlexMono-${style}-Latin1.woff2" \
    "${BASE}/fonts/split/woff2/IBMPlexMono-${style}-Latin1.woff2"
done
```

Keep `unicode-range` in the `@font-face` rules in `assets/css/tokens.css` in
sync with `css/ibm-plex-mono-default.css` from `@ibm/plex-mono`.

## Caching

The versioned path makes these files safe to serve with
`Cache-Control: public, max-age=31536000, immutable`. Do not gzip/brotli woff2
on the wire; it is already Brotli-compressed internally.
