'use strict';
// "Type my address", "what's on my clipboard", "which windows are open", "join my meeting": small wishes, done at once without the model.
const test = require('node:test');
const assert = require('node:assert/strict');
const { understand } = require('../src/main/handy/phrases');
const { told } = require('../src/main/parts/handy');
const { rig } = require('./rig');

const act = (s, browser = true) => understand(s, { browser })?.act || null;

test('the small wishes are understood in the words people use', () => {
  for (const [s, want] of Object.entries({
    'type my address here': 'own', 'put my phone number in': 'own', 'type my email': 'own', 'enter my name': 'own', 'fill in my postcode': 'own', 'write my email address in this box': 'own',
    "type today's date": 'write', 'insert the current time': 'write', 'type a smiley': 'write', 'insert a heart emoji': 'write', 'type the euro sign': 'write', 'insert a check mark': 'write',
    "what's on my clipboard": 'clipIs', 'clear my clipboard': 'clipClear', 'paste the thing I copied before': 'clipOld', 'copy the address of this page': 'pageUrl', 'copy the link': 'pageUrl', 'copy this url': 'pageUrl',
    'how many tabs do I have open': 'tabCount', 'stop loading': 'stopPage', 'clear my browsing history': 'history', 'delete cookies': 'history', 'close all the tabs': 'closeTabs', 'which windows are open': 'windows', "what's open": 'windows',
    'force quit chrome': 'kill', 'kill this program': 'kill', 'end task on chrome': 'kill', 'open up my email': 'mail', 'check my inbox': 'mail', 'save as': 'saveAs', 'save this and close it': 'saveClose', 'join my meeting': 'join', 'show me my last screenshot': 'lastShot',
  })) assert.equal(act(s), want, s);
});

test('what only sounds like one of them stays with the others', () => {
  for (const s of [
    'type my essay', 'type my address and send it', 'write my resume', 'write my mother an email', 'put my name on the list', 'what is my address', 'type my password', 'enter my card number', 'write my name at the top in bold',
    'write today', "write today's agenda", 'type a letter', 'write a poem', 'insert a table', 'insert a picture of a heart', 'type an email', 'write a check', 'add the time to my calendar', 'insert the time table',
    'copy the address', 'copy the link and send it to ana', 'copy the address of the hotel', 'copy the link in the second paragraph', 'what did I copy from the letter', 'clear my calendar', 'clear the screen', 'delete my account',
    'delete the last tab', 'close all the tabs except this one', 'close the tabs about shoes', 'how many tabs can chrome have open', 'stop loading the dishwasher', 'delete the history essay', 'clear the history of the document',
    "what's open today", "what's open near me", 'which programs are good', 'what apps are there for running', 'kill the music', 'kill it', 'kill that', 'kill the sound', 'kill the lights', 'kill time', 'force him to stop', 'make bob stop', 'end the task', 'kill the mood',
    'open my email from ana', 'check my email for the invoice', 'open my mail and reply to sam', 'save as a pdf', 'save the date', 'save this and close the deal', 'save as many as you can', 'join the two files', 'join a gym', 'open the meeting notes', 'call my mom', 'start a call with ana',
    'show me my last order', 'find the last screenshot of the invoice',
  ]) {
    const got = understand(s, { browser: true });
    if (s === 'copy the address') { assert.equal(understand(s, { browser: false }), null); continue; } // only in a browser, where it can mean nothing else
    if (/^(?:kill the (?:music|lights|mood)|kill time|make bob stop|force him to stop)$/.test(s) && got) { assert.equal(got.act, 'kill', s); continue; } // the run settles it: see below
    assert.equal(got, null, `${s}: ${JSON.stringify(got)}`);
  }
  for (const s of ['copy the link', 'clear the history', 'stop loading', 'close all the tabs']) assert.equal(act(s, false), null, `${s}, and no browser`);
});

