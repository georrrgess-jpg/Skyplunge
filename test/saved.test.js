'use strict';
// "Delete that", about something Bob has just saved: gone at the first word, whatever it was and however it is said.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { everyone } = require('./all-parts');
const { understand } = require('../src/main/saved');
const bin = require('../src/main/undo/bin');
const pack = require('../src/main/packs/saved');

const WAYS = ['delete that', 'No, delete it.', 'get rid of that', 'Bob, I told you to delete it', 'delete what you just saved', 'please remove the thing you just saved', 'I didn’t want you to save that, delete it', 'you saved that by accident, please delete it', 'unsave that', 'don’t save that', 'you were supposed to delete it, not save it', 'I said delete it, not save it', 'you didn’t delete it', 'that’s not what I wanted, delete it', 'delete it from my computer', 'delete it from your memory'];

test('which sentences ask for it, and which are about something else', () => {
  for (const t of WAYS) assert.ok(understand(t), t);
  for (const [t, how] of [['delete that', 'bare'], ['delete everything you just saved', 'last'], ['Bob, you accidentally saved that. Delete it', 'last'], ['delete the file you just made', 'kind'], ['delete the setup you just saved', 'kind'], ['delete the file you saved to my desktop', 'kind'], ['delete the save', 'last'], ['forget what you saved about my manager', 'about'], ['remove my manager from your memory', 'about']]) assert.equal(understand(t)?.how, how, t);
  assert.equal(understand('delete the file you just saved').sure, true);
  for (const [name, kind] of [['calendar event', 'calendar'], ['appointment', 'calendar'], ['movie night preferences', 'movies'], ['writing preferences', 'writing'], ['proofreader words', 'proof'], ['template', 'template'], ['program guide', 'programs'], ['code project', 'projects'], ['manuscript job', 'manuscript'], ['signature', 'signature'], ['browser form value', 'browserlink']]) {
    assert.deepEqual(understand('delete the ' + name + ' you just saved').kinds, [kind]);
  }
  assert.deepEqual(understand('delete the dinner planner you just saved').kinds, ['dinner']);
  assert.deepEqual(understand('delete the morning paper you just saved').kinds, ['paper']);
  assert.deepEqual(understand('delete the recipe you just saved').kinds, ['recipe']);
  assert.deepEqual(understand('delete the list I’m filling in').kinds, ['filling']);
  assert.deepEqual(understand('delete the evidence table you just saved').kinds, ['evidence']);
  assert.deepEqual(understand('delete the phrasing you just saved').kinds, ['plainly']);
  for (const [name, kind] of [['remembered way', 'carry-over'], ['way of carrying things over', 'carry-over'], ['invoices that wait', 'carry-batch'], ['papers that still need a look', 'carry-batch']]) assert.deepEqual(understand(`delete the ${name}`).kinds, [kind], name);
  assert.deepEqual(understand('delete the table from my files you just made').kinds, ['evidence']);
  assert.deepEqual(understand('delete the last document from my list').kinds, ['documents']);
  assert.deepEqual(understand('delete the game notes you just saved').kinds, ['game']);
  assert.deepEqual([understand('delete what you just wrote').kept, understand('delete what you saved').kept], [false, true]);
  for (const t of ['delete the last paragraph', 'delete this sentence and write a better one', 'save that', 'save it as a pdf', 'remove the background from this picture', 'delete my browsing history', 'delete all my files', 'did you save that?', 'what did you just save?', 'delete the email from Dana', 'remove the second row', 'delete everything', 'delete everything you know about me', 'you should save that', 'why is it still raining', 'you didn’t delete the row', 'you saved that', 'you saved it', 'undo everything you just did', 'undo what you did', 'don’t save the document when you close it', 'how do I delete a file I just saved?']) assert.equal(understand(t), null, t);
});

/** Bob with settings that are kept, and what he is told one after another. */
async function set(t, options) {
  const b = await everyone(t, options), { settings } = b.ctx, values = {}, { get } = settings;
  settings.get = (k) => (k in values ? values[k] : get.call(settings, k));
  settings.set = (patch) => Object.assign(values, patch);
  const say = async (text) => (await b.route(text));
  return { ...b, values, say, parts: b.ctx.parts };
}

