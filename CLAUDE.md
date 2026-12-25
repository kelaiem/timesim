# Working on this repo

A browser 3D simulation of a fusee-and-chain watch movement with a Swiss
lever escapement. Everything is procedural — there are no model assets.

**The other docs, and when to read them:**

| File | What it is |
|---|---|
| `SPEC.md` | The architecture contract. Read before changing structure. |
| `docs/BUILT.md` | How shipped features were designed — numbered (§n); source comments cite these. An INDEX: each § is its own file, `docs/built/NNNN.md` (see Conventions). |
| `BACKLOG.md` | Unshipped roadmap. **Private** — lives in `kelaiem/timesim-roadmap`, not this repo. |
| `docs/ROADMAP.md` | The PUBLIC list of work in progress (§272) — published per item by explicit act, never mirrored from the backlog. `docs/ROADMAP-PROCESS.md` says how to add a row; `tools/check-roadmap.mjs` holds it. |
| `TODO.md` | Mechanical-realism debt: honesty fixes to what exists. An INDEX: each item is its own file, `docs/todo/NNNN.md`. |
| `AESTHETICS.md`, `src/aesthetics.json` | Finish parameters and the reasoning behind them. |
| `docs/MODELING.md` | Geometry-building conventions. |
| `docs/RUNNERS.md` | Where the battery job runs (§200): the fork-routing rule, the `BATTERY_RUNS_ON` variable, and how a host is set up. |
| `docs/LOCALIZATION.md` | How the chrome and the two static pages are localized, the rules for changing UI text, and the checklist for adding a locale. |
| `.github/pull_request_template.md` | The PR body's layout. Read before opening one — see Conventions. |
| `docs/COMMUNICATION.md` | How to write TO THE OWNER: the reading-level ladders, inline definitions, grounding a choice in its constraint, and the layout of a decision. Read before asking the owner anything — see Conventions. |

`test-geometry.html` is a per-part visual smoke test, separate from the
inspector.

`technic.html` (§219) shows the LEGO Technic fork — the rows `TECHNIC_FORK`
in `layout.js` declares, the keyless and motion works and the fusee — built
from real LDraw parts and turned through their own tooth counts. It imports
`layout.js` and nothing from the movement, so the battery never sees it; its
counts and ratios are claims read from the table. Tier two (a)'s DRAWN view
(procedural involute gears, and `probe-technic-phase.mjs` that measured them)
was retired once every row framed in LEGO: the build is the one view, and its
meshes are held by `probe-technic-build.mjs`.

