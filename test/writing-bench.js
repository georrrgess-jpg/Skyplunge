'use strict';
// What do suggestions cost for one page that somebody writes? Not a test, and nothing is sent: a typist with a
// steady hand of chance writes a page through the real engine, every pause that would ask OpenAI is counted with
// what would be sent, and priced as OpenAI does. Pauses are those of people who think while they write: a short
// one before nearly every word, one in three of them longer than the 0.4 s after which Bob asks.
//   node test/writing-bench.js
require('./own-home');
const { suggestions } = require('../src/main/writing/suggest');
const { BRIEF } = require('../src/main/writing/suggest-cloud');
const { responseCost } = require('../src/main/openai');
const { TERRA, LUNA } = require('../src/main/thrift');
const { PAGE } = require('../src/main/writing/pages');

const TEXT = [
  'We moved the workshop to the first week of March because the room was not ready in time. The builders found an old pipe behind the wall, and it took them nine days to replace it. Nobody had it on a plan. We used the days to order the tables and to paint the shelves in the hall.',
  'The first course starts with twelve people. Half of them have never held a plane, so the first morning is about standing well, reading the grain and keeping the blade sharp. In the afternoon everybody makes a small box with a lid. It does not have to be pretty, but it has to close.',
  'For the second course I would like to change two things. The benches stand too close to the window, and in the evening the light comes from behind. If we turn them by a quarter, people can see what they cut. The other thing is the glue, which dries too slowly when the heating is off at night.',
  'Please have a look at the list of tools and tell me what is missing. I have asked the supplier for a better price if we buy all of the clamps at once, and he will call on Thursday. Until then we can borrow four of them from the school, as long as they are back before their own class begins.',
  'When all of this is settled I will write to everybody who has signed up. The letter should say where to park, what to wear and when we eat, and that there is no need to bring a tool. Whoever wants to use a plane of their own is welcome, and we will find a quiet corner to set it up.',
].join('\n').slice(0, PAGE).split('\n');
// Letters to tokens as they come out for English, and the fields around the paragraph.
const tokens = (s) => Math.ceil(s.length / 4.2);
const ANSWER = 600; // ms until the words are there
const WRITTEN = 14; // tokens of an answer of up to twelve words

async function page({ takes = 0, seed = 7 } = {}) {
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bell = () => Math.sqrt(-2 * Math.log(chance())) * Math.cos(2 * Math.PI * chance());
  let now = 0, timers = [];
  const sent = [];
  const socket = { ready: async () => {}, generation: 1, once: async (body, { beforeSend } = {}) => {
    beforeSend?.();
    sent.push(body);
    await new Promise((done) => timers.push({ at: now + ANSWER, fn: done })); // paid for also when they write on meanwhile
    return { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'as we said before.' }] }], usage: {} };
  } };
  const talk = { addCost() {} };
  const agent = { spent: 0, limit: 5, socket, thrift: { session: {}, pick: () => ({ model: 'scripted', tier: 'default', effort: 'none' }), cost: () => 0 } };
  const ctx = { agent, talk, settings: { key: () => 'none', get: () => true }, parts: {} };
  const engine = suggestions(ctx, { now: () => now, later: (fn, ms) => { const t = { at: now + ms, fn }; timers.push(t); return t; }, cancel: (t) => { timers = timers.filter((x) => x !== t); } });
  let letters = 0, seen = 0, taken = 0;
  for (const [line, text] of TEXT.entries()) {
    for (let i = 1; i <= text.length; i++) {
      const c = text[i - 1], before = text[i - 2];
      const wait = i === 1 ? 2500 : /[.!?]/.test(before) && c === ' ' ? 900 * Math.exp(0.5 * bell()) : before === ' ' ? 280 * Math.exp(0.7 * bell()) : 130 * Math.exp(0.25 * bell());
      const until = now + wait;
      for (let due; (due = timers.filter((t) => t.at <= until).sort((a, b) => a.at - b.at)[0]);) {
        timers = timers.filter((t) => t !== due);
        now = due.at;
        due.fn(); // not awaited: it goes on when the answer comes
        for (let k = 0; k < 3; k++) await new Promise(setImmediate);
      }
      now = until;
      letters++;
      const shown = { hwnd: 1, pid: 1, id: 'a', app: 'word', field: 'document', line, text: text.slice(0, i), caret: {} };
      engine.update(shown, { cloud: true, style: '', snippets: [], frequent: [] }, { show: () => { seen++; return true; }, hide() {}, current: () => true, verify: async () => true });
      if (takes && seen >= (taken + 1) * takes) { taken++; engine.accepted(); }
    }
  }
  const usage = sent.map((b) => ({ input_tokens: tokens(b.instructions) + tokens(b.input[0].content[0].text) + 12, output_tokens: WRITTEN }));
  const cost = (model) => (usage.reduce((sum, u) => sum + responseCost(model, u, 'default'), 0) / letters) * PAGE;
  return { asked: sent.length, seen, letters, small: cost(LUNA), large: cost(TERRA), words: usage.reduce((s, u) => s + u.input_tokens, 0) / (usage.length || 1) };
}
module.exports = { page, BRIEF };

if (require.main === module) (async () => {
  for (const [who, takes] of [['Somebody who takes one of three', 3], ['Somebody who takes one of two', 2], ['Somebody who never takes one', 0]]) {
    const runs = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map((n) => page({ takes, seed: n * 7919 })));
    const mean = (k) => runs.reduce((s, r) => s + r[k], 0) / runs.length;
    console.log(`${who}: ${mean('asked').toFixed(0)} questions a page of ${mean('words').toFixed(0)} tokens, ${mean('seen').toFixed(0)} answers seen, ${(mean('small') * 100).toFixed(2)} cents with the small model, ${(mean('large') * 100).toFixed(1)} with the large one`);
  }
})();
