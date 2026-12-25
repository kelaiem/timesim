// THE SAME BISECTION, FEWER QUESTIONS. Pure, no imports.
//
// The build is full of fixed-length bisections over a MONOTONE function, and
// their answers are part of the metal to the last bit: a different root-finder
// would move every digest by an ulp. This walks the very same midpoints and
// returns the very same [lo, hi], but it does not evaluate a midpoint whose
// answer is already known.
//
// HOW IT KNOWS. After a few honest steps it estimates the root (Illinois false
// position, or the caller's closed form), then evaluates f a hair either side of
// the estimate. Where those two values stand past the target by `tol`, on the
// right sides, monotonicity settles every midpoint outside the pair: f there is
// further past the target still. `tol` must exceed twice the rounding noise of f,
// which is what makes that true of the floating-point f and not only of the
// mathematical one. Midpoints between the pair are evaluated as before. An
// estimate that cannot be certified is dropped and every midpoint is evaluated,
// so a bad guess costs time and never a different answer.
//
//   f       the function; dir +1 where it rises with m, −1 where it falls
//   target  the value the test compares f against
//   goLo    the loop's own test, on f(m): true → lo = m, false → hi = m
//   n       the loop's step count
//   guess   optional estimate of the root (NaN: none)
//
// tools/probe-357-bisect-sure.mjs holds it against the plain loop by Object.is.
const WARM = 5;                      // honest steps before the estimate: enough to be on the curve's local shape
export function bisectSure({ f, dir, target, goLo, lo, hi, n, tol, guess = NaN }) {
  let i = 0, vLo = NaN, vHi = NaN;   // dir·(f − target) at the ends, where evaluated
  const step = () => {
    const m = (lo + hi) / 2, v = f(m);
    if (goLo(v)) { lo = m; vLo = dir * (v - target); } else { hi = m; vHi = dir * (v - target); }
    i++;
  };
  if (!(guess > lo && guess < hi)) {
    while (i < n && (i < WARM || !(vLo < 0) || !(vHi > 0)) && i < 2 * WARM) step();
    guess = NaN;
    if (vLo < 0 && vHi > 0) {
      let a = lo, b = hi, fa = vLo, fb = vHi, side = 0;
      const stop = 1e-13 * (Math.abs(a) + Math.abs(b));
      for (let k = 0; k < 12; k++) {
        const c = (a * fb - b * fa) / (fb - fa);
        if (!(c > a && c < b)) break;
        const last = guess, fc = dir * (f(c) - target);
        guess = c;
        if (Math.abs(fc) <= tol || Math.abs(c - last) <= stop) break;
        if (fc < 0) { a = c; fa = fc; if (side < 0) fb /= 2; side = -1; } else { b = c; fb = fc; if (side > 0) fa /= 2; side = 1; }
      }
    }
  }
  // the certified pair, widened until both sides stand past the target by tol
  let sureLo = -Infinity, sureHi = Infinity;
  if (guess > lo && guess < hi) {
    for (let e = (hi - lo) * 1e-12, k = 0; k < 5 && sureLo === -Infinity; k++, e *= 32) {
      const g = guess - e;
      if (!(g > lo)) break;
      if (dir * (f(g) - target) < -tol) sureLo = g;
    }
    for (let e = (hi - lo) * 1e-12, k = 0; k < 5 && sureHi === Infinity; k++, e *= 32) {
      const g = guess + e;
      if (!(g < hi)) break;
      if (dir * (f(g) - target) > tol) sureHi = g;
    }
  }
  for (; i < n; i++) {
    const m = (lo + hi) / 2, l0 = lo, h0 = hi;
    if (m <= sureLo) lo = m; else if (m >= sureHi) hi = m; else if (goLo(f(m))) lo = m; else hi = m;
    if (lo === l0 && hi === h0) break;   // the midpoint IS an end: every step left repeats this one
  }
  return [lo, hi];
}
