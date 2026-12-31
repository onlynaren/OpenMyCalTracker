<div align="center">
  <img src="public/icon.svg" width="76" height="76" alt="OpenMyCalTracker icon" />

  <h1>OpenMyCalTracker</h1>

  <p>
    A lightweight, <strong>100% offline</strong> calorie, macro &amp; adaptive TDEE tracker built for Indian &amp; South Indian cooking. Zero cloud services, zero telemetry, and local-only storage.
  </p>

  <p>
    <a href="https://openmycaltracker.onlynaren.workers.dev/"><img src="https://img.shields.io/badge/Live_PWA-workers.dev-5C8EC4?style=flat&logo=cloudflare&logoColor=white" alt="Live PWA" /></a>
    <a href="https://github.com/onlynaren/OpenMyCalTracker/releases/latest/download/app-debug.apk"><img src="https://img.shields.io/badge/Android-Download_APK-6BA37C?style=flat&logo=android&logoColor=white" alt="Download Android APK" /></a>
    <img src="https://img.shields.io/badge/Storage-100%25_Local-2C2C2E?style=flat" alt="100% Local Storage" />
    <img src="https://img.shields.io/badge/Telemetry-Zero_(CSP)-2C2C2E?style=flat" alt="Zero Telemetry" />
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-C8A26A?style=flat" alt="MIT License" /></a>
  </p>

  <p>
    <a href="https://openmycaltracker.onlynaren.workers.dev/"><strong>Open Web App</strong></a> ·
    <a href="#every-tab"><strong>Every Tab</strong></a> ·
    <a href="#install-as-pwa-on-iphone-ios"><strong>iPhone Install</strong></a> ·
    <a href="https://github.com/onlynaren/OpenMyCalTracker/releases/latest/download/app-debug.apk"><strong>Download APK (v1.0.0)</strong></a> ·
    <a href="docs/offline-case-study.md"><strong>Offline Case Study</strong></a>
  </p>

  <br />

  <img src="docs/hero-banner.png" width="100%" alt="OpenMyCalTracker Hero Banner" />
</div>

---

## Every Tab

<div align="center">
  <img src="docs/every-tab.png" width="100%" alt="OpenMyCalTracker — Every Tab" />
</div>

---

## Highlights

- **100% Local & Private:** Zero telemetry, zero external API calls (`connect-src 'self'` CSP on web; zero permissions in Android). All data stays on your device (`IndexedDB` on web, app-private storage on Android).
- **Indian & South Indian Food Library:** 190 built-in entries across Breakfast, Sides, Rice/Meals, Pan-Indian, Fast Food, Snacks, and Protein, with `Home / Light`, `Standard`, and `Hotel / Ghee` preparation modifiers.
- **Adaptive Expenditure (TDEE) & Weight Trend:** Estimates daily burn from normal logged intake and EWMA-smoothed weight trends (excluding partially logged days), with an inline Dashboard sparkline and 7-day calorie banking.
- **Fast Logging & Smart Phrase Lookup:** Hourly timeline with per-hour macro subtotals, `Move to hour`, `Pinned` favorite foods, `Add & more` multi-item logging, natural-language `"Add with words"` lookup (e.g. `2 idlis + 1 filter coffee`, `200g idli`), 1-tap combo meals, `Copy yesterday`, water tracking, and configurable fasting timer (`14h`–`20h`).
- **AI Plan Paste:** Paste any workout or diet plan in `Plan` to extract calorie, macro, and training-day targets on-device.
- **Full Customization:** Dark/Light themes, 9 subtle accent presets (including `Ink` monochrome) + custom hex color picker with auto-contrast, optional accent-tinted card surfaces, goal-reactive accent mode (`slate` → `sage` → `amber`), harmonized macro bars, Roomy/Compact density, Focused/Wide desktop width, starting weight & date tracking, and section visibility toggles.
- **Encrypted & Portable Backups:** Export/import dated JSON backups (with optional AES-GCM passphrase encryption on web), export CSV logs, and weekly/monthly backup reminders.

---

## Install as PWA on iPhone (iOS)

1. Open [openmycaltracker.onlynaren.workers.dev](https://openmycaltracker.onlynaren.workers.dev/) in **Safari** (iOS requires Safari to install Home Screen PWAs).
2. Tap the **Share** button.
3. Scroll down and tap **Add to Home Screen**, then tap **Add**.
4. Launch **OpenMyCalTracker** from your Home Screen icon for full-screen, offline-ready tracking.

> **iOS storage note:** On iPhone, a Home Screen PWA has separate local storage from regular Safari tabs—export a JSON backup first if switching from a Safari tab.

## Native Android App (`android/`)

A native **Kotlin + Jetpack Compose + Material 3** Android app lives in `android/`:

- System `NavHost` back stack, Material 3 `NavigationBar` tabs, and draggable `ModalBottomSheet` food logger.
- `48dp` minimum touch targets and `HapticFeedbackConstants` (`CONFIRM` / `REJECT`) triggered only on real state changes.
- Zero Android permissions requested; bundles the same built-in food dataset offline.
- **Download APK:**
  - **1-Click Direct Download:** [**app-debug.apk (v1.0.0)**](https://github.com/onlynaren/OpenMyCalTracker/releases/latest/download/app-debug.apk)
  - **Release Notes:** [**v1.0.0 Release Page**](https://github.com/onlynaren/OpenMyCalTracker/releases/tag/v1.0.0)
  - **Latest CI build:** [**Actions → Build Android APK**](https://github.com/onlynaren/OpenMyCalTracker/actions) (`OpenMyCalTracker-debug-apk`)

---

## Tech Stack

- **Web PWA:** Preact · TypeScript · Tailwind CSS v4 · Vite · IndexedDB · Web Crypto API · Vitest · Playwright
- **Native Android:** Kotlin · Jetpack Compose · Material 3 · Navigation Compose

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

### Verification & CI

- **Offline PWA Case Study & Regression Test:** [docs/offline-case-study.md](docs/offline-case-study.md) · [e2e/offline.spec.ts](e2e/offline.spec.ts)
- **Frontend Quality Checks:** [e2e/frontend-quality.spec.ts](e2e/frontend-quality.spec.ts)
- **Web CI Workflow:** [.github/workflows/web-ci.yml](.github/workflows/web-ci.yml)

## Deploying the Web PWA

1. Run `npm run build` to output the static bundle to `dist/`.
2. Deploy `dist/` to any static HTTPS host (Cloudflare Workers/Pages, GitHub Pages, Vercel, or Netlify). HTTPS is required on mobile for Service Worker offline caching and AES-GCM encrypted backups.

## License

[MIT](LICENSE) — Copyright (c) 2026 [onlynaren](https://github.com/onlynaren)
