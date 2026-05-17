// =============================================================
// Google Cloud Translation API v2 provider
// =============================================================
// To swap to DeepL or OpenAI: create providers/deepl.js with the
// same exported signature: translate(text, sourceLang, targetLang)
// =============================================================

const GOOGLE_TRANSLATE_URL = 'https://translation.googleapis.com/language/translate/v2';

/**
 * Translate text using Google Cloud Translation API v2 (REST).
 * @param {string} text        - Text to translate
 * @param {string} sourceLang  - BCP-47 source language code (e.g. 'ja')
 * @param {string} targetLang  - BCP-47 target language code (e.g. 'vi')
 * @returns {Promise<string>}  - Translated text
 */
async function translate(text, sourceLang, targetLang) {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error('GOOGLE_API_KEY is not set in .env');
  }

  const url = `${GOOGLE_TRANSLATE_URL}?key=${apiKey}`;

  const body = {
    q: text,
    target: targetLang,
    format: 'text',
  };

  if (sourceLang && sourceLang !== 'auto') {
    body.source = sourceLang;
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google Translate API error ${response.status}: ${errorBody}`);
  }

  const data = await response.json();
  return data.data.translations[0].translatedText;
}

module.exports = { translate };
