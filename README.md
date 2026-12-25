# Gradient Archive

Ten colour palettes retuned as slow, glowing ambient lamps. Each lamp is a real page with its own URL, a full-viewport WebGL canvas, and an interface that quietly gets out of the way.

**Live:** <https://titan000001.github.io/gradient-archive/> — every push to `main` republishes only the runtime files (`index.html`, `gradients/`, `css/`, `js/`, `assets/`) through `.github/workflows/deploy.yml`. For an upload-folder handoff, a standalone copy of those runtime files plus an agent deploy brief lives at `../gradient-archive-site/` (and `../gradient-archive-site.zip`).

## Run it

```bash
npm start          # → http://127.0.0.1:4173
```

**Windows, one double-click:** run `launch.bat` in the project folder. It checks that Node.js is installed, starts the local server, waits a moment, then opens `http://127.0.0.1:4173/` in your default browser. If the archive is already being served on that port, it simply opens the browser. Keep the console window it leaves open for as long as you want the lamps; close it (or press `Ctrl+C`) to stop the server. The launcher needs no `npm install` — that is only for the optional screenshot/QA helpers below.

```bash
npm install        # only needed for the screenshot / QA helpers
```

The site is plain static files (HTML, CSS, ES modules, a few woff2 fonts). There is no runtime build step: deploy the folder to any static host as-is.

## The lamps

| No. | Lamp | URL | Mood |
| --- | --- | --- | --- |
| 01 | First Light | `/gradients/first-light/` | A single ember on the edge of morning |
| 02 | Ultra Silk | `/gradients/ultra-silk/` | Violet light folding through something soft |
| 03 | Riot | `/gradients/riot/` | Electric blue, red heat, an acid-yellow core |
| 04 | Soft Space | `/gradients/soft-space/` | A pastel room with the windows open |
| 05 | North Glow | `/gradients/north-glow/` | Wide-field green weather moving over a dark field, with a Variation slider |
| 06 | Flashover | `/gradients/flashover/` | A bowl of afterglow under a violet sky |
| 07 | Pearl | `/gradients/pearl/` | Opalescent diagonal sheen |
| 08 | Cold Front | `/gradients/cold-front/` | Ice-blue ripples rolling under a dark sky |
| 09 | Hot Oil | `/gradients/hot-oil/` | Colour caught in the film on dark water |
| 10 | Under Glow | `/gradients/under-glow/` | A pink horizon burning very far away |

The index page (`/`) shows a live preview card that switches lamp as you hover or focus a name in the list; click it (or a row) to step inside.

## Controls

| Where | Action |
| --- | --- |
| Index | Hover / focus a lamp to preview it; click the preview or a row to open the lamp |
| Lamp | `←` / `→` previous and next lamp |
| Lamp | `F` toggle fullscreen (button in the header too) |
| Lamp | `Esc` return to the index (when not fullscreen) |
| Lamp | Click a colour swatch to copy its hex value |
| North Glow | Drag the **Variation** slider (or focus it and use arrow keys) to reshape the aurora; the value is remembered, and `?var=0–100` links straight to a variation |
| Lamp | Move the pointer or press a key to wake the overlay; it fades out after a few quiet seconds |

On touch screens, tap to wake the overlay; the palette chips copy on tap.

## How the light is made

- **One shared WebGL engine** (`js/engine.js`) draws a fullscreen triangle with a per-lamp fragment shader. Only one context exists per page; the index pre-compiles shaders in idle time so previews switch without a hitch.
- **Every scene is a small shader** in `js/shaders.js`: noise-driven folds, horizons, ribbons and glows rather than video or images. They animate by warping noise fields and drifting soft light sources, so the light breathes instead of looping.
- **Palettes are exact.** `js/data.js` is the single source of truth for names, copy, swatches and the five hex values of each lamp. `js/shaders.js` turns those hex values into linear-light `#define`s, every scene mixes in linear light, and one shared suffix applies gamma, a luminous highlight roll-off and fine film grain.
- **Wider sky, adjustable weather.** North Glow renders at a 0.78 zoom (about 28% more field of view than a 1:1 mapping), so the crest of the top curtain, the full ribbon and more of the ground field fit in frame. Its **Variation** slider feeds `u_variation` (0–1) to the shader, which slides the striation fields, swings the curtains' paths and shifts the lime/teal balance without changing the palette. The value is stored per lamp in `localStorage` and can be shared as `?var=0–100`.
- **Slow and cheap by design.** Time-based animation with `requestAnimationFrame`, DPR capped at 1.35, pixel budget per page, shadows pause in hidden tabs and when scrolled out of view on mobile, and the renderer lowers its internal resolution if frames start running long.
- **Interface details.** Glass HUD (title, tagline, palette, prev/next), auto-hide with cursor hiding, a soft page-enter fade, and a CSS gradient fallback behind the canvas while WebGL boots or if it is unavailable.

