'use strict';
// How people go on about what is there: a timer, a reminder or a list by its name, or by "it", and half sentences
// whose other half was said just before. All of it is understood on this PC, and none of it makes a second thing.
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone, sleep } = require('./all-parts');
const { Hand } = require('../src/main/hand/hand');
const { fits, plain } = require('../src/main/hand/words');
const { swap } = require('../src/main/hand/swap');
const { again } = require('../src/main/hand/again');

/** A Bob with everything, and say(): what he answers to each, 'MODEL' when he passed it on. */
async function ready(t) {
  const b = await everyone(t), { talk, agent, list } = b;
  let model = false;
  for (const [o, k] of [[agent, 'send'], [talk.jobs, 'enqueue'], [talk.jobs, 'aside'], [talk, 'answer']]) o[k] = async () => ((model = true), null);
  const say = async (...all) => {
    let out = '';
    for (const text of all) {
      model = false;
      const heard = talk.heardAs(text).text, how = await b.route(heard, { spoken: true, direct: heard === text ? 'spoken' : null });
      await sleep(2);
      out = model ? 'MODEL' : how.said || '';
    }
    return out;
  };
  const { store } = b.widgets.inside;
  const fresh = () => { list.remove(...list.items.map((x) => x.id)); store.remove(...store.items.map((w) => w.id)); b.parts.hand.hand.noted = []; b.parts.hand.hand.times.clear(); };
  fresh();
  const timers = () => list.items.filter((x) => x.when?.type === 'timer'), minutes = (x) => Math.round((x.when.left ?? x.when.ends - Date.now()) / 60e3);
  return { b, say, fresh, list, store, timers, minutes, things: () => store.items.filter((w) => w.kind === 'list').flatMap((w) => w.data.items) };
}

test('a timer is changed by its name, and no second one is made', async (t) => {
  const { say, fresh, timers, minutes } = await ready(t);
  for (const [text, want] of [['add 2 minutes to the pasta timer', 14], ['make the pasta timer 15 minutes', 15], ['take 2 minutes off the timer', 10], ['extend the pasta timer by 3 minutes', 15], ['change the pasta timer to 9 minutes', 9], ['give the pasta five more minutes', 17],
    ['the pasta needs three more minutes', 15], ['set the pasta timer to 10 minutes', 10], ['shorten the timer by 4 minutes', 8], ['another two minutes for the pasta', 14], ['the pasta timer should be 20 minutes', 20]]) {
    fresh();
    await say('set a timer for 12 minutes for the pasta');
    const told = await say(text);
    assert.equal(timers().length, 1, `${text}: ${told}`);
    assert.equal(minutes(timers()[0]), want, `${text}: ${told}`);
    assert.match(told, /Pasta/, text); // the new state, by its name
  }
});

test('what is new is new', async (t) => {
  const { say, fresh, timers, list } = await ready(t);
  for (const text of ['set a timer for 5 minutes', 'set another timer for the pasta for 5 minutes', 'and one for the eggs, six minutes', 'start a rice timer for 20 minutes', 'set a new pasta timer for 9 minutes', 'timer 5 minutes']) {
    fresh();
    await say('set a timer for 12 minutes for the pasta', text);
    assert.equal(timers().length, 2, text);
  }
  // The same thing once more on another day: the reminder that is there is not moved.
  fresh();
  await say('remind me to pay the rent on Friday', 'remind me to pay the rent on Tuesday');
  assert.equal(new Set(list.items.map((x) => x.when.day)).size, 2);
});

test('one of several, by what it is for', async (t) => {
  const { say, fresh, timers, minutes, list } = await ready(t);
  const by = (re) => timers().find((x) => re.test(x.title));
  const set = async () => { fresh(); await say('set a pasta timer for nine minutes', 'set a timer for 6 minutes for the eggs'); };
  await set();
  assert.match(await say('how long on the pasta'), /^Pasta: 9 minutes left/);
  assert.match(await say('when are the eggs done'), /^Eggs?: 6 minutes left/);
  assert.match(await say('pause the pasta'), /paused with 9 minutes/);
  assert.ok(by(/pasta/i).when.left && !by(/egg/i).when.left);
  await say('the eggs are done, you can stop that');
  assert.deepEqual(timers().map((x) => x.title), ['Pasta timer']);
  await set();
  assert.match(await say('give the eggs one more minute'), /^Eggs?: 7 minutes left/);
  assert.deepEqual([minutes(by(/egg/i)), minutes(by(/pasta/i))], [7, 9]);
  fresh();
  await say('remind me in an hour to move the car', 'remind me tomorrow to call Ben');
  assert.match(await say('cancel the one about the car'), /Move the car/);
  assert.deepEqual(list.items.map((x) => x.title), ['Call Ben']);
});

