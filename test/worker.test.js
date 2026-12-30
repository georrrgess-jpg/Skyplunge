'use strict';
// The code that talks to Windows, on a pretend one: the UI Automation worker, and which windows lie on top of another.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { pretend, MENU } = require('./pretend-uia');

const BUTTON = 50000, CHECK = 50002, EDIT = 50004, WORDS = 50020, GROUP = 50026, PAGE = 50030, WINDOW = 50032;
const el = (type, name, x, y, more = {}) => ({ name, type, x, y, w: 80, h: 24, ...more });
const target = ({ name, type, x, y, w, h }) => ({ name, type, x, y, w, h });

test('an outline comes with states and values, dialogs and menus first, and never a password', () => {
  const dialog = el(WINDOW, 'Leave?', 500, 500, { w: 400, h: 200, dialog: true });
  pretend.things = [
    el(EDIT, 'Email', 200, 100, { value: 'a@b.c', focused: true }), el(EDIT, 'Password', 200, 140, { value: 'hunter2', password: true }), el(CHECK, 'Agree', 200, 180, { toggle: 1 }), el(BUTTON, 'Not yet', 200, 220, { off: true }),
    el(BUTTON, 'Below', 200, 4000, { away: true }), el(GROUP, 'Just a box', 200, 260), el(WORDS, 'Plain words', 200, 300), el(WORDS, 'Heading', 200, 60, { heading: 1 }), dialog, el(BUTTON, 'Stay', 450, 550, { in: dialog }), el(BUTTON, 'Paste', 300, 300, { front: true }),
  ];
  const all = pretend.ask({ kind: 'outline', hwnd: 1, popups: [MENU], words: false, rows: true });
  assert.deepEqual(all.map((r) => `${r.front ? 'front ' : ''}${r.name}`), ['front Paste', 'front Stay', 'Email', 'Password', 'Agree', 'Not yet', 'Heading', 'Leave?']);
  const [email, password, agree, off] = all.slice(2);
  assert.deepEqual([email.value, email.focused, password.value, password.password, agree.toggle, off.off], ['a@b.c', true, undefined, true, 1, true]);
  assert.ok(!JSON.stringify(all).includes('hunter2'));
});

test('a search by name tells the state of things as an outline does', () => {
  pretend.things = [el(CHECK, 'One', 200, 100, { toggle: 1 }), el(50013, 'One', 200, 140, { selected: true }), el(50003, 'One', 200, 180, { value: 'France', open: 1 }), el(EDIT, 'One', 200, 220, { value: 'x', password: true }), el(BUTTON, 'One', 200, 260, { off: true }), el(BUTTON, 'One', 200, 4000, { away: true })];
  const found = pretend.ask({ kind: 'named', hwnds: [1], names: ['one'], partly: true });
  const listed = pretend.ask({ kind: 'outline', hwnd: 1, popups: [], words: false, rows: true });
  assert.deepEqual(found.slice(0, 4), listed.slice(0, 4));
  assert.deepEqual([found[0].toggle, found[1].selected, found[2].value, found[2].open, found[3].password, found[3].value], [1, true, 'France', 1, true, undefined]);
  assert.deepEqual(found.slice(4).map((r) => r.away), [true], 'what is off is left out');
});

test('the tick of a menu entry is read from what older programs say, and all of it can be told raw', () => {
  const entry = (name, y, more) => el(50011, name, 200, y, { front: true, ...more });
  pretend.things = [entry('Wrap', 100, { state: 0x100010 }), entry('Bar', 130, { state: 0x100000 }), entry('Both', 160, { state: 0x10, toggle: 0 }), entry('Newer', 190, { toggle: 1 }), entry('Silent', 220)];
  const got = pretend.ask({ kind: 'level', hwnd: 1, popups: [MENU], over: true });
  assert.deepEqual(got.map((r) => r.toggle), [1, 0, 1, 1, 2]);
  const [{ hwnd, all }] = pretend.ask({ kind: 'raw', hwnds: [MENU] });
  assert.deepEqual([hwnd, all.length, all[0].name, all[0].state, all[0].away], [MENU, 5, 'Wrap', 0x100010, false]);
});

