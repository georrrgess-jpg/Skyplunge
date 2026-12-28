'use strict';
// Small tasks that somebody asks for again and again, each four times: how often does the model have to help, and how
// long does it take until something happens? The real session and agent run on the pretend computer of ./rig, on which
// a picture of the screen takes as long as on a real one. The replies of the model are written by hand, the way it is
// told to write them: that a real one does so each time is taken for granted, not measured.
//
//   node test/ways-bench.js [--each]
const { rig, sleep } = require('./rig');

const BETWEEN_MS = 1700; // nobody asks for the next thing sooner
const PICTURE_MS = 70, READ_MS = 40; // about what a laptop takes for a picture, and for the names in a window
const chrome = (title) => ({ title: `${title} - Google Chrome`, exe: 'chrome' });
// [what is asked, the window in front before, the reply of the model, the title after it]
const TASKS = [
  ['go to the notifications of github', chrome('News'), 'open github.com\npress Notifications\n', 'Notifications - GitHub - Google Chrome'],
  ['open my drive and show the starred files', chrome('News'), 'open drive.google.com\npress Starred\n', 'Starred - Google Drive - Google Chrome'],
  ['zoom the page to 100 percent', { title: 'Budget.xlsx - Excel', exe: 'excel' }, 'press View\npress 100%\n', 'Budget.xlsx - Excel'],
  ['freeze the top row', { title: 'Budget.xlsx - Excel', exe: 'excel' }, 'press View\npress Freeze Panes\npress Freeze Top Row\n', 'Budget.xlsx - Excel'],
  ['switch to print layout', { title: 'Letter.docx - Word', exe: 'winword' }, 'press View\npress Print Layout\n', 'Letter.docx - Word'],
  ['set the margins to narrow', { title: 'Letter.docx - Word', exe: 'winword' }, 'press Layout\npress Margins\npress Narrow\n', 'Letter.docx - Word'],
  ['make the page landscape', { title: 'Letter.docx - Word', exe: 'winword' }, 'press Layout\npress Orientation\npress Landscape\n', 'Letter.docx - Word'],
  ['set the playback speed to 1.5 in youtube', chrome('A film - YouTube'), 'press Settings\npress Playback speed\npress 1.5\n', 'A film - YouTube - Google Chrome'],
  ['show the files as large icons', { title: 'Documents', exe: 'explorer' }, 'press View\npress Large icons\n', 'Documents'],
  ['sort the files by date modified', { title: 'Documents', exe: 'explorer' }, 'press Sort\npress Date modified\n', 'Documents'],
  ['use the dark theme in the settings of slack', { title: 'general - Slack', exe: 'slack' }, 'key ctrl+comma\npress Appearance\npress Dark\n', 'general - Slack'],
  ['open notion and search for groceries', chrome('News'), 'press Search\ntype groceries\nkey enter\n', 'groceries - Notion - Google Chrome'],
  ['open outlook and search for the travel plans', { title: 'Notes', exe: 'notepad' }, 'press Search\ntype travel plans\nkey enter\n', 'travel plans - Outlook'],
  ['open notepad and type shopping', chrome('News'), 'type shopping\n', 'shopping - Notepad'],
  ['open the subscriptions on youtube', chrome('News'), 'open youtube.com\npress Subscriptions\n', 'Subscriptions - YouTube - Google Chrome'],
  ['show my orders on amazon', chrome('News'), 'open amazon.com\npress Orders\n', 'Orders - Amazon - Google Chrome'],
  // (Notion, Outlook and Notepad he opens himself, and tells the model so.) These change something, so they have to go well twice.
  ['start a new spreadsheet in google sheets', chrome('News'), 'open sheets.google.com\npress New spreadsheet\n', 'New spreadsheet - Google Sheets - Google Chrome'],
  ['turn on the ruler in word', { title: 'Letter.docx - Word', exe: 'winword' }, 'press View\npress Ruler\n', 'Letter.docx - Word'],
  ['accept all the changes in word', { title: 'Letter.docx - Word', exe: 'winword' }, 'press Review\npress Accept all\n', 'Letter.docx - Word'],
  ['mark all the messages in gmail as read', chrome('Inbox - Gmail'), 'press More\npress Mark all as read\n', 'Inbox - Gmail - Google Chrome'],
  // Something else each time, so the model looks every time.
  ['open the latest file on my drive', chrome('News'), 'open drive.google.com\npress Recent\n', 'Recent - Google Drive - Google Chrome'],
  ['open my drive and pick a good photo', chrome('News'), 'open drive.google.com\npress Photos\n', 'Photos - Google Drive - Google Chrome'],
];

