// Copyright 2025 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// While printing, turns an article's Markdown footnotes and cross-page links
// into one sequence of notes, numbered in the order they appear and listed
// under one heading ahead of the post footer, and puts the page back
// afterwards. The screen is never touched.
//
// A footnote keeps the author's text; a link's note is its URL. A link inside
// a footnote takes its URL in brackets instead of a note of its own, so a note
// never points at another note. A footnote referenced twice keeps one number.

// Cached DOM references for performance
const printNotes = document.getElementById('print-references');
const articlePost = document.querySelector('article.post');

// Everything beforeprint changes, so that afterprint can undo exactly that.
let restore = [];

function undo() {
  for (const step of restore.toReversed()) step();
  restore = [];
  printNotes.replaceChildren();
}

// The footnote list Goldmark renders: hidden in print while the notes stand in.
function footnoteSection() {
  return articlePost.querySelector('.footnotes');
}

// Brackets for a URL set after its link text: full-width in CJK prose.
// Standard-port https:// (and a bare origin's trailing slash) is stripped in
// visible text while keeping the full href on <a class="print-url"> so saved
// PDFs remain clickable and explicit http://, ftp:// or :port URLs stay intact.
const isCjk = /^(zh|ja|ko)\b/i.test(document.documentElement.lang);
const [OPEN, CLOSE] = isCjk ? ['\uFF08', '\uFF09'] : [' (', ')'];
const [ALT_OPEN, ALT_CLOSE] = isCjk ? ['\u3008', '\u3009'] : [' [', ']'];
const BARE_URL_RE = /^[a-z][a-z0-9+.-]*:\/\//i;
const HTTPS_ORIGIN_RE = /^https:\/\/([^/@:?#]+)(?:\/?$|([/?#].*))/;
const CHROME_SELECTOR = '.meta, .footnotes, .series-nav, .backlinks-nav, .post-footer, .post-share, .print-only, #remark42, .pager';

// Decode non-ASCII UTF-8 percent-encoding (e.g. CJK Wikipedia paths) so printed
// URLs stay legible while leaving ASCII escapes (%20, %2F, %3F) intact.
const decodeUtf8 = url =>
  url.replace(/(?:%[89A-F][0-9A-F])+/gi, seq => {
    try {
      return decodeURIComponent(seq);
    } catch {
      return seq;
    }
  });

const displayUrl = url => decodeUtf8(url.replace(HTTPS_ORIGIN_RE, '$1$2'));

// Detect whether a link already sits inside parentheses within its footnote
// container so its printed URL uses angle/square brackets instead of nested ().
function isInsideParens(link, root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let depth = 0;
  let node;
  while ((node = walker.nextNode())) {
    if (link.contains(node)) break;
    if (link.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) break;
    for (const ch of node.textContent) {
      if (ch === '\uFF08' || ch === '(') depth++;
      else if ((ch === '\uFF09' || ch === ')') && depth > 0) depth--;
    }
  }
  return depth > 0;
}

function isNoteLink(link, pageUrl) {
  return Boolean(link.textContent.trim()) &&
         /^(https?:|ftp:|telnet:)/i.test(link.protocol) &&
         link.href.split('#')[0] !== pageUrl;
}

function urlLink(link) {
  const a = document.createElement('a');
  a.className = 'print-url';
  a.href = link.href;
  a.textContent = displayUrl(link.href);
  return a;
}

// A copy of a footnote's text for the notes list: its back-link dropped with
// the no-break space Goldmark puts before it, and each cross-page link inside
// it followed by its URL in brackets.
function footnoteBody(item, pageUrl) {
  const copy = item.cloneNode(true);
  copy.querySelectorAll('.footnote-backrefs, .footnote-backref').forEach(back => {
    const before = back.previousSibling;
    if (before?.nodeType === Node.TEXT_NODE) {
      before.textContent = before.textContent.replace(/[\s\u00A0]+$/, '');
    }
    back.remove();
  });
  copy.querySelectorAll('a[href]').forEach(link => {
    if (!isNoteLink(link, pageUrl)) return;
    if (displayUrl(link.textContent.trim()) === displayUrl(link.href)) {
      link.replaceWith(urlLink(link));
    } else {
      const [o, c] = isInsideParens(link, copy) ? [ALT_OPEN, ALT_CLOSE] : [OPEN, CLOSE];
      link.after(o, urlLink(link), c);
    }
  });
  copy.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
  return [...copy.childNodes];
}

function numberNotes() {
  const notes = [];
  const footnoteNumbers = new Map();
  const linkNumbers = new Map();
  const pageUrl = location.href.split('#')[0];

  for (const mark of articlePost.querySelectorAll('a[href]')) {
    if (mark.closest(CHROME_SELECTOR)) continue;
    // Do not number links inside a <details> that stayed closed on paper.
    if (mark.closest('details:not([open])')) continue;

    if (mark.classList.contains('footnote-ref')) {
      const target = mark.getAttribute('href');
      let num = footnoteNumbers.get(target);
      if (num === undefined) {
        const item = articlePost.querySelector(`.footnotes li[id="${CSS.escape(target.slice(1))}"]`);
        if (!item) continue;
        num = notes.length + 1;
        footnoteNumbers.set(target, num);
        notes.push(footnoteBody(item, pageUrl));
      }
      const text = mark.textContent;
      const sup = mark.parentElement;
      const hadFnPunct = sup.classList.contains('fn-punct');
      mark.textContent = String(num);
      mark.setAttribute('href', `#print-note-${num}`);
      if (hadFnPunct && num >= 100) sup.classList.remove('fn-punct');
      restore.push(() => {
        mark.textContent = text;
        mark.setAttribute('href', target);
        if (hadFnPunct) sup.classList.add('fn-punct');
      });
      continue;
    }

    if (!isNoteLink(mark, pageUrl)) continue;

    // A bare URL is already printed verbatim in the body; style it in monospace
    // without adding a redundant note number or duplicating it in the list.
    const isBareUrl = BARE_URL_RE.test(mark.textContent.trim()) ||
                      displayUrl(mark.textContent.trim()) === displayUrl(mark.href);
    if (isBareUrl) {
      mark.classList.add('print-url');
      restore.push(() => mark.classList.remove('print-url'));
      continue;
    }

    let num = linkNumbers.get(mark.href);
    if (num === undefined) {
      num = notes.length + 1;
      linkNumbers.set(mark.href, num);
      notes.push([urlLink(mark)]);
    }
    const sup = document.createElement('sup');
    sup.className = 'print-note-ref';
    if (num < 100 && mark.nextSibling?.nodeType === Node.TEXT_NODE &&
        /^[，。、](?:[^」』）》】〕〉”’「『（《【〔〈“‘]|$)/.test(mark.nextSibling.textContent)) {
      sup.classList.add('fn-punct');
    }
    const ref = document.createElement('a');
    ref.href = `#print-note-${num}`;
    ref.textContent = String(num);
    sup.append(ref);
    mark.after(sup);
    restore.push(() => {
      sup.remove();
    });
  }
  return notes;
}

export function initPrintFootnotes() {
  window.addEventListener('beforeprint', () => {
    if (!printNotes || !articlePost) return;
    // A second beforeprint with no afterprint between would number twice.
    undo();

    // Eagerly trigger any lazy-loaded figures/images before the browser
    // snapshots the page so off-screen SVG charts never print blank.
    for (const img of articlePost.querySelectorAll('img[loading="lazy"]')) {
      img.loading = 'eager';
    }

    // Paper cannot be clicked: open all collapsed content disclosures (except
    // the interactive code-vars panel and blocks explicitly marked
    // `.print-collapsed`, such as long plotting/repro scripts) before numbering
    // links so content and references stay in sync, then restore on afterprint.
    for (const details of articlePost.querySelectorAll('details:not([open]):not(.code-vars-details):not(.print-collapsed)')) {
      details.open = true;
      restore.push(() => { details.open = false; });
    }

    const notes = numberNotes();
    if (notes.length === 0) return;

    const heading = document.createElement('h2');
    heading.textContent = printNotes.dataset.heading;

    const list = document.createElement('ol');
    list.append(...notes.map((body, index) => {
      const li = document.createElement('li');
      li.id = `print-note-${index + 1}`;
      li.append(...body);
      return li;
    }));
    printNotes.replaceChildren(heading, list);

    const section = footnoteSection();
    if (section) {
      section.hidden = true;
      restore.push(() => { section.hidden = false; });
    }
  });

  window.addEventListener('afterprint', () => {
    if (printNotes) undo();
  });
}
