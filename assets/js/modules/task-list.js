// Copyright 2025 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.
//
// Interactive GFM task lists (`- [ ]` / `- [x]`).
// Goldmark renders task list checkboxes with `disabled`, leaving online
// checklists unclickable. This module enables them, derives an accessible name
// from each item's own text without wrapping inline links in a <label>, and
// persists deltas locally in `localStorage` on article pages (never cookies,
// URLs, or network requests). Nothing is written until a reader actually
// changes a checkbox; returning every item to its Markdown default removes the
// stored entry.

import { announce } from './announce.js';

const STORAGE_PREFIX = 'chaos:task:';
const SCHEMA_VERSION = 1;
const MAX_STORED_PAGES = 50;
const STALE_MS = 30 * 24 * 60 * 60 * 1000;
const TASK_CB_SELECTOR = 'li > input[type="checkbox"], li > p:first-child > input[type="checkbox"]';
const encoder = new TextEncoder();

function extractOwnText(li) {
  if (!li) return '';
  const clone = li.cloneNode(true);
  // Strip footnote markers too so adding/removing an earlier footnote never
  // renumbers and invalidates a task item's hash or pollutes its aria-label.
  for (const sub of clone.querySelectorAll('ul, ol, input, sup[id^="fnref:"]')) sub.remove();
  return (clone.textContent || '').replace(/\s+/g, ' ').trim();
}

