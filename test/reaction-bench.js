'use strict';
// How long Bob takes, from the last sound of a sentence to the first sign that he has
// understood it, to his first word and to the deed itself. No network and no Windows:
// a pretend computer that does everything at once, words that trail the voice by a set
// time, and a model that takes a set time to begin. So these numbers are Bob's own part,
// plus the assumptions printed above the table.
//   node test/reaction-bench.js [folder of another version of Bob] [--lag 200] [--each] [--even] [--thrifty 300] [--all] [--no-ending]
// --all has every part of Bob loaded, as for a user; without it only what is always there answers. --no-ending leaves out what the
// microphone page tells about how a sentence ended, as before version 10: then he never waits to be sure that they are done.
const path = require('node:path');
const args = process.argv.slice(2), lagAt = args.indexOf('--lag');
const LAG = lagAt < 0 ? 200 : Number(args[lagAt + 1]);
const thriftyAt = args.indexOf('--thrifty'), THRIFTY = thriftyAt < 0 ? 0 : Number(args[thriftyAt + 1]) || 300; // ms that OpenAI takes to write down a piece
const ROOT = path.resolve(args.find((a, i) => !a.startsWith('--') && (lagAt < 0 || i !== lagAt + 1) && (thriftyAt < 0 || i !== thriftyAt + 1)) || path.join(__dirname, '..'));
const MODEL_MS = 900; // until the first command of the model is there
const OFFICIAL_MS = 450; // until the finished transcript is, after the turn
const RATES = args.includes('--even') ? [1] : [1, 0.8, 1.15, 0.9, 1.3, 1.05, 0.7, 0.95]; // nobody says every sentence at the same pace; 1 is what Bob has got used to
const { rig } = require(path.join(ROOT, 'test', 'rig'));
const { Transcriber } = require(path.join(ROOT, 'src', 'main', 'openai'));
const { ears, thrifty, utter, used, EVEN } = require('./speech');
const ALL = args.includes('--all'), HOW = args.includes('--no-ending') ? null : EVEN;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SAID = {
  'in place': ['Turn it up.', 'Turn it down a little.', 'Louder.', 'Scroll down.', 'Scroll up a bit.', 'Next song.', 'Skip this song.', 'Turn the music down.'],
  'on the spot': ['Pause the music.', 'Mute.', 'Open Spotify.', 'Open Chrome.', 'Switch to Chrome.', 'Next tab.', 'New tab.', 'Go back.', 'Set the volume to forty.', 'Take a screenshot.', 'Zoom in.', 'Go to YouTube.', 'Search for pasta recipes.', 'Undo that.', 'Copy that.', 'Minimize the window.', 'Refresh the page.', 'Open Chrome and go to YouTube.'],
  'an answer': ['What time is it?', 'What day is it today?', 'What is twelve times twelve?', 'What is the weather like?', 'Hello Bob.', 'Thank you Bob.', 'How many ounces are in a pound?', 'Will it rain tomorrow?'],
  'may not come back': ['Close the tab.', 'Close this window.', 'Save it.'],
  'music': ['Turn shuffle on.', 'Repeat this song.', 'Shuffle my gym playlist.', 'Play my gym playlist on Spotify.', 'What’s playing?', 'Who sings this?'],
  'asked before': ['Bring up my calendar page.'],
  'the model': ['Make the title of this document bold.', 'Reply that I will be ten minutes late.', 'Find the cheapest one on this page.'],
};

/** The parts that the sentences need, where this version has them. */
function music(b) {
  let part, pretend;
  try {
    part = require(path.join(ROOT, 'src/main/parts/music'));
    ({ pretend } = require('./pretend-player'));
  } catch {
    return;
  }
  const dir = require('node:fs').mkdtempSync(path.join(require('node:os').tmpdir(), 'bob-bench-'));
  const spotify = pretend({ on: 'Chill Evening' }), { log } = spotify.w, push = log.push;
  log.push = (...a) => (b.log.push(...a), push.apply(log, a));
  Object.assign(b.uia, { links: spotify.uia.links, called: spotify.uia.called, act: spotify.uia.act });
  const made = part({
    app: { getPath: () => dir }, agent: b.agent, talk: b.talk, input: b.input, uia: b.uia, apps: b.apps, shell: {}, clipboard: { readText: async () => '' }, clip: { isSecret: async () => false }, parts: {}, home: {},
    player: spotify.player, openLink: spotify.openLink, musicTimes: { page: 60 },
  });
  made.playlists.keep({ name: 'gym', link: `spotify:playlist:${spotify.LISTS[0].id}`, how: 'copied' });
  b.input.windowInfo = () => ({ x: 0, y: 0, width: 1600, height: 1040, scale: 1 });
}

