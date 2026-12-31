'use strict';
// What the bar shows: a title over every answer, what a job is about while it goes on, news that does not push an answer
// away, the last answer to be had again, a question with everything it is about, and one list of jobs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { open } = require('./bar-page');
const at = (f) => path.join(__dirname, '../src/renderer', f);
const read = (f) => fs.readFileSync(at(f), 'utf8');
const load = (f) => import(pathToFileURL(at(f)).href);
const ready = (p) => (p.tell('mode', { typing: false, voice: true, muted: false }), p.tell('state', { state: 'ready', detail: '' }));
const near = (p, on = true) => (p.tell('hover', on), p.wait(200));
const signs = (p) => p.byId.acts.kids.flatMap((k) => (k.classList.contains('signs') ? k.kids : [])).map((b) => b['aria-label']);
const sign = (p, label) => p.byId.acts.kids.flatMap((k) => k.kids).find((b) => b['aria-label'] === label);

// ----------------------------------------------------------- what it is called ---
test('a request becomes a title, an answer or an order does not', async () => {
  const { titleOf } = await load('bar.js');
  for (const [said, title] of [
    ['can you fill in my biology worksheet', 'Fill in my biology worksheet'], ['Hey Bob, could you please open Word?', 'Open Word'], ['What’s the weather?', 'What’s the weather?'], ['please tidy my downloads folder.', 'Tidy my downloads folder'],
    ['yes', ''], ['Okay', ''], ['stop', ''], ['no thanks', ''], ['the second one', ''], ['go on', ''], ['', ''], [undefined, ''],
    ['stop the timer when I get back to my desk', 'Stop the timer when I get back to my desk'],
  ]) assert.equal(titleOf(said), title, said);
});

test('the end of a job says how long it took without its cost, and says "done" only when it was', async () => {
  const { endText } = await load('bar.js');
  assert.equal(endText({ ms: 42300, usd: 0.031, steps: 5, words: 'It is filled in.' }), 'Done in 0:42 · 5 steps');
  assert.equal(endText({ ms: 2000, usd: 0.01, words: 'It is noon.' }), '', 'what takes no time needs no clock');
  assert.equal(endText({ ms: 8000, words: 'Stopped.' }), 'Stopped after 0:08');
  assert.equal(endText({ ms: 65000, words: 'I couldn’t find the file.' }), 'After 1:05');
  assert.equal(endText({ ms: 65000, words: 'Sorry, the shop wants a sign-in.' }), 'After 1:05');
});

test('an answer stands under what was asked, with the time it took', async (t) => {
  const p = await open(t);
  ready(p);
  p.tell('asked', 'can you fill in my biology worksheet');
  p.tell('state', { state: 'thinking', detail: '' });
  assert.equal(p.words('line'), 'On it');
  assert.equal(p.words('over'), 'Fill in my biology worksheet', 'and while he is at it one sees what for');
  p.tell('state', { state: 'acting', detail: 'Opening Word' });
  assert.equal(p.words('line'), 'Opening Word');
  p.wait(42000);
  assert.equal(p.words('clock'), '0:42');
  assert.equal(p.byId.price, undefined);
  assert.equal(p.byId.cost, undefined);
  p.tell('caption', { kind: 'done', text: 'Your worksheet is filled in.' });
  p.tell('state', { state: 'ready', detail: '' });
  assert.equal(p.words('line'), 'Fill in my biology worksheet');
  assert.equal(p.words('over'), 'Done in 0:42');
  p.wait(9000);
  assert.ok(!p.shown('caption'), 'it goes by itself');
  assert.equal(p.words('line'), 'I’m listening');
  // The next one has a title of its own, and none of the time of the last.
  p.tell('asked', 'what time is it');
  p.tell('caption', { kind: 'done', text: 'Ten past four.' });
  assert.deepEqual([p.words('line'), p.shown('over')], ['What time is it', false]);
  // What a task of its own says is not the answer to what was asked last.
  p.wait(60000);
  p.tell('caption', { kind: 'done', text: 'The backup is made.', by: 4 });
  assert.equal(p.words('line'), 'I’m listening');
});

test('while he thinks, the last thing he did stays for a moment, and then it says so', async (t) => {
  const p = await open(t);
  ready(p);
  p.tell('state', { state: 'thinking', detail: '' });
  p.tell('state', { state: 'acting', detail: 'Clicking Save' });
  p.wait(500);
  p.tell('state', { state: 'thinking', detail: '' });
  assert.equal(p.words('line'), 'Clicking Save', 'no flicker between two steps');
  p.wait(2600);
  assert.equal(p.words('line'), 'Working out the next step');
  p.tell('plan', { steps: ['Open it', 'Fill it in', 'Save it'], at: 2 });
  assert.equal(p.words('line'), 'Working out the next step');
  assert.equal(p.words('over'), 'Step 2 of 3', 'the list itself names the current step');
  assert.equal(p.byId.plan.kids[1].kids[1].textContent, 'Fill it in');
  p.wait(3300);
  assert.equal(p.words('line'), 'Fill it in');
  assert.match(p.words('over'), /^2 of 3 {2}· {2}Working out/);
});

