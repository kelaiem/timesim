// §359 — ARE THE ESCAPE COCK AND THE FORK COCK EACH ONE PIECE, AND CAN EITHER
// TURN? Each used to be five solids standing in one another (a pivot boss, a
// bar, a foot boss, a leg and a pad) held to the plate by one screw, which
// clamps a cock and does not stop it swinging about itself.
//
// HOW IT MEASURES, off a native boot's metal and never off the builder's record:
//  · ONE PIECE. The unit holds exactly one nickel body. Its triangles, joined
//    where they share a position, form ONE connected surface; every edge is
//    walked once each way (closed, nowhere inside out); its volume is positive.
//    An arm laid on a post is two surfaces, or an edge four triangles share.
//  · THE SINK. The screw's head stands wholly under the cock's top face and
//    bears on metal: a ray down beside the shank, under the head, meets the
//    sink's floor at the head's underside; and the sink keeps a stock floor of
//    rim round it.
//  · THE KEY. Two steady pins, each from the plate's back face up into a blind
//    hole in the foot, under a stock floor of roof, each a fit in the cock and in the base plate: the farthest a hole's
//    wall stands from its pin, read off both parts' own vertices, is zero to
//    float, so the turn they leave the cock is zero. The angle is reported.
//    Either pin alone, with the screw, already refuses a turn; two locate it.
//  · THE LOAD. The twist on the foot is the pivot's side force over the arm.
//    The escape arbor's upper-bound pivot load (the energy column's row) is
//    charged to both cocks: the fork's own is the pallet's share of the same
//    force, which that row already adds in. The pins' shear and bearing must
//    stand under yield, and the screw's clamp is not counted on.
//  · Every hole through the base plate at the foot keeps a stock floor of land
//    to the next.
// CONTROLS (fatal): the surface test must refuse the same body with one triangle
// taken out, and with a second closed body stood inside it; the key test must
// refuse the pins turned 0.5° about the screw.
//
//   node --import ./tools/native/loader.mjs tools/probe-359-one-piece-cocks.mjs ['spec query']
// Acceptance: exits non-zero on any failure.
import { bootNative } from './native/host.mjs';

const query = process.argv[2] ?? '';
const boot = await bootNative({ query });
const THREE = await import('../vendor/three.module.js');
const L = await import('../src/layout.js');
const C = boot.clock;
let failed = 0;
const check = (ok, what) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const f = (v, d = 3) => v.toFixed(d);

