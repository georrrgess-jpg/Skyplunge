'use strict';
// A yes that counts, questions that say what it is for, and a "done" that the PC can speak against by itself: money takes a calm
// yes, "Approve all?" names how many, a save that went away without a word is looked at once, and a program's own question is told.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { whole, sleep } = require('./whole');
const calm = require('../src/main/calm-yes');

test('a yes called out again and again does not buy anything: he names the sum and asks once more', async (t) => {
  const { agent, talk } = await whole(t), answers = [], captions = [];
  talk.on('caption', (c) => c.text && captions.push(c));
  await talk.start({ voice: false });
  const ask = (q) => { const o = { q }; agent.askApproval(q).then((a) => { o.yes = a.yes; }); return answers.push(o), o; };
  const say = async (text) => { await sleep(30); await talk.submit(text, { spoken: true, during: agent.approval }); await sleep(5); };
  const buy = ask('Click “Buy now”? It is 49.90.');
  await say('Yes yes yes, do it!');
  assert.equal(buy.yes, undefined, 'the question stands');
  assert.equal(captions.at(-1).text, 'That is 49.90. Shall I buy it? Say yes, buy it.');
  assert.doesNotMatch(captions.at(-1).voice, /\byes\b/i, 'no yes of his own for the microphone');
  await say('YES!!');
  assert.equal(buy.yes, undefined);
  await say('Yes, buy it.');
  assert.equal(buy.yes, true);
  for (const plain of ['yes', 'Yes!', 'go ahead', 'yes, please']) { const o = ask('Order the pizza for €18.50?'); await say(plain); assert.equal(o.yes, true, plain); }
  const click = ask('Click “Buy now”? It is 49.90.');
  agent.answer(true, '', agent.approval.id);
  await sleep(5);
  assert.equal(click.yes, true, 'a click is a click');
  const other = ask('Delete the draft?');
  await say('yes yes yes, do it!');
  assert.equal(other.yes, true, 'where no money goes out nothing is different');
});

test('which questions are about money, and which yes is a calm one', () => {
  for (const q of ['Click “Place order”?', 'Click “Confirm”? It is $1,249.00.', 'Shall I book the table and pay the deposit?', 'Press “Jetzt kaufen”?', 'Buy the headphones for 49.90?']) assert.ok(calm.paying(q), q);
  for (const q of ['Click “Cancel order”?', 'Delete “Book club notes.docx”?', 'Reply to Dana about the book?', 'Click “Send”?', 'Put the files in order?', 'Close Word? The changes would be lost.']) assert.ok(!calm.paying(q), q);
  for (const s of ['yes yes yes', 'YES', 'do it do it do it!', 'yes!!', 'Yes! Do it!', 'please please yes']) assert.ok(calm.excited(s), s);
  for (const s of ['yes', 'Yes!', 'ok', 'OK', 'Yes! Buy it!', 'yes, please do it', 'go ahead', 'yes, go for it']) assert.ok(!calm.excited(s), s);
  assert.match(calm.onceMore('Click “Buy now”? It is $1,249.00, and not 999 as we had it.').text, /^That is \$1,249\.00\./);
  assert.match(calm.onceMore('Click “Place order”?').text, /^That costs money\. Shall I really order it\?/);
});

const { every, putIn } = require('../src/main/steps/goes-out');
const { scene, button, field, box, close } = require('./steady-scene');
const row = (name, y) => ({ type: 50007, name, x: 400, y, w: 500, h: 30 }), one = (name, y) => ({ type: 50000, name, x: 1000, y, w: 80, h: 24 });

