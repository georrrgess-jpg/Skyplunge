'use strict';
// Turns a model's answer into a small change of the user's files: read, laid over what is there, looked over, shown, and
// written only when nothing has changed meanwhile. The blocks are those of ../craft/source.js, with a line "file: PATH" before each file's.
const fs = require('fs');
const { worse } = require('./right');
const { LOOSE } = require('./precise').json; // files that may have comments
const path = require('path');
const vm = require('vm');
const os = require('os');
const { read, amend } = require('../craft/source');
const { fenced } = require('../critic/fenced');
const { place, open, bytes, hash, said } = require('./files');
const { GONE, hide } = require('./hidden');
const safe = require('../safe-file');

const mend = (text) => Object.assign(new Error(text), { mend: true });
const MOST_FILES = 12, MOST_LINES = 600;
const HEAD = /^[ \t]*(?:#+[ \t]*|\*\*)?file:[ \t]*[`"]?([^\n`"*]+?)[`"]?(?:\*\*)?[ \t]*$/gim;

/** @returns [{ file, change: [[old, new]], whole }] of an answer */
function parse(reply) {
  const text = String(reply).replace(/\r\n/g, '\n'), blank = fenced(text, (b) => b.replace(/[^\n]/g, ' ')); // a "file:" inside a block is part of that file
  const heads = [...blank.matchAll(HEAD)].map((m) => ({ at: m.index, end: m.index + m[0].length, file: m[1].trim() })), out = new Map();
  for (const [i, h] of heads.entries()) {
    const r = read(text.slice(h.end, heads[i + 1]?.at)), had = out.get(h.file) || { file: h.file, change: [], whole: '' };
    had.change.push(...r.change);
    had.whole ||= r.source;
    if (r.change.length || r.source) out.set(h.file, had);
  }
  return [...out.values()];
}

/** The old lines somewhere else than they stand, or further in: when they fit in one place but for that, it is taken for a slip. */
function reindented(text, [old, now]) {
  const lines = text.split('\n'), want = old.replace(/^\n+|\s+$/g, '').split('\n'), bare = want.map((l) => l.trim()), hits = [];
  for (let i = 0; i + want.length <= lines.length; i++) if (bare.every((l, k) => lines[i + k].trim() === l)) hits.push(i);
  if (hits.length !== 1 || bare.join('').length < 6) return null;
  const pad = (l) => /^[ \t]*/.exec(l)[0], first = bare.findIndex(Boolean), here = pad(lines[hits[0] + first]), theirs = pad(want[first]);
  // Every line has to be off by the same amount, or what is meant is not certain.
  if (!want.every((l, k) => !l.trim() || (theirs + pad(lines[hits[0] + k]).slice(here.length) === pad(l) && pad(lines[hits[0] + k]).startsWith(here)))) return null;
  const moved = now.split('\n').map((l) => (l.trim() ? here + (l.startsWith(theirs) ? l.slice(theirs.length) : l.trimStart()) : l));
  return [lines.slice(hits[0], hits[0] + want.length).join('\n'), moved.join('\n')];
}

/** One file's new text. Every part has to fit in exactly one place, from the start of a line to the end of one. */
function lay(text, changes, name) {
  let out = text;
  for (const [old, now] of changes) {
    if (old.includes(GONE)) throw mend(`${name}: a line with ${GONE} in it holds a key and can’t be changed. Leave those lines out of the old ones.`);
    if (now.includes(GONE)) throw mend(`${name}: ${GONE} is not what stands there. Don’t write it into the file.`);
    let pair = [old, now], at = old ? out.indexOf(old) : -1;
    if (at < 0) pair = reindented(out, pair) || pair;
    else {
      const before = out.slice(out.lastIndexOf('\n', at - 1) + 1, at), end = out.indexOf('\n', at + old.length), after = out.slice(at + old.length, end < 0 ? out.length : end);
      if (before.trim() || after.trim()) throw mend(`${name}: give whole lines as the old ones, “${old.split('\n')[0].trim().slice(0, 80)}” is only a part of one.`);
    }
    try { out = amend(out, [pair]); } catch (e) { throw e.mend ? mend(`${name}: ${e.message.replace('the source', 'the file').replace('Write the whole source again, or', 'Read that part again and give')}`) : e; }
  }
  return out;
}

/** The lines of two texts as [' ' | '-' | '+', line, number in the old one, number in the new one]. */
function compare(a, b) {
  const x = a.split('\n'), y = b.split('\n'), out = [];
  let head = 0, tail = 0;
  while (head < x.length && head < y.length && x[head] === y[head]) head++;
  while (tail < x.length - head && tail < y.length - head && x[x.length - 1 - tail] === y[y.length - 1 - tail]) tail++;
  for (let i = 0; i < head; i++) out.push([' ', x[i], i, i]);
  const p = x.slice(head, x.length - tail), q = y.slice(head, y.length - tail);
  if (p.length * q.length > 4e6) { // too much to look for what is the same
    p.forEach((l, i) => out.push(['-', l, head + i, -1]));
    q.forEach((l, i) => out.push(['+', l, -1, head + i]));
  } else {
    const w = q.length + 1, long = new Uint32Array((p.length + 1) * w);
    for (let i = p.length - 1; i >= 0; i--) for (let j = q.length - 1; j >= 0; j--) long[i * w + j] = p[i] === q[j] ? long[(i + 1) * w + j + 1] + 1 : Math.max(long[(i + 1) * w + j], long[i * w + j + 1]);
    for (let i = 0, j = 0; i < p.length || j < q.length;) {
      if (i < p.length && j < q.length && p[i] === q[j]) out.push([' ', p[i], head + i++, head + j++]);
      else if (i < p.length && (j === q.length || long[(i + 1) * w + j] >= long[i * w + j + 1])) out.push(['-', p[i], head + i++, -1]);
      else out.push(['+', q[j], -1, head + j++]);
    }
  }
  for (let i = tail; i > 0; i--) out.push([' ', x[x.length - i], x.length - i, y.length - i]);
  return out;
}

/** A unified diff, as `git diff` shows it. */
function diff(name, a, b, { fresh = false, near = 3 } = {}) {
  const all = fresh ? b.replace(/\n$/, '').split('\n').map((l, i) => ['+', l, -1, i]) : compare(a, b), keep = all.map(() => false);
  all.forEach((l, i) => { if (l[0] !== ' ') for (let k = Math.max(0, i - near); k <= Math.min(all.length - 1, i + near); k++) keep[k] = true; });
  const out = [`--- ${fresh ? '/dev/null' : `a/${name}`}`, `+++ b/${name}`];
  for (let i = 0; i < all.length; i++) {
    if (!keep[i]) continue;
    let end = i;
    while (end < all.length && keep[end]) end++;
    const part = all.slice(i, end), olds = part.filter((l) => l[0] !== '+'), news = part.filter((l) => l[0] !== '-');
    out.push(`@@ -${olds.length ? olds[0][2] + 1 : 0},${olds.length} +${news.length ? news[0][3] + 1 : 0},${news.length} @@`, ...part.map((l) => l[0] + l[1]));
    i = end;
  }
  return out.join('\n');
}

/** The lines of the old text that a change touches, for the question: "line 14", "lines 14 to 18 and 40". */
function where(a, b) {
  const all = compare(a, b), spans = [];
  let near = 0;
  for (const l of all) {
    if (l[0] === ' ') { near = l[2] + 1; continue; }
    const n = l[0] === '-' ? l[2] + 1 : Math.max(1, near), last = spans.at(-1);
    if (last && n <= last[1] + 2) last[1] = Math.max(last[1], n);
    else spans.push([n, n]);
    if (l[0] === '-') near = n;
  }
  const said = spans.slice(0, 4).map(([p, q]) => (p === q ? `${p}` : `${p} to ${q}`)), one = spans.length === 1 && spans[0][0] === spans[0][1];
  return `line${one ? '' : 's'} ${said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0]}${spans.length > 4 ? ' and others' : ''}`;
}

/** Whether a text can be what its name says. Only looked at, never run. @returns what is wrong, or '' */
async function syntax(name, text, { node = '', python = '', start } = {}) {
  const ext = path.extname(name).toLowerCase();
  if (ext === '.json' && !LOOSE.test(name)) { try { JSON.parse(text.replace(/^\ufeff/, '')); } catch (e) { return `it is no valid JSON any more: ${e.message.slice(0, 140)}`; } }
  if (/^\.[cm]?js$/.test(ext)) {
    let wrong = '';
    if (ext !== '.mjs') try { new vm.Script(`(function (exports, require, module, __filename, __dirname) {${text.replace(/^#!.*/, '')}\n})`, { filename: path.basename(name) }); return ''; } catch (e) { wrong = `${/:(\d+)/.exec(e.stack)?.[1] ? `line ${/:(\d+)/.exec(e.stack)[1]}: ` : ''}${e.message}`; }
    // It may be one with import and export, which only node itself can look at.
    if (/<[A-Za-z][^>]*>/.test(text) && /\breact\b|\bjsx\b/i.test(text)) return '';
    if (ext === '.mjs' || /^\s*(?:import|export)\b|\bawait\b|import\.meta/m.test(text)) {
      if (!node) return '';
      const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'bob-look-')), file = path.join(dir, 'look.mjs');
      try {
        await fs.promises.writeFile(file, text);
        const { code, err } = await start(node, ['--check', file], { ms: 8000, cwd: dir });
        return code ? `${/look\.mjs:(\d+)/.exec(err)?.[1] ? `line ${/look\.mjs:(\d+)/.exec(err)[1]}: ` : ''}${/^\w*Error: .*$/m.exec(err)?.[0] || 'it can’t be read as JavaScript'}` : '';
      } catch { return ''; } finally { await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {}); }
    }
    return wrong;
  }
  if (ext === '.py' && python) {
    try {
      const { code, err } = await start(python, ['-I', '-S', '-c', 'import ast,sys\nast.parse(sys.stdin.buffer.read())'], { input: text, ms: 8000, cwd: os.tmpdir() });
      return code && /SyntaxError|IndentationError|TabError/.test(err) ? `${/line (\d+)\s*$/m.exec(err) ? `line ${[...err.matchAll(/File "<unknown>", line (\d+)/g)].at(-1)?.[1]}: ` : ''}${/^(?:SyntaxError|IndentationError|TabError): .*$/m.exec(err)?.[0]}` : '';
    } catch { return ''; }
  }
  return '';
}

