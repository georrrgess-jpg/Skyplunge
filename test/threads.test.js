'use strict';
// The one list of what he has going, as the bar and his window draw it: its shape, its limits, and what its buttons do.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { busy, sleep } = require('./aside-rig');
const { whole } = require('./whole');

const SHAPE = ['id', 'kind', 'title', 'state', 'text', 'note', 'progress', 'started', 'ended', 'cost', 'free', 'sources', 'parent', 'said', 'actions'];
const STATES = ['thinking', 'looking', 'searching', 'working', 'waiting', 'asking', 'done', 'failed', 'stopped'], ACTIONS = ['open', 'copy', 'more', 'stop', 'retry', 'pin'];
const well = (x) => {
  assert.deepEqual(Object.keys(x), SHAPE);
  assert.ok(['answer', 'job'].includes(x.kind) && STATES.includes(x.state) && x.actions.every((a) => ACTIONS.includes(a)), JSON.stringify(x));
  assert.ok(x.title.length <= 90 && x.note.length <= 90 && !/\n/.test(x.note));
  assert.ok(x.progress === null || (x.progress >= 0 && x.progress <= 1));
};

/** The world of aside-rig with the part that shows and does. */
async function shown(t, how = {}) {
  let ctx, page;
  const r = await busy(t, { ...how, make: async (...a) => {
    const b = await whole(...a), heard = new Map(), did = [];
    ({ ctx } = b);
    const { listen } = ctx;
    ctx.listen = (w, channel, fn) => (channel === 'island:thread' ? heard.set(channel, fn) : listen(w, channel, fn));
    ctx.home = { page: (n, h) => n === 'threads' && (page = h), tell: (n, d) => did.push(`tell ${n} ${JSON.stringify(d)}`), open: (n) => did.push(`page ${n}`), window: () => ({}) };
    ctx.clipboard.writeText = async (s) => void did.push(`copy ${s}`);
    ctx.openLink = async (u) => void did.push(`open ${u}`);
    b.did = did;
    b.part = require('../src/main/parts/threads')(ctx);
    b.press = (id, action, value) => heard.get('island:thread')({ id, action, value });
    return b;
  } });
  return Object.assign(r, { page, ctx });
}

test('the list has its shape at every moment, newest first, with the job and the questions', { timeout: 60000 }, async (t) => {
  const r = await shown(t, { pace: 40, replies: [[/Peru/, 'Lima is the capital of Peru, on the coast of the Pacific.', 120], [/Hamlet/, 'Shakespeare.', 200]] }), seen = [];
  r.talk.threads.on('change', () => seen.push(r.talk.threads.list()));
  await r.begin();
  r.say('What’s the capital of Peru?');
  r.say('Who wrote Hamlet?');
  await r.over();
  await sleep(80);
  for (const list of seen) {
    list.forEach(well);
    assert.ok(list.every((x, i) => !i || list[i - 1].started >= x.started));
  }
  const parts = [...new Set(seen.map((l) => l.find((x) => /Peru/.test(x.title))?.text).filter(Boolean))];
  assert.ok(parts.length > 1 && parts.every((p) => parts.at(-1).startsWith(p.replace(/…$/, ''))), 'the answer grows while it is being written');
  const job = seen.map((l) => l.find((x) => x.kind === 'job')).filter(Boolean);
  assert.deepEqual([...new Set(job.map((j) => j.progress))], [null, 0, 0.25, 0.5, 0.75, 1], 'as far as its plan has come, once there is one');
  assert.deepEqual([job.at(-1).state, job.at(-1).text, job.find((j) => j.progress === 0).note], ['done', 'All of it is filled in.', 'Your name']);
  const island = r.sent.filter((s) => s.channel === 'threads');
  assert.ok(island.length > 3 && island.every((s) => s.to === 'island' && Array.isArray(s.data.list)));
  assert.deepEqual(r.page.list(), { list: r.talk.threads.list() });
  assert.ok(r.did.includes('tell threads {"refresh":true}'));
});

test('it tells of changes twenty times a second at most, and keeps no more than twenty-four', async (t) => {
  const { talk } = await shown(t), { threads } = talk, one = threads.begin('A long answer?');
  let n = 0;
  threads.on('change', () => n++);
  const from = Date.now();
  for (let i = 0; i < 300; i++) threads.change(one, { text: `word ${i}` }), await sleep(1);
  await sleep(60);
  assert.ok(n <= Math.ceil((Date.now() - from) / 50) + 1, `${n} in ${Date.now() - from} ms`);
  for (let i = 0; i < 40; i++) threads.end(threads.begin(`Question ${i}?`), 'done', { text: 'Yes.' });
  const list = threads.list();
  assert.equal(list.length, 24);
  assert.ok(list.some((x) => x.id === one.id), 'what is still going is never dropped for what is over');
});

