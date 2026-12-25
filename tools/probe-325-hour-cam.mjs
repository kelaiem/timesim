// §325 landing 17 — holds the HOUR hand's lazy-tongs and the cam it rides (?hands=slide, no alarm), measured on the BUILT scene.
// ACCEPTANCE: exits non-zero on a failed gate. Every gate that could read clean by measuring nothing has a control that must fail.
//   node --import ./tools/native/loader.mjs tools/probe-325-hour-cam.mjs ['hands=slide&case=fitted&alarm=0']
// (one native boot, under a minute; run it on case=free and case=rect too: each face cuts its own cam)
// The hour hand's cam is a grooved ring on feet planted in the dial, under the hand; the first mid pivot's pin comes down to it
// through a slot in the arm (geometry.js makeDialCam, makeTongsHand's camPin; main.js HOUR_TONGS). What this holds, over 12 hours:
//   the law     the tip on the round face's fraction of the track, never past it, on a grid 8x finer than the cam's samples;
//   the ride    the pin inside its groove, touching neither wall, off the floor by the margin, and engaged by more than its own Ø;
//   the room    everything else on the hour hand clear of the ring, the sub-dial hands under it, and the minute hand, its nose and
//               its cam over it, by the one margin;
//   the seat    every foot on plain dial and planted in the sheet without coming through it, the axis inside the feet;
//   the alarm   with the alarm built there is no ring and the hour hand is the slider (a second boot, only with --alarm).
import { bootNative } from './native/host.mjs';
import * as THREE from '../vendor/three.module.js';