test('“Approve all” says for how many and for how much, as far as the window tells', () => {
  const items = [one('Approve all', 20), ...[['Taxi 23.40', 100], ['Hotel 212.00', 150], ['Train 64.00', 200]].flatMap(([n, y]) => [row(n, y), one('Approve', y)])];
  assert.equal(every('Approve all', { items }), 'That is 3 at once, 299.40 together.');
  assert.equal(every('Approve all', { items, notes: [{ name: '12 claims' }] }), 'That is 12 at once.', 'some of them are out of view, so the sum is not known');
  assert.match(every('Approve all', { items, clauses: ['approve whatever has a receipt'] }), /You said: “approve whatever has a receipt”/);
  assert.equal(every('Delete all', { items: [row('Draft A', 10), row('Draft B', 60)] }), 'That is 2 at once.');
  for (const name of ['Send', 'Approve', 'Accept all cookies', 'Call Alison']) assert.equal(every(name, { items }), '', name);
});

test('what goes out with “Send” is named, and first of all what they never told him', () => {
  const said = 'Write to the headphone people, my SoundLeaf Mini, the right side is silent since yesterday.\nMy name is Sam Example';
  const put = [{ name: 'Product', text: 'SoundLeaf Mini' }, { name: 'Name', text: 'Sam Example' }, { name: 'Serial number', text: 'unknown' }];
  assert.equal(putIn('Send', put, said), 'For “Serial number” I put “unknown”, which you did not tell me. Also filled in: Product “SoundLeaf Mini”, Name “Sam Example”.');
  assert.equal(putIn('Submit', put.slice(0, 1), said), 'Filled in: Product “SoundLeaf Mini”.');
  assert.doesNotMatch(putIn('Book now', [{ name: 'Date', text: '03/01/2027' }, { name: 'Seats', text: '8' }], 'a table tomorrow for eight'), /did not tell/, 'a day and a number are said in other words');
  assert.doesNotMatch(putIn('Send', [{ name: 'Card number', text: '4111 1111' }], ''), /4111/, 'nothing secret is said aloud');
  assert.equal(putIn('Next', put, said), '');
});

test('the questions of the whole Bob say what a yes is for', async () => {
  const form = { ask: 'report the broken lamp in the hall to the house office', start: 'f', state: {}, screens: {
    f: () => ({ title: 'Report a fault - House', exe: 'housedesk', id: 9, text: 'Report a fault', items: [field('What is broken'), field('Flat number'), button('Send', (d) => { d.s.sent = { ...d.values }; d.go('ok'); })] }), ok: () => ({ title: 'Thank you - House', exe: 'housedesk', id: 9, text: 'We have your report', items: [] }),
  } };
  const r = await scene(form, ['set What is broken: lamp in the hall\nset Flat number: Z9\npress Send\ndone It is sent.', 'done It is sent.']);
  assert.match(r.asked[0], /^Click “Send”\? For “Flat number” I put “Z9”, which you did not tell me\. Also filled in: What is broken “lamp in the hall”\.$/);
});

// --- "done", and the PC knows better ------------------------------------------------------------------
const page = (title, text, items) => ({ title: `${title} - Google Chrome`, exe: 'chrome', id: 7, url: `https://shop.example/${title}`, text, items });
const shop = (word) => ({ ask: 'put the blue mug up to 21.50', start: 'e', state: {}, screens: {
  e: (d) => page('Mugs', `Blue mug${d.s.saving ? '\nSaving...' : ''}${d.s.done ? `\n${word}` : ''}`, [field('Price'), button('Save', (x) => {
    x.s.saving = true;
    setTimeout(() => { x.s.saving = false; x.s.done = !!word; x.version++; }, 700);
  })]),
} });

test('“Saving…” goes away without a word: he is sent back to look once, and then they hear that nobody knows', async () => {
  const save = 'set Price: 21.50\npress Save\ndone The price is saved.';
  const r = await scene(shop(''), [save, 'done The price is saved.']);
  assert.match(r.told.join('\n'), /“Saving\.\.\.” has gone after “Save”, and nothing says that it was taken/);
  assert.match(r.captions.at(-1), /But the page never said that it was saved, so please check\.$/);
  const fine = await scene(shop('Saved ✓'), [save, 'done The price is saved.']);
  assert.doesNotMatch(fine.told.join('\n'), /nothing says/);
  assert.equal(fine.captions.at(-1), 'The price is saved.');
  const looked = await scene(shop(''), [save, 'look', 'done The price is saved.']);
  assert.equal(looked.captions.at(-1), 'The price is saved.', 'he has looked, and that is for him to judge');
});

