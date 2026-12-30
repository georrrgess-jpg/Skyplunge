'use strict';
// What was under way when Bob was closed, the PC went off or he crashed: which of it can simply go on, with what the jobs
// before had already brought, and which somebody has to look at first, because it may have done half of something.
// Only reads what parts/crew.js had noted; nothing begins before they have said yes.

const { num } = require('./telling');
const cut = (s, n = 60) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const quoted = (r) => `“${cut(r.title)}”`;
const and = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const some = (list) => (list.length > 2 ? `${quoted(list[0])} and ${num(list.length - 1)} more` : and(list.map(quoted)));

/** Whether something may be half done: it had begun, and does more than to read, to think, or to make a new thing in a folder of its own. One without a tool works in their code project or puts something into their Drive. */
const half = (r) => !!r.begun && r.kind !== 'think' && (r.kind !== 'craft' || r.tool === '') && !(r.kind === 'web' && !r.touched);

/**
 * @param left what was under way: [{ id, title, ask, kind, group, after: [id], begun, touched, sealed }]. sealed: it had been
 *   told something that is not written down, see parts/crew.js
 * @param kept what was over by then, with results: [{ id, group, state, result }]
 * @returns null or { go, check, held, had: Map(id -> kept), hands }: goes on, wants a look first, and what waits for one of
 *   those. hands: it is only the job with the mouse, which parts/long.js knows better
 */
function broken(left, kept = []) {
  const had = new Map(), out = { go: [], check: [], held: [], had }, there = new Map(left.map((r) => [String(r.id), r]));
  const bring = (r, id) => {
    const p = kept.find((x) => String(x.id) === String(id) && r.group && x.group === r.group && x.state === 'done' && !x.partial && x.result);
    if (p) had.set(String(id), p);
    return !!p;
  };
  const can = (r, way = []) => !half(r) && !r.sealed && !way.includes(r) && (r.after || []).every((id) => (there.has(String(id)) ? can(there.get(String(id)), [...way, r]) : bring(r, id)));
  for (const r of left) (can(r) ? out.go : half(r) ? out.check : out.held).push(r);
  return left.length ? Object.assign(out, { hands: left.every((r) => r.kind === 'hands' && r.begun) }) : null;
}

/** What he says about it, and what he asks. @returns { line, question } with no question when nothing can go on by itself */
function told({ go, check, held }) {
  const all = go.length + check.length + held.length, one = all === 1 ? [...go, ...check, ...held][0] : null;
  const line = [`When I was closed, ${one ? `${quoted(one)} was` : `${num(all)} jobs were`} not finished.`];
  if (check.length) line.push(one ? 'It may be half done, so please look at it before you ask me again.' : `${some(check)} may be half done, so please look at ${check.length > 1 ? 'those' : 'that'} first.`);
  if (held.length) line.push(one ? 'It needs something that I no longer have.' : `${some(held)} ${held.length > 1 ? 'need' : 'needs'} something that I no longer have.`);
  return { line: line.join(' '), question: !go.length ? '' : one ? 'Should I go on with it?' : go.length === all ? 'Should I go on with them?' : `Should I go on with ${go.length > 2 ? `the other ${num(go.length)}` : some(go)}?` };
}

const GO_ON = /^(?:(?:yes|yeah|ok|okay|please|and|now|bob|can you|could you)[, ]+)*(?:go on|carry on|continue|keep going|resume|pick up|finish)(?: with)? (?:(?:the|those|these|my|your|all(?: the)?|all of the) )?(?:(?:unfinished|interrupted|earlier|previous|last|old|other|broken off) )?(?:jobs|tasks)(?: (?:from before|you were (?:doing|on|at)|(?:from )?where you (?:left off|were|stopped)|(?:that|which) (?:were|are) (?:not finished|unfinished|interrupted)|again|please))*[.!?]*$/i;

module.exports = { broken, told, GO_ON };