test('two that fit are asked about, and the answer may be short', async (t) => {
  const { say, fresh, list } = await ready(t);
  for (const [answer, left] of [['the earlier one', 'dentist'], ['the dentist', 'bank'], ['the one about the bank', 'dentist'], ['never mind', 'bank,dentist'], ['the second one', /^(?:bank|dentist)$/]]) {
    fresh();
    await say('remind me tomorrow at 9 to call the bank', 'remind me tomorrow at 11 to call the dentist');
    const asks = await say('cancel the call');
    assert.match(asks, /^Which one: .*(?:bank|dentist).* or /i, asks);
    await say(answer);
    const now = list.items.map((x) => /bank/i.test(x.title) ? 'bank' : 'dentist').sort().join();
    typeof left === 'string' ? assert.equal(now, left, answer) : assert.match(now, left, answer);
  }
});

test('reminders and alarms move by name, with the day they had', async (t) => {
  const { say, fresh, list } = await ready(t);
  for (const [first, text, minute] of [['remind me tomorrow at 9 to call Peter', 'make the reminder for Peter 11 o’clock', 660], ['remind me tomorrow at 9 to call Peter', 'move the call to Peter to 10', 600], ['set an alarm for 7', 'make the alarm 7:30', 450], ['set an alarm for 7', 'set the alarm half an hour earlier', 390]]) {
    fresh();
    await say(first);
    const told = await say(text);
    assert.deepEqual(list.items.map((x) => x.when.times?.[0]), [minute], `${text}: ${told}`);
  }
  fresh();
  await say('remind me tomorrow at 9 to call Peter', 'not Peter, Petra');
  assert.deepEqual(list.items.map((x) => x.title), ['Call Petra']);
  await say('and also to call Paul');
  assert.deepEqual(list.items.map((x) => [x.title, x.when.times?.[0]]).sort(), [['Call Paul', 540], ['Call Petra', 540]]);
});

test('a list: more on it, off it, done, another word, and what is on it', async (t) => {
  const { say, fresh, things } = await ready(t), names = () => things().map((i) => i.text.toLowerCase()).join();
  for (const [text, want] of [['and mozzarella too', 'tomatoes,basil,mozzarella'], ['put coffee on there as well', 'tomatoes,basil,coffee'], ['take the basil off again', 'tomatoes'], ['we don’t need the tomatoes', 'basil'], ['make it cherry tomatoes', 'cherry tomatoes,basil'], ['change the basil to oregano', 'tomatoes,oregano'], ['oh and don’t forget the bin bags', 'tomatoes,basil,bin bags']]) {
    fresh();
    await say('add tomatoes and basil to my shopping list');
    const told = await say(text);
    assert.equal(names(), want, `${text}: ${told}`);
  }
  fresh();
  await say('add tomatoes and basil to my shopping list', 'I have the tomatoes');
  assert.deepEqual(things().map((i) => !!i.done), [true, false]);
  assert.match(await say('did I put basil on it'), /^Yes, basil is on your shopping list/);
  assert.match(await say('is there any milk on the shopping list'), /^No, milk is not on/);
  await say('add it');
  assert.equal(names(), 'tomatoes,basil,milk');
  for (const text of ['what’s on my shopping list', 'what do I need to buy', 'read the whole thing']) assert.match(await say(text), /basil and milk/i, text);
});

test('scores, habits, countdowns and notes', async (t) => {
  const { say, fresh, store } = await ready(t);
  await say('scoreboard for Ana and Luis', 'two more for Ana', 'point for Luis');
  assert.match(await say('what’s the score'), /Ana 2 and Luis 1\. Ana is ahead/);
  fresh();
  await say('track my habit of meditating');
  await say('I meditated today');
  assert.equal(store.items.find((w) => w.kind === 'habits').data.rows[0].days.length, 1);
  fresh();
  await say('sticky note: plumber at 2');
  await say('change the note to plumber at 4');
  assert.deepEqual(store.items.map((w) => w.data.text), ['Plumber at 4']);
  assert.match(await say('what does the note say'), /Plumber at 4/);
});

