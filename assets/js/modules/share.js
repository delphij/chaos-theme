// Copyright 2026 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// The share bar's copy and native buttons, and the toolbar that offers to
// share a text selection (both from _partials/post-share.html). The network
// links are plain links: the bar's need nothing here, and the toolbar's only
// have the quote filled in. Bundled into main.js behind the __CHAOS_SHARE__
// compile-time define (foot/script.html) so sites with sharing disabled ship
// 0 B of this module.

import { copyWithFeedback } from './clipboard.js';

// Stands for the quote in the toolbar's hrefs (see post-share.html).
const QUOTE_TOKEN = '__CHAOS_SHARE_QUOTE__';
// Long enough for a sentence or two, short enough to leave X's 280
// characters room for the link.
const MAX_QUOTE = 180;
// Gap between the selection and the popover, in CSS pixels.
const GAP = 8;
// How long after a press on the popover a collapsing selection is taken to
// be that press's doing (a tap can clear the selection before its click).
const PRESS_GRACE = 800;
// Touch-primary devices collapse per-network links to native share (+ copy)
// when navigator.share is available.
const touchOnly = window.matchMedia('(hover: none) and (pointer: coarse)');

const setLabel = (el, label) => {
  el.title = label;
  if (el.classList.contains('copied') || el.classList.contains('failed')) {
    el.dataset.status = label;
  } else {
    delete el.dataset.status;
  }
};

// The system share sheet is progressive enhancement: its item ships hidden.
// When per-network links are present, touch-primary screens with
// navigator.share swap those links for "native" (keeping "copy" if enabled);
// on desktop, "native" stays available unless `data-native-touch-only` is set
// (`[params.share] desktopNative = false`). Without per-network links,
// "native" appears wherever navigator.share is available.
function initTargets(root, onSync) {
  const hasNative = typeof navigator.share === 'function';
  const nativeItem = root.querySelector('[data-share="native"]')?.closest('li');
  if (!hasNative || !nativeItem) return;

  const networkItems = [...root.querySelectorAll('a[data-share]')]
    .map(a => a.closest('li'))
    .filter(Boolean);
  if (!networkItems.length) {
    nativeItem.hidden = false;
    return;
  }

  const touchOnlyNative = root.hasAttribute('data-native-touch-only');
  const sync = () => {
    const useNative = touchOnly.matches;
    nativeItem.hidden = touchOnlyNative && !useNative;
    for (const li of networkItems) li.hidden = useNative;
    onSync?.();
  };
  sync();
  touchOnly.addEventListener('change', sync);
}

async function nativeShare(data) {
  try {
    await navigator.share(data);
  } catch {
    // Dismissing the sheet rejects with AbortError: nothing to report.
  }
}

// Wires the copy and native buttons of one share list. getText returns what
// "copy" copies and what "native" sends as text (none for the bar).
function wireButtons(root, getText) {
  // Idle title restored by copyWithFeedback after the 2 s feedback clears.
  const copyLabel = root.querySelector('[data-share="copy"]')?.getAttribute('aria-label');
  root.addEventListener('click', e => {
    const btn = e.target.closest('button[data-share]');
    if (!btn) return;
    const { share, url, title } = btn.dataset;
    const text = getText();
    if (share === 'copy') {
      copyWithFeedback(text ? `${text}\n${url}` : url, btn, copyLabel, setLabel);
    } else if (share === 'native') {
      nativeShare(text ? { title, text, url } : { title, url });
    }
  });
}

const truncate = text => {
  const chars = [...text];
  return chars.length > MAX_QUOTE ? `${chars.slice(0, MAX_QUOTE - 1).join('')}…` : text;
};

const normalizeSelection = str => str.replace(/\s+/g, ' ').trim();

