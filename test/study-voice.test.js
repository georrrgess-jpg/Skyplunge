'use strict';
// Formulas, graphs and cards by voice: what is copied is exactly what was said, nothing is opened or changed without a reason,
// and what is not surely mathematics is left to others.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { everyone } = require('./all-parts');
const { understand, heard } = require('../src/main/craft/study/phrases');

async function bob(t, { known = false, yes = true, there = { ok: true }, project = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-formulas-')), asked = [], opened = [], taken = [], board = { text: 'before' };
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const b = await everyone(t, { real: true, without: ['formulas'] });
  let skill = null;
  const ctx = { ...b.ctx, clipboard: { writeText: async (s) => { board.text = s; } }, openLink: async (u) => { opened.push(u); }, shell: { openPath: async (f) => (opened.push(f), '') },
    agent: { ...b.ctx.agent, askApproval: async (q) => (asked.push(q), { yes }) }, app: { getPath: (n) => (n === 'documents' ? dir : path.join(dir, n)) }, parts: { craft: { list: () => (project ? [project(dir)] : []) } },
    talk: { daily: {}, use: (s) => { skill = s; } }, formulas: { known: async () => known, connect: { there: async () => there, importInto: async (f) => (taken.push(f), { ok: true, said: 'Anki has 3 new cards.' }) } } };
  require('../src/main/parts/formulas')(ctx);
  return { dir, asked, opened, taken, board, b, match: (s) => skill.match(s, {}), say: async (s) => { const m = skill.match(s, {}); assert.ok(m, s); return m.run(); } };
}

test('one formula is copied, and the reading that was taken is said', async (t) => {
  const { say, board, match, opened } = await bob(t);
  let r = await say('write E equals m c squared in LaTeX');
  assert.equal(board.text, 'E = mc^2');
  assert.match(r.answer, /^It is copied as LaTeX\.\n\n`E = mc\^2`$/);
  r = await say('give me the latex for the integral from zero to pi of sine x squared');
  assert.equal(board.text, '\\int_0^{\\pi} \\sin\\left(x^2\\right)\\,dx');
  assert.match(r.voice, /The power is on x/);
  await say('how do I write the quadratic formula in latex?');
  assert.equal(board.text, 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
  assert.match((await say('put x plus 1 over 2 in latex')).voice, /Only the last part stands above the line/);
  for (const s of ['write a paper in latex', 'latex for a table', 'turn my notes into latex', 'what is latex', 'write my CV in LaTeX', 'fix the latex of this file', 'integral from zero to one of x']) assert.equal(match(s), null, s);
  assert.deepEqual(opened, []);
});

test('in a longer wish only what is announced as mathematics is taken', () => {
  assert.deepEqual(heard('write a lab report about pendulums with the formula T equals two pi times the square root of l over g and a table').map((f) => f.latex), ['T = 2\\pi \\cdot \\sqrt{\\frac{l}{g}}']);
  assert.deepEqual(heard('a worksheet about the integral from zero to pi of sine x and its area').map((f) => f.latex), ['\\int_0^{\\pi} \\sin x\\,dx']);
  assert.deepEqual(heard('write a paper about the sum of all fears, with 3 sources'), []);
  assert.equal(understand('write a report on the formula one season in latex'), null);
});

test('a graph for Desmos is copied and the page opens; GeoGebra gets a file', async (t) => {
  const a = await bob(t);
  let r = await a.say('graph sine of 2 x in desmos');
  assert.equal(a.board.text, 'y=\\sin\\left(2x\\right)');
  assert.deepEqual(a.opened, ['https://www.desmos.com/calculator']);
  assert.match(r.voice, /press Ctrl\+V, and the graph is there/);
  await a.say('graph sine of 2 x in geogebra');
  r = await a.say('graph sine of 2 x in geogebra');
  const files = fs.readdirSync(path.join(a.dir, 'Bob'));
  assert.equal(files.length, 2, 'the first one is not written over');
  assert.ok(files.every((f) => /^Graph .*\.ggb$/.test(f)) && fs.readFileSync(path.join(a.dir, 'Bob', files[0])).subarray(0, 2).toString() === 'PK');
  assert.match(r.voice, /opening in your browser/);
  const c = await bob(t, { known: true });
  assert.match((await c.say('draw a circle with radius 3 in geogebra')).voice, /^The graph is opening in GeoGebra\. Nothing was said about its centre/);
  assert.match(c.opened[0], /\.ggb$/);
  for (const s of ['open desmos', 'draw a cat', 'what is geogebra', 'plot my data in python', 'show me a graph of my sales']) assert.equal(a.match(s), null, s);
});

test('cards go into Anki only after a question, and only the ones that are meant', async (t) => {
  const deck = (at) => (dir) => { const f = path.join(dir, 'Cells.apkg'); fs.writeFileSync(f, 'x'); return { id: '1', tool: 'cards', title: 'Cells', at, files: [{ path: f }] }; };
  const a = await bob(t, { project: deck(Date.now()) });
  assert.equal((await a.say('put them into Anki')).answer, 'Anki has 3 new cards.');
  assert.deepEqual(a.asked, ['Put the cards “Cells” into your Anki?']);
  const no = await bob(t, { project: deck(Date.now()), yes: false });
  assert.match((await no.say('import the deck to my anki')).answer, /stays as it is/);
  assert.deepEqual(no.taken, []);
  const old = await bob(t, { project: deck(Date.now() - 864e5) });
  assert.equal(old.match('put them into anki'), null);
  assert.ok(old.match('put my cards into anki'));
  const shut = await bob(t, { project: deck(Date.now()), there: { ok: false, why: 'Open Anki first.' } });
  assert.equal((await shut.say('put them into anki')).answer, 'Open Anki first.');
  assert.deepEqual(shut.asked, [], 'nothing is asked that cannot be done');
  assert.equal((await bob(t)).match('put them into anki'), null);
});
