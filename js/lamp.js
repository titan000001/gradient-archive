import { LAMPS } from './data.js';
import { LampRenderer, prefersReducedMotion } from './engine.js';

const lampEl = document.getElementById('lamp');
const canvas = document.getElementById('lampCanvas');
const fullscreenBtn = document.getElementById('fullscreenBtn');
const toast = document.getElementById('toast');
const slug = document.body.dataset.lamp || '';
const lampIndex = Math.max(0, LAMPS.findIndex((lamp) => lamp.slug === slug));
const lamp = LAMPS[lampIndex];
const pad2 = (n) => String(n).padStart(2, '0');

// ── The light ───────────────────────────────────────────────────────────────

const renderer = new LampRenderer(canvas, {
  index: lampIndex,
  maxDpr: 1.25,
  maxPixels: 2073600,
});
renderer.start();

// ── Variation slider ───────────────────────────────────────────────────────
// Scenes that accept u_variation (currently North Glow) can reshape themselves
// continuously. The value is kept per lamp, can be shared with ?var=42, and
// works even in the reduced-motion still frame because setVariation redraws.

const variationCfg = lamp.variation || null;
const variationInput = document.getElementById('variationRange');
const variationValue = document.getElementById('variationValue');
const variationKey = `gradient-archive:variation:${slug}`;

function clampVariation(value) {
  const min = variationCfg?.min ?? 0;
  const max = variationCfg?.max ?? 100;
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, Math.round(number)));
}

function applyVariation(value, persist = false) {
  if (!variationCfg || !variationInput) return;
  const v = clampVariation(value);
  const span = Math.max(1, (variationCfg.max ?? 100) - (variationCfg.min ?? 0));
  const norm = (v - (variationCfg.min ?? 0)) / span;
  variationInput.value = String(v);
  variationInput.style.setProperty('--fill', `${(norm * 100).toFixed(1)}%`);
  variationInput.setAttribute('aria-valuetext', `${v} of ${variationCfg.max ?? 100}`);
  if (variationValue) variationValue.textContent = String(v);
  renderer.setVariation(norm);
  if (persist) {
    try {
      localStorage.setItem(variationKey, String(v));
    } catch {
      // Private mode or blocked storage: the slider still works for this visit.
    }
  }
}

if (variationCfg && variationInput) {
  let stored = null;
  try {
    stored = localStorage.getItem(variationKey);
  } catch {
    stored = null;
  }
  const query = new URLSearchParams(window.location.search).get('var');
  const initial = query !== null ? query : stored !== null ? stored : variationCfg.default;
  applyVariation(initial, query !== null);

  variationInput.addEventListener('input', () => {
    applyVariation(variationInput.value, true);
    wake(5200);
  });
  variationInput.addEventListener('change', () => wake());
  variationInput.addEventListener('focus', () => wake());
  variationInput.addEventListener('blur', () => scheduleHide());
}

// ── Atmosphere controls (North Glow: palettes, views, landscapes, motion, FOV) ─

const atmCfg = lamp.atmosphere || null;
const atmBtn = document.getElementById('atmosphereBtn');
const atmPanel = document.getElementById('atmospherePanel');
const atmCloseBtn = document.getElementById('atmCloseBtn');
const atmShuffleBtn = document.getElementById('atmShuffleBtn');
const atmCopyBtn = document.getElementById('atmCopyBtn');
const atmResetBtn = document.getElementById('atmResetBtn');
const fovInput = document.getElementById('fovRange');
const fovValue = document.getElementById('fovValue');
const atmStorageKey = `gradient-archive:atmosphere:${slug}`;
const taglineEl = document.querySelector('.lamp-tagline');
const themeMeta = document.querySelector('meta[name="theme-color"]');

const atmState = atmCfg
  ? {
      palette: atmCfg.palettes[0].id,
      view: atmCfg.views[0].id,
      landscape: atmCfg.landscapes[0].id,
      motion: atmCfg.motions[0].id,
      fov: atmCfg.fov.default,
    }
  : null;

