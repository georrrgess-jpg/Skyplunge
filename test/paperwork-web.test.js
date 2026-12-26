'use strict';
// The real reviewer, Uia method and COM worker over synthetic native windows.
// No browser, account, network, key input or live desktop is involved.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { EventEmitter } = require('node:events');
const { Uia } = require('../src/main/uia');
const { protect } = require('../src/main/private-view');
const { openWeb } = require('../src/main/paperwork/web');
const { website } = require('../src/main/paperwork/web-checks');
const { form, review } = require('../src/main/paperwork/form');

// Add one Windows comparison to the shared synthetic COM fixture. Its BSTRs
// are indices into a private table, so no real DLL can be used here.
function simulatedWindows() {
  const load = Module._load;
  Module._load = function (name, ...args) {
    if (name === '../src/main/uia-worker') {
      const mock = Module._load('koffi'), library = mock.load;
      mock.load = (dll) => ({ func: (signature) => signature.includes('CompareStringOrdinal(')
        ? (a, n, b, m, fold) => !fold && n === m && mock.decode(a).equals(mock.decode(b)) ? 2 : 1
        : library(dll).func(signature) });
    }
    return load.call(this, name, ...args);
  };
  try { return require('./pretend-uia'); } finally { Module._load = load; }
}
const { pretend } = simulatedWindows();

const EDIT = 50004, TAB = 50019, DOCUMENT = 50030, BOX = 50002, BUTTON = 50000;
const pageUrl = 'https://www.forms.example.org/request?section=shipping';
const at = (type, name, x, y, more) => ({ type, name, x, y, w: 170, h: 24, ...more });

function rig(t) {
  const win = { id: 1, title: 'Request - Chrome', exe: 'chrome', front: false };
  const other = { id: 2, exe: 'msedge', title: 'Other browser' };
  const app = { id: 3, exe: 'editor', title: 'Looks like Google Chrome' };
  const bar = at(EDIT, 'Address and search bar', 500, 79, { w: 600, runtime: [1, 2], value: pageUrl.slice(12) });
  const tab = at(TAB, 'Request', 100, 26, { runtime: [1, 3], selected: true });
  const page = at(DOCUMENT, 'Request', 500, 510, { runtime: [1, 4], w: 1000, h: 780, value: pageUrl });
  const first = at(EDIT, 'First name', 245, 200, { runtime: [3, 1], own: 'givenName', value: '', in: page });
  const city = at(EDIT, 'City', 245, 250, { runtime: [3, 2], value: '', in: page });
  const send = at(BUTTON, 'Submit', 245, 850, { invokes: true, in: page });
  const state = {
    win, other, bar, tab, page, first, city, send, windows: [app, win, other], popups: [], pid: 50, calls: [],
    add(name, y, more = {}) {
      const el = at(EDIT, name, 245, y, { runtime: [3, y], value: '', in: page, ...more });
      pretend.things.push(el);
      return el;
    },
  };
  const input = state.input = {
    pidOf: () => state.pid,
    listWindows: () => state.windows,
    programOf: () => ({ pid: state.pid, path: state.path || 'C:\\Browser\\chrome.exe' }),
    popupsOver: () => state.popups,
    windowInfo: () => ({ x: 0, y: 0, width: 1000, height: 900, scale: 1 }),
  };
  // The worker checks the native PID even after the outer check.
  const mod = require.resolve('../src/main/input/win32'), saved = require.cache[mod];
  require.cache[mod] = { id: mod, loaded: true, exports: input };
  t.after(() => {
    if (saved) require.cache[mod] = saved;
    else delete require.cache[mod];
    assert.equal(pretend.strings, 0);
    assert.equal(pretend.arrays, 0);
  });
  pretend.things = [tab, bar, page, first, city, send];
  pretend.did.length = 0;
  const uia = state.uia = Object.assign(Object.create(Uia.prototype), {
    quiet: true,
    scout: { async ask(m) {
      state.calls.push(m);
      state.beforeWorker?.(m);
      return pretend.ask(m);
    } },
  });
  state.open = (options) => openWeb({ input, uia }, options);
  return state;
}

