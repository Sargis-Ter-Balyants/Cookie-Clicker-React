# Emberwhisk

Emberwhisk is an independent incremental browser game about growing a small artisan bakery. Bake cookies by hand, buy workshops that keep producing while you’re away, and unlock recipe upgrades and achievements. Progress lives in the browser.

![Emberwhisk desktop bakehouse and workshop](docs/screenshots/desktop.jpg)

[Mobile bakehouse](docs/screenshots/mobile.jpg) · [Mobile workshop](docs/screenshots/mobile-workshop.jpg) · [Baker’s Journal](docs/screenshots/journal.jpg) · [Social preview](public/art/social-preview.jpg)

## Play

- Press the cookie with a pointer, tap it, or use Enter or Space while the cookie has focus. Holding a pointer starts repeated baking after a short delay.
- Spend 15 cookies on a Prep Bench to start passive production. Workshops and recipe upgrades become available as you bake and build. Open a workshop’s details to see exact trade totals, its contribution to production, and its description.
- Use **Buy** or **Sell** with **×1**, **×10**, **×100**, or **Max**. Fixed quantities require the entire trade to be valid. When buying, Max finds the largest affordable quantity. When selling, Max sells every owned unit of that workshop.
- Open **Journal** for achievements and production statistics. Open **Settings** for sound, volume, motion, effects and save management. Ctrl+S or Cmd+S saves manually.

## Economy and saves

Emberwhisk includes 20 workshop tiers, 300 recipe upgrades, and 10 achievements. The price of unit *n* starts from the base price multiplied by 1.15 to the power of *n*, with *n* starting at zero. Each unit is rounded half up to a whole cookie before adding up bulk prices. Sell backs refund 25% of the listed prices for the most recently purchased units. Each workshop type supports up to 2,048 units.

Workshop eligibility generally starts at 35% of its base price in lifetime baked cookies. Recipe eligibility depends on owned workshops and any recipe prerequisite. Recipe effects stack, and only hand-baking recipes change the hand-bake rate. Production uses elapsed milliseconds. The bakehouse earns at its current rate for up to eight hours per absence, including time spent away from the tab.

Saves are versioned JSON with decimal strings for all currency and production statistics. The game autosaves after input and periodically while open, keeps one prior valid save as a recovery copy, and migrates the old browser keys when run on the same origin. Legacy saves carry forward their recorded balance, owned workshops, and purchased recipes. The old format did not record lifetime production, achievement history, or when it was saved. On migration, the new lifetime total starts at the recorded balance, and production is recalculated from inventory and recipes.

Tabs detect concurrent writes and pause a stale game until the player loads the latest save. Where supported, Web Locks serialize saves across tabs. Other environments use a best-effort revision check. Export a local copy before moving between devices or origins. Use **Reset game** and confirm to clear all progress, settings, and recovery data.

## Development

Use Node.js 24 LTS with npm. Node 20.19+ and 22.13+ within those major versions also satisfy the tooling requirements.

```sh
npm ci
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
npm run simulate
```

Playwright runs against `dist/`. Keep the production build current before running the browser suite. Use `npm run preview` to serve it locally. The simulation uses a deterministic return-on-investment policy, three presses per second in the active scenario, and an eight-hour cap per daily check-in.

## Architecture

| Path | Responsibility |
| --- | --- |
| `src/game/registry.ts` | Stable building and recipe IDs, prices, output, thresholds, and bakery messages |
| `src/game/economy.ts` | BigNumber.js amounts, cumulative trade quotes, resale, and number formatting |
| `src/game/engine.ts` | Pure gameplay transactions, production, elapsed time, and progression |
| `src/game/persistence.ts` | Versioned save validation, migration, backups, and revision checks |
| `src/game/session.ts` | Browser timing, save lifecycle, tab coordination, and snapshots |
| `src/ui/` | DOM gameplay, workshop and recipe lists, journal, settings, pooled effects, and synthesized audio |
| `tests/` and `scripts/` | Engine and persistence tests, Playwright coverage, economy simulation, and browser measurements |

The stack is React 19, strict TypeScript, Vite 8, BigNumber.js, and native Web Audio. Artwork, fonts, and sounds are local. The game makes no API calls and requires no accounts or services. [Asset provenance and licenses](docs/ASSETS.md) · [Verification and performance](docs/VERIFICATION.md)

## Static hosting and AllMighties

Build with `npm ci` and `npm run build`, then serve the entire `dist/` directory over HTTPS. Relative asset paths support both a domain root and a dedicated subpath such as `/games/emberwhisk/`. For Vercel, use the Vite framework preset, Node.js 24, `npm run build` for the build command, and `dist` for the output directory. The game needs no rewrites or backend credentials.

For Netlify, link the repository’s `main` branch to the site. [The Netlify configuration](netlify.toml) sets Node.js 24, runs `npm run build`, and publishes `dist/`.

Set `VITE_SITE_URL` to the final public game URL at build time to generate absolute Open Graph and social image URLs. Netlify production builds use the project’s public URL by default. Use the logo and 1200 × 630 social preview from `public/art/` in the AllMighties catalog, and link the catalog entry to the top-level game page. When hosting on the same origin as other apps, the current save keys are namespaced under `emberwhisk:`. Browser storage is origin-specific and cross-origin iframes may have partitioned storage. Link directly to the game for consistent access to browser saves.

## Limitations

Progress is local to one browser profile and can be lost when browser data is cleared or an in-progress write is interrupted. Exports are portable. The deployment does not install a service worker for loading the game without a connection. The simulation covers modeled progression and Playwright covers emulated devices. The release still needs physical-device playtesting and commercial name clearance. Achievements are permanent records. Prestige, temporary boosts, cloud saves, and leaderboards are outside this version.
