// The live loop's draw: skipped when the picture would be the one already on the glass, and each shadow map
// redrawn only when what casts it has moved.
//
// The gate reads what the renderer reads (every visible object's place, geometry, material and lamp, the camera, the
// canvas) into a flat list of numbers and compares it with the list the last draw was made from. It is a list of
// INPUTS, so an input it does not carry is a picture that goes stale in silence. Two cannot be read off the scene and
// are signalled instead: a canvas whose buffer was cleared or lost (`invalidate`), and a uniform written into a
// compiled shader (`material.userData.uniformRev`, bumped by whoever writes one).
// `tools/probe-draw-gate.mjs` holds the gated picture to an ungated one, pixel for pixel.
//
// Shadows. A shadow map depends on the casters and the lamp and never on the camera, so orbiting a still movement
// redraws none. While casters move, one map is redrawn per frame, the stalest first: with this scene's two lamps a
// shadow is at most one frame behind its caster. A map still owed keeps the gate open, so the picture that STANDS is
// always exact. Every other draw path (`__clock.step`, `__clock.render`) keeps three.js' own rule, all maps every time.
//
// Pure duck typing, no imports: it runs under Node.

// A camera change below 1/256 of a pixel cannot move an 8-bit colour by a level, so it is not a change. It is needed
// because the orbit damping decays geometrically and never arrives, and the controls' spherical round trip leaves the
// position alive in its last bits. Compared against the camera last DRAWN, so small changes cannot add up unseen.
const CAMERA_PX = 1 / 256;

const SKIP_KEYS = new Set(['uuid', 'name', 'type', 'userData', 'id', 'version', 'uniforms', 'defines']);

class Tape {
  constructor() { this.now = new Float64Array(4096); this.was = new Float64Array(4096); this.n = 0; this.wasN = -1; }
  start() { this.n = 0; }
  put(v) {
    if (this.n === this.now.length) { const b = new Float64Array(this.n * 2); b.set(this.now); this.now = b; }
    this.now[this.n++] = v;
  }
  many(a) { for (let i = 0; i < a.length; i++) this.put(a[i]); }
  changed() {
    if (this.n !== this.wasN) return true;
    const { now, was, n } = this;
    for (let i = 0; i < n; i++) if (now[i] !== was[i] && !(now[i] !== now[i] && was[i] !== was[i])) return true;
    return false;
  }
  keep() { const t = this.was; this.was = this.now; this.now = t; this.wasN = this.n; }
}

