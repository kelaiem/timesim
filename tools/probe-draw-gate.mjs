#!/usr/bin/env node
// IS A SKIPPED DRAW REALLY THE SAME PICTURE? — §354. Acceptance: exits non-zero on any failure.
//
// The live loop (src/draw-gate.js) skips a draw when nothing the renderer reads has changed, and redraws a shadow map
// only when a caster has moved. Both can go wrong in one way: a change the gate does not see leaves a stale picture on
// the glass, with nothing thrown. So the page is driven by hand through every kind of change the scene has, and after
// each one, once the frames have settled, the last picture the GATE drew is compared pixel for pixel with a full
// ungated draw of the same instant.
//
//   idle     a paused movement draws nothing, and moves no DOM the gate would miss
//   orbit    a camera move draws every frame and redraws no shadow map
//   run      a running movement redraws one shadow map a frame, and settles to the exact picture when it stops
//   changes  each kind of change is drawn, exactly; a no-op is not drawn
//   shadows  all of it in the SOLID view: a host with no GPU opens in the line view, which has none, so the probe asks
//            for solids by name and fails if no shadow map exists
//   control  the same page with a gate blind to materials and to its casters' places must be caught by the same comparison
//
// It holds the page's own rAF still and calls __clock.advanceFrame itself, so a slow host reads the same as a fast one.
// `--json FILE` writes the numbers.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import(join(ROOT, 'tools/node_modules/playwright/index.mjs'));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
// The blind gate: it never reads a material's values, nor a CASTER's place. It still draws when a part moves, so what the
// comparison has to catch there is the stale shadow alone.
const BLIND = [['value(pic, m[k]);', ';'],
  ['cast.put(o.id); cast.put(o.layers.mask); cast.many(o.matrixWorld.elements);', 'cast.put(o.id);']];
