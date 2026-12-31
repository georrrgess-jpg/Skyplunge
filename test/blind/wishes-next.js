'use strict';
// Hands in an answer, given on standard input, and prints Bob's next letter; see ./wishes-run.js.
const fs = require('node:fs');
const path = require('node:path');

const dir = path.resolve(process.argv[2]), has = (f) => fs.existsSync(path.join(dir, f)), open = () => { for (let n = 1; n < 2000; n++) if (!has(`${n}.answer.md`)) return n; return 0; };
const given = process.stdin.isTTY ? '' : fs.readFileSync(0, 'utf8').trim();
if (given && has(`${open()}.ask.md`)) {
  const n = open();
  fs.writeFileSync(path.join(dir, `${n}.part`), given);
  fs.renameSync(path.join(dir, `${n}.part`), path.join(dir, `${n}.answer.md`));
}
const end = Date.now() + 90e3;
(function look() {
  const n = open();
  if (has(`${n}.ask.md`)) return console.log(fs.readFileSync(path.join(dir, `${n}.ask.md`), 'utf8'));
  if (has('over')) return console.log('OVER');
  if (Date.now() > end) return console.log('WAIT');
  return setTimeout(look, 100);
}());