/**
 * What an answer would change, without changing anything. Throws { mend: true } for what the model can put right.
 * @param o { dir, files, look: options of syntax }
 * @returns { parts: [{ name, file, fresh, was, text, data, where }], diff, asks: "src/a.js (line 4)" }
 */
async function plan(answer, { dir, files, look = {} }) {
  const list = typeof answer === 'string' ? parse(answer) : answer, parts = [];
  if (!list.length) throw mend('There was no change in that. Write a line "file: PATH", then a ```change block.');
  if (list.length > MOST_FILES) throw mend(`That is ${list.length} files at once. Change no more than ${MOST_FILES}.`);
  for (const p of list) {
    let at;
    try { at = await place(dir, p.file, { files, fresh: !p.change.length }); } catch (e) { throw e.said && !/outside|git’s own|keys/.test(e.message) ? mend(`${p.file}: ${e.message}.`) : e; }
    if (parts.some((x) => x.file === at.file)) throw mend(`${at.name} is there twice.`);
    if (!p.change.length) {
      if (at.there) throw mend(`${at.name} is there already. Change it with a \`\`\`change block instead of writing it anew.`);
      if (p.whole.includes(GONE)) throw mend(`${at.name}: don’t write ${GONE} into a file.`);
      const text = p.whole.replace(/\n*$/, '\n'), wrong = await syntax(at.name, text, look);
      if (wrong) throw mend(`${at.name}: ${wrong}.`);
      parts.push({ ...at, fresh: true, was: null, text, data: Buffer.from(text), where: `new, ${text.split('\n').length - 1} lines` });
      continue;
    }
    const was = await open(at.file), text = lay(was.text, p.change, at.name);
    if (text === was.text) throw mend(`${at.name}: that changes nothing.`);
    const wrong = await syntax(at.name, text, look);
    if (wrong && !(await syntax(at.name, was.text, look))) throw mend(`${at.name} would be broken: ${wrong}. Nothing was changed.`);
    const all = compare(was.text, text), kept = [];
    for (const l of all) if (l[3] >= 0) kept[l[3]] = l[2];
    parts.push({ ...at, fresh: false, was, text, data: bytes(text, was, kept), where: where(was.text, text), lines: all.filter((l) => l[0] !== ' ').length });
  }
  if (parts.reduce((n, p) => n + (p.lines || 0), 0) > MOST_LINES) throw mend(`That changes more than ${MOST_LINES} lines. Make it smaller.`);
  // The checkers of single kinds of files, once all new names are known: only what this change adds counts.
  const names = files?.length ? [...files, ...parts.filter((p) => p.fresh).map((p) => p.name)] : [], wrong = [], careful = [];
  for (const p of parts) {
    const w = worse(dir, p.name, p.was ? p.was.text : null, p.text, names);
    wrong.push(...w.wrong.map((s) => `${p.name}, ${s}`));
    careful.push(...w.careful);
  }
  if (wrong.length) throw mend(`${wrong.slice(0, 6).join('\n')}\nNothing was changed.`);
  return { parts, careful, diff: hide(parts.map((p) => diff(p.name, p.was?.text || '', p.text, { fresh: p.fresh })).join('\n')), asks: parts.map((p) => `${p.name} (${p.where})`) };
}

