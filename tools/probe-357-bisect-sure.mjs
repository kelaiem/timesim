#!/usr/bin/env node
// DOES THE SHORT BISECTION RETURN THE LONG ONE'S ANSWER, TO THE LAST BIT? —
// src/bisect-sure.js, held against the plain loop it stands in for. ACCEPTANCE,
// pure Node, no boot, a few seconds.
//
//   node tools/probe-357-bisect-sure.mjs
//
// bisectSure walks a fixed-length bisection's own midpoints and skips the ones a
// certified pair already settles, so its [lo, hi] must equal the plain loop's by
// Object.is, never within a tolerance: the answers are cut into the metal. Rows:
//   1. the build's four call sites' own shapes (a cycloid's height, a tooth's land,
//      the mainspring's length, a polygon's support), over seeded random arguments;
//   2. roots at and outside the ends, and a flat-ended function;
//   3. it really asks fewer questions (else it is the plain loop with a header).
// Controls: a function that is NOT monotone must be able to part the two, and a
// guess that is wrong must change nothing.
import { installDetMath } from '../src/det-math.js';
installDetMath();
const { bisectSure } = await import('../src/bisect-sure.js');
const { ribbonFrameLength, freeCoilLength, RIBBON_K_MAX } = await import('../src/ribbon-solve.js');