test('Home can stay focused. Only the signed-off empty box is changed in the top browser', async (t) => {
  const s = rig(t);
  s.add('First name', 62, { in: null }); // another part of browser chrome
  s.add('Job title', 540, { away: true });
  s.add('Country', 801, { x: 990 });
  const source = await s.open();
  assert.equal(source.site, 'www.forms.example.org');
  assert.deepEqual(source.pages, [{ width: 1000, height: 780 }]);
  assert.deepEqual(source.fields.map(({ label, page, x, y, w, h, kind, blocked }) => [label, page, x, y, w, h, kind, blocked]), [
    ['First name', 0, 160, 68, 170, 24, 'text', undefined], ['City', 0, 160, 118, 170, 24, 'text', undefined],
  ]);
  const opened = form(source, 'Web form', { firstName: 'Aster', city: 'Albany' }, true);
  assert.throws(() => review(opened, [{ id: 1, key: 'firstName', value: 'Aster' }]));
  const { values } = review(opened, [{ id: 1, key: 'firstName', value: 'Aster', confirmed: true }]);
  assert.deepEqual(await source.fill(values), { filled: 1, skipped: 0 });
  assert.equal(s.first.value, 'Aster');
  assert.equal(s.city.value, '');
  assert.deepEqual(pretend.did, ['put First name']);
  assert.ok(s.calls.every((m) => m.hwnd === 1 && m.pid === 50 && m.kind === 'webForm' && Atomics.load(m.stop, 0)));
  assert.ok(!JSON.stringify(source).includes('section=') && !JSON.stringify(source).includes('givenName'));
  await assert.rejects(source.fill(values));
});

test('delayed browser accessibility permits one fresh discovery but never repeats a change', async (t) => {
  const s = rig(t);
  let calls = 0;
  s.beforeWorker = () => { s.page.away = ++calls !== 2; };
  const source = await s.open();
  assert.equal(calls, 2);
  assert.deepEqual(await source.fill({ [source.fields[0].id]: 'Aster' }), { filled: 0, skipped: 1 });
  assert.equal(calls, 3);
  assert.deepEqual(pretend.did, []);
});

test('a navigation during discovery discards the entire stale review', async (t) => {
  const s = rig(t);
  Object.defineProperty(s.city, 'value', { get() { s.tab.runtime = [22, 42]; return ''; } });
  await assert.rejects(s.open());
  assert.deepEqual(pretend.did, []);
});

test('the same labels work on a monitor to the left, with odd-size fields and a virtual focus assignment', async (t) => {
  const s = rig(t);
  for (const el of pretend.things) el.x -= 1300;
  s.first.w = 171;
  s.first.h = 25;
  s.input.windowInfo = () => ({ x: -1300, y: 0, width: 1000, height: 900, scale: 1.5 });
  const input = { raw: s.input, listWindows: () => [s.other] };
  const source = await openWeb({ input, uia: s.uia });
  const { x, y, w, h } = source.fields[0];
  assert.deepEqual({ x, y, w, h }, { x: 160, y: 68, w: 171, h: 25 });
  assert.deepEqual(await source.fill({ [source.fields[0].id]: 'Aster' }), { filled: 1, skipped: 0 });
});

test('no private answers, control IDs, paths, query strings or candidate values cross the discovery boundary', async (t) => {
  const s = rig(t);
  s.first.value = 'never-return-existing-text';
  s.add('Email', 300, { value: ' ' });
  s.add('Mobile', 350, { password: true, value: 'secret-password' });
  s.add('Last name', 400, { own: 'applicantSSN' });
  s.add('Postal code', 450, { help: 'Confirm your credit card number' });
  s.add('State', 500, { fixedText: true });
  s.add('Full name', 550, { off: true });
  s.add('Job title', 600, { value: undefined });
  s.add('A label with 123-45-6789', 650);
  s.add('Preferred name', 700, { invokes: true });
  s.add('Phone', 750, { type: BOX, toggle: 0 });
  const source = await s.open();
  assert.deepEqual(source.fields.filter((f) => !f.blocked).map((f) => f.label), ['City']);
  // A fresh v4 ID can legitimately contain "123-45" across the second
  // separator. Validate just those IDs separately and inspect every other
  // property for fragments of the synthetic page and answers.
  const fields = source.fields.map(({ id, ...field }) => {
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    return field;
  });
  assert.equal(new Set(source.fields.map((f) => f.id)).size, fields.length);
  assert.doesNotMatch(JSON.stringify({ ...source, fields }), /never-return|123-45|section=|applicantSSN|secret-password|credit card|givenName/);
  const all = Object.fromEntries(source.fields.map((f) => [f.id, f.kind === 'checkbox' ? true : 'Paris']));
  assert.deepEqual(await source.fill(all), { filled: 1, skipped: 11 });
  assert.deepEqual(pretend.did, ['put City']);
  assert.equal(s.first.value, 'never-return-existing-text');
});

