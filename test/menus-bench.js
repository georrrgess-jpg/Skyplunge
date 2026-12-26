'use strict';
// Fifteen typical menu wishes in a pretend program: name by name with `press`, and in one line with `menu`.
//   node test/menus-bench.js
// Counts what the model has to write, the clicks of the mouse, and whether one call was enough.
const { desk } = require('./aim-rig');
const { program, EDITOR, RIBBON, TREE_OF, FILES, HAMBURGER } = require('./pretend-menus');

const E = { bar: EDITOR }, R = { tabs: RIBBON }, T = { tree: TREE_OF }, F = { items: FILES }, H = { buttons: HAMBURGER };
// [wish, program, name by name, in one line, what has to be chosen in the end]
const WISHES = [
  ['export as PDF', E, ['press File', 'press Export', 'press PDF document'], 'menu File > Export > PDF', '&File > Export > PDF document'],
  ['save under another name', E, ['press File', 'press Save As'], 'menu File > Save as', '&File > Save &As...\tCtrl+Shift+S'],
  ['find a word', E, ['press Edit', 'press Find'], 'menu Edit > Find', '&Edit > Find...\tCtrl+F'],
  ['zoom in', E, ['press View', 'press Zoom', 'press Zoom In'], 'menu View > Zoom > Zoom in', '&View > Zoom > Zoom In\tCtrl+Plus'],
  ['hide the status bar', E, ['press View', 'press Status Bar'], 'menu View > Status bar = off', '&View > Status Bar'],
  ['word wrap on', E, ['press Format', 'press Word Wrap'], 'menu Format > Word wrap = on', 'F&ormat > Word Wrap'],
  ['status bar on, which it is', E, ['press View', 'press Status Bar'], 'menu View > Status bar = on', ''],
  ['landscape', R, ['press Layout', 'press Orientation', 'press Landscape'], 'menu Layout > Orientation > Landscape', 'Layout > Orientation > Landscape'],
  ['a picture from this PC', R, ['press Insert', 'press Pictures', 'press This Device'], 'menu Insert > Pictures > This device', 'Insert > Pictures > This Device...'],
  ['tabs and indents of the editor', T, ['press Editor', 'press Advanced', 'press Tabs and indents'], 'menu Editor > Advanced > Tabs and indents', 'Editor > Advanced > Tabs and indents'],
  ['properties of a file', F, ['right report.docx', 'press Properties'], 'menu on report.docx > Properties', 'report.docx > Show more options > Properties'],
  ['rename a file', F, ['right plan.xlsx', 'press Rename'], 'menu on plan.xlsx > Rename', 'plan.xlsx > Rename'],
  ['developer tools', H, ['press Settings and more', 'press More tools', 'press Developer tools'], 'menu More tools > Developer tools', 'Settings and more > More tools > Developer tools'],
  ['print, which is in the menu', H, ['press Print'], 'menu Print', 'Settings and more > Print'],
  ['an export that is not there', E, ['press File', 'press Export', 'press Spreadsheet'], 'menu File > Export > Spreadsheet', ''],
];

async function run(t, [, what, , , right], lines) {
  const r = await desk(t, []), p = program(r, { ...structuredClone(what), lag: 90 });
  const from = Date.now(), sent = await r.run(...lines);
  return { lines: lines.length, clicks: r.log.filter((l) => /^(?:left|right|double) /.test(l)).length, ms: Date.now() - from, right: p.chosen.join() === right && !p.levels.length, sent };
}

async function main() {
  const cleanUps = [], t = { after: (fn) => cleanUps.push(fn), mock: { method() {} } };
  const sum = { before: [0, 0, 0, 0], after: [0, 0, 0, 0] };
  for (const w of WISHES) {
    const row = [];
    for (const [k, lines] of [['before', w[2]], ['after', [w[3]]]]) {
      const got = await run(t, w, lines);
      [got.lines, got.clicks, got.ms, got.right ? 1 : 0].forEach((n, i) => (sum[k][i] += n));
      row.push(`${got.lines} lines ${got.clicks} clicks ${String(got.ms).padStart(4)} ms ${got.right ? 'right' : 'WRONG'}`);
    }
    console.log(w[0].padEnd(32), row[0].padEnd(36), row[1]);
  }
  for (const [k, [lines, clicks, ms, right]] of Object.entries(sum)) console.log(`${k.padEnd(7)} ${lines} lines, ${clicks} clicks, ${ms} ms, ${right} of ${WISHES.length} right in one call`);
  for (const fn of cleanUps) await fn();
  return sum;
}

if (require.main === module) main().then(() => process.exit(0), (e) => (console.error(e), process.exit(1)));
module.exports = { main, WISHES };
