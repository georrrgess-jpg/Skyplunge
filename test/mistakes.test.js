'use strict';
// He does not make the same mistake twice, and has his longer jobs looked over before he calls them done.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { whole, sleep } = require('./whole');
const { objection, rule } = require('../src/main/learned/phrases');
const { Mistakes } = require('../src/main/learned/mistakes');
const check = require('../src/main/check');

test('“no, wrong one” is told from thanks, orders and talk', () => {
  for (const t of ['no', 'No, wrong one.', 'that’s the wrong file', 'not that one', 'you opened the wrong tab', 'wrong person']) assert.equal(objection(t)?.bare, true, t);
  for (const [t, to] of [['no, the 2024 one', 'the 2024 one'], ['that’s the wrong file, I meant the one from May', 'the one from May'], ['not the old one, the new one', 'the new one'], ['no, open Excel', 'open Excel'], ['use Chrome instead', 'use Chrome']]) assert.deepEqual([objection(t)?.bare, objection(t)?.to], [false, to], t);
  for (const t of ['no thanks', 'no worries', 'no, that’s fine', 'thanks', 'open the budget', 'I want a timer', 'not bad', 'No problem, now open Word', 'nothing', 'no wait, stop', 'what is the time', 'note that down']) assert.equal(objection(t), null, t);
  assert.equal(rule('next time save it as a PDF').text, 'save it as a PDF');
  assert.equal(rule('don’t do that again').that, true);
  assert.equal(rule('what is up next time'), null);
});

test('the many ways to say that it is wrong, or how it should be from now on', () => {
  for (const t of ['that’s still the wrong one', 'still not right', 'this isn’t what I wanted', 'I didn’t want that', 'you’re wrong', 'put it back the way it was']) assert.equal(objection(t)?.bare, true, t);
  const wants = { 'close, but I wanted it in bold': 'it in bold', 'too long, make it two sentences': 'make it two sentences', 'Chrome, not Edge': 'Chrome', 'not him, Sam Ortiz': 'Sam Ortiz', 'wrong Sam, I mean Sam Ortiz': 'Sam Ortiz', 'I already told you to use Chrome': 'use Chrome', 'the date is wrong': 'the date is wrong', 'it was supposed to go to Dana': 'it was supposed to go to Dana', 'you sent it to the wrong person': 'you sent it to the wrong person', 'that’s backwards': 'the other way round' };
  assert.deepEqual(Object.fromEntries(Object.keys(wants).map((t) => [t, objection(t)?.to])), wants);
  for (const t of ['it’s too long to explain', 'it should be sunny tomorrow', 'no idea', 'too bad', 'almost done', 'that is not a problem', 'close but don’t save', 'which one is wrong', 'no more']) assert.equal(objection(t), null, t);
  for (const [t, text] of [['always use Chrome for that', 'always use Chrome for that'], ['every time I ask for this, save it as a PDF', 'save it as a PDF'], ['I always want it in euros', 'I always want it in euros'], ['do it in bold next time', 'do it in bold'], ['don’t ever do that', 'don\'t ever do that']]) assert.equal(rule(t)?.text, text, t);
  assert.equal(rule('do it like this every time').right, true);
  for (const t of ['stop playing music', 'stop recording', 'next time I see Dana I will tell her', 'do you know what is up next time', 'always look on the bright side of life lyrics']) assert.equal(rule(t), null, t);
});

test('a newer rule takes the place of one that it cannot stand beside', () => {
  const book = new Mistakes();
  for (const said of ['save it as a PDF', 'use Chrome', 'save it in the Work folder', 'save it as a Word file', 'use Edge']) book.add({ ask: 'write the weekly report', said, also: true });
  assert.equal(book.list.length, 1);
  assert.equal(book.list[0].said, 'save it in the Work folder; save it as a Word file; use Edge');
});

async function bob(t, options) {
  const b = await whole(t, options), pages = (b.pages = {});
  Object.assign(b.ctx, { uia: b.uia, home: { page: (n, fns) => (pages[n] = fns), tell() {}, open() {} } });
  for (const n of ['learned', 'memory', 'sense']) b.ctx.parts[n] = require(`../src/main/parts/${n}`)(b.ctx);
  await b.talk.start();
  b.book = b.ctx.parts.learned.book;
  b.ask = async (text) => {
    await b.talk.submit(text);
    await sleep(5);
    await b.idle();
    await sleep(5);
  };
  return b;
}

