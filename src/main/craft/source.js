'use strict';
// How the model and Bob hand a source to each other: the whole of it once, and only the lines that change after that,
// which is quicker and costs a tenth of writing it out again.

const FENCE = /^[ \t]*(`{3,})[ \t]*([\w+-]*)[^\n]*\n([^]*?)\n?^[ \t]*\1[ \t]*$/gm;
const HEAD = { title: /^\s*title:\s*(.{2,80}?)\s*$/im, options: /^\s*options:\s*(.{2,400}?)\s*$/im, score: /^\s*score:\s*(\d+(?:\.\d+)?)/im, wrong: /^\s*wrong:\s*(.{2,600}?)\s*$/im };
const ENDS = { done: /^\s*done\b[:\s]*(.{0,400}?)\s*$/im, cannot: /^\s*cannot\b[:\s]+(.{2,400}?)\s*$/im };

/** "size=2 m, format=glb" as { size: '2 m', format: 'glb' } */
const options = (s) => Object.fromEntries((s || '').split(/[,;]\s*(?=[\w-]+\s*=)/).map((p) => /^\s*([\w-]+)\s*=\s*(.+?)\s*$/.exec(p)).filter(Boolean).map((m) => [m[1].toLowerCase(), m[2]]));

// A folder of files as one source begins with the name of its first file. A README in it often has fences of its own, whatever
// the brief says, so such a block goes to the last fence of the answer. The same goes for changes of a README.
// Some also put each file into a block of its own; ../craft/program/files.js takes those fences off.
const FOLDER = /^([ \t]*`{3,}[\w+-]*[ \t]*\n)?(===[ \t]+\S[^\n]*===[ \t]*\n[^]*\n)([ \t]*`{3,}[ \t]*)$/m;
const folderOf = (text) => { const m = FOLDER.exec(text); return !m ? '' : m[1] ? m[2].slice(0, -1) : m[2] + m[3]; };
const CHANGES = /^[ \t]*`{3,}[ \t]*change\b[^\n]*\n([^]*)$/im;

/** @returns { title, options, score, wrong: [], source: '' | whole text, change: [[old, new]], done, cannot } */
function read(reply) {
  const text = String(reply).replace(/\r\n/g, '\n'), blocks = [...text.matchAll(FENCE)].map((m) => ({ kind: m[2].toLowerCase(), body: m[3] })), plain = text.replace(FENCE, '').replace(/\s{100,}/g, '\n'); // a model that lost its way writes empty lines by the thousand
  const of = (re) => re.exec(plain)?.[1]?.trim() || '', wholes = blocks.filter((b) => b.kind !== 'change');
  // Nothing after the last closing mark can be a change, and looking for one there takes minutes when a model repeats itself.
  const rest = CHANGES.exec(text)?.[1] || '', closed = Math.max(rest.startsWith('>>>>') ? 0 : -1, rest.lastIndexOf('\n>>>>') + 1 || -1), end = closed < 0 ? 0 : (rest.indexOf('\n', closed) + 1 || rest.length);
  const change = [...rest.slice(0, end).matchAll(/^<{4,}[^\n]*\n([^]*?)\n?^={4,}[ \t]*\n([^]*?)\n?^>{4,}[^\n]*$/gm)].map((m) => [m[1], m[2]]);
  const folder = change.length ? '' : folderOf(text);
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
      const lines = out.split('\n'), want = old.split('\n').map((l) => l.trimEnd()), at = lines.flatMap((_, i) => (want.every((l, k) => lines[i + k]?.trimEnd() === l) ? [i] : []));
      if (at.length !== 1) throw no(`These lines are not in the source${at.length ? ' only once' : ''}. Write the whole source again, or the old lines exactly as they are:\n${old.slice(0, 200)}`);
      from = lines.slice(0, at[0]).join('\n').length + (at[0] ? 1 : 0);
      to = from + lines.slice(at[0], at[0] + want.length).join('\n').length;
    }
    out = out.slice(0, from) + now + out.slice(to);
  }
  return out;
}

module.exports = { read, amend, options };
