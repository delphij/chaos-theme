// Copyright 2025 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// In-place footnote cards on the native Popover API (`popover="auto"`).
// Hovering a marker previews its note and a click pins it until the next
// click or light dismiss; hovering a back-link in the notes previews the
// sentence that cites it. Back-links read `↑`, or `↑ N.1 N.2` for a note
// cited more than once.

import { anchorPopover, isVertical, placePopover } from './anchored-popover.js';

const REF = 'a.footnote-ref[href^="#"]';
const BACKREF = 'a.footnote-backref[href^="#"]';
const CONTEXT_BEFORE = 42;
const CONTEXT_AFTER = 36;
// Two-em six-dot ellipsis for Chinese/Japanese (GB/T 15834-2011 / CLREQ / JLREQ).
const ELLIPSIS = /^(zh|ja)\b/i.test(document.documentElement.lang) ? '\u2026\u2026' : '\u2026';

const isPlainClick = (e) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

const byFragment = (href) => {
  try {
    return document.getElementById(decodeURIComponent(href.slice(1)));
  } catch {
    return document.getElementById(href.slice(1));
  }
};

// The marker a back-link returns to; Goldmark puts the `fnref` id on its <sup>.
const citationOf = (href) => {
  const target = byFragment(href);
  if (!target?.id.startsWith('fnref')) return null;
  return target.closest('a.footnote-ref') || target.querySelector('a.footnote-ref');
};

// Drop an inline node together with the space Goldmark puts before it.
const removeWithSpace = (el) => {
  const space = el.previousSibling;
  if (space?.nodeType === Node.TEXT_NODE && !space.data.trim()) space.remove();
  el.remove();
};

function numberBackrefs(footnotes, label) {
  footnotes.querySelectorAll('ol > li').forEach((li, i) => {
    const links = [...li.querySelectorAll(BACKREF)];
    if (links.length === 1) {
      links[0].textContent = '\u2191';
      links[0].setAttribute('aria-label', label);
    } else if (links.length > 1) {
      const n = li.id.match(/^fn:(\d+)$/)?.[1] || String(i + 1);
      const arrow = document.createElement('span');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '\u2191';
      const group = document.createElement('span');
      group.className = 'footnote-backrefs';
      links[0].before(group);
      group.append(arrow);
      links.forEach((a, j) => {
        const space = a.previousSibling;
        if (j && space?.nodeType === Node.TEXT_NODE && !space.data.trim()) space.remove();
        a.textContent = `${n}.${j + 1}`;
        a.classList.add('is-numbered');
        a.setAttribute('aria-label', `${label} ${a.textContent}`);
        group.append(a);
      });
    }
  });
}

// A short excerpt either side of a marker within its block; ruby glosses,
// side notes and other markers are left out.
function citationContext(sup) {
  const block = sup.closest('p, li, dd, dt, td, th, figcaption, blockquote') || sup.parentElement;
  let before = '';
  let after = '';
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement.closest('rt, rp, .jiazhu-rp, .pangpi-text, sup')) continue;
    if (sup.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING) before += node.data;
    else after += node.data;
  }
  const tidy = (s) => s.replace(/\u2060/g, '').replace(/\s+/g, ' ');
  before = tidy(before).trimStart();
  after = tidy(after).trimEnd();
  if (before.length > CONTEXT_BEFORE) {
    const cut = before.length - CONTEXT_BEFORE;
    let slice = before.slice(cut);
    if (/[A-Za-z0-9]/.test(before[cut - 1]) && /[A-Za-z0-9]/.test(slice[0])) {
      slice = slice.replace(/^[A-Za-z0-9_-]{1,16}\s*/, '');
    }
    before = `${ELLIPSIS}${slice}`;
  }
  if (after.length > CONTEXT_AFTER) {
    let slice = after.slice(0, CONTEXT_AFTER);
    if (/[A-Za-z0-9]/.test(slice.at(-1)) && /[A-Za-z0-9]/.test(after[CONTEXT_AFTER])) {
      slice = slice.replace(/\s*[A-Za-z0-9_-]{1,16}$/, '');
    }
    after = `${slice}${ELLIPSIS}`;
  }
  return [before, after];
}

