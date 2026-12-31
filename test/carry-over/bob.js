'use strict';
// Bob with all his parts, a pretend source and a pretend sheet of expenses, for the tests of what is said about them.
const { everyone, sleep } = require('../all-parts');
const pieces = require('./pieces');

/** onDisk: with the real files of this PC in place of the pretend world. @returns everyone() with { w: the pretend world, api, engine, cards, said(): the captions since the last call, tell(text) } */
async function bob(t, papers = { 'Harbour Print.pdf': pieces.invoice() }, { world = {}, setup = null, onDisk = false, ...options } = {}) {
  const w = pieces.world(papers, world), kept = {}, record = (id) => (kept[id] ||= pieces.record());
  setup?.(w);
  const b = await everyone(t, { real: true, bare: true, ...options, carrySides: !onDisk && { from: w.from, to: w.to, more: { now: options.now || (() => pieces.NOW + Date.now() - began), record } } });
  const api = b.parts['carry-over'], log = b.sent, cards = () => log.filter((x) => x.channel === 'carry').map((x) => x.data);
  let seen = b.captions.length;
  return Object.assign(b, { w, api, engine: api.inside.engine, kept, cards,
    said() { const all = b.captions.slice(seen); seen = b.captions.length; return all.filter(Boolean); },
    /** Says it, and waits until he asks, answers, or `for` ms have gone by. */
    async tell(text, { wait = 60, direct = 'typed', spoken = false } = {}) { const p = b.talk.submit(text, { spoken, direct, during: b.agent.approval }); await Promise.race([p, sleep(wait)]); await sleep(5); },
    async until(is, ms = 3000) { for (const from = Date.now(); !is(); await sleep(5)) if (Date.now() - from > ms) throw new Error('it did not happen in time'); },
  });
}
const began = Date.now();
module.exports = { bob, sleep, ...pieces };
