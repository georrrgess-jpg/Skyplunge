'use strict';
// What the page about his skills shows of one: the recipe in plain words, how he knows that a stage has worked, how sure
// he is, and how it went. Only words for people, no commands.
const { told } = require('./grade');
const { gapWords, exampled } = require('./understand');
const { TEXT } = require('./ways');
const { words } = require('./proof');
const { opOf, explain } = require('../teach/lines');

/** @param whole whether all of it can go straight on the files here */
function shownTo(skill, { whole = () => !!skill.master.whole } = {}) {
  const m = skill.master, say = (t) => gapWords(t, skill.params), by = (s) => s.ways[0]?.by || 'shown', beside = !!whole(skill);
  return {
    ...told(m.runs || []), said: exampled(m.said || [], skill.params), left: m.left || [], beside, pictures: m.stages.filter((s) => s.pic).length,
    stages: m.stages.map((s) => ({ id: s.id, name: say(s.name), from: s.from, to: s.to, way: { by: beside ? m.whole.by : by(s), text: TEXT[beside ? m.whole.by : by(s)] }, proof: s.proof.map((p) => { const t = words(p, say); return t.charAt(0).toUpperCase() + t.slice(1); }).filter(Boolean), risky: !!s.risky, skip: !!s.skip, ask: !!s.ask, pic: s.pic || null })),
    runs: (m.runs || []).map((r) => ({ ...r })),
  };
}

/** Every line that could run besides the steps themselves. */
const straightOf = (skill) => [...new Set([...(skill.master?.stages || []).flatMap((s) => s.ways.flatMap((w) => w.lines)), ...(skill.master?.whole?.lines || [])])].filter((l) => !skill.lines.includes(l));

/** The same as steps in plain words, for the page that asks before one from a file is taken in: nothing may run that was not shown there. */
function straightSteps(skill) {
  return straightOf(skill).map((l) => {
    const t = gapWords(l, skill.params), m = /^disk (\w+) ([^]+)$/.exec(t), [a, b] = (m ? m[2] : t.replace(/^\S+ /, '')).split(' => ');
    if (!m && !/^(?:make|settings) /.test(l)) return explain(l, skill.params);
    const text = m ? { rename: `Rename the file ${a} to ${b}`, move: `Move the file ${a} to ${b}`, copy: `Copy the file ${a} to ${b}`, zip: `Pack ${a} into ${b}`, folder: `Make the folder ${a}`, bin: `Put ${a} in the Recycle Bin`, text: `Make a file: ${a}` }[m[1]] || t : /^make /.test(l) ? `Make ${String(b).replace(' | ', ' in the size ')} out of ${a}` : `Open the page “${a}” of Windows Settings`;
    return { text: `Without a window: ${text.charAt(0).toLowerCase()}${text.slice(1)}`, kind: 'do', risky: m?.[1] === 'bin', value: null };
  });
}

/** What one from a file would do on this PC, told before anybody says yes to it. */
function asksOf(skill) {
  const all = [...skill.lines, ...straightOf(skill)], ops = new Set(all.map((l) => (/^open https?:/i.test(l) ? 'web' : opOf(l)))), out = [];
  if (ops.has('web')) out.push(`It opens ${[...new Set(all.map((l) => /^open https?:\/\/([^/?#{]+)/i.exec(l)?.[1]).filter(Boolean))].slice(0, 4).join(', ') || 'web pages'}`);
  if (ops.has('disk') || ops.has('make')) out.push('It changes files in your own folders');
  if (['type', 'set', 'write', 'paste', 'fill'].some((o) => ops.has(o))) out.push('It types into windows');
  if (ops.has('press') || ops.has('key')) out.push('It presses buttons and keys');
  if (skill.master?.stages.some((s) => s.risky)) out.push('It sends, buys or deletes something. I ask before that each time');
  return out;
}

module.exports = { shownTo, asksOf, straightSteps };
