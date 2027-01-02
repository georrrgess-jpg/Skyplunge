'use strict';
// The whole Bob, every part of him, in front of a document that he types on, in a time of its own: what somebody says goes
// in at the front, and what stands in the document comes out. The model is a stand-in that says what the test tells it to.
require('./own-home');
const rigs = require('./rig'), { paper, dice } = require('./pen-paper'), { virtually } = require('./virtual-time');
const realRig = rigs.rig;
let nextDoc = null;
rigs.rig = (t, o) => {
  const r = realRig(t, o), doc = (nextDoc = paper({ ...rigs.doc }));
  const { input, uia } = r, past = (doc.past = []), snap = () => past.push([doc.text, doc.at]);
  let typing = 0;
  const log = r.log;
  Object.assign(input, {
    raw: Object.assign(doc.input.raw, { exists: (id) => input.windows.some((w) => String(w.id) === String(id)) }),
    type: async (s) => { if (Date.now() - typing > 3000) snap(); typing = Date.now(); doc.stamps.push(Date.now()); return doc.input.type(s); },
    combo: async (k) => {
      const keys = k.join('+');
      doc.stamps.push(Date.now()); doc.combos.push(keys);
      if (input.foreground() !== 7) throw new Error(`${keys} went to another window`);
      if (keys === 'ctrl+v') {
        const held = r.board.held['text/plain'] ?? '', text = typeof held === 'string' ? held : await held.text();
        snap(); typing = 0;
        return doc.insert(text);
      }
      if (keys === 'ctrl+c') { if (doc.picked && !doc.secret) r.board.held = { 'text/plain': doc.text.slice(...doc.picked) }; return; }
      if (keys === 'ctrl+z') { const was = past.pop(); if (was) { [doc.text, doc.at] = was; doc.by = 'x'.repeat(doc.text.length); doc.picked = null; } return; }
      return doc.input.combo(k);
    },
    keyRows: () => null,
    foregroundTitle: () => input.windows.find((w) => w.front)?.title || '',
  });
  doc.stamps = []; doc.combos = [];
  Object.defineProperty(doc.input, 'window', { get: () => input.foreground() });
  const emit = doc.input.emit.bind(doc.input);
  doc.input.emit = (...a) => input.emit(...a);
  Object.assign(uia, {
    before: (...a) => doc.before(...a), selection: async () => doc.secret ? { text: '', password: true, known: false } : { ...(await doc.selection()), readonly: !!doc.readonly, name: '', type: 50030 },
    behind: (...a) => doc.behind(...a), again: (t) => doc.again(t), beside: (...a) => doc.beside(...a), text: async () => (doc.blind ? null : doc.text),
    focused: async () => ({ type: 50004, runtime: doc.box || '1.2' }), focusedIsPassword: async () => !!doc.secret, writing: async () => null,
  });
  return r;
};
const { everyone } = require('./all-parts'); // after the above, so that it is this desk which it builds on
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 60000) { for (const end = Date.now() + ms; Date.now() < end; await sleep(5)) { const v = await fn(); if (v) return v; } return false; }

