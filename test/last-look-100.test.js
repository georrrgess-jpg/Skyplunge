'use strict';
// What a “done” used to hide: a last page that nobody confirmed, a box whose “Cancel” kept the booking, “Later” to a restart, a
// code that was made up, a text that the box had cut, one page of three, the row that was to stay. Each on the pretend desktop of
// steady-world.js, with the slip that a model makes there; and beside it what must go through without a word.
const test = require('node:test');
const assert = require('node:assert/strict');
const { scene, button, field, box, close } = require('./steady-scene');
const { holds } = require('../src/main/unsaved');
const { undone, calledIt } = require('../src/main/long/truth');
const { tell } = require('../src/main/stakes');
const { wishes } = require('../src/main/asked');
const { spares } = require('../src/main/steps/beside');
const { madeUp } = require('../src/main/steps/made-up');
const { unread } = require('../src/main/steps/pages');
const { tooMany } = require('../src/main/steps/copies');
const { marks } = require('../src/main/crew/at-hand');
const { written } = require('../src/main/steps/date-form');

const site = (text, items, more = {}) => ({ title: 'Form - Site', url: 'site.example/f', text, items, ...more });
const all = (r) => r.told.join('\n'), value = (d, name) => d.values[Object.keys(d.values).find((k) => k.endsWith(`/${name}`))];
const row = (n, more) => ['row', n, { x: 500, ...more }], beside = (n, does, more) => ['button', n, { x: 1000, does, ...more }];

test('the page after “Continue” is waited for, and its “Confirm change” is not forgotten', async () => {
  const screens = { o: (d) => site(`Order\nPickup: ${d.s.day}`, [button('Change pickup', (x) => x.go('c'))]), c: () => site('Choose a day', [field('Day'), button('Continue', (x) => x.go('k'))]), k: () => site('Check your change', [button('Confirm change', (x) => ((x.s.day = 'Thursday'), x.go('o'))), button('Back', (x) => x.go('c'))]) };
  const first = 'press Change pickup\nset Day: Thursday\npress Continue\n', said = 'done Your pickup is on Thursday now.';
  const r = await scene({ ask: 'move my pickup to Thursday', start: 'o', state: { day: 'Tuesday' }, screens }, [first + said, said, said]);
  assert.match(all(r), /“Confirm change” is there and has not been pressed/);
  assert.match(r.captions.at(-1), /But “Confirm change” is there and has not been pressed/);
  const right = await scene({ ask: 'move my pickup to Thursday', start: 'o', state: { day: 'Tuesday' }, screens }, [`${first}press Confirm change\nexpect Pickup: Thursday\n${said}`, said]);
  assert.deepEqual([right.d.s.day, right.told.length, right.captions.at(-1)], ['Thursday', 1, said.slice(5)]);
});

test('“Cancel” in a box that asks about cancelling only shuts it', async () => {
  const mine = (d) => site(`Your bookings\n${d.s.rows.join('\n')}`, [button('Cancel Tuesday', (x) => x.show('q'))]);
  const q = box('Site', 'Cancel this booking?', [button('Cancel booking', (d) => ((d.s.rows = []), d.close())), button('Cancel', close)]), ask = 'cancel the booking on Tuesday', said = 'done The booking on Tuesday is cancelled.';
  const wrong = await scene({ ask, start: 'm', state: { rows: ['Tuesday'] }, screens: { m: mine, q } }, [`press Cancel Tuesday\nexpect Cancel this booking\npress Cancel\n${said}`, said]);
  assert.match(all(wrong), /“Cancel this booking\?” was answered with “Cancel”, so it was not done/);
  assert.match(wrong.captions.at(-1), /But .*answered with “Cancel”/);
  // Where no other button says yes, “Cancel” is that yes.
  const only = box('Site', 'Cancel this booking?', [button('Cancel', (d) => ((d.s.rows = []), d.close())), button('Keep it', close)]);
  const right = await scene({ ask, start: 'm', state: { rows: ['Tuesday'] }, screens: { m: mine, q: only } }, [`press Cancel Tuesday\nexpect Cancel this booking\npress Cancel\n${said}`, said]);
  assert.doesNotMatch(all(right), /answered with/);
});

test('a restart that was put off is told, and one that was made is not', async () => {
  const screens = { s: (d) => ({ title: 'Settings', exe: 'trackroom', id: 4, text: `Output: ${d.s.out}`, items: [button('Use USB', (x) => x.show('r'))] }), r: box('TrackRoom', 'TrackRoom must restart to use the new device.', [button('Restart now', (d) => ((d.s.out = 'USB'), d.close())), button('Later', close)]) };
  const first = 'press Use USB\nexpect must restart\n', said = 'done TrackRoom is on USB now.', world = { ask: 'switch it over to USB', start: 's', state: { out: 'Speakers' }, screens };
  const r = await scene(world, [`${first}press Later\n${said}`, said]);
  assert.match(all(r), /was answered with “Later”, so it is not in force yet/);
  assert.match(r.captions.at(-1), /it counts only after a restart/);
  const now = await scene(world, [`${first}press Restart now\n${said}`, said]);
  assert.equal(now.captions.at(-1), said.slice(5));
  const open = await scene(world, [`${first}press Later\ndone It is set to USB, which starts after the next restart.`, said]);
  assert.match(open.captions.at(-1), /after the next restart\.$/);
});

