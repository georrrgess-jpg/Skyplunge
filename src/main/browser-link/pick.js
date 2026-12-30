'use strict';
// Which control of a page a name means. An exact name comes first. Where several have it, the place beside it decides:
// "Show in Report 3", "second City". Where none has it, one that is plainly meant will do, and he says which it was.
// Whatever stays open comes back with the ways to say it, so that the next try is the last one.

const plain = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[“”"'’`´]/g, '').replace(/\s+/g, ' ').replace(/(?:\s*(?:…|\.{3}|:|\*|\(required\)|\(optional\)))+$/, '').trim();
const words = (s) => plain(s).match(/[\p{L}\p{N}]+/gu) || [];
const bare = (s) => words(s).join(' ');
const COUNT = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
/** "Medium (Priority)" is what stands in it and what it is called: either will do. */
function names(el) {
  const m = /^(.+) \((.+)\)$/.exec(el.name);
  return m ? [el.name, m[2], m[1]] : [el.name];
}
/** "second Show" and "Show 2nd" → { rest, nth } */
function counted(name) {
  let m = /^(?:the\s+)?(\w+)\s+(.+)$/.exec(plain(name));
  let nth = m && (m[1] === 'last' ? -1 : COUNT.indexOf(m[1]) + 1 || +/^(\d+)(?:st|nd|rd|th)$/.exec(m[1])?.[1]);
  if (nth) return { rest: m[2], nth };
  m = /^(.+?)\s+(?:#|no\.? ?)(\d+)$/.exec(plain(name));
  return m ? { rest: m[1], nth: +m[2] } : null;
}
const exactly = (list, name) => {
  const want = plain(name);
  for (const at of [0, 1, 2]) {
    const hit = list.filter((e) => names(e)[at] !== undefined && plain(names(e)[at]) === want);
    if (hit.length) return hit;
  }
  const loose = bare(name);
  return loose ? list.filter((e) => names(e).some((n) => bare(n) === loose)) : [];
};
/** Names that hold every word that was said, or that begin with it. "Search rooms" is "Search available rooms". */
function closely(list, name) {
  const want = bare(name), said = words(name);
  if (want.length < 3) return [];
  const starts = list.filter((e) => names(e).some((n) => bare(n).startsWith(want + ' ')));
  if (starts.length) return starts;
  return list.filter((e) => names(e).some((n) => {
    const has = words(n);
    return said.every((w) => has.some((h) => h === w || (w.length > 3 && h.startsWith(w)))) && has.length <= said.length + 4;
  }));
}
const beside = (e, place) => {
  const near = bare(e.near || e.area), want = bare(place);
  return !!near && !!want && (near === want || ` ${near} `.includes(` ${want} `));
};
/** @returns { hit: [...], place, close } */
function among(list, said) {
  let hit = exactly(list, said);
  if (hit.length) return { hit };
  // "X in Y", with every " in " tried: "Sign in options in Settings"
  const parts = [...said.matchAll(/\s+(?:in|of|for|at|under|beside|next to|from)\s+(?:the\s+)?/gi)].reverse();
  for (const m of parts) {
    const name = said.slice(0, m.index), place = said.slice(m.index + m[0].length).replace(/^[“"']|[”"']$/g, '');
    const own = exactly(list, name), close = own.length ? own : closely(list, name);
    const there = close.filter((e) => beside(e, place));
    if (!there.length) continue;
    const same = there.filter((e) => bare(e.near || e.area) === bare(place));
    return { hit: same.length ? same : there, place, ...(!own.length && { close: true }) };
  }
  const n = counted(said);
  if (n) {
    hit = exactly(list, n.rest);
    const one = n.nth < 0 ? hit.at(-1) : hit[n.nth - 1];
    if (one) return { hit: [one] };
  }
  return { hit: closely(list, said), close: true };
}
const label = (e) => `“${e.name}”`;
/** How each of several could be named, in the words of the page. */
function apart(list) {
  const near = list.map((e) => bare(e.near)), shown = list.slice(0, 12);
  if (near.every((n, i) => n && near.indexOf(n) === i)) return `${list[0].name} in ${shown.map((e) => `“${e.near}”`).join(', ')}${list.length > 12 ? ', …' : ''}`;
  return `first ${list[0].name}, second ${list[0].name}${list.length > 2 ? `, … (${list.length} of them)` : ''}${near.some(Boolean) ? `. They stand by ${shown.map((e) => (e.near ? `“${e.near}”` : '?')).join(', ')}` : ''}`;
}
const alike = (list, said) => {
  const want = words(said).filter((w) => w.length > 2);
  const score = (e) => words(e.name).filter((h) => want.some((w) => h === w || (w.length > 3 && h.length > 3 && (h.startsWith(w.slice(0, 5)) || w.startsWith(h.slice(0, 5)))))).length;
  return [...new Map(list.map((e) => [e.name, score(e)])).entries()].filter((v) => v[1]).sort((a, b) => b[1] - a[1]).slice(0, 6).map((v) => `“${v[0]}”`);
};
/**
 * @param elements the controls of the page  @param said the names he was given  @param prefer what sort is wanted ('fill' for a box)
 * @returns { el, note } or { trouble, close: true where a closer look could still help }
 */
function pick(elements, said, { prefer = '', off = [] } = {}) {
  const boxes = ['textbox', 'combobox'], right = (e) => (prefer === 'fill' ? boxes.includes(e.role) || e.picks || e.on !== undefined : !boxes.includes(e.role));
  let best = null;
  for (const name of said) {
    const { hit: all, close, place } = among(elements, name), sort = all.filter(right), hit = sort.length ? sort : all;
    if (hit.length === 1) return { el: hit[0], sure: !close, ...(close && { note: `Took ${label(hit[0])}, the only one like “${name}”.` }) };
    if (hit.length && !best) best = { hit, close, place, name };
  }
  if (best) {
    const same = best.hit.every((e) => e.name === best.hit[0].name);
    return { several: true, trouble: same ? `Several controls here have that name. Say which: ${apart(best.hit)}.` : `Several controls here are like “${best.name}”: ${[...new Set(best.hit.map(label))].slice(0, 8).join(', ')}. Use one of these names.` };
  }
  const name = said[0], grey = off.filter((n) => said.some((s) => bare(s) === bare(n)));
  if (grey.length) return { trouble: `“${grey[0]}” is on the page but greyed out. Something it needs is still missing.`, grey: true };
  const like = alike(elements, name);
  return { trouble: `No control here has that name.${like.length ? ` The closest are ${like.join(', ')}.` : ' `list` shows those that are here.'}` };
}
/** The entry of an open list that a value means. */
function choose(options, value) {
  const want = bare(value);
  for (const test of [(e) => plain(e.name) === plain(value), (e) => names(e).some((n) => bare(n) === want), (e) => bare(e.name).startsWith(want + ' '), (e) => want.length > 2 && ` ${bare(e.name)} `.includes(` ${want} `)]) {
    const hit = options.filter(test);
    if (hit.length) return hit.length === 1 ? { el: hit[0] } : { several: hit };
  }
  return {};
}
module.exports = { pick, choose, plain, bare };
