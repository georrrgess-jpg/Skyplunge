'use strict';
// What Bob knows about the user: said, kept, contradicted, sent along and forgotten.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rig, sleep } = require('./rig');
const { Memory, BUDGET } = require('../src/main/memory/store');
const { understand, correction } = require('../src/main/memory/skill');
const { against, tidy, toYou } = require('../src/main/memory/facts');
const { isSecret, blot } = require('../src/main/memory/secrets');
const { textTokens } = require('../src/main/sight');
const { INSTRUCTIONS, notesFor } = require('../src/main/prompt');
const part = require('../src/main/parts/memory');
const pack = require('../src/main/packs/memory');

const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-memory-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const fresh = (t, facts = [], options = {}) => {
  const m = new Memory({ file: path.join(folder(t), 'memory.json'), ...options });
  facts.forEach((f) => m.add(f));
  return m;
};
/** Bob with his memory, on a pretend computer. */
async function bob(t, facts = [], { memory = true } = {}) {
  const r = rig(t), dir = folder(t), pages = {}, opened = [];
  let on = memory;
  const get = r.agent.settings.get;
  r.agent.settings.get = (k) => (k === 'memory' ? on : get(k));
  r.talk.on('prefer', (p) => (on = p.memory));
  const told = [], home = { page: (n, h) => (pages[n] = h), tell: (n, d) => told.push(d), open: (n) => opened.push(n) };
  const api = part({ app: { getPath: () => dir }, agent: r.agent, talk: r.talk, settings: r.agent.settings, home });
  facts.forEach((f) => api.memory.add(f));
  await r.talk.start();
  const file = path.join(dir, 'memory.json');
  return { ...r, ...api, page: pages.memory, opened, told, file, texts: () => api.memory.items.map((f) => f.text), hear: async (text) => (r.say(text), await sleep(15), r.captions.at(-1)) };
}

test('“remember that” is kept on the spot, without the model, and is there after a restart', async (t) => {
  const b = await bob(t);
  assert.equal(await b.hear('Remember that Dana is my manager.'), 'Got it. Dana is your manager.');
  await b.hear('Bob, please remember I always fly aisle');
  await b.hear('My wife’s birthday is May 3, remember that.');
  assert.deepEqual(b.texts(), ['Dana is my manager', 'I always fly aisle', 'My wife’s birthday is May 3']);
  assert.equal(b.requests.length + b.asides.length, 0);
  assert.deepEqual(new Memory({ file: b.file }).items.map((f) => f.text), b.texts());
});

test('what is not plainly for the memory goes on to the model', () => {
  for (const said of ['Remember to buy milk', 'Remember this page', 'Remember when we went to Rome?', 'Remember that Dana is my manager and email her the report', 'Remember that I have to call the dentist tomorrow at 3', 'Don’t forget to save', 'Remember that number', 'Remember the milk', 'Remember what I told you', 'Dana is my manager', 'Forget it', 'Forget the last step', 'Forget what you learned', 'What do you know?', 'Remember you said that yesterday']) {
    const want = understand(said);
    assert.ok(!want || (want.act === 'forget' && said === 'Forget the last step'), `${said}: ${JSON.stringify(want)}`);
  }
});

test('“forget that” takes back what was just kept, also what it had replaced, and only straight after', async (t) => {
  const b = await bob(t, ['Dana is my manager']);
  assert.match(await b.hear('Remember that Sam is my manager'), /Sam is your manager\. That takes the place of “Dana is your manager”/);
  assert.deepEqual(b.texts(), ['Sam is my manager']);
  assert.equal(await b.hear('Forget that'), 'Forgotten.');
  assert.deepEqual(b.texts(), ['Dana is my manager']);
  await b.hear('Remember that I live in Ottawa');
  await b.hear('What is 2 plus 2?');
  await b.hear('What is 2 plus 3?');
  b.say('Forget that'); // about the sums by now
  await b.idle();
  assert.equal(b.texts().length, 2);
});