test('half a sentence is written out from the one before', async (t) => {
  const { say, b } = await ready(t);
  const last = () => decodeURIComponent(b.log.filter((l) => /https?:/.test(l)).at(-1) || '');
  for (const [text, want] of [['and hotels there', /q=hotels in Rome/], ['the same for Madrid', /q=cheap flights to Madrid/], ['show me pictures instead', /udm=2.*cheap flights to Rome/i]]) {
    await say('google cheap flights to Rome', text);
    assert.match(last(), want, text);
  }
  assert.match(await say('what is 15 percent of 240', '20 percent'), /^48\b/);
  assert.match(await say('what is 15 percent of 240', 'and of 300'), /^45\b/);
  assert.match(await say('what time is it in Tokyo', 'how many hours ahead is that'), /Tokyo (?:is \d+ hours|has the same time)/);
  assert.match(await say('any new mail', 'who wrote that'), /Dana/);
  assert.match(await say('what’s it about'), /Budget/);
  assert.match(await say('is there an attachment'), /nothing attached/);
});

test('without the thing itself, a sentence is nobody’s here', async (t) => {
  const { b, fresh } = await ready(t), { skill } = b.parts.hand;
  fresh();
  for (const text of ['add 2 minutes to the pasta timer', 'the pasta needs three more minutes', 'take the basil off again', 'I have the tomatoes', 'two more for Ana', 'cancel my subscription', 'delete the last paragraph', 'make the title bigger', 'change the font to Arial', 'when is the meeting', 'how long is the film', 'remove the background'])
    assert.equal(skill.match(text, {}), null, text);
});

test('what is on hand fades, and lines tell a model of it in a few words', () => {
  let now = 1e12;
  const h = new Hand({ now: () => now });
  h.note({ kind: 'file', name: 'Lease.pdf', id: 'a' });
  h.note({ kind: 'search', name: 'flights to Rome' });
  for (let i = 0; i < 20; i++) h.note({ kind: 'result', name: `Result ${i}` });
  assert.equal(h.all().length, 10);
  h.note({ kind: 'file', name: 'Lease.pdf', id: 'a' });
  assert.equal(h.latest('file').name, 'Lease.pdf');
  assert.equal(h.find('the lease', { kinds: 'file' })[0].entry.id, 'a');
  assert.ok(h.lines(3).join(' ').length < 160);
  now += 11 * 60e3;
  assert.equal(h.latest(), null);
  assert.deepEqual(h.lines(), []);
  assert.ok(fits('the eggs', 'Egg') && fits('that call', 'Call Peter') && !fits('the bread', 'Call Peter'));
  assert.equal(plain('Okay Bob, can you take the basil off again, please?'), 'take the basil off again');
  assert.equal(swap('My car is parked on level 3', { from: 'level', to: 'level 4', after: true }), 'My car is parked on level 4');
  assert.equal(swap('Milk and oat milk', { from: 'milk', to: 'cream' }), null, 'in two places: which one is not clear');
});

test('a question with several answers is answered in any way people have', async (t) => {
  const { say, fresh, list, b } = await ready(t);
  const alarms = () => list.items.filter((x) => x.on).map((x) => x.when.type).sort().join();
  for (const [answer, on] of [['the weekday one', 'once'], ['the 6:30 one', 'week'], ['both', ''], ['neither', 'once,week']]) {
    fresh();
    await say('wake me up at six thirty', 'set an alarm for 7 on weekdays');
    assert.match(await say('turn off my alarm'), /^Which one/);
    await say(answer);
    assert.equal(alarms(), on, answer);
  }
  const out = [], { hw } = b.parts.pc.inside || {};
  if (hw) {
    Object.assign(hw, { sticks: async () => [{ name: 'HOLIDAY', drive: 'E' }, { name: '', drive: 'F' }], eject: async (d) => (out.push(d), true) });
    assert.match(await say('eject my usb stick'), /There are 2: .* Which one\?/);
    assert.equal(await say('the holiday one'), 'HOLIDAY (E) can be unplugged now.');
    await say('eject my usb stick', 'never mind');
    await say('eject my usb stick', 'both of them');
    assert.deepEqual(out, ['E', 'E', 'F']);
  }
});

test('several times a day are one reminder, and its name is only what to do', async (t) => {
  const { say, fresh, list } = await ready(t);
  for (const [text, times] of [['remind me to take my pills at 8 in the morning and 8 at night every day', [480, 1200]], ['remind me every day at 8 in the morning and at 8 at night to take my pills', [480, 1200]], ['remind me to take my pills every morning and every evening', [540, 1080]], ['remind me to take my pills at 10, 2 and 4 every weekday', [600, 840, 960]]]) {
    fresh();
    await say(text);
    assert.deepEqual(list.items.map((x) => [x.title, x.when.times]), [['Take my pills', times]], text);
  }
});