// ------------------------------------------------------------------- answers ---
test('an answer can be copied, kept on the screen and closed, and all of it goes along', async (t) => {
  const p = await open(t);
  ready(p);
  near(p);
  p.tell('asked', 'compare three laptops');
  const card = { type: 'jobs', items: [{ state: 'done', kind: 'web', title: 'Laptops', lines: [{ text: 'Swift 14', best: 'Best', more: '$799' }, { text: 'IdeaPad', more: '$729' }] }] };
  p.tell('caption', { kind: 'done', text: 'Here they are.', card });
  assert.deepEqual(signs(p), ['Copy', 'Keep it on the screen', 'Close']);
  p.press(sign(p, 'Copy'));
  const [, copied] = p.sent.find(([ch]) => ch === 'island:copy');
  assert.match(copied, /Here they are\.\n\n### Laptops\n- Swift 14: \$799 \(Best\)\n- IdeaPad: \$729/);
  p.press(sign(p, 'Keep it on the screen'));
  assert.deepEqual(p.sent.find(([ch]) => ch === 'island:keep')[1], { title: 'Compare three laptops', text: copied });
  assert.ok(!p.shown('caption'), 'it has left the bar');
});

test('the last answer can be had again, and the one before it', async (t) => {
  const p = await open(t);
  ready(p);
  near(p);
  assert.ok(!p.shown('last'), 'there is none yet');
  near(p, false);
  p.tell('asked', 'where is my meeting');
  p.tell('caption', { kind: 'done', text: 'In room 204.' });
  p.wait(60000);
  p.tell('asked', 'who comes to it');
  p.tell('caption', { kind: 'done', text: 'Ana and Sam.' });
  p.wait(60000);
  assert.ok(!p.shown('caption'));
  near(p);
  assert.ok(p.shown('last'));
  assert.equal(p.words('lastWords'), 'Ana and Sam.');
  p.press(p.byId.last);
  assert.deepEqual([p.words('caption'), p.words('line')], ['Ana and Sam.', 'Who comes to it']);
  p.press(sign(p, 'The answer before'));
  assert.deepEqual([p.words('caption'), p.words('line')], ['In room 204.', 'Where is my meeting']);
  assert.ok(signs(p).includes('The next answer') && !signs(p).includes('The answer before'));
  p.wait(60000);
  assert.ok(p.shown('caption'), 'it stays as long as the pointer is on it');
  near(p, false);
  p.wait(20000);
  assert.ok(!p.shown('caption'));
});

test('news takes a line under an answer that is being read, and never its place', async (t) => {
  const p = await open(t);
  ready(p);
  p.tell('asked', 'explain photosynthesis');
  p.tell('caption', { kind: 'done', text: 'Plants take in light and water and turn them into sugar. '.repeat(4) });
  p.wait(1000);
  p.tell('caption', { kind: 'say', text: 'It’s time: call Sam.' });
  p.tell('caption', { kind: 'done', text: 'The laptops are compared.', title: 'Compare laptops', by: null, acts: [{ label: 'See them', send: 'island:home', data: 'crew' }] });
  assert.match(p.words('caption'), /^Plants/);
  assert.equal(p.words('line'), 'Explain photosynthesis');
  assert.equal(p.byId.notes.kids.length, 2);
  const [first, second] = p.byId.notes.kids;
  assert.equal(first.textContent, 'It’s time: call Sam.');
  p.press(second.kids.find((k) => k.classList.contains('link')));
  assert.deepEqual(p.sent.at(-1), ['island:home', 'crew']);
  assert.equal(p.byId.notes.kids.length, 1, 'what was pressed is done with');
  for (const n of [1, 2, 3, 4, 5]) p.tell('caption', { kind: 'say', text: `News ${n}` });
  assert.equal(p.byId.notes.kids.length, 3, 'never more than three');
  p.wait(60000);
  assert.ok(!p.shown('notes') && !p.shown('caption'), 'and all of it goes by itself');
  p.tell('caption', { kind: 'say', text: 'On its own it has the bar for itself.' });
  assert.match(p.words('caption'), /^On its own/);
});

test('what he has noticed for them keeps its place too when a note about himself comes after it', async (t) => {
  const p = await open(t), told = '“Orders” is closed.';
  ready(p);
  p.tell('caption', { kind: 'say', text: told, noticed: true });
  p.wait(1500);
  p.tell('caption', { kind: 'say', text: 'The voice built into Windows doesn’t start on this PC. My natural voice doesn’t need it.' });
  assert.equal(p.words('caption'), told);
  assert.match(p.byId.notes.kids[0].textContent, /The voice built into Windows/);
  // A line of his own that is only passing gives way as before.
  p.wait(40000);
  p.tell('caption', { kind: 'say', text: 'I can hear you again.' });
  p.tell('caption', { kind: 'say', text: 'Got it.' });
  assert.equal(p.words('caption'), 'Got it.');
});

test('an error is told once, not in the title and the text', async (t) => {
  const p = await open(t);
  ready(p);
  p.tell('state', { state: 'error', detail: '' });
  p.tell('caption', { kind: 'error', text: 'Something went wrong on my side. Please try that again.' });
  assert.deepEqual([p.words('line'), p.words('caption')], ['Something went wrong', 'Please try that again.']);
  p.tell('state', { state: 'ready', detail: '' });
  assert.equal(p.words('line'), 'Something went wrong', 'and he does not say he is listening over it');
});

// ------------------------------------------------------------------ question ---
test('a long path or text stands under the question in full, and the question stays short', async () => {
  const { splitQuestion } = await load('bar.js');
  const where = 'C:\\Users\\Me\\Documents\\School\\History\\Old versions';
  assert.deepEqual(splitQuestion(`Permanently delete the 14 files in “${where}”?`), { ask: 'Permanently delete the 14 files in “Old versions”?', about: where });
  const mail = 'Hi Ana, here are the notes from today. The quiz is on chapter 4 and the report is due on Monday.';
  const { ask, about } = splitQuestion(`Send this to Ana: “${mail}”?`);
  assert.ok(ask.length < 70 && ask.endsWith('…”?'), ask);
  assert.equal(about, mail, 'nothing of it is left out');
  for (const short of ['Delete old-report.docx?', 'Run “ipconfig /flushdns”?', 'Buy “HP Printer Paper, 500 sheets” for $12.99?', 'Delete “C:\\Temp\\a.txt”?']) assert.deepEqual(splitQuestion(short), { ask: short, about: '' });
});

test('a question says what it belongs to, that it waits, and how to answer it with the keys', async (t) => {
  const p = await open(t);
  p.tell('settings', { accent: '#FFB020', look: 'dark', shortcut: 'Control+Shift+Space' });
  ready(p);
  p.tell('asked', 'clean up my old folder');
  p.tell('state', { state: 'thinking', detail: '' });
  p.ask(3, 'Permanently delete the files in “C:\\Users\\Me\\Documents\\Old versions\\2019”?');
  assert.deepEqual([p.words('line'), p.words('over')], ['Clean up my old folder', 'Needs your answer']);
  assert.equal(p.words('question'), 'Permanently delete the files in “2019”?');
  assert.deepEqual(p.byId.about.kids.map((f) => f.kids.map((k) => k.textContent.replace(/\u200b/g, ''))), [['Folder', 'C:\\Users\\Me\\Documents\\Old versions\\2019']], 'a fact, with a word for what it is');
  assert.equal(p.words('byKeys'), 'Ctrl Shift Space to type it');
  p.wait(25000);
  p.tell('hearing', false);
  assert.equal(p.words('over'), 'Waiting for you, 0:25');
  p.keyboard();
  assert.ok(!p.shown('byKeys'));
  assert.equal(p.focus, 'no', 'something is lost: the keyboard starts on the harmless answer');
  p.type(['ArrowRight']);
  assert.equal(p.focus, 'yes');
  p.type(['ArrowLeft']);
  assert.equal(p.focus, 'no');
  p.type(['Escape']);
  assert.equal(p.focus, 'text', 'Esc comes back to the box, and answers nothing');
  assert.deepEqual(p.answers, []);
  p.type(['ArrowLeft', 'Enter']);
  assert.deepEqual(p.answers, [{ id: 3, yes: false }]);
});

test('the shortcut opens the question instead of sending him to rest', () => {
  const main = fs.readFileSync(path.join(__dirname, '../src/main/main.js'), 'utf8');
  assert.match(main, /const toggle = .*agent\.approval && !typing \? setTyping\(true\) : talk\.active \? rest\(\)/);
  assert.match(main, /'jobs', 'asked'\]\) talk\.on\(ch/);
  assert.match(fs.readFileSync(path.join(__dirname, '../src/preload.js'), 'utf8'), /'asked'/);
});

