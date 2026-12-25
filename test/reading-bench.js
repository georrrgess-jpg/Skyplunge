'use strict';
// How well Bob reads, measured on made pictures (reading-pictures.js):
//   NODE_PATH=$(npm root -g) BOB_READER="command" node test/reading-bench.js [-v] [name...]
// BOB_READER is any reader that takes lines of "file TAB eng|deu" and answers each with { w, h, lines: [[{ x, y, w, h, text }]] }.
// What was drawn and read once is kept in BOB_PICTURES, so that another try of what comes after it takes a second.
// The one of Windows is measured by windows-reading.js. Without a reader the pictures are only drawn.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { PICTURES, draw, score } = require('./reading-pictures');

const args = process.argv.slice(2), loud = args.includes('-v'), only = args.filter((a) => !a.startsWith('-'));
const OUT = process.env.BOB_PICTURES || path.join(os.tmpdir(), 'bob-reading');
const pictures = PICTURES.filter((p) => !only.length || only.includes(p.name) || only.includes(p.kind));

const mark = (x) => crypto.createHash('sha1').update(x).digest('hex').slice(0, 16);

async function drawn() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const p of pictures) p.file = path.join(OUT, `${p.name} ${mark(JSON.stringify({ ...p, truth: '', kind: '' }) + draw)}.png`);
  const missing = pictures.filter((p) => !fs.existsSync(p.file));
  if (!missing.length) return;
  const { chromium } = require('playwright'), browser = await chromium.launch(), page = await browser.newPage();
  for (const p of missing) fs.writeFileSync(p.file, Buffer.from(await page.evaluate(`(${draw})(${JSON.stringify(p)})`), 'base64'));
  await browser.close();
}

/** One reader for all, that answers in the order it was asked, and what it has said before. */
function eyes() {
  const book = path.join(OUT, 'readings.json'), known = fs.existsSync(book) ? JSON.parse(fs.readFileSync(book)) : {}, waits = [];
  let child = null, buf = '', n = 0;
  const start = () => {
    const [cmd, ...rest] = process.env.BOB_READER.split(' ');
    child = spawn(cmd, rest, { stdio: ['pipe', 'pipe', 'inherit'] });
    child.stdout.setEncoding('utf8').on('data', (d) => {
      const all = (buf + d).split('\n');
      buf = all.pop();
      for (const l of all) waits.shift()(JSON.parse(l));
    });
  };
  const read = async (bytes, lang) => {
    const key = `${mark(bytes)} ${lang}`;
    if (!known[key]) {
      if (!child) start();
      const file = path.join(OUT, `now ${n++ % 4}.png`);
      fs.writeFileSync(file, bytes);
      known[key] = await new Promise((ok) => (waits.push(ok), child.stdin.write(`${file}\t${lang}\n`)));
    }
    return structuredClone(known[key]);
  };
  return { read, end: () => (fs.writeFileSync(book, JSON.stringify(known)), child?.stdin.end()) };
}

async function main() {
  await drawn();
  if (!process.env.BOB_READER) return console.log(`${pictures.length} pictures in ${OUT}; no reader to measure`);
  const reader = eyes(), old = process.env.BOB_BEFORE && require(process.env.BOB_BEFORE).layout, { layout } = require('../src/main/ocr/layout'), careful = fs.existsSync(path.join(__dirname, '../src/main/ocr/careful.js')) && require('../src/main/ocr/careful');
  const sum = {}, add = (kind, how, s, ms) => {
    for (const k of [kind, 'all']) {
      const to = ((sum[k] ||= {})[how] ||= { n: 0, chars: 0, words: 0, order: 0, shape: 0, ms: 0 });
      to.n++, (to.chars += s.chars), (to.words += s.words), (to.order += s.order), (to.shape += s.shape ? 1 : 0), (to.ms += ms);
    }
  };
  for (const p of pictures) {
    const lang = p.lang === 'de' ? 'deu' : 'eng', data = fs.readFileSync(p.file);
    let ms = 0;
    const ask = async (bytes) => {
      const r = await reader.read(bytes, lang);
      ms += r.ms || 0;
      return r;
    };
    const plain = await ask(data), before = (old || layout)(plain).text, a = score(before, p.truth);
    add(p.kind, 'before', a, ms);
    let b = null, after = '';
    if (careful) {
      const read = await careful.read(data, ask, { first: Promise.resolve(plain) });
      after = layout(read).text;
      add(p.kind, 'after', (b = score(after, p.truth)), ms);
      if (read.reason) p.name += ` (${read.reason})`;
    }
    const pc = (x) => `${(x * 100).toFixed(1)}%`.padStart(6), say = (s) => `${pc(s.chars)} ${pc(s.words)} ${pc(s.order)} ${s.shape ? 'shape' : '  -  '}`;
    console.log(`${p.name.padEnd(28)} ${say(a)}${b ? `  |  ${say(b)}` : ''}`);
    if (loud) console.log(`--- before\n${before}\n${b ? `--- after\n${after}\n` : ''}--- true\n${p.truth}\n`);
  }
  reader.end();
  careful?.end();
  console.log(`\nkind        n   letters wrong  words missed  in order  same shape   ms`);
  for (const [k, hows] of Object.entries(sum)) for (const [how, s] of Object.entries(hows)) console.log(`${k.padEnd(8)} ${how.padEnd(6)} ${String(s.n).padStart(2)}  ${((s.chars / s.n) * 100).toFixed(1).padStart(8)}%  ${((s.words / s.n) * 100).toFixed(1).padStart(10)}%  ${((s.order / s.n) * 100).toFixed(1).padStart(7)}%  ${String(s.shape).padStart(5)} of ${s.n}  ${Math.round(s.ms / s.n)}`);
}
main().catch((e) => (console.error(e), process.exit(1)));