// `within(render)` wraps the draw itself: draw-batches.js stands the parts' batches in for it.
export function createDrawGate(renderer, scene, camera, within = (render) => render()) {
  const pic = new Tape(), cast = new Tape();
  const ids = new WeakMap(); let nextId = 1;
  const idOf = (o) => { let i = ids.get(o); if (!i) ids.set(o, i = nextId++); return i; };
  const strings = new Map();
  const strId = (s) => { let i = strings.get(s); if (!i) strings.set(s, i = strings.size + 1); return i; };
  const cam = { m: new Float64Array(16), p: new Float64Array(16), mask: 0 };
  const owed = new Map();          // casting lamp -> draws its map has been out of date for
  let lamps = [];
  const seen = new Set();          // materials already read this pass
  // The renderer bumps versions itself: its transmission pass flips every two-sided glass to its back face and home
  // again, marking it changed both times. Those bumps are its own and are taken off, or no picture with a crystal in
  // it would ever read as unchanged.
  const ownBumps = new WeakMap();
  let stale = true;
  const stats = { drawn: 0, skipped: 0, shadowMaps: 0 };

  function value(t, v) {
    switch (typeof v) {
      case 'number': t.put(v); return;
      case 'boolean': t.put(v ? 1 : 0); return;
      case 'string': t.put(strId(v)); return;
      case 'object': break;
      default: return;             // functions (onBeforeCompile) are compiled in, and `version` says when
    }
    if (v === null) t.put(-1);
    else if (v.isColor) { t.put(v.r); t.put(v.g); t.put(v.b); }
    else if (v.isTexture) {
      t.put(idOf(v)); t.put(v.version); t.put(v.rotation);
      t.put(v.offset.x); t.put(v.offset.y); t.put(v.repeat.x); t.put(v.repeat.y);
    } else if (v.elements) t.many(v.elements);
    else if (v.isVector2) { t.put(v.x); t.put(v.y); }
    else if (v.isVector3 || v.isEuler) { t.put(v.x); t.put(v.y); t.put(v.z); }
    else if (v.isVector4) { t.put(v.x); t.put(v.y); t.put(v.z); t.put(v.w); }
    else if (v.isPlane) { value(t, v.normal); t.put(v.constant); }
    else if (Array.isArray(v)) { t.put(v.length); for (const e of v) value(t, e); }
    else t.put(idOf(v));
  }

  function material(m) {
    pic.put(idOf(m));
    if (seen.has(m)) return;
    seen.add(m);
    pic.put(m.version - (ownBumps.get(m) ?? 0));
    pic.put(m.userData.uniformRev ?? 0);
    for (const k in m) if (!SKIP_KEYS.has(k)) value(pic, m[k]);
    if (m.uniforms) for (const k in m.uniforms) value(pic, m.uniforms[k].value);
  }

  // what three's shadow pass takes from a material: whether it draws, which faces, and what it cuts away
  function casterMaterial(m) {
    cast.put(m.visible ? 1 : 0); cast.put(m.side); cast.put(m.shadowSide ?? -1); cast.put(m.wireframe ? 1 : 0);
    cast.put(m.alphaTest); value(cast, m.alphaMap ?? null); value(cast, m.alphaTest > 0 ? m.map ?? null : null);
    value(cast, m.clippingPlanes ?? null); cast.put(m.clipShadows ? 1 : 0);
  }

  function geometry(t, g) {
    t.put(idOf(g)); t.put(g.drawRange.start); t.put(g.drawRange.count); t.put(g.groups.length);
    if (g.index) { t.put(idOf(g.index)); t.put(g.index.version); }
    for (const k in g.attributes) {
      const a = g.attributes[k];
      t.put(idOf(a)); t.put(a.isInterleavedBufferAttribute ? a.data.version : a.version);
    }
  }

  function walk(o) {
    if (!o.visible) return;
    // The view's layers decide what three draws, lamps and casters included, so nothing off them is an input.
    const on = o.layers.test(camera.layers);
    const drawable = on && (o.isMesh || o.isLine || o.isPoints || o.isSprite);
    if (drawable || (on && o.isLight)) { pic.put(o.id); pic.put(o.layers.mask); pic.many(o.matrixWorld.elements); }
    if (drawable) {
      pic.put(o.renderOrder); pic.put(o.receiveShadow ? 1 : 0); pic.put(o.frustumCulled ? 1 : 0);
      if (o.geometry) geometry(pic, o.geometry);
      const m = o.material;
      if (Array.isArray(m)) for (const e of m) material(e); else material(m);
      if (o.isInstancedMesh) { pic.put(o.count); pic.put(o.instanceMatrix.version); }
      if (o.morphTargetInfluences) pic.many(o.morphTargetInfluences);
      if (o.castShadow && !o.isSprite) {
        cast.put(o.id); cast.put(o.layers.mask); cast.many(o.matrixWorld.elements); geometry(cast, o.geometry);
        if (Array.isArray(m)) for (const e of m) casterMaterial(e); else casterMaterial(m);
        if (o.isInstancedMesh) { cast.put(o.count); cast.put(o.instanceMatrix.version); }
        if (o.morphTargetInfluences) cast.many(o.morphTargetInfluences);
      }
    } else if (on && o.isLight) {
      value(pic, o.color); pic.put(o.intensity);
      if (o.groundColor) value(pic, o.groundColor);
      for (const k of ['distance', 'decay', 'angle', 'penumbra']) if (k in o) pic.put(o[k]);
      if (o.target) pic.many(o.target.matrixWorld.elements);
      pic.put(o.castShadow ? 1 : 0);
      if (o.castShadow) {
        const s = o.shadow, c = s.camera;
        lamps.push(o);
        pic.put(s.bias); pic.put(s.normalBias); pic.put(s.radius); pic.put(s.intensity ?? 1);
        cast.put(o.id); cast.many(o.matrixWorld.elements); if (o.target) cast.many(o.target.matrixWorld.elements);
        cast.put(s.mapSize.x); cast.put(s.mapSize.y); cast.put(c.near); cast.put(c.far);
        if (c.isOrthographicCamera) { cast.put(c.left); cast.put(c.right); cast.put(c.top); cast.put(c.bottom); }
        if (o.isSpotLight) { cast.put(o.angle); cast.put(o.distance); }
      }
    }
    for (const c of o.children) walk(c);
  }

  function cameraMoved() {
    const m = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
    if (cam.mask !== camera.layers.mask) return true;
    for (let i = 0; i < 16; i++) if (cam.p[i] !== p[i]) return true;
    // p[5] = 1/tan(fov/2), so 2/(p[5]·height) is one pixel's slope. Turning by it moves everything one pixel; sliding by
    // it times the near plane moves the nearest thing that can be drawn one pixel, and everything else less.
    const turn = (CAMERA_PX * 2) / (p[5] * renderer.domElement.height), slide = turn * camera.near;
    for (let i = 0; i < 16; i++) if (Math.abs(cam.m[i] - m[i]) > (i >= 12 && i < 15 ? slide : turn)) return true;
    return false;
  }

  function read() {
    pic.start(); cast.start(); seen.clear(); lamps = [];
    const el = renderer.domElement;
    pic.put(el.width); pic.put(el.height); pic.put(renderer.toneMapping); pic.put(renderer.toneMappingExposure);
    value(pic, scene.background); value(pic, scene.environment); value(pic, scene.overrideMaterial);
    pic.put(scene.environmentIntensity); pic.put(scene.backgroundIntensity); pic.put(scene.backgroundBlurriness);
    value(pic, scene.environmentRotation); value(pic, scene.backgroundRotation);
    if (scene.fog) { value(pic, scene.fog.color); pic.put(scene.fog.density ?? 0); }
    value(pic, renderer.clippingPlanes); pic.put(renderer.localClippingEnabled ? 1 : 0);
    cast.put(camera.layers.mask);      // three draws only the casters the VIEW's camera could see by layer
    walk(scene);
  }

  // Draws if the picture would differ. Returns whether it drew.
  function draw() {
    scene.updateMatrixWorld();
    if (camera.parent === null) camera.updateMatrixWorld();
    read();
    const all = stale;
    const moved = all || cast.changed();
    // The fog's band follows the camera's distance by its own copy of the same float noise, so it is judged with the
    // camera: near and far are functions of the camera's position and nothing else (updateDepthLimits).
    if (!moved && owed.size === 0 && !cameraMoved() && !pic.changed()) { stats.skipped++; return false; }

    const held = lamps.map((l) => l.shadow.autoUpdate);
    if (moved) for (const l of lamps) if (!owed.has(l)) owed.set(l, 0);
    for (const l of owed.keys()) if (!lamps.includes(l)) owed.delete(l);
    let pick = null;
    for (const [l, age] of owed) if (pick === null || age > owed.get(pick)) pick = l;
    for (const l of lamps) {
      const now = all || l === pick || l.shadow.map === null;
      l.shadow.autoUpdate = false; l.shadow.needsUpdate = now;
      if (now) { owed.delete(l); stats.shadowMaps++; } else if (owed.has(l)) owed.set(l, owed.get(l) + 1);
    }
    const auto = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;           // done above, and the same matrices
    const before = []; for (const m of seen) before.push(m.version);
    try {
      within(() => renderer.render(scene, camera));
    } finally {
      scene.matrixWorldAutoUpdate = auto;
      lamps.forEach((l, i) => { l.shadow.autoUpdate = held[i]; });
    }
    { let i = 0; for (const m of seen) { const own = m.version - before[i++]; if (own) ownBumps.set(m, (ownBumps.get(m) ?? 0) + own); } }
    pic.keep(); cast.keep(); stale = false;
    cam.m.set(camera.matrixWorld.elements); cam.p.set(camera.projectionMatrix.elements); cam.mask = camera.layers.mask;
    stats.drawn++;
    return true;
  }

  return { draw, stats, invalidate() { stale = true; } };
}
