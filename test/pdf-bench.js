'use strict';
// Measures the PDF tools with files from many programs: node test/pdf-bench.js <folder with PDFs> [--what=erase|tools|word] [--part=tune|held] [--most=150] [--skip=250]
// The files come from the test folders of open projects, see test/pdf-bench.md; none of them is in this repository.
require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const { dark } = require('./pdf-dark');
const { open } = require('../src/main/pdf/open');
const { Walker, every } = require('../src/main/pdf/walk');
const { find } = require('../src/main/pdf/find');
const { erase } = require('../src/main/pdf/erase');
const { second } = require('../src/main/pdf/second');
const { frame } = require('../src/main/pdf/frame');
const { textOf } = require('../src/main/pdf/lines');
const { JOBS } = require('../src/main/pdf/jobs');

const opt = Object.fromEntries(process.argv.slice(3).map((a) => a.replace(/^--/, '').split('=')).map(([k, v = '1']) => [k, v]));
const ROOT = path.resolve(process.argv[2] || '.'), PART = opt.part || 'tune', MOST = +opt.most || 150, SEED = opt.seed || 'bob';
// Made to fill the memory of whoever paints it. In the app the hidden page ends and he says so; here it would end the measuring.
const TRAP = /^(?:issue22630|shared-unnamed-field)\.pdf$/; // and the second one keeps poppler busy for ever
const INK = require('../src/main/pdf/ink').drawn([[[10, 60], [30, 10], [50, 40], [30, 45], [60, 70]], [[70, 50], [90, 40], [110, 60], [150, 30], [220, 45]]]).bytes;
console.warn = () => {};
const hash = (s) => crypto.createHash('sha1').update(SEED + s).digest();

function files() {
  const out = [], walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(path.join(d, e.name)) : /\.pdf$/i.test(e.name) && out.push(path.join(d, e.name)); };
  walk(ROOT);
  return out.filter((f) => fs.statSync(f).size < 4e6).map((f) => ({ f, h: hash(path.basename(f)) })).filter(({ h }) => (h[0] % 2 ? 'held' : 'tune') === PART).sort((a, b) => Buffer.compare(a.h, b.h)).map((x) => x.f);
}
/** The readers that are not mine. */
function readers() {
  const p = spawn('python3', ['-I', path.join(__dirname, 'pdf-bench.py')], { stdio: ['pipe', 'pipe', 'ignore'] }), wait = [];
  readline.createInterface({ input: p.stdout }).on('line', (l) => wait.shift()?.(JSON.parse(l)));
  return { ask: (job) => new Promise((r) => (wait.push(r), p.stdin.write(JSON.stringify(job) + '\n'))), end: () => p.stdin.end() };
}
const late = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('late')), ms); })]).finally(() => clearTimeout(t)); };

async function eraseOne(file, h, ask, py, dir) {
  const bytes = fs.readFileSync(file), doc = await open(bytes, path.basename(file)), pages = doc.getPages();
  if (pages.length > 40) return null;
  // Three words that stand in it, as a person would choose them, and one place that somebody drew by hand.
  const words = new Map(), walker = new Walker(doc), other = await second(bytes);
  for (const [i, p] of pages.entries()) {
    const own = textOf([...every(walker.page(p), 'glyphs')]);
    const text = `${((await other?.items(i + 1)) || []).map((x) => x.str).join(' ')} ${own.length < 4000 ? own : ''}`;
    for (const w of text.match(/[\p{L}\p{N}]{4,20}/gu) || []) words.set(w, 1);
  }
  const list = [...words.keys()].sort((a, b) => Buffer.compare(hash(a), hash(b))).slice(0, 3);
  const got = await find(doc, { kinds: [], texts: list.map((text) => ({ text })) }, { theirs: async (n) => other?.items(n) });
  await other?.close();
  const nr = (h[1] % pages.length) + 1, f = frame(pages[nr - 1]), drawn = { x: f.w * (0.1 + (h[2] / 255) * 0.5), y: f.h * (0.1 + (h[3] / 255) * 0.7), w: f.w * 0.25, h: f.h * 0.05 };
  const places = [...got.places, { page: nr, rects: [f.rectToPage(drawn)] }], told = [...new Set([...list, ...got.places.flatMap((p) => p.texts)])];
  if (globalThis.SHOW) console.log(told);
  const out = await erase(bytes, { name: path.basename(file), places, told, ask });
  const after = path.join(dir, `${h.toString('hex').slice(0, 12)}.pdf`);
  fs.writeFileSync(after, out.bytes);
  const by = {};
  for (const p of places) (by[p.page] ??= []).push(...(p.seen || [drawn]).map((r) => { const u = frame(pages[p.page - 1]).unit; return { x: r.x / u, y: r.y / u, w: r.w / u, h: r.h / u }; })); // both of them draw a page without its unit
  const only = Object.fromEntries(Object.entries(by).slice(0, 3));
  // A page that is a picture now is drawn a little differently everywhere, which is not what is measured.
  const report = await py.ask({ id: path.basename(file), before: file, after, words: told, pages: only });
  return { report, pictures: out.pictures, letters: out.letters, found: got.places.length, words: list.length };
}

