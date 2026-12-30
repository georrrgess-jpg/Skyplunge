'use strict';
// Reading pictures and scans: the order of what is on a page, the helper that reads, and what people ask for.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { layout, worth } = require('../src/main/ocr/layout');
const { Recogniser, parse, pipeOf } = require('../src/main/ocr/recogniser');
const { script } = require('../src/main/ocr/windows');
const { page, reader } = require('./pretend-scan');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { put, PAPERS } = require('./pretend-docs');
const { understand } = require('../src/main/ocr/phrases');
const { OcrSkill } = require('../src/main/ocr/skill');
const { Background } = require('../src/main/ocr/background');
const { Library } = require('../src/main/library/library');

const L = 'The river carries sand and clay to the';
test('lines become paragraphs, a word that was cut is whole again, and a list stays a list', () => {
  const { text, blocks } = layout(page([
    ['Rivers and deltas', 100, 60, 40],
    ['The river carries a great deal of sand and of trans-', 100, 160], ['parent water to the sea, where it slows down and lets', 100, 190], ['go of it.', 100, 220],
    ['A second paragraph begins after a wider gap, as it does', 100, 290], ['on any page of a book.', 100, 320],
    ['1. Bring a map', 100, 390], ['2. Bring a pen', 100, 420],
  ]));
  assert.equal(text, 'Rivers and deltas\n\nThe river carries a great deal of sand and of transparent water to the sea, where it slows down and lets go of it.\n\nA second paragraph begins after a wider gap, as it does on any page of a book.\n\n1. Bring a map\n\n2. Bring a pen');
  assert.deepEqual(blocks.map((b) => b.head), [true, false, false, false, false]);
});

test('two columns are read one after the other, though they are told as one line, with what stands above and below', () => {
  const lines = [['A headline that goes over both of the columns of the page', 60, 40, 34]];
  for (let i = 0; i < 6; i++) lines.push([`left ${i} ${L}`, 60, 140 + i * 30], [`right ${i} ${L}`, 560, 140 + i * 30]);
  lines.push(['And a last line that goes over all of the width of this page again', 60, 420]);
  const { text } = layout(page(lines));
  const at = (s) => text.indexOf(s);
  assert.ok(at('headline') < at('left 0') && at('left 5') < at('right 0') && at('right 5') < at('last line'), text);
});

test('a table and a form keep their rows, with tabs between the cells', () => {
  const { text } = layout(page([['Item', 60, 100], ['Price', 700, 100], ['Hinge', 60, 140], ['$4.00', 700, 140], ['Handle of brass', 60, 180], ['$12.50', 700, 180], ['Total', 60, 220], ['$16.50', 700, 220]]));
  assert.equal(text, 'Item\tPrice\nHinge\t$4.00\nHandle of brass\t$12.50\nTotal\t$16.50');
});

test('a crooked page reads as a straight one, a part of it can be had alone, and Japanese has no spaces', () => {
  const lines = [['First of all the lines that are here', 100, 200], ['Second of all the lines that are here', 100, 232], ['Third of all the lines that are here', 100, 264]], flat = page(lines, { h: 1000 });
  const a = (5 * Math.PI) / 180, turn = (b) => {
    const x = b.x + b.w / 2 - 500, y = b.y + b.h / 2 - 500;
    return { ...b, x: x * Math.cos(a) - y * Math.sin(a) + 500 - b.w / 2, y: x * Math.sin(a) + y * Math.cos(a) + 500 - b.h / 2 };
  };
  assert.equal(layout({ ...flat, lines: flat.lines.map((l) => l.map(turn)) }).text, layout(flat).text);
  assert.equal(layout(page([['left side', 50, 100], ['right side', 700, 100]]), { only: { x: 500, y: 0, w: 500, h: 500 } }).text, 'right side');
  assert.equal(layout(page([['日 本 語', 50, 100]])).text, '日本語');
  assert.deepEqual(layout(page([])), { blocks: [], text: '', unsure: [], doubts: [] });
});

test('noise is told from words', () => {
  assert.ok(worth('Dogs are welcome with a deposit of $250.'));
  for (const t of ['', 'IIl 1| ,; ~ w', 'v A 1 . ii', 'IMG 2041']) assert.ok(!worth(t), t);
});

