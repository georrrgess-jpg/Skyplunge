'use strict';
// Looking ahead: the model writes a whole known route in one reply. These lines
// make sure that each part of it only runs on the screen it was meant for.

const EXPECT_MS = 6000;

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
      if (await agent.awaited(names, signal, { max: EXPECT_MS, fresh: true })) return;
      const title = agent.input.foregroundTitle().slice(0, 80);
      throw Object.assign(new Error(`Expected ${quoted(names)}, but it has not come up in ${EXPECT_MS / 1000} seconds${title ? `; “${title}” is in front` : ''}. Go on from what the screen shows now.`), { pushedBack: true });
    },
  },
  if: conditional(true),
  unless: conditional(false),
};

module.exports = {
  order: 10,
  brief: `expect WORDS | WORDS   go on as soon as the next screen shows one of these. If it does not come, the rest of the call is dropped and you see why
if WORDS: COMMAND      only if these words are in view. For what may get in the way: if Reject all: press Reject all. Also: unless WORDS: COMMAND`,
  section: `# Looking ahead
When you know the route, write all of it in one call, across screens. Go by address, keys and \`press\`, and put an \`expect\` with words that only the new screen has before the lines that need it:
open youtube.com/results?search_query=lofi
if Reject all: press Reject all
expect lofi
key tab enter
Stop early only where you must look in order to decide.`,
  ops,
};
