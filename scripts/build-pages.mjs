// Generates the static HTML shell: one index and ten dedicated lamp pages.
// Run with `npm run build` after changing copy, metadata or markup.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { LAMPS } from '../js/data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pad2 = (n) => String(n).padStart(2, '0');

const ICONS = {
  arrowUpRight:
    '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.2 11.8 11.8 4.2M5.7 4.2h6.1v6.1" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  arrowLeft:
    '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M10 3.4 5.4 8l4.6 4.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  arrowRight:
    '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 3.4 10.6 8 6 12.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  grid:
    '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="2.2" y="2.2" width="4.7" height="4.7" rx="1.1"/><rect x="9.1" y="2.2" width="4.7" height="4.7" rx="1.1"/><rect x="2.2" y="9.1" width="4.7" height="4.7" rx="1.1"/><rect x="9.1" y="9.1" width="4.7" height="4.7" rx="1.1"/></svg>',
  fullEnter:
    '<svg class="icon-enter" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6.2 2.4H2.4v3.8M9.8 2.4h3.8v3.8M6.2 13.6H2.4V9.8M9.8 13.6h3.8V9.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  fullExit:
    '<svg class="icon-exit" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.4 6.2h3.8V2.4M13.6 6.2H9.8V2.4M2.4 9.8h3.8v3.8M13.6 9.8H9.8v3.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  sliders:
    '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 4.2h4.2M9.3 4.2h4.2M2.5 8h7.2M12.3 8h1.2M2.5 11.8h2.2M7.3 11.8h6.2" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/><circle cx="8" cy="4.2" r="1.4" stroke="currentColor" stroke-width="1.3"/><circle cx="11" cy="8" r="1.4" stroke="currentColor" stroke-width="1.3"/><circle cx="6" cy="11.8" r="1.4" stroke="currentColor" stroke-width="1.3"/></svg>',
  close:
    '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.2 4.2 11.8 11.8M11.8 4.2 4.2 11.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
};

const MARK = '<span class="mark" aria-hidden="true"><i class="mark-orb"></i><i class="mark-arc"></i><i class="mark-spec"></i></span>';

const FALLBACKS = {
  'first-light': (c) => `linear-gradient(173deg, ${c[4]} 0%, ${c[3]} 27%, ${c[2]} 50%, ${c[1]} 72%, ${c[0]} 90%, ${c[1]} 100%)`,
  'ultra-silk': (c) => `linear-gradient(158deg, ${c[4]} 0%, ${c[3]} 22%, ${c[2]} 42%, ${c[1]} 62%, ${c[2]} 74%, ${c[0]} 86%, ${c[1]} 100%)`,
  riot: (c) => `linear-gradient(172deg, ${c[2]} 0%, ${c[3]} 24%, ${c[4]} 44%, ${c[3]} 54%, ${c[1]} 72%, ${c[1]} 82%, ${c[0]} 95%, ${c[1]} 100%)`,
  'soft-space': (c) => `linear-gradient(178deg, ${c[4]} 0%, ${c[2]} 28%, ${c[0]} 50%, ${c[3]} 72%, ${c[1]} 95%, ${c[4]} 100%)`,
  'north-glow': (c) => `linear-gradient(178deg, ${c[0]} 0%, ${c[1]} 16%, ${c[4]} 36%, ${c[4]} 55%, ${c[2]} 68%, ${c[0]} 86%, ${c[1]} 100%)`,
  flashover: (c) => `linear-gradient(168deg, ${c[3]} 0%, ${c[2]} 28%, ${c[1]} 52%, ${c[1]} 66%, ${c[0]} 72%, ${c[4]} 76%, ${c[4]} 100%)`,
  pearl: (c) => `linear-gradient(155deg, ${c[3]} 0%, ${c[4]} 18%, ${c[0]} 44%, ${c[1]} 68%, ${c[2]} 100%)`,
  'cold-front': (c) => `linear-gradient(162deg, ${c[4]} 0%, ${c[4]} 32%, ${c[3]} 42%, ${c[2]} 58%, ${c[1]} 72%, ${c[0]} 82%, ${c[2]} 100%)`,
  'hot-oil': (c) => `linear-gradient(150deg, ${c[4]} 0%, ${c[2]} 20%, ${c[4]} 32%, ${c[1]} 48%, ${c[0]} 64%, ${c[1]} 76%, ${c[2]} 100%)`,
  'under-glow': (c) => `linear-gradient(180deg, ${c[4]} 0%, ${c[3]} 26%, ${c[2]} 38%, ${c[1]} 43%, ${c[0]} 46%, ${c[1]} 50%, ${c[2]} 65%, ${c[4]} 100%)`,
};

