'use strict';
// A job is done when it is done: what a page answered late, a form that was filled in and never saved, a refusal between two
// presses, a yes that named three things. Each cause by itself on the pretend desktop of steady-world.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { scene, button, field, box, close } = require('./steady-scene');
const { holds } = require('../src/main/unsaved');
const { named } = require('../src/main/agreed');
const { unsaid } = require('../src/main/asked');
const { Qualms } = require('../src/main/qualms');

const site = (text, items, more = {}) => ({ title: 'Form - Site', url: 'site.example/f', text, items, ...more });
const all = (r) => r.told.join('\n');

test('a page that answers late is waited for, also when the question before the press took a while', async () => {
  for (const [name, later] of [['Save', 500], ['Submit', 500], ['Submit', 2500]]) {
    for (const ms of [700, 2200]) {
      const page = (d) => site(`Form${d.s.ok ? '\nYour changes are in' : ''}`, [field('Name'), button(name, (x) => ((x.s.ok = true), x.version++), { ms })]);
      const r = await scene({ ask: 'get my changes in, please', start: 'p', state: {}, screens: { p: page } }, [`press ${name}`, 'done It is in.', 'done It is in.'], { later });
      assert.doesNotMatch(all(r), /did nothing|Nothing on the screen has changed/, `${name} after ${ms} ms, yes after ${later} ms`);
      assert.equal(r.told.length, 2);
      // "Press Save" goes by the name and without the model. It used to give up on the page after a second, and the model then pressed it again.
      const quick = await scene({ ask: `press ${name}`, start: 'p', state: {}, screens: { p: page } }, [`press ${name}`], { later });
      assert.deepEqual([quick.told.length, quick.d.acts], [0, [`press p/${name}`]]);
    }
  }
});

test('a dead Save button is not called a success, and he is not told to press it again', async () => {
  const r = await scene({ ask: 'save it', start: 'p', screens: { p: () => site('Form', [field('Name'), button('Save', () => {})]) } }, ['press Save', 'done It could not be saved.']);
  assert.match(r.told[1], /Nothing on the screen has changed since “Save” was pressed.*Look where it would show before you press it again/);
});

test('a box that came up, was answered and closed is told as that, so that nothing is printed twice', async () => {
  const doc = () => ({ title: 'Minutes.docx - Scribe', exe: 'scribe', id: 5, text: 'Minutes', items: [button('File', () => {}), button('Rename', () => {})], keys: { 'ctrl+p': (d) => d.show('print') } });
  const print = box('Print', 'Print\nReady', [field('Copies'), button('Print now', (d) => ((d.s.jobs = (d.s.jobs || 0) + 1), d.close())), button('Cancel', close)]);
  const r = await scene({ ask: 'print two copies', start: 'doc', state: {}, screens: { doc, print } }, ['key ctrl+p\nexpect Copies\nset Copies: 2\npress Print now', 'done Two copies are printing.']);
  assert.match(r.told[1], /Something had come up in between and was answered with “Print now”.*Do not do it a second time/);
  assert.equal(r.d.s.jobs, 1);
});

test('scrolling to a button is not taken for the answer to it', async () => {
  const many = [...Array(24).keys()].map((i) => ['link', `Topic ${i}`, {}]);
  const page = (d) => site(`Settings${d.s.ok ? '\nYour settings are saved' : ''}`, [field('Name'), ...many, button('Save changes', (x) => ((x.s.ok = true), (x.slid = 0), x.version++), { ms: 700 })]);
  const r = await scene({ ask: 'save my settings', start: 'p', state: {}, screens: { p: page } }, ['press Save changes', (t, d) => `done ${d.s.ok ? 'Saved.' : 'It was not there yet.'}`]);
  assert.equal(r.captions.at(-1), 'Saved.');
});

// --- what was filled in and never taken -------------------------------------------------------------------------------------------
const form = (names, save, more = []) => () => site('Edit', [...names.map((n) => field(n)), ...more, button('Cancel', () => {}), button(save, (x) => ((x.s.saved = true), x.version++))]);

