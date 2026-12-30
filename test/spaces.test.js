'use strict';
// Setups: what is said about them, what is saved, where windows go, and what comes back.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { desk, SCREEN } = require('./pretend-desk');
const { Store, keyOf } = require('../src/main/spaces/store');
const { understand } = require('../src/main/spaces/phrases');
const { Look, pageTitle } = require('../src/main/spaces/look');
const { Opener } = require('../src/main/spaces/open');
const { SpacesSkill } = require('../src/main/spaces/skill');
const { pair, fit } = require('../src/main/spaces/place');
const { cleanUrl, forbidden, openTitle } = require('../src/main/spaces/safe');
const { work, bare, filesOf } = require('../src/main/spaces/history');
const { read: readFacts, script } = require('../src/main/spaces/facts');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const temp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-setups-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const ITEM = { kind: 'program', name: 'Word', exe: 'winword', title: 'Letter - Word', screen: 0, at: { x: 0, y: 0, w: 960, h: 1040 }, state: 'normal' };

/** A whole Bob for setups on a pretend desktop. */
function bob(t, o = {}) {
  const d = desk(o), store = new Store(path.join(temp(t), 'setups.json')), said = [], asked = [];
  const talk = { request: 1, epoch: 1, setState() {} }, agent = { running: false, answer: true, askApproval: async (q) => (asked.push(q), { yes: agent.answer }) };
  const look = new Look({ input: d.input, uia: d.uia, files: { find: async () => [] }, screens: () => d.screens, ...d.look });
  const opener = new Opener({ input: d.input, look, screens: () => d.screens, start: d.start, front: d.front, times: { look: 5, most: o.most || 250, stays: o.stays || 20, alone: 60 } });
  const skill = new SpacesSkill({
    store, look, opener, talk, agent, input: d.input, home: { open: (p) => said.push(`page ${p}`), tell() {} }, tell: (r) => said.push(r), quick: o.quick ?? 1000, closing: 60,
    files: { find: async (n) => (n === 'budget' ? [{ file: '/docs/budget.xlsx', score: 3 }] : []) }, apps: { find: (n) => (/^spotify$/i.test(n) ? { name: 'Spotify' } : null) }, exeFor: (n) => n.toLowerCase(),
    sites: (n) => ({ youtube: 'https://youtube.com', 'my bank': 'https://www.chase.com' })[n] || '', browser: () => ({ exe: 'chrome', name: 'Chrome' }), ...o.skill,
  });
  const tell = async (text) => {
    const hit = skill.match(text, { spoken: true });
    talk.request++;
    const r = hit && (await hit.run());
    return r?.answer ?? r;
  };
  return { ...d, d, store, skill, tell, said, asked, talk, agent, look, opener };
}
const school = (b) => {
  b.d.add('Lecture 4 - Google Chrome', 'chrome', { at: { x: 0, y: 0, w: 960, h: 1040 } });
  for (const [title, url] of [['Lecture 4', 'https://uni.example/l4'], ['Library', 'https://lib.example/home'], ['Mail', 'https://mail.example/inbox']]) b.d.history.set(title, url);
  b.d.tabs.set(b.d.windows[0].id, ['Mail', 'Lecture 4', 'Library']);
  b.d.add('Essay.docx - Word', 'winword', { at: { x: 960, y: 0, w: 960, h: 1040 } });
  b.d.office.set(String(b.d.windows[0].id), 'C:\\docs\\Essay.docx');
};

