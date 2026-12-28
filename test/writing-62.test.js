'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const { mkdtempSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { EventEmitter } = require('node:events');
const { controller } = require('../src/main/writing/controller');
const { direct } = require('../src/main/daily/common');
const setup = require('../src/main/parts/writing');

function pc(t, dir = mkdtempSync(join(tmpdir(), 'test-writing-')), values = {}) {
  const r = { dir, values, events: {}, account: 'first', input: 10, opened: [], requests: [], bound: new Map(), writes: [], display: [], windows: 0, unlock: true };
  const talk = Object.assign(new EventEmitter(), { use() {}, active: true });
  const home = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => true });
  const front = r.front = { id: 3, exe: 'notepad.exe', title: 'Notebook - Notepad' };
  const caret = { x: 165, y: 345, h: 25, w: 1 };
  const target = r.target = { text: '', after: '', line: 0, id: 'area', name: 'Document', window: front.title, type: 50030, caret, readonly: false, password: false };
  const raw = {
    frontWindow: () => front, foreground: () => front.id, pidOf: () => 30, titleOf: () => front.title, popupsOver: () => [],
    anyKeyDown: () => false, inputStamp: () => r.input, inputAge: () => 40,
  };
  const ctx = r.ctx = {
    isWin: true, app: { getPath: () => dir }, talk, agent: {}, parts: {}, writing: { soon: 5 },
    settings: { key: () => r.account, get: (k) => r.values[k], set: (patch) => Object.assign(r.values, patch) },
    onSettings: (fn) => { r.settingsHeard = fn; }, broadcast: () => r.settingsHeard?.(),
    electron: {
      powerMonitor: new EventEmitter(),
      safeStorage: { isEncryptionAvailable: () => r.unlock, encryptString: (v) => Buffer.from(v), decryptString: (b) => b.toString() },
      globalShortcut: { register(k, cb) { if (r.bound.has(k)) return false; r.bound.set(k,cb); return true; }, unregister: (k) => r.bound.delete(k) },
    },
    input: { raw, complete: (hwnd, words) => { r.writes.push(words); target.text += words; r.input++; return true; } },
    uia: { writing: async (hwnd, options) => { r.requests.push(options); return structuredClone(target); } },
    home: { page: (name, api) => { r.page = api; }, tell() {}, window: () => home, open: (name) => r.opened.push(name) },
    makeWindow: (name, opts) => {
      r.windows++;
      assert.equal(name, 'completion');
      const view = Object.assign(new EventEmitter(), {
        webContents: new EventEmitter(), isDestroyed() { return this.gone; },
        setBounds(rect) { this.rect = rect; }, setIgnoreMouseEvents(v) { this.noClicks = v; },
        setContentProtection(v) { this.secure = v; }, setAlwaysOnTop() {},
        hide() { this.visible = false; }, showInactive() { this.visible = true; },
        destroy() { this.gone = true; this.emit('closed'); },
      });
      return (r.view = view);
    },
    listen: (_, event, fn) => {
      assert.equal(r.events[event], undefined, 'the prior session must release ' + event);
      r.events[event] = fn;
      return () => { delete r.events[event]; };
    },
    send: (_, channel, data) => r.display.push(data),
    toDip: ({ x,y }) => ({ x,y }),
    screen: { getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1400, height: 1000 } }) },
    onQuit: (fn) => t.after(fn),
  };
  return r;
}
function settings(t, dir, values) {
  const r = pc(t, dir, values);
  r.api = setup(r.ctx);
  const id = r.page.enter();
  r.call = (name,data) => r.page[name]({ id, data });
  r.ask = (s, how = 'spoken') => direct(r.ctx.talk,s,how)?.run();
  r.save = (prefs) => r.call('save', { revision: r.call('view').revision, prefs });
  r.said = [];
  r.ctx.talk.on('local-caption', (c) => r.said.push(c.text));
  return r;
}
function writer(t, snippets, opts = {}, deps = {}) {
  const r = pc(t);
  r.stats = [];
  r.memory = [];
  r.writer = controller(r.ctx, { snippets, allowed: ['notepad'], blocked: [], frequent: [], ...opts }, {
    active: () => true, count: (...x) => r.stats.push(x), remember: (s) => r.memory.push(s), refuse: () => { r.refused = true; },
  }, { manual: true, ...deps });
  r.edit = (text, patch) => { r.input++; Object.assign(r.target, patch, { text }); return r.writer.tick(); };
  r.paint = () => {
    if (!r.display.length) r.events['signs:prepared']();
    r.events['signs:painted'](r.display.at(-1)?.id);
  };
  t.after(() => r.writer.close());
  return r;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('“Help me while I write” takes the private Session route and turns the switch on, without anything to choose first', async (t) => {
  const { everyone } = require('./all-parts');
  const pages = new Map(), b = await everyone(t, { pages, real: true });
  assert.ok(pages.has('writing'));
  const heard = [], said = [];
  b.talk.on('transcript', ({ text }) => heard.push(text));
  b.talk.on('local-caption', (c) => said.push(c.text));
  b.say('Bob, help me while I write.');
  await b.answered();
  assert.ok(!b.opened.includes('writing'), 'no page is needed for it');
  assert.match(said.at(-1), /^On\.|Windows|It’s on/);
  assert.doesNotMatch(JSON.stringify([heard, b.agent.history]), /help me while/i);
});
test('No editor is read while the switch is off. Once on it stays on: after “stop”, a rest, a locked screen and a restart.', async (t) => {
  const r = settings(t), start = 'help me while I write';
  await wait(20);
  assert.deepEqual([r.call('view').on, r.call('view').active, r.windows, r.requests.length], [false, false, 0, 0]);
  r.ask(start, null);
  assert.equal(r.call('view').on, false, 'only a direct wish');
  assert.equal(r.ask('always help me while I write'), undefined);
  r.ask('Open writing settings');
  assert.equal(r.opened.at(-1), 'writing');
  assert.equal(r.windows, 0);

  r.ask(start);
  assert.deepEqual([r.values.suggest, r.call('view').on, r.call('view').active, r.windows], [true, true, true, 1]);
  assert.match(r.said.at(-1), /^On\. When you pause, I send that paragraph to OpenAI/);
  assert.deepEqual(r.call('view').prefs.allowed, ['word', 'outlook', 'gmail', 'notepad'], 'everywhere else is theirs to add');
  r.ctx.talk.emit('stopped');
  r.ctx.talk.emit('state', { state: 'off' });
  assert.equal(r.call('view').active, true);

  const { powerMonitor } = r.ctx.electron;
  powerMonitor.emit('lock-screen');
  assert.deepEqual([r.call('view').on, r.call('view').active], [true, false]);
  assert.equal(r.view.gone, true);
  assert.deepEqual(Object.keys(r.events), []);
  powerMonitor.emit('suspend');
  powerMonitor.emit('unlock-screen');
  assert.equal(r.call('view').active, false, 'the PC still sleeps');
  powerMonitor.emit('resume');
  assert.equal(r.call('view').active, true);

  const again = settings(t, r.dir, r.values);
  assert.equal(again.windows, 0, 'not while all else is starting');
  for (let i = 0; i < 80 && !again.call('view').active; i++) await wait(25); // a busy PC takes its time
  assert.equal(again.call('view').active, true);
  again.ask('stop writing suggestions');
  assert.deepEqual([again.values.suggest, again.call('view').active, again.view.gone], [false, false, true]);
  assert.match(again.said.at(-1), /nothing any more/);
});
test('The switch is a plain setting: whoever turns it, in Settings or by voice, turns the same one', (t) => {
  const r = settings(t);
  r.ctx.settings.set({ suggest: true });
  r.ctx.broadcast();
  assert.equal(r.call('view').active, true);
  r.ctx.settings.set({ suggest: false });
  r.ctx.broadcast();
  assert.equal(r.call('view').active, false);
  assert.deepEqual([r.call('turn', { on: true }).active, r.values.suggest], [true, true]);
  assert.deepEqual([r.call('turn', { on: false }).active, r.values.suggest], [false, false]);
});
test('What somebody chose in an earlier version counts, and stays locked away under their key', async (t) => {
  const r = settings(t);
  const prefs = { allowed: ['notepad','unknown'], style: 'Friendly', snippets: ['Good morning'], files: true };
  assert.equal(r.save(prefs).active, false);
  assert.equal(r.windows, 0);
  assert.deepEqual(r.requests, []);
  const fresh = settings(t, r.dir), view = fresh.call('view');
  assert.deepEqual(view.prefs.allowed, ['notepad']);
  assert.deepEqual([view.on, view.prefs.style, view.prefs.cloud, view.prefs.files], [false, 'Friendly', false, false]);
  assert.doesNotMatch(readFileSync(join(r.dir,'writing-private.json'),'utf8'), /Good morning|Friendly/);
  fresh.ask('help me while I write');
  assert.match(fresh.said.at(-1), /nothing leaves this PC/, 'they had never said yes to OpenAI');
  // Another key: nothing of the old one, and the switch begins with a no.
  fresh.account = 'second';
  fresh.ctx.talk.emit('account-changed');
  assert.equal(fresh.view.gone, true);
  assert.throws(() => fresh.call('view'));
  assert.deepEqual([fresh.api.options().style, fresh.values.suggest], ['', false]);
  assert.match(fresh.said.at(-1), /new key/);
  fresh.account = 'first';
  fresh.ctx.talk.emit('account-changed');
  assert.equal(fresh.api.options().style, 'Friendly');
  fresh.values.suggest = true;
  fresh.api.drop(fresh.api.list()[0].id);
  assert.deepEqual([fresh.api.options().style, fresh.values.suggest, fresh.api.list()], ['', false, []]);
});
test('A change counts at once without turning anything off. A page from before and invalid names change nothing.', (t) => {
  const r = settings(t);
  assert.throws(() => r.save({blocked: ['a/b.exe']}));
  r.save({ allowed: ['notepad'], cloud: true });
  r.call('turn', { on: true });
  const { gone } = r.view;
  assert.equal(r.save({ allowed: ['word'], blocked: ['Notepad.exe'], style: 'Warm' }).active, true);
  assert.equal(r.view.gone, gone, 'the same session goes on');
  assert.deepEqual(r.call('view').prefs.blocked, ['notepad']);
  assert.throws(() => r.call('save', { revision: 0, prefs: {} }), /Reopen/);
  r.save({ allowed: [] });
  r.call('turn', { on: false });
  r.ask('help me while I write');
  assert.deepEqual([r.opened.at(-1), r.values.suggest], ['writing', false]);
  assert.match(r.said.at(-1), /Every place is off/);
  r.unlock = false;
  assert.throws(() => r.save({style:'unsaved'}));
  assert.equal(r.api.options().style, '');
});
test('What a written page costs is counted on their own typing, and not looked for in programs that nobody allowed', async (t) => {
  const { perPage, kept, TYPICAL } = require('../src/main/writing/pages');
  assert.deepEqual(perPage(kept(null), true), { usd: TYPICAL.small, pages: 0 });
  assert.deepEqual(perPage(kept({ small: { letters: 3000, usd: 0.004 } }), true), { usd: 0.002, pages: 2 });
  assert.deepEqual(perPage(kept({ small: { letters: 'x', usd: -1 } }), true), { usd: TYPICAL.small, pages: 0 });
  // The first number on the page is the one that the bench measures with the real engine.
  const typist = await require('./writing-bench').page({ takes: 3, seed: 7919 });
  assert.ok(Math.abs(typist.small / TYPICAL.small - 1) < 0.25 && Math.abs(typist.large / TYPICAL.large - 1) < 0.25, JSON.stringify(typist));
  const r = writer(t, []);
  await r.edit('One');
  await r.edit('One two');
  await r.edit('One two' + ' pasted'.repeat(9));
  assert.deepEqual(r.stats.filter(([k]) => k === 'typed').map(([, n]) => n), [4], 'what is pasted was not written');
  r.front.exe = 'solitaire.exe';
  r.front.id = 9;
  const asked = r.requests.length;
  for (let i = 0; i < 5; i++) await r.edit('Another text ' + i);
  assert.equal(r.requests.length, asked);
});
test('Only the displayed, protected, non-activating completion owns shortcuts. One word respects punctuation, then Tab takes the rest.', async (t) => {
  const r = writer(t, ['Check one,two,three more']);
  await r.edit('');
  await r.edit('Check');
  assert.equal(r.bound.size,0);
  assert.equal(r.view.noClicks && r.view.secure,true);
  r.paint();
  assert.equal(r.view.visible,true);
  assert.equal(r.display.at(-1).words, ' one,two,three more');
  assert.equal(r.bound.size,3);
  assert.ok(r.stats.find(([k]) => k === 'shown')[1] >= 40);
  await r.bound.get('Control+Right')();
  assert.deepEqual(r.writes, [' one,']);
  assert.equal(r.bound.size,0);
  await r.writer.tick();
  r.paint();
  assert.equal(r.display.at(-1).words,'two,three more');
  await r.bound.get('Tab')();
  assert.deepEqual(r.writes,[' one,','two,three more']);
  assert.equal(r.stats.filter(([k]) => k === 'taken').length,2);
});
test('Switching focus, a password, moved caret, stale paint or a newly protected title cannot receive Tab', async (t) => {
  for (const change of [(r) => r.front.id++, (r) => { r.target.password = true; }, (r) => r.target.caret.x++,
    (r) => { r.front.title = 'Private - Notepad'; }, (r) => { r.target.id = 'other'; }, (r) => { r.target.after = 'other'; }]) {
    const r = writer(t, ['Hello there']);
    await r.edit('');
    await r.edit('Hel');
    r.paint();
    change(r);
    await r.bound.get('Tab')();
    assert.deepEqual(r.writes,[]);
    assert.equal(r.bound.size,0);
  }
  const r = writer(t, ['Hello there']);
  await r.edit('');
  await r.edit('Hel');
  r.input++;
  r.paint();
  assert.equal(r.bound.size,0);
});
test('A shortcut conflict unregisters only Bob’s keys, including partial registrations', async (t) => {
  const r = writer(t, ['Hello there']);
  const other = () => {};
  r.bound.set('Control+Right',other);
  await r.edit('');
  await r.edit('Hel');
  r.paint();
  assert.equal(r.refused,true);
  assert.deepEqual([...r.bound], [['Control+Right',other]]);
});
test('Cursor navigation cannot learn a sentence or schedule another request, even after a real edit', async (t) => {
  const offered = [];
  const r = writer(t, [], { cloud: true, learn: true }, { suggestions: () => ({ reset() {}, cancel() {}, update: (v) => offered.push(v.text) }) });
  await r.edit('These are four words', { after: ' on this line.' });
  await r.edit('These are four words now');
  await r.edit('These are four words now on', { after: ' this line.' });
  await r.edit('Another paragraph with many words.', { line: 213, after:'' });
  await r.edit('A line with unknown location', { line:null });
  await r.edit('A line with unknown location now.');
  await r.edit('A new line.', { line: 381, after: null });
  assert.deepEqual(offered, ['These are four words now']);
  assert.deepEqual(r.memory, []);
  assert.ok(r.requests.every((request) => request.position && request.suggest));
});
test('Three visible dismissals quiet just that paragraph, including after returning from another one', async (t) => {
  const r = writer(t, ['Good morning friends']);
  await r.edit('');
  for (const prefix of ['Goo','Good','Good m']) {
    await r.edit(prefix);
    r.paint();
    r.bound.get('Escape')();
  }
  await r.edit('Good mo');
  assert.equal(r.bound.size,0);
  assert.equal(r.display.at(-1), null);
  await r.edit('Goo', { line: 25 });
  await r.edit('Good');
  r.paint();
  assert.equal(r.bound.size,3);
  await r.edit('Good mo', { line: 0 });
  await r.edit('Good mor');
  assert.equal(r.display.at(-1), null);
  assert.equal(r.bound.size,0);
});
test('Repeated, locally typed sentences are learned only after two occurrences during opt-in', async (t) => {
  for (const learn of [true,false]) {
    const r = writer(t, [], {learn});
    for (const line of [0,30]) {
      await r.edit('', {line});
      await r.edit('We can');
      await r.edit('We can meet');
      assert.equal(r.memory.length, 0);
      await r.edit('We can meet today.');
    }
    assert.deepEqual(r.memory,learn ? ['We can meet today.'] : []);
  }
});
