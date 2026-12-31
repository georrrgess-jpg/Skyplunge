'use strict';
// Jobs behind the user's work: that they take no more steps than they need, that what they claim is true, and that what
// they bring is made ready to be looked at.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Desk } = require('./pretend-windows');
const { bob, until } = require('./crew-rig');
const planner = require('../src/main/crew/plan');
const { lacking, miscounted } = require('../src/main/crew/check');
const { outcome, gist, best, lift, apart } = require('../src/main/crew/outcome');
const { Hand } = require('../src/main/crew/hand');

const BUTTON = 50000, BOX = 50002, FIELD = 50004;
const talkOf = (body) => body.input.map((m) => m.content.map((c) => c.text || '').join('')).join('\n');
const signal = new AbortController().signal;
const orders = () => new Desk([
  { title: 'My essay - Word', exe: 'winword', front: true, items: [] },
  { title: 'First order', items: [{ type: FIELD, name: 'Name', value: '' }, { type: FIELD, name: 'Town', value: '' }, { type: BOX, name: 'Express', on: false }, { type: BUTTON, name: 'Keep' }] },
]);
const handOn = (desk, replies, more = {}) => {
  const bodies = [];
  return { bodies, hand: new Hand({ desk, id: 'a', ask: async (b) => (bodies.push(b), replies.shift()), ...more }) };
};

test('a wish whose parts are plainly apart is split without the model, any other is not', () => {
  assert.deepEqual(planner.simple('rename my screenshots by date, find the cheapest flight to Oslo and write a poem about rain').map((j) => j.kind), ['pc', 'web', 'think']);
  assert.equal(planner.simple('find milk, bread and pears online and sort my documents')[0].text, 'Find milk, bread and pears online');
  for (const text of ['find a hotel and write to Sam which one it is', 'look up the news and write a summary', 'open the budget sheet and add a row', 'find a hotel in Rome and book the hotel online', 'find three hotels in Rome, put them in a sheet, and tidy my downloads', 'sort my downloads']) assert.deepEqual(planner.simple(text), [], text);
  const [web] = planner.parse('1 web | Hotels | Find three hotels in Rome | search hotels rome under 150\n2 pc after 1 | Sheet | Make a sheet');
  assert.equal(web.opening, 'search hotels rome under 150');
  assert.equal(web.text, 'Find three hotels in Rome');
});

test('a form that the job names is filled in with one single reply', async () => {
  const desk = orders();
  desk.onPress = (id, it) => { const w = desk.of(id), x = w.items.find((i) => i.name === it.name); if ('on' in x) x.on = !x.on; if (it.name === 'Keep') w.notes = ['The order was kept']; };
  const { hand, bodies } = handOn(desk, ['fill 1 Ada\nfill 2 London\nchoose 3 on\nclick 4\nwait was kept\ndone The first order is kept.']);
  const looks = [], { outline } = desk;
  desk.outline = async (id) => (looks.push(id), outline.call(desk, id));
  const out = await hand.run('Fill in the first order for Ada in London, express', signal);
  assert.equal(out.spoken, 'The first order is kept.');
  assert.equal(bodies.length, 1);
  assert.match(talkOf(bodies[0]), /\[1 field\] Name/);
  assert.deepEqual(out.filled.map((f) => [f.name, f.value]), [['Name', 'Ada'], ['Town', 'London'], ['Express', 'Yes']]);
  assert.ok(looks.length <= 5, `${looks.length} looks`);
});