`src/technic-frame.js` (§219 tier three (b)) solves the BRICK FRAME that holds
those rows: 1×1 columns, a Technic brick on top, a jumper under a half-stud
axle. Its step between stages is DERIVED (two layers where a gear's tip reaches
the neighbouring column, `rowLayout`). A turntable's parallel mesh is held to the lattice
like any spur since landing C1, and the 60T turntable is out of going trains
since C2 (unmountable on the frame's bricks), so all eight rows build. **Its dimensions are
MEASURED off real LEGO parts**: `vendor/ldraw/technic-parts.mpd` packs the LDraw
library's files for every part the catalogues and the frame name
(`tools/ldraw-vendor.mjs` reads that list; never type it), `src/ldraw.js` parses
them, and `tools/probe-technic-ldraw.mjs` holds every table entry to the parts —
landing A's quoted figures were wrong in five places. `src/technic-ldraw.js`
places the build as LDraw parts (each shaft one keyed body, its free angle
solved to mesh off each part's MEASURED tooth phase), which `technic.html`
draws and offers as `.ldr`; `tools/probe-technic-build.mjs` holds
the placements to the part geometry (seated, through, meshed, the file). **And
the KEYLESS WORKS** (landing D): `TECHNIC_KEYLESS` declares each branch from the
16T clutch gear on the stem, solved to the steel ratio (winding 5/12, setting
1/3), and `frameKeyless` frames the stem — crown, two clutch gears, a ridged
joiner, the driving ring between them — with a branch leaving each side. A
build carries MODES (wind, set, neutral): the ring's travel is derived from the
parts (it seats on the recess's web), each clutch gear's angle is its DOG LOCK
on the ring (`dogPhase`, four lugs a side read off the parts), and the idle
branch stands still. `tools/probe-technic-keyless.mjs` holds the rows, the
stroke, the dogs, the ring's key in the joiner and the ratios per mode. Since
landing E a SELECTOR moves the ring: a changeover catch (6641) on an axle over
the stem, its bulb in the ring's groove, the pivot exactly the one plate count
that seats the bulb (`selectorRise`), and the ring's position READ from the
catch's angle (`catchCentre`) rather than from a table. Since landing F a
PULL turns the selector and a DETENT holds it: a rack under a 28T pinion on the
selector axle, and a round half bush on a thin liftarm banded onto a small
wheel beside it, one wheel tooth per mode — the wheel SURVEYED per catalogue
(the spur whose one tooth leaves the ring within the catch's play of its web)
and the follower's pivot SEARCHED over the lattice (`KEYLESS_DETENT`, both
re-derived by the keyless probe). The modes are the detent's measured rests,
the rack follows them through the mesh, and the band's force is posed, not
measured. A keyed gear on an arm against the rack was measured and refused:
it is a ratchet. Since landing G the MOTION WORKS rides the setting branch's
output, the minute axle (`TECHNIC_MOTION_WORKS`): the HOUR WHEEL is the 16T
clutch gear idling on that axle (its bore a pin hole, measured round), and
four meshes bring the train back to it. Two cannot, because no two catalogue
pairs on equal centres multiply to 12, and three turn it backwards.
`solveMotionWorks` picks the chain and its placement together, keeping only
what frames clear with the keyless works. Its judge is `frameFindings`, the
frame probe's judge moved into the module so both read one law. In set the
crown turns the hands through the gears, 36 turns per hour-hand turn, and
`tools/probe-technic-motion.mjs` holds the rows, the coaxial idle, the ratio
and sense, and the ring per pull position. No hand part is placed, and no
going train drives it. **And the FUSEE** (landing H, `src/technic-fusee.js`):
a cord — LEGO's braided string, its end studs the two real hooks — on a stepped
cone of grooved pulleys, one wrap a step, from a barrel pulley. Each pulley's
cord SEAT is measured off its groove (`grooveSeat`), and `solveFusee` picks the
barrel and steps whose torque × radius is most level, reading the spring ONLY
through `TECHNIC_FUSEE_SPRING`. That table is POSED (a LEGO spring can only be
measured; its stand-in is the steel ribbon's law, its three numbers read back
off `main.js`' text), so a measured table re-solves with no code change, and
records say modelled, never simulated. The staircase levels the stand-in from
51.6% to 27.6% (landing H's two steps reached 40.1%, §285's catalogue 31.6%;
§286 re-ranked it with the cord on the tangent and found a new barrel and
pair); the steel's level product is gated at 1e-9. The maintaining
power is Harrison's and needs TWO one-way parts (the 20T one-way gear is not in
the LDraw library): a click pawl riding the 40T ratchet, on a 16T keyed to the
fusee, and a frame detent on the ratchet, each a keyed 8T on a thin liftarm
whose LOCK direction `pawlLock` reads off the teeth. A posed band carries it
to the great wheel. Three collinear axles are joined end to end in round pin
joiners. `tools/probe-technic-fusee.mjs` holds the table, the seats, the solve,
the cord, the locks and the build. **Since §282 the fusee LOOPS** on the page:
one state, the cord `paid` off the cone, read through `fuseeRun`'s own segments
(`runState`, and `cordPath(…, { paid })`, which at 0 draws landing H's path point
for point). The great wheel's rate is the one DISPLAY rate. The band holds the
ratchet ahead of it and the click turns the fusee with it, so the barrel speeds
up on the larger step. In the wind the crank turns the fusee back `windSpeedup`
times (derived: half the band's posed stretch per wind), the detent holds and
the band carries the train. The pawls ride tabled seats.
**Since §286 the cord leaves on the TANGENT**: on a wrap at the open belt's
tangent point for its seat (`openBelt`, the one law the solve and the frame
read), on a crossing straight from the lower wrap's foot, its arm d running
from the upper seat to the lower (the crossing's rise along the axle is POSED);
the barrel turns by the cord's LENGTH, the span's change included, and the
solve ranks on that law. `tools/probe-technic-fusee-loop.mjs` GATES the
departure off the drawn path (on a wrap at float noise, through a crossing
inside the belt's own turn between the seats), the length at every state, the
arm in the plane, the order the wind fills the steps (the reverse of the
run-down's, base first), the readout against the solve's spread, the locks and
the exact return to full wind; its controls restore §282's carried-round law
(80° off) and its paid/ρ_b barrel and watch both fail. **Since §285 a third step is REFUSED, by measurement**:
`tools/ldraw-groove-survey.mjs` reads every axle-keyed part in an unpacked
LDraw library through `grooveSeat` itself (a report; its controls are the
catalogued seats and a flat disc), every usable groove — round, both walls
above the cord's centre all the way round, its floor within half a cord radius
of its part's origin, the offset carried as `grooveOff` — joins
`FUSEE_PULLEYS`, and the solve answers TWO steps (the thin tread sprocket's hub
groove over the 8 × 18 rim's deep groove, on landing H's barrel; since §286 the
8 × 17.5 rim over the 14 × 18 on the 25 × 28 VR rear rim) — because the cord
the barrel takes over the band is 56 mm and every step above the base
takes a whole wrap, so even with every seat FREE a third step loses there (the
fusee probe gates that bound; its control is a 29.25 mm barrel, where three
win). A third step would need a motorcycle wheel's off-centre gutter as the
barrel, which the survey reports and nothing builds. `grooveSeat`'s floor is
the run CONTIGUOUS with its lowest point: a crowned tyre's two gutters are not
one channel. The owner's "another gear" is instead the going train's next wheel:
the CENTRE PINION, an 8T meshing the great wheel at 24 mm
(`solveCentrePinion`: the lattice mesh off the 40T nearest the steel's 120:7),
phased by the parts' tooth phases and turned −5× the great wheel in the loop
(`loopPose`'s `phiC`); it drives nothing yet. **And the ALARM** (landing I,
`src/technic-alarm.js`): a column wheel of two 3-blade rotors, the second turned
over (six columns 60° apart), indexed through a 12T by a pawl on a pushed driver
and held by a banded half-bush detent, its parity read by a pin BEAK on the
release lever; a release disc geared 12:1 off an hour axle whose notch is BUILT
(a ring of three pins, the fourth place empty — no LDraw part has one notch,
`tools/ldraw-notch-survey.mjs`); and a strike train (8:16)(8:16) ending in a FLY
whose two crossed beams also carry the four cam pins under the hammer's tail.
The fly is a different mechanism from the steel anchor and every record says so;
the band, the cadence and strikes per wind are `TECHNIC_ALARM_STRIKE`, POSED
like the fusee's spring, and the hammer strikes a tile because no LEGO part
rings. `solveAlarm` re-derives the declared `TECHNIC_ALARM`, and
`tools/probe-technic-alarm.mjs` holds every full press stepping one rest and a
half press falling back, the drop at the notch, the strikes per barrel turn
counted through the meshes, and the build. **Since §283 the alarm PRESSES** on
the page: one state (the stroke, the wheel's stand and the tooth the pawl
drives, the disc, the fly), every body read through the module's own laws
(`columnModel`, `columnAdvance`, `columnPose`). The pawl's ride shows it first
travels `pickup` (7.17°) to meet a tooth's face, which landing I's `press`
leaves out (same rests, reported). A release between the near and far crests
stands on the tooth's tip, unread. `tools/probe-technic-column-wheel.mjs`
holds the steps, the crests, the lever's reading and twelve presses round.
**Since §288 a PUSHER presses it**: a cross axle sliding in two Technic bricks
turned a quarter round (holes along x), its round half-bush tip on a half bush
on a 2L in the driver's free end hole, a collar an LDU off the inner guide its
out-stop. The stroke `s` is the ROD's travel and the driver follows it through
the contact (`pusherDriver`, `m.turn`/`m.sOf`); `solvePusher` derives its
slot, height, guides and length, and `tools/probe-technic-pusher.mjs` holds the
law, the contact on the drawn parts (to the 16-gon flange's sagitta) and CLEAR
over the stroke.
**And the ESCAPEMENT** (landing J, §287, `src/technic-escapement.js`): ANALOGUES
both — a recoil ANCHOR whose pallets are 8Ts on friction pins (one solved
setting, mirrored) over an 8T wheel, and a pendulum drawn as a balance on a
KNIFE EDGE (a cross axle on two 3044b apices) whose arms and gears are solved,
its I and d read off the parts' SOLIDS (`partSolid`), to land the row's 1 s;
`tools/probe-technic-escapement.mjs` holds the lattice survey (no 16T escapes),
the beat, the lock against F2's play and the rate law. **Since §312 L1 the CELLS
JOIN in one more** (`src/technic-clock.js`, display only, modelled): since L1b its
going group is §315's GOING TRAIN placed whole (fusee to escape wheel, joining no
line, re-phased by nothing), beside the keyless works and the alarm. `TECHNIC_CLOCK`
names each LINE as the two module bodies it makes one keyed axle (the minute axle
is the alarm's hour axle); `solveClockLayout` lifts each group to its highest line on whole
plates, re-foots a module half a stud over where a line pairs the grid classes (or
runs it through a derived 8:8 × 12:12 half-stud ADAPTER where neither module can),
stands a module on no line as built, slides the modules apart until their plans
clear and keeps the fewest studs — its answer DECLARED in `CLOCK_PLACEMENT`, which
the probe re-solves and compares. A joint's far ends are the line's HOLD (its bricks
and every part keyed on its body), because L1's, laid to the bricks, left two gears
on no axle under a green probe. The going train does not yet turn the hands (that
slip is L2's). `tools/probe-technic-clock.mjs` holds the lifts, the lines, every
keyed part CARRIED on an axle, every mesh in phase, the ratios and CLEAR over the
alarm's three × the keyless works' three
states. The frame, ldraw, build,
keyless, motion, fusee, fusee-loop, alarm, column-wheel, pusher, escapement, train,
drive and clock probes are pure Node. **Since §294 a CAROUSEL walks the cells** (display only): its stops
are DERIVED from the cells `build()` made (`src/technic-carousel.js`, held by
`probe-technic-carousel.mjs`; an unframed cell is skipped aloud), `?cell=<id>`
opens one, and the page writes the URL only inside the tour. **Since §298 the page OPENS in the tour** at stop 1 (`initialTour`'s table: `?tour=0` or an explicit `?focus=` opens the overview as before, `?cell=` its stop); the browser half is
`tools/smoke-technic-carousel.mjs` (Chromium, 1280 and 390 wide). **Since §305 no
two solids stand in each other and every step goes in** (`probe-technic-steps.mjs`'
OVERLAPS and FLAGGED are empty and closed): the keyless stem is two axles meeting
in its joiner's web, a long axle overhangs where it meets nothing, the escapement's
bob hangs in front of its front knife, the fusee detent clears the baseplate and
its cone ends at its metal, and the step order holds a part its own group shuts in,
presses pins into a held part off the model, never lowers a gear between two
meshes and reads a pin's LIP as its press.
**And since §315 the GOING TRAIN joins them** (`src/technic-train.js`, the ninth
cell, one per generation): the fusee's great wheel → centre pinion → the
`TECHNIC_FORK` rows → the 8T escape wheel under the recoil anchor and knife-edge
balance, one framed LDraw build, its tooth counts read off the rows (2250:1
both generations: classic (40:8)(16:8)(16:8)(24:8)(40:8)(40:16)(24:8), 2026
(40:8)(24:8)(40:8)(64:16)(40:16)(24:8)). The escape row is REORDERED, (40:16)
then (24:8), because no 16T fits on the escape arbor: the 8T IS the escape wheel,
driven from straight below by a DRIVE arbor borne in a 1×2 Technic brick (3700)
in a knife's stack and the escape columns' holes, threaded from in front (2026) or,
where the line in front runs into the fusee, from behind (classic); the solve holds
that WAY IN clear. Lattice parity
puts the knife line on a stud, so both knife stacks stand on 1×2 jumpers.
`solveTrain` walks the lattice (moves, layer steps, column choices, the centre
driver's side, the drive's layer and the escapement turned half round) under
the rows' law within the train and `TRAIN_CLEAR` against everything else, one
arbor to an axle line, and ranks by baseplate (16/32/48 studs, 4186 vendored),
contacts, parts; the DECLARED layout `TECHNIC_TRAIN` is the first ranked one
whose derived steps the swept insertion clears, and the probe re-derives that.
ONE STATE drives every angle: the balance's posed swing sets the escape wheel's
recoil-included angle and every arbor, the great wheel and §282's fusee loop
follow it through the tooth counts (`trainPose`). The going time per wind is
~6.6 h, read through the fusee's cone run under the POSED spring law. Landing 1's
swing was POSED.
`tools/probe-technic-train.mjs` holds the chain, the solve, the frame, the
build (seated, through, meshed, phased), the rate, the state and the clearance,
each with a control. **Since §316 the escapement is DRIVEN** (`src/technic-drive.js`):
the balance's equation of motion is stepped in time, gravity against the anchor's
push τ dθ/dα off §287's traced contact (one trace over the widest swing whose drops
are the posed swing's, 8.75°; the wheel and train massless), the torque the spring
law's (the ONLY source) through the cone and the train, every mesh's and the pallets'
friction a TABLED band of three corners (`TECHNIC_DRIVE_FRICTION`). The posed law has
a shape and no size, so the size is SOLVED: the most escape torque that keeps the
driven period inside RATE_BAND of the free pendulum's (`TECHNIC_DRIVE`). With no
knife or air loss the swing is set where recoil / impulse = η², by the pallets'
friction and the anchor, not the drive's size (`beatBudget` books a beat: twice the
torque moves it 0.2%). So the pallets' SETTING is solved for the driven swing
(`TECHNIC_DRIVE.palletDeg`, 37.25°; §287's cell keeps 38.75°): the one whose FRICTION
WINDOW (`frictionWindow`: the pallet efficiencies keeping the adverse swing over the
release and the favourable under the slip) is widest, 0.35–0.85 against the tabled
0.60–0.80 (2.17° nominal, 1.51° adverse, 4.65° favourable). A RATING NUT — a
bush on a 4L axle standing in an angle connector #6 (32014) on the bob axle, the only
radial member: every axle on the balance is parallel to the knife — sets the beat; its
rate sensitivity is DERIVED from the inertias. The train cell follows the driven
cycle when the solve converges and says when it does not. `tools/probe-technic-drive.mjs`
holds the torque identities, the pendulum limit, the energy books, the period rising
with the swing, the solve, the beat's budget, both margins and the friction window,
the nut and the cycle, each with a control. Landing 3
(the whole train's run-down integrated, its losses and inertias) is scoped in §316.
**Since §323 a DEAD-BEAT has been measured for it, and refused** (landing 1, `src/technic-deadbeat.js`): the
owner's "reduce friction" chose A1, a half dead-beat on the shipped knife, its lock arcs centred on the crossbar (2.4 mm
from the pivot: the nearest LEGO's lattice reaches). `tools/ldraw-arc-survey.mjs` reads the whole library for usable
arcs (559 on 345 parts: partial, round to F2's play, a real wall, the material behind each face measured); a contact
model whose pallets are parts' SILHOUETTES (`deadbeatModel`, §287's quasi-static law and interface) reads §287's anchor
back to the grids' resolution and lets a drawn textbook Graham escape; and `solveA1`, every candidate pair at every
quarter-turn keying and lattice point on the 8T, finds no placement that even lets the wheel rest (2,541,000 tried,
closest 0.55 mm). `tools/probe-technic-deadbeat.mjs` holds it; the recoil anchor stays.
**Since §345 the hybrid route PRINTS what LEGO cannot supply** (`src/technic-printed.js`, landing 0): the
calibration prints first — a cross-hole fit strip cut to 3705's section as the pack draws it, a ring whose bore is
the printed Graham's lock radius, and a friction ramp — written as binary STL by `tools/printed-stl.mjs` and held by
`tools/probe-technic-printed.mjs` (closed, manifold, every wall over two nozzle widths). `PRINT_MEASURED` is the
owner's readings, and no printed dimension is quoted while its row is empty.
**Since §300 each build has a PARTS LIST** (`src/technic-bom.js`) **and since
§302 a STEP ORDER** (`src/technic-steps.js`, pure): the placements partitioned
into steps by rules read off the placements (columns bottom-up, a part held in
the gap before the axle through its bricks, a floating axle assembled with its
joiners, nested parts and bodies with no brick as sub-assemblies, shafts in the
mesh list's order), and `toMpd` writes it as a `.mpd` with `0 STEP` and a
`0 FILE` per sub-assembly, offered beside each `.ldr`. Its judge is a SWEPT
INSERTION (`tools/technic-steps-sweep.mjs`, three-mesh-bvh): each part moved
along its declared directions into what is placed, the depth measured per
crossing triangle pair against a derived tolerance and the fit the pair ends in,
a meshed gear also tried with the chain turned and a part also tried in two legs.
`tools/probe-technic-steps.mjs` holds coverage, topology, insertion and the file,
each with a control, and two CLOSED inventories (`FLAGGED` steps nothing clears,
`OVERLAPS` solids in each other at rest) citing TODO 264. The order is MODELLED,
not built; the bands' and springs' forces stay posed and a step says so.
**Since §300 each cell carries a PARTS LIST** (`src/technic-bom.js`, pictures in
`src/technic-bom-view.js`; display only): `placedParts` folded to a quantity per
(LDraw id, colour), the fusee's 68 cord pieces ONE string (140 placements, 73
parts), both generations, a CSV, a "not in the model" block (rubber bands
"unspecified", the gong, a hand) and the modelled-not-built text. **A purchase
id is never read from memory**: `PART_TABLE` rows carry a BASIS (`bricklink`,
`catalogue`, `ldraw-keyword`, `unverified`) that `auditTable` re-derives. **Since
§301 BrickLink is the catalogue**: `src/technic-bricklink.js` is GENERATED by
`tools/bricklink-subset.mjs` from the owner's BrickLink downloads (Parts, Colors,
Codes — never edit it, re-run the tool; `--check` re-derives it), and every line
carries BrickLink's item, colour id and element codes, or a flag when BrickLink
lists none in that colour (0 of 143 lines since §303 re-picked the colours; the
flag path stays). Org status is read from the pack header, never typed.
`LDRAW_COLOUR` is the one colour-by-role table and is COMPLETE (no role falls to
16); since §303 it is DERIVED (`repickColours`, `src/technic-colour.js`: a colour per
(role, part) that BrickLink lists, `role/part` rows for the exceptions) and the
probe holds it equal to the derivation. **Since §306 each list exports a BrickLink
WANTED LIST** (`wantedListXml`: `<INVENTORY>` of `<ITEM>`s, ITEMID and COLOR from the
subset, one lot per (item, colour), a line BrickLink does not list REFUSES to export). Held by
`probe-technic-bom.mjs` (pure Node) and `tools/smoke-technic-bom.mjs` (Chromium:
each picture is its part). **Since §309 each line names its SUBSTITUTES**: the
Rebrickable alternates and mould variants of its part (`src/technic-rebrickable.js`,
GENERATED by `tools/rebrickable-subset.mjs` from the owner's Rebrickable and BrickLink
downloads, with an abundance proxy — official sets that used the element, never stock)
that EVERY judge the model has accepts with the candidate's geometry filed under the
placed part's name (`TECHNIC_SUBSTITUTE=P=C` through `tools/technic-pack.mjs`, one
process per judge; verdicts GENERATED into `src/technic-substitutes-verdicts.js` by
`tools/technic-substitutes.mjs`, re-judged by `probe-technic-substitutes.mjs`). A
different tooth count is refused before any geometry; a friction difference is "not
judged". The candidates' geometry is `tools/data/technic-candidates.mpd`, which the page
never loads.
**Since §304 each build has a PRINTABLE BOOKLET** (`booklet.html?cell=<id>&gen=&paper=letter|a4`,
display only and sim-code-free like `technic.html`: the battery cannot see it): a
cover, the parts list, the §302 steps as cards (a callout of exactly the parts the
step adds, a three.js picture in the part pictures' corner view with the earlier
parts pale, an arrow for the way in, an arc for a gear to turn to mesh, sub-assemblies
boxed apart, a band step that adds no part), and a closing page. **One source, two
papers**: `@page` and the sheets carry the chosen size, the margin is derived from the
printer's unprintable edge, the picture's height from "a band and three cards fit
the shortest page", and the step breaks are `paginate` over the cards' MEASURED
heights (never a typed count). The pure half is `src/technic-booklet.js` (views,
frames, callouts, marks, flow), the pictures `src/technic-booklet-view.js`, the DOM
`src/technic-booklet-page.js`. **A step the validator could not clear is MARKED on
its page with the reason, never shown as buildable**: the verdicts are
`src/technic-booklet-flags.js`, GENERATED by `tools/booklet-flags.mjs` from the §302
sweep (never edit it; `--check` re-derives it, ten minutes) and signed with the plan
they were measured on (`planSig`), so a derivation that moves marks every part step
"not checked" instead of showing it clean. Held by `probe-technic-booklet.mjs` (pure
Node: every step once and in order, callouts recounted, frames hold their new parts,
the last picture the whole build, pages inside both papers, the marks, the words)
and `tools/smoke-technic-booklet.mjs` (Chromium: sheets fit, pictures are their
specs, the PDF has the sheets' pages at the paper's size); `tools/booklet-pdf.mjs`
prints one. The page's library URL is spelled in the DOCUMENT, not a module, so the
stamper versions it and the offline set holds it.

`gong-bench.html` (§310) is the GONG BENCH: lay an alarm gong's wire into a
fitted form case and hear what it would ring. Display only and sim-code-free like
`technic.html` (it imports `layout.js` and the pure gong modules, never the
movement, so the battery never sees it): the wire's models and the placement
solver are `src/gong-solve.js`, the build's own copy, run in a module worker
(`src/gong-bench-worker.js`); the presets include the build's seats
(`src/gong-seats.js`); and the space it lays wires into is
`src/gong-bench-data.json`, GENERATED by `tools/gong-bench-data.mjs` from
booted builds at each committed seat's fit (never edit it; `--check`
re-derives it, and a seat table that moves owes a re-run).
`tools/smoke-gong-bench.mjs` holds the page in Chromium: the build's seats ring
their generated f₁ on it, and the solver returns a seat with the hammer on its
lever. **Since §320 it also carries the VOLUME prototype**: a volume-adjustable
alarm designed IN A LINE (no fold yet), whose line spec is `src/alarm-volume.js`
(the strike station as the volume, from the tip to mode 2's node, where the level
stops falling; a snail cam, a jumper and a hammer carriage, every row derived) and
whose levels read the gong's level law through `src/gong-level.js`, the pure leaves
`main.js`' acoustics block calls, moved there verbatim so the two cannot part.
`tools/probe-alarm-volume.mjs` holds the spec (pure Node, each rule with a control).

`src/keyless-rocking-bar.js` (§334 landing 1) is the KEYLESS FUSEE'S ROCKING BAR designed in a line, pure and
imported by nothing yet: the winding wheels on a bar pivoted on the transfer wheel's arbor, sprung out of mesh with
the fusee's winding spur and carried in by friction when the crown winds, because no one-way can keep the crown
still (the chain's torque has one sign winding and running; TODO 318 has the argument). One carried wheel or two
(two keep the default routing's winding sense), the spring's window between the bar's weight and the carry's
ceiling. Since landing 2 it is cut as METAL in the line: the bar's width from its load, the pins by TODO 193's law,
the bankings one pin in an arc slot, the return blade at the flat-blade floor bearing on the bar's boss (a blade on
the first wheel closed the window, and is the control), the friction clip over muPlain's band.
`tools/probe-keyless-rocking-bar.mjs` holds it, each rule with a control. Since landings 3a–3b the FOLD is
planned against a native boot (`foldRockingBar`, held by `tools/probe-keyless-rocking-bar-fold.mjs`): the bar's plate
in a pocket in the base plate's top face, RED on the motion works' corner K, whose opening lies under the bar's first
arm. **Read a plate's faces with `tools/plate-faces.mjs`, never off a box over the plate**, which takes in what is
mounted on it (the build publishes `clock.plateFaces`; the helper holds each face to the slab's own geometry):
landing 3c's first cut put the base plate's top at 8.40 (it is at 0, the pillars reach 8.40) and was withdrawn. Since 3c the line's bend is the
roomiest at which the LOAD HOLDS THE BAR IN (RB4); the 18T bar met it by luck. The setting traverse that clears it is
designed in a line in `src/setting-traverse-line.js` (pure, imported by nothing yet: two corners A → K1 → K2 → B, the
build's own corner, opening and block laws, leg 1 swung the least that clears the bar's pocket, the barrel's column
and the reserve train's swept discs), held by `tools/probe-setting-traverse-line.mjs`. Since landing 4 the bar is planned UNDER the plate as a coupling of the keyless works (`foldUnderPlate`: the driver on the crown wheel's arbor, the follower's arbor through the plate carrying the transfer wheel, swung round the spur), held by `tools/probe-keyless-rocking-bar-under.mjs`; the traverse is the fallback. Since landing 5a it is BUILT, held engaged (`underPlateMetal`: the crown wheel's own arbor, the driver, the carried wheel on a pin in the bar, the follower on the transfer arbor through a new bore; `TRANSFER_XY`/`transferAtFor` are the one source of the transfer wheel's centre); since landing 5b the CROWN STANDS STILL while the watch runs (the crown side poses from the bank plus `kbLead`, which the run-down grows while the bar is out; winding takes the lead to the next whole follower tooth and drops the bar in; the run-down is one function, `drainBarrelBy`, that `__clock.runDown` shares), held by `tools/probe-keyless-rocking-bar-run.mjs`. A declared mesh may name the state it holds in (`engagedBy`; `meshPhase` judges it only engaged), the `barSwing` axis sweeps the bar. Since landing 6 the return blade is CURVED, a soft cantilever in its own layer under the bar bearing on a pin from the bar's ear (`underPlateCurvedSpring`, placed by `tools/probe-keyless-rocking-bar-curved.mjs`, its frames distinct geometries), and the friction clip is CUT: one jaw in a pocket of the boss on the crown wheel's arbor, the bore its other jaw (`underPlateClip`, `tools/probe-keyless-rocking-bar-clip.mjs`). Since landing 7 the BANKING is cut: a post planted in the plate drops into an arc slot in a TONGUE of the bar's own, one margin under it beside the blade (held off it in plan), riding the carried wheel's pin run down and a rivet on the bar's axis (`underPlateBanking`, placed by `tools/probe-keyless-rocking-bar-banking.mjs`, the shortest tongue clear in every spec point that moves no later solve, B3 booting each; the post sized for the line's banking moment over its radius). Where the reserve train's swing window covers it the banking YIELDS (omitted, warned, recorded: `stopwork-140` declares it, TODO 319). TODO 318 is closed; the swing's drawn speed stays posed.

`service-life.html` (§344) is the SERVICE-LIFE VIEW: the escape wheel's club
tooth worn over a century of 5-yearly service (TODO 299's Archard row),
magnified, because at true scale the century is under the tooth's own bevel and
the 3D metal cannot carry it. Display only and sim-code-free like the gong
bench: it draws `src/service-life-data.json`, GENERATED by
`tools/service-life-data.mjs` from one native boot (a copy of the energy
column's `escapeTooth` record and the wheel's outline, no arithmetic of its
own; never edit it; `--check` re-derives it in `native-host.yml` on both
architectures, so a build whose wear record moves owes a re-run).
`tools/smoke-service-life.mjs` holds the page to the record (the finish it
draws sets the tip back by the build's own cut-back, the readouts, the √t year).
**Since §346 it also draws the OIL AGEING**, a POSED law (`OIL_AGEING` in
`layout.js`): the FRICTION rows a lubricated regime prices (read off
`REGIME_INFO`, never listed; the pallet oil through `muPallet`) move linearly from the
nominal corner to the adverse one across each interval and back at each service, and the energy
column's own walk (`GOING_POWER.at`, each stage naming the `row` it is priced
with) publishes the swing at each sample (`going.energy.oilAgeing`, spaced so the
page's straight lines read within half its 0.1° readout). The `equalisation`
gate's row 23 re-derives every sample from the two corners' stages, and
`tools/probe-346-oil-ageing.mjs` watches it refuse fifteen sabotages. It moves the
swing only: not the wear, not the rate. **Since §346 landing 2 the escapement's
band is SPLIT**, so the pallet oil's share is exact rather than an upper bound:
the faces' sliding is a law of `muPallet` off the solve's own contacts
(`palletFaces` in `src/escapement.js`: quasi-static, the tip's normal and
friction moments about the wheel and the fork, Gauss–Legendre per run,
frictionless exactly the solve's δ_E − δ_rest), and the REST (drop, run, pin,
fork) is `escEff` over that law at the same corner, so no corner moves. Row 24
holds the split from the published nodes; the record carries the share
(`oilAgeing.palletShare`, the end with the faces held fresh).

`explain.html` is the mechanism explainer (§65, plates for every
mechanism as of §67), styled as the HUD. §95 made the PRIMER the HUD's
front door, so the explainer is one click further — from the primer's
header, not from the panel. When a
significant mechanism ships or changes, add or refresh its entry there
in the same landing; plate numbers quote the real source constants, and
entries state their mechanism's open TODO debt rather than hiding it.
The page is sim-code-free, so explainer landings don't touch the battery.

**Its Vocabulary block is LINKED from the prose** (§236 tier one):
`src/glossary-links.js` runs right after `localizeExplainer()` and wraps the
first use of each term in each entry. It cannot be authored into the HTML —
an `<a>` in the source changes that block's `innerHTML` key and invalidates
its translation in twelve tables — so the term list is read off the RENDERED
glossary (German prose matches German terms for free) and the inflected forms
live in hidden `.gloss-variants` elements, whose CONTENT the tier-two engine
translates while their `data-term` stays canonical English. Two rules when
touching it. **A link is a claim**, so a word the page uses in another sense
is not linked at all: `AMBIGUOUS` refuses it everywhere, `SENSE_CLASH` in one
entry, and both are held to `SLENDER_WAIVERS`' rule — a row naming a word the
glossary no longer defines, or an entry where the word never appears, FAILS.
Eleven of the thirty words are refused, three of them (`axis`, `margin`,
`envelope`) measured into the table by reading the first build's links in
context rather than predicted. **And a block's key is its AUTHORED markup**:
`collectTranslatable` strips `a.gloss` before keying, which is why the
injection must still run SECOND — `localizeDoc` assigns `innerHTML` and would
wipe the links. `node tools/glossary-links.mjs` gates both halves (the page's
text identical to the same page with the module stubbed out, in every locale)
on the fast explainer workflow, never the battery.

The sim's schematic mode (§66) is a parallel **Line-only** tier on
camera layer 1: any rotor whose builder records `userData.r` gets its
pitch-circle proxy for free, and contact dots are lit by
`measureHandoffsNow` — the same `ALARM_HANDOFFS` rows the battery
gates, measured at the current pose (a live display, not a gate). Two
invariants, both boot-asserted: the tier's proxies are never Meshes,
and the mode swaps by camera layer, never by `mesh.visible` (parts
whose visibility is a tick law must keep their state). The one meshy
exception is the plate OCCLUDERS (§71's hidden-line convention —
page-colored silhouettes of the base, three-quarter and dial plates):
`collectUnits` in `inspect.js` prunes anything flagged
`userData.schematic` wherever it is parented, so flagged display never
joins the sweeps — the same trust the fingerprint extends. §247 tier three's oil-point glyphs ride the same
flag: one per oiled or greased bearing `LUBRICATION` answers, sited off a rotor's
axis, and a bearing with no readable pivot is listed in `SCHEMATIC.oilUnsited` rather
than drawn at a guess. Flag every
schematic object directly; an unflagged child of a flagged parent is
NOT protected.

Two §78 rules govern what the tier is allowed to SAY. **A generic glyph
is a claim, so a part may opt out of one**: the opt-out is the named set
`OWN_GLYPH`, consulted through `SCHEMATIC.ownGlyph` by both the rotor
pass (which would call the part a wheel) and the §48 blade pass (which
would call it a leaf spring). Four words so far — `userData.spiral =
{ innerR, outerR, coils }` (a wound ribbon), `userData.profile =
{ poly, hubR, boreR }` (§83 — a wheel whose content is its cut outline,
the escape wheel's club teeth), `userData.crown` (§83 — a knurled knob a
hand turns), `userData.slab = '<mesh name>'` (a plate that does not turn —
the dial, which records `userData.r` for the placement searches and was
drawn as a brass wheel at the ROUND radius on every form case until it
said so; `probe-schematic-form-case.mjs` D1 holds it). Each member is drawn by its own pass instead, which is the
pattern to follow when the generic vocabulary would state something
false: overdrawing leaves the wrong glyph in place underneath, so the
generic pass must SKIP. A morphing part draws its current frame, not its
plan — `spiralFrames` + `writeSpiralLine` is how both the mainspring and
(since §83) the hairspring ride their own wind. **And x-ray means one
thing in both views**: `setXray` empties `SCHEMATIC.occluderFills`,
which holds exactly the two fills the realistic view glasses (the
three-quarter plate and the dial). The base plate's fills live in
`SCHEMATIC.baseFills` and no toggle reads them — its occlusion is the
line drawing's only partition between the dial-side works and the
train. Both halves are boot-asserted.

The chrome is LOCALIZED (§73 tier one, §116, §208, then one landing per
locale; `LOCALES` in `src/i18n.js` is the roster, so this sentence does not
restate it — a list or a count here is one more copy to fall behind):
`src/i18n.js` holds one table keyed by the English source string, so the
app keeps authoring its UI in English and `t()` / `localizeTree()`
resolve at the display site; a missing entry falls back to English
VISIBLY. The roster is ONE declaration — `LOCALES` in `src/i18n.js`, which the
three pickers render, `_norm` resolves through and `LANG_TAG` reads. **Its array
order is the resolution ladder and it is boot-asserted**, because a script
subtag has to be tested before the bare language it refines: get `zh-Hant`
below `zh` and a Taiwanese reader silently gets Simplified, with nothing
thrown and nothing blank. **A row's `dir` is the document's direction** (§208 —
Arabic is `rtl`, every other row is `ltr` by omission): `i18n.js` writes it to
`documentElement` beside `lang`, so flex rows, `text-align: start` and the
logical margins mirror on every page that imports it, while the drawings keep
`direction: ltr` (an SVG text anchor reads `direction`, and under `rtl` every
`start`-anchored label would swing across its anchor point) and every physical
position — the chrome bar's corner, the panel's inset — stays put. Write new
chrome CSS in logical properties (`margin-inline-start`, `float: inline-end`,
`text-align: start`); a `left`/`right` is a claim that the thing is a viewport
fact, not a text fact. Arabic's `tag` is `ar-u-nu-latn` on purpose: Western
digits and the `.`/`,` marks, because the dial's figures, the explainer's
source-form constants and every deep link are Western digits already, and a
bare `ar` answers differently per ICU release. Two rules when touching UI text. **State is an attribute, never
the text**: toggles carry `data-state="on|off"` (`setBtnState`), §72's
`aria-pressed` observer watches that attribute, and no code may compare
button text to `'On'`. **Display translates, values do not**: option
`value`, `data-cam`, unit and group names in `MECH_GRAPH`, persisted
state and deep-link params stay canonical English — `t()` only ever
reaches `textContent`, `title`, `placeholder` and `aria-label`. Numbers
go through `fmtNum`/`fmtInt` at the display layer only (German reads
`30,0 h` and `18.000 A/h`, French `18 000 A/h` with a NARROW NO-BREAK SPACE;
the stored value keeps its `.`). Locale is
reload-tier (§22's precedent), so there is exactly one path that builds
a localized panel. **What reaches the screen is measured, not the table**:
`node tools/probe-chrome-coverage.mjs` boots every locale and fails on any
string that still reads English — MISSING (no table has it: a locale landing
builds from an existing table's keys, so it cannot see one) or NOT APPLIED
(translated, but its display site never ran `t()` / `localizeTree()`, which is
what a section built after the one localization pass looks like). Run it at
every locale landing and after any change that adds UI text; it is not in a
workflow, for the reason page coverage is reported rather than gated. **The
native review every locale still owes has a packet**: `node
tools/l10n-review-packets.mjs --out DIR` builds the review page (English beside
each translation, a verdict and suggested wording per row) from the shipped
tables, and it FAILS when a `LOCALES` row has no entry in
`tools/l10n-review/questions.mjs` — so a locale landing writes down the terms
its record says a workshop may dispute, or `[]` to declare there were none.
The Explainer workflow gates it, and `pages.yml` publishes the sheet at
`/review/` on every deploy. **The static pages are localized too** (§73 tier two,
§95 tier two): `src/page-i18n.js` is the ENGINE — the walk and the swap, one
copy — and each page adds a dozen-line module naming its own tables
(`src/explain-i18n.js`, `src/primer-i18n.js`), one per locale, keyed by the
English source. Rich blocks are keyed by their normalized `innerHTML`, so a
sentence's inline markup travels with it. EDITING THE ENGLISH INVALIDATES ITS
TRANSLATION BY DESIGN: the key stops matching and that block renders English
until re-translated, which beats a stale paragraph confidently describing
changed prose. Never retype a key —
`node tools/explain-i18n.mjs --extract --page <name>` regenerates them from the
DOM. **The tool takes its locale roster from the page module's own
`allTables()` keys**, so adding a locale is one entry in that module's
`LOADERS` map and the harness cannot fall behind it; `MARKS` beside it is a
per-locale FACT (which characters that locale groups and points with), and a
missing row is a hard failure rather than a skipped check. `--check` is the gate and with no `--page` it checks EVERY page (0
unmatched keys, 0 markup/`<code>`/id drift, 0 number drift, and no label
overrunning its plate against the English baseline). **Number drift covers
the explainer's PROSE too**, not only its plate labels: a paragraph quotes
its identifiers inside `<code>` but carries bare numbers outside it ("at a
real 270°"), and those are compared as a MULTISET of digit glyphs outside
`<code>` — order-free, because a translation reorders a sentence. So a digit
the English spells out ("seven-leaf", "twenty-four") is written in words in
the translation too, never as a digit the English does not carry. Character
references are decoded first (`&frac12;` is ½, not the number 12). The rule
has a mutation control like the honesty vocabulary's: each run plants a
changed digit and a re-punctuated decimal in every SOURCE-page table and
FAILS if the comparison misses either, and the PASS line names what each
page's numbers were checked by.

**And since §241 it holds the HONESTY VOCABULARY, which is the first thing
here that reads a sentence rather than counting one.** A translation that
renders *modelled* as *simulated* does not read wrong — it reads fluent, and
it erases the one distinction this repo polices hardest — while the key
matches, the markup matches and the numbers match. So a CROSSED row gates:
the English asserts one of the two words, the translation drops it and
carries the other. State it any other way and the sentences built on the
CONTRAST ("the cam itself is MODELLED and not simulated") become the ones
the rule can never fail — which is what a first draft did, found by mutating
a row and watching the gate report it. A row with NEITHER word is ABSENT and
only reported, because a terse paraphrase and a dropped sentence look
identical from here. **`HONESTY`'s per-locale stems are held to the page's
own glossary**, the `modelled / simulated` entry each locale already
declares to its readers, so the table cannot invent a vocabulary the page
does not use; the run ends by naming how many rows that control verified,
and a locale with no row is UNGATED, not skipped (`MARKS`' rule next door).
The English matcher is a claim too and is deliberately narrow: widen it to a
bare `\bmodel\b` and it swallows the credit line's "Anthropic's AI model",
which all twelve locales render with their model-word and correctly.

Beside it, `block coverage` REPORTS a translated block far shorter than its
locale normally runs — the ruler is that locale's own median ratio (German
1.16, Korean 0.57, Chinese 0.34), one-sided because the high side is just a
quoted identifier surviving translation inside a short CJK block. It is what
found §241's truncations — fifteen (locale, block) rows over three distinct
English blocks, each stopping at a sentence boundary, one of them short in
ALL TWELVE locales and dropping "the cam itself is MODELLED and not
simulated" from every non-English reading of the page while every gate
stayed green. It does not gate — it cannot tell terse from truncated, and a
threshold tuned until today's tree is green is rule 1's "number that looked
right". **A translated header must
not wrap**: both bars are `position: fixed` above a constant body padding, so a
second line covers the first paragraph — every item is `nowrap` and the stamp
is the one that yields (ellipsis, then hidden under 820 px). German found it;
§116 re-measured all six locales × both pages × eight widths straddling that
breakpoint and added `tools/probe-116-locale-fit.mjs` (§208 ran it again for
the seventh, in both directions), which is also where the
chrome-bar and 150 px HUD-label numbers now come from — none of that is gated,
so it is measured on purpose rather than assumed.

A second instrument, `node tools/explain-quotes.mjs`, answers the
older question `explain.html`'s header promises — do its numbers still match
`src/*.js`? — comparing every quoted constant against the source (literals
and expressions it can resolve; the rest reported, never silently passed).
The same instrument holds `primer.html` to the OPPOSITE promise: zero source
identifiers, scanned as a reader sees the page (markup and text whole, a
script contributing only its string literals — machinery is not a claim).
Both run in one fast CI workflow, separate from the battery.

**The two pages disagree about numbers on purpose, and each page DECLARES its
rule** (its i18n module's `NUMBERS` export; the checker reads it rather than
assuming). The explainer's numbers stay in SOURCE form in every language —
identifiers being quoted, not quantities being read aloud, which is the one
place tier one's `fmtNum` rule deliberately does not apply. The primer quotes
no identifiers, so its numbers ARE quantities and tier one's rule applies
normally: German reads `0,024 mm` and `18.000`, and the gate compares parsed
VALUES, so the punctuation is free to localize and the quantity is not.

New feature → file it in `BACKLOG.md` in the private `timesim-roadmap`
repo, not here. Something already built is lying
about how a watch works → `TODO.md`. Both are written to be actionable by
someone who wasn't in the conversation; match that.

**Say "modelled" and "simulated" precisely** (README has the full
definitions): the MODEL is the description — geometry, derived constants,
declared structure — and *modelled* claims only that a thing is described;
the SIMULATION is the model advanced by causality through drive edges, and
*simulated* claims behavior is DRIVEN, not posed. Most honesty debt lives
exactly in the gap (a "simulation fiction" animates with no force path;
TODO 20's arming run WAS posed from its output and is now driven from its
input, pawl to ring — the worked example of closing that gap, not of
living with it). Claiming "simulated" for what is
merely modelled is the lie most of `TODO.md` exists to catch — don't write
it into prose either.

## Standing rules

1. **Constants are DERIVED from constraints, with the constraint written in
   the comment.** A number that appears because it looked right is a bug in
   waiting. `CLEAR_MARGIN = 0.15` is the *one* clearance margin — don't
   introduce a second.
2. **Angles travel the gears.** Never assign a display quantity that a real
   train would produce. The hour hand is not `minuteA / 12`; it arrives at
   12:1 because the tooth counts multiply to it. Hand-setting is derived
   forward from the crown through the keyless chain. Closing that class of
   shortcut is most of `TODO.md`'s history.
3. **Every new part is declared in `MECH_GRAPH`** (`src/inspect.js`) — what
   supports it, what drives it.
4. **The inspector battery is clean before anything lands**: support 0
   failures (and since TODO 184 a FASTENED edge — the frame's screws and
   riveted tenons, `FASTENED_EDGES` — passes only when its `FRAME_JOINTS`
   rows MEASURE engaged on the metal; touching is not fastening), graph clean, `axisEntry` **0 violations** (TODO 54/§127 — every
   ordered pair of pose axes reproduces the entered axis exactly, which is
   what makes a sweep's findings a function of the geometry rather than of
   `AXES`' declaration order, and what lets §127 sweep one axis per browser
   context; the leak tier beside it is a REPORT, not a gate),
   penetration within budgets (waived rows are
   accepted debt citing their TODO item, same convention as stockFloor),
   `alarmHandoffs` **0 unwaived** (every claimed contact of the §35
   arming run within ±tol of touch at both parities, or waived citing a
   TODO — currently every row measures green with zero waivers; do not
   widen a tolerance to green a row), clearances 0 violations, full
   `inspection { includeExcluded: true }` 0 FORBIDDEN,
   `undeclaredClearance` **controls PASS, 0 undeclared pairs under
   CLEAR_MARGIN, 0 regressed/stale/malformed debt** (TODO 164 — every unit
   pair neither EXPECTED nor IGNORED nor under a `CLEARANCE_BUDGETS` or
   `EXPECTED_CONTACT_FLOORS` row, held to `CLEAR_MARGIN` over the whole pose
   net the way `intraUnit` holds a unit's own pairs; `UNDECLARED_CLEARANCE_DEBT`
   is the arrival inventory, CLOSED: a row fails if its pair gets deeper than
   its floor or if the pair has cleared, and no row may be added — a newly
   undeclared pair blocks landing),
   and `sweptOverlap` **0 CONFIRMED** (§36 job B — hull overlaps are
   pose-confirmed before they count; `tight` and `refuted` rows are
   reports, not failures), and `stockFloor` **0 degenerate and 0
   unwaived** (§50 — a waived row is accepted debt citing its TODO
   item, visible in the report), and `intraUnit` **0 unwaived and 0
   unmatched selectors** (TODO 5/§121 — three tiers inside each unit:
   movers vs fixtures over EVERY unit, fixture pairs and cross-frame
   mover pairs inside `INTRA_TIER_SCOPE`, out-of-scope FF/MM rows
   reported; declared joints live in `INTRA_UNIT_CONTACTS`, a stale
   selector in that table is itself a failure, waived rows cite their
   TODO. Since TODO 191 it also holds `INTRA_UNIT_FLOORS` — two members of
   one unit held to a floor (`EXPECTED_CONTACT_FLOORS`' shape one level
   down, since the tiers gate only intersection); a row under its floor or
   resolving to no pair fails. **And since §182 the table is audited against the metal, not
   only against the mesh names** (TODO 104 tier A): a declared row does
   not waive an overlap, it SKIPS the pair before measurement, so a row
   describing a joint that is not there buys silence for whatever lands
   between the two parts. Every row is measured over the pose net and
   FAILS if its parts never come within `DECLARED_CONTACT_REACH` — a
   classifier between two measured populations, the fits at or under
   0.4491 and nothing at all until 1.2, not a physical bound. A row
   excuses a LABEL PAIR and a unit may carry several meshes under one
   name, so it is judged on the best matching combination; getting that
   wrong reported eight real joints as false. Rows no tier compares are
   REPORTED as their own class — a different defect with the same
   symptom — and a row whose two labels name one mesh is malformed and
   fails), and `assembly` **0 undeclared unwaived splits among
   `ASSEMBLY_SCOPE`** (§107 — a rigid group is one connected body;
   out-of-scope rows reported),
   and `expectedContacts` **0 unwaived, 0 unmatched selectors, 0 stale or
   malformed waivers** (TODO 6 — per-contact floors across EXPECTED pairs,
   the declared meshes excluded; since TODO 177 a waived row names its pairs
   in `only:`, measures nothing else, and drops them from its siblings — it
   fails when it meets its floor (stale) or has no `only` (malformed)), and `oscillator`
   **0 failures** (TODO 25 tier two — the hairspring's section is SOLVED
   from the balance's inertia so `√(k/I)` lands on `F_BALANCE`; the gate
   holds that solve true and holds the ribbon inside real hairspring
   stock, 0.02–0.04 mm. Change the spiral's plan — coils, radii, height —
   and re-solve; never re-target the beat to match a spring. Since §218 it
   also holds the BREATHING: every wind frame is the clamped–clamped
   elastica of one length of steel, measured on the published polylines;
   the section is fitted to the spring AS CLAMPED; and the overcoil is
   concentric — its centroid solve converged, the clamp ratio 1 to 1e-6,
   and since §221 the stud's reaction carrying no FIRST-order term (its
   odd part's order read off the solve, over 2 — an odd function has
   order 1 or at least 3 — with the flat spiral beside it reading 1 as
   the control). The pivot force at the performed and physical swings is
   a REPORT: §218 gated it under a tenth of a flat spring's at a 45°
   drawn swing, and at the real 200° it is ×0.102),
   and `equalisation` **0 failures** (TODO 32, closed whole by §104 — the
   going spring's torque law is DERIVED from its ribbon and the fusee cut
   against it: the set-up must land on an integer set-up-ratchet click,
   the level product springTq·r/K must hold at float noise over the
   reserve, and both mainspring ribbons' published sections must still
   describe the cut metal. The ALARM half is held too since §104: its
   80-click set-up on the arbor ratchet's integer detent, total wind
   under the ribbon's measured 4.25-turn usable ceiling, the governor's
   I_a solve landing the designed gap at the design wind point within
   the oscillator's 0.5% — solve the part, never re-target the beat —
   the poising ring's section inside real ring stock, the hammer's fall
   window at the fastest gap, and the cadence endpoints MEASURED by
   stepping the shipped tick law against the record. **And since §247 tier
   two the ENERGY COLUMN** — `going.energy`, the first rows on any record
   here that price friction: the released ½k(θ_full² − θ_setup²), the escape
   torque and the per-beat gross as identities at float noise, every stage's
   η in (0, 1] at each of `FRICTION`'s three corners, the corners ORDERED
   (favourable ≥ nominal ≥ adverse, which is what makes "holds at all three"
   a statement about a band), and the sustained-amplitude solve plugging back
   into the balance's spend, and since TODO 192 step 2 every pivot's bending
   stress at its service load re-derived and held under `SPRING_SIGMA_Y_PA` —
   the record's proof of what sized each pivot — §50's floor, or since TODO 193
   its LOAD, which binds the centre arbor once the ribbon is the strip it is —
   and since TODO 193 each mainspring ribbon's σ = M·a/I (= E·a·θ/L: the
   section's shape cancels, which is why cutting the strip moved k fourfold
   and the stress not at all) held to `MAINSPRING_SIGMA_Y_PA`, the cited
   alloy band's low end, each ribbon over it waived BY NAME in
   `RIBBON_STRESS_WAIVERS` and a waiver whose ribbon is under it STALE (the
   going ribbon's went stale the moment TODO 192 step 3 PROPORTIONED it — the
   thickness that lands full wind on the limit, the coils that half-fill the
   barrel — and was retired by the gate rather than by memory). Since
   TODO 217 the maintaining detent's HOLD sits beside them
   (`going.energy.maintainingHold`): the maintaining spring is a series member of
   the drive, so the face load peaks at the going torque whatever its stiffness;
   the cranked arm that carries it is re-derived (Winkler bending plus the whole
   load axial) and held under `SPRING_SIGMA_Y_PA`, and so is the beak's wedge at
   its kindest section — since TODO 218 the valley's own offset, its face flank
   relieved so the hold bears on the apex on the stud's line — with
   `HOLD_STRESS_WAIVERS` empty and a waiver whose member is under yield STALE, on
   the ribbons' rule. Since TODO 219 the spring itself is metal on the same row
   (`maintainingHold.spring`): a blade in a great-wheel crossing, of the
   ribbons' ALLOY and held to its low end — the one member besides the ribbons
   that is — with its floor re-derived from the NOMINAL corner, its run the worst
   recoil plus the margin (since §339 its click's own ride, crest back to face, under
   one ring pitch; so the ring's tooth count is the fewest whose recoil fits), and k, the preload and the blade's own compliance at float noise. And
   since TODO 192 step 4 the AMPLITUDE: the one 270° literal the spring could
   not sustain is two, each the solve read the safe way — `AMPLITUDE_CLAIM_DEG`
   its minimum rounded DOWN (126: adverse, vertical), `AMPLITUDE_PEAK_DEG` the
   largest swing the balance can REACH rounded UP — since TODO 216 the smaller
   of the solve's maximum and the KNOCK (311: `ESCAPEMENT_KNOCK`, 310.46° since
   TODO 226 step 3b closed the notch to the pin plus a shake and ground the pin
   to a D, where the impulse pin's section meets the banked fork's horn, solved
   off the blank's METAL outline;
   §218's peaks and the hack brake are priced there) — held on both sides and
   within a degree, so a solve that moves leaves neither behind. And since TODO 207 the swing the
   movement is DESIGNED to, `AMPLITUDE_TARGET_DEG` 200° held vertical at the
   NOMINAL corner (a serviced lever watch): the drum is as large as the plate
   carries (`DRUM_R_ACTUAL`) and the balance's rim (`BAL_RIM_F`) is the
   heaviest that still reaches the target — and since TODO 242 also starts
   itself (TODO 238's `selfStart`), per `RATE_TABLE` row, a faster rate
   carrying a lighter balance — held both ways: under it fails, and so does a
   balance one `BAL_RIM_STEP` heavier that would still reach it and start,
   weighed by the builder's own `balanceWheelDims`. A row whose lightest rim
   still cannot (36,000) carries a smaller WHEEL too (`balanceR`), held the
   same way one level up: on `BAL_R_STEP`'s grid below `BALANCE_R_REF`, and
   one step larger at the lightest grid rim the metal allows fails. Row 17 holds
   the NOMINAL corner clear of the knock in both positions (a watch that knocks
   as serviced is a fault); that the favourable corner's dial-flat energy would
   carry it past (455°) is listed in the record and REPORTED. Since
   TODO 249 row 18 holds the reset heart's slip ceiling to what the RUNNING train
   delivers at the fourth arbor (`going.energy.resetCoupling`, the adverse corner's
   stages to that arbor's pivots), never its lossless torque. `FRICTION` is the one place a coefficient the movement
   cannot measure may live, always as a band with its source, never a single
   number, and `MU_STEEL` is the adverse corner of every steel row by
   reference; `tools/probe-power-budget.mjs` computes the same column from the
   source TEXT and asserts the record against it, so the two readers of the
   same constants cannot drift apart in silence),
   and `restoring` **0 unwaived, 0 malformed, 0 stale, control PASS**
   (§48's no-spring audit, gated by TODO 29 — every part that RECIPROCATES
   either has a restoring element that exists as a mesh, is driven both ways,
   or is waived citing its TODO. §48's rule that the audit is a REPORT is
   kept: `ok` is always true and the rows are the product, so the gate holds
   only what can be held. **Its population comes from the §36 registry's
   `reversed` flag over `AXES`, so a part no axis MOVES is a part it cannot
   judge** — ship a mechanism with its own input and you must ship the axis
   that exercises it, or this passes it in silence. That is not theoretical:
   before TODO 29 no axis anywhere varied `alarmOn`, and the alarm lock —
   the movement's clearest no-spring case — was invisible for exactly that
   reason. Since §353 the flag is asked at each axis's OWN `n`, so an axis
   is sampled as finely as its author sized it: a fast excursion owes its
   axis an `n` that resolves it, and a periodic axis an `n` coprime to its
   period. **And since TODO 206 `two-way` is not taken on the declaration**:
   a two-way row names its two drivers (an input, a spring mesh, or another
   row) and fails when one is missing or leads only back round a loop of
   two-way rows, which is how the alarm link and the selector ring passed
   naming each other while nothing pushed the run toward armed),
   and `transfers` **0 malformed, 0 stale, 0 mismatched, 0 unwaived
   envelope misses, control PASS** (§137 — every corner is one of eight
   named idioms declared beside its metal with its force arithmetic, in
   TODO 16's format; the check re-verifies each row's own relations from
   the frozen payload and holds envelope membership against layout.js's
   declared windows — the 5–50 mN detent band is a CONSTANT now, never
   forkable. A waived row cites its TODO and a waiver naming a site with
   no envelope miss is itself a failure — the seed waiver, the lay
   shaft's, made a round trip on that rule: retired when §137's span and
   stroke corrections read the chain in-window, then restored citing
   TODO 79 when the shaft's rod-end overhang turned out to be a second
   series compliance an order softer than the tail. **A row whose figure
   an instrument also computes must ASSERT against it, not resemble it**:
   the same site then had its arithmetic corrected a second time — a
   minimum where series compliances ADD, reflected by n²/k — and now
   re-derives TODO 82's sum from live constants with a boot warning if the
   two paths part or a different member governs. Four earlier records of
   that one number were each honest on the inventory they had; the fifth
   had the whole inventory and combined it wrongly, which is the failure
   an assert catches and a careful reader does not),
   and `lubrication` **0 joints outside the table and its arrival inventory, 0
   malformed, 0 stale rows, 0 stale inventory entries, 0 stale waivers, controls
   PASS** (§247 tier one — every `MECH_GRAPH` bearing and mesh answers with a
   regime in `src/lubrication.js`, and the regime says which `FRICTION` rows it
   may be priced with, so the map and the energy column cannot disagree. A
   `friction` row cites its slip-torque derivation; an oiled bearing names an
   oil sink or carries a waiver against a filed TODO (`Balance :: bearing`,
   TODO 254) that goes STALE the day the sink is cut. `LUBRICATION_DEBT` is the
   CLOSED arrival inventory: it only shrinks, and a joint answered while still
   listed fails),
   and `modules` **the build's word true of the scene, controls PASS** (TODO
   298 — the tables are written for the build WITH every module, so a row
   naming metal a build did not cut STANDS DOWN, counted in its check's
   `standDown`, and only on the build's own word: a MODULE it did not build
   (`clock.modules`, the alarm under `?alarm=0`, its units declared in
   `MODULE_UNITS`) or a mesh its solve left uncut and gave a reason for
   (`clock.omitted`, each with that reason). Anything else missing fails as it
   always did. This gate holds the word true both ways: a built module's units
   all present, an absent one's all gone, every omission a mesh really missing
   from a unit that is there. Its controls feed the judge broken copies of the
   word. A new module adds its units to `MODULE_UNITS`. A new omission is pushed
   at the site that decides it, and never for a gap the build did not warn
   about: that is the silent hole this keeps shut),
   and `transmits` **0 unwaived ratio mismatches, 0 unwaived ORPHANS, 0
   malformed, 0 stale waivers, controls PASS** (§194 — does every declared mesh
   actually turn its neighbour by the amount the metal says, asked once PER
   DECLARED INPUT? A pair can be perfectly anti-phased and not be geared at
   all, which is why this is a different check from `meshPhase`. **A still
   driver is two answers and TODO 144 split them**: both members still means
   the input does not reach that chain, which is correct wherever a chain has
   one driver, and is REPORTED; a still driver with a MOVING follower is an
   ORPHAN — that member is turned by something which is not this mesh — and
   gates. It was reported for both until TODO 144, and the movement shipped a
   whole landing with the alarm setting train turning off a back-drive whose
   source TODO 117 had removed. The driven side is judged on its PATH, so a
   member that swings out and back cannot hide in a zero net),
   and `turning` **control PASS, 0 unwaived bars over `TURN_LD_MAX`, 0 stale
   waivers** (§233 — the THIRD slenderness, and the pair either side of it does
   not imply it: §50's floor asks whether the metal is thick enough to BE
   metal, §54's λ whether the member bends IN SERVICE over its free span, and
   this whether the bar bends UNDER THE TOOL over its whole length. §232's lay
   shaft is λ 27 and L/D 104. **The workpiece is the BAR, not the mesh** — that
   is the whole reason it is not a column on `stockFloor`: coaxial meshes at
   CONSECUTIVE stations are one piece of stock (the lay shaft is three meshes
   of L/D 54, 4.7 and 10.7, each passing alone), while a bush or liner
   CONCENTRIC with a shaft is a different part and is split back out.
   Roundness is the geometry's TYPE, never the census's `via` — `via` reads
   'axial' for a §36 REGISTRY REVOLVE, which means the part SPINS IN THE
   MOVEMENT and says nothing about a lathe. The axis is FOUND, by the property
   that a body of revolution is narrowest about its axis, refined by descent
   because this repo bakes rotations into vertices (assuming local +Y read the
   case spring bar's ⌀ as its 20 mm LENGTH); a direction that tilting does not
   widen is REFUSED as a disc rather than quoted. **The control is the
   load-bearing part**: measured ⌀ must equal CONSTRUCTED ⌀ over every plain
   cylinder, which is the only thing that caught either axis error — both were
   wrong in the safe direction, reading bars short and fat, and a check wrong
   in the safe direction is a check that passes. It GATES on arrival with all
   twelve failing bars declared in `TURN_WAIVERS` against TODO 145, on
   `stockFloor`'s convention rather than §54's report covenant: a thirteenth
   bar fails the build, where a report would have left it silent. **A pivot
   at the END of a bar is judged on its own length** (TODO 192 step 2): it is
   turned last against its own shoulder, so a member named in `TURN_END_PIVOTS`
   that reaches an end is measured alone and the body keeps the narrowest-step
   rule — by member, because inferring it from the outline moved 46 of 224
   bars, and by name it moves exactly the shouldered staffs. `needRest`
   (L/D 10–20, wanting a follower rest) and `ambiguous` are REPORTS),
   and `jumperMovers` **control PASS, 0 undeclared moving obstacles, 0 rows
   naming no mesh, 0 failing rows** (TODO 181 — `JMP_SITE` can only read the
   metal at the BUILD pose, so every obstacle that moves in the pose net
   carries a `JMP_SITE_MOVERS` row saying why that is safe: lawed at its law's
   samples, revolved into an EXISTING rotor entry with a measured slack, or
   bounded by its measured distance to the jumper's region, never under
   `CLEAR_MARGIN`. The table's structure warns at boot; whether a mesh moves
   needs a posed movement and is the battery's),
   and `slenderness` **0 stale waivers** (§54's report, reachable at last —
   its rows stay a REPORT by §54's own covenant and the unwaived residue is
   TODO 78's catalogue; what gates is a `SLENDER_WAIVERS` entry naming a
   unit with no over-ceiling row, so deleting a fix's waiver is
   structurally part of the fix),
   and `outlines` **controls PASS, 0 self-crossing rings, every extrude's
   authored shape readable** (TODO 100 — a cut outline is a simple polygon or
   it is not an outline. This one GATES its rows rather than reporting them,
   which was only possible once the movement measured clean: the pallet fork
   carried five crossings for as long as it existed (§175) and the column
   driver 31, and that one FILLED ITS PIVOT BORE (§177) because earcut
   resolves a folded ring however it likes. Both passed all 35 gates, both
   times. The third clause is the load-bearing one — the first version of the
   sweep read 3 geometries of 573 and answered `0 crossings`, so an EXTRUDE
   with no readable shape fails rather than being skipped; a cylinder never
   had a shape and is counted instead. It works at all because
   `ExtrudeGeometry` keeps `parameters.shapes` and `weldGeometry` now carries
   that reference through the weld. **Since TODO 187 it also reads the base
   plate**, which no label claims: `HELD_FIXTURES` in `inspect.js` holds it by
   its mesh name in `outlines`, `meshIntegrity`, the §152 digests and the
   fingerprint, and gates two things on it — 0 CROSS-RING crossings (two rings
   of one shape crossing each other, which is how TODO 172's first pocket
   draft opened the slab through every gate) and, in `meshIntegrity`, 0 open
   or non-manifold edges. Since TODO 198 the cross-ring tier GATES the
   labelled units too: its first run found the three-quarter plate and the
   geneva finger disc both cut that way, and both are now cut as rings that
   do not cross. `probe-187-plate-gates.mjs` re-cuts the
   draft and watches both go red), and `point sweeps` **0 broken, every
   LISTED point clean** (TODO 186 — the silent spec points, and since §308
   landing 5 a point that DECLARES its warning set and boots exactly it, swept
   and unioned by §152's rule; a finding keeps a point out of the validated
   set, a PR's ceiling may skip one but never passes it; see Inspecting), and
   `spec boots` **every declaring point boots exactly its declared set** (a
   warning beyond it, or a declared row that stopped firing, fails), and `plateSeats`
   **control PASS, 0 undeclared parts within CLEAR_MARGIN of the base plate, 0
   malformed or stale seats, 0 regressed or stale debt** (TODO 202 step 4 — the
   plate is a HELD fixture in no sweep's pairs, which is how a dozen parts sat
   inside its proud bevel under a green board. Every labelled mesh is measured
   against the plate's own metal over §152's pose net: within the margin it is a
   `PLATE_SEATS` row — pivot, planted, fastened, housed — or a row of
   `PLATE_CLEARANCE_DEBT`, the CLOSED arrival inventory TODO 209 pays down on
   `UNDECLARED_CLEARANCE_DEBT`'s rule; both tables are judged both ways.
   `probe-202-plate-tier.mjs` restores the proud plate and watches it fire),
   and `lineSpec` **controls PASS, 0 unwaived, 0 stale waivers or forks, 0
   malformed** (§70 steps 1–3, landed by §261 for the group it is about to fold — the one gate
   that asks whether the packaged MECHANISM is still the one designed rather
   than whether the movement fouls itself. Each `LINE_SPECS` reference in
   `inspect.js` is movement-independent rows, every derived row computed from
   its constraint in the table, every row MEASURED off the posed metal: the
   switch's drive line (tooth count to one-step carry), the lock that reads
   it (§183's rocker to the finger in the stop wheel) and the selector link
   that carries it to the ring (§229's lever to the stall the chain delivers),
   the latter two `inherits`-ing the wheel's rows rather than restating them,
   then TODO 236's release run, §278's strike (the cam through the lifting
   lever and the hammer to the gong, its fall and its window included) and
   §278's detector (the hour-carried reader and the set-carried notch, through
   the collar to the feeler's rock — the 1:1 carries its satellite fold must
   keep are rows; and the notch's RAMPS, TODO 259: cut to the drop law so the pin
   rides metal out of the notch, the posed pin's touching them a row; TODO 261
   made them two, the entry's run DERIVED from the exit's by the build's own
   `entryRunOf`, and led the floor by half its plateau so the trip — the full
   drop's leading edge — is ON the alarm hand, `ringAt` a row measured off the
   metal).
   **A reference may call the build's laws** (`clock.lineLaws`: the link's
   seat solve, pin arm and rim top — the functions the build itself calls), so
   no law is written twice. **A fold that moves a spec row fails unless a FORK
   declares it** (`LINE_SPEC_FORKS`): a fork overrides INPUT rows only, each
   with the constraint that forced it (`forcedBy`), and every derived row
   re-derives from the reference's own laws at those inputs; forking a law or
   an envelope, or forking with no `forcedBy`, is malformed, and a fork equal
   to its reference is stale. The link's as-built fork (the rod at 9.655 where
   §229 put it at 16, and the drive radius the site leaves) was the first;
   since §261's fold the link's reference is the SAME-SIDE lever, and the
   drive's fork (`straight`, crank B's arc through the line's two ends) is the
   second. An
   `envelope` row with a `bound` is one side of a window. Every reference
   carries its own control — the drive shifts the pin's line a known
   distance, the lock MOVES its rocker's post, the link its rod, the strike its lever's tip, the detector its reader's pin — and
   requires the reading to follow exactly; `probe-70-line-spec.mjs` sabotages
   the metal and the fork declarations and watches the gate name the rows
   each sabotage moved. Its first run found the trap again: the mean of a
   cylinder's vertices read its axis 0.0104 off, because the seam's vertices
   repeat. The lock's first run found the reason the gate exists: §183's
   recorded chamfer headroom was 0.328 and the metal's is 0.039. The link's
   found its seat solve discontinuous at the nose's own station and the
   nose 1.27e-5 off the gap floor on a rounded quotation of the rod's stroke).
5. **Parts near the low corridor consume `LOW_LINKAGE_OBSTACLES`** — the
   single source for that band's swept footprint.
6. **Boot is silent.** Build-time asserts `console.warn` with the achieved
   and required numbers; a warning at boot means something regressed.
   "Boot" ends on `main.js`' last line, where the live loop starts: a gate on
   the boot reads `__clock.buildWarns`, never the whole `bootWarns` buffer, so a
   runtime guard a starved live frame trips (the page under load, not the
   build) lands in `runWarns` instead (§338).
7. **A digest is a claim about the metal, so it is anchored like one.** §152's
   per-unit key must reproduce across two virgin boots — gated beside
   `fingerprint`'s — because a digest that drifts turns every skip taken on it
   into an unfounded one. Ship a part whose mesh is rebuilt lazily and it
   belongs on `DIGEST_ALWAYS_CHANGED`, not in a tolerance.

## Design priority — the mechanism outranks its accommodation

An ACTION GROUP is the set of members that carry one input to one output
through MECH_GRAPH's drive edges — pusher→pawl→column→…→ring,
crown→keyless→hands, striker→hammer→gong. When work on a group conflicts
with the space around it, the priorities are, highest first:

**P0 — Mechanical truth within the group.** Causality enters at the input
and arrives at the output through closed contacts. Every hand-off measures
shut (±HANDOFF_TRACK_TOL); every member's pose derives from the member
that drives it, against a surface that was actually cut; no coefficient
exists because it made the picture right — rule 1, at mechanism scale.
Instruments: alarmHandoffs-class contact checks, graph, the §48
no-spring audits.

**P1 — Structural truth within the group.** The members can do the job as
matter: sections derived from load paths (§54's ceiling and §50's floors
as consequences, not targets), lever ratios someone would DESIGN, stall
forces inside the spring and detent budgets — filed as arithmetic,
TODO 16's 1.5 mN vs 5–50 mN being the format. A ratio inherited from
routing is a defect even while every sweep is green.

**P2 — The group agrees with itself.** Members of one group must not foul
each other anywhere in the action cycle — the pair sweep structurally
cannot see this, so `intraUnit`'s three tiers (§121) hold it at the pose
net inside `INTRA_TIER_SCOPE`, and each group's own build asserts hold it
FINER than the net (the §120 saw⇄pallet cycle sweep, the stop-lever
lattice: the tier covers the class, the asserts keep the tight per-cycle
instances) — and
working-contact budgets are sized SMALLER than the strokes they police
(0.12 against a 0.19 travel graded touching, apart, and buried as one
measurement). A geometric impossibility inside the group — §34's radial
cardioid sweeping through its own follower's pivot — is a P0/P2 finding
and rightly forces redesign; that authority is exactly what unrelated
parts don't get.

**P3 — The group fits the movement.** Zero contact with unrelated
components across every axis. Still a hard gate to LAND — but resolved in
POSITION space: move the station, renegotiate the stratum (§51's
precedent), re-site the obstacle, re-solve the layout (§13/§22/§33
machinery). Forbidden resolutions: stretching or shrinking a lever arm,
opening a contact, thinning a member below P1, geometry that exists only
in a function, widening a budget or waiver. If no arrangement exists
without spending P0–P2, that is a LAYOUT problem to file and solve, not a
mechanism problem to absorb.

**Within P3, a LINK yields.** When two members contest the same space, the
one that only TRANSFERS motion (a link, reach bar, rod, crank, idler: no
structural duty and no working surface of its own) moves before one that is
STRUCTURAL (a plate, bridge, pillar, post, bearing) or that ACTS (a hammer
and its gong, a wheel's working teeth, a detent's face). A link is re-routed
around the member it meets, never the member around the link (the owner's
rule, 2026-10-28, first applied to the form cases' strike group against the
alarm pusher's reach). Re-routing a link is still a fold: its new path carries
the same spec quantities, and every part it adds owes its own P1 duties.

**P4 — Finish** (AESTHETICS.md), last, as now.

**Why this is written down.** §35 ran the order backwards. Three corridor
routes were torn out on collision grounds; the only region offering a
short beak tail was corridor-unreachable, so the tail grew to 26.79 — a
36.5× displacement gain "nobody asked for," a 1.5 mN stall force against
a 5–50 mN detent, and a run in which, measured, NO hand-off touched —
while every collision gate stayed green. The corridors were satisfied;
the watch was not. Unrelated collisions keep their veto over LANDING and
lose their authority over DESIGN: a corridor problem is solved in
position space, never in mechanism space.

**Order of work this implies.** Prove the group at P0–P2 first — in free
space if necessary, its instruments red until the contacts genuinely
close — then hunt the corridor at P3 with the mechanism's dimensions held
fixed. A P3 conflict discovered late moves the group or the obstacle, or
files the layout change; it does not reach back into the group. Waivers
exist only at P0–P2 and only citing a TODO with a fix path; P3 is never
waived, and never paid for out of P0–P2.

**Design in a line, fold to fit.** "Free space" made physical, the way
real calibers are developed: a new action group is designed as a
STRAIGHT chain, input at one end, output at the other, no corridors —
in the line it is structurally impossible to pay for packaging with a
lever arm. The quantities the line establishes (mesh ratios, arm
lengths, displacement gains, stall forces) are its LINE SPEC, the
reference the folded build must measure back to (§70 in the roadmap
files the instrument). Packaging is then a FOLD, and a fold's only
currencies are position-space: azimuth about a mesh point, stratum,
stations, and corners/idlers — each fold-added part a real part with
its own P1 duties (the motion-works arbor's bevel corners are the
template). A fold that changes a spec quantity goes red UNLESS it is a
declared FORK: a named copy of the reference spec whose changed rows
each re-derive their value from the movement constraint that forced
them, written in place — rule 1 at mechanism scale. Budget ENVELOPES
(detent force windows, §50 section floors) are inherited from the
reference and are never forkable: §35's 26.79 tail fails as a fork
too, which is the point. References are movement-independent, so a
proven mechanism can be re-integrated — or forked again — into another
layout.

## Running it

Use the `.claude/launch.json` preview config named `clock` (python3
`dev_server.py` on :8347). Never start a dev server by hand.

**In a git worktree, the preview server still serves the MAIN checkout.**
Worktrees live under the served root, so load the worktree's build directly:

```
http://localhost:8347/.claude/worktrees/<name>/index.html
```

**Since §338 landing 1 the build also boots NATIVELY**, with no browser:
`node --import ./tools/native/loader.mjs tools/native/boot.mjs ['k=v' spec]`
runs `main.js` unchanged in Node (`tools/native/host.mjs` stands in for the
GPU, the DOM, the network and the frames; the spec roster is
`src/spec-fields.js`, which index.html imports too). Build code that reaches
for the page while cutting metal (a new fetch, a DOM read) breaks that host;
`native-host.yml` runs `probe-338-native-boot.mjs`, which holds the
fingerprint and every SHAPE digest equal to Chromium's, and every unit's PLACE
within one `DIGEST_PLACE_Q` cell of it (the hash where it agrees, the raw
matrices where a value straddles a cell edge, which it reports); since §338
landing 2 the same across x64 and arm64 (`compare-338-hosts.mjs`).
**The build's maths is the repository's, not the engine's** (§338 landing 2):
`src/det-math.js` installs pure-JS fdlibm ports (`vendor/det-math.module.js`,
GENERATED by `tools/det-math-vendor.mjs`, never edited) over every
implementation-approximated `Math` function, because V8 versions disagree in
their last ulp and a few meshes changed vertex count on it. `det-math-boot.js`
is index.html's FIRST import and must stay first. **Never write `**` in a module
the build imports**: the operator is the engine's own pow, which no install
reaches, so `tools/check-det-math.mjs` fails on it (`--fix` rewrites it as
`Math.pow`). Change the maths only by re-running both generators
(`det-math-vendor.mjs`, then `det-math-kat.mjs`): the metal moves with it.
**Since §338 landing 3 the BATTERY runs natively too**: `node --import
./tools/native/loader.mjs tools/battery-native.mjs [--only a,b] [--report F]`
drives the same `BATTERY` table through `inspect.js`, each row judged by its own
`fails`, sharded over `--shards K` worker threads by the browser's own `COSTS` and
`partition` (`tools/battery-plan.mjs`, shared), and `tools/report-diff.mjs` compares two `--report`s leaf for leaf
(175,444 leaves identical between Chromium and native at landing). A new check
needs nothing native: it runs in both hosts the day it lands. A check that
genuinely needs a page carries `host: 'page'` in its `BATTERY` row, and the
native runner skips it by name. **A bounds tree never writes a geometry's
`boundingBox`** (`setBoundingBox: false`): MeshBVH's padded box made the AABB
pre-filter a function of what the page had rendered. Compare reports of the SAME
mode: a split run's census counters (the two extrema sweeps') differ from a
whole run's on both hosts, its verdicts never do.
**And since §338 landing 4 no POSE may amplify the maths**:
`tools/probe-338-pose-conditioning.mjs` boots beside the tree a synthetic engine
one ulp off on an eighth of its answers, and every §152 digest pose must move the
metal less than the PLACE budget (1 / (Q · poses · meshes · 16), so the net
expects under one cell straddle). A pose law that INVERTS a slow function — τ
from the great wheel's angle, which turns once an hour — multiplies a last-ulp
difference by 1/ω: pose such an instant where the metal stands still (a held
wind stands at the balance's REST, `MAINT_HOLD.restAtOrBefore`), never at the
inverse itself.
**Since §338 landing 5 a compiled kernel can answer the geometric primitives**:
`Kernel` in `inspect.js` is the one interface — `Kernel.distance` (closest
distance, landing 5) and `Kernel.intersects` (the boolean, landing 6) — and its
JS body is the REFERENCE and the default. **Since landing 8 that body is EXACT**:
`src/exact-mesh.js`, `tools/kernel/kernel.cpp` ported operation for operation,
so `--kernel wasm` (or `shadow`, which runs both and counts any difference) on
`battery-native.mjs` answers bit for bit what js answers. The kernel is built by
`tools/kernel-build.mjs` into `src/kernel-wasm.js` (GENERATED, byte-reproducible,
importing nothing; never edit it), and `probe-338-kernel-parity.mjs` holds the
two by `Object.is` (G3) — so a change to either is a change to both, and the
probe fails the one left behind. A new check writes its query in JS through
`Kernel` and lands; never call the compiled module from a check. three-mesh-bvh
still answers the POINT queries (`closestPointToPoint`, the parity raycast) and
builds the trees those use. **Since landing 7 CONTACT is exact**:
`meshesIntersect` asks whether the surfaces meet or stand under `CONTACT_TOUCH`
(1e-4, the running fit its arbitration always accepted). Every box gate in front
of a contact test skips only past `CONTACT_TOUCH` (`boxesCanTouch`), and no pose
is trusted raw any more. A flush seat reads as contact, which is why `intraUnit`
declares five more kisses. **And since landing 8 a 0 is a meet**: `meshClearance`
keeps `sampledVerdict` only for CONTAINMENT (a body inside another, which no
surface distance sees), never to replace a distance.
**And since landing 9 a morphing mesh's tree is REFITTED**: a new geometry with
the same vertex count and the same set of vertex triples (in any index order —
three-mesh-bvh reorders an index in place) takes its family's tree shape and only
its boxes are recomputed, which cannot move an answer (only exact boxes and
`PRUNE_PAD` decide one). `meshesIntersect` builds no three-mesh-bvh tree.
**Since landing 10 the kernel is C++23** (clang 18's, freestanding, no std):
vectors are values with constexpr operators, every triangle primitive is
constexpr, and the parity probe's analytic pairs are `static_assert`s, so a
broken primitive fails the BUILD (`kernel-build.mjs` compiles a mutant with the
pierce test cut out and requires it refused). A Vec3 operator is the scalar
expression the port writes per component: never reassociate one, or the port
and the kernel part by an ulp and G3 names it.
**Since landing 12 a NATIVE SWEEP ENGINE runs `inspection`, `clearances`,
`expectedContacts` and `undeclaredClearance`** (`tools/native-sweep/`, C++23 with
the standard library): JS poses through `sweepPoser` and sends the state a sweep
reads; the engine runs the check's loops with `kernel.cpp` itself compiled for the
host, DRIVES where the pose set depends on its answers (asking JS for each pose in
the JS sweep's order), and ASKS JS the three-mesh-bvh questions it does not port
(`sampledVerdict`, and `undeclaredPrune` in one batch per pose); each check is split
into a setup and a payload (`clearancesSetup`/`clearancesPayload` and their
siblings) that both sweeps call. `probe.mjs` holds each
leaf for leaf to its JS sweep, and since landing 13 `battery-native-sweep` holds the
whole `--sweep native` battery leaf for leaf to `--sweep js`, both on x64 and arm64 in
`native-host.yml`. Change a
ported sweep's loop and the engine owes the same change, or the probe names the
leaves it moved; the kernel stays ONE source for both targets (its portability
layer, never a copy).
**Since landing 14 the WHOLE battery job runs locally before a push**:
`node --import ./tools/native/loader.mjs tools/battery-local.mjs` boots the
build natively for every measurement the browser battery makes — the table's
shards and their anchors, boot B, the share boot, every `SPEC_POINTS` row and
every swept point — and hands them to `ci-battery.mjs`' own `assemble`, so its
gate list IS the `battery` job's (`ci-battery.mjs` runs its browser paths only
when it is the program, and exports the assembly half and the spec table).
`--sweep native` is the default when the engine's binary is fresh; `--only`
narrows it, and `native-host.yml`'s `local-preflight` runs it narrowed. It is
not the chrome, offline, boot-yield or the battery's probe jobs, and says so.
**Since landing 15 it is INCREMENTAL by §152's rule**: a whole run that passes
leaves a baseline in `.battery-local/` (gitignored), and the next run restricts
the five restrictable sweeps to the units whose key moved against it (on the JS
sweep: the engine has no restricted route), unions them back through `assemble`
and sweeps each point against its stored payload. Any change to the code that
produces inheritable rows (CI's lists plus the native sweep, kernel and host
files) runs whole and says why; only a whole, passing run writes a baseline;
`--whole` forces one.

State (camera pose, wind, τ) persists via the dev server's `/__state` temp
file, falling back to `localStorage`. **Back it up before clearing it** —
`GET /__state`, keep the JSON, `PUT` it back when done.

## Releasing

`release.yml` runs from the Actions tab only: it bumps the
major.minor.patch tag on the tip of `main`, publishes a GitHub Release,
and deploys the tagged tree to QA over SFTP, repointing the QA symlink.
`tools/stamp-release.mjs` (§28) stamps every asset URL with
`?v=<version>` so browsers can't serve stale modules — paths stay
deliberately RELATIVE (the web root may be the symlink itself; an
absolute `/<releases>/<version>/` rebase 404s the whole app). All
dev/CI dependencies live under `tools/` so the app itself stays
dependency-free, and the release payload excludes `tools/`.
Since §359 the stamper also strips the published copy's comments
(`tools/strip-comments.mjs`, proved token for token, lines kept), so it needs
`npm ci` in `tools/`; the source keeps every one.

`pages.yml` (§88) publishes to GitHub Pages in three
environments — `development` ← tip of `main`, `testing` ← the newest
release tag, `production` ← the `production` branch, which only that
workflow's `promote: <version>` input moves. **Every pointer is a git
ref**; nothing about which environment serves what lives in Actions
settings. Pages replaces the WHOLE site per deploy, so the workflow
rebuilds all three from their current pointers every run — a partial
deploy does not exist there, and that is why it is shaped that way.
`tools/build-pages.mjs` finishes each tree: it runs the same
`stamp-release.mjs` (the environments are stamped releases, not a
second kind of build — do not fork the stamper) and adds the
environment's own marks. A fourth path, `timelapse/`, is not an
environment: §242's film of the release series, committed built under
`timelapse/` and copied from the checkout, cut from every payload by
`payload.sh` and ignored by the battery — refresh it with
`tools/timelapse-capture.mjs` then `tools/timelapse-build.mjs`. A fifth,
`review/`, is §249's native-review sheet, and it is BUILT at deploy rather
than committed: `tools/l10n-review-packets.mjs --standalone` reads every row
from the checkout's translation tables, so it cannot fall behind them. A
failed build publishes the three environments without it and says so — the
Explainer workflow gates the same builder on every PR that can break it.

**The deployed payload is `tools/payload.sh`, and it is the ONLY
definition** — both `release.yml` (SFTP to QA) and `pages.yml` call it,
so the two deploys serve the same bytes by construction rather than by
two pathspec lists someone keeps in step. The rule is "the app,
`vendor/`, and the licences"; everything else is repository, not site —
every `*.md` (including `docs/`), `.githooks`, `.gitignore` and
`dev_server.py` are cut. Add a doc anywhere and it stays unpublished by
default, which is the intended direction. `test-geometry.html` DOES ship,
and §88 made it a third STAMPED document when it decided so — it had been
shipping unstamped since §28, the one page in a release whose URLs could go
stale. Ship a new page and stamp it in the same change.

Both deploys ASSERT both halves, because a pathspec breaks silently and
the symptom — a release quietly carrying the repo's documentation —
looks exactly like a healthy one: no doc may appear in the payload, and
`LICENSE` plus both `vendor/LICENSE-*.txt` must. That second half is not
paranoia: those files survive the `*.md` rule only by being
extensionless and `.txt`, and a build shipping vendored three.js must
carry its licences.

**`pages.yml` only ever runs from `main`, and that is load-bearing.**
Each environment's TREE comes from its own ref via `git archive`, but
that archive excludes `tools/` — so the STAMPER comes from the
checkout. `release.yml` therefore DISPATCHES the workflow on `main`
rather than `pages.yml` carrying a `release:` trigger, which would
check out the tag and make "which stamper built production" depend on
what woke the run. Do not add a `release:` or `push: tags:` trigger
back: besides the ambiguity, no tag predating §88 contains
`build-pages.mjs`, so those refs cannot build these environments at
all. The consequence to know is that the site is a function of the
three refs PLUS main's tooling — editing the stamper moves
production's bytes without production's ref moving, which is why
`offline.yml` gates that file.

**Anything served under a path shares its origin with the other two.**
Cache Storage is partitioned by origin, not path, so `sw.js` names its
cache for its SCOPE as well as its version; a flat name let each
environment's activation evict the others'. `tools/offline-check.mjs`
holds that: it stands up two stamped releases on one origin and boots
both offline. **`offline.yml` runs it on every PR that touches the app's own
files** (`sw.js`, the documents, everything under `src/` and `vendor/`, the
stamper, `build-pages.mjs`, `offline-check.mjs`) — separate from the battery,
which runs the source tree and so deliberately has no worker at all. **Its
precache gate is COVERAGE, not a count** (§96): every URL the offline journeys
request must be in the cache by `sw.js`' own rule, a module deleted from the
cache must be reported (its control), and the precache's size is only reported.
So a new page or a new dynamic import is covered only once a journey requests
it: add the journey, never a number. Run it by hand when iterating; docs-only
PRs skip it.

## Inspecting

Verify with `src/inspect.js`, not by eye:

```js
const I = await import('./src/inspect.js');   // worktree: /.claude/worktrees/<name>/src/inspect.js
I.start(__clock, 'inspection', { includeExcluded: true });  // poll I.status()
I.start(__clock, 'support');                                // 0 failures
I.start(__clock, 'clearances');                             // 0 violations
```

CI runs this whole bar on every PR that could move it (§52):
`.github/workflows/battery.yml` drives `tools/ci-battery.mjs` — headless
Chromium, plus boot-silence and a fingerprint-determinism double-boot.
`node tools/ci-battery.mjs` runs the same gate locally (needs `npm ci` in
`tools/` and a Playwright Chromium). It enforces rule 4; it does not replace
the focused checks below while iterating.

**"That could move it" is a `paths-ignore` list, and every entry on it claims
the battery cannot SEE that file** — markdown, the two static pages and their
i18n modules, `test-geometry.html`, `sw.js`, repository furniture. The list
never has to be complete, only true: `paths-ignore` skips only when EVERY
changed file matches, so an unclassified path still runs the job. Deliberately
absent, because four of them look ignorable: `tools/**` (changing the harness
is the change that most needs the harness), `.github/workflows/**`,
`dev_server.py`, `src/aesthetics.json` (the BUILD — `AESTHETICS.md` beside it
is documentation and IS ignored; the pair looks symmetric and is not) and
`vendor/*.js`. **The battery now holds that list true itself**: it walks
`index.html`'s transitive module graph and fails if anything the list ignores
is on it, and fails equally if it could not read the list — an empty list
intersects nothing and would otherwise pass for that reason alone. The near
miss it exists for is one character wide: `src/*i18n*.js` is the obvious glob
for the pages' tables and it also matches `src/i18n.js`, which `main.js`
imports. The check lives in the harness because editing the list touches
`.github/workflows/**`, which the list does not ignore — so the change that
could break it always runs the job that judges it.

**Since §200 the battery job's HOST is routed, and the rule is trust first,
variable second.** A pull request from a FORK runs on `ubuntu-latest`, always —
the repo is public, and a fork's PR runs its own workflow code on the host, so
the `runs-on` expression tests the head repo before it reads anything else.
A run the repository OWNER did not trigger runs there too — `github.actor`
against `github.repository_owner`, and on a PR's `synchronize` the actor is
whoever pushed the commits being tested. And the host is NEVER the default: a run
goes there only when the event asks — a PR carrying the `self-hosted-battery`
label or `[self-hosted]` in its title, or a dispatch whose `runner` input says
so — and only while the repository variable `BATTERY_RUNS_ON` (the label, and
the availability switch) is set; pushes to `main` always run GitHub-hosted. `tools/tart-battery-runner.sh` (the built path — a throwaway Linux VM per job
on Apple Virtualization, so the public logs name the guest, not the Mac) or
`tools/self-hosted-runner.sh` (bare metal) puts a runner under that label and
prints the variable flip it deliberately does not perform; the job
summary names the runner that took each run, and `status` ends in a READY /
NOT READY verdict to read BEFORE opting a PR in — a queued opt-in with no
runner waits a day in silence. **Since §251 the battery asks too**: a `route`
job owns the routing expression and, when it asks for the host, reads
GitHub's runner list (`tools/runner-ready.mjs`) — no runner online under the
label turns the run to `ubuntu-latest` (the nightly is skipped), and no
`RUNNER_READ_TOKEN` secret (Administration: read) means UNCHECKED and §200's
routing unchanged. `runner-ready.yml` asks the same question on demand,
with nothing queued behind it. Two consequences to know: the §152
baseline key carries the platform, and since a push NEVER routes self-hosted
the host's baseline is seeded by DISPATCHING the workflow on the default branch
with `runner: self-hosted` — or, since the nightly, by the `schedule` trigger that
fires that dispatch for you at 08:00 UTC on the host and is SKIPPED, never
routed to `ubuntu-latest`, when `BATTERY_RUNS_ON` is unset (this line used to
say the next merge re-seeded it, and no merge ever did; then that one dispatch
per merge was owed by hand, and nobody fired it — so since the host-seed job each
owner's push fires it, `seed-host` dispatching `host_seed: true`, which like the
nightly is skipped rather than run hosted when no host is ready); and a host's shard count is written on
the host (`--shards K` → the runner's `.env`), never in the workflow, because K
is a measured property of a machine. `docs/RUNNERS.md` has the rest.

Since §81 the harness SHARDS: it partitions the work across K browser
contexts by the measured `cost` column in `BATTERY` (`--shards`, default 3)
so the wall is max(shard) rather than sum(checks). That is sound because
`start()` calls `clock.resetInputs()` before every check, so no check can
observe which ones ran before it — **if a report ever moves between
`--shards 1` and `--shards 3`, the check that moved has broken that
invariant and is the bug.** Two rules follow. Keep the cost column
roughly true (`--report` writes the times back out as `ms`); a stale
number costs wall clock, never a verdict. And when a check gets much
faster or slower, re-read the partition before concluding anything about
the battery's wall.

**Since §127 the atom is a TASK, not a check** — a check whose outer loop is
`for (const axis of AXES)` declares `slices` and is scheduled as one task per
axis, so the wall is no longer floored by the slowest single check.
`inspection`, `clearances` and `expectedContacts` are split today (the two
extrema sweeps since §127 tier 2a landed alongside §152: their merge is a
per-row MINIMUM that keeps the winning slice's row verbatim, first axis
winning a tie — not `inspection`'s union — and what made them sliceable at
all is that the sweep engine's refinement decision now reads a per-axis
minimum rather than the cross-axis one, TODO 54's rule applied to the
engine's last cross-axis coupling; the query bound stays cumulative because
pruning is sound), and so is `undeclaredClearance` (TODO 164) — its own
shape again, EXTREMA-BY-PAIR-KEY rather than by row index, because a row
there only exists when a pair is under `CLEAR_MARGIN` and there is no fixed
table to align slices against; the tie rule is the same strict `<` in AXES
order. `--no-split` runs each whole and is the reference
the split must agree with, exactly as `--shards 1` is for the grouping. Three
things hold it up, and all three are gates rather than conventions: the
declared slice list is asserted to BE the page's `AXES` (an axis nobody sliced
would silently never be swept), every slice must produce a payload before the
merge runs (a dead shard would otherwise union into a clean report of work
that did not happen), and the merged payload is byte-identical to a whole
run's — `tools/probe-127-split.mjs` proves that on two axes in about a minute,
which is the loop to use while iterating.

**And since §127 tier 3 the harness can ASSEMBLE ACROSS PROCESSES.**
`--matrix i/N --tasks-out FILE` runs the browser half for the shards worker `i`
owns and writes what it measured, evaluating no gates and writing no report;
`--collect FILE…` runs the assembly half over those files — the same gates in
the same order, `--report`, and no browser at all. Nothing coordinates them:
`buildTasks` and `partition` are pure functions of in-repo data, so every
worker and the collector derive the identical partition independently, which
is what lets the collector NAME work that never arrived. The failure to keep
refusing is a healthy-looking smaller run, and it is refused three ways —
`every expected shard was collected` (a new gate that exists only under
`--collect`; in one process the shard list IS what ran, so the reference run's
gate count is unchanged), six THROWS for files that are not one run (wrong
format version, disagreeing shape, shards a worker was not owed, a shard or
task key arriving twice, workers restricted to different unit sets, a baseline
on one side of the seam only), and worker 0 alone carrying the indivisible
anchors — fingerprint A, boot B with the digest pair, the two rosters. **Since
§260 (Landing C) the spec-boot and point tiers are SPREAD**: `specOwner`
(round-robin by declared index) and `pointOwners` (LPT over `POINT_COSTS`, the
costliest bin on the LAST worker, away from the anchors) are pure functions the
collector re-derives. A row in the wrong file throws, and a row that never
arrived fails its tier's own gate by name. With one worker every row is worker
0's, so the single process runs both tiers exactly as before. **The single-process path is the
reference and must stay untouched**, exactly as `--shards 1` and `--no-split`
are, and the assembly half is CALLED by both paths rather than copied — a
second gate loop would be two definitions of standing rule 4.
`tools/probe-127-matrix.mjs` proves the three identities in ~11 min via
`--only`, a probe flag CI never passes (its key space is every declared check
and every slice a check declares — read from `BATTERY`, since a projected slice
has no `COSTS` row — and it throws on anything else). **Since §259 (Landing B)
`battery.yml` uses it**, on a pull request's opt-in (the `battery-matrix` label
or `[matrix]` in the title): the battery job becomes a matrix of two legs
(`--matrix i/2`, uploading their tasks files) and a hosted, browser-free
`battery-collect` job named `battery` gates. With no opt-in the worker list is
`[0]` and the job is the single process, unchanged. A host with fewer than two
IDLE runners refuses the split rather than running two workers in series.
**Since §263 a split run may SEED a baseline too**, so a hosted dispatch can ask
for one (`split: true`); a push stays the single process with §265's tiers jobs
beside it, which falls back to sweeping the tiers itself if its sibling dies,
where a dead leg fails a whole split. `--collect --digests FILE` writes the key worker 0's
§152 preflight read (the object one process writes, carried in its tasks file,
and refused when no worker read one), so the collector has the whole baseline,
report + digests + `points.json`. It seeds it through `tools/battery-seed.sh`,
the same rule the single process applies, and only when both workers recorded
the collector's own platform, because that is the cache key it writes. The
nightly and a self-hosted dispatch keep the single process. Whether a split is
worth asking for on a host is measured per host in `docs/RUNNERS.md`, never
predicted from a dev container.

**What makes slicing legal at all is TODO 54's canonical axis entry.** A slice
runs in its own browser context and starts from `resetInputs()`, so it can only
match a whole run if entering an axis reproduces that axis's poses whatever ran
before it. `setPose` assigns ONLY the keys a pose names, so before TODO 54 each
axis inherited the tail of the axis declared above it and every sweep's
coverage was a function of `AXES`' order. Every sweep now calls `enterAxis`
before each axis; the `axisEntry` check gates that over all 272 ordered pairs
and REPORTS, beside it, what used to ride through.

**Since §152 a PR run can be INCREMENTAL, and the rule is that a check runs
only when it can change its answer.** A sweep's verdict is
`f(geometry, pose net, check code)`. `unitDigests()` measures the first per
unit — SHAPE over the position/index bytes, PLACE over the per-mesh world
matrices, both at `digestPoses()`: a set DERIVED from `AXES` (every axis at
f ∈ {0, 0.5, 1}, unioned with the 13 canonical poses for the combined states,
52 total) rather than borrowed from the fingerprint — measured, the borrowed
set left 61% of moving (unit, axis) pairs blind to a pose-law change, and
`tools/probe-152-pose-coverage.mjs` demonstrates the miss and the catch. Four
units install a different geometry at a different pose, which is why every
pose is walked. The digest also carries the HELD fixtures' rows (TODO 187 —
the base plate), so the determinism gate holds them and a plate-only change
lands in the changed set by name; they are in no sweep's pairs, so
`pairsTouching` accepts the name and restricts to nothing of theirs, and the
checks that do read the plate always run whole. The pose net and the check code ride
file digests (`AXES` lives in `inspect.js`), and **any difference in
`src/inspect.js`, `tools/battery-checks.mjs`, `tools/battery-split.mjs` or
`tools/battery-union.mjs` runs the whole battery** — the four files that
produce or reshape inheritable rows; `tools/ci-battery.mjs` is deliberately
absent because everything left in it (spec points, gates, the partition, the
`COSTS` map) runs fresh every run and cannot stale a stored row. Measured,
the check-code rule voids 56% of merges, so the incremental path is
available on ~37% of them. The changed set narrows five sweeps through one
`pairsTouching` opt that **throws on a unit name it does not know**
(`resolveAxes`' precedent — a typo that matched nothing would report a green
battery of no work), and the restricted payload is **UNIONED** with the
baseline's rows before any gate reads it, so the bar is still the whole
movement's. `Chain` is unconditionally in the changed set: its mesh is
re-tessellated lazily and is path-dependent, which is why `fingerprint`
excludes it by name.

**The baseline is the push-to-`main` run, which already existed.** That
trigger is deliberately unfiltered and never incremental — a baseline must be
a whole verdict or errors would chain through the cache — so every merged tree
still gets a full battery, and `battery.yml` now keeps its `--report` and
digests under the commit SHA for the next PR to read. **That is also why there
is no nightly on the hosted platform**: §152 was scoped with one as mandatory,
and building it established that the push run bounds a key error to minutes
rather than a day and fires per merge rather than per date. The `schedule:`
that exists is §200's, not §152's — it seeds the SELF-HOSTED baseline, the
platform a push can never write, and is skipped when no host is available.
A single-process seeding run's job cap is 150 min (the push's until §263 split
it; the dispatch and nightly that seed a baseline share it since TODO 186; a
PR's is 125): the push is the
run that writes the hosted baseline, and three in a row were cancelled at 50
inside their last sweep, which left the tree with no baseline at all. It was
90 until green pushes reached 89 min and five of the last nine were killed at the cap.
150 is the slowest green run times the 1.66x same-tree spread `battery.yml`
measured, because the tail past a cap cannot be read. **Since §263 a split
leg's cap is 95** (a `split: true` dispatch): three green split runs walled
29.6–51.9 min, and 95 is the slowest leg (51.4 min) times the 1.77x spread those
legs showed across runners. 150 stays for every single process, the push
included. The PR's was 60, "the old
cap plus the point ceiling", until a WHOLE PR run, which is any PR after a
killed push or touching the check code, measured 73.8 min. 125 is that times
the same spread. Every uncertainty — no cache hit, an
unreadable file, a moved check-code digest, a union that cannot be justified —
resolves towards MORE work and says so in the log. `--no-incremental` is the
reference an incremental run must agree with, and `tools/probe-152-restrict.mjs`
proves on two cheap axes that a restricted run unions back to a full one byte
for byte.

**Since TODO 186 the silent spec points are swept too, and that is what lets one
join `src/validated-configs.js`.** Each `SPEC_POINTS` row marked `sweep: true`
(the non-identity points that boot silent; `reconf=1` needs none, its key is the
default's) gets `inspection`, `clearances` and `undeclaredClearance` restricted
with `pairsTouching` to the units its build changes, unioned by §152's own rule
(`battery-points.mjs`). **Since §308 landing 5 a swept row may DECLARE its
warnings instead of booting silent** (`expect: 'declared'`, `expectWarns` — a
list of warning PREFIXES, the rows' names, never their measured numbers): both
the spec tier and the point judge hold the boot to exactly that set
(`matchDeclaredWarns`), a warning beyond it reads `warns`, a declared row that
stops firing reads stale and fails, and the point's validated-configs evidence
names the set. It exists because every FORM build carries a filed row (§261's
depth cap; §186's form-case fit beside it until TODO 300) that is debt about the case, not a station out
of its window, and a judge that read any warning as `warns` could never let a
form build join the set however clean its sweeps came back; the arrangement is
the first such row. A push, dispatch or local run sweeps every point FULL —
against that run's default — and `--points-out` writes the whole payloads into
the cached baseline beside the report. **Since §264 a push's tier (and a hosted
dispatch's, and since §330 a hosted PR's) is MEASURED on a parallel job, and
since §265 its spec boots too — since the fan-out on TWO jobs, `battery spec`
and `battery points`** (`--tiers-only --tiers-part P`, one file per tier naming
its part, `TIERS_FORMAT` 3). Each is handed to the battery (`--tiers-from
SPEC,POINTS`, each fetched in the background by its own
`tools/battery-tiers-fetch.sh`), which judges them in its one assembly. Each
tier proves itself or runs in-process and says why (`acceptTiers` in
`tools/battery-tiers.mjs`): its file must be the format, name the part and carry
no other, be the same tree, and be the ONLY file carrying that part. The spec
tier needs one row per declared point, in order; it may be SPLIT with the
battery by `SPEC_HAND_STRIDE`, which the fan-out re-derived to 0 (both siblings
hand over minutes before the battery reaches them, so a boot kept there only
lengthens the critical path), the file must carry exactly the sibling's half,
and `mergeSpecHalves` re-proves the whole (`probe-tiers-spec-hand.mjs`). The
point tier needs the same point code, whole, every point full. A dead sibling or
a fetcher that gave up runs THAT tier here, so the worst case is the run as it
was. On the same path the post-battery probes run on hosted jobs of their own
from t=0: `battery probes` (case relief, casing path, back envelope, the lands,
the clearance witness, the geared Geneva's line and its record) and, since TODO
294, `battery geared invariant` alone, because its thirteen geared boots cost
more wall than the other seven together. Every job cap in that workflow is the
slowest wall the job's series supports times 1.66, rounded up, and `node
tools/cap-walls.mjs` is what reads it: the walls off the Actions API, the
running average and spread, the rows the series does not support, and whether
the number in the file is LOW. Re-derive a cap with that rather than by listing
samples in the comment — TODO 294 cost three pull requests learning that a wall
copied into prose goes stale the next time the job runs. The `battery` job's
last gate step reads BOTH jobs' conclusions off the run and passes only when
every one is `success`: anything else fails `battery` (the required check,
§259's rule that the job named `battery` is the one that gates) before
provenance or seeding can run. A probe job whose name is not in that step's
`NEED` list is a gate nothing enforces, so adding one means adding it there.
**Since §330 a hosted, unsplit PULL REQUEST takes the same fan-out**: its shards
stay incremental against the base's baseline, but its point tier is the
sibling's, swept FULL with no ceiling (the one the sibling path accepts), so it
drops `--points-pr` and `--points-base`. #866's single process spent 33.8 min
and its ceiling skipped two of the three points; on the fan-out the PR costs
four concurrent hosted jobs where it held one, and its minutes stay free (the
repository is public). **Measured on the first seven hosted PRs after it
(#882–#887), the fan-out walls 12.9–18.2 min**, the point tier its critical path
every time — no slower than the self-hosted host (13.9 and 17.7 min on #883 and
#885). **So hosted is the default and the host is a BACKUP**: a PR opts into
`self-hosted-battery` only when a hosted run cannot give a verdict (hosted jobs
queued, a runner lost mid-run, a failure only the hosted runners show and the
PR's diff cannot cause), never because its battery has not passed yet, and a
real failure is fixed, not routed around. Matrix, self-hosted and nightly runs
keep the probes after the harness, and no tiers jobs. Measured, §264 took the
push from 89 to 63 min. Since §263 a hosted dispatch may ask for the SPLIT
(`split: true`) instead, which spreads both tiers across its two workers, so the
tiers jobs run only on an unsplit run. A PR off the fan-out (`--points-pr`: a
self-hosted or matrix one) sweeps each point INCREMENTALLY against its own
stored payload, re-measuring only the units the PR moved in that point's build;
every doubt sends a point FULL and says so, and the PR's point tier is held to
`POINT_PR_BUDGET_MS` of wall — a point that cannot finish is SKIPPED, named
UNVERIFIED THIS RUN, never clean. Two gates: `point sweeps` fails a point that
died or could not be unioned (a FINDING does not fail it — an unlisted point
claims nothing), and the validated-configs gate fails a LISTED point that does
not sweep clean. Rows join only by `node tools/validated-configs.mjs --write
--points FILE` from a whole run's points file. `tools/probe-186-points.mjs`
proves both unions byte for byte, a broken point judged a finding, every
unqualified stored file sent FULL, and the ceiling never reading clean.

`--report FILE` writes every check's FULL payload as JSON. **That, not the
PASS/FAIL column, is what a performance change is accepted against**: a
gate reports only whether its failure list is empty, so a report that
moved while staying empty passes every gate and is still a regression.
§80 and §81 were both landed by diffing one of these before and after.

Use `start()`/`status()`, never `await` the sweep directly — full runs take
100 s+ and blow a browser-eval timeout. Do **not** pass
`yieldEvery: Infinity` to work around it: that removes the cooperative
yields and wedges the tab. Driving the browser through tooling changes the
arithmetic entirely — see the yield-throttling trap below before starting a
sweep that way.

### Finding the instrument before writing one

`tools/` holds 380 measuring scripts and this file names 77. The rest are named for the
SECTION that produced them — `probe-106-stud.mjs` records WHEN a question was
asked, not WHAT it answers — so the one you need is usually there and
unfindable. That is a correctness problem, not a tidiness one: §173 rebuilt
`probe-106-stud`'s free-disc stud scan from scratch, twice, and got it wrong
both times; the probe it never found warns about one of those exact errors in
its own header.

**`tools/INDEX.md` is the catalogue and it is GENERATED** — every summary is
that file's own leading comment, so it is the author's words and a probe with
no header shows up as silent rather than as described by someone who did not
write it. `node tools/index-instruments.mjs` writes it; `--check` fails if it
is stale and rides the Explainer workflow (fast, browser-free, about a
document). Grep it by **what you want to know**, never by section number — the
vocabulary drifts, so `stud` / `post` / `anchor` / `pillar` are the same part
in four sections.

The index also carries the split that decides how to read a result: **260 of
them are ACCEPTANCE tests** that exit non-zero, and **120 are REPORTS** that
print and leave the judgement to you. The column is derived from whether a
file can `process.exit` non-zero, so a report with a fatal path is filed as
acceptance — those say so in their own headers. A report saying `0 violations` has not
passed anything.

**`.claude/skills/instruments/SKILL.md` is the method** — how to search, which
kind to write, and the catalogue of ways an instrument comes back CLEAN while
measuring nothing (missing controls, the ground counted as an obstacle, a ray
cast from inside a solid, vertices mistaken for the surface,
`intersectsGeometry`'s asymmetry, tangency read as intersection, a rotated
bounding box). Read it before writing a probe; every entry cost this repo real
time at least once.

### Three blind spots, now partially instrumented

All three are written up in `TODO.md` (items 5, 6 and 164), and all three
produced real defects that every clean run missed. Each now has an
instrument in the battery — with known residue:

- **Inside a unit.** The pair sweep cannot see it; `intraUnit` (TODO 5,
  §121) checks all three derived pair classes over the pose net: each
  unit's movers against its own fixtures, fixture pairs (once — fixtures
  cannot move relative to their unit), and mover pairs ACROSS rigid
  frames (same-frame movers are one part, `assembly`'s connectivity
  domain). A MORPH COUNTS AS MOTION twice over — the mover signature
  carries `geometry.id`, and a morph is always its OWN frame in the MM
  clustering, or two matrix-still morphs would merge and drop out of
  comparison; see MODELING.md rule 6 before shipping another one.
  Residue, named: the FF/MM tiers GATE only `INTRA_TIER_SCOPE` (the
  alarm complex — 42 rows triaged against measured depths); everywhere
  else their rows are REPORTED (202 at §121, 174 since §182 fixed the
  tier loop's axis entry, visible in the payload, untriaged), and
  same-frame mover splits outside `ASSEMBLY_SCOPE` are §107's own
  reported residue. Transients between pose samples stay item 7's.
  **A declared joint is now audited too** (§182): the rows that BUY the
  skips are measured over the same net, and one whose parts never come
  within `DECLARED_CONTACT_REACH` fails. Its own residue is the 12 rows
  no tier compares — reported, because nothing measured there says where
  such a row belongs instead — and TODO 104 tier B, which would check
  that the joint is the KIND the row claims.
- **Anywhere between an EXPECTED pair.** `EXPECTED` is granted per unit
  *pair*; `expectedContacts` (TODO 6) holds the pairs declared in
  `EXPECTED_CONTACT_FLOORS` to `CLEAR_MARGIN` everywhere EXCEPT their
  named contact meshes. Only seeded pairs are covered — an EXPECTED
  pair without a floors row still gets the blanket excuse.
- **Anywhere in the movement, between two units neither declared nor
  already known to touch.** The pair sweep only classifies a pair the graph
  already claims CONTACTS or FORBIDS (`inspection`) or that a declared table
  names (`clearances`, `expectedContacts`); nothing swept "every OTHER unit
  pair" until `undeclaredClearance` (TODO 164), which holds that complement
  to `CLEAR_MARGIN` over the same dense pose net `intraUnit`'s tiers use, the
  units deduped to their nearest label the same §40 way. Residue, named:
  eleven pairs sat under the margin on arrival and are frozen in
  `UNDECLARED_CLEARANCE_DEBT`, each citing a TODO with a fix path (TODO
  166–170); a twelfth (R3, `Alarm release lifter` ⇄ `Alarm winding train`)
  was a real contact — the alarm release lifter run crossing the winding
  contrate — and was fixed in the same PR that added the gate rather than
  entered as debt (TODO 165 covers the separate `inspection`/`meshClearance`
  gap that let a crossing on that non-manifold mesh go unseen). No row may be
  ADDED by a later PR — a newly undeclared pair blocks landing.

If you are checking a residue case — two fixtures, two movers of one
unit, or an EXPECTED pair with no floors row — measure it yourself.

## `window.__clock` — the inspection surface

`setPose({ tau, crownPullT, leverEngage, tension, windAccumTurns, position })` forces
an exact pose, `step(dt)` advances deterministically, plus `render()`,
`tau`, `displayTime`, `dialEpoch`, `balanceRate`, `crownRotation`,
`setCrownRotation`, `P`, `plateR`, `dialRadius`, `labelEntries`, `scene`,
`camera`.

**Since §246 tier two the balance is DRIVEN, and only in the live loop.**
`step(dt)` integrates its equation of motion (`src/balance-drive.js`) and τ is
the escapement's count of its beats, so a probe that steps the movement sees the
rate the oscillator keeps, not exactly 1; `setPose` integrates nothing and poses
the balance from τ for its `position` (hanging the designed 200°, dial-flat the
energy column's 292°). `balanceDrive` reads the live state and the measured rate,
and `balanceDriveModel` hands an instrument the very constants the loop steps with.

## Traps that have cost real time

- **`setPose` ticks with zero dt**, so anything eased (the minute jumper's
  snap, `crownPullT`) cannot move under it. Use `step(dt)` in a loop when an
  ease has to run.
- **rAF throttles hard under automation.** A background pane drops to ~1 fps
  and `realDt` is clamped, so timed loops inside one browser eval measure
  nothing — the sim barely advances. Prefer `step()`; if you must observe
  `frame()` behaviour, sample across separate tool calls and force paints
  with screenshots.
- **So do the sweeps' own yields — and the fix has a cliff on both sides.**
  `sweepClearances`/`runInspection` stay responsive by pausing every
  `yieldEvery` poses via `setTimeout(0)`. An automated pane throttles that
  to ~1 s, so a default run is almost entirely *idle*: thousands of naps,
  hours of wall clock, and a status that reads `running` forever. Raising
  `yieldEvery` eats fewer naps but lengthens each blocking chunk, and too
  high wedges the tab — the same failure as `yieldEvery: Infinity`, just
  slower to arrive (384 wedged it; 64 is the value that works, clearances
  ~300 s and inspection ~46 s). Run the two long checks one at a time, not
  via `startAll`. None of this applies when a human has the tab in front of
  them: the default 16 is correct there.
- **`inspect.js` couples by string.** Every `MECH_GRAPH` / `EXPECTED_PAIRS` /
  anchors name must match a `registerLabel` name *verbatim*.
- **`dialFace` is Y-flipped**: dial-local `(x, y)` ↔ world
  `(P.dial.x − x, P.dial.y + y)`. The frame is turned 180° about Y, so a
  dialFace child's `rotation.z = θ` IS a world rotation of −θ — which means a
  display and the movement-frame arbor it is keyed to must carry OPPOSITE
  values to be the same rigid body. **That is the rule, and since TODO 115 the
  code follows it**: every dial-side display keyed to a going-train quantity
  takes the negated angle (`minuteHand`, `hourWheelGroup`, `smallSecondsHand`,
  `cannonPinion`, and — TODO 129, found after 115's own landing — `alarmTubeGroup`'s
  disarmed target), and a MOVEMENT-frame part keyed to the same quantity takes
  it unnegated (`secondsCamArbor`, which `movement.add`s) — the same seam read
  from the other side, and the error the fix had to correct in both
  directions. `reserveHand.rotation.z = -rsvArbor2.rotation.z` always did
  this and is `probe-coaxial-sense.mjs`'s fourth control. **Which frame a part
  is parented into is the whole question**, so check the `add` before the
  sign. The train's ABSOLUTE sense is the other half and it is one factor, not
  a sign per wheel: `MOVEMENT_SENSE` in `layout.js` — see the direction-guard
  entry below. **The enumeration itself can be incomplete, which is exactly
  what TODO 129 was**: nothing sweeps "disarmed, tau varying" (no axis poses
  that combination — the 'alarm' axis pins armed), so a fifth `dialFace`
  child keyed to the same quantity shipped unnegated and no gate saw it —
  and neither did anything see that the WHOLE alarm branch (release disc,
  back-drive, follower) had been pinned empirically to the hour wheel's old
  sign, so the alarm rang at 12 h minus the set time from #346 on. The
  branch reads the hour through ONE name now, `hourDialA` (the hour wheel's
  own dial-local write); a new alarm-side site keyed to the hour reads that,
  never `mwHourA`. And the measurement that cleared the trip in #356 was an
  instrument measuring its own hypothesis — TODO 129 records how.
- **Which way a train runs is ONE declaration, and there are TWO of them** —
  `MOVEMENT_SENSE` (the going train) and `ALARM_SENSE` (the alarm, a second
  MOTOR posed off `alarmStrikePhase` that reversing the going train does not
  turn) — both in `layout.js`. Every direction-committed cut derives from one of
  them: the escape wheel's club and its tooth PHASE, the pallet stones (a MIRROR
  of the whole stone assembly, not a sign — body side, slot, head walls,
  tooth-motion tangent and face normal together), the five saw/ratchet cuts, the
  fusee groove, both mainspring ribbons, the chain's wrap and its span's tangent
  branch, the drum's rotation, `windLocalAt`'s pay-out term, the maintaining
  click's tooth mapping, the keyless chain out to the crown (which reverses
  WHICH WAY YOU TURN IT to wind — a consequence of the gearing, walked through
  it rather than declared) with TODO 50's saw coupling re-cut and re-clocked,
  and `escapeAngle`. **Pose tables are direction-committed too** — a declared
  pose that means "backward crown", or an axis that sweeps one pitch of it, is a
  direction; left as a bare negative it sweeps the driving side on a reversed
  movement and measures poses the watch never reaches. Nothing in the battery measures a
  direction, so a half-landed reversal passes every collision gate in silence —
  which is why each of those sites carries a boot guard that measures its part's
  hand off the geometry it just cut and compares it against the declaration.
  **The recurring defect is ONE direction written down TWICE** — the groove and
  the wrap, the tangent branch and the hook, a saw and its analytic twin, the
  spur and the crown wheel — with only one copy carrying the sense; the fix that
  keeps working is one SOURCE, and the guard that keeps working measures a
  physical invariant both copies must satisfy (the chain lies in its groove, two
  pulleys on one belt turn together, a click climbs the ramp), never restates
  either copy. **TODO 115 is CLOSED**: all five regions are reversed and
  guarded — the escapement, the dial seam, the motor, the keyless winding
  chain and §47's winding arrest. Its last finding is worth carrying forward
  because it was not a sign at all: `linkOuterPtsNear` held a VERBATIM COPY of
  `buildChainLinkGeometry`'s frame law, so the metal releaned and the arrest's
  reach tables went on modelling the mirrored link. The frame is one function
  now (`chainLinkFrame`/`chainWalkFlip`) and the grep that proves it is that
  the pin-axis expression appears once in the file. A direction written twice
  is the usual defect; a whole LAW written twice is the same defect with a
  longer fuse. **The guards hold COHERENCE, not a first-principles
  derivation**: a part's relation to the sense (`SENSE_REL` beside its
  builder) is a fact about the metal as cut, and the assert makes the
  declaration and the cut move together. `node tools/probe-direction-guards.mjs`
  is what proves a guard fires — it MUTATES each site and boots the result,
  because a guard nobody has seen fire is a comment. Add a
  direction-committed cut and it belongs in that table; a row that comes back
  SILENT is an unguarded commitment, and one that comes back NO-OP tested
  nothing.
- **`updateMatrixWorld(true)` does not walk UP.** three.js recomputes that
  object and its DESCENDANTS from `this.parent.matrixWorld` exactly as it
  stands. Call it at BUILD time and the ancestors are still carrying the
  identity a fresh `Object3D` is born with, so a world quantity read through it
  comes back missing every ancestor rotation — silently, with a plausible
  number. TODO 139: `bevelCornerSpin` indexed both keyless corners that way and
  each stem-side member came out 0.13 of a tooth pitch wrong, because those
  mounts hang under a group carrying the stem's azimuth while the plate-side
  mounts hang off `keyless`, whose world transform IS the identity. One member
  of each corner wrong, by a different amount per corner, and every gate green.
  `getWorldQuaternion` / `getWorldPosition` / `updateWorldMatrix(true, false)`
  walk up — prefer them anywhere the answer is a world quantity. The audited
  residue is in the item: every other build-time site sits under `movement`,
  which is untransformed, so they are right for the wrong reason.
- **BOOT HAS NO POSE, so a claim about one cannot be a boot assert.** `main.js`
  carries a top-level `await loadState()` and then `tick(0)` to "seed correct
  initial pose before the first paint" — so by the end of module evaluation the
  movement stands at whatever the LAST SESSION SAVED, not at anything canonical.
  TODO 139 shipped a boot guard on a bevel corner's index and CI killed it on
  `offline`'s reload rows: silent on a fresh profile, half a pitch out after a
  reload, because every stem-side member rides `-windStemRot`. Moving it above
  `tick(0)` does not rescue it either — measured, the build pose and the rest
  pose satisfy DIFFERENT subsets of the three corners and no third pose exists
  there. Rule 6 is not "silent on a fresh profile": a build-time assert may hold
  a derivation (the achieved and required numbers), and anything needing a posed
  movement belongs in an instrument, which is why every battery check runs
  against `resetInputs`/`setPose`.
- **three-mesh-bvh crashes on non-indexed geometry** — build the other
  side's bounds tree first; indexing is a side effect of `bvhFor`.
  **Disarmed at the source by §81**: every mesh now reaches the scene
  INDEXED (`weldTree` runs once at the end of boot; `weldAssert` warns if
  one does not), so `bvhFor` gets a real index rather than bolting on an
  identity one. The defensive `bvhFor(src)` calls stay — the trap is
  disarmed, not the discipline, and a builder that ships after the pass
  can still re-arm it. See MODELING.md rule 7 before adding one.
- **An MTV cannot separate two INTERLEAVED combs, so it reports a whole tooth
  the moment they touch.** `mtvDepth` bisects the smallest TRANSLATION that
  clears a boolean intersection, and for a face ratchet — or any designed mesh
  — no such translation is small: clearing it means lifting one ring clean out
  of the other's valleys. Measured (TODO 115), the stem coupling's penetration
  row read 0.17, exactly one `toothH`, for a pair whose facing surfaces stood
  0.002–0.005 apart. The failure mode to fear is not the red: it is that the
  same row read GREEN on the reference build while sitting 0.0045 into the
  identical hairline, because its axis happened to sample poses where the rings
  never touched. **A pair that is MEANT to mesh needs a measure in its own free
  coordinate** — `sawRideDepth` bisects the slip ROTATION instead and reports
  arc at the mean tooth radius, which keeps it commensurate with the linear
  budgets. And a bisection that finds a search artefact looks exactly like one
  that finds a boundary, so the LINEARITY control is the load-bearing part, not
  the reading: pre-rotate by 0.02 and 0.05 and the answer must move by exactly
  0.02 and 0.05 (`probe-50-clutch.mjs`, its own tier).
- **A BVH distance is exact only in a RIGID frame.** A closest-point query
  reads in the queried tree's local frame, so a mesh carrying a scale (the
  jumper's lifter bar, the spring blades, the ribbons' `scale.z`) read its gaps
  in its own unscaled units; and three-mesh-bvh's pruning bounds are unsound
  under a non-rigid map even when the units come out right (TODO 159 measured
  a 2.35 over-read from putting the rigid tree first). Every distance path in
  `inspect.js` goes through `rigidFrame`, which bakes a non-rigid linear part
  into a cached geometry copy — use it for any new distance query, in a probe
  too. An incidence test (`intersectsGeometry`, a parity ray) is affine
  invariant and does not need it. `probe-159-frame-scale.mjs` holds it.
- **An OPEN mesh reads as a colliding one.** `meshClearance` guards its BVH
  near-zeros with `sampledVerdict`, which is a PARITY RAYCAST — it counts
  crossings, so it assumes the solid is closed. Build a body open-ended and
  the count goes odd, and the check reports contact with parts that are
  nowhere near it. Measured (TODO 27): opening the chain's rivets to drop
  four enclosed caps — 6% of that mesh's vertices — made `sweptOverlap`
  CONFIRM `Chain ⇄ Set-up work` against a spring **3.7 units away in z**,
  with not one chain vertex inside its box. **A face nobody can SEE is still
  a face the instruments READ**: cap every body, including the faces buried
  inside a joint, and look for cheap geometry somewhere that isn't load
  bearing for a check.
- **BOOT BREATHES NOW, and each of the six rules that follow is new.** Every
  part is still cut during `main.js`'s module evaluation, in source order; the
  wall was ~13 s on the SwiftShader container at §239 (25–27 s before its memo,
  after which `tools/probe-239-boot-profile.mjs` split the block by function and
  called it FLAT — nothing above 15%, which is why the remainder was yielding
  and not more speed) and is ~20 s at §266, the build having grown. What changed
  is that the evaluation HANDS THE THREAD BACK, at seams: `await breathe(n)`,
  budget `BREATHE_MS = 40` — the
  platform's own 50 ms long-task threshold with the margin taken OFF, because a
  seam is chosen against the budget and lands on whatever the machine gives it.
  Measured: the build held the thread **12,474 ms** in one stretch before and
  **351 ms** at worst after, over 146 hand-backs; a dispatched key was answered
  in 10,144 ms at worst before and 843 ms worst / 61 ms median after.
  `tools/probe-239-boot-yield.mjs` gates it against a control that rewrites
  `BREATHE_MS` to `Infinity` in flight — same statements, same clock reads, no
  yields — and `__clock.boot` publishes what the build actually achieved. The
  probe also COUNTS the seams in the source and prints the number, which is the
  one to quote: this entry said 173 for as long as it took the file to reach 203.
  **Since §266 landing two it runs in CI**: `.github/workflows/boot-yield.yml`,
  on every pull request touching `index.html`, `src/` or `vendor/` and every
  push to `main`, always on `ubuntu-latest`, because the ceilings are a
  property of the host. They are that host's: the slowest of twelve runs times
  1.66, written beside each. HELD (550 ms) is the sharp gate and the build's own
  number. Long task (3,900) and input ack (3,850) are backstops, because on CI
  the worst of each is always the first composited frame, 1.2–2.3 s by runner.
  A slow dev container can fail those two on a healthy tree; read the held line.
  **A fixed-length bisection over a MONOTONE function goes through
  `bisectSure`** (`src/bisect-sure.js`, §357): the same midpoints and the same
  last bit as the plain loop, with the settled ones not evaluated. A function
  that is not monotone keeps its plain loop.
  **A search whose answer is plain data may go through `answer`**
  (`src/answer-tape.js`, §358): this tree always derives it, and a RELEASE
  reads it from a record `tools/saved-answers.mjs` wrote and proved by booting
  both ways. A solve with a second output (a `let` it lowers, a count it
  bumps) returns that with its answer, or a release loses it. Never commit a
  filled `src/saved-answers.js`.
  **A seam must be in an ASYNC CONTEXT and at a STATEMENT HEAD.** The module
  body and top-level bare blocks already are; an IIFE has to become
  `await (async () => {…})()`, which six of them did. `await` mid-expression is
  a different program, so the seams were placed off an acorn walk of the real
  AST rather than a line regex, and every placement was parse-checked.
  **A seam inside a hot loop is a defect, not a tuning question.** `breathe()`
  reads the clock on every call, so a site reached 383,847 times — the back
  envelope's triangle walk — would pay 383,847 clock reads for no yield at all.
  The rule is a loop-depth cap plus the site's MEASURED hit count, and where a
  callback stood in the way (`movement.traverse` in `BACK_ENVELOPE`) the walk was
  opened out into a `for` over a collected list, which is the only shape that can
  yield between meshes.
  **NEW BUILD CODE BRINGS ITS OWN SEAMS, and §266 is what happens when it does
  not.** Code that landed after §239 landed with none, nothing ran the probe,
  and `main` was holding the thread for 3 s at a stretch (5.1 s at worst along
  the way) when a feature question happened to measure it. Chrome's dialog
  fires at a few seconds. A builder whose cost is a LOOP takes a seam at the
  head of the loop whose iteration is cheap enough to carry one; a greedy pass
  in source order cannot find that site for you, because the cost it sees sits
  in the inner loop that is too hot to seam. A SINGLE CALL longer than the
  budget cannot be split from `main.js` at all, so it becomes a generator in
  `geometry.js` that `yield`s between steps of its own arithmetic
  (`makeGenevaFingerSteps`, `makeHairspringSteps`, `genevaCrossOutlineSteps`,
  `weldTreeSteps`),
  with `drainSteps` as the synchronous wrapper for every caller that does not
  yield, and `main.js` resumes it with `await breathe()` between steps. The
  steps are the same arithmetic in the same order, and the fingerprint holds
  that. Measure the result with `probe-239-boot-yield.mjs` before landing
  anything that adds build work, and place seams along the EXECUTION timeline
  rather than down the source: a loop that already carries a seam reads as one
  unsplit stretch to a source-order pass (§266's second catch-up).
  **AND A YIELDING BUILD CAN BE INTERRUPTED, which is a failure class that did
  not exist before.** Every listener this file registers is registered PART WAY
  THROUGH it, closing over constants the lines below have not declared yet — so a
  key pressed at second four of the build reaches a handler whose `const` is
  still in its temporal dead zone. `BUILD_GUARDED_EVENTS` stops the build's own
  events at the window in the capture phase until `releaseBuildInputGuard()` on
  the last line, and a `resize` the build swallowed is REPLAYED there rather than
  lost. Add a `window.addEventListener` or `document.addEventListener` to
  `main.js` and its event belongs on that list; the probe dispatches a key after
  boot and fails if it does not arrive.
  **AND EVERY SEAM IS A ROW IN THE BOOT BAR'S TABLE (§267).** The boot screen's
  bar reads, per seam VISIT, the share of the build a measured boot had spent
  there, from `src/boot-progress.js`, which is GENERATED. So write a new seam
  BARE, `await breathe()`, and run `node tools/boot-progress.mjs --write`
  (three boots, a few minutes): it gives the seam the next free id and
  re-measures the table. Never retype an id or edit the table.
  `--check` is browser-free and runs in `boot-yield.yml`. It fails on a bare
  seam, a duplicate id, or any seam added, removed or MOVED against the table's
  order, so §266-style re-placement owes a regeneration too.
  `tools/probe-267-boot-progress.mjs` holds the bar to the true elapsed
  fraction on the CI host: 4.5 points on average, and 17.5 at worst as a
  backstop, because the worst moment on every host is the first composited
  frame. The raw seam ordinal is the control the average must fail.
  A trap it measured: while the build runs, the PAGE'S TIMERS STARVE, because
  `scheduler.yield()` continues ahead of freshly posted tasks. A
  `page.waitForFunction` poll or an in-page `setTimeout` therefore resolves only
  once the build is done, even though key events are answered within 40 ms.
  Read mid-build state from `__clock.boot.progress` afterwards, or from a
  screencast.
  **And the boot screen does NOT retire.** One ~950 ms block survives on this
  container and it is not the build: measured with `BREATHE_MS = 0` (2,958
  yields, every one of the others 6 ms or under), it is the first composited
  frame with a live WebGL canvas under software GL — work the old build simply
  deferred until after the 13 s. So §238's screen still lives in `index.html` (a
  module cannot be on the glass before the block it covers), the entry script
  still yields a frame before it imports `main.js`, and **every animation on that
  screen is still on `transform` or `opacity` alone** — which Chromium ticks on
  the compositor thread whether or not the main thread is free. Animate a `width`
  or a `left` there and the screen freezes while still looking perfectly correct
  in a screenshot; for the same reason the delayed second line rides an
  `animation-delay` and never a `setTimeout`. `tools/probe-238-boot-screen.mjs`
  holds all of it, and records the trap that sent it to a CDP screencast:
  `page.screenshot()` needs the page's main thread, so it TIMED OUT during the
  block. The entry being a dynamic `import()` is also why the boot-failure
  surface is written by hand — a rejection is not a throw, and
  `window.__bootError` (TODO 30) is what the battery reads when a build dies.
- **Metals are `metalness ≈ 1`** and render black without `scene.environment`
  (a procedural PMREM studio). Any new page needs the same.
- **Camera preset tweens run ~0.9 s** and overwrite scripted camera writes
  each frame until they converge.

## Conventions

Branch for the work; don't commit to `main`. Commit messages explain *why*
the number changed, not just that it did — the reasoning is the artifact.

**Messages to the owner are written to `docs/COMMUNICATION.md`.** The owner
directs this project and is coming up to speed on its engineering, so a chat
reply, a question or the top of a PR body is pitched at their level in three
subjects (watchmaking, mathematics, this code base), read from the private
`docs/READER_PROFILE.md` in `kelaiem/timesim-roadmap` or, where that repo is
not in the session, at the guide's defaults. Three rules carry most of it. **A
term above their level is defined inline, in the sentence that uses it** — the
plain thing first, the identifier or § number after it, never alone. **A
choice or workaround names the constraint it serves and says HARD or SOFT**:
"needed because without it we would break X, which exists so that Y; the cost
is Z" — and the owner is never asked whether to break a hard one. **Options
are rated on the same four yardsticks** (the watch, the cost, the risk, the
future), the decision and the recommendation first, a proven design to reuse
listed before a new one. It governs what the owner reads, not source comments,
the record or commit messages. An agent that defines a new term for the owner
or learns one is known updates the profile's ledger.

**PRs are written to `.github/pull_request_template.md`**, which GitHub
prefills into the body. It is a LAYOUT, not a checklist to satisfy: the
commit-message rule one level up, so "What this changes, and why" wants the
CONSTRAINT each new or moved number derives from (rule 1), not what it was
changed to — the diff already says that. Four things about it that are easy
to get wrong, all of them written in the template's own comments:

- **A section answered "none" is worth more than one quietly deleted.** "No
  new waivers" is a claim someone can check; a missing Debt section is not.
  Delete only what genuinely does not apply.
- **Paste the instrument lines with their numbers**, and say WHERE the battery
  ran — CI and local are different evidence, and CI runs the
  ubuntu-latest/SwiftShader path nothing else exercises. For anything that
  could move a report, `--report` diffed against the base is the acceptance,
  not the PASS/FAIL column (see Inspecting).
- **No box skips the battery.** A PR body cannot skip a job — only
  `battery.yml`'s trigger can — so that section records an OUTCOME. If the
  path filter took the job out, name the invariant that makes the change
  unable to move the built scene; if you think it ran and should not have,
  that is a change to the filter in its own PR, not a skip taken here.
- **The Record section is this file's reconciliation rule as a checkbox**:
  `TODO.md`, `docs/BUILT.md`, `explain.html` — whichever the change owes.
- **The Branch section says whether the branch is finished.** The owner
  deletes merged branches by hand, so the author declares it: `finished`, or
  `continues` with what lands next and where. `node tools/branches-finished.mjs`
  is the report the owner runs before a cleanup (merged, no roadmap row, no open
  PR, never `main` or `production`); it deletes nothing.

Keep the template and this file in step. It cites standing rule 1, rule 4's
instruments and the session-link rule below; edit one of those and the
template is the second place to look.

**A green check is green against the base it RAN on, not the one the PR merges
into.** CI tests a pull request's merge with `main` as `main` stood when the run
started, nothing re-runs it when another landing moves `main`, and this
repository requires neither up-to-date branches nor a merge queue (§271 files
the queue). So two landings that are each green alone can merge red, and TODO
233 is the one that did: the Latvian tables (#619) last synced `main` before
§221 (#617) rewrote ten English blocks, merged after it, and the Explainer check
read red on `main` until #611 re-keyed them. **So a PR that carries locale
tables, or rewrites the English of `explain.html` or `primer.html`, re-merges
`main` immediately before it merges whenever `main` has moved since its last
run, and merges only once the Explainer check is green on that head.** A
translation is keyed to English that any concurrent landing can rewrite, which
makes it the one artifact here that goes stale without a line of it changing,
and the check that catches it takes minutes rather than the battery's hour.
This is a partial guard and says so: it closes the race only for the PR that
follows it, and only while someone remembers. The repository setting is the
whole fix.

**Never put a session link in a commit message or PR body.** No
`Claude-Session:` trailer and no `claude.ai/code/session…` URL — anywhere in
this repo's history or pull requests. A `Co-Authored-By: Claude` trailer is
fine and welcome; the session link is not, because it leaks a private
session identifier into public history. This holds regardless of any default
tooling behaviour that would otherwise append it.

**This one is enforced, not just asked for**, because the tooling appends it
by default and a convention loses that argument every time.
`.githooks/commit-msg` PURGES both patterns from commit messages — it strips
rather than rejects, so nobody is trained to reach for `--no-verify` (which
would skip the `BACKLOG.md` guard next door), and it reports on stderr what
it took out. `Co-Authored-By: Claude` is untouched. A hook cannot reach a PR
body — that text is composed on GitHub after every hook has run — so
`.github/workflows/purge-session-links.yml` covers the other half: it FIXES
the body and title in place, and separately GATES commit messages, failing
with the offending SHAs. Fix-vs-gate splits on who can act: CI may rewrite a
PR body, and must never rewrite history behind a contributor.

When a `BACKLOG.md` entry lands, reconcile the entry with what was actually
built rather than only marking it BUILT — then move the whole section from
the private roadmap repo into `docs/built/NNNN.md` here, which is the public
record; a plan left describing an abandoned approach is worse than no plan.

**§ numbers and `TODO.md` item numbers are permanent IDs, and they are
CLAIMED, not counted.** Never reuse or renumber them: source comments cite
shipped sections as `BUILT §N` (`src/main.js`, `src/state.js`,
`src/inspect.js`), `TODO.md` cross-references items by number, and commit
messages cite both — so a duplicate silently breaks every one of those
references.

The old rule was `max(§ in the roadmap repo, § in docs/BUILT.md) + 1`, and
**it cannot work with more than one branch open**: each branch reads the same
max, neither can see the other's claim, and nothing detects the collision
until long after both are written. That is not hypothetical — `main` merged a
column-wheel audit as TODO 90 while `fix/case-openings` carried a band-bore
item also numbered 90, filed a day earlier; and two branches were on §173 at
once. Both sides followed the rule correctly.

Allocate with the tool instead, which reads every ref it can see rather than
the one you have checked out:

```bash
node tools/claim-item.mjs --namespace TODO --title "What it actually does"
```

It writes `docs/item-numbers/<NS>-NNNN.md` — one file per number, so two
branches claiming the same number create the same PATH and git reports an
add/add conflict, while different numbers merge silently. That file is the
reservation; the item's content lives in its own file, `docs/todo/NNNN.md` /
`docs/built/NNNN.md`.
`tools/check-item-numbers.mjs` gates it in `item-numbers.yml` (the hook only
warns — see `docs/item-numbers/README.md` for why, and for the residue the
scheme does not cover).

**`TODO.md` and `docs/BUILT.md` are INDEXES since the split**: each item or §
is its own file, verbatim, opening on its `## N.` / `## §N` heading (a §
with several landings or parts keeps them all, in order, in one file), and
the table in each index is GENERATED between two markers by `node
tools/item-docs.mjs --write`. The single files had reached 2.2 and 2.5 MB,
past what the GitHub app opens, and every branch appended to the same end.
`--check` rides `item-numbers.yml`: every file carries its own number's
heading and no other's, neither index carries an item heading, and the
index is current. The claim tools read headings through `itemText`, the
files concatenated, or the old single file on a ref cut before the split.
An item's State column is its heading's (`— DONE`, `— CLOSED (§n)`); where
the heading is silent the index shows the hand-written table's
(`docs/todo/STATUS.md`) and marks it †, so close an item in its HEADING.

`BACKLOG.md` must never be committed here — `.gitignore` excludes it and
`.githooks/pre-commit` hard-fails on it. Enable the hook once per clone:
`git config core.hooksPath .githooks`.
