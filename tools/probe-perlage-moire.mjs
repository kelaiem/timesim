#!/usr/bin/env node
// §360 — does the base plate's perlage look like itself at an ordinary zoom, and hold still as the camera moves?
//
//   node tools/probe-perlage-moire.mjs [--png DIR]
//
// Acceptance (exits non-zero on any failure). Chromium with software GL, about a minute. The plate is drawn alone from four
// places, and the truth is the same view drawn at SUPER times the size and averaged down, where every ring has pixels.
//   still    camera moved a hair: the picture may change no more than CALM times what the truth does (at worst)
//   true     nearer the truth than the control in every view, and by half over all of them
//   pattern  the pearls are still there: the picture's own detail, pearl-sized, follows the truth's (two views; see FOLLOW)
//   CONTROL  the rings drawn at full strength whatever the pixel (as before §360) must fail `still` in every view.
// `--png` writes each picture. Not measured: a real graphics card, or what the averaging costs one.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import(join(ROOT, 'tools/node_modules/playwright/index.mjs'));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const PNG = process.argv.includes('--png') ? process.argv[process.argv.indexOf('--png') + 1] : null;
const W = 450, H = 300, SUPER = 6;
const CALM = 1.7;     // the fade is still half drawn where a ring is three pixels wide; the control reads 4 to 6
const FOLLOW = 0.75;  // correlation with the truth's pearl-sized detail. Measured at landing: 0.82 and 0.84 here, 0.67 and 0.55
                      // for the best fade that forgets the rings' light. Held in those two views only: from afar and edge-on
                      // the two read within 0.06 of each other, so there it is a number and not a verdict.
const JUDGED = ['mid', 'near'];
const FADE = 'float prlSeen = clamp(1.0 - pstep / PI, 0.0, 1.0);';
const VIEWS = { far: [20, 30, 170], mid: [10, 20, 95], near: [5, 8, 45], oblique: [0, -110, 85] };

