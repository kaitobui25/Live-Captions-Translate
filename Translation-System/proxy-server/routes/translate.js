// =============================================================
// POST /translate  —  translation route
// =============================================================
// Body: { text, sourceLang?, targetLang?, context? }
// Response: { translatedText, sourceLang, targetLang }
// =============================================================

const express = require('express');
const router = express.Router();

// --- Provider loader ---
// To switch providers: change PROVIDER in .env to 'deepl' or 'openai'
// and create providers/deepl.js with the same export signature.
function loadProvider() {
  const name = process.env.PROVIDER || 'google';
  try {
    return require(`../providers/${name}.js`);
  } catch {
    console.warn(`[Translate] Provider '${name}' not found, falling back to google.`);
    return require('../providers/google.js');
  }
}

// --- Simple in-memory cache ---
// Avoids re-translating identical text within the same server session.
const cache = new Map();
const CACHE_MAX_SIZE = 500;

function getCached(text, targetLang) {
  return cache.get(`${targetLang}::${text}`);
}

function setCache(text, targetLang, result) {
  if (cache.size >= CACHE_MAX_SIZE) {
    // Remove oldest entry
    cache.delete(cache.keys().next().value);
  }
  cache.set(`${targetLang}::${text}`, result);
}

// --- Route handler ---
router.post('/', async (req, res) => {
  const {
    text,
    sourceLang = process.env.SOURCE_LANG || 'ja',
    targetLang = process.env.TARGET_LANG || 'vi',
    context = [],  // Reserved for Phase 2: context-aware translation
  } = req.body;

  // Validate
  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'text is required and must be a string' });
  }

  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return res.status(400).json({ error: 'text must not be empty' });
  }

  // Bypass translation if source and target languages are the same
  if (sourceLang === targetLang) {
    return res.json({ translatedText: trimmed, sourceLang, targetLang, cached: true });
  }

  // Cache hit
  const cached = getCached(trimmed, targetLang);
  if (cached) {
    console.log(`[Translate] Cache hit: "${trimmed.substring(0, 40)}..."`);
    return res.json({ translatedText: cached, sourceLang, targetLang, cached: true });
  }

  // Translate
  try {
    const provider = loadProvider();
    const translatedText = await provider.translate(trimmed, sourceLang, targetLang);

    setCache(trimmed, targetLang, translatedText);

    console.log(`[Translate] ${sourceLang}→${targetLang}: "${trimmed.substring(0, 40)}" → "${translatedText.substring(0, 40)}"`);

    return res.json({ translatedText, sourceLang, targetLang, cached: false });
  } catch (error) {
    console.error('[Translate] Error:', error.message);
    return res.status(500).json({ error: error.message });
  }
});

module.exports = router;