test('copy, open, pin, more and stop do what they say, and nothing that the page makes up', { timeout: 60000 }, async (t) => {
  const r = await shown(t, { replies: [[/more about/i, 'It lies on the Pacific.', 40], [/Peru/, 'Lima.', 40], [/Hamlet/, 'Shakespeare.', 900]] }), { threads } = r.talk;
  await r.begin();
  r.say('What’s the capital of Peru?');
  await r.until(() => r.told.some((c) => c.text === 'Lima.'));
  const [peru] = threads.list();
  threads.change(threads.find(peru.id), { sources: [{ title: 'Peru, Wikipedia', url: 'https://en.wikipedia.org/wiki/Peru' }], actions: ['copy', 'more', 'open', 'pin'] });
  for (const [action, value] of [['copy'], ['open'], ['open', 'https://evil.example/'], ['open', 'file:///etc/passwd'], ['stop'], ['format c:']]) r.press(peru.id, action, value);
  await sleep(10);
  assert.deepEqual(r.did.filter((d) => !d.startsWith('tell')), ['copy Lima.', ...Array(3).fill('open https://en.wikipedia.org/wiki/Peru')]);
  assert.equal(threads.act(peru.id, 'pin').ok, true);
  assert.match(JSON.stringify(r.ctx.parts.widgets.get(`answer-${peru.id}-${peru.started}`)?.data), /Peru.*Lima/);
  assert.equal(threads.act('a99', 'copy').ok, false);
  assert.equal(threads.act(peru.id, 'more').ok, true);
  await r.until(() => r.told.some((c) => /Pacific/.test(c.text)));
  assert.equal(threads.list()[0].parent, peru.id);
  r.say('Who wrote Hamlet?');
  await r.until(() => threads.list()[0].state === 'thinking');
  assert.equal(threads.act(threads.list()[0].id, 'stop').ok, true);
  assert.equal(threads.list()[0].state, 'stopped');
  assert.equal(await r.over(), 40, 'and the job has gone on');
});

test('what is private in the job’s own question stays off the list', async (t) => {
  const r = await shown(t);
  await r.begin();
  r.agent.approval = { id: 1, at: Date.now(), question: 'Send 1234 to the bank?', local: true };
  r.talk.threads.refresh();
  assert.deepEqual([r.talk.threads.list()[0].state, r.talk.threads.list()[0].note], ['asking', 'Waits for your answer']);
  r.agent.approval = null;
});

test('a drawing stands beside the window that he works in, on another monitor, or small in the corner', async (t) => {
  const r = await shown(t, { replies: [[/water cycle/i, 'Water rises, cools and comes down again.\ndiagram cycle The water cycle\n| Sea\n| Clouds\n| Rain\n', 40]] });
  const seats = [], { canvas } = r.ctx.parts, drawn = [], { show } = canvas;
  canvas.seat = async (wish, d) => void seats.push([wish, d?.id]);
  canvas.box = () => ({ x: 480, y: 200, width: 960, height: 640 });
  canvas.show = (spec) => (drawn.push(spec), show(spec));
  await r.begin();
  r.say('Draw me a diagram of the water cycle.');
  await r.until(() => r.told.some((c) => /Water rises/.test(c.text)));
  assert.equal(r.told.find((c) => /Water rises/.test(c.text)).text, 'Water rises, cools and comes down again.');
  assert.match(drawn.at(-1).source, /diagram cycle The water cycle\n\| Sea/);
  assert.equal(r.small.length, 1);
  assert.equal(r.small[0].picture, false);
  const [[wish]] = seats; // the window is at 0, 0 and 1000 by 500
  assert.equal(wish.still, true, 'for this once');
  assert.ok(wish.box.x >= 1000 || wish.box.y >= 500, JSON.stringify(wish.box));
  r.input.area = () => ({ x: 0, y: 0, w: 1920, h: 1040 });
  await r.part.aside();
  assert.deepEqual([seats[1][0].place, seats[1][0].share < 0.35], ['bottom right', true]);
  const second = { id: 7, bounds: { x: 1920, y: 0, width: 1920, height: 1080 }, workArea: { x: 1920, y: 0, width: 1920, height: 1040 } }, one = r.ctx.screen.getAllDisplays;
  r.ctx.screen.getAllDisplays = () => [...one(), second];
  await r.part.aside();
  assert.equal(seats[2][1], 7);
  assert.equal(await r.over(), 40);
  assert.ok(!r.big.some((b) => /water cycle/i.test(b.said)));
});

test('a drawing that they have let go of is never put on the board', async (t) => {
  const { agent, talk, ctx } = await shown(t), drawn = [];
  agent.sketch = { draft: true, begin: (h) => drawn.push(h), add() {}, finish() {} };
  ctx.parts ||= {};
  ctx.parts.canvas ||= {};
  const ctl = new AbortController(), going = talk.answers.board('a cycle', ['x'], ctl.signal);
  await sleep(20);
  ctl.abort(); // while the job itself is drawing
  agent.sketch.draft = false;
  assert.equal(await going, false);
  assert.equal(await talk.answers.board('a cycle', ['x'], ctl.signal), false);
  assert.deepEqual(drawn, []);
});
