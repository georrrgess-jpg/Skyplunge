'use strict';
// Keep this file isolated. Importing Bob's other tests first would warm the renderer cache.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const path = require('node:path');
const fs = require('node:fs');

const folder = path.resolve(__dirname, '../src/main/drawing') + path.sep;
const modules = () => Object.keys(require.cache).filter((file) => file.startsWith(folder));
const loaded = (name) => !!require.cache[path.join(folder, name + '.js')];
const stillCold = (...names) => names.forEach((name) => assert.equal(loaded(name), false, name + ' loaded too early'));

/** Pretend board, session and voice. Reopening the saved tour must stay offline. */
function rig(t) {
  let item;
  const board = {
    warm() {}, isDark: () => false, accent: () => '#ffb020', current: () => item,
    show: (s) => ((item = s), s.id), tell() {}, listen() {}, onChange() {}, onValue() {}, onLook() {}, onDone() {},
  };
  const speaker = Object.assign(new EventEmitter(), { mode: () => 'off', stop: () => speaker.emit('silence') });
  const skills = [], pages = new Map();
  const talk = Object.assign(new EventEmitter(), { active: true, epoch: 1, request: 1, use: (s) => skills.push(s), submit: () => assert.fail('unexpected model call') });
  const agent = Object.assign(new EventEmitter(), { running: false });
  const input = Object.assign(new EventEmitter(), { foregroundTitle: () => 'App', foreground: () => 1 });
  const bounds = { x: 0, y: 0, width: 1280, height: 720 };
  t.after(() => talk.emit('stopped'));
  const ctx = {
    agent, talk, speaker, input, parts: { canvas: board }, windows: () => ({ overlay: { getBounds: () => bounds } }),
    settings: { get() {}, key: () => '' }, app: { getPath: () => path.join(process.env.BOB_TEST_HOME, 'diagrams') },
    home: { page: (name, page) => pages.set(name, page) }, listen() {}, onQuit: (fn) => t.after(fn),
    send() {}, toDip: (p) => p, screen: { getDisplayNearestPoint: () => ({ bounds }) },
  };
  return { board, skills, pages, ctx };
}

test('drawing commands register immediately and load the engines on first use', (t) => {
  const { board, skills, pages, ctx } = rig(t);
  const start = performance.now();
  const { Sketch } = require('../src/main/drawing/sketch');
  const explain = require('../src/main/parts/explain');
  require('../src/main/explain/whole');
  const look = require('../src/main/learn/look');
  const direct = performance.now() - start;
  const core = modules();
  const more = performance.now();
  const canvas = require('../src/main/parts/canvas');
  const learn = require('../src/main/parts/learn');
  const sheets = require('../src/main/parts/sheets');
  const shelf = require('../src/main/parts/shelf');
  const lab = require('../src/main/parts/lab');
  const sketch = new Sketch(board), api = explain(ctx);
  canvas(ctx);
  ctx.parts.learn = learn(ctx);
  sheets(ctx);
  shelf(ctx);
  lab(ctx);
  const startup = direct + performance.now() - more;
  const registered = modules();
  assert.ok(ctx.agent.sketch instanceof Sketch);
  assert.equal(ctx.parts.learn.figure, look.figure);
  assert.ok(pages.has('lab') && pages.has('sheets'));
  assert.equal(ctx.agent.explainer, api);
  assert.ok(skills.some((s) => s.order === 15));
  assert.equal(look.figure({ kind: 'unknown', lines: ['Bad input'] }), null);
  stillCold('charts', 'index', 'graph', 'story', 'figures', 'scenes', 'pics');

  const chartStart = performance.now();
  sketch.begin('bar Weekly totals | Mon: 7 | Tue: 4');
  const problems = sketch.finish();
  const chart = performance.now() - chartStart;
  const drawing = board.current();
  assert.deepEqual(problems, []);
  assert.match(drawing.svg, /Mon/);
  assert.match(drawing.pages({ still: true })[0].svg, /Tue/);
  assert.ok(loaded('charts'));
  stillCold('story', 'graph', 'figures', 'scenes', 'pics', 'boxes', 'trees', 'closeup');

  // A missing engine must surface its original diagnostic and leave the player ready to retry.
  const player = require.cache[require.resolve('../src/main/parts/explain')];
  const fault = Object.assign(new Error('Missing story engine'), { code: 'MODULE_NOT_FOUND' });
  const blocked = t.mock.method(player, 'require', () => { throw fault; });
  assert.throws(() => api.begin('Air flow'), (error) => error === fault);
  assert.equal(api.now(), null);
  blocked.mock.restore();
  const tourStart = performance.now();
  const id = api.reopen('explain Air flow\n| # Air comes in\n| Air -> Fan: cold\n| say The fan pulls in air.');
  const tour = performance.now() - tourStart;
  assert.equal(board.current().id, id);
  assert.ok(loaded('story'));
  stillCold('scenes', 'plot', 'ruler', 'notes');
  const page = board.current().pages({ still: true })[0];
  assert.match(page.svg, /Fan/);
  assert.match(page.text, /pulls in air/);

  if (process.env.BOB_DIAGRAM_TIMINGS) {
    const size = (paths) => paths.reduce((sum, file) => sum + fs.statSync(file).size, 0);
    const output = require('node:crypto').createHash('sha256').update(drawing.svg).update(page.svg).digest('hex').slice(0, 16);
    t.diagnostic('DRAWING ' + JSON.stringify({ direct, startup, chart, tour, core: core.length, coreBytes: size(core), registered: registered.length, bytes: size(registered), output }));
  }
});