async function one(kind, text, rate = 1) {
  const ends = { after: (f) => after.push(f) }, after = [], b = ALL ? await require(path.join(ROOT, 'test', 'all-parts')).everyone(ends, { budget: 100, real: true }) : rig(ends);
  await b.talk.start();
  b.input.windows = [{ id: 1, title: 'News - Google Chrome', exe: 'chrome', front: true }, { id: 9, title: 'Spotify Premium', exe: 'spotify' }];
  if (/Open (?:Spotify|Chrome)/.test(text)) b.input.windows = [{ id: 3, title: 'Letter - Word', exe: 'winword', front: true }];
  if (!ALL) music(b);
  const calendar = () => b.script.push({ text: 'open calendar.google.com\nexpect calendar\ndone Here it is.\n', ms: kind ? MODEL_MS : 5 });
  if (kind === 'asked before') {
    const { launch } = b.agent.browsers;
    b.agent.browsers.launch = async (...a) => {
      const r = await launch(...a);
      b.input.windows = [{ id: 1, title: 'Google Calendar - Google Chrome', exe: 'chrome', front: true }];
      return r;
    };
    b.input.windows[0].front = true;
    kind = '';
    calendar();
    await b.talk.submit(text);
    await sleep(60);
    await b.idle();
    kind = 'asked before';
    b.input.windows = [{ id: 1, title: 'News - Google Chrome', exe: 'chrome', front: true }];
    calendar();
  } else b.script.push({ text: 'key ctrl+b\ndone That’s done.\n', ms: MODEL_MS });
  // The scripted model hands over its words when its time has come, not at once.
  const { create } = b.agent.socket;
  b.agent.socket.create = (body, o) => (body.input && !o.aside ? sleep(b.script[0]?.ms || 0).then(() => create(body, o)) : create(body, o));
  ears(b.talk, Transcriber);
  if (THRIFTY) thrifty(b.talk, THRIFTY);
  used(b.talk);
  await sleep(120); // rehearsed
  const t = {};
  let hot = false;
  const mark = (k) => hot && (t[k] ||= Date.now());
  b.talk.on('state', (s) => ['acting', 'thinking'].includes(s.state) && mark('sign'));
  b.talk.on('caption', (c) => c.text && c.kind !== 'clear' && (mark('sign'), mark('word')));
  const { push } = b.log;
  b.log.push = (...a) => (/^(?:prepare|weather)/.test(a[0]) || mark('deed'), push.apply(b.log, a));
  hot = true;
  const marks = await utter(b.talk, text, { lag: LAG, official: OFFICIAL_MS, rate, how: HOW });
  b.talk.lastTalk ||= marks.last;
  for (const end = Date.now() + 3500; Date.now() < end && !(t.word && (t.deed || kind === 'an answer' || /playing|sings/.test(text))); ) await sleep(10);
  await sleep(kind === 'the model' ? 60 : 20);
  after.forEach((f) => f());
  const since = (x) => (x ? x - marks.last : null);
  return { kind, text, turn: marks.over - marks.last, sign: since(t.sign), word: since(t.word), deed: since(t.deed), asks: b.requests.length - (kind === 'asked before' ? 1 : 0) };
}

async function bench() {
  const all = Object.entries(SAID).flatMap(([kind, list]) => list.map((text) => [kind, text])), out = [];
  // A few at a time, so that they don't stand in each other's way.
  for (let i = 0; i < all.length; i += 4) out.push(...(await Promise.all(all.slice(i, i + 4).map((a, k) => one(...a, RATES[(i + k) % RATES.length])))));
  return out;
}

const middle = (list) => {
  const a = list.filter((x) => x !== null).sort((x, y) => x - y);
  return a.length ? a[a.length >> 1] : null;
};
const cell = (x) => String(x === null ? '-' : Math.round(x)).padStart(7);

async function main() {
  if (ALL) console.error = () => {}; // parts that miss something of a real PC say so
  for (const text of ['Louder.', ...(ALL ? Object.values(SAID).map((l) => l[0]) : [])]) await one('in place', text); // the first ones make everything ready
  const all = await bench();
  console.log(`${ROOT}\nms after the last sound. Assumed: ${THRIFTY ? `a piece of speech takes ${THRIFTY} to be written down` : 'live words'}, words trail the voice by ${LAG}, the finished transcript comes ${OFFICIAL_MS} after the turn, the model begins after ${MODEL_MS}. Pace of speech: ${RATES.join(', ')} times the usual.\n`);
  console.log(`${''.padEnd(42)}   turn   sign   word   deed  model`);
  const line = (name, list) => console.log(`${name.padEnd(42)}${['turn', 'sign', 'word', 'deed'].map((k) => cell(middle(list.map((x) => x[k])))).join('')}${String(list.reduce((n, x) => n + x.asks, 0)).padStart(7)}`);
  for (const kind of Object.keys(SAID)) {
    const mine = all.filter((x) => x.kind === kind);
    if (args.includes('--each')) for (const x of mine) line(`  ${x.text}`, [x]);
    line(`${kind} (${mine.length})`, mine);
  }
  line(`all (${all.length}), the middle`, all);
}

if (require.main === module) main().then(() => process.exit(0), (e) => (console.error(e), process.exit(1)));
module.exports = { bench, SAID };