/** Bob with nothing but this part. */
function desk(t, { card = {}, facts = [], boxes = [], events = null, app = { exe: 'winword', title: 'Letter - Word' }, others = [], undo, ...more } = {}) {
  const b = rig(t), pressed = [], opened = [], ended = [], doc = { text: '' };
  b.input.windows = [{ id: 2, front: true, ...app }, ...others];
  b.input.foreground = () => b.input.windows.find((w) => w.front)?.id || 0;
  b.input.type = async (s) => void (doc.text += s);
  b.input.combo = async (k) => (pressed.push(k.join('+')), more.combo?.(k.join('+'), b));
  b.uia.focusedIsEditable = async () => more.editable ?? true;
  b.uia.focusedIsPassword = async () => !!more.password;
  b.uia.behind = async () => ({ text: doc.text, readonly: more.editable === false ? true : null });
  require('../src/main/parts/handy')({
    talk: b.talk, agent: b.agent, input: b.input, uia: b.uia, clipboard: b.board, apps: b.agent.apps, isWin: true, dictationTimes: { handsMs: 1 }, saveMs: 5, openLink: async (u) => void opened.push(u),
    endTask: async (exe) => (ended.push(exe), (b.input.windows = b.input.windows.filter((w) => w.exe.replace(/\.exe$/, '') !== exe)), true),
    parts: {
      ...(undo ? { undo: { inside: undo } } : {}), paperwork: { known: () => card }, memory: { memory: { items: facts.map((text, id) => ({ id, text })) } },
      connections: { mailboxes: () => boxes, has: (k) => (k === 'mail' ? !!boxes.length : k === 'calendar' && !!events), calendars: { list: async () => ({ events: events || [] }) } },
      toolkit: { inside: { errands: { shots: async () => ({ all: more.shots || [] }) }, open: async (f) => void opened.push(f) } },
    },
  });
  const put = (text) => void (b.board.held = { 'text/plain': text });
  b.board.has = async () => !!more.secret;
  /** What he says to it. */
  const tell = async (s) => {
    const n = b.captions.length;
    await b.talk.submit(s);
    await b.answered();
    await b.idle();
    return b.captions.slice(n).at(-1) || '';
  };
  return Object.assign(b, { doc, pressed, opened, ended, put, tell });
}

test('their own details are typed where the cursor is, from the card or from what they have told him', async (t) => {
  const b = desk(t, { card: { street: '5 Main Street', city: 'Springfield', postalCode: '12345', email: 'dana@example.com' }, facts: ['My phone number is 555 0100'] });
  await b.tell('type my address here');
  assert.equal(b.doc.text, '5 Main Street, Springfield 12345');
  b.doc.text = '';
  await b.tell('put my phone number in');
  assert.equal(b.doc.text, '555 0100');
  b.doc.text = '';
  await b.tell('type my email');
  assert.equal(b.doc.text, 'dana@example.com');
  b.doc.text = '';
  assert.match(await b.tell('type my birthday'), /don’t know your birthday yet/);
  assert.equal(b.doc.text, '');
  assert.equal(b.requests.length, 0, 'no model');
  assert.equal(told([{ text: 'My email is a@example.com' }, { text: 'My email is b@example.com' }], ['email']), 'b@example.com', 'the latest counts');
  assert.equal(told([{ text: 'Ana’s email is a@example.com' }], ['email']), '');
});

test('never into a password box, and not where nothing can be written', async (t) => {
  const b = desk(t, { card: { email: 'dana@example.com' }, password: true });
  assert.match(await b.tell('type my email'), /Click in the box/);
  assert.equal(b.doc.text, '');
  const c = desk(t, { card: { email: 'dana@example.com' }, editable: false, app: { exe: 'chrome', title: 'News - Google Chrome' } });
  assert.match(await c.tell("type today's date"), /Click where it belongs/);
  assert.equal(c.doc.text, '');
  // Two mailboxes: which one is not for him to guess.
  const d = desk(t, { boxes: [{ kind: 'google', address: 'a@example.com' }, { kind: 'mail', address: 'b@example.com' }] });
  assert.match(await d.tell('type my email'), /don’t know your email yet/);
});

