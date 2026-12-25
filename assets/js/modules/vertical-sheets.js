// Automatic multi-sheet pagination for `.vertical` CJK blocks.
//
// When a vertical-rl block exceeds the available width (or an explicit
// `data-cols` column cap), split its content into vertically stacked
// `.vertical` sheets inside a `.vertical-book` wrapper so long classical
// passages read like sequential pages without horizontal scrollbars.
// Re-paginates smoothly on container resize; degrades cleanly to a single
// scrollable block when JS is unavailable.

// Measure the actual rendered pixel pitch of a single vertical-rl column using
// a hidden `white-space: nowrap` clone of a body paragraph's text. Keeping the
// full text length ensures Blink's TextAutosizer (as well as Android WeChat
// `setTextZoom`, iOS WeChat `-webkit-text-size-adjust`, and Vivo font scaling)
// applies identically, while `white-space: nowrap` guarantees exactly one
// column—avoiding `Range.getClientRects()` quirks in WebKit vertical-rl.
function measureRenderedColumnPitch(sheet) {
  const lh = parseFloat(getComputedStyle(sheet).lineHeight) || 0;
  const sample = Array.from(sheet.children).find(
    (c) => c.nodeName === 'P' && !c.classList.contains('v-title') && !c.classList.contains('quote-by')
  ) || sheet.querySelector('p');
  if (!sample) return lh;

  const probe = document.createElement('p');
  probe.textContent = sample.textContent || '\u4e00';
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;white-space:nowrap;';
  sheet.appendChild(probe);
  const w = probe.getBoundingClientRect().width;
  probe.remove();
  // Only adopt probe width when a mobile WebView TextAutosizer inflates
  // columns past CSS line-height; never let a collapsed or print-fragmented
  // probe shrink the column pitch below CSS line-height.
  return w > lh + 0.5 ? w : lh;
}

const TAITOU_ADJ_CLASSES = [
  'taitou-step-down-l',
  'taitou-step-up-r',
  'taitou-step-up-l',
  'taitou-merge-l',
  'taitou-merge-r',
];

function markAdjacentTaitou(sheet, colW) {
  const ps = Array.from(sheet.children).filter((el) => el.nodeName === 'P');
  for (const p of ps) p.classList.remove(...TAITOU_ADJ_CLASSES);
  if (!sheet.classList.contains('ruled') || colW <= 0) return;

  const taitouLevel = (p) =>
    p.classList.contains('taitou-2') ? 2 : p.classList.contains('taitou-1') ? 1 : 0;

  for (let i = 0; i < ps.length - 1; i++) {
    const p1 = ps[i];
    const p2 = ps[i + 1];
    const l1 = taitouLevel(p1);
    const l2 = taitouLevel(p2);
    if (!l1 || !l2) continue;
    // Two raised columns are visually adjacent only when the preceding (right-hand)
    // paragraph occupies a single column; a wrapped multi-column paragraph puts
    // normal continuation columns between its raised first column and `p2`.
    if (p1.getBoundingClientRect().width > colW * 1.25) continue;
    if (l1 > l2) {
      p2.classList.add('taitou-step-down-l');
    } else if (l1 < l2) {
      p1.classList.add('taitou-step-up-r');
      p2.classList.add('taitou-step-up-l');
    } else {
      p1.classList.add('taitou-merge-l');
      p2.classList.add('taitou-merge-r');
    }
  }
}

function syncPrintGrid(sheet, cols) {
  const existing = sheet.querySelector(':scope > svg.vertical-print-grid');
  if (existing) existing.remove();
  sheet.classList.remove('has-print-grid');
  if (!sheet.classList.contains('ruled') || cols < 1) return;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'vertical-print-grid');
  svg.setAttribute('aria-hidden', 'true');
  for (let i = 1; i < cols; i++) {
    const pct = `${(100 - (i * 100) / cols).toFixed(4)}%`;
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', pct);
    line.setAttribute('y1', '0');
    line.setAttribute('x2', pct);
    line.setAttribute('y2', '100%');
    svg.appendChild(line);
  }
  sheet.appendChild(svg);
  sheet.classList.add('has-print-grid');
}

