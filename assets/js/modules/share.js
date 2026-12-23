// Copyright 2026 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// The share bar's copy and native buttons, and the popover that offers to
// share a text selection (both from _partials/post-share.html). The network
// links are plain links: the bar's need nothing here, and the popover's only
// have the quote filled in.

import { copyWithFeedback } from './clipboard.js';

// Stands for the quote in the popover's hrefs (see post-share.html).
const QUOTE_TOKEN = 'SHARE_QUOTE';
// Long enough for a sentence or two, short enough to leave X's 280
// characters room for the link.
const MAX_QUOTE = 180;
// Gap between the selection and the popover, in CSS pixels.
const GAP = 8;
// How long after a press on the popover a collapsing selection is taken to
// be that press's doing (a tap can clear the selection before its click).
const PRESS_GRACE = 800;

const setLabel = (el, label) => {
  el.title = label;
  el.setAttribute('aria-label', label);
};

// The system share sheet is progressive enhancement: its item ships hidden
// and is revealed only where the browser can open one.
function revealNative(root) {
  if (typeof navigator.share !== 'function') return;
  root.querySelector('[data-share="native"]')?.closest('li')?.removeAttribute('hidden');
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
  // Read once: while feedback shows, the button's own label says "Copied!".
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

function initSelectionShare(template, body) {
  const pop = template.content.firstElementChild.cloneNode(true);
  pop.hidden = true;
  document.body.append(pop);
  revealNative(pop);

  const format = pop.dataset.quoteFormat || '%s';
  const links = [...pop.querySelectorAll('a[data-share]')].map(a => [a, a.getAttribute('href')]);
  const coarse = window.matchMedia('(pointer: coarse)');
  const navHeight = () =>
    parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-height')) || 0;

  let quote = '';
  let range = null;
  let pointerDown = false;
  let pressedAt = -Infinity;
  let timer = 0;
  let frame = 0;
  let closer = 0;

  wireButtons(pop, () => quote);

  const hide = () => {
    clearTimeout(closer);
    pop.hidden = true;
    range = null;
  };

  // Close once the selection the popover was for is gone, after `delay`.
  const closeIfCollapsed = delay => {
    clearTimeout(closer);
    closer = setTimeout(() => {
      if (document.getSelection()?.isCollapsed) hide();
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
    // there instead (main.css), and needs no placing.
    if (coarse.matches) {
      pop.style.translate = '';
      return;
    }
    const { offsetWidth: w, offsetHeight: h } = pop;
    // Above the selection, unless that would run under the sticky header.
    let top = rect.top - h - GAP;
    if (top < navHeight() + GAP) top = rect.bottom + GAP;
    const left = Math.min(
      Math.max(rect.left + rect.width / 2 - w / 2, GAP),
      document.documentElement.clientWidth - w - GAP,
    );
    pop.style.translate = `${Math.round(left)}px ${Math.round(top)}px`;
  };

  const update = () => {
    const sel = document.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return hide();
    const r = sel.getRangeAt(0);
    if (!body.contains(r.commonAncestorContainer)) return hide();
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    if ([...text].length < 2) return hide();

    quote = format.replace('%s', truncate(text));
    const encoded = encodeURIComponent(quote);
    for (const [a, href] of links) a.href = href.replace(QUOTE_TOKEN, encoded);

    range = r;
    pop.hidden = false;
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
    // A tap on the popover may clear the selection before its click lands:
    // keep the popover (and the quote it holds) until that press is done.
    if (pop.hidden || performance.now() - pressedAt > PRESS_GRACE) {
      hide();
    } else {
      closeIfCollapsed(PRESS_GRACE);
    }
  });
  // After acting on a selection that is already gone, leave the copy
  // feedback a moment before closing.
  pop.addEventListener('click', e => {
    const copy = e.target.closest('[data-share="copy"]');
    closeIfCollapsed(copy ? 1500 : 300);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !pop.hidden) hide();
  });

  const follow = () => {
    if (range && !frame) frame = requestAnimationFrame(place);
  };
  window.addEventListener('scroll', follow, { passive: true });
  window.addEventListener('resize', follow, { passive: true });

  // A mouse press would collapse the selection before the click lands.
  pop.addEventListener('mousedown', e => e.preventDefault());
}

export function initShare() {
  const bar = document.querySelector('.post-share');
  if (!bar) return;
  revealNative(bar);
  wireButtons(bar, () => '');

  const template = document.getElementById('selection-share-template');
  const body = document.querySelector('article.post .post-body');
  if (template && body) initSelectionShare(template, body);
}