test('a sentence that points back and goes to the model takes one short line along, and no other does', async (t) => {
  const b = await everyone(t, { real: true }), told = [], { note } = b.agent;
  b.agent.note = (text) => (told.push(text), note.call(b.agent, text));
  const newest = () => told.filter((x) => /^Newest things/.test(x));
  await b.talk.submit('add basil to my shopping list');
  await sleep(20);
  for (const text of ['write a poem about spring', 'mail it to Ana']) {
    b.script.push({ text: 'done ok\n' });
    b.agent.send(text);
    for (let i = 0; i < 100 && (b.agent.running || i < 5); i++) await sleep(20);
  }
  assert.equal(newest().length, 1);
  assert.match(newest()[0], /<<<\n[^]+\n>>>$/); // what others may have written, see outside.js
  assert.match(JSON.stringify(b.requests.at(-1)?.input || ''), /Newest things of theirs/);
  assert.ok(newest()[0].length < 340 && /list "Shopping list"/.test(newest()[0]), newest()[0]);
});

test('what was still sent away in fresh talk: more time in passing, a better time, one more thing, how many', async (t) => {
  const { say, fresh } = await ready(t);
  const asks = async (all) => { fresh(); for (const [text, re] of all) assert.match(String(await say(text)), re, text); };
  await asks([['set a timer for 25 minutes for the lasagna', /./], ['the lasagna is going to need a bit longer, another 5 minutes', /30 minutes left/]]);
  await asks([['wake me at 6', /./], ['hmm, better 6:15', /6:15/]]);
  await asks([['put orange juice and stamps on my shopping list', /2 things/], ['add glue', /Added glue/], ['how many things is that', /3 things/]]);
  assert.equal(again('now for rye bread', { last: { kind: 'search', query: 'sourdough tutorials', where: 'youtube' } })[0], 'search youtube for rye bread tutorials');
  assert.deepEqual(again('for rye bread', { last: { kind: 'search', query: 'sourdough tutorials', where: 'youtube' } }), []);
});

test('a reminder whose times he only half understood is not set to one of them', async (t) => {
  const { say, fresh, list } = await ready(t);
  for (const text of ['remind me every day to take pills at 8 and after dinner', 'remind me to feed the fish mornings at 7 and nights at 9', 'remind me at 8 to take a pill and at 10']) {
    fresh();
    assert.equal(await say(text), 'MODEL', text);
    assert.equal(list.items.length, 0, text);
  }
  fresh();
  assert.match(await say('remind me at 5 to take the 6:30 train'), /at 5 PM to take the 6:30 train/);
});

test('what only sounds like more of it is left alone', async (t) => {
  const { say, fresh, things, store } = await ready(t);
  for (const text of ['add salt to the recipe', 'add Tom to the call', 'add borders', 'add a page number']) {
    fresh();
    await say('add stamps to my shopping list');
    assert.equal(await say(text), 'MODEL', text);
    assert.deepEqual(things().map((i) => i.text), ['Stamps'], text);
  }
  for (const text of ['add a signature to it', 'also write a letter to my landlord']) {
    fresh();
    await say('sticky note: buy glue');
    assert.equal(await say(text), 'MODEL', text);
    assert.equal(store.items.find((w) => w.kind === 'note').data.text, 'Buy glue', text);
  }
  const last = { kind: 'search', query: 'cheap flights to Rome', where: 'google' };
  assert.deepEqual(again('and Word', { last, program: (n) => n === 'Word' }), []);
  assert.equal(again('and Milan', { last, program: (n) => n === 'Word' })[0], 'google cheap flights to Milan');
});

test('a reason, a half past, one more day, the same for something else', async (t) => {
  const { say, fresh, list, store } = await ready(t);
  const run = async (...all) => { fresh(); let said; for (const x of all) said = await say(x); return said; };
  await run('wake me at 7 tomorrow', 'skip that, I\'m sleeping in');
  assert.equal(list.items.length, 0);
  assert.match(await run('remind me at 4 pm to phone the garage', 'push that to half past'), /4:30 PM/);
  assert.match(await run('remind me at 4 pm to phone the garage', 'make it quarter to'), /3:45 PM/);
  await run('remind me tomorrow at 5 pm to call Ana', 'and on Monday too');
  assert.deepEqual(list.items.map((x) => [x.title, x.when.times]).sort(), [['Call Ana', [1020]], ['Call Ana', [1020]]]);
  await run('sticky note: bay number 4471', 'it\'s 4417 actually');
  assert.equal(store.items.find((w) => w.kind === 'note').data.text, 'Bay number 4417');
  assert.equal(await run('sticky note: bay number 4471', 'it\'s 7 pm'), 'MODEL');
  assert.match(await run('add bread to my shopping list', 'the seeded kind'), /seeded bread/);
  assert.match(await run('set a timer for 30 minutes', 'start it over'), /30 minutes, from the start/);
  const last = { kind: 'search', query: 'guitar lessons', where: 'youtube' };
  assert.equal(again('same but for piano', { last })[0], 'search youtube for piano lessons');
});

