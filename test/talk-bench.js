'use strict';
// What a day of talking with Bob costs: his voice, his answers and what he looks up. An ordinary day is said to the real
// session with its parts, and a stand-in for OpenAI bills it by the published prices. Nothing is sent anywhere.
//
//   node test/talk-bench.js             today's code, a first day and the day after
//   node test/talk-bench.js b99a041     and the same day in the version of that commit
//   ... --lines                         with every line that was paid for
//
// What it takes for granted: he speaks 14 letters a second; the words of the model are written by hand; a web search
// brings 6,000 tokens of pages along; which questions an encyclopedia can answer is written down with each of them, after asking the real one.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rig, sleep } = require('./rig');
const { whole } = require('./whole');
const { start } = require('./fake-openai');
const { Voice } = require('../src/main/voice');
const { Weather } = require('../src/main/weather');
const live = require('../src/main/parts/live');
const { textTokens } = require('../src/main/sight');
const { PACES } = require('../src/main/settings');

const PAGES = 6000; // tokens that one search brings along
// For a question: a: the answer. now: it takes looking up; wiki: an encyclopedia has it; n: how often the model would search if nobody stopped it.
// For a job: do: what the model writes.
const DAY = [
  'Good morning', 'What time is it?', 'What’s the weather like today?', 'What’s in the news?', 'Open Chrome',
  { q: 'Who is the prime minister of Canada?', a: 'Mark Carney has been prime minister since March 2025.', now: true, wiki: 'Prime Minister of Canada' },
  'Volume 40', 'Open Spotify', 'Next song', { q: 'What’s the capital of Australia?', a: 'Canberra.' }, 'Set a timer for 10 minutes',
  { q: 'Write a mail to Dana that I’m running late', do: 'say Writing to Dana.\ndone The mail to Dana is ready, have a look before it goes.\n' },
  'Thanks', 'What time is it?', { q: 'How long do I boil an egg?', a: 'About seven minutes for a jammy yolk, ten for a hard one. Start counting once the water boils.' },
  { q: 'What’s the price of a Nintendo Switch 2?', a: 'It’s about 450 dollars in the US, a bit more in a bundle with a game.', now: true, n: 2 },
  { q: 'Rename the report on my desktop to final', do: 'done Renamed it to final.\n' }, 'Volume 20', 'Open Chrome', 'What’s 15% of 80?',
  { q: 'When was the Eiffel Tower built?', a: 'It was built from 1887 to 1889, for the World’s Fair in Paris.' },
  { q: 'Who won the last World Cup?', a: 'Spain won it in July 2026. They beat Argentina in the final.', now: true, wiki: 'FIFA World Cup' },
  'Will it rain tomorrow?', 'Set a timer for 25 minutes', 'Pause the music', 'What time is it?',
  { q: 'Why is the sky blue?', a: 'Sunlight looks white, but it is a mix of all colours. On its way through the air it hits tiny molecules, and those throw blue light around far more than red. So blue reaches your eyes from every part of the sky, and not only from the sun itself. In the evening the light takes a longer way through the air. By then most of the blue has been thrown aside, and what is left is orange and red. On the moon there is no air, so the sky there is black even in the middle of the day.' },
  { q: 'Make a table of my expenses in Excel', do: 'say Making the table.\ndone Your expenses are in a table, with the sum at the bottom.\n' },
  'Thank you', { q: 'Who is the prime minister of Canada?', a: 'Mark Carney has been prime minister since March 2025.', now: true, wiki: 'Prime Minister of Canada' },
  'Open Spotify', 'Volume 40', { q: 'What’s a good name for a cat?', a: 'How about Miso, Olive or Biscuit? They’re short, and easy to call across a room.' },
  { q: 'When does the supermarket near me close today?', a: 'Most of the big ones near you close at 9 this evening.', now: true, n: 3 },
  { q: 'Book a table for two at seven', do: 'say Looking for a table.\nask There is one at 7:15. Shall I take it?\n' }, 'No thanks',
  { q: 'What’s the capital of Australia?', a: 'Canberra.' }, { q: 'Translate good night into Spanish', a: 'Buenas noches.' },
  'What’s the weather like today?', 'Set a timer for 10 minutes', { q: 'Save this page as a PDF', do: 'done Saved it to your downloads.\n' }, 'Take a screenshot', 'How many days until Easter?',
  { q: 'What’s the latest version of Python?', a: 'Python 3.15 is the newest one. It came out in October 2026.', now: true, wiki: 'Python (programming language)' }, 'Thanks', 'Good night',
];

const answer = (body, type = 'application/json') => ({ ok: true, status: 200, json: async () => body, text: async () => String(body), headers: { get: () => type } });
const HEADLINES = ['Leaders meet for a second day of talks on the climate', 'Storm leaves thousands of homes without power in the north', 'Central bank keeps its interest rate where it is', 'New museum opens its doors after ten years of building', 'Team celebrates a late winner in the final minute'];
async function net(url) {
  await sleep(5);
  if (/geocoding/.test(url)) return answer({ results: [{ name: 'Ottawa', latitude: 45.4, longitude: -75.7, timezone: 'America/Toronto' }] });
  if (/open-meteo/.test(url)) {
    const seven = (n) => Array(7).fill(n), time = seven(0).map((_, i) => new Date(Date.now() + i * 864e5).toISOString().slice(0, 10));
    return answer({ current: { temperature_2m: 12, apparent_temperature: 8, weather_code: 2, is_day: 1 }, daily: { time, weather_code: seven(61), temperature_2m_max: seven(14), temperature_2m_min: seven(6), precipitation_probability_max: seven(40) } });
  }
  if (/bbci/.test(url)) return answer(HEADLINES.map((h) => `<item><title><![CDATA[${h}]]></title><description>More on it.</description></item>`).join(''));
  if (/wikipedia/.test(url)) return answer({ query: { pages: [{ index: 1, title: net.page || 'Something else', extract: net.page ? `${net.page}: ${net.fact}` : 'It is about something else.' }] } });
  throw new Error('nobody there');
}

