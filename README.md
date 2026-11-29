<p align="center">
  <img src="public/icon.svg" width="72" height="72" alt="OpenMyCalTracker icon" />
</p>

<h1 align="center">OpenMyCalTracker</h1>

<p align="center">
  A private, offline-first calorie, macro, and adaptive expenditure tracker built for Indian and South Indian home cooking.
</p>

---

## Features

- **100% Local & Private:** Zero telemetry, zero external API calls (`connect-src 'self'` CSP), and zero device permissions requested. All data stays in your browser's IndexedDB (`openmycaltracker_db`).
- **Indian & South Indian Food Library:** 146 built-in entries across Breakfast, Sides, Rice/Meals, Pan-Indian, Snacks, and Protein, with `Home / Light`, `Standard`, and `Hotel / Ghee` preparation modifiers.
- **Adaptive Expenditure (TDEE) & EWMA Weight Trend:** Estimates daily burn from normal logged intake and smoothed weight trends, excluding partially logged days.
- **Fast Logging:** Hourly timeline with per-hour macro subtotals, `Add & more` multi-item logging, 1-tap combo meals, `Copy yesterday`, water tracking, and configurable fasting timer (`14h`–`20h`).
- **Encrypted & Portable Backups:** Export/import JSON (with optional AES-GCM passphrase encryption), export CSV logs, and weekly/monthly backup reminders.

## Screenshots

> Add mobile (`390×844`) and desktop screenshots from `npm run dev` into `docs/screenshots/` and link them below:
> - `docs/screenshots/dashboard.png`
> - `docs/screenshots/log.png`
> - `docs/screenshots/plan.png`

## Tech Stack

- **UI:** Preact + TypeScript + Tailwind CSS v4
- **Build:** Vite
- **Storage:** IndexedDB + Web Crypto API (AES-GCM backups)
- **Tests:** Vitest

## Local Development

```bash
npm install
npm run dev
```

### Validate, Test & Build

```bash
npm test
npm run build
```

## Deploying as a PWA

1. Run `npm run build` to output the static bundle to `dist/`.
2. Deploy `dist/` to any static HTTPS host (Cloudflare Pages, GitHub Pages, Vercel, or Netlify). HTTPS is required on iOS/mobile for Service Worker offline caching and AES-GCM encrypted backups.

## License

[MIT](LICENSE)
