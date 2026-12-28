'use strict';
// What is new around Bob in 2.1: the list of what one can ask, questions that show their risk, buttons under
// answers, his own window with the start page, and a light look that can be read as well as the dark one.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const EventEmitter = require('events');

const dir = path.join(__dirname, '../src/renderer');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const load = (f) => import(`file://${path.join(dir, f)}`);
const soon = (ms = 20) => new Promise((r) => setTimeout(() => setImmediate(r), ms)); // also after what was put off by a turn, on a busy machine

// ---------------------------------------------------------------- the list ---
test('a slash lists everything that is there, under headings; a few letters narrow it down', async () => {
  const { palette, COMMANDS } = await load('palette.js');
  const all = palette('/', { pages: [] });
  assert.strictEqual(all.length, COMMANDS.filter((c) => !c.page).length, 'and nothing that needs a part he does not have');
  assert.deepStrictEqual(all.filter((c) => c.first).map((c) => c.group), [...new Set(all.map((c) => c.group))]);
  assert.ok(palette('/', { pages: ['web'] }).some((c) => c.page === 'web'));
  assert.deepStrictEqual(palette('/flow').map((c) => c.text), ['Draw a flowchart']);
  assert.strictEqual(palette('/graph')[0].text, 'Make a chart', 'also by what it means');
  assert.deepStrictEqual(palette('/zebra'), []);
  assert.ok(palette('').length > 3 && palette('').length <= 6, 'an empty box shows a handful');
  assert.strictEqual(palette('open my', { recent: ['open my mail'] })[0].say, 'open my mail', 'your own words come first');
  assert.deepStrictEqual(palette('open my mail', { recent: ['open my mail'] }), [], 'what is there already need not be offered');
});

test('the menu opens available tools and drafts requests for review without submitting them', async () => {
  const { capabilities } = await load('home/capabilities.js');
  const h = (tag, props, ...children) => ({
    tag, ...props, children, value: '', append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.children = kids; }, setAttribute(k, v) { this[k] = v; },
    addEventListener(k, fn) { this[k] = fn; }, focus() { this.focused = true; },
    querySelector(tag) { return this.children.find((c) => c.tag === tag); },
  });
  const drafts = [], pages = [], ui = { h, icon: () => h('svg', {}) };
  const shelf = capabilities({ pages: ['guard', 'crew'], ui, go: (name) => pages.push(name), draft: (words) => drafts.push(words) });
  const [header, filters, status, grid] = shelf.children, [, search, toggle] = header.children;
  assert.equal(grid.children.length, 2, 'no camera feature when the page did not load');
  grid.children[0].onclick();
  assert.deepStrictEqual(pages, ['guard']);
  toggle.onclick();
  assert.ok(search.focused && !filters.hidden);
  search.value = 'graph';
  search.input();
  assert.equal(status.textContent, '1 choice');
  let prevented = false;
  search.keydown({ key: 'Enter', preventDefault: () => (prevented = true) });
  assert.ok(prevented && grid.children[0].focused && !drafts.length);
  grid.children[0].onclick();
  assert.deepStrictEqual(drafts, ['Make a chart of ']);
  filters.children.find((el) => el.children[0] === 'Ask').onclick();
  assert.equal(status.textContent, '0 choices');
});

test('every line of the list does something, and has a sign', async () => {
  const { COMMANDS } = await load('palette.js'), { ICONS } = await load('icons.js');
  for (const c of COMMANDS) {
    assert.strictEqual([c.say, c.fill, c.send].filter(Boolean).length, 1, c.text);
    assert.ok(ICONS[c.icon], `${c.text}: ${c.icon}`);
    if (c.send) assert.match(c.send, /^island:[a-z]+$/);
    if (c.fill) assert.match(c.fill, / $/, 'the words of the user go on from there');
  }
  assert.strictEqual(new Set(COMMANDS.map((c) => c.text)).size, COMMANDS.length);
});