// ------------------------------------------------------------------ text box ---
test('Up recalls ordinary commands but never brings back form details in the toolbar', async (t) => {
  const p = await open(t);
  ready(p);
  p.keyboard();
  for (const text of ['Open music', 'Save this in my details', 'Fill out this form', 'My phone is 202-555-0186']) {
    p.type([...text, 'Enter']);
  }
  assert.equal(p.messages.length, 4);
  p.type(['ArrowUp']);
  assert.equal(p.text.value, 'Open music');
});

test('Enter sends, Shift+Enter begins a line, and what is typed in another script is not sent half way', async (t) => {
  const p = await open(t);
  ready(p);
  p.keyboard();
  p.type('first');
  p.wait(10);
  p.text.value += '\nsecond';
  p.text.oninput();
  p.type(['ArrowUp']);
  assert.equal(p.text.value, 'first\nsecond', 'the arrows move in the text, and do not bring back old words');
  p.type(['Enter']);
  assert.deepEqual(p.messages, ['first\nsecond']);
  assert.match(read('island.js'), /e\.key === 'Enter' && !e\.shiftKey && !e\.isComposing/);
});

test('all he can do is one press away', async (t) => {
  const p = await open(t);
  ready(p);
  near(p);
  assert.ok(p.shown('all') && !p.shown('tips'));
  p.press(p.byId.all);
  assert.deepEqual(p.sent.at(-1), ['island:keys']);
  p.keyboard();
  assert.equal(p.text.value, '/');
  assert.ok(p.byId.palette.kids.length > 10);
});

test('ready shortcuts only open available pages, and never start or submit a job', async (t) => {
  const p = await open(t);
  ready(p);
  assert.ok(!p.shown('all') && !p.shown('launch'));
  near(p);
  assert.ok(!p.shown('launch'));
  p.tell('pages', ['camera', 'crew', 'review', 'unknown']);
  assert.ok(p.shown('launch'));
  assert.deepEqual(p.byId.launch.kids.map((el) => el.dataset.page), ['camera', 'crew']);
  for (const b of p.byId.launch.kids) {
    p.press(b);
    assert.deepEqual(p.sent.at(-1), ['island:home', b.dataset.page]);
  }
  assert.deepEqual(p.messages, []);
  p.ask();
  assert.ok(!p.shown('launch') && !p.shown('all'));
  assert.deepEqual(p.answers, []);
});

test('“Show me before you do it” stands beside the box while one types, and goes along with what is sent until it is taken out', async (t) => {
  const p = await open(t);
  ready(p);
  near(p);
  p.tell('pages', ['review']);
  assert.ok(!p.shown('ahead'), 'only where one writes');
  p.keyboard();
  assert.ok(p.shown('ahead'));
  p.type([...'Rename my pictures', 'Enter']);
  assert.deepEqual(p.messages.at(-1), 'Rename my pictures');
  p.byId.aheadTick.checked = true;
  for (const words of ['Rename my pictures', 'Tidy my desktop']) {
    p.keyboard();
    p.type([...words, 'Enter']);
    assert.deepEqual(p.messages.at(-1), { text: words, ahead: true });
  }
  p.keyboard();
  p.ask();
  assert.ok(!p.shown('ahead'), 'an open question is not a new wish');
});

