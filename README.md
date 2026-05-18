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
  src/               Shared source (edit here)
    content.js
    content.css
  chrome/            Chrome extension (Manifest V3)
    manifest.json
    content.js  →    symlink to ../src/content.js
    content.css →    symlink to ../src/content.css
    icons/           Symlinks to root icon*.png files
  firefox/           Firefox extension (Manifest V3, gecko)
    manifest.json
    content.js  →    symlink to ../src/content.js
    content.css →    symlink to ../src/content.css
    icons/           Symlinks to root icon*.png files
  scripts/
    package-chrome.sh
    package-firefox.sh
  icon16.png         Source icons (referenced by both browser dirs)
  icon48.png
  icon128.png
  README.md
  .gitignore
```

`src/` is the single source of truth. Both browser directories symlink to it, so editing one file updates both extensions automatically.

---

## Testing locally in Chrome

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode** (toggle in the top right)
3. Click **Load unpacked** and select the `chrome/` directory
4. Navigate to `https://github.com/settings/copilot/features`
5. The Premium requests section will be replaced with the enhanced view

To reload after code changes: click the refresh icon on the extension card in `chrome://extensions`, then hard-refresh the GitHub page (`Ctrl+Shift+R` / `Cmd+Shift+R`).

## Testing locally in Firefox

**Option A — Temporary install (no web-ext required):**

1. Open Firefox and go to `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on**
3. Navigate into the `firefox/` directory and select `manifest.json`
4. Go to `https://github.com/settings/copilot/features`

Temporary installs are removed when Firefox restarts.

**Option B — Persistent install with web-ext:**

```bash
npm install -g web-ext
web-ext run --source-dir firefox/
```

`web-ext` auto-reloads the extension when `src/` files change.

### Verifying the API response

Open DevTools on the features page, go to the Network tab, and filter for `entitlement`. You should see a GET to `https://github.com/github-copilot/chat/entitlement` returning JSON with `quotas.limits.premiumInteractions` and `quotas.remaining.premiumInteractions`.

---

## Publishing

### Packaging

```bash
scripts/package-chrome.sh   # → dist/copilot-usage-viewer-chrome-v1.0.0.zip
scripts/package-firefox.sh  # → dist/copilot-usage-viewer-firefox-v1.0.0.zip
```

Both scripts dereference symlinks so the zip contains real files. The version is read from the relevant `manifest.json` automatically.

### Releasing updates

1. Bump `"version"` in `chrome/manifest.json` **and** `firefox/manifest.json`
2. Re-run the packaging scripts
3. Upload the new zip to each store dashboard — stores do not pull automatically

---

### Chrome Web Store

**One-time setup**

- Register at the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) — $5 one-time fee, billed to a Google account
- You must verify your developer identity before publishing

**Listing requirements** (prepare these before submitting)

| Asset | Spec |
|---|---|
| Name | Already in manifest: "Copilot Usage Viewer" |
| Short description | 132 chars max — already in manifest |
| Detailed description | Plain text, no HTML |
| Screenshots | At least 1, exactly 1280×800 or 640×400 px PNG/JPG |
| Small promo tile | 440×280 px PNG (required for featuring, good to have) |
| Category | **Productivity** or **Developer Tools** |

**Privacy practices** — Chrome requires you to declare every permission. For this extension:

- Tick "This extension does not collect or use any user data"
- Under `host_permissions`, justify `https://github.com/*`: *"The extension reads the user's Copilot entitlement data from github.com to display accurate usage statistics. No data leaves the browser."*
- You do **not** need a privacy policy URL if you declare no data collection

**Submission and review**

- First submission: review typically takes 1–7 business days; subsequent updates are usually faster
- Chrome's automated systems sometimes flag new extensions — if rejected, the reason is shown in the dashboard and you can resubmit after addressing it
- Rejection for "single purpose" policy is common: the description must clearly state the extension does one specific thing (ours does — it enhances one page)

---

### Firefox Add-ons (AMO)

**One-time setup**

- Create or log in with a Firefox account at [addons.mozilla.org](https://addons.mozilla.org/developers/) — free
- No registration fee

**Listing requirements**

| Asset | Spec |
|---|---|
| Name | "Copilot Usage Viewer" |
| Summary | 250 chars max |
| Description | Supports basic HTML |
| Screenshots | Up to 5, min 200×150 px, recommended 700×525 px |
| Category | **Productivity** |

**Source code submission**

AMO requires submitting source code when extensions are minified or built from source. Because this extension has no build step (the zip IS the source), you can tick *"No, I'm not using any build tools"* and you will not need to submit a separate source zip.

**Review**

- AMO has two tracks: **Listed** (public, reviewed by Mozilla) and **Unlisted** (self-distributed, auto-signed only)
- Listed extensions go through human review — typically a few days to a couple of weeks for new submissions
- If you just want it for personal use, choose **Unlisted** — it gets an automated signature within minutes and you distribute the signed `.xpi` yourself (no store page)
- To switch tracks later, you can change the listing status in the developer hub

**Signing requirement**

Firefox requires all extensions to be signed by Mozilla — you cannot sideload an unsigned `.xpi` in release builds (only in Developer Edition / Nightly). The packaging script produces the zip; AMO signs it and returns a signed `.xpi` after review.

---

## How it works

The extension injects a content script on `https://github.com/settings/copilot/features`. It:

1. Waits for the `#copilot-overages-usage` element to appear in the DOM (handles GitHub's dynamic rendering)
2. Simultaneously fetches `https://github.com/github-copilot/chat/entitlement` using your existing session cookies
3. Calculates real usage: `used = limit − remaining`, `percentage = used / limit × 100`
4. Replaces the element's content with the enhanced display

No data is sent anywhere — everything stays between your browser and GitHub.