async function day(t, dir, begun = 0) {
  const fake = await start();
  fake.realBills = true;
  process.env.BOB_API_BASE = fake.base;
  const r = await whole(t, { budget: 100 }), { talk, agent } = r;
  const books = {}, lines = [], late = [];
  agent.settings.pace = () => PACES?.smart || { effort: 'none', tier: 'fast', later: 'default' }; // as each version has it at first
  const voice = (talk.voice = new Voice({ getKey: () => 'k', mode: () => 'natural', dir, lines: require('../src/main/quick').LINES })); // `lines` for versions that learned them ahead
  const book = (usd, kind) => (books[kind] = (books[kind] || 0) + usd);
  talk.on('paid', ({ usd, kind }) => book(usd, kind));
  voice.on('cost', (usd) => talk.addCost(usd, true, null, 'speak'));
  let asked = 0;
  voice.on('audio', () => asked && (late.push(Date.now() - asked), (asked = 0)));
  talk.on('caption', (c) => {
    const line = c.voice ?? (['done', 'ask', 'say'].includes(c.kind) ? c.text : '');
    if (line) voice.say(line, { stock: c.stock });
  });
  talk.on('speak', ({ text, more, stock }) => voice.say(text, { more, stock }));
  talk.on('approval', (a) => a && voice.say(a.question, { urgent: true }));
  live(r.ctx, { fetch: net });
  talk.weather = new Weather({ fetch: net, home: () => ({ town: 'Ottawa' }), fahrenheit: () => false });
  if (talk.chat.sources !== undefined) talk.chat.sources = new (require('../src/main/live/sources').Sources)({ fetch: net });
  // The model for questions.
  let q = null, searches = 0;
  const { create } = talk.socket;
  talk.socket.create = async (body, o) => {
    if (!o.aside) return create.call(talk.socket, body, o);
    const said = JSON.stringify(body.input), web = body.tools?.some((x) => x.type === 'web_search');
    const knows = !q.now || web || (q.wiki && said.includes(q.a));
    const text = knows ? q.a : 'SEARCH', n = web && q.now ? Math.min(body.max_tool_calls || 9, q.n || 1) : 0;
    searches += n;
    await sleep(5);
    for (const part of text.match(/[^]{1,40}/g)) o.onDelta('text', part);
    return { service_tier: body.service_tier, usage: { input_tokens: textTokens(body.instructions + said) + n * PAGES, output_tokens: textTokens(text) + n * 40 }, output: [...Array(n).fill({ type: 'web_search_call' }), { type: 'message', content: [{ text }] }] };
  };
  await talk.start({ voice: false });
  voice.warm(null);
  for (const t0 = Date.now(); Date.now() - t0 < 1000 || (voice.queue.length && Date.now() - t0 < 25e3); ) await sleep(20); // an old version learns its lines
  const over = async () => {
    // As if all of it had been heard: whatever waits for the loudspeaker goes on at once.
    for (let calm = 0; calm < 8; ) {
      await sleep(5);
      if (voice.playedBy) voice.playedBy = 0;
      voice.said.forEach((s) => (s.until = 0));
      calm = voice.queue.some((x) => !x.quiet) || (voice.current && !voice.current.quiet) || agent.running || talk.busy ? (voice.pump(), 0) : calm + 1;
    }
  };
  for (const item of DAY) {
    q = typeof item === 'string' ? { q: item, a: 'Sure.' } : item;
    Object.assign(net, { page: q.wiki, fact: q.a });
    if (q.do) r.script.push({ text: q.do });
    const before = books.speak || 0;
    asked = Date.now();
    r.say(q.q);
    await over();
    if ((books.speak || 0) > before) lines.push([q.q, (books.speak - before) * 100]);
  }
  talk.end();
  voice.rest();
  await fake.close();
  return { books, lines, said: fake.said, searches, late: late.sort((a, b) => a - b)[late.length >> 1] };
}

async function main() {
  const [commit] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const quiet = console.error;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-day-'));
  console.error = () => {};
  const after = [], t = { after: (fn) => after.push(fn) };
  for (const name of ['a first day', 'the day after']) {
    const { books, lines, said, searches, late } = await day(t, dir);
    const cents = (k) => ((books[k] || 0) * 100).toFixed(2);
    console.log(`${name}: speaking ${cents('speak')}¢ (${said.length} lines paid), thinking about questions ${cents('think')}¢, searching ${cents('search')}¢ (${searches}), all ${(Object.values(books).reduce((a, b) => a + b, 0) * 100).toFixed(2)}¢; first sound after ${late} ms here`);
    if (process.argv.includes('--lines')) said.forEach((s) => console.log('   ', s));
  }
  for (const fn of after) await fn();
  console.error = quiet;
  if (!commit) return process.exit();
  const old = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-old-')), root = path.join(__dirname, '..');
  execFileSync('sh', ['-c', `git -C "${root}" archive ${commit} src test package.json | tar -x -C "${old}"`]);
  for (const f of ['talk-bench.js', 'fake-openai.js']) fs.copyFileSync(path.join(__dirname, f), path.join(old, 'test', f));
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(old, 'node_modules'), 'junction');
  console.log(`\n${commit}`);
  execFileSync(process.execPath, [path.join(old, 'test', 'talk-bench.js'), ...process.argv.filter((a) => a.startsWith('--'))], { stdio: 'inherit' });
  process.exit();
}

if (require.main === module) main();
module.exports = { day, DAY };
