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
  maxDpr: 1.35,
  maxPixels: 2700000,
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

// ── Interface auto-hide ─────────────────────────────────────────────────────
// The lamp should be leaveable as a pure screensaver: the HUD fades after a few
// quiet seconds, the cursor disappears, and any movement wakes it again.

const HIDE_DELAY = window.matchMedia('(hover: none)').matches ? 4600 : 4200;
let hideTimer = 0;
let toastTimer = 0;
let uiHidden = false;

function hudBusy() {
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

window.addEventListener('pointermove', (event) => {
  // Waking on every tiny move is fine; hovered HUD controls keep themselves visible.
  if (event.pointerType === 'touch') return;
  wake();
});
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
    case 'Escape':
      if (!isFullscreen() && !lampEl.classList.contains('ui-hidden')) {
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

// Expose a tiny handle for debugging / screenshot tooling.
window.__lamp = { renderer, lamp: lampIndex };