test('privacy outline has unnamed and custom password masks but no values, even when a page has many controls', (t) => {
  const s = rig(t);
  s.first.value = 'private-text';
  s.add('', 350, { password: true, value: 'private-password' });
  const custom = s.add('Secret custom', 450, { type: 50025, password: true, value: 'private-other' });
  const job = { kind: 'outline', hwnd: 1, popups: [], words: true, most: 2000, urls: false, privacy: true };
  const all = pretend.ask(job);
  assert.deepEqual(all.filter((item) => item.password).map((item) => [item.name, item.x, item.y, item.w, item.h]),
    [['', 245, 350, 170, 24], ['', 245, 450, 170, 24]]);
  assert.ok(all.every((item) => !Object.hasOwn(item, 'value') && !Object.hasOwn(item, 'url')));
  assert.ok(!JSON.stringify(all).includes('private-'));
  assert.equal(pretend.ask({ ...job, most: 2 }), null);
  custom.w = 0;
  assert.equal(pretend.ask(job), null);
});

test('Guard can request page words and field markers without browser chrome or answers', async (t) => {
  const s = rig(t);
  s.uia.desk = { exeOfWindow: () => 'chrome', popupsOver: () => [] };
  s.first.value = 'not-for-guard';
  s.add('repeated-input-text', 200, { type: 50020, in: s.first, w: 100, h: 16 });
  s.add('', 400, { password: true, value: 'do-not-copy' });
  s.add('Page words', 500, { type: 50020 });
  s.add('Chrome words', 53, { type: 50020, in: null });
  const result = await s.uia.surroundings(1, { privacy: true });
  assert.ok(result.items.some((el) => el.name === 'Page words'));
  assert.ok(result.items.some((el) => el.password));
  assert.doesNotMatch(JSON.stringify(result), /Chrome words|Request|search bar|not-for-guard|do-not-copy|repeated-input-text|section=|value|url/);
});

test('the privacy address reader queries only the browser bar and refuses lookalikes, private browsing and ambiguity', async (t) => {
  const s = rig(t), info = s.input.windowInfo();
  let reads = 0;
  for (const el of [s.page, s.first, s.city, s.add('Address bar', 650)]) {
    Object.defineProperty(el, 'value', { get() { reads++; return 'private'; } });
  }
  const address = () => s.uia.address(1, info, { privacy: true });
  assert.deepEqual(await address(), { hidden: false, address: s.bar.value });
  assert.equal(reads, 0);
  s.bar.focused = true;
  assert.equal(await address(), null);
  s.bar.focused = false;
  s.bar.in = s.page;
  assert.equal(await address(), null);
  delete s.bar.in;
  pretend.things.push({ ...s.bar });
  assert.equal(await address(), null);
  pretend.things.pop();
  pretend.things.push(at(BUTTON, 'InPrivate', 900, 70));
  Object.defineProperty(s.bar, 'value', { get() { reads++; return 'private'; } });
  assert.deepEqual(await address(), { hidden: true, address: '' });
  assert.equal(reads, 0);
});

