'use strict';
// Whatever Bob has put on the screen is found by what people call it and by where it stands, and moved and
// resized without the model; and his own features open under any of their names.
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');
const { understand } = require('../src/main/placing/phrases');
const features = require('../src/main/features');
const widgetsPack = require('../src/main/packs/widgets'), featuresPack = require('../src/main/packs/features');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TWO = [{ id: 1, x: 0 }, { id: 2, x: 1920 }].map(({ id, x }) => ({ id, label: '', scaleFactor: 1, internal: false, bounds: { x, y: 0, width: 1920, height: 1080 }, workArea: { x, y: 0, width: 1920, height: 1040 }, size: { width: 1920, height: 1080 } }));
async function desk(t, { two = false } = {}) {
  const b = await everyone(t), { store } = b.widgets.inside;
  if (two) Object.assign(b.ctx.screen, { getAllDisplays: () => TWO, getPrimaryDisplay: () => TWO[0], getDisplayNearestPoint: ({ x }) => TWO[x < 1920 ? 0 : 1] });
  await sleep(350); // until the timers have their cards
  const add = (kind, title, data = {}) => store.add({ kind, title, data });
  return { b, store, add, deck: (title = 'Biology') => add('cards', title, { cards: [['a', 'b'], ['c', 'd']] }), say: (text) => b.route(text) };
}
const at = (w) => `${w.place?.corner}, ${w.fit?.scale || w.look.size}`;

test('resize, put away, restore and close Bob’s menu without touching another app', async (t) => {
  const { b, say, deck, store } = await desk(t, { two: true }), w = deck();
  let bounds = { x: 80, y: 50, width: 900, height: 650 }, small = false, big = false, gone = false;
  const menu = {
    getBounds: () => bounds, setBounds: (r) => (bounds = r), isVisible: () => !gone, isDestroyed: () => gone, isFocused: () => !small && !gone,
    isMinimized: () => small, minimize: () => (small = true), restore: () => (small = false),
    isMaximized: () => big, maximize: () => (big = true), unmaximize: () => (big = false), close: () => (gone = true),
  };
  b.ctx.home.window = () => gone ? null : menu;
  b.ctx.screen.getDisplayMatching = () => TWO[0];
  assert.equal((await say('Could you resize your main menu to be a little bigger?')).who, 'placing');
  assert.equal(bounds.width, 1080);
  await say('make the flashcards take up less space');
  assert.equal(store.get(w.id).look.size, 's');
  await say('minimize this menu');
  assert.equal(small, true);
  await say('bring your menu back up');
  assert.equal(small, false);
  await say('maximize your main window');
  assert.equal(big, true);
  await say('close your menu');
  assert.equal(gone, true);
  assert.equal(b.input.windows.length, 2);
});

test('the sentence that did not work: from the top right of monitor 1 to the middle, and bigger', async (t) => {
  const { say, deck, add, store } = await desk(t, { two: true }), w = deck(), note = add('note', 'Ideas', { text: 'x' });
  const got = await say('Move the flashcards that are in the top right of monitor 1 to the middle of the screen and make it bigger');
  assert.equal(got.who, 'placing');
  assert.equal(got.said, 'Moved to the middle and made bigger.');
  assert.equal(at(w), 'middle middle, l');
  assert.equal(note.place?.corner, undefined);
  await say('Move the flashcards to the bottom left of monitor 2');
  assert.deepEqual([w.place.corner, w.place.screen.id], ['bottom left', 2]);
  await say('Now put it on my other monitor and make it smaller');
  assert.deepEqual([w.place.screen.id, w.look.size], [1, 'm']);
  await say('undo that');
  assert.deepEqual([store.get(w.id).place.screen.id, store.get(w.id).look.size], [2, 'l']);
});

