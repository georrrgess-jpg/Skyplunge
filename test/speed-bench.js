'use strict';
// How long a job takes, from the moment the words are there: to the first thing that he does, and to the end.
// A pretend computer whose windows fade in as on a real one, and a model that takes its time as the real one
// does. So the difference between two versions is in how Bob waits, looks and sends, not in the machine.
//   node test/speed-bench.js [folder of another version of Bob] [--each]
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const args = process.argv.slice(2);
const ROOT = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(__dirname, '..'));
const { rig } = require(path.join(ROOT, 'test/rig'));

// What is assumed of the rest of the world.
const THINKS = 900, LINE = 60, CLOSES = 250; // ms until the first line, for each more, and until the reply is closed after its last word
const UPLOAD = 1500; // bytes a ms, 12 Mbit/s
const PICTURE = 45, HOP = 2; // ms for a picture, and for a word with the page that sees
const FULL = 240e3; // letters of a whole picture
const PRESS = 90, KEY = 24, FIND = 25, NAME = 15; // ms: the pointer goes there and clicks, a key, a look for a name, what is under the pointer

const COLS = 96, ROWS = 54, GREY = [384, 216];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FILM = { x: 52, y: 4, w: 40, h: 24, from: 0, shade: (t, x, y) => (t * 7 + x * 31 + y * 17) % 256 };
let tint = 0;
const box = (at, ms, r) => ((tint = (tint + 53) % 150), ((dark) => ({ x: 4, y: 30, w: 34, h: 20, ...r, from: at, shade: (t) => 230 - Math.min(1, (t - at + 33) / ms) * (60 + dark) }))(tint));

/** Settling as it was up to 3.8.0, taken from that version itself. */
function old(copy, soon) {
  const page = fs.readFileSync(path.join(ROOT, 'src/renderer/capture.js'), 'utf8');
  const part = page.slice(page.indexOf('// Share of the picture that visibly differs.'), page.indexOf('const CLOSE_UP'));
  return new Function('need', 'thumb', 'getReady', 'forget', `let early = null, wanted = true; ${part.replace(/early = null/g, 'early = forget()').replace(/getReady\(\)/, '(early = getReady())')}; return settle;`)(() => {}, copy, soon, () => null);
}

async function computer(b, { film }) {
  const things = film ? [FILM] : [], start = Date.now();
  const draw = (w, h, dots) => {
    const t = Math.floor((Date.now() - start) / 33) * 33, k = w / COLS, out = new Uint8ClampedArray(w * h * dots).fill(200);
    for (const o of things) {
      if (t < o.from) continue;
      for (let y = o.y * k; y < (o.y + o.h) * k; y++) for (let x = o.x * k; x < (o.x + o.w) * k; x++) out.fill(o.shade(t, (x / k) | 0, (y / k) | 0), (y * w + x) * dots, (y * w + x) * dots + Math.min(3, dots));
    }
    return out;
  };
  const copy = () => draw(COLS, ROWS, 4), look = () => new Uint8Array(draw(...GREY, 1)), spent = { waits: 0 };
  let early = null;
  const module = path.join(ROOT, 'src/renderer/still.js'), still = fs.existsSync(module) ? new (await import(pathToFileURL(module).href)).Still({ copy }) : null;
  const ready = () => (early = { look: look(), done: sleep(PICTURE) });
  const same = (a, c) => (still ? still.alike(a, c, GREY[0]) : a.every((v, i) => Math.abs(v - c[i]) <= 6));
  const settle = still ? ({ ready: wanted, ...how }) => still.settle({ ...how, soon: wanted ? (left) => (left < 0 ? (early = null) : !early && left <= 60 && ready()) : null }) : old(copy, ready);
  const { screen } = b;
  Object.assign(screen, {
    async grab() {
      await sleep(HOP);
      spent.seen = things.filter((o) => o !== FILM && Date.now() - start >= o.from + 60).length; // how many of the pages are in the picture
      const was = early, now = look(), shot = { w: 1280, h: 720, screens: 1, index: 1, displayId: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, frame: 1, dataUrl: 'f'.repeat(FULL) };
      early = null;
      if (was && same(was.look, now)) return await was.done, { ...shot, look: was.look, plain: was.look, ready: true };
      await sleep(PICTURE);
      return { ...shot, look: now, plain: now };
    },
    async settle(how) {
      const t = Date.now();
      early = null;
      await settle(how);
      spent.waits += Date.now() - t;
    },
    look: async () => (await sleep(HOP), look()),
    part: async (_s, p) => (await sleep(PICTURE / 3), 'p'.repeat(Math.ceil((FULL * p.w * p.h) / (1280 * 720)))),
  });
  if (still) Object.assign(screen, { mark: () => still.mark(), watch: () => void still.watch(), prepare: () => void ready() });
  /** Something comes up in so many ms, and is all there a while later. */
  const comes = (after, takes = 200, more) => things.push(box(Date.now() - start + after, takes, more));
  return { comes, spent, things };
}

