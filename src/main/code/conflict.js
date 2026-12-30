'use strict';
// Two people changed the same lines: this reads the places that git marks in a file, says in plain words what each side
// wants, settles those where there is only one sensible answer, and puts in what was chosen for the others.
const { hide } = require('./hidden');

const OPEN = /^<{7}(?: (.*))?$/, BASE = /^\|{7}(?: .*)?$/, MID = /^={7}$/, CLOSE = /^>{7}(?: (.*))?$/;

/** @returns { parts: [text | { ours: [], theirs: [], base: null | [], line, a: name of our side, b }], broken } */
function read(text) {
  const lines = text.split('\n'), parts = [];
  let plain = [], at = null, side = '';
  for (const [i, l] of lines.entries()) {
    if (!at && OPEN.test(l)) { if (plain.length) parts.push(plain); plain = []; at = { ours: [], theirs: [], base: null, line: i + 1, a: OPEN.exec(l)[1] || 'ours' }; side = 'ours'; continue; }
    if (at && side === 'ours' && BASE.test(l)) { at.base = []; side = 'base'; continue; }
    if (at && side !== 'theirs' && MID.test(l)) { side = 'theirs'; continue; }
    if (at && side === 'theirs' && CLOSE.test(l)) { at.b = CLOSE.exec(l)[1] || 'theirs'; parts.push(at); at = null; continue; }
    if (at) at[side].push(l); else plain.push(l);
  }
  if (plain.length) parts.push(plain);
  return { parts, broken: !!at };
}
const hunks = (doc) => doc.parts.filter((p) => !Array.isArray(p));

const squeeze = (a) => a.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
/** The answer where there is only one: both did the same, or only one of them did anything at all. */
function plain(h) {
  const a = squeeze(h.ours), b = squeeze(h.theirs);
  if (a === b) return 'ours';
  const was = h.base || h.before; // `before` was looked up in git, where the marks don't tell it
  if (was) { const c = squeeze(was); if (a === c) return 'theirs'; if (b === c) return 'ours'; }
  return '';
}

/** @param how 'ours' | 'theirs' | 'both' | { text }  @returns the lines for that place */
function settled(h, how) {
  if (how?.text !== undefined) return how.text === '' ? [] : how.text.split('\n');
  if (how === 'ours') return h.ours;
  if (how === 'theirs') return h.theirs;
  return [...h.ours, ...h.theirs.filter((l) => !l.trim() || !h.ours.includes(l))];
}

/** Puts the choices in, one for each place in their order; a place without one keeps its marks. */
function join(doc, choices) {
  let n = 0;
  return doc.parts.map((p) => {
    if (Array.isArray(p)) return p;
    const how = choices[n++];
    return how ? settled(p, how) : [`<<<<<<< ${p.a}`, ...p.ours, ...(p.base ? ['||||||| base', ...p.base] : []), '=======', ...p.theirs, `>>>>>>> ${p.b}`];
  }).flat().join('\n');
}

const said = (lines) => { const t = lines.map((l) => l.trim()).filter(Boolean); return !t.length ? 'nothing there' : t.length === 1 ? `“${hide(t[0]).slice(0, 90)}”` : `${t.length} lines, beginning with “${hide(t[0]).slice(0, 60)}”`; };
/** One place in a sentence. @param names { ours, theirs }: what the sides are called, since "ours" is the wrong way round in a rebase */
const tell = (h, names) => `${names.ours} has ${said(h.ours)}, ${names.theirs} has ${said(h.theirs)}`;

/** What the model gets for one file: each place with a few lines around it. */
function brief(name, doc, names) {
  const out = [];
  let n = 0;
  doc.parts.forEach((p, i) => {
    if (Array.isArray(p)) return;
    const before = Array.isArray(doc.parts[i - 1]) ? doc.parts[i - 1].slice(-4) : [], after = Array.isArray(doc.parts[i + 1]) ? doc.parts[i + 1].slice(0, 4) : [];
    out.push(`${name} place ${++n}\n${[...before, `<<<<<<< ${names.ours}`, ...p.ours, ...(p.base || p.before ? ['||||||| before', ...(p.base || p.before)] : []), '=======', ...p.theirs, `>>>>>>> ${names.theirs}`, ...after].join('\n')}`);
  });
  return hide(out.join('\n\n'));
}

/** Reads "place 1: ours", "place 2: both" or "place 3:" with a block. @returns [{ how, why }] */
function answers(reply, count) {
  const out = Array(count).fill(null), text = String(reply).replace(/\r\n/g, '\n');
  for (const m of text.matchAll(/^[ \t]*(?:\*\*)?(?:place )?(\d+)(?:\*\*)?[:.)][ \t]*(?:\*\*)?[ \t]*(ours|theirs|both|new)?\b[ \t]*[-–:,]?[ \t]*([^\n]*)(?:\n[ \t]*```[^\n]*\n([^]*?)\n?^[ \t]*```)?/gim)) {
    const i = m[1] - 1;
    if (i < 0 || i >= count) continue;
    if (m[4] !== undefined && (!m[2] || /new/i.test(m[2]))) out[i] = { how: { text: m[4] }, why: m[3].trim() };
    else if (m[2] && !/new/i.test(m[2])) out[i] = { how: m[2].toLowerCase(), why: m[3].trim() };
  }
  return out;
}

module.exports = { read, hunks, plain, settled, join, tell, brief, answers };
