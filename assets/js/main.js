// Copyright 2025 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// Entry point. Each feature lives in its own module under modules/ and
// exposes a single init; this file is only the wiring, so what the theme
// runs on a page can be read in one screen.
//
// Bundled by js.Build (esbuild, built into Hugo) via _partials/foot/script.html,
// which also fixes the syntax floor. No Node toolchain is involved: `hugo`
// alone builds the theme.

import { initTheme } from './modules/theme.js';
import { initOverlays } from './modules/overlay.js';
import { initScrollSpy } from './modules/scrollspy.js';
import { initPrintFootnotes } from './modules/print-footnotes.js';
import { initFootnotePopovers } from './modules/footnote-popover.js';
import { initPlacePopovers } from './modules/place-popover.js';
import { initRubyLoupe } from './modules/ruby-loupe.js';
import { initCodeCopy } from './modules/code-copy.js';
import { initHeadingCopy } from './modules/heading-copy.js';
import { initBilingualSelect } from './modules/bilingual-select.js';
import { initLightbox } from './modules/lightbox.js';
import { initTaskLists } from './modules/task-list.js';
import { initSidebar } from './modules/sidebar.js';
import { initTagCounts } from './modules/tag-counts.js';
import { initVerticalSheets } from './modules/vertical-sheets.js';
import { initTabs } from './modules/tabs.js';
import { initDetailsToggle } from './modules/details-toggle.js';
import { initShare } from './modules/share.js';
import { CONTENT_APPENDED_EVENT } from './modules/events.js';

initTheme();
initOverlays();
initScrollSpy();
// Must register before initPrintFootnotes() so beforeprint re-paginates vertical
// sheets first and print-footnotes then rewrites footnote/link anchors on the
// final print DOM instead of getting wiped by a subsequent relayout.
initVerticalSheets();
// initCodeCopy injects focusable .code-copy-btn controls before initTabs
// decides whether a code-only .tab-panel needs tabindex="0".
initCodeCopy();
initTabs();
initDetailsToggle();
initPrintFootnotes();
initFootnotePopovers();
initPlacePopovers();
initRubyLoupe();
initHeadingCopy();
initBilingualSelect();
initLightbox();
initTaskLists();
initSidebar();
initTagCounts();
/* global __CHAOS_SHARE__ */
if (__CHAOS_SHARE__) initShare();

document.addEventListener(CONTENT_APPENDED_EVENT, ({ detail }) => {
  const root = detail?.root;
  if (!root) return;
  initCodeCopy(root);
  initTabs(root);
  initTaskLists(root);
});
