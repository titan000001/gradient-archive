// Visual QA helper: screenshots every lamp (desktop, plus optional mobile) and
// reports console / WebGL errors. Usage:
//   node scripts/shoot.mjs [slug ...] [--mobile] [--home] [--t=1.2]
import puppeteer from 'puppeteer-core';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { LAMPS } from '../js/data.js';

const OUT = 'C:/Users/tawhi/AppData/Local/Temp/opencode/gradient-shots';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const args = process.argv.slice(2);
const mobile = args.includes('--mobile');
const homeOnly = args.includes('--home');
const only = args.filter((a) => !a.startsWith('--'));
const waitMsArg = args.find((a) => a.startsWith('--t='));
const waitMs = waitMsArg ? Number(waitMsArg.slice(4)) * 1000 : 1400;
const slugs = only.length ? only : LAMPS.map((l) => l.slug);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await mkdir(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--hide-scrollbars',
    '--force-color-profile=srgb',
  ],
});

const viewport = mobile ? { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { width: 1440, height: 900, deviceScaleFactor: 1 };

async function newPage() {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') errors.push(`[${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`));
  return { page, errors };
}

async function shootHome() {
  const { page, errors } = await newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle0', timeout: 60000 });
  await sleep(1800);
  const tag = mobile ? 'mobile' : 'desktop';
  await page.screenshot({ path: path.join(OUT, `home-${tag}.png`), fullPage: mobile });
  if (!mobile) {
    for (const idx of [2, 4, 7, 8]) {
      await page.hover(`#lampList a[data-index="${idx}"]`);
      await sleep(700);
      await page.screenshot({ path: path.join(OUT, `home-hover-${String(idx + 1).padStart(2, '0')}.png`) });
    }
  }
  console.log(`home: ${errors.length ? errors.join(' | ') : 'ok'}`);
  await page.close();
}

async function shootLamp(slug) {
  const { page, errors } = await newPage();
  const tag = mobile ? 'mobile' : 'desktop';
  await page.goto(`${BASE}/gradients/${slug}/`, { waitUntil: 'networkidle0', timeout: 60000 });
  await page.waitForFunction('window.__lamp !== undefined', { timeout: 20000 }).catch(() => {});
  await sleep(waitMs);
  const info = await page.evaluate(() => {
    const l = window.__lamp;
    if (!l) return { failed: true, reason: 'no __lamp' };
    const gl = l.renderer.gl;
    let renderer = 'none';
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
    }
    return {
      failed: l.renderer.failed,
      contextLost: l.renderer.contextLost,
      error: l.renderer.lastError ? String(l.renderer.lastError.message || l.renderer.lastError) : null,
      hasProg: Boolean(l.renderer.prog),
      canvas: [l.renderer.canvas.width, l.renderer.canvas.height],
      quality: l.renderer.quality,
      elapsed: l.renderer.elapsed,
      renderer,
    };
  });
  await page.screenshot({ path: path.join(OUT, `${slug}-${tag}-hud.png`) });
  await page.evaluate(() => document.getElementById('lamp').classList.add('ui-hidden'));
  await sleep(750);
  await page.screenshot({ path: path.join(OUT, `${slug}-${tag}-pure.png`) });
  const status = info.failed || info.error || !info.hasProg ? `FAIL ${JSON.stringify(info)}` : `ok q=${info.quality} ${info.canvas.join('x')} renderer=${info.renderer}`;
  console.log(`${slug} [${tag}]: ${status}${errors.length ? ` | ${errors.join(' | ')}` : ''}`);
  await page.close();
}

if (homeOnly || !only.length) await shootHome();
if (!homeOnly) {
  for (const slug of slugs) await shootLamp(slug);
}

await browser.close();
