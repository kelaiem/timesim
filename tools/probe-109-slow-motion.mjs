#!/usr/bin/env node
// §109 — does every drawn frame advance the movement, at every speed the slider has?
// Drives the page's own advanceFrame and frame() natively and reads the balance and
// the alarm governor's anchor off the posed metal.
//
//   node --import ./tools/native/loader.mjs tools/probe-109-slow-motion.mjs
//
// Acceptance (exits non-zero on any failure). One boot, about half a minute.
//   1. THE LAW (src/frame-step.js, pure): a frame's ticks sum to its watch time, an
//      advancing frame always has one, none is longer than tick()'s clamp, a 60 Hz
//      frame is four ticks whichever way its timestamp rounds.
//   2. THE METAL: at every slider speed, on 60, 120 and 144 Hz screens, the balance
//      moves on every frame, and by no more than its fastest swing allows.
//      CONTROL: the loop this replaced (whole 1/240 s steps, the remainder parked),
//      driven through step(), must leave most of the 0.02× frames still.
//   3. TIME: the same watch time, cut at slow-motion and at real-time step sizes,
//      leaves the driven balance's τ and the alarm's strike phase where they were.
//   4. THE GOVERNOR'S ANCHOR: ringing at GOV_SCALE, frames per anchor cycle ≥ 10,
//      and the drawn swing reaches both ends of the anchor's own travel.
//   5. AUTO-SAVE: through frame() itself, one save per 5 s of wall time while the
//      movement advances (fast-forward included); once paused, at most the one that
//      records its last advance, then none. The speed slider's value reaches the save.
import { installHost } from './native/host.mjs';

let failed = 0;
const ok = (c, msg) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'}  ${msg}`); };
const { frameSteps, FIXED_DT, FRAME_CLOCK_QUANTUM_S: Q } = await import('../src/frame-step.js');

// --- 1. the law
{
  const CLAMP = 0.25;
  let sum = 0, none = 0, long = 0, rows = 0;
  for (const budget of [12, 6, 3]) for (let e = -7; e <= 1; e += 0.01) {
    const a = Math.pow(10, e), { n, h } = frameSteps(a, budget, CLAMP);
    rows++;
    if (Math.abs(n * h - a) > 1e-12 * a) sum++;
    if (n < 1) none++;
    if (h > CLAMP * (1 + 1e-12)) long++;
  }
  ok(!sum && !none && !long, `law: ${rows} advances × budgets — ${sum} lose time, ${none} have no tick, ${long} over tick()'s clamp`);
  const sixty = [-Q, 0, Q].map((d) => frameSteps(1 / 60 + d, 12, CLAMP).n);
  ok(sixty.every((n) => n === 4), `law: a 60 Hz frame is ${sixty.join('/')} ticks over its timestamp's rounding`);
  ok(frameSteps(0, 12, CLAMP).n === 0, 'law: a frame that advances nothing ticks nothing');
}

// --- boot, holding the page's frame callback
await installHost({ query: 'hud=0&sync=0' });
let frame = null, saves = 0, lastSave = null;
globalThis.requestAnimationFrame = (f) => { frame = f; return 1; };
{
  const fetch0 = globalThis.fetch;
  globalThis.fetch = async (u, init) => {
    if (init?.method === 'PUT') { saves++; lastSave = JSON.parse(init.body); return { ok: true, status: 204 }; }
    return fetch0(u, init);
  };
}
// The host drops listeners, so the two buttons this probe presses keep theirs.
const press = {};
{
  const get = document.getElementById;
  document.getElementById = (id) => {
    const el = get(id);
    if (id === 'btn-ff' || id === 'btn-pause') el.addEventListener = (type, f) => { if (type === 'click') press[id] = f; };
    return el;
  };
}
await import('../src/main.js');
const C = globalThis.__clock;
ok(!(C.buildWarns || []).length, `boot: ${(C.buildWarns || []).length} warnings`);

const DEG = 180 / Math.PI;
const unit = (name) => { const o = C.labelEntries.find((e) => e.name === name)?.obj; if (!o) throw new Error(`no unit ${name}`); return o; };
const balance = unit('Balance');
const turn = (o) => { o.updateWorldMatrix(true, false); const m = o.matrixWorld.elements; return Math.atan2(m[1], m[0]); };
const wrap = (d) => Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));