test('but nothing is told that has not been seen to work', async () => {
  const desk = orders();
  // The words were there before, so they prove nothing.
  desk.of(2).notes = ['Keep your order here'];
  let { hand, bodies } = handOn(desk, ['click 4\nwait order\ndone It is kept.', 'done It is kept.']);
  await hand.run('Press keep in the first order', signal);
  assert.equal(bodies.length, 2);
  assert.match(talkOf(bodies[1]), /had not seen/);
  // A program that changes what was put in.
  const { set } = desk;
  desk.set = async (id, item, text, o) => { const r = await set.call(desk, id, item, text, o); desk.of(id).items[0].value = 'ADA'; return r; };
  ({ hand, bodies } = handOn(desk, ['fill 1 Ada Lovelace\ndone Filled in.', 'done It only took ADA.']));
  await hand.run('Fill in the first order', signal);
  assert.equal(bodies.length, 2);
  // A list that is asked for is read before anything is said about it.
  ({ hand, bodies } = handOn(desk, ['find Name\nwait Name\ndone It says Ada.', 'done It says Ada.']));
  await hand.run('What does the first order say', signal);
  assert.equal(bodies.length, 2);
});

test('a window that another program opens meanwhile is no news to who is only writing', async () => {
  const desk = orders(), { set } = desk;
  desk.set = async (...a) => { const r = await set.apply(desk, a); desk.list.push({ id: 77, title: 'Thank you', exe: 'other', items: [], notes: [], text: '' }); return r; };
  const { hand, bodies } = handOn(desk, ['fill 1 Ada\ndone Filled in.', 'done Filled in.']);
  await hand.run('Put Ada into the first order', signal);
  assert.equal(bodies.length, 1);
});

test('files: the folder is looked at first, the count is right, and what is missing is noticed', async () => {
  const replies = ['disk rename Downloads\\*.jpg => Beach {nn}\ndone Twelve photos are renamed.', 'done Eleven photos are renamed.'], asked = [];
  const disk = async (cmd) => (asked.push(cmd.act), cmd.act === 'list' ? { said: 'Downloads: 11 files' } : { said: 'Renamed 11 files.', sure: true, count: 11 });
  const { hand, bodies } = handOn(orders(), replies, { disk, folder: 'Downloads' });
  const out = await hand.run('Rename the photos in my downloads', signal);
  assert.match(talkOf(bodies[0]), /Downloads: 11 files/);
  assert.deepEqual(asked, ['list', 'rename']);
  assert.match(talkOf(bodies[1]), /you say 12, but it was 11/);
  assert.equal(out.spoken, 'Eleven photos are renamed.');
  const lazy = handOn(orders(), ['done All tidy.', 'done I found nothing to tidy.'], { disk: async () => ({ said: 'x' }) });
  await lazy.hand.run('Tidy my downloads', signal);
  assert.match(talkOf(lazy.bodies[1]), /nothing has been made or changed/);
});

test('the outcome is held against the words of the job, once, and not when it says itself what is missing', () => {
  const wish = 'Find three hotels in Rome under 150 with price and link';
  assert.match(lacking(wish, { spoken: 'Nova is best.', result: '- Nova 90\n- Lina 118' }), /asks for 3 hotels, and the result lists 2/);
  assert.match(lacking(wish, { spoken: 'Nova is best.', result: '- Nova\n- Lina\n- Corta' }), /the price and the link/);
  assert.equal(lacking(wish, { spoken: 'Nova is best.', result: '- Nova $90 [3]\n- Lina $118 [4]\n- Corta $140 [5]' }), '');
  assert.equal(lacking(wish, { spoken: 'I found only two.', result: '- Nova\n- Lina' }), '');
  for (const text of ['Find a hotel for two people for 3 nights', 'Write a poem in 20 lines', 'Find a 4 star hotel', 'Write a letter to Sam', 'What is the weather in Oslo']) assert.equal(lacking(text, { spoken: 'Here it is.', result: 'Some text.' }), '', text);
  assert.equal(miscounted('Twelve holiday photos are renamed.', 12), 0);
  assert.equal(miscounted('One of the files was open.', 3), 0);
});