test('timers and all the other cards are moved by their names', async (t) => {
  const { say, store, add, b } = await desk(t);
  await say('Set a timer for 10 minutes');
  await sleep(50);
  const timer = store.of('timer')[0];
  assert.ok(timer, 'the timer has its card');
  for (const [text, want] of [
    ['Move the timer to the middle of the screen', 'middle middle, m'], ['Can you make the timer bigger?', 'middle middle, l'], ['put the timer in the top left', 'top left, l'],
    ['Take the timer that you made and move it to the bottom right corner', 'bottom right, l'], ['the timer is too big', 'bottom right, m'], ['I want the timer in the center', 'middle middle, m'],
    ['see the timer in the middle? can you move it to the top right and make it huge', 'top right, xl'], ['make the timer even bigger', 'top right, 1.95'], ['make the timer normal size', 'top right, m'],
  ]) {
    assert.equal((await say(text)).who, 'placing', text);
    assert.equal(at(timer), want, text);
  }
  for (const [kind, title, data, name] of [['stopwatch', 'Stopwatch', {}, 'stopwatch'], ['progress', 'Reading', { value: 4 }, 'progress bar'], ['weather', 'Weather', {}, 'weather'], ['counter', 'Score', {}, 'counter'], ['note', 'Ideas', { text: 'x' }, 'sticky note'], ['table', 'Plan', { cols: ['a'], rows: [['b']] }, 'table']]) {
    const w = add(kind, title, data);
    assert.ok(w, kind);
    assert.equal((await say(`move the ${name} to the bottom left`)).who, 'placing', name);
    assert.equal(w.place.corner, 'bottom left', name);
  }
  assert.equal(b.agent.running, false);
});

test('of two alike the place tells which, and without one he asks', async (t) => {
  const { say, deck, store } = await desk(t), one = deck('Biology'), two = deck('French');
  store.edit(one.id, { place: { corner: 'top left' } });
  store.edit(two.id, { place: { corner: 'bottom right' } });
  await say('move the flashcards on the left to the middle');
  assert.deepEqual([one, two].map((w) => w.place.corner), ['middle middle', 'bottom right']);
  await say('make the french flashcards bigger');
  assert.deepEqual([one, two].map((w) => w.look.size), ['m', 'l']);
  const third = store.add({ kind: 'note', title: 'Ideas', data: { text: 'x' } }), fourth = store.add({ kind: 'note', title: 'Calls', data: { text: 'y' } });
  const got = await say('move the sticky note to the top right');
  assert.match(got.said, /^Which one: “(?:Ideas|Calls)” or “(?:Ideas|Calls)”\?$/);
  await say('the calls one');
  assert.deepEqual([third.place?.corner, fourth.place?.corner], [undefined, 'top right']);
});

test('what is not his goes where it went before', async (t) => {
  const { say, deck } = await desk(t), w = deck();
  for (const text of ['move the letter to the left', 'move the window to the right', 'move the file to the documents folder', 'make the title bigger', 'move the picture to the top right', 'make this column wider', 'center the heading', 'move the meeting to 3 pm']) {
    const got = await say(text);
    assert.notEqual(got.who, 'placing', text);
    assert.equal(w.place?.corner, undefined, text);
  }
  assert.equal((await say('move the flashcards to monitor 2')).said, 'I see only one monitor here.');
});

test('his features open under any of their names, and what is wanted of them is done', async (t) => {
  const { say, b } = await desk(t);
  const opens = async (text) => (b.opened.splice(0), await say(text), b.opened.at(-1));
  for (const [text, page] of [
    ['bring up your study guide feature', 'guides'], ['Open your study guide feature.', 'guides'], ['open the study guide tool', 'guides'], ['can you pull up the study guides', 'guides'], ['i want to use the study guide thing you built', 'guides'], ['use your study guide feature', 'guides'],
    ['where is the study guide feature', 'guides'], ['launch the cheat sheet maker', 'guides'], ['open the worksheet maker', 'sheets'], ['show me your practice assignments feature', 'sheets'], ['open study mode', 'study'], ['go to the study section', 'study'], ['open your study tab', 'study'], ['where do i find your study guide feature', 'guides'], ['i wanna see your study guides', 'guides'], ['i\'d like to try out your study guide feature', 'guides'], ['bring up that study guide feature of yours', 'guides'],
    ['bring up the flashcard tool', 'study'], ['open your tutorial maker', 'tutorials'], ['bring up the workshop', 'crew'], ['open your rules page', 'rules'], ['open your widgets', 'widgets'], ['open your memory page', 'memory'],
  ]) assert.equal(await opens(text), page, text);
  assert.equal((await say('Open your study guide feature and make one on photosynthesis')).who, 'study-guides');
  assert.equal((await say('Use your worksheet tool to make one about fractions')).who, 'sheets');
  for (const text of ['open the history page', 'open the settings app', 'open the study document', 'open teams', 'open file explorer', 'use the drawing tool in paint', 'open my files', 'go to the news page', 'use the fill tool', 'open the rules document', 'go to the news section', 'go to the privacy section', 'go to the home section', 'use the drawing tool', 'use the browser tool', 'go to the worksheet tab', 'find my worksheet', 'where is my cheat sheet', 'where is the worksheet', 'find the practice problems', 'open my problem set',
    'how do i study', 'i need to study', 'can i study', 'how do i rewind', 'i want to rewind', 'give me your explanation', 'show me your drawing', 'start study mode on my phone', 'use your skills to fix my essay', 'use your browser to find flights to paris']) assert.notEqual((await say(text)).who, 'features', text);
});