function fallbackFor(lamp) {
  return FALLBACKS[lamp.slug](lamp.hex);
}

function head({ title, description, themeColor, prefix }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <meta name="theme-color" content="${themeColor}">
  <meta name="color-scheme" content="dark">
  <link rel="icon" href="${prefix}assets/favicon.svg" type="image/svg+xml">
  <link rel="preload" href="${prefix}assets/fonts/inter-tight-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="${prefix}assets/fonts/jetbrains-mono-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${prefix}css/site.css">
</head>`;
}

function brand(prefix) {
  return `<a class="brand" href="${prefix}" aria-label="Gradient Archive — all lamps">${MARK}<span class="brand-name">Gradient Archive</span></a>`;
}

function buildHome() {
  const first = LAMPS[0];
  const rows = LAMPS.map((lamp, i) => {
    const dots = lamp.hex
      .map((hex, n) => `<i style="--c:${hex}"${n === 0 ? '' : ''}></i>`)
      .join('');
    return `            <li>
              <a href="gradients/${lamp.slug}/" data-index="${i}">
                <span class="idx">${pad2(i + 1)}</span>
                <span class="name">${lamp.name}</span>
                <span class="dots" aria-hidden="true">${dots}</span>
                <span class="go" aria-hidden="true">${ICONS.arrowUpRight}</span>
              </a>
            </li>`;
  }).join('\n');

  const preview = `<a class="preview" id="preview" href="gradients/${first.slug}/" data-text="${first.text}" style="--fallback: ${fallbackFor(first)};" aria-label="Open the ${first.name} lamp">
          <canvas id="heroCanvas" aria-hidden="true"></canvas>
          <div class="preview-scrim" aria-hidden="true"></div>
          <div class="preview-hud">
            <div class="preview-top">
              <span id="previewNo">No. 01</span>
              <span class="preview-live"><i aria-hidden="true"></i>Live lamp</span>
            </div>
            <h2 class="preview-title" id="previewTitle">${first.lines.map((line) => `<span class="line">${line}</span>`).join('')}</h2>
            <div class="preview-spacer"></div>
            <div class="preview-bottom">
              <span class="preview-cta">Enter lamp ${ICONS.arrowUpRight}</span>
              <span class="preview-count" id="previewCount">01 / ${pad2(LAMPS.length)}</span>
            </div>
          </div>
        </a>`;

  return `${head({
    title: 'Gradient Archive — ten ambient lamps',
    description:
      'Ten gradient palettes retuned as slow, glowing lamps. Pick a colour, go full screen, and let it glow like a screensaver.',
    themeColor: '#08080b',
    prefix: '',
  })}
<body class="home" style="--amb-a:${first.ambient[0]};--amb-b:${first.ambient[1]};--amb-c:${first.ambient[2]};">
  <div class="home-ambient" aria-hidden="true">
    <span class="orb orb-a"></span>
    <span class="orb orb-b"></span>
    <span class="orb orb-c"></span>
  </div>

  <div class="home-shell">
    <header class="site-head">
      ${brand('./')}
      <p class="head-center">Ambient lamps — Vol. 01</p>
      <p class="head-meta">Ten colours, no hurry</p>
    </header>

    <main class="home-main">
      <section class="home-copy" aria-labelledby="homeTitle">
        <p class="eyebrow home-eyebrow"><span class="pulse" aria-hidden="true"></span>Ambient lamps<span class="slash" aria-hidden="true"></span>Vol. 01</p>
        <h1 id="homeTitle"><span class="line">Keep a little</span><span class="line">light on.</span></h1>
        <p class="home-lede">Ten palettes, each retuned as a <em>slow lamp</em>. Choose a colour, settle in, and let it glow.</p>
        <ol class="lamp-index" id="lampList" aria-label="The ten lamps">
${rows}
        </ol>
      </section>

      <section class="home-stage" aria-label="Live preview">
        <div class="stage-glow" aria-hidden="true"></div>
        ${preview}
        <p class="stage-caption"><span class="desktop-hint">Hover a name to preview · click to step inside</span><span class="touch-hint">Tap a lamp to step inside</span></p>
      </section>
    </main>

    <footer class="home-foot">
      <span>Ten lamps, no hurry.</span>
      <span>Gradient Archive — MMXXVI</span>
    </footer>
  </div>

  <script type="module" src="./js/home.js"></script>
</body>
</html>
`;
}

function buildLamp(lamp, index) {
  const prev = LAMPS[(index - 1 + LAMPS.length) % LAMPS.length];
  const next = LAMPS[(index + 1) % LAMPS.length];
  const nn = pad2(index + 1);

  const swatches = lamp.hex
    .map(
      (hex) =>
        `          <button class="swatch" type="button" data-hex="${hex}" aria-label="Copy ${hex}" title="Copy ${hex}"><span class="swatch-chip" style="--c:${hex}" aria-hidden="true"></span><span class="swatch-hex">${hex}</span></button>`,
    )
    .join('\n');

  const variation = lamp.variation
    ? `
      <div class="variation glass" role="group" aria-label="${lamp.variation.label}">
        <label class="variation-label" for="variationRange"><span class="variation-long">${lamp.variation.label}</span><span class="variation-short" aria-hidden="true">Var</span></label>
        <input class="variation-range" id="variationRange" type="range" min="${lamp.variation.min}" max="${lamp.variation.max}" step="${lamp.variation.step}" value="${lamp.variation.default}" aria-label="${lamp.variation.label}" autocomplete="off">
        <output class="variation-value" id="variationValue" for="variationRange">${lamp.variation.default}</output>
      </div>`
    : '';

  const atmosphereBtn = lamp.atmosphere
    ? `
        <button class="pill-btn atm-btn glass" id="atmosphereBtn" type="button" aria-expanded="false" aria-controls="atmospherePanel" title="Atmosphere & view (A)">${ICONS.sliders}<span class="atm-btn-label">Atmosphere</span></button>`
    : '';

  const atmospherePanel = lamp.atmosphere
    ? (() => {
      const atm = lamp.atmosphere;
      const palButtons = atm.palettes
        .map(
          (p) =>
            `          <button class="atm-pal${p.id === atm.palettes[0].id ? ' is-active' : ''}" type="button" data-atm-palette="${p.id}" aria-pressed="${p.id === atm.palettes[0].id ? 'true' : 'false'}" title="${p.name}"><span class="atm-pal-dots" aria-hidden="true">${p.hex.slice(0, 4).map((h) => `<i style="--c:${h}"></i>`).join('')}</span><span class="atm-pal-name">${p.name}</span></button>`,
        )
        .join('\n');
      const chipGroup = (key, items) =>
        items
          .map(
            (item) =>
              `          <button class="atm-chip${item.index === 0 ? ' is-active' : ''}" type="button" data-atm-${key}="${item.id}" aria-pressed="${item.index === 0 ? 'true' : 'false'}">${item.name}</button>`,
          )
          .join('\n');
      return `
    <aside class="atmosphere-panel glass" id="atmospherePanel" aria-label="Atmosphere controls" hidden>
      <div class="atm-head">
        <span class="atm-title">Atmosphere</span>
        <div class="atm-actions">
          <button class="atm-action" id="atmShuffleBtn" type="button" title="Try a random combination">Shuffle</button>
          <button class="atm-action" id="atmCopyBtn" type="button" title="Copy shareable link">Share</button>
          <button class="atm-action" id="atmResetBtn" type="button" title="Reset to classic default">Reset</button>
          <button class="atm-close" id="atmCloseBtn" type="button" aria-label="Close atmosphere panel" title="Close (Esc)">${ICONS.close}</button>
        </div>
      </div>

      <div class="atm-section">
        <p class="atm-label">Palette</p>
        <div class="atm-pal-grid" role="group" aria-label="Color palette">
${palButtons}
        </div>
      </div>

      <div class="atm-section">
        <p class="atm-label">Perspective</p>
        <div class="atm-chip-grid" role="group" aria-label="Perspective view">
${chipGroup('view', atm.views)}
        </div>
      </div>

      <div class="atm-section">
        <p class="atm-label">Landscape</p>
        <div class="atm-chip-grid" role="group" aria-label="Landscape horizon">
${chipGroup('landscape', atm.landscapes)}
        </div>
      </div>

      <div class="atm-section">
        <p class="atm-label">Motion</p>
        <div class="atm-chip-grid" role="group" aria-label="Motion preset">
${chipGroup('motion', atm.motions)}
        </div>
      </div>

      <div class="atm-section atm-fov-row">
        <label class="atm-label" for="fovRange">${atm.fov.label}</label>
        <div class="atm-range-wrap">
          <input class="atm-range" id="fovRange" type="range" min="${atm.fov.min}" max="${atm.fov.max}" step="${atm.fov.step}" value="${atm.fov.default}" aria-label="${atm.fov.label}" autocomplete="off">
          <output class="variation-value" id="fovValue" for="fovRange">${atm.fov.default}°</output>
        </div>
      </div>
    </aside>`;
    })()
    : '';

  return `${head({
    title: `${lamp.name} — Gradient Archive`,
    description: `${lamp.tagline} An ambient gradient lamp made from ${lamp.hex.join(', ')}.`,
    themeColor: lamp.hex[4],
    prefix: '../../',
  })}
<body class="lamp-page text-${lamp.text}" data-lamp="${lamp.slug}">
  <main class="lamp" id="lamp" style="--fallback: ${fallbackFor(lamp)};">
    <canvas class="lamp-canvas" id="lampCanvas" aria-label="Animated ambient gradient: ${lamp.name}"></canvas>
    <div class="lamp-vignette" aria-hidden="true"></div>

    <header class="lamp-head hud">
      ${brand('../../')}
      <div class="lamp-head-right">
        <span class="lamp-count">${nn} / ${pad2(LAMPS.length)}</span>${atmosphereBtn}
        <a class="pill-btn glass" href="../../" aria-label="Index — all ten lamps" title="All lamps (Esc)">${ICONS.grid}Index</a>
        <button class="icon-btn glass" id="fullscreenBtn" type="button" aria-label="Enter fullscreen" title="Fullscreen (F)">${ICONS.fullEnter}${ICONS.fullExit}</button>
      </div>
    </header>${atmospherePanel}

    <section class="lamp-title hud" aria-labelledby="lampTitle">
      <p class="eyebrow">No. ${nn} — ${lamp.kind}</p>
      <h1 id="lampTitle">${lamp.lines.map((line) => `<span class="line">${line}</span>`).join('')}</h1>
      <p class="lamp-tagline">${lamp.tagline}</p>
    </section>

    <footer class="lamp-foot hud${lamp.variation ? ' has-variation' : ''}">
      <div class="palette glass" role="group" aria-label="Colour palette. Select a colour to copy its hex value.">
${swatches}
      </div>${variation}
      <p class="lamp-hint" aria-hidden="true">← → wander <i></i> F fullscreen <i></i> Esc index</p>
      <nav class="lamp-nav" aria-label="Lamp navigation">
        <a class="nav-btn glass" href="../${prev.slug}/" data-nav="prev" aria-label="Previous lamp: ${prev.name}" title="Previous — ${prev.name} (←)">${ICONS.arrowLeft}</a>
        <span class="nav-pos"><b>${nn}</b> / ${pad2(LAMPS.length)}</span>
        <a class="nav-btn glass" href="../${next.slug}/" data-nav="next" aria-label="Next lamp: ${next.name}" title="Next — ${next.name} (→)">${ICONS.arrowRight}</a>
      </nav>
    </footer>

    <div class="toast" id="toast" role="status" aria-live="polite"></div>
  </main>

  <script type="module" src="../../js/lamp.js"></script>
</body>
</html>
`;
}

async function main() {
  const home = buildHome();
  await writeFile(path.join(ROOT, 'index.html'), home, 'utf8');
  for (let i = 0; i < LAMPS.length; i++) {
    const lamp = LAMPS[i];
    const dir = path.join(ROOT, 'gradients', lamp.slug);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'index.html'), buildLamp(lamp, i), 'utf8');
  }
  console.log(`Built index + ${LAMPS.length} lamp pages.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
