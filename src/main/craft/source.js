'use strict';
// How the model and Bob hand a source to each other: the whole of it once, and only the lines that change after that,
// which is quicker and costs a tenth of writing it out again.

const TICKS = /^[ \t]*(`{3,})[ \t]*([\w+-]*)/, CLOSES = /^[ \t]*(`{3,})[ \t]*$/;
const HEAD = { title: /^\s*title:\s*(.{2,80}?)\s*$/im, options: /^\s*options:\s*(.{2,400}?)\s*$/im, score: /^\s*score:\s*(\d+(?:\.\d+)?)/im, wrong: /^\s*wrong:\s*(.{2,600}?)\s*$/im };
const ENDS = { done: /^\s*done\b(?![:\s]*(?:no|not (?:yet|done)|false)\b[.!]?\s*$)[:\s]*(.{0,400}?)\s*$/im, cannot: /^\s*cannot\b[:\s]+(.{2,400}?)\s*$/im };

/** "size=2 m, format=glb" as { size: '2 m', format: 'glb' } */
const options = (s) => Object.fromEntries((s || '').split(/[,;]\s*(?=[\w-]+\s*=)/).map((p) => /^\s*([\w-]+)\s*=\s*(.+?)\s*$/.exec(p)).filter(Boolean).map((m) => [m[1].toLowerCase(), m[2]]));

/**
 * The fenced blocks of an answer and what is around them. Line by line and never back: an answer that was made for it could
 * hold up a pattern for minutes, and Bob with it.
 */
