'use strict';
// The pieces of teaching by themselves: keys, dates, what changes, what a
// skill may hold, and which sentences are about one.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Keys } = require('../src/main/input/keys');
const { dates, inWords, meant, write } = require('../src/main/teach/dates');
const { distil, settle } = require('../src/main/teach/distil');
const { Skills, proper, pack, unpack } = require('../src/main/teach/store');
const { wanted, ready, linesOf } = require('../src/main/teach/run');
const { SkillTalk, OVER, pick, nameIn } = require('../src/main/teach/talk');
const { fill, explain, withValue } = require('../src/main/teach/lines');
const { clean } = require('../src/main/teach/recorder');
const { READY } = require('../src/main/teach/ready');

const NOW = new Date(2026, 11, 22); // a Tuesday
const file = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-skills-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'skills.json');
};

/** Plays keys on a German keyboard: ^ and ´ wait for the next letter, AltGr+Q is @. */
function board() {
  const charOf = (vk, { shift, altgr, caps }) => {
    if (vk === 0xdc) return { text: '^', dead: true };
    if (altgr && vk === 0x51) return { text: '@' };
    if (vk >= 0x41 && vk <= 0x5a) return { text: String.fromCharCode(vk + (shift !== caps ? 0 : 32)) };
    if (vk === 0x20) return { text: ' ' };
    return vk >= 0x30 && vk <= 0x39 ? { text: shift ? '=!"§$%&/()'[vk - 0x30] : String(vk - 0x30) } : null;
  };
  const keys = new Keys(charOf);
  let now = 0;
  const at = (down, tapped = []) => keys.feed((vk) => (down.includes(vk) ? 2 : tapped.includes(vk) ? 1 : 0), (now += 10));
  at([]);
  return at;
}
const typed = (events) => events.map((e) => (e.kind === 'key' ? e.char || [...e.mods, e.name].join('+') : `${e.button}${e.down ? '' : ' up'}`));

test('keys come out as what they write, also when one was let go between two looks', () => {
  const at = board();
  assert.deepEqual(typed([...at([0x10]), ...at([0x10, 0x4d]), ...at([]), ...at([], [0x49]), ...at([])]), ['M', 'i']);
  assert.deepEqual(typed([...at([0x11, 0x12, 0xa5]), ...at([0x11, 0x12, 0xa5, 0x51]), ...at([])]), ['@'], 'AltGr is no shortcut');
  assert.deepEqual(typed([...at([0xdc]), ...at([]), ...at([0x45]), ...at([])]), ['\\', 'ê'], 'an accent goes onto the next letter');
  assert.deepEqual(typed([...at([0x11]), ...at([0x11, 0x53]), ...at([])]), ['ctrl+s']);
  assert.deepEqual(typed([...at([0x5b]), ...at([])]), ['win']);
  assert.deepEqual(typed([...at([0x5b]), ...at([0x5b, 0x45]), ...at([0x5b]), ...at([])]), ['win+e'], 'the Windows key was only held for it');
  assert.deepEqual(typed([...at([1]), ...at([])]), ['left', 'left up']);
});

test('what is down already when the lesson starts is not part of it', () => {
  const keys = new Keys(() => ({ text: 'x' }));
  assert.deepEqual(keys.feed((vk) => (vk === 0x58 || vk === 1 ? 2 : 0), 0), []);
  assert.deepEqual(keys.feed(() => 0, 10), []);
});

test('dates are read in the ways people write them, and written the same way on another day', () => {
  for (const [text, words, next] of [['12/22/2026', 'today', '01/05/2027'], ['22.12.2026', 'today', '05.01.2027'], ['December 1, 2026', 'the first of this month', 'January 5, 2027'], ['November 2026', 'last month', 'January 2027'], ['2026-12-23', 'tomorrow', '2027-01-05'], ['3 Feb 2019', '', '5 Jan 2027']]) {
    const [d] = dates(text);
    assert.equal(d.text, text);
    assert.equal(inWords(d, NOW), words, text);
    assert.equal(write(new Date(2027, 0, 5), d.format), next);
  }
  assert.equal(write(meant('last Friday', 'D', { now: NOW }), 'YYYY-MM-DD'), '2026-12-18');
  assert.equal(write(meant('last month', 'MMMM YYYY', { now: new Date(2027, 0, 15) }), 'MMMM YYYY'), 'December 2026');
  assert.equal(meant('Miller', 'D', { now: NOW }), null);
  assert.equal(meant('last month', 'DD.MM.YYYY', { now: NOW }), null, 'a day is needed');
  assert.deepEqual(dates('version 1.2.3 of 99/99/2026'), []);
});