// Roving-tabindex fallback for browsers without native focusgroup support.
function initToolbarFallback(toolbar) {
  if ('focusGroup' in HTMLElement.prototype) return undefined;
  const getItems = () =>
    [...toolbar.querySelectorAll('a[data-share], button[data-share]')].filter(el => !el.closest('li[hidden]'));

  const syncTabs = active => {
    const items = getItems();
    const target = items.includes(active) ? active : items[0];
    for (const el of items) el.tabIndex = el === target ? 0 : -1;
  };

  syncTabs(null);
  toolbar.addEventListener('focusin', ({ target }) => {
    if (target instanceof Element) syncTabs(target);
  });
  toolbar.addEventListener('keydown', e => {
    const items = getItems();
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement);
    if (idx === -1) return;
    const rtl = getComputedStyle(toolbar).direction === 'rtl';
    let next = -1;
    if (e.key === 'ArrowRight') next = (idx + (rtl ? -1 : 1) + items.length) % items.length;
    else if (e.key === 'ArrowLeft') next = (idx + (rtl ? 1 : -1) + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    else return;
    e.preventDefault();
    items[next].focus();
  });
  return syncTabs;
}

function setupToolbar(root) {
  let syncTabs;
  initTargets(root, () => syncTabs?.(document.activeElement));
  if (!root.querySelector('li:not([hidden])')) return false;
  syncTabs = initToolbarFallback(root);
  return true;
}