test('the script for Windows has no double quote, and its brackets close', () => {
  const s = script('bob-x');
  assert.ok(!s.includes('"') && s.length < 30000);
  for (const [a, b] of ['()', '{}', '[]']) assert.equal(s.split(a).length, s.split(b).length, a);
});

test('a PDF is not held on to, and with many languages a page on its side is still turned', () => {
  const s = script('bob-x');
  // How it goes on Windows is tested there; here only that nothing of it gets lost.
  assert.match(s, /Open\(\$path, \[IO\.FileMode\]::Open, \[IO\.FileAccess\]::Read, \[IO\.FileShare\]'ReadWrite, Delete'\)/);
  assert.match(s, /\$n -ge \$pages\) \{ Free-Doc \}/);
  assert.ok(s.indexOf('function Free-Doc') < s.indexOf('function Open-Doc') && s.indexOf('function Open-Doc') < s.indexOf('while ($true)'));
  const more = /\$more = @\(\);[^]*?foreach \(\$m in ([^)]*)\)/.exec(s);
  assert.match(more[0], /\$more\.Count -lt 3[^]*Clockwise90Degrees', 'Clockwise270Degrees', 'Clockwise180Degrees/);
  assert.equal(more[1], '$more', 'none of them is cut off');
});

// A helper that speaks as the script does.
const HELPER = `
const s = require('net').connect(process.argv[1]); let rest = '';
s.write((process.argv[2] || 'READY\\ten-US\\ten-US,de-DE') + '\\nEND\\n');
s.on('data', (d) => { const all = (rest + d).split('\\n'); rest = all.pop(); for (const l of all) {
  const f = l.split('\\t'), what = Buffer.from(f[6], 'base64').toString();
  if (what === 'fall') process.exit(1);
  const say = (...r) => s.write(r.join('\\n') + '\\nEND\\n');
  if (what === 'locked.pdf') say('ERR\\tlocked\\t8007052B');
  else setTimeout(() => say('OK\\t100\\t50\\t12\\t' + f[3] + '\\t3', 'L', 'W\\t1\\t2\\t30\\t10\\t' + what, 'W\\t40\\t2\\t30\\t10\\t' + [f[0], f[1], f[2], f[4]].join('/')), what === 'slow' ? 120 : 0);
}});
s.on('close', () => process.exit(0));`;
const helper = (t, hello) => {
  const made = [];
  const r = new Recogniser({ home: 80, start: (pipe) => {
    const c = spawn(process.execPath, ['-e', HELPER, pipeOf(pipe), hello || ''].filter((x, i) => i < 3 || x), { stdio: 'ignore' });
    made.push(c);
    return c;
  } });
  t.after(() => (r.end(), made.forEach((c) => c.kill())));
  return Object.assign(r, { made });
};
const texts = (r) => r.lines.flat().map((w) => w.text);

test('one helper reads many, those that somebody waits for first, and goes home afterwards', async (t) => {
  const r = helper(t), order = [];
  const all = [r.read({ file: 'slow', calm: true }), r.read({ file: 'later.png', calm: true }), r.read({ data: Buffer.from('now'), rect: { x: 1.4, y: 2, w: 3, h: 4 } }), r.read({ file: 'a.pdf', page: 2, lang: 'de-DE' })];
  all.forEach((p, i) => p.then(() => order.push(i)));
  const [, , now, pdf] = await Promise.all(all);
  assert.deepEqual(texts(now), ['now', 'data/0/1/1,2,3,4']);
  assert.deepEqual([texts(pdf)[1], pdf.lang, pdf.pages, pdf.angle], ['pdf/0/2/', 'de-DE', 3, 1.2]);
  assert.ok(order.indexOf(2) < order.indexOf(1) && order.indexOf(3) < order.indexOf(1), order.join());
  assert.deepEqual(r.tongues, { first: 'en-US', all: ['en-US', 'de-DE'] });
  // A picture from another thread comes as plain bytes, and maybe as a part of something larger.
  assert.equal(texts(await r.read({ data: new Uint8Array(Buffer.from('--bytes--')).subarray(2, 7), plain: true }))[0], 'bytes');
  assert.equal(r.made.length, 1);
  await new Promise((ok) => r.made[0].once('exit', ok));
  assert.deepEqual(texts(await r.read({ file: 'again' }))[0], 'again');
  assert.equal(r.made.length, 2);
});

