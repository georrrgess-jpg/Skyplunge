'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Outline, sort, pick, plain, nearby } = require('../src/main/outline');

const BUTTON = 50000, CHECK = 50002, LIST = 50003, EDIT = 50004, LINK = 50005, PICTURE = 50006, ITEM = 50007, TAB = 50019, WORDS = 50020, GROUP = 50026, ROW = 50029, PAGE = 50030, WINDOW = 50032;
/** One element as the worker reports it. x and y are its middle. */
const el = (type, name, x, y, w = 80, h = 24, more = {}) => ({ name, type, x, y, w, h, ...more });
const box = { x: 0, y: 0, width: 1200, height: 900, scale: 1 };
const shot = { w: 600, h: 450, bounds: { x: 0, y: 0, width: 1200, height: 900 } };
const names = (o) => o.items.map((i) => i.name);

/** A web page with everything a real one reports twice. */
const page = () => [
  el(BUTTON, 'Minimize', 1080, 15, 40, 30), el(BUTTON, 'Close', 1175, 15, 40, 30),
  el(TAB, 'Shop', 100, 15, 180, 30, { selected: true }), el(BUTTON, 'Back', 20, 50, 30, 30), el(EDIT, 'Address and search bar', 500, 50, 700, 30, { value: 'shop.example.com' }),
  el(PAGE, 'Shop', 600, 485, 1200, 830),
  el(WORDS, 'Your basket', 100, 120, 160, 30, { heading: 1 }),
  el(LINK, 'Blue mug', 200, 180, 160, 24), el(WORDS, 'Blue mug', 200, 180, 150, 20, { heading: 0 }), el(PICTURE, 'Blue mug', 60, 180, 80, 80),
  el(EDIT, 'Discount code', 200, 260, 200, 30, { value: '', focused: true }),
  el(EDIT, 'Card pin', 500, 260, 200, 30, { password: true }),
  el(CHECK, 'Gift wrap', 160, 300, 120, 20, { toggle: 1 }), el(CHECK, 'Newsletter', 460, 300, 120, 20, { toggle: 0 }),
  el(LIST, 'Country', 200, 340, 200, 30, { value: 'France', open: 0 }),
  el(BUTTON, 'Buy now', 200, 400, 120, 36), el(GROUP, 'Buy now', 200, 400, 110, 30),
  el(BUTTON, 'Out of stock', 400, 400, 120, 36, { off: true }), el(BUTTON, '', 600, 400, 30, 30), el(BUTTON, 'Help', 200, 1400, 80, 30),
];

