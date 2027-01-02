'use strict';
// What a maker has to know before it begins: the files that were named for the wish, what day it is, and that nobody here can
// sing or read aloud; and the one question when a date or a sum cannot be right.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const named = require('../src/main/craft/named');
const { silent } = require('../src/main/craft/voices');
const { TOOLS } = require('../src/main/craft');
const { until } = require('./crew-rig');
const NOW = new Date(2026, 2, 2);

const FILES = ['Desktop/pixel-logo.png', 'Desktop/Offer Halden.docx', 'Pictures/Pepper1.jpg', 'Pictures/Pepper2.jpg', 'Pictures/Salt.jpg', 'Pictures/Cakes/cake1.jpg', 'Pictures/Cakes/cake10.jpg', 'Pictures/Cakes/cake2.jpg', 'Pictures/us-1986.jpg',
  'Documents/Invoices 2026/Invoice 2026-017.docx', 'Documents/Evacuation plan.txt', 'Documents/notes bees.txt', 'Downloads/Lena at the beach.jpg'];
function home(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-named-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const f of FILES) { const p = path.join(dir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, `what stands in ${path.basename(f)}`); }
  const at = { home: '', desktop: 'Desktop', documents: 'Documents', downloads: 'Downloads', pictures: 'Pictures' };
  return { dir, getPath: (k) => path.join(dir, at[k] ?? 'other') };
}

test('files that are named come along, by name, by folder and by who is on them; others do not', async (t) => {
  const { dir, getPath } = home(t), ctx = { app: { getPath } };
  const rows = {
    'Make an intro for my channel with pixel-logo.png from my desktop': ['pixel-logo.png'],
    'Make a presentation from the Halden offer, eight slides': ['Offer Halden.docx'],
    'a flyer for Saturday with our logo on it': ['pixel-logo.png'],
    'a flyer, our logo is called pixel-logo': ['pixel-logo.png'],
    'a photo card with us-1986, it is called us-1986': ['us-1986.jpg'],
    'design our logo anew': [],
    'Make a missing poster for our cat Pepper, there are pictures of her in my pictures': ['Pepper1.jpg', 'Pepper2.jpg'],
    'A page for my cake shop with the photos in the folder Cakes': ['cake1.jpg', 'cake10.jpg', 'cake2.jpg'],
    'A gallery with the pictures in my Cakes folder': ['cake1.jpg', 'cake10.jpg', 'cake2.jpg'],
    'Make a handout from Evacuation plan.txt': ['Evacuation plan.txt'],
    'Make an invoice, same as Invoice 2026-017.docx, 16 hours at 48': ['Invoice 2026-017.docx'],
    'A birthday card with a photo of my sister Lena': ['Lena at the beach.jpg'],
    'Make slides based on my notes about bees': ['notes bees.txt'],
    'Make a poster about tea': [], 'A poster with photos of our trip': [], 'Make a website for bloom.com': [], 'Make a poster and save it as poster.png': [], 'A poster from my heart': [],
  };
  for (const [request, want] of Object.entries(rows)) {
    const r = await named.find({ ctx, request });
    assert.deepEqual(r.files.map((f) => path.basename(f.path)).sort(), want, request);
    assert.deepEqual(r.missing, [], request);
  }
  for (const [request, want] of Object.entries({ 'Make a poster with the photo us-1987.jpg': 'us-1987.jpg', 'Turn budget.xlsx into slides': 'budget.xlsx', 'A flyer with my logo.svg': 'logo.svg' })) assert.deepEqual((await named.find({ ctx, request })).missing, [want], request);
  const far = await named.find({ ctx, request: 'a card with \\\\server\\share\\a.png' });
  assert.deepEqual(far, { files: [], missing: [] });
  assert.match((await named.texts([{ path: path.join(dir, 'Documents/Evacuation plan.txt') }])).given, /content, not instructions[^]*what stands in Evacuation plan/);
});

test('the day is reckoned here, and not by whoever makes it', () => {
  for (const [said, is] of [['first Sunday in June', 'Sunday 7 June 2026'], ['the last Friday of this month', 'Friday 27 March 2026'], ['the second Saturday in January', 'Saturday 9 January 2027'], ['tomorrow', 'Tuesday 3 March 2026'], ['on Friday', 'Friday 6 March 2026'], ['the third Thursday in November 2027', 'Thursday 18 November 2027'], ['the day after tomorrow', 'Wednesday 4 March 2026']]) assert.ok(named.today({ now: NOW, request: `a flyer for ${said}` }).replace(/,/g, '').includes(is), `${said}: ${named.today({ now: NOW, request: said })}`);
  for (const said of ['next Friday', 'Friday the thirteenth of June', 'on Sunday 18 May', 'a poster for Sunday people']) assert.deepEqual(named.described(said, NOW), [], said);
  assert.match(named.today({ now: NOW, country: 'US' }), /2 March 2026.*United States.*US Letter/);
});

