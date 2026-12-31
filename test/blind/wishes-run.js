'use strict';
// The blind test for wishes: a small model that knows nothing of Bob gets exactly what Bob would send, word for word, and its
// answers go through the real agent on the pretend desktop of ../steady-world.js with the programs of ./meaning/programs.js.
// Whether a wish came true is told from the programs. No key and no network.
//
//   node test/blind/wishes-run.js <folder> tuned|held 0,1,2     works the wishes one after the other; letters lie in <folder>
//   node test/blind/wishes-next.js <folder> [<<'END' … END]     hands in an answer and prints the next letter
//
// The picture of the screen is told in words, as whoever answers sees only text: what is in it, with its place.
process.env.BOB_TEST = 'whole';
const fs = require('node:fs');
const path = require('node:path');
const { play } = require('./meaning/play');
const wishes = require('./meaning/wishes');

const [root, set, ids] = process.argv.slice(2), dir = path.resolve(root), HOURS = 2 * 3600e3;
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
fs.mkdirSync(dir, { recursive: true });
let n = 0;
async function ask(letter) {
  n++;
  fs.writeFileSync(path.join(dir, `${n}.tmp`), letter);
  fs.renameSync(path.join(dir, `${n}.tmp`), path.join(dir, `${n}.ask.md`));
  const file = path.join(dir, `${n}.answer.md`), end = Date.now() + HOURS;
  while (!fs.existsSync(file)) { if (Date.now() > end) throw new Error('nobody answered'); await wait(120); }
  return fs.readFileSync(file, 'utf8');
}
(async () => {
  const all = [];
  for (const i of ids.split(',').map(Number)) {
    all.push(await play(wishes[set][i], `${set}${i}`, ask).catch((e) => ({ id: `${set}${i}`, error: e.stack, parts: wishes[set][i].parts.map(() => false), never: [] })));
    fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(all, null, 1));
  }
  fs.writeFileSync(path.join(dir, 'over'), '');
  process.exit(0);
})();