test('an outline lists what can be pressed or typed in, once each', () => {
  const o = new Outline(page(), { box, browser: true });
  assert.deepStrictEqual(names(o), ['Back', 'Address and search bar', 'Blue mug', 'Discount code', 'Card pin', 'Gift wrap', 'Newsletter', 'Country', 'Buy now']);
  assert.deepStrictEqual(o.items.map((i) => i.id), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const buy = o.items.at(-1);
  assert.deepStrictEqual([buy.type, buy.x, buy.y, buy.w, buy.h], [BUTTON, 200, 400, 120, 36]);
});

test('the text of an outline is short, in screenshot pixels, and says the state of things', () => {
  const o = new Outline(page(), { box, browser: true });
  const text = o.text(shot);
  assert.match(text, /^3 Blue mug \[link\] 100,90$/m);
  assert.match(text, /^4 Discount code \[field has cursor\] 100,130$/m);
  assert.match(text, /^5 Card pin \[password field\]/m);
  assert.match(text, /^6 Gift wrap \[checkbox on\]/m);
  assert.match(text, /^7 Newsletter \[checkbox off\]/m);
  assert.match(text, /^8 Country \[dropdown "France"\]/m);
  assert.match(text, /^9 Buy now 100,200$/m);
  assert.match(text, /^# Your basket\n3 Blue mug/m);
  assert.match(text, /shop\.example\.com/);
  assert.doesNotMatch(text, /Back|Minimize|\d Out of stock|Help/);
  assert.match(text, /^Greyed out: Out of stock\.$/m, 'without a number: pressing it would do nothing');
  // Another way to turn screen pixels into the picture's.
  assert.match(o.text(shot, (x, y) => ({ x: x / 4, y: y / 4 })), /^9 Buy now 50,100$/m);
});

test('a password is never in an outline', () => {
  const o = new Outline([el(EDIT, 'Password', 100, 100, 200, 30, { password: true, value: 'should disappear' })], { box });
  assert.doesNotMatch(o.text(shot), /should disappear/);
  assert.strictEqual(o.items[0].value, undefined);
  assert.strictEqual(o.items[0].password, true);
});

test('what a dialog holds comes first, with its words', () => {
  const o = new Outline([
    el(WORDS, 'Save your changes?', 600, 400, 200, 20, { heading: 0, front: true }), el(BUTTON, 'Save', 560, 450, 80, 30, { front: true }), el(BUTTON, "Don't save", 660, 450, 90, 30, { front: true }),
    el(BUTTON, 'Save', 40, 40, 30, 30), el(WINDOW, 'Notepad', 600, 420, 400, 200, { dialog: true }),
  ], { box });
  assert.deepStrictEqual(names(o), ['Save', "Don't save", 'Save']);
  assert.match(o.text(shot), /In front, "Save your changes\?":\n1 Save .*\n2 Don't save .*\nBehind it:\n3 Save/);
  assert.strictEqual(pick(o.items, ['Save']).item.id, 1);
});

test('a full window stays under 500 tokens or so, keeps what matters and says what it left out', () => {
  const inbox = [el(PAGE, 'Mail', 600, 485, 1200, 830), el(EDIT, 'Search mail', 500, 100, 500, 40, { value: '' }), el(BUTTON, 'Compose', 80, 160, 120, 50)];
  for (let i = 0; i < 40; i++) inbox.push(el(ROW, `Person ${i} wrote about the plan for week ${i} and what is still missing from it`, 700, 200 + i * 17, 900, 16), el(CHECK, 'Select', 270, 200 + i * 17, 14, 14, { toggle: 0 }), el(BUTTON, 'Archive', 1100, 200 + i * 17, 14, 14), el(LINK, `Label ${i}`, 100, 200 + i * 17, 90, 14));
  const text = new Outline(inbox, { box, browser: true }).text(shot);
  assert.ok(text.length < 1700, `${text.length} characters`);
  assert.match(text, /Search mail/);
  assert.match(text, /Compose/);
  assert.match(text, /Not listed: .*\d+ rows/);
  assert.ok((text.match(/ Archive /g) || []).length <= 40);
  assert.ok(new Outline(inbox, { box, browser: true, max: 30 }).items.length === 30);
});

test('when it has to be cut, what a window is there for stays before the menus around it', () => {
  const inbox = [el(PAGE, 'Mail', 600, 485, 1200, 830), el(EDIT, 'Search mail', 500, 100, 500, 40, { value: '' }), el(BUTTON, 'Compose', 80, 160, 120, 50)];
  for (const [i, n] of ['Inbox', 'Starred', 'Snoozed', 'Sent', 'Drafts', 'More', 'Labels', 'Main menu', 'Settings', 'Google apps', 'Older', 'Newer', 'Spam', 'Trash', 'All mail', 'Scheduled', 'Important', 'Categories', 'Social', 'Updates', 'Forums', 'Promotions', 'Travel', 'Receipts', 'Family', 'Work'].entries()) inbox.push(el(LINK, n, 90, 200 + i * 22, 120, 20));
  for (let i = 0; i < 18; i++) inbox.push(el(ROW, `Anna Schmidt ${i}, Offer for the kitchen, ${i}:14 PM, attached you find the new version`, 700, 210 + i * 36, 900, 34), ...['Select', 'Star', 'Archive', 'Delete', 'Mark as unread', 'Snooze'].map((n, k) => el(BUTTON, n, 1000 + k * 40, 210 + i * 36, 30, 20)));
  const lines = new Outline(inbox, { box, browser: true }).text(shot).split('\n');
  const rows = lines.filter((l) => /\[row\]/.test(l));
  assert.ok(rows.length >= 7, `only ${rows.length} of 18 emails:\n${lines.join('\n')}`);
  rows.forEach((l, i) => assert.match(l, new RegExp(`Schmidt ${i},`), 'from the top down'));
  for (const name of ['Search mail', 'Compose', 'Inbox', 'Archive', 'Delete']) assert.ok(lines.some((l) => l.includes(` ${name} `)), name);
  // A menu at the side is not what a window is there for.
  const settings = Array.from({ length: 10 }, (_, i) => el(ITEM, `Section ${i}`, 60, 60 + i * 30, 100, 28));
  assert.ok(new Outline(settings, { box }).items.every((r) => !r.main));
});

test('a window that says nothing gives no text', () => {
  assert.strictEqual(new Outline([], { box }).text(shot), '');
  assert.strictEqual(new Outline([el(BUTTON, 'Elsewhere', 5000, 100)], {}).text(shot), '');
});

test('numbers count as handed out only once the text was made', () => {
  let shown = null;
  const o = new Outline(page(), { box, browser: true, onShown: (x) => (shown = x) });
  assert.strictEqual(shown, null);
  o.text(shot);
  assert.strictEqual(shown, o);
});

const list = (...items) => items.map(([type, name, more], i) => ({ id: i + 1, type, name, x: 100, y: 50 + i * 40, w: 100, h: 30, ...more }));
const picked = (items, ...wanted) => {
  const r = pick(items, wanted);
  return r?.item ? r.item.name : r ? `${r.many.length} fit` : null;
};

test('a name is understood however it is written', () => {
  assert.strictEqual(plain('Okay'), plain('OK'));
  assert.strictEqual(plain('Résumé…'), plain('resume'));
  assert.strictEqual(plain('Log in'), plain('Login'));
  assert.strictEqual(plain('E-mail'), plain('email'));
  assert.strictEqual(plain('Bold (Ctrl+B)'), plain('bold'));
  assert.strictEqual(plain('Save & close'), plain('save and close'));
  assert.notStrictEqual(plain('+'), plain('-'));
  const items = list([BUTTON, 'OK'], [BUTTON, 'Send now'], [EDIT, 'Search products'], [BUTTON, 'Bold (Ctrl+B)'], [LINK, 'Café menu']);
  assert.strictEqual(picked(items, 'Okay'), 'OK');
  assert.strictEqual(picked(items, 'send'), 'Send now');
  assert.strictEqual(picked(items, 'the Send button'), 'Send now');
  assert.strictEqual(picked(items, 'search box'), 'Search products');
  assert.strictEqual(picked(items, 'bold'), 'Bold (Ctrl+B)');
  assert.strictEqual(picked(items, 'cafe menu'), 'Café menu');
  assert.strictEqual(picked(items, 'Next', 'ok'), 'OK');
});

test('a near name counts only when there is one, and never when it means the opposite', () => {
  assert.strictEqual(picked(list([BUTTON, 'Send now'], [BUTTON, 'Send later']), 'send'), '2 fit');
  assert.strictEqual(picked(list([BUTTON, 'Send'], [BUTTON, 'Send later']), 'send'), 'Send');
  assert.strictEqual(picked(list([BUTTON, "Don't save"]), 'save'), null);
  assert.strictEqual(picked(list([BUTTON, 'Do not allow']), 'allow'), null);
  assert.strictEqual(picked(list([BUTTON, 'Cancel subscription']), 'subscription'), null);
  assert.strictEqual(picked(list([BUTTON, 'Sender details']), 'send'), null);
  assert.strictEqual(picked(list([BUTTON, 'Delete']), 'Select'), null);
  assert.strictEqual(pick(list([BUTTON, 'Skip trial and subscribe']), ['Skip'], { exact: true }), null);
});

test('of several with one name, the one in front and the real button wins', () => {
  assert.strictEqual(pick(list([BUTTON, 'Close'], [BUTTON, 'Close', { front: true }]), ['close']).item.id, 2);
  assert.strictEqual(pick(list([WORDS, 'Reply'], [BUTTON, 'Reply']), ['reply']).item.id, 2);
  assert.strictEqual(pick(list([BUTTON, 'Edit'], [BUTTON, 'Edit']), ['edit']).many.length, 2);
  assert.strictEqual(pick(list([LINK, 'Downloads'], [TAB, 'Downloads']), ['downloads tab']).item.id, 2);
});

test('what comes closest is told when a name is not there', () => {
  const items = list([BUTTON, 'Send later'], [BUTTON, 'Attach'], [LINK, 'Settings']);
  assert.deepStrictEqual(nearby(items, ['Send message']).map((i) => i.name), ['Send later']);
  assert.strictEqual(nearby(items, ['Zzz']).length, 3);
});

test('sorting is quick', () => {
  const many = Array.from({ length: 600 }, (_, i) => el(i % 3 ? BUTTON : WORDS, `Thing ${i}`, (i * 37) % 1200, (i * 53) % 900, 60, 20, { heading: 0 }));
  const t = Date.now();
  sort(many, { box });
  assert.ok(Date.now() - t < 150);
});

const { Uia } = require('../src/main/uia');
/** The real class on a pretend Windows that takes `ms` to answer. */
function windows(raw, { ms = 0, exe = 'app' } = {}) {
  const uia = new Uia({ native: false }), asked = [];
  uia.ready = uia.scout.ready = uia.lister.ready = true;
  uia.desk = { windowInfo: () => box, exeOfWindow: () => exe, popupsOver: () => [77] };
  uia.scout.ask = async (m) => (asked.push(m), await new Promise((r) => setTimeout(r, uia.ms ?? ms)), typeof raw === 'function' ? raw(m) : raw);
  uia.ask = uia.lister.ask = uia.scout.ask;
  return Object.assign(uia, { asked });
}

test('an outline never holds anything up for more than a quarter of a second', async () => {
  const uia = windows([el(BUTTON, 'Go', 100, 100)], { ms: 900 });
  const t = Date.now();
  assert.strictEqual(await uia.outline(5), null);
  assert.ok(Date.now() - t < 320, `${Date.now() - t} ms`);
  // It is still being made; whoever has the patience gets it, without asking again.
  assert.deepStrictEqual(names(await uia.outline(5, { patience: 1500 })), ['Go']);
  assert.strictEqual(uia.asked.length, 1);
  // A program that slow is left alone for a while.
  const again = Date.now();
  assert.strictEqual(await uia.outline(5), null);
  assert.ok(Date.now() - again < 20);
  assert.strictEqual(uia.asked.length, 1);
});

test('a page with more than fits into a list is not waited for twice by those who would give up first', async () => {
  const many = Array.from({ length: 200 }, (_, i) => el(LINK, `Link ${i}`, 100, 20 + i * 4)), uia = windows(many, { ms: 600 });
  assert.strictEqual((await uia.outline(5, { patience: 2500 })).items.length, 120);
  const t = Date.now();
  assert.strictEqual(await uia.outline(5, { patience: 350 }), null);
  assert.ok(Date.now() - t < 60, `${Date.now() - t} ms`);
  assert.strictEqual(uia.asked.length, 1);
  assert.ok(await uia.outline(5, { patience: 2500 }), 'with the patience for it, it is asked');
  // A program that is slow with a few things was perhaps only starting: that one is asked again.
  const few = windows([el(BUTTON, 'Go', 100, 100)], { ms: 600 });
  await few.outline(5, { patience: 2500 });
  few.ms = 5;
  assert.deepStrictEqual(names(await few.outline(5, { patience: 350 })), ['Go']);
});

test('an outline asks for menus on top too, and is null when there is nothing to ask', async () => {
  const uia = windows([el(BUTTON, 'Go', 100, 100)]);
  assert.deepStrictEqual(names(await uia.outline(5)), ['Go']);
  assert.deepStrictEqual(uia.asked[0].popups, [77]);
  uia.lister.ready = false;
  assert.strictEqual(await uia.outline(5), null);
  assert.strictEqual(await windows(null).outline(5), null);
  assert.strictEqual(await windows([el(BUTTON, 'Back', 20, 50), el(PAGE, 'Shop', 600, 485, 1200, 830)], { exe: 'chrome' }).outline(5), null, 'a page that has not told anything yet');
});

test('whoever asks while a window is busy listing all it holds waits for that, and does not give up on it', async () => {
  const uia = windows([], { ms: 60 }), given = [], { ask } = uia.scout;
  uia.scout.ask = (m, most) => (given.push([m.kind, most]), ask(m));
  uia.toldTabs.add(5); // a browser that has just started is asked twice
  const look = async () => { await uia.tabs(5, { y: 0, scale: 1 }); await uia.find(5, ['Go']); return given.splice(0).filter(([kind]) => kind !== 'outline').map(([, most]) => most); };
  const calm = await look();
  uia.running = { hwnd: 5, at: Date.now() };
  const busy = await look();
  assert.ok(busy.length === 2 && busy.every((most, i) => most >= 2500 && most > calm[i]), `${calm} and ${busy}`);
  uia.running = { hwnd: 6, at: Date.now() };
  assert.deepStrictEqual(await look(), calm, 'another window has nothing to do with it');
});

test('the safety check knows the button from the words in it, and asks once', async () => {
  const uia = windows({ name: 'Send', type: WORDS, x: 5, y: 5, w: 10, h: 10, button: 'Send now' });
  const [a, b] = await Promise.all([uia.nameAt(10, 10), uia.at(10.2, 9.8)]);
  assert.strictEqual(a, 'Send now');
  assert.strictEqual(b.name, 'Send');
  assert.strictEqual(uia.asked.length, 1);
  await uia.nameAt(10, 10);
  assert.strictEqual(uia.asked.length, 2, 'a later check looks again');
});

test('finding by name goes by what is in view, and tells what is not', async () => {
  const rows = [{ ...el(WORDS, 'Reply', 100, 100) }, { ...el(BUTTON, 'Reply', 100, 100) }, { ...el(BUTTON, 'Forward', 100, 3000), away: true }, { ...el(BUTTON, 'Share this page', 300, 100) }];
  const uia = windows(rows);
  assert.strictEqual((await uia.find(5, ['reply'])).type, BUTTON);
  assert.strictEqual((await uia.find(5, ['Forward'])).away, true);
  assert.strictEqual((await uia.find(5, ['share'])).name, 'Share this page');
  assert.strictEqual((await uia.find(5, ['share'])).near, true, 'only a part of its name');
  assert.strictEqual(await uia.find(5, ['share'], { exact: true }), null);
  assert.strictEqual(await uia.find(5, ['are this']), null, 'whole words only');
  assert.strictEqual(await uia.find(5, ['Forward'], { types: new Set([EDIT]) }), null);
  assert.strictEqual(await uia.sees(5, ['Reply']), true);
  assert.strictEqual(await windows([rows[2]]).sees(5, ['Forward']), false, 'until waits for what can be seen');
});

test('a window that has only just come up is asked again whether its box is for a password', async () => {
  const { Uia } = require('../src/main/uia');
  const asks = async (...told) => {
    const uia = Object.assign(Object.create(Uia.prototype), { worker: {} });
    let n = 0;
    uia.sure = async () => told[Math.min(n++, told.length - 1)];
    return [await uia.focusedIsPassword(), n];
  };
  assert.deepEqual(await asks({ type: 50032 }, null, { type: 50004, password: true }), [true, 3]);
  assert.deepEqual(await asks({ type: 50004, password: false }), [false, 1], 'an answer about a box counts at once');
  assert.deepEqual(await asks({ type: 50032 }), [false, 4], 'some windows have nothing else to tell');
});

test('an icon without a name is called by its help text, the words in it, or what its author calls it', () => {
  const o = new Outline([
    el(BUTTON, '', 20, 20, 30, 30, { help: 'Undo (Ctrl+Z)\nTakes back the last change' }), el(BUTTON, '', 60, 20, 30, 30, { own: 'btnToggleSidebar' }),
    el(BUTTON, '', 200, 20, 120, 30), el(WORDS, 'Get started', 200, 20, 80, 16, { heading: 0 }), el(BUTTON, '', 300, 20, 30, 30, { own: 'button12' }), el(BUTTON, '', 340, 20, 30, 30),
  ], { box });
  assert.deepStrictEqual(names(o), ['Undo', 'Toggle sidebar', 'Get started']);
  assert.strictEqual(o.items[0].own, '', 'Windows knows it without a name');
  const { byAuthor } = require('../src/main/icons');
  assert.deepStrictEqual(['PART_CloseButton', 'btnSaveAll', 'settings-button', 'x17a', 'Button', 'ctl00', 'PDFExport', 'qzx'].map(byAuthor), ['Close', 'Save all', 'Settings', '', '', '', 'PDF export', '']);
});

test('what stays on the screen keeps its number, and a free one is not given away at once', () => {
  const list = (...some) => new Outline(some.map(([type, name, x, y, more]) => el(type, name, x, y, 80, 24, more)), { hwnd: 5, box });
  const first = list([BUTTON, 'Save', 100, 100], [BUTTON, 'Cancel', 200, 100], [LINK, 'Help', 100, 200]);
  // A row is new above them, Cancel has gone, and Save has moved.
  const next = list([BUTTON, 'Undo', 100, 60], [BUTTON, 'Save', 100, 140], [LINK, 'Help', 100, 240]).adopt(first);
  assert.deepStrictEqual(next.items.map((i) => [i.id, i.name]), [[4, 'Undo'], [1, 'Save'], [3, 'Help']]);
  assert.strictEqual(next.byId(4).name, 'Undo');
  assert.strictEqual(next.byId(2), undefined);
  assert.match(next.text(shot), /^4 Undo 50,30\n1 Save 50,70$/m);
  // Of several alike only those that stand where they stood.
  const rows = (dy) => list([BUTTON, 'Edit', 300, 100 + dy], [BUTTON, 'Edit', 300, 130 + dy], [LINK, 'Home', 40, 40]);
  assert.deepStrictEqual(rows(30).adopt(rows(0)).items.map((i) => i.id), [1, 3, 4]);
  // Another window counts from one.
  const other = new Outline([el(BUTTON, 'Help', 100, 200), el(BUTTON, 'Save', 100, 100)], { hwnd: 6, box }).adopt(first);
  assert.deepStrictEqual(other.items.map((i) => i.id), [1, 2]);
});

test('plain text distinguishes same-name buttons when rows swap, even with identical coordinates', () => {
  const { follow } = require('../src/main/outline');
  const rows = (...names) => new Outline(names.flatMap((name, i) => [el(WORDS, name, 80, 100 + i * 40), el(BUTTON, 'Edit', 300, 100 + i * 40)]), { hwnd: 4, box });
  const before = rows('Draft', 'Notes'), now = rows('Notes', 'Draft').adopt(before);
  assert.match(before.text(shot), /Edit \(beside "Draft"\)/);
  assert.deepEqual(now.items.map((r) => r.id), [2, 1]);
  assert.equal(follow(before.byId(1), before.items, now.items).y, 140);
  const replaced = rows('Invoices', 'Files').adopt(before);
  assert.equal(replaced.byId(1), undefined);
  assert.equal(follow(before.byId(1), before.items, replaced.items), null);
});

test('an identical label cannot carry a number to a newly opened dialog or a changed link', () => {
  const { follow } = require('../src/main/outline');
  const before = new Outline([el(BUTTON, 'Continue', 300, 80), el(LINK, 'See more', 500, 100, 80, 24, { url: 'https://example.com/one' })], { hwnd: 6, box });
  const now = new Outline([el(BUTTON, 'Continue', 300, 80, 80, 24, { front: true }), el(LINK, 'See more', 500, 100, 80, 24, { url: 'https://example.com/two' })], { hwnd: 6, box }).adopt(before);
  for (const item of before.items) {
    assert.equal(follow(item, before.items, now.items), null);
    assert.equal(now.byId(item.id), undefined);
  }
});

test('a button that is on every row is told with its row, and a branch with whether it is open', () => {
  const text = new Outline([
    el(LINK, 'Invoice 3', 100, 100), el(BUTTON, 'Delete', 300, 100), el(LINK, 'Invoice 4', 100, 140), el(BUTTON, 'Delete', 300, 140), el(BUTTON, 'New', 500, 40),
    el(50024, 'Drafts', 100, 300, 80, 24, { open: 0 }), el(50024, 'Sent', 100, 330, 80, 24, { open: 1 }), el(BUTTON, 'More', 600, 40, 80, 24, { open: 0 }),
  ], { box }).text(shot);
  assert.match(text, /Delete \(beside "Invoice 3"\) 150,50/);
  assert.match(text, /Delete \(beside "Invoice 4"\)/);
  assert.match(text, /^\d New 250,20$/m);
  assert.match(text, /Drafts \[tree item closed\]/);
  assert.match(text, /Sent \[tree item open\]/);
  assert.match(text, /More \[closed\]/);
});

test('a question box over a dialog has one Yes, though each layer tells of it', () => {
  const yes = (more) => el(BUTTON, 'Yes', 561, 371, 80, 24, { automationId: 'CommandButton_6', ...more });
  const raw = [yes({ front: true, layer: 30 }), yes({ front: true, layer: 20 }), yes({ front: true, layer: 10 }), yes()];
  const o = new Outline(raw, { box });
  assert.deepStrictEqual(o.items.map((i) => [i.name, i.layer]), [['Yes', 30]], 'the layer on top');
  assert.strictEqual(pick(o.items, ['Yes']).item.layer, 30);
  // The same words elsewhere, or on a button of another kind of box, stay a choice.
  const two = new Outline([yes({ front: true, layer: 30 }), yes({ front: true, layer: 20, x: 700 })], { box });
  assert.strictEqual(pick(two.items, ['Yes']).many.length, 2);
  const fields = new Outline([el(EDIT, 'Search', 300, 100, 200, 30, { front: true, layer: 30 }), el(EDIT, 'Search', 300, 100, 200, 30, { front: true, layer: 20 })], { box });
  assert.strictEqual(fields.items.length, 2, 'a box over the box that opened it is another one');
});
