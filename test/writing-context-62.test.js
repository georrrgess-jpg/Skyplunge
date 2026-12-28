'use strict';
// Exercise the real request boundary and COM worker against synthetic text
// ranges. No desktop, keyboard, clipboard, network or user files are needed.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Uia } = require('../src/main/uia');
const { protect } = require('../src/main/private-view');
const { context, MAX } = require('../src/main/writing/context');
const { pretend } = require('./pretend-uia');

const EDIT = 50004, DOC = 50030;
const suggestion = { suggest: true };
const at = (words, index = words.length) => ({ words, from: index, to: index });
function fixture(t, exe = 'notepad') {
  const win = { id: 1n, title: 'Draft', exe, front: true };
  const calls = [], reads = [], popups = [];
  const field = { name: 'Text editor', type: EDIT, x: 500, y: 350, w: 800, h: 300, focused: true,
    runtime: [3, 4], fixedText: false, ...at('A short note for tomorrow'), caret: [210, 240, 0, 19],
    onRead: (...args) => reads.push(args) };
  Object.assign(pretend, { things: [field], pid: 50, foreground: 1, hiddenWindow: null });
  const state = { win, field, calls, reads, popups, pid: 50, hwnd: 1 };
  const raw = {
    frontWindow: () => win, foreground: () => state.hwnd, pidOf: () => state.pid, exeOfWindow: () => win.exe,
    ownWindow: () => false, programOf: () => ({ pid: state.pid, path: 'C:\\Fixture\\' + win.exe + '.exe' }),
    windowInfo: () => ({ x: 0, y: 0, width: 1000, height: 900, scale: 1.5 }), popupsOver: () => popups,
  };
  const uia = new Uia({ native: false, slow: true });
  Object.assign(uia, { desk: raw, ready: true, quiet: true, worker: {
    postMessage(m) {
      calls.push(m);
      state.before?.();
      const response = pretend.ask(m);
      state.after?.();
      uia.pending.get(m.id).answer(response);
    },
  } });
  const ctx = { isWin: true, input: { raw }, uia };
  t.after(() => {
    assert.equal(pretend.strings, 0);
    assert.equal(pretend.arrays, 0);
    assert.deepEqual(pretend.did, []);
  });
  return Object.assign(state, { raw, uia, ctx, read: (options) => context(ctx, options) });
}

function gmail(t) {
  const s = fixture(t, 'chrome');
  s.win.title = 'Inbox - Gmail - Google Chrome';
  const url = 'https://mail.google.com/mail/u/0/#inbox';
  const tab = { type: 50019, name: 'Inbox', x: 200, y: 20, w: 180, h: 22, runtime: [1, 2], selected: true };
  const bar = { type: EDIT, name: 'Address and search bar', x: 500, y: 72, w: 700, h: 25, runtime: [1, 3], value: url.slice(8) };
  const page = { type: DOC, name: 'Inbox', x: 500, y: 510, w: 1000, h: 780, runtime: [1, 4], value: url };
  Object.assign(s.field, { name: 'Message Body', in: page });
  pretend.things.unshift(tab, bar, page);
  return Object.assign(s, { tab, bar, page });
}

test('one scout request returns only the paragraph before the caret and a stable runtime', async (t) => {
  const s = fixture(t);
  Object.assign(s.field, at('Older\r\nA line  after', 15));
  const r = await s.read(suggestion);
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].kind, 'writing');
  assert.equal(s.calls[0].letters, 2000);
  assert.deepEqual(s.reads.map(([start, end]) => [start, end]), [[7, 15]]);
  assert.deepEqual(r, { hwnd: 1n, pid: 50, app: 'notepad', field: 'document', exe: 'notepad', id: '3.4',
    name: 'Text editor', type: EDIT, window: 'App', text: 'A line  ', readonly: false, password: false,
    caret: { x: 210, y: 240, w: 1, h: 19 } });
  assert.equal((await s.uia.focused({ identity: true })).runtime, r.id);
  Object.assign(s.field, { ...at('Next line'), caret: [240, 245, 1, 20] });
  assert.equal((await s.read()).id, r.id);
  assert.equal((await s.read({ letters: 4 })).text, 'line');
  assert.deepEqual([s.field.from, s.field.to], [9, 9]);
});

