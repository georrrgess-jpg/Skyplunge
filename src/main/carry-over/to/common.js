'use strict';
// What every target of "Carry over" needs: whether what was read back is what was meant, how a failure is told, and
// how steps get into the history and out of it again.
const { createHash } = require('node:crypto');
const { back, same } = require('../shape');
const { fold } = require('../labels');
const { Trouble } = require('../types');

const hashOf = (v) => createHash('sha1').update(typeof v === 'string' ? v : JSON.stringify(v)).digest('hex').slice(0, 20);
const clear = (s) => String(s ?? '').replace(/[\s\u00a0]+/g, ' ').trim();
const bare = (file) => String(file).split(/[\\/]/).pop().replace(/\.\w{2,5}$/, '');
/** Words that only say what kind of thing it is: "my expenses sheet" is one that is called Expenses. */
const KIND = /\b(?:the|my|our|this|that|an?|please|open|new|excel|word|csv|google|sheets?|spreadsheets?|workbooks?|files?|tables?|tabelle|lists?|liste|documents?|docs?|templates?|forms?|widgets?|called|named|in|on|of|for)\b/gi;
const wordsOf = (name) => fold(clear(String(name || '').replace(/\.(?:xls[xm]?|csv|tsv|docx?)$/i, '').replace(KIND, ' '))).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** How well a name is meant by what was said: 3 it is the same, 2 all words are in it, 1 their beginnings are, 0 not at all. */
function fits(said, name) {
  // "New members.xlsx" is another file than "Members.xlsx", though "my new expenses sheet" is Expenses.
  const want = wordsOf(said), full = fold(clear(name)).split(/[^\p{L}\p{N}]+/u).filter(Boolean), own = wordsOf(name), have = own.length && /\bnew\b/i.test(clear(name)) && !/\bnew\b/i.test(said) ? ['new', ...own] : own;
  if (!want.length || !full.length) return 0;
  if (want.join(' ') === (have.length ? have : full).join(' ')) return 3;
  if (want.every((w) => full.includes(w))) return 2;
  const stem = (w) => w.replace(/(?:es|s|n|en)$/, '');
  return want.every((w) => w.length > 3 && full.some((h) => h.startsWith(stem(w)) || (h.length > 3 && w.startsWith(stem(h))))) ? 1 : 0;
}
/** Only those that fit best. @param nameOf (item) => text or several */
function pick(list, said, nameOf) {
  const all = list.map((x) => [x, Math.max(0, ...[nameOf(x)].flat().map((n) => fits(said, n)))]).filter(([, n]) => n), top = Math.max(0, ...all.map(([, n]) => n));
  return all.filter(([, n]) => n === top).map(([x]) => x);
}

/** Whether a cell or a box holds now what was put there. @param found a text, a number or { date } */
function arrived(cell, field, found) {
  const has = back(found, field) || clear(found?.date || found), like = { ...field, type: ['name', 'text', 'address', ''].includes(field.type) ? 'text' : field.type };
  if ([cell.value, cell.put].some((v) => v && same(has, back(v, like) || v, field.type))) return true;
  // A box may show the same number or day in its own way.
  return typeof found === 'string' && !!found.trim() && clear(found) === clear(cell.put);
}
const shown = (v) => clear(v?.date ? String(v.date).slice(0, 10) : v).slice(0, 120);

/** What went wrong inside a program, as something that can be said. @param name what the document is called */
function told(e, name, program = 'Excel') {
  if (e?.name === 'Trouble' || e?.name === 'AbortError') return e;
  const message = String(e?.message || '');
  switch (e?.code) {
    case 'changed': return new Trouble(`“${name}” has changed in the meantime.`, 'changed');
    case 'stopped': return Object.assign(new Error('stopped'), { name: 'AbortError' });
    case 'closed': case 'gone': return new Trouble(`“${name}” is not open any more.`, 'closed');
    case 'busy': case 'slow': return new Trouble(`${program} doesn’t answer. Finish the cell you are in, or close the window that is open there.`, 'locked');
    case 'protected': return new Trouble(/enable editing/i.test(message) ? `“${name}” is in Protected View. Press “Enable Editing” there first.` : `“${name}” is protected, so I can’t write in it.`, 'locked');
    case 'missing': return new Trouble(`I can’t reach ${program} on this PC.`);
    case 'nothing': return new Trouble(`${message.charAt(0).toUpperCase()}${message.slice(1)}${/[.!?]$/.test(message) ? '' : '.'}`);
    default:
  }
  if (e?.held) return new Trouble(`“${name}” is open in another program. Close it there first.`, 'open-elsewhere');
  return e?.short || e?.said ? new Trouble(message) : e;
}

/** The pieces of ../../parts/undo, when it is there. */
const undoOf = (ctx) => ctx.parts?.undo?.inside || null;
/** Notes something that has been done, so that "undo that" takes it back. */
const noted = (ctx, step, text = '', said = '') => (carried(ctx), undoOf(ctx)?.done(step, { text, said }) || null);
/** "Undo that" right after it means this job, and not ctrl+z in the program in front, whatever kinds of steps it has. */
function carried(ctx) {
  const undo = undoOf(ctx), job = undo?.current?.();
  if (job?.beside && !job.carried) undo.journal.patch(job, { carried: true });
}
/** A step that he has taken back by himself is not there to be undone any more. @param rest what is left of it */
function struck(ctx, is, rest = null) {
  const journal = undoOf(ctx)?.journal;
  for (const job of (journal?.jobs || []).slice(0, 6)) {
    const step = job.steps.find((s) => !s.failed && is(s));
    if (step) return journal.mark(job, step, rest || { failed: true }), true;
  }
  return false;
}

/** A file that is only in the cloud takes no room here, and reading it would fetch it. */
const away = (s, win = process.platform === 'win32') => win && s.size > 4096 && s.blocks === 0;

module.exports = { away, hashOf, clear, bare, wordsOf, fits, pick, arrived, shown, told, undoOf, noted, carried, struck };
