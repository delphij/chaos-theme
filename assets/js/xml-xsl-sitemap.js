// Type filters, column sorting and the visible-count readout of the page
// sitemap.xsl renders.
//
// Minified and inlined into an XML document inside a CDATA section -- so
// nothing here may contain the string that would close one.

(() => {
  const activeTypes = {
    post: true,
    category: true,
    tag: true,
    page: true
  };
  let currentSort = { col: 'time', dir: 'desc' };

  const tbody = document.getElementById('sitemapTbody');
  const rows = Array.from(tbody.querySelectorAll('tr[data-type]'));
  const emptyRow = document.getElementById('emptyRow');
  const visibleCountEl = document.getElementById('visibleCount');
  const pills = Array.from(document.querySelectorAll('.stat-pill'));
  const thPath = document.getElementById('thPath');
  const thTime = document.getElementById('thTime');
  const headers = [
    { col: 'path', th: thPath, btn: thPath?.querySelector('.sort-btn'), icon: document.getElementById('iconPath') },
    { col: 'time', th: thTime, btn: thTime?.querySelector('.sort-btn'), icon: document.getElementById('iconTime') }
  ];

  // 1. Toggle & filter logic
  const updateVisibility = () => {
    let visible = 0;

    for (const row of rows) {
      const shown = Boolean(activeTypes[row.getAttribute('data-type')]);
      row.classList.toggle('is-hidden', !shown);
      if (shown) visible++;
    }

    for (const pill of pills) {
      const active = Boolean(activeTypes[pill.getAttribute('data-filter')]);
      pill.setAttribute('aria-pressed', active ? 'true' : 'false');
    }

    if (emptyRow) {
      emptyRow.classList.toggle('is-hidden', visible > 0);
    }

    if (visibleCountEl) {
      visibleCountEl.textContent = visible;
    }
  };

  const toggleType = (type) => {
    if (Object.hasOwn(activeTypes, type)) {
      activeTypes[type] = !activeTypes[type];
      updateVisibility();
    }
  };

  const isolateType = (type) => {
    // Check if only this type is active
    const onlyThisActive = activeTypes[type] && Object.keys(activeTypes).every((k) => (
      k === type ? activeTypes[k] : !activeTypes[k]
    ));

    for (const k of Object.keys(activeTypes)) {
      activeTypes[k] = onlyThisActive || k === type;
    }
    updateVisibility();
  };

  // Bind filter pills click (toggles this category)
  for (const pill of pills) {
    pill.addEventListener('click', () => {
      toggleType(pill.getAttribute('data-filter'));
    });
  }

  // Bind in-table type badges click (isolates to this category)
  tbody.addEventListener('click', (e) => {
    const badge = e.target.closest('.type-badge');
    const filterType = badge?.getAttribute('data-filter-type');
    if (filterType) isolateType(filterType);
  });

  // 2. Sorting logic
  const sortTable = (col) => {
    const newDir = currentSort.col === col
      ? (currentSort.dir === 'asc' ? 'desc' : 'asc')
      : (col === 'time' ? 'desc' : 'asc');
    currentSort = { col, dir: newDir };

    rows.sort((a, b) => {
      let res;
      if (col === 'time') {
        // UTC timestamps, so string order is time order. Ties keep the
        // order the stylesheet gave them in both directions: posts first.
        const timeA = a.getAttribute('data-time') || '';
        const timeB = b.getAttribute('data-time') || '';
        res = timeA < timeB ? -1 : (timeA > timeB ? 1 : 0);
        if (res !== 0) {
          return newDir === 'asc' ? res : -res;
        }
        return a.getAttribute('data-order') - b.getAttribute('data-order');
      }
      const valA = a.getAttribute(`data-${col}`) || '';
      const valB = b.getAttribute(`data-${col}`) || '';
      res = valA.localeCompare(valB, undefined, { numeric: true, sensitivity: 'base' });
      return newDir === 'asc' ? res : -res;
    });

    // Re-attach sorted rows (keep emptyRow at bottom)
    tbody.append(...rows, ...(emptyRow ? [emptyRow] : []));

    // Update Header indicators
    for (const h of headers) {
      const on = h.col === col;
      h.th.setAttribute('aria-sort', on ? (newDir === 'asc' ? 'ascending' : 'descending') : 'none');
      h.icon.textContent = on ? (newDir === 'asc' ? '↑' : '↓') : '↕';
    }
  };

  // Bind table header buttons
  for (const h of headers) {
    h.btn?.addEventListener('click', () => sortTable(h.col));
  }
})();