test('optional edit evidence stays within the field and uses actual movement, not endpoint ordering', async (t) => {
  const s = fixture(t), read = () => s.uia.writing(1, { suggest: true, position: true });
  Object.assign(s.field, { ...at('Earlier\r\nAlpha beta\r\nLater', 14), orderOnly: true });
  const first = await read();
  assert.deepEqual([first.text, first.after, first.line], ['Alpha', ' beta', 9]);
  assert.deepEqual(s.reads.map(([start, end]) => [start, end]), [[9, 14], [14, 21]]);
  assert.deepEqual([s.field.from, s.field.to], [14, 14]);
  assert.doesNotMatch(JSON.stringify(first), /Earlier|Later/);
  assert.equal(Object.hasOwn(await s.uia.writing(1), 'after'), false);
  Object.assign(s.field, at('Earlier\r\nAlphax beta\r\nLater', 15));
  const typed = await read();
  assert.equal(typed.after, first.after);
  assert.equal(typed.line, first.line);
  s.field.from = s.field.to = 16;
  assert.notEqual((await read()).after, first.after);
  Object.assign(s.field, at('Earlier\r\nOther\r\nAlpha beta', 21));
  assert.notEqual((await read()).line, first.line);
  Object.assign(s.field, { ...at('Earlier\r\nAlpha beta\r\nLater', 14), coarse: true });
  const coarse = await read();
  assert.deepEqual([coarse.line, coarse.text, coarse.after], [null, 'Alpha', ' beta']);
  s.field.coarse = false;
  Object.assign(s.field, at('X' + 'a'.repeat(31) + '😀' + 'b'.repeat(99), 1));
  assert.equal((await read()).after, 'a'.repeat(31));
  Object.assign(s.field, at('End'));
  assert.equal((await read()).after, '');
  assert.equal((await read()).line, 0);
  s.field.noDocument = true;
  assert.equal((await read()).line, null);
  s.field.noDocument = false;
  const long = 'a'.repeat(65536) + '\n';
  Object.assign(s.field, at(long + 'second'));
  assert.equal((await read()).line, null);
  Object.assign(s.field, at('Your credit card number', 6));
  assert.equal(await read(), null);
});

test('a parent turning private after the prefix prevents even the optional second read', async (t) => {
  const s = fixture(t);
  Object.assign(s.field, at('Hello world', 5), { in: { type: 50026 } });
  s.field.onRead = () => { s.field.in.own = 'paymentCard'; s.reads.push(true); };
  assert.equal(await s.uia.writing(1, { position: true }), null);
  assert.deepEqual(s.reads, [true]);
});

test('short suffixes stay bounded across Unicode, coarse paragraph units and empty lines', async (t) => {
  const s = fixture(t);
  s.field.coarse = true;
  for (const delimiter of ['\r', '\n', '\r\n', '\v', '\u2028', '\u2029', '\ufffc']) {
    Object.assign(s.field, at('Earlier' + delimiter + ' next '));
    assert.equal((await s.read()).text, ' next ');
  }
  Object.assign(s.field, at('Earlier\n'));
  assert.equal((await s.read()).text, '');
  Object.assign(s.field, at('x😀z'));
  assert.equal((await s.read({ letters: 2 })).text, 'z');
  Object.assign(s.field, at('q'.repeat(MAX + 50)));
  assert.equal((await s.read({ letters: 1e6 })).text.length, MAX);
  assert.equal((await s.read({ letters: 0 })).text, '');
  for (const letters of [-1, 1.5, Infinity, '3']) assert.equal(await s.read({ letters }), null);
});

