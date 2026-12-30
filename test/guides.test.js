'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');
const { appOf, mentioned, GUIDES, IDEAS, PROGRAMS, recipes, mechanics, advice } = require('../src/main/guides');
const { isPlace } = require('../src/main/places');

const page = (title) => ({ title: `${title} - Google Chrome`, exe: 'chrome' });

test('programs are recognised by their window', () => {
  const exe = {
    excel: 'excel', winword: 'word', powerpnt: 'powerpoint', outlook: 'outlook', olk: 'outlookweb', 'ms-teams': 'teams', explorer: 'explorer', notepad: 'notepad', mspaint: 'paint', photos: 'photos', snippingtool: 'snip',
    calculatorapp: 'calculator', systemsettings: 'windows', taskmgr: 'windows', spotify: 'spotify', discord: 'discord', whatsapp: 'whatsapp', zoom: 'zoom', figma: 'figma', canva: 'canva', photoshop: 'photoshop', vlc: 'vlc', obs64: 'obs',
    obsidian: 'obsidian', notion: 'notion', slack: 'slack', acrobat: 'pdf', code: 'vscode', devenv: 'visualstudio', pycharm64: 'jetbrains', windowsterminal: 'terminal', claude: 'claude', chatgpt: 'chatgpt', cursor: 'vscode',
  };
  for (const [name, key] of Object.entries(exe)) assert.equal(appOf({ title: 'Something', exe: name }), key, name);
  for (const [title, key] of [['Calculator', 'calculator'], ['Settings', 'windows'], ['WhatsApp', 'whatsapp'], ['Some Game', '']]) assert.equal(appOf({ title, exe: 'applicationframehost' }), key, title);
  assert.equal(appOf({ title: 'Settings', exe: 'somegame' }), '');
});

test('pages are recognised by their title', () => {
  const pages = {
    '(3) How to use Excel - YouTube': 'youtube', YouTube: 'youtube', 'Discover Weekly | Spotify': 'spotify', '(1) Discord | #general | Friends': 'discord', '(2) WhatsApp': 'whatsapp', 'Meet - abc-defg-hij': 'gmeet',
    'Launch poster - Canva': 'canva', 'App design – Figma': 'figma', ChatGPT: 'chatgpt', 'Trip ideas - Claude': 'claude', 'Amazon.com: coffee mug': 'shop', 'Amazon.co.uk : mugs': 'shop', 'mugs for sale | eBay': 'shop',
    '(5) Feed | LinkedIn': 'linkedin', 'Best laptops? : r/laptops': 'reddit', '(4) Home / X': 'x', '(20+) Facebook': 'facebook', 'Anna (@anna) • Instagram photos and videos': 'instagram', 'Roadmap | Trello': 'trello', 'My tasks - Asana': 'asana',
    '[APP-12] Login fails - Jira': 'jira', 'Party survey - Google Forms': 'gforms', 'My Drive - Google Drive': 'gdrive', 'My files - OneDrive': 'onedrive', 'Berlin to Paris - Google Maps': 'gmaps', Downloads: 'browser', 'Settings - Privacy and security': 'browser',
    'invoice.pdf': 'pdf', 'Inbox (3) - me@x.com - Gmail': 'gmail', 'Budget - Google Sheets': 'gsheets', 'Actions · me/site · GitHub': 'github',
    'Amazon rainforest - Wikipedia': 'web', 'Checkout this recipe': 'web', 'BBC News': 'web', 'The X factor': 'web',
  };
  for (const [title, key] of Object.entries(pages)) assert.equal(appOf(page(title)), key, title);
});