/** @param job { asked, says: [replies], film, set(b, pc) prepares it } */
async function one({ ...job }) {
  const after = [], b = rig({ after: (f) => after.push(f) }, { budget: 100 });
  b.input.windows = [{ id: 1, title: 'Orders - Office', exe: 'office', front: true }];
  b.uia.focus = { name: 'box', type: 1, x: 10, y: 10, w: 20, h: 10 };
  Object.assign(b.voice, { speak: () => {}, warm() {}, say() {} });
  const pc = await computer(b, job), { agent, input, uia } = b;
  const begun = Date.now(), t = {}, sent = { bytes: 0, turns: 0, model: 0, asides: 0 };
  const deed = (what) => (t.deed ||= what === 'say' ? 0 : Date.now());
  const does = [];
  const act = (ms, fn) => async (...a) => {
    await sleep(ms);
    deed();
    does.shift()?.(pc, b);
    return fn?.(...a);
  };
  input.click = act(PRESS);
  input.combo = act(KEY);
  input.type = act(KEY);
  uia.find = async (_w, names) => (await sleep(FIND), { name: names[0], wanted: names[0], x: 300, y: 300, w: 80, h: 20, type: 50000 });
  uia.nameAt = async () => (await sleep(NAME), '');
  agent.browsers.launch = async () => null;
  b.apps.find = (name) => (HAS.test(name) ? { name } : null); // one who has a program of every name takes "save this under the usual name" for one
  b.apps.launch = act(120);
  agent.socket.create = async (body, { onDelta, aside }) => {
    const text = aside ? 'OK' : typeof job.says === 'function' ? job.says(pc.spent.seen || 0, b.log) : job.says[sent.turns], from = Date.now(), size = JSON.stringify(body).length;
    aside ? sent.asides++ : sent.turns++;
    sent.bytes += size;
    await sleep(size / UPLOAD + THINKS);
    for (const [i, line] of text.split('\n').entries()) {
      if (i) await sleep(LINE);
      onDelta(aside ? 'text' : 'tool', i ? `\n${line}` : line);
    }
    if (!aside) onDelta('written', '');
    sent.model += Date.now() - from;
    await sleep(CLOSES);
    return { id: `r${sent.turns}`, usage: { input_tokens: 1500, output_tokens: 20 }, output: [aside ? { type: 'message', content: [{ text }] } : { type: 'custom_tool_call', call_id: `c${sent.turns}` }] };
  };
  if (job.exe) input.windows = [{ id: 1, title: 'Orders - Google Chrome', exe: job.exe, front: true }];
  does.push(...(job.does || []));
  job.set?.(b, pc);
  b.talk.on('caption', (c) => c.kind === 'done' && (t.done = Date.now()));
  await b.talk.start();
  b.talk.submit(job.asked);
  await sleep(20);
  for (const end = Date.now() + 25e3; agent.running && Date.now() < end; ) await sleep(5);
  after.forEach((f) => f());
  const since = (x) => (x ? x - begun : null);
  return { name: job.name, deed: since(t.deed), done: since(t.done), own: since(t.done) - sent.model, waits: pc.spent.waits, turns: sent.turns, kB: Math.round(sent.bytes / 1000), log: b.log, captions: b.captions };
}

