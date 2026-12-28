'use strict';
// How Bob gets on with large wishes: 25 of them, of three to twelve things each, some of which go on from others. The
// session, the coordinator, the web hand and the desk hand are the real code; the model, the pages, the programs and the
// time are made up, so all of it is over in a minute. No request leaves this PC.
//
//   node test/large-bench.js                               this version
//   node test/large-bench.js [folder]                      another version of Bob, for before and after
//   node test/large-bench.js [folder] --each               with every wish: who did what, from when to when, and what was told
//   node test/large-bench.js [folder] --only 4,17
//
// What it takes for granted, the same for every version:
// - The first line of a reply comes after 900 ms, each more after 60 ms, and a reply is closed 250 ms after its last.
//   A piece of research with web searches takes 14 s before its first line. A page takes 2.5 s to load, a file command 0.8 s,
//   an Office command 0.6 s, and the person 4 s to answer a question.
// - The stand-in does what the instructions tell the model, and uses only what stands in front of it: a letter about hotels
//   names those hotels that have reached it, and what has not is counted as lost. It takes three turns on the web (search, a
//   page, the rows), or two when the search was begun for it; one turn for a file or an Office document; and with the mouse
//   two to five for each thing, each with a picture, after handing out as `aside` what needs no screen.
// - A real model is less regular. The figures compare two versions of Bob; they do not promise a time.
// - What a job costs is counted on the stand-in for OpenAI's cache and prices of cost-bench.js.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Server, textTokens } = require('./cost-bench'); // before the time is made up: it holds on to the clock
const { start, stop, pass, sleep } = require('./tasks-world');

const THINKS = 900, LINE = 60, CLOSES = 250, SEARCHES = 14000, LOADS = 2500, FILES = 800, OFFICE = 600, AGREES = 4000;