const serve = async (blind) => {
  const srv = createServer(async (q, r) => {
    try {
      const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
      let d = await readFile(join(ROOT, p === '/' ? 'index.html' : p));
      if (blind && p === '/src/draw-gate.js') {
        d = d.toString();
        for (const [a, b] of BLIND) { if (d.split(a).length !== 2) throw new Error(`control: "${a}" is not in draw-gate.js once`); d = d.replace(a, b); }
      }
      r.writeHead(200, { 'content-type': MIME[extname(p)] ?? 'application/octet-stream' }).end(d);
    } catch (e) { if (blind && /control:/.test(e.message)) { console.error(e.message); process.exit(1); } r.writeHead(404).end(); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return srv;
};

const fails = [];
const ok = (pass, line) => { console.log(`${pass ? 'PASS' : 'FAIL'}  ${line}`); if (!pass) fails.push(line); };

// Runs in the page.
async function drive({ still, run, only, half }) {
  const C = window.__clock, G = C.drawGate, st = G.stats;
  window.requestAnimationFrame = () => 0;                      // the live loop stops at its next call
  await new Promise((r) => setTimeout(r, 300));
  // Auto quality walks down to Low on a slow host, sooner or later by how slow it is. Low casts no shadows, so nothing is
  // owed there and a paused movement's next frame is rightly skipped, which left no picture to copy (it killed a CI run).
  // Pinning the tier also makes the next frame a full draw, with the batches off.
  C.setQualityMode('High');
  C.springBlend.state.on = false;                              // render() wears the solved shapes; the mix has its own probe
  C.drawBatches.state.on = false;                              // the gate alone: batching has its own tolerance and its own probe
  const gl = document.querySelector('#app canvas') ?? document.querySelector('canvas');
  const grab = () => { const c = document.createElement('canvas'); c.width = gl.width; c.height = gl.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(gl, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
  let glass = null;
  // One live frame; the picture is copied in the same task it was drawn in, before the browser may clear it.
  const go = (dt = 0) => { const n = st.drawn; C.advanceFrame(dt); if (st.drawn > n) { glass = grab(); return 1; } return 0; };
  const settle = () => { let n = 0, quiet = 0; while (n < 12 && quiet < 2) { quiet = go() ? 0 : quiet + 1; n++; } return quiet === 2; };
  const differ = () => { C.render(); const t = grab(); let n = 0, max = 0; if (t.length !== glass.length) return { n: -1, max: 255 };
    for (let i = 0; i < t.length; i++) { const d = Math.abs(t[i] - glass[i]); if (d) { n++; if (d > max) max = d; } } return { n, max }; };
  const out = { cases: [] };

  document.getElementById('btn-pause').click();
  { const t = C.tau; go(1 / 60); out.paused = C.tau === t; }
  out.settled = settle();
  out.first = differ(); settle();
  { let n = 0; C.scene.traverse((o) => { if (o.isLight && o.castShadow && o.shadow.map) n++; }); out.shadowMapsLive = n; }
  if (!still) { /* the still cases belong to one page */ } else {
  { const d = st.drawn, s = st.shadowMaps; for (let i = 0; i < 60; i++) go(); out.idle = { drawn: st.drawn - d, maps: st.shadowMaps - s }; }
  { const ms = []; for (let i = 0; i < 30; i++) { const t = performance.now(); G.draw(); ms.push(performance.now() - t); } ms.sort((a, b) => a - b); out.skipMs = ms[15]; }
  { const d = st.drawn, s = st.shadowMaps; for (let i = 0; i < 4; i++) { C.camera.position.x += 1.5; go(); } out.orbit = { frames: 4, drawn: st.drawn - d, maps: st.shadowMaps - s }; settle(); out.orbit.diff = differ(); settle(); }
  }

  // Every kind of change, by the property the renderer reads it from.
  const mv = C.labelEntries.find((e) => e.name === 'Balance').obj;
  let mesh = null; mv.traverse((o) => { if (!mesh && o.isMesh && o.visible && o.material.color) mesh = o; });
  // A case is `only`'s by name, or this page's half by position; the two that undo the one before run with it.
  let at = 0;
  const change = (name, fn, drawn = true, withLast = false) => {
    if (!withLast) at++;
    if (only ? !only.includes(name) : at % 2 !== half) return;
    const d = st.drawn; fn(); const quiet = settle();
    const c = { name, drew: st.drawn - d, wanted: drawn, quiet, ...differ() }; out.cases.push(c); settle();
  };
  const pose = C.tau;
  change('nothing', () => {}, false);
  change('the movement posed 0.1 s on', () => C.setPose({ tau: pose + 0.1 }));
  change('a material recoloured', () => { mesh.material.color.setRGB(1, 0, 0); });
  change('a material made to glow', () => { mesh.material.emissive.setRGB(0, 0.6, 0); mesh.material.emissiveIntensity = 1; });
  change('a part hidden', () => { mesh.visible = false; });
  change('the part shown again', () => { mesh.visible = true; }, true, true);
  change('its geometry edited in place', () => { const p = mesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 1.5); p.needsUpdate = true; });
  change('its material replaced', () => { mesh.material = mesh.material.clone(); mesh.material.color.setRGB(0, 0, 1); });
  change('the background recoloured', () => C.scene.background.setRGB(0.2, 0.1, 0.3));
  change('a lamp dimmed', () => { let l; C.scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) l = o; }); l.intensity *= 0.4; });
  change('a lamp moved', () => { let l; C.scene.traverse((o) => { if (o.isSpotLight) l = o; }); l.position.x += 40; });
  change('exploded', () => C.setExplode(0.5));
  change('closed again', () => C.setExplode(0), true, true);
  change('quality Low', () => C.setQualityMode('Low'));
  change('quality High', () => C.setQualityMode('High'), true, true);
  for (const id of ['btn-xray', 'btn-schematic']) if (document.getElementById(id)) change(id, () => document.getElementById(id).click());

  // Running, in shares of a 60 Hz frame, then stopped.
  if (run) {
    document.getElementById('btn-pause').click(); go(1 / 60);
    const d = st.drawn, m = st.shadowMaps;
    for (let i = 0; i < 4; i++) go(1 / 60);
    out.steady = { frames: 4, drawn: st.drawn - d, maps: st.shadowMaps - m };
    const lag = differ(); out.steady.late = lag.n; out.steady.of = glass.length * 0.75; out.steady.max = lag.max;
    go(1 / 60); go(1 / 60);          // past the full redraw above, so a map is owed again when it stops
    document.getElementById('btn-pause').click(); out.stopQuiet = settle(); out.stop = differ();
  }
  out.warns = [...(C.buildWarns ?? [])].length;
  return out;
}

const boot = async (blind, job) => {
  const srv = await serve(blind), t0 = Date.now();
  // A browser each: the pages of one share a single GPU process, which under software GL is a single thread.
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 320, height: 240 } }), errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  try {
    await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?trial=1&hud=0&sync=0&scale=1&schematic=0`);
    await page.waitForFunction(() => window.__clock?.drawGate?.stats.drawn > 0 || window.__bootError, null, { timeout: 240000 });
    return { ...(await page.evaluate(drive, job)), errs, seconds: (Date.now() - t0) / 1000 };
  } finally { await browser.close(); srv.close(); }
};
// Three browsers at once: a solid draw takes seconds on a host with no GPU.
let real, blind;
{
  const [a, b, c] = await Promise.all([boot(false, { still: true, half: 0 }), boot(false, { run: true, half: 1 }), boot(true, { only: ['exploded', 'a material recoloured'] })]);
  real = { ...a, run: b.run, steady: b.steady, stopQuiet: b.stopQuiet, stop: b.stop, cases: [...a.cases, ...b.cases], errs: [...a.errs, ...b.errs], warns: a.warns + b.warns, paused: a.paused && b.paused };
  blind = c;
  console.log(`      pages took ${[a, b, c].map((x) => x.seconds.toFixed(0)).join(' / ')} s`);
}
const j = process.argv.indexOf('--json'); if (j > 0) await writeFile(process.argv[j + 1], JSON.stringify({ real, blind }, null, 1));

ok(real.errs.length === 0 && real.warns === 0, `boot: ${real.errs.length} page errors, ${real.warns} warnings`);
ok(real.paused, 'the movement was paused for the still cases');
ok(real.shadowMapsLive === 2, `shadows: ${real.shadowMapsLive} of the two lamps' maps exist`);
ok(real.settled && real.idle.drawn === 0 && real.idle.maps === 0, `idle: ${real.idle.drawn} draws in 60 frames (deciding costs ${real.skipMs.toFixed(2)} ms)`);
ok(real.first.n === 0, `idle: the picture standing is the full draw's (${real.first.n} channel values differ)`);
ok(real.orbit.drawn === real.orbit.frames && real.orbit.maps === 0 && real.orbit.diff.n === 0, `orbit: ${real.orbit.drawn} draws and ${real.orbit.maps} shadow maps in ${real.orbit.frames} frames; ${real.orbit.diff.n} values differ`);
for (const c of real.cases) ok(c.n === 0 && c.quiet && (c.drew > 0) === c.wanted, `change: ${c.name}: ${c.drew} draw(s), ${c.n} values differ${c.n ? ` (by up to ${c.max})` : ''}${c.quiet ? '' : ', NEVER SETTLED'}`);
ok(real.steady.drawn === real.steady.frames && real.steady.maps === real.steady.frames, `run: ${real.steady.maps} shadow maps in ${real.steady.drawn} drawn frames (all of them every frame would be ${2 * real.steady.frames})`);
console.log(`      with one shadow a frame late, ${real.steady.late} of ${real.steady.of} channel values differ from a full draw's, by up to ${real.steady.max} of 255`);
ok(real.stopQuiet && real.stop.n === 0, `run: stopped, the picture that stands is exact (${real.stop.n} values differ)`);
const caught = blind.cases.filter((c) => c.n !== 0).map((c) => c.name);
ok(blind.cases.find((c) => c.name === 'exploded')?.drew > 0 && caught.includes('exploded') && caught.includes('a material recoloured'), `control: a blind gate is caught on ${caught.length} changes, the stale shadow and the stale colour among them (${caught.join('; ')})`);
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall passed');
process.exit(fails.length ? 1 : 0);