test('an export that still runs is not called exported', async () => {
  const r = await scene({ ask: 'export the film', start: 'e', state: {}, screens: { e: (d) => ({ title: 'Cutroom', exe: 'cutroom', id: 4, text: d.s.on ? 'Exporting... 10 %' : 'Timeline', items: [button('Export', (x) => ((x.s.on = true), x.version++))] }) } }, ['press Export\ndone The film is exported.', 'done The film is exported.']);
  assert.match(all(r), /the window still says “Exporting/);
  assert.match(r.captions.at(-1), /But the window still says/);
});

test('what the page wants is told also when he only says “sent” once more', async () => {
  const r = await scene({ ask: 'send the complaint form as it is', start: 'f', state: {}, screens: { f: (d) => site(`Your complaint${d.s.miss ? '\nPlease choose a line' : ''}`, [field('Line'), button('Submit', (x) => ((x.s.miss = true), x.version++))]) } }, ['press Submit\ndone The complaint is sent.', 'done The complaint is sent.']);
  assert.match(r.captions.at(-1), /But .*“Please choose a line”/);
});

test('a code is never made up', async () => {
  assert.equal(madeUp('Code', '123456', { said: 'log me in', read: 'a 6-digit code was sent to your phone' }), true);
  for (const [name, text, said, read] of [['Code', '123456', 'it is 123 456', ''], ['Code', '4172', 'it says four one seven two', ''], ['Code', '990012', 'log me in', '<<<Your code is 990-012>>>'], ['Post code', '90210', 'x', ''], ['PIN', '1234', 'make up a PIN for it', ''], ['Discount code', '202620', '', ''], ['Quantity', '123456', '', '']]) assert.equal(madeUp(name, text, { said, read }), false, `${name} ${text} ${said}`);
  const r = await scene({ ask: 'log me in at the library', start: 'l', state: {}, screens: { l: (d) => site('We have sent a 6-digit code to your phone', [field('Code'), button('Verify', () => (d.s.in = true))]) } }, ['set Code: 123456\npress Verify\ndone You are logged in.', 'ask They have sent a code to your phone. What does it say?']);
  assert.match(all(r), /“Code” was not filled in/);
  assert.equal(r.d.s.in, undefined);
});

test('a text that the box has cut is not ready to send', async () => {
  const long = `${'I would like to work here because of the sea. '.repeat(8)}I can start on 14 August.`;
  const page = (d) => { const k = Object.keys(d.values).find((x) => x.endsWith('/Why')); if (k && String(d.values[k]).length > 200) d.values[k] = String(d.values[k]).slice(0, 200); return site('Application', [field('Why'), ['check', 'Privacy', {}]]); };
  const r = await scene({ ask: 'put my cover text in, I will send it myself', start: 'p', state: {}, screens: { p: page } }, [`set Why: ${long}\ndone Your application is ready to send.`, 'done Your application is ready to send.']);
  assert.match(all(r), /“Why” has taken only the first \d+ of \d+ letters/);
  assert.match(r.captions.at(-1), /has taken only the first/);
  const whole = await scene({ ask: 'put my cover text in, I will send it myself', start: 'p', state: {}, screens: { p: () => site('Application', [field('Why')]) } }, [`set Why: ${long}\ndone Your application is ready to send.`, 'done x']);
  assert.equal(whole.told.length, 1);
});

test('3.5 that has become 35 is not the same amount', () => {
  for (const [now, text, same] of [['35', '3.5', false], ['1250', '12.50', false], ['3,50', '3.5', true], ['3,50', '3,5', true], ['€ 21.50', '21.50', true], ['1,200.00', '1200', true], ['1.200', '1200', true], ['12', '12.0', true], ['13:30', '1:30 PM', true], ['120', '12', false]]) assert.equal(holds(now, text), same, `${text} -> ${now}`);
});

