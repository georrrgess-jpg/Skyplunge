'use strict';
// What feeds the strip under the bar and holds the full view (src/main/parts/deck.js), with windows that are only pretended.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const makeDeck = require('../src/main/parts/deck');
const { minute } = require('./deck-minute');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function bench(t, { at = 20, running = true } = {}) {
  const sent = [], heard = {}, skills = [], done = [], quit = [], made = [];
  const now = { ...minute(at, { at0: Date.now() - at * 1000 }) };
  const threads = Object.assign(new EventEmitter(), { list: () => now.threads, act: (id, action, value) => (done.push([id, action, value]), { ok: action !== 'retry', why: 'No longer there.' }) });
  const agent = Object.assign(new EventEmitter(), { running, answer: (...a) => done.push(['approval', ...a]) });
  const talk = Object.assign(new EventEmitter(), { threads, use: (s) => skills.push(s), jobs: { current: running ? { id: 'job-1', title: 'Get everything ready' } : null } });
  const handlers = new Proxy({}, { get: (_, name) => (name === 'boom' ? undefined : (data) => { done.push([name, data]); }), has: () => true });
  const crew = { openPage: () => done.push(['workshop']), asking: { open: [], answer: (id, yes) => done.push(['asked', id, yes]) }, handlers, changed: () => done.push(['changed']), view: () => ({ revision: Math.random(), jobs: now.jobs, past: [], ask: now.up || null }) };
  const input = Object.assign(new EventEmitter(), { gliding: false, bobMovedLast: false, foreground: () => 77, focusOwn: (w) => (w.focused = true), focusWindow: (id) => done.push(['focus', id]) });
  const ctx = {
    talk, agent, input, windows: () => ({ island: { bar: true, moveTop() {} } }), eyes: { current: () => ({ workArea: { x: 0, y: 0, width: 1500, height: 800 } }) }, screen: new EventEmitter(), settings: { get: (k) => k === 'seen' && ctx.seen, view: () => ({ look: 'dark' }) },
    FLOATING: { focusable: false }, parts: { crew, bar: { seat: () => ({ workArea: { x: 1500, y: 0, width: 1000, height: 700 } }) }, sidekick: { isGame: () => !!ctx.game } }, reach: { all: [], add(one) { this.all.push(one); } }, onSettings: (fn) => (heard.settings = fn), onQuit: (fn) => quit.push(fn),
    send: (win, channel, data) => sent.push({ to: win?.bar ? 'bar' : win ? 'view' : '', channel, data }), listen: (win, channel, fn) => (heard[channel] = fn),
    makeWindow(page, options) {
      const win = Object.assign(new EventEmitter(), {
        page, options, bounds: null, through: null, visible: false, focused: false, gone: false, isDestroyed: () => win.gone, isFocused: () => win.focused, isVisible: () => win.visible, setBounds: (b) => (win.bounds = b), setAlwaysOnTop: (...a) => (win.level = a), setFocusable: (on) => (win.focusable = on),
        setContentProtection: (on) => (win.secret = on), setIgnoreMouseEvents: (on) => (win.through = on), showInactive: () => (win.visible = true), hide: () => (win.visible = false), destroy: () => (win.gone = true),
      });
      made.push(win);
      return win;
    },
  };
  const deck = makeDeck(ctx);
  ctx.parts.deck = deck;
  t.after(() => quit.forEach((fn) => fn()));
  const last = (channel) => sent.filter((s) => s.channel === channel).at(-1)?.data;
  return { ctx, deck, sent, heard, skills, done, made, now, talk, agent, input, crew, last, ask: (text, about) => skills[0].match(text, about) };
}

test('the cards below the bar take the mouse where they lie, and nowhere else', (t) => {
  const b = bench(t);
  assert.equal(b.deck.felt(100, 100), false);
  b.heard['deck:rects']([{ x: 50, y: 80, w: 200, h: 90 }, { x: 'no', y: 1, w: 2, h: 3 }, null]);
  assert.equal(b.deck.felt(100, 100), true);
  assert.equal(b.last('deck:over'), true);
  assert.equal(b.deck.felt(100, 171), false);
  assert.equal(b.last('deck:over'), false);
  const n = b.sent.length;
  b.deck.felt(1, 1);
  assert.equal(b.sent.length, n, 'told only when it changes');
});

