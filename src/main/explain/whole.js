'use strict';
// What a good explanation has and this one lacks: a sentence for all of it, a comparison and where it stops, numbers
// worked through, the usual mistake, a question to guess at, a summary, something to work out. What is missing is asked
// for once, in a short request beside the talk, and set in where they have not been yet. Without it all goes on as it is.
const { readAsk } = require('./ask');

const PIECES = {
  gist: '"gist": the whole in ONE sentence of at most 25 words, with its because',
  like: '"like": a scene: "# like TITLE", 2 or 3 lines "PART = the everyday thing it is like", "breaks: where the comparison stops being true", "say ..."',
  worked: '"worked": a scene: "# worked TITLE", "given: ...", 1 to 3 lines "FORMULA: why", "answer: ...", "say ...". Real numbers whose sums are right; leave it out where the topic has none',
  myth: '"myth": a scene: "# myth TITLE", "think: what most believe", "fact: what is so", "why: ...", "say ..."',
  recap: '"recap": a scene: "# recap TITLE", 3 to 5 lines "PART: what it does", "say ..."',
  ask: '"ask": "QUESTION? | *the right one | a likely mistake | another | why: the reason", to work out and not to remember',
  guess: '"guess": { "step": N, "line": "QUESTION? | *what happens | what one might think" }, asked just before step N shows the answer, N from 2 on',
  without: '"without": up to 3 lines "PART: what then follows", for parts of the picture by their exact names',
};
const BRIEF = (missing) => `An explanation is being told in pictures and speech, scene by scene. It lacks a few pieces. Write only these, as JSON with these keys and no others; a scene is one string with its lines separated by \\n:
${missing.map((m) => `- ${PIECES[m]}`).join('\n')}
"say" is 25 to 45 spoken words, as to a clever friend. Use the names the explanation uses and repeat nothing of it. Only what is certainly true: leave a piece out rather than guess.`;

/** @returns the names of the pieces that are not there */
function missingOf(story) {
  const { scenes } = story, has = (kind) => scenes.some((s) => s.kind === kind), numbers = has('worked') || has('calc') || has('plot') || has('effect'), asks = scenes.flatMap((s) => s.asks || []).some((a) => readAsk(a));
  if (scenes.length < 3) return []; // it was meant to be small
  return [!story.gist && 'gist', !has('like') && 'like', !numbers && 'worked', !has('myth') && 'myth', !has('recap') && 'recap', !asks && 'ask', !scenes.some((s) => s.guess) && 'guess', !story.without.length && scenes.some((s) => !s.kind && s.lines.some((l) => /->|→/.test(l))) && 'without'].filter(Boolean);
}
/** Is it worth a request? A sentence for the whole can be made here, so that alone is none. */
const worth = (missing) => missing.filter((m) => ['like', 'myth', 'worked', 'recap', 'ask'].includes(m)).length >= 2;

/** Sets the pieces in. @param done the last scene they have come to  @returns how many were taken */
function setIn(story, data, done) {
  if (!data || typeof data !== 'object') return 0;
  let n = 0;
  const { scenes } = story, missing = new Set(missingOf(story)), str = (v, most) => (typeof v === 'string' && v.trim() && v.length < most ? v.trim() : '');
  const steps = [...scenes]; // as they were counted when it was asked for
  const scene = (key) => {
    const text = missing.has(key) && scenes.length < 12 ? str(data[key], 1400) : '';
    if (!text) return null;
    const { Story } = require('../drawing/story');
    const one = new Story(`${story.title}`);
    one.world = story.setting();
    text.split(/\n/).forEach((l) => one.add(l.replace(/^\s*\|\s?/, '')));
    const [s] = one.scenes;
    if (one.scenes.length !== 1 || s.kind !== key || !s.say || one.frame(0, {}).problems.length) return null; // half of it helps nobody
    return s;
  };
  const gist = missing.has('gist') && str(data.gist, 260);
  if (gist) (story.gist = gist), n++;
  const w = missing.has('without') && Array.isArray(data.without) ? data.without : [];
  w.slice(0, 3).forEach((l) => str(l, 260) && (story.add(`without ${l.replace(/^without\s+/i, '')}`), n++));
  if (missing.has('guess') && data.guess && Number.isInteger(data.guess.step)) {
    const at = steps[data.guess.step - 1], line = str(data.guess.line, 300), read = line && readAsk(line);
    if (at && data.guess.step > 1 && scenes.indexOf(at) > done && read?.options.length > 1) (at.guess = line), n++;
  }
  const recap = scene('recap');
  if (recap) scenes.push(recap), n++;
  const end = () => { const k = scenes.findLastIndex((s) => s.kind === 'recap'); return k < 0 ? scenes.length : k; };
  for (const key of ['like', 'worked', 'myth']) {
    const s = scene(key);
    // The comparison helps most early on, the rest before all is summed up. Never where they have been.
    const at = key === 'like' ? Math.min(end(), Math.max(done + 1, 2)) : end();
    if (s && at > done) scenes.splice(at, 0, s), n++;
  }
  const ask = missing.has('ask') && str(data.ask, 500);
  if (ask && readAsk(ask)) (scenes.at(-1).asks ||= []).push(ask), n++;
  return n;
}

module.exports = { missingOf, worth, setIn, BRIEF };
