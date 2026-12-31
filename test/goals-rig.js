'use strict';
// The real session with the coordinator of the jobs, the real store and the real runner of goals. Only the model is a stand-in:
// every request is answered by what `reply` says, at once or when the test opens the gate.
//   desk(t) → { …crew-rig, store, run, chores, clock, sent, reply(re, ...answers), gate(re), goal(steps, more), asked, craft, silent() }
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { bob, until } = require('./crew-rig');
const { sleep } = require('./rig');
const { Goals } = require('../src/main/goals/store');
const { TaskList } = require('../src/main/tasks/list');
const { runner } = require('../src/main/goals/run');
const makeChores = require('../src/main/goals/chores');
const { record } = require('../src/main/daily/common');
const { NOW, step } = require('./goals-example');

const hide = (s) => Buffer.from(Buffer.from(s).map((b) => b ^ 90));
const HOTELS = 'Three hotels are free then.\n\n| Hotel | Area | Price |\n|---|---|---|\n| Alfama Rooms | Alfama | 90 euros |\n| Rossio Stay | Baixa | 95 euros |\n| Graça View | Graça | 70 euros |';

async function desk(t, { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-goals-run-')), now = NOW, times = {}, places = 0 } = {}) {
  const r = await bob(t, {}), { agent, talk, ctx } = r, clock = { at: now };
  const safeStorage = { isEncryptionAvailable: () => true, encryptString: hide, decryptString: (b) => hide(b).toString() };
  const file = { app: { getPath: () => dir }, electron: { safeStorage } }, changes = [];
  const store = new Goals({ db: () => record(file, 'goals'), now: () => clock.at, changed: (id) => changes.push(id) });
  if (places) Object.defineProperty(talk.jobs, 'places', { get: () => places });

  // Tasks and calendar as those parts give them, without their pages.
  const list = new TaskList(path.join(dir, 'tasks.json'), { now: () => clock.at });
  t.after(() => list.stop?.());
  const cal = new Map();
  let n = 0;
  ctx.parts.tasks = { inside: { list } };
  ctx.parts.calendar = { items: () => [...cal.values()], add: (e) => { const id = `e${++n}`; cal.set(id, { repeat: 'none', until: '', place: '', notes: '', minutes: 60, ...e, id, alert: null }); return id; }, drop: (id) => cal.delete(id), hours: () => ({ start: 9, end: 18 }) };

  // A tool that makes slides, as parts/craft.js would start it.
  const tools = new Map([['slides', { key: 'slides', name: 'Slides' }], ['blender', { key: 'blender', name: 'Blender', asks: 'May I use Blender?' }]]), craft = { asks: 0, made: 0, bytes: 'slides', ask: null };
  ctx.parts.craft = { craft: { tools, there: new Map() }, tools: () => [...tools.values()], list: () => [], get: () => null,
    start: (key, text, { title, ...options }) => talk.jobs.aside(text, { title, ...options, kind: 'craft', mark: { tool: key }, work: async (job, signal) => {
      if (tools.get(key).asks && !(await ctx.parts.crew.ask(tools.get(key).asks, signal, job))) throw Object.assign(new Error('no'), { cancelled: true, refused: !job.unanswered });
      const at = path.join(dir, `made-${++craft.made}.pptx`);
      if (craft.bytes !== null) fs.writeFileSync(at, craft.bytes);
      job.data = { table: null, text: '', files: [at], tool: key, things: [] };
      job.made = `m${craft.made}`;
      return `“${title}” is ready.\n\n${title}`;
    } }) };

  const sent = [], rules = [];
  agent.socket.create = async (body, { onDelta, signal, onLate }) => {
    const text = JSON.stringify(body.input), entry = { text, body, done: false }, rule = rules.find((x) => x.re.test(text) && x.answers.length);
    sent.push(entry);
    if (rule?.gate) await Promise.race([rule.gate, new Promise((_, no) => signal.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { code: 'aborted' }))))]);
    await sleep(3);
    if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
    let a = rule ? rule.answers.length > 1 ? rule.answers.shift() : rule.answers[0] : 'The answer is there.\n\nIt is all in order.';
    if (typeof a === 'function') a = await a(text, body);
    if (a instanceof Error) throw a;
    const { say, tokens = 10 } = typeof a === 'string' ? { say: a } : a;
    onDelta?.('text', say);
    entry.done = true;
    return { usage: { input_tokens: 10, output_tokens: tokens }, output: [{ type: 'message', content: [{ text: say }] }] };
  };
  const reply = (re, ...answers) => rules.unshift({ re, answers });
  const gate = (re, answer) => { let open; const g = new Promise((ok) => { open = ok; }); rules.unshift({ re, answers: [answer || 'It is done.\n\nAll of it.'], gate: g }); return open; };

  // What a goal asks by itself: options and judgement.
  const asked = [], options = { judge: async () => ({ ok: true, missing: '' }), choose: async () => ({ decisions: [] }) };
  const ask = async (instructions, payload, how) => {
    asked.push({ instructions, payload });
    how.paid?.(0.001);
    return structuredClone(await (/^Does/.test(instructions) ? options.judge : options.choose)(payload, how));
  };
  const chores = makeChores(ctx, { store, now: () => clock.at }), run = runner(ctx, { store, chores, ask, now: () => clock.at, times: { settle: 5, bill: 20, ...times } });
  t.after(() => { run.stop(); chores.stop(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 30 }); });
  const goal = (steps, more = {}) => store.add({ title: 'Trip to Lisbon', wish: 'Get me ready for my trip', facts: [{ key: 'city', label: 'City', value: 'Lisbon' }, { key: 'budget', label: 'Budget', value: '100 euros', type: 'money' }], limit: 2, due: { day: '2027-03-09', is: 'departure' }, ...more, steps }).id;
  const state = (id, s) => store.get(id).steps.find((x) => x.id === s);
  /** Nothing said, shown, asked or put on a card. */
  const silent = () => ({ captions: r.captions.slice(), spoken: r.spoken.slice(), questions: r.questions.slice(), maybes: r.maybes.slice() });
  return { ...r, dir, clock, store, run, chores, list, cal, changes, sent, reply, gate, asked, options, craft, tools, goal, state, silent, sleep };
}

module.exports = { desk, until, step, HOTELS, NOW, QUIET: { captions: [], spoken: [], questions: [], maybes: [] } };
