'use strict';
// What ordinary use costs in version 9.0, which has nothing to do with its new tools, against the version before.
// Every sentence goes through the real session and agent with all parts, on the pretend computer and the priced
// stand-in for the server of cost-bench.js (what that takes for granted holds here too). Nothing is sent anywhere.
//
//   node test/cost-90.js                 all three parts, about a minute
//   node test/cost-90.js day|say|screen  one of them: the working day of the bench, 60 ordinary sentences, 20 for the screen
//   node test/cost-90.js others          40 more sentences, to see that a saving is not one for the 60 only
//   node test/cost-90.js elsewhere       36 more for the screen, in more programs
//   node test/cost-90.js wide1           to wide4: what people say to him in a day (corpus/natural.json and menial.json), a quarter each
//   node test/cost-90.js … --before REF  another version to compare with; --texts names every text of every sentence
//
// - Each sentence is said just after waking him, 12 minutes after the last, so that none is cheap because of its neighbour.
// - It is handed to the session as text, so whether it was for him (addressed.js) is not a part of this.
// - Office programs and the programs of all his making tools count as there, as on a well filled PC.
// - What the model answers is written by hand and the same in both. "Begins" is the time of the PC's own part, from the
//   words until the first request or deed: hearing, the model and the network come on top. It is measured on this computer.
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..'), BEFORE = 'origin/claude/dazzling-ritchie-sf1bvx';
const WINDOWS = {
  desktop: null,
  word: { title: 'Report.docx - Word', exe: 'winword' }, excel: { title: 'Budget 2026.xlsx - Excel', exe: 'excel' }, slides: { title: 'Plans.pptx - PowerPoint', exe: 'powerpnt' },
  outlook: { title: 'Inbox - Outlook', exe: 'outlook' }, page: { title: 'Orders - Office - Google Chrome', exe: 'chrome' }, gdocs: { title: 'Meeting notes - Google Docs - Google Chrome', exe: 'chrome' },
  gsheets: { title: 'Costs - Google Sheets - Google Chrome', exe: 'chrome' }, gmail: { title: 'Inbox (12) - Gmail - Google Chrome', exe: 'chrome' }, notepad: { title: 'Untitled - Notepad', exe: 'notepad' },
  files: { title: 'Downloads', exe: 'explorer' }, form: { title: 'Sign up for the course - Google Chrome', exe: 'chrome' },
};
const SAY = `hello
how are you today
thank you, that was helpful
tell me a joke
I'm bored
good night
what can you do
what do you think about cats
what time is it
what day is it tomorrow
how many days until Christmas
what's the weather like
will it rain tomorrow
do I need an umbrella this afternoon
set a timer for ten minutes
remind me to call mum at six
remind me tomorrow morning to take out the bins
add milk and eggs to my shopping list
what's on my list
wake me up at seven
open Chrome
open Spotify
close this window
open the Downloads folder
open youtube.com
minimize everything
switch to Chrome
turn the volume up
set the volume to 30 percent
mute
next song
turn the brightness down
take a screenshot
why is the sky blue
who wrote Pride and Prejudice
how tall is Mount Everest
what is the capital of Australia
what does photosynthesis mean
what's 18 percent of 250
convert 5 miles to kilometres
how do you say good morning in Spanish
explain the water cycle in simple words
what is the difference between mitosis and meiosis
help me understand quadratic equations
who won the second world war
what were the causes of the French Revolution
solve 3x plus 5 equals 20
how do I boil an egg
what should I cook tonight with chicken and rice
give me three ideas for a birthday present for my dad
is coffee bad for you
what is a good name for a dog
write a short thank you note to my neighbour for watering the plants
write a birthday message for my sister
write a text to my boss that I'm running late
translate see you on Friday into French
what's the latest news
who is the president of France
how long does it take to drive from Ottawa to Toronto
recommend a good book about history`.split('\n');
const OTHERS = `hi there
I'm tired
what is love
are you there
how old is the universe
what's the date today
is it cold outside
set an alarm for half past six
start a stopwatch
remind me on Friday to pay the rent
put bread on the list
open Notepad
close Spotify
open my documents
go to bbc.com
pause the music
make it louder
lock the computer
turn on dark mode
how far away is the moon
what is seven times eight
how many grams are in an ounce
what's the past tense of swim
what is a metaphor
explain gravity to a child
why did the Roman Empire fall
what is the chemical symbol for gold
who painted the Mona Lisa
how do plants drink water
write a short poem about autumn
write an apology to a friend for missing her party
write a message to my landlord about the broken heating
translate thank you very much into Italian
which film should I watch tonight
how do I get a red wine stain out of a shirt
what's the score of the game last night
is the library open on Sunday
give me a tip for sleeping better
what's a good breakfast before a run
how do I tie a tie`.split('\n');
const V = [[0.2, 0.2, 0.6, 0.6]];

