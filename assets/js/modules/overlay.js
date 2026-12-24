// Copyright 2025 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// The mobile menu and table-of-contents overlays (open/close, click-outside,
// focusout, Escape, narrow-screen modal TOC `inert` + Tab trapping, and
// dismissal on SEARCH_OPEN_EVENT) plus the skip-link focus handoff to <main>.

import { scrollActiveIntoView } from './scrollspy.js';
import { SEARCH_OPEN_EVENT } from './events.js';

// Reusable overlay toggle handler
function setupOverlayToggle(button, overlay, openClass, onOpen, onClose) {
  if (!button || !overlay) return;

  const closeOverlay = ({ restoreFocus = true } = {}) => {
    if (!overlay.classList.contains(openClass)) return;
    overlay.classList.remove(openClass);
    button.setAttribute('aria-expanded', 'false');
    onClose?.({ restoreFocus });
  };

  // Toggle on button click
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = overlay.classList.toggle(openClass);
    button.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    if (isOpen) {
      onOpen?.();
    } else {
      onClose?.({ restoreFocus: true });
    }
  });

  // Close when clicking links inside overlay without pulling focus back to the
  // toggle (so in-page TOC anchors keep focus/scroll on the target section).
  overlay.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => closeOverlay({ restoreFocus: false }));
  });

  // Close when keyboard focus tabs out of an open overlay and its toggle, so
  // focus never lands underneath a full-screen mobile/tablet drawer.
  const onFocusOut = (e) => {
    if (!overlay.classList.contains(openClass)) return;
    const next = e.relatedTarget;
    if (next && !overlay.contains(next) && !button.contains(next)) {
      closeOverlay({ restoreFocus: false });
    }
  };
  overlay.addEventListener('focusout', onFocusOut);
  button.addEventListener('focusout', onFocusOut);

  return { overlay, button, openClass, closeOverlay };
}

export function initOverlays() {
  // Move focus to <main> when the skip link is activated without keeping a
  // permanent tabindex="-1" on <main> (which otherwise makes clicking anywhere
  // in the prose focus <main> and outline it when pressing Space to scroll).
  const skipLink = document.querySelector('.skip-link');
  const main = document.getElementById('main-content');
  if (skipLink && main) {
    skipLink.addEventListener('click', () => {
      main.setAttribute('tabindex', '-1');
      main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
      main.focus({ preventScroll: true });
    });
  }

  // Setup mobile menu and TOC overlays (mutually exclusive)
  const tocEl = document.getElementById('tableOfContents');
  const tocToggle = document.getElementById('tocToggle');
  const tocClose = document.getElementById('tocClose');
  const narrowTocMq = window.matchMedia('(max-width: 1359px)');
  const tocOutsideEls = [
    document.querySelector('header.site-nav'),
    document.querySelector('footer.site-foot'),
    document.querySelector('article.post'),
    tocToggle,
  ].filter(Boolean);
  let tocModalActive = false;
  let menuOverlay = null;
  let tocOverlay = null;

  const setOutsideInert = (inert) => {
    for (const el of tocOutsideEls) el.inert = inert;
  };

  menuOverlay = setupOverlayToggle(
    document.getElementById('menuToggle'),
    document.getElementById('mainNav'),
    'menu-open',
    () => tocOverlay?.closeOverlay()
  );

  tocOverlay = setupOverlayToggle(
    tocToggle,
    tocEl,
    'toc-open',
    () => {
      menuOverlay?.closeOverlay();
      if (narrowTocMq.matches) {
        tocModalActive = true;
        tocEl.setAttribute('role', 'dialog');
        tocEl.setAttribute('aria-modal', 'true');
        setOutsideInert(true);
        tocClose?.focus({ preventScroll: true });
      }
      const scroller = tocEl?.querySelector('.toc-content');
      const activeLink = scroller?.querySelector('a:is(:target-current, .active), a[aria-current="true"]');
      if (activeLink) {
        scrollActiveIntoView(scroller, activeLink, { instant: true, force: true });
      }
    },
    ({ restoreFocus = true } = {}) => {
      const shouldRestore = restoreFocus && tocModalActive && tocEl?.contains(document.activeElement);
      if (tocModalActive) {
        tocModalActive = false;
        setOutsideInert(false);
      }
      tocEl?.removeAttribute('role');
      tocEl?.removeAttribute('aria-modal');
      if (shouldRestore) tocToggle?.focus();
    }
  );

  // Trap Tab / Shift+Tab inside the narrow-screen modal TOC sheet.
  tocEl?.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !tocModalActive || !tocEl.classList.contains('toc-open')) return;
    const focusables = Array.from(
      tocEl.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter((el) => el.checkVisibility());
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  if (tocClose && tocOverlay) {
    tocClose.addEventListener('click', () => {
      tocOverlay.closeOverlay();
    });
  }

  narrowTocMq.addEventListener('change', (e) => {
    if (!e.matches && tocEl?.classList.contains('toc-open')) {
      tocOverlay?.closeOverlay();
    }
  });

  // Close open overlays right before search.js opens #searchDialog.
  document.addEventListener(SEARCH_OPEN_EVENT, () => {
    menuOverlay?.closeOverlay({ restoreFocus: false });
    tocOverlay?.closeOverlay({ restoreFocus: false });
  });

  // Consolidated click-outside and Escape key handlers
  const overlays = [menuOverlay, tocOverlay].filter(Boolean);

  if (overlays.length > 0) {
    // Close overlays when clicking outside
    document.addEventListener('click', (e) => {
      overlays.forEach(({ overlay, button, openClass, closeOverlay }) => {
        if (overlay.classList.contains(openClass)) {
          if (!button.contains(e.target) && !overlay.contains(e.target)) {
            closeOverlay({ restoreFocus: false });
          }
        }
      });
    });

    // Close overlays on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        overlays.forEach(({ overlay, button, openClass, closeOverlay }) => {
          if (overlay.classList.contains(openClass)) {
            closeOverlay({ restoreFocus: false });
            button.focus();
          }
        });
      }
    });
  }
}
