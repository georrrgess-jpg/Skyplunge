'use strict';
// Bob with all his parts and the real part of goals, spoken to as a user does. The model is a stand-in twice: `plans` answers what
// a goal asks for as JSON, and `work` is what a step of his brings. Everything that would have gone to it is counted.
//   hear(t, { now }) → { …everyone(), goals, store, run, asked, plans, work, say(text) → { by, said, plan, steps, change, other }, last(), pages, opened, wait }
const { everyone } = require('./all-parts');
const { sleep } = require('./whole');
const { NOW } = require('./goals-example');
const { BRIEF, CHANGE, OPTIONS } = require('../src/main/goals/plan');

const bob = (id, title, more = {}) => ({ id, title, who: 'bob', make: 'text', what: `${title}, for {city}.`, check: { say: title, count: 0, fields: [] }, uses: ['city'], needs: [], minutes: 0, ...more });
const you = (id, title, more = {}) => ({ id, title, who: 'you', what: '', uses: [], needs: [], minutes: 20, ...more });
const pick = (id, title, needs, options = []) => ({ id, title, who: 'decide', needs, uses: [], options, pick: 0 });
/** What a good model gives for the trip of the design: 11 steps, 5 of them theirs. */
const LISBON = { title: 'Trip to Lisbon', names: ['Lisbon', 'trip'], kind: 'trip', done: 'Everything is booked and the bag is packed.', is: 'flight',
  facts: [{ key: 'city', label: 'City', value: 'Lisbon', type: 'text' }, { key: 'budget', label: 'Budget', value: '900 euros', type: 'money' }],
  steps: [bob('s1', 'Compare three flights', { uses: ['city', 'budget'], what: 'Compare three flights to {city} on {due} within {budget}.' }), bob('s2', 'Compare three hotels', { uses: ['city', 'budget'], what: 'Compare three hotels in {city} from {due} within {budget}.' }), bob('s3', 'Find day trips'), you('s4', 'Check your passport', { latest: 10, minutes: 5 }),
    pick('s5', 'Which hotel do you take?', ['s2']), pick('s6', 'Where do you go for a day?', ['s3']), you('s7', 'Book the hotel', { needs: ['s5'], latest: 7 }), bob('s8', 'Look up the opening times of the tile museum'), bob('s9', 'Write the plan for the days', { needs: ['s6'] }), bob('s10', 'Say what weather to pack for', { uses: ['city'], what: 'Sum up the weather in {city} around {due}.' }), you('s11', 'Pack', { latest: 1, minutes: 45 })] };
const FAIR = { title: 'Science fair project', names: ['science', 'fair'], kind: 'project', done: 'The poster is handed in.', is: 'hand-in', facts: [{ key: 'topic', label: 'Topic', value: 'plants and music', type: 'text' }, { key: 'budget', label: 'Budget', value: '20 euros', type: 'money' }],
  steps: [bob('s1', 'Research plants and sound', { uses: ['topic'], what: 'Research {topic}.' }), bob('s2', 'Write the plan of the experiment', { uses: ['topic'], what: 'Write how to test {topic} at home.', needs: ['s1'] }), you('s3', 'Buy seeds and pots', { latest: 12 }), you('s4', 'Set up the experiment', { needs: ['s2', 's3'], latest: 10, minutes: 60 }), you('s5', 'Hand in the poster', { needs: ['s4'] })] };
const PARTY = { title: 'Mum’s 60th', names: ['mum', 'birthday', 'party'], kind: 'event', done: 'Mum has had a good day.', is: 'party', facts: [{ key: 'city', label: 'City', value: 'home', type: 'text' }],
  steps: [bob('s1', 'Suggest a menu'), bob('s2', 'Write the invitation'), you('s3', 'Order the cake', { latest: 1 }), you('s4', 'Call the guests', { needs: ['s2'], latest: 1 }), you('s5', 'Shop for the food', { needs: ['s1'], latest: 1 }), you('s6', 'Put up the table')] };

