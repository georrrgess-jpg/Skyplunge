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
