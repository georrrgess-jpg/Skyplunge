'use strict';
// Finds where something is in a project, on this PC and at once. "Where is the login handled" has no word of the code in
// it, so the words are cut down to their stems, a file's name counts, and the place where a thing is made comes before those where it is used.
const fs = require('fs');
const path = require('path');
const { hide, secretFile } = require('./hidden');
const { BINARY, MADE, LARGE } = require('./files');

const EMPTY = new Set('a an and are as at be been by can code could did do does done file files find for from function functions get gets handled handle handles happen happens has have how i in into is it its line made make makes me my of on or our out part place please project repo repository set show so that the their there this to used uses user users using was we were what when where which who will with would you your app class method defined definition implemented located live lives come comes called happening about'.split(' '));
const MORE = { login: ['signin', 'auth', 'authenticate'], signin: ['login', 'auth'], signup: ['register', 'registration'], register: ['signup'], logout: ['signout'], password: ['passwd', 'hash'], price: ['cost', 'amount', 'total'], delete: ['remove', 'destroy'], remove: ['delete'], error: ['exception', 'fail'], database: ['db', 'sql', 'query'], email: ['mail', 'smtp'], payment: ['pay', 'checkout', 'charge'], config: ['settings', 'options'], settings: ['config', 'preferences'], picture: ['image', 'photo'], tax: ['vat'], shipping: ['delivery'], basket: ['cart'], cart: ['basket'] };
const NAMED = "[A-Za-z_$][\\w$]*";
/** What makes a line the place where a name is made. The name is the first group. */
const MADE_HERE = [
  new RegExp(`^\\s*(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?(?:function\\*?|class|interface|enum|type|struct|trait|namespace|module)\\s+(${NAMED})`),
  new RegExp(`^\\s*(?:export\\s+)?(?:const|let|var)\\s+(${NAMED})\\s*(?::[^=]+)?=`),
  new RegExp(`^\\s*(?:async\\s+)?def\\s+(${NAMED})|^\\s*class\\s+(${NAMED})`),
  new RegExp(`^\\s*(?:pub(?:\\([^)]*\\))?\\s+)?(?:async\\s+|unsafe\\s+)*fn\\s+(${NAMED})`), new RegExp(`^func\\s+(?:\\([^)]*\\)\\s*)?(${NAMED})`),
  new RegExp(`^\\s*(?:(?:public|private|protected|internal|static|final|abstract|async|override|virtual|sealed|partial)\\s+)+(?:[\\w<>\\[\\],.?]+\\s+)?(?:class\\s+|interface\\s+|record\\s+|enum\\s+)?(${NAMED})\\s*[({]`),
  new RegExp(`^\\s*(?:async\\s+|static\\s+|get\\s+|set\\s+)*(${NAMED})\\s*\\([^)]*\\)\\s*\\{\\s*$`),
  new RegExp(`^\\s*(${NAMED})\\s*[:=]\\s*(?:async\\s*)?(?:function\\b|\\([^()]*\\)\\s*=>|[\\w$]+\\s*=>)|[{,]\\s*(${NAMED}):\\s*(?:async\\s*)?(?:function\\b|\\([^()]*\\)\\s*=>)`),
  new RegExp(`(?:module\\.)?exports\\.(${NAMED})\\s*=`), new RegExp(`^\\s*(?:app|router|server|api)\\.(?:get|post|put|patch|delete|use)\\(\\s*['"\`]([^'"\`]+)`),
];
const NOT_NAMES = /^(?:if|for|while|switch|catch|return|function|with|else|do|new|throw|await|typeof|super)$/;
const stem = (w) => { const s = w.toLowerCase(); return s.length > 5 ? s.replace(/(?:ations?|ating|ated|ings?|ed|es|s)$/, '') : s.length > 3 ? s.replace(/s$/, '') : s; };
const pieces = (name) => name.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[^A-Za-z\d]+/g, ' ').trim().toLowerCase().split(' ');