test('a web job can begin with a page in front of it', async () => {
  const { Helper } = require('../src/main/web/helper');
  const went = [], bodies = [];
  const tab = { alive: true, url: 'about:blank', async go(u) { went.push(u); this.url = u; }, async settle() {}, async refuseCookies() { return ''; }, async look() { return [{ url: this.url, title: 'Results', y: 0, high: 900, room: 900, lines: [{ h: 0, z: '', p: ['Hotel Nova 90'] }] }]; }, close() {} };
  const helper = new Helper({ browser: { open: () => tab }, ask: async (b) => (bodies.push(b), 'done Nova is 90.') });
  await helper.run('Find a hotel in Rome', signal, '', 'search hotels in rome');
  assert.match(went[0], /hotels%20in%20rome/);
  assert.equal(bodies.length, 1);
  assert.match(talkOf(bodies[0]), /Done already: search hotels in rome\]\n[^]*Hotel Nova 90/);
});

test('rows: the best one is marked only when that is plain', () => {
  const rows = (...cells) => cells.map((c) => ({ cells: c, href: '' }));
  assert.deepEqual(best({ head: ['Hotel', 'Price'], rows: rows(['Nova', '$90'], ['Lina', '$118']) }), { row: 0, col: 1, word: 'Lowest', shares: [0.76, 1] });
  assert.equal(best({ head: ['Hotel', 'Price'], rows: rows(['Nova', '$90'], ['Lina', '€85']) }), null);
  assert.equal(best({ head: ['Hotel', 'Price'], rows: rows(['Nova', '$90'], ['Lina', '$90']) }), null);
  assert.equal(best({ head: ['Hotel', 'Price'], rows: rows(['Nova', '$90'], ['Lina', 'ask']) }), null);
  assert.deepEqual(best({ head: ['Film', 'Rating'], rows: rows(['A', '7.1'], ['B', '8.4']) }), { row: 1, col: 1, word: 'Best rated', shares: [0.85, 1] });
  const { table, rest } = lift('Three of them.\n\n| Name | Price | Link |\n|---|---|---|\n| **Nova** | $90 | [site](https://nova.example) |\n| Lina | $118 | [site](https://lina.example) |\n\nPrices of today.');
  assert.deepEqual(table, { head: ['Name', 'Price'], rows: [{ cells: ['Nova', '$90'], href: 'https://nova.example' }, { cells: ['Lina', '$118'], href: 'https://lina.example' }] });
  assert.equal(rest, 'Three of them.\n\n\nPrices of today.');
});

test('what a job brought, by its kind', () => {
  const steps = [{ op: 'folder', to: '/x/Trip' }, { op: 'move', how: 'rename', from: '/x/IMG_1.jpg', to: '/x/Beach 01.jpg' }, { op: 'move', how: 'rename', from: '/x/IMG_2.jpg', to: '/x/Beach 02.jpg', failed: true }];
  const files = outcome({ job: { text: 'Rename my photos', kind: 'pc' }, steps, there: () => true });
  assert.equal(files.type, 'files');
  assert.equal(files.count, 1);
  assert.deepEqual(files.files[1], { name: 'Beach 01.jpg', was: 'IMG_1.jpg', folder: 'x', how: 'Renamed', file: '/x/Beach 01.jpg' });
  assert.equal(outcome({ job: { text: 'Rename my photos', kind: 'pc' }, steps, there: () => false }).count, 0);
  assert.equal(outcome({ job: { text: 'Fill in the order', kind: 'pc' }, filled: [{ name: 'Name', value: 'Ada' }] }).type, 'form');
  const letter = outcome({ job: { text: 'Write a letter to Sam', kind: 'think', line: 'It is ready.', result: 'Dear Sam,\n\nhello.' } });
  assert.equal(letter.type, 'letter');
  assert.equal(gist(letter)[0].text, 'hello.');
  assert.deepEqual((({ type, text, fields }) => ({ type, text, fields }))(outcome({ job: { text: 'Write a list into Notepad', kind: 'pc' }, filled: [{ name: 'Text Editor', value: 'Milk\nBread' }] })), { type: 'letter', text: 'Milk\nBread', fields: [] });
  const many = outcome({ job: { text: 'Rename my photos', kind: 'pc' }, steps: steps.map((s) => ({ ...s, failed: false })), there: () => true });
  assert.deepEqual(gist(many, false), [{ text: '2 files renamed', more: 'x' }]);
  const table = outcome({ job: { text: 'Hotels', kind: 'web' }, web: { result: '', table: { head: ['Hotel', 'Price'], rows: [{ cells: ['Lina', '$118'], href: '' }, { cells: ['Nova', '$90'], href: '' }] }, sources: [] } });
  assert.deepEqual(gist(table)[0], { text: 'Nova', more: '$90', best: 'Lowest' });
  // A list of sources may hold a bare address, and its heading may be bold or a plain word with a colon.
  for (const head of ['## Sources', '**Sources**', '**Sources:**', 'Sources:']) assert.deepEqual(apart(`Text.\n\n${head}\n1. [A](https://a.com/x)\n2. https://www.b.com/2024/page.`, [{ url: 'https://a.com/x', title: 'Known' }]), { text: 'Text.', sources: [{ title: 'A', url: 'https://a.com/x' }, { title: 'b.com', url: 'https://www.b.com/2024/page' }] }, head);
  assert.equal(apart('The sources: three people told me.\nSources of joy:\n- a walk').sources.length, 0, 'a sentence is no heading');
});