// ---------------------------------------------------------------- questions ---
test('a question shows what it risks, and its yes says what will happen', async () => {
  const { riskOf } = await load('bar.js');
  const of = (q, given) => { const r = riskOf(q, given); return [r.kind, r.yes]; };
  assert.deepStrictEqual(of('Send “See you at 6” to Dana?'), ['out', 'Send']);
  assert.deepStrictEqual(of('Permanently delete the 14 files in “Reports”?'), ['lost', 'Delete 14 files']);
  assert.strictEqual(riskOf('Permanently delete 3 files?').text, 'This can’t be undone');
  assert.deepStrictEqual(of('Buy 2 tickets for $48?'), ['money', 'Buy']);
  assert.strictEqual(of('Click “Delete account”?')[0], 'lost', 'the name of a button counts');
  assert.strictEqual(of('Save “How to delete a branch.docx”?')[0], 'plain', 'the name of a file does not');
  assert.deepStrictEqual(of('Shall I go on?'), ['plain', 'Yes, do it']);
  assert.strictEqual(of('Shall I go on?', 'money')[0], 'money', 'whoever asks may know better');
});

test('the open line shows time left without a price', async () => {
  const { callText } = await load('bar.js');
  assert.deepStrictEqual(callText({ usd: 0.12, left: 18 }), { text: 'Live', few: false, title: 'We’re talking live. About 18 minutes left.' });
  assert.strictEqual(callText({ usd: 0, left: 20 }).text, 'Live');
  assert.deepStrictEqual([callText({ usd: 0.95, left: 1 }).text, callText({ usd: 0.95, left: 1 }).few], ['1 min left', true]);
});

test('times and small sums are short enough for the bar', async () => {
  const { clockText, priceText } = await load('bar.js');
  assert.deepStrictEqual([0, 9e3, 72e3, 3723e3].map(clockText), ['0:00', '0:09', '1:12', '1:02:03']);
  assert.deepStrictEqual([0, 0.004, 0.03, 1.5].map(priceText), ['', '< 1¢', '3¢', '$1.50']);
});

// ------------------------------------------------------------ the start page ---
/** The part behind the start page, with everything around it made up. */
function part(t, { key = 'k', pages = {}, active = false, check } = {}) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-start-'));
  const talk = Object.assign(new EventEmitter(), { active, said: [], submit: (x) => talk.said.push(x) }), agent = new EventEmitter();
  const own = new Map(Object.entries(pages)), heard = {}, log = [], conf = { wakeWord: false, shortcut: 'A', budget: 1 };
  const home = {
    page: (n, h) => own.set(n, h), pages: () => [...own.keys()], tell: (p, d) => log.push(['tell', p, d]), open: (p) => log.push(['open', p]),
    ask: async (p, n, d) => own.get(p)?.[n]?.(d), window: () => ({ minimize: () => log.push(['minimize']), close: () => log.push(['close']) }),
  };
  const quit = [], ctx = {
    app: { getPath: () => at }, agent, talk, home, parts: {},
    settings: { get: (k) => conf[k], set: (p) => Object.assign(conf, p), key: () => conf.key ?? key },
    shell: { openExternal: (u) => log.push(['web', u]), openPath: async (f) => (log.push(['file', f]), ''), showItemInFolder: (f) => log.push(['folder', f]) },
    clipboard: { writeText: (x) => log.push(['copy', x]) }, windows: () => ({ island: {} }),
    send: (w, channel, d) => log.push([channel, d]), listen: (w, channel, fn) => (heard[channel] = fn),
    onSettings: () => {}, onQuit: (fn) => quit.push(fn), wake: async (o) => (log.push(['wake', o]), (talk.active = true)), rest: () => log.push(['rest']),
  };
  const api = require('../src/main/parts/start')(ctx, { check });
  t.after(() => quit.forEach((fn) => fn()));
  return { api, ctx, talk, agent, home, log, conf, heard, at, page: (n, name, d) => own.get(n)[name](d) };
}

test('what is clicked on the start page is done as if it had been said, with the window out of the way', async (t) => {
  const p = part(t);
  await p.page('start', 'run', '  What’s on my screen? ');
  assert.deepStrictEqual(p.log, [['minimize'], ['wake', { quiet: true }]]);
  assert.deepStrictEqual(p.talk.said, ['What’s on my screen?']);
  await p.page('start', 'run', '   ');
  assert.strictEqual(p.talk.said.length, 1);
  const bare = part(t, { key: '' });
  await bare.page('start', 'run', 'Hello');
  assert.deepStrictEqual([bare.log, bare.talk.said], [[['open', 'welcome']], []], 'without a key he explains himself first');
});

