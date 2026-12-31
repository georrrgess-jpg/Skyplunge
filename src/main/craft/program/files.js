'use strict';
// A small program is a folder of files, but the model and Bob hand each other one text, see ../source.js. Here the one becomes
// the other: every file begins with a line that has its name in it, so that a change of three lines stays a change of three lines.
//
//   === index.html ===
//   <!doctype html>
//   === js/game.js ===
//   'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { hide, GONE } = require('../../code/hidden');

const HEAD = /^={3} ?([^=\n]{1,120}?) ?={3}[ \t]*$/;
const KINDS = new Set(['web', 'script', 'tool']);
// What a program of Bob's is made of. Nothing in here starts by itself on a double click except a page in the browser.
const TYPES = new Set(['html', 'css', 'js', 'mjs', 'cjs', 'json', 'svg', 'md', 'txt', 'csv', 'tsv', 'py', 'ps1', 'sql', 'toml', 'ini', 'yml', 'yaml', 'webmanifest', 'xml', 'example', 'sh', 'ts']);
const BARE = new Set(['.gitignore', '.editorconfig', 'license', 'dockerfile', 'makefile']);
const MOST_FILES = 40, MOST_LETTERS = 400000;
const MARK = /\[left out [0-9a-f]{6}\]/;
const TRY = 'try/'; // made-up things to try a script on; they are not handed over

