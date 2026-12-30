'use strict';
// Whether a file of a project is right, by the checkers in ./precise, and what a change makes worse. They are told which
// files there are, so that they can say what is missing; what may only come into being later, by a build, is no fault.
const fs = require('fs');
const path = require('path');
const precise = require('./precise');
const { slashes } = require('./files');

const MANY = 15000; // a list that long may have been cut off, and then nothing is missing for certain
const LATER = /(?:^|[/"“'` ])(?:dist|build|out|output|target|bin|obj|coverage|generated|node_modules|vendor|public\/build|\.next|\.nuxt|\.cache|\.venv|venv|tmp|\.env)(?=[/."”'` :,]|$)/i;

/** The names of the project and those that the text itself speaks of and that are on the disk, also where git leaves them out. */
function known(dir, name, text, files) {
  const all = new Set(files.map(slashes)), here = path.posix.dirname(slashes(name));
  // What a Dockerfile copies is counted from the folder it is built in, which may be its own or any above it.
  const from = [];
  if (precise.kindOf(name) === 'dockerfile') for (let d = here; d !== '.' && d !== '/'; d = path.posix.dirname(d)) from.push(d);
  for (const [w] of text.slice(0, 200000).matchAll(/[\w@.+-]+(?:[\\/][\w@.+-]+)*/g)) for (const base of ['.', here]) {
    const rel = path.posix.normalize(path.posix.join(base, slashes(w)));
    if (rel === '.' || rel.startsWith('..') || path.posix.isAbsolute(rel) || all.has(rel)) continue;
    try { all.add(fs.statSync(path.join(dir, rel)).isDirectory() ? `${rel}/.keep` : rel); } catch {}
  }
  for (const [w] of from.length ? text.slice(0, 200000).matchAll(/[\w@.+-]+(?:\/[\w@.+-]+)*/g) : []) if (from.some((d) => fs.existsSync(path.join(dir, d, w)))) { all.add(w); all.add(`${w}/.keep`); }
  return [...all];
}

/** @returns ['line 4: …'] what is wrong with this text under this name */
function faults(dir, name, text, files = []) {
  const alone = precise.check(name, text);
  if (!files.length || files.length > MANY) return alone;
  const had = new Set(alone);
  return precise.check(name, text, { files: known(dir, name, text, files) }).filter((s) => had.has(s) || !LATER.test(s.split(/ not there/)[0]));
}

const bare = (s) => s.replace(/\bline \d+/gi, 'line'), advice = (s) => /\bBetter:/.test(s), careful = (s) => /\bCareful:/.test(s);
/**
 * What a change adds: an old fault is not held against it, also when it has moved to another line.
 * @returns { wrong: what has to be put right, careful: what the user should know before the yes }
 */
function worse(dir, name, was, text, files) {
  const now = faults(dir, name, text, files).filter((s) => !advice(s)), old = was === null || !now.length ? [] : faults(dir, name, was, files).map(bare), added = [];
  for (const s of now) { const i = old.indexOf(bare(s)); if (i >= 0) old.splice(i, 1); else added.push(s); }
  return { wrong: added.filter((s) => !careful(s)), careful: added.filter(careful).map((s) => s.replace(/^line (\d+): /, '')) };
}

/** What the files are called that somebody means with "my Dockerfile". */
const NAMED = [
  [/\b(?:docker )?compose(?: file)?\b/i, 'compose'], [/\bdocker ?file\b/i, 'dockerfile'], [/\b(?:github |gitlab )?(?:workflows?|actions?|ci|pipeline)(?: (?:file|config))?\b/i, 'ci'],
  [/\b(?:launch|tasks)(?:\.json| config(?:uration)?| settings?)\b/i, 'vscode'], [/\bpackage[. ]json\b/i, 'package'], [/\bcrontab\b/i, 'cron'], [/\brequirements(?:\.txt| file)\b/i, 'requirements'], [/\bgit ?ignore\b/i, 'gitignore'],
];
function meant(words, files) {
  const kind = NAMED.find(([re]) => re.test(words))?.[1], hits = files.filter((f) => precise.kindOf(f) === kind);
  const exact = /\b(launch|tasks)\b/i.exec(words)?.[1].toLowerCase();
  return kind ? hits.filter((f) => !exact || path.posix.basename(f).toLowerCase().startsWith(exact)).sort((a, b) => a.length - b.length) : [];
}

const when = (d) => d.toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
/** A cron line in plain words, and when it comes next on the clock of this PC. */
function cron(line, now = new Date()) {
  const bad = precise.cron.wrong(line);
  if (bad) return { said: `That’s no valid cron line. ${bad.replace(/[.\s]*$/, '.')}`, known: bad, ok: false };
  const next = precise.cron.next(line, now, 3), words = precise.cron.say(line);
  return { said: `${words}${next.length ? ` Next on ${when(next[0])}.` : /starts\.$/.test(words) ? '' : ' That day never comes.'}`, known: `${words} Next: ${next.map(when).join('; ') || 'never'}. By this PC's clock; GitHub, containers and most servers run on UTC.`, detail: next.length ? `${next.map((d) => `- ${when(d)}`).join('\n')}\n\nThat’s by this PC’s clock. GitHub and most servers go by UTC.` : '', ok: true };
}
/** A pattern in plain words, with what is wrong or dangerous in it. */
function regex(re) {
  let bad = [], words = '';
  try { bad = precise.regex.check(re) || []; } catch (e) { bad = [e.message]; }
  try { words = precise.regex.say(re); } catch (e) { if (!bad.length) bad = [e.message]; }
  const list = [].concat(bad).map((x) => String(x).replace(/^line \d+: /, '').replace(/[.\s]*$/, '.'));
  return { said: [words, ...list.slice(0, 2)].filter(Boolean).join(' '), known: [words, ...list].filter(Boolean).join('\n'), ok: !list.length };
}

module.exports = { faults, worse, advice, meant, cron, regex, known };