function initSelectionShare(template, body) {
  const pop = template.content.firstElementChild.cloneNode(true);
  pop.hidden = true;
  document.body.append(pop);
  if (!setupToolbar(pop)) {
    pop.remove();
    return;
  }

  const format = pop.dataset.quoteFormat || '%s';
  const links = [...pop.querySelectorAll('a[data-share]')].map(a => [a, a.getAttribute('href')]);
  const coarse = window.matchMedia('(pointer: coarse)');
  const nav = document.querySelector('.site-nav');
  const topSafe = () => {
    if (!nav) return GAP;
    const navRect = nav.getBoundingClientRect();
    return navRect.height > 0 && navRect.bottom > 0 ? Math.max(GAP, navRect.bottom + GAP) : GAP;
  };

  let quote = '';
  let range = null;
  let pointerDown = false;
  let pressedAt = -Infinity;
  let timer = 0;
  let frame = 0;
  let closer = 0;
  let tracking = false;

  wireButtons(pop, () => quote);

  const follow = () => {
    if (range && !frame) frame = requestAnimationFrame(place);
  };

  const setTracking = on => {
    if (on === tracking) return;
    tracking = on;
    if (on) {
      window.addEventListener('scroll', follow, { passive: true });
      window.addEventListener('resize', follow, { passive: true });
    } else {
      window.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
    }
  };

  const hide = () => {
    clearTimeout(timer);
    clearTimeout(closer);
    cancelAnimationFrame(frame);
    frame = 0;
    setTracking(false);
    pop.hidden = true;
    pop.style.visibility = '';
    range = null;
  };

  // Close once the selection the popover was for is gone, after `delay`.
  const closeIfCollapsed = delay => {
    clearTimeout(closer);
    closer = setTimeout(() => {
      if (document.getSelection()?.isCollapsed && !pop.contains(document.activeElement)) hide();
    }, delay);
  };

  const place = () => {
    frame = 0;
    if (!range) return;
    const rect = range.getBoundingClientRect();
    if (!rect.width && !rect.height) return hide();
    // On touch screens the system's selection menu and handles sit around
    // the selection, above or below it as the system decides, and the page
    // cannot tell which: the popover docks to the bottom of the screen
    // there instead (components/article.css), and needs no placing.
    if (coarse.matches) {
      pop.style.translate = '';
      pop.style.visibility = '';
      return;
    }
    const vh = window.innerHeight;
    const minTop = topSafe();
    // Hide temporarily when the selection scrolls out of the readable viewport;
    // keep `range` so scrolling back restores the toolbar.
    if (!pop.contains(document.activeElement) && (rect.bottom <= minTop - GAP || rect.top >= vh)) {
      pop.style.visibility = 'hidden';
      return;
    }
    pop.style.visibility = '';
    const { offsetWidth: w, offsetHeight: h } = pop;
    // Above the selection unless obscured by the sticky header; then below if
    // it fits, otherwise clamp inside the visible viewport.
    let top = rect.top - h - GAP;
    if (top < minTop) {
      const below = rect.bottom + GAP;
      top = below + h <= vh - GAP ? below : minTop;
    }
    const left = Math.min(
      Math.max(rect.left + rect.width / 2 - w / 2, GAP),
      Math.max(GAP, document.documentElement.clientWidth - w - GAP),
    );
    pop.style.translate = `${Math.round(left)}px ${Math.round(top)}px`;
  };

  const update = () => {
    if (document.activeElement?.matches?.('input, textarea, [contenteditable]')) return hide();
    const sel = document.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return hide();
    let r = sel.getRangeAt(0);
    const startEl = r.startContainer.nodeType === Node.ELEMENT_NODE
      ? r.startContainer
      : r.startContainer.parentElement;
    if (startEl?.closest?.('.code-vars-panel')) return hide();
    const text = normalizeSelection(sel.toString());
    if ([...text].length < 2) return hide();
    if (!body.contains(r.commonAncestorContainer)) {
      // Triple-clicking the final paragraph can end at offset 0 of the next
      // sibling outside .post-body; accept it when clipping to body matches.
      if (!body.contains(r.startContainer)) return hide();
      const clipped = document.createRange();
      clipped.selectNodeContents(body);
      clipped.setStart(r.startContainer, r.startOffset);
      if (normalizeSelection(clipped.toString()) !== text) return hide();
      r = clipped;
    }

    // Use replacer functions so '$' sequences (e.g. $&, $$) stay literal.
    quote = format.replace('%s', () => truncate(text));
    const encoded = encodeURIComponent(quote);
    for (const [a, href] of links) a.href = href.replace(QUOTE_TOKEN, () => encoded);

    range = r;
    pop.hidden = false;
    setTracking(true);
    place();
  };

  const schedule = delay => {
    clearTimeout(timer);
    timer = setTimeout(update, delay);
  };

  // Show once a selection settles: at the end of a mouse drag, after a
  // keyboard selection, or after a touch selection stops changing. Only a
  // mouse is waited for: a long press that starts a touch selection may end
  // in pointercancel rather than pointerup, and the handles that adjust it
  // are browser UI that sends the page no pointer events at all.
  document.addEventListener('pointerdown', e => {
    if (pop.contains(e.target)) {
      pressedAt = performance.now();
      return;
    }
    // A press elsewhere is not one on the popover, however soon after.
    pressedAt = -Infinity;
    if (e.pointerType === 'mouse') pointerDown = true;
  });
  const release = () => {
    if (!pointerDown) return;
    pointerDown = false;
    schedule(10);
  };
  document.addEventListener('pointerup', release);
  document.addEventListener('pointercancel', release);
  document.addEventListener('selectionchange', () => {
    if (!document.getSelection()?.isCollapsed) {
      if (!pointerDown) schedule(300);
      return;
    }
    clearTimeout(timer);
    // Keep the toolbar open while keyboard focus is inside it.
    if (pop.contains(document.activeElement)) return;
    // A tap on the popover may clear the selection before its click lands:
    // keep the popover (and the quote it holds) until that press is done.
    if (pop.hidden || performance.now() - pressedAt > PRESS_GRACE) {
      hide();
    } else {
      closeIfCollapsed(PRESS_GRACE);
    }
  });
  pop.addEventListener('focusout', e => {
    if (!pop.contains(e.relatedTarget)) closeIfCollapsed(50);
  });
  // After acting on a selection that is already gone, leave the copy
  // feedback a moment before closing.
  pop.addEventListener('click', e => {
    const copy = e.target.closest('[data-share="copy"]');
    closeIfCollapsed(copy ? 2000 : 300);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !pop.hidden) {
      const hadFocus = pop.contains(document.activeElement);
      hide();
      if (hadFocus) {
        body.tabIndex = -1;
        body.focus({ preventScroll: true });
        body.addEventListener('blur', () => body.removeAttribute('tabindex'), { once: true });
      }
    }
  });
  window.addEventListener('beforeprint', hide);

  // A mouse press would collapse the selection before the click lands.
  pop.addEventListener('mousedown', e => e.preventDefault());
}

export function initShare() {
  const bar = document.querySelector('.post-share');
  if (bar && setupToolbar(bar)) wireButtons(bar, () => '');

  const template = document.getElementById('selection-share-template');
  const body = document.querySelector('article.post .post-body');
  if (template && body) initSelectionShare(template, body);
}