test('browser corroboration accepts only matching full HTTPS pages and safe bar elisions', () => {
  assert.equal(website(pageUrl, pageUrl), 'www.forms.example.org');
  assert.equal(website(pageUrl, pageUrl.slice(8)), 'www.forms.example.org');
  assert.equal(website(pageUrl, pageUrl.slice(12)), 'www.forms.example.org');
  assert.equal(website('https://example.org/', 'example.org'), 'example.org');
  for (const url of [
    '', 'example.org', 'https://localhost/', 'https://intranet/', 'https://192.168.1.1/', 'https://2130706433/',
    'https://billing.local/', 'https://form.home.arpa/', 'https://[::1]/', 'file:///form', 'http://example.org/',
    'javascript:void(0)', 'chrome://settings', 'data:text/plain,form', 'https://forms.example.org@bad.test/',
    'https://name:pass@forms.example.org/', 'https://bad.test:123/', 'https://accounts.google.com/login',
    'https://example.org/form?token=fake', 'https://example.org/#password=private', 'https://example.org/checkout',
    'https://example.org/login', 'https://example.org/form%XX', 'https://example.org/form\u202e', 'https://xn--example.net/',
    'https://example.org/%73igning', 'https://example.org/a%00b', 'https://example.org/form?next=%0Avalue',
    'https://example.org/' + 'a'.repeat(2000),
  ]) assert.equal(website(url, url), '');
  for (const shown of ['forms.example.org', 'https://forms.example.org/request?section=shipping', pageUrl + '#another', pageUrl.slice(12) + 'X']) {
    assert.equal(website(pageUrl, shown), '');
  }
});

test('ambiguous and private windows cannot silently select another tab or browser', async (t) => {
  const s = rig(t);
  const miss = async () => assert.rejects(s.open(), (e) => e.shown && !/section|forms.example/.test(e.message));
  for (const [obj, field, value] of [
    [s.win, 'title', 'Browser (Private)'], [s.win, 'minimized', true], [s.win, 'exe', 'bogus'], [s, 'pid', 0],
    [s, 'path', 'C:\\test\\foo.exe'], [s, 'popups', [100]], [s.bar, 'in', s.page], [s.bar, 'focused', true],
    [s.bar, 'name', 'Search'], [s.bar, 'runtime', undefined], [s.tab, 'in', s.page], [s.tab, 'selected', false],
    [s.tab, 'runtime', undefined], [s.page, 'value', ''], [s.page, 'runtime', []],
  ]) {
    const original = obj[field];
    obj[field] = value;
    await miss();
    obj[field] = original;
  }
  for (const extra of [
    { ...s.tab, runtime: [3, 4] }, { ...s.tab, selected: false }, { ...s.bar }, { ...s.page, in: s.page },
    at(BUTTON, 'Incognito mode', 840, 80), at(50032, 'Wait', 600, 400, { dialog: true }),
  ]) {
    pretend.things.push(extra);
    await miss();
    pretend.things.pop();
  }
  assert.equal(pretend.did.length, 0);
  assert.ok(s.calls.every((m) => m.hwnd === 1));
});

test('labels, control IDs, contextual signature warnings, conflicting hints and duplicate boxes fail closed', async (t) => {
  const s = rig(t);
  const group = s.add('Signature', 300, { type: 50026 });
  s.add('Full name', 310, { in: group });
  s.add('Middle name', 360, { own: 'accountNumber' });
  s.add('Email address', 410, { own: 'firstName' });
  s.add('Phone', 460, { help: 'Please sign here' });
  s.add('Postal code', 510, { runtime: null });
  s.add('State', 560);
  s.add('State (required)', 595);
  s.add('Job title', 640);
  s.add('Country', 640, { x: 300 });
  s.add('I attest the following information is correct', 700, { type: 50020 });
  s.add('Name', 750);
  s.add('Initials', 800);
  const source = await s.open();
  assert.deepEqual(source.fields.filter((f) => !f.blocked).map((f) => f.label), ['First name', 'City']);
  assert.equal(source.fields.filter((f) => f.blocked).length, 11);
});

