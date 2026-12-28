'use strict';
// How often the ring knows what is under the pointer:
//   node test/ring-kinds-bench.js [folder] [-v]
// Sentences that somebody else has marked, with their dates, amounts, phone numbers, links and mail addresses: the
// specifications of Recognizers-Text (Microsoft, MIT licence), fetched into the folder when they are not there. One half of
// them, by a checksum of the sentence, is what may be looked at while working on values.js; the other half is only counted.
// The pointer stands on the middle of what is marked, and once on words beside it, where only "text" is right. Each time it is
// asked in both ways: as Windows tells of the line, and as words that were read from the screen (here without a reading mistake).
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { kindOf, kindFromLetters, T } = require('../src/main/ring/kinds');

const FROM = 'https://raw.githubusercontent.com/microsoft/Recognizers-Text/master/Specs/';
const FILES = { 'DateTime/English/DateExtractor': 'date', 'DateTime/German/DateExtractor': 'date', 'NumberWithUnit/English/CurrencyModel': 'amount', 'Sequence/English/PhoneNumberModel': 'phone', 'Sequence/English/URLModel': 'link', 'Sequence/English/EmailModel': 'link' };
const args = process.argv.slice(2), loud = args.includes('-v'), dir = args.find((a) => !a.startsWith('-')) || path.join(os.tmpdir(), 'ring-kinds');
const half = (s) => (crypto.createHash('sha1').update(s).digest()[0] % 2 ? 'held out' : 'tuned');

async function get(name) {
  const file = path.join(dir, `${name.replace(/\//g, '_')}.json`);
  if (!fs.existsSync(file)) {
    const r = await fetch(`${FROM}${name}.json`);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, await r.text());
  }
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}
/** The sentence as lines of words on a screen, nine dots a letter. @returns { read, at(offset) } */
function laid(text) {
  const lines = [], where = [];
  let x = 0, line = [];
  for (const m of text.matchAll(/\S+/g)) {
    if (x && x + m[0].length > 90) lines.push(line), (line = []), (x = 0);
    const w = { text: m[0], x: 20 + x * 9, y: 20 + lines.length * 26, w: m[0].length * 9, h: 18 };
    for (let i = 0; i <= m[0].length; i++) where[m.index + i] ??= { x: w.x + i * 9 + 4, y: w.y + 9 };
    line.push(w);
    x += m[0].length + 1;
  }
  lines.push(line);
  const read = { lines: lines.map((l) => ({ text: l.map((w) => w.text).join(' '), x: l[0].x, y: l[0].y, w: l.at(-1).x + l.at(-1).w - l[0].x, h: 18, words: l })) };
  return { read, at: (i) => where[i] || where[i + 1] };
}

(async () => {
  const sums = {}, wrong = [];
  let ms = 0, asked = 0;
  for (const [name, kind] of Object.entries(FILES)) {
    for (const { Input: text, Results: results = [] } of await get(name)) {
      if (!text || !results.length || !text.trim()) continue;
      const part = half(text), found = results.map((r) => { const at = r.Start ?? text.toLowerCase().indexOf(r.Text.toLowerCase()); return { at, end: at + r.Text.length, text: r.Text }; }).filter((r) => r.at >= 0);
      // “Next Friday” and “the 15th” are left as words on purpose: which day that is depends on when it was written.
      const points = found.filter((r) => kind !== 'date' || (/\d/.test(r.text) && /(?:\d[./-]\d+[./-]\d)|jan|feb|mar|apr|may|jun|jul|aug|sep|okt|oct|nov|dez|dec|mär|mai/i.test(r.text)) ).map((r) => ({ want: kind, i: r.at + Math.floor((r.end - r.at) / 2), what: r.text }));
      const beside = [...text.matchAll(/\p{L}{3,}/gu)].find((m) => found.every((r) => m.index + m[0].length < r.at - 1 || m.index > r.end + 1));
      if (beside) points.push({ want: 'text', i: beside.index + 1, what: beside[0] });
      const { read, at } = laid(text), win = { exe: 'chrome', title: 'x', cls: '', x: 0, y: 0, w: 1200, h: 800, scale: 1 }, box = { x: 20, y: 200, w: 900, h: 60 };
      for (const { want, i, what } of points) {
        const from = process.hrtime.bigint();
        const said = kindOf({ el: { type: T.document, name: '', ...box }, line: { text, at: i }, para: text, win, at: { x: 100, y: 220 } })?.kind, seen = kindFromLetters(read, at(i), {}).kind;
        ms += Number(process.hrtime.bigint() - from) / 1e6;
        asked += 2;
        const s = ((sums[part] ||= {})[want] ||= { n: 0, windows: 0, letters: 0 });
        s.n++;
        s.windows += said === want;
        s.letters += seen === want;
        if (said !== want && part === 'tuned') wrong.push([want, said, what, text.slice(0, 100)]);
      }
    }
  }
  for (const [part, kinds] of Object.entries(sums)) {
    console.log(part);
    for (const [k, s] of Object.entries(kinds)) console.log(`  ${k.padEnd(8)} ${String(s.n).padStart(4)}   as Windows tells it ${((100 * s.windows) / s.n).toFixed(1)} %   from letters ${((100 * s.letters) / s.n).toFixed(1)} %`);
  }
  console.log(`${(ms / asked).toFixed(3)} ms each`);
  if (loud) for (const w of wrong) console.log(w.join(' | '));
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
