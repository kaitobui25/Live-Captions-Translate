// =============================================================
// overlay.js  —  Content Script (runs on Teams page)
// =============================================================
// Renders a draggable, resizable, toggleable subtitle overlay
// directly on the Teams page, showing real-time translated captions.
//
// API exposed via window.__captionOverlay:
//   .showTranslation(captionKey, speaker, originalText, translatedText)
//   .toggle()
//   .hide()
//   .show()
// =============================================================

(function () {
  'use strict';

  if (window.__captionOverlay) return;

  const MAX_LINES = 2;          // Max visible translation lines (keep overlay compact)
  const LINE_TTL_MS = 6000;     // How long each line stays visible
  const FADE_DURATION_MS = 400; // CSS fade duration

  // ─── Styles ────────────────────────────────────────────────
  const CSS = `
    #caption-translate-overlay {
      position: fixed;
      bottom: 90px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 999999;
      min-width: 420px;
      max-width: 780px;
      width: max-content;
      background: rgba(10, 10, 20, 0.82);
      backdrop-filter: blur(12px) saturate(160%);
      -webkit-backdrop-filter: blur(12px) saturate(160%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 16px;
      box-shadow:
        0 8px 32px rgba(0,0,0,0.55),
        0 2px 8px rgba(0,0,0,0.3),
        inset 0 1px 0 rgba(255,255,255,0.08);
      font-family: 'Segoe UI', 'Inter', Arial, sans-serif;
      overflow: hidden;
      user-select: none;
      cursor: default;
      transition: opacity 0.3s ease, transform 0.2s ease;
    }

    #caption-translate-overlay.hidden {
      opacity: 0;
      pointer-events: none;
      transform: translateX(-50%) translateY(12px);
    }

    /* ─── Header / drag handle ─── */
    #cto-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 7px 12px 6px 14px;
      background: rgba(255, 255, 255, 0.05);
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
      cursor: grab;
      cursor: -webkit-grab;
    }

    #cto-header:active {
      cursor: grabbing;
      cursor: -webkit-grabbing;
    }

    #cto-title {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: rgba(255, 255, 255, 0.45);
    }

    #cto-title .cto-flag {
      font-size: 14px;
    }

    #cto-status-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #22c55e;
      box-shadow: 0 0 6px #22c55e;
      animation: cto-pulse 2s infinite;
      flex-shrink: 0;
    }

    #cto-status-dot.inactive {
      background: #6b7280;
      box-shadow: none;
      animation: none;
    }

    @keyframes cto-pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }

    #cto-controls {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .cto-btn {
      width: 24px;
      height: 24px;
      border: none;
      background: transparent;
      color: rgba(255, 255, 255, 0.45);
      font-size: 13px;
      line-height: 1;
      border-radius: 6px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.15s, color 0.15s;
      padding: 0;
    }

    .cto-btn:hover {
      background: rgba(255, 255, 255, 0.12);
      color: rgba(255, 255, 255, 0.9);
    }

    /* ─── Caption lines ─── */
    #cto-body {
      padding: 8px 14px 10px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-height: 36px;
      max-height: 130px;
      overflow: hidden;
    }

    .cto-line {
      display: flex;
      align-items: baseline;
      gap: 8px;
      animation: cto-slide-in 0.25s ease;
      transition: opacity 0.6s ease;
    }

    .cto-line.fading {
      opacity: 0;
    }

    @keyframes cto-slide-in {
      from {
        opacity: 0;
        transform: translateY(6px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    .cto-speaker {
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
      flex-shrink: 0;
      letter-spacing: 0.03em;
      /* Dynamic color set by JS */
    }

    .cto-speaker::after {
      content: ':';
    }

    .cto-text {
      font-size: 17px;
      font-weight: 400;
      color: #ffffff;
      line-height: 1.45;
      letter-spacing: 0.01em;
      text-shadow: 0 1px 3px rgba(0,0,0,0.6);
    }

    /* ─── Empty state ─── */
    #cto-empty {
      font-size: 12px;
      color: rgba(255,255,255,0.25);
      text-align: center;
      padding: 4px 0;
      font-style: italic;
    }

    /* ─── Resize handle ─── */
    #cto-resize-handle {
      position: absolute;
      bottom: 0;
      right: 0;
      width: 16px;
      height: 16px;
      cursor: se-resize;
      opacity: 0.35;
      transition: opacity 0.2s;
    }

    #cto-resize-handle:hover { opacity: 0.7; }

    #cto-resize-handle svg {
      width: 10px;
      height: 10px;
      position: absolute;
      bottom: 3px;
      right: 3px;
    }
  `;

  // ─── Speaker color palette ──────────────────────────────────
  const SPEAKER_COLORS = [
    '#60a5fa', '#34d399', '#f472b6', '#fbbf24',
    '#a78bfa', '#fb923c', '#2dd4bf', '#f87171',
  ];
  const speakerColorMap = new Map();
  let colorIndex = 0;

  function getSpeakerColor(name) {
    if (!speakerColorMap.has(name)) {
      speakerColorMap.set(name, SPEAKER_COLORS[colorIndex % SPEAKER_COLORS.length]);
      colorIndex++;
    }
    return speakerColorMap.get(name);
  }

  // ─── Build DOM ──────────────────────────────────────────────
  function buildOverlay() {
    // Inject styles
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    // Root
    const overlay = document.createElement('div');
    overlay.id = 'caption-translate-overlay';

    // Header
    const header = document.createElement('div');
    header.id = 'cto-header';

    const title = document.createElement('div');
    title.id = 'cto-title';
    title.innerHTML = `
      <div id="cto-status-dot" class="inactive"></div>
      <span class="cto-flag">🇻🇳</span>
      <span>Phụ đề dịch thuật</span>
    `;

    const controls = document.createElement('div');
    controls.id = 'cto-controls';

    // Font size decrease button
    const btnSmaller = document.createElement('button');
    btnSmaller.className = 'cto-btn';
    btnSmaller.title = 'Chữ nhỏ hơn';
    btnSmaller.textContent = 'A−';

    // Font size increase button
    const btnLarger = document.createElement('button');
    btnLarger.className = 'cto-btn';
    btnLarger.title = 'Chữ lớn hơn';
    btnLarger.textContent = 'A+';

    // Toggle/hide button
    const btnClose = document.createElement('button');
    btnClose.className = 'cto-btn';
    btnClose.title = 'Ẩn overlay (Alt+T để bật lại)';
    btnClose.textContent = '×';
    btnClose.style.fontSize = '16px';

    controls.append(btnSmaller, btnLarger, btnClose);
    header.append(title, controls);

    // Body
    const body = document.createElement('div');
    body.id = 'cto-body';

    const empty = document.createElement('div');
    empty.id = 'cto-empty';
    empty.textContent = 'Đang chờ phụ đề...';
    body.appendChild(empty);

    // Resize handle
    const resizeHandle = document.createElement('div');
    resizeHandle.id = 'cto-resize-handle';
    resizeHandle.innerHTML = `
      <svg viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M9 1L1 9M9 5L5 9M9 9" stroke="white" stroke-width="1.5" stroke-linecap="round"/>
      </svg>
    `;

    overlay.append(header, body, resizeHandle);
    document.body.appendChild(overlay);

    return { overlay, header, body, empty, btnClose, btnSmaller, btnLarger, resizeHandle };
  }

  // ─── Draggable logic ────────────────────────────────────────
  function makeDraggable(overlay, dragHandle) {
    let isDragging = false;
    let startX, startY, startLeft, startTop;

    function toAbsolutePosition() {
      // Switch from transform-based centering to absolute left/top
      const rect = overlay.getBoundingClientRect();
      overlay.style.left = rect.left + 'px';
      overlay.style.top = rect.top + 'px';
      overlay.style.bottom = 'auto';
      overlay.style.transform = 'none';
    }

    dragHandle.addEventListener('mousedown', (e) => {
      if (e.target.closest('.cto-btn')) return; // Don't drag when clicking buttons
      isDragging = true;
      toAbsolutePosition();

      startX = e.clientX;
      startY = e.clientY;
      startLeft = parseInt(overlay.style.left, 10);
      startTop = parseInt(overlay.style.top, 10);

      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
      e.preventDefault();
    });

    function onMove(e) {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      let newLeft = startLeft + dx;
      let newTop = startTop + dy;

      // Clamp within viewport
      const maxLeft = window.innerWidth - overlay.offsetWidth;
      const maxTop = window.innerHeight - overlay.offsetHeight;
      newLeft = Math.max(0, Math.min(newLeft, maxLeft));
      newTop = Math.max(0, Math.min(newTop, maxTop));

      overlay.style.left = newLeft + 'px';
      overlay.style.top = newTop + 'px';
    }

    function onUp() {
      isDragging = false;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      // Save position to storage
      chrome.storage.local.set({
        overlayPosition: { left: overlay.style.left, top: overlay.style.top }
      });
    }
  }

  // ─── Resizable logic ────────────────────────────────────────
  function makeResizable(overlay, resizeHandle) {
    let isResizing = false;
    let startX, startWidth;

    resizeHandle.addEventListener('mousedown', (e) => {
      isResizing = true;
      startX = e.clientX;
      startWidth = overlay.offsetWidth;
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
      e.preventDefault();
      e.stopPropagation();
    });

    function onMove(e) {
      if (!isResizing) return;
      const newWidth = Math.max(320, Math.min(900, startWidth + (e.clientX - startX)));
      overlay.style.minWidth = newWidth + 'px';
      overlay.style.width = newWidth + 'px';
    }

    function onUp() {
      isResizing = false;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    }
  }

  // ─── Lines management ───────────────────────────────────────
  let lines = []; // Array of { key, el, speaker, timeoutId }
  let currentFontSize = 17; // px
  let isEmpty = true;

  function setEmpty(state) {
    isEmpty = state;
  }

  function updateEmptyState(body, empty) {
    if (lines.length === 0) {
      empty.style.display = 'block';
    } else {
      empty.style.display = 'none';
    }
  }

  function buildLineEl(speaker, translatedText) {
    const line = document.createElement('div');
    line.className = 'cto-line';

    const spEl = document.createElement('span');
    spEl.className = 'cto-speaker';
    spEl.textContent = speaker;
    spEl.style.color = getSpeakerColor(speaker);

    const textEl = document.createElement('span');
    textEl.className = 'cto-text';
    textEl.textContent = translatedText;
    textEl.style.fontSize = currentFontSize + 'px';

    line.append(spEl, textEl);
    return line;
  }

  // ─── Main API ───────────────────────────────────────────────
  let overlayEl, bodyEl, emptyEl, statusDot;
  let isVisible = true;

  function init() {
    const { overlay, header, body, empty, btnClose, btnSmaller, btnLarger, resizeHandle } = buildOverlay();
    overlayEl = overlay;
    bodyEl = body;
    emptyEl = empty;
    statusDot = document.getElementById('cto-status-dot');

    // Restore saved position
    chrome.storage.local.get('overlayPosition', ({ overlayPosition }) => {
      if (overlayPosition) {
        overlay.style.left = overlayPosition.left;
        overlay.style.top = overlayPosition.top;
        overlay.style.bottom = 'auto';
        overlay.style.transform = 'none';
      }
    });

    // Restore visibility preference
    chrome.storage.local.get('overlayVisible', ({ overlayVisible }) => {
      if (overlayVisible === false) {
        overlay.classList.add('hidden');
        isVisible = false;
      }
    });

    makeDraggable(overlay, header);
    makeResizable(overlay, resizeHandle);

    // Buttons
    btnClose.addEventListener('click', () => api.hide());

    btnSmaller.addEventListener('click', () => {
      currentFontSize = Math.max(11, currentFontSize - 2);
      bodyEl.querySelectorAll('.cto-text').forEach(el => {
        el.style.fontSize = currentFontSize + 'px';
      });
    });

    btnLarger.addEventListener('click', () => {
      currentFontSize = Math.min(28, currentFontSize + 2);
      bodyEl.querySelectorAll('.cto-text').forEach(el => {
        el.style.fontSize = currentFontSize + 'px';
      });
    });
  }

  const api = {
    showTranslation(captionKey, speaker, originalText, translatedText) {
      if (!overlayEl) return;

      // Activate status dot
      statusDot.classList.remove('inactive');

      // Check if this captionKey already has a line
      const existing = lines.find(l => l.key === captionKey);
      if (existing) {
        // ✅ FIX: bail early if text is identical — stops DOM thrashing & flicker
        const textEl = existing.el.querySelector('.cto-text');
        if (textEl && textEl.textContent === translatedText) return;

        // Text actually changed (partial→final update): update in place, no re-animation
        clearTimeout(existing.timeoutId);
        if (textEl) {
          textEl.textContent = translatedText;
          textEl.style.fontSize = currentFontSize + 'px';
        }
        existing.timeoutId = setTimeout(() => removeLine(captionKey), LINE_TTL_MS);
        return;
      }

      // Enforce max lines: immediately remove oldest (don't wait for fade)
      while (lines.length >= MAX_LINES) {
        const oldest = lines[0];
        clearTimeout(oldest.timeoutId);
        oldest.el.remove();
        lines.shift();
      }

      // Create new line element
      const lineEl = buildLineEl(speaker, translatedText);
      bodyEl.insertBefore(lineEl, emptyEl);

      const timeoutId = setTimeout(() => removeLine(captionKey), LINE_TTL_MS);
      lines.push({ key: captionKey, el: lineEl, speaker, timeoutId });

      updateEmptyState(bodyEl, emptyEl);

      // Show overlay if hidden
      if (!isVisible) api.show();
    },

    toggle() {
      if (isVisible) api.hide(); else api.show();
    },

    show() {
      if (!overlayEl) return;
      overlayEl.classList.remove('hidden');
      isVisible = true;
      chrome.storage.local.set({ overlayVisible: true });
    },

    hide() {
      if (!overlayEl) return;
      overlayEl.classList.add('hidden');
      isVisible = false;
      chrome.storage.local.set({ overlayVisible: false });
    },
  };

  function fadeOutLine(captionKey) {
    const idx = lines.findIndex(l => l.key === captionKey);
    if (idx === -1) return;

    const line = lines[idx];
    clearTimeout(line.timeoutId);
    
    // FIX CHÍ MẠNG: Xóa khỏi mảng quản lý NGAY LẬP TỨC. 
    // Không đợi 400ms nữa. Nếu không có dòng này, các phụ đề mới
    // chen ngang trong lúc đang mờ sẽ làm sai thứ tự mảng (stale idx).
    lines.splice(idx, 1);
    
    line.el.classList.add('fading');
    
    setTimeout(() => {
      line.el.remove();
      updateEmptyState(bodyEl, emptyEl);
      if (lines.length === 0) statusDot.classList.add('inactive');
    }, FADE_DURATION_MS);
  }

  function removeLine(captionKey) {
    fadeOutLine(captionKey);
  }

  // ─── Keyboard shortcut: Alt+T to toggle ─────────────────────
  document.addEventListener('keydown', (e) => {
    if (e.altKey && e.key === 't') {
      api.toggle();
    }
  });

  // ─── Listen for toggle from popup/background ─────────────────
  chrome.runtime.onMessage.addListener((request) => {
    if (request.message === 'toggle_overlay') api.toggle();
    if (request.message === 'show_overlay') api.show();
    if (request.message === 'hide_overlay') api.hide();
  });

  // ─── Boot ────────────────────────────────────────────────────
  init();
  window.__captionOverlay = api;
  console.log('[CaptionOverlay] Overlay ready. Alt+T to toggle.');
})();
