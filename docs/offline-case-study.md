# Engineering Case Study: Why the First Offline PWA Launch Showed a Blank Screen

## Summary

Users who opened OpenMyCalTracker online once and then launched the PWA offline saw a **blank screen** (`<div id="app"></div>` remained empty), even though a later reload could render the app.

The root cause was a combination of **missing build-asset precaching** in `public/sw.js`, **post-`load` Service Worker registration** in `src/main.tsx`, and a subtle **`Vary: Origin` Cache API mismatch** triggered by Vite's `crossorigin` module tags.

---

## Timeline of the Bug

1. **First online visit:**
   - The browser fetched `/` (`index.html`), `/assets/index-<hash>.js`, and `/assets/index-<hash>.css` directly over HTTP before any Service Worker was installed.
   - Only after `window.load` fired (`src/main.tsx`), the app registered `/sw.js`. Because the initial asset requests had already completed, the Service Worker's `fetch` listener never saw or cached `/assets/index-*.js` or `/assets/index-*.css`.
   - During `install`, `public/sw.js` only precached a hardcoded shell list:
     ```js
     cache.addAll(['/', '/index.html', '/manifest.webmanifest', '/icon.svg'])
     ```
     Vite's content-hashed bundles under `/assets/` (and PNG icons) were omitted.
2. **First offline launch (blank screen):**
   - The browser navigated to `/` while offline.
   - `sw.js` intercepted the navigation (`mode === 'navigate'`), failed `fetch(event.request)`, and returned cached `/index.html` with `200 OK`.
   - The browser parsed `index.html` and requested `/assets/index-<hash>.js` and `/assets/index-<hash>.css`.
   - `sw.js` ran `caches.match(event.request)` -> **cache miss** -> `fetch(event.request)` -> rejected offline -> `<div id="app"></div>` stayed unmounted (**blank screen**).
3. **Why a later reload could pass and mask the bug:**
   - **Online reload trap:** Any single online reload or second navigation *after* `sw.js` activated caused `sw.js`'s runtime `fetch` handler (`caches.put`) to intercept `/assets/index-*.js` and `.css` and store them in Cache Storage. Every subsequent offline reload then passed, hiding the first-visit cold-offline bug.
   - **Lifecycle ordering:** `public/sw.js` called `self.skipWaiting()` and `self.clients.claim()` outside `event.waitUntil(...)`, and updated runtime caches without `event.waitUntil(...)`.
   - **`Vary: Origin` Cache Storage mismatch (uncovered during verification):** Vite emits `<script type="module" crossorigin>` and `<link rel="stylesheet" crossorigin>`, which send an `Origin` header even for same-origin requests. Preview/CDN servers that return `Vary: Origin` cause `caches.match(event.request)` (without `{ ignoreVary: true }`) to **miss** entries precached by `cache.addAll(urls)` (which lacks the `Origin` header), failing with `net::ERR_FAILED` offline until a runtime `fetch` with `Origin` caches a matching entry.

---

## The Fix

1. **Generate the precache manifest from the production build ([vite.config.ts](../vite.config.ts)):**
   - Added `swPrecachePlugin()` (`closeBundle` hook) to walk `dist/`, hash all emitted files (`SHA-256`, 10 hex chars) for `CACHE_NAME` (`openmycaltracker-<hash>`), and inject every emitted asset path (including `/assets/*.js`, `/assets/*.css`, icons, manifest, and `/index.html`) into `PRECACHE_URLS` in `dist/sw.js`.
2. **Fix Service Worker lifecycle & Vary matching ([public/sw.js](../public/sw.js)):**
   - Wait for `cache.addAll(PRECACHE_URLS)` to finish in `install` before calling `self.skipWaiting()`.
   - Wait for old cache cleanup in `activate` before calling `self.clients.claim()`.
   - Wrap runtime `caches.put` writes in `event.waitUntil(...)`.
   - Use `caches.match(event.request, { ignoreVary: true })` so precached assets match `<script type="module" crossorigin>` and `<link rel="stylesheet" crossorigin>` requests even when the server returns `Vary: Origin`.
3. **Register early in production ([src/main.tsx](../src/main.tsx)):**
   - Register `/sw.js` immediately on startup in production builds instead of deferring to `window.load`.

---

## Automated Regression Test

See [e2e/offline.spec.ts](../e2e/offline.spec.ts):

1. Open `/` online once (no second online reload).
2. Wait for `navigator.serviceWorker.ready` and `activated` state.
3. Clear the browser HTTP cache via CDP (`Network.clearBrowserCache`) so the test cannot falsely pass via HTTP disk cache.
4. Switch the browser context offline (`context.setOffline(true)`), close the first tab, and open a fresh page at `/`.
5. Assert zero failed asset requests and that `"Today's intake"` renders.
6. Log a meal (`Idli`, 78 kcal) offline, reload the page offline, and assert `78 /` remains visible from IndexedDB.

### Before vs. After

- **Old build (`public/sw.js` v4 without asset manifest):**
  - `offlinePage.goto('/')` rendered an empty `#app` container; `expect(offlinePage.getByText("Today's intake")).toBeVisible({ timeout: 5000 })` failed (`element(s) not found`).
- **Fixed build (`dist/sw.js` with `swPrecachePlugin` + `ignoreVary: true`):**
  - `e2e/offline.spec.ts` passed (`ok ... (3.8s)`), rendering offline on first launch, logging `Idli` offline, and persisting across offline reload.