function decorateSheet(sheet, colPx, fixedCols = 0) {
  const cs = getComputedStyle(sheet);
  const colW = colPx || parseFloat(cs.lineHeight) || 1;
  const cols = fixedCols > 0
    ? fixedCols
    : Math.max(1, Math.round((sheet.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) / colW));
  syncPrintGrid(sheet, cols);
  markAdjacentTaitou(sheet, colW);
}

function getSheetBudget(el, availWidth, colPx) {
  const cs = getComputedStyle(el);
  const colW = colPx || parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 2.3;
  const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  const explicitCols = parseInt(el.dataset.cols || '', 10);
  const maxCols = Math.max(1, Math.floor((availWidth - padX) / colW));
  const cols = explicitCols > 0 ? Math.min(explicitCols, maxCols) : maxCols;
  const px = Math.min(availWidth, Math.ceil(cols * colW + padX));
  const fontSize = parseFloat(cs.fontSize) || 20;
  const em = (cols * colW + padX) / fontSize;
  return { px, em, cols };
}

function toChineseNum(n) {
  const digits = [
    '', '\u4e00', '\u4e8c', '\u4e09', '\u56db',
    '\u4e94', '\u516d', '\u4e03', '\u516b', '\u4e5d',
  ];
  if (n < 10) return digits[n] || String(n);
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    return `${tens === 1 ? '' : digits[tens]}\u5341${digits[ones]}`;
  }
  return String(n);
}

function makeSheet(template, maxW, hasColCap, pitchEm) {
  const sheet = template.cloneNode(false);
  if (pitchEm > 0) {
    sheet.style.setProperty('--vertical-rule-pitch', `${pitchEm.toFixed(5)}em`);
  }
  if (hasColCap) {
    sheet.style.width = `${maxW}px`;
  } else {
    sheet.style.maxWidth = `${maxW}px`;
  }
  return sheet;
}

const NO_START = /^[，。！？；：、」』）》”’…—]/;
const NO_END = /[「『（《“‘]$/;
const CLAUSE_END = /[，。！？；：、」』）》]/;

function overflows(sheet, maxW) {
  const limit = Math.min(sheet.clientWidth, maxW);
  if (sheet.scrollWidth > limit) return true;
  const last = sheet.lastElementChild;
  if (!last) return false;
  // Cache each sheet's content-box left edge once to avoid calling
  // getComputedStyle inside every binary-search iteration.
  if (sheet._contentLeft === undefined) {
    const padLeft = parseFloat(getComputedStyle(sheet).paddingLeft) || 0;
    sheet._contentLeft = sheet.getBoundingClientRect().left + padLeft - 0.5;
  }
  // In vertical-rl, columns grow right-to-left; Blink/WebKit omit block-end
  // padding-left from scrollWidth, so check the leftmost child against the
  // content-box left edge directly.
  return last.getBoundingClientRect().left < sheet._contentLeft;
}

// Adjust a character split index `lo` to respect CJK kinsoku (no orphan
// closing punctuation at the top of the next sheet, no dangling opening
// bracket at the bottom of the current sheet) and avoid amputating a very
// short trailing clause (e.g. "？无" | "有也。") right after punctuation.
function adjustSplitIndex(rest, lo) {
  let idx = lo;
  // Pull back if the next sheet would start with closing punctuation.
  while (idx > 1 && NO_START.test(rest.slice(idx))) {
    idx -= 1;
  }
  // Pull back if the current sheet would end with an opening quote/bracket.
  while (idx > 1 && NO_END.test(rest.slice(0, idx))) {
    idx -= 1;
  }
  // If a tiny tail (<= 4 chars) is left and a clause punctuation sits 1–3 chars
  // before `idx`, break cleanly after that punctuation instead of mid-phrase.
  const tail = rest.slice(idx);
  if (tail.length > 0 && tail.length <= 4) {
    for (let back = 1; back <= 3 && idx - back > 0; back++) {
      if (CLAUSE_END.test(rest[idx - back - 1])) {
        idx -= back;
        break;
      }
    }
  }
  return idx;
}

