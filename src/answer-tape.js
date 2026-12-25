// §358 — A SOLVE'S ANSWER, ASKED ONCE PER RELEASE INSTEAD OF ONCE PER VISIT.
//
// Most of a boot is searches whose answers are a few numbers: a bearing, a
// radius, a yes or no. They are pure functions of the source and the spec, and
// since §338 landing 2 the maths under them is the repository's own, so every
// browser derives the same doubles. A release may therefore carry the answers.
//
// The rule that keeps this honest: THE SOURCE TREE CARRIES NONE. Its
// src/saved-answers.js is null, `answer` then calls the solve and nothing else
// happens, so a checkout, the battery and CI derive everything, always. Only
// tools/saved-answers.mjs fills it, in a release tree, and it ships the file
// only if a boot that reads it cuts the same metal as the boot that wrote it.
//
// An id is a TAPE: the answers one site gave, in the order it was asked. The
// build is one serial evaluation, so the order is part of the program. Two
// things guard the reading. A tape is read only for the exact spec and
// aesthetics it was written under (`key`); any other arrangement derives. And
// each tape carries a running sum of the numbers its site was asked with, so a
// build that asks different questions is reported when the tapes close.
//
// A saved answer must be plain data (numbers, strings, booleans, null, arrays,
// Float64Arrays, plain objects). A solve that returns closures, meshes or Maps
// saves the numbers inside it instead; `encode` refuses anything else.
import { SAVED_ANSWERS } from './saved-answers.js';

export const ANSWERS_FORMAT = 1;
let mode = 'derive', tapes = null, saved = null;
let inside = 0;   // a solve asked INSIDE another saved solve is that solve's own arithmetic: a replay never reaches it, so it is not kept

const encode = (v, id) => {
  if (v === undefined) return { $: 'u' };
  if (typeof v === 'number') return Object.is(v, -0) ? { $: '-0' } : Number.isFinite(v) ? v : { $: String(v) };
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
  if (v instanceof Float64Array) return { $: 'f', v: Array.from(v, (x) => encode(x, id)) };
  if (Array.isArray(v)) return Array.from(v, (x) => encode(x, id));
  if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype)
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x, id)]));
  throw new Error(`§358: the answer '${id}' holds ${typeof v === 'object' ? v.constructor?.name : typeof v}, which is not plain data`);
};
const decode = (v) => {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = decode(v[i]); return v; }
  if (v.$ === 'u') return undefined;
  if (v.$ === 'f') return Float64Array.from(v.v, decode);
  if (v.$ !== undefined) return v.$ === '-0' ? -0 : Number(v.$);
  for (const k in v) v[k] = decode(v[k]);
  return v;
};
const asked = (sum, args) => {
  for (const a of args) if (typeof a === 'number') sum = (sum * 31 + a) % 1e9;
  return sum;
};

// main.js opens the tapes before its first solve. `window.__recordAnswers`
// (set by the tool before any module loads) records; nothing else can.
export function openAnswers(key) {
  if (globalThis.__recordAnswers === true) { inside = 0; mode = 'record'; tapes = {}; saved = { format: ANSWERS_FORMAT, key, tapes }; return mode; }
  if (SAVED_ANSWERS && SAVED_ANSWERS.format === ANSWERS_FORMAT && SAVED_ANSWERS.key === key) {
    mode = 'replay';
    tapes = Object.fromEntries(Object.entries(SAVED_ANSWERS.tapes).map(([id, t]) => [id, { a: t.a, sum: t.sum, by: t.by, at: 0, now: 0 }]));
  }
  return mode;
}
// answer(id, solve, ...args) is solve(...args), or what it answered.
export function answer(id, solve, ...args) {
  if (mode === 'derive') return solve(...args);
  if (mode === 'record') {
    if (inside) return solve(...args);
    const keep = keeper(id, args);
    inside++;
    const v = solve(...args);
    return typeof v?.then === 'function' ? v.then(keep) : keep(v);
  }
  const t = next(id, args);
  return t ? decode(t.a[t.at - 1]) : solve(...args);
}
const keeper = (id, args) => {
  const t = tapes[id] || (tapes[id] = { a: [], sum: 0 });
  t.sum = asked(t.sum, args);
  return (v) => { inside--; t.a.push(encode(v, id)); return v; };
};
// the tape with its place moved on one, or null off its end: that solve derives, and the close says so
const next = (id, args) => {
  const t = tapes[id] || (tapes[id] = { a: [], sum: 0, at: 0, now: 0 });
  if (++t.at > t.a.length) return null;
  t.now = asked(t.now, args);
  return t;
};
// The same for a solve written as a generator (§266's builders that pause).
export function* answerSteps(id, solve, ...args) {
  if (mode === 'derive' || (mode === 'record' && inside)) return yield* solve(...args);
  if (mode === 'record') { const keep = keeper(id, args); inside++; return keep(yield* solve(...args)); }
  const t = next(id, args);
  return t ? decode(t.a[t.at - 1]) : yield* solve(...args);
}
// The same for a solve its caller MEMOISES by `key`. Which asking is the first
// depends on what a memo already holds, and a replay skips some of those, so
// the order says nothing here: the answer is kept under its key instead, from
// inside another solve too, and a key the release does not hold derives.
export function answerFor(id, key, solve) {
  if (mode === 'derive') return solve();
  const t = tapes[id] || (tapes[id] = { a: [], sum: 0, at: 0, now: 0, by: {} });
  if (mode === 'record') { const v = solve(); (t.by ||= {})[key] = encode(v, id); return v; }
  const v = t.by && Object.hasOwn(t.by, key) ? t.by[key] : undefined;
  if (v !== undefined) (t.used ||= new Set()).add(key);
  return v === undefined ? solve() : decode(structuredClone(v));
}
// Closed before the first pose is set: from here a solve is asked by the
// running watch or an instrument, whose questions no tape holds.
export function closeAnswers() {
  const was = mode;
  mode = 'derive';
  const out = { mode: was, tapes: 0, answers: 0, off: [], used: {} };   // used: the keys read off each keyed tape, which is all a release need carry
  if (was === 'record') globalThis.__recordedAnswers = saved;
  if (was !== 'derive') for (const [id, t] of Object.entries(tapes)) {
    out.tapes++; out.answers += t.a.length + (t.by ? Object.keys(t.by).length : 0);
    if (t.used) out.used[id] = [...t.used];
    if (was === 'replay' && (t.at !== t.a.length || t.now !== t.sum)) out.off.push(id);
  }
  tapes = null;
  if (out.off.length) console.warn(`§358: the release's saved answers were read by a build that asks different questions (${out.off.join(', ')}) — this watch is not the one they were saved from`);
  return out;
}