const two = (at, ask, line, said, where = V) => ({ at, ask, steps: [[line, where], [`done ${said}`]] });
const SCREEN = [
  two('page', 'click the blue button', 'click 612 340 | Blue button', 'Clicked it.'),
  two('page', 'scroll down and open the second order', 'scroll down 5\nclick 500 420 | Second order', 'The second order is open.'),
  { at: 'form', ask: 'put Sam Reed in the name box and Ottawa in the town box', steps: [['click 520 260 | Name\ntype Sam Reed\nkey tab\ntype Ottawa', V], ['done The form is filled in.']] },
  two('form', 'tick the box and press next', 'click 420 510 | I agree\nclick 860 610 | Next', 'You are on the next page.'),
  { at: 'word', ask: 'write a paragraph about our summer trip to the lake', steps: [['type We spent a week at the lake in July. The water was cold, and nobody minded.', V], ['done It’s written.']] },
  two('word', 'make the heading bold and bigger', 'click 600 220 | Heading\nkey ctrl+a\nkey ctrl+b', 'The heading is bold.'),
  two('word', 'put a table with three columns under this paragraph', 'click 212 48 | Insert', 'The table is in.'),
  two('word', 'check the spelling of this document', 'key f7', 'The spelling is checked.'),
  two('excel', 'put 250 in cell B4', 'cells B4 250', 'It’s in B4.'),
  two('excel', 'add up column C', 'cells C20 =SUM(C2:C19)', 'The sum is in C20.'),
  two('excel', 'sort the table by date', 'click 700 90 | Sort', 'It’s sorted by date.'),
  two('gmail', 'write an e-mail to dana@example.com that the meeting is at three', 'key c', 'The mail is ready to send.'),
  two('gmail', 'open the mail from the bank', 'click 500 300 | Bank', 'It’s open.'),
  two('outlook', 'reply that I can come on Tuesday', 'key ctrl+r', 'The answer is ready.'),
  two('gdocs', 'write a summary of these notes at the top', 'key ctrl+home\ntype We agreed on the plan and moved the date.', 'The summary is at the top.'),
  two('gdocs', 'change the font of the title to Arial', 'click 600 220 | Title', 'The title is in Arial.'),
  two('gsheets', 'make the first row bold', 'click 30 200 | 1\nkey ctrl+b', 'The first row is bold.'),
  two('slides', 'give this slide the title Welcome', 'click 600 300 | Title\ntype Welcome', 'The title is Welcome.'),
  two('files', 'rename the first file to holiday', 'click 400 200 | First file\nkey f2', 'It’s called holiday.'),
  two('notepad', 'write a shopping list with bread, butter and jam', 'type Bread\nkey enter\ntype Butter\nkey enter\ntype Jam', 'The list is there.'),
];
/** More for the screen, in more programs: [in front, what is said]. One deed, then done. */
const ELSEWHERE = [
  ['Plans.pptx - PowerPoint', 'powerpnt', 'change the second bullet to Lower costs'], ['Plans.pptx - PowerPoint', 'powerpnt', 'go to slide four'], ['Plans.pptx - PowerPoint', 'powerpnt', 'add a slide about the budget'], ['Plans.pptx - PowerPoint', 'powerpnt', 'make the text a little bigger'], ['Plans.pptx - PowerPoint', 'powerpnt', 'delete this slide'],
  ['Plans - Google Slides', 'chrome', 'write Thank you on the last slide'], ['Plans - Google Slides', 'chrome', 'add a new slide'], ['Party invitation - Canva', 'chrome', 'change the date to the fifth of May'], ['Party invitation - Canva', 'chrome', 'move the photo to the left'], ['Party invitation - Canva', 'chrome', 'download it'],
  ['Google Calendar - Week of March 2', 'chrome', 'put dentist on Thursday at ten'], ['Google Calendar - Week of March 2', 'chrome', 'what do I have on Friday'], ['My Drive - Google Drive', 'chrome', 'open the folder with the invoices'], ['My Drive - Google Drive', 'chrome', 'share the budget with Dana'],
  ['app.js - shop - Visual Studio Code', 'code', 'go to line 40'], ['app.js - shop - Visual Studio Code', 'code', 'save this and run it'], ['How to bake bread - YouTube', 'chrome', 'skip to the middle'], ['How to bake bread - YouTube', 'chrome', 'write a nice comment under this video'], ['Home / X', 'chrome', 'like the first post'], ['Home / X', 'chrome', 'answer the newest message'],
  ['general - Team - Slack', 'slack', 'write to Dana that I am ten minutes late'], ['Chat | Dana | Microsoft Teams', 'ms-teams', 'answer yes, that works'], ['Inbox - Outlook', 'outlook', 'delete the newsletters from last week'], ['Inbox (12) - Gmail', 'chrome', 'delete this mail'], ['Inbox (12) - Gmail', 'chrome', 'find the mail with the ticket'], ['Inbox (12) - Gmail', 'chrome', 'archive everything from the shop'],
  ['Report.docx - Word', 'winword', 'put the last paragraph first'], ['Report.docx - Word', 'winword', 'find the word deadline and replace it with due date'], ['Report.docx - Word', 'winword', 'save this as a PDF and close it'], ['Budget 2026.xlsx - Excel', 'excel', 'make the headers blue'], ['Budget 2026.xlsx - Excel', 'excel', 'how much did we spend in March'], ['Budget 2026.xlsx - Excel', 'excel', 'delete the empty rows'],
  ['Amazon.com : desk lamp', 'chrome', 'put the cheapest one in the basket'], ['BBC News', 'chrome', 'what does this article say'], ['Pictures', 'explorer', 'put all photos from May in one folder'], ['Pictures', 'explorer', 'copy these to the stick'],
].map(([title, exe, ask]) => ({ w: { title: exe === 'chrome' ? `${title} - Google Chrome` : title, exe }, ask, steps: [['wait 1', V], ['done It’s done.']] }));
/** A quarter of the sentences that others have written down, with what they had in front. */
function wide(n) {
  const said = require('./corpus/menial.json').said.map((line) => { const [, at, ask] = /^(?:\[([^\]]*)\]\s*)?([^]*)$/.exec(line); return { at: { chrome: 'page', excel: 'excel', files: 'files', notepad: 'notepad' }[at] || 'word', ask }; });
  const { here, question, model, either } = require('./corpus/natural.json');
  return [...said, ...[...here, ...question, ...model, ...either].map((ask, i) => ({ ask, at: ['page', 'word', 'desktop', 'gmail', 'files'][i % 5] }))].filter((_, i) => i % 4 === n - 1);
}
const DAY = [['open', 'click', 'question'], ['form', 'open', 'click', 'open'], ['document', 'click', 'news'], ['open', 'question', 'click', 'form'], ['repeated', 'open', 'click', 'question'], ['open', 'click', 'form', 'document', 'open', 'click', 'question', 'open']];
const ANSWER = 'There are two sides to it, and the short one is this: it depends on the light, and a little on the time of day.';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);

