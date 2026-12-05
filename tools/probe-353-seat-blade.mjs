#!/usr/bin/env node
// ACCEPTANCE — IS THE ALARM RELEASE SEAT'S PAD BLADE DRAWN AS THE SPRING ITS
// ARITHMETIC SAYS, AND IS IT LOCATED SO IT CANNOT SWIVEL? (§353)
//
// The owner took the blade for a leftover part: it was a straight box on one
// round stud. §353 cut it as a spring — a two-pin foot, an arm, a round nose
// over the pad — and draws it LOADED: clamped flat at the foot's front edge and
// pressed up at the pad by its solved force, so the arm takes the tip-loaded
// cantilever's curve w(s) = δ·s²(3Lw − s)/(2Lw³). This probe holds the picture
// to that arithmetic, reading the record the build publishes
// (`__clock.alarmSetHold`) and the blade's own vertices, never a copy:
//
//   B1  the drawn tip rise at the pad's centre is F/k, F the solved pad force
//       and k the blade's stiffness over its working length (float noise)
//   B2  every arm vertex lies on the cantilever's curve at that δ (float noise),
//       and every foot vertex (behind the clamp line) lies flat
//   B3  the pad meets the loaded blade: its top is the blade's underside at the
//       pad's centre, and its foot the disc's face less the seat's sink
//   B4  two fixings: the stud and the steady pin both pass through the foot,
//       ALARM_SEAT_STEADY_D apart, and the couple they answer the swivel with
//       is the published swivel torque over that spacing
//
// CONTROL — the curve check is fed the published force scaled by 1.01 and must
// FAIL by about 1% of δ; a check that passes that has measured nothing.
//
//   node --import ./tools/native/loader.mjs tools/probe-353-seat-blade.mjs
import { bootNative } from './native/host.mjs';
import { UNIT_MM } from '../src/layout.js';

const { clock: c, warns } = await bootNative({ query: '' });
const rec = c.alarmSetHold;
const meshes = {};
c.scene.traverse((o) => { if (o.isMesh && o.name) (meshes[o.name] ||= []).push(o); });
const one = (n) => { const m = meshes[n]; if (!m || m.length !== 1) throw new Error(`${n}: ${m ? m.length : 0} meshes`); return m[0]; };
const blade = one('alarmSeatBlade'), pad = one('alarmSeatPad'), stud = one('alarmSeatBladeStud'), steady = one('alarmSeatSteadyPin'), disc = one('alarmDiscBody');

const rows = [];
const row = (id, ok, got, need) => rows.push({ id, ok, got, need });
const TOL = 1e-9;

// the record's own numbers: the solved force over the stiffness is the tip's rise
const F_N = rec.padF_mN / 1000, k = rec.k_N_per_m, Lw = rec.bladeL_u;
const deltaOf = (F) => F / k / (UNIT_MM / 1000);   // N over N/m, in m, then in u
const bend = blade.userData.bend;
const curve = (x, delta) => {
  if (x <= bend.xClamp) return 0;
  if (x <= bend.L) { const s = x - bend.xClamp; return delta * s * s * (3 * Lw - s) / (2 * Math.pow(Lw, 3)); }
  return delta * (1 + 3 * (x - bend.L) / (2 * Lw));
};
row('B1 working length is the record\'s', Math.abs(bend.Lw - Lw) <= TOL, bend.Lw, Lw);
row('B1 drawn δ = F/k', Math.abs(bend.preload_u - deltaOf(F_N)) <= TOL * Math.max(1, deltaOf(F_N)), bend.preload_u.toFixed(9), deltaOf(F_N).toFixed(9));

