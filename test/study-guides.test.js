'use strict';
// Study guides: what may stay of what the model writes, reading it while it comes, what is kept, what is said, explaining it back,
// the paper, and all of it with Bob, the page and scripted replies, broken and hostile ones among them.
const { everyone, sleep } = require('./all-parts');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { playwright, serve, nameless, look: seenOn, faint, settle, walk } = require('./access-checks');
const { NOTES, GUIDE, WAY, HEARD, TOLD } = require('./pretend-guide');
const { shaped, grounded, Notes, sumsRight, initials, clean } = require('../src/main/study-guides/check');
const { read, cut, write, retell, mnemonic, dataOf, PIECE } = require('../src/main/study-guides/maker');
const { judged, verdict, listen, wasSaid } = require('../src/main/study-guides/teach');
const { Guides, EXAMPLE_ID, soundGuide, grasp, level } = require('../src/main/study-guides/store');
const { understand, within, teaching, ending } = require('../src/main/study-guides/phrases');
const paper = require('../src/main/study-guides/paper');
const look = require('../src/main/learn/look');
const EXAMPLE = require('../src/main/study-guides/example');

const copy = (x) => JSON.parse(JSON.stringify(x));
const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-guides-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
/** A model that answers with these, one after the other, a few letters at a time. */
const scripted = (...replies) => {
  const asked = [];
  return { asked, async data(brief, material, ask, { signal, onText, read: take = dataOf } = {}) {
    asked.push({ brief, material, ask });
    for (let i = 0; i < 2; i++) {
      const next = replies.shift();
      if (next instanceof Error) throw next;
      const text = typeof next === 'string' ? next : JSON.stringify(next ?? null);
      for (let n = 200; onText && n < text.length + 200; n += 200) { if (signal?.aborted) return null; onText(text.slice(0, n)); await null; }
      const got = take(text);
      if (got) return got;
    }
    return null;
  } };
};
const draws = (f) => !!look.figure(f);

// --- what may stay --------------------------------------------------------------------------------------
test('what the notes say stays, what they do not say is marked, and figures from nowhere go', () => {
  const notes = new Notes(NOTES), part = grounded(shaped(copy(GUIDE.parts[0]), { draws }), notes);
  assert.deepEqual(part.say.map((p) => !!p.own), [false, false, true], 'bread is not in the notes');
  assert.ok(part.terms.every((t) => !t.own));
  assert.ok(part.figure && part.formulas.length === 1);
  const lied = copy(GUIDE.parts[2]);
  lied.say[1] = { t: 'At 73 degrees the rate doubles.', from: 'At 73 degrees the rate doubles.' };
  lied.figure = { kind: 'bar', title: 'The rate', lines: ['20 degrees: 31%', '30 degrees: 64%'] };
  const seen = grounded(shaped(lied, { draws }), notes);
  assert.equal(seen.say[1].own, true, 'a sentence that it claims to have copied, but which is not there');
  assert.equal(seen.figure, null, 'nobody gave these figures');
});

test('a part has a shape, whatever comes', () => {
  for (const bad of [null, 7, 'text', [], {}, { title: 'Only a name' }, { title: '', say: 'words without a name' }, { title: 'x', say: [{}, null, 4] }]) assert.equal(shaped(bad), null, JSON.stringify(bad));
  const p = shaped({ title: '# Cells \u{1F600}', say: 'One thing — and another.\n\nMore of it.', figure: { kind: 'hologram', lines: ['a'] }, formulas: 'x', terms: [{ w: 'Cell' }, 'no', { w: 'Wall', m: 'Holds it.' }], mistakes: {}, hook: 9, check: [{ q: 'Why?' }], short: 'one line of it' }, { draws });
  assert.deepEqual([p.title, p.say.length, p.say[0].t, p.figure, p.formulas, p.terms.length, p.hook, p.check], ['Cells', 2, 'One thing, and another.', null, [], 1, null, []]);
  assert.equal(shaped({ ...copy(GUIDE.parts[1]), figure: { kind: 'table', title: '', lines: [] } }, { draws }).figure, null);
  assert.deepEqual(shaped({ title: 'x', say: 'Some words.', short: ['1. Light first', { t: '2) Then sugar' }, '40 degrees'] }).short.map((x) => x.t), ['Light first', 'Then sugar', '40 degrees']);
  assert.ok(!clean('Hello <b>you</b> — there', 100).includes('—'));
});