test('caret geometry is physical, including negative monitor coordinates, or absent', async (t) => {
  const s = fixture(t);
  Object.assign(s.field, { x: -600, y: -350, caret: [], lastRect: [-700, -380, 11, 22] });
  assert.deepEqual((await s.read(suggestion)).caret, { x: -689, y: -380, w: 1, h: 22 });
  s.field.lastRect = [];
  for (const caret of [[], [0, 0, 0, 12], [-700, -380, 1, 0], [-700, -380, 1, NaN], Array(8).fill(1)]) {
    s.field.caret = caret;
    assert.equal((await s.read()).caret, null);
    assert.equal(await s.read(suggestion), null);
  }
});

test('unknown, protected, disabled, selected or ambiguous controls yield no text reads', async (t) => {
  const s = fixture(t), original = { ...s.field };
  for (const changes of [
    { type: 50020 }, { runtime: [] }, { password: true }, { off: true }, { away: true }, { focused: false },
    { state: 0x20000000 }, { state: 0x40 }, { value: 'not accessible', fixedText: true }, { fixedText: undefined },
    { ranges: 0 }, { ranges: 2 }, { from: 0 }, { name: 'Password' }, { name: 'Card number' },
    { own: 'creditCardNumber' }, { help: 'Enter a security code' }, { in: { type: 50026, password: true } },
    { in: { type: 50026, name: 'Payment' } }, { in: { type: EDIT } }, { front: true },
    { in: { type: 50026, own: 'paymentCard' } }, { in: { type: 50026, own: 'checkout' } },
    { in: { type: 50026, in: { type: 50033, help: 'Password protected' } } },
  ]) {
    pretend.things = [{ ...original, ...changes }];
    assert.equal(await s.uia.writing(1), null, JSON.stringify(changes));
  }
  assert.deepEqual(s.reads, []);
});

test('only allowed programs are considered before the first field read', async (t) => {
  const s = fixture(t);
  for (const [exe, options] of [
    ['editor'], ['word'], ['notepad++'], ['gmail'], ['winword', { allowed: ['notepad'] }],
    ['notepad', { allowed: [] }], ['winword', { blocked: ['word'] }], ['winword', { blocked: ['WINWORD.EXE'] }],
    ['chrome', { allowed: ['gmail'], blocked: ['gmail'] }], ['msedge', { blocked: ['msedge.exe'] }], ['firefox', { allowed: ['chrome'] }],
  ]) {
    s.win.exe = exe;
    assert.equal(await s.read({ suggest: true, ...options }), null);
  }
  assert.deepEqual(s.calls, []);
});

test('Outlook and everywhere else: only a box that says it holds writing, and only when its switch is on', async (t) => {
  const all = { suggest: true, allowed: ['word', 'outlook', 'gmail', 'notepad', 'other'] };
  for (const [exe, name, type, fits] of [
    ['outlook', 'Quarterly plan - Message (HTML)', DOC, true], ['olk', 'Message body, press Alt+F10 to exit', EDIT, true],
    ['outlook', 'To', EDIT, false], ['olk', 'Add a subject', EDIT, true], ['olk', 'Search', EDIT, false], ['outlook', 'Contact name', EDIT, false],
    ['slack', 'Message to design', EDIT, true], ['slack', 'From', EDIT, false], ['teams', 'Type a message', EDIT, true], ['wordpad', 'Rich text window', DOC, true],
    ['onenote', 'Page', DOC, true], ['someapp', 'Full name', EDIT, false], ['someapp', 'Amount', EDIT, false], ['someapp', '', EDIT, false],
    ['someapp', 'Card number', EDIT, false], ['someapp', 'Password', EDIT, false], ['someapp', 'Your message to the bank account number', EDIT, false],
    ['code', 'Editor', DOC, false], ['windowsterminal', 'Text area', DOC, false], ['excel', 'Text editor', EDIT, false], ['keepass', 'Notes', EDIT, false],
  ]) {
    const s = fixture(t, exe);
    Object.assign(s.field, { name, type });
    const r = await s.read(all), what = `${exe}: ${name}`;
    assert.equal(!!r, fits, what);
    if (!fits) assert.deepEqual(s.reads, [], what);
    s.calls.length = 0;
    assert.equal(await s.read({ suggest: true, allowed: ['word', 'gmail', 'notepad'] }), null, what + ' with its switch off');
    assert.deepEqual(s.calls, [], what);
    assert.equal(await s.read({ ...all, blocked: [exe + '.exe'] }), null, what + ' among the ones that never want it');
  }
});