test('a wrong file is right the next time, without the model', async (t) => {
  const b = await bob(t);
  b.files.found = [{ file: '/x/Forecast.xlsx', score: 2, time: 1 }];
  b.script.push({ text: 'file forecast sheet\ndone Here it is.\n' }, { text: 'file forecast sheet 2024\ndone Here is the right one.\n' });
  await b.ask('Get me the forecast sheet for our club');
  await b.ask('no, the 2024 one');
  assert.equal(b.book.list.length, 1);
  assert.match(b.captions.at(-1), /I’ll remember that for next time\.$/);
  const [l] = b.book.list;
  assert.equal(l.ask, 'Get me the forecast sheet for our club');
  assert.deepEqual([l.said, l.did, l.route], ['no, the 2024 one', ['file forecast sheet'], ['file forecast sheet 2024']]);
  const n = b.requests.length;
  await b.ask('Get me the forecast sheet for our club');
  assert.equal(b.requests.length, n);
  assert.match(b.captions.at(-1), /the way you wanted it/);
});

test('a number or a day put right is a slip of that one time and no lesson for the next', async (t) => {
  const b = await bob(t);
  for (const [first, then] of [['What is 45 times 12', 'I meant 900.'], ['Set the volume to 30', 'no, forty'], ['Remind me to call Sam on Monday at 3', 'No, I mean Tuesday.'], ['Put the meeting with Dana at noon', 'no, half past two']]) {
    b.script.push({ text: 'done Okay.\n' }, { text: 'done Okay.\n' });
    await b.ask(first);
    await b.ask(then);
    b.script.length = 0;
    assert.deepEqual(b.book.list, [], then);
    assert.doesNotMatch(b.captions.join(' '), /remember that for next time/);
  }
});

test('a request much like it hears of the correction, once', async (t) => {
  const b = await bob(t);
  b.book.add({ ask: 'write the weekly report for Dana', said: 'no, keep it to one page' });
  b.script.push({ text: 'say On it.\n' }, { text: 'press Save\ndone Done.\n' });
  await b.ask('Write the weekly report for Dana please');
  assert.match(JSON.stringify(b.requests[0].input), /keep it to one page/);
  assert.doesNotMatch(JSON.stringify(b.requests.at(-1).input), /own corrections/);
});

test('what was done on the spot and was wrong is not done on the spot again', async (t) => {
  const b = await bob(t);
  const { find } = b.apps;
  b.apps.find = (n) => (/^(?:my )?tunes$/i.test(n) ? { name: 'spotify' } : find(n)); // a name of their own, which he took for the wrong program
  await b.ask('open my tunes');
  assert.equal(b.log.filter((l) => /spotify/i.test(l)).length, 1);
  b.script.push({ text: 'open Chrome\ndone Here is Chrome.\n' });
  await b.ask('no, open Chrome');
  assert.match(b.captions.at(-1), /remember that/);
  const before = b.log.filter((l) => /spotify/i.test(l)).length, asked = b.requests.length;
  await b.ask('open my tunes');
  assert.equal(b.log.filter((l) => /spotify/i.test(l)).length, before);
  assert.equal(b.requests.length, asked);
});

test('a slip of the tongue is no lesson: what they had called by its name goes on meaning that', async (t) => {
  const b = await bob(t);
  await b.ask('open spotify');
  await b.ask('no, open Chrome');
  assert.doesNotMatch(b.captions.at(-1), /remember that/);
  const before = b.log.filter((l) => /spotify/i.test(l)).length;
  await b.ask('open spotify');
  assert.equal(b.log.filter((l) => /spotify/i.test(l)).length, before + 1);
});

test('“next time, …” is kept for that request, secrets and other people’s words are not', async (t) => {
  const b = await bob(t);
  b.script.push({ text: 'press Save\ndone Saved.\n' });
  await b.ask('Write up the club minutes');
  await b.ask('next time save it as a PDF');
  assert.equal(b.book.list[0].said, 'save it as a PDF');
  assert.match(b.captions.at(-1), /next time/);
  assert.equal(b.book.add({ ask: 'log in', said: 'no, the password is hunter22' }), null);
  // What a task says is nobody's correction.
  await b.talk.submit('no, the other one', { by: 'some task' });
  await b.idle();
  assert.equal(b.book.list.length, 1);
});