test('signature and declaration captions override a clear name label on every side, including after review', async (t) => {
  const s = rig(t);
  s.add('Full name', 500);
  s.add('Email', 700);
  s.add('Submit', 736, { type: 50020 }); // an ordinary submit button caption
  for (const [name, x, y, type] of [
    ['Electronic Signature', 245, 410, 50020], ['Sign below to accept terms', 245, 455, 50026],
    ['I hereby agree', 245, 548, 50020], ['I affirm these statements', 455, 500, 50020],
    ['I acknowledge the following', 95, 500, 50020], ['Declaration', 245, 568, 50025],
    ['Authorization', 475, 500, 50020], ['Acceptance of terms', 245, 432, 50020],
  ]) {
    const before = await s.open();
    assert.ok(!before.fields[2].blocked);
    s.add(name, y, { x, type, w: 160 });
    const source = await s.open();
    assert.deepEqual(source.fields.filter((f) => f.blocked).map((f) => f.label), ['Full name'], name);
    assert.deepEqual(await before.fill({ [before.fields[2].id]: 'Aster' }), { filled: 0, skipped: 1 });
    source.close();
    pretend.things.pop();
  }
  assert.deepEqual(pretend.did, []);
});

test('protected Home, cancellation, replay and unknown or invalid selections grant no writes', async (t) => {
  const s = rig(t);
  const handle = Buffer.alloc(8);
  handle.writeBigUInt64LE(1n);
  const hide = protect(Object.assign(new EventEmitter(), { getNativeWindowHandle: () => handle }));
  try { await assert.rejects(s.open()); } finally { hide(); }
  assert.equal(s.calls.length, 0);
  await assert.rejects(s.open({ signal: AbortSignal.abort() }));
  const a = await s.open(), b = await s.open();
  const old = a.fields[0].id;
  a.close();
  await assert.rejects(a.fill({ [old]: 'Any' }));
  const bad = { [old]: 'Old', unknown: 'None', [b.fields[0].id]: true, [b.fields[1].id]: '123-45-6789' };
  assert.deepEqual(await b.fill(bad), { filled: 0, skipped: 4 });
  for (const text of ['A\nB', 'A\u0000B', 'A'.repeat(121), '5555555555554444', 'password', '', '  ', true, false, null, ['X']]) {
    const source = await s.open();
    assert.deepEqual(await source.fill({ [source.fields[0].id]: text }), { filled: 0, skipped: 1 });
  }
  const source = await s.open();
  let getter = false;
  const input = Object.defineProperty({}, source.fields[0].id, { get() { getter = true; return 'Injected'; }, enumerable: true });
  assert.deepEqual(await source.fill(input), { filled: 0, skipped: 1 });
  assert.equal(getter, false);
  assert.deepEqual(pretend.did, []);
  assert.ok(s.calls.every((m) => !m.change));
});

test('a change after review cannot retarget a write, even inside the worker queue', async (t) => {
  const s = rig(t);
  for (const [obj, field, value] of [
    [s, 'pid', 51], [s.win, 'id', 7], [s.win, 'minimized', true], [s.win, 'title', 'InPrivate'],
    [s.other, 'front', true], [s, 'popups', [91]], [s, 'path', 'C:\\test\\replacement.exe'],
    [s.bar, 'runtime', [1, 55]], [s.bar, 'value', 'forms.example.org/new'], [s.tab, 'selected', false],
    [s.tab, 'runtime', [1, 99]], [s.tab, 'name', 'Another form'], [s.page, 'runtime', [2, 4]],
    [s.page, 'value', pageUrl + '#other'], [s.page, 'h', 776],
    [s.first, 'type', BUTTON], [s.first, 'type', BOX], [s.first, 'password', true], [s.first, 'off', true],
    [s.first, 'fixedText', true], [s.first, 'invokes', true], [s.first, 'away', true],
    [s.first, 'runtime', [3, 7]], [s.first, 'name', 'Last name'], [s.first, 'own', 'firstName'],
    [s.first, 'help', 'First name as written on your passport'], [s.first, 'x', 246], [s.first, 'w', 150],
    [s.first, 'value', 'Already here'], [s.first, 'value', ' '], [s.first, 'value', undefined], [s.first, 'in', null],
  ]) {
    const old = obj[field], source = await s.open();
    s.beforeWorker = () => { obj[field] = value; };
    assert.deepEqual(await source.fill({ [source.fields[0].id]: 'Aster' }), { filled: 0, skipped: 1 }, field);
    assert.deepEqual(pretend.did, [], field);
    obj[field] = old;
    s.beforeWorker = null;
  }
  for (const extra of [
    { ...s.first, runtime: [9, 9], y: 400 }, { ...s.first, name: 'Last name', y: 400 },
    at(50020, 'Signature', 245, 165, { in: s.page }), at(BUTTON, 'Incognito', 880, 70),
  ]) {
    const source = await s.open();
    pretend.things.push(extra);
    assert.deepEqual(await source.fill({ [source.fields[0].id]: 'Aster' }), { filled: 0, skipped: 1 });
    pretend.things.pop();
  }
  assert.deepEqual(pretend.did, []);
});