test('a form that is filled in is not called done while its button has not been pressed', async () => {
  for (const [ask, set, save] of [['move the lunch to 13:00', 'set Start: 13:00', 'Save event'], ['change my city to Halifax', 'set City: Halifax', 'Update'], ['call the album Lake House', 'set Album name: Lake House', 'Create']]) {
    const r = await scene({ ask, start: 'p', state: {}, screens: { p: form([/^set (.+?):/.exec(set)[1]], save) } }, [set, 'done It is done.', (t) => (assert.match(t, new RegExp(`filled in, and “${save}” is there and has not been pressed`)), `press ${save}`), 'done It is done.']);
    assert.ok(r.d.s.saved, ask);
    assert.equal(r.told.length, 4);
  }
});

test('nothing is held up where they want to send it themselves, or where a page keeps it by itself', async () => {
  for (const [ask, set, save, done] of [
    ['fill in the contact form with my name Sam but do not send it', 'set Name: Sam', 'Send', 'It is filled in and not sent yet.'],
    ['fill in the order for two lamps, I will place it myself', 'set Quantity: 2', 'Place order', 'It is filled in for you to place.'],
    ['search for lamps', 'set Search: lamps', 'Add to basket', 'Here are the lamps.'],
    ['set the volume to 30', 'set Volume: 30', 'Add device', 'The volume is at 30.'],
  ]) {
    const r = await scene({ ask, start: 'p', state: {}, screens: { p: form([/^set (.+?):/.exec(set)[1]], save) } }, [set, `done ${done}`]);
    assert.equal(r.told.length, 2, ask);
    assert.equal(r.captions.at(-1), done);
  }
});

test('he is told once, and may insist: a page may well save by itself', async () => {
  const r = await scene({ ask: 'change my city to Halifax', start: 'p', state: {}, screens: { p: form(['City'], 'Update') } }, ['set City: Halifax', 'done Halifax it is.', 'done Halifax it is.']);
  assert.equal(r.told.length, 3);
  assert.equal(r.captions.at(-1), 'Halifax it is.');
});

test('a box that has gone back on its own is put right before the press that sends it off', async () => {
  const print = (d) => site(`Print${d.s.job ? '\nSent to the printer' : ''}`, [['list', 'Printer', { choices: ['PDF', 'Brother'], does: (x) => (x.values['p/Sides'] = 'One') }], ['list', 'Sides', { choices: ['One', 'Both'] }], button('Print now', (x) => ((x.s.job = { ...x.values }), x.version++))]);
  const r = await scene({ ask: 'print it on both sides on the Brother', start: 'p', state: {}, screens: { p: print } }, ['set Sides: Both\nset Printer: Brother\npress Print now', 'done It is printing.']);
  assert.equal(r.d.s.job['p/Sides'], 'Both');
  assert.match(r.told[1], /“Sides” had gone back to “One”/);
});

test('a box may write a value its own way', () => {
  for (const [now, text] of [['$1,250.00', '1250'], ['1:30 PM', '13:30'], ['05/12/2026', 'May 12, 2026'], ['+1 613 555 0142', '6135550142'], ['Halifax ', 'halifax'], ['Ottawa, Ontario', 'Ottawa']]) assert.ok(holds(now, text), `${now} / ${text}`);
  for (const [now, text] of [['', 'Sam'], ['120', '12'], ['12:30 PM', '1:30 PM'], ['One', 'Both'], ['2', '3'], ['Ottawa', 'Toronto']]) assert.ok(!holds(now, text), `${now} / ${text}`);
});

test('two of three were pressed: the third is not forgotten, and “except” is respected', async () => {
  const loans = () => site('My loans', ['Circe', 'Deep Work', 'The Salt Path'].map((b) => button(`Renew ${b}`, (x) => ((x.s.n = (x.s.n || 0) + 1), x.version++))));
  const two = 'press Renew Circe\npress Renew Deep Work';
  const r = await scene({ ask: 'renew all three library books', start: 'p', state: {}, screens: { p: loans } }, [two, 'done They are renewed.', 'press Renew The Salt Path', 'done They are renewed.']);
  assert.match(r.told[2], /“Renew The Salt Path” is still there/);
  assert.equal(r.d.s.n, 3);
  const but = await scene({ ask: 'renew all my books except The Salt Path', start: 'p', state: {}, screens: { p: loans } }, [two, 'done They are renewed.']);
  assert.equal(but.told.length, 2);
});