test('what is said about setups, and what is not about them', () => {
  const one = { id: '1', name: 'School' }, two = { id: '2', name: 'Work' };
  const c = { find: (n) => [one, two].find((s) => keyOf(s.name) === keyOf(n)) || null, recent: null, opened: null };
  const of = (text, more) => {
    const r = understand(text, { ...c, ...more });
    return r && [r.act, r.setup?.name || r.name || '', r.what || r.rest || ''].filter((x) => x !== '').join(' | ');
  };
  for (const [text, want] of [
    ['Save this as my school setup', 'save | School'], ['remember this layout as work', 'save | Work'], ['Save my windows as gaming', 'save | Gaming'], ['Please save this as my thesis writing workspace.', 'save | Thesis writing'],
    ['save this setup', 'save'], ['Save this setup as travel', 'save | Travel'], ['create a new setup called Taxes', 'save | Taxes'], ['make a reading setup out of this', 'save | Reading'], ['remember my windows as my music setup', 'save | Music'],
    ['Open my school setup', 'open | School'], ['set up for work', 'open | Work'], ['Switch to my school setup', 'open | School'], ['get everything ready for school', 'open | School'], ['switch to work', 'open | Work'], ['work mode', 'open | Work'],
    ['open my school setup and close everything else', 'open | School | true'], ['load the work workspace', 'open | Work'], ['i want my school setup', 'open | School'], ['open my gym setup', 'none | Gym'],
    ["what's in my school setup", 'what | School'], ['What does my work setup have?', 'what | Work'], ['which setups do I have', 'list'], ['list my setups', 'list'], ['show my setups', 'page'], ['show me my school setup', 'page | School'],
    ['add Spotify to my school setup', 'add | School | Spotify'], ['put this window in my work setup', 'add | Work | this window'], ['remove Word from my school setup', 'remove | School | Word'], ['take YouTube out of the school setup', 'remove | School | YouTube'],
    ['update my school setup', 'update | School'], ['save my school setup again', 'update | School'], ['rename my school setup to uni', 'rename | School'], ['delete my school setup', 'delete | School'], ['forget the work workspace', 'delete | Work'],
  ]) assert.equal(of(text), want, text);
  // "It" is only a setup when they were just talking about one.
  assert.equal(of('add Spotify to it'), null);
  assert.equal(of('add Spotify to it', { recent: one }), 'add | School | Spotify');
  assert.equal(of('close everything else'), null);
  assert.equal(of('close everything else', { opened: two }), 'rest | Work');
  assert.equal(of('undo that'), null);
  assert.equal(of('undo that', { undoable: true }), 'undo');
  assert.equal(of('open my school setup', { running: true }), null, 'his hands are busy');
  for (const text of [
    'save this as budget', 'save this as a PDF', 'open school', 'open Chrome', 'set up a meeting with Ana', 'set up my printer', 'how do I set up my email?', 'start my day', 'start my meeting setup', 'switch to Chrome', 'set up for dinner', 'what is the best desk setup?', 'open the windows setup',
    'change the page layout to landscape', 'delete the last line', 'add milk to my shopping list', 'show me the layout of the building', 'open a new setup', 'switch to the slide layout', 'remember that my school is on Elm Street', 'close the other tabs', 'add a layout to my slide',
    'keep my screen on', 'keep my screens awake',
  ]) assert.equal(of(text), null, text);
});

test('windows go back to the pixel on the same screens, and scale on others', () => {
  const [a, b] = [SCREEN(0), SCREEN(1920, 2560, 1440)];
  assert.deepEqual(pair([a, b], [b, a]), { to: [1, 0], missing: 0 });
  assert.deepEqual(pair([a, b], [a]), { to: [0, 0], missing: 1 });
  assert.deepEqual(pair([a, SCREEN(-1920, 1920, 1080, false)], [a, SCREEN(1920, 1920, 1080, false)]).to, [0, 1], 'the second one stands on the other side now');
  assert.deepEqual(fit({ x: 960, y: 0, w: 960, h: 1040 }, a, a), { x: 960, y: 0, w: 960, h: 1040 });
  assert.deepEqual(fit({ x: 1280, y: 0, w: 1280, h: 1400 }, b, a), { x: 960, y: 0, w: 960, h: 1040 }, 'the right half stays the right half');
  assert.deepEqual(fit({ x: 0, y: 0, w: 960, h: 1040 }, a, b), { x: 1920, y: 0, w: 1280, h: 1400 });
  const small = fit({ x: 2300, y: 1300, w: 260, h: 100 }, b, a);
  assert.ok(small.w >= 260 && small.x + small.w <= 1920 && small.y + small.h <= 1040, JSON.stringify(small));
});

