# Fiverr Audio + Video ZIP Extension

A small Chrome (Manifest V3) extension that scans the **current Fiverr gig page** and downloads every audio/video sample it can see into a single ZIP file.

> ⚠️ **Use only on files you have permission to download or share.** Respect the seller's terms and any copyrights on the media.

## What it does

- Opens a single Fiverr gig page (e.g. `https://www.fiverr.com/<seller>/<gig-slug>`).
- Scans DOM media tags, meta tags, the page HTML, and already-loaded network requests for `fiverr-res.cloudinary.com` URLs.
- Normalizes the URLs it finds (audio attachments, HD videos, preview thumbnails, etc.).
- Downloads each file, packages them into a ZIP in the browser, and triggers a download.

## Install (load unpacked)

1. Clone or download this repo.
2. Open `chrome://extensions/`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick this folder.

## Use

1. Go to a Fiverr gig page.
2. Click the extension icon → **Download audio + video as ZIP**.
3. If some samples are missing, play/open each one once, wait ~2 seconds, then click again (so the network entries are recorded).

The ZIP is named after the seller and gig slug, with `audios/` and `videos/` subfolders.

## Files

| File             | Purpose                                                                |
| ---------------- | ---------------------------------------------------------------------- |
| `manifest.json`  | MV3 manifest, scoped to `fiverr.com` and `fiverr-res.cloudinary.com`.  |
| `downloader.js`  | Injected into the page; extracts URLs, fetches media, builds the ZIP.  |
| `popup.html`     | Extension popup UI.                                                    |
| `popup.js`       | Injects `downloader.js` into the active tab and reports results.       |

## Permissions

- `activeTab` + `scripting` — to inject the downloader into the current tab only.
- Host permissions for `fiverr.com` and `fiverr-res.cloudinary.com` — to fetch the media.

The extension does **not** request broad host access and does **not** run on any page other than the active Fiverr tab when you click the button.

## Notes / limitations

- Some Fiverr samples are loaded lazily; if you don't play them first they may not appear in the page's network log.
- Files are stored with no compression (method 0) to keep the ZIP code small and avoid browser bugs.
- Built as a single-shot helper — no background service worker, no analytics.

## License

MIT.