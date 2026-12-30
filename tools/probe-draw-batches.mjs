#!/usr/bin/env node
// DO THE BATCHES DRAW THE SAME WATCH? — §355. Acceptance: exits non-zero on any failure.
//
// The live loop draws the parts of one material in one call (src/draw-batches.js); __clock.render() draws every part by
// itself. After each kind of change that could part the two, the same instant is drawn both ways and compared.
//
// They cannot match to the bit: a part's place is multiplied in on the graphics card in single precision instead of in
// the processor in double, so a silhouette can cross a pixel's sample point and two faces in one plane can swap. LIMIT
// says how many pixels may differ. It lies between two measured populations: a right batch (0.006% at landing) and one
// that loses the parts' own turns in the steel's brushed grain (0.9%), which is the bug the first prototype shipped
// and is this probe's control.
//
//   calls    the live draw takes under a third of the calls, and stands in for most of the parts
//   picture  every case within LIMIT
//   scene    nothing is left behind: no batch in the scene, every part's layer its own
//   control  the brushed grain read off the batch's place instead of the part's must break LIMIT, and so must the dial
//            plate put back in its batch: its printing lies in the plate's own plane, and brass showed through it
//
// The page opens with x-ray OFF, and that is part of the measurement: a part that is glass while the copies are made is
// never copied, so a page opened with x-ray on (the default) draws the dial plate by itself and cannot see that fault.
// Nor can a view straight at the dial, where the two roundings agree; hence the dial at an angle.
//
// `--json FILE` writes the numbers.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import(join(ROOT, 'tools/node_modules/playwright/index.mjs'));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const LIMIT = 0.001;   // share of pixels further than LEVELS from the reference
const LEVELS = 2;      // of 255: under it is the rounding of one shading, not another surface
const BROKEN = {
  grain: ['/src/materials.js', 'mat4 partMatrix = modelMatrix * batchingMatrix;', 'mat4 partMatrix = modelMatrix;'],
  dial: ['/src/draw-batches.js', 'if (o.userData.drawAlone) return;', ''],
};
const DIAL_CASES = ['the dial at an angle', 'the dial at an angle, x-ray switched on and off'];
const serve = async (blind) => {
  const srv = createServer(async (q, r) => {
    try {
      const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
      let d = await readFile(join(ROOT, p === '/' ? 'index.html' : p));
      if (blind && p === BROKEN[blind][0]) {
        const [file, a, b] = BROKEN[blind];
        d = d.toString();
        if (d.split(a).length !== 2) throw new Error(`control: "${a}" is not in ${file} once`);
        d = d.replace(a, b);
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
async function drive({ half, only, LEVELS }) {
  const C = window.__clock, G = C.drawGate, B = C.drawBatches, out = { cases: [] };
  window.requestAnimationFrame = () => 0;                      // the live loop stops at its next call
  await new Promise((r) => setTimeout(r, 300));
  C.setQualityMode('High');
  C.springBlend.state.on = false;                              // render() wears the solved shapes; the mix has its own probe
  document.getElementById('btn-pause').click();
  let calls = 0;
  const P = WebGL2RenderingContext.prototype;
  for (const n of ['drawElements', 'drawArrays']) { const f = P[n]; P[n] = function (...a) { calls++; return f.apply(this, a); }; }
  const gl = document.querySelector('#app canvas') ?? document.querySelector('canvas');
  const ext = gl.getContext('webgl2').getExtension('WEBGL_multi_draw');
  if (ext) { const f = ext.multiDrawElementsWEBGL; ext.multiDrawElementsWEBGL = function (...a) { calls++; return f.apply(ext, a); }; }
  out.multiDraw = !!ext;
  let worst = 0, total = 0, n = 0;
  while (!B.state.ready && n < 1000) { const t = performance.now(); B.work(); const d = performance.now() - t; worst = Math.max(worst, d); total += d; n++; }
  out.copy = { worst, total, frames: n }; out.state = { ...B.state };
  out.bytes = B.bytes();
  const masks = () => { let k = 0, batches = 0; C.scene.traverse((o) => { k = (k * 31 + o.layers.mask) >>> 0; if (o.isBatchedMesh) batches++; }); return { k, batches, n: C.scene.children.length }; };
  const grab = () => { const c = document.createElement('canvas'); c.width = gl.width; c.height = gl.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(gl, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
  const both = () => {
    const before = masks();
    G.invalidate(); calls = 0; G.draw(); const live = calls, a = grab();
    const after = masks();
    calls = 0; C.render(); const full = calls, f = grab();
    let bad = 0; for (let i = 0; i < f.length; i += 4) if (Math.max(Math.abs(a[i] - f[i]), Math.abs(a[i + 1] - f[i + 1]), Math.abs(a[i + 2] - f[i + 2])) > LEVELS) bad++;
    return { live, full, share: bad / (f.length / 4), clean: JSON.stringify(before) === JSON.stringify(after) && after.batches === 0 };
  };
  const unit = (n) => C.labelEntries.find((e) => e.name === n).obj;
  const near = (n, dx, dy, dz) => { const p = unit(n).getWorldPosition(C.camera.position.clone()); C.controls.target.copy(p); C.camera.position.set(p.x + dx, p.y + dy, p.z + dz); C.controls.update(); };
  const home = [C.camera.position.clone(), C.controls.target.clone()], back = () => { C.camera.position.copy(home[0]); C.controls.target.copy(home[1]); C.controls.update(); };
  let mesh = null; unit('Balance').traverse((o) => { if (!mesh && o.isMesh && o.material.color) mesh = o; });
  const own = mesh.material, colour = own.color.clone(), xray = document.getElementById('btn-xray'), tau = C.tau;
  const glassed = () => xray.dataset.state === 'on', setXray = (on) => { if (on !== glassed()) xray.click(); };
  out.openedGlassed = glassed();
  // Every case starts from the opening view, so none rests on the one before it. Exploding and closing EASE, so the frames
  // that carry them are run with the draw held off.
  const ease = () => { const d = G.draw; G.draw = () => false; for (let i = 0; i < 60; i++) C.advanceFrame(0.05); G.draw = d; };
  let at = 0;
  const look = (name, fn) => {
    at++; if (only ? !only.includes(name) : at % 2 !== half) return;
    back(); C.setExplode(0); setXray(false); unit('Balance').visible = true; mesh.material = own; own.color.copy(colour); C.setPose({ tau });
    ease();   // closed before a case aims the camera at a part
    fn(); ease(); out.cases.push({ name, ...both() });
  };
  const close = () => near('Balance', 6, -14, 45);
  look('the opening view', () => {});
  look('the balance close to', close);
  look('the dial side', () => near('Balance', 0, 0, -120));
  const atAngle = () => { const p = unit('Dial').getWorldPosition(C.camera.position.clone()); C.controls.target.copy(p); C.camera.position.set(p.x + 40, p.y + 30, p.z - 90); C.controls.update(); };
  look('the dial at an angle', atAngle);
  look('2.05 s on, every train turned', () => C.setPose({ tau: tau + 2.05 }));
  look('exploded', () => C.setExplode(0.6));
  look('x-ray', () => setXray(true));
  look('the dial at an angle, x-ray switched on and off', () => { setXray(true); G.draw(); setXray(false); atAngle(); });
  look('a unit hidden', () => { close(); unit('Balance').visible = false; });
  look('a part flashing on a material of its own', () => { close(); mesh.material = own.clone(); mesh.material.emissive.setRGB(0.6, 0.5, 0.2); });
  look('a shared material recoloured', () => { close(); own.color.setRGB(0.9, 0.3, 0.2); });
  // A running frame: something moved, so one lamp's map is redrawn with the view.
  back(); C.setPose({ tau }); G.draw(); G.draw(); C.setPose({ tau: tau + 1 / 60 }); calls = 0; G.draw(); out.running = calls;
  // last on its page: the edit is not undone
  look('a part\'s geometry edited in place', () => { close(); const p = mesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 1.5); p.needsUpdate = true; });
  out.warns = (C.buildWarns ?? []).length;
  return out;
}

const boot = async (blind, job) => {
  const srv = await serve(blind), t0 = Date.now();
  // A browser each: the pages of one share a single GPU process, which under software GL is a single thread.
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } }), errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  try {
    await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?trial=1&hud=0&sync=0&scale=1&schematic=0&xray=0`);
    await page.waitForFunction(() => window.__clock?.drawGate?.stats.drawn > 0 || window.__bootError, null, { timeout: 240000 });
    return { ...(await page.evaluate(drive, job)), errs, seconds: (Date.now() - t0) / 1000 };
  } finally { await browser.close(); srv.close(); }
};
// Four browsers at once: a full draw takes seconds on a host with no GPU.
const jobs = [boot(false, { half: 0, LEVELS }), boot(false, { half: 1, LEVELS }), boot('grain', { only: ['the opening view', 'the balance close to'], LEVELS }), boot('dial', { only: DIAL_CASES, LEVELS })];
const [a, b, broken, brass] = await Promise.all(jobs);
const cases = [...a.cases, ...b.cases], errs = [...a.errs, ...b.errs], pct = (x) => `${(x * 100).toFixed(4)}%`;
const j = process.argv.indexOf('--json'); if (j > 0) await writeFile(process.argv[j + 1], JSON.stringify({ a, b, broken, brass }, null, 1));
console.log(`      pages took ${[a, b, broken, brass].map((x) => x.seconds.toFixed(0)).join(' / ')} s; copying took ${a.copy.total.toFixed(0)} ms over ${a.copy.frames} frames, ${a.copy.worst.toFixed(1)} ms at worst, ${(a.bytes / 1048576).toFixed(0)} MB; a running frame is ${a.running} calls`);
ok(errs.length === 0 && a.warns + b.warns === 0, `boot: ${errs.length} page errors, ${a.warns + b.warns} warnings${errs.length ? `: ${errs[0]}` : ''}`);
ok(cases.length === 12, `${cases.length} of 12 cases ran`);
ok([a, b, broken, brass].every((x) => x.openedGlassed === false), 'every page opened with x-ray off, so the dial plate was there to copy');
const solid = cases.filter((c) => c.full > 0);
ok(a.multiDraw && a.state.ready && solid.length === cases.length && solid.every((c) => c.live < c.full / 3), `calls: ${cases[0].live} against ${cases[0].full}; ${a.state.parts} parts in ${a.state.batches} batches`);
for (const c of cases) ok(c.share <= LIMIT && c.clean, `picture: ${c.name}: ${pct(c.share)} of pixels differ (limit ${pct(LIMIT)}), ${c.live} calls against ${c.full}${c.clean ? '' : ', THE SCENE WAS LEFT CHANGED'}`);
ok(broken.cases.length === 2 && broken.cases.every((c) => c.share > LIMIT), `control: the grain read off the batch is caught (${broken.cases.map((c) => `${c.name} ${pct(c.share)}`).join(', ')})`);
ok(brass.cases.length === 2 && brass.cases.every((c) => c.share > LIMIT), `control: the dial plate in its batch is caught (${brass.cases.map((c) => `${c.name} ${pct(c.share)}`).join(', ')})`);
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall passed');
process.exit(fails.length ? 1 : 0);