test('the model can move, size and find them, and open his pages', async (t) => {
  const { b: all, deck, store, say } = await desk(t), w = deck(), batch = { notes: [] };
  const run = async (line) => {
    const cmd = widgetsPack.ops.widget.parse(line);
    await widgetsPack.ops.widget.run(all.agent, cmd, { batch });
    return batch.notes.at(-1);
  };
  assert.match(await run('move Biology | bottom right | bigger'), /^Moved to the bottom right and made bigger/);
  assert.equal(at(w), 'bottom right, l');
  assert.match(await run('move flashcards | center'), /^Moved to the middle/);
  await assert.rejects(run('move Chemistry notes | center'), /nothing of yours goes by "Chemistry notes".*cards "Biology", middle/s);
  await assert.rejects(run('move Biology | somewhere nice'), /no place or size/);
  await run('close Biology');
  await run('show Biology');
  assert.equal(store.get(w.id).open, true);
  assert.deepEqual(all.parts.placing.outline(), ['cards "Biology", middle']);
  const op = featuresPack.ops.bob;
  all.opened.length = 0;
  await op.run(all.agent, op.parse('open guides'), { batch });
  assert.deepEqual(all.opened, ['guides']);
  assert.throws(() => op.parse('open nothing'), /one of guides/);
  assert.ok(featuresPack.when.test('bring up that study guide thing') && !featuresPack.when.test('open spotify'));
  assert.equal((await say('hide the flashcards')).said, 'Put away.');
  await say('bring the flashcards back');
  assert.equal(store.get(w.id).open, true);
});

test('the explanation, the hologram, the task list and his own window move as well', async (t) => {
  const { b, say } = await desk(t, { two: true }), { ctx } = b, did = [];
  const stub = (name, what) => Object.assign(b.parts[name] ||= {}, { current: () => ({ kind: 'model', title: 'Heart' }), where: () => ({ x: 0.5, y: 0.5, on: 1 }), box: () => null, seat: async (wish, d) => void did.push([name, wish, ...(d ? [d.id] : [])]), ...what });
  stub('canvas');
  assert.equal((await say('move the explanation to the top left of monitor 2 and make it bigger')).said, 'Moved to the top left of the right monitor and made bigger.');
  assert.deepEqual(did.splice(0), [['canvas', { k: 1.25, place: 'top left' }, 2]]);
  await say('make the explanation normal size');
  assert.deepEqual(did.splice(0), [['canvas', { usual: true }]]);
  stub('holo');
  await say('move the hologram to monitor 2');
  await say('make the hologram smaller');
  assert.deepEqual(did.splice(0), [['holo', {}, 2], ['holo', { k: 0.8 }]], 'the hologram itself, and not only the camera in it');

  const { panel } = b.parts.tasks.inside, open = panel.isOpen;
  Object.assign(panel, { isOpen: () => true, at: { x: 1500, y: 20 }, wide: 320, rect: { height: 400 }, keep() {} });
  await say('move your task list to the bottom left');
  assert.ok(panel.at.x < 60 && panel.at.y > 500 && panel.at.y + 400 <= 1040, JSON.stringify(panel.at));
  await say('move the task list to the right side of monitor 2');
  assert.ok(panel.at.x + 320 <= 3840 && panel.at.x > 3400, JSON.stringify(panel.at));
  Object.assign(panel, { isOpen: open, at: null });

  let bounds = { x: 100, y: 100, width: 1000, height: 700 };
  const { window: before } = ctx.home;
  ctx.home.window = () => ({ getBounds: () => bounds, setBounds: (r) => (bounds = r), isVisible: () => true, isMinimized: () => false, isMaximized: () => false });
  ctx.screen.getDisplayMatching = (r) => TWO[r.x < 1920 ? 0 : 1];
  await say('move your window to monitor 2');
  assert.deepEqual(bounds, { x: 2380, y: 170, width: 1000, height: 700 });
  await say('make your window bigger');
  assert.deepEqual([bounds.width, bounds.height], [1200, 840]);
  await say('move the study guide to the left');
  assert.equal(bounds.x, 1920);
  let big = false;
  ctx.home.window = () => ({ getBounds: () => bounds, setBounds: (r) => (bounds = r), isVisible: () => true, isMinimized: () => false, isMaximized: () => big, maximize: () => (big = true), unmaximize: () => (big = false) });
  await say('move your window to the middle and make it huge');
  assert.equal(big, true, 'and it stays so');
  ctx.home.window = before;
});

