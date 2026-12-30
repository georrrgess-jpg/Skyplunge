'use strict';
// What the page about his skills shows of one: the recipe in plain words, how he knows that a stage has worked, how sure
// he is, and how it went. Only words for people, no commands.
const { told } = require('./grade');
const { gapWords } = require('./understand');
const { TEXT } = require('./ways');
const { words } = require('./proof');
const { opOf } = require('../teach/lines');

/** @param whole whether all of it can go straight on the files here */
function shownTo(skill, { whole = () => !!skill.master.whole } = {}) {
  const m = skill.master, say = (t) => gapWords(t, skill.params), by = (s) => s.ways[0]?.by || 'shown', beside = !!whole(skill);
  return {
    ...told(m.runs || []), said: m.said || [], left: m.left || [], beside, pictures: m.stages.filter((s) => s.pic).length,
    stages: m.stages.map((s) => ({ id: s.id, name: say(s.name), from: s.from, to: s.to, way: { by: beside ? m.whole.by : by(s), text: TEXT[beside ? m.whole.by : by(s)] }, proof: s.proof.map((p) => { const t = words(p, say); return t.charAt(0).toUpperCase() + t.slice(1); }).filter(Boolean), risky: !!s.risky, skip: !!s.skip, ask: !!s.ask, pic: s.pic || null })),
    runs: (m.runs || []).map((r) => ({ ...r })),
  };
}

/** What one from a file would do on this PC, told before anybody says yes to it. */
function asksOf(skill) {
  const ops = new Set([...skill.lines, ...(skill.master?.stages || []).flatMap((s) => s.ways.flatMap((w) => w.lines))].map((l) => (/^open https?:/i.test(l) ? 'web' : opOf(l)))), out = [];
  if (ops.has('web')) out.push(`It opens ${[...new Set(skill.lines.map((l) => /^open https?:\/\/([^/?#{]+)/i.exec(l)?.[1]).filter(Boolean))].slice(0, 4).join(', ') || 'web pages'}`);
  if (ops.has('disk') || ops.has('make')) out.push('It changes files in your own folders. That can be undone');
  if (['type', 'set', 'write', 'paste', 'fill'].some((o) => ops.has(o))) out.push('It types into windows');
  if (ops.has('press') || ops.has('key')) out.push('It presses buttons and keys');
  if (skill.master?.stages.some((s) => s.risky)) out.push('It sends, buys or deletes something. I ask before that each time');
  return out;
}

module.exports = { shownTo, asksOf };
