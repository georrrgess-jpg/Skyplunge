'use strict';
// Rewind: what is kept and what never is, the times that people say, and finding it again.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store, dayOf, lasted } = require('../src/main/rewind/store');
const { Watcher } = require('../src/main/rewind/watcher');
const { past } = require('../src/main/rewind/times');
const { understand, rewindSkill } = require('../src/main/rewind/skill');
const { find, wordsOf } = require('../src/main/rewind/find');

const NOW = new Date(2026, 11, 23, 15, 0).getTime(); // a Wednesday
const MIN = 60e3, H = 3600e3, D = 24 * H;
const flip = (b) => Buffer.from(b.map((x) => x ^ 0x5a));
const safe = { isEncryptionAvailable: () => true, encryptString: (s) => flip(Buffer.from(s)), decryptString: (b) => flip(b).toString() };
const store = (t, more = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-rewind-'));
  const s = new Store({ dir, safe, now: () => NOW, ...more });
  t.after(() => (s.close(), fs.rmSync(dir, { recursive: true, force: true })));
  return s;
};
const page = (title, url, text = '') => ({ kind: 'page', app: 'Chrome', title, url, text });
const filled = (t) => {
  const s = store(t);
  s.add(page('Heat pump costs in 2026 | Energy Guide', 'https://energyguide.org/heat-pumps', 'What a heat pump costs to install and to run.'), NOW - D - 2 * H, NOW - D - 1.5 * H);
  s.add(page('Wool socks, three pairs', 'https://sockshop.com/wool', 'Merino socks for winter'), NOW - D + H, NOW - D + H + 5 * MIN);
  s.add(page('Reddit - Dive into anything', 'https://reddit.com/', 'cats'), NOW - 5 * D, NOW - 5 * D + 3 * H);
  s.add({ kind: 'file', app: 'Excel', title: 'budget.xlsx - Excel', file: 'C:\\Docs\\budget.xlsx', text: 'rent 900' }, NOW - 2 * D, NOW - 2 * D + H);
  return s;
};
const best = (s, text) => {
  const w = understand(text, NOW);
  return find(s, { ...w, from: w.from ?? 0, to: w.to ?? Infinity })[0]?.e.title.split(/[ -]/)[0];
};

test('the times that people say', () => {
  const at = (text) => { const p = past(text, NOW); return p && [new Date(p.from), new Date(p.to)].map((d) => `${dayOf(d.getTime()).slice(8)} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`).join(' to '); };
  assert.equal(at('the site yesterday'), '22 0:00 to 23 0:00');
  assert.equal(at('yesterday afternoon'), '22 12:00 to 22 18:00');
  assert.equal(at('yesterday at 3'), '22 14:20 to 22 15:40');
  assert.equal(at('yesterday around 9:30 am'), '22 8:50 to 22 10:10');
  assert.equal(at('last night'), '22 18:00 to 23 4:00');
  assert.equal(at('on monday'), '21 0:00 to 22 0:00');
  assert.equal(at('last wednesday'), '16 0:00 to 17 0:00');
  assert.equal(at('last week'), '14 0:00 to 21 0:00');
  assert.equal(at('two days ago'), '21 0:00 to 22 0:00');
  assert.equal(at('this morning'), '23 5:00 to 23 12:00');
  assert.equal(at('at 5 pm'), '22 16:20 to 22 17:40', 'five has not been yet today');
  assert.equal(at('between 4 and 6'), '22 16:00 to 22 18:00', 'nobody means what is still to come');
  assert.equal(at('on the 31st'), '31 0:00 to 01 0:00', 'the last month that had one');
  assert.equal(past('the page from february 29', NOW).from, new Date(2024, 1, 29).getTime());
  assert.equal(past('on november 31', NOW), null);
  assert.equal(at('about cats'), null);
  const p = past('an hour ago', NOW);
  assert.ok(p.from < NOW - H && p.to > NOW - H && p.to < NOW);
});