test('programs are recognised by what people say', () => {
  const said = {
    'play some jazz on spotify': ['spotify'], 'turn on dark mode': ['windows'], 'clear my browsing history': ['browser'], 'put the kettle on ebay': ['shop'], 'send Anna a whatsapp': ['whatsapp'], 'start a zoom call': ['zoom'],
    'why does my python script fail': ['python'], 'npm install fails': ['node'], 'undo my last commit': ['git'], 'make a post on instagram and tweet it': ['instagram', 'x'], 'how long does it take to drive to Leeds': ['gmaps'], 'how long is this video': [],
    'zoom in on this': [], 'make the text bigger': [], 'meet me at five': [], 'open word and excel': ['word', 'excel'], 'find a flight to Rome': ['gmaps'], 'flights to Rome in May': ['gmaps'], 'show me the task manager': ['windows'], 'send it on teams': ['teams'], 'set it to x': [], 'post this to x': ['x'], 'search my pc for the tax form': ['windows'],
  };
  for (const [text, keys] of Object.entries(said)) assert.deepEqual(mentioned(text), keys, text);
  assert.ok(mentioned('excel word powerpoint outlook slack').length <= 3);
});

test('every guide is short, and every program that shows on the bar has things to ask for', () => {
  for (const p of PROGRAMS) {
    assert.ok(p.guide.length < 560, `${p.key} is ${p.guide.length} long`);
    assert.match(p.guide, /^[\w ]+\. /, `${p.key} starts with its name`);
    for (const [, line] of p.jobs || []) assert.ok(line.length < 260, `${p.key}: ${line}`);
    if (p.exe || p.page) assert.equal(IDEAS[p.key]?.length, 3, p.key);
    for (const idea of IDEAS[p.key] || []) assert.ok(idea.length <= 30, idea);
  }
  assert.equal(new Set(PROGRAMS.map((p) => p.key)).size, PROGRAMS.length);
  for (const key of ['excel', 'word', 'powerpoint', 'outlook', 'teams', 'gdocs', 'gsheets', 'gslides']) assert.ok(PROGRAMS.find((p) => p.key === key).jobs.length >= 20, key);
});

test('no guide tells Bob to send, buy or delete without asking', () => {
  for (const key of ['shop', 'whatsapp', 'discord', 'slack', 'teams', 'gmail', 'outlook', 'outlookweb', 'x', 'facebook', 'instagram', 'linkedin', 'reddit', 'explorer', 'git', 'terminal', 'github', 'browser', 'jira']) assert.match(GUIDES[key], /confirm/i, key);
});

test('a recipe comes only with a request that needs it', () => {
  const first = (key, wish) => recipes(key, wish)[0]?.text || '';
  assert.match(first('excel', 'freeze the top row'), /^Freeze/);
  assert.match(first('excel', 'remove the duplicates'), /^Duplicates/);
  assert.match(first('word', 'add page numbers'), /^Page numbers/);
  assert.match(first('powerpoint', 'make a presentation about bees'), /^A whole deck/);
  assert.match(first('outlook', 'set up an out of office message'), /^Away message/);
  assert.match(first('gsheets', 'give each status a drop-down'), /^Drop-down/);
  assert.match(first('gdocs', 'download it as a PDF'), /^Copy as PDF/);
  assert.match(first('teams', 'join the meeting'), /^Joining/);
  assert.match(first('windows', 'put chrome and word side by side'), /^Side by side/);
  assert.match(GUIDES.windows, /win\+s/);
  assert.match(first('windows', 'search my pc for the tax form'), /^Search/);
  assert.match(first('teams', 'reply to that message with a thumbs up'), /^React/);
  assert.match(first('gslides', 'put a video on this slide'), /^Video/);
  assert.match(first('explorer', 'unzip this'), /^Unzip/);
  assert.equal(first('excel', 'what is this?'), '');
  assert.ok(recipes('excel', 'sort, filter, chart, print, freeze and sum it all').length <= 2);
});

