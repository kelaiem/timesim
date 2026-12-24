// The live view's hairspring, drawn BETWEEN the shapes that were solved for it.
//
// The spring is a run of solved shapes 0.05 rad (2.9°) of balance swing apart (makeHairspring), and setWind wears the
// nearest. At true speed a frame of the screen spans many of them; at 0.02× one shape is held for several frames while
// the balance goes on turning, so the spring ticks. Here the two shapes either side are mixed in proportion for the
// length of one draw (`within`), and the solved one is back on the mesh before anything else can read it: the inspector,
// picking, `__clock.step()` and `render()` see solved steel only.
//
// A straight mix cuts the corner of the arc a coil's point really travels. For a step of 0.05 rad at radius r that is
// r·0.05²/8, under r/3000, and tools/probe-109-slow-motion.mjs measures it against shapes the mix was not given.
import * as THREE from 'three';

export function createSpringBlend(spring) {
  const state = { on: true, writes: 0 };
  const line = spring.userData.spiralLine ?? null;
  let tube = null, shape = null, lineShape = null, at = NaN;

  function mix(out, a, b, w) { for (let i = 0; i < out.length; i++) out[i] = a[i] + (b[i] - a[i]) * w; }

  function pose() {
    const s = spring.userData.windAt();
    if (s.position === at) return;
    at = s.position; state.writes++;
    for (const k of ['position', 'normal']) {
      mix(shape.attributes[k].array, s.a.attributes[k].array, s.b.attributes[k].array, s.w);
      shape.attributes[k].needsUpdate = true;
    }
    let r = 0;
    for (const g of [s.a, s.b]) { if (!g.boundingSphere) g.computeBoundingSphere(); r = Math.max(r, g.boundingSphere.center.length() + g.boundingSphere.radius); }
    shape.boundingSphere.radius = r;     // about the staff: a mix of two shapes is inside whatever holds both
    if (lineShape) {
      const p = lineShape.attributes.position;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, s.polyA[i][0] + (s.polyB[i][0] - s.polyA[i][0]) * s.w, s.polyA[i][1] + (s.polyB[i][1] - s.polyA[i][1]) * s.w, 0);
      p.needsUpdate = true;
      lineShape.boundingSphere.radius = r;
    }
  }

  function start() {
    const s = spring.userData.windAt();
    tube = s.tube;
    shape = new THREE.BufferGeometry();
    shape.setIndex(s.a.index);
    for (const k of ['position', 'normal']) shape.setAttribute(k, new THREE.BufferAttribute(new Float32Array(s.a.attributes[k].array.length), 3).setUsage(THREE.DynamicDrawUsage));
    shape.boundingSphere = new THREE.Sphere();
    if (line) {
      lineShape = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(line.geometry.attributes.position.count * 3), 3).setUsage(THREE.DynamicDrawUsage));
      lineShape.boundingSphere = new THREE.Sphere();
    }
  }

  // Runs `draw` with the spring wearing its shape for this instant.
  function within(draw) {
    if (!state.on) return draw();
    if (!shape) start();
    pose();
    const solved = tube.geometry, solvedLine = line?.geometry;
    tube.geometry = shape; if (line) line.geometry = lineShape;
    try { return draw(); } finally { tube.geometry = solved; if (line) line.geometry = solvedLine; }
  }

  return { within, state };
}