test('a yes on a card goes to the job that asked, or to the question on the bar', async (t) => {
  const b = bench(t);
  b.crew.asking.open.push({ id: 4, job: { id: 'side-4' }, question: 'May I move them?' });
  b.agent.emit('jobs');
  await sleep(90);
  assert.deepEqual(b.last('deck:asks'), { 'side-4': { id: 4, question: 'May I move them?' } });
  b.heard['deck:answer']({ id: 'side-4', yes: true });
  assert.deepEqual(b.done.at(-1), ['asked', 4, true]);
  b.now.up = { id: 9, question: 'Send it?', job: 'job-1' };
  b.heard['deck:answer']({ id: 'job-1', yes: 'yes' });
  assert.deepEqual(b.done.at(-1), ['approval', false, 'they said no', 9], 'only a real yes is one');
  // He asks something else just before they press: what they have read is not what the yes would be for.
  const m = b.done.length;
  b.crew.asking.open[0].question = 'Send all of them to Ana?';
  b.heard['deck:answer']({ id: 'side-4', yes: true, ask: 'May I move them?' });
  b.heard['deck:answer']({ id: 'side-4', yes: true, ask: '' });
  b.heard['deck:answer']({ id: 'job-1', yes: true, ask: 'Open it?' });
  assert.equal(b.done.length, m, 'a yes to another question counts for none');
  b.heard['deck:answer']({ id: 'side-4', yes: true, ask: 'Send all of them to Ana?' });
  assert.deepEqual(b.done.at(-1), ['asked', 4, true]);
  const n = b.done.length;
  b.heard['deck:answer']({ id: 'side-9', yes: false });
  assert.equal(b.done.length, n, 'nobody asked');
  b.heard['deck:answer']({ id: 'side-9', yes: true });
  assert.deepEqual(b.done.at(-1), ['on', 'side-9'], 'it waited for something they did themselves, and carries on');
});

test('“show me everything you’re doing” opens the full view on the screen of the bar, and closes it again', async (t) => {
  const b = bench(t, { running: false });
  for (const said of ['Show me everything you’re doing', 'Bob, show me everything you are working on right now', 'open the deck', 'Show me your threads, please', 'show me all that you\'re doing at once']) assert.ok(b.ask(said), said);
  for (const said of ['show me what you\'re doing', 'open the deck about whales', 'make a deck', 'show me everything', 'open my deck', 'show me everything you know about whales', 'close the deck']) assert.equal(b.ask(said), null, said);
  assert.equal(b.ask('open the deck', { wasAsked: true }), null, 'an answer to a question of his');
  const said = await b.ask('Show me everything you’re doing').run();
  assert.match(said.answer, /everything/);
  const [win] = b.made;
  assert.equal(win.page, 'deck-view');
  assert.deepEqual(win.bounds, { x: 1500, y: 0, width: 1000, height: 700 });
  assert.equal(win.secret, true, 'Bob sees the screen beneath it');
  assert.equal(win.visible, false, 'not before its page is there');
  b.heard['deck:ready']();
  assert.equal(win.visible, true);
  assert.equal(win.focused, true, 'nothing goes on with the hands, so the keyboard is his');
  const { state } = b.last('deck:show');
  assert.equal(state.threads.length, b.now.threads.length);
  assert.ok(b.sent.some((s) => s.to === 'bar' && s.channel === 'deck:shown' && s.data === true));
  assert.ok(b.ask('close the deck'));
  await b.ask('close the deck').run();
  assert.equal(b.last('deck:shown'), false);
  assert.deepEqual(b.done.filter((d) => d[0] === 'focus'), [['focus', 77]], 'the program gets the keyboard back');
  await sleep(260);
  assert.equal(win.visible, false);
  assert.equal(b.deck.window(), null, 'nobody looks, so nobody makes pictures');
});