// Split a single <p> across sheets at safe inline boundaries (never cutting
// inside <ruby>, <sup>, <span class="jiazhu">, or <span class="v-bind">, while
// splitting long <em> spans such as `.em-circle` / `.em-dot` across sheets so
// narrow viewports never leave awkward blank columns at the end of a sheet).
function splitParagraph(p, sheet, makeNextSheet, maxW) {
  let curSheet = sheet;
  let curP = p.cloneNode(false);
  curSheet.appendChild(curP);

  const moveParagraphToFreshSheet = () => {
    curSheet.removeChild(curP);
    curSheet = makeNextSheet();
    curSheet.appendChild(curP);
  };

  const openContinuation = (wrapperTemplate) => {
    curSheet = makeNextSheet();
    curP = p.cloneNode(false);
    curP.classList.remove('taitou-1', 'taitou-2');
    curSheet.appendChild(curP);
    if (wrapperTemplate) {
      const w = wrapperTemplate.cloneNode(false);
      curP.appendChild(w);
      return w;
    }
    return curP;
  };

  const flowNodes = (nodes, wrapperTemplate) => {
    let target = curP;
    if (wrapperTemplate) {
      target = wrapperTemplate.cloneNode(false);
      curP.appendChild(target);
    }

    const stepToNextSheet = () => {
      if (wrapperTemplate && target.childNodes.length === 0) {
        curP.removeChild(target);
      }
      target = openContinuation(wrapperTemplate);
    };

    for (const node of nodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        let rest = node.textContent || '';
        while (rest.length > 0) {
          const probe = document.createTextNode(rest);
          target.appendChild(probe);
          if (!overflows(curSheet, maxW)) {
            rest = '';
            break;
          }
          target.removeChild(probe);

          // Binary search longest prefix that fits in `curSheet`.
          let lo = 0;
          let hi = rest.length;
          while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2);
            const t = document.createTextNode(rest.slice(0, mid));
            target.appendChild(t);
            const fits = !overflows(curSheet, maxW);
            target.removeChild(t);
            if (fits) {
              lo = mid;
            } else {
              hi = mid - 1;
            }
          }

          if (lo === 0) {
            const pEmpty = curP.childNodes.length === 0
              || (wrapperTemplate && curP.childNodes.length === 1 && target.childNodes.length === 0);
            if (pEmpty) {
              if (curSheet.childNodes.length > 1) {
                // Current sheet has no room left for a new column: move the
                // whole empty paragraph onto the next sheet before retrying.
                moveParagraphToFreshSheet();
              } else {
                // Even one char overflows an ultra-narrow container; force progress.
                target.appendChild(document.createTextNode(rest.slice(0, 1)));
                rest = rest.slice(1);
              }
            } else {
              stepToNextSheet();
            }
          } else {
            const cut = adjustSplitIndex(rest, lo);
            target.appendChild(document.createTextNode(rest.slice(0, cut)));
            rest = rest.slice(cut);
            if (rest.length > 0) {
              stepToNextSheet();
            }
          }
        }
      } else {
        const clone = node.cloneNode(true);
        target.appendChild(clone);
        if (overflows(curSheet, maxW)) {
          // Split overflowing <em> (e.g. long `.em-circle` / `.em-dot` runs)
          // or targeted `.v-note-target` spans across sheets instead of kicking
          // the entire phrase to the next sheet.
          if (
            !wrapperTemplate &&
            node.nodeType === Node.ELEMENT_NODE &&
            (node.nodeName === 'EM' || node.classList.contains('v-note-target')) &&
            node.childNodes.length > 0
          ) {
            target.removeChild(clone);
            flowNodes(Array.from(node.childNodes), node);
            target = curP;
            continue;
          }
          const hasPrior = curP.childNodes.length > 1
            || (wrapperTemplate && target.childNodes.length > 1);
          if (hasPrior) {
            target.removeChild(clone);
            // Never orphan a footnote <sup> at the start of the next sheet:
            // carry its preceding character (and any Word Joiner) across with it.
            let carry = '';
            if (clone.nodeName === 'SUP' && target.lastChild && target.lastChild.nodeType === Node.TEXT_NODE) {
              const prev = target.lastChild.textContent || '';
              const m = prev.match(/([^\u2060]\u2060*)$/);
              if (m && prev.length > m[1].length) {
                target.lastChild.textContent = prev.slice(0, -m[1].length);
                carry = m[1];
              }
            }
            stepToNextSheet();
            if (carry) {
              target.appendChild(document.createTextNode(carry));
            }
            target.appendChild(clone);
          } else if (curSheet.childNodes.length > 1) {
            moveParagraphToFreshSheet();
          }
        }
      }
    }

    if (wrapperTemplate && target.childNodes.length === 0) {
      curP.removeChild(target);
    }
  };

  flowNodes(Array.from(p.childNodes), null);
  return curSheet;
}