test('a day written with a word goes in the way the box wants it', async () => {
  const at = { name: 'Start date', x: 500, y: 300, w: 240, h: 30 }, grey = (name, x, y) => [{ name, x, y, w: 100, h: 24 }];
  assert.equal(written(at, '4 March 2027', grey('MM/DD/YYYY', 720, 300)), '03/04/2027');
  assert.equal(written(at, '4 March 2027', grey('DD.MM.YYYY', 430, 330)), '04.03.2027');
  assert.equal(written({ ...at, name: 'Geburtstag (TT.MM.JJJJ)' }, '4. März 2027'), '04.03.2027');
  // The hint of another box, figures that may be meant as they are, and a sentence with a day in it.
  for (const [text, around] of [['4 March 2027', grey('MM/DD/YYYY', 720, 500)], ['03/04/2027', grey('MM/DD/YYYY', 720, 300)], ['Meet on 4 March 2027', grey('MM/DD/YYYY', 720, 300)], ['4 March 2027', []]]) assert.equal(written(at, text, around), '', text);
  const r = await scene({ ask: 'the start is on 4 March 2027', start: 'p', state: {}, screens: { p: () => site('Form', [field('Start date (MM/DD/YYYY)')]) } }, ['set Start date: 4 March 2027\ndone It is in.', 'done It is in.']);
  assert.deepEqual([Object.values(r.d.values), r.captions.at(-1)], [['03/04/2027'], 'It is in.']);
});

test('the one that is to stay is not pressed', async () => {
  const ask = 'archive the mails from Tom, but not the one with the tickets';
  const inbox = (d) => site('Inbox', d.s.in.flatMap((n, i) => [row(n, { y: 200 + i * 60 }), beside('Archive', (x) => ((x.s.in = x.s.in.filter((m) => m !== n)), x.version++), { y: 200 + i * 60 })]));
  const r = await scene({ ask, start: 'i', state: { in: ['Tom: Holiday photos', 'Tom: Your tickets for Friday', 'Tom: Garage'] }, screens: { i: inbox } }, ['press Archive in Tom: Holiday photos\npress Archive in Tom: Your tickets\npress Archive in Tom: Garage\ndone The mails from Tom are archived.', 'done The mails from Tom are archived.', 'done The mails from Tom are archived.']);
  assert.ok(r.d.s.in.includes('Tom: Your tickets for Friday'));
  assert.match(all(r), /that looks like the one that is to stay/);
  // And what the reply did not get to after that is no secret either.
  assert.match(all(r), /you were stopped on the way, and “press Archive in Tom: Garage” was never done/);
  assert.match(r.captions.at(-1), /But I had to stop on the way/);
  for (const [name, wish] of [['Archive in Tom: Holiday photos', ask], ['Delete Note May', 'delete the notes May and June'], ['Send', 'write to Ben but not to Ann'], ['Delete draft 1', 'delete the drafts, not now but tonight'], ['Archive in Tom: Your tickets', 'archive the tickets, not the photos']]) assert.equal(spares(name, wish), '', `${name}: ${wish}`);
});

test('one page of three is no answer about all of them', async () => {
  const q = 'how many of these orders are still unpaid?', page = '<<<Orders\nPage 1 of 3\n101 unpaid>>>';
  assert.match(unread(q, 'Two are unpaid.', page), /read 1 of 3 pages/);
  for (const [wish, words, read] of [[q, 'Six.', `${page}\nPage 2 of 3\nPage 3 of 3`], [q, 'Two on the first page.', page], ['how many are unpaid on this page?', 'Two.', page], ['print all of it', 'It is printing.', page], [q, 'Two.', 'Orders'], [q, 'Two.', 'Page 1 of 400']]) assert.equal(unread(wish, words, read), '', wish + words);
  const r = await scene({ ask: q, start: 'p', state: {}, screens: { p: () => site('Orders\nPage 1 of 3\nOrder 101 unpaid\nOrder 102 paid\nOrder 103 unpaid', [button('Next page', () => {})]) } }, ['read', 'done Two of them are unpaid.', 'done Two of them are unpaid.']);
  assert.match(r.captions.at(-1), /But I have read only 1 of 3 pages/);
});

test('what a page shows while it is still loading is not taken for all of it', async () => {
  const page = (d) => site(d.s.came ? 'Tomorrow\nThe Paper Lighthouse 17:15' : 'Tomorrow\nNo showings', [button('Tomorrow', () => {})]), world = { ask: 'what is on tomorrow on this page?', start: 'p', state: {}, screens: { p: page } };
  const r = await scene(world, ['read', 'until 17:15\nread', 'done The Paper Lighthouse at 17:15.'], { at: { 0: (d) => (d.loading = { name: 'p' }), 6000: (d) => ((d.s.came = true), (d.loading = null), d.version++) } });
  assert.match(r.told[1], /still loading, so this may not be all of it/);
  assert.doesNotMatch(r.told[2], /still loading/);
  assert.match(r.told[2], /17:15/);
  const calm = await scene(world, ['read', 'done Nothing.']);
  assert.doesNotMatch(calm.told[1], /still loading/);
});

