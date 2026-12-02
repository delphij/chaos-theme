// Copyright 2026 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.

/**
 * Lock text selection to a single language column when a pointer drag starts
 * inside a `dl.bilingual` cell (`dt` or `dd` for standalone parallel text;
 * odd `primary` or even `ref` `dd` for `dl.dialogue.bilingual`), preventing
 * browsers from interleaving left and right columns in DOM order. Starting a
 * selection outside `dl.bilingual` (or on a dialogue `<dt>` speaker label),
 * holding Alt/Option, or pressing Ctrl/Cmd+A clears the lock so both languages
 * can be selected together.
 */
export function initBilingualSelect() {
  const lists = document.querySelectorAll('dl.bilingual');
  if (!lists.length) return;

  const setCol = (col) => {
    for (const dl of lists) {
      if (col) {
        dl.dataset.selectCol = col;
      } else {
        delete dl.dataset.selectCol;
      }
    }
  };

  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.altKey) {
      setCol('');
      return;
    }
    const target = e.target instanceof Element ? e.target : null;
    const cell = target?.closest('dl.bilingual > dt, dl.bilingual > dd');
    const dl = cell?.parentElement;
    // Stacked (narrow viewport) lists read in DOM order, so a selection
    // there cannot interleave the columns; locking would only get in the way.
    const sideBySide = dl && getComputedStyle(dl).display === 'grid';
    if (!sideBySide) {
      setCol('');
      return;
    }
    if (dl.classList.contains('dialogue')) {
      if (cell.tagName === 'DT') {
        setCol('');
      } else {
        let ddIndex = 0;
        for (let el = dl.firstElementChild; el; el = el.nextElementSibling) {
          if (el.tagName === 'DD') ddIndex++;
          if (el === cell) break;
        }
        setCol(ddIndex % 2 === 1 ? 'primary' : 'ref');
      }
    } else {
      setCol(cell.tagName.toLowerCase());
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      setCol('');
    }
  });
}
