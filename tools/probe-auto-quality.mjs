#!/usr/bin/env node
// §356 — does Auto quality aim for the screen's own rate, and give back what buys nothing?
//
//   node --import ./tools/native/loader.mjs tools/probe-auto-quality.mjs
//
// Acceptance (exits non-zero on any failure). One native boot, under a minute; no graphics card is measured anywhere here.
//   1. THE RATE: read from idle frames at seven rates with jitter, through a late frame and its short successor; a
//      movement held to half the rate does not hide it; a slower screen is believed within a second of idling.
//   2. THE LADDER, against modelled machines (a screen's refresh and what each tier costs, drawn on the refresh or
//      averaging out): the tier it ends on, that it ends, and that it never leaves 60 fps by dropping the shadows.
//      A sweep of graphics speeds at 60 and 120 Hz: none settles under 60 fps where a lighter tier would have reached it.
//      CONTROL: the rule this replaced (step down only under 30 fps) must leave the 120 Hz case at 60,
//      and machines of the sweep under it.
//   3. THE PAGE, through frame() itself: the listening before the first picture finds the rate, a movement at half of
//      it is stepped down and handed back, idle and fast-forward frames are not judged, a pinned tier never moves.
import { installHost } from './native/host.mjs';
import { createScreenRate, createAutoTier, SMOOTH_MS, MISS } from '../src/auto-quality.js';