/** The other tools, each on a copy of its own: does it open, and does anything look different outside of what they wrote? */
async function toolsOne(file, h, ask, py, dir, tally) {
  const bytes = new Uint8Array(fs.readFileSync(file)), name = path.basename(file), o = { bytes, name }, about = await JOBS.about(o), nr = (h[1] % about.pages.length) + 1, { w, h: high } = about.pages[nr - 1], context = { ask, report() {} };
  if (about.pages.length > 40 || w < 300 || high < 300) return null; // a page number has no room on a stamp
  const unit = frame((await open(bytes, name)).getPages()[nr - 1]).unit, all = { x: 0, y: 0, w: w / unit, h: high / unit }, seat = { x: w * 0.55, y: high * 0.7, w: w * 0.2, h: w * 0.06 }, near = (r, m = 2) => ({ x: (r.x - m) / unit, y: (r.y - m) / unit, w: (r.w + 2 * m) / unit, h: (r.h + 2 * m) / unit });
  const { runs, skipped } = { runs: {}, skipped: {} };
  const make = async (what, fn) => { try { runs[what] = await fn(); } catch (e) { skipped[what] = e.said ? e.code : `MISTAKE ${e.message} ${(e.stack || '').split('\n')[1]}`; } };
  await make('sign', async () => ({ ...(await JOBS.sign({ ...o, image: INK, items: [{ kind: 'signature', page: nr, ...seat }, { kind: 'text', page: nr, text: 'Portsend, March 2, 2026', x: w * 0.1, y: high * 0.7, size: 11 }] })), at: [near(seat), near({ x: w * 0.1, y: high * 0.7 - 3, w: 135, h: 20 })] }));
  await make('numbers', async () => ({ ...(await JOBS.numbers({ ...o, form: 'page n of m', at: 'bottom center' })), at: [{ ...all, y: all.h * 0.9, h: all.h * 0.1 }] }));
  await make('arrange', async () => ({ ...(await JOBS.arrange({ ...o, list: about.pages.map((_, i) => ({ page: i + 1, turn: 0 })) })), at: [] }));
  for (const [what, turned] of [['change', (x) => [...x].reverse().join('')], ['new letters', (x) => 'Žq7ŵxkZ1ğj9W'.slice(0, Math.max(3, x.length - 1))]]) await make(what, async () => {
    const own = textOf([...every(new Walker(await open(bytes, name)).page((await open(bytes, name)).getPages()[nr - 1]), 'glyphs')]), word = [...new Set(own.match(/(?<![\p{L}\p{N}])[\p{L}\p{N}]{4,12}(?![\p{L}\p{N}])/gu) || [])].sort((a, b) => Buffer.compare(hash(a), hash(b)))[0];
    if (!word) throw Object.assign(new Error('no words'), { said: true, code: 'no words' });
    const { spots } = await JOBS.spots({ ...o, from: word }), i = spots.findIndex((s) => s.page === nr);
    if (i < 0) throw Object.assign(new Error('not found'), { said: true, code: 'not found' });
    const to = turned(word), got = await JOBS.change({ ...o, from: word, to, only: [i] }), r = got.places[0];
    const kind = `${what}, ${r.same ? 'same' : 'nearest'} type`;
    tally[kind] = (tally[kind] || 0) + 1;
    return { ...got, at: [near({ x: 0, y: r.seen.y, w, h: r.seen.h }, 3)] };
  });
  for (const [what, r] of Object.entries(runs)) {
    const after = path.join(dir, `${h.toString('hex').slice(0, 12)}-${what}.pdf`), sum = (tally[what] ??= { done: 0, notOpen: 0, layout: 0 });
    fs.writeFileSync(after, r.bytes);
    const report = await py.ask({ id: name, before: file, after, words: [], pages: { [nr]: r.at } }), v = Object.values(report.pages?.[nr] || {}).filter((x) => x && !x.error), least = Math.min(...v.map((x) => x.share));
    sum.done++;
    if (report.error) (sum.unchecked = (sum.unchecked || 0) + 1);
    for (const [k, [a, b]] of Object.entries(report.opens || {})) if (a && !b) { sum.notOpen++; console.log(`${name}: ${what}: ${k} can't open it any more`); }
    if (v.length && least > 0.002) { sum.layout++; console.log(`${name} p${nr}: ${what}: looks different ${(least * 100).toFixed(2)}%`); }
  }
  for (const [what, why] of Object.entries(skipped)) { ((tally[what] ??= { done: 0, notOpen: 0, layout: 0 }).refused ??= {})[/^MISTAKE/.test(why) ? 'MISTAKE' : why] = ((tally[what].refused[/^MISTAKE/.test(why) ? 'MISTAKE' : why]) || 0) + 1; if (/^MISTAKE/.test(why)) console.log(`${name}: ${what}: ${why}`); }
  return true;
}
/** How many of the words of a PDF are in its Word document, counted against poppler, and whether LibreOffice opens it. */
async function wordOne(file, h, ask, py, dir, tally) {
  const bytes = new Uint8Array(fs.readFileSync(file)), name = path.basename(file), { execFileSync } = require('node:child_process');
  let theirs = '';
  try { theirs = execFileSync('pdftotext', ['-q', file, '-'], { encoding: 'utf8', timeout: 20000 }); } catch { return null; }
  const bag = (s) => s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [], want = bag(theirs);
  if (want.length < 20 || want.length > 20000) return null;
  const got = await JOBS.word({ bytes, name }, { ask, report() {} }), at = path.join(dir, `${h.toString('hex').slice(0, 12)}.docx`), own = new Map();
  fs.writeFileSync(at, got.bytes);
  const xml = execFileSync('unzip', ['-p', at, 'word/document.xml'], { encoding: 'utf8', maxBuffer: 1 << 28 }).replace(/<\/w:p>|<w:(?:tab|br)\b[^>]*>/g, ' ').replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|apos);/g, (_, c) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[c]);
  for (const x of bag(xml)) own.set(x, (own.get(x) || 0) + 1);
  const hit = want.filter((x) => own.get(x) > 0 && own.set(x, own.get(x) - 1)).length;
  (tally.words ??= []).push(hit / want.length);
  if (hit / want.length < 0.8) console.log(`${name}: ${hit} of ${want.length} words${got.scans.length ? `, ${got.scans.length} of ${got.pages} pages came as pictures` : ''}`), (tally.told = (tally.told || 0) + (got.scans.length > 0));
  if (tally.words.length <= 25) {
    const [pdf] = await require('../src/main/toolkit/letters').asPdf([at]);
    if (pdf instanceof Error) console.log(`${name}: LibreOffice can't open it`); else tally.libre = (tally.libre || 0) + 1;
  }
  return true;
}
async function others(one) {
  const { ask } = await dark(), py = readers(), dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bob-bench-')), t0 = Date.now(), tally = {};
  let n = 0, pass = +opt.skip || 0;
  for (const file of files()) {
    if (pass-- > 0 || TRAP.test(file) || TRAP.test(path.basename(file)) || (opt.only && !file.includes(opt.only))) continue;
    if (n >= MOST) break;
    try { if (await late(one(file, hash(path.basename(file)), ask, py, dir, tally), 90e3)) n++; } catch (e) { if (!['locked', 'owner', 'closed', 'unreal', 'damaged', 'empty'].includes(e.code)) console.log(`${path.basename(file)}: ${e.said ? 'refused' : 'MISTAKE'} ${e.message}`); }
  }
  py.end();
  if (tally.words) { const w = tally.words.sort((a, b) => a - b); tally.words = { files: w.length, middle: +w[w.length >> 1].toFixed(3), mean: +(w.reduce((a, b) => a + b, 0) / w.length).toFixed(3), under80: w.filter((x) => x < 0.8).length }; }
  console.log(JSON.stringify({ part: PART, files: n, ...tally, seconds: Math.round((Date.now() - t0) / 1000) }));
  fs.rmSync(dir, { recursive: true, force: true });
}

