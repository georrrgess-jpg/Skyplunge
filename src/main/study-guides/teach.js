'use strict';
// "Let me explain it to you": they tell a part in their own words, and Bob says what was right, what was missing and what was
// wrong. The model only holds their words against the points of the part; how much that is worth is worked out here, and nobody
// is told that they said something wrong which they did not say.
const { clean, list, flat } = require('./check');
const { dataOf } = require('./maker');
const { parted } = require('../learn/words');
const { blot } = require('../memory/secrets');

const LONGEST = 6000, SHORTEST = 4; // letters of an explanation, words of one
const BRIEF = `Somebody has explained something in their own words to check whether they have understood it. You are their kind and exact listener.
Reply with {"points":[{"n":1,"state":"","said":""}],"wrong":[{"said":"","true":""}],"good":"","ask":"","answer":""}.
- points: every numbered point, in order. state: "right" when they said it, in whatever words; "partly" when something of it is there; "missing" when it is not. said: the few words of theirs that show it, copied letter by letter, or "".
- wrong: only what is plainly false in what they said, each once: said: their own words, copied letter by letter; true: what is right, in one sentence. Not what is missing, simplified, or said clumsily; slips of speech and words that were heard wrongly do not count. [] when nothing is.
- good: one sentence about what they did well in this very explanation, naming it. No praise in general, and nothing that is not so.
- ask: the one question that brings them furthest now: about what was wrong first, else about the most important point that is missing or only partly there, else one that goes a step further. It must not give the answer away. answer: the answer in one or two sentences.
- Judge by the points and the explanation given. When you are not sure that something is wrong, leave it out. Write in the language they speak.`;
const FREE = `- There are no points yet: first write the 4 or 5 things that somebody who has understood this could tell, and give each as "point" beside its state.`;
const STATES = { right: 1, partly: 0.5, missing: 0 };

/** Whether these words were said, whatever the marks between them. */
const wasSaid = (words, told) => flat(words).length > 2 && ` ${flat(told)} `.includes(` ${flat(words)} `);

/** What may stay of a judgement. @returns { points, wrong, good, ask, answer, score 0 to 1 } or null */
function judged(got, points, told) {
  const given = list(got?.points, 8).filter((p) => p && typeof p === 'object'), all = points.length ? points : given.map((p) => clean(p?.point, 180)).filter(Boolean);
  if (!all.length || !given.length) return null;
  const out = all.map((point, i) => {
    const p = given.find((x) => Number(x?.n) === i + 1) || (points.length ? null : given[i]), state = STATES[p?.state] === undefined ? 'missing' : p.state;
    return { point, state, said: wasSaid(p?.said, told) ? clean(p.said, 200) : '' };
  });
  const wrong = list(got.wrong, 4).map((x) => ({ said: clean(x?.said, 240), true: clean(x?.true, 320) })).filter((x) => x.true && wasSaid(x.said, told));
  const sum = out.reduce((n, p) => n + STATES[p.state], 0) / out.length;
  const good = clean(got.good, 240);
  return {
    points: out, wrong, good: out.some((p) => p.state !== 'missing') ? good : '', ask: clean(got.ask, 260), answer: clean(got.answer, 420),
    score: Math.max(0, Math.round((sum - Math.min(0.3, wrong.length * 0.15)) * 100) / 100),
  };
}

/**
 * @param o { title, points, text: the explanation it is held against, told: what they said, before: { ask, answer } when it answers his question }
 * @returns what judged() returns, or null when it could not be judged
 */
async function listen(once, { title, points = [], text = '', told, before = null, signal }) {
  const said = clean(blot(String(told || '')), LONGEST, true);
  if (parted(said).split(/\s+/).filter(Boolean).length < SHORTEST) throw new Error('Tell me a little more, in two or three sentences.');
  const material = { topic: title, ...(text && { 'the right explanation': text.slice(0, 5000) }), ...(points.length && { points: points.map((p, i) => `${i + 1}. ${p}`).join('\n') }), 'what they said': said };
  const ask = before ? `They have explained it before. You asked: “${before.ask}”, and what they say now begins with the earlier explanation and ends with their answer to that.` : 'They have just explained it.';
  const got = await once.data(points.length ? BRIEF : `${BRIEF}\n${FREE}`, material, `${ask} Judge all of it.`, { signal, read: dataOf });
  return judged(got, points, said);
}

/** What he says about it: short, and precise. */
function verdict(r, { name = '', was = null } = {}) {
  const right = r.points.filter((p) => p.state === 'right').length, open = r.points.filter((p) => p.state !== 'right');
  const parts = [r.good || (right ? `You had ${right} of the ${r.points.length} points.` : 'That was a start.')];
  if (r.wrong.length) parts.push(`One thing isn’t right: ${low(r.wrong[0].true)}`);
  if (open.length) parts.push(`${open.length === 1 ? 'What was missing' : 'The most important thing that was missing'}: ${low(open.find((p) => p.state === 'missing')?.point || open[0].point)}.`.replace(/\.\.$/, '.'));
  else if (!r.wrong.length) parts.push(`You had all ${r.points.length} points.`);
  if (was !== null && r.score > was) parts.push(`That is up from ${Math.round(was * 100)} to ${Math.round(r.score * 100)} percent${name ? ` for ${name}` : ''}.`);
  if (r.ask) parts.push(r.ask);
  return parts.join(' ');
}
/** Inside a sentence. Only words that surely are no name lose their capital. */
const low = (s) => (/^(?:The|A|An|It|They|This|That|These|Those|There|When|In|On|At|If|Each|Every|Most|All|Both|Only|Not|You|We|Its|Their|Because)\b/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

module.exports = { listen, judged, verdict, wasSaid };