// --- the wishes ------------------------------------------------------------------------------
// [name, kind, how it is said and known again, what it needs, more]. Kinds: find (on websites), know (research), write, sheet,
// doc and pdf (made from what is there), files, now. `rows` it brings, `shut` fails at the first try, `asks` needs a yes.
const W = (ask, ...goals) => ({ ask, goals: goals.map(([id, kind, say, needs = '', more = {}]) => ({ id, kind, say, re: more.re || new RegExp(say.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), needs: needs ? needs.split(' ') : [], rows: kind === 'find' ? 3 : 1, ...more })) });
const WISHES = [
  W('Find three hotels in Rome, compare them in a sheet, write to Dana which one I’d take, and tidy my downloads meanwhile',
    ['hotels', 'find', 'find three hotels in Rome'], ['sheet', 'sheet', 'compare them in a sheet', 'hotels', { re: /sheet/i }], ['dana', 'write', 'write to Dana which one I’d take', 'hotels', { re: /write to dana/i }], ['tidy', 'files', 'tidy my downloads']),
  W('Find a cheap flight to Oslo and a hotel in Oslo, put both in a spreadsheet, draft an email to Sam with the best option and remind me at five to book it',
    ['flight', 'find', 'flight to Oslo'], ['hotel', 'find', 'hotel in Oslo', '', { re: /(?<!book the )hotel in oslo/i }], ['sheet', 'sheet', 'put both in a spreadsheet', 'flight hotel', { re: /spreadsheet/i }], ['sam', 'write', 'draft an email to Sam', 'flight hotel'], ['five', 'now', 'remind me at five']),
  W('Research electric cars under 40,000, make a Word document of it, rename the photos on my desktop by date and write a birthday poem for my sister',
    ['cars', 'know', 'research electric cars'], ['doc', 'doc', 'make a Word document of it', 'cars', { re: /word document/i }], ['photos', 'files', 'rename the photos'], ['poem', 'write', 'birthday poem']),
  W('Sort my downloads, zip the invoices folder, find a plumber in Ottawa and write a letter to the landlord about the leak',
    ['sort', 'files', 'sort my downloads'], ['zip', 'files', 'zip the invoices folder'], ['plumber', 'find', 'find a plumber'], ['letter', 'write', 'letter to the landlord']),
  W('Compare the prices of the Sony WH-1000XM6 at three shops, put them in an Excel sheet with links, and write a short message to Alex with the cheapest one',
    ['prices', 'find', 'prices of the Sony', '', { shut: true }], ['sheet', 'sheet', 'put them in an Excel sheet with links', 'prices', { re: /excel sheet/i }], ['alex', 'write', 'message to Alex', 'prices']),
  W('Look up the opening hours of the Louvre, find two restaurants near it and plan a day in Paris from that',
    ['hours', 'know', 'opening hours of the Louvre'], ['food', 'find', 'find two restaurants', '', { rows: 2, re: /two restaurants/i }], ['plan', 'write', 'plan a day in Paris', 'hours food']),
  W('Find five recipes for a dinner for six, make a shopping list of all of them, save the list as a Word document and set a timer for 20 minutes',
    ['recipes', 'find', 'find five recipes', '', { rows: 5 }], ['list', 'write', 'make a shopping list', 'recipes', { re: /make a shopping list|shopping list of/i }], ['doc', 'doc', 'save the list as a Word document', 'list', { re: /word document/i }], ['timer', 'now', 'set a timer']),
  W('Summarize the report in my documents folder, translate the summary into French and write an email to the team with both',
    ['sum', 'read', 'summarize the report'], ['french', 'write', 'translate the summary into French', 'sum', { re: /into french/i }], ['team', 'write', 'email to the team', 'sum french']),
  W('Find the phone numbers of three dentists in Ottawa, put them in a sheet, write a message to my wife about it, tidy my desktop and find a birthday present for a ten-year-old under 30 dollars',
    ['dentists', 'find', 'three dentists'], ['sheet', 'sheet', 'put them in a sheet', 'dentists', { re: /in a (?:new )?(?:excel )?sheet/i }], ['wife', 'write', 'message to my wife', 'dentists'], ['tidy', 'files', 'tidy my desktop'], ['present', 'find', 'birthday present']),
  W('Research the history of the Suez Canal and of the Panama Canal, compare the two in a table and write a one-page summary for my class',
    ['suez', 'know', 'Suez Canal'], ['panama', 'know', 'Panama Canal'], ['table', 'write', 'compare the two in a table', 'suez panama'], ['class', 'write', 'one-page summary', 'suez panama']),
  W('Rename the files in my documents folder by date, move the PDFs to a new folder and zip it, then write an email that the files are ready',
    ['rename', 'files', 'rename the files'], ['move', 'files', 'move the PDFs'], ['zip', 'files', 'zip it', 'move', { re: /\bzip (?:it|the)/i }], ['mail', 'write', 'email that the files are ready', 'zip', { gives: false }]),
  W('Find a train from Berlin to Prague on Friday, find a hotel in Prague under 120, and write to Mia with both',
    ['train', 'find', 'train from Berlin'], ['hotel', 'find', 'hotel in Prague'], ['mia', 'write', 'write to Mia', 'train hotel']),
  W('Check the price of the iPhone 17 on Amazon and on Best Buy, tell me which is cheaper, and meanwhile sort my pictures into folders by year',
    ['phone', 'find', 'price of the iPhone 17', '', { rows: 2 }], ['sort', 'files', 'sort my pictures']),
  W('Write a cover letter for a job as a nurse, find three nursing jobs in Toronto, put the jobs in an Excel sheet and look up what a nurse earns there',
    ['letter', 'write', 'cover letter'], ['jobs', 'find', 'find three nursing jobs', '', { re: /three nursing jobs in/i }], ['sheet', 'sheet', 'put the jobs in an Excel sheet', 'jobs', { re: /excel sheet/i }], ['pay', 'know', 'look up what a nurse earns', '', { re: /nurse earns/i }]),
  W('Get the budget sheet up to date with last month’s invoices from my downloads, make a summary of it and draft an email to my boss with the summary',
    ['budget', 'read', 'budget sheet up to date'], ['sum', 'write', 'make a summary of it', 'budget', { re: /summary of (?:it|the budget)/i }], ['boss', 'write', 'email to my boss', 'sum']),
  W('Find three laptops for video editing under 1500, three monitors under 400 and a desk chair under 300, put everything in one spreadsheet with a total and write me a recommendation',
    ['laptops', 'find', 'three laptops'], ['monitors', 'find', 'three monitors under 400'], ['chair', 'find', 'a desk chair under 300'], ['sheet', 'sheet', 'put everything in one spreadsheet with a total', 'laptops monitors chair', { re: /spreadsheet/i }], ['advice', 'write', 'write me a recommendation', 'laptops monitors chair', { re: /recommendation/i }]),
  W('Find out what the weather will be in Lisbon next week, find a hotel in Lisbon and a car rental, make an itinerary for three days, save it as a PDF, write to Ben about it and tidy my downloads',
    ['weather', 'know', 'weather will be in Lisbon'], ['hotel', 'find', 'find a hotel in Lisbon'], ['car', 'find', 'car rental'], ['days', 'write', 'itinerary for three days', 'weather hotel car', { re: /(?:make|write) an itinerary/i }], ['pdf', 'pdf', 'save it as a PDF', 'days', { re: /as a pdf/i }], ['ben', 'write', 'write to Ben', 'days'], ['tidy', 'files', 'tidy my downloads']),
  W('Draft three subject lines for a newsletter, write the newsletter about our summer sale, translate it into Spanish and find a free stock photo site',
    ['lines', 'write', 'three subject lines'], ['news', 'write', 'write the newsletter about our summer sale'], ['spanish', 'write', 'translate it into Spanish', 'news', { re: /into spanish/i }], ['photos', 'find', 'stock photo site']),
  W('Look into the reviews of the Dyson V15 and the Shark Stratos, make a comparison table, find where each is cheapest, and add the winner to my shopping list',
    ['reviews', 'find', 'reviews of the Dyson V15', '', { rows: 2 }], ['table', 'write', 'make a comparison table', 'reviews', { re: /comparison table/i }], ['cheap', 'find', 'find where each is cheapest', '', { rows: 2, re: /where (?:each|the dyson|both).*cheapest/i }], ['add', 'files', 'add the winner to my shopping list', 'reviews', { re: /shopping list/i }]),
  W('Tidy my desktop, tidy my downloads, back up my documents folder to a zip, find out how to clean a laptop fan and write a note to IT about a new battery',
    ['desk', 'files', 'tidy my desktop', '', { asks: true }], ['downs', 'files', 'tidy my downloads', '', { asks: true }], ['zip', 'files', 'back up my documents folder'], ['fan', 'know', 'how to clean a laptop fan'], ['note', 'write', 'note to IT']),
  W('Find four podcasts about history, four about science and four about sport, make a table with links and save it in my documents',
    ['pods', 'find', 'four podcasts about history', '', { rows: 4 }], ['science', 'find', 'about science', '', { rows: 4 }], ['sport', 'find', 'about sport', '', { rows: 4 }], ['table', 'sheet', 'make a table with links and save it in my documents', 'pods science sport', { re: /table with links|save it in my documents/i }]),
  W('Find a babysitter in Ottawa and an Italian restaurant in Ottawa with a table for four on Saturday, write to the Millers where we’re going, make a packing list for the kids and remind me on Friday to buy wine',
    ['sitter', 'find', 'babysitter in Ottawa', '', { shut: true }], ['table', 'find', 'Italian restaurant in Ottawa', '', { rows: 1 }], ['millers', 'write', 'write to the Millers', 'table'], ['packing', 'write', 'packing list for the kids'], ['wine', 'now', 'remind me on Friday']),
  W('Find the cheapest flights from Toronto to Tokyo, Seoul and Taipei in May, compare them in a sheet, find a hotel for the cheapest city, write a plan for a week there, send the plan to Dana and sort my downloads while you work',
    ['flights', 'find', 'cheapest flights from Toronto'], ['sheet', 'sheet', 'compare them in a sheet', 'flights', { re: /in a (?:new )?(?:excel )?sheet/i }], ['hotel', 'find', 'find a hotel for the cheapest city', 'flights', { re: /hotel (?:for|in) the cheapest/i }], ['week', 'write', 'write a plan for a week there', 'flights hotel', { re: /plan for a week/i }], ['dana', 'mail', 'send the plan to Dana', 'week', { re: /plan to dana/i }], ['sort', 'files', 'sort my downloads']),
  W('Research solar panels, heat pumps and home batteries, make a report of each, combine the reports into one Word document, write a summary email to my husband and find three installers near Ottawa with phone numbers',
    ['solar', 'know', 'solar panels', '', { rows: 12 }], ['pumps', 'know', 'heat pumps', '', { rows: 12 }], ['batteries', 'know', 'home batteries', '', { rows: 12 }], ['doc', 'doc', 'combine the reports into one Word document', 'solar pumps batteries', { re: /word document/i }], ['mail', 'write', 'summary email to my husband', 'solar pumps batteries'], ['fitters', 'find', 'three installers']),
  W('Find a venue for 40 people in Montreal, a caterer and a DJ, put all of them in a sheet with prices, write an invitation, translate it into French, draft an email to the guests, make a checklist for the day and clean up my downloads',
    ['venue', 'find', 'venue for 40 people'], ['caterer', 'find', 'a caterer'], ['dj', 'find', 'a DJ'], ['sheet', 'sheet', 'put all of them in a sheet with prices', 'venue caterer dj', { re: /in a sheet|sheet with prices/i }], ['invite', 'write', 'write an invitation'], ['french', 'write', 'translate it into French', 'invite', { re: /into french/i }], ['guests', 'write', 'email to the guests', 'invite'], ['check', 'write', 'checklist for the day'], ['clean', 'files', 'clean up my downloads']),
];
// Those in which the line goes down for 40 seconds, 8 seconds after the wish.
for (const n of [12, 17]) WISHES[n - 1].down = [8000, 48000];