check(boot.warns.length === 0, `boot silent${boot.warns.length ? ': ' + boot.warns.join(' | ') : ''}`);
C.setPose({ tau: 0 });
C.scene.updateMatrixWorld(true);
const v = new THREE.Vector3();
const meshes = (obj) => { const out = []; obj.traverse((o) => { if (o.isMesh && !o.userData?.schematic) out.push(o); }); return out; };
const worldTris = (m) => {
  const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count, out = [];
  for (let i = 0; i < n; i++) out.push(v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld).toArray());
  return out;
};
// the surface as topology: vertices joined by position, edges counted by direction
function surface(tris) {
  const id = new Map(), at = tris.map((p) => { const k = p.map((c) => Math.round(c * 1e6)).join(); if (!id.has(k)) id.set(k, id.size); return id.get(k); });
  const root = [...id.values()], find = (a) => { while (root[a] !== a) a = root[a] = root[root[a]]; return a; };
  const edges = new Map(); let vol = 0;
  for (let i = 0; i < at.length; i += 3) {
    const [a, b, c] = [at[i], at[i + 1], at[i + 2]];
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { edges.set(`${p},${q}`, (edges.get(`${p},${q}`) ?? 0) + 1); root[find(p)] = find(q); }
    const [x, y, z] = [tris[i], tris[i + 1], tris[i + 2]];
    vol += (x[0] * (y[1] * z[2] - y[2] * z[1]) + x[1] * (y[2] * z[0] - y[0] * z[2]) + x[2] * (y[0] * z[1] - y[1] * z[0])) / 6;
  }
  let bad = 0;
  for (const [k, n] of edges) if (n !== 1 || edges.get(k.split(',').reverse().join()) !== 1) bad++;
  return { pieces: new Set(root.map((_, i) => find(i))).size, bad, vol };
}
const whole = (s) => s.pieces === 1 && s.bad === 0 && s.vol > 0;
// how far a hole's wall stands off a pin. The part's vertices near the pin's axis, ring by ring (one height each): the wall
// that holds the pin runs between two rings, so the second-closest ring is the wall's slack and the two heights its length.
// The plate's holes open out at both faces, and those wider rings are not the wall.
const holeAt = (pts, x, y, r) => {
  const rings = new Map();
  for (const p of pts) {
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < r + L.STOCK_MIN_U / 2) { const z = Math.round(p[2] * 1e4) / 1e4; rings.set(z, [...(rings.get(z) ?? []), Math.abs(d - r)]); }
  }
  const walls = [...rings].filter(([, q]) => q.length >= 12).map(([z, q]) => [Math.max(...q), z]).sort((a, b) => a[0] - b[0]);
  return walls.length < 2 ? { slack: Infinity, len: 0 } : { slack: walls[1][0], len: Math.abs(walls[0][1] - walls[1][1]) };
};
// the slab is the largest mesh of that name; its pocket floors and lands are the others
const plates = []; C.scene.traverse((o) => { if (o.isMesh && o.name === 'backPlate') plates.push(o); });
if (!plates.length) { console.log('FAIL no mesh named backPlate — nothing to read the pins\' holes in'); process.exit(1); }
const plateTris = plates.map(worldTris).reduce((a, b) => (b.length > a.length ? b : a));
const escapeLoad = C.equalisation.going.energy.pivots.strength.rows.find((r) => r.pivot === 'escape arbor').load_N;
const mm = L.UNIT_MM, m_u = mm / 1000;