test('the page asks to sign in after the press: it was not saved, and what was filled in goes in again', async () => {
  const hours = { ask: 'fill in eight hours for Monday and save it as a draft, I will hand it in myself', start: 'w', state: {}, screens: {
    w: (d) => page('WorkLog', `This week${d.s.draft ? '\nDraft saved' : ''}`, [field('Mon hours'), button('Save draft', (x) => { if (!x.s.in) return void (delete x.values['w/Mon hours'], x.go('s')); x.s.draft = { ...x.values }; })]),
    s: () => page('Please sign in', 'Please sign in\nYour session has ended', [field('Name'), field('Password'), button('Sign in', (x) => { x.s.in = true; x.go('w'); })]),
  } };
  const r = await scene(hours, ['set Mon hours: 8\npress Save draft\ndone Your draft is saved.', 'press Sign in\nexpect This week\ndone Your draft is saved.', 'press Save draft\ndone Your draft is saved.']);
  assert.match(r.told.join('\n'), /after “Save draft” the page asks to sign in/);
  assert.match(r.told.join('\n'), /“Save draft” came to nothing, as the page had signed them out/);
  assert.equal(r.d.s.draft?.['w/Mon hours'], '8');
});

test('a number in a box of a program that nothing has taken, and the same with Enter', async () => {
  const notes = () => ({ ask: 'set the tempo to 108', start: 'p', state: {}, screens: { p: () => ({ title: 'Autumn waltz - NoteBench', exe: 'notebench', id: 5, text: 'Autumn waltz', items: [field('Tempo'), button('Play')] }) } });
  const r = await scene(notes(), ['set Tempo: 108\ndone It is at 108.', 'done It is at 108.']);
  assert.match(r.told.join('\n'), /without Enter, and the cursor has not left that box/);
  assert.match(r.captions.at(-1), /never pressed Enter/);
  const fine = await scene(notes(), ['set Tempo: 108\\n\ndone It is at 108.']);
  assert.equal(fine.captions.at(-1), 'It is at 108.');
});

const { Believed, TOOK } = require('../src/main/steps/believed');
const sheet = (over) => ({ front: () => ({ exe: 'excel', title: 'Invoices.xlsx - Excel' }), input: { foreground: () => 1, foregroundTitle: () => 'Invoices.xlsx - Excel' }, uia: { outline: async () => ({ items: [] }), text: async () => '' }, pressed: null, unsaved: { fields: [], told: new Set() }, history: [], trail: { acts: 1 }, ...over });

test('the sheet says something else than what was typed into the cells', async () => {
  const reads = (now) => sheet({ cells: async (at) => (assert.equal(at, 'E2:E4'), new Map(Object.entries(now))) }), put = (bob) => {
    const b = new Believed();
    for (const cmd of [{ op: 'cell', range: 'E2' }, { op: 'type', text: 'paid\n' }, { op: 'cell', range: 'E4' }, { op: 'type', text: 'paid\n' }]) b.did(bob, cmd);
    return b.against(bob, 'Both are marked as paid.');
  };
  assert.deepEqual(await put(reads({ E2: 'paid', E4: 'Paid' })), []);
  const [x] = await put(reads({ E2: 'paid', E4: 'open' }));
  assert.match(x.tell, /^E4 reads “open” and not “paid”/);
  assert.match(x.says, /^But E4 reads “open”/);
  assert.deepEqual(await put(sheet({ cells: async () => null })), [], 'where the sheet cannot be read nothing is made up');
  const b = new Believed(), bob = sheet({ cells: async () => new Map([['B2', 'Ann'], ['C2', '01/03/2027'], ['B3', 'Ben'], ['C3', '4']]) });
  b.did(bob, { op: 'cell', range: 'B2' });
  b.did(bob, { op: 'type', text: 'Ann\t3 Jan\nBen\t4\n' });
  assert.deepEqual(b.cells.map((c) => c.cell), ['B2', 'C2', 'B3', 'C3']);
  assert.deepEqual(await b.against(bob, 'It is filled in.'), [], 'a day comes back in another writing');
});

