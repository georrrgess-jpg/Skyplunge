'use strict';
// How the model and Bob hand a source to each other: the whole of it once, and only the lines that change after that,
// which is quicker and costs a tenth of writing it out again.

const FENCE = /^[ \t]*(`{3,})[ \t]*([\w+-]*)[^\n]*\n([^]*?)\n?^[ \t]*\1[ \t]*$/gm;
const HEAD = { title: /^\s*title:\s*(.{2,80}?)\s*$/im, options: /^\s*options:\s*(.{2,400}?)\s*$/im, score: /^\s*score:\s*(\d+(?:\.\d+)?)/im, wrong: /^\s*wrong:\s*(.{2,600}?)\s*$/im };
const ENDS = { done: /^\s*done\b[:\s]*(.{0,400}?)\s*$/im, cannot: /^\s*cannot\b[:\s]+(.{2,400}?)\s*$/im };

/** "size=2 m, format=glb" as { size: '2 m', format: 'glb' } */
const options = (s) => Object.fromEntries((s || '').split(/[,;]\s*(?=[\w-]+\s*=)/).map((p) => /^\s*([\w-]+)\s*=\s*(.+?)\s*$/.exec(p)).filter(Boolean).map((m) => [m[1].toLowerCase(), m[2]]));

/** The last fence is easily forgotten, above all after a list of changes. What stands behind the last >>>> then belongs to it no more. */
function closed(text) {
  const marks = [...text.matchAll(/^[ \t]*(`{3,})[ \t]*([\w+-]*)[ \t]*$/gm)];
  let open = null;
  for (const m of marks) if (!open) open = m; else if (!m[2] && m[1] === open[1]) open = null;
  if (!open || text.length - open.index < 12) return text;
  const end = /^change$/i.test(open[2]) ? text.lastIndexOf('\n>>>>') : -1, to = end < open.index ? text.length : (text.indexOf('\n', end + 1) + 1 || text.length);
  return `${text.slice(0, to).trimEnd()}\n${open[1]}\n${text.slice(to)}`;
}

/** @returns { title, options, score, wrong: [], source: '' | whole text, change: [[old, new]], done, cannot } */
function read(reply) {
  const text = closed(String(reply).replace(/\r\n/g, '\n')), blocks = [...text.matchAll(FENCE)].map((m) => ({ kind: m[2].toLowerCase(), body: m[3] })), plain = text.replace(FENCE, '');
  const of = (re) => re.exec(plain)?.[1]?.trim() || '', wholes = blocks.filter((b) => b.kind !== 'change');
  const parts = (body) => [...body.matchAll(/^<{4,}[^\n]*\n([^]*?)\n?^={4,}[ \t]*\n([^]*?)\n?^>{4,}[^\n]*$/gm)].map((m) => [m[1], m[2]]);
  // Between <<<< and >>>> it is a change, also without a fence around it or with the name of the language on the fence.
  const listed = blocks.filter((b) => b.kind === 'change').flatMap((b) => parts(b.body)), change = listed.length ? listed : parts(text);
  if (change.length && !listed.length) wholes.length = 0;
  return {
    title: of(HEAD.title).replace(/^["“]|["”.]$/g, ''), options: options(of(HEAD.options)), score: HEAD.score.test(plain) ? Math.min(10, Number(of(HEAD.score))) : null, wrong: of(HEAD.wrong).split(/\s*\|\s*/).filter(Boolean),
    source: wholes.sort((a, b) => b.body.length - a.body.length)[0]?.body || '', change,
    done: !blocks.length && !change.length && ENDS.done.test(plain) ? of(ENDS.done) || 'It’s ready.' : '', cannot: blocks.length ? '' : of(ENDS.cannot),
  };
}