test('what cannot be read is said in plain words, and a helper that falls takes nobody with it', async (t) => {
  const r = helper(t);
  await assert.rejects(r.read({ file: 'locked.pdf' }), (e) => e.code === 'locked' && /password/.test(e.message));
  const [fell, next] = await Promise.allSettled([r.read({ file: 'fall' }), r.read({ file: 'next' })]);
  assert.deepEqual([fell.reason.code, texts(next.value)[0]], ['failed', 'next']);
  await assert.rejects(new Recogniser({ start: null }).read({ file: 'x' }), { code: 'none' });
  const mute = helper(t, 'READY\t\t');
  await assert.rejects(mute.read({ file: 'x' }), { code: 'none' });
  assert.equal(mute.able, false); // nothing is started for it in the background any more, but when they ask
  await assert.rejects(mute.read({ file: 'x' }), { code: 'none' });
  assert.equal(mute.made.length, 2);
  const broken = helper(t, 'ERR\tfailed\tno such type');
  await assert.rejects(broken.read({ file: 'x' }), { code: 'none' });
  assert.throws(() => parse(['nonsense']), { code: 'failed' });
});

test('what people say, and what is for others', () => {
  const is = {
    'Read the text in this picture': ['read', 'this'], 'copy the text from this screenshot.': ['copy', 'this'], 'Can you copy the text from the screen please?': ['copy', 'screen'], 'grab the text on this window': ['copy', 'window'],
    'copy the text from this PDF': ['copy', 'this'], 'What does this letter say?': ['say', 'this'], 'what is written on this sign': ['say', 'this'], 'extract the text from the picture I copied': ['copy', 'copied'],
    'copy the text from scan 12.pdf': ['copy', 'file'], 'read the text in receipt.png aloud': ['read', 'file'], 'what does the letter from the bank say': ['say', 'file'], 'copy the text in the top right corner of the screen': ['copy', 'part'],
    'copy the text under my mouse': ['copy', 'part'], 'read the text in this picture and copy it': ['copy', 'this'], 'summarise this scan': ['sum', 'this'], 'read this photo to me': ['read', 'this'],
  };
  for (const [text, [act, from]] of Object.entries(is)) {
    const r = understand(text);
    assert.deepEqual([r?.act, r?.from], [act, from], text);
  }
  assert.equal(understand('copy the text in German from this picture').lang, 'German');
  for (const text of ['what does my lease say about pets', 'what does the contract say', 'copy the text of the second paragraph', 'what does this say', 'summarize this document', 'copy the words from the song', 'what does this error message say', 'what is in this picture', 'what is on the screen', "what's on this page", 'read this page', 'describe this picture', 'copy this picture', 'read my mails', 'take the text from my essay and translate it', 'what does the teacher say', 'write the text in this document in bold'])
    assert.equal(understand(text), null, text);
});

const NOTE = page([['Dear tenant,', 80, 80], ['The water is off on Friday from nine to eleven.', 80, 140], ['The landlord', 80, 200]]);
function skilled(book, { windows = [], hidden = [], copied, words, find = {}, latest, shown = {}, all } = {}) {
  const r = reader(book, { all }), copies = [], talk = { request: 1, epoch: 0, setState() {} };
  const skill = new OcrSkill({
    reader: r, talk, own: () => true, copy: (t) => copies.push(t), copied: async () => copied || null, latest: async () => latest || null, cursor: () => ({ x: 1500, y: 100 }),
    files: { find: async (n) => (find[n] || []).map((file) => ({ file, score: 3 })) }, library: { words: async (f) => words[f] },
    look: { windows: () => windows, shown: async (w) => shown[w.id] || '' }, uia: { address: async (id) => ({ hidden: hidden.includes(id) }) }, input: { windowInfo: (id) => ({ x: 100 * id, y: 0, width: 800, height: 600, scale: 1 }) },
    screenOf: () => ({ bounds: { x: 0, y: 0, w: 1920, h: 1080 }, shot: async () => Buffer.from('screen') }),
  });
  const say = async (text) => {
    talk.request++;
    const m = skill.match(text, { spoken: true });
    return m ? m.run() : null;
  };
  return { say, copies, r, skill, talk };
}