let failed = 0;
const ok = (c, msg) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`); };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const near = (a, b, tol = 0.05) => Math.abs(a / b - 1) <= tol;

// --- 1. the rate
{
  const rows = [30, 60, 75, 90, 120, 144, 240].map((hz) => {
    const s = createScreenRate(), p = 1000 / hz;
    for (let i = 0; i < 6; i++) s.offer(p * (1 + (rnd() - 0.5) * 0.06), true);
    return [hz, 1000 / s.ms];
  });
  ok(rows.every(([a, b]) => near(b, a)), 'rate: ' + rows.map(([a, b]) => `${a}→${b.toFixed(0)}`).join(' '));
  const s = createScreenRate(), p = 1000 / 120;
  for (const m of [1, 3, 0.4, 1, 1, 2, 1, 1]) s.offer(p * m, true);
  const hitch = s.ms;
  for (let i = 0; i < 2000; i++) s.offer(2 * p, false);
  ok(near(hitch, p) && near(s.ms, p), `rate: a hitch reads ${(1000 / hitch).toFixed(0)}, and 2000 drawn frames at 60 leave it at ${(1000 / s.ms).toFixed(0)}`);
  let n = 0; while (!near(s.ms, 2 * p) && n < 500) { s.offer(2 * p, true); n++; }
  ok(n <= 60, `rate: moved to a 60 Hz screen, believed after ${n} idle frames`);
  const f = createScreenRate(); for (let i = 0; i < 9; i++) f.offer(1000 / 60, true); for (let i = 0; i < 6; i++) f.offer(p, false);
  ok(near(f.ms, p), 'rate: drawn frames can prove a screen faster than thought');
}

// --- 2. the ladder
const NAMES = ['High', 'Balanced', 'Low'];
// `cost(t, tier)` in ms. On the refresh a frame waits for the next one; otherwise lateness averages out.
function machine({ hz, cost, onRefresh = true, seconds = 60, known = true, rule = null }) {
  const p = 1000 / hz, screen = createScreenRate(), log = [];
  if (known) for (let i = 0; i < 6; i++) screen.offer(p, true);
  const frameOf = (t, tier) => { const c = cost(t, tier); return (onRefresh ? Math.max(1, Math.ceil(c / p - 1e-9)) * p : Math.max(p, c)) * (1 + (rnd() - 0.5) * 0.02); };
  let t = 0, last = 0;
  const auto = createAutoTier(3, screen, (i) => { log.push(NAMES[i]); last = t; });
  auto.reset();
  if (rule) { let at = 0, hold = 3000; while (t < seconds * 1000) { const dt = frameOf(t, at); t += dt; if (t > hold && dt > rule && at < 2) { at++; hold = t + 3000; } } return { tier: NAMES[at], log, fps: 1000 / frameOf(t, at) }; }
  while (t < seconds * 1000) { const dt = frameOf(t, auto.tier); t += dt; screen.offer(dt, false); auto.frame(dt, true); }
  return { tier: NAMES[auto.tier], log, fps: 1000 / frameOf(t, auto.tier), settled: last / 1000 };
}
const flat = (...ms) => (t, i) => ms[i];
const CASES = [
  ['time to spare at 60 Hz', { hz: 60, cost: flat(5, 4, 3) }, 'High', 0],
  ['time to spare at 120 Hz', { hz: 120, cost: flat(5, 4, 3) }, 'High', 0],
  ['120 Hz, High just misses', { hz: 120, cost: flat(10, 7, 4) }, 'Balanced', 1],
  ['120 Hz, only Low would reach it: the shadows stay', { hz: 120, cost: flat(15, 11, 6) }, 'High', 2],
  ['60 Hz, High misses', { hz: 60, cost: flat(22, 14, 8) }, 'Balanced', 1],
  ['60 Hz, only Low reaches it', { hz: 60, cost: flat(40, 25, 14) }, 'Low', 2],
  ['120 Hz, under 60 until Low', { hz: 120, cost: flat(30, 24, 12) }, 'Low', 2],
  ['the processor is the limit', { hz: 60, cost: flat(30, 30, 30) }, 'High', 3],
  ['the same, not on the refresh', { hz: 60, cost: flat(31, 30.5, 30), onRefresh: false }, 'High', 3],
  ['75 Hz held to 60', { hz: 75, cost: flat(16.7, 12, 8), onRefresh: false }, 'Balanced', 1],
  ['a 30 Hz power-saving screen', { hz: 30, cost: flat(20, 15, 9) }, 'High', 0],
  ['rate never heard: 60 is assumed', { hz: 60, cost: flat(22, 14, 8), known: false }, 'Balanced', 1],
  ['heavier after 20 s', { hz: 60, cost: (t, i) => (t < 20000 ? 8 : [22, 14, 8][i]) }, 'Balanced', 1],
  ['processor load that comes and goes every 9 s', { hz: 60, cost: (t) => ((t / 9000) % 2 < 1 ? 10 : 30), seconds: 240 }, null, 8],
];
for (const [name, m, want, moves] of CASES) {
  const r = machine(m);
  ok((want === null || r.tier === want) && r.log.length <= moves && (want === null || moves === 0 || r.settled < 45),
    `ladder: ${name}: ${r.tier} at ${r.fps.toFixed(0)} fps, ${r.log.length} change(s)${r.log.length ? ` (${r.log.join(' → ')}), the last at ${r.settled.toFixed(0)} s` : ''}`);
}
{
  const old = machine({ hz: 120, cost: flat(10, 7, 4), rule: 1000 / 30 });
  ok(old.tier === 'High' && old.fps < 65, `control: the old rule leaves the 120 Hz screen at ${old.fps.toFixed(0)} fps on ${old.tier}`);
  // Balanced draws about 0.6 of High's pixels at a pixel ratio of 2 and a quarter of its shadow texels; Low a quarter of
  // the pixels and no shadows. Between "all of it is pixels" and "half of it is not", which is a guess about the machine.
  const stuck = (rule) => {
    const bad = []; let n = 0;
    for (const hz of [60, 120]) for (const fixed of [0, 0.25, 0.5]) for (let c = 8; c <= 60; c += 1) {
      const cost = [1, 0.56, 0.25].map((k) => c * (fixed + (1 - fixed) * k)), r = machine({ hz, cost: flat(...cost), seconds: 30, rule }); n++;
      const reach = Math.min(...cost.map((x) => Math.ceil(x * hz / 1000 - 1e-9) * 1000 / hz));
      if (r.fps < 55 && reach <= SMOOTH_MS * 1.01) bad.push(`${hz} Hz ${c} ms: ${r.fps.toFixed(0)} fps on ${r.tier}`);
    }
    return { bad, n };
  };
  const now2 = stuck(null), was = stuck(1000 / 30);
  ok(now2.bad.length === 0, `sweep: ${now2.bad.length} of ${now2.n} machines settle under 60 fps where a lighter tier would reach it${now2.bad.length ? ` (${now2.bad[0]})` : ''}`);
  ok(was.bad.length > 0, `control: the old rule leaves ${was.bad.length} of them there (${was.bad[0]})`);
  ok(MISS < 1.25 && near(SMOOTH_MS, 1000 / 60), 'ladder: 60 on a 75 Hz screen counts as missing it');
}

// --- 3. the page
await installHost({ query: 'hud=0&sync=0' });
let next = null; globalThis.requestAnimationFrame = (f) => { next = f; return 1; };
const press = {};
{
  const get = document.getElementById;     // the host drops listeners; this probe presses one button
  document.getElementById = (id) => { const el = get(id); if (id === 'btn-ff') el.addEventListener = (type, f) => { if (type === 'click') press[id] = f; }; return el; };
}
await import('../src/main.js');
const C = globalThis.__clock;
ok(!(C.buildWarns || []).length, `boot: ${(C.buildWarns || []).length} warnings`);
let now = performance.now() + 1000; const tick = (ms) => { now += ms; next(now); };
{
  const P = 1000 / 120, drawn = C.drawGate.stats.drawn; let n = 0;
  while (C.quality.screenMs === 0 && n < 40) { tick(P); n++; }
  ok(near(1000 / C.quality.screenMs, 120) && C.drawGate.stats.drawn === drawn && n <= 7, `page: ${n} refreshes heard as ${(1000 / C.quality.screenMs).toFixed(0)} Hz, nothing drawn`);
  const run = (seconds, ms) => { const seen = [C.quality.tier]; for (let t = 0; t < seconds * 1000; t += ms) { tick(ms); if (C.quality.tier !== seen.at(-1)) seen.push(C.quality.tier); } return seen.join(' → '); };
  C.setQualityMode('Auto');
  const a = run(5, P); ok(a === 'High', `page: keeping up at 120: ${a}`);
  const b = run(12, 2 * P); ok(b === 'High → Balanced → High', `page: held to 60 whatever the tier: ${b}`);
  C.setQualityMode('Balanced');
  const c = run(8, 3 * P); ok(c === 'Balanced', `page: a pinned tier stays: ${c}`);
  C.setQualityMode('Auto');
  const real = C.drawGate.draw; C.drawGate.draw = () => false;      // every frame idle
  const d = run(8, 4 * P); C.drawGate.draw = real;
  ok(d === 'High', `page: idle frames are not judged: ${d}`);
  const t0 = C.tau; press['btn-ff'](); const e = run(6, 6 * P); press['btn-ff']();
  ok(e === 'High' && C.tau - t0 > 600, `page: fast-forward's full frames are not judged: ${e}, ${((C.tau - t0) / 3600).toFixed(1)} h run`);
}
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