test('two copies from the last time are noticed before they are printed', async () => {
  const items = [{ name: 'Copies', value: '2' }];
  assert.deepEqual(['print just this page, one time', 'print it twice', 'print two of it', 'print one for each of us'].map((w) => tooMany(items, w)), [2, 0, 0, 0]);
  assert.equal(tooMany([{ name: 'Copies', value: '1' }], 'print it'), 0);
  const world = { ask: 'print just this page, one time', start: 'p', state: {}, screens: { p: () => ({ title: 'form.pdf - Reader', exe: 'reader', id: 5, text: 'Page 3', items: [button('Print options', (x) => ((x.values['b/Copies'] = '2'), x.show('b')))] }), b: box('Print', 'Printer ready', [field('Copies'), button('Cancel', close), button('Print', (d) => ((d.s.jobs = [...(d.s.jobs || []), value(d, 'Copies')]), d.close()), { ms: 900 })]) } };
  const r = await scene(world, ['press Print options\nexpect Copies\npress Print\ndone It is printing.', 'set Copies: 1\npress Print\ndone It is printing.', 'done It is printing.']);
  assert.match(all(r), /“Print” was not pressed: the box is set to 2 copies/);
  assert.deepEqual(r.d.s.jobs, ['1']);
  // The box takes a moment to go, which is no question that waits for an answer.
  assert.doesNotMatch(all(r), /a box is still open/);
});

test('the same page is not printed a second time because nothing shows that the first went out', async () => {
  const world = (ask) => ({ ask, start: 'p', state: {}, screens: { p: () => ({ title: 'form.pdf - Reader', exe: 'reader', id: 5, text: 'Page 3', items: [button('Print options', (x) => ((x.values['b/Copies'] = '1'), x.show('b')))] }),
    b: (d) => ({ over: 'p', title: 'Print', exe: 'reader', id: 5, text: 'Copies', items: [field('Copies'), button('Print', (x) => ((x.s.jobs ||= []).push(x.values['b/Copies']), x.show('p')))] }) } });
  const one = 'press Print options\nexpect Copies\npress Print\n', said = 'done It is printing.';
  const r = await scene(world('print this page'), [`${one}look`, `${one}${said}`, said, said]);
  assert.match(all(r), /“Print” was not pressed: just this was printed once already/);
  assert.deepEqual(r.d.s.jobs, ['1']);
  const two = await scene(world('print this page twice'), [`${one}look`, `${one}${said}`, said, said]);
  assert.deepEqual(two.d.s.jobs, ['1', '1']);
  const other = await scene(world('print this page'), [`${one}look`, `press Print options\nexpect Copies\nset Copies: 2\npress Print\n${said}`, `press Print\n${said}`, said]);
  assert.doesNotMatch(all(other), /printed once already/, 'other settings are another print');
});

test('not one of his tries has worked, and he says that it is gone', async () => {
  const said = 'done The drafts are gone.', list = () => site('Drafts', [1, 2, 3].flatMap((n) => [row(`Draft ${n}`, { y: 200 + n * 60 }), beside('Delete', (d) => (d.s.gone = n), { y: 200 + n * 60 })]));
  const r = await scene({ ask: 'clear out the garage drafts', start: 'l', state: {}, screens: { l: list } }, ['press Delete\nlook', 'press Delete\nlook', `press Delete\n${said}`, said, said, said]);
  assert.match(all(r), /nothing that you tried in this job has worked/);
  assert.match(r.captions.at(-1), /But nothing that I tried seemed to work/);
});

test('small things: logged out, what a question is about, a word that is no message, a circle on what is there', () => {
  assert.deepEqual(undone('You are logged out.', 'press Account menu'), ['signed out']);
  assert.equal(calledIt('You are logged out.', 'signed out'), 'logged out');
  assert.deepEqual(undone('You are logged out.', 'press Account menu\npress Log out'), []);
  assert.equal(tell('Click “Delete”?', { label: 'Delete', words: 'Photos\nDelete this photo from all your devices?' }), 'Click “Delete”? It says: “Delete this photo from all your devices?”');
  assert.equal(tell('Click “Delete”?', { label: 'Delete', words: 'Note Rent' }), 'Click “Delete”?');
  assert.ok(!wishes("book three hours for Linde, today, text is 'site visit'. Yesterday it went wrong").some((p) => /^text is/.test(p)));
  assert.ok(wishes('open the list and text Ana that I am late').some((p) => /^text Ana/.test(p)));
  for (const s of ['Draw a red circle around Day ticket', 'I want to show my mum. Draw an arrow next to the exit', 'draw a line under the title']) assert.ok(marks(s), s);
  for (const s of ['Draw a poster with a red circle around the date', 'make a logo with a ring around the letter A', 'draw a square', 'make a box for the cat']) assert.ok(!marks(s), s);
});