const typeOf = (name) => path.posix.extname(name).slice(1).toLowerCase();
/** A name that stays in the folder and that Windows takes, or '' */
function named(name) {
  const parts = name.trim().replace(/\\/g, '/').replace(/^\.\//, '').split('/');
  const fine = parts.every((p) => p && p !== '.' && p !== '..' && p.length < 50 && !/ {2}|^ /.test(p) && !/[<>:"|?*\x00-\x1f]/.test(p) && !/[. ]$/.test(p) && !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(p));
  return fine && parts.length < 7 ? parts.join('/') : '';
}

/** @returns { files: Map of name -> text, wrong: ['…'] } */
function split(source) {
  const files = new Map(), wrong = [];
  let at = '', lines = [];
  // A model may close a block after each file, or open one for each: those fences are not part of the file.
  const bare = () => {
    while (lines.length && !lines.at(-1).trim()) lines.pop();
    while (lines.length && !lines[0].trim()) lines.shift();
    const fence = (l) => /^\s*`{3,}[\w+-]*\s*$/.test(l || ''), n = lines.filter(fence).length;
    if (/^\s*`{3,}\s*$/.test(lines.at(-1) || '') && (typeOf(at) !== 'md' || n % 2)) { lines.pop(); if (typeOf(at) !== 'md' && fence(lines[0])) lines.shift(); }
  };
  const over = () => { bare(); if (at) files.set(at, `${lines.join('\n').trimEnd()}\n`); };
  for (const line of String(source).replace(/\r\n/g, '\n').split('\n')) {
    const m = HEAD.exec(line);
    if (!m) { if (at) lines.push(line); else if (line.trim() && !wrong.length) wrong.push('The block has to begin with the name of its first file, on a line of its own: === index.html ==='); continue; }
    over();
    lines = [];
    at = named(m[1]);
    if (!at) wrong.push(`“${m[1]}” can’t be the name of a file. Use a path inside the folder, such as js/game.js.`);
    else if (files.has(at)) wrong.push(`${at} is there twice.`);
    else if (!(at.startsWith(TRY) && !/^(?:com|bat|cmd|scr|lnk|url|vbs|js?e|wsf|hta|reg)$/.test(typeOf(at))) && !TYPES.has(typeOf(at)) && !BARE.has(path.posix.basename(at).toLowerCase())) wrong.push(`${at}: files of this kind are not made. Use ${[...TYPES].slice(0, 12).join(', ')} and the like; pictures are SVG or drawn on a canvas.`);
  }
  over();
  if (files.size > MOST_FILES) wrong.push(`${files.size} files are too many; ${MOST_FILES} at most.`);
  if (source.length > MOST_LETTERS) wrong.push('This is too long for a small program.');
  return { files, wrong };
}
const join = (files) => [...files].map(([name, text]) => `=== ${name} ===\n${text.trimEnd()}`).join('\n');

/** What it is and where it starts, from the options and otherwise from the files. */
function about(files, options = {}) {
  const names = [...files.keys()].filter((n) => !n.startsWith(TRY)), said = String(options.main || '').replace(/^\.\//, '');
  const kind = KINDS.has(options.kind) ? options.kind : names.some((n) => typeOf(n) === 'html') ? 'web' : names.some(isTest) ? 'tool' : 'script';
  const main = files.has(said) ? said : kind === 'web' ? ['index.html', ...names].find((n) => files.has(n) && typeOf(n) === 'html') || '' : names.find((n) => /^(?:main|index|app|cli)\.(?:py|m?js|cjs|ps1)$/.test(n)) || names.find((n) => /^(?:py|m?js|cjs|ps1)$/.test(typeOf(n)) && !isTest(n)) || '';
  return { kind, main, names, said };
}
const isTest = (name) => /(?:^|\/)(?:test_[^/]+\.py|[^/]+_test\.py|[^/]+\.(?:test|spec)\.[cm]?js)$|^tests?\/[^/]+\.[cm]?js$/.test(name);

/** Writes them below `dir`, which is Bob's own and new. */
function write(files, dir) {
  for (const [name, text] of files) {
    const to = path.join(dir, ...name.split('/'));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, typeOf(name) === 'ps1' ? `\uFEFF${text}` : text); // Windows PowerShell takes a script without the mark for an old code page
  }
}

/**
 * The source as it is in the user's folder now, when they have changed something in it since. Their work goes on being part of it.
 * @returns the source, or '' when it cannot be told any more
 */
const markOf = (project, value) => `[left out ${crypto.createHash('sha256').update(`${project.folder}\n${value}`).digest('hex').slice(0, 6)}]`;
/** The text with a mark for each key that they have written into it, and what each mark stands for. */
function mask(text, project, kept = new Map()) {
  const now = hide(text).split('\n');
  const out = text.split('\n').map((line, i) => {
    if (now[i] === line || now[i] === undefined) return line;
    const parts = now[i].split(GONE), m = new RegExp(`^${parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*?)')}$`).exec(line);
    if (!m) { const mark = markOf(project, line); kept.set(mark, line); return mark; }
    return parts.reduce((all, p, k) => { const mark = markOf(project, m[k]); kept.set(mark, m[k]); return all + mark + p; });
  });
  return { text: out.join('\n'), kept };
}
/** Puts the keys back before the files are written: they are read from the user's files again, and are kept nowhere else. */
function unmask(files, project) {
  const kept = new Map(), lost = new Set();
  if (project && [...files.values()].some((t) => MARK.test(t))) for (const f of project.files || []) { try { mask(fs.readFileSync(f.path, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'), project, kept); } catch {} }
  const out = new Map([...files].map(([n, t]) => [n, t.replace(new RegExp(MARK, 'g'), (mark) => { if (kept.has(mark)) return kept.get(mark); lost.add(n); return mark; })]));
  return { files: out, lost: [...lost] };
}

function reread(project) {
  const { files } = split(project.source), { wished, PAINTED } = require('./kit');
  let all = '';
  for (const f of project.files || []) {
    const name = path.relative(project.folder, f.path).split(path.sep).join('/');
    if (!files.has(name)) continue;
    try {
      const text = fs.readFileSync(f.path, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
      if (wished(name, files.get(name)) && text.startsWith(PAINTED)) { all += name; continue; } // painted by Bob after a line of the model, which is what counts
      if (text.length > MOST_LETTERS || text.includes('\0') || text.split('\n').some((l) => HEAD.test(l))) return '';
      files.set(name, mask(text, project).text); // the source goes to the model, and their keys don't
    } catch (e) { if (e.code !== 'ENOENT') return ''; } // what they have deleted is needed all the same
    all += name;
  }
  return all ? join(files) : '';
}

module.exports = { split, join, about, write, reread, unmask, isTest, typeOf, TRY, TYPES };