function hexToLinearArr(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.pow(v / 255, 2.2));
}

function fovToScale(deg) {
  const d = Math.min(atmCfg.fov.max, Math.max(atmCfg.fov.min, Number(deg) || atmCfg.fov.default));
  const defScale = 1 / 0.78;
  if (d <= 78) return 0.94 + ((d - 58) / 20) * (defScale - 0.94);
  return defScale + ((d - 78) / 54) * (2.02 - defScale);
}

function findById(list, id) {
  return list.find((item) => item.id === id) || list[0];
}

function isAtmOpen() {
  return Boolean(atmPanel && !atmPanel.hidden);
}

function setAtmOpen(open) {
  if (!atmPanel || !atmBtn) return;
  atmPanel.hidden = !open;
  atmPanel.classList.toggle('is-open', open);
  atmBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  atmBtn.classList.toggle('is-active', open);
  if (open) {
    wake();
    clearTimeout(hideTimer);
  } else {
    scheduleHide();
  }
}

function syncSwatches(hexes) {
  const buttons = lampEl.querySelectorAll('.swatch');
  buttons.forEach((button, i) => {
    const hex = hexes[i];
    if (!hex) return;
    button.dataset.hex = hex;
    button.setAttribute('aria-label', `Copy ${hex}`);
    button.setAttribute('title', `Copy ${hex}`);
    const chip = button.querySelector('.swatch-chip');
    if (chip) chip.style.setProperty('--c', hex);
    const label = button.querySelector('.swatch-hex');
    if (label) label.textContent = hex;
  });
  lampEl.style.setProperty('--logo-a', hexes[0]);
  lampEl.style.setProperty('--logo-b', hexes[2]);
  lampEl.style.setProperty('--logo-c', hexes[0]);
}

syncSwatches(lamp.hex);

