'use strict';
// Hands over the next letter that nobody has answered, see ./letters.js:   node test/blind/master/next.js FOLDER [PART/PARTS]
// Waits up to 100 seconds; "WAIT" means: call again. "OVER" once the file `over` lies in the folder. With PART/PARTS
// several can answer side by side: each one gets the talks of its share.
const fs = require('node:fs');
const path = require('node:path');

const [dir, share = '1/1'] = process.argv.slice(2), [part, parts] = share.split('/').map(Number), end = Date.now() + 100e3;
const mine = (f) => [...f.split('.')[0]].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7) % parts === part - 1;
(function look() {
  const all = new Set(fs.readdirSync(dir)), f = [...all].filter((x) => x.endsWith('.ask.md') && mine(x) && !all.has(x.replace('.ask.', '.answer.'))).sort()[0];
  if (f) return console.log(`LETTER ${f}. Write your answer to ${path.join(dir, f.replace('.ask.', '.answer.'))}\n\n${fs.readFileSync(path.join(dir, f), 'utf8')}`);
  if (all.has('over')) return console.log('OVER');
  if (Date.now() > end) return console.log('WAIT');
  return setTimeout(look, 300);
}());