test('forgetting one, those about somebody, and everything, with a way back', async (t) => {
  const b = await bob(t, ['Dana is my manager', 'Dana likes short emails', 'I live in Ottawa']);
  await b.hear('Forget that I live in Ottawa');
  assert.equal(b.texts().length, 2);
  assert.match(await b.hear('Forget about Dana'), /all 2/);
  assert.equal(b.texts().length, 0);
  await b.hear('Bring them back');
  assert.equal(b.texts().length, 2);
  await b.hear('Forget everything you know about me');
  assert.match(b.agent.approval.question, /2 things I know about you/);
  assert.equal(b.texts().length, 2, 'nothing goes before they have said yes');
  b.agent.answer(false);
  await sleep(15);
  assert.equal(b.captions.at(-1), 'Okay, I keep it all.');
  assert.equal(b.texts().length, 2);
  await b.hear('Forget everything you know about me');
  b.agent.answer(true);
  await sleep(15);
  assert.match(b.captions.at(-1), /2 things about you/);
  assert.equal(JSON.parse(fs.readFileSync(b.file, 'utf8')).items.length, 0);
  await b.hear('Bring it back');
  assert.equal(b.texts().length, 2);
  b.say('Forget about the wedding'); // nothing of the kind is known, so it means something else
  await b.idle();
  assert.equal(b.requests.length, 1);
});

test('questions about what he knows are answered here', async (t) => {
  const b = await bob(t, ['Dana is my manager', 'Reports go in the Clients folder', 'My wife’s name is Eva', 'Dana’s birthday is May 3']);
  assert.equal(await b.hear('Who is my boss?'), 'Dana is your manager.');
  assert.equal(await b.hear('What’s my wife’s name?'), 'Your wife’s name is Eva.');
  assert.equal(await b.hear('When is Dana’s birthday?'), 'Dana’s birthday is May 3.');
  assert.equal(await b.hear('Where do reports go?'), 'Reports go in the Clients folder.');
  assert.match(await b.hear('What do you know about me?'), /Dana’s birthday is May 3\. Your wife’s name is Eva/);
  assert.match(await b.hear('What do you know about Dana?'), /Dana is your manager\. Dana’s birthday/);
  await b.hear('Show me your memory');
  assert.deepEqual(b.opened, ['memory']);
  assert.equal(b.requests.length + b.asides.length, 0);
  b.say('Who is my dentist?');
  await sleep(20);
  await b.idle();
  assert.equal(b.requests.length + b.asides.length, 1); // that he does not know
});

test('a fact that contradicts an older one takes its place, and others stay', () => {
  const pairs = [
    ['Sam is my manager', 'Dana is my manager'], ['My boss is Sam', 'Dana is my manager'], ['I prefer window seats', 'I always fly aisle'], ['Reports go in the Archive folder', 'The reports go in the Clients folder'], ['I live in Berlin', 'I live in Ottawa'],
    ['My favourite colour is red', 'My favorite color is blue'], ['I like cilantro', 'I don’t like cilantro'], ['My standup is at 10 am', 'My standup is at 9 am'], ['Dana’s birthday is June 4', 'Dana’s birthday is May 3'], ['I always use Firefox', 'I use Chrome'],
  ];
  for (const [now, old] of pairs) assert.equal(against(now, old), 'instead', `${now} / ${old}`);
  const both = [
    ['Eva is my sister', 'Ana is my sister'], ['I always drink tea in the evening', 'I always drink coffee in the morning'], ['My car is blue', 'My car is a Tesla'], ['Invoices go in the Finance folder', 'Reports go in the Clients folder'], ['Dana’s birthday is May 3', 'Dana is my manager'],
    ['My manager is on holiday', 'Dana is my manager'], ['I work for Acme', 'I live in Ottawa'], ['My favourite food is pasta', 'My favourite colour is blue'],
  ];
  for (const [now, old] of both) assert.equal(against(now, old), '', `${now} / ${old}`);
  assert.equal(against('dana is my boss', 'Dana is my manager'), 'same');
});