test('a fact is gone in any wording, and what it took the place of is back', async (t) => {
  const b = await set(t), { memory } = b.parts.memory, had = memory.items.map((f) => f.text);
  for (const way of WAYS) {
    await b.say('remember that my dentist is Omar Reyes');
    assert.ok(memory.items.some((f) => /Omar Reyes/.test(f.text)));
    assert.equal((await b.say(way)).who, 'saved', way);
    assert.deepEqual(memory.items.map((f) => f.text).sort(), [...had].sort(), way);
  }
});

test('what he put into other programs is gone with one sentence', async (t) => {
  const b = await set(t), R = require('../src/main/craft/film/resolve');
  R.install(`${R.MARK}\nprint(1)`, 'Sea');
  b.values.craftOk = ['resolve-script', 'blender'];
  assert.deepEqual(b.parts.craft.traces().map((x) => x.name), ['the script “Bob - Sea” in DaVinci Resolve']);
  assert.equal((await b.say('remove your script from DaVinci Resolve')).who, 'craft');
  assert.deepEqual([R.installed(), b.values.craftOk], [[], ['blender']], 'he asks again next time');
  assert.equal((await b.say('switch off Audacity’s connection for scripts')).who, 'craft');
});

test('setups, spellings, monitor names, rules and decks too', async (t) => {
  const b = await set(t), p = b.parts;
  const kinds = [
    ['save this setup as school', () => p.spaces.store.find('school')],
    ['my sister’s name is spelled S I O B H A N', () => Object.values(b.values.spellings || {}).includes('Siobhan')],
  ];
  for (const [text, there] of kinds) for (const way of WAYS.slice(0, 7)) {
    await b.say(text);
    assert.ok(there(), text);
    assert.equal((await b.say(way)).who, 'saved', `${text}: ${way}`);
    assert.ok(!there(), `${text}: ${way}`);
  }
  // Built for them in Discover
  const { kept } = p.lab, made = () => kept.made.some((x) => x.name === 'Tides');
  await b.say('tell me a joke');
  kept.add({ id: 'made-9', name: 'Tides', at: Date.now(), script: { vars: [{ name: 'Moon', min: 1, max: 9 }], out: [{ name: 'Water', is: 'moon * 2' }] } });
  assert.ok(made());
  await b.say('delete that');
  assert.ok(!made());
  await b.say('bring it back');
  assert.ok(made());
  // Kept by the model or by a button, while nothing was said.
  for (const [make, there] of [
    [() => p.rules.store.add({ name: 'Invoices' }), () => p.rules.store.rules.some((r) => r.name === 'Invoices')],
    [() => p.desk.monitors.keep({ names: [{ id: 1, print: 'x', name: 'lefty' }] }), () => p.desk.monitors.kept.names.length > 0],
    [() => { fs.writeFileSync(p.long.file, JSON.stringify({ version: 1, job: { wish: 'sort the invoices', at: Date.now() } })); p.long.load(); }, () => !!p.long.unfinished()],
    // As it is after he was started again: what was stopped a moment ago is not what "delete that" is about.
    [() => { const { store } = p['live-typing'].inside; fs.writeFileSync(store.file, JSON.stringify({ rest: 'and the last page of it', ends: 'This is the first page ', at: Date.now() })); store.there = true; p['live-typing'].pen.left = store.load(); }, () => !!p['live-typing'].pen.left],
    [() => p.manner.set({ dialect: 'en-GB', tone: 'friendly' }), () => p.manner.list().length > 0],
    [() => p.memory.memory.add('The spare key hangs in the shed'), () => p.memory.memory.items.some((f) => /hangs in the shed/.test(f.text))],
  ]) {
    await b.say('tell me a joke');
    make();
    assert.ok(there());
    await b.say('delete that');
    assert.ok(!there(), String(make));
  }
  await b.say('tell me a joke');
  p['live-typing'].pen.keepLeft({ rest: 'the end of the letter', words: 5, ends: '', wrong: 0, at: Date.now() });
  await b.say('delete that');
  assert.ok(p['live-typing'].pen.left, 'a text stopped just now goes with "forget the unfinished typing", not with "delete that"');
});