test('Home keeps session cost and screenshot savings even if it was closed, and resets with a new session', async (t) => {
  const { costLine } = await load('bar.js'), p = part(t);
  const report = async () => {
    const { spent } = await p.page('start', 'view');
    return costLine(spent.session, spent);
  };
  p.talk.emit('cost', 0.05);
  p.agent.emit('spent', { saved: { pictures: 3, parts: 1 } });
  p.agent.emit('spent', { saved: { pictures: 4, parts: 0 } });
  assert.deepStrictEqual(await report(), { cost: '5¢ this session', saved: '7 screenshots skipped, 1 trimmed' });
  p.talk.emit('cost', 0);
  for (const odd of [undefined, {}, { saved: null }, { saved: { pictures: 'x', parts: -1 } }]) p.agent.emit('spent', odd);
  assert.deepStrictEqual(await report(), { cost: '', saved: '' });
  p.agent.emit('spent', { saved: { pictures: 1, parts: 0 } });
  assert.strictEqual((await report()).saved, '1 screenshot skipped');
  p.talk.emit('cost', 0);
  p.agent.emit('spent', { saved: { pictures: 0, parts: 2 } });
  assert.strictEqual((await report()).saved, '2 screenshots trimmed');
  assert.doesNotMatch(read('island.js'), /\bon\('(cost|spent)'/);
  assert.match(read('home\/start.js'), /costLine\(v\.spent\.session/);
});

test('what was spent is kept by day, over sessions, and written down', async (t) => {
  const { Purse } = require('../src/main/parts/start');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-purse-')), 'spent.json');
  const p = new Purse(file), noon = new Date(2026, 5, 10, 12).getTime(), day = 864e5;
  p.count(0.02, noon - day);
  p.count(0.05, noon - day);
  p.count(0, noon); // woken again: the session counts from nothing
  p.count(0.01, noon);
  p.save();
  const back = new Purse(file).view(noon);
  assert.ok(Math.abs(back.today - 0.01) < 1e-9 && Math.abs(back.month - 0.06) < 1e-9, JSON.stringify(back));
  assert.deepStrictEqual(new Purse(file).view(noon + 40 * day), { today: 0, month: 0 });
  fs.writeFileSync(file, 'broken');
  assert.deepStrictEqual(new Purse(file).view(noon), { today: 0, month: 0 });
});

test('offers to set something up go away once it is done, or waved away, and never come for what is not there', async (t) => {
  const p = part(t, { pages: { connections: { state: () => ({ mail: [], calendar: [], apps: [] }) }, skills: { list: () => [{ name: 'x' }] } } });
  p.ctx.parts.wake = {};
  assert.deepStrictEqual((await p.page('start', 'view')).hints, ['wake', 'connections'], 'something is taught already');
  p.conf.wakeWord = true;
  p.page('start', 'hide', 'connections');
  assert.deepStrictEqual((await p.page('start', 'view')).hints, []);
  assert.ok(JSON.parse(fs.readFileSync(path.join(p.at, 'spent.json'), 'utf8')).hidden.includes('connections'), 'also after a restart');
  assert.deepStrictEqual((await part(t).page('start', 'view')).hints, []);
});

test('today holds what is going on and what still comes today, in that order, and nothing else', () => {
  const { today, undated } = require('../src/main/parts/start');
  const now = new Date(2026, 5, 10, 12).getTime(), T = (id, o) => ({ id, title: id, kind: 'reminder', on: true, done: null, next: null, live: null, ...o });
  const list = [T('list', { kind: 'todo' }), T('tomorrow', { next: now + 864e5 }), T('later', { next: now + 5e6 }), T('soon', { next: now + 5e5 }), T('off', { on: false, next: now + 1e5 }), T('done', { kind: 'todo', done: now }), T('now', { live: { state: 'running' }, next: now + 9e8 })];
  assert.deepStrictEqual(today(list, now).map((x) => x.id), ['now', 'soon', 'later']);
  assert.deepStrictEqual(undated(list).map((x) => x.id), ['list'], 'and what has no date stands apart');
});

test('the start page is there at once also when one of the others takes its time, and hears when that is ready', async (t) => {
  let answer = null;
  const p = part(t, { pages: { skills: { list: () => ({ skills: [] }) }, study: { view: () => new Promise((r) => (answer = r)) }, crew: {} } });
  p.ctx.parts.crew = { view: () => ({ ask: { id: 'a', question: 'Send it?' }, jobs: [], past: [] }) };
  p.ctx.parts.connections = { calendars: { accounts: () => [{}], list: async () => ({ events: [{ title: 'Stand-up', start: Date.now() - 1000, end: Date.now() + 5e3 }], failed: [] }) } };
  const t0 = Date.now(), first = await p.page('start', 'view');
  assert.ok(Date.now() - t0 < 900, `${Date.now() - t0} ms`);
  assert.deepStrictEqual(first.needs.map((x) => x.id), ['ask-a']);
  answer({ hasKey: true, decks: [{ name: 'Biology', all: 4 }] });
  await soon(300);
  assert.ok(p.log.some(([c, page]) => c === 'tell' && page === 'start'), 'it is told that there is more');
  const later = p.page('start', 'view');
  await soon(300);
  assert.deepStrictEqual((await later).needs.map((x) => x.id), ['ask-a', 'study']);
  assert.deepStrictEqual((await later).events.map((e) => [e.title, e.now]), [['Stand-up', true]], 'the calendar came in the background');
  assert.ok((await later).ideas.length > 3);
});

test('an account without credit stands on the start page with what helps, until something is answered again', async (t) => {
  const asked = [], answers = [{ ok: false, code: 'quota', message: 'Still nothing.' }, { ok: true }];
  const p = part(t, { check: async (key) => (asked.push(key), answers.shift()) }), needs = async () => (await p.page('start', 'view')).needs.map((x) => x.id);
  const refused = (code) => p.talk.emit('caption', { kind: 'error', text: 'x', code });
  refused('network');
  assert.deepStrictEqual(await needs(), [], 'what passes by itself is no matter for them');
  refused('quota');
  assert.deepStrictEqual(await needs(), ['credit']);
  p.page('start', 'credit');
  assert.match(p.log.find(([c]) => c === 'web')[1], /^https:\/\/platform\.openai\.com\/.*billing/);
  await assert.rejects(p.page('start', 'check'), /Still nothing/);
  assert.deepStrictEqual(await needs(), ['credit']);
  p.talk.emit('paid', { kind: 'listen', usd: 0.001 });
  assert.deepStrictEqual(await needs(), ['credit'], 'what was heard before is no sign');
  await p.page('start', 'check');
  assert.deepStrictEqual([await needs(), asked], [[], ['k', 'k']]);
  refused('auth');
  const [one] = (await p.page('start', 'view')).needs;
  assert.deepStrictEqual([one.id, one.acts[0].go, one.acts[0].part], ['refused', 'settings', 's-key']);
  p.talk.emit('paid', { kind: 'think', usd: 0.001 });
  assert.deepStrictEqual(await needs(), []);
  refused('auth');
  p.conf.key = 'another';
  assert.deepStrictEqual(await needs(), [], 'a new key starts afresh');
});

test('the week on the start page is seven days up to today, and knows no jobs when they are not kept that long', async (t) => {
  const { week } = require('../src/main/parts/start');
  const noon = new Date(2026, 5, 10, 12).getTime(), day = 864e5;
  const got = week({ '2026-06-10': 0.02, '2026-06-04': 0.5, '2026-06-03': 9 }, [{ at: noon }, { at: noon - 3600e3 }, { at: noon - day }, { at: noon, running: true }, { at: noon - 9 * day }], noon);
  assert.deepStrictEqual(got.map((x) => x.day), ['04', '05', '06', '07', '08', '09', '10'].map((d) => `2026-06-${d}`));
  assert.deepStrictEqual([got[0].usd, got[6].usd, got.map((x) => x.jobs)], [0.5, 0.02, [0, 0, 0, 0, 0, 1, 2]]);
  assert.strictEqual(week({}, null, noon)[6].jobs, null);
  const page = (days) => part(t, { pages: { history: { list: () => ({ days, jobs: [{ id: 1, at: Date.now(), text: 'a', did: [] }] }) } } }).page('start', 'view');
  assert.deepStrictEqual([(await page(7)).week[6].jobs, (await page(1)).week[6].jobs], [1, null]);
});

test('the window hears of the job he is on, how far it is and what it cost, and that it is over', async (t) => {
  const p = part(t), now = () => p.page('start', 'now');
  assert.strictEqual(now(), null);
  p.talk.emit('cost', 0.05);
  p.agent.emit('begin', { text: 'Find a flight' });
  p.talk.emit('plan', { steps: ['Look', 'Book'], at: 2 });
  p.talk.emit('cost', 0.08);
  p.talk.emit('jobs', { items: [{ id: 1, title: 'Find a flight', state: 'running' }, { id: 2, title: 'Write to Ana', state: 'waiting' }] });
  const { title, plan, usd, others } = now();
  assert.deepStrictEqual([title, plan, usd.toFixed(2), others], ['Find a flight', { steps: ['Look', 'Book'], at: 2 }, '0.03', [{ id: 2, title: 'Write to Ana', state: 'waiting' }]]);
  assert.strictEqual(p.log.findLast(([c, page]) => c === 'tell' && page === 'home')[2].now.title, 'Find a flight');
  p.talk.emit('jobs', { items: [] });
  p.agent.emit('finished');
  assert.strictEqual(now(), null);
});

test('Ctrl+K finds by the beginning of a name first, then by what else it is called', async () => {
  const { rank } = await load('home/find.js');
  const list = [{ text: 'Mouse speed', words: 'pointer cursor' }, { text: 'Your files', words: 'documents mouse' }, { text: 'Share the mouse' }, { text: 'What I’ve learned' }];
  assert.deepStrictEqual(rank(list, 'mouse').map((x) => x.text), ['Mouse speed', 'Share the mouse', 'Your files']);
  assert.deepStrictEqual(rank(list, "i've").map((x) => x.text), ['What I’ve learned'], 'whatever apostrophe is typed');
  assert.deepStrictEqual([rank(list, 'zebra'), rank(list, ' ')], [[], []]);
  // Enter does the first thing in the list at once, so what cannot be taken back is found by its own name only.
  const forget = /text: '(Forget the last hour)', words: '([^']*)'/.exec(fs.readFileSync(path.join(__dirname, '../src/renderer/home/find.js'), 'utf8'));
  for (const word of ['delete', 'wipe', 'private', 'seen']) assert.deepStrictEqual(rank([{ text: forget[1], words: forget[2] }], word), [], word);
});