test('which sentences are about it, and which are not', () => {
  const act = (text) => understand(text, NOW)?.act;
  for (const s of ['What was that site I had open yesterday?', 'what was the website I was on last night', 'What was I looking at yesterday at 3?', 'Find that article about heat pumps I was reading last week', 'open the recipe I saw on Monday', 'What’s the name of that shop I visited yesterday?', 'Bob, which document did I have open this morning?', 'what did I have open an hour ago', 'rewind to yesterday afternoon', 'what was that video about whales I watched']) assert.equal(act(s), 'find', s);
  assert.equal(act('When did I last open the budget?'), 'last');
  assert.equal(act('turn on Rewind'), 'on');
  assert.equal(act('switch rewind off'), 'off');
  assert.equal(understand('pause rewind for two hours', NOW).ms, 2 * H);
  assert.equal(act('forget the last hour'), 'forget');
  assert.equal(act('delete yesterday from my rewind'), 'forget');
  for (const s of ['what was the score yesterday', 'open YouTube', 'what is the weather', 'find a good article about heat pumps', 'delete everything', 'forget yesterday', 'rewind the song', 'what was the capital of Prussia', 'open the file I sent to Ana', 'remind me what I had for lunch', 'show me how to split my screen', 'what was he doing yesterday', 'read my emails from yesterday']) assert.equal(act(s), undefined, s);
});

test('it is found by a time, by a topic in other words, and by its kind', (t) => {
  const s = filled(t);
  assert.equal(best(s, 'what was that site I had open yesterday'), 'Heat', 'the one that was open longest');
  assert.equal(best(s, 'what was that site about socks I had open yesterday'), 'Wool');
  assert.equal(best(s, 'find that page about what heat pumps cost I was reading'), 'Heat');
  assert.equal(best(s, 'which document did I have open on monday'), 'budget.xlsx');
  assert.equal(best(s, 'what was that site about dragons I had open yesterday'), undefined);
  assert.deepEqual(wordsOf('that website about heat pumps'), ['heat', 'pump']);
});

test('it is kept encrypted by the day, joined, and let go when it is old or they say so', async (t) => {
  const s = filled(t);
  s.add(page('Heat pump costs', 'https://energyguide.org/heat-pumps'), NOW - D - 1.5 * H + 10e3, NOW - D - H);
  const e = s.within(NOW - D - 2 * H, NOW - D - H)[0];
  assert.equal(e.spans.length, 1, 'a short break is none');
  assert.equal(lasted(e), H);
  s.add(page('Late', 'https://late.org/'), new Date(2026, 11, 22, 23, 50).getTime(), new Date(2026, 11, 23, 0, 10).getTime());
  assert.ok(s.day('2026-12-22').some((x) => x.title === 'Late') && s.day('2026-12-23').some((x) => x.title === 'Late'), 'past midnight');
  s.save();
  assert.ok(!fs.readFileSync(s.file('2026-12-22')).includes('energyguide'), 'nobody can read it from the disk');
  const again = new Store({ dir: s.dir, safe, days: () => 7, now: () => NOW });
  assert.equal(again.day('2026-12-22').length, 3);
  assert.equal(await again.forget({ from: NOW - D - 90 * MIN, to: NOW - D }), 1);
  assert.equal(lasted(again.within(NOW - D - 2 * H, NOW - D - 1.6 * H)[0]), 30 * MIN - 0, 'only the part of that time');
  await again.forget({ host: 'sockshop.com' });
  assert.ok(!again.day('2026-12-22').some((x) => /socks/.test(x.title)));
  again.days = () => 3;
  again.prune();
  assert.ok(!again.list().includes(dayOf(NOW - 5 * D)) && again.list().includes(dayOf(NOW - 2 * D)));
  again.clear();
  assert.deepEqual(fs.readdirSync(s.dir), []);
  s.held.clear();
  s.changed.clear();
});