test('private windows, password managers and banks are never kept, and addresses lose their keys', () => {
  assert.equal(cleanUrl('https://user:pw@docs.example/a?doc=5&access_token=abc#x'), 'https://docs.example/a?doc=5#x');
  assert.equal(cleanUrl('https://app.example/cb#id_token=abc'), 'https://app.example/cb');
  for (const u of ['https://www.chase.com/account', 'https://online.mybank.com/', 'https://www.paypal.com/x', 'https://vault.bitwarden.com/#/vault', 'https://passwords.google.com/', 'javascript:alert(1)', 'file:///c:/x.exe', 'chrome://settings', 'https://login.example/x', 'nonsense']) assert.equal(cleanUrl(u), '', u);
  for (const u of ['https://www.youtube.com/watch?v=abc', 'https://docs.google.com/document/d/1/edit', 'https://foodblog.example/a']) assert.equal(cleanUrl(u), u);
  assert.ok(forbidden({ title: 'x', exe: '1password' }) && forbidden({ title: 'New InPrivate tab', exe: 'msedge' }) && !forbidden({ title: 'Notes', exe: 'notepad' }));
  assert.ok(!openTitle('My Vault | Bitwarden Web Vault') && !openTitle('Online Banking') && openTitle('River bank erosion - Wikipedia'));
});

test('the addresses of tabs in the back come from the history of the browser', (t) => {
  const dir = temp(t), file = path.join(dir, 'History'), db = new DatabaseSync(file);
  db.exec("CREATE TABLE urls (id INTEGER PRIMARY KEY, url TEXT, title TEXT, hidden INTEGER, last_visit_time INTEGER); INSERT INTO urls (url, title, hidden, last_visit_time) VALUES ('https://a.example/old', 'Notes', 0, 1), ('https://a.example/new', 'Notes', 0, 5), ('https://mail.example/', '(12) Inbox', 0, 2), ('https://www.uni.example/l4', 'Lecture', 0, 3)");
  db.close();
  const r = work({ files: [{ file, kind: 'chrome', profile: 'Profile 1' }, { file: path.join(dir, 'none'), kind: 'chrome', profile: 'x' }], titles: ['Notes', '(3) Inbox', 'Secret'], urls: ['uni.example/l4', 'private.example/x'] });
  assert.deepEqual(Object.fromEntries(r.found), { Notes: 'https://a.example/new', '(3) Inbox': 'https://mail.example/' });
  assert.deepEqual(r.seen, [['uni.example/l4', 'https://www.uni.example/l4']]);
  assert.deepEqual([r.profile, r.read], ['Profile 1', 1]);
  // When a page was opened is asked in every profile: the newest counts.
  const other = path.join(dir, 'other'), late = new DatabaseSync(other), at = Date.UTC(2026, 11, 23), chrome = BigInt(at + 11644473600000) * 1000n;
  late.exec(`CREATE TABLE urls (id INTEGER PRIMARY KEY, url TEXT, title TEXT, hidden INTEGER, last_visit_time INTEGER); INSERT INTO urls (url, title, hidden, last_visit_time) VALUES ('https://www.uni.example/l4', 'Lecture', 0, ${chrome})`);
  late.close();
  const both = work({ files: [{ file, kind: 'chrome', profile: 'a' }, { file: other, kind: 'chrome', profile: 'b' }], titles: [], urls: ['uni.example/l4'], visits: true });
  assert.deepEqual([both.visits, both.seen], [[['uni.example/l4', at]], [['uni.example/l4', 'https://www.uni.example/l4']]]);
  assert.equal(bare('• Inbox (4)'), 'inbox');
  assert.equal(pageTitle('Lecture 4 and 3 more pages - Personal - Microsoft\u200b Edge'), 'Lecture 4');
});