test('on a page: mail on the web and boxes for writing, never a sign-in, a payment, a bank or a page whose switch is off', async (t) => {
  const page = (url, name = 'Message body', title = 'Page - Google Chrome') => {
    const s = gmail(t);
    s.win.title = title;
    s.page.value = url;
    s.bar.value = url.slice(8);
    s.field.name = name;
    return s;
  };
  const all = ['outlook', 'gmail', 'other'];
  for (const [url, name, allowed, app] of [
    ['https://outlook.live.com/mail/0/inbox', 'Message body, press Alt+F10 to exit', ['outlook'], 'outlook'],
    ['https://outlook.office.com/mail/', 'Message body', ['outlook'], 'outlook'],
    ['https://outlook.office.com/calendar/view', 'Message body', all, null],
    ['https://outlook.live.com/mail/0/inbox', 'Message body', ['gmail', 'other'], null],
    ['https://mail.google.com/mail/u/0/', 'Message Body', ['outlook', 'other'], null],
    ['https://www.example.org/posts/12', 'Write a comment', ['other'], 'chrome'],
    ['https://www.example.org/posts/12', 'Write a comment', ['gmail', 'outlook'], null],
    ['https://www.example.org/posts/12', 'Your name', all, null], ['https://www.example.org/posts/12', 'Card number', all, null],
    ['https://www.example.org/posts/12', 'Search', all, null], ['https://www.example.org/posts/12', '', all, null],
    ['https://www.example.org/checkout/note', 'Message', all, null], ['https://www.example.org/login', 'Message', all, null],
    ['https://www.somebank.com/contact', 'Message', all, null], ['http://www.example.org/posts/12', 'Write a comment', all, null],
    ['https://docs.google.com/document/d/1/edit', 'Document content', all, null],
  ]) {
    const s = page(url, name), r = await s.read({ suggest: true, allowed });
    assert.equal(r?.app ?? null, app, `${url} ${name}`);
    if (!app) assert.deepEqual(s.reads, [], `${url} ${name}`);
  }
  const s = page('https://www.example.org/posts/12', 'Write a comment');
  assert.equal((await s.read({ suggest: true, allowed: ['other'] })).field, 'comment');
  s.field.password = true;
  assert.equal(await s.read({ suggest: true, allowed: ['other'] }), null);
});

test('unsafe, private, busy or unverified windows never reach the scout', async (t) => {
  for (const change of [
    (s) => { s.win.minimized = true; }, (s) => { s.win.bubble = 2; }, (s) => { s.win.protected = true; },
    (s) => { s.win.title = 'Private mode'; }, (s) => { s.win.title = 'Checkout'; }, (s) => { s.win.title = 'Card details'; },
    (s) => { s.win.title = 'Protected View'; }, (s) => { s.raw.ownWindow = () => true; },
    (s) => { s.raw.programOf = () => ({ pid: 50, path: 'other.exe' }); }, (s) => { s.pid = 0; },
    (s) => { s.ctx.input.blocked = () => 'Admin'; }, (s) => { s.popups.push(42); },
    (s) => { s.ctx.input.share = { work: () => 1 }; }, (s) => { s.ctx.eyes = { locked: true }; },
    (s) => { s.hwnd = 2; }, (s) => { s.raw.pidOf = () => { throw Error('unknown'); }; },
  ]) {
    const s = fixture(t);
    change(s);
    assert.equal(await s.read(suggestion), null);
    assert.deepEqual(s.calls, []);
  }
});