// --- with the real session ----------------------------------------------------------------------
test('several jobs of one wish are told in one go, with a card, and kept for the next day', async (t) => {
  const r = await bob(t, { desk: orders(), ends: 'all' }), cards = [];
  r.talk.on('caption', (c) => c.kind === 'done' && cards.push(c));
  r.answers.push(
    { re: /The job: Fill in the first order/, replies: ['fill 1 Ada\ndone The order is filled in.'] },
    { re: /The job: Write a letter/, replies: ['The letter is ready.\n\nDear Sam,\n\nsee you on Friday.'] },
    { re: /You split a request/, replies: ['1 pc | First order | Fill in the first order for Ada\n2 think | Letter | Write a letter to Sam'] },
  );
  r.say('While I work, fill in the first order for Ada and write a letter to Sam');
  await until(() => r.crew.past.length === 2);
  await until(() => cards.some((c) => c.card));
  const told = cards.filter((c) => /filled in|letter is ready/.test(c.text));
  assert.equal(told.length, 1, told.map((c) => c.text).join(' | '));
  assert.match(told[0].text, /filled in\..*The letter is ready\.|The letter is ready\..*filled in\./);
  assert.equal(told[0].card.type, 'jobs');
  assert.equal(told[0].acts[0].label, 'See it all');
  const [letter] = r.crew.past.filter((p) => p.kind === 'think');
  assert.equal(letter.show.type, 'letter');
  assert.match(letter.wish, /fill in the first order/i);
  await r.crew.saving();
  assert.equal(JSON.parse(fs.readFileSync(path.join(r.dir, 'crew.json'), 'utf8')).past.length, 2);
  r.crew.past.forEach((p) => (p.over -= 8 * 86400e3));
  r.page.remove(r.crew.past[0].id);
  await r.crew.saving();
  assert.equal(JSON.parse(fs.readFileSync(path.join(r.dir, 'crew.json'), 'utf8')).past.length, 0, 'older than the history');
});

test('a job that failed can be tried again, and knows what went wrong', async (t) => {
  const r = await bob(t, { desk: orders() }), { create } = r.agent.socket;
  let broken = true;
  r.agent.socket.create = (body, how) => (how.aside && broken ? Promise.reject(Object.assign(new Error('no such model'), { code: 'nope' })) : create.call(r.agent.socket, body, how));
  r.answers.push({ re: /desk hand/, replies: ['fill 1 Ada\ndone The order is filled in.'] });
  r.crew.start({ kind: 'pc', title: 'First order', text: 'Fill in the first order for Ada' });
  await until(() => r.crew.past[0]?.state === 'failed');
  broken = false;
  r.say('try the first order again');
  await until(() => r.crew.past[0]?.state === 'done');
  assert.equal(r.crew.past.length, 1);
  assert.match(JSON.stringify(r.asides[0].input), /did not work out: .*no such model/);
});