function applyAtmosphere(persist = false) {
  if (!atmCfg || !atmState) return;
  const pal = findById(atmCfg.palettes, atmState.palette);
  const view = findById(atmCfg.views, atmState.view);
  const land = findById(atmCfg.landscapes, atmState.landscape);
  const mot = findById(atmCfg.motions, atmState.motion);
  const fov = Math.min(atmCfg.fov.max, Math.max(atmCfg.fov.min, Math.round(Number(atmState.fov) || atmCfg.fov.default)));

  atmState.palette = pal.id;
  atmState.view = view.id;
  atmState.landscape = land.id;
  atmState.motion = mot.id;
  atmState.fov = fov;

  renderer.setAtmosphere({
    pal: pal.hex.map(hexToLinearArr),
    fringe: hexToLinearArr(pal.fringe),
    fovScale: fovToScale(fov),
    viewMode: view.index,
    landscape: land.index,
    motion: mot.index,
  });

  syncSwatches(pal.hex);
  if (taglineEl && pal.tagline) taglineEl.textContent = pal.tagline;
  if (themeMeta) themeMeta.setAttribute('content', pal.hex[4]);
  lampEl.style.setProperty(
    '--fallback',
    `linear-gradient(178deg, ${pal.hex[0]} 0%, ${pal.hex[1]} 16%, ${pal.hex[4]} 36%, ${pal.hex[4]} 55%, ${pal.hex[2]} 68%, ${pal.hex[0]} 86%, ${pal.hex[1]} 100%)`,
  );

  if (fovInput) {
    const span = Math.max(1, atmCfg.fov.max - atmCfg.fov.min);
    const pct = ((fov - atmCfg.fov.min) / span) * 100;
    fovInput.value = String(fov);
    fovInput.style.setProperty('--fill', `${pct.toFixed(1)}%`);
    fovInput.setAttribute('aria-valuetext', `${fov} degrees`);
  }
  if (fovValue) fovValue.textContent = `${fov}°`;

  if (atmPanel) {
    atmPanel.querySelectorAll('[data-atm-palette]').forEach((btn) => {
      const active = btn.dataset.atmPalette === pal.id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    atmPanel.querySelectorAll('[data-atm-view]').forEach((btn) => {
      const active = btn.dataset.atmView === view.id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    atmPanel.querySelectorAll('[data-atm-landscape]').forEach((btn) => {
      const active = btn.dataset.atmLandscape === land.id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    atmPanel.querySelectorAll('[data-atm-motion]').forEach((btn) => {
      const active = btn.dataset.atmMotion === mot.id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  if (persist) {
    try {
      localStorage.setItem(atmStorageKey, JSON.stringify(atmState));
    } catch {
      // Ignore storage errors in private mode.
    }
  }
}

function buildShareUrl() {
  const url = new URL(window.location.href);
  url.search = '';
  if (variationInput) url.searchParams.set('var', variationInput.value);
  if (atmState) {
    url.searchParams.set('palette', atmState.palette);
    url.searchParams.set('view', atmState.view);
    url.searchParams.set('land', atmState.landscape);
    url.searchParams.set('motion', atmState.motion);
    url.searchParams.set('fov', String(atmState.fov));
  }
  return url.toString();
}

if (atmCfg && atmState) {
  let saved = null;
  try {
    const raw = localStorage.getItem(atmStorageKey);
    if (raw) saved = JSON.parse(raw);
  } catch {
    saved = null;
  }
  const params = new URLSearchParams(window.location.search);
  const qPal = params.get('palette');
  const qView = params.get('view');
  const qLand = params.get('land');
  const qMot = params.get('motion');
  const qFov = params.get('fov');
  const hasQuery = Boolean(qPal || qView || qLand || qMot || qFov);

  if (saved && typeof saved === 'object') {
    if (saved.palette) atmState.palette = saved.palette;
    if (saved.view) atmState.view = saved.view;
    if (saved.landscape) atmState.landscape = saved.landscape;
    if (saved.motion) atmState.motion = saved.motion;
    if (saved.fov !== undefined) atmState.fov = saved.fov;
  }
  if (qPal) atmState.palette = qPal;
  if (qView) atmState.view = qView;
  if (qLand) atmState.landscape = qLand;
  if (qMot) atmState.motion = qMot;
  if (qFov !== null && Number.isFinite(Number(qFov))) atmState.fov = Number(qFov);

  applyAtmosphere(hasQuery);

  if (atmBtn) {
    atmBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      setAtmOpen(!isAtmOpen());
    });
  }
  if (atmCloseBtn) {
    atmCloseBtn.addEventListener('click', () => setAtmOpen(false));
  }
  if (atmPanel) {
    atmPanel.addEventListener('click', (event) => {
      event.stopPropagation();
      const target = event.target instanceof Element ? event.target.closest('button') : null;
      if (!target) return;
      if (target.dataset.atmPalette) {
        atmState.palette = target.dataset.atmPalette;
        applyAtmosphere(true);
      } else if (target.dataset.atmView) {
        atmState.view = target.dataset.atmView;
        applyAtmosphere(true);
      } else if (target.dataset.atmLandscape) {
        atmState.landscape = target.dataset.atmLandscape;
        applyAtmosphere(true);
      } else if (target.dataset.atmMotion) {
        atmState.motion = target.dataset.atmMotion;
        applyAtmosphere(true);
      }
    });
  }
  if (fovInput) {
    fovInput.addEventListener('input', () => {
      atmState.fov = Number(fovInput.value);
      applyAtmosphere(true);
    });
  }
  if (atmShuffleBtn) {
    atmShuffleBtn.addEventListener('click', () => {
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)].id;
      atmState.palette = pick(atmCfg.palettes);
      atmState.view = pick(atmCfg.views);
      atmState.landscape = pick(atmCfg.landscapes);
      atmState.motion = pick(atmCfg.motions);
      atmState.fov = Math.round(68 + Math.random() * 44);
      applyAtmosphere(true);
      if (variationCfg && variationInput) {
        applyVariation(Math.floor(Math.random() * 101), true);
      }
      const pName = findById(atmCfg.palettes, atmState.palette).name;
      const lName = findById(atmCfg.landscapes, atmState.landscape).name;
      showToast(`${pName} · ${lName}`);
    });
  }
  if (atmResetBtn) {
    atmResetBtn.addEventListener('click', () => {
      atmState.palette = atmCfg.palettes[0].id;
      atmState.view = atmCfg.views[0].id;
      atmState.landscape = atmCfg.landscapes[0].id;
      atmState.motion = atmCfg.motions[0].id;
      atmState.fov = atmCfg.fov.default;
      applyAtmosphere(true);
      if (variationCfg && variationInput) {
        applyVariation(variationCfg.default, true);
      }
      showToast('Classic North Glow restored');
    });
  }
  if (atmCopyBtn) {
    atmCopyBtn.addEventListener('click', async () => {
      const share = buildShareUrl();
      let ok = false;
      try {
        await navigator.clipboard.writeText(share);
        ok = true;
      } catch {
        ok = legacyCopy(share);
      }
      showToast(ok ? 'Atmosphere link copied' : 'Could not copy link');
    });
  }
  document.addEventListener('pointerdown', (event) => {
    if (!isAtmOpen()) return;
    const t = event.target;
    if (t instanceof Node && (atmPanel.contains(t) || (atmBtn && atmBtn.contains(t)))) return;
    setAtmOpen(false);
  });
}

// ── Interface auto-hide ─────────────────────────────────────────────────────
// The lamp should be leaveable as a pure screensaver: the HUD fades after a few
// quiet seconds, the cursor disappears, and any movement wakes it again.

const HIDE_DELAY = window.matchMedia('(hover: none)').matches ? 4600 : 4200;
let hideTimer = 0;
let toastTimer = 0;
let uiHidden = false;

function hudBusy() {
  if (isAtmOpen()) return true;
  return Boolean(
    lampEl.querySelector(
      '.hud a:hover, .hud button:hover, .hud .glass:hover, .hud a:focus-visible, .hud button:focus-visible, .hud input:hover, .hud input:focus-visible',
    ),
  );
}

function hideHud() {
  if (prefersReducedMotion()) return;
  if (hudBusy()) {
    scheduleHide(1100);
    return;
  }
  uiHidden = true;
  lampEl.classList.add('ui-hidden');
  toast.classList.remove('is-visible');
}

function scheduleHide(ms = HIDE_DELAY) {
  clearTimeout(hideTimer);
  if (prefersReducedMotion()) return;
  hideTimer = window.setTimeout(hideHud, ms);
}

function wake(linger = 0) {
  clearTimeout(hideTimer);
  if (uiHidden || lampEl.classList.contains('ui-hidden')) {
    uiHidden = false;
    lampEl.classList.remove('ui-hidden');
  }
  if (linger > 0) {
    hideTimer = window.setTimeout(hideHud, linger);
  } else {
    scheduleHide();
  }
}

function quietDown() {
  if (prefersReducedMotion()) {
    clearTimeout(hideTimer);
    return;
  }
  clearTimeout(hideTimer);
  hideTimer = window.setTimeout(hideHud, 900);
}

let lastMoveWake = 0;
window.addEventListener('pointermove', (event) => {
  // Waking on every tiny move is fine; throttle timer churn while HUD is visible.
  if (event.pointerType === 'touch') return;
  const now = performance.now();
  if (!uiHidden && !lampEl.classList.contains('ui-hidden') && now - lastMoveWake < 250) return;
  lastMoveWake = now;
  wake();
}, { passive: true });
window.addEventListener('pointerdown', () => wake());
window.addEventListener('keydown', () => wake());
window.addEventListener('focusin', () => wake());
window.addEventListener('blur', () => quietDown());
document.addEventListener('mouseleave', () => quietDown());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearTimeout(hideTimer);
  else scheduleHide();
});

// Start the countdown once the page has settled, unless the visitor is already
// engaging with the interface.
if (!prefersReducedMotion()) {
  hideTimer = window.setTimeout(hideHud, HIDE_DELAY + 900);
}

// ── Toast + palette copy ─────────────────────────────────────────────────────

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 1900);
}

function legacyCopy(text) {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

async function copyHex(hex) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(hex);
    ok = true;
  } catch {
    ok = legacyCopy(hex);
  }
  showToast(ok ? `${hex} copied` : hex);
  wake(2600);
}

