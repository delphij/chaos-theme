// Copyright 2026 The Hugo Authors. All rights reserved.
// Use of this source code is governed by an Apache-2.0
// license that can be found in the LICENSE file.

import { addLightDismissFallback } from './dialog-dismiss.js';

/**
 * Progressive-enhancement lightbox for article images (`a[data-lightbox]`).
 * Left-clicking an image opens a native `<dialog>` overlay supporting gallery
 * navigation (prev/next buttons, ArrowLeft/ArrowRight/Home/End, Shift+Arrow
 * and PageUp/PageDown fast stepping, touch swipe when unzoomed, adjacent
 * preloading), a clothesline-style desktop thumbnail filmstrip for galleries
 * with 5+ images, wheel / pinch zoom anchored at the pointer, drag-to-pan when
 * zoomed, double-click zoom toggle, keyboard zoom (+ / - / 0), Esc / backdrop
 * dismiss, and a direct original-file link.
 * Middle-click, modifier-click, and no-JS environments retain the plain `<a href>`.
 */
export function initLightbox() {
  const MIN_SCALE = 1;
  const MAX_SCALE = 8;
  const MAX_AUTO_UPSCALE = 3;
  const STRIP_MIN_ITEMS = 5;
  const STRIP_PAGE_STEP = 10;
  const THUMB_TALL_RATIO = 52 / 44; // 3.25rem clip height / 2.75rem portrait width
  const ds = document.body.dataset;
  const labels = {
    preview: ds.lightboxPreview || 'Image preview',
    zoomIn: ds.lightboxZoomIn || 'Zoom in',
    zoomOut: ds.lightboxZoomOut || 'Zoom out',
    reset: ds.lightboxReset || 'Reset zoom',
    open: ds.lightboxOpen || 'Open original',
    prev: ds.lightboxPrev || 'Previous image',
    next: ds.lightboxNext || 'Next image',
    close: ds.lightboxClose || 'Close',
    thumbnails: ds.lightboxThumbnails || 'Image thumbnails',
  };

  let dialog = null;
  let stage = null;
  let imgEl = null;
  let stripEl = null;
  let thumbButtons = [];
  let activeThumbIndex = -1;
  let counterEl = null;
  let captionEl = null;
  let liveEl = null;
  let zoomResetBtn = null;
  let openLink = null;
  let prevBtn = null;
  let nextBtn = null;
  let closeBtn = null;

  let items = [];
  let currentIndex = -1;
  let openedIndex = -1;
  let loadToken = 0;
  const preloaded = new Set();

  let scale = 1;
  let baseW = 0;
  let baseH = 0;
  let isVector = false;
  let thumbW = 0;
  let tx = 0;
  let ty = 0;
  const activePointers = new Map();
  let pinching = false;
  let pinchStartDist = 0;
  let pinchStartScale = 1;
  let prevMidX = 0;
  let prevMidY = 0;
  let dragging = false;
  let dragged = false;
  let startX = 0;
  let startY = 0;
  let startTx = 0;
  let startTy = 0;
  let swipeCandidate = false;
  let swiping = false;
  let swipeStartX = 0;
  let swipeStartY = 0;
  let swipeStartTime = 0;
  let swipeRawDx = 0;
  let lastTapTime = 0;
  let lastTapX = 0;
  let lastTapY = 0;

  const clampPan = () => {
    if (scale <= 1) {
      tx = 0;
      ty = 0;
      return;
    }
    const maxX = Math.max(0, (baseW * scale - stage.clientWidth) / 2);
    const maxY = Math.max(0, (baseH * scale - stage.clientHeight) / 2);
    tx = Math.min(maxX, Math.max(-maxX, tx));
    ty = Math.min(maxY, Math.max(-maxY, ty));
  };

  const computeFitSize = () => {
    if (!dialog?.open) return false;
    const natW = imgEl.naturalWidth || (isVector ? imgEl.offsetWidth : 0);
    const natH = imgEl.naturalHeight || (isVector ? imgEl.offsetHeight : 0);
    if (!natW || !natH) return false;
    const cs = getComputedStyle(stage);
    const availW = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const availH = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (availW <= 0 || availH <= 0) return false;

    const fitScale = Math.min(availW / natW, availH / natH);
    let targetScale = fitScale;
    if (!isVector && fitScale > 1) {
      // Expand smaller rasters to fill the stage comfortably (and never smaller
      // than their inline size), while capping extreme upscaling on tiny icons.
      const maxAuto = Math.max(MAX_AUTO_UPSCALE, thumbW > 0 ? thumbW / natW : 1);
      targetScale = Math.min(fitScale, maxAuto);
    }

    baseW = natW * targetScale;
    baseH = natH * targetScale;
    return true;
  };

  const refit = () => {
    if (dialog?.open) {
      computeFitSize();
      applyTransform();
    }
  };

  const applyTransform = () => {
    clampPan();
    if (!baseW || !baseH) {
      imgEl.style.maxWidth = '';
      imgEl.style.maxHeight = '';
      imgEl.style.width = '';
      imgEl.style.height = '';
      imgEl.style.transform = '';
    } else {
      // Set explicit layout dimensions at both 1x and zoomed scales so small
      // images and SVGs expand to fit the stage and vectors re-rasterize sharply.
      imgEl.style.maxWidth = 'none';
      imgEl.style.maxHeight = 'none';
      imgEl.style.width = `${baseW * scale}px`;
      imgEl.style.height = `${baseH * scale}px`;
      imgEl.style.transform = scale > 1 ? `translate(${tx}px, ${ty}px)` : '';
    }
    stage.classList.toggle('is-zoomed', scale > 1);
    const displayPct = (!isVector && baseW > 0 && imgEl.naturalWidth > 0)
      ? Math.round(((baseW * scale) / imgEl.naturalWidth) * 100)
      : Math.round(scale * 100);
    zoomResetBtn.textContent = `${displayPct}%`;
  };

  const getMaxScale = () => {
    if (!isVector && baseW > 0 && imgEl?.naturalWidth > 0) {
      return Math.max(MAX_SCALE, imgEl.naturalWidth / baseW);
    }
    return MAX_SCALE;
  };

  const resetZoom = () => {
    scale = 1;
    tx = 0;
    ty = 0;
    if (!computeFitSize()) {
      baseW = 0;
      baseH = 0;
    }
    applyTransform();
  };

  const toggleActualSize = () => {
    if (scale > 1.01) {
      resetZoom();
      return;
    }
    if (!isVector && baseW > 0 && imgEl.naturalWidth > baseW * 1.01) {
      zoomTo(imgEl.naturalWidth / baseW);
    } else {
      resetZoom();
    }
  };

  const zoomTo = (nextScale, clientX, clientY) => {
    const clamped = Math.min(getMaxScale(), Math.max(MIN_SCALE, nextScale));
    if (clamped === scale) return;
    if (clamped <= 1) {
      resetZoom();
      return;
    }
    if (!baseW || !baseH) {
      if (!computeFitSize()) {
        baseW = imgEl.offsetWidth;
        baseH = imgEl.offsetHeight;
      }
      if (!baseW || !baseH) return;
    }
    if (typeof clientX === 'number' && typeof clientY === 'number') {
      const rect = stage.getBoundingClientRect();
      const px = clientX - (rect.left + rect.width / 2);
      const py = clientY - (rect.top + rect.height / 2);
      const ratio = clamped / scale;
      tx = px - (px - tx) * ratio;
      ty = py - (py - ty) * ratio;
    } else {
      const ratio = clamped / scale;
      tx *= ratio;
      ty *= ratio;
    }
    scale = clamped;
    applyTransform();
  };

  const makeBtn = (text, label, onClick, extraClass = '') => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = extraClass
      ? `image-lightbox-btn ${extraClass}`
      : 'image-lightbox-btn';
    btn.textContent = text;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.addEventListener('click', onClick);
    return btn;
  };

  const collectItems = (clickedLink) => {
    const scope = clickedLink.closest('article.post') || document;
    return Array.from(scope.querySelectorAll('a[data-lightbox]')).filter((el) => {
      if (!el.querySelector('img')) return false;
      if (el === clickedLink) return true;
      if (el.closest('details:not([open]), .tab-panel[hidden]')) return false;
      return true;
    });
  };

  const preloadUrl = (url) => {
    if (!url || preloaded.has(url)) return;
    preloaded.add(url);
    const probe = new Image();
    probe.decoding = 'async';
    probe.src = url;
  };

  const updateNavControls = () => {
    const multi = items.length > 1;
    counterEl.hidden = !multi;
    prevBtn.hidden = !multi;
    nextBtn.hidden = !multi;
    if (!multi) return;

    counterEl.textContent = `${currentIndex + 1} / ${items.length}`;
    const atStart = currentIndex <= 0;
    const atEnd = currentIndex >= items.length - 1;
    const focused = document.activeElement;
    prevBtn.disabled = atStart;
    nextBtn.disabled = atEnd;
    if (focused === prevBtn && atStart) {
      (atEnd ? closeBtn : nextBtn).focus({ preventScroll: true });
    } else if (focused === nextBtn && atEnd) {
      (atStart ? closeBtn : prevBtn).focus({ preventScroll: true });
    }
  };

  const clearSwipe = () => {
    swipeCandidate = false;
    swiping = false;
    swipeRawDx = 0;
    stage?.classList.remove('is-swiping');
  };

  const getThumbSrc = (thumb) => {
    const srcset = thumb.getAttribute('srcset');
    if (srcset) {
      let bestUrl = '';
      let bestW = Infinity;
      for (const entry of srcset.split(',')) {
        const parts = entry.trim().split(/\s+/);
        if (parts.length >= 2) {
          const match = /^(\d+)w$/i.exec(parts[parts.length - 1]);
          if (match) {
            const w = Number(match[1]);
            if (w > 0 && w < bestW) {
              bestW = w;
              bestUrl = parts.slice(0, -1).join(' ');
            }
          }
        }
      }
      if (bestUrl) return bestUrl;
    }
    return thumb.currentSrc || thumb.src;
  };

  const updateThumbShape = (btn, img, sourceThumb) => {
    const w = img.naturalWidth || Number(sourceThumb.getAttribute('width')) || sourceThumb.naturalWidth || 0;
    const h = img.naturalHeight || Number(sourceThumb.getAttribute('height')) || sourceThumb.naturalHeight || 0;
    const known = w > 0 && h > 0;
    btn.classList.toggle('is-tall', known && h / w > THUMB_TALL_RATIO);
    return known;
  };

  const clearStrip = () => {
    if (!stripEl) return;
    stripEl.hidden = true;
    stripEl.replaceChildren();
    thumbButtons = [];
    activeThumbIndex = -1;
  };

  const buildStrip = () => {
    if (!stripEl) return;
    if (items.length < STRIP_MIN_ITEMS) {
      clearStrip();
      return;
    }
    const frag = document.createDocumentFragment();
    thumbButtons = items.map((link, i) => {
      const thumb = link.querySelector('img');
      const alt = thumb?.alt || '';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'image-lightbox-thumb';
      btn.dataset.index = String(i);
      btn.tabIndex = -1;
      btn.title = alt || `${i + 1} / ${items.length}`;
      btn.setAttribute('aria-label', `${i + 1} / ${items.length}${alt ? `: ${alt}` : ''}`);

      const clip = document.createElement('span');
      clip.className = 'image-lightbox-thumb-clip';

      const thumbImg = document.createElement('img');
      thumbImg.className = 'image-lightbox-thumb-img';
      thumbImg.alt = '';
      thumbImg.loading = 'lazy';
      thumbImg.decoding = 'async';
      if (thumb) {
        if (thumb.classList.contains('svg-adapt')) {
          thumbImg.classList.add('svg-adapt');
        }
        thumbImg.src = getThumbSrc(thumb);
        if (!updateThumbShape(btn, thumbImg, thumb)) {
          thumbImg.addEventListener('load', () => updateThumbShape(btn, thumbImg, thumb), { once: true });
        }
      }

      clip.append(thumbImg);
      btn.append(clip);
      frag.append(btn);
      return btn;
    });
    stripEl.replaceChildren(frag);
    stripEl.hidden = false;
    activeThumbIndex = -1;
  };

  const syncStrip = (index, { instant = false } = {}) => {
    if (!stripEl || !thumbButtons.length) return;
    const stripFocused = stripEl.contains(document.activeElement);
    const prevBtnEl = thumbButtons[activeThumbIndex];
    if (prevBtnEl && activeThumbIndex !== index) {
      prevBtnEl.removeAttribute('aria-current');
      prevBtnEl.tabIndex = -1;
    }
    const activeBtn = thumbButtons[index];
    if (!activeBtn) return;
    activeBtn.setAttribute('aria-current', 'true');
    activeBtn.tabIndex = 0;
    activeThumbIndex = index;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    activeBtn.scrollIntoView({
      inline: 'center',
      block: 'nearest',
      behavior: instant || reduced ? 'instant' : 'smooth',
    });
    if (stripFocused) {
      activeBtn.focus({ preventScroll: true });
    }
  };

  const showAt = (index, { announce = true, instantStrip = false } = {}) => {
    if (index < 0 || index >= items.length || index === currentIndex) return;
    const link = items[index];
    const thumb = link?.querySelector('img');
    if (!thumb) return;

    currentIndex = index;
    const token = ++loadToken;
    clearSwipe();

    isVector = thumb.classList.contains('svg-adapt') || /\.svg(?:$|[?#])/i.test(link.href);
    thumbW = thumb.getBoundingClientRect().width;
    baseW = 0;
    baseH = 0;
    imgEl.dataset.loadToken = String(token);
    imgEl.src = link.href;
    imgEl.alt = thumb.alt || '';
    imgEl.classList.toggle('svg-adapt', thumb.classList.contains('svg-adapt'));
    captionEl.textContent = thumb.alt || '';
    openLink.href = link.href;

    resetZoom();
    updateNavControls();
    syncStrip(index, { instant: instantStrip });

    if (items.length > 1) {
      preloadUrl(items[index - 1]?.href);
      preloadUrl(items[index + 1]?.href);
      if (announce && liveEl) {
        const alt = thumb.alt ? ` ${thumb.alt}` : '';
        liveEl.textContent = `${index + 1} / ${items.length}${alt}`;
      }
    }
  };

  const ensureDialog = () => {
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.className = 'image-lightbox';
    dialog.setAttribute('closedby', 'any');
    dialog.setAttribute('aria-label', labels.preview);

    const toolbar = document.createElement('div');
    toolbar.className = 'image-lightbox-bar';

    counterEl = document.createElement('span');
    counterEl.className = 'image-lightbox-counter';
    counterEl.setAttribute('aria-hidden', 'true');
    counterEl.hidden = true;

    captionEl = document.createElement('span');
    captionEl.className = 'image-lightbox-caption';

    const actions = document.createElement('div');
    actions.className = 'image-lightbox-actions';

    const zoomOutBtn = makeBtn('−', labels.zoomOut, () => zoomTo(scale / 1.35), 'image-lightbox-step');
    zoomResetBtn = makeBtn('100%', labels.reset, toggleActualSize, 'image-lightbox-zoom');
    const zoomInBtn = makeBtn('+', labels.zoomIn, () => zoomTo(scale * 1.35), 'image-lightbox-step');

    openLink = document.createElement('a');
    openLink.className = 'image-lightbox-btn';
    openLink.target = '_blank';
    openLink.rel = 'noopener';
    openLink.textContent = '↗';
    openLink.title = labels.open;
    openLink.setAttribute('aria-label', labels.open);

    closeBtn = makeBtn('×', labels.close, () => dialog.close());
    closeBtn.autofocus = true;

    actions.append(zoomOutBtn, zoomResetBtn, zoomInBtn, openLink, closeBtn);
    toolbar.append(counterEl, captionEl, actions);

    stage = document.createElement('div');
    stage.className = 'image-lightbox-stage';

    prevBtn = makeBtn('‹', labels.prev, (e) => {
      e.stopPropagation();
      showAt(currentIndex - 1);
    }, 'image-lightbox-nav image-lightbox-prev');
    prevBtn.hidden = true;

    nextBtn = makeBtn('›', labels.next, (e) => {
      e.stopPropagation();
      showAt(currentIndex + 1);
    }, 'image-lightbox-nav image-lightbox-next');
    nextBtn.hidden = true;

    imgEl = document.createElement('img');
    imgEl.className = 'image-lightbox-img';
    imgEl.decoding = 'async';
    imgEl.draggable = false;
    imgEl.addEventListener('load', () => {
      if (Number(imgEl.dataset.loadToken) === loadToken) refit();
    });
    stage.append(prevBtn, imgEl, nextBtn);

    stripEl = document.createElement('nav');
    stripEl.className = 'image-lightbox-strip';
    stripEl.setAttribute('aria-label', labels.thumbnails);
    stripEl.hidden = true;
    stripEl.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('.image-lightbox-thumb') : null;
      if (!btn || !stripEl.contains(btn)) return;
      const idx = Number(btn.dataset.index);
      if (Number.isInteger(idx)) showAt(idx);
    });

    liveEl = document.createElement('div');
    liveEl.className = 'sr-only';
    liveEl.setAttribute('role', 'status');
    liveEl.setAttribute('aria-live', 'polite');
    liveEl.setAttribute('aria-atomic', 'true');

    dialog.append(toolbar, stage, stripEl, liveEl);

    // Wheel / trackpad pinch zoom anchored at the cursor; route wheel inside
    // the thumbnail strip to horizontal scrolling instead of zooming.
    dialog.addEventListener(
      'wheel',
      (e) => {
        if (e.target instanceof Element && e.target.closest('.image-lightbox-strip')) {
          if (e.ctrlKey) {
            e.preventDefault();
          } else if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            if (stripEl.scrollWidth > stripEl.clientWidth) {
              stripEl.scrollLeft += e.deltaY;
            }
          }
          return;
        }
        e.preventDefault();
        const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025));
        zoomTo(scale * factor, e.clientX, e.clientY);
      },
      { passive: false }
    );

    const toggleZoomAt = (x, y) => {
      if (scale > 1.05) {
        resetZoom();
      } else {
        zoomTo(2.5, x, y);
      }
    };

    const beginDrag = (x, y) => {
      dragging = true;
      startX = x;
      startY = y;
      startTx = tx;
      startTy = ty;
      stage.classList.add('is-dragging');
    };

    const getPinch = () => {
      const [p1, p2] = activePointers.values();
      return {
        dist: Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1,
        midX: (p1.x + p2.x) / 2,
        midY: (p1.y + p2.y) / 2,
      };
    };

    // Double-click toggles between 1x and 2.5x at the clicked point.
    imgEl.addEventListener('dblclick', (e) => {
      e.preventDefault();
      toggleZoomAt(e.clientX, e.clientY);
    });

    // Multi-touch pinch-to-zoom, single-pointer drag-to-pan, touch swipe, and touch double-tap.
    stage.addEventListener('pointerdown', (e) => {
      if (e.target instanceof Element && e.target.closest('.image-lightbox-nav')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (e.pointerType === 'touch' || scale > 1) {
        try {
          stage.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic or already-released pointers.
        }
      }

      if (activePointers.size === 2) {
        const { dist, midX, midY } = getPinch();
        pinching = true;
        dragging = false;
        clearSwipe();
        dragged = true;
        lastTapTime = 0;
        stage.classList.remove('is-dragging');
        pinchStartDist = dist;
        pinchStartScale = scale;
        prevMidX = midX;
        prevMidY = midY;
        e.preventDefault();
      } else if (activePointers.size === 1) {
        dragged = false;
        if (scale > 1) {
          beginDrag(e.clientX, e.clientY);
          e.preventDefault();
        } else if (e.pointerType === 'touch' && items.length > 1) {
          swipeCandidate = true;
          swiping = false;
          swipeStartX = e.clientX;
          swipeStartY = e.clientY;
          swipeStartTime = performance.now();
          swipeRawDx = 0;
        }
      }
    });

    stage.addEventListener('pointermove', (e) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pinching && activePointers.size >= 2) {
        const { dist, midX, midY } = getPinch();
        const nextScale = pinchStartScale * (dist / pinchStartDist);
        if (scale > 1) {
          tx += midX - prevMidX;
          ty += midY - prevMidY;
        }
        const prevScale = scale;
        zoomTo(nextScale, midX, midY);
        if (scale === prevScale && scale > 1) {
          applyTransform();
        }
        prevMidX = midX;
        prevMidY = midY;
        return;
      }

      if (swipeCandidate && scale <= 1.01) {
        const dx = e.clientX - swipeStartX;
        const dy = e.clientY - swipeStartY;
        if (!swiping && Math.hypot(dx, dy) > 10) {
          if (Math.abs(dx) > Math.abs(dy) * 1.2) {
            swiping = true;
            dragged = true;
            stage.classList.add('is-swiping');
          } else {
            swipeCandidate = false;
            return;
          }
        }
        if (swiping) {
          swipeRawDx = dx;
          const atEdge = (dx > 0 && currentIndex <= 0) || (dx < 0 && currentIndex >= items.length - 1);
          const offset = atEdge ? dx * 0.3 : dx;
          imgEl.style.transform = `translateX(${offset}px)`;
        }
        return;
      }

      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.hypot(dx, dy) > 4) dragged = true;
      tx = startTx + dx;
      ty = startTy + dy;
      applyTransform();
    });

    const endPointer = (e, cancelled) => {
      activePointers.delete(e.pointerId);

      if (pinching) {
        if (activePointers.size < 2) {
          pinching = false;
          if (!cancelled && activePointers.size === 1 && scale > 1) {
            const [rem] = activePointers.values();
            beginDrag(rem.x, rem.y);
          }
        }
        return;
      }

      if (swiping || swipeCandidate) {
        const wasSwiping = swiping;
        const dx = swipeRawDx;
        const dt = Math.max(1, performance.now() - swipeStartTime);
        clearSwipe();
        if (wasSwiping) {
          const velocity = Math.abs(dx) / dt;
          const shouldStep = !cancelled && (Math.abs(dx) > 48 || (Math.abs(dx) > 24 && velocity > 0.35));
          const nextIdx = dx < 0 ? currentIndex + 1 : currentIndex - 1;
          if (shouldStep && nextIdx >= 0 && nextIdx < items.length) {
            showAt(nextIdx);
          } else {
            imgEl.style.transform = '';
          }
          return;
        }
      }

      if (dragging) {
        dragging = false;
        stage.classList.remove('is-dragging');
      }

      // Touch double-tap zoom (iOS Safari does not fire dblclick under touch-action: none).
      if (
        !cancelled &&
        e.pointerType === 'touch' &&
        !dragged &&
        activePointers.size === 0 &&
        e.target === imgEl
      ) {
        const now = performance.now();
        if (
          now - lastTapTime < 300 &&
          Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 32
        ) {
          lastTapTime = 0;
          toggleZoomAt(e.clientX, e.clientY);
        } else {
          lastTapTime = now;
          lastTapX = e.clientX;
          lastTapY = e.clientY;
        }
      }
    };
    stage.addEventListener('pointerup', (e) => endPointer(e, false));
    stage.addEventListener('pointercancel', (e) => endPointer(e, true));

    // Keyboard gallery navigation and zoom shortcuts while open.
    dialog.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft' && items.length > 1) {
        e.preventDefault();
        showAt(Math.max(0, currentIndex - (e.shiftKey ? STRIP_PAGE_STEP : 1)));
      } else if (e.key === 'ArrowRight' && items.length > 1) {
        e.preventDefault();
        showAt(Math.min(items.length - 1, currentIndex + (e.shiftKey ? STRIP_PAGE_STEP : 1)));
      } else if (e.key === 'PageUp' && items.length > 1) {
        e.preventDefault();
        showAt(Math.max(0, currentIndex - STRIP_PAGE_STEP));
      } else if (e.key === 'PageDown' && items.length > 1) {
        e.preventDefault();
        showAt(Math.min(items.length - 1, currentIndex + STRIP_PAGE_STEP));
      } else if (e.key === 'Home' && items.length > 1) {
        e.preventDefault();
        showAt(0);
      } else if (e.key === 'End' && items.length > 1) {
        e.preventDefault();
        showAt(items.length - 1);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomTo(scale * 1.35);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomTo(scale / 1.35);
      } else if (e.key === '0') {
        e.preventDefault();
        resetZoom();
      }
    });

    // Dismiss on empty stage click, unless finishing a pan drag.
    stage.addEventListener('click', (e) => {
      if (dragged) {
        dragged = false;
        return;
      }
      if (e.target === stage) {
        dialog.close();
      }
    });

    addLightDismissFallback(dialog);

    dialog.addEventListener('close', () => {
      const returnLink = items[currentIndex];
      const navigated = currentIndex !== openedIndex;
      currentIndex = -1;
      activePointers.clear();
      pinching = false;
      dragging = false;
      dragged = false;
      clearSwipe();
      lastTapTime = 0;
      stage.classList.remove('is-dragging');
      imgEl.removeAttribute('src');
      clearStrip();
      if (liveEl) liveEl.textContent = '';
      resetZoom();
      if (navigated && returnLink) {
        returnLink.scrollIntoView({ block: 'nearest' });
        returnLink.focus({ preventScroll: true });
      }
    });

    window.addEventListener('resize', refit);

    document.body.append(dialog);
    return dialog;
  };

  document.addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    const target = e.target instanceof Element ? e.target : null;
    const link = target?.closest('a[data-lightbox]');
    if (!link) return;
    const thumb = link.querySelector('img');
    if (!thumb) return;

    e.preventDefault();
    const dlg = ensureDialog();
    items = collectItems(link);
    openedIndex = Math.max(0, items.indexOf(link));
    buildStrip();
    dlg.showModal();
    showAt(openedIndex, { announce: false, instantStrip: true });
  });
}