const no = (text) => Object.assign(new Error(text), { mend: true });
/** The same lines, only all of them further in or out, and blank lines more or less: the new ones move along. Null when that is not plain. */
function shifted(lines, want, now) {
  const deep = (l) => l.length - l.trimStart().length, wants = want.filter((l) => l.trim()), full = lines.map((l, i) => i).filter((i) => lines[i].trim()), hits = [];
  if (!wants.length) return null;
  for (let i = 0; i + wants.length <= full.length; i++) {
    const by = deep(lines[full[i]]) - deep(wants[0]);
    if (wants.every((w, k) => lines[full[i + k]].trim() === w.trim() && deep(lines[full[i + k]]) - deep(w) === by)) hits.push({ from: full[i], to: full[i + wants.length - 1], by });
  }
  if (hits.length !== 1) return null;
  const [{ from, to, by }] = hits, indent = /^\s*/.exec(lines[from])[0], set = (l) => (!l.trim() ? '' : by >= 0 ? (indent[0] || ' ').repeat(by) + l : deep(l) >= -by ? l.slice(-by) : l.trimStart());
  return [...lines.slice(0, from), ...(now ? now.split('\n').map(set) : []), ...lines.slice(to + 1)].join('\n');
}

/** Where the old lines stand when a letter or a number in them was remembered wrongly: the one place that is nearly the same. */
function nearly(lines, want) {
  const wants = want.filter((l) => l.trim()), full = lines.map((l, i) => i).filter((i) => lines[i].trim()), size = wants.join('').replace(/\s/g, '').length;
  if (size < 24) return null; // too short to be sure
  const pairs = (t) => { const m = new Map(); for (let i = 1; i < t.length; i++) { const k = t.slice(i - 1, i + 1); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const same = (a, b) => { if (a === b) return 1; const x = pairs(a), y = pairs(b); let n = 0; for (const [k, v] of x) n += Math.min(v, y.get(k) || 0); return (2 * n) / Math.max(1, a.length + b.length - 2); };
  const flat = wants.map((l) => l.trim()), hits = [], name = (l) => /[\p{L}\p{N}]+/u.exec(l)?.[0]; // what a line is called has to be right
 
  for (let i = 0; i + flat.length <= full.length; i++) {
    const near = Math.min(...flat.map((w, k) => (name(w) === name(lines[full[i + k]]) ? same(w, lines[full[i + k]].trim()) : 0)));
    if (near >= 0.85) hits.push({ near, from: full[i], to: full[i + flat.length - 1] });
  }
  hits.sort((a, b) => b.near - a.near);
  return hits.length && (hits.length < 2 || hits[0].near - hits[1].near > 0.06) ? hits[0] : null;
}

/** Puts changes into a source. Each has to fit in exactly one place, or nothing is changed at all. */
function amend(source, changes) {
  let out = source;
  for (const [old, now] of changes) {
    if (!old.trim()) throw no('A change needs the old lines that it replaces.');
    let from = out.indexOf(old), to = from + old.length;
    if (from >= 0 && out.indexOf(old, from + 1) >= 0) throw no(`These lines are there more than once, give more of what is around them:\n${old.slice(0, 200)}`);
    if (from < 0) { // spaces at the ends of lines are not worth another turn
      const lines = out.split('\n'), want = old.split('\n').map((l) => l.trimEnd()), at = lines.flatMap((_, i) => (want.every((l, k) => lines[i + k]?.trimEnd() === l) ? [i] : []));
      const moved = at.length ? null : shifted(lines, want, now);
      if (moved) { out = moved; continue; }
      // The beginning of a line of text was left out: “# so we draw” for “# No data was named, so we draw”.
      const mark = /^\s*(?:#+|\/\/|%|--)\s+/.exec(old)?.[0], rest = mark ? old.slice(mark.length) : '';
      if (!at.length && rest.length > 20 && now.startsWith(mark) && out.split(rest).length === 2) { out = out.replace(rest, () => now.slice(mark.length)); continue; }
      const near = at.length ? null : nearly(lines, want);
      if (near) { out = [...lines.slice(0, near.from), ...(now ? [now] : []), ...lines.slice(near.to + 1)].join('\n'); continue; }
      if (at.length !== 1) throw no(`These lines are not in the source${at.length ? ' only once' : ''}. Write the whole source again, or the old lines exactly as they are:\n${old.slice(0, 200)}`);
      from = lines.slice(0, at[0]).join('\n').length + (at[0] ? 1 : 0);
      to = from + lines.slice(at[0], at[0] + want.length).join('\n').length;
    }
    out = out.slice(0, from) + now + out.slice(to);
  }
  return out;
}

module.exports = { read, amend, options };