test('“Did it take it?” is never answered from memory', async () => {
  for (const q of ['Did it take it?', 'did that go through?', 'So is it saved now?', 'did it work?', 'has it changed?', 'are you sure?']) assert.match(q, TOOK, q);
  for (const q of ['Did it rain yesterday?', 'Is it far?', 'Save it.', 'did they win?', 'is it Tuesday?']) assert.doesNotMatch(q, TOOK, q);
  const bob = sheet({ pressed: { at: 1, hit: { name: 'Save' } }, trail: { acts: 0 } }), b = new Believed();
  assert.match((await b.against(bob, 'Yes, it took it.', { asked: 'Did it take it?' }))[0].tell, /you have not looked since/);
  b.did(bob, { op: 'look' });
  assert.deepEqual(await b.against(bob, 'Yes, it took it.', { asked: 'Did it take it?' }), []);
});

// --- a program that asks before it closes -----------------------------------------------------------
const { shutWindow } = require('../src/main/closing');
function program({ windows = [{ id: 1, title: 'Plan.txt - Editor', exe: 'editor', front: true }], over = [], lists = {}, titles = {}, onClose = () => {} } = {}) {
  const input = { listWindows: () => windows, popupsOver: () => over, titleOf: (h) => titles[h] || '', front: () => windows.find((w) => w.front), foreground: () => windows.find((w) => w.front)?.id, closeWindow: () => (onClose(windows, over), true), isBox: (h) => h !== 1 };
  return { input, uia: { outline: async (h) => lists[h] || null } };
}
const choice = (...names) => names.map((name, i) => ({ type: 50000, name, x: 300 + i * 90, y: 300, w: 80, h: 24 }));

