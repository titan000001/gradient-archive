// Behaviour + layout regression pass. Start the local server first, then:
//   npm run qa
// Checks the index hover preview, HUD auto-hide/wake, swatch copy toast,
// keyboard travel, reduced-motion behaviour and layout at six viewports.
// Set BASE_URL to test another host. Screenshots live in scripts/shoot.mjs.
import puppeteer from 'puppeteer-core';
import { LAMPS } from '../js/data.js';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-webgl', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars'],
});
const results = [];
const ok = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);

async function open(url, viewport = { width: 1280, height: 800 }) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  const errors = [];
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    const text = m.text();
    if (text.includes('GL Driver Message') || text.includes('GPU stall')) return;
    errors.push(`[${m.type()}] ${text}`);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`[http ${r.status()}] ${r.url()}`);
  });
  await page.goto(url, { waitUntil: 'networkidle0' });
  return { page, errors };
}

// ── 1. Home: rows, links, hover preview ─────────────────────────────────────
{
  const { page, errors } = await open(`${BASE}/`);
  const rows = await page.$$eval('#lampList a', (els) => els.map((a) => ({ href: a.getAttribute('href'), name: a.querySelector('.name').textContent, dots: a.querySelectorAll('.dots i').length })));
  ok('home has 10 rows', rows.length === 10);
  ok('home row hrefs match slugs', rows.every((r, i) => r.href === `gradients/${LAMPS[i].slug}/`));
  ok('home row names match', rows.every((r, i) => r.name === LAMPS[i].name));
  ok('home row dots = 5', rows.every((r) => r.dots === 5));

  await page.hover('#lampList a[data-index="7"]');
  await sleep(750);
  const preview = await page.evaluate(() => ({
    href: document.getElementById('preview').getAttribute('href'),
    title: document.getElementById('previewTitle').textContent,
    text: document.getElementById('preview').dataset.text,
    no: document.getElementById('previewNo').textContent,
    count: document.getElementById('previewCount').textContent,
    active: document.querySelector('#lampList a.is-active')?.dataset.index,
    switching: document.getElementById('preview').classList.contains('is-switching'),
  }));
  ok('hover switches preview', preview.href === 'gradients/cold-front/' && preview.title === 'ColdFront' && preview.no === 'No. 08' && preview.count === '08 / 10' && preview.active === '7', JSON.stringify(preview));
  ok('dark/light overlay follows lamp', (await (async () => { await page.hover('#lampList a[data-index="3"]'); await sleep(700); return page.$eval('#preview', (el) => el.dataset.text); })()) === 'dark');
  ok('home console clean', errors.length === 0, errors.join(' | '));
  await page.close();
}