test('something is found again although its name was tidied and its edge cut off', () => {
  const link = el(BUTTON, '\u200eMore  \ue712 options ', 960, 300, { w: 200 }); // sticks out of the window by 60
  pretend.things = [el(BUTTON, 'More options', 300, 300), link];
  const seen = { name: 'More options', type: BUTTON, x: 930, y: 300, w: 140, h: 24 };
  assert.equal(pretend.ask({ kind: 'point', x: 930, y: 300, target: seen }).mine, true);
  pretend.did.length = 0;
  link.onClick = () => (link.pressed = true);
  assert.equal(pretend.ask({ kind: 'act', hwnds: [1], target: seen, how: 'press' }), 'invoke');
  assert.ok(link.pressed, 'and not the other one of that name');
  assert.equal(pretend.ask({ kind: 'act', hwnds: [1], target: { ...seen, x: 600 }, how: 'press' }), '', 'nothing is pressed that is somewhere else by now');
});

test('nothing that Windows hands out is kept', () => {
  const page = el(PAGE, 'Shop', 500, 500, { w: 1000, h: 1000 }), next = el(BUTTON, 'Next', 200, 200, { in: page });
  const banner = el(GROUP, 'Cookies', 500, 300, { w: 900, h: 300, in: page });
  pretend.things = [page, next, el(EDIT, 'Email', 200, 100, { value: 'x', focused: true, in: page }), banner, el(WORDS, 'We use cookies', 200, 200, { in: banner })];
  const at = { x: 200, y: 200, target: target(next) };
  const jobs = [{ kind: 'point', ...at }, { kind: 'point', x: 200, y: 200 }, { kind: 'around', ...at }, { kind: 'act', hwnds: [1], target: at.target, how: 'press' }, { kind: 'act', hwnds: [1], target: at.target, how: 'scroll' }, { kind: 'named', hwnds: [MENU, 1], names: ['next', 'x'], partly: true }, { kind: 'outline', hwnd: 1, popups: [MENU], words: true, rows: true }, { kind: 'focus', value: true }, { kind: 'tabs', hwnd: 1, bottom: 50 }];
  jobs.forEach(pretend.ask);
  const before = [pretend.live, pretend.strings];
  for (let i = 0; i < 10; i++) jobs.forEach(pretend.ask);
  assert.deepEqual([pretend.live, pretend.strings], before);
});

