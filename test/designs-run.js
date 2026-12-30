'use strict';
// Renders the designs in test/picture-designs, written as a model would write them, and tells what the critic finds:
//   node test/designs-run.js FOLDER [names …]
const fs = require('fs');
const path = require('path');
const stage = require('./design-stage');
const { read } = require('../src/main/craft/source');

const PHOTO = process.env.PHOTO || path.join(require('os').homedir(), 'Pictures', 'miso.jpg'); // any picture will do
const DIR = path.join(__dirname, 'picture-designs');
/** One of them as { request, title, options, source }, read in the way in which the answer of a model is read. */
function design(name) {
  const text = fs.readFileSync(path.join(DIR, name), 'utf8').replaceAll('{PHOTO}', PHOTO), request = /^request: (.*)$/m.exec(text)[1], from = text.search(/^<(?:style|page)/m);
  const r = read(`${text.slice(0, from)}\`\`\`html\n${text.slice(from).trimEnd()}\n\`\`\``);
  return { request, title: r.title, options: r.options, source: r.source };
}
const names = () => fs.readdirSync(DIR).filter((f) => f.endsWith('.txt')).sort();

async function make(name, dir, whole = false) {
  const tool = require('../src/main/craft/tools/picture'), critic = require('../src/main/critic'), d = design(name), wrong = tool.check(d.source, { options: d.options });
  if (wrong.length) return { d, wrong };
  fs.mkdirSync(dir, { recursive: true });
  const made = await tool.make({ ...d, dir, step() {} });
  if (whole) Object.assign(made, { files: (await tool.finish({ ...d, dir: (fs.mkdirSync(path.join(dir, 'whole'), { recursive: true }), path.join(dir, 'whole')), step() {} })).files });
  return { d, wrong, made, local: critic.measure({ kind: 'picture', request: d.request, made, source: d.source }) };
}

module.exports = { PHOTO, design, names, make, DIR };

if (require.main === module) (async () => {
  require('../src/main/craft/picture/stage').start = stage.start;
  const [out, ...some] = process.argv.slice(2), all = names().filter((n) => !some.length || some.some((s) => n.includes(s)));
  await Promise.all([0, 1, 2].map(async (k) => {
    for (let i = k; i < all.length; i += 3) {
      const n = all[i], dir = path.join(out, n.replace('.txt', '')), at = Date.now();
      try {
        const { wrong, made, local } = await make(n, dir, !!process.env.WHOLE);
        console.log(`\n${n} ${Date.now() - at} ms ${wrong.length ? `\n  WRONG ${wrong.join('\n  WRONG ')}` : `score ${local.score}\n  ${made.files.map((f) => `${path.basename(f.path)} ${Math.round(fs.statSync(f.path).size / 1024)} KB`).join(', ')}${local.findings.map((f) => `\n  ${f.grave ? '!!' : ' -'} ${f.what}. ${f.fix}`).join('')}`}`);
      } catch (e) { console.log(`\n${n} FAILED ${e.stack}`); }
    }
  }));
  await stage.close();
  process.exit(0);
})();
