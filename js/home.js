import { LAMPS } from './data.js';
import { LampRenderer, prefersReducedMotion } from './engine.js';

const homeEl = document.querySelector('.home');
const preview = document.getElementById('preview');
const previewNo = document.getElementById('previewNo');
const previewTitle = document.getElementById('previewTitle');
const previewCount = document.getElementById('previewCount');
const canvas = document.getElementById('heroCanvas');
const listLinks = Array.from(document.querySelectorAll('#lampList a[data-index]'));

const pad2 = (n) => String(n).padStart(2, '0');

function fallbackFor(lamp) {
  const [c0, c1, c2, c3, c4] = lamp.hex;
  return `linear-gradient(168deg, ${c4} 0%, ${c3} 30%, ${c2} 56%, ${c1} 80%, ${c0} 100%)`;
}

const renderer = new LampRenderer(canvas, {
  index: 0,
  maxDpr: 1.35,
  maxPixels: 2200000,
});
renderer.start();

let current = -1;
let pendingTimer = 0;

function applyLamp(index) {
  const lamp = LAMPS[index];
  const nn = pad2(index + 1);

  preview.dataset.text = lamp.text;
  preview.style.setProperty('--fallback', fallbackFor(lamp));
  previewNo.textContent = `No. ${nn}`;
  previewTitle.innerHTML = lamp.lines.map((line) => `<span class="line">${line}</span>`).join('');
  previewCount.textContent = `${nn} / ${pad2(LAMPS.length)}`;

  // Ambient light on the home page borrows two strong tones and one pale one.
  homeEl.style.setProperty('--amb-a', lamp.ambient[0]);
  homeEl.style.setProperty('--amb-b', lamp.ambient[1]);
  homeEl.style.setProperty('--amb-c', lamp.ambient[2]);

  renderer.setLamp(index);
}

function select(index, immediate = false) {
  if (index === current) return;
  current = index;
  const lamp = LAMPS[index];

  listLinks.forEach((link, i) => {
    link.classList.toggle('is-active', i === index);
  });
  preview.setAttribute('href', `gradients/${lamp.slug}/`);
  preview.setAttribute('aria-label', `Open the ${lamp.name} lamp`);

  clearTimeout(pendingTimer);

  if (immediate || prefersReducedMotion() || renderer.failed) {
    preview.classList.remove('is-switching');
    applyLamp(index);
    return;
  }

  preview.classList.add('is-switching');
  pendingTimer = window.setTimeout(() => {
    applyLamp(index);
    // Let the freshly drawn frame land before fading back in.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => preview.classList.remove('is-switching'));
    });
  }, 190);
}

listLinks.forEach((link, index) => {
  link.addEventListener('pointerenter', () => select(index));
  link.addEventListener('focus', () => select(index));
});

// Warm every shader while the page is idle so the first hover is already smooth.
function warmShaders(index = 1) {
  if (renderer.failed || index >= LAMPS.length) return;
  const compileNext = () => {
    renderer.warm(index);
    if (index + 1 < LAMPS.length) {
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(compileNext, { timeout: 900 });
      } else {
        window.setTimeout(compileNext, 140);
      }
    }
  };
  window.setTimeout(compileNext, 1600);
}

// Pause the preview when it scrolls out of view on small screens.
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) renderer.setVisible(entry.isIntersecting);
    },
    { threshold: 0.04 },
  );
  observer.observe(preview);
}

window.addEventListener('pageshow', () => {
  clearTimeout(pendingTimer);
  preview.classList.remove('is-switching');
  if (current >= 0) applyLamp(current);
});

// Initial state: First Light. Already in the static HTML, but applying it once
// keeps the JS state and the DOM in sync (and covers bfcache restores).
select(0, true);
if (listLinks[0]) listLinks[0].classList.add('is-active');
warmShaders(1);
