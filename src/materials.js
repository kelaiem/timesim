// src/materials.js — shared PBR materials (Agent A).
// All materials are MeshPhysicalMaterial so the whole movement reads as one
// coherent set of finishes under the studio lighting in main.js.
import * as THREE from 'three';

function phys(params) {
  return new THREE.MeshPhysicalMaterial(params);
}

// Polished gold-yellow brass for wheels, barrel, plates trim.
const brass = phys({
  color: 0xd7a94a,
  metalness: 1.0,
  roughness: 0.26,
  clearcoat: 0.35,
  clearcoatRoughness: 0.25,
  reflectivity: 0.6,
});

// Bright, near-white steel for pinions, arbors, fork, springs. ONE finish
// declared once and shared below: §203 measured this as neither brushed nor
// polished — isotropic roughness 0.30 under a hazed clearcoat is a SATIN —
// and its 0.30 and 0xd6d9dd are authored numbers with no derivation (§86's
// class), named as such here rather than laundered. §203 step 2 adds the
// grain and the polished end; both materials below must move together
// when it does, which is what sharing the literal buys.
export const STEEL_FINISH = {
  color: 0xd6d9dd,
  metalness: 1.0,
  roughness: 0.30,
  clearcoat: 0.15,
  clearcoatRoughness: 0.3,
};
const steel = phys({ ...STEEL_FINISH });

// §203 step 1 — the CASE EXTERIOR is its own material object: the band, back
// ring, stem sleeves and collars (makeCase's `material`), both crowns and the
// pusher cap. Identical to `steel` today by construction (the same object
// literal), and a separate INSTANCE on purpose: an alloy (§203 step 3 — 18K
// yellow gold, white gold, platinum) reaches a case and never a pinion or a
// spring, and before this split there was no object to give it to — `steel`
// was 226 meshes including the case. Nothing here moves geometry; the
// battery's --report must read byte-identical across this change, and
// materials enter neither the fingerprint nor any sweep.
const caseMetal = phys({ ...STEEL_FINISH });

// §203 step 2 — THE FINISH SLIDER, `materials.steel.brush` (0 polished → 1
// brushed, default 1), and the grain it lays.
//
// Two ends, each a CONSTRAINT rather than a taste. Polished is the renderer's
// own roughness floor: lights_physical_fragment clamps `max(roughnessFactor,
// 0.0525)`, so any smaller number does nothing, and the lobe is isotropic.
// Brushed is `anisotropy = 1`, the BRDF's saturation, with the across-grain
// roughness at STEEL_FINISH's 0.30 — the authored, underived number named
// above (item 86's class). Between them both mix linearly. The roadmap entry
// first said the slider would drive anisotropy ALONE and leave roughness
// constant; measured against the ask, that put the shipped SATIN at the
// polished end (0.30 isotropic is what the movement looked like before this
// slider existed), so roughness rides the slider too, and the entry's record
// says so.
//
// THE DIRECTION IS A WORLD-SPACE LAW, never the UV tangent. three's
// anisotropy frame is `getTangentFrame(-vViewPosition, normal, vUv)` — screen
// derivatives of the UVs — so left alone the grain runs whichever way each
// builder's parametrisation happens to (a lathe's around its axis, an
// extrude's along world x, a box's per face), and a welded geometry with no
// `uv` attribute gives a zero derivative and a NaN frame. The override below
// reads the WORLD normal instead, the ribbing's construction: a face whose
// normal is within the ribbing's cos 45° gate of ±z is a FLAT (a lever, a
// spring, a cock) and is straight-grained along
// `brushAngleDeg` in the plate plane; everything else — an arbor, a pinion
// body, a crown — is grained circumferentially about the movement axis,
// `cross(ẑ, n)`, the direction a lathe or a turning brush leaves, and the
// midcase's flank is grained vertically (§291). That is the GRAIN. three is
// handed the direction ACROSS it, T = n × grain, because its GGX is rougher
// along T and grooves scatter light across themselves (TODO 263: until it
// was fixed, the grain itself went to three and every flat and turned part
// rendered a quarter turn off; probe-263-brush-axis holds it).
// Written after lights_physical_fragment so `tbn` is never read.
//
// THE DEFINE IS HELD ON. `MeshPhysicalMaterial`'s anisotropy setter bumps the
// material version whenever the value crosses zero, which is a shader
// RECOMPILE mid-drag — so the polished end is BRUSH_EPS, not 0: the shader's
// only zero-guard is `if (material.anisotropy == 0.0)`, and at 1e-3 the lobe
// is isotropic to one part in a million. A drag is then two property writes
// (roughness, anisotropy — both refreshed from the material every frame) and
// one uniform (the grain direction), never a program.
export const BRUSH_POLISH_FLOOR = 0.0525;  // three r165, lights_physical_fragment: max(roughnessFactor, 0.0525)
export const BRUSH_EPS = 1e-3;             // below the slider's step (1/100 of its range); the shader's zero without the define flip
const BRUSH_FLAT_GATE = 0.7;               // the ribbing's own gate (vRibNormal.z > 0.7): cos 45°, the diagonal between a flat and a flank
const BRUSH_MATERIALS = [steel, caseMetal];
// §289 — THE MIRROR-POLISHED BEZEL. A zone of one mesh, not a material of its own:
// the bezel and the band are one turning (makeCase), finished two ways the
// way a real case is — the band brushed, the bezel mirror-polished — so the
// brush slider and the alloy still reach both through `caseMetal`. The zone
// rides a vec2 vertex attribute (flag, signed distance in front of the bezel's
// seat plane) that only the case middle carries; the polish is the slider's
// own polished end (the renderer's roughness floor, isotropic) and holds
// whatever the slider says. Every other mesh on these materials has no such
// attribute and reads the default below, (0, 0): never polished. The default
// is set explicitly because a generic vertex attribute's constant is GL
// CONTEXT state per location, which another program can leave non-zero.
// One shader for both materials: their onBeforeCompile share a program cache
// key, so the zone code must be identical in each.
export const CASE_POLISH_ATTR = 'casePolish';

