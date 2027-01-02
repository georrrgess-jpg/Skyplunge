'use strict';
// Long jobs with things going wrong on the way: the connection, a question, a no,
// a fresh page in the middle, and ways that lead nowhere.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig, sleep } = require('./rig');
const { desktop } = require('./everyday');
const { Mail } = require('../src/main/connect/mail');
const sight = require('../src/main/sight');
const mailPack = require('../src/main/packs/connections');
const diskPack = require('../src/main/packs/disk');
const { startsElsewhere } = require('../src/main/asked');
const { notesFor } = require('../src/main/prompt');
const { PACKS } = require('../src/main/ops');

const DESK = { desk: { title: 'Notes', exe: 'notepad', text: 'my notes', buttons: { Save: null } } };

/** Bob in front of a screen that stays as it is, unless a button says otherwise. */
function at(t, screens = DESK) {
  const r = rig(t);
  const look = new Uint8Array(sight.LOOK.w * sight.LOOK.h).fill(20);
  r.screen.grab = async () => ({ w: 1280, h: 720, bounds: { x: 0, y: 0, width: 1280, height: 720 }, screens: 1, index: 1, displayId: 1, frame: 1, look: look.slice(), dataUrl: 'data:full' });
  r.screen.part = async () => 'data:part';
  r.pc = desktop(r, screens, { start: 'desk', paint: () => {} });
  r.errors = [];
  r.agent.on('error', (e) => r.errors.push(e.message));
  r.ended = async (ms = 9000) => {
    for (let i = 0; i < ms / 5 && r.agent.running; i++) await sleep(5);
    assert.ok(!r.agent.running, 'the job should have finished');
  };
  r.do = async (ask, ...replies) => {
    r.script.push(...replies.map((x) => (typeof x === 'string' ? { text: `${x}\n` } : { ...x, text: `${x.text}\n` })));
    await r.talk.submit(ask);
    await r.ended();
  };
  r.seen = (i) => JSON.stringify(r.requests.at(i).input.filter((x) => x.role !== 'developer'));
  r.fresh = () => r.requests.map((q) => !q.previous_response_id);
  return r;
}

/** Three people who have written, and what they get. */
function post(t, r) {
  const mails = ['Ann', 'Ben', 'Cleo'].map((n, i) => ({ uid: i + 1, date: 1e12, from: { name: n, address: `${n.toLowerCase()}@example.com` }, to: [], subject: 'Friday?', text: 'Will you come?' }));
  const sent = [];
  const box = { list: async (q) => mails.filter((m) => !q.words || m.text.includes(q.words)), read: async (ref) => ({ text: mails.find((m) => m.uid === ref.uid).text, files: [] }), send: async (d) => void sent.push(d) };
  const mail = new Mail({ accounts: () => [{ id: 'a', name: 'Mail', address: 'me@example.org', box }] });
  mailPack.link = { mail, calendars: null, tools: { find() {}, lore: () => ({ line: '', keys: [] }) }, has: (k) => k === 'mail', count: () => 1, recent: () => false };
  t.after(() => (mailPack.link = null));
  r.agent.on('approval', (a) => a && setTimeout(() => r.agent.answer(!/\bto Ben\b/.test(a.question)), 5));
  return sent;
}

const gone = () => Object.assign(new Error("Can't reach OpenAI. Check your internet connection."), { code: 'network' });

// --- the connection ----------------------------------------------------------------------------
test('a job in the middle waits for the internet to come back instead of ending', async (t) => {
  const r = at(t), { socket } = r.agent, states = [];
  let lost = 0;
  socket.ready = async () => { if (r.requests.length === 1 && lost++ < 1) throw gone(); };
  r.agent.on('state', (_s, why) => states.push(why));
  await r.do('write the report and save it', 'plan Write | Save\nkey ctrl+a', 'step 2\nkey ctrl+s\ndone It is saved.');
  assert.deepEqual(r.errors, []);
  assert.equal(r.captions.at(-1), 'It is saved.');
  assert.ok(states.includes('Waiting for the internet'));
});

