'use strict';
// The strict second look before something counts as finished. What can be measured is measured on the PC and costs nothing;
// what only an eye can tell is asked of the model: at Balanced together with the wish to better it, in one request, and at
// Best of a judge on a page of its own, who sees only the wish, the picture and the figures and does not know who made it.
//
//   measure({ kind, request, made, source }) => { findings: [{ what, fix, grave, at? }], score }      from ./measures/<kind>.js
//   rubric(kind, request) => what a strict expert looks at, for a maker who has to judge itself; scaleOf(kind) the part that never changes
//   best(versions) => the one to keep
//   plan({ setting, pace, fast }) => how far it goes: rounds, a judge of its own or not, when it is good enough, limits
//   judge({ kind, request, v, before, small, think, … }) => { score, points: [{ name, score, why }], findings, better, lost } or null
//   read(reply, kind) => the same out of a reply that also has a change in it
//
// A measure is one file, { measure, rubric, points }: only `measure` has to be there, `rubric` is a few sentences for the
// model on top of the points in ./rubrics.js, and `points` takes the place of those: [key, weight, what, a 3, a 6, a 9].
// When it goes on and when it stops is in ./course.js, the questions and how the answers are read in ./verdict.js.
const fs = require('fs');
const path = require('path');
const { levelOf } = require('../cost-level');
const { LateMap, late } = require('../late');
const { Course, LEVELS, best } = require('./course');
const { pointsOf } = require('./rubrics');
const verdict = require('./verdict');
const facts = late(() => require('./facts'));

const dir = path.join(__dirname, 'measures');
const MEASURES = new LateMap(Object.fromEntries((fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.js')).map((f) => [f.slice(0, -3), () => require(path.join(dir, f))])));
/** How often a thing is sent back, by what they are willing to spend, see ../cost-level.js */
const ROUNDS = Object.fromEntries(['cheapest', 'balanced', 'best'].map((k) => [k, LEVELS[k].rounds]));
const GRAVE = 2.5, SMALL = 0.7;

/** What was measured goes in at once; the thing, its files and its words are in `made`. */
function measure({ kind, ...rest }) {
  const no = (e) => (console.error('Critic:', kind, e.message), []);
  const told = (findings) => ({ findings, score: Math.max(0, 10 - findings.reduce((n, f) => n + (f.grave ? GRAVE : SMALL), 0)) });
  let findings = [];
  try { findings = MEASURES.get(kind)?.measure?.(rest) || []; } catch (e) { no(e); }
  // What is true or false in the same way on everything that carries words, see ./facts.js.
  try { const told = facts.measure({ kind, ...rest }); if (told.length && Array.isArray(findings)) findings = [...told, ...findings]; } catch (e) { no(e); }
  // One that has to listen to a whole song may take its time.
  return typeof findings.then === 'function' ? findings.then((f) => f || [], no).then(told) : told(findings);
}

/** What a thing of this kind is judged by. It is the same each time, so a maker gets it with its brief, where it is read from the cache. */
const scaleOf = (kind) => `${verdict.scale(pointsOf(kind, MEASURES.get(kind)?.points))}${MEASURES.get(kind)?.rubric ? `\nAlso look at: ${MEASURES.get(kind).rubric.trim()}` : ''}`;
/**
 * For a maker who judges its own work. It is asked for the points first: whoever has written down a 4 can not go on to say that all is well.
 * @param o { known: the maker has had scaleOf() from the start }
 */
const rubric = (kind, request = '', { known = false } = {}) => `Now be the critic, not the maker: look at it as if a stranger had made it and you had to pay for it. Give each point a number by the examples${known ? ' you were given at the start' : ''}, the lower one when in doubt. A first version is seldom above 6. Whatever you would mend if you had another hour is a finding.
${known ? '' : `${scaleOf(kind)}\n`}First write “points: ${pointsOf(kind, MEASURES.get(kind)?.points).map((p) => `${p.key} N`).join(', ')}” and “wrong: place: what is wrong > what to do | …”, then the change that mends the worst of it. \`done\` only when no point is under 8 and nothing measured is left.${known ? '\nCompare it with the wish, word by word.' : request ? `\nCompare it with the wish, word by word: ${request}` : ''}`;

/** @param setting 'auto' | 'strict' | 'off'  @param pace as in the settings  @param fast they want this one quickly */
function plan({ setting = 'auto', pace = 'smart', fast = false } = {}) {
  if (fast || setting === 'off') return { ...LEVELS.cheapest };
  return { ...LEVELS[setting === 'strict' ? 'strict' : levelOf(pace)] };
}

const own = (kind) => ({ points: MEASURES.get(kind)?.points, rubric: MEASURES.get(kind)?.rubric });
/** @param think (input, { judge: true }) => the reply  @returns the verdict, or null when there is nothing to look at or no answer that could be read */
async function judge({ think, signal, ...what }) {
  const q = verdict.question({ shrink: module.exports.shrink, ...what, own: own(what.kind) });
  if (!q) return null;
  const reply = await think(q.input, { judge: true, first: !what.small, stuck: 0 });
  signal?.throwIfAborted?.();
  return verdict.read(reply, { about: q.about, local: what.v.local });
}
const read = (reply, kind, local) => verdict.read(reply, { about: pointsOf(kind, own(kind).points), local });

/** Set by parts/critic.js: (file, longest side) => a smaller picture as a data URL, or '' to send it as it is. */
module.exports = { measure, rubric, scaleOf, best, plan, judge, read, picture: verdict.picture, told: verdict.measured, Course, LEVELS, ROUNDS, MEASURES, shrink: null };