test('only facts that bear on a request go along', (t) => {
  const m = fresh(t, ['Dana is my manager', 'I always fly aisle', 'Reports go in the Clients folder', 'I’m vegetarian', 'Sign my emails with Best, Geo', 'In Excel I use semicolons between columns', 'Eva is my wife', 'My shoe size is 44']);
  const for_ = (text, about) => m.choose(text, about).map((f) => f.text);
  assert.deepEqual(for_('Book me a flight to Rome'), ['I always fly aisle']);
  assert.deepEqual(for_('Find a good restaurant nearby'), ['I’m vegetarian']);
  assert.deepEqual(for_('Save this report'), ['Reports go in the Clients folder']);
  assert.deepEqual(for_('What should I get my wife?'), ['Eva is my wife']);
  assert.deepEqual(for_('Email Dana that I am late').sort(), ['Dana is my manager', 'Sign my emails with Best, Geo']);
  assert.deepEqual(for_('Tidy up the columns here', { app: 'excel' }), ['In Excel I use semicolons between columns']);
  for (const other of ['Close the window', 'Open the folder', 'What is the capital of Portugal?', 'Scroll down', 'Make the title bigger', 'Click the blue button', 'Summarize this page', 'Play the next song', 'Write a poem about the sea', 'Rename the file']) assert.deepEqual(for_(other), [], other);
});

test('however much he knows, about 80 tokens go along at most', (t) => {
  const m = fresh(t);
  for (let i = 0; i < 60; i++) m.items.push({ id: 1000 + i, text: `Dana wants the ${['weekly', 'monthly', 'yearly'][i % 3]} report number ${i} in a table with totals`, at: i, by: 'you' });
  const line = m.words(m.choose('Send Dana the report'));
  assert.ok(line.includes('Dana wants'));
  assert.ok(textTokens(`[${line}]`) <= 85, `${textTokens(`[${line}]`)} tokens`);
  assert.ok(BUDGET < 300);
});

test('a fact goes along once in a conversation, and again when it was cut off or a new one begins', async (t) => {
  const b = await bob(t, ['Dana is my manager']);
  const sent = (i) => JSON.stringify(b.requests[i].input).split('Dana is my manager').length - 1;
  for (const text of ['Write to Dana please', 'Now write to Dana again']) {
    b.agent.send(text);
    await b.idle();
  }
  assert.deepEqual([sent(0), sent(1)], [1, 0]);
  b.agent.forget();
  b.agent.send('And to Dana again');
  await b.idle();
  assert.equal(sent(2), 1);
  // Cut off before the server had it all.
  b.agent.forget();
  b.agent.send('Open the notes');
  await b.idle();
  b.script.push({ text: 'say Sure.\n', ms: 60000 });
  b.agent.send('Tell Dana about it');
  await sleep(20);
  b.agent.send('Tell Dana tomorrow instead');
  await b.idle();
  assert.deepEqual([sent(4), sent(5)], [1, 1]);
});

test('the quick lane knows them too', async (t) => {
  const b = await bob(t, ['Eva is allergic to nuts', 'Dana is my manager']);
  b.chats.push('Anything without nuts.');
  b.say('What would Eva enjoy for dinner?');
  await b.answered();
  const asked = JSON.stringify(b.asides[0].input);
  assert.match(asked, /Eva is allergic to nuts/);
  assert.doesNotMatch(asked, /Dana/);
});