function blocksOf(text) {
  const lines = text.split('\n'), ends = new Map(), blocks = [], plain = [], inside = new Set();
  lines.forEach((l, i) => { const n = CLOSES.exec(l)?.[1].length; if (n) ends.has(n) ? ends.get(n).push(i) : ends.set(n, [i]); });
  const next = (n, after) => { const all = ends.get(n) || []; while (all.length && all[0] <= after) all.shift(); return all[0]; };
  for (let i = 0; i < lines.length; i++) {
    const m = TICKS.exec(lines[i]), end = m && next(m[1].length, i);
    if (end === undefined || !m) { plain.push(lines[i]); continue; }
    blocks.push({ kind: m[2].toLowerCase(), body: lines.slice(i + 1, end).join('\n') });
    plain.push('');
    for (let n = i + 1; n < end; n++) inside.add(n);
    i = end;
  }
  return { blocks, plain: plain.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'), lines, inside };
}

const FILE = /^===[ \t]+\S.*===[ \t]*$/, FENCED = /^[ \t]*`{3,}[\w+-]*[ \t]*$/, CLOSED = /^[ \t]*`{3,}[ \t]*$/;
/**
 * A folder of files as one source begins with the name of its first file. A README in it often has fences of its own, whatever
 * the brief says, so such a block goes to the last fence of the answer. Some also put each file into a block of its own;
 * ../craft/program/files.js takes those fences off. A line that only looks like such a name, in the middle of a program, is none.
 */
function folderOf({ lines, inside }) {
  const before = (i) => { while (i > 0 && !lines[i - 1].trim()) i--; return i > 0 && FENCED.test(lines[i - 1]); };
  const at = lines.findIndex((l, i) => FILE.test(l) && (!inside.has(i) || before(i)));
  if (at < 0) return '';
  let end = lines.length - 1;
  while (end > at && !CLOSED.test(lines[end])) end--;
  return end > at ? lines.slice(at, before(at) ? end : end + 1).join('\n') : '';
}

/** <<<< old ==== new >>>> as [[old, new]] */
function changesOf(body) {
  const lines = body.split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^<{4,}/.test(lines[i])) continue;
    let mid = i + 1, end;
    while (mid < lines.length && !/^={4,}[ \t]*$/.test(lines[mid])) mid++;
    for (end = mid + 1; end < lines.length && !/^>{4,}/.test(lines[end]);) end++;
    if (end >= lines.length) break;
    out.push([lines.slice(i + 1, mid).join('\n'), lines.slice(mid + 1, end).join('\n')]);
    i = end;
  }
  return out;
}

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
  const text = closed(String(reply).replace(/\r\n/g, '\n')), all = blocksOf(text), { blocks, plain, lines } = all;
  const of = (re) => re.exec(plain)?.[1]?.trim() || '', wholes = blocks.filter((b) => b.kind !== 'change');
  // Changes of a README may hold fences as well, so they are looked for up to the end.
  const from = lines.findIndex((l) => /^[ \t]*`{3,}[ \t]*change\b/i.test(l)), change = changesOf((from < 0 ? lines : lines.slice(from + 1)).join('\n'));
  // Between <<<< and >>>> it is a change, also without a fence around it or with the name of the language on the fence.
  if (change.length && from < 0) wholes.length = 0;
  const folder = change.length ? '' : folderOf(all);
  return {
    title: of(HEAD.title).replace(/^["“]|["”.]$/g, ''), options: options(of(HEAD.options)), score: HEAD.score.test(plain) ? Math.min(10, Number(of(HEAD.score))) : null, wrong: of(HEAD.wrong).split(/\s*\|\s*/).filter(Boolean),
    source: folder || wholes.sort((a, b) => b.body.length - a.body.length)[0]?.body || '', change,
    done: !blocks.length && !change.length && ENDS.done.test(plain) ? of(ENDS.done) || 'It’s ready.' : '', cannot: blocks.length ? '' : of(ENDS.cannot),
  };
}

const no = (text) => Object.assign(new Error(text), { mend: true, inner: true }); // inner: nothing that the user should hear
/** The same lines, only all of them further in or out, and blank lines more or less: the new ones move along. Null when that is not plain. */
function shifted(lines, want, now) {
  const deep = (l) => l.length - l.trimStart().length, wants = want.filter((l) => l.trim()), full = lines.map((l, i) => i).filter((i) => lines[i].trim()), hits = [], places = new Map();
  if (!wants.length) return null;
  // Looked for from the line of it that is there least often, so that nothing takes long however much there is.
  full.forEach((at, i) => { const l = lines[at].trim(); places.has(l) ? places.get(l).push(i) : places.set(l, [i]); });
  const [k0, found] = wants.map((w, k) => [k, places.get(w.trim()) || []]).reduce((a, b) => (b[1].length < a[1].length ? b : a));
  if (found.length > 50) return null;
  for (const i of found.map((x) => x - k0).filter((x) => x >= 0 && x + wants.length <= full.length)) {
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
  if (size < 24 || size > 8000 || wants.length > 80) return null; // too short to be sure, or so long that whoever wrote it should copy it
  const pairs = (t) => { const m = new Map(); for (let i = 1; i < t.length; i++) { const k = t.slice(i - 1, i + 1); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const same = (a, b) => { if (a === b) return 1; const x = pairs(a), y = pairs(b); let n = 0; for (const [k, v] of x) n += Math.min(v, y.get(k) || 0); return (2 * n) / Math.max(1, a.length + b.length - 2); };
  const flat = wants.map((l) => l.trim()), hits = [], name = (l) => /[\p{L}\p{N}]+/u.exec(l)?.[0]; // what a line is called has to be right
 
  const names = full.map((i) => name(lines[i])), called = flat.map(name), places = [];
  for (let i = 0; i + flat.length <= full.length && places.length < 100; i++) if (called.every((n, k) => n === names[i + k])) places.push(i);
  if (places.length === 100) return null;
  for (const i of places) {
    const near = Math.min(...flat.map((w, k) => same(w, lines[full[i + k]].trim())));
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
      const lines = out.split('\n'), want = old.split('\n').map((l) => l.trimEnd()), all = `\n${lines.map((l) => l.trimEnd()).join('\n')}\n`, bit = `\n${want.join('\n')}\n`;
      const first = all.indexOf(bit), second = first >= 0 && all.indexOf(bit, first + 1) >= 0, at = first < 0 ? [] : [all.slice(0, first).split('\n').length - 1, ...(second ? [-1] : [])];
      const moved = at.length ? null : shifted(lines, want, now);
      if (moved !== null) { out = moved; continue; }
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
