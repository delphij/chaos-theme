// Script for the page feed.xsl renders: parses entry HTML that the XSLT
// engine left as text, trims dead Tab stops from code blocks that do not
// scroll, and copies the feed address to the clipboard.
//
// Executed as a template (resources.ExecuteAsTemplate) for the localised
// strings, then minified and inlined into an XML document inside a CDATA
// section -- so nothing here may contain the string that would close one.

// The feed carries entry bodies as escaped HTML, and the stylesheet emits them
// with disable-output-escaping. libxslt (Chrome, Safari) and polyxslt honour
// that; Firefox's XSLT engine builds the result tree directly and cannot, so
// the markup arrives as a text node (Mozilla bug 98168). An element holding
// only text is re-parsed as HTML -- the same trust the stylesheet already
// grants the feed -- and where the markup was honoured this finds nothing.
(() => {
  for (const el of document.querySelectorAll('[data-feed-html]')) {
    if (el.childElementCount === 0 && el.textContent.trim() !== '') {
      el.innerHTML = el.textContent;
    }
  }
})();

// Same keyboard-scrollability rule as modules/code-copy.js, which explains
// it: Chroma puts tabindex="0" on every code <pre> so Safari keyboard users
// can scroll wide blocks, and here any block whose lines fit loses tabindex,
// role="region", and aria-label together (stashing aria-label in
// dataset.regionLabel so a roleless <pre> never keeps an orphaned label); a
// focused <pre> keeps them until it is left. A copy rather than an import,
// since this file is inlined as a template, not bundled. Runs after the
// [data-feed-html] pass above so Firefox's parsed markup is in place.
(() => {
  const scrollers = [];
  // One shared handler, so repeated calls while a <pre> is focused register
  // it once.
  const syncOnBlur = (e) => syncTabStop(e.currentTarget);
  const syncTabStop = (pre) => {
    if (pre.scrollWidth > pre.clientWidth) {
      pre.tabIndex = 0;
      const label = pre.dataset.regionLabel || pre.getAttribute('aria-label');
      if (label) {
        pre.setAttribute('role', 'region');
        if (!pre.hasAttribute('aria-label')) pre.setAttribute('aria-label', label);
      }
    } else if (document.activeElement === pre) {
      pre.addEventListener('blur', syncOnBlur, { once: true });
    } else {
      pre.removeAttribute('tabindex');
      if (pre.getAttribute('role') === 'region') {
        const label = pre.getAttribute('aria-label');
        if (label) pre.dataset.regionLabel = label;
        pre.removeAttribute('role');
        pre.removeAttribute('aria-label');
      }
    }
  };
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) syncTabStop(entry.target);
  });

  for (const block of document.querySelectorAll('.feed-entry-content .highlight')) {
    const scroller = block.querySelector('.lntable .lntd:last-child pre') || block.querySelector('pre');
    for (const pre of block.querySelectorAll('pre[tabindex]')) {
      if (pre !== scroller) pre.removeAttribute('tabindex');
    }
    if (scroller) {
      scrollers.push(scroller);
      observer.observe(scroller);
    }
  }
  if (scrollers.length > 0) {
    document.fonts.ready.then(() => {
      for (const scroller of scrollers) syncTabStop(scroller);
    });
  }
})();

(() => {
  const box = document.getElementById('feedUrlCopy');
  const value = document.getElementById('feedUrlValue');
  const hint = document.getElementById('feedUrlHint');
  const status = document.getElementById('feedCopyStatus');
  if (!box || !value || !hint) return;

  const copyLabel = {{ T "copyFeedUrl" | jsonify }};
  const copiedLabel = {{ T "copiedCode" | jsonify }};
  const failedLabel = {{ T "feedUrlCopyFailed" | jsonify }};
  let resetTimer;
  let announceTimer;

  const report = (ok) => {
    const msg = ok ? copiedLabel : failedLabel;
    hint.textContent = msg;
    box.classList.toggle('copied', ok);
    box.classList.toggle('failed', !ok);
    if (status) {
      clearTimeout(announceTimer);
      status.textContent = '';
      announceTimer = setTimeout(() => {
        status.textContent = msg;
      }, 50);
    }
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      hint.textContent = copyLabel;
      box.classList.remove('copied');
      box.classList.remove('failed');
      if (status) status.textContent = '';
    }, 2000);
  };

  box.addEventListener('click', () => {
    // navigator.clipboard alone: document.execCommand is deprecated, and the
    // textarea fallback that used it was a second copy of what main.js also
    // carried. Outside a secure context clipboard is undefined and the
    // property access throws, so the try covers that as well as a rejected
    // write -- and the page now says so rather than appearing to do nothing.
    try {
      navigator.clipboard.writeText(value.textContent.trim()).then(() => {
        report(true);
      }).catch(() => {
        report(false);
      });
    } catch {
      report(false);
    }
  });
})();