const TOKEN = 1000 / 60;
/** @param o { doc: as in pen-paper.js, style, say(text, all, n) => new text, first: ms until the first word, rate: so much slower, breaks: after so many letters, windows, settings, seed } */
async function bob(o = {}) {
  const over = [], t = { after: (f) => over.push(f) };
  rigs.doc = o.doc || {};
  const b = await everyone(t, { real: true, bare: true, ...o.options });
  const doc = nextDoc, asked = [], said = [], values = {};
  const get = b.agent.settings.get;
  Object.assign(values, { liveStyle: o.style || 'demo', ...o.settings });
  b.agent.settings.get = (k) => (k in values ? values[k] : get(k));
  b.agent.settings.set = (p) => Object.assign(values, p);
  b.input.windows = o.windows || [{ id: 7, title: 'Letter - Word', exe: 'winword', front: true, x: 0, y: 0, w: 900, h: 800 }, { id: 8, title: 'Inbox - Google Chrome', exe: 'chrome', front: false, x: 0, y: 0, w: 900, h: 800 }];
  b.agent.socket.ready = async () => {};
  const create = b.agent.socket.create;
  const wait = (ms, signal) => new Promise((ok, no) => {
    const stop = () => (clearTimeout(x), no(Object.assign(new Error('aborted'), { code: 'aborted' }))), x = setTimeout(() => (signal?.removeEventListener('abort', stop), ok()), ms);
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
  });
  b.agent.socket.create = async (body, { onDelta, signal, aside } = {}) => {
    const text = body.input.at(-1)?.content?.[0]?.text || '', g = /<text (\w{8})>\n([^]*?)\n<\/text \1>/.exec(text)?.[2];
    const job = g === undefined && !aside;
    let out, kind = 'text';
    if (g !== undefined) {
      const all = `${body.instructions}\n${text}`;
      asked.push({ body, text: g, all, n: asked.length + 1 });
      out = (o.say || ((x) => x))(g, all, asked.length);
    } else if (job) [kind, out] = ['tool', b.script.shift()?.text ?? 'done ok\n'];
    else b.asides.push(body), (out = b.chats.shift() ?? 'Sure.');
    await wait(o.first ?? 500, signal);
    if (out instanceof Error) throw out;
    for (let i = 0; i < out.length; i += 12) {
      await wait((12 / 4.3) * TOKEN * (o.rate || 1), signal);
      onDelta?.(kind, out.slice(i, i + 12));
      if (o.breaks && kind === 'tool' && i > o.breaks) throw Object.assign(new Error('socket closed'), { code: 'closed' });
    }
    return { id: `r${Math.random()}`, usage: { input_tokens: 10, output_tokens: 10 }, output: [kind === 'tool' ? { type: 'custom_tool_call', call_id: 'c1' } : { type: 'message', content: [{ text: out }] }] };
  };
  b.talk.on('caption', (c) => c.text && c.kind !== 'stream' && said.push({ kind: c.kind, text: c.text }));
  const lt = b.parts['live-typing'], pen = lt?.pen;
  if (b.parts.last?.last) b.parts.last.last.now = () => Date.now(); // the time of the pretend clock
  if (pen) pen.random = dice(o.seed || 7);
  /** Says it; gives what he said since. */
  const say = async (text, { wait: w = true, ms = 120000 } = {}) => {
    const n = said.length, p = b.talk.submit(text, { spoken: true });
    if (w) await Promise.race([p, sleep(ms)]);
    else p.catch?.(() => {});
    await sleep(30);
    return said.slice(n).map((c) => c.text).join(' | ');
  };
  const type = (text, more = {}) => { const did = {}; did.p = lt.inside.typist.start(text, more).then((r) => Object.assign(did, r, { over: true })); return did; };
  return {
    b, doc, asked, said, values, pen, lt, lane: b.parts.text.inside.lane, card: b.parts.text.inside.card, say, type,
    /** The next job types this. */
    live: async (text) => void b.script.push({ text: `live ${text.replace(/\n/g, '\\n')}\n` }),
    /** Until so many letters stand there, or nothing has come for a while after he is done. */
    at: (n) => until(() => doc.text.length >= n || (pen && !pen.now && doc.stamps.length && Date.now() - doc.stamps.at(-1) > 5000), 600e3),
    idle: () => until(() => !pen.now && !pen.begins && !b.agent.running && !lt.inside.typist.busy && !lt.inside.typist.reworder.busy, 1200e3),
    front: (id) => (b.input.windows = b.input.windows.map((w) => ({ ...w, front: w.id === id }))),
    select: (words) => {
      const i = doc.text.indexOf(words);
      if (i < 0) throw new Error(`not there: ${words}`);
      doc.picked = [i, i + words.length];
      doc.at = i + words.length;
    },
    end: () => over.forEach((f) => { try { f(); } catch {} }),
  };
}
/** One case in virtual time. */
async function run(o, work) {
  const real = Date.now();
  const s = await bob(o);
  try {
    return await virtually(() => work(s), { most: o.most || 3600e3 });
  } finally { s.end(); }
}
module.exports = { run, sleep, until };