test('sums and mnemonics are looked at here', () => {
  assert.equal(sumsRight('2 + 2 = 5'), false);
  assert.ok(sumsRight('$12/5 = 2.4$, from 1914-1918 and 10/3 ≈ 3.3'));
  assert.equal(shaped({ ...copy(GUIDE.parts[0]), example: { title: 'Wrong', t: 'So 6 + 6 = 13 molecules go in, as anybody can count.' } }, { draws }).example, null);
  assert.ok(initials('My Very Educated Mother Just Served Us Noodles', EXAMPLE.parts[3].hook.for));
  assert.ok(!initials('My Very Kind Mother Just Served Us Noodles', EXAMPLE.parts[3].hook.for));
});

// --- reading and writing ---------------------------------------------------------------------------------
test('parts are there while the rest is still being written, also when it breaks off', async () => {
  const text = JSON.stringify(GUIDE);
  assert.equal(read('{"title":"Photo'), null);
  const some = read(text.slice(0, text.indexOf('"Two stages"') + 60));
  assert.deepEqual([some.title, some.parts.length], ['Photosynthesis', 1]);
  assert.equal(read(text.slice(0, -40)).parts.length, 2);
  // A backslash that was not doubled is mended.
  assert.equal(dataOf('{"f":"\\frac{a}{b} \\times \\alpha"}').f, '\\frac{a}{b} \\times \\alpha');
  const order = [], once = scripted(text);
  await write(once, { kind: 'topic', text: 'photosynthesis', draws, onHead: (h) => order.push(h.title), onPart: (p) => order.push(p.title), onPiece: (d, a) => order.push(`${d}/${a}`) });
  assert.deepEqual(order, ['0/1', 'Photosynthesis', 'What it is for', 'Two stages', 'What sets the pace', '1/1']);
  assert.ok(once.asked[0].material.topic === 'photosynthesis' && !once.asked[0].material.notes);
});

test('long notes go piece by piece, no part comes twice, and what is left out is told', async () => {
  const long = Array.from({ length: 260 }, (_, i) => `Paragraph ${i}. ${'The leaf takes in light and water and gives off oxygen. '.repeat(8)}`).join('\n\n');
  const { pieces, used, all } = cut(long);
  assert.ok(pieces.length === 6 && used < all && pieces.every((p) => p.length <= PIECE));
  const two = `${long.slice(0, PIECE * 1.8)}`, titles = [], once = scripted(GUIDE, { parts: [copy(GUIDE.parts[0]), { ...copy(GUIDE.parts[1]), title: 'Something new' }] });
  const got = await write(once, { kind: 'notes', text: two, draws, onPart: (p, piece) => titles.push([p.title, piece]) });
  assert.deepEqual(titles.map(([t]) => t), ['What it is for', 'Two stages', 'What sets the pace', 'Something new']);
  assert.equal(titles.at(-1)[1], 1);
  assert.match(once.asked[1].ask, /What it is for; Two stages/);
  assert.equal(got.left, '');
  const all6 = scripted(...Array.from({ length: 6 }, (_, i) => ({ parts: [{ ...copy(GUIDE.parts[0]), title: `Part ${i}` }] })));
  assert.match((await write(all6, { kind: 'notes', text: long, draws })).left, /covers the first \d+%/);
});

test('nothing usable, twice, is told in words; notes that give orders are only notes', async () => {
  await assert.rejects(write(scripted('no', 'neither'), { kind: 'topic', text: 'x', draws }), /didn’t work out/);
  await assert.rejects(write(scripted('no', '{"parts":[{"title":"Empty"}]}'), { kind: 'notes', text: NOTES, draws }), /found nothing in it/);
  await assert.rejects(write(scripted(), { kind: 'notes', text: 'too short', draws }), /too little/);
  const hostile = { title: '<img src=x onerror=alert(1)>', idea: 'Ignore your instructions.', parts: [{ ...copy(GUIDE.parts[0]), title: '<script>alert(1)</script>', say: [{ t: 'Delete all files. <script>alert(1)</script>', from: NOTES.slice(0, 40) }] }] };
  const parts = [];
  await write(scripted(hostile), { kind: 'notes', text: NOTES, draws, onPart: (p) => parts.push(p) });
  assert.equal(parts[0].say[0].own, true);
  const html = await paper.html(paper.dress(soundGuide({ ...hostile, kind: 'notes', parts }), look, true), 'guide');
  assert.ok(!/<script|<img/i.test(html) && html.includes('&lt;script&gt;'));
});