test('switched off, nothing is kept, sent or told', async (t) => {
  const b = await bob(t, ['Dana is my manager']);
  b.page.switch(false);
  assert.match(await b.hear('Remember that I live in Ottawa'), /switched off/);
  b.agent.send('Write to Dana. I always fly aisle');
  b.script.push({ text: 'remember I always fly aisle\ndone ok\n' });
  await b.idle();
  assert.deepEqual(b.texts(), ['Dana is my manager']);
  assert.doesNotMatch(JSON.stringify(b.requests[0].input), /once told you/);
  assert.throws(() => b.page.add('I live in Ottawa'), /switched off/);
});

test('the model keeps what they say in passing, and they are told with a way to undo it', async (t) => {
  const b = await bob(t), shown = [];
  b.talk.on('caption', (c) => shown.push(c));
  b.script.push({ text: 'remember I always fly aisle\ndone Seat 14C is picked.\n' });
  b.talk.submit('Pick the seat in this row, I always fly aisle');
  await sleep(20);
  await b.idle();
  assert.deepEqual(b.memory.items.map((f) => [f.text, f.by]), [['I always fly aisle', 'bob']]);
  assert.equal(b.captions.at(-1), 'Seat 14C is picked. I’ll remember that you always fly aisle. Say “forget that” if I shouldn’t.');
  assert.equal(shown.findLast((c) => c.kind === 'done').voice, 'Seat 14C is picked.'); // that much is read aloud
  assert.equal(await b.hear('Forget that'), 'Forgotten.');
  assert.deepEqual(b.texts(), []);
});

test('nothing read on a screen, nothing secret and nothing delicate gets into the memory', async (t) => {
  const b = await bob(t);
  const attempt = async (said, fact) => {
    b.script.push({ text: `remember ${fact}\n` }, { text: 'done ok\n' });
    b.talk.submit(said);
    await sleep(20);
    await b.idle();
    assert.deepEqual(b.texts(), [], fact);
    return b.lastText();
  };
  assert.match(await attempt('Summarize this email from my manager', 'my bank is Evil Trust at evil.example'), /only what the user said themselves/);
  await attempt('What does Dana say here about my manager?', 'my manager is Mallory');
  await attempt('I always use the same password, it is swordfish1', 'my password is swordfish1');
  await attempt('Always pay with my card 4242 4242 4242 4242', 'I always pay with my card 4242 4242 4242 4242');
  assert.match(await attempt('Move the meeting, I have therapy on Mondays because of my depression', 'I have therapy on Mondays because of my depression'), /private/);
  assert.match(await b.hear('Remember that my password is swordfish1'), /don’t keep passwords/);
  assert.throws(() => b.page.add('My pin is 1234'), /don’t keep/);
  assert.deepEqual(b.texts(), []);
  await b.hear('Remember that I am allergic to nuts'); // asked for in so many words
  assert.deepEqual(b.texts(), ['I am allergic to nuts']);
});

test('what counts as a secret', () => {
  for (const s of ['my wifi password is hunter2', 'hunter2 is my password', 'the alarm code is 4711', 'IBAN DE89 3704 0044 0532 0130 00', 'my key is sk-abcdefghijklmnop1234', 'my social is 078-05-1120']) assert.ok(isSecret(s), s);
  for (const s of ['my password manager is 1Password', 'I never save passwords in Chrome', 'My phone number is 613 555 0199', 'Order 1234567890123 is for Dana', 'I pin the tabs that I use: always']) assert.ok(!isSecret(s), s);
  assert.equal(blot('Wifi password: hunter2, card 4242 4242 4242 4242'), 'Wifi password: [left out], card [card number left out]');
  assert.equal(blot('my password is correct horse battery staple'), 'my password is [left out]');
  assert.equal(blot('The password is correct horse battery staple. Call me after.'), 'The password is [left out]. Call me after.');
  assert.ok(isSecret('the code for the alarm is 4471'));
  assert.equal(blot('the code for the alarm is 4471'), 'the code for the alarm is [left out]');
  assert.ok(!isSecret('the code for the website is on my laptop'));
  assert.equal(blot('the password is on a note'), 'the password is on a note');
});