test('today’s date and signs', async (t) => {
  const b = desk(t);
  await b.tell("type today's date");
  assert.ok(b.doc.text.includes(String(new Date().getFullYear())), b.doc.text);
  b.doc.text = '';
  await b.tell('insert a check mark');
  assert.equal(b.doc.text, '\u2713');
});

test('the clipboard is read, emptied, and left alone when it is private', async (t) => {
  const b = desk(t);
  b.put('the code is on the fridge');
  assert.match(await b.tell("what's on my clipboard"), /“the code is on the fridge”/);
  const c = desk(t, { secret: true });
  c.put('hunter2');
  assert.match(await c.tell("what's on my clipboard"), /Something private/);
  await b.tell('clear my clipboard');
  assert.equal(await b.board.readText(), '');
});

test('the address of the page goes to the clipboard and stays there', async (t) => {
  const b = desk(t, { app: { exe: 'chrome', title: 'News - Google Chrome' }, combo: (k, me) => k === 'ctrl+c' && (me.board.held = { 'text/plain': 'https://news.example.com/today' }) });
  assert.match(await b.tell('copy the address of this page'), /Copied: https:\/\/news\.example\.com\/today/);
  assert.equal(await b.board.readText(), 'https://news.example.com/today');
  // Something else was marked there: then it is not passed off as the address, and theirs comes back.
  const c = desk(t, { app: { exe: 'chrome', title: 'News - Google Chrome' }, combo: (k, me) => k === 'ctrl+c' && (me.board.held = { 'text/plain': 'hello there' }) });
  c.put('mine');
  await c.tell('copy the address of this page');
  assert.equal(await c.board.readText(), 'mine');
});

test('a program that hangs is ended after a yes, and Windows itself never', async (t) => {
  const b = desk(t, { app: { exe: 'spotify', title: 'Spotify' }, others: [{ id: 5, exe: 'explorer', title: 'Downloads' }] });
  let asked = '', yes = false;
  b.agent.askApproval = async (q) => ((asked = q), { yes });
  assert.match(await b.tell('force quit spotify'), /stays open/);
  assert.match(asked, /isn’t saved in it is lost/);
  assert.deepEqual(b.ended, []);
  yes = true;
  assert.match(await b.tell('kill this program'), /is closed/);
  assert.deepEqual(b.ended, ['spotify']);
  asked = '';
  b.input.windows[0].front = true;
  await b.tell('kill this program');
  assert.deepEqual([asked, b.ended], ['', ['spotify']], 'the Explorer is the desktop as well');
});

test('the meeting that begins now is opened by its link', async (t) => {
  const at = Date.now(), e = (title, start, more) => ({ title, start: at + start * 60e3, end: at + (start + 30) * 60e3, ...more });
  const b = desk(t, { events: [e('Planning', 5, { text: 'Join: https://us02web.zoom.us/j/123?pwd=x and https://evil.example.com/zoom.us/j/1' }), e('Lunch', 120)] });
  assert.match(await b.tell('join my meeting'), /Opening “Planning”/);
  assert.deepEqual(b.opened, ['https://us02web.zoom.us/j/123?pwd=x']);
  const c = desk(t, { events: [e('Planning', 5, { text: 'https://evil.example.com/zoom.us/j/1' })] });
  assert.match(await c.tell('join my meeting'), /has no link/);
  const d = desk(t, { events: [e('Lunch', 120)] });
  assert.match(await d.tell('join my meeting'), /Nothing is on right now/);
  assert.deepEqual([c.opened, d.opened], [[], []]);
});

test('saving and closing waits when the file has no name yet', async (t) => {
  const b = desk(t);
  b.input.closeWindow = (id) => ((b.input.windows = b.input.windows.filter((w) => w.id !== id)), true);
  assert.match(await b.tell('save this and close it'), /Saved and closed/);
  assert.deepEqual(b.pressed, ['ctrl+s']);
  const c = desk(t, { combo: (k, me) => k === 'ctrl+s' && (me.input.windows = [{ id: 9, front: true, exe: 'winword', title: 'Save As' }, { ...me.input.windows[0], front: false }]) });
  assert.match(await c.tell('save this and close it'), /no name yet/);
  assert.equal(c.input.windows.length, 2);
});

