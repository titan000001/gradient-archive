// Motion + colour-stability report for the ten lamps. Start the local server
// first, then:
//   npm run motion
//   npm run motion -- --sheet     (also writes a 4-frame contact sheet per lamp)
//
// Every lamp is sampled at fixed shader times with the HUD and grain-producing
// overlays hidden. The report covers short-term flow (how much the light moves
// in 5 seconds), mid-term flow, late drift and long-run brightness/clipping.
// Set BASE_URL to test another host.
import puppeteer from 'puppeteer-core';
import { LAMPS } from '../js/data.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173';
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SHEET = process.argv.includes('--sheet');
const OUT = path.join(os.tmpdir(), 'opencode', 'gradient-shots', 'motion');
const W = 480;
const H = 300;
const SAMPLE_TIMES = [2, 7, 13, 24, 60, 600, 605];
const SHEET_TIMES = [2, 7, 13, 22];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-webgl', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });

const rows = [];
const failures = [];
for (const lamp of LAMPS) {
  const errors = [];
  const onConsole = (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    const text = m.text();
    if (text.includes('GL Driver Message') || text.includes('GPU stall')) return;
    errors.push(text);
  };
  const onPageError = (e) => errors.push(e.message);
  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  await page.goto(`${BASE}/gradients/${lamp.slug}/`, { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.__lamp !== undefined');
  await page.addStyleTag({ content: '.hud,.toast,.lamp-vignette{display:none!important}' });
  await page.evaluate(() => window.__lamp.renderer.stop());

  const sampled = await page.evaluate((times) => {
    const r = window.__lamp.renderer;
    const gl = r.gl;
    const w = r.canvas.width;
    const h = r.canvas.height;
    const n = w * h;
    const buf = new Uint8Array(n * 4);
    const out = [];
    for (const t of times) {
      r.elapsed = t;
      r.draw();
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      const rgb = [0, 0, 0];
      const lum = new Float32Array(n);
      let sumL = 0;
      let sumL2 = 0;
      let clip = 0;
      for (let i = 0; i < n; i++) {
        const rr = buf[i * 4];
        const gg = buf[i * 4 + 1];
        const bb = buf[i * 4 + 2];
        rgb[0] += rr;
        rgb[1] += gg;
        rgb[2] += bb;
        const l = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb;
        lum[i] = l;
        sumL += l;
        sumL2 += l * l;
        if (l > 250) clip++;
      }
      const meanL = sumL / n;
      const sd = Math.sqrt(Math.max(0, sumL2 / n - meanL * meanL));
      out.push({
        t,
        rgb: rgb.map((v) => Math.round(v / n)),
        meanL: +meanL.toFixed(1),
        sd: +sd.toFixed(1),
        clip: +((clip / n) * 100).toFixed(2),
        bytes: Array.from(buf),
      });
    }
    return { w, h, samples: out };
  }, SAMPLE_TIMES);

  const { w, h, samples } = sampled;
  const n = w * h;
  const diff = (a, b) => {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const k = i * 4;
      s += Math.abs(a.bytes[k] - b.bytes[k]) + Math.abs(a.bytes[k + 1] - b.bytes[k + 1]) + Math.abs(a.bytes[k + 2] - b.bytes[k + 2]);
    }
    return +(s / (3 * n)).toFixed(2);
  };
  const d5 = diff(samples[0], samples[1]);
  const d6 = diff(samples[1], samples[2]);
  const d11 = diff(samples[2], samples[3]);
  const d36 = diff(samples[3], samples[4]);
  const late5 = diff(samples[5], samples[6]);
  const means = samples.map((s) => s.meanL);
  const earlyMean = (means[3] + means[4]) / 2;
  const lateMean = means[5];
  const drift = +(((lateMean - earlyMean) / earlyMean) * 100).toFixed(1);
  const sdRange = +(Math.max(...samples.map((s) => s.sd)) - Math.min(...samples.map((s) => s.sd))).toFixed(1);
  const maxClip = Math.max(...samples.map((s) => s.clip));

  rows.push({ lamp, w, h, d5, d6, d11, d36, late5, drift, earlyMean, lateMean, sdRange, maxClip, errors });

  // Plain-language guards: the lamp must actually move, keep moving late,
  // stay near its early brightness, and never blow out or freeze.
  if (d5 < 5) failures.push(`${lamp.name}: short-term motion too low (${d5})`);
  if (late5 < 5) failures.push(`${lamp.name}: late motion too low (${late5})`);
  if (Math.abs(drift) > 22) failures.push(`${lamp.name}: brightness drifts ${drift}% by 600s`);
  if (maxClip > 20) failures.push(`${lamp.name}: clipping reaches ${maxClip}%`);
  if (sdRange > 20) failures.push(`${lamp.name}: contrast swings ${sdRange} levels`);
  if (errors.length) failures.push(`${lamp.name}: console errors — ${errors.join(' | ')}`);

  if (SHEET) {
    fs.mkdirSync(OUT, { recursive: true });
    for (const t of SHEET_TIMES) {
      await page.evaluate((t) => {
        const r = window.__lamp.renderer;
        r.elapsed = t;
        r.draw();
      }, t);
      await new Promise((r) => setTimeout(r, 100));
      await page.screenshot({ path: path.join(OUT, `${lamp.slug}-${t}.png`) });
    }
  }

  page.off('console', onConsole);
  page.off('pageerror', onPageError);
}

console.log('lamp          motion(5s)  6s    11s   36s   late(5s)   meanL 600s  drift   maxClip  contrast');
for (const r of rows) {
  console.log(
    r.lamp.slug.padEnd(13),
    String(r.d5).padStart(8),
    String(r.d6).padStart(7),
    String(r.d11).padStart(7),
    String(r.d36).padStart(7),
    String(r.late5).padStart(9),
    String(r.lateMean).padStart(10),
    `${String(r.drift).padStart(6)}%`,
    `${String(r.maxClip).padStart(7)}%`,
    String(r.sdRange).padStart(9),
  );
}

if (SHEET) {
  const html = `<!doctype html><meta charset="utf-8"><style>
  body{margin:0;background:#0b0c10;color:#d7d9df;font:13px/1.3 'Segoe UI',sans-serif;padding:18px}
  h1{font-size:16px;font-weight:600;margin:0 0 4px}
  p{margin:0 0 12px;color:#888d99;font-size:12px}
  .row{display:grid;grid-template-columns:110px repeat(4,360px);gap:8px;align-items:center;margin-bottom:10px}
  .row span{font-weight:600;font-size:13px}
  .row small{display:block;color:#888d99;font-weight:400;margin-top:2px}
  img{width:360px;height:225px;display:block;border-radius:6px}
  </style><h1>Gradient Archive — motion contact sheet</h1>
  <p>HUD hidden. Frames at ${SHEET_TIMES.join(', ')} seconds of shader time.</p>
  ${LAMPS.map((l) => `<div class="row"><span>${l.name}<small>${l.slug}</small></span>${SHEET_TIMES.map((t) => {
    const b64 = fs.readFileSync(path.join(OUT, `${l.slug}-${t}.png`)).toString('base64');
    return `<img src="data:image/png;base64,${b64}">`;
  }).join('')}</div>`).join('')}`;
  const sheet = await browser.newPage();
  await sheet.setViewport({ width: 1100, height: 800, deviceScaleFactor: 1 });
  await sheet.setContent(html, { waitUntil: 'load' });
  await sheet.screenshot({ path: path.join(OUT, '_sheet.png'), fullPage: true });
  await sheet.close();
  console.log(`\ncontact sheet → ${path.join(OUT, '_sheet.png')}`);
}

await browser.close();
if (failures.length) {
  console.log(`\n${failures.length} motion check(s) need attention:`);
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}
console.log('\nAll motion + stability guards passed.');
