'use strict';
// What listening costs on ordinary days, in cents. Somebody talks in made-up time: blocks of sound as the
// microphone hands them over, turns that end as in turns.js, and OpenAI's prices. What the model would take to
// find that a sentence was not for him comes from the server of cost-bench.js. No network.
//   node test/ears-bench.js [folder of another version of Bob]
const path = require('node:path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const has = (f) => require('node:fs').existsSync(path.join(ROOT, f));
const { rig } = require(path.join(ROOT, 'test/rig'));
const { Wake } = require(path.join(ROOT, 'src/main/wake'));
const { sound } = require('./speech');
const EventEmitter = require('node:events');

const LOUD = sound(true), QUIET = sound(false), BLOCK = 0.032;
const WORDS = 2.7; // a second, as people talk
const turnOf = (n) => new Promise((r) => setTimeout(r, n));

const COMMANDS = ['Open Chrome.', 'Turn the volume down a little.', 'What time is it?', 'Next song.', 'Go to YouTube and search for lemon cake recipes.', 'Take a screenshot.', 'Close this tab.', 'Set a timer for ten minutes.', 'Scroll down.', 'Pause the music.'];
const TV = ['Good evening and welcome to the six o’clock news.', 'The prime minister said today that taxes would not go up before the spring.', 'Police say the man was last seen near the station on Tuesday night.', 'It was the worst storm in the area for thirty years.', 'She told reporters that she was very happy with the result.', 'I can’t believe you did that to me, Jessica!', 'He never thought that he would see her again.', 'You have to choose, it’s him or me.', 'Nobody knew what to do about it.', 'Temperatures will drop to minus five by the weekend.', 'I love this kitchen, it’s so bright.', 'We were just walking home when it happened.'];
const PHONE = ['Hi, it’s Karen from the dentist.', 'Yeah, no, I totally get that.', 'He said that he would come on Friday but then he didn’t.', 'And then she went to the shop and they were closed.', 'No, we were there last summer.', 'That sounds really good to me.', 'I was like, no way.', 'My sister got the job in the end.', 'We’re thinking about going in June.', 'Okay, I’ll call you back in ten minutes.'];
const LETTER = 'Type dear Anna, thank you for the lovely afternoon last Sunday. The children still talk about the ducks and about your apple cake. We would love to have you over in January, when the days get longer again.';

async function day(list, { ignoring }) {
  const after = [], b = rig({ after: (f) => after.push(f) }, { budget: 1e6 }), { talk, agent } = b, { stt } = talk;
  const values = { doze: 10, micId: '', wakeWord: false };
  const wake = new Wake({ settings: { get: (k) => values[k], key: () => 'k' }, talk, agent, power: new EventEmitter(), capture() {}, bar() {}, typing: () => false, wake() {}, rest: () => talk.end() });
  await talk.start();
  // The model says of what is not for him that it isn't.
  let foreign = false, asked = 0, usd = { listen: 0, chatter: 0 }, heard = '';
  const { create } = agent.socket;
  agent.socket.create = (body, o) => {
    if (foreign) (asked++, (usd.chatter += ignoring), b.script.unshift({ text: 'ignore\n', ms: 1 }), b.chats.unshift('IGNORE'));
    return create.call(agent.socket, body, o);
  };
  talk.on('paid', ({ usd: u, kind }) => kind === 'listen' && (usd.listen += u));
  const line = (x, done) => (x.ws = { readyState: 1, close() {}, terminate() {}, send: (m) => JSON.parse(m).type === 'input_audio_buffer.commit' && done?.() });
  for (const k of ['commit', 'discard']) delete stt[k];
  stt.wanted = true;
  if (stt.pieces) {
    stt.thrifty = () => true;
    let n = 0;
    line(stt.pieces, () => { const id = `p${++n}`, transcript = heard; heard = ''; setImmediate(() => stt.pieces.onEvent({ type: 'conversation.item.input_audio_transcription.completed', item_id: id, transcript })); });
  }
  let m = 0;
  line(stt, () => { const id = `l${++m}`, transcript = heard; heard = ''; setImmediate(() => stt.onEvent({ type: 'conversation.item.input_audio_transcription.completed', item_id: id, transcript })); });
  stt.start = async () => {};
  stt.patience = () => null;
  let sentences = 0, dozed = 0;
  for (const { text, forHim = false } of list) {
    foreign = !forHim;
    if (talk.dozing && forHim) wake.called({ call: 'hey' }); // they see that he dozes, and call him
    if (talk.dozing) { dozed++; continue; }
    sentences++;
    const said = talk.gate ? `Hey Bob, ${text}` : text;
    // A turn: 12 blocks from before, the words with breaths between the sentences, and the quiet that ends it.
    const parts = said.split(/(?<=[.!?]) /);
    talk.speechStart();
    for (let i = 0; i < 9; i++) talk.audio(QUIET);
    parts.forEach((p, i) => {
      heard = `${heard} ${p}`.trim();
      if (i) for (let k = 0; k < 9; k++) talk.voiced?.(false), talk.audio(QUIET);
      for (let k = 0; k < p.split(' ').length / WORDS / BLOCK; k++) talk.voiced?.(true), talk.audio(LOUD);
    });
    const blocks = said.split(' ').length / WORDS / BLOCK;
    for (let k = 0; k < (blocks < 50 ? 8 : 12); k++) talk.voiced?.(k < 2), talk.audio(QUIET);
    talk.speechEnd(true);
    for (let i = 0; i < 80 && (i < 4 || agent.running || talk.busy > 0 || stt.writing); i++) await turnOf(2);
    talk.lastTalk -= 6000; // that is how long it took
    if (agent.running) agent.halt();
  }
  after.forEach((f) => f());
  talk.end();
  return { sentences, dozed, asked, ...usd };
}

/** What a sentence costs of which the model says `ignore`, a few in a row, at the usual pace. */
async function ignoring() {
  const { load, bob } = require('./cost-bench');
  const b = await bob(load(path.join(__dirname, '..'), 'now'), { pace: { effort: 'none', tier: 'fast', later: 'default' } });
  const job = { ask: 'temperatures will drop to minus five by the weekend', steps: [['ignore']] };
  await b.ask(job);
  let usd = 0;
  for (let i = 0; i < 4; i++) usd += (await b.ask(job)).usd / 4;
  b.end?.();
  return usd;
}

const repeat = (list, n) => Array.from({ length: n }, (_, i) => list[i % list.length]);
const others = (list, n) => repeat(list, n).map((text) => ({ text }));
const wish = (text) => ({ text, forHim: true });
const DAYS = {
  '40 short commands': repeat(COMMANDS, 40).map(wish),
  '23 minutes of dictation, 100 letters': repeat([LETTER], 100).map(wish),
  'an hour of TV, 600 sentences': others(TV, 600),
  'the same, with a command every 6 minutes': others(TV, 600).flatMap((x, i) => (i % 60 === 30 ? [x, wish(COMMANDS[(i / 60) % 10 | 0])] : [x])),
  'a phone call of 20 minutes, 150 sentences': others(PHONE, 150),
};

async function main() {
  const each = await ignoring();
  console.log(`${ROOT}\nThe model takes ${(each * 100).toFixed(2)} cents to say that a sentence was not for him.\n`);
  console.log(`${'in cents'.padEnd(46)}${['listening', 'for others', 'together', 'asked', 'not heard'].map((x) => x.padStart(11)).join('')}`);
  for (const [name, list] of Object.entries(DAYS)) {
    const r = await day(list, { ignoring: each });
    console.log(`${name.padEnd(46)}${[(r.listen * 100).toFixed(2), (r.chatter * 100).toFixed(2), ((r.listen + r.chatter) * 100).toFixed(2), r.asked, r.dozed].map((x) => String(x).padStart(11)).join('')}`);
  }
}
if (require.main === module) main().then(() => process.exit(0), (e) => (console.error(e), process.exit(1)));
module.exports = { day, DAYS };