let seed = 357;
const rnd = (a, b) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return a + (b - a) * (seed / 4294967296); };
const plain = ({ f, goLo, lo, hi, n }) => {
  for (let i = 0; i < n; i++) { const m = (lo + hi) / 2; if (goLo(f(m))) lo = m; else hi = m; }
  return [lo, hi];
};
let failed = 0;
const row = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${text}`); if (!ok) failed++; };
function hold(name, N, make, wantFewer = true) {
  let differ = 0, asked = 0, long = 0;
  for (let i = 0; i < N; i++) {
    const p = make();
    const a = plain({ ...p, f: (m) => { long++; return p.f(m); } });
    const b = bisectSure({ ...p, f: (m) => { asked++; return p.f(m); } });
    if (!Object.is(a[0], b[0]) || !Object.is(a[1], b[1])) differ++;
  }
  row(differ === 0 && (!wantFewer || asked < 0.7 * long), `${name}: ${N} solves, ${differ} differ; ${(asked / N).toFixed(1)} evaluations a solve against ${(long / N).toFixed(1)}`);
}

// the tooth law's shapes, restated: geometry.js keeps them private
const epi = (R, r, p) => { const k = (R + r) / r; return [(R + r) * Math.cos(p) - r * Math.cos(k * p), (R + r) * Math.sin(p) - r * Math.sin(k * p)]; };
const height = (R, r, p) => Math.hypot(...epi(R, r, p)) - R;
const psiProblem = (R, r, h, guess) => ({ f: (p) => height(R, r, p), dir: 1, target: h, goLo: (v) => v < h, lo: 0, hi: Math.PI * r / (R + r), n: 60, tol: 1e-13 * (R + 2 * r), guess });
const guessOf = (R, r, h) => (r / R) * Math.acos(Math.max(-1, Math.min(1, ((R + r) * (R + r) + r * r - (R + h) * (R + h)) / (2 * r * (R + r)))));
const gear = () => { const m = rnd(0.08, 1.2), N = Math.round(rnd(3, 130)), M = Math.round(rnd(3, 130)); return { m, R: m * N / 2, r: m * M / 4 }; };
hold('cycloid height, closed-form guess', 20000, () => { const { R, r } = gear(), h = rnd(0, 2 * r); return psiProblem(R, r, h, guessOf(R, r, h)); });
hold('cycloid height, no guess', 5000, () => { const { R, r } = gear(); return psiProblem(R, r, rnd(0, 2 * r), NaN); });
hold('CONTROL a wrong guess changes nothing', 5000, () => { const { R, r } = gear(); return psiProblem(R, r, rnd(0, 2 * r), rnd(0, Math.PI * r / (R + r))); }, false);
hold('tooth land', 1500, () => {
  const { m, R, r } = gear(), half = ((Math.PI * m) / 2 - 0.02 * Math.PI * m) / 2 / R;
  const retreat = (h) => { if (h <= 0) return 0; const q = psiProblem(R, r, h, guessOf(R, r, h)); const [a, b] = bisectSure(q); const e = epi(R, r, (a + b) / 2); return Math.atan2(e[1], e[0]); };
  return { f: (h) => half - retreat(h) - (0.02 * Math.PI * m) / (R + h), dir: -1, target: 0, goLo: (v) => v > 0, lo: 0, hi: 2 * r, n: 60, tol: 1e-12 };
});
hold('mainspring length', 300, () => {
  const inR = rnd(1, 3), outR = inR + rnd(4, 9), e = rnd(0.04, 0.12), A0 = Math.round(rnd(6, 14)) * 2 * Math.PI, A = A0 + rnd(1, 40);
  const dev = freeCoilLength(inR, outR, A0);
  return { f: (k) => ribbonFrameLength(inR, outR, e, A, k), dir: -1, target: dev, goLo: (L) => L > dev, lo: 0.02, hi: RIBBON_K_MAX, n: 44, tol: 1e-12 * dev };
}, false);   // (a drawn ribbon may be too long or too short for the family: its root is then an end, and nothing is saved)
hold('polygon support', 4000, () => {
  const b = rnd(1, 5), r = rnd(0.1, 0.5), n = 24, want = rnd(-0.2, 0.2) * b;
  const f = (t) => { let best = Infinity; for (let i = 0; i < n; i++) { const p = 2 * Math.PI * i / n; best = Math.min(best, b * Math.sin(t) + r * Math.sin(p) * Math.cos(t) + r * Math.cos(p) * Math.sin(t)); } return best; };
  return { f, dir: 1, target: want, goLo: (v) => !(v > want), lo: -0.6, hi: 0.6, n: 64, tol: 1e-13 * b };
});
hold('roots at and outside the ends', 3000, () => { const t = [0, 1, -0.5, 1.5, 1e-17][Math.floor(rnd(0, 5))]; return { f: (m) => m * m * m, dir: 1, target: t, goLo: (v) => v < t, lo: 0, hi: 1, n: 60, tol: 1e-14 }; }, false);
// CONTROL — the assumption is monotonicity, so breaking it must be able to show
{
  let differ = 0;
  for (let i = 0; i < 2000; i++) {
    const w = rnd(20, 90), t = rnd(0.2, 0.8), p = { f: (m) => m + 0.3 * Math.sin(w * m), dir: 1, target: t, goLo: (v) => v < t, lo: 0, hi: 1, n: 60, tol: 1e-14 };
    const a = plain(p), b = bisectSure({ ...p, guess: rnd(0.1, 0.9) }); if (!Object.is(a[0], b[0])) differ++;
    const c = bisectSure(p); if (!Object.is(a[0], c[0])) differ++;
  }
  console.log(`      report: a non-monotone function parted the two ${differ} time(s) of 4000`);
  const q = { f: (m) => (m < 0.1 ? 1 : m), dir: 1, target: 0.5, goLo: (v) => v < 0.5, lo: 0, hi: 0.18, n: 60, tol: 1e-14 };
  const liar = { ...q, hi: 1, f: (m) => (m === 0.5 ? 1 : m < 0.75 ? 0 : 1), guess: 0.75 };
  const a = plain(liar), b = bisectSure(liar);
  row(!Object.is(a[0], b[0]), `CONTROL a spike at a midpoint (not monotone) parts the two: ${a[0]} against ${b[0]}`);
}
console.log(failed ? `\n${failed} row(s) FAILED` : '\nall rows pass');
process.exit(failed ? 1 : 0);