test('when the line is down for a moment, the job waits and goes on', async (t) => {
  const r = await bob(t, { desk: orders() }), { create } = r.agent.socket;
  let down = 2;
  r.agent.socket.create = (body, how) => (how.aside && down-- > 0 ? Promise.reject(Object.assign(new Error('offline'), { code: 'network' })) : create.call(r.agent.socket, body, how));
  r.answers.push({ re: /desk hand/, replies: ['fill 1 Ada\ndone The order is filled in.'] });
  r.crew.start({ kind: 'pc', title: 'First order', text: 'Fill in the first order for Ada' });
  await until(() => r.crew.past[0], 7000);
  assert.equal(r.crew.past[0].state, 'done');
});

test('"save that as a Word document" is about the result that was just told, and about nothing else', async (t) => {
  const { read } = require('../src/main/crew/phrases');
  for (const [say, as, name] of [['Save that as a Word document', 'docx', ''], ['open it in Excel please', 'xlsx', ''], ['put the results into a spreadsheet', 'xlsx', 'results'], ['turn this into a PDF', 'pdf', ''], ['hey bob, save the report as a text file', 'txt', 'report'], ['make a spreadsheet of that', 'xlsx', ''], ['create a Word document from the results', 'docx', 'results']]) assert.deepEqual([read(say)?.act, read(say)?.as, read(say)?.name], ['save', as, name], say);
  for (const say of ['open Excel', 'save the file', 'open the budget', 'put the kettle on', 'write a letter in Word', 'open my report', 'look that word up', 'save this document', 'export the photos to my desktop']) assert.notEqual(read(say)?.act, 'save', say);
  const r = await bob(t), opened = [];
  r.ctx.files = { open: async (f) => opened.push(path.basename(f)) };
  const does = (say) => r.talk.skills.filter((s) => s.order === 17).map((s) => s.match(say, {})).find(Boolean) || null;
  assert.equal(does('save that as a Word document'), null, 'there is nothing yet');
  r.ctx.listen = () => {};
  r.crew.past.unshift({ id: 'x', title: 'Heat pumps', kind: 'think', state: 'done', line: 'They pay off after nine years.', steps: [], over: Date.now(), show: { type: 'report', files: [], documents: [], sources: [], text: '## At a glance\nYes.', table: null } });
  r.agent.history.push({ role: 'bob', text: 'They pay off after nine years. It is all in the Workshop.' });
  assert.match((await does('save that as a Word document').run()).answer, /as a Word document. It’s in Documents, in the folder Bob\./);
  assert.match((await does('open the report in Excel').run()).answer, /There is no table in that, so I made a Word document/);
  r.ctx.files.open = async () => { throw new Error('nothing opens that'); };
  assert.match((await does('save that as a PDF', (r.ctx.print = async () => Buffer.from('%PDF'))).run()).answer, /“Heat pumps\.pdf” is in Documents, in the folder Bob, but no program here opened it/);
  r.agent.history.push({ role: 'user', text: 'what time is it' }, { role: 'bob', text: 'Ten past four.' });
  assert.equal(does('save that as a Word document'), null, 'something else was talked about since');
  assert.deepEqual(opened, ['Heat pumps.docx', 'Heat pumps.docx']);
  assert.deepEqual(r.talk.jobs.cardOf([{ id: 'x' }]).acts.map((a) => a.label), ['Open in Word', 'See it all']);
  Object.assign(r.crew.past[0].show, { type: 'table', table: { head: ['A', 'B'], rows: [{ cells: ['x', '1'], href: '' }, { cells: ['y', '2'], href: '' }] } });
  assert.deepEqual(r.talk.jobs.cardOf([{ id: 'x' }]).acts.map((a) => a.label), ['Open in Excel', 'See it all']);
});