// ---------------------------------------------------------------------- jobs ---
test('the queue separates jobs that need a hand, paused work and dependencies from real progress', async (t) => {
  const { jobsText, jobStatus } = await load('bar.js');
  const items = [
    { id: 1, state: 'background', title: 'Paused', detail: 'Calculating' },
    { id: 2, state: 'waiting', title: 'File notes', detail: 'Waiting for Report', phase: 'blocked' },
    { id: 3, state: 'background', title: 'Collect offers', detail: 'Paused', phase: 'paused' },
    { id: 4, state: 'background', title: 'Calendar', detail: 'Waiting for you', phase: 'attention' },
    { id: 5, state: 'background', title: 'Report', detail: 'Ready to resume', phase: 'resume' },
    { id: 6, state: 'waiting', title: 'Order' },
  ];
  assert.equal(jobsText(items), '1 needs you, 1 ready to resume, 1 under way, 1 paused, 2 waiting');
  assert.equal(jobStatus({ state: 'failed', detail: 'Waiting for you' }), 'failed');
  assert.equal(jobStatus({ state: 'background', detail: 'Waiting for you' }), 'background');
  assert.equal(jobStatus({ state: 'waiting', detail: 'Paused', phase: 'blocked' }), 'blocked');
  const p = await open(t);
  ready(p);
  p.tell('jobs', { items });
  assert.deepEqual(p.byId.jobList.kids.map((row) => row.kids[2].textContent), ['Needs you', 'Ready to resume', 'Under way', 'Next', 'Waiting', 'Paused']);
  assert.equal(p.byId.jobList.kids[4].kids[3].textContent, 'Waiting for Report');
  assert.deepEqual(p.byId.more.kids.slice(0, 3).map((d) => d.hidden), [false, true, true]);
  assert.ok(p.byId.more.classList.contains('attention'));
  p.press(p.byId.jobList.kids[0].kids[1]);
  assert.deepEqual(p.sent.at(-1), ['island:home', 'crew#4']);
  p.press(p.byId.more);
  assert.deepEqual(p.sent.at(-1), ['island:home', 'crew'], 'two decisions open the list');
  p.tell('jobs', { items: items.filter((j) => j.id !== 5) });
  p.press(p.byId.more);
  assert.deepEqual(p.sent.at(-1), ['island:home', 'crew#4'], 'one decision opens that job');
});

test('a step that he had to leave stands in the list as left out, not as done', async (t) => {
  const p = await open(t), steps = ['Send the form', 'Sort the list', 'Save it'], signs = () => p.byId.plan.kids.map((li) => li.kids[0]['aria-label']);
  ready(p);
  p.tell('asked', 'send the form and sort the list');
  p.tell('state', { state: 'acting', detail: 'Pressing Send' });
  p.tell('plan', { steps, at: 1 });
  p.tell('plan', { steps, at: 2, left: [1] });
  assert.deepEqual(signs(), ['Left out', 'Now', 'To come']);
  p.tell('plan', { steps, at: 3, left: [1] });
  assert.deepEqual(signs(), ['Left out', 'Done', 'Now']);
});

test('pinning follows this run across steps, yields to approvals, and clears when work ends', async (t) => {
  const p = await open(t);
  ready(p);
  p.tell('asked', 'Sort my diagrams');
  p.tell('state', { state: 'acting', detail: 'Opening the folder' });
  const steps = ['Locate files', 'Sort diagrams'];
  p.tell('plan', { steps, at: 1 });
  near(p);
  p.mouse('follow');
  near(p, false);
  p.wait(5000);
  assert.ok(p.shown('plan') && p.shown('follow'));
  assert.equal(p.byId.follow['aria-pressed'], 'true');
  assert.equal(p.byId.plan.kids[0].kids[3].textContent, 'Opening the folder');
  p.tell('state', { state: 'acting', detail: 'Locating files' });
  assert.equal(p.byId.plan.kids[0].kids[3].textContent, '', 'a verb change alone is not another action');
  p.tell('plan', { steps, at: 2 });
  p.tell('state', { state: 'acting', detail: 'Reading labels' });
  assert.equal(p.byId.plan.kids[0].kids[3].textContent, '');
  assert.equal(p.byId.plan.kids[1].kids[3].textContent, 'Reading labels');
  p.wait(2000); // Make room for the per-step clock as it appears.
  const heading = p.byId.over.kids[0];
  p.wait(10000);
  assert.equal(p.words('clock'), '0:17');
  assert.equal(p.byId.plan.kids[1].kids[2].textContent, '0:11');
  assert.equal(p.byId.over.kids[0], heading, 'the clock leaves the rest of the bar alone');
  p.ask();
  assert.ok(p.shown('approval') && !p.shown('follow') && !p.shown('plan'));
  assert.deepEqual(p.answers, []);
  p.settled();
  assert.ok(p.shown('plan'));
  p.tell('plan', null);
  ready(p);
  p.wait(400);
  assert.equal(p.byId.follow['aria-pressed'], 'false');
  assert.ok(!p.shown('follow') && !p.shown('plan'));
});

test('a background job can be pinned without a plan and unpinned from the keyboard', async (t) => {
  const p = await open(t);
  ready(p);
  p.tell('jobs', { items: [{ id: 7, title: 'Read papers', state: 'background' }] });
  near(p);
  p.mouse('follow');
  near(p, false);
  p.wait(4000);
  assert.ok(p.shown('jobs') && !p.shown('more'));
  p.byId.follow.focus();
  p.type(['Enter']);
  p.wait(400);
  assert.ok(!p.shown('jobs') && p.shown('more'));
  assert.deepEqual(p.messages, []);
});

