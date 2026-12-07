# Verification

## Baseline and browser measurements

The baseline was the clean checkout of `ccea687eb60acfabeb3be535ee91d4a220311a59` built with Create React App. It ran from a temporary archive with the original lockfile. The replacement ran from its Vite production build. Both were served over localhost and measured in headless Chromium on the same Apple Silicon Mac at a 1440 × 960 viewport.

The comparison uses 720 mouse inputs in three minutes, with 20 presses every five seconds. Heap samples came from Chrome DevTools Protocol after forced garbage collection. Animation frame intervals came from a small `requestAnimationFrame` sampler. JavaScript sizes use the same gzip level 9 on each production bundle.

| Metric | Legacy | Emberwhisk |
| --- | ---: | ---: |
| Main JavaScript, gzip | 271.9 KB | 94.3 KB |
| Initial retained JavaScript heap | 5.99 MB | 3.68 MB |
| Retained JavaScript heap after 180 seconds | 17.96 MB | 4.73 MB |
| Retained heap growth | 11.97 MB | 1.06 MB |
| Retained embedder heap after 180 seconds | 9.73 MB | 2.24 MB |
| JavaScript listeners after 180 seconds | 260 | 220 |
| Median animation frame interval | 16.7 ms | 16.7 ms |
| 95th percentile animation frame interval | 16.8 ms | 16.7 ms |
| Frame intervals over 32 ms | 24 | 22 |

The comparison shows about 65% less compressed JavaScript and 74% less retained JavaScript heap after three minutes. Frame intervals were similar under the tested workload. These numbers describe this workstation and click workload. The DOM count includes all workshop controls and inline icons in Emberwhisk, so it describes different UI structures.

A second run exercised 1,200 inputs over five minutes in Chromium 159. All 1,200 bakes reached the save. Retained JavaScript heap was 3.86 MB at startup, 4.82 MB at three minutes, and 4.85 MB at the end. The DOM count stabilized at 728 by the two-minute sample. The browser suite also ran during part of this soak, so its frame timings are excluded from the matched comparison. The soak checks the measured workload and duration.

Run the harness against a served production build with `npm run benchmark -- http://127.0.0.1:4173 modern 180`. To repeat the legacy run, build an archive of the baseline commit with `npm ci` and `npm run build` and serve its `build/` directory. Use the current checkout’s benchmark script against that URL with the `legacy` argument.

## Economy simulation

`npm run simulate` starts from zero cookies, presses the cookie three times per second for 20 minutes, and invests according to projected return on each purchase. The follow-up scenario plays once per simulated day and reinvests from at most eight hours of unattended production, with a seven-visit investment horizon.

| Checkpoint | Lifetime baked | Production per second | Furthest workshop owned |
| --- | ---: | ---: | --- |
| One minute | 204.1 | 0.7 | Prep Bench |
| Five minutes | 2.1k | 8.6 | Hearth Oven |
| Ten minutes | 10.77k | 43.2 | Hearth Oven |
| Twenty minutes | 128.46k | 332.2 | Sugar Works |
| Visit 7 | 105.22b | 6.97m | Delivery Fleet |
| Visit 14 | 17.87t | 408.01m | Market Hall |
| Visit 28 | 51.09qa | 1.33t | Harvest Co-op |
| Visit 42 | 278.32qi | 9.18qa | Golden Colony |

The upper ten tiers use compressed prices and revised base rates to keep their unupgraded payback close to seven to eight hours. Research costs scale to each workshop’s base price, replacing the legacy placeholder prices and repeated late-stage thresholds. The outcomes reflect the simulation’s investment policy and are not a prediction for every player.

## Checks

- ESLint, strict TypeScript, and the Vite production build passed.
- Vitest passed 16 tests covering indexed prices, large numbers, bulk and resale transactions, rate derivation, unlocks, achievements, offline simulation, save validation and migration, backup recovery, and stale writes after a reset.
- Playwright passed 17 applicable cases on desktop Chromium, emulated Pixel 7 Chromium, and emulated iPhone 13 WebKit. Desktop pointer hold and native Chromium touch cancellation were verified on their applicable projects. Both mobile projects tested native touch taps. The suite covers the game in a normal static build, including an assertion that gameplay makes no external requests.
- Chromium verified the game and its assets at a nested static path with an absolute social preview URL. The test used a reserved example hostname for metadata and a localhost server for the game.
- The desktop, mobile bakehouse, mobile workshop, journal, and social preview captures were inspected. Regenerate them against a running local preview with `node scripts/capture.mjs`.

Device testing here used desktop browsers and mobile emulation.
