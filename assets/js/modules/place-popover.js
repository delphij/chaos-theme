// Copyright 2026 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// In-place action card for the `place` shortcode on the native Popover API
// (`popover="auto"`). Clicking the address link itself navigates directly to
// the default (or saved preferred) map; clicking the compact trailing map-pin
// button opens a small top-layer card offering Google Maps, Apple Maps,
// Android `geo:` (system default maps app), and one-click address copy.

import { anchorPopover, isVertical, placePopover } from './anchored-popover.js';
import { copyWithFeedback } from './clipboard.js';

const STORAGE_KEY = 'chaos:place-provider';
const VALID_PROVIDERS = new Set(['google', 'apple', 'geo']);
const SVG_NS = 'http://www.w3.org/2000/svg';

const readPref = () => {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return VALID_PROVIDERS.has(val) ? val : '';
  } catch {
    return '';
  }
};

const writePref = (provider) => {
  if (!VALID_PROVIDERS.has(provider)) return;
  try {
    localStorage.setItem(STORAGE_KEY, provider);
  } catch {
    // Ignore storage errors (private mode, blocked site data).
  }
};

const makeSvg = (cls, children) => {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of children) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.appendChild(el);
  }
  return svg;
};

const buildPlaceUrl = (provider, place) => {
  const { addr, label, mode, lat, lng } = place;
  const hasCoords = Boolean(lat && lng);
  const encodedAddr = encodeURIComponent(addr);
  const dest = hasCoords ? `${lat},${lng}` : encodedAddr;

  if (provider === 'apple') {
    if (mode === 'search') {
      return hasCoords
        ? `https://maps.apple.com/?q=${encodeURIComponent(label || addr)}&ll=${lat},${lng}`
        : `https://maps.apple.com/?q=${encodedAddr}`;
    }
    return `https://maps.apple.com/?daddr=${dest}`;
  }
  if (provider === 'geo') {
    if (hasCoords) {
      return `geo:${lat},${lng}?q=${lat},${lng}(${encodeURIComponent(label || addr)})`;
    }
    return `geo:0,0?q=${encodedAddr}`;
  }
  return mode === 'search'
    ? `https://www.google.com/maps/search/?api=1&query=${dest}`
    : `https://www.google.com/maps/dir/?api=1&destination=${dest}`;
};

const readPlaceData = (wrap, link) => ({
  addr: wrap.dataset.placeAddr || '',
  label: link.textContent.trim(),
  mode: wrap.dataset.placeMode === 'search' ? 'search' : 'dir',
  lat: wrap.dataset.placeLat || '',
  lng: wrap.dataset.placeLng || '',
});

