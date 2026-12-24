// Copyright 2025 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// In-place footnote popover cards on screen using the native Popover API
// (`popover="auto"`), with a directional CSS arrow pointing at the clicked
// footnote marker and native-focus return links.

const isPlainClick = (e) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

const decodeFragment = (href) => {
  try {
    return decodeURIComponent(href.slice(1));
  } catch {
    return href.slice(1);
  }
};

export function initFootnotePopovers() {
  const article = document.querySelector('article.post');
  if (!article) return;

  const footnotes = article.querySelector('.footnotes');
  if (!footnotes || !article.querySelector('a.footnote-ref[href^="#"]')) return;

  const nav = document.querySelector('.site-nav');
  const jumpLabel = document.body.dataset.footnoteJumpLabel || 'Jump to footnote';

  const popover = document.createElement('div');
  popover.className = 'footnote-popover';
  popover.setAttribute('popover', 'auto');
  popover.setAttribute('role', 'note');
  popover.tabIndex = -1;
  document.body.appendChild(popover);

  let activeRef = null;
  let justClosedRef = null;
  let focusInsideOnClose = false;
  let rafId = 0;

  const getTopSafe = (margin) => {
    if (!nav) return margin;
    const navRect = nav.getBoundingClientRect();
    return navRect.height > 0 && navRect.bottom > 0 ? Math.max(margin, navRect.bottom + 8) : margin;
  };

  const positionPopover = (ref) => {
    const gap = 8;
    const margin = 16;
    const topSafe = getTopSafe(margin);
    const rect = ref.getBoundingClientRect();
    const popRect = popover.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Close if the anchor has scrolled out of the readable viewport.
    if (rect.bottom < topSafe || rect.top > vh) {
      popover.hidePopover();
      return;
    }

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - topSafe;
    let placement = 'bottom';
    let top = rect.bottom + gap;

    if (popRect.height + gap > spaceBelow && spaceAbove > spaceBelow) {
      placement = 'top';
      top = rect.top - gap - popRect.height;
    }
    top = Math.max(topSafe, Math.min(top, vh - popRect.height - margin));

    const refCenterX = rect.left + rect.width / 2;
    let left = refCenterX - popRect.width / 2;
    left = Math.max(margin, Math.min(left, vw - popRect.width - margin));

    const arrowMin = 16;
    const arrowMax = Math.max(arrowMin, popRect.width - 16);
    const arrowX = Math.max(arrowMin, Math.min(refCenterX - left, arrowMax));

    popover.dataset.placement = placement;
    popover.style.top = `${Math.round(top)}px`;
    popover.style.left = `${Math.round(left)}px`;
    popover.style.setProperty('--arrow-x', `${Math.round(arrowX)}px`);
  };

  const onViewportChange = (e) => {
    // Ignore scrolling inside the popover's own body container.
    if (e && e.target instanceof Node && popover.contains(e.target)) return;
    if (!activeRef || !popover.matches(':popover-open') || rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (activeRef && popover.matches(':popover-open')) {
        positionPopover(activeRef);
      }
    });
  };

  popover.addEventListener('beforetoggle', (e) => {
    if (e.newState === 'closed') {
      focusInsideOnClose = popover.contains(document.activeElement);
    }
  });

  popover.addEventListener('toggle', (e) => {
    if (e.newState === 'open') {
      window.addEventListener('scroll', onViewportChange, { passive: true, capture: true });
      window.addEventListener('resize', onViewportChange, { passive: true });
      return;
    }

    window.removeEventListener('scroll', onViewportChange, { capture: true });
    window.removeEventListener('resize', onViewportChange);
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    const prevRef = activeRef;
    if (activeRef) {
      activeRef.removeAttribute('aria-expanded');
      activeRef = null;
    }
    if (focusInsideOnClose && prevRef) {
      prevRef.focus({ preventScroll: true });
    }
    focusInsideOnClose = false;
    // Keep top/left/placement intact so the exit transition fades out in place.
  });

  // Close popover if an internal same-page anchor link inside it is clicked.
  popover.addEventListener('click', (e) => {
    if (e.target.closest('a[href^="#"]')) {
      popover.hidePopover();
    }
  });

  window.addEventListener('beforeprint', () => {
    if (popover.matches(':popover-open')) {
      popover.hidePopover();
    }
  });

  // Light dismiss on `popover="auto"` closes on pointerdown before click fires,
  // so remember if the user pressed on the active trigger to toggle it closed.
  article.addEventListener('pointerdown', (e) => {
    const ref = e.target.closest('a.footnote-ref[href^="#"]');
    justClosedRef = (ref && ref === activeRef && popover.matches(':popover-open')) ? ref : null;
  });
  article.addEventListener('pointercancel', () => {
    justClosedRef = null;
  });
  article.addEventListener('pointerup', (e) => {
    if (justClosedRef && e.target.closest('a.footnote-ref[href^="#"]') !== justClosedRef) {
      justClosedRef = null;
    }
  });

  // Clicking a footnote's ↩ back-link scrolls the source marker into view and
  // hands native browser focus directly to it.
  footnotes.addEventListener('click', (e) => {
    const backref = e.target.closest('a.footnote-backref[href^="#"]');
    if (!backref || !isPlainClick(e)) return;

    const target = document.getElementById(decodeFragment(backref.getAttribute('href')));
    const ref = target?.matches('a.footnote-ref')
      ? target
      : target?.querySelector('a.footnote-ref');
    if (!ref) return;

    e.preventDefault();

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ref.scrollIntoView({
      block: 'center',
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
    ref.focus({ preventScroll: true });
  });

  article.addEventListener('click', (e) => {
    const ref = e.target.closest('a.footnote-ref[href^="#"]');
    if (!ref || !article.contains(ref) || !isPlainClick(e)) return;

    const id = decodeFragment(ref.getAttribute('href'));
    const item = footnotes.querySelector(`li[id="${CSS.escape(id)}"]`);
    if (!item) return;

    e.preventDefault();

    if (justClosedRef === ref || (activeRef === ref && popover.matches(':popover-open'))) {
      justClosedRef = null;
      if (popover.matches(':popover-open')) popover.hidePopover();
      return;
    }
    justClosedRef = null;

    if (popover.matches(':popover-open')) {
      popover.hidePopover();
    }

    const body = document.createElement('div');
    body.className = 'footnote-popover-body';
    for (const child of item.childNodes) {
      body.appendChild(child.cloneNode(true));
    }
    body.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    body.querySelectorAll('a.footnote-backref').forEach((backref) => {
      const prev = backref.previousSibling;
      if (prev && prev.nodeType === Node.TEXT_NODE && /^[\s\u00a0]+$/.test(prev.nodeValue)) {
        prev.remove();
      }
      backref.remove();
    });

    const jump = document.createElement('a');
    jump.className = 'footnote-popover-jump';
    jump.href = ref.getAttribute('href');
    jump.title = jumpLabel;
    jump.setAttribute('aria-label', jumpLabel);
    jump.textContent = '↓';
    const lastEl = body.lastElementChild;
    (lastEl?.tagName === 'P' ? lastEl : body).append(jump);

    popover.replaceChildren(body);

    activeRef = ref;
    ref.setAttribute('aria-expanded', 'true');

    popover.showPopover({ source: ref });
    positionPopover(ref);

    // Keyboard activation (Enter/Space has detail === 0): move focus into the
    // popover so Tab steps directly into its links in every browser, and Esc
    // returns focus to the footnote marker via focusInsideOnClose.
    if (e.detail === 0) {
      popover.focus({ preventScroll: true });
    }
  });
}