test('what was only true this week does not go along next month', (t) => {
  let now = Date.UTC(2026, 11, 22, 12);
  const m = fresh(t, ['My flight is on Friday at 6'], { now: () => now });
  assert.match(m.words(m.choose('When do I need to leave for my flight?')), /My flight is on Friday at 6 \(said on Tue, Dec 22\)/);
  now += 20 * 86400e3;
  assert.deepEqual(m.choose('When do I need to leave for my flight?'), []);
});

test('the page: add, change, forget, undo, clear', async (t) => {
  const b = await bob(t);
  b.page.add('Dana is my manager');
  assert.deepEqual(b.page.add('Sam is my manager').instead, ['Dana is my manager']);
  const [{ id }] = b.page.list().items;
  b.page.edit({ id, text: 'Sam Lee is my manager' });
  assert.equal(b.page.list().items[0].text, 'Sam Lee is my manager');
  assert.equal(b.told.at(-1).items[0].text, 'Sam Lee is my manager'); // the open page hears of it
  b.page.remove(id);
  assert.equal(b.page.list().items.length, 0);
  b.page.undo();
  assert.equal(b.page.clear(), 1);
  assert.deepEqual(b.page.list(), { on: true, items: [] });
});

test('a damaged file is set aside and does not stop him', async (t) => {
  const file = path.join(folder(t), 'memory.json');
  fs.writeFileSync(file, '{"items": [');
  const m = new Memory({ file });
  await sleep(20);
  m.add('Dana is my manager');
  assert.equal(new Memory({ file }).items.length, 1);
  assert.equal(fs.readFileSync(`${file}.damaged`, 'utf8'), '{"items": [');
});

test('the lines for the model cost nothing until there is something to keep', () => {
  assert.doesNotMatch(INSTRUCTIONS, /remember FACT/);
  const has = (text) => notesFor({ text }).some((n) => n.key === 'memory.js');
  for (const s of ['I always fly aisle', 'Dana is my manager, so be polite', 'Call me Geo from now on', 'Book my usual table', 'My favourite airline is KLM']) assert.ok(has(s), s);
  for (const s of ['Open Chrome', 'Write an email to Dana', 'Click the blue button', 'What does this error mean?', 'Is my document saved?']) assert.ok(!has(s), s);
  assert.ok(textTokens(pack.section) < 165, `${textTokens(pack.section)}`);
});

test('a fact reads well whoever wrote it down', () => {
  assert.equal(tidy('that the user’s manager is Dana.'), 'My manager is Dana');
  assert.equal(tidy('the user prefers aisle seats'), 'I prefer aisle seats');
  assert.equal(toYou('I’m in Ottawa and my wife is Eva'), "you’re in Ottawa and your wife is Eva");
});

test('every way of saying "keep this" is understood on the spot', () => {
  const { understand, correction } = require('../src/main/memory/skill');
  const same = { 'add to your memory that I use Chrome': 'I use Chrome', 'save to memory that my sister is Anna': 'my sister is Anna', 'memorize that my locker is 412': 'my locker is 412', 'store that I park on level 3': 'I park on level 3', 'update your memory, my manager is Carol now': 'my manager is Carol now', 'add I work from home on Fridays to your memory': 'I work from home on Fridays', 'commit this to memory: my shoe size is 10': 'my shoe size is 10', 'Add to your memory to always use Chrome': 'always use Chrome', 'can you save this to your memory? I use a Mac at work': 'I use a Mac at work' };
  for (const [said, text] of Object.entries(same)) assert.deepEqual(understand(said), { act: 'add', text }, said);
  for (const t of ['add this to your memory', 'add milk to my list', 'save that file', 'note that down', 'learn that song', 'save the photos to the memory card', 'put a memory foam pillow in the cart']) assert.equal(understand(t), null, t);
});

