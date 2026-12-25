// Copyright 2026 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// Shared plumbing for the top-layer cards anchored to a spot in the text
// (footnote-popover.js, ruby-loupe.js): placement on the block-start side,
// tracking the anchor through scrolling, and hover intent.

const HOVER_OPEN_DELAY = 350;
const HOVER_CLOSE_DELAY = 240;
const GAP = 8;          // anchor to card
const MARGIN = 12;      // card to viewport edge
const ARROW_INSET = 16; // keeps the arrow off the rounded corners

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

export const isVertical = (el) => getComputedStyle(el).writingMode.startsWith('vertical');

// Top of the readable viewport: below the sticky site nav while it shows.
const readableTop = () => {
  const nav = document.querySelector('.site-nav')?.getBoundingClientRect();
  return nav && nav.height > 0 && nav.bottom > 0 ? Math.max(MARGIN, nav.bottom + GAP) : MARGIN;
};

// Put a fixed card beside an anchor rect on the anchor's block-start side --
// above it in horizontal text, right of it in vertical-rl, the side its ruby
// sits on -- flipping when that side lacks room, and point the CSS arrow
// (--arrow-pos) at the anchor. False once the anchor has left the viewport.
export function placePopover(popover, rect, vertical) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const minTop = readableTop();
  if (!rect || rect.bottom < minTop || rect.top > vh || rect.right < 0 || rect.left > vw) return false;

  const card = popover.getBoundingClientRect();
  let placement = '';
  if (vertical) {
    if (card.width + GAP <= vw - rect.right - MARGIN) placement = 'right';
    else if (card.width + GAP <= rect.left - MARGIN) placement = 'left';
  }
  if (!placement) {
    const above = rect.top - minTop;
    placement = card.height + GAP <= above || above >= vh - rect.bottom - MARGIN ? 'top' : 'bottom';
  }

  let top;
  let left;
  let arrow;
  if (placement === 'left' || placement === 'right') {
    const cy = rect.top + rect.height / 2;
    left = placement === 'right' ? rect.right + GAP : rect.left - GAP - card.width;
    top = clamp(cy - card.height / 2, minTop, vh - card.height - MARGIN);
    arrow = clamp(cy - top, ARROW_INSET, card.height - ARROW_INSET);
  } else {
    const cx = rect.left + rect.width / 2;
    top = placement === 'top' ? rect.top - GAP - card.height : rect.bottom + GAP;
    top = clamp(top, minTop, vh - card.height - MARGIN);
    left = clamp(cx - card.width / 2, MARGIN, vw - card.width - MARGIN);
    arrow = clamp(cx - left, ARROW_INSET, card.width - ARROW_INSET);
  }
  popover.dataset.placement = placement;
  popover.style.top = `${Math.round(top)}px`;
  popover.style.left = `${Math.round(left)}px`;
  popover.style.setProperty('--arrow-pos', `${Math.round(arrow)}px`);
  return true;
}

// Wire a card for hover use: reposition() runs while it is open and the page
// scrolls or resizes, and the returned open()/close() give it hover intent --
// open after a short rest (at once when moving between triggers while open),
// close after a grace period that moving onto the card cancels (WCAG 1.4.13).
// canClose() lets a pinned card ignore hover-out. Escape also drops a card
// still waiting out its open delay, and beforeprint dismisses it cleanly.
export function anchorPopover(popover, reposition, canClose = () => true) {
  let openTimer = 0;
  let closeTimer = 0;
  let frame = 0;

  const clear = () => {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
  };
  const hide = () => {
    if (popover.matches(':popover-open')) popover.hidePopover();
  };
  const follow = (e) => {
    if (frame || (e.target instanceof Node && popover.contains(e.target))) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (popover.matches(':popover-open')) reposition();
    });
  };
  const hover = {
    clear,
    open(show) {
      clear();
      if (popover.matches(':popover-open')) show();
      else openTimer = setTimeout(show, HOVER_OPEN_DELAY);
    },
    close() {
      clear();
      if (canClose()) closeTimer = setTimeout(() => canClose() && hide(), HOVER_CLOSE_DELAY);
    },
  };

  popover.addEventListener('toggle', (e) => {
    const open = e.newState === 'open';
    if (!open) clear();
    const listen = open ? 'addEventListener' : 'removeEventListener';
    window[listen]('scroll', follow, { passive: true, capture: true });
    window[listen]('resize', follow, { passive: true });
  });
  popover.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') clearTimeout(closeTimer);
  });
  popover.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') hover.close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    clear();
    hide();
  });
  window.addEventListener('beforeprint', hide);
  return hover;
}