test('what he brought before is told, shown or copied again and not looked up a second time', async (t) => {
  const { read } = require('../src/main/crew/phrases');
  for (const [say, how, name] of [['Show me the report on heat pumps', 'show', 'heat pumps'], ['open the heat pump report', 'show', 'heat pump'], ['what did you find out about heat pumps?', 'tell', 'heat pumps'], ['copy that report', 'copy', ''], ['is the research done yet', 'tell', ''], ['what did you find', 'tell', '']]) assert.deepEqual([read(say)?.act, read(say)?.how, read(say)?.name], ['recall', how, name], say);
  for (const say of ['what did you find in my downloads', 'email me that report', 'stop the research', 'Research heat pumps', 'copy the file', 'show me the photos']) assert.notEqual(read(say)?.act, 'recall', say);
  const r = await bob(t), does = (say) => r.talk.skills.filter((s) => s.order === 17).map((s) => s.match(say, {})).find(Boolean) || null;
  assert.equal(does('what did you find out about heat pumps'), null, 'without a result it is a question like any other');
  const one = (id, title, line, days) => ({ id, title, text: title, kind: 'think', state: 'done', line, result: 'x', steps: [], over: Date.now() - days * 86400e3, show: { type: 'report', files: [], documents: [], sources: [], fields: [], text: '## At a glance\n- A grant takes a third off\n- Old houses need more', table: null } });
  r.crew.past.unshift(one('a', 'Heat pumps against gas', 'They pay off after nine years.', 0), one('b', 'Heat pumps in old houses', 'They work there too.', 2), one('c', 'Electric cars', 'The small one is best.', 2));
  assert.equal((await does('what did you find out about heat pumps').run()).answer, 'They pay off after nine years. A grant takes a third off. Old houses need more.');
  assert.match((await does('what did you find out about electric cars').run()).answer, /^2 days ago I found: The small one is best\./);
  assert.equal(does('show me the football results'), null);
  assert.equal(does('show me the results'), null, 'nothing was told just now');
  assert.equal((await does('copy the report').run()).answer, 'Copied. Paste it anywhere.');
  assert.match(await r.board.readText(), /A grant takes a third off/);
  // Another program holds the clipboard: writing fails without a word, and he must not say that it is there.
  const { write, writeText } = r.board;
  Object.assign(r.board, { write: async () => {}, writeText: async () => {} }).clear();
  assert.match((await does('copy the report').run()).answer, /^I couldn’t copy that\. Another program/);
  await assert.rejects(r.page.copy('a'), /^Error: I couldn’t copy that/, 'the button on the page says it too');
  Object.assign(r.board, { write, writeText });
  assert.equal((await does('open the heat pump report').run()).answer, 'Here you go.');
});

test('plain research goes on beside their work at once; what is about their own things does not', async (t) => {
  const { read } = require('../src/main/crew/phrases');
  for (const say of ['Research heat pumps against gas boilers', 'Can you research the best electric cars under 40000 dollars and tell me which is best?', 'write me a short report about solar panels in Texas', 'Find out everything about the James Webb telescope', 'make a report comparing Slack and Teams']) assert.equal(read(say)?.act, 'study', say);
  for (const say of ['research this', 'research my notes', 'research',  'research hotels in Rome and put them in a sheet', 'research a good laptop and email it to Sam', 'write a report on this document', 'write a report on my expenses', 'write a report in Word about tea', 'open the report on tea', 'find out everything about him', 'research more about the second one', 'write a story about tea', 'look into the printer problem']) assert.notEqual(read(say)?.act, 'study', say);
  const r = await bob(t);
  r.answers.push({ re: /heat pumps against gas/, replies: ['done They pay off after nine years.'] });
  await r.talk.submit('Research heat pumps against gas boilers');
  await until(() => r.captions.some((c) => /put a report together/.test(c)));
  await until(() => r.crew.past.length === 1);
  assert.deepEqual([r.crew.past[0].kind, r.crew.past[0].title.length > 3], ['think', true]);
  assert.equal(r.requests.length, 0, 'the one with the mouse was never asked');
});

