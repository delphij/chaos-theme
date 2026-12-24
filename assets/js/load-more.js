// Copyright 2026 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// Progressive on-demand pagination for list pages. Shows a centered "Load more"
// button with a quiet scroll hint, gives elastic rubber-band resistance when
// the user keeps pulling downward at the bottom before triggering the next
// page, syncs the address bar URL bidirectionally on scroll, and preserves
// static /page/N/ links for no-JS environments, modified clicks, and SEO.

import { CONTENT_APPENDED_EVENT } from './modules/events.js';
import { announce } from './modules/announce.js';

const SETTLE_MS = 280;
const WHEEL_THRESHOLD = 110;
const TOUCH_THRESHOLD = 68;
const MAX_PULL_Y = 12;
const WHEEL_RELEASE_MS = 200;

function extractPageNumber(pathname) {
  const m = pathname.match(/\/page\/(\d+)\/?$/);
  return m ? Number(m[1]) : 0;
}

function syncKatexStylesheet(doc) {
  const fetched = doc.head?.querySelector('link[rel="stylesheet"][href*="katex"]');
  if (!fetched) return;
  if (document.head.querySelector('link[rel="stylesheet"][href*="katex"]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = fetched.getAttribute('href');
  for (const attr of ['integrity', 'crossorigin']) {
    const val = fetched.getAttribute(attr);
    if (val) link.setAttribute(attr, val);
  }
  document.head.append(link);
}

const MERMAID_LIB_SELECTOR = 'script[src*="_3p/mermaid/"]';
const MERMAID_GLUE_RE = /\/js\/mermaid(?:\.[^/?#]+)?\.js(?:$|[?#])/;

function isMermaidGlue(el) {
  return MERMAID_GLUE_RE.test(el.getAttribute('src') || '');
}

function loadScript(srcEl) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = srcEl.getAttribute('src');
    for (const attr of ['integrity', 'crossorigin']) {
      const val = srcEl.getAttribute(attr);
      if (val) script.setAttribute(attr, val);
    }
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => {
      script.remove();
      reject(new Error(`Failed to load ${script.src}`));
    }, { once: true });
    document.body.append(script);
  });
}

let mermaidLoading = null;

function markPendingMermaid(root) {
  for (const el of root.querySelectorAll('pre.mermaid')) {
    if (!el.querySelector('svg') && !el.hasAttribute('data-processed')) {
      el.setAttribute('data-processed', 'pending');
    }
  }
}

function clearPendingMermaid() {
  for (const el of document.querySelectorAll('pre.mermaid[data-processed="pending"]')) {
    el.removeAttribute('data-processed');
  }
}

function syncMermaidScripts(doc, batch) {
  if (!batch.querySelector('pre.mermaid')) return;
  if (mermaidLoading) {
    markPendingMermaid(batch);
    return;
  }
  if ([...document.querySelectorAll('script[src]')].some(isMermaidGlue)) return;
  const lib = doc.querySelector(MERMAID_LIB_SELECTOR);
  const glue = [...doc.querySelectorAll('script[src]')].find((s) => s !== lib && isMermaidGlue(s));
  if (!glue || (!globalThis.mermaid && !lib)) return;

  let chain = Promise.resolve();
  if (!globalThis.mermaid) {
    // Guard unrendered <pre class="mermaid"> nodes from Mermaid's readyState ===
    // 'complete' queueMicrotask auto-run (default palette) until js/mermaid.js
    // finishes loading and takes over with the theme's Wairo config.
    markPendingMermaid(document);
    chain = loadScript(lib).then(() => {
      globalThis.mermaid?.initialize?.({ startOnLoad: false, securityLevel: 'strict' });
    });
  }
  mermaidLoading = chain
    .then(() => loadScript(glue))
    .catch(() => {})
    .finally(() => {
      clearPendingMermaid();
      mermaidLoading = null;
    });
}

function atBottom() {
  return window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 48;
}

const pager = document.querySelector('.pager[data-load-more]');
const nextLink = pager?.querySelector('a.page-next');

