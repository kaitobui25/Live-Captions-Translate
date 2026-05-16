// =============================================================
// test-api.js  —  Quick API key + translation test
// Run: node test-api.js
// =============================================================
// Tests the Google Translate API directly (without the server)
// Use this to verify your API key works before starting the app.
// =============================================================

require('dotenv').config();

const TEST_TEXT  = 'こんにちは、皆さん。今日の会議を始めましょう。';
const SOURCE     = process.env.SOURCE_LANG || 'ja';
const TARGET     = process.env.TARGET_LANG || 'vi';
const API_KEY    = process.env.GOOGLE_API_KEY;

async function run() {
  console.log('');
  console.log('=== Google Translate API Test ===');
  console.log(`  Source : ${SOURCE}`);
  console.log(`  Target : ${TARGET}`);
  console.log(`  Text   : ${TEST_TEXT}`);
  console.log('');

  if (!API_KEY || API_KEY === 'YOUR_GOOGLE_API_KEY_HERE') {
    console.error('❌  GOOGLE_API_KEY is not set in .env');
    console.error('   Edit .env and replace YOUR_GOOGLE_API_KEY_HERE with your real key.');
    process.exit(1);
  }

  const url = `https://translation.googleapis.com/language/translate/v2?key=${API_KEY}`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: TEST_TEXT, source: SOURCE, target: TARGET, format: 'text' }),
    });

    const json = await res.json();

    if (!res.ok) {
      console.error('❌  API error:', res.status);
      console.error('   Response:', JSON.stringify(json, null, 2));
      process.exit(1);
    }

    const translated = json.data.translations[0].translatedText;
    console.log('✅  Translation OK!');
    console.log(`  Result : ${translated}`);
    console.log('');
    console.log('You can now start the proxy server with: npm start');
    console.log('');
  } catch (err) {
    console.error('❌  Network error:', err.message);
    process.exit(1);
  }
}

run();
