// Auto quality (BUILT §356; the tiers are §14's): the lightest load that keeps up with the SCREEN, and no lighter than that buys anything.
//
// Two things stand in the way of reading that off a clock. The browser never says what the screen's rate is, and the
// time between frames only comes in whole refreshes: a movement held to 60 on a 120 Hz screen reads 16.7 ms exactly as
// one with time to spare on a 60 Hz screen does. So the rate is measured where drawing cannot hide it, on frames that
// follow one that drew nothing (a few before the first picture, and any idle one since), and the ladder is walked by
// trial: step down, measure again, and give the step back if it bought no speed. A machine held up by its processor, or
// a rate read wrong, then costs a few seconds of a lighter picture and not the picture.
//
// Pure, no imports: tools/probe-auto-quality.mjs runs it against modelled screens.

// More than one frame in five missed is not keeping up, and a tier less than a fifth faster is not faster. It has to be
// under 1.25, or 60 on a 75 Hz screen, the closest two common rates, would read as keeping up.
export const MISS = 1.2;
// The last tier has no shadows, which is a different picture rather than a softer one. It is spent on reaching 60, the
// rate most screens have, and never on going beyond it.
export const SMOOTH_MS = 1000 / 60;
// After a change: the recompile and the new buffers wash out, then the frames are judged. Together the 3 s hold §14 set.
export const SETTLE_MS = 1000, JUDGE_MS = 2000;
const JUDGE_MIN = 8;       // frames; at 4 a second (§14's stall line) two seconds hold 8
const AGREE = 5;           // intervals that must agree within a tenth before they are a rate: a late frame can be
                           // followed by one short one, not by five
const RING = 60;           // a second of idle frames at 60 Hz: how long a slower screen takes to be believed
const FASTEST_MS = 2;      // 500 Hz, the fastest screen sold: a shorter interval is a catch-up, not a refresh

export function createScreenRate() {
  const ring = []; let ms = 0;
  return {
    get ms() { return ms; },
    // `clean`: the frame before drew nothing. One that drew can only prove the screen FASTER than thought, or than the
    // 60 Hz assumed while nothing has been heard.
    offer(dt, clean) {
      if (!(dt >= FASTEST_MS) || (!clean && dt > (ms || SMOOTH_MS) * 0.9)) return;
      ring.push(dt); if (ring.length > RING) ring.shift();
      const s = [...ring].sort((a, b) => a - b);
      for (let i = 0; i + AGREE <= s.length; i++) if (s[i + AGREE - 1] <= s[i] * 1.1) { ms = s[i + (AGREE >> 1)]; return; }
    },
  };
}

// `tiers`: how many, heaviest first. `apply(i)` puts one on. `frame` takes each frame's length and whether the frame
// BEFORE it drew at a cost the tier can change.
export function createAutoTier(tiers, screen, apply) {
  let at = 0, waited = 0, sum = 0, kept = [], held = 0, rate = 0;
  const seen = new Map();          // tier -> ms, over the walk under way
  const wait = (ms) => { waited = -ms; sum = 0; kept = []; };
  const go = (i) => { at = i; apply(i); wait(SETTLE_MS); };
  const aim = (i) => (i === tiers - 1 ? Math.max(screen.ms, SMOOTH_MS) : screen.ms || SMOOTH_MS);

  function judge(ms) {
    // `held` is the speed the last walk ended on. Until things are worse than that there is nothing new to find out.
    if (held > 0) { if (ms <= held * MISS) return; held = 0; seen.clear(); }
    seen.set(at, ms);
    if (ms > (screen.ms || SMOOTH_MS) * MISS && at + 1 < tiers && ms > aim(at + 1) * MISS) { go(at + 1); return; }
    const best = Math.min(...seen.values());
    const keep = Math.min(...[...seen].filter(([, v]) => v <= best * MISS).map(([i]) => i));
    held = seen.get(keep);
    if (keep !== at) go(keep);
  }

  return {
    get tier() { return at; },
    // Start again from the heaviest tier, which the caller has put on.
    reset() { at = 0; held = 0; seen.clear(); rate = screen.ms; wait(SETTLE_MS); },
    frame(dt, counts) {
      if (rate > 0 && screen.ms < rate / MISS) { held = 0; seen.clear(); }   // the screen turned out faster
      rate = screen.ms;
      if (waited < 0) { waited += dt; return; }
      if (!counts) return;
      kept.push(dt); sum += dt;
      if (sum < JUDGE_MS || kept.length < JUDGE_MIN) return;
      // The slowest tenth is dropped: a hitch is not a rate.
      const s = kept.sort((a, b) => a - b), n = Math.ceil(s.length * 0.9);
      let t = 0; for (let i = 0; i < n; i++) t += s[i];
      sum = 0; kept = [];
      judge(t / n);
    },
  };
}
