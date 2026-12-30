'use strict';
// JSON as it has to be, and JSON with comments as VS Code and TypeScript read it. JSON.parse only knows a position; here
// every mistake has its line and says what to write. `where` tells the line of each entry, for the checkers that build on this.
const { at, liner } = require('./common');

const LOOSE = /(^|\/)(tsconfig|jsconfig)[^/]*\.json$|(^|\/)\.vscode\/[^/]*\.json$|\.(jsonc|code-workspace|code-snippets)$|(^|\/)(\.eslintrc|\.swcrc|\.babelrc|\.jshintrc|\.devcontainer|devcontainer|language-configuration|keybindings|settings|launch|tasks|extensions|wrangler|deno|turbo|biome)(\.json)?$/i;

/** @returns { value, problems, where: WeakMap object -> { key: line } } */
function read(text, { loose = false } = {}) {
  const s = String(text), line = liner(s), problems = [], where = new WeakMap();
  let i = s.charCodeAt(0) === 0xfeff ? 1 : 0;
  const stop = (pos, what) => { throw Object.assign(new Error(what), { stop: at(line(Math.min(pos, Math.max(0, s.length - 1))), what) }); };
  const show = (pos) => JSON.stringify(/^[\w$.-]+|^./s.exec(s.slice(pos, pos + 30))?.[0] || '');
  const blank = () => {
    for (;;) {
      while (i < s.length && /\s/.test(s[i])) i++;
      if (s[i] !== '/' || (s[i + 1] !== '/' && s[i + 1] !== '*')) return;
      if (!loose) stop(i, 'JSON has no comments. Take this one out.');
      const end = s[i + 1] === '/' ? s.indexOf('\n', i) : s.indexOf('*/', i + 2);
      if (s[i + 1] === '*' && end < 0) stop(i, 'This comment is never closed. Write */ at its end.');
      i = end < 0 ? s.length : end + (s[i + 1] === '*' ? 2 : 0);
    }
  };
  const string = () => {
    const from = i++;
    for (; i < s.length; i++) {
      const c = s[i];
      if (c === '"') { i++; try { return JSON.parse(s.slice(from, i)); } catch { stop(from, 'There is a control character in this text. Write \\t or \\n for it.'); } }
      if (c === '\n') stop(from, 'This text is not closed. A " is missing at its end.');
      if (c === '\\') {
        const n = s[++i];
        if (n === 'u' ? !/^[\da-f]{4}$/i.test(s.slice(i + 1, i + 5)) : !'"\\/bfnrt'.includes(n || ' ')) stop(i, `\\${n === '\n' ? '' : n || ''} means nothing in JSON. Write a backslash as \\\\.`);
      }
    }
    return stop(from, 'This text is not closed. A " is missing at its end.');
  };
  const value = (depth) => {
    if (depth > 400) stop(i, 'This is nested too deeply.');
    blank();
    const c = s[i];
    if (c === undefined) stop(i, 'The file ends in the middle. A value is missing.');
    if (c === '"') return string();
    if (c === '{' || c === '[') {
      const map = c === '{', close = map ? '}' : ']', from = i++, out = map ? {} : [], lines = {};
      where.set(out, lines);
      for (let first = true; ; first = false) {
        blank();
        if (s[i] === close) { i++; return out; }
        if (i >= s.length) stop(from, `The ${c} from this line is never closed. A ${close} is missing.`);
        if (!first) {
          if (s[i] !== ',') stop(i, /["{[\w-]/.test(s[i]) ? `A comma is missing before ${show(i)}.` : `Here stands ${show(i)} where a comma or ${close} belongs.`);
          const comma = i++;
          blank();
          if (s[i] === close) { if (!loose) stop(comma, `The comma before ${close} is one too many. Take it out.`); i++; return out; }
        }
        let key = out.length;
        if (map) {
          if (s[i] === '\'') stop(i, 'JSON uses " and not \' around names.');
          if (s[i] !== '"') stop(i, /[\w$]/.test(s[i] || '') ? `The name ${show(i)} needs quotes: "${/^[\w$-]+/.exec(s.slice(i, i + 60))[0]}".` : `Here stands ${show(i)} where a name in quotes belongs.`);
          const pos = i;
          key = string();
          if (Object.hasOwn(lines, key)) problems.push(at(line(pos), `"${key}" is there twice (first in line ${lines[key]}); only the last one counts. Take one out.`));
          lines[key] = line(pos);
          blank();
          if (s[i] !== ':') stop(i, `A colon is missing after "${key}".`);
          i++;
        }
        blank();
        if (!map) lines[key] = line(i);
        Object.defineProperty(out, key, { value: value(depth + 1), enumerable: true, writable: true, configurable: true });
      }
    }
    if (c === '\'') stop(i, 'JSON uses " and not \' around text.');
    const word = /^[^\s,\]}:"[{/]+/.exec(s.slice(i, i + 400))?.[0] || c;
    if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(word)) { i += word.length; return Number(word); }
    if (word === 'true' || word === 'false' || word === 'null') { i += word.length; return word === 'null' ? null : word === 'true'; }
    const known = { True: 'true', False: 'false', None: 'null', undefined: 'null', NaN: 'null' }[word];
    return stop(i, known ? `${word} is not JSON. Write ${known}.` : /^[+.]?\d|^-\./.test(word) ? `${word} is not a number in JSON. No leading zeros or plus, and a digit before the point.` : `${show(i)} is not JSON. Text needs "quotes".`);
  };
  let out;
  try {
    out = value(0);
    blank();
    if (i < s.length) stop(i, `The file is over here, but ${show(i)} still follows. Take it out, or put everything into one { } or [ ].`);
  } catch (e) {
    if (!e.stop) throw e;
    problems.push(e.stop);
    out = undefined;
  }
  return { value: out, problems, where };
}

const check = (text, { name = '' } = {}) => (String(text).trim() ? read(text, { loose: LOOSE.test(name) }).problems : [at(1, 'The file is empty. The least that counts as JSON is {}.')]);

module.exports = { read, check, LOOSE };