test('while he waits for the internet he can be stopped, and new words are not lost', async (t) => {
  const r = at(t), { socket } = r.agent;
  let down = false;
  socket.ready = async () => { if (down) throw gone(); };
  r.script.push({ text: 'key ctrl+a\n' }, { text: 'done Both are done.\n' });
  const { create } = socket;
  socket.create = (...a) => create(...a).then((x) => ((down = r.requests.length === 1), x));
  await r.talk.submit('write the report and save it');
  await sleep(150);
  assert.ok(r.agent.running && down);
  await r.talk.submit('and print it as well');
  await sleep(50);
  await r.talk.submit('in colour please');
  down = false;
  await r.ended();
  assert.match(r.seen(-1), /print it as well/);
  assert.match(r.seen(-1), /in colour please/);

  const q = at(t);
  q.agent.socket.ready = async () => { throw gone(); };
  await q.talk.submit('write the report and save it');
  await sleep(50);
  assert.ok(q.agent.running);
  q.agent.halt();
  await q.ended(300);
  assert.deepEqual(q.errors, []);
});

test('a fault at OpenAI in the middle of a job passes without the user noticing', async (t) => {
  const r = at(t), { socket } = r.agent, { create } = socket;
  let faults = 0;
  socket.create = async (...a) => {
    if (r.requests.length === 1 && !faults++) throw Object.assign(new Error('The server had an error'), { code: 'server_error' });
    return create(...a);
  };
  await r.do('write the report and save it', 'key ctrl+a', 'key ctrl+s\ndone It is saved.');
  assert.equal(faults, 2);
  assert.deepEqual(r.errors, []);
  assert.equal(r.captions.at(-1), 'It is saved.');
});

test('when a job does break off, “go on” finds out what was done and what was planned', async (t) => {
  const r = at(t), { socket } = r.agent, { create } = socket;
  const sent = post(t, r);
  let broken = false;
  socket.create = async (...a) => {
    if (r.requests.length === 1 && !broken) throw ((broken = true), Object.assign(new Error('Your OpenAI account is out of credit.'), { code: 'quota' }));
    return create(...a);
  };
  await r.do('send Ann and Cleo a mail that I will come', 'plan Ann | Cleo\nmail send Ann | Friday | I will come');
  assert.deepEqual(r.errors, ['Your OpenAI account is out of credit.']);
  await r.do('go on', 'mail send Cleo | Friday | I will come\ndone Both have it.');
  assert.match(r.seen(-1), /broke off.*not finished.*not to be repeated: mail send Ann.*The plan was Ann \| Cleo/);
  assert.equal(sent.length, 2);
});

// --- a question of his --------------------------------------------------------------------------
test('a short answer to his question finds the job, the plan and the page as they were', async (t) => {
  const r = at(t);
  await r.do('compare the offers in this window and write to Ann about the best', 'plan Read | Choose | Write\nread', { text: 'step 2\nask Two or four?', tokens: 12000 });
  const before = r.plans.length;
  await r.do('the second one', 'step 3\nkey ctrl+s\ndone Ann has it.');
  assert.deepEqual(r.fresh(), [true, false, false], 'what he read is still there');
  assert.match(r.agent.wish, /compare the offers.*the second one/);
  assert.ok(r.plans.slice(before).some((p) => p?.at === 3), 'the plan is on the bar again');
  // A new request after a finished job is a new job.
  await r.do('write a poem about the lake in this window', 'write The lake is still.\ndone There it is.');
  assert.equal(r.agent.wish, 'write a poem about the lake in this window');
  assert.doesNotMatch(r.seen(-1), /compare the offers/);
  assert.equal(r.agent.steps, null);
});

