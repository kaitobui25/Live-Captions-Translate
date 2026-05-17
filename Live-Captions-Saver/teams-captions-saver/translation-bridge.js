// =============================================================
// translation-bridge.js  —  Content Script (runs on Teams page)
// =============================================================
// Responsibilities:
//  1. Watch the captions MutationObserver for new/updated captions
//  2. Debounce per caption key (800ms) — avoids translating partials
//  3. Force-flush when a caption key disappears from DOM
//  4. Send translate_caption to background worker
//  5. Receive show_translation back → hand off to overlay.js
//
// BUG FIX (v2):
//  - Added `translatedCache` Map to prevent re-translating captions
//    that are still visible in DOM after their debounce fired.
//    Root cause of duplication: after pending.delete(key), next
//    scanCaptions() would see the key still in DOM and re-schedule.
// =============================================================

(function () {
  'use strict';

  // Guard: only init once per page load
  if (window.__translationBridgeLoaded) return;
  window.__translationBridgeLoaded = true;

  const DEBOUNCE_MS    = 1100; // Tăng lên 1500ms để chờ Teams sửa chữ xong mới dịch
  const FLUSH_CHECK_MS = 700;  // How often to check for disappeared captions
  let SOURCE_LANG    = 'auto';
  let TARGET_LANG    = 'vi';

  // Load language settings
  chrome.storage.sync.get(['sourceLanguage', 'targetLanguage'], function(result) {
    if (result.sourceLanguage) {
      SOURCE_LANG = result.sourceLanguage;
    }
    if (result.targetLanguage) {
      TARGET_LANG = result.targetLanguage;
    }
  });

  // Listen for changes
  chrome.storage.onChanged.addListener(function(changes, namespace) {
    if (namespace === 'sync') {
      if (changes.sourceLanguage) {
        SOURCE_LANG = changes.sourceLanguage.newValue;
      }
      if (changes.targetLanguage) {
        TARGET_LANG = changes.targetLanguage.newValue;
      }
    }
  });

  const CAPTION_SELECTOR = "[data-tid='closed-caption-v2-window-wrapper'], [data-tid='closed-captions-renderer'], [data-tid*='closed-caption']";
  const MESSAGE_SELECTOR = '.fui-ChatMessageCompact';
  const TEXT_SELECTOR    = '[data-tid="closed-caption-text"]';
  const AUTHOR_SELECTOR  = '[data-tid="author"]';

  // --- State ---

  // Captions waiting for debounce: captionKey → { timer, text, speaker }
  const pending = new Map();

  // ✅ FIX: Track what we've already translated.
  // captionKey → text that was sent for translation.
  // Prevents re-translating the same (key, text) pair while the DOM
  // element is still visible after its debounce has fired.
  const translatedCache = new Map();

  // Last N translated items for context (Phase 2 ready)
  const translationContext = [];
  const CONTEXT_WINDOW = 3;

  // --- Logging ---
  function log(...args) {
    console.log('[CaptionTranslate]', ...args);
  }

  // --- Translation request ---
  async function requestTranslation(captionKey, speaker, text) {
    // Mark as "in-flight / done" BEFORE the async call so no duplicate
    // can sneak in during the await.
    translatedCache.set(captionKey, text);

    if (SOURCE_LANG === TARGET_LANG) {
      if (window.__captionOverlay) {
        window.__captionOverlay.showTranslation(captionKey, speaker, text, text);
      }
      return;
    }

    try {
      const response = await chrome.runtime.sendMessage({
        message:    'translate_caption',
        captionKey,
        speaker,
        text,
        sourceLang: SOURCE_LANG,
        targetLang: TARGET_LANG,
        context:    [...translationContext],
      });

      if (response && response.translatedText) {
        translationContext.push({ speaker, text, translated: response.translatedText });
        if (translationContext.length > CONTEXT_WINDOW) translationContext.shift();
      }
    } catch (err) {
      // Background worker may not be ready yet, or proxy not running.
      // Remove from cache so it can be retried on next scan.
      translatedCache.delete(captionKey);
      log('Translation request failed:', err.message);
    }
  }

  // Hàm phụ: Xóa dấu câu ở cuối để so sánh (Teams hay tự thêm dấu chấm sau khi ngừng nói)
  function normalizeText(t) {
    if (!t) return '';
    return t.replace(/[。、！？.!?,\s]+$/, '');
  }

  // --- Debounce logic per caption key ---
  function scheduleTranslation(captionKey, speaker, text) {
    // ✅ FIX: Bỏ qua nếu câu mới chỉ khác câu cũ cái dấu chấm/phẩy ở cuối.
    // Chống dịch 2 lần cho cùng 1 nội dung.
    const cachedText = translatedCache.get(captionKey);
    if (cachedText && normalizeText(cachedText) === normalizeText(text)) return;

    const existing = pending.get(captionKey);

    // Cập nhật lại thời gian chờ, không reset timer nếu chỉ khác dấu câu
    if (existing && normalizeText(existing.text) === normalizeText(text)) return;

    // Text changed (partial caption update) → restart the debounce timer
    if (existing) clearTimeout(existing.timer);

    const timer = setTimeout(() => {
      const entry = pending.get(captionKey);
      if (entry) {
        log(`Debounce fired: "${entry.text.substring(0, 50)}"`);
        requestTranslation(captionKey, entry.speaker, entry.text);
        pending.delete(captionKey);
      }
    }, DEBOUNCE_MS);

    pending.set(captionKey, { timer, text, speaker });
  }

  // --- Flush captions that disappeared from DOM ---
  function flushDisappearedCaptions(activeCaptionKeys) {
    // Flush pending that left the DOM
    for (const [key, entry] of pending.entries()) {
      if (!activeCaptionKeys.has(key)) {
        log(`Caption "${key}" disappeared — flushing.`);
        clearTimeout(entry.timer);
        // Only flush if we haven't already translated this text
        if (translatedCache.get(key) !== entry.text) {
          requestTranslation(key, entry.speaker, entry.text);
        }
        pending.delete(key);
      }
    }

    // LỖI NHẤP NHÁY: KHÔNG được xóa translatedCache ngay khi DOM biến mất.
    // Vì Teams hay có trò "virtual scroll", giấu DOM đi rồi chốc nữa hiện lại.
    // Nếu xóa đi, chốc nữa hiện lại nó lại dịch từ đầu -> nhấp nháy loạn lên.
    // Cách sửa: Giữ nguyên cache. Giới hạn size để chống tràn bộ nhớ là đủ.
    if (translatedCache.size > 1500) {
      const firstKey = translatedCache.keys().next().value;
      translatedCache.delete(firstKey);
    }
  }

  // --- Scan captions container ---
  function scanCaptions() {
    const container = document.querySelector(CAPTION_SELECTOR);
    if (!container) return;

    const elements = container.querySelectorAll(MESSAGE_SELECTOR);
    const activeCaptionKeys = new Set();

    elements.forEach(el => {
      const textEl   = el.querySelector(TEXT_SELECTOR);
      const authorEl = el.querySelector(AUTHOR_SELECTOR);
      if (!textEl || !authorEl) return;

      const text    = textEl.innerText.trim();
      const speaker = authorEl.innerText.trim();
      if (!text) return;

      const key = el.getAttribute('data-caption-id');
      if (!key) return; // content_script.js assigns this; wait until set

      activeCaptionKeys.add(key);
      scheduleTranslation(key, speaker, text);
    });

    flushDisappearedCaptions(activeCaptionKeys);
  }

  // --- MutationObserver: watch captions container ---
  let observer         = null;
  let observedContainer = null;

  function attachObserver(container) {
    if (observedContainer === container) return;
    if (observer) observer.disconnect();

    observer = new MutationObserver(() => scanCaptions());
    observer.observe(container, {
      childList:     true,
      subtree:       true,
      characterData: true,
    });
    observedContainer = container;
    log('Observer attached to captions container.');
    scanCaptions();
  }

  // --- Periodically find and attach to captions container ---
  function findAndAttach() {
    const container = document.querySelector(CAPTION_SELECTOR);
    if (container) {
      attachObserver(container);
    } else if (observer) {
      observer.disconnect();
      observer          = null;
      observedContainer = null;
    }
  }

  setInterval(findAndAttach, 2000);
  findAndAttach();

  // Flush check: catch captions that disappeared between mutations
  setInterval(() => {
    if (pending.size > 0) scanCaptions();
  }, FLUSH_CHECK_MS);

  // --- Receive translated results from background worker ---
  chrome.runtime.onMessage.addListener((request) => {
    if (request.message === 'show_translation') {
      if (window.__captionOverlay) {
        window.__captionOverlay.showTranslation(
          request.captionKey,
          request.speaker,
          request.originalText,
          request.translatedText
        );
      }
    }
  });

  log('Translation bridge v2 loaded (JA → VI).');
})();