test('a job that the answer shows is not listed a second time above it', async (t) => {
  const p = await open(t);
  ready(p);
  const over = [{ id: 1, title: 'Essay', state: 'done' }, { id: 2, title: 'Castle', state: 'failed', detail: 'Blender is missing' }];
  const card = { type: 'jobs', items: [{ id: 1, state: 'done', kind: 'think', title: 'Essay', lines: [] }, { id: 2, state: 'failed', kind: 'craft', title: 'Castle', lines: [] }] };
  p.tell('jobs', { items: over });
  p.tell('caption', { kind: 'done', text: 'The essay is ready. The castle didn’t work: Blender is missing.', card });
  near(p);
  assert.ok(p.shown('caption') && !p.shown('jobs'), 'the card has both of them');
  p.tell('jobs', { items: [...over, { id: 3, title: 'Beat', state: 'background' }] });
  assert.ok(p.shown('jobs'), 'what goes on is still listed');
  assert.deepEqual(p.byId.jobList.kids.filter((r) => !r.hidden).map((r) => r.kids[1].textContent), ['Beat']);
  p.tell('jobs', { items: over });
  p.press(sign(p, 'Close'));
  assert.ok(!p.shown('caption') && p.shown('jobs'), 'without the answer the list is there again');
  assert.equal(p.byId.jobList.kids.filter((r) => !r.hidden).length, 2);
});

test('the list of jobs: what goes on first, what each one does under it, and a line that counts', async (t) => {
  const { jobsText } = await load('bar.js');
  const items = [{ id: 5, title: 'Summary', state: 'done' }, { id: 1, title: 'Worksheet', state: 'running' }, { id: 6, title: 'Paper', state: 'failed', detail: 'The shop wants a sign-in' }, { id: 4, title: 'Mail', state: 'waiting' }, { id: 7, title: 'Call', state: 'waiting' }, { id: 2, title: 'Laptops', state: 'background', kind: 'web', detail: 'Reading bestbuy.com, step 4' }];
  assert.equal(jobsText(items), '2 under way, 2 waiting, 1 done, 1 didn’t work');
  const p = await open(t);
  ready(p);
  p.tell('state', { state: 'acting', detail: 'Typing' });
  p.tell('jobs', { items });
  near(p);
  const rows = p.byId.jobList.kids;
  assert.deepEqual(rows.map((r) => r.kids[1].textContent), ['Worksheet', 'Laptops', 'Mail', 'Call', 'Paper', 'Summary']);
  assert.deepEqual(rows.map((r) => r.kids[2].textContent.trim()), ['Now', 'Under way', 'Next', 'Later', 'Didn’t work', 'Done']);
  assert.equal(rows[1].kids[3].textContent, 'Reading bestbuy.com, step 4');
  assert.deepEqual(p.byId.jobTrack.kids.map((el, i) => el.classList.contains(['running', 'background', 'waiting', 'waiting', 'failed', 'done'][i])), [true, true, true, true, true, true]);
  rows[1].kids[1].focus();
  p.tell('jobs', { items: items.map((j) => ({ ...j, beat: 45 })) });
  assert.equal(p.byId.jobList.kids[1], rows[1], 'an update to a timestamp alone leaves the original row in place');
  p.tell('jobs', { items: items.map((j) => j.id === 2 ? { ...j, detail: 'Comparing' } : j) });
  assert.equal(document.activeElement, p.byId.jobList.kids[1].kids[1], 'keyboard focus stays on the same job');
  p.press(document.activeElement);
  assert.deepEqual(p.sent.at(-1), ['island:home', 'crew#2']);
  p.press(p.byId.watch);
  assert.deepEqual(p.sent.at(-1), ['island:home', 'crew']);
  near(p, false);
  p.wait(5000);
  assert.equal(p.words('moreSum'), '+3');
  assert.deepEqual(p.byId.more.kids.slice(0, 3).map((d) => d.hidden), [false, true, true], 'a light for each that is under way');
});

test('a job that is over leaves the bar, and the cross takes off any of them at once', async (t) => {
  const p = await open(t), rows = () => p.byId.jobList.kids.map((r) => r.kids[1].textContent), cross = (i) => p.byId.jobList.kids[i].kids.find((k) => /^(?:Remove|Drop)/.test(k['aria-label'] || ''));
  ready(p);
  p.tell('jobs', { items: [{ id: 1, title: 'Worksheet', state: 'running' }, { id: 2, title: 'Laptops', state: 'background' }] });
  near(p);
  assert.deepEqual(rows(), ['Worksheet', 'Laptops']);
  p.tell('jobs', { items: [] }); // the last one is over: it used to stand there for good, with a cross that did nothing
  assert.deepEqual([rows(), p.shown('jobs')], [[], false]);
  const items = [{ id: 3, title: 'Mail', state: 'done' }, { id: 4, title: 'Paper', state: 'background' }];
  p.tell('jobs', { items });
  assert.deepEqual(rows(), ['Paper', 'Mail']);
  p.press(cross(1));
  assert.deepEqual(rows(), ['Paper']);
  assert.deepEqual(p.sent.filter(([c]) => c === 'island:dropjob').at(-1), ['island:dropjob', 3]);
  p.tell('jobs', { items });
  assert.deepEqual(rows(), ['Paper'], 'and does not come back');
  // Told of again between press and release: the row under the mouse stays the same one, or the click is lost.
  const row = p.byId.jobList.kids[0], within = { closest: (sel) => (sel === '#jobList' ? p.byId.jobList : null) };
  p.fire('pointerdown', within);
  p.tell('jobs', { items: [{ ...items[1], detail: 'Reading' }] });
  assert.equal(p.byId.jobList.kids[0], row);
  p.fire('pointerup', within);
  p.wait(10);
  assert.notEqual(p.byId.jobList.kids[0], row, 'and then it is up to date');
  p.press(cross(0));
  assert.deepEqual([rows(), p.shown('jobs')], [[], false]);
  assert.deepEqual(p.own.last.jobs, [], 'Bob knows what stands there');
});

