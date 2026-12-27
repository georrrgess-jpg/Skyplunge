'use strict';
// Real voice routing, save-once and drawing code, with a pretend Paint window.
const { home } = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { bench, PNG } = require('./art-bench');
const { forPaint } = require('../src/main/art/paint-said');
const { saveDrawing, openDrawing, showsFile } = require('../src/main/art/paint-file');

async function setup(t, options) {
  const b = await bench(t, options);
  const folder = await fs.mkdtemp(path.join(home, 'Pictures', 'paint-'));
  const opened = [], strokes = [], windows = [{ id: 10, exe: 'mspaint', title: '*My work - Paint', front: true }];
  b.studio.pictures = () => folder;
  b.studio.planner = {};
  b.studio.wide = async () => assert.fail('no screen capture');
  b.input.listWindows = () => windows;
  b.input.front = () => windows[0];
  b.input.stroke = async () => strokes.push('stroke');
  b.input.combo = async () => strokes.push('key');
  b.input.click = async () => strokes.push('click');
  b.agent.apps.launch = async (app) => {
    opened.push(app.cmd);
    windows.push({ id: 10 + opened.length, exe: 'mspaint', title: path.basename(app.cmd[1]) + ' - Paint' });
  };
  const draw = (text, more) => b.studio.saidPaint(forPaint(text), { direct: 'typed', ...more });
  return { ...b, folder, opened, strokes, draw, windows };
}

function buttons(t, { talk, agent, folder }) {
  const actions = {}, calls = [], sent = [], made = [], captions = [];
  const shell = {
    openPath: async (file) => (calls.push(['open', file]), ''),
    showItemInFolder: (file) => calls.push(['show', file]),
    openExternal: (url) => calls.push(['web', url]),
  };
  require('../src/main/parts/start')({
    talk, agent, shell, app: { getPath: () => folder }, parts: {},
    home: { page() {}, tell() {}, window: () => null, ask: async () => undefined },
    settings: { get() {}, key: () => '' }, windows: () => ({ island: {} }),
    send: (_, channel, data) => channel === 'caption' && sent.push(data),
    listen: (_, channel, fn) => (actions[channel] = fn), onSettings() {}, onQuit: (fn) => t.after(fn),
  });
  talk.on('made', (e) => made.push(e));
  talk.on('caption', (c) => captions.push(c));
  return { actions, calls, sent, made, captions, shell };
}

test('each saved Paint drawing carries its own working file buttons, including after a failed launch', async (t) => {
  const b = await setup(t);
  const { actions, calls, sent, made, captions } = buttons(t, b);
  for (const ok of [true, false]) {
    if (!ok) b.agent.apps.launch = async () => { throw new Error('No Paint'); };
    await b.talk.submit('draw an apple in MS Paint', { direct: 'typed' });
    await b.settled();
    const { file } = made.at(-1), result = captions.at(-1);
    assert.equal(made.at(-1).ok, ok);
    assert.equal(path.dirname(file), path.join(b.folder, 'Bob'));
    assert.equal((await fs.readFile(file)).toString('base64'), PNG.split(',')[1]);
    assert.equal(result.kind, 'done', 'a saved PNG is the final result and carries both buttons');
    assert.equal(result.stock, false, 'the file name is private');
    if (!ok) assert.match(result.text, /couldn’t confirm/);
    assert.ok(result.text.includes(path.basename(file)));
    assert.deepEqual(result.acts.map((a) => [a.label, a.data]), [['Open', file], ['Show in folder', file]]);
    for (const a of result.acts) await actions[a.send](a.data);
    assert.deepEqual(calls.splice(0), [['open', file], ['show', file]]);
  }
  assert.notEqual(made[0].file, made[1].file);
  b.b.blank = true;
  await b.talk.submit('draw a cat in MS Paint', { direct: 'typed' });
  await b.settled();
  assert.equal(made.at(-1).file, undefined);
  assert.equal(captions.at(-1).acts, undefined);
  b.talk.emit('caption', { kind: 'done', text: 'Something else.' });
  await new Promise(setImmediate);
  assert.deepEqual(sent, [], 'no duplicate or stale action rows');
});

test('cancelled, missing and superseded files do not offer buttons on the next answer', async (t) => {
  const talk = new EventEmitter(), file = path.join(home, 'Pictures', 'apple.png');
  const { sent, actions, calls } = buttons(t, { talk, agent: new EventEmitter(), folder: home });
  const done = () => talk.emit('caption', { kind: 'done', text: 'Done.' });
  for (const event of [{}, { file: 'relative.png' }, { file, stopped: true }, { file, ok: false }, { file: null }]) {
    talk.emit('made', event);
    done();
    await new Promise(setImmediate);
  }
  for (const kind of ['error', 'clear', 'say', 'done']) {
    talk.emit('made', { file });
    talk.emit('caption', { kind, text: 'Changed.' });
    done();
    await new Promise(setImmediate);
  }
  assert.deepEqual(sent, []);
  await actions['island:open'](file);
  actions['island:show'](file);
  assert.deepEqual(calls, []);
});

