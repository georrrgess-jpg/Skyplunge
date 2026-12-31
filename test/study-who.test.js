'use strict';
// Who gets a wish when all of Bob's parts listen: what is for a notebook, LaTeX or cards must get there, past everybody before.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { everyone } = require('./all-parts');

// The wishes stand in the tests of the three tools; here only the way there is tried.
const from = (file, name) => { const src = fs.readFileSync(path.join(__dirname, file), 'utf8'); return name === 'FOR' ? new RegExp('const FOR = `([^`]+)`').exec(src)[1].split('\n') : Function(`return ${/const yes = (\[[^]*?\]);\n/.exec(src)[1]}`)(); };

test('every wish arrives at its own tool', async (t) => {
  const b = await everyone(t, { real: true }), { talk } = b.ctx, missed = [];
  for (const [key, list] of [['notebook', from('craft-notebook.test.js')], ['latex', from('craft-latex.test.js')], ['cards', from('craft-cards.test.js', 'FOR')]]) {
    for (const said of list) {
      const first = talk.skills.find((s) => { try { return s.match(said, {}); } catch { return false; } });
      const name = Object.entries(talk.daily || {}).find(([, s]) => s === first)?.[0] || first?.brief || 'nobody', tool = name === 'craft' ? b.parts.craft.craft.wanted(said)?.key : first?.part === 'crew' ? b.parts.crew.partsOf(said).parts.find((p) => p.kind === `craft:${key}`)?.kind.slice(6) : ''; // "one in LaTeX and one in Word" are two jobs, each with its own tool
      if (tool !== key) missed.push(`${key}: “${said}” goes to ${tool || name}`);
    }
  }
  assert.deepEqual(missed, []);
});
