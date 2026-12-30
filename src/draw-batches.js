// The live loop's parts, drawn together: one draw call per material for the parts that share it, each part still at its
// own place. The movement is 800-odd meshes and a frame draws them up to four times (the view, what the glass sees
// through itself, two lamps' shadows), so the calls, not the triangles, are what a frame costs the processor.
//
// The parts themselves are never merged. Picking, labels, exploding, the inspector and every measuring tool go on
// reading the same meshes; a batch holds COPIES of their geometry and exists in the scene only for the length of one
// draw (`within`), so nothing that walks the scene ever meets one. `__clock.step()` and `render()` draw the parts
// themselves, which is the reference tools/probe-draw-batches.mjs holds this picture to.
//
// A part stands in its batch only while it is what was copied: the same geometry, untouched, the same material, shown,
// on the solid layer, not mirrored. Anything else (a hairspring's next frame, a part flashing with its sound, a plate
// gone to glass) draws itself that frame, and returns when it matches again. So a change this file has never heard of
// costs calls, not a wrong picture.
//
// A part with a finish laid exactly in its own surface (the dial plate under its printing) says `userData.drawAlone` and
// is never copied: a batch multiplies the part's place in on the graphics card in single precision, the finish has it
// multiplied in on the processor in double, and one plane rounded two ways is two planes, crossing.
import * as THREE from 'three';

// Copying is spread over the first frames, a slice of each: a 60 Hz frame is 16.7 ms and a stall shows at a dropped one,
// so a slice is a quarter of it. A single mesh cannot be split, so the largest one may overrun.
const COPY_SLICE_MS = 4;

const geometryStamp = (g) => {
  let n = g.index.version;
  for (const k in g.attributes) n += g.attributes[k].version;
  return n;
};

export function createDrawBatches(scene, camera, root) {
  const batches = [];         // { mesh, material, slots: [{ part, id, geometry, stamp, m }] }
  const hidden = [];          // the parts a draw is standing in for, and their layer masks
  const state = { on: true, ready: false, parts: 0, batches: 0 };
  let copying = null;

  function shown(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }

  function* copy() {
    root.updateMatrixWorld(true);
    const groups = new Map();
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || o.layers.mask !== 1) return;
      const g = o.geometry, m = o.material;
      // Glass is drawn back to front, part against part, which one call per material cannot keep.
      if (m.transparent || m.transmission > 0 || o.renderOrder !== 0 || o.morphTargetInfluences) return;
      if (o.userData.drawAlone) return;
      if (!g.index || !g.attributes.position || g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return;
      if (o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
      const shape = Object.keys(g.attributes).sort().map((k) => { const a = g.attributes[k]; return a.isInterleavedBufferAttribute ? null : `${k}${a.itemSize}${a.array.constructor.name}${a.normalized}`; });
      if (shape.includes(null)) return;
      const key = `${m.uuid}|${shape}|${o.castShadow}|${o.receiveShadow}`;
      (groups.get(key) ?? groups.set(key, []).get(key)).push(o);
    });
    for (const parts of groups.values()) {
      if (parts.length < 2) continue;
      let v = 0, i = 0;
      for (const o of parts) { v += o.geometry.attributes.position.count; i += o.geometry.index.count; }
      const b = new THREE.BatchedMesh(parts.length, v, i, parts[0].material);
      b.castShadow = parts[0].castShadow; b.receiveShadow = parts[0].receiveShadow;
      b.frustumCulled = false;          // the batch is everywhere; three culls the parts inside it one by one
      b.matrixAutoUpdate = false;
      const slots = [];
      for (const o of parts) {
        const g = o.geometry;
        slots.push({ part: o, id: b.addGeometry(g), geometry: g, stamp: geometryStamp(g), m: new Float64Array(16) });
        yield;
      }
      batches.push({ mesh: b, material: parts[0].material, slots });
      state.batches++; state.parts += slots.length;
    }
    state.ready = true;
  }

  // One slice of the copying. Called every live frame; nothing once it is done.
  function work() {
    if (state.ready || !state.on || !camera.layers.isEnabled(0)) return;
    copying ??= copy();
    const t0 = performance.now();
    while (performance.now() - t0 < COPY_SLICE_MS) if (copying.next().done) return;
  }

  function standsIn(b, s) {
    const o = s.part;
    return o.material === b.material && o.geometry === s.geometry && o.layers.mask === 1 && o.renderOrder === 0
      && o.castShadow === b.mesh.castShadow && o.receiveShadow === b.mesh.receiveShadow
      && !b.material.transparent && !(b.material.transmission > 0)
      && geometryStamp(s.geometry) === s.stamp && o.matrixWorld.determinant() > 0 && shown(o);
  }

  // Runs `render` with the batches standing in for their parts. World matrices must be current.
  function within(render) {
    if (!state.on || !batches.length || !camera.layers.isEnabled(0)) { render(); return; }
    const kids = scene.children.length;
    try {
      for (const b of batches) {
        let live = 0;
        for (const s of b.slots) {
          const ok = standsIn(b, s);
          b.mesh.setVisibleAt(s.id, ok);
          if (!ok) continue;
          live++;
          const e = s.part.matrixWorld.elements;
          for (let i = 0; i < 16; i++) if (s.m[i] !== e[i]) { s.m.set(e); b.mesh.setMatrixAt(s.id, s.part.matrixWorld); break; }
          hidden.push(s.part);
          s.part.layers.mask = 0;
        }
        if (live) scene.children.push(b.mesh);
      }
      render();
    } finally {
      scene.children.length = kids;
      for (const o of hidden) o.layers.mask = 1;      // the only mask a part is batched on
      hidden.length = 0;
    }
  }

  // What the copies take, once in memory and once on the graphics card.
  const bytes = () => batches.reduce((n, b) => n + b.mesh.geometry.index.array.byteLength + Object.values(b.mesh.geometry.attributes).reduce((k, x) => k + x.array.byteLength, 0), 0);

  return { within, work, state, bytes };
}