if (pager && nextLink) {
  const {
    loadMore: loadMoreLabel,
    loading: loadingLabel,
    pageLabel: pageLabelTpl,
    loadedAnnounce: loadedAnnounceTpl,
    loadMoreHint,
  } = pager.dataset;

  pager.querySelector('a.page-prev')?.remove();
  pager.dataset.loadMoreActive = '';

  const labelEl = document.createElement('span');
  labelEl.className = 'page-next-label';
  labelEl.textContent = loadMoreLabel || nextLink.textContent;
  nextLink.replaceChildren(labelEl);

  if (loadMoreHint) {
    const hint = document.createElement('p');
    hint.className = 'pager-hint';
    hint.setAttribute('aria-hidden', 'true');
    hint.textContent = loadMoreHint;
    pager.append(hint);
  }

  const initialUrl = location.pathname + location.search;
  let activeUrl = initialUrl;
  const entryUrl = new WeakMap();

  const urlObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const targetUrl = entryUrl.get(entry.target);
      if (targetUrl && targetUrl !== activeUrl) {
        try {
          history.replaceState(null, '', targetUrl);
        } catch {
          // Safari rate-limits history.replaceState to 100 calls per 30 s.
        }
        activeUrl = targetUrl;
      }
      break;
    }
  }, { rootMargin: '-15% 0px -70% 0px' });

  for (const entry of document.querySelectorAll('.post-list .post-entry')) {
    entryUrl.set(entry, initialUrl);
    urlObserver.observe(entry);
  }

  let pagerVisible = false;
  let visibleAt = 0;
  let loading = false;
  let finished = false;
  let currentPage = extractPageNumber(location.pathname) || 1;
  let pull = 0;
  let releaseTimer = 0;

  const canPull = (now = performance.now()) => (
    pagerVisible && !loading && !finished && atBottom() && (now - visibleAt >= SETTLE_MS)
  );

  const setPull = (ratio, active) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    pull = clamped;
    pager.toggleAttribute('data-pulling', active && clamped > 0);
    pager.toggleAttribute('data-pull-ready', clamped >= 1);
    const shift = clamped > 0 ? -(MAX_PULL_Y * (1 - Math.exp(-clamped * 1.8))) : 0;
    pager.style.setProperty('--pull', clamped.toFixed(3));
    pager.style.setProperty('--pull-y', `${shift.toFixed(1)}px`);
  };

  const resetPull = () => {
    clearTimeout(releaseTimer);
    releaseTimer = 0;
    setPull(0, false);
  };

  const pagerObserver = new IntersectionObserver((entries) => {
    const visible = entries[entries.length - 1].isIntersecting;
    if (visible && !pagerVisible) {
      visibleAt = performance.now();
    } else if (!visible) {
      resetPull();
    }
    pagerVisible = visible;
  }, { threshold: 1.0 });
  pagerObserver.observe(pager);

  const restoreButton = () => {
    nextLink.removeAttribute('aria-busy');
    delete nextLink.dataset.state;
    delete pager.dataset.loading;
    if (loadMoreLabel) {
      labelEl.textContent = loadMoreLabel;
    }
  };

  const gestureController = new AbortController();
  const { signal } = gestureController;

  let lastWheelAt = 0;
  let prevDeltaY = 0;
  window.addEventListener('wheel', (e) => {
    if (e.deltaY <= 0 || e.ctrlKey) return;
    const now = performance.now();
    const freshGesture = (now - lastWheelAt >= 120) || (e.deltaY > prevDeltaY + 4);
    lastWheelAt = now;
    prevDeltaY = e.deltaY;

    if (!canPull(now)) return;
    if (pull === 0 && !freshGesture) return;

    const nextPull = pull + Math.min(e.deltaY, 60) / WHEEL_THRESHOLD;
    clearTimeout(releaseTimer);
    if (nextPull >= 1) {
      resetPull();
      loadNext({ isAuto: true, isKeyboard: false });
    } else {
      setPull(nextPull, true);
      releaseTimer = setTimeout(() => setPull(0, false), WHEEL_RELEASE_MS);
    }
  }, { passive: true, signal });

  let touchStartY = 0;
  let touchArmed = false;
  window.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) {
      touchArmed = false;
      return;
    }
    touchStartY = e.touches[0].clientY;
    touchArmed = canPull();
  }, { passive: true, signal });

  window.addEventListener('touchmove', (e) => {
    if (!touchArmed || e.touches.length !== 1) return;
    const dy = touchStartY - e.touches[0].clientY;
    setPull(dy > 0 ? dy / TOUCH_THRESHOLD : 0, true);
  }, { passive: true, signal });

  const endTouch = (e) => {
    if (!touchArmed) return;
    touchArmed = false;
    const triggered = e.type === 'touchend' && pull >= 1;
    resetPull();
    if (triggered) {
      loadNext({ isAuto: true, isKeyboard: false });
    }
  };
  window.addEventListener('touchend', endTouch, { passive: true, signal });
  window.addEventListener('touchcancel', endTouch, { passive: true, signal });

  window.addEventListener('keydown', (e) => {
    if (!canPull()) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (
      e.target instanceof Element &&
      (e.target.closest('input, textarea, select, [contenteditable]') || nextLink.contains(e.target))
    ) {
      return;
    }
    if (e.key === 'PageDown' || e.key === 'ArrowDown' || (e.key === ' ' && !e.shiftKey)) {
      resetPull();
      loadNext({ isAuto: true, isKeyboard: true });
    }
  }, { signal });

  async function loadNext({ isAuto, isKeyboard }) {
    if (loading || finished) return;

    const nextUrl = nextLink.href;
    const parsedUrl = new URL(nextUrl, location.href);
    if (parsedUrl.origin !== location.origin) {
      location.href = nextUrl;
      return;
    }
    const nextRelUrl = parsedUrl.pathname + parsedUrl.search;

    loading = true;
    pager.dataset.loading = '';
    nextLink.setAttribute('aria-busy', 'true');
    nextLink.dataset.state = 'loading';
    if (loadingLabel) {
      labelEl.textContent = loadingLabel;
    }

    try {
      const res = await fetch(nextUrl, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');

      const newEntries = doc.querySelectorAll('.post-list .post-entry');
      if (!newEntries.length) {
        throw new Error('No entries');
      }

      syncKatexStylesheet(doc);

      const nextPageNum = extractPageNumber(parsedUrl.pathname) || (currentPage + 1);
      currentPage = nextPageNum;

      const batch = document.createElement('div');
      batch.className = 'post-page-batch';
      batch.dataset.page = String(nextPageNum);

      if (pageLabelTpl) {
        const marker = document.createElement('div');
        marker.className = 'post-page-marker';
        const label = document.createElement('span');
        label.textContent = pageLabelTpl.replace('{page}', String(nextPageNum));
        marker.append(label);
        batch.append(marker);
      }

      for (const entry of newEntries) {
        const imported = document.importNode(entry, true);
        entryUrl.set(imported, nextRelUrl);
        urlObserver.observe(imported);
        batch.append(imported);
      }

      pager.before(batch);
      pagerVisible = false;
      pagerObserver.unobserve(pager);
      pagerObserver.observe(pager);
      document.dispatchEvent(new CustomEvent(CONTENT_APPENDED_EVENT, { detail: { root: batch } }));
      syncMermaidScripts(doc, batch);

      const fetchedNext = doc.querySelector('.pager a.page-next');
      if (fetchedNext) {
        nextLink.setAttribute('href', fetchedNext.getAttribute('href'));
        restoreButton();
      } else {
        finished = true;
        pagerObserver.disconnect();
        gestureController.abort();
        pager.remove();
      }

      if (loadedAnnounceTpl) {
        announce(
          loadedAnnounceTpl
            .replace('{page}', String(nextPageNum))
            .replace('{count}', String(newEntries.length)),
        );
      }

      if (isKeyboard) {
        batch.querySelector('.post-title a')?.focus();
      }
    } catch {
      if (isAuto) {
        restoreButton();
      } else {
        location.href = nextUrl;
      }
    } finally {
      loading = false;
    }
  }

  nextLink.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    e.preventDefault();
    resetPull();
    loadNext({ isAuto: false, isKeyboard: e.detail === 0 });
  });
}