test('old shell permissions expire while a re-offered button and twelve recent answers still work', async (t) => {
  const talk = new EventEmitter(), file = (i) => path.join(home, 'Pictures', `drawing-${i}.png`);
  const { actions, calls } = buttons(t, { talk, agent: new EventEmitter(), folder: home });
  const pair = (i) => ['island:open', 'island:show'].map((send) => ({ send, data: file(i) }));
  const offer = (i) => talk.emit('caption', { kind: 'done', text: `Drawings ${i}`, acts: [...pair(i), ...pair(i + 1)] });
  for (let i = 0; i < 32; i += 2) offer(i);
  talk.emit('caption', { kind: 'done', text: 'Open the first drawing', acts: [pair(0)[0]] });
  for (let i = 32; i < 40; i += 2) offer(i);
  actions['island:show'](file(0));
  await actions['island:open'](file(1));
  assert.deepEqual(calls, [], 'only the re-offered operation survives');
  await actions['island:open'](file(0));
  actions['island:show'](file(18));
  await actions['island:open'](file(39));
  assert.deepEqual(calls, [['open', file(0)], ['show', file(18)], ['open', file(39)]]);
});

test('shell actions require the exact offered operation and an absolute string path', async (t) => {
  const talk = new EventEmitter(), file = path.join(home, 'Pictures', 'apple.png');
  const { sent, actions, calls, shell } = buttons(t, { talk, agent: new EventEmitter(), folder: home });
  const offer = (send, data) => talk.emit('caption', { kind: 'done', acts: [{ send, data }] });
  for (const send of ['island:show', 'island:open']) {
    for (const data of [null, undefined, [], 5, '', 'relative.png', file + '\0more']) {
      offer(send, data);
      await actions[send](data);
    }
  }
  offer('island:show', file);
  await actions['island:open'](file);
  offer('island:show', 'https://example.org/');
  actions['island:show']('https://example.org/');
  assert.deepEqual(calls, []);
  actions['island:show'](file);
  assert.deepEqual(calls, [['show', file]], 'an offered historical action still works');
  shell.openPath = async () => { throw new Error('File moved'); };
  offer('island:open', file);
  await actions['island:open'](file);
  assert.match(sent.at(-1).text, /may have been moved/);
});

test('an apple and other new drawings open in Paint with no screen capture, test stroke, input, or API call', async (t) => {
  const b = await setup(t);
  const made = [];
  b.studio.easel.picture = async ({ src }) => (made.push(src), PNG);
  for (const text of ['draw an apple in MS Paint', 'draw a cat', 'open mspaint and draw a lighthouse in it']) {
    await b.talk.submit(text, { direct: 'spoken', spoken: true });
    await b.settled();
  }
  assert.equal(made.length, 3);
  assert.match(made[0], /M0 -72C-16 -84/); // actual locally composed apple
  assert.equal(new Set(made).size, 3);
  assert.equal(b.opened.length, 3);
  for (const [exe, file] of b.opened) {
    assert.equal(exe, 'mspaint.exe');
    assert.equal(path.dirname(file), path.join(b.folder, 'Bob'));
    assert.equal((await fs.readFile(file)).toString('base64'), PNG.split(',')[1]);
  }
  assert.equal(b.windows[0].title, '*My work - Paint');
  assert.deepEqual(b.strokes, []);
  assert.equal(b.fake.asked.length + b.requests.length, 0);
  assert.equal(b.questions.length, 0);
  assert.equal(b.captions.filter((s) => /open in Paint/.test(s)).length, 3);
});

test('a new export never targets a directory named by the request or a previous file', async (t) => {
  const { folder } = await setup(t);
  const signal = new AbortController().signal;
  const title = '..\\CON "test"/../../:|file.exe';
  const file = await saveDrawing(folder, title, PNG, signal);
  const next = await saveDrawing(folder, title, PNG, signal);
  assert.notEqual(file, next);
  assert.equal(path.dirname(file), path.join(folder, 'Bob'));
  assert.equal(path.extname(file), '.png');
  await assert.rejects(saveDrawing(folder, title, 'data:image/png;base64,SGk=', signal));
  assert.equal((await fs.readdir(path.dirname(file))).length, 2);
});