const screen = (title, exe, more = {}) => ({ k: 'screen', id: exe, title, exe, full: title, ...more });
const chrome = (title, url) => screen(title, 'chrome', { browser: true, url });
const click = (name, type = 50000, more = {}) => ({ k: 'click', how: 'left', name, type, ...more });
const text = (name, t, more = {}) => ({ k: 'text', field: { name, type: 50004 }, text: t, whole: true, ...more });
const key = (combo) => ({ k: 'key', combo: combo.split('+') });
const about = { now: NOW, appName: (s) => ({ chrome: 'Google Chrome', excel: 'Excel' })[s.exe] || '' };
const come = (acts, more) => distil(acts, { ...about, ...more });

test('the Start menu, the taskbar and tabs count only for where they led', () => {
  const { lines } = come([
    chrome('Inbox', 'https://mail.example.com'), { k: 'copy', text: 'x' },
    key('win'), screen('Search', 'searchhost', { shell: true }), text('Search box', 'exc'), key('enter'), screen('Book1 - Excel', 'excel'),
    click('B2', 50029), { k: 'text', field: { name: 'B2', type: 50004 }, text: 'Milk' }, key('tab'), { k: 'text', field: { name: 'C2', type: 50004 }, text: '3' }, key('enter'),
    { ...click('Google Chrome', 50000), shell: true }, chrome('Inbox', 'https://mail.example.com'), click('Archive'),
  ]);
  assert.deepEqual(lines, ['open https://mail.example.com', 'expect Inbox', 'open Excel', 'expect Excel', 'cell B2', 'type Milk\\t3\\n', 'focus Inbox', 'press Archive']);
});

test('an address that was typed, and one from link to link, is opened straight away', () => {
  assert.deepEqual(come([chrome('New Tab', ''), key('ctrl+l'), text('Address and search bar', 'example.com/shop'), key('enter'), chrome('Shop', 'https://example.com/shop'), click('Lamps', 50005), chrome('Lamps', 'https://example.com/shop/lamps'), click('Add to list')]).lines, ['open https://example.com/shop/lamps', 'expect Lamps | Add to list', 'press Add to list']);
  // The address of one invoice is no way to the next one.
  assert.ok(come([chrome('Bills', 'https://example.com/bills'), click('Newest', 50005), chrome('Bill', 'https://example.com/bills/10423'), click('Print')]).lines.includes('press Newest'));
});

test('undone, opened and left again, pressed twice in a hurry: none of it is a step', () => {
  const { lines } = come([
    screen('Letter - Word', 'winword'), text('Name', 'Smith'), key('ctrl+z'), click('File', 50011), key('esc'), click('Save', 50000, { double: true }),
  ]);
  assert.deepEqual(lines, ['focus Letter', 'press Save']);
});

test('a choice from a list and a tick are set by name, a file is opened by name', () => {
  const { lines } = come([
    screen('Form', 'app'), click('Country', 50003), click('Canada', 50007), click('Urgent', 50002, { on: false }), click('budget.xlsx', 50007, { double: true }), screen('budget.xlsx - Excel', 'excel'), key('ctrl+s'),
  ]);
  assert.ok(lines.includes('set Country: Canada') && lines.includes('set Urgent: on') && lines.includes('file budget.xlsx'), lines.join('\n'));
});

test('what has no name is left to the model’s eyes and never clicked by its place', () => {
  const { lines } = come([screen('Paint', 'paint'), click('', 50000, { where: 'at the top left' }), key('ctrl+s')]);
  assert.match(lines[1], /^byeye Click what has no name, at the top left of the window “Paint”$/);
  assert.ok(!lines.some((l) => /^click|^\w+ \d+ \d+/.test(l)));
});

test('at most three questions, about what most likely changes; what is said meanwhile saves one', () => {
  const acts = [chrome('Order', 'https://example.com/order'), text('Customer', 'Miller'), text('Reference', 'A-17'), text('Amount', '99.50'), text('Email', 'sam@example.com'), text('Project', 'Roof'), text('Country', 'Canada')];
  assert.equal(come(acts).questions.length, 3);
  const told = come([acts[0], { k: 'hint', text: 'that is always the same' }, acts[1], { k: 'hint', text: 'this one is different every time' }, acts[2]]);
  assert.deepEqual(told.questions, []);
  assert.deepEqual(settle(told).params.map((p) => [p.label, p.ask]), [['Reference', true]]);
  const pasted = come([acts[0], { k: 'paste', field: { name: 'Box', type: 50004 }, text: 'KX-3' }]);
  assert.match(pasted.questions[0].text, /^You pasted “KX-3”/);
  // Named when the lesson began: "my weekly invoice for Miller".
  assert.equal(settle(come(acts.slice(0, 2), { said: 'let me teach you the invoice for Miller' })).params[0].ask, true);
});

