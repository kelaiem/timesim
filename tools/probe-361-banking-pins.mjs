#!/usr/bin/env node
// §361 — THE BANKING PINS STOP THE FORK — ACCEPTANCE (exits 1 on any failure). Native, one boot, under a minute.
//
//   node --import ./tools/native/loader.mjs tools/probe-361-banking-pins.mjs ['k=v&…' spec]
//
// The question: do the two posts beside the pallet fork's lever really end its swing, at the angle the law banks it at,
// or do they only stand near it? `escapementHandoff` reads the touch at the banked poses in the battery; this turns the
// built fork PAST its law, which no pose does.
//   P1  banked on either side, the lever's flank is within HANDOFF_TRACK_TOL of that side's pin
//   P2  the stop is a stop: PAST degrees further out the lever is inside the pin, and PAST short of it is clear
//   P3  the lever bears on the pin along the whole upright flank, and the pin tops out under the balance
//   P4  each pin stands in its own hole in the plate and stops short of the dial face
//   P5  the pin's stiffness, give and stress re-derived from its section and the published arrival, inside their limits
//   P6  nothing but the lever comes within CLEAR_MARGIN of a pin over a whole swing of the balance
//   C   controls: a pin moved MOVE outward along the contact fails P1, moved MOVE inward fails P1 and P2's clear side
import * as THREE from '../vendor/three.module.js';
import { bootNative } from './native/host.mjs';