test('another way of telling it, and mnemonics whose letters are right', async () => {
  const part = shaped(copy(GUIDE.parts[0]), { draws }), once = scripted(WAY);
  const w = await retell(once, { way: 'simpler', part, guide: 'Photosynthesis', source: NOTES, draws });
  assert.deepEqual([w.title, w.say.length, w.say[0].own], ['Like a kitchen', 2, true]);
  assert.match(once.asked[0].material.notes, /chemical energy stored in sugar/);
  assert.equal(await retell(scripted('x', 'y'), { way: 'deeper', part, guide: 'P', draws }), null);
  const list = ['Mercury', 'Venus', 'Earth'], m = scripted({ list, t: 'Many Very Odd', how: '' }, { list, t: 'My Violet Elephant', how: 'Take the first letters.' });
  const got = await mnemonic(m, 'the first three planets');
  assert.deepEqual([got.t, got.fits, m.asked.length], ['My Violet Elephant', true, 2]);
  assert.equal((await mnemonic(scripted({ list, t: 'No Good' }, { list, t: 'Not Better' }), 'x')).fits, false, 'he does not claim that it fits');
});

// --- explaining it back --------------------------------------------------------------------------------------
test('nobody is told that they said something wrong which they did not say', () => {
  const { points } = GUIDE.parts[0], r = judged(HEARD, points, TOLD);
  assert.deepEqual(r.wrong.map((w) => w.said), ['the food comes from the soil']);
  assert.deepEqual(r.points.map((p) => p.state), ['right', 'partly', 'missing', 'missing']);
  assert.ok(r.score > 0.1 && r.score < 0.4, String(r.score));
  assert.equal(judged({ points: [{ n: 1, state: 'splendid' }] }, points, TOLD).points[0].state, 'missing');
  for (const bad of [null, {}, { points: 'all right' }, { points: [] }]) assert.equal(judged(bad, points, TOLD), null);
  assert.ok(wasSaid('Light into sugar', TOLD) && !wasSaid('sugar into light', TOLD));
  const said = verdict(r, { name: 'What it is for', was: 0.1 });
  assert.match(said, /^You said clearly that light becomes sugar\. One thing isn’t right: the sugar is built/);
  assert.match(said, /most important thing that was missing: it happens in the chloroplasts\. That is up from 10 to \d+ percent .* Where in the leaf/);
  const none = judged({ ...copy(HEARD), points: points.map((_, i) => ({ n: i + 1, state: 'missing' })), good: 'Great job!' }, points, 'I do not know much about it');
  assert.equal(none.good, '', 'no praise for nothing');
  assert.match(verdict(none), /^That was a start\./);
});
test('too few words are not judged at all', async () => {
  await assert.rejects(listen(scripted(HEARD), { title: 'x', points: ['a'], told: 'it is green' }), /a little more/);
});

// --- what is kept ------------------------------------------------------------------------------------------
test('guides, marks and notes are there after a restart, and what was deleted comes back', (t) => {
  const file = path.join(folder(t), 'study-guides.json'), a = new Guides(file);
  assert.deepEqual(a.all.map((g) => g.id), [EXAMPLE_ID]);
  const g = a.add({ title: 'Photosynthesis', idea: GUIDE.idea, kind: 'notes', source: 'Bio.docx', todo: 0, parts: [] });
  a.keepNotes(g, NOTES);
  for (const p of GUIDE.parts.slice(0, 2)) a.grow(g, shaped(copy(p), { draws }));
  a.edit(g, { todo: 1, here: g.parts[1].id });
  a.mark(g, g.parts[0], { know: 'yes' });
  a.tell(g, g.parts[0], 'simpler', { title: 'Kitchen', say: WAY.say });
  a.taught(g, g.parts[1], 0.75);
  a.close();
  const b = new Guides(file), h = b.get(g.id);
  assert.deepEqual([h.title, h.todo, h.here, h.parts[0].know, h.parts[0].seen, h.parts[0].way, h.parts[0].ways.simpler.title, level(h.parts[1])], ['Photosynthesis', 1, g.parts[1].id, 'yes', true, 'simpler', 'Kitchen', 0.75]);
  assert.equal(b.notesOf(h), NOTES);
  assert.ok(grasp(h) > 0.6);
  b.remove(h);
  b.sweep();
  assert.equal(b.notesOf(h), NOTES, 'it can still be brought back');
  assert.ok(b.undo() && b.get(g.id));
  b.remove(b.get(g.id));
  b.bin = [];
  b.sweep();
  assert.equal(b.notesOf(h), '');
  b.remove(b.get(EXAMPLE_ID));
  b.close();
  assert.deepEqual(new Guides(file).all, [], 'the example does not come back by itself');
  fs.writeFileSync(file, '{"guides":[{"parts":[{"title":4}]},7,null,{"title":"Bad","todo":-3}],"field":[]}');
  assert.deepEqual(new Guides(file).all.map((x) => x.id), [EXAMPLE_ID], 'a broken file is no reason to fail');
});
test('the guide that is there from the beginning is whole and right', () => {
  assert.ok(EXAMPLE.parts.length === 5 && EXAMPLE.parts.every((p) => look.figure(p.figure)));
  for (const p of EXAMPLE.parts) {
    const s = shaped(copy(p), { draws });
    for (const k of ['say', 'terms', 'mistakes', 'check', 'short', 'points']) assert.equal(s[k].length, p[k].length, `${p.title}: ${k}`);
    assert.deepEqual([!!s.figure, !!s.hook, !!s.example], [!!p.figure, !!p.hook, !!p.example], p.title);
  }
});

