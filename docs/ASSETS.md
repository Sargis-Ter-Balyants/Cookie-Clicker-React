# Asset provenance

Emberwhisk has its own visual identity, artwork, names, and audio. The predecessor included Cookie Clicker sprites, scenery, cursor animations, upgrade art, and interface textures without documented permission. Its sound, background images, and favicon also lacked usable provenance in the checkout. All 68 entries in the original asset and public directories, including the former HTML shell, were removed from the current tree. Earlier Git history still contains the original files.

## Assets in the game

| Asset | Provenance and license |
| --- | --- |
| [Chocolate chunk cookie](../public/art/chocolate-cookie.webp) and [bakehouse interior](../public/art/bakehouse.webp) | New illustrations generated for this project with the built-in OpenAI image generation tool, then resized and encoded as WebP. The prompts used no source images. |
| [Oven mark](../public/art/logo.svg) and [favicon](../public/favicon.svg) | Original vector mark authored for this project. |
| [Social preview](../public/art/social-preview.jpg) | Original layout assembled from the new artwork, mark, and Fraunces wordmark. |
| [Browser screenshots](screenshots/) | Captures of the local production build using the reproducible capture script. |
| [Audio cues](../src/ui/audio.ts) | Synthesized at runtime with Web Audio, with no audio samples. |
| Fraunces and DM Sans | SIL Open Font License 1.1. Original notices ship in the static build. [Fraunces license](../public/licenses/fraunces-ofl.txt) · [DM Sans license](../public/licenses/dm-sans-ofl.txt) |
| Lucide icons | ISC and Feather MIT notices included. [Lucide license](../public/licenses/lucide.txt) |
| React, React DOM, Scheduler, and BigNumber.js | MIT notices included. [React](../public/licenses/react-mit.txt) · [React DOM](../public/licenses/react-dom-mit.txt) · [Scheduler](../public/licenses/scheduler-mit.txt) · [BigNumber.js](../public/licenses/bignumber-mit.txt) |

The repository has no top-level license grant. The dependency notices cover the listed libraries and fonts. Commercial clearance of the game name and any grant for redistribution of the project itself remain decisions for the repository owner.

## Image generation prompts

`public/art/chocolate-cookie.webp`

```text
Use case: stylized-concept. Asset type: hero button sprite in an original artisan bakery browser game. One single large thick round chocolate chunk cookie viewed directly overhead, centered and nearly filling a square with consistent 6% transparent padding, full silhouette visible. Gourmet hand-baked golden brown cookie, craggy toasted irregular thin edges, scattered angular melting dark chocolate chunks, a few tiny flakes of sea salt. Premium warm hand-painted gouache food illustration with tactile baked texture, lightly stylized depth and dramatic warm upper-left lighting. Designed to read clearly at 260px over deep espresso. True transparent background with clean alpha, no cast shadow beyond cookie outline, no floating pieces, no plate, no hands, no text, logos or frames.
```

`public/art/bakehouse.webp`

```text
Use case: illustration-story. Asset type: wide interior strip for a cozy incremental artisan bakery browser game. Ultra-wide panoramic straight-on view into a small early morning artisan bakery workspace, sunlit arched window and simple dough bowls on left, warm terracotta brick oven glowing on right, shelves with flour sacks and small baking tins, a dark wood counter across bottom. Fine-grain hand-painted gouache game environment with rich deep espresso shadows, golden rim lighting and restrained muted cream and sage details. Low-key warm cinematic value treatment, sophisticated vintage storybook warmth. Keep top and bottom crop-safe and visual interest in middle horizontal third. No characters, no writing, no logos or interface.
```
