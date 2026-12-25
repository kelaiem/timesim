// §97 — the aesthetics import is GONE, and that is the point: the finish
// layer's factor used to reach the solver as a module import, which is a
// number the shadow-solve could never override and the URL could never
// carry. The solver now reads only its arguments; finish holds no
// sub-dial knob.
// Mechanical Clock Simulation — LAYOUT SPEC (BUILT §13, step 1).
//
// The movement's geometry is genuinely parametric — barrel at the origin,
// everything stepped off it through real wheel radii — but for most of the
// project that parametricity lived tangled in `main.js`'s evaluation order:
// 6,400 lines of module-level `const` where a number could not be moved
// without knowing everything downstream of its line. §13 untangles that into
// a pure data module the builders CONSUME. This file is the first slice: the
// constants that were already pure — no `THREE`, no `scene`, no solved
// positions, just numbers DERIVED from constraints with the constraint in the
// comment. Everything here is exported as plain data; nothing here builds or
// mutates anything.
//
// Rule as this module grows: a value belongs here iff it can be computed from
// literals and other values in this file alone. The moment it needs a wheel's
// measured bounding box or a solved position it stays in `main.js` (for now —
// later steps of §13 pull the solve out too, into a `solveLayout(spec)` this
// file will host). The geometry fingerprint (`inspect.js`) guards the move: a
// pure relocation of these definitions must not change a single part's world
// position, so the hash is identical before and after.

// ---------------------------------------------------------------------------
// §22 — THE WATCH SPEC. Reserve and beat rate are KNOBS, not constants: two
// numbers a URL can set (`?reserveh=`, `?vph=`, read by index.html into
// `globalThis.__WATCH_SPEC` before any module loads — reload-tier, the §23
// subdial-size precedent) that everything below DERIVES from. The identity
// spec {30 h, 18,000 A/h} must reproduce the shipped movement bit-exactly:
// that is the regression gate, asserted by the geometry fingerprint.
//
// BEAT RATE IS A MENU, NOT A DIAL, and the menu is the honest part. The
// going train's tooth counts exist to make the fourth wheel turn once per
// minute at the chosen beat — change the beat without re-deriving the counts
// and the seconds hand lies, which is the class of shortcut this project
// exists to close. So each rate carries the fourth-wheel/escape-pinion pair
// that KEEPS fourth = 1 rev/min exactly, with the escape wheel (15 teeth,
// 24° pitch, BEAT_DEG 12) untouched:
//   fourth rev/hr = (vph/30 escape rev/hr) · (escPinion/fourthTeeth) = 60
//   ⇒ escPinion/fourthTeeth = 1800/vph — integer pairs only.
// The third mesh (fourth PINION on the third wheel) never changes, so the
// minute and hour hands are untouched by construction; only the
// fourth⇄escape mesh re-gears, and solveLayout absorbs the moved centre
// distances the way §13 built it to.
//
// A ROW MAY CARRY ITS OWN MODULE (§204), and the 36,000 row must. 1/20 has
// four integer pairs, and all four were booted (§204's probe): 4/80 and
// 5/100 are not pinions any watch runs (TODO 15's gauge refuses the four-leaf
// one outright), and 6/120 at the mesh's 0.21 module grows the fourth wheel
// to r 12.6 and the plate to 47.87 — past §187's caseback aperture (45.73)
// and four units through §186's case clamp thread: the first row that fails
// to fit the CASE, not only the plate. Cut at 0.168 = 0.21 · 96/120 the
// 120-tooth wheel has the SAME pitch radius (10.08) as the 96-tooth wheel the
// two fast rows already carry, so the escape arbor lands within 0.1 u of the
// 28,800 row's and the row closes exactly as well as the menu already does —
// measured, the same three boot warnings, none added. The module is the
// row's, never the escape wheel's: the wheel's own cut (15 teeth, 24° pitch,
// BEAT_DEG 12) is untouched at every rate. Absent, a row's module is the
// mesh's 0.21, so the three rows above are byte-identical to what shipped.
// TODO 242 — and each row carries its BALANCE. The mesh above is the only
// part of the train a rate changes, so the escape torque falls as 1/F while
// the hairspring a balance of fixed inertia needs grows as F² (k = I·ω²): with
// the 18,000 balance the faster rows sustained 160° / 109° / 82° hanging and
// could not start themselves. The mainspring cannot grow (the drum is as large
// as the plate carries, the ribbon proportioned to its stress limit), so the
// balance gets lighter, as a real high-beat calibre's does: `rimF` is the
// heaviest rim (in BAL_RIM_STEP steps) whose balance both reaches
// AMPLITUDE_TARGET_DEG at the nominal corner, hanging, and is started by the
// escapement from rest (BALANCE_DRIVE.selfStart). `equalisation` row 15 holds
// both, and that one step heavier fails one of them. `claimDeg` and `peakDeg`
// are AMPLITUDE_CLAIM_DEG and AMPLITUDE_PEAK_DEG for that balance (row 14).
// Measured (the record's own step test, nominal corner, hanging), since TODO 291
// re-proportioned the mainspring to the packing rule (55% of the old ribbon's
// energy; the old rims were 0.645, 0.485, 0.27 and 0.25 at r 7.5):
//   18,000  0.36   201.65°  (0.365: 199.43°)   both start
//   21,600  0.26   200.98°  (0.265: 198.69°)   both start
// — the target binds both; the start does not. A row without them is the 18,000
// balance's.
// TODO 292 — the two FAST rows have no balance the honest spring can drive. At
// 28,800 the lightest rim on the grid (0.235) sustains 144.75° at r 9 and
// 150.44° at 8.75, and neither starts; at 36,000 it sustains 138.95° at r 7.5
// and 152.89° at 7, and neither starts. Each quarter smaller gains a few
// degrees and costs an escapement re-solve, and the start has not come back at
// any radius tried. So those rows keep their GEAR TRAINS (the mesh is real and
// §204's cut stands) and carry no balance: `undriven` names why, SPEC refuses
// them (it builds the 18,000 watch and says so), and the rate menu does not
// offer them. They return when the spring's energy does (BACKLOG §339's second
// drum, or a larger one).
// `balanceR` is the balance's RADIUS (BALANCE_R_SPEC). The 36,000 row carried
// r 7.5 under the old spring (the largest quarter step that reached the target
// at the lightest grid rim), and a smaller balance re-solves the escapement it
// drives — the roller, the escape-to-balance distance and so the notch, bank and
// knock all scale off BALANCE_R; the escape wheel and the angles do not.
// §343 — THE CHRONOMETER'S BEAT, and the largest balance any rate carries
// (BACKLOG §76's question, answered on the post-TODO-291 spring). The spring and
// the fusee deliver one POWER whatever the rate: the train is the same up to the
// fourth wheel, which turns once a minute at every row, so the escape torque
// rises exactly as the escape mesh's ratio falls. A balance of inertia I at swing
// θ spends in proportion to I·f³, so a slower beat buys inertia, which is why
// marine and pocket chronometers ran large balances at 14,400. Measured (the
// record's own `atBalance` law, nominal corner, hanging, 200° and self-starting),
// the largest wheel each rate's spring drives is r 11 at 18,000 and r 13.5 at
// 14,400; slower rows drive r 18 and more. What stops the 14,400 row first is
// the CASE, not the spring: the balance stands clear of the train in plan
// (solveLayout's swept keep-outs), so its station moves outward with its radius
// and the plate's rim with it. r 11.5 puts plateR at 44.03, inside the 40 mm owner
// cap; r 11.75 puts it at 44.62 and the case body at 40.22 mm. Re-siting does not
// help: over every escape and balance step angle on a 2° × 3° grid (the layout's
// own solve), no station lets a larger wheel stand nearer the centre, because at
// r 11 and up the shipped station is already the nearest the keep-outs allow.
// Slower rows are not offered: their springs leave real hairspring stock (at r 9,
// 0.0170 mm at 10,800 and 0.0130 mm at 7,200, under the 0.02 floor), and the case
// would stop them at the same r 11.5. On this row the wheel is 2.08× the 18,000
// balance's inertia (3.49e-10 against 1.68e-10 kg·m², each read off its oscillator
// record), and its hairspring solves to 0.0282 mm, inside stock. rimF 0.345 is the
// heaviest rim that reaches the target (TODO 242's rule; 0.35 sustains 197.84°).
// `caseBound` declares that the CASE, not the spring, sets this row's radius, which
// is why it may exceed BALANCE_R_REF. §347 TOOK THAT WALL AWAY: the plate's rim
// moved with the balance only through the old station term (its radius × 1.35 + 5 u),
// and the round plate is now sized by measured metal, which leaves this balance well
// inside the keyless works' floor (plateR 41.516 at r 11.5 and at r 11.75 alike). So the
// radius is held where it was and the flag kept, and tools/probe-343-chronometer.mjs
// now holds that r 11.5 costs the plate nothing and reports the step beyond it; TODO
// 310 sizes the row against the movement, which measured stops it at r 12.
// The mesh 8/64 keeps fourth = 1 rev/min (1800/14,400). It is cut at
// §343 landing 2 — each row's `d4` is ITS seconds station (layout.js, D4): the
// closed form s = (K + SUBDIAL_INBOARD_CLEAR)/2 at its own plate, iterated to the
// plate's fixed point (18,000 exact in two steps; 21,600, whose plate moves with
// the station, within 1e-5 of its limit after four, against §125's 0.02).
// 0.2625 = 0.21 · 80/64 so the 64-tooth wheel keeps the 80-tooth wheel's pitch
// radius (8.4) and the escape arbor stands where it stood (§204's rule for the
// 36,000 row). At the mesh's 0.21 it shrinks to 6.72, and measured, the low
// corridor's reset rod elbow fouls (−0.87) and the maintaining spring's tip
// leaves its contact.
const RATE_TABLE = {
  14400: { fourthTeeth: 64, escPinion: 8, module: 0.2625, d4: 18.214767593871496, d4Form: 19.222357121153717, balanceR: 11.5, rimF: 0.345, claimDeg: 126, peakDeg: 328, caseBound: true,
    // §351 — at ?barrels=2 (the owner's call, 2026-12-25: the slower beats keep the double barrel, each with a balance its
    // doubled drive was solved for). The TODO 242 rule on alarm=0&barrels=2: the wheel is the reference's (r 11.5, the
    // largest a row carries), and rim 0.710 is the heaviest that reaches the target and starts itself: 200.56°, one step
    // heavier (0.715) 199.43°. On the one drum's rim (0.345) the same drive swung it 346.67°, past the knock at 327.06°.
    parallel: { balanceR: 11.5, rimF: 0.710, claimDeg: 126, peakDeg: 328 } }, // 8/64 = 1/8 — §343, the chronometer's beat
  18000: { fourthTeeth: 80, escPinion: 8, d4: 18.214767593871496, d4Form: 18.7520672519568, balanceR: 11, rimF: 0.245, claimDeg: 129, peakDeg: 325,
    // §351 — at ?barrels=2, the same rule: the doubled drive reaches the reference wheel here too (r 11 at the lightest rim
    // swings 334° one BAL_R_STEP larger, so TODO 242's rule asks for the larger wheel), and its rim is the heaviest step
    // that reaches the target: 0.490 (0.495 sustains 199.57°).
    parallel: { balanceR: 11.5, rimF: 0.490, claimDeg: 130, peakDeg: 328 } }, // 8/80 = 1/10 — the shipped movement until §343 landing 3
  21600: { fourthTeeth: 96, escPinion: 8, d4: 18.214767593871496, d4Form: 19.22106386092866, balanceR: 9.25, rimF: 0.245, claimDeg: 129, peakDeg: 313 }, // 8/96 = 1/12. §351: no `parallel` balance, so ?barrels=2 is refused here: the r 11.5
  // wheel the doubled drive reaches clamps both cocks' cut edges at the plate rim, and its stations are not re-laid.
  28800: { fourthTeeth: 96, escPinion: 6, undriven: 'TODO 292 — no balance the honest mainspring (TODO 291) drives to AMPLITUDE_TARGET_DEG and starts at this rate' }, // 6/96 = 1/16
  // §339 landing 3g — TODO 292's mesh: 7 leaves clear the bore where 6 cannot, cut at §50's module floor.
  36000: { fourthTeeth: 140, escPinion: 7, module: 'floor', undriven: 'TODO 292 — no balance the honest mainspring (TODO 291) drives to AMPLITUDE_TARGET_DEG and starts at this rate',
    // §339 landing 3d — at ?barrels=2 (×2.134 of the one drum's drive): the TODO 242 solve on alarm=0&barrels=2. r 8.25
    // is the largest BAL_R_STEP wheel whose lightest grid rim both reaches AMPLITUDE_TARGET_DEG and starts itself.
    // Re-solved at landing 3g on the 140/7 mesh, whose 7-leaf pinion is more efficient: rim 0.240 sustains 200.75° and
    // starts, one step heavier (0.245) 198.56°, and r 8.5 at the lightest rim 194.42°, each read off the equalisation
    // record's `amplitude.target`. claimDeg and peakDeg are the solve's extremes read the safe way (TODO 192 step 4),
    // held by equalisation row 14: the least sustained swing is 134.18°.
    parallel: { balanceR: 8.25, rimF: 0.240, claimDeg: 134, peakDeg: 305,
      // §339 landing 3g — THE ARRANGEMENT the 140/7 mesh needs (TODO 292: the 6-leaf pinion's root falls in its bore at
      // every module the fourth wheel can carry, so the mesh is 140/7 at §50's module floor, its wheel 4 u larger). At
      // the designed escape step (−57.9°) that wheel puts the balance cock on no clear seat (−3.95), the escape cock's
      // foot 0.001 short and the stop-work crank on its bracket (−0.05). Scanned on alarm=0&barrels=2 (escape step on a
      // 1° grid, balance target 45–60°, each a native boot judged by its warnings, which carry CLEAR_MARGIN): every
      // step from −42° up boots clean at the designed balance target, and −43° clamps the balance cock's reveal. So the
      // escape step is the clean one NEAREST the design, −42°, and the balance keeps its designed target.
      escapeStepDeg: -42 } },   // 7/140 = 1/20
};
import { bisectSure } from './bisect-sure.js';
import { SPEC_FIELDS } from './spec-fields.js';   // §351 landing 0 — the one spec schema: each key's kind, where it is offered, its accepted values
export const DEFAULT_VPH = 14400;   // §343 landing 3 — the chronometer's beat is the shipped watch (the owner's call)
// The row a rate's balance reads: its own, or the shipped movement's.
// §339 landing 3d: at ?barrels=2 a row's `parallel` balance, the one the two barrels' doubled drive is solved for (SPEC
// refuses the double barrel at a rate without one, §351).
const rateBalanceRow = (vph) => (SPEC.barrels === 2 && RATE_TABLE[vph].parallel ? RATE_TABLE[vph].parallel
  : RATE_TABLE[vph].rimF !== undefined ? RATE_TABLE[vph] : RATE_TABLE[DEFAULT_VPH]);
export const FOURTH_MODULE_DEFAULT = 0.21; // the fourth⇄escape mesh's cut, the rows above's module when they carry none
// §308/§317 — the kinds of the shape library a CASE may take (the circle is
// the round build, never named): one list, read by SPEC and by every tool that
// walks the kinds.
export const FORM_KINDS = Object.freeze(['rect', 'cushion', 'tonneau', 'fitted']);
// §325 — the FREE outline is a case kind too, but not one of FORM_KINDS: its outline is no box a ?formrect=
// carries (it is the metal's own plan, GENERATED into src/free-outlines.js by tools/free-outline.mjs), and it
// takes the fitted tonneau's gong seat rather than a seat of its own (main.js SEAT_KIND_OF), so the tools that
// walk FORM_KINDS (the seats, the bench) do not walk it. SPEC accepts every CASE_KINDS entry.
export const CASE_KINDS = Object.freeze([...FORM_KINDS, 'free']);
// THE MOVEMENT'S ARRANGEMENT (§308 landing 5, §313, §314): the barrel stepped −20° off the centre, the alarm
// module turned 50°, the power reserve held at 12 o'clock on two idlers. A fitted form case needs the module turned
// — the designed train's alarm hammer sets the case's width on the crown's far side (x 43.2), over the owner's 40 mm
// cap once the case is centred, and a turned module carries the strike group off the width (its seats,
// tools/gong-seats.mjs). §313 swung the barrel to 180° (barrelstep 0), and §314's first battery found the great wheel
// (r 15.65) through the third wheel's arbor (r 0.50) and its pinion (r 1.63, 0.06 over the wheel's plane — inside the
// margin, so it counts in plan): 17.43 between the axes clears both, which the step first reaches at −19°; −20°
// keeps a degree in hand (the designed −35° stands 20.51 apart). At −20° the reserve at 12 takes no idler-free train
// (the alarm link refuses it), and two idlers keep the link's site with the module at 45° and 50°: two — the fewest
// parts — at 50°, where §313's cases were cut nearest. §314 made it EVERY build's default, the round one too, so the
// movement the battery sweeps is the one the cases are cut for.
// A URL that names any of its keys builds what it names; `?arrangement=designed` builds the designed train (every
// arrangement key null), exactly as before §314. Written out as numbers, as a URL would carry them, so a default
// build and the same build spelled in full share one configKey — and the `arrangement` marker itself is NOT a spec
// field, so the designed train and its variants keep the configKeys they were validated under.
// The strap the case is cut for, in mm, and it is the owner's pick (2026-11-01: 19 mm, down from the 20 mm the cap itself allowed): the
// INTERIOR gap between the lugs' facing walls, which is the size a strap is bought in and the spring bar's free length. It sits
// UNDER the cap, never over it (the cap IS the bar's free length, main.js warns on a spec past it). `?strap=` / SPEC.strapMm
// adjusts it; null = this default, so every key that names no strap is the one the default was validated under.
export const STRAP_MM_DEFAULT = 19;
// The narrowest strap the pickers offer (index.html's boot prefs, main.js's spec panel), whole millimetres up to the
// cap — a picker's RANGE, not a limit (?strap= takes any width). One declaration, because the free case's generated
// outlines (src/free-outlines.js) must cover every width offered, and probe-325-free-case.mjs S holds that against it.
export const STRAP_PICK_MIN_MM = 14;
export const ARRANGEMENT = Object.freeze({ barrelStepDeg: -20, rsvAzDeg: 0, alarmModAzDeg: 50, rsvIdlers: 2 });
// The fusee's own gearing: the great wheel on the fusee into the centre pinion, TRAIN.barrel's tooth counts (its derivation is
// there). Named here, above SPEC, because the spec's parse needs the fusee's turns per hour (§329's arrest key, below) before
// TRAIN is declared; TRAIN.barrel reads them, so the two cannot part.
export const GREAT_WHEEL_TEETH = 120, CENTRE_PINION_LEAVES = 7;
// §329 — WHERE THE STOP-WORK STANDS. Two facts decide it, and only the first is arithmetic. A Geneva of n slots, m of them open,
// travels (m + 1) − E/2π = m + ½ + 1/n finger turns between its stops (src/stopwork-arrest.js travelTurns), and the cone's wind
// is reserveHours·pinion/teeth turns, so the LINE reaches a reserve only where those are equal (exact, with no trim). Of the
// reserves the spec offers it reaches 30 h (n 4, m 1) and 45 h (n 8, m 2). The second fact is the build's: whether the cone's top
// face leaves an orbit for the pin and the plate a seat for the star (main.js, §329's site search). That is MEASURED, so it is a
// declared list, held to the metal by tools/probe-329-stopwork-reserves.mjs: every reserve the line reaches must find a site
// exactly when it is listed. 45 h does not (every one of 720 azimuths refused at the pin's root, on main before §329's P1).
export const stopworkReaches = (reserveHours) => {
  const T = (reserveHours * CENTRE_PINION_LEAVES) / GREAT_WHEEL_TEETH;
  for (let n = 3; n <= 12; n++) for (let m = 1; m <= Math.ceil(T) + 1; m++) if (Math.abs(m + 0.5 + 1 / n - T) < 1e-9) return true;
  return false;
};
export const STOPWORK_SITED_HOURS = Object.freeze([30]);
// §339 landing 2b — the reserve PULLEY_BARREL's integers were solved at (the default's: SPEC.reserveHours' own fallback).
export const PULLEY_BARREL_HOURS = 30;
// THE SPEC'S REFUSALS, recorded as well as warned. SPEC (and ROUTE_SPEC below) is evaluated when this module is
// IMPORTED, before main.js installs the boot's warning buffer, so a refusal's console.warn reached no instrument and no
// panel: `?vph=36000` without the double barrel built the default watch and the build's warnings read empty, exactly like
// the default's. Each refusal is pushed here too, and main.js shows them in the spec panel's verdict row and publishes
// them as `__clock.specRefusals`. They are a record of what the URL ASKED that was not built, not build warnings: the
// build that runs is a whole supported watch, so rule 6's silence is about it and this list is about the request.
const SPEC_REFUSALS_ = [];
// §351 landing 0: a refusal names the URL keys it set aside (`keys`) beside its sentence (`text`), so a reader can tell
// which part of a link was not built, and so the honoured pass below can tell which keys a specific refusal already said.
// `by` says which: 'rule' for a refusal a resolver states with its reason (the double barrel off its seat), 'unused' for a
// key the honoured pass below found set aside.
const refuseSpec = (keys, text, by = 'rule') => { SPEC_REFUSALS_.push(Object.freeze({ keys: Object.freeze(keys), text, by })); console.warn(text); };
// §351 landing 0 — THE KINDS THE TABLE NAMES, one rule each (src/spec-fields.js' `kind` column). They are the expressions
// the resolver wrote out per key before the table existed, verbatim, so every field they feed resolves bit for bit as it did:
// an 'angle' is any finite number taken mod 360 into [0, 360), a 'step' a finite number clamped to ±180, a 'number' any
// finite number. Each is null when the value is not a finite number, which is the absent key's own null.
const SPEC_KINDS = Object.freeze({
  angle: (v) => (Number.isFinite(Number(v)) ? ((Number(v) % 360) + 360) % 360 : null),
  step: (v) => (Number.isFinite(Number(v)) ? Math.max(-180, Math.min(180, Number(v))) : null),
  number: (v) => (Number.isFinite(Number(v)) ? Number(v) : null),
});
// The fields a generic kind resolves (drumaz is an 'angle' in what it accepts, but keeps its own null rule: an empty or
// null value is absent there, where every other angle reads Number(null) as 0 — kept so neither moves).
const SPEC_KIND_OWN = new Set(['drumAzDeg']);
const resolveKinded = (raw) => {
  const out = {};
  for (const row of Object.values(SPEC_FIELDS))
    if (SPEC_KINDS[row.kind] && !SPEC_KIND_OWN.has(row.field)) out[row.field] = SPEC_KINDS[row.kind](raw[row.field]);
  return out;
};
export const SPEC = (() => {
  const raw0 = (typeof globalThis !== 'undefined' && globalThis.__WATCH_SPEC) || {};
  const given = (v) => v !== undefined && v !== null && v !== '';
  const designed = raw0.arrangement === 'designed';
  const raw = !designed && !Object.keys(ARRANGEMENT).some((k) => given(raw0[k])) ? { ...raw0, ...ARRANGEMENT } : raw0;
  const K = resolveKinded(raw);   // §351 landing 0: every angle, step and plain number, by the table's kind
  // TODO 292 — a rate whose row carries no balance the spring can drive is REFUSED, loudly: the build is the 18,000
  // watch, never a stale balance quietly claiming the target at the asked rate.
  // §339 landing 3d: a row may carry a `parallel` balance, the one ?barrels=2's doubled drive reaches, so the refusal is
  // decided below, once the barrels are (nothing between here and there reads the rate)
  const vphAsked = RATE_TABLE[raw.vph] ? Number(raw.vph) : DEFAULT_VPH;
  // Reserve clamped to what the STRUCTURE accepts: below ~12 h the fusee
  // loses its reason to exist; above 48 h the cone's groove stack (0.7 u per
  // turn, one turn per 8 h) grows past what the plate floor can absorb —
  // the three-quarter-plate boot assert is the backstop, this clamp is the
  // courtesy that keeps a typo from tripping it.
  // Snapped to a multiple of 3. It used to guard the reserve indicator's
  // tooth count (2h/3 teeth on the 150° arc), and since §152's 300° arc it
  // guarded nothing: w2 was h/5, fractional at ten of the thirteen values
  // this snap produces (TODO 134). The counts are now SOLVED from the reserve
  // (`reserveTrainCandidates` below, cut in main.js), so the indicator no
  // longer needs any snap. The snap stays because the other h-derived
  // quantities (the fusee's wraps, the set-up ratchet's click) were never
  // re-checked off the multiples of 3 — relaxing it to whole hours is TODO
  // 134's open residue, not a free edit.
  const reserveHours = Number.isFinite(Number(raw.reserveHours))
    ? Math.min(48, Math.max(12, Math.round(Number(raw.reserveHours) / 3) * 3)) : 30;
  // §33 step 1 — the crown's azimuth (movement-frame world degrees of the
  // stem line; the UI speaks dial-clock and translates). null = as
  // designed: the identity spec must not even ROTATE BY ZERO — the solve
  // skips the transform entirely so identity stays bit-exact.
  const crownAzDeg = K.crownAzDeg;
  // §33 step 3 — the going train's ARRANGEMENT angles as specs. These are
  // solveLayout's own inputs (they always were the arrangement's degrees
  // of freedom; step 3 only hands the viewer the knobs): the barrel's
  // step about the centre, the escape's about the fourth, the balance's
  // TARGET about the escape (the solver still owns the feasible angle —
  // a target it must move off is a warning, live and at boot). null = as
  // designed: the argument is not even passed, so identity stays on the
  // default constants bit-exactly.
  const barrelStepDeg = K.barrelStepDeg;
  const escapeStepDeg = K.escapeStepDeg;
  const balanceStepDeg = K.balanceStepDeg;
  // §33 step 2 — THE STEM DECOUPLED: the stem line's own azimuth (world
  // degrees), independent of the barrel. null = as designed: the stem
  // derives from the barrel's azimuth exactly as §13 built it, bit-exact.
  const stemAzDeg = K.stemAzDeg;
  // §33 (alarm crown handle) — the ALARM corner's azimuth (movement-frame
  // world degrees, like crownAzDeg). null = as designed: the corner keeps
  // its solved two-candidate choice and its exact literals.
  const alarmAzDeg = K.alarmAzDeg;
  // §33 (pusher handle) — the ALARM MODULE's azimuth (world degrees): the
  // striking wheel's station, from which the whole alarm work — gong,
  // hammer, striker, barrel, lock, column, pawl, pusher — is seeded. null =
  // as designed (40° since §112's tier-split; 160° before it). This
  // RETIRED ?pushaz=: an independent press axis
  // could park the pusher's chain inside the movement while the toggle it
  // drives stayed at the corner; the pusher is the module's grip, not its
  // own part, so the handle moves the module.
  const alarmModAzDeg = K.alarmModAzDeg;
  // §129 — THE ALARM BARREL'S OWN BEARING off the striking wheel, which
  // ?alarmmod= cannot reach: that key turns the whole module, so the barrel
  // keeps its bearing and the arrangement is unchanged. This one moves the
  // barrel AROUND the striking wheel at the mesh's fixed centre distance,
  // which is the freedom §112 solved to 202° and the only one that can open
  // room for a consumer of the barrel that did not exist then. Module-relative
  // like the literal it overrides, so it composes with ?alarmmod= rather than
  // fighting it. null = as designed: the solved literal stands, bit-exact.
  const alarmBarrelAzDeg = K.alarmBarrelAzDeg;
  // §94 tier A — THE SMALL-SECONDS STATION. d4 is the centre→fourth
  // distance, already solveLayout's own argument (D4 below): the two-bar
  // solves the third wheel's wedge so the fourth lands exactly d4 below the
  // centre, and the fourth's axis IS the small-seconds pivot. So this one
  // number moves that sub-dial — and, because the escapement hangs off the
  // fourth, the escape, fork and balance with it.
  //
  // NOT clamped here, deliberately. The bound that matters is the two-bar's
  // own closure window, which is a function of the train's pitch radii —
  // TRAIN is declared 340 lines below this IIFE, so nothing at this point in
  // the file can state it. `d4Window` derives it where the radii are, and
  // two places consume it: solveLayout falls back to D4 rather than going
  // NaN, and reconfigure mode REFUSES against the same window before a drag
  // can propose one. null = as designed: LAYOUT_INPUTS passes no `d4` at
  // all, so the solve runs on the D4 constant and identity stays bit-exact.
  const d4 = K.d4;
  // §94 tier C — THE RESERVE STATION'S RADIUS. The power-reserve subdial's
  // centre distance, dial-local; the station sits on the dial's 12-o'clock
  // axis (x = 0), so one radius key places it and an azimuth key can join
  // later without disturbing this one. Like d4, NOT clamped here — the
  // bounds live where the radii are: solveKeyless derives the well window
  // (rsvrWindow — inboard the centre bore's keep-out, outboard the dial
  // face) and the reduction train's own module bounds are asserted beside
  // the span solve in main.js, jointly with reserveh. null = as designed:
  // KEYLESS_INPUTS passes no radius at all, so the station derives from
  // dialRadius · 0.39 and identity stays bit-exact.
  const rsvr = K.rsvr;
  // §308 landing 4, option A — THE RESERVE STATION'S AZIMUTH, the key the
  // note above left room for: dial-clock degrees (0 = 12 o'clock, 90 = 3,
  // clockwise as the dial is read from the front), so the station is the
  // polar pair (rsvr, rsvaz) and a form case's CORNER — free dial outside the
  // round chapter — is a station a URL can name. Like rsvr, NOT clamped here:
  // solveKeyless derives which well law the station takes (inside the chapter
  // or outside the railway track) and warns when it takes neither, and the
  // reduction train's own bounds are asserted beside its span solve. null =
  // as designed: KEYLESS_INPUTS passes no azimuth, the station stays on the
  // 12 o'clock axis by the original expression and identity is bit-exact.
  const rsvAzDeg = K.rsvAzDeg;
  // §308 landing 4, option A — THE RESERVE HAND'S SWEEP, the owner's quarter
  // fan for a corner: the graduated arc in degrees, which TODO 18's coupling
  // makes an INPUT of the reduction train (R = turns · 360/sweep — the counts
  // re-solve from it through reserveTrainCandidates, never typed). Read as
  // given; main.js warns and builds the designed 300° for a sweep it cannot
  // graduate (not an integer in (0, 360), which reserveReduction needs to
  // reduce R exactly). null = as designed (300°), bit-exact.
  const rsvSweepDeg = K.rsvSweepDeg;
  // §313 — THE RESERVE TRAIN'S IDLERS, an arrangement's own key: how many idlers
  // stand between p1 and w2 (§308 L4 option B's machinery, which until here only a
  // sector station could reach). They come in PAIRS, so the hand keeps its sense,
  // and they cancel out of R, so the counts still solve from the reserve. The count
  // is the arrangement's, not a solve's: what binds it (the alarm link's measured
  // site) is cut long after the train, so an arrangement names the fewest pairs at
  // which its own scan found that site held. An even count in 0..6 (RSV_IDLER_MAX)
  // or null = the two-stage train as designed, bit-exact.
  const rsvIdlers = Number.isInteger(Number(raw.rsvIdlers)) && raw.rsvIdlers !== null && raw.rsvIdlers !== ''
    && Number(raw.rsvIdlers) >= 0 && Number(raw.rsvIdlers) <= 6 && Number(raw.rsvIdlers) % 2 === 0 ? Number(raw.rsvIdlers) : null;
  // §237 — THE HAIRSPRING STUD'S RADIUS, which is also the cock's stud
  // carrier arm: the two are one number by construction, because the stud has
  // to sit where the terminal ends or it is not holding the spring. TODO 147
  // made this a solve CONDITION rather than an output, so the handle is just
  // that condition exposed. Like d4/rsvr/alarmr, NOT clamped here — the
  // window is two physical facts that live in main.js with the metal (the
  // post clearing the carrier's own ring root, and standing inboard of the
  // outer coil), and main.js clamps against them and says so. null = as
  // designed: HAIRSPRING_STUD_R is the window's inboard end, bit-exact.
  const studr = K.studr;
  // §98 — THE ALARM CORNER'S RADIUS, §76's missing pin. The corner's
  // DEFAULT tracks the plate (alarmCornerR = dialRadius·0.39 since §94
  // tier B), so a grown balance grows the plate and carries the whole
  // setting cluster outward into fixed-radius neighbours — §76 measured
  // every remaining balance wall down to exactly that. A spec'd radius
  // pins the corner where the movement wants it. Like d4/rsvr, NOT
  // clamped here: solveKeyless warns at the stem bound it owns, and the
  // interior bounds are the setting dogleg's own asserts (no intersection
  // past ≈19.9) and the winding chain's derived idler — all loud, all
  // with numbers. null = as designed: identity passes nothing and the
  // default arithmetic is untouched, bit-exact.
  const alarmr = K.alarmr;
  // §97 — THE SHARED SUB-DIAL WELL RADIUS. One radius serves both wells
  // (their pivots are fixed on their arbors, so radius is the only shared
  // freedom), and it stops being a browser-local finish multiplier: a spec
  // must be reproducible from its URL. NOT clamped here — solveKeyless
  // holds it between the derived FLOOR (the pocket's own centre bore plus
  // a wall plus the margin, SUBDIAL_FLOOR) and the derived CEILING
  // (min(stations) − SUBDIAL_INBOARD_CLEAR), falling back WITH a warn
  // rather than building a well that breaches either bore — the exact
  // degeneracy TODO 33 closed. null = as designed: the solve runs on the
  // ceiling, which is today's value exactly.
  const subdialr = K.subdialr;
  // §125 — THE DIAL'S OWN RADIUS. The one dimension the ask "grow the dial"
  // is about was the one dimension no URL could carry: every number §125
  // measured on a grown face had to come off a patched tree. Like d4/rsvr/
  // alarmr, NOT clamped here — solveKeyless warns against the bounds it can
  // state (inboard the wells' outer edge, outboard the measured alarm-crown
  // ceiling) and the boot assert in main.js measures the rim against the
  // actual metal in the dial's slab. null = as designed: solveKeyless runs
  // its own arithmetic (dialRadius = plateR) and identity stays bit-exact.
  const dialr = K.dialr;
  // §184 — THE TIER-SPLIT TRIPLE'S OTHER TWO LEGS. `alarmBarrelAzDeg` (θ_b) has
  // been a spec since §112; θ_g and θ_a were bare literals in main.js, so two
  // thirds of a solved triple could not be moved from a URL at all — and the
  // one third that could was movable ALONE, which is the failure §184 exists to
  // stop. All three are module-relative bearings in degrees.
  //
  // NOT clamped here, like every other station spec: the triple's own joint
  // bound in main.js (alarmTierWarnsAt, measured off the built metal) is what
  // warns, with the fouling pair and its depth. A clamp here would silently
  // build a different watch than the URL asked for. null = as designed, and
  // identity stays bit-exact.
  const alarmGovAzDeg = K.alarmGovAzDeg;
  const alarmGovAnchorAzDeg = K.alarmGovAnchorAzDeg;
  // §307 — THE CASE'S OUTLINE: 'rect' cuts the plates, the dial and the case
  // to the FORM rectangle `solveKeyless` derives beside plateR (formPlate —
  // the tightest rectangle the stations and the keyless floors stand inside,
  // the same rim margin). null = round, as designed: nothing downstream even
  // reads the rectangle, so identity stays bit-exact. The rectangle is never
  // typed — it is a function of the arrangement, which is what
  // tools/form-layout.mjs searches over the §33 knobs to minimise.
  // §308 — the kinds of layout.js's shape library (caseShapeOf) a case may
  // take: FORM_KINDS ('rect', 'cushion', 'tonneau', and §317's 'fitted').
  // Anything else is round.
  const caseShape = CASE_KINDS.includes(raw.caseShape) ? raw.caseShape : null;   // §325: and the free outline
  // §325 landing 6 / §328 — THE FRAME'S CONSTRUCTION. null is the frame on LANDS the base plate raises (the default on every
  // case kind since §328 step 1b: the owner's CNC construction); 'pillars' is the traditional frame on four applied pillars
  // riveted into the plate, kept as a supported style. The default is null rather than a name so every default build keeps
  // its configKey and its URL; an old `?frame=lands` link reads the default, which is what it asked for
  const frame = raw.frame === 'pillars' ? 'pillars' : null;
  // §325 landing 7 — 'slide' builds the central hands TELESCOPING (geometry.js makeSlideHand): an arm to the nearest reach
  // and a slider the cam runs out to the rest. Meaningful only on a form face, whose dial has a track to follow; the
  // round face keeps its hands whatever is asked, and every existing key stays as it was.
  const hands = raw.hands === 'slide' && caseShape ? 'slide' : null;
  // §307 landing 2 — THE MEASURED FORM RECTANGLE, `xMin,xMax,yMin,yMax` in
  // movement units: the footprint of the whole built movement (every part the
  // build placed inside the round case's bore, the case-path gong excepted)
  // grown by the plate's rim margin. It cannot be computed before the plates
  // are cut — the parts that set it are built after them — so it is MEASURED
  // by a first boot (main.js publishes it as `__clock.formFootprint.rect`,
  // tools/form-layout.mjs prints the URL) and carried here; the build then
  // re-measures and warns if the movement no longer fits what it was cut to.
  // Absent: ?case=rect falls back to the solvers' `formPlate`. Malformed: null.
  const formRectSpec = (() => {
    if (raw.formRectSpec === undefined) return null;
    if (caseShape === 'free') return null;   // §325: the free outline is generated, never carried
    // §317 — six numbers for the fitted tonneau: the bounds, then its side
    // curvature k (> 0) and apex height tau (caseShapeOf's opts.fitted)
    const v = String(raw.formRectSpec).split(',').map(Number);
    return ((v.length === 4 || (v.length === 6 && caseShape === 'fitted' && v[4] > 0))
      && v.every(Number.isFinite) && v[0] < v[1] && v[2] < v[3]) ? Object.freeze(v) : null;
  })();
  // §310 landing 2 — THE GONG'S SEAT on a form build: 'spiral' (the default under
  // ?case= since §314, so null means it there), 'bar' (the alternative), or 'arc' (the
  // round build's case-path arc, kept to compare against). The seat itself is
  // never typed: src/gong-seats.js is GENERATED (tools/gong-seats.mjs) from the
  // fitted case's measured free space and the lever the hammer hangs off.
  // Ignored on the round build, where the arc is the design.
  const gongSeat = ['bar', 'spiral', 'arc'].includes(raw.gongSeat) ? raw.gongSeat : null;
  // §325 landing 3 — ?alarm=0 builds the movement WITHOUT the alarm complication: the going train, the keyless and
  // motion works, the dial and its hands, and nothing of the alarm (no module, gong, pusher or alarm hand, and none of
  // their plate openings). false, or null — the alarm, as designed — so every configuration that names no `alarm`
  // keeps the configKey it was validated under.
  const alarm = raw.alarm === 0 ? false : null;
  // 2026-11-01 — THE STRAP WIDTH, mm between the lugs (STRAP_MM_DEFAULT when null). Any positive finite number is kept as asked,
  // like every other station spec: main.js warns past CASE_LUG_SPAN_MAX (the bar cannot be longer than the cap) rather than a clamp
  // here silently building a different watch than the URL named. A value equal to the default is null, so ?strap=19 is the default's
  // own configKey, not a second spelling of it.
  const strapMm = Number.isFinite(Number(raw.strapMm)) && raw.strapMm !== null && raw.strapMm !== '' && Number(raw.strapMm) > 0
    && Number(raw.strapMm) !== STRAP_MM_DEFAULT ? Number(raw.strapMm) : null;
  // §75 step 1 — THE DRUM'S AZIMUTH about the fusee, an ABSOLUTE angle in degrees in the movement frame (P's x/y: atan2 of the
  // drum's direction off P.barrel, counter-clockwise from +x). null keeps drumDirOf's blended direction (the shipped watch, bit-exact).
  // An absolute angle is the honest dimension (§75): the 0.45 blend is how the default was found, not something to reason about.
  // Normalised to [0, 360) so one placement has one configKey.
  // §329 landing 2a — ?arrest=trailing asks the winding arrest's solve for the TRAILING-SIDE arrest's site (a measurement under
  // __clock.windArrest.trailing; no metal moves yet). null = §47's arrest, as built, so every configKey without it is unchanged.
  // §329 landing 4 — ?arrest=stopwork builds option B: a Geneva stop-work on the fusee (src/stopwork-arrest.js) INSTEAD of §47's
  // finger, beak and lug. It moves metal, so unlike 'trailing' it is part of every configuration key that is about the movement.
  // §329 — THE DEFAULT ARREST IS THE GENEVA STOP-WORK WHERE IT STANDS (stopworkReaches and STOPWORK_SITED_HOURS above say where,
  // and why), and §47's stop iron everywhere else: the owner's flip, 2026-11-05, after landing 4 built it behind a key and the
  // landings since swept it, fixed the gates only the default runs, priced it at P1 and held its contacts. So the key's null is
  // the shipped arrest, as every other key's null is, and the default's configuration key does not move with the metal (every
  // landing changes the default's metal under one key). `stopwork` is accepted and normalised to that null. `stop-iron` builds
  // §47's arrest at every reserve (the old default, kept buildable and swept).
  // §337 landing 3 — AND THE GEARED GENEVA IS THE DEFAULT EVERYWHERE ELSE: the owner's flip, 2026-11-15. Where the direct star
  // does not stand, the null builds §337's geared stop-work (a finger wheel geared off the cone, its ratio the exact one that
  // lands the star's travel on the wind), which every geared reserve sites (docs/built/0337.md, the 2026-11-15 re-read) and where
  // §47's stop iron has no legal site at all (its own boot warnings at those reserves). `geared` is normalised to that null, so
  // it names the same build under the same key. Since stop-iron is no longer either default, it no longer folds. `trailing` measures §47's trailing side and so builds §47. `stopwork-site` is a MEASUREMENT key
  // (the reserves probe): the stop-work's site search at any reserve, with no fold. Whether the stop-work is BUILT is the
  // derived STOPWORK_BUILT below, which every reader asks instead of comparing this key.
  const stopworkStands = stopworkReaches(reserveHours) && STOPWORK_SITED_HOURS.includes(reserveHours);
  const arrest = raw.arrest === 'trailing' ? 'trailing'
    : raw.arrest === 'stopwork-site' ? 'stopwork-site'
    : raw.arrest === 'stop-iron' ? 'stop-iron'   // §337 landing 3: §47's stop iron at EVERY reserve now, since neither default is it
    : null;   // §337 landing 3: `geared` (and `stopwork`) normalise to the default, which is the geared Geneva wherever the direct one does not stand
  const drumAzDeg = raw.drumAzDeg !== undefined && raw.drumAzDeg !== null && raw.drumAzDeg !== '' && Number.isFinite(Number(raw.drumAzDeg))
    ? ((Number(raw.drumAzDeg) % 360) + 360) % 360 : null;
  // §339 landing 2b — ?pulley=1: THE DRUM DETACHED FROM THE CONE. The going drum becomes a CHAIN PULLEY geared to ONE BARREL in
  // the free disc (PULLEY_BARREL below), so the spring no longer has to stand where the chain leaves the fusee. An experimental
  // feature of its own (it was `?barrels=2` until 2026-11-18, when the owner gave that key to the double barrel): it delivers
  // less drive than the one drum and is kept to explore the placement. Its integers were solved at the reserve
  // PULLEY_BARREL_HOURS, where the cone's invariant and the drive's size were measured, so another reserve is refused loudly
  // and builds the one drum. It is not solved together with the double barrel, so the two are refused together.
  // null = the drum on the chain, as designed.
  const wantsPulley = Number(raw.pulley) === 1, wantsDouble = Number(raw.barrels) === 2;
  const pulley = !wantsPulley ? null
    : wantsDouble ? (refuseSpec(['pulley'], '§339: ?pulley=1 is refused with ?barrels=2 — the chain pulley and the double barrel were never solved together; building the double barrel where it stands'), null)
    : reserveHours === PULLEY_BARREL_HOURS ? true
    : (refuseSpec(['pulley'], `§339: ?pulley=1 is refused at ${reserveHours} h — PULLEY_BARREL was solved at ${PULLEY_BARREL_HOURS} h; building the one drum`), null);
  // §339 landing 3c — ?barrels=2: THE DOUBLE BARREL. Today's drum AND a parallel second barrel (PARALLEL_BARREL below), for
  // POWER (the owner's rewiring, 2026-11-18: the key names the design that IS two going barrels; it was `?barrels=3` while
  // `2` meant the chain pulley above). Its seat was solved on the round alarm-free build at the shipped reserve, so a build
  // with the alarm (whose metal stands in that seat), a form case (another plate) or another reserve is refused loudly and
  // builds the one drum. So is a beat whose row carries no `parallel` balance (§351, the owner's call 2026-12-25): the
  // doubled drive swings a balance solved for one drum past the knock, so the double barrel builds only where a balance
  // was solved for it. null = the one drum (a `1` is that null, so it is not a second key). Any other count names no
  // design and says so: an old `?barrels=3` link must not quietly build the default.
  const doubleRates = Object.keys(RATE_TABLE).filter((r) => RATE_TABLE[r].parallel);
  const barrels = wantsDouble ? (alarm === false && reserveHours === PULLEY_BARREL_HOURS && !raw.caseShape
      ? (RATE_TABLE[vphAsked].parallel ? 2
        : (refuseSpec(['barrels'], `§351: ?barrels=2 is refused at ${vphAsked} A/h — no balance is solved for its doubled drive there (it builds at ${doubleRates.join(', ')}); building the one drum`), null))
      : (refuseSpec(['barrels'], `§339: ?barrels=2 is refused here — PARALLEL_BARREL's seat was solved on the round alarm-free build at ${PULLEY_BARREL_HOURS} h; building the one drum`), null))
    : given(raw.barrels) && Number(raw.barrels) !== 1
      ? (refuseSpec(['barrels'], `§339: ?barrels=${raw.barrels} names no design — 2 is the double barrel (it was 3 before 2026-11-18), and the chain pulley is ?pulley=1; building the one drum`), null)
    : null;
  const drivenHere = !RATE_TABLE[vphAsked].undriven || (barrels === 2 && !!RATE_TABLE[vphAsked].parallel);
  if (!drivenHere)
    refuseSpec(['vph'], `TODO 292: ?vph=${vphAsked} is refused — ${RATE_TABLE[vphAsked].undriven}; this build is the ${DEFAULT_VPH} A/h watch`);
  const vph = drivenHere ? vphAsked : DEFAULT_VPH;
  // §339 landing 3g — a row's `parallel` entry may DECLARE its train's arrangement (the 36,000 row's 140/7 fourth wheel
  // is 4 u larger in radius, so the escape and balance stations move): it stands where the spec names no step.
  const parRow = barrels === 2 && vph === vphAsked ? RATE_TABLE[vph].parallel : null;
  const escapeStepDegR = escapeStepDeg ?? parRow?.escapeStepDeg ?? null;
  return Object.freeze({ barrels, pulley, vph, reserveHours, crownAzDeg, barrelStepDeg, escapeStepDeg: escapeStepDegR, balanceStepDeg, alarmAzDeg, alarmModAzDeg, alarmBarrelAzDeg, alarmGovAzDeg, alarmGovAnchorAzDeg, stemAzDeg, d4, rsvr, rsvAzDeg, rsvSweepDeg, rsvIdlers, alarmr, subdialr, dialr, studr, caseShape, frame, hands, formRectSpec, gongSeat, alarm, strapMm, drumAzDeg, arrest });
})();
// §325 landing 3 — whether this build carries the alarm complication (SPEC.alarm above)
export const ALARM_BUILT = SPEC.alarm !== false;

// §36 APPLY — THE ROUTE IS A DOCUMENT. Part three shipped routing as a SPEC:
// the sketch surface refuses to place a refused leg, so a committed polyline is
// legal by construction. Apply turns that document into metal, and this is
// where the document is read and JUDGED — once, before anything consumes it.
//
// It is validated here rather than at the builder because a malformed route
// must cost the same as no route at all. §33's courtesy-clamp precedent: one
// boot warning naming what was wrong, then the IDENTITY build. There is no
// half-applied route — a spec this refuses is a spec that was never set, and
// the geometry fingerprint has to prove that (rule 6's silence is the tell:
// absent keys warn about nothing and take zero paths).
//
// Shape, both keys frozen at Apply time by the button, never hand-typed:
//   ?route=x,y,z;x,y,z;…     the committed polyline, movement units
//   ?routebush=i,t;i,t;…     station on segment i at fraction t along it
//
// Bush stations are FROZEN rather than re-solved on load because solveRoute's
// merge tolerance is a segment FRACTION — short legs over-bush — so a route
// that re-solved its own stations at boot could come back with a different
// bush count than the one Apply measured and declared. The document carries
// the answer; boot does not re-open the question.
export const ROUTE_UNIT_NAME = 'Applied route';
export const ROUTE_SPEC = (() => {
  const raw = (typeof globalThis !== 'undefined' && globalThis.__WATCH_SPEC) || {};
  if (raw.routeSpec === undefined) return null;      // the identity build: no key, no paths
  const refuse = (why) => {
    refuseSpec(['route', 'routebush'], `§36 route spec refused (${why}) — building the identity movement`);
    return null;
  };
  const nums = (s, n) => {
    const parts = String(s).split(',').map((v) => Number(v.trim()));
    return (parts.length === n && parts.every(Number.isFinite)) ? parts : null;
  };
  const points = [];
  for (const leg of String(raw.routeSpec).split(';')) {
    if (!leg.trim()) continue;
    const xyz = nums(leg, 3);
    if (!xyz) return refuse(`'${leg.trim()}' is not x,y,z`);
    points.push(Object.freeze({ x: xyz[0], y: xyz[1], z: xyz[2] }));
  }
  // Two points are one leg — the least that can be metal. One point is a
  // station with nothing to carry, and the sketch surface cannot commit it.
  if (points.length < 2) return refuse(`${points.length} point(s) — a route is at least two`);
  const bushes = [];
  for (const st of String(raw.routeBushSpec || '').split(';')) {
    if (!st.trim()) continue;
    const it = nums(st, 2);
    if (!it) return refuse(`'${st.trim()}' is not i,t`);
    const [i, t] = it;
    // The index names a SEGMENT, of which there are points.length − 1, and the
    // fraction is strictly inside it: a station at an endpoint is a station on
    // the joint, which is the knuckle's business and not a bearing's.
    if (!Number.isInteger(i) || i < 0 || i > points.length - 2) return refuse(`bush segment ${i} is not a segment of this route`);
    if (!(t > 0 && t < 1)) return refuse(`bush fraction ${t} is not strictly inside its segment`);
    bushes.push(Object.freeze({ i, t }));
  }
  return Object.freeze({ points: Object.freeze(points), bushes: Object.freeze(bushes) });
})();
// §351 landing 0 — WAS EACH KEY THE LINK GAVE HONOURED? The table's `kind` decides, against the RESOLVED spec: a key is
// honoured when the build carries the value the link asked for (an angle is the same angle after mod 360; a step or a
// reserve is honoured only unclamped and unsnapped). A key the build did not use, or used as another value, is named in
// SPEC_REFUSALS with the value it became and what the key accepts, unless a specific refusal above already named it or
// the value is one of its row's `defaults` spellings. Before this pass ?vph=12345, ?case=bogus, ?reserveh=31 and
// ?barrelstep=400 each built something other than what the link said, and said nothing.
export function specHonoured(key, v, spec = SPEC, route = ROUTE_SPEC) {
  const row = SPEC_FIELDS[key], f = row.field, n = Number(v);
  switch (row.kind) {
    case 'angle': case 'number': case 'idlers': case 'choice': case 'formrect':
      return { ok: spec[f] !== null, became: spec[f] };
    case 'step': return { ok: spec[f] === n, became: spec[f] };
    case 'rate': return { ok: spec.vph === n, became: spec.vph };
    case 'reserve': return { ok: spec.reserveHours === n, became: spec.reserveHours };
    case 'marker': return { ok: v === 'designed', became: null };
    case 'barrels': return { ok: spec.barrels === n, became: spec.barrels ?? 1 };
    case 'pulley': return { ok: spec.pulley === true, became: null };
    case 'alarm': return { ok: n === 0 && spec.alarm === false, became: null };
    case 'strap': return { ok: n === STRAP_MM_DEFAULT || spec.strapMm === n, became: spec.strapMm ?? STRAP_MM_DEFAULT };
    case 'route': return { ok: route !== null, became: null };
    default: throw new Error(`specHonoured: src/spec-fields.js gives '${key}' the kind '${row.kind}', which no rule here reads`);
  }
}
(() => {
  const raw0 = (typeof globalThis !== 'undefined' && globalThis.__WATCH_SPEC) || {};
  const said = new Set(SPEC_REFUSALS_.flatMap((r) => r.keys));
  for (const [key, row] of Object.entries(SPEC_FIELDS)) {
    const v = raw0[row.field];
    if (v === undefined || v === '' || said.has(key) || (row.defaults ?? []).includes(String(v))) continue;
    const h = specHonoured(key, v);
    if (h.ok) continue;
    const shown = typeof v === 'number' && Number.isNaN(v) ? 'a value that is not a number' : `${v}`;
    refuseSpec([key], `?${key}=${shown} ${h.became === null || h.became === undefined ? 'was not used' : `became ${h.became}`}: ${key} takes ${row.accepts}`, 'unused');
  }
})();
// Every refusal SPEC and ROUTE_SPEC made, and every key the honoured pass found set aside, in the order made: frozen
// {keys, text, by} rows (keys are the link's own, never field names).
export const SPEC_REFUSALS = Object.freeze(SPEC_REFUSALS_.slice());

// TODO 158 — THE CONFIGURATION KEY: an exact name for the geometry a build
// was asked to cut, so a page can say whether the battery ever swept it. The
// build is a deterministic function of (code, SPEC, applied route, the
// non-shareable aesthetics — the leaves that re-cut metal: hands, markers,
// gong, plate), so "this key was swept at this tree" is the same claim as
// "this geometry was". A key, not a geometry FINGERPRINT, on purpose: the
// fingerprint rounds engine trigonometry at 1e-3 and is only proven
// deterministic on one Chromium host, and it changes on every geometry
// landing; this is ECMAScript Number→String, exact on every engine, and moves
// only when a default does. Sorted keys and a version prefix, so an order or
// format change fails loudly instead of matching nothing.
//   spec   — the RESOLVED SPEC's non-null entries (clamped, snapped: ?vph=12345
//            and ?reserveh=31 resolve to the default and are keyed as it)
//   route  — the route AS APPLIED (a document the solve refused builds the
//            identity movement and is keyed null), else null
//   tuned  — sorted [path, value] pairs of the geometry-bearing overrides
export function configKey({ spec = SPEC, route = null, tuned = [] } = {}) {
  const s = {};
  for (const k of Object.keys(spec).sort()) if (spec[k] !== null && spec[k] !== undefined) s[k] = spec[k];
  const t = [...tuned].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return `cfg1:${JSON.stringify({ spec: s, route: route ?? null, tuned: t })}`;
}
// §351 landing 0 — THE ARRANGEMENT KEY'S SPEC: the spec with every key the table marks `arrangement: false` set to null
// (the case and its fit, the gong seat, the hands, the strap, the arrest and the frame: keys that move no metal the alarm's
// arming seat or a gong seat stands on). main.js keyed its arming fixed point, its gong seats and the case menu's seat
// lookup off this one rule written out four times; each caller now asks here and adds back what its own lookup keeps.
export function arrangementSpec(spec = SPEC) {
  const out = { ...spec };
  for (const row of Object.values(SPEC_FIELDS)) if (row.arrangement === false) out[row.field] = null;
  return out;
}
// §329 — is the Geneva stop-work BUILT (main.js, in §47's block), instead of §47's stop iron? The one question every reader asks
// (main.js, inspect.js, lubrication.js, the action groups below), derived from the spec so all of them agree before the build.
// §337 landing 2b — the GEARED Geneva stop-work (src/geared-geneva.js) at the reserves where the direct one does not stand. It
// replaces §47's arrest there, so the §47 block is left as the stop-work's no-site path leaves it. Behind `?arrest=geared` until
// landing 3 made it the default's (the null): built wherever the null does not build the direct stop-work.
export const GEARED_BUILT = SPEC.arrest === null
  && !(stopworkReaches(SPEC.reserveHours) && STOPWORK_SITED_HOURS.includes(SPEC.reserveHours));
export const STOPWORK_BUILT = SPEC.arrest === 'stopwork-site'
  || (SPEC.arrest === null && stopworkReaches(SPEC.reserveHours) && STOPWORK_SITED_HOURS.includes(SPEC.reserveHours));
// The rates the menu offers: every row with a balance the spring drives (TODO 292). The refused rows are listed beside
// them, for the probe that holds the refusal.
export const SPEC_RATES = Object.freeze(Object.keys(RATE_TABLE).map(Number).filter((r) => !RATE_TABLE[r].undriven));
export const SPEC_RATES_UNDRIVEN = Object.freeze(Object.keys(RATE_TABLE).map(Number).filter((r) => RATE_TABLE[r].undriven));

// ---------------------------------------------------------------------------
// Kinematic constants (see SPEC.md "Gear train" + "Escapement behavior")
// ---------------------------------------------------------------------------
// THE MOVEMENT'S RUNNING SENSE — one declaration, and every part whose METAL
// is cut for a direction is asserted against it (TODO 115).
//
// +1 means the going train advances its arbors in +z, which is what §47 holds
// at boot from the barrel's side (`barrelMeshAngle` ascending, main.js) and
// what `probe-wound-sense.mjs` measures from the outside on the fusee arbor.
// This constant does not CHOOSE that; it NAMES it, so the parts cut against it
// have something to be checked against.
//
// Why it exists at all: `probe-direction-guards.mjs` reverses one direction
// commitment at a time and boots the result, and measured that 4 of 5 reverse
// in SILENCE — the club-tooth lead, both mainspring winds, all five ratchet
// saws and the fusee groove. Every collision gate stays green through all of
// them, because none of them measures a direction. So a half-finished reversal
// is indistinguishable from a healthy movement, which is the failure the
// guards below exist to make impossible.
//
// WHAT THE GUARDS HOLD is COHERENCE, not a first-principles derivation of each
// hand. Each part's relation to this sense (`SENSE_REL` beside its builder) is
// a measured fact about the metal as cut; what the assert enforces is that the
// declaration and the metal move TOGETHER. Flip this constant without
// re-cutting a part, or re-cut a part without flipping this, and that part
// says so at boot.
export const MOVEMENT_SENSE = -1;

// AND IT GOVERNS THE GOING TRAIN, not "the movement" in the loosest sense —
// which is a distinction TODO 115's landing had to learn from the battery.
// The ALARM is a second MOTOR: its barrel, its train and its governor are
// posed off `alarmStrikePhase`, and nothing in that chain reads the constant
// above, so reversing the going train does not turn one alarm arbor the other
// way. Its direction-committed cuts must therefore follow their own train's
// hand, and this is it.
//
// +1 is what the alarm train measurably does, not a preference: its ribbon
// reads LEFT-handed against a +z arbor (`probe-wound-sense.mjs`, −6.213 turns)
// and its click beak is cut, flank for flank, to a `reverse: true` saw turning
// +z (§101). Two builders are SHARED with the going side — `makeRatchetAndClick`
// and `mainspringFrames` — and landing the reversal with both reading
// MOVEMENT_SENSE mirrored the alarm's ratchet and ribbon under a train that had
// not moved. Nothing about that was arguable: `alarmHandoffs` put the click beak
// 0.35 off its tooth at every parity and `restoring` reported the barrel as
// restored by nothing. Both builders take a `sense` now, defaulting to the going
// train's; the alarm's three callers pass this.
export const ALARM_SENSE = +1;

export const F_BALANCE = SPEC.vph / 7200; // Hz — balance frequency: vph/3600 beats/s, 2 beats per oscillation
export const BEAT_DEG = 12;             // escape-wheel advance per beat (half of 24° tooth pitch)
// TODO 192 step 4 — the balance's physical swing is TWO numbers, because one
// literal cannot honestly be both (it was: AMPLITUDE_TRUE_DEG = 270, which the
// spring could not sustain in any position at any friction corner). Both are
// the energy column's sustained-amplitude solve (main.js,
// EQUALISATION.going.energy), read in the safe direction for their use:
//  · AMPLITUDE_CLAIM_DEG — what the movement CLAIMS it keeps up. The solve's
//    MINIMUM over FRICTION's three corners and both positions (adverse,
//    vertical: 126.03° since TODO 207; 76.96° before it), rounded DOWN to a
//    whole degree: a claim that holds wherever and however the watch is
//    worn. Rounding to the nearest degree can over-claim.
//  · AMPLITUDE_PEAK_DEG — what every load on the oscillator is PRICED at
//    (§218's hairspring stress and pivot-load peaks, the hack brake): the
//    largest swing the balance can REACH, rounded UP, since a load priced below
//    it is not a bound. Since TODO 216 that is the SMALLER of two angles: the
//    solve's MAXIMUM (favourable, dial-flat: 454.80° since TODO 207) and the
//    KNOCK (main.js ESCAPEMENT_KNOCK: 310.46° since TODO 226 step 3b closed the
//    notch to the pin plus a shake and ground the pin to a D, 304.12° since
//    step 3 banked the fork a run past the let-off, 301.35° since step 1
//    seated the pin, 315.22°
//    on §221's bank before it, 314.18° before that, where the
//    impulse pin, carried round from the far side, strikes the banked fork's
//    horn, solved off the fork blank's METAL outline and the pin's radius). The
//    balance cannot swing past the knock; it banks on the horn. So the
//    favourable dial-flat corner, which the energy column would carry to 455°,
//    knocks, and the peak is the knock's 311° (305° before the notch closed, 302° before the run, 316° before the seat's horns,
//    which run to the depth the pin enters and are read with the chamfer that
//    stands proud of the authored outline; 315° before §221 derived the bank
//    from the pin's own bearing, which banks the fork 4.03° instead of 2.57°;
//    455° before TODO 216, 327° before TODO 207).
// Neither can be computed here, since the solve reads the cut ribbon, the
// pivots and the balance, and the knock the fork and the roller, all built in
// main.js. So `equalisation` row 14 holds each one on two sides: the SIDE
// (claim ≤ minimum, peak ≥ the reachable maximum) and the TIGHTNESS (each
// within one degree). A change that moves the solve or the escapement fails
// the gate until these move with it.
// TODO 242 — both are the spec's rate row's, since each row has its own balance.
export const AMPLITUDE_CLAIM_DEG = rateBalanceRow(SPEC.vph).claimDeg;
// TODO 242 — the balance's RADIUS, the row's too: main.js lays the escapement's
// stations out from it (the pin circle, the fork's length), so it is the one
// size the escapement's whole solve follows.
export const BALANCE_R_SPEC = rateBalanceRow(SPEC.vph).balanceR;
// §343 — A RATE VARIANT: a build at a rate other than DEFAULT_VPH. The shipped literals that say "as large as the plate
// allows" or "the station where two bounds meet" (DRUM_R_ACTUAL, D4, the gong's authored arc) were each solved ONCE, at
// the default rate's plate. A variant re-gears the escape mesh and carries its own balance, so its plate moves and those
// maximality claims are not its claims: a variant keeps the shipped drum (every rate runs the SAME spring, which is the
// premise RATE_TABLE's balances are solved on) and the shipped D4, holding only that each FITS, and rings its gong at its
// own derivation, as a form case does (§325 landing 12). §75's rule for a moved drum, applied per rate.
export const RATE_VARIANT = SPEC.vph !== DEFAULT_VPH;
// §343 — true when the CASE, not the spring, sets this rate's balance radius (RATE_TABLE's `caseBound`).
export const BALANCE_R_CASE_BOUND = rateBalanceRow(SPEC.vph).caseBound === true;
export const AMPLITUDE_PEAK_DEG = rateBalanceRow(SPEC.vph).peakDeg;
// TODO 207 — and the swing the movement is DESIGNED to: a serviced Swiss lever
// watch holds 200° or more in the vertical positions, and a watchmaker reads
// less as a fault. It is held at the NOMINAL corner, the serviced state; the
// adverse corner (aged oil, the service interval's end) is reported, not
// targeted, and it is what AMPLITUDE_CLAIM_DEG claims. BAL_RIM_F is the
// heaviest rim that reaches it, and `equalisation` row 15 holds both.
export const AMPLITUDE_TARGET_DEG = 200;
// TODO 242 — the rim's search step, and what "heaviest" is held to: one step
// heavier than BAL_RIM_F must fail the target or the start (row 15 computes
// that balance from balanceWheelDims, so no slack in degrees stands in for
// it — the slack this replaced, 1.5°, was one step's measured 1.3° at 18,000
// and is a different number at every rate).
export const BAL_RIM_STEP = 0.005;
// TODO 242 — and the RADIUS's, one level up. A row keeps the shipped
// movement's balance (BALANCE_R_REF, the 18,000 row's) while some rim the metal
// allows still reaches the target and starts; only when even the lightest rim on
// BAL_RIM_STEP's grid at or above balanceWheelDims' floor cannot does the radius
// come down, to the LARGEST on this grid at which that rim can, for the rim's
// own reason (the larger balance is the steadier). Row 15 holds it the rim's
// way: the record weighs the balance one step larger at that rim, by the same
// laws, and requires it to fail. A quarter unit (0.095 mm) is the grid 36,000's
// radius was searched on (7.75 reaches 199.21°, 7.5 carries the row).
export const BALANCE_R_REF = RATE_TABLE[DEFAULT_VPH].balanceR;
export const BAL_R_STEP = 0.25;
// §221 — THE SWING THE MESH PERFORMS IS THE SWING THE MOVEMENT IS DESIGNED TO.
// `AMPLITUDE_VISUAL_DEG = 45`, a readability number a sixth of a real swing, is
// retired: the balance is posed at AMPLITUDE_TARGET_DEG, the swing the energy
// column holds the movement to (vertical, nominal corner). It does not sag with
// the reserve — this movement has a FUSEE, whose level product (§104,
// `equalisation`, held at float noise over the whole reserve) delivers the same
// torque at hour 30 as at hour 0. At 2.5 Hz the swing is a blur to the eye, as a
// real balance is; the time-scale slider and §206's scrub are how it is read.
export const AMPLITUDE_POSED_DEG = AMPLITUDE_TARGET_DEG;
// §221 — THE LIFT ANGLE, the one authored escapement angle: the balance's
// rotation while its impulse pin is engaged with the fork, unlock to drop. A
// design fact of the Swiss lever, about 50° (Reymondin et al., The Theory of
// Horology, the lever-escapement chapter; Daniels, Watchmaking). The fork's
// bank (main.js, FORK_BANK_DEG) and the impulse window below both DERIVE from
// it; neither is chosen.
export const LIFT_DEG = 50;
// The fraction of a beat the balance spends inside ±LIFT/2 under
// θ = A·sin(ωt): the window straddles the zero crossing, entering at −L/2 and
// leaving at +L/2, so (2/π)·asin(L / 2A). 0.0797 at 50° and 200°; it was an
// authored 0.16 against a 45° swing.
export const IMPULSE_WIDTH = (2 / Math.PI) * Math.asin(LIFT_DEG / (2 * AMPLITUDE_POSED_DEG));
// TODO 226 — the window is no longer POSED: the fork and wheel are driven off
// the pin (main.js, `forkSwingAt`), so the balance's own passage through ±LIFT/2
// IS the window, and IMPULSE_WIDTH is what that passage measures, quoted by the
// phase and the beat sounds. RECOIL_FRACTION and RECOIL_DEG, which shaped a
// draw dip inside a posed window, are retired with it.
// FORK_BANK_DEG is DERIVED in main.js (after the pallet fork and balance
// geometry exist), from rollerR and the notch's actual reach — see that
// derivation for why it can't be picked independently of the balance's roller
// radius without the impulse pin missing the notch. It is NOT pure, so it
// stays there.

// ---------------------------------------------------------------------------
// Z-stack — the depth budget between the back plate (z≈0) and the cocks. Each
// arbor's PINION sits at the layer where it meshes with the PREVIOUS wheel;
// its own WHEEL sits one layer further along, where the NEXT pinion meshes it.
// TORNADO Z-stack — compressed to a 1.7-unit wheel stride (the old uniform
// 3-unit staircase was half air). The three offsets expressed as formulas
// are real mechanical constraints, not styling:
//  · L_FORK = L_ESCAPE + 1.5 — the fork body's underside just clears the
//    escape wheel's top face while the stones (stoneZReach below) straddle
//    the tooth band;
//  · L_BALANCE — the balance now sits IN the three-quarter plate's z-band
//    (the classic Glashütte elevation: rim level with the plate, swinging in
//    the cutaway), derived below so its rim's underside binds exactly one
//    CLEAR_MARGIN above the fork body's top face;
//  · L_HAIRSPRING and the flat balance cock ride the balance.
// Stride 2.1 is the floor set by the BRIDGES, not the wheels: each cock is
// a centred slab ±(width·0.2 + bevel) thick, and it must fit between its
// own wheel pair's planes and the next wheel up that crosses it (solved:
// feasible only for stride ≥ ~2.06 at the current cock widths).
// ---------------------------------------------------------------------------
// §39 — the unit→mm mapping. PINNED, not chosen.
//
// The tempting definition is "pick the scale that puts the case under 40 mm".
// That is circular: it makes the size target true by construction and tests
// nothing. Instead the scale is pinned to the one dimension in this movement
// that is a MANUFACTURED STANDARD rather than a style choice — fusee chain
// pitch, whose tolerance is narrow because it has to run in a groove cut to
// match.
//
// The reference chain: A. Lange & Söhne cal. L044.1 (Richard Lange Pour le
// Mérite), the modern manufactured fusee-and-chain WRISTWATCH movement —
// 31.6 mm, i.e. the same class of movement as this one. Its chain is 212
// links over 152 mm → 0.72 mm rivet-to-rivet, 0.50 mm wide, 0.25 mm thick.
// (The entry originally pinned to "~0.30 mm pitch"; that figure was wrong —
// it sits in the WIDTH band of small chains, not any pitch. Pocket-watch
// chains are coarser still: ~0.36 mm thick × 0.8 mm tall sections.)
//
// The drawn pitch below converts the real 0.72 mm through §2's mapping study,
// which proposed ~0.38 mm/unit BY EYE from overall proportions, independent
// of any chain: 0.72 / 0.38 = 1.9 u. The pin then lands UNIT_MM at 0.379 —
// the two methods agreeing to 0.3% is the argument for the number.
//
// Everything else about the movement's real size is then a PREDICTION, and is
// asserted as one at the end of the build. Those asserts are allowed to fail;
// that is the whole point of deriving the scale from something else first.
// (Plate: 85.85 u → 32.5 mm. The reference movement carrying the same chain
// is 31.6 mm — a 3% cross-check the old 0.30 mm pin failed by 2.4×: with the
// chain drawn at true proportion it predicted a 77 mm plate.)
export const CHAIN_PITCH = 1.9;        // units, rivet-to-rivet (geometry — 0.72 mm at §2's 0.38 mm/u)
export const CHAIN_PITCH_MM = 0.72;    // REAL fusee chain — the manufactured standard this pins to
export const UNIT_MM = CHAIN_PITCH_MM / CHAIN_PITCH;   // 0.379 mm per unit
export const MM = (units) => units * UNIT_MM;          // for readouts and asserts

// --- THE CASE (backlog: watch case, schematic tier) --------------------------
// Owner caps, hard: lug width 20 mm at most, and the case body no wider than the STRAP it is worn on allows.
// §343 landing 2 (the owner's rule, 2026-11-13): the body's limit is 2 × strap + 2 mm, a proportion read off the strap
// the build is cut for (SPEC.strapMm, ?strap=), replacing the fixed 40 mm cap. The case itself is never sized TO the
// limit: every case is the smallest its metal allows, and the limit is the ceiling it is held under. At the default
// 19 mm strap it is 40 mm, the cap it replaces; a 20 mm strap (the lug cap) allows 42 mm. Converted once at the §39
// pin so every downstream number is in units; the boot assert in main.js refuses a layout that outgrows it.
export const STRAP_MM = SPEC.strapMm ?? STRAP_MM_DEFAULT;
export const CASE_WIDTH_MAX_MM = 2 * STRAP_MM + 2;
export const CASE_WIDTH_MAX = CASE_WIDTH_MAX_MM / UNIT_MM / 2;   // radius cap: 52.77 units at the default strap
export const CASE_LUG_SPAN_MAX = 20 / UNIT_MM;    // 52.77 units across the spring bar
// §261 step 5 — THE HEIGHT CAP, and it is a RATCHET rather than a target (the
// owner's call, 2026-10-11). No real calibre carries this stack — the L044.1
// has the fusee at 6.0 mm and the Memovox 489 the alarm at 5.2 mm, and none has
// both plus a column-wheel switch and a reserve train — so there is no depth to
// cite. The constraint is instead that the cased depth may not GROW
// unannounced: TODO 69's plate, §218's overcoil and TODO 204's post each raised
// it with every gate green, because §39's 14 mm ceiling stood two millimetres
// clear. So the cap is the depth the tree MEASURED when it was set, rounded up
// to its resolution, and main.js holds it both ways: deeper fails, and the
// default build standing more than one step under it fails too, so a landing
// that buys depth lowers the cap in the same change and the bought millimetres
// stay bought. A landing that must spend depth raises it in the open, where
// the diff names the price.
//   Set at 12.2266 mm (32.2646 u, case metal front to back), measured by
//   `tools/probe-261-height-ledger.mjs` on the merge of main into §261's
//   branch (2026-10-11): back governed by the raised glass step.
// The step is the resolution every §261 table quotes depth at, a micron.
export const CASE_HEIGHT_STEP_MM = 0.001;
// TODO 222 raised it IN THE OPEN, 12.227 → 12.382: follower B's grounded seat
// blade needs its root on the flange, and the sixth §51 spend that buys it
// (ALARM_B_BAND_SPEND, 0.4098 u, Z_DIAL −9.13 → −9.54) is 0.155 mm of cased
// depth, 1:1 — the price of driving the lift, named here.
// §261 step 4 (landing 2c) LOWERED it, 12.382 → 12.152: the fold took the
// alarm switch, its lock and the link's beak under the dial, and with them
// the two declared swept rows that stood the switch over the plate — and the
// skirt row (r 48.3–49.6) re-authored from §226's open 10.08 to the 8.614 the
// pusher's case liner measures at its worst pose (8.62). The back now stands
// on the hammer's plane (the pane floor, 11.591 + CLEAR_MARGIN), the skirt
// arm meeting it exactly; 0.230 mm bought, the step-1 price table's L2 to the
// micron. The keys govern the back-most metal, 0.140 mm over the ring face.
// §278 landing 2 LOWERED it, 12.152 → 11.726: the strike fold cranked the
// hammer's outboard metal (post top, collet, arm root, tail root) down by the
// skirt arm's slack, 1.1238 u, so nothing outboard of the aperture stands over
// the ceiling the skirt arm leaves; the band's back face is the skirt arm
// (10.6172) and the cased assembly measures 11.7258 mm, 0.426 mm bought — the
// height ledger's A1 bound to the micron. The keys still govern the back-most
// metal.
// §278 landing 3 LOWERED it, 11.726 → 11.586: the ring's two wrench keys, the
// case's back-most metal since §192 (0.15 mm proud, sunk SEAT_EMBED, so 0.140
// mm over the face), are cut INTO the ring's face as notches, so the face
// itself (z0, 13.7839) is the back-most metal and the cased assembly measures
// 11.5858 mm (30.5736 u) — 0.140 mm bought, exactly the keys' rise. The glass
// step's top (13.7744) stands 0.0095 u (0.004 mm) under the face, so the next
// governor is the step, not the ring.
// §278 landing 6 LOWERED it, 11.586 → 11.367: the dial side came plate-ward by
// DIAL_RECLAIM, 0.58 u (0.220 mm), the band the detector left at the centre when
// it moved to its satellite, up to the release crank's cap over the feeler
// blade's stud (once the crank was re-sited to 324° and the silence rocker's
// bar re-stacked over its paddle). The front is the dial-hung works, so the
// cased assembly measures 11.3660 mm — the reclaim one for one; the back is
// untouched.
export const CASE_HEIGHT_MAX_MM = 11.367;
// TODO 159/197 — WHEN IS A WORLD MATRIX RIGID ENOUGH TO MEASURE A DISTANCE IN?
// One law for the two places that measure through a possibly stretched matrix:
// inspect.js's `rigidFrame` (every battery distance) and main.js's JMP_SITE
// (the jumper lifter bar, cut at unit length and stretched onto its span). A
// frame whose column norms are within ε of 1 and whose columns are within ε of
// orthogonal misreads a distance d by at most ~ε·d. No two points of the
// movement are farther apart than the case's diameter, 2 · CASE_WIDTH_MAX =
// 105.5 u, and every report prints four decimals, so ε = 1e-4 / 105.5 ≈ 9.5e-7
// keeps the worst misreading below what any report can show. A frame
// tolerance, not a clearance margin: CLEAR_MARGIN stays the only one.
export const RIGID_EPS = 1e-4 / (2 * CASE_WIDTH_MAX);
// Classify a column-major 4×4 (three.js `Matrix4.elements`): 'rigid' (use it
// as it stands), 'scale' (orthogonal columns, L = Q·diag(n): bake diag(n) into
// the geometry and measure through Q plus the translation) or 'linear' (a
// shear: bake the whole linear part, keep only the translation). Pure, so
// both callers read the same decision; each builds its own matrices from `n`.
export function rigidSplit(e) {
  const n0 = Math.hypot(e[0], e[1], e[2]), n1 = Math.hypot(e[4], e[5], e[6]), n2 = Math.hypot(e[8], e[9], e[10]);
  const c01 = Math.abs(e[0] * e[4] + e[1] * e[5] + e[2] * e[6]) / (n0 * n1);
  const c12 = Math.abs(e[4] * e[8] + e[5] * e[9] + e[6] * e[10]) / (n1 * n2);
  const c02 = Math.abs(e[0] * e[8] + e[1] * e[9] + e[2] * e[10]) / (n0 * n2);
  const orthogonal = c01 <= RIGID_EPS && c12 <= RIGID_EPS && c02 <= RIGID_EPS;
  const unit = Math.abs(n0 - 1) <= RIGID_EPS && Math.abs(n1 - 1) <= RIGID_EPS && Math.abs(n2 - 1) <= RIGID_EPS;
  return { kind: orthogonal ? (unit ? 'rigid' : 'scale') : 'linear', n: [n0, n1, n2] };
}
// Movement-to-case clearance and band wall: 1 mm each, the dress-watch
// practice for a hand-wound movement ring seat — enough for the case
// screws' bite and the movement ring's spring, not a micron more (the cap
// above is what makes this a budget: plateR + clear + wall must stay
// under it).
export const CASE_CLEAR = 1 / UNIT_MM;            // 2.64 units
export const CASE_BAND_T = 1 / UNIT_MM;           // 2.64 units
// Case screws (§186's movement clamps — Ø1.0/1.8 mm cheese heads). §3's
// six caseback screws used the same stock until §187 deleted them with the
// flange they threaded: the flange stood across §186's casing path
// (measured, probe-187-casing-path), and the back is a THREADED ring now —
// the owner's call, revisiting §3's screws-over-thread call once the
// screws' flange turned out to cost the assembly itself.
export const CASE_SCREW_SHAFT_D = 1.0 / UNIT_MM;  // Ø1.0 mm shaft
export const CASE_SCREW_HEAD_D = 1.8 / UNIT_MM;   // Ø1.8 mm head
// The gasket: 0.5 mm cord in a 0.2 mm groove in the middle's back face,
// standing 0.2 mm proud — squeezed to 0.4 mm, the usual 20% O-ring squeeze
// for a static face seal (by the §187 ring's seating face now; preload
// from its thread).
export const CASE_GASKET_D = 0.5 / UNIT_MM;
export const CASE_GASKET_SEAT = 0.4 / UNIT_MM;
// Crystal: 0.6 mm flat (owner: very aggressive on thickness — 0.6 mm is
// thin but stock sapphire/mineral), seated before the bezel traps it; hand
// to underside clearance 0.3 mm (the crystal plane itself is MEASURED from
// the tallest hand in main.js — a constant here would lie the moment a
// hand grows).
export const CASE_CRYSTAL_T = 0.6 / UNIT_MM;
export const CASE_CRYSTAL_CLEAR = 0.3 / UNIT_MM;
// Crown tube and alarm pusher: standard Ø2.0 mm tube bore for the winding
// stem, Ø1.2 mm for the pusher; the pusher sits flush — "discreet" is the
// owner's word for it.
export const CASE_TUBE_D = 2.0 / UNIT_MM;
export const CASE_PUSHER_D = 1.2 / UNIT_MM;
// Lug and spring-bar stock (§190, re-cut by §280). ONE declaration — the
// solid builder (geometry.js makeCase), the schematic line tier (main.js) and
// probe-lug-geom.mjs all consume these and `caseLugPlan` below; before §190
// the same numbers were hand-copied at all three sites, the recurring
// one-direction-written-twice defect with a longer fuse.
// §280 — the lug's WIDTH seen from the dial, the owner's pick (2026-10-15)
// off the priced ladder T × W: narrower than §190's 1.2 mm stamped plate,
// with the side height W then SOLVED from the strap load (caseLugPlan). It
// is a styling input in the strap width's own standing — the look is chosen,
// the section that carries it is derived.
export const CASE_LUG_T = 1.0 / UNIT_MM;
// §317 — a form case's straight ENDS run at least the lug pair's outboard reach (makeFormCase's `need`): the strap's
// interior span plus one lug, halved, plus half a lug, so the flat lugs weld to straight metal. One law for the
// build's fit (main.js FITTED_FLAT_MIN), the free outlines' tool and the probe that holds every strap's row to it.
export const fittedFlatMin = (strapMm) => (strapMm / UNIT_MM + CASE_LUG_T) / 2 + CASE_LUG_T / 2;
export const CASE_LUG_ROOT = 0.8 / UNIT_MM;   // embed into the band — the welded foot sinks into the wall it is fused to (a 0.3 mm first cut read as floating at screen scale)
// TODO 209 — the foot's depth is bounded by the wall it is welded INTO. The
// lugs stand ±(span + T)/2 off the pair axis, where the back band's bore has
// risen to the chord depth sqrt(R_BORE_BACK² − x²) — and it rises fastest at
// the lug's INBOARD face (the smaller |x|), so that corner is where a fixed
// embed breaks through first. Measured: CASE_LUG_ROOT alone left the corner
// 0.02 u inside the band and 0.09 u off the plate rim seated in that bore —
// a solder foot with no wall behind it, under CLEAR_MARGIN to the movement.
// The root therefore stands one sheet floor (STOCK_MIN_U, §50) of band metal
// outboard of the bore at that corner whenever the embed intent would
// sink it deeper. ONE law for the solid (geometry.js) and the line tier.
export const caseLugRootR = (off, rOut, rBore) => {
  const surfR = Math.sqrt(Math.max(rOut * rOut - off * off, 0));
  const xIn = Math.abs(off) - CASE_LUG_T / 2;
  const boreR = Math.sqrt(Math.max(rBore * rBore - xIn * xIn, 0));
  return Math.max(surfR - CASE_LUG_ROOT, boreR + STOCK_MIN_U);
};
export const CASE_SPRING_BAR_D = 1.5 / UNIT_MM; // Ø1.5 mm — the standard double-flanged spring bar for a 19–20 mm strap
// The wrap gap — owner spec 2026-09-01: at least 2.0 mm between case metal
// and the bar's surface everywhere on the wrap path, the thickness of strap
// that can wrap the bar (two-piece ends run 1.2–1.8 mm there; a one-piece/
// NATO doubles its layer). With CASE_LUG_INNER this is the strap's other
// purchase dimension: bought 20 mm wide, wrapped up to 2.0 mm thick.
export const CASE_STRAP_CLEAR = 2 / UNIT_MM;
// The bar's radial station DERIVES from the gap, so the 2.0 mm holds by
// construction — the shipped pre-§190 bar sat at band + 1.4 mm and left a
// 0.65 mm gap no strap passes.
export const CASE_BAR_REACH = CASE_STRAP_CLEAR + CASE_SPRING_BAR_D / 2;  // bar CENTRE past the band wall (2.75 mm)
// The lug tip derives from the BAR (pre-§190 the bar derived from the tip
// and stood 0.45 mm proud of it — metal no drilled lug presents). §280 drills
// the lug for the bar's TIP PIN, not its body, and the tip's wall is the
// tear-out the pin's load needs (CASE_LUG_TIP_WALL, below the clearance
// margin it depends on); the tip stands that wall beyond the hole.

// --- READING SIZE IS DERIVED FROM ACUITY (§158) -----------------------------
// A printed feature's size is not a taste question once you name the distance
// it is read from. These turn "how big should it be" into arithmetic, the way
// UNIT_MM above turns "how big is a unit" into arithmetic.
//
// The reference distance is the WRIST: a watch is read at arm's-bend, not at
// desk range. A raised wrist spans 300–400 mm, and every figure below is
// quoted at the band's FAR end (§293): a print sized at the middle (350 mm,
// §158's choice) is under its floor for every reader who holds the watch
// further than average, which is half of them, so "readable at a normal wrist
// distance" is a claim only the far end can make. Move this and the whole
// print re-solves, which is the point of it being one constant.
export const WRIST_BAND_MM = [300, 400];
export const WRIST_MM = WRIST_BAND_MM[1];
const ARCMIN_PER_RAD = 60 * 180 / Math.PI;             // 3437.75
export const arcminAt = (mm) => (mm / WRIST_MM) * ARCMIN_PER_RAD;
export const mmForArcmin = (a) => (a * WRIST_MM) / ARCMIN_PER_RAD;
// The three floors, in the eye's own units. 20/20 acuity resolves a 1 arcmin
// stroke, and a LETTER at that threshold stands 5 arcmin — that is the
// definition of the Snellen line, not a rounding of it. Identification at
// threshold is not reading, though: a numeral is read at a GLANCE at about
// 1.6× it, which is the floor a dial figure has to meet to be an instrument
// rather than a decoration.
export const RESOLVE_ARCMIN = 1;      // a gap smaller than this is not a gap
export const IDENTIFY_ARCMIN = 5;     // threshold: the character can be told apart
// Read without effort rather than merely resolved — the floor a dial figure
// has to meet to be an instrument. Written as the MULTIPLE it is (1.6× the
// threshold, = 8′) rather than as an 8 that would have to be re-justified if
// the threshold above were ever restated.
export const GLANCE_ARCMIN = IDENTIFY_ARCMIN * 1.6;
// A pointer is not read as a character, it is read as a POSITION, so its own
// floor is lower — but it must not be finer than the marks it indexes (that
// floor is the graduation's, asserted at the build site) and it must stay
// inside one division or it stops saying which one it is on.
export const POINTER_ARCMIN = 3;
// Cap height as a fraction of the em, for the sans the dial sets its figures
// in. Helvetica's is 0.717; every acuity figure above is a CAP height, and
// canvas takes an em, so the two are never the same number.
export const CAP_PER_EM = 0.717;
// The chain's CROSS-SECTION, from the same reference chain through UNIT_MM
// (real mm in each comment). Lives here with the pitch — the fusee cone's
// groove pitch and base seat consume the stack height long before the chain
// itself is built, and stock that sets the movement's scale should not be
// scattered as literals at its point of use.
export const CHAIN_PIN_LEN = 0.66;     // 0.250 mm — the joint's plate stack (4 leaves), = pin length
export const CHAIN_LEAF_GAP = 0.02;    // render shim between leaves: shows the rivet, avoids z-fighting
// One plate leaf. The real stack is 4 solid leaves of ~0.06 mm; drawn with
// the two shims per half-stack folded out: (0.66/2 − 2·0.02)/2 = 0.145 u
// (0.055 mm).
export const CHAIN_PLATE_T = (CHAIN_PIN_LEN / 2 - 2 * CHAIN_LEAF_GAP) / 2;
export const CHAIN_END_R_OUT = 0.66;   // outer plate half-width: 2·0.66 u = 0.50 mm real width
export const CHAIN_END_R_IN = 0.575;   // inner plate steps in by the same 0.87 the shipped chain drew
export const CHAIN_PIN_R = 0.27;       // rivet: 0.54 u dia = 0.29·pitch, the roller-chain proportion (0.20 mm)
// THE RIVETED JOINT (TODO 27 rows 2 and 3). The pin passes through four
// drilled leaves and is upset at each end; all three numbers below are that
// sentence made buildable.
//
// The joint's running fit. The inner pair TURNS on the pin — that is what a
// chain joint is — so its bore is one running clearance over the pin: 0.01 mm
// diametral, the shake a real watch pivot runs in its jewel, at this pin's
// 0.20 mm diameter. Half of it, radially:
export const CHAIN_RIVET_FIT = 0.005 / UNIT_MM;   // 0.013 u
// The head. Formed rivet heads run 1.5x the shank across, in this movement as
// in every other riveted thing; at the outer leaf's 0.66 half-width that
// leaves 0.255 u (0.097 mm) of plate around the recess, which is why the
// proportion is affordable here at all.
export const CHAIN_RIVET_HEAD_R = CHAIN_PIN_R * 1.5;   // 0.405 u — 0.31 mm across
// ...and the head is formed INSIDE the outer leaf, not proud of it. That is
// forced, not chosen: the fusee's groove land is 0.025 u over its 0.02 crest
// floor (FUSEE_LAND_W in main.js), which is 0.005 u of extra chain width the
// movement can afford — 0.0025 a side — and the drum's coils lie only 0.03
// apart (CHAIN_COIL_PITCH below). No head worth forming fits in that. A rivet
// that may
// not stand proud is countersunk: the outer leaf is counterbored at the head
// diameter and the pin upset into the recess, flush with the face. Depth
// splits the outer leaf in half, so the formed head and the land it bears on
// are the same thickness and neither is the joint's weaker member.
export const CHAIN_RIVET_HEAD_T = CHAIN_PLATE_T / 2;   // 0.072 u — 0.027 mm
// Successive coil turns on the drum lay one stack apart plus a lay gap so
// they never bind — the gap is the 0.03 the shipped 0.65-over-0.62 implied.
export const CHAIN_COIL_PITCH = CHAIN_PIN_LEN + 0.03;
// §50/TODO 12: the wheel-and-plate stock floor, in UNITS, so a thickness can
// be built to clear it rather than measured against it after the fact.
export const STOCK_MIN_U = 0.12 / UNIT_MM;             // 0.317 u
export const MODULE_MIN_U = (2 * STOCK_MIN_U) / Math.PI;     // a tooth's pitch-line thickness at the §50 floor (geared-geneva.js re-exports it)
// §54's slenderness ceiling, L/t. Lives HERE rather than in inspect.js so the
// GEOMETRY can be derived from the same number the CHECK enforces — a part
// sized against the check that measures it cannot drift away from it.
export const SLENDER_MAX = 30;
// What to BUILD to. Sizing a part at exactly `SLENDER_MAX` puts it on the
// boundary, where float rounding decides which side it lands — the beak tail
// came back at λ 30.0 and was still reported. That is `JMP_BIND_EPS`'s lesson
// in a new place: never build exactly to the limit a check compares against.
// 10% headroom, so a part that drifts slightly still passes and one that
// drifts a lot still fails.
export const SLENDER_TARGET = SLENDER_MAX * 0.9;      // 27
// §234 (TODO 145 group B, step 5) — A STAMPED LINK'S SECTION. The hack and
// reset links are flat stamped levers, not turned rods (the owner's call: a
// real caliber's hack lever and reset hammer ARE stampings, and a flat link is
// no body of revolution for `turning` to judge). Two numbers, two constraints:
//   · THICKNESS is the sheet, and the sheet is §50's floor because the low
//     corridor allows nothing thicker — main.js derives the two planes from
//     the tail bar and the great wheel and asserts the stack; measured, two
//     links with a margin between them would want T ≤ 0.247 u, under the
//     floor, so they are cut AT it and stand 0.045 apart where they cross.
//   · The link is NECKED, as a stamped lever is: a narrow BODY and a round
//     EYE at each end. The eye is the PIN's — a link's end wraps the pin it
//     rides with a wall of stock either side, so its diameter is 2 · (pin
//     radius + the running fit + §50's floor); both links ride the setting
//     lever's post family. The body is the BLANKING floor: a feature narrower
//     than twice the sheet tears or curls in the die (sheet-metal blanking
//     practice's ≈ 2t minimum), so the body is at least 2 · LINK_T_U — and
//     main.js holds it above a SECTION floor too, no weaker in the bend's
//     plane than the ⌀0.7 rod it replaces (0.765 u governs). The load-derived
//     floors sit under that and are ASSERTED beside each row in main.js rather
//     than built to: the bend's moment acts in the strip's plane (Z = T·W²/6,
//     held under the one steel's yield at ELBOW_E_MAX), and the weak axis
//     W·T³/12 is a straight strut's Euler axis, held under the detent ceiling.
// MEASURED AND REFUSED FIRST, TWICE. §54's ceiling applied in plan over the
// chord (W = chord / SLENDER_TARGET, the rule §229 gave the alarm link's
// beak) cut the hack link 2.45 u wide — a ROD's rule: a strip bends about its
// thin axis, which no width answers and the Euler assert already holds. Then
// one blank at the eye's width (1.633 u) for the whole length: with the
// third arbor's staff in the corridor table (main.js, §234) no station about
// the balance routes a hack link wider than ≈ 1.0 u, so a full-width blank
// fails at P3 where a necked one — the body 0.633 u between the eyes — passes
// the same corridor the ⌀0.7 tube did, with the eyes standing where the tube's
// ends already stood, on their pins.
export const LINK_T_U = STOCK_MIN_U;
export const LINK_BODY_W_U = 2 * STOCK_MIN_U;                                            // 0.633 u — the blanking floor, ≈ 2t
export const linkEyeDiaForPin = (pinR_u, fit_u) => 2 * (pinR_u + fit_u + STOCK_MIN_U);   // fit_u: the movement's one running fit, PIVOT_BORE_CLEAR (above) — passed, not re-declared
// An OVERHANG past the last bearing bends like a cantilever, and §54 charges
// it a length multiplier for that — ∛(48/3), the ratio of a midspan-loaded
// simple beam's stiffness to a tip-loaded cantilever's, taken into LAMBDA
// space. The full derivation, and why it is a bending measure rather than
// buckling's K, is written at checkSlenderness in inspect.js, which is where
// a reader of the CHECK meets it. It lives here because it is not only the
// check's: anything SIZED against §54's ceiling has to size against what §54
// actually measures, and §36's applied arbors do (see routeApplySolve).
export const SLENDER_OVERHANG_K = Math.cbrt(48 / 3);   // 2.5198
// §233's TURNING ceiling, L/D — the OTHER slenderness, and the pair above does
// not imply it. §54's λ asks whether a member bends IN SERVICE, over the free
// span between its bearings; this asks whether it bends UNDER THE TOOL, over
// the whole bar standing out of the chuck. A member can pass one and fail the
// other by a factor of four, and §232's lay shaft does: λ 27, L/D 104.
//
// The constraint is the cut itself. A turning tool pushes SIDEWAYS on the
// work, so a slender bar deflects away from it — the cut comes out tapered,
// then it chatters, then the finish tears. The practical limits are the ones
// every machining reference gives: L/D 10 with the far end unsupported, L/D 20
// with a follower rest or between centres. Past that a bar is not turned at
// all; it is ground, or it is drawn wire.
//
// THE GATE IS THE SUPPORTED LIMIT, not the unsupported one, because supporting
// the work is a choice the shop makes and the geometry cannot express. 10 is
// REPORTED beside it as "this one needs a rest", which is a cost, not a
// refusal.
export const TURN_LD_MAX = 20;
export const TURN_LD_UNSUPPORTED = 10;
// What to BUILD to, on SLENDER_TARGET's reasoning exactly: sizing to the
// boundary lets float rounding pick the side. Same 10% headroom, same reason.
export const TURN_LD_TARGET = TURN_LD_MAX * 0.9;       // 18
// FLAT-SPRING stock. §50's spring floor is 0.03 mm and its own basis says why
// that is a floor and not a target: "real hairsprings run 0.02-0.04 mm; flat
// springs THICKER". A click detent or a feeler return is a flat blade, not a
// hairspring, so it is sized at 0.05 mm — the low end of real flat-spring
// stock, clearing the floor on merit rather than grazing it.
export const SPRING_FLAT_U = 0.05 / UNIT_MM;          // 0.132 u
// §50's SPRING floor itself, in units, beside the wheel and pivot floors for
// the same reason: a ribbon should be CUT against it, not measured against it
// afterwards. Flat blades take SPRING_FLAT_U above; a SPIRAL is the other form
// the floor's own basis names ("real hairsprings run 0.02-0.04 mm"), and TODO
// 194's follower return spiral is the first one outside the oscillator.
export const SPRING_MIN_U = 0.03 / UNIT_MM;           // 0.079 u
// §50's PIVOT floor, in units, beside the wheel floor for the same reason:
// pin and post stock should be CUT to it, not measured against it afterwards.
// Basis is the check's own — "real train pivots run 0.07-0.12 mm".
export const PIVOT_MIN_U = 0.07 / UNIT_MM;            // 0.185 u
// A ROUND BAR'S RADIUS, so that its FLATS carry a thickness floor.
//
// §50's census reads the TESSELLATED stock: a bar drawn with `n` radial
// segments is an n-gon, and its geometry-local box measures the flats
// (2·r·cos(π/n)), not the circumcircle. That is a deliberate reading, not a
// ruler bug — the mesh is what every other instrument collides against too —
// so a bar that must clear a floor has to clear it ACROSS THE FLATS. At the
// n = 10 this movement's posts and pins are drawn with, the difference is
// 4.9%: a nominal ⌀ 0.12 mm bar measures 0.114 and lands in the debt.
//
// `ALARM_A_PIN_R` was the first constant derived this way (§45's tail pin,
// against the pivot floor) and wrote the rule out longhand; this is that
// derivation named once so the next bar does not re-litigate it.
export const flatsR = (thicknessU, segments) => (thicknessU / 2) / Math.cos(Math.PI / segments);
export const STOCK_MIN_R10 = flatsR(STOCK_MIN_U, 10);  // 0.167 u — ⌀ 0.12 mm across the flats

export const CLEAR_MARGIN = 0.15; // ONE structural margin — shared by the plate
                                  // z-stack and the hack solvers, and by
                                  // the balance plane derivation itself.

// --- §280 — THE LUG, SIZED BY ITS LOAD AND CUT AS ONE OUTLINE ---------------
// Every number below is either the owner's (the strap's 20 mm, the lug's
// T, the load and yield picked off the priced ladder) or derived from them.
//
// THE LOAD. ISO 6425's strap-attachment force, 200 N on the bar — a DIVER'S
// standard and the only published strap load found; a dress alarm watch is
// bound by none, so it is the conservative figure, chosen by the owner
// (2026-10-15) over a dress-watch 100 N. The bar is a beam between the pair:
// each lug reacts half.
export const CASE_STRAP_PULL_N = 200;
export const CASE_LUG_LOAD_N = CASE_STRAP_PULL_N / 2;
// THE YIELD. ANNEALED whatever the bar stock was: the weld anneals the root,
// which is where the moment peaks. 316L carries a band, the repo's rule for a
// figure the movement cannot measure: ASTM A240's guaranteed minimum and the
// handbook typical. The owner sized steel to the TYPICAL (2026-10-15), so the
// strap load holds elastically on a representative lug, not on the worst heat
// the standard permits; the record names the minimum's margin.
export const CASE_STEEL_SIGMA_Y_BAND = Object.freeze({
  low: 170e6, typical: 290e6,
  why: '316L annealed: ASTM A240 Rp0.2 min 170 MPa; typical 290 MPa (handbook, annealed plate/bar)',
});
// TODO 262 — ONE LUG FOR EVERY ALLOY THE CASE IS CUT FROM. §203's alloy pick is
// a FINISH (aesthetics.json, live, share-safe: `aestheticsShareSafe` holds that
// no finish moves geometry), so the lug cannot be re-solved per alloy; it is
// sized to the WEAKEST annealed yield among ALLOY_STOCK's stocks, and is then
// true for whichever the owner picks. Keyed by STOCK key (asserted against
// ALLOY_STOCK below its declaration). The precious rows are PROVISIONAL: the
// suppliers' technical sheets could not be read from the build environment,
// only quoted, and none states an annealed Rp0.2 for these exact alloys —
// each row says what it is instead, and a measured sheet replaces it with no
// code change. `design` is the figure the lug is sized against.
export const CASE_ALLOY_SIGMA_Y = Object.freeze({
  steel: { design: CASE_STEEL_SIGMA_Y_BAND.typical, low: CASE_STEEL_SIGMA_Y_BAND.low, why: CASE_STEEL_SIGMA_Y_BAND.why },
  // 750 3N yellow: master-alloy technical sheets quote Rp0.2 269–330 MPa, one
  // (276 MPa) beside its annealed 160 HV. The low end, unconfirmed as annealed.
  gold18k: { design: 269e6, provisional: true,
    why: '750 yellow: master-alloy technical sheets quote Rp0.2 269–330 MPa (one 276 MPa at 160 HV annealed); the low end, provisional' },
  // 750 palladium-white: no Rp0.2 found for an 18K Pd white of ordinary Pd
  // content; annealed hardness 140 HV (a supplier's figure; LeachGarner's
  // US9738951B1 gives 120–155 HV). Scaled from the yellow sheet's pair, yield
  // proportional to hardness within one alloy family (Tabor): an ESTIMATE.
  whiteGold18k: { design: 276e6 * 140 / 160, provisional: true,
    why: '750 palladium-white: no annealed Rp0.2 found; 140 HV annealed scaled from 750 yellow\'s 276 MPa at 160 HV (yield ∝ hardness), an estimate' },
  // Pt950Ru: annealed 120–130 HV (Stuller / Johnson Matthey); the one yield
  // found is 32.6 ksi AS-CAST (Techform), the page's alloy attribution unclear.
  platinum950: { design: 32.6 * 6.894757e6, provisional: true,
    why: 'Pt950: 32.6 ksi as-cast yield (Techform, attribution unclear); annealed 120–130 HV; no annealed Rp0.2 found' },
});
export const CASE_LUG_YIELD_GOVERNS = Object.keys(CASE_ALLOY_SIGMA_Y)
  .reduce((a, k) => (CASE_ALLOY_SIGMA_Y[k].design < CASE_ALLOY_SIGMA_Y[a].design ? k : a));
export const CASE_LUG_SIGMA_Y_PA = CASE_ALLOY_SIGMA_Y[CASE_LUG_YIELD_GOVERNS].design;
export const CASE_LUG_TAU_Y_PA = CASE_LUG_SIGMA_Y_PA / Math.sqrt(3);   // von Mises, SPRING_TAU_Y_PA's rule
// THE BAR'S TIP. A Ø1.5 mm double-flange spring bar (CASE_SPRING_BAR_D)
// carries Ø0.8 mm tip pins — the catalogue figure for that body. The lug is
// DRILLED THROUGH for the pin (the drilled-lug idiom: the bar is removed from
// outside), the hole one CLEAR_MARGIN each side of the pin, the repo's one
// clearance. §190 sized the lug's walls round the bar's 1.5 mm BODY, which no
// drilled lug carries.
export const CASE_SPRING_BAR_TIP_D = 0.8 / UNIT_MM;
export const CASE_LUG_HOLE_D = CASE_SPRING_BAR_TIP_D + 2 * CLEAR_MARGIN;
// THE EDGE BREAK. Every edge of the lug is rounded to this radius — the
// owner's "no sharp angles", and the one finish number here (P4). It is
// PRICED where it costs: the section modulus is the rounded section's own,
// and the tear-out takes the shear planes as the thickness less both breaks.
export const CASE_LUG_EDGE_R = 0.15 / UNIT_MM;
const U_M = UNIT_MM * 1e-3;                                         // metres per unit, for the stress rows
// THE TIP WALL is the tear-out: the pin drags a plug of wall out through two
// shear planes, each e long and (T − 2·edge) thick, so
//   e = F / (2 · τ_y · (T − 2·edge)),
// floored at §50's sheet floor. The tip stands e beyond the hole.
export const CASE_LUG_TIP_WALL = Math.max(STOCK_MIN_U,
  CASE_LUG_LOAD_N / (2 * CASE_LUG_TAU_Y_PA * (CASE_LUG_T - 2 * CASE_LUG_EDGE_R) * U_M) / U_M);
export const CASE_LUG_REACH = CASE_BAR_REACH + CASE_LUG_HOLE_D / 2 + CASE_LUG_TIP_WALL; // lug TIP past the band wall (tips-across = body Ø + 2×this)

// The section modulus of a T-wide, W-deep section with every corner rounded
// to rc, bending about the axis across T — integrated, because a closed form
// for the rounded corners is one more place to drop a term.
export const caseLugSectionZ = (T, W, rc) => {
  const N = 2000, h = W / N, yc = W / 2 - rc;
  let I = 0;
  for (let i = 0; i < N; i++) {
    const y = -W / 2 + (i + 0.5) * h, dy = Math.abs(y) - yc;
    const b = dy > 0 ? T - 2 * (rc - Math.sqrt(Math.max(rc * rc - dy * dy, 0))) : T;
    I += b * y * y * h;
  }
  return I / (W / 2);
};

// caseLugPlan — the lug's SIDE PROFILE in its own (u, z) plane: u along the
// pair axis outward from the case centre, z the world's (the dial is −z, the
// wrist +z). The solid extrudes it CASE_LUG_T across the strap with every edge
// rounded (makeRoundedSlab); the line tier draws the same outline; the probe
// reads the metal against it. Every quantity is solved here, once:
//   · THE BAR stands where §190 put it radially (CASE_BAR_REACH past the
//     band wall) and DROPS toward the wrist until the lug's lowest metal is
//     flush with the back plane (zBack) — the §261 ratchet measures the case
//     WITH its lugs, so a lug below the back would make the watch deeper. The
//     band wall stays the governing metal for the wrap gap while the bar's
//     centre is at or above the band's back edge (zWallHi); asserted.
//   · THE SECTION's height W is the lightest that carries CASE_LUG_LOAD_N at
//     CASE_LUG_SIGMA_Y_PA (TODO 262: the weakest alloy the case may be cut
//     from). The critical section is where the lug leaves the band at its
//     OUTBOARD face (surfOut — the band is a cylinder, so across the lug's
//     width it meets the wall at two depths; the outboard one is the first,
//     which makes the arm the longest). The strap pulls anywhere from radially
//     out to straight down at the wrist (it wraps the wrist under the case and
//     cannot pull through it), so the worst arm is the larger of the bar's u
//     and z offsets from that section.
//   · THE WELD: concave fillets where both edges meet the band, radius
//     surfIn − surfOut — the band's own sag across the lug's width — so the
//     fillet's foot lands on the wall at the outboard face and is buried at
//     the inboard one, and the first section wholly clear of the band is the
//     fillet's toe.
//   · THE ROOT LEAVES THE BAND LEVEL (TODO 262). §280 sloped it, and a sloped
//     root's footprint on the wall is W/cos α plus a long fillet in its acute
//     corner: at platinum's yield that overran the band's 7.2 mm wall at any
//     lug width. A level root's footprint is W plus two fillets. It stands as
//     far toward the wrist as the wall carries it, one §50 sheet floor of band
//     metal beyond its lower foot — the shallowest drop, so the gentlest bend.
//   · THE PATH: level from the wall to the fillets' toes, then an S — one arc
//     down, a straight at slope α, one arc back level at the end's centre. The
//     curve is CUT, not bent (a forged and machined lug carries no forming
//     strain), so its one limit is geometric, and it is set by the outline's
//     own concave radius: each arc's INSIDE edge is the weld fillet's radius,
//     so every concave corner on the lug is one radius (R = W/2 + rf).
//   · THE END is a full round of radius W/2, centred so it stands
//     CASE_LUG_TIP_WALL beyond the hole: lug-to-lug is the tip, and the tip
//     is the hole plus the tear-out.
//   · THE EMBED: inboard of the wall the outline is closed at caseLugRootR,
//     the welded foot sunk into the band (TODO 209's rule kept).
// Returns the outline (closed, no repeated end point), the hole, the bar,
// and every row the instruments hold; `warn` lists any law that failed.
//   · `flat` (§307, the form case): the lug is welded to a FLAT end wall at
//     distance rOut from the pair axis's origin, not to a cylinder — so both
//     faces meet the wall at the same depth (surfOut = surfIn = rOut, no sag,
//     no fillet) and the embedded root reads the flat wall's own depths
//     (rOut − CASE_LUG_ROOT, floored at the bore plus one sheet floor, TODO
//     209's rule without the chord). The default path is unchanged.
//   · `wall` (TODO 303, the form case): the end wall's MEASURED depths at the lug's two faces, { out, in } along the
//     pair axis (the outer shape's own exit there), for an end that is not flat across the strap — the cushion's
//     superellipse falls 1.4–1.5 u across it, and a lug welded to the plane at the centreline stood that far proud of
//     the wall at its outboard face. `rOut` stays the centreline's, so the bar's station (uBar) is unchanged and the
//     arm the section is solved on is the true one, surfOut to the bar. The form case passes the outboard depth for
//     both (a level root on the deepest wall under the lug, buried where the end stands higher).
export function caseLugPlan({ rOut, rBore, off, zWallLo, zWallHi, zBack, arcSegs = 16, flat = false, wall = null }) {
  const warn = [];
  const T = CASE_LUG_T, rc = CASE_LUG_EDGE_R, F = CASE_LUG_LOAD_N;
  const a = Math.abs(off);
  const surfOut = wall ? wall.out : flat ? rOut : Math.sqrt(rOut * rOut - Math.pow(a + T / 2, 2));
  const surfIn = wall ? wall.in : flat ? rOut : Math.sqrt(rOut * rOut - Math.pow(a - T / 2, 2));
  if (wall && !(surfIn >= surfOut - 1e-12))
    warn.push(`the wall stands ${(surfOut - surfIn).toFixed(4)} nearer at the lug's inboard face than its outboard one — the fillets are cut for an end that falls outward`);
  const uBar = rOut + CASE_BAR_REACH, uTip = rOut + CASE_LUG_REACH;
  const armU = uBar - surfOut;
  const sigmaAt = (W, arm) => F * arm * U_M / (caseLugSectionZ(T, W, rc) * Math.pow(U_M, 3));
  // The lightest W whose root stress is the yield — bisection, monotone in W.
  let lo = 2 * rc + CASE_LUG_HOLE_D, hi = 40 / UNIT_MM;
  if (sigmaAt(lo, armU) <= CASE_LUG_SIGMA_Y_PA) hi = lo;
  for (let i = 0; i < 200 && hi - lo > 1e-12; i++) {
    const m = (lo + hi) / 2;
    if (sigmaAt(m, armU) > CASE_LUG_SIGMA_Y_PA) lo = m; else hi = m;
  }
  const W = hi;
  const rf = surfIn - surfOut;
  const R = W / 2 + rf;                                               // every concave corner one radius
  const zB = zBack - W / 2;
  if (!(zB <= zWallHi))
    warn.push(`bar centre ${zB.toFixed(4)} below the band's back edge ${zWallHi.toFixed(4)} — the wrap gap would be governed by the corner, which the bar's station does not solve`);
  const uC = uTip - W / 2;
  if (!(uBar + CASE_LUG_HOLE_D / 2 <= uC + W / 2 - CASE_LUG_TIP_WALL + 1e-9))
    warn.push('the hole does not keep its tip wall inside the end round');
  // The root: level, its lower foot one sheet floor inside the wall's back edge.
  const zR = Math.min(zB, zWallHi - STOCK_MIN_U - rf - W / 2);
  const footTopZ = zR - W / 2 - rf, footBotZ = zR + W / 2 + rf;
  const footMargin = Math.min(footTopZ - zWallLo, zWallHi - footBotZ);
  if (!(footTopZ >= zWallLo + STOCK_MIN_U - 1e-9))
    warn.push(`the weld's upper foot stands ${(zWallLo + STOCK_MIN_U - footTopZ).toFixed(4)} past the band's wall`);
  // The S: from A (the fillets' toes, level) two arcs of radius R and a
  // straight between, ending level at (uC, zB).
  const uA = surfOut + rf, L = uC - uA, dz = zB - zR;
  const dropAt = (al) => 2 * R * (1 - Math.cos(al)) + (L - 2 * R * Math.sin(al)) * Math.tan(al);
  const alMax = Math.asin(Math.min(1, L / (2 * R)));
  let al = 0;
  if (dz > 1e-12) {
    if (dz >= dropAt(alMax)) { warn.push(`a drop of ${dz.toFixed(3)} exceeds the ${dropAt(alMax).toFixed(3)} an S of radius ${R.toFixed(3)} can make in ${L.toFixed(3)}`); al = alMax; }
    else { let l = 0, h = alMax; for (let i = 0; i < 200; i++) { const m = (l + h) / 2; if (dropAt(m) < dz) l = m; else h = m; } al = (l + h) / 2; }
  }
  const s1 = (L - 2 * R * Math.sin(al)) / Math.cos(al);
  // The centreline, sampled with its heading.
  const path = [];
  const C1 = [uA, zR + R];
  for (let i = 0; i <= arcSegs; i++) { const ph = al * i / arcSegs; path.push({ p: [C1[0] + R * Math.sin(ph), C1[1] - R * Math.cos(ph)], ph }); }
  const B = path[path.length - 1].p;
  const Cc = [B[0] + s1 * Math.cos(al), B[1] + s1 * Math.sin(al)];
  const C2 = [Cc[0] + R * Math.sin(al), Cc[1] - R * Math.cos(al)];
  for (let i = 0; i <= arcSegs; i++) { const ph = al * (1 - i / arcSegs); path.push({ p: [C2[0] - R * Math.sin(ph), C2[1] + R * Math.cos(ph)], ph }); }
  const end = path[path.length - 1].p;
  if (!(Math.hypot(end[0] - uC, end[1] - zB) < 1e-6)) warn.push(`the S ends ${Math.hypot(end[0] - uC, end[1] - zB).toExponential(2)} off the end's centre`);
  const edge = (side) => path.map(({ p, ph }) => [p[0] + side * -Math.sin(ph) * W / 2, p[1] + side * Math.cos(ph) * W / 2]);
  const top = edge(-1), bot = edge(1);
  // Build the outline.
  const out = [];
  const push = (q) => { const r = out[out.length - 1]; if (!r || Math.hypot(r[0] - q[0], r[1] - q[1]) > 1e-9) out.push(q); };
  const arc = (c, r, a0, a1, segs) => { for (let i = 0; i <= segs; i++) { const th = a0 + (a1 - a0) * i / segs; push([c[0] + r * Math.cos(th), c[1] + r * Math.sin(th)]); } };
  const rootU = flat ? Math.max(surfOut - CASE_LUG_ROOT, rBore + STOCK_MIN_U) : caseLugRootR(a, rOut, rBore);   // TODO 303: under a measured wall, its outboard face's depth (= rOut on a flat end)
  push([rootU, footBotZ]); push([rootU, footTopZ]); push([surfOut, footTopZ]);
  arc([surfOut + rf, footTopZ], rf, Math.PI, Math.PI / 2, arcSegs);            // upper weld fillet, foot to toe
  for (const q of top) push(q);                                                 // upper edge along the S
  arc([uC, zB], W / 2, -Math.PI / 2, Math.PI / 2, 2 * arcSegs);                // the end round, top → tip → bottom
  for (let i = bot.length - 1; i >= 0; i--) push(bot[i]);                       // lower edge back along the S
  arc([surfOut + rf, footBotZ], rf, -Math.PI / 2, -Math.PI, arcSegs);          // lower weld fillet, toe to foot
  push([surfOut, footBotZ]);
  if (Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-9) out.pop();
  // The rows the instruments hold.
  const sigma = sigmaAt(W, Math.max(armU, dz));
  const tearTau = F / (2 * CASE_LUG_TIP_WALL * (T - 2 * rc) * U_M * U_M);
  const bearing = F / (CASE_SPRING_BAR_TIP_D * T * U_M * U_M);
  let zMax = -Infinity; for (const q of out) zMax = Math.max(zMax, q[1]);
  if (!(dz <= armU)) warn.push(`the drop ${dz.toFixed(3)} outgrew the radial arm ${armU.toFixed(3)} — the section was solved on the wrong arm`);
  if (!(bearing <= CASE_LUG_SIGMA_Y_PA)) warn.push(`the tip pin bears ${(bearing / 1e6).toFixed(1)} MPa on its hole, over the yield`);
  return {
    W, T, R, rf, alpha: al, zR, zB, footTopZ, uBar, uTip, uC, surfOut, surfIn, rootU,
    outline: out, hole: { u: uBar, z: zB, r: CASE_LUG_HOLE_D / 2 },
    rows: {
      armU, drop: dz, sigma, sigmaY: CASE_LUG_SIGMA_Y_PA, governs: CASE_LUG_YIELD_GOVERNS,
      alloys: Object.fromEntries(Object.entries(CASE_ALLOY_SIGMA_Y).map(([k, r]) => [k, { design: r.design, provisional: !!r.provisional, ratio: sigma / r.design }])),
      sigmaYLow: CASE_STEEL_SIGMA_Y_BAND.low,
      tearTau, tauY: CASE_LUG_TAU_Y_PA, bearing, lowest: zMax, zBack, footMargin,
    },
    warn,
  };
}
// A working contact's tolerance: the tessellation-sag scale the finish
// already accepts as invisible (geometry.js RADIAL_SEGS: silhouette sagitta
// ≈ 0.03 at the largest radii). A truthfully modelled contact can miss exact
// touch by tri-tri slack of that order, and no more. It is the inspector's
// (the selector budgets and alarmHandoffs read it, inspect.js re-exports it),
// declared here since TODO 226 step 3b because the build reads it too: the
// fork notch's SHAKE is this tolerance. A slot closed to its pin is a working
// contact on either wall, and a play smaller than the slack a contact may miss
// touch by could not be told from none.
export const HANDOFF_TRACK_TOL = 0.03;
// The running fit every plate bearing is cut to — a real pivot's side-shake.
// Declared here since TODO 168 (it was main.js's): geometry.js cuts every
// makeGear/makePinion bore against it too, spending at most HALF of it on
// chord sag (`borePath`), so the fit and the tessellation cannot drift apart.
export const PIVOT_BORE_CLEAR = 0.05;
// §120 / TODO 254 — ENDSHAKE, the axial half of the same fit. DERIVED, not
// chosen: the bench sets a wheel's endshake at about its SIDE-SHAKE, and
// side-shake is measured across the bore, the diametral play, twice the radial
// fit the bore is cut to. So the endshake IS 2·PIVOT_BORE_CLEAR, 0.1 u =
// 0.038 mm, inside the 0.02–0.04 mm band a train wheel is set to. One fit, read
// the two ways a bench reads it. §120 cut it between the alarm governor's
// collars (main.js, ALARM_GOV_END_SHAKE); TODO 254 cuts it between the balance
// staff's two ENDSTONES. It is a running play, like the fit it is read from,
// not a second clearance margin: what keeps unrelated metal apart is still
// CLEAR_MARGIN alone.
export const END_SHAKE = 2 * PIVOT_BORE_CLEAR;

// §77 — the zero-area floor, DERIVED (rule 1): tools/probe-77-threshold.mjs
// histograms every inspected triangle's geometry-local area; the defective
// population (absarc seam twins, earcut hole-bridge slivers) tops out in the
// 1e-15 decade and the smallest INTENDED triangles start at 1e-10, a
// four-decade empty band. 1e-12 sits two decades from each bound; re-run the
// probe before moving it. It lives here (not in inspect.js, which re-exports
// it) because the build's own solves need it too — TODO 180: JMP_SITE read a
// false contact off exactly such a sliver.
export const ZERO_AREA_MAX = 1e-12;

// §137 — THE ONE STEEL, and the one cantilever law, for force arithmetic.
// Every force figure in the repo is first-order solid-steel beam arithmetic
// (TODO 16's own caveat: the absolute numbers carry maybe a factor of two;
// the RATIOS are what conclusions rest on). Before §137 the modulus lived as
// two private copies (inspect.js's slenderness report and main.js's
// oscillator solve) that could only drift apart; this is that number named
// once, with both prior sites re-sourced as consumers.
export const STEEL_E_PA = 200e9;  // Pa — carbon/spring steel Young's modulus (§56's value)
// TODO 144 — THE ONE FRICTION COEFFICIENT for steel sliding on steel, named.
// It was already load-bearing before it had a name: sawCouplingSpec below has
// stood its friction cone on `mu = 0.2` since TODO 50, so a second copy written
// at the alarm disc's track would be the recurring defect (one number, two
// sites) with a coefficient. A dry-to-lightly-oiled steel pair — conservative
// for a DRAG (a well-oiled pin reads lower) and the honest value for a HOLD (a
// friction spring is not oiled), which is why one number serves both sides of
// the hold budget rather than a flattering pair.
export const MU_STEEL = 0.2;
// §164 — the other two numbers a SPRING needs, beside the one modulus. Both
// were about to be written a second time inside main.js: the yield was already
// there as a bare 800e6 inside SPRING_STRAIN_MAX, and a shear modulus was about
// to appear for the pusher's return coil. §137's rule ("the one steel, named
// once") applies to a material's other properties too, so they live here.
export const STEEL_NU = 0.30;                     // Poisson's ratio — carbon steel
export const STEEL_G_PA = STEEL_E_PA / (2 * (1 + STEEL_NU));   // 76.9 GPa
// Hardened carbon spring band, the stress a blade or a coil may work to and
// come back from. TODO 63 was filed precisely because `switchClickSpring`
// exceeded it — and §173 closed that by deleting the part: the sautoir that
// replaced it SOLVES its free length from this number rather than being
// measured against it afterwards, which is the direction a limit should be
// used in.
export const SPRING_SIGMA_Y_PA = 800e6;
// Shear yield by von Mises — what a COIL is limited by, where a blade is
// limited by SPRING_SIGMA_Y_PA directly. One yield, two loadings.
export const SPRING_TAU_Y_PA = SPRING_SIGMA_Y_PA / Math.sqrt(3);
// §269 — THE STOCKS: density, modulus, Poisson's ratio, keyed by the METAL a
// part is cut from rather than by its finish (three nickel finishes are one
// nickel-silver plate stock; the case's four alloys are four stocks). Until
// §269 materials.js said density "is NOT modelled and must not be claimed
// anywhere"; the gong's structure-borne path claims it, because the foot's
// force is answered by the whole watch's MASS and a platinum case rings
// quieter through that path than a steel one by exactly the ratio here. The
// mass tally reads `rho`; the receiver's first-mode REPORTS read `E` and `nu`
// for the plate, the band and the back glass. Handbook figures, a
// representative grade named on each row — the levels they enter are
// reports, the mass as 1/M, so a grade a workshop would dispute moves a
// figure by a fraction of a decibel; a grade NOBODY would accept (brass at
// steel's modulus) would move it by whole ones, which is why the row names
// its source. materials.js's `stockKeyOf` maps each material here.
// §336 — THE PLATE METAL'S YIELD, which no member asked for until a cock had
// to carry the fusee: the frame's nickel silver (STOCK.nickelSilver, CuNi18Zn20
// / CDA C75200). A BAND over the alloy's published tempers, never one number —
// FRICTION's rule for what the movement cannot measure — and a member is held to
// its LOW end, the annealed temper, because nothing specifies the cock's stock as
// work-hardened.
//
// THE SOURCES (checked 2026-11-06; the primary tables, ASTM B122/B151 for the US
// tempers and EN 1652 for the European grades, are paywalled and NOT read, so the
// band rests on secondary sheets that agree with each other, not on a standard):
//   · the LOW end, 172 MPa (25 ksi, the annealed temper), is the lower bound of
//     the published yield range for C75200, 172–621 MPa across tempers (Alfa
//     Chemistry, "Cupronickel (with Zn) C75200");
//   · EN 1652's softest CuNi18Zn20 strip grade, R380, and R450 both quote
//     Rp0.2 250 MPa (Gnee Steel's CW409J sheet; an Industrial Manufacturing
//     materials page for R380): so the low end is conservative by about 30%
//     against the European annealed grade, the side a floor should err on;
//   · Fisk Alloy's C752 datasheet gives TENSILE only, by temper: annealed 53–63
//     ksi (365–434 MPa), half hard H02 66–80 ksi rolled flat, 83–97 ksi wire. An
//     annealed yield of 172–250 MPa under a 365 MPa tensile is the ordinary ratio
//     for an annealed copper alloy, and nothing contradicts the low end;
//   · the HIGH end, 510 MPa at half hard, is NOT confirmed by any source read
//     (the published range runs to 621 MPa at the hardest tempers); no member
//     reads it, so it only describes the band.
// The members it sizes scale as σ^(−1/2) (the cock's arm) and σ^(−1/3) (its leg
// and post): at R380's 250 MPa they would come out 17% and 12% smaller.
export const NICKEL_SILVER_SIGMA_Y_BAND = Object.freeze({
  low: 172e6, high: 510e6,
  why: 'CuNi18Zn20 (CDA C75200): annealed ≈ 172 MPa (the published range\'s low end; EN 1652 R380 quotes Rp0.2 250) to half hard ≈ 510 MPa (unconfirmed); the low end governs',
});
export const NICKEL_SILVER_SIGMA_Y_PA = NICKEL_SILVER_SIGMA_Y_BAND.low;
export const STOCK = Object.freeze({
  steel:        { rho: 7850,  E: STEEL_E_PA, nu: STEEL_NU, why: 'carbon/spring steel — §56\'s density, §137\'s modulus' },
  brass:        { rho: 8500,  E: 100e9, nu: 0.34, why: 'CuZn37 wrought brass (CDA C27400): 8400–8730 kg/m³, E 97–110 GPa' },
  nickelSilver: { rho: 8730,  E: 125e9, nu: 0.34, why: 'CuNi18Zn20 (CDA C75200), the German silver a Glashütte plate is cut from under its nickel finish' },
  gold18k:      { rho: 15500, E: 80e9,  nu: 0.42, why: '18K yellow gold, 3N (75 Au / 12.5 Ag / 12.5 Cu by mass)' },
  whiteGold18k: { rho: 14700, E: 95e9,  nu: 0.42, why: '18K white gold, palladium-white (its rhodium plate is a finish)' },
  platinum950:  { rho: 20700, E: 170e9, nu: 0.39, why: 'Pt950Ru; pure platinum is 21450 — the alloy, not the element, is what a case is cut from' },
  corundum:     { rho: 3980,  E: 345e9, nu: 0.29, why: 'Al₂O₃ — sapphire (the dial, both crystals) and ruby (the jewels) are one stock' },
  nylon:        { rho: 1140,  E: 2.5e9, nu: 0.40, why: 'PA 6.6 — the gaskets' },
  silver:       { rho: 10490, E: 83e9,  nu: 0.37, why: 'fine silver — the silvered dial face and its rings' },
});
// Which STOCK the case exterior's alloy pick is cut from (§203's ALLOY_COLORS
// keys): the colour table lives with the materials, the metal here.
export const ALLOY_STOCK = Object.freeze({ steel: 'steel', yellowGold18k: 'gold18k', whiteGold18k: 'whiteGold18k', platinum: 'platinum950' });
// TODO 262: every stock a case may be cut from carries a lug yield row.
for (const k of new Set(Object.values(ALLOY_STOCK)))
  if (!CASE_ALLOY_SIGMA_Y[k]) console.warn(`TODO 262: case stock '${k}' has no CASE_ALLOY_SIGMA_Y row — the lug is not sized for it`);
// TODO 193 — THE MAINSPRING ALLOY, named, and why it is not SPRING_SIGMA_Y_PA.
// The 800 MPa above is the hardened CARBON band every blade and click in the
// movement is solved or gated against; the two ribbons that POWER the watch
// work an order of stress beyond any blade (σ = E·a·θ/L over a whole wind, not
// a click's deflection), and real mainsprings are drawn from a different
// material for exactly that reason: a cobalt–nickel–chromium precipitation
// alloy, the Nivaflex 45/18 class (DIN 2.4782), which is what high-grade
// watches wind today. Its properties, from the alloy's published data
// (Hempel Metals' 2.4782 sheet, quoting VACUUMSCHMELZE's): Young's modulus
// 220 GPa; yield Rp0.2 950 MPa solution-annealed and 1800–2550 MPa after
// hardening, the spread being the degree of cold work before the age; tensile
// strength up to 3000 MPa. A BAND, as FRICTION's rows are, because the
// movement does not say how hard its ribbon was drawn — and the gate reads the
// LOW end, the adverse corner, so a verdict cannot depend on assuming the best
// stock in the catalogue. The ribbons' k and stress both use this modulus; the
// hairspring and every blade keep STEEL_E_PA.
export const MAINSPRING_E_PA = 220e9;
export const MAINSPRING_SIGMA_Y_BAND = Object.freeze({
  low: 1800e6, high: 2550e6, ultimate: 3000e6,
  why: 'Nivaflex 45/18 (DIN 2.4782) Rp0.2 after hardening, 1800–2550 MPa by degree of cold work; Rm up to 3000 MPa (Hempel Metals / VACUUMSCHMELZE data)',
});
export const MAINSPRING_SIGMA_Y_PA = MAINSPRING_SIGMA_Y_BAND.low;
// TODO 291 — THE PACKING: how thick a mainspring may be for the arbor it is wound on. The innermost coils' bending round
// the arbor is what sets or breaks a spring, so the trade sizes the strip's thickness e to the innermost coil's radius r
// as a ratio α = r/e. David Ichim, "In-Depth: Balancing Mainspring Dimensions Inside the Barrel" (SJX Watches,
// 7 November 2025): Defossez suggests 16, the old lower limit was about 14, and "the lower limit today is more in the
// vicinity of 10" with modern alloys and manufacture. A BAND, FRICTION's rule, because the movement does not say which
// school drew its spring. The solve and the gate read the LOW end, the permissive one, so no verdict rests on the
// strictest figure. It is a rule of the trade, not a measured property of the alloy, and the record says so.
export const MAINSPRING_ALPHA_BAND = Object.freeze({
  low: 10, historical: 14, defossez: 16,
  why: 'r/e, the innermost coil\'s radius over the strip\'s thickness: ~10 today, ~14 historically, 16 per Defossez (D. Ichim, SJX Watches, 2025-11-07)',
});
export const MAINSPRING_ALPHA_MIN = MAINSPRING_ALPHA_BAND.low;
// BACKLOG §339 landing 2a' — A CHAIN PULLEY AND ONE BARREL, the design's integers DECLARED: the teeth on the pulley's
// flange (zA) and on the barrel's wall (zB), and the barrel's set-up clicks (NB) on the build's 24-tooth set-up ratchet.
// Every length follows from them (src/twin-barrel.js' pulleyBarrel: the cone held the same cone, the flange one margin
// outside the chain coiled on the pulley). They are the answer of pickPulleyBarrel's stated rule at the
// alarm=0&case=fitted build's free disc, and tools/probe-pulley-barrel.mjs re-derives them and fails if they part.
export const PULLEY_BARREL = Object.freeze({ zA: 38, zB: 104, NB: 29,
  // THE SEAT (tools/probe-pulley-barrel-place.mjs, at rest, on alarm=0&case=fitted): the pulley's azimuth round the fusee
  // and the barrel's round the pulley, movement frame, degrees counter-clockwise from +x. The rule: the seat whose box is
  // smallest, ties to the widest margin, among those clear of the three fields and of both sides of the chain's span.
  pulleyAzDeg: 115.5, barrelAzDeg: 192.5 });
// §339 landing 3b — THE PARALLEL SECOND BARREL's integers (src/twin-barrel.js' pickParallelBarrel, the rule written
// there: the smallest barrel B whose power multiple at the same reserve reaches POWER_TARGET, ×2, TODO 292's measured
// figure for the 36,000 row). Drum A is today's drum; B's set-up is NB clicks of its ratchet, so n = NB / A's 23 clicks
// = zA/zB, and the multiple 4 sets the module nearest the great wheel's. tools/probe-339-parallel-barrel.mjs re-derives
// it and holds it. THE SEAT, on the round alarm-free build (tools/second-barrel-seats.mjs, at rest): B's azimuth round
// drum A, movement frame, degrees counter-clockwise from +x; the rule is the seat of widest margin over the drum band's
// field, the coupling band's and both sides of the chain's span.
// Re-read after #989's plate-margin law shrank the round plate's room: 13° (margin 1.455 before) is no seat now, and of
// the two left (9.5°, 10°) 10° is the wider, margin 0.146 over the field's own CLEAR_MARGIN.
// bandTopZ — the top of the band on the drum and of B's ring, MEASURED (landing 3c, tools/probe-339-barrel-b.mjs re-measures
// and holds it): the chain's lowest metal within the band's reach (r_pA + m + CLEAR_MARGIN of the drum's axis) over the
// whole reserve, 5.768 at tension 0.025 on the round alarm-free build, less CLEAR_MARGIN, rounded DOWN to 0.01. The
// pulley's closed form (the chain's lowest coil turn) reads 5.91 there, 0.29 high: it does not see the chain where it
// leaves the drum, which is why the band is not cut from it.
export const PARALLEL_BARREL = Object.freeze({ NB: 24, zA: 96, zB: 92, barrelAzDeg: 10, seatSpec: 'alarm=0', bandTopZ: 5.61 });
// The drum's azimuth every reader takes (main.js' drumDir and the form rectangle's reach): ?drumaz= when given, else the
// pulley's declared seat at ?pulley=1, else null (drumDirOf's blend, the shipped watch, bit-exact).
export const DRUM_AZ_DEG = SPEC.drumAzDeg !== null ? SPEC.drumAzDeg : SPEC.pulley ? PULLEY_BARREL.pulleyAzDeg : null;
// TODO 221 — THE CLICK STEEL, named, and why a CONTACT needs it where a beam
// does not. The maintaining detent's beak bears the whole hold (the going
// torque on the ring's face, ~2.2 N) across a line one click-thickness long
// (0.149 mm). Cut sharp, a line carries any load at infinite pressure; cut to a
// radius it is a Hertz line contact, and against SPRING_SIGMA_Y_PA's 800 MPa no
// radius the tooth can hold carries it (TODO 221's measure: first yield wants a
// 0.72 u radius where the face has room for ~0.21). A watch click and the
// ratchet it holds are not spring-band steel: they are cut, then HARDENED AND
// TEMPERED (the blued click), 48–54 HRC. Rm by the ASTM E140 hardness
// conversion is about 1.65–2.0 GPa over that range, and Rp0.2 of a
// quenched-and-tempered carbon steel is about 0.9·Rm (ASM Handbook Vol. 1,
// Properties of carbon steels), so the band is 1.5–1.8 GPa. A BAND, FRICTION's
// rule, because the movement does not say how hard its click was drawn back;
// every gate reads the LOW end. Both bodies of the contact are this steel (the
// click and the maintaining ring), so one band serves both. The click's BEAM
// rows (arm and beak sections) stay on SPRING_SIGMA_Y_PA: they pass there, so
// the conservative limit costs nothing and moving them would be a claim no
// measurement asked for.
export const CLICK_STEEL_SIGMA_Y_BAND = Object.freeze({
  low: 1500e6, high: 1800e6,
  why: 'hardened and tempered (blued) carbon click steel, 48–54 HRC: Rm ≈ 1.65–2.0 GPa by the ASTM E140 hardness conversion, Rp0.2 ≈ 0.9·Rm for quenched-and-tempered carbon steel (ASM Handbook Vol. 1)',
});
export const CLICK_STEEL_SIGMA_Y_PA = CLICK_STEEL_SIGMA_Y_BAND.low;
// TODO 221 — FIRST YIELD IN A LINE CONTACT. Two elastic cylinders (a radius on
// a flat is one of them of infinite radius) yield first below the surface, at
// p0 = 1.79·Y by von Mises for ν = 0.3 (Tresca: 1.67·Y) — Johnson, Contact
// Mechanics (1985), §4.2 / Table 6.1. The allowable a radius is SIZED to is
// this factor over the steel's low end: no yield at all in the hold, the
// strictest of the contact criteria (shakedown, 4k, would allow ~1.3× more).
export const LINE_CONTACT_FIRST_YIELD_P0_PER_Y = 1.79;
// TODO 296 landing 2 — AND SHAKEDOWN, from the same table. A contact that
// repeats is not held to first yield: past it the surface yields a little,
// residual stresses build, and the contact becomes elastic again at a HIGHER
// load — Johnson's shakedown limit, p0 = 4.0k for a line contact (Contact
// Mechanics (1985) §9.1 / Table 9.1, the row above's own source: its 1.79·Y IS
// that table's elastic limit 3.1k, since 1.79·√3 = 3.100). Declared as the 4.0k
// figure with the conversion written, so the two constants cannot drift from one
// source; the boot asserts the identity.
//
// It exists because the escape wheel's club tip takes the DROP's impact ten
// times a second for the life of the watch. Holding that to first yield would
// say the tooth fails, when what it does is RUN IN: the first landings blunt the
// apex until the contact shakes down, and TODO 296 landing 2 solves the radius
// where it stops. First yield stays the criterion for a HOLD that must not yield
// at all (TODO 221's maintaining beak) and for the escapement's quasi-static
// load (landing 1).
export const LINE_CONTACT_SHAKEDOWN_P0_PER_K = 4.0;
export const LINE_CONTACT_SHAKEDOWN_P0_PER_Y = LINE_CONTACT_SHAKEDOWN_P0_PER_K / Math.sqrt(3);
// TODO 296 — THE ESCAPE WHEEL'S OWN STEEL. Its club teeth are the only working
// surfaces in the movement cut from a WHEEL's metal, and they are neither the
// spring's band nor the click's by reference: a blade is drawn back soft enough
// to come back from its working stress (SPRING_SIGMA_Y_PA), a click is hardened
// and tempered for a hold it must not cam out of (CLICK_STEEL_SIGMA_Y_BAND),
// and an escape wheel is hardened for WEAR at a tip that slides on ruby five
// times a second.
//
// TODO 299 HARDENED IT, and the reason is the one thing this heat treatment is
// FOR. The wheel was declared at the click's own temper, 48–54 HRC, because
// nothing in the model asked the question the hardness decides; TODO 299's wear
// price asked it, and a club tip at that temper loses 21.8 µm of reach over a
// century of 5-yearly service at the adverse wear corner against a 14.1 µm lock
// budget. So the wheel is now drawn back as little as a fine wheel can be:
// 58–62 HRC, the top of what a hardened carbon tool steel holds while STILL
// RUNNING IN rather than chipping — which is load-bearing, because TODO 296
// landing 2's whole answer to the drop's impact is that the tip blunts
// plastically and then shakes down. Past steel (silicon, a carbide, a hard
// coating) the hardness keeps improving and that plastic run-in DISAPPEARS, so
// the impact becomes a fracture question nothing here prices. The wear figure
// says plainly that this does not close the gap at the adverse corner — it
// takes it from ×1.55 over to ×1.28 — and that closing it needs 1229 HV, which
// is no steel. TODO 299's record carries the ceiling.
//
// A BAND, FRICTION's rule, because the model does not say where in the temper
// the wheel was drawn, and every gate reads the LOW end — which is the loaded
// reading for all three criteria at once: a softer wheel yields sooner AND
// wears faster.
export const ESCAPE_STEEL_SIGMA_Y_BAND = Object.freeze({
  low: 1940e6, high: 2210e6,
  why: 'hardened carbon tool steel for an escape wheel, 58–62 HRC (the hardest temper that still runs in rather than chips — TODO 299): Rm ≈ 2.15–2.45 GPa by the ASTM E140 hardness conversion, Rp0.2 ≈ 0.9·Rm for quenched-and-tempered carbon steel (ASM Handbook Vol. 1)',
});
export const ESCAPE_STEEL_SIGMA_Y_PA = ESCAPE_STEEL_SIGMA_Y_BAND.low;
// TODO 299 — AND ITS INDENTATION HARDNESS, which is what a wear law needs and
// a yield band is not. Declared from the SAME 58–62 HRC temper by the same
// ASTM E140 conversion (653–746 HV), not derived from the yield band: Tabor's
// H ≈ 3·σy is a relation for a fully plastic indentation and it reads a
// hardened steel low (3 × 1.94 = 5.82 GPa against the conversion's 6.40). Two
// properties of one heat treatment, each with its own conversion named — and
// the build ASSERTS they agree inside that relation's accuracy, so a temper
// changed in one place cannot leave the other behind. HV → Pa is ×9.80665e6
// (kgf/mm² → Pa), the definition.
export const HV_TO_PA = 9.80665e6;
export const ESCAPE_STEEL_HARDNESS_BAND = Object.freeze({
  low: 653 * HV_TO_PA, high: 746 * HV_TO_PA, lowHV: 653, highHV: 746,
  why: 'the same 58–62 HRC temper as ESCAPE_STEEL_SIGMA_Y_BAND, converted to Vickers by ASTM E140 (653–746 HV)',
});
export const ESCAPE_STEEL_HARDNESS_PA = ESCAPE_STEEL_HARDNESS_BAND.low;
// TODO 299 — and THE STONE'S, for the pallet stones' own faces: synthetic corundum (sapphire and ruby are one stock, §269's
// STOCK.corundum). A BAND, because single-crystal Al2O3's indentation hardness moves with the load and the face's
// orientation to the c-axis: the published range for the material is 2000-2300 HV (about three times the escape
// steel's), and a wear reading takes the LOW end, the softer stone wearing faster.
export const CORUNDUM_HARDNESS_BAND = Object.freeze({
  low: 2000 * HV_TO_PA, high: 2300 * HV_TO_PA, lowHV: 2000, highHV: 2300,
  why: 'single-crystal corundum (sapphire, ruby): 2000–2300 HV, the published range for Al₂O₃, which moves with the load and the face\'s orientation to the c-axis',
});
export const CORUNDUM_HARDNESS_PA = CORUNDUM_HARDNESS_BAND.low;
// Tabor's ratio, named so the cross-check reads as a relation and not a fudge:
// H/σy ≈ 3 for a fully plastic indentation (Tabor, The Hardness of Metals
// (1951)), with ±20% covering work hardening and the elastic–plastic
// transition a hardened steel sits nearer.
export const TABOR_H_OVER_SIGMA_Y = 3.0;
export const TABOR_TOLERANCE = 0.20;
// TODO 296 — AND THE RADIUS THE TIP ACTUALLY HAS, which is the whole question.
// The club is a 10.83° wedge (the impulse face against the undercut's locking
// face) and the lock, the draw and the impulse ALL bear on its point, so every
// stress at a mathematically sharp apex is singular: the beam's goes as 1/s and
// the Hertz pressure as 1/√ρ. A tooth is therefore priced the way TODO 221
// priced the maintaining beak's apex — on the ARC the metal really carries.
//
// This BAND is what a polish can ACHIEVE: 0.1 µm is about the finest edge
// hardened steel holds at all (a honed razor edge is 30–100 nm and is not a
// bearing surface), 2 µm an ordinary polished corner on a finished wheel. It is
// no longer what the wheel is priced at: TODO 299 landing 2 DERIVED that from
// the impact (the energy column's `escapeTooth.landing.finish`), because
// polishing to the sharp end was work the first landings undid. It stays a
// RECORD and not a cut — landing 3 measured why: this outline cannot carry a
// feature smaller than its own chamfer.
export const ESCAPE_TIP_R_BAND = Object.freeze({
  sharp_m: 0.1e-6, blunt_m: 2e-6,
  why: 'what a polished corner on hardened steel can ACHIEVE: 0.1 µm the finest a hardened-steel edge holds in service (a honed razor edge, 30–100 nm, is not a bearing surface), 2 µm an ordinary commercial polish',
});
// TODO 299 landing 2 — AND THE RADIUS IT IS CUT TO, which is not the band's
// sharp end and should never have been. The owner put it plainly: it makes no
// sense to pre-sharpen an edge only to have it blunted. TODO 296 landing 2 had
// measured the drop's first landings blunting the tip plastically until the
// contact SHAKES DOWN, and that radius is a FIXED POINT of the impact — solved
// from starting radii across four decades it returns the same figure to 2e-16,
// because it is where p0(ρ) meets the shakedown limit and nothing about the
// as-cut tip enters. So it is a SPECIFICATION, not an outcome: finish the tooth
// there and the wheel leaves the bench in the state it would have reached
// anyway, with the only overstressed state in its life removed and the finest
// (and only micron-scale) operation on the wheel made coarser.
//
// It is DERIVED in main.js, not written here — the escapement's energy, the
// club's own compliance and the escape steel's shakedown limit all enter it, so
// a number in this file would be a copy that could go stale. What this file
// declares is that the derivation must land inside the achievable band, which
// is the constraint the shop floor imposes on it.
export const ESCAPE_TIP_R_M = ESCAPE_TIP_R_BAND.sharp_m;   // retained: the band's sharp end, for the achievability gate
// TODO 299 landing 2 — AND WHAT CUTS THE PROFILE. The owner asked what the
// escape wheel costs to CONSTRUCT, and a tooth ring's cost is decided by two
// things a profile can state: whether a tool fits down its gullets, and whether
// its concave corners are open enough that the fillet a rotary tool must leave
// rounds a corner rather than failing to reach a pocket. Both need the tool's
// own size, so here it is — a BAND, on ESCAPE_TIP_R_BAND's rule (this is a shop
// capability, not a property of the watch), read at the COARSE end because a
// fat tool is the one that does not fit.
//
// 0.02 mm is about the finest wire a production EDM threads and 0.1 mm a fine
// slitting cutter or a thicker wire, so the RADIUS band is 10–50 µm.
export const CUT_TOOL_R_BAND = Object.freeze({
  fine_m: 10e-6, coarse_m: 50e-6,
  why: 'the radius of the finest practical cutter or EDM wire: 0.02 mm wire at the fine end (production wire EDM), 0.1 mm for a fine slitting cutter or a thicker wire',
});
export const CUT_TOOL_R_M = CUT_TOOL_R_BAND.coarse_m;   // the fat tool is the one that has to fit
// A concave corner under a right angle is a POCKET: a rotary tool leaves its
// own radius there and cannot reach the corner at all, so the feature the
// profile asks for is not the feature the shop delivers. At or over 90° the
// fillet rounds a corner the profile does not depend on being sharp. Stated as
// a constant because it is a claim about tools, not about this wheel.
export const CUT_CONCAVE_MIN_DEG = 90;
// §234 — A COIL'S INDEX, D/d: the envelope a compression spring can be WOUND
// in. Under 4 the wire cracks on the coiling arbor; over 12 the coil tangles
// on the winder and its rate is not held — the spring-design handbooks' 4–12.
// It exists because the pusher's return coil rides its stem: the stem's stock
// sets the coil, the coil sets the WIRE, and a stem cut to stem stock
// (STEM_STOCK_R_U) took the 0.05 mm wire's index from 6.6 to 15.8 without a
// number changing hands. The wire is solved to the TARGET (0.9 · max, on
// TURN_LD_TARGET's reasoning — never to the boundary a check compares
// against) and the coil is asserted inside the envelope at boot.
export const SPRING_INDEX_MIN = 4;
export const SPRING_INDEX_MAX = 12;
export const SPRING_INDEX_TARGET = SPRING_INDEX_MAX * 0.9;   // 10.8
// End-loaded cantilever stiffness in N/m from section width a, thickness c
// (bending direction) and free length L, all in MODEL UNITS — the 3EI/L³ that
// TODO 16 and the §54 report both already compute longhand. I = a·c³/12.
export const cantileverK_N_per_m = (a_u, c_u, L_u) => {
  const m = UNIT_MM / 1000;                       // m per unit — §39's pin
  const I = (a_u * m) * Math.pow(c_u * m, 3) / 12;      // m⁴, thin axis = c
  return 3 * STEEL_E_PA * I / Math.pow(L_u * m, 3);
};
// §231 — THE ONE EULER LAW. A slender member loaded ALONG its own length does
// not fail by yielding, it BUCKLES, and P_cr = π²EI/(K·L)² is the first
// question to ask of one. The expression lived inline inside main.js's
// `priceRigidBentLink` (§137's beam-column pricing) and was about to be
// written a second time for the pusher's reach bar — "one law written twice",
// the defect CLAUDE.md's direction-guard entry names, where only one copy ever
// learns when it moves. Both sites read this one.
//
// K IS THE CALLER'S CLAIM ABOUT THE ENDS, and it has no default on purpose:
// 1 for pinned–pinned (both ends located against translation, free to rotate),
// 2 where one end is free to sway. A strut whose end condition nobody stated
// is a strut nobody has sized, and K enters SQUARED — the difference between
// the two readings is a factor of four in the load the member survives.
//
// I is in m⁴ (the caller's section, computed the way cantileverK_N_per_m
// computes its own), L in units, the answer in newtons.
export const eulerCriticalLoad_N = (I_m4, L_u, K) => {
  const m = UNIT_MM / 1000;                       // m per unit — §39's pin
  return Math.PI * Math.PI * STEEL_E_PA * I_m4 / Math.pow(K * L_u * m, 2);
};
// §137 — THE DETENT ENVELOPE, declared instead of asserted in prose.
// TODO 16 sized the arming chain against "a detented selector ring plausibly
// needs 5–50 mN" and that band was never anyone's constant — it lived in the
// item's text and was quoted forward by CLAUDE.md. The basis: wristwatch
// jumper/detent indexing loads at the tooth run single-digit to tens of mN
// (keyless and corrector jumpers), and the repo's own click arithmetic
// (§137's switch-click torque row) must land INSIDE this window — a miss is
// a finding against the click, never a reason to retune the window. This is
// a budget ENVELOPE in the design-priority sense: inherited by every fork,
// never forkable.
export const SELECTOR_DETENT_WINDOW_MN = Object.freeze([5, 50]);
// §137 — what a finger delivers to a case pusher, the input end of every
// press-driven chain. Measured chronograph-pusher actuation forces run about
// 1–5 N at the cap; the band's LOW end is the honest working figure (a light
// press), the high end the structural ceiling a pusher train must survive.
// An input band, not a target: chains are sized against their DOWNSTREAM
// windows (the detent envelope above), and this states what the finger has.
export const CASE_PUSHER_INPUT_N = Object.freeze([1, 5]);
// §169 / TODO 144 — THE DRAG-AGAINST-HOLD MARGIN, an envelope like the two above
// (hoisted from main.js's §169 block by TODO 144, which prices a second hold —
// the alarm release disc's seat — against it).
// The margin between any two spring forces in the arming chain — how much weaker
// than the detent the pawl's return drag must be, and (§164) how much stronger
// than that drag the pusher's own return must be. One number for both because
// it is one argument: every side of both comparisons is first-order beam
// arithmetic off the SAME modulus, and layout.js says what that is worth in its
// own words — the absolutes carry maybe a factor of two, "the RATIOS are what
// conclusions rest on". So the margin has to clear the ratio's error, not the
// absolutes' — 3× does, and it is what the mechanism can actually be built to.
// (A first pass asked for an order of magnitude on the grounds that a 2× margin
// sits inside the arithmetic's error. That reasoning applies the absolute
// caveat to a ratio, and it costs a real blade: 10× wants 5.49 u of free
// length against 3.67, with the anchor half again as far out.)
export const ALARM_SPRING_HEADROOM = 3;

// TODO 192 / §247 tier two — THE FRICTION TABLE: every coefficient the power
// budget needs and the movement cannot measure, declared ONCE, as a BAND.
//
// A watch is a chain of sliding contacts between a ribbon and a balance, and
// nothing in this file knew the price of one. The budget (main.js's
// EQUALISATION.going.energy) walks the going spring's energy through the drum,
// the chain, the fusee, four meshes, four pivoted arbors and the escapement,
// and asks what amplitude is left for the balance. Each row here is a
// literature figure for ONE kind of contact — not a fit, not tuned against
// this movement, and never a single number: a `favourable` corner (the
// kindest value a reference will support), a `nominal` one, and an `adverse`
// one. The budget runs all three and a conclusion that flips between corners
// is not a conclusion. The ordering IS the claim and inspect.js holds it:
// favourable must cost the least at every row, adverse the most.
//
// `MU_STEEL` above is the adverse corner of every steel-on-steel row, by
// reference — the one steel, named once (§137's rule). A dry, unpolished pair
// is the worst a watch contact gets, and it is exactly what MU_STEEL was
// sized for; the kinder corners are what oil and polish buy.
export const FRICTION_CORNERS = Object.freeze(['favourable', 'nominal', 'adverse']);
// Polished hardened steel on ruby under an oil, the pairing of every jewelled
// pivot AND of the pallet faces (§346 landing 2): named once, by reference.
const MU_RUBY_ON_STEEL_OILED = Object.freeze({ favourable: 0.10, nominal: 0.12, adverse: 0.15 });
export const FRICTION = Object.freeze({
  // Brass wheel on hardened steel pinion, running DRY — train teeth are never
  // oiled (oil there collects abrasive).
  muTooth:  Object.freeze({ favourable: 0.12, nominal: 0.15, adverse: MU_STEEL,
    why: 'brass on hardened steel, dry; the adverse corner is MU_STEEL' }),
  // Polished steel pivot in an oiled ruby hole (a 9010-class oil).
  muJewel:  Object.freeze({ ...MU_RUBY_ON_STEEL_OILED,
    why: 'polished steel in oiled ruby; the adverse corner is a thinned or aged oil' }),
  // Steel pivot in an oiled brass or steel bush — the fusee's plain top
  // bearing, the drum on its fixed arbor.
  muPlain:  Object.freeze({ favourable: 0.12, nominal: 0.15, adverse: MU_STEEL,
    why: 'steel in an oiled plain bush; the adverse corner is MU_STEEL' }),
  // The chain's rivets articulating in their links, lightly oiled.
  muChain:  Object.freeze({ favourable: 0.10, nominal: 0.15, adverse: MU_STEEL,
    why: 'steel rivet in steel link, lightly oiled; the adverse corner is MU_STEEL' }),
  // The ribbon's own coil-on-coil friction, as an efficiency (let-down vs
  // wind-up hysteresis of a greased mainspring). This ribbon runs within 0.8%
  // of coil bind at full wind (TODO 40), which argues for the lower half.
  springInt: Object.freeze({ favourable: 0.95, nominal: 0.90, adverse: 0.85,
    why: 'greased ribbon hysteresis; this one runs near coil bind' }),
  // Swiss lever escapement, escape-wheel work to balance work: drop, draw,
  // impulse-face sliding and unlocking — the classical measured range. Since
  // §346 landing 2 the column SPLITS it: the faces' sliding is a law of
  // muPallet read off the escapement solve (escapement.js palletFaces), and the
  // REST (the drop, the run, the pin in the fork, the fork's own pivots and its
  // momentum at the banking) is this band over that law at the same corner, so
  // every corner's total is still this row's and no corner moves.
  escEff:   Object.freeze({ favourable: 0.40, nominal: 0.35, adverse: 0.30,
    why: 'Swiss lever, escape-wheel energy delivered to the balance' }),
  // The tooth's tip sliding on the ruby pallet stone's locking and impulse
  // faces, under a 9415-class oil on epilamed surfaces: the jewel pairing, so
  // muJewel's band (an aged oil at the adverse corner). It prices only the
  // faces' share of escEff, through the solve's own contact geometry.
  muPallet: Object.freeze({ ...MU_RUBY_ON_STEEL_OILED,
    why: 'the tooth tip on the ruby pallet faces under a 9415-class oil, epilamed; the jewel pairing, so muJewel\'s band by reference' }),
  // The balance's Q with PIVOT friction removed (air, hairspring hysteresis,
  // the pin and fork): the pivot term is computed from the staff, not assumed.
  qOther:   Object.freeze({ favourable: 500, nominal: 350, adverse: 250,
    why: 'balance Q from everything but the pivots' }),
  // Dial-flat, the rounded pivot END bears on the endstone; the friction
  // radius is that contact's, not the staff's. In mm.
  endContactMm: Object.freeze({ favourable: 0.01, nominal: 0.02, adverse: 0.03,
    why: 'contact radius of a rounded pivot end on its endstone' }),
});

// §346 — OIL AGEING BETWEEN SERVICES, and it is a POSED LAW: no source in this
// repository gives the curve. Between overhauls a watch oil spreads, thickens,
// oxidises and loses some of itself to evaporation, its friction rises, and the
// balance swings less until the next service puts fresh oil in. That much is the
// trade's ordinary experience, and it is why there is a service interval at all.
// HOW the coefficient climbs across the interval, nobody here can cite, so this
// declares a law and says so; a measured curve replaces `shape` and nothing else.
//
//  · WHICH ROWS AGE is not declared here: it is read off LUBRICATION's map
//    (main.js, the energy column's `oilAgeing`), the FRICTION rows that any
//    lubricated regime prices (REGIME_INFO's `priced`, every regime but 'dry').
//    Teeth run dry by design, so muTooth does not age; qOther and endContactMm
//    are no lubricant's rows, so they stay where the fresh oil leaves them. The
//    PALLET OIL ages through muPallet, the row the 'escapement' regime prices: it
//    is the oil that goes first in a real watch. Since §346 landing 2 that row
//    prices only the faces' sliding (escapement.js palletFaces, off the solve's
//    contacts), and the rest of escEff (the drop, the run, the pin, the fork)
//    holds, so the pallet oil's share of the fall is EXACT under that law. The
//    first landing aged the whole escEff band and its share was an upper bound.
//  · THE TWO ENDS are band corners, never new numbers. FRESH is the NOMINAL
//    corner: the serviced watch, where TODO 207's design swing is held. AGED,
//    at the end of an interval, is the ADVERSE corner, which muJewel's row
//    already names "a thinned or aged oil". So aged oil can never be worse than
//    the band allows, and the claimed amplitude (the band's minimum) still
//    bounds it.
//  · THE SHAPE is the posed part: each ageing row moves LINEARLY from its fresh
//    corner to its aged one in the time since the last service, f = t/T, and a
//    service puts it back to fresh. Linear is the shape with no parameter to
//    choose. A real oil probably holds and then fails late, which would keep the
//    swing up for longer and drop it harder at the end.
//
// Records cite this as MODELLED: the swing it leaves is the energy column's own
// closed form at the aged coefficients, posed against time and not simulated.
export const OIL_AGEING = Object.freeze({
  posed: true,
  fresh: 'nominal',
  aged: 'adverse',
  shape: 'linear',
  why: 'no cited degradation curve: the ends are band corners, the shape between them is posed',
});

// TODO 299 — THE SERVICE SCHEDULE, and it is what makes a wear number mean
// anything. No watch survives a century untouched; it survives twenty
// overhauls, and the owner's target is the ordinary one: service every five
// years — expendable parts replaced, regreased and relubricated, and the
// ground-up metal and old grease CLEANED OUT — with the escape wheel lasting a
// hundred years of it. Each clause does specific work below:
//
//  · relubrication is what entitles the wear law to a BOUNDARY-LUBRICATED
//    coefficient rather than a dry or starved one;
//  · cleaning the debris out is what entitles it to a CONSTANT one rather than
//    a runaway — no abrasive third body accumulates, so wear does not compound
//    from one interval to the next;
//  · replacing expendables splits every member into one that must last the
//    INTERVAL and one that must last the LIFE. The escape wheel is not an
//    expendable part, which is what puts it on the hundred-year criterion.
//
// The full expendable/lifetime roster is TODO 299's own next landing (it is a
// triage over every member, LUBRICATION's arrival shape); these two numbers are
// what the escape wheel's price needs.
export const SERVICE_INTERVAL_YEARS = 5;      // the owner's, inside the trade's 3–7
export const DESIGN_LIFE_YEARS = 100;         // the escape wheel's target
export const SERVICES_IN_LIFE = DESIGN_LIFE_YEARS / SERVICE_INTERVAL_YEARS;
// A Julian year, so a century of seconds is one definition and not a rounding:
// 365.25 d, which is what "100 years" means for a count of beats.
export const JULIAN_YEAR_S = 365.25 * 86400;
// TODO 299 — AND THE WEAR LAW. Archard: the volume removed is K·F·s/H, K
// dimensionless, H the SOFTER body's indentation hardness. The movement's
// working contacts are polished steel against sapphire under a boundary film,
// which is the MILD regime — and it is mild because the service keeps it so
// (above). A BAND, FRICTION's rule, with every gate reading the ADVERSE end,
// because the model cannot say how good the polish and the epilame are and that
// is exactly what K measures. The band is wide on purpose: two decades is what
// the handbooks' own spread for lubricated mild wear covers (Rabinowicz,
// Friction and Wear of Materials (1995), Table 6.2 — lubricated like-on-like
// metals 1e-7–1e-6, hard non-metal on metal lower), and TODO 299's record says
// plainly that the escape wheel's century turns on which end is true.
export const WEAR_K_BAND = Object.freeze({
  favourable: 1e-8, nominal: 1e-7, adverse: 1e-6,
  why: 'Archard K for a polished steel surface against sapphire under a boundary film, cleaned and relubricated each service: Rabinowicz, Friction and Wear of Materials (1995) Table 6.2 gives 1e-7–1e-6 for lubricated metal pairs and less for a hard non-metal counterface; the favourable corner is a mirror polish holding its epilame',
});
export const WEAR_K_PA = WEAR_K_BAND.adverse;   // the loaded reading
// RESTRIDDEN STACK — solved BOTTOM-UP from the low-escapement layout: the
// oscillator hangs under the open plate cutaway, and the plate's own floor
// binds on the hairspring stack (the fusee was dropped to make that true —
// see FUSEE_BASE_Z). Chain, with the slim balance: L_FORK/L_ESCAPE ≈ 4.91 →
// L_BALANCE ≈ 6.35 → spring top ≈ 7.97 → cock underside = plate floor
// ≈ 8.12 (wheels that XY-overlap must never share z; each step is
// half-thickness sums + the one margin; the whole stratum rides
// UPPER_STRATUM_RAISE above its pre-§124 planes — see that constant).
export const L_BARREL = 2;     // great-wheel plane (meshes center pinion) — fixed: drum/fusee/chain ride this side
// Center wheel dropped onto its own bind: one margin over the great wheel's
// top face, at the wheel's deepest feature (its hub ring, thickness·1.5/2 =
// 0.75 below the mid-plane). The old 4.85 carried ~1.2 of slack left over
// from the nest-under-the-escape era — slack the fusee now needs: the
// chain's lowest span must clear THIS wheel's top face, and every 0.1 here
// is 0.1 the cone (and with it the whole plate stack) cannot drop.
export const L_CENTER = (L_BARREL + 0.7 + 0.08) + CLEAR_MARGIN + 0.75;
// §124 (TODO 46) raised the upper stratum — third, fourth and escape planes —
// by the leaning chain's extra down-reach, √(h² + w²) − h, so the groove
// floor could rise by the same amount with the band preserved. §254 (TODO
// 208) stood the chain up: the groove is cut as a fusee engine cuts it and
// the lean, with its down-reach, is gone, so the groove floor stays on the
// centre wheel's bind and the raise is now CONE HEIGHT — the whole 0.408 is
// band, which is TODO 208's second lever bought in position space (CLAUDE.md
// P3). It is what brings the equalising flank's base slope under the
// one-wall bound an upright stack needs (|dr/dz| ≤ grooveD/(grooveW/2) —
// main.js asserts it at boot: the slope scales as 1/BAND under the held
// level product, 2.02 on the old band). The value is the raise §124 made,
// kept in metal because lowering the stratum back would spend it; it is
// named for what it is now rather than for the lean that first asked for it.
export const UPPER_STRATUM_RAISE = Math.hypot(CHAIN_PIN_LEN / 2, CHAIN_END_R_OUT) - CHAIN_PIN_LEN / 2; // 0.40790
export const L_THIRD = 5.95 + UPPER_STRATUM_RAISE;   // = L_FOURTH − (fourth 0.4 + margin + third 0.45)
export const L_FOURTH = 6.95 + UPPER_STRATUM_RAISE;
// ESCAPE WHEEL BELOW THE FOURTH WHEEL — the low-escapement layout: the
// wheel drops under the whole train while its pinion stays up in the
// fourth wheel's plane (the arbor spans the gap). The ceiling is the
// fourth arbor's PINION, which meshes the third wheel at L_THIRD and
// spans 5.15..6.75: escape wheel top (L + 0.4) stays 0.25 under it.
// Below, its own neighbourhood is clear: the nearest train discs
// (center, third) are 19+ away in XY, and the fourth arbor is bare
// staff at this depth.
export const L_ESCAPE = 4.5 + UPPER_STRATUM_RAISE;
export const FORK_T = 1.2;     // pallet-fork body thickness (= makePalletFork's `thickness`)
// FORK INLINE WITH THE WHEEL: one shared plane, the way a real lever
// escapement is built — the stones engage in the fork's own z-band
// (stoneZReach = 0) instead of reaching down 1.5. The fork's outline
// clears the wheel disc everywhere except the stones (arms straddle
// outside the rim; the belly stays a full radius below it), so
// coplanarity costs nothing laterally and buys the whole stone reach
// in depth — which the balance, spring and cock all inherit.
export const L_FORK = L_ESCAPE;
// TODO 98 — the lapping chamfer on the fork BLANK, as a fraction of its
// FINISHED thickness. It lives here rather than inside `makePalletFork`
// because `L_BALANCE` below has to know how far the blank actually reaches
// in z, and the builder runs thousands of lines later: MODELING.md rule 1's
// "a builder that cannot export through userData exports a function"
// (`gearTipR`/`gearBevel` are the precedent). `makePalletFork` reads the
// same fraction, so the chamfer and the elevation cannot be edited apart.
export const FORK_BEVEL_FRAC = 0.12;
// What the blank REACHES above its own mid-plane — and the reason this is
// FORK_T/2 is that the builder now cuts it so. An `ExtrudeGeometry` of depth
// d with `bevelThickness` b stands b proud at each face, so the solid is
// d + 2b tall; the old builder passed d = FORK_T and shipped a part 1.488
// thick while every consumer read 1.2, this constant included. A lever lapped
// to FORK_T is FORK_T overall, chamfer and all, so the chamfer comes OUT of
// the stock: the builder extrudes FORK_T − 2b and the finished blank is
// exactly FORK_T. That is the whole of the disagreement — in XY the bevel
// still dilates the outline outward, which is TODO 84's class and not this
// item's.
export const FORK_HALF_Z = FORK_T / 2;
export const BAL_T = 2.5;              // balance thickness (= makeBalanceWheel's `thickness`)
// THE BALANCE WHEEL'S DIMENSIONS, one law (TODO 242): makeBalanceWheel cuts
// it, main.js's OSC_I weighs it (and weighs the one-step-heavier balance row 15
// asks about), the stop work's pad clears its screws (HACK_SCREW_DROP). The
// rim keeps its width (the pad's annulus) and loses HEIGHT with rimF (TODO
// 207); the arms' thickness and the timing screws' heads went with it, which
// at 18,000 keeps the screws inside the rim's band. Below rimF = 0.317 that
// scaling would cut the arms and the screws under §50's stock floor, so each
// is held AT the floor (STOCK_MIN_U across) instead, and a screw at the floor
// stays inside the rim's band exactly while the rim itself is at or above the
// floor (0.55·t·rimF ≥ STOCK_MIN_U): the three floors meet at one rimF, which
// is the lightest balance this wheel can be (`rimFloorF`).
export function balanceWheelDims({ radius, thickness, rimF = 1 }) {
  const t = thickness;
  const fs = Math.max(rimF, STOCK_MIN_U / (0.4 * t));   // the arms' and screws' own factor, floored
  const rimO = radius, rimI = radius - t * 0.5;
  const screwLen = 0.3 + t * 0.16;                        // protrusion 0.3 + embedment (makeBalanceWheel says why)
  const screwR1 = t * 0.20 * fs, screwR2 = Math.max(t * 0.24 * fs, STOCK_MIN_U / 2);
  return {
    rim: { rO: rimO, rI: rimI, h: t * 0.55 * rimF },
    arm: { x: rimI * 2, y: t * 0.5, z: t * 0.4 * fs },
    screws: { n: 16, r1: screwR1, r2: screwR2, len: screwLen, rc: rimO - (screwLen / 2 - 0.3) },
    rimFloorF: STOCK_MIN_U / (0.55 * t),
  };
}
// TODO 207 — the balance is LIGHTENED to the spring the movement can carry.
// Its sustained swing is the energy each beat delivers against what the
// balance spends: (πk/2Q)θ² on everything but its pivots, where k = I·ω² goes
// with its INERTIA, and 2θ·μ·m·g·r on its pivots, which goes with its MASS.
// The barrel is already as large as the plate allows (DRUM_R_ACTUAL), so the
// rest of the gap to AMPLITUDE_TARGET_DEG comes out of the balance. Since
// TODO 242 the rim is the spec's RATE_TABLE row's (rateBalanceRow), each row
// solved the same way at its own rate, and since a faster row also has to START
// itself, "reaches the target" is "reaches the target and self-starts". The rim's
// WIDTH is not free: the stop work's pad is sized to the rim's underside
// annulus (HACK_PAD_TOP_R below), so the rim loses HEIGHT. The timing screws'
// heads and the arms' thickness scale with it, which keeps the screws inside
// the rim's band (HACK_SCREW_DROP stays positive) and the arms inside the
// rim. BAL_RIM_F is the HEAVIEST rim that still reaches the target, because a
// heavier balance is the steadier one against the escapement's
// disturbances. Searched in steps of BAL_RIM_STEP: at 18,000 0.645 sustains
// 200.4° nominal vertical, 0.650 sustains 199.1°. `equalisation` row 15 holds
// it on both sides: the target met and the balance self-starting at the
// nominal corner, vertical, and one step heavier failing either, so a lighter
// rim than needed fails the gate too.
// The metal comes off the rim's TOP: its underside stays where the full rim's
// was, so the balance's seat over the fork (L_BALANCE below), the stop work's
// contact plane (HACK_CONTACT_Z) and everything stacked above the balance keep
// their datum. RIM_H_REF is that full rim, and the datum it fixes.
export const BAL_RIM_F = rateBalanceRow(SPEC.vph).rimF;
export const RIM_H_REF = BAL_T * 0.55;           // the full rim — the seat's datum
export const RIM_H = balanceWheelDims({ radius: 0, thickness: BAL_T, rimF: BAL_RIM_F }).rim.h;   // rim height — balanceWheelDims' rim, the builder's own
// Balance mid-plane: the fork blank's TRUE top (L_FORK + FORK_HALF_Z) +
// margin + half the rim's own height. The rim's underside is the balance's
// deepest full-ring face, so this is the lowest the wheel can sit without
// fouling the fork.
// TODO 98: this used to read `FORK_T / 2` DIRECTLY, and that was a face no
// metal had. Measured, the fork's steel topped out 0.18 higher (the old boss
// cylinder at t·1.3, one of four z-heights in a six-solid part) and the rim's
// underside landed 0.0300 BELOW it — the margin was not reduced, it was
// negative, and the two parts missed each other only laterally, by 0.6001
// that nothing derived. The number here is arithmetically the same and no
// longer a coincidence: the fork is one blank cut to FORK_T overall, and
// `FORK_HALF_Z` is what the builder is ASSERTED to produce (main.js), so the
// margin below is the margin that exists.
// With the low escapement it lands FAR BELOW the plate band — the whole
// oscillator now lives in open air under the plate's cutaway.
// TODO 207 — RIM_H_REF, not RIM_H: the lightened rim keeps the full rim's
// underside (its metal comes off the top), so the underside is still exactly
// one margin over the fork and L_BALANCE is still the full rim's mid-plane —
// the balance group's datum, which the hairspring, the cock and the train's
// ceiling are stacked from.
export const L_BALANCE = L_FORK + FORK_HALF_Z + CLEAR_MARGIN + RIM_H_REF / 2;
// Impulse-pin world mid-plane — inside the fork's z-band, VERIFIED by the
// collision audit; it is pinned to the FORK, not the balance, and must not
// move when L_BALANCE does. makeBalanceWheel takes the wheel-centre→pin
// distance as `pinDrop` so the caller can hold this plane exactly.
export const PIN_PLANE_Z = L_FORK - 0.5;
export const L_HAIRSPRING = L_BALANCE + 1.2;
// makeHairspring height (its stud/terminal top out ≈0.7·H above mid-plane).
// TODO 207 — it scales with the balance it springs. The rate fixes k = I·ω²,
// and the ribbon's section is solved from k (main.js, TODO 25): a³·c ∝ k·L,
// with c the half-height. §218 derived the coil count (8) against the stock
// band at the 0.6 the ribbon stood at, and the stud post forbids a finer pitch
// (TODO 147). So when the lightened balance needs a softer spring, the ribbon
// keeps §218's thickness and loses HEIGHT in proportion to k. The oscillator
// gate holds the result inside real stock; a real hairspring of this
// thickness runs about this tall.
export const HAIRSPRING_H_REF = 0.6;   // the height the train's datum was solved at (TRAIN_CEILING_Z)
// TODO 291 — 0.3726 → 0.2015: the honest mainspring (r/e at the trade's floor) re-solved the 18,000 rim 0.645 → 0.36,
// which takes k from 7.6628e-8 to 4.1441e-8 N·m/rad (×0.54081, read off both builds' balanceDriveModel), so the
// height follows it, 0.3726 × 0.54081, to keep §218's 0.0239 mm ribbon.
export const HAIRSPRING_H = 0.2015;
// BALANCE COCK: a LOW bridge riding one margin over the hairspring
// stack, wherever that stack lands — with the low escapement that is
// ~4 under the three-quarter plate's band, so the cock (and the
// free-sprung dress on its face) stands entirely clear of the plate: no
// nesting, no shared band, no collision. The plate keeps its cutaway
// purely for the view of the oscillator below.
export const COCK_T = 0.8;
// §218 tier two — THE OVERCOIL'S PLANE. The last three quarters of a turn are
// raised so the ribbon's underside clears the spiral's top by the one margin:
// its centre sits H + CLEAR_MARGIN above the spiral's, and the stack's top is
// that plus half a ribbon. This is the stack cost the entry named — 0.63 u
// over the flat spring's 0.7·H — and everything that reads SPRING_TOP_Z (the
// cock's slab, the drum's top, the fusee band, the plate floor) moves with it
// by construction, which is the honest direction: a raised coil is metal in
// the stack, not a drawing.
export const HAIRSPRING_OVERCOIL_RAISE = HAIRSPRING_H + CLEAR_MARGIN;
export const SPRING_TOP_Z = L_HAIRSPRING + HAIRSPRING_OVERCOIL_RAISE + HAIRSPRING_H / 2;
// ...and the one thing that does NOT move with it. The going train's z
// stations — the drum's lid (the going ribbon's height, which §104's
// equalisation was solved on), the fusee's groove band (§61/§124), the
// chain's ceiling (TODO 53) and §47's arrest clocked against that corridor —
// were solved against the stack's top AS IT WAS, the flat spring's 0.7·H.
// Booted with them reading the raised top, §47 reported no legal beak
// azimuth at any of its 102 pad azimuths: a raised terminal on the balance
// is not a reason to re-cut the mainspring or re-clock the arrest, so those
// stations keep their datum here. The cock and the plate floor above the
// balance are what the overcoil is metal in, and they read SPRING_TOP_Z.
// TODO 207 applies the same rule a second time: a lighter balance and the
// shorter ribbon it is sprung with are not a reason to re-cut the mainspring
// either, so the datum is the reference ribbon's.
export const TRAIN_CEILING_Z = L_HAIRSPRING + HAIRSPRING_H_REF * 0.7;
// TODO 291 applies the rule a THIRD time, one level up. The honest mainspring
// lightened the balance again (rim 0.645 → 0.36) and the hairspring lost height
// with it (HAIRSPRING_H 0.3726 → 0.2015), which would lower SPRING_TOP_Z by
// 1.5·ΔH = 0.257 and with it the cock, the plate floor and every quoted length
// stacked on them. Booted that way, the stop-work star over the fusee cone lost
// its running fit (−0.057 a side, §329): the cone stands on the train's datum and
// the plate came down onto it. A lighter balance is not a reason to re-cut the
// plate stack, so the stack above the balance keeps the height it was solved at
// (TODO 207's spring), and the overcoil itself is cut at the real height, which
// leaves the cock that much more clearance over the spring. The depth the lower
// spring could buy is real, and spending it is a re-layout of the plate floor
// against the cone, not part of this fix.
export const HAIRSPRING_H_STACK = 0.3726;
export const SPRING_STACK_TOP_Z = L_HAIRSPRING + (HAIRSPRING_H_STACK + CLEAR_MARGIN) + HAIRSPRING_H_STACK / 2;
if (!(SPRING_TOP_Z <= SPRING_STACK_TOP_Z + 1e-12))
  console.warn(`TODO 291: the hairspring's top ${SPRING_TOP_Z.toFixed(4)} stands over the stack datum ${SPRING_STACK_TOP_Z.toFixed(4)} — the spring grew past the height the cock and the plate floor were solved at`);
export const COCK_SLAB_BOT = SPRING_STACK_TOP_Z + CLEAR_MARGIN;
export const COCK_SLAB_TOP = COCK_SLAB_BOT + COCK_T;
export const COCK_MID_Z = COCK_SLAB_BOT + COCK_T / 2;
// Dial plane (watch front, −z side). Part of the same depth budget: the
// motion-works crossing (Z_SETTING), reserve train (Z_RSV) and cannon pinion
// all pack between the plate's back face (−2) and this.
// §51 phase B: −7 → −7.5. The dial-side band grows half a unit to fund the
// strata re-spends the plate gap could not (selector sheet, disc body and
// fingers, the feeler slices, both springs — all measured z-thin). Assembly
// depth grows ≈ 0.19 mm, inside §39's asserted 2.5–12 envelope; the §2
// shared-budget position is recorded in the roadmap entry. Every
// dial↔movement coupling is tripwired, and this edit is deliberately made
// ALONE first so the tripwire list measures the real blast radius.
// §45 stage 0: −7.5 → −8.40. The alarm-release CAM SLEEVE's band (sleeve
// envelope 0.742 + one margin — arithmetic and agreement tripwire in
// main.js's §29/§45 chain block) is funded HERE, not out of the plate-side
// end gap: the chain below the heart grows by the same amount, so every
// member below the insertion keeps its solved world plane and the landing
// assert is untouched. 0.90 is the spend 0.8915 rounded up to the 0.01
// grid; the ≤0.009 residue rides the end gap. Assembly depth grows
// ≈ 0.34 mm, still inside §39's asserted 2.5–12 mm envelope.
// TODO 26 — Z_DIAL is the dial's BACK FACE, and every dial-side work stands
// off it (cannon pinion, jumper lifter, the alarm setting plane and band, the
// dial feet). It kept that job when the dial gained thickness, which is why
// giving the dial substance moved nothing behind it: the plate grows FORWARD,
// toward the viewer, out of z the movement did not previously spend.
// TODO 194: −8.40 → −9.13. The alarm follower's return SPIRAL needs its own
// band under the carrier flange (b = 0.5768, solved in main.js's §29 chain
// from the detent window, the spring steel's strain target and the coils'
// running-fit gap), and the flange→heart gap was one bare margin — so the
// chain grows b + CLEAR_MARGIN = 0.7268, funded here exactly as §45 funded the
// sleeve: every member below the insertion keeps its solved world plane, the
// total spend 1.6230 rounded up to the 0.01 grid (the 0.0070 residue rides MW_WHEEL_T, the
// stack's absorber). The fund-vs-spend tripwire in main.js holds both spends.
// The cross-frame members that span the dial move paid in their own
// currencies: the selector rod is 0.73 longer (ALARM_LINK_ROD_LEN_U) and its
// section with it, which forked the alarm link's fulcrum (the lug, main.js).
// TODO 222: −9.13 → −9.54. Follower-B's pin is locked into the alarm setting
// wheel now and pressed there by a GROUNDED blade under its arm (main.js,
// ALARM_PINB_BLADE), whose root sits on a stud on the carrier flange beyond the
// pin, sloped to pass one margin under the arm's pin end at full lift; and the
// selector rocker that lifts the pin pivots on that flange under the lock ring.
// The band→flange gap was one margin: the blade's root asks 0.4098 more (the
// rocker's hub 0.3399), inserted under follower-B's band (ALARM_B_BAND_SPEND)
// and funded here the §45 way — the total spend 2.0328 rounded up to the 0.01
// grid. The selector ring and the alarm link ride the dial frame and move with
// it (the selector rod is that much longer), as TODO 194's spend moved them.
// §278 landing 6: −9.54 → −8.96, the dial-side RECLAIM. The four spends above
// fund the centre column's chain, and since landing 5 that chain no longer ends
// in the detector: the disc, its seat, the reader and the feeler stand on their
// satellite, so the band they took under the sleeve at the centre is empty and
// the dial may come plate-ward by what the metal round that band allows. The
// satellite's stack, idler 1's pinion in the disc's plane (i1b), the hour wheel
// and the motion works keep their world planes (main.js reads DIAL_RECLAIM
// back into the chain under the sleeve, ALARM_FEELER_TOP), and everything hung
// from the dial comes down with it. What stops it, measured on built copies
// (tools/probe-278-dial-step.mjs and the station grid in §278 landing 6's
// record): once the release crank is re-sited (324°), the silence rocker's
// bar re-stacked, and the alarm link's hanger 3 jogged beside its arming blade
// rather than over it (the blade rides the dial-hung lay shaft, the jog's arm
// stands under the held beak's bar, and the gap between them, 0.1368 at no
// reclaim, closed one for one — main.js's alarmLinkHangerJog), the crank's cap stands over the satellite feeler's blade stud
// in plan and 0.7330 over it, so it meets the margin at 0.5830; the reclaim is
// that rounded DOWN to the fund's 0.01 grid (a boot tripwire at the crank holds
// the gap in [0.15, 0.16)). Next, 0.045 behind it, the sleeve's skirt meets
// i1b's tips at 0.6277 (asserted at i1b); no station of the drive's arc clears
// both the selector's third plate and the blade stud past 0.583.
export const DIAL_RECLAIM = 0.58;
// §325 landing 4 — THE RECLAIM WITHOUT THE ALARM (?alarm=0, ALARM_BUILT false). The four spends above are the alarm's
// own bands, and with the complication unbuilt none of their tenants stands between the plate-side works and the
// dial: the dial comes plate-ward until the first dial-hung member meets held metal of another unit at CLEAR_MARGIN,
// measured the §278 landing 6 way (tools/probe-278-dial-step.mjs, QUERY=alarm=0 RECLAIM=DIAL_RECLAIM_NO_ALARM) and
// rounded DOWN to the fund's 0.01 grid. The motion works hold their world planes (main.js MW_CEIL_LOCAL), so what
// stops the dial is the keyless works' setting wheel on the winding stem's plane, met at +0.997 past the alarm's
// 0.58 (the yoke's boss next, at +1.394): 0.58 + 0.99.
// TODO 289 landing 8 — THE FOLD'S TAIL STOPS IT FIRST. That measure read only meshes that were already built, and
// since TODO 289 the setting fold's tail hangs two bushes into the dial band: the rise's under E and the cap arbor's
// under D, each its shaft's second bearing (the rise's upper pivot over B and the cap's jewel are the first). At
// 1.57 neither had a station (the foot corner's outboard blank leans over E to 1.988 along the rise, the cap corner's
// inboard blank under D to 1.261), so both shafts ran in one bearing. The dial may come plate-ward only while each
// bush still sites at its floor length, L/D 1, a margin over the dial: the rise's binds, at z −8.4710 on stopwork-140,
// whose rise pivot is the larger (r 0.1778, the bare ?alarm=0 build's 0.1739 binds at −8.4627; the cap's −8.0914 on
// both). −8.4710 + 9.54 = 1.0690, rounded DOWN to the fund's 0.01 grid, and booted both sides: at 1.06 both builds
// site the bush, at 1.07 stopwork-140 does not (main.js refuses a bush under its floor, siteTailBearings' riseWhy).
// The no-alarm dial now stands 0.48 nearer the plate than the alarm's, where it stood 0.99: 0.51 u (0.193 mm) of the
// depth §325 took off the case goes back (the bare ?alarm=0 build 10.670 → 10.863 mm), and stopwork-140's free case
// (11.270 → 11.464 mm) stands over CASE_HEIGHT_MAX_MM, declared on its point as the form builds declare theirs.
export const DIAL_RECLAIM_NO_ALARM = 1.06;
export const Z_DIAL_WITH_ALARM = -9.54 + DIAL_RECLAIM;   // the dial plane the alarm's strata were solved against
export const Z_DIAL = ALARM_BUILT ? Z_DIAL_WITH_ALARM : -9.54 + DIAL_RECLAIM_NO_ALARM;
// The dial as MATTER. Real watch dials are brass sheet ~0.35–0.5 mm; 0.4 mm is
// mid-stock and the figure §50's own citations use for plate-like sheet. In
// §39's pin that is 0.4 / 0.379 = 1.06 units. The floor under it: a dial must
// be at least as thick as the sub-dial recess it carries (SUBDIAL_RECESS 0.5),
// or the wells punch through its back — which is precisely the defect TODO 26
// filed, a recess drawn as a protrusion because the sheet had no thickness to
// sink into.
export const DIAL_T = 0.4 / UNIT_MM;   // 1.056 u — 0.4 mm of brass
export const Z_DIAL_FACE = Z_DIAL - DIAL_T;  // the VISIBLE face, one plate forward
// TODO 26's second remaining row: the dial's thickness was ONE NUMBER, and a
// turned plate's is a profile. The profile a dial plate really carries at its
// rim is the EDGE BREAK — the chamfer that takes the arris off a turned brass
// edge — not a taper: a dial is parallel-faced over its field (the stepped and
// sector dials that are thinner in places are a STYLE, and this dial's raised
// chapter ring is applied, which is the other real way to get that look).
// 0.05 mm is the light break used on thin sheet (0.05–0.1 typical). Its
// ceiling is the stock itself: the break is taken off BOTH faces, so 2× must
// leave the rim a straight land — 0.4 − 2×0.05 = 0.30 mm, 75% of stock, and
// makeDial boot-asserts the rule rather than the number.
export const DIAL_EDGE_BREAK = 0.05 / UNIT_MM;  // 0.132 u
// The base plate's THICKNESS, hoisted from main.js (TODO 211) because the
// keyless plane below is derived from the plate's dial face and layout.js
// cannot read main.js. TODO 202 — the plate's two FACES are the datums, and
// the thickness is what lies between them. The movement side is z 0, which
// every train part, cock leg and pillar seats off (PLATE_TOP). The dial side
// is z −2.3: until TODO 202 the extrude's bevel stood proud of a nominal
// [−2, 0] slab, and the face it actually presented at −2.3 is what the whole
// dial-side stack was solved against (TODO 153's PLATE_BACK_FACE, §234's
// guard, TODO 172's pockets). The builder now cuts the finished plate, so the
// slab is declared as the metal those solves already stand on: 2.3 u =
// 0.872 mm, centred at −1.15.
export const BACK_PLATE_T = 2.3;
// KEYLESS PLANE — the stem/clutch/setting-wheel plane, on the DIAL SIDE of the
// base plate as in a real watch. Z_KEYLESS itself is DERIVED below HUB_COLLAR_R
// (search KEYLESS PLANE — DERIVED), because its ceiling is the stem stack's
// radius and the collars are now the second-widest member of it.

// ---------------------------------------------------------------------------
// Train ratios — the "ratios" third of the eventual solveLayout output. Tooth
// counts and modules per mesh: pure literals, the single source §22 (custom
// beat rate) needs to re-derive counts. The going train's counts exist to make
// the FOURTH wheel turn once per minute at F_BALANCE, so a different beat means
// re-solving THESE, not editing an angle somewhere downstream — which is the
// whole reason they want to live together as data. (SPEC.md's gear table is
// the prose version of this object.)
//
// Each entry is one MESH: a wheel of `teeth` driving a pinion of `pinion`
// teeth at `module` (the arrow in the comment). §13 step 3c retired the old
// flat names (barrelTeeth … fourthTeeth) and folded the pinion counts in —
// they used to be magic 10s and an 8 repeated in BOTH the pinion builders
// and tick()'s ratio chain; now builders and kinematics read this one table,
// so a ratio literally cannot disagree with the geometry that carries it.
export const TRAIN = {
  // §124 (TODO 46) — the first stage re-geared 8:1 → 120/7 = 17.143:1 so the
  // fusee turns once per 17 1/7 h and the 30 h reserve fits in 1.75 wraps —
  // TWO groove turns at pitch 1.389, ≥ 2× the chain stack, which is what
  // finally lets every link either sit upright or lean flush without
  // fouling the next turn (the packed 4-groove cut had a mid-band where no
  // chain pose existed). The centre distance is HELD — module derives from
  // it, 2·16.2/(120+7) = 0.25512 — so the center arbor does not move; the
  // wheel's pitch radius grows 14.40 → 15.307 and the 7-leaf pinion runs a
  // module inside the movement's existing practice (the escape mesh is cut
  // at 0.21).
  barrel: { module: (2 * 16.2) / (GREAT_WHEEL_TEETH + CENTRE_PINION_LEAVES), teeth: GREAT_WHEEL_TEETH, pinion: CENTRE_PINION_LEAVES }, // great wheel → center pinion
  center: { module: 0.30, teeth: 75, pinion: 10 }, // center wheel → third pinion
  third:  { module: 0.24, teeth: 80, pinion: 10 }, // third wheel → fourth pinion
  // fourth wheel → escape pinion: the ONE mesh the beat-rate spec re-gears
  // (§22, table above) — every other count is beat-independent. §204: the
  // module is the row's when it carries one (36,000 must, or it does not
  // fit the case) and the mesh's 0.21 otherwise, so the identity spec's
  // literal is unchanged and the fingerprint with it.
  // A row may name the module FLOOR ('floor': §50's MODULE_MIN_U) where its mesh is cut as fine as metal allows.
  fourth: { module: RATE_TABLE[SPEC.vph].module === 'floor' ? MODULE_MIN_U : (RATE_TABLE[SPEC.vph].module ?? FOURTH_MODULE_DEFAULT), teeth: RATE_TABLE[SPEC.vph].fourthTeeth, pinion: RATE_TABLE[SPEC.vph].escPinion },
};

// Keyless works + winding path (the SETTING side, not the going train).
export const KW_MODULE = 0.34;
// §234 step 3b — windPinionTeeth was 8, and TODO 138's two hard guards both
// fired the moment the stem was bored for real crown-stem stock rather than
// arbor stock: the pinion's own root cone had no web left over the fatter
// bore, and the crown-wheel pair kept none either (both fail at 8 AND 9 teeth,
// derived faceW 0.0000 — `tools/_scratch-kw-solve.mjs`'s sweep, kept in this
// comment because the probe was scratch). 10 is the smallest count whose
// derived face width clears §50's floor at the stock bore (faceW 0.4969
// against 0.3167) — the same "the bore floors the count, never sets it" rule
// §235 used for the alarm corner.
export const crownWheelTeeth = 20, windPinionTeeth = 10, settingWheelTeeth = 20;
// TODO 150 item 1 — minutePinionTeeth (8) retired with the minute pinion
// itself: it "meshed nothing" (§136) and existed only to carry its count
// into the hand-set ratio, which now reads SETTING_CAP_TEETH (also 8, so
// the value is unchanged) off the real closing mesh instead.
export const minuteWheelTeeth = 24;
// §136 — moved here from main.js, where it was declared BELOW the wheel it
// was (wrongly) listed against. TODO 150 item 3 corrected WHICH wheel the
// cap actually meshes: the motion works' MW_MINUTE_TEETH wheel (30 teeth,
// TODO 151's fix path), not the keyless works' own minuteWheelTeeth (24) —
// the false mate the keyless wheel was cut for until this fix. A wheel's
// face is generated by `m·min(mates)/4`, so listing this count among a
// wheel's mates changes ITS cut: the keyless minute wheel's generating
// radius was 0.68 with the false entry, 1.70 without it (measured tipR
// 4.535 → 4.285). Its siblings live here; so does it.
export const SETTING_CAP_TEETH = 8;
export const WIND_SPUR_TEETH = 24;

// Motion works — the 12:1 hour reduction. cannon → minute wheel, then minute
// pinion → hour wheel; the ratio falls out of the counts (see main.js), it is
// not asserted.
export const cannonPinionTeeth = 10;
export const MW_MODULE_1 = 0.3;                                 // cannon ⇄ minute wheel
export const MW_MINUTE_TEETH = 30, MW_PINION_TEETH = 8, MW_HOUR_TEETH = 32;

// The CO-AXIAL CENTRE STACK, and the dial bore it needs (§25 C's rattrapante
// arrangement: cannon pinion → hour tube → alarm tube, three members turning
// about one axis). Hoisted here from main.js because the solve below now
// depends on the outermost member: the sub-dial wells' inboard ceiling is the
// clearance this bore needs, so the two must not be able to drift apart.
// main.js imports these rather than recomputing them, and asserts the bore
// against the tube it is cut for.
export const HOUR_TUBE_INNER = (MW_MODULE_1 * cannonPinionTeeth) / 2 + MW_MODULE_1 + 0.25;
export const HOUR_TUBE_OUTER = HOUR_TUBE_INNER + 0.45;   // 0.45 wall
export const ALARM_TUBE_INNER = HOUR_TUBE_OUTER + 0.1;   // 0.1 running clearance on the hour tube (its bearing)
export const ALARM_TUBE_OUTER = ALARM_TUBE_INNER + 0.4;  // 0.4 wall
export const DIAL_CENTER_BORE_R = ALARM_TUBE_OUTER + 0.2; // the stack's outermost member passes with running clearance
// One wall thickness, shared by the dial's bore and its sub-dial pockets —
// the same 0.2 §25 C's well/setting-wheel form used, kept as one name so the
// two ceilings cannot disagree about how much brass a wall is.
export const DIAL_WALL_HALF = 0.2;
// The sub-dial wells' INBOARD ceiling: how close a well's ring may come to
// the dial centre. See the derivation at the per-well solve below — this is
// the bore, plus a wall, plus the one structural margin.
export const SUBDIAL_INBOARD_CLEAR = DIAL_CENTER_BORE_R + DIAL_WALL_HALF + CLEAR_MARGIN;
// §97 — what passes through a well's own pocket FLOOR, hoisted from main.js
// the same way the centre stack was when TODO 33 made the ceiling depend on
// the bore: the wells' radius is a SPEC dimension now, and its geometric
// FLOOR is this bore plus a wall plus the margin — the solve that bounds
// the radius and the geometry that drills the hole must read one source.
// Both members are built in main.js — the small-seconds display arbor's
// hand HUB and the reserve indicator arbor; ONE bore for both wells (one
// drill), sized by the larger member at the standing margin (makeDial
// circumscribes a hole's polygon, so the margin holds on the flats).
export const SECONDS_HUB_R = 0.9;
export const RSV_HAND_ARBOR_R = 0.4;
export const SUBDIAL_BORE_R = Math.max(SECONDS_HUB_R, RSV_HAND_ARBOR_R) + CLEAR_MARGIN;
// §97 — the wells' geometric FLOOR: below this the pocket cannot carry its
// own centre bore's wall. The retired finish knob's 0.5 minimum landed at
// 5.93 — four times this floor — a legibility choice wearing a geometry
// reason (§86's subject); the spec key declares the geometric floor and
// leaves the useless-but-legal band to the viewer.
export const SUBDIAL_FLOOR = SUBDIAL_BORE_R + DIAL_WALL_HALF + CLEAR_MARGIN;

// ---------------------------------------------------------------------------
// Planar layout inputs — the "positions" the tornado solve steps off. These
// are the pure ANGLES and one distance that decide where each arbor lands;
// the solve that consumes them (stepPos / the two-bar third-wheel solve /
// shift) is still interleaved in main.js and comes out in step 3. Editing one
// of these is how "move the crown to 3 o'clock" will eventually be a one-line
// change — once the solve reads a spec instead of module scope.
export const BARREL_STEP_DEG = -35;        // center sits down-right of barrel → barrel/crown exit viewed ~1:50
// §125 — the centre → fourth distance IS the small-seconds station, and it
// sits at the point that MAXIMIZES the seconds well under the furniture law
// (the owner's ask, 2026-08-20: as big as the centre pinion's keep-out and
// the railroad track allow). The well is bounded inboard by the keep-out and
// outboard by the rail, so it is largest where the two bounds MEET:
//
//     D4 = (railInnerR − DIAL_WALL_HALF − CLEAR_MARGIN
//           + SUBDIAL_INBOARD_CLEAR) / 2
//        = (41.15568279135727·(2·0.46)·0.87 − 0.2 − 0.15 + 3.55…) / 2
//
// printed at full precision below (dialRadius is the keyless-floored plate,
// FLAT over every station in play, so the closed form is a constant; the
// dial build asserts the two bounds still meet, which is what re-derives
// this number if the face ever moves). Well radius 14.5205 — its ring one
// margin off the rail's inner edge, its inner edge on the keep-out.
//
// TODO 125 RE-DERIVED IT, and that is the assert above doing its job rather
// than a number being retuned. Deleting the keyless meshes' undderived
// `+ 0.1` (see the siting solve) let the keyless cluster close onto its own
// pitch sums, and the keyless cluster is what FLOORS the plate: dialRadius
// fell 42.922914475499894 → 42.804991398276, the outboard bound followed it,
// and the station that maximizes the well moved with both. The assert fired
// with the two bounds 15.2278 against 15.1334 and named the closed form to
// re-derive from; re-derived, they meet again at 15.1806 to float noise.
// The well is 0.047 SMALLER than it was, which is the honest price of a
// plate that is no longer carrying 0.1 of nothing at each keyless mesh.
//
// TODO 136 RE-DERIVED IT AGAIN, the same way and for the same reason — which
// is the argument for keeping the assert rather than for distrusting the
// number. Cutting the two keyless corners as real bevels deleted a fictitious
// 0.55·windPinionR of rim overlap at each of them AND shortened the winding
// pinion to a cone, so the cluster the plate encloses got shorter twice over:
// dialRadius 42.804991398276 → 41.15568279135727, railInnerR 34.2620 → 32.9410,
// and the two bounds stood 15.1806 against 13.8345. Re-derived, they meet at
// 14.5205. The well is 0.673 smaller, which is what the plate stops carrying
// when the keyless works measure their own stations.
// Context that still binds the RANGE, from the Tier B measurement: the
// plate stays 42.9229 through station 22.90 and grows at 22.95; the
// two-bar closes at 23.55; the mid-band build asserts (side-sign 16–17 and
// the frame program's solves) are all live and re-measured silent at this
// station on the post-Tier-B tree. The menu's FAST rates still trade size
// for rate (the 96-tooth fourth outruns the keyless floor from ≈17.7 —
// at this station too; their spec rows record it).
//
// §234 step 3b RE-DERIVED IT A THIRD TIME, same reason again: the winding
// stem was cut to stem stock (windPinionTeeth 8 → 10, STEM_R to the stock
// floor), which re-cut BOTH keyless bevel corners and grew the cluster the
// plate encloses back out a little — dialRadius 41.15568279135727 →
// 41.51616090422663, railInnerR 32.9410 → 33.2295. The bounds stood
// 14.5205 against 14.8090; re-derived, they meet at 14.664767593871495.
// The well is 0.144 BIGGER than it was — the fatter winding stem asks more
// of the crown-wheel/setting-wheel pair's blanks than the arbor-stock pair
// gave back, and the plate carries that difference outward.
//
// §343 landing 2 — D4 IS A RATE ROW'S. A rate's balance sets its plate, and the
// station is derived at the plate it stands on, so a row whose balance grows the
// plate carries its own `d4` (RATE_TABLE), derived by the same closed form
// s = (K + SUBDIAL_INBOARD_CLEAR) / 2, K = outboard + s. At 14,400 A/h the r 11.5
// balance grows the plate (dialRadius 41.516 → 44.034, the balance binding it, not
// the station), the bounds stood 14.6648 against 16.6799, and they meet again at
// 15.6724 to float noise. Landing 1b had a variant keep the shipped D4; one D4
// cannot serve both plates (at 18,000's, 15.6724 stands inboard 15.6724 against
// outboard 14.8686 and §34's selector post meets the well). D4_SHIPPED is the
// shipped row's (14,400's since landing 3), the fallback for a row with none.
// The plate-margin law (solveKeyless's station term: measured swept radius + CLEAR_MARGIN, not the outline + 5 u)
// RE-DERIVED IT, by the same closed form at each row's plate. The rows' balances no longer grow the plate: measured, every
// driven row's balance metal stands inside the keyless floor, so all three plates are the keyless works' 41.516161 and
// all three stations meet at 18.214767593871496, §234 step 3b's value, in one iteration (the plate does not move with the
// station). The rows keep their own `d4`, so a row whose metal does set its plate again carries its own station.
// A FORM case keeps the old station term (main.js KEYLESS_INPUTS says why), so its plate is still the one each row's
// balance grows and its station is still the one landing 2 derived there: `d4Form`, the values the rows carried before.
export const D4_SHIPPED = 18.214767593871496, D4_SHIPPED_FORM = 19.222357121153717;
export const D4 = SPEC.caseShape ? (RATE_TABLE[SPEC.vph].d4Form ?? D4_SHIPPED_FORM) : (RATE_TABLE[SPEC.vph].d4 ?? D4_SHIPPED);
// §125 Tier B — THE RESERVE STATION'S OWN ANCHOR. Tier A had the reserve
// MIRROR the seconds station (the wells were one radius, so symmetry was the
// law); the mirror died the day the wells split. The owner's constraint is
// readability at a smaller size: the reserve keeps the §74/§97-era well it
// shipped with — the size every reading of the shipped face has proven —
// which under the grows-from-the-centre law (well = station −
// SUBDIAL_INBOARD_CLEAR) pins its STATION, not its radius. The literal is
// the pre-Tier-B station printed at full precision (the two-bar's landing
// for D4 15.5, which the Tier A mirror copied), so the whole reserve side —
// well, scale, needle, reduction train, and the alarm corner's neighbour
// clearances — is bit-identical to the shipped tree. ?rsvr= still overrides.
export const RESERVE_STATION_R = 15.500000000000002;
// §136 — THE RESERVE TRAIN'S PLAN-SPACE COUNTS, hoisted from main.js because
// the SETTING TRAVERSE now has to be sited against this train and is built
// ~7000 lines earlier. They are plan-space facts (counts and a module), which
// is what this file is for; the train's own build still owns everything
// derived from them.
//
// TODO 134 — THE COUNTS ARE SOLVED FROM THE RESERVE, not written for 30 h.
// What the traverse is sited against is stage one's CENTRE DISTANCE, rsvD0,
// never its counts (nothing in main.js reads them before the train is cut),
// so stage one's TOOTH TOTAL is the plan fact and its split is free: holding
// p0 + w1 at the shipped 36 holds rsvD0, and with it every siting solve.
// The shipped split is the 30 h movement's, and the solve prefers it.
export const RSV_STAGE1_SHIPPED = Object.freeze({ p0: 8, w1: 28 });
export const RSV_STAGE1_TEETH = RSV_STAGE1_SHIPPED.p0 + RSV_STAGE1_SHIPPED.w1;   // 36, the rsvD0 invariant
export const rsvModule0 = 0.34;
export const rsvD0 = (rsvModule0 * RSV_STAGE1_TEETH) / 2;
// The fewest leaves any pinion here may be cut with: the movement's own
// smallest pinion, the 6-leaf escape pinions RATE_TABLE runs at 28,800 and
// 36,000 (and the usual lower limit in watchwork — under six leaves the
// engaging action happens almost entirely before the line of centres).
// It is what makes the 30 h train 10:6 rather than 5:3: h/50 = 3/5 at
// 30 h, and the smallest multiple with a pinion of at least six leaves is
// 6/10.
export const PINION_LEAVES_MIN = Math.min(...Object.values(RATE_TABLE).map((r) => r.escPinion));
// The reserve reduction is a CONSEQUENCE of the dial, never a count: p0 turns
// RESERVE_BARREL_TURNS = h · pinion/teeth of the first stage lock to lock and
// the hand sweeps sweepDeg, so R = turns · 360/sweep (21/10 at 30 h on the
// 300° arc). Returned as an exact [num, den] so no float reaches a tooth count.
const _gcdN = (a, b) => (b ? _gcdN(b, a % b) : a);
export function reserveReduction(hours, sweepDeg) {
  const num = hours * TRAIN.barrel.pinion * 360, den = TRAIN.barrel.teeth * sweepDeg;
  const g = _gcdN(num, den);
  return [num / g, den / g];
}
// Every train that turns the hand by EXACTLY R, in the order the build should
// prefer them: the shipped stage one first (it is the one the 30 h movement
// was proven with), then the other splits of the same total, nearest the
// shipped p0 first; within one stage one, stage two at the smallest multiple of
// its reduced ratio whose smaller member meets PINION_LEAVES_MIN. Each further multiple
// is a finer stage two at the same centre distance, so the list is ordered by
// falling module — the build takes the first one its metal admits (the tooth
// floor, the bores), which is why this function knows no geometry. A count is
// an integer or it is not offered.
export function reserveTrainCandidates([rNum, rDen], { maxTeeth = 400 } = {}) {
  const out = [];
  const firsts = [];
  for (let p0 = PINION_LEAVES_MIN; p0 < RSV_STAGE1_TEETH - PINION_LEAVES_MIN; p0++) firsts.push(p0);
  firsts.sort((a, b) => (a === RSV_STAGE1_SHIPPED.p0 ? -1 : b === RSV_STAGE1_SHIPPED.p0 ? 1 : Math.abs(a - RSV_STAGE1_SHIPPED.p0) - Math.abs(b - RSV_STAGE1_SHIPPED.p0) || a - b));
  for (const p0 of firsts) {
    const w1 = RSV_STAGE1_TEETH - p0;
    // R = (w1/p0)(w2/p1)  ⇒  w2/p1 = R · p0/w1, reduced
    let a = rNum * p0, b = rDen * w1;
    const g = _gcdN(a, b); a /= g; b /= g;
    // Both members of stage two are held to the leaf floor: it is a STEP-UP
    // (p1 drives the smaller w2), so w2 is the member doing a pinion's work.
    for (let k = Math.ceil(PINION_LEAVES_MIN / Math.min(a, b)); k * (a + b) <= maxTeeth; k++)
      out.push({ p0, w1, p1: k * b, w2: k * a });
  }
  return out;
}
// §125 step 1 — THE ALARM CORNER'S DESIGN RADIUS. Until §125 the corner's
// default read dialRadius·0.39 — a FACE proportion carrying a dimension whose
// real constraint is the winding CLUTCH: §74 tier B proved the corner cannot
// move outward (the chains size themselves, the bearing sweep refuses, the
// two-circle root is symmetric, the climb is the clutch and cannot be
// unpinned), and §125 measured the clean travel at under 0.37 — at +0.37 the
// i2 ⇄ winding-climb clearance is spent (need 0.15; +0.09 short at 15.77,
// −0.06 at 16.00). So the default could not survive its own input changing:
// grow the dial 1% and the corner walked into a −0.57 foul with the movement
// untouched (§98's finding, arriving from the dial's side). The value is the
// §74-proven station itself — bit-equal to the old default at the shipped
// plate (plateR·0.92·0.39, printed at full precision), so pinning it moves
// nothing; it just stops moving when its neighbours do. ?alarmr= (§98) still
// overrides for exploration.
export const ALARM_CORNER_R = 15.400741713809364;
export const ESCAPE_STEP_DEG = -57.9;      // escape at viewed ~6:25
export const BALANCE_STEP_TARGET_DEG = 44.6; // balance at viewed ~8:00 — a TARGET; the feasible angle is solved in main.js

// ---------------------------------------------------------------------------
// solveLayout (§13 step 3) — the tornado solve as a PURE FUNCTION. Everything
// the solve consumes arrives as an argument: the walk angles and D4 (the
// spec), the mesh centre-distances (pitch-radius sums), and — crucially — the
// SWEPT RADII the balance-clearance solve binds on. Those are measured from
// the built meshes by the CALLER (vertex max: bevels and screw-tip corners
// are real, boxes over-report — the shipped lesson), because measuring is
// main.js's job and purity here means "same inputs, same outputs", not
// "pretends geometry doesn't exist". Called twice with different specs in
// one process, it returns two independent layouts — which is the §13
// regression suite: the current spec must reproduce the fingerprint
// baseline's positions exactly.
//
// Returns { P, BALANCE_STEP_DEG, forkBaseAngle, PIN_AIM } — the shifted
// position table and the three byproducts the build consumes downstream.
// Every expression is ported VERBATIM from the in-line solve so the
// floating-point sequence (and therefore the geometry fingerprint) is
// bit-identical.
export function stepPos(prev, angleDeg, dist) {
  const a = angleDeg * (Math.PI / 180);
  return { x: prev.x + Math.cos(a) * dist, y: prev.y + Math.sin(a) * dist };
}

// §94 tier A — THE TWO-BAR'S CLOSURE WINDOW, from the two bars themselves.
// The centre→third→fourth linkage is a triangle whose two fixed sides are the
// mesh centre distances d1CT (centre wheel ⇄ third pinion) and d2TF (third
// wheel ⇄ fourth pinion); the third side is d4. A triangle exists iff
//
//     |d1CT − d2TF| ≤ d4 ≤ d1CT + d2TF
//
// and outside that the wedge's `acos` argument leaves [−1, 1], so every
// position downstream of the third wheel is NaN. At the shipped radii the
// window is 1.95 ≤ d4 ≤ 23.55 (roadmap §74, measured; the first NaN observed
// at d4 24 is that upper bound plus float slack — the bound itself is exact).
// Both ends are DEGENERATE rather than merely tight: the three arbors go
// collinear there, which is not an arrangement anybody would cut. This
// returns the mathematical window; its two consumers say what they do at the
// edges (solveLayout falls back to D4, reconfigure mode refuses).
export function d4Window(radii) {
  const d1CT = radii.centerWheel + radii.thirdPinion;
  const d2TF = radii.thirdWheel + radii.fourthPinion;
  return { min: Math.abs(d1CT - d2TF), max: d1CT + d2TF, d1CT, d2TF };
}

export function solveLayout({
  barrelStepDeg = BARREL_STEP_DEG,
  d4 = D4,
  escapeStepDeg = ESCAPE_STEP_DEG,
  balanceStepTargetDeg = BALANCE_STEP_TARGET_DEG,
  radii,          // { barrel, centerPinion, centerWheel, thirdPinion, thirdWheel, fourthPinion, fourthWheel, escapePinion }
  escToBalance,   // escape arbor → balance arbor
  palletStone,    // escape arbor → fork pivot, along the escape→balance line
  swept,          // { great, center, third, fourth, escape, balance } — measured swept radii
  clearMargin = CLEAR_MARGIN,
  warn = () => {},
  trace = null,   // { tried: [] } — the build-replay record (main.js BUILD_LOG): every balance angle `ok` judged, in the final frame
}) {
  const DEG2RAD = Math.PI / 180;
  const barrelPos = { x: 0, y: 0 };
  const centerPos = stepPos(barrelPos, barrelStepDeg, radii.barrel + radii.centerPinion);
  // centre→third→fourth two-bar: the fourth lands EXACTLY d4 below the centre.
  const d1CT = radii.centerWheel + radii.thirdPinion;
  const d2TF = radii.thirdWheel + radii.fourthPinion;
  // §94 tier A — d4 is a URL spec key now, so a value the two-bar cannot
  // close can arrive from a hand-typed link (reconfigure mode refuses those
  // against d4Window before they ever get here). A NaN layout is not a
  // degraded answer, it is NO answer — every position downstream of the
  // third wheel goes NaN and the build has nothing to stand on — so the
  // solve REPORTS the refusal with its numbers (rule 6) and keeps the
  // designed D4 rather than clamping onto a collinear degeneracy.
  // Identity passes no d4 at all, so this compares D4 against a window it
  // sits well inside and the value is untouched.
  const w = d4Window(radii);
  let d4e = d4;
  if (!(d4 >= w.min && d4 <= w.max)) {
    warn(`d4 ${d4} is outside the centre→third→fourth two-bar's closure window `
      + `[${w.min.toFixed(2)}, ${w.max.toFixed(2)}] (bars ${w.d1CT.toFixed(2)} and ${w.d2TF.toFixed(2)}) `
      + `— the triangle does not close, so the layout keeps the designed D4 ${D4}`);
    d4e = D4;
  }
  const thirdWedgeDeg =
    Math.acos((d1CT * d1CT + d4e * d4e - d2TF * d2TF) / (2 * d1CT * d4e)) / DEG2RAD;
  const thirdPos = stepPos(centerPos, -90 - thirdWedgeDeg, d1CT);
  const fourthPos = { x: centerPos.x, y: centerPos.y - d4e };
  const escapePos = stepPos(fourthPos, escapeStepDeg, radii.fourthWheel + radii.escapePinion);
  // BALANCE_STEP_DEG — solved from the swept-radius clearance constraint.
  const rBal = swept.balance;
  const obstacles = [
    { pos: barrelPos, rr: swept.great + rBal + clearMargin },
    { pos: centerPos, rr: swept.center + rBal + clearMargin },
    { pos: thirdPos, rr: swept.third + rBal + clearMargin },
    { pos: fourthPos, rr: swept.fourth + rBal + clearMargin },
    { pos: escapePos, rr: swept.escape + rBal + clearMargin },
  ];
  const ok = (deg) => {
    const p = stepPos(escapePos, deg, escToBalance);
    const clear = obstacles.every((o) => Math.hypot(p.x - o.pos.x, p.y - o.pos.y) >= o.rr);
    if (trace) trace.tried.push({ x: p.x, y: p.y, ok: clear });   // read only: the verdict is the expression above, unchanged
    return clear;
  };
  // TODO 196 — THE ANSWER IS THE EDGE, NOT THE SEARCH. The constraint: an
  // infeasible target walks out to the nearest clear angle, and that angle is a
  // property of the OBSTACLES alone, so every target that walks to one edge
  // must land on one station, bit for bit.
  //
  // Fixed halvings from the target were rejected because they cannot do that:
  // the search stopped after 40 halvings of a bracket measured FROM the target,
  // so its last bits were a function of where it began — the default 44.6 and
  // `?balstep=60` both reached the edge at 43.7635° and stood 9.2e-14 apart.
  // Nor is bisecting to float adjacency enough: `ok`, evaluated through
  // cos/sin, FLICKERS over about 4 ulps at the edge (measured: 44.6 and 44.2
  // settle 4 ulps apart that way), so a bisection lands on whichever flicker
  // its bracket happens to straddle.
  //
  // So the search only decides WHICH obstacle binds. The edge is that
  // obstacle's own tangency in closed form — the balance's circle about the
  // escape arbor (radius R = escToBalance) meets the keep-out circle (radius
  // rr, centre D from the escape at bearing β) where
  // cos(θ − β) = (R² + D² − rr²) / 2RD — and ulp-stepping outward from it
  // finds the first angle `ok` accepts, which steps over the flicker. Both
  // read only the obstacle, never the target. No tolerance is chosen: the
  // stopping rules are float adjacency and `ok` itself. (The three-quarter
  // plate's rim had turned those 9.2e-14 into a 0.0065 move; its own half of
  // the fix is in makeThreeQuarterPlate.)
  const nextOut = (() => {
    const f = new Float64Array(1), b = new BigInt64Array(f.buffer);
    return (x, s) => {
      if (x === 0) return s * Number.MIN_VALUE;
      f[0] = x; b[0] += (x > 0) === (s > 0) ? 1n : -1n; return f[0];
    };
  })();
  // A ceiling on the outward walk, not a tolerance: 4096 ulps of a station
  // angle near 44° is 3e-11°, three orders past the measured 4-ulp flicker, so
  // reaching it means the closed form named the wrong edge — reported, below.
  const EDGE_WALK_ULPS = 1 << 12;
  const edgeAt = (good, bad, s) => {
    for (;;) {
      const m = (good + bad) / 2;
      if (m === good || m === bad) break;
      if (ok(m)) good = m; else bad = m;
    }
    const pb = stepPos(escapePos, bad, escToBalance);
    let best = null;
    for (const o of obstacles) {
      if (Math.hypot(pb.x - o.pos.x, pb.y - o.pos.y) >= o.rr) continue; // not the one that binds
      const dx = o.pos.x - escapePos.x, dy = o.pos.y - escapePos.y;
      const D = Math.hypot(dx, dy);
      const c = (escToBalance * escToBalance + D * D - o.rr * o.rr) / (2 * escToBalance * D);
      if (!(c >= -1 && c <= 1)) continue;
      const beta = Math.atan2(dy, dx) / DEG2RAD, alpha = Math.acos(c) / DEG2RAD;
      for (const th of [beta + alpha, beta - alpha]) {
        const t = th + 360 * Math.round((good - th) / 360);
        if (!best || Math.abs(t - good) < Math.abs(best - good)) best = t;
      }
    }
    if (best === null) return good;
    let at = best;
    for (let k = 0; k < EDGE_WALK_ULPS && !ok(at); k++) at = nextOut(at, s);
    if (!ok(at)) {
      warn(`balance step: the closed-form edge ${best} did not reach a clear double within ${EDGE_WALK_ULPS} ulps — keeping the bisection's ${good}`);
      return good;
    }
    return at;
  };
  let BALANCE_STEP_DEG;
  if (ok(balanceStepTargetDeg)) {
    BALANCE_STEP_DEG = balanceStepTargetDeg;
  } else {
    const edge = (s) => {
      let hi = 0.25;
      while (hi <= 90 && !ok(balanceStepTargetDeg + s * hi)) hi += 0.25;
      if (hi > 90) return null;
      const at = edgeAt(balanceStepTargetDeg + s * hi, balanceStepTargetDeg + s * (hi - 0.25), s);
      return { at, dist: Math.abs(at - balanceStepTargetDeg) };
    };
    const down = edge(-1), up = edge(1);
    if (!down && !up) {
      warn('balance step: no clear angle about the escape arbor — leaving the target');
      BALANCE_STEP_DEG = balanceStepTargetDeg;
    } else {
      BALANCE_STEP_DEG = (!up || (down && down.dist <= up.dist)) ? down.at : up.at;
    }
  }
  const balancePos = stepPos(escapePos, BALANCE_STEP_DEG, escToBalance);
  // Fork pivot on the escape→balance line; pin aim at mid-swing.
  const toBalance = { x: balancePos.x - escapePos.x, y: balancePos.y - escapePos.y };
  const toBalanceLen = Math.hypot(toBalance.x, toBalance.y) || 1;
  const uBalance = { x: toBalance.x / toBalanceLen, y: toBalance.y / toBalanceLen };
  const forkPivotPos = { x: escapePos.x + uBalance.x * palletStone, y: escapePos.y + uBalance.y * palletStone };
  const forkBaseAngle = Math.atan2(uBalance.x, -uBalance.y);
  const PIN_AIM = Math.atan2(forkPivotPos.y - balancePos.y, forkPivotPos.x - balancePos.x);
  const dialCenterXY = { x: centerPos.x, y: centerPos.y };
  // Recenter on the CENTER-WHEEL arbor (dial concentric with the plate).
  const centroid = { x: centerPos.x, y: centerPos.y };
  const shift = (p) => ({ x: p.x - centroid.x, y: p.y - centroid.y });
  const P = {
    barrel: shift(barrelPos), center: shift(centerPos), third: shift(thirdPos),
    fourth: shift(fourthPos), escape: shift(escapePos), balance: shift(balancePos),
    fork: shift(forkPivotPos), dial: shift(dialCenterXY),
  };
  // §33 step 1 — CROWN AZIMUTH, by rigid rotation of the solved layout
  // about the centre arbor (the dial's axis): the movement turns in its
  // case while the dial's 12 stays up — the operation a casing watchmaker
  // actually performs. Every internal centre distance, mesh and clearance
  // is rotation-invariant, which is exactly why this is STEP 1: the train
  // stays proven, and what genuinely changes is the layout's relation to
  // the DIAL-ANCHORED world — the alarm cluster's corner, the reserve
  // sub-dial at 12, the case furniture — which is where §33's validity
  // verdicts live. (§13's "decouple the stem and re-solve the keyless
  // cluster" remains the deeper step 2.)
  //
  // The angle outputs rotate with the frame; the step angles between
  // members are relative and do not. Identity (crownAzDeg null) skips the
  // transform entirely, so the shipped spec stays BIT-exact — a rotation
  // by zero still churns floats, and the fingerprint gate would see it.
  let forkBaseOut = forkBaseAngle, pinAimOut = PIN_AIM, rotApplied = 0;
  if (SPEC.crownAzDeg !== null) {
    const dAz = SPEC.crownAzDeg * DEG2RAD - Math.atan2(P.barrel.y, P.barrel.x);
    if (dAz !== 0) {
      const c = Math.cos(dAz), s = Math.sin(dAz);
      for (const k of Object.keys(P)) {
        const p = P[k];
        P[k] = { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
      }
      forkBaseOut += dAz;
      pinAimOut += dAz;
      rotApplied = dAz;
    }
  }
  // rotAppliedRad: §33 step 3's handles map pointer azimuths back into the
  // solver's (unrotated) frame — the one place the applied rotation must
  // be visible downstream.
  // The replay trace is mapped into the final frame (the recentring shift, then the crown's rotation) the same way P was,
  // AFTER P is built, so no float of the layout itself is touched.
  if (trace) {
    const c = Math.cos(rotApplied), sn = Math.sin(rotApplied);
    const toFinal = (q) => { const r = shift(q); return { x: r.x * c - r.y * sn, y: r.x * sn + r.y * c }; };
    trace.tried = trace.tried.map((t) => ({ ...toFinal(t), ok: t.ok }));
    trace.centre = P.escape; trace.chosen = P.balance;
    trace.obstacles = obstacles.map((o) => ({ ...toFinal(o.pos), r: o.rr - rBal - clearMargin }));
  }
  return { P, BALANCE_STEP_DEG, forkBaseAngle: forkBaseOut, PIN_AIM: pinAimOut, rotAppliedRad: rotApplied };
}

// ---------------------------------------------------------------------------
// Keyless-works frame constants (§13 step 3b) — the DECLARED spec of the
// stem-side cluster, hoisted beside the counts that gear it. The distances
// derived from these come out of solveKeyless below.
// ---------------------------------------------------------------------------
export const CROWN_PULL_DIST = 5; // stem/crown outward slide when pulled to set
export const SL_C = 10;        // setting-lever pivot's lateral offset from the stem axis
// The keyless winding idler's tooth count — hoisted to a NAMED export at
// §112: it is the movement's proven idler stock, and the alarm winding
// idlers' floor now cites it (TODO 15's gauge cannot read the 12-tooth
// wheel the collapsed span's reach floor alone would cut). The derivation
// note lives at its consumption in solveKeyless below.
export const KW_WIND_IDLER_TEETH = 18;
export const SL_TAIL = 6;      // lever tail arm length (pivot → post)
// (GROOVE_LOCAL — the stem's setting-lever groove station — moved below
// the TODO 50 clutch constants: since the split it DERIVES from the
// clutch spine's outboard reach.)
// The yoke pivot's lateral offset from the stem axis. TODO 214 moved the pivot
// to the LEVER'S side of the stem (it stood on the far side, its body and boss
// inside the minute wheel — TODO 223), mirrored across the stem line at the same
// offset, so the fork's arm (YOKE_ARM), its bearing on the hub collars
// (YOKE_BEARING_LATERAL) and the collars' radius are untouched: every one of
// them is a function of the lateral distance alone, and the prong's polygon is
// symmetric about the arm.
export const YK_C = 7.5;

// ---------------------------------------------------------------------------
// The stem's ONE-WAY (TODO 50 / BUILT §149) — a Breguet-style saw FACE coupling between
// the fixed winding pinion and the sliding clutch, the joint every real
// keyless works puts there. The spec solver and its two laws live HERE, at
// the bottom of the module graph, because three consumers need the one
// arithmetic: geometry.js cuts the rings from it, main.js's tick rides it,
// and this module's own keyless solve needs the tooth height to place the
// clutch's stroke (swDist and the yoke's tracked band both shift by the
// clutch's home offset). Movement-independent on purpose — the alarm stem
// states the same debt and is this code's second customer when its turn
// comes.
//
// Every quantity is derived (rule 1):
//   · tan α = rampOverFriction · μ — at the friction cone's edge camming
//     and jamming are the same event, so the ramp stands at twice it and
//     a backward crown CAMS the clutch out decisively instead of wedging.
//   · toothH = tan α · (pitch arc at rMean) · rampFrac — the rise the ramp
//     makes across its own arc; height is a consequence of the angle.
//   · valleyFrac > tipFrac ON PURPOSE: the (valleyFrac − tipFrac) pitch
//     fraction is the coupling's BACKLASH — under drive the faces bear
//     while the ramps hold daylight, so the only coplanar working contact
//     is the declared one (the coplanar-solids case the proximity
//     instruments misread).
// ---------------------------------------------------------------------------
export function sawCouplingSpec({ rOut, rIn, teeth, rampOverFriction = 2, mu = MU_STEEL,
                                  tipFrac = 0.15, valleyFrac = 0.30 }) {
  const rMean = (rOut + rIn) / 2;
  const pitch = (Math.PI * 2) / teeth;          // rad of relative angle per tooth
  const rampFrac = 1 - tipFrac - valleyFrac;    // the ramp takes what the flats leave
  const tanAlpha = rampOverFriction * mu;
  const toothH = tanAlpha * (pitch * rMean) * rampFrac;
  const backlashFrac = valleyFrac - tipFrac;    // free play, as a fraction of a pitch
  return { rOut, rIn, rMean, teeth, pitch, tipFrac, valleyFrac, rampFrac,
           tanAlpha, toothH, backlashFrac };
}

// Tooth-top height above the ring's base plane at local pitch fraction
// v ∈ [0,1): valley flat → ramp → tip flat, the drive face being the step
// back to the valley at v = 1⁻. The LOCAL +v direction is the direction the
// profile climbs; which world sense that is belongs to the consumer's
// mounting, not to this law.
export function sawProfileAt(spec, v) {
  const u = ((v % 1) + 1) % 1;
  if (u < spec.valleyFrac) return 0;
  if (u < spec.valleyFrac + spec.rampFrac)
    return spec.toothH * ((u - spec.valleyFrac) / spec.rampFrac);
  return spec.toothH;
}

// The coupling's one-sided ride law: the smallest axial LIFT (extra
// separation above the seated gap) that lets the two rings coexist at
// relative angle delta (rad) from the seated index. Solved by sampling the
// two profiles against each other — the same law the meshes are cut from,
// so this is the §99 "smallest lift that clears" answered from the source
// profile rather than from a re-implementation. Seated (delta inside the
// backlash) the lift is 0; camming (delta climbing the ramps) it rises to
// toothH and snaps at the next pitch.
export function sawCouplingLiftAt(spec, delta) {
  const P = spec.pitch;
  const d = (((delta % P) + P) % P) / P;        // relative shift, pitch fractions
  const S = 96;                                 // samples per pitch — the profile is piecewise linear, this over-resolves every knee
  let need = 0;
  for (let i = 0; i < S; i++) {
    const v = i / S;
    // ring A's tooth top at v, facing ring B's top at (v − d) mirrored: the
    // facing ring runs its profile in the OPPOSITE local sense (it was
    // flipped to face us), so its height at shared azimuth v is prof(d − v).
    const sum = sawProfileAt(spec, v) + sawProfileAt(spec, d - v);
    if (sum > need) need = sum;
  }
  return Math.max(0, need - spec.toothH);       // seated interference is exactly toothH (tip in valley)
}

// TODO 115 — THE SEAT INDEX OF A MIRRORED PAIR. `sawCouplingLiftAt` above and
// the mounting convention beside it are written for a pair cut `sense: +1`,
// where relative index 0 IS the drive faces bearing and the BACKLASH runs from
// there to `backlashFrac`. Mirroring the cut — which is what reversing the
// movement costs this joint, since the faces have to move to the other flank —
// swaps the two ends of that window: the mirrored pair's faces bear at its FAR
// end. So a mirrored pair is clocked by exactly the backlash, and the ride law
// is read at the same offset.
//
// ONE number, in the metal and in the law. Measured on the built pair, the two
// can be given different offsets and the coupling then rides a coupling that is
// not there: at clocking 0.075·pitch with the law unshifted every column of
// `stemClutchHandoff` still passed while the camming pose stood 0.0256 off its
// contact — inside the 0.03 tolerance, and wrong. With both at this offset the
// same pose measures 0.0003.
export const sawSeatOffset = (spec, sense) => (sense < 0 ? spec.backlashFrac * spec.pitch : 0);

// The going stem's instance of the coupling, as DIMENSIONS (the alarm's,
// when built, declares its own):
//   · SAW_TEETH = windPinionTeeth — one saw tooth per leaf, the classic
//     cut: the coupling's pitch equals the pinion's leaf pitch, so the
//     assembly clocking is leaf-aligned, and the knob's lost motion after
//     a reversal is one leaf (2π/8 = 45° at the knob — the crown is direct
//     on the stem, nothing gears the feel).
//   · ring radii: rOut = the pinion's PITCH radius (the coupling is cut on
//     the pinion's own hub face, inside the silhouette the stem already
//     sweeps — no new radius near the crown-wheel mesh); rIn = the stem
//     plus a §50 pivot-floor wall.
//   · STEM_CLUTCH_OFF — the clutch rim's home offset outboard of the
//     pinion's centre: half the pinion, the two ring bases, the seated
//     tooth interleave (one toothH), half the rim. The keyless solve adds
//     it to the setting-wheel station and the yoke's tracked band, which
//     is the whole P3 cost of the split, paid in position space.
// §234 — STEM STOCK, the floor a stem is CUT from (TODO 145 group B). Real
// stems are threaded to the tap series — tap 7 is ⌀0.70 mm, tap 8 ⌀0.80,
// 9 ⌀0.90, 10 ⌀1.00 — and tap 7 is the smallest a stem is cut to; the thread
// is the stem's thinnest station, so a shaft under it is not stem stock at
// all. Declared as a RADIUS in units because every stem here is built as a
// cylinder of one, and only the floor is declared because only the floor
// has a consumer: the alarm pusher (main.js, ALARM_PUSH_STEM_R) is cut to it;
// the other group-B bars land one at a time against the same number.
export const STEM_STOCK_MIN_MM = 0.70;
export const STEM_STOCK_R_U = STEM_STOCK_MIN_MM / 2 / UNIT_MM;   // 0.924 u
// §234 step 3b — the WINDING stem, cut from stem stock. It was `STEM_R = 0.45`,
// a bare literal at L/D 35.3 (the census bar is this shaft plus the winding
// crown, `tools/probe-234-*`'s convention: `turning` clusters the coaxial
// pair). The turning target alone would ask r 0.884 (barLen 31.81 u / 36), but
// the stock floor is wider and governs, exactly as the alarm pusher's did — the
// winding crown IS the primary crown the hand turns, so this is the one stem
// in the movement stock most obviously has to fit. `main.js` asserts the
// bore/tooth-count chain this radius drives (KW_PIN_BORE, KW_BEVEL) against
// the live spec.
export const STEM_R = STEM_STOCK_R_U;
// TODO 136 — THE TWO STEM MEMBERS ARE CONES NOW, so their stations are planes of
// a cut, not halves of a declared thickness. Both keyless corners are Σ = 90°
// bevels (crown wheel ⇄ winding pinion, setting wheel ⇄ clutch rim), and a
// bevel's blank is measured from the pair's shared APEX — which sits where the
// wheel's vertical axis crosses the stem. These are the four planes this file's
// stack arithmetic needs, all of them `bevelToothSpec` outputs at KW_MODULE with
// the counts and bores main.js cuts to:
//
//   pinFaceOut = pin.zWebHi              — the pinion's big-end web face
//   rimFaceOut = rim.zWebLo              — the clutch rim's small-end web face
//   rimBack    = rim.zWebHi − rim.zWebLo — the rim's whole axial stock
//   rimTip     = rim.zWebLo − rim.zTipLo — its tooth tips, outboard of that face
//
// They are LITERALS here and only here, because layout.js cannot import
// geometry.js (the dependency runs the other way, and the cycloidal tooth solve
// the cone's root angle needs lives there). main.js therefore ASSERTS every row
// against the spec it actually cuts — CLAUDE.md's rule for a figure an
// instrument also computes. A drifted row is a boot warning, not a silent move.
//   setTipR    = the setting wheel's blank reach from its own axis — the fifth
//                row, and the one the CLUTCH's body has to stand clear of at
//                full pull (see YOKE_FORK_OUT)
//   tipR       = the winding pinion's and clutch rim's tip circle about the
//                stem (both cut to windPinionTeeth at KW_MODULE, so one
//                figure) — the keyless plane's ceiling (TODO 211, Z_KEYLESS)
// §234 step 3b re-cut all five: windPinionTeeth 8 → 10 moves BOTH corners
// (the crown-wheel pair through mateTeeth, the setting corner through the
// clutch rim, which is cut to windPinionTeeth's own count) and KW_PIN_BORE
// grew with the stem. main.js's own assert is what keeps these honest — a
// drift here is a boot warning, not a silent one.
export const KW_BEVEL = {
  pinFaceOut: 3.539488,
  rimFaceOut: 3.123955,
  rimBack: 0.415533,
  rimTip: 0.147443,
  setTipR: 3.517064,
  tipR: 1.754052,
};
// The pinion's COUPLING BOSS — the turned shoulder outboard of its cone that
// carries the saw ring. It exists because the crown wheel's rim overhangs the
// cone's own outboard face: a ring point at radius 1.017 from the stem stands
// only 0.016 clear of the wheel's 3.5177 tip circle, so the ring has to move
// out. The clearance alone asks 0.134; the §50 stock floor asks more and wins,
// which is why this is STOCK_MIN_U rather than the clearance expression. main.js
// asserts the clearance the boss must buy.
export const WIND_PINION_BOSS = STOCK_MIN_U;
export const STEM_SAW_SPEC = sawCouplingSpec({
  rOut: (KW_MODULE * windPinionTeeth) / 2,
  rIn: STEM_R + PIVOT_MIN_U,
  teeth: windPinionTeeth,
});
export const SAW_BASE_T = STOCK_MIN_U; // each ring's base — the §50 wheel floor
// The clutch's ring is cut radially INSET by the movement's running fit
// (0.05 — the winding idlers' 0.5 bore on a 0.45 stud, the fit genevaSpec
// already cites): identical radii would put both rings' walls on ONE
// cylinder through the interleaved band, which every proximity instrument
// misreads as burial. The profile is shared; only the skirts differ.
export const SAW_FIT = 0.05;
// Each ring's base SINKS one SAW_FIT into its carrier's face (pinion face,
// rim inboard face) — the same 0.05 quantum, spent as enclosed metal instead
// of a running gap, so neither joint is a coincident-cap knife edge (the
// coplanar case the proximity instruments cannot arbitrate; TODO 53's
// windTop weld is the precedent). The seated stack must SUBTRACT both
// sinks or the working faces stand 2×SAW_FIT apart at slip 0 — the first
// cut did exactly that, and the handoff tier read the backlash and camming
// poses 0.05–0.09 open against the ride law.
// (STEM_CLUTCH_OFF itself moved below the fork-band constants it now
// stacks over — the RIM leads the clutch and the fork band sits INBOARD
// of it, so the pinion→rim distance includes that band.)
// The stem's SQUARE, mirrored — main.js cuts the sleeve's own bore (and,
// since §234 step 3b's collar fix, the hub collars' bore too) to the
// square's side (STEM_R·√2·0.98, "a hair under inscribed so the corners
// stay inside the stem's own silhouette") plus one SAW_FIT running fit,
// exactly main.js's local `sqHole`. layout.js cannot import geometry.js's
// or main.js's locals (the dependency runs the other way), so this is a
// MIRROR of that arithmetic, in the corner-reach form the radii below
// need (a bore's own farthest point from the axis is its half-diagonal,
// side/√2 = side·√2/2). main.js asserts the built `sqHole` against it at
// boot (rule 1's "constant DERIVED, with the constraint in the comment",
// applied to a mirrored formula rather than a picked number).
export const STEM_SQ_BORE_REACH = (STEM_R * Math.SQRT2 * 0.98 + SAW_FIT) * Math.SQRT2 / 2;
// §234 step 3b — THE SPINE'S OWN BORE NOW EXCEEDS ITS OLD RADIUS. The pipe
// is cut with the square bore above; a bare 0.75 (sized, per the retired
// comment here, to sit over the saw ring's OLD rIn+SAW_FIT of 0.685) left
// the corner four-cornered "wall" negative — the built mesh's farthest
// vertex measured 0.9405, its own bore's reach, not 0.75, because an
// ExtrudeGeometry hole that exceeds its outer loop triangulates however
// earcut likes (docs/MODELING.md's warning, TODO 100's own precedent).
// That degenerate spine was the root of BOTH §234 expectedContacts misses:
// the sleeve's phantom corners swept past the yoke prong every quarter
// turn of winding, and (a separate defect, fixed beside it) the hub
// collars' bore inherited the same undersized 0.62.
//
// The wall past the bore is SAW_FIT, not the §50 wheel floor: this joint
// is not a load path (nothing bears radially on the spine's own OD here —
// the rim and collars weld onto it, and a weld reads its own kind by the
// same convention SAW_BASE_T/WIND_PINION_BOSS use for a THICKNESS, not a
// wall past a bore). The bore-vs-OD relationship this constant closes is
// exactly the one every other joint on this same body already uses SAW_FIT
// for — "the movement's fit quantum," spent here as real wall instead of a
// running gap (GROOVE_LOCAL's own comment names the identical trade against
// the rim's bore) — so a fresh margin is not being invented, the
// established one is being asked to cover one more bore. TAKING THE §50
// FLOOR INSTEAD IS NOT AVAILABLE: HUB_COLLAR_R (TODO 136, re-derived
// against the setting wheel's blank, a DIFFERENT constraint) caps how far
// this radius can grow before the yoke's arm loses the collar's face band
// at the stroke ends (main.js's own "Rule 6" build assert) — measured, the
// §50-floor wall (bore + STOCK_MIN_U ≈ 1.257) already fails that assert at
// ANY finite YK_C (the stroke-end reach's own infimum, CLUTCH_SLEEVE_R +
// CLEAR_MARGIN, exceeds HUB_COLLAR_R before the arm even enters it), where
// the SAW_FIT wall (≈ 0.990) clears it with the same margin every other
// joint here is asked to hold to. HUB_COLLAR_R growing further is out of
// this landing's scope (§234 step 3b names it settled); this is the
// largest spine the fork's own geometry can still ride.
export const CLUTCH_SLEEVE_R = STEM_SQ_BORE_REACH + SAW_FIT;
export const YOKE_PRONG_R = 0.4;      // the fork's prong post (makeYoke cuts to this)
// The yoke arm's DERIVED reach. The prong is a vertical post crossing
// the stem's plane, so it must never stand on the stem line — the old
// hypot(YK_C, stroke/2) reach put it exactly there at both stroke ends
// (that is the right arm for a pin-in-slot yoke, and this fork is not
// one). Instead the arm falls short of the line so the prong hugs a
// PARALLEL of the stem: closest at mid-stroke, where the margin against
// the spine must hold: YK_C − arm = spineR + prongR + CLEAR_MARGIN. The
// ends stand a shade farther out (the √ of the swing) — still inside the
// collar's face band, asserted at the yoke's build.
export const YOKE_ARM = YK_C - (CLUTCH_SLEEVE_R + YOKE_PRONG_R + CLEAR_MARGIN);
// THE RIM LEADS, THE FORK TRAILS. The setting wheel is a disc centred on
// the stem line (the stem threads its bore), so at full pull — when the
// rim must come within a fraction of a unit of the wheel's tooth circle
// to mesh — ANY clutch metal trailing the rim outboard stands inside the
// wheel's slab. Measured: an outboard fork band collided from ~0.37 pull
// on. So the clutch is arranged the way a real sliding pinion is turned:
// the gear at the OUTBOARD end, the fork's neck behind it, the saw
// coupling at the inboard end. Stations are clutch-local about the RIM's
// centre (+ = outboard, toward the crown):
//   · YOKE_FORK_OUT — the collar nearer the rim, lapping its INBOARD
//     face by a SAW_FIT weld (no coincident caps);
//   · groove width = prong diameter + the SAW_FIT running play per
//     flank; YOKE_FORK_IN flanks its other side;
//   · the fork TRACKS the groove's mid — YOKE_TRACK_OFF (negative:
//     behind the rim) — so the angle law aims there, not at the centre;
//   · the male saw ring's base sinks a SAW_FIT weld into the inboard
//     collar's face; SAW_RING_ROOT is its root plane, where the female
//     tips land at full seat.
export const HUB_COLLAR_T = 0.4;
// §234 step 3b — THE COLLARS' BORE. Both collars sit ON the sleeve's own
// axial span (SLEEVE_BOT..SLEEVE_TOP encloses both YOKE_FORK_IN and
// YOKE_FORK_OUT — main.js's own build comment: "bored discs riding the
// sleeve"), so a collar cut to a round hole smaller than the SQUARE's own
// corner reach buries into the square regardless of whether the sleeve's
// solid wall also happens to fill that station — two separate meshes, and
// the pair sweep judges the two directly. This was a bare 0.62 (0.17 over
// the OLD STEM_R's 0.45, per the build comment there), which the retooth
// left stale: the square's corner reach grew to STEM_R's own new figure and
// a fixed literal did not follow it, and the accidental margin that literal
// used to hold (0.17, against a smaller square) closed to a burial without
// the constant itself moving. Cut to the SAME bore the sleeve is cut to
// (main.js's `sqHole`, mirrored above as STEM_SQ_BORE_REACH) rather than
// re-picking a margin: the collars ride the identical shaft through the
// identical hole, the real-machining reading of "both bored to the same
// reamer." It lands strictly inside CLUTCH_SLEEVE_R (the spine's OD, itself
// STEM_SQ_BORE_REACH plus a wall — see its own comment), so the collar
// still welds onto real spine metal exactly as the build comment (main.js)
// describes; and it clears the bare square by only a running fit, not the
// movement's CLEAR_MARGIN, which inspect.js's EXPECTED_CONTACT_FLOORS now
// excuses by NAME (the sleeve's identical joint already was) rather than by
// the coincidence the old literal relied on. Growing this bore past the
// sleeve's own OD to buy CLEAR_MARGIN from the square instead is not
// available without either growing CLUTCH_SLEEVE_R past the yoke fork's own
// stroke-end reach (that constant's comment) or growing HUB_COLLAR_R
// (TODO 136, out of this landing's scope) — both P0/P2 costs a running-fit
// joint does not need to spend.
export const HUB_COLLAR_BORE_R = STEM_SQ_BORE_REACH;
// (HUB_COLLAR_R — the collars' radius — is derived below CLUTCH_TRAVEL since
// TODO 211: it is sized by where the fork's prong BEARS, which needs the stroke.)
// The stem bushing's foot is a 2.2 box aligned to the stem, so 1.1 is its
// half-extent along it — the term both the foot's own station and the plate's
// keyless floor are written in terms of. One declaration since TODO 136, which
// is when the two stopped agreeing: the fold pulled the setting wheel 2.83
// inboard while the stem's stroke barely moved, so the BUSHING became the
// outermost thing on this plate and the floor that had covered it stopped.
export const STEM_BUSH_FOOT_HALF = 1.1;
// A KW_MODULE spur's extrude bevel, which grows its faces outward —
// geometry.js's gearBevel(module, thickness), mirrored here because layout sits
// below geometry in the module graph. The battery holds the mirror true: a
// drifted copy shows up as the very clearance failure this bound closes.
// TODO 136 moved the reference wheel: this read the clutch RIM's 1.1, and the
// rim is a cone now with no extrude and no bevel. The thinnest KW_MODULE spur
// left is the minute wheel's 1.0 — and the module term binds at both, so the
// value is unchanged, which is the only reason this is a re-derivation rather
// than a move.
export const KW_GEAR_BEVEL = Math.min(1.0 * 0.18, KW_MODULE * 0.22);
// makeYoke's tip pad half-width (0.6 at prongGap 0) plus its own bevel
// growth (thickness 1 × 0.12) — the arm metal nearest the rim.
export const YOKE_TIP_HALF = 0.6 + 0.12;
// The collar nearer the rim: bounded by BOTH walls, whichever is deeper —
// lapping the rim's inboard face by a SAW_FIT weld, AND far enough in
// that the ARM'S TIP (which rides YOKE_TRACK_OFF with the prong) keeps
// CLEAR_MARGIN to the rim's beveled inboard face; the rim's disc dips
// 1.7+ below the stem, straight through the arm's z-band, so the along
// gap is the only separation that pair has. Measured before this bound:
// 0.109 against the 0.15 floor.
// TODO 136 — the rim's inboard face is KW_BEVEL.rimBack behind the clutch's
// reference plane now (the cone's big end, the whole stock), where it used to be
// half a declared thickness plus the extrude bevel's outward growth. A cone has
// no extrude, so the bevel term goes with it.
// The tick parks the clutch a hairline off the analytic seat (coincident
// planes are the case the BVH instruments cannot arbitrate — the tick's
// comment has the full §99 story); every reach derivation around it budgets
// it, because the DISPLAYED metal stands this much farther out than the
// closed-form stack.
export const SEAT_RELIEF = 0.005;
// …and TODO 136 adds a THIRD wall, from the other end of the stroke. At full
// pull the setting wheel is a CONE standing off the stem, and its blank
// overhangs the stem on both sides of the corner's apex — so the collar, which
// is wider than the blank's lowest point is high, has to stand clear of the tip
// CIRCLE rather than of a disc's face: every collar point is within
// HUB_COLLAR_R of the stem and therefore inside the blank's z band, which leaves
// the separation purely radial. main.js asserts that premise against the cut.
export const YOKE_FORK_OUT = Math.min(
  -(KW_BEVEL.rimBack + HUB_COLLAR_T / 2 - SAW_FIT),
  -(KW_BEVEL.rimBack + CLEAR_MARGIN + YOKE_TIP_HALF)
    + (HUB_COLLAR_T / 2 + YOKE_PRONG_R + SAW_FIT),
  KW_BEVEL.rimFaceOut - (KW_BEVEL.setTipR + CLEAR_MARGIN) - HUB_COLLAR_T / 2 - SEAT_RELIEF);
export const YOKE_FORK_IN = YOKE_FORK_OUT - (HUB_COLLAR_T + 2 * (YOKE_PRONG_R + SAW_FIT));
export const YOKE_TRACK_OFF = (YOKE_FORK_IN + YOKE_FORK_OUT) / 2;
export const SAW_RING_ROOT = YOKE_FORK_IN - HUB_COLLAR_T / 2 + SAW_FIT - SAW_BASE_T;
// The pinion→RIM distance at full seat: the pinion's half plus its ring's
// sunk base and tooth height reach the female tips' plane, and the male
// root plane (SAW_RING_ROOT, clutch-local) must land exactly there.
// TODO 136 — pinDist IS the pinion's coupling face now (the boss's outboard
// end, where the male ring seats), so the leading `WIND_PINION_T / 2` that
// carried the old disc's half-thickness is zero and gone. The stack it closes is
// unchanged: sink, base, one seated tooth height, against the female root plane.
export const STEM_CLUTCH_OFF =
  (-SAW_FIT + SAW_BASE_T + STEM_SAW_SPEC.toothH) - SAW_RING_ROOT;
// The clutch's OWN throw — derived so the pulled clutch lands EXACTLY on
// the station the old dual-purpose pinion proved: clutchHome +
// CLUTCH_TRAVEL = pinDist + CROWN_PULL_DIST. The setting wheel, the
// minute fold, the plate radius and every dial station derived from it
// therefore DO NOT MOVE — the split's whole footprint is absorbed inside
// the stroke the stem already had. (A first cut let swDist grow by the
// clutch offset instead, and the §125 dial assert refused it: the plate
// grew 2.16 and D4 fell off its two-bounds-meet optimum.) The floor it
// must keep: pulled clear of the coupling by more than the seated
// interleave — asserted at the build (toothH + margin, against a ~1.3
// travel).
export const CLUTCH_TRAVEL = CROWN_PULL_DIST - STEM_CLUTCH_OFF;

// ---------------------------------------------------------------------------
// TODO 211 — THE FORK BEARS ON A COLLAR FACE, and the clutch is where it puts it.
//
// The prong is a vertical post crossing the stem's plane beside the spine
// (YOKE_ARM holds it CLEAR_MARGIN off the sleeve at mid-stroke), so the
// generator it bears with stands at a LATERAL distance from the stem axis —
// 1.54 at mid-stroke, more at the ends, where the arm's arc carries it out.
// A collar face meets that generator only if the collar is wider than that
// distance: narrower, and the prong reaches the collar's ARRIS, a point on its
// rim edge, or (the shipped 1.273, the setting wheel's blank height and nothing
// the fork asked for) misses it altogether — 0.137 of air at every pose of the
// net, so "the yoke spring re-seats it through the fork" passed through a fork
// that touched nothing, and the clutch's station was the tick's to write.
//
// So the CONTACT is solved against the cut, both members as they are cut:
//   · the prong is makeYoke's CylinderGeometry of YOKE_PRONG_SEGMENTS, turned
//     upright (rotateX π/2), so its yoke-local outline is the polygon
//     (r·sin φ, −r·cos φ) about the arm's tip — the support toward a collar
//     face is a VERTEX of it, and which vertex depends on how far the arm has
//     tilted; main.js asserts this mirror against the built mesh;
//   · the collars are flat-faced HUB_COLLAR_SEGMENTS-gons that turn with the
//     stem, so the face is certain only inside their INRADIUS, R·cos(π/n).
// Stations here are along the stem, measured from the yoke's mid (the fork
// band's mid at half travel — layout's `yokeMidAlong`), and lateral is the
// distance from the stem axis.
export const YOKE_PRONG_SEGMENTS = 10;   // makeYoke's prong tessellation, passed to it (main.js)
export const HUB_COLLAR_SEGMENTS = 20;   // the collars' cut outline, passed to loopPts (main.js)
const YOKE_GROOVE_HALF = (YOKE_FORK_OUT - YOKE_FORK_IN - HUB_COLLAR_T) / 2;   // the free groove between the two collar faces, half
// the prong's cut vertices at a prong-centre station `a`: along offsets from the
// yoke's mid, lateral distances from the stem axis. The arm runs from the pivot
// (lateral YK_C) to the prong; the polygon is symmetric about the arm line, so
// the yoke's handedness does not choose the set.
function yokeProngVerts(a) {
  const drop = Math.sqrt(Math.max(0, YOKE_ARM * YOKE_ARM - a * a));
  const ey = [a / YOKE_ARM, drop / YOKE_ARM], ex = [ey[1], -ey[0]];
  const cl = YK_C - drop;   // the prong centre's lateral distance
  const out = [];
  for (let i = 0; i < YOKE_PRONG_SEGMENTS; i++) {
    const phi = (2 * Math.PI * i) / YOKE_PRONG_SEGMENTS;
    const x = YOKE_PRONG_R * Math.sin(phi), y = -YOKE_PRONG_R * Math.cos(phi);
    out.push({ s: a + x * ex[0] + y * ey[0], l: cl - (x * ex[1] + y * ey[1]) });
  }
  return out;
}
// The prong's SUPPORT toward a face: side −1 is its inboard-most vertex (the one
// that bears on collar In's outboard face), +1 its outboard-most (collar Out's
// inboard face). Returns the vertex's along station and lateral distance.
export function yokeProngSupport(a, side) {
  let best = null;
  for (const v of yokeProngVerts(a))
    if (!best || side * (v.s - best.s) > 1e-12 || (Math.abs(v.s - best.s) <= 1e-12 && v.l > best.l)) best = v;
  return best;   // a tie (an edge flush with the face) reports its farther vertex — the conservative one
}
// The prong-centre station at which that support lands on the plane `F`: the
// support's along station rises monotonically with `a` over the arm's swing, so
// a bisection over the whole reach is exact to float.
export function yokeOffsetForFace(F, side) {
  let lo = -YOKE_ARM * 0.9, hi = YOKE_ARM * 0.9;
  for (let k = 0; k < 64; k++) {
    const m = (lo + hi) / 2;
    if (yokeProngSupport(m, side).s > F) hi = m; else lo = m;
  }
  return (lo + hi) / 2;
}
// The two working faces, at clutch offset c (0 = seated on the saw, before the
// tick's SEAT_RELIEF; CLUTCH_TRAVEL = the setting station). The prong parks one
// SEAT_RELIEF off whichever face it bears on — §99's face-relief convention,
// the clutch's own seat's: coincident planes are the case the BVH instruments
// cannot arbitrate, and 0.005 is an order under HANDOFF_TRACK_TOL.
const yokeFaceIn = (c) => SEAT_RELIEF + c - CLUTCH_TRAVEL / 2 - YOKE_GROOVE_HALF;
const yokeFaceOut = (c) => SEAT_RELIEF + c - CLUTCH_TRAVEL / 2 + YOKE_GROOVE_HALF;
// THE BEARING GENERATOR'S REACH — the farthest any support vertex stands from
// the stem axis while bearing, over the whole stroke on either face (collar In
// carries the spring's seating load and the push home; collar Out the pull).
// Sampled, because which vertex bears changes with the arm's tilt; the ends
// govern (the arc's √ is largest there), and the sampling holds that rather
// than assuming it.
export const YOKE_BEARING_LATERAL = (() => {
  let L = 0;
  for (let i = 0; i <= 64; i++) {
    const c = (CLUTCH_TRAVEL * i) / 64;
    L = Math.max(L,
      yokeProngSupport(yokeOffsetForFace(yokeFaceIn(c) + SEAT_RELIEF, -1), -1).l,
      yokeProngSupport(yokeOffsetForFace(yokeFaceOut(c) - SEAT_RELIEF, +1), +1).l);
  }
  return L;
})();
// The collars' radius, DERIVED from that reach (TODO 211). A face contact needs
// the face under the generator WHEREVER the two members float on their own
// fits: the clutch rides the stem square on SAW_FIT and the yoke its pivot on
// PIVOT_BORE_CLEAR, each a diametral running fit, so each member can stand half
// of it off true radially and the bearing line can wander the sum. The face
// must reach that far past the generator at its INRADIUS (the polygon turns
// with the stem, so its flats come round under the prong):
//   R·cos(π/n) = YOKE_BEARING_LATERAL + (SAW_FIT + PIVOT_BORE_CLEAR) / 2.
// History: 1.5 at the first build, slimmed to 1.2 at TODO 50's split (every
// 0.1 here is 0.1 of yoke drop — Z_YOKE), grown to 1.272985 at §234 step 3b to
// clear the setting wheel's blank height (main.js's `HUB_COLLAR_R >= zTipLo`
// guard, YOKE_FORK_OUT's third-wall premise — which a wider collar still
// satisfies). None of those sized it for the fork that bears on it.
export const HUB_COLLAR_R = (YOKE_BEARING_LATERAL + (SAW_FIT + PIVOT_BORE_CLEAR) / 2)
  / Math.cos(Math.PI / HUB_COLLAR_SEGMENTS);
// KEYLESS PLANE — DERIVED (TODO 211's strata spend). Every member on the stem
// axis is a body of revolution about it, so its z-reach above the plane is its
// outer RADIUS, whatever it is turned to. Two members set the stack's reach:
// the winding pinion's and clutch rim's tip circle (KW_BEVEL.tipR, both cones
// cut at KW_MODULE to windPinionTeeth) and the fork collars (HUB_COLLAR_R,
// whose vertices stand on the circumradius). The saw rings and the sleeve are
// narrower, and main.js asserts that no mesh on the pinion or the clutch
// reaches past this figure. The whole reach must clear the plate's dial face
// (−BACK_PLATE_T, the movement side being z 0) by the one margin:
//   Z_KEYLESS = −BACK_PLATE_T − CLEAR_MARGIN − max(tipR, HUB_COLLAR_R)
//             = −2.3 − 0.15 − 1.754052 = −4.204052.
// The tip circle binds, by 0.0027 over the collars. History: −4.1 was set
// "mid-band" between a ceiling written against a −2 plate face (the face is
// −2.3 since TODO 202) and the pinion's 1.79 outer radius of the pre-§234 cut,
// which left the pinion and clutch rim 0.046 and the pinion's saw 0.1 off the
// plate (TODO 209's debt rows); TODO 211's collars grew to 1.7513 and stood
// them 0.0487 off too. The floor below is the yoke: its boss underside
// (Z_YOKE − 0.75, Z_YOKE = Z_KEYLESS − (HUB_COLLAR_R + CLEAR_MARGIN + 0.56))
// must clear the dial's back (Z_DIAL) by the margin, which asks only
// Z_KEYLESS ≥ Z_DIAL + 0.15 + 0.75 + 2.4613 = −5.77; what lies between (the
// setting lever, the motion works, the case's stem tubes) is held by the
// battery's sweeps, not by this line.
export const KEYLESS_STACK_R = Math.max(KW_BEVEL.tipR, HUB_COLLAR_R);
export const Z_KEYLESS = -BACK_PLATE_T - CLEAR_MARGIN - KEYLESS_STACK_R;
// THE FORK'S STATIONS. Seated, the prong bears on collar In with the clutch on
// its saw (YOKE_A_SEAT); pulled, it bears on collar Out with the clutch at its
// setting station (YOKE_A_FULL). The span between is the clutch's travel PLUS
// the groove's play, and the play is LOST MOTION — the prong crosses it before
// collar Out moves. Since TODO 214 the station between those ends is the YOKE'S
// TAIL ON THE SETTING LEVER'S FLANK (ykFlankStationAt, below), not a law of the
// pull; the two ends are what that contact is cut to reproduce.
export const YOKE_A_SEAT = yokeOffsetForFace(yokeFaceIn(0) + SEAT_RELIEF, -1);
export const YOKE_A_FULL = yokeOffsetForFace(yokeFaceOut(CLUTCH_TRAVEL) - SEAT_RELIEF, +1);
// The stem's setting-lever GROOVE stands outboard of everything the clutch can
// reach: at home plus cam-over lift plus the seat relief, the RIM's leading
// edge — its tooth tips — stands at STEM_CLUTCH_OFF + toothH + SEAT_RELIEF +
// rimTip (stem-local).
export const GROOVE_COLLAR_T = 0.5;  // each groove collar's thickness (main.js builds to these)
// GROOVE_LOCAL is THE LEVER'S LINE — the stem-local station the setting lever's
// beak pin stands on at both ends of the pull, and the station the lever's pivot
// is laid out against (slMidAlong in solveKeyless). It was the old groove's
// centre: half its 0.5 collar plus the 0.95 collar station (SL_LINE_HOLD) past
// the clutch's reach, the margin, and one SAW_FIT of machining spare ("a
// boundary held by float summation over an irrational tooth height loses to
// epsilon"). TODO 214 HOLDS it: the pivot it fixes fixes the tail post's two
// stations, and the hack, reset and jumper work and the plate's slot are all
// solved against those. The new groove is cut under the line rather than the
// line moved to the groove, and its inboard collar then stands
// SL_LINE_HOLD − (GROOVE_COLLAR_T + the pin's support + SEAT_RELIEF) = 0.3555
// farther from the clutch than the margin asks (main.js asserts ≥ 0).
const SL_LINE_HOLD = 0.5 / 2 + 0.95;
export const GROOVE_LOCAL = STEM_CLUTCH_OFF + STEM_SAW_SPEC.toothH + SEAT_RELIEF
  + KW_BEVEL.rimTip   // TODO 136 — the rim's LEADING EDGE is its tooth tips, past the reference face
  + SL_LINE_HOLD + CLEAR_MARGIN + SAW_FIT;
// The clutch's reach that line was laid past, published for main.js's assert.
export const GROOVE_CLUTCH_REACH = STEM_CLUTCH_OFF + STEM_SAW_SPEC.toothH + SEAT_RELIEF + KW_BEVEL.rimTip;

// ---------------------------------------------------------------------------
// TODO 214 / TODO 223 — THE CROWN → SETTING LEVER → YOKE HOPS ARE CONTACTS.
//
// Before this, both hops were laws of crownPullT. The lever's angle aimed its
// beak pin at the groove's centre (`settingLeverAngleAt`, an atan2 of the pull);
// the pin reached 0.80 inside the stem from BELOW and stood 0.33 off both groove
// collars, which were cut at r 0.75 inside a 0.924 stem. The yoke's angle carried
// the prong linearly in the pull; it stood 2.38–4.93 from the lever, across the
// stem. The lever's 1.24-thick body lay in the setting bevel at every pose, and
// the yoke's body and boss in the minute wheel (TODO 223's six burials).
//
// THE LINE DESIGN, before any fold. The chain is
//   stem collar In → beak pin → setting lever → flank → yoke tail pin → yoke →
//   prong → clutch collar Out,
// and the yoke spring closes it from the other end: it holds the tail pin on
// the lever's flank, so the lever's beak pin always bears on collar In's
// outboard face (the collar that pulls it out), and the clutch's collar In
// seats on the prong. The line's quantities are the §13 lever's own: pivot SL_C
// off the stem, beak SL_BEAK = hypot(SL_C, CROWN_PULL_DIST/2), tail SL_TAIL, a
// stroke of ±SL_TILT. They are KEPT, not re-proportioned: at both ends of the
// pull the new solve puts the pin's centre exactly where the old law put it
// (the groove's line, below), so the tail post's two stations do not move.
//
// THE FOLD, in position space only. The setting wheel's bevel lies under the
// groove at every pull (its web 1.5954 below the stem axis, KW_SPEC's zWebLo),
// so no pin can reach the groove from below; nothing else stands between the
// stem's top and the plate. So the lever goes UP: its body hugs the plate's
// dial face at the margin (Z_SETTING_LEVER), clear of the collars laterally, and
// its beak crosses OVER them as a lug whose underside clears the collars' top by
// the margin; the pin hangs from the lug down past the stem's top, its foot one
// margin over the stem, and bears on collar In's face where that face stands
// above the stem. The yoke keeps its plane and its fork; its pivot moves to the
// lever's side (YK_C, mirrored) and grows a tail.
//
// The CANONICAL FRAME the solves below are written in: s along the stem (+ =
// outboard, toward the crown), measured from the lever pivot's station
// (solveKeyless's slMidAlong); l lateral, from the stem axis, + toward the
// lever. It is right-handed where sideSign = +1 and a mirror where −1; every
// polygon solved in it is symmetric about both of its own axes (even segment
// counts), so the mirror cannot choose a different vertex set — solveKeyless
// maps it to the world, and main.js asserts the cut against it.
// ---------------------------------------------------------------------------
// The band a plane solved to land EXACTLY on CLEAR_MARGIN is lifted by, so the
// BVH-measured gap cannot read either side of it by float accumulation — the
// part clearing by slightly more, never the gate asking for less. (Moved here
// from main.js by TODO 214: the keyless planes below are cut against it.)
export const MEASURED_MARGIN_BAND = 1e-6;
// The §13 lever's own arms, kept (see above).
export const SL_BEAK = Math.hypot(SL_C, CROWN_PULL_DIST / 2);
export const SL_TILT = Math.atan2(CROWN_PULL_DIST / 2, SL_C);   // the lever's tilt at either end of the pull
// The beak pin: the old pin's stock (r 0.35, ⌀ 0.27 mm), and an EVEN segment
// count so its support toward ∓s is the same at ±SL_TILT (an even polygon is
// symmetric about both axes) — which is what lets one line station reproduce
// BOTH stroke ends exactly.
export const SL_BEAK_PIN_R = 0.35;
export const SL_BEAK_PIN_SEGMENTS = 12;
// The pin's foot stands one margin over the stem's turned surface (the stem's
// 12-gon reaches STEM_R at its vertices): over the stem, not beside it, which is
// what frees the pin from the stem's radius. Banded, as every plane landed
// exactly on the margin is.
export const SL_PIN_FOOT = STEM_R + CLEAR_MARGIN + MEASURED_MARGIN_BAND;
// The pin's cut vertices at lever tilt th (canonical; th > 0 carries the beak
// outboard). The pin's centre is SL_BEAK down the beak from the pivot (0, SL_C);
// the polygon is makeCylinder's (r·sin φ, −r·cos φ) turned upright, carried
// through the tilt.
function slPinVerts(th) {
  const c = Math.cos(th), sn = Math.sin(th);
  const cs = SL_BEAK * sn, cl = SL_C - SL_BEAK * c;
  const out = [];
  for (let i = 0; i < SL_BEAK_PIN_SEGMENTS; i++) {
    const phi = (2 * Math.PI * i) / SL_BEAK_PIN_SEGMENTS;
    const x = SL_BEAK_PIN_R * Math.sin(phi), y = -SL_BEAK_PIN_R * Math.cos(phi);
    out.push({ s: cs + x * c - y * sn, l: cl + x * sn + y * c });
  }
  return out;
}
// The pin's support toward a face: side −1 its inboard-most vertex (the one that
// bears on collar In), +1 its outboard-most. A tie reports the vertex farther
// from the stem axis, the conservative one for the collar's reach.
export function slPinSupport(th, side) {
  let best = null;
  for (const v of slPinVerts(th))
    if (!best || side * (v.s - best.s) > 1e-12 || (Math.abs(v.s - best.s) <= 1e-12 && Math.abs(v.l) > Math.abs(best.l))) best = v;
  return best;
}
// How far the bearing vertex stands inboard of the pin's centre at either
// stroke end — one number for both ends, by the polygon's symmetry.
export const SL_PIN_SUPPORT = SL_BEAK * Math.sin(SL_TILT) - slPinSupport(SL_TILT, -1).s;
// COLLAR IN'S WORKING FACE, stem-local: the line less that support and the seat
// relief the pin parks off it (§99's convention, the clutch's own seat's). At
// both stroke ends the pin's centre then lands on the line, which is where the
// §13 law put it.
export const GROOVE_FACE_IN = GROOVE_LOCAL - SL_PIN_SUPPORT - SEAT_RELIEF;
// THE LEVER'S LAW, solved against the cut: the tilt at which the pin's inboard
// vertex stands SEAT_RELIEF off collar In's face at this pull. The support
// station rises monotonically with the tilt over the whole stroke, so a
// bisection over a bracket wider than the stroke is exact to float.
// §284 — remembered on its exact argument (one entry, `Object.is`, §257's
// rule): tick() asks it three times a tick at one pull (the lever, its tail
// post, the hack pin), and through a fast-forward tick the pull never moves —
// 64 bisection steps each over `slPinSupport`'s polygon were the largest piece
// of a tick after the balance. One entry, so it cannot grow (§266's objection
// to a leaf memo was a memo keyed on every pull ever asked).
let _slTiltPull = {}, _slTiltAt = NaN;   // an object: no argument is `Object.is` it, NaN included
export function slLeverTiltAt(pull) {
  if (Object.is(pull, _slTiltPull)) return _slTiltAt;
  _slTiltAt = slLeverTiltSolve(pull); _slTiltPull = pull;
  return _slTiltAt;
}
function slLeverTiltSolve(pull) {
  const want = -CROWN_PULL_DIST / 2 + pull * CROWN_PULL_DIST - SL_PIN_SUPPORT;
  const [lo, hi] = bisectSure({ f: (m) => slPinSupport(m, -1).s, dir: 1, target: want, goLo: (s) => !(s > want),
    lo: -SL_TILT - 0.3, hi: SL_TILT + 0.3, n: 64, tol: 1e-13 });
  return (lo + hi) / 2;
}
// Over the stroke: the pin's widest extent along the stem (what the groove's
// play is measured from) and the farthest its bearing vertex stands from the
// stem axis at its foot (what the collar's face must reach past).
const SL_STROKE = (() => {
  let width = 0, reach = 0;
  for (let i = 0; i <= 64; i++) {
    const th = slLeverTiltAt(i / 64);
    const lo = slPinSupport(th, -1), hi = slPinSupport(th, +1);
    width = Math.max(width, hi.s - lo.s);
    reach = Math.max(reach, Math.hypot(lo.l, SL_PIN_FOOT));
  }
  return Object.freeze({ width, reach });
})();
// COLLAR OUT'S FACE: the pin bears on collar In whenever the yoke spring holds
// it there, so collar Out is never a working face here — it stands past the
// pin's widest extent by the margin (the pair is not a declared contact), the
// seat relief and the band. The groove ends one collar beyond it.
export const GROOVE_FACE_OUT = GROOVE_FACE_IN + SEAT_RELIEF + SL_STROKE.width + CLEAR_MARGIN + MEASURED_MARGIN_BAND;
export const GROOVE_OUTER = GROOVE_FACE_OUT + GROOVE_COLLAR_T;
// THE COLLARS' RADIUS, TODO 211's rule on the stem's own groove. The bearing
// generator's lowest point stands GROOVE_BEARING_REACH from the stem axis, and
// the face must reach past it wherever the two members float on their fits: the
// stem on its running fit (SAW_FIT, the clutch's own figure on the same stem)
// and the lever on its stud (PIVOT_BORE_CLEAR), half of each. The collars are
// GROOVE_COLLAR_SEGMENTS-gons turning with the stem, so the face is certain only
// inside their inradius. (They were r 0.75 on a 0.924 stem: inside it, TODO 223.)
export const GROOVE_COLLAR_SEGMENTS = 48;
export const GROOVE_BEARING_REACH = SL_STROKE.reach;
export const GROOVE_COLLAR_R = (GROOVE_BEARING_REACH + (SAW_FIT + PIVOT_BORE_CLEAR) / 2)
  / Math.cos(Math.PI / GROOVE_COLLAR_SEGMENTS);
// THE LEVER'S PLANES. Its body is the §13 plate's 1-thick stock with the
// extrude's 0.12 bevel each face (geometry.js's thickness·0.12): it hugs the
// plate's dial face at the margin, which is the conventional place for a setting
// lever — on the plate. Its beak LUG crosses over the collars at the margin from
// their top and rises to the body's top face; main.js asserts the lug's section
// against §50's floor.
export const SL_BODY_T = 1;
export const SL_BODY_BEVEL = SL_BODY_T * 0.12;
export const Z_SETTING_LEVER = -BACK_PLATE_T - CLEAR_MARGIN - MEASURED_MARGIN_BAND - (SL_BODY_T / 2 + SL_BODY_BEVEL);
export const SL_LUG_TOP = Z_SETTING_LEVER + SL_BODY_T / 2 + SL_BODY_BEVEL;
export const SL_LUG_BOT = Z_KEYLESS + GROOVE_COLLAR_R + CLEAR_MARGIN + MEASURED_MARGIN_BAND;

// ---- The yoke, canonical. Its pivot is the clutch stroke's mid (the fork
// tracks the hub groove), YK_C toward the lever; its prong at station a stands
// at (a, −√(arm² − a²)) from the pivot.
export const YK_DS = STEM_CLUTCH_OFF + CLUTCH_TRAVEL / 2 + YOKE_TRACK_OFF - CROWN_PULL_DIST / 2 - GROOVE_LOCAL;
const ykDrop = (a) => Math.sqrt(Math.max(0, YOKE_ARM * YOKE_ARM - a * a));
export const ykArmHeading = (a) => Math.atan2(-ykDrop(a), a);   // the arm's canonical heading from the pivot
// THE TAIL: a BELL CRANK of equal arms, the tail the fork's own arm turned a
// right angle toward the crown. Equal arms make the yoke a 1:1 crank — the
// tail pin's stroke is the prong's, so the yoke multiplies nothing and the
// whole ratio of the hop lives in the lever's flank, where it can be read; a
// right angle puts the pin's stroke square to the arm, so it runs along the
// lever's line of travel and the pin never swings toward the stem. The pin is
// the prong's own stock and polygon (one stock for the yoke's two posts).
export const YK_TAIL_PIN_R = YOKE_PRONG_R;
export const YK_TAIL_PIN_SEGMENTS = YOKE_PRONG_SEGMENTS;
function ykTailVerts(a) {
  const h = ykArmHeading(a), t = h + Math.PI / 2;
  const cs = YK_DS + YOKE_ARM * Math.cos(t), cl = YK_C + YOKE_ARM * Math.sin(t);
  const r = h - Math.PI / 2, c = Math.cos(r), sn = Math.sin(r);
  const out = [];
  for (let i = 0; i < YK_TAIL_PIN_SEGMENTS; i++) {
    const phi = (2 * Math.PI * i) / YK_TAIL_PIN_SEGMENTS;
    const x = YK_TAIL_PIN_R * Math.sin(phi), y = -YK_TAIL_PIN_R * Math.cos(phi);
    out.push({ s: cs + x * c - y * sn, l: cl + x * sn + y * c });
  }
  return { centre: { s: cs, l: cl }, verts: out };
}
export const ykTailPinAt = (a) => ykTailVerts(a).centre;
// …into the lever's own frame at tilt th (relative to its pivot, untilted).
const toLever = (p, th) => {
  const x = p.s, y = p.l - SL_C, c = Math.cos(th), sn = Math.sin(th);
  return { s: x * c + y * sn, l: -x * sn + y * c };
};
// THE FLANK. A straight edge on the lever whose normal n̂ (lever frame, pointing
// out of the metal toward the pin) and offset c are SOLVED so the pin's polygon
// stands SEAT_RELIEF off it at BOTH stroke ends with the yoke at its two
// stations: two conditions, two unknowns. n̂ starts square to the pin centre's
// chord in the lever's frame, takes the sense in which the lever turns the yoke
// the right way, and is refined by bisection to the exact polygon support.
const flankGap = (beta, th, a) => {
  const nx = Math.cos(beta), ny = Math.sin(beta);
  let m = Infinity;
  for (const v of ykTailVerts(a).verts) { const q = toLever(v, th); m = Math.min(m, nx * q.s + ny * q.l); }
  return m;
};
export const SL_FLANK = (() => {
  const th0 = slLeverTiltAt(0), th1 = slLeverTiltAt(1);
  const L0 = toLever(ykTailVerts(YOKE_A_SEAT).centre, th0), L1 = toLever(ykTailVerts(YOKE_A_FULL).centre, th1);
  const tl = Math.hypot(L1.s - L0.s, L1.l - L0.l), ts = (L1.s - L0.s) / tl, tlv = (L1.l - L0.l) / tl;
  // The sense: the lever pushes the pin along +n (world), and that must turn the
  // yoke CCW in canonical (prong outboard) — (pin − yoke pivot) × n > 0 at seat.
  const Q0 = ykTailVerts(YOKE_A_SEAT).centre;
  const nW = (b, th) => ({ s: Math.cos(b + th), l: Math.sin(b + th) });
  let beta = Math.atan2(-ts, tlv);   // one of the chord's two normals
  { const n = nW(beta, th0); if ((Q0.s - YK_DS) * n.l - (Q0.l - YK_C) * n.s < 0) beta += Math.PI; }
  const h = (b) => flankGap(b, th0, YOKE_A_SEAT) - flankGap(b, th1, YOKE_A_FULL);
  let lo = beta - 0.3, hi = beta + 0.3, flo = h(lo);
  for (let k = 0; k < 64; k++) { const m = (lo + hi) / 2, fm = h(m); if ((fm > 0) === (flo > 0)) { lo = m; flo = fm; } else hi = m; }
  beta = (lo + hi) / 2;
  const c = flankGap(beta, th0, YOKE_A_SEAT) - SEAT_RELIEF;
  return Object.freeze({ beta, nx: Math.cos(beta), ny: Math.sin(beta), c });
})();
// THE YOKE'S STATION AT A PULL — the tail pin SEAT_RELIEF off the flank. The gap
// rises with the station (the lever pushes the pin the way the yoke turns), so
// a bisection is exact; at pull 0 and 1 it returns YOKE_A_SEAT and YOKE_A_FULL,
// by the flank's construction.
export function ykFlankStationAt(pull) {
  const th = slLeverTiltAt(pull);
  const want = SL_FLANK.c + SEAT_RELIEF;
  let lo = YOKE_A_SEAT - 1, hi = YOKE_A_FULL + 1;
  for (let k = 0; k < 64; k++) {
    const m = (lo + hi) / 2;
    if (flankGap(SL_FLANK.beta, th, m) > want) hi = m; else lo = m;
  }
  return (lo + hi) / 2;
}
// The clutch is then wherever the farther-out constraint puts it: the prong
// pushing collar Out, or the saw's ramps lifting it (a backward crown) — the
// yoke spring holds the prong on collar In, so a lifted clutch carries the yoke
// out with it, and the tail leaves the flank. Pushing home is the same contact
// in reverse: the flank retreats and the spring keeps the tail on it.
export function yokeClutchAt(pull, lift) {
  const aLever = ykFlankStationAt(pull);
  const cDrive = Math.max(0, yokeProngSupport(aLever, +1).s + SEAT_RELIEF - yokeFaceOut(0));
  const c = Math.max(lift, cDrive);
  const a = Math.max(aLever, yokeOffsetForFace(yokeFaceIn(c) + SEAT_RELIEF, -1));
  return { c, a };
}
// THE HOP AS A TABLE, sampled over the pull: the lever's tilt, the yoke's
// station, the contact on the flank, its normal, the moment arms of that normal
// about each pivot, and the friction cone's worst arm — what TODO 16's format
// prices the yoke spring against, and what main.js asserts.
const cross2 = (a, b) => a.s * b.l - a.l * b.s;
export const KEYLESS_HOP = (() => {
  const muA = Math.atan(MU_STEEL), rows = [];
  for (let i = 0; i <= 32; i++) {
    const pull = i / 32, th = slLeverTiltAt(pull), a = ykFlankStationAt(pull);
    const n = { s: Math.cos(SL_FLANK.beta + th), l: Math.sin(SL_FLANK.beta + th) };
    // the contact: the tail pin's vertex nearest the flank
    let C = null, best = Infinity;
    for (const v of ykTailVerts(a).verts) {
      const g = n.s * v.s + n.l * (v.l - SL_C);
      if (g < best) { best = g; C = v; }
    }
    const dY = cross2({ s: C.s - YK_DS, l: C.l - YK_C }, n), dL = cross2({ s: C.s, l: C.l - SL_C }, n);
    let cone = Infinity;
    for (const e of [-muA, muA]) {
      const ne = { s: n.s * Math.cos(e) - n.l * Math.sin(e), l: n.s * Math.sin(e) + n.l * Math.cos(e) };
      cone = Math.min(cone, cross2({ s: C.s - YK_DS, l: C.l - YK_C }, ne), cross2({ s: C.s, l: C.l - SL_C }, ne));
    }
    rows.push(Object.freeze({ pull, th, a, C, n, dY, dL, cone, lever: { s: toLever(C, th).s, l: toLever(C, th).l } }));
  }
  return Object.freeze(rows);
})();
// The two pivots' staffs (addDialSidePivot's staffR for both keyless levers),
// declared here because the yoke spring's line is cleared against the yoke's.
export const KEYLESS_STAFF_R = 0.45;
// THE YOKE SPRING, in TODO 16's format. A grounded flat blade on a stud bears on
// the tail pin from the far side of its stroke and holds it on the flank: the
// restoring element of the whole hop — it returns the yoke, and through the
// flank the lever, whose beak pin then follows collar In home.
//   · section: SPRING_FLAT_U thick in the direction it bends (the movement's
//     flat-spring stock), standing on edge;
//   · PRELOAD ONE STROKE: the blade is already bent by the tail pin's whole
//     travel at seat, so its force exactly doubles across the pull — the
//     flattest a blade of finite length can be made without a longer one;
//   · FREE LENGTH: what that doubled deflection asks of the stock at the
//     TARGET stress (0.9 of SPRING_SIGMA_Y_PA, the TARGET convention), from
//     σ = 3·E·t·δ / (2·L²);
//   · ANCHOR: back along the stroke's normal at that length, raised just far
//     enough that the blade clears the yoke's own staff by the margin at every
//     station — the staff stands squarely in the blade's straight line;
//   · HEIGHT: what puts the flank's force at the two stroke ends symmetrically
//     inside SELECTOR_DETENT_WINDOW_MN on a log scale, N(0)·N(1) = lo·hi, so each
//     end has the same factor of margin to its wall.
// The blade is drawn rigid, aimed each pose from its anchor to its tangent on
// the pin (the alarm feeler's blade is the precedent); the force figures are the
// bent blade's.
export const YK_SPRING = (() => {
  const mPerU = UNIT_MM / 1000, E = STEEL_E_PA, t = SPRING_FLAT_U;
  const sigT = 0.9 * SPRING_SIGMA_Y_PA;
  const rho = YK_TAIL_PIN_R + t / 2;                  // the blade's centreline stands this off the pin's axis
  const Q0 = ykTailPinAt(YOKE_A_SEAT), Q1 = ykTailPinAt(YOKE_A_FULL);
  const stroke = Math.hypot(Q1.s - Q0.s, Q1.l - Q0.l);
  const sd = { s: (Q1.s - Q0.s) / stroke, l: (Q1.l - Q0.l) / stroke };   // the stroke's direction (outward, the way the spring resists)
  const L = Math.sqrt((3 * E * t * mPerU * 2 * stroke * mPerU) / (2 * sigT)) / mPerU;
  // the blade lies across the stroke, on its far side, its tip at the stroke's
  // mid; the anchor is L back along the side away from the crown (the plate's
  // rim is the other way), raised by γ until the staff is cleared
  const Qm = { s: (Q0.s + Q1.s) / 2, l: (Q0.l + Q1.l) / 2 };
  const across = { s: -sd.l, l: sd.s };               // the stroke turned a right angle
  const back = across.s < 0 ? across : { s: -across.s, l: -across.l };   // toward −s
  const tip = { s: Qm.s + sd.s * rho, l: Qm.l + sd.l * rho };
  const tangent = (A, Q) => {   // the blade from A tangent to the pin circle (Q, rho) on the stroke's far side
    const dx = Q.s - A.s, dy = Q.l - A.l, d = Math.hypot(dx, dy), phi = Math.asin(rho / d);
    const base = Math.atan2(dy, dx);
    let best = null;
    for (const sgn of [1, -1]) {
      const ang = base + sgn * phi, len = Math.sqrt(d * d - rho * rho);
      const T = { s: A.s + Math.cos(ang) * len, l: A.l + Math.sin(ang) * len };
      const side = (T.s - Q.s) * sd.s + (T.l - Q.l) * sd.l;   // + = on the stroke's far side
      if (!best || side > best.side) best = { T, len, ang, side };
    }
    return best;
  };
  const segDist = (A, B, P) => {
    const vx = B.s - A.s, vy = B.l - A.l, L2 = vx * vx + vy * vy;
    const u = Math.max(0, Math.min(1, ((P.s - A.s) * vx + (P.l - A.l) * vy) / L2));
    return Math.hypot(P.s - A.s - u * vx, P.l - A.l - u * vy);
  };
  const need = KEYLESS_STAFF_R + t / 2 + CLEAR_MARGIN + MEASURED_MARGIN_BAND;
  const anchorAt = (g) => ({ s: tip.s + L * (back.s * Math.cos(g) + sd.s * Math.sin(g)), l: tip.l + L * (back.l * Math.cos(g) + sd.l * Math.sin(g)) });
  const clearAt = (g) => {
    const A = anchorAt(g);
    let m = Infinity;
    for (const a of [YOKE_A_SEAT, (YOKE_A_SEAT + YOKE_A_FULL) / 2, YOKE_A_FULL])
      m = Math.min(m, segDist(A, tangent(A, ykTailPinAt(a)).T, { s: YK_DS, l: YK_C }));
    return m;
  };
  let lo = 0, hi = 0.8;
  for (let k = 0; k < 64; k++) { const m = (lo + hi) / 2; if (clearAt(m) >= need) hi = m; else lo = m; }
  const gamma = hi, A = anchorAt(gamma);
  // the blade's FREE line: through the anchor, bent one stroke short of the seat
  // tangent at its tip — so the deflection at any station is the tip's distance
  // from it, measured square to the free line
  const at = (a) => {
    const Q = ykTailPinAt(a), tg = tangent(A, Q);
    return { Q, T: tg.T, len: tg.len, ang: tg.ang, n: { s: -Math.sin(tg.ang), l: Math.cos(tg.ang) } };
  };
  const s0 = at(YOKE_A_SEAT);
  // the free line: A→T0 turned by asin(stroke/len) the way that moves its tip
  // back along −stroke (the pin has pushed it one stroke out at seat)
  const turn = Math.asin(Math.min(1, stroke / s0.len));
  const tipOf = (ang) => ({ s: A.s + Math.cos(ang) * s0.len, l: A.l + Math.sin(ang) * s0.len });
  const along = (p) => p.s * sd.s + p.l * sd.l;
  const freeAng = along(tipOf(s0.ang + turn)) < along(tipOf(s0.ang - turn)) ? s0.ang + turn : s0.ang - turn;
  const fd = { s: Math.cos(freeAng), l: Math.sin(freeAng) }, fn = { s: -fd.l, l: fd.s };
  const deflAt = (a) => { const T = at(a).T; return Math.abs((T.s - A.s) * fn.s + (T.l - A.l) * fn.l); };
  // force on the pin: along the bent blade's normal, AWAY from the blade (it
  // pushes the pin back along −stroke); its moment about the yoke's pivot
  const endsRaw = [0, 1].map((pull) => {
    const a = pull ? YOKE_A_FULL : YOKE_A_SEAT, g = at(a), d = deflAt(a);
    let push = { s: g.n.s, l: g.n.l };
    if (push.s * sd.s + push.l * sd.l > 0) push = { s: -push.s, l: -push.l };
    const M = cross2({ s: g.Q.s - YK_DS, l: g.Q.l - YK_C }, push);   // per unit force, in u
    const row = KEYLESS_HOP[pull ? KEYLESS_HOP.length - 1 : 0];
    return { a, defl_u: d, armSpring_u: Math.abs(M), dY_u: row.dY, len_u: g.len, turnsBack: M < 0 };
  });
  // the scale: N(p) = k·δ(p)·armSpring(p)/dY(p); N(0)·N(1) = lo·hi
  const [wLo, wHi] = SELECTOR_DETENT_WINDOW_MN;
  const g0 = endsRaw[0].defl_u * mPerU * endsRaw[0].armSpring_u / endsRaw[0].dY_u;
  const g1 = endsRaw[1].defl_u * mPerU * endsRaw[1].armSpring_u / endsRaw[1].dY_u;
  const k = Math.sqrt((wLo * wHi) / (g0 * g1)) / 1000;   // N/m (the window is in mN)
  const I = (k * Math.pow(L * mPerU, 3)) / (3 * E);
  const w = (12 * I) / Math.pow(t * mPerU, 3) / mPerU;          // the blade's height, u
  const ends = endsRaw.map((e) => {
    const F_mN = 1000 * k * e.defl_u * mPerU;
    return Object.freeze({ ...e, F_mN, N_mN: (F_mN * e.armSpring_u) / e.dY_u,
      sigma_Pa: (3 * E * t * mPerU * e.defl_u * mPerU) / (2 * Math.pow(L * mPerU, 2)) });
  });
  return Object.freeze({ t_u: t, w_u: w, L_u: L, k_N_per_m: k, stroke_u: stroke, gamma, anchor: A, freeAng,
    staffClear_u: clearAt(gamma), staffNeed_u: need, sigmaTarget_Pa: sigT, ends, bladeAt: at });
})();

// ---------------------------------------------------------------------------
// TODO 214 — THE TWO LEVERS' OUTLINES, cut from the solves above. MODELING.md
// rule 1: the builder consumes the outline the solve was written against, so
// the metal and the arithmetic share one source. Everything here is in the
// LEVER-CANONICAL frame — the lever's own pivot at the origin, s across (+ =
// outboard at mid-stroke), l along (the beak at −l, the tail at +l) — and
// `toLeverLocal` maps it into the group's local frame (x = −sideSign·s,
// y = −l: a half turn where sideSign = +1, a mirror where −1; the extrude
// normalises the winding either way).
export const toLeverLocal = (p, sideSign) => ({ x: -sideSign * p.s, y: -p.l });
// One convex bite out of a simple polygon: P minus the convex polygon C, where
// C crosses P's boundary exactly twice. The new boundary follows C's arc that
// lies inside P. Returns null if the bite is not a single one (the caller warns).
function insidePoly(P, q) {
  let w = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j];
    if ((a.l > q.l) !== (b.l > q.l) && q.s < ((b.s - a.s) * (q.l - a.l)) / (b.l - a.l) + a.s) w = !w;
  }
  return w;
}
function segX(a, b, c, d) {
  const r = { s: b.s - a.s, l: b.l - a.l }, q = { s: d.s - c.s, l: d.l - c.l };
  const den = r.s * q.l - r.l * q.s;
  if (Math.abs(den) < 1e-15) return null;
  const t = ((c.s - a.s) * q.l - (c.l - a.l) * q.s) / den, u = ((c.s - a.s) * r.l - (c.l - a.l) * r.s) / den;
  return (t >= 0 && t < 1 && u >= 0 && u < 1) ? { t, u, p: { s: a.s + t * r.s, l: a.l + t * r.l } } : null;
}
export function biteConvex(P, C) {
  const hits = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    for (let j = 0; j < C.length; j++) {
      const x = segX(a, b, C[j], C[(j + 1) % C.length]);
      if (x) hits.push({ i, j, t: x.t, u: x.u, p: x.p });
    }
  }
  if (hits.length !== 2) return null;
  hits.sort((h1, h2) => (h1.i - h2.i) || (h1.t - h2.t));
  const [h0, h1] = hits;
  // which of P's two chains between the hits lies outside C — that one stays
  const chainA = [];   // h0 → h1 forward along P
  for (let k = h0.i + 1; k <= h1.i; k++) chainA.push(P[k % P.length]);
  const aOut = chainA.length ? !insidePoly(C, chainA[Math.floor(chainA.length / 2)]) : false;
  // simpler and robust: collect C's vertices between the two crossing edges in
  // each direction, and keep the run whose interior lies inside P
  const runFwd = [], runBwd = [];
  for (let j = (h0.j + 1) % C.length; j !== (h1.j + 1) % C.length; j = (j + 1) % C.length) runFwd.push(C[j]);
  for (let j = h0.j; j !== h1.j; j = (j - 1 + C.length) % C.length) runBwd.push(C[j]);
  const inP = (run) => run.length ? insidePoly(P, run[Math.floor(run.length / 2)]) : true;
  const cRun = inP(runFwd) && !inP(runBwd) ? runFwd : runBwd;   // h0 → h1 along C, through P's interior
  if (aOut) {
    // keep P's forward chain h0→h1 and close back along C from h1 to h0
    return [h0.p, ...chainA, h1.p, ...cRun.slice().reverse()];
  }
  // keep P's chain h1 → h0 (the rest), bridging h0 → h1 along C
  const rest = [];
  for (let k = h1.i + 1; k <= h0.i + P.length; k++) rest.push(P[k % P.length]);
  return [h1.p, ...rest, h0.p, ...cRun];
}
// the convex hull of a point set (monotone chain), CCW
function hull2(pts) {
  const P = pts.slice().sort((a, b) => (a.s - b.s) || (a.l - b.l));
  const cr = (o, a, b) => (a.s - o.s) * (b.l - o.l) - (a.l - o.l) * (b.s - o.s);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  up.pop(); lo.pop();
  return lo.concat(up);
}
// a polygonal stadium about the segment a→b, radius r, `n` points per cap (CCW)
function stadium(a, b, r, n = 24) {
  const ang = Math.atan2(b.l - a.l, b.s - a.s), out = [];
  for (let i = 0; i <= n; i++) { const t = ang - Math.PI / 2 + (Math.PI * i) / n; out.push({ s: b.s + r * Math.cos(t), l: b.l + r * Math.sin(t) }); }
  for (let i = 0; i <= n; i++) { const t = ang + Math.PI / 2 + (Math.PI * i) / n; out.push({ s: a.s + r * Math.cos(t), l: a.l + r * Math.sin(t) }); }
  return out;
}
// THE SETTING LEVER. The §13 plan is kept where nothing asks otherwise: the
// same 3-wide plate (SL_HW each side), its sides the same quadratic from the
// tail's corners through (1.8·SL_HW, 0) toward (0.55·SL_HW, −0.85·SL_BEAK). Three
// things are cut into it:
//   · THE BEAK ENDS where its bevelled metal clears the groove collars by the
//     margin at the body's underside — the end's corners are its lowest
//     points over the stroke, so the end is SOLVED there (SL_BEAK_END);
//   · a LUG over the collars carries the pin the rest of the way: a stadium from
//     inside the body's end to the pin's centre, its wall round the pin one §50
//     floor (STOCK_MIN_U);
//   · THE FLANK: the yoke's tail pin sweeps a near-straight path in the lever's
//     frame (it touches the flank at every station, so its centres lie on a
//     line), and a stadium about that path — the pin plus the margin plus the
//     extrude's bevel, slid toward the pin by the margin less the relief — is
//     bitten out of the plate. Its straight side IS the flank, landed so the
//     BEVELLED wall stands on the solved line; everywhere else the plate stands
//     the margin off the pin. The path is run on one margin past each end so
//     the contact never reaches the bite's round ends.
export const SL_HW = 1.5;
export const SETTING_LEVER_CUT = (() => {
  const hw = SL_HW, bev = SL_BODY_BEVEL;
  const quad = (t, sgn) => {
    const p0 = { s: sgn * hw, l: SL_TAIL }, p1 = { s: sgn * 1.8 * hw, l: 0 }, p2 = { s: sgn * 0.55 * hw, l: -0.85 * SL_BEAK };
    const u = 1 - t;
    return { s: u * u * p0.s + 2 * u * t * p1.s + t * t * p2.s, l: u * u * p0.l + 2 * u * t * p1.l + t * t * p2.l };
  };
  // the body's underside, relative to the stem axis, and the collars' keep-out
  // there: the nominal outline must clear (R + margin) both at the bottom face
  // and at the top of the bottom chamfer, where the bevel has grown it
  const dzB = (Z_SETTING_LEVER - SL_BODY_T / 2 - bev) - Z_KEYLESS;
  const keep = GROOVE_COLLAR_R + CLEAR_MARGIN + MEASURED_MARGIN_BAND;
  // (the bevel grows a CORNER by bev / cos(half its turn), MODELING.md rule 1 —
  // the beak end's corners are its lowest points, so their miter is the bevel
  // the end is cleared with: measured, a plain bev left collar Out 0.1492 off)
  const miter = (() => {
    let tE = 0, tB = 1;
    for (let k = 0; k < 60; k++) { const m = (tE + tB) / 2; if (quad(m, 1).l > -0.8 * SL_BEAK) tE = m; else tB = m; }
    const a = quad(tE - 1e-4, 1), b = quad(tE, 1);
    const side = Math.atan2(b.l - a.l, b.s - a.s), turn = Math.abs(Math.PI - Math.abs(side - Math.PI));   // the side's heading against the end's (−s)
    return bev / Math.cos(Math.min(turn, Math.PI - 0.2) / 2);
  })();
  const latMin = Math.max(Math.sqrt(keep * keep - dzB * dzB), miter + Math.sqrt(Math.max(0, keep * keep - Math.pow(dzB + bev, 2))));
  // the side curve's s at a given l (the quadratic is monotone in l)
  const sideAt = (l) => { let lo = 0, hi = 1; for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (quad(m, 1).l > l) lo = m; else hi = m; } return quad((lo + hi) / 2, 1).s; };
  // the end's corner's lowest lateral over the stroke: SL_C + s·sin θ + l·cos θ
  const lowest = (yb) => {
    const w = sideAt(-yb);
    let m = Infinity;
    for (let i = 0; i <= 64; i++) {
      const th = -SL_TILT + (2 * SL_TILT * i) / 64;
      for (const s of [-w, w]) m = Math.min(m, SL_C + s * Math.sin(th) - yb * Math.cos(th));
    }
    return m;
  };
  let lo = 0.5 * SL_BEAK, hi = 0.85 * SL_BEAK;
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (lowest(m) >= latMin) lo = m; else hi = m; }
  const beakEnd = lo, wEnd = sideAt(-beakEnd);
  // the body: tail edge, the −s side down, the end, the +s side up (CCW in s,l)
  const N = 48, body = [];
  const tEnd = (() => { let a = 0, b = 1; for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (quad(m, 1).l > -beakEnd) a = m; else b = m; } return (a + b) / 2; })();
  for (let i = 0; i <= N; i++) body.push(quad((tEnd * i) / N, -1));         // −s side, tail → end
  for (let i = N; i >= 0; i--) body.push(quad((tEnd * i) / N, 1));          // +s side, end → tail
  // (the tail edge closes from (hw, SL_TAIL) back to (−hw, SL_TAIL))
  // the flank bite
  const P0 = toLever(ykTailPinAt(YOKE_A_SEAT), slLeverTiltAt(0)), P1 = toLever(ykTailPinAt(YOKE_A_FULL), slLeverTiltAt(1));
  const dl = Math.hypot(P1.s - P0.s, P1.l - P0.l), ex = { s: (P1.s - P0.s) / dl, l: (P1.l - P0.l) / dl };
  const sh = CLEAR_MARGIN - SEAT_RELIEF;
  const nF = { s: SL_FLANK.nx, l: SL_FLANK.ny };
  const A = { s: P0.s - ex.s * CLEAR_MARGIN + nF.s * sh, l: P0.l - ex.l * CLEAR_MARGIN + nF.l * sh };
  const B = { s: P1.s + ex.s * CLEAR_MARGIN + nF.s * sh, l: P1.l + ex.l * CLEAR_MARGIN + nF.l * sh };
  const biteR = YK_TAIL_PIN_R + CLEAR_MARGIN + bev + MEASURED_MARGIN_BAND;
  // …run out through the plate's edge along the flank's normal, so the bite is
  // an open notch and not a slot: a slot would leave a sliver of plate on the
  // pin's far side, under §50's floor where it tapers out (the convex hull of
  // the stadium and its translate is still convex, which is what the bite needs)
  const run = 4 * hw;
  const st = stadium(A, B, biteR);
  const bite = hull2([...st, ...st.map((q) => ({ s: q.s + nF.s * run, l: q.l + nF.l * run }))]);
  const cut = biteConvex(body, bite);
  // the boss under the plate (the pivot's screw seat) stands the margin off the
  // pin's sweep: its radius is the sweep's nearest approach to the pivot less
  // the pin and the margin — and no more than the §13 boss (1.5·SL_HW)
  const segNear = (() => {
    const vx = P1.s - P0.s, vy = P1.l - P0.l, L2 = vx * vx + vy * vy;
    const u = Math.max(0, Math.min(1, -(P0.s * vx + P0.l * vy) / L2));
    return Math.hypot(P0.s + u * vx, P0.l + u * vy);
  })();
  const bossR = Math.min(1.5 * hw, segNear - YK_TAIL_PIN_R - CLEAR_MARGIN - MEASURED_MARGIN_BAND);
  // the lug: from one plate-width inside the body's end to the pin's centre
  const lugHalf = SL_BEAK_PIN_R + STOCK_MIN_U;
  const lug = stadium({ s: 0, l: -(beakEnd - hw) }, { s: 0, l: -SL_BEAK }, lugHalf, 16);
  return Object.freeze({ body: cut, bodyUncut: body, bite, lug, beakEnd, wEnd, latMin, bossR, lugHalf,
    flankFrom: P0, flankTo: P1, flankNormal: nF });
})();

// ---------------------------------------------------------------------------
// solveKeyless (§13 step 3b) — the P-dependent XY FRAME as a pure function:
// the stem line (uWind/vPerp/sideSign), the keyless cluster's distances
// along it, the setting-lever/yoke pivots with their pull-driven angle
// functions, the plate radius, and the dial-side locals that radius fixes
// (dialRadius, sub-dial positions, the shared sub-dial well radius).
// Same contract as solveLayout: everything measured arrives as an argument
// (outline — each part's own outline radius, with the drum's REAL radius
// under 'barrel'), pitch radii are closed-form from the module/teeth
// constants above, and every expression is ported VERBATIM so the geometry
// fingerprint is bit-identical. main.js destructures the result under the
// same names the in-line block used to declare, so downstream consumers —
// plate openings, keyless assembly, dial build — are unchanged.
// ---------------------------------------------------------------------------
// §307 — THE PLATE'S RIM MARGIN: the bare metal past the outermost station's
// outline, 5 u (1.9 mm) — the literal plateR carried as `+= 5` since §13, now
// named so the round plate and the form rectangle read one number.
export const PLATE_RIM_MARGIN = 5;
// §307 — THE FORM RECTANGLE LAW. The tightest axis-aligned rectangle that
// contains every circle (centre, radius, and that circle's own rim margin), in
// the frame the circles are given in. `cornerR` is the common rim margin: see
// solveKeyless's derivation. Pure, so the page and tools/form-layout.mjs read
// one law; the optimiser's objective is this rectangle's area.
export function formRect(circles) {
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity, rim = 0;
  for (const c of circles) {
    const reach = c.r + (c.rim || 0);
    xMin = Math.min(xMin, c.x - reach); xMax = Math.max(xMax, c.x + reach);
    yMin = Math.min(yMin, c.y - reach); yMax = Math.max(yMax, c.y + reach);
    rim = Math.max(rim, c.rim || 0);
  }
  const hw = (xMax - xMin) / 2, hh = (yMax - yMin) / 2;
  return Object.freeze({
    xMin, xMax, yMin, yMax, hw, hh, cx: (xMin + xMax) / 2, cy: (yMin + yMax) / 2,
    cornerR: Math.min(rim, hw, hh), area: 4 * hw * hh,
  });
}
// §308 landing 1 — THE CASE SHAPE LIBRARY: ONE law for every outline a case,
// a plate and a dial are cut to. `caseShapeOf(kind, box, opts)` returns
//
//   { kind, bounds, hw, hh, cx, cy, xMin, xMax, yMin, yMax, accuracy,
//     inset(x, y)        signed distance to the outline, + inside
//     foot(x, y)         the outline's point nearest (x, y), [x, y] (§311 landing 2)
//     exit(az, off = 0)  distance along the ray at azimuth `az` whose base
//                        stands `off` to its left (on (−sin az, cos az)) from
//                        the ORIGIN, to where it leaves the outline (NaN: the
//                        ray's line misses the shape)
//     grown(g, { cornerR })  the shape offset outward by g (negative: inward)
//                        — a TRUE offset, the same kind where the family is
//                        closed under offsetting. `cornerR` (§311) HOLDS the
//                        rect's and the tonneau's corner round at that radius
//                        instead of offsetting it (an inward offset past the
//                        round would leave a sharp corner): the straights and
//                        the long arcs are still the exact offset, and the
//                        corner arc of the held radius is re-sited tangent to
//                        them. The circle and the cushion have no corner
//                        primitive and ignore it.
//     loop({ grow = 0, segs })  the grown outline as a closed CCW [x, y] array,
//                        the last point not repeated; held convex (so simple)
//   }
//
// Every shape is a closed CONVEX curve held as a list of PRIMITIVES — straight
// segments and circular arcs, wound CCW — so inset, exit and loop are one
// generic reading of the list: inset is the exact distance to the nearest
// primitive, signed by that primitive's outward normal at the foot (exact on a
// G1 boundary, which every kind below is); exit is the farthest ray crossing.
// The kinds, `box` = { xMin, xMax, yMin, yMax } (the shape's BOUNDS) except the
// circle's { cx, cy, r }:
//   · 'circle' — one full arc. Exact; grow g is radius r + g.
//   · 'rect'   — the rounded rectangle (corner radius opts.cornerR, default
//     PLATE_RIM_MARGIN — formRect's own law, min(rim, hw, hh)): four segments
//     and four quarter arcs. Exact; grow g is bounds ±g, corner rc + g (an
//     inward grow past the corner radius leaves a sharp corner, rc 0 — still
//     the exact offset of a rectangle).
//   · 'cushion' — the SUPERELLIPSE |x'/a|^n + |y'/b|^n = 1 about the box's
//     centre (Lamé's curve), n = opts.n, default CUSHION_N. Its offset is not
//     a superellipse and its distance has no closed form, so it is held as a
//     DENSE POLYLINE: CUSHION_SAMPLES points at equal ARC LENGTH (resampled off
//     a 16× finer parametric walk, x' = a·sgn(cos t)|cos t|^(2/n) and the same
//     in y), and every inset, exit and grow is the polyline's — exact for the
//     polyline, within its `accuracy` of the curve: the largest deviation of a
//     chord from the curve between its ends, measured at build (the sagitta;
//     ~5e-4 u at CUSHION_SAMPLES on a 45 u box, reported on the shape). A grow
//     moves every sample along the curve's ANALYTIC normal (the gradient of the
//     implicit form), which is the exact offset curve sampled.
//   · 'tonneau' — the BARREL: the two short ENDS straight (y' = ±b), the two
//     long SIDES circular arcs bowed outward, each through its apex (±a, 0) on
//     the box's side and through the ends' corners (±(a − e), ±b), e =
//     opts.bow·a (TONNEAU_BOW); radius R = (e² + b²)/(2e), centre (±(a − R),
//     0). The corners where a side meets an end are rounded tangent to both
//     at opts.cornerR (default PLATE_RIM_MARGIN, the rect's corner): the corner
//     circle's centre stands rc inside the end and R − rc from the side's
//     centre. Exact (arcs and segments); grow g adds g to R, to rc and to b and
//     keeps every centre — the offset of a G1 arc-and-line curve is the same
//     construction at those radii, so the family is closed under it.
// The shape library is the owner's styling vocabulary; its SIZE is never
// typed — main.js FITS it (see `fitCaseShape`).
//
// §308 — THE CUSHION'S EXPONENT, the owner's styling input in the strap
// width's standing (CASE_LUG_T): n = 4, the "squircle". n = 2 is the ellipse
// and n → ∞ the rectangle; 4 is the classic cushion case's softened square —
// the shoulder along the diagonal stands at 2^(−1/4) = 0.84 of the box's
// corner, against the ellipse's 0.71 — and its curvature vanishes at the four
// axis points, so the ends the lugs weld to are flat to fourth order.
export const CUSHION_N = 4;
// The cushion's polyline resolution: the sagitta it leaves (`accuracy`) must
// be well under CLEAR_MARGIN, the finest distance any consumer judges; 1024
// equal-arc samples on a 45 u box measure ~5e-4 u, 300× under it.
export const CUSHION_SAMPLES = 1024;
// §308 — THE TONNEAU'S BOW, the owner's styling input: the long sides stand
// in by e = 0.12·a at the ends — a barrel the eye reads as bowed (the
// classic tonneau's sides converge by roughly a tenth of the width at the
// ends) while the ends stay long enough to carry the lugs flat.
export const TONNEAU_BOW = 0.12;

const TAU = 2 * Math.PI;
const angIn = (a, a0, a1) => {           // is angle a on the CCW sweep a0 → a1 (a1 > a0, sweep ≤ 2π)?
  const d = ((a - a0) % TAU + TAU) % TAU;
  return d <= (a1 - a0) + 1e-12;
};
// One primitive's three readings. seg: { a: [x, y], b: [x, y] } — on a CCW
// loop its outward normal is the edge direction turned −90°. arc: { c, r, a0,
// a1 } CCW (a1 > a0) — convex, its outward normal radial.
function primFoot(p, x, y) {
  if (p.seg) {
    const [ax, ay] = p.a, [bx, by] = p.b, ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / L2));
    const fx = ax + t * ex, fy = ay + t * ey, L = Math.sqrt(L2);
    // at an end the foot is a vertex: the normal is the vertex's (p.na / p.nb, the
    // bisector of its two edges), so a point in the corner's normal cone signs right
    let nx = ey / L, ny = -ex / L;
    if (t === 0 && p.na) [nx, ny] = p.na; else if (t === 1 && p.nb) [nx, ny] = p.nb;
    return { d: Math.hypot(x - fx, y - fy), s: (x - fx) * nx + (y - fy) * ny, fx, fy };
  }
  const [cx, cy] = p.c, th = Math.atan2(y - cy, x - cx), rr = Math.hypot(x - cx, y - cy);
  if (angIn(th, p.a0, p.a1)) return { d: Math.abs(rr - p.r), s: rr - p.r, fx: cx + p.r * Math.cos(th), fy: cy + p.r * Math.sin(th) };
  let best = null;
  for (const a of [p.a0, p.a1]) {
    const fx = cx + p.r * Math.cos(a), fy = cy + p.r * Math.sin(a), d = Math.hypot(x - fx, y - fy);
    if (!best || d < best.d) best = { d, s: (x - fx) * Math.cos(a) + (y - fy) * Math.sin(a), fx, fy };
  }
  return best;
}
function primRay(p, bx, by, ux, uy) {     // every t ≥ −∞ at which the line base + t·u crosses p
  const out = [];
  if (p.seg) {
    const [ax, ay] = p.a, ex = p.b[0] - ax, ey = p.b[1] - ay;
    const den = ux * ey - uy * ex;
    if (Math.abs(den) < 1e-15) return out;
    const wx = ax - bx, wy = ay - by;
    const t = (wx * ey - wy * ex) / den, s = (wx * uy - wy * ux) / den;
    if (s >= -1e-12 && s <= 1 + 1e-12) out.push(t);
    return out;
  }
  const wx = bx - p.c[0], wy = by - p.c[1];
  const b = wx * ux + wy * uy, c = wx * wx + wy * wy - p.r * p.r, d = b * b - c;
  if (d < 0) return out;
  for (const t of [-b - Math.sqrt(d), -b + Math.sqrt(d)]) {
    if (angIn(Math.atan2(wy + t * uy, wx + t * ux), p.a0, p.a1)) out.push(t);
  }
  return out;
}
// The loop: each primitive emits its start and its interior samples, never its
// end (the next primitive's start), so the loop's last point is not repeated.
// An arc takes ceil(sweep / 2π · segs) chords, or more when `maxChord` (the
// tonneau's: 1 u, its side arcs being long and shallow) asks; a segment is its two ends.
function primLoop(prims, segs, maxChord = Infinity) {
  const pts = [];
  for (const p of prims) {
    if (p.seg) { pts.push([p.a[0], p.a[1]]); continue; }
    if (p.r <= 0) { pts.push([p.c[0], p.c[1]]); continue; }
    const n = Math.max(1, Math.ceil(((p.a1 - p.a0) / TAU) * segs - 1e-9), Math.ceil(((p.a1 - p.a0) * p.r) / maxChord - 1e-9));
    for (let i = 0; i < n; i++) {
      const a = p.a0 + (p.a1 - p.a0) * (i / n);
      pts.push([p.c[0] + p.r * Math.cos(a), p.c[1] + p.r * Math.sin(a)]);
    }
  }
  return pts;
}
// A closed polyline as segment primitives, each carrying its two vertex normals.
function polyPrims(pts) {
  const n = pts.length, en = [];
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n], L = Math.hypot(bx - ax, by - ay);
    en.push([(by - ay) / L, -(bx - ax) / L]);
  }
  const vn = en.map((e, i) => { const f = en[(i + n - 1) % n], x = e[0] + f[0], y = e[1] + f[1], L = Math.hypot(x, y); return [x / L, y / L]; });
  return pts.map((a, i) => ({ seg: true, a, b: pts[(i + 1) % n], na: vn[i], nb: vn[(i + 1) % n] }));
}
// CONVEX, and so SIMPLE: every turn left (cross ≥ 0 to float noise) and the
// loop's turning totals one revolution. Returns the worst turn, for the warn.
export function loopConvexity(pts) {
  const n = pts.length; let worst = Infinity, turn = 0;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[(i + n - 1) % n], [bx, by] = pts[i], [cx, cy] = pts[(i + 1) % n];
    const ux = bx - ax, uy = by - ay, vx = cx - bx, vy = cy - by;
    const cr = (ux * vy - uy * vx) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1);
    worst = Math.min(worst, cr);
    turn += Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  }
  return { worst, turns: turn / TAU, ok: worst >= -1e-9 && Math.abs(turn / TAU - 1) < 1e-6 };
}

// The cushion's base polyline (unit-free: computed per box) and its normals.
function cushionSamples(a, b, n, cx, cy) {
  const F = 16 * CUSHION_SAMPLES;
  const pe = (t) => { const c = Math.cos(t), s = Math.sin(t); return [a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n)]; };
  const fine = [], cum = [0];
  for (let i = 0; i <= F; i++) fine.push(pe((TAU * i) / F));
  for (let i = 1; i <= F; i++) cum.push(cum[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const L = cum[F], ts = [];
  for (let k = 0, j = 0; k < CUSHION_SAMPLES; k++) {
    const s = (L * k) / CUSHION_SAMPLES;
    while (cum[j + 1] < s) j++;
    const f = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1);
    ts.push((TAU * (j + f)) / F);
  }
  const pts = ts.map(pe);
  const nrm = pts.map(([x, y]) => {
    const gx = n * Math.sign(x) * Math.pow(Math.abs(x / a), n - 1) / a, gy = n * Math.sign(y) * Math.pow(Math.abs(y / b), n - 1) / b, L2 = Math.hypot(gx, gy);
    return [gx / L2, gy / L2];
  });
  // THE SAGITTA, measured: each chord against the curve at its parametric middle
  let sag = 0;
  for (let k = 0; k < ts.length; k++) {
    const t0 = ts[k], t1 = k + 1 < ts.length ? ts[k + 1] : TAU;
    const [mx, my] = pe((t0 + t1) / 2), [px, py] = pts[k], [qx, qy] = pts[(k + 1) % pts.length];
    const ex = qx - px, ey = qy - py, Lc = Math.hypot(ex, ey);
    sag = Math.max(sag, Math.abs((mx - px) * ey - (my - py) * ex) / Lc);
  }
  return { pts: pts.map(([x, y]) => [x + cx, y + cy]), nrm, sag };
}

function shapeFrom(kind, prims, extra) {
  // the bounds, read off the primitives themselves (an arc's extreme lies at an
  // axis angle inside its sweep, else at an end)
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  const take = (x, y) => { xMin = Math.min(xMin, x); xMax = Math.max(xMax, x); yMin = Math.min(yMin, y); yMax = Math.max(yMax, y); };
  for (const p of prims) {
    if (p.seg) { take(...p.a); take(...p.b); continue; }
    for (const a of [p.a0, p.a1]) take(p.c[0] + p.r * Math.cos(a), p.c[1] + p.r * Math.sin(a));
    for (let k = -4; k <= 8; k++) { const a = (k * Math.PI) / 2; if (a >= p.a0 - 1e-12 && a <= p.a1 + 1e-12) take(p.c[0] + p.r * Math.cos(a), p.c[1] + p.r * Math.sin(a)); }
  }
  const bounds = Object.freeze({ xMin, xMax, yMin, yMax });
  const nearest = (x, y) => {
    let best = null;
    for (const p of prims) { const f = primFoot(p, x, y); if (!best || f.d < best.d) best = f; }
    return best;
  };
  const inset = (x, y) => { const best = nearest(x, y); return best.s > 0 ? -best.d : best.d; };
  // §311 landing 2 — the outline's point nearest (x, y): the foot of the
  // shortest segment from it, on the primitive inset() measured (exact for
  // the arcs and straights; the cushion's polyline within its accuracy).
  const foot = (x, y) => { const best = nearest(x, y); return [best.fx, best.fy]; };
  const exit = (az, off = 0) => {
    const ux = Math.cos(az), uy = Math.sin(az), bx = -uy * off, by = ux * off;
    let t = -Infinity;
    for (const p of prims) for (const k of primRay(p, bx, by, ux, uy)) t = Math.max(t, k);
    return t > -Infinity ? t : NaN;
  };
  const shape = {
    kind, bounds, ...bounds, hw: (xMax - xMin) / 2, hh: (yMax - yMin) / 2,
    cx: (xMin + xMax) / 2, cy: (yMin + yMax) / 2, accuracy: extra.accuracy ?? 0,
    cornerR: extra.cornerR ?? null, prims, inset, foot, exit, grown: extra.grown,
    loop: ({ grow = 0, segs = extra.segs } = {}) => {
      const s = grow === 0 ? shape : extra.grown(grow);
      const pts = primLoop(s.prims, segs, extra.maxChord);
      const cv = loopConvexity(pts);
      if (!cv.ok)
        console.warn(`§308: the ${kind} outline grown ${grow.toFixed(3)} is not a simple convex loop — `
          + `worst turn ${cv.worst.toExponential(2)} (required ≥ 0), ${cv.turns.toFixed(6)} revolutions (required 1)`);
      return pts;
    },
  };
  return Object.freeze(shape);
}

export function caseShapeOf(kind, box, opts = {}) {
  const segs = opts.segs ?? 48;   // chords per full turn of an arc — formLoop's 12 per quarter
  if (kind === 'circle') {
    const { cx = 0, cy = 0, r } = box;
    const prims = [{ c: [cx, cy], r, a0: 0, a1: TAU }];
    return shapeFrom(kind, prims, { segs, grown: (g) => caseShapeOf('circle', { cx, cy, r: r + g }, opts) });
  }
  const { xMin, xMax, yMin, yMax } = box;
  const cx = (xMin + xMax) / 2, cy = (yMin + yMax) / 2, a = (xMax - xMin) / 2, b = (yMax - yMin) / 2;
  if (kind === 'rect') {
    const rc = Math.max(0, Math.min(opts.cornerR ?? PLATE_RIM_MARGIN, a, b));
    const x0 = xMin + rc, x1 = xMax - rc, y0 = yMin + rc, y1 = yMax - rc, H = Math.PI / 2;
    const prims = [
      { c: [x1, y0], r: rc, a0: -H, a1: 0 }, { seg: true, a: [xMax, y0], b: [xMax, y1] },
      { c: [x1, y1], r: rc, a0: 0, a1: H }, { seg: true, a: [x1, yMax], b: [x0, yMax] },
      { c: [x0, y1], r: rc, a0: H, a1: 2 * H }, { seg: true, a: [xMin, y1], b: [xMin, y0] },
      { c: [x0, y0], r: rc, a0: 2 * H, a1: 3 * H }, { seg: true, a: [x0, yMin], b: [x1, yMin] },
    ].filter((p) => !p.seg || Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) > 1e-12);
    return shapeFrom(kind, prims, { segs, cornerR: rc,
      grown: (g, { cornerR: hold } = {}) => caseShapeOf('rect', { xMin: xMin - g, xMax: xMax + g, yMin: yMin - g, yMax: yMax + g }, { ...opts, cornerR: hold ?? rc + g }) });
  }
  if (kind === 'tonneau') {
    // the construction's free parts: the side's centre offset sx and radius R,
    // the corner centre (kx, ky) and radius rc — grow adds g to R, rc and b
    const T = opts.tonneau ?? (() => {
      const e = (opts.bow ?? TONNEAU_BOW) * a, R = (e * e + b * b) / (2 * e);
      const rc = Math.max(0, Math.min(opts.cornerR ?? PLATE_RIM_MARGIN, b));
      const ky = b - rc, kx = (a - R) + Math.sqrt(Math.pow(R - rc, 2) - ky * ky);
      return { sx: a - R, R, kx, ky, rc, b };
    })();
    const { sx, R, kx, ky, rc } = T, bb = T.b;
    if (!(rc >= 0) || !(kx > 0))
      console.warn(`§308: the tonneau's corner round ${rc.toFixed(3)} u leaves no straight end (half-run ${kx.toFixed(3)} u, required > 0)`);
    const phi = Math.atan2(ky, kx - sx), H = Math.PI / 2;
    const C = (x, y) => [cx + x, cy + y];
    const prims = [
      { c: C(sx, 0), r: R, a0: -phi, a1: phi },
      { c: C(kx, ky), r: rc, a0: phi, a1: H },
      { seg: true, a: C(kx, bb), b: C(-kx, bb) },
      { c: C(-kx, ky), r: rc, a0: H, a1: Math.PI - phi },
      { c: C(-sx, 0), r: R, a0: Math.PI - phi, a1: Math.PI + phi },
      { c: C(-kx, -ky), r: rc, a0: Math.PI + phi, a1: 3 * H },
      { seg: true, a: C(-kx, -bb), b: C(kx, -bb) },
      { c: C(kx, -ky), r: rc, a0: 3 * H, a1: TAU - phi },
    ];
    // The offset keeps every centre (the corner's included) when the corner
    // round grows with it; a HELD corner round (§311) re-sites the corner's
    // centre by the same construction as the base's — rc' inside the offset
    // end, R' − rc' from the side's centre — so it stays tangent to both.
    const s = shapeFrom(kind, prims, { segs, maxChord: opts.maxChord ?? 1, cornerR: rc,
      grown: (g, { cornerR: hold } = {}) => {
        const R2 = R + g, b2 = bb + g, rc2 = hold ?? rc + g, ky2 = b2 - rc2;
        return caseShapeOf('tonneau', box, { ...opts, tonneau: { sx, R: R2, rc: rc2, b: b2, ky: ky2, kx: sx + Math.sqrt(Math.pow(R2 - rc2, 2) - ky2 * ky2) } });
      } });
    return Object.freeze({ ...s, flatHalf: kx });   // the straight end's half-run, where a flat lug may weld
  }
  if (kind === 'fitted') {
    // §317 — THE FITTED TONNEAU: the tonneau's construction with the two
    // freedoms the barrel holds fixed set free — the side arcs' CURVATURE
    // (opts.fitted.k = a/R, the half-width over the side's radius; the
    // tonneau's is 2·bow/(bow² + (b/a)²)) and the HEIGHT of their apex
    // (opts.fitted.tau: the apex stands tau·b above the box's centre; the
    // tonneau's is 0). Each side is the circle tangent to x = cx ± a at
    // (cx ± a, yA), so with tau ≠ 0 the ends are cut at different heights on
    // it and the barrel TAPERS — the end nearer the apex the wider. The two
    // ends stay straight (the lugs weld flat to them, form-case.js), each at
    // its own bound, so the box's yMin/yMax carry them independently; the
    // shape stays mirror-symmetric about x = cx (the hands' line, which is
    // what the dial's Y-flip needs, and the strap's). Corners rounded tangent
    // to side and end at opts.cornerR, the tonneau's rule. Exact (arcs and
    // segments); grow g adds g to R, to rc and to both ends and keeps every
    // centre (k and tau re-expressed on the grown box), the tonneau's closure.
    const rc = Math.max(0, Math.min(opts.cornerR ?? PLATE_RIM_MARGIN, b));
    const { k = 2 * TONNEAU_BOW / (Math.pow(TONNEAU_BOW, 2) + Math.pow(b / a, 2)), tau = 0 } = opts.fitted ?? {};
    const R = a / k, yA = cy + tau * b, sx = a - R;               // the right side's centre (cx + sx, yA); the left's mirrored
    const kxAt = (yc) => sx + Math.sqrt(Math.pow(R - rc, 2) - Math.pow(yc - yA, 2));   // a corner centre's x (from cx) at height yc
    const kT = kxAt(yMax - rc), kB = kxAt(yMin + rc);
    if (!(kT > 0) || !(kB > 0))
      console.warn(`§317: the fitted tonneau's corner round ${rc.toFixed(3)} u leaves no straight end (half-runs ${kT.toFixed(3)} / ${kB.toFixed(3)} u at the +y / −y ends, required > 0)`);
    const ang = (yc, kx) => Math.atan2(yc - yA, kx - sx);
    const pT = ang(yMax - rc, kT), pB = ang(yMin + rc, kB), H = Math.PI / 2;
    const X = (x) => cx + x;
    const prims = [
      { c: [X(sx), yA], r: R, a0: pB, a1: pT },
      { c: [X(kT), yMax - rc], r: rc, a0: pT, a1: H },
      { seg: true, a: [X(kT), yMax], b: [X(-kT), yMax] },
      { c: [X(-kT), yMax - rc], r: rc, a0: H, a1: Math.PI - pT },
      { c: [X(-sx), yA], r: R, a0: Math.PI - pT, a1: Math.PI - pB },
      { c: [X(-kB), yMin + rc], r: rc, a0: Math.PI - pB, a1: 3 * H },
      { seg: true, a: [X(-kB), yMin], b: [X(kB), yMin] },
      { c: [X(kB), yMin + rc], r: rc, a0: 3 * H, a1: TAU + pB },
    ];
    const s = shapeFrom(kind, prims, { segs, maxChord: opts.maxChord ?? 1, cornerR: rc,
      grown: (g, { cornerR: hold } = {}) => {
        const a2 = a + g, b2 = b + g;
        return caseShapeOf('fitted', { xMin: xMin - g, xMax: xMax + g, yMin: yMin - g, yMax: yMax + g },
          { ...opts, cornerR: hold ?? rc + g, fitted: { k: a2 / (R + g), tau: (yA - cy) / b2 } });
      } });
    // flatHalf, the tonneau's word, is the SHORTER end's half-run (where a flat lug may weld at both ends)
    return Object.freeze({ ...s, flatHalf: Math.min(kT, kB), flatTop: kT, flatBot: kB, fitted: Object.freeze({ k, tau, R, yA }) });
  }
  if (kind === 'cushion') {
    const n = opts.n ?? CUSHION_N;
    const base = opts.cushion ?? cushionSamples(a, b, n, cx, cy);
    const g0 = opts.cushionGrow ?? 0;
    const pts = g0 === 0 ? base.pts : base.pts.map(([x, y], i) => [x + g0 * base.nrm[i][0], y + g0 * base.nrm[i][1]]);
    if (g0 !== 0) {
      const cv = loopConvexity(pts);
      if (!cv.ok)
        console.warn(`§308: the cushion offset by ${g0.toFixed(3)} u folds — worst turn ${cv.worst.toExponential(2)} (required ≥ 0); `
          + 'an inward grow past the curve\'s least radius of curvature has no simple offset');
    }
    return shapeFrom(kind, polyPrims(pts), { segs, accuracy: base.sag,
      grown: (g) => caseShapeOf('cushion', box, { ...opts, cushion: base, cushionGrow: g0 + g }) });
  }
  throw new Error(`caseShapeOf: unknown kind '${kind}' (circle | rect | cushion | tonneau | fitted)`);
}

// §317 — A FORM SHAPE FROM ITS SPEC: `?formrect=`'s four bounds, and for the
// fitted tonneau its two further numbers (k, tau), as caseShapeOf's options.
// `formShapeOpts(shape)` hands a built shape's own options back, so a shape
// re-made in another frame (the dial's Y-flip, which mirrors x about the
// hands — the fitted tonneau is mirror-symmetric there — and translates y,
// which tau, measured from the box's own centre, rides unchanged) is the same
// outline. Every kind but the fitted tonneau is its box alone.
export function formShapeOpts(shape) {
  return shape?.fitted ? { fitted: { k: shape.fitted.k, tau: shape.fitted.tau } } : {};
}
export function formShapeOf(kind, spec, fallbackBox) {
  const box = spec ? { xMin: spec[0], xMax: spec[1], yMin: spec[2], yMax: spec[3] } : fallbackBox;
  return caseShapeOf(kind, box, kind === 'fitted' && spec?.length === 6 ? { fitted: { k: spec[4], tau: spec[5] } } : {});
}

// §308 — THE FIT. A shape's size is never typed: given the counted metal (the
// convex hull of its vertices, `hull` [[x, y]…] — the inner parallel body of a
// convex shape is convex, so a hull vertex is the worst case of every vertex
// it encloses, exactly) and the metal's axis box, the fitted shape is the
// SMALLEST scale s of the box grown by the rim margin, about the box's centre
// at that box's aspect, at which every hull vertex has inset ≥ margin. For the
// rect that is s = 1 exactly (the rounded box of corner `margin` is the box's
// own offset by it); the cushion and the tonneau leave their corners empty and
// so need s > 1. Bisection to 1e-9 of s from a bracket found by doubling.
//
// `centre` [x, y] FIXES the shape's centre (the hands' axis: the owner's rule
// since the hands-centred landing — a watch's hands stand in the middle of its
// case, as they do in the round one), and the box it scales is the metal box
// made symmetric about that point: its half-widths are the metal's farther
// reach either side. Without it the shape is centred on the metal's own box,
// the smallest case, which is §308's first rule and stood the hands up to
// 1.39 mm off the case's centre.
// `pins` [[x, y, m]…] (§343 landing 5) are points the shape must ALSO hold, each m inside, fitFittedCaseSteps' word:
// the box grows over them too, and a scale passes only when every pin stands its own m inside.
export function fitCaseShape(kind, hull, metal, { margin = PLATE_RIM_MARGIN, centre = null, pins = [], ...opts } = {}) {
  if (pins.length) {
    const xs = pins.map((q) => q[0]), ys = pins.map((q) => q[1]);
    metal = [Math.min(metal[0], ...xs), Math.max(metal[1], ...xs), Math.min(metal[2], ...ys), Math.max(metal[3], ...ys)];
  }
  const [x0, x1, y0, y1] = metal;
  const cx = centre ? centre[0] : (x0 + x1) / 2, cy = centre ? centre[1] : (y0 + y1) / 2;
  const A = Math.max(cx - x0, x1 - cx) + margin, B = Math.max(cy - y0, y1 - cy) + margin;
  const at = (s) => caseShapeOf(kind, { xMin: cx - s * A, xMax: cx + s * A, yMin: cy - s * B, yMax: cy + s * B }, opts);
  const worst = (sh) => { let w = Infinity; for (const [x, y] of hull) w = Math.min(w, sh.inset(x, y)); return w; };
  const ok = (s) => { const sh = at(s); if (!(worst(sh) >= margin - 1e-9)) return false;
    for (const [x, y, m] of pins) if (sh.inset(x, y) < m - 1e-9) return false; return true; };
  let lo = 0.5, hi = 1;
  while (!ok(hi)) { lo = hi; hi *= 1.25; if (hi > 8) throw new Error(`fitCaseShape: no ${kind} up to 8× the box holds the metal`); }
  while (ok(lo) && lo > 0.1) { hi = lo; lo *= 0.8; }
  while (hi - lo > 1e-9) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
  const shape = at(hi);
  return { s: hi, shape, worst: worst(shape) };
}
// §317 — THE AREA a shape encloses, exact off its primitives: ½∮(x dy − y dx),
// a segment contributing ½(aₓb_y − a_yb_x) and an arc of centre c, radius r
// over a0 → a1 contributing ½[r·cₓ(sin a1 − sin a0) + r·c_y(cos a0 − cos a1)
// + r²(a1 − a0)]. The cushion's polyline is its own segments, so exact for it.
export function shapeArea(shape) {
  let A = 0;
  for (const p of shape.prims) {
    if (p.seg) { A += p.a[0] * p.b[1] - p.a[1] * p.b[0]; continue; }
    const [cx, cy] = p.c, r = p.r;
    A += r * cx * (Math.sin(p.a1) - Math.sin(p.a0)) + r * cy * (Math.cos(p.a0) - Math.cos(p.a1)) + r * r * (p.a1 - p.a0);
  }
  return A / 2;
}
// §317 — THE FITTED TONNEAU'S SOLVE: the case archetype DERIVED FROM A SOLVED
// TONNEAU and then form-fitted to the metal. It starts where §308 stops —
// fitCaseShape('tonneau', …) about the hands, the barrel at TONNEAU_BOW and the
// metal box's aspect, scaled until every hull vertex stands the margin inside —
// and then lets go of what that construction typed: the aspect (the half-width
// a and each end's own bound, y0 below the hands and y1 above), the sides'
// curvature k and their apex height yA. The objective is the AREA the outline
// encloses (shapeArea), which is the case's plan; every candidate is held to
// the same two laws the tonneau was:
//   · every hull vertex stands ≥ margin inside (the rim margin — exact on the
//     hull, every kind being convex);
//   · each straight end runs ≥ flatMin either side of the centreline, so the
//     flat lugs weld to straight metal (the caller passes the lug pair's
//     outboard reach, form-case.js's `need`: a corner round's start inside
//     it would be §308's "lug stands proud" finding, and a taper that narrowed
//     an end past it is refused here rather than warned at the build).
// The x centre stays on the hands (the shape is mirror-symmetric about it —
// the strap's line, and the dial's Y-flip); the ends do not, so the hands may
// stand off the 12–6 middle by what the metal asks (reported as `handOff`).
// The search: for a given (k, yA) the three bounds are TIGHTENED — each, in
// turn, bisected to the least feasible value with the others held, until a
// pass moves them by under 1e-6 in sum (each bound's feasibility is monotone:
// pulling a wall in only removes room; bisection to 1e-7, a thousandth of the
// URL's 0.01 u resolution) — and (k, yA) are walked by a compass search on the
// tightened area, steps halved to 1e-5 of k and 1e-4 u. Deterministic; pure.
export function fitFittedCase(hull, metal, opts) { return drainFit(fitFittedCaseSteps(hull, metal, opts)); }
function drainFit(gen) { for (;;) { const r = gen.next(); if (r.done) return r.value; } }
// §317 — in steps, §266's rule for a single call longer than the boot's
// budget: it yields once per compass evaluation, and main.js resumes it with
// `await breathe()` between them (fitFittedCase drains it for every other caller).
const KSCAN = 13;   // the curvature scan's steps: a factor 4^(1/6) ≈ 1.26 apart, finer than the valley's measured width in k
// `pins` [[x, y, m]…] are points the outline must ALSO hold, each m inside — a gong wire's stations at its own
// need (tools/gong-seats.mjs: a seat grows the cut to hold its wire by re-solving the fitted shape, never by
// scaling a box at fixed shape numbers). The tonneau the solve starts from counts them at the rim margin, a
// conservative start the search then relaxes.
export function* fitFittedCaseSteps(hull, metal, { margin = PLATE_RIM_MARGIN, centre, flatMin = 0, cornerR = PLATE_RIM_MARGIN, pins = [] } = {}) {
  const startHull = pins.length ? [...hull, ...pins.map(([x, y]) => [x, y])] : hull;
  if (pins.length) {
    const xs = startHull.map((q) => q[0]), ys = startHull.map((q) => q[1]);
    metal = [Math.min(metal[0], ...xs), Math.max(metal[1], ...xs), Math.min(metal[2], ...ys), Math.max(metal[3], ...ys)];
  }
  const tonneau = fitCaseShape('tonneau', startHull, metal, { margin, centre, cornerR });
  const t = tonneau.shape, cx = centre ? centre[0] : t.cx, cyH = centre ? centre[1] : t.cy;
  const worst = (sh) => { let w = Infinity; for (const [x, y] of hull) w = Math.min(w, sh.inset(x, y)); return w; };
  const make = (p) => {
    const b = (p.y1 - p.y0) / 2, cy = (p.y0 + p.y1) / 2;
    if (!(p.a > 0) || !(b > 0) || !(p.k > 0)) return null;
    const R = p.a / p.k;
    // the corners must be constructible before the shape is asked anything
    for (const yc of [p.y1 - cornerR, p.y0 + cornerR]) if (!(Math.pow(R - cornerR, 2) > Math.pow(yc - p.yA, 2))) return null;
    return caseShapeOf('fitted', { xMin: cx - p.a, xMax: cx + p.a, yMin: p.y0, yMax: p.y1 }, { cornerR, fitted: { k: p.k, tau: (p.yA - cy) / b } });
  };
  const quiet = (fn) => { const w = console.warn; console.warn = () => {}; try { return fn(); } finally { console.warn = w; } };
  // feasibility asks the vertex that refused last time first: a bisection's
  // refusals are almost all the same vertex, so most refusals cost one inset
  let last = 0;
  const holds = (sh) => {
    if (sh.inset(...hull[last]) < margin - 1e-9) return false;
    for (let i = 0; i < hull.length; i++) if (sh.inset(...hull[i]) < margin - 1e-9) { last = i; return false; }
    for (const [x, y, m] of pins) if (sh.inset(x, y) < m - 1e-9) return false;
    return true;
  };
  const ok = (p) => quiet(() => { const sh = make(p); return !!sh && sh.flatTop >= flatMin - 1e-9 && sh.flatBot >= flatMin - 1e-9 && holds(sh); });
  // one bound to its least feasible value, the others held; `dir` +1 grows it
  const tightenOne = (p, key, dir) => {
    let hi = p[key], step = 0.05;
    if (!ok(p)) { let n = 0; while (!ok({ ...p, [key]: hi }) && n++ < 60) hi += dir * step, step *= 2; if (!ok({ ...p, [key]: hi })) return null; }
    let lo = hi - dir * step;
    let n = 0;
    while (ok({ ...p, [key]: lo }) && n++ < 60) { hi = lo; step *= 2; lo -= dir * step; }
    while (Math.abs(hi - lo) > 1e-7) { const m = (lo + hi) / 2; if (ok({ ...p, [key]: m })) hi = m; else lo = m; }
    return { ...p, [key]: hi };
  };
  const tighten = (p0) => {
    let p = p0;
    for (let pass = 0; pass < 200; pass++) {
      const before = p;
      for (const [key, dir] of [['a', 1], ['y1', 1], ['y0', -1]]) { p = tightenOne(p, key, dir); if (!p) return null; }
      if (Math.abs(p.a - before.a) + Math.abs(p.y1 - before.y1) + Math.abs(p.y0 - before.y0) < 1e-6) break;
    }
    return p;
  };
  const areaOf = (p) => (p ? quiet(() => shapeArea(make(p))) : Infinity);
  const tb = t.bounds, b0 = (tb.yMax - tb.yMin) / 2, a0 = (tb.xMax - tb.xMin) / 2;
  const start = { a: a0, y0: tb.yMin, y1: tb.yMax, k: 2 * TONNEAU_BOW / (Math.pow(TONNEAU_BOW, 2) + Math.pow(b0 / a0, 2)), yA: (tb.yMin + tb.yMax) / 2 };
  // THE LANDSCAPE IS A V-SHAPED VALLEY, measured (the record's grid): the tightened
  // area over (k, yA) runs down a DIAGONAL floor — a larger k wants a lower apex —
  // and across it is a V, two hull vertices trading the binding. A compass search
  // on the axes stalls on that floor (it did: 1074.2 mm² where the floor reaches
  // 1063.6). Each row is unimodal in yA, so the search is NESTED: for a given k,
  // a golden-section search over the apex height (within the tonneau's own ends,
  // to 1e-3 u); over k, a scan of KSCAN geometric steps from a quarter of the
  // tonneau's curvature to four times it, then a golden-section refinement in the
  // bracket round the best scanned step (to 1e-5 of the tonneau's k). Every
  // candidate is tightened from the best so far, so the bounds start warm.
  let evals = 0, best = tighten(start), bestA = areaOf(best);
  const G = (Math.sqrt(5) - 1) / 2;
  const golden = function* (lo, hi, tol, f) {   // least f on [lo, hi]; yields per evaluation
    let c = hi - G * (hi - lo), d = lo + G * (hi - lo), fc = yield* f(c), fd = yield* f(d);
    while (hi - lo > tol) {
      if (fc.A <= fd.A) { hi = d; d = c; fd = fc; c = hi - G * (hi - lo); fc = yield* f(c); }
      else { lo = c; c = d; fc = fd; d = lo + G * (hi - lo); fd = yield* f(d); }
    }
    return fc.A <= fd.A ? fc : fd;
  };
  const at = function* (k, yA) {   // the tightened candidate at (k, yA), and its area
    const p = tighten({ ...best, k, yA });
    evals++;
    yield evals;
    const A = areaOf(p);
    if (A < bestA) { best = p; bestA = A; }
    return { p, A };
  };
  const rowMin = function* (k) { return yield* golden(tb.yMin, tb.yMax, 1e-3, (yA) => at(k, yA)); };
  const ks = Array.from({ length: KSCAN }, (_, i) => start.k * Math.pow(4, 2 * i / (KSCAN - 1) - 1));
  let iBest = 0, rBest = Infinity;
  for (let i = 0; i < ks.length; i++) { const r = yield* rowMin(ks[i]); if (r.A < rBest) { rBest = r.A; iBest = i; } }
  yield* golden(ks[Math.max(0, iBest - 1)], ks[Math.min(ks.length - 1, iBest + 1)], 1e-5 * start.k, rowMin);
  const shape = make(best);
  return { shape, params: best, area: bestA, tonneau: t, tonneauArea: shapeArea(t), worst: worst(shape),
    handOff: cyH - (best.y0 + best.y1) / 2, evals,
    spec: [shape.xMin, shape.xMax, shape.yMin, shape.yMax, shape.fitted.k, shape.fitted.tau] };
}
// The convex hull of a point cloud (Andrew's monotone chain), CCW, after an
// Akl–Toussaint cull of every point strictly inside the octagon of the eight
// extreme points — which is what keeps a few million vertices cheap.
export function convexHull2(xs, ys, n) {
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const ext = dirs.map(() => -1), best = dirs.map(() => -Infinity);
  for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) { const v = dirs[k][0] * xs[i] + dirs[k][1] * ys[i]; if (v > best[k]) { best[k] = v; ext[k] = i; } }
  const oct = ext.map((i) => [xs[i], ys[i]]);
  const inside = (x, y) => {
    for (let k = 0; k < 8; k++) {
      const [ax, ay] = oct[k], [bx, by] = oct[(k + 1) % 8];
      if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) <= 1e-9) return false;
    }
    return true;
  };
  const pts = [];
  for (let i = 0; i < n; i++) if (!inside(xs[i], ys[i])) pts.push([xs[i], ys[i]]);
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const p of pts) { while (lower.length >= 2 && cr(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cr(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// §325 — THE FREE OUTLINE: a form case with no construction at all — no
// mirror, no barrel, no box — fitted to the movement's metal and allowed to
// follow it inward. Every other kind is a few numbers (a box, a curvature, an
// apex) that the metal is fitted INSIDE; this one is the metal's own plan,
// grown, closed and given its lug ends. The construction, on the counted metal
// X (the convex hull of each counted mesh, unioned), in this order:
//
//   1. the lug ENDS: on each end a flat of the strap's need either side of the
//      strap axis x = c, on the line through the metal's topmost (bottommost)
//      reach, as a block down to the metal (a case's flat lugs weld to a straight
//      end — §317's law, FITTED_FLAT_MIN, kept);
//   2. GROWN by the rim margin M (every vertex of the metal stands ≥ M inside,
//      the rule every kind keeps, now read on the metal's edges as well as its
//      vertices, because a concave outline can come closer between them);
//   3. CLOSED by a disk of radius rc — the dilation by rc, then the erosion by
//      rc — which fills every inlet narrower than 2·rc and rounds every
//      re-entrant turn no tighter than rc. rc is the caller's (main.js derives it:
//      the band's outer wall is this outline grown G, and a re-entrant turn of
//      radius rc becomes rc − G there, so rc ≥ G keeps the band's outside a
//      true offset with no cusp).
//
// It is computed on a FIELD: the sets are rasterised at FREE_H a cell, their
// distance transforms are exact on the cell centres (Felzenszwalb's lower
// envelope, squared, O(cells)), and each step's set is a level of one; the
// outline is the final level set, contoured by marching squares between cell
// centres and simplified to FREE_SIMPLIFY. Raster error is taken on the SAFE
// side at each step (the margin read FREE_H larger, the contour a cell plus the
// simplification outward), and the outline that comes out is then held to the
// metal EXACTLY — every metal edge against every outline edge — so the raster is
// a way of finding the outline, never the evidence that it holds.
//
// A free shape is a closed CCW polyline; its inset, foot and exit are exact on
// that polyline (shapeFrom over its segments). Its OFFSETS (`grown`) are the
// same field machinery on the polyline itself: an exact signed distance to the
// polyline in a band about the level, contoured — so an offset of an offset is
// a fresh offset of the drawn curve, within `accuracy`.
export const FREE_H = 0.1;             // the field's cell, u (0.038 mm)
export const FREE_SIMPLIFY = 0.004;    // the contour's simplification tolerance, u — taken outward
const FREE_INF = 1e20;
function edt1(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -FREE_INF; z[1] = FREE_INF;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = FREE_INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const dq = q - v[k]; d[q] = dq * dq + f[v[k]]; }
}
// The Euclidean distance, in u, from every cell centre to the nearest cell
// centre where mask is `on` (1 by default): rows then columns of the squared
// 1-D transform. A grid with no such cell reads FREE_INF everywhere.
export function fieldEdt(mask, W, H, h, on = 1) {
  const N = Math.max(W, H), f = new Float64Array(N), d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  const g = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) g[i] = mask[i] === on ? 0 : FREE_INF;
  for (let y = 0; y < H; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) f[x] = g[o + x];
    edt1(f, W, d, v, z);
    for (let x = 0; x < W; x++) g[o + x] = d[x];
  }
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) f[y] = g[y * W + x];
    edt1(f, H, d, v, z);
    for (let y = 0; y < H; y++) g[y * W + x] = d[y];
  }
  for (let i = 0; i < W * H; i++) g[i] = g[i] >= FREE_INF / 2 ? Infinity : Math.sqrt(g[i]) * h;
  return g;
}
// A grid over a box, `pad` u wider every way: cell (i, j)'s centre is
// (x0 + (i + ½)h, y0 + (j + ½)h).
export function fieldGrid(xMin, xMax, yMin, yMax, pad, h = FREE_H) {
  const x0 = xMin - pad, y0 = yMin - pad;
  const W = Math.ceil((xMax - xMin + 2 * pad) / h), H = Math.ceil((yMax - yMin + 2 * pad) / h);
  return { x0, y0, h, W, H, cx: (i) => x0 + (i + 0.5) * h, cy: (j) => y0 + (j + 0.5) * h };
}
// Fill a closed polygon into mask (even–odd at the cell centres, OR'd in).
export function fieldFill(mask, grid, pts, val = 1) {
  const { x0, y0, h, W, H } = grid, n = pts.length, xs = [];
  let ya = Infinity, yb = -Infinity;
  for (const [, y] of pts) { ya = Math.min(ya, y); yb = Math.max(yb, y); }
  const j0 = Math.max(0, Math.floor((ya - y0) / h - 0.5)), j1 = Math.min(H - 1, Math.ceil((yb - y0) / h - 0.5));
  for (let j = j0; j <= j1; j++) {
    const y = y0 + (j + 0.5) * h;
    xs.length = 0;
    for (let i = 0, k = n - 1; i < n; k = i++) {
      const [ax, ay] = pts[k], [bx, by] = pts[i];
      if ((ay > y) !== (by > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
    }
    xs.sort((p, q) => p - q);
    for (let t = 0; t + 1 < xs.length; t += 2) {
      const i0 = Math.max(0, Math.ceil((xs[t] - x0) / h - 0.5)), i1 = Math.min(W - 1, Math.floor((xs[t + 1] - x0) / h - 0.5));
      for (let i = i0; i <= i1; i++) mask[j * W + i] = val;
    }
  }
}
// MARCHING SQUARES: the boundary of {f ≤ level} through the cell centres, the
// crossing on each edge linearly interpolated; a saddle is split by the mean of
// its four corners. Returns closed loops, CCW (the region on the left).
export function fieldContour(f, grid, level) {
  const { W, H } = grid, X = grid.cx, Y = grid.cy;
  const inn = (i, j) => f[j * W + i] <= level;
  const lerp = (a, b) => { const fa = a - level, fb = b - level; return fa === fb ? 0.5 : fa / (fa - fb); };
  // an edge id: horizontal edge (i, j)→(i+1, j) is 2·(j·W + i), vertical (i, j)→(i, j+1) is 2·(j·W + i) + 1
  const pt = new Map(), next = new Map();
  const P = (e) => {
    if (!pt.has(e)) {
      const c = e >> 1, i = c % W, j = (c - i) / W;
      if (e & 1) { const t = lerp(f[j * W + i], f[(j + 1) * W + i]); pt.set(e, [X(i), Y(j) + t * grid.h]); }
      else { const t = lerp(f[j * W + i], f[j * W + i + 1]); pt.set(e, [X(i) + t * grid.h, Y(j)]); }
    }
    return e;
  };
  for (let j = 0; j + 1 < H; j++) for (let i = 0; i + 1 < W; i++) {
    const a = inn(i, j), b = inn(i + 1, j), c = inn(i + 1, j + 1), d = inn(i, j + 1);
    const code = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
    if (code === 0 || code === 15) continue;
    const eB = 2 * (j * W + i), eR = 2 * (j * W + i + 1) + 1, eT = 2 * ((j + 1) * W + i), eL = 2 * (j * W + i) + 1;
    // the table lists each segment with the inside on its right; it is stored reversed, so a loop runs CCW
    const seg = (p, q) => next.set(P(q), P(p));
    switch (code) {
      case 1: seg(eL, eB); break;          case 2: seg(eB, eR); break;
      case 3: seg(eL, eR); break;          case 4: seg(eR, eT); break;
      case 6: seg(eB, eT); break;          case 7: seg(eL, eT); break;
      case 8: seg(eT, eL); break;          case 9: seg(eT, eB); break;
      case 11: seg(eT, eR); break;         case 12: seg(eR, eL); break;
      case 13: seg(eR, eB); break;         case 14: seg(eB, eL); break;
      case 5: case 10: {
        const m = (f[j * W + i] + f[j * W + i + 1] + f[(j + 1) * W + i + 1] + f[(j + 1) * W + i]) / 4 <= level;
        if (code === 5) { if (m) { seg(eL, eT); seg(eR, eB); } else { seg(eL, eB); seg(eR, eT); } }
        else { if (m) { seg(eB, eL); seg(eT, eR); } else { seg(eB, eR); seg(eT, eL); } }
        break;
      }
    }
  }
  const loops = [], seen = new Set();
  for (const s of next.keys()) {
    if (seen.has(s)) continue;
    const loop = [];
    for (let e = s; e !== undefined && !seen.has(e); e = next.get(e)) { seen.add(e); loop.push(pt.get(e)); }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}
export function polyArea(pts) {
  let A = 0;
  for (let i = 0, k = pts.length - 1; i < pts.length; k = i++) A += pts[k][0] * pts[i][1] - pts[i][0] * pts[k][1];
  return A / 2;
}
// Douglas–Peucker on a closed loop, every dropped vertex within tol of its chord.
// THE UNION OF CLOSED POLYGONS, as one outer loop, EXACT (§336 landing 2: an opening merged from several). Every edge of every
// polygon is split where it crosses another's, each piece is kept when its midpoint stands outside every other polygon, and the
// kept pieces (each polygon walked CCW, so the union's boundary runs CCW too) are stitched end to start into loops. The inputs'
// own vertices survive untouched, so an edge that held a land before the merge holds the same land after it; only the
// crossings are new points. (A first cut traced the union on a field, and its half-cell offset ate 0.034 of lands that stood
// exactly at TQ_LAND_MIN.) The largest loop by area is returned; a union that would leave a hole returns its outer loop, which
// is what an opening's outline is. Edges that overlap collinearly are not handled; openings meeting at a crossing are.
// §325 landing 16 — A DISC LESS ONE CONVEX OPENING ACROSS ITS RIM: the round three-quarter plate notched round the strike
// group. Its boundary is the circle's arc outside the opening, run counter-clockwise from where the circle leaves the opening (X)
// to where it enters it (Y), then the opening's own boundary inside the disc, run back from Y to X against the opening's
// counter-clockwise order. That keeps the loop counter-clockwise with the notch cut inward. The crossings are exact
// (circle ∩ edge), the opening's vertices survive untouched, and the arc is sampled at `segs` per turn. Returns null
// when the opening does not cross the rim exactly twice (wholly inside it is a hole, not a notch).
export function discLessConvex(R, hull, segs = 720, round = 0) {
  const H = polyArea(hull) < 0 ? hull.slice().reverse() : hull, n = H.length;
  const insideH = (x, y) => { for (let i = 0; i < n; i++) { const [ax, ay] = H[i], [bx, by] = H[(i + 1) % n]; if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) < 0) return false; } return true; };
  const hits = [];
  for (let i = 0; i < n; i++) {
    const [ax, ay] = H[i], [bx, by] = H[(i + 1) % n], dx = bx - ax, dy = by - ay;
    const A = dx * dx + dy * dy, B = 2 * (ax * dx + ay * dy), C = ax * ax + ay * ay - R * R, D = B * B - 4 * A * C;
    if (D <= 0 || A === 0) continue;
    for (const t of [(-B - Math.sqrt(D)) / (2 * A), (-B + Math.sqrt(D)) / (2 * A)])
      if (t >= 0 && t < 1) { const x = ax + t * dx, y = ay + t * dy; hits.push({ i, t, x, y, phi: Math.atan2(y, x) }); }
  }
  if (hits.length !== 2) return null;
  const d = 1e-6;
  const cls = hits.map((h) => ({ ...h, enters: insideH(R * Math.cos(h.phi + d), R * Math.sin(h.phi + d)) }));
  const Y = cls.find((h) => h.enters), X = cls.find((h) => !h.enters);
  if (!X || !Y) return null;
  // `round` > 0 rounds the two junctions, which are sharp convex corners of the PLATE (the opening's edge meeting the rim),
  // by an arc of that radius tangent to the rim and to the opening, cut into the plate. Its centre stands on the circle of
  // radius R − round, at the bearing where its distance to the OPENING (the whole hull, not one edge: a hull of many short
  // edges has its tangent point several edges along) is exactly round. A plate's extrude bevel otherwise pushes a sharp corner
  // out along its bisector by bevel/sin(β/2) and folds the offset outline over itself (§336 landing 2's finding at the cock's
  // opening).
  const closest = (x, y) => {   // the hull boundary's nearest point to (x, y): its edge, param and distance
    let best = { d: Infinity };
    for (let i = 0; i < n; i++) {
      const [ax, ay] = H[i], [bx, by] = H[(i + 1) % n], vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy || 1e-18;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2)), px = ax + t * vx, py = ay + t * vy, d = Math.hypot(x - px, y - py);
      if (d < best.d) best = { d, i, t, p: [px, py] };
    }
    return best;
  };
  const fillet = (h, dir) => {   // dir +1: the plate lies CCW of the junction (X); −1: CW of it (Y)
    const rr = R - round, f = (ph) => { const x = rr * Math.cos(ph), y = rr * Math.sin(ph); return (insideH(x, y) ? -1 : 1) * closest(x, y).d - round; };
    let lo = h.phi, hi = h.phi; for (let k = 0; k < 200 && f(hi) < 0; k++) hi += dir * 0.005;
    if (f(hi) < 0) return null;
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; }
    const c = { x: rr * Math.cos(hi), y: rr * Math.sin(hi) }, q = closest(c.x, c.y);
    return { c, onCircle: [R * Math.cos(hi), R * Math.sin(hi)], phi: hi, q };
  };
  const arc = (c, p0, p1, m = 8) => {
    const a0 = Math.atan2(p0[1] - c.y, p0[0] - c.x); let d = Math.atan2(p1[1] - c.y, p1[0] - c.x) - a0;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const o = []; for (let k = 0; k <= m; k++) o.push([c.x + round * Math.cos(a0 + (d * k) / m), c.y + round * Math.sin(a0 + (d * k) / m)]); return o;
  };
  const fX = round > 0 ? fillet(X, +1) : null, fY = round > 0 ? fillet(Y, -1) : null;
  if (round > 0 && (!fX || !fY)) return null;
  const phi0 = fX ? fX.phi : X.phi, phi1 = fY ? fY.phi : Y.phi;
  const out = fX ? arc(fX.c, fX.q.p, fX.onCircle) : [[X.x, X.y]];
  let span = phi1 - phi0; while (span <= 0) span += 2 * Math.PI;
  const k0 = Math.ceil((phi0 * segs) / (2 * Math.PI) + 1e-9);
  for (let k = k0; ; k++) { const ang = (2 * Math.PI * k) / segs; let off = ang - phi0; while (off < 0) off += 2 * Math.PI; if (off >= span - 1e-9) break; if (off > 1e-9) out.push([R * Math.cos(ang), R * Math.sin(ang)]); }
  if (fY) out.push(...arc(fY.c, fY.onCircle, fY.q.p)); else out.push([Y.x, Y.y]);
  // back along the opening, inside the disc, from just past Y's tangent point to just before X's
  const iY = fY ? fY.q.i : Y.i, iX = fX ? fX.q.i : X.i;
  for (let i = iY; i !== iX; i = (i - 1 + n) % n) out.push([H[i][0], H[i][1]]);
  return out;
}
export function unionLoops(polys) {
  const ccw = polys.map((P) => (polyArea(P) < 0 ? P.slice().reverse() : P));
  const inside = (P, x, y) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) k = !k; } return k; };
  const boxes = ccw.map((P) => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const [x, y] of P) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return [a, b, c, d]; });
  const pieces = [];
  for (let p = 0; p < ccw.length; p++) {
    const P = ccw[p];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], ts = [0, 1];
      const ex0 = Math.min(a[0], b[0]), ex1 = Math.max(a[0], b[0]), ey0 = Math.min(a[1], b[1]), ey1 = Math.max(a[1], b[1]);
      for (let q = 0; q < ccw.length; q++) {
        if (q === p) continue;
        const [bx0, bx1, by0, by1] = boxes[q];
        if (ex1 < bx0 || ex0 > bx1 || ey1 < by0 || ey0 > by1) continue;
        const Q = ccw[q];
        for (let k = 0; k < Q.length; k++) {
          const c = Q[k], d = Q[(k + 1) % Q.length];
          if (Math.max(c[0], d[0]) < ex0 || Math.min(c[0], d[0]) > ex1 || Math.max(c[1], d[1]) < ey0 || Math.min(c[1], d[1]) > ey1) continue;
          const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
          if (Math.abs(den) < 1e-15) continue;
          const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
          if (t > 1e-12 && t < 1 - 1e-12 && u >= 0 && u <= 1) ts.push(t);
        }
      }
      ts.sort((x, y) => x - y);
      for (let k = 0; k + 1 < ts.length; k++) {
        const t0 = ts[k], t1 = ts[k + 1];
        if (t1 - t0 < 1e-12) continue;
        const m = (t0 + t1) / 2, mx = a[0] + (b[0] - a[0]) * m, my = a[1] + (b[1] - a[1]) * m;
        if (ccw.some((Q, q) => q !== p && inside(Q, mx, my))) continue;
        pieces.push([[a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]]);
      }
    }
  }
  const key = ([x, y]) => `${Math.round(x * 1e7)},${Math.round(y * 1e7)}`;
  const byStart = new Map();
  for (const pc of pieces) { const k = key(pc[0]); if (!byStart.has(k)) byStart.set(k, []); byStart.get(k).push(pc); }
  const used = new Set(), loops = [];
  for (const pc of pieces) {
    if (used.has(pc)) continue;
    const loop = [];
    for (let cur = pc; cur && !used.has(cur);) {
      used.add(cur); loop.push(cur[0]);
      const nxt = (byStart.get(key(cur[1])) || []).find((q) => !used.has(q));
      cur = nxt;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  loops.sort((x, y) => Math.abs(polyArea(y)) - Math.abs(polyArea(x)));
  return loops[0] ?? [];
}
// ROUND AN OPENING'S SHARP REFLEX CORNERS (§336 landing 2): where an opening's outline turns by more than `minTurn` the wrong
// way (its interior angle over 180°, a CONVEX corner of the plate round it), replace the corner by an arc of radius r tangent to
// both runs, the arc cut into the plate, so the opening grows there. Why: the plate's extrude bevel moves a straight edge by
// PLATE_BEVEL but a sharp convex corner of metal along its bisector by PLATE_BEVEL/sin(β/2), so a corner a merge creates
// stands proud of the edge the clearances were solved to (measured: 0.103 against 0.15 at the cock's slot meeting the cone
// window). A corner rounded at r ≥ PLATE_BEVEL offsets as its edges do. The tangent points are found by arc length along the
// outline, so a corner between curved runs (a polygonised circle) is rounded the same way.
export function filletReflexCorners(pts, r, minTurn = (20 * Math.PI) / 180) {
  const n = pts.length; if (n < 4) return pts.slice();
  const ccw = polyArea(pts) > 0, sgn = ccw ? 1 : -1;
  const turn = (i) => {
    const a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n];
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
    return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * sgn;   // + left (convex for a CCW opening), − right (reflex)
  };
  const walk = (i, dist, dir) => {   // the point `dist` along the outline from vertex i, going dir (+1 forward, −1 back)
    let j = i, left = dist;
    for (let k = 0; k < n; k++) {
      const a = pts[j], b = pts[(j + dir + n) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L >= left) return { pt: [a[0] + ((b[0] - a[0]) * left) / L, a[1] + ((b[1] - a[1]) * left) / L], idx: j, dir };
      left -= L; j = (j + dir + n) % n;
    }
    return null;
  };
  const corners = [];
  for (let i = 0; i < n; i++) { const t = turn(i); if (t < -minTurn) corners.push({ i, t: -t }); }
  if (!corners.length) return pts.slice();
  const drop = new Set(), insert = new Map();
  for (const { i, t } of corners) {
    const beta = Math.PI - t;                              // the plate's corner angle
    const tan = r / Math.tan(beta / 2);
    const p1 = walk(i, tan, -1), p2 = walk(i, tan, +1);
    if (!p1 || !p2) continue;
    // drop every vertex strictly between the two tangent points, and put the arc in their place
    // the tangent points lie on the segments that START at p1.idx (going back) and p2.idx (going forward), so every vertex from
    // p1.idx to p2.idx lies between them and is replaced by the arc (the corner itself, i, by the arc's insertion)
    // the centre is where the normals at the two tangent points cross (on the plate's side, the right of the outline's travel
    // for a CCW opening), and the arc runs from p1 to p2 EXACTLY, its radius eased from one normal's length to the other's.
    // A centre set off the corner's bisector at r/sin(β/2) holds only where both runs are straight to the corner; where one
    // is a polygonised curve the arc's end missed its tangent point (measured 0.0003 into the cock's slot)
    const seg1a = pts[(p1.idx - 1 + n) % n], seg1b = pts[p1.idx], seg2a = pts[p2.idx], seg2b = pts[(p2.idx + 1) % n];
    const nrm = (a, c) => { const fx = c[0] - a[0], fy = c[1] - a[1], L = Math.hypot(fx, fy) || 1e-12; return [(sgn * fy) / L, (-sgn * fx) / L]; };
    const n1 = nrm(seg1a, seg1b), n2 = nrm(seg2a, seg2b), den = n1[0] * -n2[1] - n1[1] * -n2[0];
    if (Math.abs(den) < 1e-9) continue;
    const ex = p2.pt[0] - p1.pt[0], ey = p2.pt[1] - p1.pt[1];
    const r1 = (ex * -n2[1] - ey * -n2[0]) / den, r2 = (n1[0] * ey - n1[1] * ex) / den;
    if (!(r1 > 0 && r2 > 0)) continue;
    const cx = p1.pt[0] + r1 * n1[0], cy = p1.pt[1] + r1 * n1[1];
    const a1 = Math.atan2(p1.pt[1] - cy, p1.pt[0] - cx);
    let da = Math.atan2(p2.pt[1] - cy, p2.pt[0] - cx) - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const steps = Math.max(2, Math.ceil(Math.abs(da) / ((10 * Math.PI) / 180))), arc = [p1.pt];
    for (let k = 1; k < steps; k++) { const a = a1 + (da * k) / steps, rk = r1 + ((r2 - r1) * k) / steps; arc.push([cx + rk * Math.cos(a), cy + rk * Math.sin(a)]); }
    arc.push(p2.pt);
    for (let j = (p1.idx + n) % n; j !== (p2.idx + 1) % n; j = (j + 1) % n) drop.add(j);
    insert.set(i, arc);
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    if (insert.has(i)) { out.push(...insert.get(i)); continue; }
    if (!drop.has(i)) out.push(pts[i]);
  }
  return out;
}
export function simplifyLoop(pts, tol) {
  const n = pts.length;
  if (n < 8) return pts.slice();
  // anchor at the vertex farthest from vertex 0, so the closed loop splits in two open runs
  let far = 0, fd = -1;
  for (let i = 1; i < n; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; far = i; } }
  const keep = new Uint8Array(n);
  keep[0] = keep[far] = 1;
  const run = (a, b) => {   // indices along the loop from a to b (b may wrap)
    const stack = [[a, b]];
    while (stack.length) {
      const [s, e] = stack.pop();
      const len = (e - s + n) % n;
      if (len < 2) continue;
      const [ax, ay] = pts[s], [bx, by] = pts[e % n], ex = bx - ax, ey = by - ay, L = Math.hypot(ex, ey) || 1e-12;
      let dm = -1, im = -1;
      for (let k = 1; k < len; k++) {
        const i = (s + k) % n, [px, py] = pts[i];
        const t = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / (L * L)));
        const d = Math.hypot(px - ax - t * ex, py - ay - t * ey);
        if (d > dm) { dm = d; im = i; }
      }
      if (dm > tol) { keep[im] = 1; stack.push([s, im], [im, e]); }
    }
  };
  run(0, far); run(far, n);
  return pts.filter((_, i) => keep[i]);
}
// SEGMENT INDEX: a polyline's edges bucketed on a grid of `cell` u, for the
// exact distance from a point (or a segment) to the nearest edge.
function segDist(px, py, ax, ay, bx, by) {
  const ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / L2)) : 0;
  return Math.hypot(px - ax - t * ex, py - ay - t * ey);
}
function segSegDist(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(a, b, c), d2 = o(a, b, d), d3 = o(c, d, a), d4 = o(c, d, b);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
  return Math.min(segDist(a[0], a[1], c[0], c[1], d[0], d[1]), segDist(b[0], b[1], c[0], c[1], d[0], d[1]),
    segDist(c[0], c[1], a[0], a[1], b[0], b[1]), segDist(d[0], d[1], a[0], a[1], b[0], b[1]));
}
function segIndex(pts, cell) {
  const n = pts.length, buckets = new Map();
  const key = (i, j) => i * 100003 + j;
  for (let s = 0; s < n; s++) {
    const [ax, ay] = pts[s], [bx, by] = pts[(s + 1) % n];
    const i0 = Math.floor(Math.min(ax, bx) / cell), i1 = Math.floor(Math.max(ax, bx) / cell);
    const j0 = Math.floor(Math.min(ay, by) / cell), j1 = Math.floor(Math.max(ay, by) / cell);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = key(i, j); let b = buckets.get(k); if (!b) buckets.set(k, b = []); b.push(s);
    }
  }
  // the nearest edge to (x, y) within rMax (Infinity past it): rings of buckets until the ring is farther than the best
  const near = (x, y, rMax = Infinity) => {
    const i = Math.floor(x / cell), j = Math.floor(y / cell);
    let best = Infinity;
    const R = Number.isFinite(rMax) ? Math.ceil(rMax / cell) + 1 : 1e6;
    for (let r = 0; r <= R; r++) {
      if ((r - 1) * cell > best) break;
      for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const b = buckets.get(key(i + di, j + dj));
        if (!b) continue;
        for (const s of b) { const [ax, ay] = pts[s], [bx, by] = pts[(s + 1) % n]; best = Math.min(best, segDist(x, y, ax, ay, bx, by)); }
      }
      if (r > 4 && buckets.size && best === Infinity && r * cell > 1e4) break;
    }
    return best;
  };
  // the edges whose buckets a box touches
  const inBox = (x0, y0, x1, y1) => {
    const out = new Set();
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(y0 / cell); j <= Math.floor(y1 / cell); j++) {
      const b = buckets.get(key(i, j)); if (b) for (const s of b) out.add(s);
    }
    return out;
  };
  return { near, inBox };
}
// Each point of `src` carried to its nearest point on the closed polyline `dst` (exact, bucketed): how a ring the
// sweep needs at another depth keeps the outer loop's vertex count and order. Between two exact offsets of one curve
// the nearest point never runs backwards along the curve; at a corner of the deeper one several land on the corner.
export function projectLoop(src, dst) {
  const n = dst.length, cell = 2, buckets = new Map(), key = (i, j) => i * 100003 + j;
  for (let s = 0; s < n; s++) {
    const [ax, ay] = dst[s], [bx, by] = dst[(s + 1) % n];
    for (let i = Math.floor(Math.min(ax, bx) / cell); i <= Math.floor(Math.max(ax, bx) / cell); i++)
      for (let j = Math.floor(Math.min(ay, by) / cell); j <= Math.floor(Math.max(ay, by) / cell); j++) {
        const k = key(i, j); let b = buckets.get(k); if (!b) buckets.set(k, b = []); b.push(s);
      }
  }
  return src.map(([x, y]) => {
    const i0 = Math.floor(x / cell), j0 = Math.floor(y / cell);
    let best = Infinity, fx = x, fy = y;
    for (let r = 0; r < 1e4; r++) {
      if ((r - 1) * cell > best) break;
      for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const b = buckets.get(key(i0 + di, j0 + dj)); if (!b) continue;
        for (const s of b) {
          const [ax, ay] = dst[s], [bx, by] = dst[(s + 1) % n], ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey;
          const t = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / L2)) : 0;
          const qx = ax + t * ex, qy = ay + t * ey, d = Math.hypot(x - qx, y - qy);
          if (d < best) { best = d; fx = qx; fy = qy; }
        }
      }
    }
    return [fx, fy];
  });
}
function pointInPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, k = pts.length - 1; i < pts.length; k = i++) {
    const [ax, ay] = pts[k], [bx, by] = pts[i];
    if ((ay > y) !== (by > y) && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
  }
  return inside;
}
// The SIGNED distance field of a closed polygon (negative inside) on a grid:
// the transform of its rasterised inside and outside everywhere, and EXACT —
// the distance to the polyline itself — on every cell within `band` of `level`,
// which is where the level's contour is drawn from.
function polyField(pts, grid, level, band) {
  const { W, H } = grid, mask = new Uint8Array(W * H);
  fieldFill(mask, grid, pts);
  const dOut = fieldEdt(mask, W, H, grid.h, 1), dIn = fieldEdt(mask, W, H, grid.h, 0);
  const f = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) f[i] = mask[i] ? -dIn[i] : dOut[i];
  const idx = segIndex(pts, 2);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    if (Math.abs(f[k] - level) > band) continue;
    const d = idx.near(grid.cx(i), grid.cy(j), Math.abs(level) + band + 2 * grid.h);
    f[k] = mask[k] ? -d : d;
  }
  return f;
}
// THE OFFSET of a closed CCW polygon by g (outward > 0): the level g of its
// signed field, the largest loop, simplified. An inward offset that splits the
// polygon keeps its largest piece and says so (`pieces`).
export function freeOffset(pts, g, h = FREE_H, tol = FREE_SIMPLIFY) {
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (const [x, y] of pts) { xMin = Math.min(xMin, x); xMax = Math.max(xMax, x); yMin = Math.min(yMin, y); yMax = Math.max(yMax, y); }
  const grid = fieldGrid(xMin, xMax, yMin, yMax, Math.max(0, g) + 4 * h, h);
  const f = polyField(pts, grid, g, 6 * h);
  const loops = fieldContour(f, grid, g).map((l) => ({ l, A: polyArea(l) })).filter((o) => o.A > 0).sort((a, b) => b.A - a.A);
  if (!loops.length) return { pts: null, pieces: 0 };
  return { pts: simplifyLoop(loops[0].l, tol), pieces: loops.length };
}
// A closed loop is SIMPLE when no two non-adjacent edges meet.
export function loopSimple(pts) {
  const n = pts.length, idx = segIndex(pts, 1);
  for (let s = 0; s < n; s++) {
    const a = pts[s], b = pts[(s + 1) % n];
    for (const t of idx.inBox(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]))) {
      if (t === s || t === (s + 1) % n || (t + 1) % n === s) continue;
      if (segSegDist(a, b, pts[t], pts[(t + 1) % n]) === 0) return false;
    }
  }
  return true;
}
// THE SHAPE: a closed CCW polyline as a caseShapeOf shape. `free` carries what
// built it ({ c, rc, … }); `cx` is the STRAP AXIS (the lugs read it — §317's
// form.cx, which on every symmetric kind is the box's centre).
export function freeShapeOf(pts, free = {}) {
  const loopPts = polyArea(pts) < 0 ? pts.slice().reverse() : pts.slice();
  const cache = new Map();
  const grown = (g, { cornerR: hold } = {}) => {
    if (g === 0) return shape;
    const key = `${g}|${hold ?? ''}`;
    if (!cache.has(key)) {
      // an inward offset with its corner HELD at r (dialTrack's rail, §311): eroded r further, then grown back r —
      // the opening, which is what holding a corner round means on a curve with no corner primitive
      let o;
      if (g < 0 && hold > 0) { const e = freeOffset(loopPts, g - hold); o = e.pts ? freeOffset(e.pts, hold) : e; }
      else o = freeOffset(loopPts, g);
      if (!o.pts) throw new Error(`§325: the free outline offset by ${g} has no area left`);
      if (o.pieces > 1) console.warn(`§325: the free outline offset by ${g.toFixed(3)} u splits into ${o.pieces} pieces — the largest is kept`);
      cache.set(key, freeShapeOf(o.pts, { ...free, grownBy: (free.grownBy ?? 0) + g }));
    }
    return cache.get(key);
  };
  // its convex turns are the rim margin's round (the metal grown by M), so that is the corner a rail offset holds (§311)
  const s = shapeFrom('free', polyPrims(loopPts), { segs: 48, accuracy: FREE_SIMPLIFY + FREE_H / 2, grown, cornerR: free.margin ?? null });
  let flatTop = null, flatBot = null;
  if (free.flat) { flatTop = free.flat.top; flatBot = free.flat.bot; }
  // THE FIELD over a range of offsets, once: the polyline's signed distance, exact on every cell within [lo, hi] (and
  // a few cells past), so every level between is a contour of ONE field — the case's rings at each depth of the
  // bezel's profile (form-case.js) cost a contour each, not a field each
  let fieldAt = null;
  const levelLoop = (level, { lo = level, hi = level } = {}) => {
    if (!fieldAt || level < fieldAt.lo || level > fieldAt.hi) {
      const a = Math.min(lo, level), b = Math.max(hi, level);
      let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
      for (const [x, y] of loopPts) { xMin = Math.min(xMin, x); xMax = Math.max(xMax, x); yMin = Math.min(yMin, y); yMax = Math.max(yMax, y); }
      const grid = fieldGrid(xMin, xMax, yMin, yMax, Math.max(0, b) + 4 * FREE_H, FREE_H);
      fieldAt = { lo: a, hi: b, grid, f: polyField(loopPts, grid, (a + b) / 2, (b - a) / 2 + 6 * FREE_H), loops: new Map() };
    }
    if (!fieldAt.loops.has(level)) {
      const L = fieldContour(fieldAt.f, fieldAt.grid, level).map((l) => ({ l, A: polyArea(l) })).filter((o) => o.A > 0).sort((p, q) => q.A - p.A);
      fieldAt.loops.set(level, L.length ? simplifyLoop(L[0].l, FREE_SIMPLIFY) : null);
    }
    return fieldAt.loops.get(level)?.map((p) => p.slice()) ?? null;
  };
  const shape = Object.freeze({ ...s, cx: free.c ?? s.cx, pts: Object.freeze(loopPts.map((p) => Object.freeze(p.slice()))), levelLoop,
    flatHalf: free.flat ? Math.min(free.flat.halfTop, free.flat.halfBot) : null, flatTop, flatBot, free: Object.freeze({ ...free }),
    loop: ({ grow = 0 } = {}) => (grow === 0 ? loopPts : grown(grow).pts).map((p) => p.slice()) });
  return shape;
}
// THE FIT. `polys`: the counted metal as convex polygons (each mesh's plan
// hull); `margin` M; `rc` the closing radius; `need` the lug flat's half-run;
// `c` the strap axis; `pins` [[x, y, need]…] points held at their own need.
// Returns the outline, its area and the measured margin (exact).
export function fitFreeCase(polys, { margin = PLATE_RIM_MARGIN, rc, need, c, pins = [], ports = [], h = FREE_H, room = 0 } = {}) {
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (const P of polys) for (const [x, y] of P) { if (x < xMin) xMin = x; if (x > xMax) xMax = x; if (y > yMax) yMax = y; if (y < yMin) yMin = y; }
  for (const [x, y, n] of pins) { xMin = Math.min(xMin, x - n); xMax = Math.max(xMax, x + n); yMax = Math.max(yMax, y + n); yMin = Math.min(yMin, y - n); }
  const pad = margin + rc + 6 * h + room;   // `room` is asked for below, and only by an outline that reached the edge
  const grid = fieldGrid(Math.min(xMin, c - need - rc), Math.max(xMax, c + need + rc), yMin, yMax, pad, h);
  const { W, H } = grid, X = new Uint8Array(W * H), PIN = new Uint8Array(W * H);
  for (const P of polys) fieldFill(X, grid, P);
  // PINS: each point held at its OWN need (a plate opening's radius and land, a wire's margin…), which may be less than
  // the rim margin — so a pin is a disk of radius need joined to the GROWN set, never grown again; a 24-gon,
  // circumscribed, read a cell wider (the safe side)
  for (const [x, y, n] of pins) {
    const r = (n + h) / Math.cos(Math.PI / 24);
    fieldFill(PIN, grid, Array.from({ length: 24 }, (_, k) => [x + r * Math.cos((k * TAU) / 24), y + r * Math.sin((k * TAU) / 24)]));
  }
  // the grown set S = (X ⊕ M) ∪ pins, read FREE_H wide (the cell-centre transform's worst miss)
  const grownOf = (Xm) => { const d = fieldEdt(Xm, W, H, h, 1), S = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) S[i] = d[i] <= margin + h || PIN[i] ? 1 : 0; return S; };
  // 1. THE LUG ENDS. Each end is a straight flat of `need` either side of the strap axis, at the grown metal's reach
  //    ACROSS THE STRIP the flat and its fillets occupy — |x − c| ≤ need + rc, the closing's fillet into whatever
  //    rises beside it starting no nearer the axis than `need` — and nowhere else: beyond the strip the case may rise
  //    past the flat into SHOULDERS beside the lugs, the integrated-lug case's form. A block from the flat's line down
  //    to the strip's extreme (so it always reaches metal) carries it into the closing.
  let S = grownOf(X);
  let T = -Infinity, B = Infinity, xT = c, xB = c;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!S[j * W + i]) continue;
    const x = grid.cx(i), y = grid.cy(j);
    if (Math.abs(x - c) > need + rc) continue;
    if (y > T) { T = y; xT = x; } if (y < B) { B = y; xB = x; }
  }
  T += h / 2; B -= h / 2;   // the cell's own half-height: the grown set's reach in the strip, on the safe side
  const dep = Math.max(rc, 4 * h);
  const blocks = [
    [[Math.min(c - need, xT), T - margin - dep], [Math.max(c + need, xT), T - margin - dep], [Math.max(c + need, xT), T - margin], [Math.min(c - need, xT), T - margin]],
    [[Math.min(c - need, xB), B + margin], [Math.max(c + need, xB), B + margin], [Math.max(c + need, xB), B + margin + dep], [Math.min(c - need, xB), B + margin + dep]],
  ];
  // …and THE PORTS (§325 landing 2): a part that passes through the wall and seats on it (the alarm pusher's flat
  // button, TODO 275) needs the wall FLAT and square to its line across its reach — a concave wall there stands
  // proud of the seat and buries the button's rim. The lug ends' law along any line: a port is a line (o, u) and a
  // half-width; the grown set's reach along u across the strip ±(half + rc) about the line sets a block whose face
  // stands square to u across ±half, so the closing leaves the outline flat there.
  // Two ports whose strips overlap (the alarm stem and the pusher stand ~11° apart) must not leave one face RECESSED
  // behind the other's block, or the closing fillets concavely into the recessed one — so a port's reach counts the
  // other ports' blocks too, iterated to a fixed point (each face only moves out): every face then stands at least as
  // far out as anything in its strip, and neighbouring flats meet at a convex corner.
  const portBlock = ({ o: [ox, oy], u: [ux, uy], half }, R, tR) => {
    const vx = -uy, vy = ux, t0 = Math.min(-half, tR), t1 = Math.max(half, tR), s0 = R - margin - dep, s1 = R - margin;
    const at = (sA, t) => [ox + sA * ux + t * vx, oy + sA * uy + t * vy];
    return [at(s0, t0), at(s0, t1), at(s1, t1), at(s1, t0)];
  };
  const reachOf = (Sm, { o: [ox, oy], u: [ux, uy], half }) => {
    const vx = -uy, vy = ux;
    let R = -Infinity, tR = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (!Sm[j * W + i]) continue;
      const dx = grid.cx(i) - ox, dy = grid.cy(j) - oy, t = dx * vx + dy * vy, sAl = dx * ux + dy * uy;
      if (Math.abs(t) > half + rc || sAl <= 0) continue;
      if (sAl > R) { R = sAl; tR = t; }
    }
    return Number.isFinite(R) ? { R: R + h * (Math.abs(ux) + Math.abs(uy)) / 2, tR } : null;   // the cell's half-extent along u: the safe side
  };
  let reach = ports.map((pt) => reachOf(S, pt));
  for (let it = 0; it < 6 && ports.length > 1; it++) {
    const Xp = X.slice();
    ports.forEach((pt, k) => { if (reach[k]) fieldFill(Xp, grid, portBlock(pt, reach[k].R, reach[k].tR)); });
    const Sp = grownOf(Xp);
    const next = ports.map((pt, k) => { const r = reachOf(Sp, pt); return r && reach[k] && r.R < reach[k].R ? reach[k] : r; });
    const moved = next.some((r, k) => r && reach[k] && r.R > reach[k].R + 1e-9);
    reach = next;
    if (!moved) break;
  }
  ports.forEach((pt, k) => { if (reach[k]) fieldFill(X, grid, portBlock(pt, reach[k].R, reach[k].tR)); });
  for (const Bk of blocks) fieldFill(X, grid, Bk);
  S = grownOf(X);
  // 2–3. closed by rc: U = S ⊕ rc (a cell wider), C = U ⊖ rc
  const dS = fieldEdt(S, W, H, h, 1);
  const U = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) U[i] = dS[i] <= rc + h ? 1 : 0;
  // THE FIELD MUST HOLD THE WHOLE OUTLINE (§359). It is sized from the metal and the pins, and a port's block is
  // neither: its flat face stands square across the port's strip, so a corner of it can reach past the metal's own
  // extreme. A set that touches the field's edge has a contour that runs off it, an OPEN loop its reader then closes
  // with one straight chord — measured on the alarm pusher's port, once the swing opening that had been widening the
  // field was no longer cut: 62 u of chord through the hack rod's margin, 2.96 where 5 is asked. So an outline at the
  // edge is fitted again with room, whole closing radii at a time; one that never reaches it is untouched.
  let atEdge = false;
  for (let i = 0; i < W && !atEdge; i++) atEdge = !!(U[i] || U[(H - 1) * W + i]);
  for (let j = 0; j < H && !atEdge; j++) atEdge = !!(U[j * W] || U[j * W + W - 1]);
  if (atEdge) return fitFreeCase(polys, { margin, rc, need, c, pins, ports, h, room: room + Math.ceil(rc / h) * h });
  const d2 = fieldEdt(U, W, H, h, 0);    // distance to the outside of U
  const f = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) f[i] = -d2[i];
  // C = {d2 ≥ rc}: the contour of −d2 at −rc, taken a cell and the simplification wider (the safe side)
  const loops = fieldContour(f, grid, -(rc - h - FREE_SIMPLIFY)).map((l) => ({ l, A: polyArea(l) })).filter((o) => o.A > 0).sort((p, q) => q.A - p.A);
  if (!loops.length) throw new Error('fitFreeCase: no outline (an empty metal?)');
  // one outline: the metal closed must be ONE piece (a second positive loop is metal the case would leave outside)
  if (loops.length > 1 && loops[1].A > (h * h) * 4)
    throw new Error(`fitFreeCase: the metal closed by rc ${rc.toFixed(3)} is ${loops.length} pieces (the second ${loops[1].A.toFixed(2)} u²) — a case is one outline`);
  // the FLATS: on each end, the loop's reach inside the strip, and every strip vertex within float noise of it set ON
  // it, so the straight end the lugs weld to is exactly straight; collinear runs collapse to their ends. The contour
  // of a straight run IS straight (the transform below a flat edge is the vertical distance alone), so nothing more is
  // snapped: a vertex moved up onto the line from the corner's arc would leave a KINK there, a corner of no radius,
  // which the band's outside rounds only by its own grow and the bezel's deeper offset then folds (§289)
  // THE PORT FACES (TODO 281): a lug end runs along a raster axis, so the cell transform below it is exact and its
  // contour comes out straight; a port's face is SLANTED, and the same contour reads it as a staircase — measured on
  // the pusher's, every vertex within 0.027 u of the face and none on it, which TODO 275's guard reads as a wall
  // standing proud of the button's seat plane wherever the raster happens to fall. So each port's face is snapped as
  // the ends are: inside its strip (|t| ≤ half, where the block's face runs — its corner round starts at the strip's
  // edge, so no arc vertex is moved and no kink is made), a vertex within half a cell of the face (FREE_H / 2: the
  // cell-centre transform's worst miss) is moved OUT along u onto it. Where two strips overlap (the pusher and the
  // winding stem stand 8° apart) a vertex goes to the face it is NEAREST, never onto a neighbour's line, which would
  // stand it proud of its own face. Outward only, so the metal stays held; freeWorst re-reads it after every snap.
  const snapPorts = (q) => {
    if (!ports.length) return q;
    const geo = ports.map(({ o: [ox, oy], u: [ux, uy], half }) => {
      const vx = -uy, vy = ux;
      const sOf = ([x, y]) => (x - ox) * ux + (y - oy) * uy, tOf = ([x, y]) => (x - ox) * vx + (y - oy) * vy;
      let face = -Infinity;
      for (const p of q) if (Math.abs(tOf(p)) <= half && sOf(p) > 0) face = Math.max(face, sOf(p));
      return { ux, uy, half, sOf, tOf, face };
    });
    return q.map((p) => {
      let best = null, bestDev = h / 2;
      for (const g of geo) {
        if (!Number.isFinite(g.face) || Math.abs(g.tOf(p)) > g.half) continue;
        const dev = g.face - g.sOf(p);
        if (dev >= 0 && dev <= bestDev) { best = g; bestDev = dev; }
      }
      return best ? [p[0] + best.ux * bestDev, p[1] + best.uy * bestDev] : p;
    });
  };
  const snap = (loop) => {
    let q = snapPorts(loop.map((p) => p.slice())), top = -Infinity, bot = Infinity;
    const inStrip = (x) => Math.abs(x - c) <= need + rc;
    for (const [x, y] of q) if (inStrip(x)) { top = Math.max(top, y); bot = Math.min(bot, y); }
    for (const p of q) if (inStrip(p[0])) { if (top - p[1] <= 1e-7) p[1] = top; else if (p[1] - bot <= 1e-7) p[1] = bot; }
    q = q.filter((p, i) => {
      const u = q[(i + q.length - 1) % q.length], v = q[(i + 1) % q.length];
      return !(u[1] === p[1] && v[1] === p[1] && (p[1] === top || p[1] === bot));
    });
    // the run ON each line that carries the strap axis: its ends, and the half-run either side of c
    const runOn = (yLine) => {
      for (let i = 0; i < q.length; i++) {
        const u = q[i], v = q[(i + 1) % q.length];
        if (u[1] === yLine && v[1] === yLine && Math.min(u[0], v[0]) <= c && c <= Math.max(u[0], v[0])) return [Math.min(u[0], v[0]), Math.max(u[0], v[0])];
      }
      return null;
    };
    const rt = runOn(top), rb = runOn(bot);
    return { pts: q, flat: { top: rt, bot: rb, yTop: top, yBot: bot,
      halfTop: rt ? Math.min(c - rt[0], rt[1] - c) : -Infinity, halfBot: rb ? Math.min(c - rb[0], rb[1] - c) : -Infinity } };
  };
  let { pts, flat } = snap(simplifyLoop(loops[0].l, FREE_SIMPLIFY));
  // OPENED by the rim margin's round — eroded M, grown back M. The closing's contour is the boundary of a union of
  // disks about the outside's cells, so where the raster stair-steps it carries small convex CUSPS; the outline's
  // convex turns are meant to be the margin's round (the metal grown by M), and nothing in the construction asks
  // for a sharper one. Kept only while it holds the metal: the opening can only take area away.
  {
    const e = freeOffset(pts, -margin, h);
    if (e.pts && e.pieces === 1) {
      const o = freeOffset(e.pts, margin, h);
      if (o.pts) { const t = snap(o.pts); if (freeWorst(t.pts, polys, pins, margin).d >= margin && Math.min(t.flat.halfTop, t.flat.halfBot) >= need) ({ pts, flat } = t); }
    }
  }
  // TIGHTENED: the raster's safe side leaves the metal a little more than M (a cell, the contour's reading of a
  // cell-centre transform, the simplification); the outline is pulled in by that excess — an exact inward offset
  // of the drawn loop, re-snapped — while the EXACT margin holds and the flats keep their run, so the fit is tight
  // to its own law
  let worst = freeWorst(pts, polys, pins, margin);
  for (let it = 0; it < 3 && worst.d > margin + 2 * FREE_SIMPLIFY; it++) {
    const o = freeOffset(pts, -(worst.d - margin - FREE_SIMPLIFY), h);   // short of the excess by the offset's own accuracy
    if (!o.pts || o.pieces > 1) break;
    const t = snap(o.pts), w = freeWorst(t.pts, polys, pins, margin);
    if (!(w.d >= margin) || !(Math.min(t.flat.halfTop, t.flat.halfBot) >= need)) break;
    ({ pts, flat } = t); worst = w;
  }
  const shape = freeShapeOf(pts, { c, rc, margin, need, flat });
  return { shape, pts: shape.pts, area: polyArea(shape.pts), worst, flat, grid: { W, H, h } };
}
// THE MARGIN, EXACT: the least distance from the counted metal to the outline,
// every metal polygon's edges against every outline edge (and every metal vertex
// inside the loop), each pin's need subtracted. ≥ margin is the fit holding.
export function freeWorst(outline, polys, pins = [], margin = PLATE_RIM_MARGIN) {
  const idx = segIndex(outline, 2), reach = margin + 1;
  let worst = Infinity, where = null;
  for (const P of polys) {
    // a polygon none of whose edges meets the outline is wholly inside or wholly out: one vertex says which
    if (!pointInPoly(outline, P[0][0], P[0][1])) return { d: -Infinity, where: P[0] };
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      // only the outline's edges within `reach` of this edge can set a distance under the margin; with none, the edge
      // stands farther than reach, which is all the margin asks
      let d = reach;
      for (const s of idx.inBox(Math.min(a[0], b[0]) - reach, Math.min(a[1], b[1]) - reach, Math.max(a[0], b[0]) + reach, Math.max(a[1], b[1]) + reach))
        d = Math.min(d, segSegDist(a, b, outline[s], outline[(s + 1) % outline.length]));
      if (d === 0) return { d: -Infinity, where: a };
      if (d < worst) { worst = d; where = a; }
    }
  }
  for (const [x, y, n] of pins) {
    if (!pointInPoly(outline, x, y)) return { d: -Infinity, where: [x, y] };
    const d = idx.near(x, y) - (n - margin);
    if (d < worst) { worst = d; where = [x, y]; }
  }
  return { d: worst, where };
}
// THE STRAP AXIS, searched: the least-area fit over c in [lo, hi] (golden
// section to tol). A generator, so a boot can hand the thread back between
// fits (§266); `fitFreeCaseAxis` drains it.
export function* fitFreeCaseAxisSteps(polys, opts, lo, hi, tol = 0.05) {
  const g = (Math.sqrt(5) - 1) / 2;
  const at = function* (c) { yield c; return fitFreeCase(polys, { ...opts, c }); };
  let a = lo, b = hi, x1 = b - g * (b - a), x2 = a + g * (b - a);
  let f1 = yield* at(x1), f2 = yield* at(x2), evals = 2;
  while (b - a > tol) {
    if (f1.area <= f2.area) { b = x2; x2 = x1; f2 = f1; x1 = b - g * (b - a); f1 = yield* at(x1); }
    else { a = x1; x1 = x2; f1 = f2; x2 = a + g * (b - a); f2 = yield* at(x2); }
    evals++;
  }
  const best = f1.area <= f2.area ? f1 : f2;
  return { ...best, c: best.shape.cx, evals };
}
export function fitFreeCaseAxis(polys, opts, lo, hi, tol) { return drainFit(fitFreeCaseAxisSteps(polys, opts, lo, hi, tol)); }

// §308 landing 2 — THE ACTION GROUPS, the region model's one table. A group is
// the set of registered units that carry one input to one output through
// MECH_GRAPH's drive edges (CLAUDE.md's design priority), so it is what a
// floorplan may MOVE AS ONE without spending its internals: a lever arm, a
// ratio, a contact lives inside a group, and a floorplan's only currencies are
// a whole group's station, azimuth and stratum. Every row names its units
// VERBATIM (`registerLabel` names — inspect.js couples by string too) and the
// drive edges that make it one group. ANCHORS are what pins a group to the
// rest: a point of this group (`at`) that must stand where a point of another
// group (or of the dial spec) stands, resolved by main.js off the build — a
// station of P (`P.<key>`), the hand centre (`hand`), or a case port
// (`port.<name>`, which the case follows, so a port pins only its azimuth's
// line to the group that carries it). A move that carries a group's anchor off
// its pin is not a position-space move; it is refused by the floorplanner —
// unless the anchor is carried `via` a unit the build RE-SOLVES between the two
// (the alarm winding train is cut from the crown to wherever the barrel stands),
// which the move's measurement must show re-cut.
// Units not in any row are the FRAME — the plates, pillars, dial and case, cut
// to the shape or following it — and the gong, whose wire follows the case.
export const FORM_ACTION_GROUPS = Object.freeze([
  Object.freeze({ id: 'going', name: 'going train + escapement',
    units: Object.freeze(['Center wheel', 'Third wheel', 'Fourth wheel', 'Escape wheel', 'Pallet fork', 'Banking pins', 'Fork cock',
      'Balance', 'Balance cock', 'Hairspring', 'Heart cam (seconds reset)', 'Small seconds']),
    reason: 'drive Fusee → Center → Third → Fourth → Escape → Pallet fork → Balance → Hairspring; the cocks carry the escapement, the heart cam and the small-seconds hand ride the fourth arbor',
    anchors: Object.freeze([
      Object.freeze({ name: 'centre arbor under the hands', at: 'P.center', pin: 'hand', edge: 'Center wheel → Motion works' }),
      Object.freeze({ name: 'fourth arbor under small seconds', at: 'P.fourth', pin: 'dial', edge: 'Fourth wheel → Small seconds (the sub-dial is the dial spec\'s)' }),
      Object.freeze({ name: 'centre pinion on the great wheel', at: 'P.center', pin: 'power', edge: 'Fusee & great wheel → Center wheel' }),
    ]) }),
  Object.freeze({ id: 'power', name: 'barrel, fusee and chain',
    units: Object.freeze(['Mainspring drum', 'Set-up work', 'Chain', 'Fusee & great wheel', 'Maintaining detent', (STOPWORK_BUILT || GEARED_BUILT) ? 'Winding stop-work' : 'Winding arrest']),   // §329 landing 4: the stop-work replaces the arrest under its key
    reason: 'drive mainspring → Mainspring drum → Chain → Fusee & great wheel (→ Maintaining detent); Chain → Winding arrest; the set-up work is the drum\'s arbor',
    anchors: Object.freeze([
      Object.freeze({ name: 'great wheel on the centre pinion', at: 'P.barrel', pin: 'going', edge: 'Fusee & great wheel → Center wheel' }),
      Object.freeze({ name: 'fusee square under the winding transfer', at: 'P.barrel', pin: 'keyless', edge: 'Keyless works → Fusee & great wheel' }),
    ]) }),
  Object.freeze({ id: 'keyless', name: 'keyless + motion works',
    units: Object.freeze(['Keyless works', 'Winding clutch', 'Setting lever', 'Yoke', 'Motion works', 'Hour wheel']),
    reason: 'drive crown → Winding clutch → Keyless works → Fusee (winding) and crown → Setting lever → Yoke → Winding clutch, Keyless works → Motion works → Hour wheel (setting); Center wheel → Motion works (going)',
    anchors: Object.freeze([
      Object.freeze({ name: 'motion works on the hand centre', at: 'hand', pin: 'going', edge: 'Center wheel → Motion works' }),
      Object.freeze({ name: 'stem through the crown port', at: 'port.stem', pin: 'case', edge: 'crown → Winding clutch' }),
      Object.freeze({ name: 'winding transfer on the fusee', at: 'P.barrel', pin: 'power', edge: 'Keyless works → Fusee & great wheel' }),
    ]) }),
  Object.freeze({ id: 'quickset', name: 'minute quick-set',
    units: Object.freeze(['Minute jumper']),
    reason: 'drive Setting lever → Minute jumper and Motion works → Minute jumper: a jumper on the minute wheel\'s star, lifted by the setting lever',
    anchors: Object.freeze([
      Object.freeze({ name: 'jumper on the minute wheel\'s star', at: 'hand', pin: 'keyless', edge: 'Motion works → Minute jumper' }),
    ]) }),
  Object.freeze({ id: 'stopwork', name: 'stop work (hack) + seconds reset',
    units: Object.freeze(['Hack rod', 'Stop lever', 'Reset rod', 'Reset hammer']),
    reason: 'drive Setting lever → Hack rod → Stop lever (the hack crank at the balance) and Setting lever → Reset rod → Reset hammer → Heart cam',
    anchors: Object.freeze([
      Object.freeze({ name: 'stop crank at the balance', at: 'P.balance', pin: 'going', edge: 'Hack rod → Stop lever' }),
      Object.freeze({ name: 'reset hammer on the heart cam', at: 'P.fourth', pin: 'going', edge: 'Reset hammer → Heart cam (seconds reset)' }),
      Object.freeze({ name: 'rods off the setting lever', at: 'port.stem', pin: 'keyless', edge: 'Setting lever → Hack rod, Reset rod' }),
    ]) }),
  Object.freeze({ id: 'reserve', name: 'power-reserve train',
    units: Object.freeze(['Power-reserve train', 'Power reserve']),
    reason: 'drive Fusee & great wheel → Power-reserve train → the reserve hand on its sub-dial',
    anchors: Object.freeze([
      Object.freeze({ name: 'reserve train off the fusee', at: 'P.barrel', pin: 'power', edge: 'Fusee & great wheel → Power-reserve train' }),
    ]) }),
  Object.freeze({ id: 'alarmStrike', name: 'alarm module (strike train)',
    units: Object.freeze(['Alarm barrel', 'Alarm click', 'Alarm winding train', 'Alarm winding arrest', 'Alarm striking wheel',
      'Alarm governor', 'Alarm governor anchor', 'Alarm lifting lever', 'Alarm hammer', 'Alarm lock', 'Alarm switch', 'Alarm link']),
    reason: 'drive alarm mainspring → Alarm barrel → Alarm striking wheel → Lifting lever → Hammer and → Governor → Anchor; Alarm crown → winding train → barrel → click / winding arrest; Alarm switch → Lock (the stop wheel on the striking staff) and → Link → Selector',
    anchors: Object.freeze([
      Object.freeze({ name: 'winding train off the alarm crown', at: 'port.alarmCrown', pin: 'alarmSet', edge: 'Alarm crown → Alarm winding train', via: 'Alarm winding train' }),
      Object.freeze({ name: 'link on the selector at the hand centre', at: 'hand', pin: 'alarmSet', edge: 'Alarm link → Alarm selector' }),
    ]) }),
  Object.freeze({ id: 'alarmSet', name: 'alarm setting + release',
    units: Object.freeze(['Alarm crown', 'Alarm setting arbor', 'Alarm setting idler', 'Alarm setting wheel', 'Alarm disc', 'Alarm selector',
      'Alarm release lifter', 'Alarm release link', 'Alarm release crank', 'Alarm release sleeve', 'Alarm silence rocker',
      'Alarm release feeler', 'Alarm release disc', 'Alarm release reader', 'Alarm release seat', 'Alarm detector idler', 'Alarm detector arbor']),
    reason: 'drive Alarm crown → setting arbor → idler → setting wheel → Alarm disc (on the hour wheel), Hour wheel → detector idler → detector arbor → reader, idler → release disc → reader → feeler, crown → release lifter → link → crank → sleeve → disc / silence rocker',
    anchors: Object.freeze([
      Object.freeze({ name: 'alarm disc on the hour wheel', at: 'hand', pin: 'keyless', edge: 'Hour wheel → Alarm disc' }),
      Object.freeze({ name: 'alarm crown through its port', at: 'port.alarmCrown', pin: 'case', edge: 'Alarm crown → Alarm setting arbor' }),
    ]) }),
]);
// The units that set the outline's frame rather than standing in it (cut to
// the shape, or following the case): never a group, never moved by a plan.
export const FORM_FRAME_UNITS = Object.freeze(['Three-quarter plate', 'pillars', 'Dial', 'Case', 'Alarm gong']);

// §307 — the rectangle as a closed CCW loop: now the 'rect' kind of the one
// law, kept under its name for the callers that hold a formRect.
export function formLoop(rect, { grow = 0, cornerSegs = 12 } = {}) {
  return caseShapeOf('rect', rect, { cornerR: rect.cornerR }).loop({ grow, segs: 4 * cornerSegs });
}

// §307 landing 2 — THE PLATE AS A SHAPE, now a thin call into caseShapeOf:
// rect null is the circle of radius plateR about the origin (the centre
// arbor), rect given is its rounded rectangle; `grow` is the shape's true
// offset. Same readings (inset, exit, bounds) as before.
export function plateShape(rect, plateR, { grow = 0 } = {}) {
  const s = rect ? caseShapeOf('rect', rect, { cornerR: rect.cornerR }) : caseShapeOf('circle', { cx: 0, cy: 0, r: plateR });
  return grow === 0 ? s : s.grown(grow);
}

// §308 L4 option B — THE SECTOR WELL'S OUTLINE, one law for the cut (geometry
// makeDial) and the fit (solveKeyless): a fan of radius r about (cx, cy),
// mid-direction midRad, half-angle halfRad, closed round the BACK of the pivot
// by the hub land's arc (radius hubR), which carries the bore and the hand's
// tail. CCW, the last point not repeated, `n` points over a full turn's worth
// of arc (the fan's share of it at r, the rest at hubR, at least 2 each).
export function reserveSectorLoop(cx, cy, r, hubR, midRad, halfRad, n = 96) {
  const pts = [];
  const a0 = midRad - halfRad, a1 = midRad + halfRad;
  const nFan = Math.max(2, Math.ceil((n * 2 * halfRad) / (2 * Math.PI)));
  const nHub = Math.max(2, Math.ceil((n * (2 * Math.PI - 2 * halfRad)) / (2 * Math.PI)));
  for (let i = 0; i <= nFan; i++) { const a = a0 + (i / nFan) * (a1 - a0); pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  for (let i = 0; i <= nHub; i++) { const a = a1 + (i / nHub) * (2 * Math.PI - 2 * halfRad); pts.push([cx + hubR * Math.cos(a), cy + hubR * Math.sin(a)]); }
  return pts;
}
// §327 — THE DRUM'S DIRECTION off the barrel (the fusee): perpendicular to the stem, blended OUTWARD along it so the
// chain's span clears the train (main.js' drumPos, whose comment keeps the reasoning). One law for the drum's
// placement and for the form rectangle's reach to it: before this the rectangle was built from the P stations
// alone, and the drum — not a station — stood up to 10 u outside the box a first form boot cut the plates to.
export const DRUM_OUTWARD_BLEND = 0.45;
// §75 step 1 — `azDeg` (SPEC.drumAzDeg) overrides the blend with an absolute direction in the movement frame; null keeps it.
export function drumDirOf(uWind, vPerp, sideSign, azDeg = null) {
  if (azDeg !== null) { const a = (azDeg * Math.PI) / 180; return { x: Math.cos(a), y: Math.sin(a) }; }
  const x = -sideSign * vPerp.x + uWind.x * DRUM_OUTWARD_BLEND, y = -sideSign * vPerp.y + uWind.y * DRUM_OUTWARD_BLEND;
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
}
export function solveKeyless({
  P,              // solveLayout's position table (shifted, centre-arbor origin)
  outline,        // { barrel, center, third, fourth, escape, balance, fork, dial } — outline radii for the plate bound
  stemAzRad = null, // §33 step 2 — decoupled stem azimuth; null = derive from the barrel (§13, bit-exact)
  rsvR = null,      // §94 tier C — the reserve station's radius; null = mirror the seconds station (§125 — symmetric by construction)
  rsvAzRad = null,  // §308 L4 option A — the reserve station's azimuth, dial-clock radians (0 = 12 o'clock, clockwise from the front); null = on the 12 o'clock axis, bit-exact
  rsvSector = null, // §308 L4 option B — { extentAt(r) → { halfRad, hubR } }: the print's fan at radius r; null = a disc well (bit-exact)
  faceInset = null, // §308 L4 option A — (x, y) dial-local → signed distance inside the dial's outline, for a well OUTSIDE the chapter; null = the round face (dialRadius − r)
  alarmR = null,    // §98 — the alarm corner's radius; null = ALARM_CORNER_R (§125 step 1 — the §74-proven station, pinned)
  subDialRadius = null, // §97/§125 Tier B — the SECONDS well's radius (the wells split; the reserve's is its station's derivation); null = the derived ceiling, bit-exact
  dialR = null,     // §125 step 3 — the dial's radius; null = the movement's own diameter (dialRadius = plateR)
  printFrame = null, // §125 margins tweak — the printed furniture's world fractions { markerInnerF, railInnerF }, measured by the caller from geometry.js's print constants; null = no furniture bound (the wells run to their centre-bore ceilings)
  drum = null,      // §327 — { dist, r }: the mainspring drum's centre distance from the barrel and its outermost metal's radius (the chain coil on its wall); null = left out of the form rectangle, bit-exact
  reach = null,     // { [P key]: r } — each station's MEASURED swept radius about its own arbor (the round plate's station term, below); null = the old outline + PLATE_RIM_MARGIN term
  warn = () => {},
}) {
  const barrelDist = Math.hypot(P.barrel.x, P.barrel.y) || 1;
  const uWind = stemAzRad === null
    ? { x: P.barrel.x / barrelDist, y: P.barrel.y / barrelDist }
    : { x: Math.cos(stemAzRad), y: Math.sin(stemAzRad) };
  const stemAngle = Math.atan2(uWind.y, uWind.x);
  // Which side of the stem line the balance (and hence the setting lever)
  // lives on. NOTE: with the tornado layout the balance sits
  // almost exactly ON the stem line's far extension (perpendicular distance
  // ≈ 1 unit), so this sign holds by a thin margin — nudging the balance step
  // TARGET, the solved clearances feeding BALANCE_STEP_DEG, or the barrel
  // angle can silently mirror the whole lever/yoke/hack-spring assembly.
  // Warned here (the clearance solve now MOVES the balance, so a silent
  // flip is a live failure mode, not a hypothetical): |projection| ≈ 0.79
  // after the solve, vs ≈ 0.97 at the raw target.
  const vPerp = { x: -uWind.y, y: uWind.x };
  const sideProj = P.balance.x * vPerp.x + P.balance.y * vPerp.y;
  const sideSign = Math.sign(sideProj) || 1;
  if (Math.abs(sideProj) < 0.5) {
    warn(`keyless side sign nearly degenerate (balance ${sideProj.toFixed(2)} off the stem line) — lever/yoke/hack layout may mirror`);
  }
  const barrelR = (TRAIN.barrel.module * TRAIN.barrel.teeth) / 2; // DESIGN radius — closed-form, same expression main.js derives
  const ratchetR = barrelR * 0.34;                       // matches makeBarrel's ratR
  const crownWheelR = (KW_MODULE * crownWheelTeeth) / 2;
  const windPinionR = (KW_MODULE * windPinionTeeth) / 2;
  const settingWheelR = (KW_MODULE * settingWheelTeeth) / 2;
  const minuteWheelR = (KW_MODULE * minuteWheelTeeth) / 2;
  // The transfer wheel drives a plain 24-tooth WINDING SPUR on the fusee
  // arbor. (The saw-toothed ratchet the spur replaced is GONE, not moved:
  // a fixed pawl on this bidirectional arbor was a display fiction — see
  // main.js's windTop block. TODO 50 files where the real one-way lives.)
  // The spur keeps the replaced ratchet's tooth count, so the crown→fusee
  // ratio is unchanged; equal module makes the mesh honest — the old
  // layout gear-meshed saw teeth at an effective module of 0.408 against
  // KW_MODULE.
  const windSpurR = (KW_MODULE * WIND_SPUR_TEETH) / 2;
  // Winding transfer arbor axis. IDENTITY: one spur-mesh distance outboard
  // of the barrel along the (barrel-derived) stem — the §13 expression.
  //
  // TODO 125 — THE `+ 0.1` THAT USED TO SIT ON EVERY KEYLESS MESH DISTANCE IS
  // GONE, and the justification it carried ("the same +0.1 slop every keyless
  // mesh uses, see mwFoldD") was circular: mwFoldD carried it for the same
  // reason. Nothing derived it. Two measurements decided it rather than taste.
  // It is not a backlash allowance: KW_MODULE is 0.34, so 0.1 is 0.29 of a
  // MODULE, and the centre-distance increase that buys even a generous
  // horological backlash is under 0.1·m — this was three times over. And it is
  // not a convention of this movement: 21 of the 23 declared meshes stand at
  // module·(P+Q)/2 exactly, and the only two that did not were the two these
  // expressions site. What it WAS is visible at ALARM_TUBE_INNER above — 0.1
  // is this file's running clearance for a tube in its bearing, carried across
  // to a centre distance, where a running fit is not the same quantity.
  // Every keyless mesh now stands where its teeth were cut for.
  //
  // §33 step 2 — with the stem DECOUPLED the crown wheel stays on the stem
  // ray but the barrel no longer lies on it, and the reach solves in two
  // regimes. DIRECT (the ray passes within one mesh distance of the
  // barrel, |Δaz| ≲ 21° at the shipped radii): slide the mesh point along
  // the ray — cwDist = along + sqrt(R0² − c²), the outboard intersection
  // of the ray with the mesh circle, exactly what the identity expression
  // degenerates to at c = 0. IDLER (beyond direct reach): the crown wheel
  // parks at the ray's nearest point to the barrel and an 18-tooth idler
  // bridges by two-circle intersection — the alarm winding train's own
  // pattern, and idler counts drop out of the ratio there as here. The
  // idler's 18 teeth are sized so the §13 motivating example ("drag the
  // crown to 3 o'clock", Δaz ≈ 35°) closes with margin: span = crownWheelR
  // + 2·idlerR + windSpurR + 0.2 ≈ 13.9 covers Δaz ≤ asin(13.9/21.3) ≈
  // 40°. Beyond THAT the solve refuses with the numbers — a warn here,
  // the amber verdict at boot, the battery as always.
  const windIdlerR = (KW_MODULE * KW_WIND_IDLER_TEETH) / 2;
  let cwDist, windIdler = null;
  if (stemAzRad === null) {
    cwDist = barrelDist + windSpurR + crownWheelR;
  } else {
    const along = uWind.x * P.barrel.x + uWind.y * P.barrel.y;
    const c = Math.abs(uWind.x * P.barrel.y - uWind.y * P.barrel.x);
    const R0 = windSpurR + crownWheelR;
    if (c <= R0 - 0.5 && along > 0) {
      // DIRECT: oblique mesh, outboard branch (the identity's topology).
      cwDist = along + Math.sqrt(R0 * R0 - c * c);
    } else if (along > 0) {
      // IDLER: crown wheel at the ray's nearest point to the barrel.
      cwDist = along;
      const cwPos = { x: uWind.x * cwDist, y: uWind.y * cwDist };
      const rA = crownWheelR + windIdlerR;         // crown wheel ⇄ idler
      const rB = windSpurR + windIdlerR;           // idler ⇄ fusee spur
      const dx = P.barrel.x - cwPos.x, dy = P.barrel.y - cwPos.y;
      const d = Math.hypot(dx, dy);
      if (d > rA + rB) {
        warn(`stem azimuth: the winding idler cannot span crown wheel to fusee spur (${d.toFixed(1)} apart, reach ${(rA + rB).toFixed(1)}) — bring the stem within ~40° of the barrel`);
        cwDist = barrelDist + windSpurR + crownWheelR; // stand the cluster up anyway; the verdicts carry the refusal
      } else {
        const a = (rA * rA - rB * rB + d * d) / (2 * d);
        const h = Math.sqrt(Math.max(0, rA * rA - a * a));
        const mx = cwPos.x + (a * dx) / d, my = cwPos.y + (a * dy) / d;
        // Two intersections; take the INBOARD one (smaller radius from the
        // centre) so the idler stays inside the plate's enclosure — the
        // trial boot and battery judge the arrangement either way.
        const cand1 = { x: mx - (h * dy) / d, y: my + (h * dx) / d };
        const cand2 = { x: mx + (h * dy) / d, y: my - (h * dx) / d };
        const pick = Math.hypot(cand1.x, cand1.y) <= Math.hypot(cand2.x, cand2.y) ? cand1 : cand2;
        windIdler = { x: pick.x, y: pick.y, r: windIdlerR, teeth: KW_WIND_IDLER_TEETH };
      }
    } else {
      warn('stem azimuth: the stem ray points away from the barrel entirely — the winding path cannot exist');
      cwDist = barrelDist + windSpurR + crownWheelR;
    }
  }
  // TODO 136 — THE STATION IS THE APEX CONDITION, not a rim overlap. The crown
  // wheel's axis (vertical, at cwDist) and the stem cross, so the pair is a
  // Σ = 90° bevel and both cones stand on that crossing point. A member's pitch
  // plane is then coneR·cos γ from the apex along its own axis, and at Σ = 90°
  // that is exactly the MATE's pitch radius — so the winding pinion's plane
  // stands crownWheelR outboard of the crown wheel's axis, and the crown wheel's
  // plane stands windPinionR off the stem (main.js mounts it there).
  //
  // The `+ windPinionR * 0.55` this replaces was the fiction TODO 136 exists to
  // close: two SPUR discs on crossed axes, parked with their rims overlapping by
  // 55% of the pinion's radius because that looked like a mesh. Measured, the
  // two rims were buried 0.2065 deep in each other and no indexing cleared them.
  //
  // …and the pinion's own reference plane is its COUPLING FACE, one boss beyond
  // the cone's big end (KW_BEVEL.pinFaceOut): the whole clutch stack measures
  // from the plane the saw ring seats on, which is what lets STEM_CLUTCH_OFF
  // stay pure sink-plus-base-plus-tooth arithmetic.
  const pinDist = cwDist + KW_BEVEL.pinFaceOut + WIND_PINION_BOSS;
  const pinOutDist = pinDist + CROWN_PULL_DIST;              // the stem's own outward travel
  // TODO 50 — the SLIDING CLUTCH is what meshes the setting wheel now. Its
  // home sits STEM_CLUTCH_OFF outboard of the pinion (the coupling's stack:
  // half pinion, two ring bases, the seated tooth interleave, half rim) and
  // its throw is CLUTCH_TRAVEL, derived so the pulled clutch lands on the
  // OLD setting station — swDist is untouched by the split (see the
  // constant's comment for the refused alternative).
  const clutchHomeDist = pinDist + STEM_CLUTCH_OFF;
  // The setting corner is the same condition on the other pair: the pulled
  // clutch's pitch plane stands the setting wheel's pitch radius inboard of the
  // apex, which sits on the setting wheel's own axis. (The second
  // `windPinionR * 0.55` — the setting rim carries the winding pinion's count,
  // so the fudge was written with the pinion's radius on both corners.)
  const swDist = clutchHomeDist + CLUTCH_TRAVEL + KW_BEVEL.rimFaceOut;
  // The minute wheel FOLDS perpendicularly off the stem line (see the
  // setting-path assembly for why).
  const mwFoldD = settingWheelR + minuteWheelR;
  const minuteArborXY = {
    x: uWind.x * swDist - sideSign * vPerp.x * mwFoldD,
    y: uWind.y * swDist - sideSign * vPerp.y * mwFoldD,
  };
  // Setting lever & yoke pivots + the pull-driven angle solves. Solved with
  // the layout: the lever's tail-post ARC is what the plate's slot is cut
  // from, and every hack/reset solver downstream keys off tailPostWorldAt.
  const slMidAlong = pinDist + CROWN_PULL_DIST / 2 + GROOVE_LOCAL;
  const settingLeverPivot = {
    x: uWind.x * slMidAlong + sideSign * vPerp.x * SL_C,
    y: uWind.y * slMidAlong + sideSign * vPerp.y * SL_C,
  };
  // TODO 214 — the lever's angle is the CONTACT's: its beak pin bearing on
  // collar In's face (slLeverTiltAt, solved on the cut in the canonical frame).
  // The canonical tilt is CCW where sideSign = +1 and mirrored where −1, so the
  // world angle is the mid-stroke heading (the beak square to the stem) plus
  // sideSign·tilt. At both stroke ends it is the §13 law's angle exactly, so
  // postRel/postEng below are unmoved (main.js asserts the two against the old
  // expression).
  const aMidLever = Math.atan2(-sideSign * vPerp.y, -sideSign * vPerp.x) - Math.PI / 2;
  function settingLeverAngleAt(pull) {
    return aMidLever + sideSign * slLeverTiltAt(pull);
  }
  // The canonical frame's points in the world's XY (s from the lever pivot's
  // station along the stem, l toward the lever side).
  const canonToWorld = (p) => ({
    x: uWind.x * (slMidAlong + p.s) + sideSign * vPerp.x * p.l,
    y: uWind.y * (slMidAlong + p.s) + sideSign * vPerp.y * p.l,
  });
  function tailPostWorldAt(pull) {
    const a = settingLeverAngleAt(pull);
    return {
      x: settingLeverPivot.x + Math.sin(a) * SL_TAIL,
      y: settingLeverPivot.y - Math.cos(a) * SL_TAIL,
    };
  }
  const postEng = tailPostWorldAt(1);
  const postRel = tailPostWorldAt(0);
  // The post swings on the lever's tail, so its track between the two crown
  // poses is an ARC, not the chord — both plates' slots need the bow.
  const kwPostBow = (() => {
    const chord = { x: postEng.x - postRel.x, y: postEng.y - postRel.y };
    const L = Math.hypot(chord.x, chord.y) || 1;
    let bow = 0;
    for (let i = 0; i <= 40; i++) {
      const p = tailPostWorldAt(i / 40);
      const t = ((p.x - postRel.x) * chord.x + (p.y - postRel.y) * chord.y) / (L * L);
      bow = Math.max(bow, Math.hypot(p.x - postRel.x - t * chord.x, p.y - postRel.y - t * chord.y));
    }
    return bow;
  })();
  // The yoke's fork tracks the CLUTCH's hub collars (TODO 50 moved them off
  // the stem group and onto the clutch, which is the member that actually
  // slides against the spring), so its pivot centres on the clutch's stroke
  // and its angle reads the prong's along-stem station about that mid —
  // `yokeClutchAt` (TODO 211) solves the station from the prong's contact with
  // the cut collar faces, and since TODO 214 the station the LEVER asks for
  // from the tail pin's contact with its flank. TODO 214 moved the pivot to the
  // lever's side of the stem (+sideSign), off the minute wheel.
  const yokeMidAlong = clutchHomeDist + CLUTCH_TRAVEL / 2 + YOKE_TRACK_OFF;
  const yokePivot = {
    x: uWind.x * yokeMidAlong + sideSign * vPerp.x * YK_C,
    y: uWind.y * yokeMidAlong + sideSign * vPerp.y * YK_C,
  };
  function yokeAngleAt(a) {
    // The arm is SHORTER than the pivot's offset to the stem line by
    // design (YOKE_ARM's constraint: the prongs are posts that must never
    // stand ON the line). `a` is the prong centre's along-stem station from
    // the yoke's mid — the law's OUTPUT (`yokeClutchAt`) — and the prong's
    // perpendicular height follows as YK_C − √(arm² − a²), toward the stem.
    const drop = Math.sqrt(Math.max(0, YOKE_ARM * YOKE_ARM - a * a));
    const tx = yokePivot.x + uWind.x * a - sideSign * vPerp.x * drop;
    const ty = yokePivot.y + uWind.y * a - sideSign * vPerp.y * drop;
    return Math.atan2(ty - yokePivot.y, tx - yokePivot.x) - Math.PI / 2;
  }

  // Plate radius: tightest circle (plus a rim margin) that contains each part's
  // own outline — arbor distance plus that part's radius, not a blanket maximum.
  // THE STATION TERM. Each station's own metal must stand inside the plate's edge by the one margin: its arbor's distance
  // plus the swept radius main.js measures off the built part (vertex max, so screws and bevel corners count), plus
  // CLEAR_MARGIN. The old term was the station's OUTLINE (a pitch radius, the balance's balanceR × 1.35 "+ cock", the fork's
  // bare 4) plus PLATE_RIM_MARGIN's 5 u, neither of them derived; measured on ?alarm=0&stemaz=135 it charged the balance
  // 38.159 against 33.60 of metal (its cock slab). The cock does not need the term to carry it: its seat search
  // (main.js, the balance cock's scan) holds the slab and both leg pads CLEAR_MARGIN inside plateR and warns when no
  // bearing does, and every other plate-seated part (the drum, the pillars' rim land, the stem bushing) is held by its
  // own bound. PLATE_RIM_MARGIN keeps its other duties (the form rectangle, the pillars' land, the case fits).
  // Where the keyless floors below bind (every validated build), plateR is unchanged to the bit.
  let plateR;
  if (reach) {
    plateR = 0;
    for (const key in P) plateR = Math.max(plateR, Math.hypot(P[key].x, P[key].y) + (reach[key] ?? 0));
    plateR += CLEAR_MARGIN;
  } else {
    plateR = 20;
    for (const key in P) {
      plateR = Math.max(plateR, Math.hypot(P[key].x, P[key].y) + (outline[key] || 0));
    }
    plateR += PLATE_RIM_MARGIN;
  }
  // Keyless floor: the plate must reach 1 unit past the setting wheel and
  // past the folded minute wheel (with the compact tornado train, this floor
  // — not the train extent — is what sizes the plate).
  plateR = Math.max(
    plateR,
    swDist + settingWheelR + 1,
    Math.hypot(swDist, mwFoldD) + minuteWheelR + 1,
    // …and past the STEM BUSHING's foot, which TODO 136 made the outermost
    // member: the bushing is pushed out by the stem's groove at full pull
    // (main.js's bushDist, second branch) and its far face stands one foot-half
    // beyond that. Main asserts the foot stands ON the plate; before this term
    // it stood exactly on the rim.
    pinDist + CROWN_PULL_DIST + GROOVE_OUTER
      + CLEAR_MARGIN + STEM_BUSH_FOOT_HALF + STEM_BUSH_FOOT_HALF,
  );

  // §307 — THE FORM RECTANGLE, derived beside plateR from the SAME members
  // by the SAME rule: every station's own outline under the rim margin, and
  // the keyless floors at their own reach (the setting wheel and the folded
  // minute wheel each one unit past their rim, the stem bushing's far foot —
  // the three terms plateR's floor takes, as circles at the positions those
  // terms measure from). Axis-aligned in the movement frame, because the
  // dial's 12–6 is the movement's y and a form case's long side is 12–6. It
  // is COMPUTED on every build and READ only under SPEC.caseShape === 'rect',
  // so the round build never touches it (identity bit-exact). Its corner
  // radius is the rim margin itself: a station circle keeps the margin from
  // both walls, so the metal a corner round of that radius removes lies
  // outside every circle by construction — nothing to assert, and nothing
  // typed. Not centred on the hands: the rectangle is the tightest one, and
  // a form calibre's centre need not be its case's.
  // §327 — the drum is NOT a P station (main.js places it after this solve), so the rectangle took no account of it
  // and its metal, the chain coil on its wall, stood outside the box a first form boot cut the plates to. Its circle
  // enters under the same rim margin as every station, at the place main.js puts it (drumDirOf, the one law).
  const drumCircle = drum ? (() => {
    const d = drumDirOf(uWind, vPerp, sideSign, DRUM_AZ_DEG);
    return [{ x: P.barrel.x + d.x * drum.dist, y: P.barrel.y + d.y * drum.dist, r: drum.r, rim: PLATE_RIM_MARGIN }];
  })() : [];
  const formPlate = formRect([
    ...drumCircle,
    ...Object.keys(P).map((key) => ({ x: P[key].x, y: P[key].y, r: outline[key] || 0, rim: PLATE_RIM_MARGIN })),
    { x: uWind.x * swDist, y: uWind.y * swDist, r: settingWheelR + 1, rim: 0 },
    { x: minuteArborXY.x, y: minuteArborXY.y, r: minuteWheelR + 1, rim: 0 },
    { x: uWind.x * (pinDist + CROWN_PULL_DIST + GROOVE_OUTER + CLEAR_MARGIN + STEM_BUSH_FOOT_HALF + STEM_BUSH_FOOT_HALF),
      y: uWind.y * (pinDist + CROWN_PULL_DIST + GROOVE_OUTER + CLEAR_MARGIN + STEM_BUSH_FOOT_HALF + STEM_BUSH_FOOT_HALF), r: 0, rim: 0 },
  ]);

  // --- Dial-side locals the plate radius fixes (moved from the dial build,
  // §13 step 3b — one source; ALARM_CD's plate-bore hoist reads these too) ---
  //
  // §125 step 2 — THE DIAL IS MADE TO THE MOVEMENT'S DIAMETER. The 0.92 that
  // sat here was the one line in this block with no constraint beside it
  // (§86's class — 1.301 mm of bare plate all round that nothing claimed).
  // The derivation is the horological convention itself: a dial is made to
  // the movement's diameter and seats on its full plate face; the CASE, not
  // the plate's rim, covers the join (§3 owns the case, and this radius
  // deliberately never goes proud of the plate so it does not wait on one).
  // The ceilings §125 measured, recorded here so nobody re-sweeps for them:
  //   42.25   the ask's own — 2·subDialR + SUBDIAL_INBOARD_CLEAR at the
  //           largest station the movement holds still for (22.90; the
  //           plate is flat through it and grows at 22.95)
  //   42.9229 THIS — plateR; covers stations to 23.24, past anything the
  //           train will hold still for, so the face stops being the bound
  //   43.55   2·d4max − SUBDIAL_INBOARD_CLEAR, the two-bar closure — needs
  //           the plate to grow first, and stands 0.24 mm proud: a case
  //           question, refused here by construction
  //   44.273  the metal — the alarm crown at 44.423, at CLEAR_MARGIN
  //           (measured; the §125 boot assert in main.js keeps it honest)
  // §125 step 3 — and the radius is a SPEC DIMENSION (?dialr=): every number
  // §125 measured on a grown face had to come off a patched tree, because
  // the one dimension the ask was about was the one no URL could carry.
  // Bounds warned below, after the wells exist; null = plateR, bit-exact.
  const dialRadius = dialR !== null ? dialR : plateR;
  // Small seconds live ON the fourth wheel's axis — dial-local coordinates
  // mirror world x through the dialFace Y-flip. (Declared before the reserve
  // station since §125, which anchors the reserve TO it.)
  const SECONDS_LOCAL = { x: -(P.fourth.x - P.dial.x), y: P.fourth.y - P.dial.y };
  // Sub-dial positions in dial-local coordinates (+y = 12 o'clock; the
  // dialFace Y-flip makes these read correctly from the front). The station
  // sits at 12, much closer to the barrel's dial-side projection than the
  // old 6-o'clock spot, so the reserve reduction train spans a short run.
  // §94 tier C — the station is a SPEC DIMENSION: a spec'd radius replaces
  // the derived default outright, and identity stays bit-exact because
  // identity passes nothing (d4's null rule, one solver down).
  // §125 Tier B — the default is the reserve's OWN design station,
  // RESERVE_STATION_R (see its derivation at the constant). Tier A briefly
  // had it MIRROR the seconds station — the right law while the two wells
  // shared one radius — but Tier B split the wells (the seconds took the
  // whole plate-flat ceiling; the reserve kept its proven-readable size),
  // and a mirror would have dragged the reserve to 22.9 and ballooned its
  // well with it. The literal IS the mirror's landing at the old D4, so
  // nothing on the reserve side moved when the law changed.
  const reserveStationR = rsvR !== null ? rsvR : RESERVE_STATION_R;
  // §308 L4 option A — the station is POLAR: (reserveStationR, rsvAzRad) in
  // dial-clock terms, so dial-local x = r·sin az (+x is 3 o'clock as the face
  // is read) and y = r·cos az. Absent, the original expression, bit-exact.
  // Every consumer that wants the station's DISTANCE reads reserveStationR;
  // RESERVE_LOCAL.y is a distance only on the 12 o'clock axis.
  const RESERVE_LOCAL = rsvAzRad === null ? { x: 0, y: reserveStationR }
    : { x: reserveStationR * Math.sin(rsvAzRad), y: reserveStationR * Math.cos(rsvAzRad) };
  // §94 tier B — THE ALARM CORNER'S OWN RADIUS. Until this tier it did not
  // exist: main.js defined ALARM_CD as a read of RESERVE_LOCAL.y, which made
  // "the reserve indicator happens to sit there" the radius of the entire
  // alarm module — never the constraint that sizes the ALARM corner. What
  // actually bounds it, each asserted where it lives in main.js:
  //   · CEILING — the setting dogleg's two-circle solve has no intersection
  //     past ≈ 19.9 (the i1 → arbor run outgrows the chain's reach; the
  //     route solve returns null and boot says so);
  //   · the winding chain's climb→barrel span grows ~1:1 with the corner —
  //     the idler now DERIVES from the span (measured before it did: corner
  //     16.0 left i1⇄i2 at 15.408 against a 15.300 pitch sum, a chain that
  //     silently did not mesh), and its plate ceiling is asserted;
  //   · the stem must reach the case rim with positive length
  //     (alarmStemLen = plateR + 2.2 − corner).
  // Default: ALARM_CORNER_R (§125 step 1) — the §74-proven station as its
  // own design dimension, bit-equal to the dialRadius·0.39 the default used
  // to read at the shipped face. The old expression was §98's finding made
  // live twice over: a grown MOVEMENT dragged the setting cluster outward
  // into fixed-radius neighbours (§76 measured every remaining balance wall
  // down to that), and a grown DIAL did the same with the movement untouched
  // (§125 measured −0.57 at f = 1.0, i2 vs the winding climb, against a
  // clean travel of under 0.37). The corner's constraint is the clutch, so
  // its default no longer reads the face; ?alarmr= (§98) still overrides.
  const alarmCornerR = alarmR !== null ? alarmR : ALARM_CORNER_R;
  // The one bound THIS solver owns for a spec'd corner: the stem must
  // reach the case rim with positive length (alarmStemLen = plateR + 2.2
  // − corner in main.js). The interior bounds live with their own
  // instruments — the dogleg's two-circle solve goes route-null past
  // ≈ 19.9 and says so, and the winding chain's idler derives from the
  // span with its plate ceiling asserted — so this warn brackets only
  // what they cannot see.
  if (alarmR !== null && !(alarmR > 0 && alarmR < plateR + 2.2))
    warn(`alarm corner radius ${alarmR.toFixed(2)} is outside (0, ${(plateR + 2.2).toFixed(2)}) — `
      + `past the ceiling the stem has no length inside the case rim; the build proceeds and its own `
      + `asserts judge the interior`);
  // Sub-dial radius — as large as the face allows while staying balanced:
  // one shared radius for both wells (their pivots are fixed on their
  // arbors, so only the radius can grow), capped by the clearance the
  // central hands' boss needs around the dial centre. This lands ≈ 0.30 of
  // the dial radius (up from 0.2); the bigger wells swallow the XI/I and
  // V/VII numerals symmetrically, leaving II–IIII and VIII–X.
  // The INBOARD ceiling — what the wells' rings must clear on their way
  // toward the dial centre. It has moved once, and the move is the point:
  //
  // §25 C set it to −5.2 against the central SETTING WHEEL: the well WALLS
  // descended through the gear lane (z −7.0..−6.5), so the ring had to clear
  // the wheel's tip 4.83 + 0.2 (wall) + 0.15 (margin) ≈ 5.18. (The −4.5
  // before it had the wall passing straight through the wheel's teeth, masked
  // in the sweep by the wheel⇄Dial EXPECTED blanket.)
  //
  // TODO 26 ended that geometry. The dial is a plate and the pockets are
  // machined INSIDE its own thickness, so the rings no longer reach the
  // setting lane at all — `wellsInLane` is false and the §25 C assert is
  // dormant. Its form is kept, not deleted: move the dial's stratum or the
  // setting lane back into contact and it wakes up and binds again.
  //
  // What bounds the wells inboard NOW is the dial's own CENTRE BORE, which
  // carries the co-axial hand stack (cannon → hour tube → §25 C alarm tube):
  // centerBoreR = ALARM_TUBE_OUTER + 0.2 = 3.20, plus the same wall and
  // margin the old form used. Measured before this changed: the pockets
  // overlapped that bore from factor 1.196 and the build said NOTHING — the
  // triangulator quietly dropped the overlap while boot, support, clearances
  // and inspection all stayed green (TODO 33, whose assert now enforces this
  // line rather than leaving it to a comment).
  //
  //   wellR ≤ 15.401 − (3.20 + 0.2 + 0.15) = 11.85
  //
  // §97 — THE RADIUS IS A SPEC DIMENSION, and the finish knob is retired
  // (one quantity, one control; §23's factor was the right description of
  // a finish knob and the wrong tier for a movement dimension — a spec
  // must be reproducible from its URL, and the solver could never be
  // asked about a factor that reached it as a module import). The ceiling
  // is TODO 33's, split out by name; the value is the spec'd radius held
  // between the derived FLOOR and that ceiling, falling back WITH a warn
  // rather than building a well that breaches either bore. Identity is
  // bit-exact by construction: the retired factor was 1.0, and
  // multiplication by 1.0 is exact in IEEE-754.
  // §125 Tier B — THE WELLS SPLIT. §97's one shared radius was the right
  // law while the two stations were one number; Tier B parted them (the
  // seconds at the plate-flat ceiling, the reserve at its proven-readable
  // size), and a shared radius would have forced the min on both — the big
  // well could never exist. The law that survives is the one both wells
  // already obeyed: a well GROWS FROM THE CENTRE — its inner edge sits on
  // the centre keep-out, so per well
  //
  //     wellR_i = station_i − SUBDIAL_INBOARD_CLEAR
  //
  // (TODO 33's ceiling, per station). ?subdialr= (§97) now pins the SECONDS
  // well — the one with room to be asked about — held between SUBDIAL_FLOOR
  // and its own ceiling exactly as before. The reserve well is deliberately
  // NOT a knob: its size IS the reserve station's derivation (the readable
  // well pins the station — see RESERVE_STATION_R), so it follows ?rsvr=
  // and nothing else.
  // §125 margins tweak (owner, 2026-08-20) — A WELL YIELDS THE PRINTED
  // FURNITURE ITS FACE RUNS UNDER: its recess edge (the ring wall) stops
  // one CLEAR_MARGIN short of the furniture's inner radius. Each well
  // declares WHICH furniture binds it, because that is a design decision,
  // not geometry: the RESERVE yields the hour-marker band (the owner's
  // ask — at the ceiling law its ring clipped XI/XII/I), while the SECONDS
  // deliberately keeps the markers' sacrifice (the regulator look Tier B
  // chose) and yields only the RAILROAD — which also opens the visible
  // gap between its ring and the dial centre the owner asked for (inner
  // edge 3.55 → ~11.8, since the well no longer grows from the keep-out).
  // The centre-bore ceiling (TODO 33) remains the hard cap on both.
  // THE PRINT FOLLOWS THE CASE (the free case only, when the caller passes `secondsFloor`): the round print — its marker
  // band and railroad, and with them the hands main.js cuts to them — is scaled down from the plate's round face until
  // the seconds well, which grows to the railroad's inner rail less the ring wall and margin (the ceiling below), stands
  // at `secondsFloor`, the smallest seconds face whose figures and caption read at their acuity floors
  // (geometry.js secondsFaceFloorMm). The case is the quantity being minimised and every printed size here is a
  // function of it, so the print takes the smallest scale its most demanding sub-dial reads at, never larger than
  // the round face (a scale over 1 would grow the case to suit the print). 1 exactly on every other build.
  const printScale = printFrame && printFrame.secondsFloor != null
    ? Math.min(1, (-SECONDS_LOCAL.y + printFrame.secondsFloor + DIAL_WALL_HALF + CLEAR_MARGIN) / (dialRadius * printFrame.railInnerF))
    : 1;
  const markerInnerR = printFrame ? dialRadius * printFrame.markerInnerF * printScale : Infinity;
  const railInnerR = printFrame ? dialRadius * printFrame.railInnerF * printScale : Infinity;
  const secondsWellCeil = Math.min(
    -SECONDS_LOCAL.y - SUBDIAL_INBOARD_CLEAR,
    railInnerR - DIAL_WALL_HALF - CLEAR_MARGIN - -SECONDS_LOCAL.y,
  );
  let secondsWellR = subDialRadius !== null ? subDialRadius : secondsWellCeil;
  if (subDialRadius !== null && subDialRadius > secondsWellCeil) {
    warn(`seconds well radius ${subDialRadius.toFixed(2)} is over the derived ceiling ${secondsWellCeil.toFixed(2)} `
      + `(the tighter of the centre-bore keep-out and the railroad's inner rail less the ring wall and margin) — `
      + `keeping the ceiling; a larger well breaches a bore or buries the track`);
    secondsWellR = secondsWellCeil;
  }
  if (subDialRadius !== null && subDialRadius < SUBDIAL_FLOOR) {
    warn(`seconds well radius ${subDialRadius.toFixed(2)} is under the derived floor ${SUBDIAL_FLOOR.toFixed(2)} `
      + `(the pocket's own bore + wall + margin) — keeping the floor; a smaller well cannot carry `
      + `its centre bore's wall`);
    secondsWellR = SUBDIAL_FLOOR;
  }
  // §308 L4 option A — TWO WELL LAWS, one per side of the printed chapter. A
  // station INSIDE it (every station before this key, and the default) takes
  // the law above: the well grows from the centre keep-out and yields the
  // marker band. A station OUTSIDE the railway track — a form dial's corner,
  // free face the round chapter never reaches — takes the mirror of it: the
  // well grows from the track's OUTER rail (the ring wall one CLEAR_MARGIN off
  // it, §125's furniture rule from the other side) and is held inside the
  // dial's own outline by the same wall and margin (faceInset; the round face
  // when the caller has no outline). Which law a station takes is the window:
  // past the chapter window's outer end the chapter law has no well left
  // (it is under SUBDIAL_FLOOR there by the window's own construction).
  const railOuterR = printFrame && printFrame.railOuterF !== undefined ? dialRadius * printFrame.railOuterF : null;
  const chapterWindowMax = Math.min((dialRadius + SUBDIAL_INBOARD_CLEAR) / 2,
    markerInnerR - DIAL_WALL_HALF - CLEAR_MARGIN - SUBDIAL_FLOOR);
  const outsideChapter = rsvR !== null && rsvR > chapterWindowMax && railOuterR !== null;
  // §308 L4 option B — THE SECTOR WELL. A station outside the chapter whose
  // hand sweeps less than a turn (the caller passes `rsvSector` only under a
  // spec'd sweep) is cut as the FAN the hand and its print need, not a disc:
  // apex at the pivot, opening toward the dial centre (the fan law, option A),
  // its half-angle and its hub land read off what is printed on it at the
  // radius being tried (`rsvSector.extentAt(r)` — the caller owns the print's
  // laws). The radius is the largest at which (a) the fan's arc stays the
  // ring wall and the margin off the track's outer rail — exact on the mid
  // line, where the arc comes nearest the centre — and (b) every point of the
  // cut loop stands the wall and the margin inside the dial's outline. (b) is
  // monotone in r for a fan whose angles do not shrink faster than it grows,
  // which a print sized by acuity does not, so a bisection finds it.
  const reserveWellLaw = outsideChapter ? (rsvSector ? 'sector' : 'track') : 'chapter';
  let reserveSector = null;
  if (reserveWellLaw === 'sector') {
    const midRad = Math.atan2(-RESERVE_LOCAL.y, -RESERVE_LOCAL.x);
    const rRail = reserveStationR - (railOuterR + DIAL_WALL_HALF + CLEAR_MARGIN);
    const need = DIAL_WALL_HALF + CLEAR_MARGIN;
    const loopAt = (r) => { const e = rsvSector.extentAt(r);
      return { e, loop: reserveSectorLoop(RESERVE_LOCAL.x, RESERVE_LOCAL.y, r, e.hubR, midRad, e.halfRad, 96) }; };
    // (c) the HAND it carries is movement metal the case's fit counts (its
    // tip, its edge and its tail, swept over the sweep and the tail's own
    // arc), so it stands the fit's own rim margin inside the outline
    // (`rsvSector.rimMargin`) — the well may run closer than its hand, never
    // the hand closer than the case allows any metal.
    const handFits = (e) => {
      if (!e.hand || !(rsvSector.rimMargin > 0)) return true;
      const { len, halfW, tail, sweepRad } = e.hand;
      const tipR = Math.hypot(len, halfW), tailR = Math.hypot(tail, halfW);
      const half = sweepRad / 2 + Math.atan2(halfW, len);
      for (let i = 0; i <= 48; i++) {
        const a = midRad - half + (i / 48) * 2 * half;
        if (faceInset(RESERVE_LOCAL.x + tipR * Math.cos(a), RESERVE_LOCAL.y + tipR * Math.sin(a)) < rsvSector.rimMargin) return false;
      }
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * 2 * Math.PI;
        if (faceInset(RESERVE_LOCAL.x + tailR * Math.cos(a), RESERVE_LOCAL.y + tailR * Math.sin(a)) < rsvSector.rimMargin) return false;
      }
      return true;
    };
    const fits = (r) => { if (!faceInset) return true; const { e, loop } = loopAt(r); return loop.every(([x, y]) => faceInset(x, y) >= need) && handFits(e); };
    let lo = SUBDIAL_FLOOR, hi = rRail;
    if (!(hi > lo)) hi = lo;
    else if (!fits(hi)) {
      if (!fits(lo)) hi = lo;
      else { for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; } hi = lo; }
    }
    const { e } = loopAt(hi);
    reserveSector = { r: hi, midRad, halfRad: e.halfRad, hubR: e.hubR, rRail, fitsOutline: fits(hi), binds: hi < rRail - 1e-6 ? 'outline' : 'track', extent: e,
      handInset: faceInset && e.hand ? Math.min(...Array.from({ length: 49 }, (_, i) => { const half = e.hand.sweepRad / 2; const a = midRad - half + (i / 48) * 2 * half;
        return faceInset(RESERVE_LOCAL.x + e.hand.len * Math.cos(a), RESERVE_LOCAL.y + e.hand.len * Math.sin(a)); })) : null };
    if (!reserveSector.fitsOutline)
      warn(`the reserve sector well cannot stand inside the dial's outline at any radius over the floor ${SUBDIAL_FLOOR.toFixed(2)} — `
        + `its hub land ${e.hubR.toFixed(2)} at (${RESERVE_LOCAL.x.toFixed(2)}, ${RESERVE_LOCAL.y.toFixed(2)}) is past the wall and margin; move the station in`);
  }
  const reserveWellR = reserveWellLaw === 'sector' ? reserveSector.r : reserveWellLaw === 'chapter' ? Math.min(
    reserveStationR - SUBDIAL_INBOARD_CLEAR,
    markerInnerR - DIAL_WALL_HALF - CLEAR_MARGIN - reserveStationR,
  ) : Math.min(
    reserveStationR - (railOuterR + DIAL_WALL_HALF + CLEAR_MARGIN),
    (faceInset ? faceInset(RESERVE_LOCAL.x, RESERVE_LOCAL.y) : dialRadius - reserveStationR) - DIAL_WALL_HALF - CLEAR_MARGIN,
  );
  // §94 tier A — THE WELLS MUST HAVE A RADIUS AT ALL, which nothing checked
  // while both stations were literals comfortably outside the ceiling. Make
  // a station a spec key and the inboard end of its range walks it straight
  // through SUBDIAL_INBOARD_CLEAR: at d4 2 the seconds ceiling comes out at
  // −1.55 and the dial built a well with a NEGATIVE radius in silence. The
  // centre-bore assert next door cannot see it — it measures the ring's
  // inner edge, which a negative radius pushes back OUTSIDE the bore, so a
  // nonsense well reads as a compliant one. (A spec'd radius under a
  // NEGATIVE ceiling still falls back to the ceiling above — the station
  // question outranks the radius question, and these warns name it, one per
  // well now that each station is its own question.)
  if (secondsWellR <= 0)
    warn(`the seconds well has no radius: ${secondsWellR.toFixed(2)} — its station sits `
      + `${(-SECONDS_LOCAL.y).toFixed(2)} from the dial centre, inside the `
      + `${SUBDIAL_INBOARD_CLEAR.toFixed(2)} the centre bore, its wall and the margin need`);
  if (reserveWellR <= 0)
    warn(`the reserve well has no radius: ${reserveWellR.toFixed(2)} — its station sits `
      + `${reserveStationR.toFixed(2)} from the dial centre, inside the `
      + `${SUBDIAL_INBOARD_CLEAR.toFixed(2)} the centre bore, its wall and the margin need`);

  // §125 step 3 — the spec'd dial's own bounds, findings 3 and 4. INBOARD:
  // the wells' outer edge — shrink the face inside it and a well's ring runs
  // off the dial it is cut into. OUTBOARD: the measured metal — the alarm
  // crown's nearest vertex at 44.423 (§125, shipped tree), at CLEAR_MARGIN;
  // a parse-time bracket only, since the crown is not this solver's to
  // measure — the §125 boot assert in main.js reads the actual rim against
  // the actual metal and is the live guard. Warn, never clamp (d4's rule):
  // the build proceeds and the battery judges it.
  if (dialR !== null) {
    const wellsEdge = Math.max(reserveStationR + reserveWellR, -SECONDS_LOCAL.y + secondsWellR);
    const metalCeiling = 44.423 - CLEAR_MARGIN;
    if (!(dialR >= wellsEdge && dialR <= metalCeiling))
      warn(`dial radius ${dialR.toFixed(2)} is outside [${wellsEdge.toFixed(2)}, ${metalCeiling.toFixed(2)}] — `
        + `inside the wells' outer edge their rings run off the face; past the ceiling the rim reaches `
        + `the alarm crown's measured metal. The build proceeds; the boot assert and battery judge it`);
  }

  // §94 tier C — THE RESERVE STATION'S WINDOW, derived where the radii are
  // (d4Window's precedent). INBOARD: the well must have a radius at all —
  // the station against SUBDIAL_INBOARD_CLEAR (the warn above is the
  // backstop; TODO 33's centre-bore assert fires per-station in main.js).
  // OUTBOARD: the well's outer edge against the dial face. §125 Tier B
  // collapsed what used to be a two-branch bound: the reserve well now
  // follows ITS OWN station (well = station − clear, never the seconds
  // min and never §97's key), so the edge is 2·station − clear and the
  // bound is one closed form,
  //
  //     station ≤ (dialRadius + SUBDIAL_INBOARD_CLEAR) / 2
  //
  // Deliberately NOT here: the ≈19.9 dogleg ceiling, which has been the
  // ALARM corner's own dimension since §94 tier B. The reduction train
  // adds its own inward floor — the span-solved module goes below tooth
  // stock long before the well degenerates — asserted beside rsvModule1
  // in main.js; the reconfigure handle composes both.
  // §125 margins tweak — the outer bound tightens with the furniture: past
  // (markerInner − wall − margin − FLOOR) the marker-bounded well is under
  // its own floor; the face bound stays for the no-furniture callers.
  const rsvrWindow = {
    min: SUBDIAL_INBOARD_CLEAR,
    max: chapterWindowMax,
  };
  // §308 L4 option A — a TRACK-law station has its own window, read off the
  // well it got rather than restated: it exists while that well holds the
  // floor (its pocket's bore + wall + margin); under it the station is too
  // close to the track or too near the outline's edge.
  if (reserveWellLaw === 'track' || reserveWellLaw === 'sector') {
    if (!(reserveWellR >= SUBDIAL_FLOOR))
      warn(`reserve station ${rsvR.toFixed(2)} stands outside the chapter, but its well outside the railway track is `
        + `${reserveWellR.toFixed(2)}, under the floor ${SUBDIAL_FLOOR.toFixed(2)} — the track's outer rail at `
        + `${railOuterR.toFixed(2)} and the dial's outline leave it no pocket. The build proceeds; the battery judges it`);
  } else if (rsvR !== null && !(rsvR > rsvrWindow.min && rsvR <= rsvrWindow.max))
    warn(`reserve station ${rsvR.toFixed(2)} is outside its window (${rsvrWindow.min.toFixed(2)}, `
      + `${rsvrWindow.max.toFixed(2)}] — at or inside the bore keep-out the well has no radius; past the `
      + `ceiling its ring runs off the ${dialRadius.toFixed(2)} face. The build proceeds; the battery judges it`);

  // §308 L4 option A — THE TWO WELLS ARE TWO POCKETS IN ONE PLATE, which
  // nothing had to check while both stations sat on the one 12–6 axis. With
  // an azimuth the reserve can walk round onto the seconds: their rings must
  // stay apart by both walls and the one margin (TODO 33's web, between wells).
  {
    const web = Math.hypot(RESERVE_LOCAL.x - SECONDS_LOCAL.x, RESERVE_LOCAL.y - SECONDS_LOCAL.y)
      - reserveWellR - secondsWellR - 2 * DIAL_WALL_HALF;
    if (web < CLEAR_MARGIN)
      warn(`the reserve and seconds wells overlap: their rings stand ${web.toFixed(2)} apart, need ${CLEAR_MARGIN} `
        + `(reserve r ${reserveWellR.toFixed(2)} at (${RESERVE_LOCAL.x.toFixed(2)}, ${RESERVE_LOCAL.y.toFixed(2)}), `
        + `seconds r ${secondsWellR.toFixed(2)} at (${SECONDS_LOCAL.x.toFixed(2)}, ${SECONDS_LOCAL.y.toFixed(2)})) — the build proceeds; the battery judges it`);
  }

  return {
    barrelDist, uWind, stemAngle, vPerp, sideSign,
    ratchetR, crownWheelR, windPinionR, settingWheelR, minuteWheelR, windSpurR,
    cwDist, pinDist, pinOutDist, clutchHomeDist, swDist, mwFoldD, minuteArborXY, windIdler,
    settingLeverPivot, settingLeverAngleAt, tailPostWorldAt, postEng, postRel,
    kwPostBow, yokePivot, yokeAngleAt, slMidAlong, canonToWorld,
    plateR, dialRadius, RESERVE_LOCAL, SECONDS_LOCAL, reserveWellR, secondsWellR, secondsWellCeil, alarmCornerR, rsvrWindow,
    printScale,   // the print-follows-case scale on the round print (1 unless the free case passed secondsFloor)
    reserveStationR, reserveWellLaw, railOuterR, // §308 L4 option A
    reserveSector, // §308 L4 option B — the fan well's derivation (null unless the law is 'sector')
    formPlate, // §307 — the form rectangle (read only under ?case=rect)
  };
}

// ---------------------------------------------------------------------------
// STOP WORK (hacking) — the SOLVE, pure (§85 step A).
//
// Everything from the bearing scan to the hack rod's elbow used to be
// module-scope IIFEs in main.js reading module-scope constants, so nothing
// outside the build could ask the one question reconfigure mode needs to
// ask: where would this linkage STAND if the balance were somewhere else?
// It is the solveLayout / solveKeyless pattern, for the same reason — the
// same measured inputs with a candidate layout ARE the check, and there is
// no second model to rot.
//
// main.js's job here is again the MEASUREMENT: the balance's swept radius,
// the plate cut, the obstacle circles the bearing scan avoids and the low
// corridor's own table are all read from the BUILT movement and passed in
// as declared inputs. Warnings are COLLECTED, not printed — boot prints
// them (rule 6), a shadow solve reads them.
// ---------------------------------------------------------------------------
function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

// Shared by both low-plane rods: the reset rod builds its own elbow with
// these against the same corridor table.
export function segCircleClear(p, q, c) {
  const vx = q.x - p.x, vy = q.y - p.y;
  const L2 = vx * vx + vy * vy || 1e-9;
  const t = clamp(((c.x - p.x) * vx + (c.y - p.y) * vy) / L2, 0, 1);
  return Math.hypot(c.x - p.x - t * vx, c.y - p.y - t * vy) - c.r;
}
// The obstacle table is a PARAMETER now rather than a closed-over constant:
// the solver has to be able to score a candidate route against a corridor
// its caller measured.
// The z at which a segment ENTERS a circle it fouls, and the z at which it
// leaves — the rod climbs along its run, so an obstacle standing above the
// corridor only counts where the rod is actually high enough to meet it.
// Returns the highest z the segment reaches INSIDE the circle, or null when
// it never enters. (z is linear along the segment, so the extreme is at one
// end of the inside interval; no sampling.)
function maxZInside(p, q, zp, zq, c) {
  const vx = q.x - p.x, vy = q.y - p.y;
  const fx = p.x - c.x, fy = p.y - c.y;
  const A = vx * vx + vy * vy;
  if (A < 1e-12) return Math.hypot(fx, fy) <= c.r ? Math.max(zp, zq) : null;
  const B = 2 * (fx * vx + fy * vy);
  const C = fx * fx + fy * fy - c.r * c.r;
  const disc = B * B - 4 * A * C;
  if (disc < 0) return null;                       // the line misses the circle
  const s = Math.sqrt(disc);
  const t0 = Math.max(0, (-B - s) / (2 * A));
  const t1 = Math.min(1, (-B + s) / (2 * A));
  if (t0 > t1) return null;                        // the crossing is off the segment
  return Math.max(zp + (zq - zp) * t0, zp + (zq - zp) * t1);
}
// `at` is the obstacle that BOUND the chosen route — the one a fouled run has
// to name. Tracking it changes no arithmetic: Math.min over the same two
// distances, just kept alongside the row that produced it.
//
// §85 step C1 — an obstacle row may declare `zAbove`, the height its body
// begins at. The low corridor's whole design is that the rod passes UNDER the
// great wheel (ROD2_PLANE_Z is derived as GW_UNDER_Z − CLEAR_MARGIN − ROD_R),
// and a flat 2D circle cannot express "under": give the fusee station the
// wheel's real radius unconditionally and the shipped route is forbidden;
// leave the row out, as it was, and the wheel is invisible to the check that
// exists to keep the rod clear of it. The rod does not stay in its plane —
// its far end HANGS from a raised pivot and climbs as the crank swings — so
// the test is per-segment and per-pose: a banded row bites only where the rod
// rises into its body.
export function solveElbow(len, posesAB, obstacles, halfZ = 0, { fStep = 0.05, eStep = 0.2, eMax = 6, plateLimit = Infinity } = {}) {
  // `halfZ` is the link's half-extent in z — the height a banded row (one
  // with `zAbove`) is met at. §234: for the round rod it was the knuckle
  // radius; a flat link's plan half-width rides in the obstacle rows instead
  // (lowRodObstaclesFor takes it), so the two extents are no longer one number.
  // §85 step C3 — WHAT THE SEARCH IS FOR. This scan used to maximise
  // worst-case clearance, and a maximiser with no cost for bending bends as
  // far as it is allowed: the shipped rod sat at f 0.25, e −6.0 — BOTH box
  // corners — holding 13.54 of clearance against a margin that asks for 0.15.
  // That is a dimension set by the search bounds rather than by a constraint,
  // §35's defect in miniature, and widening the box only moved it to the new
  // corner (e −16.0, a dogleg on a 58.7 rod).
  //
  // A rod is straight unless something makes it bend. So the objective is the
  // LEAST bend that clears the corridor by the margin the obstacle radii
  // already carry, and the bound may then be generous without buying absurd
  // geometry — extra range is only ever spent when a smaller bend cannot
  // thread. If nothing clears, the most-clearance route is still returned so
  // the caller can report how badly (C1's named warning, C2's scan).
  let best = null;                                   // least-bent route that clears
  let fallback = { clear: -Infinity, f: 0.5, e: 0, at: null };
  // A COARSE probe is a strict SUBSET of the fine grid (0.25 + k·0.25 and
  // ±k·1 both land on fine gridpoints), so a route the probe can find the
  // fine solve can only match or beat — which is what lets §85 C2 use it as
  // a feasibility test without lying to the scan.
  for (let f = 0.25; f <= 0.751; f += fStep) {
    for (let e = -eMax; e <= eMax + 0.01; e += eStep) {
      let worst = Infinity, worstAt = null;
      for (const { a, b, za = 0, zb = 0 } of posesAB) {
        const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
        // Lateral unit = the chord's RIGHT-perp — the direction the mesh's
        // local +X maps to under the placement rotation (atan2 − π/2).
        const ux = dx / L, uy = dy / L, nx = uy, ny = -ux;
        const E = { x: a.x + ux * L * f + nx * e, y: a.y + uy * L * f + ny * e };
        // The bend is a real knuckle on a real plate: it has to BE somewhere.
        // With C3's least-bend objective the search bound no longer sets the
        // geometry, so the bound may be generous and this is what actually
        // limits it — the physical constraint instead of the magic number.
        if (Math.hypot(E.x, E.y) > plateLimit) { worst = -Infinity; break; }
        const zE = za + (zb - za) * f;   // z runs with the bend, not around it
        for (const o of obstacles) {
          let d;
          if (o.zAbove === undefined) {
            d = Math.min(segCircleClear(a, E, o), segCircleClear(E, b, o));
          } else {
            // Each half is judged on its own height: the post half runs low
            // and under the wheel, the crank half is the one that climbs.
            const z1 = maxZInside(a, E, za, zE, o), z2 = maxZInside(E, b, zE, zb, o);
            const d1 = z1 !== null && z1 + halfZ >= o.zAbove ? segCircleClear(a, E, o) : Infinity;
            const d2 = z2 !== null && z2 + halfZ >= o.zAbove ? segCircleClear(E, b, o) : Infinity;
            d = Math.min(d1, d2);
          }
          if (d < worst) { worst = d; worstAt = o; }
        }
      }
      if (worst >= 0) {
        const bend = Math.abs(e);
        // Least bend; among equally bent routes, the one with more air.
        if (!best || bend < best.bend - 1e-9 || (bend <= best.bend + 1e-9 && worst > best.clear)) {
          best = { clear: worst, f, e, at: worstAt, bend };
        }
      }
      if (worst > fallback.clear) fallback = { clear: worst, f, e, at: worstAt };
    }
  }
  const chosen = best || fallback;
  // §86 instrument A — did the FENCE decide, or the field? A winner sitting on
  // its own search bound means the scan ran out of room rather than finding an
  // optimum, and the value is the bound wearing an answer's clothes. Reported,
  // never warned: a value legitimately at a limit is common (a floor is a
  // constraint doing its job), so the row is the product and only a row nobody
  // can explain is debt.
  chosen.atBound = [
    Math.abs(Math.abs(chosen.e) - eMax) < eStep / 2 ? `e at ±${eMax}` : null,
    chosen.f <= 0.25 + fStep / 2 ? 'f at its low bound' : null,
    chosen.f >= 0.75 - fStep / 2 ? 'f at its high bound' : null,
  ].filter(Boolean);
  return chosen;
}

// How far the search may LOOK, not how far the rod may bend — C3's objective
// decides that, and the plate decides what is reachable. Generous enough that
// a corridor needing a real detour can be threaded. §125 Tier B raised it
// 16 → 28: the mirrored hack rod's only honest route past the reset hammer's
// measured swing and the fourth arbor's collar is a southern dogleg ~22 of
// lateral deep (measured — at 16 the scan reported "no station about the
// balance can route", best −0.34 at the collar), and C3's least-bend
// objective means the extra range costs nothing anywhere a smaller bend
// threads: the pre-Tier-B build spends 0.8 of it.
//
// §137 Gate A priced what the bound COSTS STRUCTURALLY, so raising it is
// no longer a free geometric move — the arithmetic is at the elbow-rod
// block in main.js (grep `§137 GATE A`). At the loads derived there
// (0.83 mN reset, 0.18 mN hack) a route sitting on this bound bends to
// ≤ 0.6% of its stroke and shortens its calibrated chord by ~2e-5 u, four
// orders inside HAMMER_TAIL_DELTA's tolerances — so the bend is
// defensible at THIS load, not at any load. Re-take that arithmetic
// before raising the bound again, or before either rod is asked to drive
// a detented member.
export const ELBOW_E_MAX = 28;

export function solveStopWork({
  P,                  // solved layout stations (balance, fork, escape, fourth)
  balanceR,           // measured: the balance wheel's own rim radius
  BAL_OUTER_R,        // measured: its swept outer radius (screw heads included)
  postEng, postRel,   // keyless: the setting lever's tail post, engaged / released
  tailPostWorldAt,    // keyless: the post's position across the crown stroke
  plateR,
  TQ_CUT,             // the three-quarter plate's open wedge { aim, phiOpen }
  TQ_TOP_Z,           // the balance cock's height — the mast's case-fit ceiling
  ROD2_PLANE_Z,       // the low rod plane
  linkHalfT,          // §234: the flat link's half-thickness — the height a banded row is met at
  linkHalfW,          // §234: the flat link's body half-width (main.js's LINK_W / 2 — one blank for both links)
  bearingObstaclesAt, // (P) → circles the bearing scan must keep the crank clear of
  obstaclesFor,       // §234: (halfW) → the corridor table the link's elbow is scored against, at that plan half-width
  rubyFlare,          // geometry.js's HACK_RUBY_FLARE
  warn = () => {},
}) {
  const DEG2RAD = Math.PI / 180;
  const corners = [];   // §86 instrument A — values their own search bound chose

  // ---------------------------------------------------------------------------
  // STOP WORK (hacking) — a local stop crank at the balance, driven by a
  // thin LOW hack rod (the corridor under the great wheel — the whole
  // reset/hack linkage lives between the plates now). The crown's motion
  // still has to travel from the keyless corner to the balance — that span
  // is irreducible — but it travels as a thin elbow rod in the low band
  // instead of over the plate. At the balance end the rod drives a SEE-SAW
  // CRANK standing in the plate cut's open wedge: a HANGING tail down to
  // the rod plane, and a pad arm dropped from the raised pivot to reach
  // under the rim, pivoted in a clevis bracket on the base plate about the
  // RADIAL axis (balance-centre → bracket). The hinge axis is forced by the
  // keyless kinematics: releasing the crown moves the tail post AWAY from
  // the crank (measured stroke ≈ 2.9 outward along the rod), so the rigid
  // rod can only PULL the tail toward the post on release. A tangential
  // hinge would turn that pull into the pad camming UP through the rim
  // (any pad reaching inward from a below-pivot arm rises when its tail is
  // pulled — dz/dψ = −x_pad > 0, no placement escapes it); the radial
  // hinge turns the same pull into a TANGENTIAL tail swing, which never
  // moves anything on the crank toward the balance axis (hypot(R, y) ≥ R),
  // and a solved tangential pad offset converts the swing into the pad
  // DROP the release needs. Because the rod is rigid and pinned at both
  // ends, the linkage is positively controlled in both directions: no
  // preload spring needed.
  //
  // The brake itself is unchanged in kind: an UNDERSIDE pad. The rim's side
  // face is not a usable contact — the timing screws' heads sweep proud of
  // the rim across its whole z-band — so the pad must press up from below,
  // on the same screw-standoff annulus as before (derivation kept verbatim).
  const HACK_CLEAR_MARGIN = CLEAR_MARGIN; // one named margin; the solves below bind exactly at it

  // --- Pad ↔ balance geometry, derived from the balance's OWN build
  // constants (slim rim: height 0.55·t, width 0.5·t; screws base 0.24·t,
  // embedded 0.16·t past the rim face — see makeBalanceWheel) so reshaping
  // the balance moves the brake with it.
  // (BAL_T itself is declared with the Z-stack constants — the balance plane
  // derivation needs it first.)
  const HACK_RIM_I = balanceR - BAL_T * 0.5;             // rim's inner radius
  const HACK_SCREW_IN_R = balanceR - BAL_T * 0.16;       // timing screws' inner tips (rimO − screwLen + protrusion)
  // The rim's underside hangs only this far below the screws' deepest sweep
  // (0.275·t rim half-height vs 0.24·t screw base radius) — far less than
  // the margin, so z alone cannot keep the pad clear of the screws:
  // TODO 207 / TODO 242 — the rim's half-height less the screws' head radius,
  // both off balanceWheelDims (they scale together, and floor together)
  const HACK_SCREW_DROP = (() => { const W = balanceWheelDims({ radius: balanceR, thickness: BAL_T, rimF: BAL_RIM_F }); return W.rim.h / 2 - W.screws.r2; })();
  // ...the rest of the separation must come radially. Corner-to-corner:
  // √(standoff² + drop²) = margin ⇒
  const HACK_SCREW_STANDOFF = Math.sqrt(Math.max(0, Math.pow(HACK_CLEAR_MARGIN, 2) - Math.pow(HACK_SCREW_DROP, 2)));
  // Size the ruby's top face to fill exactly the annulus that is both fully
  // ON the rim's underside (≥ rim inner edge — full-face seating, lesson:
  // surface-to-surface) and radially inside the screws' standoff:
  const HACK_PAD_TOP_R = (HACK_SCREW_IN_R - HACK_SCREW_STANDOFF - HACK_RIM_I) / 2;
  const HACK_PAD_R = HACK_PAD_TOP_R / rubyFlare; // pad post / ruby-base radius
  const HACK_CONTACT_R = (HACK_RIM_I + HACK_SCREW_IN_R - HACK_SCREW_STANDOFF) / 2;
  const HACK_CONTACT_Z = L_BALANCE - RIM_H_REF / 2;      // the rim's underside plane (TODO 207: held at the full rim's — the metal comes off the top)
  // Minimum acceptable pad gap below the rim when released — the linkage's
  // actual released drop is DERIVED (the rod's rigid length maps the post's
  // crown travel onto the crank), asserted against this floor below.
  const HACK_DROP_MIN = 0.35;

  // --- Crank geometry. The PAD ARM still sits level at full engagement
  // with its ruby's top face exactly on the contact plane — the engaged
  // pose is the calibration zero — but the arm's plane is a build DATUM
  // now (Z_STOP_PIVOT_LOW below), not the pivot height: the pivot moved up
  // so the tail can hang to the low rod plane, and a drop leg connects the
  // raised pivot hub to the arm.
  const STOP_ARM_T = 0.8;     // pad arm thickness
  const STOP_ARM_W = 0.9;     // pad arm width
  const STOP_PAD_RISE = 0.9;  // arm top face → ruby top face (post 0.5 + ruby 0.4)
  const STOP_TAIL_W = 0.5;    // tail bar section
  const STOP_LEG_W = 0.7;     // drop-leg section (local x): pivot hub → pad-arm plane
  // The drop leg — and with it the pad arm's root — is IN LINE with the tail
  // bar, not stood off beside it. The crank hinges about local X, so every
  // point of it keeps its x for ever: a leg hanging off-axis makes the crank
  // asymmetric about its own swing plane, and then there is no pair of
  // positions where a clevis can straddle it (the old +x leg ran straight
  // through the +x cheek). With the root ON the axis the crank's whole hub
  // band is |x| ≤ STOP_HUB_HALF_X, which is what the cheeks are derived from.
  const STOP_ARM_ROOT_X = 0;
  const STOP_HUB_HALF_X = Math.max(STOP_TAIL_W, STOP_LEG_W) / 2;
  // Bracket axis stand-off from the balance axis. With the RADIAL hinge the
  // crank's tangential swing only ever moves it AWAY from the balance axis,
  // so the binding constraint is the STATIC hardware: the clevis cheeks
  // straddle the crank along that same radial axis and reach
  // STOP_CHEEK_X + STOP_CHEEK_T/2 ≈ 0.82 inward of the pivot, so the
  // allowance must cover that + CLEAR_MARGIN ≈ 0.97; the 2.0 keeps the extra
  // so the pad arm's diagonal run down to the contact annulus stays shallow.
  const STOP_LEAN_ALLOW = 2.0;
  const STOP_PIVOT_R = BAL_OUTER_R + STOP_LEAN_ALLOW;
  // The tail now HANGS: the hack rod runs on the LOW plane (under the
  // great wheel), so the crank's driven arm reaches DOWN from the pivot to
  // the rod. The pivot height is therefore no longer set by the pad-arm
  // stack — it is SIZED FROM THE STROKE: the released crank angle is what
  // the rod's crown travel maps onto the tail's length, and a small-angle
  // crank (real-watch scale) needs the pivot high enough that the hanging
  // tail is long. The rod only couples through the TANGENTIAL component of
  // its run (STOP_TANG_K below), so the pivot-height formula carries that
  // factor — omitting it is exactly how the old solve overshot its target
  // swing. The bracket stands in the plate cut's open wedge, where there
  // is no plate to hide below — its slim post is the one piece of this
  // linkage that still shows above the plate line.
  const STOP_PSI_TARGET = 0.5; // ~29° released swing sizes the tail lever (with K ≈ 0.6 the mast stays near its old height)
  const POST_STROKE = Math.hypot(postEng.x - postRel.x, postEng.y - postRel.y);
  const Z_STOP_PIVOT_LOW = HACK_CONTACT_Z - STOP_PAD_RISE - STOP_ARM_T / 2; // the pad arm's own plane (build datum)

  // --- Bearing: scanned around the plate cut's open-wedge centre (the wedge
  // aims plate-centre → balance and is open to the rim, so the OUTWARD
  // bearing is open air from base plate to sky by construction — the crank's
  // tall tail needs exactly that). The scan walks away from the ideal only
  // far enough to clear the escapement-side hardware, and requires the hack
  // rod's approach to keep a strong component along the crank's tilt plane —
  // TANGENTIAL now (the see-saw only converts motion in its own hinge
  // plane, and the hinge is radial). The released tail sweeps tangentially
  // toward the post, so the whole swept segment is tested, not the pivot
  // point alone.
  // §85 step C2 — the pose maths takes its FRAME as an argument. The build
  // binds the chosen station's frame (stopTailTopAt / stopSolvePsi below);
  // the bearing scan binds a CANDIDATE's, so it can ask the same questions of
  // a station it is only considering. One model, two callers — the same rule
  // step A moved this whole solve into layout.js for.
  const tailTopIn = (fr, psi) => {
    const sw = -fr.tailH * Math.sin(psi); // tangential swing (H < 0)
    return {
      x: fr.pivot.x + fr.tHat.x * sw,
      y: fr.pivot.y + fr.tHat.y * sw,
      z: fr.zPivot + fr.tailH * Math.cos(psi),
    };
  };
  const solvePsiIn = (fr, len, post, prev) => {
    const wx = post.x - fr.pivot.x, wy = post.y - fr.pivot.y, wz = ROD2_PLANE_Z - fr.zPivot;
    const a = -(wx * fr.tHat.x + wy * fr.tHat.y), b = wz;
    const c = (wx * wx + wy * wy + wz * wz + fr.tailH * fr.tailH - len * len)
      / (2 * fr.tailH);
    const m = Math.hypot(a, b) || 1e-9;
    const base = Math.atan2(a, b);
    const off = Math.acos(clamp(c / m, -1, 1));
    const c1 = base - off, c2 = base + off;
    return Math.abs(c1 - prev) <= Math.abs(c2 - prev) ? c1 : c2;
  };
  // A station's whole linkage, derived the way the build derives it: pivot,
  // coupling, the pivot height the stroke buys through that coupling, and the
  // hanging tail it implies.
  const frameAt = (phi) => {
    const rHat = { x: Math.cos(phi), y: Math.sin(phi) };
    const tHat = { x: -rHat.y, y: rHat.x };
    const pivot = {
      x: P.balance.x + rHat.x * STOP_PIVOT_R,
      y: P.balance.y + rHat.y * STOP_PIVOT_R,
    };
    const dx = pivot.x - postEng.x, dy = pivot.y - postEng.y;
    const tangK = (dx * tHat.x + dy * tHat.y) / Math.hypot(dx, dy);
    const zPivot = ROD2_PLANE_Z + POST_STROKE / (Math.abs(tangK) * Math.sin(STOP_PSI_TARGET));
    return { rHat, tHat, pivot, tangK, zPivot, tailH: ROD2_PLANE_Z - zPivot };
  };
  // The ROUTE that station commits the rod to: calibrate the length at the
  // engaged pose, track ψ across the crown stroke, and ask the corridor
  // whether any elbow threads it. Coarse grid — a strict subset of the fine
  // one, so a pass here is a pass there.
  const routeAt = (fr, coarse) => {
    const len = (() => {
      const t = tailTopIn(fr, 0);
      return Math.hypot(postEng.x - t.x, postEng.y - t.y, ROD2_PLANE_Z - t.z);
    })();
    const poses = [];
    let prev = solvePsiIn(fr, len, postRel, 0);
    for (let t = 0; t <= 1.0001; t += 0.125) {
      const post = tailPostWorldAt(t);
      const psi = solvePsiIn(fr, len, post, prev);
      prev = psi;
      const tt = tailTopIn(fr, psi);
      poses.push({ a: post, b: { x: tt.x, y: tt.y }, za: ROD2_PLANE_Z, zb: tt.z });
    }
    const opts = { eMax: ELBOW_E_MAX, plateLimit: plateR - linkHalfW - CLEAR_MARGIN };
    return solveElbow(len, poses, obstaclesFor(linkHalfW), linkHalfT,
      coarse ? { ...opts, fStep: 0.25, eStep: 1 } : opts);
  };
  let STOP_BEARING_FOUND = null;
  const STOP_BEARING = (() => {
    const ideal = Math.atan2(P.balance.y, P.balance.x);
    const obstacles = bearingObstaclesAt(P);
    let best = null, bestAny = null;
    // Scan bound: the plate cut's open wedge (±phiOpen about the same
    // balance-centred aim), less the bracket's own angular half-width —
    // the mast crosses the plate band and must stay in open air. The old
    // ±28° window was leftover conservatism from the tall-mast design and
    // capped the achievable coupling ~0.62.
    const wedgeBound = TQ_CUT.phiOpen / DEG2RAD - Math.atan2(1.65 + HACK_CLEAR_MARGIN, STOP_PIVOT_R) / DEG2RAD;
    for (let d = -Math.floor(wedgeBound); d <= Math.floor(wedgeBound); d += 1) {
      const phi = ideal + d * DEG2RAD;
      const bx = P.balance.x + Math.cos(phi) * STOP_PIVOT_R;
      const by = P.balance.y + Math.sin(phi) * STOP_PIVOT_R;
      const dxp = bx - postEng.x, dyp = by - postEng.y, mp = Math.hypot(dxp, dyp) || 1;
      const tx = -Math.sin(phi), ty = Math.cos(phi);
      const rodK = (dxp * tx + dyp * ty) / mp;
      if (Math.abs(rodK) < 0.6) continue;
      // Released tail-end sweep, tangential, TOWARD the post: first-order
      // stroke/|K|, inflated 25% for the pin's cosine rise (covers ψ0 ≲ 40°).
      const sw = -Math.sign(rodK) * 1.25 * POST_STROKE / Math.abs(rodK);
      const swept = { x: bx + tx * sw, y: by + ty * sw };
      if (Math.hypot(bx, by) > plateR - 2) continue;        // bracket fully on the plate
      if (Math.hypot(swept.x, swept.y) > plateR - 1) continue; // swept tail stays over the plate
      let clr = Infinity;
      for (const o of obstacles)
        clr = Math.min(clr, segCircleClear({ x: bx, y: by }, swept, o) - 2);
      if (clr < HACK_CLEAR_MARGIN) continue;
      // §85 step C2 — AND the rod must be able to GET here. The scan used to
      // choose the station on the crank's own merits and discover the route
      // afterwards, which is how a station whose corridor is impossible could
      // win on coupling alone. Probing the route costs one coarse elbow solve
      // per candidate; the station is a position-space choice, so paying for
      // routability with it is legal where paying with the rod's dimensions
      // would not be.
      const routable = routeAt(frameAt(phi), true).clear >= 0;
      // MAXIMIZE the coupling, with clearance as the constraint it always
      // really was (the old clearance-maximizing score let K sit at its
      // 0.6 gate, inflating the tail lever — and the mast — by ~40%: the
      // pivot height divides by |K|, see Z_STOP_PIVOT). Tiny clearance
      // tiebreak so equal-K bearings still prefer open air.
      const score = Math.abs(rodK) + clr * 0.01;
      if (routable && (!best || score > best.score)) best = { phi, score, d };
      if (!bestAny || score > bestAny.score) bestAny = { phi, score, d };
    }
    // Degrade in ONE step at a time, and say which step was taken. A station
    // that cannot route is still better than the outward ideal, which meets
    // none of the constraints — so an unroutable movement keeps the
    // best-coupled station (what this scan chose before C2) and says the
    // corridor is the thing that failed. That is a LAYOUT finding, not a
    // reason to accept a station nothing was checked against; C4 turns it
    // into a refusal, and C1's elbow warning names the body in the way.
    // §343 — and REPORT which step was taken, so a caller that probes this
    // solve (onHackPin's arm fraction) can tell a chosen station from a fallback.
    STOP_BEARING_FOUND = best ? 'routable' : bestAny ? 'unroutable' : 'none';
    if (!best && bestAny) {
      warn('stop work: no station about the balance can route the hack rod through the low corridor — keeping the best-coupled one');
      best = bestAny;
    }
    if (!best) {
      warn('stop work: no clear bearing about the balance — using the outward ideal');
      best = { phi: ideal };
    }
    // §86 A — the wedge is this scan's fence. A winner at its edge means the
    // plate cut chose the station, not the coupling the scan is scoring for.
    if (best.d !== undefined && Math.abs(Math.abs(best.d) - Math.floor(wedgeBound)) < 0.5)
      corners.push({ what: 'the stop work\'s bearing', value: `${best.d.toFixed(0)}° off the ideal`,
        bound: `the plate cut's wedge, ±${Math.floor(wedgeBound)}°` });
    return best.phi;
  })();
  // The chosen station's frame, from the same derivation every candidate was
  // judged by (§85 C2): pivot, coupling |K| (≥ 0.6 by the scan), the pivot
  // height the stroke buys through that coupling —
  //   |STOP_TAIL_H| · sin(ψ_target) · |K| = POST_STROKE
  // — and the tail that hangs from it (NEGATIVE: down to the rod plane).
  const STOP_FRAME = frameAt(STOP_BEARING);
  const STOP_R_HAT = STOP_FRAME.rHat;
  const STOP_T_HAT = STOP_FRAME.tHat; // hinge plane's horizontal axis
  const STOP_PIVOT = STOP_FRAME.pivot;
  const STOP_TANG_K = STOP_FRAME.tangK;
  const Z_STOP_PIVOT = STOP_FRAME.zPivot;
  const STOP_TAIL_H = STOP_FRAME.tailH;
  // CASE-FIT assert: the mast (pivot + clevis cheeks, top = pivot + 0.85)
  // must not stand above the balance cock's own height — the cock sets the
  // display side's silhouette, and the K-maximizing bearing scan above is
  // what earns this. If it fires, the achieved coupling is printed: the
  // fallback is a dedicated hack-rod pin at reduced radius on the setting
  // lever's tail (stroke scales with r/SL_TAIL).
  const STOP_MAST_TOP = Z_STOP_PIVOT + 0.85;
  if (STOP_MAST_TOP > TQ_TOP_Z)
    warn(`stop work: mast top ${STOP_MAST_TOP.toFixed(2)} above the cock height ${TQ_TOP_Z.toFixed(2)} — achieved |K| = ${Math.abs(STOP_TANG_K).toFixed(3)}, needed ≥ ${(POST_STROKE / ((TQ_TOP_Z - 0.85 - ROD2_PLANE_Z) * Math.sin(STOP_PSI_TARGET))).toFixed(3)}`);

  const PAD_ARM_LOCAL_Z = Z_STOP_PIVOT_LOW - Z_STOP_PIVOT;

  // --- Hack-rod linkage: rigid rod, length CALIBRATED at the engaged pose
  // (crank at ψ = 0, pad tangent to the rim by the z-stack above); the
  // released crank angle then FOLLOWS from the post's crown travel through
  // the rod constraint — derived, not styled — and the released pad drop is
  // asserted against HACK_DROP_MIN. Per-frame the crank angle is solved from
  // the same constraint (a·sinψ + b·cosψ = c, branch nearest the previous
  // frame), mirroring the reset hammer's rod solve; ψ is clamped at 0
  // because the rim itself is the hard stop the pad presses against.
  // Rotation about local X maps (y, z) → (y·cosψ − z·sinψ, y·sinψ + z·cosψ):
  // the tail-end pin swings in the TANGENTIAL-vertical plane.
  function stopTailTopAt(psi) { return tailTopIn(STOP_FRAME, psi); }
  function stopSolvePsi(post, prev) { return solvePsiIn(STOP_FRAME, HACK_ROD_LEN, post, prev); }
  const HACK_ROD_LEN = (() => {
    const t = stopTailTopAt(0);
    return Math.hypot(postEng.x - t.x, postEng.y - t.y, ROD2_PLANE_Z - t.z);
  })();
  const STOP_PSI0 = stopSolvePsi(postRel, 0); // released crank angle (sign follows the post's tangential side)

  // --- Pad placement on the crank, DERIVED. Under the radial hinge the pad
  // moves only in (tangential, vertical): z(ψ) = y·sinψ + z_top·cosψ.
  // The cosine term alone would RAISE a below-pivot pad as |ψ| grows, so
  // the tangential offset PAD_Y is solved from the release constraint. The
  // released pad face TILTS with the crank, so the constraint binds at the
  // face's WORST point — the top-face edge a pad radius toward the swing
  // (y = PAD_Y + r·sign(sinψ0)), not the centre:
  //   drop(ψ0) = −(PAD_Y + r·sgn)·sinψ0 + z_top·(1 − cosψ0) = HACK_DROP_MIN
  const STOP_PAD_TOP_LZ = HACK_CONTACT_Z - Z_STOP_PIVOT; // ruby top face, crank-local (negative)
  const STOP_PAD_Y = (STOP_PAD_TOP_LZ * (1 - Math.cos(STOP_PSI0)) - HACK_DROP_MIN) / Math.sin(STOP_PSI0)
    - HACK_PAD_TOP_R * Math.sign(Math.sin(STOP_PSI0));
  // Radial coordinate: the contact annulus is rotationally symmetric about
  // the balance axis, so the tangential offset just shifts the contact
  // azimuth — the pad's top-face centre stays at the derived radius:
  //   hypot(STOP_PIVOT_R + PAD_X, PAD_Y) = HACK_CONTACT_R
  const STOP_PAD_X = Math.sqrt(Math.max(0, Math.pow(HACK_CONTACT_R, 2) - Math.pow(STOP_PAD_Y, 2))) - STOP_PIVOT_R; // negative: inward
  if (Math.abs(STOP_PAD_Y) >= HACK_CONTACT_R)
    warn(`stop work: pad tangential offset exceeds the contact radius ${STOP_PAD_Y.toFixed(2)}`);

  // Hack rod: elbow link on the low plane, solved exactly like the reset
  // rod's (the endpoints here come from the crank solve; the slight z-slope
  // toward the crank end is carried by the placement quaternion).
  const HACK_ROD_ELBOW = (() => {
    const poses = [];
    let prev = STOP_PSI0;
    for (let t = 0; t <= 1.0001; t += 0.125) {
      const post = tailPostWorldAt(t);
      const psi = stopSolvePsi(post, prev);
      prev = psi;
      const tt = stopTailTopAt(psi);
      // §85 C1 — the pose carries its HEIGHTS as well as its plan: the post
      // end is pinned to the rod plane, the crank end rides the hanging
      // tail's top and climbs with ψ. That climb is the whole reason a flat
      // corridor model could not see the great wheel.
      poses.push({ a: post, b: { x: tt.x, y: tt.y }, za: ROD2_PLANE_Z, zb: tt.z });
    }
    const best = solveElbow(HACK_ROD_LEN, poses, obstaclesFor(linkHalfW), linkHalfT,
      { eMax: ELBOW_E_MAX, plateLimit: plateR - linkHalfW - CLEAR_MARGIN });
    if (best.atBound?.length)
      corners.push({ what: 'the hack rod\'s bend', value: `f ${best.f.toFixed(2)}, e ${best.e.toFixed(1)}`,
        bound: best.atBound.join(' and ') });
    if (best.clear < 0)
      warn(`hack rod elbow: best clearance ${best.clear.toFixed(2)} — the low corridor is fouled${best.at?.what ? ` at ${best.at.what}` : ''}`);
    return best;
  })();

  return {
    // declared spec + pad geometry
    HACK_CLEAR_MARGIN, HACK_RIM_I, HACK_SCREW_IN_R, HACK_SCREW_DROP, HACK_SCREW_STANDOFF,
    HACK_PAD_TOP_R, HACK_PAD_R, HACK_CONTACT_R, HACK_CONTACT_Z, HACK_DROP_MIN,
    STOP_ARM_T, STOP_ARM_W, STOP_PAD_RISE, STOP_TAIL_W, STOP_LEG_W,
    STOP_ARM_ROOT_X, STOP_HUB_HALF_X, STOP_LEAN_ALLOW, STOP_PSI_TARGET,
    // the station and the lever it sizes
    STOP_PIVOT_R, POST_STROKE, Z_STOP_PIVOT_LOW,
    STOP_BEARING, STOP_BEARING_FOUND, STOP_R_HAT, STOP_T_HAT, STOP_PIVOT, STOP_TANG_K,
    Z_STOP_PIVOT, STOP_TAIL_H, STOP_MAST_TOP, PAD_ARM_LOCAL_Z,
    // §86 A — which of these were decided by a fence rather than a field
    corners,
    // the linkage: its pose functions, its calibrated length, its route
    stopTailTopAt, stopSolvePsi, HACK_ROD_LEN, STOP_PSI0,
    STOP_PAD_TOP_LZ, STOP_PAD_Y, STOP_PAD_X,
    HACK_ROD_ELBOW,
    HACK_LINK_W: 2 * linkHalfW,   // §234: the blank the elbow was priced at — main.js cuts to this, not to a second computation
  };
}

// ---------------------------------------------------------------------------
// §219 tier one — THE TECHNIC FORK: the going, motion and reserve trains
// re-toothed to a public parts catalogue, every row an EXACT rational product.
// No geometry: this is data and a boot assert, and nothing in the build reads
// it yet (tier two would). It lands here, beside TRAIN, because a fork row's
// target is DERIVED from the steel counts above, never copied from them.
//
// THE CATALOGUE. Read from BrickLink's `Technic, Gear` category (catString
// 136) on 2026-09-12. The roadmap repo's docs/LEGO_FEASIBILITY.md F1 carries
// the part number for every row and is the source this table must not drift
// from. A count is a ROW, not a number: `part` is what a BOM orders, and
// `kind` decides whether a centre distance means anything, because only
// parallel-axis kinds mesh at the half-sum distance.
//   spur           — plain parallel-axis gear
//   doubleBevel    — bevelled both sides; DOES mesh on parallel axes, which is
//                    what double bevel is for. 28 and 36 exist only this way.
//   turntable      — parallel-axis, held to the lattice like a spur. Tier one
//                    exempted it ("it mounts on its own frame"); §219 tier
//                    three (b) landing C found no frame that does that: every
//                    axle of a brick frame stands on the 4 mm lattice, and an
//                    off-lattice centre distance such as 56:14's 35 mm is not
//                    4·√(a²+b²) for any whole a, b, so not even a diagonal
//                    reaches it
//   turntableBevel — the 60T top (18938) is a BEVEL: a 90° mesh, never parallel
// `slips: true` marks a clutch gear. It slips above a torque threshold, so it
// is barred from a going train: a train that slips does not keep time. That
// exclusion is DERIVED, which is why it is a flag and not an omission.
const TECHNIC_CLASSIC_COUNTS = [
  { teeth: 8,  part: '3647',  kind: 'spur' },
  { teeth: 12, part: '69778', kind: 'spur' },
  { teeth: 16, part: '4019',  kind: 'spur' },
  { teeth: 20, part: '69779', kind: 'spur' },
  { teeth: 24, part: '3648',  kind: 'spur' },
  { teeth: 28, part: '46372', kind: 'doubleBevel' },  // no plain 28T spur exists
  { teeth: 36, part: '32498', kind: 'doubleBevel' },  // no plain 36T spur exists
  { teeth: 40, part: '3649',  kind: 'spur' },
  { teeth: 56, part: '2855',  kind: 'turntable' },
  { teeth: 60, part: '18938', kind: 'turntableBevel' },
];
// The 2026 wave (the Icons Road Bike, 11380, and its siblings), each read with
// its year. Split into its own generation so the 64T dependency is data the
// solver answers from rather than a parenthesis in prose.
const TECHNIC_2026_ADDED = [
  { teeth: 14, part: '7785', kind: 'spur' },
  { teeth: 18, part: '7786', kind: 'spur', slips: true },   // clutch on both sides
  { teeth: 64, part: '7861', kind: 'spur' },
];
// module_mm 1: pitch diameter in mm = tooth count. lattice_mm 4: half a stud,
// the finest centre-distance step an offset beam gives (whole studs are 8).
export const CATALOGUES = Object.freeze({
  steel: null,   // the built movement: its counts are TRAIN and the motion works above
  technic_classic: Object.freeze({ module_mm: 1, lattice_mm: 4, counts: TECHNIC_CLASSIC_COUNTS }),
  technic_2026:    Object.freeze({ module_mm: 1, lattice_mm: 4, counts: [...TECHNIC_CLASSIC_COUNTS, ...TECHNIC_2026_ADDED] }),
});

// --- exact rationals. Floats are banned on purpose: a 2.1 that is 2.0997 is a
// different mechanism, and that is the whole entry.
const _gcd = (a, b) => (b ? _gcd(b, a % b) : a < 0n ? -a : a);
export function ratQ(n, d = 1n) {
  n = BigInt(n); d = BigInt(d);
  const g = _gcd(n, d) || 1n;
  return { n: n / g, d: d / g };
}
export const ratMul = (a, b) => ratQ(a.n * b.n, a.d * b.d);
export const ratEq = (a, b) => a.n === b.n && a.d === b.d;
export const ratStr = (r) => (r.d === 1n ? String(r.n) : `${r.n}/${r.d}`);

// Mesh admissibility for `a` driving `b`. PARALLEL pairs sit at half the sum
// of their counts and that distance must land on the lattice, a turntable's
// included (see the kind's note above). A RIGHT-ANGLE pair needs exactly one
// bevel-class member driven by (or driving) a parallel-class one; two
// bevel-class members meshing is not a thing this catalogue does. Returns null
// for an inadmissible pair, else { class, cd } (cd in mm, null at 90°).
const _PARALLEL = new Set(['spur', 'doubleBevel', 'turntable']);
const _BEVEL = new Set(['bevel', 'turntableBevel']);
// A going train also refuses the 60T turntable (§219 tier three (b) landing C2):
// measured off its LDraw parts, no brick frame mounts it. Its base pins into
// Technic bricks whose studs reach 26.4 mm from its axis, against an underside
// rim that starts at 26.1, and the bricks sit flush under the rotating ring.
// So a row on it could be declared but never built; the solver answers
// without it, all-parallel, on the lattice.
const _UNMOUNTABLE = new Set(['turntableBevel']);
export function catalogueMesh(a, b, cat, { goingTrain = true } = {}) {
  if (goingTrain && (a.slips || b.slips)) return null;
  if (goingTrain && (_UNMOUNTABLE.has(a.kind) || _UNMOUNTABLE.has(b.kind))) return null;
  const bevels = (_BEVEL.has(a.kind) ? 1 : 0) + (_BEVEL.has(b.kind) ? 1 : 0);
  if (bevels === 2) return null;
  if (bevels === 1) {
    const other = _BEVEL.has(a.kind) ? b : a;
    if (!_PARALLEL.has(other.kind)) return null;
    return { class: 'right-angle', cd: null };
  }
  const cd = (a.teeth + b.teeth) / 2;
  if (!Number.isInteger(cd) || cd % cat.lattice_mm !== 0) return null;
  return { class: 'parallel', cd };
}

// The SHORTEST chain whose product is `target` exactly; ties broken by fewest
// total teeth, because backlash and friction are per mesh. Breadth-first over
// distinct values, so it is a search and NOT a boot-time call — at depth 6 it
// is the probe's work (tools/probe-219-catalogue.mjs), which also holds the
// declared rows below to be what this returns.
// `first`, when given, is the first mesh's DRIVER, a part outside the catalogue
// (§219 tier three (b) landing D: the keyless rows start from the clutch gear
// on the stem); it meshes as a parallel member of its own count.
export function solveRatio(target, cat, { maxLen = 6, first = null, ...opts } = {}) {
  const P = [];
  for (const a of cat.counts) for (const b of cat.counts) {
    if (a.teeth === b.teeth) continue;
    const m = catalogueMesh(a, b, cat, opts);
    if (m) P.push({ a, b, ratio: ratQ(a.teeth, b.teeth), ...m });
  }
  const P0 = !first ? P : cat.counts.flatMap((b) => {
    const m = b.teeth !== first.teeth && catalogueMesh(first, b, cat, opts);
    return m ? [{ a: first, b, ratio: ratQ(first.teeth, b.teeth), ...m }] : [];
  });
  let frontier = new Map([['1/1', { val: ratQ(1), teeth: 0, chain: [] }]]);
  for (let depth = 1; depth <= maxLen; depth++) {
    const next = new Map();
    let best = null;
    for (const { val, teeth, chain } of frontier.values()) {
      for (const p of depth === 1 ? P0 : P) {
        const v = ratMul(val, p.ratio);
        const t = teeth + p.a.teeth + p.b.teeth;
        const ch = [...chain, p];
        if (ratEq(v, target)) { if (!best || t < best.teeth) best = { teeth: t, chain: ch }; continue; }
        const k = `${v.n}/${v.d}`;
        const prev = next.get(k);
        if (!prev || t < prev.teeth) next.set(k, { val: v, teeth: t, chain: ch });
      }
    }
    if (best) return best;
    frontier = next;
  }
  return null;
}

// THE FORK ROWS, in §70's row shape. `chains[gen]` is the solver's answer for
// that generation, written down as pairs [driver, driven]; the probe re-solves
// and fails if a declared chain is not the solver's, so these cannot go stale
// against the catalogue. The TARGET is never written here: `technicForkTargets`
// derives it from the steel counts (or, for the escape row, from RATE_TABLE's
// law at the catalogue's own escapement), so a re-geared steel train fails the
// boot assert below instead of carrying a fork for a ratio it no longer has.
//
// Both generations once leaned on turntables, and the LEGO build refused both
// (§219 tier three (b)). The motion works read 24:8 × 56:14 until landing C1 held
// the 56T to the lattice (35 mm is unbuildable); centre→fourth (2026) and
// fourth→escape (both) rode a 90° mesh on the 60T until landing C2 found it
// unmountable. The solver now answers every row with parallel meshes on the
// lattice. Both generations are kept so the 64T dependency stays data.
//
// SOLVED AT THE IDENTITY SPEC. The reserve target is 7h/100 (the hand's sweep
// over the barrel's usable turns), so it moves with `reserveHours`; at any
// other reserve the row is a different fork, and main.js checks it only at
// `solvedAt`. The other three rows are spec-independent: the escape row is the
// catalogue's own 1 Hz, 8T escapement, never the steel row retuned.
export const TECHNIC_VPH = 7200, TECHNIC_ESCAPE_TEETH = 8;   // 1 Hz knife-edge balance on an 8T wheel
export const TECHNIC_FORK = Object.freeze({
  solvedAt: Object.freeze({ reserveHours: 30 }),
  rows: Object.freeze([
    { key: 'centre→fourth', derivedFrom: 'fourth wheel 1 rev/min under a centre wheel at 1 rev/h',
      chains: { technic_classic: [[16, 8], [16, 8], [24, 8], [40, 8]], technic_2026: [[24, 8], [40, 8], [64, 16]] } },
    { key: 'fourth→escape', derivedFrom: `RATE_TABLE's law at ${TECHNIC_VPH} vph on an ${TECHNIC_ESCAPE_TEETH}T wheel`,
      chains: { technic_classic: [[24, 8], [40, 16]], technic_2026: [[24, 8], [40, 16]] } },
    { key: 'motion works', derivedFrom: '12 hours to the hour hand’s one turn',
      chains: { technic_classic: [[16, 8], [16, 8], [24, 8]], technic_2026: [[24, 8], [64, 16]] } },
    { key: 'reserve reduction', derivedFrom: 'the hand’s sweep over the barrel’s usable turns',
      chains: { technic_classic: [[24, 16], [28, 20]], technic_2026: [[24, 16], [28, 20]] } },
  ]),
});

// The targets layout.js can derive. RATE_TABLE's law: the fourth wheel turns
// 1 rev/min, the escape pinion steps it up, each escape tooth is two beats, so
// vph = 120 · N · (fourth/escPinion). The reserve target needs main.js's
// sweep and is derived there (see RESERVE_SWEEP_DEG).
export function technicForkTargets() {
  return {
    'centre→fourth': ratMul(ratQ(TRAIN.center.teeth, TRAIN.center.pinion), ratQ(TRAIN.third.teeth, TRAIN.third.pinion)),
    'fourth→escape': ratQ(TECHNIC_VPH, 120 * TECHNIC_ESCAPE_TEETH),
    'motion works': ratMul(ratQ(MW_MINUTE_TEETH, cannonPinionTeeth), ratQ(MW_HOUR_TEETH, MW_PINION_TEETH)),
  };
}

// One declared chain against its target: every member a catalogue row (teeth
// are unique per generation, so a count names one part), every pair
// admissible, and the product EXACT. Returns the reasons it fails, [] if none.
export function technicChainErrors(gen, key, chain, target) {
  const cat = CATALOGUES[gen];
  const errs = [];
  let product = ratQ(1);
  for (const [ta, tb] of chain) {
    const a = cat.counts.find((c) => c.teeth === ta), b = cat.counts.find((c) => c.teeth === tb);
    if (!a || !b) { errs.push(`${gen} ${key}: ${ta}:${tb} names a count the catalogue does not have`); continue; }
    if (!catalogueMesh(a, b, cat)) errs.push(`${gen} ${key}: ${ta}:${tb} is not an admissible going-train mesh`);
    product = ratMul(product, ratQ(ta, tb));
  }
  if (!ratEq(product, target)) errs.push(`${gen} ${key}: chain multiplies to ${ratStr(product)}, the steel invariant is ${ratStr(target)}`);
  return errs;
}

// §219 tier three (b), landing D — THE KEYLESS WORKS AS A LEGO TRANSMISSION.
// The steel stem carries one sliding pinion that a pull moves between the
// winding and the setting wheels. LEGO's own changeover is the same idiom: two
// 16T CLUTCH GEARS (18946) idle on the stem, a ridged joiner (18948) is keyed
// to it between them, and a DRIVING RING (18947) slides on the joiner's ridges
// into one gear's recess or the other's. So each branch is a chain whose FIRST
// DRIVER is that clutch gear, and its row is the solver's answer from it
// (solveRatio's `first`). The targets are DERIVED from the steel counts, magnitudes
// as the fork's rows are (each branch's sense is the build's, not the steel's):
//   winding — stem turns to the winding spur's: the stem's pinion drives the
//     crown wheel, which drives the spur (an idler: its count cancels);
//   setting — stem turns to the hands': pinion → setting wheel (an idler) →
//     minute wheel, whose cap drives the cannon pinion (main.js's
//     HAND_RAD_PER_SET_RAD, the same four counts).
export const TECHNIC_CLUTCH_GEAR = Object.freeze({ teeth: 16, part: '18946', kind: 'spur' });
export const TECHNIC_KEYLESS = Object.freeze({
  rows: Object.freeze([
    { key: 'winding', derivedFrom: 'the stem’s pinion through the crown wheel to the winding spur',
      chains: { technic_classic: [[16, 24], [8, 16], [8, 16], [40, 16]], technic_2026: [[16, 64], [20, 12]] } },
    { key: 'setting', derivedFrom: 'the stem’s pinion through the setting and minute wheels to the cannon pinion',
      chains: { technic_classic: [[16, 24], [8, 16]], technic_2026: [[16, 24], [8, 16]] } },
  ]),
});
export function technicKeylessTargets() {
  return {
    winding: ratMul(ratQ(windPinionTeeth, crownWheelTeeth), ratQ(crownWheelTeeth, WIND_SPUR_TEETH)),
    setting: ratMul(ratMul(ratQ(windPinionTeeth, settingWheelTeeth), ratQ(settingWheelTeeth, minuteWheelTeeth)),
      ratQ(SETTING_CAP_TEETH, cannonPinionTeeth)),
  };
}
// One keyless chain: its first driver must be the clutch gear's count (it is
// the part the ring engages), the rest as technicChainErrors holds a fork row.
export function technicKeylessErrors(gen, key, chain, target) {
  const cat = CATALOGUES[gen];
  const errs = [];
  if (!chain.length || chain[0][0] !== TECHNIC_CLUTCH_GEAR.teeth)
    return [`${gen} ${key}: the chain does not start from the ${TECHNIC_CLUTCH_GEAR.teeth}T clutch gear`];
  let product = ratQ(1);
  for (const [i, [ta, tb]] of chain.entries()) {
    const a = i === 0 ? TECHNIC_CLUTCH_GEAR : cat.counts.find((c) => c.teeth === ta), b = cat.counts.find((c) => c.teeth === tb);
    if (!a || !b) { errs.push(`${gen} ${key}: ${ta}:${tb} names a count the catalogue does not have`); continue; }
    if (!catalogueMesh(a, b, cat)) errs.push(`${gen} ${key}: ${ta}:${tb} is not an admissible mesh`);
    product = ratMul(product, ratQ(ta, tb));
  }
  if (!ratEq(product, target)) errs.push(`${gen} ${key}: chain multiplies to ${ratStr(product)}, the steel invariant is ${ratStr(target)}`);
  return errs;
}

// §219 tier three (b), landing G — THE MOTION WORKS AS A LEGO CLOCK: the
// minute hand on the setting branch's output axle (the cannon pinion's, the
// end of TECHNIC_KEYLESS' setting row), the HOUR WHEEL a round-bored gear
// idling on that same axle. TECHNIC_FORK's 'motion works' row is the RATIO
// (12) as a straight chain whose first and last shafts are different axles;
// a clock needs the train to come BACK to the axle it left, turning the same
// way, so this is a different row of the same target:
//   · COAXIAL — in the frame's one plane the signed centre distances sum to
//     zero. With TWO meshes that is the steel's own idiom (cannon 10:30 and
//     minute pinion 8:32, both 20 mm), and no pair of catalogue pairs does it:
//     two meshes on one centre distance have equal tooth sums, and no two
//     sums in either catalogue carry ratios multiplying to 12 (the probe
//     re-runs that search and prints it empty);
//   · SAME SENSE — an even number of external meshes, so three is refused and
//     four is the fewest;
//   · ROUND-BORED HOUR WHEEL — the 16T clutch gear (18946), whose bore is a
//     pin hole, every near-axis surface point at 6 LDU, where the cross axle's
//     farthest is 6 (probe-technic-motion's IDLES). It is the keyless works'
//     own clutch gear, so it adds no part to the catalogue.
// Written in DRIVE order from the minute axle, [driver, driven], so the
// product is the hour wheel's turns per minute-axle turn: 1/12, the reciprocal
// of the fork row's target. A shaft between two meshes carries the first's
// driven gear and the second's driver; where those are ONE gear (an idler) the
// pair repeats its count. The chain and its placement are solved together
// (technic-frame.js' solveMotionWorks: the fewest meshes, then the fewest new
// parts, then the fewest teeth, that frames clear), and both are re-solved by
// tools/probe-technic-motion.mjs.
export const TECHNIC_MOTION_WORKS = Object.freeze({
  hourWheel: TECHNIC_CLUTCH_GEAR,
  chains: Object.freeze({ technic_classic: [[8, 16], [8, 24], [8, 16], [16, 16]], technic_2026: [[8, 16], [8, 24], [8, 16], [16, 16]] }),
});
export function technicMotionErrors(gen, chain, target = technicForkTargets()['motion works']) {
  const cat = CATALOGUES[gen], hw = TECHNIC_MOTION_WORKS.hourWheel;
  const errs = [];
  if (chain.length % 2) errs.push(`${gen} motion works: ${chain.length} meshes turn the hour wheel against the minute hand`);
  if (!chain.length || chain[chain.length - 1][1] !== hw.teeth) return [...errs, `${gen} motion works: the chain does not end at the ${hw.teeth}T round-bored hour wheel`];
  let product = ratQ(1);
  for (const [i, [ta, tb]] of chain.entries()) {
    const a = cat.counts.find((c) => c.teeth === ta), b = i === chain.length - 1 ? hw : cat.counts.find((c) => c.teeth === tb);
    if (!a || !b) { errs.push(`${gen} motion works: ${ta}:${tb} names a count the catalogue does not have`); continue; }
    if (!catalogueMesh(a, b, cat)) errs.push(`${gen} motion works: ${ta}:${tb} is not an admissible going-train mesh`);
    product = ratMul(product, ratQ(ta, tb));
  }
  const want = ratQ(target.d, target.n);
  if (!ratEq(product, want)) errs.push(`${gen} motion works: chain multiplies to ${ratStr(product)}, the hour wheel must turn ${ratStr(want)}`);
  return errs;
}

// THE BOOT ASSERT (rule 6: silent unless something regressed). Arithmetic on
// a dozen small integers, so it costs nothing and needs no seam.
{
  const targets = technicForkTargets();
  for (const row of TECHNIC_FORK.rows) {
    if (!(row.key in targets)) continue;   // the reserve row: main.js, beside the sweep it derives from
    for (const [gen, chain] of Object.entries(row.chains))
      for (const e of technicChainErrors(gen, row.key, chain, targets[row.key]))
        console.warn(`§219 technic fork: ${e}`);
  }
  const kt = technicKeylessTargets();
  for (const row of TECHNIC_KEYLESS.rows)
    for (const [gen, chain] of Object.entries(row.chains))
      for (const e of technicKeylessErrors(gen, row.key, chain, kt[row.key]))
        console.warn(`§219 technic keyless: ${e}`);
  for (const [gen, chain] of Object.entries(TECHNIC_MOTION_WORKS.chains))
    for (const e of technicMotionErrors(gen, chain, targets['motion works']))
      console.warn(`§219 technic motion works: ${e}`);
}