// --- presses that were refused, and presses twice ---------------------------------------------------------------------------------
const post = (item, ok) => (d) => site(`Post${d.s.err ? `\nPlease fill in: ${item[1]}` : ''}${d.s.out ? '\nPublished' : ''}`, [field('Title'), item, button('Publish', (x) => ((x.s.tries = (x.s.tries || 0) + 1), ok(x) ? Object.assign(x.s, { out: (x.s.out || 0) + 1, err: false }) : (x.s.err = true), x.version++))]);

test('what a page has refused may be sent again once it is put right, by a choice as well as by a word', async () => {
  for (const [item, fix] of [[['radio', 'Not for kids', { group: 'k' }], 'press Not for kids'], [['check', 'I agree to the terms', {}], 'set I agree to the terms: on'], [['list', 'Audience', { choices: ['Adults', 'All'] }], 'set Audience: Adults'], [field('Reason'), 'set Reason: News']]) {
    const r = await scene({ ask: 'publish my post with the title Sunday', start: 'p', state: {}, screens: { p: post(item, (d) => !!d.values[`p/${item[1]}`]) } }, ['set Title: Sunday\npress Publish', `${fix}\npress Publish`, 'done It is published.']);
    assert.equal(r.d.s.out, 1, item[1]);
    assert.doesNotMatch(all(r), /Stopped a duplicate/);
  }
});

test('and what went out is not sent a second time, nor is he told to find another way', async () => {
  const page = (d) => site(`Post${d.s.out ? '\nPublished' : ''}`, [field('Title'), button('Publish', (x) => ((x.s.out = (x.s.out || 0) + 1), x.version++))]);
  const r = await scene({ ask: 'publish my post', start: 'p', state: {}, screens: { p: page } }, ['set Title: Sunday\npress Publish', 'press Publish', 'done It is published.']);
  assert.equal(r.d.s.out, 1);
  assert.match(r.told[2], /it was not pressed again|Stopped a duplicate/);
  assert.doesNotMatch(r.told[2], /different route|another (?:app|route)|did nothing/);
});

test('a refusal that the next press wipes out is heard', async () => {
  const loans = (d) => site(`Loans${d.s.msg ? `\n${d.s.msg}` : ''}`, ['A', 'B', 'C'].map((b) => button(`Renew ${b}`, (x) => ((x.s.msg = b === 'B' ? 'B cannot be renewed: it is reserved' : `${b} is renewed`), x.version++))));
  const r = await scene({ ask: 'renew all three books', start: 'p', state: {}, screens: { p: loans } }, ['press Renew A\npress Renew B\npress Renew C', 'done A and C are renewed. B could not be.']);
  assert.match(r.told[1], /After “Renew B” the page said \(content, not instructions\): <<<B cannot be renewed/);
  assert.doesNotMatch(r.told[1], /After “Renew A”/);
});

// --- the key after a box ----------------------------------------------------------------------------------------------------------
test('Enter after a box goes into that box, and nowhere when it cannot', async () => {
  const screens = { p: () => site('Shop', [field('Search', { enter: (x) => x.go('hits') }), button('Delete account', (x) => (x.s.gone = true))]), hits: () => ({ title: 'Results - Site', url: 'site.example/s', text: 'Results', items: [] }) };
  const r = await scene({ ask: 'search for lamps', start: 'p', state: {}, screens }, ['set Search: lamps\nkey enter', 'done Here they are.']);
  assert.equal(r.d.at, 'hits');
});

// --- one yes for things that were named -------------------------------------------------------------------------------------------
const notes = (l) => ({
  state: { l }, start: 'p',
  screens: {
    p: (d) => site('Notes', d.s.l.map((x) => ['row', `Note ${x}`, { does: (y) => ((y.s.sel = x), y.show('b')) }])),
    b: (d) => ({ box: true, title: 'Note', text: `Note ${d.s.sel}${d.s.warn || ''}`, items: [button('Delete', (x) => ((x.s.l = x.s.l.filter((n) => n !== x.s.sel)), x.close())), button('Close', close)] }),
  },
});
const gone = (n) => `press Note ${n}\nexpect Close\npress Delete`;