lampEl.querySelectorAll('.swatch').forEach((button) => {
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    copyHex(button.dataset.hex);
  });
});

// ── Fullscreen ───────────────────────────────────────────────────────────────

const fsEnabled = Boolean(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
if (!fsEnabled && fullscreenBtn) {
  fullscreenBtn.hidden = true;
}

function isFullscreen() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function syncFullscreenButton() {
  if (!fullscreenBtn) return;
  const active = isFullscreen();
  fullscreenBtn.classList.toggle('is-fullscreen', active);
  fullscreenBtn.setAttribute('aria-label', active ? 'Leave fullscreen' : 'Enter fullscreen');
  fullscreenBtn.setAttribute('title', active ? 'Leave fullscreen (F)' : 'Fullscreen (F)');
}

async function toggleFullscreen() {
  try {
    if (isFullscreen()) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } else if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } else if (document.documentElement.webkitRequestFullscreen) {
      document.documentElement.webkitRequestFullscreen();
    }
  } catch {
    // Some browsers refuse fullscreen outside a user gesture; nothing to do.
  }
  syncFullscreenButton();
  wake();
}

if (fullscreenBtn) {
  fullscreenBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleFullscreen();
  });
}
document.addEventListener('fullscreenchange', syncFullscreenButton);
document.addEventListener('webkitfullscreenchange', syncFullscreenButton);
syncFullscreenButton();