/** "where is the login handled" to its words that count. What is written like code, or in quotes, is taken as it stands. */
function wordsOf(query) {
  const exact = [...query.matchAll(/["“`']([^"”`']{2,80})["”`']/g)].map((m) => m[1]), rest = query.replace(/["“`'][^"”`']{2,80}["”`']/g, ' ');
  for (const w of rest.match(/[\w$.]+/g) || []) if (/[a-z][A-Z]|_|\w\.\w|\$/.test(w)) exact.push(w);
  const plain = (rest.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []).filter((w) => !EMPTY.has(w) && !exact.some((e) => e.toLowerCase().includes(w)));
  return { exact: [...new Set(exact)], plain: [...new Set(plain)] };
}

/** Whether a line makes something, and what: its name. */
function makes(line) {
  for (const re of MADE_HERE) { const m = re.exec(line), name = m && m.slice(1).find(Boolean); if (name && !NOT_NAMES.test(name)) return name; }
  return '';
}

/**
 * @returns [{ file, line, text, name, score }] the best first, not more than `most`, and not more than three of one file
 */
async function find(dir, files, query, { most = 8, signal } = {}) {
  const { exact, plain } = wordsOf(query);
  if (!exact.length && !plain.length) return [];
  const want = plain.map((w) => ({ stem: stem(w), more: (MORE[w] || MORE[stem(w)] || []).map(stem) })), low = exact.map((e) => e.toLowerCase()), hits = [];
  const looks = files.filter((f) => !BINARY.test(f) && !MADE.test(f) && !secretFile(f));
  for (let i = 0; i < looks.length; i += 48) {
    if (signal?.aborted) throw new Error('stopped');
    await Promise.all(looks.slice(i, i + 48).map(async (file) => {
      const full = path.join(dir, file), s = await fs.promises.lstat(full).catch(() => null);
      if (!s?.isFile() || s.size > LARGE) return;
      const text = await fs.promises.readFile(full, 'utf8').catch(() => ''), lower = text.toLowerCase();
      if (!text || text.includes('\0')) return;
      const called = pieces(file).map(stem), test = /(?:^|\/)(?:tests?|__tests__|spec)\/|[._](?:test|spec)\./i.test(file) || /(?:^|\/)test_/.test(file), prose = /\.(?:md|txt|rst|html?|json|ya?ml|css|scss|csv|svg)$/i.test(file);
      const inName = want.reduce((n, w) => n + (called.includes(w.stem) ? 3 : w.more.some((x) => called.includes(x)) ? 1.5 : 0), 0);
      if (!low.some((e) => lower.includes(e)) && !want.some((w) => lower.includes(w.stem) || w.more.some((x) => lower.includes(x))) && !inName) return;
      const lines = text.split(/\r?\n/), got = [];
      for (let n = 0; n < lines.length; n++) {
        const line = lines[n], l = line.toLowerCase();
        if (line.length > 600) continue;
        let score = 0, has = 0;
        for (const e of low) if (l.includes(e)) score += 6, has++;
        for (const w of want) if (l.includes(w.stem)) score += 3, has++; else if (w.more.some((x) => l.includes(x))) score += 1.2, has++;
        const name = score || inName ? makes(line) : '';
        if (!score && !(inName && name)) continue;
        if (name) {
          const own = pieces(name).map(stem);
          score += low.some((e) => name.toLowerCase() === e.split('.').at(-1)) ? 14 : 0;
          score += want.reduce((k, w) => k + (own.includes(w.stem) ? 5 : w.more.some((x) => own.includes(x)) ? 2.5 : 0), 0) + 1.5;
        }
        if (has > 1) score += has * 2;
        score += Math.min(6, inName);
        if (/^\s*(?:\/\/|#|\*|\/\*|--)/.test(line)) score -= 2;
        if (/^\s*(?:import|from|using|use|#include)\b|\brequire\(|^\s*(?:module\.exports|export \{)/.test(line)) score -= 3;
        if (test) score *= 0.5;
        if (prose) score *= 0.45;
        got.push({ file, line: n + 1, text: line.trim().slice(0, 160), name, score });
      }
      hits.push(...got.sort((a, b) => b.score - a.score || a.line - b.line).slice(0, 3));
    }));
  }
  const best = hits.sort((a, b) => b.score - a.score || (a.file < b.file ? -1 : 1) || a.line - b.line).slice(0, most).filter((h, _, all) => h.score > 0 && h.score >= all[0].score * 0.25);
  return best.map((h) => ({ ...h, text: hide(h.text) }));
}

/** Lines of a file with their numbers, without keys. */
function piece(text, from = 1, to = from + 60, mark = 0) {
  const lines = hide(text).split('\n'), a = Math.max(1, from), b = Math.min(lines.length, to);
  return lines.slice(a - 1, b).map((l, i) => `${mark === a + i ? '>' : ' '}${String(a + i).padStart(String(b).length)}  ${l.slice(0, 400)}`).join('\n');
}

/** The whole function or class around a line, if it is not too long: from the line that makes it to the one that ends it. */
function around(text, line, most = 60) {
  const lines = text.split('\n'), indent = (l) => /^\s*/.exec(l)[0].length;
  let from = Math.max(1, line - 8), to = Math.min(lines.length, line + 8);
  for (let i = line - 1; i >= 0 && line - i <= most; i--) {
    if (!lines[i].trim() || !makes(lines[i]) || (i !== line - 1 && indent(lines[i]) >= indent(lines[line - 1] || ''))) continue;
    let end = i + 1;
    while (end < lines.length && end - i < most && (!lines[end].trim() || indent(lines[end]) > indent(lines[i]))) end++;
    if (end < lines.length && /^\s*[}\])]/.test(lines[end])) end++;
    if (end >= line) { from = i + 1; to = Math.max(line, end); }
    break;
  }
  while (to > from && !lines[to - 1]?.trim()) to--;
  return { from, to };
}

module.exports = { find, piece, around, makes, wordsOf };