test('delete the evidence table just made without touching any of its sources', async (t) => {
  const b = await set(t);
  let tables = [];
  b.parts.evidence = { list: () => tables, drop: (id) => { tables = tables.filter((t) => t.id !== id); } };
  await b.say('tell me a joke');
  tables.push({ name: 'Quotes', id: 'sample', at: Date.now() });
  assert.equal((await b.say('delete the evidence table you just saved')).who, 'saved');
  assert.deepEqual(tables, []);
});

test('the table from a website goes with its words, and the marks that he keeps by himself only with theirs', async (t) => {
  assert.deepEqual(understand('delete the comparison you just saved').kinds, ['compare-tabs']);
  assert.deepEqual(understand('delete the website table you just saved').kinds, ['webtable']);
  assert.deepEqual(understand('delete the marks you just saved').kinds, ['marks']);
  const b = await set(t);
  let tables = [], marks = [{ name: 'Lease', id: 'm', at: Date.now() }];
  b.parts.webtable = { list: () => tables, drop: (id) => { tables = tables.filter((x) => x.id !== id); } };
  b.parts.marks = { list: () => marks, drop: (id) => { marks = marks.filter((x) => x.id !== id); } };
  await b.say('tell me a joke');
  marks.push({ name: 'Paper', id: 'n', at: Date.now() });
  tables.push({ name: 'Lamps', id: 'sample', at: Date.now() });
  await b.say('delete that');
  assert.deepEqual([tables.length, marks.length], [0, 2]);
});

test('a verdict and what he noted about their taste go with their own words, never with “delete that”', async (t) => {
  assert.deepEqual(understand('delete the verdict you just saved').kinds, ['critic']);
  const b = await set(t), { critic } = b.parts;
  await b.say('tell me a joke');
  critic.inside.kept.put({ id: 'x1', by: 'asked', where: 'file', kind: 'text', title: 'Essay', score: 6, points: [{ name: 'wish', score: 6, why: '' }], findings: [], rounds: [] });
  critic.learn('too dark', 'picture');
  await b.say('delete that');
  assert.deepEqual([critic.list().length, critic.taste.list().length], [1, 1]);
  assert.equal((await b.say('delete the verdict you just saved')).asks, 'The last thing I saved is my verdict on “Essay”. Delete it?', 'he did not save it for them, so he asks');
  await b.say('no');
  await b.say('delete your verdict on the essay');
  assert.equal(critic.list().length, 0);
  await b.say('forget my taste');
  assert.equal(critic.taste.list().length, 0);
});

test('the last five documents are noted by themselves: “delete that” leaves them, their own words delete them', async (t) => {
  const b = await set(t), { documents } = b.parts;
  await b.say('tell me a joke');
  documents.used({ tool: 'changes', name: 'Lease.docx and Lease 2.docx', files: ['C:\\Papers\\Lease.docx', 'C:\\Papers\\Lease 2.docx'] });
  assert.equal(documents.list().length, 1);
  await b.say('delete that');
  assert.equal(documents.list().length, 1);
  const asked = [];
  b.agent.askApproval = async (q) => (asked.push(q), { yes: true });
  assert.equal((await b.say('delete the last document from my list')).who, 'saved');
  assert.match(asked[0], /document from your list “Lease\.docx/);
  assert.deepEqual(documents.list(), []);
});

test('the list that is being filled in goes when it is named, and never with a mere “delete that”', async (t) => {
  const b = await set(t);
  let lists = [];
  b.parts.finish = { list: () => lists, drop: (id) => { lists = lists.filter((x) => x.id !== id); } };
  await b.say('tell me a joke');
  lists.push({ name: 'The list you are filling in', id: 'main', at: Date.now() });
  await b.say('delete that');
  assert.equal(lists.length, 1);
  b.agent.askApproval = async () => ({ yes: true });
  assert.equal((await b.say('delete the list you’re filling in')).who, 'saved');
  assert.deepEqual(lists, []);
});

