// src/geometry.js — horological geometry builders (Agent A).
// Every builder returns a THREE.Group (or Mesh) built lying in the XY plane,
// centered at the origin, rotating about local +Z. userData.r = pitch/functional
// radius where meaningful. Real tooth profiles via Shape/ExtrudeGeometry.
import { answer, answerFor, answerSteps } from './answer-tape.js';   // §358
import * as THREE from 'three';
import { MATS, CRYSTAL_GLASS, SAPPHIRE_IOR, DIAL_GLASS, XRAY_CLEAR, CASE_POLISH_ATTR, ALLOY_COLORS, STEEL_FINISH } from './materials.js';
import { aesthetics } from './aesthetics.js';
import { tongsAt } from './slide-cam.js';
import { bisectSure } from './bisect-sure.js';
import { freeCoilLength, ribbonFrameLength, RIBBON_K_MAX, barrelDims, solveRibbon, barrelArborR } from './ribbon-solve.js';   // TODO 291 / §339: the ribbon's laws, pure, so a line spec can call the build's own solve in Node
export { freeCoilLength, ribbonFrameLength, RIBBON_K_MAX, barrelDims, solveRibbon, barrelArborR };
import { STOCK_MIN_U, CLEAR_MARGIN, PIVOT_BORE_CLEAR, SLENDER_TARGET, FORK_BEVEL_FRAC, UNIT_MM,
  mmForArcmin, RESOLVE_ARCMIN, IDENTIFY_ARCMIN, GLANCE_ARCMIN, CAP_PER_EM, MOVEMENT_SENSE,
  CASE_LUG_T, CASE_LUG_EDGE_R, CASE_SPRING_BAR_D, CASE_SPRING_BAR_TIP_D, caseLugPlan,
  balanceWheelDims, convexHull2, discLessConvex, unionLoops } from './layout.js'; // §50/TODO 12: build to the stock floor; §25 D's flat top clears the margin like everything else; §54's build-to proportion caps the fusee crest (TODO 40); §188's hand stock is a mm quantity; §190/§280: the lug/bar stock and the lug's one outline law

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function pitchRadius(module, teeth) {
  return (module * teeth) / 2;
}

// ---------------------------------------------------------------------------
// §81 tranche A — THE EXACT WELD
//
// The big meshes here come from `ExtrudeGeometry`, from `toNonIndexed()` and
// from hand-written triangle soup, and all three emit NON-INDEXED geometry:
// every triangle carries its own three vertices, so a contour vertex is stored
// once per adjacent triangle. On the shipped tree that was 147 meshes holding
// 93.6% of the scene's vertices, and the inspector pays for the duplicates
// three separate ways: `bvhFor` builds its tree (and its side-effect index)
// over the raw position count, `sampledVerdict` tests EVERY vertex of both
// meshes in both directions, and §80's pose walk transforms every vertex at
// every distinct pose state. (three.js's own indexed primitives — Tube, Lathe,
// Cylinder, Torus — already share their vertices and are not the problem.)
//
// The weld deduplicates vertex SLOTS and emits an index. Three properties make
// it exact rather than an approximation, and they are the whole argument for
// needing no waiver anywhere downstream:
//
//   1. Two slots merge only when EVERY component of EVERY attribute is
//      bit-equal. Nothing moves. Tolerance welding is forbidden here — it
//      would shift positions, which can only UNDER-report a clearance, and
//      under-reporting is the error direction nothing downstream catches.
//   2. The triangle list is unchanged: same triangles, same winding, same
//      count, just referred to by index. No mesh opens, so the parity raycast
//      in `sampledVerdict` — which assumes a closed solid, and which TODO 27
//      caught being wrong about an opened chain — sees exactly what it saw.
//   3. As a SET, the sampled points are unchanged. `sampledVerdict` takes a
//      MIN over vertices and an OR over containment, and duplicates
//      contribute nothing to either; its edge midpoints come from the
//      triangle list, which (2) preserves. So its verdict is invariant, which
//      is why the battery's numbers can be — and are — required to be
//      identical across this change.
//
// Split normals survive by construction, because the key is the full
// attribute tuple: a crease's two normals are two different tuples at the same
// position and stay two vertices. That is what keeps `facetFlat` in makeHand
// flat-shaded, and it is why the key is not position-only.
//
// IT IS ALSO WHAT CAPS THE SAVING, and by a lot — measured, the pass takes the
// scene 729,594 → 591,481 vertices, where welding on POSITION alone would take
// the 458,897 vertices its 488 distinct geometries hold down to 124,998. The
// missing 72.8% is entirely split normals: `ExtrudeGeometry` calls
// `computeVertexNormals` on soup, which hands every triangle its own face
// normal, so two quads meeting along a contour edge share a position and
// disagree about the normal. They are not duplicates — they are the shading
// model — and merging them would smooth every crease in the movement. So the
// honest ceiling on a render-safe weld is well under 2x, which is a smaller
// number than the plan for this work assumed.
//
// It also retires a trap: "three-mesh-bvh crashes on non-indexed geometry —
// indexing is a side effect of bvhFor". A welded scene hands the BVH a real
// index instead of the identity one `ensureIndex` used to bolt on.
const _weldF32 = new Float32Array(1);
const _weldU32 = new Uint32Array(_weldF32.buffer);

// Returns a NEW indexed BufferGeometry — never mutates its input, and never
// returns it. Geometry OBJECT IDENTITY stands for geometry CONTENT throughout
// the inspector (`bvhFor` caches by it, MODELING rule 6 requires it), so a
// weld that edited in place would leave a stale BVH keyed to changed content.
// Returns the input unchanged only when it cannot weld it exactly: a
// non-Float32 or interleaved attribute would make the bit comparison either
// lossy or wrong, and a wrong merge is the one outcome with no safe direction.
export function weldGeometry(geo) {
  const attrs = Object.entries(geo.attributes);
  const pos = geo.getAttribute('position');
  if (!pos || !attrs.length) return geo;
  for (const [, a] of attrs)
    if (a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array)) return geo;

  const n = pos.count;
  // Open hashing over a 32-bit FNV-1a of the tuple's raw BITS, with an exact
  // component compare on every hash hit — the hash only chooses who to
  // compare, so a collision costs a comparison and can never cause a merge.
  const head = new Map();          // hash → head of that bucket's chain
  const chain = new Int32Array(n).fill(-1);  // new index → next new index in bucket
  const keep = new Uint32Array(n); // new index → the old slot it was taken from
  const remap = new Uint32Array(n);// old slot → new index
  let m = 0;
  const same = (i, j) => {
    for (const [, a] of attrs) {
      const s = a.itemSize, arr = a.array;
      for (let k = 0; k < s; k++) if (arr[i * s + k] !== arr[j * s + k]) return false;
    }
    return true;
  };
  for (let i = 0; i < n; i++) {
    let h = 0x811c9dc5;
    for (const [, a] of attrs) {
      const s = a.itemSize, arr = a.array;
      for (let k = 0; k < s; k++) {
        _weldF32[0] = arr[i * s + k];
        h = Math.imul(h ^ _weldU32[0], 0x01000193);
      }
    }
    let hit = -1;
    for (let c = head.has(h) ? head.get(h) : -1; c !== -1; c = chain[c])
      if (same(i, keep[c])) { hit = c; break; }
    if (hit === -1) {
      hit = m;
      keep[m] = i;
      chain[m] = head.has(h) ? head.get(h) : -1;
      head.set(h, m);
      m++;
    }
    remap[i] = hit;
  }

  const out = new THREE.BufferGeometry();
  for (const [name, a] of attrs) {
    const s = a.itemSize, src = a.array, dst = new Float32Array(m * s);
    for (let v = 0; v < m; v++) {
      const o = keep[v] * s;
      for (let k = 0; k < s; k++) dst[v * s + k] = src[o + k];
    }
    out.setAttribute(name, new THREE.BufferAttribute(dst, s, a.normalized));
  }
  const src = geo.index;
  const count = src ? src.count : n;
  // Uint16 while it fits — half the index buffer, and the BVH reads either.
  const idx = m > 65535 ? new Uint32Array(count) : new Uint16Array(count);
  for (let t = 0; t < count; t++) idx[t] = remap[src ? src.getX(t) : t];
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  for (const g of geo.groups) out.addGroup(g.start, g.count, g.materialIndex);
  // CARRY THE TYPE TAG, and the reason is a measured one rather than a tidy
  // one. `meshLabel` in inspect.js names an unnamed mesh `${geometry.type}#${i}`,
  // and two hand-written tables are string-coupled to those labels —
  // INTRA_UNIT_CONTACTS above all. A welded ExtrudeGeometry is a plain
  // BufferGeometry, so without this line every `ExtrudeGeometry#N` declaration
  // stops matching and its declared joint reports as a fresh violation:
  // measured, 14 of them, with not one distance changed. That was this
  // change's only difference against the pre-weld report, which is worth
  // recording — the weld was geometrically exact on the first run and still
  // moved a gate, through a NAME.
  //
  // So `type` here is PROVENANCE — which builder cut this surface — not a
  // constructor name. Nothing reads it as an instance test (checked: the two
  // readers in the tree both build labels), and provenance is exactly what the
  // weld does not change.
  out.type = geo.type;
  // …and CARRY THE SOURCE SHAPE for the same reason, one step further (TODO
  // 100). `ExtrudeGeometry` keeps what it was handed in `parameters.shapes`,
  // which is the only record anywhere of the outline a part was actually cut
  // from — the builders do not export it, and once the weld drops it the
  // authored curve is unrecoverable from the mesh. Measured: with this line
  // absent, 570 of 573 geometries had no readable shape, so a sweep asking
  // "does any outline cross itself?" answered `0 crossings` while looking at
  // three parts. It is a reference to a small object the builder already
  // allocated, so it costs nothing, and like `type` above it is PROVENANCE —
  // the weld changes vertices, never the curve they were cut from.
  if (geo.parameters) out.parameters = geo.parameters;
  return out;
}

// Weld every mesh under `root`, in place on the scene graph: each mesh's
// geometry is REPLACED by its welded copy and the original disposed. Returns
// the census, which is what the boot assert and the acceptance both read.
//
// This is a traversal rather than a hook inside the builders because there is
// no chokepoint to hook — 315 `new THREE.Mesh(...)` sites across two files,
// no factory. The cost of that is stated plainly: a traversal only sees
// geometry that is IN the graph when it runs, so anything built later or held
// in a pool must weld itself. `weldAssert` below is what stops that from
// being a silent gap.
// It welds only what arrives NON-INDEXED, which is both the whole census this
// entry is about (147 meshes holding 93.6% of the scene's vertices) and the
// rule that keeps the pass out of trouble. three.js's own indexed primitives
// — Tube, Lathe, Cylinder, Torus — already share their vertices, and two of
// them are held in POOLS the traversal cannot see all of: the mainspring's and
// the hairspring's wind frames are a run of geometry objects with one member
// installed at a time. Replacing the installed member would weld one frame of
// a pool and leave the rest, so the pass leaves indexed geometry alone and
// nothing has to know about frame pools at all.
//
// Geometries SHARED by several meshes are welded once and shared again: two
// trees where there was one would give `bvhFor` two entries to build and hold
// for a part that is one part, which is the opposite of the point.
// TODO 108 (§182) — A SUB-BODY RANGE ONLY MEANS ANYTHING IN THE INDEX ORDER IT
// WAS AUTHORED IN. `userData.subBodies` is {triStart, triCount} into the index
// buffer, and three-mesh-bvh's computeBoundsTree REORDERS that buffer in place
// to group triangles spatially. Measured: 29 geometries carry a sub-body table
// and none has a bounds tree at boot; after `support` runs, 16 do — and all 16
// have EVERY index entry moved (576 of 576, 2016 of 2016). So every range
// afterwards names a different set of triangles.
//
// meshIntegrity's tier 3 read the live index, so its rows were a function of
// what ran before it in the shard: on one tree `--only meshIntegrity` reports
// `39 tested / 136 declared / 0 interior` and `--only support,meshIntegrity`
// reports `527 / 50 / 134`. Both PASS — those rows are a REPORT — so nothing
// was ever going to notice, and §81's sharding invariant (no check can observe
// which ones ran before it) was quietly false for this one.
//
// The authored order is captured HERE because this is the last thing boot does
// to a geometry and no check has run yet. The zero-area and inverted tiers are
// unaffected — those are per-triangle properties, invariant under a reordering
// — which is why their counts agree in both orders and only tier 3 moved.
// The table and the order it indexes are ONE fact, so they are established
// together: `declareSubBodies` is the only way to say a geometry has
// sub-bodies. Boot's weldTree pass below is a BACKSTOP for a builder that
// assigns `userData.subBodies` directly — it fills in a missing snapshot for
// anything still in the graph — but it cannot reach a mesh built lazily, and
// that is not hypothetical: `chainRun` is re-tessellated on every tension
// change and never passes through it, so the pass alone left the chain's 87
// bodies unreadable the moment anything raycast them.
// `order` is the authored index order when the caller HOLDS it — which the
// chain does and must pass, because its index lives in a template buffer
// shared by every rebuild and handed straight to the geometry: three-mesh-bvh
// reorders that buffer IN PLACE, so the next rebuild emits from the shuffled
// template and reading the order back off the geometry snapshots the shuffle
// faithfully. That failure is worse than no snapshot at all — one EXISTS, so
// the malformed guard stays quiet while the ranges describe a different
// tessellation. Measured: `support,meshIntegrity` reads 39/136/0 and
// `support,axisEntry,meshIntegrity` 493/50/133, the difference being only
// whether anything rebuilt the chain after a tree was built.
export function declareSubBodies(geo, bodies, order) {
  geo.userData.subBodies = bodies;
  if (order) geo.userData.subBodyIndex = order;   // held by the caller, never handed to a geometry
  else snapshotSubBodyIndex(geo);
  return geo;
}
function snapshotSubBodyIndex(geo) {
  if (!geo || !geo.index || !geo.userData || !geo.userData.subBodies) return;
  // Never snapshot an order a BVH has already shuffled: an absent snapshot is
  // a REPORTED defect, a wrong one is a silent lie.
  if (geo.boundsTree) return;
  geo.userData.subBodyIndex = geo.index.array.slice();
}

// §266 — in steps, as makeGenevaFingerSteps is: the pass over every mesh in
// the scene is one of boot's longest single calls (~0.3–0.6 s on the
// SwiftShader container, growing with the build), so the walk is collected
// first and the generator yields between meshes. The order of the welds and
// every result are the synchronous pass's; weldTree drains it in one go.
export function weldTree(root) { return drainSteps(weldTreeSteps(root)); }
export function* weldTreeSteps(root) {
  const done = new Map();
  let meshes = 0, before = 0, after = 0;
  const walk = [];
  root.traverse((o) => walk.push(o));
  for (const o of walk) {
    yield;
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) continue;
    const old = o.geometry;
    meshes++;
    before += old.attributes.position.count;
    if (old.index) { after += old.attributes.position.count; snapshotSubBodyIndex(old); continue; }
    let welded = done.get(old);
    if (!welded) { welded = weldGeometry(old); done.set(old, welded); }
    if (welded !== old) o.geometry = welded;
    after += welded.attributes.position.count;
    snapshotSubBodyIndex(o.geometry);
  }
  for (const [old, welded] of done) if (welded !== old) old.dispose();
  return { meshes, before, after };
}

// Standing rule 6, for the weld: a mesh reaching the scene non-indexed is a
// builder that ran after (or around) the pass, and it costs every
// vertex-walking instrument silently. Names the worst offender so the warning
// points at the builder rather than at the traversal.
export function weldAssert(root) {
  let worst = null, count = 0, verts = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    if (o.geometry.index) return;
    const v = o.geometry.attributes.position.count;
    count++; verts += v;
    if (!worst || v > worst.v) worst = { name: o.name || o.parent?.name || '(unnamed)', v };
  });
  if (count)
    console.warn(`weld: ${count} mesh(es) reached the scene non-indexed, holding ${verts} vertices `
      + `(worst: ${worst.name} at ${worst.v}) — every vertex-walking check pays for the duplicates`);
}

// Flat annulus (ring) extruded along +Z, centered on z=0. Used for hubs, rims,
// jewel chatons — anything that needs a clean central bore.
function ringExtrude(outerR, innerR, thickness, seg = 32) {
  const s = new THREE.Shape();
  s.absarc(0, 0, outerR, 0, Math.PI * 2, false);
  const h = new THREE.Path();
  h.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  s.holes.push(h);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: seg,
  });
  g.translate(0, 0, -thickness / 2);
  return g;
}

// Build the outer contour of a spur-gear wheel: repeated trapezoid-with-rounded
// -tip teeth approximating a clock (cycloidal) tooth — angled flanks, relieved
// & rounded tips, root lands. Returns a THREE.Shape (caller adds crossings/bore).
// HONESTY (TODO 61): each flank is one straight chord and the only curve is
// the tip relief, so NO CONJUGATE ACTION exists between two of these — there
// is no pressure angle anywhere in this file, and the 0.95/1.15 addendum/
// dedendum proportions are neither cycloidal nor involute. This is the one
// tooth generator in the codebase (makeGear, makePinion and makeBevelGear
// all call it); the single profile designed as a working surface is
// makeEscapeWheel's club tooth. Cutting real cycloidal teeth is roadmap §136.
// How far the relieved tip's control point stands past the tip circle. It is
// the one number gearOuterR's bound turns on, so the outline and the bound
// read it from here rather than from two copies of "1.02".
const TIP_RELIEF = 1.02;
function gearOutlineShape(teeth, rootR, pitchR, tipR, opts = {}) {
  const tipFrac = opts.tipFrac ?? 0.18; // half-width of tip land (fraction of pitch)
  const flankFrac = opts.flankFrac ?? 0.34; // where flank meets the root land
  const shape = new THREE.Shape();
  const pitch = (Math.PI * 2) / teeth;
  const P = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  for (let i = 0; i < teeth; i++) {
    const c = i * pitch;
    const V = P(rootR, c - 0.5 * pitch); // valley (shared with previous tooth)
    const FL = P(rootR, c - flankFrac * pitch); // left root land / flank base
    const TL = P(tipR, c - tipFrac * pitch); // tip left corner
    const TC = P(tipR * TIP_RELIEF, c); // tip round control (relieved)
    const TR = P(tipR, c + tipFrac * pitch); // tip right corner
    const FR = P(rootR, c + flankFrac * pitch); // right flank base
    if (i === 0) shape.moveTo(V[0], V[1]);
    else shape.lineTo(V[0], V[1]);
    shape.lineTo(FL[0], FL[1]);
    shape.lineTo(TL[0], TL[1]);
    shape.quadraticCurveTo(TC[0], TC[1], TR[0], TR[1]);
    shape.lineTo(FR[0], FR[1]);
    // straight run from FR to next valley forms the root land / valley floor
  }
  shape.closePath();
  return shape;
}

// ---------------------------------------------------------------------------
// §136 — THE CYCLOIDAL TOOTH, DERIVED (Landing 1: the generator exists and is
// proven in free space by tools/probe-136-roll.mjs; nothing consumes it until
// Landing 2 folds the movement onto it).
//
// The per-member Willis law, which is what makes every constant below a
// derivation rather than a choice. In a mesh (X, Y), the circle of radius
// R_X/2 — half of X's OWN pitch radius — rolling inside X's pitch circle
// generates X's flank as a hypocycloid that DEGENERATES TO A STRAIGHT RADIUS;
// that degeneracy is the Willis constraint and the reason R_X/2 is not a free
// number. The same circle rolling outside Y's pitch circle generates Y's
// addendum face as the epicycloid conjugate to X's radial flank. So:
//   · every member's flanks are RADIAL, unconditionally — the flank is
//     mesh-independent and conflict-free;
//   · all mate-dependence lives in the FACE, whose generating radius is
//     m·N_mate/4 (half the mate's pitch radius);
//   · wheel⇄wheel meshes are the same law, not a special case, and no tooth
//     needs different profiles on its two sides — conjugacy is a property of
//     the surface pair, and reversing drive only swaps which flank works.
//
// THE NINE CONSTRAINTS, each with its formula (rule 1 at profile scale):
//  1 FLANK — a radial segment, root circle → pitch circle (the degeneracy).
//  2 FACE_GEN_R = m·min(mates' teeth)/4 — the MIN-MATES rule, and it is
//    derived, not chosen: near its cusp an epicycloid retreats from the
//    radial line as ~h^1.5/√ρ, so the SMALLEST mate's circle cuts the
//    THINNEST face, which lies strictly inside every larger mate's exact
//    conjugate — every non-smallest mesh errs on the CLEARANCE side and
//    interference is impossible by construction (probe-136-profile verifies
//    this numerically over the movement's eleven multi-mate cases;
//    pitch-line clearances measure 0.0002–0.065 u).
//  3 ADDENDUM from arc of action, wheel-face-first: the contact arc must
//    cover CR_TARGET·p where p = π·m and CR_TARGET = 1 + 0.02 + 2ε/p — the
//    1 is carry-before-release, the 0.02 is solveGearChain's own residual
//    bar (main.js, TODO 15's tripwire), the 2ε is the tessellation's spend.
//    One face's contribution, capped by its height h: the contact point
//    rides the generating circle held tangent at the pitch point, so
//      arc = ρ·acos( ((R+ρ)² + ρ² − (R+h)²) / (2ρ(R+ρ)) ).
//    The larger member's face grows first — recess-first in the power
//    direction, the classical low-friction split; two-way trains accept
//    approach action in their second direction exactly as real trains do.
//  4 ADDENDUM FLOOR — h ≥ 0.05 + ε: a mesh green on the centre-distance
//    tripwire (±0.05 u) must still be engaged.
//  5 THICKNESS/BACKLASH — t = p/2 − B/2 with B = 0.02·p + 2ε. Deliberately
//    NOT CLEAR_MARGIN: 0.15 u would be a quarter of a pitch at the train's
//    modules — backlash is a MESH clearance, scaled by the mesh's own module
//    and anchored to what the phase instrument can guarantee, and rule 1
//    forbids a second structural margin anyway.
//  6 DEDENDUM — d = max(mates' addenda) + c, root clearance c = 0.05 + ε
//    (a mesh inside the tripwire cannot bottom). Replaces 1.15·m.
//  7 ROOT FILLET — radius c, tangent to the radial flank and the root
//    circle; it lives inside the clearance crescent the mate's tip can
//    never enter, so it needs no conjugacy argument.
//  8 TIP — the face is truncated at R+h; a face pair that would meet in a
//    point is capped where the remaining land just holds a representable
//    round (radius 2ε). A mesh whose CR_TARGET is unreachable even at the
//    cap warns at boot (rule 6): that is a design finding — too few teeth
//    for the module — not something to absorb.
//  9 TESSELLATION — chord error ε = 0.01·π·m, HALF the phase instrument's
//    guaranteed slack: chords of a convex face lie INSIDE the metal, so
//    tessellation errs clearance-side and spends only backlash, which is
//    why the budget is instrument-anchored rather than collision-anchored.
//    Faces are emitted as computed polylines (sagitta-checked), and the
//    root land as an arc whose edges each span under π/(2N) of azimuth —
//    aimed at measuredToothPhase's outline filter, which discards edges
//    spanning ≥ π/N and once cost a 12-tooth wheel its gap outlines (§112).
//
// LOCALITY, stated. `mates` is an array of descriptors {teeth, mates} — one
// level deep — because a member's dedendum must clear each mate's SOLVED
// addendum, and a mate's addendum can be driven by its own third mesh (the
// alarm arbor wheel's face is sized by the arrest leg it drives, and the
// winding idler that also meshes it must clear THAT face). One level is
// exact for every addendum/dedendum in the movement; the only approximation
// is a grand-mate's floor-arc share of a mate's CR solve, bounded well under
// the root clearance c and stated here rather than hidden. A bare number n
// in `mates` is shorthand for {teeth: n, mates: [own teeth]} — exact for
// members whose mate has no other mesh.
const cyEps = (m) => 0.01 * Math.PI * m;
const cyBacklash = (m) => 0.02 * Math.PI * m + 2 * cyEps(m);
const cyClear = (m) => 0.05 + cyEps(m);
const cyHFloor = (m) => 0.05 + cyEps(m);
const cyCRTarget = (m) => 1 + 0.02 + (2 * cyEps(m)) / (Math.PI * m);
// Epicycloid of a circle rho rolling outside a pitch circle R, cusp at
// azimuth 0 on the pitch circle; psi is the rolling centre's angle.
const cyEpi = (R, rho, psi) => {
  const k = (R + rho) / rho;
  const x = (R + rho) * Math.cos(psi) - rho * Math.cos(k * psi);
  const y = (R + rho) * Math.sin(psi) - rho * Math.sin(k * psi);
  return [x, y, Math.hypot(x, y) - R, Math.atan2(y, x)];
};
// its height alone (the bisection below asks nothing else): cyEpi's own [2]
const cyEpiH = (R, rho, psi) => {
  const k = (R + rho) / rho;
  const x = (R + rho) * Math.cos(psi) - rho * Math.cos(k * psi);
  const y = (R + rho) * Math.sin(psi) - rho * Math.sin(k * psi);
  return Math.hypot(x, y) - R;
};
const cyPsiAtH = (R, rho, h) => {
  if (h <= 0) return 0;
  // the estimate is the law of cosines on the rolling circle (cyContactAngle's);
  // the answer is still the bisection's own midpoint (src/bisect-sure.js)
  const [lo, hi] = bisectSure({ f: (psi) => cyEpiH(R, rho, psi), dir: 1, target: h, goLo: (v) => v < h,
    lo: 0, hi: (Math.PI * rho) / (R + rho), n: 60, tol: 1e-13 * (R + 2 * rho), guess: (rho / R) * cyContactAngle(R, rho, h) });
  return (lo + hi) / 2;
};
const cyRetreat = (R, rho, h) => cyEpi(R, rho, cyPsiAtH(R, rho, h))[3];
// §337 — THE CONTACT ARC'S CENTRAL ANGLE on the generating circle, from the pitch
// point to where the face reaches height h. Factored out of cyArc (which is rho
// times it) so the PRESSURE ANGLE below reads the same law rather than a second
// copy of it — CLAUDE.md's recurring defect is one law written down twice with only
// one copy carrying a change.
const cyContactAngle = (R, rho, h) => {
  if (h <= 0) return 0;
  const c = (Math.pow(R + rho, 2) + Math.pow(rho, 2) - Math.pow(R + h, 2)) / (2 * rho * (R + rho));
  if (c <= -1) return Math.PI;
  if (c >= 1) return 0;
  return Math.acos(c);
};
const cyArc = (R, rho, h) => rho * cyContactAngle(R, rho, h);
// §337 — A CYCLOIDAL FACE'S MAXIMUM PRESSURE ANGLE, DERIVED. These teeth are
// cycloidal by §136's choice, so the involute 20° convention is not theirs and this
// repo rightly has no constant for it. The contact point rides the generating circle
// held tangent at the pitch point (constraint 3's own construction), so the common
// normal at a contact point is the CHORD from the pitch point to it — and by the
// tangent–chord angle, the angle that chord makes with the pitch circles' common
// tangent is HALF the arc's central angle. The pressure angle is therefore 0 at the
// pitch point and greatest where contact leaves the face, at the tip: the member's
// own addendum gives its maximum, and a pair's bound is the worse of the two.
const cyPressureAngleMax = (R, rho, h) => cyContactAngle(R, rho, h) / 2;
// The pair solve: both members' faces on the PAIR's exact conjugate circles,
// larger member first. Returns the two addenda.
//
// IT IS MEMOISED, and the cache is the single biggest thing in this file's
// boot cost. Measured on one cold boot (tools/probe-239-boot-profile.mjs):
// this solve is 42.3% of the whole build, `cyEpi` alone 39.1% of it, and the
// reason is the nesting below — a 60-step bisection whose every step runs
// `cyRetreat`, which runs another 60-step bisection, which evaluates `cyEpi`.
// That is ~7,300 cyEpi per call, and the build makes 27,298 calls over
// **1,381 distinct (m, Na, Nb)**: 19.8 times out of 20, this function is
// re-deriving an answer it already had, because the layout solvers explore
// the same pairs over and over while searching.
//
// The cache changes NO NUMBER — same key, same solve, returned rather than
// recomputed — which is exactly why the acceptance for it is the geometry
// FINGERPRINT being unmoved rather than a tolerance.
//
// Two properties of the key, both load-bearing:
//   · It is ORDERED, because the ANSWER is: `hA` belongs to Na and `hB` to Nb,
//     so (m, Nb, Na) is a different question with its two answers swapped.
//     Folding the two into one key would be a 2× better hit rate bought with
//     an inversion nobody would see until a mesh came out with its addenda
//     exchanged.
//   · The stored result is FROZEN. The callers here only read `.hA` and
//     `.feasible`, so sharing one object is safe today; frozen, it cannot stop
//     being safe. An unfrozen shared result would let one future caller's
//     mutation poison every later hit, and the symptom would be a wheel cut
//     wrong in a build that had already been cut right once.
// The cache and its wrapper sit AFTER the solve they wrap, so nothing above
// them can call the wrapper before the function it calls exists — the first
// draft had them the other way round, which was correct only for as long as
// no module-level line between the two reached it.
// ONE MEMBER'S CAP is a function of (m, N, mate) alone, and the pair cache is
// ordered, so (m, Na, Nb) and (m, Nb, Na) each solved both members' caps:
// measured, 2,564 member solves a boot over 1,318 distinct members. The cap
// is kept per member and each solve gets its own copy (the pair solve below
// raises its member's `h` in place), so every number is the one the solve
// computed.
const cyMemberCache = new Map();
const cyPairSolveUncached = (m, Na, Nb) => {
  const mk = (N, mate) => {
    const key = `${m}|${N}|${mate}`;
    let c = cyMemberCache.get(key);
    if (c === undefined) cyMemberCache.set(key, c = Object.freeze(mkUncached(N, mate)));
    return { ...c };
  };
  const mkUncached = (N, mate) => {
    const Rp = (m * N) / 2, rho = (m * mate) / 4;
    const halfThick = ((Math.PI * m) / 2 - cyBacklash(m) / 2) / 2 / Rp;
    // pointed-tip cap, less the land a 2ε round needs
    const [lo, hi] = bisectSure({ f: (mid) => halfThick - cyRetreat(Rp, rho, mid) - (2 * cyEps(m)) / (Rp + mid),
      dir: -1, target: 0, goLo: (land) => land > 0, lo: 0, hi: 2 * rho, n: 60, tol: 1e-12 });
    return { N, Rp, rho, hCap: (lo + hi) / 2, h: Math.min(cyHFloor(m), (lo + hi) / 2) };
  };
  const A = mk(Na, Nb), B = mk(Nb, Na);
  const [W, P] = A.N >= B.N ? [A, B] : [B, A];
  const target = cyCRTarget(m) * Math.PI * m;
  const arc = () => cyArc(W.Rp, W.rho, W.h) + cyArc(P.Rp, P.rho, P.h);
  for (const G of [W, P]) {
    if (arc() >= target) break;
    let lo = G.h, hi = G.hCap;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2; G.h = mid;
      if (arc() < target) lo = mid; else hi = mid;
    }
    G.h = Math.min(hi, G.hCap);
  }
  return Object.freeze({ hA: A.h, hB: B.h, cr: arc() / (Math.PI * m), feasible: arc() >= target - 1e-9 });
};

const cyPairCache = new Map();
const cyPairSolve = (m, Na, Nb) => {
  const key = `${m}|${Na}|${Nb}`;
  const hit = cyPairCache.get(key);
  if (hit !== undefined) return hit;
  const out = answerFor('gearPair', key, () => cyPairSolveUncached(m, Na, Nb));
  cyPairCache.set(key, out);
  return out;
};
// The spec: everything a builder (or a bound, or a probe) needs, derived.
export function gearToothSpec({ module: m, teeth, mates }) {
  const norm = mates.map((x) => (typeof x === 'number' ? { teeth: x, mates: [teeth] } : x));
  const Rp = (m * teeth) / 2;
  const faceGenR = (m * Math.min(...norm.map((x) => x.teeth))) / 4;
  // my addendum: the max my own pair-solves assign me
  let h = cyHFloor(m), infeasible = [];
  for (const mate of norm) {
    const pair = cyPairSolve(m, teeth, mate.teeth);
    h = Math.max(h, pair.hA);
    if (!pair.feasible) infeasible.push(mate.teeth);
  }
  // each mate's own solved addendum (its pair-solves over ITS mates), for my root
  let mateH = cyHFloor(m);
  for (const mate of norm) {
    let hm = cyHFloor(m);
    for (const mm of mate.mates) hm = Math.max(hm, cyPairSolve(m, mate.teeth, mm).hA);
    mateH = Math.max(mateH, hm);
  }
  const ded = mateH + cyClear(m);
  return {
    module: m, teeth, pitchR: Rp, faceGenR,
    addendum: h, dedendum: ded, tipR: Rp + h, rootR: Rp - ded,
    halfThickAng: ((Math.PI * m) / 2 - cyBacklash(m) / 2) / 2 / Rp,
    backlash: cyBacklash(m), clearance: cyClear(m), chordErr: cyEps(m),
    maxPressureAngle: cyPressureAngleMax(Rp, faceGenR, h),   // §337: radians, at the tip — this face's own worst
    infeasible,
  };
}
// ONE TOOTH of the §136 profile, as [r, dAz] pairs measured from the tooth's own
// centre azimuth and spanning exactly one pitch (2π/N of the spec's teeth).
//
// FACTORED OUT of cycloidalGearShape for TODO 138. A bevel's profile is the
// same cycloid developed on the BACK CONE, where Tredgold gives it a VIRTUAL
// tooth count z/cosγ — not an integer, so the ring loop below cannot walk it,
// while every constant in the profile itself is unchanged. The law therefore
// lives HERE, once, and both builders place copies of it: CLAUDE.md's recurring
// defect is one law written down twice with only one copy carrying a change.
export function cycloidalToothPath(spec) {
  const { teeth: N, pitchR: Rp, faceGenR: rho, addendum: h, rootR, tipR,
    halfThickAng: th, clearance: c, chordErr: eps, module: m } = spec;
  if (spec.infeasible.length)
    console.warn(`§136 tooth spec ${N}t m${m}: contact ratio unreachable against mate(s) `
      + `${spec.infeasible.join(', ')} even at the pointed-tip cap — too few teeth for the module`);
  const psiTop = cyPsiAtH(Rp, rho, h);
  // face sampling: double until every chord's sagitta ≤ ε
  let faceSegs = 2;
  for (; faceSegs <= 64; faceSegs *= 2) {
    let ok = true;
    for (let i = 0; i < faceSegs; i++) {
      const a = cyEpi(Rp, rho, (psiTop * i) / faceSegs);
      const b = cyEpi(Rp, rho, (psiTop * (i + 1)) / faceSegs);
      const mid = cyEpi(Rp, rho, (psiTop * (i + 0.5)) / faceSegs);
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const L = Math.hypot(dx, dy) || 1;
      if (Math.abs((mid[0] - a[0]) * dy - (mid[1] - a[1]) * dx) / L > eps) { ok = false; break; }
    }
    if (ok) break;
  }
  faceSegs = Math.min(faceSegs, 64);
  const topAz = cyRetreat(Rp, rho, h);
  const filletAz = c / Rp;             // fillet's azimuthal reach at the root
  const pts = [];
  const put = (r, a) => pts.push([r, a]);
  const pitch = (2 * Math.PI) / N;
  // right side of the tooth (lower azimuth): fillet, flank, face up
  put(rootR, -th - filletAz);
  put(rootR + c, -th);
  // The face's last sample (k = faceSegs, psiTop) is the tip land's corner: the
  // same point in algebra, reached once through cyEpi at the solver's psiTop and
  // once as (tipR, topAz), with tipR = Rp + h exact. Written twice, the engine's
  // last ULP decided whether three.js dropped the copy or kept a 1e-16 edge
  // (TODO 273, 265's class, 40 gears). The tip land owns the corner, since its radius
  // is the spec's own tipR, so the face stops one sample short of it.
  for (let k = 1; k < faceSegs; k++) {
    const e = cyEpi(Rp, rho, (psiTop * k) / faceSegs);
    // flank is the radial segment root→pitch; the face starts AT the pitch
    // point, so k = 0 (the cusp) is the flank's top and needs no echo.
    if (k === 1) put(Rp, -th);
    put(Rp + e[2], -th + e[3]);
  }
  // tip land between the two face ends (the cap guarantees it holds a 2ε round)
  put(tipR, -th + topAz);
  put(tipR, th - topAz);
  // left side down (mirror)
  for (let k = faceSegs - 1; k >= 1; k--) {
    const e = cyEpi(Rp, rho, (psiTop * k) / faceSegs);
    put(Rp + e[2], th - e[3]);
    if (k === 1) put(Rp, th);
  }
  // The guard: the dropped sample must be the corner, not a step. It lies within
  // the profile's own chord tolerance of the tip land's end, or something other
  // than a seam was cut.
  {
    const e = cyEpi(Rp, rho, psiTop);
    const gap = Math.hypot((Rp + e[2]) * Math.cos(e[3]) - tipR * Math.cos(topAz), (Rp + e[2]) * Math.sin(e[3]) - tipR * Math.sin(topAz));
    if (!(gap <= eps))
      console.warn(`seam: tooth ${N}t m${m}: the face's top stands ${gap.toExponential(2)} from the tip land's corner, `
        + `required ≤ ${eps.toExponential(2)} (the profile's chord tolerance) — dropping it cut a real step`);
  }
  put(rootR + c, th);
  put(rootR, th + filletAz);
  // root land arc to the next tooth, each edge under π/(2N) of azimuth
  const a0 = th + filletAz, a1 = pitch - th - filletAz;
  const segs = Math.max(1, Math.ceil((a1 - a0) / (Math.PI / (2 * N))));
  for (let k = 1; k < segs; k++) put(rootR, a0 + ((a1 - a0) * k) / segs);
  return pts;
}

// The outline: computed polylines only (no curveSegments dependence), the
// root land arc sampled under π/(2N) per edge for the phase gauge.
export function cycloidalGearShape(spec) {
  const N = spec.teeth;
  const tooth = cycloidalToothPath(spec);
  const pitch = (2 * Math.PI) / N;
  const pts = [];
  for (let i = 0; i < N; i++)
    for (const [r, d] of tooth) pts.push([r * Math.cos(i * pitch + d), r * Math.sin(i * pitch + d)]);
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  return shape;
}

// ---------------------------------------------------------------------------
// TODO 138 — THE BEVEL TOOTH, CUT ON THE CONE.
//
// Landing 1: the generator exists and is proven in free space by
// tools/probe-138-bevel-roll.mjs. Nothing consumes it yet — `makeBevelGear`
// below still ships the shear-cone form, and Landing 2 is what folds the
// movement's three bevel corners (and TODO 136's two keyless pairs) onto this.
//
// WHY THE OLD FORM CANNOT WORK, since this generator's whole shape is a
// response to it. `makeBevelGear` extrudes a FLAT gear outline and then shears
// every vertex by `hypot(x, y) * tan(coneAngle)`: the tooth height stays
// RADIAL and the solid is a constant-thickness shell lying on one side of a
// cone. Two such shells at complementary tapers have tc·tp = 1 exactly, which
// forces their bands to meet on the tangent LINE and nowhere else — measured,
// floor 0.0000 AND ceiling 0.0000 at every index, both senses, all three
// mountings. A bevel tooth's height is not radial; it is ANGULAR, measured
// about the shared apex, and that is the one thing the shear cannot express.
//
// WHAT A STRAIGHT BEVEL ACTUALLY IS. Every tooth surface is generated by a
// line through the apex, so on any sphere centred there the tooth's section is
// the SAME region in angular coordinates (θ from the axis, φ about it) — the
// section only scales with ρ. So the solid is exactly
//
//     { ρ·dir(θ, φ) : θ ≤ Θ(φ) }  cut to a face band,
//
// and the whole design reduces to ONE question: what is the angular outline
// Θ(φ)? That is the only place a profile choice enters, and it is where the
// two members' conjugacy lives or dies.
//
// THE PROFILE IS THE §136 CYCLOID, DEVELOPED ON THE BACK CONE (Tredgold). The
// back cone is the cone through the pitch circle whose elements are
// PERPENDICULAR to the pitch cone's; it is developable, and unrolling it gives
// a plane in which the tooth is an ordinary spur tooth. So the profile is not
// invented here — it is `gearToothSpec` + `cycloidalToothPath`, the same law
// probe-136-roll proves conjugate on 24 of the movement's meshes, read at a
// VIRTUAL tooth count:
//
//     virtual teeth  z_v = z / cos γ       (the classical Tredgold count)
//     back-cone R_b  = pitchR / cos γ      ( = coneR · tan γ, asserted below)
//
// and z_v is why `cycloidalToothPath` had to be factored out of
// `cycloidalGearShape`: z_v is NOT an integer, so the ring loop cannot walk it
// while every constant inside the tooth is unchanged.
//
// THE TWO MAPS, each derived rather than fitted:
//
//   · RADIAL → POLAR.  θ(r) = γ + atan((r − R_b) / coneR). The back-cone
//     element is perpendicular to the pitch-cone element at the pitch point and
//     both points stand at coneR from the apex, so a distance t along the back
//     cone subtends exactly atan(t/coneR) about the apex. (Substituting the
//     back cone's own parameterisation reproduces this identically, which is
//     the check that it is exact and not a small-angle story.)
//
//   · AZIMUTHAL → AZIMUTHAL.  φ(a) = a / cos γ. Unrolling a cone of half-angle
//     90°−γ multiplies azimuth by cos γ, so the inverse divides. The
//     consequence is the one that has to hold: one virtual pitch 2π/z_v maps to
//     2π cos γ / z / cos γ = 2π/z — EXACTLY one real pitch, so the teeth close
//     the circle with no seam to fudge.
//
// WHY THE PAIR THEN ROLLS. A real rotation dφ carries the pitch point through
// arc r_p·dφ; in the developed plane that is a virtual rotation dφ·cos γ. Both
// members' pitch points trace the SAME arc, so the two virtual gears roll
// without slip exactly when the real pair turns at the real ratio z_b/z_a —
// which arrives from the tooth counts, standing rule 2, and is not asserted
// here a second time. Conjugacy in the developed plane is then the §136
// generator's own guarantee.
//
// THE APPROXIMATION, STATED — AND IT IS NOT THE ONE IT LOOKS LIKE. The obvious
// story is that Tredgold holds the back-cone profile constant along the face
// width, so the error grows toward the small end and F ≤ coneR/3 bounds it.
// That story is wrong here, and the instrument is what says so: the solid is
// SELF-SIMILAR about the apex — the angular outline does not vary with ρ and
// every measured length is ρ·sin(angle) — so scaling the whole assembly by k
// scales every clearance by exactly k, held to 1e-6 in probe-138-bevel-roll's
// RULED control. Nothing about the fit varies along the face, because an
// apex-ruled tooth IS what a straight bevel has; there is no face-width term to
// bound.
//
// The real approximation is in the PROFILE alone: the planar cycloid mapped to
// angles is not the exact SPHERICAL cycloid, and that error is uniform along
// the face. Its size is measured in the currency the generator already spends.
// An exactly conjugate pair rolls with backlash/2 standing off each flank; the
// measured minimum clearance falls short of that, and the shortfall IS the
// error: 0.0062 u of 0.0189 for the motion-works mitre, 0.0055 of 0.0151 for
// the alarm's, 0.0071 of 0.0214 for the keyless pair — about a third of the
// backlash, with the rest surviving as working clearance. It must stay under
// backlash/2 or the teeth bind, which is the same statement as the minimum
// clearance staying positive, and that is gated.
//
// So F ≤ coneR/3 is kept as the classical BLANK PROPORTION, not as an error
// bound: everything scales to nothing at the apex, so a face width approaching
// the cone distance leaves the small end with teeth too thin to be metal. The
// warning below says that, and it currently fires on ALARM_BEVEL_FACE = 0.65
// against coneR/3 = 0.5657 — a real finding about a shipped constant, for
// Landing 2 rather than for this one.
// ---------------------------------------------------------------------------

const CLEAR_MARGIN_G = 0.15;   // the ONE margin (rule 1); geometry.js's local copy of main's

// The classical face-width proportion. An apex-ruled tooth scales with cone
// distance, so at F = coneR the small end has no section at all; a third is the
// bound real practice draws and it is a PROPORTION, not an error budget — see
// the note above for why the error it is usually said to bound is not there.
const BEVEL_FACE_FRAC = 1 / 3;
// The metal a member must keep between its bore and its root cone where the
// blank is thinnest — at the small end. Not a new margin: it is CLEAR_MARGIN_G,
// the one clearance this file already has (standing rule 1 forbids a second),
// used here as the thinnest web anyone would cut rather than as a gap.
const BEVEL_WEB_MIN = CLEAR_MARGIN_G;

export function bevelToothSpec({ module: m, teeth, mateTeeth, faceWidth, shaftAngleDeg = 90,
  boreR = 0.4, mateBoreR, quiet = false }) {
  // `quiet` exists for SOLVES that try candidate sizes (subtractorSpec's pitch
  // radius search): a rejected candidate must not narrate, or boot stops being
  // silent (standing rule 6) and the one warning that matters is lost in them.
  const warn = quiet ? () => {} : (msg) => console.warn(msg);
  // PITCH ANGLES COME FROM THE COUNTS (standing rule 2), never from a chosen
  // cone angle: the two pitch cones roll without slip, so tan γ = sin Σ /
  // (z_mate/z + cos Σ) and γ + γ_mate = Σ. At Σ = 90° this is just
  // γ = atan(z/z_mate) — and a mitre pair (equal counts) lands on 45°, which
  // is the one case the old builder's default happened to get right.
  const SIGMA = (shaftAngleDeg * Math.PI) / 180;
  const gamma = Math.atan2(Math.sin(SIGMA), mateTeeth / teeth + Math.cos(SIGMA));
  // TODO 151 — AN EQUAL-COUNT PAIR HAS ONE PITCH ANGLE, not two that agree to
  // an ulp. `SIGMA − gamma` is γ again only in exact arithmetic; in floats the
  // two virtual counts z/cos γ came out a last bit apart at about one shaft
  // angle in eleven, and `cyPairSolve` picks which member of a pair to extend
  // first by comparing exactly those counts — so at those angles the member's
  // own solve and its mate's disagreed about who was the larger, and the spec
  // came out with a floor addendum (tip 0.32 low) or a 0.3-deep root that is
  // not there at the angle either side. Measured over Σ 60°–170° in 1/32°
  // steps: 319 of 3521 angles. The TODO 151 cap leg's tilt solve landed on
  // one (Σ_E 101.796875°, root 2.2595 against 2.0572 either side). Every
  // equal-count corner cut before it sat where the two already agreed (90°
  // exactly, and the §234 fold corner), so this moves no metal that shipped.
  const gammaMate = mateTeeth === teeth ? gamma : SIGMA - gamma;
  const pitchR = (m * teeth) / 2;
  // ONE CONE DISTANCE, and it is the pair's, not the member's: both members'
  // pitch circles lie on the same sphere about the shared apex. That is the
  // station TODO 136 found `layout.js` breaking — the mate's centre stands
  // coneR·cos γ_mate from the apex, which for Σ = 90° is the member's own
  // pitch radius, so the mate's AXIS crosses this member's PITCH CIRCLE.
  const coneR = pitchR / Math.sin(gamma);
  const mateConeR = (m * mateTeeth) / 2 / Math.sin(gammaMate);
  if (Math.abs(coneR - mateConeR) > 1e-9 * coneR)
    warn(`TODO 138 bevel ${teeth}t: cone distance ${coneR.toFixed(6)} disagrees with the `
      + `mate's ${mateConeR.toFixed(6)} — the pitch cones do not share an apex`);
  // The back cone, two ways: R_b = pitchR/cos γ by definition, and coneR·tan γ
  // by the apex triangle. Two paths to one number, so they are ASSERTED to
  // agree rather than one of them simply being trusted (CLAUDE.md: a figure an
  // instrument also computes must assert against it).
  const backR = pitchR / Math.cos(gamma);
  if (Math.abs(backR - coneR * Math.tan(gamma)) > 1e-9 * backR)
    warn(`TODO 138 bevel ${teeth}t: back-cone radius ${backR.toFixed(6)} != coneR·tanγ `
      + `${(coneR * Math.tan(gamma)).toFixed(6)}`);
  const vTeeth = teeth / Math.cos(gamma);
  const vTeethMate = mateTeeth / Math.cos(gammaMate);
  // The developed-plane profile IS the spur generator's, at the virtual counts.
  // Pair-closed: a bevel corner's two members mesh with each other and nothing
  // else, which is exactly what a bare number in `mates` means.
  const flat = gearToothSpec({ module: m, teeth: vTeeth, mates: [vTeethMate] });
  const theta = (r) => gamma + Math.atan2(r - backR, coneR);
  const thetaTip = theta(flat.tipR), thetaRoot = theta(flat.rootR);
  // The mate's root cone, derived the same way from ITS virtual count. Needed
  // because the web bound below is the PAIR's, and the two members stand their
  // roots off the axis at different angles (66.3° against 15.2° on TODO 136's
  // 20:8 keyless corner) — so the mate's bore has to be asked about against the
  // mate's own root cone, never against this member's.
  const backRMate = (m * mateTeeth) / 2 / Math.cos(gammaMate);
  const flatMate = gearToothSpec({ module: m, teeth: vTeethMate, mates: [vTeeth] });
  const thetaRootMate = gammaMate + Math.atan2(flatMate.rootR - backRMate, coneR);
  // THE FACE WIDTH IS A PAIR PROPERTY, and it is bounded twice over.
  //
  // Both members' bands are ρ ∈ [coneRi, coneR] from the SAME apex, so one face
  // width serves the pair — which is why this takes the mate's bore as well as
  // its own. The classical bound is coneR/3, the blank proportion. The other is
  // the WEB: inboard of the root cone a member is metal from its bore out to
  // `ρ·sin θ_root`, and at the SMALL end that is thinnest. Measured on TODO
  // 136's keyless pinion — 8 teeth, module 0.34, bored 0.6 for the stem's square
  // — a coneR/3 face width leaves `coneRi·sin θ_root = 0.639` against that bore:
  // 0.039 of web, which is not a rim. So the face width comes in until the
  // thinner member's web is real.
  //
  // Neither bound is a choice. coneR/3 says a tooth scales to nothing at the
  // apex; this one says a wheel needs metal between its hole and its teeth.
  //
  // And the bound is SYMMETRIC by construction: each bore is asked about
  // against its own member's root cone, and the pair takes the worse of the
  // two. Swap the members and the same max survives, so both return one face
  // width — which is what makes the band a pair property rather than two
  // members' coincidence (tools/probe-138-fold-price.mjs gates that).
  const webFloorFor = (b, th) => (b + BEVEL_WEB_MIN) / Math.sin(th);
  const faceCapWeb = coneR - Math.max(
    webFloorFor(boreR, thetaRoot),
    webFloorFor(mateBoreR ?? boreR, thetaRootMate));
  const faceCap = Math.min(coneR * BEVEL_FACE_FRAC, faceCapWeb);
  const faceW = faceWidth ?? Math.max(0, faceCap);
  if (faceW > coneR * BEVEL_FACE_FRAC + 1e-9)
    warn(`TODO 138 bevel ${teeth}t: face width ${faceW.toFixed(4)} exceeds coneR/3 `
      + `${(coneR * BEVEL_FACE_FRAC).toFixed(4)} — the tooth scales to nothing at the apex, so the small `
      + `end is too thin to be metal`);
  // The two bounds are judged DIFFERENTLY, and the difference is which kind of
  // claim each one is. coneR/3 is a PROPORTION of the cut — true of any bevel,
  // however it was sized — so it is warned about whoever chose the face width.
  // The web is a SECTION, and sections in this movement are `stockFloor`'s
  // judgement on the built mesh (§50), not a bar the generator imposes: a caller
  // that DECLARES a face width has declared the section with it, and
  // `spiderSpec` declares one deliberately thinner than this, on the measured
  // ground that the blank it replaces shipped thinner still. So the web bound
  // shapes the DERIVED width — where the generator is the one choosing, and
  // should choose honestly — and the only thing warned about for a declared one
  // is the hard guard below, where the bore eats the root cone outright.
  if (faceWidth === undefined && faceCapWeb <= 0)
    warn(`TODO 138 bevel ${teeth}t: no face width leaves ${BEVEL_WEB_MIN} of web at the small end `
      + `(bores ${boreR} / ${mateBoreR ?? boreR} against coneR ${coneR.toFixed(4)}) — this pair cannot be `
      + 'cut with metal between its hole and its teeth');
  // THE FACE BAND IS CUT AT TWO CONE DISTANCES, ρ ∈ [coneRi, coneR] — the front
  // and back cones of real bevel practice, not planes perpendicular to the
  // axis. Both choices leave the FLANKS alone, so this is not a P0 question,
  // and the first build of this generator used planes. Measured, planes are
  // wrong twice over:
  //
  //   · they let the tooth TIP run past the cone distance, to ρ = z/cos θ_tip.
  //     That material has no mate — it stands beyond the end of the other
  //     member's tooth — and it is what made the blank reach FURTHER OUT than
  //     the sheared form it replaces (r 1.9964 against 1.7576 on the
  //     motion-works mitre), turning a free conversion into a packaging fight
  //     over metal that does no work;
  //   · and it makes the two members' bands agree only ON the pitch cone,
  //     where ρ·sin γ = ρ·cos γ_mate. At a cone distance the bands are shared
  //     EVERYWHERE by construction, because both members measure ρ from the
  //     same apex.
  //
  // Cut here instead, the blank reaches coneR·sin θ_tip = 1.697, inside the old
  // form's 1.7576, and its z band sits inside the old one too — so the fold
  // costs nothing in position space (tools/probe-138-fold-price.mjs prices it).
  const coneRi = coneR - faceW;
  // The bore is a true cylinder, and its two ends land exactly ON the two band
  // spheres: a point at cylindrical radius boreR and z = √(ρ² − boreR²) stands
  // at ρ from the apex. So each cap is a chord of its own sphere, rim to bore,
  // which is the back cone a real blank is turned with.
  const zBoreOut = Math.sqrt(Math.max(0, coneR * coneR - boreR * boreR));
  const zBoreIn = Math.sqrt(Math.max(0, coneRi * coneRi - boreR * boreR));
  const zBack = coneR * Math.cos(gamma);
  const zFront = coneRi * Math.cos(gamma);
  if (thetaTip > (85 * Math.PI) / 180)
    warn(`TODO 138 bevel ${teeth}t: tip cone at ${((thetaTip * 180) / Math.PI).toFixed(1)}° — `
      + `a plane-bounded blank cannot hold a face gear this flat`);
  // The bore must stay inside the small end's root cone, or the cap has no
  // material between the two. This is the CONICAL analogue of minGearTeeth's
  // spur floor (does the root CIRCLE clear the bore?) — asked about a root that
  // is a CONE standing off the axis, which is why the spur floor's rejection of
  // these members at 10 teeth was answering the wrong question (TODO 85).
  if (boreR >= coneRi * Math.sin(thetaRoot))
    warn(`TODO 138 bevel ${teeth}t: bore ${boreR} reaches the root cone `
      + `(${(coneRi * Math.sin(thetaRoot)).toFixed(4)}) at the small end — no blank material left`);
  return {
    module: m, teeth, mateTeeth, shaftAngle: SIGMA, gamma, gammaMate,
    pitchR, coneR, coneRi, faceW, backR, vTeeth, vTeethMate, flat,
    thetaTip, thetaRoot, thetaRootMate, zFront, zBack, zBoreIn, zBoreOut, boreR, theta,
    tipR: coneR * Math.sin(thetaTip),     // the farthest the blank reaches from its axis
    // THE TWO FLAT FACES, and they are the blank's MOUNTING planes: the web is
    // bounded by the planes where the root cone crosses the band's two ends, so
    // these are the annuli a collar, a saw ring or a screw seats against. Cited
    // here rather than recomputed at each site — makeConicalGear cuts to them
    // and TODO 136's keyless stations measure from them.
    zWebLo: coneRi * Math.cos(thetaRoot),
    zWebHi: coneR * Math.cos(thetaRoot),
    zTipLo: coneRi * Math.cos(thetaTip),  // the blank's small-end extremity — tooth tips, not a face
    // The web where the blank is thinnest — bore to root cone at the SMALL end.
    // REPORTED rather than gated (see the face-width bounds above); §50's
    // instrument is what judges a section on the built mesh.
    webLo: coneRi * Math.sin(thetaRoot) - boreR,
  };
}

// The angular outline: `teeth` copies of the developed profile, mapped by the
// two maps above. Returned as [[φ, θ], …] walked once around.
//
// IT IS NOT A FUNCTION OF φ, and assuming it was cost a working afternoon. The
// §136 flank is RADIAL by the Willis degeneracy — that is the whole reason the
// profile is conjugate — so in (φ, θ) each flank is a VERTICAL run and one
// azimuth carries several θ. Measured on a 10-tooth alarm bevel, 40 of the
// outline's 130 steps do not increase in φ. A `θ ≤ Θ(φ)` test therefore has
// no well-defined Θ and reads whichever branch it lands on: it put a vertex of
// the gear's own mesh 7.46° "outside" the solid that contains it.
//
// So point-in-solid is done in the DEVELOPED PLANE, where the same outline is
// the simple closed polygon TODO 100's `outlines` gate already holds it to be,
// and `bevelOutlineFlat` below is that polygon. The inverse maps are the two
// forward ones read backwards: r = backR + coneR·tan(θ − γ), a = φ·cos γ.
export function bevelOutline(spec) {
  const tooth = cycloidalToothPath(spec.flat);
  const pitch = (Math.PI * 2) / spec.teeth;
  const invCos = 1 / Math.cos(spec.gamma);
  const out = [];
  for (let i = 0; i < spec.teeth; i++)
    for (const [r, dAz] of tooth) out.push([i * pitch + dAz * invCos, spec.theta(r)]);
  return out;
}

// THE TEST RING: the same outline plotted at the REAL azimuth φ against the
// back-cone radius r. A closed simple ring of `teeth` teeth about the origin —
// topologically a spur outline — so an instrument tests a point against it with
// the ordinary crossing count it already has, instead of inventing a test for a
// boundary that is multivalued in θ.
//
// NOT the developed plane, and the difference cost a run. Developing properly
// uses a = φ·cos γ, which unrolls the gear into a SECTOR of angle 2π·cos γ —
// 4.443 rad for a mitre, not a closed ring — and a crossing count against a
// curve that does not close reports whatever the closing chord happens to cut:
// measured, a vertex of the gear's own mesh read 1.0840 outside the solid that
// contains it. Plotting against φ closes the ring exactly, because the forward
// map φ = i·2π/z + dAz/cos γ is 2π-periodic by construction.
//
// THE ONE COST, stated: azimuthal distances come out scaled by 1/cos γ (×1.414
// at a mitre) because φ is the real azimuth and the profile's own is a·. Radial
// distances are exact. So a depth read from this ring is never an UNDER-report,
// which is the safe direction for a penetration measure.
export function bevelOutlineRing(spec) {
  return bevelOutline(spec).map(([phi, th]) => {
    const r = spec.backR + spec.coneR * Math.tan(th - spec.gamma);
    return [r * Math.cos(phi), r * Math.sin(phi)];
  });
}

// The blank: a TOOTHED BAND on the cone and a FLAT WEB inboard of it.
//
// The band is ρ ∈ [coneRi, coneR] between the root cone and the angular outline
// Θ(φ) — apex-ruled, shared with the mate, and the only part that meshes. The
// web is the metal from the root cone in to the bore, and it is bounded by two
// PLANES at z = ρ·cos θ_root for ρ = coneRi and coneR, which is exactly where the
// root cone crosses the band's two ends. So the two regions join along the root
// cone with nothing to reconcile.
//
// THE WEB IS FLAT BECAUSE A FACE GEAR IS A PLATE. Running the blank inboard at
// constant CONE DISTANCE instead — which is what this builder did first, and
// which is right for a 45° mitre — puts the bore at √(coneR² − bore²), and for a
// shallow cone that is a deep dish. Measured on TODO 136's keyless crown wheel
// (γ = 68.199°): the teeth are a 0.793-thick ring, and the spherical web carried
// the blank 3.594 up its own axis to reach them — on the arbor the transfer
// wheel shares. Flat, the whole member is 0.794 thick.
//
// Six rings of equal length and six quad strips, one closed meridian swept once
// around: bore → web → front cap → THE RULED FLANK → back cap → web → bore. In a
// tooth GAP the two cap strips collapse (Θ = θ_root), and that is harmless
// because every vertex still carries a non-degenerate neighbour — the root-cone
// rings through the web strips, the outline rings through the ruled flank — so
// `computeVertexNormals` never sees a vertex with only null cross products.
//
// CLOSED ON PURPOSE, including the two faces nobody sees once it is mounted:
// `meshClearance`'s near-zero guard is a PARITY RAYCAST and an open body makes
// the crossing count odd, which is how the chain once read as colliding with a
// spring 3.7 units away (TODO 27).
export function makeConicalGear({ teeth, module, mateTeeth, faceWidth, shaftAngleDeg = 90,
  boreR = 0.4, mateBoreR, material, name = '' }) {
  // `mateBoreR` is not decoration: the face width is the PAIR's (see
  // bevelToothSpec), so a member built without its mate's bore derives a band
  // the mate cannot honour, and the two ends of one corner disagree about where
  // the teeth are. Every call site that knows the mate's bore passes it.
  const spec = bevelToothSpec({ module, teeth, mateTeeth, faceWidth, shaftAngleDeg, boreR, mateBoreR });
  const outline = bevelOutline(spec);
  const N = outline.length;
  const { coneR, coneRi, thetaRoot, zWebLo, zWebHi } = spec;
  const pos = [];
  // One ring per meridian station. `at(k)` gives that station's (r, z) for the
  // azimuth's own outline angle, so the whole blank is six sweeps of one loop.
  const ring = (at) => {
    const base = pos.length / 3;
    for (let k = 0; k < N; k++) {
      const [phi, th] = outline[k];
      const [r, z] = at(th);
      pos.push(r * Math.cos(phi), r * Math.sin(phi), z);
    }
    return base;
  };
  // A HOLE DRAWN AS A POLYGON IS SMALLER THAN ITS RADIUS, and this blank's
  // azimuths are the TOOTH OUTLINE's — clustered on the flanks and sparse across
  // the gaps, because all six rings share one loop so the strips stay quads. So
  // the bore's widest chord spans most of a tooth gap, and drawn through points
  // at boreR it leaves metal poking in to boreR·cos(Δφ/2). Measured on the
  // 8-tooth clutch rim: a 0.6 bore over a 0.45 stem read 0.1405 against the 0.15
  // floor — the missing 0.0095 is exactly that chord. The ring is dilated so the
  // HOLE is boreR everywhere, which is `flatsR`'s convention (a section is what
  // it measures across the flats) applied to a hole instead of a shaft.
  let boreGap = 0;
  for (let k = 0; k < N; k++) {
    const a = outline[k][0], b = outline[(k + 1) % N][0];
    let d = b - a; while (d <= -Math.PI) d += Math.PI * 2; while (d > Math.PI) d -= Math.PI * 2;
    boreGap = Math.max(boreGap, Math.abs(d));
  }
  const boreDrawR = boreR / Math.cos(boreGap / 2);
  const R0 = ring(() => [boreDrawR, zWebLo]);                               // bore, web side lo
  const R1 = ring(() => [coneRi * Math.sin(thetaRoot), zWebLo]);            // root cone, inner
  const R2 = ring((th) => [coneRi * Math.sin(th), coneRi * Math.cos(th)]);  // outline, inner
  const R3 = ring((th) => [coneR * Math.sin(th), coneR * Math.cos(th)]);    // outline, outer
  const R4 = ring(() => [coneR * Math.sin(thetaRoot), zWebHi]);             // root cone, outer
  const R5 = ring(() => [boreDrawR, zWebHi]);                               // bore, web side hi
  const idx = [];
  // Wound so the meridian's own circuit gives outward normals; the closed-solid
  // control in probe-138-bevel-roll asserts the signed volume is positive, which
  // is what makes that a measured claim rather than a reasoned one.
  const strip = (a, b) => {
    for (let k = 0; k < N; k++) {
      const k1 = (k + 1) % N;
      idx.push(a + k, b + k1, b + k, a + k, a + k1, b + k1);
    }
  };
  strip(R0, R1);   // web, lower face
  strip(R1, R2);   // front cap, root cone out to the outline
  strip(R2, R3);   // THE RULED FLANK — the working surface
  strip(R3, R4);   // back cap, outline in to the root cone
  strip(R4, R5);   // web, upper face
  strip(R5, R0);   // the bore
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const g = new THREE.Group();
  const body = new THREE.Mesh(geo, material || MATS.steel);
  // §136's solid declaration, for the kind of body it did not anticipate. This
  // one is neither a prism nor a sheared prism: point-in-solid is an angular
  // outline test, so the instruments are handed the outline itself rather than
  // a z-band they would have to infer a shear from.
  // The declaration an instrument needs to test a point EXACTLY: the band, the
  // bore, and the developed polygon plus the three constants that invert the
  // maps onto it. The angular outline rides along for drawing and for the
  // builder's own asserts, but it is NOT what point-in-solid should use.
  //
  // TWO REGIONS SINCE TODO 136, because the blank has two. The band is the
  // toothed part and is what meshes; inboard of the root cone the web is a
  // PLATE, bounded by the planes z = zWebLo and z = zWebHi, and its points lie
  // INSIDE the band's inner cone distance — measured, 0.128 inside on the alarm
  // corner's bevel and 1.515 on TODO 136's crown wheel. A declaration that
  // names only the band therefore describes a solid the builder does not cut,
  // and `probe-crossed-axis-mesh` refused every row rather than measure one
  // (which is the honest failure, and why the drift was visible at all).
  //
  // The web's outer wall is the root cone itself, r = z·tan θ_root, so the two
  // regions meet along it with nothing to reconcile — the same join the ring
  // comment above describes, said in the form an instrument can test.
  body.userData.solid = { kind: 'apexCone', rhoLo: coneRi, rhoHi: coneR, boreR, outline,
    ringPoly: bevelOutlineRing(spec), gamma: spec.gamma, backR: spec.backR, coneR,
    zWebLo, zWebHi, tanRoot: Math.tan(thetaRoot) };
  g.add(body);
  g.userData.r = spec.pitchR;
  g.userData.teeth = teeth;
  g.userData.module = module;
  // NOT `userData.bevel`, which this file already uses for a NUMBER — the
  // extrude bevel's XY growth, read by the heart cam's clearance arithmetic. A
  // cone spec under that name reads as a size wherever the number is expected
  // and silently produces NaN; measured, the §66 schematic pass took
  // `bevel.coneR` off a seconds-cam arbor and moved its pitch circle to NaN,
  // which left the §39 depth assert reporting a NaN movement.
  g.userData.cone = spec;
  if (name) g.name = name;
  return g;
}

// TODO 151 — THE BLANK'S SWEPT ENVELOPE, and a clearance between two of them
// that is a BOUND, not an estimate. A bevel blank turns about its own axis, so
// the metal it can ever occupy is its body of REVOLUTION: the outline taken at
// the tip cone everywhere. That is the solid a corner-siting solve has to keep
// clear — a clearance read off the posed teeth holds at one setting-input angle
// and not the next — and it has a closed meridian, which is what makes the
// distance to it exact: for a solid of revolution the nearest point lies in the
// query point's own meridian half-plane, so the 3-D distance IS a 2-D distance
// to one polygon.
//
// The polygon is built to CONTAIN every meridian the cutter leaves, never to
// approximate it (makeConicalGear's six rings, read backwards):
//   · bottom web  z = zWebLo, axis → the root cone at coneRi;
//   · FRONT CAP   the straight chord to the tip at coneRi — the mesh joins R1
//     to R2 with ONE strip, so the cut face is that chord, not the sphere, and
//     every lower tooth's chord lies on the far side of it;
//   · the tip ray θ = θtip, coneRi → coneR — the outline never exceeds it;
//   · BACK CAP    the sphere coneR, drawn CIRCUMSCRIBED (tangent segments), so
//     the chords the mesh draws there lie inside it;
//   · top web     z = zWebHi back to the axis. The bore is FILLED: the only
//     thing in it is the rod the blank is keyed to.
// The one place the mesh leaves that solid is across AZIMUTH: two outline
// vertices joined by a straight edge stand in by at most r·(1 − cos(g/2)) for
// the outline's widest gap g, so that is carried as `eps` and added to the
// target by the clearance below rather than hidden in the polygon.
const _envCache = new Map();
export function bevelBlankEnvelope(spec) {
  const key = [spec.module, spec.teeth, spec.mateTeeth, spec.shaftAngle, spec.faceW].join('|');
  const hit = _envCache.get(key);
  if (hit) return hit;
  const { coneR, coneRi, thetaRoot: tr, thetaTip: tt, zWebLo, zWebHi, tipR } = spec;
  const poly = [[0, zWebLo], [coneRi * Math.sin(tr), zWebLo], [coneRi * Math.sin(tt), coneRi * Math.cos(tt)],
    [coneR * Math.sin(tt), coneR * Math.cos(tt)]];
  const nArc = 16, dA = (tt - tr) / nArc, rC = coneR / Math.cos(dA / 2);
  for (let i = 1; i <= nArc; i++) {
    const a = tt - (i - 0.5) * dA;
    poly.push([rC * Math.sin(a), rC * Math.cos(a)]);
  }
  poly.push([coneR * Math.sin(tr), zWebHi], [0, zWebHi]);
  const outline = bevelOutline(spec);
  let g = 0;
  for (let k = 0; k < outline.length; k++) {
    let d = outline[(k + 1) % outline.length][0] - outline[k][0];
    while (d <= -Math.PI) d += Math.PI * 2; while (d > Math.PI) d -= Math.PI * 2;
    g = Math.max(g, Math.abs(d));
  }
  const eps = tipR * (1 - Math.cos(g / 2));
  let R = 0;
  for (const [r, z] of poly) R = Math.max(R, Math.hypot(r, z));
  // the SURFACE, as arc length along every edge but the axis (the last one)
  const edges = [];
  let S = 0;
  for (let i = 0; i + 1 < poly.length; i++) {
    const [r0, z0] = poly[i], [r1, z1] = poly[i + 1];
    const L = Math.hypot(r1 - r0, z1 - z0);
    edges.push({ s0: S, L, r0, z0, r1, z1 });
    S += L;
  }
  const at = (s) => {
    s = Math.min(S, Math.max(0, s));
    for (const e of edges) if (s <= e.s0 + e.L || e === edges[edges.length - 1]) {
      const f = e.L > 0 ? Math.min(1, Math.max(0, (s - e.s0) / e.L)) : 0;
      return [e.r0 + (e.r1 - e.r0) * f, e.z0 + (e.z1 - e.z0) * f];
    }
    return [0, 0];
  };
  // The exact form the distance field reads: the six straight edges with the
  // back cap as its CHORD, plus the circular segment beyond that chord (ρ ≤
  // coneR over θ ∈ [θroot, θtip]) whose curved side is measured as the arc it
  // is. The circumscribed `poly` above stays the SURFACE that is sampled —
  // it contains the arc, so sampling it can only read nearer, never farther.
  const P0 = [0, zWebLo], P1 = poly[1], P2 = poly[2], P3 = poly[3], P4 = [coneR * Math.sin(tr), zWebHi], P5 = [0, zWebHi];
  const lines = [P0, P1, P2, P3, P4, P5];
  const env = { poly, eps, g, R, S, at, lines, arc: { rho: coneR, t0: tr, t1: tt, c3: P3, c4: P4 } };
  _envCache.set(key, env);
  return env;
}
// Signed distance to an envelope's meridian (negative inside), r ≥ 0: the
// straight edges of `lines` (closed, back cap as its chord) and the back arc
// exactly; inside is inside the chord polygon OR in the arc's segment.
function _sdEnv(E, x, y) {
  const P = E.lines, A = E.arc;
  let d2 = Infinity, inside = false;
  const n = P.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = P[j][0], ay = P[j][1], bx = P[i][0], by = P[i][1];
    const ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
    if ((ay > y) !== (by > y) && x < ax + ((y - ay) * ex) / ey) inside = !inside;
    if (j === 3) continue;   // P3 → P4 is the arc's chord: not a face, the arc below is
    const ee = ex * ex + ey * ey;
    let t = ee > 0 ? (wx * ex + wy * ey) / ee : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = wx - ex * t, dy = wy - ey * t, q = dx * dx + dy * dy;
    if (q < d2) d2 = q;
  }
  const rho = Math.hypot(x, y), th = Math.atan2(x, y);   // θ off the +z axis
  let dArc;
  if (th >= A.t0 && th <= A.t1) {
    dArc = Math.abs(rho - A.rho);
    // beyond the chord and inside the sphere: the segment is metal too
    if (!inside && rho <= A.rho) {
      const cx = A.c4[0] - A.c3[0], cy = A.c4[1] - A.c3[1];
      if ((x - A.c3[0]) * cy - (y - A.c3[1]) * cx <= 0 === (0 - A.c3[0]) * cy - (0 - A.c3[1]) * cx > 0) inside = true;
    }
  } else {
    dArc = Math.min(Math.hypot(x - A.c3[0], y - A.c3[1]), Math.hypot(x - A.c4[0], y - A.c4[1]));
  }
  const d = Math.min(Math.sqrt(d2), dArc);
  return inside ? -d : d;
}
// frame: { o: [x,y,z] the apex, a: [x,y,z] the unit axis the blank's +z maps to }
function _basis(a) {
  const h = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let u = [a[1] * h[2] - a[2] * h[1], a[2] * h[0] - a[0] * h[2], a[0] * h[1] - a[1] * h[0]];
  const n = Math.hypot(...u); u = u.map((c) => c / n);
  const v = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]];
  return { u, v };
}
// Does blank A's envelope clear blank B's by `target` everywhere? A BOUND in
// both directions it answers: `true` only when every point of A's surface is
// proved at least target (+ both eps) from B's solid, `false` whenever a point
// of A's surface is measured inside that, and — the one conservative choice —
// `false` too when the answer sits inside the finest sampling's own covering
// radius. The surface is sampled on a grid whose every point lies within δ of
// a sample (δ/2 along the meridian's arc length, δ/2 of azimuthal arc), and a
// distance field is 1-Lipschitz, so an unsampled point reads at most δ below
// its sample: samples at or above target + δc are settled coarsely, the rest
// are re-sampled at δf over exactly their own cell.
export const ENVELOPE_DELTAS = [0.2, 0.05, 0.0125, 0.005];
export const ENVELOPE_DELTA_FINE = ENVELOPE_DELTAS[ENVELOPE_DELTAS.length - 1];
export function revolvedBlanksClear(A, fA, B, fB, target) {
  return revolvedBlanksClearance(A, fA, B, fB, target).ok;
}
// …and the same judgement with the certified LOWER BOUND it proved on the way
// (`lb`, meaningful when `ok`): every settled cell contributes its sample's
// reading less its own covering radius, a culled one its sphere bound less
// δ0, so the true clearance of the two blanks as cut is at least `lb`. A
// caller moving one blank rigidly by less than lb − target cannot bring the
// pair under target — the distance to a set is 1-Lipschitz — which is what
// lets a scan step by it without skipping a window.
export function revolvedBlanksClearance(A, fA, B, fB, target) {
  const tgt = target + A.eps + B.eps;
  const oA = fA.o, oB = fB.o, aB = fB.a;
  const epsAB = A.eps + B.eps;
  const apart = Math.hypot(oA[0] - oB[0], oA[1] - oB[1], oA[2] - oB[2]) - A.R - B.R;
  if (apart >= tgt) return { ok: true, lb: apart - epsAB };
  const NO = { ok: false, lb: -Infinity };
  let lb = Infinity;
  const aA = fA.a;
  // COAXIAL blanks — two keyed to one rod — are two solids of revolution about
  // ONE axis, so their distance is the distance between their meridians in a
  // single half-plane (turning a point about the shared axis into the other's
  // meridian never lengthens the gap). The near set is then a whole ring and
  // the 2-D sampling below would refine all of it; the meridian is 1-D and
  // settles it exactly: A's boundary sampled at δ, so every point of it lies
  // within δ/2 of a sample.
  {
    const dotA = aA[0] * aB[0] + aA[1] * aB[1] + aA[2] * aB[2];
    const w = [oB[0] - oA[0], oB[1] - oA[1], oB[2] - oA[2]];
    const wz = w[0] * aA[0] + w[1] * aA[1] + w[2] * aA[2];
    const off = Math.hypot(w[0] - wz * aA[0], w[1] - wz * aA[1], w[2] - wz * aA[2]);
    if (Math.abs(Math.abs(dotA) - 1) < 1e-9 && off < 1e-9) {
      const sgn = Math.sign(dotA), df = ENVELOPE_DELTA_FINE;
      const n = Math.ceil(A.S / df);
      for (let k = 0; k <= n; k++) {
        const [r, z] = A.at((k * A.S) / n);
        const d = _sdEnv(B, r, sgn * (z - wz));
        if (d < tgt + df / 2) return NO;
        if (d - df / 2 < lb) lb = d - df / 2;
      }
      // B wholly inside A would never meet A's boundary: its web point is tested
      const zm = (B.poly[0][1] + B.poly[B.poly.length - 1][1]) / 2;
      if (_sdEnv(A, B.poly[1][0] / 2, wz + sgn * zm) < tgt) return NO;
      return { ok: true, lb: lb - epsAB };
    }
  }
  const sdB = (x, y, z) => {
    const qx = x - oB[0], qy = y - oB[1], qz = z - oB[2];
    const q2 = qx * qx + qy * qy + qz * qz;
    const zb = qx * aB[0] + qy * aB[1] + qz * aB[2];
    return _sdEnv(B, Math.sqrt(Math.max(0, q2 - zb * zb)), zb);
  };
  // B inside A with no surface crossing would read clear from A's side alone:
  // a point of B's web is tested against A's solid
  const { u: ub } = _basis(aB);
  const zm = (B.poly[0][1] + B.poly[B.poly.length - 1][1]) / 2, rm = B.poly[1][0] / 2;
  const pB = [oB[0] + aB[0] * zm + ub[0] * rm, oB[1] + aB[1] * zm + ub[1] * rm, oB[2] + aB[2] * zm + ub[2] * rm];
  return _sampledClearance(A, fA, sdB, oB, B.R, pB, tgt, epsAB);
}
// THE SAMPLER both judgements share (TODO 185 split it out of the pair
// judgement above, unchanged): A's envelope surface against any solid given
// as a signed distance `sdB`, culled by that solid's bounding sphere (centre
// cB, radius RB), with `pB` a point inside it for the containment test.
function _sampledClearance(A, fA, sdB, cB, RB, pB, tgt, epsAB) {
  const NO = { ok: false, lb: -Infinity };
  let lb = Infinity;
  const oA = fA.o, aA = fA.a;
  const { u, v } = _basis(aA);
  const world = (r, z, psi) => {
    const c = Math.cos(psi) * r, s = Math.sin(psi) * r;
    return [oA[0] + aA[0] * z + u[0] * c + v[0] * s, oA[1] + aA[1] * z + u[1] * c + v[1] * s,
      oA[2] + aA[2] * z + u[2] * c + v[2] * s];
  };
  {
    const qx = pB[0] - oA[0], qy = pB[1] - oA[1], qz = pB[2] - oA[2];
    const za = qx * aA[0] + qy * aA[1] + qz * aA[2];
    if (_sdEnv(A, Math.sqrt(Math.max(0, qx * qx + qy * qy + qz * qz - za * za)), za) < tgt) return NO;
  }
  // Level 0 covers the whole surface at ENVELOPE_DELTAS[0]; each later level
  // re-samples only the cells the previous one could not settle, over exactly
  // those cells, at its own δ. A cell's sample reading below target fails the
  // pair outright; one within δ of it is handed down; at the last level it
  // fails too — the one conservative choice.
  const d0 = ENVELOPE_DELTAS[0];
  const rows = Math.ceil(A.S / d0);
  const ds = A.S / rows;   // ≤ δ0: each row owns ds of arc length, so ds/2 ≤ δ0/2 to its sample
  let cells = [];
  for (let k = 0; k <= rows; k++) {
    const s = k * ds, [r, z] = A.at(s);
    const n = Math.max(1, Math.ceil((2 * Math.PI * r) / d0));
    for (let j = 0; j < n; j++) {
      const psi = (j * 2 * Math.PI) / n;
      const p = world(r, z, psi);
      // B lies inside its sphere R: a sample that far off is settled unread
      const sph = Math.hypot(p[0] - cB[0], p[1] - cB[1], p[2] - cB[2]) - RB;
      if (sph >= tgt + d0) { if (sph - d0 < lb) lb = sph - d0; continue; }
      const d = sdB(p[0], p[1], p[2]);
      if (d < tgt) return NO;
      if (d < tgt + d0) cells.push([s, ds / 2, psi, Math.PI / n]);
      else if (d - d0 < lb) lb = d - d0;
    }
  }
  for (let lv = 1; lv < ENVELOPE_DELTAS.length && cells.length; lv++) {
    const dl = ENVELOPE_DELTAS[lv], last = lv === ENVELOPE_DELTAS.length - 1, next = [];
    for (const [s0, hs, psi0, hpsi] of cells) {
      // the cell [s0 ± hs] × [psi0 ± hpsi], split into sub-cells whose own
      // half-widths are ≤ δ/2 along the meridian and in azimuthal arc
      const ns = Math.max(1, Math.ceil((2 * hs) / dl)), hss = hs / ns;
      for (let a = 0; a < ns; a++) {
        const s = s0 - hs + (2 * a + 1) * hss;
        if (s < 0 || s > A.S) { if (s - hss > A.S || s + hss < 0) continue; }
        const [r, z] = A.at(s);
        // the widest radius in this sub-row bounds its arc (r moves ≤ hss along it)
        const np = Math.max(1, Math.ceil((2 * hpsi * (r + hss)) / dl)), hp = hpsi / np;
        for (let c = 0; c < np; c++) {
          const psi = psi0 - hpsi + (2 * c + 1) * hp;
          const p = world(r, z, psi);
          const d = sdB(p[0], p[1], p[2]);
          if (d < tgt) return NO;
          if (d < tgt + dl) { if (last) return NO; next.push([s, hss, psi, hp]); }
          else if (d - dl < lb) lb = d - dl;
        }
      }
    }
    cells = next;
  }
  return { ok: true, lb: lb - epsAB };
}
// TODO 185 — A BLANK AGAINST A SWEPT DISC. A wheel or star turning about its
// own axis can occupy, over a revolution, exactly the solid cylinder of its
// tip radius over its axial band — so that cylinder is its swept envelope, and
// unlike a bevel blank's it needs no azimuthal allowance (eps 0): every tooth
// lies inside its own tip circle. `D` is { o, a, r, zLo, zHi }: the axis
// through o along the unit a, the tip radius r, and the band [zLo, zHi]
// measured along a from o. The distance to a cylinder is exact in its own
// meridian (ρ, z), so this is the pair judgement above with that one solid in
// place of B's envelope — the same sampler, the same certified lower bound.
export function revolvedBlankDiscClearance(A, fA, D, target) {
  const tgt = target + A.eps;
  const a = D.a, zm = (D.zLo + D.zHi) / 2, hz = (D.zHi - D.zLo) / 2;
  const c = [D.o[0] + a[0] * zm, D.o[1] + a[1] * zm, D.o[2] + a[2] * zm];
  const R = Math.hypot(D.r, hz);
  const oA = fA.o;
  const apart = Math.hypot(oA[0] - c[0], oA[1] - c[1], oA[2] - c[2]) - A.R - R;
  if (apart >= tgt) return { ok: true, lb: apart - A.eps };
  // §338 landing 17 — a disc COAXIAL with the blank (a bush on the blank's own arbor) is a
  // second solid of revolution about ONE axis, so their distance is the distance between their
  // meridians in a single half-plane: revolvedBlanksClearance's coaxial law, with the disc's
  // meridian the rectangle ρ ≤ r, z ∈ [zLo, zHi]. The 2-D sampling below would refine the whole
  // ring where the disc nears the blank's web — measured, these calls were a fifth of a boot's
  // build — while the meridian is 1-D and settles it exactly: A's boundary sampled at δ, every
  // point of it within δ/2 of a sample, the distance 1-Lipschitz.
  {
    const aA = fA.a, dotA = aA[0] * a[0] + aA[1] * a[1] + aA[2] * a[2];
    const w = [D.o[0] - oA[0], D.o[1] - oA[1], D.o[2] - oA[2]];
    const wz = w[0] * aA[0] + w[1] * aA[1] + w[2] * aA[2];
    const off = Math.hypot(w[0] - wz * aA[0], w[1] - wz * aA[1], w[2] - wz * aA[2]);
    if (Math.abs(Math.abs(dotA) - 1) < 1e-9 && off < 1e-9) {
      const sgn = Math.sign(dotA), df = ENVELOPE_DELTA_FINE;
      // the disc's own meridian distance at A's (ρ, z): z read along the disc's axis from D.o
      const sdM = (rho, zA) => {
        const zb = sgn * (zA - wz), dr = rho - D.r, dz = Math.max(D.zLo - zb, zb - D.zHi);
        return dr <= 0 && dz <= 0 ? Math.max(dr, dz) : Math.hypot(Math.max(dr, 0), Math.max(dz, 0));
      };
      let lb = Infinity;
      const n = Math.ceil(A.S / df);
      for (let k = 0; k <= n; k++) {
        const [r, z] = A.at((k * A.S) / n);
        const d = sdM(r, z);
        if (d < tgt + df / 2) return { ok: false, lb: -Infinity };
        if (d - df / 2 < lb) lb = d - df / 2;
      }
      // the disc wholly inside A would never meet A's boundary: its centre is tested
      if (_sdEnv(A, 0, wz + sgn * zm) < tgt) return { ok: false, lb: -Infinity };
      return { ok: true, lb: lb - A.eps };
    }
  }
  const sd = (x, y, z) => {
    const qx = x - D.o[0], qy = y - D.o[1], qz = z - D.o[2];
    const zb = qx * a[0] + qy * a[1] + qz * a[2];
    const rho = Math.sqrt(Math.max(0, qx * qx + qy * qy + qz * qz - zb * zb));
    const dr = rho - D.r, dz = Math.max(D.zLo - zb, zb - D.zHi);
    return dr <= 0 && dz <= 0 ? Math.max(dr, dz) : Math.hypot(Math.max(dr, 0), Math.max(dz, 0));
  };
  return _sampledClearance(A, fA, sd, c, R, c, tgt, A.eps);
}

// Punch a central bore plus `spokes` crescent (annular-sector) cutouts into a
// wheel shape — the classic clock-wheel crossing. innerR/outerR bound the arms.
// armFrac is the fraction of the circumference kept as arm material: 0.15
// is skeleton-caliber openworking — the windows dominate and the wheel
// reads as rim + hub + slender spokes, yet 4–5 straight arms in
// compression/tension still close the load path from hub to rim.
// TODO 168 — A BORE IS A CIRCLE, to a DERIVED chord sag. makeGear and
// makePinion extrude at curveSegments 3, and an absarc samples a full circle
// at 2 × curveSegments = 6 points, so every bore they cut (hubbed wheels too)
// was a HEXAGON whose flats stood r·(1 − cos 30°) = 13.4% of r inside the
// circle asked for: the alarm setting wheel's 3.05 bore came out 2.641 across
// the flats, inside the 3.0 tube it rides at +0.05 and 0.1414 off the hour
// tube. The crossings' arcs keep curveSegments 3 (no fit rides a window); the
// bore is drawn here with lineTo, so the extrude cannot resample it.
//
// The count is the constraint's, per bore (TODO 102's rule): a chord of an
// n-gon inscribed in r sags r·(1 − cos(π/n)) inside the circle, the sag comes
// straight off the running fit the bore carries, and tessellation may spend at
// most HALF the movement's running fit:
//     r·(1 − cos(π/n)) ≤ PIVOT_BORE_CLEAR / 2
//     ⇒ n = ⌈π / acos(1 − PIVOT_BORE_CLEAR / (2r))⌉
// 9 sides at a 0.4 pinion bore (sag 0.0241), 25 at the 3.05 setting wheel
// (sag 0.0240); never fewer than the hexagon it replaces. Vertices sit ON r —
// absarc's and ringExtrude's convention — so a press fit (bore = shaft) still
// shares metal with the shaft's own vertices, and a running fit keeps at least
// half its clearance.
//
// TODO 175 — AND THE BEVEL IS PAID FOR, not suffered. ExtrudeGeometry grows a
// bevelled shape's contour by bevelSize through the whole depth band (its
// getBevelVec offsets each edge along its normal and takes the miter point),
// and a hole's contour grows INWARD: every flat moves exactly bevelSize and
// every vertex bevelSize/cos(π/n) along its bisector, while the two caps keep
// the contour as drawn. So a bevelled bore was cut bevelSize under its boreR —
// the winding idlers' 0.5 bore came out 0.4095 at the flats on a 0.45 stud,
// the reserve pinion's 0.4 bore 0.1959 on a 0.45 post. `grow` is the part's
// own bevelSize, and the contour is drawn at R′ = r + grow/cos(π/n) with n
// taken from r: the depth band then lands EXACTLY on borePath(r) (vertices on
// r, sag as above) and the caps open into a chamfered mouth at R′. A plain
// r + bevelSize would leave the vertices bevelSize·(sec(π/n) − 1) short.
// The direction holds for a counter-clockwise outer contour, which three.js
// then forces its holes against; an outline wound the other way GROWS its hole
// (the escape wheel's club outline, which passes grow = 0 and is exact by its
// own bevelOffset) — so each builder that passes a grow asserts the band's
// least vertex radius IS r (boreBandGuard), and a flipped winding warns.
export const boreSides = (r) => Math.max(6, Math.ceil(Math.PI / Math.acos(Math.max(-1, 1 - PIVOT_BORE_CLEAR / (2 * r)))));
// `cx, cy` place the bore off the outline's origin (TODO 295 — a cock's jewel
// bore is at its pivot station, not at its own centre); the compensation and
// the winding are the same, and the guard below takes the same centre.
export function borePath(r, grow = 0, cx = 0, cy = 0) {
  const n = boreSides(r), p = new THREE.Path();
  const R = r + grow / Math.cos(Math.PI / n);
  p.moveTo(cx + R, cy);
  for (let k = 1; k < n; k++) p.lineTo(cx + R * Math.cos((-2 * Math.PI * k) / n), cy + R * Math.sin((-2 * Math.PI * k) / n));
  p.closePath();
  return p;
}
// TODO 175 — the band's least vertex radius about the bore's axis must be the
// bore asked for: the metal a shaft meets is the depth band, and a winding that
// grew the hole (or a bevel paid twice) reads here as a number, not a picture.
export function boreBandGuard(geo, r, halfT, who, cx = 0, cy = 0) {
  if (!(r > 0)) return;
  const pos = geo.attributes.position;
  let m = Infinity;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getZ(i)) > halfT + 1e-5) continue;   // float32 positions: 0.8 is stored as 0.80000001
    m = Math.min(m, Math.hypot(pos.getX(i) - cx, pos.getY(i) - cy));
  }
  if (Math.abs(m - r) > 1e-5)
    console.warn(`TODO 175: ${who}'s bore band reads ${m.toFixed(6)} against its bore ${r} — the bevel compensation and the contour's winding disagree`);
}
function addCrossingHoles(shape, spokes, innerR, outerR, boreR, armFrac = 0.15, grow = 0) {
  shape.holes.push(borePath(boreR, grow));   // TODO 168 — a true circle; TODO 175 — drawn past the bevel it will lose
  if (spokes > 0 && outerR > innerR) {
    const seg = (Math.PI * 2) / spokes;
    for (let i = 0; i < spokes; i++) {
      const a0 = i * seg + seg * armFrac * 0.5;
      const a1 = (i + 1) * seg - seg * armFrac * 0.5;
      const h = new THREE.Path();
      h.absarc(0, 0, outerR, a0, a1, false);
      h.absarc(0, 0, innerR, a1, a0, true);
      h.closePath();
      shape.holes.push(h);
    }
  }
}

// Archimedean spiral as a THREE.Curve for TubeGeometry (hairspring / mainspring).
class ArchimedeanSpiral extends THREE.Curve {
  constructor(innerR, outerR, coils, z = 0) {
    super();
    this.innerR = innerR;
    this.outerR = outerR;
    this.coils = coils;
    this.z = z;
  }
  getPoint(t, target = new THREE.Vector3()) {
    const r = this.innerR + (this.outerR - this.innerR) * t;
    const a = t * this.coils * Math.PI * 2;
    return target.set(Math.cos(a) * r, Math.sin(a) * r, this.z);
  }
}

// ---------------------------------------------------------------------------
// Spur gear
// ---------------------------------------------------------------------------

// Trapezoidal-approximation spur gear (see gearOutlineShape — straight chord
// flanks, relieved tip; NOT involute, NOT cycloidal, and no conjugate action
// is modelled — TODO 61 caught both this header and SPEC.md naming a family
// the code does not cut; real cycloidal teeth are roadmap §136).
// pitchRadius = module*teeth/2 (userData.r).
// bevel: false (§25 C) — a gear whose z-budget to its neighbour is smaller
// than the extrude bevel's expansion (bevelThickness ≈ 0.18·t) must be cut
// CRISP: the rendered outline is what collides, not the authored one
// (docs/MODELING.md rule 1). Default true — every existing gear unchanged.
// The smallest tooth count that is still a WHEEL at this module and bore.
// DERIVED from makeGear's own radii, so the guard and the builder cannot
// drift: rootR = module·(teeth/2 − 1.15) has to clear the bore, or the
// "gear" is a ring of air with its teeth hanging off nothing.
//
// The floor also has a hard lower leg at 3, and that one is not aesthetic:
// below it `gearOutlineShape` emits no curves at all, and `Shape.closePath()`
// then reads `curves[curves.length - 1].getPoint` off undefined — a
// TypeError during module evaluation, which kills the whole build. A boot
// that does not happen has no `__clock`, so every instrument in the battery
// is unreachable and nothing can say WHY (TODO 30's failure class, TODO 35's
// instance of it).
// §136 — EVERY cut gear declares what it meshes, and a caller that forgets is
// not quietly given a plausible wheel. The face is an epicycloid generated by
// `m·min(mates)/4` and the root clears `max(mates' addenda)`, so a wrong mate
// list is a wrong SURFACE, not a cosmetic difference — and the failure mode it
// would otherwise take is the one this repo keeps cataloguing: a build that
// looks right and interferes. Warning (not throwing) keeps rule 6's contract —
// boot is silent, so this fails CI's boot-silence gate — while still producing
// an inspectable wheel. The self-Willis fallback is a DISPLAY form: correct as
// a shape, and not a claim that anything meshes it.
const gearMates = (mates, teeth, who) => {
  if (Array.isArray(mates) && mates.length) return mates;
  console.warn(`${who}: ${teeth} teeth cut with no mates declared — falling back to `
    + `self-Willis (mates: [${teeth}]). The profile is a DISPLAY form, not a mesh claim.`);
  return [teeth];
};
export function minGearTeeth(module, boreR = 1, mates = null) {
  // §136 — the dedendum is no longer one constant, so this can no longer BE
  // one. `gearToothSpec`'s root is `pitchR − (max(mates' addenda) + clearance)`,
  // which depends on the mate graph, so the floor is SOLVED against the same
  // spec the builder cuts rather than re-stating a factor beside it. That is
  // the identity the comment above protects, kept by construction: search up
  // from the hard leg for the first count whose cut root clears the bore.
  // Measured, the new dedendum spans ~0.4·m to ~1.53·m against the old flat
  // 1.15·m, so a copied factor would be wrong in BOTH directions.
  if (!mates) return Math.max(3, Math.ceil(2 * (boreR / module + 1.15)));
  for (let n = 3; n <= 400; n++) {
    if (gearToothSpec({ module, teeth: n, mates }).rootR >= boreR) return n;
  }
  return 400;
}
// §115 — THE RADIUS A makeGear BODY ACTUALLY REACHES, for the plan-time
// declarations that have to bound it before the mesh exists. It is NOT
// `module·(N/2 + 1) + bevel`, which is what two of them said, and the two
// errors in that expression pull opposite ways so the sum looked right:
//
//  - the addendum here is 0.95·module, not one module (tipR below), which
//    makes the true tip circle SMALLER than the nominal one;
//  - but the tooth tip is RELIEVED — gearOutlineShape draws it as a
//    quadratic through a control point at tipR·1.02 — and that curve stands
//    PROUD of the tip circle between the two tip corners, by more than the
//    addendum difference gives back.
//
// The bound is the Bézier's own control hull: a quadratic lies inside the
// convex hull of its three control points, so no part of the tip can pass
// tipR·1.02, whatever `curveSegments` samples. Then the extrude's bevel
// grows the outline, and the greatest-radius point sits on the CURVED tip
// where that growth is exactly bevelSize rather than a corner's miter.
//
// Conservative by construction and measured against the metal by §115's
// declared-versus-cut assert, which is what caught this: the 64T governor
// wheel was declared at 7.308 and reaches 7.361.
// ONE expression each, and makeGear below consumes these rather than repeating
// them — a bound that re-derives its subject from a copy goes stale the moment
// the subject moves, which is the drift this whole function exists to catch.
const gearBevel = (module, thickness, on) => (on ? Math.min(thickness * 0.18, module * 0.22) : 0);
const pinionBevel = (module, thickness) => Math.min(thickness * 0.15, module * 0.2);   // makePinion's, the same shape at a pinion's proportions
// makeGear's hub ring: a wall around the bore is a member, so its wall
// answers to STOCK_MIN_U (the third term); the proportion is what makes a
// hub look pared rather than sized. Declared here so `gearFaceReach` reads
// the SAME law the builder cuts (one expression each, as above).
const gearHubR = (pitchR, boreR, hub) => (hub ? Math.max(boreR * 1.6, boreR + STOCK_MIN_U, pitchR * 0.085) : boreR * 1.6);
const GEAR_HUB_H_F = 1.5;                       // the hub ring's height as a multiple of the wheel's thickness (unbevelled)
// §234 — WHERE A WHEEL'S FACES STAND, AS CUT, for a solve that has to hold
// something off a wheel before that wheel exists. Both generators extrude
// `depth: thickness` with the bevel ON, and an extrude's bevelThickness stands
// proud of BOTH faces (TODO 98's finding on the pallet fork): the body is
// thickness + 2·bevel tall, not thickness. The reserve train's swing solve
// read ±thickness/2 and left the setting fold's blank 0.066 u from
// rsvWheel1's face while believing it held CLEAR_MARGIN — the bevel's 0.075
// at each face was the whole difference, and the battery's inspection sweep
// found it as a tooth-periodic contact along the wind axis. `body` is the
// half-height of the toothed body; `hub` the wheel's hub ring (taller, at
// hubR about the axis; a pinion has none). The reserve build asserts both
// against the metal it cuts (rule 6).
export function gearFaceReach({ module, teeth, mates, thickness, boreR = 1, pinion = false, hub = true, bevel: bevelOn = true }) {
  if (pinion) return { body: thickness / 2 + (bevelOn ? pinionBevel(module, thickness) : 0), hub: null };
  const spec = gearToothSpec({ module, teeth, mates: gearMates(mates, teeth, 'gearFaceReach') });
  return { body: thickness / 2 + gearBevel(module, thickness, bevelOn),
    hub: { half: (thickness * GEAR_HUB_H_F) / 2, r: gearHubR(spec.pitchR, boreR, hub) } };
}
// §136 — THE BEVEL'S MITER, which TIP_RELIEF used to hide. The extrude offsets
// the outline outward by `bevel` PERPENDICULAR TO EACH EDGE, so at a convex
// vertex the offset point lands on the bisector at `bevel / sin(θ/2)`, not at
// `bevel`. On an arc that excess is nil; at the corner where the tip land meets
// the epicycloid face it is not. The trapezoid never had to care: its bound
// carried TIP_RELIEF = 1.02, a ~0.145 cushion on the governor wheel that
// swallowed a ~0.0006 miter whole. A cycloidal face ends ON its tip circle, so
// the cushion is gone and the miter is what §115 reads as metal past the
// declaration — measured, exactly the 7.2924-vs-7.293 it reported.
//
// Computed from the SAME outline the builder cuts, so the bound cannot drift
// from its subject, and memoised because the station solves call it in loops.
const _reachCache = new Map();
const gearTrueReach = (spec, bevel) => {
  const key = `${spec.module}|${spec.teeth}|${spec.faceGenR}|${spec.addendum}|${bevel}`;
  let r = _reachCache.get(key);
  if (r !== undefined) return r;
  const pts = cycloidalGearShape(spec).getPoints(1);
  r = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
    let ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y;
    const lu = Math.hypot(ux, uy) || 1, lv = Math.hypot(vx, vy) || 1;
    ux /= lu; uy /= lu; vx /= lv; vy /= lv;
    // THIS IS NOT THE MITER, AND THE COMMENT SAYS SO ON PURPOSE — TODO 86.
    // The outline runs counter-clockwise, so an edge (dx, dy) has outward normal
    // (dy, −dx) and the true offset direction is the SUM of the two, whose
    // length is 2·sin(θ/2) for the interior angle θ. What is computed here is a
    // DIFFERENCE: a direction 90° off that bisector, scaled by the sine of the
    // TURN angle rather than of the half interior angle. The consequence is an
    // OVER-estimate — measured on the keyless setting wheel, 4.1451 against the
    // 3.9424 the correct construction gives — so `gearOuterR` still bounds the
    // metal and §115's declared-versus-cut assert still holds; it simply holds
    // over more room than the tooth needs.
    //
    // It is left wrong rather than fixed here because correcting it is not a
    // profile change. `gearOuterR` feeds station solves, and the 0.2027 it
    // returns to the setting wheel un-binds `SLEEVE_TOP`'s setting-wheel cap in
    // src/main.js — at which point the clutch sleeve reaches to the rim cap
    // instead and `expectedContacts` measures `clutchSleeve ⇄ settingWheel` at
    // 0.1278 against a 0.15 floor. That is its own finding: the cap has been
    // passing on slack this error was lending it, and re-deriving it needs the
    // real closest-approach geometry rather than the sphere-about-the-centre
    // the current cap assumes. TODO 86 carries both halves.
    let nx = uy - vy, ny = vx - ux;
    const ln = Math.hypot(nx, ny);
    const sinHalf = ln / 2 || 1;
    const off = ln > 1e-9 ? bevel / Math.max(sinHalf, 0.2) : bevel;   // clamped: a cusp is not infinite metal
    const bx = b.x + (ln > 1e-9 ? (nx / ln) * off : 0), by = b.y + (ln > 1e-9 ? (ny / ln) * off : 0);
    r = Math.max(r, Math.hypot(bx, by));
  }
  _reachCache.set(key, r);
  return r;
};
export function gearOuterR({ module, teeth, thickness, bevel: bevelOn = true, mates }) {
  // §136 — the tip is the SPEC's tip. It used to be `pitchR + 0.95·m` scaled by
  // TIP_RELIEF, because the trapezoid's tip round bulged past the tip circle by
  // that factor; a cycloidal face ends ON its tip circle, so the 1.02 is gone
  // from this bound (TIP_RELIEF itself stays — `gearOutlineShape` still cuts
  // the two members left on the trapezoid, and it is that outline's constant).
  const spec = gearToothSpec({ module, teeth, mates: gearMates(mates, teeth, 'gearOuterR') });
  const bevel = gearBevel(module, thickness, bevelOn);
  return Math.max(spec.tipR + bevel, gearTrueReach(spec, bevel));
}

export function makeGear({ module, teeth, thickness, boreR = 1, spokes = 5, name = '',
                           material, hub = true, bevel: bevelOn = true, mates, landToHub = false }) {
  const mat = material || MATS.brass;
  mates = gearMates(mates, teeth, 'makeGear');
  // THE TRAP DISARMED AT THE SOURCE (§81's weldAssert precedent). A caller
  // that computes its tooth count — and since §74 Tier B the alarm winding
  // idler does — can hand this builder a count that is not a gear. Warned
  // with the achieved and required numbers per rule 6, then CLAMPED so the
  // build survives to report it: a loud wrong wheel is inspectable, a
  // TypeError is not. Callers should not rely on the clamp; it is the
  // backstop, and the derivation is where the floor belongs.
  const floor = minGearTeeth(module, boreR, mates);
  if (!Number.isFinite(teeth) || teeth < floor) {
    console.warn(`makeGear: ${teeth} teeth is not a wheel at module ${module}, bore ${boreR} `
      + `— need ≥ ${floor} (root radius must clear the bore); clamped to ${floor}`);
    teeth = floor;
  }
  // §136 — the cut is the spec. Flanks are radial (the Willis degeneracy),
  // faces are epicycloids from `m·min(mates)/4`, and the root clears the
  // deepest addendum any mate reaches. Every radius below reads THIS object,
  // so nothing downstream can re-state a factor that has moved.
  const spec = gearToothSpec({ module, teeth, mates });
  const pitchR = spec.pitchR;
  const rootR = spec.rootR;
  const shape = cycloidalGearShape(spec);

  // Skeleton-caliber proportions: hub pared to little more than the bore's
  // seat, wide windows, slender 15% arms (via addCrossingHoles' default) —
  // the windows dominate the face. The toothed rim keeps a 0.7·module band
  // beyond the root land: the earlier 0.45 push read paper-thin under the
  // bevel (0.22·module bite per edge left almost no flat face), so the rim
  // takes back a little meat while arms and hub stay at their leanest.
  // TODO 11 tranche five — THE HUB'S WALL IS STOCK. `boreR * 1.6` is a
  // proportion, and a proportion of a small bore is a thin ring: at the
  // boreR 0.5 the alarm winding idlers, the motion-works minute wheel and
  // both power-reserve wheels are cut with, the wall came out 0.30 u
  // (0.1137 mm) — under §50's floor, and reported as such by five census
  // rows across two debts. The proportion stays (it is what makes a hub look
  // pared rather than sized), with the floor under it as the third term: a
  // ring around a bore is a member, so its WALL answers to STOCK_MIN_U, not
  // to whatever fraction of the bore it happened to be.
  const hubR = gearHubR(pitchR, boreR, hub);   // one law with gearFaceReach (§234)
  // The crossings' inner edge: a land of 0.35 module round the hub, or the bore
  // doubled where that is larger (a proportion, so a large bore keeps a land
  // that looks its size). `landToHub` takes the hub's own term alone, for a
  // wheel whose crossings carry a working part that wants the land as small as
  // the hub allows (§339 3f / TODO 316: the great wheel, whose crossing seats
  // the maintaining spring's pin at the least radius it gives).
  const innerR = landToHub ? hubR + module * 0.35 : Math.max(hubR + module * 0.35, boreR * 2.0);
  const outerR = rootR - module * 0.7;
  const useSpokes = outerR > innerR + module ? spokes : 0;
  const bevel = gearBevel(module, thickness, bevelOn);
  addCrossingHoles(shape, useSpokes, innerR, outerR, boreR, 0.15, bevel);   // TODO 175: the bore pays for the bevel
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevelOn,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 3,
    steps: 1,
  });
  geo.translate(0, 0, -thickness / 2);
  boreBandGuard(geo, boreR, thickness / 2, `makeGear(${teeth}T, m ${module})`);

  const g = new THREE.Group();
  const body = new THREE.Mesh(geo, mat);
  // §136 — THE SOLID THIS MESH IS, declared beside the cut. `parameters.shapes`
  // records the OUTLINE; it does not record what happened to the extrude
  // afterwards, and a reader that assumes "prism, centred on z=0" is right here
  // and wrong for `makeBevelGear`, which shears in z and never centres. An
  // instrument that assumed it measured a band a bevel's metal does not occupy
  // and reported CLEAR (TODO 136). So the band and the shear travel with the
  // metal, the way §194 put the tooth count there: declared, not inferred.
  // On the MESH — `weldGeometry` rebuilds the geometry and carries only `type`
  // and `parameters`, so geometry userData does not survive the weld.
  body.userData.solid = { zLo: -thickness / 2, zHi: thickness / 2, shearZ: 0 };
  g.add(body);
  if (hub) {
    g.add(new THREE.Mesh(ringExtrude(hubR, boreR, thickness * GEAR_HUB_H_F, 24), mat));
  }
  // §194 — the tooth count and module travel with the metal, beside the pitch
  // radius that is DERIVED from them (gearToothSpec: Rp = module·teeth/2). A
  // mesh check must read the counts rather than infer them back out of a
  // radius: standing rule 2 is that a ratio arrives from tooth counts, so
  // recording both lets the check derive the ratio twice and ASSERT the two
  // agree — the bar a figure an instrument also computes has to meet.
  g.userData.r = pitchR;
  g.userData.teeth = teeth;
  g.userData.module = module;
  if (name) g.name = name;   // §194: a declared mesh row NAMES its two members
  return g;
}

// ---------------------------------------------------------------------------
// Pinion (small solid steel wheel with fat leaves)
// ---------------------------------------------------------------------------

export function makePinion({ module, teeth, thickness, material, boreR = null, mates, name = '', bevel: bevelOn = true }) {
  const mat = material || MATS.steel;
  mates = gearMates(mates, teeth, 'makePinion');
  // §136 — same generator as the wheel, and that is the point: a pinion leaf
  // was a SEPARATE trapezoid here (+0.85·m / −0.95·m, fatter tipFrac/flankFrac)
  // chosen so fat leaves read as leaves. Conjugacy is a property of the PAIR,
  // so the leaf's face is the epicycloid the wheel's pitch circle generates and
  // there is no second set of proportions to keep in step. Low counts land
  // their contact in APPROACH, which is what a real pinion does.
  const spec = gearToothSpec({ module, teeth, mates });
  const pitchR = spec.pitchR;
  const shape = cycloidalGearShape(spec);
  // boreR override (TODO 50): a pinion whose arbor carries a sliding square
  // must be bored past the square's half-diagonal, not to the default shaft.
  // TODO 168 — cut as a true circle (borePath), not curveSegments' hexagon.
  // TODO 175 — drawn past the bevel the extrude will take back, so the band
  // the shaft meets IS the bore.
  const bevel = bevelOn ? pinionBevel(module, thickness) : 0;   // one law with gearFaceReach (§234)
  const bore = boreR ?? Math.max(module * 0.35, 0.4);
  shape.holes.push(borePath(bore, bevel));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevelOn,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 3,
  });
  geo.translate(0, 0, -thickness / 2);
  boreBandGuard(geo, bore, thickness / 2, `makePinion(${teeth}T, m ${module})`);

  const g = new THREE.Group();
  const body = new THREE.Mesh(geo, mat);
  body.userData.solid = { zLo: -thickness / 2, zHi: thickness / 2, shearZ: 0 };  // §136 — see makeGear
  g.add(body);
  // §194 — the tooth count and module travel with the metal, beside the pitch
  // radius that is DERIVED from them (gearToothSpec: Rp = module·teeth/2). A
  // mesh check must read the counts rather than infer them back out of a
  // radius: standing rule 2 is that a ratio arrives from tooth counts, so
  // recording both lets the check derive the ratio twice and ASSERT the two
  // agree — the bar a figure an instrument also computes has to meet.
  g.userData.r = pitchR;
  g.userData.teeth = teeth;
  g.userData.module = module;
  if (name) g.name = name;   // §194: a declared mesh row NAMES its two members
  return g;
}

// ---------------------------------------------------------------------------
// RETIRED (TODO 138 Landing 2). `makeBevelGear` extruded a flat outline and
// sheared it onto a cone, which is not a bevel tooth: the tooth's height stayed
// RADIAL, the solid was a constant-thickness shell, and two such shells at
// complementary tapers meet on the tangent LINE and nowhere else — measured,
// floor 0.0000 AND ceiling 0.0000 at every index, both senses, all three
// mountings. Every call site now builds `makeConicalGear` above, whose flanks
// are cut ON the cone and whose pitch angle is DERIVED from the tooth counts
// rather than defaulted to 45° (the one value the old signature got right,
// and only because every bevel in this movement happens to be a mitre).
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Escape wheel — 15 forward-leaning club teeth (Swiss lever style)
// ---------------------------------------------------------------------------

export function makeEscapeWheel({ teeth = 15, radius, thickness, rakeDeg = 0, undercut = 0 }) {
  const g = new THREE.Group();
  const mat = MATS.steel;
  const pitch = (Math.PI * 2) / teeth;
  const baseR = radius * 0.68;
  const P = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];

  const shape = new THREE.Shape();
  let V0 = null;   // the ring's opening valley, which the last scallop closes on
  for (let i = 0; i < teeth; i++) {
    // TODO 115 — EVERY offset from the tooth centre carries MOVEMENT_SENSE, so
    // the club leads the direction the wheel actually runs. Mirroring only the
    // tip would leave the heel, the locking foot and the scallop describing the
    // old hand: a tooth cut half each way, which is not a tooth.
    //
    // AND SO DOES THE TOOTH CENTRE, because this is one continuous ring and the
    // mirror reverses the direction it is walked in. Each tooth ends at
    // `Vn = c + W·0.5·pitch` and the next begins at `V = c' − W·0.5·pitch`;
    // those are the same point only if `c' − c` is `W·pitch`. Leaving `c` at
    // `i·pitch` under W = −1 makes every tooth jump two pitches backwards to
    // start the next — the ring crossed itself once per tooth, 15 times, and
    // it still triangulated, still extruded and still rendered. `outlines`
    // (TODO 100) is the only thing that said so.
    const W = MOVEMENT_SENSE;
    const c = W * i * pitch;
    const V = P(baseR, c - W * 0.5 * pitch); // valley (scallop bottom)
    const cBack = P(baseR * 1.18, c - W * 0.12 * pitch); // concave back control
    const H = P(radius * 0.9, c + W * 0.03 * pitch); // club heel
    const T = P(radius, c + W * 0.22 * pitch); // club tip (leading, forward)
    // TODO 226 step 3 — THE UNDERCUT. A locked tip rests a lock + run down
    // the stone's face, so the stone's corner stands `undercut − CLEAR_MARGIN`
    // inside the tip circle, raked back behind the tip; the locking face
    // leaves the tip at `rakeDeg` off the inward radial, against the wheel's
    // travel, down to `undercut` below the tip circle, so only the tip touches
    // (escapement.js TOOTH_RAKE_DEG and `lockReach` say why and how deep).
    let U = null;
    if (undercut > 0) {
      const th = c + W * 0.22 * pitch, rk = rakeDeg * Math.PI / 180;
      const n = [-Math.cos(th), -Math.sin(th)], back = [W * Math.sin(th), -W * Math.cos(th)];
      const dir = [Math.cos(rk) * n[0] + Math.sin(rk) * back[0], Math.cos(rk) * n[1] + Math.sin(rk) * back[1]];
      // |T + s·dir| = radius − undercut, the root nearer the tip
      const b2 = 2 * (T[0] * dir[0] + T[1] * dir[1]), c2 = radius * radius - Math.pow(radius - undercut, 2);
      const sDist = (-b2 - Math.sqrt(b2 * b2 - 4 * c2)) / 2;
      U = [T[0] + sDist * dir[0], T[1] + sDist * dir[1]];
    }
    const L = P(radius * 0.8, c + W * 0.17 * pitch); // locking-face foot (undercut hook)
    const cScal = P(baseR * 0.98, c + W * 0.34 * pitch); // scallop control
    const Vn = P(baseR, c + W * 0.5 * pitch); // next valley
    // The valley is ONE point written once (TODO 273, 265's class): this tooth's V is
    // the previous scallop's Vn in algebra, computed from the other centre, and
    // the last scallop ends on the ring's opening V. So only tooth 0 places V,
    // every scallop ends on the next tooth's valley, and the last ends on the
    // opening point bit for bit, so closePath adds no edge.
    if (i === 0) { shape.moveTo(V[0], V[1]); V0 = V; }
    shape.quadraticCurveTo(cBack[0], cBack[1], H[0], H[1]); // rising back
    shape.lineTo(T[0], T[1]); // impulse face (slanted top of club)
    if (U) shape.lineTo(U[0], U[1]); // the locking face's undercut, where a locked stone's corner reaches
    shape.lineTo(L[0], L[1]); // steep locking face / hook
    const end = i === teeth - 1 ? V0 : Vn;
    shape.quadraticCurveTo(cScal[0], cScal[1], end[0], end[1]); // deep scallop
  }
  shape.closePath();

  // TODO 115 GUARD — the club LEADS, and it is measured off the cut, not
  // restated from the constants above. Within one tooth pitch the club's TIP
  // is the outermost point; the constraint is that it sits AHEAD of the tooth
  // centre in the direction the wheel runs, which is what makes the slanted
  // face an impulse face and the steep one a lock. Reverse the wheel without
  // re-cutting the tooth and the impulse face is on the trailing flank — an
  // escapement that cannot impulse, and before this it booted in silence
  // (`probe-direction-guards.mjs`).
  {
    const c0 = 0;                          // tooth 0's centre, in the loop's own parametrisation
    let tipAz = 0, tipR = -Infinity;
    for (const pt of shape.getPoints(24)) {
      let a = Math.atan2(pt.y, pt.x);
      // Fold onto tooth 0's pitch window so the comparison is against ONE tooth.
      while (a > c0 + pitch / 2) a -= pitch;
      while (a < c0 - pitch / 2) a += pitch;
      const r = Math.hypot(pt.x, pt.y);
      if (r > tipR) { tipR = r; tipAz = a; }
    }
    const lead = Math.sign(tipAz - c0);
    if (lead !== MOVEMENT_SENSE)
      console.warn(`§115 escape wheel: club tip leads ${lead > 0 ? '+' : '-'}ve (${(tipAz / pitch).toFixed(3)} of a pitch off centre) but MOVEMENT_SENSE is ${MOVEMENT_SENSE} — the impulse face is on the trailing flank`);
  }

  const boreR = Math.max(radius * 0.05, 0.5);
  const hubR = radius * 0.16;
  addCrossingHoles(shape, 4, hubR + radius * 0.05, baseR - radius * 0.06, boreR, 0.5);

  const bevel = Math.min(thickness * 0.25, radius * 0.02);
  const CURVE_SEGS = 3;   // the tessellation of the quadratics above — shared with the §83 outline below
  // TODO 131 — THE CHAMFER COMES OUT OF THE STOCK, in the plane of the cut.
  // `bevelSize` alone offsets the contour OUTWARD by `bevel` along every
  // edge's normal (TODO 84's mechanism), so the wheel this built used to reach
  // 4.62 at its club tips while `radius` = 4.5 was what every consumer read:
  // the pallet stones are seated on a tooth circle of `radius`
  // (makePalletFork's R), the fork's blank is held clear of `radius`, and the
  // §83 schematic line is `shape` itself. Measured, the tip stood 0.078 INTO
  // the stone's locking corner at rest — "the teeth overlap the stones" — and
  // the pair's 0.1 penetration budget was absorbing a finish parameter.
  // `bevelOffset = −bevel` starts the chamfer `bevel` inside the outline and
  // ends it ON the outline (three.js scales the body contour by
  // `bevelSize + bevelOffset` = 0), so the metal's tip circle IS `radius` and
  // the guard below reads it off the vertices. TODO 84 candidate 1, applied to
  // the one wheel whose tip circle is a working surface.
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
    curveSegments: CURVE_SEGS,
  });
  geo.translate(0, 0, -thickness / 2);
  // TODO 131 GUARD — the metal's reach is `radius`, measured, not assumed.
  // Every vertex in the body band (|z| ≤ thickness/2; the caps sit beyond it
  // at ±bevelThickness) must stay at or inside `radius`, and the club tips must
  // reach it: the first clause fails a grown outline, the second a shrunken
  // one, and the two together are what lets `radius` be quoted as the tooth
  // circle downstream. Float slack only — these are authored vertices, and
  // the attribute is float32 (0.4 reads back as 0.4000000059), so the band
  // and the reach are held to 1e-5, four orders under the 0.09 this catches.
  //
  // TODO 299 landing 3 — AND THE CAPS ARE NO LONGER EXEMPT. The band clause
  // above says the caps "sit beyond it", which is true of their Z and says
  // nothing about their RADIUS: the chamfer insets them in XY, so they should
  // reach LESS than `radius`, and nothing checked that they do. Landing 3
  // found out why it matters by trying to cut the tip's derived finish (a
  // 0.000425 u arc) into this outline: `ExtrudeGeometry` offsets every contour
  // point along its own normal, and a convex feature 212x smaller than the
  // 0.09 offset splays OUTWARD instead of insetting — the caps went from
  // 4.3896 to 4.5292 on a 4.5 wheel, 11 um outside the circle the pallet
  // stones are seated on, which is TODO 131's own defect in the one place
  // TODO 131 could not see. So the cap reach is held too, and the rule the
  // attempt established is in TODO 299: this outline cannot carry a feature
  // smaller than the part's own chamfer.
  {
    const pos = geo.attributes.position;
    let reach = 0, capReach = 0;
    for (let i = 0; i < pos.count; i++) {
      const rr = Math.hypot(pos.getX(i), pos.getY(i));
      if (Math.abs(pos.getZ(i)) > thickness / 2 + 1e-5) capReach = Math.max(capReach, rr);
      else reach = Math.max(reach, rr);
    }
    if (!(Math.abs(reach - radius) <= 1e-5))
      console.warn(`TODO 131 escape wheel: the cut metal reaches ${reach.toFixed(4)} in the body band, the authored tooth circle is ${radius} — the stones are seated on a circle the wheel does not have`);
    if (!(capReach <= radius + 1e-5))
      console.warn(`TODO 299 landing 3 escape wheel: the CHAMFER reaches ${capReach.toFixed(4)} against a tooth circle of ${radius} — the bevel has splayed outward instead of insetting, so the wheel is wider at its faces than where the stones work`);
  }
  g.add(new THREE.Mesh(geo, mat));
  g.add(new THREE.Mesh(ringExtrude(hubR, boreR, thickness * 1.3, 20), mat));
  g.userData.r = radius;
  // §83 — THE BOUNDARY OF THE CUT, exported so the schematic can draw the
  // TEETH. The tier's generic rotor glyph is a pitch circle plus a spoke, which
  // for this wheel lands a plain circle exactly on the tooth tips and states
  // "a rotor of radius `radius`" — true, and the least interesting true thing
  // about the one wheel in the train whose entire content is its profile: the
  // club heel, the slanted impulse face, the undercut locking hook and the
  // scallop between them are what the pallet stones are cut against (§16), and
  // the escapement is the mechanism a viewer opens the schematic to watch.
  // This is `shape` itself at the extrude's own curveSegments, so the line and
  // the metal are one description; closePath() already carries the loop back to
  // its first point, so the polyline is closed as it stands. z is the wheel's
  // MID-PLANE (the translate above centres the extrude), which is where a
  // section line belongs — one line per wheel, not a face pair.
  g.userData.profile = {
    poly: shape.getPoints(CURVE_SEGS).map((p) => [p.x, p.y]),
    hubR, boreR,
  };
  return g;
}

// ---------------------------------------------------------------------------
// TODO 226 step 1 — THE SEAT: the fork's notch and the balance's roller, cut
// from the impulse pin's own motion relative to the fork.
//
// Until step 1, the notch was cut from the fork's length (`forkTop`/`forkY`,
// fractions of the lever) and the pin's circle from the balance's, and the
// two were never cut against each other: the pin's centre stood 0.156
// OUTSIDE the horn tips where the lift began and only 0.394 of its body
// entered a notch 2.759 deep. Step 1 cut the notch as the pin's swept path
// plus the margin, a FUNNEL the pin bore on nowhere, because a fork that
// stopped dead at the let-off would have trapped a pin in a slot of its width.
//
// TODO 226 step 3b — THE NOTCH CLOSES ON THE PIN. Step 3a gave the fork its
// run, and src/escapement.js `pinNotch` solves the pin in the notch: two
// parallel walls `shake` off the pin's flanks, the fork lagging the pin by
// that shake through the unlock and leading it through the impulse and run,
// and the roller jewel cut to a D so that the banked pin leaves the slot with
// the play it sat in (its header says why a round pin of this section cannot).
// The seat cuts that slot:
//
//  · WALLS at `W = pinR + shake` off the centre line, parallel, from the floor
//    to `yBand`, the depth of the last working contact (the pin at the
//    banking, θ_E). The METAL's wall ends there: the chamfer's mitre carries
//    a blank's convex corner `bevel` past the authored outline in both
//    directions, so the authored tip stands one `bevel` short of `yBand`
//    (`yTip`), and the metal's corner is the corner `pinNotch` solved the
//    D's flat against.
//  · FLOOR, a half-round of the walls' own radius W, as shallow as holds the
//    pin's deepest reach — the D's flat, through the whole engaged swing at
//    either wall — `clear` off it. The pin bears on the walls, never the floor.
//
// Outputs, in the fork's local frame (pivot at the origin, −y at the
// balance) and the balance's:
//  · `slot`: the notch's half-width profile, as AUTHORED (the blank's lapping
//    chamfer dilates a cut wall INTO the slot by `bevel`, so the authored
//    half-width is W + bevel and the metal stands at W), from the floor to the
//    horn tips;
//  · `guard`: the guard pin, set in the fork's metal behind the floor with one
//    sheet floor (§50, `stockMin`) between its hole and the slot;
//  · `roller`: the single roller the pin is set in. Its full rim clears the
//    guard pin by the margin with the fork on its bank; its crescent clears
//    it with the fork anywhere in the swing, and spans every azimuth the
//    guard pin takes relative to the roller while the fork is off its bank.
// Whether that guard pin CATCHES a displaced fork is the safety action, and
// that is TODO 105's: here it only has to clear.
export function escapementSeat({ notch, forkT, clear, stockMin }) {
  const { d, r, W, flatF, entryHalf, yBand, rho } = notch;
  const bevel = forkT * FORK_BEVEL_FRAC;   // the blank's lapping chamfer: makePalletFork's own
  // The pin's outline at every engaged pose, at either wall: the floor is
  // held off the deepest of them.
  const N_SWING = 200;
  const engaged = [];
  const outline = notch.outlineOf(flatF, 48);
  for (let i = 0; i <= N_SWING; i++) {
    const th = -entryHalf + (2 * entryHalf * i) / N_SWING;
    for (const s of [-1, +1]) for (const [x, y] of notch.placed(flatF, th, notch.contactSwing(flatF, th, s), outline)) engaged.push([x, -y]);
  }
  // The floor's half-round is centred on the slot's line at depth yC, as
  // shallow as keeps every engaged point `clear` inside it (a point standing
  // wider than W − clear is in the walls' reach, not the floor's).
  const Rf = W - clear;
  let yC = Infinity;
  for (const [x, dep] of engaged) yC = Math.min(yC, Math.abs(x) <= Rf ? dep + Math.sqrt(Rf * Rf - x * x) : dep);
  // half-width at depth Y, of the cut dilated by `e` off the metal
  const halfW = (Y, e) => {
    const R = W + e;
    if (Y >= yC) return R;
    const dy = yC - Y;
    return dy < R ? Math.sqrt(R * R - dy * dy) : -Infinity;
  };
  const yDeep = rho(0);                   // the pin's deepest centre, θ = 0
  const yEntry = yBand;                   // where the banked pin's contact is, at ±θ_E
  const yTip = yBand - bevel;             // authored: the mitre carries the metal's corner to yBand
  // Sampled densely round the floor, where the profile leaves the centre line
  // at a right angle, by u² spacing from the floor to the half-round's top,
  // and at the walls' two ends above it.
  const N_FLOOR = 40;
  const Ra = bevel;
  let yFloor = yC - (W + Ra);             // authored floor, deepened by the mitre below
  const Ys = [];
  for (let i = 1; i <= N_FLOOR; i++) { const u = i / N_FLOOR; Ys.push(yFloor + (yC - yFloor) * u * u); }
  // The walls are WORKING faces, so they carry vertices at the pitch a contact
  // on them is read at: the contact instruments arbitrate an exact distance
  // against a vertex-sampled one, and a vertex h/2 along a flat face from the
  // touch point reads a round pin h²/(8·pinR) off it. One long face read a
  // pin at the floor's depth 0.045 off a wall it stood 0.0002 from (its
  // nearest vertex was the horn tip). A tenth of the shake is the most that
  // reading may cost, so h ≤ √(0.8·pinR·shake).
  const hWall = Math.sqrt(0.8 * notch.pinR * notch.shake);
  const nWall = Math.max(1, Math.ceil((yTip - yC) / hWall));
  for (let i = 1; i <= nWall; i++) Ys.push(yC + (yTip - yC) * (i / nWall));
  // The wall is cut as CHORDS between those samples, and two things stand the
  // metal proud of the curve: each chord's sag inside the curve it spans, and
  // the chamfer's MITRE at each vertex of the wall (a reflex corner of the
  // blank), where the dilation reaches bevel·sec(turn/2), not bevel. So the
  // cut is widened by the worst sag between samples and the worst mitre's
  // excess, both measured off this polyline (step 1's rule, kept).
  const polyline = (e) => [[yC - (W + e), 0], ...Ys.map((Y) => [Y, halfW(Y, e)])];
  const sagOf = (P, e) => {
    let m = 0;
    for (let i = 1; i < P.length; i++) {
      for (const f of [0.25, 0.5, 0.75]) {
        const Y = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f;
        m = Math.max(m, halfW(Y, e) - (P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f));
      }
    }
    return m;
  };
  const miterOf = (P) => {   // the floor's point turns between the two walls' first chords
    const dirs = [];
    for (let i = 1; i < P.length; i++) dirs.push(Math.atan2(P[i][1] - P[i - 1][1], P[i][0] - P[i - 1][0]));
    let m = bevel * (1 / Math.cos(Math.PI / 2 - dirs[0]) - 1);
    for (let i = 1; i < dirs.length; i++) m = Math.max(m, bevel * (1 / Math.cos((dirs[i] - dirs[i - 1]) / 2) - 1));
    return m;
  };
  const miter = miterOf(polyline(Ra));
  const eCut = Ra + miter;
  const sag = sagOf(polyline(eCut), eCut);
  // [depth, authored half-width, metal half-width]. The walls are straight
  // above the half-round, so neither correction reaches them: the authored
  // wall is W + bevel exactly where the pin works.
  const profile = Ys.map((Y) => (Y >= yC
    ? [Y, W + Ra, W]
    : [Y, Math.max(0, halfW(Y, eCut) + sag), Math.max(0, halfW(Y, miter) + sag)]));   // the metal's floor stands a chamfer above the authored one: no width under it
  yFloor -= miter;
  const yFloorMetal = yC - W - miter;
  // guard pin, behind the floor
  const guardR = forkT * 0.18;
  const yGuard = yFloorMetal - stockMin - guardR;
  const gCentred = d - yGuard;
  const bank = notch.bank;
  const gBanked = Math.sqrt(d * d + yGuard * yGuard - 2 * d * yGuard * Math.cos(bank));
  const R = gBanked - guardR - clear;      // full rim
  const Rc = gCentred - guardR - clear;    // crescent
  // the guard pin's azimuth on the roller while the fork is off its bank, at
  // either wall
  let rel = 0;
  for (let i = 0; i <= N_SWING; i++) {
    const th = -entryHalf + (2 * entryHalf * i) / N_SWING;
    for (const s of [-1, +1]) {
      const psi = notch.contactSwing(flatF, th, s);
      const gx = d - yGuard * Math.cos(psi), gy = -yGuard * Math.sin(psi);
      const a = Math.atan2(gy, gx) - th;
      rel = Math.max(rel, Math.abs(Math.atan2(Math.sin(a), Math.cos(a))));
    }
  }
  const gap = rel + (guardR + clear) / Rc;
  return Object.freeze({
    slot: Object.freeze({ profile, sag, miter, yFloor, yFloorMetal, yC, yDeep, yEntry, yBand, yTip, W, tipW: stockMin, clear, bevel }),
    guard: Object.freeze({ y: yGuard, r: guardR, centred: gCentred, banked: gBanked }),
    roller: Object.freeze({ R, Rc, gap, rel }),
    pinOuter: notch.pinOuter,
  });
}

// ---------------------------------------------------------------------------
// Pallet fork — pivots at origin, lever along -Y, anchor + ruby stones at +Y
// ---------------------------------------------------------------------------

// escapement: the lever escapement's solve (src/escapement.js
// `leverEscapement`) — wheel radius and centre distance, the banking, and each
// stone's seat, lean, width and let-off corner. The caller passes the SAME
// object the tick reads, so the faces are cut from the law that drives them.
//
// TODO 98 — THE FORK IS ONE BLANK. A Swiss lever is a single piece of steel:
// pivot boss, both pallet arms, the lever and the fork end with its horns and
// notch are cut in one outline and lapped to one thickness, and only the ruby
// stones and the guard dart are separate parts. This builder used to emit SIX
// steel solids for that one blank — a body extrude, a boss cylinder, two
// slotted head blocks and two `BoxGeometry` arm bars — each with its own edge
// treatment, so they stood at four different z-heights (1.200 / 1.392 / 1.488
// / 1.560 at FORK_T = 1.2) and met at per-side ledges of up to 0.180, which is
// larger than CLEAR_MARGIN. Three things followed from that and all three are
// closed here:
//
//   · The BARS were the giveaway. Each ran boss→head-centre as a plain box, so
//     the two came out 4.2782 and 4.8711 long (12.2% apart) and the exit head
//     touched the body while the entry head stood 0.9078 clear of it, carried
//     only by its bar. The arms are cut from the blank now, by ONE rule
//     applied with sigma: a bar of half-width `leverHW` leaving the boss
//     circle — the SAME construction as the lever's own flanks, so the arm and
//     the tail are the same kind of member — opening out to the head's inner
//     face. What difference remains between the two arms is the draw lean the
//     escapement demands, not an artifact of how a box was aimed.
//   · The BELLY drew the arms a second time. Since the arms became separate
//     bars, the outline above the pivot was a vestigial `2·shoulderX` blob
//     closed by a concave top whose only derivation was a wheel-clearance
//     bound plus a bare 0.05 of slack (standing rule 1). It is gone: the metal
//     above the pivot is the boss and the two arms, and the wheel-clearance
//     bound became what it should always have been — a CHECK on the one
//     outline (`bladeClear` below), run over every vertex the extrude actually
//     produces, against the miter the bevel opens at each corner.
//   · `L_BALANCE` was derived from `FORK_T / 2`, a face no metal occupied.
//     `FORK_HALF_Z` in layout.js is the blank's real reach and the elevation
//     reads that; the boss is part of the flat blank, so nothing stands proud
//     of it any more.
//
// The kinematics were untouched by all of this. Since TODO 226 step 1 the fork
// END is not the lever's at all: horn tips, notch walls and floor are the
// impulse pin's swept path (`escapementSeat`), and the `forkTop`/`forkY`
// anchors the notes below still name are retired with the old notch. Every
// stone seat is still the output of the solve it always was.
export function makePalletFork({ span, seat, guard: guardSeat, thickness, stoneZReach, escapement }) {
  const g = new THREE.Group();
  const t = thickness;
  const ax = span * 0.5; // stone x offset
  // Stone height above the pivot equals ax: when the assembly places the fork
  // pivot at (span/2 + sqrt(R^2 - (span/2)^2)) from the escape-wheel centre,
  // both stones land exactly ON the wheel rim (radius R), straddling it.
  const sy = ax;
  const leverHW = t * 0.6;
  const bossR = t * 1.1;   // the blank's boss, cut in the outline (was a cylinder)

  // §16 — the wheel geometry this fork is CUT TO, derived ONCE and shared by
  // the body outline, the stone seats and the clearance asserts. All three
  // used to re-derive it: `Rwheel`/`Dwheel` up here and `R`/`D` down in the
  // stone block, from character-identical expressions, with both pairs live
  // inside the same closure (the asserts inside stoneAndArm read `Rwheel`
  // while its seats read `R`). Two names for one quantity is a divergence
  // waiting for the first person who tunes one of them. Likewise the bank
  // default, which was spelled `bankRad ?? 0.045` in three places.
  // TODO 226 step 3 — and since then derived ONCE more upstream: the
  // escapement solve (src/escapement.js) owns R, D, the bank and every stone.
  const { R, D, bank } = escapement;
  const W = new THREE.Vector2(0, D);   // wheel centre, fork-local

  // ONE bevel in the part, because there is one part. The fraction is
  // declared in layout.js because `L_BALANCE` has to know the z it produces
  // before this builder ever runs (MODELING.md rule 1's exported-function
  // case); reading it back here is what keeps the chamfer and the balance's
  // elevation from being edited apart.
  //
  // And the chamfer comes OUT of the stock, which is the second half of
  // TODO 98. `bevelThickness` stands proud of the extrude at BOTH faces, so
  // the old `depth: t` shipped a body t + 2·bevel = 1.488 thick under a
  // balance whose elevation had been derived from t/2. A lever lapped to `t`
  // is `t` overall, chamfer included — so the extrude gets the stock that
  // survives the lapping and the finished blank measures exactly `t`.
  const bevel = t * FORK_BEVEL_FRAC;
  const stock = t - 2 * bevel;   // what is left to extrude once the chamfer is taken off

  const waistHW = leverHW * 0.62;              // narrowest point of the lever
  // The lever's flanks are the lines x = ±leverHW, so they meet the boss
  // circle here — the same join the arms use below, which is what makes the
  // tail and the arms one family of member rather than two.
  const yJoin = -Math.sqrt(Math.max(bossR * bossR - leverHW * leverHW, 0));

  // THE FORK END, and the impossible geometry it used to be cut with.
  // Eye-reported as "the tail has one part that is impossibly thin", and it
  // was thinner than that: the outline CROSSED ITSELF, five times in the
  // pre-TODO-98 build and twice after the blank's first cut.
  //
  // The cause is one comparison. The notch is `notchHW` = t·0.7 half-wide and
  // its closed end sits at `forkTop + 0.9·t`; the lever is `leverHW` = t·0.6
  // half-wide, and the horns only flared BELOW `forkTop`. So the slot was
  // broached across a station where the bar was NARROWER than the slot — the
  // walls it was supposed to leave had negative thickness, and the outline
  // inverted through itself at (−0.9274, −8.0514). Nothing could see it:
  // `slenderness` measures a mesh's length against its section as a whole and
  // reads no local pinch, and a self-intersecting outline still triangulates.
  //
  // The fix is the constraint that was missing: THE FORK END IS NOT A WEAK
  // POINT. Each horn's wall carries at least the lever's own half-section, so
  // the two horns together are exactly as thick as the bar they continue, and
  // the outline at the notch's closed end stands at `notchHW + leverHW`. The
  // flank flares into that point directly — one curve from boss to fork end,
  // rather than a flank that stopped at `forkTop` and left the slot hanging
  // outside it. Every kinematic surface is untouched: the notch walls are
  // still at ±notchHW, its closed end is still the V through
  // `forkTop + 0.7·t` that `FORK_BANK_DEG` is solved against, and the horn
  // tips and `forkY` are where they were. `forkTop` stays what it always
  // was — a datum for those, not a vertex of the silhouette.
  // TODO 226 step 1 — the fork end is cut from the SEAT (escapementSeat
  // above), not from fractions of the lever: the notch is the impulse pin's
  // swept path in this frame, so its walls, floor and horn tips are all
  // outputs of the pin's motion. The rule above still holds where it was
  // made: the outline at the fork end stands one lever half-section
  // (`hornWall`) outside the notch, taken at the pin's deepest centre, where
  // the slot's flanks begin. The horn TIP keeps one sheet floor of metal
  // (§50, carried in the seat as `tipW`), so the horn tapers from the bar's
  // section to a sheet at the tip.
  const prof = seat.profile;                    // [depth, authored half-width, metal half-width]
  const hwAt = (Y) => {                         // authored half-width at depth Y, by the sampled profile
    let i = prof.findIndex((p) => p[0] >= Y);
    if (i <= 0) return i === 0 ? prof[0][1] : prof[prof.length - 1][1];
    const [y0, w0] = prof[i - 1], [y1, w1] = prof[i];
    return w0 + (w1 - w0) * (Y - y0) / (y1 - y0);
  };
  const hornWall = leverHW;                     // see above: the horns are the bar
  const endY = -seat.yDeep;                     // the fork end's full width, at the pin's deepest centre
  const mouthHW = hwAt(seat.yDeep) + hornWall;  // outline there
  const tipY = -seat.yTip;
  const tipIn = prof[prof.length - 1][1];       // the notch at the horn tips
  const tipOut = tipIn + seat.tipW;             // the horn's tip: one sheet floor of metal
  // THE LEVER'S FLANK IS ONE CURVE FROM THE BOSS TO THE FORK END (TODO 234),
  // the rule above restored. TODO 226 step 1 had held the flank at the station
  // where the OLD fork end began (0.8·L − 0.9·t below the pivot, L the lever
  // length the stations once set) because the three-quarter plate's cut read
  // those vertices and a re-curved flank re-routed the stop work and the alarm
  // behind it. The fork cock's leg now clears the fork's swept sector rather
  // than a disc about its pivot, which is what had bound that chain, so the
  // flank waists from the boss join straight into the seat's fork end, its
  // waist at mid-length as it always was.
  const yWaist = (yJoin - seat.yDeep) / 2;          // mid-length, boss join to fork end

  // -------------------------------------------------------------------------
  // Ruby pallet stones — REAL construction: each stone is a leaning
  // rectangular prism seated in a slot BROACHED THROUGH THE BLANK's arm head,
  // its locking corner ON the wheel's tooth circle and its impulse face CUT
  // from the tooth tip's actual sliding path. Everything below is DERIVED
  // from the wheel geometry the caller already fixed (no seat offsets, no
  // tuned angles — this replaces the old pentagon stones whose placement
  // was three rounds of MTV penetration-nudging):
  //
  //   · The wheel centre sits fork-local at W = (0, D) with D = the same
  //     palletStoneDist the caller uses, re-derived here from the span
  //     (R = span / 2sin42°, D = span/2 + sqrt(R² − (span/2)²)). The
  //     nominal corners C_σ = (σ·span/2, span/2) sit on the tooth-tip
  //     circle at the fork's NEUTRAL pose — but the tooth only ever RESTS
  //     on a stone at the BANKED pose, when the fork's swing has carried
  //     the corner toward the wheel. So each stone is seated at its banked
  //     CONTACT point — C_σ rotated back through the lock bank about the
  //     pivot (TODO 131; to first order C_σ + bank·|C|·û_σ, which is what
  //     this was until then and what left the tip 0.006 off the corner): at
  //     lock the swing carries the corner exactly back onto the tip circle
  //     and the phased tooth tip rests precisely on it (the caller's
  //     tip-at-corner phasing is exact). Seating at the nominal C instead
  //     started the impulse slide 0.19 outside the corner and drove the
  //     tooth through the locking face — the inspector's penetration
  //     budget measured exactly that (0.194 vs the 0.1 allowance).
  //   · LEAN (draw): a locking face perpendicular to the pivot→corner
  //     line would hold the tooth with zero torque about the fork pivot.
  //     Rotating that face by MOVEMENT_SENSE·DRAW_DEG — the wheel's own
  //     rotation sense — gives both stones real draw: the tooth's pressure
  //     pulls the fork INTO the banking, which is what keeps a real lever
  //     safely locked. The two stones come out at visibly different leans
  //     relative to their arms, like a real fork. f0 is exactly ±45°
  //     fork-local (C is (σ·span/2, span/2), so its perpendicular is), and
  //     the lean is f0 + MOVEMENT_SENSE·DRAW_DEG: at −1 the −x stone leans
  //     213° and the +x stone 303°; at +1 they were 237° and −33°.
  //     Note what that asymmetry IS: the zero-draw direction f0 is exactly
  //     mirror-symmetric between the two stones (it is the perpendicular of
  //     the pivot radial, and the seats mirror), and the draw rotates both
  //     in the SAME sense, so the two leans differ from mirror symmetry by
  //     exactly 2·DRAW_DEG. The arms inherit that and nothing else.
  //   · TODO 115 — WHICH WAY THE WHEEL RUNS is not a sign in this block, it
  //     is a MIRROR of the whole stone assembly about the fork's own x = 0
  //     (the line through the pivot and the wheel centre, which the blank is
  //     already symmetric about). Reversing the movement swaps entry and
  //     exit, leans both stones the other way, moves each body — and its
  //     slot, and the head broached round it — to the other side of its
  //     locking face, and reverses the tooth-motion tangent the impulse face
  //     is cut from. Under that mirror σ and the draw torque both negate, so
  //     the draw assert below is invariant and is NOT parameterised; four
  //     things are (bodyX, t̂, the face normal's sign, and the head's walls),
  //     each spelled where it is cut. Flipping any ONE of them is a PARTIAL
  //     mirror and the asserts say so, which is how they were found.
  //   · IMPULSE FACE (TODO 226 step 3): the plane from the locking corner to
  //     the let-off corner, and the let-off corner is placed by the DROP — at
  //     the end of the lift the tip must stand DROP_DEG of wheel behind where
  //     the next tooth lands on the other stone, `lock` down its locking face.
  //     The wheel's angle while the tip rides the face is where the tooth
  //     circle crosses it (escapement.js `deltaOnImpulseFace`), so the contact
  //     is exact rather than a chord's sagitta off a proportional path, which
  //     is what it was from TODO 131 until here: the face was the chord of a
  //     path that assumed wheel and fork turned in proportion, and the tick
  //     ran that proportion.
  //   · TODO 131 — THE SIGN OF THE SWING TERM IS THE WHOLE INCLINE. The stone
  //     that is unlocking moves OUTWARD (the seat above puts it on the tooth
  //     circle at the bank it locks on, and the swing to the other bank
  //     carries it 2·bank·|C| away from the wheel), so in the fork frame the
  //     tooth tip moves INWARD while it advances: −û, not +û. This was cut
  //     with +û from §16 until TODO 131 — measured in the fork frame, the tip
  //     travelled (−0.955, −0.347) while the let-off corner was cut along
  //     (−0.44, −0.90), 45° off the path — so the tip left the locking corner
  //     into free air and no tooth ever slid on a stone; the face was a
  //     chisel pointing away from the wheel. The consequence for the metal:
  //     Δ is NEGATIVE in the stone's own frame, so the let-off corner LEADS
  //     the locking corner toward the wheel and the face slopes into the
  //     tooth circle — the real pallet's shape, and what makes the tooth's
  //     push have an outward component on the stone (work, not a jam).
  //     Guarded below by measuring the cut polygon against t̂ and û, not by
  //     restating the sign.
  // -------------------------------------------------------------------------
  // TODO 226 step 3 — THE STONES ARE SOLVED IN ONE PLACE (src/escapement.js),
  // and the tick reads the same solve. Until then this block cut the impulse
  // face from a slide path that ASSUMED the wheel turned in proportion to the
  // fork, and main.js ran that proportion; the two agreed at the ends and the
  // tip rode the face within the chord's sagitta. Now the seat carries LOCK
  // (the corner stands a whole lock + run past the resting tip at the
  // banking), the let-off corner is placed from the DROP to the next tooth's
  // landing, and the wheel's angle at every fork angle is where its tooth
  // circle crosses the face the tip is on — so the faces and the law are one
  // description, not two that agree. What the header above says about the
  // lean (draw), the mirror (TODO 115) and the sign of the swing term (TODO
  // 131) is unchanged: escapement.js computes them by the same rules.
  const pitchArc = (2 * Math.PI * R) / 15;
  const stoneL = 0.9 * pitchArc;   // slot-buried tail included
  const V2 = (a) => new THREE.Vector2(a[0], a[1]);
  const paths = escapement.stones.map((q) => ({
    sigma: q.sigma, C: V2(q.C), u: V2(q.u), tHat: V2(q.tHat), thetaTau: q.thetaTau, seat: V2(q.K), lead: q.lead,
  }));
  // TODO 131 — THE STONE'S WIDTH IS THE IMPULSE IT HAS TO CARRY: the solve
  // reads it off the let-off corner each stone's drop places, and takes the
  // smaller of the two so the drop is a floor (one head polygon, one width).
  const stoneW = escapement.stoneW;
  if (!(stoneW > 0.1 && stoneW < pitchArc / 2))
    console.warn('pallet stone: derived width out of range', stoneW.toFixed(4), 'against half a pitch of arc', (pitchArc / 2).toFixed(4));
  // TODO 115 — ENTRY is the stone a tooth reaches first, so it is on the side
  // the teeth come FROM: the movement's direction names these, it does not
  // just place them. Reverse the movement and the two swap seats.
  const entryPos = new THREE.Vector3(-MOVEMENT_SENSE * ax, sy, 0);
  const exitPos = new THREE.Vector3(MOVEMENT_SENSE * ax, sy, 0);

  // §16 — the seat gap must CLEAR the blank's own extrude bevel. The bevel
  // grows the outline along its outward normal, and inside a notch that
  // direction points INTO the slot, so each wall creeps `bevel` back toward
  // the ruby it is meant to hold. At FORK_T = 1.2 that is 0.144 against a
  // hand-set 0.05 gap — steel standing inside the stone, which renders as
  // z-fighting on the ruby's face and which the battery CANNOT see: blank and
  // stone are the same unit, and same-unit overlap is the sweep's documented
  // blind spot (CLAUDE.md, TODO.md item 5). This is MODELING.md rule 1, and
  // the same arithmetic §34 hit on the alarm setting wheel (0.05 gap vs 0.045
  // of bevel). There the answer was a crisp face; here the blank keeps its
  // softened edge, so the GAP is DERIVED from the bevel rather than guessed
  // against it. TODO 98 moved the term from the head block's own `armBevel`
  // to the blank's `bevel` — one bevel in the part means one term here.
  const SEAT_SHOW = 0.05;          // the seat line the stone should actually show
  const gGap = bevel + SEAT_SHOW;  // bevel first, then the gap that survives it
  const wallW = 0.55;              // steel around the broached slot
  // TODO 115 — WHICH SIDE OF ITS LOCKING FACE THE STONE'S BODY STANDS ON is
  // the one thing about this assembly the movement's direction decides, and it
  // decides it for the ruby, the slot broached to hold it and the head cut
  // around that slot TOGETHER. Reversing the movement makes the whole stone
  // assembly the exact x-MIRROR of the canonical one (solveStone below carries
  // the rest of that mirror), so it is spelled once, here, in stone-local x.
  // Mirroring HEAD_LOCAL's CCW ring and re-winding it CCW is EXACTLY the swap
  // below — right wall ↔ left wall, near slot wall ↔ far — which is why the
  // polygon itself and the traversal that reads it are untouched.
  const mirrored = MOVEMENT_SENSE < 0;
  const bodyX = mirrored ? stoneW : -stoneW;       // stone-local x of the body's back face
  if (bodyX !== escapement.bodyX)
    console.warn('pallet stone: the body side the movement picks here disagrees with the escapement solve', bodyX, escapement.bodyX);
  const sxCanL = -stoneW - gGap - wallW, sxCanR = gGap + wallW;  // head outer x, canonical
  const nxCanL = -stoneW - gGap, nxCanR = gGap;                  // slot walls, canonical
  const sxL = mirrored ? -sxCanR : sxCanL, sxR = mirrored ? -sxCanL : sxCanR;
  const nx0 = mirrored ? -nxCanR : nxCanL, nx1 = mirrored ? -nxCanL : nxCanR;
  // TODO 226 step 3 — THE RUBY'S PROTRUSION past the arm's nose is what keeps
  // the arm's steel out of the teeth, so it is SOLVED for that rather than set
  // (it was `0.4·stoneL`, a fraction with no constraint behind it, which left
  // 0.233 of daylight while the stones sat on the tooth circle and 0.077 once
  // they lock a lock + run deep and swing a run further). The nose, mitred by
  // the blank's bevel at its square corners, must stand CLEAR_MARGIN outside
  // the wheel's sweep at every point of the ±bank swing — the same arc-clamped
  // nearest approach the whole-blank check below applies, read on the two
  // stretches of nose either side of the slot. The protrusion is the least
  // that does it; the rest of the stone stays in its slot.
  const noseClear = (mm) => {
    const miter = bevel * Math.SQRT2;
    let worst = Infinity;
    for (const q of paths) {
      const rz = q.thetaTau - Math.PI / 2, c = Math.cos(rz), sn = Math.sin(rz);
      for (const [x0, x1] of [[sxL, nx0], [nx1, sxR]]) {
        for (let k = 0; k <= 8; k++) {
          const lx = x0 + (x1 - x0) * (k / 8);
          const b = new THREE.Vector2(q.seat.x + c * lx - sn * mm, q.seat.y + sn * lx + c * mm);
          let dPhi = Math.atan2(W.y, W.x) - Math.atan2(b.y, b.x);
          dPhi = Math.atan2(Math.sin(dPhi), Math.cos(dPhi));
          const near = b.rotateAround(new THREE.Vector2(), Math.max(-bank, Math.min(bank, dPhi)));
          worst = Math.min(worst, near.distanceTo(W) - miter - R);
        }
      }
    }
    return worst;
  };
  let mLo = 0, mHi = stoneL;
  if (noseClear(mLo) >= CLEAR_MARGIN) mHi = mLo;
  else for (let i = 0; i < 60; i++) { const mid = (mLo + mHi) / 2; if (noseClear(mid) >= CLEAR_MARGIN) mHi = mid; else mLo = mid; }
  const m = mHi;                   // ruby protrusion past the arm's nose
  if (!(m < stoneL / 2))
    console.warn(`pallet stone: the nose must stand ${m.toFixed(4)} back from the locking corner to clear the teeth, leaving less than half the ${stoneL.toFixed(4)} stone in its slot`);
  const yN = m, yF = stoneL + gGap, yB = yF + wallW;      // nose / slot floor / head back

  // The arm head, in the stone's own frame, wound CCW. This ONE polygon is
  // both heads: sigma only decides where it is placed and which of its two
  // side faces the arm arrives on, so the entry and exit heads are the same
  // cut metal. The slot is a notch in the nose edge, not a hole — a broach
  // enters from the nose, and an open notch is also what lets the stone be
  // set from outside.
  const HEAD_LOCAL = [
    [sxR, yB], [sxL, yB], [sxL, yN],
    [nx0, yN], [nx0, yF], [nx1, yF], [nx1, yN],   // the broached slot
    [sxR, yN],
  ];

  // Stone cross-section (stone-local: origin = locking corner, +Y = lean
  // axis pointing away from the wheel into the slot, body at `bodyX` — the
  // downstream side of the locking face, where the arm's material backs
  // the stone against the tooth's push, and the side the movement's
  // direction picks):
  //   (0,0) → (bodyX, Δ) → (bodyX, ℓ) → (0, ℓ);  x = 0 face = LOCKING face,
  //   the angled (0,0)→(bodyX,Δ) end = IMPULSE face, with Δ < 0 (TODO 131):
  //   the let-off corner stands |Δ| nearer the wheel than the locking corner.
  function solveStone(sigma) {
    const { C, u, tHat, thetaTau, seat, lead: delta } = paths[sigma < 0 ? 0 : 1];
    // The let-off corner's lead Δ: the face through (0,0) toward the
    // let-off the drop places meets x = bodyX there (escapement.js).
    // The let-off corner must LEAD toward the wheel (Δ < 0) and stay within
    // the stone's own width of protrusion — a face steeper than 45° to the
    // locking face is a path no beat/bank pair the movement declares
    // produces, and the tip would meet it as a wall rather than a ramp.
    if (!(delta < 0 && -delta < stoneW))
      console.warn('pallet stone: impulse face lead out of range', sigma, delta.toFixed(3),
        `needs −${stoneW.toFixed(3)} < Δ < 0 — the face slopes away from the wheel and the tip leaves the corner into free air`);
    // Draw sanity: the tooth's normal push on the locking face must torque
    // the fork INTO this stone's banking (deeper lock). The face's outward
    // normal points AWAY from the body it backs onto, so it is stone-local
    // −sign(bodyX)·X̂ mapped to world — TODO 115: the +X̂ this used to spell
    // was the canonical body side written as a constant. The assert itself is
    // direction-agnostic and unchanged: under a true mirror sigma and the
    // torque both negate, so their product is invariant, and which stone
    // banks which way is a fact about the seats, not about the wheel.
    const nSign = -Math.sign(bodyX);
    const n = new THREE.Vector2(Math.cos(thetaTau - Math.PI / 2), Math.sin(thetaTau - Math.PI / 2))
      .multiplyScalar(nSign);
    const torque = C.x * -n.y - C.y * -n.x; // (C × (−n))_z — force on the FORK is −n
    if (sigma * torque < 0)
      console.warn('pallet stone: draw torque sign wrong for stone', sigma);

    const rotZ = thetaTau - Math.PI / 2;
    // Seat (see header and escapement.js): the corner placed so the fork at
    // the END of the unlock carries it onto the tip standing at C — and so at
    // the banking it stands a whole lock + run past the resting tip.
    const cos = Math.cos(rotZ), sin = Math.sin(rotZ);
    const toWorld = (lx, ly) => new THREE.Vector2(
      seat.x + cos * lx - sin * ly,
      seat.y + sin * lx + cos * ly);
    // TODO 131 GUARD — read the CUT, not the solve. The let-off corner as it
    // will be placed (the same toWorld the mesh is seated with) must lie
    // DOWNSTREAM of the locking corner along the tooth's motion and INWARD of
    // it toward the wheel: the tip enters the face travelling that way, so
    // either sign wrong is a face the tip walks away from. Flipping t̂ alone,
    // û alone, the body side alone or the sign of the swing term each fails
    // one of these two dot products — which is how the +û cut would have been
    // caught at boot had this existed (probe-direction-guards.mjs).
    const letOff = toWorld(bodyX, delta).sub(toWorld(0, 0));
    if (!(letOff.dot(tHat) > 0))
      console.warn('pallet stone: let-off corner is UPSTREAM of the locking corner', sigma, letOff.dot(tHat).toFixed(4));
    if (!(letOff.dot(u) < 0))
      console.warn('pallet stone: let-off corner stands AWAY from the wheel', sigma, letOff.dot(u).toFixed(4),
        '— the impulse face slopes out of the tooth circle and the tip cannot ride it');
    return { sigma, seat, rotZ, delta, toWorld };
  }

  // The arm that CARRIES a head. One rule, applied with sigma: leave the boss
  // circle as a bar of half-width `leverHW` — the lever's own section — on the
  // line to the head's centre, and open out to the two ends of the head's
  // INNER face (the side that looks back at the pivot). The head's long axis
  // is perpendicular to the pivot radial by construction (f0 is the perp of
  // ĉ), so the arm always meets a head on its side, never on its back — which
  // is why the old boss→head-centre box read as a strut glued to a slab.
  function armOf(st) {
    const world = HEAD_LOCAL.map(([lx, ly]) => st.toWorld(lx, ly));
    // Which side face looks at the pivot?
    const midR = st.toWorld(sxR, (yN + yB) / 2), midL = st.toWorld(sxL, (yN + yB) / 2);
    const innerIsR = midR.length() < midL.length();
    // In HEAD_LOCAL's CCW winding the inner face runs (sxR,yN)→(sxR,yB) on the
    // right and (sxL,yB)→(sxL,yN) on the left, so the traversal that leaves
    // that face spanned by the arm starts at the vertex FOLLOWING it.
    const start = innerIsR ? 0 : 2;
    const ring = world.slice(start).concat(world.slice(0, start));
    const headC = st.toWorld((sxL + sxR) / 2, (yN + yB) / 2);
    const dHat = headC.clone().normalize();
    const pHat = new THREE.Vector2(-dHat.y, dHat.x);
    const base = dHat.clone().multiplyScalar(Math.sqrt(Math.max(bossR * bossR - leverHW * leverHW, 0)));
    const side = (v) => Math.sign(dHat.x * (v.y - base.y) - dHat.y * (v.x - base.x));
    const first = ring[0], last = ring[ring.length - 1];
    if (side(first) === side(last))
      console.warn('pallet arm: the head\'s inner face does not straddle its arm', st.sigma);
    const rootFor = (v) => base.clone().add(pHat.clone().multiplyScalar(side(v) * leverHW));
    return { ring, rootIn: rootFor(first), rootOut: rootFor(last) };
  }

  const stones = [solveStone(-1), solveStone(1)];
  const arms = stones.map(armOf);

  // -------------------------------------------------------------------------
  // THE BLANK — one closed outline, wound CCW, cut in one piece.
  // Order: down the lever's left flank, round the fork end, up the right
  // flank, then the boss and the two arms in CCW order round the pivot.
  // -------------------------------------------------------------------------
  const ang = (v) => Math.atan2(v.y, v.x);
  const leverRight = ang(new THREE.Vector2(leverHW, yJoin));
  const leverLeft = ang(new THREE.Vector2(-leverHW, yJoin));
  // The lever's flanks end ON the boss circle, and so does every arc that
  // follows — so both must be spelled the SAME way or they differ in the last
  // bit and the outline carries a twin. `Path.absellipse` computes its start
  // as `r·(cos a, sin a)`; this is that formula, used for the flank ends too,
  // which is what lets the closing arc land exactly on the `moveTo` and makes
  // `closePath()` unnecessary. (`getPoints` drops consecutive duplicates with
  // `equals()`, i.e. EXACTLY, and never compares the last point to the first —
  // so a 1-ulp twin and a wrap-around twin both survive, and each becomes
  // collapsed triangles in the extrude wall. Measured: three twins, eight
  // zero-area triangles, on a movement that already has TODO 74's 8191.)
  const onBoss = (a) => new THREE.Vector2(bossR * Math.cos(a), bossR * Math.sin(a));
  const joinL = onBoss(leverLeft), joinR = onBoss(leverRight);
  // CCW distance from the lever's right flank, so the arms are laid down in
  // the order the outline actually walks them rather than by sigma.
  const ccw = (a) => { let d = a - leverRight; while (d < 0) d += 2 * Math.PI; return d; };
  arms.sort((p, q) => ccw(ang(p.rootIn)) - ccw(ang(q.rootIn)));

  const s = new THREE.Shape();
  s.moveTo(joinL.x, joinL.y);
  s.quadraticCurveTo(-waistHW, yWaist, -mouthHW, endY); // waisted lever, boss to the fork end
  s.lineTo(-tipOut, tipY); // left horn, outer flank to its tip
  s.lineTo(-tipIn, tipY); // left horn tip
  for (let i = prof.length - 2; i >= 0; i--) s.lineTo(-prof[i][1], -prof[i][0]); // notch, left wall down
  s.lineTo(0, -seat.yFloor); // the floor, under the pin's deepest centre
  for (let i = 0; i < prof.length - 1; i++) s.lineTo(prof[i][1], -prof[i][0]); // notch, right wall up
  s.lineTo(tipIn, tipY); // right horn tip
  s.lineTo(tipOut, tipY); // right horn, outer flank
  s.lineTo(mouthHW, endY); // right side of the fork end — the mirror of the left
  s.quadraticCurveTo(waistHW, yWaist, joinR.x, joinR.y); // waisted lever, right flank (up)
  let at = leverRight;
  for (const arm of arms) {
    s.absarc(0, 0, bossR, at, ang(arm.rootIn), false); // boss, CCW
    for (const v of arm.ring) s.lineTo(v.x, v.y);
    // No `lineTo` back to the root: the NEXT arc joins itself to the head with
    // a line to its own start point, so the root exists once instead of twice.
    at = ang(arm.rootOut);
  }
  s.absarc(0, 0, bossR, at, leverLeft, false);  // lands exactly on the moveTo

  // Curve resolution: the boss arcs and the notch floor are load-bearing
  // surfaces, and 4 segments (what the old belly outline used) turns a 67°
  // arc into a visible chamfer.
  const CURVE_SEGS_FORK = 12;
  // Sample the path ONCE and extrude that polyline, so the outline the asserts
  // read below and the outline the metal is cut from are the same array rather
  // than two calls that could drift. It is also the only place the wrap-around
  // twin can be removed: the closing arc lands exactly on the `moveTo`, so the
  // loop's last point IS its first, and `ExtrudeGeometry` reads the list as
  // closed and would cut a zero-length edge there.
  const pts = s.getPoints(CURVE_SEGS_FORK);
  if (pts.length > 1 && pts[pts.length - 1].equals(pts[0])) pts.pop();
  const bodyGeo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), {
    depth: stock,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: CURVE_SEGS_FORK,
  });
  bodyGeo.translate(0, 0, -stock / 2);   // the bevel caps carry it out to ±t/2
  // TODO 226 step 1 (TODO 216's open note) — the outline the METAL stands at.
  // The chamfer dilates every side wall by `bevel` (a mitred offset: three.js
  // moves each contour point along its bevel vector), so the knock and every
  // other solve that asks where the steel is read this, not `pts`. Read off
  // the extruded body ring itself — the vertices at the side wall's lower
  // edge, z = −stock/2 after the translate below — one per authored point, so
  // the two lists stay index for index.
  // TODO 226 step 3b — matched to each authored point by where the mitre
  // PUTS it, not by which ring vertex is nearest the authored point: the
  // chamfer moves every point at least `bevel`, so once the closed notch's
  // walls carried a vertex every 0.107 against a bevel of 0.144 the nearest
  // vertex to the horn tip's corner was its neighbour's, and the published
  // outline cut the wall's last 0.25 off. The estimate is the plain mitre
  // (bevel along the bisector, ×sec of half the turn), outward of the solid
  // whichever way the contour runs; three.js clamps that secant, which only
  // moves the estimate toward the vertex it is looking for.
  const metalOutline = (() => {
    const P = bodyGeo.attributes.position, ring = [];
    for (let i = 0; i < P.count; i++) if (Math.abs(P.getZ(i) + stock / 2) < 1e-9) ring.push([P.getX(i), P.getY(i)]);
    let area2 = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) area2 += pts[j].x * pts[i].y - pts[i].x * pts[j].y;
    const out = area2 > 0 ? 1 : -1;   // CCW: the outward normal of a→b is (dy, −dx)
    const nrm = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; return [out * dy / L, -out * dx / L]; };
    return pts.map((p, i) => {
      const n1 = nrm(pts[(i - 1 + pts.length) % pts.length], p), n2 = nrm(p, pts[(i + 1) % pts.length]);
      const k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
      const ex = p.x + bevel * (n1[0] + n2[0]) / Math.max(k, 0.1), ey = p.y + bevel * (n1[1] + n2[1]) / Math.max(k, 0.1);
      let best = null, bd = Infinity;
      for (const q of ring) { const dd = Math.pow(q[0] - ex, 2) + Math.pow(q[1] - ey, 2); if (dd < bd) { bd = dd; best = q; } }
      return best;
    });
  })();
  const body = new THREE.Mesh(bodyGeo, MATS.steel);
  body.name = 'forkBlank';   // TODO 226 — named so the pin's floors row can hold it
  // TODO 226 step 3 — the solve the stones were cut from and the tick runs,
  // carried on the part so an instrument reads it rather than restating it.
  g.userData.escapement = escapement;
  g.add(body);

  // NO STEEL IN THE WHEEL'S SWEEP — the bound the old outline paid for with a
  // shape. Every vertex of the blank as EXTRUDED (not as authored) must stand
  // CLEAR_MARGIN outside the annulus the teeth sweep, at any point of the
  // fork's ±bank swing: the bevel dilates the outline along its outward normal
  // and a corner miters that by 1/cos(θ/2) (three.js clamps the divisor at
  // 0.1 — MODELING.md rule 1), and the swing carries a point round the pivot.
  // Replaces the old four-corner check on the head blocks, which could not see
  // the belly it shared a part with; the belly is what used to sweep through
  // the teeth (§16).
  // THE OUTLINE MUST NOT CROSS ITSELF. A self-intersecting shape still
  // triangulates, still extrudes, still renders, and every gate in the
  // battery passes it — the fork carried five crossings for as long as it has
  // existed and only an eye caught them. This is the cheap check that says so
  // at build: every pair of non-adjacent edges of the sampled outline.
  {
    const X = (p1, p2, q1, q2) => {
      const d1x = p2.x - p1.x, d1y = p2.y - p1.y;
      const d2x = q2.x - q1.x, d2y = q2.y - q1.y;
      const den = d1x * d2y - d1y * d2x;
      if (Math.abs(den) < 1e-14) return null;
      const tt = ((q1.x - p1.x) * d2y - (q1.y - p1.y) * d2x) / den;
      const uu = ((q1.x - p1.x) * d1y - (q1.y - p1.y) * d1x) / den;
      return (tt > 1e-9 && tt < 1 - 1e-9 && uu > 1e-9 && uu < 1 - 1e-9)
        ? { x: p1.x + tt * d1x, y: p1.y + tt * d1y } : null;
    };
    const n = pts.length;
    let crossings = 0, first = null;
    for (let i = 0; i < n; i++) {
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        const hit = X(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n]);
        if (hit) { crossings++; if (!first) first = hit; }
      }
    }
    if (crossings)
      console.warn('pallet blank: the outline crosses itself', crossings, 'time(s), first at',
        `${first.x.toFixed(4)},${first.y.toFixed(4)}`);
  }

  {
    let worst = Infinity, worstAt = null;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i - 1 + pts.length) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
      const d1 = b.clone().sub(a), d2 = c.clone().sub(b);
      if (d1.lengthSq() < 1e-12 || d2.lengthSq() < 1e-12) continue;
      d1.normalize(); d2.normalize();
      const cosHalf = Math.max(Math.sqrt(Math.max((1 + d1.dot(d2)) / 2, 0)), 0.1);
      const miter = bevel / cosHalf;                       // how far the cut edge grows
      // §221 — the swing moves b on an ARC about the pivot, so its nearest
      // approach to the wheel centre is exact: the arc angle nearest W's own
      // bearing, clamped to the ±bank window. (It was |b−W| − bank·|b|, the
      // swing's displacement counted as if it all pointed at the wheel — a
      // bound that held while the bank was 2.6° and over-read a head corner
      // by 0.067 at the lift-derived 5.9°.) The miter grows the edge along
      // its normal wherever b is, so it stays a plain subtraction.
      let dPhi = Math.atan2(W.y, W.x) - Math.atan2(b.y, b.x);
      dPhi = Math.atan2(Math.sin(dPhi), Math.cos(dPhi));
      const near = b.clone().rotateAround(new THREE.Vector2(), Math.max(-bank, Math.min(bank, dPhi)));
      const clr = near.distanceTo(W) - miter - R;
      if (clr < worst) { worst = clr; worstAt = b; }
    }
    if (worst < CLEAR_MARGIN)
      console.warn('pallet blank: steel within the wheel sweep', worst.toFixed(4),
        'needs', CLEAR_MARGIN, 'at', worstAt && `${worstAt.x.toFixed(2)},${worstAt.y.toFixed(2)}`);
  }

  // The stones, set into the slots the blank was cut with. MATS.ruby is
  // load-bearing: the inspector's penetration budget splits the fork's ruby
  // from its steel by this material's colour, so the two budgets that share
  // the `Escape wheel ⇄ Pallet fork` pair still divide correctly now that the
  // steel is one mesh.
  for (const st of stones) {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.lineTo(bodyX, st.delta);      // TODO 115 — the body side the movement's direction picks
    sh.lineTo(bodyX, stoneL);
    sh.lineTo(0, stoneL);
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 1 });
    geo.translate(0, 0, -t / 2);
    const stone = new THREE.Mesh(geo, MATS.ruby);
    stone.position.set(st.seat.x, st.seat.y, -(stoneZReach ?? 0));
    stone.rotation.z = st.rotZ;
    g.add(stone);
  }

  // Guard pin at the fork tip just under the notch, protruding toward the
  // safety roller (-Z) so it rides close to the roller's crescent edge. A real
  // dart is a separate part too, so this stays its own solid.
  // TODO 226 step 1 — set in the blank's metal behind the notch's floor (the
  // seat solves where), in the z band it always had: pressed in from below to
  // the blank's mid-plane, reaching down into the roller's plane.
  const guardGeo = new THREE.CylinderGeometry(guardSeat.r, guardSeat.r, t * 1.4, 12);
  guardGeo.rotateX(Math.PI / 2);
  const guard = new THREE.Mesh(guardGeo, MATS.steel);
  guard.name = 'forkGuardPin';
  guard.position.set(0, -guardSeat.y, -t * 0.7);
  g.add(guard);
  // §221 — the guard pin and the notch the impulse pin works in, published
  // for the same instruments (the arc-length identity's probe, TODO 105).
  // TODO 226 step 1 — the notch published as the METAL it is (the seat's
  // profile less the chamfer's dilation), so an instrument holds the pin
  // against the walls the pin actually meets.
  g.userData.safety = { guard, guardR: guardSeat.r, notch: {
    // TODO 226 step 3b: the mouth as METAL too — the chamfer's mitre carries
    // the horn tip a bevel past the authored `tipY`, to the depth of the
    // pin's last contact (seat.yBand), and that is where the walls end
    profile: [...prof.map(([Y, , wm]) => [-Y, wm]),
      ...(seat.yBand > prof[prof.length - 1][0] ? [[-seat.yBand, prof[prof.length - 1][2]]] : [])],   // the metal wall runs on to the mitred tip
    floorY: -seat.yFloorMetal, mouthY: -(seat.yBand ?? seat.yTip), deepY: endY, entryY: -seat.yEntry } };

  g.userData.entryPos = entryPos;
  g.userData.exitPos = exitPos;
  g.userData.span = span;
  // MODELING.md rule 1's export: the blank's own outline and the two numbers
  // that say how far past it the rendered solid stands. `blankHalfZ` is what
  // layout.js's FORK_HALF_Z must equal — main.js asserts the pair (TODO 98).
  g.userData.blankOutline = pts.map((p) => [p.x, p.y]);
  g.userData.blankMetalOutline = metalOutline;   // TODO 226 step 1: where the chamfered steel stands
  g.userData.blankBevel = bevel;
  g.userData.blankHalfZ = stock / 2 + bevel;   // = t/2, and asserted against FORK_HALF_Z
  return g;
}

// ---------------------------------------------------------------------------
// Balance wheel — heavy rim + timing screws, 2 arms, staff, roller table
// ---------------------------------------------------------------------------

// staffTop/staffBottom: the staff's reach UP and DOWN from the wheel's
// mid-plane. They exist (rather than one symmetric staffHeight) because the
// cock jewel above and the roller stack below are NOT symmetric about the
// wheel — with the flat, low balance cock the staff reaches barely 3 up but
// must still run down past the safety roller; a symmetric staff would poke
// out through the cock. Defaults preserve the old symmetric behaviour.
// pinDrop: wheel mid-plane → the roller stack's datum (the old impulse-pin
// mid-plane), pinned to the pallet fork's band (it must not move when the
// balance is re-planed), so the caller passes L_BALANCE − PIN_PLANE_Z here.
// The roller hangs 0.4·t below that datum; the pin rises from the roller's
// underside to `pinTop`, the fork's top face in balance-local z.
// TODO 226 step 1 — the pin's circle and the pin, exported (MODELING.md rule
// 1's function case) because the escapement's seat is solved from them BEFORE
// either the balance or the fork is cut: the notch is the pin's swept path,
// and the roller is sized to the guard pin the notch's floor places.
// Real impulse rollers sit well inside the balance rim (~15-20% of its
// radius); the pin only has to reach the fork's notch, not the whole balance.
export const balancePinCircle = (radius) => radius * 0.18;
export const balancePinR = (thickness) => thickness * 0.22;
export function makeBalanceWheel({ radius, thickness, staffHeight = thickness * 6,
                                   staffTop = null, staffBottom = null,
                                   pinDrop = thickness * 1.8, rimF = 1,
                                   roller: rollerSeat, pinTop, pinFlat = null }) {
  const g = new THREE.Group();
  // TODO 242 — every dimension below is balanceWheelDims' (layout.js), the one
  // law main.js weighs and the stop work clears; this builder only cuts it
  const W = balanceWheelDims({ radius, thickness, rimF });
  const rimO = W.rim.rO;
  const rimI = W.rim.rI;

  // Slim annular rim — 0.5·t wide × 0.55·t tall (down from 0.8 × 0.75,
  // itself already down from 1.3 × 1.0): a light precision ring. The
  // proportions are mirrored in main.js (HACK_RIM_I, RIM_H) — the stop
  // work's pad annulus is derived from them, so they must move together.
  // TODO 207 — `rimF` lightens the rim in HEIGHT (its width is the stop
  // work's pad annulus, mirrored in layout.js), with the arms' thickness and
  // the screw heads scaled alike so both stay inside the rim's band.
  // The metal comes off the TOP: the rim keeps the full rim's underside, so
  // its centre drops by half the height removed, and the arms and screws sit
  // on that centre too.
  const rimDz = -thickness * 0.55 * (1 - rimF) / 2;
  const rim = new THREE.Mesh(ringExtrude(rimO, rimI, W.rim.h, 48), MATS.brass);
  rim.position.z = rimDz;
  g.add(rim);

  // Two arms (a single diameter bar = 2 arms), matched to the finer rim —
  // kept inside the rim's own z-band.
  const armGeo = new THREE.BoxGeometry(W.arm.x, W.arm.y, W.arm.z);
  const armMesh = new THREE.Mesh(armGeo, MATS.steel);
  armMesh.position.z = rimDz;
  g.add(armMesh);

  // Central staff along Z. Asymmetric (staffTop/staffBottom) when the caller
  // says so; staffHeight remains the symmetric fallback.
  const sTop = staffTop ?? staffHeight / 2;
  const sBot = staffBottom ?? staffHeight / 2;
  const staffGeo = new THREE.CylinderGeometry(thickness * 0.35, thickness * 0.35, sTop + sBot, 16);
  staffGeo.rotateX(Math.PI / 2);
  const staff = new THREE.Mesh(staffGeo, MATS.steel);
  // §236's prerequisite: the movement's ONE true staff, named at last. It had
  // carried the word correctly in this builder's locals and parameters since
  // it was cut, and nowhere a reader or a selector could see it — while the
  // only two `.name`d staffs in the movement were both arbors. Naming it
  // changes no kind: `Balance` is absent from STOCK_KIND_BY_PART, so this mesh
  // took the part default before and takes it now; only the label moves.
  staff.name = 'balanceStaff';
  staff.position.z = (sTop - sBot) / 2;
  g.add(staff);

  // 16 timing screws radially around the rim. Outward PROTRUSION trimmed
  // to 0.3: the tips set the balance's true swept radius against the
  // balance cock's T-foot legs, the fork-pivot boss and the plate's
  // cutaway edge — every 0.1 of protrusion is 0.1 every one of those must
  // stand off. Head radii sized to the slimmer rim (base 0.24·t < the
  // rim's 0.275·t half-height, so the screws stay inside the rim's z-band
  // and the HACK_SCREW_DROP mirror in main.js stays positive). Embedment
  // (screwLen − protrusion = 0.16·t = 0.4) is solved from the stop-work
  // pad's annulus: pad top diameter = rim width − embedment − standoff
  // must stay ≥ 0.7. HACK_SCREW_IN_R in main.js mirrors the inner tips.
  // (TODO 242: balanceWheelDims holds the heads at §50's floor below rimF 0.317)
  const screwLen = W.screws.len;
  const SCREW_N = W.screws.n;
  const screwR1 = W.screws.r1, screwR2 = W.screws.r2;
  const screwRC = W.screws.rc; // tip lands at rimO + protrusion
  const screwGeo = new THREE.CylinderGeometry(screwR1, screwR2, screwLen, 10);
  for (let i = 0; i < SCREW_N; i++) {
    const a = (i / SCREW_N) * Math.PI * 2;
    const sc = new THREE.Mesh(screwGeo, MATS.blueSteel);
    sc.rotation.z = a - Math.PI / 2; // cylinder Y-axis -> radial
    sc.position.set(Math.cos(a) * screwRC, Math.sin(a) * screwRC, rimDz);
    g.add(sc);
  }

  // TODO 226 step 1 — ONE roller, below the fork. There were two: an impulse
  // table coplanar with the fork, carrying the pin, and a crescent-notched
  // safety roller beneath it. The table had no work to do in the fork's plane
  // and every reason not to be there — at bank the near horn stood inside the
  // margin of its rim — and the pin, 3.0 long, stood through the safety
  // roller's plane exactly where the guard pin sat on the slot's centre line.
  // A single roller is the lever's other classic arrangement: the pin is set in
  // the roller's face and rises through the fork's plane, the roller's own
  // rim is the safety surface, and the passing crescent is cut in front of the
  // pin. The roller keeps the safety roller's plane and stock (0.4·t under the
  // pin datum, 0.35·t deep), so the staff, its lower pivot and the guard pin's
  // z band are where they were; its radius and crescent are the seat's
  // (`escapementSeat`), solved against the guard pin the notch's floor places.
  const rollerR = balancePinCircle(radius);
  const pinR = balancePinR(thickness);
  const pinZ = -pinDrop;
  const srZ = pinZ - thickness * 0.4;
  const rollerBottom = srZ - thickness * 0.17, rollerDepth = thickness * 0.35;
  const { R: srR, Rc: srRc, gap } = rollerSeat;
  const srShape = new THREE.Shape();
  srShape.absarc(0, 0, srR, gap, Math.PI * 2 - gap, false);           // the full rim, round the far side
  srShape.lineTo(Math.cos(-gap) * srRc, Math.sin(-gap) * srRc);       // into the crescent
  srShape.absarc(0, 0, srRc, -gap, gap, false);                       // the passing crescent, in front of the pin
  srShape.lineTo(Math.cos(gap) * srR, Math.sin(gap) * srR);           // back out to the rim (the start point)
  const srPts = srShape.getPoints(24);
  if (srPts.length > 1 && srPts[srPts.length - 1].distanceTo(srPts[0]) < 1e-9) srPts.pop();
  const srGeo = new THREE.ExtrudeGeometry(new THREE.Shape(srPts), {
    depth: rollerDepth,
    bevelEnabled: false,
    curveSegments: 24,
  });
  srGeo.translate(0, 0, rollerBottom);
  const safetyRoller = new THREE.Mesh(srGeo, MATS.steel);
  safetyRoller.name = 'balanceRoller';
  g.add(safetyRoller);

  // Ruby impulse pin, set in the roller at the pin circle and rising from the
  // roller's underside to the fork's top face (`pinTop`, balance-local), so it
  // works the notch through the blank's whole thickness and stops short of the
  // balance's arm above it.
  // TODO 226 step 3b — the jewel is a D: round where it works the notch's
  // walls, ground flat toward the fork at `pinFlat` from its centre along its
  // radius from the staff (src/escapement.js `pinNotch` solves the flat and
  // says why). Its outline, in the pin's own frame (+x along that radius), is
  // published as `pinOutline`, so the knock and the instruments read the
  // section that was cut. The round is cut at 5° chords: a working contact on
  // it then misses true touch by 0.0005 at most, a sixtieth of the shake.
  const pinLen = pinTop - rollerBottom;
  const flat = pinFlat ?? pinR;
  const a0 = Math.acos(Math.max(-1, Math.min(1, flat / pinR)));
  const nArc = Math.max(8, Math.ceil((2 * Math.PI - 2 * a0) / (5 * Math.PI / 180)));
  const pinOutline = [];
  for (let i = 0; i <= nArc; i++) {
    const a = a0 + (2 * Math.PI - 2 * a0) * (i / nArc);
    pinOutline.push([pinR * Math.cos(a), pinR * Math.sin(a)]);
  }
  if (a0 < 1e-9) pinOutline.pop();   // a round pin closes on itself
  const pinShape = new THREE.Shape(pinOutline.map(([x, y]) => new THREE.Vector2(x, y)));
  const pinGeo = new THREE.ExtrudeGeometry(pinShape, { depth: pinLen, bevelEnabled: false, curveSegments: 1 });
  pinGeo.translate(0, 0, -pinLen / 2);
  const pin = new THREE.Mesh(pinGeo, MATS.ruby);
  pin.name = 'balanceImpulsePin';   // TODO 226 — named so the escapement's working contact can be held by name
  pin.position.set(rollerR, 0, rollerBottom + pinLen / 2);
  g.add(pin);

  g.userData.r = radius;
  g.userData.rollerR = rollerR;
  g.userData.pinR = pinR;   // TODO 216 — the ruby pin's own radius: the knock is where its SURFACE meets the fork's horn
  g.userData.pinFlat = flat;          // TODO 226 step 3b — the D's flat, from the pin's centre
  g.userData.pinOutline = pinOutline; // and its section, pin frame (+x along the radius from the staff)
  // §221 — the safety action's two balance-side members, published so an
  // instrument can measure the guard pin against the roller's OWN outline
  // (TODO 105) rather than re-deriving where they are.
  g.userData.safety = { roller: safetyRoller, outline: srPts.map((v) => [v.x, v.y]), pin, pinR };
  // TODO 25 tier one — the INERTIA-BEARING DIMENSIONS, published so the
  // oscillator arithmetic in main.js can weigh this wheel without restating
  // a single number the builder already knows (rule 1's single source). Units,
  // not SI: geometry.js stays unit-space and main.js converts through §39's
  // UNIT_MM. Harvesting these by traversing children would be the wrong
  // answer twice over — the §66 schematic tier appends Line proxies to this
  // very group, and a traversal cannot tell a rim from a roller.
  g.userData.rim = { ...W.rim };     // brass annulus
  g.userData.arm = { ...W.arm };     // steel bar across the middle (= 2 arms)
  g.userData.screws = { n: SCREW_N, rc: screwRC, len: screwLen, r1: screwR1, r2: screwR2 };
  return g;
}

// ---------------------------------------------------------------------------

// rMin override (§25 C): a heart pressed onto a TUBE needs its notch floor
// outside the tube's bore — the classic 0.32·radius would fall inside it.
// Default preserves the seconds-reset heart bit-for-bit.
export function makeHeartCam({ radius, thickness, boreR = 0.6, rMin: rMinOverride = null, bevel: bevelOn = true }) {
  const g = new THREE.Group();
  const rMin = rMinOverride ?? radius * 0.32;
  const shape = new THREE.Shape();
  const N = 96;
  // i = N is i = 0 again a turn later, computed through cos/sin(2π): closePath
  // closes the ring, so the loop stops one short rather than writing the start
  // point twice (TODO 273, 265's class).
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    const r = rMin + (radius - rMin) * (1 - Math.cos(th)) / 2;
    const x = Math.cos(th) * r, y = Math.sin(th) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  // TODO 154 — the bore is TODO 168's derived n-gon, not an absarc: this
  // extrude runs at curveSegments 2, so a full-circle absarc was sampled at 4
  // points and cut a SQUARE whose flats stood at boreR·cos 45°. On the alarm
  // heart (bore 2.5, pressed on the hour tube) that put metal at r 1.7678,
  // 0.1404 off the cannon pinion's leaf tips at 1.6274 — under CLEAR_MARGIN
  // — and through the hour tube's own wall. borePath's sag ≤ PIVOT_BORE_CLEAR/2
  // gives 23 sides at 2.5 (flats 2.4767) and 11 at the seconds heart's rod.
  // bevel: false (§29) — CRISP faces: the extrude bevel expands the band
  // ±bevel in z AND the outline +bevel in XY (MODELING.md rule 1); §29's
  // margin-exact centre stack budgets the AUTHORED thickness, and the
  // dropped feeler arm's clearance was eaten by exactly this expansion.
  // Default (true) preserves the seconds-reset heart bit-for-bit.
  const bevel = bevelOn ? Math.min(thickness * 0.2, radius * 0.05) : 0;
  // TODO 175 — the bore is drawn past the bevel the extrude takes back from it.
  shape.holes.push(borePath(boreR, bevel));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevelOn,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 2,
  });
  geo.translate(0, 0, -thickness / 2);
  boreBandGuard(geo, boreR, thickness / 2, `makeHeartCam(r ${radius})`);
  g.add(new THREE.Mesh(geo, MATS.blueSteel));
  g.userData.r = radius;
  g.userData.rMin = rMin;
  g.userData.bevel = bevel; // bevelSize EXPANDS the outline in XY — clearance math must add it
  return g;
}

// ---------------------------------------------------------------------------
// Column wheel (§25 D) — the chronograph switch: a castellated crown whose
// raised columns alternately block or admit a lever's beak. One actuation
// advances it HALF a column pitch, flipping beak-on-column ⇄ beak-in-gap.
// userData.profileAt(angle) returns the beak lift [0..1] at a given wheel
// angle for a beak standing at angle 0 — the SAME function the caller's
// tick() poses against, so the cut columns and the ridden profile cannot
// drift apart (the §25 A cam convention).
// ---------------------------------------------------------------------------
// §226 — THE RATCHET'S RADII, AS ONE SOURCE. `makeColumnWheel` cuts the saw
// between these two factors of `baseR`, and a CALLER now needs the tooth's
// depth as well: the riders' nose is sized against it, and that constant is
// declared hundreds of lines before the wheel exists, so it cannot read the
// built part's `userData`. Copying `baseR * 0.22` to the call site is the
// defect this file keeps finding in itself — one dimension written down twice,
// with only one copy learning when it moves — so both sides read these.
export const RATCHET_ROOT_K = 0.9;
export const RATCHET_TIP_K = 1.12;
export const ratchetToothDepth = (baseR) => baseR * (RATCHET_TIP_K - RATCHET_ROOT_K);
// §234 (the alarm pusher's stem) — THE DRIVE SENSE, AS ONE SOURCE, on the
// radii's rule above. The saw teeth below run tip→root as the angle RISES, so
// their cliff faces +theta and a pawl can only drive the wheel in −z; the built
// wheel publishes this as `userData.ratchetDrive`. The pusher's press axis
// turns on this sign (§170: the line through the centre is rotated by the
// coupling's offset WITH the drive), and that axis is now derived before the
// wheel exists — the bar's length on the form case depends on which way the
// line leaves — so the sign is declared here and the builder reads it.
export const COLUMN_WHEEL_RATCHET_DRIVE = -1;

export function makeColumnWheel({ columns = 6, baseR = 1.5, baseH = 0.3, colH = 0.55, colInner = 0.95, boreR = 0.3, material, riderNoseR = 0.28, skirtH = STOCK_MIN_U, rCham = 0 }) {
  const mat = material || MATS.blueSteel;
  const g = new THREE.Group();
  // TODO 87 step 4 — THE THREE BODIES ARE NAMED APART. They used to be
  // nameless, and main.js's traverse gave all three the single name
  // `alarmColWheel`, so ONE declaration excused the pawl against the base
  // disc, the castellations and the ratchet skirt alike — a depth-free
  // blanket over three different questions. Named here, at the builder that
  // knows which is which, rather than guessed at by geometry type downstream.
  const base = new THREE.Mesh(ringExtrude(baseR, boreR, baseH, 48), mat);
  base.name = 'alarmColBase';
  g.add(base);
  const pitch = (Math.PI * 2) / columns;
  // TODO 28 — DUTY AND FLANK ARE DERIVED NOW. Both were bare literals
  // (`0.5` and `0.18 * pitch`) with nothing behind them but the look of the
  // result: standing rule 1's exact failure case, and between them they made
  // each column 72% ramp — a flat top NARROWER than either flank, so the
  // "columns" read as triangular ridges rather than pillars with plateaus.
  //
  // DUTY is forced, not chosen. One actuation indexes the wheel HALF a pitch
  // (the caller's ALARM_COL_STEP), so the two stable states are half a pitch
  // apart. For a rider to sit centred on a column in one state and centred in
  // a gap in the other, column and gap must be equal — which is duty 0.5 and
  // can be nothing else while the index is half a pitch.
  const duty = 0.5;
  // FLANK is a CONSEQUENCE of the flat top, and the flat top is what a
  // rider's nose needs to rest on: half of it must clear the nose's own
  // radius plus the margin, measured as arc at the radius the noses ride.
  // The chamfer is then whatever is left of the column's half-arc. (At the
  // shipped numbers this lands within 0.12° of the old literal, which is why
  // the old one looked right — it was right, and undeclared.)
  const edge = (duty * pitch) / 2;                       // column half-arc
  const flatHalf = (riderNoseR + CLEAR_MARGIN) / baseR;   // arc → radians at the ridden radius
  const flank = edge - flatHalf;
  if (!(flank > 0))
    console.warn(`§25 D column wheel: a nose of r ${riderNoseR} needs ${(2 * flatHalf * 180 / Math.PI).toFixed(1)}° of flat, `
      + `more than the column's ${(2 * edge * 180 / Math.PI).toFixed(1)}° arc — no chamfer is left`);
  // TODO 20 — THE FLANK IS CUT, NOT NARRATED. The columns used to be
  // bevel-less angular-sector extrusions: vertical cliffs, while profileAt
  // below returned a trapezoid with a 10.8° ramp — a surface that existed
  // only in the function, so the beak's whole ride was against geometry
  // nothing had cut (the §29 raised-relief lesson, unlearned here). The
  // castellations are now ONE ring whose top surface is colH·profileAt(θ),
  // sampled finely enough that the flank is faithful (48 segments per pitch
  // ⇒ ~9 across each flank): the mesh and the law come from the same
  // function and cannot drift. Gaps are the absence of height, columns its
  // presence — visually the same castellations, with the chamfered
  // rise/fall a real column wheel's beak actually climbs.
  {
    const prof = (a) => {
      let rel = ((a % pitch) + pitch) % pitch;
      if (rel > pitch / 2) rel = pitch - rel;
      if (rel <= edge - flank) return 1;
      if (rel >= edge) return 0;
      return (edge - rel) / flank;
    };
    // TODO 28 — PILLARS, NOT A HEIGHT FIELD. TODO 20's invariant is kept
    // exactly: the top of every column still IS colH·profileAt(θ), one
    // function for the cut surface and the ridden law. What that fix left
    // behind was the SHAPE of the body carrying it — a single ring spanning
    // the whole circle, so across every GAP the inner wall, the outer wall
    // and the top surface were all still emitted, at zero height. Between
    // each pair of columns the part was a degenerate strip of zero area, and
    // the floor triangles had to be skipped there to stop them z-fighting the
    // base disc, which is the tell that was sitting in this comment all along.
    //
    // Each column is now its own closed solid spanning only its own arc.
    // Where there is no column there is no geometry, and a gap's floor is the
    // base disc's top face — which is what a real column wheel has. The two
    // ends of each pillar are where the chamfer meets the base: the top
    // surface and the floor converge there, so the body closes on that edge
    // and no end cap is needed (an emitted one would have zero area, which is
    // the very thing this change exists to remove).
    const SEG_PER_FLANK = 9;    // TODO 20's fidelity, expressed against the derived flank
    const M = Math.max(2, Math.round(SEG_PER_FLANK * (edge / flank)));  // samples per column half-arc
    const pos = [], idx = [];
    for (let c = 0; c < columns; c++) {
      const centre = c * pitch;
      const base0 = pos.length / 3;
      for (let i = 0; i <= 2 * M; i++) {
        const a = centre - edge + (i / (2 * M)) * 2 * edge;
        const ca = Math.cos(a), sa = Math.sin(a);
        const top = colH * prof(a);
        // TODO 90 finding 5 — THE OUTER EDGE RAMPS TOO, and it is the SAME
        // function that ramps the top. A column wheel's pillars differ from its
        // gaps in Z, so a follower that moves AXIALLY (the §35 link beak, which
        // rides the tops) is cammed by `top` and a follower that moves RADIALLY
        // is cammed by nothing: at a fixed z the pillar's outer wall is a
        // constant-radius cylinder with square azimuthal ends, and a radial
        // beak that dropped into a gap gets hit flat by the next pillar's side
        // instead of being lifted out. `rCham` gives the outer edge the same
        // profile the top already has, so ONE law cuts both surfaces — TODO
        // 20's invariant, extended to the second follower rather than
        // duplicated for it. rCham = 0 leaves every existing caller's geometry
        // untouched, which is why it defaults there.
        const rOut = baseR - rCham * (1 - prof(a));
        pos.push(ca * colInner, sa * colInner, 0);        // 0: inner floor
        pos.push(ca * rOut, sa * rOut, 0);                // 1: outer floor
        pos.push(ca * colInner, sa * colInner, top);      // 2: inner top
        pos.push(ca * rOut, sa * rOut, top);              // 3: outer top
      }
      // A pillar's two ends are knife edges — the chamfer runs down to meet
      // the base, so at the extreme ring the top vertices COINCIDE with the
      // floor ones and any quad spanning that ring contributes one zero-area
      // triangle. Those are exactly what this rebuild exists to remove, so
      // each triangle is emitted only if its three vertices are distinct
      // POSITIONS. The shape is unchanged; the degenerate slivers are not
      // drawn, and the body still closes because the surfaces genuinely meet
      // along that edge.
      const same = (u, v) => Math.abs(pos[u * 3] - pos[v * 3]) < 1e-9
        && Math.abs(pos[u * 3 + 1] - pos[v * 3 + 1]) < 1e-9
        && Math.abs(pos[u * 3 + 2] - pos[v * 3 + 2]) < 1e-9;
      // TODO 4 — AND THE ORIENTATION IS REVERSED, in ONE place. Each quad
      // below is written in the order that reads naturally along the sweep
      // (this ring → next ring, inner → outer), and that order winds every
      // face CLOCKWISE seen from outside the pillar: the top surface came out
      // with normal θ̂ × r̂ = −ẑ where a column's top must face +z, and all
      // four families were reversed alike. With the default `side:
      // FrontSide` the outward faces were culled, so the columns rendered as
      // holes with their far inner walls showing through — "missing surfaces
      // on the columns", the whole of it. Flipping here rather than
      // re-ordering eight quads is deliberate: one reversal is provably
      // uniform, eight orderings are eight chances to get one wrong.
      const tri = (x, y, z) => { if (!same(x, y) && !same(y, z) && !same(x, z)) idx.push(x, z, y); };
      for (let i = 0; i < 2 * M; i++) {
        const b = base0 + i * 4, n = base0 + (i + 1) * 4;
        tri(b + 2, n + 2, n + 3); tri(b + 2, n + 3, b + 3); // top surface, faces +z
        tri(b + 0, n + 0, n + 2); tri(b + 0, n + 2, b + 2); // inner wall, faces −r
        tri(b + 1, b + 3, n + 3); tri(b + 1, n + 3, n + 1); // outer wall, faces +r
        tri(b + 0, n + 1, n + 0); tri(b + 0, b + 1, n + 1); // floor, faces −z
      }
    }
    // Each pillar closes on its two knife edges, so the castellations are a
    // union of closed bodies and their signed volume is exactly the test:
    // positive for the CCW-seen-from-outside winding three.js treats as
    // front-facing. Cheap, closed-form, and it is the only thing standing
    // between this mesh and a silent regression — no check in the battery
    // reads winding at all, which is how the reversal above shipped.
    const signedVol = (() => {
      let v = 0;
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
        v += (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1])
            + pos[a + 1] * (pos[b + 2] * pos[c] - pos[b] * pos[c + 2])
            + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) / 6;
      }
      return v;
    })();
    if (!(signedVol > 0))
      console.warn(`TODO 4 column wheel: the castellations are wound inside-out (signed volume ${signedVol.toFixed(3)} ≤ 0) — FrontSide culling hides the columns`);
    const colGeo = new THREE.BufferGeometry();
    colGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    colGeo.setIndex(idx);
    colGeo.computeVertexNormals();
    colGeo.translate(0, 0, baseH / 2);
    const colMesh = new THREE.Mesh(colGeo, mat);
    colMesh.name = 'alarmColCastellations';   // TODO 87 step 4
    g.add(colMesh);
  }
  // Lower RATCHET skirt — one saw tooth per STEP (2 per column): what the
  // case pusher's pawl indexes. Real column wheels are driven exactly here.
  {
    const teethN = columns * 2;
    const rr = baseR * RATCHET_ROOT_K, tip = baseR * RATCHET_TIP_K;
    // SAW DIRECTION — mirrored in y (owner's call, and the measurement agrees).
    // As first cut, each tooth fell tip→root with rising angle, so its cliff
    // caught a pawl travelling +theta: the teeth were cut to be driven CCW
    // while the wheel indexes CW and the pusher's pawl (§43 postscript) drives
    // CW. Two of three agreed and the teeth were the odd one out. Negating y
    // reverses the saw so the cliff faces the pawl that actually pushes it,
    // and makes userData.ratchetDrive below true rather than aspirational.
    const shape = new THREE.Shape();
    for (let i = 0; i < teethN; i++) {
      const a0 = (i / teethN) * Math.PI * 2, a1 = ((i + 1) / teethN) * Math.PI * 2;
      if (i === 0) shape.moveTo(Math.cos(a0) * tip, -Math.sin(a0) * tip);
      else shape.lineTo(Math.cos(a0) * tip, -Math.sin(a0) * tip);
      shape.lineTo(Math.cos(a1) * rr, -Math.sin(a1) * rr); // saw flank
    }
    shape.closePath();
    const hole = new THREE.Path(); hole.absarc(0, 0, boreR, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    // §169 — THE BAND'S HEIGHT IS THE CALLER'S, and it is a derived number
    // there rather than a stock floor here. It was `STOCK_MIN_U` — the same
    // floor the pawl that indexes it is cut at — so the two bands were
    // IDENTICAL and the pawl's top face was coplanar with the base disc's
    // underside: 0.000 clearance over the whole area the pawl sweeps under the
    // disc, at every pose. `intraUnit` gates on intersectsGeometry and two
    // solids sharing one plane do not intersect, and `clearances` is
    // cross-unit, so nothing in the battery could see it. The floor stays the
    // default for callers with no pawl to swallow (test-geometry.html's smoke
    // test); main.js derives its own from the member that runs in the band.
    const geo = new THREE.ExtrudeGeometry(shape, { depth: skirtH, bevelEnabled: false, curveSegments: 2 }); // TODO 11 tail: the pusher's pawl indexes here — growing downward where the call site's raised seat left it room
    geo.translate(0, 0, -baseH / 2 - skirtH);
    const skirtMesh = new THREE.Mesh(geo, mat);
    skirtMesh.name = 'alarmColSkirt';         // TODO 87 step 4 — what the pawl indexes
    g.add(skirtMesh);
    // §33 (pusher handle) — the saw's OUTLINE, exported the way profileAt
    // is: the caller derives the pawl's park by casting against this same
    // polygon, so the parked kiss cannot drift from the cut teeth (the
    // park used to be a measured-once constant, valid only at the one
    // azimuth it was measured at). Local frame, y-mirrored as built.
    const ratchetPoly = [];
    for (let i = 0; i < teethN; i++) {
      const a0 = (i / teethN) * Math.PI * 2, a1 = ((i + 1) / teethN) * Math.PI * 2;
      ratchetPoly.push({ x: Math.cos(a0) * tip, y: -Math.sin(a0) * tip });
      ratchetPoly.push({ x: Math.cos(a1) * rr, y: -Math.sin(a1) * rr });
    }
    g.userData.ratchetPoly = ratchetPoly;
    // §173 — THE SEAT IS READ FROM THE CUT, NOT NARRATED. The sautoir's tip is
    // a cylinder of radius `tipR` whose centre rides a ray fixed in the
    // movement while the wheel turns under it. Its radius at wheel angle `a`
    // is therefore the SMALLEST radius at which that circle still clears the
    // saw outline — a query against `ratchetPoly`, the very polygon the skirt
    // above is extruded from, so the jumper's rise and fall cannot drift from
    // the metal the pawl indexes. That is TODO 20's rule ("the flank is cut,
    // not narrated") applied to the second member riding these teeth; §33 set
    // the precedent when the pawl's park stopped being a measured-once
    // constant and became a cast against this same polygon.
    //
    // Frame convention is profileAt's exactly — `a` is a LOCAL azimuth and a
    // caller adds its own member's azimuth offset, because main.js turns the
    // mesh by −a. Returns the tip-CENTRE radius.
    //
    // Bisection, because closed form is not available: the tip seats against
    // whichever flank is nearer and which one that is changes across a pitch,
    // and on a crest it is a tooth POINT rather than either flank. What makes
    // the bracket a bracket is that the saw is star-shaped about its axis, so
    // the clearance field is monotone in r along any ray out of it.
    const sawClear = (x, y) => {
      let best = Infinity, inside = false;
      for (let i = 0; i < ratchetPoly.length; i++) {
        const a = ratchetPoly[i], b = ratchetPoly[(i + 1) % ratchetPoly.length];
        const dx = b.x - a.x, dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
        best = Math.min(best, Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)));
        if ((a.y > y) !== (b.y > y) && x < a.x + ((y - a.y) / (b.y - a.y)) * dx) inside = !inside;
      }
      return inside ? -best : best;
    };
    // §226 — THE RATCHET TOOTH AS A DIMENSION, on §169's `skirtH` precedent.
    // The teeth are the movement's own visual unit at this station: a reader
    // looking at the column wheel through the back sees them, so a
    // neighbouring part that wants to read as metal rather than as a wire is
    // sized against THEM. Recorded here, beside the cut that makes them,
    // rather than re-derived at the caller — a second copy of `baseR * 0.22`
    // is one dimension written down twice, which is the defect this file
    // keeps finding in itself.
    g.userData.ratchetTooth = { teethN, tipR: tip, rootR: rr, depth: tip - rr, pitch: (Math.PI * 2) / teethN };
    g.userData.sawClear = sawClear;
    g.userData.sawSeatAt = (a, tipR) => {
      const c = Math.cos(a), s = Math.sin(a);
      let lo = 0, hi = tip + tipR + 1;   // lo: the axis, inside the teeth; hi: clear of every tooth
      for (let i = 0; i < 40; i++) {     // ⇒ ~1e-11 u, four orders under CLEAR_MARGIN
        const m = (lo + hi) / 2;
        if (sawClear(c * m, s * m) >= tipR) hi = m; else lo = m;
      }
      return hi;
    };
  }
  g.userData.columns = columns;
  g.userData.skirtH = skirtH;      // §169 — the band's height, so a caller siting a member in it reads it here
  g.userData.colH = colH;
  // The saw teeth above run tip→root as the angle RISES, so their cliff faces
  // +theta and a pawl can only drive the wheel in −z. Exported so the caller's
  // pawl geometry can derive its side from the teeth instead of agreeing with
  // them by luck — it did not (§43 postscript). The sign is the module-level
  // constant above, so a caller that needs it before the wheel is built reads
  // the same source.
  g.userData.ratchetDrive = COLUMN_WHEEL_RATCHET_DRIVE;
  // Beak lift at wheel angle `a` (beak azimuth 0): 1 on a column, 0 in a gap,
  // linear on the flanks. Column i is centred at i·pitch.
  g.userData.profileAt = (a) => {
    let rel = ((a % pitch) + pitch) % pitch;             // distance past the nearest column centre
    if (rel > pitch / 2) rel = pitch - rel;              // fold to [0, pitch/2]
    if (rel <= edge - flank) return 1;
    if (rel >= edge) return 0;
    return (edge - rel) / flank;
  };
  // TODO 90 finding 5 — the RADIAL twin of profileAt, exported for the same
  // reason: the rider that reads the outer wall must pose against the very law
  // the wall was cut from, not against a copy of it. The lock's rocker seats on
  // this radius at every wheel angle, flanks included, which is §173's jumper
  // convention (`sawSeatAt` → a triangle solve) applied one tier up.
  g.userData.rOutAt = (a) => baseR - rCham * (1 - g.userData.profileAt(a));
  g.userData.colRCham = rCham;
  // The derived profile's own numbers, exported so a caller (or a check) can
  // quote them rather than re-deriving them and drifting.
  g.userData.colDuty = duty;
  g.userData.colFlank = flank;
  g.userData.colFlatHalf = edge - flank;
  return g;
}

// ---------------------------------------------------------------------------
// Reset hammer — pivoted lever whose hardened-steel roller presses against
// a heart cam's flank, camming it to the zero/notch position as it closes.
// ---------------------------------------------------------------------------

// §244 — the reset hammer's dimensions and outline, as ONE source. main.js has
// to solve the head's width against the heart BEFORE it builds the lever, so
// it needs the roller, the bevel and the outline without a mesh; reading them
// here keeps the solve and the cut on the same numbers.
export function hammerLeverDims(width) {
  const hw = width / 2;
  return {
    hw,
    depth: width * 0.6,
    bevel: width * 0.08,   // bevelSize EXPANDS the outline in XY
    rollerR: hw * 0.7,     // roller at (0, length) — plain cylinder, no bevel
    bossR: hw * 1.3,       // pivot boss at the origin
  };
}
// 2D outline (pre-bevel), in the lever's own frame: pivot at the origin, the
// roller's centre at (0, length). The arm tapers from the boss to half its
// width at 0.85·length, then runs to a head whose half-width is `tipHalfW`.
// §244: the head was a flare 1.4·hw wide, wider than the roller it carries,
// and it buried 1.03 in the heart's lobe. Its width is now the caller's
// solve (main.js, HAMMER_TIP_HALF_W).
export function hammerLeverOutline(length, width, tipHalfW) {
  const { hw } = hammerLeverDims(width);
  return [
    [-hw, 0],
    [-hw * 0.5, length * 0.85],
    [-tipHalfW, length],
    [tipHalfW, length],
    [hw * 0.5, length * 0.85],
    [hw, 0],
  ];
}

export function makeHammerLever({ length, width, tipHalfW }) {
  const g = new THREE.Group();
  const { hw, depth, bevel, rollerR, bossR } = hammerLeverDims(width);
  // 2D outline (pre-bevel) — single source of truth for the mesh AND for
  // clearance solvers in main.js (exported via userData below).
  const outline = hammerLeverOutline(length, width, tipHalfW);
  const s = new THREE.Shape();
  outline.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 6,
  });
  geo.translate(0, 0, -depth / 2);
  // §244: named, so EXPECTED_CONTACT_FLOORS can declare the ROLLER as the
  // pair's one contact and hold the arm and boss to the margin.
  const arm = new THREE.Mesh(geo, MATS.steel);
  arm.name = 'resetHammerArm';
  g.add(arm);

  const bossGeo = new THREE.CylinderGeometry(bossR, bossR, depth * 1.4, 16);
  bossGeo.rotateX(Math.PI / 2);
  const boss = new THREE.Mesh(bossGeo, MATS.steel);
  boss.name = 'resetHammerBoss';
  g.add(boss);

  // Hardened roller — sliding cam contact under spring load, not a
  // low-friction pivot jewel, so plain steel rather than ruby.
  const rollerGeo = new THREE.CylinderGeometry(rollerR, rollerR, depth * 1.1, 14);
  rollerGeo.rotateX(Math.PI / 2);
  const roller = new THREE.Mesh(rollerGeo, MATS.steel);
  roller.name = 'resetHammerRoller';
  roller.position.set(0, length, 0);
  g.add(roller);

  g.userData.length = length;
  g.userData.outline = outline;      // pre-bevel 2D profile, local frame
  g.userData.bevel = bevel;          // bevelSize EXPANDS the outline in XY
  g.userData.rollerR = rollerR;      // roller at (0, length) — plain cylinder, no bevel
  g.userData.bossR = bossR;          // pivot boss at the origin
  return g;
}

// ---------------------------------------------------------------------------
// Setting lever — the keyless-works detent. Flat steel plate pivoted at the
// origin: a beak arm (+Y) whose upright pin rides the stem's groove (between
// its two collars), and a tail arm (−Y) carrying a tall post that does the
// ganged work — pressing the hack spring and driving the reset-hammer rod.
// ---------------------------------------------------------------------------

// Tail-post radius — exported so clearance solvers (hack-blade standoff in
// main.js) use the same value the mesh is built with.
export const SETTING_LEVER_POST_R = 0.45;

export function makeSettingLever({ body, thickness, bossR, bossZ, lug, lugZ, pin, post }) {
  // TODO 214 — the plate is CUT from the solve (layout.js SETTING_LEVER_CUT):
  // `body` is its outline in the group's local frame, beak toward +Y and tail
  // toward −Y as before. The plate hugs the base plate's dial face now, so the
  // boss and its screw are on the DIAL side (−z), and the beak reaches the
  // stem's groove as a separate LUG over the groove collars carrying the PIN
  // that bears on collar In.
  const g = new THREE.Group();
  const s = new THREE.Shape();
  body.forEach((p, i) => (i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y)));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.12,
    bevelSize: thickness * 0.12,
    bevelSegments: 1,
    curveSegments: 6,
  });
  geo.translate(0, 0, -thickness / 2);
  const plate = new THREE.Mesh(geo, MATS.steel);
  plate.name = 'settingLeverBody';   // TODO 214: its flank is the yoke tail pin's working face (the Setting lever ⇄ Yoke floors row)
  g.add(plate);

  // Pivot boss + blued screw, under the plate.
  const bossGeo = new THREE.CylinderGeometry(bossR, bossR, bossZ[1] - bossZ[0], 24);
  bossGeo.rotateX(Math.PI / 2);
  const boss = new THREE.Mesh(bossGeo, MATS.steel);
  boss.name = 'settingLeverBoss';
  boss.position.z = (bossZ[0] + bossZ[1]) / 2;
  g.add(boss);
  const screwT = thickness * 0.5;
  const screwGeo = new THREE.CylinderGeometry(bossR * 0.6, bossR * 0.6, screwT, 16);
  screwGeo.rotateX(Math.PI / 2);
  const screw = new THREE.Mesh(screwGeo, MATS.blueSteel);
  screw.name = 'settingLeverScrew';
  screw.position.z = bossZ[0] - screwT / 2 + 0.05;   // seated a 0.05 weld into the boss's dial face
  g.add(screw);

  // The beak LUG — unbevelled, so its underside is the plane the collars are
  // cleared against, exactly.
  const ls = new THREE.Shape();
  lug.forEach((p, i) => (i ? ls.lineTo(p.x, p.y) : ls.moveTo(p.x, p.y)));
  ls.closePath();
  const lugGeo = new THREE.ExtrudeGeometry(ls, { depth: lugZ[1] - lugZ[0], bevelEnabled: false, curveSegments: 6 });
  lugGeo.translate(0, 0, lugZ[0]);
  const lugMesh = new THREE.Mesh(lugGeo, MATS.steel);
  lugMesh.name = 'settingLeverBeak';
  g.add(lugMesh);

  // Beak pin — hangs from the lug down over the stem, bearing on collar In.
  const pinGeo = new THREE.CylinderGeometry(pin.r, pin.r, pin.z1 - pin.z0, pin.segments);
  pinGeo.rotateX(Math.PI / 2);
  const pinMesh = new THREE.Mesh(pinGeo, MATS.steel);
  pinMesh.name = 'settingLeverBeakPin';   // TODO 214: the pull's contact — on groove collar In's face (handoff and floors rows)
  pinMesh.position.set(pin.x, pin.y, (pin.z0 + pin.z1) / 2);
  g.add(pinMesh);

  // Tail post — tall, so it can actuate parts on higher planes.
  const postGeo = new THREE.CylinderGeometry(SETTING_LEVER_POST_R, SETTING_LEVER_POST_R, post.h, 12);
  postGeo.rotateX(Math.PI / 2);
  const postMesh = new THREE.Mesh(postGeo, MATS.steel);
  postMesh.position.set(post.x, post.y, thickness / 2 + post.h / 2);
  g.add(postMesh);

  g.userData.outline = body;
  g.userData.bevel = thickness * 0.12;
  return g;
}

// ---------------------------------------------------------------------------
// Yoke — the clutch lever whose forked end straddles the sliding pinion's
// hub collars and shifts it between the winding and setting meshes. Flat arm
// (+Y from the pivot) passing under the stem; two upright prong pins at the
// tip rise to the hub's level.
// ---------------------------------------------------------------------------

export function makeYoke({ armLen, width, thickness, prongGap = 3.2, prongH = 2.6, prongR = 0.4, prongSegments = 10, tail = null }) {
  const g = new THREE.Group();
  const hw = width / 2;

  // The fork arm, symmetric about local +Y; TODO 214 adds the TAIL — the bell
  // crank's second arm along local ±X from the pivot, its end rounded about the
  // tail pin. `tail.x` is signed (the yoke's handedness is the layout's): the
  // outline is drawn with the tail on +X and mirrored whole when it is on −X,
  // which moves only the tail because the fork arm is symmetric.
  const pts = [[-hw, 0], [-hw * 0.5, armLen * 0.82], [-prongGap / 2 - 0.6, armLen],
    [prongGap / 2 + 0.6, armLen], [hw * 0.5, armLen * 0.82]];
  if (tail) {
    const ax = Math.abs(tail.x), w = tail.halfW;
    pts.push([hw - (hw * 0.5) * (w / (armLen * 0.82)), w], [ax, w]);
    for (let i = 1; i < 12; i++) { const t = Math.PI / 2 - (Math.PI * i) / 12; pts.push([ax + w * Math.cos(t), w * Math.sin(t)]); }
    pts.push([ax, -w], [-hw * 0.5, -w]);
  } else pts.push([hw, 0]);
  const flip = tail && tail.x < 0 ? -1 : 1;
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(flip * x, y) : s.moveTo(flip * x, y)));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.12,
    bevelSize: thickness * 0.12,
    bevelSegments: 1,
    curveSegments: 4,
  });
  geo.translate(0, 0, -thickness / 2);
  const body = new THREE.Mesh(geo, MATS.steel);
  body.name = 'yokeBody';   // TODO 223 named it to waive its burial in the minute wheel; TODO 214's re-lay retired the waiver
  g.add(body);

  const bossGeo = new THREE.CylinderGeometry(hw * 1.3, hw * 1.3, thickness * 1.5, 14);
  bossGeo.rotateX(Math.PI / 2);
  const boss = new THREE.Mesh(bossGeo, MATS.steel);
  boss.name = 'yokeBoss';
  g.add(boss);

  const prongGeo = new THREE.CylinderGeometry(prongR, prongR, prongH, prongSegments);   // TODO 211: the polygon layout.js solves the fork's bearing against
  prongGeo.rotateX(Math.PI / 2);
  // prongGap 0 asks for a SINGLE pin — the groove-and-pin fork real yokes
  // ride a sliding pinion's neck with (two coincident posts would be one
  // part drawn twice).
  for (const px of prongGap === 0 ? [0] : [-prongGap / 2, prongGap / 2]) {
    const prong = new THREE.Mesh(prongGeo, MATS.steel);
    prong.name = 'yokeProng'; // TODO 50: the clutch's floors row names the prong⇄collar ride
    prong.position.set(px, armLen, thickness / 2 + prongH / 2);
    g.add(prong);
  }

  if (tail) {
    const tGeo = new THREE.CylinderGeometry(tail.pinR, tail.pinR, tail.pinH, tail.pinSegments);
    tGeo.rotateX(Math.PI / 2);
    const tPin = new THREE.Mesh(tGeo, MATS.steel);
    tPin.name = 'yokeTailPin';   // TODO 214: bears on the setting lever's flank — the yoke's driver
    tPin.position.set(tail.x, 0, thickness / 2 + tail.pinH / 2);
    g.add(tPin);
  }
  g.userData.armLen = armLen;
  return g;
}

// ---------------------------------------------------------------------------
// Hack pad proportion — shared by the stop work's ruby pad in main.js (the
// pad's flared cap: top radius over its post radius). The old blade-and-
// ramp-collar hacking builders that lived here are gone with that design;
// the stop crank is assembled from primitives at its solve site in main.js.
// ---------------------------------------------------------------------------
export const HACK_RUBY_FLARE = 1.15;  // ruby cap's top radius over the post radius

// ---------------------------------------------------------------------------

// An oscillator's spring has ONE moving end: the collet turns with the
// staff; the outer terminal is pinned to the balance cock through its stud
// and does not move. So winding is a change of GEOMETRY (the coils bunch
// and spread as the inner boundary rotates), not a rigid rotation of the
// whole spiral — which is what this used to be: the entire group, stud
// included, turned with the balance, meaning the spring never actually
// stored anything (TODO item 4). The spiral is now precomputed as wind
// keyframes: frame k is the Archimedean spiral whose inner end is rotated
// by θ_k with the outer end FIXED at its stud angle; tick() swaps frames
// via userData.setWind(θ). The stud itself is gone from this group — it
// belongs to the COCK (main.js builds it there); userData tells the
// caller where the terminal ends so stud and curb pins can meet it.
// TODO 25 tier two — the spiral's DEVELOPED LENGTH as a pure function of its
// plan, exported so the RATE SOLVE can ask how long the spring will be before
// the spring exists. Length depends only on the coil plan (radii and turns),
// never on the ribbon's section, so there is no circularity: main.js solves
// the section from this length, then builds. Same sampling as the builder
// below — one formula, one answer, no drift between the solve and the metal.
export function hairspringSegs(coils) { return Math.max(coils * 48, 96); }
// §218 — THE REST SPIRAL as one function: the polyline the tube is swept
// along at θ = 0, its two end tangents from the closed form (the CLAMPS the
// elastica below holds), and the developed length summed over that very
// polyline. One sampling, one answer — hairspringDevLen, the rate solve and
// the metal all read this.
// §218 tier two — THE OVERCOIL, Phillips's way. `plan.overcoil = { turns,
// raise, kneeR, studR }` continues the ribbon past the spiral's outer end: a
// KNEE (an S of two arcs of radius kneeR in the vertical plane, climbing
// `raise` over its run) into a second plane, then a TERMINAL of `turns` of the
// outer radius in length, whose curvature varies along its own arc as
// κ(s) = a0 + a1·s + a2·s². The three coefficients are SOLVED against three
// conditions: the centroid of the whole flexing centreline on the balance axis
// (Phillips, twice — x and y) and the far end at `studR` (TODO 147).
//
// Why the centroid, in one line: under a pure moment every element ds turns
// the rest of the ribbon by Δκ·ds about itself, so the inner end's
// translation is Δκ·L·ẑ×(r_B − c) with c the centroid; the rigid collet's
// own rotation moves that end by Δκ·L·ẑ×r_B; the two coincide — the spring
// develops CONCENTRICALLY and the stud exerts no force — iff c = 0. That is
// Phillips's first condition (Mémoire sur le spiral réglant, 1861), derived
// rather than quoted, and it is two scalar equations for two curvatures.
// The elastica below then VERIFIES it: the clamp stiffening reads 1.000000
// and the small-θ stud reaction vanishes. Second order in θ survives —
// Phillips's theorem is a small-amplitude statement — and is REPORTED.
//
// WHY THE CURVATURE VARIES, and why the stud is a CONDITION (TODO 147). The
// terminal was first cut as two constant-curvature arcs of half the length
// each — two unknowns, both consumed by Phillips's two equations, which left
// the end radius an OUTPUT nobody constrained. It came out at 9.72 against an
// outer coil of 7.92: a Breguet terminal that ends OUTSIDE the spring it rises
// over, and outside the balance's own swept circle (rim 9.0, screw tips 9.3),
// with the cock's stud carrier cantilevering out past the timing screws to
// meet it. That is the whole benefit the raise is paid for, not collected.
// Measured before rewriting it: the two-arc family cannot be made to land
// inboard. Its endR has a FOLD — sweeping the terminal's length across the
// whole window it solves in (0.55–0.90 turns) holds the stud at 1.22–1.41·R
// with a minimum of 1.22, and an 8×8 seed scan at the shipped proportion finds
// exactly one root whose curvatures a ribbon could take. Every inward-ending
// root needs ρ → 0, a kink. So the fix is a third degree of freedom in the
// SHAPE, not a better seed: κ linear-plus-quadratic in arc length, which is
// what a drawn Phillips terminal is anyway. Three quarters of a turn stays the
// classical proportion and the LENGTH stays declared, so the developed length
// — and with it the section the rate was solved from — does not move at all.
// At studR = outerR − one coil pitch the solve converges in six iterations
// from the seed below to ρ 5.71 → 5.94 along the terminal, a bend an order
// slacker than the collet the knee is already formed round.
// `tools/probe-218-breathing.mjs` re-runs the sweep.
const _restCache = new WeakMap();
export function hairspringRest(plan) {
  const cached = _restCache.get(plan);
  if (cached) return cached;
  const { innerR, outerR, coils = 12, overcoil = null } = plan;
  const segs = hairspringSegs(coils), S0 = coils * Math.PI * 2, dR = outerR - innerR;
  const tangent = (t) => {
    const a = t * S0, r = innerR + t * dR;
    return Math.atan2(dR * Math.sin(a) + r * S0 * Math.cos(a), dR * Math.cos(a) - r * S0 * Math.sin(a));
  };
  const build = (a0, a1, a2) => {
    const pts = [], zs = [];
    let len = 0, len3d = 0;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, a = t * S0, r = innerR + t * dR;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]); zs.push(0);
      if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
    len3d = len;
    const out = { pts, zs, phiC0: tangent(0), phiCN: tangent(1), len, len3d, segs, S0, spiralEnd: segs, kneeStart: segs, termStart: segs };
    if (!overcoil) return out;
    const { turns, raise, kneeR, studR } = overcoil;
    let phi = tangent(1);
    const ds = Math.hypot(pts[segs][0] - pts[segs - 1][0], pts[segs][1] - pts[segs - 1][1]);
    let x = pts[segs][0], y = pts[segs][1];
    // the knee: rise = 2·kneeR·(1 − cos β), run = 2·kneeR·sin β. The S is a
    // bend in the VERTICAL plane, so in PLAN the ribbon keeps turning — it
    // carries the terminal's own starting curvature a0 through the knee
    // (TODO 148), which makes the plan curvature ONE continuous law from the
    // spiral's end to the stud with the z-climb superimposed over the knee's
    // share of it. Running the knee straight instead cost 15° of outward
    // heading, and unwinding that was the terminal's whole outward bulge.
    const beta = Math.acos(1 - raise / (2 * kneeR)), run = 2 * kneeR * Math.sin(beta);
    const nK = Math.max(4, Math.round(run / ds)), dsK = run / nK;
    for (let i = 1; i <= nK; i++) {
      const sArc = (i / nK) * 2 * beta;
      const z = sArc <= beta ? kneeR * (1 - Math.cos(sArc)) : raise - kneeR * (1 - Math.cos(2 * beta - sArc));
      phi += a0 * dsK / 2; x += dsK * Math.cos(phi); y += dsK * Math.sin(phi); phi += a0 * dsK / 2;
      pts.push([x, y]); zs.push(z);
      len += dsK; len3d += Math.hypot(dsK, z - zs[zs.length - 2]);
    }
    out.termStart = pts.length - 1;
    const lt = turns * 2 * Math.PI * outerR;
    const nT = Math.max(16, 2 * Math.round(lt / 2 / ds)), dsT = lt / nT;
    let kAbsMax = 0, termMaxR = 0;
    for (let i = 1; i <= nT; i++) {
      // κ at the segment's MIDPOINT (midpoint rule), so the discrete curve is
      // second-order in dsT and the solve below sees a smooth residual.
      const s = (i - 0.5) * dsT, k = a0 + a1 * s + a2 * s * s;
      kAbsMax = Math.max(kAbsMax, Math.abs(k));
      phi += k * dsT / 2; x += dsT * Math.cos(phi); y += dsT * Math.sin(phi); phi += k * dsT / 2;
      pts.push([x, y]); zs.push(raise);
      len += dsT; len3d += dsT;
      termMaxR = Math.max(termMaxR, Math.hypot(x, y));
    }
    out.len = len; out.len3d = len3d; out.phiCN = phi;
    out.endR = Math.hypot(x, y); out.endA = Math.atan2(y, x);
    out.overcoil = { turns, raise, kneeR, studR, beta, run, lt, a0, a1, a2,
      rhoStart: 1 / a0, rhoEnd: 1 / (a0 + a1 * lt + a2 * lt * lt),
      rhoMin: 1 / kAbsMax, termMaxR,
      // TODO 148 — where the knee hands the ribbon over. A knee that runs
      // straight leaves this well outside the outer coil and pointed outward;
      // both are what the terminal then has to spend its first third undoing.
      kneeExitR: Math.hypot(pts[out.termStart][0], pts[out.termStart][1]) };
    return out;
  };
  let rest;
  if (!overcoil) rest = build(0, 0, 0);
  else {
    // Newton on (a0, a1, a2) against THREE conditions: centroid x, centroid y
    // (Phillips, above) and the terminal's end radius (the stud, TODO 147).
    // Finite-difference Jacobian, damped — the family's far field carries no
    // root, so a full step that does not reduce the residual is halved.
    const { studR } = overcoil;
    const cen = (pts) => {
      let L = 0, cx = 0, cy = 0;
      for (let i = 1; i < pts.length; i++) {
        const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        L += l; cx += l * (pts[i][0] + pts[i - 1][0]) / 2; cy += l * (pts[i][1] + pts[i - 1][1]) / 2;
      }
      return [cx / L, cy / L];
    };
    const resid = (v) => { const b = build(v[0], v[1], v[2]); const c = cen(b.pts); return [c[0], c[1], b.endR - studR]; };
    const nrm = (F) => Math.max(Math.abs(F[0]), Math.abs(F[1]), Math.abs(F[2]));
    // 3×3 solve of J·dv = −F, Gauss–Jordan with partial pivoting. The columns
    // differ by four orders (a2 scales as s²), so pivot rather than Cramer.
    const lin = (J, F) => {
      const A = J.map((r, i) => [...r, -F[i]]);
      for (let c = 0; c < 3; c++) {
        let p = c;
        for (let r = c + 1; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
        [A[c], A[p]] = [A[p], A[c]];
        if (!(Math.abs(A[c][c]) > 0)) return null;
        for (let r = 0; r < 3; r++) {
          if (r === c) continue;
          const f = A[r][c] / A[c][c];
          for (let k = c; k < 4; k++) A[r][k] -= f * A[c][k];
        }
      }
      return [A[0][3] / A[0][0], A[1][3] / A[1][1], A[2][3] / A[2][2]];
    };
    // SEED: continue the spiral's own end curvature straight through (a1 = a2
    // = 0). The terminal is a curve the outer coil grows into, not a new one,
    // so the curve that jumps nothing is where the search starts.
    let v = [1 / outerR, 0, 0], it = 0, res = Infinity;
    for (it = 0; it < 40; it++) {
      const F = resid(v); res = nrm(F);
      if (res < 1e-10) break;
      const h = 1e-8, J = [[], [], []];
      for (let j = 0; j < 3; j++) {
        const w = v.slice(); w[j] += h; const Fj = resid(w);
        for (let i = 0; i < 3; i++) J[i][j] = (Fj[i] - F[i]) / h;
      }
      const dv = lin(J, F);
      if (!dv) break;
      let lam = 1, ok = false;
      for (let t = 0; t < 40; t++) {
        const w = [v[0] + lam * dv[0], v[1] + lam * dv[1], v[2] + lam * dv[2]];
        if (w.every(Number.isFinite) && nrm(resid(w)) < res) { v = w; ok = true; break; }
        lam /= 2;
      }
      if (!ok) break;
    }
    rest = build(v[0], v[1], v[2]);
    const F = [...cen(rest.pts), rest.endR - studR];
    res = nrm(F);
    rest.overcoil.centroidResidual = Math.hypot(F[0], F[1]);
    rest.overcoil.studResidual = Math.abs(F[2]);
    rest.overcoil.iters = it;
    rest.overcoil.converged = res < 1e-10;
  }
  _restCache.set(plan, rest);
  return rest;
}
export function hairspringDevLen(plan) { return hairspringRest(plan).len; }

// §218 — THE CLAMPED–CLAMPED PLANAR ELASTICA. What the ribbon does between a
// collet that turns with the staff and a stud that does not.
//
// The law this replaces redistributed AZIMUTH between the two ends with every
// coil held at its rest RADIUS, so no coil ever tightened and the ribbon's
// length moved instead (±1.59% at ±1 rad on this very polyline) — a ribbon
// in bending keeps its length and changes CURVATURE, which is what the
// mainspring's frames have honoured since TODO 27 and this spring had not.
//
// The ribbon is N segments of FIXED length (the rest polyline's own ℓⱼ —
// inextensible by construction, so constant length is structural, never a
// tolerance) with the N segment tangents φⱼ as unknowns. Bending energy, EI
// scaled out (EI = 1 here; the caller multiplies back in SI, which is what
// makes the small-θ stiffness RATIO below a pure function of the plan):
//   E = ½·Σⱼ₌₀..N wⱼ·eⱼ²,   eⱼ = (turn between tangent j and j+1) − (its rest turn)
// with wⱼ = 1/dsⱼ, dsⱼ the half-segments either side of vertex j; the two
// CLAMPS enter as the end terms — e₀ against the collet's tangent (turned by
// θ), e_N against the stud's — with half-segment weights, so Σ dsⱼ = L exactly
// and a pure moment gives k = 1/L to the last digit rather than to 1/N.
// Constraint: the outer end lands ON the stud, c(φ) = p₀(θ) + Σ ℓⱼ·e(φⱼ) − p_N = 0.
// KKT, Newton, warm-started frame to frame; the Hessian is tridiagonal plus
// the constraint's diagonal, so each iteration is three Thomas solves and a
// 2×2. The position multipliers λ ARE the force the stud exerts, equal and
// opposite to the lateral load on the balance PIVOTS — the flat spiral's
// known vice, and tier two's input. The collet moment is the total
// derivative dE*/dθ: −w₀e₀ from the clamp term, plus λ·dp₀/dθ from the collet
// carrying the constraint round with it.
//
// Sign: θ > 0 turns the collet the way the spiral WINDS OUT (angle grows with
// t), so the ribbon's total turning falls, curvature drops and the coils
// DILATE; θ < 0 tightens them. Both are visited every swing.
export function spiralElastica(rest) {
  const { pts, phiC0, phiCN } = rest;
  const N = pts.length - 1;
  const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
  const ell = new Float64Array(N + 1), phi0 = new Float64Array(N + 1);
  let L = 0;
  for (let j = 1; j <= N; j++) {
    const dx = pts[j][0] - pts[j - 1][0], dy = pts[j][1] - pts[j - 1][1];
    ell[j] = Math.hypot(dx, dy); L += ell[j];
    const a = Math.atan2(dy, dx);
    phi0[j] = j === 1 ? a : phi0[j - 1] + wrap(a - phi0[j - 1]);   // unwrapped
  }
  const c0 = phi0[1] + wrap(phiC0 - phi0[1]);
  const cN = phi0[N] + wrap(phiCN - phi0[N]);
  const w = new Float64Array(N + 1), d0 = new Float64Array(N + 1);
  w[0] = 2 / ell[1]; d0[0] = phi0[1] - c0;
  for (let j = 1; j < N; j++) { w[j] = 2 / (ell[j] + ell[j + 1]); d0[j] = phi0[j + 1] - phi0[j]; }
  w[N] = 2 / ell[N]; d0[N] = cN - phi0[N];
  const p0 = pts[0], pN = pts[N];
  const thomas = (diag, off, b) => {
    const cp = new Float64Array(N + 1), dp = new Float64Array(N + 1), x = new Float64Array(N + 1);
    cp[1] = off[1] / diag[1]; dp[1] = b[1] / diag[1];
    for (let j = 2; j <= N; j++) {
      const m = diag[j] - off[j - 1] * cp[j - 1];
      cp[j] = off[j] / m; dp[j] = (b[j] - off[j - 1] * dp[j - 1]) / m;
    }
    x[N] = dp[N];
    for (let j = N - 1; j >= 1; j--) x[j] = dp[j] - cp[j] * x[j + 1];
    return x;
  };
  // target: where the outer end must land. The stud by default; the CONTROL
  // passes the free spring's own landing (freeLanding), on which the
  // constraint does no work and λ must come back zero.
  const solve = (theta, warm = null, target = pN) => {
    const phi = warm ? Float64Array.from(warm.phi) : Float64Array.from(phi0);
    let lx = warm ? warm.lam[0] : 0, ly = warm ? warm.lam[1] : 0;
    const cc0 = c0 + theta;
    const px0 = Math.cos(theta) * p0[0] - Math.sin(theta) * p0[1];
    const py0 = Math.sin(theta) * p0[0] + Math.cos(theta) * p0[1];
    const e = new Float64Array(N + 1), r1 = new Float64Array(N + 1);
    const diag = new Float64Array(N + 1), off = new Float64Array(N + 1);
    const Jx = new Float64Array(N + 1), Jy = new Float64Array(N + 1);
    let iters = 0, res = Infinity;
    for (iters = 0; iters < 60; iters++) {
      e[0] = phi[1] - cc0 - d0[0];
      for (let j = 1; j < N; j++) e[j] = phi[j + 1] - phi[j] - d0[j];
      e[N] = cN - phi[N] - d0[N];
      let cx = px0 - target[0], cy = py0 - target[1];
      for (let j = 1; j <= N; j++) {
        const s = Math.sin(phi[j]), c = Math.cos(phi[j]);
        Jx[j] = -ell[j] * s; Jy[j] = ell[j] * c;
        cx += ell[j] * c; cy += ell[j] * s;
        r1[j] = (w[j - 1] * e[j - 1] - w[j] * e[j]) + lx * Jx[j] + ly * Jy[j];
        diag[j] = w[j - 1] + w[j] - ell[j] * (lx * c + ly * s);
        off[j] = -w[j];
      }
      res = Math.max(Math.abs(cx), Math.abs(cy));
      for (let j = 1; j <= N; j++) res = Math.max(res, Math.abs(r1[j]));
      if (res < 1e-11) break;
      const u = thomas(diag, off, r1), vx = thomas(diag, off, Jx), vy = thomas(diag, off, Jy);
      let a11 = 0, a12 = 0, a21 = 0, a22 = 0, bx = cx, by = cy;
      for (let j = 1; j <= N; j++) {
        a11 += Jx[j] * vx[j]; a12 += Jx[j] * vy[j]; a21 += Jy[j] * vx[j]; a22 += Jy[j] * vy[j];
        bx -= Jx[j] * u[j]; by -= Jy[j] * u[j];
      }
      const det = a11 * a22 - a12 * a21;
      const dlx = (bx * a22 - a12 * by) / det, dly = (a11 * by - a21 * bx) / det;
      let step = 1;   // cap any tangent step at half a radian — a guard, not a tuning
      for (let j = 1; j <= N; j++) step = Math.min(step, 0.5 / Math.max(Math.abs(-u[j] - vx[j] * dlx - vy[j] * dly), 1e-30));
      for (let j = 1; j <= N; j++) phi[j] += step * (-u[j] - vx[j] * dlx - vy[j] * dly);
      lx += step * dlx; ly += step * dly;
    }
    const out = new Array(N + 1);
    out[0] = [px0, py0];
    let x = px0, y = py0, energy = 0, dkMax = 0;
    for (let j = 0; j <= N; j++) { energy += 0.5 * w[j] * e[j] * e[j]; dkMax = Math.max(dkMax, Math.abs(e[j] * w[j])); }
    for (let j = 1; j <= N; j++) { x += ell[j] * Math.cos(phi[j]); y += ell[j] * Math.sin(phi[j]); out[j] = [x, y]; }
    const torque = -w[0] * e[0] + lx * (-py0) + ly * px0;
    return { theta, pts: out, phi, lam: [lx, ly], energy, torque, dkMax, iters, res, converged: res < 1e-11 };
  };
  // The FREE spring's landing at θ — uniform curvature change −θ/L, λ ≡ 0.
  const freeLanding = (theta) => {
    const dk = -theta / L;
    let ph = c0 + theta + d0[0] + dk / w[0];
    let x = Math.cos(theta) * p0[0] - Math.sin(theta) * p0[1], y = Math.sin(theta) * p0[0] + Math.cos(theta) * p0[1];
    for (let j = 1; j <= N; j++) {
      if (j > 1) ph += d0[j - 1] + dk / w[j - 1];
      x += ell[j] * Math.cos(ph); y += ell[j] * Math.sin(ph);
    }
    return [x, y];
  };
  return { N, L, solve, freeLanding };
}

// §218 — the CLAMP STIFFENING, a pure function of the plan. The rate solve
// fits the section to k = I·ω² assuming k = EI/L, which is the PURE-bending
// stiffness; the spring as clamped is stiffer, because the stud's reaction
// costs strain energy the moment alone would not. The ratio τ·L/θ at small θ
// is section-free (EI scales out of the solve), so the solve can ask for it
// before the spring exists — the same no-circularity that lets it ask for L.
// Measured: 1.0026 at the shipped 10 coils (inside the oscillator's 0.5% and
// so invisible until now), 1.0072 at 6.
export const HAIRSPRING_RATIO_THETA = 0.05;   // rad — the smallest frame step; the linear regime
export function hairspringClampRatio(plan) {
  const el = spiralElastica(hairspringRest(plan));
  const a = el.solve(HAIRSPRING_RATIO_THETA), b = el.solve(-HAIRSPRING_RATIO_THETA);
  return { ratio: ((a.torque - b.torque) / (2 * HAIRSPRING_RATIO_THETA)) * el.L, converged: a.converged && b.converged };
}

// §221 — PHILLIPS'S CLAIM, read as an ORDER. The stud's reaction λ(θ) splits
// into an odd part (reverses with the swing) and an even part. The theorem
// says a terminal with its centroid on the axis cancels the FIRST-order term,
// and an odd function carries only odd powers, so the odd part's order is 1
// (not cancelled) or at least 3 (cancelled) — nothing in between. Reading it
// between the frame step h and h/5 (log₅ of the fall) classifies with 2 as the
// boundary, no tolerance chosen: measured, a flat spiral reads 1.00 and the
// shipped overcoil 3.00. (§218's gate held the PEAK force at the performed
// swing under a tenth of a flat spring's — a figure set at a 45° drawn swing
// with no derivation; at the physical swing it is a report.)
export function hairspringReactionOrder(plan) {
  const el = spiralElastica(hairspringRest(plan));
  const odd = (h) => {
    const a = el.solve(h), b = el.solve(-h);
    return { v: Math.hypot((a.lam[0] - b.lam[0]) / 2, (a.lam[1] - b.lam[1]) / 2), converged: a.converged && b.converged };
  };
  const h = HAIRSPRING_RATIO_THETA, o1 = odd(h), o2 = odd(h / 5);
  return { order: Math.log(o1.v / o2.v) / Math.log(5), oddAtStep: o1.v, converged: o1.converged && o2.converged };
}

// §83 — ONE writer for the schematic's spiral line, shared by both morphing
// springs (this one and makeBarrel's ribbon). The line's position buffer is
// allocated from a frame's polyline and every frame of a given spring has the
// same point count — the sampling is a property of the plan, not of the wind
// state — so a swap is a rewrite in place: no reallocation, and no bounding
// sphere left describing the frame before. A spring with no line attached (a
// caller that draws nothing) is the silent no-op rather than a branch at each
// call site.
export function writeSpiralLine(line, pts) {
  if (!line || !pts) return;
  const pos = line.geometry.attributes.position;
  for (let j = 0; j < pts.length; j++) pos.setXYZ(j, pts[j][0], pts[j][1], 0);
  pos.needsUpdate = true;
  line.geometry.computeBoundingSphere();
}

// §266 — in steps, as makeGenevaFingerSteps is: the coil-gap scan below is an
// O(n²) pass per wind frame (~0.23 s over the frames and report rows on the
// SwiftShader container, ~5 ms a row), and the 41 elastica solves before it
// held the first step ~0.35 s, so the builder yields before each solve and
// each row and changes nothing else; makeHairspring drains it in one go.
export function makeHairspring(plan) { return drainSteps(makeHairspringSteps(plan)); }
export function* makeHairspringSteps(plan) {
  const { innerR, outerR, coils = 12, height, overcoil = null,
          windFrames = 41, windMaxRad = 1.0, reportMaxRad = windMaxRad,
          ribbonR: ribbonROverride = null } = plan;
  const g = new THREE.Group();
  // TODO 25 tier two: the section is SOLVED BY THE CALLER from the balance it
  // must beat with (main.js owns the physics, this file owns the metal). The
  // legibility rule below survives only as the fallback for callers that have
  // no rate to hit — test-geometry.html's part smoke test being the one.
  const ribbonR = ribbonROverride ?? Math.max(((outerR - innerR) / coils) * 0.12, 0.05);
  const rest = hairspringRest(plan);   // the plan object is the cache key — one solve for the rate, the ratio and the metal
  const { segs, S0 } = rest;   // S0: unwound span; the spiral's outer end angle ≡ S0

  // TODO 25 tier one: the DEVELOPED LENGTH of the as-built (θ = 0) spiral,
  // summed over the same polyline the tube is swept along — one sampling,
  // one answer (hairspringRest is that sampling). Since §218 every frame has
  // this length by CONSTRUCTION (the elastica's segments are inextensible),
  // so the rate is computed from the same quantity of steel the metal wears
  // in every frame, not only the middle one.
  const restDevLen = rest.len;
  // §83 — the frames' own POLYLINES, kept alongside the tubes. The schematic
  // draws this spring from `spiralFrames` (see writeSpiralLine), and the only
  // honest source for "the shape it is wearing right now" is the very sampling
  // the tube for that frame was swept along. Both come from one solve below,
  // which is what keeps index k aligned.
  const framePolys = [];
  // §218 — the SOLVE. Frame k is the clamped–clamped elastica at
  // θ_k = −windMaxRad + k·2·windMaxRad/(windFrames−1), warm-started outward
  // from the rest frame in both directions (the rest frame IS the rest
  // polyline: zero residual, zero λ, bit-identical). Beyond the frames the
  // scalars alone are continued to `reportMaxRad` (the physical amplitude
  // the mesh does not perform) at a coarser step — a law that only holds at
  // small angles is the linearisation this replaces.
  const el = spiralElastica(rest);
  const dTheta = (2 * windMaxRad) / (windFrames - 1);
  const REST_FRAME = (windFrames - 1) >> 1;   // θ = 0 exactly — windFrames is ODD
  const solved = new Array(windFrames);
  solved[REST_FRAME] = el.solve(0);
  for (let k = REST_FRAME + 1; k < windFrames; k++) { yield; solved[k] = el.solve(-windMaxRad + k * dTheta, solved[k - 1]); }
  for (let k = REST_FRAME - 1; k >= 0; k--) { yield; solved[k] = el.solve(-windMaxRad + k * dTheta, solved[k + 1]); }
  const segsPerTurn = segs / coils;
  const scalars = (sol) => {
    // coil gap: the nearest two centreline points at least half a turn apart
    // — the self-contact no pair sweep can see, measured here (CLAUDE.md's
    // residue rule); the ribbon's own diameter is subtracted by the caller.
    const half = Math.floor(segsPerTurn / 2);
    let gap = Infinity, skip = Infinity, len = 0, shift = 0, cx = 0, cy = 0;
    const P = sol.pts;
    const Z = rest.zs;   // §218 tier two — the overcoil's plane: a coil under it is separated in z, and the gap is measured in 3D
    for (let i = 0; i < P.length; i++) {
      if (i) {
        const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
        len += l; cx += l * (P[i][0] + P[i - 1][0]) / 2; cy += l * (P[i][1] + P[i - 1][1]) / 2;
      }
      shift = Math.max(shift, Math.abs(Math.hypot(P[i][0], P[i][1]) - Math.hypot(rest.pts[i][0], rest.pts[i][1])));
      // A pair whose plan leg alone stands past the gap cannot lower it: a
      // distance is never under its largest leg, and `skip` sits 1e-12
      // (relative) beyond the gap, a thousand times what Math.hypot's few
      // ulps of rounding could take back. So the pair is passed over
      // unmeasured and the min is the same number.
      const xi = P[i][0], yi = P[i][1], zi = Z[i];
      for (let j = i + half; j < P.length; j++) {
        const ex = Math.abs(xi - P[j][0]), ey = Math.abs(yi - P[j][1]);
        if (ex > skip || ey > skip) continue;
        const d = Math.hypot(xi - P[j][0], yi - P[j][1], zi - Z[j]);
        if (d < gap) { gap = d; skip = gap * (1 + 1e-12); }
      }
    }
    // §246 tier two — the frame's length-weighted CENTROID (plan frame, model
    // units): in a hanging position the spring's own weight acts through it,
    // and the driven balance reads its motion off these rows rather than off a
    // second solve (probe-246-positional-rate takes the same sum).
    return { theta: sol.theta, torque: sol.torque, lam: Math.hypot(sol.lam[0], sol.lam[1]), energy: sol.energy,
             dkMax: sol.dkMax, gap, len, radialShift: shift, cx: cx / len, cy: cy / len, iters: sol.iters, converged: sol.converged };
  };
  const frameRows = [];
  for (const sol of solved) { yield; frameRows.push(scalars(sol)); }
  const reportRows = [];
  {
    const step = 2 * dTheta;
    let up = solved[windFrames - 1], dn = solved[0];
    for (let th = windMaxRad + step; th <= reportMaxRad + 1e-9; th += step) { yield; up = el.solve(th, up); reportRows.push(scalars(up)); }
    for (let th = -windMaxRad - step; th >= -reportMaxRad - 1e-9; th -= step) { yield; dn = el.solve(th, dn); reportRows.push(scalars(dn)); }
  }
  // THE CONTROL: solved against the free spring's own landing, the constraint
  // does no work and λ must come back zero — at the frame edge and at the
  // report edge, both signs. A pivot force the solver invents would show here.
  const control = [];
  for (const th of [windMaxRad, -windMaxRad, reportMaxRad, -reportMaxRad]) {
    yield;   // §266 — each control is a cold solve (no warm start), the costliest step here
    const s = el.solve(th, null, el.freeLanding(th));
    control.push({ theta: th, lam: Math.hypot(s.lam[0], s.lam[1]), kOverPure: (s.torque / th) * el.L, converged: s.converged });
  }
  const ratioAt = (th) => { const s = solved[Math.round((th + windMaxRad) / dTheta)]; return s.torque / th; };
  const clampRatio = ((ratioAt(HAIRSPRING_RATIO_THETA) + ratioAt(-HAIRSPRING_RATIO_THETA)) / 2) * el.L;

  // §218 tier two — the path carries the overcoil's z profile. The tube is
  // stood on edge by scale.z below, which scales the PATH's z as well, so the
  // profile goes in pre-divided and the scaled mesh lands the true raise.
  const standZ = Math.max(height / (ribbonR * 2), 1);
  const frames = [];
  for (let k = 0; k < windFrames; k++) {
    yield;
    const pts = solved[k].pts.map((p, i) => new THREE.Vector3(p[0], p[1], rest.zs[i] / standZ));
    framePolys.push(solved[k].pts.map((p) => [p[0], p[1]]));
    frames.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), rest.pts.length - 1, ribbonR, 4, false));
  }
  const tube = new THREE.Mesh(frames[REST_FRAME], MATS.blueSteel);
  tube.scale.z = standZ; // stand the ribbon on edge
  g.add(tube);
  let curFrame = REST_FRAME, curWind = 0;
  // §109 — the solved shapes either side of the wind last set and how far it stands between them, for the live view's
  // mix (draw-spring.js). `position` is in frames.
  g.userData.windAt = () => {
    const position = ((curWind + windMaxRad) / (2 * windMaxRad)) * (windFrames - 1);
    const k = Math.min(Math.floor(position), windFrames - 2);
    return { tube, position, w: position - k, a: frames[k], b: frames[k + 1], polyA: framePolys[k], polyB: framePolys[k + 1] };
  };
  g.userData.setWind = (theta) => {
    const t = Math.max(-windMaxRad, Math.min(windMaxRad, theta));
    curWind = t;
    const k = Math.round(((t + windMaxRad) / (2 * windMaxRad)) * (windFrames - 1));
    if (k === curFrame) return;
    curFrame = k;
    tube.geometry = frames[k];
    // §83: the drawn line rides the swap with the metal. The index is published
    // rather than only consumed, so a consumer that attaches AFTER boot still
    // draws the frame the spring is actually wearing.
    g.userData.spiralFrame = k;
    writeSpiralLine(g.userData.spiralLine, framePolys[k]);
  };

  // Collet at center (turns with the staff; a cylinder, so no visual spin).
  const colletGeo = new THREE.CylinderGeometry(innerR, innerR, height * 1.1, 20);
  colletGeo.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(colletGeo, MATS.steel));

  if (!overcoil) {
    // Raised terminal end-curve from the fixed outer coil end up toward the
    // stud (which the cock provides). This part never moves. (The FLAT
    // spring's dress — the movement's spring carries an overcoil since §218
    // tier two, and its terminal is the flexing ribbon itself.)
    const termPts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const a = S0 + t * 0.9;
      const r = outerR + t * ribbonR * 3;
      termPts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, height * 0.55 * t));
    }
    const termGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(termPts), 24, ribbonR, 4, false);
    g.add(new THREE.Mesh(termGeo, MATS.blueSteel));
  }

  g.userData.r = outerR;
  g.userData.ribbonR = ribbonR;
  // §78 part two — THE SPIRAL'S PLAN, exported so the schematic can quote it.
  // The tier used to draw this group's userData.r as a pitch circle plus a
  // spoke, which states that the oscillator's restoring element is a ROTOR of
  // radius outerR. It is a flat spiral, and its content is the three numbers
  // below — the same three TODO 25's solve turns on. Exported in the
  // ArchimedeanSpiral parametrisation the tube above is swept along at θ = 0
  // (r linear in t, angle t·coils·2π), so one polyline serves the glyph and
  // the geometry cannot drift from it.
  g.userData.spiral = { innerR, outerR, coils };
  // §83 — ...and the WIND STATES, so the glyph BREATHES. §78 shipped this
  // spring's line as a static quote of the plan above and declared the residue
  // in writing: "the glyph is drawn at REST; the breathing swaps a precomputed
  // geometry frame rather than posing a group, so the proxy cannot ride it for
  // free." The mainspring closed exactly that residue in the same section by
  // publishing its frames and writing the line on each swap; this is the same
  // close for the oscillator, which is the one spring a viewer watches move.
  // The plan stays the REST spiral (the three numbers TODO 25's rate solve
  // turns on); `spiralFrames` is what the metal is actually wearing.
  g.userData.spiralFrames = framePolys;
  // §246 tier two — and each frame point's RAISE above mid-plane (the
  // overcoil's z profile, 0 on the flat spiral): one array, since every frame
  // is one length of steel on the same profile. The stud seat's solve reads it
  // to keep only the metal that shares a band with the wheel it is clearing.
  g.userData.spiralZs = rest.zs.slice();
  g.userData.spiralFrame = REST_FRAME;
  // §218 — what the solve measured, in MODEL units with EI = 1: the caller
  // (main.js, which owns the physics) multiplies EI back in and converts.
  // `frames` are the worn states, `report` the continuation to reportMaxRad,
  // `control` the free-landing solves, `clampRatio` the small-θ stiffening
  // (the builder's own reading; main.js asserts it against the plan-level
  // hairspringClampRatio the section was solved with — one law, two paths).
  g.userData.elastica = { frames: frameRows, report: reportRows, control, clampRatio, dTheta, windMaxRad, reportMaxRad, N: el.N, L: el.L };
  // TODO 25 tier one — the SECTION AS CUT, not as imagined. TubeGeometry with
  // radialSegments 4 cuts a RHOMBUS, not a rectangle: the 4-gon's diagonals
  // ride the Frenet frame's normal (radial — the bending direction) and
  // binormal (axial), so the half-diagonals are ribbonR and, after the
  // scale.z above stands the ribbon on edge, max(height/2, ribbonR) — the
  // floor mirrors scale.z's own Math.max, which is why this is not simply
  // height/2. Second moment about the axial diagonal: the width at radial
  // offset x is 2c(1 − |x|/a), so ∫x² dA = a³c/3 — a quarter of the
  // bounding rectangle's, and the honest number for a rate that goes as
  // section I. Units^4; main.js converts through §39's UNIT_MM.
  g.userData.devLen = restDevLen;
  g.userData.section = (() => {
    const a = ribbonR, c = Math.max(height / 2, ribbonR);
    return { shape: 'rhombus4', a, c, I_u4: (Math.pow(a, 3)) * c / 3 };
  })();
  if (overcoil) {
    // §218 tier two — the stud clamps the OVERCOIL's end, in the raised plane.
    g.userData.endAngle = rest.endA;              // local angle where the STUD must sit
    g.userData.termEndR = rest.endR;              // ...at this radius
    g.userData.termEndZ = overcoil.raise;         // ...and this height above mid-plane (the raised ribbon's centre)
    g.userData.overcoil = { ...rest.overcoil, devLen3d: rest.len3d };
  } else {
    g.userData.endAngle = S0 + 0.9;                 // local angle where the STUD must sit
    g.userData.termEndR = outerR + ribbonR * 3;     // ...at this radius
    g.userData.termEndZ = height * 0.55;            // ...and this height above mid-plane
  }
  // (termMid — the curb-pin straddle point — is gone with the regulator:
  // the balance is FREE-SPRUNG, timed by its screws alone; the terminal
  // runs uninterrupted from the outer coil to the stud.)
  return g;
}

// ---------------------------------------------------------------------------
// Ratchet wheel + click — standalone so both the going-barrel and the fusee
// arbor can carry one. Ratchet extrudes upward from z=0; the click and its
// screw sit just above it. Children named 'ratchet' / 'click'.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// GENEVA / MALTESE STOP-WORK (§106) — a finger with one pin indexing a slotted
// cross, and the cross's un-slotted arm banking the finger at the end of
// travel. Three exports: the SPEC (pure arithmetic, so consumers that run
// before the meshes exist share one derivation — MODELING rule 1's
// export-a-function case), and the two bodies.
//
// THE RELATION, because getting it backwards is silent. At entry the pin's
// velocity is perpendicular to the crank and must lie along the slot, which is
// radial on the cross — so the right angle is AT THE PIN, and the angle at the
// CROSS's centre is β = π/N, half the index. The crank radius is the side
// OPPOSITE β:
//
//     a = d·sin(π/N)   the finger's pin circle — the SMALL radius
//     b = d·cos(π/N)   the cross's slot-tip radius — the LARGE one
//
// a² + b² = d² holds for the swap too, which is exactly how an inverted pair
// passes an eyeball check: it is the right-angle half of the condition and
// says nothing about the index. The test that catches it is the ANGLE —
// 2·asin(a/d) must be the index 2π/N — and it is asserted below rather than
// trusted. (The §106 filing carried the swap; built as filed the index came
// out 135°, i.e. 2.667 stations, so the cross could not have an integer slot
// count at all. tools/probe-106-geneva.mjs is the line spec.)
// ---------------------------------------------------------------------------

// The derived dimensions of an N-station stop-work, from the floors of the
// stock it is cut from. Every radius here is a consequence; the only inputs
// are the count and the section floors the movement already owns.
export function genevaSpec({ N, stockMin, pivotMin, margin, studR, arborR }) {
  const beta = Math.PI / N;
  // THE FINGER TURNS ON ITS ARBOR, so its bore is not the arbor's radius, and
  // what the cross's horn passes is this BORE LIP — not the bare arbor. Sizing
  // the horn floor against the arbor put the lip 0.14 from the horn against a
  // 0.15 margin, and left the disc's own bore 0.0098 off the arbor, which
  // `intraUnit` reads as the intersection it is. 0.05 is the running fit this
  // movement already uses for a wheel on a stud (the winding idlers' 0.5 bore
  // on a 0.45 stud).
  const fingerBoreR = arborR + 0.05;
  const slotW = 2 * pivotMin + 0.06;          // the pin's ⌀ at the pivot floor, plus running clearance
  const hubR = studR + stockMin;              // the cross's hub: a floor wall over its own stud
  // THREE FLOORS SET d, and neither of the obvious two binds.
  //   · rim pitch — each of the N stations must carry a slot and two walls:
  //       2πb/N ≥ slotW + 2·stockMin,  b = d·cos β
  //   · arm web — the slots cut inward to where the pin bottoms at d − a, and
  //     what holds the arms onto the hub is the metal between the hub and
  //     those slot bottoms:
  //       d − a − hubR ≥ stockMin,  a = d·sin β
  //   · THE HORN AGAINST THE DRIVER'S OWN ARBOR. Mid-engagement the cross's
  //     rim runs right past the driver's centre — d − b is only 7.6% of d at
  //     N = 8 — so the arbor the finger is keyed to has to fit through the
  //     gap. The nearest METAL is not the slot's centreline (that is the gap
  //     the pin rides in) but the HORN beside it, at α = asin((slotW/2)/b)
  //     off the slot axis:
  //       hypot(d − b·cos α, b·sin α) ≥ arborR + margin
  // This is the §34 class of finding — a member sweeping through another's
  // pivot — and it is the floor that actually governs: at the web's own floor
  // the horn passes 0.265 from the driver's axis, which no arbor at the §50
  // pivot floor can survive. Solved by bisection because α depends on b.
  const dFromPitch = ((slotW + 2 * stockMin) * N) / (2 * Math.PI) / Math.cos(beta);
  const dFromWeb = (hubR + stockMin) / (1 - Math.sin(beta));
  const hornAt = (dd) => {
    const bb = dd * Math.cos(beta), al = Math.asin(Math.min(1, (slotW / 2) / bb));
    return Math.hypot(dd - bb * Math.cos(al), bb * Math.sin(al));
  };
  const hornFloor = fingerBoreR + margin;
  let lo = Math.max(dFromPitch, dFromWeb), hi = lo;
  while (hornAt(hi) < hornFloor && hi < 200) hi *= 1.5;
  for (let i = 0; i < 160; i++) {
    const mid = (lo + hi) / 2;
    if (hornAt(mid) >= hornFloor) hi = mid; else lo = mid;
  }
  const dFromHorn = hi;
  const d = Math.max(dFromPitch, dFromWeb, dFromHorn);
  const a = d * Math.sin(beta);
  const b = d * Math.cos(beta);
  // The finger's locking disc fills the cross's hollows while the cross is
  // locked. It stops where the pin begins — any larger and the pin stops
  // standing proud of the rim it has to present itself from.
  const lockR = a - pivotMin;
  return {
    N, beta, d, a, b, slotW, hubR, studR, lockR, arborR, fingerBoreR, hornFloor,
    // A WHEEL TURNS ON ITS STUD, so its bore is not its stud's radius. Boring
    // the cross to studR exactly makes the two solids coincident, which the
    // instruments read as what it is — an intersection — and no declaration
    // should paper over it: the running clearance is the honest dimension, and
    // it is the one the movement's other studded wheels already carry.
    boreR: studR + 0.01,
    floors: { pitch: dFromPitch, web: dFromWeb, horn: dFromHorn },
    horn: hornAt(d),                  // the cross's nearest metal to the driver's axis
    pinR: pivotMin,
    // THE BANK ANGLE, and it is NOT the slot-entry angle. The pin ENTERS a
    // slot when its CENTRE reaches b — the slot is a gap sized to swallow it —
    // but it BANKS on the blank arm with its SURFACE, so contact happens a
    // little earlier, when the centre is still pinR outside the rim:
    //     a² + d² − 2ad·cos θ = (b + pinR)²
    // Carrying that difference in the REGISTRATION rather than in the metal is
    // what keeps the arm at plain rim radius. Making the arm proud by pinR
    // instead — the fat arm a continuously-running Geneva carries — buries the
    // pin at the ceiling rather than stopping it there, because the pin
    // arrives from OUTSIDE: measured, −0.2945 into metal at the stop.
    bankTh: Math.acos((a * a + d * d - Math.pow(b + pivotMin, 2)) / (2 * a * d)),
    slotInner: d - a,                 // where the pin bottoms
    hollowR: lockR + margin * 0.5,    // the hollow is cut over the disc, with running room
    web: d - a - hubR,
    index: 2 * Math.PI / N,           // the cross's advance per engagement
    driverSweep: 2 * (Math.PI / 2 - beta), // driver rotation while engaged
    // The bank: the un-slotted station has no slot for the pin to enter, and
    // the pin's own circle passes INSIDE the rim (d − a < b), so the pin butts
    // against that arm's flank — the same face that is a slot wall everywhere
    // else. Reported so the consumer can assert it rather than assume it.
    banks: d - a < b,
  };
}

// TODO 212 — THE CROSS'S METAL IS ONE DERIVATION, read by two cutters. The
// cross is cut from this field and the finger's cutaway is cut AGAINST it, so
// the two cannot describe different crosses. The finger used to sample the
// cross's RIM CIRCLE instead — slot mouths included, where there is no metal —
// and that phantom rim, passing 0.313 from the finger's axis, cut the disc down
// to a crescent wrapping 155° of its bore. The real nearest metal is a horn
// TIP, where a slot wall meets a hollow, and the hollow has already eaten the
// rim there: measured, the true cutaway stops 0.48 outside the bore.
//
// Each term is a true signed distance, positive INSIDE the metal, returned
// separately so a consumer can ask WHICH surface a boundary point lies on (the
// finger needs to tell the hollows — its own seat — from everything else).
function genevaCrossTerms(spec, blankAt) {
  const { N, d, b, slotW, slotInner, hollowR, boreR } = spec;
  const H = [];                                  // hollow centres, in cross-local coords
  for (let j = 0; j < N; j++) {
    const phi = ((j + 0.5) / N) * Math.PI * 2;
    H.push([Math.cos(phi) * d, Math.sin(phi) * d]);
  }
  const slots = [];                              // every station but the blank
  for (let j = 0; j < N; j++) {
    if (j === blankAt) continue;
    const psi = (j / N) * Math.PI * 2;
    slots.push([Math.cos(psi), Math.sin(psi)]);
  }
  return (x, y) => {
    const r = Math.hypot(x, y);
    let hollow = Infinity, slot = Infinity;
    for (const [hx, hy] of H) hollow = Math.min(hollow, Math.hypot(x - hx, y - hy) - hollowR);
    for (const [ux, uy] of slots) {
      const along = x * ux + y * uy, across = Math.abs(-x * uy + y * ux);
      const t = along - slotInner;
      const sdDisc = Math.hypot(x - ux * slotInner, y - uy * slotInner) - slotW / 2;
      const sdSlab = t >= 0 ? across - slotW / 2 : Math.hypot(t, Math.max(0, across - slotW / 2));
      slot = Math.min(slot, sdDisc, sdSlab);
    }
    return { rim: b - r, bore: r - boreR, hollow, slot };
  };
}
// The traced loops, largest first (the outline, then the stud's bore). Traced
// once per (spec, blank) and shared, because both cutters read it and a
// 770 × 770 field is not a thing to evaluate twice at boot.
const _crossLoops = new WeakMap();
export function genevaCrossOutline(opts) { return drainSteps(genevaCrossOutlineSteps(opts)); }
// §266 — the trace in steps (traceFieldSteps), for a builder that yields.
export function* genevaCrossOutlineSteps({ spec, blankAt = 0 }) {
  let bySpec = _crossLoops.get(spec);
  if (!bySpec) _crossLoops.set(spec, bySpec = new Map());
  if (!bySpec.has(blankAt)) {
    const terms = genevaCrossTerms(spec, blankAt);
    const f = (x, y) => {
      const t = terms(x, y);
      return Math.min(t.rim, t.bore, t.hollow, t.slot);
    };
    const loops = yield* answerSteps('genevaCross', function* () {
      const traced = yield* traceFieldSteps(f, spec.b + 0.05, 0.01);
      return traced.sort((p, q) => Math.abs(polyArea(q)) - Math.abs(polyArea(p)));
    });
    bySpec.set(blankAt, loops);
  }
  return bySpec.get(blankAt);
}

// The cross: rim at b, N−1 slots, one un-slotted arm (the bank), a hollow at
// each station midpoint for the finger's locking disc, bored for its stud.
//
// The outline is traced from an exact signed-distance field rather than
// written as a radial function, because it genuinely is not one: a slot has
// PARALLEL walls, so a ray leaving the centre a few degrees off a slot's axis
// crosses metal, then the slot, then metal again out to the rim. Sampling
// r(θ) would fill that outer sliver in and quietly fatten every arm.
export function makeGenevaCross({ spec, thickness, blankAt = 0, material }) {
  const { hubR } = spec;
  const loops = genevaCrossOutline({ spec, blankAt });
  const s = new THREE.Shape();
  loops[0].forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
  s.closePath();
  for (const hole of loops.slice(1)) {
    const p = new THREE.Path();
    hole.forEach(([x, y], i) => (i === 0 ? p.moveTo(x, y) : p.lineTo(x, y)));
    p.closePath();
    s.holes.push(p);
  }
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false, curveSegments: 1 }),
    material || MATS.steel);
  mesh.name = 'genevaCross';
  mesh.userData.outline = loops[0];   // MODELING rule 1: solvers read the RENDERED outline
  mesh.userData.spec = spec;
  mesh.userData.hubR = hubR;
  mesh.userData.blankAt = blankAt;
  // §134 — the schematic tier's own word for "I am a Geneva cross". Neither
  // this nor makeGenevaFinger records `userData.r`, so no generic pass ever
  // claimed either of them and there is no wrong glyph to retire: this is the
  // §107 BLANK, not the §78 wrong-word. Declaring the word here rather than
  // hand-writing the drawing in main.js is §107's own lesson — the opt-out
  // half being generic while the drawing half is not is how a part loses its
  // glyph and gains nothing.
  mesh.userData.geneva = { spec, blankAt, thickness };
  return mesh;
}

// TODO 212 — THE FINGER'S Z-STACK, as arithmetic, so the siting solve (which
// runs before any mesh exists) and the builder read one law — MODELING rule
// 1's export-a-function case. Offsets are from the CROSS's plane (its bottom
// face), `side` +1 putting the crank above the cross and −1 below; the caller
// picks the side that faces the output pinion, so the hub runs to it without
// crossing the cross's plane.
//
// Why there is a crank plane at all. A Geneva driver is a locking disc and a
// crank carrying the pin, and the two cannot share the cross's plane: the
// pin's slot runs from the pin straight in toward the driver's axis, so any
// coplanar arm from the hub to the pin is inside the slot it is driving. So
// the crank stands in its own plane, one `margin` clear of the cross's face
// (it sweeps over the cross and must not touch it), and the disc rises through
// that margin to meet it. The disc can do that and nothing else can: its
// footprint is the one region the cross's swept metal clears by the margin
// already, so the disc grown in z clears the cross by construction, where a hub
// ring grown down to the disc would stand directly over the horns. The pin
// runs the whole stack — through the cross's plane, where it works, and into
// the crank, where it is carried.
export function genevaFingerStack({ thickness, crankT, side = 1, lift = CLEAR_MARGIN_G }) {
  if (side > 0) {
    const crankLo = thickness + lift;
    return { side: 1, lift, discLo: 0, discHi: thickness + lift, crankLo, crankHi: crankLo + crankT,
      lo: 0, hi: crankLo + crankT, face: crankLo + crankT };
  }
  const crankHi = -lift;
  return { side: -1, lift, discLo: -lift, discHi: thickness, crankLo: crankHi - crankT, crankHi,
    lo: crankHi - crankT, hi: thickness, face: crankHi - crankT };
}

// The finger: the locking disc on the driver's hub, a crank carrying one pin
// at a, and the pin. The disc is cut away over the engagement, and the cutaway
// is the CROSS'S OWN SWEPT METAL mapped into the finger's frame — not a chosen
// sector, and not the cross's rim circle (TODO 212). A disc that merely "looks
// cut enough" is the §35 failure mode in miniature: it would read clear at
// rest and foul mid-engagement, where no static pose looks.
//
// `boreR` is the running bore over the fixed column; `hubR` is the outside of
// the turning hub (the crank's boss, and the pipe the caller builds from the
// crank's outer face to the output pinion — the same section, so the joint is
// face to face). `blankAt` is the cross's own blank station, so the swept metal
// is the cross as cut.
// §266 — THE CUT IN STEPS. The sweep below is ~1.4 s of real arithmetic on the
// SwiftShader container (601 driver angles over every reachable point of the
// cross, plus the cross's 0.3 s outline trace when the finger is the first to
// ask for it), and it was the longest single stretch boot held the thread —
// twice §239's 700 ms ceiling, and no seam in main.js can split one call. So
// the builder is a generator that PAUSES, never one that changes: it yields
// once after the trace and once every FINGER_SWEEP_STEP driver angles, and its
// arithmetic, order and result are the synchronous builder's exactly (the
// wrapper below drains it in one go, for every caller that does not yield).
// The step is sized off that measurement: 1.4 s over 601 angles is ~2.3 ms an
// angle, so 8 of them is ~18 ms — under §239's 20 ms placement budget, half
// main.js's BREATHE_MS, so a machine twice as slow still reaches a pause
// inside the budget. main.js resumes it with `await breathe()` between steps.
const FINGER_SWEEP_STEP = 8;
const FINGER_CUT_GUARD = 1e-6;   // the sweep's skip bound's rounding allowance, 25× the worst the cut's arithmetic can err (see the sweep)
export function makeGenevaFinger(opts) { return drainSteps(makeGenevaFingerSteps(opts)); }
export function* makeGenevaFingerSteps({ spec, thickness, boreR, hubR, crankT, side = 1, blankAt = 0, material }) {
  const { a, d, beta, lockR, pinR, slotInner, hollowR } = spec;
  const SEG = 1440;
  // TWO CLEARANCES, both already the spec's. The disc's locking arc rides in a
  // hollow, which the spec cuts at lockR + margin/2 — that pair is the SEAT,
  // declared and measured as one (INTRA_UNIT_CONTACTS), and its running room
  // is hollowR − lockR. Every other surface of the cross — slot walls, horn
  // tips, the rim, the blank arm — is held off by the one margin. Holding the
  // hollow to the full margin too would cut the locking arc to hollowR −
  // margin at the lock pose itself, i.e. the disc would no longer reach the
  // seat it exists to make; holding the horn tips to the seat's room would
  // let them graze the disc at the pose where they pass closest. So each
  // boundary point is cut at the clearance of the surface it lies on, and a
  // point that lies on a hollow AND on anything else (a horn's own corner) is
  // held to the margin.
  const seat = hollowR - lockR;
  const terms = genevaCrossTerms(spec, blankAt);
  const loops = yield* genevaCrossOutlineSteps({ spec, blankAt });
  yield;
  const env = yield* answerSteps('genevaFinger', function* () {
  const env = new Array(SEG).fill(lockR);        // finger-local max radius, per bin
  const ON = 1e-3;                                // the trace's own accuracy is ~1e-4; this is an order above it
  const pts0 = loops[0].map(([x, y]) => {
    const t = terms(x, y);
    const onHollow = Math.abs(t.hollow) < ON && t.slot >= ON && t.rim >= ON;
    return [x, y, onHollow ? seat : CLEAR_MARGIN_G];
  });
  // Every engagement is the SAME relative motion — the slot that is engaging
  // turns to point along gam(θ) — so the swept metal is the union, over every
  // slotted station, of the outline re-expressed in that station's slot frame.
  // Only points that can come within reach of the disc matter: during an
  // engagement the slot axis stays within β of the line of centres, so a point
  // more than β + asin((lockR + margin)/d) off its slot's axis never comes
  // within lockR + margin of the finger's axis.
  const N = spec.N, win = beta + Math.asin(Math.min(1, (lockR + CLEAR_MARGIN_G) / d)) + 1e-3;
  const P = [];
  for (let j = 0; j < N; j++) {
    if (j === blankAt) continue;
    const psi = (j / N) * Math.PI * 2, c = Math.cos(-psi), s = Math.sin(-psi);
    for (const [x, y, clr] of pts0) {
      const u = c * x - s * y, v = s * x + c * y;   // slot frame: the slot's axis is +u
      if (Math.abs(Math.atan2(v, u)) <= win) P.push(u, v, clr);
    }
  }
  const sweep = Math.PI / 2 - beta;
  // A BOUNDARY POINT EXCLUDES A DISC, NOT A BIN. Each sampled point of the
  // cross keeps the finger's metal a clearance c away from it, so along the
  // finger's ray at bearing α it cuts the disc to the near intersection with
  // that circle: r·cos δ − √(c² − r²·sin² δ), δ the bearing off the point,
  // over every ray the circle reaches. The first cut of this pushed each point
  // into its own bin and smeared a fixed ±1.5° — which is the disc only at the
  // point's own bearing, and at the cutaway's steep flank the next bin out
  // stood 0.0095 from a slot wall it was meant to clear by the margin.
  //
  // And the sampling's own gaps are added to c, so the cut holds BETWEEN
  // samples too: half the largest move of any cross point between two driver
  // angles (the cross turns at most kMax per radian of driver, its metal
  // reaching b from its centre; the finger's own frame turns lockR + margin's
  // worth), plus half the outline's largest vertex gap.
  const NTH = 600, dTh = (2 * sweep) / NTH;
  const gamAt = (th) => Math.atan2(a * Math.sin(th), a * Math.cos(th) - d);
  let kMax = 0;
  for (let k = 0; k <= 2000; k++) {
    const th = -sweep + (2 * sweep * k) / 2000, h = 1e-6;
    let dg = gamAt(th + h) - gamAt(th - h);
    dg = Math.atan2(Math.sin(dg), Math.cos(dg));
    kMax = Math.max(kMax, Math.abs(dg / (2 * h)));
  }
  let gap = 0;
  const ol = loops[0];
  for (let i = 0; i < ol.length; i++) {
    const [x0, y0] = ol[i], [x1, y1] = ol[(i + 1) % ol.length];
    gap = Math.max(gap, Math.hypot(x1 - x0, y1 - y0));
  }
  const EPS = 0.5 * dTh * (spec.b * kMax + lockR + CLEAR_MARGIN_G) + 0.5 * gap;
  const TAU = Math.PI * 2;
  // The envelope is a MIN over every (driver angle, point, bin) and a min
  // does not depend on the order it is taken in, so the angles are visited
  // from the line of centres outward — where the cross stands deepest in the
  // disc first — which cuts the envelope to its depth early and lets the
  // skip below pass over more of what follows. The pauses stay one per
  // FINGER_SWEEP_STEP angles visited.
  const order = Array.from({ length: NTH + 1 }, (_, k) => k).sort((x, y) => Math.abs(2 * x - NTH) - Math.abs(2 * y - NTH) || x - y);
  for (let n = 0; n <= NTH; n++) {
    if (n % FINGER_SWEEP_STEP === 0) yield;
    const k = order[n];
    const th = -sweep + dTh * k;                 // driver angle, 0 = crank pointing at the cross
    // The cross's rotation is what the slot demands of it at this driver angle:
    // the engaging slot's axis, seen from the cross's centre at +d, points at
    // the pin.
    const gam = gamAt(th);
    const c = Math.cos(gam), s = Math.sin(gam);
    for (let i = 0; i < P.length; i += 3) {
      const px = d + c * P[i] - s * P[i + 1], py = s * P[i] + c * P[i + 1];   // driver frame
      const rr = Math.hypot(px, py);
      const cl = P[i + 2] + EPS;
      if (rr > lockR + cl) continue;              // cannot reach the disc
      // into the FINGER's frame: the finger turns with the driver angle
      const phi = Math.atan2(py, px) - th;
      const w = Math.asin(Math.min(1, cl / rr));
      const nb = Math.ceil((w / TAU) * SEG) + 1;
      const b0 = Math.round((((phi % TAU) + TAU) % TAU) / TAU * SEG);
      // No ray's near intersection with this point's circle stands nearer
      // the axis than rr − cl, so a bin the envelope has already cut to that
      // depth cannot be cut by this point, and is not evaluated (68% of the
      // bins, measured). FINGER_CUT_GUARD covers the rounding of the cut's own
      // arithmetic: its one ill-conditioned step is √(cl² − sd²) near the
      // tangent, off by at most √(6ε)·cl ≈ 4e-8 at cl ≤ 1, so the cut as
      // computed is never under rr − cl − FINGER_CUT_GUARD, and a bin it
      // skips is one whose `cut < env[q]` would have read false.
      const floor = rr - cl - FINGER_CUT_GUARD;
      for (let o = -nb; o <= nb; o++) {
        const q = (((b0 + o) % SEG) + SEG) % SEG;
        if (env[q] <= floor) continue;
        const del = (q / SEG) * TAU - phi;
        const sd = rr * Math.sin(del);
        if (Math.abs(sd) >= cl) continue;
        const cd = rr * Math.cos(del);
        if (cd <= 0) continue;
        const cut = cd - Math.sqrt(cl * cl - sd * sd);
        if (cut < env[q]) env[q] = cut;
      }
    }
  }
  return env;
  });
  const pts = [];
  for (let i = 0; i < SEG; i++) {
    const ang = (i / SEG) * Math.PI * 2;
    const r = Math.max(boreR, env[i]);
    pts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
  }
  // The land the cut leaves over the bore, reported so the consumer asserts it
  // (TODO 212's step 3 is only owed if this falls under the §50 floor).
  let land = Infinity;
  for (let i = 0; i < SEG; i++) land = Math.min(land, env[i] - boreR);
  // TODO 198 — WHERE THE CUTAWAY REACHES THE BORE, THE TWO ARE ONE OPENING.
  // The metal is the ring between the bore and the envelope, so it exists
  // only over the bins where env stands OUTSIDE the bore; over the rest the
  // cutaway's floor IS the bore and no land stands between them. Drawing that
  // as an outline clamped onto the bore circle plus a separate bore ring put
  // two rings on top of each other, and they crossed 36 times (`outlines`'
  // cross-ring tier). So the bore is cut as its own ring only when the
  // envelope clears it all the way round — which, cut against the cross's real
  // metal, it now does (TODO 212). The one-run and many-run branches stay,
  // because they are what keeps a future spec honest if it ever does not.
  // Every vertex is a lineTo, so curveSegments: 1 re-tessellates nothing (an
  // absarc at that setting collapses to one segment and closes over the arbor).
  const borePath = (r, n) => {
    const hole = new THREE.Path();
    for (let i = 0; i < n; i++) {
      const t = -(i / n) * Math.PI * 2;           // reversed, so the hole winds against the outline
      const x = Math.cos(t) * r, y = Math.sin(t) * r;
      if (i === 0) hole.moveTo(x, y); else hole.lineTo(x, y);
    }
    hole.closePath();
    return hole;
  };
  const s = new THREE.Shape();
  const metal = env.map((e) => e > boreR);
  const runStarts = [];
  for (let i = 0; i < SEG; i++) if (metal[i] && !metal[(i + SEG - 1) % SEG]) runStarts.push(i);
  if (!metal.some((m) => !m)) {
    pts.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
    s.closePath();
    s.holes.push(borePath(boreR, SEG));
  } else if (runStarts.length === 1) {
    const i0 = (runStarts[0] + SEG - 1) % SEG;       // the empty bin before the run: on the bore
    let n = 1;
    while (metal[(i0 + n) % SEG]) n++;               // i0 + n is the empty bin after it
    const at = (i, r) => {
      const ang = ((i % SEG) / SEG) * Math.PI * 2;
      return [Math.cos(ang) * r, Math.sin(ang) * r];
    };
    const ring = [];
    for (let k = 0; k <= n; k++) ring.push(at(i0 + k, Math.max(boreR, env[(i0 + k) % SEG])));
    for (let k = n - 1; k >= 1; k--) ring.push(at(i0 + k, boreR));
    ring.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
    s.closePath();
  } else {
    // Two or more runs would be two or more pieces of steel with nothing
    // joining them — not a disc. Nothing in the shipped spec does it.
    console.warn(`TODO 198: the geneva finger's cutaway reaches its bore in ${runStarts.length} places, so its disc `
      + 'is that many separate pieces — no single ring describes it');
    pts.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
    s.closePath();
  }
  const stack = genevaFingerStack({ thickness, crankT, side });
  const g = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.ExtrudeGeometry(s, { depth: stack.discHi - stack.discLo, bevelEnabled: false, curveSegments: 1 }),
    material || MATS.steel);
  disc.name = 'genevaFingerDisc';
  disc.position.z = stack.discLo;
  g.add(disc);
  // THE CRANK — the hub and the pin's boss, joined: the convex hull of two
  // circles, the hub's (hubR about the axis) and the boss's (bossR about the
  // pin). The boss is the pin's own hole plus one §50 wall, because a pin is
  // held by the metal around it and a wall under the floor is not a wall.
  // Bored over the column at the running bore and bored for the pin, both as
  // explicit polygons: the pin's hole takes the CylinderGeometry's own 14
  // vertices, so pin and crank share one surface rather than two that nearly
  // agree.
  const bossR = pinR + STOCK_MIN_U;
  const PIN_SEG = 14;
  const ph = Math.acos(Math.max(-1, Math.min(1, (hubR - bossR) / a)));   // the external tangents' angle
  const crankPts = [];
  const ARC = 96;
  for (let i = 0; i <= ARC; i++) {                // the hub's back, φ → 2π − φ
    const t = ph + ((Math.PI * 2 - 2 * ph) * i) / ARC;
    crankPts.push([Math.cos(t) * hubR, Math.sin(t) * hubR]);
  }
  for (let i = 0; i <= ARC; i++) {                // the boss's front, −φ → φ
    const t = -ph + (2 * ph * i) / ARC;
    crankPts.push([a + Math.cos(t) * bossR, Math.sin(t) * bossR]);
  }
  const cs = new THREE.Shape();
  crankPts.forEach(([x, y], i) => (i === 0 ? cs.moveTo(x, y) : cs.lineTo(x, y)));
  cs.closePath();
  cs.holes.push(borePath(boreR, 96));
  const pinHole = new THREE.Path();
  for (let k = 0; k < PIN_SEG; k++) {
    // CylinderGeometry puts vertex k at (r·sin θ, ·, r·cos θ), θ = 2πk/n, and
    // the pin's quarter-turn about x carries that to (r·sin θ, −r·cos θ) in
    // plan. (ExtrudeGeometry winds holes itself, so the order is free.)
    const t = (k / PIN_SEG) * Math.PI * 2;
    const x = a + Math.sin(t) * pinR, y = -Math.cos(t) * pinR;
    if (k === 0) pinHole.moveTo(x, y); else pinHole.lineTo(x, y);
  }
  pinHole.closePath();
  cs.holes.push(pinHole);
  const crank = new THREE.Mesh(
    new THREE.ExtrudeGeometry(cs, { depth: crankT, bevelEnabled: false, curveSegments: 1 }),
    material || MATS.steel);
  crank.name = 'genevaFingerCrank';
  crank.position.z = stack.crankLo;
  g.add(crank);
  // The pin runs the whole stack: through the cross's plane, where it works,
  // and through the crank, which carries it.
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(pinR, pinR, stack.hi - stack.lo, PIN_SEG),
    material || MATS.steel);
  pin.name = 'genevaFingerPin';
  pin.rotation.x = Math.PI / 2;
  pin.position.set(a, 0, (stack.hi + stack.lo) / 2);
  g.add(pin);
  g.userData.spec = spec;
  g.userData.outline = pts;
  g.userData.slotInner = slotInner;
  g.userData.stack = stack;
  g.userData.land = land;
  g.userData.hubR = hubR;
  g.userData.bossR = bossR;
  g.userData.crankOutline = crankPts;
  g.userData.genevaFinger = { spec, thickness, crankZ: (stack.crankLo + stack.crankHi) / 2 };   // §134, see makeGenevaCross
  return g;
}

// Marching squares over a signed field, returning closed loops in CCW order.
// Corner values are interpolated, so with a true SDF the traced boundary is
// accurate to far better than the cell — the grid sets cost, not fidelity.
//
// §266 — a GENERATOR, so a boot builder can pause it: the field's evaluation is
// the whole cost (the Geneva cross's 770 × 770 grid is ~0.25 s on the
// SwiftShader container, ~0.33 ms a row), so it yields every TRACE_ROW_STEP
// rows — ~16 ms, under §239's 20 ms placement budget — and changes nothing
// else. `drainSteps` runs any of these in one go, for a caller that does not
// yield.
const TRACE_ROW_STEP = 48;
function drainSteps(steps) {
  for (;;) { const r = steps.next(); if (r.done) return r.value; }
}
function* traceFieldSteps(f, extent, h) {
  const n = Math.ceil((2 * extent) / h);
  const at = (i, j) => f(-extent + i * h, -extent + j * h);
  const grid = [];
  for (let i = 0; i <= n; i++) {
    if (i % TRACE_ROW_STEP === 0) yield;
    grid.push([]); for (let j = 0; j <= n; j++) grid[i].push(at(i, j));
  }
  const segs = [];
  const lerp = (x0, y0, v0, x1, y1, v1) => {
    const t = v0 / (v0 - v1);
    return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x0 = -extent + i * h, y0 = -extent + j * h, x1 = x0 + h, y1 = y0 + h;
    const v = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]];
    const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    let mask = 0;
    for (let k = 0; k < 4; k++) if (v[k] > 0) mask |= 1 << k;
    if (mask === 0 || mask === 15) continue;
    const cuts = [];
    for (let k = 0; k < 4; k++) {
      const l = (k + 1) % 4;
      if ((v[k] > 0) !== (v[l] > 0)) cuts.push(lerp(c[k][0], c[k][1], v[k], c[l][0], c[l][1], v[l]));
    }
    for (let k = 0; k + 1 < cuts.length; k += 2) segs.push([cuts[k], cuts[k + 1]]);
  }
  // chain the segments into loops by endpoint identity, on a grid finer than
  // any real feature so two distinct boundaries cannot be welded together
  const key = ([x, y]) => `${Math.round(x / (h * 1e-3))},${Math.round(y / (h * 1e-3))}`;
  const adj = new Map();
  for (const [p, q] of segs) {
    for (const [u, w] of [[p, q], [q, p]]) {
      const k = key(u);
      if (!adj.has(k)) adj.set(k, []);
      adj.get(k).push(w);
    }
  }
  const used = new Set(), loops = [];
  for (const [p, q] of segs) {
    const sk = `${key(p)}|${key(q)}`;
    if (used.has(sk)) continue;
    const loop = [p];
    let cur = p, next = q;
    for (let guard = 0; guard < segs.length * 2 + 8; guard++) {
      used.add(`${key(cur)}|${key(next)}`); used.add(`${key(next)}|${key(cur)}`);
      loop.push(next);
      const outs = (adj.get(key(next)) || []).filter((w) => !used.has(`${key(next)}|${key(w)}`));
      if (!outs.length) break;
      cur = next; next = outs[0];
      if (key(next) === key(loop[0])) break;
    }
    if (loop.length > 8) loops.push(polyArea(loop) < 0 ? loop.slice().reverse() : loop);
  }
  return loops;
}

function polyArea(p) {
  let s = 0;
  for (let i = 0, n = p.length; i < n; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % n];
    s += x0 * y1 - x1 * y0;
  }
  return s / 2;
}


// ---------------------------------------------------------------------------
// SPIDER DIFFERENTIAL (BUILT §129) — the one member that can SUBTRACT two
// angles, which is what a stop-work on a going barrel has to do.
//
// The alarm's wind is `arborA − bodyA`, and both members are real coaxial
// wheels of the same tooth count. No rigid plate-mounted train reads that: a
// wheel's angle is a fixed multiple of its one driving chain, and a single
// body meshing both coaxial wheels is over-constrained — it would LOCK the
// barrel, not measure it. Subtraction needs two degrees of freedom.
//
// WHY THIS SHAPE AND NOT AN EPICYCLIC, which is arithmetic rather than taste.
// Every three-port epicyclic obeys `out = alpha·in1 + (1 − alpha)·in2` — the
// coefficients SUM TO ONE whatever the tooth counts. Two legs of equal
// magnitude therefore subtract only at alpha = 1/2 exactly, and alpha = 1/2 is
// this: two equal side gears facing each other with planets between, carrier =
// (thetaA + thetaB)/2. A sun-planet-annulus cannot reach it (it would need
// annulus teeth equal to sun teeth), which is why the reserve-de-marche
// differential is a spider in real movements too.
//
// GEOMETRY. Four bevels sharing ONE pitch apex on the carrier's axis: the two
// side gears open away from that apex along ±Z, the planets along ±X on the
// cage's cross pin. Equal side and planet counts put every cone at 45°, which
// is makeBevelGear's own default and its documented mounting convention —
// origin AT the shaft intersection, local +Z back into the gear's own shaft.
//
// The planets are DRIVEN, not decorative: in the cage's frame the two sides
// counter-rotate, so a planet turns −(sideTeeth/planetTeeth)·(thetaA −
// thetaB)/2 about its own axis. `spinPlanets` is that law, exported with the
// part so no caller has to restate it (rule 2 — the angle travels the gears).
// ---------------------------------------------------------------------------
export function spiderSpec({ arborR, stockMin, margin = CLEAR_MARGIN_G,
                             tipBudget, preferTeeth = 10, fit = 0.05,
                             thickness = 0 }) {
  // EVERYTHING HERE IS FORCED FROM THE INSIDE OUT, and the order is the point.
  //
  // The cage runs on the arbor, so its bore is the arbor plus a running fit and
  // its hub is that plus a §50 wall. The planets ride stubs in that hub, so
  // their bore has to clear the hub by the margin. Their rim is stock again, so
  // the PITCH RADIUS is settled before any tooth count is chosen — and the side
  // gears share it, because equal side and planet counts are what put every
  // cone at 45° and what makes the carrier the plain mean of its two inputs.
  //
  // Only then does the count get picked, from what is left over OUTSIDE: the
  // tip must fit the budget the surrounding metal leaves, and tip = pitch +
  // 0.85·module, so the budget buys the module and the module buys the count.
  // Choosing the count first is what put the rim 0.003 under the floor the
  // first time this was written.
  const cageBoreR = arborR + fit;
  const hubR = cageBoreR + stockMin;
  // TODO 138 Landing 2 — THE PLANET'S BORE IS A HOLE FOR ITS STUB, AND NOTHING
  // ELSE. Under the shear form it was doing two jobs at once and only one of
  // them on purpose: at 45° the shear put a vertex at radius r at z = r, so a
  // bore of radius b ALSO placed the blank's inner face b from the cage centre,
  // and `planetBoreR = hubR + margin` was really buying hub clearance through
  // the bore. The conical blank separates the roles — the inner end stands at
  // the cone distance coneRi, the bore is a hole — so the bore shrinks to what
  // a stub needs and the hub clearance becomes a constraint on coneRi below.
  //
  // Left as it was, the bore (0.7014) stood outside the blank's own root cone
  // at the small end (0.6046) and the generator said so: a planet with no metal
  // between its hole and its teeth.
  const pinR = stockMin / 2;                 // the stub is a section, not a fraction
  const planetBoreR = pinR + fit;
  //
  // AND THE PITCH RADIUS IS NOW SOLVED, NOT ASSIGNED. `R = planetBoreR +
  // stockMin` read "the rim is stock again", which is a FLAT DISC's rim —
  // measured in the plane, from the bore out to the pitch circle. A bevel has
  // no such rim: its root is a CONE, its thinnest section is at the SMALL end,
  // and both constraints below depend on the cut itself (through the face
  // width, the module and the §136 dedendum). So the pitch radius is searched
  // upward for the first value whose blank actually clears the hub and leaves a
  // stock rim — the same shape of solve, and for the same reason, as
  // minGearTeeth's "search up from the hard leg for the first count whose cut
  // root clears the bore".
  const moduleMinSolve = stockMin / (Math.PI / 2);
  const budgetRSolve = tipBudget !== undefined ? tipBudget / Math.SQRT2 : undefined;
  const sideBoreRSolve = Math.max(cageBoreR, thickness / 2 + margin);
  // The candidate at a pitch radius, with the count and module picked exactly as
  // they always were — the budget buys the module and the module buys the count.
  // This deliberately does NOT reject an uncuttable or over-budget candidate:
  // those are `cuttable` and `fitsBudget`, which main.js's leg-count loop reads
  // to choose a different leg. An earlier version returned null for them and the
  // search collapsed at every radius where the budget bit, reporting "no pitch
  // radius" for a set that in fact solves from R ≈ 0.95 up.
  const shapeAt = (Rc) => {
    const mMax = budgetRSolve !== undefined ? (budgetRSolve - Rc) / 0.85 : Infinity;
    const t = mMax > 0 ? Math.max(preferTeeth, Math.ceil((2 * Rc) / mMax)) : 400;
    const mod = (2 * Rc) / t;
    const fw = Math.max(stockMin, mod * 2);
    const bev = bevelToothSpec({ module: mod, teeth: t, mateTeeth: t, faceWidth: fw,
      boreR: planetBoreR, quiet: true });
    return { R: Rc, teeth: t, module: mod, faceWidth: fw, bev };
  };
  // Two constraints, and BOTH BORES, because the side gear's is the binding one:
  // it must pass the arbor (0.55 as built) where a planet only passes its stub.
  //
  //  (1) the planet's inner end stands clear of the cage hub it sits against;
  //  (2) neither bore swallows the root cone at the SMALL end, where the blank
  //      is nearest the axis — the conical analogue of minGearTeeth's question,
  //      and exactly what the generator itself guards.
  //
  // What is deliberately NOT asserted here is a stock RIM between bore and root.
  // The first version of this solve demanded `≥ bore + stockMin` and no pitch
  // radius under the budget could meet it — but measured, the sheared blank it
  // replaces had 0.2747 of rim against the 0.3167 floor and has been shipping
  // that way, so the bar would have been a NEW one, imposed by this landing, and
  // breaking the layout to satisfy it would be paying for a section rule out of
  // P3. Sections are `stockFloor`'s judgement on the real mesh, as always; this
  // solve only refuses a blank with no material there at all.
  //  (3) and the tooth it cuts is at or above the §50 section floor. That is not
  //      an afterthought bolted on: without it the search returns the SMALLEST
  //      radius the two geometric constraints allow, which measured is R 0.930
  //      cutting a 0.1860 module against a 0.2016 floor — a set that clears its
  //      own bores and could not be cut. With it the search lands at R 1.008,
  //      which is where the flat-disc rule happened to put it (1.0181) for
  //      reasons that had nothing to do with any of this.
  const clearsBoth = (c) => c && c.bev.coneRi >= hubR + margin
    && Math.max(planetBoreR, sideBoreRSolve) < c.bev.coneRi * Math.sin(c.bev.thetaRoot)
    && c.module >= moduleMinSolve;
  let solved = null;
  for (let n = 1; n <= 600 && !solved; n++) { const c = shapeAt(n * 0.01); if (clearsBoth(c)) solved = c; }
  // A CANDIDATE DOES NOT NARRATE. `spiderSpec` is called once per leg count by
  // main.js's search, which expects most candidates to be rejected — so an
  // unsolved radius is REPORTED as `solvedR`, beside `cuttable`, `teethOk` and
  // `fitsBudget`, and the caller warns once about the leg count it could not
  // place. Warning here instead put one line per rejected leg into a boot that
  // standing rule 6 requires to be silent, and buried the one line that meant
  // something.
  const R = solved ? solved.R : planetBoreR + stockMin;
  // THE BUDGET IS SPENT ON THE SWEPT RADIUS, NOT THE TIP. A 45° cone's rim is a
  // circle standing one tip radius OFF the cage's axis as well as one tip
  // radius out along its own, so a planet's farthest point from that axis is
  // √2·tip — the same lesson as a rotor's footprint being its annulus rather
  // than its resting silhouette, one dimension down. Sizing to the tip put the
  // planets 1.63 into a corner that leaves 1.16 and told the siting solve 1.15.
  const budgetR = budgetRSolve;
  const moduleMax = budgetR !== undefined ? (budgetR - R) / 0.85 : Infinity;
  // A TOOTH IS A SECTION TOO, so the §50 floor reaches it. A standard tooth is
  // π·module/2 thick at the pitch line, and nothing in this movement is cut
  // thinner than stockMin — which puts a hard floor under the module and
  // therefore a ceiling on the count. Without it, a spec asked to fit a budget
  // it cannot fit will happily shrink the module until it does: this returned a
  // 114-tooth wheel at module 0.018 (0.007 mm teeth) and called it a solution.
  const moduleMin = moduleMinSolve;
  const teeth = solved ? solved.teeth : Math.max(preferTeeth, Math.ceil((2 * R) / moduleMax));
  const module = solved ? solved.module : (2 * R) / teeth;
  const faceWidth = solved ? solved.faceWidth : Math.max(stockMin, module * 2);
  // The side gears run OUTSIDE the cage's own wheel, not on the same shoulder:
  // their cones start at |z| equal to their bore, so a bore inside the wheel's
  // half-thickness puts the cone's inner edge inside the wheel's metal.
  const sideBoreR = sideBoreRSolve;
  // The blanks the builder will actually cut, so every extent below is READ
  // rather than re-derived. `moduleMax` above stays on the old 0.85-addendum
  // estimate on purpose: it is a PRE-solve used to choose the module before a
  // spec exists, and it is conservative in the safe direction — the conical
  // tip lands at coneR·sin θ_tip, inside that estimate on every member here
  // (1.1296 against 1.1912). The real reach is then measured, not assumed.
  const sideBevel = bevelToothSpec({ module, teeth, mateTeeth: teeth, faceWidth, boreR: sideBoreR, quiet: true });
  const planetBevel = bevelToothSpec({ module, teeth, mateTeeth: teeth, faceWidth, boreR: planetBoreR, quiet: true });
  const tipReach = planetBevel.tipR;
  return {
    module, sideTeeth: teeth, planetTeeth: teeth, faceWidth, margin, stockMin,
    cageBoreR, hubR, planetBoreR, sideBoreR, arborR, fit,
    solvedR: !!solved,   // false = no pitch radius met the three constraints; the caller warns
    // How far along its own axis the PLANET's bore reaches, which is what a
    // stub has to fill. TODO 138 Landing 2: the stub's length used to read
    // `planetBoreR + faceWidth - hubR`, which was the shear law again — at 45°
    // a bore of radius b sat at z = b, so the bore's radius doubled as its
    // axial position. With the bore shrunk to what a stub needs, that formula
    // collapsed the stub to 0.0609 (0.031 mm against a 0.12 floor).
    planetBoreOutZ: planetBevel.zBoreOut,
    R, planetR: R,
    pinR,                               // the stub is a section, not a fraction
    tipR: tipReach,
    // what the assembly actually SWEEPS about the cage's axis — the number the
    // siting solve and the budget must both be given
    sweptR: tipReach * Math.SQRT2,
    // half the axial extent of the CONES — what the z-stack above and below has
    // to be given. The sleeves start here, not at the apex: a side gear's hub
    // extends AWAY from the planets in a real differential, and running it
    // inward instead is what had the two sleeves meeting in the middle of the
    // gear set with the planets driven straight through them.
    //
    // TODO 138 Landing 2 — BOTH OF THESE READ THE BLANK NOW, and that is the
    // point of the change. Until then they restated `makeBevelGear`'s shear law
    // in prose here ("a vertex at radius r lands at z in [r, r + faceWidth]"),
    // a second copy of a law that lived in the builder — CLAUDE.md's recurring
    // defect, and the one that cost TODO 60 its 0.672 hole under leg B. The
    // conical blank is bounded by two CONE DISTANCES, so its farthest point
    // from the apex along the axis is where the bore meets the back cap,
    // z = √(coneR² − boreR²), and a sleeve butts on that same flat annulus.
    // One derivation, consumed twice, from the spec the builder itself cuts.
    //
    // TODO 67 — AND IT READS THE BLANK THAT IS CUT NOW, NOT THE ONE LANDING 2
    // CUT. `zBoreOut` was the farthest axial point while the back cap was a
    // chord of the coneR sphere; TODO 136's flat web then cut the blank between
    // two PLANES, and the band's own farthest point, coneR·cos θ_root, IS the
    // web's back plane `zWebHi` — so the side gears stop at zWebHi (1.1577 on
    // the default build, measured off the mesh) while this read zBoreOut
    // (1.3182) and the band carried 0.3105 of air where it says CLEAR_MARGIN.
    // And the band is the spider's, not the side gears': the PLANETS lie in
    // the cage's mid-plane with their axes across it, so what they put along
    // the cage axis is the radius they sweep about their own, `tipR` (1.1245;
    // a still mesh reads 1.1073 because no tooth happens to point straight
    // along the axis at rest). The reach is whichever is larger, read off the
    // two specs the builder cuts — the same rule as hubFaceZ below, the stale
    // copy TODO 220 removed one line further down.
    halfHeight: Math.max(sideBevel.zWebHi, planetBevel.tipR) + margin,
    // WHERE A HUB ACTUALLY SEATS, which is NOT halfHeight (TODO 60): halfHeight
    // carries the clearance margin and stands outboard of every point of metal,
    // so a sleeve ended there stops in mid-air.
    //
    // TODO 220 — and it is the blank's OWN back face, read from the spec the
    // builder cuts, never re-derived here. It read `zBoreOut` — right when
    // Landing 2 wrote it, because the blank's back cap was then a chord of the
    // coneR sphere and the bore ended on it. TODO 136's flat web (17387c21) then
    // cut the blank between the PLANES zWebLo and zWebHi, the bore's back end
    // moved in to zWebHi = coneR·cos θ_root, and this copy stayed put: both
    // leg pinions stood 0.1605 off their side gears' metal on a sleeve that
    // ended in air, a split §107 reported and nothing gated. `makeConicalGear`
    // destructures this same `zWebHi` to place its rings R4/R5, so the face a
    // sleeve butts on and the face the builder cuts are one number, and
    // main.js measures the cut mesh against it at boot.
    hubFaceZ: sideBevel.zWebHi,
    // §136/TODO 85: the floor must match the generator that cuts the member, and
    // the member is CONICAL now. minGearTeeth asks whether the cut root CIRCLE
    // clears the bore — a flat-disc question — and rejected these members at 10
    // teeth for it. A bevel's root is a CONE standing off the axis, so the
    // constraint is that the bore clears it at the SMALL end, which is what
    // bevelToothSpec guards and what this now reports.
    teethOk: planetBoreR < planetBevel.coneRi * Math.sin(planetBevel.thetaRoot),
    moduleMin,
    cuttable: module >= moduleMin - 1e-12,
    fitsBudget: module >= moduleMin - 1e-12
      && (tipBudget === undefined || tipReach * Math.SQRT2 <= tipBudget),
    // the differential relation itself, as a function rather than a comment
    carrierOf: (thetaA, thetaB) => (thetaA + thetaB) / 2,
    planetOf: (thetaA, thetaB) => -(thetaA - thetaB) / 2,
  };
}

// The cage IS the output wheel, and that is not a shortcut — it is the only
// place the output can leave from. A tube up the axis cannot work: the leg
// pinion above is concentric with it and must cross its radius, so the two
// occupy the same metal at every height. A real differential takes its drive
// off a rim at the gear set's own plane, carried on arms that pass BETWEEN the
// planets, and that is what this builds — a two-spoke wheel whose crossings
// are where the planets sit.
// §136 — `outMates` crosses the module boundary because it has to: the cage
// wheel meshes the FINGER PINION, whose count is a `main.js` constant this file
// cannot see. The caller holds both, so the caller declares the mesh; inventing
// a default here would cut a wheel against a wheel nobody chose.
export function makeSpiderDifferential({ spec, planets = 2, outModule, outTeeth,
                                         outMates, thickness, material }) {
  const mat = material || MATS.steel;
  const { module, sideTeeth, planetTeeth, faceWidth } = spec;
  if (!spec.solvedR)
    console.warn('spider differential: no pitch radius between 0.01 and 6 cuts a conical gear set that '
      + 'clears the cage hub, clears both bores at the small end, and holds the §50 section floor '
      + '— a LAYOUT finding, not a number to widen');
  if (!spec.teethOk)
    console.warn(`spider differential: the ${spec.planetBoreR.toFixed(3)} planet bore reaches its own `
      + `root cone at the small end — a planet with no metal between its hole and its teeth`);
  if (!spec.fitsBudget)
    console.warn(`spider differential: the cones reach ${spec.tipR.toFixed(3)}, outside the `
      + 'budget the surrounding metal leaves');

  const g = new THREE.Group();
  // One mount per gear: a group whose local +Z is that gear's own shaft
  // direction (makeBevelGear's convention), holding a SPIN group inside it so
  // the gear's rotation is always about its own axis whatever the mount did.
  const mount = (axis, teeth, bore, phase, mate) => {
    const m = new THREE.Group();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
    const spin = new THREE.Group();
    const gear = makeConicalGear({ teeth, module, mateTeeth: mate, faceWidth, boreR: bore, material: mat });
    gear.rotation.z = phase;
    spin.add(gear);
    m.add(spin);
    return { m, spin, gear };
  };

  // The cage: a two-spoke wheel at the gear set's plane. Its ARMS lie on ±X
  // (makeGear puts them on the crossing boundaries) and its two crossings are
  // the open ground on ±Y where the planets live.
  const cage = new THREE.Group(); cage.name = 'spiderCageSpin';
  const wheel = makeGear({
    module: outModule, teeth: outTeeth, mates: outMates, thickness,
    boreR: spec.cageBoreR, spokes: 2, material: MATS.brass,
    name: 'spiderCageWheel',   // §194: it meshes the finger pinion, so a row names it
  });
  wheel.traverse((o) => { if (o.isMesh && !o.name) o.name = 'spiderCageWheel'; });
  cage.add(wheel);

  // The two sides, on the cage's own axis, opening away from the shared apex.
  // They are INSIDE the cage group so the apex stays one point however the cage
  // turns; each carries only its angle relative to the cage, and pose() adds
  // the rest back.
  // a side gear's mate is a PLANET, and a planet's is a side — equal counts in
  // this spec, but the signature must not depend on that being true
  const A = mount(new THREE.Vector3(0, 0, -1), sideTeeth, spec.sideBoreR, 0, planetTeeth);
  const B = mount(new THREE.Vector3(0, 0, 1), sideTeeth, spec.sideBoreR, 0, planetTeeth);
  A.gear.children[0].name = 'spiderSideA';
  B.gear.children[0].name = 'spiderSideB';
  const sideA = A.spin, sideB = B.spin;
  sideA.name = 'spiderSideASpin'; sideB.name = 'spiderSideBSpin';
  cage.add(A.m, B.m);

  const planetSpins = [];
  for (let i = 0; i < planets; i++) {
    // …in the CROSSINGS, a quarter turn off the arms.
    const a = Math.PI / 2 + (i / planets) * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
    // from the cage hub out to the far end of the planet's bore — the span the
    // stub actually has to carry, read off the blank rather than inferred from
    // the bore's radius
    const stubLen = spec.planetBoreOutZ - spec.hubR;
    const stub = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.pinR, spec.pinR, stubLen, 12), mat);
    stub.name = `spiderStub${i}`;
    stub.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    stub.position.copy(dir).multiplyScalar(spec.hubR + stubLen / 2);
    cage.add(stub);
    const P = mount(dir, planetTeeth, spec.planetBoreR, Math.PI / planetTeeth, sideTeeth);
    P.gear.children[0].name = `spiderPlanet${i}`;
    cage.add(P.m);
    // EVERY planet takes the SAME spin about its OWN outward axis, which is
    // opposite senses in world for a pair on one line. That is not a fudge: a
    // 180° rotation about the cage axis maps planet i to planet i+1 and leaves
    // both side gears alone, so it is a symmetry of the whole assembly, and
    // under it an angular velocity about +X maps to one about −X of the same
    // magnitude. Signing them per index instead is the plausible-looking error.
    planetSpins.push(P.spin);
  }

  g.add(cage);
  g.userData.sideA = sideA;
  g.userData.sideB = sideB;
  g.userData.cage = cage;
  g.userData.wheel = wheel;
  g.userData.spec = spec;
  // Rule 2, made impossible to get wrong at the call site: one function poses
  // every member of the differential from its two inputs.
  g.userData.pose = (thetaA, thetaB) => {
    const c = spec.carrierOf(thetaA, thetaB);
    cage.rotation.z = c;
    // Side A's mount lays local +Z onto world −Z (it opens downward from the
    // apex), so a rotation about its own axis reads NEGATED in world; side B's
    // mount is the identity and does not. Get this pair the wrong way round
    // and the differential still turns — it just stops subtracting.
    sideA.rotation.z = -(thetaA - c);
    sideB.rotation.z = thetaB - c;
    const p = spec.planetOf(thetaA, thetaB);
    for (const s of planetSpins) s.rotation.z = p;
  };
  return g;
}

export function makeStarWheel({ radius, points, thickness, depth, boreR = 0.5 }) {
  const s = new THREE.Shape();
  const rootR = radius - depth;
  for (let i = 0; i < points; i++) {
    const aTip = (i / points) * Math.PI * 2;
    const aVal = ((i + 0.5) / points) * Math.PI * 2;
    if (i === 0) s.moveTo(Math.cos(aTip) * radius, Math.sin(aTip) * radius);
    else s.lineTo(Math.cos(aTip) * radius, Math.sin(aTip) * radius);
    s.lineTo(Math.cos(aVal) * rootR, Math.sin(aVal) * rootR);
  }
  s.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, boreR, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false, curveSegments: 1 });
  const mesh = new THREE.Mesh(geo, MATS.steel);
  mesh.name = 'star';
  return mesh;
}

// The tip cone's proportion: the apex stands off the outline's `reach` by
// this fraction of the half-width, so a caller that wants the APEX at a
// solved radius sets `reach = R − (W/2)·JUMPER_TIP_CONE_F`. Exported
// because the placement solve consumes it too (main.js' JMP_W and
// JMP_REACH) — it was a bare 0.9 at all three sites, free to drift apart
// from the outline it describes (TODO 89). NOT the same number as
// makeJumper's `width` default, which is only a fallback size and is
// unrelated.
export const JUMPER_TIP_CONE_F = 0.9;
// JUMPER — detent lever: pivot boss at the origin, tapered arm along +x
// ending in a V beak. Extruded 0-based; callers place and aim it.
export function makeJumper({ reach, thickness, width = 0.9 }) {
  const w2 = width / 2;
  // Outline kept as data so placement solvers work on the RENDERED shape
  // (mesh and solver share one source of truth — no bevel here, so the
  // outline is exact).
  const outline = [
    [0, w2],
    [reach * 0.6, w2 * 0.6],
    [reach - 0.01, w2 * 0.28],
    [reach + w2 * JUMPER_TIP_CONE_F, 0], // the V beak's point
    [reach - 0.01, -w2 * 0.28],
    [reach * 0.6, -w2 * 0.6],
    [0, -w2],
  ];
  const s = new THREE.Shape();
  outline.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false });
  const mesh = new THREE.Mesh(geo, MATS.blueSteel);
  mesh.name = 'jumperBeak';
  mesh.userData.outline = outline;
  return mesh;
}

// The click body alone (beak along +x, pivot hole at the origin end),
// extruded 0-based — callers place and aim it. Shared by the composite
// builder below and the plate-top click unit in main.js.
// ---------------------------------------------------------------------------
// Saw coupling — a Breguet-style one-way FACE coupling: two rings on one
// axis, each carrying N axial saw teeth, drive faces bearing in one relative
// sense and ramps camming the pair apart in the other. This is the stem's
// one-way in a real keyless works (winding pinion ⇄ sliding pinion), filed
// by timesim's TODO 50; the builder is deliberately MOVEMENT-INDEPENDENT so
// the alarm stem's instance of the same debt can consume it later.
//
// The spec is solved here (genevaSpec's pattern) and every quantity carries
// its constraint:
//   · toothH is DERIVED from the ramp angle, never chosen: the ramp must cam
//     decisively rather than marginally, so tan α = rampOverFriction · μ
//     (twice the friction cone by default — at the cone's edge camming and
//     jamming are the same event), and the rise across the ramp's own arc at
//     the mean radius is toothH = tan α · (2π·rMean/N) · rampFrac.
//   · valleyFrac > tipFrac ON PURPOSE: the tooth is narrower than its socket
//     by (valleyFrac − tipFrac) of a pitch, which is the coupling's BACKLASH
//     — under drive the faces bear and the ramps hold daylight, so the only
//     coplanar working contact is the pair the consumer declares. A
//     zero-backlash cut would seat ramp-on-ramp and face-on-face at once,
//     the coplanar-solids case every proximity instrument misreads.
//   · the same profile law feeds the BUILDER, the consumer's tick law and
//     any battery measure (sawCouplingLiftAt) — one arithmetic, so pose and
//     metal cannot disagree (§61/§99's rule).
// ---------------------------------------------------------------------------
// The SPEC and its two laws live in layout.js (the dimensions module) —
// layout's keyless solve needs the tooth height to place the sliding
// clutch's stroke, and geometry.js already imports layout, so the one
// arithmetic sits at the bottom of that edge. Re-exported here so builder
// consumers keep a single import surface.
import { sawCouplingSpec, sawProfileAt, sawCouplingLiftAt, sawSeatOffset, reserveSectorLoop } from './layout.js';
export { sawCouplingSpec, sawProfileAt, sawCouplingLiftAt, sawSeatOffset };
export { gearBevel, GEAR_HUB_H_F };   // TODO 209: a band between gears is cut against the bevel the builder adds

// The coupling ring as a closed, indexed solid: an annulus rIn..rOut of
// thickness baseT with the saw profile standing on its +Z face. Every body
// capped (the parity-raycast rule — an open mesh reads as a colliding one);
// the drive face falls out of the sweep naturally as the duplicated-azimuth
// quad where the profile steps. Mount the mate facing (π about a diameter);
// `sense: -1` mirrors the profile for a pair whose drive direction must run
// the other way without a flip.
// rIn/rOut overrides: the MATING ring of a pair is cut radially INSET (a
// male/female fit) so the two rings' cylindrical walls never share a
// surface — identical radii put both walls on one cylinder through the
// interleaved band, and coincident surfaces are the case every proximity
// instrument misarbitrates (the pair read as buried by its own interleave).
// The PROFILE still comes from the shared spec, so complementarity holds.
export function makeSawCoupling({ spec, baseT, material, sense = 1, name = 'sawCoupling',
                                  rIn = spec.rIn, rOut = spec.rOut }) {
  const { teeth } = spec;
  const pos = [], idx = [];
  const ring = [];                              // [{theta, z}] — duplicated theta at each drive face
  // KNOT-ALIGNED azimuth samples: the profile is piecewise linear, so a
  // sample set that lands exactly on its knees (valley→ramp, ramp→tip)
  // makes the built surface EQUAL to sawProfileAt everywhere, not a chord
  // of it — the law the tick and the battery read is the metal, to the
  // vertex. Uniform sampling would leave the knees proud of the law by a
  // chord's height, which is exactly the build-vs-law drift §99's relief
  // discipline exists to keep out.
  // Sample plan per tooth: the valley flat's midpoint, the ramp's facets
  // (knee-aligned), the tip flat's midpoint, the drive face's TOP at the
  // pitch boundary, and its BOTTOM a hairline of arc past it — §99's
  // faceRelief idiom. The lean does two jobs at once: the face stays a
  // real (near-vertical) surface instead of a duplicated azimuth, so
  // every quad in the sweep is non-degenerate — a zero-area sliver at a
  // duplicated azimuth flips the parity raycast that arbitrates every
  // boolean intersection, exactly the way an open mesh does (measured:
  // the cammed poses read BURIED by their own interleave, tracking
  // H − lift, with the metal 0.003 clear) — and it cuts the metal
  // strictly INSIDE the shared profile law, the conservative side for
  // every contact the instruments measure against it.
  const FACE_LEAN = 0.004; // rad of arc the face's foot trails its crest — a hairline, an order under any working tolerance
  const fr = [];
  fr.push(spec.valleyFrac / 2);                                 // valley flat
  const RSUB = 8;                                               // ramp facets (straight law — cosmetic count only)
  for (let s = 0; s <= RSUB; s++) fr.push(spec.valleyFrac + (s / RSUB) * spec.rampFrac);
  fr.push(1 - spec.tipFrac / 2);                                // tip flat
  for (let t = 0; t < teeth; t++) {
    for (const v of fr) {
      const theta = sense * ((t + v) / teeth) * Math.PI * 2;
      ring.push({ theta, z: baseT + sawProfileAt(spec, v) });
    }
    const thetaF = sense * ((t + 1) / teeth) * Math.PI * 2;
    ring.push({ theta: thetaF - sense * FACE_LEAN, z: baseT + spec.toothH }); // face crest, pulled the hairline BACK from the boundary (metal stays inside the law)
    ring.push({ theta: thetaF, z: baseT });                                   // face foot, on the pitch boundary
  }
  const S = ring.length;
  // TODO 115 — THE CUT'S OWN HAND, measured off the samples just laid rather
  // than echoed from `sense`. The ramp is the only long CLIMB in a tooth (the
  // drive face is a drop, at the pitch boundary), so the climb's direction in
  // theta IS the direction the coupling cams — and it is what a consumer has to
  // match its winding direction against. A consumer that asserts against the
  // argument it passed has asserted nothing.
  let sawHand = 0;
  {
    let acc = 0;
    for (let i = 0; i < S - 1; i++) {
      const dz = ring[i + 1].z - ring[i].z;
      if (dz > 0) acc += dz * Math.sign(ring[i + 1].theta - ring[i].theta);
    }
    sawHand = Math.sign(acc);
  }
  // 4 vertices per sample: (rIn,0) (rOut,0) (rOut,zTop) (rIn,zTop)
  for (const smp of ring) {
    const c = Math.cos(smp.theta), s = Math.sin(smp.theta);
    pos.push(rIn * c, rIn * s, 0, rOut * c, rOut * s, 0,
             rOut * c, rOut * s, smp.z, rIn * c, rIn * s, smp.z);
  }
  // TODO 123 — THE WINDING FOLLOWS THE SWEEP. These quads are written for a
  // ring traversed in INCREASING theta; at sense = −1 the traversal mirrors,
  // and an indexer that does not mirror with it builds the whole body
  // inside-out — culled invisible, while measuring solid to every
  // facing-agnostic instrument. That is not hypothetical: TODO 115 flipped
  // both stem saws to the reversed sense and they shipped inverted, caught
  // by meshIntegrity's inverted gate on its first run. Flipping each
  // triangle's order at negative sense is the mirror the sweep already took.
  const quad = sense >= 0
    ? (a, b, c, d) => { idx.push(a, b, c, a, c, d); }
    : (a, b, c, d) => { idx.push(c, b, a, d, c, a); };
  for (let i = 0; i < S; i++) {
    const j = (i + 1) % S;
    const A = i * 4, B = j * 4;
    quad(A + 1, A + 0, B + 0, B + 1);   // bottom cap (faces −z)
    quad(A + 2, A + 3, B + 3, B + 2);   // top surface / drive face
    quad(A + 0, A + 3, B + 3, B + 0);   // inner wall (faces −r)
    quad(A + 1, B + 1, B + 2, A + 2);   // outer wall (faces +r)
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material || MATS.steel);
  m.name = name;
  m.userData.sawHand = sawHand;    // TODO 115 — measured off the cut, for the consumer's assert
  return m;
}

export function makeClick({ radius, thickness }) {
  const clickL = radius * 0.8;
  const cw2 = radius * 0.11;
  const clickShape = new THREE.Shape();
  clickShape.moveTo(0, cw2);
  clickShape.lineTo(clickL * 0.55, cw2 * 0.7);
  clickShape.lineTo(clickL, cw2 * 0.15);
  clickShape.lineTo(clickL, -cw2 * 0.15);
  clickShape.lineTo(clickL * 0.55, -cw2 * 0.7);
  clickShape.lineTo(0, -cw2);
  clickShape.closePath();
  const clickGeo = new THREE.ExtrudeGeometry(clickShape, {
    depth: thickness,
    bevelEnabled: false,
  });
  const click = new THREE.Mesh(clickGeo, MATS.blueSteel);
  click.name = 'click';
  return click;
}

// ---------------------------------------------------------------------------
// COLUMN-WHEEL DRIVE (§163) — the two members that stand between a case
// pusher's straight stroke and a column wheel's index.
//
// The DRIVER pivots on the wheel's own arbor, so on the drive stroke it and
// the wheel turn together about one axis and there is no relative motion to
// foul. It is reached by a PIN IN A RADIAL SLOT: a radial slot makes the
// driver's angle the pin's AZIMUTH about that arbor, which is what fixes the
// pusher's offset (the consumer derives it — d = travel / (2·tan(step/2)) —
// and the slot's radii here are the pin's own reach over the stroke). Its
// second arm carries the PAWL's pivot post, which has to stand outside the
// saw's tip circle because it rises through the tooth band to reach it.
//
// The PAWL is a shaped member, not a bar. It is the only part of the driver
// inside the tooth annulus, and on the return it sweeps a whole tooth
// backwards relative to the wheel — out over one tip, into the next corner.
// A straight bar cannot do that (measured: it fouls at every workable pivot
// radius); the centreline that can is mapped through the swept free region
// and arrives here as data, so the metal and the measurement cannot drift
// apart. `userData.outline` is the cut shape, which is what an instrument
// should sweep — not a proxy for it.
// ---------------------------------------------------------------------------

// Thicken a centreline into a simple closed outline, MITRED at the joins.
// Mitring is exact for a polyline (the offset lines' intersection), unlike a
// round join it adds no sampling, and unlike a per-segment box it puts no
// corner outside the offset — the outline is exactly the half-plane
// intersection the segments define. The inner miter reaches w/sin(θ/2) into
// the corner, so a segment shorter than that would fold: asserted, because a
// folded outline extrudes into a solid nobody can measure.
export function thickenPolyline(nodes, w, name = 'polyline') {
  const n = nodes.length;
  const seg = [];
  for (let i = 0; i + 1 < n; i++) {
    const [x0, y0] = nodes[i], [x1, y1] = nodes[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    seg.push({ len, nx: -(y1 - y0) / len, ny: (x1 - x0) / len });
  }
  for (let i = 1; i + 1 < n; i++) {
    const a = seg[i - 1], b = seg[i];
    const d = 1 + a.nx * b.nx + a.ny * b.ny;
    const reach = w * Math.hypot(a.nx + b.nx, a.ny + b.ny) / d;
    if (reach > Math.min(a.len, b.len))
      console.warn(`§163: ${name}'s miter at node ${i} reaches ${reach.toFixed(3)} into segments of ${Math.min(a.len, b.len).toFixed(3)} — the outline folds`);
  }
  const side = (sgn) => {
    const out = [[nodes[0][0] + sgn * w * seg[0].nx, nodes[0][1] + sgn * w * seg[0].ny]];
    for (let i = 1; i + 1 < n; i++) {
      const a = seg[i - 1], b = seg[i];
      const d = 1 + a.nx * b.nx + a.ny * b.ny;
      out.push([nodes[i][0] + sgn * w * (a.nx + b.nx) / d, nodes[i][1] + sgn * w * (a.ny + b.ny) / d]);
    }
    out.push([nodes[n - 1][0] + sgn * w * seg[n - 2].nx, nodes[n - 1][1] + sgn * w * seg[n - 2].ny]);
    return out;
  };
  return side(1).concat(side(-1).reverse());
}

// The DRIVER: a hub bored for the wheel's arbor, one arm out to the pawl
// post's boss, and a radial SLOT cut in that arm for the pusher's pin. The
// outline is the hull of the two discs — the two external tangent lines plus
// each disc's own arc, which is the shape a lever between two bearings has.
export function makeColumnDriver({ boreR, hubR, arms, slot,
                                   thickness, material = MATS.blueSteel, name = 'columnDriver' }) {
  // The outline is the HULL OF DISCS: the hub, plus one tip disc per arm —
  // the shape a lever between bearings has.
  //
  // TODO 103 — IT USED TO BE CUT BY A RULE THAT CANNOT HOLD. The old
  // construction walked the arms in azimuth order and, per arm, emitted the
  // arm's tip arc and then a hub arc across to the next arm's tangent:
  //
  //     let a0 = a.az + th, a1 = nxt.az - thN;
  //     while (a1 < a0) a1 += Math.PI * 2;      // ← the defect
  //
  // `th = π/2 + asin((hubR − tipR)/reach)` is the right external-tangent
  // angle and is ALWAYS greater than π/2, so `th_a + th_b` always exceeds π.
  // A hub arc is exposed in a gap only when the gap is wider than that sum,
  // and the gaps around a driver sum to 2π — so **at most one gap can ever
  // show hub**, whatever the arms' azimuths and however many there are. The
  // loop emitted one arc per arm regardless, and `a1 < a0` — which is the
  // geometry saying "no hub between these two" — was read as a negative sweep
  // to be normalised, so the arc got drawn the long way round the back.
  // Measured on the shipped two-armed driver: 31 self-intersections, two hub
  // arcs overlapping across ≈164° of hub (TODO 100's sweep found it; the fork
  // in §175 was the same class).
  //
  // Note what the old assert below did NOT cover. `hubR > tipR` is the
  // condition the `asin` needs — it guards the ARITHMETIC — and it passed on
  // a folded outline every time. There is no spacing condition to assert in
  // its place, because there is no spacing that makes the old rule right.
  //
  // So the boundary is taken as what it was always described as: the convex
  // hull of the discs. Each disc is sampled and the hull of the cloud is
  // walked (monotone chain), which cannot self-intersect — a convex polygon
  // is simple by construction — and needs no case analysis about which gaps
  // show hub. The cost is that the tangents are now sampled rather than
  // closed-form; at DISC_SEGS the chord error is below 1.3e-3 u on the
  // largest disc here, against arcs the old code already sampled at 20
  // segments. An exact gift-wrap over the discs would remove even that, and
  // would be worth it only if a tangent ever became a working surface.
  const A = arms.slice().sort((a, b) => a.az - b.az);
  for (const a of A) if (hubR <= a.tipR) console.warn(`§163: ${name}'s hub ${hubR.toFixed(3)} is not larger than the tip ${a.tipR.toFixed(3)} of its arm at ${(a.az * 180 / Math.PI).toFixed(1)}° — the tangent construction assumes it`);
  const DISC_SEGS = 96;
  const discs = [{ cx: 0, cy: 0, r: hubR, what: 'hub' }];
  for (const a of A) discs.push({ cx: a.reach * Math.cos(a.az), cy: a.reach * Math.sin(a.az),
    r: a.tipR, what: `arm at ${(a.az * 180 / Math.PI).toFixed(1)}°` });
  const cloud = [];
  for (const d of discs) for (let i = 0; i < DISC_SEGS; i++) {
    const t = (2 * Math.PI * i) / DISC_SEGS;
    cloud.push([d.cx + d.r * Math.cos(t), d.cy + d.r * Math.sin(t)]);
  }
  // Monotone chain, wound CCW.
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const sorted = cloud.slice().sort((p, q) => (p[0] - q[0]) || (p[1] - q[1]));
  const lower = [], upper = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop(); upper.pop();
  const pts = lower.concat(upper);
  // A disc that never reaches the hull is an arm swallowed by the body — the
  // caller asked for a feature that does not exist in the metal, and no sweep
  // downstream can tell that from a part that was never asked for.
  for (const d of discs) {
    const onHull = pts.some(([x, y]) => Math.abs(Math.hypot(x - d.cx, y - d.cy) - d.r) < 1e-6);
    if (!onHull) console.warn(`§163/TODO 103: ${name}'s ${d.what} does not reach the outline — it is inside the hull of the others, so the arm was asked for and not cut`);
  }
  const shape = new THREE.Shape();
  pts.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  const bore = new THREE.Path();
  bore.absarc(0, 0, boreR, 0, Math.PI * 2, true);
  shape.holes.push(bore);
  // The SLOT: a capsule along its arm's azimuth, its ends the pin's own reach
  // at either end of the stroke. Traced rather than absarc'd so the hole stays
  // a polyline, and wound against the shape as a hole must be.
  const { az, inner, outer, halfW } = slot;
  const sp = [];
  const cap = (r, a0) => { for (let i = 0; i <= 12; i++) { const a = a0 + Math.PI * (i / 12); sp.push([r * Math.cos(az) + halfW * Math.cos(az + a), r * Math.sin(az) + halfW * Math.sin(az + a)]); } };
  cap(outer, -Math.PI / 2);
  cap(inner, Math.PI / 2);
  sp.reverse();
  const hole = new THREE.Path();
  sp.forEach(([x, y], i) => (i === 0 ? hole.moveTo(x, y) : hole.lineTo(x, y)));
  hole.closePath();
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.userData.outline = pts;
  mesh.userData.slot = { ...slot };
  // THE ARMS THE HULL WAS ACTUALLY CUT FROM (§226). Recorded for the same
  // reason `outline` is: a consumer that needs to know what this part HAS
  // should read it off the part, not keep a second copy. §66's schematic
  // tier drew two spokes from a hand-written pair and its comment said "two"
  // for as long as §192's third arm existed — the arm set was written down
  // twice and only one copy learned. A reader of this draws whatever the
  // builder cut, so a fourth arm needs no edit anywhere else.
  mesh.userData.arms = A.map((a) => ({ az: a.az, reach: a.reach, tipR: a.tipR }));
  return mesh;
}

// The PAWL: the mapped centreline thickened, with a bored pivot boss at one
// end and a rounded nose at the other. The nose's radius is the one the free
// region was mapped with — change it and the map no longer describes it.
export function makeColumnPawl({ nodes, pivot, nose, w, noseR, boreR, bossR, thickness,
                                 material = MATS.blueSteel, name = 'columnPawl' }) {
  // The PIVOT BORE is cut, not declared. The repo's older convention is to let
  // a lever's metal swallow its stud and name the overlap in
  // INTRA_UNIT_CONTACTS, and that is a real convention with rows behind it —
  // but here the joint's own running clearance is the number the §137 row
  // quotes, so a solid pawl would have the arithmetic claiming a fit the metal
  // does not have.
  //
  // Which means the ARM cannot run through the pivot. It is 2w across and the
  // post is wider than that, so a centreline through the origin puts the post
  // through the arm's flanks whatever hole is cut in it. The boss is the member
  // that carries the bore; the arm is CLIPPED off a disc of boreR + w around
  // the pivot, so its metal starts exactly where the bore ends, and the runs on
  // either side (the tail, and the arm proper) become their own bodies — still
  // one part, because each still laps well inside the boss.
  const clipR = boreR + w;
  const dOf = (q) => Math.hypot(q[0] - pivot[0], q[1] - pivot[1]);
  const runs = [];
  let cur = [];
  for (let i = 0; i < nodes.length; i++) {
    const inHere = dOf(nodes[i]) >= clipR;
    if (inHere) cur.push(nodes[i]);
    if (i + 1 === nodes.length) break;
    const inNext = dOf(nodes[i + 1]) >= clipR;
    if (inHere === inNext) continue;
    // bisect the crossing so the clipped end lands ON the disc
    let a = nodes[i], b = nodes[i + 1];
    for (let k = 0; k < 24; k++) {
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if ((dOf(m) >= clipR) === inHere) a = m; else b = m;
    }
    const cut = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (inHere) { cur.push(cut); runs.push(cur); cur = []; } else cur = [cut];
  }
  if (cur.length > 1) runs.push(cur);
  const bodies = runs.filter((r) => r.length > 1).map((r, i) => {
    const outline = thickenPolyline(r, w, `${name}#${i}`);
    const sh = new THREE.Shape();
    outline.forEach(([x, y], k) => (k === 0 ? sh.moveTo(x, y) : sh.lineTo(x, y)));
    sh.closePath();
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: thickness, bevelEnabled: false }), material);
    m.name = i === 0 ? `${name}Tail` : name;
    m.userData.outline = outline;
    m.userData.centreline = r;
    // TODO 137 — THE SECTION THE METAL HAS, declared, because a bent member's
    // geometry-local box is the bend's ENVELOPE and `stockFloor` reads its
    // smallest side as the stock. A body thickened ±w about a centreline is 2w
    // across IN the sheet and `thickness` through it; the box of this one is
    // 4.31 × 1.04 × `thickness`, so its minimum was the extrude depth, read
    // exactly at the floor, while the arm was 2w = a tooth's depth, 5% under it.
    // (The same remedy §169 gave the two swept springs, for the same reason.)
    m.userData.stockSection = Math.min(2 * w, thickness);
    return m;
  });
  if (bodies.length !== 2)
    console.warn(`§163: ${name}'s centreline clipped into ${bodies.length} runs around its bore, not the tail and the arm — the spring has nothing to bear on, or the arm is severed`);
  const end = nodes[nodes.length - 1];
  if (Math.hypot(nose[0] - end[0], nose[1] - end[1]) > w + noseR)
    console.warn(`§163: ${name}'s nose at (${nose}) is ${Math.hypot(nose[0] - end[0], nose[1] - end[1]).toFixed(3)} from its body's last node — more than w + noseR ${(w + noseR).toFixed(3)}, so the nose is not attached`);
  if (bossR <= clipR)
    console.warn(`§163: ${name}'s boss ${bossR.toFixed(3)} does not reach its clipped arms at ${clipR.toFixed(3)} — the pawl is three parts`);
  const bossShape = new THREE.Shape();
  bossShape.absarc(pivot[0], pivot[1], bossR, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(pivot[0], pivot[1], boreR, 0, Math.PI * 2, true);
  bossShape.holes.push(hole);
  const boss = new THREE.Mesh(new THREE.ExtrudeGeometry(bossShape, { depth: thickness, bevelEnabled: false }), material);
  boss.name = `${name}Boss`;
  const noseM = new THREE.Mesh(new THREE.CylinderGeometry(noseR, noseR, thickness, 16), material);
  noseM.name = `${name}Nose`;
  noseM.rotation.x = Math.PI / 2;
  noseM.position.set(nose[0], nose[1], thickness / 2);
  return { bodies, mesh: bodies[bodies.length - 1], tail: bodies[0], boss, nose: noseM, bore: boreR };
}

// ---------------------------------------------------------------------------
// HELICAL COMPRESSION SPRING (§164) — the pusher's return, and the first coil
// in this movement that is a helix rather than a planar spiral.
//
// Swept by hand rather than by TubeGeometry, for one reason: every TubeGeometry
// in this repo is built with `closed = false`, which leaves both ends OPEN, and
// an open mesh reads as a COLLIDING one — meshClearance guards its BVH
// near-zeros with a parity raycast, so an odd crossing count reports contact
// with parts nowhere near it (TODO 27 measured exactly that on the chain, at
// 3.7 units of separation). A spring threaded down the middle of the movement
// is the last part that should ship open, so this one caps both ends.
//
// The frame is built from the tangent and the OUTWARD RADIAL rather than by
// Frenet transport: a helix's Frenet normal points at the axis and rolls the
// section as the curve climbs, which twists a round wire harmlessly and would
// twist anything else. Built along local +z; the caller aims it.
export function makeHelicalSpring({ coilR, wireR, coils, length, material = MATS.blueSteel,
                                    name = 'helicalSpring', seg = 6, per = 10 }) {
  const N = Math.max(8, Math.round(coils * per));
  const at = (t) => {
    const a = coils * Math.PI * 2 * t;
    return [coilR * Math.cos(a), coilR * Math.sin(a), length * t];
  };
  const pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const [cx, cy, cz] = at(t);
    const e = 0.5 / N;
    const [ax, ay, az] = at(Math.min(1, t + e)), [bx, by, bz] = at(Math.max(0, t - e));
    let tx = ax - bx, ty = ay - by, tz = az - bz;
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    let rx = cx, ry = cy, rz = 0;                       // outward from the axis…
    const dp = rx * tx + ry * ty + rz * tz;             // …orthogonalised against the tangent
    rx -= dp * tx; ry -= dp * ty; rz -= dp * tz;
    const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const nx = ty * rz - tz * ry, ny = tz * rx - tx * rz, nz = tx * ry - ty * rx;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2, ca = Math.cos(a) * wireR, sa = Math.sin(a) * wireR;
      pos.push(cx + rx * ca + nx * sa, cy + ry * ca + ny * sa, cz + rz * ca + nz * sa);
    }
  }
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < seg; k++) {
      const a = i * seg + k, b = i * seg + (k + 1) % seg;
      const c = (i + 1) * seg + (k + 1) % seg, d = (i + 1) * seg + k;
      idx.push(a, b, c, a, c, d);
    }
  }
  const c0 = pos.length / 3; { const [x, y, z] = at(0); pos.push(x, y, z); }
  const c1 = pos.length / 3; { const [x, y, z] = at(1); pos.push(x, y, z); }
  for (let k = 0; k < seg; k++) idx.push(c0, (k + 1) % seg, k);
  for (let k = 0; k < seg; k++) idx.push(c1, N * seg + k, N * seg + (k + 1) % seg);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.userData.helix = { coilR, wireR, coils, length };
  // §169 — the STOCK this is wound from, for stockCensus: a swept wire's
  // geometry-local box is the coil's envelope, not its section.
  mesh.userData.stockSection = 2 * wireR;
  return mesh;
}

// §169 — A TORSION SPRING: a close-wound helix about a post, with one straight
// leg at each end. The mechanism it exists for is the column wheel's driving
// pawl, where the restoring moment has to act ABOUT the pawl's own pivot; a
// cantilever blade cannot, and §163's did the job through a bear arm off an
// anchor that (measured, §169) stood on nothing at all.
//
// Swept by hand for the same reason §164's compression coil is: every
// TubeGeometry in this file is built `closed = false` and so ships OPEN ends,
// which meshClearance's parity raycast reads as a collision with whatever
// shares its bounding box. Both ends are CAPPED here.
//
// The frame is PARALLEL TRANSPORT, not makeHelicalSpring's outward-from-the-
// axis radial. That reference is exact for a helix and degenerate for a
// straight leg pointing at the axis, and this path is not a helix — it is a
// leg, a helix and a leg. Transporting one normal along the whole path is the
// one rule that holds over all three.
//
// Close-wound, so the height is `coils · 2 · wireR` and the caller owns
// whether that fits its stratum. `coils` is an INTEGER here, which puts both
// leg roots at the same azimuth; a leg that has to end somewhere else is
// BENT, which is what a real torsion spring's legs do and what keeps the
// turn count — the thing the stratum is bought for — a whole number.
//
// Local frame: origin on the coil's axis in the plane of its BOTTOM end, z up
// the axis. `legA` / `legB` are POLYLINES in that frame, listed from the coil
// OUTWARD — one point for a straight leg, two or more for a bent one.
// A round wire swept along a polyline [[x, y, z], …] on a rotation-minimising
// frame, CAPPED at both ends (TODO 27: an open mesh reads as a colliding one):
// the torsion spring's sweep, lifted out whole so §310's seated gong wire is
// cut by the same law. Returns the raw position and index arrays.
export function sweptWireBuffers(path, wireR, seg) {
  // Drop any duplicate consecutive point: a zero-length segment has no
  // tangent, and the transport below would carry a NaN frame the whole way.
  const pts = path.filter((p, i) => i === 0
    || Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]) > 1e-9);
  const tan = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const L = Math.hypot(...v) || 1;
    return [v[0] / L, v[1] / L, v[2] / L];
  });
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (v) => { const L = Math.hypot(...v) || 1; return [v[0] / L, v[1] / L, v[2] / L]; };
  // seed a normal perpendicular to the first tangent, from whichever axis is
  // least parallel to it
  let seed = Math.abs(tan[0][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let nrm = unit(cross(tan[0], seed));
  const pos = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    if (i) {
      // rotate the carried normal by the same rotation that takes tan[i-1] to
      // tan[i] — the discrete rotation-minimising frame
      const ax = cross(tan[i - 1], tan[i]);
      const s = Math.hypot(...ax);
      if (s > 1e-12) {
        const k = unit(ax), th = Math.atan2(s, dot(tan[i - 1], tan[i])), c = Math.cos(th), sn = Math.sin(th);
        const kn = cross(k, nrm), kd = dot(k, nrm);
        nrm = unit([nrm[0] * c + kn[0] * sn + k[0] * kd * (1 - c),
                    nrm[1] * c + kn[1] * sn + k[1] * kd * (1 - c),
                    nrm[2] * c + kn[2] * sn + k[2] * kd * (1 - c)]);
      }
    }
    const bin = cross(tan[i], nrm);
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2, ca = Math.cos(a) * wireR, sa = Math.sin(a) * wireR;
      pos.push(pts[i][0] + nrm[0] * ca + bin[0] * sa,
               pts[i][1] + nrm[1] * ca + bin[1] * sa,
               pts[i][2] + nrm[2] * ca + bin[2] * sa);
    }
  }
  for (let i = 0; i + 1 < pts.length; i++)
    for (let k = 0; k < seg; k++) {
      const a = i * seg + k, b = i * seg + (k + 1) % seg;
      const c = (i + 1) * seg + (k + 1) % seg, d = (i + 1) * seg + k;
      idx.push(a, b, c, a, c, d);
    }
  const last = (pts.length - 1) * seg;
  const c0 = pos.length / 3; pos.push(...pts[0]);
  const c1 = pos.length / 3; pos.push(...pts[pts.length - 1]);
  for (let k = 0; k < seg; k++) idx.push(c0, (k + 1) % seg, k);
  for (let k = 0; k < seg; k++) idx.push(c1, last + k, last + (k + 1) % seg);
  return { pos, idx };
}
// …and as a geometry (§310 landing 2: the seated gong's wire).
export function makeSweptWireGeometry(path, wireR, seg = 12) {
  const { pos, idx } = sweptWireBuffers(path, wireR, seg);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
export function makeTorsionSpring({ coilR, wireR, coils, startAz = 0, sense = 1,
                                    legA = [], legB = [], material = MATS.blueSteel,
                                    name = 'torsionSpring', seg = 6, per = 24 }) {
  const height = coils * 2 * wireR;
  const azOf = (t) => startAz + sense * coils * Math.PI * 2 * t;
  const N = Math.max(16, Math.round(coils * per));
  const path = [];
  const coilPt = (t) => [coilR * Math.cos(azOf(t)), coilR * Math.sin(azOf(t)), height * t];
  for (let i = legA.length - 1; i >= 0; i--) path.push([...legA[i]]);   // listed coil-outward, walked inward
  for (let i = 0; i <= N; i++) path.push(coilPt(i / N));
  for (const q of legB) path.push([...q]);
  const { pos, idx } = sweptWireBuffers(path, wireR, seg);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  // The DEVELOPED LENGTH of the coil alone, accumulated along the very
  // polyline that was swept rather than re-integrated from πDn — one
  // sampling, one answer (makeHairspring's rule). It is what the caller's
  // rate solve turns on, so the two cannot drift.
  let devLen = 0;
  for (let i = 1; i <= N; i++) {
    const a = coilPt((i - 1) / N), b = coilPt(i / N);
    devLen += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  mesh.userData.torsion = { coilR, wireR, coils, height, devLen, startAz, sense };
  mesh.userData.stockSection = 2 * wireR;   // §169 — see makeHelicalSpring: the wire, not the envelope
  return mesh;
}

// `reverse` mirrors the saw (teeth lean the other way): a ratchet's
// orientation is not a style — the RAMP must be the flank the working
// direction climbs and the steep FACE the flank that catches the reverse,
// and which way round that is depends on the consumer's own drive sign.
// §101 added it when the alarm arbor's ratchet measured BACKWARD: winding
// climbed the face and slid down the ramp, and no instrument gates
// one-way-ness, so every check stayed green while the saw ran inverted.
// The mirror maps (x, y) → (x, −y) with the point order reversed, so the
// outline still winds the same way and the extrude's normals are untouched.
// `sense`: which train this saw turns with — MOVEMENT_SENSE for the going
// side, ALARM_SENSE for the alarm's own motor (layout.js says why they are
// two). The `reverse` flag keeps its meaning against whichever it is given.
// The saw's OUTLINE alone, as [x, y] points — the polygon makeRatchetAndClick
// cuts, published so a caller can solve against a cut before it makes one (the
// maintaining ring's tooth count is chosen from its click's ride on this very
// polygon, §339). One law: makeRatchetAndClick cuts exactly this.
export function ratchetOutline({ radius, teeth = 24, reverse = false, sense = MOVEMENT_SENSE, depthF = 0.2 }) {
  const outline = [];
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const a1 = ((i + 0.72) / teeth) * Math.PI * 2;
    outline.push([Math.cos(a0) * radius * (1 - depthF), Math.sin(a0) * radius * (1 - depthF)]);   // TODO 219: depth a caller's fraction (the maintaining ring scales it with its pitch)
    outline.push([Math.cos(a1) * radius, Math.sin(a1) * radius]);
  }
  // TODO 115 — `reverse` means "against this train's running direction", so
  // the mirror it applies is XORed with that train's `sense`. The flag keeps
  // its meaning for every caller; what changes is which cut it produces.
  if (reverse !== (sense < 0)) { for (const p of outline) p[1] = -p[1]; outline.reverse(); }
  return outline;
}

export function makeRatchetAndClick({ radius, teeth = 24, thickness, includeClick = true, squareBore = null, reverse = false,
                                      sense = MOVEMENT_SENSE, depthF = 0.2 }) {
  const g = new THREE.Group();
  const rShape = new THREE.Shape();
  const outline = ratchetOutline({ radius, teeth, reverse, sense, depthF });
  // TODO 115 GUARD — a saw is handed on purpose: the RAMP is the flank the
  // working direction climbs and the steep FACE is the one that catches the
  // reverse. Measured off the outline just built rather than from `reverse`,
  // so the assert reads the metal and not the argument that shaped it.
  //
  // Tooth 0 runs from its root at a0 to its tip at a1 = (0.72/teeth)·2π, so an
  // unreversed saw's tip sits at POSITIVE azimuth from its root — the ramp
  // climbing in +z, the movement's sense. `reverse` mirrors that, which is
  // what a saw driven the other way needs, and `SENSE_REL` is the relation
  // each caller is declaring by passing it.
  //
  // Read ORDER-INDEPENDENTLY, which the first version of this was not: it took
  // outline[0] and outline[1] as root and tip, and `reverse` above mirrors the
  // points AND reverses their order, so on a reversed saw those two indices are
  // a tip and the previous root. It duly fired on the one reversed caller in
  // the movement — the guard was wrong, not the metal. Fold every point into
  // ONE pitch window instead and take the radius-weighted mean azimuth: a saw's
  // mass sits on the ramp side of its window, and mirroring moves it to the
  // other side, whatever order the points arrive in.
  {
    const SENSE_REL = reverse ? -1 : +1;   // the flag IS the declaration; this checks the cut matches it
    const pitchA = (Math.PI * 2) / teeth;
    let rMin = Infinity;
    for (const [x, y] of outline) rMin = Math.min(rMin, Math.hypot(x, y));
    let wsum = 0, asum = 0;
    for (const [x, y] of outline) {
      const w = Math.hypot(x, y) - rMin;                 // radial excess: the tooth, not the rim
      if (!(w > 0)) continue;
      let a = Math.atan2(y, x) % pitchA;
      if (a < 0) a += pitchA;                            // fold into one pitch window
      wsum += w; asum += w * a;
    }
    const lean = wsum > 0 ? Math.sign(asum / wsum - pitchA / 2) : 0;
    if (lean !== SENSE_REL * sense)
      console.warn(`§115 ratchet(teeth=${teeth}, reverse=${reverse}): the tooth leans ${lean > 0 ? '+' : '-'}ve in its pitch window but sense ${sense} with reverse=${reverse} demands ${SENSE_REL * sense} — the click would ride the cliff instead of the ramp`);
  }
  rShape.moveTo(outline[0][0], outline[0][1]);
  for (let i = 1; i < outline.length; i++) rShape.lineTo(outline[i][0], outline[i][1]);
  rShape.closePath();
  const ratHole = new THREE.Path();
  if (squareBore != null) {
    // Square hole for a filed arbor square (drive fit + 0.03 assembly play).
    const h = (squareBore + 0.03) / 2;
    ratHole.moveTo(-h, -h);
    ratHole.lineTo(-h, h);
    ratHole.lineTo(h, h);
    ratHole.lineTo(h, -h);
    ratHole.closePath();
  } else {
    ratHole.absarc(0, 0, radius * 0.28, 0, Math.PI * 2, true);
  }
  rShape.holes.push(ratHole);
  const ratGeo = new THREE.ExtrudeGeometry(rShape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 2,
  });
  const ratchet = new THREE.Mesh(ratGeo, MATS.steel);
  ratchet.name = 'ratchet';
  g.add(ratchet);
  if (!includeClick) {
    // §99 — the saw's OUTLINE, exported the way the column wheel's is: a
    // caller derives its click's parked kiss by casting against the same
    // polygon the teeth were cut from (a park measured once is valid only
    // at the azimuth it was measured at), and a caller that wants the
    // schematic to draw the CUT rather than a pitch-circle claim builds its
    // userData.profile from this. Root→tip chord over 0.72 of the pitch,
    // face over the last 0.28 — main.js's sawRadiusAt is the analytic twin
    // (a `reverse` cut mirrors the mapping's sign, not the shape function).
    g.userData.ratchetPoly = outline.map((p) => [p[0], p[1]]);
    g.userData.r = radius;
    g.userData.teeth = teeth;
    return g;
  }

  // Click / pawl — pivoted just outside the ratchet, beak seated in a valley.
  // Click sits BELOW the ratchet, on the wheel side — where the part that
  // carries it (great wheel / barrel lid) actually is.
  const click = makeClick({ radius, thickness: thickness * 0.75 });
  click.name = 'barrelClickPawl'; // TODO 11 triage: an integral click is spring-tempered pawl stock — declared, not thickened
  click.geometry.translate(0, 0, -thickness * 0.9);
  click.position.set(radius * 1.28, 0, 0);
  click.rotation.z = Math.PI * 0.778; // aim the beak at the valley point
  g.add(click);
  const cw2 = radius * 0.11;
  const clickScrew = new THREE.Mesh(
    new THREE.CylinderGeometry(cw2 * 1.1, cw2 * 1.1, thickness * 1.2, 12),
    MATS.blueSteel
  );
  clickScrew.rotation.x = Math.PI / 2;
  clickScrew.position.set(radius * 1.28, 0, -thickness * 1.4);
  g.add(clickScrew);

  g.userData.r = radius;
  g.userData.teeth = teeth;
  return g;
}

// ---------------------------------------------------------------------------
// Fusee — the torque-equalising cone. A helically-grooved cone: the chain
// pulls at the SMALL radius when the spring is strong (fully wound) and pays
// off toward the LARGE radius as it weakens, so torque delivered to the
// train stays level. Base face at z=0, cone rising +Z, small end up.
// userData: rSmall, rLarge, height, grooveTurns, groove (the cut's closures).
// ---------------------------------------------------------------------------

// grooveW / grooveD / bandZ0 / bandSpan (§61): the CUT groove the chain
// rides. envR (TODO 40 row 1): the land-crest envelope r(f) over the band,
// the equalisation's own curve, so the cut is the law and not a restatement
// of it. The groove centreline lies ON the envelope; the floor is cut
// grooveD inside it (one plate half-width, so the chain's inner edge rides
// the floor and its outer half stands proud of the land, as on the real
// thing); grooveW is the channel's width along the axis, the plate stack
// plus a seating clearance.
//
// §254 (TODO 208) — THE GROOVE IS CUT THE WAY A FUSEE ENGINE CUTS IT. A fusee
// engine feeds a square-nosed tool radially while the blank turns and the
// carriage advances one pitch a turn, so at every azimuth the groove's floor
// is FLAT across the tool's width: a helical shelf at radius rf(f) = env(f) −
// grooveD, walled by the uncut cone on both sides (the lower wall always,
// the upper wall wherever the cone's own flank has not already fallen inside
// the tool's radius, which is the one-wall bound |dr/dz| ≤ grooveD/(gw/2)
// the caller asserts). An upright chain — pins parallel to the arbor, the
// plates on edge in the channel — seats on that shelf with no daylight at
// all, because the shelf is flat under the whole stack.
//
// The tool is WIDER than the stack, by an amount the caller derives: the
// channel's walls are helicoids (at one azimuth both stand at one z whatever
// the radius), and a flat plate lying along the helix twists out of such a
// channel by a·b·lead/(r·(r − b)) at a corner (a, b) — main.js's
// plateTwistAllow. And the cut starts a LEAD of `leadTurns` BEFORE f = 0: the
// chain is hooked at f = 0 and the hook link's rear metal (its plate end and
// the end rivet's head) lies behind the joint along the chord, so the engine
// plunges that much earlier and the channel continues the same helix down
// into the collar. The lead is rounded UP to a whole station (FUSEE_RIBBON_NAZ
// per turn) so the plunge wall is a station the ribbon already owns, and the
// published closures read the lead as cut.
//
// The build it replaces lathed the floor as a SURFACE OF REVOLUTION, floorAt(z),
// and no revolve can carry a helical shelf: a revolved floor is sloped across
// the groove's width wherever the flank is, so an upright stack gapped 2h·m
// off it and §124 leaned every wrap link into the flank to close the daylight
// — up to 63.43° — which bent the chain about an axis up to 63° from its own
// pins and twisted it 16–35° per joint against a running fit worth 4.5°
// (TODO 76, TODO 208). The lean was the revolve's artefact. With the shelf
// cut as the engine cuts it the chain stands upright, the twist is gone, and
// the relief, the tilt law, the lie-flat ceiling and the funded down-reach
// all go with it.
//
// THE MESH. The surface R(a, z) is built as a RIBBON along the helix: one
// strip per helix station f, covering the groove's window [z_g(f) − gw/2,
// z_g(f) + gw/2] at the flat floor plus the LAND above it up to the next
// turn's window, which is the strip of f + 1/grooveTurns at the same azimuth.
// A strip's top edge is therefore the next turn's foot — the same integer
// station index, one turn on, evaluated by the same expression — so adjacent
// turns share vertices exactly and the ribbon is one manifold sheet. The
// collar under the first turn and the runout over the last are the SAME
// construction with the window left uncut (virtual turns, envelope at the
// window's edges), clipped to the base and tip planes: a clipped point lands
// where the cut's surface actually meets that plane (the floor radius where a
// real window reaches it, the envelope elsewhere), so every clipped vertex of
// a station coincides and the degenerate triangles that leaves are stripped
// before the geometry is handed out. The groove's two END WALLS — the tool's
// plunge at f = 0 and its exit at f = 1 — are the only faces the ribbon does
// not make by itself: at those two azimuths the real strip and the virtual
// strip differ by exactly the window's cross-section, and that quad is sewn
// between vertices both already own.
//
// userData.groove publishes the cut's own closures so the §61 seating and
// float instruments measure the metal the lathe made rather than a
// re-derivation kept in step: floorAt(z, az) is R(az, z) itself — the shelf
// inside a window, the land outside it — and floorR(f) the shelf radius at
// band fraction f. Both take CONE-LOCAL coordinates; az is required, because
// since §254 the floor is not a function of z alone. setGrooveClock(az)
// rotates the whole cut about the arbor after the fact (main.js knows the
// clocking only once the drum's station and the arbor's full-wind phase
// exist), and the closures follow it.
export const FUSEE_RIBBON_NAZ = 96;     // stations per turn: a 5.47-radius ring facets at 0.003 of sagitta, an order under the §61 slack
export function makeFusee({ rSmall, rLarge, height, grooveTurns = 5,
                            grooveW, grooveD, bandZ0, bandSpan, envR = null, leadTurns = 0 }) {
  const g = new THREE.Group();
  const env = envR || ((f) => rLarge + (rSmall - rLarge) * f); // land-crest envelope over the band
  const G = grooveTurns;
  const pitch = bandSpan / G;
  const hw = grooveW / 2;
  const NAZ = FUSEE_RIBBON_NAZ;
  // The plunge lead, in stations (rounded up: the plunge wall is sewn at a
  // station) and in band fraction. The caller is expected to hand a lead
  // already on a station; a fractional one is cut long and warned about.
  const iLead = -Math.ceil(leadTurns * NAZ - 1e-9);
  if (Math.abs(leadTurns * NAZ + iLead) > 1e-9)
    console.warn(`fusee: plunge lead ${leadTurns.toFixed(5)} turns is not a whole station of ${NAZ} — cut as ${(-iLead / NAZ).toFixed(5)}`);
  const leadTurnsCut = -iLead / NAZ;
  const fLead = leadTurnsCut / G;         // the cut runs over f ∈ [−fLead, 1)
  const zTip = height - 0.02;            // the tip face; the groove runs out through it, as cut threads do
  const rTipFlat = rSmall * 0.45;         // the tip's small flat, inside every groove radius
  const clampF = (f) => Math.min(Math.max(f, 0), 1);
  const envZ = (z) => env(clampF((z - bandZ0) / bandSpan)); // the land surface: collar and runout continue the band's ends
  const floorR = (f) => env(Math.max(f, 0)) - grooveD;      // the tool's radius on pass f — FLAT across the window; the lead continues the plunge radius
  // TODO 115 — the helix's hand. One line lays it (the direction guard
  // mutates this line and expects the hand assert below to fire): azimuth
  // advances with z in the movement's own sense, because the chain pays off
  // the fusee as the train turns it.
  let clock = 0;                          // the groove's start azimuth, cone-local (setGrooveClock)
  const azAt = (f) => {
    const t = f;
    const a = MOVEMENT_SENSE * t * grooveTurns * Math.PI * 2;
    return clock + a;
  };
  const zgAt = (f) => bandZ0 + bandSpan * f;
  // The REAL pass whose window holds (az, z), or null: f ∈ [−fLead, 1) — the
  // tool cuts from the plunge, the lead before the hook's station f = 0, up
  // to its exit at f = 1, and the exit station itself belongs to the strip
  // that ends there, never to the one after it (the end wall is sewn between
  // the two).
  const passAt = (az, z) => {
    let frac = (MOVEMENT_SENSE * (az - clock)) / (Math.PI * 2);
    frac -= Math.floor(frac);
    const k = Math.round((z - bandZ0) / pitch - frac);
    const f = (frac + k) / G;
    if (f < -fLead || f >= 1) return null;
    if (Math.abs(z - zgAt(f)) > hw) return null;
    return f;
  };
  const surfaceR = (az, z) => {
    const f = passAt(az, z), rl = envZ(z);
    return f === null ? rl : Math.min(rl, floorR(f));
  };
  const floorAt = (z, az) => {
    if (typeof az !== 'number') throw new Error('fusee floorAt(z, az): the §254 cut is helical, so the floor needs the azimuth too');
    return surfaceR(az, z);
  };
  // How far a point at (az, z, r) must travel to leave the cone's metal by the
  // SHORTEST way, for a point that stands in the LAND (outside every window):
  // out radially to the land (floorAt − r), or along the axis to the nearest
  // window's edge and then out to its shelf, whichever is less. A window has
  // walls — vertical, at the helicoid — so a vertex a micron past one is a
  // micron into the wall, not the wall's whole height; floorAt alone reads it
  // as the height (a cliff), which was the right answer only for a floor that
  // was a function of z. A point inside a window has no axial way out (the
  // walls are metal on both sides), so it reads Infinity and its depth is the
  // shelf's, floorAt − r.
  const exitDepth = (az, z, r) => {
    if (passAt(az, z) !== null) return Infinity;
    let frac = (MOVEMENT_SENSE * (az - clock)) / (Math.PI * 2);
    frac -= Math.floor(frac);
    const k0 = Math.round((z - bandZ0) / pitch - frac);
    let best = Infinity;
    for (let k = k0 - 1; k <= k0 + 1; k++) {
      const f = (frac + k) / G;
      if (f < -fLead || f >= 1) continue;
      const axial = Math.max(Math.abs(z - zgAt(f)) - hw, 0);
      const radial = Math.max(floorR(f) - r, 0);
      const d = Math.hypot(axial, radial);
      if (d < best) best = d;
    }
    return best;
  };

  // ---- the ribbon --------------------------------------------------------
  const NL = 6;                           // land samples between a window's top and the next turn's foot
  // Station i ↔ f = i / (NAZ·G); a strip's foot is zFoot(i), its top edge is
  // zFoot(i + NAZ) — the next turn's foot by the SAME expression on the same
  // integer, which is what makes adjacent turns share vertices bit for bit.
  const fAt = (i) => i / (NAZ * G);
  const zFoot = (i) => bandZ0 + bandSpan * (i / (NAZ * G)) - hw;
  // The station's azimuth is reduced to its turn FIRST: a turn later is the
  // same azimuth plus 2π, which cos/sin do not round back to the same bits,
  // and a vertex that is not bit-equal to its twin on the turn below is not
  // welded to it — a seam the eye never sees and the parity ray falls through.
  const azStation = (i) => azAt((((i % NAZ) + NAZ) % NAZ) / (NAZ * G));
  // Virtual turns: enough below the band that the lowest strip's feet all
  // sit under the base plane, enough above that the highest strip's feet all
  // sit over the tip plane — every point past a plane clips onto it.
  const kMin = Math.min(Math.floor((hw - bandZ0) / pitch) - 1, Math.floor(iLead / NAZ) - 1);
  const kUp = Math.ceil((zTip - bandZ0 + hw) / pitch) - G;
  // The clip radius at a plane: where a REAL window reaches the plane at this
  // station the cut's own floor, else the land. A real strip at the groove's
  // exit station (f = 1 exactly) asks its own window, because passAt's
  // half-open range hands that azimuth to the turn after it on purpose.
  const clipR = (i, zc, real) => {
    if (real && Math.abs(zc - zgAt(fAt(i))) <= hw) return Math.min(envZ(zc), floorR(fAt(i)));
    return surfaceR(azStation(i), zc);
  };
  const pos = [], idx = [];
  const vkey = new Map();                 // exact-position weld: coincident vertices become one index
  const vert = (x, y, z) => {
    const X = Math.fround(x), Y = Math.fround(y), Z = Math.fround(z);
    const key = `${X},${Y},${Z}`;
    let v = vkey.get(key);
    if (v === undefined) { v = pos.length / 3; vkey.set(key, v); pos.push(X, Y, Z); }
    return v;
  };
  const station = (i, real) => {
    const az = azStation(i), ca = Math.cos(az), sa = Math.sin(az);
    const f = fAt(i);
    const zLo = zFoot(i), zHi = zLo + 2 * hw, zTop = zFoot(i + NAZ);
    const rf = real ? floorR(f) : null;
    const pts = [];
    const push = (r, z) => {
      if (z < 0) { r = clipR(i, 0, real); z = 0; }
      else if (z > zTip) { r = clipR(i, zTip, real); z = zTip; }
      pts.push(vert(ca * r, sa * r, z));
    };
    push(envZ(zLo), zLo);                                     // the lower wall's foot, on the land
    push(real ? Math.min(envZ(zLo), rf) : envZ(zLo), zLo);   // …down to the shelf
    push(real ? Math.min(envZ(zHi), rf) : envZ(zHi), zHi);   // the shelf, flat across the window
    push(envZ(zHi), zHi);                                     // the upper wall, where the flank still stands
    for (let m = 1; m <= NL; m++) {                           // the land up to the next turn's foot
      const z = zHi + (zTop - zHi) * (m / (NL + 1));
      push(envZ(z), z);
    }
    return pts;
  };
  const P = 4 + NL;                       // points per station
  const quad = (a, b, c, d) => { idx.push(a, b, c, a, c, d); };
  // A ribbon from station i0 to i1 inclusive; quads between consecutive
  // stations. Winding: with azimuth advancing in MOVEMENT_SENSE the outward
  // normal of (prev, next, next+1, prev+1) flips with the sense, so the
  // order follows it (makeSawCoupling's rule — the land ring once built
  // inside-out at sense −1 and culled invisible).
  const ribbon = (i0, i1, real) => {
    let prev = station(i0, real);
    for (let i = i0 + 1; i <= i1; i++) {
      const next = station(i, real);
      for (let p = 0; p + 1 < P; p++) {
        if (MOVEMENT_SENSE >= 0) quad(prev[p], next[p], next[p + 1], prev[p + 1]);
        else quad(next[p], prev[p], prev[p + 1], next[p + 1]);
      }
      prev = next;
    }
    return prev;
  };
  if (zgAt(-fLead) - hw < -1e-9)
    console.warn(`fusee: the bottom groove opens out the base (window foot ${(zgAt(-fLead) - hw).toFixed(3)} under z = 0 at the plunge) — the collar is derived to carry a whole lower wall under the lead, and the base ring is built on that`);
  ribbon(kMin * NAZ, iLead, false);             // the collar: virtual turns, windows uncut, clipped at the base
  ribbon(iLead, G * NAZ, true);                 // the groove, plunge (the lead's start) to exit
  ribbon(G * NAZ, (G + kUp) * NAZ, false);      // the runout: virtual turns clipped at the tip
  // The two end walls, sewn between vertices both strips already own: at the
  // plunge (f = −fLead) the real strip's shelf points against the virtual
  // strip's envelope points at the same z; at the exit (f = 1) likewise, the
  // window there clipped by the tip.
  {
    const s0r = station(iLead, true), s0v = station(iLead, false);
    const s1r = station(G * NAZ, true), s1v = station(G * NAZ, false);
    // plunge wall faces +sense (the groove lies on its +sense side); exit wall −sense
    if (MOVEMENT_SENSE >= 0) {
      quad(s0v[1], s0r[1], s0r[2], s0v[2]);
      quad(s1r[1], s1v[1], s1v[2], s1r[2]);
    } else {
      quad(s0r[1], s0v[1], s0v[2], s0r[2]);
      quad(s1v[1], s1r[1], s1r[2], s1v[2]);
    }
  }
  // Base and tip. The rings are the clipped points themselves (the same
  // vertices, by the weld); the tip chamfers to its small flat and both
  // close with a fan. Winding by the sense, as above.
  {
    const cBase = vert(0, 0, 0), cTip = vert(0, 0, height);
    const base = [], tipRing = [], tipFlat = [];
    for (let j = 0; j < NAZ; j++) {
      const i = kMin * NAZ + j;                 // any station at this azimuth: clipR reads the azimuth, not the turn
      const az = azStation(i), ca = Math.cos(az), sa = Math.sin(az);
      const rb = clipR(i, 0, false), rt = clipR(i, zTip, false);
      base.push(vert(ca * rb, sa * rb, 0));
      tipRing.push(vert(ca * rt, sa * rt, zTip));
      tipFlat.push(vert(ca * rTipFlat, sa * rTipFlat, height));
    }
    for (let j = 0; j < NAZ; j++) {
      const k = (j + 1) % NAZ;
      if (MOVEMENT_SENSE >= 0) {
        idx.push(cBase, base[k], base[j]);
        quad(tipRing[j], tipRing[k], tipFlat[k], tipFlat[j]);
        idx.push(cTip, tipFlat[j], tipFlat[k]);
      } else {
        idx.push(cBase, base[j], base[k]);
        quad(tipRing[k], tipRing[j], tipFlat[j], tipFlat[k]);
        idx.push(cTip, tipFlat[k], tipFlat[j]);
      }
    }
    // Where the groove exits through the tip, the tip face steps radially at
    // the exit azimuth — from the shelf's radius on the station before the
    // seam to the land's radius after it. The ring carries one vertex per
    // azimuth, so that step is one sliver the chamfer quads cannot make: the
    // triangle between the last pre-seam ring point, the exit strip's clipped
    // shelf corner, and the post-seam ring point, on the tip plane.
    const exitHi = zgAt(1) + hw;
    if (exitHi > zTip) {
      const sr = station(G * NAZ, true);
      if (MOVEMENT_SENSE >= 0) idx.push(tipRing[NAZ - 1], tipRing[0], sr[2]);
      else idx.push(tipRing[NAZ - 1], sr[2], tipRing[0]);
    }
  }
  // Strip the degenerate triangles the clipping leaves (two or three of a
  // triangle's corners welded to one vertex, or three collinear): they carry
  // no surface, and §77's census counts every one of them (TODO 74).
  const kept = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (a === b || b === c || a === c) continue;
    const ax = pos[3 * b] - pos[3 * a], ay = pos[3 * b + 1] - pos[3 * a + 1], az = pos[3 * b + 2] - pos[3 * a + 2];
    const bx = pos[3 * c] - pos[3 * a], by = pos[3 * c + 1] - pos[3 * a + 1], bz = pos[3 * c + 2] - pos[3 * a + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    if (nx * nx + ny * ny + nz * nz < 1e-18) continue;
    kept.push(a, b, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(kept);
  geo.computeVertexNormals();
  const cone = new THREE.Mesh(geo, MATS.brass);
  cone.name = 'fuseeCone';
  g.add(cone);

  // TODO 115 GUARD — the groove is a HELIX and a helix has no mirror axis, so
  // the chain can only sit in it from one side. The hand is read off the laid
  // stations — azimuth against z over the whole band — rather than trusted to
  // the line that lays them (probe-direction-guards.mjs mutates that line and
  // expects this to fire).
  {
    const a0 = azAt(0), a1 = azAt(1);
    const z0 = zgAt(0), z1 = zgAt(1);
    const dAdZ = (a1 - a0) / (z1 - z0);
    g.userData.grooveDAdZ = dAdZ;
    g.userData.grooveAz0 = a0;   // the groove's start — its PHASE, so a consumer can ask WHERE the thread is, not only which way it runs
    g.userData.grooveZ0 = z0;
    if (Math.sign(dAdZ) !== MOVEMENT_SENSE)
      console.warn(`§115 fusee groove: winds ${dAdZ > 0 ? 'right' : 'left'}-handed (${((a1 - a0) / (Math.PI * 2)).toFixed(3)} turns over ${(z1 - z0).toFixed(3)} of z) but MOVEMENT_SENSE is ${MOVEMENT_SENSE} — the chain would wrap against its lay`);
  }
  g.userData.rSmall = rSmall;
  g.userData.rLarge = rLarge;
  g.userData.height = height;
  g.userData.grooveTurns = grooveTurns;
  // The clocking: rotate the cut about the arbor. The mesh turns and every
  // closure above reads `clock`, so the instruments keep measuring the metal
  // that was actually laid.
  const setGrooveClock = (az) => {
    clock = az;
    cone.rotation.z = az;
    g.userData.grooveAz0 = azAt(0);
    g.userData.groove.clock = az;
  };
  g.userData.groove = { bandZ0, bandSpan, grooveD, grooveW, pitch, leadTurns: leadTurnsCut, fLead, floorAt, floorR, exitDepth, envAt: env, azAt, zgAt, passAt, clock, setGrooveClock };
  return g;
}

// ---------------------------------------------------------------------------
// THE MAINSPRING AS A WIND MORPH — TODO 1's remaining half.
//
// A mainspring has TWO fixed ends: the inner one hooked to the barrel arbor
// (static here — the set-up ratchet holds it, which is the half TODO 1 closed
// first) and the outer one to the drum wall, which turns. So winding is a
// change of GEOMETRY, exactly as makeHairspring's is: the same length of steel
// redistributed across a different number of turns between the same two radii.
// It is not a rigid rotation and it is not a scale, which is what the drum's
// spiral used to be — hence "a readout of tension", not a spring.
//
// THE FAMILY. Let A be the total angle the ribbon sweeps from its inner end to
// its outer end. Turning the drum by dθ changes A by −dθ and nothing else: both
// end RADII are pinned, so the only freedom left is how radius is distributed
// along the sweep. Two constraints fix it, and neither is a taste:
//
//   r(a) = innerR + (p/2π)·a + S·(a/A)^k          a ∈ [0, A]
//
//   · p = 2·ribbonR is COIL BIND — the ribbon's own radial thickness, the
//     closest two turns can lie without merging. The affine term carries it
//     everywhere, so NO wind state can draw the coils through each other, and
//     the leftover S = (outerR − innerR) − p·A/2π is the spring's CAPACITY:
//     S > 0 says the annulus can still hold this many turns at bind, and it is
//     the quantity that decides whether a reserve fits in a drum at all.
//   · k is SOLVED per frame (bisection; length falls monotonically with k) so
//     every frame's DEVELOPED LENGTH equals the free ribbon's. Steel does not
//     grow. k > 1 packs the turns onto the arbor and leaves one long sweep out
//     to the wall — a wound spring; k < 1 would bunch them against the wall.
//     k = 1 is the plain Archimedean spiral, so the FREE state (`coils` turns
//     of even pitch — the ribbon as coiled) is a member of the family rather
//     than a special case, and the geometry at zero wind is unchanged.
//
// HANDEDNESS IS DERIVED, not chosen. The drum's rotation.z RISES as the reserve
// falls, so the ribbon must LOSE sweep as the drum turns +z: the spiral runs
// clockwise outward (angle(t) = A·(1 − t), outer end at drum-local 0). Wind the
// other way and the spring would gain turns while it drove — the sense error
// that stayed invisible for as long as the whole spiral rotated rigidly.
//
// WHY KEYFRAMES rather than one geometry morphed in place: the inspector caches
// a BVH per BufferGeometry, so rewriting a geometry's positions between poses
// would leave every sweep measuring the boot pose's surfaces. Distinct geometry
// objects are what that cache keys on — the same reason makeHairspring
// precomputes, arrived at from the other end.
// ---------------------------------------------------------------------------
// setup (TODO 32): pre-tension wound in at the bench and held by the set-up
// ratchet for the life of the watch — the SERVICE band therefore spans
// [A_free + setup, A_free + setup + sweep], and that is the band the frames
// cover. The free coil (A_free, k = 1) stays the LENGTH REFERENCE — it is
// the ribbon as cut, and devLen must be measured where the distribution law
// is exactly Archimedean (the open-quadrature note below is why) — but it is
// no longer a frame: no service state ever shows it. Default 0 keeps the
// alarm barrel (§89) exactly as it was.
// `sense`: the train this spring drives — MOVEMENT_SENSE for the going drum,
// ALARM_SENSE for the alarm barrel (layout.js says why they are two).
// §338 landing 2 — resumable, as makeHairspringSteps is (§266): the k-solve runs
// a 128-panel length integral 44 times a frame, and with the deterministic pow
// (src/det-math.js, about twice the engine's) one barrel's frames held the boot
// thread past BREATHE_MS. The steps are the same arithmetic in the same order;
// `mainspringFrames` drains them for every caller that does not yield.
export function mainspringFrames(opts) { return drainSteps(mainspringFramesSteps(opts)); }
export function* mainspringFramesSteps({ innerR, outerR, coils, ribbonR, sweep, setup = 0,
                                   sense = MOVEMENT_SENSE }) {
  const pBind = ribbonR * 2;              // coil bind — see above
  const P = pBind / (Math.PI * 2);        // ...as radius gained per radian
  const A_free = coils * Math.PI * 2;     // the ribbon as coiled: even pitch, k = 1
  const A_down = A_free + setup;          // run down IN SERVICE: the set-up still holds
  const A_full = A_down + sweep;          // fully wound: the drum has taken `sweep` more off the static arbor
  const slack = (A) => (outerR - innerR) - P * A;   // S — what is left over for the distribution
  const radiusAt = (A, k, S, a) => innerR + P * a + S * Math.pow(a / A, k);

  // LENGTH, from the integrand rather than from a chord sum: ∫₀^A √(r² + r′²).
  // Composite 2-point Gauss-Legendre, which is both accurate (converged to 1e-9
  // by 128 panels, where a chord sum still wants 20 000 samples) and, more
  // importantly, OPEN — it never evaluates a = 0.
  //
  // That is not an optimisation, it is a correctness requirement. r′(0) is
  // discontinuous in k across k = 1: at k = 1 exactly the distribution term
  // contributes S/A there, and for any k > 1 it contributes nothing (0^ε = 0).
  // A closed rule samples that point, so the FREE frame's length picks up an
  // endpoint bump every wound frame lacks — measured, 5.5e-4 of phantom
  // difference, in a quantity whose whole job is to be identical. The
  // discontinuity is one point of a curve and means nothing physically; a
  // quadrature that cannot see it is the honest instrument.
  //
  // One rule for the solve, the reference and the assert, so "every frame is
  // the same length" is one measurement compared with itself. (Comparing two
  // different measures was this function's first bug: 0.09% of apparent
  // stretch that was entirely the gap between a t-uniform integral and an
  // arc-length-resampled chord sum.)
  // TODO 291 — the law itself lives in ribbonFrameLength (below), so the ribbon
  // solve in makeBarrel can ask whether a ribbon can take its full wind through
  // the very integral the frames are solved on, not a second copy of it.
  const arcLen = (A, k) => ribbonFrameLength(innerR, outerR, ribbonR, A, k);
  const DENSE = 2000;                     // sampling the frame that is actually cut
  const walk = (A, k, n) => {
    const S = slack(A);
    const pts = new Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const a = (A * i) / n;
      const r = radiusAt(A, k, S, a);
      const ang = sense * (A - a);        // TODO 115 — the ribbon unwinds in the direction it drives its arbor
      pts[i] = [Math.cos(ang) * r, Math.sin(ang) * r];
    }
    // TODO 115 GUARD — the ribbon's WIND. A spiral has no mirror axis, so a
    // mainspring can only drive its arbor one way: the coil must tighten in
    // the direction the arbor is wound and unwind in the direction it drives.
    // Measured off the points just walked, from inner end to outer.
    //
    // SENSE_REL = −1: measured on the tree as cut, both mainsprings wind
    // OPPOSITE the train's running sense (`probe-wound-sense.mjs`: LEFT-handed
    // at −6.603 and −6.213 turns against a +1 train). That is the relation the
    // metal declares; the assert holds the declaration and the cut together,
    // so flipping MOVEMENT_SENSE without re-cutting the ribbon says so.
    {
      const SENSE_REL = -1;
      // MEASURED OFF THE POINTS, which is the whole difference between a guard
      // and a restatement. The first version computed the step as
      // `sign((A - A/n) - A)` — algebraically `sign(-A/n)`, a constant that
      // never touches the emitted geometry — so it read the same whether the
      // ribbon wound one way or the other, and the mutation probe duly kept
      // reporting this commitment SILENT with the guard sitting right there.
      //
      // Consecutive points are A/n apart in angle, far under π, so the
      // wrapped difference between the first two carries the hand exactly.
      const az0 = Math.atan2(pts[0][1], pts[0][0]);
      const az1 = Math.atan2(pts[1][1], pts[1][0]);
      let d = az1 - az0;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const step = Math.sign(d);
      if (step !== SENSE_REL * sense)
        console.warn(`§115 mainspring ribbon: winds ${step > 0 ? 'anticlockwise' : 'clockwise'} outward but sense ${sense} with SENSE_REL ${SENSE_REL} demands ${SENSE_REL * sense} — the spring would drive its arbor backwards`);
    }
    return pts;
  };
  const devLen = arcLen(A_free, 1);
  const solveK = (A) => answer('ribbonK', solveKAt, A);
  const solveKAt = (A) => {
    // [0.02, RIBBON_K_MAX] brackets the whole family; L(k) is monotone falling
    const [lo, hi] = bisectSure({ f: (k) => arcLen(A, k), dir: -1, target: devLen, goLo: (L) => L > devLen,
      lo: 0.02, hi: RIBBON_K_MAX, n: 44, tol: 1e-12 * devLen });
    return (lo + hi) / 2;
  };
  // SEGMENTATION is a property of the metal, not of the wind state: the
  // polyline is resampled at equal ARC LENGTH, and its chord may sag at most a
  // tenth of the bind gap into it at the tightest radius the ribbon ever takes
  // (the inner coil). sagitta ≈ chord²/8r, so chord = √(8·s·r).
  const SAG_FRAC = 0.1;
  const segs = Math.max(Math.ceil(devLen / Math.sqrt(8 * SAG_FRAC * pBind * innerR)), coils * 48);
  const frameAt = (A) => {
    const k = solveK(A);
    const pts = walk(A, k, DENSE);
    const cum = [0];
    for (let i = 1; i <= DENSE; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = cum[DENSE];
    const out = new Array(segs + 1);
    for (let i = 0, j = 0; i <= segs; i++) {
      const s = (L * i) / segs;
      while (j < DENSE - 1 && cum[j + 1] < s) j++;
      const f = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1);
      out[i] = [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f];
    }
    let cut = 0;
    for (let i = 1; i <= segs; i++) cut += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]);
    return { pts: out, k, curveLen: arcLen(A, k), cutLen: cut };
  };
  // FRAME COUNT, derived from the same ribbon: no point of the spiral may move
  // further than the ribbon's own thickness between adjacent frames — a step
  // that jumps a coil past itself is a step the eye reads as a jump. The
  // sensitivity |dP/dA| is MEASURED (it peaks mid-radius, not at the inner end
  // where the analytic guess put it — 2.12 against 1.63 as built), sampled at
  // both extremes and the middle, and the achieved step is asserted below.
  const h = sweep / 512;
  function* sensSteps(A) {
    const a = frameAt(A - h).pts;
    yield;
    const b = frameAt(A + h).pts;
    yield;
    let m = 0;
    for (let i = 0; i <= segs; i++) m = Math.max(m, Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]));
    return m / (2 * h);
  }
  // In argument order, as Math.max(sens(…), sens(…), sens(…)) evaluated them.
  const s0 = yield* sensSteps(A_down + h), s1 = yield* sensSteps((A_down + A_full) / 2), s2 = yield* sensSteps(A_full - h);
  const dPdA = Math.max(s0, s1, s2);
  const nFrames = Math.max(Math.ceil((sweep * dPdA) / pBind) + 1, 3);

  const frames = [], cutLens = [];
  let maxStep = 0, minPitch = Infinity, lenErr = 0;
  for (let i = 0; i < nFrames; i++) {
    const A = A_full - (sweep * i) / (nFrames - 1);   // frame 0 = fully wound; frame last = A_down (service run-down)
    const f = frameAt(A);
    yield;
    if (i) for (let j = 0; j <= segs; j++) {
      const q = frames[i - 1];
      maxStep = Math.max(maxStep, Math.hypot(f.pts[j][0] - q[j][0], f.pts[j][1] - q[j][1]));
    }
    lenErr = Math.max(lenErr, Math.abs(f.curveLen - devLen) / devLen);
    cutLens.push(f.cutLen);
    // radial gap between turn n and turn n+1, measured on the built law
    const S = slack(A);
    for (let a = 0; a + Math.PI * 2 <= A; a += A / 256)
      minPitch = Math.min(minPitch, radiusAt(A, f.k, S, a + Math.PI * 2) - radiusAt(A, f.k, S, a));
    frames.push(f.pts);
  }
  return {
    frames, segs, devLen, sweepFree: A_free, sweepDown: A_down, sweepFull: A_full,
    setupSweep: setup,
    capacity: slack(A_full),
    pBind, maxStep, minPitch, lenErr, dPdA,
    // The CUT ribbon is an inscribed chord run, so it is always a little
    // shorter than the curve it follows, by an amount that rides the local
    // curvature and therefore varies with the wind. The curve length above is
    // the constraint; this is the tessellation's residue on it, and the bound
    // it is held to is the ribbon's own thickness — no wind state's metal may
    // be a ribbon thicker or thinner than another's.
    cutSpread: Math.max(...cutLens) - Math.min(...cutLens),
  };
}

// ---------------------------------------------------------------------------
// Going barrel — drum + toothed great-wheel rim, mainspring, ratchet + click.
// With `plain: true` it becomes a fusee-style spring DRUM: smooth wall, no
// gear teeth, no ratchet/click (the fusee arbor carries those instead).
// ---------------------------------------------------------------------------

// THE ARBOR'S RADIUS, as a proportion of the body. Exported because a barrel
// that runs on a FIXED arbor needs the number BEFORE the body exists — the
// bore the body turns on is an argument to the builder below — and a
// proportion that lives in two places is a proportion that will disagree with
// itself.

// arborH: full length of the central arbor (centred on the body's
// mid-plane) — the caller sizes it to reach its actual bearings; the
// default reproduces the old fixed proportion.
// arbor: the going/fusee form carries its arbor INSIDE the body, so the two
// turn together. Pass `arbor: false` when the barrel runs on an arbor the
// caller plants in the FRAME (the alarm barrel, §89): a static member cannot
// live in a rotating group, so the builder leaves that metal to the caller and
// bores the body for it instead.
// arborBoreR: the bore the body turns on — floor and lid are opened to it,
// and it is REQUIRED with `arbor: false` (a body with no arbor and no bore is
// a body sitting on the metal it is supposed to run on). The caller owns the
// number because the fit is a BEARING (its running clearance), not a
// proportion of the drum.
// ratchet: the going-barrel form carries a ratchet + click on its lid by
// default. Pass `ratchet: false` when the caller has not built the winding
// path yet — a click riding round with the barrel it is supposed to HOLD is a
// display fiction, and an unwound barrel is better shown with no click at all
// than with one that turns.
// springArborR / springWindSweep: pass BOTH to get the wind morph above
// instead of a spiral posed once. springArborR is the radius of the static
// seat the inner coil bears on — the going drum's arbor collar, the alarm
// barrel's arbor itself — so the inner radius is DERIVED from what is actually
// there rather than a fraction of the drum; springWindSweep is the relative
// rotation the body makes against that seat over a full reserve. Omit them and
// the spiral is built exactly as before: one rigid coil that stores nothing,
// which is what BOTH barrels used to be and is now only the fallback for a
// caller with no second member to wind against (test-geometry.html's part
// smoke test being the one).
// springSetupSweep (TODO 32): pre-tension under the whole service band —
// see mainspringFrames. Default 0, so the alarm barrel (§89) is untouched.
// TODO 193 — A MAINSPRING IS A FLAT STRIP, so it is cut as one. TubeGeometry
// with radialSegments 4 puts its four vertices ON the Frenet normal and
// binormal, which cuts a RHOMBUS: a section whose second moment is a³c/3, a
// quarter of the strip it was drawn to be, and whose k = E·I/L was therefore a
// quarter of the metal's. Nothing about the rhombus was chosen — it is what
// four segments of a round tube happen to be. This sweeps the SAME curve on the
// SAME frames TubeGeometry uses (computeFrenetFrames, getPointAt at i/segs) but
// puts the vertices at the CORNERS, N·±half + B·±half, so the section is the
// square that the caller's scale.z then stands on edge into the strip. Each
// face carries its own vertices (flat, as a strip's faces are), and both ends
// are CAPPED: an open mesh reads as a colliding one (TODO 27), and every
// TubeGeometry in this file ships open.
//
// LAYOUT, which the equalisation cross-check reads: the last 8 vertices are
// the two caps, the START cap first, each its section's four corners.
export function stripSweepGeometry(curve, segs, half) {
  const frames = curve.computeFrenetFrames(segs, false);
  const P = new THREE.Vector3();
  const rings = [];
  for (let i = 0; i <= segs; i++) {
    curve.getPointAt(i / segs, P);
    const N = frames.normals[i], B = frames.binormals[i];
    rings.push([[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([sn, sb]) =>
      new THREE.Vector3().copy(P).addScaledVector(N, sn * half).addScaledVector(B, sb * half)));
  }
  const pos = [], idx = [];
  // wound OUTWARD (a closed body's signed volume positive — meshIntegrity's
  // inverted tier holds it)
  const quad = (a, b, c, d) => {
    const o = pos.length / 3;
    for (const v of [a, b, c, d]) pos.push(v.x, v.y, v.z);
    idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
  };
  for (let i = 0; i < segs; i++) for (let k = 0; k < 4; k++) {
    const k2 = (k + 1) % 4;
    quad(rings[i][k], rings[i + 1][k], rings[i + 1][k2], rings[i][k2]);
  }
  const r0 = rings[0], r1 = rings[segs];
  quad(r0[3], r0[2], r0[1], r0[0]);
  quad(r1[0], r1[1], r1[2], r1[3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// §338 landing 2 — resumable for the same reason as mainspringFramesSteps (it
// runs them, then tubes each frame); `makeBarrel` drains it.
export function makeBarrel(opts) { return drainSteps(makeBarrelSteps(opts)); }
export function* makeBarrelSteps({ radius, height, teeth, module, plain = false, arborH = null, name = '',
                             ratchet = !plain, springArborR = null, springWindSweep = 0,
                             springSetupSweep = 0, ribbonSection = 'strip', ribbonSolve = null,
                             arbor = true, arborBoreR = null,
                             sense = MOVEMENT_SENSE, spring: hasSpring = true }) {
  const g = new THREE.Group();
  if (!arbor && arborBoreR === null)
    console.warn('makeBarrel: arbor: false without arborBoreR — the body has nothing to turn on and no bore to turn on it');
  const { pitchR, rootR, wallModule, drumInnerR, springOuter } = barrelDims({ radius, teeth, module, plain });   // ribbon-solve.js: the one law

  if (plain) {
    // Smooth drum wall — the chain wraps around this.
    const wallGeo = ringExtrude(radius, drumInnerR, height, 64);
    g.add(new THREE.Mesh(wallGeo, MATS.brass));
  } else {
    // Toothed wall — this IS the great wheel; the drum cavity is the central hole.
    const tipR = pitchR + module * 0.95;
    const shape = gearOutlineShape(teeth, rootR, pitchR, tipR);
    // TODO 175 — the cavity is borePath's derived n-gon, drawn past the bevel
    // the extrude takes back, so the ribbon's designed gap (springOuter below)
    // is measured against the wall as cut rather than bevel·sec(π/6) inside it.
    const bevel = Math.min(height * 0.06, module * 0.2);
    shape.holes.push(borePath(drumInnerR, bevel));
    const wallGeo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
      curveSegments: 3,
    });
    wallGeo.translate(0, 0, -height / 2);
    boreBandGuard(wallGeo, drumInnerR, height / 2, `makeBarrel(${teeth}T) cavity`);
    g.add(new THREE.Mesh(wallGeo, MATS.brass));
  }

  // Floor disc. Its bore is the body's own when the arbor turns with it, and
  // the BEARING the caller asked for when the arbor is fixed — a body that
  // runs on a static arbor is bored for it through both faces, or it is
  // sitting on the very metal it turns on.
  const bodyBoreR = arborBoreR ?? radius * 0.05;
  const floorGeo = ringExtrude(rootR, bodyBoreR, height * 0.12, 48);
  floorGeo.translate(0, 0, -height / 2 + height * 0.06);
  g.add(new THREE.Mesh(floorGeo, MATS.brass));

  // Lid with a ~90° pie cutaway revealing the mainspring inside.
  const lidShape = new THREE.Shape();
  lidShape.absarc(0, 0, rootR, Math.PI * 0.5, Math.PI * 2, false); // omit 0..90deg
  if (arborBoreR !== null) lidShape.absarc(0, 0, arborBoreR, Math.PI * 2, Math.PI * 0.5, true); // the same bore, the other face
  else lidShape.lineTo(0, 0);
  lidShape.closePath();
  const lidGeo = new THREE.ExtrudeGeometry(lidShape, {
    depth: height * 0.1,
    bevelEnabled: false,
    curveSegments: 48,
  });
  lidGeo.translate(0, 0, height / 2 - height * 0.1);
  g.add(new THREE.Mesh(lidGeo, MATS.brass));

  // Spiral mainspring ribbon (tall in Z), hooked to wall & arbor. name='spring'.
  // TODO 192 step 3 — `ribbonSolve` PROPORTIONS the ribbon to its material and
  // its drum instead of to a fraction (the going drum passes it; the alarm
  // barrel, TODO 201, does not and keeps the legacy fraction below).
  //
  //  · THICKNESS from the stress. A spiral wound θ off its free coil works at
  //    σ = E·a·θ/L (TODO 193), so at the full wind θ_f = setup + sweep the
  //    half-thickness that lands the outer fibre on the alloy's limit is
  //    a = (σ/E)·L/θ_f. The wind angles are the fusee's (its torque law is
  //    normalised to them), so they are inputs here, never outputs.
  //  · LENGTH from the drum. Energy at a fixed peak stress goes as the ribbon's
  //    VOLUME, so more coils store more — until the barrel cannot hold them.
  //    The classical barrel rule takes the spring to occupy HALF the area
  //    between arbor and wall (the other half is where the coils go as they
  //    pass from the wall to the arbor); `coils` is the largest whole number
  //    whose solved ribbon keeps that fill, 2a·L ≤ ½·π(R² − r²).
  //
  // a and L are coupled (L is the free coil's own length, and the coil's inner
  // radius is the arbor plus a), so each candidate is a fixed point, iterated
  // to 1e-12. `freeCoilLength` is the builder's own quadrature for the free
  // frame, so the stress the record later computes from devLen is this one.
  //
  //  · TODO 291 — THE COLLAR from the PACKING, when `ribbonSolve.alphaMin` is
  //    given. The strip may be no thicker than 1/α of the innermost coil's
  //    radius r (the collar it bears on), the trade's rule (layout.js,
  //    MAINSPRING_ALPHA_BAND). With the thickness fixed by the stress
  //    (a = κ·L), the rule caps the LENGTH too, so the collar is solved, not
  //    inherited, and `springArborR` is then only its floor (the boss the arbor
  //    carries). A ribbon must also TAKE its full wind: wound to
  //    A_full = 2πn + setup + sweep it lies on the collar at coil bind, and a
  //    ribbon shorter than the tightest frame of mainspringFrames' own family
  //    (ribbonFrameLength at RIBBON_K_MAX, the k-solve's bracket) cannot be
  //    wound that far at all. TODO 291's first solve, without that row, chose 5
  //    coils on a 5.23 collar whose 226 u ribbon could not reach the full wind
  //    (the frames came out 22% short of it). At a whole number of coils n the
  //    stored energy, which goes as the ribbon's volume a·L = κ·L², rises with
  //    r (a larger core lengthens every coil); the half fill and the wind both
  //    tighten as r grows, and α eases. So each n's collar is the LARGEST that
  //    keeps the fill and the wind (bisected to 1e-10), n is the one storing
  //    most whose collar there meets α, and the record names which constraint
  //    bound. Without `alphaMin` the collar is `springArborR` as before,
  //    bit-exact.
  // §339 landing 2b — `spring: false` builds the BODY only (the chain pulley at ?pulley=1: a drum with no ribbon in it).
  if (hasSpring) {
    const solved = solveRibbon({ springOuter, springArborR, springWindSweep, springSetupSweep, ribbonSolve });   // ribbon-solve.js
    const sCoils = solved ? solved.coils : 5;
    // The ribbon's section, and with it the inner radius. Legacy form: the inner
    // radius is a fraction of the drum and the section follows. Morph form: the
    // inner coil BEARS ON the arbor collar, so springInner = arborR + sRibbon and
    // the section solves out of its own definition —
    //   rib = (0.1/coils)(outerR − arborR − rib)  ⇒  rib = q(outerR − arborR)/(1 + q)
    // — which also closes a 0.036 burial of the ribbon in the collar that the
    // fraction had left standing (an EXPECTED pair, so nothing measured it).
    const morph = springArborR !== null && springWindSweep > 0;
    const collarR = solved ? solved.collarR : springArborR;   // TODO 291: the solve's collar, or the caller's
    const q = 0.1 / sCoils;
    const sRibbon = solved ? solved.ribbonR : morph
      ? Math.max((q * (springOuter - collarR)) / (1 + q), 0.08)
      : Math.max(((springOuter - radius * 0.16) / sCoils) * 0.1, 0.08);
    const springInner = morph ? collarR + sRibbon : radius * 0.16;
    const wind = morph ? (yield* mainspringFramesSteps({
      innerR: springInner, outerR: springOuter, coils: sCoils, ribbonR: sRibbon,
      sweep: springWindSweep, setup: springSetupSweep, sense,
    })) : null;
    // TODO 193 — cut as a STRIP (stripSweepGeometry), on the curve and frames
    // the old TubeGeometry swept: the same polyline, the same segment count, the
    // same half-extent sRibbon, corners where the rhombus had its points.
    // `ribbonSection: 'rhombus4'` keeps the old four-segment tube for a caller
    // whose ribbon has not been re-specified yet (the alarm barrel — its k is
    // §104's governor constant, and TODO 201 re-proportions the two together).
    const strip = ribbonSection === 'strip';
    const sweep = (curve, segs) => (strip
      ? stripSweepGeometry(curve, segs, sRibbon)
      : new THREE.TubeGeometry(curve, segs, sRibbon, 4, false));
    const tubeOf = (pts) => sweep(
      new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0))), wind.segs);
    let windGeos = null;
    if (morph) { windGeos = []; for (const f of wind.frames) { windGeos.push(tubeOf(f)); yield; } }   // wind.frames.map(tubeOf), a frame a step
    const sGeo = morph ? windGeos[windGeos.length - 1]
      : sweep(new ArchimedeanSpiral(springInner, springOuter, sCoils), sCoils * 48);
    const springMesh = new THREE.Mesh(sGeo, MATS.steel);
    springMesh.name = 'mainspringRibbon'; // TODO 12 triage: SPRING stock — the coil IS the mainspring (real ones 0.05–0.20 mm); named so §50's kind table sees it
    // §78 part two — the ribbon's own winding, exported for the schematic. The
    // §66 blade pass finds this mesh by its name and drew a 9-point zigzag along
    // its longest local axis, which is the glyph for a straight LEAF spring:
    // wrong about the one thing a coiled ribbon is. These are the exact
    // arguments the ArchimedeanSpiral above is swept along, so the line and the
    // tube are the same curve at different fidelities.
    // (Morph form: `spiral` stays the FREE plan — the ribbon as coiled, which is
    // what the three-spring tripwire counts — and `spiralFrames` carries the
    // wind states' real polylines so the drawn line rides the morph instead of
    // quoting a plan the metal has left behind. Consumers that find frames must
    // use them: the linear parametrisation is only true at k = 1.)
    springMesh.userData.spiral = { innerR: springInner, outerR: springOuter, coils: sCoils };
    springMesh.scale.z = Math.max((height * 0.7) / (sRibbon * 2), 1);
    const spring = new THREE.Group();
    spring.name = 'spring';
    spring.add(springMesh);
    // Outer hook to the barrel wall.
    const oh = new THREE.Mesh(
      new THREE.BoxGeometry(wallModule * 1.5, sRibbon * 2.2, height * 0.55),
      MATS.steel
    );
    oh.name = 'mainspringHook'; // TODO 12 triage: the spring's own hook tab — spring stock with the ribbon it belongs to
    oh.position.set(springOuter, 0, 0);   // drum-local azimuth 0 — the morph's fixed outer end
    spring.add(oh);
    g.add(spring);

    if (morph) {
      // The wind state, and everything the caller needs to place the OTHER end.
      // The inner end sits at drum-local angle A, so its azimuth in the frame the
      // drum turns in is A + drumRot ≡ sweepFull — constant, which is the whole
      // claim: that end is bolted to a static arbor and the drum turns under it.
      // The arbor's hook lug therefore goes at `innerAnchorAz`, DERIVED, not
      // placed by eye.
      const last = windGeos.length - 1;
      let cur = last;
      const setWind = (A) => {
        const f = (A - wind.sweepDown) / springWindSweep;         // 0 run down (set-up held) … 1 fully wound
        const i = Math.max(0, Math.min(last, Math.round((1 - f) * last)));
        if (i === cur) return;
        cur = i;
        springMesh.geometry = windGeos[i];
        springMesh.userData.spiralFrame = i;
        writeSpiralLine(springMesh.userData.spiralLine, wind.frames[i]); // §83: one writer, shared with the hairspring
      };
      springMesh.userData.spiralFrames = wind.frames;
      springMesh.userData.spiralFrame = last;
      spring.userData.mainspring = {
        setWind,
        sweepFree: wind.sweepFree, sweepDown: wind.sweepDown, sweepFull: wind.sweepFull,
        setupSweep: wind.setupSweep,
        innerAnchorAz: wind.sweepFull % (Math.PI * 2),
        innerR: springInner, outerR: springOuter, ribbonR: sRibbon, pBind: wind.pBind,
        solve: solved, coils: sCoils, collarR,
        height: height * 0.7, frames: windGeos.length, segs: wind.segs,
        devLen: wind.devLen, capacity: wind.capacity, minPitch: wind.minPitch,
        maxStep: wind.maxStep, lenErr: wind.lenErr, cutSpread: wind.cutSpread,
        // TODO 32 / TODO 193 — the SECTION AS CUT. Since TODO 193 the ribbon
        // is a STRIP (stripSweepGeometry): half-thickness a = ribbonR radially
        // (the bending direction) and half-width c = max(height·0.7/2, ribbonR)
        // axially once scale.z stands it on edge — the floor mirrors scale.z's
        // own Math.max. I about the axial centre-line = (2c)(2a)³/12 = 4a³c/3,
        // the b·h³/12 the entry always sketched; the rhombus four tube segments
        // used to cut was a quarter of it. Units^4; main.js converts through
        // §39's UNIT_MM for the EQUALISATION record.
        // (A 'rhombus4' caller keeps the old publish: I = a³c/3 about the axial
        // diagonal, the section four tube segments cut.)
        section: (() => {
          const a = sRibbon, c = Math.max((height * 0.7) / 2, sRibbon);
          return strip ? { shape: 'strip', a, c, I_u4: 4 * (Math.pow(a, 3)) * c / 3 }
            : { shape: 'rhombus4', a, c, I_u4: (Math.pow(a, 3)) * c / 3 };
        })(),
      };
      setWind(wind.sweepFull);   // built fully wound, which is where the sim boots
      // Rule 6 asserts — every one of them a constraint the family above claims.
      // Two of them can bite and two are tripwires, and the difference is worth
      // stating. CAPACITY and LENGTH are the real gates: run the reserve spec up
      // and the annulus eventually cannot hold the turns (capacity), and before
      // that the k-solve stops reaching the ribbon's length (lenErr) — which is
      // what "this spring is too short for this reserve" looks like as a number.
      // COIL BIND cannot fail while the affine term exists, since that term IS
      // the bind; it is kept as a regression tripwire on the radial law, not as
      // a design gate. Measured across the spec's whole 12–48 h range, the wound
      // sweep runs 5.704 → 7.814 turns and the tightest gap 0.579 → 0.2698: at
      // 48 h the spring is exactly coil-bound, which is the honest report that
      // the drum is then completely full.
      if (wind.capacity <= 0)
        console.warn(`TODO 1: the drum's annulus (${(springOuter - springInner).toFixed(3)}) cannot hold ${(wind.sweepFull / (Math.PI * 2)).toFixed(3)} turns of ${wind.pBind.toFixed(4)}-thick ribbon at coil bind — capacity ${wind.capacity.toFixed(3)}`);
      if (wind.lenErr > 1e-6)
        console.warn(`TODO 1: mainspring wind frames differ in developed length by ${(wind.lenErr * 100).toFixed(4)}% — the k-solve is not reaching ${wind.devLen.toFixed(3)}, so the ribbon is being stretched rather than wound`);
      if (wind.cutSpread > wind.pBind)
        console.warn(`TODO 1: the CUT mainspring varies ${wind.cutSpread.toFixed(3)} in length across the wind range against a ${wind.pBind.toFixed(4)} ribbon — ${wind.segs} segments is too coarse a tessellation to hold the length constraint`);
      // §104 — held at float noise, not at strict <: the affine term IS the
      // bind, so analytically pitch = pBind + S·[((a+2π)/A)^k − (a/A)^k] ≥
      // pBind always (S > 0, the bracket is monotone). At deep winds the
      // k-solve runs the distribution term to underflow on the inner coils
      // ("the coils come down to bind and simply stay there"), and the
      // measured difference is pure cancellation noise — the alarm barrel's
      // 4.25-turn set-up total measures minPitch − pBind = −1.9e-16 against a
      // 0.19 ribbon. 1e-9 is the equalisation level product's own float-noise
      // convention; a REAL pass-through (a law change, not an underflow) is
      // orders of magnitude past it.
      if (wind.minPitch < wind.pBind - 1e-9)
        console.warn(`TODO 1: mainspring coils close to ${wind.minPitch.toFixed(4)} against a ${wind.pBind.toFixed(4)} ribbon — the turns pass through each other`);
      if (wind.maxStep > wind.pBind)
        console.warn(`TODO 1: mainspring wind steps ${wind.maxStep.toFixed(4)} between frames against a ${wind.pBind.toFixed(4)} ribbon — ${windGeos.length} frames is too few for the measured ${wind.dPdA.toFixed(3)} u/rad`);
    }

  }

  // Central arbor — only where it TURNS WITH the body (see the `arbor` note).
  if (arbor) {
    const aR = barrelArborR(radius);
    const arborGeo = new THREE.CylinderGeometry(aR, aR, arborH ?? height * 2.4, 16);
    arborGeo.rotateX(Math.PI / 2);
    g.add(new THREE.Mesh(arborGeo, MATS.steel));
  }

  // Ratchet wheel + click on top (going-barrel form only — a plain fusee
  // drum has its ratchet on the fusee arbor instead).
  if (ratchet) {
    const rc = makeRatchetAndClick({ radius: radius * 0.34, teeth: 24, thickness: Math.max(height * 0.12, STOCK_MIN_U) }); // TODO 11/12: ratchet at floor stock — it sits on the barrel top, free upward
    rc.position.z = height / 2;
    g.add(rc);
  }

  // §194 — the tooth count and module travel with the metal, beside the pitch
  // radius that is DERIVED from them (gearToothSpec: Rp = module·teeth/2). A
  // mesh check must read the counts rather than infer them back out of a
  // radius: standing rule 2 is that a ratio arrives from tooth counts, so
  // recording both lets the check derive the ratio twice and ASSERT the two
  // agree — the bar a figure an instrument also computes has to meet.
  g.userData.r = pitchR;
  g.userData.teeth = teeth;
  g.userData.module = module;
  if (name) g.name = name;   // §194: a declared mesh row NAMES its two members
  g.userData.drumR = radius;
  // The cavity the spring lives in, body-local: what a part standing on the
  // static arbor INSIDE the drum has to clear. Exported rather than
  // re-derived by the caller — the floor's 0.12·h and the lid's 0.1·h are
  // this builder's business, and a second copy of them is a second thing to
  // forget when either moves.
  g.userData.cavity = {
    innerR: drumInnerR,
    boreR: bodyBoreR,
    floorTopZ: -height / 2 + height * 0.12,
    lidBotZ: height / 2 - height * 0.1,
  };
  return g;
}

// ---------------------------------------------------------------------------
// Plates & structure
// ---------------------------------------------------------------------------

// holes: circular through-bores {x, y, r}; slots: stadium-shaped through
// openings {ax, ay, bx, by, r} for parts that SWEEP through the plate (the
// setting lever's tail post crossing to the dial side) — same conventions as
// makeThreeQuarterPlate. The bevel grows material INTO every drawn opening,
// so openings are drawn oversized by bevelSize and the finished edges land
// on the caller's requested radii.
//
// sectors: annular-sector openings {cx, cy, r0, r1, a0, a1, pad} — ONE
// opening for a lever that crosses the plate with more than one stud on the
// same arm (§87: the setting lever's tail post and the hack rod's own pin).
// Two stadiums cannot express that: their paths OVERLAP long before the studs
// do, and overlapping holes in a THREE.Shape are not a wider opening but a
// broken one — measured, the inner stud came out with 0.05 of clearance where
// its own slot asked for 0.17, and the land between them would have been a
// 0.276 sliver of a 2-thick plate even if the triangulation had held. A
// sector is the swept region itself: the arm's radial band r0…r1 over the
// angles a0…a1, dilated by `pad` (the stud's radius plus its margin) at every
// edge — which at the inner radius costs more ANGLE for the same metal, so
// the angular pad is taken there.
// §186 — the plate extrude's bevel RULE, exported: bevelSize = radius ·
// PLATE_BEVEL_F, so a caller deriving a fit against the plate's REAL reach
// (authored radius + bevel — TODO 84 at plate scale) derives it from the
// same expression the builder swells the metal with, rather than copying
// 0.008 and letting the two drift.
export const PLATE_BEVEL_F = 0.008;
// The plate extrude's bevel THICKNESS as a fraction of the plate's thickness.
// Until TODO 202 the face the metal presented stood this far OUTSIDE the
// authored slab on both sides; the builder now cuts the blank short by it, so
// the finished plate measures its `thickness` and the bevel is taken out of
// the stock (the chamfer's own convention, TODO 98).
export const PLATE_BEVEL_T_F = 0.15;
// pockets (TODO 172): BLIND openings {x, y, r, depth, lap, through} — a disc of
// finished radius r sunk `depth` into the DIAL-side face (a sink for the motion
// works, the way a pillar plate is sunk under the cannon pinion). An extrude
// cannot cut a blind opening, so a pocket is a through-opening in the slab plus
// its FLOOR put back beneath as its own closed solid, lapped `lap` radially into
// the stock around it (§132's seat-land collar precedent) and named 'backPlate'
// like the slab, because `support` resolves the plate by that exact name.
// `through` (optional {x, y, r}) is a through-bore that OVERLAPS the pocket: the
// two are cut as ONE opening — the union of the two discs, one simple ring,
// because overlapping rings in one Shape are a broken cut (measured: two
// separate rings here left the slab with 76 open edges, the sectors' lesson
// again) — and the floor is the pocket's disc less that bore at its finished
// radius, so the bore stays open all the way. depth ≥ the plate cuts through.
function discUnionRing(A, B, n = 144) {   // CCW points of the union of two overlapping discs
  const d = Math.hypot(B.x - A.x, B.y - A.y), phi = Math.atan2(B.y - A.y, B.x - A.x);
  const t1 = Math.acos((d * d + A.r * A.r - B.r * B.r) / (2 * d * A.r));
  const t2 = Math.acos((d * d + B.r * B.r - A.r * A.r) / (2 * d * B.r));
  const pts = [];
  const arc = (c, R, a0, a1) => { const k = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (2 * Math.PI) * n));
    for (let i = 0; i < k; i++) { const a = a0 + (a1 - a0) * i / k; pts.push(new THREE.Vector2(c.x + R * Math.cos(a), c.y + R * Math.sin(a))); } };
  arc(A, A.r, phi + t1, phi + 2 * Math.PI - t1);
  arc(B, B.r, phi + Math.PI + t2, phi + 3 * Math.PI - t2);
  return pts;
}
function discLessDisc(A, B, n = 144) {   // CCW points of disc A less disc B (B crossing A's rim): a crescent
  const d = Math.hypot(B.x - A.x, B.y - A.y), phi = Math.atan2(B.y - A.y, B.x - A.x);
  const t1 = Math.acos((d * d + A.r * A.r - B.r * B.r) / (2 * d * A.r));
  const t2 = Math.acos((d * d + B.r * B.r - A.r * A.r) / (2 * d * B.r));
  const pts = [];
  const arc = (c, R, a0, a1) => { const k = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (2 * Math.PI) * n));
    for (let i = 0; i < k; i++) { const a = a0 + (a1 - a0) * i / k; pts.push(new THREE.Vector2(c.x + R * Math.cos(a), c.y + R * Math.sin(a))); } };
  arc(A, A.r, phi + t1, phi + 2 * Math.PI - t1);
  arc(B, B.r, phi + Math.PI + t2, phi + Math.PI - t2);
  return pts;
}
// CCW points of the union of a disc K and satellites that each overlap K and not each other (TODO 289 landing 3: a
// corner's bore with a bearing block's pocket on either side). Walking K CCW, each satellite is entered where its
// circle crosses K on the clockwise side and left where it crosses on the counter-clockwise side; between, the walk
// follows the satellite's own arc outside K — discUnionRing's construction, once per satellite.
function discChainRing(K, sats, n = 144) {
  const xs = sats.map((S) => {
    const d = Math.hypot(S.x - K.x, S.y - K.y), psi = Math.atan2(S.y - K.y, S.x - K.x);
    const t2 = Math.acos((d * d + K.r * K.r - S.r * S.r) / (2 * d * K.r));   // half-angle on K inside S
    const t1 = Math.acos((d * d + S.r * S.r - K.r * K.r) / (2 * d * S.r));   // half-angle on S inside K
    return { S, psi: ((psi % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), t1, t2 };
  }).sort((a, b) => a.psi - b.psi);
  const pts = [];
  const arc = (c, R, a0, a1) => { const k = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (2 * Math.PI) * n));
    for (let i = 0; i < k; i++) { const a = a0 + (a1 - a0) * i / k; pts.push(new THREE.Vector2(c.x + R * Math.cos(a), c.y + R * Math.sin(a))); } };
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i], nx = xs[(i + 1) % xs.length];
    arc(x.S, x.S.r, x.psi + Math.PI + x.t1, x.psi + 3 * Math.PI - x.t1);   // the satellite, outside K
    let a0 = x.psi + x.t2, a1 = nx.psi - nx.t2;                              // K, from this satellite's exit to the next's entry
    while (a1 <= a0) a1 += 2 * Math.PI;
    arc(K, K.r, a0, a1);
  }
  return pts;
}
// outline (§307): a closed CCW loop of [x, y] points in the plate's own frame,
// the last point not repeated — layout.js's formLoop, a rounded rectangle,
// simple by construction — that REPLACES the outer circle. `radius` is still
// passed as the WORKING radius every opening rule is keyed to (bevelSize
// derives from it exactly as before); holes, slots, sectors and pockets are
// interior features cut against the stations, not the rim, and are untouched.
// The §186 mounting rim and its stem notches are SKIPPED with an outline: the
// form case seats the plate on its own frame, which this prototype does not
// model yet, so a `rim` passed beside an outline is ignored. Null = the
// round plate, byte for byte.
// TODO 289 landing 5 — WHERE BLANKS RISE INTO A PLATE, IN PLAN. A corner's plate opening used to be the circle of its
// blanks' cone-distance sphere (coneR + CLEAR_MARGIN about the apex), but at the fold's Σ ≈ 162° each blank is nearly a flat
// disc standing across the run: in the slab it spans s −1.31…+0.55 along leg 2 against the circle's 2.886, and the circle
// was what kept leg 2's K block off the reserve train's room. The opening needs only to pass what rises into the slab's
// band, so it is cut to that: the convex hull of the blanks' surfaces above `zCut` in plan, grown by `dil`.
//   · the surface is each envelope's meridian polygon (`poly`, circumscribing the cut blank: the surface every blank
//     judgement here samples) revolved about its axis, sampled at `step` along the meridian and round the axis, so every
//     point of it lies within step of a sample; samples a step BELOW zCut are kept too, so the cut curve is covered;
//   · the hull contains every sample's plan point, and growing it by dil + the envelope's azimuthal allowance (eps) +
//     step covers the true footprint: the plate round the opening then stands dil clear of every blank above zCut.
// Returns a CCW convex polygon of [x, y], or null when nothing rises above zCut.
export function blanksPlanFootprint(blanks, zCut, dil, step = 0.05) {
  const xs = [], ys = [];
  let eps = 0;
  for (const { e, f } of blanks) {
    eps = Math.max(eps, e.eps || 0);
    const o = f.o, a = f.a, { u, v } = _basis(a), P = e.poly, n = P.length;
    for (let i = 0; i < n; i++) {
      const [r0, z0] = P[i], [r1, z1] = P[(i + 1) % n], ks = Math.max(1, Math.ceil(Math.hypot(r1 - r0, z1 - z0) / step));
      for (let k = 0; k <= ks; k++) {
        const t = k / ks, r = r0 + (r1 - r0) * t, z = z0 + (z1 - z0) * t;
        const np = Math.max(1, Math.ceil((2 * Math.PI * r) / step));
        for (let j = 0; j < np; j++) {
          const ps = (2 * Math.PI * j) / np, c = Math.cos(ps) * r, sn = Math.sin(ps) * r;
          if (o[2] + a[2] * z + u[2] * c + v[2] * sn < zCut - step) continue;
          xs.push(o[0] + a[0] * z + u[0] * c + v[0] * sn); ys.push(o[1] + a[1] * z + u[1] * c + v[1] * sn);
        }
      }
    }
  }
  if (!xs.length) return null;
  return dilateConvex(convexHull2(xs, ys, xs.length), dil + eps + step);
}
// A convex polygon (CCW [x, y]) grown outward by d: the hull of a circle of radius d at every vertex, each circle drawn
// as its CIRCUMSCRIBED n-gon (radius d / cos(π/n)), so the grown polygon covers the true offset rather than cutting
// inside it by the polygon's sag.
export function dilateConvex(hull, d, n = 16) {
  if (!(d > 0)) return hull.slice();
  const R = d / Math.cos(Math.PI / n), xs = [], ys = [];
  for (const [x, y] of hull) for (let k = 0; k < n; k++) { xs.push(x + R * Math.cos((2 * Math.PI * k) / n)); ys.push(y + R * Math.sin((2 * Math.PI * k) / n)); }
  return convexHull2(xs, ys, xs.length);
}
const _segD2 = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy,
  t = L2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const _inConvex = (P, x, y) => { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length];
  if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) return false; } return true; };
// A point's distance to a convex CCW polygon: positive outside, negative (the depth) inside.
export function pointConvexGap(P, x, y) {
  let d = Infinity;
  for (let i = 0; i < P.length; i++) d = Math.min(d, _segD2(x, y, P[i], P[(i + 1) % P.length]));
  return _inConvex(P, x, y) ? -d : d;
}
// The gap between two convex CCW polygons: their least distance when apart, −1 when they overlap (a vertex of one inside
// the other, or two edges crossing; for convex polygons one of the two always holds when they meet).
export function convexGap(P, Q) {
  for (const [x, y] of P) if (_inConvex(Q, x, y)) return -1;
  for (const [x, y] of Q) if (_inConvex(P, x, y)) return -1;
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let d = Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    for (let j = 0; j < Q.length; j++) {
      const c = Q[j], e = Q[(j + 1) % Q.length];
      if (cross(a, b, c) * cross(a, b, e) < 0 && cross(c, e, a) * cross(c, e, b) < 0) return -1;
      d = Math.min(d, _segD2(a[0], a[1], c, e), _segD2(b[0], b[1], c, e), _segD2(c[0], c[1], a, b), _segD2(e[0], e[1], a, b));
    }
  }
  return d;
}
// (landing 7) A convex CCW polygon less a disc that crosses its boundary exactly twice: the polygon's boundary outside the
// disc, run CCW from where it leaves the disc to where it enters it, then the disc's arc inside the polygon back to the
// start. Returns CCW points, or null when the disc does not cross the boundary exactly twice.
export function convexLessDisc(P, cx, cy, r, n = 144) {
  const N = P.length, inD = (q) => Math.hypot(q[0] - cx, q[1] - cy) < r, hits = [];
  for (let i = 0; i < N; i++) {
    const a = P[i], b = P[(i + 1) % N], dx = b[0] - a[0], dy = b[1] - a[1], fx = a[0] - cx, fy = a[1] - cy;
    const A = dx * dx + dy * dy, B2 = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - r * r, D = B2 * B2 - 4 * A * C;
    if (D <= 0 || A === 0) continue;
    for (const t of [(-B2 - Math.sqrt(D)) / (2 * A), (-B2 + Math.sqrt(D)) / (2 * A)]) if (t >= 0 && t < 1) {
      const q = [a[0] + t * dx, a[1] + t * dy], ahead = [a[0] + Math.min(1, t + 1e-6) * dx, a[1] + Math.min(1, t + 1e-6) * dy];
      hits.push({ i, t, q, enters: inD(ahead) });
    }
  }
  if (hits.length !== 2) return null;
  const X = hits.find((h) => !h.enters), Y = hits.find((h) => h.enters);
  if (!X || !Y) return null;
  const out = [X.q];
  for (let i = (X.i + 1) % N; ; i = (i + 1) % N) { out.push(P[i]); if (i === Y.i) break; }
  out.push(Y.q);
  // back along the arc inside the polygon, from Y to X: the direction whose midpoint lies inside P
  const aY = Math.atan2(Y.q[1] - cy, Y.q[0] - cx), aX = Math.atan2(X.q[1] - cy, X.q[0] - cx);
  let cw = aY - aX; while (cw < 0) cw += 2 * Math.PI;   // clockwise span from Y to X
  const mid = aY - cw / 2, inP = (() => { const x = cx + r * Math.cos(mid), y = cy + r * Math.sin(mid);
    for (let i = 0; i < N; i++) { const a = P[i], b = P[(i + 1) % N]; if ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) < 0) return false; } return true; })();
  const span = inP ? -cw : 2 * Math.PI - cw, k = Math.max(2, Math.ceil((Math.abs(span) / (2 * Math.PI)) * n));
  for (let j = 1; j < k; j++) { const a = aY + (span * j) / k; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
const _circlePts = (x, y, r, n = 144) => Array.from({ length: n }, (_, k) => [x + r * Math.cos((2 * Math.PI * k) / n), y + r * Math.sin((2 * Math.PI * k) / n)]);
export function makeBackPlate({ radius, thickness, holes = [], slots = [], sectors = [], rim = null, pockets = [], outline = null }) {
  const bevelSize = radius * PLATE_BEVEL_F;
  const shape = new THREE.Shape();
  // §186 — the MOUNTING RIM. `rim: { r, notches: [{ az, halfW }] }` runs the
  // outline at rim.r instead of the working radius, dropped back to the
  // working radius across each notch — a straight-walled slot on a stem's
  // radial line. The wall construction is exact, not approximated: a wall
  // line at perpendicular offset halfW from the az ray meets a circle of
  // radius r at angular offset asin(halfW/r), so the two circle points at
  // matching offsets lie ON the wall line and one lineTo (the connection
  // absarc draws implicitly) IS the wall. The outline stays one simple
  // polygon — the `outlines` gate holds it. `radius` remains the working
  // outline every hole/bevel rule is keyed to; with no `rim` the path below
  // is byte-identical to the pre-§186 single arc.
  if (outline) {
    // §307 — THE FORM PLATE: the loop is the boundary, one simple polygon
    // (its points in order, closed on its first), and nothing is stepped
    // out of or into it — the rim and its notches are the round case's
    // seating and do not apply (see the parameter's note above).
    shape.moveTo(outline[0][0], outline[0][1]);
    for (let i = 1; i < outline.length; i++) shape.lineTo(outline[i][0], outline[i][1]);
    shape.closePath();
  } else if (!rim) {
    shape.absarc(0, 0, radius, 0, Math.PI * 2, false);
  } else if (!(rim.notches || []).length) {
    shape.absarc(0, 0, rim.r, 0, Math.PI * 2, false);
  } else {
    const ns = [...rim.notches].sort((a, b) => a.az - b.az);
    for (let i = 0; i < ns.length; i++) {
      const n = ns[i], next = ns[(i + 1) % ns.length];
      const wrap = i + 1 === ns.length ? Math.PI * 2 : 0;
      // across this notch's floor at the working radius…
      shape.absarc(0, 0, radius,
        n.az - Math.asin(n.halfW / radius), n.az + Math.asin(n.halfW / radius), false);
      // …out along the wall (implicit connection), round the rim to the
      // next notch's near wall…
      shape.absarc(0, 0, rim.r,
        n.az + Math.asin(n.halfW / rim.r), next.az - Math.asin(next.halfW / rim.r) + wrap, false);
      // …and closePath (below the loop) draws the last inbound wall.
    }
    shape.closePath();
  }
  // TODO 289 landing 5 — an opening may carry `pts`, its finished outline as a convex CCW polygon (a corner's opening
  // cut to its blanks' footprint, blanksPlanFootprint); its `r` is then the circumscribed radius about (x, y), what a
  // reader that knows only discs holds it by, and every cut here reads the outline, grown by the bevel like a disc.
  const v2 = (q) => new THREE.Vector2(q[0], q[1]);
  const cutOf = (t) => (t.pts ? dilateConvex(t.pts, bevelSize) : _circlePts(t.x, t.y, t.r + bevelSize));
  for (const h of holes) {
    const p = new THREE.Path();
    if (h.pts) p.setFromPoints(cutOf(h).map(v2).reverse());   // CW: a hole
    else p.absarc(h.x, h.y, h.r + bevelSize, 0, Math.PI * 2, true); // CW: a hole
    shape.holes.push(p);
  }
  for (const sl of slots) {
    const r = sl.r + bevelSize;
    const dx = sl.bx - sl.ax, dy = sl.by - sl.ay;
    const d = Math.hypot(dx, dy);
    const ux = d > 1e-9 ? dx / d : 1, uy = d > 1e-9 ? dy / d : 0;
    const ang = Math.atan2(uy, ux);
    const p = new THREE.Path();
    // Clockwise stadium; each cap bulges away from the other end (see
    // makeThreeQuarterPlate for the arc-direction reasoning).
    p.absarc(sl.bx, sl.by, r, ang + Math.PI / 2, ang - Math.PI / 2, true);
    p.absarc(sl.ax, sl.ay, r, ang - Math.PI / 2, ang - Math.PI * 1.5, true);
    p.closePath();
    shape.holes.push(p);
  }
  for (const sc of sectors) {
    const pad = sc.pad + bevelSize;
    const r1 = sc.r1 + pad, r0 = Math.max(1e-6, sc.r0 - pad);
    const da = pad / r0;                       // widest angular cost is at the inner edge
    // Unwrap before ordering: a sweep that straddles ±π has a1 < a0 by 2π and
    // a raw min/max would cut the COMPLEMENT of the sector — the whole plate
    // but the bit the lever needs.
    let a1u = sc.a1;
    while (a1u - sc.a0 > Math.PI) a1u -= Math.PI * 2;
    while (sc.a0 - a1u > Math.PI) a1u += Math.PI * 2;
    const a0 = Math.min(sc.a0, a1u) - da, a1 = Math.max(sc.a0, a1u) + da;
    const p = new THREE.Path();
    // Clockwise, like every other opening here: the outer arc backwards, the
    // inner arc forwards, closed across the two ends.
    p.absarc(sc.cx, sc.cy, r1, a1, a0, true);
    p.absarc(sc.cx, sc.cy, r0, a0, a1, false);
    p.closePath();
    shape.holes.push(p);
  }
  // TODO 289 landing 3 — pockets that name the SAME through-bore (two bearing blocks either side of one corner's
  // bore) are one opening: their rings and the bore's are cut as one ring round all of them (discChainRing).
  const throughKey = (t) => `${t.x},${t.y},${t.r}`;
  const shared = new Map();
  for (const pk of pockets) if (pk.through) { const k = throughKey(pk.through); shared.set(k, [...(shared.get(k) ?? []), pk]); }
  for (const [, group] of shared) if (group.length > 1) {
    const t = group[0].through, K = { x: t.x, y: t.y, r: t.r + bevelSize };
    if (t.pts) {   // an outlined bore: the exact union of its outline and every pocket's disc
      const p = new THREE.Path(); p.setFromPoints(unionLoops([cutOf(t), ...group.map((pk) => _circlePts(pk.x, pk.y, pk.r + bevelSize))]).map(v2).reverse());
      shape.holes.push(p); continue;
    }
    const sats = group.map((pk) => ({ x: pk.x, y: pk.y, r: pk.r + bevelSize }));
    const p = new THREE.Path(); p.setFromPoints(discChainRing(K, sats).reverse()); shape.holes.push(p);   // CW: a hole
  }
  for (const pk of pockets) {
    if (pk.through && shared.get(throughKey(pk.through)).length > 1) continue;   // cut with its group above
    const A = { x: pk.x, y: pk.y, r: pk.r + bevelSize };
    if (pk.pts) {   // landing 7: a blind pocket cut to an outline (a corner's blind bore standing alone)
      const p = new THREE.Path(); p.setFromPoints(cutOf(pk).map(v2).reverse()); shape.holes.push(p); continue;
    }
    if (pk.through?.pts) {
      const T = cutOf(pk.through), Ap = _circlePts(A.x, A.y, A.r), p = new THREE.Path();
      if (convexGap(T, Ap) < 0) { p.setFromPoints(unionLoops([T, Ap]).map(v2).reverse()); shape.holes.push(p); }
      else { p.setFromPoints(Ap.map(v2).reverse()); shape.holes.push(p); const q = new THREE.Path(); q.setFromPoints(T.map(v2).reverse()); shape.holes.push(q); }
      continue;
    }
    const B = pk.through ? { x: pk.through.x, y: pk.through.y, r: pk.through.r + bevelSize } : null;
    const p = new THREE.Path();
    if (B && Math.hypot(B.x - A.x, B.y - A.y) < A.r + B.r) p.setFromPoints(discUnionRing(A, B).reverse());   // CW: a hole
    else { p.absarc(A.x, A.y, A.r, 0, Math.PI * 2, true);
      if (B) { const q = new THREE.Path(); q.absarc(B.x, B.y, B.r, 0, Math.PI * 2, true); shape.holes.push(q); } }
    shape.holes.push(p);
  }
  // §62 — the land between two openings is a MEMBER (the sectors' rule, held
  // for every opening now): each against every other on the FINISHED edges —
  // discs at their r, a slot or sector as its finished outline — and a land
  // under STOCK_MIN_U warns with both numbers. A pocket and its through-bore are
  // ONE opening and are not held against each other.
  const lands = [];
  {
    const discs = [];
    holes.forEach((h, i) => discs.push({ what: `hole ${i} (${h.x.toFixed(2)}, ${h.y.toFixed(2)}) r ${h.r.toFixed(3)}`, d: h.pts ? [] : [h], P: h.pts ? [h.pts] : [] }));
    {   // a pocket and its through-bore are one opening, and so are pockets sharing one through-bore (landing 3)
      const byThrough = new Map();
      pockets.forEach((pk, i) => {
        const k = pk.through ? `${pk.through.x},${pk.through.y},${pk.through.r}` : `pocket ${i}`;
        const e = byThrough.get(k);
        if (e) { e.d.push(pk); e.what += ` + pocket ${i}`; }
        else byThrough.set(k, { what: `pocket ${i} (${pk.x.toFixed(2)}, ${pk.y.toFixed(2)}) r ${pk.r.toFixed(3)}${pk.through ? ' + through r ' + pk.through.r.toFixed(3) : ''}`,
          d: [...(pk.pts ? [] : [pk]), ...(pk.through && !pk.through.pts ? [pk.through] : [])], P: [...(pk.pts ? [pk.pts] : []), ...(pk.through?.pts ? [pk.through.pts] : [])] });
      });
      for (const e of byThrough.values()) discs.push(e);
    }
    const polys = [];
    for (const sl of slots) { const q = new THREE.Path(); const dx = sl.bx - sl.ax, dy = sl.by - sl.ay, d = Math.hypot(dx, dy), ang = Math.atan2(d > 1e-9 ? dy : 0, d > 1e-9 ? dx : 1);
      q.absarc(sl.bx, sl.by, sl.r, ang + Math.PI / 2, ang - Math.PI / 2, true); q.absarc(sl.ax, sl.ay, sl.r, ang - Math.PI / 2, ang - Math.PI * 1.5, true); polys.push({ what: 'slot', p: q.getPoints(72) }); }
    for (const sc of sectors) { const pad = sc.pad, r1 = sc.r1 + pad, r0 = Math.max(1e-6, sc.r0 - pad), da = pad / r0; let a1u = sc.a1;
      while (a1u - sc.a0 > Math.PI) a1u -= Math.PI * 2; while (sc.a0 - a1u > Math.PI) a1u += Math.PI * 2;
      const q = new THREE.Path(); q.absarc(sc.cx, sc.cy, r1, Math.max(sc.a0, a1u) + da, Math.min(sc.a0, a1u) - da, true); q.absarc(sc.cx, sc.cy, r0, Math.min(sc.a0, a1u) - da, Math.max(sc.a0, a1u) + da, false); polys.push({ what: 'sector', p: q.getPoints(72) }); }
    const segD = (x, y, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L2)) : 0; return Math.hypot(x - a.x - t * dx, y - a.y - t * dy); };
    for (let i = 0; i < discs.length; i++) {
      const Pi = discs[i].P ?? [];
      for (let j = i + 1; j < discs.length; j++) {
        const Pj = discs[j].P ?? [];
        let m = Infinity; for (const a of discs[i].d) for (const b of discs[j].d) m = Math.min(m, Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r);
        for (const a of discs[i].d) for (const Q of Pj) m = Math.min(m, pointConvexGap(Q, a.x, a.y) - a.r);
        for (const Q of Pi) for (const b of discs[j].d) m = Math.min(m, pointConvexGap(Q, b.x, b.y) - b.r);
        for (const Q of Pi) for (const R of Pj) m = Math.min(m, convexGap(Q, R));
        lands.push({ a: discs[i].what, b: discs[j].what, land: m });
      }
      for (const pg of polys) { let m = Infinity; for (const a of discs[i].d) for (let k = 0; k < pg.p.length; k++) m = Math.min(m, segD(a.x, a.y, pg.p[k], pg.p[(k + 1) % pg.p.length]) - a.r);
        for (const Q of Pi) for (let k = 0; k < pg.p.length; k++) { m = Math.min(m, pointConvexGap(Q, pg.p[k].x, pg.p[k].y));
          for (const [qx, qy] of Q) m = Math.min(m, segD(qx, qy, pg.p[k], pg.p[(k + 1) % pg.p.length])); }
        lands.push({ a: discs[i].what, b: pg.what, land: m }); }
    }
    for (const l of lands) if (l.land < STOCK_MIN_U - 1e-9)
      console.warn(`§62: the base plate's ${l.a} and ${l.b} leave a ${l.land.toFixed(4)} land — need STOCK_MIN_U ${STOCK_MIN_U.toFixed(4)} (merge them into one opening, or move one)`);
  }
  // discLessDisc cuts a crescent only when the bore CROSSES the floor's rim.
  for (const pk of pockets) if (pk.through?.pts) {
    if (!discLessConvex(pk.r + bevelSize + pk.lap, pk.through.pts.map(([x, y]) => [x - pk.x, y - pk.y])))
      console.warn(`TODO 289: a pocket's outlined through-bore does not cross its floor's rim (r ${(pk.r + bevelSize + pk.lap).toFixed(3)}) exactly twice — the floor's crescent is undefined`);
  }
  for (const pk of pockets) if (pk.through && !pk.through.pts) {
    const R = pk.r + bevelSize + pk.lap, d = Math.hypot(pk.through.x - pk.x, pk.through.y - pk.y);
    if (!(Math.abs(R - pk.through.r) < d && d < R + pk.through.r))
      console.warn(`TODO 172: a pocket's through-bore (r ${pk.through.r.toFixed(3)} at ${d.toFixed(3)}) does not cross its floor's rim (r ${R.toFixed(3)}) — the floor's crescent is undefined`);
  }
  // TODO 202 — `thickness` is the FINISHED plate, face to face. ExtrudeGeometry
  // stands its bevelThickness proud of BOTH faces, so the extrude was 2·bt
  // thicker than the parameter (TODO 98's finding for the pallet fork): the
  // plate presented [−1.3, 1.3] about its centre, and every part seated off
  // PLATE_TOP stood 0.3 inside the metal. The blank is cut 2·bt short, so the
  // chamfered plate measures exactly `thickness`.
  const bevelT = thickness * PLATE_BEVEL_T_F;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness - 2 * bevelT,
    bevelEnabled: true,
    bevelThickness: bevelT,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 72,
  });
  geo.translate(0, 0, -(thickness - 2 * bevelT) / 2);
  // Perled: circular graining on the movement-side face (the shader gates
  // to upward-facing surfaces; the dial-side face and edge stay plain).
  const m = new THREE.Mesh(geo, MATS.perledNickel);
  m.userData.r = radius;
  if (outline) m.userData.outline = outline;   // §307 — the loop the plate was cut to, for the caller and the probes
  m.userData.lands = lands;   // every opening pair's finished land, for the probes
  const faceZ = thickness / 2;   // the presented faces, local ± (TODO 202: the finished plate)
  for (const pk of pockets) {
    const h = 2 * faceZ - pk.depth;
    if (!(h > 0)) continue;   // cut through: no floor
    const A = { x: pk.x, y: pk.y, r: pk.r + bevelSize + pk.lap };
    const fs = new THREE.Shape();
    if (pk.pts) fs.setFromPoints(dilateConvex(pk.pts, bevelSize + pk.lap).map(v2));   // landing 7: the outline, lapped like a disc
    else if (pk.through?.pts) {
      const c = discLessConvex(A.r, pk.through.pts.map(([x, y]) => [x - A.x, y - A.y]));
      if (!c) continue;   // warned above
      fs.setFromPoints(c.map(([x, y]) => new THREE.Vector2(x + A.x, y + A.y)));
    } else if (pk.through) fs.setFromPoints(discLessDisc(A, pk.through));
    else fs.absarc(A.x, A.y, A.r, 0, Math.PI * 2, false);
    const fg = new THREE.ExtrudeGeometry(fs, { depth: h, bevelEnabled: false, curveSegments: 72 });
    fg.translate(0, 0, faceZ - h);
    const floor = new THREE.Mesh(fg, MATS.perledNickel);
    floor.name = 'backPlate';   // support resolves the plate by this exact name
    m.add(floor);
  }
  // TODO 289 landing 2 — a `through` may carry its own `depth`: a BLIND bore of another depth cut as one opening
  // with the pocket (a bearing block's pocket beside a corner's blind bore). Its floor is the bore's disc, lapped into
  // the stock like every floor, less the pocket's opening (the pocket's own floor stands under that, deeper or
  // shallower), so the two floors meet face to face where the openings join and neither overlaps the other's hole.
  for (const pk of pockets) {
    if (!(pk.through && pk.through.depth > 0)) continue;
    const h = 2 * faceZ - pk.through.depth;
    if (!(h > 0)) continue;
    if (pk.through.pts) {   // landing 7: an outlined blind bore's floor, lapped, less the pocket's opening
      const c = convexLessDisc(dilateConvex(pk.through.pts, bevelSize + pk.lap), pk.x, pk.y, pk.r + bevelSize);
      if (!c) { console.warn(`TODO 289: an outlined blind bore's floor and its pocket's opening (r ${(pk.r + bevelSize).toFixed(3)}) do not cross exactly twice — the floor's crescent is undefined`); continue; }
      const fs = new THREE.Shape(); fs.setFromPoints(c.map(v2));
      const fg = new THREE.ExtrudeGeometry(fs, { depth: h, bevelEnabled: false, curveSegments: 72 });
      fg.translate(0, 0, faceZ - h);
      const floor = new THREE.Mesh(fg, MATS.perledNickel);
      floor.name = 'backPlate';
      m.add(floor);
      continue;
    }
    const B = { x: pk.through.x, y: pk.through.y, r: pk.through.r + bevelSize + pk.lap };
    const A = { x: pk.x, y: pk.y, r: pk.r + bevelSize };
    const d = Math.hypot(A.x - B.x, A.y - B.y);
    if (!(Math.abs(B.r - A.r) < d && d < A.r + B.r)) {
      console.warn(`TODO 289: a blind through-bore's floor (r ${B.r.toFixed(3)}) and its pocket's opening (r ${A.r.toFixed(3)}, ${d.toFixed(3)} apart) do not cross — the floor's crescent is undefined`);
      continue;
    }
    const fs = new THREE.Shape();
    fs.setFromPoints(discLessDisc(B, A));
    const fg = new THREE.ExtrudeGeometry(fs, { depth: h, bevelEnabled: false, curveSegments: 72 });
    fg.translate(0, 0, faceZ - h);
    const floor = new THREE.Mesh(fg, MATS.perledNickel);
    floor.name = 'backPlate';
    m.add(floor);
  }
  return m;
}

// ---------------------------------------------------------------------------
// Glashütte-style THREE-QUARTER PLATE.
//
// The upper plate of the movement: one disc, coplanar with nothing else,
// carrying the UPPER pivot of every train arbor and the pallet fork, with a
// quarter of its area cut away so the balance can hang in the open under its
// own cock. Everything about the outline is passed in already SOLVED by the
// caller (main.js measures the parts it has to clear) — this builder only
// turns that description into material:
//
//   cut   the balance + escapement opening. A wedge of half-angle `phiOpen`
//         about `aim` (the plate-centre → balance-centre direction) is open
//         all the way to the rim; outside that wedge the edge follows
//         `cut.radii`, a per-degree table the caller measures. That table is
//         why this is not a circular hole: the opening also has to expose the
//         escape wheel, the pallet fork and the bridge that carries them,
//         which stand off to one side of the balance — see the TQ_CUT solve
//         in main.js.
//   holes circular openings — the barrel/drum, the pivot bores (cut at the
//         SETTING's diameter, with the bearing land put back under the
//         counterbore by the caller), and the pillar seats, which are the
//         same construction for a screw head: the caller passes the seat
//         diameter and puts the head's land back the same way. That
//         sentence used to name the pillar seats and never receive one —
//         TODO 27's stale claim; they arrive now.
//   slots stadium-shaped openings for parts that SWEEP through the plate
//         (the setting lever's tail post and its ramp collar) — the swept
//         union of a circle of radius r along the segment a → b.
//   windows §62's openworked openings — arbitrary closed polygons
//         `{ pts: [[x, y], …] }`, already SOLVED by the caller against the
//         silhouettes they frame and the material the plate must keep. A
//         polygon rather than another parametric primitive because a window
//         is not one shape: an annular sector broken by webs, a span, a disc.
//         The builder stays what it is — a description turned into material.
//
// Style follows makeBackPlate: nickel, bevelled edge, extruded about z = 0.
// ---------------------------------------------------------------------------
// The cut's edge radius at bearing `phi` off `cut.aim`, read from the caller's
// per-degree table (cut.radii[0..359], index = degrees CCW from the aim) with
// linear interpolation. A table rather than a formula because the opening is
// not one shape: it is the balance's clearance circle UNIONED with a window
// measured off the escapement's own geometry, and only the caller can measure
// that. See the TQ_CUT solve in main.js.
export function cutEdgeRadius(cut, phi) {
  const deg = (phi * 180) / Math.PI;
  const t = ((deg % 360) + 360) % 360;
  const i = Math.floor(t), f = t - i;
  const a = cut.radii[i % 360], b = cut.radii[(i + 1) % 360];
  return a + (b - a) * f;
}

// Grow a closed polygon by `d` along its own outward normals — the MITER
// offset, so a corner lands where the two offset edges actually meet rather
// than being rounded or cut off. Used to pre-grow §62's window outlines by the
// bevel size, exactly as holes and slots grow by it: the caller solved its
// webs against the FINISHED edge, and a bevelled extrusion eats `bevelSize`
// of material into every opening.
//
// Sign-safe: the outward direction is taken from the polygon's own signed
// area, so a window may be wound either way. The miter length blows up as a
// vertex approaches a 180° reversal (a degenerate spike), so the turn is
// clamped — a spike in a window outline is a caller bug, and quietly
// producing a finite offset for it beats producing Infinity.
export function offsetPolygon(pts, d) {
  const n = pts.length;
  if (n < 3 || d === 0) return pts.map((p) => [p[0], p[1]]);
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    area2 += a[0] * b[1] - b[0] * a[1];
  }
  const s = area2 >= 0 ? 1 : -1; // CCW: outward normal of (dx,dy) is (dy,−dx)
  const nrm = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1e-9;
    nrm.push([(s * dy) / L, (-s * dx) / L]);
  }
  return pts.map((p, i) => {
    const n1 = nrm[i], n0 = nrm[(i + n - 1) % n];
    const dot = Math.max(-0.9, n0[0] * n1[0] + n0[1] * n1[1]); // clamp: no infinite miter
    const k = d / (1 + dot);
    return [p[0] + k * (n0[0] + n1[0]), p[1] + k * (n0[1] + n1[1])];
  });
}

// §307 — THE FORM OUTLINE's three readings, pure, on a closed loop of [x, y]
// points (CCW, the last point not repeated — layout.js's formLoop). They are
// what lets a plate builder take a loop where it took `radius`: the circle's
// closed forms |C + t·d| = R and R − |p| become a walk of the loop's segments.
//
// rayLoopExit — where a ray from (ox, oy) along `ang` LAST leaves the loop.
// Each segment is intersected with the ray (t along the ray, u along the
// segment, by 2-D cross products) and the FARTHEST hit with t > 0 is kept, so
// a loop the ray crosses more than once still answers with its outer
// boundary, exactly as the circle's `−b + √(b² − c)` takes the far root.
// Returns { x, y, t, seg, u } — `seg` and `u` locate the exit on the loop so
// a walk can splice the loop between two exits — or null when the ray leaves
// the loop nowhere, which is an apex outside a loop that does not hold it:
// a caller bug, and the caller hears about it. A segment parallel to the ray
// is skipped; its end points are hit through their neighbours.
function rayLoopExit(loop, ox, oy, ang) {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const n = loop.length;
  let best = null;
  for (let i = 0; i < n; i++) {
    const a = loop[i], b = loop[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const wx = a[0] - ox, wy = a[1] - oy;
    const t = (wx * ey - wy * ex) / den;
    const u = (wx * dy - wy * dx) / den;
    if (t <= 0 || u < 0 || u > 1) continue;
    if (!best || t > best.t) best = { x: ox + dx * t, y: oy + dy * t, t, seg: i, u };
  }
  return best;
}
// loopInset — the signed distance from (x, y) to the loop: the nearest
// segment's distance, positive INSIDE (even–odd crossing count). The circle's
// `radius − |p|` for a loop, so a rule written against the rim ("a slot whose
// end disc reaches past it") reads the same way against either boundary.
function loopInset(loop, x, y) {
  const n = loop.length;
  let d = Infinity, inside = false;
  for (let i = 0; i < n; i++) {
    const a = loop[i], b = loop[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1], L2 = ex * ex + ey * ey;
    const t = L2 ? Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / L2)) : 0;
    d = Math.min(d, Math.hypot(x - a[0] - t * ex, y - a[1] - t * ey));
    if ((a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) * ex) / ey) inside = !inside;
  }
  return inside ? d : -d;
}
// loopWall — the straight wall on a closed CCW loop of Vector2 between zA (in
// front) and zB (behind), outward-facing: plateWall's rim land for a loop that
// is not a circle. plateWall reads its normals radially off the loop's centre,
// which is a wall's normal only on a circle; here each quad's normal is its
// own segment's outward perpendicular — (dy, −dx) for a CCW loop — flat across
// the quad, since a rounded rectangle's sides are planes and its corners are
// faceted exactly as the loop is. The quads' edges are the loop's own
// vertices, so the caps built from the same loop weld onto it closed; the
// winding is plateWall's outward one.
function loopWall(loop, zA, zB) {
  const n = loop.length;
  const pos = new Float32Array(n * 18), nrm = new Float32Array(n * 18);
  let o = 0;
  for (let i = 0; i < n; i++) {
    const a = loop[i], b = loop[(i + 1) % n];
    const ex = b.x - a.x, ey = b.y - a.y, L = Math.hypot(ex, ey) || 1;
    const nx = ey / L, ny = -ex / L;
    const ai = [a.x, a.y, zA], aj = [b.x, b.y, zA], bi = [a.x, a.y, zB], bj = [b.x, b.y, zB];
    for (const v of [ai, bi, aj, aj, bi, bj]) {
      pos[o] = v[0]; pos[o + 1] = v[1]; pos[o + 2] = v[2];
      nrm[o] = nx; nrm[o + 1] = ny; nrm[o + 2] = 0;
      o += 3;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return geo;
}
// loopRingExtrude — ringExtrude for a loop: the band between the loop and the
// loop inset by `width` (offsetPolygon's miter inset, which is a concentric
// offset on a rounded rectangle for any width under its corner round — a
// loop whose corners are tighter than the band is wide would fold it),
// extruded `thickness` along +Z about z = 0. Straight segments only, so
// curveSegments has nothing to divide.
function loopRingExtrude(outline, width, thickness, innerLoop = null) {
  const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  // TODO 302 — the inner edge is the caller's EXACT offset of the shape when it has one (`innerLoop`): a mitre offset of
  // a dense polyline that turns right (the free outline's) folds where the width passes its tightest concave turn, and
  // the ring's hole crossed itself 8 times on case=free (`outlines`). The mitre offset stays for an outline with no shape.
  const inner = innerLoop ?? offsetPolygon(outline, -width);
  s.holes.push(new THREE.Path(inner.map(([x, y]) => new THREE.Vector2(x, y)).reverse())); // CW: a hole
  const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false });
  g.translate(0, 0, -thickness / 2);
  return g;
}

// The plate's edge bevel — the anglage chamfer. Exported because §62's web
// sections are quoted against it: the caller's asked-for outline lands at the
// plate's MID-thickness, and each face edge is this much inside it, so a web
// asked for at 0.80 measures 0.80 through its body and 0.68 across its top
// face. A number the caller has to reason about is not an implementation
// detail of this builder.
export const PLATE_BEVEL = 0.06;

// outline (§307): a closed CCW loop of [x, y] in the plate's own frame (the
// last point not repeated — layout.js's formLoop) that REPLACES the outer
// circle: the rim is the loop, the balance wedge's two edge rays leave through
// the LOOP (rayLoopExit, the farthest exit, as `|C + t·d| = radius` took the
// far root) and the loop's vertices outside the wedge are kept between the two
// exits; a slot reaches the rim when its end disc reaches past the loop
// (loopInset), and such a notch is walked by bearing off the loop's own
// radius. `radius` is still the working radius the caller keyed the cut's
// table and the holes to. Null = the round plate, byte for byte.
export function makeThreeQuarterPlate({ radius, thickness, cut: cutIn, holes = [], slots = [], windows = [], polyHoles = [], outline = null }) {
  // A bevelled extrusion grows its material OUTWARD from the drawn profile by
  // bevelSize — into every hole and into the balance cut. The caller solved
  // its clearances against the finished EDGES, so shrink the drawn outline
  // and grow the drawn openings by exactly that much and the mesh lands where
  // it was asked to.
  const bevelSize = PLATE_BEVEL;
  radius -= bevelSize;
  // §307 — the form outline shrinks by the same bevel, along its own normals
  // (a miter inset — concentric on a rounded rectangle), so its finished edge
  // lands on the loop the caller asked for exactly as the circle's does.
  const loop = outline ? offsetPolygon(outline, -bevelSize) : null;
  const cut = { ...cutIn, radii: cutIn.radii.map((r) => r + bevelSize) };
  holes = holes.map((h) => ({ ...h, r: h.r + bevelSize }));
  slots = slots.map((s) => ({ ...s, r: s.r + bevelSize }));
  windows = windows.map((w) => ({ ...w, pts: offsetPolygon(w.pts, bevelSize) }));
  // polyHoles are openings whose outline is not a circle, a stadium or a
  // §62 window: today, the chaton counterbores, each drawn as ONE closed
  // curve merging the chaton's bore with its screw seats (§132). They are
  // deliberately NOT `windows` — `checkPlateWindows` gates that list for
  // reveal edges and TQ_LAND_MIN webs, and a counterbore is neither — and
  // deliberately not three overlapping circular `holes`, because
  // ExtrudeGeometry triangulates overlapping holes into phantom plate rather
  // than failing, which is the failure mode the web check below exists to
  // catch. Same bevel treatment as a window: the opening grows outward.
  polyHoles = polyHoles.map((w) => ({ ...w, pts: offsetPolygon(w.pts, bevelSize) }));
  // Where the wedge's two edges leave the rim: |C + t·d| = radius, t > 0.
  const rimHit = (ang) => {
    if (loop) {   // §307 — the same ray, leaving the loop at its farthest exit
      const h = rayLoopExit(loop, cut.x, cut.y, ang);
      if (!h) console.warn(`§307: the balance cut's apex (${cut.x.toFixed(3)}, ${cut.y.toFixed(3)}) lies outside the form outline — `
        + `its edge on bearing ${(ang * 180 / Math.PI).toFixed(2)}° leaves the loop nowhere`);
      return h || { x: cut.x, y: cut.y, t: 0, seg: 0, u: 0 };
    }
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const b = cut.x * dx + cut.y * dy;
    const c = cut.x * cut.x + cut.y * cut.y - radius * radius;
    const t = -b + Math.sqrt(Math.max(b * b - c, 0));
    return { x: cut.x + dx * t, y: cut.y + dy * t };
  };
  const angP = cut.aim + cut.phiOpen, angM = cut.aim - cut.phiOpen;
  const EP = rimHit(angP), EM = rimHit(angM);
  const thP = Math.atan2(EP.y, EP.x);
  let thM = Math.atan2(EM.y, EM.x);
  while (thM < thP) thM += Math.PI * 2; // travel CCW from E+ the long way round

  // A slot may reach PAST the rim — the setting lever's ramp collar hangs
  // over the plate's edge — and a hole that crosses the outer contour is not
  // a hole at all (ExtrudeGeometry triangulates it into garbage: the collar
  // came out embedded in solid plate at every crown pose). Those become
  // NOTCHES: the rim is walked in small steps and pulled in wherever a slot
  // eats into it, and only the fully-enclosed slots stay as holes.
  const segDist = (px, py, sl) => {
    const vx = sl.bx - sl.ax, vy = sl.by - sl.ay;
    const L2 = vx * vx + vy * vy || 1e-9;
    const t = Math.max(0, Math.min(1, ((px - sl.ax) * vx + (py - sl.ay) * vy) / L2));
    return Math.hypot(px - sl.ax - t * vx, py - sl.ay - t * vy) - sl.r;
  };
  const reachesRim = (sl) => {
    if (loop) {   // §307 — the same rule against the loop: an end disc reaching past it
      for (const [x, y] of [[sl.ax, sl.ay], [sl.bx, sl.by]]) if (loopInset(loop, x, y) < sl.r) return true;
      return false;
    }
    for (const [x, y] of [[sl.ax, sl.ay], [sl.bx, sl.by]]) if (Math.hypot(x, y) + sl.r > radius) return true;
    return false;
  };
  const notches = slots.filter(reachesRim);
  slots = slots.filter((sl) => !reachesRim(sl));
  // §307 — the loop's own radius on a bearing from the origin, which is the
  // rim the notched walk below pulls in from. It reads the loop as a polar
  // function, which it is while the loop is convex and holds the origin —
  // formLoop's rectangle holds the centre station, and a loop that did not
  // would be warned about here rather than walked wrongly in silence.
  const loopR = loop ? (th) => { const h = rayLoopExit(loop, 0, 0, th); return h ? h.t : 0; } : null;
  if (loop && loopInset(loop, 0, 0) <= 0)
    console.warn('§307: the form outline does not hold the plate\'s origin — its notched rim cannot be walked by bearing');
  const notchedAt = (th, R) => R < loopR(th) - 1e-9;   // §307 — is a notch, not the loop, the rim on this bearing?
  const rimRadiusAt = (th) => {
    const dx = Math.cos(th), dy = Math.sin(th);
    const R0 = loop ? loopR(th) : radius;   // §307: the loop's own radius on this bearing
    let R = R0;
    for (const sl of notches) {
      let lo = null;
      for (let t = 0; t <= (loop ? R0 : radius); t += 0.4) {
        if (segDist(dx * t, dy * t, sl) <= 0) { lo = Math.max(0, t - 0.4); break; }
      }
      if (lo === null) continue;
      let hi = lo + 0.4;
      for (let k = 0; k < 24; k++) {
        const m = (lo + hi) / 2;
        if (segDist(dx * m, dy * m, sl) <= 0) hi = m; else lo = m;
      }
      R = Math.min(R, lo);
    }
    return R;
  };

  // TODO 196 — THE OUTLINE OPENS AND CLOSES ON ONE POINT, BIT FOR BIT. With
  // no notch the rim is `absarc`, and an EllipseCurve does not start at EP: it
  // RECOMPUTES its first point as radius·(cos, sin)(atan2(EP)), which lands
  // within a few ulps of EP and only sometimes on it. The outline used to open
  // at EP and close back to EP, and `vendor/three.module.js` (Path.closePath,
  // and absellipse's join) inserts a LineCurve wherever two such points are
  // not bit-equal — so whether the rim carried a 1e-15-long edge at E+ was a
  // coin toss on the balance station's last bits. ExtrudeGeometry's bevel
  // offsets each contour point along the bisector of its two edges, and the
  // bisector of a 1e-15 edge points nowhere in particular: the default carried
  // a 4.4e-16 edge there, `?balstep=60` a 7.1e-15 one; the default's corner
  // stood 0.021 proud of the finished radius, and the two plates' rims stood up
  // to 0.0065 apart at x ≈ 41.3. So with no notch the outline opens
  // and closes on the arc's OWN first point — one source — and E+ is no longer
  // a vertex the arc must agree with. (The notched walk never had the join: it
  // emits only lineTo points, opening at EP and closing on that same EP.)
  const rimArc = notches.length || loop ? null : new THREE.EllipseCurve(0, 0, radius, radius, thP, thM, false, 0);   // §307: a loop's rim is its vertices, walked below
  const start = rimArc ? rimArc.getPoint(0) : EP;
  const s = new THREE.Shape();
  s.moveTo(start.x, start.y);
  if (notches.length) {
    // Adaptive: a notch's angular edges are near-radial steps (43.7 → 36 in a
    // fraction of a degree), and a straight chord across one of those cuts
    // the corner off the opening — measurably (0.02 into the ramp collar's
    // clearance) at a uniform 0.5°.
    // §307 — on a form plate the walk samples the LOOP by bearing (loopR,
    // pulled in where a notch eats into it exactly as the circle is), and the
    // refinement is keyed to the NOTCH alone: a rectangle's polar radius moves
    // more than the 0.05 trigger at every 0.5° step along a straight side,
    // and refining on it would spend 2^7 vertices a step on a line two points
    // describe. The loop's corners are resampled at the walk's pitch (5e-5
    // of chord error on a 5 u round); its sides are sampled on the line.
    const emit = (th0, R0, th1, R1, depth) => {
      const thm = (th0 + th1) / 2;
      const Rm = rimRadiusAt(thm);
      if (depth < 7 && Math.abs(R1 - R0) > 0.05 && (!loop || notchedAt(th0, R0) || notchedAt(th1, R1))) {
        emit(th0, R0, thm, Rm, depth + 1);
        emit(thm, Rm, th1, R1, depth + 1);
        return;
      }
      s.lineTo(Math.cos(th1) * R1, Math.sin(th1) * R1);
    };
    const steps = Math.max(72, Math.round(((thM - thP) / (Math.PI * 2)) * 720));
    let thPrev = thP, Rprev = rimRadiusAt(thP);
    for (let i = 1; i <= steps; i++) {
      const th = thP + ((thM - thP) * i) / steps;
      const R = rimRadiusAt(th);
      emit(thPrev, Rprev, th, R, 0);
      thPrev = th; Rprev = R;
    }
  } else if (loop) {
    // §307 — THE FORM RIM: the loop's own vertices from E+ round to E− the
    // long way (CCW, the material side — the circle above travels the same
    // way), which leaves out exactly the wedge's vertices: the loop is convex
    // and holds the apex, so each edge ray leaves it once and the vertices
    // between the two exits in the OTHER order are the ones inside the wedge.
    // A walk of lineTo points, opening at E+ and closing on that same E+
    // below (TODO 196's rule), and a vertex an exit already stands on is
    // skipped rather than emitted twice.
    const n = loop.length;
    const near = (p, q) => Math.hypot(p[0] - q.x, p[1] - q.y) < 1e-9;
    if (!(EM.seg === EP.seg && EM.u >= EP.u)) {
      for (let k = 1; k <= n; k++) {
        const i = (EP.seg + k) % n;
        if (!near(loop[i], EP) && !near(loop[i], EM)) s.lineTo(loop[i][0], loop[i][1]);
        if (i === EM.seg) break;
      }
    }
    s.lineTo(EM.x, EM.y);
  } else {
    s.curves.push(rimArc); // rim, CCW, material on the left — the very curve `start` was read off
    s.currentPoint.copy(rimArc.getPoint(1));
  }
  // ...in along the −phiOpen edge, around the balance the short way (φ
  // decreasing, i.e. clockwise about the balance so the opening stays a
  // hole in the material), then back out along the +phiOpen edge.
  //
  // TODO 198 — ONE VERTEX PER ENTRY OF THE CUT'S OWN TABLE. The edge is a
  // polar table, one radius per degree, and the main build clamps it per
  // degree out of every chaton keep (§148's `clampCutToKeeps`). At the old
  // 2° step this walk visited only the ODD degrees (−75, −77, …), so every
  // even-degree clamp was invisible to the metal and a chord between two odd
  // neighbours ran straight across the keep it had been pulled out of: the
  // fourth wheel's and the escape wheel's chaton seats (holes 16 and 17 of
  // this shape) were crossed at 2 and 4 points, up to 0.13 deep, and the
  // plate came out open. Stepping by the table's own pitch puts a vertex on
  // every entry the clamp wrote, which needs ±phiOpen to be a whole number of
  // steps — it is (75°), and it warns if that ever stops being true.
  const STEP = 2 * Math.PI / cut.radii.length;
  if (Math.abs(cut.phiOpen / STEP - Math.round(cut.phiOpen / STEP)) > 1e-9)
    console.warn(`TODO 198: the balance cut's half-angle ${(cut.phiOpen * 180 / Math.PI).toFixed(4)}° is not a whole number `
      + `of its table's ${(STEP * 180 / Math.PI).toFixed(4)}° steps, so the plate's edge vertices miss the clamped entries`);
  const N = Math.max(2, Math.round((2 * (Math.PI - cut.phiOpen)) / STEP));
  for (let i = 0; i <= N; i++) {
    const phi = -cut.phiOpen - (i / N) * 2 * (Math.PI - cut.phiOpen);
    const r = cutEdgeRadius(cut, phi);
    s.lineTo(cut.x + Math.cos(cut.aim + phi) * r, cut.y + Math.sin(cut.aim + phi) * r);
  }
  s.lineTo(start.x, start.y);
  s.closePath();

  for (const h of holes) {
    const p = new THREE.Path();
    p.absarc(h.x, h.y, h.r, 0, Math.PI * 2, true); // CW: a hole
    s.holes.push(p);
  }
  for (const sl of slots) {
    const dx = sl.bx - sl.ax, dy = sl.by - sl.ay;
    const d = Math.hypot(dx, dy);
    const ux = d > 1e-9 ? dx / d : 1, uy = d > 1e-9 ? dy / d : 0;
    const ang = Math.atan2(uy, ux);
    const p = new THREE.Path();
    // Clockwise stadium. Each cap must bulge AWAY from the other end: going
    // clockwise from +90° to −90° sweeps through the segment's own direction,
    // so that arc belongs to the FAR end (b) and the −90° → −270° one to a.
    p.absarc(sl.bx, sl.by, sl.r, ang + Math.PI / 2, ang - Math.PI / 2, true);
    p.absarc(sl.ax, sl.ay, sl.r, ang - Math.PI / 2, ang - Math.PI * 1.5, true);
    p.closePath();
    s.holes.push(p);
  }
  // §62's windows. Wound CLOCKWISE here whatever the solver handed over —
  // ExtrudeGeometry reads a hole's winding, and a window emitted the other way
  // round triangulates into a patch of solid plate rather than an opening
  // (the same failure the slots' arc directions are commented for).
  for (const w of [...windows, ...polyHoles]) {
    let area2 = 0;
    for (let i = 0; i < w.pts.length; i++) {
      const a = w.pts[i], b = w.pts[(i + 1) % w.pts.length];
      area2 += a[0] * b[1] - b[0] * a[1];
    }
    const pts = area2 > 0 ? [...w.pts].reverse() : w.pts;
    const p = new THREE.Path();
    p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
    p.closePath();
    s.holes.push(p);
  }

  // `thickness` is the plate's TOTAL depth, bevel included — the caller's
  // z-budget is measured against its real faces, and ExtrudeGeometry adds the
  // bevel OUTSIDE the extrusion depth (here it would have put the plate's
  // underside 0.16 into the pallet fork; the back plate did the same, quietly,
  // until TODO 202 gave it this rule).
  const bevelT = thickness * 0.15;
  const depth = thickness - 2 * bevelT;
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevelT,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 72,
  });
  geo.translate(0, 0, -depth / 2);
  // Striped: the material's world-space bands continue across the escape
  // bridge, which shares it — see MATS.ribbedNickel in materials.js.
  const m = new THREE.Mesh(geo, MATS.ribbedNickel);
  m.userData.r = radius;
  if (outline) m.userData.outline = outline;   // §307 — the loop the plate was cut to, for the caller and the probes
  m.userData.thickness = thickness;
  return m;
}

// `thickness` is the slab's TOTAL depth, bevels included (same convention as
// makeThreeQuarterPlate) — the caller budgets real z-faces, and
// ExtrudeGeometry adds its bevel OUTSIDE the extrusion depth. The default
// (width·0.5 total = width·0.4 core + 2·width·0.05 bevel) reproduces the old
// fixed proportions exactly; the flat Glashütte-style balance cock passes a
// much thinner slab.
// jewelAt: the pivot jewel's position as a fraction of length from the slab
// centre (+ = toward the rounded head). At 0.5 the jewel sits at the head
// arc's own centre, so the slab ends exactly one half-width past the staff —
// the classic round-head cock, with no dead overhang beyond the bearing.
// Where a cock's sunk jewel stone sits, cock-local z (the slab's mid-plane at
// 0) — the stack makeCock builds, so a staff can be shouldered to it first.
const cockCoreDepth = (width, thickness) => thickness - 2 * Math.min(width * 0.05, thickness * 0.2);
export const cockJewelR = (width) => width * 0.16;
export function cockJewelStone({ width, thickness = width * 0.5 }) {
  const z0 = cockCoreDepth(width, thickness) * 0.5, st = jewelStone(cockJewelR(width));
  return { top: z0 + st.top, bottom: z0 + st.bottom };
}
export function makeCock({ length, width, thickness = width * 0.5, studHole = null, jewelAt = 0.12, jewelHoleR = undefined }) {
  const g = new THREE.Group();
  const hw = width / 2;
  const s = new THREE.Shape();
  // TODO 196's rule: the outline opens on the point the closing arc computes,
  // not on (hw, −L/2). The rounded foot ends at angle 2π, recomputed as
  // hw·(cos 2π, sin 2π), and sin 2π is −2.4e-16, so closing back to a typed
  // start left a 1e-16 edge whose bisector the bevel cannot read (TODO 273, 265's class).
  const open = new THREE.EllipseCurve(0, -length * 0.5, hw, hw, Math.PI, Math.PI * 2, false, 0).getPoint(1);
  s.moveTo(open.x, open.y);
  s.quadraticCurveTo(hw * 0.55, 0, hw, length * 0.5); // right waisted side
  s.absarc(0, length * 0.5, hw, 0, Math.PI, false); // rounded top
  s.quadraticCurveTo(-hw * 0.55, 0, -hw, -length * 0.5); // left waisted side
  s.absarc(0, -length * 0.5, hw, Math.PI, Math.PI * 2, false); // rounded foot
  s.closePath();

  // The slab's bevel, hoisted above the holes: the jewel bore is DRAWN past
  // bevelSize, and the spy hole has to clear the ring as drawn (below).
  // bevelThickness is clamped by the slab's depth; bevelSize is not.
  const bevelT = Math.min(width * 0.05, thickness * 0.2);
  const bevelS = width * 0.05;
  // TODO 295 — THE JEWEL BORE, and the chaton is a PRESSED BUSH in it.
  // The setting used to be ADDED to a solid slab: its collar stood buried in
  // uncut nickel, and the staff's own axis carried the whole floor beneath the
  // stone — the slab's underside to the stone's bottom with no hole in it,
  // which is the path BALANCE_SHOULDER_TOP_Z derives the pivot's top to run
  // along. The bore is at the collar's OWN outer radius (makeJewelSetting's
  // `outerR` = r · 1.6), so it is a press fit on the bush rather than a
  // number of its own. The chaton's floor stops short of the slab's
  // underside, so what is left below it is open bore.
  const jewelBoreR = cockJewelR(width) * 1.6;
  // What the AUTHORED outline carries, which is what the spy hole must clear
  // and what `outlines` reads: borePath draws the ring at R + bevelSize/cos(π/n)
  // so the DEPTH BAND lands on R (TODO 175). At COCK_W 6 that compensation is
  // 0.3046 against the 0.25 gap below, so clearing the collar's NOMINAL radius
  // left the two rings crossing by 0.0546 — earcut then resolves a folded ring
  // however it likes, which is TODO 198's class and the gate that caught it.
  const jewelBoreDrawnR = jewelBoreR + bevelS / Math.cos(Math.PI / boreSides(jewelBoreR));

  // Spy hole toward the head — slid down out of the way of a stud hole
  // punched above it AND of a high-set jewel (overlapping holes break the
  // extrude; the jewel bore as drawn reaches jewelBoreDrawnR around
  // jewelAt·length).
  const h1 = new THREE.Path();
  let h1y = length * 0.42;
  if (studHole) h1y = Math.min(h1y, studHole.y - studHole.r - width * 0.12 - 0.25);
  h1y = Math.min(h1y, length * jewelAt - jewelBoreDrawnR - width * 0.12 - 0.25);
  h1.absarc(0, h1y, width * 0.12, 0, Math.PI * 2, true);
  s.holes.push(h1);
  // STUD HOLE: a real bore for the hairspring stud to pass through the
  // slab — the traditional fit (the stud drops in and is pinned), and the
  // honest alternative to a post interpenetrating solid nickel.
  if (studHole) {
    const hS = new THREE.Path();
    hS.absarc(0, studHole.y, studHole.r, 0, Math.PI * 2, true);
    s.holes.push(hS);
  }
  const h2 = new THREE.Path();
  h2.absarc(0, -length * 0.42, width * 0.12, 0, Math.PI * 2, true);
  s.holes.push(h2);

  const depth = cockCoreDepth(width, thickness); // core extrusion; bevels restore the total
  s.holes.push(borePath(jewelBoreR, bevelS, 0, length * jewelAt));
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevelT,
    bevelSize: bevelS,
    bevelSegments: 1,
    curveSegments: 20,
  });
  geo.translate(0, 0, -depth / 2);
  boreBandGuard(geo, jewelBoreR, depth / 2, 'makeCock\'s jewel bore', 0, length * jewelAt);
  const slab = new THREE.Mesh(geo, MATS.nickel);
  slab.name = 'cockSlab';   // §322/§329: NAMED, so TODO 295's bore guard cites the part rather than an index into the group
  g.add(slab);
  g.userData.jewelBoreR = jewelBoreR;

  // Sunk jewel setting at the pivot.
  const js = makeJewelSetting({ r: cockJewelR(width), holeR: jewelHoleR });
  js.position.set(0, length * jewelAt, depth * 0.5);
  g.add(js);

  g.userData.length = length;
  return g;
}

// ---------------------------------------------------------------------------
// A cock's NODES: the turned members of a cock whose arms its caller cuts — a
// bored pivot boss, or a foot boss on its leg, pad and screw. Since §359 the
// fusee cock is the one caller (its arms are cut to its load's taper in
// main.js); the escape and fork cocks, which this used to build whole out of
// overlapping discs, bars and lathes, are each ONE piece from makeLegCock.
//
// `chain` is a list of {x, y, r, foot} in local XY. Nodes marked foot:true get
// a leg dropping `footDrop` to the base plate, a spread foot pad at the bottom
// and a screw head on top. The slab is centred on local z = 0.
// ---------------------------------------------------------------------------
// TODO 184 — `foot: { headR, engage }` is the foot screw, sized by the caller
// from its joint: head radius, and the length it runs PAST the leg's foot into
// the plate it threads (0 = it stops at the slab's underside, the old
// behaviour, which held nothing). A foot node may carry its own `legR`.
// The foot node's spread PAD, where the leg lands on the base plate: one and a half legs. ONE rule, read by the builder
// and by any seat scan that holds a part clear of the pad (TODO 304: the balance cock's scan stood its foot off the fork
// cock's NODE radius, 1.35 legs, and the pad it cut stood 0.174 nearer).
export const bridgeFootPadR = (n) => (n.legR ?? n.r * 0.62) * 1.5;
export function makeEscapeBridge({ chain, thickness, footDrop, foot = null }) {
  const g = new THREE.Group();
  // The foot screw's head, needed twice: once by the boss that has to be
  // bored for its shank, once by the screw itself further down.
  const footHeadR = (n) => foot?.headR ?? n.r * 0.62 * 0.6;   // legacy: legR · 0.6
  const footLegR = (n) => n.legR ?? n.r * 0.62;
  // Striped like the plate it serves under — one world-space pattern, so
  // the lines run unbroken from plate to bridge (legs/walls stay plain:
  // the shader gates the stripes to upward-facing surfaces).
  const slabMat = MATS.ribbedNickel;
  for (const n of chain) {
    let disc;
    if (n.bore) {
      // A pivot boss: bored for the staff and COUNTERBORED from the top for
      // its chaton, so the jewel is set INTO the bridge the same way it is
      // set into the plate — a chaton lying on a surface is not a setting.
      const t2 = thickness / 2;
      const cbR = n.cbR ?? n.bore, cbD = n.cbDepth ?? 0;
      // TODO 75 — travelled ringGeo's way (bore bottom → out → up → back in);
      // the old profile ran the other way round and the boss was inside out.
      const pts = [
        new THREE.Vector2(n.bore, -t2),
        new THREE.Vector2(n.r, -t2),
        new THREE.Vector2(n.r, t2),
        new THREE.Vector2(cbR, t2),
        new THREE.Vector2(cbR, t2 - cbD),
        new THREE.Vector2(n.bore, t2 - cbD),
        new THREE.Vector2(n.bore, -t2),
      ];
      const bossG = new THREE.LatheGeometry(pts, 40);
      bossG.rotateX(Math.PI / 2); // lathe revolves about +Y; stand it along Z
      assertLatheOutward(bossG, 'the escape bridge\'s pivot boss');
      disc = new THREE.Mesh(bossG, slabMat);
      disc.name = 'bridgeBoss';   // §322: NAMED, so a table can cite the part rather than an index into a traversal
    } else if (n.foot) {
      // A FOOT boss, and the foot screw runs down through it — so it is a
      // tube, bored one seat fit over the shank (TODO 27: the screw's shaft
      // used to be drawn inside solid nickel with nothing cut for it).
      const t2 = thickness / 2, br = screwBoreR(footHeadR(n));
      const pts = [   // TODO 75: ringGeo's travel, as the boss above
        new THREE.Vector2(br, -t2), new THREE.Vector2(n.r, -t2),
        new THREE.Vector2(n.r, t2), new THREE.Vector2(br, t2),
        new THREE.Vector2(br, -t2),
      ];
      const tubeG = new THREE.LatheGeometry(pts, 28);
      tubeG.rotateX(Math.PI / 2);
      assertLatheOutward(tubeG, 'the escape bridge\'s foot tube');
      disc = new THREE.Mesh(tubeG, slabMat);
      disc.name = 'bridgeFootBoss';
    } else {
      disc = new THREE.Mesh(new THREE.CylinderGeometry(n.r, n.r, thickness, 28), slabMat);
      disc.geometry.rotateX(Math.PI / 2);
      disc.name = 'bridgeNode';
    }
    disc.position.set(n.x, n.y, 0);
    g.add(disc);
  }
  const footScrews = [];
  for (const n of chain) {
    if (!n.foot) continue;
    const legR = footLegR(n);
    const bore = screwBoreR(footHeadR(n));
    const leg = new THREE.Mesh(boredLegGeometry(legR, legR * 1.15, bore, footDrop, 20), slabMat);
    leg.name = 'bridgeLeg';   // §322: named — PLATE_SEATS cites the leg and its pad by name now, not by lathe index
    leg.geometry.rotateX(Math.PI / 2);
    leg.position.set(n.x, n.y, -thickness / 2 - footDrop / 2);
    g.add(leg);
    // Spread pad where it lands on the base plate, and the screw that holds
    // the whole bridge down: shank through the slab plus a PROUD blued head
    // seated on the top face (the old version sank the whole screw inside
    // the slab, leaving the bridge visually unfastened — the same pattern
    // as the balance cock's T-foot screws).
    const padR = bridgeFootPadR(n);
    const pad = new THREE.Mesh(boredLegGeometry(padR, padR, bore, thickness * 0.5, 20), slabMat);
    pad.name = 'bridgeFoot';
    pad.geometry.rotateX(Math.PI / 2);
    pad.position.set(n.x, n.y, -thickness / 2 - footDrop + thickness * 0.25);
    g.add(pad);
    // §20: slotted like every screw now (was a bare cylinder — "visually
    // unfastened" fixed, but with nothing to turn). Same head, same seat.
    // TODO 27: the head BEARS on the top face — it used to be placed 0.11
    // above a gap that its own §50 thickening then swallowed, ending 0.048
    // INSIDE a slab with no seat cut for it. Nothing here is flush-mounted
    // (that convention belongs to the three-quarter plate, which has rods
    // sweeping over it), so the honest seat is the face itself, and the
    // opening the screw needs is the bore through the boss above.
    //
    // TODO 184: it used to STOP at the slab's underside — `shank: thickness`
    // below a head seated on the top face — so it clamped the slab to its own
    // leg and the leg to nothing. Since step 2 it runs on: through the slab, down the bored leg
    // and pad, and `foot.engage` into the plate below, drawn threaded. With no
    // `foot` it still stops at the slab's underside.
    const engage = foot?.engage ?? 0;
    footScrews.push({ x: n.x, y: n.y, z: thickness / 2 + STOCK_MIN_U,
                      a: Math.atan2(n.y, n.x), headR: footHeadR(n),
                      shank: engage > 0 ? thickness + footDrop + engage : thickness,
                      clamp: engage > 0 ? thickness + footDrop : thickness,
                      tapped: engage > 0 });
  }
  if (footScrews.length) g.add(makeScrews({ at: footScrews, headT: STOCK_MIN_U }));
  g.userData.footScrews = footScrews.map((f) => ({ ...f, headT: STOCK_MIN_U }));
  g.userData.thickness = thickness;
  return g;
}

// ---------------------------------------------------------------------------
// §359 — A LEG COCK CUT FROM ONE PIECE: the escape cock and the fork cock. One
// closed surface carries the head (counterbored for its stone and bored for the
// pivot), the arm, the foot boss with the SINK its screw's head sits in, the
// column under it and the foot the column stands on. It replaces five solids
// standing in one another, which read on screen as an arm laid on a post.
//
// AND IT CANNOT TURN. One screw through a round foot holds a cock down and does
// not stop it swinging about the screw, and an escapement cock that swings moves
// a pivot. Two STEADY PINS stand in the foot and are pressed through the base
// plate (TODO 286 step 3). They are blind in the foot, as a cock's are: nothing
// of them shows from above.
//
// legCockFoot derives the foot from the leg and the screw, once, for the seat
// scan, the builder and every part that is held clear of it:
//  · sinkR: the head and one seat fit (TODO 27). The sink is as deep as the head
//    is high, so the head finishes flush with the cock's face;
//  · nodeR: the sink and a stock floor of rim round it;
//  · fillet: the column flares into the boss above and the foot below by the
//    0.15 of its radius the old tapered leg's foot had;
//  · pinR: each pin the stock floor in DIAMETER, which governs (its load is a
//    jewelled pivot's; tools/probe-359-one-piece-cocks.mjs prices it);
//  · rp: the larger of two distances from the screw. In the cock, a stock floor
//    of metal between the pin and the screw's bore. In the base plate, whose
//    every hole opens out at the faces by the plate's bevel (mouth, below), a
//    CLEAR_MARGIN of face between the pin's mouth and the tapped hole's. The
//    second governs: nearer, the two mouths cut through one another;
//  · padR: the foot's core, the half again of its column a tapered leg's foot
//    bore on. lobeR: a stock floor of foot round each pin. The foot is the hull
//    of the core and the two lobes, so it is long along the pins and no wider
//    than the old foot across them, which is the side the hack rod passes;
//  · footT: the pins engage the cock as deep as they engage the plate (§336
//    landing 4's rule for the fusee cock), under a stock floor of roof.
// ---------------------------------------------------------------------------
export function legCockFoot({ legR, headR, plateT, plateTapR, mouth, headT = STOCK_MIN_U }) {
  const sinkR = headR + SEAT_FIT, pinR = STOCK_MIN_U / 2, nodeR = sinkR + STOCK_MIN_U;
  const rp = Math.max(screwBoreR(headR) + STOCK_MIN_U, plateTapR + 2 * mouth + CLEAR_MARGIN) + pinR;
  return { legR, headR, headT, sinkR, nodeR, fillet: legR * 0.15,
    pinR, rp, padR: legR * 1.5, lobeR: pinR + STOCK_MIN_U, pinT: plateT, footT: plateT + STOCK_MIN_U };
}
// The foot in plan as discs, for whatever is held clear of it: the core, and
// down each side a run whose every disc is drawn out by its own sagitta, so the
// union covers the hull. The pins stand on the diameter square to the arm (az,
// its bearing), where the lobes leave the plate beside the arm free.
const LEG_COCK_HULL_STEPS = 6;
export function legCockFootDiscs(f, x, y, az) {
  const out = [{ x, y, r: f.padR }], half = f.rp / LEG_COCK_HULL_STEPS / 2;
  for (const q of [az + Math.PI / 2, az - Math.PI / 2])
    for (let k = 1; k <= LEG_COCK_HULL_STEPS; k++) {
      const u = k / LEG_COCK_HULL_STEPS, r = f.padR + (f.lobeR - f.padR) * u;
      const sag = k === LEG_COCK_HULL_STEPS ? 0 : r - Math.sqrt(r * r - half * half);
      out.push({ x: x + Math.cos(q) * f.rp * u, y: y + Math.sin(q) * f.rp * u, r: r + sag });
    }
  return out;
}
// The stone rubbed into a cock's counterbore. Every face is kept OFF the metal
// round it: the outer wall inside the counterbore's, the top a seat fit under
// the cock's face, the bottom over the counterbore's floor. Coincident faces
// z-fought, and the ruby read as lying IN the surface rather than set in a bore.
// The face is dished (a flat rim, an oil sink to the bore); see jewelFaceGeo in
// main.js for why.
function rubbedInJewel({ x, y, boreR, cbR, depth }, topZ) {
  const outerR = cbR - 0.1, jd = Math.max(depth - SEAT_FIT, depth * 0.6);
  const pts = [
    [boreR, -jd / 2], [outerR, -jd / 2], [outerR, jd / 2], [outerR * 0.72, jd / 2],
    [outerR * 0.48, jd * 0.18], [boreR * 1.25, jd * 0.02], [boreR, -jd * 0.05], [boreR, -jd / 2],
  ].map(([a, b]) => new THREE.Vector2(a, b));
  const geo = new THREE.LatheGeometry(pts, 40);
  geo.rotateX(Math.PI / 2);
  const jewel = new THREE.Mesh(geo, MATS.ruby);
  jewel.name = 'bridgeJewel';
  jewel.position.set(x, y, topZ - SEAT_FIT - jd / 2);
  return jewel;
}
// head: { x, y, r, bore, cbR, cbDepth, stoneBore }; foot: { x, y, ...legCockFoot() };
// halfW: the arm's half-width; drop: the slab's underside down to the plate;
// engage: how far the screw threads into the plate and the pins run through it.
// Local z = 0 is the slab's mid-plane.
export function makeLegCock({ head, foot, halfW, thickness, drop, engage }) {
  const g = new THREE.Group();
  const zT = thickness / 2, zU = -thickness / 2, zB = zU - drop, zF = zB + foot.footT, zP = zB + foot.pinT;
  const ch = STOCK_MIN_U / 3;   // the polished bevel: a third of the thinnest rim it runs along, so two thirds stay flat
  const L = Math.hypot(foot.x - head.x, foot.y - head.y), az = Math.atan2(foot.y - head.y, foot.x - head.x);
  // A loop is a closed CCW run of { x, y, nx, ny }: a point and its outward normal.
  const frame = (ox, oy, a) => { const c = Math.cos(a), s = Math.sin(a);
    return (x, y, nx, ny) => ({ x: ox + c * x - s * y, y: oy + s * x + c * y, nx: c * nx - s * ny, ny: s * nx + c * ny }); };
  const arc = (put, cx, cy, r, a0, a1, n, sign = 1) => Array.from({ length: n + 1 }, (_, k) => {
    const a = a0 + ((a1 - a0) * k) / n, c = Math.cos(a), s = Math.sin(a);
    return put(cx + r * c, cy + r * s, sign * c, sign * s);
  });
  const circle = (cx, cy, r, n) => arc(frame(cx, cy, 0), 0, 0, r, 0, 2 * Math.PI, n).slice(0, n);
  const inset = (loop, d) => loop.map((p) => ({ ...p, x: p.x - d * p.nx, y: p.y - d * p.ny }));
  // THE SLAB: two discs and the arm between them, each inner corner turned by a
  // cutter of half the arm's half-width, tangent to the disc and to the arm's flank.
  const fr = halfW / 2;
  const reach = (r) => Math.sqrt((r + fr) * (r + fr) - (halfW + fr) * (halfW + fr));   // the cutter's centre along the arm, from the disc's
  const cA = reach(head.r), cB = L - reach(foot.nodeR);
  if (!(head.r > halfW && foot.nodeR > halfW && cB > cA))
    console.warn(`§359: a leg cock's arm (half-width ${halfW.toFixed(3)}, ${L.toFixed(3)} long) leaves no run between its corners `
      + `(${cA.toFixed(3)} and ${cB.toFixed(3)} from the head) — its outline crosses itself`);
  const put = frame(head.x, head.y, az);
  const tA = Math.atan2(halfW + fr, cA), tB = Math.atan2(halfW + fr, cB - L);
  const slab = [
    ...arc(put, cA, -halfW - fr, fr, Math.PI - tA, Math.PI / 2, 6, -1),
    ...arc(put, cB, -halfW - fr, fr, Math.PI / 2, Math.PI - tB, 6, -1),
    ...arc(put, L, 0, foot.nodeR, -tB, tB, 40).slice(1, -1),
    ...arc(put, cB, halfW + fr, fr, tB - Math.PI, -Math.PI / 2, 6, -1),
    ...arc(put, cA, halfW + fr, fr, -Math.PI / 2, tA - Math.PI, 6, -1),
    ...arc(put, 0, 0, head.r, tA, 2 * Math.PI - tA, 40).slice(1, -1),
  ];
  // THE FOOT: the hull of the core and the two lobes, along the pins' line,
  // which is square to the arm.
  const putF = frame(foot.x, foot.y, az + Math.PI / 2);
  const tH = Math.acos((foot.padR - foot.lobeR) / foot.rp);   // where a line tangent to the core and a lobe touches both
  const footRim = [
    ...arc(putF, foot.rp, 0, foot.lobeR, -tH, tH, 12),
    ...arc(putF, 0, 0, foot.padR, tH, Math.PI - tH, 16),
    ...arc(putF, -foot.rp, 0, foot.lobeR, Math.PI - tH, Math.PI + tH, 12),
    ...arc(putF, 0, 0, foot.padR, Math.PI + tH, 2 * Math.PI - tH, 16),
  ];
  const pins = [az + Math.PI / 2, az - Math.PI / 2].map((q) => ({ x: foot.x + foot.rp * Math.cos(q), y: foot.y + foot.rp * Math.sin(q) }));
  const pinHoles = pins.map((p) => circle(p.x, p.y, foot.pinR, 24));
  const boreR = screwBoreR(foot.headR), ring = (r) => circle(foot.x, foot.y, r, 40);
  const screwBore = ring(boreR), sink = ring(foot.sinkR);
  const headBore = circle(head.x, head.y, head.bore, 40), counterbore = circle(head.x, head.y, head.cbR, 40);
  // The skin, each triangle turned to its own outward normal, so every ring two
  // faces share is the same numbers in both and the body is closed by construction.
  const pos = [], nor = [], uv = [];
  const tri = (P, N) => {
    const [a, b, c] = P, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const k = N.reduce((q, n) => [q[0] + n[0], q[1] + n[1], q[2] + n[2]], [0, 0, 0]);
    const out = (uy * vz - uz * vy) * k[0] + (uz * vx - ux * vz) * k[1] + (ux * vy - uy * vx) * k[2] >= 0;
    for (const i of out ? [0, 1, 2] : [0, 2, 1]) { pos.push(...P[i]); nor.push(...N[i]); uv.push(P[i][0], P[i][1]); }
  };
  const face = (outer, holes, z, up) => {   // a flat face at z
    const V2 = (l) => l.map((p) => new THREE.Vector2(p.x, p.y)), all = [outer, ...holes].flat();
    for (const t of THREE.ShapeUtils.triangulateShape(V2(outer), holes.map(V2)))
      tri(t.map((i) => [all[i].x, all[i].y, z]), [[0, 0, up], [0, 0, up], [0, 0, up]]);
  };
  // a band between two loops of the same count; nr, nz: the share of each point's own normal and of z in the surface's
  const band = (A, zA, B, zBand, [rA, nzA], [rB, nzB] = [rA, nzA]) => {
    for (let i = 0; i < A.length; i++) {
      const j = (i + 1) % A.length;
      const a = [A[i].x, A[i].y, zA], b = [A[j].x, A[j].y, zA], c = [B[j].x, B[j].y, zBand], d = [B[i].x, B[i].y, zBand];
      const n = (p, r, z) => [p.nx * r, p.ny * r, z];
      const na = n(A[i], rA, nzA), nb = n(A[j], rA, nzA), nc = n(B[j], rB, nzB), nd = n(B[i], rB, nzB);
      tri([a, b, c], [na, nb, nc]); tri([a, c, d], [na, nc, nd]);
    }
  };
  const OUT = [1, 0], IN = [-1, 0], BEVEL = [Math.SQRT1_2, Math.SQRT1_2];
  const slabTop = inset(slab, ch), footTop = inset(footRim, ch);
  const zCb = zT - head.cbDepth, zSink = zT - foot.headT;
  const flare = ring(foot.legR + foot.fillet);
  // the slab
  face(slabTop, [counterbore, sink], zT, 1);
  band(slabTop, zT, slab, zT - ch, BEVEL);
  band(slab, zT - ch, slab, zU, OUT);
  face(slab, [headBore, flare], zU, -1);
  // the stone's seat and the pivot's bore
  band(counterbore, zT, counterbore, zCb, IN);
  face(counterbore, [headBore], zCb, 1);
  band(headBore, zCb, headBore, zU, IN);
  // the screw's sink, and its clearance bore down through the column and foot
  band(sink, zT, sink, zSink, IN);
  face(sink, [screwBore], zSink, 1);
  band(screwBore, zSink, screwBore, zB, IN);
  // the column, flaring into the boss and into the foot
  const N = 5, col = [];
  for (let k = 0; k <= N; k++) { const a = (k / N) * (Math.PI / 2); col.push([foot.legR + foot.fillet * (1 - Math.sin(a)), zU - foot.fillet * (1 - Math.cos(a)), Math.cos(a), -Math.sin(a)]); }
  for (let k = N; k >= 0; k--) { const [r, z, nz, nr] = col[k]; col.push([r, zF + (zU - z), -nz, nr]); }
  const rings = col.map(([r], k) => (k === 0 || k === col.length - 1 ? flare : ring(r)));
  for (let k = 0; k + 1 < col.length; k++)
    band(rings[k], col[k][1], rings[k + 1], col[k + 1][1], [-col[k][3], -col[k][2]], [-col[k + 1][3], -col[k + 1][2]]);
  // the foot, bored through for the screw and blind from below for both pins
  face(footTop, [flare], zF, 1);
  band(footTop, zF, footRim, zF - ch, BEVEL);
  band(footRim, zF - ch, footRim, zB, OUT);
  face(footRim, [screwBore, ...pinHoles], zB, -1);
  for (const h of pinHoles) { band(h, zP, h, zB, IN); face(h, [], zP, -1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const body = new THREE.Mesh(geo, MATS.ribbedNickel);
  body.name = 'cockBody';
  g.add(body);
  g.add(rubbedInJewel({ x: head.x, y: head.y, boreR: head.stoneBore, cbR: head.cbR, depth: head.cbDepth }, zT));
  const pinH = foot.pinT + engage;
  for (const p of pins) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(foot.pinR, foot.pinR, pinH, 24), MATS.steel);
    pin.geometry.rotateX(Math.PI / 2);
    pin.name = 'steadyPin';
    pin.position.set(p.x, p.y, zP - pinH / 2);
    g.add(pin);
  }
  // The screw: its head in the sink, flush with the face, its shank down the
  // column's bore and `engage` into the plate, threaded there (TODO 184).
  const clamp = thickness - foot.headT + drop;
  const screw = { x: foot.x, y: foot.y, z: zT, a: az, headR: foot.headR, shank: clamp + engage, clamp, tapped: true };
  g.add(makeScrews({ at: [screw], headT: foot.headT }));
  g.userData.footScrews = [{ ...screw, headT: foot.headT }];
  g.userData.steadyPins = pins.map((p) => ({ ...p, r: foot.pinR }));
  g.userData.thickness = thickness;
  return g;
}

// ---------------------------------------------------------------------------
// SCREWED GOLD CHATON — the Glashütte/Lange signature, and the traditional
// way an upper pivot jewel is mounted.
//
// Two different fits, and they are not the same:
//  · the RUBY into the CHATON is a friction fit — pressed (or rubbed) into
//    the gold ring, permanent;
//  · the CHATON into the PLATE is SCREWED — it drops into a counterbore and
//    is held by 2–3 tiny blued screws whose heads overlap its rim.
// The screws are the point: jewels were expensive and fragile, and a screwed
// chaton could be lifted out to replace a cracked jewel or shimmed to set an
// arbor's endshake. Pressed-in (Seitz) jewels made that obsolete, so screwed
// chatons survive purely as a mark of traditional finishing — which is
// exactly why a movement with a three-quarter plate and a power reserve
// should have them.
//
// Local frame: z = 0 is the chaton's TOP face (flush with the plate's), the
// body hanging down `thickness`. userData.outerR is the counterbore radius
// the caller must cut; userData.screwR/screwAt place the screws in the plate.
// ---------------------------------------------------------------------------
// TODO 27 — AN OPENING IS PART OF ITS FASTENER, not scenery around it.
// ONE fit for everything that has to DROP INTO a recess someone cut for it:
// a jewel into its counterbore, a screw head into its seat, a screw's body
// through its clearance hole. This is the 0.08 the bridge and plate jewels
// were already set with, named once so the same job never grows a second
// number. (It is NOT CLEAR_MARGIN's business: that is the structural margin
// between parts that must never touch, and these parts are assembled
// touching.)
export const SEAT_FIT = 0.08;
// A screw's body against its head. Watch screw heads run about twice the
// thread across — a cheese head on a 0.25 mm thread measures around 0.5 mm —
// so the shank is half the head's radius, and its hole one seat fit larger.
export const screwShankR = (headR) => headR / 2;
// TODO 184 — a turned LEG bored for the screw that runs down through it: the
// CylinderGeometry(rTop, rBot, h) it replaces (same axis, +Y, centred), with
// a clearance bore of radius `bore` all the way through. The screw is what
// holds the member above to the plate below, so the leg carries no thread.
//
// TODO 75 — travelled ringGeo's way (bore bottom → out → up → back in). The
// first version ran the other way round, and the six cock legs and pads it
// cut shipped inside out under the cocks' blanket inverted-body waiver.
export function boredLegGeometry(rTop, rBot, bore, h, seg = 20) {
  const pts = [
    new THREE.Vector2(bore, -h / 2), new THREE.Vector2(rBot, -h / 2),
    new THREE.Vector2(rTop, h / 2), new THREE.Vector2(bore, h / 2),
    new THREE.Vector2(bore, -h / 2),
  ];
  const geo = new THREE.LatheGeometry(pts, seg);
  // the assert reads z as the axis; this geometry is handed over along +Y
  assertLatheOutward(geo.clone().rotateX(Math.PI / 2), 'a bored cock leg');
  return geo;
}
export const screwBoreR = (headR) => screwShankR(headR) + SEAT_FIT;
// §148 — AND THERE ARE TWO HOLES, because there are two joints. A screw that
// PASSES THROUGH a member wants a CLEARANCE hole: the member is not what
// holds it, and screwBoreR is that hole. A screw that THREADS INTO a member
// wants a TAPPED hole, and a tapped hole is not a clearance hole — the
// thread's flanks bear on the metal, so the hole is the thread's own radius
// and the two parts are assembled TOUCHING, the way every other seat in this
// movement is. §148 found the chaton screws boring the second joint as the
// first: a screw standing in a hole one seat fit too wide to grip, which is
// what "no thread to tighten into" looks like when you cut it.
export const screwTapR = (headR) => screwShankR(headR);
// ---------------------------------------------------------------------------
// §20 — SLOTTED SCREWS, shared and MERGED. Every screw in the movement is
// the same object: a blued tapered head with a dark slot sunk across it —
// the vocabulary makeChaton established. This factors it so a site cannot
// draw a bare cylinder and call it a screw, and it merges: §14/§41 measured
// draw calls as the render cost that matters (the crown knurl alone was 69),
// so N screws cost TWO draw calls (one heads mesh, one slots mesh), not 2N.
// at: [{x, y, z, a, headR?, shank?}] — head axis +z, TOP FACE at z
// (flush-mount convention: pass the face the head must not stand above),
// slot azimuth a. `shank` is how far the screw's body runs BELOW the head,
// drawn at screwShankR(headR): pass it wherever the shank crosses drawn
// stock, and cut the host for it — see SEAT_FIT.
// §148 — a TAPPED shank is DRAWN threaded. Not as a helix: a helix is a great
// deal of geometry for a 0.4 mm screw, and it would be the only helix in the
// movement. What is drawn is the thread's CRESTS — the rings a thread's
// section shows, which is what a thread looks like cut through and reads as
// one from any angle. Pitch is the fine-screw proportion, a quarter of the
// thread's diameter (a real 0.4 mm watch screw runs 0.1 mm), and the depth is
// ISO's 0.61·pitch, so the crests come out exactly at screwShankR and the
// tapped hole bored at that radius meets them.
export const THREAD_PITCH_PER_DIA = 0.25;
const THREAD_DEPTH_PER_PITCH = 0.61;
export function makeScrews({ at, headR, headT, taper = 0.92, seg = 16 }) {
  const heads = [], slots = [], shanks = [];
  // §77 — sub-body names for mergeGeos' declaration: each merged mesh's
  // bodies are per SCREW, so the name is the screw's index in `at`. A
  // tapped shank pushes core + crests under one name and mergeGeos
  // coalesces the consecutive run into one range — one screw, one body.
  const headNames = [], slotNames = [], shankNames = [];
  for (let si = 0; si < at.length; si++) {
    const p = at[si];
    const r = p.headR ?? headR;
    heads.push(new THREE.CylinderGeometry(r, r * taper, headT, seg)
      .rotateX(Math.PI / 2).translate(p.x, p.y, p.z - headT / 2));
    headNames.push(`screw#${si}`);
    // Slot proportions are the chaton's: 1.7r long (inside the 2r head),
    // 0.28r wide, 0.35·headT deep.
    //
    // §148 — AND IT BREAKS THE SURFACE, which it never did. The box was
    // centred 0.28·headT below the top face, so its own top face came out
    // 0.033 UNDER the head's: a dark inlay buried inside an opaque solid,
    // drawn for every screw in the movement and visible on none of them.
    // Every screw here has rendered as a featureless disc since §20, which is
    // why they read as bored holes rather than as fasteners. The slot is a
    // RECESS shown as a dark film (`STOCK_KIND_BY_MESH`: marking, not stock),
    // so what it wants is to be flush with the face it is cut into — and a
    // hair proud of it rather than coplanar, because coplanar faces z-fight
    // (makeJewelSetting's rim is set the same way). The hair is §102's
    // float-bind centi-unit, and it is two orders under the 0.18 the hack
    // blade passes over this face.
    const slotD = headT * 0.35;
    slots.push(new THREE.BoxGeometry(r * 1.7, r * 0.28, slotD)
      .rotateZ(p.a || 0).translate(p.x, p.y, p.z - slotD / 2 + 0.01));
    slotNames.push(`screw#${si}`);
    if (p.shank) {
      const sr = screwShankR(r);
      if (!p.tapped) {
        shanks.push(new THREE.CylinderGeometry(sr, sr, p.shank, Math.max(8, seg / 2))
          .rotateX(Math.PI / 2).translate(p.x, p.y, p.z - headT - p.shank / 2));
        shankNames.push(`screw#${si}`);
      } else {
        // Core at the thread's ROOT, crests as rings on it: closed solids
        // both, so the shank stays one welded body and no lathe runs to its
        // own axis (three.js collapses that to zero-area faces, and TODO 27's
        // parity raycast is not something to hand degenerate triangles).
        const pitch = 2 * sr * THREAD_PITCH_PER_DIA;
        const depth = THREAD_DEPTH_PER_PITCH * pitch;
        const core = sr - depth;
        shanks.push(new THREE.CylinderGeometry(core, core, p.shank, Math.max(8, seg / 2))
          .rotateX(Math.PI / 2).translate(p.x, p.y, p.z - headT - p.shank / 2));
        shankNames.push(`screw#${si}`);
        // Each crest OVERLAPS the core rather than sitting tangent on it: a
        // ring whose inner extent lands exactly on the core's surface is two
        // coincident cylinders, which is the artefact this whole entry has
        // been chasing. Outer extent is still exactly `sr`, which is what the
        // tapped hole is bored to.
        // TODO 184: and every crest stays INSIDE the shank's length. The
        // loop used to run while the crest's centre was above the tip, so the
        // last ring's lower half — its tube is 0.75·depth — hung past the end
        // of the screw: 0.04 mm of thread below a 1 mm plate screw's tip,
        // found by probe-184-frame-joints measuring the metal against the
        // declared shank. A thread ends where its screw does.
        const tube = depth * 0.75;
        for (let z = pitch / 2; z + tube <= p.shank + 1e-9; z += pitch) {
          shanks.push(new THREE.TorusGeometry(core + depth / 4, tube, 6, Math.max(8, seg / 2))
            .translate(p.x, p.y, p.z - headT - z));
          shankNames.push(`screw#${si}`);
        }
      }
    }
  }
  const g = new THREE.Group();
  const headsMesh = new THREE.Mesh(mergeGeos(heads, headNames), MATS.blueSteel);
  headsMesh.name = 'screwHeads';
  g.add(headsMesh);
  // Named for §50's kind table: a slot is a RECESS rendered as a dark
  // inlay — void, not stock — the same class as the disc's printed track.
  const slotsMesh = new THREE.Mesh(mergeGeos(slots, slotNames), MATS.dark);
  slotsMesh.name = 'screwSlots';
  g.add(slotsMesh);
  if (shanks.length) {
    const shanksMesh = new THREE.Mesh(mergeGeos(shanks, shankNames), MATS.blueSteel);
    shanksMesh.name = 'screwShanks';
    g.add(shanksMesh);
  }
  return g;
}

// Chaton PROPORTIONS, exported because the plate has to cut the counterbore
// before any chaton exists to measure: `main.js`'s opening radius was
// `boreR + 0.95` with a comment naming this builder, i.e. a hand-copy of two
// numbers that live here — standing rule 1's own failure mode, harmless only
// while the builder was called by nothing (§132). One definition, and every
// consumer reads it.
//
// §148 — THE STONE IS ONE STONE, and it is a property of the PIVOT, not of
// the mounting. A chaton and a rubbed-in setting are two ways of holding the
// SAME pressed jewel: the ruby is bought to a size, and screwing it into gold
// rather than rubbing it into nickel does not make it a smaller ruby. This
// was two independent numbers — the flush settings cut their counterbore at
// `boreR + 0.95` while the chaton pressed a `boreR + 0.40` stone — so §132's
// three chatons SHRANK their stones by a third at the moment they landed,
// which is what they visibly did. One definition now, and its value is the
// flush setting's, so the stone does not move.
export const JEWEL_RIM_W = 0.95;         // stone's rim outside the pivot bore
export const jewelOuterR = (boreR) => boreR + JEWEL_RIM_W;
// TODO 12's stone thickness, as a fraction of the chaton's own. It is a
// CONSTRAINT INPUT, not decoration: the host's counterbore depth is solved
// against it (see CHATON_DEPTH at the three-quarter plate), so a change here
// moves that solve.
export const CHATON_RUBY_FRAC = 0.74;
// The gold RING outside that stone, and its width is the PRESS FIT'S.
//
// Two floors bear on it and neither one sizes it — that is the distinction
// this constant exists to keep. The ring must be at least STOCK_MIN_U of hoop
// (a friction fit is a hoop in tension, and a hoop thinner than the floor is
// not metal you could turn) plus at least CHATON_SCREW_LAP of ledge for the
// heads to lap. Their sum is 0.397 u — 0.150 mm of gold around a 1.137 mm
// stone — and built to it the chaton is a gold OUTLINE: invisible from
// overhead and nothing like the ring a chaton is. Floors say what a part may
// not go below. They are not an answer to how big it is.
//
// What answers that is the fit the ring exists to make. A pressed stone loads
// its ring in HOOP TENSION and Lamé prices the wall directly: the peak hoop
// stress at the bore is p·(b² + a²)/(b² − a²), which is 8.5p at b = 1.125a,
// 4.6p at 1.25a, 2.6p at 1.5a and 1.7p at 2a. The knee is at 1.5, which is
// also the standard interference-fit rule for a ring's outside diameter
// against its bore — and it is where real chatons sit (1.5–1.8 × the stone),
// so the number arrives from the stress and from the practice at once. Taken
// at the knee, which is the thin end of the real band.
export const CHATON_RING_RATIO = 1.5;
export const chatonOuterR = (boreR) => jewelOuterR(boreR) * CHATON_RING_RATIO;
export const chatonRimW = (boreR) => chatonOuterR(boreR) - jewelOuterR(boreR);
// §148 — AND THE COUNTERBORE IS NOT THE CHATON. A chaton is the definitive
// case of TODO 27's rule — a part that DROPS INTO a recess someone cut for it
// — so the recess is cut SEAT_FIT larger, exactly as a jewel is into its
// counterbore and a screw head into its seat. §132 cut the plate at the
// chaton's own radius, which is a press fit for a part meant to lift out and
// two coincident walls for the renderer; there was nothing to SEE because
// there was no well, only a gold disc ending where the nickel began.
export const chatonBoreR = (boreR) => chatonOuterR(boreR) + SEAT_FIT;
// §148 — THE SCREW IS SOLVED, and it is ONE screw at every chaton.
//
// A chaton screw does two things that pull opposite ways. Its body must be in
// METAL — that is what "screwed" means, and §132's screws had no body at all
// because a hole at the counterbore's own rim would have been half void. And
// its head must reach BACK over the chaton's rim, because the head is the
// only thing holding the chaton down. Written out, with R_s the screw
// circle's radius about the pivot:
//
//   the tapped hole clears the COUNTERBORE by a wall of STOCK
//       R_s = chatonBoreR + STOCK_MIN_U + screwTapR(headR)
//   the head laps the CHATON's rim by a RETENTION overlap
//       headR − (R_s − outerR) ≥ SEAT_FIT
//
// and those two are measured to different circles on purpose: the wall is
// plate between two cuts, so it is measured to the cut; the lap is metal the
// head must reach, so it is measured to the metal. The seat fit between them
// is what the chaton's own drop-in costs.
//
// The lap is SEAT_FIT and not a stock floor, and the difference matters —
// it is what sizes the screw. The gold under the head is the ring at its full
// width; the lap is a PLAN dimension, not a section, so §50 has nothing to
// say about it. What it must survive is the chaton sitting as far off centre
// as its own seat allows, which is SEAT_FIT by definition: lap any smaller
// and a chaton pushed to one side is a chaton one screw no longer holds.
//
// screwTapR(headR) = headR/2 (a watch screw's head runs about twice its
// thread across, and a TAPPED hole is the thread's own radius — no clearance,
// because the flanks are what grips), so the two collapse to
//
//   headR/2 − STOCK_MIN_U − SEAT_FIT ≥ SEAT_FIT
//   headR ≥ 2·STOCK_MIN_U + 4·SEAT_FIT
//
// The SMALLEST screw that does the job is the one to fit — every unit of head
// is plate the site does not keep, and at the escape pivot that is the
// difference between a chaton and none — so the inequality is taken at
// equality: 0.9532 u, a 0.72 mm head on a 0.36 mm thread. It is no longer a
// proportion of the chaton at all, which is the point: the going train's 0.55
// bore and the strike arbor's 0.80 take the SAME screw, so widening the
// family cost the movement one part instead of two.
export const CHATON_HEAD_R = 2 * STOCK_MIN_U + 4 * SEAT_FIT;
export const chatonScrewR = (boreR) => chatonBoreR(boreR) + STOCK_MIN_U + screwTapR(CHATON_HEAD_R);
// What falls out of that solve: how far the head laps the chaton's rim. It is
// SEAT_FIT by construction — the equality above.
export const CHATON_SCREW_LAP = CHATON_HEAD_R - SEAT_FIT - STOCK_MIN_U - screwTapR(CHATON_HEAD_R);
// The two floors the press fit has to clear, held rather than assumed: the
// ring is hoop PLUS the ledge the heads lap, and the fit's wall must contain
// both or the number that sizes it is not the one that binds.
for (const boreR of [0.55, 0.80]) {
  const spare = chatonRimW(boreR) - (STOCK_MIN_U + CHATON_SCREW_LAP);
  if (spare < 0)
    console.warn(`§148: the chaton's press-fit wall at bore ${boreR} is ${chatonRimW(boreR).toFixed(4)}, `
      + `under its own floors (hoop ${STOCK_MIN_U.toFixed(4)} + lap ${CHATON_SCREW_LAP.toFixed(4)}) by `
      + `${(-spare).toFixed(4)}`);
}
// A chaton screw is COUNTERSUNK, and the taper is not a look: it is the only
// head that can be flush here. A cheese head sinks its full thickness into
// whatever it laps, and headT ≥ STOCK_MIN_U against a chaton only
// CHATON_DEPTH deep would leave the gold under it 0.054 mm — well under the
// floor, on a plate too thin to solve for (see CHATON_DEPTH in `main.js`: no
// depth exists that gives collar, stone AND a full-thickness ledge, which is
// TODO 69). A cone only reaches full depth at its own axis, so across the lap
// it takes 0.0455 instead of 0.3166 and the gold under it survives at 0.157
// mm — see the chamfer solved in makeChaton, which is asserted there rather
// than assumed here. The taper is the shank's radius over the head's, because
// a countersunk head IS the cone the shank opens into:
// screwShankR(headR)/headR = 1/2.
export const CHATON_SCREW_TAPER = screwShankR(CHATON_HEAD_R) / CHATON_HEAD_R;

// §148 — the assert that would have caught the above at the moment it was
// written. A closed revolve's top face must point UP; if more of its topmost
// normals point down than up, the profile was travelled backwards and the part
// is inside out. Cheap, and run at build time on the geometry as it is handed
// over (after the rotateX that stands the profile along z, so the axis is z).
function assertLatheOutward(geo, what) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  let top = -Infinity;
  for (let i = 0; i < p.count; i++) top = Math.max(top, p.getZ(i));
  let up = 0, down = 0;
  for (let i = 0; i < p.count; i++) {
    if (p.getZ(i) < top - 1e-4) continue;
    const nz = n.getZ(i);
    if (nz > 0.5) up++; else if (nz < -0.5) down++;
  }
  if (down > up)
    console.warn(`§148: ${what} is wound inside out — ${down} of its ${up + down} top-face normals point `
      + 'DOWN. Reverse the profile; ringGeo\'s direction (bore bottom → out → up → back in) is the convention');
}

// `screwShank` is how far a screw's body runs below its head — the plate's
// remaining thickness under the seat, passed by the host because only the
// host knows it (SEAT_FIT's rule: draw the fastener as far as its own drawn
// body goes, and cut the host for it).
// TODO 192 step 2 — the stone's top stands this fraction of the chaton's
// thickness below its rim (a set stone sits under its bezel). Exported because
// a pivot that runs THROUGH the hole is cut to it before the plate exists.
export const CHATON_STONE_SET = 0.08;
// `holeR` is the stone's hole, turned for its pivot; `boreR` stays the SETTING'S
// size, which the stone's outside, the gold ring, the screw circle and the
// plate's counterbore are all proportions of (§148's one family). Defaults to
// boreR — a chaton whose staff runs full size through it, as before.
export function makeChaton({ boreR, holeR = boreR, thickness = 0.35, screwCount = 3, screwPhase = 0, screwShank = 0 }) {
  const g = new THREE.Group();
  const rubyR = jewelOuterR(boreR);
  const outerR = chatonOuterR(boreR);
  const t = thickness;
  // The screws first: the chaton's rim is CUT for them, so their dimensions
  // are inputs to its profile rather than furniture added afterwards.
  //
  // headT is DECOUPLED from t, and it has to be. A screw head is real stock
  // and carries no kind entry on purpose (`STOCK_KIND_BY_MESH`: "they are
  // real stock at STOCK_MIN_U and must keep answering to the wheel floor"),
  // so at t·0.5 the members splitting a 0.8 plate cannot all clear the floor:
  // the head would want t ≥ 0.633 while the bearing collar under the chaton
  // caps t at 0.483. §20 hit exactly this on the plate screws and decoupled
  // the same way. Proportional where the host is thick enough to afford it,
  // floored where it is not.
  const headR = CHATON_HEAD_R, headT = Math.max(STOCK_MIN_U, t * 0.5);
  const screwR = chatonScrewR(boreR);
  // §148 — THE CHAMFER THE HEADS SIT IN, solved rather than styled.
  //
  // A countersunk head is a cone: at distance ρ from its own axis its
  // underside stands at −headT·(headR − ρ)/(headR − r0), so it only reaches
  // full depth at r0 = screwShankR. Along the line of centres a point at
  // chaton-radius r is ρ = screwR − r from the screw's axis, and the head's
  // inner edge lands exactly on r = outerR − CHATON_SCREW_LAP. So the gold
  // the heads occupy is a CONE about the chaton's own axis running from
  // nothing at that radius to this depth at the rim — a turned chamfer, which
  // is what it is on the lathe and what it looks like from above.
  //
  // Everywhere OFF that line the head's ρ is larger and its cone shallower,
  // while the chamfer is turned to the deepest case, so the chamfer clears
  // the head at every azimuth. That is the whole reason the head is a cone: a
  // cheese head would take headT of gold across the lap and leave 0.054 mm
  // under it.
  //
  // §148 — AND IT IS SUNK ONE SEAT FIT DEEPER THAN THAT, which is not a
  // detail. Cut to the head's own cone the two surfaces do not merely touch
  // at a point: they COINCIDE along the whole line of centres and lie within
  // microns of each other either side of it, which is a grazing pair over an
  // area — and the renderer shows that as the chaton being shattered by a
  // surface passing through it. Real countersunk heads do bear on their
  // seats, so the coincidence is honest and the artefact is the modelling
  // problem; SEAT_FIT is this movement's answer to exactly that ("every face
  // held off its host by seat margins — coincident planes z-fight; see the
  // bridge jewels"), and it is the fit these two parts already assemble on.
  const chamferD = headT * CHATON_SCREW_LAP / (headR - screwShankR(headR)) + SEAT_FIT;
  if (t - chamferD < STOCK_MIN_U)
    console.warn(`§148: chaton ledge under the screw heads is ${(t - chamferD).toFixed(4)} u, `
      + `under the ${STOCK_MIN_U.toFixed(4)} stock floor — the host is too thin to carry a screwed chaton`);

  // Gold ring. Lathe profile: the chamfered rim the heads clamp, the outer
  // wall, then the OIL SINK — the underside is dished out around the bore so
  // oil is held at the pivot by surface tension instead of creeping away
  // along the plate.
  //
  // §148 — AND IT TRAVELS THE OTHER WAY, which was not a style question. A
  // lathe profile's DIRECTION is the surface's orientation: written from the
  // top face outward, as this was, every normal comes out pointing INTO the
  // solid. Back-face culling then hides the faces you are looking at and shows
  // the ones behind them — so the ring rendered as its own UNDERSIDE, which in
  // this movement is coplanar with the bearing collar it bottoms on, and the
  // pair z-fought into a shattered gold band. Both of this builder's lathes
  // were written that way and had been since §132; it took a ring wide enough
  // to see through for anyone to notice, which is the whole argument for the
  // assert below. The convention is `ringGeo`'s and it is one sentence: start
  // at the bore's bottom, travel OUT, UP, and back IN.
  const pts = [
    new THREE.Vector2(rubyR, 0),
    new THREE.Vector2(rubyR, -t * 0.35),
    new THREE.Vector2(rubyR * 1.02, -t * 0.55),
    new THREE.Vector2(rubyR * 1.02, -t),
    new THREE.Vector2(outerR, -t),
    new THREE.Vector2(outerR, -chamferD),
    new THREE.Vector2(outerR - CHATON_SCREW_LAP, 0),  // the turned chamfer the heads sink into
    new THREE.Vector2(rubyR, 0),
  ];
  // LatheGeometry revolves about +Y — the profile's second coordinate comes
  // out as height in Y, so it has to be stood up along Z like every other
  // lathe part here (makePillar does the same).
  const ringG = new THREE.LatheGeometry(pts, 40);
  ringG.rotateX(Math.PI / 2);
  assertLatheOutward(ringG, "the chaton's gold ring");
  // NAMED, with the stone below and the plate's own lands beside them: an
  // unnamed mesh cannot be reached by `STOCK_KIND_BY_MESH` at all, so it
  // takes the wheel default in silence — §107's lesson, paid here in advance.
  const bezel = new THREE.Mesh(ringG, MATS.gold);
  bezel.name = 'chatonBezel';
  g.add(bezel);

  // Ruby, pressed in: its top face slightly below the gold rim (as a set
  // stone sits), the pivot's bore through it, and the OIL SINK dished into
  // its underside — ONE closed lathe solid, which is the §132 fix.
  //
  // It was an extruded annulus plus a separate `openEnded` cone standing in
  // for the dish, and that cone was two defects at once. It was an OPEN
  // surface, which `meshClearance` reads as a colliding one — its parity
  // raycast counts crossings and so assumes a closed solid (TODO 27 measured
  // an open body CONFIRM an overlap against a part 3.7 units away). And its
  // AABB thin axis was 0.22·t, a third of the wheel floor, on a mesh nothing
  // had kinded. Revolving the dish into the stone's own profile removes the
  // mesh rather than declaring it: a jewel with a sink cut in it is what the
  // part IS.
  //
  // TODO 12: stone at CHATON_RUBY_FRAC·t (was 0.62). Its AABB section is
  // that full height; at the bore the sink leaves 0.52·t, which is the sink
  // doing its job and is why real pressed jewels are dimensioned on their rim.
  const zT = -t * CHATON_STONE_SET, zB = zT - t * CHATON_RUBY_FRAC, zS = zB + t * 0.22;
  const rubyPts = [
    new THREE.Vector2(holeR, zT),
    new THREE.Vector2(holeR, zS),
    new THREE.Vector2(boreR * 1.05, zS),   // the dish, falling from the setting's bore
    new THREE.Vector2(rubyR * 0.98, zB),
    new THREE.Vector2(rubyR, zB),
    new THREE.Vector2(rubyR, zT),
    new THREE.Vector2(holeR, zT),
  ];
  const rubyG = new THREE.LatheGeometry(rubyPts, 32);
  rubyG.rotateX(Math.PI / 2);
  assertLatheOutward(rubyG, "the chaton's stone");
  const jewel = new THREE.Mesh(rubyG, MATS.ruby);
  jewel.name = 'chatonJewel';
  g.add(jewel);

  // Blued screws, heads FLUSH with the top face and lapping the rim: the head
  // reaches CHATON_SCREW_LAP back over the chaton's chamfer, and its body
  // runs down a tapped hole in solid plate outside the counterbore. Sunk, not
  // proud: nothing on this face may stand above the plate — the hack blade
  // passes 0.18 over it. (§20: the shared merged builder — this loop was its
  // template, and each chaton's screws cost TWO meshes, not 2N.)
  //
  // §148 — and the body EXISTS. §132's screws stood on the counterbore's own
  // rim, where half of any hole would have been void, so they were heads with
  // nothing under them: a decoration in the shape of a fastener. The screw
  // circle is solved out to where its hole is entirely in metal
  // (chatonScrewR), and the host cuts that hole and bores the seat's land for
  // it — the pillar screws' construction, which is the movement's one way of
  // seating a screw.
  g.add(makeScrews({
    at: Array.from({ length: screwCount }, (_, i) => {
      const a = screwPhase + (i / screwCount) * Math.PI * 2;
      return { x: Math.cos(a) * screwR, y: Math.sin(a) * screwR, z: 0, a,
        shank: screwShank || undefined, tapped: true };
    }),
    headR, headT, taper: CHATON_SCREW_TAPER,
  }));

  g.userData.outerR = outerR;
  g.userData.rubyR = rubyR;
  g.userData.boreR = boreR;
  g.userData.screwR = screwR;
  g.userData.screwOuterR = screwR + headR;
  g.userData.headR = headR;
  g.userData.headT = headT;
  g.userData.chamferD = chamferD;
  g.userData.thickness = t;
  return g;
}

// Flush rubbed-in jewel — the same vocabulary as the escape-bridge and
// 3/4-plate stones: a ruby annulus sunk in a shallow counterbore, every
// face held off its host by seat margins (coincident planes z-fight; see
// the bridge jewels). The hosts here are solid meshes with no real bore
// cut, so the counterbore is carried by a low nickel collar whose rim
// stands a hair proud of the surface (local z = 0 is the host's face):
// from above you read polished rim → recess → sunken ruby, matching the
// rubbed-in stones above. Replaces the old brass-ring-plus-torus
// appliqué that sat ON the surface like a donut.
// TODO 192 step 2 — `holeR` is the STONE'S HOLE, turned for the pivot that
// runs in it (pivot + PIVOT_BORE_CLEAR). It used to be r·0.5 whatever ran
// there, so a 0.5 staff stood 0.15 off a 0.65 hole and bore on nothing; the
// setting's other dimensions stay proportions of `r`, the stone's size.
// The stone's height in a setting of size r, setting-local — the ONE copy of
// that stack, read by makeJewelSetting and by anything that must cut a pivot
// to a stone before the stone exists (cockJewelStone).
export function jewelStone(r) {
  const rimTop = 0.1, d = Math.max(r * 0.35, 0.3);
  const rubyDepth = Math.max(d * 0.8, STOCK_MIN_U);
  return { rimTop, d, rubyDepth, top: rimTop - SEAT_FIT, bottom: rimTop - SEAT_FIT - rubyDepth };
}
export function makeJewelSetting({ r, holeR = r * 0.5 }) {
  const g = new THREE.Group();
  const st = jewelStone(r);
  const rimTop = st.rimTop;              // hair proud of the host face
  const seatGap = SEAT_FIT;              // same fit the bridge uses (TODO 27)
  const wallR = r * 1.15;                // counterbore wall
  const outerR = r * 1.6;
  const d = st.d;                        // recess depth into the host
  // TODO 70/75 — a CLOSED profile, travelled ringGeo's way (bore bottom →
  // out → up → back in). The old one was four points that never returned —
  // an open shell, wound inside out — and an open mesh is the parity
  // raycast's measured hazard (TODO 27). Closing it carries the counterbore
  // wall down to the collar's own floor, −d − 0.1, which the outer wall
  // already reached: the collar is now the solid ring it was drawn as.
  const floor = -d - 0.1;
  const pts = [
    new THREE.Vector2(wallR, floor),
    new THREE.Vector2(outerR, floor),
    new THREE.Vector2(outerR, rimTop),
    new THREE.Vector2(wallR, rimTop),
    new THREE.Vector2(wallR, floor),
  ];
  const collarG = new THREE.LatheGeometry(pts, 32);
  collarG.rotateX(Math.PI / 2); // stand the profile up along Z
  assertLatheOutward(collarG, 'a jewel setting\'s collar');
  const collar = new THREE.Mesh(collarG, MATS.nickel);
  collar.name = 'chatonCollar';   // §322/§329: NAMED — TODO 295 declares its press fit in the host it is now bored into
  g.add(collar);
  // TODO 12: the stone at floor stock. d·0.8 gave 0.269 u at the balance
  // cock's setting; the max floors it at 0.12 mm while staying inside the
  // collar's lathe wall, which reaches −d−0.1 (deepest stone bottom here is
  // rimTop − seatGap − STOCK_MIN_U = −0.30 against −0.436).
  const rubyDepth = st.rubyDepth;
  const ruby = new THREE.Mesh(ringExtrude(wallR - seatGap, holeR, rubyDepth, 32), MATS.ruby);
  ruby.position.z = rimTop - seatGap - rubyDepth / 2; // top sits below the rim
  ruby.name = 'chatonStone';
  g.add(ruby);
  g.userData.r = r;
  // Where the stone is, setting-local, so a pivot can be run THROUGH it
  // rather than to a height someone guessed.
  g.userData.stone = { top: rimTop - seatGap, bottom: rimTop - seatGap - rubyDepth, holeR };
  return g;
}

// TODO 184 — the pillar is sized FROM ITS SCREW, not from its height: the
// caller passes the body radius `bodyR` (the land is 1.5× it, the proportion
// this profile has always had) and the TAPPED BORE the plate screw threads
// into — `tapR` (screwTapR of the screw's head: the thread's flanks bear on
// the metal) and `tapDepth` from the top face. It used to be `height · 0.09`,
// so the pillar's section was a fraction of the gap between the plates and
// its top face was solid: the screw above it had nothing to thread into.
// TODO 184 step 3 — and a TENON at the foot: `tenonR` × `tenonLen` below the
// foot land's face, which is the shoulder the pillar seats on the base plate
// with. It passes the plate's whole thickness and ends flush, which is what
// makes it a joint rather than a column standing on a face; TODO 200 draws its
// riveted end too (`rivetC`, below), set into the plate's countersunk land.
// TODO 200 — the pillar's lathe segment count, named: the base plate's
// countersunk land is turned on it too, so the spread head and its seat touch
// facet for facet rather than crossing at the chords.
export const PILLAR_SEGMENTS = 24;
// `rivetC` is the riveted end's spread (TODO 200): the tenon's last rivetC of
// length is a 45° cone out to tenonR + rivetC, set into the host's countersink.
export function makePillar({ height, bodyR, tapR = 0, tapDepth = 0, tenonR = 0, tenonLen = 0, rivetC = 0 }) {
  const rr = bodyR;
  const foot = tenonR > 0 && tenonLen > 0
    ? [new THREE.Vector2(0, -tenonLen),
       ...(rivetC > 0 ? [new THREE.Vector2(tenonR + rivetC, -tenonLen), new THREE.Vector2(tenonR, -tenonLen + rivetC)]
                      : [new THREE.Vector2(tenonR, -tenonLen)]),
       new THREE.Vector2(tenonR, 0)]
    : [new THREE.Vector2(0, 0)];
  const top = tapR > 0 && tapDepth > 0
    ? [new THREE.Vector2(tapR, height),
       new THREE.Vector2(tapR, height - tapDepth),
       new THREE.Vector2(0, height - tapDepth)]
    : [new THREE.Vector2(0, height)];
  const pts = [
    ...foot,
    new THREE.Vector2(rr * 1.5, 0),
    new THREE.Vector2(rr * 1.5, height * 0.07),
    new THREE.Vector2(rr, height * 0.12),
    new THREE.Vector2(rr, height * 0.5),
    new THREE.Vector2(rr * 1.25, height * 0.55),
    new THREE.Vector2(rr, height * 0.6),
    new THREE.Vector2(rr, height * 0.88),
    new THREE.Vector2(rr * 1.5, height * 0.93),
    new THREE.Vector2(rr * 1.5, height),
    ...top,
  ];
  const geo = new THREE.LatheGeometry(pts, PILLAR_SEGMENTS);
  geo.rotateX(Math.PI / 2); // stand pillar along Z
  geo.translate(0, 0, -height / 2);
  const m = new THREE.Mesh(geo, MATS.brass);
  m.userData.height = height;
  return m;
}

// §325 landing 6 — A RIM LAND: the base plate's own raised boss, the back plate's seat in the frame built WITHOUT
// pillars (?frame=lands). It is one piece with the plate, so it has no tenon, no shoulder and no rivet: the foot is
// SUNK `root` into the slab (the pocket floors' lap, so no two walls are coincident) and the column stands `height`
// above the face to the back plate's underside, the same radius all the way (a land is turned from the plate's
// stock, not fitted to it) with the plate screw's TAPPED BORE from the top face. Closed, axis +z, the foot at
// z = −root and the top at z = height; the caller names it 'backPlate' (support resolves the plate by that name).
export function makeRimLand({ height, root, r, tapR, tapDepth }) {
  const pts = [
    new THREE.Vector2(0, -root),
    new THREE.Vector2(r, -root),
    new THREE.Vector2(r, height),
    new THREE.Vector2(tapR, height),
    new THREE.Vector2(tapR, height - tapDepth),
    new THREE.Vector2(0, height - tapDepth),
  ];
  const geo = new THREE.LatheGeometry(pts, PILLAR_SEGMENTS);
  geo.rotateX(Math.PI / 2);
  assertLatheOutward(geo, 'a rim land');
  return geo;
}

// TODO 200 — the countersunk land a riveted tenon is set into: a closed ring,
// axis +z, its bore tenonR from the top face down to the countersink and then
// a 45° cone out to mouthR at the bottom face (z0), outerR beyond. Travelled
// ringGeo's way, bore bottom → out → up → back in.
export function makeRivetLand({ tenonR, mouthR, outerR, z0, z1, segments }) {
  const c = mouthR - tenonR;
  const pts = [
    new THREE.Vector2(mouthR, z0),
    new THREE.Vector2(outerR, z0),
    new THREE.Vector2(outerR, z1),
    new THREE.Vector2(tenonR, z1),
    new THREE.Vector2(tenonR, z0 + c),
    new THREE.Vector2(mouthR, z0),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.rotateX(Math.PI / 2);
  assertLatheOutward(geo, 'a riveted tenon\'s countersunk land');
  return geo;
}

// Brand mark (§27) — the house signature: a lemniscate of Bernoulli (∞)
// whose pinched crossing reads as an hourglass waist. One closed curve,
// two reads a quarter-turn apart: lobes horizontal = infinity, lobes
// vertical = hourglass — the §27 orientation question dissolves on a
// part that SPINS (the crown), and a static carrier just picks its read
// by rotation at placement.
//
// SHARED and parameterised so a caseback or buckle can carry the same
// mark later — call it, never inline a copy. The mesh lies in the XY
// plane, lobes along ±X, centreline at z = 0, spanning 2·r wide by
// 2·r·aspect tall with a round stroke of radius tubeR. The CALLER embeds
// it: half-embedding (centreline ON the host surface, proud by exactly
// tubeR) is the house relief convention — see the makeCrown header.
class LemniscateCurve extends THREE.Curve {
  constructor(a, yScale) { super(); this.a = a; this.yScale = yScale; }
  getPoint(t, target = new THREE.Vector3()) {
    // Lemniscate of Bernoulli: x = a·cosθ/(1+sin²θ), y = a·sinθcosθ/(1+sin²θ).
    const th = t * 2 * Math.PI;
    const s = Math.sin(th), c = Math.cos(th), d = 1 + s * s;
    return target.set((this.a * c) / d, (this.a * s * c * this.yScale) / d, 0);
  }
}
// §41 — the brand mark is a WS monogram (Watch Sim), replacing §27's ∞.
//
// SIGNATURE UNCHANGED. §27's acceptance required this be "parameterised and
// CALLED, not inlined, so a second part could reuse it". That held: makeCrown
// is the only call site, it passes { r, tubeR, material }, and it reads none
// of the returned userData. So this is a body swap with ZERO call-site edits,
// which is the test §41 was written to run. `aspect` and the tube-tessellation
// arguments are gone because they described a lemniscate; nothing passed them.
//
// STROKE WIDTH AND RELIEF, derived — not eyeballed. The house relief
// convention half-embeds the mark: centreline on the host surface, proud half
// standing off it. makeCrown budgets exactly `tubeR` of proud height for this
// mark (`g.userData.totalH = faceZ + tubeR`), so the relief is fixed by the
// caller and the only free choice is stroke WIDTH. Take it from the shape the
// ∞ already proved inside the envelope: its stroke was a round tube of radius
// tubeR, i.e. 2·tubeR wide standing tubeR proud. Keeping that ratio —
//
//     stroke width = 2 × proud height
//
// — means the relief is never a knife edge: at engraving scale a stroke
// narrower than twice its relief cannot be cut, and reads as a scratch rather
// than a mark. On the winding crown (bodyR 5.425) tubeR is 0.461 units, so the
// strokes are 0.922 u = 0.349 mm wide standing 0.175 mm proud (§39's
// UNIT_MM = 0.379). That is engraving scale and among the thinnest detail on
// the part, as §41 predicted; §40's census is the check on whether it is too
// fine.
//
// THE COUNTER. The S's counter — the gap its arcs enclose — is held at one
// full stroke width. Below that the two arcs read as a filled blob at crown
// size, which is the specific way a monogram fails.
//
// The crown ROTATES and WS is not symmetric, so it sits upside down for half
// of every turn. Accepted, per §41: real crowns carry brand marks and they
// spin. §27's ∞ read the same either way; this deliberately trades that for
// brand specificity.
// §88 — the SHAPES, split out of the mesh so ONE construction serves two
// outputs. `tools/make-favicon.mjs` renders these same outlines to
// `favicon.svg`: a favicon drawn by eye would be a second definition of the
// house mark, free to drift from the crown the moment either was touched.
// Nothing below changed when it moved out here — the mesh builder now calls
// this and extrudes what it returns.
export function brandMarkShapes({ r, tubeR }) {
  // FIT. The call site sizes its budget for the ∞, which was a wide, flat curve
  // using almost none of the vertical box. Two upright letters use ALL of it,
  // so filling the same budget crowds the cap rim and the quiet reveal
  // disappears. Both glyphs are therefore drawn inside a box scaled by FIT.
  //
  // Scaling r AND tubeR together, rather than the layout alone, is what keeps
  // this honest: stroke width stays 2 × proud height, and the counter-to-
  // stroke ratio the legibility assert tests is scale-invariant, so a smaller
  // mark cannot quietly become an illegible one. Standing less proud than the
  // caller budgeted is safe — makeCrown's totalH is a ceiling, not an equality.
  const FIT = 0.72;
  r = r * FIT; tubeR = tubeR * FIT;
  const sw = 2 * tubeR;              // stroke width, per the derivation above
  const depth = 2 * tubeR;           // half-embedded: extruded symmetrically about z = 0
  // Cap height. The ∞'s 0.52 aspect described its CENTRELINE; its ink stood one
  // tube radius proud of that at top and bottom, so the height it really
  // occupied was 2·r·0.52 + 2·tubeR. Taking the centreline figure gave the S
  // 0.92 units less room than the mark being replaced, and the counter assert
  // below caught it firing on both crowns. Match the ink, not the spine.
  const H = 2 * r * 0.52 + 2 * tubeR;
  // INK BUDGET. makeCrown sizes markR so the mark's ink edge plus one stroke
  // of quiet reveal lands on the cap's face rim: it assumes a half-width of
  // r + tubeR, exactly as the ∞'s tube gave. Both glyphs live inside that.
  const halfW = r + sw / 2;
  const gap = r * 0.10;                              // breathing space between the letters
  const wHalf = (halfW * 2 - gap) * 0.30;            // W is the wider glyph
  const sHalf = (halfW * 2 - gap) * 0.20;
  const wCx = -halfW + wHalf;                        // W packed left
  const sCx = halfW - sHalf;                         // S packed right
  const shapes = [];

  // --- W: four strokes, each stroked individually --------------------------
  // The first cut wrote the W as ONE closed outline, offsetting the inner
  // return in x only. That is not a constant-width stroke on a slanted limb —
  // the offset has to run along the segment's NORMAL — so the outline
  // self-intersected and triangulated into slivers: on screen the W was a few
  // stray edges. Stroking each segment separately and letting the quads
  // overlap at the joints is exact for the limb width and needs no mitre
  // solve; the overlaps are interior to opaque metal and never show.
  const midY = H * 0.34;                             // centre peak stops short of the cap line
  const X = (t) => wCx + t * wHalf;                  // t in [-1, 1] spans the glyph
  const spine = [[X(-1), H], [X(-0.5), 0], [X(0), midY], [X(0.5), 0], [X(1), H]];
  for (let i = 0; i < spine.length - 1; i++) {
    const [x0, y0] = spine[i], [x1, y1] = spine[i + 1];
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    const ux = dx / L, uy = dy / L;                  // along the limb
    const nx = -uy * (sw / 2), ny = ux * (sw / 2);   // across it
    // Extend each end by half a stroke so consecutive quads close the vertex.
    const ex = ux * (sw / 2), ey = uy * (sw / 2);
    // WINDING. ExtrudeGeometry takes its face orientation from the outline's
    // winding, and this quad's winding flips with the limb's direction — the
    // W's down-going limbs came out inverted, so their faces pointed into the
    // crown and only the silhouette edges showed. absarc always emits CCW,
    // which is why the S was unaffected and the bug looked like a W-only
    // problem. Force CCW by signed area rather than by reasoning about which
    // limbs slope which way.
    let quad = [[x0 - ex + nx, y0 - ey + ny], [x1 + ex + nx, y1 + ey + ny],
                [x1 + ex - nx, y1 + ey - ny], [x0 - ex - nx, y0 - ey - ny]];
    const area2 = quad.reduce((acc, q, k) => {
      const w2 = quad[(k + 1) % 4];
      return acc + (q[0] * w2[1] - w2[0] * q[1]);
    }, 0);
    if (area2 < 0) quad = quad.slice().reverse();
    const sh = new THREE.Shape();
    sh.moveTo(quad[0][0], quad[0][1]);
    for (let k = 1; k < 4; k++) sh.lineTo(quad[k][0], quad[k][1]);
    sh.closePath();
    shapes.push(sh);
  }

  // --- S: two arcs with a counter -----------------------------------------
  // Each half is an ANNULAR SECTOR — outer arc out, inner arc back — exact
  // rather than a polyline approximation, and the stroke width IS the
  // difference of the two radii, so it cannot drift from the W's.
  //
  // sR is SOLVED, not chosen: two stacked bowls whose centres sit one stroke
  // half-height from each cap line must be 2·sR apart for the spine to run
  // continuously, which gives (H − sw) − 2·sR = 2·sR.
  const sR = Math.min((H - sw) / 4, sHalf - sw / 2);
  // §41's legibility floor: the counter is the hole each bowl encloses, and
  // below one stroke width the two arcs read as a filled blob at crown size.
  const counter = 2 * (sR - sw / 2);
  if (counter < sw)
    console.warn(`§41 monogram: S counter ${counter.toFixed(3)} < one stroke ${sw.toFixed(3)} — the bowls will fill in at crown scale`);
  const bowl = (cy, a0, a1, cw) => {
    const sh = new THREE.Shape();
    sh.absarc(sCx, cy, sR + sw / 2, a0, a1, cw);
    sh.absarc(sCx, cy, sR - sw / 2, a1, a0, !cw);
    sh.closePath();
    return sh;
  };
  // The two bowls must be TANGENT AT THE JOIN or the letter is just two arcs.
  // With centres 2·sR apart the upper circle's bottom (−90°) and the lower
  // circle's top (+90°) are the same point, so each arc has to START there and
  // sweep away. The first cut had them opening at unrelated angles and ending
  // 1.36·sR apart — on screen it read as a 3, not an S.
  //   upper: free end upper-right, CCW over the top and down the left to the join
  //   lower: from the join, clockwise round the right and down to the lower-left
  const cyTop = H - sR - sw / 2, cyBot = sR + sw / 2;
  const FREE = Math.PI * 0.25;                       // where each tail stops
  shapes.push(bowl(cyTop, FREE, Math.PI * 1.5, false));
  shapes.push(bowl(cyBot, Math.PI * 0.5, -Math.PI * 0.75, true));

  // r and tubeR travel with the shapes because FIT scaled them: every consumer
  // needs the FITTED figures, not the caller's budget.
  return { shapes, r, tubeR, H, sw, depth };
}

export function makeBrandMark({ r, tubeR, material = MATS.steel, curveSegments = 10 }) {
  const m = brandMarkShapes({ r, tubeR });
  const geos = m.shapes.map((sh) => {
    const g = new THREE.ExtrudeGeometry(sh, { depth: m.depth, bevelEnabled: false, curveSegments });
    g.translate(0, -m.H / 2, -m.depth / 2); // centre the monogram on the face, half-embedded
    return g;
  });
  const merged = mergeGeos(geos, m.shapes.map((_, i) => `stroke#${i}`));
  // The monogram's strokes CROSS by design — an ∞ is its crossings — so
  // every stroke pair is declared expected-overlap (meshIntegrity skips
  // declared pairs and reports the skip; an undeclared overlap would be a
  // real finding, but here there is no such thing as an illegal crossing).
  merged.userData.subBodyOverlapOk = m.shapes.flatMap((_, i) =>
    m.shapes.slice(i + 1).map((_, j) => [`stroke#${i}`, `stroke#${i + 1 + j}`]));
  const mesh = new THREE.Mesh(merged, material);
  mesh.userData = { r: m.r, tubeR: m.tubeR, height: m.H, strokeWidth: m.sw, proud: m.tubeR };
  return mesh;
}

// Minimal geometry merge — the three examples' BufferGeometryUtils is not
// vendored. Position+normal only, which is all ExtrudeGeometry produces here.
// Callers: makeScrews' three batched bodies, the ∞ monogram, and makeDial's
// dialPlate (a caller this comment omitted for a year — §77's audit found
// the list stale, which is its own small argument for the declaration
// below: a table the instruments VALIDATE cannot rot the way a comment can).
//
// §81: it concatenates as triangle soup (that is the cheap way to merge
// unlike geometries) and then WELDS, so it emits indexed output. It is the
// in-house builder of exactly the mesh class tranche A exists for, and it
// merges REPEATED bodies — every screw head is the same lathe — so the weld
// has more to find here than anywhere else.
//
// §77 — the DECLARED route's source of truth. When `names` is given (one
// per input geometry; consecutive equal names coalesce, which is how a
// tapped shank's core-plus-crests stay ONE body), the output carries
// `userData.subBodies = [{ name, triStart, triCount }]` — TRIANGLE ranges
// into the index, never vertex ranges, because the weld preserves the
// triangle list exactly (count, order, winding) while it compacts vertices
// by first occurrence: a later body's duplicate vertex remaps into an
// earlier body's slot range, so a vertex range is not weld-invariant and a
// triangle range is. `meshIntegrity` validates every table it finds
// (bounds, overlap, name reuse) and GATES a malformed one — declare
// beside the cut or not at all.
function mergeGeos(geos, names) {
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of parts) n += g.getAttribute('position').count;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
  let o = 0;
  const subBodies = names ? [] : null;
  for (let i = 0; i < parts.length; i++) {
    const g = parts[i];
    const p = g.getAttribute('position'), q = g.getAttribute('normal');
    pos.set(p.array.subarray(0, p.count * 3), o * 3);
    if (q) nrm.set(q.array.subarray(0, q.count * 3), o * 3);
    if (subBodies) {
      const triStart = o / 3, triCount = p.count / 3;
      const last = subBodies[subBodies.length - 1];
      if (last && last.name === names[i]) last.triCount += triCount;
      else subBodies.push({ name: names[i], triStart, triCount });
    }
    o += p.count;
  }
  const soup = new THREE.BufferGeometry();
  soup.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  soup.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  for (const g of parts) g.dispose();
  const out = weldGeometry(soup);
  if (out !== soup) soup.dispose();
  if (subBodies) declareSubBodies(out, subBodies);   // TODO 108 — the ranges and the index order they mean are one fact
  return out;
}

// Winding crown (§27) — traditional knurled barrel, brand-marked face.
// The knurl-era grip (a ring of ~60 fine bur-prism ridges plus a six-rod
// face rosette; see git history for burPrismGeo) read as prickly light-
// noise and cost ~69 draw calls. §27's first cut replaced the whole
// barrel with an hourglass lathe; the owner kept the TRADITIONAL shape
// instead — straight barrel, chamfered cap — with the knurling ENLARGED:
// fewer, larger, ROUND ridges (soft smooth-shaded scallops, not keels),
// and makeBrandMark's ∞ raised on the flat outer face, half-embedded per
// the house relief convention (centreline ON the host surface, so it
// reads as machined, not glued on). The mark needs no orientation
// choice: the crown spins when wound, so infinity and hourglass are the
// same mark a quarter-turn apart.
//
// Base sits at z = 0, the face points along +Z (per the builder
// convention; main.js tips it onto the stem).
//
// ENVELOPE BUDGET — the constraint the constants below derive from: the
// redesign must stay INSIDE the knurl-era proven swept envelope, radius
// ≤ bodyR + 0.112 (the old keels' proud height: ridge section 0.16,
// seated 0.3 sunk) and axial length ≤ bodyH + CAP_H + 0.16·bodyR (the
// retired rosette rods' proud radius) — because every standing
// clearance/penetration row in the inspector battery was proven against
// that envelope, so staying inside it cannot create a new contact
// anywhere in the pose space. Asserted at the bottom (boot is silent —
// a warn means the envelope regressed).
export function makeCrown({ bodyR = 3.1, bodyH = 2.6, material = MATS.steel }) {
  const g = new THREE.Group();
  const CAP_H = 0.55;            // chamfer band height — unchanged from the knurl era
  const R_BUDGET = bodyR + 0.112;            // knurl-era proven radial envelope
  const H_BUDGET = bodyH + CAP_H + bodyR * 0.16; // knurl-era proven axial envelope
  const faceZ = bodyH + CAP_H;   // face plane — where the knurl-era cap face sat,
                                 // so the stem-axis layout at both call sites is untouched
  const RADIAL_SEGS = 28; // barrel/cap silhouette sagitta at bodyR 5.4 ≈ 0.03 — invisible;
                          // trimmed from the old 48 to buy the knurl its triangles (budget below)

  const body = new THREE.Mesh(new THREE.CylinderGeometry(bodyR, bodyR, bodyH, RADIAL_SEGS, 1), material);
  body.geometry.rotateX(Math.PI / 2); // cylinder axis Y → Z
  body.position.z = bodyH / 2;
  g.add(body);

  // Enlarged knurl: round rods along the barrel, smooth-shaded — broad
  // scallops where the old keels prickled. Count still derives from the
  // circumference at the knurl-era pitch/ridge ratio (3.5), so the duty
  // cycle — the classic coin-edge look — survives the size change and any
  // future bodyR change. KNURL_R is the one styled number ("larger", the
  // owner's brief), FLOORED by the tri budget: at 8-seg rods (32 tris
  // each) the 4.0 alarm knob must keep count ≤ 12 for its total to stay
  // under its knurl-era spend (945 tris) → pitch ≥ 2π·4/12 → KNURL_R ≥
  // 0.60. Crest sits EXACTLY on the proven envelope: seat = R_BUDGET −
  // KNURL_R, so the exposed dome is the 0.112 the old keels stood proud.
  const KNURL_R = 0.61;
  const rimN = Math.round((2 * Math.PI * bodyR) / (KNURL_R * 3.5));
  const knurlSeat = R_BUDGET - KNURL_R;
  const ridgeLen = bodyH * 0.9;
  const ridgeGeo = new THREE.CylinderGeometry(KNURL_R, KNURL_R, ridgeLen, 8, 1);
  ridgeGeo.rotateX(Math.PI / 2); // rod axis Y → Z (along the barrel)
  for (let i = 0; i < rimN; i++) {
    const a = (i / rimN) * 2 * Math.PI;
    const ridge = new THREE.Mesh(ridgeGeo, material);
    ridge.position.set(Math.cos(a) * knurlSeat, Math.sin(a) * knurlSeat, bodyH / 2);
    g.add(ridge);
  }

  // Chamfered cap closing the outer face (top radius < bottom radius) —
  // unchanged from the knurl era. The chamfer's drop is named rather than
  // spelled twice: the face mark below sizes itself against this same rim, and
  // the §83 schematic profile draws it, so one number now serves three readers.
  const CAP_DROP = 0.35;
  const capTopR = bodyR - CAP_DROP;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(capTopR, bodyR, CAP_H, RADIAL_SEGS, 1), material);
  cap.geometry.rotateX(Math.PI / 2);
  cap.position.z = bodyH + CAP_H / 2;
  g.add(cap);

  // Face mark: stroke first, then the span it leaves room for. The stroke
  // is 0.085·bodyR — well under the 0.16·bodyR the axial envelope allows
  // for its proud half (asserted below) — and the mark's half-width is
  // whatever fits inside the cap's face rim (capTopR) leaving one
  // stroke-width of quiet border reveal: markR + tubeR (ink edge) +
  // tubeR (reveal) = face rim.
  const tubeR = bodyR * 0.085;
  const markR = capTopR - 2 * tubeR;
  const mark = makeBrandMark({ r: markR, tubeR, material });
  mark.position.z = faceZ; // half-embedded: centreline on the face plane
  g.add(mark);

  g.userData.r = knurlSeat + KNURL_R; // widest point: the knurl crests — ON the budget by construction
  g.userData.totalH = faceZ + tubeR;  // tallest point: face + the mark's proud half
  // §83 — THE KNOB'S PROFILE, exported so the schematic stops calling a crown a
  // gear. A crown carries userData.r, so the tier's generic rotor pass enrolled
  // it and drew a pitch circle plus a spoke in the plane ⊥ the stem: the glyph
  // for "a wheel of this radius", on the one part of the movement a hand turns.
  // The word it wants is a BARREL — two rims, a chamfered face, and meridians
  // that make the winding spin legible — and these are the numbers it is cut
  // from. The barrel radius is the KNURL CREST, not bodyR: the crests are the
  // silhouette an eye sees and the radius every clearance row is written
  // against (R_BUDGET above), so drawing bodyR would understate the part by the
  // 0.112 the ridges stand proud.
  g.userData.crown = { rimR: g.userData.r, bodyH, capR: capTopR, faceZ };
  if (g.userData.r > R_BUDGET + 1e-9 || g.userData.totalH > H_BUDGET + 1e-9)
    console.warn(`makeCrown §27 envelope exceeded: r ${g.userData.r.toFixed(3)} (budget ${R_BUDGET.toFixed(3)}), totalH ${g.userData.totalH.toFixed(3)} (budget ${H_BUDGET.toFixed(3)})`);
  return g;
}

// ---------------------------------------------------------------------------
// Dial & hands
// ---------------------------------------------------------------------------

// Sub-dial face artwork, painted around (cx, cy) at radius sr (canvas px).
// `scale` carries the graduation the CALLER owns: for the reserve well,
// { sweepDeg, hours } — see the `kind === 'reserve'` branch for why they
// cannot be literals here.
// The maker's mark's words, ONE copy: makeDial's reserve-less branch sets the
// same signature on the dial itself, and the reserve well's notch sets it
// there — they were the same string typed twice until §158.
export const MARK_TEXT = 'WATCH SIMULATOR';
// The reserve comb's own fractions, module-scope and EXPORTED since §158,
// because three things outside the paint derive from them: the figure band
// (inside, one line down from the ticks), §159's zone sectors, and the reserve
// HAND's width floor (main.js — a pointer may not be finer than the marks it
// indexes). All were free to restate 0.92 / 0.20 / 0.055 in their own
// arithmetic, which is the drifted-copy failure rule 1 exists for: lengthen a
// major tick and the figures must move with it, widen it and the hand must
// follow.
export const SUBDIAL_TICK_OUTER_F = 0.92;   // tick circle, as a fraction of the well radius
export const SUBDIAL_MAJOR_LEN_F = 0.20, SUBDIAL_MINOR_LEN_F = 0.09;
export const SUBDIAL_MAJOR_W_F = 0.055, SUBDIAL_MINOR_W_F = 0.022;
// §293 — A PRINTED STROKE IS NEVER FINER THAN THE EYE RESOLVES AT THE WRIST.
// The fractions above are the comb's DRAWING; on the 3.2 mm reserve well the
// minor tick came out 0.07 mm, 0.6 arcmin at the wrist, a mark the eye cannot
// see as a mark. So a stroke is the larger of its fraction and its floor: a
// minor at RESOLVE_ARCMIN (the 1′ stroke 20/20 acuity separates), a major one
// resolvable stroke heavier (2′), which is the least that still reads as the
// HEAVIER of two neighbouring marks. Exported because the reserve hand's width
// floor (main.js) is "never finer than the major it indexes" and must read the
// width actually drawn, not the fraction. A caller with no physical scale
// (the bare makeDial smoke test) gets the fraction.
// The seconds comb's own drawn fractions, exported for the small seconds
// hand's width floor (main.js), the reserve comb's rule above.
export const SECONDS_MAJOR_W_F = 0.045, SECONDS_MINOR_W_F = 0.022;
// The small-seconds face's radial layout, as fractions of its well radius sr (the paint below, kind 'seconds'):
// the tick circle, the two tick lengths, and the caption's centre below the pivot.
export const SECONDS_TICK_OUTER_F = 0.92, SECONDS_MAJOR_LEN_F = 0.16, SECONDS_MINOR_LEN_F = 0.09, SECONDS_CAPTION_DY_F = 0.40;
export const SUBDIAL_MINOR_ARCMIN = RESOLVE_ARCMIN;
export const SUBDIAL_MAJOR_ARCMIN = 2 * RESOLVE_ARCMIN;
export const subdialStrokeF = (f, floorArcmin, mmPerSr) =>
  (mmPerSr ? Math.max(f, mmForArcmin(floorArcmin) / mmPerSr) : f);

// §293 — THE WEIGHT IS MEASURED, NOT CHOSEN. A figure reads at the wrist only
// if every stroke in it is a line the eye can resolve (RESOLVE_ARCMIN, the
// floor the ticks take), and a stroke's width is a fact about the font the
// browser actually has, not about the weight asked for: the stack falls from
// Helvetica Neue to Arial, which has no Medium, so the same CSS weight draws
// different metal per machine. So each weight's thinnest stroke is MEASURED on
// a canvas in this browser, as a fraction of the em: the stem of a '1' (a row
// through it) and the sides and the top and bottom of an '0' (a row and a
// column through its centre, the coverage halved for the two strokes each
// crosses). Coverage is the antialiased alpha summed along the line, so a
// fractional pixel counts as the fraction it is. Cached per family and weight:
// it is a property of the installed font, read once.
export const SUBDIAL_WEIGHTS = [300, 400, 500, 600, 700];
const _strokeEmCache = new Map();
export function strokeEmOf(family, weight) {
  const key = `${weight} ${family}`;
  if (_strokeEmCache.has(key)) return _strokeEmCache.get(key);
  let em = null;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const PX = 200, N = 400;
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const c = cv.getContext && cv.getContext('2d', { willReadFrequently: true });
    if (c) {
      c.font = `${weight} ${PX}px ${family}`;
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      const base = N * 0.75;
      const coverage = (glyph, axis, at) => {
        c.clearRect(0, 0, N, N);
        c.fillStyle = '#000';
        c.fillText(glyph, N / 2, base);
        const data = axis === 'row' ? c.getImageData(0, Math.round(at), N, 1).data
          : c.getImageData(Math.round(at), 0, 1, N).data;
        let sum = 0;
        for (let i = 3; i < data.length; i += 4) sum += data[i] / 255;
        return sum;
      };
      const capPx = PX * CAP_PER_EM;
      const midY = base - capPx / 2;
      const w = [
        coverage('1', 'row', base - capPx * 0.4),        // the stem, below the flag
        coverage('0', 'row', midY) / 2,                  // the two sides
        coverage('0', 'col', N / 2) / 2,                 // the top and bottom
      ];
      if (w.every((x) => x > 0)) em = Math.min(...w) / PX;
    }
  }
  _strokeEmCache.set(key, em);
  return em;
}
// The lightest weight whose thinnest stroke, at emF·sr, stands at least
// floorF·sr. With no physical scale or no canvas to measure on, the caller's
// shipped weight. When no weight reaches the floor it returns the heaviest,
// silently: a line is sized so its heaviest weight resolves (resolvableEm), so
// that only happens when a small well has scaled the print down, and the
// well's own under-half rule is what reports that.
function lightestReadableWeight(family, emF, floorF, fallback) {
  if (!(floorF > 0)) return fallback;
  let last = fallback;
  for (const wt of SUBDIAL_WEIGHTS) {
    const e = strokeEmOf(family, wt);
    if (e === null) continue;
    last = wt;
    if (e * emF >= floorF) return wt;
  }
  return last;
}
// The smallest em at which ANY weight of the family resolves: the floor over
// the heaviest weight's measured stroke. A line whose acuity target is smaller
// than this cannot be read whatever weight it takes, so the target is raised to
// it. With nothing measured, no constraint.
function resolvableEm(family, floorF) {
  const e = strokeEmOf(family, SUBDIAL_WEIGHTS[SUBDIAL_WEIGHTS.length - 1]);
  return e ? floorF / e : 0;
}
const SUBDIAL_SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const SUBDIAL_MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
// §293's seconds-face INK in mm, at its acuity floors, for secondsFaceFloorMm: the figures' cap at the glance floor,
// the caption's em at the identify floor, and the resolvable gap. FONT-FREE ON PURPOSE: the paint (kind 'seconds')
// also raises the caption's em to the one where the installed monospace's heaviest weight strokes a resolvable line
// (resolvableEm, a canvas measurement), and that term differs by platform (§332's first CI run: a Linux font moved
// the scale, the case and the hands with it, and the build held its metal 0.017 u inside the outline it was cut to).
// The print scale sets METAL — the case and the hands — so it reads only the arcmin floors; where a platform's
// monospace needs a hair more em than the identify floor (0.8129 against 0.8115 mm here) the paint's one `fit` factor
// absorbs it, a fraction of a percent, far above the half where it warns.
export function secondsFaceInk() {
  return { capMm: mmForArcmin(GLANCE_ARCMIN), gapMm: mmForArcmin(RESOLVE_ARCMIN), captionEmMm: mmForArcmin(IDENTIFY_ARCMIN) / CAP_PER_EM };
}
// THE SMALLEST SECONDS FACE THAT READS (§332): the well radius, in mm, at which the paint's `fit` reaches 1 at the
// arcmin floors — figures and caption in the run from the major ticks' inner end to the caption's centre, less a
// resolvable gap at each end:
//   (TICK_OUTER − MAJOR_LEN − CAPTION_DY)·sr = cap + captionEm·CAP_PER_EM/2 + 2·gap
// The free case scales its whole print down to the print whose seconds well is this radius, and no further.
export function secondsFaceFloorMm() {
  const { capMm, gapMm, captionEmMm } = secondsFaceInk();
  return (capMm + (captionEmMm * CAP_PER_EM) / 2 + 2 * gapMm) / (SECONDS_TICK_OUTER_F - SECONDS_MAJOR_LEN_F - SECONDS_CAPTION_DY_F);
}

// §158's FIGURE BAND, the one law (§308 L4 option B lifted it out of the
// paint so the sector well's extent reads the same three numbers the paint
// draws with): cap height by the glance floor, the gap by the resolve floor,
// the band's centre line one gap and half a cap inside the majors. With no
// physical scale, the pre-§158 fractions.
function reserveScaleFrame(mmPerSr) {
  const capF = mmPerSr ? mmForArcmin(GLANCE_ARCMIN) / mmPerSr : 0.11 * CAP_PER_EM;
  const gapF = mmPerSr ? mmForArcmin(RESOLVE_ARCMIN) / mmPerSr : 0.02;
  const figBandF = SUBDIAL_TICK_OUTER_F - SUBDIAL_MAJOR_LEN_F - gapF - capF / 2;
  return { capF, gapF, figBandF };
}
// §308 L4 option B — a tabular figure's ADVANCE in the reserve's face
// (Helvetica Neue / Helvetica / Arial all set every digit on 556/1000 em: the
// figures are tabular so a column of them aligns). The figure is centred on
// its tick, so half of it stands past the sweep's last graduation.
export const DIGIT_ADVANCE_EM = 0.556;
// §308 L4 option B — THE SECTOR WELL'S EXTENT AT RADIUS r, read off what is
// printed on it (paintSubdialFace's own fractions) and the hand that sweeps
// it, so nothing here is a chosen angle:
//  · HUB LAND — the disc about the pivot that carries the floor's bore and
//    the hand's tail: the tail's far corner (hypot(tail, half-width)) plus the
//    one margin, never less than the bore's own ring (`hubMinR`, the caller's
//    bore + wall + margin);
//  · HALF-ANGLE — half the sweep, plus the widest of the three things that
//    stand past the sweep's end graduations: the hand's own edge (its
//    half-width plus the margin, at the hub land's radius, where a radial
//    flank comes nearest a radial hand), the end figure's half advance plus
//    one resolvable gap (at the figure's inner edge), and the end tick's
//    half-width plus the gap (at its inner end).
// The radius itself is the CALLER's (solveKeyless sizes it to the corner);
// the print is a fraction of it exactly as on a disc.
export function reserveSectorExtent({ r, sweepDeg, hours, mmPerSr, handHalfW, handTail, hubMinR, handLen = null }) {
  const { capF, gapF, figBandF } = reserveScaleFrame(mmPerSr);
  const gap = gapF * r;
  const hubR = Math.max(Math.hypot(handTail, handHalfW) + CLEAR_MARGIN, hubMinR);
  const asin1 = (x) => Math.asin(Math.min(1, x));
  const hand = asin1((handHalfW + CLEAR_MARGIN) / hubR);
  const em = (capF / CAP_PER_EM) * r;
  const figAt = (digits) => asin1((digits * DIGIT_ADVANCE_EM * em / 2 + gap) / ((figBandF - capF / 2) * r));
  const fig = Math.max(figAt(1), hours % 12 === 0 ? figAt(String(hours).length) : 0);
  const tickAtEnd = (major) => {
    const w = subdialStrokeF(major ? SUBDIAL_MAJOR_W_F : SUBDIAL_MINOR_W_F, major ? SUBDIAL_MAJOR_ARCMIN : SUBDIAL_MINOR_ARCMIN, mmPerSr) * r;
    const len = (major ? SUBDIAL_MAJOR_LEN_F : SUBDIAL_MINOR_LEN_F) * r;
    return asin1((w / 2 + gap) / (SUBDIAL_TICK_OUTER_F * r - len));
  };
  const tick = Math.max(tickAtEnd(true), tickAtEnd(hours % 12 === 0));
  const halfRad = Math.min((sweepDeg * Math.PI) / 360 + Math.max(hand, fig, tick), Math.PI - 1e-3);
  // the caption's line: centred between the hub land (plus a gap) and the
  // figures' inner edge (less a gap) — a fan has no notch to letter in
  const captionF = ((hubR / r + gapF) + (figBandF - capF / 2 - gapF)) / 2;
  return { halfRad, hubR, captionF, terms: { hand, fig, tick },
    hand: handLen ? { len: handLen, halfW: handHalfW, tail: handTail, sweepRad: (sweepDeg * Math.PI) / 180 } : null };
}

function paintSubdialFace(ctx, scx, scy, sr, kind, scale = {}, ground = null, shippedGround = null) {
  // §196 — ONE ink for everything this function prints, SOLVED against the
  // well's own ground. Before §196 this was a literal '#1c1c22' at four
  // sites — a second transcription of DIAL_TRACK_INK two hex units off it,
  // and the §159 zone solve scored against the constant, i.e. against an
  // ink that was NOT the one printed over the zones. Unifying to the solved
  // ink moves the shipped print by those two units (imperceptible) and
  // closes both transcriptions; a caller with no ground gets the dark pole,
  // which is what the literal was.
  const ink = ground ? solveInk([ground]) : DIAL_TRACK_INK;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  const tickAt = (mathDeg, r1, len, w) => {
    const a = (mathDeg * Math.PI) / 180;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(scx + Math.cos(a) * r1, scy - Math.sin(a) * r1);
    ctx.lineTo(scx + Math.cos(a) * (r1 - len), scy - Math.sin(a) * (r1 - len));
    ctx.stroke();
  };
  // Label fanned along an invisible circle of radius r centred on the
  // sub-dial: each character sits on the arc, upright, reading left→right.
  // Orientation follows the classic bezel/coin convention — tops point
  // radially OUTWARD by default (upper-arc labels), and `inward` flips
  // tops toward the pivot for lower-arc labels so nothing renders
  // upside-down. Caller sets font/fill first (widths are measured with the
  // active font).
  const arcLabel = (txt, centerMathDeg, r, inward = false) => {
    const widths = [...txt].map((ch) => ctx.measureText(ch).width);
    const extra = sr * 0.008;
    const total = widths.reduce((s, w) => s + w + extra, -extra) / r;
    const dir = inward ? 1 : -1; // reading direction along the arc
    let a = (centerMathDeg * Math.PI) / 180 - dir * (total / 2);
    [...txt].forEach((ch, i) => {
      a += dir * (widths[i] / 2) / r;
      ctx.save();
      ctx.translate(scx + Math.cos(a) * r, scy - Math.sin(a) * r);
      ctx.rotate(inward ? -a - Math.PI / 2 : Math.PI / 2 - a);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
      a += dir * ((widths[i] / 2 + extra) / r);
    });
    return total;   // the arc it occupied, in radians — callers that must FIT
  };                // inside a gap assert against it rather than eyeballing
  // The well's NAME, set STRAIGHT below the pivot — a caption, not another
  // graduation, so it does not fan along an arc the way the scale's own
  // lettering does. Type is the INSTRUMENT voice the chrome uses wherever it
  // states a measured quantity — `ui-monospace, monospace`, tabular figures:
  // `#clock-ui .readout` in the panel, `#ctl-hud .hud-ro-val` in the corner.
  // These captions name an instrument, the way those readouts name a
  // dimension, so they carry its voice rather than the dial's Helvetica.
  // (This cited `#scale-ref`'s own font until §110 item 5 deleted that panel.
  // The typeface is unchanged — it was always the chrome's readout voice, and
  // the coin diagram was one place it appeared, not its source.)
  // Lightly tracked — monospace already sets its own advance, so this only
  // opens the word.
  // Captions sit at dy = 0.40·sr below the pivot: clear of the busiest hand
  // tail there (the small-seconds hand's counterweight reaches 0.26·0.8·sr +
  // its own radius ≈ 0.24·sr) and clear of the deepest figure below it (the
  // seconds track's 30, whose inner edge since §293 is derived and asserted
  // against the caption's ink at the seconds branch). The SECONDS well is the only caller since §158 — the
  // reserve's arc now sweeps through this spot, so its caption arcs into the
  // 12 o'clock notch instead and is set at its own site.
  const caption = (txt, emF = 0.08, weight = 400) => {
    ctx.save();
    ctx.font = `${weight} ${sr * emF}px ${SUBDIAL_MONO}`;
    ctx.fillStyle = ink; // §196 — the well's one solved ink
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const track = sr * 0.01;
    const widths = [...txt].map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((s, w) => s + w + track, -track);
    let x = scx - total / 2;
    for (let i = 0; i < widths.length; i++) {
      ctx.fillText(txt[i], x + widths[i] / 2, scy + sr * 0.40);
      x += widths[i] + track;
    }
    ctx.restore();
  };
  if (kind === 'reserve') {
    // Graduated arc, SYMMETRIC about the well's vertical — and since §158 it
    // hangs from the DOWN end of that vertical: empty at math −90° +
    // sweepDeg/2, full at −90° − sweepDeg/2, a U opening at 12 o'clock with
    // the un-swept remainder as a notch centred on the well's 12 (60° at the
    // shipped 300°). §153's rule is untouched — one symmetry rule, stated
    // independently at the two sites that need it (here, and the friction
    // coupling's SET in main.js's tick) — the ANCHOR simply names which end
    // of the vertical the notch sits on. The sweep and hours arrive from the
    // CALLER, because those same two numbers set the hand's travel and the
    // reduction train's ratio and the three drifting apart is how TODO 18
    // happened (the arc was widened 120° → 150° here while the gearing kept
    // the old figure). NOTE the anchor is a phase, not a width: it moves the
    // notch, never the sweep, so it cannot reach the ratio at all.
    // Major ticks every 12 hours (0/12/24), one minor per HOUR (10° each at
    // the shipped 300°), slimmed to keep the comb fine.
    // §308 L4 option A — `midDeg`, the arc's MIDPOINT direction (math degrees,
    // as the face is read): the caller's fan-opens-toward-the-dial-centre law,
    // which at the 12 o'clock station IS §158's down vertical (−90°, the
    // default). The notch, and the lettering set in it, sit opposite.
    const { sweepDeg = 300, hours = 30, mmPerSr = null, midDeg = -90, sector: fan = null } = scale;   // §308 L4 option B: `fan` — the well is a sector
    const notchMidDeg = midDeg + 180;
    const notchFlip = Math.sin((notchMidDeg * Math.PI) / 180) < 0;
    const TICK_OUTER_F = SUBDIAL_TICK_OUTER_F, MAJOR_LEN_F = SUBDIAL_MAJOR_LEN_F;
    const MINOR_LEN_F = SUBDIAL_MINOR_LEN_F;
    // §293: the drawn widths, each floored at what the eye resolves.
    const MAJOR_W_F = subdialStrokeF(SUBDIAL_MAJOR_W_F, SUBDIAL_MAJOR_ARCMIN, mmPerSr);
    const MINOR_W_F = subdialStrokeF(SUBDIAL_MINOR_W_F, SUBDIAL_MINOR_ARCMIN, mmPerSr);
    const angAt = (h) => midDeg + sweepDeg / 2 - (h / hours) * sweepDeg;
    // §159 — THE SCALE'S TWO ZONES, painted UNDER the comb so the ticks read
    // over them and the graduation stays the thing being read. A zone says at
    // a glance what the figures cannot say at arm's length: the figures stand
    // 8 arcmin (§158) and a coloured sector has no size at all — it is a
    // region, and a region is legible as long as it is bigger than the eye's
    // limit, which at 120° and 10° of arc both are by orders of magnitude.
    //  · WARNING, at the empty end, RESERVE_WARN_HOURS wide. 12 h because the
    //    majors fall every 12 h, so the zone ENDS on a graduation that already
    //    exists rather than introducing an edge of its own — and because the
    //    meaningful quantity is hours of running left, not a fraction of the
    //    scale, it stays 12 h when ?reserveh= re-specs the movement and its
    //    ANGLE re-derives (120° at the 30 h default, 90° at 48 h).
    //  · MAXIMUM, at the full end, ONE HOUR DIVISION wide. The scale resolves
    //    one hour; a mark finer would claim a precision the graduation has
    //    not got, and a mark wider would name a range where the point of it
    //    is a single value — the total the movement holds.
    const RESERVE_WARN_HOURS = 12;
    const sector = (h0, h1, fill) => {
      const a0 = (-angAt(h0) * Math.PI) / 180, a1 = (-angAt(h1) * Math.PI) / 180;  // canvas angles: y is flipped
      ctx.save();
      ctx.beginPath();
      ctx.arc(scx, scy, sr * TICK_OUTER_F, a0, a1, false);
      ctx.arc(scx, scy, sr * (TICK_OUTER_F - MAJOR_LEN_F), a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    };
    // THE TONE IS SOLVED, NOT PICKED. A zone has two neighbours with opposite
    // demands — the ground it sits on (which it must differ from) and the ink
    // printed over it (which must still read) — so the tone is the mix of its
    // hue with that ground which stands furthest from BOTH: a max-min over
    // one parameter, ternary-searched because the objective is unimodal in it.
    // Solved at PAINT time, so §157's live recolour re-solves both zones for
    // the new ground instead of leaving two fixed swatches on a moved face.
    const zoneTone = (hue) => {
      if (!ground) return hue;              // no ground given: nothing to solve against
      // §196 — the objective is scored against the ink actually printed over
      // the zones (the solved `ink` above), not the DIAL_TRACK_INK constant:
      // before §196 the two were near-identical by accident, and on a dark
      // well the printed ink is the LIGHT pole, which the constant is not.
      const contrastOf = (c) => Math.min(contrastRatio(c, ground), contrastRatio(c, ink));
      const score = (t) => contrastOf(mixHex(hue, ground, t));
      let lo = 0, hi = 1;
      for (let i = 0; i < 40; i++) {
        const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
        if (score(m1) < score(m2)) lo = m1; else hi = m2;
      }
      const blend = mixHex(hue, ground, (lo + hi) / 2);
      if (contrastOf(blend) >= DIAL_INK_CONTRAST_MIN) return blend;
      // §196 — the ground left the blend-in no room, which until now was the
      // warn below and nothing else. The blend segment can only move the
      // tone TOWARD its ground, so on a dark or near-hue ground it is the
      // wrong direction entirely; widen to the hue mixed toward either POLE
      // (a pastel or a deep tone of the same hue) and take the best of the
      // same min-contrast objective. Scanned, not ternary-searched: min of
      // two V-shaped ratios along a segment is not unimodal, and the hexes
      // quantise to bytes, so 256 steps per segment IS the search space.
      // When even this cannot reach the floor the warn below still fires —
      // rightly, since a ground standing less than 9:1 from its ink leaves
      // no room for a third tone 3:1 from both (the chained-ratio bound),
      // and §159's redundancy design means only the reminder is lost.
      let best = blend, bestScore = contrastOf(blend);
      for (const pole of ['#ffffff', '#000000']) {
        for (let i = 0; i <= 255; i++) {
          const c = mixHex(hue, pole, i / 255);
          const s = contrastOf(c);
          if (s > bestScore) { bestScore = s; best = c; }
        }
      }
      return best;
    };
    const warnTone = zoneTone(RESERVE_WARN_HUE), fullTone = zoneTone(RESERVE_FULL_HUE);
    sector(0, RESERVE_WARN_HOURS, warnTone);
    sector(hours - 1, hours, fullTone);
    if (ground) {
      for (const [what, tone] of [['warning', warnTone], ['maximum', fullTone]]) {
        const vsGround = contrastRatio(tone, ground), vsInk = contrastRatio(tone, ink);
        if (Math.min(vsGround, vsInk) < DIAL_INK_CONTRAST_MIN)
          console.warn(`reserve face: the ${what} zone's best tone on this ground holds only `
            + `${vsGround.toFixed(2)}:1 against the face and ${vsInk.toFixed(2)}:1 against the ticks `
            + `— need ${DIAL_INK_CONTRAST_MIN.toFixed(1)}:1 of both (WCAG 2.1 SC 1.4.11). `
            + `Ground ${ground} leaves this hue no room.`);
      }
    }
    for (let h = 0; h <= hours; h += 1) {
      const major = h % 12 === 0;
      tickAt(angAt(h), sr * TICK_OUTER_F, sr * (major ? MAJOR_LEN_F : MINOR_LEN_F),
        sr * (major ? MAJOR_W_F : MINOR_W_F));
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // §158 — THE FIGURES ARE SIZED BY ACUITY, AND SO IS THE BAND THEY SIT ON.
    // Both were literals (0.11·sr of type on a 0.64·sr circle) and both were
    // wrong for the same reason: nothing in them names the distance a watch
    // is read from. Measured on the built well — 7.02 mm across — that type
    // stood 2.72 arcmin at the wrist, against the 5 a character needs to be
    // told apart at all. The figures now meet the GLANCE floor, and the band
    // radius falls out of it rather than being chosen beside it:
    //
    //   cap  = mmForArcmin(GLANCE_ARCMIN) / mmPerSr        (≈ 0.291·sr here)
    //   band = tick circle − major length − gap − cap/2    (≈ 0.538·sr)
    // (§293 moved WRIST_MM to the band's far end, 350 → 400 mm, which took
    // the cap from 0.255·sr to these and the gap with it.)
    //
    // reading the SAME fractions the comb above is drawn from, so a longer
    // major tick pushes the figures in instead of colliding with them. The
    // gap is one arcmin — the acuity limit itself, because a space the eye
    // cannot resolve is not a space. Arc width never enters: majors sit 12 h
    // apart, which is 120° of azimuth at the shipped sweep, and reading a
    // figure's WIDTH as the binding constraint is what made this look
    // impossible the first time it was costed.
    // mmPerSr is the well's printed radius in real mm; a caller that cannot
    // say how big the well IS (the bare makeDial() smoke test) gets the
    // pre-§158 fraction, since an acuity solve without a physical scale is
    // not a solve.
    const { capF, gapF, figBandF } = reserveScaleFrame(mmPerSr);   // §308 L4 option B: the one law, shared with the sector's extent
    // Hour figures at the majors — ARABIC, so the reserve reads as an
    // instrument scale rather than as more of the hour chapter, and (since
    // §158) large enough that the claim survives being looked at. One figure
    // per MAJOR tick, however many the graduation carries: a 48 h scale reads
    // 0/12/24/36/48 where the 30 h default reads 0/12/24. Bezel convention,
    // the seconds track's own rule: tops radially outward, and a figure whose
    // centre falls below the horizontal flips tops toward the pivot so it
    // never renders upside-down — with the arc hanging from the DOWN vertical
    // that is now the middle figure rather than the two end ones.
    // §293: the lightest weight whose strokes the eye resolves at this size.
    const figWeight = lightestReadableWeight(SUBDIAL_SANS, capF / CAP_PER_EM,
      mmPerSr ? mmForArcmin(RESOLVE_ARCMIN) / mmPerSr : 0, 500);
    ctx.font = `${figWeight} ${sr * (capF / CAP_PER_EM)}px ${SUBDIAL_SANS}`;
    for (let h = 0; h <= hours; h += 12) {
      const aDeg = angAt(h);
      arcLabel(String(h), aDeg, sr * figBandF, Math.sin((aDeg * Math.PI) / 180) < 0);
    }
    // §308 L4 option B — NEIGHBOURING FIGURES MUST NOT OVERPRINT, which a
    // narrow fan makes possible and nothing read: two figures 12 h apart stand
    // 12·sweep/hours of arc apart on the band, and each is half its measured
    // width either side of its tick; between them one resolvable gap.
    if (hours >= 12) {
      const wOf = (h) => [...String(h)].reduce((a, ch) => a + ctx.measureText(ch).width, 0) + sr * 0.008 * (String(h).length - 1);
      for (let h = 12; h <= hours; h += 12) {
        const apart = ((12 * sweepDeg) / hours) * (Math.PI / 180) * sr * figBandF;
        const need = (wOf(h - 12) + wOf(h)) / 2 + gapF * sr;
        if (apart < need - 1e-9)
          console.warn(`reserve face: the figures ${h - 12} and ${h} stand ${(apart / sr).toFixed(3)}·sr apart on the band and need `
            + `${(need / sr).toFixed(3)}·sr — a ${sweepDeg}° sweep over ${hours} h overprints its own figures`);
      }
    }
    // No AB / AUF bookending the arc: the German pair was the Glashütte
    // marking for a Roman-figured reserve, and with the scale figured 0→24
    // in Arabic the words name what the numbers already say. The empty end
    // is where 0 is; the caption names the complication.
    //
    // §158 — BOTH LINES OF LETTERING MOVE INTO THE NOTCH, stacked, and both
    // radii are derived. The flip put the comb through the 6 o'clock gap the
    // two of them shared, so neither can stay:
    //  · the CAPTION was set STRAIGHT below the pivot, which the hand now
    //    rests on at half charge — the most-read state of the indicator, with
    //    the hand splitting POWER | RESERVE. It takes the outer line, at the
    //    mark's own old radius law (centre-line at sr − 1.5·typeH, leaving a
    //    type-height of air to the wall), tops outward as an upper-arc label.
    //  · the MARK arced along the bottom edge and needed 54.6° of comb-free
    //    arc. It takes the inner line. It is NOT deleted and NOT enlarged:
    //    §157 already settled that a maker's mark is discreet by design (it
    //    reports its contrast rather than gating it), and this dial has
    //    nowhere else to print one — 6 o'clock is the seconds well, and the
    //    12 o'clock arc at MARK_RADIAL_F falls inside the applied markers'
    //    own band. Measured, it stands 1.85 arcmin at the wrist at its set
    //    size and 1.61 after the solve below, against the 5 a character needs
    //    to be told apart — accepted rather than fixed, because enlarging a
    //    signature is not what the acuity rule is for. The hour figures and
    //    the hand are where legibility was bought.
    // The inner line's radius is CENTRED in the air it has — equal gaps to
    // the figures' tops below and to the caption's ink above — so neither
    // line is placed by eye, and the gap is the same one-arcmin resolvable
    // space the figure band uses.
    const CAPTION_EM_F = 0.08, MARK_EM_MAX_F = 0.075;
    const capR = 1 - 1.5 * CAPTION_EM_F;
    const notchRad = ((360 - sweepDeg) * Math.PI) / 180;
    // The arc a string occupies at a given em, as a fraction of sr — MEASURED
    // with the real metrics, since the tracking arcLabel adds does NOT scale
    // with the type and a proportional estimate is wrong by exactly that much.
    const markArcWidth = (em) => {
      ctx.font = `400 ${sr * em}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
      const w = [...MARK_TEXT].map((ch) => ctx.measureText(ch).width);
      return w.reduce((a, b) => a + b + sr * 0.008, -sr * 0.008) / sr;
    };
    const markRadiusFor = (em) => {
      const lo = (figBandF + capF / 2) + gapF + (em * CAP_PER_EM) / 2;
      const hi = (capR - (CAPTION_EM_F * CAP_PER_EM) / 2) - gapF - (em * CAP_PER_EM) / 2;
      return { lo, hi, r: (lo + hi) / 2 };
    };
    const markFits = (em) => {
      const { lo, hi, r } = markRadiusFor(em);
      return hi > lo && (markArcWidth(em) + 2 * gapF) / r <= notchRad;
    };
    // SOLVED, not chosen: the largest em that fits, never larger than the size
    // the mark has always been set at. Bisection because the two constraints
    // pull opposite ways — a bigger em widens the arc AND thickens the line
    // whose gaps the radius band has to absorb.
    let markEm = MARK_EM_MAX_F;
    if (!markFits(markEm)) {
      let lo = 0, hi = MARK_EM_MAX_F;
      for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (markFits(mid)) lo = mid; else hi = mid; }
      markEm = lo;
    }
    const markR = markRadiusFor(markEm).r;
    if (fan) {
      // §308 L4 option B — A FAN HAS NO NOTCH: what was the notch is outside
      // the pocket. The caption takes the fan's inner line (fan.captionF,
      // centred between the hub land and the figures), centred on the fan's
      // mid-line, and must fit the sweep there; the maker's mark has no line
      // left in the well and is NOT printed in it (makeDial prints it on the
      // dial instead, as on a reserve-less face).
      ctx.fillStyle = ink;
      ctx.font = `400 ${sr * CAPTION_EM_F}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
      const capArcS = arcLabel('POWER RESERVE', midDeg, sr * fan.captionF, Math.sin((midDeg * Math.PI) / 180) < 0);
      const needDeg = ((capArcS + 2 * (gapF / fan.captionF)) * 180) / Math.PI;
      // the floor under that line spans the fan's whole cut angle (2·halfRad)
      const haveDeg = (2 * fan.halfRad * 180) / Math.PI;
      if (needDeg > haveDeg + 1e-9)
        console.warn(`reserve face: the caption needs ${needDeg.toFixed(1)}° of the fan's inner line and the `
          + `fan is cut ${haveDeg.toFixed(1)}° wide — it will run past the fan's flanks`);
      return;
    }
    ctx.fillStyle = ink; // §196 — the well's one solved ink
    ctx.font = `400 ${sr * CAPTION_EM_F}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
    const capArc = arcLabel('POWER RESERVE', notchMidDeg, sr * capR, notchFlip);
    ctx.font = `400 ${sr * markEm}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    // §196 — this was a literal copy of DIAL_MARK_INK, the fifth untracked
    // transcription this landing retired; the mark now tracks its shipped
    // RELATION to this well's ground (see solveMarkInk).
    ctx.fillStyle = solveMarkInk(ground, shippedGround ?? ground);
    const markArc = arcLabel(MARK_TEXT, notchMidDeg, sr * markR, notchFlip);
    // The caption is NOT solved — it is the line that names the complication,
    // so it keeps its size and the mark yields around it. Both are asserted
    // against the notch, which is a function of the SWEEP: a re-spec that
    // widens the arc closes the notch on them exactly as this flip closed the
    // 6 o'clock gap, and says so with both numbers rather than overprinting
    // in silence. (This is also the arithmetic that refuses a 330° sweep: a
    // 30° notch holds neither line at any size worth printing.)
    const notchDeg = 360 - sweepDeg;
    for (const [what, arc, r] of [['caption', capArc, capR], ["maker's mark", markArc, markR]]) {
      const needDeg = ((arc + 2 * (gapF / r)) * 180) / Math.PI;
      if (needDeg > notchDeg + 1e-9)
        console.warn(`reserve face: the ${what} needs ${needDeg.toFixed(1)}° of notch and a `
          + `${sweepDeg}° sweep leaves ${notchDeg.toFixed(1)}° — it will overprint the comb`);
    }
    if (markEm < MARK_EM_MAX_F * 0.5)
      console.warn(`reserve face: the maker's mark solved down to ${markEm.toFixed(4)}·sr `
        + `(from ${MARK_EM_MAX_F}) to fit a ${notchDeg.toFixed(1)}° notch — under half its `
        + `set size it is no longer a signature, it is a smudge; give it somewhere else to live`);
  } else if (kind === 'seconds') {
    // Small-seconds track: 60 ticks, heavier every fifth, ARABIC quarter
    // figures (15/30/45/60). The hour chapter stays Roman; a running-seconds
    // count is read at a glance, and two digits do that where XLV asks to be
    // parsed. Two glyphs also lift the size cap the Roman set imposed —
    // 0.19·sr sets '45' narrower than 'XLV' was at 0.17·sr.
    // §293 — SIZED BY ACUITY, THE RESERVE'S §158 RULE APPLIED HERE TOO. The
    // figures were a literal 0.19·sr em (7.4′ at the wrist's middle, 6.5′ at
    // its far end, against the 8′ glance floor), the caption 0.08·sr (2.7′,
    // under the 5′ a character needs to be told apart at all), so the well
    // nobody had sized was the one read most. Now:
    //   cap     = mmForArcmin(GLANCE_ARCMIN) / mmPerSr
    //   band    = tick circle − major length − gap − cap/2   (the reserve's law)
    //   caption = mmForArcmin(IDENTIFY_ARCMIN): a NAME is identified, not read
    // and the strokes take §293's floors. A caller with no physical scale gets
    // the pre-§293 fractions.
    const { mmPerSr = null } = scale;
    const TICK_OUTER_F = SECONDS_TICK_OUTER_F, MAJOR_LEN_F = SECONDS_MAJOR_LEN_F, MINOR_LEN_F = SECONDS_MINOR_LEN_F;
    const MAJOR_W_F = subdialStrokeF(SECONDS_MAJOR_W_F, SUBDIAL_MAJOR_ARCMIN, mmPerSr);
    const MINOR_W_F = subdialStrokeF(SECONDS_MINOR_W_F, SUBDIAL_MINOR_ARCMIN, mmPerSr);
    for (let s = 0; s < 60; s++) {
      const major = s % 5 === 0;
      tickAt(90 - s * 6, sr * TICK_OUTER_F, sr * (major ? MAJOR_LEN_F : MINOR_LEN_F), sr * (major ? MAJOR_W_F : MINOR_W_F));
    }
    const gapF = mmPerSr ? mmForArcmin(RESOLVE_ARCMIN) / mmPerSr : 0.02;
    const CAPTION_DY_F = SECONDS_CAPTION_DY_F;   // the caption's centre below the pivot (see caption())
    // The caption sets in the monospace, whose cap height is within a few
    // percent of Helvetica's 0.717 (SF Mono 0.70, Menlo 0.73), so one ratio
    // turns both caps into ems.
    // The floors are TARGETS a well holds when it can. Both lines share one
    // radial run, from the major ticks' inner end to the caption's centre, less
    // a resolvable gap at each end: cap + captionCap/2 ≤ that run. A well too
    // small for both at their floors (?subdialr=8 is 3 mm) scales them by ONE
    // factor, the largest that fits, so neither is spent on the other; under
    // half the floor the print is a smudge and says so, the maker's mark's rule.
    // The caption is identified at IDENTIFY_ARCMIN, but at that size no weight
    // of the monospace strokes a resolvable line (measured: bold 0.98′), so its
    // em is also at least the one where its heaviest weight resolves
    // (secondsFaceInk states the arcmin floors in mm for secondsFaceFloorMm, without the font's term; the paint
    // keeps its own order of operations so its print is bit-identical).
    const capT = mmForArcmin(GLANCE_ARCMIN) / (mmPerSr || 1);
    const captionT = Math.max(mmForArcmin(IDENTIFY_ARCMIN) / (mmPerSr || 1) / CAP_PER_EM,
      mmPerSr ? resolvableEm(SUBDIAL_MONO, mmForArcmin(RESOLVE_ARCMIN) / mmPerSr) : 0);
    const run = TICK_OUTER_F - MAJOR_LEN_F - 2 * gapF - CAPTION_DY_F;
    const fit = mmPerSr ? Math.min(1, run / (capT + (captionT * CAP_PER_EM) / 2)) : 1;
    if (mmPerSr && fit < 0.5)
      console.warn(`seconds face: a ${(2 * mmPerSr).toFixed(2)} mm well holds its figures and caption at `
        + `${(fit * 100).toFixed(0)}% of the acuity floor — under half, the print no longer reads; give the well room`);
    const capF = mmPerSr ? capT * fit : 0.19 * CAP_PER_EM;
    const figBandF = mmPerSr ? TICK_OUTER_F - MAJOR_LEN_F - gapF - capF / 2 : 0.62;
    const captionEmF = mmPerSr ? captionT * fit : 0.08;
    // The 30 sits straight above the caption: its inner edge must clear the
    // caption's ink by the same resolvable gap, or the two print as one blot.
    const figInner = figBandF - capF / 2, captionOuter = CAPTION_DY_F + (captionEmF * CAP_PER_EM) / 2;
    if (figInner - captionOuter < gapF - 1e-9)
      console.warn(`seconds face: the 30's inner edge (${figInner.toFixed(3)}·sr) leaves `
        + `${(figInner - captionOuter).toFixed(3)}·sr above the caption — need ${gapF.toFixed(3)}·sr`);
    // Quarters fanned along an invisible circle inside the tick band,
    // bezel-convention oriented: 60/15/45 on the upper reaches keep tops
    // outward; 30 on the lower arc flips tops toward the pivot so it
    // reads upright rather than inverted.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // §293: the figures and the caption each take the lightest weight whose
    // strokes the eye resolves at their size.
    const resolveF = mmPerSr ? mmForArcmin(RESOLVE_ARCMIN) / mmPerSr : 0;
    const figWeight = lightestReadableWeight(SUBDIAL_SANS, capF / CAP_PER_EM, resolveF, 500);
    const captionWeight = lightestReadableWeight(SUBDIAL_MONO, captionEmF, resolveF, 400);
    ctx.font = `${figWeight} ${sr * (capF / CAP_PER_EM)}px ${SUBDIAL_SANS}`;
    for (const [sec, mathDeg, inward] of [['60', 90, false], ['15', 0, false], ['30', -90, true], ['45', 180, false]]) {
      arcLabel(sec, mathDeg, sr * figBandF, inward);
    }
    caption('SECONDS', captionEmF, captionWeight);
  } else if (kind === 'alarm') {
    // Alarm hour ring (§24): a light 12-hour scale the alarm pointer sets
    // against — majors at each hour, a longer/heavier mark at XII, minors at
    // the quarter-hour marks between (the friction-set disc is read to the
    // nearest of these). Math angle 90° = 12 o'clock at the top; hours run
    // clockwise, so hour h sits at 90° − h·30°.
    for (let q = 0; q < 48; q++) {                 // 48 quarter-hour marks over 12 h
      const onHour = q % 4 === 0;
      const h = q / 4;
      const noon = onHour && h === 0;
      const len = noon ? sr * 0.20 : onHour ? sr * 0.15 : sr * 0.07;
      const w = noon ? sr * 0.05 : onHour ? sr * 0.035 : sr * 0.018;
      tickAt(90 - (q / 48) * 360, sr * 0.92, len, w);
    }
    // The twelve Arabic hour figures, small, inboard of the tick band — a
    // clock face in miniature. Roman would crowd this little dial; the alarm
    // is a utility scale, so plain numerals read fastest.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `500 ${sr * 0.15}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    for (let h = 0; h < 12; h++) {
      const a = (90 - h * 30) * Math.PI / 180;
      const label = h === 0 ? 12 : h;
      ctx.fillText(String(label), scx + Math.cos(a) * sr * 0.66, scy - Math.sin(a) * sr * 0.66);
    }
  }
}

// subdials: [{ x, y, r, kind: 'seconds' | 'reserve' }] in dial-local units
// (same frame the numerals use: +y = 12 o'clock, +x = 3 o'clock as authored;
// the caller's dialFace Y-flip makes that read correctly from the front).
// Each entry becomes a real recessed WELL: a blind pocket machined into the
// plate's front, its floor carrying the painted sub-dial face and pierced by
// one bore for the hand's arbor. Depth is `subdialRecess` unless the entry
// carries its own `recess` (§153 — the reserve's barely-recessed sector
// against the seconds' deep well), so each pocket owns its depth through
// both the cut and the finish. The caller adds
// its hand inside the well at the same local position. Any hour numeral whose
// marker would land on a sub-dial is skipped automatically (computed,
// replacing the old hard-coded VI omission).
// centerBoreR: hole at the dial centre for the motion works' hand arbors —
// the hour-wheel TUBE (carrying the hour hand) and the cannon pinion inside
// it have to physically reach the front of the dial. Without it the hands
// were mounted in front of an unbroken disc with nothing passing through.
// thickness: the plate's stock. 0 builds the printed sheet alone (the
// per-part smoke test's bare call) — every other consumer gives the dial its
// matter, and the plate spans local 0 (face) to −thickness (back).
// edgeBreak: the chamfer taken off both faces at the rim (TODO 26 — the
// dial's thickness is a profile, not one number).
// subdialBoreR: the arbor bore through each pocket floor. ONE size for both
// wells — one drill — so the caller derives it from the largest member that
// passes through any of them.
// The applied hour markers' radial band, as FACTORS of the dial radius.
// Exported because the HOUR HAND's length is derived from it (main.js): the
// hand is sized to the markers' inner edge, so the two cannot drift apart.
// They were previously a literal here and a hand-sampled "r ≈ 23.1" comment
// there — correct on the day it was measured, and exactly the arrangement
// that goes stale the first time the dial is re-proportioned.
export const DIAL_MARKER_OUTER_F = 0.795; // markers hug the railroad track
export const DIAL_MARKER_H_F = 0.21;      // cap height (tall proportion)
export const DIAL_MARKER_INNER_F = DIAL_MARKER_OUTER_F - DIAL_MARKER_H_F; // = 0.585

// §125 step 5 — the PRINTED face's own frame, exported for the same reason
// as the marker band above: the MINUTE HAND's length is derived from the
// railroad it points at, so the two cannot drift apart. The print lives on a
// square canvas mapped to the dial's diameter; its silvered disc fills
// DIAL_CANVAS_FILL_F of the canvas size (radius = S·0.46, so a printed
// fraction f of that disc lands at world f · 2·0.46 · dialRadius), and the
// chemin de fer's two rails sit at these fractions of the printed disc. The
// hand length in main.js was 0.83·dialRadius with a comment quoting "world
// r ≈ 31.5 / 34.2" — absolute measurements of the face on the day it was
// sampled, the arrangement that goes stale the first time the dial is
// re-proportioned (and §125 re-proportioned it).
export const DIAL_CANVAS_FILL_F = 0.46;   // printed disc radius / canvas size
// §291 — the panda's sub-dial lacquer: near-black, not #000, so the well's
// floor still shades. Taste. The print solves to the light pole on it.
export const PANDA_WELL = '#16181b';
export const DIAL_RAIL_OUT_F = 0.94;      // railroad outer rail / printed disc
export const DIAL_RAIL_IN_F = 0.87;       // railroad inner rail / printed disc

// §311 — THE FORM DIAL'S RAILROAD TRACK FOLLOWS THE CASE. On the round face
// the chemin de fer is two circles, and a circle is the one curve that is
// its own offset: the outer rail stands `gOut` inside the rim and the inner
// rail `gIn`, each a fixed distance from the edge the dial is cut to. That
// is the GAUGE of the track, exactly as §307 ran the chapter ring's gauge
// round the form loop — so on a form face the rails are the outline's own
// INWARD OFFSETS by the round face's two gauges (caseShapeOf's `grown`,
// a true offset: the straights stay parallel to the case's sides at the
// round face's distance and the long arcs concentric with the case's), and
// the round face is the circle's case of the same law (the control the probe
// holds: at a circle the two offsets ARE the shipped rails, bit for bit).
//
// NO SHARP CORNER. A rect's and a tonneau's corners are rounded only by the
// rim margin (PLATE_RIM_MARGIN, 5 u), and both gauges (5.6 and 8.3 u at the
// shipped dial) are past it: the exact offset would carry the outer rail
// round a 0 u corner and fold the inner one — a cusp, which no rail can be
// bent to and no wheel can roll round. So the INNER rail's corner — the
// tightest turn either rail makes — is HELD at the outline's own round
// (`grown(−gIn, { cornerR })`): the track turns no tighter than the case it
// follows, which is the smoothest turn the face has to offer and the one
// number for it that is not typed. The cushion (and the circle) has no
// corner primitive: its curvature is bounded by the curve itself, its
// offsets are smooth at both gauges (the library warns if an inward offset
// folds), and the hold is a no-op there.
//
// ONE GAUGE ALL THE WAY ROUND (§311 landing 2, the owner's "keep the
// distance between the tracks equal"). The OUTER rail is the inner rail's
// own exact offset by the rail gap d = gIn − gOut (`inner.grown(d)`, no
// hold), so the two rails are parallel curves: d apart at every point,
// corners included, their corner arcs concentric (the outer's round
// cornerR + d). Landing 1 offset each rail from the rim and held BOTH
// corners at the case's round, which put the two corner arcs on different
// centres and opened the gap there to √2·d at a rect's corner. Along the
// straights and the long arcs nothing moves — each rail still stands its
// round-face gauge inside the rim there; at a held corner both rails stand
// farther from the rim, which is the form dial's look and the consequence,
// not an input.
//
// THE RUNGS SPAN THE SHORTEST DISTANCE BETWEEN THE RAILS (§311 landing 2,
// the owner's call; landing 1 laid them on the hands' rays). Minute i is
// still READ off the hand's ray at 6°·i: the ray crosses the mid-rail at
// a, and the rung through a runs along the rails' common normal there,
// from the inner rail's foot of a to the outer rail's (`foot`). On parallel
// rails those feet and a are collinear and the rung's length IS the gauge
// d, the minimum distance between the two rails, at every minute. The
// hand's tip still points at the rung's middle. Two normals of a convex
// curve cross only beyond its centre of curvature, which is at least
// cornerR inside the inner rail and so never between the rails: no two
// rungs can meet, however tight the corner. On the round face the normal
// IS the radius, so a rung there is the same line as before.
//
// `form` is the dial's outline as a caseShapeOf shape IN THE DIAL'S FRAME
// (origin at the hands' axis — exit() measures from the frame's origin);
// `radius` the round face's working radius the gauges are keyed to. Returns
// the shape itself (`form`, so a caller can hold its outline to it), the two rail shapes, their drawn loops, the sixty rungs (each its `from`
// on the inner rail and `to` on the outer, and the `at` on the mid-rail it
// was read through), the mid-rail's
// nearest approach to the axis (where the minute hand's tip lands — main.js
// derives the hand from it, as it derives the round hand from the fractions
// above) and the inner rail's nearest / the outer rail's farthest approach
// (the grounds the ink is solved against). Pure, for the probe.
export const TRACK_SEGS = 256;
export function dialTrack(form, radius) {
  const R = 2 * DIAL_CANVAS_FILL_F * radius;        // the printed disc's world radius
  const gOut = radius - R * DIAL_RAIL_OUT_F;         // rim → outer rail, the round face's gauge
  const gIn = radius - R * DIAL_RAIL_IN_F;           // rim → inner rail
  const hold = form.cornerR !== null && form.cornerR !== undefined ? { cornerR: form.cornerR } : {};
  const gap = gIn - gOut;                            // the rails' one gauge
  const inner = form.grown(-gIn, hold);              // the tightest rail, its corner held at the case's round
  const outer = inner.grown(gap), mid = inner.grown(gap / 2);   // its exact parallels: d and d/2 out, everywhere
  // The drawn loops: an arc at TRACK_SEGS chords per turn, so a held 5 u
  // corner's sagitta (r(1 − cos(π/TRACK_SEGS)) = 3.8e-4 u) is under a tenth
  // of a pixel at the print's scale (1024 px over 2·radius).
  const loops = { outer: outer.loop({ segs: TRACK_SEGS }), inner: inner.loop({ segs: TRACK_SEGS }) };
  const rungs = [];
  for (let i = 0; i < 60; i++) {
    const az = Math.PI / 2 - (i / 60) * 2 * Math.PI;    // 12 o'clock is +y; minutes run clockwise (toward +x first)
    const tMid = mid.exit(az), a = [tMid * Math.cos(az), tMid * Math.sin(az)];   // where the hand's ray crosses the mid-rail
    // The rung: the inner rail's foot of a, and the gauge out along the line
    // from that foot through a — the inner rail's normal there. On the arcs
    // and straights that is the outer rail's foot too; on the cushion's
    // polyline a foot can sit on a vertex, and building the rung from ONE foot
    // keeps it through a and exactly the gauge long, where two independent
    // feet drift apart along the rail (measured 0.04 u).
    const f = inner.foot(a[0], a[1]), nx = a[0] - f[0], ny = a[1] - f[1], nl = Math.hypot(nx, ny);
    rungs.push({ i, az, at: a, from: f, to: [f[0] + (gap * nx) / nl, f[1] + (gap * ny) / nl], major: i % 5 === 0 });
  }
  // The nearest approach is the shape's own signed distance to the axis
  // (`inset(0, 0)`, exact on the primitives — a straight side's nearest point
  // is its middle, which is no vertex of the drawn loop); the farthest point
  // of a convex loop from an inside point is a vertex, so the loop's.
  const farthest = (loop) => loop.reduce((m, [x, y]) => Math.max(m, Math.hypot(x, y)), 0);
  return {
    form, gOut, gIn, gap, outer, inner, mid, loops, rungs,
    nearestMid: mid.inset(0, 0),
    nearestInner: inner.inset(0, 0),
    farthestOuter: farthest(loops.outer),
  };
}

// §154 — the dial's silvered face is a three-stop radial gradient around ONE
// editable base tone (aesthetics.dial.face.color) instead of three
// independent literals. DIAL_TINT_RATIO_{IN,OUT} are the shipped inner/outer
// stops (#f4f2ec, #d3d1c8) divided channel-by-channel by the shipped middle
// stop (#e7e5dd) — so the shipped default base tone reproduces those exact
// literals, and any other base tone keeps the same soft vignette shape
// rather than a flat recolor. Kept private; dialTintAt below is the public
// surface a caller outside this module needs.
const DIAL_TINT_RATIO_IN = [244 / 231, 242 / 229, 236 / 221];
const DIAL_TINT_RATIO_OUT = [211 / 231, 209 / 229, 200 / 221];
// The face the maker's mark's discretion was DESIGNED on (§196: 2.82:1 on
// the silvered #e7e5dd). It was read off AESTHETICS_DEFAULTS while that was
// the default; the default is now the owner's blue, and a relation anchored
// to "whatever ships" would have re-tuned the mark's loudness as a side effect
// of a taste change. The design ground is a fact about the design, so it is
// named here and the default is free to move.
export const DIAL_MARK_DESIGN_GROUND = '#e7e5dd';
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(rgb) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(rgb[0])}${c(rgb[1])}${c(rgb[2])}`;
}
// §159 — a straight linear blend, t = 0 keeping all of `a`, t = 1 all of `b`.
// Channel-linear rather than perceptual on purpose: the caller that uses it
// (the reserve's zone solve) does not care where on the ramp it lands, only
// that the ramp is continuous and that it can measure the CONTRAST of the
// result, which it does with the WCAG luminance below.
function mixHex(a, b, t) {
  const [ra, ga, ba] = hexToRgb(a), [rb, gb, bb] = hexToRgb(b);
  return rgbToHex([ra + (rb - ra) * t, ga + (gb - ga) * t, ba + (bb - ba) * t]);
}
// t is the canvas gradient's own parameter (0 at the inner stop, 0.75 at the
// base tone, 1 at the outer stop) — linear on each side of the base tone, so
// it lands on the ratio exactly at both ends and on identity at 0.75.
function dialTintStop(baseColor, t) {
  const base = hexToRgb(baseColor);
  const ratio = t <= 0.75
    ? DIAL_TINT_RATIO_IN.map((r) => r + (1 - r) * (t / 0.75))
    : [0, 1, 2].map((i) => 1 + (DIAL_TINT_RATIO_OUT[i] - 1) * ((t - 0.75) / 0.25));
  return rgbToHex(base.map((c, i) => c * ratio[i]));
}
// Public surface: `radialFraction` is a fraction of the printed disc's own
// radius (the gradient runs from 0.1x that radius to 1x it — see makeDial),
// so a caller wanting "the dial's own tone at world radius f·dialRadius" can
// ask directly instead of re-deriving the gradient's span. Used by main.js
// to keep a sub-dial's blend-in `face` tone in step with the editable base
// tone rather than a hand-sampled literal.
export function dialTintAt(baseColor, radialFraction) {
  const t = Math.max(0, Math.min(1, (radialFraction - 0.1) / 0.9));
  return dialTintStop(baseColor, t);
}

// §157 — CAN THE PRINTING STILL BE READ ON THIS GROUND? Roadmap item 140's
// third ask, and the reason it asked: `dial.face.color` is free taste, and
// the ink printed on it WAS fixed, so a dark enough tone silently swallowed
// the minute track. Measured, at the rail radius: the shipped tone holds
// 11.96:1 against the track, and a #1a1a1a dial collapsed it to 1.02:1 —
// invisible, with every other gate green. Nothing in the tree measured this
// (the two existing "legibility" asserts are geometric: the crown monogram's
// counter floor and the sub-dial texel density). §196 closed the defect the
// gate could only report: the ink SOLVES against the ground now (see
// solveInk below), and the gate holds the solve rather than the taste.
//
// The metric is WCAG 2.1's relative luminance and contrast ratio, used
// because it is the standard, citable answer to "can a mark be told from its
// ground" — the alternative was inventing a number, which rule 1 exists to
// forbid. sRGB relative luminance per WCAG 2.1 §relative-luminance; the ratio
// is (L_lighter + 0.05) / (L_darker + 0.05).
function srgbLuminance(hex) {
  const lin = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
export function contrastRatio(hexA, hexB) {
  const a = srgbLuminance(hexA), b = srgbLuminance(hexB);
  const hi = Math.max(a, b), lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}
// The FLOOR is 3.0:1 — WCAG 2.1 SC 1.4.11 (Non-text Contrast), which is the
// clause covering graphical objects a user must perceive, and the minute
// track is exactly that: a graphic, not type. Not 4.5 (SC 1.4.3, normal
// TEXT) because the track carries no glyphs.
export const DIAL_INK_CONTRAST_MIN = 3.0;
// §196 — THE PRINTED INK IS SOLVED AT PAINT TIME, NOT FIXED. Until §196
// these two were the inks, full stop: a dark face collapsed the track to
// 1.02:1 and the §157 gate could only WARN about it (§185 measured a
// plausible navy at 1.41:1, warning four times, and shipped the illegible
// dial anyway). A real dial maker flips to light print on a dark ground;
// solveInk below does the same. These constants are now the DARK POLE the
// solve starts from — on the shipped face it returns DIAL_TRACK_INK
// verbatim, so the shipped print reproduces bit-for-bit.
export const DIAL_TRACK_INK = '#1a1a1a';
export const DIAL_MARK_INK = '#8a887e';
// The LIGHT POLE is derived, not picked: it is the tone that stands to a
// pure black ground exactly as DIAL_TRACK_INK stands to a pure white one —
// mirror symmetry, so neither pole is a second taste decision. Closed form:
// C0 = contrast(track, white) ≈ 17.4, L = C0·0.05 − 0.05 ≈ 0.820, inverse
// sRGB per channel ≈ #eaeaea (achromatic, because the dark ink is).
const srgbChannelFromLinear = (l) =>
  (l <= 0.03928 / 12.92 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055);
export const DIAL_TRACK_INK_LIGHT = (() => {
  const L = contrastRatio(DIAL_TRACK_INK, '#ffffff') * 0.05 - 0.05;
  const c = Math.round(srgbChannelFromLinear(L) * 255);
  return rgbToHex([c, c, c]);
})();
// §196 — WHICH POLE PRINTS. Deliberately an ARGMAX over the two poles and
// not a zoneTone-style ternary search: contrast against a fixed ground is
// V-SHAPED along the dark→light ramp (it falls to 1:1 where the ink's
// luminance crosses the ground's, and rises on both sides), so the min over
// several grounds is a W whose maximum sits at an ENDPOINT — a ternary
// search needs a unimodal objective and this is its opposite. The flip
// point between the poles is therefore a CONSEQUENCE of the objective, not
// a hand-picked luminance threshold. Consequence worth holding: the worst
// ground for this pole pair (luminance ≈ 0.18) still reads ≈ 3.8:1, above
// DIAL_INK_CONTRAST_MIN — so EVERY face colour now ships legible print, and
// a warn from the §157 gate means the SOLVE regressed, not that the viewer
// picked a bad colour (standing rule 6 regains the ground §185 conceded).
// Ties go to the dark pole, the shipped design's side.
export function solveInk(grounds) {
  const worst = (ink) => Math.min(...grounds.map((g) => contrastRatio(g, ink)));
  return worst(DIAL_TRACK_INK) >= worst(DIAL_TRACK_INK_LIGHT)
    ? DIAL_TRACK_INK : DIAL_TRACK_INK_LIGHT;
}
// §196 — THE MAKER'S MARK KEEPS ITS DISCRETION AS A RELATION. §157's record
// is explicit that the mark is discreet BY DESIGN (2.82:1 on the shipped
// face, under the 3:1 floor, reported rather than gated) and that its
// constraint pulls OPPOSITE the track's — so it must not ride solveInk,
// which maximises. Instead it solves for the SAME contrast the shipped pair
// holds, from whichever side of the ground has room: the target T is the
// mark's ratio on the site's SHIPPED ground (passed by the caller from
// DIAL_MARK_DESIGN_GROUND through the site's own ground expression), so on the
// shipped face r0 === T by construction and the mark returns DIAL_MARK_INK
// verbatim. Elsewhere: too loud (a black ground reads ≈ 5.9:1) → mix toward
// the ground, monotone down; too quiet (a ground near the mark's own
// luminance) → mix toward the pole on the mark's own side, monotone up; and
// when that side cannot reach T at all, re-anchor from the OTHER pole
// toward the ground, monotone down — three monotone segments, each
// bisectable, where the raw dark→light ramp is not.
export function solveMarkInk(ground, shippedGround) {
  if (!ground) return DIAL_MARK_INK;
  const T = contrastRatio(shippedGround, DIAL_MARK_INK);
  const r = (ink) => contrastRatio(ground, ink);
  const r0 = r(DIAL_MARK_INK);
  if (r0 === T) return DIAL_MARK_INK; // the shipped ground, bit-exact
  // f(t) monotone on [0,1]; find f(t) = T by bisection (40 halvings — the
  // hexes quantise to bytes long before that, same budget as zoneTone).
  const bisect = (inkAt, rising) => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if ((r(inkAt(m)) < T) === rising) lo = m; else hi = m;
    }
    return inkAt((lo + hi) / 2);
  };
  if (r0 > T) return bisect((t) => mixHex(DIAL_MARK_INK, ground, t), false);
  const markSide = srgbLuminance(DIAL_MARK_INK) < srgbLuminance(ground) ? '#000000' : '#ffffff';
  if (r(markSide) >= T) return bisect((t) => mixHex(DIAL_MARK_INK, markSide, t), true);
  const other = markSide === '#000000' ? '#ffffff' : '#000000';
  return bisect((t) => mixHex(other, ground, t), false);
}
// §196 — the maker's-mark RADIUS, hoisted from makeDial so the paint, the
// §157 measurement and the shipped-ground expression above all quote one
// number. A fraction of the PRINTED DISC (same frame as DIAL_RAIL_*_F).
export const MARK_RADIAL_F = 0.78;
// §159 — THE RESERVE SCALE'S TWO ZONE HUES. Hue is the only part of a zone
// that is a convention rather than a derivation: red for "running out" is the
// one colour meaning every reader already holds (fuel, battery, oil), and its
// opposite marks the other end. What is NOT left to taste is the LIGHTNESS —
// paintSubdialFace solves each of these toward the well's own ground until it
// stands as far as it can from BOTH the ground it sits on and the ticks
// printed over it, and asserts the result against DIAL_INK_CONTRAST_MIN.
// The pair is deliberately REDUNDANT with position and width (one zone is at
// the empty end and 12 h wide, the other at full and one division wide), so a
// reader who cannot separate the two hues loses nothing but the reminder.
export const RESERVE_WARN_HUE = '#b81f1f';
export const RESERVE_FULL_HUE = '#1f7a3d';

// --- The dial plate's own geometry kit (TODO 26) ---------------------------
// A plate with BLIND POCKETS cannot be extruded: ExtrudeGeometry cuts one
// outline clean through, which is exactly the defect TODO 26 shipped with —
// wells that were holes with a floor hung in them. So the plate is built
// surface by surface, and these three helpers are what keep that build a
// SOLID rather than a pile of sheets.
//
// `circleLoop` is the reason it is watertight. Every circle in the plate is
// generated ONCE and the same point array feeds the cap that ends on that
// edge and the wall that starts from it. Two different tessellations of one
// circle — a 96-gon cap against a 48-gon wall — leave chord-shaped slivers,
// and a parity raycast crawls straight through them (CLAUDE.md's open-mesh
// trap, one step further on: a mesh can be closed as authored and still leak
// at a seam its two halves disagree about).
//
// `mode` is the other half of honesty here. An INSCRIBED polygon is smaller
// than the circle it stands for, which is what an outer silhouette wants (the
// part is never bigger than nominal) and what a HOLE must never be: a bore
// drilled to clear a hub by CLEAR_MARGIN would clear it by less than that on
// every flat. Holes are CIRCUMSCRIBED so the nominal radius is the closest
// any flat comes to the axis.
function circleLoop(cx, cy, r, n, mode = 'in') {
  const rr = mode === 'out' ? r / Math.cos(Math.PI / n) : r;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(new THREE.Vector2(cx + rr * Math.cos(a), cy + rr * Math.sin(a)));
  }
  return pts;
}

// Reverse an indexed geometry's faces (winding + normals) — for the one cap
// of a solid that faces away from the builder's +z.
function flipFaces(g) {
  const idx = g.index;
  for (let i = 0; i < idx.count; i += 3) {
    const t = idx.getX(i);
    idx.setX(i, idx.getX(i + 2));
    idx.setX(i + 2, t);
  }
  idx.needsUpdate = true;
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

// A flat face at z, bounded by `outer` and pierced by `holes` — all of them
// point arrays from circleLoop, so the face's edges are the same polygons its
// walls are built from. ShapeGeometry over a Shape made of straight segments
// adds no vertices of its own (CurvePath.getPoints uses one division per
// LineCurve), which is what makes that guarantee hold.
function plateCap(outer, holes, z, facing) {
  const shape = new THREE.Shape(outer);
  for (const h of holes) shape.holes.push(new THREE.Path(h.slice().reverse()));
  const geo = new THREE.ShapeGeometry(shape);
  geo.translate(0, 0, z);
  return facing < 0 ? flipFaces(geo) : geo;
}

// The wall between two coaxial loops — A in front (zA), B behind (zB), same
// point count. Straight when the radii match, a cone (a chamfer) when they do
// not. `outward` faces a rim; otherwise the normals face the axis, which is
// what a bore or a pocket wall is seen from.
function plateWall(cx, cy, A, zA, B, zB, outward) {
  const n = A.length;
  const rA = Math.hypot(A[0].x - cx, A[0].y - cy);
  const rB = Math.hypot(B[0].x - cx, B[0].y - cy);
  // Profile normal in (r, z): perpendicular to the profile tangent
  // (Δr, Δz), taken on the side that points away from the material.
  const dr = rB - rA, dz = zB - zA;
  const len = Math.hypot(dr, dz) || 1;
  const s = outward ? 1 : -1;
  const nr = (s * -dz) / len, nz = (s * dr) / len;
  const pos = new Float32Array(n * 18), nrm = new Float32Array(n * 18);
  let o = 0;
  const put = ([p, r, z]) => {
    pos[o] = p.x; pos[o + 1] = p.y; pos[o + 2] = z;
    nrm[o] = ((p.x - cx) / r) * nr; nrm[o + 1] = ((p.y - cy) / r) * nr; nrm[o + 2] = nz;
    o += 3;
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ai = [A[i], rA, zA], aj = [A[j], rA, zA], bi = [B[i], rB, zB], bj = [B[j], rB, zB];
    // Outward winding is (A_i, B_i, A_j) / (A_j, B_i, B_j); inward reverses.
    const tris = outward ? [ai, bi, aj, aj, bi, bj] : [ai, aj, bi, aj, bj, bi];
    for (const v of tris) put(v);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return geo;
}

// outline (§307): a closed CCW loop of [x, y] in the DIAL's own frame (the
// last point not repeated — layout.js's formLoop, concentric with the plates';
// the caller owns the dialFace Y-flip) that REPLACES the outer circle: the
// printed sheet, the plate body and the applied chapter ring are cut to the
// loop, the print is laid on a sheet sized to the loop's box at the round
// face's own scale (see the print frame below — the railroad keeps its world
// radius, a round track on a rectangular ground), and the edge break is
// DROPPED (prototype: a chamfer along a rounded rectangle is an offset wall
// this builder does not cut yet), so the flat is the loop. The wells, bores,
// numerals and everything printed stay where the round face puts them.
// `radius` is still the working radius the print's scale, the numerals and
// the wells' grounds are keyed to. Null = the round dial, byte for byte.
// track (§311): dialTrack's answer for the outline's shape in this frame —
// the form face's railroad, the outline's own inward offsets, in place of the
// round track the print otherwise paints at its radius; the rails' grounds
// for the ink solve and the §157 gate come with it. Null = the round track
// (and on a form face, §307's round track on the rectangular ground).
export function makeDial({
  radius, subdials = [], subdialRecess = 0.5, centerBoreR = 0, thickness = 0,
  edgeBreak = 0, subdialBoreR = 1.0, outline = null, track = null, fitMarkers = false, outlineGrow = 0,
}) {
  const g = new THREE.Group();
  let mat = null;
  // §157 — the repaint hooks the live tier needs. Each is filled in only if
  // this environment actually has a canvas; `repaintFace` stays null in the
  // no-DOM path (test harnesses), and the caller must tolerate that rather
  // than assume a dial can always be recoloured in place.
  let repaintFace = null;
  const repaintWells = [];
  // §196 — every printed site whose ink is SOLVED, collected as the wells
  // build so the §157 gate and the inkContrast report walk the same grounds
  // the paint used (one expression per ground, closed over here — never a
  // second transcription). MARK_RADIAL_F lives at module scope since §196,
  // beside the solve that needs the shipped ground at that fraction.
  const wellInkSites = [];

  // §3 — THE BOX SAPPHIRE DIAL. `dial.plate.sapphire` (reload-tier: the
  // materials are chosen here at build, and main.js's x-ray map is built
  // over them) turns the dial's MATTER to sapphire — the plate, its pocket
  // walls and the sheets its print is laid on — while the chapter ring, the
  // applied numerals and the feet stay the metal they are: a sapphire dial
  // is glass with print and applied furniture on it, which is exactly the
  // separation this build already makes. Geometry is untouched by
  // construction (the same loops, the same merged body), so the fingerprint
  // cannot move whichever way the knob is set.
  //
  // THE PRINT'S GROUND CHANGES WITH THE PLATE. Silvered, the ink is solved
  // against the face's own vignette at the print's radius; on sapphire what
  // stands behind the ink is the crystal's tint over the base plate's nickel,
  // so the ground is that composite — alpha-over of CRYSTAL_GLASS's colour at
  // its opacity on MATS.perledNickel's colour, both READ off the materials
  // rather than retyped — and every consumer of "the ground" in this
  // function (the face paint, each well, the §157 gate, inkContrast) reads
  // it through the one `groundAt`, so none can be given a different answer.
  // The wheels behind the dial are brass and darker than the plate; the dark
  // pole holds above the floor on both, and the gate is what says so at boot.
  //
  // §220 — THE SMOKED DIAL puts a COAT on this glass, and the coat lives in
  // the plate's MATTER: the body and the pocket walls take DIAL_GLASS
  // (materials.js — CRYSTAL_GLASS itself at `dial.plate.smoke` = 1, the
  // smoke law's recipe below it), while the print sheets keep the CLEAR
  // crystal's layer in their texels — a sheet is print laid on the coated
  // glass, not a second coat, and that is also what lets x-ray swap the body
  // for its clear twin while the sheets self-map as §3 built them. So the
  // ground the ink is solved against is what the renderer PAINTS behind it:
  // the sheet's clear layer over the body's recipe over the nickel. §3
  // composed ONE layer; the sheet lies on the body's front cap (FINISH_ORDER
  // draws it last, both blend), so the crystal's surface term enters the
  // frame twice, and at T = 1 this composite reads #d6d9dd (12.29:1 to the
  // dark pole) where §3's single layer read #d0d3d7 (11.59:1) — the same
  // pole, a shade lighter, and now the tone the eye is shown.
  // Under smoke the two models part by tens of bytes (the sheet's 0.14 of
  // near-white over a dark body), which is why the solve reads the rendered
  // one: the pole it picks must be the pole that holds on the painted ground.
  const sapphire = !!(aesthetics.dial.plate && aesthetics.dial.plate.sapphire);
  const hex6 = (c) => '#' + c.toString(16).padStart(6, '0');
  const sheetTint = hex6(CRYSTAL_GLASS.color); // the print sheet's own layer: the clear crystal's surface
  const glassFill = `rgba(${hexToRgb(sheetTint).join(',')},${CRYSTAL_GLASS.opacity})`; // the sheet's own texels carry that layer: tint at the crystal's alpha, ink at 1
  const alphaOver = (top, alpha, under) => {
    const t = hexToRgb(top), u = hexToRgb(under);
    return rgbToHex(t.map((c, i) => Math.round(c * alpha + u[i] * (1 - alpha))));
  };
  const plateGround = alphaOver(hex6(DIAL_GLASS.color), DIAL_GLASS.opacity, '#' + MATS.perledNickel.color.getHexString()); // the body's recipe over the nickel — the smoke's T²·N term lives here
  const glassGround = alphaOver(sheetTint, CRYSTAL_GLASS.opacity, plateGround);
  // §291 — THE CONTRAST REMEDY. The sub-dial hands are blued steel
  // (MATS.bluedHand). On a deep blue face the wells tint to within a few
  // percent of their luminance (the owner's navy: about 1.7:1) and the hands
  // vanish. The test is the dial's one legibility floor,
  // DIAL_INK_CONTRAST_MIN (WCAG 2.1 SC 1.4.11, 3:1), on the hand tone
  // against each well's FACE-DERIVED ground, before any remedy. One answer
  // for the dial, so both sub-dials always match. It is the hand's base hex,
  // and inkContrast's note below is right that a metal's hex is only
  // indicative of what the eye gets. It is the trigger here, not a
  // legibility gate. `dial.contrast.style` picks the remedy (reload-tier):
  //   hands        — the default: the dial is untouched and main.js turns
  //                  every blued hand to polished case metal (MATS.steelHand);
  //   reversePanda — light sub-dials on the dark face: each well's ground is
  //                  the case alloy's own F0 (ALLOY_COLORS, caseMetal's table)
  //                  and its floor a satin metal finish;
  //   panda        — light face, dark sub-dials: the face's base tone is the
  //                  case alloy's, the wells black lacquer (PANDA_WELL), and
  //                  main.js turns the SUB-DIAL hands to case metal (blue on
  //                  black is 2.8:1, still under the floor). The main hands
  //                  stay blue on silver.
  // Every print then solves against the ground it is painted on (§196), and
  // §157's gate reads the same grounds through wellInkSites, so ink and gate
  // follow the remedy. On sapphire the ground is the glass and nothing here
  // applies.
  const contrastStyle = aesthetics.dial.contrast?.style ?? 'hands';
  const handTone = `#${MATS.bluedHand.color.getHexString()}`;
  const caseTone = () => ALLOY_COLORS[aesthetics.materials?.caseMetal?.alloy ?? 'steel'] || ALLOY_COLORS.steel;
  const wellRawGround = (sd) => sd.face
    || dialTintAt(aesthetics.dial.face.color, Math.hypot(sd.x, sd.y) / (2 * DIAL_CANVAS_FILL_F * radius));
  const contrastActive = () => !sapphire
    && subdials.some((sd) => contrastRatio(wellRawGround(sd), handTone) < DIAL_INK_CONTRAST_MIN);
  const pandaOn = () => contrastStyle === 'panda' && contrastActive();
  const reversePandaOn = () => contrastStyle === 'reversePanda' && contrastActive();
  const faceTone = () => (pandaOn() ? caseTone() : aesthetics.dial.face.color);
  g.userData.contrast = () => ({ style: contrastStyle, active: contrastActive() });
  const groundAt = (f) => (sapphire ? glassGround : dialTintAt(faceTone(), f));
  // §311 — THE RAILS' GROUNDS, as fractions of the printed disc's radius: the
  // round track's two rail fractions, or on a form track the outer rail's
  // farthest and the inner rail's nearest approach to the axis (the vignette
  // runs radially, so those are its two extremes over the track; past the
  // disc dialTintAt reads the rim tone, which is what the sheet pads with).
  // ONE list, read by the paint, the §157 gate and inkContrast alike.
  const railFracs = track
    ? [track.farthestOuter / (2 * DIAL_CANVAS_FILL_F * radius), track.nearestInner / (2 * DIAL_CANVAS_FILL_F * radius)]
    : [DIAL_RAIL_OUT_F, DIAL_RAIL_IN_F];
  if (track && outline) {
    // The track was derived from the SAME shape the outline is cut to: every
    // outline vertex lies on the track's base shape (within the cushion's
    // polyline accuracy). Holds the caller's two frames — the loop it cut
    // and the shape it offset — to one outline. TODO 300: the outline may be that
    // shape GROWN by `outlineGrow` (a form dial cut inside its case's ledge, while
    // its track keeps printing under the case's opening), so every vertex lies
    // that offset from the shape: inset = −outlineGrow.
    let off = 0;
    const base = track.form;   // the shape the rails were offset from, carried rather than rebuilt from a rail
    for (const [x, y] of outline) off = Math.max(off, Math.abs(base.inset(x, y) + outlineGrow));
    if (off > base.accuracy + 1e-6)
      console.warn(`§311: the dial's outline and its track's shape disagree — an outline vertex stands ${off.toExponential(2)} off the shape (need ≤ ${(base.accuracy + 1e-6).toExponential(2)})`);
  }
  // A print sheet on sapphire: the glass recipe with the sheet's canvas as
  // its map. Colour white and opacity 1 because the texels already carry the
  // tint and the alpha — the material must not apply either twice.
  const printOnSapphire = (tex) => {
    const m = new THREE.MeshPhysicalMaterial({ ...CRYSTAL_GLASS, color: 0xffffff, opacity: 1, ior: SAPPHIRE_IOR, map: tex });
    m.userData.glass = true;
    return m;
  };

  // §307 — THE FORM FACE's PRINT FRAME, read off the outline alone so the
  // sheet's UVs below are the same map whether or not this environment has a
  // canvas. The round face paints a 1024 px square mapped to the disc's
  // diameter, so one pixel is 2·radius/1024 world units; a form face keeps
  // that SAME scale — the minute hand's length is derived from where the
  // railroad lands, so the track's world radius may not move — and sizes the
  // canvas to the loop's bounding box instead, the world origin at pixel
  // (Cx, Cy): canvas y runs down, the dial's y up. Every stroke of the paint
  // is then unchanged in pixels; only the sheet it lands on is larger. (A
  // non-square, non-power-of-two canvas is an ordinary texture on the WebGL2
  // renderer this three.js is.)
  const loopV2 = outline ? outline.map(([x, y]) => new THREE.Vector2(x, y)) : null;
  const print = outline ? (() => {
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    for (const [x, y] of outline) { xMin = Math.min(xMin, x); xMax = Math.max(xMax, x); yMin = Math.min(yMin, y); yMax = Math.max(yMax, y); }
    const k = 1024 / (2 * radius);   // px per world unit: the round face's own scale
    return { k, W: Math.ceil(k * (xMax - xMin)), H: Math.ceil(k * (yMax - yMin)), Cx: -xMin * k, Cy: yMax * k };
  })() : null;

  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = print ? print.W : 1024;    // §307: the loop's box on a form face
    canvas.height = print ? print.H : 1024;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (ctx) {
      const S = 1024;
      const C = S / 2;
      const R = S * DIAL_CANVAS_FILL_F; // = S·0.46 — see the export above; main.js derives the minute hand from this frame
      // §307 — the sheet's size and the world origin's pixel: the (S, C)
      // square of the round face, or the form face's print frame.
      const W = print ? print.W : S, H = print ? print.H : S;
      const Cx = print ? print.Cx : C, Cy = print ? print.Cy : C;
      // §157 — the whole paint is a FUNCTION now, so the live tier can re-run
      // it against a new base tone without rebuilding one triangle. Geometry
      // is untouched by a recolour by construction, which is what keeps the
      // fingerprint still while the dial changes colour.
      const paintFace = () => {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        // Silvered base with a soft radial vignette, around the editable base
        // tone (§154 — see DIAL_TINT_RATIO_{IN,OUT} above for the derivation).
        const faceColor = faceTone();   // §291: the panda's silver when that remedy is on
        const grad = ctx.createRadialGradient(Cx, Cy, R * 0.1, Cx, Cy, R);
        grad.addColorStop(0, dialTintStop(faceColor, 0));
        grad.addColorStop(0.75, faceColor);
        grad.addColorStop(1, dialTintStop(faceColor, 1));
        // §3 — on sapphire the sheet's ground IS the glass: no vignette, the
        // crystal's tint at its own alpha, so what shows through is the works.
        ctx.fillStyle = sapphire ? glassFill : grad;
        if (print) {
          // §307 — a form face's ground is the WHOLE sheet, the round track
          // printed on a rectangular ground (the 1930s form dial); past the
          // vignette's end circle the gradient pads with its last stop, the
          // rim tone, so the corners carry the tone the rim does.
          ctx.fillRect(0, 0, W, H);
        } else {
          ctx.beginPath();
          ctx.arc(C, C, R, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.translate(Cx, Cy);
        // Railroad ("chemin de fer") minute track: two concentric rails with a
        // crossing tick every minute, heavier sleepers on the five-minute marks.
        const rOut = R * DIAL_RAIL_OUT_F;
        const rIn = R * DIAL_RAIL_IN_F;
        // §196 — the track ink is SOLVED against both rails' own grounds
        // (the vignette darkens outward, so the two differ); on the shipped
        // face this is DIAL_TRACK_INK verbatim, on a dark face the light
        // pole. One call here, and the §157 gate re-derives the same call.
        const trackInk = solveInk(railFracs.map(groundAt));
        ctx.strokeStyle = trackInk;
        ctx.fillStyle = trackInk;
        ctx.lineWidth = 3;
        if (track) {
          // §311 — the form track: the two rails are parallel inward
          // offsets of the outline (dialTrack, above), drawn as their loops
          // in the print's own frame (dial-local u → px: (k·x, −k·y) about
          // the axis, the inverse of the sheet's UV map), and each minute's
          // rung spans the rails' shortest distance through the point the
          // hand's ray reads it at. Same ink, same weights, same caps as the
          // round track's.
          const k = print ? print.k : S / (2 * radius);   // px per u: the round face's own scale either way
          const rail = (loop) => {
            ctx.beginPath();
            loop.forEach(([x, y], j) => (j ? ctx.lineTo(k * x, -k * y) : ctx.moveTo(k * x, -k * y)));
            ctx.closePath();
            ctx.stroke();
          };
          rail(track.loops.outer);
          rail(track.loops.inner);
          for (const { from, to, major } of track.rungs) {
            ctx.lineWidth = major ? 10 : 3;
            ctx.beginPath();
            ctx.moveTo(k * from[0], -k * from[1]);
            ctx.lineTo(k * to[0], -k * to[1]);
            ctx.stroke();
          }
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, rOut, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, rIn, 0, Math.PI * 2);
          ctx.stroke();
          for (let i = 0; i < 60; i++) {
            const a = (i / 60) * Math.PI * 2;
            ctx.save();
            ctx.rotate(a);
            ctx.lineWidth = i % 5 === 0 ? 10 : 3;
            ctx.beginPath();
            ctx.moveTo(0, -rOut);
            ctx.lineTo(0, -rIn);
            ctx.stroke();
            ctx.restore();
          }
        }
        // (Hour markers are applied 3D numerals — built below, not printed.)
        // Discreet maker's mark. When a power-reserve sub-dial exists the mark
        // is set INSIDE its well (painted by paintSubdialFace on the recessed
        // floor); only a reserve-less dial prints it here, on the classic
        // 6-o'clock arc.
        if (!subdials.some((sd) => sd.kind === 'reserve' && !sd.sector)) {   // §308 L4 option B: a fan well has no line for the mark
          ctx.font = '400 13px "Helvetica Neue", Helvetica, Arial, sans-serif';
          // §196 — discreet means a RELATION, so the mark tracks the shipped
          // pair's contrast on whatever ground it lands on (see solveMarkInk).
          ctx.fillStyle = solveMarkInk(
            groundAt(MARK_RADIAL_F),
            dialTintAt(DIAL_MARK_DESIGN_GROUND, MARK_RADIAL_F));
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const msg = MARK_TEXT;   // §158 — one copy of the signature, shared with the well's
          const extra = 2; // px of tracking between characters
          const widths = [...msg].map((ch) => ctx.measureText(ch).width);
          const rSig = R * MARK_RADIAL_F;
          const totalArc = widths.reduce((s, cw) => s + cw + extra, -extra) / rSig;
          let a = (6 / 12) * Math.PI * 2 + totalArc / 2;
          [...msg].forEach((ch, i) => {
            a -= (widths[i] / 2) / rSig;
            ctx.save();
            ctx.rotate(a + Math.PI);
            ctx.fillText(ch, 0, rSig);
            ctx.restore();
            a -= (widths[i] / 2 + extra) / rSig;
          });
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        // (Sub-dial faces are NOT painted here: each one lives on its own
        // recessed floor mesh, built below — the dial disc has a hole there.)
      };
      paintFace();

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 8;
      // Enamelled/lacquered dial: a deep glossy clearcoat over the painted
      // face — low metalness (fired enamel is glass, not metal), tightened
      // base roughness, near-mirror coat.
      mat = sapphire ? printOnSapphire(tex) : new THREE.MeshPhysicalMaterial({
        map: tex,
        color: 0xffffff,
        metalness: 0.05,
        roughness: 0.35,
        clearcoat: 1.0,
        clearcoatRoughness: 0.07,
        // §269's tally: the lacquered face is finish on the BRASS blank (the
        // body below is MATS.brass off sapphire), so it is cut from the blank's
        // stock. §269 landed while sapphire was the default and never booted
        // this path; §289 turned sapphire off and the tally warned.
        userData: { stock: 'brass' },
      });
      repaintFace = () => { paintFace(); tex.needsUpdate = true; };
    }
  }
  if (!mat) mat = sapphire ? MATS.sapphire : MATS.silver;

  // SEG is the one tessellation of every circle in the dial — the face's
  // printed sheet, the plate under it, the wells and their bores all read the
  // same polygon, so no two of them disagree about where a circle is.
  const SEG = 96;
  // The plate's front FLAT. `edgeBreak` is a chamfer, so the flat stops one
  // break short of the nominal radius (see the plate build below); the printed
  // face and the applied chapter ring are finish laid ON that flat, so they
  // end where it does.
  const faceR = radius - edgeBreak;
  // Every circle the plate and its finish share, generated once. The pocket
  // and bore loops are in the DIAL's frame, not each well's, because the
  // finish meshes below are built from these same arrays and must land on the
  // machined surfaces BIT for bit — see FINISH_ORDER.
  const wells = subdials.map((sd) => ({
    // §308 L4 option B — a well may be a SECTOR (the fan its hand sweeps):
    // the one loop layout.js's fit reads (reserveSectorLoop), in this frame.
    pocket: sd.sector
      ? reserveSectorLoop(sd.x, sd.y, sd.r, sd.sector.hubR, (sd.sector.midDeg * Math.PI) / 180, sd.sector.halfRad, SEG).map(([x, y]) => new THREE.Vector2(x, y))
      : circleLoop(sd.x, sd.y, sd.r, SEG, 'out'),
    sector: !!sd.sector,
    bore: circleLoop(sd.x, sd.y, subdialBoreR, SEG, 'out'),
    // §153 — the recess is PER WELL: an entry's own `recess` overrides the
    // plate-wide default. Resolved once here so the plate's cut and the
    // finish laid on it below read the same depth by construction.
    recess: sd.recess ?? subdialRecess,
  }));
  // Printing and plating lie ON the plate's own surfaces — the same plane, the
  // same polygon — so which one the viewer sees is decided by draw order under
  // a LESS-EQUAL depth test, and the finish must be drawn last. Two things
  // make that hold, and both are needed: the finish geometry is BAKED at the
  // same coordinates as the matter (a mesh positioned by its matrix instead
  // rounds differently and the two surfaces shred each other — measured, on
  // the sub-dial faces), and the order is DECLARED here rather than inherited
  // from the accident that three.js sorts opaque draws by material id.
  const FINISH_ORDER = 1;

  // Dial disc — the PRINTING, a zero-thickness sheet on the plate's front
  // flat, with a circular hole at each sub-dial (the pocket is machined and
  // printed on its own floor) and one at the centre for the hand arbors.
  let discGeo;
  if (loopV2 || subdials.length || centerBoreR > 0) {
    // §307 — on a form face the sheet is the loop itself (the flat IS the
    // loop: the edge break is dropped below), a Shape so the wells pierce it.
    const discShape = new THREE.Shape(loopV2 || circleLoop(0, 0, faceR, SEG));
    for (const w of wells) discShape.holes.push(new THREE.Path(w.pocket.slice().reverse()));
    if (centerBoreR > 0) discShape.holes.push(new THREE.Path(circleLoop(0, 0, centerBoreR, SEG, 'out').reverse()));
    discGeo = new THREE.ShapeGeometry(discShape);
    // ShapeGeometry UVs are raw local coordinates — remap to the 0..1 disc
    // mapping CircleGeometry uses, so the canvas texture lands identically.
    // Normalised by the NOMINAL radius, not the flat's: the printed image is
    // painted in world units (the minute hand's length is derived from where
    // the railroad lands), so breaking the plate's edge may clip the sheet —
    // it may not rescale what is on it.
    const uv = discGeo.attributes.uv, pos = discGeo.attributes.position;
    for (let i = 0; i < uv.count; i++) {
      if (print) {
        // §307 — the inverse of the print frame above: the point's pixel
        // (Cx + x·k, Cy − y·k) over the sheet's size, v flipped because the
        // texture's v = 1 is the sheet's top row (flipY), where +y lands —
        // the same orientation the round face's +0.5 map has.
        uv.setXY(i, (print.Cx + pos.getX(i) * print.k) / print.W, 1 - (print.Cy - pos.getY(i) * print.k) / print.H);
        continue;
      }
      uv.setXY(i, pos.getX(i) / (2 * radius) + 0.5, pos.getY(i) / (2 * radius) + 0.5);
    }
  } else {
    discGeo = new THREE.CircleGeometry(faceR, SEG);
  }
  const disc = new THREE.Mesh(discGeo, mat);
  disc.renderOrder = FINISH_ORDER;
  g.add(disc);

  // TODO 26 — THE DIAL AS MATTER, AND THE WELLS AS POCKETS IN IT.
  // The sheet above is the dial's printing; this is the plate it is printed
  // on — one closed brass solid spanning local 0 (face) to −thickness (back),
  // whose BACK the caller lands on Z_DIAL, the datum every dial-side work
  // already stands off. That is why giving the dial substance moved nothing
  // behind it: the plate grew forward, into z nothing was using.
  //
  // Two things this build says that the extrusion it replaces could not:
  //
  //  · A SUB-DIAL IS A BLIND POCKET. An extrusion of the printed outline is
  //    cut clean through at every well, so the recess had to be drawn as a
  //    floor hung in the hole — TODO 26's own filing, "a recess drawn as a
  //    PROTRUSION". Machined instead: the pocket is sunk `subdialRecess` into
  //    the FRONT and leaves `thickness − subdialRecess` of brass behind it,
  //    pierced only by the bore the hand's arbor actually needs.
  //  · THE PLATE IS THINNER AT ITS RIM. A turned brass plate carries an edge
  //    break; `edgeBreak` is that chamfer, taken off both faces, so the rim's
  //    straight land is `thickness − 2·edgeBreak` and the front flat stops at
  //    `faceR`. The pocket MOUTH is deliberately left sharp: the crisp turned
  //    corner is what reads as sunk, and a bright chamfer ring around each
  //    well is the raised-bezel failure the wall material exists to avoid.
  //
  // The face keeps its own flat mesh rather than becoming the solid's front
  // cap: the canvas texture is painted for a disc mapping, and re-deriving
  // that from a cap's UVs would put the dial's whole printed face at the mercy
  // of a geometry detail. Same for the two sub-dial faces, which lie on their
  // pocket floors exactly as the big sheet lies on the front flat. The solid
  // is plain brass — a dial's edge and back are not silvered.
  if (thickness > 0) {
    // Boot asserts (standing rule 6), both stating the constraint they hold
    // (per well since §153 — each pocket carries its own depth):
    for (const w of wells) {
      const floorT = thickness - w.recess;
      if (floorT <= 0)
        console.warn(`dial: sub-dial pocket punches through the plate — floor ${floorT.toFixed(3)}, need > 0 (thickness ${thickness.toFixed(3)}, recess ${w.recess})`);
    }
    if (thickness - 2 * edgeBreak <= 0)
      console.warn(`dial: the edge break eats the stock — rim land ${(thickness - 2 * edgeBreak).toFixed(3)}, need > 0 (thickness ${thickness.toFixed(3)}, break ${edgeBreak})`);

    // §307 — on a form plate the flat and the silhouette are ONE loop and the
    // edge break is dropped (prototype — see the parameter's note), so the
    // two break walls below would be zero-area and are not built: the rim
    // land runs the whole thickness on the loop's own normals (loopWall).
    const face = loopV2 || circleLoop(0, 0, faceR, SEG);           // front/back flats' edge
    const rim = loopV2 || circleLoop(0, 0, radius, SEG);           // the nominal silhouette
    const bore = centerBoreR > 0 ? circleLoop(0, 0, centerBoreR, SEG, 'out') : null;
    const zF = 0, zB = -thickness, b = edgeBreak;
    // A sub-dial with no recess is a plain aperture, not a well — the pocket
    // walls below would be zero deep and its floor would land on the face.
    // Decided per well (§153), like the depth it is the zero case of.
    // §77 — every surface named for mergeGeos' sub-body declaration: the
    // dial plate is the richest merged body outside the chain, and a name
    // per member is what lets the declared tier later ask "does the pocket
    // floor cross the back cap" instead of sweeping a 5k-triangle blob
    // against itself.
    const parts = [], partNames = [];
    const part = (name, g) => { parts.push(g); partNames.push(name); };
    part('front-cap', plateCap(face, [...(bore ? [bore] : []), ...wells.map((w) => w.pocket)], zF, +1));
    part('back-cap', plateCap(face, [...(bore ? [bore] : []), ...wells.map((w) => (w.recess > 0 ? w.bore : w.pocket))], zB, -1));
    if (loopV2) {
      part('rim-land', loopWall(loopV2, zF, zB));   // §307: face to back on the loop, no break
    } else {
      part('front-break', plateWall(0, 0, face, zF, rim, zF - b, true));
      part('rim-land', plateWall(0, 0, rim, zF - b, rim, zB + b, true));
      part('back-break', plateWall(0, 0, rim, zB + b, face, zB, true));
    }
    if (bore) part('centre-bore', plateWall(0, 0, bore, zF, bore, zB, false));
    subdials.forEach((sd, i) => {
      const { pocket, bore: hole, recess } = wells[i];
      if (!(recess > 0)) { part(`aperture#${i}`, plateWall(sd.x, sd.y, pocket, zF, pocket, zB, false)); return; }
      // §308 L4 option B — a fan's wall is not a cylinder about its pivot, so it
      // is cut on the loop's own normals (loopWall over the reversed loop: the
      // normals face into the pocket, away from the brass).
      part(`pocket-wall#${i}`, wells[i].sector ? loopWall(pocket.slice().reverse(), zF, -recess)
        : plateWall(sd.x, sd.y, pocket, zF, pocket, -recess, false));
      part(`pocket-floor#${i}`, plateCap(pocket, [hole], -recess, +1));
      part(`arbor-bore#${i}`, plateWall(sd.x, sd.y, hole, -recess, hole, zB, false));
    });
    const body = new THREE.Mesh(mergeGeos(parts, partNames), sapphire ? MATS.sapphire : MATS.brass); // §3: the plate's matter
    body.name = 'dialPlate';
    // The printing lies in this plate's own planes, so the two tie on depth only while both are placed by the same
    // arithmetic (FINISH_ORDER). A batch places its parts by another, and the brass then shows through the print.
    body.userData.drawAlone = true;
    g.add(body);
  }
  // Slight raised chapter ring for depth — applied on the front flat, so it
  // ends where the flat does rather than overhanging the broken edge.
  // §307 — on a form face the same GAUGE of ring (faceR − 0.97·radius wide,
  // radius·0.02 proud) runs round the loop: its outer edge the flat's own
  // edge, its inner edge the loop inset by that width (loopRingExtrude).
  const ring = new THREE.Mesh(
    loopV2 ? loopRingExtrude(outline, faceR - radius * 0.97, radius * 0.02,
      // TODO 302 — the ring's inner edge on the shape the dial was cut from, grown in by the ring's width (exact)
      track?.form?.grown ? track.form.grown(outlineGrow - (faceR - radius * 0.97)).loop() : null)
      : ringExtrude(faceR, radius * 0.97, radius * 0.02, SEG), MATS.silver);
  ring.position.z = radius * 0.01;
  g.add(ring);
  if (outline) g.userData.outline = outline;   // §307 — the loop the dial was cut to, for the caller and the probes
  if (track) g.userData.track = track;         // §311 — the form track the sheet was printed with, for the probes

  // The wells' FINISH. The well itself is matter — a pocket machined into the
  // plate above, floor and wall both brass — and these two meshes are what is
  // printed and plated onto it: the painted sub-dial face on the pocket floor,
  // the matte silvering up its wall. Both are built from `wells[i]`, the same
  // loops the pocket was cut with, and carry FINISH_ORDER.
  if (wells.some((w) => w.recess > 0)) {
    // Matte and darker than the dial: the wall is the SHADOWED side of a
    // recess. A polished/metallic wall catches highlights and reads as a
    // raised bezel ring from oblique angles — the opposite of sunk.
    // §3 — on sapphire the wall is the pocket's own glass, two-sided as the
    // silvering was so the well reads from oblique angles either way.
    const wallMat = sapphire
      ? Object.assign(MATS.sapphire.clone(), { side: THREE.DoubleSide, userData: { glass: true } })
      : new THREE.MeshStandardMaterial({
        color: 0x8f8d85, metalness: 0.05, roughness: 0.9, side: THREE.DoubleSide,
        userData: { stock: 'brass' },   // §269: the silvering up the brass blank's own bore
      });
    // §220 — a SMOKED wall needs its own two-sided clear twin for x-ray, the
    // way the body has one (materials.js XRAY_CLEAR); at T = 1 the plate's
    // material has no twin and the wall self-maps, exactly as §3 shipped it.
    if (sapphire && XRAY_CLEAR.has(MATS.sapphire))
      XRAY_CLEAR.set(wallMat, Object.assign(XRAY_CLEAR.get(MATS.sapphire).clone(), { side: THREE.DoubleSide, userData: { glass: true } }));
    subdials.forEach((sd, i) => {
      const recess = wells[i].recess;
      if (!(recess > 0)) return;   // an un-sunk aperture carries no floor or wall to finish
      let floorMat = null;
      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        // Sub-dial legibility has TWO axes, and the well's radius is only
        // one of them. This canvas is a FIXED size at any world radius, and
        // every feature paintSubdialFace draws is a fraction of sr = px/2 —
        // so the reserve's hour figures (0.11·sr) and its caption (0.08·sr)
        // are described by the same texel count however large the well is.
        // Growing the well spreads those texels wider: the print gets bigger
        // without getting sharper, and screen-px-per-texel does not improve
        // at all. At 512 the caption was 20 px of type magnified over ~24
        // world units, and it read soft. 1024 is the axis that actually
        // sharpens it; it changes no geometry, so the fingerprint is
        // untouched and this stays a finish change (P4).
        const px = 1024;
        const cv = document.createElement('canvas');
        cv.width = cv.height = px;
        const fctx = cv.getContext && cv.getContext('2d');
        if (fctx) {
          // §157 — THE WELL'S BLEND TONE IS DERIVED FROM ITS OWN STATION.
          // §154 made this a derivation (`dialTintAt`) instead of the literal
          // '#eeece5' it had been, but the caller still passed a hand-typed
          // 0.39 as the radial fraction — the same hand-sampled number one
          // level up, correct only while both wells sat where they sat. It is
          // computed here now, from the well's actual distance off centre over
          // the PRINTED disc's world radius (2·DIAL_CANVAS_FILL_F·radius — the
          // frame that export exists to publish), so a moved station
          // (?d4=, ?rsvr=) re-derives its own tone. A well may still pass an
          // explicit `face` to opt out and read as a separate instrument.
          const wellR = Math.hypot(sd.x, sd.y) / (2 * DIAL_CANVAS_FILL_F * radius);
          // ONE expression for this well's ground: it fills the canvas, it is
          // what §159's zone tones and §196's ink are solved against, and the
          // §157 gate re-reads it through wellInkSites — so none of them can
          // be given different answers by a second transcription. The SHIPPED
          // ground is the same expression over DIAL_MARK_DESIGN_GROUND: it
          // anchors the maker's mark's designed relation (§196), and for a
          // well that opted out with an explicit `face` it IS that face —
          // such a well never recolours, so its shipped ground is itself.
          // §291: the remedy's ground (the contrast block at groundAt has why).
          // Reverse panda paints the case alloy and finishes the floor as metal;
          // panda paints black lacquer on a well that derives its tone.
          const wellIsMetal = reversePandaOn;
          const wellGroundNow = () => (wellIsMetal() ? caseTone()
            : (pandaOn() && !sd.face) ? PANDA_WELL : (sd.face || groundAt(wellR)));
          const wellGroundShipped = sd.face
            || dialTintAt(DIAL_MARK_DESIGN_GROUND, wellR);
          wellInkSites.push({ kind: sd.kind, ground: wellGroundNow });
          const paintWell = () => {
            fctx.setTransform(1, 0, 0, 1, 0, 0);
            fctx.clearRect(0, 0, px, px);
            const wellGround = wellGroundNow();
            fctx.fillStyle = sapphire ? glassFill : wellGround; // §3: the well's sheet carries the glass, the ink is solved against the composite
            fctx.fillRect(0, 0, px, px);
            paintSubdialFace(fctx, px / 2, px / 2, px / 2, sd.kind, sd.scale,
              wellGround, wellGroundShipped);
          };
          paintWell();
          const ftex = new THREE.CanvasTexture(cv);
          ftex.colorSpace = THREE.SRGBColorSpace;
          ftex.anisotropy = 8;
          // Same lacquered finish as the main dial face.
          floorMat = sapphire ? printOnSapphire(ftex)
            : new THREE.MeshPhysicalMaterial({ map: ftex, roughness: 0.35, metalness: 0.05, clearcoat: 1.0, clearcoatRoughness: 0.07,
              userData: { stock: 'brass' } });   // §269: the well's floor is the brass blank's, lacquered like the face
          // §291: lacquer or the case's metal, per wellIsMetal above.
          const finishWell = () => {
            if (sapphire) return;
            const metal = wellIsMetal();
            floorMat.metalness = metal ? 1.0 : 0.05;
            floorMat.roughness = metal ? STEEL_FINISH.roughness : 0.35;
            floorMat.clearcoat = metal ? 0.0 : 1.0;
            floorMat.userData.metalWell = metal;
          };
          finishWell();
          // Only a well that DERIVES its tone follows a live recolour; one
          // that passed an explicit `face` asked for a fixed colour and keeps
          // it, which is the same opt-out the paint above honours.
          if (!sd.face) repaintWells.push(() => { paintWell(); finishWell(); ftex.needsUpdate = true; });
        }
      }
      if (!floorMat) floorMat = sapphire ? MATS.sapphire : MATS.silver;

      // The printed face, laid on the machined floor: the pocket's own loop
      // and bore, baked at the dial's coordinates (no mesh offset), so the two
      // surfaces are the same plane to the last bit.
      const floorShape = new THREE.Shape(wells[i].pocket);
      floorShape.holes.push(new THREE.Path(wells[i].bore.slice().reverse()));
      const floorGeo = new THREE.ShapeGeometry(floorShape);
      floorGeo.translate(0, 0, -recess);
      const fuv = floorGeo.attributes.uv, fpos = floorGeo.attributes.position;
      for (let k = 0; k < fuv.count; k++) {
        fuv.setXY(k, (fpos.getX(k) - sd.x) / (2 * sd.r) + 0.5, (fpos.getY(k) - sd.y) / (2 * sd.r) + 0.5);
      }
      const floor = new THREE.Mesh(floorGeo, floorMat);
      // §94 — named per well, because a floors row has to be able to SAY
      // "the arbor's standoff from the printed face". It is a decal plane,
      // not stock: zero volume, laid on the machined floor at the same
      // coordinates, so a clearance measured against it is measured against
      // a print (the Dial unit's alarmIndexWedge row makes the same point).
      floor.name = `${sd.kind}SubdialFace`;
      floor.renderOrder = FINISH_ORDER;
      g.add(floor);

      // The silvering up the wall — the pocket wall's own surface, so the same
      // call with the same loops the plate cut it with. Named (§153) so the
      // stock census can kind it honestly: this is a plated FILM on the
      // machined wall (the screwSlots / alarmDiscTrack class), and its
      // bounding-box "thickness" is the pocket's DEPTH, not a section — the
      // deep well cleared the wheel floor by coincidence (0.19 mm ≥ 0.12),
      // and the barely-recessed sector (0.05 mm) exposed the misclassification.
      const wall = new THREE.Mesh(wells[i].sector ? loopWall(wells[i].pocket.slice().reverse(), 0, -recess)   // §308 L4 option B
        : plateWall(sd.x, sd.y, wells[i].pocket, 0, wells[i].pocket, -recess, false), wallMat);
      wall.name = `${sd.kind}SubdialWall`;
      wall.renderOrder = FINISH_ORDER;
      g.add(wall);
    });
  }

  // Applied Roman-numeral hour markers: raised polished-brass indices built
  // from bar strokes (I/V/X are pure strokes, so no font assets needed),
  // shaped and "riveted" on top of the dial like real applied markers.
  // Radially oriented (base toward centre), horological IIII. Any numeral
  // whose marker centre falls on a sub-dial is skipped (computed below).
  {
    const markerAesthetics = aesthetics.dial.hourMarkers;
    const H = radius * DIAL_MARKER_H_F;   // cap height (tall proportion)
    const w = H * markerAesthetics.strokeWidthFactor;
    const D = Math.max(H * markerAesthetics.reliefDepthFactor, markerAesthetics.reliefDepthMin);
    const rc = radius * DIAL_MARKER_OUTER_F - H / 2; // markers hug the railroad track
    const mat = MATS.steel;

    // All stroke END faces are horizontal in glyph-local space; letters are
    // then fanned radially along the marker arc, so every end lies tangent
    // to — parallel with — the dial perimeter. Every builder takes its
    // stroke width `sw` as a parameter: numerals are WEIGHT-BALANCED below,
    // so different numerals set different widths.
    const straight = (sw) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sw, H, D), mat);
      m.userData.clipDir = [0, 1]; // side edges are vertical
      return m;
    };
    // Parallelogram stroke: bottom edge centred at bx, top edge centred at
    // tx, both edges horizontal (this is what keeps V/X ends perimeter-true).
    const slant = (sw, bx, tx) => {
      const wh = sw * markerAesthetics.slantWidthFactor;
      const s = new THREE.Shape();
      s.moveTo(bx - wh / 2, -H / 2);
      s.lineTo(bx + wh / 2, -H / 2);
      s.lineTo(tx + wh / 2, H / 2);
      s.lineTo(tx - wh / 2, H / 2);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false });
      geo.translate(0, 0, -D / 2);
      const m = new THREE.Mesh(geo, mat);
      const len = Math.hypot(tx - bx, H);
      m.userData.clipDir = [(tx - bx) / len, H / len]; // along the side edges
      return m;
    };
    const letterI = (sw) => {
      const lg = new THREE.Group();
      lg.add(straight(sw));
      lg.userData.w = sw;
      return lg;
    };
    const letterV = (sw) => {
      const lg = new THREE.Group();
      const W = H * 0.52;
      lg.add(slant(sw, -sw * 0.3, -(W - sw) / 2), slant(sw, sw * 0.3, (W - sw) / 2));
      lg.userData.w = W;
      return lg;
    };
    const letterX = (sw) => {
      const lg = new THREE.Group();
      const W = H * 0.5;
      lg.add(slant(sw, -(W - sw) / 2, (W - sw) / 2), slant(sw, (W - sw) / 2, -(W - sw) / 2));
      lg.userData.w = W;
      return lg;
    };
    const LETTER = { I: letterI, V: letterV, X: letterX };
    const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

    // Per-numeral weight balancing. At one shared stroke width the many-
    // stroke numerals (VIII carries 5 strokes to II's 2) put ~2.5× the ink
    // on their quadrant and the dial reads lopsidedly heavy around 7–9.
    // Measure each numeral's "ink" (Σ stroke widths; slants count their
    // drawn width) against III — the heaviest numeral of the light quadrant,
    // which sets the look — and thin only the numerals ABOVE that reference,
    // by (ref/ink)^exponent. Exponent 0 = uniform width, 1 = strict equal
    // ink per numeral; the default 0.5 splits the difference so heavy
    // numerals slim down without going spindly.
    const inkOf = (ch) => (ch === 'I' ? 1 : 2 * markerAesthetics.slantWidthFactor);
    const REF_INK = 3; // = ink of 'III'
    const balExp = markerAesthetics.weightBalanceExponent;
    const numeralStrokeW = (name) => {
      const ink = [...name].reduce((s, ch) => s + inkOf(ch), 0);
      return w * Math.min(1, Math.pow(REF_INK / ink, balExp));
    };

    // Sub-dials no longer suppress a whole numeral: instead each numeral is
    // rendered and BISECTED at the sub-dial circle — the letters (or parts of
    // letters) that would sit over a sub-dial are trimmed off, leaving a clear
    // margin, while whatever clears the sub-dial stays. A numeral is dropped
    // in full only when it sits so squarely on a sub-dial that even its
    // least-covered letter keeps too little to read as anything but debris.
    const subdialMargin = radius * markerAesthetics.subdialMarginFactor;
    // Numeral-level: if even the best-kept letter falls below this fraction,
    // omit the whole numeral. 0.3 keeps XII and VI visible as outer stubs
    // (~0.42 kept) where the wells cut through the marker ring's middle.
    const MIN_KEEP_FRAC = markerAesthetics.minNumeralKeepFrac;
    const LETTER_MIN_FRAC = markerAesthetics.minLetterKeepFrac; // per-letter sliver cutoff

    // Clip a letter against the (margin-expanded) sub-dial circles, cutting
    // along the ARC itself: any vertex inside a circle slides ALONG ITS
    // STROKE'S OWN SIDE-EDGE direction (userData.clipDir) until it lands on
    // the circle's boundary. Sliding along the edge is what makes this a
    // true CLIP — the surviving portion keeps its exact outline, with only
    // its lower end cut off on the arc. (An earlier version clamped straight
    // up in +y, which pivots a slanted stroke's edges — the X/V glyphs
    // read as vertically squashed into the margin rather than cut.) All cut
    // points land on the same circle, so neighbouring letters of one
    // numeral still meet one continuous arc. Vertices outside every circle
    // are untouched.
    const clipLetterToArcs = (letterGroup, lx, ly, dth, subs) => {
      const cos = Math.cos(dth), sin = Math.sin(dth);
      letterGroup.traverse((o) => {
        if (!o.isMesh) return;
        // Stroke edge direction, letter-local -> numeral-local (the letter
        // carries rotation.z = -dth). Unit length is preserved by rotation.
        const [ex, ey] = o.userData.clipDir || [0, 1];
        const dxn = ex * cos + ey * sin;
        const dyn = -ex * sin + ey * cos;
        const pos = o.geometry.attributes.position;
        let touched = false;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i);
          let nx = x * cos + y * sin + lx;
          let ny = -x * sin + y * cos + ly;
          let moved = false;
          for (const s of subs) {
            const px = nx - s.sx, py = ny - s.sy;
            const inside = px * px + py * py - s.R * s.R;
            if (inside < 0) {
              // Slide by t along the edge to the circle: |p + t·d - c| = R.
              // p is interior, so the positive root always exists.
              const b = px * dxn + py * dyn;
              const t = -b + Math.sqrt(b * b - inside);
              nx += t * dxn;
              ny += t * dyn;
              moved = true;
            }
          }
          if (moved) {
            touched = true;
            const rx = nx - lx, ry = ny - ly; // back to letter-local
            pos.setX(i, rx * cos - ry * sin);
            pos.setY(i, rx * sin + ry * cos);
          }
        }
        if (touched) {
          pos.needsUpdate = true;
          o.geometry.computeVertexNormals();
          o.geometry.computeBoundingSphere();
        }
      });
    };

    // §325 landing 7 — FITTED MARKERS (opt-in, the lands preview). The band is a circle cut for the round face; a
    // form face whose inner rail stands nearer than the round one's (an axis near one side of a free outline) would
    // have its numerals hang off the dial there. Each numeral is built at the round size and then scaled ABOUT THE
    // AXIS by the rail's distance at its bearing over the round rail's, so its outer edge keeps the same relation
    // to the rail it hugs. A uniform scale about the axis is exact for the sub-dial test too: the wells enter the
    // numeral's frame divided by it.
    const roundRailR = 2 * DIAL_CANVAS_FILL_F * radius * DIAL_RAIL_IN_F;
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      const cosA = Math.cos(a), sinA = Math.sin(a);
      const fit = fitMarkers && track ? Math.min(1, track.inner.exit(Math.PI / 2 - a) / roundRailR) : 1;
      // Sub-dial centres in THIS numeral's local frame (the numeral sits at
      // radius rc, rotated by −a; invert that so a letter's local x can be
      // tested straight against the sub-dial circle).
      const localSubs = subdials.map((sd) => {
        const dx = sd.x / fit - sinA * rc, dy = sd.y / fit - cosA * rc;
        return { sx: dx * cosA - dy * sinA, sy: dx * sinA + dy * cosA, R: (sd.r + subdialMargin) / fit };
      });

      // Weight-balanced stroke width for THIS numeral (gap scales with it so
      // letter spacing stays proportionate to the strokes it separates).
      const swNum = numeralStrokeW(ROMAN[h]);
      const gapNum = swNum * markerAesthetics.gapFactor;
      const letters = [...ROMAN[h]].map((ch) => LETTER[ch](swNum));
      const total = letters.reduce((s, l) => s + l.userData.w, 0) + gapNum * (letters.length - 1);
      // First pass: fan each letter and work out its clip line + how much of it
      // survives, before committing any of them to the numeral group.
      let sCur = -total / 2;
      const placed = [];
      let bestFrac = 0;
      for (const l of letters) {
        const dth = (sCur + l.userData.w / 2) / rc;
        sCur += l.userData.w + gapNum;
        const lx = Math.sin(dth) * rc, ly = Math.cos(dth) * rc - rc;
        // Top of the (margin-expanded) sub-dial circle directly below this
        // letter's x — the height at which the numeral must be cut here.
        let yBoundary = -Infinity;
        for (const s of localSubs) {
          const ddx = lx - s.sx;
          if (Math.abs(ddx) < s.R) yBoundary = Math.max(yBoundary, s.sy + Math.sqrt(s.R * s.R - ddx * ddx));
        }
        const yMinLetter = yBoundary === -Infinity ? -Infinity : yBoundary - ly;
        const keptFrac = yMinLetter === -Infinity
          ? 1
          : Math.max(0, (H / 2 - Math.max(yMinLetter, -H / 2)) / H);
        bestFrac = Math.max(bestFrac, keptFrac);
        placed.push({ l, lx, ly, dth, yMinLetter, keptFrac });
      }
      // Squarely on a sub-dial — nothing worth showing here.
      if (bestFrac < MIN_KEEP_FRAC) continue;

      const numeral = new THREE.Group();
      for (const p of placed) {
        if (p.keptFrac < LETTER_MIN_FRAC) continue; // fully/mostly covered letter
        // Arc-clip every surviving letter (no-op when nothing overlaps): the
        // keptFrac estimate samples the arc only at the letter's centre-line,
        // so a corner can still nick the circle even at keptFrac = 1.
        if (localSubs.length) clipLetterToArcs(p.l, p.lx, p.ly, p.dth, localSubs);
        p.l.position.set(p.lx, p.ly, 0);
        p.l.rotation.z = -p.dth;
        numeral.add(p.l);
      }
      numeral.position.set(sinA * rc * fit, cosA * rc * fit, 0.12 + D / 2);
      numeral.rotation.z = -a;
      if (fit < 1) numeral.scale.set(fit, fit, 1);
      g.add(numeral);
    }
  }

  g.userData.r = radius;
  // §78's opt-out word for a PLATE: the dial is a slab, drawn in the schematic
  // as its own extrude's faces and edges (main.js, the `slab` pass), never as a
  // pitch circle. `r` stays — the placement searches read it as the dial's
  // radius — but on its own it enrols the dial as a ROTOR, and the rotor pass
  // drew a brass wheel at the ROUND radius on every case shape. The value names
  // the mesh whose extrude the pass draws, so the word and its drawing are one.
  g.userData.slab = 'dialPlate';
  g.userData.sapphire = sapphire; // §3 — what the plate is, for probes and the record
  g.userData.smoke = sapphire ? DIAL_GLASS.opacity : null; // §220 — the coat the plate carries (its recipe's opacity; 0.14 is the clear crystal), for probes

  // §157 — THE LEGIBILITY GATE, and the measurement beside it. §196 INVERTED
  // ITS MEANING: the ink is no longer fixed, it is SOLVED against the ground
  // (solveInk — the two-pole argmax whose worst case over ALL grounds is
  // ≈ 3.8:1), so a warn here no longer means "the viewer picked a bad
  // colour" — it means the SOLVE failed to hold its own floor, which is a
  // regression. The gate asserts the SAME solved ink the paint used, derived
  // through the same calls, at both rails (the vignette darkens outward and
  // a dark base inverts which rail is worst, so both are checked rather than
  // reasoned about) and at every well against its own ground. ONE copy,
  // called at build and again on every live recolour — a second
  // transcription of a threshold is a second place for it to rot.
  const assertInkLegible = () => {
    const railGrounds = railFracs.map(groundAt); // §3: the composite on sapphire, the vignette otherwise — one expression; §311: the form track's extremes
    const trackInk = solveInk(railGrounds);
    for (const [name, ground] of [['outer', railGrounds[0]], ['inner', railGrounds[1]]]) {
      const ratio = contrastRatio(ground, trackInk);
      if (ratio < DIAL_INK_CONTRAST_MIN)
        console.warn(`dial: the ink SOLVE failed on this face colour — ${name} rail `
          + `${ratio.toFixed(2)}:1 (ground ${ground} vs solved ink ${trackInk}), `
          + `need ${DIAL_INK_CONTRAST_MIN.toFixed(1)}:1 (WCAG 2.1 SC 1.4.11, non-text contrast). `
          + `solveInk's poles should hold ≥ 3.8:1 on every ground; this is a regression.`);
    }
    for (const { kind, ground } of wellInkSites) {
      const gNow = ground();
      const ratio = contrastRatio(gNow, solveInk([gNow]));
      if (ratio < DIAL_INK_CONTRAST_MIN)
        console.warn(`dial: the ink SOLVE failed in the ${kind} well — `
          + `${ratio.toFixed(2)}:1 (ground ${gNow} vs solved ink ${solveInk([gNow])}), `
          + `need ${DIAL_INK_CONTRAST_MIN.toFixed(1)}:1 (WCAG 2.1 SC 1.4.11, non-text contrast). `
          + `solveInk's poles should hold ≥ 3.8:1 on every ground; this is a regression.`);
    }
  };
  assertInkLegible();
  // PUBLISHED, NOT GATED: the maker's mark. It measures 2.82:1 on the shipped
  // tone — deliberately under the 3:1 floor above, because a maker's mark on
  // a real dial IS discreet, and it is printed at all only on a reserve-less
  // dial (the shipped one sets it inside the reserve well instead). Asserting
  // 3:1 here would force a design change nobody asked for; lowering the floor
  // to admit it would be widening a budget to green a row, which is the move
  // this repo forbids. So it is reported and left alone. Note the two pull in
  // OPPOSITE directions — darkening the dial lifts the mark's contrast while
  // collapsing the track's — so no single threshold serves both, which is the
  // second reason the track and the mark ride DIFFERENT solves since §196:
  // solveInk maximises the print's contrast, solveMarkInk holds the mark to
  // the shipped pair's 2.82:1 RELATION on every ground — adapted, still
  // discreet, still outside the gate.
  //
  // Also published rather than asserted: the applied markers (MATS.steel,
  // 0xd6d9dd) and the hands (MATS.bluedHand, 0x2450b5). Those are METALS at
  // metalness 0.8–1.0, so what reaches the eye is the studio environment
  // reflected off them, not their base colour — a contrast ratio computed
  // from the base hex would be a number that looks like a check and tests
  // nothing. materials.js:85-99 records the one time this bit for real (the
  // old navy "read as black" under the original rig, fixed in the material),
  // and that failure is exactly the kind a flat-colour assert would miss.
  g.userData.inkContrast = () => {
    const face = faceTone();
    const at = (f) => groundAt(f); // §3: on sapphire every ground is the glass-over-nickel composite
    // §196 — the gated block measures the SOLVED inks, the ones the paint
    // actually printed, and names which pole won; the wells joined the gate
    // with the solve. The reported block keeps measuring the CONSTANTS
    // (the mark's designed relation and the metals' indicative hexes).
    const railGrounds = railFracs.map(at);
    const trackInk = solveInk(railGrounds);
    return {
      face,
      gated: {
        trackInk,
        trackOuter: contrastRatio(railGrounds[0], trackInk),
        trackInner: contrastRatio(railGrounds[1], trackInk),
        wells: wellInkSites.map(({ kind, ground }) => {
          const gNow = ground();
          const ink = solveInk([gNow]);
          return { kind, ground: gNow, ink, ratio: contrastRatio(gNow, ink) };
        }),
        floor: DIAL_INK_CONTRAST_MIN,
      },
      reported: {
        makersMark: contrastRatio(at(MARK_RADIAL_F), DIAL_MARK_INK),
        markersBase: contrastRatio(at(DIAL_MARKER_OUTER_F), '#d6d9dd'),
        handsBase: contrastRatio(at(DIAL_RAIL_IN_F), '#2450b5'),
        note: 'markers and hands are metals — their rendered luminance is the '
          + 'environment, not these base colours; ratios are indicative only',
      },
    };
  };

  // §157 — the live-recolour hook the aesthetics panel drives. Repaints the
  // face canvas and every well that DERIVES its tone (each repaint re-runs
  // §196's ink solve for its new ground), then re-runs the gate above — which
  // since §196 holds the SOLVE, so a live drag stays silent on every colour
  // unless the solve itself regresses. Returns false where no canvas exists
  // (no-DOM harnesses), so the caller can fall back to the reload tier
  // instead of assuming.
  g.userData.recolourFace = () => {
    if (!repaintFace) return false;
    repaintFace();
    for (const w of repaintWells) w();
    assertInkLegible();
    return true;
  };
  return g;
}

// boreR / bossR / bossH: stacked-hand overrides (§25 C). A hand riding an
// OUTER tube of a co-axial stack needs its boss to be a bored COLLET — wide
// enough to seat on its own tube's annular face, bored so the inner tubes
// pass through, and short so it tucks under the hand above. Defaults preserve
// the classic solid boss bit-for-bit for every existing hand.
// §50's hand floor (TODO 12): the keeled bur-rod section is 1.5·rBase thick,
// so rBase ≥ (0.10 mm + a hair) / UNIT_MM / 1.5 = 0.176 → 0.18 puts the blade
// at 0.102 mm against real hands' 0.10–0.20.
const HAND_RBASE_FLOOR = 0.18;
// §188 — THE CENTRAL HANDS ARE CUT FROM STOCK, not from their length. The
// old law rBase = length·widthFactor·0.35 made one knob answer three
// questions (thickness 1.5·rBase, width √3·rBase, boss 2.6·rBase), and at
// central lengths it cut the hour blade 0.749 mm thick against real
// blued-steel hands' 0.10–0.20 mm (STOCK_FLOORS.hand's own citation). The
// stock is the owner's choice at the conservative end of that band, and the
// slenderness arithmetic is recorded HERE because no instrument computes it:
// §54's check measures λ against the SECOND-smallest extent (the stiffest
// section dimension — for a wide flat blade that is its ~0.86 mm width,
// λ ≈ 13), so the thickness-direction figure is a design claim, not a gate.
// At the hour hand's 9.52 mm: 0.20 mm → λ_t ≈ 48, inside the `hand` kind's
// λ 50 ceiling; 0.15 would be 63 and would owe a load-based derivation.
const HAND_STOCK_MM = 0.20;
// The keeled section is 1.5·rBase thick (keel at −rBase, corners at
// +rBase/2), so rBase derives from the stock — HAND_RBASE_FLOOR's own
// derivation, at the chosen thickness instead of the floor.
export const HAND_RBASE_STOCK = (HAND_STOCK_MM / UNIT_MM) / 1.5; // exported: ALARM_RSV_LANE restates the blade's keel drop from it (main.js, §153 pin)
// A pressed CENTRAL hand grips its tube by friction over the pipe's land;
// real hour/minute pipes run ~0.4–0.9 mm tall, and the rod-swallow law alone
// (2·rBase·1.3) gives 0.35 mm at this stock — a collet with no land. The
// floor is the joint's, so it applies to the central stack only: the
// sub-dial hands press on Ø0.8 arbors whose joints §153 derived and asserts
// from 2.6·rBase, and re-flooring those would silently deepen the wells.
const HAND_PIPE_MIN_MM = 0.4;
// TODO 120 — the land in units, exported so the placement site derives the
// stack from the number the pipe is cut to (rule 1: one source, two readers).
export const HAND_PIPE_LAND = HAND_PIPE_MIN_MM / UNIT_MM;   // 1.0556 u
// TODO 120 — every central ring (pipe, eye, collet) is cut by ringExtrude at
// HAND_RING_SEG curve segments, and three resolves a full absarc at TWICE its
// divisions (Path.getPoints: `curve.isEllipseCurve ? divisions * 2`), so the
// ring is a 2·HAND_RING_SEG-gon: vertices ON the nominal radius, facet
// midpoints at r·HAND_RING_FLATS. A bore's clearance is read at its flats and
// a wall's thickness across the flats (flatsR's rule, layout.js).
export const HAND_RING_SEG = 24;
export const HAND_RING_FLATS = Math.cos(Math.PI / (2 * HAND_RING_SEG));

// pipe — TODO 120: a CENTRAL hand rides a real bored pipe instead of the
// solid centred boss. { boreR, outerR, hang, len, eyeBoreR }:
//   hang 'blade' — the pipe's top is flush with the blade's top face and it
//     hangs its land (len, default bossH = the HAND_PIPE_MIN_MM law) below:
//     a hand pressed on the arbor it is bored to;
//   hang 'keel'  — a collet wholly UNDER the blade (its top at the keel),
//     len given by the caller: the alarm hand, whose mount may not rise into
//     the hour hand's pipe lane (TODO 177).
// The blade is OPEN at its pivot: the bur rod is cut in two runs meeting at
// ±eyeBoreR (default boreR) and joined by an EYE — a flat ring through the
// blade's whole section, bore eyeBoreR, outside the larger of the pipe's and a
// §50 wall over its own bore — so no blade metal crosses what passes through
// the pivot (TODO 101: the alarm leaf ran through the hour tube), and the
// blade root is bridged to its pipe by real metal (TODO 120: each central
// hand was two bodies posing as one).
export function makeHand({ length, kind, boreR = 0, bossR: bossROverride = null, bossH: bossHOverride = null,
  namePrefix = null, subdial = false, halfWidth = null, pipe = null, slider = false, widthLength = null, slot = null }) {
  // §94 — namePrefix NAMES this hand's four meshes. inspect.js couples by
  // `.name`, and an unnamed mesh only has an index label, which no
  // EXPECTED_CONTACT_FLOORS row can select — so a hand whose contacts a
  // floors row has to declare asks for one. Per-hand rather than per-kind
  // because `kind` is not unique: the alarm hand is an 'hour' and the
  // reserve hand is a 'minute', so kind-derived names would collide across
  // units and a row naming one would silently excuse the other.
  const g = new THREE.Group();
  const handAesthetics = aesthetics.dial.hands;
  const config = handAesthetics[kind];

  // §325 landing 7 — a SLIDER is the sliding half of a telescoping hand (makeSlideHand): the bur rod and its tip with a
  // square rear end, no tail, no pipe and no boss. It rides above an arm that carries those; its section is the arm's.
  const tail = slider ? 0 : length * config.tailFactor;
  let bossH;        // set per branch: the central law (§188) or the second kind's depth law
  let cwHalf = 0;   // the second kind's counterweight half-thickness, else 0

  // Bur rod, shared by all three hands: a TRIANGULAR section, keel edge
  // down at the dial, whose top face is CONCAVE — a shallow flute dished
  // between the two top corners, the hollow a graver leaves when its face
  // is ground on the wheel. The corners catch twin edge-highlights and
  // the dish carries a moving inner gleam. The flute runs THROUGH the
  // point: the tip fan's apex sits at the DISH FLOOR's height, so the
  // hollow narrows and dives into the point instead of filling flat.
  // Concavity only removes material below the corner plane, so the
  // crossing envelope is the hour blade's corner plane (rBase/2 up) against
  // the minute blade's keel (rBase down) — and since §188 both central
  // sections are HAND_RBASE_STOCK, so the sum is 1.5·rBase ≈ 0.79. Since
  // TODO 118 the hour/minute plane gap in main.js is DERIVED from exactly
  // this envelope (plus the boss terms, which govern at stock), so this
  // note and that lift can no longer disagree. (History: the old note
  // bounded rHour + rMinute ≈ 2.10 as if both were cylinders and main.js
  // carried a 2.3 literal sized to it; §125 grew that sum past 2.3 while
  // the true envelope stayed clear at ≈1.79, which is why the honest
  // expression is written out; §188 then cut both sections to stock, the
  // envelope stopped depending on length at all — and the stranded 2.3
  // left the minute hand floating on 0.67 mm of air until TODO 118 re-cut
  // it to the constraint.)
  const facetFlat = (geo) => {
    // Extrude output is already non-indexed; toNonIndexed() would warn and
    // return the same geometry (which the dispose below would then free).
    const flat = geo.index ? geo.toNonIndexed() : geo;
    flat.computeVertexNormals();
    if (flat !== geo) geo.dispose();
    return flat;
  };
  const burRod = (rBase, planBase, openR = 0) => {
    const grp = new THREE.Group();
    const tipLen = planBase * 2.6; // curved taper is a PLAN feature (§188): it eases the width out, so its length follows the plan base, not the stock
    const bodyLen = tail + length - tipLen;
    const apothem = rBase * 0.5; // corner height of the top face
    // §158 — WIDTH AND DEPTH ARE TWO QUESTIONS, and the equilateral section
    // answered them with one number. The keel depth is a STOCK question
    // (§50's floor, §188's central stock, and §153 derived the reserve
    // well's whole recess from it — floorDrop and the boss that swallows
    // the rod both scale with rBase, so a wider hand cut deep demands a
    // pocket the z-stack has not got). The width is a READING question.
    // §188 finished the split §158 started: `planBase` carries the old
    // width law (length·widthFactor·0.35 for the central hands — so the
    // aesthetics label "hand width" is finally true), rBase carries the
    // stock, and a caller that has derived its own half-width still
    // overrides the default. Flat stock, not a chunky prism, is what a
    // real hand is. Everything below reads halfW for x and rBase for y.
    const halfW = halfWidth ?? planBase * (Math.sqrt(3) / 2);
    const crown = rBase * (handAesthetics.fluteFactor ?? -0.3); // <0 dishes into a flute, >0 crowns (UI-adjustable)
    // Cross-section in (x = width, y = toward viewer): keel down, top an
    // arc bowing `crown` above the corners (quadratic midpoint = a+crown).
    const sec = new THREE.Shape();
    sec.moveTo(0, -rBase);
    sec.lineTo(halfW, apothem);
    sec.quadraticCurveTo(0, apothem + 2 * crown, -halfW, apothem);
    sec.closePath();
    // One extrusion per RUN of blade, from y0 along the hand for `depth`. A
    // hand with no pipe is ONE run, −tail … length − tipLen, straight through
    // its own pivot — the boss swallows the crossing, bit for bit as before.
    // TODO 120: a piped hand is OPEN at the pivot — two runs meeting the eye
    // at ±openR, so the blade carries no metal inside the bore (each run's end
    // face is nearest the axis at (0, ±openR): on the bore polygon's vertex
    // circle, outside its flats).
    const run = (y0, depth, suffix, shape = sec) => {
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth, bevelEnabled: false, curveSegments: 12,
      });
      // extrusion axis → local +Y (hand length), section +y → local +Z (viewer)
      geo.rotateX(Math.PI / 2);
      geo.rotateZ(Math.PI);
      geo.translate(0, y0, 0);
      const m = new THREE.Mesh(facetFlat(geo), MATS.bluedHand);
      if (namePrefix) m.name = `${namePrefix}${suffix}`;
      return m;
    };
    // §325 landing 17 — a SLOT through the blade ({ y0, y1, half }), for a pin that passes down through a tongs hand's arm
    // (makeTongsHand's camPin). The blade is whole either side of it and, along it, the two strips the slot leaves: the
    // section cut at x = ±half, the flute's curve split there exactly (de Casteljau), so no surface moves.
    const slotted = () => {
      const t1 = (1 - slot.half / halfW) / 2, keelAt = (x) => -rBase + (x / halfW) * (apothem + rBase);
      const strip = (sg) => {
        const sh = new THREE.Shape();
        sh.moveTo(sg * slot.half, keelAt(slot.half));
        sh.lineTo(sg * halfW, apothem);
        sh.quadraticCurveTo(sg * halfW * (1 - t1), apothem + 2 * crown * t1, sg * slot.half, apothem + 4 * crown * t1 * (1 - t1));
        sh.closePath();
        return sh;
      };
      const grpB = new THREE.Group();
      grpB.add(run(openR, slot.y0 - openR, 'Body'), run(slot.y1, length - tipLen - slot.y1, 'Body'),
        run(slot.y0, slot.y1 - slot.y0, 'Body', strip(1)), run(slot.y0, slot.y1 - slot.y0, 'Body', strip(-1)));
      return grpB;
    };
    if (slot && !(openR > 0 && slot.y0 > openR && slot.y1 < length - tipLen && halfW - slot.half >= STOCK_MIN_U))
      throw new Error(`makeHand: the slot ${slot.y0.toFixed(2)}..${slot.y1.toFixed(2)} (half ${slot.half.toFixed(3)}) does not stand inside a piped blade with §50's floor either side`);
    const body = slot ? slotted() : openR > 0 ? run(openR, length - tipLen - openR, 'Body') : run(-tail, bodyLen, 'Body');
    // 'Rear', not 'Tail': mesh names are GLOBAL keys (STOCK_KIND_BY_MESH), and
    // the alarm HAMMER already owns `alarmTail`.
    if (openR > 0) grp.add(run(-tail, tail - openR, 'Rear'));
    // Tip: a LOFT scaled about the TOP-FACE PLANE (y = apothem), not the
    // axis — so the fluted upper surface runs dead STRAIGHT through to
    // the tip while the width and the keel sweep up to meet it (the
    // graver grind, again). The taper is near-linear; the roundness is
    // only a soft landing at the nose — a polish that takes the edge
    // off, not a dome.
    const raw = sec.getPoints(12);
    if (raw.length > 1 && raw[0].equals(raw[raw.length - 1])) raw.pop();
    const K = 9;                                  // taper rings
    const noseS = 0.1;                            // what survives at the nose
    const ease = (t) => Math.pow(1 - t, 0.85);    // near-straight sides, soft landing
    const ringAt = (k) => {
      const t = k / K;
      const s = noseS + (1 - noseS) * ease(t);
      return raw.map((p) => [p.x * s, apothem - (apothem - p.y) * s, t * tipLen]);
    };
    const tri = [];
    let prev = ringAt(0);
    for (let k = 1; k <= K; k++) {
      const cur = ringAt(k);
      for (let i = 0; i < raw.length; i++) {
        const j = (i + 1) % raw.length;
        tri.push(...prev[i], ...prev[j], ...cur[j]);
        tri.push(...prev[i], ...cur[j], ...cur[i]);
      }
      prev = cur;
    }
    let capY = 0;                                 // nose cap: barely proud, edge-broken
    for (const p of prev) capY += p[1];
    capY /= prev.length;
    for (let i = 0; i < raw.length; i++) {
      const j = (i + 1) % raw.length;
      tri.push(...prev[i], ...prev[j], 0, capY, tipLen + rBase * 0.03);
    }
    const tipGeo = new THREE.BufferGeometry();
    tipGeo.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
    tipGeo.computeVertexNormals();
    tipGeo.rotateX(Math.PI / 2);
    tipGeo.rotateZ(Math.PI);
    tipGeo.translate(0, length - tipLen, 0);
    const tip = new THREE.Mesh(tipGeo, MATS.bluedHand);
    if (namePrefix) tip.name = `${namePrefix}Tip`;
    grp.add(body, tip);
    return grp;
  };

  let rBase, planBase;
  if (kind === 'hour' || kind === 'minute') {
    // TODO 41: a SUB-DIAL hand does not inherit the central width law.
    // length·widthFactor was tuned on hands ~3× this long, and at sub-dial
    // length it makes a blade (1.5·rBase thick) the 0.5 pocket cannot hold
    // at the one margin — the recess caps rBase at (0.5 − 0.15)/1.5 ≈ 0.233,
    // and the reserve hand's inherited 0.299 left its keel 0.0014 off the
    // well floor. Sub-dial hands ride §50's floor section instead — the rule
    // TODO 12's tranche four declared for the class, which only the 'second'
    // branch below had been applying.
    // §188: the central section comes from STOCK, the plan from the old
    // width law — planBase preserves every shipped plan width bit-for-bit
    // (the default halfW and the tip taper both read it) while the keel
    // depth drops from length-coupled 0.75/0.64 mm blades to 0.20 mm metal.
    // A sub-dial hand's two bases coincide at the floor, as before.
    planBase = subdial ? HAND_RBASE_FLOOR : (widthLength ?? length) * config.widthFactor * 0.35;   // widthLength: a telescoping hand's two halves share the nominal hand's plan
    rBase = subdial ? HAND_RBASE_FLOOR : HAND_RBASE_STOCK;
    g.add(burRod(rBase, planBase, pipe ? (pipe.eyeBoreR ?? pipe.boreR) : 0));
    if (slider) {
      // The slider's facts are the section's alone: no collet to size, no pipe to stand on.
      const crownS = rBase * (handAesthetics.fluteFactor ?? -0.3);
      g.userData.length = length; g.userData.kind = kind; g.userData.rBase = rBase;
      g.userData.halfW = halfWidth ?? planBase * (Math.sqrt(3) / 2);
      g.userData.floorDrop = rBase; g.userData.topRise = rBase * 0.5 + Math.max(0, crownS);
      g.userData.bossR = 0; g.userData.bossH = 0; g.userData.pipe = null;
      g.userData.sections = [{ name: 'blade', rIn: 0, rOut: Math.max(length + rBase, g.userData.halfW), zLo: -g.userData.floorDrop, zHi: g.userData.topRise }];
      return g;
    }
    // The boss must swallow the rod's full circumscribed diameter (2·rBase,
    // ×1.3 land) — and, for the CENTRAL stack, stand at least a real pipe's
    // height (HAND_PIPE_MIN_MM: the friction land the press grips by). The
    // sub-dial hands keep the pure rod law: their arbor joints are §153's,
    // derived and asserted from 2.6·rBase — see HAND_PIPE_MIN_MM above.
    bossH = subdial ? rBase * 2 * 1.3
      : Math.max(rBase * 2 * 1.3, HAND_PIPE_MIN_MM / UNIT_MM);
  } else {
    // second: same bur rod, slimmer. Floor on the radius — originally 0.14 so
    // a sub-dial-length rod would not vanish, now DERIVED from §50's hand
    // floor instead (TODO 12): see HAND_RBASE_FLOOR above. Sub-dial hands
    // ride the floor; the central seconds (length·widthFactor·0.5 ≈ 0.195)
    // clears it on its own and is untouched.
    rBase = Math.max(length * config.widthFactor * 0.5, HAND_RBASE_FLOOR);
    planBase = rBase;   // the second kind never split its plan from its stock
    g.add(burRod(rBase, planBase));
    // depth is LIVE on this branch alone (§188 moved it here): the
    // counterweight disc's thickness, and the boss law this kind kept.
    const depth = Math.max(length * config.depthFactor, config.depthMin);
    bossH = depth * 1.6;
    cwHalf = depth / 2;
    // Counterweight tail disc.
    const cw = new THREE.Mesh(
      new THREE.CylinderGeometry(length * config.counterweightSizeFactor, length * config.counterweightSizeFactor, depth, 16),
      MATS.bluedHand
    );
    cw.rotateX(Math.PI / 2);
    cw.position.set(0, -tail * config.counterweightOffsetFactor, 0);
    if (namePrefix) cw.name = `${namePrefix}Counterweight`;
    g.add(cw);
  }

  const bossR = bossROverride ?? length * config.bossSizeFactor;
  if (bossHOverride !== null) bossH = bossHOverride;
  // The section's z facts (documented at the userData exports below) — read
  // here now, because a pipe is placed against them.
  const crown = rBase * (handAesthetics.fluteFactor ?? -0.3);
  const floorDrop = Math.max(rBase, cwHalf);
  const topRise = Math.max(rBase * 0.5 + Math.max(0, crown), cwHalf);
  let pipeFacts = null;
  if (pipe) {
    if (!(kind === 'hour' || kind === 'minute') || subdial)
      throw new Error(`makeHand: a TODO 120 pipe is a CENTRAL hand's mount (kind ${kind}${subdial ? ', sub-dial' : ''})`);
    const len = pipe.len ?? bossH;
    const zHi = pipe.hang === 'keel' ? -floorDrop : topRise;
    const zLo = zHi - len;
    const eyeBoreR = pipe.eyeBoreR ?? pipe.boreR;
    // The eye's outside: at least the pipe it caps, and at least §50's floor
    // across the flats over its own bore.
    const eyeOuterR = Math.max(pipe.outerR, (eyeBoreR * HAND_RING_FLATS + STOCK_MIN_U) / HAND_RING_FLATS);
    // A 'keel' collet sits wholly under the blade, so the eye steps down its
    // whole length to join it: the two rings read as one stepped collet.
    const eyeZLo = pipe.hang === 'keel' ? zLo : -floorDrop;
    const pipeMesh = new THREE.Mesh(ringExtrude(pipe.outerR, pipe.boreR, len, HAND_RING_SEG), MATS.bluedHand);
    pipeMesh.position.z = (zLo + zHi) / 2;
    const eyeMesh = new THREE.Mesh(ringExtrude(eyeOuterR, eyeBoreR, topRise - eyeZLo, HAND_RING_SEG), MATS.bluedHand);
    eyeMesh.position.z = (eyeZLo + topRise) / 2;
    if (namePrefix) { pipeMesh.name = `${namePrefix}Pipe`; eyeMesh.name = `${namePrefix}Eye`; }
    g.add(pipeMesh, eyeMesh);
    pipeFacts = { boreR: pipe.boreR, outerR: pipe.outerR, zLo, zHi, eyeBoreR, eyeOuterR, eyeZLo, eyeZHi: topRise, openR: eyeBoreR };
  } else {
    const boss = boreR > 0
      ? new THREE.Mesh(ringExtrude(bossR, boreR, bossH, 24), MATS.bluedHand) // bored collet (already axis-z)
      : (() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(bossR, bossR, bossH, 18), MATS.bluedHand); m.rotateX(Math.PI / 2); return m; })();
    if (namePrefix) boss.name = `${namePrefix}Boss`;
    g.add(boss);
  }

  g.userData.length = length;
  g.userData.kind = kind;
  // TODO 41 — the section's facts, exported for the placement site so a
  // standoff derived "off the hand's own section" reads the builder rather
  // than restating its arithmetic:
  //   floorDrop — deepest metal below the mounting plane, boss excluded:
  //     the bur rod's keel at rBase, and the second kind's counterweight
  //     disc at depth/2 (0.14 < 0.18 today, kept in the max so a depth
  //     change cannot silently take the governing role unannounced);
  //   topRise — tallest metal above the plane, boss excluded: the blade's
  //     corner plane at rBase/2 (a positive crown bows the flute above it
  //     by `crown`), and the same counterweight;
  //   bossR/bossH — the collet, deliberately NOT in either figure: CENTRED
  //     about the mounting plane, ±bossH/2, in BOTH branches (the unbored
  //     cylinder by CylinderGeometry's own convention, the bored collet
  //     because ringExtrude translates itself to ±thickness/2 — this line
  //     used to claim "extruded 0..bossH when bored", and §188's
  //     freed-headroom arithmetic inherited that error as "the collet
  //     stands 0.8 proud" when the metal stands 0.4; TODO 118's audit
  //     caught it against the mesh). Where the collet dips or stands is
  //     the placement site's question — over a bore, on a hub — not the
  //     open section's.
  g.userData.rBase = rBase;
  g.userData.halfW = halfWidth ?? planBase * (Math.sqrt(3) / 2);   // §158/§188 — the built half-width, for the placement site's asserts
  g.userData.floorDrop = floorDrop;
  g.userData.topRise = topRise;
  // TODO 120 — a piped hand has no boss: bossR/bossH then describe the mount
  // it does have (the eye's outside, the pipe's length), so no reader of the
  // old names is handed a fiction.
  g.userData.bossR = pipeFacts ? pipeFacts.eyeOuterR : bossR;
  g.userData.bossH = pipeFacts ? pipeFacts.zHi - pipeFacts.zLo : bossH;
  g.userData.pipe = pipeFacts;
  // TODO 120 — THE SECTIONS, hand-local (mounting plane at z 0): every member
  // as an annulus, rIn read at a bore's FLATS and rOut at a wall's VERTICES,
  // so two annuli whose radial gap is at least CLEAR_MARGIN are clear at
  // every relative rotation and may interleave in z. This is what a
  // placement site stacks against — never the vertices, which a run carries
  // only at its two ends (TODO 119 read the tail's end ring as the blade's
  // root while the one extrusion ran through the pivot).
  const bladeROut = Math.max(length + rBase, Math.hypot(g.userData.halfW, tail));
  g.userData.sections = pipeFacts ? [
    { name: 'pipe', rIn: pipeFacts.boreR * HAND_RING_FLATS, rOut: pipeFacts.outerR, zLo: pipeFacts.zLo, zHi: pipeFacts.zHi },
    { name: 'eye', rIn: pipeFacts.eyeBoreR * HAND_RING_FLATS, rOut: pipeFacts.eyeOuterR, zLo: pipeFacts.eyeZLo, zHi: topRise },
    { name: 'blade', rIn: pipeFacts.openR, rOut: bladeROut, zLo: -floorDrop, zHi: topRise },
  ] : [
    { name: 'boss', rIn: boreR > 0 ? boreR * HAND_RING_FLATS : 0, rOut: bossR, zLo: -bossH / 2, zHi: bossH / 2 },
    { name: 'blade', rIn: 0, rOut: bladeROut, zLo: -floorDrop, zHi: topRise },
  ];
  return g;
}

// §325 landing 7 — A TELESCOPING HAND, for a face whose hands' axis stands near one side of its outline. A round dial
// gives every bearing the same reach; an eccentric form gives the nearest side a fraction of the farthest (the free
// −140° outline: 14 u against 58 u), and a hand cut for the round face runs into the case there. The hand is two
// members:
//  · the ARM, an ordinary makeHand on its pipe, cut to the shortest reach (`length`);
//  · the SLIDER, a bare bur rod and tip riding ABOVE the arm, one CLEAR_MARGIN over its top face, its rear end square.
//    It is `ext + overlap` long: at full extension its rear end is still `overlap` back along the arm, and at rest
//    (`slide.y = 0`) its tip stands at the arm's. Its section is the arm's — both take the nominal hand's plan width
//    (`widthLength`) so the two read as one blade.
// The slider's position is the caller's: `g.userData.slide.group.position.y` is its offset from rest, 0 … `ext`, set
// each frame by the law that drives it (main.js SLIDE_HANDS: the cam). A hand that never slides is the arm and
// a slider laid over it. The z of the slider enters `sections`, so the placement site's stacking (coaxialLift) clears
// the extra layer on its own.
export function makeSlideHand({ length, kind, namePrefix, pipe, widthLength, ext, overlap }) {
  const arm = makeHand({ length, kind, namePrefix, pipe, widthLength });
  const sliderLen = ext + overlap;
  const slider = makeHand({ length: sliderLen, kind, namePrefix: `${namePrefix}Slide`, slider: true, widthLength, halfWidth: arm.userData.halfW });
  const z = arm.userData.topRise + CLEAR_MARGIN + slider.userData.floorDrop;
  const group = new THREE.Group();
  group.name = `${namePrefix}Slide`;
  group.add(slider);
  slider.position.set(0, length - sliderLen, z);   // at rest: the slider's tip on the arm's, its rear end sliderLen back
  arm.add(group);
  const sl = slider.userData;
  arm.userData.slide = { group, slider, ext, overlap, sliderLen, restY: length - sliderLen, z };
  arm.userData.sections = [...arm.userData.sections,
    { name: 'slider', rIn: 0, rOut: Math.max(length + ext + sl.rBase, sl.halfW), zLo: z - sl.floorDrop, zHi: z + sl.topRise }];
  return arm;
}

// §325 landing 8 — THE LAZY-TONGS MINUTE HAND (src/slide-cam.js is the reference this is folded from). The ARM is an ordinary
// makeHand cut to the shortest reach; above it, bottom to top, stand
//   · the BASE PLATE, fixed to the arm, two transverse slots for the base pins (it holds the lattice's foot);
//   · layer A (bars from +h to −h) and layer B (their mirrors), every pivot a pin through both, an eye at each end and each mid;
//   · layer C: the TIP PLATE (riveted on the last mid pin) and the BLADE, a bur rod running back from it.
// The first mid pivot's pin is carried up through layer C to the cam (makeSlideCam), which stands fixed above. Poses are set by
// `g.userData.tongs.pose(rot, bearing)`; every transform below is a rigid move of a rigid part. The tip is the LAST MID
// PIVOT, on the axis: the last cell's bars are half bars meeting at it, so the tip needs no closing rail pair (no bridge, no
// centring debt) and the lattice stays narrow.
// `camPin` ({ rMin, rMax, zLo }, §325 landing 17) turns the drive over: the first mid pivot's pin goes DOWN, through a slot in the
// arm as long as its travel, to a cam UNDER the hand (makeDialCam), and nothing stands above the lattice but the blade.
export function makeTongsHand({ geo, length, kind, namePrefix, pipe, widthLength, tipExt, camPin = null }) {
  const slotHalf = STOCK_MIN_U / 2 + PIVOT_BORE_CLEAR;                  // the pin's running fit, the cam groove's own half-width
  const arm = makeHand({ length, kind, namePrefix, pipe, widthLength,
    slot: camPin && { y0: camPin.rMin - slotHalf, y1: camPin.rMax + slotHalf, half: slotHalf } });
  const T = STOCK_MIN_U, top = arm.userData.topRise, { n, ell, yb } = geo;
  const PIN = STOCK_MIN_U / 2, EYE = PIN + PIVOT_BORE_CLEAR + STOCK_MIN_U, W = STOCK_MIN_U;
  const plateLo = top, plateHi = plateLo + T;                          // stands ON the arm's top face (the cannon nose ends flush with it: a seat any deeper would be inside the nose)
  const zA = plateHi + CLEAR_MARGIN, zB = zA + T + CLEAR_MARGIN, zC = zB + T + CLEAR_MARGIN;   // plane bottoms
  // the top: a cam above (walls T + roof T over layer B), or with the cam below only layer C, whose blade is the thicker member
  const zTop = zC + (camPin ? Math.max(T, arm.userData.floorDrop + arm.userData.topRise) : 2 * T);
  const matBar = MATS.bluedHand, matPin = MATS.steel;
  const g = new THREE.Group(); g.name = `${namePrefix}Tongs`;
  const slotPlate = (halfX, yc, halfY, h0, h1, z0, name) => {         // a plate with two transverse slots for pins at ±h0..±h1
    const sh = new THREE.Shape();
    sh.moveTo(-halfX, yc - halfY); sh.lineTo(halfX, yc - halfY); sh.lineTo(halfX, yc + halfY); sh.lineTo(-halfX, yc + halfY); sh.closePath();
    const p = PIN + PIVOT_BORE_CLEAR;
    for (const sg of [1, -1]) {
      const a = sg * (h0 - p), b = sg * (h1 + p), x0 = Math.min(a, b), x1 = Math.max(a, b), hole = new THREE.Path();
      hole.moveTo(x0, yc - p); hole.lineTo(x1, yc - p); hole.lineTo(x1, yc + p); hole.lineTo(x0, yc + p); hole.closePath();
      sh.holes.push(hole);
    }
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false }), matBar);
    m.position.z = z0; m.name = name; return m;
  };
  const hMin = geo.hMin, hMax = geo.hMax, halfX = hMax + PIN + PIVOT_BORE_CLEAR + W;
  g.add(slotPlate(halfX, yb, EYE + 0.3, hMin, hMax, plateLo, `${namePrefix}TongsBase`));
  // the bars: web + three eyes, built along local +y, centred on the mid pivot
  const eyeGeo = new THREE.CylinderGeometry(EYE, EYE, T, 20); eyeGeo.rotateX(Math.PI / 2);
  const webGeo = new THREE.BoxGeometry(W, 2 * ell, T);
  const bars = [];
  const halfWebGeo = new THREE.BoxGeometry(W, ell, T);
  for (let k = 0; k < n; k++) for (const fam of ['A', 'B']) {
    const half = k === n - 1;                                           // the last cell's bars stop at their crossing: the tip is a point on the axis
    const b = new THREE.Group(); b.name = `${namePrefix}Tongs${fam}${k}`;
    const web = new THREE.Mesh(half ? halfWebGeo : webGeo, matBar); web.name = `${namePrefix}TongsBar`;
    b.add(web);
    for (const y of (half ? [-ell / 2, ell / 2] : [-ell, 0, ell])) { const e = new THREE.Mesh(eyeGeo, matBar); e.position.y = y; e.name = `${namePrefix}TongsBar`; b.add(e); }
    b.position.z = (fam === 'A' ? zA : zB) + T / 2;
    g.add(b); bars.push({ fam, k, group: b });
  }
  // the pins: one at every rail pivot and every mid, through both bar layers; the first mid's rises to the cam's floor, and
  // the base pins go down through the base plate's slots; the far rail pins rise through the bridge
  const pinGeo = (z0, z1) => { const c = new THREE.CylinderGeometry(PIN, PIN, z1 - z0, 12); c.rotateX(Math.PI / 2); c.translate(0, 0, (z0 + z1) / 2); return c; };
  const pinMesh = (z0, z1, nm) => { const m = new THREE.Mesh(pinGeo(z0, z1), matPin); m.name = nm; g.add(m); return m; };
  const rail = [], mid = [];
  for (let k = 0; k < n; k++) {
    const lo = k === 0 ? plateLo : zA, hi = zB + T;
    rail.push([pinMesh(lo, hi, `${namePrefix}TongsPin`), pinMesh(lo, hi, `${namePrefix}TongsPin`)]);
  }
  for (let k = 0; k < n; k++) mid.push(pinMesh(k === 0 && camPin ? camPin.zLo : zA, k === n - 1 ? zC + T : k === 0 && !camPin ? zC + T - CLEAR_MARGIN : zB + T, `${namePrefix}TongsPin`));   // first mid rises to the cam (or, camPin, goes down to it); the LAST carries the tip plate
  // the tip bridge and the blade (layer C)
  const bridge = new THREE.Group(); bridge.name = `${namePrefix}TongsBridge`;
  { const tipPlate = new THREE.Mesh(eyeGeo.clone(), matBar); tipPlate.position.z = zC + T / 2; tipPlate.name = `${namePrefix}TongsTipPlate`; bridge.add(tipPlate); }   // one body with the last mid pin (riveted)
  const bladeLen = Math.max(4, geo.bladeLen ?? 6);
  const blade = makeHand({ length: bladeLen, kind, namePrefix: `${namePrefix}Blade`, slider: true, widthLength, halfWidth: arm.userData.halfW });
  blade.position.set(0, tipExt - bladeLen, zC + blade.userData.floorDrop);
  bridge.add(blade);
  g.add(bridge);
  arm.add(g);
  const sec = { name: 'tongs', rIn: 0, rOut: geo.yb + (2 * n - 1) * Math.sqrt(ell * ell - hMin * hMin) + tipExt + blade.userData.rBase, zLo: plateLo, zHi: zTop };
  // Under another hand (camPin) the hand above may hang its pipe INSIDE the lattice's inner reach, so the base plate and the
  // lattice are stacked as the two annuli they are: the plate from its near edge, the lattice from its nearest eye in any pose.
  arm.userData.sections = [...arm.userData.sections, ...(camPin ? [
    { ...sec, name: 'tongs base', rIn: yb - EYE - 0.3, rOut: Math.hypot(halfX, yb + EYE + 0.3), zHi: plateHi },
    { ...sec, rIn: Math.hypot(hMin, yb) - EYE, zLo: zA }] : [sec])];
  arm.userData.tongs = { geo, bars, rail, mid, bridge, zA, zB, zC, zTop, plateLo, tipExt, PIN, EYE, T,
    // place every rigid part for rail half-width h
    place(h) {
      const t = tongsAt({ n, ell, yb, h });
      for (const b of bars) {
        const br = t.bars.find((q) => q.fam === b.fam && q.k === b.k), dx = br.to[0] - br.from[0], dy = br.to[1] - br.from[1];
        b.group.position.x = (br.from[0] + br.to[0]) / 2; b.group.position.y = (br.from[1] + br.to[1]) / 2;   // a half bar's centre is not the crossing
        b.group.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
      }
      for (let k = 0; k < n; k++) { rail[k][0].position.set(t.rails[k][0][0], t.rails[k][0][1], 0); rail[k][1].position.set(t.rails[k][1][0], t.rails[k][1][1], 0); }
      for (let k = 0; k < n; k++) mid[k].position.set(t.mids[k][0], t.mids[k][1], 0);
      bridge.position.set(0, t.tip, 0);
      return t;
    } };
  arm.userData.tongs.place(geo.hMax);
  return arm;
}

// §325 landing 8 — THE FIXED CAM (see makeTongsHand): a closed groove whose centre is the polar curve r(θ) = `r[i]` at azimuth
// i·2π/N in the dial's frame, ridden by the first mid pin. Three parts, bottom to top: two walls (T) either side of the
// groove, and a roof (T) over it — the pin enters from below and never reaches the roof. A hub bored to the stud (pressed
// on: bore = the stud's radius) and three spokes carry the band; they stand INSIDE it, where nothing but the pin moves.
// Offsets are taken along the curve's normal at each vertex (no miter scaling: the groove is 0.21 off its centre).
export function makeSlideCam({ r, zLo, studR, namePrefix = 'slideCam', decimate = 3 }) {
  const { T, GH, WALL, N, band } = grooveBands(r, decimate);
  const g = new THREE.Group(); g.name = namePrefix;
  const mat = MATS.steel;
  g.add(band(-(GH + WALL), -GH, zLo, `${namePrefix}Band`, mat), band(GH, GH + WALL, zLo, `${namePrefix}Band`, mat),
    band(-(GH + WALL), GH + WALL, zLo + T, `${namePrefix}Roof`, mat));
  const hubR = studR + WALL + 0.5, hub = new THREE.Shape(); hub.absarc(0, 0, hubR, 0, Math.PI * 2, false);
  const bore = new THREE.Path(); bore.absarc(0, 0, studR, 0, Math.PI * 2, true); hub.holes.push(bore);
  const hubM = new THREE.Mesh(new THREE.ExtrudeGeometry(hub, { depth: 2 * T, bevelEnabled: false, curveSegments: 24 }), mat); hubM.position.z = zLo; hubM.name = `${namePrefix}Hub`;
  g.add(hubM);
  for (const deg of [90, 210, 330]) {
    const a = (deg * Math.PI) / 180, i = Math.round((deg / 360) * N) % N, len = r[i] - GH - WALL - hubR + 0.05;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(len, 2 * WALL, 2 * T), mat);
    sp.position.set(Math.cos(a) * (hubR - 0.05 + len / 2), Math.sin(a) * (hubR - 0.05 + len / 2), zLo + T); sp.rotation.z = a; sp.name = `${namePrefix}Spoke`;
    g.add(sp);
  }
  g.userData = { zLo, zHi: zLo + 2 * T, rMax: Math.max(...r) + GH + WALL, hubR };
  return g;
}

// The groove's metal, shared by the two cams: `band(dIn, dOut, z0, name, mat, depth)` extrudes the strip between two offsets of the
// groove's centre line.
function grooveBands(r, decimate) {
  const T = STOCK_MIN_U, PIN = STOCK_MIN_U / 2, GH = PIN + PIVOT_BORE_CLEAR, WALL = STOCK_MIN_U;
  const N = r.length, pts = [];
  for (let i = 0; i < N; i += decimate) { const a = (i / N) * 2 * Math.PI; pts.push([r[i] * Math.cos(a), r[i] * Math.sin(a)]); }
  const M = pts.length, offset = (d) => pts.map((p, i) => {
    const a = pts[(i + M - 1) % M], b = pts[(i + 1) % M], tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1;
    return [p[0] + (d * ty) / L, p[1] - (d * tx) / L];
  });
  // A normal offset LOOPS where the curve bends tighter than the offset (the cam's min-envelope has corners): the swallowtail is the
  // part of the offset closer than d to the curve, so it is cut away at its own crossing, which leaves the true offset curve.
  const segX = (p1, p2, p3, p4) => { const d1x = p2[0] - p1[0], d1y = p2[1] - p1[1], d2x = p4[0] - p3[0], d2y = p4[1] - p3[1], den = d1x * d2y - d1y * d2x;
    if (Math.abs(den) < 1e-14) return null; const u = ((p3[0] - p1[0]) * d2y - (p3[1] - p1[1]) * d2x) / den, v = ((p3[0] - p1[0]) * d1y - (p3[1] - p1[1]) * d1x) / den;
    return u > 0 && u < 1 && v > 0 && v < 1 ? [p1[0] + u * d1x, p1[1] + u * d1y] : null; };
  const untangle = (q0) => {
    let q = q0;
    for (let pass = 0; pass < 200; pass++) {
      const n = q.length; let hit = null;
      for (let i = 0; i < n && !hit; i++) for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;                               // neighbours across the seam
        const x = segX(q[i], q[(i + 1) % n], q[j], q[(j + 1) % n]); if (x) { hit = { i, j, x }; break; }
      }
      if (!hit) return q;
      const { i, j, x } = hit, inner = q.slice(i + 1, j + 1), outer = [...q.slice(0, i + 1), ...q.slice(j + 1)];
      q = inner.length < outer.length ? [...outer.slice(0, i + 1), x, ...outer.slice(i + 1)] : [x, ...inner];   // keep the longer side
    }
    throw new Error('makeSlideCam: an offset ring would not untangle');
  };
  const loop = (q) => { const sh = new THREE.Shape(); sh.moveTo(q[0][0], q[0][1]); for (let i = 1; i < q.length; i++) sh.lineTo(q[i][0], q[i][1]); sh.closePath(); return sh; };
  const band = (dIn, dOut, z0, name, mat, depth = T) => {
    const sh = loop(untangle(offset(dOut))), hole = new THREE.Path(), q = untangle(offset(dIn)).reverse();
    hole.moveTo(q[0][0], q[0][1]); for (let i = 1; i < q.length; i++) hole.lineTo(q[i][0], q[i][1]); hole.closePath(); sh.holes.push(hole);
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }), mat); m.position.z = z0; m.name = name; return m;
  };
  return { T, GH, WALL, N, band };
}

// §325 landing 17 — THE HOUR HAND'S CAM: the same groove opening UPWARD, standing on the dial instead of hanging from a stud, because
// no fixed stud can reach the hour layer (the cannon pinion's nose and the hour tube both turn between it and the hand). A closed
// ring: two walls and a floor under them, on feet planted in the dial's sheet, so it bridges the sub-dial wells as a bridge does and
// the dial itself stays uncut. `zTop` is the walls' top, `zFace` the dial's face, `feet` the azimuths (deg) the caller found on
// plain dial; `wallH` and the pin that enters it are the caller's one number (DIAL_CAM_WALL_H).
export const DIAL_CAM_WALL_H = 2 * STOCK_MIN_U;   // the pin runs CLEAR_MARGIN off the floor, so it engages 1.5x its own diameter
export const DIAL_CAM_FOOT_R = STOCK_MIN_U;       // a foot Ø two floors, inside the ring's own width
export function makeDialCam({ r, zTop, zFace, bury, feet, namePrefix = 'hourCam', decimate = 3 }) {
  const { T, GH, WALL, N, band } = grooveBands(r, decimate), mat = MATS.steel;
  const zWall = zTop - DIAL_CAM_WALL_H, zFloor = zWall - T;
  const g = new THREE.Group(); g.name = namePrefix;
  g.add(band(-(GH + WALL), -GH, zWall, `${namePrefix}Band`, mat, DIAL_CAM_WALL_H), band(GH, GH + WALL, zWall, `${namePrefix}Band`, mat, DIAL_CAM_WALL_H),
    band(-(GH + WALL), GH + WALL, zFloor, `${namePrefix}Floor`, mat));
  for (const deg of feet) {
    const a = (deg * Math.PI) / 180, R = r[((Math.round((deg / 360) * N) % N) + N) % N], z0 = zFace - bury;
    const f = new THREE.Mesh(new THREE.CylinderGeometry(DIAL_CAM_FOOT_R, DIAL_CAM_FOOT_R, zFloor - z0, 16), mat);
    f.rotation.x = Math.PI / 2; f.position.set(R * Math.cos(a), R * Math.sin(a), (zFloor + z0) / 2); f.name = `${namePrefix}Foot`;
    g.add(f);
  }
  g.userData = { zTop, zWall, zFloor, rMin: Math.min(...r) - GH - WALL, rMax: Math.max(...r) + GH + WALL, feet };
  return g;
}

// The tube's own metal — MODULE SCOPE and exported since §186, because the
// plate's rim NOTCHES are sized to clear the tube sleeves and must derive
// their half-width from the same expression tubeAt builds the sleeve with
// (one derivation, both sides — a copy of 0.3 in main.js would let the two
// drift). COLLAR_PROUD is the flange's radius over the bore and predates
// this; TUBE_WALL is derived FROM it by the constraint that a flange has to
// stand proud of the wall it flanges — 0.3 mm of wall under a 0.4 mm collar
// leaves 0.1 mm of shoulder, and 0.3 mm is ordinary tube stock for a
// Ø2.0 mm bore. Assert rather than assume: swap the two and the collar
// silently becomes a groove.
export const COLLAR_PROUD = 0.4 / UNIT_MM;
export const TUBE_WALL = 0.3 / UNIT_MM;
if (TUBE_WALL >= COLLAR_PROUD)
  console.warn(`case: tube wall ${(TUBE_WALL * UNIT_MM).toFixed(2)} mm is not under the collar's `
    + `${(COLLAR_PROUD * UNIT_MM).toFixed(2)} mm proud radius — the collar is no longer a flange`);

// TODO 275 — ONE LAW FOR CUTTING A BODY'S END ONTO AN OBLIQUE PLANE. The alarm
// pusher's line runs through the movement's centre (§170) and so meets a FORM
// case's wall obliquely (18.3° on ?case=rect, 38.3° on §308's arrangement), and
// everything that ends AT that wall — the flush bore's sleeve, its §202 liner,
// the button's seat — has to end ON the wall's tangent plane rather than square
// to the line, or it stands proud of the wall on one side and buries on the
// other. Every vertex of `geo` standing at `end` along `axis` ('x' | 'y' | 'z')
// moves along that axis by `slope` times its coordinate on `cross`; the end's
// cap normals turn with it (the side walls keep theirs). Slope 0 is the square
// end and returns the geometry untouched, so a radial line — the round case's
// — keeps its bytes. Built for ExtrudeGeometry and LatheGeometry rings, whose
// end vertices all stand at `end` to the position buffer's FLOAT32 precision
// (a relative 6e-8, so a tolerance of 1e-9 matched nothing on a 2.8 u sleeve);
// the next vertex along a ring's axis is a whole length away.
export function cutEndOnPlane(geo, axis, end, cross, slope) {
  if (slope === 0) return geo;
  const tol = 1e-6 * Math.max(1, Math.abs(end));
  const ia = 'xyz'.indexOf(axis), ic = 'xyz'.indexOf(cross);
  const P = geo.attributes.position, N = geo.attributes.normal;
  const nLen = Math.hypot(1, slope);
  for (let i = 0; i < P.count; i++) {
    const a = P.array[i * 3 + ia];
    if (Math.abs(a - end) > tol) continue;
    P.array[i * 3 + ia] = end + slope * P.array[i * 3 + ic];
    // a cap normal lies along ±axis; the plane a = end + slope·c has normal
    // (axis 1, cross −slope), with the cap's own sign
    if (N && Math.abs(Math.abs(N.array[i * 3 + ia]) - 1) < 1e-6) {
      const sg = Math.sign(N.array[i * 3 + ia]);
      N.array[i * 3 + ia] = sg / nLen;
      N.array[i * 3 + ic] = -sg * slope / nLen;
    }
  }
  P.needsUpdate = true;
  if (N) N.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------------------
// Backlog (watch case) — THE SOLID CASE. makeCase builds the housing as real
// closed metal, BACK-LOADING like the real construction: the movement enters
// from the back, the plate's rim drops into the back band's bore, its
// underside face rests on the case middle's LEDGE (§186), and the clamp
// screws thread into the band's own metal below it.
//
// Z CONVENTION, learned the hard way on the first cut of this builder: the
// DIAL side is −z (the Dial unit reaches −13.84; Z_DIAL = −7) and the back
// — the alarm barrel's side — is +z. The first cut assumed the reverse and
// put the caseback through the dial.
//
// Parts: the case middle (band + seat + bezel + back-wall flange, ONE lathe
// profile — the bore, plate seat, gasket groove, crystal seat, bezel lip
// and screw flange come off the same turning, which is how a real case
// middle is made), the screw-fixed EXHIBITION back (owner call over the
// screw-down: a flat plate on the back face, six screws into the flange,
// the window glazed from inside against the turned retaining lip; the
// plate's screw holes and the flange's threads are declared debt, same
// CSG-free family as the band's radial bores: the case unit is
// deliberately outside INTRA_TIER_SCOPE until that approach lands), the
// gasket cord half-seated in its back-face groove, the front crystal, the
// exhibition back crystal, lugs and spring bars, crown tubes and the flush
// alarm-pusher bore. Every face capped; each part its own named mesh so
// the unit labels and fingerprints like any other.
// dims — all measured/derived by the caller (main.js); nothing recomputed.
// ---------------------------------------------------------------------------
// §262 — THE CASE IS LATHED AS A POLYGON, and this is its one segment count.
// Every facet of the bore lies INSIDE the authored circle by up to
// R·(1 − cos(π/CASE_LATHE_SEG)) — 0.027 u at the back bore — so a part held
// one margin off R_BORE_BACK is held off the metal by less wherever its own
// vertex faces a facet's middle. The annulus the gong lives in reads this
// (main.js, R_ANNULUS_OUT) and holds itself to the inscribed circle instead;
// a sector lathe rounds its segments UP, so its facets are never coarser.
export const CASE_LATHE_SEG = 96;

// §280 — A SLAB WITH EVERY EDGE ROUNDED, built rather than bevelled.
// ExtrudeGeometry's bevel moves the cap's vertices AFTER earcut has
// triangulated the unbevelled shape, so wherever the bevel pulls an outline
// toward a hole the cap's triangles fold across the web — measured on the
// first cut of the §280 lug, whose tear-out web behind the pin is 0.43 mm:
// cap triangles stood 0.07 u inside the drilled hole, a self-overlapping mesh
// that the parity raycasts (CLAUDE.md's open-mesh trap) read as solid air.
// Here every layer of the rounded edge is the RING inset by the quarter
// round's own depth (holes grow by it), and each cap is triangulated from its
// OWN inset rings, so no triangle can fold. The authored rings stand at the
// slab's mid-thickness, so every extreme of the part is the shape's own.
// The geometry carries `parameters.shapes` (the authored shape and the
// sampling it was cut at) so the `outlines` gate reads it as it reads an
// extrude.
export function makeRoundedSlab(shape, { thickness, edgeR, curveSegments = 24, edgeSegs = 3 }) {
  const ringOf = (path) => {
    const q = path.getPoints(curveSegments).map((v) => [v.x, v.y]);
    if (q.length > 1 && Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) < 1e-9) q.pop();
    return q;
  };
  const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
  let outer = ringOf(shape);
  if (area(outer) < 0) outer.reverse();                     // outline CCW
  const holes = (shape.holes || []).map((h) => { const r = ringOf(h); if (area(r) > 0) r.reverse(); return r; }); // holes CW
  // Inset a ring by d toward the material: for a CCW outline that is the left
  // normal of each edge, for a CW hole the same rule grows the hole. Mitred at
  // each vertex so straight edges move by exactly d.
  const inset = (r, d) => r.map((p, i) => {
    const a = r[(i - 1 + r.length) % r.length], b = r[(i + 1) % r.length];
    const e1 = [p[0] - a[0], p[1] - a[1]], e2 = [b[0] - p[0], b[1] - p[1]];
    const l1 = Math.hypot(...e1), l2 = Math.hypot(...e2);
    const n1 = [-e1[1] / l1, e1[0] / l1], n2 = [-e2[1] / l2, e2[0] / l2];
    const m = [n1[0] + n2[0], n1[1] + n2[1]], ml = Math.hypot(...m);
    const cosH = ml / 2;                                      // cos of half the turn
    return [p[0] + (m[0] / ml) * d / cosH, p[1] + (m[1] / ml) * d / cosH];
  });
  // The layers: a quarter round each side, from the face (inset edgeR) to
  // where the side wall goes straight (inset 0).
  const T = thickness, rc = edgeR, layers = [];
  for (let j = 0; j <= edgeSegs; j++) {
    const th = (j / edgeSegs) * Math.PI / 2;
    layers.push({ w: -T / 2 + rc - rc * Math.cos(th), d: rc - rc * Math.sin(th) });
  }
  for (let j = edgeSegs; j >= 0; j--) {
    const th = (j / edgeSegs) * Math.PI / 2;
    layers.push({ w: T / 2 - rc + rc * Math.cos(th), d: rc - rc * Math.sin(th) });
  }
  const rings = [outer, ...holes];
  const pos = [], idx = [];
  const ringBase = [];                                      // [layer][ring] → first vertex index
  for (const L of layers) {
    const bases = [];
    for (const r of rings) {
      bases.push(pos.length / 3);
      for (const [x, y] of inset(r, L.d)) pos.push(x, y, L.w);
    }
    ringBase.push(bases);
  }
  // Side walls between consecutive layers. For the CCW outline the outward
  // face winds (i, i+1) on the lower layer up to the upper; the CW holes take
  // the same rule and face into the hole, which is outward from the metal.
  for (let k = 0; k + 1 < layers.length; k++) {
    rings.forEach((r, ri) => {
      const a0 = ringBase[k][ri], b0 = ringBase[k + 1][ri], n = r.length;
      for (let i = 0; i < n; i++) {
        const i1 = (i + 1) % n;
        idx.push(a0 + i, a0 + i1, b0 + i1, a0 + i, b0 + i1, b0 + i);
      }
    });
  }
  // The caps, each triangulated from its own inset rings.
  for (const [k, front] of [[0, true], [layers.length - 1, false]]) {
    const L = layers[k];
    const contour = inset(outer, L.d).map(([x, y]) => new THREE.Vector2(x, y));
    const hs = holes.map((h) => inset(h, L.d).map(([x, y]) => new THREE.Vector2(x, y)));
    const faces = THREE.ShapeUtils.triangulateShape(contour, hs);
    const map = [];
    rings.forEach((r, ri) => { for (let i = 0; i < r.length; i++) map.push(ringBase[k][ri] + i); });
    for (const f of faces) {
      // triangulateShape winds a CCW contour CCW, i.e. facing +w
      if (front) idx.push(map[f[0]], map[f[2]], map[f[1]]);
      else idx.push(map[f[0]], map[f[1]], map[f[2]]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.parameters = { shapes: shape, options: { curveSegments, depth: T, edgeR: rc } };
  {
    const p = geo.attributes.position, ix = geo.index;
    let v = 0;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let t = 0; t < ix.count; t += 3) {
      a.fromBufferAttribute(p, ix.getX(t)); b.fromBufferAttribute(p, ix.getX(t + 1)); c.fromBufferAttribute(p, ix.getX(t + 2));
      v += a.dot(b.clone().cross(c)) / 6;
    }
    if (!(v > 0)) console.warn(`makeRoundedSlab: wound inside-out (signed volume ${v.toFixed(3)} ≤ 0)`);
  }
  return geo;
}
export function makeCase({ dims, material = MATS.steel, crystalMaterial }) {
  const {
    UNIT_MM, R_IN, R_OUT, R_OUT_FRONT, R_BORE_BACK, R_CRYST, R_BEZEL_IN, R_G, R_PLATE,
    z0, zMidBack,
    zLedge, zStep, zBandFront, zCrystInner, zCrystOuter, zBezelOuter, bezelR, bezelRoundW, bezelLipR,
    rimBack, clampN, clampR, clampAz, clampEng, tubeClearR,
    skirtOD, skirtID, zSkirtBot, apertureR, glassEdgeR, rStep, zStepUnder, zStepTop,
    gasketD, gasketSeat, crystT, screwShaftD, screwHeadD, tubeD, pusherD,
    stemAz, alarmAz, pusherAz, stemZ, alarmZ, pusherZ, pusherOff,
    lugSpanInner, sectors: CASE_SECTORS,
  } = dims;
  const g = new THREE.Group();
  g.name = 'case';
  // A lathe is a SURFACE of revolution, so it is a SOLID only if its profile
  // closes in the r–z half-plane: either the last point returns to the first,
  // or both ends sit on the axis (r = 0), where the revolution closes itself.
  // Anything else leaves an open annulus where the contour should have shut.
  //
  // That is not a cosmetic defect. `meshClearance` guards its BVH near-zeros
  // with `sampledVerdict`, a PARITY RAYCAST — it counts crossings, so it
  // assumes a closed solid (CLAUDE.md's trap list; TODO 27 measured the same
  // failure on the chain's opened rivets). Through a missing face the count
  // goes odd and the body reads as solid everywhere behind it: the first cut
  // of this builder shipped `caseMiddle` and `caseBack` open, and `inspection`
  // duly called four pairs FORBIDDEN — the movement's setting wheel, three
  // extrusions, a torus and a box all "inside" a band whose bore they sit a
  // clear millimetre inside of.
  //
  // The guard is here, at the helper, rather than in the check: the check
  // stays generic, and the next lathe body cannot ship open in silence.
  // ---------------------------------------------------------------------
  // A SECTOR of a turning: the same profile, revolved through part of a turn
  // and CAPPED at both ends. This is what a body of revolution cannot do on
  // its own — every feature of a full lathe exists at every azimuth, so a
  // case band turned in one piece can have no hole in it. That is why the
  // band had no stem bores and why the plate seat was an unbroken ring
  // standing in the keyless works (TODO 90, TODO 91).
  //
  // Three.js gives the side surface via phiStart/phiLength. The caps are the
  // job: a partial revolution is OPEN where it starts and stops, and an open
  // body is read as solid behind the missing face by `meshClearance`'s parity
  // raycast — the exact defect this case has just been cleaned of. So each
  // sector carries the profile polygon, triangulated, at both ends.
  //
  // Azimuth convention, derived rather than guessed: LatheGeometry emits
  // x = r·sin φ, y = z_profile, z = r·cos φ, and the house rotateX(π/2) maps
  // (x, y, z) → (x, −z, y). So world X = r·sin φ, Y = −r·cos φ, and the world
  // azimuth is atan2(−cos φ, sin φ) = φ − π/2. A sector spanning world
  // [a0, a1] therefore starts at φ = a0 + π/2. Asserted below by measurement,
  // not trusted.
  // `capPolys` is how the end face is PAVED, and it defaults to the profile
  // itself. It exists because earcut will not reliably triangulate this
  // band's outline: measured, the whole 19-point profile came back as 15
  // triangles instead of 17 — it gave up on the seat step's notch, and the
  // cap shipped with a hole exactly the shape of that step. Rather than hope,
  // pave the face from pieces that are each simple. The band's own
  // decomposition is natural: WHOLE = RELIEVED ∪ the seat-step rectangle.
  // `facets` names the segment count outright, for a caller that cuts its
  // sectors ON the full turning's facet grid (§278 landing 3, the back
  // ring's wrench notches): the ceil below rounds a span of exactly 46
  // facets, computed in floats as 46.00000000000001, up to 47 and would move
  // every vertex of that sector off the grid the full lathe put them on.
  const sectorLathe = (pts, a0, a1, capPolys = null, segPerTurn = CASE_LATHE_SEG, facets = null) => {
    const span = a1 - a0;
    const seg = facets ?? Math.max(2, Math.ceil(segPerTurn * span / (Math.PI * 2)));
    const v2 = pts.map(([r, z]) => new THREE.Vector2(r, z));
    const side = new THREE.LatheGeometry(v2, seg, a0 + Math.PI / 2, span);
    side.rotateX(Math.PI / 2);
    // Each piece is a closed contour, so drop the duplicated last point —
    // ShapeUtils wants the polygon, not the loop.
    const pieces = (capPolys || [pts]).map((poly) => {
      const pv = poly.map(([r, z]) => new THREE.Vector2(r, z)).slice(0, -1);
      const tris = THREE.ShapeUtils.triangulateShape(pv, []);
      // A simple polygon of n vertices triangulates to exactly n − 2. Fewer
      // means earcut abandoned part of the outline and the face is holed —
      // the open-body defect arriving by a different road.
      if (tris.length !== pv.length - 2)
        console.warn(`makeCase: a sector cap piece triangulated to ${tris.length} triangles, not the `
          + `${pv.length - 2} its ${pv.length}-point outline requires — the face is holed`);
      return { pv, tris };
    });
    const capAt = (phi, flip) => {
      const s = Math.sin(phi), c = Math.cos(phi);
      const arr = [];
      for (const { pv, tris } of pieces) {
        for (const t of tris) {
          const ix = flip ? [t[2], t[1], t[0]] : t;
          for (const i of ix) {
            const p = pv[i];
            arr.push(p.x * s, -p.x * c, p.y);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      g.computeVertexNormals();
      return g;
    };
    // The two caps face opposite ways along the sweep, so one is wound
    // against the other; which one flips is settled by the volume assert at
    // the call site rather than by argument.
    return mergeGeos([side, capAt(a0 + Math.PI / 2, false), capAt(a1 + Math.PI / 2, true)]);
  };

  // Concatenate geometries into one body. No BufferGeometryUtils is vendored,
  // and the app stays dependency-free; §81's weldTree indexes whatever reaches
  // the scene, so emitting non-indexed here costs nothing.
  function mergeGeos(geos) {
    const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    let n = 0;
    for (const g of flat) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    let w = 0;
    for (const g of flat) {
      pos.set(g.attributes.position.array, w);
      if (g.attributes.normal) nor.set(g.attributes.normal.array, w);
      w += g.attributes.position.count * 3;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return out;
  }

  const lathe = (pts, seg = CASE_LATHE_SEG) => {
    const [rA, zA] = pts[0], [rB, zB] = pts[pts.length - 1];
    const closed = (Math.abs(rA - rB) < 1e-9 && Math.abs(zA - zB) < 1e-9)
      || (rA === 0 && rB === 0);
    if (!closed)
      console.warn(`makeCase: lathe profile is OPEN — ends (${rA.toFixed(3)}, ${zA.toFixed(3)}) and `
        + `(${rB.toFixed(3)}, ${zB.toFixed(3)}) neither coincide nor both sit on the axis (r = 0); `
        + `the parity raycast will read this body as solid behind the missing face`);
    const geo = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg);
    geo.rotateX(Math.PI / 2); // lathe axis Y → +Z, house convention
    // TODO 123 — ORIENTATION, not just closure. A profile that runs the
    // wrong way round builds every face inward, and FrontSide culling then
    // hides the whole body from outside: invisible metal that still
    // measures solid to every instrument, because BVH clearances and the
    // parity raycast are facing-agnostic. That is not hypothetical — the
    // §187 exhibition ring shipped wound inside-out and painted NOTHING
    // for its whole life until the owner noticed objects showing through
    // it; `meshIntegrity` had it in the "inverted" residue all along,
    // reported and ungated. The sector builder below has warned about its
    // own version of this since §186; the lathe gets the same tripwire.
    {
      const pos = geo.attributes.position, idx = geo.index;
      const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), vx = new THREE.Vector3();
      let v = 0; const nT = idx ? idx.count : pos.count;
      for (let t = 0; t < nT; t += 3) {
        va.fromBufferAttribute(pos, idx ? idx.getX(t) : t);
        vb.fromBufferAttribute(pos, idx ? idx.getX(t + 1) : t + 1);
        vc.fromBufferAttribute(pos, idx ? idx.getX(t + 2) : t + 2);
        v += va.dot(vx.crossVectors(vb, vc)) / 6;
      }
      if (v < 0)
        console.warn(`makeCase: lathe profile is wound INSIDE-OUT (signed volume ${v.toFixed(1)} < 0) — `
          + 'FrontSide culling will hide the whole body from outside; reverse the profile\'s point order');
    }
    return geo;
  };

  // Case middle (§186): a STEPPED midcase with the movement mounted on a
  // LEDGE. From the back: the wide back bore (R_BORE_BACK — the plate's rim
  // drops into it on a SEAT_FIT), down to the ledge at zLedge (the rim's
  // measured underside plane — the bearing face), then the front bore at
  // R_IN. Outside: the back band at R_OUT down to the midcase step at
  // zStep, then the front section at R_OUT_FRONT (today's derivation kept
  // whole — §189 inherits an untouched front), out through the bezel. One
  // closed profile, one turning — which is how a real stepped case middle
  // comes off the lathe. The old interrupted SEAT STEP (R_SH, TODO 91) is
  // deleted whole: nothing bears at plateR − 1 mm any more, the movement
  // hangs from its rim.
  //
  // Both walls are STAIRCASES now, so the profile pieces are composed from
  // two helpers that know where the corners are — a bore window may cut
  // either wall on either side of its corner, and the piece on each side
  // has to carry the corner it contains (the crown windows straddle zLedge;
  // every window is derived to sit above zStep by zStep's own derivation).
  const rBoreAt = (z) => (z > zLedge ? R_BORE_BACK : R_IN);
  const rOuterAt = (z) => (z > zStep ? R_OUT : R_OUT_FRONT);
  // Down the bore (+z → −z), the ledge corner included when crossed.
  const boreDown = (zHi, zLo) => {
    const pts = [[rBoreAt(zHi), zHi]];
    if (zHi > zLedge && zLo < zLedge) pts.push([R_BORE_BACK, zLedge], [R_IN, zLedge]);
    pts.push([rBoreAt(zLo), zLo]);
    return pts;
  };
  // Up the outer wall (−z → +z), the midcase step included when crossed.
  const outerUp = (zLo, zHi) => {
    const pts = [[rOuterAt(zLo), zLo]];
    if (zLo < zStep && zHi > zStep) pts.push([R_OUT_FRONT, zStep], [R_OUT, zStep]);
    pts.push([rOuterAt(zHi), zHi]);
    return pts;
  };
  // Concatenate runs into one polyline, dropping the duplicated join points —
  // a lathe tolerates a doubled vertex, earcut does not (a zero-length edge
  // is a self-touching outline, the exact defect the cap warn watches for).
  const joinRuns = (...runs) => {
    const out = [];
    for (const run of runs) {
      for (const p of run) {
        const last = out[out.length - 1];
        if (!last || Math.abs(last[0] - p[0]) > 1e-9 || Math.abs(last[1] - p[1]) > 1e-9) out.push(p);
      }
    }
    return out;
  };
  // §289 — THE ROUNDED BEZEL: both top edges are quarter rounds (radii derived in
  // CASE_DIMS), sampled as arcs from the face's tangent point round to the
  // wall's. The outer round ends on the band's flank at zBezelRound — the seat
  // plane, by its derivation — which is where the outer wall's run resumes.
  // The rounds are LATHED with the band, so the sectors and their caps carry
  // them for free; a cap stays a simple polygon because an arc only replaces
  // a convex corner.
  // §292: the outer round is a quarter ELLIPSE (reach bezelRoundW across the
  // top, height bezelR down to the seat plane; CASE_DIMS has why), so it
  // takes more segments than §289's circle did.
  const BEZEL_ARC_SEGS = 12, LIP_ARC_SEGS = 3;
  const quarter = (cr, cz, rx, rz, a0, a1, n) => {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * (i / n);
      pts.push([cr + rx * Math.cos(a), cz + rz * Math.sin(a)]);
    }
    return pts;
  };
  const zBezelRound = zBezelOuter + bezelR;
  const frontRun = [
    [R_IN, zBandFront],
    [R_CRYST, zCrystInner], [R_CRYST + 1 / UNIT_MM, zCrystInner],
    [R_BEZEL_IN + 0.3 / UNIT_MM, zCrystOuter],
    [R_BEZEL_IN, zCrystOuter],
    // the lip's edge: up the bore to the round, over it onto the face
    ...quarter(R_BEZEL_IN + bezelLipR, zBezelOuter + bezelLipR, bezelLipR, bezelLipR, Math.PI, 1.5 * Math.PI, LIP_ARC_SEGS),
    // the outer edge: off the face, over the round, down onto the flank
    ...quarter(R_OUT_FRONT - bezelRoundW, zBezelRound, bezelRoundW, bezelR, 1.5 * Math.PI, 2 * Math.PI, BEZEL_ARC_SEGS),
  ];
  // §292 — THE METAL THE ROUND LEAVES, measured rather than claimed: the
  // nearest the outer round comes to the crystal seat and the bore behind it
  // (frontRun's inner run, then the bore up to the midcase step), sampled
  // densely along the true ellipse. Under §50's floor it warns. It is
  // published on the group for the record.
  {
    const inner = [[R_IN, zStep], ...frontRun.slice(0, 5)];
    const segD = ([px, pz], [ax, az], [cx, cz]) => {
      const dx = cx - ax, dz = cz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(px - ax - t * dx, pz - az - t * dz);
    };
    let minWall = Infinity;
    for (const p of quarter(R_OUT_FRONT - bezelRoundW, zBezelRound, bezelRoundW, bezelR, 1.5 * Math.PI, 2 * Math.PI, 400))
      for (let i = 0; i + 1 < inner.length; i++) minWall = Math.min(minWall, segD(p, inner[i], inner[i + 1]));
    g.userData.bezelMinWall = minWall;
    if (!(minWall >= STOCK_MIN_U))
      console.warn(`makeCase §292: the bezel's round leaves ${minWall.toFixed(3)} u of metal over the crystal seat, under §50's floor ${STOCK_MIN_U.toFixed(3)}`);
  }
  // §187 — the back face keeps its gasket groove and loses everything else:
  // the flange is deleted WHOLE (measured, probe-187-casing-path: §186's
  // rim cannot pass its 44.86 bore on the way to the ledge — the case
  // §3+§186 shipped could not be assembled, invisible to every pose-based
  // instrument because assembly lives between poses), and its six screws
  // die with it. The groove FITS the flangeless annulus exactly — 0.7 mm of
  // groove plus two ~0.15 mm lands in the 1.0 mm band wall — which is what
  // lets the §3 face seal survive the flange it used to sit beside; the
  // threaded ring's seating face compresses the same cord the screwed
  // plate did. The threaded mouth the ring screws into is modeled smooth
  // and DECLARED — the same CSG debt family as §3's screw threads and the
  // band's radial bores.
  const backRun = [
    [R_OUT, zMidBack],
    [R_G + 0.35 / UNIT_MM, zMidBack],
    [R_G + 0.35 / UNIT_MM, zMidBack - gasketSeat / 2],
    [R_G - 0.35 / UNIT_MM, zMidBack - gasketSeat / 2],
    [R_G - 0.35 / UNIT_MM, zMidBack],
    [R_BORE_BACK, zMidBack],
  ];
  //  · WHOLE — the turning as it comes off the lathe, ledge and step
  //    included. The outline is a staircase plus the groove's one notch
  //    (which §186's caps already paved); the triangle-count warn in
  //    sectorLathe is the tripwire that holds the pave.
  //  · BORED — a whole sector split by z windows, metal above and below
  //    each hole, nothing across it. (The old RELIEVED kind is gone with
  //    the seat it relieved: the ledge's only interruptions are bores.)
  const PROFILE_WHOLE = joinRuns(
    boreDown(zMidBack, zBandFront), frontRun,
    outerUp(zBezelRound, zMidBack), backRun);
  // Every piece keeps the WHOLE profile's traversal direction — down the
  // bore, out through the front, up the outer wall, back along the top —
  // because the orientation is what decides which way the faces look, and a
  // sector that disagrees with its neighbours renders inside-out.
  //   A sector may carry MORE than one hole: the alarm crown's bore and the
  // alarm pusher's share azimuth with disjoint z windows, so the wall there
  // is metal in three bands, not two. n holes give n + 1 pieces — the front
  // run below the lowest, a spanning band between each adjacent pair, and
  // the back run above the highest — each composed through the corner-aware
  // helpers, so a piece straddling zLedge or zStep carries its jog.
  const boredProfiles = (wins) => {
    const lo = wins[0][0], hi = wins[wins.length - 1][1];
    if (!(lo > zBandFront && hi < zMidBack))
      console.warn(`makeCase: a bore window (z ${lo.toFixed(3)}..${hi.toFixed(3)}) reaches past the band's own `
        + `wall (${zBandFront.toFixed(3)}..${zMidBack.toFixed(3)}) — the pieces either side of it are degenerate`);
    const ps = [
      // below the lowest hole: inner wall down to the front, the bezel run,
      // up the outer wall to the cut, across it
      joinRuns(boreDown(lo, zBandFront), frontRun, outerUp(zBezelRound, lo), [[rBoreAt(lo), lo]]),
    ];
    // between two holes: inner wall down to the lower cut, across, up the
    // outer wall to the upper cut, across
    for (let i = 1; i < wins.length; i++)
      ps.push(joinRuns(boreDown(wins[i][0], wins[i - 1][1]),
        outerUp(wins[i - 1][1], wins[i][0]), [[rBoreAt(wins[i][0]), wins[i][0]]]));
    // above the highest: inner wall down to the cut, across it, up the outer
    // wall, and straight back across the (featureless, §187) back face
    ps.push(joinRuns(boreDown(zMidBack, hi), outerUp(hi, zMidBack),
      [[R_BORE_BACK, zMidBack]]));
    return ps;
  };
  const middleGeos = [];
  for (const s of CASE_SECTORS) {
    if (s.kind === 'bored') {
      for (const prof of boredProfiles(s.windows)) middleGeos.push(sectorLathe(prof, s.a0, s.a1));
    } else {
      middleGeos.push(sectorLathe(PROFILE_WHOLE, s.a0, s.a1));
    }
  }
  const middleGeo = mergeGeos(middleGeos);
  {
    const p = middleGeo.attributes.position.array;
    let v = 0;
    for (let t = 0; t < p.length; t += 9) {
      v += (p[t] * (p[t + 4] * p[t + 8] - p[t + 5] * p[t + 7])
          + p[t + 1] * (p[t + 5] * p[t + 6] - p[t + 3] * p[t + 8])
          + p[t + 2] * (p[t + 3] * p[t + 7] - p[t + 4] * p[t + 6])) / 6;
    }
    if (!(v > 0))
      console.warn(`makeCase: the sectored band is wound inside-out (signed volume ${v.toFixed(2)} ≤ 0) — `
        + 'FrontSide culling will hide it, and the caps are the likely side that flipped');
  }
  // §289 — THE MIRROR-POLISHED BEZEL: the bezel's metal is the part of this turning
  // in front of the seat plane zBandFront, and the brush shader (materials.js,
  // CASE_POLISH_ATTR) polishes exactly that. Each vertex carries (1, the
  // signed distance in front of the plane): the distance is LINEAR in
  // position, so a triangle that straddles the plane interpolates it exactly
  // and the polished/brushed line falls on the plane, not on whichever
  // vertex is nearest. A mesh without the attribute reads (0, 0) and is
  // never polished.
  {
    const p = middleGeo.attributes.position, n = p.count, a = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { a[2 * i] = 1; a[2 * i + 1] = zBandFront - p.getZ(i); }
    middleGeo.setAttribute(CASE_POLISH_ATTR, new THREE.BufferAttribute(a, 2));
  }
  const middle = new THREE.Mesh(middleGeo, material);
  middle.name = 'caseMiddle';
  const middleAsm = new THREE.Group();
  middleAsm.name = 'caseMiddleAssembly';
  middleAsm.add(middle);
  g.add(middleAsm);
  const backAsm = new THREE.Group();
  backAsm.name = 'caseBackAssembly';
  g.add(backAsm);
  const frontAsm = new THREE.Group();
  frontAsm.name = 'caseCrystalAssembly';
  g.add(frontAsm);

  // §187 — THE THREADED EXHIBITION RING (owner call, revisiting §3's
  // screws-over-thread call under changed costs: the flange the screws
  // threaded blocked §186's casing path outright, and no axial screw fits
  // the 1.0 mm flangeless annulus — thread + two pitch walls + gasket need
  // ~2.35 mm). A glazed ring whose skirt screws into the bore mouth: the
  // thread is modeled smooth and DECLARED, §3's own precedent for its
  // screw threads, and the skirt's outer face runs the bore at SEAT_FIT —
  // the same running fit everything entering this bore locates on. The
  // ring's face compresses the band-face gasket cord exactly as the
  // screwed plate did; preload now comes from the thread. "The back
  // unscrews out the back" is literally true again.
  const lipT = 0.6 / UNIT_MM;          // retaining-lip thickness (§3's stack, kept)
  const zCrystOut = z0 - lipT;         // back glass's edge-band outer face, lip-flush
  const zCrystIn = zCrystOut - crystT; // = the band's back-face plane: the outer pane's INNER face is flush with the case's own back face (§3's flush identity, restated for the ring)
  const SEAT_EMBED = 0.01 / UNIT_MM;   // press-contact idiom: exact-coplanar
  // faces z-fight, so a seated part sinks a sub-visible hundredth into
  // what carries it (the §186 clamp heads reuse this below).
  const zSeat = zMidBack - SEAT_EMBED;
  // TODO 123 — the profile runs the direction that faces the metal OUTWARD.
  // The first cut ran it the other way and the ring painted nothing: every
  // face culled, the movement visible straight through 2.4 mm of steel,
  // while the geometry measured solid to every instrument. Same points,
  // opposite travel; the signed-volume warn below holds it now.
  //
  // §278 landing 3 — THE WRENCH PURCHASE IS CUT INTO THE RING, not stood on
  // it. It was two raised key lugs (0.15 mm proud, 2 × 1 mm), and once §192
  // sank the glass step under the ring's face they were the case's back-most
  // metal, spending 0.140 mm of cased depth on a feature a real screw-back
  // carries as NOTCHES: slots cut into the ring's face at its rim, which the
  // case wrench's teeth drop into. Open at the rim, so the notch is the ring's
  // own turning with its face lowered across the notch's span — a SECTOR of
  // the lathe (the band's bored-sector idiom, §186), one closed body, no CSG
  // and no second mesh.
  //   · Depth = the keys' own 0.15 mm: the purchase they gave, inverted. The
  //     wrench's tooth bears on the notch's radial wall over the notch's whole
  //     radial run (1.5 mm) where it bore on the key's 1 mm end, so the
  //     bearing face is no smaller; and the ring left under the notch is the
  //     seating flange less the depth, held over §50's floor below.
  //   · Radial run: from the ring's rim in to the glazing channel's wall
  //     (skirtID) and no further — inboard of it is the LIP, the glass's
  //     retaining land (TODO 122), which a notch must not thin.
  //   · Width: the fewest whole facets of the CASE_LATHE_SEG turning whose
  //     chord at the notch's inner wall admits the wrench's tooth, taken as
  //     the key's own 2 mm length (the same wrench, inverted). Whole facets,
  //     on the full turning's grid, so every vertex of the ring stands where
  //     the one-piece lathe put it and only the notch's face moves.
  //   · Azimuths: the keys' own, 0 and π, each notch centred on a grid
  //     vertex (world azimuth k·2π/CASE_LATHE_SEG — LatheGeometry's φ = 0
  //     sits at world −π/2, a whole quarter of the grid).
  // The ring face (z0) is now the case's back-most metal: the notch is a
  // depth bought, not spent.
  const notchD = 0.15 / UNIT_MM;
  const zNotch = z0 - notchD;
  const notchRin = skirtID;
  const facetA = 2 * Math.PI / CASE_LATHE_SEG;
  let notchFacets = 1;
  while (2 * notchRin * Math.sin(notchFacets * facetA / 2) < 2 / UNIT_MM) notchFacets++;
  const notchLo = Math.floor(notchFacets / 2), notchHi = notchFacets - notchLo;
  const notchSection = (zNotch - zSeat);   // the seating flange left under the notch (the skirt below it is deeper still)
  if (!(notchSection >= STOCK_MIN_U))
    console.warn(`makeCase: the wrench notch leaves ${notchSection.toFixed(4)} u of ring under it, under §50's floor ${STOCK_MIN_U.toFixed(4)}`);
  if (!(zNotch > zCrystOut))
    console.warn(`makeCase: the wrench notch's floor ${zNotch.toFixed(4)} reaches the glazing lip's underside ${zCrystOut.toFixed(4)}`);
  const RING_WHOLE = [
    [apertureR, z0],                 // the lip's bore — the APERTURE, down its wall
    [apertureR, zCrystOut],          // out along the lip's underside
    [skirtID, zCrystOut],            // down the skirt's inner wall — the glazing channel's radial wall
    [skirtID, zSkirtBot],            // across the skirt's bottom
    [skirtOD, zSkirtBot],            // up the skirt's threaded outer face (smooth + declared)
    [skirtOD, zSeat],                // out along the seating face (over the gasket cord)
    [R_PLATE, zSeat], [R_PLATE, z0], // the ring's edge, up to the face
    [apertureR, z0],                 // in along the top face — close at the bore
  ];
  const RING_NOTCHED = [
    ...RING_WHOLE.slice(0, 7),       // the bore, lip, skirt and seating face, unchanged
    [R_PLATE, zNotch],               // the ring's edge, up only to the notch's floor
    [notchRin, zNotch],              // in along the floor
    [notchRin, z0],                  // up the notch's inner wall
    [apertureR, z0],                 // in along the face that stands — close at the bore
  ];
  const ringGeos = [];
  const SEG = CASE_LATHE_SEG, half = SEG / 2;
  for (const k0 of [0, half]) {      // the keys' two azimuths, 0 and π, on the grid
    const n0 = k0 - notchLo, n1 = k0 + notchHi, w1 = k0 + half - notchLo;
    ringGeos.push(sectorLathe(RING_NOTCHED, n0 * facetA, n1 * facetA, null, SEG, n1 - n0));
    ringGeos.push(sectorLathe(RING_WHOLE, n1 * facetA, w1 * facetA, null, SEG, w1 - n1));
  }
  const ringGeo = mergeGeos(ringGeos);
  {
    const p = ringGeo.attributes.position.array;
    let v = 0;
    for (let t = 0; t < p.length; t += 9) {
      v += (p[t] * (p[t + 4] * p[t + 8] - p[t + 5] * p[t + 7])
          + p[t + 1] * (p[t + 5] * p[t + 6] - p[t + 3] * p[t + 8])
          + p[t + 2] * (p[t + 3] * p[t + 7] - p[t + 4] * p[t + 6])) / 6;
    }
    if (!(v > 0))
      console.warn(`makeCase: the notched back ring is wound inside-out (signed volume ${v.toFixed(2)} ≤ 0)`);
  }
  const back = new THREE.Mesh(ringGeo, material);
  back.name = 'caseBack';
  backAsm.add(back);
  // THE STEPPED GLASS — one closed revolve (the metal ring is the annulus;
  // the glass is not). Both planes and the step radius arrive DERIVED from
  // the back envelope (CASE_DIMS): the outer pane hugs the striking tier
  // at the ring's own plane, the raised step stands one margin over the
  // alarm tower's declared envelope, and a constant-thickness shell
  // connects them — a box-stepped display glass. Glazed from inside: the
  // edge drops into the ring's channel onto its GASKET (TODO 122 — the
  // channel is cut for that member at the caller, see glassEdgeR) and is
  // pressed UNDER the lip, sinking SEAT_EMBED into it — the press-contact
  // idiom with the sign that presses. The first cut subtracted the embed
  // instead, which parked the pane a hundredth shy of the only face that
  // could retain it.
  const backCrystal = new THREE.Mesh(lathe([
    [0, zStepUnder],                       // axis, the raised pane's inner face
    [rStep, zStepUnder],                   // out to the step
    [rStep, zCrystIn],                     // down the step's inner wall
    [glassEdgeR, zCrystIn],                // out along the pane's inner face
    [glassEdgeR, zCrystOut + SEAT_EMBED],  // up the edge — INTO the lip's underside
    [rStep + crystT, zCrystOut + SEAT_EMBED], // in along the pane's outer face
    [rStep + crystT, zStepTop],            // up the step's outer wall
    [0, zStepTop],                         // in along the raised pane's top — closes on the axis
  ]), crystalMaterial);
  backCrystal.name = 'caseBackCrystal';
  backAsm.add(backCrystal);
  // TODO 122 — THE GLAZING'S RETENTION MEMBER. A located part is not a
  // fixed one: the pane above sits in an L-channel (wall + lip) that stops
  // it falling OUT and nothing else — measured before this member existed,
  // it touched nothing in any direction, and dial-up it would lie on the
  // movement. What fixes a real display crystal is its GASKET: a nylon
  // I-ring compressed between the glass's edge and the channel's wall, the
  // interference carrying the pane in every direction the lip does not.
  // Drawn at its compressed section (the channel is cut to exactly that at
  // the caller — glassEdgeR = skirtID − wall·0.8, the §3 face cord's own
  // stated squeeze), spanning the edge band's full height and sunk
  // SEAT_EMBED into glass, wall and lip alike, the press idiom on every
  // face it works against.
  // (Its bottom face sits one SEAT_EMBED below the pane's inner plane and
  // its top one further into the lip than the glass's — not features, the
  // same z-fight rule: two exactly-coplanar faces make every BVH query
  // over the pair warn about coplanar triangles, so no two faces here
  // share a plane.)
  const bcGasket = new THREE.Mesh(lathe([
    [glassEdgeR - SEAT_EMBED, zCrystIn - SEAT_EMBED],
    [skirtID + SEAT_EMBED, zCrystIn - SEAT_EMBED],
    [skirtID + SEAT_EMBED, zCrystOut + 2 * SEAT_EMBED],
    [glassEdgeR - SEAT_EMBED, zCrystOut + 2 * SEAT_EMBED],
    [glassEdgeR - SEAT_EMBED, zCrystIn - SEAT_EMBED],
  ]), MATS.dark);
  bcGasket.name = 'caseBackCrystalGasket';
  backAsm.add(bcGasket);
  // (The wrench purchase is the ring's two NOTCHES, cut in its turning above
  // — §278 landing 3. The raised keys it replaced were the back-most metal.)
  const headT = 0.4 / UNIT_MM;   // §186 clamp-screw head height (their block below reads it)
  // Gasket: the cord half-seated in the back-face groove, the ring's face
  // squeezing it to the stated 20% (the stack that makes the rating claim
  // honest — compression comes from the thread's preload now).
  const gasket = new THREE.Mesh(
    new THREE.TorusGeometry(R_G, gasketD / 2 * 0.8, 10, 96), MATS.dark);
  gasket.name = 'caseGasket';
  gasket.position.z = zMidBack;
  backAsm.add(gasket);

  // Crystal: flat mineral disc with relieved edge, seated on the ledge.
  // TODO 123 — reversed with the ring: the first order wound it inside-out
  // (signed volume −8603) and the front glass CULLED — no sheen, no
  // presence, a crystal the viewer was never actually looking through.
  const crystal = new THREE.Mesh(lathe([
    [0, zCrystOuter], [R_CRYST, zCrystOuter], [R_CRYST, zCrystInner], [0, zCrystInner],
  ]), crystalMaterial);
  crystal.name = 'caseCrystal';
  frontAsm.add(crystal);

  // Crown tubes (Ø2.0 mm) and the flush alarm-pusher bore (Ø1.2 mm), each AT
  // ITS STEM'S OWN Z (a tube at mid-band would sleeve nothing): from inside
  // the bore to 1.5 mm proud of the band, with a 0.5 mm collar. The band's
  // radial bores they pass through are the same CSG debt as the thread
  // grooves. The tube's own metal (TUBE_WALL under COLLAR_PROUD) is module
  // scope since §186 — the plate's rim notches derive from the same
  // expressions.
  // `flush` is the pusher's case, and it is the difference between a crown
  // TUBE and a pusher BORE — the two things this builder was making the same
  // way. A crown tube stands 1.5 mm proud and carries a collar, because a
  // crown has to be gripped clear of the band; a flush bore stops AT the band
  // and has neither, which is what "discreet" (the owner's word, layout.js)
  // means in metal. Built proud, its collar landed inside the §43 pusher head
  // — a 2 mm cap whose inner face is at R_OUT + 1 mm, exactly where the collar
  // began — so the two occupied the same 0.5 mm of the pusher's axis.
  // `off` is the opening's PERPENDICULAR offset from the case centre, and it
  // is the difference between an azimuth and a LINE. A crown is mounted on a
  // radius, so for both crown tubes off = 0 and the two are the same thing.
  // The alarm pusher is not: ALARM_PUSH_CHORD offsets its line from the
  // movement's centre precisely so the pawl has a moment arm, so it travels
  // along a line PARALLEL to the radius at `pusherAz` and 4.37 u (1.66 mm)
  // to one side of it. Told only the azimuth, this builder drilled the hole
  // on the radius and the pusher came out through solid band beside it —
  // visible as a bare ring with the head standing next to it, which is how
  // it was found.
  //
  // With an offset axis the tube no longer meets the wall at radius: it
  // crosses R at sqrt(R² − off²) along its own line, so the ends derive from
  // the offset rather than being read straight off R_IN/R_OUT.
  // §186 plumbing: `clearR` lets a caller name the plate metal THIS opening
  // must miss (a rim notch's floor for a crown, the full rim otherwise);
  // null keeps the global measured reach, which is today's behaviour.
  const tubeAt = (az, d, z, name, flush = false, off = 0, clearR = null) => {
    const r = d / 2;
    const alongAt = (R) => Math.sqrt(Math.max(0, R * R - off * off));
    const outboard = flush ? alongAt(R_OUT) : alongAt(R_OUT) + 1.5 / UNIT_MM;
    // The inboard end has to STOP SHORT OF THE MOVEMENT, and that wants
    // deriving rather than arriving at. It read `R_IN − 1 mm`, and since R_IN
    // is `plateR + CASE_CLEAR` with CASE_CLEAR = 1 mm, that expression IS
    // plateR: the tube ended exactly on the plate's rim, tangent, with 0.003 u
    // to spare — coincidence standing in for clearance. A radial tube gets
    // away with it because a cylinder meets a cylinder at one line; the moment
    // the pusher's tube moved onto its own offset line, its inner rim swung
    // 1.995 u across the axis (the offset less the tube's outer radius) and
    // went 0.16 u INTO the three-quarter plate.
    //
    // So: the rim's nearest point clears the plate by CLEAR_MARGIN. For a
    // radial tube the across-term is 0 and this reduces to the plate's rim
    // plus CLEAR_MARGIN.
    //
    // Against `tubeClearR`, the plate metal ON THIS OPENING'S LINE — not the
    // authored outline (the first version used plateR and stopped the tube
    // 0.193 INSIDE a plate whose extrude bevel swells past it — the rule was
    // right and the radius was a drawing; a tube has to miss metal), and
    // since §186 not the plate's global reach either: the rim reaches to
    // the band's own bore, but a crown's line runs through a NOTCH whose
    // floor is the working outline, and the pusher's line passes over the
    // rim in z. The caller derives the standoff from the notch floor's own
    // swell expression and verifies it against the measured mesh at
    // PLATE_RIM; `clearR` remains the per-opening override (§186 plumbing).
    const rimAcross = Math.max(0, Math.abs(off) - (r + TUBE_WALL));
    const clearOf = (clearR ?? tubeClearR) + CLEAR_MARGIN;
    const inboard = Math.sqrt(Math.max(0, clearOf * clearOf - rimAcross * rimAcross));
    const len = outboard - inboard;
    if (len <= 0)
      console.warn(`makeCase: ${name} has no length — its inboard standoff (${inboard.toFixed(3)}) `
        + `has passed its outboard end (${outboard.toFixed(3)}); the opening is off the band`);
    // The stems' own convention (windSpinner et al.): cylinder axis Y, the
    // pivot's z-rotation maps +Y outboard along the azimuth. No intermediate
    // holder — a rotated frame would throw the radial offsets into z.
    const pivot = new THREE.Group();
    pivot.rotation.z = az - Math.PI / 2;
    pivot.position.z = z;
    // ...and step the whole pivot sideways onto the opening's real line. The
    // rotation above already maps +Y outboard, so +X is the perpendicular.
    pivot.position.x = -Math.sin(az) * off;
    pivot.position.y = Math.cos(az) * off;
    // A CAPPED SLEEVE, not a bore surface. This was an open-ended cylinder at
    // the bore radius: a wall of no thickness, open at both ends — which is a
    // SURFACE, and `d` is the tube's BORE (layout.js), so the metal it stands
    // for was never modelled at all. The parity raycast reads an unclosed body
    // as solid behind it, so all three of these read as fouling the stems they
    // are supposed to sleeve. ringExtrude caps both ends by construction.
    const sleeve = new THREE.Mesh(ringExtrude(r + TUBE_WALL, r, len, 20), material);
    sleeve.geometry.rotateX(-Math.PI / 2);  // ringExtrude runs +Z; the stems run +Y
    // TODO 275 — a FLUSH bore ends on the band's TANGENT PLANE where its line
    // leaves the wall, not square to the line: the wall's normal there is the
    // exit point's radial, which in the pivot's frame (+Y outboard along the
    // line, +X its perpendicular, the line's foot at the origin) is
    // (−off, alongAt(R_OUT)) / R_OUT, so the end plane rises off/along per
    // unit of x. On a radial line (off = 0, the pusher's since §170) the slope
    // is 0 and the end stays square, bit for bit.
    if (flush) cutEndOnPlane(sleeve.geometry, 'y', len / 2, 'x', off / alongAt(R_OUT));
    sleeve.position.y = inboard + len / 2;
    sleeve.name = `${name}Sleeve`;
    pivot.add(sleeve);
    // Collar: the tube's outer flange, 0.5 mm tall, 0.4 mm proud radius —
    // BORED to the same r as the sleeve it flanges. It was a solid disc, so
    // the stem it exists to sleeve ran through its metal: a flange on a tube
    // is an annulus, and the bore does not stop because the wall got thicker.
    // A flush bore has no flange at all — there is nothing standing proud for
    // one to sit on.
    if (!flush) {
      const collar = new THREE.Mesh(ringExtrude(r + COLLAR_PROUD, r, 0.5 / UNIT_MM, 20), material);
      collar.geometry.rotateX(-Math.PI / 2);  // ringExtrude runs +Z; the stems run +Y
      collar.position.y = alongAt(R_OUT) + 1.25 / UNIT_MM;   // on the tube's own line, like the sleeve
      collar.name = `${name}Collar`;
      pivot.add(collar);
    }
    const grp = new THREE.Group();
    grp.add(pivot);
    grp.name = name;
    middleAsm.add(grp);
    return grp;
  };
  tubeAt(stemAz, tubeD, stemZ, 'caseCrownTube');
  if (alarmAz !== null) tubeAt(alarmAz, tubeD, alarmZ, 'caseAlarmTube');   // §325 landing 3: null on a movement built without the alarm
  // §187 — the pusher's sleeve lines the BAND'S OWN HOLE and nothing more:
  // its inboard end lands on the bore wall (pressed — SEAT_EMBED), not on
  // the plate-derived standoff the crowns keep. The §186 inheritance left
  // it hanging 6.7 u inboard of the bore at z 5..9.8 — sleeving nothing,
  // and measured (probe-187-casing-path) standing 2.52 mm across the rim's
  // casing path. The crowns' sleeves sit below the rim's back face, where
  // the notches negotiate them; the pusher's z-band is INSIDE the path.
  if (pusherAz !== null) tubeAt(pusherAz, pusherD, pusherZ, 'casePusherBore', true, pusherOff,
    R_BORE_BACK - SEAT_EMBED - CLEAR_MARGIN);  // flush, and OFF the radius — a bore, not a tube

  // §186 — THE CLAMP SCREWS: what actually fastens the movement. Heads bear
  // on the rim's measured back face (rimBack — the extrude's lid plane, the
  // same measurement the caller's head-overlap assert reads), shafts pass
  // through the rim's clearance bores (cut by the plate builder at
  // screw-through fit) and thread clampEng into the ledge's own metal below
  // zLedge. PROUD heads, deliberately: a flush counterbore does not fit
  // inside the rim (the seat circle would cross the outline — an invalid
  // shape under the `outlines` gate), and visible casing screws through an
  // exhibition back are the design feature. They live in middleAsm because
  // they clamp the movement TO THE MIDDLE — they stay put when the back
  // unscrews, exactly like the tubes — and the tapped holes they sit in are
  // the same declared CSG debt as every thread in this case (the Case unit
  // stays outside INTRA_TIER_SCOPE for exactly this family of joints).
  // Their stock is the caller's (main.js CASE_CLAMP_SHAFT_D/HEAD_D): Ø0.8 mm on the round no-alarm case since §325 landing 11.
  for (const a of clampAz) {
    const cx = Math.cos(a) * clampR, cy = Math.sin(a) * clampR;
    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(screwHeadD / 2, screwHeadD / 2, headT, 20), material);
    head.geometry.rotateX(Math.PI / 2);            // axis → Z
    // SEAT_EMBED: the head's underside sinks a hundredth into the rim's back
    // face — exact-coplanar contact faces z-fight (the exhibition back's own
    // idiom, two blocks up).
    head.position.set(cx, cy, rimBack - SEAT_EMBED + headT / 2);
    head.name = 'caseClampScrew';
    middleAsm.add(head);
    const shaftTop = rimBack, shaftBot = zLedge - clampEng;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(screwShaftD / 2, screwShaftD / 2, shaftTop - shaftBot, 12), material);
    shaft.geometry.rotateX(Math.PI / 2);
    shaft.position.set(cx, cy, (shaftTop + shaftBot) / 2);
    shaft.name = 'caseClampScrew';
    middleAsm.add(shaft);
  }
  if (clampAz.length !== clampN)
    console.warn(`makeCase: ${clampAz.length} clamp stations arrived for a declared tripod of ${clampN}`);

  // Lugs at 12 and 6, INTERIOR span per dims (the strap gap between the
  // pair's facing walls — the spec dimension). §280: each lug is ONE OUTLINE
  // from layout.js's caseLugPlan — sized by the strap load for the weakest
  // alloy the case is cut from (TODO 262), leaving the band level and turning
  // down toward the wrist in an S until its lowest metal is flush with the
  // back plane, welded to the band through two fillets, ended in a full
  // round, drilled for the bar's tip pin — a slab CASE_LUG_T across the strap with every edge rounded
  // (makeRoundedSlab: the authored outline at mid-thickness, so nothing grows
  // past the law, and caps that cannot fold across the pin's web). §190's radial
  // chain is kept: the bar stands CASE_BAR_REACH past the band wall, and the
  // tip derives from the bar.
  const lugPlans = [];
  for (const lugAz of [Math.PI / 2, -Math.PI / 2]) {
    const u = { x: Math.cos(lugAz), y: Math.sin(lugAz) };
    const perp = { x: -u.y, y: u.x };
    // The dims quantity is the INTERIOR gap; each lug's centre stands half
    // its own thickness outboard of the wall it presents to the strap, so
    // the centre-to-centre seat span derives here, beside the thickness it
    // adds.
    const lugCtrSpan = lugSpanInner + CASE_LUG_T;
    // Both lugs of a pair stand |off| from the pair axis, so one plan serves
    // both: the band falls away to the same chord depth on either side.
    const plan = caseLugPlan({ rOut: R_OUT, rBore: R_BORE_BACK, off: lugCtrSpan / 2,
      zWallLo: zStep, zWallHi: zMidBack, zBack: z0 });
    for (const w of plan.warn) console.warn(`makeCase §280 lug: ${w}`);
    lugPlans.push(plan);
    const shape = new THREE.Shape(plan.outline.map(([pu, pz]) => new THREE.Vector2(pu, pz)));
    const hole = new THREE.Path();
    hole.absarc(plan.hole.u, plan.hole.z, plan.hole.r, 0, 2 * Math.PI, true);
    shape.holes.push(hole);
    const rc = CASE_LUG_EDGE_R;
    // The lug's frame: the outline's u along the pair axis, its z the
    // world's, the extrusion across the strap — u × ẑ = −perp keeps the basis
    // right-handed, so the extrusion's outward faces stay outward.
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(u.x, u.y, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-perp.x, -perp.y, 0));
    for (const s of [-1, 1]) {
      const off = s * lugCtrSpan / 2;
      const geo = makeRoundedSlab(shape, { thickness: CASE_LUG_T, edgeR: rc });   // centred across its own thickness
      geo.applyMatrix4(basis);
      geo.translate(perp.x * off, perp.y * off, 0);
      const lug = new THREE.Mesh(geo, material);
      lug.name = 'caseLug';
      middleAsm.add(lug);
    }
    // The spring bar as it is made: a Ø1.5 TUBE between the facing walls and
    // a Ø0.8 tip PIN at each end, sprung inside it. The pin stands out into
    // the drilled lug as deep as the lug less its edge round (it stops short
    // of the outer face's round), and is guided in the tube's bore over the
    // same length, which is the travel it must retract by to clear the lug
    // when the bar is fitted. The bore is the pin plus CLEAR_MARGIN, the
    // repo's one clearance; the spring between the pins is not modelled.
    // Three parts, not one turned rod — read as one rod, `turning` judged a
    // Ø0.8 bar 21.7 mm long (L/D 27), a part nobody turns because nobody
    // makes it; a pin INSIDE a bore is read as the separate part it is.
    const bodyR = CASE_SPRING_BAR_D / 2, tipR = CASE_SPRING_BAR_TIP_D / 2;
    const boreR = tipR + CLEAR_MARGIN;
    const hl = lugSpanInner / 2, tl = CASE_LUG_T - rc;
    if (!(bodyR - boreR >= STOCK_MIN_U))
      console.warn(`makeCase §280: the spring bar's tube wall ${(bodyR - boreR).toFixed(4)} is under §50's ${STOCK_MIN_U.toFixed(4)}`);
    const dir = { x: perp.x, y: perp.y };           // the strap direction, the bar's axis
    const tubeGeo = new THREE.LatheGeometry([
      new THREE.Vector2(boreR, -hl), new THREE.Vector2(bodyR, -hl),
      new THREE.Vector2(bodyR, hl), new THREE.Vector2(boreR, hl), new THREE.Vector2(boreR, -hl)], 12);  // wound so the faces look out (signed volume > 0)
    const bar = new THREE.Mesh(tubeGeo, material);
    bar.geometry.rotateZ(-Math.PI / 2);   // axis → X
    bar.rotation.z = lugAz + Math.PI / 2; // X → the strap direction
    bar.position.set(u.x * plan.uBar, u.y * plan.uBar, plan.zB);
    bar.name = 'caseSpringBar';
    middleAsm.add(bar);
    for (const s of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(tipR, tipR, 2 * tl, 12), material);
      tip.geometry.rotateZ(-Math.PI / 2);
      tip.rotation.z = lugAz + Math.PI / 2;
      const c = hl;                                 // half in the lug, half guided in the tube
      tip.position.set(u.x * plan.uBar + dir.x * s * c, u.y * plan.uBar + dir.y * s * c, plan.zB);
      tip.name = 'caseSpringBarTip';
      middleAsm.add(tip);
    }
  }
  g.userData.lugPlans = lugPlans;

  // The §62 keep sweep enrolls any mesh whose box crosses the three-quarter
  // plate's z-band as "material the plate must carry". The case band
  // encloses the plate BY DESIGN — it is the world's fixture, not a load on
  // the plate — so its meshes opt out here, on the part, where the claim is
  // made, rather than in the check, which stays generic.
  g.traverse((o) => { if (o.isMesh) o.userData.casePart = true; });
  g.userData.r = R_OUT;
  g.userData.assemblies = { middle: middleAsm, back: backAsm, front: frontAsm };
  return g;
}
