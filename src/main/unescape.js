'use strict';
// What \n, \t and \\ stand for in what the model writes on one line. A Windows path is full of backslashes that stand for
// nothing but themselves: "D:\neu\texte" has neither a new line nor a tab in it.

const plain = (s) => s.replace(/\\(n|t|\\)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : '\\'));

// A and B are no drives any more, and they and Q stand before the lines of a list or of questions and answers.
const ROOT = String.raw`(?:[c-pr-z]:\\|q:\\(?=[^\s\\]+\\[^\s\\]+(?:\\|\.\w))|\\\\(?=[\w.-]+\\{1,2}[\w$])|%[a-z_()\d]+%\\)`;
// The whole text is a path, and then its folders may have blanks in their names. Or there is one among other words, which ends at the next blank.
const WHOLE = new RegExp(String.raw`^(\s*["“]?)(${ROOT}[^"“”<>|?*\n]*)(["”]?\s*)$`, 'i'), AMONG = new RegExp(String.raw`(?<![\w\\%])${ROOT}[^\s"“”<>|?*]*`, 'gi');

/** A path as it stands; what follows a file's name, and a last \n, is no part of it. @returns [the path, the rest] */
function cut(s) {
  const twice = /[^\\]\\\\/.test(s), sep = twice ? String.raw`\\\\` : String.raw`\\`; // "C:\\Users\\Me": each of them written twice
  const end = new RegExp(String.raw`\.[a-z]\w{1,4}(?=\\[nt])(?!${sep}[^\\]*${sep}[^\\]*\.\w{2,5}$)`, 'i').exec(s), last = /\\n$/.exec(s);
  const at = end && !(twice && s.startsWith('\\\\', end.index + end[0].length)) ? end.index + end[0].length : last && !(twice && s[last.index - 1] === '\\') ? last.index : s.length, path = s.slice(0, at);
  return [twice ? path.replace(/\\\\/g, '\\') : path, s.slice(at)];
}

function unescapeText(s) {
  if (!s.includes('\\')) return s;
  const whole = WHOLE.exec(s);
  if (whole) {
    const [path, rest] = cut(whole[2]);
    return whole[1] + path + plain(rest + whole[3]);
  }
  let out = '', from = 0;
  for (const m of s.matchAll(AMONG)) {
    const [path, rest] = cut(m[0]);
    out += plain(s.slice(from, m.index)) + path;
    from = m.index + m[0].length - rest.length;
  }
  return out + plain(s.slice(from));
}

module.exports = { unescapeText };