/** Ninety days with a page of each day, one that is on all of them, and an encryption that takes its time. */
const long = (t, ms = 2) => {
  const s = store(t, { days: () => 90 }), at = (d) => new Date(2026, 11, 23 - d, 12).getTime();
  for (let d = 0; d < 90; d++) s.add(page(`Page ${d}`, `https://one.org/${d}`), at(d), at(d) + MIN), s.add(page('Always', 'https://always.org/'), at(d) + H, at(d) + H + MIN);
  s.save();
  const slow = (fn) => (x) => { for (const end = performance.now() + ms; performance.now() < end;); return fn(x); };
  const fresh = () => {
    const x = new Store({ dir: s.dir, safe: { ...safe, encryptString: slow(safe.encryptString), decryptString: slow(safe.decryptString) }, days: () => 90, now: () => NOW });
    t.after(() => clearTimeout(x.letting));
    return x;
  };
  return { s, fresh, at };
};
/** How often something else had its turn meanwhile. */
async function turns(work) {
  let n = 0, going = true;
  const tick = () => { n++; if (going) setImmediate(tick); };
  setImmediate(tick);
  const got = await work;
  going = false;
  return [got, n];
}

test('ninety days: Bob goes on answering while one entry is looked up or a website is forgotten', async (t) => {
  const { s, fresh } = long(t), old = s.day(s.list().at(-1))[0];
  const [found, during] = await turns(fresh().get(old.id));
  assert.equal(found.title, 'Page 89');
  assert.ok(during >= 5, `${during} turns while it was looked up`);
  const [n, meanwhile] = await turns(fresh().forget({ host: 'always.org' }));
  assert.equal(n, 90);
  assert.ok(meanwhile >= 5, `${meanwhile} turns while it was forgotten`);
  assert.ok(!fresh().within().some((e) => e.title === 'Always') && fresh().within().length === 90);
});

test('to forget one entry touches only its day, and a day that can’t be read stays and costs the others nothing', async (t) => {
  const { s, fresh } = long(t, 0), days = s.list(), bad = days[4], was = new Map();
  fs.writeFileSync(s.file(bad), 'damaged');
  for (const d of days) was.set(d, fs.readFileSync(s.file(d), 'latin1'));
  const x = fresh(), { id } = x.day(days[40])[0];
  assert.equal(await x.forget({ id }), 1);
  const now = fresh();
  assert.deepEqual(days.filter((d) => !fs.existsSync(s.file(d)) || fs.readFileSync(s.file(d), 'latin1') !== was.get(d)), [days[40]]);
  assert.equal(now.within().length, 177);
  await now.forget({ from: new Date(`${bad}T00:00`).getTime(), to: new Date(`${bad}T23:59:59.999`).getTime() });
  assert.ok(!fs.existsSync(s.file(bad)), 'that whole day was asked to go');
});

test('“delete everything” in the middle of forgetting wins, what is noted meanwhile stays, and quitting finishes the forgetting', async (t) => {
  const { fresh, at } = long(t), a = fresh(), going = a.forget({ host: 'always.org' });
  await new Promise(setImmediate);
  a.clear();
  await going;
  a.save();
  assert.deepEqual(fs.readdirSync(a.dir), []);
  const { fresh: again } = long(t), b = again(), work = b.forget({ host: 'always.org' });
  await new Promise(setImmediate);
  b.add(page('New', 'https://new.org/'), at(0) + 2 * H, at(0) + 2 * H + MIN);
  b.close();
  const left = again().within().map((e) => e.title);
  assert.ok(left.includes('New') && !left.includes('Always') && left.length === 91, `${left.length} are left`);
  await work;
});