test('after one change, a switched tab or changed URL stops all remaining writes', async (t) => {
  const s = rig(t);
  const source = await s.open();
  s.first.mangle = (text) => {
    // Same site, path and page controls. Only the exact address changes.
    s.page.value = s.bar.value = pageUrl + '&page=next';
    return text;
  };
  const values = { [source.fields[0].id]: 'Aster', [source.fields[1].id]: 'Oslo' };
  assert.deepEqual(await source.fill(values), { filled: 1, skipped: 1 });
  assert.deepEqual(pretend.did, ['put First name']);
  assert.equal(s.city.value, '');
});

test('a newly occupied field is left alone, while other unchanged boxes can still be filled', async (t) => {
  const s = rig(t), source = await s.open();
  s.first.value = 'Already filled';
  const values = { [source.fields[0].id]: 'Aster', [source.fields[1].id]: 'Oslo' };
  const answer = source.fill(values);
  values[source.fields[1].id] = 'Modified';
  assert.deepEqual(await answer, { filled: 1, skipped: 1 });
  assert.deepEqual(pretend.did, ['put City']);
  assert.equal(s.first.value, 'Already filled');
  assert.equal(s.city.value, 'Oslo');
});

test('a failed or altered write reports uncertainty and never retries, falls back to typing, or continues', async (t) => {
  const s = rig(t);
  for (const mangle of [() => '', () => 'Other', () => { throw new Error('provider failure with private details'); }]) {
    s.first.value = '';
    s.first.mangle = mangle;
    const source = await s.open();
    const values = { [source.fields[0].id]: 'Aster', [source.fields[1].id]: 'Oslo' };
    assert.deepEqual(await source.fill(values), { filled: 0, skipped: 1, uncertain: true });
    assert.deepEqual(pretend.did.splice(0), ['put First name']);
  }
});

test('late changes during the native blank check cannot repurpose the reviewed control', async (t) => {
  const s = rig(t);
  for (const [obj, field, value] of [
    [s.first, 'name', 'Electronic Signature'], [s.first, 'password', true], [s.first, 'help', 'I swear this is true'],
    [s.first, 'own', 'creditCardNumber'], [s.first, 'off', true], [s.first, 'fixedText', true],
    [s.first, 'x', 400], [s.first, 'runtime', [7, 8]], [s.page, 'value', pageUrl + '#different'],
    [s.tab, 'runtime', [4, 22]], [s.bar, 'value', 'forms.example.org/new'], [s, 'pid', 99],
  ]) {
    const old = obj[field], source = await s.open();
    let reads = 0, written = '';
    Object.defineProperty(s.first, 'value', {
      configurable: true,
      get() { if (++reads === 2) obj[field] = value; return written; },
      set(v) { written = v; },
    });
    assert.deepEqual(await source.fill({ [source.fields[0].id]: 'Aster' }), { filled: 0, skipped: 1 }, field);
    assert.equal(obj[field], value);
    assert.equal(written, '');
    assert.deepEqual(pretend.did, []);
    obj[field] = old;
    Object.defineProperty(s.first, 'value', { value: '', writable: true, configurable: true });
  }
});

test('a lost reply after native dispatch is distinct from a timeout before dispatch', async (t) => {
  const s = rig(t), source = await s.open();
  s.uia.scout.ask = async (job) => {
    assert.equal(pretend.ask(job), 'filled');
    return null; // the worker completed but its reply never arrived
  };
  assert.deepEqual(await source.fill({ [source.fields[0].id]: 'Aster' }), { filled: 0, skipped: 0, uncertain: true });
  assert.equal(s.first.value, 'Aster');
  assert.deepEqual(pretend.did, ['put First name']);
});