test('under a plan the job that ended last comes first, for there is little room below it', async (t) => {
  const p = await open(t), names = () => p.byId.jobList.kids.map((r) => r.kids[1].textContent);
  ready(p);
  p.tell('state', { state: 'acting', detail: 'Typing' });
  const items = [{ id: 1, title: 'Worksheet', state: 'running' }, { id: 2, title: 'Laptops', state: 'background' }, { id: 3, title: 'Mail', state: 'waiting' }, { id: 4, title: 'Summary', state: 'done' }, { id: 5, title: 'Paper', state: 'background' }];
  const now = (id, state) => (items.find((j) => j.id === id).state = state, p.tell('jobs', { items: items.map((j) => ({ ...j })) }));
  p.tell('plan', { steps: ['Open it', 'Fill it in'], at: 1 });
  now(1, 'running');
  near(p);
  assert.deepEqual(names(), ['Summary', 'Laptops', 'Paper', 'Mail']);
  p.byId.jobList.scrollTop = 60;
  now(5, 'failed');
  assert.deepEqual(names(), ['Paper', 'Laptops', 'Mail', 'Summary'], 'what went wrong is seen without scrolling');
  assert.equal(p.byId.jobList.scrollTop, 0);
  now(3, 'done');
  assert.deepEqual(names(), ['Mail', 'Paper', 'Laptops', 'Summary'], 'one that ends after it does not push it out of sight');
  now(3, 'waiting');
  p.byId.jobList.scrollTop = 60;
  now(3, 'waiting');
  assert.equal(p.byId.jobList.scrollTop, 60, 'nothing new has ended: whoever scrolls is left alone');
  now(5, 'background');
  assert.deepEqual(names(), ['Laptops', 'Paper', 'Mail', 'Summary'], 'it is tried again');
  p.tell('plan', null);
  p.byId.jobList.scrollTop = 60;
  now(5, 'done');
  assert.equal(p.byId.jobList.scrollTop, 60, 'it is not at the top then, so nobody is taken there');
  assert.deepEqual(names(), ['Worksheet', 'Laptops', 'Mail', 'Summary', 'Paper'], 'without a plan there is room for all, in their usual order');
});

// ------------------------------------------------------------------ tooltips ---
test('the small signs stay inside the window, and keys look like keys', async () => {
  const { placeTip, tipParts } = await load('tooltips.js');
  const room = { w: 620, h: 560 };
  assert.deepEqual(placeTip({ x: 300, y: 10, w: 32, h: 32 }, { w: 80, h: 28 }, room), { x: 276, y: 50, over: false });
  assert.equal(placeTip({ x: 2, y: 10, w: 32, h: 32 }, { w: 200, h: 28 }, room).x, 6);
  assert.equal(placeTip({ x: 600, y: 10, w: 32, h: 32 }, { w: 200, h: 28 }, room).x, 414);
  assert.ok(placeTip({ x: 300, y: 520, w: 32, h: 32 }, { w: 80, h: 28 }, room).over);
  // What else can be pressed stays free where it can.
  const chip = { x: 260, y: 46, w: 200, h: 34 };
  assert.deepEqual(placeTip({ x: 300, y: 10, w: 32, h: 32 }, { w: 80, h: 28 }, room, [chip]), { x: 212, y: 12, over: false }, 'beside it, as a button lies below');
  assert.equal(placeTip({ x: 300, y: 200, w: 32, h: 32 }, { w: 80, h: 28 }, room, [{ ...chip, y: 236 }]).over, true);
  assert.deepEqual(tipParts('Stop everything (Esc Esc)'), { words: 'Stop everything', keys: ['Esc', 'Esc'] });
  assert.deepEqual(tipParts('Costs (today)'), { words: 'Costs (today)', keys: [] });
});

// --------------------------------------------------------------- kept cards ---
test('an answer that is kept is a card of its own in the corner; the fourth takes the place of the oldest', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t), { keep, inside } = b.parts.text;
  for (const n of [1, 2, 3, 4]) keep({ title: `Answer ${n}`, text: `Words of answer ${n}` });
  const up = inside.kept.filter((c) => c.shown);
  assert.deepEqual(up.map((c) => c.now.title).sort(), ['Answer 2', 'Answer 3', 'Answer 4']);
  keep({ title: 'nothing', text: ' ' });
  assert.ok(!inside.kept.some((c) => c.now.title === 'nothing'));
  assert.ok(!inside.card.shown, 'the card of the highlighted text is another one');
  b.talk.emit('caption', { kind: 'done', text: 'In room 204.' });
  for (const s of ['keep that on the screen', 'Pin that answer.', 'leave it on my screen please']) assert.equal((await b.route(s)).who, 'text', s);
  assert.notEqual((await b.route('keep it down')).who, 'text');
});

test('a card that is closed while it is being written stays closed, and the next one comes', () => {
  const { TextCard } = require('../src/main/text/card');
  const heard = {}, win = new Proxy({ isDestroyed: () => false }, { get: (o, k) => (k in o ? o[k] : () => {}) }), area = { x: 0, y: 0, width: 1920, height: 1040 };
  const card = new TextCard({ listen: (_w, c, fn) => (heard[c] = fn), makeWindow: () => win, FLOATING: {}, send() {}, settings: {}, onSettings() {}, eyes: { current: () => ({ workArea: area }) }, screen: { getCursorScreenPoint: () => ({ x: 9, y: 9 }) } }, {});
  card.show({ title: 'In German', text: 'Lie', busy: true });
  heard['text:close']();
  card.show({ title: 'In German', text: 'Liebe Ana', busy: true });
  card.show({ title: 'In German', text: 'Liebe Ana, danke.' });
  assert.ok(!card.shown);
  card.show({ title: 'In short', text: 'A', busy: true });
  assert.ok(card.shown);
  heard['text:close']();
  card.show({ title: 'In French', text: 'Ch', busy: true });
  assert.ok(card.shown, 'another text is not the one that was closed');
  card.hide();
  card.close();
  const low = new TextCard(card.ctx, {}, { kept: 2 });
  low.show({ title: 'a', text: 'b' });
  heard['text:ready']();
  assert.deepEqual(low.spot, { x: 1488, y: 144 }, 'the kept ones lie in the corner, each a little lower');
  low.hide();
  low.close();
});