/** win32.js on a pretend desktop. `windows` go from the topmost down. */
function desktop(windows) {
  const by = (id) => windows.find((w) => w.id === Number(id));
  const functions = {
    GetTopWindow: () => windows[0].id,
    GetWindow: (h, how) => (how === 4 ? by(h).owner || 0 : windows[windows.indexOf(by(h)) + 1]?.id || 0),
    IsWindowVisible: () => true,
    GetWindowThreadProcessId: (h, out) => (out[0] = by(h).pid),
    GetWindowLongW: (h, what) => (what === -16 ? by(h).style | 0 : by(h).more || 0),
    DwmGetWindowAttribute: () => 1,
    GetWindowRect: (_h, r) => r.set([0, 0, 300, 200]),
    GetDpiForWindow: () => 96,
    GetClassNameW: (h, out) => ([...(by(h).cls || '')].forEach((c, i) => (out[i] = c.charCodeAt(0))), (by(h).cls || '').length),
  };
  const koffi = { struct() {}, load: () => ({ func: (signature) => functions[/(\w+)\(/.exec(signature)[1]] || (() => 0) }) };
  const load = Module._load, file = require.resolve('../src/main/input/win32');
  delete require.cache[file];
  Module._load = function (name, ...rest) {
    return name === 'koffi' ? koffi : load.call(this, name, ...rest);
  };
  try {
    return require(file);
  } finally {
    Module._load = load;
  }
}

test('menus, lists and dialogs of a window lie on top of it; a floating video and other windows do not', () => {
  const POPUP = 0x80000000, FRAME = 0xcf0000;
  const { popupsOver, siblings } = desktop([
    { id: 10, pid: 7, style: FRAME, cls: 'Chrome_WidgetWin_1' }, // picture-in-picture
    { id: 11, pid: 7, style: POPUP | 0x40000, cls: 'Chrome_WidgetWin_1' }, // the same without a title bar
    { id: 12, pid: 7, style: POPUP, cls: 'Chrome_WidgetWin_2' }, // a drop-down list
    { id: 13, pid: 7, style: POPUP, cls: 'tooltips_class32' },
    { id: 14, pid: 8, style: POPUP, cls: 'Other' }, // another program's
    { id: 15, pid: 7, style: 0x44800000, cls: 'ComboLBox' },
    { id: 16, pid: 7, style: POPUP | 0xc00000, cls: '#32770', owner: 20 }, // a dialog that the window opened
    { id: 17, pid: 7, style: FRAME, cls: 'Chrome_WidgetWin_1' }, // a second browser window
    { id: 20, pid: 7, style: FRAME, cls: 'Chrome_WidgetWin_1' },
    { id: 21, pid: 7, style: POPUP, cls: 'Below' },
  ]);
  assert.deepEqual(popupsOver(20), [12, 15, 16]);
  assert.deepEqual(siblings(20), [11, 12, 15, 16, 21], 'all but whole windows, tool tips and those of others');
});

test('what is selected is told, from the box with the keyboard or the page around it, and never of a password', () => {
  const words = 'Dear Sam,\r\nSend them now.', page = el(PAGE, 'Form', 500, 500, { words, from: 11, to: 25, fixedText: true }), box = el(EDIT, 'Note', 200, 100, { words, from: 0, to: 9, fixedText: false, focused: true, in: page });
  const before = pretend.live;
  pretend.things = [page, box];
  let r = pretend.ask({ kind: 'selection', hwnd: 1 });
  assert.deepEqual([r.text, r.readonly, r.known, r.name, r.window], ['Dear Sam,', false, true, 'Note', 'App']);
  delete box.words;
  r = pretend.ask({ kind: 'selection', hwnd: 1 });
  assert.deepEqual([r.text, r.readonly], ['Send them now.', true]);
  page.from = 25;
  r = pretend.ask({ kind: 'selection', hwnd: 1 });
  assert.deepEqual([r.text, r.known], ['', true]);
  Object.assign(box, { words: 'hunter2', from: 0, to: 7, password: true });
  r = pretend.ask({ kind: 'selection', hwnd: 1 });
  assert.deepEqual([r.text, r.known, r.password], ['', false, true]);
  pretend.things = [el(BUTTON, 'Go', 200, 100, { focused: true })];
  assert.equal(pretend.ask({ kind: 'selection', hwnd: 1 }).known, false);
  assert.equal(pretend.live, before, 'nothing is left lying about');
});

test('the words before the cursor are found again and selected, whatever its line breaks count', () => {
  const words = 'One.\r\nTwo lines\r\nof it. ', box = el(EDIT, 'Note', 200, 100, { words, from: words.length, to: words.length, focused: true });
  pretend.things = [box];
  const mine = 'Two lines\nof it. ', ask = (text, select) => pretend.ask({ kind: 'before', text, letters: text.length, select });
  assert.equal(ask(mine, false), true);
  assert.equal(box.from, words.length);
  assert.equal(ask('Two lines\nof hers. ', false), false);
  assert.equal(ask(mine, true), true);
  assert.equal(box.words.slice(box.from, box.to).trim(), 'Two lines\r\nof it.');
  assert.equal(ask(mine, false), true, 'also while it is still selected');
  pretend.things = [el(BUTTON, 'Go', 200, 100, { focused: true })];
  assert.equal(ask(mine, false), null);
});

test('a browser says that its window is private in many languages, and a page or a bookmark of that name does not', () => {
  const TAB = 50019, bar = el(EDIT, 'Address and search bar', 500, 60, { w: 600, value: 'cats.org/1' }), tab = el(TAB, 'Cats', 200, 20, { selected: true }), page = el(PAGE, 'Cats', 500, 550, { w: 1000, h: 900 });
  const say = (title, ...more) => {
    pretend.title = title;
    pretend.things = [tab, bar, page, ...more];
    const plain = pretend.ask({ kind: 'address', hwnd: 1, bottom: 100 }), strict = pretend.ask({ kind: 'address', hwnd: 1, top: 0, privacy: true });
    if (!plain.hidden) assert.deepEqual([plain.address, strict.address], ['cats.org/1', 'cats.org/1'], title);
    return [plain.hidden, strict.hidden];
  };
  try {
    const before = { live: pretend.live, strings: pretend.strings };
    for (const name of ['Incognito', 'Inkognito', 'Inkognito (2)', 'Navigation privée', 'Incógnito', 'Navegação anônima', 'Privado', 'InPrivate', 'シークレット']) assert.deepEqual(say('Cats - Google Chrome', el(BUTTON, name, 900, 60)), [true, true], name);
    assert.deepEqual(say('Katzen — Mozilla Firefox Privater Modus'), [true, true]);
    assert.deepEqual(say('Cats - Google Chrome (Inkognito)'), [true, true]);
    assert.deepEqual(say('Cats — Mozilla Firefox', el(GROUP, '', 900, 60, { own: 'private-browsing-indicator-with-label' })), [true, true]);
    // What a page, a tab or a bookmark is called says nothing about the window.
    assert.deepEqual(say('Inkognito – der Film - Google Chrome', el(BUTTON, 'Inkognito', 500, 500, { in: page }), el(BUTTON, 'Thomas', 900, 60)), [false, false]);
    assert.deepEqual(say('Cats - Google Chrome', el(TAB, 'Inkognito – der Film', 300, 20), el(BUTTON, 'Inkognito – der Film', 300, 85, { cls: 'BookmarkButton' })), [false, false]);
    const made = pretend.live;
    say('Cats - Google Chrome', el(BUTTON, 'Reload', 100, 60));
    assert.equal(pretend.live, made, 'every element is let go of');
    assert.equal(pretend.strings, before.strings);
  } finally {
    delete pretend.title;
  }
});

test('an object or a list that Windows hands over instead of a value is let go of once, and counts as no answer', () => {
  const ID = 30011, TOGGLE = 30086, UNKNOWN = 13, LIST = 0x2003;
  pretend.things = [el(CHECK, 'One', 200, 100, { toggle: 0, own: 'one', odd: { [ID]: UNKNOWN } }), el(EDIT, 'Two', 200, 140, { value: 'x', odd: { [ID]: LIST } })];
  const all = pretend.ask({ kind: 'outline', hwnd: 1, popups: [], words: false, rows: true });
  assert.deepEqual(all.map((r) => [r.name, r.automationId]), [['One', undefined], ['Two', undefined]]);
  assert.equal(pretend.owned.size, 0);
  pretend.things = [el(CHECK, 'Three', 200, 100, { toggle: 0, odd: { [TOGGLE]: UNKNOWN } })];
  assert.deepEqual(pretend.ask({ kind: 'press', hwnds: [1], target: target(pretend.things[0]) }), { way: 'toggle', took: false });
  assert.equal(pretend.owned.size, 0, 'also where it is asked anew');
  pretend.things = [el(EDIT, 'Text', 200, 100, { focused: true, words: 'some words', from: 0, to: 4, mixed: true })];
  assert.equal(pretend.ask({ kind: 'selection', hwnd: 1 }).readonly, null);
  assert.equal(pretend.owned.size, 0);
});

test('a box that shares its text and has no value is not taken for an empty one', () => {
  const box = (more) => { pretend.things = [el(EDIT, 'Note', 200, 100, { focused: true, writes: true, ...more })]; return pretend.ask({ kind: 'focus', value: true, ...(more.most && { most: more.most }) }); };
  assert.equal(box({ words: 'Dear Ana,\r' }).value, 'Dear Ana,');
  assert.equal(box({ words: 'Dear Ana,', most: 300 }).value, 'Dear Ana,');
  assert.deepEqual([box({ words: 'x'.repeat(400), most: 300 }).long, box({ words: 'x'.repeat(400), most: 300 }).value], [true, undefined]);
  assert.equal(box({ words: 'x'.repeat(30000) }).value, null, 'a whole book is not fetched');
  assert.equal(box({ words: 'Type here', value: '' }).value, '', 'what a box says of itself counts');
  assert.ok(!('value' in box({ words: 'hush', password: true })));
});

test('what a program is started with arrives as it was meant', () => {
  assert.equal(pretend.ask({ kind: 'launch', file: 'C:\\Apps\\x.exe', args: ['--new-window', 'C:\\My files\\', 'say "hi"'] }), true);
  assert.deepEqual(pretend.launched.slice(1, 4), ['open', 'C:\\Apps\\x.exe', '--new-window "C:\\My files\\\\" "say \\"hi\\""']);
  pretend.ask({ kind: 'launch', file: 'x.exe', args: [] });
  assert.equal(pretend.launched[3], null);
});

test('all password boxes in view are told by their places, and nothing of what is in them', () => {
  pretend.things = [el(EDIT, '', 200, 100, { password: true, value: 'hush' }), el(EDIT, 'Password', 200, 140, { password: true, value: 'hush' }), el(EDIT, 'Email', 200, 180, { value: 'a' }), el(EDIT, 'Far', 200, 9000, { password: true, away: true })];
  assert.deepEqual(pretend.ask({ kind: 'passwords', hwnds: [1] }), [{ x: 200, y: 100, w: 80, h: 24 }, { x: 200, y: 140, w: 80, h: 24 }]);
  pretend.things = [el(EDIT, 'Email', 200, 180, { value: 'a' })];
  assert.deepEqual(pretend.ask({ kind: 'passwords', hwnds: [1] }), []);
});