/**
 * Writes what was planned and agreed to, all of it or nothing.
 * @param book { keep(file) => a copy, note(step), mark(step, more), stamp(file) } of the journal, for "undo that"
 */
async function write(planned, { dir, book = null }) {
  const now = async (p) => { const at = await place(dir, p.name, { fresh: p.fresh }); if (at.file !== p.file) throw said(`${p.name} is somewhere else now, so I changed nothing`); return at.there ? hash(await fs.promises.readFile(p.file)) : ''; };
  for (const p of planned.parts) {
    if ((await now(p)) !== (p.was?.hash || '')) throw said(p.fresh ? `there is a ${p.name} now that isn’t mine, so I changed nothing` : `${p.name} has been changed in the meantime, so I changed nothing. Ask me again and I’ll start from how it is now`);
    if (fs.existsSync(`${p.file}.new`)) throw said(`there is a ${path.basename(p.file)}.new beside it, which I’d write over, so I changed nothing`);
  }
  const done = [];
  try {
    for (const p of planned.parts) {
      const step = await book?.before(p);
      done.push({ p, step });
      await safe.write(p.file, p.data);
      if (p.was) await fs.promises.chmod(p.file, p.was.mode).catch(() => {}); // a script stays one that can be started
      else await fs.promises.chmod(p.file, 0o644).catch(() => {});
      if (hash(await fs.promises.readFile(p.file)) !== hash(p.data)) throw said(`${p.name} didn’t arrive on the disk as it should`);
      await book?.after(p, step);
    }
  } catch (e) {
    // Half a change is worse than none: those that are written already go back to how they were.
    for (const { p, step } of done.reverse()) {
      if (p.fresh) await fs.promises.rm(p.file, { force: true }).catch(() => {});
      else await safe.write(p.file, bytes(p.was.text, p.was, p.was.text.split('\n').map((_, i) => i))).then(() => fs.promises.chmod(p.file, p.was.mode)).catch(() => {});
      book?.failed?.(step);
    }
    throw e;
  }
  return planned.parts.map((p) => p.name);
}

module.exports = { parse, plan, write, diff, compare, where, syntax, lay };