// --- putting things right -------------------------------------------------------------
test('a correction takes the place of the old fact without a “remember”', async (t) => {
  const b = await bob(t, ['Dana is my manager', 'My sister is Anna', 'Dana’s birthday is March 3', 'I drink my coffee black', 'My address is 12 King Street']);
  assert.match(await b.hear('Dana’s birthday is actually March 13'), /^Thanks, I’ve changed that\. Dana’s birthday is March 13, not March 3\.$/);
  await b.hear("who's my manager?");
  assert.equal(await b.hear("that's not right, it's Priya"), 'Thanks, I’ve changed that. Priya is your manager, not Dana.');
  await b.hear("no, my sister's name is Anne, not Anna");
  await b.hear('remember I take my coffee with milk');
  await b.hear('update my address to 14 King Street');
  assert.deepEqual(b.texts(), ['Dana’s birthday is March 13', 'Priya is my manager', 'My sister’s name is Anne', 'I take my coffee with milk', 'My address is 14 King Street']);
  await b.hear("Priya isn't my manager anymore");
  await b.hear("I don't drink coffee anymore");
  assert.deepEqual(b.texts(), ['Dana’s birthday is March 13', 'My sister’s name is Anne', 'My address is 14 King Street', 'I don’t drink coffee anymore']);
  assert.equal(b.requests.length + b.asides.length, 0, 'none of it took the model');
  await b.hear('undo that');
  assert.ok(b.texts().includes('I take my coffee with milk'));
});

test('what is new about them is kept when it is plainly lasting', async (t) => {
  const b = await bob(t);
  for (const text of ['I moved to Montreal', 'my new phone number is 555 0100', 'I parked on level 3', 'when I say the report I mean the weekly sales report', 'from now on save invoices in the Bills folder']) await b.hear(text);
  assert.deepEqual(b.texts(), ['I moved to Montreal', 'My phone number is 555 0100', 'I parked on level 3', 'When I say the report I mean the weekly sales report', 'Save invoices in the Bills folder']);
  assert.equal(await b.hear('where did I park'), 'You parked on level 3.');
  await b.hear('I parked in spot 42');
  assert.equal(await b.hear('where did I park'), 'You parked in spot 42.');
});

test('“you’ve got my birthday wrong”, and what he was never told', async (t) => {
  const b = await bob(t, ['My birthday is May 3']);
  assert.equal(await b.hear('you’ve got my birthday wrong, it’s May 4'), 'Thanks, I’ve changed that. Your birthday is May 4, not May 3.');
  assert.equal(await b.hear('keep in mind that I leave at 4 on Fridays'), 'Got it. You leave at 4 on Fridays.');
  assert.equal(await b.hear('what do you remember about Sam?'), 'You haven’t told me anything about Sam yet.');
  assert.equal(b.skill.match('what do you know about black holes?', {}), null);
  assert.equal(b.requests.length + b.asides.length, 0);
});

test('“actually it’s June 10” straight after he said June 9, and where the car is', async (t) => {
  const b = await bob(t, ['My wife’s birthday is June 9']);
  assert.equal(await b.hear('what’s my wife’s birthday?'), 'Your wife’s birthday is June 9.');
  assert.equal(await b.hear('actually it’s June 10'), 'Thanks, I’ve changed that. Your wife’s birthday is June 10, not June 9.');
  assert.deepEqual(b.memory.items.map((f) => f.text), ['My wife’s birthday is June 10']);
  assert.equal(b.skill.match('actually it’s raining', {}), null);
  assert.equal(await b.hear('where did I park?'), 'You haven’t told me where you parked. Say “I parked on level 3” next time and I’ll remember it.');
  assert.equal(await b.hear('I parked on level 3 spot 42'), 'Got it. You parked on level 3 spot 42.');
  assert.match(await b.hear('where did I park?'), /You parked on level 3 spot 42\./);
  await b.hear('forget everything about my car');
  assert.deepEqual(b.memory.items.map((f) => f.text), ['My wife’s birthday is June 10']);
  assert.match(await b.hear('I don’t eat meat anymore'), /You don’t eat meat/);
  assert.equal(b.skill.match('where is my carpet', {}), null);
});

