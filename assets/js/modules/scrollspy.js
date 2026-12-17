// Copyright 2025 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// Active-section highlighting, shared by the article TOC, the /tags/ A-Z
// navigation and the /archives/ timeline. Extracted from main.js.

const root = document.documentElement;
const supportsScrollTargetGroup = CSS.supports('scroll-target-group: auto');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function getLinkLabel(link) {
  if (!link) return '';
  if (!link.querySelector('.katex-mathml')) {
    return link.textContent.trim();
  }
  const clone = link.cloneNode(true);
  clone.querySelectorAll('.katex-mathml').forEach(el => el.remove());
  return clone.textContent.trim();
}

export function scrollActiveIntoView(scroller, activeLink, { instant = false, force = false } = {}) {
  if (!scroller || scroller.scrollHeight <= scroller.clientHeight) return;
  if (!force && (scroller.matches(':hover') || getComputedStyle(scroller).visibility === 'hidden')) return;
  const scrollerRect = scroller.getBoundingClientRect();
  if (scrollerRect.height === 0) return;

  const behavior = instant || reducedMotion.matches ? 'instant' : 'smooth';

  if (!activeLink) {
    if (scroller.scrollTop > 0) {
      scroller.scrollTo({ top: 0, behavior });
    }
    return;
  }

  const linkRect = activeLink.getBoundingClientRect();
  if (!force) {
    // Keep active item clear of the 2rem vertical edge-fade mask.
    const pad = Math.min(40, scrollerRect.height / 4);
    if (linkRect.top >= scrollerRect.top + pad && linkRect.bottom <= scrollerRect.bottom - pad) {
      return;
    }
  }

  const linkTop = linkRect.top - scrollerRect.top + scroller.scrollTop;
  const target = Math.max(0, linkTop - scroller.clientHeight / 2 + linkRect.height / 2);
  scroller.scrollTo({ top: target, behavior });
}

// ScrollSpy - Active section highlighting.
// Uses native CSS `scroll-target-group: auto` + `:target-current` where
// supported (syncing `aria-current` on scroll/scrollend for assistive technology).
// Other browsers (Safari/WebKit, Firefox/Gecko) fall back to rAF-throttled
// passive `scroll` tracking against heading offsets so mid-section jumps,
// upward scrolls, and returning to the top of the page all track accurately.
function setupScrollSpy(navContainer, targetSelector, onActiveChange) {
  if (!navContainer) return;
  const targets = document.querySelectorAll(targetSelector);
  if (targets.length === 0) return;

  if (supportsScrollTargetGroup) {
    let currentActive = null;
    let rafId = 0;
    let trailingId = 0;
    const syncAriaCurrent = () => {
      const next = navContainer.querySelector('a:target-current');
      if (next === currentActive) return;
      currentActive?.removeAttribute('aria-current');
      next?.setAttribute('aria-current', 'true');
      currentActive = next;
      onActiveChange?.(next);
    };
    const scheduleSync = () => {
      if (trailingId) {
        cancelAnimationFrame(trailingId);
        trailingId = 0;
      }
      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          syncAriaCurrent();
          // Blink updates :target-current after layout; run one trailing frame
          // so instant jumps (where scrollend may not fire) never lag behind.
          trailingId = requestAnimationFrame(() => {
            trailingId = 0;
            syncAriaCurrent();
          });
        });
      }
    };
    syncAriaCurrent();
    requestAnimationFrame(syncAriaCurrent);
    document.addEventListener('scroll', scheduleSync, { passive: true });
    document.addEventListener('scrollend', syncAriaCurrent, { passive: true });
    return;
  }

  const pairs = [];
  for (const target of targets) {
    const id = target.id;
    const link = navContainer.querySelector(`a[href="#${CSS.escape(id)}"]`) ||
      navContainer.querySelector(`a[href="#${CSS.escape(encodeURIComponent(id))}"]`);
    if (link) pairs.push([target, link]);
  }
  if (pairs.length === 0) return;

  let currentActive = null;
  let rafId = 0;
  const navHeight = parseFloat(getComputedStyle(root).getPropertyValue('--nav-height')) || 80;
  const activationOffset = navHeight + 24;

  const setActive = (next) => {
    if (next === currentActive) return;
    currentActive?.classList.remove('active');
    currentActive?.removeAttribute('aria-current');
    next?.classList.add('active');
    next?.setAttribute('aria-current', 'true');
    currentActive = next;
    onActiveChange?.(next);
  };

  const sync = () => {
    rafId = 0;
    let next = null;
    const atBottom = window.scrollY > 0 &&
      window.innerHeight + window.scrollY >= root.scrollHeight - 2;
    if (atBottom) {
      next = pairs[pairs.length - 1][1];
    } else {
      for (let i = pairs.length - 1; i >= 0; i--) {
        if (pairs[i][0].getBoundingClientRect().top <= activationOffset) {
          next = pairs[i][1];
          break;
        }
      }
    }
    setActive(next);
  };

  const scheduleSync = () => {
    if (!rafId) rafId = requestAnimationFrame(sync);
  };

  sync();
  document.addEventListener('scroll', scheduleSync, { passive: true });
  document.addEventListener('scrollend', sync, { passive: true });
}

export function initScrollSpy() {
  // 1. Table of Contents in Articles
  const tocEl = document.getElementById('tableOfContents');
  const tocContent = tocEl?.querySelector('.toc-content');
  const tocLabel = document.getElementById('tocToggleLabel');
  const defaultTocLabel = tocLabel?.dataset.default || tocLabel?.textContent || '';
  setupScrollSpy(
    tocEl,
    'article h2[id], article h3[id], article h4[id]',
    (activeLink) => {
      if (tocLabel) {
        tocLabel.textContent = getLinkLabel(activeLink) || defaultTocLabel;
      }
      scrollActiveIntoView(tocContent, activeLink);
    }
  );

  if (tocContent && 'ResizeObserver' in window) {
    let lastHeight = tocContent.clientHeight;
    new ResizeObserver(() => {
      const h = tocContent.clientHeight;
      if (h === lastHeight) return;
      lastHeight = h;
      const active = tocContent.querySelector('a:is(:target-current, .active), a[aria-current="true"]');
      if (active) scrollActiveIntoView(tocContent, active, { instant: true });
    }).observe(tocContent);
  }

  // 2. A-Z Tag Navigation on Tags page
  setupScrollSpy(document.querySelector('.sidebar-tag-nav'), '#hot-tags, .tag-letter-group[id]');

  // 3. Year Timeline Navigation on Archives page
  setupScrollSpy(document.querySelector('.sidebar-year-list'), '.archive-year-section[id]');

  // 4. Category / Group Jump Navigation on Categories and Grouped Index Archives
  setupScrollSpy(document.querySelector('.sidebar-cat-nav'), '.archive-section[id]');
}
