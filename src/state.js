// State persistence. Primary store is the dev server's /__state endpoint,
// which keeps the JSON in a TEMP FILE on disk (see dev_server.py) so state
// survives refreshes, browser restarts and cache clears. When that endpoint
// isn't there (plain static server), everything falls back to localStorage
// transparently. loadState() is async (fetch); save/clear/has stay sync for
// the UI's sake — saves are fire-and-forget PUTs.
const STORAGE_KEY = 'timesim-state';
const STATE_URL = '/__state';

// §33 (trial boot) — a page loaded with ?trial=1 is a THROWAWAY VERDICT
// BOOT: reconfigure mode loads a candidate spec in a hidden iframe purely
// to read its boot asserts. A trial must neither WRITE the session's state
// (a fire-and-forget PUT from the iframe would clobber the real session's
// /__state) nor READ it (a virgin boot is the battery's own standard for a
// verdict, and it keeps trials deterministic). One flag, guarded at this
// choke point so no caller can forget.
const TRIAL_BOOT = typeof location !== 'undefined'
  && new URLSearchParams(location.search).has('trial');

// Only dev_server.py serves /__state, and it is documented to run on loopback
// (README: `python3 dev_server.py 8347`). Anywhere else — a plain static
// server, GitHub Pages — every request to it is a guaranteed 404, and a GET
// 404 does NOT clear the flag below (only a thrown fetch does), so the failed
// GET is followed by a failed PUT: two console errors on every single load of
// a published build, which reads as a broken app to anyone who opens devtools.
// Start pessimistic off-loopback and never make the requests at all.
//
// Trade-off: serving dev_server.py on a LAN address to test on a phone now
// uses localStorage rather than the server's state file. State still persists,
// just per-browser instead of shared.
const LOOPBACK = ['localhost', '127.0.0.1', '::1', '[::1]'];
let serverAvailable = LOOPBACK.includes(location.hostname);
let known = false;          // does a saved state currently exist (either store)?

const defaultState = {
  // Full wind at the DEFAULT spec: 30 h reserve / (120/7 h per barrel turn)
  // = 1.75 turns (§124 re-geared the mesh; the 3.75 that sat here was the
  // pre-§124 full wind, so every fresh visitor booted 2.14× over-wound).
  // This module can't import the spec, so the restore in main.js clamps to
  // the live RESERVE_BARREL_TURNS — under a ?reserveh= boot that clamp, not
  // this literal, is the real guard (§47).
  barrelWindTurns: 1.75,
  tauIntegrated: 0,
  crownRotation: 0,
  // TODO 50: the stem clutch's parked angle relative to the winding pinion
  // (the saw coupling's relative index). Persisted because the parked
  // sub-pitch lives in the STEM's free angle, not the bank — the bank is
  // held by the escapement and the arrest, not by this coupling — so a
  // reload must land the clutch exactly where the hand left it. A legacy
  // save without this field re-derives the knob's datum and SNAPS it to
  // the coupling's pitch (see the restore in main.js).
  windStemSlip: 0,
  // §334 landing 5b: the crown side's lead over the spur side, in barrel turns — the run-down the crown did NOT
  // follow while the rocking bar was out. Persisted: it is where the crown stands, and no pose re-derives it.
  kbLead: 0,
  // The jumper's folded snap correction. crownRotation alone restores the
  // RAW setting input; without this the quantized part of it is lost and a
  // reload moves the hands by up to half a minute (and un-syncs a clock that
  // was synced to the wall clock — see BUILT §9).
  jumpCorr: 0,
  crownOut: false,
  fastForward: false,
  position: 'CU',     // §246 — the watch's position in gravity; balance-drive.js DEFAULT_POSITION (a pocket watch hangs pendant up)
  // The speed slider's scale; 1 is real time. It was saved as `timeScale` through a
  // formula that was not the slider's (0.001…1 for its 0.02…1) and never read back,
  // so a value under that name is not a speed anyone chose: the new name leaves old
  // saves at 1 instead of misreading them.
  playbackScale: 1,
  showLabels: false,
  plateXray: true,    // three-quarter plate and dial see-through (UI toggle); on by default since §295, the owner's ask
  soundOn: false,     // sound toggle — captureState() emits it, so it must round-trip; main.js does NOT restore it (sound is always off at load: boot has no gesture, index.html's button is the opt-in)
  alarmOn: false,     // alarm armed toggle (§24)
  // Raw alarm-crown drag angle (§24). Persisting the RAW input, not the target,
  // keeps Rule 2: the detented disc angle and alarmTargetSeconds re-derive from
  // it deterministically, so a reload lands on the exact same detent.
  alarmCrownRotation: 0,
  alarmSetRot: 0,
  alarmCrownOut: false,
  alarmBarrelWind: 8, // alarm-spring energy in turns (§24); = ALARM_BARREL_TURNS at full wind
  quality: 'Auto',    // §14 quality select — the panel's choice (Auto or a pinned tier), so an
                      // override survives reload; Auto's own tier verdict is re-earned each boot
  showBeat: 0,
  // The schematic tier's DEFAULT depends on the renderer, so the default state
  // does not pick: null means "unset — main.js decides at boot" (the solid view
  // on a hardware GPU, the line view under software GL, where a solid frame costs
  // 7–10 s). Any boolean here is a saved choice and wins. captureState() emits it,
  // so — like soundOn above — it must round-trip through sanitize() (TODO 65);
  // null survives that and JSON, a boolean replaces it.
  schematic: null,
  // Case line-drawing visibility WITHIN the schematic tier (backlog: watch
  // case). Default-ON, same absent-means-true convention as schematic above.
  caseLines: true,
  // §69 tap-focus selection; null means "no unit focused", the same
  // absent-means-none convention as camera below.
  focusUnit: null,
  // Camera pose: position + orbit target, both in world coordinates. null
  // means "no saved camera" — the caller keeps its default framing.
  camera: null,
};