test('the history of Opera, Opera GX and Arc is found where they keep it', (t) => {
  const dir = temp(t), env = { APPDATA: path.join(dir, 'Roaming'), LOCALAPPDATA: path.join(dir, 'Local') };
  const put = (...parts) => { const f = path.join(dir, ...parts); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'x'); return f; };
  assert.deepEqual([filesOf('opera', env), filesOf('arc', env)], [[], []]);
  const files = [put('Roaming', 'Opera Software', 'Opera Stable', 'Default', 'History'), put('Roaming', 'Opera Software', 'Opera GX Stable', 'History')];
  const arc = put('Local', 'Packages', 'TheBrowserCompany.Arc_ttt1ap7aakyb4', 'LocalCache', 'Local', 'Arc', 'User Data', 'Default', 'History');
  assert.deepEqual(filesOf('opera', env).map((f) => f.file), files);
  assert.deepEqual(filesOf('arc', env).map((f) => [f.file, f.kind]), [[arc, 'chrome']]);
});

test('without a history to ask, a page is counted and not written down, and so is a window that does not answer', async (t) => {
  const b = bob(t);
  school(b);
  const { lookUp } = b.look;
  b.look.lookUp = async () => ({ found: new Map(), seen: new Map(), profile: '', read: 0 });
  assert.match(await b.tell('Save this as my school setup'), /I couldn’t see the address of 3 tabs/);
  assert.ok(!/uni\.example/.test(fs.readFileSync(b.store.file, 'utf8')));
  // Asked twice, as a busy browser may only be slow.
  b.look.lookUp = lookUp;
  const { address } = b.d.uia;
  let asked = 0;
  b.d.uia.address = async (...a) => (asked++ ? address(...a) : null);
  assert.doesNotMatch(await b.tell('Save this as my work setup'), /couldn’t see/);
  b.d.uia.address = async () => null;
  assert.match(await b.tell('Save this as my evening setup'), /I couldn’t see the address of 3 tabs/);
  assert.ok(!b.store.items.find((s) => s.name === 'Evening').items.some((i) => i.tabs?.length));
});

test('a file in the cloud with a percent sign in its name does not stop a setup from being saved', async (t) => {
  const b = bob(t), w = b.d.add('100% done.docx - Word', 'winword');
  b.d.office.set(String(w.id), 'https://cloud.example/docs/100% done.docx');
  b.look.lately = async (name) => (name === '100% done.docx' ? 'C:\\docs\\100% done.docx' : '');
  assert.equal((await b.look.one(b.d.by(w.id))).item.file, 'C:\\docs\\100% done.docx');
});

test('what Windows says about folders, Office and programs is read whatever its shape', () => {
  const f = readFacts('{"folders":["12","C:\\\\x"],"office":[["5","C:\\\\a.docx"],["6","https://d.example/b.docx"]],"programs":[["9","C:\\\\w.exe","Word","w.exe x"]]}');
  assert.deepEqual([f.folders.get('12'), f.office.get('5'), f.programs.get('9').about], [['C:\\x'], 'C:\\a.docx', 'Word']);
  assert.equal(readFacts('nonsense').folders.size, 0);
  assert.ok(!script([1, 2]).includes('"'), 'nothing that the command line would trip over');
});

test('saves what is open, says what it could not keep, and leaves private windows alone', async (t) => {
  const b = bob(t);
  school(b);
  b.d.tabs.get(b.d.windows[1].id).push('Never seen');
  const hidden = b.d.add('Presents - Google Chrome', 'chrome');
  b.d.hidden.add(hidden.id);
  b.d.add('Vault', 'bitwarden');
  b.d.add('Inbox - Chase account sign in - Google Chrome', 'chrome', { address: 'secure.chase.com/x' });
  assert.equal(await b.tell('Save this as my school setup'), 'Saved your school setup: Chrome with 3 tabs and Essay.docx. I couldn’t see the address of 1 tab, and I left out 2 private windows.');
  const [s] = b.store.items, text = fs.readFileSync(b.store.file, 'utf8');
  assert.ok(!/Presents|Vault|chase/i.test(text), text);
  const chrome = s.items.find((i) => i.kind === 'browser' && i.tabs.length);
  assert.deepEqual(chrome.tabs.map((x) => x.url), ['https://uni.example/l4', 'https://mail.example/inbox', 'https://lib.example/home'], 'the page in front first');
  assert.deepEqual(s.items.find((i) => i.kind === 'file').at, { x: 960, y: 0, w: 960, h: 1040 });
  assert.deepEqual(new Store(b.store.file).items, b.store.items, 'and it is the same after a restart');
});