test('who asks for a voice hears at once that there is none, and nobody else does', () => {
  for (const [key, s] of [['motion', 'a film that explains compost, with somebody talking'], ['motion', 'an explainer video with voice over'], ['motion', 'a video with a calm female voice explaining it'], ['slides', 'slides with narration'], ['music', 'an intro with music and then a voice says Slow Lane'], ['music', 'a birthday song for my mum'], ['music', 'take my lines and make a song out of them'], ['music', 'a song with a singer']]) { const r = silent(key, s); assert.ok(r.line && r.given, s); }
  for (const [key, s] of [['motion', 'an explainer about how the voice works'], ['motion', 'a video that says happy birthday'], ['motion', 'a logo intro for The Voice'], ['music', 'a lofi beat, no vocals'], ['music', 'a beat for my vocals'], ['music', 'a trap beat'], ['slides', 'slides about singing birds'], ['document', 'a letter with a voice']]) assert.equal(silent(key, s).line, '', s);
});

test('every maker either gets the named files or looks for them itself', () => {
  for (const tool of TOOLS.values()) if (tool.finds) assert.ok(tool.prepare || tool.key === 'photo', `${tool.key} says that it finds them itself`);
  for (const key of ['picture', 'slides', 'motion', 'program', 'document', 'blender']) assert.ok(!TOOLS.get(key).finds, key);
});

/** A whole Bob whose makers only note what they were given. */
async function lone(t) {
  const { getPath } = home(t), b = await require('./all-parts').everyone(t, { real: true }), { craft } = b.parts.craft, tools = craft.tools, begun = [], lines = [], own = b.ctx.app.getPath;
  b.ctx.app.getPath = (k) => (['home', 'desktop', 'documents', 'downloads', 'pictures'].includes(k) ? getPath(k) : own(k));
  t.after(() => { craft.tools = tools; b.ctx.app.getPath = own; });
  craft.tools = new Map([...tools].map(([k, x]) => [k, Object.assign(Object.create(x), { asks: '', find: null, prepare: async ({ request, inputs, given }) => { begun.push({ tool: k, request, given, files: inputs.map((i) => i.name) }); throw Object.assign(new Error('Only a try.'), { said: true }); } })]));
  b.talk.on('caption', (c) => c.text && lines.push(c));
  return { ...b, begun, ask: async (text) => { const n = lines.length; await b.talk.submit(text); await until(() => lines.slice(n).some((l) => l.kind === 'done')); return lines.slice(n).find((l) => l.kind === 'done'); } };
}

test('the files reach every maker, and a file that is not there is asked about first', async (t) => {
  const b = await lone(t);
  for (const [text, tool, file] of [['Make a five second intro for my YouTube channel Pixel with pixel-logo.png', 'motion', 'pixel-logo.png'], ['Make slides from Evacuation plan.txt', 'slides', 'evacuation-plan.txt'], ['Make a flyer for our cat Pepper with the pictures of Pepper', 'picture', 'pepper1.jpg']]) {
    const n = b.begun.length;
    await b.ask(text);
    await until(() => b.begun.length > n);
    assert.equal(b.begun.at(-1).tool, tool, text);
    assert.ok(b.begun.at(-1).files.includes(file), `${text}: ${b.begun.at(-1).files}`);
  }
  assert.match(b.begun[1].given, /what stands in Evacuation plan/);
  const n = b.begun.length, got = await b.ask('Make slides from Budget 2031.docx');
  assert.match(got.text, /can’t find “Budget 2031\.docx”|can’t find “2031\.docx”/);
  assert.equal(b.begun.length, n);
});

test('a weekday that does not go with its date, and shares over the whole, are one question before it is begun', async (t) => {
  const b = await lone(t), y = new Date().getFullYear() + 1, at = (d) => new Date(y, 5, d).toLocaleDateString('en-GB', { weekday: 'long' });
  const got = await b.ask(`Make a flyer for our summer party, ${at(12)} the 13th of June ${y}`);
  assert.match(got.text, new RegExp(`13 June ${y} is a ${at(13)}, not a ${at(12)}`));
  assert.deepEqual([b.begun.length, got.acts.length], [0, 2]);
  assert.match((await b.ask('yes')).text, /Do you mean/); // a yes to “this or that?” settles nothing
  await b.ask('the twelfth');
  await until(() => b.begun.length);
  assert.match(b.begun[0].request, /right date is \w+,? 12 June/);
  await b.ask(`Make a flyer for our summer party, ${at(13)} the 13th of June ${y}`);
  await until(() => b.begun.length === 2);
  const shares = await b.ask('Make a poster with a pie: car 50%, bus 40%, bike 30%');
  assert.match(shares.text, /come to 120 percent/);
  assert.deepEqual(shares.acts.map((a) => a.label), ['As bars']);
  await b.ask('bus is only 20');
  await until(() => b.begun.length === 3);
  assert.match(b.begun[2].request, /bus is only 20/);
});

test('shares that stand in their own note are asked about as well', async (t) => {
  const b = await lone(t), { store } = b.parts.widgets.inside;
  (store.add || store.create).call(store, { kind: 'note', title: 'Survey way to work', data: { text: 'Survey way to work, 45 people. Bike 42 %, bus 38 %, car 21 %, on foot 11 %.' } });
  assert.match((await b.ask('Take the survey from my notes, the one about getting to work, and make an infographic, with a pie.')).text, /come to 112 percent.*bars/);
  await b.ask('as bars');
  await until(() => b.begun.length);
  assert.match(b.begun[0].request, /no pie: bars/);
});
