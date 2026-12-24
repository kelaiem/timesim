// §109 — HOW A FRAME'S WATCH TIME IS CUT INTO TICKS. Pure (no scene, no three.js):
// main.js' advanceFrame calls it and tools/probe-109-slow-motion.mjs holds it.
//
// The law is that a frame draws the movement at the frame's own instant: the ticks
// of a frame sum to exactly the watch time the frame advanced, and no remainder is
// carried to the next one. The loop this replaced ran whole steps of FIXED_DT and
// parked the rest, which is right only while a frame advances many steps. In slow
// motion a frame advances less than one, so most frames drew nothing new: at 0.02×
// on a 60 Hz screen the balance stood still on 92% of them and then jumped 10.5°.
// At 1× on a screen 240 does not divide (144 Hz) frames alternated 1 and 2 steps.
//
// Nothing needed the fixed step. The balance's equation of motion takes its own
// substeps inside a tick (balance-drive.js, STEPS_PER_PERIOD), the eases are exact
// exponentials, and every other pose is a function of τ or of a phase.

// The LARGEST step a frame within its budget hands tick(). It was the only step.
export const FIXED_DT = 1 / 240;

// Browsers coarsen requestAnimationFrame's timestamp to 0.1 ms (a page that is not
// cross-origin isolated), so a 60 Hz frame reads up to that much over 1/60 s. A
// frame is not owed a whole extra tick for its clock's rounding: at 60 Hz it stays
// four ticks instead of flickering between four and five.
export const FRAME_CLOCK_QUANTUM_S = 1e-4;

// `advance` s of watch time as `n` equal ticks of `h` s, n·h = advance.
//   budget   the quality tier's most ticks per frame (§14)
//   dtClamp  tick()'s own largest dt: past it a tick would silently lose time, so
//            it outranks the budget
// A frame that advances has at least one tick, however little it advances.
export function frameSteps(advance, budget, dtClamp) {
  if (!(advance > 0)) return { n: 0, h: 0 };
  const wanted = Math.max(1, Math.ceil((advance - FRAME_CLOCK_QUANTUM_S) / FIXED_DT));
  const n = Math.max(Math.min(wanted, budget), Math.ceil(advance / dtClamp));
  return { n, h: advance / n };
}