// --- 2. the metal
function run(advanceOne, frames) {
  let still = 0, max = 0, p = turn(balance);
  for (let i = 0; i < frames; i++) { advanceOne(); const a = turn(balance), d = wrap(a - p); if (d < 1e-9) still++; max = Math.max(max, d); p = a; }
  return { still: still / frames, max: max * DEG };
}
// The fastest the balance turns: 2πf × its largest swing, read from the live rate.
C.setTimeScale(1);
for (let i = 0; i < 120; i++) C.advanceFrame(1 / 60);
const PEAK_DEG_S = 2 * Math.PI * 2.5 * 311;     // 18,000 vph, and the knock: no swing is larger
for (const s of [1, 0.5, 0.25, 0.1, 0.05, 0.02]) {
  C.setTimeScale(s);
  const rows = [60, 120, 144].map((hz) => ({ hz, ...run(() => C.advanceFrame(1 / hz), 120) }));
  ok(rows.every((r) => r.still === 0 && r.max <= PEAK_DEG_S * s / r.hz),
    `metal ${s}×: ` + rows.map((r) => `${r.hz} Hz ${Math.round(r.still * 100)}% still, ≤${r.max.toFixed(2)}°`).join(' · '));
}
{
  let acc = 0;
  const old = run(() => { acc += 0.02 / 60; while (acc >= FIXED_DT) { acc -= FIXED_DT; C.step(FIXED_DT); } }, 300);
  ok(old.still > 0.5, `control: the parked-remainder loop at 0.02×, 60 Hz leaves ${Math.round(old.still * 100)}% of frames still, jumps ${old.max.toFixed(2)}°`);
}

// --- 3. time
const RING = { tau: 0.13, crownPullT: 0, leverEngage: 0, tension: 1, alarmStrikePhase: 0, alarmOn: 1, alarmReleased: 1 };
{
  const over = (dt, T = 2) => { C.setPose(RING); const t0 = C.tau, p0 = C.alarmStrikePhase, n = Math.round(T / dt); for (let i = 0; i < n; i++) C.step(dt); return { tau: C.tau - t0, strikes: C.alarmStrikePhase - p0 }; };
  const a = over(1 / 240), b = over(1 / 3000);
  ok(Math.abs(a.tau - b.tau) < 1e-4, `time: 2 s of balance at 1/240 and 1/3000 s part by ${((a.tau - b.tau) * 1e6).toFixed(2)} µs`);
  // The equalisation gate holds the cadence to 0.5%; a step size may not spend a tenth of it.
  ok(a.strikes > 1 && Math.abs(a.strikes / b.strikes - 1) < 5e-4, `time: 2 s of ringing is ${a.strikes.toFixed(4)} strikes at 1/240 s, ${b.strikes.toFixed(4)} at 1/3000 s (${((a.strikes / b.strikes - 1) * 100).toFixed(4)}%)`);
}

// --- 4. the governor's anchor
{
  const GOV_SCALE = 0.05, TEETH = 40;     // one anchor cycle per saw tooth: ALARM_GOV_TEETH_PER_STRIKE
  const anchor = unit('Alarm governor anchor').children.find((o) => { C.setPose({ ...RING, alarmStrikePhase: 0 }); const a = turn(o); C.setPose({ ...RING, alarmStrikePhase: 0.5 / TEETH }); return wrap(turn(o) - a) > 1e-3; });
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 400; i++) { C.setPose({ ...RING, alarmStrikePhase: i / 400 / TEETH }); const a = anchor.rotation.z; lo = Math.min(lo, a); hi = Math.max(hi, a); }
  C.setPose(RING); C.setTimeScale(GOV_SCALE);
  const p0 = C.alarmStrikePhase, N = 120; let dlo = Infinity, dhi = -Infinity;
  for (let i = 0; i < N; i++) { C.advanceFrame(1 / 60); const a = anchor.rotation.z; dlo = Math.min(dlo, a); dhi = Math.max(dhi, a); }
  const per = N / ((C.alarmStrikePhase - p0) * TEETH);
  ok(per >= 10, `governor: at ${GOV_SCALE}× and 60 Hz, ${per.toFixed(1)} frames per anchor cycle at full wind (the fastest)`);
  ok((dhi - dlo) / (hi - lo) > 0.98, `governor: drawn swing ${((dhi - dlo) * DEG).toFixed(2)}° of the anchor's ${((hi - lo) * DEG).toFixed(2)}°`);
}

// --- 5. auto-save, through frame()
{
  C.resetInputs(); C.setTimeScale(0.1);
  let now = performance.now() + 1000;
  const go = (seconds) => { saves = 0; for (let i = 0; i < seconds * 60; i++) { now += 1000 / 60; frame(now); } return saves; };
  go(6);
  const slow = go(11);
  ok(slow === 2 && Math.abs(lastSave.playbackScale - 0.1) < 1e-12, `save: ${slow} in 11 s at 0.1×; the saved speed is ${lastSave?.playbackScale}`);
  const t0 = C.simTime;
  press['btn-ff']();
  const ff = go(6), ran = C.simTime - t0;
  press['btn-ff']();
  ok(ff >= 1 && ff <= 2 && ran > 3600, `save: ${ff} in 6 s of fast-forward, which ran ${(ran / 3600).toFixed(1)} h (it was one per frame, 360)`);
  C.setTimeScale(1); go(6);
  press['btn-pause']();
  const t1 = C.simTime, last = go(6), held = go(11);
  ok(last <= 1 && held === 0 && C.simTime === t1, `save: paused, ${last} for the advance not yet saved, then ${held} in 11 s`);
}
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