// --------------------------------------------------- buttons under an answer ---
test('an answer about a file he made can open it, and only what an answer offered can be opened', async (t) => {
  const p = part(t), file = path.join(os.tmpdir(), 'shot.png');
  p.heard['island:open'](file);
  p.heard['island:open']('https://example.com/');
  assert.deepStrictEqual(p.log, [], 'nothing was offered yet');
  p.talk.emit('made', { file });
  p.talk.emit('caption', { kind: 'done', text: 'Saved the screenshot.' });
  await soon();
  const [channel, { kind, acts }] = p.log[0];
  assert.deepStrictEqual([channel, kind, acts.map((a) => a.label)], ['caption', 'acts', ['Open', 'Show in folder']]);
  p.log.length = 0;
  p.heard['island:open'](file);
  p.talk.emit('caption', { kind: 'done', text: 'Here it is.', acts: [{ label: 'Open', send: 'island:open', data: 'https://example.com/a' }, { label: 'Odd', send: 'island:open', data: 'javascript:alert(1)' }] });
  p.heard['island:open']('https://example.com/a');
  p.heard['island:open']('javascript:alert(1)');
  assert.deepStrictEqual(p.log, [['file', file], ['web', 'https://example.com/a']]);
});

test('a job that can be taken back offers it on the spot', async (t) => {
  let undone = null;
  const p = part(t, { pages: { history: { list: () => ({ jobs: [{ id: 7, at: Date.now(), text: 'Tidy up', did: ['Moved 3 files'], undo: true }] }), turn: ({ id }) => ((undone = id), 'All back where it was.') } } });
  const told = [];
  p.talk.on('caption', (c) => told.push(c.text));
  p.agent.emit('finished', {});
  await soon(1350);
  const acts = p.log.find(([c, d]) => c === 'caption' && d.kind === 'acts')?.[1].acts;
  assert.deepStrictEqual(acts, [{ label: 'Undo', send: 'island:undo', data: 7 }]);
  await p.heard['island:undo'](7);
  assert.deepStrictEqual([undone, told], [7, ['All back where it was.']]);
});