// Avoid leaving a trailing `.quote-by` attribution alone on the final sheet
// ("orphan attribution sheet"). Pull either a short preceding paragraph
// (such as a date line) or the final column of a multi-column paragraph onto
// the last sheet ahead of `.quote-by`, keeping CJK kinsoku intact.
function rescueOrphanAttribution(sheets, maxW, colPx) {
  if (sheets.length < 2 || colPx <= 0) return;
  const last = sheets[sheets.length - 1];
  const prev = sheets[sheets.length - 2];
  if (last.children.length !== 1 || !last.firstElementChild.classList.contains('quote-by')) return;

  const quoteBy = last.firstElementChild;
  const prevLast = prev.lastElementChild;
  if (!prevLast || prevLast.nodeName !== 'P' || prevLast.classList.contains('v-title')) return;

  const prevW = prevLast.getBoundingClientRect().width;
  // Case 1: Move a short trailing paragraph (<= 2 columns) whole when the
  // previous sheet still keeps at least one other block.
  if (prev.children.length > 1 && prevW <= colPx * 2.25) {
    last.insertBefore(prevLast, quoteBy);
    if (!overflows(last, maxW)) return;
    prev.appendChild(prevLast);
  }

  // Case 2: Pull the trailing column from a multi-column paragraph onto the
  // last sheet ahead of `.quote-by`.
  if (prevW <= colPx * 1.25) return;
  const tailNode = prevLast.lastChild;
  if (!tailNode || tailNode.nodeType !== Node.TEXT_NODE) return;
  const text = tailNode.textContent || '';
  if (text.length < 2) return;

  const targetW = prevW - colPx * 0.5;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    tailNode.textContent = text.slice(0, mid);
    if (prevLast.getBoundingClientRect().width <= targetW) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  tailNode.textContent = text;

  if (lo <= 0 || lo >= text.length) return;
  const cut = adjustSplitIndex(text, lo);
  if (cut <= 0 || cut >= text.length) return;

  const cont = prevLast.cloneNode(false);
  cont.classList.remove('taitou-1', 'taitou-2');
  cont.appendChild(document.createTextNode(text.slice(cut)));
  tailNode.textContent = text.slice(0, cut);
  last.insertBefore(cont, quoteBy);
  if (overflows(last, maxW)) {
    last.removeChild(cont);
    tailNode.textContent = text;
  }
}