test('a value turns into a gap wherever it stands, and only as a whole', () => {
  const found = come([chrome('Search', 'https://example.com'), text('Customer', 'Ann & Co'), key('enter'), chrome('Ann & Co', 'https://example.com/x1'), click('Ann & Co', 50005), text('Note', 'For Ann & Co, Anna')]);
  const { lines, params } = settle(found, { customer: 'ask' });
  assert.equal(params.length, 1);
  assert.ok(lines.includes('set Customer: {customer}\\n') && lines.includes('press {customer}') && lines.includes('set Note: For {customer}, Anna'), lines.join('\n'));
});

test('values can do no more than fill their gap', () => {
  assert.equal(fill('type {a}\\n', { a: 'x\nkey win+r' }), 'type x\\nkey win+r\\n');
  assert.equal(fill('open https://example.com/?q={a}', { a: 'b&to=me#x y' }), 'open https://example.com/?q=b%26to%3Dme%23x%20y');
  assert.equal(fill('press {a}', { a: 'Save | Delete\nkey enter' }), 'press Save Delete key enter');
  assert.equal(fill('type {a}', { a: 'C:\\new' }), 'type C:\\\\new');
});

test('a skill from a file holds nothing that the parser or the risk check would refuse', () => {
  const skill = (...lines) => JSON.stringify({ kind: 'bob-skill', name: 'Handy thing', lines });
  for (const bad of ['click 10 20', 'press #4', 'nonsense here', 'each a | b', 'done ok', 'skill other', 'task none | x | y', 'read', 'file setup.exe', 'open C:\\x.exe', 'open javascript:alert(1)', 'open ms-settings:about', 'key win+r', 'open PowerShell', 'open cmd', 'type rm -rf /\\n', 'press Terminal', 'if Yes: key win+x', 'type hi\u200bthere', 'type {gap}']) {
    assert.throws(() => unpack(skill('open Notepad', bad)), Error, bad);
  }
  assert.throws(() => unpack('{}'), /not a skill/);
  assert.throws(() => unpack(skill()), /no steps/);
  assert.equal(unpack(skill('open Notepad', 'type hello')).lines.length, 2);
  for (const r of READY) assert.doesNotThrow(() => proper(r, { from: 'file' }), r.name);
});

test('one that came from a file stays under the strict rules when it is changed', (t) => {
  const s = new Skills(file(t));
  const got = s.add(unpack(JSON.stringify({ kind: 'bob-skill', name: 'Handy', lines: ['open Notepad'] })), 'file');
  assert.throws(() => s.update(got.id, { lines: ['key win+r'] }));
  assert.throws(() => s.offer(got.id, { lines: ['open PowerShell'] }));
});

test('a file for others has the steps but not what was filled in last time', (t) => {
  const s = new Skills(file(t));
  const got = s.add({ name: 'Bill', lines: ['set Customer: {customer}'], params: [{ key: 'customer', label: 'Customer', kind: 'text', value: 'Miller', ask: true }] });
  assert.ok(!pack(got).includes('Miller'));
  assert.equal(unpack(pack(got)).lines[0], 'set Customer: {customer}');
});

test('skills are there again after a restart, and a file that can’t be read is put aside', (t) => {
  const f = file(t), a = new Skills(f);
  a.add({ name: 'Weekly bill', lines: ['open Excel'], params: [] });
  a.close();
  assert.equal(new Skills(f).named('my weekly bills').name, 'Weekly bill');
  fs.writeFileSync(f, '{broken');
  assert.deepEqual(new Skills(f).items, []);
  assert.ok(fs.existsSync(`${f}.broken`));
});

const BILL = { ...proper({ name: 'weekly invoice', wordings: ['invoice run'], lines: ['set Customer: {customer}', 'set Amount: {amount}', 'set Date: {date}'], params: [{ key: 'customer', label: 'Customer', kind: 'text', value: 'Miller', ask: true }, { key: 'amount', label: 'Amount', kind: 'amount', value: '100', ask: false }, { key: 'date', label: 'Date', kind: 'date', value: 'today', format: 'MM/DD/YYYY', ask: false }] }), id: 'a' };