// ---------------------------------------------------------------- the window ---
test('settings, start and introduction are pages of the one window', () => {
  const main = fs.readFileSync(path.join(__dirname, '../src/main/main.js'), 'utf8');
  assert.match(main, /const openSettings = \(\) => home\.open\(settings\.key\(\) && settings\.get\('onboarded'\) \? 'settings' : 'welcome'\)/);
  assert.match(main, /e\.sender !== home\?\.window\(\)\?\.webContents\) throw/, 'the key can be set from there and from nowhere else');
  assert.doesNotMatch(main, /makeWindow\('settings'/);
  for (const f of ['start', 'welcome']) assert.match(read(`home/${f}.js`), /export async function mount\(el, \{ call, on, ui/);
  for (const f of ['home.js', 'home/start.js', 'home/welcome.js', 'home/kit.js']) assert.doesNotMatch(read(f), /innerHTML|insertAdjacentHTML/, `${f}: what is shown goes in as text`);
});

test('nothing said to the user shouts, and nothing moves for longer than a blink', () => {
  for (const f of ['home/start.js', 'home/welcome.js', 'home/kit.js', 'palette.js', 'island.html', 'settings.html', 'home.html']) {
    const said = f.endsWith('.html') ? [...read(f).replace(/<!--[\s\S]*?-->/g, '').matchAll(/>([^<]+)</g)] : [...read(f).replace(/^\s*\/\/.*$|\/\*[\s\S]*?\*\//gm, '').matchAll(/'((?:[^'\\\n]|\\.)*)'/g)];
    for (const [, words] of said) assert.doesNotMatch(words, /[a-z]!/i, `${f}: ${words}`);
  }
  for (const f of ['island.css', 'home.css', 'home/kit.css', 'settings.css', 'panel.css']) {
    for (const [, all] of read(f).matchAll(/transition: ([^;]+);/g)) for (const [, s] of all.matchAll(/(?<![\w.-])(\d*\.?\d+)s\b/g)) assert.ok(Number(s) <= 0.3, `${f}: ${all}`);
  }
});

// ------------------------------------------------------------ can it be read? ---
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const bright = (c) => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);
const contrast = (a, b) => ((x, y) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05))(bright(a), bright(b));
const over = (a, b, part) => a.map((v, i) => v * part + b[i] * (1 - part));

test('every word can be read, dark and light, on every ground it stands on', async () => {
  const { THEMES } = await load('themes.js'), css = read('theme.css'), panel = read('panel.css');
  const [dark, day] = css.split(":root[data-look='light']"), glassDay = panel.split("data-look='light'")[1];
  for (const [look, part, glass] of [['dark', dark, panel], ['light', day, glassDay]]) {
    const token = (n) => rgb((new RegExp(`--${n}: (#[0-9a-f]{6})`).exec(part) || new RegExp(`--${n}: (#[0-9a-f]{6})`).exec(dark))[1]);
    const fill = (n) => { const [, r, g, b, a] = new RegExp(`--${n}: rgba\\((\\d+), (\\d+), (\\d+), ([\\d.]+)\\)`).exec(part); return (under) => over([r, g, b].map(Number), under, Number(a)); };
    const slab = rgb(/linear-gradient\(180deg, (#[0-9a-f]{6})/.exec(glass)[1]);
    const grounds = { sheet: token('ink-2'), ground: token('ink'), slab, card: fill('fill')(token('ink-2')), pressed: fill('fill-2')(token('ink-2')) };
    for (const [on, ground] of Object.entries(grounds)) for (const t of ['cream', 'dust', 'coral', 'mint', 'amber']) {
      const c = contrast(token(t), ground);
      assert.ok(c >= 4.5, `${look}: ${t} on ${on} is ${c.toFixed(2)}`);
    }
    assert.ok(contrast(token('on-key'), token('key')) >= 7, `${look}: the main button`);
    assert.ok(contrast([255, 255, 255], token('danger')) >= 4.5, `${look}: the red one`);
    const [, share, other] = /--tint: color-mix\(in srgb, var\(--bob\) (\d+)%, (white|#[0-9a-f]{6})/.exec(part);
    for (const { name, a } of THEMES) {
      const tint = over(rgb(a), other === 'white' ? [255, 255, 255] : rgb(other), share / 100);
      for (const on of ['sheet', 'slab', 'card']) assert.ok(contrast(tint, grounds[on]) >= 4.5, `${look}: ${name} as writing on ${on} is ${contrast(tint, grounds[on]).toFixed(2)}`);
    }
  }
});

test('the look that is chosen is taken at once, and otherwise Windows decides', async (t) => {
  const real = globalThis.document, media = globalThis.matchMedia;
  t.after(() => Object.assign(globalThis, { document: real, matchMedia: media }));
  const day = { matches: false }, root = { dataset: {}, style: { setProperty() {} } };
  Object.assign(globalThis, { document: { documentElement: root }, matchMedia: () => day });
  const { applyTheme, isLight } = await import(`file://${path.join(dir, 'themes.js')}?look`);
  const look = () => root.dataset.look;
  assert.strictEqual(look(), 'dark');
  applyTheme('#FFB020', 'light');
  assert.ok(look() === 'light' && isLight(), 'though Chromium still says dark');
  applyTheme('#62BDFF');
  assert.strictEqual(look(), 'light', 'another colour changes nothing about that');
  applyTheme('#62BDFF', 'auto');
  assert.strictEqual(look(), 'dark');
  day.matches = true;
  applyTheme('#62BDFF');
  assert.strictEqual(look(), 'light');
});

test('the books say what the money went on', async (t) => {
  const { Purse } = require('../src/main/parts/start');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-purse-')), 'spent.json');
  const p = new Purse(file), noon = new Date(2026, 5, 10, 12).getTime(), day = 864e5;
  p.note('listen', 0.04, noon - 8 * day);
  p.note('listen', 0.02, noon - day);
  p.note('think', 0.05, noon);
  p.note('listen', 0.01, noon);
  p.save();
  const back = new Purse(file), whole = (n) => back.where(n, noon).map((x) => [x.kind, Math.round(x.usd * 100)]);
  assert.deepStrictEqual([whole(1), whole(7), whole('month')], [[['think', 5], ['listen', 1]], [['think', 5], ['listen', 3]], [['listen', 7], ['think', 5]]]);
});

test('past the sum for a day he goes the cheapest way, says so once, and gives way when asked', async (t) => {
  const p = part(t, { active: true }), said = [];
  Object.assign(p.conf, { easyAfter: 0.5 });
  p.talk.state = 'ready';
  p.talk.on('caption', (c) => said.push(c));
  p.talk.emit('cost', 0.3);
  assert.equal(p.ctx.settings.sparing, false);
  p.agent.running = true;
  p.talk.emit('cost', 0.52);
  assert.deepStrictEqual([p.ctx.settings.sparing, said.length], [true, 0], 'not in the middle of a job');
  p.agent.running = false;
  p.talk.emit('cost', 0.53);
  p.talk.emit('cost', 0.54);
  assert.equal(said.length, 1);
  assert.match(said[0].text, /^That’s 53 cents today/);
  assert.equal((await p.page('start', 'view')).easy, true);
  p.heard['island:full']();
  assert.equal(p.ctx.settings.sparing, false);
  p.talk.emit('cost', 0.9);
  assert.equal(p.ctx.settings.sparing, false, 'for the rest of the day');
  const off = part(t, { active: true });
  off.talk.emit('cost', 5);
  assert.equal(off.ctx.settings.sparing, false, 'switched off');
});