test('a failed diagram family can be retried, and bad lesson data still falls back to text', (t) => {
  const { figure } = require('../src/main/learn/look');
  const source = { kind: 'steps', lines: ['Prepare', 'Cook', 'Serve'] };
  require('../src/main/drawing');
  const engine = require.cache[require.resolve('../src/main/drawing')];
  const fault = Object.assign(new Error('Missing flow engine'), { code: 'MODULE_NOT_FOUND' });
  const blocked = t.mock.method(engine, 'require', () => { throw fault; });
  assert.throws(() => figure(source), (error) => error === fault);
  blocked.mock.restore();
  assert.match(figure(source).light, /Prepare/);
  assert.equal(figure({ kind: 'bar', lines: ['no amount'] }), null);
});

test('horizontal bars and progress indicators render their requested icons', () => {
  const { render } = require('../src/main/drawing');
  for (const name of ['hbar', 'progress']) {
    const { scene, svg, problems } = render(name + ' Plans', ['Books @book: 40%', 'House @home: 30%']);
    assert.deepEqual(problems, []);
    assert.match(svg, /Books/);
    const labels = scene.items.filter((p) => /^(?:x|n):/.test(p.id));
    assert.equal(labels.length, 2);
    assert.ok(labels.every((p) => p.els.some((el) => el.t === 'g')), 'each label has an icon');
  }
});

test('a custom Discover topic sees the same pictures in its prompt, validator and both themes', async () => {
  const maker = require('../src/main/lab/maker');
  const check = require('../src/main/lab/check');
  const once = { data: async (brief, material) => ({ brief, material }) };
  const { brief, material } = await maker.write(once, 'Bicycle gears');
  assert.deepEqual(material, { topic: 'Bicycle gears' });
  assert.equal(brief, maker.BRIEF);
  assert.match(brief, /Pictures: [^\n]*\bwheel\b/);
  const names = check.PICS;
  assert.ok(names.has('wheel'));
  assert.equal(check.PICS, names);
  const picture = maker.picture('wheel');
  for (const look of ['light', 'dark']) assert.match(decodeURIComponent(picture[look]), /<svg[^>]*>/);
  assert.equal(maker.picture('wheel'), picture);
});