test('which sentences ask for a skill, and what they say about it', () => {
  const of = (s) => wanted(s, [BILL], { now: NOW })?.values ?? null;
  assert.deepEqual(of('Bob, do my weekly invoice for Miller & Sons.'), { customer: 'Miller & Sons' });
  assert.deepEqual(of('can you do the weekly invoice for Baker with amount 250 for last Friday'), { customer: 'Baker', amount: '250', date: 'last Friday' });
  assert.deepEqual(of('invoice run'), {});
  assert.deepEqual(of('do my weekly invoice for Baker tomorrow'), { customer: 'Baker', date: 'tomorrow' });
  for (const no of ['open the weekly invoice template', 'how do I do my weekly invoice', 'weekly invoice for last month', 'when did you last do my weekly invoice', 'delete my weekly invoice', 'weekly', 'do my invoice']) assert.equal(of(no), null, no);
  const { values } = ready(BILL, { customer: 'Baker', date: 'last Friday' }, { now: NOW });
  assert.deepEqual(linesOf(BILL, values), ['set Customer: Baker', 'set Amount: 100', 'set Date: 12/18/2026']);
  assert.equal(ready(BILL, {}, { now: NOW }).missing.key, 'customer');
});

test('which sentences start a lesson, and which end it', () => {
  const none = { on() {}, lore: [] };
  const talk = new SkillTalk({ store: { items: [] }, teacher: { watching: false }, talk: { on() {} }, agent: none });
  const takes = (s) => !!talk.match(s, { spoken: true });
  for (const s of ['watch this', 'Bob, watch me do this', 'let me teach you', 'Let me teach you my weekly invoice', 'let me show you how I do my weekly invoice', 'let me teach you how to do the invoice for Miller', 'I want to teach you something', 'teach you a new skill', 'watch how I do it', 'learn how I write the report'].map((x) => x.replace(/^Bob, /, ''))) assert.ok(takes(s), s);
  for (const s of ['watch this video', 'watch the news', 'teach me how to do my taxes', 'show me how to do this', 'watch out for my email', 'let me know when it is done', 'watch the screen and tell me when it finishes', 'learn about whales', 'learn how to cook', 'watch me for a second', 'I will show you the door']) assert.ok(!takes(s), s);
  for (const s of ['that’s it', 'okay, that was it', 'I’m done', 'done', 'that’s all, thanks', 'stop watching']) assert.match(s.replace('’', "'"), OVER);
  for (const s of ['that is the customer', 'I’m done with this field, now the next one', 'this is it, the amount']) assert.doesNotMatch(s.replace('’', "'"), OVER);
});

test('the name ends where the example begins', () => {
  assert.equal(nameIn('my weekly invoice for Miller'), 'weekly invoice');
  assert.equal(nameIn('the notes for work'), 'notes for work');
});

test('answers to what changes', () => {
  const date = { choices: [{ id: 'words', text: 'The first of this month' }, { id: 'ask', text: 'It changes' }, { id: 'same', text: 'Always the same' }] };
  assert.equal(pick('the first of this month every time', date), 'words');
  assert.equal(pick('yes', date), 'words');
  const plain = { choices: date.choices.slice(1) };
  for (const [s, id] of [['it changes', 'ask'], ['that changes every time', 'ask'], ['always the same', 'same'], ['it never changes', 'same'], ['it doesn’t change'.replace('’', "'"), 'same'], ['different each time', 'ask'], ['what is the weather', '']]) assert.equal(pick(s, plain), id, s);
});

test('steps in plain words, with what can be changed about them', () => {
  assert.deepEqual(explain('set Customer: {c}', [{ key: 'c', label: 'Customer' }]), { text: 'Fill in “Customer” with [Customer]', kind: 'do', risky: false, value: '[Customer]' });
  assert.equal(explain('press Send').risky, true);
  assert.equal(explain('key ctrl+s').text, 'Save it');
  assert.equal(withValue('set "Time: from": 9:00\\n', '10:30'), 'set "Time: from": 10:30\\n');
  assert.equal(withValue('yours Type your password | Accounts', 'Sign in'), 'yours Sign in | Accounts');
  for (const r of READY) for (const l of r.lines) assert.ok(explain(l, r.params).text.length > 3, l);
});