// the blade's vertices in its own frame: z is 0 (underside) or the stock (top), plus the bend
const pos = blade.geometry.attributes.position;
const T = Math.max(...Array.from({ length: pos.count }, (_, i) => pos.getZ(i) - curve(pos.getX(i), deltaOf(F_N))));
const curveErr = (delta) => {
  let worst = 0, arm = 0, foot = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), w = curve(x, delta);
    const r = Math.min(Math.abs(z - w), Math.abs(z - T - w));
    worst = Math.max(worst, r);
    if (x > bend.xClamp) arm++; else foot++;
  }
  return { worst, arm, foot };
};
const live = curveErr(deltaOf(F_N));
// the vertices are float32: the noise floor is a few ulps of the largest coordinate the blade carries
let span = 0; for (let i = 0; i < pos.count; i++) span = Math.max(span, Math.abs(pos.getX(i)), Math.abs(pos.getY(i)), Math.abs(pos.getZ(i)));
const TOL32 = 8 * Math.pow(2, -23) * span;
row('B2 every vertex on the cantilever curve (or flat in the foot), to float32 noise', live.worst <= TOL32, live.worst.toExponential(2), `≤ ${TOL32.toExponential(2)}`);
row('B2 the curve was tested: vertices both sides of the clamp line', live.arm > 50 && live.foot > 20, `${live.arm} arm, ${live.foot} foot`, '> 50, > 20');
const ctl = curveErr(deltaOf(F_N * 1.01));
row('B2 CONTROL: the force ×1.01 is refused', ctl.worst > 0.5 * 0.01 * deltaOf(F_N), ctl.worst.toExponential(3), `> ${(0.5 * 0.01 * deltaOf(F_N)).toExponential(3)}`);

// the pad: its top on the blade's loaded underside at its centre, its foot sunk into the disc
c.scene.updateMatrixWorld(true);
const seat = blade.parent;
const inSeat = (o) => { const v = o.position.clone(); let p = o.parent; const m = o.matrix.clone(); while (p && p !== seat) { m.premultiply(p.matrix); p = p.parent; } return v.setFromMatrixPosition(m); };
const pg = pad.geometry.parameters, pp = inSeat(pad);
const padTop = pp.z + pg.height / 2, padBot = pp.z - pg.height / 2;
const bladeAtPad = blade.position.z + curve(bend.L, bend.preload_u);
row('B3 the pad\'s top is the loaded blade\'s underside', Math.abs(padTop - bladeAtPad) <= TOL, padTop.toFixed(9), bladeAtPad.toFixed(9));
// the disc's face the pad bears on, in the seat's frame: a ray from the pad's
// top straight down the seat's axis, its first hit on the disc (a flat face has
// vertices only at its edges, so the vertices cannot say where it is)
let discTop = -Infinity;
{ const THREE = await import('../vendor/three.module.js');
  const o = seat.localToWorld(new THREE.Vector3(pp.x, pp.y, padTop + 1));
  const d = seat.localToWorld(new THREE.Vector3(pp.x, pp.y, padTop)).sub(o).normalize();
  const hit = new THREE.Raycaster(o, d).intersectObject(disc, false)[0];
  if (hit) discTop = seat.worldToLocal(hit.point.clone()).z; }
row('B3 the pad sinks into the disc\'s face (the seated-contact convention)', padBot < discTop && discTop - padBot < 0.05, padBot.toFixed(4), `< ${discTop.toFixed(4)}`);

// two fixings through the foot, and the couple
const ps = inSeat(stud), pq = inSeat(steady);
const D = Math.hypot(ps.x - pq.x, ps.y - pq.y);
row('B4 stud and steady pin stand the published spacing apart', Math.abs(D - rec.steadyD_u) <= 1e-9, D.toFixed(9), rec.steadyD_u.toFixed(9));
const local = (p) => blade.worldToLocal(seat.localToWorld(p.clone()));
const ls = local(ps), lq = local(pq);
row('B4 both pins on the foot\'s pin line (behind the clamp line)', Math.abs(ls.x) <= 1e-9 && Math.abs(lq.x) <= 1e-9 && bend.xClamp > 0, `${ls.x.toExponential(1)}, ${lq.x.toExponential(1)}`, '0, 0');
const couple = rec.swivelTq_Nmm / (rec.steadyD_u * UNIT_MM) * 1000;
row('B4 the steady pin\'s force is the swivel over the spacing', Math.abs(couple - rec.steadyF_mN) <= 1e-9 * couple, rec.steadyF_mN.toFixed(4), couple.toFixed(4));
row('boot is silent', warns.length === 0, warns.length, 0);

for (const r of rows) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.id}: ${r.got} (need ${r.need})`);
console.log(`\npad ${rec.padF_mN.toFixed(3)} mN, k ${k.toFixed(2)} N/m, working length ${Lw.toFixed(4)} u, δ ${deltaOf(F_N).toFixed(4)} u; swivel ${rec.swivelTq_Nmm.toExponential(3)} N·mm on a ${rec.swivelArm_u.toFixed(3)} u arm → ${rec.steadyF_mN.toFixed(2)} mN a pin`);
const bad = rows.filter((r) => !r.ok).length;
console.log(bad ? `${bad} FAILING` : `${rows.length} rows, 0 failing`);
process.exit(bad ? 1 : 0);