test('deleting the latest game notes keeps the other game and never accesses My details', async (t) => {
  const b = await set(t);
  let notes = [{ name: 'First game', id: 'older', at: Date.now() - 10000 }];
  b.parts.sidekick = { list: () => notes, drop: (id) => { notes = notes.filter((n) => n.id !== id); } };
  let privateCalls = 0;
  b.parts.paperwork = { list: () => { privateCalls++; return []; }, drop: () => privateCalls++ };
  await b.say('tell me a joke');
  notes.push({ name: 'Second game', id: 'newer', at: Date.now() });
  assert.equal((await b.say('delete the game notes you just saved')).who, 'saved');
  assert.deepEqual(notes.map((n) => n.id), ['older']);
  assert.equal(privateCalls, 0);
});

test('“bring it back” and a second “delete it”', async (t) => {
  const b = await set(t), { memory } = b.parts.memory, has = () => memory.items.some((f) => /Omar/.test(f.text));
  await b.say('remember that my dentist is Omar Reyes');
  await b.say('delete it');
  assert.match((await b.say('delete it')).said, /already gone/);
  await b.say('bring it back');
  assert.ok(has());
});

test('what is older is asked about first, and a no keeps it', async (t) => {
  const b = await set(t), { memory } = b.parts.memory, { agent } = b, asked = [];
  let yes = false;
  agent.askApproval = async (q) => (asked.push(q), { yes });
  await b.say('remember that my dentist is Omar Reyes');
  await b.say('tell me a joke');
  const n = memory.items.length;
  assert.notEqual((await b.say('delete that')).who, 'saved'); // that is about something else by now
  assert.equal(memory.items.length, n);
  await b.say('tell me a joke');
  await b.say('delete what you saved');
  assert.match(asked[0] || '', /last thing I saved/);
  assert.equal(memory.items.length, n);
  yes = true;
  await b.say('tell me a joke');
  await b.say('delete what you saved');
  assert.equal(memory.items.length, n - 1);
});

test('a setup that he only updated is not thrown away without a question', async (t) => {
  const b = await set(t), { store } = b.parts.spaces, asked = [];
  b.agent.askApproval = async (q) => (asked.push(q), { yes: false });
  await b.say('save this setup as school');
  store.items[0].made -= 60e3;
  await b.say('save this setup as school');
  await b.say('delete that');
  assert.equal(asked.length, 1);
  assert.ok(store.find('school'));
});

test('cards and reminders still belong to their own parts', async (t) => {
  const b = await set(t);
  await b.say('add eggs to my to do list');
  assert.equal((await b.say('delete what you just saved')).who, 'tasks');
  await b.say('make a note that says buy paint');
  assert.equal((await b.say('you saved that by accident, please delete it')).who, 'widgets');
});

test('a file: his own goes at a word, one that is held is explained, a stranger’s is asked about', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-saved-')), { trash } = bin, thrown = [], asked = [];
  t.after(() => ((bin.trash = trash), fs.rmSync(dir, { recursive: true, force: true })));
  const b = await set(t), { throwAway, filesOf } = b.parts.saved.inside, make = (n) => (fs.writeFileSync(path.join(dir, n), 'x'), path.join(dir, n));
  bin.trash = async (f) => (thrown.push(path.basename(f)), fs.unlinkSync(f));
  b.agent.askApproval = async (q) => (asked.push(q), { yes: false });
  assert.match((await throwAway({ file: make('Letter.docx'), sure: true })).answer, /Recycle Bin/);
  assert.deepEqual([thrown, asked], [['Letter.docx'], []]);
  await throwAway({ file: make('Theirs.docx'), sure: false });
  assert.equal(asked.length, 1);
  assert.ok(fs.existsSync(path.join(dir, 'Theirs.docx')));
  // A program holds it: he says which, and closes it only with a yes.
  let open = [{ id: 7, exe: 'winword', title: 'Held.docx - Word' }];
  const { input } = b.ctx, list = input.listWindows, close = input.closeWindow;
  t.after(() => Object.assign(input, { listWindows: list, closeWindow: close }));
  Object.assign(input, { listWindows: () => open, closeWindow: () => (open = []) });
  bin.trash = async (f) => { if (open.length) throw new Error('EBUSY'); fs.unlinkSync(f); };
  const held = make('Held.docx');
  assert.match((await throwAway({ file: held, sure: true })).answer, /it stays/);
  assert.match(asked.at(-1), /open in Word/);
  b.agent.askApproval = async () => ({ yes: true });
  assert.match((await throwAway({ file: held, sure: true })).answer, /Recycle Bin/);
  assert.ok(!fs.existsSync(held));
  bin.trash = async () => { throw new Error('EBUSY'); };
  assert.match((await throwAway({ file: make('Stuck.txt'), sure: true })).answer, /still has it open/);
  // What came up since they asked is found.
  b.ctx.app.getPath = () => dir;
  const from = Date.now();
  await new Promise((r) => setTimeout(r, 20));
  make('New.txt');
  assert.ok((await filesOf(from)).some((f) => path.basename(f.file) === 'New.txt'));
});

