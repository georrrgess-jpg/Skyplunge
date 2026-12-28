'use strict';
// "Do what this video does", measured: 15 written tutorials for five programs, each three times over with the skill that
// is left after the first. The programs are pretended, their menus are the real ones. What the model says is scripted, once
// as one that reads right and once as one that never finds a new name.
//   node test/video-tutorial-bench.js [number of one tutorial, or later]
const { bob } = require('./video-bob');
const { tutorials, later } = require('./video-tutorials');
const { sleep } = require('./rig');
const { hintsIn } = require('../src/main/video/hints');

const until = async (yes, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(5)) if (yes()) return true; return false; };

/** @param knows whether the model finds what goes by another name now  @returns [{ right, of, ok, model, asked, ms }] for each run */
async function runs(x, { knows = true, times = 3 } = {}) {
  const offs = [], t = { after: (fn) => offs.push(fn), mock: {} }, { world, now = {} } = x;
  const b = await bob(t, {
    world: { title: `${world.name} - ${world.program}`, bar: world.bar, windows: world.windows, keys: { ...world.keys, ...x.keys } }, program: world.program, exe: world.exe, name: world.name,
    film: { title: x.title, length: x.said.at(-1)[0] + 12, rows: x.said.map(([at, w], i) => [at, Math.min(at + 7, x.said[i + 1]?.[0] ?? at + 7), w]) },
    model: ({ instructions, text }) => {
      if (/list of steps/.test(instructions)) return { title: x.title, program: world.program, version: x.version, web: false, file: 'file', steps: x.steps };
      if (/nothing goes by that name/.test(instructions)) {
        const q = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)), to = now[q.video_calls_it.split(' > ').at(-1)];
        const at = knows && to ? q.here.findIndex((h) => h.replace(/^\d+ /, '') === to) : -1;
        return at >= 0 ? { pick: at + 1, sure: true } : { pick: 0, sure: false };
      }
      if (/Two pictures/.test(instructions)) return { same: true, see: [], why: '' };
      return null;
    },
  });
  const { lesson } = b, out = [], steps = () => b.asked.length;
  let asked = 0;
  // The user: takes the value of the video, does what only a hand can, and shows him what he can't find.
  const user = async () => {
    for (let last = null; !user.over; await sleep(5)) {
      const w = lesson.waiting;
      if (!w || w === last) continue;
      last = w;
      if (w.kind === 'taste') lesson.answer({ kind: 'value', value: w.step.value });
      else if (w.kind === 'hand') lesson.answer({ kind: 'done' });
      else { asked++; const to = now[w.step.label]; lesson.answer(w.kind === 'missing' ? (to ? { kind: 'name', name: to } : { kind: 'skip' }) : { kind: 'fine' }); }
    }
  };
  const going = user();
  let dead = '';
  for (let n = 0; n < times && !dead; n++) {
    b.deeds.length = 0;
    asked = 0;
    const t0 = Date.now(), before = steps();
    try {
      if (!n) { await b.say('do what this video does', () => lesson.phase === 'list'); lesson.changed(); }
      const read = steps() - before;
      void b.say(n ? 'do my bench skill' : 'start', () => true).catch(() => {});
      await until(() => lesson.phase === 'running', 4000);
      const over = await until(() => ['done', 'stopped'].includes(lesson.phase), 60000);
      await sleep(60);
      b.settle();
      const right = same(b.deeds, x.want);
      out.push({ right, of: x.want.length, ok: over && lesson.phase === 'done' && right === x.want.length && b.deeds.length === x.want.length, model: steps() - before - (n ? 0 : read), read: n ? 0 : read, asked, ms: Date.now() - t0, deeds: [...b.deeds], note: lesson.note });
      if (!n) { await until(() => /keep this as a skill/.test(b.last()), 3000); await b.say('yes, call it bench skill'); }
    } catch (e) { dead = e.message; out.push({ right: 0, of: x.want.length, ok: false, model: 0, read: 0, asked, ms: Date.now() - t0, deeds: [...b.deeds], note: dead }); }
  }
  user.over = true;
  await going;
  offs.forEach((f) => f());
  return out;
}
/** How many of the wanted deeds were done, in their order. */
function same(done, want) {
  let i = 0;
  for (const d of done) if (d === want[i]) i++;
  return i;
}
/** How many of the steps that a video names are found in its words on the PC, before any model. */
function drafts(list) {
  let found = 0, all = 0;
  for (const x of list) {
    const hints = hintsIn(x.said.map(([at, text]) => ({ at, to: at + 6, text })));
    for (const s of x.steps) { all++; if (hints.some((h) => Math.abs(h.at - s.at) < 7)) found++; }
  }
  return [found, all];
}

if (require.main === module) (async () => {
  const more = process.argv[2] === 'later', list = (more ? later : tutorials)().filter((x) => x.world.bar), only = !more && process.argv[2] && Number(process.argv[2]);
  console.log(`${list.length} tutorials; places of steps found in the words alone: ${drafts(list).join(' of ')}`);
  for (const knows of [true, false]) {
    console.log(`\n${knows ? 'a model that finds the new names' : 'a model that finds none: he has to ask'}`);
    const sum = [0, 1, 2].map(() => ({ ok: 0, right: 0, of: 0, model: 0, asked: 0 }));
    for (const [i, x] of list.entries()) {
      if (only && only !== i + 1) continue;
      const r = await runs(x, { knows });
      r.forEach((o, n) => { sum[n].ok += o.ok; for (const k of ['right', 'of', 'model', 'asked']) sum[n][k] += o[k]; });
      console.log(`${String(i + 1).padStart(2)} ${x.world.program.padEnd(19)} ${(x.version + (x.old ? ' old' : '')).padEnd(9)} ${x.title.padEnd(34)} ${r.map((o) => `${o.ok ? 'ok  ' : 'FAIL'} ${o.right}/${o.of} model ${o.model} asked ${o.asked} ${(o.ms / 1000).toFixed(1)}s`).join('  |  ')}`);
      if (process.env.BOB_MISSED) r.forEach((o, n) => !o.ok && console.log(`   run ${n + 1}: ${o.note}\n     did  ${o.deeds.join(' ; ')}\n     want ${x.want.join(' ; ')}`));
    }
    sum.forEach((s, n) => console.log(`run ${n + 1}: ${s.ok} of ${only ? 1 : list.length} through and right, ${s.right} of ${s.of} steps, ${s.model} questions to the model, ${s.asked} to the user`));
  }
  process.exit(0);
})();
module.exports = { runs, drafts };