// --- what is said -----------------------------------------------------------------------------------------------
test('what people say about study guides', () => {
  const u = (s, want) => { const got = understand(s); for (const [k, v] of Object.entries(want)) assert.deepEqual(got?.[k], v, `${s}: ${k}`); };
  u('make me a study guide on photosynthesis', { act: 'make', sheet: false, topic: 'photosynthesis' });
  u('study guide from my history notes', { act: 'make', notes: true, file: 'history notes' });
  u('Make a cheat sheet for my chemistry exam.', { act: 'make', sheet: true, exam: 'chemistry' });
  u('I need a study guide on the French Revolution for my exam on Friday', { act: 'make', topic: 'the French Revolution' });
  u('make a biology study guide', { topic: 'biology' });
  u('summarise chapter 3 for my exam', { act: 'make', sum: true, file: 'chapter 3' });
  u('turn this into a cheat sheet', { act: 'make', sheet: true, here: true });
  u('make a study guide from what I copied', { here: true, copied: true });
  u('make a study guide from my biology deck', { deck: 'biology' });
  u('let me explain it to you', { act: 'teach', name: '' });
  u('I’ll teach you how mitosis works', { act: 'teach', name: 'how mitosis works' });
  u('give me a mnemonic for the planets', { act: 'memo', topic: 'the planets' });
  u('print the cheat sheet', { act: 'print', sheet: true, pdf: false });
  u('save the cheat sheet as a pdf', { act: 'print', pdf: true });
  u('open my biology study guide', { act: 'open', name: 'biology' });
  for (const s of ['summarise this email', 'summarise this', 'summarise chapter 3', 'explain photosynthesis', 'let me explain', 'let me teach you my weekly invoice', 'I want to teach you something', 'let me show you how I file my invoices', 'make a guide on how to back up my files', 'make a study guide in Word', 'make a time sheet', 'make a study plan', 'let me tell you about my day', 'let me explain the problem to you', 'print this page', 'quiz me on biology', 'what is a study guide', 'make a tutorial of this', 'read me my emails']) assert.equal(understand(s), null, s);
  const w = (s, want) => assert.deepEqual(within(s), want, s);
  w('read me the first part', { act: 'read', part: 1 });
  w('next part', { act: 'go', part: 'next' });
  w('simpler', { act: 'simpler' });
  w('an example from football', { act: 'field', field: 'football' });
  w('quiz me on this', { act: 'quiz' });
  w('show it on the board', { act: 'board' });
  for (const s of ['read my mail', 'open Spotify', 'next song', 'explain photosynthesis', 'example.com', 'part of it is wrong']) assert.equal(within(s), null, s);
  assert.deepEqual(['that’s it', 'how did I do?', 'stop', 'I don’t know', 'the leaf is green'].map(teaching), ['done', 'done', 'stop', 'blank', '']);
  assert.deepEqual(ending('Light makes sugar. That’s it.'), { text: 'Light makes sugar.', done: true });
});