test('opens what is missing at once, moves what is there, and puts the right one in front', async (t) => {
  const b = bob(t);
  school(b);
  await b.tell('Save this as my school setup');
  // Word is closed, Chrome was moved, and something else is open.
  b.d.windows = b.d.windows.filter((w) => w.exe !== 'winword');
  b.d.windows[0].at = { x: 5, y: 5, w: 300, h: 300 };
  b.d.add('Song - Spotify', 'spotify');
  assert.match(await b.tell('open my school setup'), /^Your school setup is ready\.$/);
  assert.deepEqual(b.d.started, ['C:\\docs\\Essay.docx'], 'nothing is opened twice');
  const at = (exe) => b.d.windows.find((w) => w.exe === exe).at;
  assert.deepEqual([at('chrome').x, at('winword').x, at('spotify').x], [0, 960, 100]);
  assert.equal(b.d.windows.find((w) => w.front).exe, 'winword');
  // Back to where they were.
  assert.equal(await b.tell('undo that'), 'The windows are back where they were. What I opened is still open.');
  assert.deepEqual(at('chrome'), { x: 5, y: 5, w: 300, h: 300 });
  assert.equal(b.skill.match('undo that', { spoken: true }), null, 'once');
});

test('a browser window of the user’s own is not taken for that of the setup', async (t) => {
  const b = bob(t);
  school(b);
  await b.tell('Save this as my school setup');
  const own = b.d.windows.find((w) => w.exe === 'chrome');
  own.title = 'Cats - Google Chrome';
  b.d.history.set('Cats', 'https://cats.example/');
  b.d.tabs.set(own.id, ['Cats']);
  await b.tell('switch to my school setup');
  assert.deepEqual(b.d.started, ['chrome: https://uni.example/l4 https://mail.example/inbox https://lib.example/home']);
  assert.equal(own.at.x, 0, 'left alone');
  assert.equal(b.d.windows.filter((w) => w.exe === 'chrome').length, 2);
  // One tab was closed: it goes back into the same window.
  b.d.started.length = 0;
  const w = b.d.windows.find((x) => x.exe === 'chrome' && x !== own);
  b.d.tabs.set(w.id, ['Lecture 4', 'Library']);
  await b.tell('open my school setup');
  assert.deepEqual(b.d.started, ['chrome more: https://mail.example/inbox']);
});

test('tells what did not come up, and does not wait for ever', async (t) => {
  const b = bob(t, { screens: [SCREEN(0), SCREEN(1920)] });
  b.store.put('Work', { screens: b.d.screens, items: [{ ...ITEM, exe: 'word' }, { ...ITEM, name: 'Slack', exe: 'slack', title: 'Slack', screen: 1 }, { ...ITEM, name: 'Gone', exe: 'gone', title: 'Gone' }] });
  b.d.screens = b.d.screens.slice(0, 1);
  b.d.never.add('Slack');
  const said = await b.tell('set up for work');
  assert.match(said, /^Your work setup is ready\. Slack is still starting, and I’ll put it in place when it comes; Gone could not be opened; one screen is missing/, said);
});

test('a slow one is told about when it is done, and stopping leaves it at that', async (t) => {
  const b = bob(t, { quick: 10, most: 400 });
  b.d.slow = 60;
  b.store.put('Music', { screens: b.d.screens, items: [{ ...ITEM, name: 'spotify', exe: 'spotify', title: 'spotify' }] });
  assert.equal(await b.tell('open my music setup'), 'Opening your music setup.');
  await sleep(250);
  assert.deepEqual(b.said, [{ answer: 'Your music setup is ready.', voice: '' }]);
  assert.equal(b.d.windows[0].at.w, 960);
  b.d.windows = [];
  await b.tell('open my music setup');
  b.talk.epoch++;
  await sleep(200);
  assert.equal(b.said.length, 1);
});

