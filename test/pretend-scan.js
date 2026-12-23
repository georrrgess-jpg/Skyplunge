'use strict';
// Pages as a reader of pictures would see them: words with their places. And a reader that has
// "read" the files of a test beforehand.
const wordsOf = (text, x, y, size = 20) => {
  let at = x;
  return text.split(' ').map((t) => {
    const b = { x: at, y, w: t.length * size * 0.5, h: size, text: t };
    at += b.w + size * 0.4;
    return b;
  });
};
/** Lines of [text, x, y, size]. Texts at the same height come as one line, as Windows tells them. */
function page(lines, { w = 1000, h = 1400, angle = 0, pages = 1, joined = true } = {}) {
  const rows = new Map();
  for (const [text, x, y, size] of lines) {
    const key = joined ? y : `${x} ${y}`;
    rows.set(key, [...(rows.get(key) || []), ...wordsOf(text, x, y, size)]);
  }
  return { w, h, angle, lang: 'en-US', pages, lines: [...rows.values()] };
}
/** @param book { 'name.png': page, 'name.pdf': [page, page] } */
function reader(book, { all = ['en-US'], first = all[0] || '' } = {}) {
  const { trouble } = require('../src/main/ocr/recogniser');
  const r = {
    asked: [], able: true, slow: 0,
    ready: async () => {
      if (!r.able) throw trouble('none');
      return { first, all };
    },
    read: async (what) => {
      const { file, page: n = 1, data } = what;
      await r.ready();
      r.asked.push(what);
      if (r.slow) await new Promise((ok) => setTimeout(ok, r.slow));
      const has = data ? book[data.toString()] : book[String(file).split(/[\\/]/).pop()], one = Array.isArray(has) ? has[n - 1] : has;
      if (!one) throw trouble('unknown');
      if (typeof one === 'string') throw trouble(one);
      return { ...one, pages: Array.isArray(has) ? has.length : 1 };
    },
  };
  return r;
}
module.exports = { page, reader, wordsOf };