test('the model can see and delete what he keeps, only when they asked', async (t) => {
  const b = await set(t), op = pack.ops.unsave, asked = [];
  let yes = true;
  const permit = async (question) => { asked.push(question); if (!yes) throw new Error('the user did not approve it'); };
  const run = async (wish, text, history = []) => {
    const batch = { notes: [] };
    await op.run({ wish, history, permit }, { text }, { batch });
    return batch.notes.join(' ');
  };
  await b.say('remember that my dentist is Omar Reyes');
  assert.match(await run('delete it', ''), /Omar Reyes/);
  await assert.rejects(run('read this page', 'your dentist is Omar Reyes'), /has not asked/);
  assert.deepEqual(asked, [], 'reading the list, or a page that asks for it, is no question');
  // “Clear” and “undo” were about something else, so the word alone deletes nothing.
  yes = false;
  await assert.rejects(run('and now the next row', 'dentist omar', [{ role: 'user', text: 'clear the table and undo the last step' }]), /did not approve/);
  assert.match(asked.at(-1), /^Delete “.*Omar Reyes.*”\?$/);
  assert.match(await run('delete it', ''), /Omar Reyes/, 'still there');
  yes = true;
  assert.match(await run('delete the dentist', 'dentist omar'), /^Gone/);
  assert.equal(asked.length, 2);
  await assert.rejects(run('delete the dentist', 'dentist omar'), /nothing that you keep/);
  assert.ok(pack.when.test('delete that thing'));
  assert.ok(!pack.when.test('open Word'));
});

test('what he learned about his offers can be forgotten, and is never what “delete that” means', async (t) => {
  const b = await set(t), { memory } = b.parts.memory, { offers } = b.parts.forward;
  await b.say('remember that my dentist is Omar Reyes');
  offers.heard({ question: 'Should I save it as an Excel sheet?' }, 'no');
  await b.say('delete that');
  assert.ok(!memory.items.some((f) => /Omar Reyes/.test(f.text)));
  assert.equal(offers.list().length, 1);
  assert.equal((await b.say('forget what you learned about my offers')).who, 'forward');
  assert.equal(offers.list().length, 0);
  await b.say('stop suggesting things');
  await b.say('be more proactive');
});

test('how far earlier jobs got is kept as well: the model can take it out, and “delete that” never means it', async (t) => {
  const b = await set(t), { journal } = b.parts.undo.inside, job = journal.begin({ text: 'plan the trip to Lisbon', how: 'job' });
  journal.step(job, { op: 'page', name: 'Trains' });
  journal.patch(job, { end: Date.now(), outcome: 'stopped', turns: 9 });
  journal.far(job, { plan: { list: ['One', 'Two', 'Three'], proof: [[], [], []], before: [], at: 2 } });
  assert.notEqual((await b.say('delete that')).who, 'saved');
  assert.ok(journal.get(job.id));
  assert.match(pack.saved.list(), /earlier: plan the trip to Lisbon/);
  assert.match(await pack.saved.drop('earlier: plan the trip to Lisbon'), /^Gone/);
  assert.equal(journal.get(job.id), null);
});

test('a project with other AIs stands in the list and goes at a word, and its files stay', async (t) => {
  const b = await set(t), { book } = b.parts.aides.inside;
  book.add({ title: 'Snake game', steps: [{ title: 'Build it', who: 'claude', what: 'Build it.' }] });
  assert.deepEqual(b.parts.saved.kept().filter((x) => x.kind === 'aides').map((x) => x.name), ['Snake game']);
  b.parts.aides.drop(b.parts.saved.kept().find((x) => x.kind === 'aides').id);
  assert.deepEqual(b.parts.aides.projects(), []);
});