function sanitize(state) {
  return {
    barrelWindTurns: state.barrelWindTurns,
    tauIntegrated: state.tauIntegrated,
    crownRotation: state.crownRotation,
    windStemSlip: state.windStemSlip,   // TODO 50: the clutch's parked index — must round-trip
    kbLead: state.kbLead,               // §334 landing 5b: where the crown side stands against the spur side

    jumpCorr: state.jumpCorr,
    crownOut: state.crownOut,
    fastForward: state.fastForward,
    position: state.position,   // §246 — emitted by captureState, so it must round-trip
    playbackScale: state.playbackScale,
    showLabels: state.showLabels,
    plateXray: state.plateXray,
    soundOn: state.soundOn,
    alarmOn: state.alarmOn,
    alarmCrownRotation: state.alarmCrownRotation,
    alarmSetRot: state.alarmSetRot,
    alarmCrownOut: state.alarmCrownOut,
    alarmBarrelWind: state.alarmBarrelWind,
    quality: state.quality,
    showBeat: state.showBeat,
    schematic: state.schematic,   // §69/TODO 65: emitted by captureState, so it must survive here
    caseLines: state.caseLines,   // emitted by captureState beside schematic; must round-trip the same way
    focusUnit: state.focusUnit,   // §69/TODO 65: likewise — dropping it made restoredFocus dead
    camera: state.camera,
    mmPerPx: state.mmPerPx,   // §60: the display's measured pixel pitch, asked once
  };
}

function loadLocal() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    known = stored !== null;
    return stored ? { ...defaultState, ...JSON.parse(stored) } : { ...defaultState };
  } catch (e) {
    console.error('Failed to load state:', e);
    known = false;
    return { ...defaultState };
  }
}

export async function loadState() {
  if (TRIAL_BOOT) return { ...defaultState }; // trial: virgin defaults, the verdict standard
  if (serverAvailable) {
    try {
      const r = await fetch(STATE_URL, { cache: 'no-store' });
      if (r.ok) {
        known = true;
        return { ...defaultState, ...(await r.json()) };
      }
      // 404 = endpoint alive but no state saved yet — OR a plain static
      // server that 404s everything unknown. Either way localStorage is the
      // only other place state could be; a later PUT settles which we're on.
    } catch (e) {
      serverAvailable = false;
    }
  }
  return loadLocal();
}

export function saveState(state) {
  if (TRIAL_BOOT) return true; // trial: NEVER write the real session's state
  const body = JSON.stringify(sanitize(state));
  known = true;
  if (serverAvailable) {
    fetch(STATE_URL, { method: 'PUT', body }).then((r) => {
      if (!r.ok) throw new Error(`PUT /__state ${r.status}`);
    }).catch(() => {
      // Static server (405/501) or network hiccup — switch to localStorage.
      serverAvailable = false;
      try { localStorage.setItem(STORAGE_KEY, body); } catch (e) { console.error('Failed to save state:', e); }
    });
    return true;
  }
  try {
    localStorage.setItem(STORAGE_KEY, body);
    return true;
  } catch (e) {
    console.error('Failed to save state:', e);
    return false;
  }
}

export function clearState() {
  if (TRIAL_BOOT) return true; // trial: hands off the real session's state
  known = false;
  if (serverAvailable) fetch(STATE_URL, { method: 'DELETE' }).catch(() => {});
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* no-op */ }
  return true;
}

export function hasState() {
  return known;
}
