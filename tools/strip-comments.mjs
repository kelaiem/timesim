#!/usr/bin/env node
// §359 — does a release's code say exactly what the source says, without its comments?
//
//   node tools/strip-comments.mjs --check [dir]     # default src/: strip each file in memory, prove it, print the sizes
//
// The record is in this repo's comments, and they were two thirds of what a visitor downloaded: main.js is 1.6 MB
// gzipped with them and 0.6 without. The SOURCE keeps every one; tools/stamp-release.mjs calls stripTree() on the copy
// it is about to publish.
//
// A comment is found by a parser, never by a pattern: a `//` inside a string, a template (every shader here is one) or a
// regular expression is code. Newlines inside a comment stay, so a line number in a bug report is the source's own, and
// so a comment that separated two statements still does. A licence notice (`/*!`, @license, @preserve) stays.
//
// PROVED per file, not assumed: the stripped text is tokenised again and has to give the same tokens, each on the same
// line, or nothing is written. Acceptance; `--check` also runs two controls, which the proof has to refuse.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';

const OPTS = { ecmaVersion: 'latest', sourceType: 'module', locations: true };
const KEEP = /^\/\*!|@license|@preserve|Copyright/;

function read(text) {
  const tokens = [], comments = [];
  acorn.parse(text, { ...OPTS, onToken: tokens, onComment: comments });
  return { tokens, comments };
}
const same = (a, b) => a.type === b.type && a.loc.start.line === b.loc.start.line && a.loc.end.line === b.loc.end.line
  && (a.value instanceof Object ? JSON.stringify(a.value) === JSON.stringify(b.value) : a.value === b.value);

/** Throws unless `after` is the token stream `before` is, line for line. */
export function prove(before, after, name = 'text') {
  const a = Array.isArray(before) ? before : read(before).tokens, b = read(after).tokens;
  if (a.length !== b.length) throw new Error(`${name}: ${a.length} tokens became ${b.length}`);
  for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) throw new Error(`${name}:${a[i].loc.start.line}: a token changed`);
}

export function stripComments(text, name = 'text') {
  const { tokens, comments } = read(text);
  let out = '', at = 0;
  for (const c of comments) {
    const body = text.slice(c.start, c.end);
    if (KEEP.test(body)) continue;
    out += text.slice(at, c.start);
    out += c.type === 'Line' ? '' : body.includes('\n') ? body.replace(/[^\n]+/g, '') : ' ';
    at = c.end;
  }
  out += text.slice(at);
  prove(tokens, out, name);
  return out;
}

/** Every .js of `dir`, in place. A file with nothing to strip is left alone. */
export function stripTree(dir, write = true) {
  const rows = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const p = join(dir, f), before = readFileSync(p, 'utf8'), after = stripComments(before, p);
    if (write && after !== before) writeFileSync(p, after);
    rows.push({ f, before, after });
  }
  return rows;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] !== '--check') { console.error('usage: node tools/strip-comments.mjs --check [dir]'); process.exit(2); }
  const kb = (s) => gzipSync(s).length / 1024;
  let failed = 0;
  const ok = (c, m) => { if (!c) failed++; console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
  const refuses = (a, b) => { try { prove(a, b); return false; } catch { return true; } };

  const tricky = "const u = 'http://x'; // a\nconst g = `// not a comment ${1 /* b */ + 2}`;\nconst r = /[/*]/; /* c\nd */ let z = 1/* e */+2;\n/*! kept */\n";
  const out = stripComments(tricky);
  ok(out.includes("'http://x'") && out.includes('`// not a comment ${1   + 2}`') && out.includes('/[/*]/;') && out.includes('/*! kept */')
    && !/\/\/ a|\bc\n|d \*\/|\be\b/.test(out) && out.split('\n').length === tricky.split('\n').length, 'strings, templates, a regular expression and a licence survive; the lines stay put');
  ok(refuses(tricky, tricky.replace("'http://x'", "'http:")) && refuses("const u = 'http://x';", "const u = 'http:/x';"), 'control: a pattern that eats a string is refused');
  ok(refuses('let a = 1; /* x\n*/ let b = 2;', 'let a = 1;  let b = 2;'), 'control: a line that moved is refused');

  let a = 0, b = 0, main = '';
  try {
    for (const r of stripTree(process.argv[3] ?? 'src', false)) {
      const x = kb(r.before), y = kb(r.after); a += x; b += y;
      if (r.f === 'main.js') main = `; main.js ${x.toFixed(0)} → ${y.toFixed(0)}`;
    }
    ok(b < a, `every module proved: ${a.toFixed(0)} KB gzipped → ${b.toFixed(0)}${main}`);
  } catch (e) { ok(false, e.message); }
  process.exit(failed ? 1 : 0);
}