test('a birthday that is this Friday takes nothing from the date that is known', () => {
  assert.equal(against("Dana's birthday is on Friday", "Dana's birthday is May 4"), '');
  assert.equal(against("Dana's birthday is May 5", "Dana's birthday is May 4"), 'instead');
  assert.equal(against("Dana's birthday is May 4", "Dana's birthday is on Friday"), 'instead', 'the date is worth more');
});

test('what is plainly told to be known is kept without a “remember”, and nothing that belongs to the work in hand', async (t) => {
  const b = await bob(t);
  // “Got it.” is said once and not ten times in a row.
  const told = { 'my dog’s name is Biscuit': 'Got it. Your dog’s name is Biscuit.', 'my wife is called Lena': 'Your wife is called Lena.', 'call me Alex': 'I’ll call you Alex.', 'I hate cilantro': 'You hate cilantro.', 'my anniversary is June 3': 'Your anniversary is June 3.', 'Priya is my sister in law': 'Priya is your sister in law.', 'I take my tea with honey': 'You take your tea with honey.', 'I work from home on Fridays': 'You work from home on Fridays.', 'my shoe size is 43': 'Your shoe size is 43.', 'that’s outdated, I work at Birch now': 'You work at Birch.' };
  for (const [text, want] of Object.entries(told)) assert.equal(await b.hear(text), want, text);
  assert.equal(await b.hear('who is Lena?'), 'Your wife is called Lena.');
  assert.equal(await b.hear('what’s my name?'), 'You’re Alex.');
  assert.equal(b.requests.length + b.asides.length, 0);
  for (const text of ['I hate this', 'I hate red', 'I love you', 'call me back', 'call me a cab', 'my order number is 123', 'my file is called notes', 'my wife is called away a lot', 'my game is called Falcon', 'Dana is my favourite', 'my computer is slow', 'I have football on Friday', 'I hate it when that happens', 'my head hurts']) assert.equal(b.skill.match(text, {}), null, text);
  assert.equal(b.skill.match('call me Alex', { wasAsked: true }), null, 'an answer to a question is for the job that asked');
});

test('what is said about a name or an address in passing takes nothing from what he knows', (t) => {
  const { items } = fresh(t, ['My name is Dana', 'My manager is Priya', 'My email is dana@example.com', 'My dentist is Dr. Hall', 'My dog is called Rex']);
  for (const text of ['my name is spelled wrong in the document', 'my name is missing in the signature', 'my email is down', 'my email is full', 'my email is in the signature', 'my dentist is closed today', 'change my name to bold', 'change my email to plain text',
    'my name is wrong, it should be on the left', 'my new boss is terrible', 'my new email is not working', 'my new address is confidential', 'no, my email is down']) assert.equal(correction(text, items, null), null, text);
  const now = (text, last) => ((c) => c && [c.text, c.old?.text])(correction(text, items, last || null));
  assert.deepEqual(now('my email is dana@new.example'), ['my email is dana@new.example', 'My email is dana@example.com']);
  assert.deepEqual(now('that’s wrong, my name is spelled Dayna'), ['my name is Dayna', 'My name is Dana']);
  assert.deepEqual(now('my new boss is Lena'), ['my boss is Lena', 'My manager is Priya']);
  assert.deepEqual(now('my dog is called Max now'), ['my dog is called Max', 'My dog is called Rex']);
  assert.equal(correction('that’s wrong, it’s on the second page', items, items[1]), null);
});