// --- one version, in a process of its own -----------------------------------------------------------
const BILL = (bills) => ({ requests: bills.filter((b) => !b.prewarm).length, ready: bills.filter((b) => b.prewarm).length, ...Object.fromEntries(['total', 'cached', 'written', 'fresh', 'out', 'pictures', 'usd'].map((k) => [k, sum(bills, (b) => b[k])])) });

async function day(version) {
  const { bob, JOBS, SMART } = require('./cost-bench'), b = await bob(version, { pace: SMART });
  for (const [n, sitting] of DAY.entries()) {
    if (n) await b.pause([0, 50, 90, 20, 150, 45][n]);
    for (const name of sitting) await b.ask(JOBS[name]);
  }
  b.end();
  return [{ ask: 'the day', ...BILL(b.server.bills), texts: [] }];
}

async function sentences(version, list) {
  const { bob, textTokens, SMART, ALL } = require('./cost-bench'), { DEFAULTS } = require(path.join(version.root, 'src/main/settings'));
  const { everyone } = require(path.join(version.root, 'test/all-parts'));
  let now = {}, stray = [];
  globalThis.fetch = async (url) => { stray.push(String(url.url || url).replace(/\?.*/, '')); throw new Error('no network here'); };
  const said = (body) => body.input.flatMap((i) => (i.role === 'assistant' ? [] : [...(Array.isArray(i.content) ? i.content : []), ...(Array.isArray(i.output) ? i.output : [])].filter((c) => c.text).map((c) => ({ role: i.role, text: c.text }))));
  const touched = () => (now.first ??= performance.now() - now.from);
  const b = await bob(version, {
    pace: SMART, defaults: { ...DEFAULTS, onboarded: true, onlineFree: false }, make: (t, o) => everyone(t, { budget: o.budget, real: true, bare: true }),
    reply: (_body, aside) => (aside ? [ANSWER] : now.steps?.shift() || ['done It’s done.']),
    onBody: (body, aside, prewarm) => {
      if (!prewarm) touched();
      for (const { role, text } of said(body)) if (role === 'developer') now.texts[aside ? 'opening of an answer' : 'opening instructions'] ??= textTokens(text);
      if (aside) now.asides++, (now.texts['question, with its surroundings'] ??= sum(said(body).filter((x) => x.role !== 'developer'), (x) => textTokens(x.text)));
      else if (!prewarm) now.texts['request and reports, all told'] = (now.texts['request and reports, all told'] || 0) + sum(said(body).filter((x) => x.role !== 'developer'), (x) => textTokens(x.text));
    },
  });
  const { r } = b, { agent, talk, ctx } = r, guides = agent.guidesFor.bind(agent), outline = agent.outlineFor?.bind(agent);
  agent.guidesFor = (...args) => {
    const texts = guides(...args);
    agent.guidesSent.forEach((key, i) => (now.texts[`· ${key}`] = textTokens(texts[i])));
    return texts;
  };
  if (outline) agent.outlineFor = (text) => { const o = outline(text); if (o.text) now.texts['· outline of the parts'] = textTokens(o.text); return o; };
  // As on a well filled PC. Nothing answers, so what goes from inside falls back to the screen.
  const { craft, office } = ctx.parts;
  if (office?.inside?.office) Object.assign(office.inside.office, { on: true, ask: async () => { throw Object.assign(new Error('not open'), { reason: 'closed' }); } });
  for (const k of craft?.craft?.there?.keys() || []) craft.craft.there.set(k, true);
  const { log } = r, push = log.push.bind(log);
  log.push = (...x) => (touched(), push(...x));
  talk.on('caption', (c) => c.kind !== 'clear' && touched());

  const rows = [];
  for (const job of list) {
    const before = b.server.bills.length, w = job.w || WINDOWS[job.at || 'page'];
    stray = [];
    now = { texts: {}, asides: 0, steps: job.steps?.map((s) => [...s]), from: 0 };
    r.input.windows = [w && { id: 1, ...w, front: true }, { id: 2, title: 'Photos', exe: 'photos' }, { id: 3, title: 'Spotify Premium', exe: 'spotify' }].filter(Boolean);
    r.uia.strip = [];
    log.length = 0;
    ALL.forEach(b.paint);
    if (talk.speculative()) agent.prepare();
    await sleep(12);
    now.from = performance.now();
    now.first = undefined;
    let over = false;
    Promise.resolve(talk.submit(job.ask, { spoken: true })).catch(() => {}).finally(() => (over = true));
    const long = Date.now(), busy = () => !agent.approval && (!over || agent.running || talk.busy > 0); // a question to the user is an end as well
    while (busy() && performance.now() - now.from < 4000) await sleep(4);
    await sleep(8);
    const bills = b.server.bills.slice(before);
    rows.push({ ask: job.ask, ...BILL(bills), asides: now.asides, begins: now.first, texts: Object.entries(now.texts), stray, hung: busy(), did: log.slice(0, 6), took: Date.now() - long });
    if (busy()) talk.stopEverything();
    await b.pause(12);
  }
  b.end();
  return rows;
}