/** A desktop with one window in front and a browser whose history can be looked up. */
function desk(t, more = {}) {
  const w = { now: NOW, window: null, bar: null, text: '', history: new Map(), visits: new Map(), read: 1, idle: 0, skip: '', asked: 0 };
  const s = store(t, { now: () => w.now });
  const watcher = new Watcher({
    store: s, now: () => w.now, idle: () => w.idle, skip: () => w.skip, filesOf: () => ['h'],
    input: { listWindows: () => (w.window ? [{ ...w.window, front: true }, ...(w.behind || [])] : []), windowInfo: () => ({ y: 0, scale: 1 }) },
    uia: { address: async () => (w.asked++, w.bar), text: async () => w.text },
    lookUp: async ({ urls }) => ({ found: new Map(), seen: new Map(urls.filter((u) => w.history.has(u)).map((u) => [u, w.history.get(u)])), visits: new Map(urls.filter((u) => w.history.has(u)).map((u) => [u, w.visits.get(u)])), read: w.read }),
    ...more,
  });
  const stay = async (ms) => { for (const end = w.now + ms; w.now < end; w.now += 3000) await watcher.look(); };
  const show = (exe, title, address = '', { hidden = false, text = '', id = title, visited = true } = {}) => {
    if (visited) w.visits.set(address, w.now); // the browser writes down when a page was opened
    Object.assign(w, { window: { id, exe, title }, bar: { address, hidden }, text });
  };
  const kept = () => s.within().map((e) => e.title);
  return { w, s, watcher, stay, show, kept };
}

test('a page is kept once the history of the browser has it, with its words and without secrets', async (t) => {
  const d = desk(t);
  d.show('chrome', '(2) Heat pumps - Google Chrome', 'energyguide.org/heat?session_token=abc', { text: 'Costs. My password: hunter22 is here' });
  await d.stay(20e3);
  assert.deepEqual(d.kept(), [], 'not proven yet');
  d.w.history.set('energyguide.org/heat?session_token=abc', 'https://energyguide.org/heat?session_token=abc');
  d.w.now += 20e3;
  await d.watcher.prove();
  const [e] = d.s.within();
  assert.equal(e.title, 'Heat pumps');
  assert.equal(e.url, 'https://energyguide.org/heat', 'without its key');
  assert.ok(/Costs/.test(e.text) && !/hunter22/.test(e.text), e.text);
  assert.ok(lasted(e) >= 15e3);
});

test('what is private never gets in', async (t) => {
  const d = desk(t);
  const visit = async (exe, title, address, o) => { d.show(exe, title, address, o); if (address && !o?.quiet) d.w.history.set(address, `https://${address}`); await d.stay(15e3); };
  await visit('chrome', 'Secret - Google Chrome', 'secret.org/a', { hidden: true });
  await visit('msedge', 'Gifts - [InPrivate] - Microsoft Edge', 'gifts.org/a');
  await visit('chrome', 'Quiet - Google Chrome', 'quiet.org/a', { quiet: true }); // a private window that does not say so
  await visit('chrome', 'My account - Google Chrome', 'chase.com/accounts');
  await visit('bitwarden', 'Vault', '');
  await visit('waterfox', 'Unknown - Mozilla Firefox', 'unknown.org/a'); // whose history nobody knows the place of
  d.w.skip = 'Slack, https://www.reddit.com/';
  await visit('slack', 'general - Slack', '');
  await visit('chrome', 'Cats - Google Chrome', 'old.reddit.com/r/cats');
  d.w.now += 60e3;
  await d.watcher.prove();
  await d.watcher.prove();
  assert.deepEqual(d.kept(), []);
  assert.equal(d.watcher.pending.length, 0, 'and nothing of it waits');
});