test('“do it like this every time” keeps the way that was right', async (t) => {
  const b = await bob(t);
  b.files.found = [{ file: '/x/Forecast.xlsx', score: 2, time: 1 }];
  b.script.push({ text: 'file forecast sheet\ndone Here it is.\n' });
  await b.ask('Get me the forecast sheet for our club');
  await b.ask('perfect, do it like this every time');
  assert.equal(b.captions.at(-1), 'Got it. I’ll do it the same way every time.');
  assert.deepEqual([b.book.list[0].route, b.book.list[0].did], [['file forecast sheet'], []]);
  const n = b.requests.length;
  await b.ask('Get me the forecast sheet for our club');
  assert.equal(b.requests.length, n, 'the way is known');
});

test('names from the screen never get into a lesson', async (t) => {
  const b = await bob(t);
  b.uia.buttons = { 'Divorce papers': { x: 10, y: 10 }, 'Club minutes': { x: 20, y: 20 } };
  b.script.push({ text: 'press Divorce papers\ndone Open.\n' }, { text: 'press Club minutes\ndone This one.\n' });
  await b.ask('Bring up the minutes of the club');
  await b.ask('no, wrong one');
  assert.doesNotMatch(JSON.stringify(b.book.list), /divorce/i);
  assert.match(JSON.stringify(b.book.list), /Club minutes/);
});

test('switched off, nothing is kept and nothing is used', async (t) => {
  const b = await bob(t);
  b.book.add({ ask: 'open spotify', said: 'no, open Chrome', redo: 'open Chrome' });
  const { get } = b.agent.settings;
  b.agent.settings.get = (k) => (k === 'learning' ? false : get(k));
  await b.ask('open spotify');
  assert.equal(b.log.filter((l) => /spotify/i.test(l)).length, 1);
  await b.ask('no, open Chrome');
  assert.equal(b.book.list.length, 1);
});

test('he tells what he has learned, forgets it when asked, and gives it back', async (t) => {
  const b = await bob(t);
  await b.ask('what have you learned?');
  assert.match(b.captions.at(-1), /Nothing yet/);
  b.book.add({ ask: 'open the budget', said: 'the 2024 one' });
  await b.ask('what have you learned?');
  assert.match(b.captions.at(-1), /one correction of yours, such as for “open the budget”/);
  for (const yes of [false, true]) {
    const asked = b.ask('forget everything you learned');
    await sleep(15);
    assert.equal(b.book.list.length, 1, 'nothing goes before they have said yes');
    b.agent.answer(yes);
    await asked;
    assert.match(b.captions.at(-1), yes ? /forgotten everything/ : /keep it all/);
  }
  assert.equal(b.book.list.length, 0);
  assert.equal(b.book.undo(), true);
  assert.equal(b.book.list.length, 1);
});

test('the book is checked when it is read, and an edited lesson loses its old steps', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-learn-')), file = path.join(dir, 'c.json');
  fs.writeFileSync(file, JSON.stringify({ list: [{ ask: 'a b', said: 'c' }, { ask: 5 }, null, { ask: 'x', said: 'my pin is 4321' }] }));
  const m = new Mistakes(file);
  assert.deepEqual(m.list.map((l) => l.ask), ['a b']);
  const l = m.add({ ask: 'open the plan', said: 'the new one', did: ['file plan'], route: ['file new plan'] });
  m.edit(l.id, { said: 'the old one after all' });
  assert.deepEqual(new Mistakes(file).list.at(-1).route, []);
  assert.throws(() => m.edit(l.id, { said: '' }), /Tell me/);
});

test('when they take the mouse, he hears what they pressed', async (t) => {
  const b = await bob(t);
  b.uia.name = 'Save As';
  b.uia.buttons = { Save: { x: 10, y: 10 }, File: { x: 10, y: 10 } };
  let idle = 1e6;
  b.input.userIdleFor = () => idle;
  const { click } = b.input;
  let n = 0;
  b.input.click = async (...a) => {
    await click(...a);
    if (++n > 1) return;
    b.input.emit('user', { x: 5, y: 5, pressed: true });
    idle = 0;
    setTimeout(() => (idle = 1e6), 40);
  };
  b.script.push({ text: 'press File\npress Save\ndone Saved.\n' }, { text: 'done All set.\n' });
  await b.ask('Put the letter away as a copy');
  assert.match(JSON.stringify(b.requests[1].input), /they pressed something themselves: <<<\\nSave As/);
});

