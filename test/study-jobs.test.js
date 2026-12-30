'use strict';
// The real jobs in ./jobs/study, through the real maker, with the real programs where they are on this computer: the good ones
// end without a finding, the poor ones are caught. BOB_TEST_PYTHON names a Python that has pandas, scipy and matplotlib.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { job, names, read } = require('./jobs/study/run');
const { engine } = require('../src/main/craft/latex/build');

const programs = require('../src/main/craft/notebook/programs');

const python = !!process.env.BOB_TEST_PYTHON, tex = !!engine();
for (const name of names()) {
  const { tool } = read(name), here = tool === 'latex' ? tex : /-r$/.test(name) ? !!programs.r() : /-octave$/.test(name) ? !!programs.octave() : tool === 'notebook' ? python : true;
  test(name, { skip: here ? false : 'its program is not on this computer' }, async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-job-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const asked = [], { made, sure } = await job(name, { dir, asked });
    assert.ok(sure, 'the wish belongs to this tool');
    assert.ok(made.files.length && made.files.every((f) => fs.statSync(f.path).size > 0));
    if (!/-poor$/.test(name)) return assert.deepEqual(made.findings || [], []);
    const seen = asked.flat().flatMap((m) => m.content.map((c) => c.text || '')).join('\n');
    assert.match(seen, /(?:Nobody has found these sources|numbers are in the text, but in no output|Results that nobody measured|not in the notes|twice|yes or no)/i);
  });
}

test('said to Bob: he asks once, makes it, and it lies in the documents', { skip: python ? false : 'no Python with pandas here' }, async (t) => {
  const { bob, until } = require('./crew-rig'), docs = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-docs-')), asked = [], b = await bob(t), { settings } = b.ctx, { get } = settings;
  const values = { craftPlaces: { python: process.env.BOB_TEST_PYTHON } }, { request, replies } = read('note-sleep');
  t.after(() => fs.rmSync(docs, { recursive: true, force: true }));
  fs.copyFileSync(path.join(__dirname, 'fixtures', 'study', 'sleep.csv'), path.join(docs, 'sleep.csv'));
  Object.assign(settings, { get: (k) => (k in values ? values[k] : get(k)), set: (p) => Object.assign(values, p) });
  const { getPath } = b.ctx.app;
  b.ctx.app.getPath = (n) => (n === 'documents' ? docs : /^(?:userData|temp)$/.test(n) ? getPath.call(b.ctx.app, n) : path.join(docs, 'none'));
  b.ctx.parts.crew.ask = async (q) => (asked.push(q), true);
  b.ctx.parts.craft = require('../src/main/parts/craft')(b.ctx);
  b.answers.push({ re: /Jupyter|notebook/i, replies: [...replies, 'score: 9\nwrong: nothing\ndone It’s ready.', ...replies, 'score: 9\nwrong: nothing\ndone It’s ready.'] });
  for (const n of [1, 2]) {
    await b.talk.submit(request);
    await until(() => b.ctx.parts.craft.list().length === n, 20000);
  }
  assert.equal(asked.length, 1, asked.join('\n'));
  assert.match(asked[0], /Python/);
  const [p] = b.ctx.parts.craft.list();
  assert.ok(p.files.some((f) => /\.ipynb$/.test(f.path) && f.path.startsWith(path.join(docs, 'Bob'))));
  assert.equal(b.requests.length, 0, 'the model that works the screen was not needed');
});