test('what is said of all of them is done to all, and names that programs have as well are left to those', async (t) => {
  const { say, deck, add } = await desk(t), w = deck(), note = add('note', 'Ideas', { text: 'x' });
  await say('make the flashcards bigger');
  await say('move all my widgets to the left');
  assert.deepEqual([w, note].map((x) => /left$/.test(x.place?.corner || '')), [true, true]);
  await say('make all my widgets bigger');
  assert.notEqual(note.look.size, 'm');
  add('weather', 'Weather'), add('progress', 'Reading', { value: 4 }), add('clock', 'World clock', { zones: [] });
  for (const text of ['move the weather app to the left', 'move the weather window to the left', 'move the weather tab to the right', 'put the weather channel on the left', 'make the weather map bigger', 'make the progress photo bigger', 'move the progress report to the right', 'move the clock app to the left', 'move the timer app to the left',
    'move my practice test to the left', 'put my worksheet on the left', 'move the worksheet to monitor 2']) assert.notEqual((await say(text)).who, 'placing', text);
});

test('other ways to say it', async (t) => {
  const { say, deck } = await desk(t), w = deck();
  for (const [text, want] of [
    ['move the flashcards to the center instead', 'middle middle, m'], ['move the flashcards to the top left of the screen so I can read them', 'top left, m'], ['double the size of the flashcards', 'top left, xl'], ['make the flashcards normal size', 'top left, m'],
    ['increase the flashcards size', 'top left, l'], ['can the flashcards be bigger', 'top left, xl'], ['put the flashcards front and center', 'middle middle, xl'], ['make the flashcards small', 'middle middle, s'], ['make the flashcards full screen', 'middle middle, xl'],
  ]) {
    await say(text);
    assert.equal(at(w), want, text);
  }
  for (const [text, by] of [['move the flashcards down a little', [0, 1]], ['move the flashcards a bit to the left', [-1, 0]], ['nudge it slightly up', [0, -1]], ['move the flashcards a little higher', [0, -1]], ['move it over to the right a bit', [1, 0]]]) assert.deepEqual(understand(text)?.to.by, by, text);
});

test('only whole sentences count', () => {
  for (const text of ['bigger', 'move', 'move the timer', 'make', 'move the timer to the and', 'make a timer', 'put milk on the shopping list', 'move the file to the documents folder', 'open the timer', '']) assert.equal(understand(text), null, text);
  assert.deepEqual(understand('put the timer in the top right on monitor 2').to, { v: 'top', h: 'right', on: { by: 'number', n: 2 } });
  assert.deepEqual(understand('move the timer on the right side of the screen to the left side'), { name: 'the timer', from: { v: '', h: 'right', on: null }, made: false, to: { v: '', h: 'left', on: null }, size: null });
  assert.equal(features.understand('what is a study guide'), null);
  assert.equal(features.understand('how do i study for an exam'), null);
});