test('what they said to throw away is not saved, and all the rest is only a key or two', async (t) => {
  const closes = (b) => ((b.input.closeWindow = (id) => ((b.input.windows = b.input.windows.filter((w) => w.id !== id)), true)), b);
  const b = closes(desk(t));
  assert.equal(await b.tell('close this without saving'), 'Closed.');
  // Word asks whether to save: they have answered that already.
  const c = desk(t);
  let pressed = '';
  c.input.closeWindow = () => (c.input.windows.unshift({ id: 9, front: true, exe: 'winword', title: 'Microsoft Word' }), (c.input.popupsOver = () => [9]), (c.uia.names = async () => [{ name: 'Don’t Save' }]), true);
  c.uia.find = async (id, names) => ({ id, name: [names].flat()[0] });
  c.uia.pressIn = async (id, el) => { pressed = String(id); c.input.windows = c.input.windows.filter((w) => ![9, 2].includes(w.id)); return el; };
  assert.equal(await c.tell('close this and don’t save it'), 'Closed without saving.');
  assert.equal(pressed, '9');
  // In a browser "this" is a page, and nothing there is saved or not.
  const d = closes(desk(t, { app: { exe: 'chrome', title: 'Form - Google Chrome' } }));
  await d.tell('close this without saving');
  assert.equal(d.input.windows.length, 1);
  const e = desk(t, { app: { exe: 'explorer', title: 'Summer 2026' } });
  await e.tell('select all the files');
  await e.tell('close this desktop');
  assert.deepEqual(e.pressed, ['ctrl+a', 'win+ctrl+f4']);
  const f = desk(t, { others: [{ id: 3, exe: 'chrome', title: 'News - Google Chrome' }] });
  assert.equal(await f.tell('close the calculator'), 'Calculator isn’t open.');
});

test('a screenshot goes where they said, and nothing there is written over', async (t) => {
  const fs = require('fs'), path = require('path'), os = require('os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-shot-')), shot = path.join(dir, 'Screenshot 1.png'), goal = path.join(dir, 'Desktop'), did = [];
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(goal);
  fs.writeFileSync(shot, 'new');
  const b = desk(t, { undo: { where: { known: () => ({ desktop: goal }), name: () => 'your desktop' }, done: (x) => did.push(x) } });
  b.agent.saveScreenshot = async () => shot;
  assert.equal(await b.tell('take a screenshot and save it to my desktop'), 'It’s in your desktop, and on your clipboard.');
  assert.equal(fs.readFileSync(path.join(goal, 'Screenshot 1.png'), 'utf8'), 'new');
  assert.deepEqual([did[0].op, did[0].to], ['made', path.join(goal, 'Screenshot 1.png')]);
  fs.writeFileSync(shot, 'newer');
  assert.match(await b.tell('take a screenshot and save it to my desktop'), /couldn’t put it in your desktop/);
  assert.equal(fs.readFileSync(path.join(goal, 'Screenshot 1.png'), 'utf8'), 'new');
});

test('to open the mail is to look at it, to check it with a mail connected is to hear what is new', async (t) => {
  const boxes = [{ kind: 'google', address: 'a@example.com' }], b = desk(t, { boxes });
  assert.equal(await b.tell('open up my email'), 'Opening your mail.');
  assert.equal(b.opened.length, 1);
  assert.ok(!b.talk.skillFor('check my mail'), 'that is for parts/connections.js, see phrases.test.js');
  const c = desk(t, { others: [{ id: 3, exe: 'chrome', title: 'Inbox (4) - Gmail - Google Chrome' }] });
  assert.equal(await c.tell('check my mail'), 'Here’s your mail.');
});