const serve = async (blind) => {
  const srv = createServer(async (q, r) => {
    try {
      const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
      let d = await readFile(join(ROOT, p === '/' ? 'index.html' : p));
      if (blind && p === '/src/materials.js') {
        d = d.toString();
        if (d.split(FADE).length !== 2) { console.error('control: the fade is not in materials.js once'); process.exit(1); }
        d = d.replace(FADE, 'float prlSeen = 1.0;');
      }
      r.writeHead(200, { 'content-type': MIME[extname(p)] ?? 'application/octet-stream' }).end(d);
    } catch { r.writeHead(404).end(); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return srv;
};

// Each view at three camera places a hair apart, averaged down to W × H and grey.
async function shoot(browser, blind, scale, name) {
  const srv = await serve(blind), page = await browser.newPage({ viewport: { width: W, height: H } }), warns = [];
  page.on('pageerror', (e) => warns.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /shader|GLSL|program/i.test(m.text())) warns.push(m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?hud=0&sync=0&schematic=0`);
  await page.waitForFunction(() => window.__clock?.drawGate?.stats.drawn > 0, null, { timeout: 300000, polling: 200 });
  await page.evaluate(async () => {
    const C = window.__clock;
    window.requestAnimationFrame = () => 0; await new Promise((r) => setTimeout(r, 300));
    document.getElementById('btn-pause').click(); C.setQualityMode('High');
    C.scene.traverse((o) => { if ((o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.name !== 'backPlate') o.layers.mask = 0; });
  });
  if (scale > 1) { await page.setViewportSize({ width: W * scale, height: H * scale }); await page.waitForFunction((w) => document.querySelector('canvas').width === w, W * scale, { polling: 100 }); }
  const out = {};
  for (const [v, at] of Object.entries(VIEWS)) {
    out[v] = await page.evaluate(({ at, W, H }) => {
      const C = window.__clock, c = C.camera, gl = document.querySelector('canvas'), n = gl.width / W;
      return [0, 1, 2].map((k) => {
        c.position.set(at[0] + k * 0.05, at[1] + k * 0.03, at[2]); c.up.set(0, 1, 0); c.lookAt(k * 0.05, k * 0.03, 0); c.updateMatrixWorld(true);
        C.render();
        const a = document.createElement('canvas'); a.width = gl.width; a.height = gl.height;
        const x = a.getContext('2d', { willReadFrequently: true }); x.drawImage(gl, 0, 0);
        const d = x.getImageData(0, 0, gl.width, gl.height).data, o = new Float64Array(W * H);
        for (let y = 0; y < gl.height; y++) for (let q = 0; q < gl.width; q++) { const i = 4 * (y * gl.width + q); o[Math.floor(y / n) * W + Math.floor(q / n)] += (d[i] + d[i + 1] + d[i + 2]) / 3 / n / n; }
        return Array.from(o, (z) => Math.round(z * 100) / 100);
      });
    }, { at, W, H });
    if (PNG) {
      const b64 = await page.evaluate(({ o, W, H }) => {
        const c = document.createElement('canvas'); c.width = W; c.height = H; const im = new ImageData(W, H);
        o.forEach((z, i) => { im.data[4 * i] = im.data[4 * i + 1] = im.data[4 * i + 2] = z; im.data[4 * i + 3] = 255; });
        c.getContext('2d').putImageData(im, 0, 0); return c.toDataURL().split(',')[1];
      }, { o: out[v][0], W, H });
      await writeFile(join(PNG, `${name}-${v}.png`), Buffer.from(b64, 'base64'));
    }
  }
  await page.close(); srv.close();
  return { out, warns };
}

const rms = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0) / a.length);
const moves = (f) => (rms(f[1], f[0]) + rms(f[2], f[1])) / 2;
const blur = (a, r) => {   // a box mean, r pixels each way
  const S = new Float64Array((W + 1) * (H + 1)), o = new Float64Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) S[(y + 1) * (W + 1) + x + 1] = a[y * W + x] + S[y * (W + 1) + x + 1] + S[(y + 1) * (W + 1) + x] - S[y * (W + 1) + x];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    o[y * W + x] = (S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  }
  return o;
};
// Detail between 3 and 15 pixels across, over the plain plate (the window clear of the background, the posts and the holes).
const follow = (a, t) => {
  const band = (z) => { const p = blur(z, 1), q = blur(z, 7); return p.map((x, i) => x - q[i]); };
  const A = band(a), T = band(t), at = [];
  for (let i = 0; i < T.length; i++) if (t[i] > 90 && Math.abs(T[i]) < 12) at.push(i);
  const m = (z) => at.reduce((s, i) => s + z[i], 0) / at.length, ma = m(A), mt = m(T);
  let xy = 0, xx = 0, yy = 0; for (const i of at) { xy += (A[i] - ma) * (T[i] - mt); xx += (A[i] - ma) ** 2; yy += (T[i] - mt) ** 2; }
  return xy / Math.sqrt(xx * yy);
};

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0; const ok = (c, m) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
try {
  const [truth, now, old] = await Promise.all([shoot(browser, true, SUPER, 'truth'), shoot(browser, false, 1, 'now'), shoot(browser, true, 1, 'control')]);
  ok(!now.warns.length, `the shader compiles${now.warns.length ? `: ${now.warns[0]}` : ''}`);
  let en = 0, eo = 0;
  for (const v of Object.keys(VIEWS)) {
    const t = truth.out[v], n = now.out[v], o = old.out[v], m = moves(t), a = rms(n[0], t[0]), b = rms(o[0], t[0]), f = follow(n[0], t[0]);
    en += a * a; eo += b * b;
    ok(moves(n) <= CALM * m, `still: ${v}: moves ${moves(n).toFixed(2)} where the truth moves ${m.toFixed(2)}`);
    ok(moves(o) > CALM * m, `control: ${v}: the full rings move ${moves(o).toFixed(2)}`);
    ok(a < b, `true: ${v}: ${a.toFixed(2)} levels off, the control ${b.toFixed(2)}`);
    const line = `pattern: ${v}: follows the truth's pearls at ${f.toFixed(2)}`;
    if (JUDGED.includes(v)) ok(f >= FOLLOW, line); else console.log(`      ${line} (not judged)`);
  }
  ok(Math.sqrt(en) <= Math.sqrt(eo) * 0.5, `true: over all views ${(Math.sqrt(en / 4)).toFixed(2)} levels off, the control ${(Math.sqrt(eo / 4)).toFixed(2)}`);
} finally { await browser.close(); }
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