(async () => {
  if (opt.what === 'tools') return others(toolsOne);
  if (opt.what === 'word') return others(wordOne);
  const { ask } = await dark(), py = readers(), dir = fs.mkdtempSync(path.join(opt.keep || require('node:os').tmpdir(), 'bob-bench-')), t0 = Date.now();
  const sum = { files: 0, refused: 0, left: 0, notOpen: 0, layout: 0, light: 0, pictures: 0, pages: 0, letters: 0, unchecked: 0, late: 0 }, why = {}, bad = [];
  let pass = +opt.skip || 0; // files that were looked at already
  for (const file of files()) {
    if (pass-- > 0) continue;
    if (sum.files >= MOST) break;
    const name = path.basename(file), h = hash(name);
    if (TRAP.test(name) || (opt.only && !name.includes(opt.only))) continue;
    let r;
    if (opt.trace) process.stderr.write(`${name} ${Math.round(process.memoryUsage().rss / 1e6)}\n`);
    if (opt.words) globalThis.SHOW = 1;
    try { r = await late(eraseOne(file, h, ask, py, dir), 90e3); } catch (e) {
      if (['locked', 'owner', 'closed', 'unreal', 'damaged', 'empty'].includes(e.code)) continue;
      sum.files++; sum.refused++; bad.push(`${name}: ${e.said ? 'refused' : e.message === 'late' ? 'late' : 'MISTAKE'} ${e.message}${e.said ? '' : (e.stack || '').split('\n').slice(1, 7).map((s) => s.trim().replace(/.*\//, '')).join(' < ')}`);
      continue;
    }
    if (!r) continue;
    sum.files++; sum.letters += r.letters; sum.pictures += r.pictures.length;
    for (const p of r.pictures) (why[p.why] ??= []).push(name);
    const { report } = r;
    if (report.error) { sum.unchecked++; bad.push(`${name}: ${report.error}`); continue; }
    for (const [k, [a, b]] of Object.entries(report.opens)) if (a && !b) { sum.notOpen++; bad.push(`${name}: ${k} can't open it any more`); }
    if (report.left.length) { sum.left++; bad.push(`${name}: still there: ${JSON.stringify(report.left.slice(0, 4))}`); }
    for (const [n, both] of Object.entries(report.pages)) {
      sum.pages++;
      const pic = r.pictures.some((p) => p.page === +n), v = Object.entries(both).filter(([, x]) => x && !x.error);
      const share = v.map(([, x]) => x.share), light = Math.max(0, ...v.map(([, x]) => x.light));
      if (!pic && share.length && Math.min(...share) > 0.002) { sum.layout++; bad.push(`${name} p${n}: looks different ${v.map(([k, x]) => `${k} ${(x.share * 100).toFixed(2)}%${x.shape ? ' ' + JSON.stringify(x.shape) : ''}`).join(', ')}`); }
      if (light > 90) { sum.light++; bad.push(`${name} p${n}: the place is not black (${light})${pic ? ' picture' : ''}`); }
    }
  }
  py.end();
  console.log(JSON.stringify({ part: PART, ...sum, seconds: Math.round((Date.now() - t0) / 1000) }));
  for (const [k, v] of Object.entries(why)) console.log(`picture, because ${k}: ${v.length} (${[...new Set(v)].slice(0, 6).join(', ')})`);
  bad.forEach((b) => console.log(b));
  if (!opt.keep) fs.rmSync(dir, { recursive: true, force: true });
})();