async function hear(t, { now = NOW, ...options } = {}) {
  const pages = new Map(), born = Date.now(), clock = { more: 0 }, at = () => now + clock.more + Date.now() - born;
  const b = await everyone(t, { without: ['goals'], bare: true, real: true, ...options, pages }), { ctx, talk, agent } = b;
  const asked = [], plans = { plan: LISBON, ms: 5, change: { ask: 'What do you mean?' }, choose: { decisions: [] }, judge: { ok: true, missing: '' } }, work = { text: 'It is there.\n\nAll of it, in short.', gate: null }, sent = [], opened = [], told = [];
  const ask = async (instructions, payload, { signal, paid } = {}) => {
    const kind = instructions === BRIEF ? 'plan' : instructions === CHANGE ? 'change' : instructions === OPTIONS ? 'choose' : 'judge';
    asked.push({ kind, payload });
    await sleep(kind === 'plan' ? plans.ms : 2);
    signal?.throwIfAborted();
    paid?.(kind === 'plan' ? 0.008 : 0.003);
    const it = typeof plans[kind] === 'function' ? plans[kind](payload) : Array.isArray(plans[kind]) ? plans[kind].shift() : plans[kind];
    if (it instanceof Error) throw it;
    return structuredClone(it);
  };
  ctx.electron = { ...ctx.electron, safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (x) => x.toString() } };
  Object.assign(ctx.home, { open: (page) => opened.push(page), tell: (page, data) => told.push([page, data]) });
  const goals = (ctx.parts.goals = require('../src/main/parts/goals')(ctx, { now: at, ask, times: { settle: 5, bill: 20 } }));
  const create = agent.socket.create;
  agent.socket.create = async (body, how = {}) => {
    const text = JSON.stringify(body.input);
    if (!work.takes(text)) return create.call(agent.socket, body, how);
    sent.push(text);
    if (work.gate) await Promise.race([work.gate, new Promise((_, no) => how.signal?.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { code: 'aborted' }))))]);
    const say = typeof work.text === 'function' ? work.text(text) : work.text;
    if (say instanceof Error) throw say;
    how.onDelta?.('text', say);
    return { usage: { input_tokens: 10, output_tokens: 10 }, output: [{ type: 'message', content: [{ text: say }] }] };
  };
  work.takes = () => true;
  b.input.userIdleFor = () => 60e3;
  const last = () => b.captions.at(-1) || '';
  const quiet = async (ok = () => true, ms = 4000) => { for (const end = Date.now() + ms; Date.now() < end && !ok(); ) await sleep(10); return ok(); };
  /** One sentence, and what came of it at once. */
  const say = async (text, { spoken = false } = {}) => {
    const was = b.captions.length, before = asked.length, thought = b.requests.length;
    if (spoken) b.say(text); else await Promise.race([talk.submit(text, { direct: 'typed' }), sleep(20000)]);
    await b.answered();
    await sleep(5);
    return { said: b.captions.slice(was).at(-1) || '', all: b.captions.slice(was), asked: asked.slice(before).map((x) => x.kind), thought: b.requests.length - thought };
  };
  /** The caption that comes by itself once the plan is there. */
  const planned = async () => { const re = /Shall I begin\?$/, n = b.captions.length; await quiet(() => re.test(last())); return re.test(last()) ? last() : b.captions.slice(n).at(-1) || last(); };
  /** A goal on its way, without the talk before it. */
  const put = (raw) => goals.inside.store.add({ state: 'on', begun: at(), ...raw });
  return { ...b, goals, store: goals.inside.store, run: goals.inside.run, asked, plans, work, sent, opened, told, pages, page: pages.get('goals'), press: (data) => b.page('island:goals', data), say, last, planned, put, wait: quiet, clock, at };
}
module.exports = { hear, LISBON, FAIR, PARTY, bob, you, pick, sleep };