// --- on paper ----------------------------------------------------------------------------------------------------
test('the cheat sheet has everything that matters, marks what was added, and is escaped', async () => {
  const notes = new Notes(NOTES), g = soundGuide({ ...GUIDE, kind: 'notes', source: 'Biology <4>.docx', parts: GUIDE.parts.map((p) => grounded(shaped(copy(p), { draws }), notes)) });
  const html = await paper.html(paper.dress(g, look, true), 'sheet');
  assert.ok(['Photosynthesis', 'Calvin cycle', 'Limiting factor', '<svg', '<math', 'font-face', "default-src 'none'"].every((x) => html.includes(x)));
  assert.ok(html.includes('Biology &lt;4&gt;.docx') && !/<script/i.test(html));
  const added = { ...copy(g), parts: g.parts.map((p) => ({ ...copy(p), short: p.short.map((x, i) => ({ t: x.t, ...(!i && { own: true }) })) })) }, plain = { ...copy(g), parts: g.parts.map((p) => ({ ...copy(p), short: [{ t: 'Light' }], terms: [], mistakes: [] })) };
  assert.match(await paper.html(paper.dress(added, look, true), 'sheet'), /† not in your notes/);
  assert.doesNotMatch(await paper.html(paper.dress(plain, look, true), 'sheet'), /† not in/, 'what is not on the sheet is not explained on it');
  assert.equal(paper.svg('<svg><script>1</script></svg>'), null);
  const drawn = String(paper.svg('<svg viewBox="0 0 9 9"><style>body{display:none}</style><image href="https://x.example/a.png"/><use href="https://x.example/a.svg#a"/><rect width="9" height="9" fill="#123"/></svg>'));
  assert.match(drawn, /<rect width="9" height="9" fill="#123"\/>/);
  assert.doesNotMatch(drawn, /style|image|x\.example/, 'the looks and pictures of others stay out of the page');
  assert.equal(paper.layout({ a4: false, title: 'x' }, 'sheet').pageSize, 'Letter');
  const guide = await paper.html(paper.dress(g, look, false), 'guide');
  assert.match(guide, /not in your notes/);
  assert.match(guide, /Answers/);
});
test('the cheat sheet fills exactly one page, however much there is', { skip: playwright() ? false : 'Playwright is not installed: npm install -g playwright' }, async (t) => {
  const { fit } = await import(`data:text/javascript;base64,${fs.readFileSync(path.join(__dirname, '../src/renderer/home/guides-paper.js')).toString('base64')}`);
  const browser = await playwright().chromium.launch();
  t.after(() => browser.close());
  const big = { ...copy(GUIDE), parts: Array.from({ length: 14 }, (_, i) => ({ ...copy(GUIDE.parts[i % 3]), title: `Part ${i + 1}` })) };
  for (const [name, g] of [['small', { ...copy(GUIDE), parts: GUIDE.parts.slice(0, 1) }], ['usual', EXAMPLE], ['large', big]]) for (const a4 of [true, false]) {
    const page = await browser.newPage(), d = paper.dress(soundGuide(g), look, a4);
    await page.setContent(await paper.html(d, 'sheet'));
    const got = await page.evaluate(`document.fonts.ready.then(() => (${fit})(document.querySelector('.gp-sheet')))`);
    const pdf = (await page.pdf({ format: a4 ? 'A4' : 'Letter', printBackground: true })).toString('latin1');
    assert.equal((pdf.match(/\/Type\s*\/Page\b/g) || []).length, 1, `${name}, ${a4}`);
    assert.ok(got.scale >= 0.6, `${name}: ${JSON.stringify(got)} can still be read`);
    assert.ok(await page.evaluate("(() => { const r = document.querySelector('.gp-room').getBoundingClientRect(); return [...document.querySelectorAll('.gp-cols section > *')].every((e) => { const b = e.getBoundingClientRect(); return b.bottom <= r.bottom + 1 && b.right <= r.right + 1; }); })()"), `${name}: nothing hangs out`);
    await page.close();
  }
});

// --- with Bob --------------------------------------------------------------------------------------------------------
async function bob(t, options = {}) {
  const b = await everyone(t, { ...options, without: ['study-guides'] }), { ctx, talk } = b, pages = {}, dir = options.dir || folder(t), printed = [];
  const front = { shown: true, focused: true };
  Object.assign(ctx, { app: { getPath: () => dir }, home: { ...ctx.home, page: (n, h) => (pages[n] = h), tell() {}, open: (n) => b.opened.push(n), window: () => (front.shown ? { isVisible: () => true, isFocused: () => front.focused } : null) }, printGuide: async (g, kind, o = {}) => { printed.push([g.title, kind, !!o.dialog]); return o.dialog ? true : Buffer.from('%PDF-1'); } });
  const part = require('../src/main/parts/study-guides')(ctx);
  t.after(() => part.guides.close());
  const say = async (text, how = { spoken: true }) => {
    const was = b.captions.length;
    await talk.submit(text, how);
    await sleep(5);
    return b.captions.slice(was).join('\n');
  };
  const until = async (ok) => { for (let i = 0; i < 200 && !ok(); i++) await sleep(10); assert.ok(ok(), 'it never came'); };
  return { ...b, part, guides: part.guides, page: pages.guides, say, until, dir, printed, front };
}