test('how a slider or a drop-down is worked is told when one is there, or when something failed', () => {
  const about = (o) => mechanics(o).map((m) => m.key);
  assert.deepEqual(about({ wish: 'choose Germany as my country', items: [{ type: 50003 }] }), ['dropdown']);
  assert.deepEqual(about({ wish: 'choose Germany as my country', items: [{ type: 50000 }] }), []);
  assert.deepEqual(about({ wish: 'open youtube' }), []);
  assert.deepEqual(about({ wish: '', trouble: '"drag 1 1 2 2" failed: it did not move.' }), ['drag']);
  assert.deepEqual(about({ wish: '', trouble: '"press Next" failed: "Next" is covered by "Chat with us"; deal with that first.' }), ['dialog']);
  assert.deepEqual(about({ wish: '', trouble: 'Ran 1 command. If you expected a change, do not repeat it; use the menu.' }), []);
  assert.deepEqual(about({ wish: '', trouble: '"right 300 200" failed: another thing.' }), ['context']);
  assert.deepEqual(about({ wish: '', trouble: '"set City: Rome" failed: the cursor did not go into "City"; click it by its position and use type.' }), ['focus'], 'not the note on drop-downs');
  // The names of what else is there say nothing about what went wrong.
  assert.deepEqual(about({ wish: '', trouble: '"press Archive" failed: nothing called "Archive" was found by name; there is #1 Main menu, #4 Cancel. Press one of those by its number, or click it by its position instead.' }), []);
  assert.deepEqual(about({ wish: '', trouble: '"press Edit" failed: 2 things fit "Edit": #2 Edit (beside "Scroll wheel"), #4 Edit (beside "Tom"). Press the right one by its number.' }), []);
});

test('advice is given once, and again only where it is new', () => {
  const has = new Set();
  const front = { title: 'Book1 - Excel', exe: 'excel' };
  const one = advice({ front, texts: 'sort this by price', has });
  assert.deepEqual(one.map((l) => l.key.split(' ')[0]), ['excel', 'excel']);
  assert.match(one[1].text, /^\[How to\. Sort/);
  one.forEach((l) => has.add(l.key));
  assert.deepEqual(advice({ front, wish: 'sort this by price', has }), []);
  // The job moves on to another program, where the same request means something else.
  assert.match(advice({ front: { title: 'Sheet - Google Sheets - Google Chrome', exe: 'chrome' }, wish: 'sort this by price', has }).map((l) => l.text).join(), /Google Sheets.*Sort: select all/s);
});

test('the model gets the recipe for what was asked along with the guide', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.input.windows = [{ id: 1, title: 'Book1 - Excel', exe: 'excel', front: true }];
  r.script.push({ text: 'key f5\n' }, { text: 'done ok\n' });
  r.talk.submit('please freeze the header row here');
  await r.idle();
  const sent = r.requests.map((q) => JSON.stringify(q.input));
  assert.match(sent[0], /Guide\. Excel\..*How to\. Freeze/s);
  assert.doesNotMatch(sent[1], /How to\. Freeze|Guide\. Excel/);
});

