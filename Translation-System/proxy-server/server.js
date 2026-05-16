// =============================================================
// Teams Caption Translation Proxy Server
// =============================================================
// Runs locally on http://localhost:3001
// Chrome extension connects to: POST /translate
// =============================================================

require('dotenv').config();
const express = require('express');
const cors = require('cors');

const translateRoute = require('./routes/translate.js');

const PORT = process.env.PORT || 3001;
const app = express();

// --- CORS ---
// Allow Chrome extensions (chrome-extension://*) + local dev
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (curl, Postman) and chrome-extension://
    if (!origin || origin.startsWith('chrome-extension://') || origin === 'null') {
      return callback(null, true);
    }
    callback(null, true); // Allow all origins in local dev
  },
}));

// --- Body parsing ---
app.use(express.json());

// --- Health check ---
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    provider: process.env.PROVIDER || 'google',
    sourceLang: process.env.SOURCE_LANG || 'ja',
    targetLang: process.env.TARGET_LANG || 'vi',
    timestamp: new Date().toISOString(),
  });
});

// --- Routes ---
app.use('/translate', translateRoute);

// --- 404 catch-all ---
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// --- Start ---
app.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════════════════╗');
  console.log('║   Teams Caption Translation Proxy — RUNNING      ║');
  console.log('╚══════════════════════════════════════════════════╝');
  console.log(`  URL:      http://localhost:${PORT}`);
  console.log(`  Provider: ${process.env.PROVIDER || 'google'}`);
  console.log(`  Route:    ${process.env.SOURCE_LANG || 'ja'} → ${process.env.TARGET_LANG || 'vi'}`);
  console.log('');
  console.log('  Health:   GET  http://localhost:' + PORT + '/health');
  console.log('  Translate: POST http://localhost:' + PORT + '/translate');
  console.log('');
});