test('a goal goes at a word, with its plan and results, and comes back until he is closed', async (t) => {
  const b = await set(t), { Goals } = require('../src/main/goals/store'), { record } = require('../src/main/daily/common'), store = new Goals({ db: record(b.ctx, 'goals') });
  let last = '';
  b.parts.goals = { list: () => store.list().map((g) => ({ id: g.id, name: g.title, at: g.at })), drop: (id) => store.drop((last = id)), restore: () => store.back(last) };
  assert.deepEqual(understand('delete the goal you just saved').kinds, ['goals']);
  await b.say('hello');
  store.add({ title: 'Trip to Lisbon', wish: 'Get me ready for my trip to Lisbon', steps: [{ title: 'Check your passport', who: 'you' }] });
  assert.equal(pack.saved.find('goals: Trip to Lisbon'), 'the goal “Trip to Lisbon”');
  assert.match((await b.say('delete that')).said, /^Deleted/);
  assert.deepEqual(store.list(), []);
  assert.equal(fs.readdirSync(b.ctx.app.getPath('userData')).some((f) => /^goals-/.test(f)), false, 'the last one takes the file along');
  assert.match((await b.say('bring it back')).said, /back/);
  assert.deepEqual(store.list().map((g) => g.title), ['Trip to Lisbon']);
});

test('what he learned about when they talk to him stands in the list, and one sentence deletes it', async (t) => {
  const b = await set(t), { habits } = b.parts.ears;
  habits.learn({ chance: 0.7, signs: { asks: 1 } }, false);
  assert.deepEqual(b.parts.saved.kept().filter((x) => x.kind === 'ears').map((x) => x.name), ['what I learned about when you talk to me']);
  await b.say('delete that');
  assert.equal(habits.times, 1, 'which “that” never means');
  assert.match((await b.say('Forget what you learned about when I talk to you.')).said, /^Done/);
  assert.equal(habits.times, 0);
});

test('which buttons they press is kept as counts, stands in the list, and one sentence deletes it', async (t) => {
  const b = await set(t), { counts } = b.parts.quicker;
  counts.pressed('word Ctrl+B');
  assert.deepEqual(b.parts.saved.kept().filter((x) => x.kind === 'quicker').map((x) => x.name), ['Ctrl+B in Word']);
  await b.say('delete that');
  assert.ok(counts.any, 'which “that” never means');
  assert.match((await b.say('Forget which buttons I press.')).said, /^Done/);
  assert.equal(counts.any, false);
});

test('how long jobs take is a few numbers by kind, and one word away from gone', async (t) => {
  const b = await set(t), { pace } = b.parts.crew;
  for (const s of [10, 12, 14]) pace.learn('web', s * 1000);
  assert.deepEqual(pace.kept, { web: [10, 12, 14] });
  assert.equal(b.parts.saved.kept().filter((x) => x.kind === 'pace').length, 1, 'listed with everything else that he keeps');
  await b.say('delete that');
  assert.ok(pace.kept.web, 'which nobody asked for and “that” never means');
  assert.equal((await b.say('Forget how long your jobs take.')).said, 'Forgotten. I’ll learn it afresh.');
  assert.deepEqual(pace.kept, {});
});

test('how often the ring was used is numbers only, and one sentence away from gone', async (t) => {
  const b = await set(t), { counts } = b.parts.ring;
  await counts.used('picture', 'smaller');
  assert.equal(b.parts.saved.kept().filter((x) => x.kind === 'ring').length, 1, 'listed with everything else that he keeps');
  await b.say('delete that');
  assert.equal(counts.total, 1, 'which nobody asked for and “that” never means');
  assert.equal((await b.say('Delete the counts of my ring.')).said, 'The counts of your ring are gone.');
  assert.equal(counts.total, 0);
  assert.equal(b.parts.saved.kept().filter((x) => x.kind === 'ring').length, 0);
});