// --- a fresh page in the middle -----------------------------------------------------------------
test('after a fresh page he knows which mails have gone, and has his memory of the user again', async (t) => {
  const r = at(t), sent = post(t, r);
  r.agent.lore.push(({ fresh }) => (fresh ? 'Known: the lake house is called Fern.' : ''));
  await r.do('send Ann, Ben and Cleo a mail that I will come', 'mail send Ann | Friday | I will come\nkey ctrl+a', { text: 'mail read 1\nkey ctrl+b', tokens: 17000 }, { text: 'note Ann has hers\nkey ctrl+i', tokens: 17000 }, 'done Ann has it.');
  const turned = r.requests.findLastIndex((q) => !q.previous_response_id);
  assert.ok(turned > 0, 'the page was turned');
  assert.match(r.seen(turned), /not to be repeated: mail send Ann \| Friday/);
  assert.match(r.seen(turned), /read again what you still need/);
  assert.match(r.seen(turned), /called Fern/);
  assert.equal(sent.length, 1);
});

test('a long note is kept whole, and he is told when one is too long', async (t) => {
  const r = at(t);
  await r.do('list the prices', `note ${'offer 1 costs 200; '.repeat(40)}LAST\nkey ctrl+a`, `note ${'x'.repeat(2000)}\nkey ctrl+b`, 'done There they are.');
  assert.match(r.agent.facts[0], /LAST$/);
  assert.match(r.seen(-2), /note was too long/); // the last one is about the “done”, as nothing has changed on the screen
});

// --- a no ---------------------------------------------------------------------------------------
test('a no to one of three mails names that one, and the third is still sent', async (t) => {
  const r = at(t), sent = post(t, r), did = [];
  r.agent.on('did', (d) => did.push(d.line));
  await r.do('send Ann, Ben and Cleo a mail that I will come', 'mail send Ann | Friday | Yes\nmail send Ben | Friday | Yes\nmail send Cleo | Friday | Yes\ndone All three have it.', 'mail send Cleo | Friday | Yes\ndone Ann and Cleo have it.');
  assert.match(r.seen(1), /Ran 1 command\..*said no to “Send “Friday” to Ben.*was not done.*Do what else they asked for/);
  assert.deepEqual(sent.map((m) => m.everyone.join()), ['ann@example.com', 'cleo@example.com']);
  assert.ok(!did.some((l) => /Ben/.test(l)), 'what was refused does not count as done');
  assert.ok(!r.agent.made.some((l) => /Ben/.test(l)));
});

// --- ways that lead nowhere ----------------------------------------------------------------------
test('work that leaves the screen alone is not taken for going round in circles', async (t) => {
  const r = at(t);
  post(t, r);
  await r.do('read me the mails from Ann, Ben and Cleo', 'mail list', 'mail read 1', 'mail read 2', 'mail read 3', 'press Nowhere', 'done They all ask about Friday.');
  assert.match(r.seen(-1), /press Nowhere.*failed/);
  assert.ok(!r.requests.some((_, i) => /round in circles/.test(r.seen(i))));
});

test('the same look-up again is pointed out, waiting for something is not', async (t) => {
  const r = at(t);
  post(t, r);
  await r.do('find the mail about the boat', 'mail search boat', 'mail search boat', 'done There is none.');
  assert.doesNotMatch(r.seen(1), /exactly this before/);
  assert.match(r.seen(2), /You did exactly this before, and it gave the same/);
  const q = at(t);
  await q.do('tell me when the notes change', 'wait 0.01\nread', 'wait 0.01\nread', 'done No change.');
  assert.ok(!q.requests.some((_, i) => /exactly this before/.test(q.seen(i))));
});

// Other words each time: the same thing in the way three times is enough, see the test after the next one.
const EXPORTS = ['Export', 'Save as', 'Download', 'Share', 'Send a copy', 'Print', 'Publish', 'Convert', 'Hand over', 'Archive'];
test('after six tries he is told to stop, and after eight the user is asked', async (t) => {
  const r = at(t);
  r.script.push(...EXPORTS.map((name) => ({ text: `press ${name}\n` })));
  await r.talk.submit('find and press the export button');
  await r.ended(30000);
  assert.equal(r.requests.length, 8);
  assert.match(r.seen(6), /Stop trying: finish with done/);
  assert.match(r.captions.at(-1), /tried this 8 times.*Should I keep trying\?/);
  assert.equal(r.efforts().at(-1), 'low', 'thinking longer has not helped');
});