test('no silent save on a request to use the mouse or the current canvas', async (t) => {
  const b = await setup(t);
  b.studio.inPaint = (c, how) => ({ mouse: true, c, how });
  for (const s of ['draw an apple in Paint with my mouse', 'use the mouse to draw an apple in MS Paint', 'draw an apple by hand in Paint', 'draw an apple in Paint without saving it', 'draw an apple in Paint stroke by stroke']) {
    assert.equal((await b.draw(s)).mouse, true, s);
  }
  for (const s of ['draw an apple in the current Paint window', 'draw an apple on the canvas in Paint']) assert.equal((await b.draw(s)).how.here, true);
  assert.equal(b.opened.length, 0);
  assert.deepEqual(await fs.readdir(b.folder), []);
});

test('spoken and typed no-save instructions bypass export for local and unfamiliar Paint subjects', async (t) => {
  const b = await setup(t);
  const drawings = [];
  b.studio.inPaint = async (c, how) => (drawings.push({ wish: c.wish, vet: how.vet }), { ok: true, text: 'Drawn.' });
  b.studio.paintFile = () => assert.fail('no automatic export when saving was declined');
  for (const [request, wish] of [
    ['Open Paint and draw an apple without saving a file', 'draw an apple'],
    ["Open Paint and draw an apple but don't save it to disk", 'draw an apple'],
    ['Draw an apple in Paint, but please don’t save the file.', 'draw an apple'],
    ['Hey Bob, could you draw a platypus in MS Paint without saving anything?', 'draw a platypus'],
    ['Draw a platypus without saving it as a file in Paint', 'draw a platypus'],
    ['Draw a platypus in Paint. Do not save it to my computer.', 'draw a platypus'],
    ['Open Paint and draw an apple, but dont save it anywhere.', 'draw an apple'],
    ['Without saving a file, draw an apple in Paint.', 'draw an apple'],
    ['Draw an apple in Paint and leave it unsaved.', 'draw an apple'],
    ['Open Paint and draw a platypus without creating a file', 'draw a platypus'],
    ["Draw an apple in Paint but don't write a file", 'draw an apple'],
    ['Draw an apple in Paint, no need to save it.', 'draw an apple'],
  ]) {
    for (const direct of ['typed', 'spoken']) {
      const route = b.studio.skill().match(request, { direct });
      assert.ok(route, request);
      await route.run();
      assert.deepEqual(drawings.pop(), { wish, vet: true }, request);
    }
  }
  assert.equal(forPaint('Open Paint and draw a platypus without saving it anywhere on our shared drive')?.mouse, true);
  assert.deepEqual(forPaint('Draw a platypus in Paint for free without saving it to disk'), { wish: 'draw a platypus', mouse: true, free: true });
  assert.equal(forPaint('Open Paint and draw an apple')?.mouse, undefined);
  assert.equal(b.opened.length + b.fake.asked.length, 0);
  assert.deepEqual(await fs.readdir(b.folder), []);
});

test('approval, cost and cancellation apply before any file appears or Paint opens', async (t) => {
  const b = await setup(t, { approval: 'always' });
  const asks = [];
  b.agent.askApproval = async (q) => (asks.push(q), { yes: false });
  assert.ok((await b.draw('draw an apple in Paint')).refused);
  assert.match(asks[0], /Pictures\/Bob/);
  assert.ok((await b.draw('draw an apple in Paint', { direct: null })).refused);
  b.agent.vet = async () => {};
  b.agent.limit = 0;
  assert.ok((await b.draw('draw a platypus in Paint')).refused);
  assert.equal(asks.length, 3);
  const abort = new AbortController();
  b.studio.easel.picture = async () => (abort.abort(), PNG);
  assert.ok((await b.draw('draw an apple in Paint', { signal: abort.signal })).stopped);
  assert.equal(b.opened.length + b.fake.asked.length, 0);
  assert.deepEqual(await fs.readdir(b.folder), []);
});

test('an unfamiliar subject uses one final picture, only when permitted', async (t) => {
  const b = await setup(t);
  assert.equal((await b.draw('draw a platypus in M.S. Paint for free')).ok, false);
  assert.equal(b.fake.asked.length, 0);
  assert.equal((await b.draw('draw a platypus in M.S. Paint')).ok, true);
  assert.equal(b.fake.asked.length, 1);
  assert.equal(b.fake.asked[0].partial_images, 0);
  assert.equal(b.opened.length, 1);
});

test('a failed launch leaves a usable PNG, an unavailable folder leaves a board, and a blank drawing is never opened', async (t) => {
  const b = await setup(t);
  b.agent.apps.launch = async () => { throw new Error('Paint unavailable'); };
  const result = await b.draw('draw an apple in Paint');
  assert.equal(result.ok, false);
  const [file] = await fs.readdir(path.join(b.folder, 'Bob'));
  assert.ok(result.text.includes(file));
  assert.match(result.text, /File › Open/);
  b.studio.pictures = () => { throw new Error('not writable'); };
  assert.match((await b.draw('draw an apple in Paint')).text, /board/);
  assert.equal(b.b.item.image, PNG);
  b.b.blank = true;
  assert.match((await b.draw('draw an apple in Paint')).text, /blank/);
  assert.deepEqual(b.strokes, []);
});