async function one([ask, from, reply, title], times) {
  const kept = [], b = rig({ after: (f) => kept.push(f) }), steps = reply.trim().split('\n').length, rows = [];
  await b.talk.start();
  b.apps.find = (name) => (/^(?:notepad|chrome)$/i.test(name) ? { name } : null);
  const { grab } = b.screen, outline = b.uia.outline;
  b.screen.grab = async (...a) => (await sleep(PICTURE_MS), grab(...a));
  if (outline) b.uia.outline = async (...a) => (await sleep(READ_MS), outline(...a));
  b.uia.buttons = Object.fromEntries([...reply.matchAll(/^press (.+)$/gm)].map(([, name], i) => [name, { x: 50 + i * 20, y: 60 }]));
  b.uia.words = '';
  let acts = 0, first = 0, shown = 0;
  const { push } = b.log;
  const window = (w) => { b.input.windows = [{ id: 1, front: true, ...w }]; b.input.title = w.title; };
  b.log.push = (...a) => {
    acts++;
    first ||= Date.now();
    b.views.splice(0, 9, String.fromCharCode(40 + (++shown % 7) * 12));
    if (acts >= steps) setTimeout(() => window({ exe: /Chrome$/.test(title) ? 'chrome' : from.exe, title }), 2);
    return push.apply(b.log, a);
  };
  for (let i = 0; i < times; i++) {
    window(from);
    const asked = b.requests.length;
    b.script.splice(0, 9, { text: `${reply}done Here you go.\n` });
    acts = first = 0;
    const at = Date.now();
    await b.talk.submit(ask);
    await sleep(5);
    await b.idle();
    await sleep(BETWEEN_MS);
    rows.push({ calls: b.requests.length - asked, ms: first ? first - at : null, said: b.captions.at(-1) });
  }
  for (const f of kept) await f();
  return { ask, rows };
}

async function main(times = 4) {
  const all = [], at = [0, 1, 2, 3, 4, 5]; // six side by side, since most of it is waiting
  await Promise.all(at.map(async (n) => {
    for (let i = n; i < TASKS.length; i += at.length) all[i] = await one(TASKS[i], times);
  }));
  return all;
}

if (require.main === module) main().then((all) => {
  if (process.argv.includes('--each')) for (const { ask, rows } of all) console.log(`${rows.map((r) => (r.calls ? `${r.calls} call${r.calls > 1 ? 's' : ''}` : `${r.ms} ms`).padStart(8)).join(' ')}  ${ask}`);
  for (let i = 0; i < 4; i++) {
    const free = all.filter((x) => !x.rows[i].calls), ms = free.map((x) => x.rows[i].ms).filter((n) => n !== null).sort((a, b) => a - b);
    console.log(`Time ${i + 1}: ${all.reduce((n, x) => n + x.rows[i].calls, 0)} calls for ${all.length} tasks, ${free.length} without the model${ms.length ? `, begun after ${ms[ms.length >> 1]} ms (at most ${ms.at(-1)})` : ''}`);
  }
  process.exit(0);
}, (e) => (console.error(e), process.exit(1)));

module.exports = { main, TASKS };
