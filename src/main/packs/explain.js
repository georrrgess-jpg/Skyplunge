'use strict';
// Explanations that play on the board, and "show me how" on the screen itself.
// The model writes what is said and a few words for each picture; drawing, timing,
// waiting for clicks and everything the user does with it happen on this machine.

const { stepOf, toCome } = require('../showme/steps');

const need = (agent) => {
  if (!agent.explainer) throw new Error('the board is not available');
  return agent.explainer;
};
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

const PRESSABLE = new Set([50000, 50002, 50003, 50004, 50005, 50007, 50011, 50013, 50016, 50019, 50024, 50031]);

/** What is at a place of the screenshot. Where the program tells, the light fits the thing itself and not a guess at it. */
async function thingAt(agent, [x, y, w = 0, h = 0], shot) {
  if (x > shot.w || y > shot.h) throw new Error(`${x},${y} is outside the ${shot.w}x${shot.h} screenshot`);
  // Of four numbers the first two are a corner, as with box; of two they are the middle.
  const mid = w && h ? [x + w / 2, y + h / 2] : [x, y], to = (a, b) => agent.screen.toPhysical(shot, a, b);
  const p = to(...mid), a = to(0, 0), b = to(w || 0, h || 0), guess = { x: p.x, y: p.y, w: b.x - a.x, h: b.y - a.y };
  const own = await Promise.resolve(agent.uia?.lookAt?.(p.x, p.y)).catch(() => null);
  const fits = own && PRESSABLE.has(own.type) && own.w > 5 && own.h > 5 && Math.abs(own.x - p.x) <= own.w / 2 && Math.abs(own.y - p.y) <= own.h / 2;
  const most = guess.w && guess.h ? guess.w * guess.h * 5 : 420 * 160;
  return fits && own.w * own.h <= most ? own : guess;
}

const AHEAD = Symbol('ahead');
/** @returns the thing of this step, or AHEAD when they were quicker: it is gone, and that of the next step is there already */
async function findIt(agent, names, { batch, signal }) {
  const next = batch.lines.slice(batch.at + 1).map((l) => /^\s*explain\s+(.*)$/i.exec(l)?.[1]).find(Boolean), then = next && stepOf(next)?.names;
  if (!then?.length || then.some((n) => names.includes(n))) return agent.findNamed(names, signal, { tries: 36 });
  const only = (e) => { if (!e.missing) throw e; };
  const soon = await agent.findNamed(names, signal, { tries: 3 }).catch(only);
  if (soon) return soon;
  if (await agent.findNamed(then, signal, { tries: 1, exact: true }).catch(only)) return AHEAD;
  return agent.findNamed(names, signal, { tries: 33 });
}

/** Shows one step, says it, and waits until they have done it. */
async function showStep(agent, show, step, { n, batch, signal }) {
  const { act, names, place, words } = step;
  // Until their last click has had its effect, the next thing may not be there.
  const hit = place ? await thingAt(agent, place, batch.shot) : names?.length ? await findIt(agent, names, { batch, signal }) : null;
  if (hit === AHEAD) return { how: 'there', hit: null };
  const total = () => {
    const more = toCome(batch.lines.slice(batch.at + 1));
    return more < 0 ? 0 : show.trail.length + more;
  };
  show.spot(hit, words, { ...step, n, total: total() });
  if (words) agent.emit('caption', { kind: 'say', text: words });
  agent.watching = true; // their hand on the mouse is what is wanted now
  try {
    return { how: await show.clicked(hit, signal, { act, keys: step.keys, text: step.text, words, total }), hit };
  } finally {
    agent.watching = false;
  }
}

/** One line of a guide. "Back" goes over the steps before it once more. */
async function guide(agent, { step }, { batch, signal }) {
  const show = need(agent), trail = (show.trail ||= []);
  trail.push(step);
  let i = trail.length - 1, got = null;
  try {
    while (i < trail.length) {
      try {
        got = await showStep(agent, show, trail[i], { n: i + 1, batch, signal });
      } catch (e) {
        if (!e.missing || i === trail.length - 1) throw e;
        got = { how: 'there' }; // one of those before, which is not on the screen any more
      }
      if (got.how === 'back') i = Math.max(0, i - 1);
      else if (got.how === 'there') i++;
      else break;
    }
  } catch (e) {
    trail.pop(); // it was not shown, so it is no step
    if (!e.missing) show.dark(false);
    throw e;
  }
  batch.touched = true;
  if (got.how === 'there') return;
  batch.wantsAll = true;
  if (got.how === 'yours') {
    show.pause?.();
    return batch.halt(`They want you to do this step for them: “${short(step.words || step.names?.[0] || step.act, 80)}”. Do that one, then go on showing the rest.`);
  }
  show.dark(false);
  const { name } = got.hit || {};
  batch.halt(got.how === 'elsewhere' ? `They clicked something other than ${name || step.names?.[0] ? `"${short(name || step.names[0], 40)}"` : 'what was shown'}. See where they are now, and go on from there.` : 'They have not done it for a while. Ask if they need help.');
}