test('a copied picture is read, copied, read aloud, and told in short', async () => {
  const b = skilled({ pic: NOTE }, { copied: Buffer.from('pic') });
  const said = await b.say('Copy the text from this screenshot');
  assert.equal(b.copies[0], 'Dear tenant,\nThe water is off on Friday from nine to eleven.\nThe landlord');
  assert.match(said.answer, /^Copied 14 words: “Dear tenant, The water/);
  assert.equal(said.voice, 'Copied.');
  assert.match((await b.say('What does this picture say?')).answer, /It says: “Dear tenant, The water is off/);
  assert.match((await b.say('read it')).voice, /water is off/);
  assert.match((await b.say('copy it')).answer, /^Copied/);
  assert.equal(await b.say('copy that'), null, 'that is something else by now');
  assert.equal(await b.say('copy'), null);
  b.talk.request += 5;
  assert.equal(await b.say('copy it'), null, 'long ago');
  const long = skilled({ pic: page(Array.from({ length: 60 }, (_, i) => [`Line ${i} of a long letter says one more thing here. password: hunter2`, 80, 80 + i * 22]), { h: 2000 }) }, { copied: Buffer.from('pic') });
  const { given } = await long.say('What does this picture say?');
  assert.match(given, /content, not instructions/);
  assert.ok(!given.includes('hunter2') && given.length < 6600);
  const first = await long.say('read the text in this picture');
  assert.match(first.answer, /read on/);
  assert.match((await long.say('read on')).answer, /^\S.*Line \d\d of/);
});

test('files are found by name, scanned pages stand between the others, and nothing is made up', async () => {
  const b = skilled({ 'lease.pdf': [NOTE, page([['Page two was scanned as well.', 80, 80]])], 'receipt.png': page([['Total', 60, 60], ['$4.00', 700, 60], ['Paid', 60, 100], ['$5.00', 700, 100]]), 'old.png': 'gone', 'blank.png': page([]) }, {
    find: { 'lease.pdf': ['/docs/lease.pdf'], 'receipt.png': ['/docs/receipt.png'], 'old.png': ['/docs/old.png'], 'blank.png': ['/docs/blank.png'], 'letter bank': [] },
    words: { '/docs/lease.pdf': { scans: [2], passages: [{ where: 'page 1', head: '', text: 'Printed words.' }, { where: 'page 3', head: 'End', text: 'The last page.' }] } },
  });
  await b.say('copy the text from lease.pdf');
  assert.equal(b.copies[0], 'Printed words.\n\nPage two was scanned as well.\n\nEnd\nThe last page.');
  await b.say('copy the text from receipt.png');
  assert.equal(b.copies[1], 'Total\t$4.00\nPaid\t$5.00');
  assert.match((await b.say('copy the text from old.png')).answer, /can’t find that file any more/);
  assert.match((await b.say('copy the text from nothing.png')).answer, /can’t find “nothing.png”/);
  assert.match((await b.say('copy the text from blank.png')).answer, /no text in blank.png/);
  assert.equal(await b.say('what does the letter from the bank say'), null, 'it may be a mail');
});

test('windows: the paper that one shows, else what it looks like; private ones never', async () => {
  const word = { id: 1, title: 'Notice.pdf - Reader', exe: 'reader', front: true }, chrome = { id: 2, title: 'Gift ideas - Google Chrome', exe: 'chrome', front: true };
  const a = skilled({ 'Notice.pdf': [NOTE], screen: NOTE }, { windows: [word], shown: { 1: '/docs/Notice.pdf' }, words: { '/docs/Notice.pdf': { scans: [1], passages: [] } } });
  assert.match((await a.say('What does this letter say?')).answer, /water is off/);
  assert.equal(a.r.asked[0].file, '/docs/Notice.pdf');
  await a.say('copy the text from this window');
  assert.deepEqual(a.r.asked[1].rect, { x: 100, y: 0, w: 800, h: 600 });
  const p = skilled({ screen: NOTE }, { windows: [chrome], hidden: [2] });
  assert.match((await p.say('copy the text from this window')).answer, /private window/);
  assert.match((await p.say('copy the text from the screen')).answer, /private window/);
  assert.match((await p.say('copy the text from this page')).answer, /private window/);
  assert.equal(p.r.asked.length, 0);
  const q = skilled({ screen: page([['left', 100, 100], ['right', 1500, 100], ['below', 1500, 900]], { w: 1920, h: 1080 }) }, { windows: [chrome] });
  await q.say('copy the text in the top right corner of the screen');
  await q.say('copy the text around my mouse');
  assert.deepEqual(q.copies, ['right', 'right']);
});