// ── Keyboard travel ──────────────────────────────────────────────────────────

const prevHref = document.querySelector('[data-nav="prev"]')?.getAttribute('href');
const nextHref = document.querySelector('[data-nav="next"]')?.getAttribute('href');

// Lamps travel one step at a time, with a short lock-out for the page-enter
// fade so a double-tap never fires two navigations in a row.
let traveling = true;
let travelUnlock = window.setTimeout(() => {
  traveling = false;
}, 720);

function go(href) {
  if (!href || traveling) return;
  traveling = true;
  clearTimeout(travelUnlock);
  wake();
  window.location.href = href;
}

window.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
  // Form controls (the Variation slider) own their arrow/letter keys; Esc can
  // still leave the lamp.
  const target = event.target;
  if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]') && event.key !== 'Escape') return;
  switch (event.key) {
    case 'ArrowLeft':
      event.preventDefault();
      go(prevHref);
      break;
    case 'ArrowRight':
      event.preventDefault();
      go(nextHref);
      break;
    case 'f':
    case 'F':
      if (fsEnabled) {
        event.preventDefault();
        toggleFullscreen();
      }
      break;
    case 'a':
    case 'A':
      if (atmPanel && atmBtn) {
        event.preventDefault();
        setAtmOpen(!isAtmOpen());
      }
      break;
    case 'Escape':
      if (isAtmOpen()) {
        event.preventDefault();
        setAtmOpen(false);
      } else if (!isFullscreen() && !lampEl.classList.contains('ui-hidden')) {
        go('../../');
      }
      break;
    default:
      break;
  }
});

// If the page is restored from the back/forward cache, bring the interface back.
window.addEventListener('pageshow', () => {
  clearTimeout(travelUnlock);
  traveling = true;
  travelUnlock = window.setTimeout(() => {
    traveling = false;
  }, 720);
  wake();
});

// Free WebGL buffers/programs when leaving the page (preserve for bfcache).
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) renderer.destroy();
});

// Expose a tiny handle for debugging / screenshot tooling.
window.__lamp = { renderer, lamp: lampIndex, atmosphere: atmState, setAtmosphere: applyAtmosphere };
