'use strict';
// Setting up the browser link: the driver and the list of steps, on a pretend browser. What a real Chrome, Edge or
// Firefox tells Windows about its page has to be seen on Windows.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const createFlow = require('../src/main/browser-link/flow');
const createDriver = require('../src/main/browser-link/driver');
const { pretend, FOLDER } = require('./pretend-extensions');

const turn = () => new Promise((r) => setImmediate(r));
/** Its clock only moves while something waits, so nothing here takes real time. */
function rig(t, browser = 'chrome', more = {}) {
  const pc = pretend(browser, more), flags = [];
  let clock = 1e12;
  const pause = async (ms, _v, { signal } = {}) => { clock += ms; await turn(); signal?.throwIfAborted(); pc.tick?.(); };
  const flow = createFlow({ host: pc.host, driver: createDriver(pc, { pause }), input: pc.input, light: pc.light, pause, now: () => clock,
    copy: (text) => { pc.copied = text; }, say: (text) => pc.spoken.push(text), changed() {}, busy: (on) => flags.push(on), occupied: () => pc.agent.running,
    test: async () => ({ site: pc.tabs[0] || '', tabs: pc.tabs.length }) });
  t.after(() => flow.stop());
  const until = async (ready, most = 6000) => {
    for (let i = 0; i < most; i++) { if (ready()) return; await turn(); }
    assert.fail('it never came to that: ' + JSON.stringify([flow.view(), pc.log.slice(-6), pc.spoken]));
  };
  const steps = () => flow.view().steps.map((s) => s.id + ':' + s.state).join(' ');
  return { pc, flow, until, steps, flags, now: () => clock, later: (ms) => { clock += ms; } };
}

test('nothing is touched before the answer, and "do it for me" goes all the way and tries the link at the end', async (t) => {
  const { pc, flow, until, steps, flags } = rig(t, 'chrome', { tabs: ['example.com', 'news.org'] });
  const f = flow.ask('chrome');
  assert.equal(f.phase, 'ask');
  assert.equal(steps(), 'link:todo page:todo developer:todo folder:todo connect:todo');
  for (let i = 0; i < 20; i++) await turn();
  assert.deepEqual(pc.log, []);
  assert.equal(flow.begin('do', 'another question'), false);
  assert.deepEqual(pc.log, []);
  flow.begin('do', f.id);
  await until(() => flow.view().phase === 'done');
  assert.equal(steps(), 'link:done page:done developer:done folder:done connect:done');
  assert.deepEqual(pc.log.filter((l) => !l.startsWith('may I')), ['register chrome', 'keys ctrl+t', 'type chrome://extensions', 'keys delete', 'keys enter', 'press devMode', 'press loadUnpacked', 'put ' + FOLDER.chrome, 'press 1']);
  assert.equal(pc.log.filter((l) => l.startsWith('may I')).length, 3); // each press goes past the question that "always ask" puts
  assert.equal(pc.chosen, FOLDER.chrome);
  assert.equal(flow.view().result.text, 'Connected. I can see that you have example.com open, and 1 more.');
  assert.deepEqual(pc.spoken, ['Connected. I can see that you have example.com open, and 1 more.']);
  assert.deepEqual(flags, [true, false]);
});

test('Bob goes on from where it stands: what is done already is not done again', async (t) => {
  const { pc, flow, until } = rig(t, 'edge', { page: true, developer: true, registered: true });
  flow.begin('do', flow.ask('edge').id);
  await until(() => flow.view().phase === 'done');
  assert.ok(!pc.log.some((l) => /keys|devMode/.test(l)), pc.log.join());
  assert.ok(pc.log.includes('press loadUnpacked'));
  // And when all of it is there, only the test is left.
  const there = rig(t, 'chrome', { registered: true, connected: true, version: '8.0.0' });
  there.flow.start('setup', 'chrome', 'do');
  await there.until(() => there.flow.view().phase === 'done');
  assert.deepEqual(there.pc.log, []);
  assert.match(there.flow.view().result.text, /^Connected\. No web page is open/);
});

