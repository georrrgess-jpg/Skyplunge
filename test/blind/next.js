'use strict';
// Hands Bob's next letter to whoever plays the model, see ./run.js:   node test/blind/next.js <folder> <id>
// The first call starts the talk. It waits up to 100 seconds; "WAIT" means: call again.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const [root, id] = process.argv.slice(2), at = path.resolve(root, id), has = (f) => fs.existsSync(path.join(at, f));
if (!has('started')) {
  fs.writeFileSync(path.join(at, 'started'), '');
  const out = fs.openSync(path.join(at, 'out.txt'), 'a');
  spawn('xvfb-run', ['-a', path.join(__dirname, '../../node_modules/electron/dist/electron'), '--no-sandbox', path.join(__dirname, 'run.js'), root, id], { detached: true, stdio: ['ignore', out, out], env: { ...process.env, HOME: path.resolve(root, 'home') } }).unref();
}
const end = Date.now() + 100e3;
(function look() {
  for (let n = 1; n < 60; n++) if (has(`${n}.ask.md`) && !has(`${n}.answer.md`)) return console.log(`LETTER ${n}. Write your answer to ${path.join(at, `${n}.answer.md`)}\n\n${fs.readFileSync(path.join(at, `${n}.ask.md`), 'utf8')}`);
  if (has('over.json')) return console.log('OVER');
  if (Date.now() > end) return console.log('WAIT');
  return setTimeout(look, 300);
}());
