// Copyright 2025 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// Renders the Mermaid diagrams on a page, re-renders them when the theme
// changes so the diagram's palette follows the page's, and swaps in the
// light-palette SVG while printing.
//
// Its own entry point rather than part of main.js: foot/mermaid.html loads it
// only on pages that actually contain a diagram, alongside the 2.5 MB Mermaid
// library it needs. Loading either unconditionally would put them on all of
// the site's pages to serve the few that have a figure.

import { THEME_CHANGE_EVENT } from './modules/events.js';
import { isDarkScheme } from './modules/color-scheme.js';

const diagrams = [...document.querySelectorAll('pre.mermaid')].map((el, i) => ({
  el,
  code: el.textContent.trim(),
  id: `mermaid-diagram-${i}`
}));
const rendered = {};

function show(isDark) {
  const key = isDark ? 'dark' : 'light';
  for (const d of diagrams) {
    if (!d[key]) continue;
    d.el.innerHTML = d[key];
    // Prevent wide horizontal flowcharts from shrinking below ~0.68x on narrow
    // mobile viewports (which drops 16px node labels to illegible ~6px); let
    // pre.mermaid scroll horizontally instead.
    const svg = d.el.querySelector('svg');
    const vb = svg?.getAttribute('viewBox')?.trim().split(/\s+/).map(Number);
    if (svg && vb && vb.length === 4 && vb[2] > 500) {
      svg.style.minWidth = `${Math.round(vb[2] * 0.68)}px`;
    }
  }
}

function render(isDark) {
  const key = isDark ? 'dark' : 'light';
  return (rendered[key] ||= (async () => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: isDark ? 'dark' : 'neutral',
      themeVariables: {
        fontFamily: 'inherit',
        edgeLabelBackground: isDark ? '#222222' : '#FFFFFF',
        primaryTextColor: isDark ? '#E6EDF3' : '#222222',
        textColor: isDark ? '#E6EDF3' : '#222222'
      }
    });

    for (const d of diagrams) {
      try {
        const { svg } = await mermaid.render(`${d.id}-${key}`, d.code);
        d[key] = svg;
      } catch (err) {
        console.error('Mermaid render error:', err);
      }
    }
  })());
}

async function renderMermaid() {
  if (typeof mermaid === 'undefined' || diagrams.length === 0) return;
  if (document.fonts) await document.fonts.ready;
  const isDark = isDarkScheme();
  await render(isDark);
  show(isDark);
  // Pre-render the light SVG in dark mode so beforeprint can swap it in
  // synchronously before the browser snapshots the page.
  if (isDark) await render(false);
}

// No DOMContentLoaded wrapper: this script and the Mermaid library are both
// deferred, and deferred scripts run in document order after parsing, so the
// library is loaded and the diagrams are in the DOM by the time this runs.
renderMermaid();
document.addEventListener(THEME_CHANGE_EVENT, renderMermaid);
window.addEventListener('beforeprint', () => show(false));
window.addEventListener('afterprint', () => show(isDarkScheme()));