test('a new answer or a changed page during the final live read also stops SetValue', async (t) => {
  const s = rig(t);
  for (const cause of ['occupied', 'address', 'password', 'name']) {
    const source = await s.open();
    let reads = 0, answer = '';
    Object.defineProperty(s.first, 'value', {
      configurable: true,
      get() {
        if (++reads === 3) {
          if (cause === 'occupied') answer = 'Already filled';
          if (cause === 'address') s.page.value = pageUrl + '#new';
          if (cause === 'password') s.first.password = true;
          if (cause === 'name') s.first.name = 'Electronic signature';
        }
        return answer;
      },
      set(v) { answer = v; },
    });
    assert.deepEqual(await source.fill({ [source.fields[0].id]: 'Aster' }), { filled: 0, skipped: 1 }, cause);
    assert.ok(reads >= 3);
    assert.deepEqual(pretend.did, []);
    assert.equal(answer, cause === 'occupied' ? 'Already filled' : '');
    s.page.value = pageUrl;
    Object.assign(s.first, { password: false, name: 'First name' });
    Object.defineProperty(s.first, 'value', { value: '', writable: true, configurable: true });
  }
});

test('abort, dismissal, timeout and overrun retire queued work before the native call', async (t) => {
  const s = rig(t);
  for (const how of ['abort', 'dismiss', 'timeout', 'expired']) {
    const ac = new AbortController(), source = await s.open();
    const { ask } = s.uia.scout;
    let job;
    s.uia.scout.ask = (m) => {
      job = m;
      if (how === 'expired') return Promise.resolve(pretend.ask({ ...m, until: Date.now() - 1 }));
      if (how === 'timeout') return Promise.resolve(null);
      return new Promise(() => {});
    };
    const pending = source.fill({ [source.fields[0].id]: 'Aster' }, { signal: ac.signal });
    if (how === 'abort') ac.abort();
    if (how === 'dismiss') source.close();
    assert.deepEqual(await pending, { filled: 0, skipped: 1 });
    assert.equal(Atomics.load(job.stop, 0), 1);
    assert.equal(pretend.ask(job), null);
    s.uia.scout.ask = ask;
  }
  assert.deepEqual(pretend.did, []);
});

test('a provider that stalls and resumes after cancellation cannot start SetValue', async (t) => {
  const s = rig(t), ac = new AbortController();
  const source = await s.open();
  Object.defineProperty(s.first, 'value', { get() { ac.abort(); return ''; } });
  assert.deepEqual(await source.fill({ [source.fields[0].id]: 'Aster' }, { signal: ac.signal }), { filled: 0, skipped: 1 });
  assert.ok(ac.signal.aborted);
  assert.deepEqual(pretend.did, []);
});

test('a late password change on the live element prevents even an emptiness read', async (t) => {
  const s = rig(t), source = await s.open();
  let reads = 0, bars = 0;
  Object.defineProperty(s.bar, 'value', { get() { if (++bars === 4) s.first.password = true; return pageUrl.slice(12); } });
  Object.defineProperty(s.first, 'value', { get() { reads++; return ''; } });
  assert.deepEqual(await source.fill({ [source.fields[0].id]: 'Aster' }), { filled: 0, skipped: 1 });
  assert.equal(s.first.password, true);
  assert.equal(reads, 0);
  assert.deepEqual(pretend.did, []);
});

test('full enumeration is required and short-lived COM objects are released', async (t) => {
  const s = rig(t);
  const run = async () => {
    const source = await s.open();
    await source.fill({ [source.fields[1].id]: 'Oslo' });
    s.city.value = '';
  };
  await run();
  const objects = pretend.live;
  for (let i = 0; i < 8; i++) await run();
  assert.equal(pretend.live, objects);
  for (let i = 0; i < 199; i++) s.add('City', 250 + i);
  await assert.rejects(s.open());
  assert.equal(pretend.live, objects);
});
