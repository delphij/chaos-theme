// Copyright 2026 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// Ruby loupe: a screen-only top-layer card magnifying <ruby> (a run of
// adjacent ones together) and, in vertical text, warichu notes (.jiazhu) and
// side commentary (.pangpi-text) -- the small type that switching a block to
// horizontal already enlarges. The copy keeps the source's writing mode, so
// vertical pinyin stays rotated as on the page. Opens on mouse hover or a
// touch/pen tap and never moves the text around it.

import { anchorPopover, isVertical, placePopover } from './anchored-popover.js';

const MAX_GROUP = 8;
const ACTIVE = 'is-ruby-loupe-active';
const BLOCK = 'p, li, dd, dt, td, th, figcaption, blockquote';

const isLoupeRuby = (el) => !el.closest('.mizige') && Boolean(el.querySelector('rt')?.textContent.trim());

// Rubies with only markup between them read as one word (绅士, 義訓), so the
// loupe shows the run -- unless it is a fully annotated passage.
function rubyRun(ruby) {
  const all = [...(ruby.closest(BLOCK) || ruby.parentElement).querySelectorAll('ruby')].filter(isLoupeRuby);
  const touching = (a, b) => {
    const between = document.createRange();
    between.setStartAfter(a);
    between.setEndBefore(b);
    return (
      between.toString() === '' &&
      !between.cloneContents().querySelector('br, img, hr, svg, .color-swatch-chip') &&
      a.closest('a[href]') === b.closest('a[href]')
    );
  };
  let start = all.indexOf(ruby);
  let end = start;
  while (start > 0 && touching(all[start - 1], all[start])) start -= 1;
  while (end < all.length - 1 && touching(all[end], all[end + 1])) end += 1;
  return end - start < MAX_GROUP ? all.slice(start, end + 1) : [ruby];
}