test('a private window that does not say so stays out, also with a page that the history has from another day', async (t) => {
  const d = desk(t), page = (n) => [`Cats ${n} - Google Chrome`, `cats.org/${n}`];
  for (const n of [1, 2, 3, 4]) d.w.history.set(`cats.org/${n}`, `https://cats.org/${n}`), d.w.visits.set(`cats.org/${n}`, NOW - D);
  // An ordinary window proves itself by the page that was just opened in it.
  d.show('chrome', ...page(1), { id: 1, text: 'one' });
  await d.stay(15e3);
  d.w.now += 20e3;
  await d.watcher.prove();
  assert.deepEqual(d.kept(), ['Cats 1']);
  const before = d.w.asked;
  await d.stay(30e3);
  assert.ok(d.w.asked - before <= 2, 'it is not asked again with every look');
  // The very same page in a private window whose sign nobody understands.
  d.w.behind = [{ id: 1, exe: 'chrome', title: page(1)[0] }];
  d.show('chrome', 'Cats 1 – privat? - Google Chrome', 'cats.org/1', { id: 2, visited: false, text: 'nobody may know' });
  await d.stay(15e3);
  d.show('chrome', ...page(2), { id: 2, visited: false });
  await d.stay(15e3);
  d.w.now += 20e3;
  for (let i = 0; i < 4; i++) await d.watcher.prove();
  assert.deepEqual(d.kept(), ['Cats 1']);
  assert.ok(!JSON.stringify(d.s.within()).includes('nobody may know'));
  // Once it does say so, or is closed, nothing of it waits any more.
  assert.ok(d.watcher.pending.length > 0);
  d.show('chrome', ...page(3), { id: 2, visited: false, hidden: true });
  await d.stay(15e3);
  assert.equal(d.watcher.pending.length, 0);
  d.show('chrome', ...page(4), { id: 3, visited: false });
  await d.stay(15e3);
  d.show('notepad', 'plan.txt - Notepad', '', { text: 'milk' });
  await d.stay(3000);
  d.w.now += 20e3;
  await d.watcher.prove();
  assert.equal(d.watcher.pending.length, 0);
  assert.ok(!d.kept().includes('Cats 4'));
});

test('a tab that was open before counts as soon as another page is opened in the same window', async (t) => {
  const d = desk(t);
  d.w.history.set('mail.org/', 'https://mail.org/').set('news.org/a', 'https://news.org/a');
  d.show('msedge', 'Inbox - Personal - Microsoft Edge', 'mail.org/', { id: 1 });
  d.w.visits.set('mail.org/', NOW - 5 * H);
  await d.stay(15e3);
  d.w.now += 20e3;
  for (let i = 0; i < 3; i++) await d.watcher.prove();
  assert.deepEqual([d.kept(), d.watcher.pending.length], [[], 1]);
  d.show('msedge', 'News - Personal - Microsoft Edge', 'news.org/a', { id: 1 });
  await d.stay(15e3);
  d.w.now += 20e3;
  await d.watcher.prove();
  assert.equal(d.kept().length, 2);
});

test('the browser that does not answer whether it is private is left out, and what was forgotten has to be proven again', async (t) => {
  const d = desk(t);
  d.w.history.set('cats.org/1', 'https://cats.org/1');
  d.show('chrome', 'Cats - Google Chrome', 'cats.org/1', { id: 1 });
  d.w.bar = { address: 'cats.org/1' };
  await d.stay(15e3);
  assert.equal(d.watcher.pending.length, 0);
  d.show('chrome', 'More cats - Google Chrome', 'cats.org/1', { id: 1 });
  await d.stay(15e3);
  d.w.now += 20e3;
  await d.watcher.prove();
  assert.deepEqual([d.kept(), d.watcher.proven.size], [['More cats'], 1]);
  d.watcher.forget({ host: 'cats.org' });
  assert.equal(d.watcher.proven.size, 0);
});

test('nothing is kept of what is flicked past, while they are away or while it is paused', async (t) => {
  const d = desk(t);
  d.show('notepad', 'plan.txt - Notepad', '', { text: 'milk' });
  await d.stay(3000);
  d.show('winword', 'Letter.docx - Word');
  d.w.idle = 300;
  await d.stay(30e3);
  d.w.idle = 0;
  d.watcher.pause(MIN);
  await d.stay(50e3);
  assert.deepEqual(d.kept(), []);
  d.w.now += 20e3;
  await d.stay(12e3);
  assert.deepEqual(d.kept(), ['Letter.docx - Word']);
});