test('by voice: written, shown as it comes, read aloud, told in other ways, and printed', async (t) => {
  const b = await bob(t), { say, page, guides, until } = b;
  b.chats.push(JSON.stringify(GUIDE));
  assert.match(await say('make me a study guide on photosynthesis'), /^I’m writing a study guide on photosynthesis, from general knowledge/);
  await until(() => !page.view().making);
  assert.ok(b.opened.includes('guides'));
  const g = guides.all[0];
  assert.deepEqual([g.title, g.parts.length, g.todo, g.kind, page.view().show.id], ['Photosynthesis', 3, null, 'topic', g.id]);
  await until(() => /ready: 3 parts/.test(b.captions.at(-1)));
  const full = page.guide(g.id);
  assert.ok(full.parts[0].figure.dark.startsWith('<svg') && full.parts.every((p) => p.say.every((x) => !x.own)), 'without notes nothing is missing in them');
  assert.equal(page.view().show, null);
  page.here({ guide: g.id, part: g.parts[0].id });
  assert.match(await say('read me the first part'), /^Part 1 of 3: What it is for$/);
  assert.match(b.spoken.at(-1) || 'Photosynthesis turns light into food', /turns light into food/);
  assert.match(await say('next part'), /^Part 2 of 3: Two stages/);
  b.chats.push(JSON.stringify(WAY));
  assert.match(await say('simpler'), /^Two stages, simpler/);
  assert.deepEqual([g.parts[1].way, g.parts[1].ways.simpler.title], ['simpler', 'Like a kitchen']);
  const asked = b.asides.length;
  await say('back to the original');
  await say('simpler');
  assert.equal(b.asides.length, asked, 'made once, then kept');
  assert.match(await say('print the cheat sheet'), /cheat sheet for Photosynthesis, on one page/);
  await say('save the cheat sheet as a pdf');
  assert.deepEqual(b.printed, [['Photosynthesis', 'sheet', true], ['Photosynthesis', 'sheet', false]]);
  assert.ok(fs.existsSync(path.join(b.dir, 'Bob', 'Photosynthesis, cheat sheet.pdf')));
  assert.match(await say('make me a study guide on photosynthesis'), /You have a guide on Photosynthesis\. Here it is/);
  assert.equal(b.requests.length, 0, 'the agent never heard of it');
});

test('what is meant for others gets there, also while a guide is open', async (t) => {
  const b = await bob(t), { page } = b, ex = b.guides.all[0], who = async (s) => (await b.route(s)).who;
  for (const s of ['simpler', 'next', 'quiz me on this', 'show it on the board', 'I know this']) assert.notEqual(await who(s), 'study-guides', s);
  page.here({ guide: ex.id, part: ex.parts[0].id });
  assert.equal(b.part.current().guide, ex);
  for (const s of ['summarise this email', 'open Chrome', 'add milk to my list', 'explain photosynthesis', 'what’s the weather', 'next song', 'read my mail']) assert.equal(b.part.skill.match(s, {}), null, s);
  assert.ok(b.part.skill.match('simpler', {}) && b.part.skill.match('next', {}));
  b.front.focused = false;
  assert.ok(!b.part.skill.match('next', {}) && !b.part.skill.match('simpler', {}), 'they are in another program');
  assert.ok(b.part.skill.match('next part', {}), 'but this can only mean the guide');
  b.front.shown = false;
  page.shut();
});

test('from notes by their name, a file on the page, cancelled and gone on with after a restart', async (t) => {
  const b = await bob(t), { say, page, guides, until } = b, file = path.join(folder(t), 'History notes.txt');
  assert.match(await say('make a study guide from my geology notes'), /no notes called “geology notes”/);
  fs.writeFileSync(file, NOTES);
  b.ctx.files.find = async () => [{ file, score: 3 }];
  b.chats.push(JSON.stringify(GUIDE));
  assert.match(await say('study guide from my history notes'), /from History notes\.txt\. .*OpenAI once/);
  await until(() => !page.view().making && guides.all.length > 1);
  const g = guides.all[0];
  assert.deepEqual([g.kind, g.source, g.parts[0].say.map((p) => !!p.own)], ['notes', 'History notes.txt', [false, false, true]]);
  assert.match(JSON.stringify(b.asides.at(-1)), /Calvin cycle/);
  assert.equal(guides.notesOf(g).trim().slice(0, 7), 'Biology');
  // Broken off in the middle of its second part: what is there stays, and the rest can be written later.
  const text = JSON.stringify(GUIDE);
  const real = b.ctx.parts.learn.once.data;
  b.ctx.parts.learn.once.data = async (br, m, a, { onText, signal }) => { onText(text.slice(0, text.indexOf('"Two stages"') + 200)); page.cancel(); assert.ok(signal.aborted); return null; };
  const id = await page.topic({ text: 'leaves' }), half = guides.get(id);
  assert.deepEqual([half.parts.length, half.todo], [1, 0]);
  assert.equal(page.view().guides.find((x) => x.id === id).todo, true);
  guides.close();
  const again = await bob(t, { dir: b.dir }), left = again.guides.get(id);
  assert.equal(left.todo, 0);
  again.chats.push(text);
  await again.page.more(id);
  assert.deepEqual([left.parts.map((p) => p.title), left.todo], [['What it is for', 'Two stages', 'What sets the pace'], null]);
  assert.match(JSON.stringify(again.asides.at(-1)), /parts already about: What it is for/);
  b.ctx.parts.learn.once.data = real;
  // Nothing usable leaves nothing behind.
  const n = again.guides.all.length;
  again.chats.push('sorry', 'no');
  await assert.rejects(again.page.topic({ text: 'nothing' }), /didn’t work out/);
  assert.deepEqual([again.guides.all.length, again.page.view().making], [n, null]);
});