for (const unit of ['Escape cock', 'Fork cock']) {
  console.log(`\n${unit}`);
  const own = meshes(C.labelEntries.find((e) => e.name === unit).obj);
  const named = (n) => own.filter((o) => o.name === n);
  const metal = own.filter((o) => !['bridgeJewel', 'steadyPin', 'screwHeads', 'screwSlots', 'screwShanks'].includes(o.name));
  check(metal.length === 1 && metal[0].name === 'cockBody', `one metal body (${metal.map((o) => o.name).join(', ')})`);
  const body = metal[0], tris = worldTris(body), s = surface(tris);
  check(whole(s), `the body is one closed surface: ${s.pieces} piece(s), ${s.bad} edge(s) not walked once each way, ${f(s.vol, 2)} u³`);
  check(!whole(surface(tris.slice(3))), 'control: the same body with a triangle out is refused');
  const c = tris.reduce((q, p) => q.map((a, i) => a + p[i] / tris.length), [0, 0, 0]);
  check(!whole(surface([...tris, ...tris.map((p) => p.map((a, i) => c[i] + (a - c[i]) * 0.1))])), 'control: a second body stood in it is refused');

  const box = (o) => new THREE.Box3().setFromObject(o), top = box(body).max.z;
  const head = box(named('screwHeads')[0]), hx = (head.min.x + head.max.x) / 2, hy = (head.min.y + head.max.y) / 2, headR = (head.max.x - head.min.x) / 2;
  check(head.max.z <= top + 1e-6, `the screw's head stands ${f(top - head.max.z)} under the face, none of it proud`);
  const shank = box(named('screwShanks')[0]), shankR = (shank.max.x - shank.min.x) / 2;
  body.material.side = THREE.DoubleSide;
  const seat = new THREE.Raycaster(new THREE.Vector3(hx + (shankR + headR) / 2, hy + 0.01, top + 1), new THREE.Vector3(0, 0, -1)).intersectObject(body)[0];
  check(seat && Math.abs(seat.point.z - head.min.z) < 1e-5, `it bears on the sink's floor (floor ${f(seat?.point.z ?? NaN)}, head's underside ${f(head.min.z)})`);
  // the rim: the slab's flank less the sink's wall, on the side away from the arm, read in the head's own band
  const pivot = unit === 'Fork cock' ? C.P.fork : C.P.escape;
  const Larm = Math.hypot(hx - pivot.x, hy - pivot.y), ux = (hx - pivot.x) / Larm, uy = (hy - pivot.y) / Larm;
  const hits = new THREE.Raycaster(new THREE.Vector3(hx + ux * 20, hy + uy * 20, head.min.z + 0.02), new THREE.Vector3(-ux, -uy, 0));
  const h = hits.intersectObject(body);
  check(h.length >= 2 && h[1].distance - h[0].distance >= L.STOCK_MIN_U - 0.01, `the sink keeps ${f((h[1]?.distance ?? NaN) - (h[0]?.distance ?? NaN))} of rim (stock floor ${f(L.STOCK_MIN_U)}, less the walls' facets)`);

  const pins = named('steadyPin').map((o) => { const b = box(o); return { x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2, r: (b.max.y - b.min.y) / 2, z0: b.min.z, z1: b.max.z }; });
  check(pins.length === 2, `${pins.length} steady pins`);
  const foot = tris.filter((p) => p[2] < L.BACK_PLATE_T + 1e-6);
  let held = Infinity;   // the shorter of the walls the pins bear on
  for (const p of pins) {
    const { slack: inCock, len: lCock } = holeAt(foot, p.x, p.y, p.r), { slack: inPlate, len: lPlate } = holeAt(plateTris, p.x, p.y, p.r);
    held = Math.min(held, lCock, lPlate);
    const rp = Math.hypot(p.x - hx, p.y - hy);
    const up = new THREE.Raycaster(new THREE.Vector3(p.x + 0.01, p.y + 0.02, 0.1), new THREE.Vector3(0, 0, 1)).intersectObject(body).map((q) => q.point.z);
    check(p.z0 <= -L.BACK_PLATE_T + 1e-6 && Math.abs(up[0] - p.z1) < 1e-5 && p.z1 >= L.BACK_PLATE_T - 1e-6 && up[1] - up[0] >= L.STOCK_MIN_U - 1e-5,
      `pin at (${f(p.x, 2)}, ${f(p.y, 2)}): through the plate from ${f(p.z0)} and into the foot to ${f(p.z1)}, as deep in one as in the other, under ${f(up[1] - up[0])} of roof`);
    check(inCock < 1e-3 && inPlate < 1e-3, `  a fit in both: walls within ${inCock.toExponential(1)} (cock) and ${inPlate.toExponential(1)} (plate) of it — ${f(((inCock + inPlate) / rp) * 180 / Math.PI, 4)}° of turn about the screw`);
    const a = 0.5 * Math.PI / 180, tx = hx + (p.x - hx) * Math.cos(a) - (p.y - hy) * Math.sin(a), ty = hy + (p.x - hx) * Math.sin(a) + (p.y - hy) * Math.cos(a);
    check(!(holeAt(plateTris, tx, ty, p.r).slack < 1e-3), '  control: turned 0.5° about the screw, the pin is refused');
    check(rp - p.r - shankR >= L.STOCK_MIN_U, `  ${f(rp - p.r - shankR)} of plate between it and the screw's thread`);
  }
  const rp = Math.hypot(pins[0].x - hx, pins[0].y - hy), F = escapeLoad * Larm / (2 * rp), d = 2 * pins[0].r * m_u;
  const shear = 4 * F / (Math.PI * d * d), bear = F / (d * held * m_u);
  check(shear < L.SPRING_TAU_Y_PA && bear < L.NICKEL_SILVER_SIGMA_Y_PA,
    `the twist, ${f(escapeLoad * Larm * mm * 1000, 1)} mN·mm, puts ${f(F * 1000, 2)} mN on each pin: shear ${f(shear / 1e6, 2)} MPa of ${f(L.SPRING_TAU_Y_PA / 1e6, 0)}, bearing over ${f(held, 2)} of wall ${f(bear / 1e6, 2)} of ${f(L.NICKEL_SILVER_SIGMA_Y_PA / 1e6, 0)}`);
}
console.log(failed ? `\nFAIL — ${failed} finding(s)` : '\nPASS');
process.exit(failed ? 1 : 0);
