// Copyright 2025 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// Progressive-enhancement "Expand all | Collapse all" controls for articles
// with at least two content <details> disclosures. Mounts:
// 1. A compact bar right below the article header/meta so readers see up front
//    how many collapsible sections exist and can expand all before reading.
// 2. A separate card below the sticky TOC on wide screens (visually detached
//    from the TOC so it is never mistaken for collapsing the TOC itself).
// Uses aria-disabled (keeping keyboard focus intact when a button reaches its
// limit) and stays in sync with manual toggles on individual disclosures.

export function initDetailsToggle() {
  const article = document.querySelector('article.post');
  if (!article) return;

  const disclosures = Array.from(
    article.querySelectorAll('details:not(.code-vars-details)')
  );
  if (disclosures.length < 2) return;

  const ds = document.body.dataset;
  const labelText = ds.disclosuresLabel || 'Collapsible sections';
  const expandLabel = ds.expandAllDetails || 'Expand all';
  const collapseLabel = ds.collapseAllDetails || 'Collapse all';
  const total = disclosures.length;

  const expandBtns = [];
  const collapseBtns = [];
  const countBadges = [];

  const setAll = (open) => {
    for (const d of disclosures) {
      d.open = open;
    }
    sync();
  };

  const sync = () => {
    let openCount = 0;
    for (const d of disclosures) {
      if (d.open) openCount += 1;
    }
    const allOpen = openCount === total;
    const allClosed = openCount === 0;
    const badgeText = `${openCount}/${total}`;
    for (const b of countBadges) b.textContent = badgeText;
    for (const btn of expandBtns) btn.setAttribute('aria-disabled', String(allOpen));
    for (const btn of collapseBtns) btn.setAttribute('aria-disabled', String(allClosed));
  };

  const buildControl = (className, idSuffix, announceLive) => {
    const labelId = `details-bar-label-${idSuffix}`;
    const wrap = document.createElement('div');
    wrap.className = className;
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-labelledby', labelId);

    const head = document.createElement('span');
    head.className = 'details-bar-label';
    const title = document.createElement('span');
    title.id = labelId;
    title.textContent = labelText;
    const badge = document.createElement('span');
    badge.className = 'details-bar-count';
    if (announceLive) {
      badge.setAttribute('aria-live', 'polite');
      badge.setAttribute('aria-atomic', 'true');
    }
    countBadges.push(badge);
    head.append(title, badge);

    const actions = document.createElement('span');
    actions.className = 'details-bar-actions';

    const makeAction = (label, openState, bucket) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'details-toggle-btn';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        if (btn.getAttribute('aria-disabled') === 'true') return;
        setAll(openState);
      });
      bucket.push(btn);
      return btn;
    };

    const sep = document.createElement('span');
    sep.className = 'details-bar-sep';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = '|';

    actions.append(
      makeAction(expandLabel, true, expandBtns),
      sep,
      makeAction(collapseLabel, false, collapseBtns)
    );
    wrap.append(head, actions);
    return wrap;
  };

  // 1. Top of article, immediately below .meta (or h1 if .meta is absent)
  const anchor = article.querySelector(':scope > .meta') || article.querySelector(':scope > h1');
  if (anchor) {
    anchor.after(buildControl('details-bar', 'top', true));
  }

  // 2. Separate card below #tableOfContents inside sticky #tocWrapper
  const tocWrapper = document.getElementById('tocWrapper');
  if (tocWrapper && document.getElementById('tableOfContents')) {
    tocWrapper.append(buildControl('toc-details-card', 'toc', false));
  }

  sync();
  // Native <details> fires a non-bubbling `toggle` event; capture it once on
  // the article so both controls reflect individual open/close clicks.
  article.addEventListener('toggle', (e) => {
    if (e.target instanceof HTMLDetailsElement && !e.target.classList.contains('code-vars-details')) {
      sync();
    }
  }, true);
}
