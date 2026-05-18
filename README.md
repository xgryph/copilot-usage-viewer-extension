# Copilot Usage Viewer

A browser extension that replaces the capped 100% usage display on GitHub's Copilot features page with real numbers — actual percentage used, request counts, and reset date.

GitHub caps the displayed premium request percentage at 100% even if you've gone far beyond your limit. This extension calls the same entitlement API the page uses and shows you the truth.

## What it shows

- Real usage percentage (e.g. 996.7%)
- Requests used vs. your plan limit
- How many requests over limit (or remaining)
- Plan reset date
- Whether overages are enabled

## Repo structure

```
copilot-usage-viewer/
  chrome/          Chrome extension (Manifest V3)
    manifest.json
    content.js
    content.css
    icons/         Add PNG icons here for Web Store publishing (see below)
  README.md
  .gitignore
```

Firefox support is planned — it will live in a `firefox/` directory using a WebExtension-compatible manifest.

---

## Testing locally in Chrome

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode** (toggle in the top right)
3. Click **Load unpacked** and select the `chrome/` directory
4. Navigate to `https://github.com/settings/copilot/features`
5. The Premium requests section will be replaced with the enhanced view

To reload after code changes: click the refresh icon on the extension card in `chrome://extensions`, then hard-refresh the GitHub page (`Ctrl+Shift+R` / `Cmd+Shift+R`).

### Verifying the API response

Open DevTools on the features page, go to the Network tab, and filter for `entitlement`. You should see a request to `https://github.com/github-copilot/chat/entitlement` returning JSON with `quotas.limits.premiumInteractions` and `quotas.remaining.premiumInteractions`.

---

## Publishing to the Chrome Web Store

### Prerequisites

- A [Chrome Web Store developer account](https://chrome.google.com/webstore/devconsole) ($5 one-time registration fee)
- PNG icons at three sizes (required for store listing)

### Adding icons

Create PNG icons and place them at:

```
chrome/icons/icon16.png
chrome/icons/icon48.png
chrome/icons/icon128.png
```

Then add to `chrome/manifest.json`:

```json
"icons": {
  "16":  "icons/icon16.png",
  "48":  "icons/icon48.png",
  "128": "icons/icon128.png"
}
```

A quick way to generate them from an SVG:

```bash
# macOS with Inkscape or rsvg-convert
rsvg-convert -w 128 -h 128 icon.svg -o chrome/icons/icon128.png
rsvg-convert -w 48  -h 48  icon.svg -o chrome/icons/icon48.png
rsvg-convert -w 16  -h 16  icon.svg -o chrome/icons/icon16.png
```

### Packaging and submitting

1. Zip the `chrome/` directory contents (not the directory itself):
   ```bash
   cd chrome && zip -r ../copilot-usage-viewer.zip . && cd ..
   ```
2. Go to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)
3. Click **New item** and upload the zip
4. Fill in the store listing (name, description, screenshots)
5. Under **Privacy**, declare that the extension accesses `github.com` to read Copilot usage data on behalf of the signed-in user
6. Submit for review (typically 1–3 business days)

---

## How it works

The extension injects a content script on `https://github.com/settings/copilot/features`. It:

1. Waits for the `#copilot-overages-usage` element to appear in the DOM (handles GitHub's dynamic rendering)
2. Simultaneously fetches `https://github.com/github-copilot/chat/entitlement` using your existing session cookies
3. Calculates real usage: `used = limit − remaining`, `percentage = used / limit × 100`
4. Replaces the element's content with the enhanced display

No data is sent anywhere — everything stays between your browser and GitHub.