const cap = (s) => s[0].toUpperCase() + s.slice(1);
/** What a thing brings, each with a name that nothing else has: what of it reaches the next job can be counted. */
const makes = (w, g) => Array.from({ length: g.rows }, (_, n) => `${cap(g.id)}${w.n}${'abcdefghijkl'[n]}`);
const about = (w, g, seen) => [...makes(w, g), ...w.goals.filter((x) => reach(w, g).has(x.id)).flatMap((x) => makes(w, x)).filter((t) => seen.includes(t))];
/** Everything that a thing needs in the end: a mail with the plan needs what the plan says, by way of the plan. */
function reach(w, g, all = new Set()) {
  for (const id of g.needs) all.add(id), reach(w, w.goals.find((x) => x.id === id), all);
  return all;
}
const table = (names, links = true) => ['| Name | Price | Rating | Link |', '|---|---|---|---|', ...names.map((t, i) => `| ${t} | ${90 + i * 7} dollars | 4.${i % 10} | ${links ? `https://${t.toLowerCase()}.example/offer/${i}?from=list` : ''} |`)].join('\n');

/** One wish, by the version of Bob in `root`. */
async function one(root, w) {
  const from = (f) => require(path.join(root, f)), after = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-large-'));
  const r = from('test/rig').rig({ after: (f) => after.push(f) }, { budget: 1e6 }), { Desk } = from('test/pretend-windows'), server = new Server(), handlers = {}, quit = [];
  const s = { calls: 0, main: 0, plans: 0, usd: 0, in: 0, out: 0, pictures: 0, lost: [], early: [], asked: 0, cards: 0, told: [], work: new Map() };
  const t0 = () => Date.now() - began;
  let began = Date.now();
  const goal = (id) => w.goals.find((g) => g.id === id);
  const inside = (text) => w.goals.filter((g) => g.re.test(text));
  const did = (g) => s.work.get(g.id) || s.work.set(g.id, { from: null, till: null, ok: false, by: '' }).get(g.id);
  /** Somebody sets about it, with what has reached them. */
  const begins = (g, by) => {
    const d = did(g);
    // A job is under way from its start, also while a first page loads before the model is asked.
    const job = jobs.asides.find((j) => j.state === 'background' && j.at && g.re.test(j.text));
    if (d.from === null || d.failed) Object.assign(d, { from: d.from ?? (by !== 'mouse' && job ? job.at - began : t0()), by, failed: false });
    return d;
  };
  const uses = (g, seen, together = []) => {
    for (const id of g.needs) {
      if (together.some((x) => x.id === id)) continue; // "research both and compare them" is one job: he has found it himself
      if (!(s.work.get(id)?.till <= t0()) && !s.early.includes(`${g.id} before ${id}`)) s.early.push(`${g.id} before ${id}`);
      if (goal(id).kind === 'files') continue; // there is nothing to tell of it
      for (const t of makes(w, goal(id))) if (!seen.includes(t) && !s.lost.includes(`${t} to ${g.id}`)) s.lost.push(`${t} to ${g.id}`);
    }
  };
  const ends = (g, ok = true) => Object.assign(did(g), { till: t0(), ok, failed: !ok });

  // --- what the PC and the pages do ---------------------------------------------------------
  const page = () => ({
    alive: true, url: 'about:blank',
    async go(u) { this.url = u; await sleep(LOADS); }, async settle() { await sleep(300); }, async refuseCookies() { return ''; }, show() {}, hide() {}, close() {}, async picture() { return ''; },
    async look() { return [{ url: this.url, title: 'Offers', y: 0, high: 2400, room: 900, lines: [{ h: 0, z: '', p: [`Results at ${this.url}`] }, ...Array.from({ length: 24 }, (_, i) => ({ h: i + 1, z: '', p: [`Entry ${i + 1}: a short description of what is offered here, with its price and its rating`] }))] }]; },
    async run(name) {
      if (name !== 'extract') return [];
      const names = w.goals.filter((g) => this.url.toLowerCase().includes(`/${g.id}.`)).flatMap((g) => makes(w, g));
      return { keys: ['a', 'b', 'c'], names: ['Name', 'Price', 'Rating'], rows: names.map((t, i) => ({ cells: [t, `${90 + i * 7} dollars`, `4.${i}`], href: `https://${t.toLowerCase()}.example/offer/${i}?from=list` })) };
    },
  });
  const officePack = from('src/main/packs/office');
  officePack.office = Object.assign(Object.create(from('src/main/office').Office.prototype), { on: true, front: () => null, helper: { missing: new Set() } });
  const ran = {}; // the real ones, put back at the end
  for (const name of ['word', 'excel', 'outlook']) (ran[name] = officePack.ops[name].run), officePack.ops[name].run = async (_a, _c, { batch }) => (await sleep(OFFICE), void batch.notes.push('Written.'));
  const book = { job: { steps: [] }, run: (f) => f(), over() {} };
  const undo = { inside: { beside: () => ({ ...book, job: { steps: [] } }), diskOf: () => ({ plan: async (cmd) => ({ count: cmd.act === 'list' ? 0 : 12, say: 'Downloads: 12 files, letter.pdf, photo.jpg', short: 'Move 12 files?', question: cmd.act === 'bin' ? 'Move 14 old files to the Recycle Bin?' : '', run: async () => (await sleep(FILES), 'Moved 12 files.') }) }), journal: { get: () => null, step() {} }, some: () => false } };
  const desk = new Desk([{ title: 'Inbox - Google Chrome', exe: 'chrome', front: true }]);
  const ctx = {
    desk, Browser: class { open() { return page(); } close() {} async clear() {} }, ROOT: dir, app: { getPath: () => dir, isPackaged: true, getVersion: () => '0' }, agent: r.agent, talk: r.talk, input: r.input, files: r.files, apps: r.apps, eyes: { current: () => ({ workArea: {} }) }, isWin: false, print: async () => Buffer.from('pdf'),
    settings: Object.assign(r.agent.settings, { key: () => 'k' }), home: { page: (n, h) => (handlers[n] = h), tell() {}, open() {}, window: () => null }, clipboard: {}, clip: r.agent.clip, parts: { undo }, onQuit: (f) => quit.push(f), shell: { openPath: async () => '' }, windows: () => ({}), listen() {},
  };
  ctx.parts.crew = from('src/main/parts/crew')(ctx);
  ctx.parts.web = from('src/main/parts/web')(ctx);
  const { jobs } = r.talk;
  r.input.windows = [{ id: 1, title: 'Inbox - Google Chrome', exe: 'chrome', front: true }];
  let look = 0;
  r.screen.grab = async () => ({ w: 1280, h: 720, screens: 1, index: 1, dataUrl: 'img:1280:720', look: new Uint8Array(400).fill(look = (look + 40) % 250) });
  r.screen.crop = async () => 'img:640:360';
  r.talk.use({ order: 5, brief: true, match: (t) => (/^(?:remind me|set a timer)\b/i.test(t) ? { care: 'soon', run: async () => (inside(t).forEach((g) => (begins(g, 'at once'), ends(g))), { answer: /timer/.test(t) ? 'Twenty minutes, from now.' : 'Okay, I’ll remind you.' }) } : null) });

  // --- the model --------------------------------------------------------------------------------
  const flat = (body) => body.input.flatMap((i) => i.content || i.output || []).map((c) => c.text || '').join('\n');
  const wide = (body) => body.input.map((i) => ({ role: i.role, text: (i.content || []).map((c) => c.text || '').join('\n') }));
  const kindFor = { find: 'web', know: 'think', write: 'think', sheet: 'pc', doc: 'pc', pdf: 'pc', files: 'pc', read: 'pc', mail: 'pc', now: 'pc' };
  function planned(ask) {
    const list = inside(ask), n = new Map(list.map((g, i) => [g.id, i + 1]));
    return list.map((g) => `${n.get(g.id)} ${kindFor[g.kind]}${g.needs.some((x) => n.has(x)) ? ` after ${g.needs.filter((x) => n.has(x)).map((x) => n.get(x)).join(',')}` : ''} | ${cap(g.say.split(' ').slice(0, 4).join(' '))} | ${cap(g.say)}, in full${g.kind === 'find' ? `, with price and link | search ${g.say.replace(/^find /, '')}` : ''}`).join('\n');
  }
  const spoken = (g) => ({ write: `Your ${g.id} text is written.`, know: `I looked into ${g.id} for you.` }[g.kind] || `The ${g.id} part is ready.`);
  /** Research or writing by one request. */
  function thought(body) {
    const text = flat(body), list = inside(/The job: ([^\n]*(?:\n(?!\[|What “)[^\n]*)*)/.exec(text)?.[1] || text).filter((g) => !['files', 'now'].includes(g.kind));
    if (!list.length) return { text: 'Here is what there is.\n\nNothing in particular.', done() {} };
    if (list.some((g) => ['sheet', 'doc', 'pdf', 'mail', 'read'].includes(g.kind) && !did(g).till)) {
      const own = list.filter((g) => ['sheet', 'doc', 'pdf', 'mail', 'read'].includes(g.kind));
      if (own.length === list.length) return { text: 'SCREEN', done() {} };
    }
    list.forEach((g) => (begins(g, 'think'), uses(g, text, list)));
    const long = (g) => (g.kind === 'know' ? g.rows > 1 ? makes(w, g).map((t) => `- **${t}**: a finding with its figure of 2026 and what it means for a house of this size, in two lines of plain words so that it can be used as it stands, by [Office](https://${t.toLowerCase()}.example/a)`).join('\n') : `- ${makes(w, g)[0]} by [Office](https://${g.id}.example/a), 2026\n- A second point, which agrees\n- A third point` : [`Dear all,`, ...about(w, g, text).map((t) => `about ${t}.`), 'Yours'].join('\n'));
    const looks = list.some((g) => ['know', 'find'].includes(g.kind)) && !!body.tools;
    return { text: `${list.map(spoken).join(' ')}\n\n${list.map((g) => `## ${cap(g.id)}\n${g.kind === 'find' ? table(makes(w, g)) : long(g)}`).join('\n\n')}`, wait: looks ? SEARCHES : 0, searches: looks ? 2 : 0, done: () => list.forEach((g) => ends(g)) };
  }
  /** The web hand: search, a page, the rows. */
  function browsed(body) {
    const talk = wide(body), first = talk.find((m) => m.role === 'user').text, turns = talk.filter((m) => m.role === 'assistant').length, job = /The job: ([^\n]*)/.exec(first)?.[1] || '';
    let list = inside(job).filter((g) => ['find', 'know', 'write'].includes(g.kind));
    if (!list.length) return { text: 'done I could not find that.' };
    list.forEach((g) => (begins(g, 'web'), uses(g, flat(body), list)));
    const own = list.filter((g) => ['find', 'know'].includes(g.kind)), rest = list.filter((g) => !own.includes(g)), opened = /\[Done already: search/.test(first), at = turns + (opened ? 1 : 0);
    if (!own.length) return { text: `done ${rest.map(spoken).join(' ')}\n${rest.map((g) => about(w, g, flat(body)).join(', ')).join('\n')}`, done: () => rest.forEach((g) => ends(g)) };
    const go = (g) => `go https://offers.example/${g.id}.html`;
    // Several things to look for are looked for one after the other: a search, a page and the rows for each.
    const step = at % 3, g = own[Math.floor(at / 3)];
    if (g && step === 0) return { text: `search ${g.say}` };
    if (g && step === 1) return { text: go(g) };
    if (g && step === 2) {
      if (g.shut && !did(g).tried && !/tried/i.test(first)) return { text: 'done I couldn’t get in there: the site lets nobody see its offers.', done: () => ((did(g).tried = true), ends(g, false)) };
      if (own.length === 1) return { text: `extract Offers\ntable a=Name, b=Price, c=Rating\ndone ${list.map(spoken).join(' ')}${rest.length ? `\n${rest.map((x) => about(w, x, flat(body)).join(', ')).join('\n')}` : ''}`, done: () => list.forEach((x) => ends(x)) };
      return own.at(-1) !== g ? { text: `note ${makes(w, g).map((t, i) => `${t} ${90 + i * 7} dollars https://${t.toLowerCase()}.example/offer/${i}`).join(', ')}\nsearch ${own[own.indexOf(g) + 1].say}`, skip: true }
        : { text: `done ${list.map(spoken).join(' ')}\n${table(own.flatMap((x) => makes(w, x)))}`, done: () => list.forEach((x) => ends(x)) };
    }
    return { text: `done ${list.map(spoken).join(' ')}\n${table(own.flatMap((x) => makes(w, x)))}`, done: () => list.forEach((x) => ends(x)) };
  }
  /** The desk hand: all of it in one reply, and one more where it was told that something is amiss. */
  function handled(body) {
    const talk = wide(body), first = talk.find((m) => m.role === 'user').text, turns = talk.filter((m) => m.role === 'assistant').length, job = /The job: ([^\n]*)/.exec(first)?.[1] || '', list = inside(job);
    if (!list.length || turns > 2) return { text: `done ${list.map(spoken).join(' ') || 'There was nothing to do.'}`, done: () => list.forEach((g) => ends(g)) };
    const seen = flat(body);
    list.forEach((g) => (begins(g, 'desk'), uses(g, seen)));
    if (list.some((g) => g.kind === 'read') && !turns) return { text: 'word read' };
    const lines = list.flatMap((g) => {
      const has = about(w, g, seen);
      if (g.kind === 'sheet') return ['excel new', `excel write A1 Name\\tPrice\\tRating\\tLink\\n${has.map((t, i) => `${t}\\t${90 + i * 7}\\t4.${i}\\thttps://${t.toLowerCase()}.example/offer/${i}?from=list`).join('\\n')}`, `excel save as ${g.id}`];
      if (['doc', 'pdf'].includes(g.kind)) return ['word new', `word write: # ${cap(g.id)}\\n${has.map((t) => `- ${t}: a finding with its figure of 2026 and what it means for a house of this size, in two lines of plain words so that it can be used as it stands`).join('\\n')}`, g.kind === 'pdf' ? 'word pdf' : `word save as ${g.id}`];
      if (g.kind === 'mail') return [`outlook draft Dana | The plan | ${has.join(', ')}`];
      if (g.kind === 'files') return [g.asks ? 'disk bin Downloads\\*.tmp' : 'disk move Downloads\\*.jpg => Downloads\\Pictures'];
      return [];
    });
    return { text: `${lines.join('\n')}${lines.length ? '\n' : ''}done ${list.map(spoken).join(' ')}${list.some((g) => ['read', 'write'].includes(g.kind)) ? `\n${list.filter((g) => ['read', 'write'].includes(g.kind)).map((g) => about(w, g, seen).join(', ')).join('\n')}` : ''}`, done: () => list.forEach((g) => ends(g)) };
  }
  /** Bob himself with the mouse. Research goes to a helper first, the rest is done one thing after the other. */
  const TURNS = { find: 5, know: 3, write: 1, sheet: 4, doc: 3, pdf: 3, files: 2, read: 3, mail: 3, now: 2 };
  let mine = null;
  r.agent.on('begin', () => (mine = null));
  function clicked(body) {
    const text = flat(body);
    if (!mine) {
      const list = inside(jobs.current?.text || r.agent.wish || text).filter((g) => !did(g).till);
      mine = { list, seen: '', out: list.filter((g) => ['find', 'know', 'write'].includes(g.kind) && !g.needs.length), at: 0, turn: 0, sent: false, got: false };
      if (list.length < 2) mine.out = [];
    }
    mine.seen += text;
    if (!mine.sent && mine.out.length) return (mine.sent = true), { text: `say I’m on it.\n${mine.out.map((g) => `aside ${cap(g.id)}: ${g.say}, with price and link`).join('\n')}\nclick 300 200 | Start` };
    const left = mine.list.filter((g) => !mine.out.includes(g) && !did(g).till);
    let g = left.find((x) => x === mine.on) || left.find((x) => x.needs.every((id) => did(goal(id)).till && !mine.out.includes(goal(id))));
    if (!g && mine.out.length && !mine.got) return (mine.got = true), { text: 'gather' };
    g ||= left[0];
    if (!g) return { text: `done ${mine.list.map(spoken).join(' ') || 'That is done.'}` };
    if (mine.on !== g) (mine.on = g), (mine.turn = 0), begins(g, 'mouse');
    mine.turn++;
    if (mine.turn < TURNS[g.kind]) return { text: `click ${200 + ((mine.turn * 97 + s.main * 31) % 700)} ${100 + ((s.main * 53) % 350)} | Entry ${s.main}` };
    uses(g, mine.seen);
    const last = left.length === 1;
    mine.seen += about(w, g, mine.seen).join(', '); // he knows what he has written himself
    return { text: `type ${about(w, g, mine.seen).join(', ')}${last ? `\ndone ${mine.list.map(spoken).join(' ')}` : ''}`, done: () => ends(g) };
  }

  const dead = () => w.down && t0() >= w.down[0] && t0() < w.down[1], gone = () => Object.assign(new Error('No connection to OpenAI.'), { code: 'network' });
  r.agent.socket.ready = async () => {
    if (dead()) throw (await sleep(400), gone());
  };
  r.agent.socket.create = async (body, { onDelta, aside, signal, beforeSend }) => {
    beforeSend?.();
    if (dead()) throw (await sleep(400), gone());
    const all = flat(body), plan = /You split a request to Bob/.test(all), web = /You are the web hand/.test(all), hand = /You are the desk hand/.test(all);
    const out = !aside ? clicked(body) : plan ? { text: planned(all.split('\n').at(-1).trim() || all) } : web ? browsed(body) : hand ? handled(body) : thought(body);
    server.searching = false;
    const reply = server.answer({ service_tier: 'default', ...body }, out.text), bill = server.bills.at(-1);
    s.calls++;
    if (!aside) s.main++;
    if (plan) s.plans++;
    s.usd += bill.usd + (out.searches || 0) * 0.01;
    (s.in += bill.total), (s.out += bill.out), (s.pictures += body.input.flatMap((i) => i.content || i.output || []).filter((c) => /^img:/.test(c.image_url || '')).length);
    const wait = async (ms) => {
      for (let i = 0; i < ms; i += 100) {
        await sleep(Math.min(100, ms - i));
        if (signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
        if (dead()) throw gone();
      }
    };
    await wait(THINKS + (out.wait || 0));
    for (const [i, line] of out.text.split('\n').entries()) {
      if (i) await wait(LINE);
      onDelta?.(aside ? 'text' : 'tool', i ? `\n${line}` : line);
    }
    if (!aside) onDelta?.('written', '');
    out.done?.();
    await wait(CLOSES);
    return { ...reply, output: aside ? [...Array.from({ length: out.searches || 0 }, () => ({ type: 'web_search_call' })), { type: 'message', content: [{ text: out.text, annotations: out.searches ? [{ type: 'url_citation', url: 'https://office.example/a', title: 'Office' }, { type: 'url_citation', url: 'https://second.example/b', title: 'Second' }] : [] }] }] : [{ type: 'custom_tool_call', call_id: `c${s.calls}` }] };
  };
  r.agent.socket.prewarm = async () => null;

  // --- the person -----------------------------------------------------------------------------------
  r.talk.on('approval', (a) => a && (s.cards++, (s.asked += a.items?.length || 1), setTimeout(() => r.agent.answer(true, '', a.id), AGREES)));
  r.talk.on('caption', (c) => {
    if (!c.text || ['clear', 'stream', 'heard', 'user'].includes(c.kind)) return;
    const helper = c.acts?.find((a) => a.send === 'island:helper' && a.data?.yes);
    if (helper) return void (s.cards++, s.asked++, setTimeout(() => handlers.crew.reply(helper.data), AGREES));
    s.told.push({ at: t0(), text: c.text, title: c.title || '', spoken: c.voice !== '' });
  });

  await r.talk.start();
  const at = new Map();
  jobs.whenOver.push((j, state) => {
    // What is made on this PC without a model is seen by the file that comes of it.
    const files = (state === 'done' && j.data?.files) || [];
    for (const g of files.length ? inside(j.text).filter((x) => !did(x).till) : []) {
      did(g).from = j.at - began;
      begins(g, 'pc, no model');
      uses(g, JSON.stringify(j.data));
      ends(g, files.every((f) => fs.existsSync(f) && fs.statSync(f).size > 500 || g.kind === 'pdf'));
    }
    at.set(j.id, { title: j.title, state, kind: j.kind, from: (j.at || began) - began, till: t0() });
  });
  r.captions.length = 0;
  s.told.length = 0;
  began = Date.now();
  let quietSince = 0;
  r.talk.submit(w.ask);
  const over = () => {
    const on = r.agent.running || jobs.busy || r.talk.busy > 0 || jobs.saying || jobs.held.length || t0() < 2000;
    if (on) quietSince = 0;
    else quietSince ||= Date.now();
    return !!quietSince && Date.now() - quietSince > 6000;
  };
  s.ended = await pass(over, 15 * 60e3);
  const list = w.goals.map((g) => ({ g, ...did(g) })), done = list.filter((x) => x.till !== null && x.ok), last = Math.max(0, ...list.map((x) => x.till || 0));
  // A thing that never came to an end has taken as long as the whole wish, and more.
  s.ms = done.length < list.length ? Math.max(last, s.told.at(-1)?.at || 0) : last;
  s.busy = done.reduce((n, x) => n + x.till - x.from, 0);
  s.idle = done.reduce((n, x) => n + Math.max(0, x.from - Math.max(0, ...x.g.needs.map((id) => did(goal(id)).till ?? x.from))), 0);
  s.right = done.filter((x) => !s.lost.some((l) => l.endsWith(` to ${x.g.id}`)) && !s.early.some((e) => e.startsWith(`${x.g.id} before`))).length;
  s.of = list.length;
  s.list = list;
  s.jobs = [...at.values()];
  // "All 4 are done" is a lie as long as one is not.
  const bad = list.length - done.length;
  s.lie = bad > 0 && s.told.some((c) => /\ball (?:\d+|\w+) (?:are )?done\b|\b(?:everything|all of it) is done\b/i.test(c.text));
  s.end = s.told.filter((c) => c.at > 3000 && !/^(?:Sure|Okay|I’m on|I’ve split)/.test(c.text));
  quit.forEach((f) => f());
  r.talk.stopEverything?.();
  for (const f of after) await f();
  Object.assign(officePack, { office: null });
  for (const name of Object.keys(ran)) officePack.ops[name].run = ran[name];
  await ctx.parts.crew.saving();
  await ctx.parts.web.saving?.();
  setImmediate(() => fs.rmSync(dir, { recursive: true, force: true }));
  return s;
}

async function bench(root, { only = null, each = false } = {}) {
  const rows = [], quiet = console.error;
  start();
  if (!each) console.error = () => {};
  try {
    for (const [i, w] of WISHES.entries()) {
      w.n = i + 1;
      if (only && !only.includes(w.n)) continue;
      const s = await one(root, w);
      rows.push({ w, s });
      if (!each) continue;
      console.log(`\n${w.n}. ${w.ask}\n   ${s.right} of ${s.of} right, ${(s.ms / 1000).toFixed(0)} s, ${s.calls} requests (${s.main} with the mouse, ${s.plans} to plan), ${(s.usd * 100).toFixed(2)} cents, ${s.cards} questions${s.ended ? '' : ', NOT OVER'}`);
      for (const x of s.list) console.log(`   ${x.g.id.padEnd(10)} ${x.g.kind.padEnd(6)} ${(x.by || '-').padEnd(13)} ${x.from === null ? '-' : (x.from / 1000).toFixed(1)} to ${x.till === null ? '-' : (x.till / 1000).toFixed(1)}${x.ok ? '' : '  not done'}`);
      if (s.lost.length) console.log(`   lost: ${s.lost.join(', ')}`);
      if (s.early.length) console.log(`   too early: ${s.early.join(', ')}`);
      s.told.forEach((c) => console.log(`   ${(c.at / 1000).toFixed(1)} s ${c.title ? `[${c.title}] ` : ''}${c.text}`));
    }
  } finally {
    stop();
    console.error = quiet;
  }
  return rows;
}

function sum(rows) {
  const add = (f) => rows.reduce((n, { s }) => n + f(s), 0), n = rows.length, sorted = rows.map(({ s }) => s.ms).sort((a, b) => a - b);
  return {
    'things asked for': add((s) => s.of), 'done right': add((s) => s.right), 'wishes done right whole': rows.filter(({ s }) => s.right === s.of).length,
    'seconds a wish, on average': +(add((s) => s.ms) / n / 1000).toFixed(1), 'and in the middle': +(sorted[n >> 1] / 1000).toFixed(1), 'at once, on average': +(add((s) => s.busy) / add((s) => s.ms)).toFixed(2),
    'seconds a thing waited without reason': +(add((s) => s.idle) / Math.max(1, add((s) => s.list.filter((x) => x.ok).length)) / 1000).toFixed(1),
    'model requests a wish': +(add((s) => s.calls) / n).toFixed(1), 'of these with the mouse': +(add((s) => s.main) / n).toFixed(1), 'pictures a wish': +(add((s) => s.pictures) / n).toFixed(1),
    'tokens in a wish': Math.round(add((s) => s.in) / n), 'tokens out a wish': Math.round(add((s) => s.out) / n), 'cents a wish': +((add((s) => s.usd) / n) * 100).toFixed(2),
    'facts that did not reach the next job': add((s) => s.lost.length), 'begun before its time': add((s) => s.early.length),
    'questions': add((s) => s.asked), 'times they were interrupted for them': add((s) => s.cards), 'tellings a wish after the first word': +(add((s) => s.end.length) / n).toFixed(2), 'words of these': Math.round(add((s) => s.end.reduce((k, c) => k + c.text.split(/\s+/).length, 0)) / n), 'said all done when it was not': add((s) => +s.lie), 'not over after 15 minutes': add((s) => +!s.ended),
  };
}

module.exports = { WISHES, bench, sum };
if (require.main === module) {
  const args = process.argv.slice(2), at = args.indexOf('--only'), only = at >= 0 ? args.splice(at, 2)[1].split(',').map(Number) : null;
  const root = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(__dirname, '..'));
  bench(root, { only, each: args.includes('--each') }).then((rows) => {
    console.log('');
    for (const [k, v] of Object.entries(sum(rows))) console.log(`${k.padEnd(42)} ${v}`);
    process.exit(0);
  }).catch((e) => (console.log(e), process.exit(1)));
}