// Convert an overflowing right-gutter side note (`.pangpi`) into an inline
// double-column vermilion note (`.jiazhu.jiazhu-pangpi`) so ultra-long notes
// flow with the main text instead of crossing column rules or colliding with
// neighboring columns.
function demotePangpiToJiazhu(pangpiEl) {
  const textEl = pangpiEl.querySelector('.pangpi-text');
  if (!textEl) return;
  const chars = Array.from(textEl.textContent || '');
  const noLeadPunct = /^[，。、；：！？）》」』】〉》.,;:!?)]/;
  let rightStr = textEl.textContent || '';
  let leftStr = '';
  if (chars.length > 2) {
    let half = Math.floor((chars.length + 1) / 2);
    for (let i = 0; i < 3; i++) {
      const left = chars.slice(half).join('');
      if (left.length > 1 && noLeadPunct.test(left)) half++;
    }
    rightStr = chars.slice(0, half).join('');
    leftStr = chars.slice(half).join('');
  }

  pangpiEl.className = 'jiazhu jiazhu-pangpi';
  pangpiEl.replaceChildren();
  const rp1 = document.createElement('span');
  rp1.className = 'jiazhu-rp';
  rp1.textContent = '（';
  const col1 = document.createElement('span');
  col1.className = 'jiazhu-col';
  col1.textContent = rightStr;
  const rp2 = document.createElement('span');
  rp2.className = 'jiazhu-rp';
  rp2.textContent = '）';
  pangpiEl.append(rp1, col1);
  if (leftStr) {
    const col2 = document.createElement('span');
    col2.className = 'jiazhu-col';
    col2.textContent = leftStr;
    pangpiEl.append(col2);
  }
  pangpiEl.append(rp2);
}

// Keep interlinear side commentary (`.pangpi-text`) inside the sheet's
// vertical content bounds, prevent consecutive notes in the same column from
// overlapping, and report any side note whose wrapped width still exceeds the
// gutter so `layoutBook()` can demote it to inline `.jiazhu.jiazhu-pangpi`.
function placeSideNotes(sheet) {
  const notes = Array.from(sheet.querySelectorAll('.pangpi-text'));
  if (!notes.length) return [];

  const cs = getComputedStyle(sheet);
  const fontSize = parseFloat(cs.fontSize) || 20;
  const colW = parseFloat(cs.lineHeight) || fontSize * 2.75;
  const rect = sheet.getBoundingClientRect();
  const minTop = rect.top + parseFloat(cs.paddingTop);
  const maxBot = rect.bottom - parseFloat(cs.paddingBottom);

  for (const el of notes) {
    el.style.removeProperty('transform');
  }

  // Group side notes by column.
  const cols = [];
  for (const el of notes) {
    const r = el.getBoundingClientRect();
    const cx = (r.left + r.right) / 2;
    let col = cols.find((c) => Math.abs(c.cx - cx) < colW * 0.45);
    if (!col) {
      col = { cx, items: [] };
      cols.push(col);
    }
    col.items.push({ el, left: r.left, top: r.top, height: r.height });
  }

  // Right-side inner-track items (ruby glosses and circle/dot emphasis) that a
  // side note should step outward past only when their vertical spans overlap.
  const rightTracks = Array.from(sheet.querySelectorAll('ruby, .em-circle, .em-dot'))
    .map((el) => el.getBoundingClientRect());
  const stepOutPx = Math.round(fontSize * 0.46);

  const gap = 6;
  const availH = Math.max(0, maxBot - minTop);
  const overflowIds = [];
  for (const col of cols) {
    col.items.sort((a, b) => a.top - b.top);
    const totalH =
      col.items.reduce((sum, it) => sum + it.height, 0) + gap * (col.items.length - 1);
    if (availH > 0 && totalH > availH) {
      // Side notes in this column exceed the sheet height at full legible
      // font size; demote the longest note to inline `.jiazhu.jiazhu-pangpi`
      // and re-paginate rather than shrinking brush text below readable size.
      let longest = null;
      for (const it of col.items) {
        const id = it.el.parentElement?.dataset?.pangpiId;
        const len = (it.el.textContent || '').length;
        if (id != null && (!longest || len > longest.len)) {
          longest = { id, len };
        }
      }
      if (longest) {
        overflowIds.push(longest.id);
      }
    }
    // A targeted note (`[target]{((note))}`) starts level with its phrase in
    // this column; any other pulls up at most 1em above the glyph it follows.
    const phraseTop = (it) => {
      const id = it.el.parentElement?.dataset.noteFor;
      let top = Infinity;
      if (!id) return top;
      for (const phrase of sheet.querySelectorAll(`.v-note-target[data-note-id="${CSS.escape(id)}"]`)) {
        for (const r of phrase.getClientRects()) {
          if (Math.abs((r.left + r.right) / 2 - col.cx) < colW * 0.65) top = Math.min(top, r.top);
        }
      }
      return top;
    };
    const placed = col.items.map((it) => {
      const top = phraseTop(it);
      const anchor = Number.isFinite(top) ? top : it.top - Math.min(fontSize, it.height);
      return { ...it, y: Math.max(minTop, Math.min(anchor, maxBot - it.height)) };
    });
    // Forward pass: push down if colliding with the previous note.
    for (let i = 1; i < placed.length; i++) {
      const prevBot = placed[i - 1].y + placed[i - 1].height + gap;
      if (placed[i].y < prevBot) {
        placed[i].y = prevBot;
      }
    }
    // Backward pass: if the last note pushed past the bottom edge, pull up.
    for (let i = placed.length - 1; i >= 0; i--) {
      const limit = i === placed.length - 1 ? maxBot : placed[i + 1].y - gap;
      if (placed[i].y + placed[i].height > limit) {
        placed[i].y = Math.max(minTop, limit - placed[i].height);
      }
    }
    const pangpiFontPx = fontSize * 0.62;
    for (const it of placed) {
      const dy = it.y - it.top;
      const needsStepOut = rightTracks.some(
        (tr) =>
          it.left >= tr.left &&
          it.left <= tr.right + fontSize * 0.65 &&
          it.y + it.height > tr.top - 1 &&
          it.y < tr.bottom + 1
      );
      const dx = needsStepOut ? stepOutPx : 0;
      if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5) {
        // Express offsets in `em` (relative to `.pangpi-text`'s 0.62em font)
        // so screen-computed shifts scale proportionally if print preview
        // switches `.vertical` from 20px to 11pt without re-firing beforeprint.
        const dxEm = (dx / pangpiFontPx).toFixed(3);
        const dyEm = (dy / pangpiFontPx).toFixed(3);
        it.el.style.transform = dx !== 0 ? `translate(${dxEm}em, ${dyEm}em)` : `translateY(${dyEm}em)`;
      }
    }
  }

  return overflowIds;
}