test('a name, a number of them, another time, twice as long', async (t) => {
  const { say, fresh, list, things, timers } = await ready(t);
  const run = async (...all) => { fresh(); let said; for (const x of all) said = await say(x); return said; };
  await run('remind me at 5 to pick up Mia', 'no wait, it\'s Emma I have to pick up');
  assert.deepEqual(list.items.map((x) => x.title), ['Pick up Emma']);
  await run('remind me tomorrow at 10 to order ink', 'can we do 11 instead');
  assert.deepEqual(list.items[0].when.times, [660]);
  await run('wake me at 7', 'every weekday please');
  assert.deepEqual([list.items.length, list.items[0].when.type, list.items[0].when.times], [1, 'week', [420]]);
  await run('add yogurt to my shopping list', 'two of them');
  assert.deepEqual(things().map((i) => i.text), ['Yogurt (2)']);
  await run('add sparkling water to my shopping list', 'actually no, still water');
  assert.deepEqual(things().map((i) => i.text), ['Still water']);
  await run('set a timer for 90 seconds', 'double it');
  assert.equal(timers()[0].when.ms, 180e3);
  await run('set a timer for 25 minutes for the bread', 'the bread\'s done');
  assert.equal(timers().length, 0);
  const last = { kind: 'search', query: 'weather radar Ottawa', where: 'google' };
  assert.equal(again('the same for Montreal', { last })[0], 'google weather radar Montreal');
  assert.equal(again('what about hotels', { last: { ...last, query: 'flights to Lisbon' } })[0], 'google hotels in Lisbon');
  assert.deepEqual(again('what about us', { last: { ...last, query: 'flights to Lisbon' } }), []);
});

test('too early, another hall, no ham, and a no that is about something else', async (t) => {
  const { say, fresh, list, things, store, timers, minutes } = await ready(t);
  const run = async (...all) => { fresh(); let said; for (const x of all) said = await say(x); return said; };
  await run('set an alarm for 5 am', 'that\'s too early, 5:30');
  assert.deepEqual(list.items[0].when.times, [330]); // and not in the evening
  await run('sticky note: rehearsal moved to hall B', 'hall C, sorry');
  assert.equal(store.items.find((w) => w.kind === 'note').data.text, 'Rehearsal moved to hall C');
  await run('add ham to my shopping list', 'no ham, turkey');
  assert.deepEqual(things().map((i) => i.text), ['Turkey']);
  assert.equal(await run('add milk to my shopping list', 'no idea, ask Ana'), 'MODEL');
  assert.deepEqual(things().map((i) => i.text), ['Milk']);
  await run('set a timer for 35 minutes for the roast', 'the roast can have another ten');
  assert.equal(minutes(timers()[0]), 45);
  await run('set a timer for 50 minutes for the lamb', 'add another quarter of an hour to that');
  assert.deepEqual([timers().length, minutes(timers()[0])], [1, 65]);
  await run('set a timer for 10 minutes for the tea', 'I took the tea off already');
  assert.equal(timers().length, 0);
});

test('"delete that" after something else, and another thing with a name, are not about the newest thing', async (t) => {
  const { b, say, fresh } = await ready(t), { memory } = b.parts.memory;
  fresh();
  await say('remember that my dentist is Omar Reyes');
  const n = memory.items.length;
  await say('tell me a joke');
  await say('delete that');
  assert.equal(memory.items.length, n);
  await say('remind me at 5 to call Ana');
  assert.equal(await say('rename this column to Price'), 'MODEL');
});

test('a reminder to look at something again is one, and "the other thing, bread" is bread', async (t) => {
  const { b, say } = await ready(t);
  assert.notEqual(await say('remind me at 5 to look at the letter again'), 'MODEL');
  assert.equal(b.parts.tasks.inside.list.items.filter((x) => /letter again/i.test(x.title)).length, 1);
  await say('add milk to my shopping list');
  assert.equal(await say('and the other thing, bread'), 'Added bread.');
});
