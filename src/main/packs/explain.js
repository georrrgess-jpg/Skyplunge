'use strict';
// Explanations that play on the board, and "show me how" on the screen itself.
// The model writes what is said and a few words for each picture; drawing, timing,
// waiting for clicks and everything the user does with it happen on this machine.

const need = (agent) => {
  if (!agent.explainer) throw new Error('the board is not available');
  return agent.explainer;
};
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Lights up the thing to click, says what to do, and waits until they have. */
async function guide(agent, { names, words }, { batch, signal }) {
  const show = need(agent);
  // Until their last click has had its effect, the next thing may not be there.
  const hit = await agent.findNamed(names, signal, { tries: 36 });
  show.spot(hit, words);
  if (words) agent.emit('caption', { kind: 'say', text: words });
  agent.watching = true; // their hand on the mouse is what is wanted now
  let how;
  try {
    how = await show.clicked(hit, signal);
  } finally {
    agent.watching = false;
    if (how !== 'there') show.dark(false);
  }
  batch.touched = true;
  if (how === 'there') return;
  batch.wantsAll = true;
  batch.halt(how === 'elsewhere' ? `They clicked something other than "${short(hit.name || names[0], 40)}". See where they are now, and go on from there.` : 'Nothing was clicked for a while. Ask if they need help.');
}

const explain = {
  quiet: true,
  parse: (rest) => {
    const t = rest.trim();
    if (!t) throw new Error('explain needs a title, and scenes under it, each line starting with "| "');
    const m = /^click\s+(.+?)\s*:(?:\s+(.*))?$/i.exec(t);
    if (m) return { click: true, names: m[1].split(/\s+\|\s+/).map((s) => s.replace(/^["“]|["”]$/g, '').trim()).filter(Boolean), words: (m[2] || '').trim() };
    return { title: t, end: t === 'end' };
  },
  describe: (cmd) => (cmd.click ? 'Your turn. I’m watching' : cmd.end ? '' : 'Working out how to show it'),
  run: async (agent, cmd, { batch, signal }) => {
    if (cmd.click) return guide(agent, cmd, { batch, signal });
    const show = need(agent);
    if (!cmd.end) return show.begin(cmd.title);
    if (!show.writing()) return;
    try {
      show.finish();
    } catch (e) {
      batch.failed = true;
      throw Object.assign(new Error(`The explanation could not be shown: ${e.message}.`), { pushedBack: true });
    }
    // It plays by itself from here. What it said is remembered in short, for "what did you mean by".
    const { title, scenes } = show.now();
    agent.remember('bob', `(Explained “${short(title, 80)}” on the board, in ${scenes.length} step${scenes.length === 1 ? '' : 's'}: ${short(scenes.map((s, i) => `${i + 1} ${s.title}`).join('; '), 300)})`);
    if (!agent.steps) batch.outcome = 'done';
  },
};

module.exports = {
  order: 42,
  when: /\b(?:explain|walk me through|visuali[sz]e|how (?:do|does|did|is|are) (?!you\b|i\b|we\b).{2,60} (?:works?|made|done|run|happen|function)|what happens (?:when|if|in)|step by step|go deeper|show me how|teach me|how (?:do|can|would) (?:i|we)|how to|in the explanation)\b/i,
  section: `# Explaining, animated and spoken
explain TITLE @WORLD
| # Scene title
| Air @wind -> Coil: heat
| say A sentence or two.
| # parts What is inside
| Aorta: the main pipe
| say ...
| # bar What it costs
| Gas: 1400
| say ...
3 to 8 scenes, one idea each; a part keeps its name. No done after.
@WORLD, the look: space nature body earth sea history tech machine money food science maths law art sport
A new form for each scene, whatever shows it best, not the same ones each time: arrows (paths, causes, loops), \`parts\` (a cutaway: name its real parts, no places needed), \`steps\`, \`timeline\`, \`cycle\`, \`table\` (two things: | : A, B, then | Price: 5, 9), \`cards\`, \`kpi\` (one big number), \`calc\` (they try it), any \`diagram\` KIND. @PICTURE after a name, if it does not say it.
Open with the question or something they know. Give a real example or number. Say why, not only what. End with it all in one picture, or something to try.
Like I'm five: 3 or 4 scenes, everyday things, no terms. In detail or for an exam: 6 to 8, the terms, a common mistake.
Showing how on screen, click by click:
explain click BUTTON NAME: what to say`,
  ops: { explain },
};
