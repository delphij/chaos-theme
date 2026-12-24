// Copyright 2025 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// Renders the Mermaid diagrams on a page using Mermaid v13's Canvas-measured
// SVG pipeline, re-renders them when the theme changes so the diagram's
// palette matches the site's Wairo colours, and swaps in a neutral pure-white
// paper palette while printing.
//
// Its own entry point rather than part of main.js: foot/mermaid.html loads it
// only on pages that actually contain a diagram, alongside the vendored
// Mermaid library it needs. Loading either unconditionally would put them on
// all of the site's pages to serve the few that have a figure.

import { CONTENT_APPENDED_EVENT, THEME_CHANGE_EVENT } from './modules/events.js';
import { isDarkScheme } from './modules/color-scheme.js';

const seen = new WeakSet();
const diagrams = [];
let nextId = 0;

function collectDiagrams(root = document) {
  let added = 0;
  for (const el of root.querySelectorAll('pre.mermaid')) {
    if (seen.has(el)) continue;
    seen.add(el);
    diagrams.push({
      el,
      code: el.textContent.trim(),
      id: `mermaid-diagram-${nextId++}`,
      pending: {},
      shown: ''
    });
    added++;
  }
  return added;
}

// Keep static hex colors matching assets/css/tokens.css so diagrams remain
// compatible with Baseline Widely Available browsers (without CSS Color 5
// relative color syntax) and print cleanly to PDF/paper.
const PALETTES = {
  light: {
    darkMode: false,
    background: '#FBFAF5',
    primaryColor: '#F5F2EB',
    primaryTextColor: '#2B2B2B',
    primaryBorderColor: '#989896',
    secondaryColor: '#EEEAE0',
    secondaryTextColor: '#2B2B2B',
    secondaryBorderColor: '#989896',
    tertiaryColor: '#EDE4CD',
    tertiaryTextColor: '#2B2B2B',
    tertiaryBorderColor: '#989896',
    lineColor: '#595857',
    textColor: '#2B2B2B',
    edgeLabelBackground: '#FBFAF5',
    mainBkg: '#F5F2EB',
    nodeBorder: '#989896',
    clusterBkg: '#F9F7F1',
    clusterBorder: '#989896',
    noteBkgColor: '#EEEAE0',
    noteTextColor: '#2B2B2B',
    noteBorderColor: '#989896',
    sequenceNumberColor: '#FBFAF5'
  },
  dark: {
    darkMode: true,
    background: '#151514',
    primaryColor: '#1F1E1C',
    primaryTextColor: '#CFCFCE',
    primaryBorderColor: '#595857',
    secondaryColor: '#292825',
    secondaryTextColor: '#CFCFCE',
    secondaryBorderColor: '#595857',
    tertiaryColor: '#252320',
    tertiaryTextColor: '#CFCFCE',
    tertiaryBorderColor: '#595857',
    lineColor: '#989896',
    textColor: '#CFCFCE',
    edgeLabelBackground: '#151514',
    mainBkg: '#1F1E1C',
    nodeBorder: '#595857',
    clusterBkg: '#1A1917',
    clusterBorder: '#595857',
    noteBkgColor: '#292825',
    noteTextColor: '#CFCFCE',
    noteBorderColor: '#595857',
    sequenceNumberColor: '#151514'
  },
  print: {
    darkMode: false,
    background: '#FFFFFF',
    primaryColor: '#FAFAFA',
    primaryTextColor: '#000000',
    primaryBorderColor: '#888888',
    secondaryColor: '#F5F5F5',
    secondaryTextColor: '#000000',
    secondaryBorderColor: '#888888',
    tertiaryColor: '#F7F7F7',
    tertiaryTextColor: '#000000',
    tertiaryBorderColor: '#888888',
    lineColor: '#444444',
    textColor: '#000000',
    edgeLabelBackground: '#FFFFFF',
    mainBkg: '#FAFAFA',
    nodeBorder: '#888888',
    clusterBkg: '#FFFFFF',
    clusterBorder: '#AAAAAA',
    noteBkgColor: '#F7F7F7',
    noteTextColor: '#000000',
    noteBorderColor: '#888888',
    sequenceNumberColor: '#FFFFFF'
  }
};