// --- the second look ---------------------------------------------------------------------------------
const LONG = ['press One\npress Two\n', 'press Three\npress Four\n', 'press Five\ndone All five are done.\n'].map((text) => ({ text }));
const buttons = Object.fromEntries(['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map((n, i) => [n, { x: i * 10, y: 5 }]));

test('a longer job is looked over by itself before it is called done, and put right', async (t) => {
  const b = await bob(t);
  b.uia.buttons = buttons;
  b.uia.words = 'Order for Dana Fix, 3 chairs';
  b.input.windows = [{ id: 1, title: 'Orders', exe: 'orders', front: true }];
  b.chats.push('FIX: It is addressed to Dana Fix, they said Dana Fox.', 'OK');
  b.script.push(...LONG, { text: 'press Six\ndone Done, it goes to Dana Fox.\n' });
  await b.ask('Go through all the boxes for the chairs of Dana Fox');
  assert.equal(b.asides.length, 2);
  const seen = JSON.stringify(b.asides[0].input);
  assert.match(seen, /chairs of Dana Fox/);
  assert.match(seen, /press Five/);
  assert.match(seen, /Order for Dana Fix/);
  assert.match(JSON.stringify(b.requests.at(-1).input), /Not said to the user yet. A second look at the result says: <<<\\nIt is addressed to Dana Fix/);
  assert.deepEqual(b.captions.filter((c) => /Done|done/.test(c)), ['Done, it goes to Dana Fox.']);
});

test('he may stand by his work; then somebody looks once more at just that, and he is not held up again', async (t) => {
  const b = await bob(t);
  b.uia.buttons = buttons;
  b.chats.push('FIX: Something is off.', 'OK');
  b.script.push(...LONG, { text: 'done It is right as it is.\n' });
  await b.ask('Go through all the boxes for the chairs');
  assert.equal(b.asides.length, 2);
  assert.match(JSON.stringify(b.asides[1].input), /Somebody who looked before found: “Something is off\.”/);
  assert.equal(b.captions.at(-1), 'It is right as it is.');
});

test('when it is still so, they hear of it together with the “done”', async (t) => {
  const b = await bob(t);
  b.uia.buttons = buttons;
  b.chats.push('FIX: The date says May.', 'FIX: The date still says May.');
  b.script.push(...LONG, { text: 'done It is right as it is.\n' });
  await b.ask('Go through all the boxes for the chairs');
  assert.equal(b.asides.length, 2);
  assert.equal(b.captions.at(-1), 'It is right as it is. I could not confirm one thing: The date says May.');
});

test('a small job is not held up, and a look that fails holds up nothing', async (t) => {
  const b = await bob(t);
  b.uia.buttons = buttons;
  b.script.push({ text: 'press One\ndone Done.\n' });
  await b.ask('Get the first box out of the way');
  assert.equal(b.asides.length, 0);
  b.chats.push(new Error('no'));
  b.script.push(...LONG);
  await b.ask('Go through all the boxes for the chairs');
  assert.equal(b.captions.at(-1), 'All five are done.');
});

test('before something is sent, it is looked at first', async (t) => {
  const b = await bob(t);
  b.uia.buttons = buttons;
  b.chats.push('FIX: The recipient is Dan, they said Dana.', 'OK');
  b.script.push({ text: 'press One\npress Two\nconfirm Send this to Dan?\npress Three\n' }, { text: 'press Four\nconfirm Send this to Dana?\npress Three\ndone Sent.\n' });
  const p = b.ask('Tell Dana in the chat that the chairs are here');
  for (let i = 0; i < 200 && !b.questions.length; i++) await sleep(5);
  assert.deepEqual(b.questions.map((q) => q.question), ['Send this to Dana?']);
  b.agent.answer(true);
  await p;
  assert.equal(b.captions.at(-1), 'Sent.');
});

test('the verdict is read strictly', () => {
  assert.equal(check.verdict('OK'), '');
  assert.equal(check.verdict('Sure.'), '');
  assert.equal(check.verdict('Nothing to fix.'), '');
  assert.equal(check.verdict('FIX: wrong date'), 'wrong date');
});

test('where the words of the window tell how things are, the second look goes by them, and asks for the picture when they do not', async (t) => {
  const b = await bob(t);
  b.uia.buttons = buttons;
  b.uia.words = Array.from({ length: 200 }, (_, i) => `Box ${i} holds the chairs number ${1000 + i}`).join('\n');
  b.input.windows = [{ id: 1, title: 'Orders', exe: 'orders', front: true }];
  const images = (r) => r.input[0].content.filter((c) => c.type === 'input_image').length;
  b.chats.push('OK');
  b.script.push(...LONG);
  await b.ask('Go through all the boxes for the chairs');
  assert.equal(b.asides.length, 1);
  assert.equal(images(b.asides[0]), 0);
  assert.ok(b.asides[0].input[0].content[0].text.length < 4500);
  b.chats.push('LOOK', 'FIX: There is an error.');
  b.script.push(...LONG, { text: 'done It is right as it is.\n' });
  await b.ask('Go through all the boxes for the chairs once more');
  assert.deepEqual(b.asides.slice(1).map(images), [0, 1, 1]); // the last one as he stands by it
  assert.match(JSON.stringify(b.requests.at(-1).input), /There is an error/);
});

test('looks, spreadsheets, pages without words and whatever goes out are judged by the picture, which is not put in the cache', async (t) => {
  const text = 'The chairs are here. '.repeat(30), about = { wish: 'go through the boxes', text, title: 'Orders', exe: 'orders' };
  assert.ok(check.told(about));
  assert.ok(!check.told({ ...about, text: 'OK Cancel' }));
  assert.ok(!check.told({ ...about, wish: 'make the title red' }));
  assert.ok(!check.told({ ...about, asking: 'Send this to Dana?' }));
  assert.ok(!check.told({ ...about, title: 'Budget.xlsx - Excel', exe: 'excel' }));
  const b = await bob(t), grab = b.screen.grab;
  b.screen.grab = async () => ({ ...(await grab()), w: 1280, h: 720 });
  b.uia.buttons = buttons;
  b.chats.push('OK');
  b.script.push(...LONG);
  await b.ask('Go through all the boxes for the chairs');
  assert.equal(b.asides[0].input[0].content.length, 2);
  assert.deepEqual(b.asides[0].prompt_cache_options, { mode: 'explicit' });
});

test('of a long text he keeps the beginning, the end and what the request is about', () => {
  const text = Array.from({ length: 400 }, (_, i) => (i === 230 ? 'Total for Dana Fox: 118.40' : `Line ${i} of the page`)).join('\n'), g = check.gist(text, 'Add up what Dana Fox has ordered');
  assert.match(g, /^Line 0 /);
  assert.match(g, /Dana Fox: 118\.40/);
  assert.match(g, /Line 399 of the page/);
  assert.ok(g.length < 3400);
});

test('nobody looks again at a way that has proven itself at every stage, unless something was entered, sent or deleted', () => {
  const { Trail } = require('../src/main/routines');
  const job = (lines, more = {}) => {
    const trail = new Trail();
    lines.forEach((l) => trail.add({ op: l.split(' ')[0] }, l));
    return { trail, wish: 'find the export options', made: [], steps: { list: ['a', 'b', 'c'], proof: [['A'], ['B'], ['C']], at: 3 }, objections: new Set(), done: 3, ...more };
  };
  const way = ['open settings', 'expect Export', 'press Export', 'press Options'];
  assert.ok(check.proven(job(way)));
  assert.ok(!check.worth(job(way), 'long'));
  assert.ok(check.worth(job(way), 'always'));
  for (const no of [
    job([...way, 'type Dana']), job([...way, 'press Delete all']), job([...way, 'press Send']), job([...way, 'click 3 4']),
    job(way, { stuck: 1 }), job(way, { made: ['a file'] }), job(way, { wish: 'delete the old export' }),
    job(way, { steps: { list: ['a', 'b', 'c'], proof: [['A'], [], ['C']], at: 3 } }), job(way, { steps: { list: ['a', 'b', 'c'], proof: [['A'], ['B'], ['C']], at: 2 } }),
  ]) assert.ok(check.worth(no, 'long'));
});