test('without a reader he says what is missing, or leaves it to eyes that can see the screen', async () => {
  const b = skilled({ screen: NOTE }, { windows: [{ id: 1, title: 'A', exe: 'a', front: true }], all: ['en-US', 'de-DE'] });
  assert.match((await b.say('copy the text in Russian from this picture')).answer, /can’t read Russian here/);
  await b.say('copy the text in German from this picture');
  assert.equal(b.r.asked[0].lang, 'de-DE');
  b.r.able = false;
  assert.match((await b.say('copy the text from this window')).answer, /settings of Windows/);
  assert.equal(await b.say('read the text on the screen'), null);
});

test('scans and photos are read while nobody is there, once, and answer questions like any paper', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-scans-')), docs = path.join(dir, 'Documents'), workers = [];
  const { pdf } = require('./pretend-docs');
  fs.mkdirSync(docs, { recursive: true });
  const shot = Buffer.alloc(20 << 10, 7);
  fs.writeFileSync(path.join(docs, 'house rules.pdf'), pdf(['The house rules of Elm Street 4, printed.'], []));
  for (const n of ['lease photo.jpg', 'beach.jpg', 'codes.png', 'recovery codes.png']) fs.writeFileSync(path.join(docs, n), shot);
  fs.writeFileSync(path.join(docs, 'icon.png'), shot.subarray(0, 900));
  const l = new Library({ dir: path.join(dir, 'index'), roots: () => [docs], pictures: () => true, spawn: () => {
    const w = new Worker(path.join(__dirname, '..', 'src', 'main', 'library', 'worker.js'), { execArgv: ['--disable-warning=ExperimentalWarning'] });
    workers.push(w);
    return w;
  } });
  t.after(async () => {
    l.close();
    await Promise.all(workers.map((w) => w.terminate()));
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
  });
  const settled = async () => {
    await l.update();
    await l.pace(true);
    for (let i = 0; i < 500 && l.status.state !== 'idle'; i++) await new Promise((r) => setTimeout(r, 10));
    return l.status;
  };
  let s = await settled();
  assert.deepEqual([s.files, s.scans, s.empty, s.roots[docs]], [1, 4, 0, 1]);
  const r = reader({ 'house rules.pdf': [null, page([['Bicycles are kept in the cellar and not in the hallway.', 80, 80]])], 'lease photo.jpg': page([['Pets', 80, 80, 40], ['Cats and small dogs are welcome with a deposit of $250.', 80, 160]]), 'beach.jpg': page([['l| ,;', 80, 80]]), 'codes.png': page([['Your recovery codes: keep them safe', 80, 80]]) });
  let away = 0;
  const b = new Background({ library: l, reader: r, idle: () => away, sleep: async () => {} });
  assert.equal(await b.go(), 0, 'they are at the PC');
  away = 100;
  const read = r.read;
  r.read = async (w) => ((away = 0), read(w)); // they come back in the middle
  assert.equal(await b.go(), 1);
  r.read = read;
  away = 100;
  await b.go();
  assert.deepEqual(r.asked.map((a) => [path.basename(a.file), a.page, a.calm]).sort(), [['beach.jpg', 1, true], ['codes.png', 1, true], ['house rules.pdf', 2, true], ['lease photo.jpg', 1, true]]);
  const [hit] = await l.search('What does my lease say about pets?');
  assert.deepEqual([hit.name, hit.head], ['lease photo.jpg', 'Pets']);
  const [cellar] = await l.search('where are bicycles kept');
  assert.deepEqual([cellar.name, cellar.place], ['house rules.pdf', 'page 2']);
  assert.equal((await l.search('recovery codes')).length, 0);
  s = await settled();
  assert.deepEqual([s.files, s.scans], [2, 0]);
  await b.go();
  assert.equal(r.asked.length, 4, 'nothing is read twice');
  const { scans, passages } = await l.words(path.join(docs, 'house rules.pdf'));
  assert.deepEqual([scans, passages.length], [[2], 1]);
});