## Accessibility & motion

- `prefers-reduced-motion: reduce` renders a still frame (no animation loop), keeps the overlay visible, and switches off ambient orb drift and page-enter fades. On North Glow the Variation slider still redraws the still frame when moved, without restarting time or the animation loop.
- On the Variation slider, arrow/Home/End/Page keys adjust the value instead of travelling between lamps; `Esc` still returns to the index.
- All controls are real links/buttons/inputs with labels, visible focus rings and keyboard access; `aria-live` announces copied colours.
- Overlay text switches between light and dark per lamp so it stays readable on pastel and dark scenes alike.

## Project layout

```
index.html                 index page (generated)
launch.bat                 Windows launcher: starts the server and opens the browser
gradients/<slug>/index.html  ten lamp pages (generated)
css/site.css               all styling, responsive + reduced motion
js/data.js                 lamp metadata and palettes
js/shaders.js              shared GLSL helpers + ten scenes
js/engine.js               WebGL renderer
js/home.js                 index preview logic
js/lamp.js                 lamp HUD, keyboard, clipboard, fullscreen
scripts/build-pages.mjs    regenerates index.html and the ten lamp pages
scripts/serve.mjs          tiny static server (no dependencies; honors PORT / HOST)
scripts/shoot.mjs          screenshots every page for visual review
scripts/motion.mjs         motion + brightness-stability report, optional contact sheet
scripts/qa.mjs             behaviour + layout regression checks
.github/workflows/deploy.yml  GitHub Pages publish (runtime files only)
assets/                    fonts (self-hosted) and favicon
```

## Editing and adding lamps

1. Edit or add an entry in `js/data.js` (`slug`, `name`, `lines`, `scene`, `hex`, `ambient`, `tagline`, …). The five hex values are in poster order, first swatch first.
2. Give it a scene key in `js/shaders.js` that returns linear RGB and reads `C0`–`C4`. A quick starting point is to copy the nearest existing scene and adjust it.
3. Run `npm run build` to regenerate the HTML pages.
4. Check your work with `npm start` and, in another terminal, `npm run shoot` (screenshots to `%TEMP%/opencode/gradient-shots` on Windows) and `npm run qa`.

## QA helpers

Both helpers drive your installed Chrome through `puppeteer-core` (override the path with `CHROME_PATH`, set `BASE_URL` for another host). They use SwiftShader in headless mode, so they work without a GPU.

```bash
npm start                          # terminal 1
npm run shoot                      # every page, desktop, with console/WebGL report
npm run shoot -- --mobile          # phone viewport
npm run shoot -- riot hot-oil      # specific lamps
npm run shoot -- --home            # index only (plus hover states)
npm run motion                     # motion + stability report for all ten lamps
npm run motion -- --sheet          # ...plus a 4-frame contact sheet at 2/7/13/22s
npm run qa                         # 42 behaviour + layout assertions
```

`shoot.mjs` writes `<slug>-desktop-hud.png` and `<slug>-desktop-pure.png` (HUD hidden) and prints the renderer, canvas size and any console errors. `motion.mjs` renders each lamp at fixed shader times (2, 7, 13, 24, 60, 600 and 605 s) with the HUD hidden, then reports how much the light changes over 5 s (short-term flow), over 6/11/36 s, late in the run, how far brightness drifts by 10 minutes, worst-case highlight clipping and contrast range. It fails if a lamp barely moves, freezes late, drifts in brightness, clips or logs a shader error; `--sheet` also writes `_sheet.png` for eyeballing the flow. `qa.mjs` checks preview switching, HUD auto-hide/wake, swatch copy, keyboard travel, reduced motion, the North Glow Variation slider (keyboard control, persistence, `?var=` links, redraw in reduced motion), and layout from 1440×900 down to a 360×640 portrait phone and an 844×390 landscape phone, including North Glow's denser footer with the slider in place.

To give another lamp a Variation slider: add `variation: { label: 'Variation', min: 0, max: 100, step: 1, default: 0 }` to its entry in `js/data.js`, read `u_variation` (0–1) in its scene in `js/shaders.js`, and run `npm run build` so the page markup includes the control. The renderer already passes the value through for every lamp.