// Initialize once at module load so startOnLoad: false is fixed before
// DOMContentLoaded and per-render configs work with Mermaid v13.
if (typeof mermaid !== 'undefined') {
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict'
  });
}

function show(mode) {
  for (const d of diagrams) {
    if (!d[mode] || d.shown === mode) continue;
    d.el.innerHTML = d[mode];
    // Prevent wide horizontal flowcharts from shrinking below ~0.68x on narrow
    // mobile viewports (which drops 16px node labels to illegible ~6px); let
    // pre.mermaid scroll horizontally instead.
    const svg = d.el.querySelector('svg');
    const vb = svg?.getAttribute('viewBox')?.trim().split(/\s+/).map(Number);
    if (svg && vb && vb.length === 4 && vb[2] > 500) {
      svg.style.minWidth = `${Math.round(vb[2] * 0.68)}px`;
    }
    d.shown = mode;
  }
}

async function render(mode) {
  const todo = diagrams.filter(d => !d[mode]);
  if (!todo.length) return;
  const isDark = mode === 'dark';
  // Mermaid v13 passes themeVariables.fontFamily straight into Canvas 2D
  // `ctx.font` ("400 16px <family>"); CSS keywords like 'inherit' are
  // rejected by Canvas and fall back to 10px sans-serif, severely
  // under-sizing boxes. Resolve the actual computed body typography instead.
  const { fontFamily, fontSize } = getComputedStyle(document.body);
  const config = {
    theme: 'base',
    darkMode: isDark,
    output: { cssVariables: false },
    flowchart: { wrappingWidth: 240, minNodeWidth: 0, padding: 12, rankSpacing: 35 },
    state: { wrappingWidth: 240 },
    themeVariables: {
      ...PALETTES[mode],
      fontFamily,
      fontSize
    }
  };

  for (const d of todo) {
    await (d.pending[mode] ||= (async () => {
      try {
        const { svg } = await mermaid.render(`${d.id}-${mode}`, d.code, { config });
        d[mode] = svg;
      } catch (err) {
        console.error('Mermaid render error:', err);
      } finally {
        delete d.pending[mode];
      }
    })());
  }
}

let printing = false;
let printIdleScheduled = false;

function schedulePrintRender() {
  if (printIdleScheduled || diagrams.every(d => d.print)) return;
  printIdleScheduled = true;
  const run = () => {
    printIdleScheduled = false;
    if (!printing && !diagrams.every(d => d.print)) {
      render('print');
    }
  };
  if (window.requestIdleCallback) {
    window.requestIdleCallback(run, { timeout: 2000 });
  } else {
    setTimeout(run, 200);
  }
}

async function renderMermaid() {
  if (typeof mermaid === 'undefined' || diagrams.length === 0 || printing) return;
  await document.fonts.ready;
  const mode = isDarkScheme() ? 'dark' : 'light';
  await render(mode);
  if (printing) return;
  const latest = isDarkScheme() ? 'dark' : 'light';
  if (latest !== mode) {
    renderMermaid();
    return;
  }
  show(mode);
  // Defer neutral-paper print SVG generation until idle so screen loads do
  // not pay double Mermaid rendering cost; beforeprint also triggers render('print').
  schedulePrintRender();
}

// No DOMContentLoaded wrapper: this script and the Mermaid library are both
// deferred, and deferred scripts run in document order after parsing, so the
// library is loaded and the diagrams are in the DOM by the time this runs.
collectDiagrams(document);
renderMermaid();
document.addEventListener(THEME_CHANGE_EVENT, renderMermaid);
document.addEventListener(CONTENT_APPENDED_EVENT, ({ detail }) => {
  if (detail?.root && collectDiagrams(detail.root) > 0) {
    renderMermaid();
  }
});
window.addEventListener('beforeprint', () => {
  printing = true;
  if (diagrams.every(d => d.print)) {
    show('print');
  } else {
    render('print').then(() => { if (printing) show('print'); });
  }
});
window.addEventListener('afterprint', () => {
  printing = false;
  const mode = isDarkScheme() ? 'dark' : 'light';
  if (diagrams.every(d => d[mode])) {
    show(mode);
  } else {
    renderMermaid();
  }
});