const ALARM = process.argv.includes('--alarm');
const QUERY = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? (ALARM ? 'hands=slide&case=fitted' : 'hands=slide&case=fitted&alarm=0');
const { clock, warns } = await bootNative({ query: QUERY });
// imported AFTER the boot: layout.js reads the spec off the address as it loads, so a static import would build the default watch
const { meshClearance } = await import('../src/inspect.js'), SC = await import('../src/slide-cam.js');
const { CLEAR_MARGIN, STOCK_MIN_U, PIVOT_BORE_CLEAR, DIAL_T } = await import('../src/layout.js');
let fails = 0;
const gate = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`); if (!ok) fails++; };
const done = () => { console.log(fails ? `\n${fails} FAILED` : '\nall gates pass'); process.exit(fails ? 1 : 0); };

const S = clock.scene, T = clock.dialTrack, by = new Map(), meshes = [];
S.traverse((o) => { if (o.isMesh && !o.userData.schematic) { meshes.push(o); if (o.name) by.set(o.name, [...(by.get(o.name) ?? []), o]); } });
const up = (m, f) => { for (let q = m; q; q = q.parent) if (f(q)) return q; return null; };
const hand = up((by.get('hourPipe') ?? [])[0], (q) => q.userData?.kind === 'hour');
console.log(`?${QUERY}: ${warns.length} boot warning(s)`);
if (ALARM) {
  gate('with the alarm built the dial carries no hour cam', !by.has('hourCamBand') && !hand.userData.tongs);
  gate('and the hour hand is the slider, its declared debt', !!hand.userData.slide);
  done();
}
gate('the build boots silent', warns.length === 0, warns.join(' | ').slice(0, 300));
if (!hand?.userData.tongs || !by.has('hourCamBand')) { gate('the hour hand is a tongs on a cam', false); done(); }

const t = hand.userData.tongs, cam = up(by.get('hourCamBand')[0], (q) => q.userData?.feet), pin = t.mid[0], v = new THREE.Vector3();
const minute = up(by.get('minutePipe')[0], (q) => q.userData?.tongs), hourMeshes = []; hand.traverse((m) => { if (m.isMesh && !m.userData.schematic) hourMeshes.push(m); });
const camMeshes = cam.children, minuteSide = [...by.get('cannonNose')]; minute.traverse((m) => { if (m.isMesh && !m.userData.schematic) minuteSide.push(m); });
const subHands = meshes.filter((m) => /^(smallSeconds|reserve)(Body|Tip|Counterweight|Boss)$/.test(m.name));
gate('the scene has every part this measures', camMeshes.length === 7 && subHands.length >= 6 && minuteSide.length > 20, `${camMeshes.length} cam, ${subHands.length} sub-dial hand, ${minuteSide.length} minute-side meshes`);
console.log(`tongs: ${t.geo.n} cells, bars ${(2 * t.geo.ell).toFixed(2)}, rail half-width ${t.geo.hMin.toFixed(2)}..${t.geo.hMax.toFixed(2)}; groove ring ${cam.userData.rMin.toFixed(2)}..${cam.userData.rMax.toFixed(2)}; feet at ${cam.userData.feet.join(', ')} deg`);

// THE LAW AND THE LATTICE, on the posed scene. The hand's bearing is read off its own matrix, in the dial's frame.
const dialFrame = cam.parent, inv = new THREE.Matrix4(), local = (o) => v.setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv);
const POSES = 144, STEP = 12 * 3600 / POSES;
let minR = Infinity, maxR = -Infinity, past = -Infinity, ratioLo = Infinity, ratioHi = -Infinity, close = 0, minSp = Infinity;
let groove = Infinity, shifted = -Infinity, slot = Infinity, room = Infinity, roomAt = '', over = Infinity, overAt = '', sub = Infinity;
const least = (as, bs, cur, set) => { for (const a of as) for (const b of bs) { const d = meshClearance(a, b, cur); if (d < cur) { cur = d; set?.(`${a.name} / ${b.name}`); } } return cur; };
const rest = hourMeshes.filter((m) => m !== pin), arm = by.get('hourBody'), bands = by.get('hourCamBand');
for (let k = 0; k < POSES; k++) {
  clock.setPose({ tau: k * STEP }); S.updateMatrixWorld(true); inv.copy(dialFrame.matrixWorld).invert();
  const p = local(t.bridge).clone(), R = Math.hypot(p.x, p.y) + t.tipExt, az = Math.atan2(p.y, p.x), rail = T.mid.exit(az);
  minR = Math.min(minR, R); maxR = Math.max(maxR, R); past = Math.max(past, R - rail); ratioLo = Math.min(ratioLo, R / rail); ratioHi = Math.max(ratioHi, R / rail);
  const pts = [...t.rail.flat(), ...t.mid].map((o) => [o.position.x, o.position.y]);
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) minSp = Math.min(minSp, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]));
  for (const b of t.bars) { const half = b.k === t.geo.n - 1, a = b.group.rotation.z, L = t.geo.ell * (half ? 0.5 : 1), x = b.group.position.x + Math.sin(a) * L, y = b.group.position.y - Math.cos(a) * L;
    close = Math.max(close, Math.min(...t.rail[b.k].map((o) => Math.hypot(o.position.x - x, o.position.y - y)))); }   // each bar's root eye is ON a rail pin
  groove = least([pin], bands, groove); slot = least([pin], arm, slot);
  if (k % 12 === 0) { const x0 = pin.position.y; pin.position.y = x0 + 0.1; pin.updateMatrixWorld(true); shifted = Math.max(shifted, least([pin], bands, Infinity)); pin.position.y = x0; pin.updateMatrixWorld(true); }
  if (k % 4 === 0) { room = least(rest, camMeshes, room, (s) => { roomAt = s; }); over = least(hourMeshes, minuteSide, over, (s) => { overAt = s; }); sub = least(subHands, camMeshes, sub); }
}
gate('the hand lengthens and shortens', maxR - minR > 5, `tip ${minR.toFixed(2)}..${maxR.toFixed(2)} u`);
gate('the tip never reaches the minute track', past < -5, `nearest ${(-past).toFixed(2)} u inside it`);
gate('every bar\'s root stands on its rail pin', close < 1e-9, close.toExponential(2));
gate('every pivot pair stands 2 eyes and the margin apart', minSp >= SC.PIVOT_NEED - 1e-9, `${minSp.toFixed(3)} (need ${SC.PIVOT_NEED.toFixed(3)})`);

// the ride. The groove is cut from every third cam sample as chords, so its wall may stand inside the true curve by a sagitta: the
// pin is held to TOUCH nothing, not to its whole running fit
gate('the pin rides its groove touching neither wall', groove > 0 && groove <= PIVOT_BORE_CLEAR + 1e-6, `least gap ${groove.toFixed(4)} (fit ${PIVOT_BORE_CLEAR.toFixed(4)})`);
gate('CONTROL: the pin moved 0.1 u along the arm meets a wall', shifted <= 1e-6, `${shifted.toExponential(2)}`);
gate('the pin runs free in the arm\'s slot', slot > 0 && slot <= PIVOT_BORE_CLEAR + 1e-6, `least gap ${slot.toFixed(4)}`);
const box = (m) => new THREE.Box3().setFromObject(m);
{ const b = box(pin), f = box(by.get('hourCamFloor')[0]), w = box(bands[0]);            // world −z is toward the viewer
  gate('the pin stands the margin off the groove\'s floor', f.min.z - b.max.z >= CLEAR_MARGIN - 1e-6, (f.min.z - b.max.z).toFixed(4));
  gate('the pin is engaged by at least its own diameter', b.max.z - w.min.z >= 2 * SC.PIN_R, `${(b.max.z - w.min.z).toFixed(3)} (Ø ${(2 * SC.PIN_R).toFixed(3)})`); }
gate('the rest of the hour hand clears the ring by the margin', room >= CLEAR_MARGIN - 1e-6, `${room.toFixed(4)}  ${roomAt}`);
gate('the hour hand clears the minute hand, its nose and its tongs by the margin', over >= CLEAR_MARGIN - 1e-6, `${over.toFixed(4)}  ${overAt}`);
gate('the sub-dial hands clear the ring by the margin', sub >= CLEAR_MARGIN - 1e-6, sub.toFixed(4));

// the law between the cam's samples: the module's own cam, cut and read on the built track
{ const dense = (az) => T.mid.exit(az), geo = t.geo, N = 720;
  const floor = SC.reachOf(geo, geo.hMax) + t.tipExt, far = SC.reachOf(geo, geo.hMin) + t.tipExt, f = far / maxOf(dense);
  const law = SC.flooredReach((az) => f * dense(az), floor);
  const c = SC.camProfile({ reach: SC.conservativeReach((az) => law(az) - t.tipExt, N), geo });
  const worst = (q) => { let w = -Infinity; for (let i = 0; i < 8 * N; i++) { const b = (i / (8 * N)) * 2 * Math.PI; w = Math.max(w, SC.poseAt({ cam: q, geo, bearing: b }).tongs.tip + t.tipExt - law(b)); } return w; };
  gate('the tip never passes the hour law, on a grid 8x finer than the cam', worst(c) <= 1e-9, worst(c).toExponential(2));
  const naive = SC.camProfile({ reach: Array.from({ length: N }, (_, i) => law((i / N) * 2 * Math.PI) - t.tipExt), geo });
  gate('CONTROL: a cam cut from the bare samples does', worst(naive) > 1e-6, worst(naive).toExponential(2));
  gate('pressure angle at or under 45 degrees', c.pressureDeg <= 45.5, `${c.pressureDeg.toFixed(2)} deg`);
  console.log(`REPORT  the tip stands at ${ratioLo.toFixed(4)}..${ratioHi.toFixed(4)} of the track (law ${f.toFixed(4)}); the 45 degree limit holds it back by ${c.maxShort.toFixed(2)} u at worst, ${c.meanShort.toFixed(3)} on average`); }
function maxOf(g) { let m = 0; for (let i = 0; i < 5760; i++) m = Math.max(m, g((i / 5760) * 2 * Math.PI)); return m; }

// the seat
{ const feet = by.get('hourCamFoot'), dial = box(by.get('dialPlate')[0]), wells = ['reserveSubdialWall', 'secondsSubdialWall'].flatMap((n) => by.get(n) ?? []);
  gate('four feet, two wells to miss', feet.length === 4 && wells.length === 2, `${feet.length}, ${wells.length}`);
  const web = Math.min(...feet.map((m) => dial.max.z - box(m).max.z)), sunk = Math.min(...feet.map((m) => box(m).max.z - dial.min.z));
  gate('every foot is planted in the sheet and stops inside it by §50\'s floor', sunk > 0 && web >= STOCK_MIN_U, `sunk ${sunk.toFixed(3)}, ${web.toFixed(3)} of ${DIAL_T.toFixed(3)} left under it`);
  // off each well by reading the well's wall as a ring about its own centre (the fan of a sector well lies inside its disc)
  const gap = (x, y) => Math.min(...wells.map((w) => { const b = box(w), cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2; return Math.hypot(x - cx, y - cy) - Math.max(b.max.x - b.min.x, b.max.y - b.min.y) / 2; }));
  const at = feet.map((m) => { const b = box(m); return [(b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2]; });
  gate('every foot stands on plain dial, a foot and the margin off both wells', at.every(([x, y]) => gap(x, y) >= STOCK_MIN_U + CLEAR_MARGIN), Math.min(...at.map(([x, y]) => gap(x, y))).toFixed(3));
  const c = box(wells[0]); gate('CONTROL: a foot at a well\'s centre would not', gap((c.min.x + c.max.x) / 2, (c.min.y + c.max.y) / 2) < 0);
  const o = new THREE.Vector3().setFromMatrixPosition(dialFrame.matrixWorld), s = at.map(([x, y], i) => { const [p, q] = at[(i + 1) % at.length]; return (x - o.x) * (q - o.y) - (y - o.y) * (p - o.x); });
  gate('the hands\' axis stands inside the feet', s.every((x) => x > 0) || s.every((x) => x < 0)); }
done();