test('loaded earlier but not connected: the extension is loaded again instead of a second time', async (t) => {
  const { pc, flow, until } = rig(t, 'chrome', { page: true, developer: true, loaded: '8.0.0', other3: true });
  flow.begin('do', flow.ask('chrome').id);
  await until(() => flow.view().phase === 'done');
  assert.deepEqual(pc.log.filter((l) => l.startsWith('press')), ['press dev-reload-button']);
  assert.equal(pc.connected, true);
  // Switched off by its own switch, it is switched on.
  const off = rig(t, 'chrome', { page: true, developer: true, loaded: '8.0.0', on: false });
  off.flow.begin('do', off.flow.ask('chrome').id);
  await off.until(() => off.flow.view().phase === 'done');
  assert.deepEqual(off.pc.log.filter((l) => l.startsWith('press')), ['press enableToggle']);
});

for (const [what, more, step, why] of [
  ['a page that does not open', { deaf: ['page'] }, 'page', /couldn’t confirm that the page opened/],
  ['a switch that does nothing', { deaf: ['developer'] }, 'developer', /switch didn’t turn on/],
  ['a switch that is locked', { locked: true }, 'developer', /switch is locked/],
  ['a page in words he does not know', { shy: true }, 'developer', /can’t find the Developer mode switch/],
  ['a page he cannot read', { unread: true, page: true }, 'developer', /can’t read that page/],
  ['a window that never opens', { deaf: ['load'] }, 'folder', /window for choosing a folder has closed/],
  ['a box that holds another folder', { wrong: true }, 'folder', /couldn’t check that the right folder/],
  ['a folder that the browser refuses', { deaf: ['choose'] }, 'folder', /hasn’t shown up/],
  ['a link that stays silent', { silent: true }, 'connect', /hasn’t connected/],
  ['a user who takes over', { page: true, takeover: true, deaf: ['field'] }, 'folder', /You took over/],
  ['a no to one press', { refuses: /Developer/ }, 'developer', /left that to you/],
]) test('Bob hands over at the first step that he cannot confirm, and says why: ' + what, async (t) => {
  const { pc, flow, until } = rig(t, 'chrome', more);
  flow.begin('do', flow.ask('chrome').id);
  await until(() => flow.view().mode === 'guide');
  assert.equal(flow.view().steps.find((s) => s.state === 'now').id, step);
  assert.match(flow.view().why, why);
  assert.match(pc.spoken.at(-1), /I’ll show you where to press\.$/);
  if (pc.wrong) assert.equal(pc.chosen, undefined, 'a folder that nobody checked was chosen');
  const presses = pc.log.length;
  for (let i = 0; i < 60; i++) await turn();
  assert.equal(pc.log.length, presses, 'he went on pressing');
});

test('"Guide me": he presses nothing, the list ticks itself off, and the light and the clipboard follow the step', async (t) => {
  const { pc, flow, until, steps } = rig(t, 'chrome', { tabs: ['example.com'], other3: true });
  const at = (id) => until(() => flow.view().steps.find((s) => s.state === 'now')?.id === id);
  flow.begin('guide', flow.ask('chrome').id);
  await at('page');
  await until(() => pc.marks.length);
  assert.equal(pc.copied, 'chrome://extensions/');
  assert.deepEqual([pc.marks.at(-1).x, pc.marks.at(-1).n, pc.marks.at(-1).total, pc.marks.at(-1).keys], [undefined, 2, 5, ['ctrl', 'v']]);
  pc.page = true;
  await at('developer');
  await until(() => pc.marks.at(-1).n === 3);
  assert.deepEqual([pc.marks.at(-1).x, pc.marks.at(-1).text], [100, 'Turn on Developer mode.']);
  pc.developer = true;
  await at('folder');
  await until(() => pc.marks.at(-1).n === 4);
  assert.deepEqual([pc.marks.at(-1).x, pc.copied], [200, FOLDER.chrome]);
  pc.picker = true;
  await until(() => pc.marks.at(-1).keys);
  assert.match(flow.view().steps[3].hint, /Press Ctrl\+V/);
  assert.equal(flow.view().picking, 'paste');
  pc.field = FOLDER.chrome;
  await until(() => /Select Folder/.test(pc.marks.at(-1).text || '') && !pc.marks.at(-1).keys);
  assert.match(flow.view().steps[3].hint, /That’s the one/);
  assert.equal(flow.view().picking, 'choose');
  Object.assign(pc, { picker: null, loaded: '8.0.0' });
  await at('connect');
  await until(() => pc.marks.at(-1).x === 800);
  assert.equal(steps(), 'link:done page:done developer:done folder:done connect:now');
  pc.wake();
  await until(() => flow.view().phase === 'done');
  assert.ok(!pc.log.some((l) => /^(?:press|keys|type|put|click)/.test(l)), pc.log.join());
  assert.equal(pc.marks.at(-1), 'end 5');
  assert.equal(pc.spoken.at(-1), 'Connected. I can see that you have example.com open.');
});