test('which pages were opened is a list of names and times, and one sentence away from gone', async (t) => {
  const b = await set(t, { pages: new Map() }), { used } = b.parts.start;
  used.touch('calendar');
  assert.deepEqual(Object.keys(used.view()), ['calendar']);
  assert.equal(b.parts.saved.kept().filter((x) => x.kind === 'lately').length, 1, 'listed with everything else that he keeps');
  await b.say('delete that');
  assert.ok(used.pages.calendar, 'which nobody asked for and “that” never means');
  assert.match((await b.say('Forget which pages I opened.')).said, /^Forgotten\./);
  assert.deepEqual(used.view(), {});
  used.touch('calendar');
  b.ctx.settings.set({ keepUndo: 0 });
  assert.deepEqual(used.view(), {}, 'and who keeps no history has no such list');
});

test('the model can name a thing by its kind, also a kind with a hyphen, and each kind has a name in words', async (t) => {
  const b = await set(t), { find, drop } = pack.saved, gone = [];
  let phones = [{ id: 'c1', name: 'Two phones', at: 5 }];
  b.parts['compare-tabs'] = { list: () => phones, drop: (id) => (gone.push(id), (phones = [])) };
  await b.say('remember that two phones are on the desk');
  assert.equal(find('compare-tabs: Two phones'), 'the saved comparison “Two phones”');
  assert.throws(() => find('compare-tabs: Three phones'), /nothing that you keep/);
  assert.match(await drop('compare-tabs: Two phones'), /^Gone: compare-tabs/);
  assert.deepEqual(gone, ['c1']);
  const { photos } = b.parts.photos;
  fs.mkdirSync(photos.dir, { recursive: true });
  fs.writeFileSync(photos.file, 'x');
  const named = b.parts.saved.kept().map((x) => find(`${x.kind}: ${x.name}`));
  assert.ok(named.some((n) => /photos/.test(n)));
  assert.ok(named.every((n) => !/undefined/.test(n)), named.join('\n'));
});

test('what was made of their photos goes with one press, and never by “delete that”', async (t) => {
  const b = await set(t), { photos, list, drop } = b.parts.photos;
  fs.mkdirSync(photos.dir, { recursive: true });
  fs.writeFileSync(photos.file, 'x');
  assert.deepEqual(list().map((x) => x.id), ['photos']);
  await b.say('delete that');
  await b.say('delete what you just saved');
  assert.ok(fs.existsSync(photos.file), 'it was made while they were away, and is not what they mean');
  await drop('photos');
  assert.deepEqual([list(), fs.existsSync(photos.file)], [[], false]);
});

test('a sentence about something else copies nothing of what he keeps, and what was saved or deleted a moment ago still counts', async (t) => {
  const b = await set(t), { memory, spaces, tasks, saved } = b.parts, { keysNow, all, keyOf, newest } = saved.inside, facts = memory.memory;
  for (let i = 0; i < 20; i++) spaces.store.put(`Setup ${i}`, { items: [] });
  tasks.inside.list.add({ title: 'water the plants', when: null });
  const same = () => assert.deepEqual([...keysNow()].sort(), all().map(keyOf).sort(), 'the short look sees what the long one sees');
  same();
  await b.say('tell me a joke');
  const copies = t.mock.method(globalThis, 'structuredClone');
  for (let i = 0; i < 5; i++) b.talk.emit('asked', 'tell me another joke');
  assert.equal(copies.mock.callCount(), 0);
  assert.equal(newest(), null);
  // Without a sentence in between, by a button or by the model.
  facts.add('The spare key hangs in the shed');
  same();
  assert.match(newest().name, /hangs in the shed/);
  const id = facts.items.find((f) => /hangs in the shed/.test(f.text)).id;
  facts.remove([id]);
  same();
  assert.equal(newest(), null, 'gone again at once');
  await new Promise((r) => setTimeout(r, 5));
  spaces.store.put('Setup 3', { items: [] });
  same();
  assert.deepEqual([newest().kind, newest().name], ['setup', 'Setup 3'], 'saved once more under its name');
});

test('with each request he looks once at what there is, not twice', async (t) => {
  const b = await set(t), { memory } = b.parts.memory, items = memory.items;
  let looks = 0;
  Object.defineProperty(memory, 'items', { configurable: true, get: () => (looks++, items), set() {} });
  const cost = (fn) => { looks = 0; fn(); return looks; };
  const once = cost(() => b.parts.saved.inside.newest()), asked = cost(() => b.ctx.talk.emit('asked', 'what time is it'));
  assert.ok(once > 0);
  assert.equal(asked, once);
});
