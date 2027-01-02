'use strict';
// What a user waits for, with every part of Bob loaded: how soon the model is asked after the last sound of a sentence, how long he is held up by a
// sentence, how much of that comes after he was sure, and how the first sentence after the start goes. Each with a limit, so that the next version
// cannot get slower without anybody noticing, as 9.0 did. No network: the model is a stand-in, so all of it is Bob's own share.
//   node test/pace-bench.js [folder of another version of Bob] [--each]
// Ends with 1 when a limit is broken. The limits are for a PC as quick as the one they were taken on; on a slower or busier one they are widened by
// how much longer it needs for a fixed piece of work.
const path = require('node:path'), { execFileSync } = require('node:child_process');
const args = process.argv.slice(2), ROOT = path.resolve(args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--first') || path.join(__dirname, '..')), EACH = args.includes('--each');
const { everyone, sleep } = require(path.join(ROOT, 'test', 'all-parts'));
const { ears, utter, used, EVEN } = require('./speech');
const { Transcriber } = require(path.join(ROOT, 'src/main/openai'));

const SAY = {
  question: ['Why is the sky blue?', 'Who painted the Mona Lisa?', 'Tell me about the tallest mountain in Africa.', 'How do bees make honey?'],
  work: ['Turn these notes into a table.', 'Reply to Dana that Thursday works.', 'Make the heading blue and a bit larger.', 'Delete the second paragraph.', 'Fill in the date at the top.', 'Look for a dentist near here that takes new patients.'],
};
const HELD = ['Turn these notes into a table with names and dates.', 'Shorten this paragraph and put it at the top.', 'Set an alarm for quarter past six.', 'Close Word, open my email and tell me if Dana wrote back.', 'What’s 18 percent of 240?', 'Rename the pictures from last weekend to beach one and so on.', 'Stick eggs on my shopping list.', 'Go through this page and tell me which plan has phone support.', 'Put it off till Thursday.'];
const SEVERAL = ['Make a poster for the school fair, then slides about volcanoes with pictures, find out what a train to Rome costs next weekend, and remind me on Friday to send both of them.', 'Look up what the weather is doing in Lisbon next week, write a packing list in Word, book me a haircut for Saturday, and turn the music down while you do it.'];
// [what is waited in real time, his own work]: only the second is widened on a slower PC.
const LIMITS = { question: [390, 40], work: [560, 80], 'work, for somebody who often stops': [720, 80], 'held up by a sentence': [0, 65], 'held up by three or four wishes in one': [0, 150], 'after he was sure': [0, 20], 'first sentence, 2.5 s after the start': [400, 600] };
const WORK_MS = 38; // what busy() needed on the PC the limits are from

const middle = (l) => l.filter((x) => x != null).sort((a, b) => a - b)[l.filter((x) => x != null).length >> 1] ?? null;
const session = async () => {
  const ends = [], b = await everyone({ after: (f) => ends.push(f) }, { budget: 100, real: true });
  b.off = () => (b.talk.end(), ends.forEach((f) => f()));
  return b;
};
/** Everything there is in it has been used before, as after the first minutes of a day. */
const known = (talk, text) => { for (const t of ['Open Chrome.', 'Set a timer for ten minutes.', 'Make this friendlier and save it.', text]) talk.weigh(() => (talk.knownAs(t), talk.personal(t))); };

/** From the last sound to the request, in real time. */
async function spoken(text, often) {
  const b = await session(), { talk } = b, { create } = b.agent.socket;
  known(talk, text);
  talk.foresee?.(text);
  talk.stops.often = often;
  ears(talk, Transcriber);
  used(talk);
  await sleep(150);
  talk.lastTalk = Date.now();
  let asked = 0;
  b.agent.socket.create = (q, o) => ((asked ||= Date.now()), create.call(b.agent.socket, q, o));
  const { last } = await utter(talk, text, { how: EVEN });
  for (const end = Date.now() + 2500; Date.now() < end && !asked; ) await sleep(4);
  await sleep(30);
  b.off();
  return asked ? asked - last : null;
}

/** How long nothing else gets its turn when the words are there, and again once he is sure. */
async function held(text) {
  const b = await session(), { talk } = b;
  known(talk, text);
  await sleep(40);
  talk.lastTalk = Date.now();
  const { begin } = talk, m = {};
  let from = 0;
  talk.begin = function (...a) {
    const s = performance.now();
    try { return begin.apply(this, a); } finally { m.sure = performance.now() - s; }
  };
  talk.speechStart();
  await sleep(10);
  talk.sounded({ quiet: 0, ...EVEN });
  talk.speechEnd(true);
  await sleep(10);
  from = performance.now();
  talk.onFinal(text);
  m.all = performance.now() - from;
  for (const end = Date.now() + 1500; Date.now() < end && !m.sure; ) await sleep(4);
  await sleep(20);
  b.off();
  return m;
}

/** In a process of its own, or everything would have been used before. */
async function first() {
  const b = await session(), { talk } = b;
  talk.request = 0;
  // They type, with gaps. Until 9.2 he only went on after two seconds without a key.
  const { warm, betweenKeys } = require(path.join(ROOT, 'src/main/talk/warm'));
  void warm(talk, { still: () => !!betweenKeys && Date.now() % 400 < 200 });
  await sleep(2500);
  talk.speechStart();
  talk.speechEnd(true);
  const from = performance.now();
  talk.onFinal('Reply to Dana that Thursday works and put it in my calendar.');
  console.log(`FIRST ${Math.round(performance.now() - from)}`);
}

function busy() {
  const from = performance.now(), text = 'the quick brown fox jumps over the lazy dog and tells dana that thursday works '.repeat(40);
  let n = 0;
  for (let i = 0; i < 3600; i++) n += (text.match(new RegExp(`\\b(?:the|and|that) (\\w+) ${'(?:\\w+ ){0,3}'}(?:dog|works)${i % 7 ? '' : 's?'}\\b`, 'gi')) || []).length;
  return n && performance.now() - from;
}

async function main() {
  console.error = () => {}; // parts that miss something of a real PC say so
  const out = {}, add = (k, x) => (out[k] ||= []).push(x), slow = [busy(), busy(), busy()];
  for (const k of ['question', 'work']) await spoken(SAY[k][0], 0);
  for (const [kind, list] of Object.entries(SAY)) for (const text of list) {
    const ms = await spoken(text, 0);
    add(kind, ms);
    if (EACH) console.log(String(ms ?? '-').padStart(6), text);
  }
  for (const text of SAY.work) add('work, for somebody who often stops', await spoken(text, 0.25));
  slow.push(busy());
  for (const text of HELD) {
    const m = await held(text);
    add('held up by a sentence', m.all);
    add('after he was sure', m.sure);
    if (EACH) console.log(String(Math.round(m.all)).padStart(6), String(Math.round(m.sure ?? -1)).padStart(6), text);
  }
  for (const text of SEVERAL) {
    const m = await held(text);
    add('held up by three or four wishes in one', m.all);
    if (EACH) console.log(String(Math.round(m.all)).padStart(6), text);
  }
  for (let i = 0; i < 3; i++) add('first sentence, 2.5 s after the start', Number(/FIRST (\d+)/.exec(execFileSync(process.execPath, [__filename, ROOT, '--first'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))?.[1]));
  slow.push(busy());
  const factor = Math.max(1, middle(slow) / WORK_MS);
  console.log(`${ROOT}\nThis PC, now, needs ${(middle(slow) / WORK_MS).toFixed(2)} times as long as the one the limits are from.\n`);
  let broken = 0;
  for (const [k, [waits, works]] of Object.entries(LIMITS)) {
    const is = Math.round(middle(out[k])), most = Math.round(waits + works * factor);
    if (is > most) broken++;
    console.log(`${k.padEnd(42)}${String(is).padStart(6)} ms   at most ${String(most).padStart(5)}${is > most ? '   TOO SLOW' : ''}`);
  }
  return broken ? 1 : 0;
}

if (require.main === module) (args.includes('--first') ? first().then(() => 0) : main()).then((code) => process.exit(code), (e) => (console.log(e), process.exit(1)));
module.exports = { SAY, HELD, SEVERAL, session };