function renderHorizontalQuote(entry) {
  const { book, stage, originalChildren } = entry;
  book.classList.remove('is-paged');
  book.classList.add('is-horizontal');
  const bq = document.createElement('blockquote');
  bq.className = 'vertical-as-quote';
  for (const child of originalChildren) {
    bq.appendChild(child.cloneNode(true));
  }
  stage.replaceChildren(bq);
}

function cloneChildrenWithDemotions(originalChildren, demotedIds) {
  return originalChildren.map((child) => {
    const clone = child.cloneNode(true);
    if (demotedIds.size) {
      for (const p of clone.querySelectorAll('.pangpi[data-pangpi-id]')) {
        if (demotedIds.has(p.dataset.pangpiId)) {
          demotePangpiToJiazhu(p);
        }
      }
    }
    return clone;
  });
}

function layoutBook(entry, isPrint = false) {
  const { book, stage, template, originalChildren, horizontal } = entry;
  if (horizontal) {
    renderHorizontalQuote(entry);
    return;
  }

  book.classList.remove('is-paged', 'is-horizontal');
  let availW = Math.floor(book.clientWidth);
  if (availW <= 0) return;

  const hasColCap = parseInt(template.dataset.cols || '', 10) > 0;
  const demotedIds = new Set();

  for (let pass = 0; pass < 8; pass++) {
    book.classList.remove('is-paged');
    const children = cloneChildrenWithDemotions(originalChildren, demotedIds);

    // Fast path: render all children in a single sheet first so we can measure
    // the actual rendered column pitch (handling WebView text-zoom / TextAutosizer
    // where `<p>` line-height may inflate independently of the container's `em`).
    const firstSheet = makeSheet(template, availW, false, 0);
    for (const child of children) {
      firstSheet.appendChild(child.cloneNode(true));
    }
    stage.replaceChildren(firstSheet);

    const colPx = isPrint
      ? (parseFloat(getComputedStyle(firstSheet).lineHeight) || 0)
      : measureRenderedColumnPitch(firstSheet);
    const fs = parseFloat(getComputedStyle(firstSheet).fontSize) || 20;
    const pitchEm = !isPrint && colPx > 0 ? colPx / fs : 0;
    if (pitchEm > 0) {
      firstSheet.style.setProperty('--vertical-rule-pitch', `${pitchEm.toFixed(5)}em`);
    } else {
      firstSheet.style.removeProperty('--vertical-rule-pitch');
    }
    // Cap print pagination to 33em (~396pt at 12pt, well inside both A4 and
    // US Letter 1-inch printable widths) so desktop-width `beforeprint` in
    // Firefox / Safari never builds overly wide sheets and Chrome never clamps
    // a wider sheet to a fractional column count.
    let sheetAvailW = availW;
    if (isPrint) {
      sheetAvailW = Math.min(availW, Math.floor(33 * fs));
    }
    const budget = getSheetBudget(firstSheet, sheetAvailW, colPx);
    const maxW = budget.px;
    const widthEm = `${budget.em.toFixed(4)}em`;
    firstSheet.style.maxWidth = `${maxW}px`;

    let nextOverflow = [];
    if (!overflows(firstSheet, maxW)) {
      firstSheet.style.removeProperty('max-width');
      decorateSheet(firstSheet, colPx);
      nextOverflow = placeSideNotes(firstSheet);
    } else {
      // Paginate across multiple stacked sheets of uniform geometry.
      // Apply `.is-paged` before measuring so every sheet has its final width and
      // fixed height during overflow checks, preventing post-layout scrollbars.
      book.classList.add('is-paged');
      const sheets = [];
      const pushSheet = () => {
        const s = makeSheet(template, maxW, hasColCap, pitchEm);
        sheets.push(s);
        stage.appendChild(s);
        return s;
      };

      stage.replaceChildren();
      let cur = pushSheet();

      for (const child of children) {
        const clone = child.cloneNode(true);
        cur.appendChild(clone);
        if (!overflows(cur, maxW)) continue;

        // Keep standalone metadata lines (title / attribution) intact on a new sheet.
        const keepIntact = clone.nodeName !== 'P'
          || clone.classList.contains('v-title')
          || clone.classList.contains('quote-by');

        if (keepIntact) {
          if (cur.childNodes.length > 1) {
            cur.removeChild(clone);
            cur = pushSheet();
            cur.appendChild(clone);
          }
          continue;
        }

        // Flow regular paragraphs continuously from the remaining columns of the
        // current sheet onto the next sheet (traditional woodblock pagination).
        cur.removeChild(clone);
        cur = splitParagraph(clone, cur, pushSheet, maxW);
      }

      if (sheets.length >= 2 && budget.cols >= 2) {
        rescueOrphanAttribution(sheets, maxW, colPx);
      }

      if (sheets.length <= 1) {
        book.classList.remove('is-paged');
      }
      for (let i = 0; i < sheets.length; i++) {
        const s = sheets[i];
        s.style.removeProperty('max-width');
        if (sheets.length > 1) {
          // Set sheet width in `em` so switching from 20px screen to 12pt print
          // scales the entire sheet proportionally with exact integer columns
          // and zero reflow even if the browser prints before re-running JS.
          s.style.width = widthEm;
          s.dataset.sheetNum = toChineseNum(i + 1);
          decorateSheet(s, colPx, budget.cols);
        } else {
          s.style.removeProperty('width');
          delete s.dataset.sheetNum;
          decorateSheet(s, colPx);
        }
        nextOverflow.push(...placeSideNotes(s));
      }
    }

    const before = demotedIds.size;
    for (const id of nextOverflow) {
      demotedIds.add(id);
    }
    if (demotedIds.size === before) {
      break;
    }
  }
}