async function child(root, part) {
  const { load } = require('./cost-bench'), version = load(root, 'x');
  const rows = part === 'day' ? await day(version) : await sentences(version, part === 'screen' ? SCREEN : part === 'elsewhere' ? ELSEWHERE : /^wide[1-4]$/.test(part) ? wide(Number(part[4])) : (part === 'others' ? OTHERS : part === 'say' ? SAY : [part]).map((ask) => ({ ask })));
  fs.writeSync(1, `\n@@${JSON.stringify(rows)}`);
}

// --- both, side by side ------------------------------------------------------------------------------
const run = (root, part) => new Promise((done, fail) => execFile(process.execPath, [__filename, '--one', root, part], { maxBuffer: 1 << 28, env: { ...process.env, BOB_API_BASE: 'http://127.0.0.1:9' } }, (e, out, err) => {
  const at = out.lastIndexOf('\n@@');
  if (at < 0) return fail(e || new Error(err || out));
  done(JSON.parse(out.slice(at + 3)));
}));

async function main() {
  const { cents, less, table, earlier } = require('./cost-bench');
  const args = process.argv.slice(2), at = args.indexOf('--before'), ref = at < 0 ? BEFORE : args.splice(at, 2)[1], all = args.includes('--texts');
  const wanted = args.filter((a) => !a.startsWith('--')), parts = wanted.length ? wanted : ['day', 'say', 'screen'];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-90-')), old = path.join(dir, 'before');
  try {
    earlier(ref, 'before', old);
    for (const part of parts) {
      const [was, is] = await Promise.all([run(old, part), run(ROOT, part)]);
      const line = (name, rows) => [name, rows.filter((r) => !r.requests && !r.hung).length, sum(rows, (r) => r.requests), ...['cached', 'written', 'fresh', 'out', 'pictures'].map((k) => sum(rows, (r) => r[k])), cents(sum(rows, (r) => r.usd))];
      const usd = [was, is].map((rows) => sum(rows, (r) => r.usd));
      table(`${part}: ${was.length} ${was.length === 1 ? 'row' : 'sentences'}, ${less(...usd)}`, ['', 'no model', 'requests', 'read from the cache', 'written to it', 'plain', 'out', 'of it pictures', 'cost'], [line('before', was), line('now', is)]);
      if (part === 'day') continue;
      const mid = (rows) => rows.map((r) => r.begins).filter(Number.isFinite).sort((a, b) => a - b), ms = (rows, q) => (mid(rows)[Math.floor(mid(rows).length * q)] || 0).toFixed(1);
      console.log(`\n  Begins, PC only: before ${ms(was, 0.5)} ms (one in ten over ${ms(was, 0.9)}), now ${ms(is, 0.5)} ms (${ms(is, 0.9)})`);
      const differ = was.map((a, i) => [a, is[i]]).filter(([a, b]) => all || a.requests !== b.requests || Math.abs(a.usd - b.usd) > 2e-6 || a.hung || b.hung || a.stray.length !== b.stray.length);
      table('Where they differ', ['', 'requests', '', 'cost', '', 'change'], differ.map(([a, b]) => [`${a.ask.slice(0, 66)}${b.hung ? ' (not over)' : ''}${b.stray.length > a.stray.length ? ` (${b.stray.length} to the web)` : ''}`, a.requests, b.requests, cents(a.usd), cents(b.usd), a.usd ? less(a.usd, b.usd) : '']));
      const texts = [];
      for (const [a, b] of differ) {
        const x = new Map(a.texts), y = new Map(b.texts);
        for (const k of new Set([...x.keys(), ...y.keys()])) if (all || x.get(k) !== y.get(k)) texts.push([a.ask.slice(0, 50), k, x.get(k) ?? '-', y.get(k) ?? '-']);
      }
      if (texts.length) table('Texts that go along, in tokens', ['', 'text', 'before', 'now'], texts);
      const total = new Map();
      for (const [i, rows] of [was, is].entries()) for (const r of rows) for (const [k, n] of r.texts) (total.get(k) || total.set(k, [0, 0, 0, 0]).get(k))[i] += n, total.get(k)[i + 2]++;
      table('All sentences together, by text', ['', 'before', 'times', 'now', 'times'], [...total].filter(([, n]) => n[0] !== n[1]).sort((a, b) => (b[1][1] - b[1][0]) - (a[1][1] - a[1][0])).map(([k, n]) => [k, n[0], n[2], n[1], n[3]]));
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const child_ = process.argv.indexOf('--one');
if (require.main === module) (child_ > 0 ? child(process.argv[child_ + 1], process.argv[child_ + 2]) : main()).then(() => process.exit(0), (e) => (console.error(e), process.exit(1)));
module.exports = { SAY, OTHERS, SCREEN, ELSEWHERE };