test('a program that comes back elsewhere, after a picture of itself, still ends up in its place', async (t) => {
  const b = bob(t, { most: 1500, stays: 150 });
  b.store.put('Work', { screens: b.d.screens, items: [ITEM] });
  b.d.start.app = async () => {
    const splash = b.d.add('Word', 'winword');
    setTimeout(() => {
      b.d.windows = b.d.windows.filter((w) => w !== splash);
      const real = b.d.add('Letter - Word', 'winword');
      setTimeout(() => (real.at = { x: 333, y: 333, w: 444, h: 444 }), 12);
    }, 10);
  };
  await b.tell('open my work setup');
  assert.deepEqual(b.d.windows[0].at, { x: 0, y: 0, w: 960, h: 1040 });
});

test('adding, taking out, renaming and deleting, each of which can be taken back', async (t) => {
  const b = bob(t);
  school(b);
  await b.tell('Save this as my school setup');
  const names = () => b.store.items[0]?.items.map((i) => i.file || i.name).join(', ');
  assert.equal(await b.tell('add Spotify to it'), 'Added Spotify to your school setup.');
  assert.equal(await b.tell('add Spotify to it'), 'Spotify is in your school setup already.');
  assert.equal(await b.tell('add youtube to my school setup'), 'Added Youtube to your school setup.');
  assert.equal(await b.tell('add my bank to my school setup'), 'I couldn’t find “bank”. Open it, then say “add this window to my school setup”.');
  assert.equal(await b.tell('add budget to my school setup'), 'Added budget.xlsx to your school setup.');
  assert.match(names(), /Spotify, \/docs\/budget.xlsx$/);
  assert.equal(await b.tell('take the library out of my school setup'), 'Took Library out of your school setup.');
  assert.equal(await b.tell('remove Spotify from it'), 'Took Spotify out of your school setup.');
  assert.equal(await b.tell('undo that'), 'Your school setup is as it was.');
  assert.match(names(), /Spotify/);
  assert.match(await b.tell('what’s in my school setup?'), /^Essay\.docx, Chrome with 3 tabs, Spotify and budget\.xlsx\.$/);
  assert.equal(await b.tell('rename my school setup to uni'), 'It’s your uni setup now.');
  assert.equal(await b.tell('which setups do I have?'), 'One: Uni.');
  assert.match(await b.tell('delete my uni setup'), /^Deleted your uni setup\. Your windows and files stay/);
  assert.equal(b.store.items.length, 0);
  assert.equal(await b.tell('undo that'), 'Your uni setup is back.');
  assert.equal(await b.tell('open my gym setup'), 'I don’t know a setup called Gym. You have Uni. Arrange your windows and say “save this as my gym setup”.');
});

test('asks for a name, and takes the next words for it', async (t) => {
  const b = bob(t);
  school(b);
  assert.match(await b.tell('save this setup'), /What should I call this setup/);
  assert.match(await b.tell('My evening reading.'), /^Saved your evening reading setup/);
  await b.tell('save this setup');
  assert.equal(await b.tell('never mind'), null);
  assert.equal(b.store.items.length, 1);
});

test('the other windows are only closed after a yes, and only asked to', async (t) => {
  const b = bob(t);
  school(b);
  await b.tell('Save this as my school setup');
  b.d.add('Song - Spotify', 'spotify');
  b.d.add('Untitled - Notepad', 'notepad', { asks: true });
  const own = () => b.d.windows.length;
  b.agent.answer = false;
  assert.equal(await b.tell('open my school setup and close everything else'), 'Okay, they stay open.');
  assert.match(b.asked[0], /^Close the 2 other windows: .*\?$/);
  assert.equal(own(), 4);
  b.agent.answer = true;
  assert.equal(await b.tell('close everything else'), 'Notepad is still open, and may be asking you whether to save.');
  assert.equal(own(), 3);
});