test('giving up after six tries is accepted', async (t) => {
  const r = at(t);
  await r.do('find and press the export button', ...EXPORTS.slice(0, 6).map((name) => `press ${name}`), 'done I could not find an export button here.');
  assert.match(r.captions.at(-1), /could not find an export/);
});

test('the same press that is not there is enough after three, and the user is asked after two more', async (t) => {
  const r = at(t);
  r.script.push(...Array.from({ length: 20 }, () => ({ text: 'press Export\n' })));
  await r.talk.submit('find and press the export button');
  await r.ended(30000);
  assert.doesNotMatch(r.seen(2), /Stop trying/);
  assert.match(r.seen(3), /“Export” is in the way and has not worked 3 times.* Stop trying: finish with done/);
  assert.equal(r.requests.length, 5);
  assert.match(r.captions.at(-1), /tried this several times.*Should I keep trying\?/);
  const q = at(t);
  await q.do('find and press the export button', ...Array(3).fill('press Export'), 'done I could not find an export button here.');
  assert.match(q.captions.at(-1), /could not find an export/);
});

test('words that are not in a short text are answered with the text', async (t) => {
  const r = at(t);
  await r.do('what is the price here', 'read for price', 'done It does not say.');
  assert.match(r.seen(1), /Nothing here has “price” in it. All it says.*my notes/);
});

// --- what is offered when -------------------------------------------------------------------------
test('mail, dates, files and web are offered for the many ways to ask, and not otherwise', (t) => {
  mailPack.link = { has: () => true, recent: () => false };
  diskPack.disk = {};
  t.after(() => ((mailPack.link = null), (diskPack.disk = null)));
  const offered = (text) => notesFor({ text }).map((n) => n.key).filter((k) => /^(?:connections|calendar|disk|library|web|skills)\.js$/.test(k));
  for (const [key, asks] of Object.entries({
    'connections.js': ['let Dana know that I am running late', 'send Dana the numbers', 'tell my boss I will be late', 'drop Ann a line about Friday', 'who has written to me about the boat', 'find the confirmation from the airline', 'forward the invoice to accounting'],
    'calendar.js': ['put the dentist on Friday at 3', 'block two hours for writing tomorrow', 'plan a trip on a day when I have time', 'what does my week look like', 'cancel my 3 o’clock'],
    'disk.js': ['back up my thesis to the usb stick', 'give my scans proper names', 'put the invoices in a folder per month'],
    'library.js': ['when does my passport expire', 'how much was the last energy bill', 'find the contract with Miller and tell me the notice period'],
    'web.js': ['find out which phone is best', 'plan a trip to Rome', 'research electric cars and write a summary'],
    'skills.js': ['do it the way I showed you'],
  })) for (const ask of asks) assert.ok(offered(ask).includes(key), `${key} for “${ask}”`);
  for (const ask of ['click the blue button', 'skip forward ten seconds', 'order the rows by date', 'find the word budget here', 'clean up this table and remove the duplicates', 'let me know when it is done', 'move this window to the left', 'press send', 'tell me a joke']) assert.deepEqual(offered(ask), [], ask);
});

test('a job by words begins without a picture and without the guide of what is in front', async (t) => {
  const r = at(t);
  post(t, r);
  await r.do('read the mail from Ann', 'mail list', 'done She asks about Friday.');
  assert.ok(!r.requests.some((_, i) => /data:full|Guide\. Notepad/.test(r.seen(i))));
  assert.match(r.seen(0), /mail list/);
  const byWords = (text) => PACKS.some((p) => p.noScreen?.test(text) && p.when.test(text));
  for (const ask of ['open the mail from Ann', 'put these numbers in the sheet and mail them', 'answer this mail', 'read the mail on the screen']) assert.ok(!startsElsewhere(ask, { front: 'Notes', byWords }), ask);
});