test('"keep that on the screen" sends what the bar shows, or showed last', async (t) => {
  const p = await open(t);
  ready(p);
  p.tell('asked', 'where is my meeting');
  p.tell('caption', { kind: 'done', text: 'In room 204.' });
  p.wait(60000);
  p.tell('caption', { kind: 'keep' });
  assert.deepEqual(p.sent.find(([ch]) => ch === 'island:keep')[1], { title: 'Where is my meeting', text: 'In room 204.' });
});

test('there is one cross at a time, and it closes what is in front of you', async (t) => {
  const p = await open(t);
  ready(p);
  near(p);
  const rest = () => p.shown('foot') && p.byId.tools.kids.some((b) => b.textContent === 'Rest' && !b.hidden);
  assert.ok(rest() && !p.shown('close'), 'nothing is open: he can be let to rest, with its word, in the foot');
  p.tell('caption', { kind: 'done', text: 'In room 204.' });
  assert.ok(!p.shown('close') && signs(p).filter((s) => s === 'Close').length === 1);
  p.press(sign(p, 'Close'));
  assert.ok(rest());
  p.press(p.byId.tools.kids[4]);
  assert.deepEqual(p.sent.at(-1), ['island:end']);
});

// ------------------------------------------------------- what is read out, and size ---
/** All that a screen reader would be told, as the two regions of live.js were filled. */
function told(p) {
  const said = [];
  const watch = () => {
    for (const el of p.byId.island.parent.kids.filter((k) => k['aria-live'])) {
      if (el.watched) continue;
      el.watched = true;
      let words = el.inside;
      Object.defineProperty(el, 'inside', { get: () => words, set: (v) => ((words = v), v.length && said.push([el['aria-live'], v.join('')])) });
    }
  };
  return { watch, said };
}

test('a sentence and the answer to it are read out once each, however often they change', async (t) => {
  const p = await open(t), { watch, said } = told(p);
  ready(p);
  const hush = () => (p.wait(100), watch());
  p.tell('approval', { id: 1, question: 'Go on?' }); // so that both regions are there
  p.tell('approval', null);
  p.tell('caption', { kind: 'done', text: 'Fine.' });
  hush();
  p.wait(9000);
  said.length = 0;
  p.tell('hearing', true);
  const words = 'what is the tallest building in the whole wide world';
  for (let i = 4; i <= words.length; i += 3) (p.tell('transcript', { text: words.slice(0, i) }), p.wait(120));
  p.tell('hearing', false);
  p.tell('asked', words);
  p.wait(300);
  p.tell('state', { state: 'thinking', detail: '' });
  const answer = 'The Burj Khalifa in Dubai, at 828 meters.';
  for (let i = 3; i < answer.length; i += 4) (p.tell('caption', { kind: 'stream', text: answer.slice(0, i) }), p.wait(60));
  p.tell('state', { state: 'ready', detail: '' });
  p.tell('caption', { kind: 'done', text: answer });
  p.wait(300);
  assert.deepEqual(said, [['polite', `I heard: ${words}`], ['polite', answer]]);
  said.length = 0;
  p.tell('approval', { id: 2, question: 'Delete old-report.docx?' });
  p.wait(100);
  assert.deepEqual(said, [['assertive', 'Is this okay? Delete old-report.docx? Say yes or no.']]);
});

test('the steps of a plan are read out at most every five seconds, and the last one is not lost', async (t) => {
  const p = await open(t), { watch, said } = told(p);
  ready(p);
  p.tell('caption', { kind: 'done', text: 'Fine.' });
  p.wait(100);
  watch();
  said.length = 0;
  const steps = ['Open it', 'Read it', 'Fill it in', 'Save it'];
  p.tell('state', { state: 'acting', detail: 'Clicking' });
  for (let at = 1; at <= 4; at++) (p.tell('plan', { steps, at }), p.wait(900));
  assert.deepEqual(said, [['polite', 'Step 1 of 4: Open it']]);
  p.wait(5000);
  assert.deepEqual(said.slice(1), [['polite', 'Step 4 of 4: Save it']]);
});

test('open it has one of two widths, closed it goes in steps, and it is as high as two lines need', async () => {
  const { barWidth, barHeight, lingerFor } = await load('bar.js');
  assert.deepEqual([barWidth(0, 'near'), barWidth(0, 'wide'), barWidth(0, 'near', 2)], [480, 560, 960]);
  assert.deepEqual([161, 199, 201, 900].map((w) => barWidth(w, '')), [200, 200, 240, 560]);
  assert.deepEqual([barHeight(), barHeight(2)], [48, 80]);
  assert.ok(lingerFor('x'.repeat(900)) > 80000, 'a long answer stays as long as it takes to read');
});

