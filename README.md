# Teams Live Caption Translation

Real-time subtitle translation overlay for Microsoft Teams with customizable source and target languages.

## How it works

```
Teams captions (Japanese)
  └── Chrome Extension content_script.js  (existing, unchanged)
  └── translation-bridge.js               (NEW — debounce + send)
        │  chrome.runtime.sendMessage
        ▼
  service_worker.js                       (NEW handler)
        │  HTTP POST
        ▼
  proxy-server/server.js                  (Node.js + Express)
        └── providers/google.js           (Google Cloud Translation)
        │  response
        ▼
  overlay.js                              (NEW — draggable subtitle UI)
```

## Quick Start

### Step 1 — Configure API key

```bash
cd Translation-System/proxy-server
```

Edit `.env`:
```
GOOGLE_API_KEY=your_actual_key_here
```

> Get a key at: https://console.cloud.google.com/apis/credentials  
> Enable the **Cloud Translation API** for your project.

### Step 2 — Start proxy server

**Method 1 (Easy):**
Double-click `start-proxy.bat` in the project root folder.

**Method 2 (Terminal):**
```bash
cd Translation-System/proxy-server
npm start
```

You should see:
```
╔══════════════════════════════════════════════════╗
║   Teams Caption Translation Proxy — RUNNING      ║
╚══════════════════════════════════════════════════╝
  URL:       http://localhost:3001
  Provider:  google
  Route:     Dynamic (Configured via Extension)
```

### Step 3 — Load extension in Chrome

1. Open `chrome://extensions/`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked**
4. Select: `Live-Captions-Saver/teams-captions-saver/`

### Step 4 — Use it

1. Go to [teams.microsoft.com](https://teams.microsoft.com)
2. Join a meeting
3. Click the extension icon to open the popup settings.
4. Select your **Source Language** (default: Auto-detect) and **Target Language** (e.g., Vietnamese, Japanese, English).
5. Enable live captions in Teams (More → Language and speech → Turn on live captions)
7. When you save your transcript (or when auto-save triggers), the extension will automatically download two files: the original meeting transcript, and a `_translated.txt` file containing the side-by-side translation.

## Key Features

- **Real-time translation overlay**: Drag, resize, and toggle visibility.
- **Dynamic language routing**: Set your Source and Target languages from the extension popup.
- **Dual Transcript Export**: Save the transcript and automatically get a translated version: `[12:23:07 AM] Speaker: [Translate] auto→ja: "Hôm nay thời tiết thế nào?" → "今日の天気はどうですか？"`
## Overlay Controls

| Action | How |
|---|---|
| **Drag** overlay | Click and drag the header bar |
| **Resize** width | Drag the ▗ handle (bottom-right) |
| **Hide** overlay | Click the `×` button |
| **Toggle** show/hide | Press `Alt + T` |
| **Font size** | Click `A−` or `A+` buttons |

## Customization

### Adjust Translation Speed vs Stability
Teams updates live captions constantly as a person speaks. To prevent the translation from flickering or translating twice, the extension waits a short amount of time before translating.

You can customize this wait time by editing `Live-Captions-Saver/teams-captions-saver/translation-bridge.js`:
```javascript
// Line 25
const DEBOUNCE_MS = 1100; 
```
* **Decrease (e.g., `900`)**: Translations appear faster, but might flicker or translate twice if the speaker pauses.
* **Increase (e.g., `2000`)**: Translations wait longer to appear, but are highly stable and accurate.

## File Structure

```
Live-Captions-Translate/
├── Live-Captions-Saver/
│   └── teams-captions-saver/          ← Chrome extension
│       ├── manifest.json              ← updated (v4.9.0)
│       ├── content_script.js          ← UNCHANGED
│       ├── translation-bridge.js      ← NEW: debounce + translate
│       ├── overlay.js                 ← NEW: subtitle overlay UI
│       └── service_worker.js          ← +translate_caption handler
│
└── Translation-System/
    └── proxy-server/                  ← Node.js proxy
        ├── server.js
        ├── routes/translate.js
        ├── providers/
        │   └── google.js              ← swap here for DeepL/OpenAI
        ├── .env                       ← your config (not committed)
        └── .env.example
```

## Changing Translation Provider

To switch to DeepL (Phase 2):
1. Create `providers/deepl.js` with the same signature:
   ```js
   async function translate(text, sourceLang, targetLang) { ... }
   module.exports = { translate };
   ```
2. Set `PROVIDER=deepl` in `.env`
3. Restart server

## Troubleshooting

| Problem | Fix |
|---|---|
| No translation appearing | Check proxy is running at http://localhost:3001/health |
| "GOOGLE_API_KEY is not set" | Edit `.env`, restart server |
| Captions captured but not translated | Check Chrome DevTools console (F12) for `[CaptionTranslate]` logs |
| Overlay not visible | Press `Alt+T` to toggle |
| Extension not loading | Reload at `chrome://extensions/` |
| Translation updates multiple times | Increase `DEBOUNCE_MS` in `translation-bridge.js` to `2000` |
| Overlay stays too long / accumulates | Ensure you reloaded the extension after updates (`v4.9.0`) |