export function initFootnotePopovers() {
  const article = document.querySelector('article.post');
  const footnotes = article?.querySelector('.footnotes');
  if (!footnotes || !article.querySelector(REF)) return;

  const jumpLabel = document.body.dataset.footnoteJumpLabel || 'Jump to footnote';
  const backLabel = document.body.dataset.footnoteBackLabel || 'Back to citation';
  numberBackrefs(footnotes, backLabel);

  const popover = document.createElement('div');
  popover.className = 'footnote-popover';
  popover.setAttribute('popover', 'auto');
  popover.setAttribute('role', 'note');
  popover.tabIndex = -1;
  document.body.appendChild(popover);

  let trigger = null; // the marker or back-link the open card belongs to
  let pinned = false;
  let pressed = null; // { el, pinned } when a press lands on the open trigger
  let focusInsideOnClose = false;

  const noteOf = (ref) => {
    const li = byFragment(ref.getAttribute('href'));
    return footnotes.contains(li) ? li : null;
  };
  const hide = () => {
    if (popover.matches(':popover-open')) popover.hidePopover();
  };
  const reposition = () => {
    if (!trigger?.isConnected || !placePopover(popover, trigger.getBoundingClientRect(), isVertical(trigger))) hide();
  };
  const hover = anchorPopover(popover, reposition, () => !pinned);

  const show = (el, body, pin) => {
    hover.clear();
    trigger?.removeAttribute('aria-expanded');
    trigger?.classList.remove('is-footnote-pinned');
    trigger = el;
    pinned = pin;
    el.classList.toggle('is-footnote-pinned', pin);
    popover.classList.toggle('is-pinned', pin);
    popover.replaceChildren(body);
    if (!popover.matches(':popover-open')) popover.showPopover({ source: el });
    reposition();
  };

  const showNote = (ref, pin, moveFocus = false) => {
    const body = document.createElement('div');
    body.className = 'footnote-popover-body';
    body.append(...[...noteOf(ref).childNodes].map((node) => node.cloneNode(true)));
    body.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    body.querySelectorAll('.footnote-backrefs, a.footnote-backref').forEach(removeWithSpace);

    const jump = document.createElement('a');
    jump.className = 'footnote-popover-jump';
    jump.href = ref.getAttribute('href');
    jump.title = jumpLabel;
    jump.setAttribute('aria-label', jumpLabel);
    jump.textContent = '\u2193';
    const last = body.lastElementChild;
    (last?.tagName === 'P' ? last : body).append(jump);

    show(ref, body, pin);
    ref.setAttribute('aria-expanded', 'true');
    // Keyboard activation moves focus in so Tab reaches the note's links;
    // Escape then hands it back to the marker (focusInsideOnClose).
    if (moveFocus) popover.focus({ preventScroll: true });
  };

  // The citing sentence, with its marker linking back into the text.
  const showContext = (backref) => {
    const ref = citationOf(backref.getAttribute('href'));
    if (!ref) return;
    const [before, after] = citationContext(ref.closest('sup') || ref);
    const mark = document.createElement('a');
    mark.className = 'footnote-ref';
    mark.href = backref.getAttribute('href');
    mark.title = backLabel;
    mark.textContent = ref.textContent;
    mark.setAttribute('aria-current', 'location');
    const sup = document.createElement('sup');
    sup.append(mark);
    const p = document.createElement('p');
    p.append(before, sup, after);
    const body = document.createElement('div');
    body.className = 'footnote-popover-body';
    body.append(p);
    show(backref, body, false);
  };

  // Scroll a citation into view and focus its marker. Focus moves before the
  // card closes, so closing finds it outside the card and leaves it there.
  const jumpTo = (href) => {
    const ref = citationOf(href);
    if (!ref) return false;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ref.scrollIntoView({ block: 'center', inline: 'center', behavior: reduced ? 'auto' : 'smooth' });
    ref.focus({ preventScroll: true });
    hide();
    return true;
  };

  popover.addEventListener('beforetoggle', (e) => {
    if (e.newState === 'closed') focusInsideOnClose = popover.contains(document.activeElement);
  });

  popover.addEventListener('toggle', (e) => {
    if (e.newState === 'open') return;
    const prev = trigger;
    prev?.removeAttribute('aria-expanded');
    prev?.classList.remove('is-footnote-pinned');
    trigger = null;
    pinned = false;
    popover.classList.remove('is-pinned');
    if (focusInsideOnClose) prev?.focus({ preventScroll: true });
    // Keep top/left/placement intact so the exit transition fades out in place.
  });

  // Same-page links in a card: a citation jumps back into the text; anything
  // else (the ↓ to the note, links within it) closes the card on the way.
  popover.addEventListener('click', (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    if (isPlainClick(e) && jumpTo(link.getAttribute('href'))) e.preventDefault();
    else hide();
  });

  const triggerOf = (e) => (e.target instanceof Element ? e.target.closest(`${REF}, ${BACKREF}`) : null);

  article.addEventListener('pointerover', (e) => {
    const el = triggerOf(e);
    if (!el || e.pointerType !== 'mouse' || pinned) return;
    hover.open(() => {
      if (el === trigger && popover.matches(':popover-open')) return;
      if (el.matches(BACKREF)) showContext(el);
      else if (noteOf(el)) showNote(el, false);
    });
  });

  article.addEventListener('pointerout', (e) => {
    const el = triggerOf(e);
    const to = e.relatedTarget;
    if (!el || e.pointerType !== 'mouse' || (to instanceof Node && (el.contains(to) || popover.contains(to)))) return;
    hover.close();
  });

  // Light dismiss closes the card on pointerdown, before the click: remember
  // whether the press landed on the open trigger, and whether it was pinned.
  article.addEventListener('pointerdown', (e) => {
    const el = triggerOf(e);
    pressed = el && el === trigger && popover.matches(':popover-open') ? { el, pinned } : null;
  });
  article.addEventListener('pointercancel', () => {
    pressed = null;
  });
  article.addEventListener('pointerup', (e) => {
    if (triggerOf(e) !== pressed?.el) pressed = null;
  });

  article.addEventListener('click', (e) => {
    const el = triggerOf(e);
    if (!el || !isPlainClick(e)) return;
    if (el.matches(BACKREF)) {
      if (jumpTo(el.getAttribute('href'))) e.preventDefault();
      return;
    }
    if (!noteOf(el)) return;
    e.preventDefault();
    const wasPressed = pressed?.el === el;
    const wasOpen = wasPressed || (el === trigger && popover.matches(':popover-open'));
    const wasPinned = wasPressed ? pressed.pinned : pinned;
    pressed = null;
    // A click pins a preview (or opens the note pinned); clicking a pinned
    // note's marker again closes it.
    if (wasOpen && wasPinned) hide();
    else showNote(el, true, e.detail === 0);
  });
}