test('a file that was tampered with starts nothing strange', (t) => {
  const file = path.join(temp(t), 'setups.json');
  fs.writeFileSync(file, JSON.stringify({ setups: [{ name: 'X', items: [
    { kind: 'program', name: 'Calc', path: 'calc.exe & del' }, { kind: 'browser', name: 'Chrome', tabs: [{ url: 'javascript:1' }, { url: 'https://ok.example/' }], profile: '../../x"' }, { kind: 'file', name: 'x', file: 'relative.txt' }, { kind: 'magic', name: 'y' }, null,
  ] }, { items: [] }, 5] }));
  const [s, more] = new Store(file).items;
  assert.equal(more, undefined);
  assert.deepEqual(s.items.map((i) => [i.kind, i.path, i.tabs?.map((x) => x.url), i.profile]), [['program', undefined, undefined, undefined], ['browser', undefined, ['https://ok.example/'], undefined]]);
  fs.writeFileSync(file, 'broken');
  assert.deepEqual(new Store(file).items, []);
});

test('a program that takes longer than anybody waits is put in its place when it comes, and not after an undo', async (t) => {
  const b = bob(t, { most: 60 }), last = { ...ITEM, name: 'Photos', exe: 'photos', title: 'Photos' };
  b.store.put('Pictures', { screens: b.d.screens, items: [ITEM, last] });
  b.d.never.add('Photos');
  b.d.start.app = async (name) => void setTimeout(() => b.d.add(name === 'Word' ? 'Letter - Word' : name, name === 'Word' ? 'winword' : 'photos', { at: { x: 7, y: 7, w: 500, h: 400 } }), name === 'Word' ? 5 : 150);
  assert.match(await b.tell('open my pictures setup'), /ready\. Photos is still starting/);
  await b.opener.waiting;
  assert.deepEqual(b.d.windows.find((w) => w.exe === 'photos').at, ITEM.at);
  b.d.windows = [];
  await b.tell('open my pictures setup');
  await b.tell('undo that');
  await sleep(250);
  assert.equal(b.d.windows.find((w) => w.exe === 'photos').at.x, 7);
});

test('all of a setup on one monitor, and a window that changes size on its way over is told once more', async (t) => {
  const b = bob(t, { screens: [SCREEN(0), SCREEN(1920, 2560, 1440, false)], skill: { monitorIn: (w) => (/left|right/.test(w) ? { by: /left|right/.exec(w)[0] } : null), screenAt: (to) => (to.by === 'right' ? { at: 1 } : { problem: 'There is no such monitor.' }) } });
  Object.assign(b.opener.times, { check: 20 });
  b.d.add('Letter - Word', 'winword');
  b.store.put('Work', { screens: b.d.screens, items: [ITEM, { ...ITEM, name: 'Slack', exe: 'slack', title: 'Slack', at: { x: 960, y: 0, w: 960, h: 1040 } }] });
  const put = b.d.input.putWindow;
  let first = true;
  b.d.input.putWindow = async (id, at) => (await put(id, first ? { ...at, w: at.w * 1.5 } : at), (first = false), true); // as with a monitor of another scale
  assert.match(await b.tell('Open my work setup on the right monitor'), /ready/);
  const at = (exe) => b.d.windows.find((w) => w.exe === exe).at;
  assert.deepEqual([at('winword'), at('slack')], [{ x: 1920, y: 0, w: 1280, h: 1400 }, { x: 3200, y: 0, w: 1280, h: 1400 }]);
  assert.equal(await b.tell('open my work setup on the left monitor'), 'There is no such monitor.');
  assert.match(await b.tell('open my gym setup on the left monitor'), /^I don’t know a setup called Gym/);
  assert.equal(b.skill.match('open YouTube on the right monitor', { spoken: true }), null);
});