test('it grows by transforms alone, and its corners stay round on the way', async () => {
  const { corners, along } = await load('grow.js');
  assert.ok(along(0) < 0.001 && along(1) > 0.999 && along(0.2) > 0.6);
  const [first, ...rest] = corners(24, 0.5, 0.125);
  assert.equal(first.borderRadius, '48.0px / 192.0px');
  assert.equal(rest.at(-1).borderRadius, '24.0px / 24.0px');
  for (const f of ['island.css', 'answers.css']) for (const [, what] of read(f).matchAll(/transition: ([^;}]*)/g)) assert.doesNotMatch(what, /\b(?:width|height|left|top|margin|padding|all)\b/, `${f}: ${what}`);
});

test('opening the bar shows the job above its plan and the tools below', async (t) => {
  const p = await open(t);
  ready(p);
  p.tell('asked', 'fill in my biology worksheet');
  p.tell('state', { state: 'acting', detail: 'Clicking question 3' });
  p.tell('plan', { steps: ['Open it', 'Answer questions 1 to 12'], at: 2 });
  p.wait(4000);
  assert.deepEqual([p.words('over'), p.words('line')], ['2 of 2  ·  Clicking question 3', 'Answer questions 1 to 12']);
  near(p);
  assert.deepEqual([p.words('over'), p.words('line')], ['Step 2 of 2', 'Fill in my biology worksheet']);
  assert.equal(p.byId.plan.kids[1].kids[1].textContent, 'Answer questions 1 to 12');
  assert.equal(p.shown('wish'), false, 'the job is already in the header');
  assert.ok(!['home', 'tasks', 'keys', 'mic', 'close'].some((id) => p.shown(id)) && p.shown('stop'));
  assert.deepEqual(p.byId.tools.kids.map((b) => b.textContent), ['Window', 'Tasks', 'Type', 'Mute', 'Rest']);
  assert.ok(p.byId.tools.kids[4].hidden, 'while he works there is Stop');
  p.press(p.byId.tools.kids[2]);
  assert.deepEqual(p.sent.at(-1), ['island:keys']);
});

test('the tools have one home, with their names, whether he is ready, works or has answered', async (t) => {
  const p = await open(t), header = () => ['home', 'tasks', 'keys', 'mic', 'close'].filter((id) => p.shown(id));
  ready(p);
  near(p);
  assert.deepEqual([header(), p.shown('foot'), p.shown('tools')], [[], true, true]);
  p.tell('caption', { kind: 'done', text: 'In room 204.' });
  assert.deepEqual([header(), p.shown('foot'), p.shown('all')], [[], true, false]);
});

test('while a step is shown on the screen, the bar has the ways on and back for a hand and the keyboard', async (t) => {
  const p = await open(t);
  ready(p);
  p.wait(400);
  assert.ok(!p.shown('guide'));
  p.tell('guide', { back: false });
  assert.deepEqual([p.shown('guide'), p.shown('guideBack')], [true, false]);
  p.tell('guide', { back: true });
  assert.ok(p.shown('guideBack'));
  for (const [id, what] of [['guideNext', 'next'], ['guideAgain', 'again'], ['guideBack', 'back']]) {
    p.press(p.byId[id]);
    assert.deepEqual(p.sent.at(-1), ['island:guide', what]);
  }
  p.tell('guide', null);
  p.wait(400);
  assert.ok(!p.shown('guide'));
});

test('a question keeps one order for the eye and the keys, also with large words', () => {
  const css = read('answers.css'), html = read('island.html');
  assert.doesNotMatch(css, /column-reverse|row-reverse|\border: -?\d/);
  assert.ok(html.indexOf('id="hint"') < html.indexOf('id="no"') && html.indexOf('id="no"') < html.indexOf('id="yes"'));
});

test('a plan that is longer than the room for it gives way before the foot does, and shows the step he is at', async (t) => {
  const p = await open(t);
  ready(p);
  Object.assign(p.byId.plan, { scrollHeight: 400, clientHeight: 120 });
  const steps = Array.from({ length: 8 }, (_, i) => `Step number ${i + 1}`);
  p.tell('plan', { steps, at: 1 });
  near(p);
  p.byId.plan.kids.forEach((li, i) => (li.offsetTop = 40 * i));
  p.tell('plan', { steps, at: 6 });
  p.wait(1200);
  assert.equal(p.byId.plan.scrollTop, 40 * 5 - 40, 'the sixth step, with one above it');
  p.byId.plan.scrollTop = 0;
  p.tell('plan', { steps, at: 6 });
  p.wait(1200);
  assert.equal(p.byId.plan.scrollTop, 0, 'whoever scrolls it is left alone');
  p.byId.plan.clientHeight = 60;
  p.tell('plan', { steps, at: 6 });
  p.wait(1200);
  assert.equal(p.byId.plan.scrollTop, 40 * 5 - 20, 'less room: the step again');
  const css = read('island.css') + read('answers.css');
  assert.match(css, /\.drawer-in > \.plan \{ flex: 0 1 auto;[^}]*overflow-y: auto/);
  assert.match(css, /\.drawer-in > \.jobs \{ flex: 0 100 auto;/, 'the list of jobs is the first to be shorter');
  assert.match(css, /@keyframes turn \{ from \{[^}]*opacity: 0\.4/, 'the title is never empty while its words change');
  assert.match(css, /\[data-roomy\] \.jobs \.icon-btn \{[^}]*grid-area: 1 \/ 4/, 'closing stands in the line of the job');
});

test('a key on its way to another program does not answer a question that has just taken the keyboard', async (t) => {
  for (const key of [' ', 'Enter']) {
    const p = await open(t);
    ready(p);
    p.ask(3, 'Permanently delete the files in “C:\\Old”?');
    p.wait(3000);
    p.keyboard();
    assert.equal(p.focus, 'no');
    p.type([key]);
    assert.deepEqual(p.answers, [], `“${key}” right after it`);
    p.wait(400);
    p.type([key]);
    assert.deepEqual(p.answers, [{ id: 3, yes: false }], `“${key}” a moment later`);
  }
});
