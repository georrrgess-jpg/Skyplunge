'use strict';
// Looking ahead: the model writes a whole known route in one reply. These lines
// make sure that each part of it only runs on the screen it was meant for.

const { clear, lies } = require('../carry');
const { inView } = require('../whats-there');
const { again } = require('../again');
const { boxGone, goOn, keepOn } = require('../steps/waiting');

const times = { expect: 6000, look: 1500, start: 18000, peek: 500, slow: 20000, box: 3000 }; // from `peek` on he looks for a box in the way beside the waiting, after `look` he checks whether a box is in the way; `start` is for a program that has just been opened, `slow` for a page as long as its wheel turns, `box` for a box to close once its button was pressed

const words = (s) => s.split('|').map((n) => n.trim().replace(/^["'“]|["'”]$/g, '')).filter(Boolean).slice(0, 5);
const quoted = (names) => names.map((n) => `“${n}”`).join(' or ');

/** "Reject all | Decline: press Reject all" to the words and the command, which starts after the first colon that has one behind it. */
function condition(rest, op) {
  const { parseLine } = require('../parser');
  let problem = null;
  for (const m of rest.matchAll(/:\s+(?=\S)/g)) {
    const names = words(rest.slice(0, m.index));
    const line = rest.slice(m.index + m[0].length);
    if (!names.length) continue;
    if (/^press\s*$/i.test(line)) return { names, then: { op: 'press', names } }; // the one that is there
    try {
      const then = parseLine(line);
      if (then) return { names, then };
    } catch (e) {
      if (!/^unknown command/.test(e.message)) problem = e;
    }
  }
  throw problem || new Error(`${op} needs words, a colon and a command, such as "${op} Reject all: press Reject all"`);
}

const conditional = (wanted) => ({
  parse: (rest) => condition(rest, wanted ? 'if' : 'unless'),
  describe: () => '',
  // Whatever it does goes through execute() like any other line, with the same checks.
  run: async (agent, { names, then }, { batch, signal }) => {
    if ((await agent.glance(names, signal)) === wanted) await agent.execute(then, batch);
    else batch.unmet = true; // so an `else` on the next line applies
  },
});

const ops = {
  expect: {
    quiet: true,
    parse: (rest) => {
      const names = words(rest);
      if (!names.length) throw new Error('expect needs words that the next screen shows');
      return { names };
    },
    describe: (cmd) => `Waiting for “${cmd.names[0].slice(0, 28)}”`,
    run: async (agent, { names }, { batch, signal }) => {
      batch.touched = true;
      batch.settled = false; // the words may be there before the rest of the page is
      const soon = Math.min(times.look, times.expect / 2), { pressed } = agent;
      const peek = Math.min(times.peek, soon / 2);
      await boxGone(agent, names, signal, times.box);
      if (await agent.awaited(names, signal, { max: peek, fresh: true })) return;
      const rest = agent.awaited(names, signal, { max: soon - peek });
      const box = await Promise.race([rest.then((yes) => !yes), lies(agent).then((there) => (there ? true : rest.then((yes) => !yes)), () => rest.then((yes) => !yes))]);
      rest.catch(() => {}); // nobody asks it any more once there is a box
      if (!box) return;
      if ((await clear(agent, batch)) && (await goOn(agent, batch, names, { pressed, soon }, signal))) return;
      // Where nothing at all has moved since the last press, it is done once more another way.
      let left = times.expect - soon;
      for (let i = 0; i < 2 && (await again(agent, batch)); i++, left = Math.max(soon, left - soon)) if (await agent.awaited(names, signal, { max: soon })) return;
      if (await keepOn(agent, names, { pressed, left, soon, slow: times.slow }, signal)) return;
      // A large program may take that long to show anything at all. As long as nothing new is in front, it is still on its way.
      const { starting } = batch, waiting = () => !!starting && agent.input.foregroundTitle() === starting.title;
      while (waiting() && Date.now() - starting.at < times.start) if (await agent.awaited(names, signal, { max: 400 })) return;
      if (starting && !waiting() && Date.now() - starting.at >= times.expect && (await agent.awaited(names, signal, { max: times.expect / 2 }))) return;
      const title = agent.input.foregroundTitle().slice(0, 80);
      throw Object.assign(new Error(`Expected ${quoted(names)}, but it has not come up in ${times.expect / 1000} seconds${title ? `; “${title}” is in front` : ''}.${await inView(agent)} Go on from what the screen shows now.`), { pushedBack: true, missing: true, waited: true });
    },
  },
  if: conditional(true),
  unless: conditional(false),
  // Batch in agent.js deals with this line itself: it belongs to the one before.
  else: {
    quiet: true,
    parse: (rest) => ({ then: require('../parser').parseLine(rest.replace(/^[:,]\s*/, '')) }),
    describe: () => '',
    run: async () => {},
  },
};

module.exports = {
  order: 10,
  brief: `expect WORDS | WORDS   go on as soon as the next screen shows one of these. If none comes, the rest of the call is dropped and you see why
if WORDS: COMMAND      only if these words are in view, for what may get in the way. Also: unless WORDS: COMMAND
else COMMAND           on the line after an \`if\` or a step that may fail: runs only when that one did not. Saves a call`,
  section: `A route in one call:
open outlook.com/calendar
if Accept: press Accept
expect New event
press New event
expect Add a title
type Dentist`,
  ops,
  times,
};