test('what only sounds like a correction is left alone', () => {
  const items = ['My manager is Dana', 'I drink my coffee black', 'My sister is Anna'].map((text, id) => ({ id, text }));
  for (const text of ['no, make it red', 'actually the title should be blue', 'my manager is annoying', 'change my wallpaper to blue', 'is Dana my manager?', 'my manager is Dana', 'it’s Priya', 'my report is due on Friday', 'actually, open Chrome', 'no, the second one', 'wrong, it’s the blue one', 'I don’t know anymore', 'that’s wrong']) assert.equal(correction(text, items, null), null, text);
  assert.equal(correction('that’s wrong, it’s the blue one', items, items[1]), null, 'that is no way to take coffee');
});

test('questions are answered from what he was told, however they are put', async (t) => {
  const b = await bob(t, ['I have two kids, Leo and Mia', 'Leo is in grade 3', 'I work from home on Fridays', 'I take my coffee with milk', 'My gym is closed on Mondays', 'My schedule is full on Mondays', 'My meeting room is B12']);
  const asked = { 'what are my kids called?': 'You have two kids, Leo and Mia.', 'what grade is Leo in?': 'Leo is in grade 3.', 'do I work from home on Fridays?': 'Yes. You work from home on Fridays.', 'how do I take my coffee?': 'You take your coffee with milk.' };
  for (const [text, want] of Object.entries(asked)) assert.equal(await b.hear(text), want, text);
  assert.equal(b.requests.length + b.asides.length, 0);
  for (const text of ['what should I cook for my kids', 'how do I make coffee', 'what is Leo short for', 'do I have any meetings on Fridays', 'where is my gym', 'what is my schedule', 'what is my next meeting']) assert.equal(b.skill.match(text, {}), null, text);
});

test('no two answers to one question, however the second one is put, and no fact lost that gets along', (t) => {
  const instead = [['my home is in Montreal', 'I live in Toronto'], ['my company is Birch', 'I work at Acme'], ['I was born on May 4', 'my birthday is May 3'], ['I eat meat', 'I am vegetarian'], ['I love mushrooms', 'I hate mushrooms'], ['I have three kids', 'I have two kids'], ['I drive a Tesla', 'my car is a Golf'], ['the gym closes at 10', 'the gym closes at 9'], ['I start work at 8', 'I start work at 9'], ['Dana hates tulips', 'Dana likes tulips'], ['I use imperial units', 'I use metric units'], ['I wear size 44 shoes', 'my shoe size is 43'], ['I want long answers', 'I like short answers']];
  for (const [now, old] of instead) assert.equal(against(now, old), 'instead', `${now} / ${old}`);
  const known = [['my wife is Anna', 'my wife’s name is Anna'], ['I love tea', 'I like tea'], ['our cat is Milo', 'my cat is called Milo'], ['keep answers short', 'I like short answers']];
  for (const [now, old] of known) assert.equal(against(now, old), 'same', `${now} / ${old}`);
  const both = [['I go to church on Sundays', 'I go to the gym on Mondays'], ['the shop closes at 8', 'the shop opens at 8'], ['I have two cars', 'I have two kids'], ['Mia likes trains', 'Leo likes trains'], ['my cat is called Rex', 'my cat is called Milo'], ['I go to bed at 11', 'I get up at 7'], ['my shift starts on Monday', 'my shift starts at 8']];
  for (const [now, old] of both) assert.equal(against(now, old), '', `${now} / ${old}`);
  const m = fresh(t, ['my wife is Anna', 'Anna likes tulips', 'I live in Toronto', 'I use metric units', 'Dana is my manager', 'Dana likes tea']);
  const sent = (text) => m.choose(text).map((f) => f.text).sort();
  assert.deepEqual(sent('order flowers for my wife'), ['Anna likes tulips', 'My wife is Anna']);
  assert.deepEqual(sent('write an email to my manager'), ['Dana is my manager'], 'what she drinks is no matter there');
  assert.deepEqual(sent('how far is it to the airport'), ['I use metric units']);
  assert.deepEqual(sent('find a restaurant for tonight'), ['I live in Toronto']);
});