test('asked and answered: the right one, then "not that one", then "open it"', async (t) => {
  const s = filled(t), opened = [], set = [];
  let on = true;
  const skill = rewindSkill({ store: s, watcher: { prove: async () => {}, pause() {}, forget() {} }, on: () => on, prefer: (p) => set.push(p), page() {}, open: async (e) => opened.push(e.title), now: () => NOW });
  const ask = async (text, about) => (await skill.match(text, about)?.run()) || null;
  const got = await ask('What was that site I had open yesterday?');
  assert.match(got.answer, /1\. Heat pump costs[^]*2\. Wool socks/);
  assert.match((await ask('the second one')).answer, /Wool socks/);
  assert.deepEqual(opened, ['Wool socks, three pairs']);
  assert.match((await ask('what was that page about heat pumps I had open yesterday')).answer, /“Heat pump costs in 2026 \| Energy Guide” on energyguide\.org, yesterday at 1:00 PM\. Shall I open it\?/);
  await ask('yes please');
  assert.equal(opened.at(-1), 'Heat pump costs in 2026 | Energy Guide');
  assert.match((await ask('When did I last open the budget?')).answer, /on Monday at 4:00 PM: “budget/);
  for (const s of ['When did I last see my mom?', 'when did I last have a haircut']) assert.equal(await ask(s), null, `${s}: not about the screen, so the others may answer it`);
  assert.match((await ask('When did I last see the budget?')).answer, /on Monday at 4:00 PM: “budget/);
  assert.match((await ask('what was that site about heat pumps I had open on monday')).answer, /^Not on Monday, but there was “Heat/);
  assert.equal(skill.match('open Chrome'), null);
  assert.equal(skill.match('what was that site I had open yesterday', { running: true }), null, 'the job in hand comes first');
  const during = { running: true, beside: () => true };
  assert.match((await ask('what was that page about heat pumps I had open yesterday', during)).answer, /Energy Guide.*yesterday at 1:00 PM\.$/, 'beside a job he says what it was, and offers nothing that would take the screen');
  s.clear();
  on = false;
  assert.match((await ask('what was that site I had open yesterday')).answer, /Rewind is off/);
  await ask('turn on rewind');
  assert.deepEqual(set, [{ rewind: true }]);
});

test('beside all the other parts it takes its own sentences and no others', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t);
  for (const s of ['what was that site I had open yesterday', 'what was I looking at last night', 'forget the last hour from rewind']) assert.equal((await b.route(s)).who, 'rewind', s);
});

test('the sign of a program comes from its own file, is asked for once, and is nothing where that file is another one', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t), { signOf } = b.ctx.parts.rewind, asked = [];
  const { input, app } = b.ctx, was = [input.listWindows, input.programOf, app.getFileIcon];
  t.after(() => ([input.listWindows, input.programOf, app.getFileIcon] = was));
  input.listWindows = () => [{ id: 1, exe: 'slack', title: 'Standup' }, { id: 2, exe: 'whatsapp', title: 'WhatsApp' }];
  input.programOf = (id) => ({ path: id === 1 ? 'C:\\Apps\\Slack.exe' : 'C:\\Windows\\System32\\ApplicationFrameHost.exe' });
  app.getFileIcon = async (file) => (asked.push(file), { isEmpty: () => false, toDataURL: () => 'data:image/png;base64,AAAA' });
  assert.equal(await signOf('Slack'), 'data:image/png;base64,AAAA');
  input.listWindows = () => [];
  assert.equal(await signOf('Slack'), 'data:image/png;base64,AAAA', 'also when it no longer runs');
  assert.equal(await signOf('WhatsApp'), '');
  assert.deepEqual(asked, ['C:\\Apps\\Slack.exe']);
});