test('the light goes out in another window, and he looks seldom while nothing moves, and not for ever', async (t) => {
  const { pc, flow, until, now } = rig(t, 'chrome', { page: true });
  flow.begin('guide', flow.ask('chrome').id);
  await until(() => pc.marks.at(-1)?.x === 100);
  pc.other = true;
  await until(() => pc.marks.at(-1) === 'pause');
  pc.idle = 60e3; // nobody has touched anything
  const looks = pc.looks, since = now();
  await until(() => now() - since > 60e3);
  assert.ok(pc.looks - looks < 60e3 / 600 / 4, 'looked ' + (pc.looks - looks) + ' times in a minute');
  await until(() => flow.view().phase === 'stopped', 20000);
  assert.ok(now() - since < 11 * 60e3);
  assert.match(flow.view().why, /stopped watching/);
  // "Go on" takes it up again at the same place.
  flow.begin('do', flow.view().id);
  pc.other = false;
  await until(() => flow.view().phase === 'done');
});

test('they can change hands in the middle, and stop at any time', async (t) => {
  const { pc, flow, until } = rig(t);
  flow.begin('guide', flow.ask('chrome').id);
  await until(() => pc.copied);
  flow.begin('do', flow.view().id);
  await until(() => flow.view().phase === 'done');
  const stop = rig(t);
  stop.flow.begin('do', stop.flow.ask('chrome').id);
  await stop.until(() => stop.pc.log.includes('press devMode'));
  stop.flow.stop('Stopped.');
  const { length } = stop.pc.log;
  for (let i = 0; i < 60; i++) await turn();
  assert.equal(stop.pc.log.length, length);
  assert.deepEqual([stop.flow.view().phase, stop.flow.view().why, stop.flags.at(-1)], ['stopped', 'Stopped.', false]);
  stop.flow.ask('chrome');
  stop.flow.stop();
  assert.equal(stop.flow.view(), null);
  stop.flow.ask('chrome');
  stop.later(6 * 60e3);
  assert.equal(stop.flow.asking(), false);
});

test('Firefox has no Developer mode, and takes the manifest itself', async (t) => {
  const { pc, flow, until } = rig(t, 'firefox');
  const f = flow.ask('firefox');
  assert.deepEqual(f.steps.map((s) => s.id), ['link', 'page', 'folder', 'connect']);
  flow.begin('do', f.id);
  await until(() => flow.view().phase === 'done');
  assert.deepEqual(pc.log.filter((l) => !l.startsWith('may I')), ['register firefox', 'launch firefox about:debugging#/runtime/this-firefox', 'press Load Temporary Add-on…', 'put ' + FOLDER.firefox, 'press 1']);
});

test('after an update of Bob only Reload is pressed, on his own card', async (t) => {
  const { pc, flow, until } = rig(t, 'chrome', { registered: true, connected: true, version: '6.3.0', loaded: '6.3.0', developer: true, other3: true });
  flow.start('reload', 'chrome', 'do');
  await until(() => flow.view().phase === 'done');
  assert.deepEqual(pc.log.filter((l) => l.startsWith('press')), ['press dev-reload-button']);
  assert.equal(pc.version, '8.0.0');
  assert.ok(!pc.log.includes('register chrome'));
});