// A part's place in the world, for the decorations that are laid in world space. Drawn alone that is `modelMatrix`;
// drawn with its batch (draw-batches.js) `modelMatrix` is the batch's and the part's own place is the batching matrix.
const WORLD_OF_PART = `
#ifdef USE_BATCHING
  mat4 partMatrix = modelMatrix * batchingMatrix;
#else
  mat4 partMatrix = modelMatrix;
#endif`;

// §291 — THE MIDCASE'S VERTICAL BRUSHING. Which way a brushed surface reads is
// set by its LINES, not its lobe. three's anisotropic GGX is rougher along the
// tangent T (alphaT = mix(r², 1, a²) against alphaB = r²), so the highlight
// stretches along T, and real grooves run across that. Grooves along the case
// axis therefore want T around the band. Under TODO 263's inverted rule the
// generic flank gave the midcase exactly that by accident; since the fix the
// midcase names its vertical grain outright and T is derived across it. The
// lobe read as nothing because nothing drew the streaks. These are those
// streaks. On the case middle's flanks only (CASE_POLISH_ATTR's flag, outside
// the bezel's polished zone), a value noise in the azimuth and constant along
// the axis tilts the normal around the band and nudges the roughness, so
// every line runs caseback to bezel. Three octaves, CASE_BRUSH_LINES lines per
// radian (at the band's 47 u radius, 17.8 mm, those are pitches of about 0.1,
// 0.03 and 0.01 mm, the band a brushing belt leaves). Each octave fades as its
// lines fall under a pixel (fwidth), so a distant band shows the coarse grain
// and never a moiré. The tilt and the roughness swing are taste, and both
// scale with the slider's own anisotropy, so at the polished end there are no
// lines at all.
export const CASE_BRUSH_LINES = [180, 560, 1700];
export const CASE_BRUSH_TILT = 0.06;       // rad of normal tilt at full brush (taste)
export const CASE_BRUSH_ROUGH_SWING = 0.25; // ± fraction of the roughness at full brush (taste)
function installBrush(mat) {
  mat.defaultAttributeValues = { [CASE_POLISH_ATTR]: [0, 0] };
  mat.onBeforeCompile = (shader) => {
    // §142 found, §203/§119's class: the shader handle must not be an ENUMERABLE member of userData —
    // Material.copy deep-copies userData through JSON, and a shader carries its uniforms' textures
    // (the env PMREM, the shadow map), so every clone of this material (power flow's ghosts, focus)
    // serialised them all and warned per texture. Non-enumerable: readers still find it, JSON does not,
    // and a clone gets its own onBeforeCompile and its own handle, which is the correct one.
    Object.defineProperty(mat.userData, 'shader', { value: shader, enumerable: false, configurable: true, writable: true });
    const a = ((aesthetics.materials?.steel?.brushAngleDeg ?? 0) * Math.PI) / 180;
    shader.uniforms.brushDir = { value: new THREE.Vector2(Math.cos(a), Math.sin(a)) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBrushNormal;\nattribute vec2 ${CASE_POLISH_ATTR};\nvarying vec2 vCasePolish;\nvarying vec2 vCaseXY;`)
      .replace('#include <begin_vertex>',
        `#include <begin_vertex>${WORLD_OF_PART}\nvBrushNormal = normalize(mat3(partMatrix) * objectNormal);\nvCasePolish = ${CASE_POLISH_ATTR};\nvCaseXY = transformed.xy;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vBrushNormal;
varying vec2 vCasePolish;
varying vec2 vCaseXY;
uniform vec2 brushDir;
float caseBrushHash(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float caseBrushNoise(float x) {
  float i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(caseBrushHash(i), caseBrushHash(i + 1.0), f);
}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #ifdef USE_ANISOTROPY
      {
        vec3 nW = normalize(vBrushNormal);
        // §291: the midcase's vertical lines (CASE_BRUSH_LINES' comment)
        if (vCasePolish.x > 0.5 && vCasePolish.y < 0.0 && abs(nW.z) <= ${BRUSH_FLAT_GATE}) {
          float phi = atan(vCaseXY.y, vCaseXY.x);
          float s = 0.0, wsum = 0.0;
          ${CASE_BRUSH_LINES.map((f, i) => `{
            float u = phi * ${f.toFixed(1)};
            float w = clamp(1.0 - 2.0 * fwidth(u), 0.0, 1.0) / ${(i + 1).toFixed(1)};
            s += w * (caseBrushNoise(u) - 0.5); wsum += 1.0 / ${(i + 1).toFixed(1)};
          }`).join('\n          ')}
          s /= wsum;
          float k = clamp(length(anisotropyVector), 0.0, 1.0);   // the slider's own brush, 0 at polished
          vec3 tCirc = normalize((viewMatrix * vec4(cross(vec3(0.0, 0.0, 1.0), nW), 0.0)).xyz);
          normal = normalize(normal + tCirc * (${CASE_BRUSH_TILT} * 2.0 * k * s));
          material.roughness = clamp(material.roughness * (1.0 + ${CASE_BRUSH_ROUGH_SWING} * 2.0 * k * s), 0.0525, 1.0);
          material.alphaT = mix(pow2(material.roughness), 1.0, pow2(material.anisotropy));
        }
        // TODO 263: name the GRAIN, then hand three the direction ACROSS it.
        // three's GGX is rougher along anisotropyT, so the highlight stretches
        // along T, and grooves scatter light across themselves: T is across the
        // grain, never the grain. probe-263-brush-axis holds it.
        bool caseFlank = vCasePolish.x > 0.5 && vCasePolish.y < 0.0 && abs(nW.z) <= ${BRUSH_FLAT_GATE};
        vec3 gW = (abs(nW.z) > ${BRUSH_FLAT_GATE})
          ? vec3(brushDir, 0.0)                 // a flat: straight grain along the declared angle
          : caseFlank
            ? vec3(0.0, 0.0, 1.0)               // the midcase's flank: vertical, caseback to bezel (§291)
            : cross(vec3(0.0, 0.0, 1.0), nW);   // any other flank: circumferential, as a lathe leaves it
        vec3 tW = cross(nW, gW);                // across the grain, in the surface
        if (dot(tW, tW) < 1e-8) tW = cross(nW, vec3(1.0, 0.0, 0.0));   // a grain along the normal has no across; any tangent will do
        tW = normalize(tW - nW * dot(tW, nW));
        vec3 tV = normalize((viewMatrix * vec4(tW, 0.0)).xyz);
        tV = normalize(tV - normal * dot(tV, normal));
        material.anisotropyT = tV;
        material.anisotropyB = normalize(cross(normal, tV));
      }
      #endif
      if (vCasePolish.x > 0.5 && vCasePolish.y >= 0.0) {
        // the bezel: the polished end of the slider, whatever the slider says
        material.roughness = min(${BRUSH_POLISH_FLOOR} + geometryRoughness, 1.0);
        #ifdef USE_ANISOTROPY
        material.anisotropy = 0.0;
        material.alphaT = pow2(material.roughness);
        #endif
      }`);
  };
}
for (const m of BRUSH_MATERIALS) installBrush(m);

// §203 step 3 — THE CASE ALLOYS. A metalness-1 material's `color` IS its
// normal-incidence reflectance F0, and F0 is measured, not chosen: every hex
// below except steel's is the output of tools/derive-203-alloys.mjs, which
// integrates F0(λ) = ((n−1)²+k²)/((n+1)²+k²) from tabulated optical constants
// (refractiveindex.info, CC0; Johnson & Christy 1972 for Au/Ag/Cu, Rakić 1998
// for Pt, Weaver 1977 for Rh) against the CIE 1931 observer and white-balances
// to the renderer's own white — with two CONTROLS, the observer fit's
// integrals and Hoffman's 2013 published F0 table, which the four shipping
// metals match to 0.06 or better (platinum to 0.008). Re-run the tool before
// touching a value here; it prints this table.
//   steel        — the authored 0xd6d9dd of STEEL_FINISH, kept for continuity
//                  and NAMED as underived (iron measures #c6c6c6 by two of its
//                  three tabulations — the follow-up the roadmap entry files);
//   yellowGold18k — 3N, 75/12.5/12.5 Au/Ag/Cu by mass, the dielectric
//                  function averaged by atomic fraction (an effective-medium
//                  approximation the tool names, and prints the mass-averaged
//                  variant beside: #fee4af, 8 units apart in the blue);
//   whiteGold18k — RHODIUM: 18K white gold is rhodium-plated as standard and
//                  the plate is what the eye meets;
//   platinum     — Pt950 reads as platinum.
// Density IS modelled since §269 — layout.js's STOCK, reached through
// `stockKeyOf` below: the gong's structure-borne path divides the foot's force
// by the whole watch's mass, so platinum's 20.7 g/cm³ (Pt950) against 18K
// gold's 15.5 and steel's 7.85 is a difference that path reads and the
// acoustics record quotes. Nothing else reads it yet.
export const ALLOY_COLORS = {
  steel: `#${STEEL_FINISH.color.toString(16).padStart(6, '0')}`,
  yellowGold18k: '#fde3b7',
  whiteGold18k: '#e6e3e0',
  platinum: '#d6d1c9',
};

// Apply `materials.caseMetal.alloy` to the case exterior — at creation and
// LIVE from APPLIERS.materials. One colour write; the finish (roughness,
// grain) stays the steel slider's, which reaches both materials. A key the
// table does not know falls back to steel and WARNS: the loader refuses such
// a key before it gets here, so reaching this branch means the schema's
// `_options` and this table have parted, which is a bug, not a taste.
// §291: the steel hands are cut from the case's alloy too. They are defined
// below this call, so they register here rather than being named.
const CASE_ALLOY_FOLLOWERS = [];
export function applyCaseMetalFromAesthetics() {
  const key = aesthetics.materials?.caseMetal?.alloy ?? 'steel';
  const hex = ALLOY_COLORS[key];
  if (!hex) console.warn(`§203: alloy '${key}' is in aesthetics.json's _options but not in ALLOY_COLORS — falling back to steel`);
  caseMetal.color.set(hex || ALLOY_COLORS.steel);
  for (const m of CASE_ALLOY_FOLLOWERS) m.color.set(hex || ALLOY_COLORS.steel);
}
applyCaseMetalFromAesthetics();

// Apply `materials.steel` to both steel materials — at creation and LIVE from
// APPLIERS.materials. Roughness and anisotropy are material properties three
// refreshes every frame; only the direction is a custom uniform, and a
// material not yet compiled picks it up at first compile from the schema.
export function applyBrushFromAesthetics() {
  const st = aesthetics.materials?.steel || {};
  const brush = Math.min(1, Math.max(0, st.brush ?? 1));
  const a = ((st.brushAngleDeg ?? 0) * Math.PI) / 180;
  for (const m of BRUSH_MATERIALS) {
    m.roughness = BRUSH_POLISH_FLOOR + (STEEL_FINISH.roughness - BRUSH_POLISH_FLOOR) * brush;
    m.anisotropy = Math.max(BRUSH_EPS, brush);
    const sh = m.userData.shader;
    if (sh?.uniforms?.brushDir) sh.uniforms.brushDir.value.set(Math.cos(a), Math.sin(a));
  }
}
applyBrushFromAesthetics();

// Deep, saturated blued-steel for screws and hands.
const blueSteel = phys({
  color: 0x1b3a86,
  metalness: 1.0,
  roughness: 0.22,
  clearcoat: 0.5,
  clearcoatRoughness: 0.2,
  reflectivity: 0.7,
});

// Translucent ruby for pallet stones, impulse pin, bearing jewels.
// Colour comes from the aesthetics schema (§23): one source, and the advanced
// panel can retint every jewel live through MATS.ruby.color.
const ruby = phys({
  color: (aesthetics.materials && aesthetics.materials.ruby && aesthetics.materials.ruby.color) || 0xb01326,
  metalness: 0.0,
  roughness: 0.08,
  transparent: true,
  opacity: 0.85,
  transmission: 0.55,
  thickness: 1.2,
  ior: 1.76,
  clearcoat: 1.0,
  clearcoatRoughness: 0.05,
});
// The jewels are FOUND by this name (the inspector's pallet-stone budget, the
// fork's boot count, the probes) — never by colour, which the advanced panel
// and the defaults both move. `Material.copy` carries the name, so a power-flow
// ghost or a focus clone of a stone is still found as one.
ruby.name = 'ruby';

// §3 — SAPPHIRE, for the box sapphire dial: when `dial.plate.sapphire` is
// set, the dial's MATTER — the plate, its pocket walls and the sheets its
// print is laid on — takes this, while the chapter ring, the applied
// numerals and the feet stay the metal they are. ONE recipe, shared with the
// case crystal (main.js builds `caseCrystalMat` from this literal), because a
// sapphire dial and a sapphire crystal are one material and the scene must
// not carry two opinions of it: opacity 0.14 with depthWrite off is the
// "crystal the scene reads through" trick the x-ray materials use, and the
// tint is the crystal's own. `ior` is corundum's — 1.77 (Al₂O₃, n_o ≈ 1.768
// at 589 nm), the one property here that is sapphire's rather than
// glass-in-general's; it moves only the dielectric F0, and the case crystal
// keeps three's default by not carrying it, so its picture is unmoved.
// `userData.glass` marks a material as glass BY NATURE: the x-ray set reads
// it to compose rather than clone (a 0.28 clone of a 0.14 glass would make
// the dial MORE opaque under x-ray, the toggle's opposite).
export const CRYSTAL_GLASS = Object.freeze({
  color: 0xf8fbff, transparent: true, opacity: 0.14, roughness: 0.04, metalness: 0, depthWrite: false,
});
export const SAPPHIRE_IOR = 1.77;

// §220 — THE SMOKED DIAL: one crystal, two coats. The reference is A. Lange
// & Söhne's "Lumen" dials (Zeitwerk "Luminous" 2010 onward; README's Sources
// carries the citation and what this does NOT take from it — above all the
// lume the real coating exists to charge, which this movement does not have).
// Their smoke is a thin-film COATING on colourless sapphire (it attenuates
// the visible spectrum and passes UV — a designed filter, which no
// bulk-tinted crystal can be), and CRYSTAL_GLASS is already a coating model:
// a colour at an
// alpha, no thickness term. So the smoked dial is not a second glass, it is a
// second RECIPE on this one — the same corundum (SAPPHIRE_IOR, spread from
// the literal above) under a different coat — and the crystal keeps reading
// CRYSTAL_GLASS and stays clear. §3's "one glass, not two" is kept as one
// crystal and broken, on purpose, as one coat.
//
// THE LAW, from ONE number: `dial.plate.smoke` is the coat's visible
// transmittance T (1 = the clear crystal). Light from the room crosses an
// absorbing coat, reflects off the nickel plate behind the dial, and crosses
// the coat AGAIN on its way to the eye, so the plate contributes T²·N — not
// T·N. The coat adds no reflectance of its own worth typing (its specular is
// corundum's Fresnel, 7.7 % at normal incidence for n 1.77, which `ior`
// already provides). The renderer blends in ONE pass, so this recipe is
// solved to make one pass paint the two-pass answer: the clear crystal's own
// layer (colour C at α_c, above) kept as the surface, the smoke — black at
// 1 − T² — beneath it, and the pair folded into the single alpha material
//     opacity = α_c + (1 − α_c)·(1 − T²)      colour = C · α_c / opacity
// which composites over any ground N to α_c·C + (1 − α_c)·T²·N, the two-pass
// answer. Written as α_c + (1 − α_c)(1 − T²) rather than 1 − (1 − α_c)T² so
// that T = 1 returns α_c EXACTLY (no 1 − 0.86 rounding) — the identity
// control: smokedGlass(1) IS CRYSTAL_GLASS byte for byte, asserted at boot
// below. §222 made 0.45 the schema's default, so the shipped dial is now the
// smoked one and T = 1 is no longer where the picture sits — which is exactly
// why the identity stays asserted: the ceiling has to keep returning §3's
// clear crystal for the reader who slides there, and the assert is the only
// thing holding the law to it now that no boot exercises it. The colour is
// solved per channel in the 8-bit sRGB bytes the recipe is written in, the
// same arithmetic geometry.js's ground composite uses, so the material and
// the ink solve read one number. Nothing here is a target: every value is a
// consequence of T, CRYSTAL_GLASS and the plate behind.
export function smokedGlass(T) {
  const ac = CRYSTAL_GLASS.opacity;
  const opacity = ac + (1 - ac) * (1 - T * T);
  const C = CRYSTAL_GLASS.color;
  const ch = (c) => Math.round((c * ac) / opacity);
  const color = (ch((C >> 16) & 255) << 16) | (ch((C >> 8) & 255) << 8) | ch(C & 255);
  return { ...CRYSTAL_GLASS, opacity, color };
}
// The dial's knob, read once. The loader clamps it to the schema's _bounds;
// a build with no schema (test-geometry.html's bare makeDial) reads 1.
export const DIAL_SMOKE_T = Number(aesthetics.dial?.plate?.smoke ?? 1);
// The dial's glass recipe — what the plate, its walls and the ground behind
// the print are made of. geometry.js reads THIS, never CRYSTAL_GLASS, at
// every site the dial's tint enters (§220: three sites, one read).
export const DIAL_GLASS = Object.freeze(DIAL_SMOKE_T === 1 ? CRYSTAL_GLASS : smokedGlass(DIAL_SMOKE_T));
{
  // Boot assert (standing rule 6): the identity control. If this ever fires,
  // the law no longer passes through the shipped crystal at T = 1 and the
  // default picture has moved.
  const id = smokedGlass(1);
  for (const k of Object.keys(CRYSTAL_GLASS)) {
    if (id[k] !== CRYSTAL_GLASS[k])
      console.warn(`§220: smokedGlass(1).${k} = ${id[k]}, CRYSTAL_GLASS.${k} = ${CRYSTAL_GLASS[k]} — the smoke law does not reproduce the clear crystal at T = 1`);
  }
}
// The CLEAR sapphire — CRYSTAL_GLASS plus corundum's ior — is always built,
// because x-ray needs it: §3's compose-don't-clone self-map was derived for a
// 0.14 glass being MORE transparent than the 0.28 x-ray glass, and a smoked
// plate at opacity 0.86 under x-ray would HIDE the works the toggle exists
// to show. So under x-ray a smoked material is swapped for its clear twin
// (XRAY_CLEAR, consulted by main.js's x-ray map), and at T = 1 the two are
// ONE OBJECT, so the map self-maps exactly as §3 shipped it and
// probe-3-sapphire's material identities hold unchanged.
const sapphireClear = phys({ ...CRYSTAL_GLASS, ior: SAPPHIRE_IOR });
sapphireClear.userData.glass = true;
const sapphire = DIAL_GLASS === CRYSTAL_GLASS ? sapphireClear : phys({ ...DIAL_GLASS, ior: SAPPHIRE_IOR });
sapphire.userData.glass = true;
// smoked material → the clear material x-ray installs in its place. A WeakMap
// rather than a userData slot on purpose: Material.clone() JSON-round-trips
// userData, and a Material inside it would be serialised, not referenced.
// geometry.js registers the pocket walls' two-sided pair here too.
export const XRAY_CLEAR = new WeakMap();
if (sapphire !== sapphireClear) XRAY_CLEAR.set(sapphire, sapphireClear);
export const xrayClearFor = (m) => XRAY_CLEAR.get(m) || m;

// Yellow GOLD — for the screwed chatons the upper pivot jewels sit in, and
// for the balance's anti-shock lyre. A distinct material rather than a reuse
// of `brass`: the chatons are set into a nickel plate a few units from brass
// wheels, and if gold and brass read the same the detail that makes them
// worth modelling disappears. Richer and redder than brass.
//
// §148 — AND MIRROR POLISHED, which is not a preference about gold: it is
// what a chaton IS. A screwed chaton has been mechanically obsolete since
// pressed jewels arrived (see makeChaton), and it survives purely as a mark
// of traditional finishing — so the FINISH is the part's whole remaining
// job, and a satin ring is the one way to model it that misses the point.
// Real chatons are black-polished: roughness at the floor rather than 0.14,
// a full clearcoat with none of its own haze, and reflectivity at 1 so the
// specular is a mirror image of the studio rather than a bloom. The lyre
// spring shares it and wants the same — a gold anti-shock spring is polished
// wire, not a casting.
const gold = phys({
  color: 0xe8b53c,
  metalness: 1.0,
  roughness: 0.03,
  clearcoat: 1.0,
  clearcoatRoughness: 0.0,
  reflectivity: 1.0,
});

// Blued steel for the HANDS: cleanly POLISHED, deliberately a step
// short of mirror — roughness 0.17 keeps a whisper of softness in the
// reflections so the hands read as finished metal rather than chrome.
// No procedural texture (a satin noise pass and a brushed pass both
// auditioned and were cut).
const bluedHand = phys({
  // Lighter, more chromatic blue than the screw steel, and drinking 1.6x
  // the environment: under the original studio rig (which lights the
  // MOVEMENT well but left the dial side of the room dark) the old deep
  // navy read as black. The fix lives in the material, not the lights.
  color: 0x2450b5,
  // 0.8, not 1.0: the sliver of diffuse response lets the directional
  // lights develop the BLUE at angles where the env gives the mirror
  // nothing — the flash-of-blue a real blued hand shows, present always.
  metalness: 0.8,
  roughness: 0.17,
  clearcoat: 0.6,
  clearcoatRoughness: 0.15,
  reflectivity: 0.8,
  envMapIntensity: 1.6,
});
// §291 — the hands in the CASE'S METAL, for dial.contrast's default remedy:
// a blued hand that cannot be read on its ground turns to this. The blued
// hand's own polish (roughness 0.17, the same step short of mirror) at full
// metalness, its colour the case alloy's F0, so a steel case gets steel hands
// and a gold case gold ones.
const steelHand = phys({
  color: ALLOY_COLORS[aesthetics.materials?.caseMetal?.alloy ?? 'steel'] || ALLOY_COLORS.steel,
  metalness: 1.0,
  roughness: 0.17,
  clearcoat: 0.6,
  clearcoatRoughness: 0.15,
});
CASE_ALLOY_FOLLOWERS.push(steelHand);

// Cool nickel/rhodium plate finish.
const nickel = phys({
  color: 0xc9ccd1,
  metalness: 1.0,
  roughness: 0.42,
  clearcoat: 0.2,
  clearcoatRoughness: 0.4,
});

// Silvered/frosted dial base (low metalness so printed track reads).
const silver = phys({
  color: 0xe9e9e2,
  metalness: 0.15,
  roughness: 0.55,
  clearcoat: 0.25,
  clearcoatRoughness: 0.5,
});

// Matte dark parts for background / hidden structure.
const dark = phys({
  color: 0x14171b,
  metalness: 0.5,
  roughness: 0.75,
});

// Glashütte-striped nickel, for the three-quarter plate and the escape
// bridge. The stripes are shaded, not modelled: a world-position sawtooth
// tilts the surface normal across each band (the shallow scallop a real
// striping lap leaves), gated to upward-facing surfaces so walls, legs and
// bevels stay plain. Because the band coordinate comes from WORLD space —
// not UVs — the pattern continues seamlessly across any separate part
// sharing this material, which is the whole point: plate and escape bridge
// read as striped in one setup, the lines running unbroken across the
// escapement window. Parameters live in aesthetics.json (decoration.ribbing).
import { aesthetics } from './aesthetics.js';
import { ALLOY_STOCK } from './layout.js';   // §269 — the alloy pick's STOCK key; the numbers live there
const ribbedNickel = phys({
  color: 0xc9ccd1,
  metalness: 1.0,
  roughness: 0.42,
  clearcoat: 0.2,
  clearcoatRoughness: 0.4,
});
{
  const rib = (aesthetics.decoration && aesthetics.decoration.ribbing) || {};
  const a = ((rib.angleDeg ?? 25) * Math.PI) / 180;
  const dir = new THREE.Vector2(Math.cos(a), Math.sin(a));
  const width = rib.widthUnits ?? 4.5;
  const tilt = rib.tilt ?? 0.35;
  ribbedNickel.onBeforeCompile = (shader) => {
    // §23: the compiled shader is kept so the advanced panel can rewrite the
    // uniforms live — before this, the values were captured constants and a
    // decoration knob would have silently done nothing until reload.
    // §142 found, §203/§119's class: the shader handle must not be an ENUMERABLE member of userData —
    // Material.copy deep-copies userData through JSON, and a shader carries its uniforms' textures
    // (the env PMREM, the shadow map), so every clone of this material (power flow's ghosts, focus)
    // serialised them all and warned per texture. Non-enumerable: readers still find it, JSON does not,
    // and a clone gets its own onBeforeCompile and its own handle, which is the correct one.
    Object.defineProperty(ribbedNickel.userData, 'shader', { value: shader, enumerable: false, configurable: true, writable: true });
    shader.uniforms.ribDir = { value: dir };
    shader.uniforms.ribWidth = { value: width };
    shader.uniforms.ribTilt = { value: tilt };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRibWorld;\nvarying vec3 vRibNormal;')
      .replace('#include <begin_vertex>',
        `#include <begin_vertex>${WORLD_OF_PART}\nvRibWorld = (partMatrix * vec4(transformed, 1.0)).xyz;\nvRibNormal = normalize(mat3(partMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',
        '#include <common>\nvarying vec3 vRibWorld;\nvarying vec3 vRibNormal;\nuniform vec2 ribDir;\nuniform float ribWidth;\nuniform float ribTilt;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (vRibNormal.z > 0.7) {
        float ribBand = fract(dot(vRibWorld.xy, ribDir) / ribWidth) - 0.5;
        vec3 ribTiltView = normalize((viewMatrix * vec4(ribDir, 0.0, 0.0)).xyz);
        normal = normalize(normal + ribTiltView * ribBand * ribTilt);
      }`);
  };
}

// Perled nickel for the BASE plate: circular graining (perlage) — a
// staggered grid of pearls, each shaded as concentric micro-rings by
// tilting the normal radially about the pearl's own centre, fading with
// radius. Same world-space construction as the ribbing (position-stable,
// no UVs), same up-facing gate so only the movement-side face grains.
//
// §360 — RINGS TOO FINE TO DRAW. The rings are 0.13 u apart, under a pixel at every ordinary zoom, and a sine sampled once
// a pixel comes back as a moiré that crawls as the camera moves. Each ring fades out as it nears half a pixel's width
// (prlSeen: the pixel's own reach ALONG the ring's radius, so an edge between two pearls is no edge to it). What it
// leaves is not a flat plate: unresolved rings still throw light both ways along their radius, which is what draws a
// pearl's fans from across the room. So the faded part's tilt goes to the reflection instead, read once to each side and
// averaged. A sine's slope squared averages half its peak's, and two readings at ± the root of that are Gauss-Chebyshev's
// own for a sine. The lamps keep the faded normal; their shadows are the dear part, and the metal is nearly all reflection.
const perledNickel = phys({
  color: 0xc9ccd1,
  metalness: 1.0,
  roughness: 0.42,
  clearcoat: 0.2,
  clearcoatRoughness: 0.4,
});
{
  const prl = (aesthetics.decoration && aesthetics.decoration.perlage) || {};
  const pitch = prl.pitchUnits ?? 4.2;
  const ringFreq = prl.ringFreq ?? 9.0;
  const tilt = prl.tilt ?? 0.22;
  perledNickel.onBeforeCompile = (shader) => {
    // §142 found, §203/§119's class: the shader handle must not be an ENUMERABLE member of userData —
    // Material.copy deep-copies userData through JSON, and a shader carries its uniforms' textures
    // (the env PMREM, the shadow map), so every clone of this material (power flow's ghosts, focus)
    // serialised them all and warned per texture. Non-enumerable: readers still find it, JSON does not,
    // and a clone gets its own onBeforeCompile and its own handle, which is the correct one.
    Object.defineProperty(perledNickel.userData, 'shader', { value: shader, enumerable: false, configurable: true, writable: true });
    shader.uniforms.prlPitch = { value: pitch };
    shader.uniforms.prlRingFreq = { value: ringFreq };
    shader.uniforms.prlTilt = { value: tilt };
    shader.uniforms.prlRadius = { value: prl.pearlRadiusUnits ?? pitch * 0.8 };
    shader.uniforms.prlOrder = { value: prl.shingleFlip ? -1.0 : 1.0 };
    shader.uniforms.prlJitter = { value: prl.jitterFrac ?? 0.25 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPrlWorld;\nvarying vec3 vPrlNormal;')
      .replace('#include <begin_vertex>',
        `#include <begin_vertex>${WORLD_OF_PART}\nvPrlWorld = (partMatrix * vec4(transformed, 1.0)).xyz;\nvPrlNormal = normalize(mat3(partMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',
        '#include <common>\nvarying vec3 vPrlWorld;\nvarying vec3 vPrlNormal;\nuniform float prlPitch;\nuniform float prlRingFreq;\nuniform float prlTilt;\nuniform float prlRadius;\nuniform float prlOrder;\nuniform float prlJitter;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 prlLost = vec3(0.0);   // the view-space tilt of the rings this pixel cannot draw (§360)
      if (vPrlNormal.z > 0.7) {
        // Real perlage is stamped pearl by pearl, row by row — each pearl
        // CUTS INTO the ones laid before it. So a fragment covered by
        // several pearls takes its rings from the LAST one in application
        // order (higher row, then higher x): every pearl keeps a clean
        // full-circle edge on the not-yet-overlapped side and is shingled
        // away on the other — the directional overlap of the real finish.
        vec2 pp = vPrlWorld.xy / prlPitch;
        // Jittered stamp centres: real perlage is laid by hand, pearl over
        // pearl — the circles overlap in sequence but their centres are
        // never on a perfect lattice, and each pearl's rings run strong to
        // its own edge. Winner = LAST pearl in application order covering
        // the fragment; with jitter, every visible boundary is the ARC of
        // the later pearl's edge — nothing reads as a straight row.
        float pBest = -1e9; vec2 pC = vec2(0.0);
        for (int pdy = -1; pdy <= 1; pdy++) {
          for (int pdx = -1; pdx <= 1; pdx++) {
            vec2 cellId = floor(pp) + vec2(float(pdx), float(pdy));
            vec2 jit = fract(sin(vec2(dot(cellId, vec2(127.1, 311.7)),
                                      dot(cellId, vec2(269.5, 183.3)))) * 43758.5453) - 0.5;
            vec2 c = cellId + 0.5 + jit * prlJitter;
            if (distance(pp, c) * prlPitch < prlRadius) {
              float score = (cellId.y * 4096.0 + cellId.x) * prlOrder; // application order; prlOrder flips it
              if (score > pBest) { pBest = score; pC = c; }
            }
          }
        }
        if (pBest > -1e8) {
          vec2 pd = (pp - pC) * prlPitch;
          float pr = length(pd) + 1e-4;
          // rings hold full strength across the disc, fading only at the rim
          float pedge = 1.0 - smoothstep(0.82, 1.0, pr / prlRadius);
          vec2 pdir = pd / pr;
          float pstep = (abs(dot(dFdx(vPrlWorld.xy), pdir)) + abs(dot(dFdy(vPrlWorld.xy), pdir))) * prlRingFreq;
          float prlSeen = clamp(1.0 - pstep / PI, 0.0, 1.0);   // PI of phase a pixel is two pixels a ring: the finest there is
          float pring = sin(pr * prlRingFreq) * pedge * prlSeen;
          vec3 pradV = normalize((viewMatrix * vec4(pdir, 0.0, 0.0)).xyz);
          normal = normalize(normal + pradV * pring * prlTilt);
          prlLost = pradV * prlTilt * pedge * sqrt(0.5 * (1.0 - prlSeen * prlSeen));
        }
      }`)
      .replace('#include <lights_fragment_maps>', `
      #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        vec3 prlBefore = radiance;
      #endif
      #include <lights_fragment_maps>
      #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        if (dot(prlLost, prlLost) > 0.0) radiance = prlBefore + 0.5 * (
          getIBLRadiance(geometryViewDir, normalize(normal + prlLost), material.roughness) +
          getIBLRadiance(geometryViewDir, normalize(normal - prlLost), material.roughness));
      #endif`);
  };
}

// §23 — apply the decoration subtree of the aesthetics schema to the LIVE
// compiled shaders. Angle/width/tilt for the ribbing, pitch/ringFreq/tilt for
// the perlage; anything not yet compiled is a no-op and picks the values up at
// first compile.
export function applyDecorationFromAesthetics() {
  const rib = (aesthetics.decoration && aesthetics.decoration.ribbing) || {};
  const rs = ribbedNickel.userData.shader;
  if (rs) {
    const a = ((rib.angleDeg ?? 25) * Math.PI) / 180;
    rs.uniforms.ribDir.value.set(Math.cos(a), Math.sin(a));
    rs.uniforms.ribWidth.value = rib.widthUnits ?? 4.5;
    rs.uniforms.ribTilt.value = rib.tilt ?? 0.35;
    ribbedNickel.userData.uniformRev = (ribbedNickel.userData.uniformRev ?? 0) + 1;   // draw-gate.js cannot see a uniform
  }
  const prl = (aesthetics.decoration && aesthetics.decoration.perlage) || {};
  const ps = perledNickel.userData.shader;
  if (ps) {
    if (ps.uniforms.prlPitch) ps.uniforms.prlPitch.value = prl.pitchUnits ?? 4.2;
    if (ps.uniforms.prlRingFreq) ps.uniforms.prlRingFreq.value = prl.ringFreq ?? 9.0;
    if (ps.uniforms.prlTilt) ps.uniforms.prlTilt.value = prl.tilt ?? 0.22;
    // §203 step 4 — the other three perlage knobs were compiled in at first
    // compile and never written again, while the panel labelled the whole
    // `decoration` domain LIVE (an applier exists for it): three sliders that
    // did nothing until reload and said otherwise — §157's rule about a
    // panel's reach, found while documenting the subtree. Same uniforms the
    // compile seeds; written the same way the three above are.
    if (ps.uniforms.prlRadius) ps.uniforms.prlRadius.value = prl.pearlRadiusUnits ?? (prl.pitchUnits ?? 4.2) * 0.8;
    if (ps.uniforms.prlOrder) ps.uniforms.prlOrder.value = prl.shingleFlip ? -1.0 : 1.0;
    if (ps.uniforms.prlJitter) ps.uniforms.prlJitter.value = prl.jitterFrac ?? 0.25;
    perledNickel.userData.uniformRev = (perledNickel.userData.uniformRev ?? 0) + 1;
  }
}

// §269 — WHICH STOCK A MATERIAL IS CUT FROM. layout.js's STOCK holds the
// numbers (density, modulus); this map holds the one fact only this file
// knows, which material object is which metal. A material built outside the
// roster declares its own `userData.stock` (the chain's, the case crystals'),
// a glass BY NATURE (`userData.glass`) is corundum, and the case exterior's
// metal is whatever §203's alloy pick says AT THE CALL — the tally that reads
// it runs at boot, so a live alloy change moves the colour and not the
// record, which the record states. `dark` is the gaskets' nylon; the screw
// slots' inlays wear it too and weigh nothing anyone can hear. Anything the
// map does not know returns null, and the caller WARNS rather than guessing.
const MATERIAL_STOCK = new Map([
  [brass, 'brass'], [bluedHand, 'steel'], [gold, 'gold18k'], [steel, 'steel'], [blueSteel, 'steel'],
  [ruby, 'corundum'], [nickel, 'nickelSilver'], [ribbedNickel, 'nickelSilver'], [perledNickel, 'nickelSilver'],
  [sapphire, 'corundum'], [sapphireClear, 'corundum'], [silver, 'silver'], [dark, 'nylon'],
]);
export function stockKeyOf(material) {
  if (!material || Array.isArray(material)) return null;
  if (material === caseMetal || material === steelHand) return ALLOY_STOCK[aesthetics.materials?.caseMetal?.alloy ?? 'steel'] ?? 'steel';
  const k = MATERIAL_STOCK.get(material);
  if (k) return k;
  if (material.userData?.stock) return material.userData.stock;
  if (material.userData?.glass) return 'corundum';
  return null;
}

export const MATS = {
  brass,
  bluedHand,
  steelHand,     // §291 — the contrast remedy's hands, in the case alloy
  gold,
  steel,
  caseMetal,
  blueSteel,
  ruby,
  nickel,
  ribbedNickel,
  perledNickel,
  sapphire,      // §3 — the box sapphire dial's plate, walls and print sheets
  silver,
  dark,
};

export default MATS;