const FORM = ['press Next', 'press Address', 'press Payment', 'press Delivery', 'press Review', 'done All five pages are filled in.'];
const HAS = /^(?:notepad|excel|word|chrome|spotify|settings)$/i;
const page = (pc) => pc.comes(60, 200);
/** Goes by the picture: when the page that he asked for is not there yet, he waits for it. */
const slowly = (n) => { let pressed = 0; return (seen) => (seen < pressed ? 'wait 2000' : pressed < n ? (pressed++, 'press Continue') : 'done That was the last one.'); };
const JOBS = [
  { name: 'one step', asked: 'make the title of this document bold please', says: ['press Bold\ndone It is bold now.'], does: [page] },
  { name: 'five pages, a look at each', asked: 'fill in this form for the usual order', says: FORM, does: FORM.map(() => page) },
  { name: 'the same, a film beside it', asked: 'fill in this form for the usual order', says: FORM, does: FORM.map(() => page), film: true },
  { name: 'five pages in one reply', asked: 'fill in this form for the usual order', says: [`${['Address', 'Payment', 'Delivery', 'Review', 'Sent'].map((w) => `press Next\nexpect ${w}`).join('\n')}\ndone All five are filled in.`], does: Array(5).fill((pc, b) => (pc.comes(40, 60), setTimeout(() => (b.uia.words = 'Address Payment Delivery Review Sent'), 30))) },
  { name: 'three pages, 0.7 s until each comes', asked: 'fill in this form for the usual order', exe: 'chrome', get says() { return slowly(3); }, does: Array(3).fill((pc) => pc.comes(700, 60)) },
  { name: 'a program that is quick to start', asked: 'write hello in a new note for me', says: ['open notepad\ntype Hello\ndone It says hello.'], does: [(pc, b) => (pc.comes(-200, 100), (b.input.windows = [{ id: 5, title: 'Untitled - Notepad', exe: 'notepad', front: true }]))] },
  { name: 'the same, a film beside it', asked: 'write hello in a new note for me', film: true, says: ['open notepad\ntype Hello\ndone It says hello.'], does: [(pc, b) => (pc.comes(300, 150), (b.input.windows = [{ id: 5, title: 'Untitled - Notepad', exe: 'notepad', front: true }]))] },
  { name: 'save, and say so', asked: 'save this under the usual name please', says: ['press Save\ndone It is saved.'], does: [(pc) => pc.comes(70, 120)] },
  { name: 'the same, a film beside it', asked: 'save this under the usual name please', film: true, says: ['press Save\ndone It is saved.'], does: [(pc) => pc.comes(70, 120)] },
];

async function bench() {
  const out = [];
  await one(JOBS[0]); // the first one makes everything ready
  for (const job of JOBS) out.push(await one(job)); // one at a time, or they stand in each other's way
  return out;
}

if (require.main === module) {
  bench().then((all) => {
    console.log(`${ROOT}\nms after the words are there. Assumed: the model begins after ${THINKS} and closes a reply ${CLOSES} after its last word, 12 Mbit/s up, ${PICTURE} for a picture.\n`);
    console.log(`${''.padEnd(36)}  first   done    own  waits  turns     kB`);
    for (const x of all) console.log(`${x.name.padEnd(36)}${[x.deed, x.done, x.own, x.waits, x.turns, x.kB].map((v) => String(v === null ? '-' : Math.round(v)).padStart(7)).join('')}`);
    if (args.includes('--each')) for (const x of all) console.log(x.name, x.log.join(' '), x.captions);
    process.exit(0);
  }, (e) => (console.error(e), process.exit(1)));
}
module.exports = { one, JOBS, bench };