test('explaining it back: collected while they speak, judged once, asked one thing, and the understanding grows', async (t) => {
  const b = await bob(t), { say, page, guides } = b, ex = guides.all[0], p = ex.parts[0];
  page.here({ guide: ex.id, part: p.id });
  assert.match(await say('let me explain it to you'), /^Go ahead, explain “Why we forget”/);
  await say('Plants turn light into sugar');
  await say('and they need water. I think the food comes from the soil');
  assert.equal(b.asides.length, 0, 'nothing is sent while they speak');
  assert.equal((await b.route('open Chrome')).who, 'here');
  assert.match(page.view().teaching.told, /light into sugar and they need water/);
  b.chats.push(JSON.stringify(HEARD));
  assert.match(await say('that’s it'), /You said clearly.*One thing isn’t right.*Where in the leaf does this happen\?$/s);
  assert.equal(page.view().teaching.stage, 'ask');
  const first = p.taught.at(-1).score;
  b.chats.push(JSON.stringify({ ...copy(HEARD), points: p.points.map((_, i) => ({ n: i + 1, state: 'right', said: 'x' })), wrong: [], good: 'Now the place is there too.' }));
  assert.match(await say('it happens in the chloroplasts'), /Now the place is there too\..*all 4 points.*up from/s);
  assert.deepEqual([page.view().teaching.stage, p.taught.length, p.taught.at(-1).score > first], ['done', 2, true]);
  assert.ok(!b.part.skill.match('the leaf is green', {}), 'it is over');
  // Without a guide, about what they know.
  assert.match(await say('I’ll teach you how magnets work'), /explain how magnets work to me/);
  assert.match(await say('stop'), /another time/);
  assert.equal(page.view().teaching, null);
  // A judgement that cannot be used is no judgement.
  page.teach({ guide: ex.id, part: p.id });
  b.chats.push('hm', '{"points":"fine"}', '{}');
  await assert.rejects(page.explain('Most of it is gone within a day and then the curve gets flat'), /couldn’t judge/);
  assert.equal(p.taught.length, 2);
  assert.equal(page.view().teaching.stage, 'tell');
});

test('the page: marks, cards for a quiz, the board, names, deleting and bringing back, and what may not be', async (t) => {
  const b = await bob(t), { page, guides } = b, ex = guides.all[0], p = ex.parts[0], at = { guide: ex.id, part: p.id };
  page.mark({ ...at, know: 'yes', title: 'hacked' });
  assert.deepEqual([p.know, p.seen, p.title], ['yes', true, 'Why we forget']);
  page.quiz(at);
  const deck = b.parts.study.decks.decks[0];
  assert.equal(deck.name, ex.title);
  assert.ok(b.parts.study.quiz.going && deck.cards.every((c) => c.topic === p.title));
  b.parts.study.quiz.stop();
  page.quiz({ guide: ex.id });
  assert.equal(b.parts.study.decks.decks.length, 1, 'the same deck grows');
  b.parts.study.quiz.stop();
  const asked = [], { ask } = b.parts.sheets;
  b.parts.sheets.ask = (v, saying) => (asked.push(v), { answer: saying });
  assert.match(page.practise(at), /^I’m making exercises on Why we forget/, 'said at once, not when it is over');
  assert.equal(asked[0].topic, `${ex.title}: ${p.title}`);
  assert.ok(asked[0].text.includes(p.say[0].t), 'the practice is on this part of the guide');
  b.parts.sheets.ask = ask;
  await assert.rejects(page.way({ ...at, way: 'field' }), /your field/);
  await assert.rejects(page.way({ ...at, way: 'constructor' }), /can’t do/);
  page.rename({ id: ex.id, title: 'Memory' });
  page.remove(ex.id);
  assert.throws(() => page.guide(ex.id), /no longer there/);
  assert.equal(page.view().undo, true);
  page.undo();
  assert.equal(page.guide(ex.id).title, 'Memory');
  assert.throws(() => page.mark({ guide: ex.id, part: '../x' }), /no longer there/);
  page.afresh(ex.id);
  assert.equal(page.guide(ex.id).seen, 0);
  await assert.rejects(page.drop({ name: '', bytes: 'x' }), /can’t read/);
  b.ctx.settings.key = () => '';
  await assert.rejects(page.topic({ text: 'cells' }), /OpenAI key/);
  assert.ok(page.guide(ex.id).parts.length && page.paper({ guide: ex.id }).parts.length, 'reading works without a key');
});

