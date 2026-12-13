<p align="center">
  <img src="public/icon.svg" width="72" height="72" alt="OpenMyCalTracker icon" />
</p>

<h1 align="center">OpenMyCalTracker — Offline Indian &amp; South Indian Calorie &amp; Macro Tracker</h1>

<p align="center">
  An open-source, privacy-first, offline-first calorie counter, macro tracker, and adaptive TDEE calculator built for Indian and South Indian home cooking — available as a Web PWA and a native Android app.
</p>

<p align="center">
  <a href="https://openmycaltracker.onlynaren.workers.dev/"><strong>Live Web PWA</strong></a> ·
  <a href="https://github.com/onlynaren/OpenMyCalTracker/releases"><strong>Android APK Releases</strong></a> ·
  <a href="https://github.com/onlynaren/OpenMyCalTracker/actions"><strong>CI Builds</strong></a>
</p>

---

## Screenshots

<p align="center">
  <img src="docs/screenshots/dashboard.png" width="180" alt="Dashboard" />
  <img src="docs/screenshots/log.png" width="180" alt="Daily Log" />
  <img src="docs/screenshots/quick-log.png" width="180" alt="Quick Food Search" />
  <img src="docs/screenshots/plan.png" width="180" alt="Plan & Profile" />
  <img src="docs/screenshots/settings.png" width="180" alt="Settings & Privacy" />
</p>

## Features

- **100% Local & Private:** Zero telemetry, zero external API calls (`connect-src 'self'` CSP on web; zero permissions in Android), and all data stays on your device (`IndexedDB` on web, app-private storage on Android).
- **Indian & South Indian Food Library:** Built-in entries across Breakfast, Sides, Rice/Meals, Pan-Indian, Fast Food, Snacks, and Protein, with `Home / Light`, `Standard`, and `Hotel / Ghee` preparation modifiers.
- **Adaptive Expenditure (TDEE) & EWMA Weight Trend:** Estimates daily burn from normal logged intake and smoothed weight trends, excluding partially logged days.
- **Fast Logging:** Hourly timeline with per-hour macro subtotals, `Add & more` multi-item logging, 1-tap combo meals, `Copy yesterday`, water tracking, and configurable fasting timer (`14h`–`20h`).
- **Full Customization:** Dark/Light themes, 4 accent colors (`Amber`, `Sage`, `Copper`, `Slate`), Roomy/Compact density, Focused/Wide desktop width, starting weight & date tracking, and section visibility toggles.
- **Encrypted & Portable Backups:** Export/import dated JSON backups (with optional AES-GCM passphrase encryption on web), export CSV logs, and weekly/monthly backup reminders.

## Install as PWA on iPhone (iOS)

1. Open [openmycaltracker.onlynaren.workers.dev](https://openmycaltracker.onlynaren.workers.dev/) in **Safari** (iOS requires Safari to install Home Screen PWAs).
2. Tap the **Share** button (square with an upward arrow at the bottom/top bar).
3. Scroll down and tap **Add to Home Screen**, then tap **Add**.
4. Launch **OpenMyCalTracker** from your Home Screen icon for full-screen, offline-ready tracking.

> **iOS storage note:** On iPhone, a Home Screen PWA has separate local storage from regular Safari tabs—if you already logged data in a Safari tab, export a JSON backup first and import it inside the Home Screen app.

## Native Android App (`android/`)

A native **Kotlin + Jetpack Compose + Material 3** Android app lives in `android/`:

- System `NavHost` back stack, Material 3 `NavigationBar` tabs, and draggable `ModalBottomSheet` food logger.
- `48dp` minimum touch targets and `HapticFeedbackConstants` (`CONFIRM` / `REJECT`) triggered only on real state changes.
- Zero Android permissions requested; bundles the same built-in food dataset offline.
- **Download APK:**
  - Latest CI build: Open [**Actions → Build Android APK**](https://github.com/onlynaren/OpenMyCalTracker/actions) and download the `OpenMyCalTracker-debug-apk` artifact (`app-debug.apk`).
  - Tagged releases: [**Releases**](https://github.com/onlynaren/OpenMyCalTracker/releases) (attach `app-debug.apk` or signed `.apk` when publishing a release).

## Tech Stack

- **Web PWA:** Preact + TypeScript + Tailwind CSS v4 + Vite + IndexedDB + Web Crypto API + Vitest
- **Native Android:** Kotlin + Jetpack Compose + Material 3 + Navigation Compose

## Local Development (Web PWA)

```bash
npm install
npm run dev
```

### Validate, Test & Build

```bash
npm test
npm run build
npm run test:e2e
```

### Engineering & Quality Verification

- **Offline PWA Case Study & Regression Test:** [docs/offline-case-study.md](docs/offline-case-study.md) · [e2e/offline.spec.ts](e2e/offline.spec.ts)
- **Frontend Quality Checks (Food Logging, Keyboard Navigation, Zoom Lock):** [e2e/frontend-quality.spec.ts](e2e/frontend-quality.spec.ts)
- **Web CI Workflow:** [.github/workflows/web-ci.yml](.github/workflows/web-ci.yml)

## Deploying the Web PWA

1. Run `npm run build` to output the static bundle to `dist/`.
2. Deploy `dist/` to any static HTTPS host (Cloudflare Workers/Pages, GitHub Pages, Vercel, or Netlify). HTTPS is required on iOS/mobile for Service Worker offline caching and AES-GCM encrypted backups.

## License

[MIT](LICENSE) — Copyright (c) 2026 [onlynaren](https://github.com/onlynaren)