export function initVerticalSheets() {
  const blocks = document.querySelectorAll('blockquote.vertical');
  if (!blocks.length) return;

  const toHorizontalLabel = document.body.dataset.verticalToHorizontal || 'Switch to horizontal';
  const toVerticalLabel = document.body.dataset.verticalToVertical || 'Switch to vertical';

  const entries = [];
  const syncToggleButton = (entry) => {
    entry.toggleBtn.textContent = entry.horizontal ? toVerticalLabel : toHorizontalLabel;
  };

  for (const block of blocks) {
    const template = block.cloneNode(false);
    const originalChildren = Array.from(block.children).map((c) => c.cloneNode(true));
    if (!originalChildren.length) continue;

    let pangpiSeq = 0;
    let maxTaitou = 0;
    let hasInnerTrack = false;
    for (const child of originalChildren) {
      if (child.classList.contains('taitou-2') || child.querySelector('.taitou-2')) {
        maxTaitou = 2;
      } else if (maxTaitou < 1 && (child.classList.contains('taitou-1') || child.querySelector('.taitou-1'))) {
        maxTaitou = 1;
      }
      if (!hasInnerTrack && child.querySelector('ruby, .em-circle, .em-dot')) {
        hasInnerTrack = true;
      }
      for (const p of child.querySelectorAll('.pangpi')) {
        p.dataset.pangpiId = String(pangpiSeq++);
      }
    }
    // Keep top margin (天头) and column pitch uniform across every sheet of a
    // multi-sheet book, even on sheets that contain no taitou / pangpi / ruby.
    if (maxTaitou === 2) {
      template.classList.add('has-taitou-2');
    } else if (maxTaitou === 1) {
      template.classList.add('has-taitou-1');
    }
    if (pangpiSeq > 0) {
      template.classList.add('has-pangpi');
    }
    if (hasInnerTrack) {
      template.classList.add('has-inner-track');
    }

    const book = document.createElement('div');
    book.className = 'vertical-book';

    const toolbar = document.createElement('div');
    toolbar.className = 'vertical-toolbar';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'vertical-mode-toggle';
    toolbar.appendChild(toggleBtn);

    const stage = document.createElement('div');
    stage.className = 'vertical-stage';

    book.append(toolbar, stage);
    block.replaceWith(book);

    const entry = {
      book,
      stage,
      toggleBtn,
      template,
      originalChildren,
      horizontal: false,
      lastWidth: 0,
      lastHeight: 0,
    };
    const recordSize = () => {
      entry.lastWidth = Math.floor(book.clientWidth);
      entry.lastHeight = Math.floor(book.clientHeight);
    };
    toggleBtn.addEventListener('click', () => {
      entry.horizontal = !entry.horizontal;
      syncToggleButton(entry);
      layoutBook(entry);
      recordSize();
    });
    entries.push(entry);
    syncToggleButton(entry);
    layoutBook(entry);
    recordSize();
  }

  if (!entries.length) return;

  const relayoutAll = (isPrint = false) => {
    for (const entry of entries) {
      if (entry.horizontal) continue;
      layoutBook(entry, isPrint);
      entry.lastWidth = Math.floor(entry.book.clientWidth);
      entry.lastHeight = Math.floor(entry.book.clientHeight);
    }
  };

  let fontRaf = 0;
  const scheduleFontRelayout = () => {
    if (fontRaf) return;
    fontRaf = requestAnimationFrame(() => {
      fontRaf = 0;
      relayoutAll(false);
    });
  };
  document.fonts.ready.then(scheduleFontRelayout);
  document.fonts.addEventListener('loadingdone', scheduleFontRelayout);

  const printMQ = window.matchMedia('print');
  window.addEventListener('beforeprint', () => relayoutAll(true));
  window.addEventListener('afterprint', () => relayoutAll(false));
  printMQ.addEventListener('change', (e) => relayoutAll(e.matches));

  const ro = new ResizeObserver((items) => {
    for (const item of items) {
      const entry = entries.find((e) => e.book === item.target);
      if (!entry || entry.horizontal) continue;
      const w = Math.floor(item.contentRect.width);
      const h = Math.floor(item.contentRect.height);
      if (Math.abs(w - entry.lastWidth) < 2 && Math.abs(h - entry.lastHeight) < 2) continue;
      layoutBook(entry);
      entry.lastWidth = Math.floor(entry.book.clientWidth);
      entry.lastHeight = Math.floor(entry.book.clientHeight);
    }
  });

  for (const entry of entries) {
    ro.observe(entry.book);
  }
}