// ── 2. Lamp interactions ────────────────────────────────────────────────────
{
  const { page, errors } = await open(`${BASE}/gradients/riot/`);
  await page.waitForFunction('window.__lamp !== undefined');
  ok('lamp renderer active', await page.evaluate(() => Boolean(window.__lamp.renderer.prog) && !window.__lamp.renderer.failed));

  // HUD auto-hides
  await sleep(6300);
  ok('HUD auto-hides', await page.evaluate(() => document.getElementById('lamp').classList.contains('ui-hidden')));
  await page.mouse.move(400, 300);
  await page.mouse.move(430, 320);
  await sleep(200);
  ok('HUD wakes on pointer move', await page.evaluate(() => !document.getElementById('lamp').classList.contains('ui-hidden')));
  ok('cursor restored', await page.evaluate(() => getComputedStyle(document.getElementById('lamp')).cursor !== 'none'));

  // toast + copy
  await page.click('.swatch[data-hex="#FA2C15"]');
  await sleep(250);
  const toast = await page.evaluate(() => ({ text: document.getElementById('toast').textContent, visible: document.getElementById('toast').classList.contains('is-visible') }));
  ok('swatch click copies + shows toast', toast.visible && /#FA2C15/.test(toast.text), JSON.stringify(toast));

  // prev/next hrefs
  const nav = await page.evaluate(() => ({
    prev: document.querySelector('[data-nav="prev"]').getAttribute('href'),
    next: document.querySelector('[data-nav="next"]').getAttribute('href'),
  }));
  ok('prev/next hrefs', nav.prev === '../ultra-silk/' && nav.next === '../soft-space/', JSON.stringify(nav));

  // keyboard → next
  await page.keyboard.press('ArrowRight');
  await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => {});
  await sleep(900);
  ok('ArrowRight navigates to next lamp', page.url().endsWith('/gradients/soft-space/'), page.url());

  // keyboard ← back to riot
  await page.waitForFunction('window.__lamp !== undefined');
  await page.keyboard.press('ArrowLeft');
  await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => {});
  await sleep(900);
  ok('ArrowLeft navigates to previous lamp', page.url().endsWith('/gradients/riot/'), page.url());

  // Escape → home when HUD visible
  await page.waitForFunction('window.__lamp !== undefined');
  await page.keyboard.press('Escape');
  await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => {});
  await sleep(900);
  ok('Escape returns home', /127\.0\.0\.1:4173\/(index\.html)?$/.test(page.url()), page.url());
  ok('lamp console clean', errors.length === 0, errors.join(' | '));
  await page.close();
}