const explain = {
  quiet: true,
  parse: (rest) => {
    const t = rest.trim();
    if (!t) throw new Error('explain needs a title, and scenes under it, each line starting with "| "');
    const step = stepOf(t);
    if (step) return { step, names: step.names, words: step.words };
    return { title: t, end: t === 'end' };
  },
  describe: (cmd) => (cmd.step ? 'Your turn. I’m watching' : cmd.end ? '' : 'Working out how to show it'),
  run: async (agent, cmd, { batch, signal }) => {
    if (cmd.step) return guide(agent, cmd, { batch, signal });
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
  when: /\b(?:explain|walk me through|visuali[sz]e|how (?:do|does|did|is|are) (?!you\b|i\b|we\b).{2,60} (?:works?|made|done|run|happen|function)|what happens (?:when|if|in)|step by step|go deeper|show me how|teach me|how (?:do|can|would) (?:i|we)|how to|(?:in|of|for|with|about|after) the explanation)\b/i,
  // What is plainly about the world, and not about something of theirs or in front of them.
  noScreen: /^(?:(?:can|could|would) you (?:please )?|please )?explain(?: to me)? (?:how|why) (?!.*\b(?:i|we|my|our|error|warning|message|file|chart|formula|code|script|function|button|setting|menu|cell|column|page|tab)\b).{3,70}\b(?:works?|happens?|forms?|fly|flies|floats?|moves?|grows?)\b(?: step by step| in detail| simply| please)?[.?!]?$/i,
  section: `# Explaining, animated and spoken
explain TITLE @WORLD
| # Scene title
| Air @wind -> Coil: heat
| term coil: a bent pipe that lets heat through
| say Two or three sentences, naming the parts.
| # like A sponge
| Coil = the sponge
| breaks: a sponge gets full, a coil never
| say ...
| # recap All of it
| Coil: takes up the heat
| say ...
| without Coil: the air keeps its heat
| gist All in one sentence, with its because.
| ask What fails first if X? | *the right one | a likely mistake | another | why: the reason
4 to 8 scenes, one idea each; a part keeps its name. No done after.
@WORLD, the look: space nature body earth sea history tech machine money food science maths law art sport
Understanding, not facts: build up to the one idea that makes the rest plain.
- Open with a puzzle from their life, no definition: “The back of a fridge is warm. Why?” Answer it by the end.
- Each scene answers the why that the last one left, cause before effect.
- In each something to picture: a real name, a number beside one they know (70 a minute, about once a second).
- \`say\`: 25 to 45 words, as to a clever friend: what to look at and why, not what the labels say. A new word comes with its meaning, and as \`term\`.
- \`note PART:\` 4 to 10 words the picture can’t show. One or two a scene.
- One \`like\`, one scene of real numbers, one \`myth\` most believe.
- Where a scene surprises, once: \`guess QUESTION? | *what it shows | what one might think\`.
- Last a \`recap\` and an \`ask\` to work out, not to remember.
Let the form show the idea, seldom the same twice: arrows (paths, loops; states: Gas (hot)), \`parts\` (a cutaway; Aorta: the main pipe), \`zoom\` (Leaf -> Cell -> Chloroplast, then what is in there), \`cause\` (A -> B: why), \`effect\` (they turn the first: Pressure: 1 to 8 bar, 2, then Volume: down, Heat: up a lot, above 7: what happens), \`steps\`, \`timeline\`, \`cycle\`, \`compare\` (: A, B, then Price: 5, 9), \`scale\` (Hair: 0.08 mm), \`spectrum\` (Acid -> Basic: 0 to 14, then Lemon: 2), \`worked\` (given: a = 2, FORMULA: why, answer: ...), \`plot\` (y = x^2, slope 1), \`calc\` (Years: 25, then = Total: Price * Years), \`bar\`, \`line\` (series: Anna, Ben, then 2030: 17, 0), \`myth\` (think:, fact:, why:), \`sequence\` (A -> B: message), \`formula\` (F = m * a, then F: the push), \`kpi\`, any \`diagram\` KIND. @PICTURE after a name that does not say it.
Real things are seen: \`holo\` THING, a model that turns (heart, eye, cell, DNA, virus, neuron, volcano, Earth, solar system, black hole, engine, gears, rocket, battery, water), then PART: what it does; \`photo\` THING, a real picture. Beside either: amounts of one kind (After 10 years: 1000 * 1.05^10 €, reckoned here), years, or a formula.
Like I'm five: 3 or 4 scenes, everyday things, no terms. For an exam: 6 to 8, exact terms, a \`worked\` question.
Showing how on screen, they do it. All steps you are sure of in one call, then done:
explain click NAME: what to do       or double, right; look NAME only shows it
explain type BOX = TEXT: what to do
explain press ctrl+s: what to do
X Y W H instead of NAME where it has none`,
  ops: { explain },
};