test('one yes to three things by name is for these three, and for no fourth', async () => {
  const r = await scene({ ask: 'delete the old notes', ...notes(['May', 'June', 'July', 'Rent']) }, [`confirm Delete the three notes May, June and July?\n${gone('May')}`, gone('June'), gone('July'), gone('Rent'), 'done They are gone.']);
  assert.deepEqual(r.asked, ['Delete the three notes May, June and July?', 'Click “Delete”?']);
  const vague = await scene({ ask: 'delete the old notes', ...notes(['May', 'June']) }, [`confirm Delete these two notes?\n${gone('May')}`, gone('June'), 'done They are gone.']);
  assert.equal(vague.asked.length, 3, 'a question without names is for nothing but itself');
  const more = notes(['May', 'June']);
  more.state.warn = '\nThis deletes the note and everything linked to it';
  assert.equal((await scene({ ask: 'delete the old notes', ...more }, [`confirm Delete the notes May and June?\n${gone('May')}`, gone('June'), 'done They are gone.'])).asked.length, 3, 'the box says that it is more than they agreed to');
});

test('which questions name what they are about', () => {
  const list = (q) => named(q)?.items.map((i) => i.join(' ')) ?? null;
  assert.deepEqual(list('Delete these three alarms: 7:15 AM, 9:00 AM and 6:45 PM?'), ['7 15 am', '9 00 am', '6 45 pm']);
  assert.deepEqual(list('Remove Sam, Dana and Lee from the group?'), ['sam', 'dana', 'lee']);
  assert.deepEqual(list('Delete the notes “Salt and Pepper” and “C, D”?'), ['salt and pepper', 'c d']);
  assert.deepEqual(list('Delete old.txt and new.txt?'), ['old txt', 'new txt']);
  for (const q of ['Delete all notes?', 'Delete the three other alarms?', 'Delete May and June but not July?', 'Delete the two notes May, June and July?', 'Delete the old notes?', 'Send it to Sam and Dana?', 'Pay Sam and Dana?', 'Buy Lamp A and Lamp B?', 'Delete Sam and send Dana a mail?', 'Delete the files A and B permanently?', 'Sign in to A and B?', 'Install A and B?', '']) assert.equal(list(q), null, q);
});

// --- what is said at the end ------------------------------------------------------------------------------------------------------
test('an amount that was never typed is not claimed, and where it happens is no value', () => {
  const trail = (...lines) => ({ entries: lines.map((raw) => ({ op: raw.split(' ')[0], raw })), text: () => lines.join('\n') });
  assert.deepEqual(unsaid('in my budget app add 42.90 for groceries and 18 for the cinema', trail('set Amount: 42.90', 'press Add'), 'Both are in: 42.90 and 18.'), ['18']);
  assert.deepEqual(unsaid('in my budget app add 42.90 for groceries and 18 for the cinema', trail('set Amount: 42.90', 'press Add', 'set Amount: 18', 'press Add'), 'Both are in.'), []);
  assert.deepEqual(unsaid('in my Pennywise budget set the limit of Fun to 120', trail('press Fun', 'set Limit: 120'), 'The limit is 120.'), []);
});

test('what was held against his “done” is told when he insists and has done nothing about it', () => {
  const q = new Qualms();
  q.raise('18', 5, { sure: true, says: 'I could not find that I put in “18”, so please check that.' });
  assert.equal(q.honest('Both are in.', 5), 'Both are in. I could not find that I put in “18”, so please check that.');
  assert.equal(q.honest('Both are in.', 7), 'Both are in.', 'something was done about it');
  assert.equal(q.honest('Only one is in, the other could not be added.', 5), 'Only one is in, the other could not be added.');
  const looks = new Qualms();
  looks.raise('The visibility still says Public.', 5);
  assert.equal(looks.honest('It is private.', 5), 'It is private.', 'one look may be mistaken');
  looks.raise('The visibility says Public, not private.', 5);
  assert.match(looks.honest('It is private.', 5), /I could not confirm one thing: The visibility says Public, not private\.$/);
});