test('“write a report” with a document in front is written there, and “research” goes on beside it all the same', async (t) => {
  const r = await bob(t), takes = (say) => r.talk.skills.filter((s) => s.order === 21).map((s) => s.match(say, {})).find(Boolean) || null;
  r.input.windows = [{ id: 1, title: 'Document1 - Word', exe: 'WINWORD', front: true }];
  assert.equal(takes('Write me a short report about whales'), null);
  assert.ok(takes('Research whales'));
  r.input.windows = [{ id: 1, title: 'Untitled document - Google Docs - Google Chrome', exe: 'chrome', front: true }];
  assert.equal(takes('Write a report about whales'), null);
  r.input.windows = [{ id: 1, title: 'Inbox - Gmail - Google Chrome', exe: 'chrome', front: true }];
  assert.ok(takes('Write a report about whales'));
});

test('a job that was under way when Bob was closed is still there, and can be begun again', async (t) => {
  const r = await bob(t);
  fs.writeFileSync(path.join(r.dir, 'crew.json'), JSON.stringify({ past: [], under: [{ id: 4, title: 'Heat pumps', ask: 'research heat pumps', kind: 'think', at: Date.now() - 60e3 }] }));
  const next = await bob(t, { dir: r.dir }), [p] = (await next.page.state()).past;
  assert.deepEqual([p.title, p.state, p.kind], ['Heat pumps', 'failed', 'think']);
  assert.match(p.line, /closed while I was at it/);
  // And what is under way now is noted as soon as it begins, and forgotten once it is over.
  const kept = () => JSON.parse(fs.readFileSync(path.join(next.dir, 'crew.json'), 'utf8')).under.map((j) => j.title);
  next.crew.start({ kind: 'think', title: 'Rome', text: 'think about rome' });
  await next.crew.saving();
  assert.deepEqual(kept(), ['Rome']);
});

test('from a result only what it holds can be opened, and it can be saved', async (t) => {
  const r = await bob(t), file = path.join(r.dir, 'Beach 01.jpg'), opened = [];
  fs.writeFileSync(file, 'x');
  r.ctx.shell = { openExternal: async (u) => opened.push(u), openPath: async (f) => opened.push(f), showItemInFolder: (f) => opened.push(`in ${f}`) };
  r.ctx.files = {};
  r.crew.past.push({ id: 'x', title: 'Hotels: Rome', kind: 'web', state: 'done', line: 'Nova.', steps: [], show: { files: [{ name: 'Beach 01.jpg', file }], documents: [], sources: [], text: '', table: { head: ['Hotel'], rows: [{ cells: ['Nova'], href: 'https://nova.example' }] } } });
  await r.page.open({ id: 'x', url: 'https://nova.example' });
  await assert.rejects(r.page.open({ id: 'x', url: 'https://evil.example' }));
  await r.page.open({ id: 'x', n: 0, how: 'folder' });
  await assert.rejects(r.page.open({ id: 'x', n: 3 }));
  assert.deepEqual(opened, ['https://nova.example', `in ${file}`]);
  const [a, b] = [await r.page.save('x'), await r.page.save('x')];
  assert.match(a, /Hotels Rome\.csv$/);
  assert.equal(a, b);
  r.crew.past.find((job) => job.id === 'x').show.table.rows[0].cells[0] = 'Changed';
  const [different, simultaneous] = await Promise.all([r.page.save('x'), r.page.save('x')]);
  assert.match(different, /Hotels Rome \(2\)\.csv$/);
  assert.equal(simultaneous, different);
  r.crew.past.push({ id: 'y', title: 'Order', kind: 'pc', state: 'done', line: 'Kept.', steps: [], show: { type: 'form', files: [], documents: [], sources: [], text: '', table: null, fields: [{ name: 'Name', value: 'Ada' }, { name: 'Town', value: 'London' }] } });
  await r.page.copy('y');
  assert.equal(await r.board.readText(), 'Name: Ada\nTown: London');
});