const query = process.argv[2] ?? '';
const { clock, warns } = await bootNative({ query });
const I = await import('../src/inspect.js');
const L = await import('../src/layout.js');
const { CLEAR_MARGIN, HANDOFF_TRACK_TOL, UNIT_MM, STEEL_E_PA, SPRING_SIGMA_Y_PA, TURN_LD_MAX } = L;
const D = Math.PI / 180, PAST = 0.2, MOVE = 0.1;
let bad = 0;
const say = (id, ok, text) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${text}`); };

const B = clock.bankingPins, N = clock.pinNotch, F = clock.plateFaces.base;
const pins = {}; let blank = null; const others = [];
clock.scene.traverse((o) => {
  if (!o.isMesh || o.userData?.schematic || !o.geometry?.attributes?.position) return;
  if (o.name === 'forkBankPinA') pins.A = o; else if (o.name === 'forkBankPinB') pins.B = o;
  else if (o.name === 'forkBlank') blank = o;
});
const fork = clock.labelEntries.find((e) => e.name === 'Pallet fork').obj;
for (const e of clock.labelEntries) if (e.name !== 'Banking pins') e.obj.traverse((o) => { if (o.isMesh && !o.userData?.schematic && o.geometry?.attributes?.position && o !== blank) others.push([e.name, o]); });
if (!pins.A || !pins.B || !blank) { console.log('FAIL  the build carries no banking pins or no fork blank'); process.exit(1); }

const base = { crownPullT: 0, leverEngage: 0, tension: 1, position: 'CU' };
const banked = (dir) => { clock.resetInputs(); clock.setPose({ ...base, tau: N.tauAt(dir * 2 * N.entryHalf, dir) }); clock.scene.updateMatrixWorld(true); };
const TOUCH = 1e-4;   // inspect.js' CONTACT_TOUCH: nearer than this the two are one metal
const gap = (a, b) => I.meshClearance(a, b);
const meets = (a, b) => gap(a, b) < TOUCH;
// the fork turned `deg` further OUT than the law has it, on the side it is banked on
const turned = (dir, pin, deg, f) => {
  const z0 = fork.rotation.z, out = Math.sign(z0 - rest);
  fork.rotation.z = z0 + out * deg * D; fork.updateMatrixWorld(true);
  const r = f(); fork.rotation.z = z0; fork.updateMatrixWorld(true); return r;
};
banked(1); const zp = fork.rotation.z; banked(-1); const zm = fork.rotation.z, rest = (zp + zm) / 2;
const sideOf = (dir) => { banked(dir); return gap(pins.A, blank) < gap(pins.B, blank) ? 'A' : 'B'; };
const side = { 1: sideOf(1), '-1': sideOf(-1) };
say('P0', side[1] !== side[-1] && Math.abs(Math.abs(zp - zm) / 2 - B.bankRad) < 1e-9, `the two banked poses rest on different pins (${side[1]}, ${side[-1]}), ±${(B.bankRad / D).toFixed(3)}° about the line of centres`);
const contact = (dir) => {
  banked(dir); const p = pins[side[dir]];
  return { at: gap(p, blank), past: turned(dir, p, PAST, () => meets(p, blank)), short: turned(dir, p, -PAST, () => gap(p, blank)) };
};
for (const dir of [1, -1]) {
  const c = contact(dir);
  say('P1', c.at <= HANDOFF_TRACK_TOL, `pin ${side[dir]}: the banked lever stands ${c.at.toFixed(5)} off it, need ≤ ${HANDOFF_TRACK_TOL}`);
  say('P2', c.past && c.short >= TOUCH, `pin ${side[dir]}: ${PAST}° past the banking the lever is ${c.past ? 'inside' : 'CLEAR OF'} the pin, ${PAST}° short it is ${c.short.toFixed(4)} clear`);
}
const box = (m) => new THREE.Box3().setFromObject(m);
const bb = box(blank), U = blank.parent.userData;
for (const id of ['A', 'B']) {
  const b = box(pins[id]);
  say('P3', Math.abs(b.max.z - (bb.max.z - U.blankBevel)) < 1e-5 && b.min.z < bb.min.z, `pin ${id} spans z ${b.min.z.toFixed(3)}..${b.max.z.toFixed(3)}, the lever's upright flank ends at ${(bb.max.z - U.blankBevel).toFixed(3)}`);
  say('P4', Math.abs(b.min.z - (F.back + CLEAR_MARGIN)) < 1e-5, `pin ${id} is seated ${(F.top - b.min.z).toFixed(3)} deep in a ${F.thickness} plate, ${(b.min.z - F.back).toFixed(3)} short of its dial face`);
}
{
  const slabs = []; clock.scene.traverse((o) => { if (o.name === 'backPlate' && o.geometry?.parameters?.shapes) slabs.push(o); });   // the slab and its lands share the name
  const shapes = slabs.flatMap((s) => [s.geometry.parameters.shapes].flat()), holes = shapes.flatMap((s) => s.holes.map((h) => h.getPoints(24)));
  for (const p of B.posts) {
    const hit = holes.filter((h) => { const cx = h.reduce((m, q) => m + q.x, 0) / h.length, cy = h.reduce((m, q) => m + q.y, 0) / h.length; return Math.hypot(cx - p.x, cy - p.y) < 0.02; });
    say('P4', hit.length === 1, `the plate is bored for the pin at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}): ${hit.length} hole there`);
  }
}
{
  const mm = UNIT_MM * 1e-3, r = B.r * mm, len = B.L * mm, E = B.arrival.fork_J + B.arrival.train_J + B.arrival.drive_J;
  const k = 3 * STEEL_E_PA * (Math.PI * Math.pow(r, 4) / 4) / Math.pow(len, 3);   // 3EI/L³
  const force = Math.sqrt(2 * E * k), give = force / k / mm, sigma = force * len * r / (Math.PI * Math.pow(r, 4) / 4);
  say('P5', Math.abs(k / B.k_N_per_m - 1) < 1e-9 && Math.abs(give / B.give_u - 1) < 1e-9 && Math.abs(sigma / B.sigma_Pa - 1) < 1e-9, `k ${k.toFixed(0)} N/m, give ${give.toFixed(4)}, stress ${(sigma / 1e6).toFixed(1)} MPa agree with the record`);
  say('P5', give <= HANDOFF_TRACK_TOL && sigma < SPRING_SIGMA_Y_PA, `the arrival (≤ ${(E * 1e9).toFixed(1)} nJ) bends a pin ${give.toFixed(4)} of ${HANDOFF_TRACK_TOL} and stresses it ${(sigma / 1e6).toFixed(1)} of ${SPRING_SIGMA_Y_PA / 1e6} MPa`);
  say('P5', (B.L + B.seatT) / (2 * B.r) <= TURN_LD_MAX, `L/D ${((B.L + B.seatT) / (2 * B.r)).toFixed(2)} of ${TURN_LD_MAX}`);
}
{
  let worst = { d: Infinity }; const M = 24;
  for (let i = 0; i < M; i++) {
    clock.resetInputs(); clock.setPose({ ...base, tau: (i / M) / L.F_BALANCE }); clock.scene.updateMatrixWorld(true);
    for (const id of ['A', 'B']) { const pb = box(pins[id]).expandByScalar(1); for (const [u, m] of others) { if (!pb.intersectsBox(box(m))) continue; const d = gap(pins[id], m); if (d < worst.d) worst = { d, u, m: m.name || m.geometry.type }; } }
  }
  say('P6', worst.d >= CLEAR_MARGIN - 1e-6, worst.d < Infinity ? `the nearest other metal over a swing is ${worst.u}/${worst.m}, ${worst.d.toFixed(4)} off, need ${CLEAR_MARGIN}` : 'no other metal comes within 1 of a pin over a swing');
}
for (const [what, sgn] of [['outward', 1], ['inward', -1]]) {
  const id = side[1], p = pins[id], post = B.posts[id === 'A' ? 0 : 1], keep = p.position.clone();
  p.position.x -= sgn * MOVE * Math.cos(post.face); p.position.y -= sgn * MOVE * Math.sin(post.face); p.updateMatrixWorld(true);
  const c = contact(1);
  const caught = sgn > 0 ? c.at > HANDOFF_TRACK_TOL && !c.past : c.short < TOUCH;
  say('C ', caught, `control, pin ${id} moved ${MOVE} ${what}: ${sgn > 0 ? `gap ${c.at.toFixed(4)}, and ${PAST}° past the banking ${c.past ? 'STILL reads a stop' : 'nothing stops the lever'}` : `the lever is ${c.short < TOUCH ? 'already in it' : 'STILL clear'} ${PAST}° short of the banking`}`);
  p.position.copy(keep); p.updateMatrixWorld(true);
}
say('B ', warns.length === 0 || query !== '', `${warns.length} boot warning(s)`);
console.log(bad ? `\n${bad} FAILED` : '\nall pass');
process.exit(bad ? 1 : 0);
