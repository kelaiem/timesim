#!/usr/bin/env node
// DOES A RELEASE THAT READS ITS SAVED ANSWERS OPEN THE SAME WATCH, AND IS A
// WRONG ANSWER CAUGHT? — src/answer-tape.js and tools/saved-answers.mjs.
// ACCEPTANCE, native boots only (no browser), about a minute and a half.
//
//   node tools/probe-358-saved-answers.mjs [--fast]     --fast: the tape's own rows, no boot
//
// Rows, on the tape itself: every plain value comes back bit for bit (−0, NaN,
// ±∞, undefined, a Float64Array); a solve asked inside another is not kept; a
// keyed answer kept from inside one is; a solve that returns a closure is
// refused; another spec's key derives; the source tree's record is empty.
// Then a bench of this tree: the record boot and the replay boot are one watch.
// Controls, each a replay of a spoiled record: a radius 1e-4 off must move
// metal; the corridor's floor (a solve's second output, no metal) must be
// caught by the values; a tape one answer short must be reported by the close.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bench, parted, solveAnswers } from './saved-answers.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const row = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${text}`); if (!ok) failed++; };

row(/^export const SAVED_ANSWERS = null;$/m.test(readFileSync(`${ROOT}/src/saved-answers.js`, 'utf8')), 'the source tree carries no saved answers');

// The tape's own rows. A replay needs a filled src/saved-answers.js, so the
// module is loaded with the record in place of its import.
const source = readFileSync(`${ROOT}/src/answer-tape.js`, 'utf8');
const IMPORT = /^import \{ SAVED_ANSWERS \} from '\.\/saved-answers\.js';$/m;
if (!IMPORT.test(source)) { console.error('FAIL  the tape no longer imports its record the way this probe replaces it'); process.exit(1); }
const load = (saved, n) => import(`data:text/javascript,${encodeURIComponent(source.replace(IMPORT, `const SAVED_ANSWERS = JSON.parse(${JSON.stringify(JSON.stringify(saved))});`) + `\n// ${n}`)}`);
{
  const values = [-0, NaN, Infinity, -Infinity, undefined, null, 'x', true, 0.1 + 0.2, [1, undefined, -0], { a: { b: 5e-324 }, c: Float64Array.of(1, -0, NaN) }];
  const run = async (T) => {
    const got = [];
    for (const [k, v] of values.entries()) got.push(T.answer('v', () => v, k));
    got.push(await T.answer('later', async () => 7));
    got.push(T.answer('outer', () => T.answer('inner', () => 2) + T.answerFor('keyed', 'k', () => 3)));
    got.push(T.answerFor('keyed', 'k', () => 3));
    const steps = T.answerSteps('steps', function* () { yield; return 4; });
    let s; do s = steps.next(); while (!s.done);
    got.push(s.value);
    return got;
  };
  const same = (a, b) => Object.is(a, b) || (a && b && typeof a === 'object' && Object.getPrototypeOf(a) === Object.getPrototypeOf(b)
    && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => same(a[k], b[k])));
  const R = await load(null, 'record');
  globalThis.__recordAnswers = true;
  R.openAnswers('key');
  const wrote = await run(R);
  let refused = false;
  try { R.answer('closure', () => ({ f: () => 1 })); } catch { refused = true; }
  R.closeAnswers();
  const saved = globalThis.__recordedAnswers;
  delete saved.tapes.closure;
  globalThis.__recordAnswers = false;
  row(refused, 'a solve that answers with a closure is refused');
  row(!saved.tapes.inner && Object.hasOwn(saved.tapes.keyed.by, 'k'), 'a solve asked inside another is not kept, a keyed one is');
  const P = await load(saved, 'replay');
  const mode = P.openAnswers('key'), read = await run(P), end = P.closeAnswers();
  row(mode === 'replay' && same(wrote, read) && end.off.length === 0, `${read.length} answers come back bit for bit, and the tapes close clean`);
  const O = await load(saved, 'other');
  row(O.openAnswers('another spec') === 'derive' && O.answer('v', () => 'solved', 0) === 'solved', "another spec's boot derives");
}

if (!process.argv.includes('--fast')) {
  const benches = [bench(ROOT)];   // five boots: two in turn, then the three controls at once
  try {
    const r = await solveAnswers(benches[0]);
    row(!r.why, r.why ? `the replayed watch is NOT the recorded one: ${r.why}`
      : `the same watch: ${r.rec.values.length} values, every digest, the fingerprint and the warnings; ${r.rep.read.answers} answers, native ${(r.rec.ms / 1000).toFixed(1)} s → ${(r.rep.ms / 1000).toFixed(1)} s`);
    if (!r.why) {
      const spoil = [
        ['a radius 1e-4 off moves metal', (t) => { t.jumperTip.a[0] += 1e-4; }, (b) => /part\(s\) cut or placed/.test(parted(r.rec, b) ?? '')],
        ["the corridor's floor, which cuts nothing, is caught by the values", (t) => { t.arrestSite.a[0][1] -= 0.01; }, (b) => /^__clock\./.test(parted(r.rec, b) ?? '')],
        ['a tape one answer short is reported at the close', (t) => { t.windowRay.a.pop(); }, (b) => b.read.off.includes('windowRay') && b.warns.some((w) => String(w).includes('§358'))],
      ];
      await Promise.all(spoil.map(async ([name, harm, caught]) => {
        const S = structuredClone(r.saved), B = bench(ROOT);
        benches.push(B);
        harm(S.tapes);
        B.write(S);
        const b = await B.boot('replay');
        row(caught(b), `control: ${name}${caught(b) ? '' : ` — got ${parted(r.rec, b)}, off [${b.read.off}]`}`);
      }));
    }
  } finally { for (const B of benches) B.drop(); }
}
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
