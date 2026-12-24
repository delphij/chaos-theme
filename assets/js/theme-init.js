// Copyright 2024 The Chaos theme authors.
// Licensed under the Apache License, Version 2.0.
//
// Applies the reader's stored theme preference before first paint by syncing
// <meta name="color-scheme"> ("light dark", "light", or "dark") and promotes
// non-blocking webfont stylesheets (`link[data-async-css]`, emitted with
// `media="print"` by head/webfont-links.html) to `media="all"` on load (so
// head/webfont-links.html must precede this script in <head>). Loaded inline
// by xml-xsl-theme.html and head.html, which minify it; it lives here as a
// plain asset because it needs no template data.

(() => {
  let mode;
  try {
    mode = localStorage.getItem('theme-mode');
  } catch {
    // Storage unavailable (private mode, blocked cookies): fall back to the system.
  }
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = (mode === 'dark' || mode === 'light') ? mode : 'light dark';
  }
  for (const l of document.querySelectorAll('link[data-async-css]')) {
    if (l.sheet) l.media = 'all';
    else l.addEventListener('load', () => { l.media = 'all'; }, { once: true });
  }
})();