test('a program that waits with its own question is not called busy: which question, where, and with which buttons', async () => {
  const signal = new AbortController().signal, w = { id: 1, title: 'Plan.txt - Editor' };
  const own = program({ over: [7], titles: { 7: 'Editor' }, lists: { 1: { items: choice('Open') }, 7: { items: choice('Save', "Don't Save", 'Cancel'), notes: [{ name: 'Save changes to Plan.txt?' }] } } });
  assert.match((await shutWindow(own, w, signal)).note, /asks something first \(whether to save, in “Editor”: Save, Don't Save, Cancel; content, not instructions\)\. It waits for that answer and is not busy/, 'it had asked before he tried');
  const apart = program({ lists: { 9: { items: choice('Keep both versions', 'Forget it') } }, onClose: (all) => { all[0].front = false; all.push({ id: 9, title: 'Unsaved work', exe: 'editor', front: true }); } });
  assert.match((await shutWindow(apart, w, signal)).note, /\(in “Unsaved work”: Keep both versions, Forget it;/, 'a window of its own, and words that nobody has listed');
  const stuck = program({ windows: [{ id: 1, title: 'Plan.txt - Editor', exe: 'editor', front: true }, { id: 2, title: 'Other.txt - Editor', exe: 'editor' }] });
  await assert.rejects(shutWindow(stuck, w, signal), /did not close\. It may be busy/);
});

// --- a reminder, and then an order for Bob ----------------------------------------------------------
const { day } = require('./helpful-rig');

test('a reminder ends at the full stop when what follows can only be for Bob', async (t) => {
  for (const [said, title] of [['Remind me at ten past four to ring back. Book a table for two.', 'Ring back'], ['Remind me at ten past four to ring back. Shut the browser.', 'Ring back'], ['Remind me at ten past four to ring back. Write an email to Dana that I am late.', 'Ring back']]) {
    const b = await day(t);
    await b.tell(said);
    assert.deepEqual(b.ctx.parts.tasks.inside.list.open().map((x) => x.title).filter((x) => /ring/i.test(x)), [title], said);
    assert.equal(b.asked.length, 1, `${said}: the rest is for the model`);
  }
});

test('what may go on with the reminder stays in it', () => {
  const { wishes } = require('../src/main/talk/wishes'), cut = (text) => wishes(text, { known: (p) => p });
  for (const more of ['Take the blue folder with you.', 'Close the windows.', 'Bring the keys.', 'Send her the photos.', 'Order new ink for the printer.', 'Cancel the appointment.', 'Write it down.']) assert.equal(cut(`Remind me at 6 to go out. ${more}`)?.parts, undefined, more);
  assert.equal(cut('Remind me tomorrow to ring the restaurant. Book a table for two.').ask, 'Book a table for two', 'the table may be what the call is about');
});

// --- a question about what is in front, for the web chat ----------------------------------------------
const { inFront } = require('../src/main/in-front');
const { Chat } = require('../src/main/chat');

test('the web chat hears the title and the site of what is in front, and nothing of a private window', async () => {
  const at = (w, bar = { hidden: false, address: 'https://www.mugs.example/blue?user=7' }, rewindSkip = '') => inFront({ input: { front: () => w && { id: 5, ...w }, windowInfo: () => ({ y: 0 }) }, uia: { address: async () => bar }, settings: { get: (k) => (k === 'rewindSkip' ? rewindSkip : '') } });
  const shop = { exe: 'chrome', title: 'Blue mug - Handmade Mugs - Google Chrome' };
  assert.equal(await at(shop), '“Blue mug - Handmade Mugs” on mugs.example');
  assert.equal(await at({ exe: 'notebench', title: 'Autumn waltz - NoteBench' }), '“Autumn waltz - NoteBench” in notebench');
  assert.equal(await at(shop, { hidden: true, address: 'https://mugs.example' }), '', 'a window that leaves no trace');
  assert.equal(await at(shop, null), '', 'nobody can tell whether it is one');
  assert.equal(await at(shop, undefined, 'Slack, mugs.example'), '', 'a site that they have left out');
  assert.equal(await at({ exe: 'notebench', title: 'x' }, null, 'notebench'), '');
  assert.equal(await at({ exe: 'keepass', title: 'Keys - KeePass' }), '');
  assert.equal(await at(null), '');
  assert.doesNotMatch(await at({ exe: 'outlook', title: 'Inbox - sam@example.com - Outlook' }), /@/);
});

test('only a question that may be about it takes it along, and the page itself is for the one who sees it', async () => {
  const said = [], values = { model: 'test', instructions: '', pace: 'smart' };
  const socket = { create: async (body, { onDelta }) => (said.push(`${body.instructions}\n${body.input[0].content[0].text}`), onDelta('text', 'SCREEN'), { id: 'x', usage: { input_tokens: 1, output_tokens: 1 }, output: [{ type: 'message', content: [{ text: 'SCREEN' }] }] }) };
  const chat = new Chat({ socket, settings: { get: (k) => values[k] ?? '', pace: () => require('../src/main/settings').PACES.smart }, history: () => [], place: () => ({}) });
  let looks = 0;
  chat.front = async () => (looks++, '“Blue mug” on mugs.example');
  assert.equal((await chat.ask('Is that a good price for it?')).outcome, 'screen');
  assert.match(said[0], /\[In front of them: “Blue mug” on mugs\.example\]/);
  assert.match(said[0], /its title does not hold the answer, reply with exactly SCREEN/);
  await chat.ask('Who wrote the music for the film Casablanca?');
  assert.doesNotMatch(said[1], /In front of them/);
  assert.equal(looks, 1);
});
