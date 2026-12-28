'use strict';
// The studio on the rig, for the tests of Bob the artist: the real agent and
// session, a pretend board and easel, and a stand-in for OpenAI.
const assert = require('node:assert/strict');
const fakeImages = require('./fake-images');
const { rig, sleep } = require('./rig');
const { Studio } = require('../src/main/art/studio');
const { ImageMaker } = require('../src/main/art/images');
const { trace } = require('../src/main/art/trace');
const { replicate } = require('../src/main/art/replicate');

const PNG = `data:image/png;base64,${fakeImages.DOT}`;

/** A studio on the rig. `key: false` is an app without a key. */
async function bench(t, { key = true, budget = 1, delay = 15, approval = 'risky', sources } = {}) {
  const r = rig(t, { budget, approval }), fake = await fakeImages.start({ delay });
  t.after(() => fake.close());
  process.env.BOB_API_BASE = fake.base;
  t.after(() => delete process.env.BOB_API_BASE);
  const b = { extras: [], told: [], shows: [], strokes: [], closed: [], item: null, press: null, made: [] };
  let n = 0;
  const board = {
    show: (s) => { const id = s.id ?? `p${++n}`; b.item = { ...(b.item?.id === id ? b.item : {}), ...s, id }; b.shows.push({ ...s, id }); return id; },
    extra: (id, more) => { b.extras.push(more); if (b.item?.id === id) b.item.extra = { ...b.item.extra, ...more }; }, tell: (channel, data) => b.told.push([channel, data]),
    strokes: async (id, s) => { b.strokes.push(s); await sleep(b.slow || 1); }, current: () => b.item, close: (id) => { if (!id || b.item?.id === id) (b.item = null), b.closed.push(id); }, save: async () => 'C:\\Pictures\\Bob\\x.png', onAction: (fn) => (b.press = fn),
  };
  const easel = {
    // A dark disc on white, whatever is asked for: enough for tracing and for the critical look.
    read: async ({ src }) => {
      b.made.push(['read', String(src).slice(0, 12)]);
      if (b.pixels) return b.pixels;
      const w = 60, h = 40, data = new Uint8Array(w * h * 4).fill(255);
      if (!b.blank) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x - 30) ** 2 + (y - 20) ** 2 < 150) data.set([200, 60, 40], (y * w + x) * 4);
      return { width: w, height: h, data };
    },
    mark: async () => null, picture: async (o) => (b.made.push(['picture', String(o.src).slice(0, 12)]), PNG), crop: async (o) => (b.made.push(['crop', o.ratio]), `${PNG}#crop`), grid: async ({ list }) => (b.made.push(['grid', list.length]), `${PNG}#grid`), effect: async (o) => (b.made.push(['effect', o.name]), `${PNG}#${o.name}`),
    compare: async (o) => (b.made.push(['compare', o.left, o.right]), `${PNG}#compare`),
  };
  const maker = new ImageMaker({ getKey: () => (key ? 'k' : ''), onCost: (usd) => r.talk.addCost(usd, true) });
  // The pointer stays where a line ended, until somebody moves it.
  Object.assign(r.input, { at: { x: 0, y: 0 }, expected: null, cursor: () => r.input.at, noteUser: () => (r.input.idle = 0) });
  r.agent.input.stroke = async (points) => (r.log.push(`stroke ${points.length}`), (r.input.at = r.input.expected = points.at(-1)), b.onStroke?.());
  const wall = { now: 'C:\\old.jpg', get: () => wall.now, set: (f) => (wall.now = f) };
  const studio = new Studio({ board, maker, easel, trace: async (i, o) => (b.traced = o, o?.after ? replicate(i, { ...o, size: 80 }) : trace(i, o)), agent: r.agent, talk: r.talk, screenSize: () => [1920, 1080], grab: async () => ({ w: 1000, h: 500, bounds: { x: 0, y: 0, width: 1000, height: 500 }, dataUrl: 'data:', look: new Uint8Array(384 * 216) }), wide: async () => ({ src: 'data:', bounds: { x: 0, y: 0, width: 1000, height: 500 } }), desktop: wall, copied: async () => b.clipboard || null, sources, budget: () => budget });
  r.agent.studio = studio;
  r.talk.use(studio.skill());
  r.talk.use(studio.whileDrawing());
  const settled = async () => { for (let i = 0; i < 600 && (studio.job || r.agent.running); i++) await sleep(5); await sleep(10); };
  const asked = async (n) => { for (let i = 0; i < 300 && r.questions.length < n; i++) await sleep(5); assert.equal(r.questions.length, n, 'questions asked'); };
  const ask = async (text) => { await r.talk.submit(text); await settled(); };
  return { ...r, b, fake, studio, maker, wall, settled, asked, ask };
}

module.exports = { bench, PNG };