function hashText(str) {
  let h = 0x811c9dc5;
  for (const b of encoder.encode(str)) {
    h ^= b;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function formatLocalDate(ts) {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseRecord(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== SCHEMA_VERSION || !parsed.d || typeof parsed.d !== 'object' || Array.isArray(parsed.d)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function readStored(key) {
  try {
    return parseRecord(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function removeStored(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Silently degrade if localStorage is unavailable.
  }
}

function writeStored(key, record) {
  try {
    const isNew = localStorage.getItem(key) === null;
    if (isNew) {
      const entries = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith(STORAGE_PREFIX) || k === key) continue;
        const parsed = parseRecord(localStorage.getItem(k));
        entries.push({ key: k, u: parsed && typeof parsed.u === 'number' ? parsed.u : 0 });
      }
      if (entries.length >= MAX_STORED_PAGES) {
        entries.sort((a, b) => a.u - b.u);
        const dropCount = entries.length - MAX_STORED_PAGES + 1;
        for (let i = 0; i < dropCount; i++) {
          localStorage.removeItem(entries[i].key);
        }
      }
    }
    localStorage.setItem(key, JSON.stringify(record));
  } catch {
    // Silently degrade to in-session state if localStorage is unavailable/full.
  }
}

function computeDelta(items) {
  const delta = {};
  for (const it of items) {
    if (it.cb.checked !== it.defaultChecked) {
      delta[it.key] = it.cb.checked ? 1 : 0;
    }
  }
  return delta;
}

export function initTaskLists(root = document) {
  const scope = root === document ? document.querySelector('main') : root;
  if (!scope) return;

  // Step 1: enable Goldmark-disabled checkboxes and derive accessible names
  // across every context (including list-page summaries & load-more batches).
  const disabledBoxes = scope.querySelectorAll(
    'li > input[type="checkbox"][disabled], li > p:first-child > input[type="checkbox"][disabled]',
  );
  for (const cb of disabledBoxes) {
    cb.disabled = false;
    if (!cb.hasAttribute('aria-label') && !cb.hasAttribute('aria-labelledby')) {
      const label = extractOwnText(cb.closest('li'));
      if (label) cb.setAttribute('aria-label', label.slice(0, 120));
    }
  }

  // Step 2: localStorage persistence runs only on full article pages.
  if (root !== document) return;
  const article = scope.querySelector('article.post[data-task-key]');
  if (!article || !article.dataset.taskKey) return;

  const pagePersist = article.dataset.taskPersist !== 'false';
  const allBoxes = article.querySelectorAll(TASK_CB_SELECTOR);
  if (!allBoxes.length) return;

  const items = [];
  const seenHashes = new Map();
  for (let i = 0; i < allBoxes.length; i++) {
    const cb = allBoxes[i];
    const override = cb.closest('.task-persist, .task-nopersist');
    const isPersistable = override ? override.classList.contains('task-persist') : pagePersist;
    if (!isPersistable) continue;

    const li = cb.closest('li');
    if (!li) continue;

    const ownText = extractOwnText(li);
    const imgAlt = !ownText ? (li.querySelector('img[alt]')?.getAttribute('alt') || '').trim() : '';
    const baseKey = ownText ? hashText(ownText) : (imgAlt ? hashText(`img:${imgAlt}`) : `idx:${i}`);
    const count = (seenHashes.get(baseKey) || 0) + 1;
    seenHashes.set(baseKey, count);
    const key = count > 1 ? `${baseKey}:${count}` : baseKey;

    items.push({
      cb,
      li,
      key,
      defaultChecked: cb.defaultChecked,
      initialChecked: cb.defaultChecked,
    });
  }
  if (!items.length) return;

  const ds = article.dataset;
  const labelText = ds.taskLabel || 'Saved locally';
  const savedAtTemplate = ds.taskSavedAt || 'Saved {date}';
  const revertLabel = ds.taskRevert || 'Revert session';
  const resetLabel = ds.taskReset || 'Reset';
  const undoLabel = ds.taskUndo || 'Undo';
  const resetDoneText = ds.taskResetDone || 'Checklist reset to defaults';
  const revertedAnnounceText = ds.taskRevertedAnnounce || 'Reverted changes from this session';
  const undoneAnnounceText = ds.taskUndoneAnnounce || 'Reset undone';

  const storageKey = `${STORAGE_PREFIX}${ds.taskKey}`;
  const stored = readStored(storageKey);
  let hadInitialSaved = false;
  let savedTimestamp = 0;
  let hasWrittenThisSession = false;
  let undoSnapshot = null;

  if (stored) {
    savedTimestamp = typeof stored.u === 'number' ? stored.u : 0;
    for (const it of items) {
      if (Object.hasOwn(stored.d, it.key)) {
        const val = Boolean(stored.d[it.key]);
        it.cb.checked = val;
        if (val !== it.defaultChecked) hadInitialSaved = true;
      }
    }
  }
  for (const it of items) {
    it.initialChecked = it.cb.checked;
  }

  const controls = [];

  const setPreview = (mode) => {
    if (mode) article.dataset.taskPreview = mode;
    else delete article.dataset.taskPreview;
  };

  const persistCurrent = () => {
    const delta = computeDelta(items);
    if (Object.keys(delta).length === 0) {
      removeStored(storageKey);
    } else {
      const now = Date.now();
      savedTimestamp = now;
      writeStored(storageKey, { v: SCHEMA_VERSION, u: now, d: delta });
    }
  };

  const syncUI = (anchorCb) => {
    let checkedCount = 0;
    let modifiedCount = 0;
    let sessionModifiedCount = 0;

    for (const it of items) {
      if (it.cb.checked) checkedCount += 1;
      const isMod = it.cb.checked !== it.defaultChecked;
      const isSessionMod = it.cb.checked !== it.initialChecked;
      if (isMod) modifiedCount += 1;
      if (isSessionMod) sessionModifiedCount += 1;
      it.li.toggleAttribute('data-task-modified', isMod);
      it.li.toggleAttribute('data-task-session-modified', isSessionMod);
    }

    const hasModified = modifiedCount > 0;
    const isUndoMode = undoSnapshot !== null;
    const isVisible = hasModified || isUndoMode;
    const showSaved = !isUndoMode && hadInitialSaved && !hasWrittenThisSession && savedTimestamp > 0
      && Date.now() - savedTimestamp >= STALE_MS;
    const showRevert = !isUndoMode && hadInitialSaved && sessionModifiedCount > 0;
    const showReset = !isUndoMode && hasModified;

    const inlineBar = controls[0]?.wrap;
    const wasInlineHidden = Boolean(inlineBar && inlineBar.hidden);
    const beforeTop = wasInlineHidden && anchorCb ? anchorCb.getBoundingClientRect().top : 0;

    for (const ctrl of controls) {
      ctrl.wrap.hidden = !isVisible;
      ctrl.title.textContent = isUndoMode ? resetDoneText : labelText;
      ctrl.badge.hidden = isUndoMode;
      ctrl.badge.textContent = `${checkedCount}/${items.length}`;
      ctrl.saved.hidden = !showSaved;
      if (showSaved) {
        ctrl.saved.textContent = savedAtTemplate.replace('{date}', formatLocalDate(savedTimestamp));
      }
      ctrl.revertBtn.hidden = !showRevert;
      ctrl.resetBtn.hidden = !showReset;
      ctrl.sep.hidden = !(showRevert && showReset);
      ctrl.undoBtn.hidden = !isUndoMode;
    }

    if (wasInlineHidden && inlineBar && !inlineBar.hidden && anchorCb) {
      const diff = anchorCb.getBoundingClientRect().top - beforeTop;
      if (diff !== 0) window.scrollBy(0, diff);
    }
  };

  const bindPreview = (btn, mode) => {
    const enter = () => {
      if (!btn.hidden) setPreview(mode);
    };
    const leave = () => {
      if (article.dataset.taskPreview === mode) setPreview(null);
    };
    btn.addEventListener('pointerenter', enter);
    btn.addEventListener('pointerleave', leave);
    btn.addEventListener('focus', enter);
    btn.addEventListener('blur', leave);
  };

  const buildControl = (className, idSuffix) => {
    const labelId = `task-bar-label-${idSuffix}`;
    const wrap = document.createElement('div');
    wrap.className = className;
    wrap.hidden = true;
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-labelledby', labelId);

    const head = document.createElement('span');
    head.className = 'task-bar-label';
    const title = document.createElement('span');
    title.id = labelId;
    title.textContent = labelText;
    const badge = document.createElement('span');
    badge.className = 'task-bar-count';
    const saved = document.createElement('span');
    saved.className = 'task-bar-saved';
    saved.hidden = true;
    head.append(title, badge, saved);

    const actions = document.createElement('span');
    actions.className = 'task-bar-actions';

    const revertBtn = document.createElement('button');
    revertBtn.type = 'button';
    revertBtn.className = 'task-action-btn';
    revertBtn.textContent = revertLabel;
    revertBtn.hidden = true;
    bindPreview(revertBtn, 'session');

    const sep = document.createElement('span');
    sep.className = 'task-bar-sep';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = '|';
    sep.hidden = true;

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'task-action-btn';
    resetBtn.textContent = resetLabel;
    resetBtn.hidden = true;
    bindPreview(resetBtn, 'modified');

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'task-action-btn';
    undoBtn.textContent = undoLabel;
    undoBtn.hidden = true;

    revertBtn.addEventListener('click', () => {
      for (const it of items) it.cb.checked = it.initialChecked;
      undoSnapshot = null;
      hasWrittenThisSession = true;
      setPreview(null);
      persistCurrent();
      syncUI();
      if (!resetBtn.hidden) resetBtn.focus();
      announce(revertedAnnounceText);
    });

    resetBtn.addEventListener('click', () => {
      undoSnapshot = items.map((it) => it.cb.checked);
      for (const it of items) it.cb.checked = it.defaultChecked;
      hasWrittenThisSession = true;
      setPreview(null);
      removeStored(storageKey);
      syncUI();
      undoBtn.focus();
      announce(resetDoneText);
    });

    undoBtn.addEventListener('click', () => {
      if (!undoSnapshot) return;
      for (let i = 0; i < items.length; i++) {
        items[i].cb.checked = undoSnapshot[i];
      }
      undoSnapshot = null;
      hasWrittenThisSession = true;
      setPreview(null);
      persistCurrent();
      syncUI();
      if (!resetBtn.hidden) resetBtn.focus();
      announce(undoneAnnounceText);
    });

    actions.append(revertBtn, sep, resetBtn, undoBtn);
    wrap.append(head, actions);

    const ctrl = { wrap, title, badge, saved, revertBtn, sep, resetBtn, undoBtn };
    controls.push(ctrl);
    return wrap;
  };

  // Mount 1: inline bar directly above the outermost list holding the first persistable item.
  let outerLi = items[0].li;
  while (outerLi.parentElement) {
    const parentLi = outerLi.parentElement.closest('li');
    if (parentLi && article.contains(parentLi) && parentLi.querySelector(':scope > input[type="checkbox"], :scope > p:first-child > input[type="checkbox"]')) {
      outerLi = parentLi;
    } else {
      break;
    }
  }
  const anchorList = outerLi.closest('ul, ol');
  let mountTarget = anchorList;
  let detailsAnc = mountTarget?.closest('details');
  while (detailsAnc && article.contains(detailsAnc)) {
    mountTarget = detailsAnc;
    detailsAnc = detailsAnc.parentElement?.closest('details');
  }
  if (mountTarget) {
    mountTarget.before(buildControl('task-bar', 'top'));
  }

  // Mount 2: detached card below #tableOfContents on wide screens.
  const tocWrapper = document.getElementById('tocWrapper');
  if (tocWrapper && document.getElementById('tableOfContents')) {
    tocWrapper.append(buildControl('toc-task-card', 'toc'));
  }

  for (const it of items) {
    it.cb.addEventListener('change', () => {
      undoSnapshot = null;
      hasWrittenThisSession = true;
      persistCurrent();
      syncUI(it.cb);
    });
  }

  const applyExternalRecord = (updated) => {
    undoSnapshot = null;
    setPreview(null);
    if (updated) {
      savedTimestamp = typeof updated.u === 'number' ? updated.u : 0;
      let anyDiff = false;
      for (const it of items) {
        const val = Object.hasOwn(updated.d, it.key)
          ? Boolean(updated.d[it.key])
          : it.defaultChecked;
        it.cb.checked = val;
        if (val !== it.defaultChecked) anyDiff = true;
      }
      hadInitialSaved = anyDiff;
      hasWrittenThisSession = true;
    } else {
      for (const it of items) it.cb.checked = it.defaultChecked;
      hadInitialSaved = false;
      savedTimestamp = 0;
    }
    // Refresh the session baseline so external syncs never trigger Revert session.
    for (const it of items) it.initialChecked = it.cb.checked;
    syncUI();
  };

  window.addEventListener('storage', (e) => {
    let area = null;
    try {
      area = localStorage;
    } catch {
      return;
    }
    if (e.storageArea !== area) return;
    if (e.key !== null && e.key !== storageKey) return;

    applyExternalRecord(e.key === null ? null : parseRecord(e.newValue));
  });

  window.addEventListener('pageshow', (e) => {
    if (e.persisted) applyExternalRecord(readStored(storageKey));
  });

  syncUI();
}
