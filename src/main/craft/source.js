'use strict';
// How the model and Bob hand a source to each other: the whole of it once, and only the lines that change after that,
// which is quicker and costs a tenth of writing it out again.

const TICKS = /^[ \t]*(`{3,})[ \t]*([\w+-]*)/, CLOSES = /^[ \t]*(`{3,})[ \t]*$/;
const HEAD = { title: /^\s*title:\s*(.{2,80}?)\s*$/im, options: /^\s*options:\s*(.{2,400}?)\s*$/im, score: /^\s*score:\s*(\d+(?:\.\d+)?)/im, wrong: /^\s*wrong:\s*(.{2,600}?)\s*$/im };
const ENDS = { done: /^\s*done\b[:\s]*(.{0,400}?)\s*$/im, cannot: /^\s*cannot\b[:\s]+(.{2,400}?)\s*$/im };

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

/** @returns { title, options, score, wrong: [], source: '' | whole text, change: [[old, new]], done, cannot } */
function read(reply) {
  const text = String(reply).replace(/\r\n/g, '\n'), all = blocksOf(text), { blocks, plain, lines } = all;
  const of = (re) => re.exec(plain)?.[1]?.trim() || '', wholes = blocks.filter((b) => b.kind !== 'change');
  // Changes of a README may hold fences as well, so they are looked for up to the end.
  const from = lines.findIndex((l) => /^[ \t]*`{3,}[ \t]*change\b/i.test(l)), change = from < 0 ? [] : changesOf(lines.slice(from + 1).join('\n'));
  const folder = change.length ? '' : folderOf(all);
  return {
    title: of(HEAD.title).replace(/^["“]|["”.]$/g, ''), options: options(of(HEAD.options)), score: HEAD.score.test(plain) ? Math.min(10, Number(of(HEAD.score))) : null, wrong: of(HEAD.wrong).split(/\s*\|\s*/).filter(Boolean),
    source: folder || wholes.sort((a, b) => b.body.length - a.body.length)[0]?.body || '', change,
    done: !blocks.length && ENDS.done.test(plain) ? of(ENDS.done) || 'It’s ready.' : '', cannot: blocks.length ? '' : of(ENDS.cannot),
  };
}

const no = (text) => Object.assign(new Error(text), { mend: true, inner: true }); // inner: nothing that the user should hear
/** Puts changes into a source. Each has to fit in exactly one place, or nothing is changed at all. */
function amend(source, changes) {
  let out = source;
  for (const [old, now] of changes) {
    if (!old.trim()) throw no('A change needs the old lines that it replaces.');
    let from = out.indexOf(old), to = from + old.length;
    if (from >= 0 && out.indexOf(old, from + 1) >= 0) throw no(`These lines are there more than once, give more of what is around them:\n${old.slice(0, 200)}`);
    if (from < 0) { // spaces at the ends of lines are not worth another turn
      const lines = out.split('\n'), want = old.split('\n').map((l) => l.trimEnd()), all = `\n${lines.map((l) => l.trimEnd()).join('\n')}\n`, bit = `\n${want.join('\n')}\n`;
      const first = all.indexOf(bit), more = first >= 0 && all.indexOf(bit, first + 1) >= 0;
      if (first < 0 || more) throw no(`These lines are not in the source${more ? ' only once' : ''}. Write the whole source again, or the old lines exactly as they are:\n${old.slice(0, 200)}`);
      const at = [all.slice(0, first).split('\n').length - 1];
      from = lines.slice(0, at[0]).join('\n').length + (at[0] ? 1 : 0);
      to = from + lines.slice(at[0], at[0] + want.length).join('\n').length;
    }
    out = out.slice(0, from) + now + out.slice(to);
  }
  return out;
}

module.exports = { read, amend, options };
