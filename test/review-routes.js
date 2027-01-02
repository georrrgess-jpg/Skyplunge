'use strict';
// Sends sentences through the real way they go in the app, for ./review-routes.test.js: who takes each of them, what is
// begun beside it, and whether the paid model is asked. Also in the moments that came with 9.0: something has just been
// made in a program, or is being made. An older version of Bob can be asked the same, to see what a change has moved:
//   node test/review-routes.js /folder/of/the/other/bob
// writes down every sentence of corpus/review-routes.json that goes to somebody else there.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const MADE = {
  music: ['Night drive', 'make a lo-fi beat', 'wav'], picture: ['Jazz night', 'make a poster for our jazz night', 'png'], slides: ['Volcanoes', 'make a presentation about volcanoes', 'pptx'],
  blender: ['Fox', 'model a fox in Blender', 'png'], film: ['Holiday', 'make a film of my holiday clips', 'mp4'], program: ['Memory', 'make a memory game', 'html'], notebook: ['Penguins', 'analyse penguins.csv', 'ipynb'],
  latex: ['Pendulum', 'write a lab report in LaTeX about a pendulum', 'pdf'], shape: ['Stand', 'design a phone stand to 3D print', 'stl'], audio: ['Episode', 'clean up my recording', 'mp3'],
};
/** "{12 June}" with the weekday that it has the next time it comes. */
const dated = (line) => line.replace(/\{(\d+) (\w+)\}/, (_, d, month) => {
  const now = new Date(), at = new Date(`${d} ${month} ${now.getFullYear()} 23:59`);
  if (at < now) at.setFullYear(now.getFullYear() + 1);
  return `${at.toLocaleDateString('en-US', { weekday: 'long' })} ${d} ${month}`;
});
const MOMENT = /^\[(made|making):(\w+)\] /;

/** @param root the folder of the Bob that is asked  @returns ask(t, line) -> 'who' or 'who+what is begun', such as 'crew+slides+think', and what he said */
function asker(root) {
  const all = require(path.join(root, 'test/all-parts')), { everyone } = all;
  let moment = null, begun = null;
  // ./routes.js takes it from there, so that this has to stand before it is loaded.
  all.everyone = async (t, options) => {
    const [now, list] = [moment, begun];
    moment = begun = null;
    const b = await everyone(t, options), { jobs } = b.talk, { craft } = b.parts, aside = jobs.aside.bind(jobs);
    jobs.aside = (text, x = {}) => (list.push(x.mark?.tool || x.kind || (x.work ? 'web' : 'think')), aside(text, x));
    // No file of theirs lies here, so he asks which one before he begins. Whose question it is, is known all the same.
    const { lacking } = b.parts, before = lacking?.before;
    if (lacking) lacking.before = async (tool, ...more) => { const got = await before(tool, ...more); if (lacking.open?.kind === 'file' && got) list.push(tool.key), (list.asked = true); return got; };
    if (craft) craft.craft.finder.where = async () => null; // whatever is on this computer: with the program the job would be told as well
    if (now) {
      const [title, text, ext] = MADE[now.tool];
      if (now.how === 'making') jobs.asides.push({ id: 'side-90', title, text, state: 'background', own: false, by: 'them', kind: craft ? 'craft' : 'think', tool: now.tool, after: [], group: 0, since: Date.now(), spent: { usd: 0, searches: 0, going: true } });
      else if (craft) {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-made-')), file = path.join(dir, `made.${ext}`);
        t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
        fs.writeFileSync(file, 'x');
        await craft.shelf.put({ tool: now.tool, title, request: text, source: '{}', files: [{ path: file, what: 'it' }] });
      }
    }
    return b;
  };
  const { ask } = require(path.join(root, 'test/routes'));
  return async (t, row) => {
    const line = dated(row);
    const m = MOMENT.exec(line), list = [];
    [moment, begun] = [m && { how: m[1], tool: m[2] }, list];
    const got = await ask(t, m ? line.slice(m[0].length) : line, { direct: 'spoken' }), last = got.all.at(-1);
    // The hand behind the windows is only the way there, see ./all-parts.js; what it was given says more.
    const who = [list.asked && got.who === 'craft' ? '' : got.who === 'web' && list.length && list[0] !== 'web' ? got.all.find((x) => x === 'crew') || '' : got.who, ...list, /^(?:agent|question)$/.test(last) ? last : ''];
    return { who: [...new Set(who.filter(Boolean))].join('+') || 'nobody', said: got.said, asks: got.asks };
  };
}

/** Many of them, some at a time. @returns the answers in the same order */
async function askAll(ask, t, lines) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { for (let n; (n = i++) < lines.length;) out[n] = await ask(t, lines[n]).catch((e) => ({ who: `broken: ${e.message}` })); }));
  return out;
}

module.exports = { asker, askAll };

if (require.main === module) {
  const root = path.resolve(process.argv[2] || path.join(__dirname, '..')), rows = Object.values(require('./corpus/review-routes.json')).filter(Array.isArray).flat();
  require(path.join(root, 'test/own-home'));
  require('node:test').test('the other Bob', { timeout: 600000 }, async (t) => {
    t.setMaxListeners?.(0);
    const got = await askAll(asker(root), t, rows.map(([line]) => line));
    got.forEach((g, n) => { if (g.who !== rows[n][1]) console.log(`${rows[n][0]}: ${rows[n][1]} here, ${g.who} there`); });
  });
}