test('only a stable, responsive Paint showing the exact new file counts as success', async () => {
  const file = 'Apple - fe109.png', one = { id: 7, title: 'Apple - fe109.png - Paint', exe: 'mspaint' };
  assert.equal(showsFile({ ...one, exe: 'chrome' }, file), false);
  assert.equal(showsFile({ ...one, title: 'Apple - fe1090.png - Paint' }, file), false);
  assert.equal(showsFile({ ...one, title: 'Apple - fe109 – Paint' }, file), true);
  const signal = new AbortController().signal;
  let count = 0;
  const input = { listWindows: () => (++count === 1 ? [one] : []), raw: { responsive: () => true } };
  const open = () => openDrawing({ input, open: async () => {} }, file, signal, { wait: async () => {}, attempts: 3 });
  assert.equal(await open(), false);
  input.listWindows = () => [one];
  input.raw.responsive = () => false;
  assert.equal(await open(), false);
  input.raw.responsive = () => true;
  assert.equal(await open(), true);
});

test('a window change during a brush dialog sends no fallback clicks or keystrokes to the new window', async () => {
  const { PaintApp, isPaint } = require('../src/main/art/paint-app');
  assert.equal(isPaint({ exe: 'chrome', title: 'Untitled - Paint' }), false);
  let front = 72;
  const touched = [], input = {
    foreground: () => front, popupsOver: () => [72], area: () => ({ w: 1000, h: 720 }),
    click: async () => touched.push('clicked'), combo: async () => touched.push('key'), type: async () => touched.push('typed'),
  };
  const uia = {
    setIn: async (id) => { assert.equal(id, 72); front = 99; return null; },
    scout: { ask: async ({ popups }) => (assert.deepEqual(popups, [72]), []) },
  };
  const app = new PaintApp({ agent: { input, uia } });
  app.id = 71;
  await assert.rejects(app.write({ x: 1, y: 1, name: 'Width' }, 900), /in front of Paint/);
  await app.things(); // 99 never appears in the Paint accessibility query
  await assert.rejects(app.key('delete'), /in front of Paint/);
  assert.deepEqual(touched, []);
});

test('a long mouse stroke measures the window once for planning and rechecks it before input', async () => {
  const { PaintHand } = require('../src/main/art/paint-hand');
  const area = { x: 0, y: 0, w: 640, h: 480 }, points = Array.from({ length: 400 }, (_, i) => ({ x: 10 + i, y: 20 }));
  let reads = 0, strokes = 0, moved = false;
  const input = { foreground: () => 71, area: () => (++reads, area), stroke: async () => strokes++ };
  const hand = new PaintHand({ input, app: { input, id: 71, ready: async () => { if (moved) area.x++; } }, box: { ...area } });
  hand.window = hand.key();
  hand.paper = { stroke() {} };
  reads = 0;
  assert.ok(await hand.line(points));
  assert.equal(reads, 2);
  moved = true;
  await assert.rejects(hand.line(points), /window changed/);
  assert.equal(strokes, 1);
});

test('cancelling while Paint opens ends verification without retrying or touching another window', async () => {
  const controller = new AbortController();
  let starts = 0, reads = 0;
  const input = { listWindows: () => (reads++, []) };
  await assert.rejects(openDrawing({ input, open: async () => starts++ }, 'Apple.png', controller.signal,
    { wait: async () => controller.abort() }), { name: 'AbortError' });
  assert.deepEqual([starts, reads], [1, 1]);
});

test('an easel that dies during startup or rendering releases the job and the next drawing starts cleanly', async () => {
  const listeners = {}, windows = [], sent = [];
  const { easel } = require('../src/main/parts/art')({
    talk: {}, agent: {}, settings: {}, parts: {}, listen: (_, key, fn) => (listeners[key] = fn),
    makeWindow: () => {
      const win = Object.assign(new EventEmitter(), { webContents: new EventEmitter(), isDestroyed: () => win.dead,
        destroy: () => { win.dead = true; win.emit('closed'); } });
      windows.push(win);
      return win;
    },
    send: (_win, _channel, message) => sent.push(message),
  });
  const first = easel.read({});
  windows[0].webContents.emit('render-process-gone');
  await assert.rejects(first, /drawing window/);
  const second = easel.picture({});
  listeners['canvas:easelready']();
  await Promise.resolve();
  windows[1].destroy();
  await assert.rejects(second, /drawing window/);
  const third = easel.picture({});
  listeners['canvas:easelready']();
  await Promise.resolve();
  listeners['canvas:easeldone']({ job: sent[0].job, value: 'old reply' });
  listeners['canvas:easeldone']({ job: sent[1].job, value: PNG });
  assert.equal(await third, PNG);
  windows[2].destroy();
});