export function initPlacePopovers() {
  if (!('showPopover' in HTMLElement.prototype)) return;
  const root = document.getElementById('main-content');
  if (!root || !root.querySelector('.place-link')) return;

  const {
    placeMenuLabel = 'Location actions',
    placeGoogle = 'Google Maps',
    placeApple = 'Apple Maps',
    placeSystem = 'Maps app',
    placeCopy = 'Copy address',
  } = document.body.dataset;

  const isAndroid = /Android/i.test(navigator.userAgent);

  const syncAllLinks = (pref) => {
    if (pref !== 'google' && pref !== 'apple' && !(pref === 'geo' && isAndroid)) return;
    root.querySelectorAll('.place').forEach((wrap) => {
      const link = wrap.querySelector('.place-link');
      if (!link) return;
      link.href = buildPlaceUrl(pref, readPlaceData(wrap, link));
    });
  };

  root.querySelectorAll('.place').forEach((wrap) => {
    if (!wrap.querySelector('.place-link') || wrap.querySelector('.place-trigger')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'place-trigger';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', placeMenuLabel);
    btn.title = placeMenuLabel;
    btn.appendChild(makeSvg('place-trigger-icon', [
      ['path', { d: 'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z' }],
      ['circle', { cx: '12', cy: '10', r: '3' }],
    ]));
    // Bind trailing trigger button to the address with Word Joiner so it never orphans.
    wrap.append(document.createTextNode('\u2060'), btn);
  });

  syncAllLinks(readPref());

  const popover = document.createElement('div');
  popover.className = 'place-popover';
  popover.setAttribute('popover', 'auto');
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', placeMenuLabel);
  popover.tabIndex = -1;
  document.body.appendChild(popover);

  let trigger = null;
  let pressed = null;
  let focusInsideOnClose = false;

  const hide = () => {
    if (popover.matches(':popover-open')) popover.hidePopover();
  };
  const reposition = () => {
    if (!trigger?.isConnected || !placePopover(popover, trigger.getBoundingClientRect(), isVertical(trigger))) hide();
  };
  // Always click-pinned: never close on hover-out.
  anchorPopover(popover, reposition, () => false);

  const openFor = (btn, moveFocus = false) => {
    const wrap = btn.closest('.place');
    const link = wrap?.querySelector('.place-link');
    if (!wrap || !link) return;
    const place = readPlaceData(wrap, link);
    if (!place.addr) return;

    const providers = [
      { id: 'google', text: placeGoogle, external: true },
      { id: 'apple', text: placeApple, external: true },
    ];
    if (isAndroid) providers.push({ id: 'geo', text: placeSystem, external: false });

    const addrEl = document.createElement('p');
    addrEl.className = 'place-popover-addr';
    addrEl.textContent = place.addr;

    const actions = document.createElement('div');
    actions.className = 'place-popover-actions';

    for (const p of providers) {
      const a = document.createElement('a');
      a.className = 'place-popover-action';
      a.dataset.placeProvider = p.id;
      a.href = buildPlaceUrl(p.id, place);
      if (p.external) {
        a.target = '_blank';
        a.rel = 'noopener';
      }
      a.textContent = p.text;
      actions.appendChild(a);
    }

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'place-popover-action place-popover-copy';
    copyBtn.setAttribute('aria-label', placeCopy);
    const copyIcon = makeSvg('place-icon-copy', [
      ['rect', { width: '14', height: '14', x: '8', y: '8', rx: '2', ry: '2' }],
      ['path', { d: 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2' }],
    ]);
    const checkIcon = makeSvg('place-icon-check', [
      ['path', { d: 'M20 6 9 17l-5-5' }],
    ]);
    const labelSpan = document.createElement('span');
    labelSpan.className = 'place-popover-copy-label';
    labelSpan.textContent = placeCopy;
    copyBtn.append(copyIcon, checkIcon, labelSpan);
    copyBtn.addEventListener('click', () => {
      copyWithFeedback(place.addr, copyBtn, placeCopy, (el, text) => {
        labelSpan.textContent = text;
        el.setAttribute('aria-label', text);
      });
    });
    actions.appendChild(copyBtn);

    trigger?.setAttribute('aria-expanded', 'false');
    trigger = btn;
    btn.setAttribute('aria-expanded', 'true');
    popover.replaceChildren(addrEl, actions);
    if (!popover.matches(':popover-open')) popover.showPopover({ source: btn });
    reposition();
    if (moveFocus) popover.focus({ preventScroll: true });
  };

  popover.addEventListener('beforetoggle', (e) => {
    if (e.newState === 'closed') focusInsideOnClose = popover.contains(document.activeElement);
  });

  popover.addEventListener('toggle', (e) => {
    if (e.newState === 'open') return;
    const prev = trigger;
    prev?.setAttribute('aria-expanded', 'false');
    trigger = null;
    if (focusInsideOnClose) prev?.focus({ preventScroll: true });
  });

  popover.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-place-provider]');
    if (!a) return;
    const chosen = a.dataset.placeProvider;
    writePref(chosen);
    syncAllLinks(chosen);
    hide();
  });

  root.addEventListener('pointerdown', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('.place-trigger') : null;
    pressed = btn && btn === trigger && popover.matches(':popover-open') ? btn : null;
  });
  root.addEventListener('pointercancel', () => {
    pressed = null;
  });
  root.addEventListener('pointerup', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('.place-trigger') : null;
    if (btn !== pressed) pressed = null;
  });

  root.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('.place-trigger') : null;
    if (!btn) return;
    const wasSameOpen = pressed === btn || (btn === trigger && popover.matches(':popover-open'));
    pressed = null;
    if (wasSameOpen) hide();
    else openFor(btn, e.detail === 0);
  });
}