// The painted extent of some elements and their glosses: a vertical <rt> is a
// zero-size box shifted into the gutter, so measure its text instead.
function paintedRect(els) {
  const range = document.createRange();
  const boxes = [];
  for (const el of els) {
    boxes.push(el.getBoundingClientRect());
    for (const rt of el.querySelectorAll('rt')) {
      range.selectNodeContents(rt);
      boxes.push(range.getBoundingClientRect());
    }
  }
  const real = boxes.filter((r) => r.width || r.height);
  if (!real.length) return null;
  const left = Math.min(...real.map((r) => r.left));
  const top = Math.min(...real.map((r) => r.top));
  const right = Math.max(...real.map((r) => r.right));
  const bottom = Math.max(...real.map((r) => r.bottom));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

// A detached copy for the aria-hidden card: no ids, highlight or inline
// offsets, and nothing focusable.
function copy(el) {
  const clone = el.cloneNode(true);
  clone.classList.remove(ACTIVE);
  clone.removeAttribute('style');
  [clone, ...clone.querySelectorAll('[id]')].forEach((node) => node.removeAttribute('id'));
  clone.querySelectorAll('a, button, [tabindex]').forEach((node) => {
    node.tabIndex = -1;
  });
  return clone;
}

export function initRubyLoupe() {
  const article = document.querySelector('article.post');
  if (!article?.querySelector('ruby:not(.mizige-unit), .vertical .jiazhu, .vertical .pangpi-text')) return;

  const popover = document.createElement('div');
  popover.className = 'ruby-loupe';
  popover.setAttribute('popover', 'auto');
  popover.setAttribute('aria-hidden', 'true');
  document.body.appendChild(popover);

  let active = null; // { el, kind, group, notes, vertical } being shown
  let pointerType = '';
  let pressed = null; // the open target a tap is about to light-dismiss

  const same = (a, b) => Boolean(a && b && a.group[0] === b.group[0]);
  const highlight = (target, on) => {
    target?.group.concat(target.notes).forEach((el) => el.classList.toggle(ACTIVE, on));
  };
  const hide = () => {
    if (popover.matches(':popover-open')) popover.hidePopover();
  };
  const reposition = () => {
    if (!active?.el.isConnected || !placePopover(popover, paintedRect(active.group), active.vertical)) hide();
  };
  const hover = anchorPopover(popover, reposition);

  // What a node sits in: a ruby run anywhere, or a warichu note or side
  // comment in vertical text, with the phrase a targeted one annotates.
  const targetAt = (node) => {
    const el = node instanceof Element ? node.closest('ruby, .jiazhu, .pangpi-text') : null;
    if (!el || !article.contains(el)) return null;
    if (el.localName === 'ruby') {
      return isLoupeRuby(el) ? { el, kind: 'ruby', group: rubyRun(el), notes: [] } : null;
    }
    if (!isVertical(el) || !el.textContent.trim()) return null;
    const id = el.closest('[data-note-for]')?.dataset.noteFor;
    const scope = el.closest('.vertical-book, .vertical') || article;
    return {
      el,
      kind: el.matches('.jiazhu') ? 'jiazhu' : 'pangpi',
      group: [el],
      notes: id ? [...scope.querySelectorAll(`.v-note-target[data-note-id="${CSS.escape(id)}"]`)] : [],
    };
  };

  const show = (target) => {
    hover.clear();
    highlight(active, false);
    const { el, kind, group, notes } = target;
    target.vertical = isVertical(el);
    popover.classList.toggle('is-vertical', target.vertical);
    popover.classList.toggle('is-jiazhu', kind === 'jiazhu');
    popover.classList.toggle('is-pangpi', kind === 'pangpi');
    popover.classList.toggle('has-note-target', notes.length > 0);

    const items = group.map(copy);
    if (notes.length) {
      const phrase = copy(notes[0]);
      for (const part of notes.slice(1)) phrase.append(...copy(part).childNodes);
      // vertical-rl lays the card out right to left: a side comment sits
      // right of its phrase, a warichu note runs on below it.
      if (kind === 'pangpi') items.push(phrase);
      else items.unshift(phrase);
    }
    const body = document.createElement('div');
    body.className = 'ruby-loupe-body';
    body.style.fontFamily = getComputedStyle(notes[0] || el).fontFamily;
    body.append(...items);
    popover.replaceChildren(body);

    active = target;
    highlight(active, true);
    if (!popover.matches(':popover-open')) popover.showPopover({ source: el });
    reposition();
  };

  popover.addEventListener('toggle', (e) => {
    if (e.newState === 'open') return;
    highlight(active, false);
    active = null;
  });

  article.addEventListener('pointerover', (e) => {
    const target = e.pointerType === 'mouse' && targetAt(e.target);
    if (!target) return;
    hover.open(() => {
      if (!same(target, active) || !popover.matches(':popover-open')) show(target);
    });
  });

  article.addEventListener('pointerout', (e) => {
    const target = e.pointerType === 'mouse' && targetAt(e.target);
    const to = e.relatedTarget;
    if (!target || (to instanceof Node && popover.contains(to)) || same(target, targetAt(to))) return;
    hover.close();
  });

  // Touch and pen: a tap opens the loupe, a second tap or any tap outside
  // closes it. Links keep their tap, and a selection is left alone.
  article.addEventListener('pointerdown', (e) => {
    pointerType = e.pointerType;
    pressed = popover.matches(':popover-open') && same(targetAt(e.target), active) ? active : null;
  });
  article.addEventListener('pointercancel', () => {
    pressed = null;
  });
  article.addEventListener('click', (e) => {
    if (pointerType !== 'touch' && pointerType !== 'pen') return;
    const target = targetAt(e.target);
    const wasOpen = same(target, pressed) || (same(target, active) && popover.matches(':popover-open'));
    pressed = null;
    if (!target || target.el.closest('a[href]') || window.getSelection()?.toString().trim()) return;
    if (wasOpen) hide();
    else show(target);
  });
}