test('Gmail needs a verified HTTPS document, address bar, active tab and focused mail editor', async (t) => {
  const good = gmail(t), result = await good.read(suggestion);
  assert.equal(result.app, 'gmail');
  assert.equal(result.field, 'mail');
  assert.doesNotMatch(JSON.stringify({ ...result, hwnd: String(result.hwnd) }), /mail\.google\.com|#inbox/);
  for (const change of [
    (s) => { s.bar.value = 'mail.google.com.invalid/mail'; },
    (s) => { s.page.value = s.bar.value = 'https://mail.google.com.invalid/mail'; },
    (s) => { s.page.value = s.bar.value = 'https://mail.google.com@other.example.org/mail'; },
    (s) => { s.page.value = s.bar.value = 'http://mail.google.com/mail'; },
    (s) => { s.page.value = s.bar.value = 'https://mail.google.com/payments'; },
    (s) => { s.field.in = null; }, (s) => { s.bar.in = s.page; }, (s) => { s.tab.selected = false; },
    (s) => { s.field.name = 'Search mail'; }, (s) => { s.field.name = 'To'; }, (s) => { s.field.name = ''; },
    (s) => { pretend.things.push({ ...s.page, runtime: [9] }); },
    (s) => { pretend.things.push({ ...s.tab, name: 'Incognito', type: 50000 }); },
  ]) {
    const s = gmail(t);
    change(s);
    assert.equal(await s.read(suggestion), null);
    assert.deepEqual(s.reads, []);
  }
});

test('only the focused Gmail draft may use an in-page compose dialog', async (t) => {
  const draft = () => {
    const s = gmail(t);
    const dialog = { type: 50032, name: 'New Message', dialog: true, runtime: [1, 5], x: 500, y: 500, w: 900, h: 700, in: s.page };
    pretend.things.push(dialog);
    s.field.in = dialog;
    return Object.assign(s, { dialog });
  };
  const good = draft();
  assert.equal((await good.read(suggestion)).app, 'gmail');
  Object.assign(good.dialog, { type: 50026, name: 'Compose' });
  assert.equal((await good.read()).field, 'mail');
  for (const change of [
    (s) => { s.dialog.modal = true; }, (s) => { s.dialog.name = 'Permission'; }, (s) => { s.dialog.runtime = []; },
    (s) => { s.dialog.type = 50000; },
    (s) => { s.dialog.own = 'checkout'; }, (s) => { s.dialog.help = 'Password protected'; },
    (s) => { s.dialog.in = null; }, (s) => { s.field.in = s.page; }, (s) => { s.dialog.hwnd = 1; },
    (s) => { s.field.name = 'To'; }, (s) => { s.field.name = 'Search mail'; }, (s) => { s.field.name = 'Recipients'; },
    (s) => { s.bar.value = s.page.value = 'https://example.org/mail'; },
    (s) => { s.bar.value = s.page.value = 'https://mail.google.com/other'; },
    (s) => { pretend.things.push({ ...s.dialog, runtime: [1, 6] }); },
    (s) => { pretend.things.push({ ...s.dialog, in: null, name: 'Save password?', runtime: [1, 7] }); },
    (s) => { s.field.in = { ...s.dialog, runtime: [1, 8] }; },
  ]) {
    const s = draft();
    change(s);
    assert.equal(await s.read(suggestion), null, String(change));
    assert.equal(await s.read(), null, String(change));
    assert.deepEqual(s.reads, []);
  }
  const late = draft();
  late.field.onRead = () => { late.dialog.runtime = [1, 99]; };
  assert.equal(await late.read(suggestion), null);
});

test('late changes to focus, window owner, selection, document and privacy invalidate the result', async (t) => {
  for (const change of [
    (s) => { s.field.focused = false; }, (s) => { s.field.password = true; }, (s) => { s.field.runtime = [20]; },
    (s) => { s.field.from--; }, (s) => { s.field.from = s.field.to = 2; }, (s) => { s.win.title = 'Another tab'; },
    (s) => { s.tab.runtime = [15]; }, (s) => { s.bar.value = ''; }, () => { pretend.pid++; },
    () => { pretend.foreground++; }, (s) => { s.pid++; }, (s) => { s.hwnd++; },
  ]) {
    const s = gmail(t);
    s.field.onRead = () => change(s);
    assert.equal(await s.read(suggestion), null);
  }
  const s = fixture(t), home = Object.assign(new EventEmitter(), { getNativeWindowHandle: () => Buffer.from([1, 0, 0, 0]) });
  const leave = protect(home);
  t.after(leave);
  assert.equal(await s.read(), null);
  assert.deepEqual(s.calls, []);
  leave();
  s.after = () => protect(home)();
  assert.equal(await s.read(), null);
});

test('a queued request cannot follow the keyboard to another window', async (t) => {
  const s = fixture(t);
  s.before = () => { pretend.foreground = 2; };
  assert.equal(await s.read(), null);
  assert.deepEqual(s.reads, []);
});

test('clean dictation distinguishes field styles while suggestions reject sensitive paragraphs', async (t) => {
  const s = fixture(t);
  for (const [exe, type, name, field] of [
    ['slack', EDIT, 'Message', 'chat'], ['outlook', EDIT, 'Subject', 'mail'], ['winword', DOC, 'Document', 'document'],
    ['code', EDIT, 'Editor', 'comment'], ['code', EDIT, 'Find', 'search'], ['editor', EDIT, 'Notes', 'plain'],
  ]) {
    Object.assign(s.field, { type, name });
    s.win.exe = exe;
    const r = await s.read();
    assert.equal(r.field, field);
    assert.equal(r.id, (await s.uia.focused({ identity: true })).runtime);
  }
  s.win.exe = 'winword';
  Object.assign(s.field, { type: DOC, name: 'Draft' });
  assert.equal((await s.read(suggestion)).app, 'word');
  for (const text of ['My verification code is', 'Checkout with a credit card', 'A payment of', 'The API key is']) {
    Object.assign(s.field, at(text));
    assert.equal(await s.read(suggestion), null);
  }
});

test('a rewrite selects only the exact preceding literal in the same verified field', async (t) => {
  const s = fixture(t);
  Object.assign(s.field, at('Before. First  line\r\nSecond.'));
  const target = await s.read(), text = 'First  line\nSecond.';
  const match = (words, options) => s.uia.writingMatch(target, words, options);
  assert.equal(await match(text), true);
  assert.equal(await match('First line\nSecond.', { select: true }), false);
  assert.equal(await match(text, { selected: true }), false);
  s.field.runtime = [4, 5];
  assert.equal(await match(text, { select: true }), false);
  s.field.runtime = [3, 4];
  s.field.caret[0]++;
  assert.equal(await match(text, { select: true }), false);
  s.field.caret[0]--;
  assert.equal(s.field.from, s.field.to);
  assert.equal(await match(text, { select: true }), true);
  assert.equal(s.field.from, 'Before. '.length);
  assert.equal(await s.read(), null);
  assert.equal(await match(text, { selected: true }), true);
  assert.equal(await match(text.slice(1), { selected: true }), false);
  s.field.password = true;
  assert.equal(await match(text, { selected: true }), false);
});

test('a field turning private during the final exact check is never selected', async (t) => {
  const s = fixture(t), target = await s.read();
  let checks = 0;
  s.field.onRead = () => { if (++checks === 2) s.field.password = true; };
  assert.equal(await s.uia.writingMatch(target, target.text, { select: true }), false);
  assert.equal(s.field.from, s.field.to);
});