// ── 3. Reduced motion: static frame, no animation loop ─────────────────────
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1000, height: 640 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/gradients/hot-oil/`, { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.__lamp !== undefined');
  await sleep(900);
  const a = await page.evaluate(() => ({ t: window.__lamp.renderer.elapsed, raf: window.__lamp.renderer.raf, hidden: document.getElementById('lamp').classList.contains('ui-hidden'), w: document.getElementById('lampCanvas').width }));
  await sleep(900);
  const b = await page.evaluate(() => ({ t: window.__lamp.renderer.elapsed, raf: window.__lamp.renderer.raf, hidden: document.getElementById('lamp').classList.contains('ui-hidden') }));
  ok('reduced motion: frozen time, no RAF', a.t === b.t && a.raf === 0 && b.raf === 0, JSON.stringify({ a, b }));
  ok('reduced motion: HUD stays visible', !a.hidden && !b.hidden);
  ok('reduced motion: canvas drawn', a.w > 0);
  ok('reduced motion: no errors', errors.length === 0, errors.join(' | '));
  await page.close();
}

// ── 4. North Glow: Variation slider + wider FOV ─────────────────────────────
{
  const { page, errors } = await open(`${BASE}/gradients/north-glow/`);
  await page.waitForFunction('window.__lamp !== undefined');
  const initial = await page.evaluate(() => ({
    hasSlider: Boolean(document.getElementById('variationRange')),
    value: document.getElementById('variationRange')?.value,
    out: document.getElementById('variationValue')?.textContent,
    uniform: window.__lamp.renderer.variation,
  }));
  ok('north-glow: variation slider present at default', initial.hasSlider && initial.value === '0' && initial.out === '0' && initial.uniform === 0, JSON.stringify(initial));

  // Keyboard arrows on the focused slider adjust the variation and must not
  // trigger lamp travel.
  await page.focus('#variationRange');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await sleep(250);
  const afterKeys = await page.evaluate(() => ({
    path: location.pathname,
    value: document.getElementById('variationRange').value,
    out: document.getElementById('variationValue').textContent,
    uniform: window.__lamp.renderer.variation,
    fill: document.getElementById('variationRange').style.getPropertyValue('--fill'),
    stored: localStorage.getItem('gradient-archive:variation:north-glow'),
  }));
  ok('north-glow: arrow keys move the slider, not the lamp', afterKeys.path.endsWith('/gradients/north-glow/') && afterKeys.value === '3' && Math.abs(afterKeys.uniform - 0.03) < 1e-6, JSON.stringify(afterKeys));
  ok('north-glow: slider output, fill and storage follow', afterKeys.out === '3' && Math.abs(parseFloat(afterKeys.fill) - 3) < 0.01 && afterKeys.stored === '3', JSON.stringify(afterKeys));

  // Jump to 55, reload, and confirm the choice is restored.
  await page.evaluate(() => {
    const el = document.getElementById('variationRange');
    el.value = '55';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(200);
  const afterSet = await page.evaluate(() => ({
    value: document.getElementById('variationRange').value,
    out: document.getElementById('variationValue').textContent,
    uniform: window.__lamp.renderer.variation,
    stored: localStorage.getItem('gradient-archive:variation:north-glow'),
  }));
  ok('north-glow: variation jumps to 55 and persists', afterSet.value === '55' && afterSet.out === '55' && Math.abs(afterSet.uniform - 0.55) < 1e-6 && afterSet.stored === '55', JSON.stringify(afterSet));

  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForFunction('window.__lamp !== undefined');
  const restored = await page.evaluate(() => ({ value: document.getElementById('variationRange').value, uniform: window.__lamp.renderer.variation }));
  ok('north-glow: variation restored on reload', restored.value === '55' && Math.abs(restored.uniform - 0.55) < 1e-6, JSON.stringify(restored));

  // A shared ?var= link wins over stored value and is remembered.
  await page.goto(`${BASE}/gradients/north-glow/?var=25`, { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.__lamp !== undefined');
  const shared = await page.evaluate(() => ({
    value: document.getElementById('variationRange').value,
    uniform: window.__lamp.renderer.variation,
    stored: localStorage.getItem('gradient-archive:variation:north-glow'),
  }));
  ok('north-glow: ?var=25 sets and stores variation', shared.value === '25' && Math.abs(shared.uniform - 0.25) < 1e-6 && shared.stored === '25', JSON.stringify(shared));
  ok('north-glow console clean', errors.length === 0, errors.join(' | '));
  await page.evaluate(() => localStorage.removeItem('gradient-archive:variation:north-glow'));
  await page.close();
}

// ── 5. Reduced motion still redraws the still frame when Variation changes ──
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1000, height: 640 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/gradients/north-glow/?var=0`, { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.__lamp !== undefined');
  await sleep(600);
  const clip = { x: 0, y: 0, width: 480, height: 300 };
  const shotA = await page.screenshot({ clip, encoding: 'base64' });
  const before = await page.evaluate(() => ({ t: window.__lamp.renderer.elapsed, raf: window.__lamp.renderer.raf }));
  await page.evaluate(() => {
    const el = document.getElementById('variationRange');
    el.value = '100';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(350);
  const shotB = await page.screenshot({ clip, encoding: 'base64' });
  const after = await page.evaluate(() => ({ t: window.__lamp.renderer.elapsed, raf: window.__lamp.renderer.raf, v: window.__lamp.renderer.variation }));
  ok('reduced motion: slider redraws still frame without restarting time', shotA !== shotB && before.t === after.t && before.raf === 0 && after.raf === 0 && after.v === 1 && errors.length === 0, JSON.stringify({ before, after, changed: shotA !== shotB, errors }));
  await page.evaluate(() => localStorage.removeItem('gradient-archive:variation:north-glow'));
  await page.close();
}

// ── 6. Layout sanity across viewports ───────────────────────────────────────
for (const [label, viewport] of [
  ['desktop 1440x900', { width: 1440, height: 900 }],
  ['laptop 1280x720', { width: 1280, height: 720 }],
  ['tablet 820x1180', { width: 820, height: 1180 }],
  ['phone 390x844', { width: 390, height: 844, isMobile: true, hasTouch: true }],
  ['small phone 360x640', { width: 360, height: 640, isMobile: true, hasTouch: true }],
  ['landscape phone 844x390', { width: 844, height: 390, isMobile: true, hasTouch: true }],
]) {
  const { page } = await open(`${BASE}/gradients/flashover/`, viewport);
  await sleep(300);
  const m = await page.evaluate(() => {
    const de = document.documentElement;
    const r = (sel) => document.querySelector(sel).getBoundingClientRect();
    const title = r('.lamp-title');
    const foot = r('.lamp-foot');
    const head = r('.lamp-head');
    const footEl = document.querySelector('.lamp-foot');
    const palette = r('.palette');
    const navEl = document.querySelector('.lamp-nav').getBoundingClientRect();
    return {
      hOverflow: de.scrollWidth - window.innerWidth,
      titleBottom: Math.round(title.bottom),
      footTop: Math.round(foot.top),
      footBottom: Math.round(foot.bottom),
      vh: window.innerHeight,
      headRight: Math.round(head.right),
      paletteRight: Math.round(palette.right),
      navRight: Math.round(navEl.right),
      paletteScroll: document.querySelector('.palette').scrollWidth - document.querySelector('.palette').clientWidth,
      navOverlap: !(palette.right <= navEl.left || palette.bottom <= navEl.top || navEl.right <= palette.left || navEl.bottom <= palette.top),
    };
  });
  const fits = m.hOverflow <= 0 && m.footBottom <= m.vh + 1 && m.titleBottom <= m.footTop + 2 && m.paletteRight <= (viewport.width || viewport.w) + 1;
  ok(`layout ${label}`, fits, JSON.stringify(m));
  await page.close();
}

// North Glow adds the Variation slider, so its footer is denser: verify the
// control and palette never collide and the slider stays usable on phones.
for (const [label, viewport] of [
  ['desktop 1440x900', { width: 1440, height: 900 }],
  ['laptop 1280x720', { width: 1280, height: 720 }],
  ['tablet 820x1180', { width: 820, height: 1180 }],
  ['phone 390x844', { width: 390, height: 844, isMobile: true, hasTouch: true }],
  ['small phone 360x640', { width: 360, height: 640, isMobile: true, hasTouch: true }],
  ['small landscape 667x375', { width: 667, height: 375, isMobile: true, hasTouch: true }],
  ['landscape phone 844x390', { width: 844, height: 390, isMobile: true, hasTouch: true }],
]) {
  const { page } = await open(`${BASE}/gradients/north-glow/`, viewport);
  await sleep(350);
  const m = await page.evaluate(() => {
    const de = document.documentElement;
    const r = (sel) => document.querySelector(sel).getBoundingClientRect();
    const title = r('.lamp-title');
    const foot = r('.lamp-foot');
    const variation = r('.variation');
    const palette = r('.palette');
    const nav = r('.lamp-nav');
    const range = r('.variation-range');
    const overlap = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
    return {
      hOverflow: de.scrollWidth - window.innerWidth,
      titleBottom: Math.round(title.bottom),
      footTop: Math.round(foot.top),
      footBottom: Math.round(foot.bottom),
      vh: window.innerHeight,
      varLeft: Math.round(variation.left),
      varRight: Math.round(variation.right),
      paletteRight: Math.round(palette.right),
      navRight: Math.round(nav.right),
      rangeW: Math.round(range.width),
      rangeH: Math.round(range.height),
      overlaps: overlap(variation, palette) || overlap(variation, nav) || overlap(palette, nav),
      vw: window.innerWidth,
    };
  });
  const fits = m.hOverflow <= 0 && m.footBottom <= m.vh + 1 && m.titleBottom <= m.footTop + 2 && !m.overlaps && m.varLeft >= 0 && m.varRight <= m.vw && m.navRight <= m.vw && m.paletteRight <= m.vw + 1 && m.rangeW >= 44;
  ok(`north-glow layout ${label}`, fits, JSON.stringify(m));
  await page.close();
}

console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('FAIL')).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