test('without anything to show he says so, and “the deck” may then be their slides', async (t) => {
  const b = bench(t, { running: false });
  b.now.threads = [];
  b.now.jobs = [];
  assert.equal(b.ask('open the deck'), null);
  assert.match((await b.ask('show me everything you\'re doing').run()).answer, /Nothing is going on/);
  assert.deepEqual(b.done.at(-1), ['workshop']);
  assert.equal(b.made.length, 0);
});

test('while he works with the mouse, the view takes neither the keyboard nor the clicks from him', async (t) => {
  const b = bench(t);
  b.deck.open();
  b.heard['deck:ready']();
  const [win] = b.made;
  assert.equal(win.focused, false);
  assert.equal(win.through, false);
  b.input.gliding = b.input.bobMovedLast = true;
  b.input.emit('glide', {});
  assert.equal(win.through, true, 'his click goes to what lies beneath');
  b.input.gliding = false;
  await sleep(220);
  assert.equal(win.through, true, 'the pointer is still where he put it');
  b.input.bobMovedLast = false;
  await sleep(220);
  assert.equal(win.through, false, 'the hand on the mouse is theirs again');
  b.heard['deck:keys']({});
  assert.equal(win.focused, false);
  b.heard['deck:keys']({ box: true });
  assert.equal(win.focused, true, 'they want to write in his box');
});

test('what is pressed goes to the list or to the jobs, and only what is known does', async (t) => {
  const b = bench(t);
  b.deck.open();
  b.heard['deck:ready']();
  b.heard['deck:thread']({ id: 'a2', action: 'copy' });
  assert.deepEqual(b.done.at(-1), ['a2', 'copy', undefined]);
  b.heard['deck:do']({ what: 'tell', data: { id: 'side-2', text: 'Only with breakfast' } });
  assert.deepEqual(b.done.at(-1), ['tell', { id: 'side-2', text: 'Only with breakfast' }]);
  const n = b.done.length;
  b.heard['deck:do']({ what: 'lanes', data: 9 });
  assert.equal(b.done.length, n);
  b.heard['deck:thread']({ id: 'side-5', action: 'retry' });
  await sleep(5);
  assert.equal(b.last('deck:said').text, 'No longer there.');
});

test('waiting jobs are done in the order in which they were laid', (t) => {
  const b = bench(t, { at: 40 });
  const movable = b.now.jobs.filter((j) => j.can.first).map((j) => j.id);
  assert.ok(movable.length >= 2, movable.join());
  b.heard['deck:order']([movable[1], 'job-1', movable[0]]);
  assert.deepEqual(b.done.filter((d) => d[0] === 'first').map((d) => d[1]), [movable[0], movable[1]], 'the last that is put first is the first');
});

test('each stage keeps the moment at which it began, and a new plan begins anew', async (t) => {
  const b = bench(t), steps = ['Read', 'Compare', 'Write'];
  b.talk.emit('plan', { steps, at: 1 });
  await sleep(15);
  b.talk.emit('plan', { steps, at: 2 });
  let { plan, began } = b.deck.extra();
  assert.equal(plan.at, 2);
  assert.ok(began[1] > began[0]);
  b.talk.emit('plan', null);
  assert.equal(b.deck.extra().plan.at, 2, 'it can still be seen how it went');
  b.talk.emit('plan', { steps: ['Call', 'Book'], at: 1 });
  ({ plan, began } = b.deck.extra());
  assert.deepEqual(plan.steps, ['Call', 'Book']);
  assert.equal(began.length, 1);
  b.talk.jobs.current = { id: 'job-2', title: 'Another' };
  assert.equal(b.deck.extra().plan, null, 'the plan of another job is not shown with this one');
});

test('over a game nothing opens, and without a view nothing runs', async (t) => {
  const b = bench(t);
  b.ctx.game = true;
  b.agent.emit('state', 'acting', '');
  await sleep(90);
  assert.equal(b.last('deck:quiet'), true);
  assert.equal(b.done.filter((d) => d[0] === 'look').length, 0);
  b.deck.open();
  b.heard['deck:ready']();
  assert.ok(b.done.some((d) => d[0] === 'look'), 'somebody looks at the pictures of his windows');
  b.deck.close();
  assert.deepEqual(b.done.filter((d) => d[0] === 'look').at(-1), ['look', '']);
});