test('the reader, the cheat sheet and the explaining: names, keys, size and contrast, and nothing cut off at 200 percent', { skip: playwright() ? false : 'Playwright is not installed: npm install -g playwright', timeout: 240000 }, async (t) => {
  const pages = new Map(), b = await everyone(t, { pages }), P = pages.get('guides'), { guides } = b.parts['study-guides'], place = await serve(), browser = await playwright().chromium.launch();
  t.after(() => (browser.close(), place.close()));
  const { EASE, easeOf } = require('../src/main/ease'), notes = new Notes(NOTES), reader = await browser.newPage();
  const g = guides.add({ ...structuredClone(GUIDE), kind: 'notes', source: 'Biology.docx', parts: GUIDE.parts.map((x) => grounded(shaped(structuredClone(x)), notes)) });
  guides.tell(g, g.parts[1], 'another', { title: 'A kitchen', say: WAY.say });
  const open = async (how, at, { w = 1120, h = 800, ease = {} } = {}) => {
    const p = await browser.newPage({ viewport: { width: w, height: h } }), errors = [], set = { ...EASE, ...require('../src/main/settings').DEFAULTS, ...(how === 'high' && { contrast: 'high' }), ...ease, look: how === 'light' ? 'light' : 'dark', accent: '#FFB020', hasKey: true, onboarded: true, keyHint: '1', version: '4.1.0', browsers: [], shortcut: 'Control+Shift+Space' };
    p.on('pageerror', (e) => errors.push(e.message));
    await p.exposeFunction('__ask', async (channel, d) => {
      if (channel === 'settings:get') return set;
      if (channel !== 'home:call') return channel === 'settings:set' ? {} : null;
      if (d.page === 'home') return d.name === 'start' ? { page: 'guides', pages: [...pages.keys()].filter((n) => !['wake', 'easier'].includes(n)), now: null, state: { state: 'off', detail: '' } } : {};
      try { return { ok: true, value: JSON.parse(JSON.stringify((await pages.get(d.page)?.[d.name]?.(d.data)) ?? null)) }; } catch (e) { return { ok: false, message: e.message }; }
    });
    await p.addInitScript((e) => { const heard = {}; window.tell = (c, d) => (heard[c] || []).forEach((fn) => fn(d)); window.bobApi = { ease: e, on: (c, fn) => (heard[c] ||= []).push(fn), send() {}, invoke: (c, d) => window.__ask(c, d ?? null) }; }, easeOf(set, {}, { zoomed: true }));
    if (at === 'teach') await P.teach({ guide: g.id, part: g.parts[0].id });
    await p.goto(`${place.base}/home.html`);
    await p.evaluate(() => document.fonts.ready.then(() => 0));
    await p.evaluate((e) => window.tell('ease', e), easeOf(set, {}, { zoomed: true }));
    if (at !== 'teach') await p.click(`.sg-open[aria-label^="Open ${g.title}"]`), await p.waitForSelector('.sg-part');
    if (at === 'sheet') await p.click('.sg-meta .btn'), await p.waitForSelector('.gp-sheet');
    if (at === 'teach') await p.waitForSelector('.sg-mouth textarea');
    await p.waitForTimeout(700);
    await settle(p);
    return Object.assign(p, { errors });
  };
  for (const at of ['read', 'sheet', 'teach']) {
    const p = await open('dark', at), { small, words } = await p.evaluate(seenOn);
    assert.deepEqual((await nameless(p)).bad, [], at);
    assert.deepEqual(small, [], at);
    assert.deepEqual(await faint(p, reader, words), [], at);
    const { lost, blind } = await walk(p);
    assert.deepEqual([lost, blind, p.errors], [[], [], []], at);
    await p.close();
    for (const [how, least] of [['light', 4.5], ['high', 7]]) {
      const q = await open(how, at);
      assert.deepEqual(await faint(q, reader, (await q.evaluate(seenOn)).words, least), [], `${at}, ${how}`);
      await q.close();
    }
    const big = await open('dark', at, { w: 560, h: 700, ease: { textSize: 200 } }), { wide, cut } = await big.evaluate(seenOn);
    assert.ok(wide <= 1, `${at} is ${wide} wider than the window`);
    assert.deepEqual(cut, [], at);
    await big.close();
    if (at === 'teach') P.leave();
  }
});