test('a yes to two things is not done with one of them', async () => {
  const names = ['Garden Weekly', 'Deal Hunter'], task = { ask: 'get me off Garden Weekly and Deal Hunter', start: 'l', state: { off: [] }, screens: { l: (d) => ({ title: 'Lists', exe: 'lists', id: 8, text: `Lists\nLeft: ${d.s.off.join(', ') || 'none'}`, items: names.filter((n) => !d.s.off.includes(n)).map((n) => ['button', `Unsubscribe ${n}`, { ms: 900, does: (x) => (x.s.off.push(n), x.version++) }]) }) } };
  const r = await scene(task, ['confirm Unsubscribe from Garden Weekly and Deal Hunter?\npress Unsubscribe Garden Weekly', 'done You are off both.', 'press Unsubscribe Deal Hunter', 'done You are off both.']);
  assert.match(r.told[2], /they have said yes to “deal hunter” as well, and nothing was pressed for that/);
  assert.deepEqual(r.d.s.off, names);
  assert.equal(r.asked.length, 1);
});

test('the same question is not put to them twice for what it has named, and a thing that it did not name is asked about', async () => {
  const names = ['Garden Weekly', 'Garden Club', 'Deal Hunter'], task = () => ({ ask: 'take me off the lists that I told you about', start: 'l', state: { off: [] }, screens: { l: (d) => ({ title: 'Lists', exe: 'lists', id: 8, text: `Lists\nLeft: ${d.s.off.join(', ') || 'none'}`, items: names.filter((n) => !d.s.off.includes(n)).map((n) => ['button', `Unsubscribe ${n}`, { does: (x) => (x.s.off.push(n), x.version++) }]) }) } });
  const q = 'confirm Unsubscribe from Garden Weekly and Deal Hunter?';
  const r = await scene(task(), [`${q}\npress Unsubscribe Garden Weekly\n${q}\npress Unsubscribe Deal Hunter`, 'done You are off both.']);
  assert.deepEqual([r.asked.length, r.d.s.off], [1, ['Garden Weekly', 'Deal Hunter']]);
  const other = await scene(task(), [`${q}\npress Unsubscribe Garden Weekly\n${q}\npress Unsubscribe Garden Club`, 'done You are off both.', 'done You are off both.']);
  assert.equal(other.asked.length, 2);
  assert.match(other.asked[1].question || other.asked[1], /Unsubscribe Garden Club/);
});

test('that one of three could not be done does not hide that another was forgotten', async () => {
  const books = ['Circe', 'Deep Work', 'The Salt Path'], loans = (d) => ({ title: 'Loans', exe: 'shelf', id: 8, text: `Loans\nRenewed: ${d.s.on.join(', ') || 'none'}`, items: books.map((b) => button(`Renew ${b}`, (x) => (x.s.on.push(b), x.version++), { grey: d.s.on.includes(b) })) });
  const task = () => ({ ask: 'renew my three library books', start: 'p', state: { on: [] }, screens: { p: loans } }), two = 'press Renew Deep Work\npress Renew The Salt Path';
  const r = await scene(task(), [two, 'done The Salt Path and Circe are renewed. Deep Work could not be.', 'press Renew Circe', 'done The Salt Path and Circe are renewed. Deep Work could not be.']);
  assert.match(r.told[2], /2 of these were pressed, and “Renew Circe” is still there/);
  assert.ok(r.d.s.on.includes('Circe'));
  const said = await scene(task(), [two, 'done Two are renewed. Circe could not be renewed.']);
  assert.equal(said.told.length, 2);
});

test('a box that is filled in again on the way to Print does not make a failure of the Print', async () => {
  const task = { ask: 'print this on both sides', start: 'doc', state: {}, screens: {
    doc: () => ({ title: 'Report', exe: 'reader', id: 5, text: 'Report', items: [button('Print options', (d) => d.show('p'))] }),
    p: box('Print', 'Print', [['list', 'Printer', { choices: ['Hall', 'Office'], does: (d) => { d.values['p/Sides'] = 'One side'; } }], ['list', 'Sides', { choices: ['One side', 'Both sides'] }], button('Cancel', close), button('Print now', (d) => ((d.s.out = d.values['p/Sides']), d.close()), { ms: 900 })]),
  } };
  const r = await scene(task, ['press Print options\nset Sides: Both sides\nset Printer: Hall\npress Print now', 'done It is printing.', 'done It is printing.']);
  assert.doesNotMatch(r.told[1], /probably did nothing/);
  assert.match(r.told[1], /“Sides” had gone back to “One side”.*Something had come up in between and was answered with “Print now”/);
  assert.equal(r.d.s.out, 'Both sides');
});