test('every key a guide names is one Bob can press', () => {
  const { MECHANICS } = require('../src/main/guides');
  // Kept in step with input/win32.js, which only loads on Windows.
  const source = require('node:fs').readFileSync(require.resolve('../src/main/input/win32'), 'utf8');
  const table = /const VK = \{([^]*?)\n\};/.exec(source)[1];
  const known = new Set([...table.matchAll(/(?:^|[\s,])(?:'((?:\\.|[^'])+)'|"(.)"|(\w+)): 0x/g)].map((m) => (m[1] || m[2] || m[3]).replace('\\\\', '\\')));
  const ok = (k) => known.has(k) || /^[a-z0-9]$|^f\d+$/.test(k);
  assert.ok(ok('ctrl') && ok('\\') && ok(';') && !ok('*'));
  const texts = [...PROGRAMS.flatMap((p) => [p.guide, ...(p.jobs || []).map((j) => j[1])]), ...MECHANICS.map((m) => m.text)];
  let seen = 0;
  for (const text of texts) {
    for (const [combo] of text.matchAll(/(?<![\w@+])(?:ctrl|alt|shift|win|tab)\+[^\s"]+/g)) {
      const keys = combo.replace(/(?<=[^+])[.,;:)]+$/, '').replace(/\.\.\d$/, '').split(/\+(?=.)|(?<=\w)\/(?=\w)/); // ctrl+l/r stands for two
      if (/^(?:(?:right-)?click|arrows)$/.test(keys.at(-1))) continue; // "shift+click" is explained in words
      assert.ok(keys.every(ok), `${combo} in: ${text.slice(0, 60)}`);
      seen++;
    }
  }
  assert.ok(seen > 200, `only ${seen} found`);
});

const box = { w: 1, name: 'Address and search bar', type: 50004, x: 5, y: 5 };

test('a page of Windows settings opens by its address', async (t) => {
  const r = rig(t);
  await r.agent.open('ms-settings:nightlight');
  assert.deepEqual(r.log, ['url ms-settings:nightlight']);
});

test('only pages to look at are opened that way', () => {
  for (const good of ['ms-settings:display', 'ms-settings:', 'chrome://settings/clearBrowserData', 'edge://favorites', 'chrome://password-manager/passwords', 'chrome://downloads/']) assert.ok(isPlace(good), good);
  for (const bad of ['chrome://quit', 'chrome://restart', 'chrome://flags', 'edge://crash', 'ms-settings:x?y=1', 'ms-settings:display\nx', 'ms-msdt:/id', 'file:///c:/x.exe', 'javascript:alert(1)', 'search-ms:query=x', 'chrome://settings/../quit', 'chrome://settings/?x=1']) assert.ok(!isPlace(bad), bad);
});

test('a page of the browser is typed into a new tab, once the address bar has the cursor', async (t) => {
  const r = rig(t);
  r.input.windows = [{ id: 1, title: 'BBC News - Google Chrome', exe: 'chrome', front: true }];
  r.input.onKey = (k) => k === 'ctrl+t' && (r.uia.focus = box);
  await r.agent.open('chrome://settings/privacy');
  assert.deepEqual(r.log, ['key ctrl+t', 'type chrome://settings/privacy', 'key delete', 'key enter']);
});

test('nothing is typed when the address bar does not take the cursor', async (t) => {
  const r = rig(t);
  r.input.windows = [{ id: 1, title: 'BBC News - Google Chrome', exe: 'chrome', front: true }];
  await assert.rejects(r.agent.open('chrome://settings/privacy'), /nothing was typed/);
  assert.deepEqual(r.log, ['key ctrl+t']);
});

test('Edge gets its own address when it is the browser in use', async (t) => {
  const r = rig(t);
  r.input.windows = [{ id: 1, title: 'Notes', exe: 'notepad', front: true }, { id: 2, title: 'Bing - Microsoft Edge', exe: 'msedge' }];
  r.input.onKey = (k) => k === 'ctrl+t' && (r.uia.focus = box);
  await r.agent.open('chrome://history');
  assert.deepEqual(r.log, ['focus 2', 'key ctrl+t', 'type edge://history', 'key delete', 'key enter']);
});

test('when a key does nothing, the model is told how keys find their place, once', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.views.push('a', 'a', 'a', 'a');
  r.script.push({ text: 'key f\n' }, { text: 'key m\n' }, { text: 'done ok\n' });
  r.talk.submit('make it fill the whole picture please');
  await r.idle();
  const sent = r.requests.map((q) => JSON.stringify(q.input));
  assert.doesNotMatch(sent[0], /How to\./);
  assert.match(sent[1], /How to\. Keys go to what has the cursor/);
  assert.doesNotMatch(sent[2], /How to\. Keys/);
});

test('LibreOffice is one program with several faces', () => {
  const { appOf } = require('../src/main/guides');
  assert.equal(appOf({ exe: 'soffice.bin', title: 'Budget.xlsx — LibreOffice Calc' }), 'localc');
  assert.equal(appOf({ exe: 'soffice.bin', title: 'Letter.docx — LibreOffice Writer' }), 'lowriter');
  assert.equal(appOf({ exe: 'soffice.bin', title: 'LibreOffice' }), '');
});