test('steps are added, moved and reworded by hand, and [Customer] stands for what is different each time', () => {
  const { reworded, moved, added } = require('../src/main/teach/edit');
  const skill = { name: 'bill', params: [], lines: ['open https://billing.example.com', 'until Customers', 'press New invoice', 'set Subject: Invoice for Miller', 'press Send'] };
  const one = reworded(skill, 3, 'Invoice for [Customer]');
  assert.equal(one.lines[3], 'set Subject: Invoice for {customer}');
  assert.deepEqual(one.params, [{ key: 'customer', label: 'Customer', kind: 'text', value: 'Miller', ask: true }], 'what stood there is what it was last time');
  const two = added({ ...skill, ...one }, 'set', 'Customer: [customer]', 2);
  assert.deepEqual([two.lines[3], two.params.length], ['set Customer: {customer}', 1], 'the same gap');
  assert.equal(added({ ...skill, ...one }, 'type', 'Due [Due date]').params[1].key, 'due_date');
  assert.equal(added(skill, 'key', 'Control + Shift + S').lines.at(-1), 'key ctrl+shift+s');
  assert.throws(() => added(skill, 'set', 'Miller'), /colon/);
  assert.throws(() => proper({ ...skill, ...added(skill, 'open', 'tool.exe') }), /may not start a program file/);
  assert.deepEqual(moved(skill, 2, -1).lines.slice(0, 3), ['press New invoice', 'open https://billing.example.com', 'until Customers'], 'the waiting stays with its step');
  assert.equal(moved(skill, 0, -1), null);
  // Brackets that were there before are only brackets, and a gap can be written in full again.
  assert.equal(reworded({ params: [], lines: ['type [Draft] Hello'] }, 0, '[Draft] Hello there').lines[0], 'type [Draft] Hello there');
  const s = proper({ name: 'bill', ...reworded({ ...skill, ...one }, 3, 'Invoice for Baker') });
  assert.deepEqual([s.params, s.lines[3]], [[], 'set Subject: Invoice for Baker']);
});

test('a button is found by what stays of its name, and by its old name after it was called something else', () => {
  const { repaired } = require('../src/main/teach/run');
  const shown = distil([{ k: 'screen', title: 'Mail', exe: 'mail' }, { k: 'click', name: 'Inbox (3)', type: 50000 }, { k: 'click', name: 'Save as… (Ctrl+Shift+S)', type: 50000 }], { appName: () => 'Mail', now: NOW });
  assert.ok(shown.lines.includes('press Inbox (3) | Inbox') && shown.lines.includes('press Save as… (Ctrl+Shift+S) | Save as'), shown.lines.join('\n'));
  const skill = { lines: ['open Mail', 'press Send', 'press Close'], params: [], from: 'taught' };
  const went = (names) => names.map((line) => ({ op: line.split(' ')[0], line, sure: true }));
  assert.deepEqual(repaired(skill, {}, went(['open Mail', 'press Send now', 'press Close'])), ['open Mail', 'press Send now | Send', 'press Close']);
  assert.deepEqual(repaired(skill, {}, went(['open Mail', 'press More', 'press Send', 'press Close'])), ['open Mail', 'press More', 'press Send', 'press Close'], 'a step more is no other name');
});

test('a browser that is slow to start is asked again for the address of its page, an empty tab only once', async () => {
  const { Recorder } = require('../src/main/teach/recorder'), { EventEmitter } = require('node:events');
  const lesson = async (answers, title = 'Bob order - Edge') => {
    let asked = 0, front = { id: 7, title, exe: 'msedge' };
    const uia = { find: async () => answers[asked++] ?? null, focused: async () => null, lookAt: async () => null };
    const watch = Object.assign(new EventEmitter(), { start() {}, stop() {} }), r = new Recorder({ watch, uia, input: { front: () => front } });
    r.start();
    await r.line;
    const [act] = await r.stop();
    return { url: act.url, asked };
  };
  assert.deepEqual(await lesson([null, { value: 'shop.example.com/order' }]), { url: 'https://shop.example.com/order', asked: 2 });
  assert.deepEqual(await lesson([{ value: '' }], 'New tab - Edge'), { url: '', asked: 1 });
  assert.deepEqual(await lesson([]), { url: '', asked: 3 });
});

test('addresses lose what belongs to one visit only', () => {
  assert.equal(clean('mail.example.com/a?utm_source=x&id=7&token=abc'), 'https://mail.example.com/a?id=7');
  for (const no of ['about:blank', 'chrome://settings', 'hello world', '', 'file:///c:/x']) assert.equal(clean(no), '', no);
  assert.equal(clean('https://me:secret@example.com/'), 'https://example.com');
});
