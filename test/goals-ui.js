'use strict';
// Every state of the page "Goals", in every look: dark and light, wide and narrow, large text, high contrast, the colours of
// Windows, less motion. Each is looked at for names, sizes, what is cut off, and whether it can be read.
//   node test/goals-ui.js                 only looks
//   BOB_GOALS_SHOTS=folder node …         puts a picture of each there (never into the repository)
//   node test/goals-ui.js draft dark      only what has these words in its name
const fs = require('node:fs');
const path = require('node:path');
const { open, clean, example, tool } = require('./goals-home');

const going = (more) => ({ ...structuredClone(example.going), ...more }), plan = (more) => ({ goals: [], state: { planning: [{ id: 'planned1', title: 'Trip to Lisbon', wish: 'Get me ready for my trip to Lisbon in March', due: { day: '2027-03-16', text: '16 March', left: 26, sure: false, is: 'departure' }, question: '', trouble: '', ...more }] } });
const long = () => { const g = going({ title: 'Getting everything ready for the family reunion at the lake house in Weatherfordshire', done: 'Everybody has a bed, a lift and something to eat, and nobody has to think about Donaudampfschifffahrtsgesellschaft again.' }); g.steps[13].title = 'Ask Bartholomew-Alexander whether the overnight sleeper from Weatherfordshire still runs in the first week of March'; return g; };
const STATES = {
  empty: { goals: [] }, list: { goals: example.goals }, going: { goals: [example.going], state: { jobs: { s4: 'Reading a page about hotels in Alfama' } } },
  draft: { goals: [example.draft], state: { partial: true, cut: ['s3'] } }, done: { goals: [example.done], part: 'birthday' }, planning: plan({}), question: plan({ question: 'Which day do you leave?' }), trouble: plan({ trouble: 'I couldn’t make a good plan just now. I’ve kept your wish; try again on the page.' }),
  room: { goals: [example.going], state: { left: { steps: 2, usd: 0.11 }, moved: { day: '2027-03-11' } } }, paused: { goals: [going({ state: 'paused' })] }, private: { goals: [example.going], state: { hidden: true } }, offline: { goals: [example.going], state: { offline: true } }, resting: { goals: [example.going], state: { awake: false } }, key: { goals: [], state: { key: false } }, unkept: { goals: [example.going], state: { key: false, kept: false } },
  steps: { goals: [example.going], after: async (r) => { await r.k('fold/steps').click(); for (const s of ['s4', 's9', 's14']) await r.k(`step/${s}`).click(); await r.k('fold/steps/done').click(); await r.k('step/s2').click(); } },
  day: { goals: [example.going], after: async (r) => { await r.k('due').click(); await r.k('edit/due').fill('2027-03-12'); await r.p.waitForTimeout(500); } },
  fact: { goals: [example.going], after: async (r) => { await r.k('fact/budget').click(); await r.k('edit/budget').fill('600 euros'); await r.p.waitForTimeout(500); } },
  long: { goals: [long()] },
};
const LOOKS = {
  dark: {}, light: { theme: 'light' }, 'dark-narrow': { width: 420, height: 780 }, 'light-narrow': { theme: 'light', width: 420, height: 780 }, 'light-large': { theme: 'light', width: 1000, settings: { textSize: 200 } }, 'dark-narrow-large': { width: 500, height: 780, settings: { textSize: 200 } },
  contrast: { settings: { contrast: 'high' }, least: 7 }, 'light-contrast': { theme: 'light', settings: { contrast: 'high' }, least: 7 }, still: { reduced: true, settings: { motion: 'less' } }, forced: { colours: 'active' },
};

async function main() {
  if (!tool) return console.log('Playwright is not installed.');
  const only = process.argv.slice(2), shots = process.env.BOB_GOALS_SHOTS;
  let bad = 0, n = 0;
  for (const [state, s] of Object.entries(STATES)) for (const [lookName, l] of Object.entries(LOOKS)) {
    const name = `${state} ${lookName}`;
    if (only.length && !only.every((w) => name.split(/[ -]/).includes(w))) continue;
    const end = [];
    n++;
    try {
      const r = await open({ after: (f) => end.push(f) }, { ...s, ...l });
      if (s.after) await s.after(r);
      if (shots) fs.mkdirSync(shots, { recursive: true }), await r.shot(path.join(shots, `${name.replace(/\W+/g, '-')}.png`), { full: true });
      if (lookName !== 'forced') await clean(r, name, { least: l.least || 4.5 });
      else r.fine();
      console.log('ok', name);
    } catch (e) { bad++; console.log('NOT OK', name, '\n  ', String(e.message).slice(0, 900)); }
    for (const f of end) await f();
  }
  console.log(`${n - bad} of ${n} fine`);
  process.exitCode = bad ? 1 : 0;
}
main();