test('between other cards he finds the buttons of his own, and none at all rather than a neighbour\'s', async () => {
  const look = (browser, items, notes) => createDriver({ agent: {},
    input: { listWindows: () => [{ id: 1, title: 'Extensions', exe: browser === 'edge' ? 'msedge' : browser, front: true }], windowInfo: () => ({}) },
    uia: { address: async () => ({ address: browser === 'firefox' ? 'about:debugging#/runtime/this-firefox' : browser + '://extensions/' }),
      outline: async () => ({ items, notes, headings: [], grey: [] }) } }).look(browser);
  const words = (name, x, y) => ({ name, type: 50020, x, y }), button = (name, automationId, x, y) => ({ name, automationId, type: 50000, x, y });
  const HIS = 'jijickbbihkinhfaedbphfjhelpidnhi', OTHER = 'abcdefghijklmnopabcdefghijklmnop';
  // As a real Chrome lays them out: his card at the left of the second row, and the arrow above it is the nearer one.
  const cards = [[514, 337, OTHER], [514, 557, HIS], [926, 557, OTHER.replace('a', 'b')]];
  const seen = await look('chrome', cards.flatMap(([x, y]) => [button('Reload', 'dev-reload-button', x + 134, y + 70), button('Remove', 'removeButton', x - 62, y + 70), { ...button('On', 'enableToggle', x + 175, y + 70), on: true }]),
    cards.flatMap(([x, y, id]) => [words(id === HIS ? 'Bob for Browser' : 'Other', x - 54, y - 88), words('ID: ' + id, x, y)]));
  for (const [what, x] of [['reload', 648], ['remove', 452], ['on', 689]]) assert.deepEqual([seen.card[what].x, seen.card[what].y], [x, 627], what);
  // Firefox: one below the other, Reload and Remove at the foot of each card.
  const fox = await look('firefox', [100, 300, 500].flatMap((y) => [button('Reload', '', 800, y + 95), button('Remove', '', 880, y + 95)]),
    [100, 300, 500].flatMap((y) => [words(y === 300 ? 'Bob for Browser' : 'Other', 200, y), words(y === 300 ? 'bob-browser@skyplunge.com' : 'other' + y + '@example.com', 300, y + 60)]));
  assert.deepEqual([fox.card.reload.y, fox.card.remove.y], [395, 395]);
  // A page laid out in some other way, with the arrows above the IDs: the next one down is not his.
  const odd = await look('edge', [100, 300].map((y) => button('Reload', 'dev-reload-button', 600, y - 20)), [words('ID: ' + HIS, 500, 100), words('ID: ' + OTHER, 500, 300)]);
  assert.equal(odd.card.reload, null);
});

test('taking Bob out ends with the person, and counts only once his card is really gone', async (t) => {
  const { pc, flow, until, steps } = rig(t, 'chrome', { loaded: '8.0.0', developer: false, other3: true });
  flow.start('remove', 'chrome', 'do');
  await until(() => flow.view().mode === 'guide');
  assert.equal(steps(), 'page:done gone:now');
  for (let i = 0; i < 60; i++) await turn();
  assert.equal(flow.view().phase, 'going', 'the name is still there, though its id is hidden');
  assert.ok(!pc.log.some((l) => l.startsWith('press')));
  pc.loaded = '';
  await until(() => flow.view().phase === 'done');
  assert.match(pc.spoken.at(-1), /^Removed\./);
});

test('a link that belongs to another copy of Bob ends it with the reason', async (t) => {
  const { pc, flow, until } = rig(t, 'chrome', { taken: true });
  flow.begin('do', flow.ask('chrome').id);
  await until(() => flow.view().phase === 'stopped');
  assert.match(flow.view().why, /Another copy of Bob/);
  assert.deepEqual(pc.log, ['register chrome']);
});
