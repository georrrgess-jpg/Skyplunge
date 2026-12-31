'use strict';
// Bob's window in 3.9: a start page that says what waits, what comes today and what would fit now, what the page
// "Privacy" says about this moment, what is new, and that all of it leads somewhere.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const { needs, agenda, headline, ideas, IDEAS } = require('../src/main/day');

const dir = path.join(__dirname, '../src/renderer');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const load = (f) => import(`file://${path.join(dir, f)}`);
const H = 3600e3, D = 24 * H, now = new Date(2026, 5, 10, 9).getTime(); // a Wednesday morning
const all = { hasKey: true, crew: { ask: null, jobs: [], past: [] }, rules: { runs: [] }, study: { hasKey: true, decks: [] }, connections: { mail: [], calendar: [], apps: [] }, tasks: [] };

// -------------------------------------------------------- what needs them ---
test('nothing waits when all is well, and also when none of the pages is there', () => {
  assert.deepStrictEqual(needs(all, now), []);
  assert.deepStrictEqual(needs({ hasKey: true }, now), []);
  assert.deepStrictEqual(needs({}, now).map((x) => x.id), ['key'], 'without a key that is the first thing');
});

test('what waits stands in the order of how pressing it is, each with a way to deal with it on the spot', () => {
  const got = needs({ ...all,
    crew: { ask: { id: 'a1', question: 'Send this mail to Dana?' }, jobs: [{ id: 'j1', state: 'yours', title: 'Book a table', step: 'sign in at the page' }, { id: 'j2', state: 'running', title: 'x' }], past: [] },
    rules: { runs: [{ id: 'r1', name: 'Invoices', at: now - H, state: 'asking', shown: { name: 'INV-7.pdf' } }] },
    tasks: [{ id: 't1', title: 'Call Ana', on: true, rang: now - 20 * 60e3 }],
  }, now);
  assert.deepStrictEqual(got.map((x) => x.id), ['ask-a1', 'yours-j1', 'rang-t1', 'rule-r1']);
  assert.deepStrictEqual(got[0].acts.map((a) => a.call), [['crew', 'answer', { id: 'a1', yes: true }], ['crew', 'answer', { id: 'a1', yes: false }]]);
  assert.match(got[1].sub, /^Your turn: sign in/);
  assert.match(got[2].sub, /20 minutes ago/);
  for (const x of got) assert.ok(x.acts.length && x.acts.every((a) => a.label && (a.go || a.call)), x.id);
});

test('what did not work out is offered again for a day, and what is long past is left alone', () => {
  const failed = { id: 'p1', state: 'failed', title: 'Compare laptops', line: 'the page did not answer', over: now - H };
  const [one] = needs({ ...all, crew: { past: [failed] } }, now);
  assert.deepStrictEqual([one.sub, one.acts[0].call], ['The page did not answer.', ['crew', 'again', 'p1']]);
  assert.deepStrictEqual(needs({ ...all, crew: { past: [{ ...failed, over: now - 2 * D }] }, rules: { runs: [{ id: 'r', name: 'x', at: now - 9 * D, state: 'failed' }] } }, now), []);
  const two = needs({ ...all, crew: { past: [failed, { ...failed, id: 'p2' }] } }, now)[0];
  assert.strictEqual(two.title, '2 jobs did not work out');
  assert.ok(!two.acts.some((a) => a.call), 'which of them to try again is chosen in the Workshop');
});

test('an account that shut him out, cards that are due and a task that was missed are there, and no more than four things at once', () => {
  const s = { ...all, connections: { mail: [{ id: 'm', name: 'Work mail', trouble: 'The password was refused' }], calendar: [], apps: [] },
    study: { hasKey: true, decks: [{ name: 'Biology', all: 12, exam: { days: 3, text: 'on Saturday' } }, { name: 'Old', all: 0 }] },
    tasks: [{ id: 't', title: 'Morning news', on: true, last: { how: 'missed', at: now - 2 * H } }, { id: 'u', title: 'Older', on: true, last: { how: 'failed', at: now - 3 * D } }] };
  const got = needs(s, now);
  assert.deepStrictEqual(got.map((x) => x.id), ['task-t', 'link-m', 'study']);
  assert.match(got[2].title, /^12 cards are due/);
  assert.match(got[2].sub, /Biology, exam on Saturday/);
  for (const trouble of ['Gmail did not answer in time. Try again in a moment.', 'I could not reach Gmail. Check your internet connection and try again.']) assert.deepStrictEqual(needs({ ...all, connections: { mail: [{ id: 'm', name: 'Work mail', trouble }] } }, now), [], 'a hiccup is nothing for them to do');
  const many = needs({ ...s, hasKey: false, crew: { ask: { id: 1, question: 'Go on?' }, past: [{ id: 'p', state: 'failed', title: 'x', over: now }] } }, now);
  assert.deepStrictEqual([many.length, many.at(-1).more], [4, 2], 'and the last one says how many more there are');
});

// ------------------------------------------------------------------ today ---
test('of the calendar only what is still to come or going on today is shown, and the head of the page says it in one line', () => {
  const at = (h, title, o) => ({ title, start: new Date(2026, 5, 10, h).getTime(), end: new Date(2026, 5, 10, h + 1).getTime(), ...o });
  const events = agenda([at(7, 'Over'), at(8, 'Going on', { end: new Date(2026, 5, 10, 11).getTime() }), at(14, 'Later', { place: 'Room 2' }), { ...at(0, 'Holiday'), allDay: true }, { title: 'Tomorrow', start: now + D, end: now + D + H }], now + 60e3);
  assert.deepStrictEqual(events.map((e) => [e.title, e.now]), [['Going on', true], ['Later', false], ['Holiday', false]]);
  assert.strictEqual(events[1].place, 'Room 2');
  const clock = (t) => `${new Date(t).getHours()}h`;
  assert.strictEqual(headline(events, [{ title: 'Call Ana', next: now + H }], now + 60e3, clock), '2 events and 1 task still to come today. Next: Call Ana, 10h.');
  assert.strictEqual(headline([], [], now), '', 'and says nothing when there is nothing');
});

// ------------------------------------------------------------ suggestions ---
const job = (text, at, o) => ({ text, at, outcome: 'done', ...o });
test('what one often asks at this hour comes first among the suggestions, and says so', () => {
  const jobs = [1, 2, 3].map((d) => job('What’s new in the football?', now - d * D)).concat([1, 2, 3].map((d) => job('Turn on dark mode', now - d * D + 11 * H)));
  const got = ideas({ pages: ['widgets'], jobs }, now);
  assert.deepStrictEqual([got[0].text, got[0].why], ['What’s new in the football?', 'You often ask for this about now']);
  assert.ok(got.findIndex((x) => x.text === 'Turn on dark mode') > 0);
});

test('nothing is suggested that was just done, that failed, or that needs a part that is not there', () => {
  const texts = (s, at = now) => ideas(s, at).map((x) => x.text);
  assert.ok(!texts({ pages: [], jobs: [job('Open my mail please', now - H), job('Open my mail please', now - D)] }).includes('Open my mail please'), 'an hour ago is enough');
  assert.ok(!texts({ pages: [], jobs: [job('Fly me to the moon', now - D, { outcome: 'failed' }), job('Fly me to the moon', now - 2 * D, { outcome: 'failed' })] }).includes('Fly me to the moon'));
  const bare = texts({ pages: [] });
  for (const [, text, , page] of IDEAS) if (page) assert.ok(!bare.includes(text), text);
  assert.ok(!bare.includes('Start my day'));
  assert.ok(texts({ pages: ['widgets'] }).includes('Start my day'), 'in the morning');
  assert.ok(!texts({ pages: ['widgets'] }, now + 6 * H).includes('Start my day'), 'but not in the afternoon');
});

test('a meeting that is about to begin beats everything, and every suggestion says why it is there', () => {
  const got = ideas({ pages: ['widgets'], events: [{ title: 'Stand-up', start: now + 10 * 60e3, end: now + H }], skills: [{ name: 'weekly invoice', runs: 0 }], setups: [{ name: 'School' }], mail: true }, now);
  assert.strictEqual(got[0].text, 'Start a meeting');
  assert.ok(['Which of my mails need an answer?', 'Open my School setup', 'Do my weekly invoice'].every((x) => got.some((g) => g.text === x)), got.map((x) => x.text).join(' | '));
  assert.ok(got.every((x) => x.why && x.why.length < 60) && new Set(got.map((x) => x.text)).size === got.length);
});

test('other things to try stand there on another day', () => {
  const at = (d) => ideas({ pages: [] }, now + 5 * H + d * D).slice(0, 3).map((x) => x.text).join();
  assert.strictEqual(new Set([0, 1, 2].map(at)).size, 3);
});

// ------------------------------------------------------- the pages behind ---
function privacy(conf = {}, { talk = {}, pages = {} } = {}) {
  let own = null;
  const told = [], t = Object.assign(new EventEmitter(), { active: false, muted: false, dozing: false }, talk);
  const ctx = {
    talk: t, agent: { running: false }, settings: { get: (k) => conf[k] }, shell: { openExternal: (u) => told.push(u) }, onSettings: (fn) => (own.changed = fn),
    home: { page: (n, h) => (own = h), pages: () => Object.keys(pages), ask: async (p, n) => pages[p]?.[n]?.(), tell: (p) => told.push(p) },
  };
  require('../src/main/parts/privacy')(ctx);
  return { own, talk: t, told, ctx };
}

test('the page about privacy says what the microphone does at this very moment', async () => {
  const ear = async (conf, talk) => (await privacy(conf, { talk }).own.view()).ear;
  assert.deepStrictEqual([await ear({}, {}), await ear({ wakeWord: true }, {}), await ear({}, { active: true }), await ear({}, { active: true, muted: true }), await ear({}, { active: true, dozing: true })], ['off', 'name', 'on', 'muted', 'name']);
  const p = privacy({});
  p.talk.emit('state');
  assert.deepStrictEqual(p.told, ['privacy'], 'and hears when that changes');
});

test('it counts what is kept, and leaves out what this Bob does not have', async () => {
  const v = await privacy({ rewindDays: 14, keepUndo: 30, approval: 'risky' }, { pages: { memory: { list: () => ({ items: [1, 2] }) }, history: {}, connections: { state: () => { throw new Error('no'); } } } }).own.view();
  assert.deepStrictEqual([v.memory, v.history, v.files, v.rewind, v.connections], [{ on: true, count: 2 }, { days: 30 }, false, false, { count: null }]);
});

test('the page about privacy says whether what is typed goes out', async () => {
  const at = async (conf, cloud) => {
    const pages = { writing: {} }, p = privacy(conf, { pages });
    p.ctx.parts = { writing: { options: () => ({ cloud }) } };
    return (await p.own.view()).writing;
  };
  assert.deepStrictEqual([await at({}, true), await at({ suggest: true }, true), await at({ suggest: true }, false)], [{ on: false, cloud: true }, { on: true, cloud: true }, { on: true, cloud: false }]);
  assert.strictEqual((await privacy({}).own.view()).writing, false);
});

test('everything new is shown with a sign that exists and leads to a page that exists', async () => {
  const { NEWS } = await load('home/news-list.js'), { ICONS } = await load('icons.js'), frame = read('home.js');
  assert.ok(NEWS.length >= 5);
  for (const x of NEWS) {
    assert.ok(ICONS[x.icon], x.icon);
    if (x.page) assert.ok(frame.includes(`name: '${x.page}'`), x.page);
    assert.ok(x.text.length < 170 && /[.]$/.test(x.text), x.title);
  }
  for (const n of ['start', 'news', 'privacy']) for (const [, icon] of read(`home/${n}.js`).matchAll(/(?:sign|mark)\('([a-z]+)'\)/g)) assert.ok(ICONS[icon], `${n}: ${icon}`);
  const signs = new Set([...fs.readFileSync(path.join(__dirname, '../src/main/day.js'), 'utf8').matchAll(/icon: '([a-z]+)'|put\('([a-z]+)'/g)].map((m) => m[1] || m[2]).concat(IDEAS.map(([i]) => i)));
  for (const icon of signs) assert.ok(ICONS[icon], icon);
});

test('settings, what is new and privacy stand below the list, where they are always in sight', () => {
  const frame = read('home.js');
  for (const n of ['settings', 'news', 'privacy']) assert.match(frame, new RegExp(`name: '${n}'[^\\n]*foot: true`));
  assert.match(read('home.html'), /<\/nav>\s*<div id="pins"/);
});

test('what cannot be taken back is asked about first, in place, with the harmless answer where the first press was', () => {
  const kit = read('home/kit.js');
  assert.match(kit, /export (?:const|function) sure\b/);
  assert.match(kit, /Escape/);
  for (const [f, what] of [['history', "call('clear')"], ['memory', "call('clear')"], ['learned', "call('clear')"], ['rewind', "call('clear')"], ['files', "call('rebuild')"], ['study', "call('remove', d.id)"], ['connections', "call('disconnect'"]]) {
    const js = read(`home/${f}.js`), at = js.indexOf(what), from = js.lastIndexOf('ui.sure(', at);
    assert.ok(from > 0 && at - from < 420, `${f}: ${what} is asked about like everywhere else`);
  }
});

// ----------------------------------------------------------------- Ctrl K ---
const { seek } = require('../src/main/seek');
const OWN = {
  history: { list: () => ({ jobs: [{ id: 2, at: now, text: 'Compare dishwashers', said: 'Found three', did: [] }, { id: 1, at: now - D, text: 'Compare dishwashers', did: [] }, { id: 3, at: now, text: 'x', running: true, did: [] }] }) },
  memory: { list: () => ({ items: [{ id: 1, text: 'The dishwasher is from 2019' }] }) },
  learned: { list: () => ({ corrections: [{ id: 1, ask: 'Buy dishwasher tabs', said: 'The big pack' }] }) },
  skills: { list: () => ({ skills: [{ name: 'weekly invoice' }] }) },
  files: { search: (q) => [{ id: 7, name: `Manual ${q}.pdf`, place: 'Documents' }] },
  rewind: { search: () => { throw new Error('switched off'); } },
  spaces: { list: () => new Promise(() => {}) }, // never answers
};
const everything = { ask: async (p, n, d) => OWN[p][n](d), pages: Object.keys(OWN), tasks: [{ id: 't', title: 'Empty the dishwasher', when: 'at 5 PM', prompt: '' }, { id: 'u', title: 'Dishwasher salt', done: 5 }], slow: 40 };

test('Ctrl K finds what is theirs as well: tasks, files, what he did and what he knows', async () => {
  const got = await seek('dishw', everything), names = got.map((g) => g.name);
  assert.deepStrictEqual(names, ['Tasks', 'Your files', 'What I did', 'What I know']);
  const [tasks, files, did, know] = got.map((g) => g.items);
  assert.deepStrictEqual(tasks.map((x) => x.text), ['Empty the dishwasher'], 'and what is done is over');
  assert.deepStrictEqual(files[0].call, ['files', 'open', 7]);
  assert.deepStrictEqual([did.length, did[0].go, did[0].find], [1, 'history', 'Compare dishwashers'], 'the same wish only once');
  assert.deepStrictEqual(know.map((x) => x.go), ['memory', 'learned']);
});

test('what Ctrl K finds wears the sign of the page it stands on', async () => {
  const table = new Map([...read('home.js').matchAll(/\{ name: '(\w+)', title: '[^']+', icon: '(\w+)'/g)].map((m) => [m[1], m[2]]));
  const full = { history: { list: () => ({ jobs: [{ text: 'blue one', at: 1 }] }) }, memory: { list: () => ({ items: [{ text: 'blue two' }] }) }, learned: { list: () => ({ corrections: [{ said: 'blue three' }] }) }, skills: { list: () => ({ skills: [{ name: 'blue four' }] }) },
    spaces: { list: () => ({ setups: [{ id: 1, name: 'blue five' }] }) }, study: { view: () => ({ decks: [{ name: 'blue six' }] }) }, sheets: { view: () => ({ sheets: [{ id: 's', title: 'blue nine' }] }) }, rules: { view: () => ({ rules: [{ name: 'blue seven' }] }) }, rewind: { search: () => [{ id: 1, title: 'blue eight' }] } };
  const got = (await seek('blue', { ask: async (p, n, d) => full[p][n](d), pages: Object.keys(full), tasks: [] })).flatMap((g) => g.items);
  assert.strictEqual(got.length, 9);
  for (const x of got) assert.strictEqual(x.icon, table.get(x.go || x.call[0]), x.text);
});

test('the letters that were found stand where they stood: marked by tone, not by weight or room', () => {
  const rule = read('home.css').match(/^\.hit-line mark \{([^}]*)\}/m)[1];
  for (const need of ['padding: 0', 'margin: 0', 'font-weight: inherit']) assert.ok(rule.includes(need), need);
});

test('a few choices on the introduction take back all that they set', async () => {
  const js = read('home/easier.js'), few = [...js.matchAll(/^  \['[^']+', \{ ([^}]+) \}, \{ ([^}]+) \}/gm)];
  const names = (x) => [...x.matchAll(/(\w+):/g)].map((m) => m[1]);
  assert.strictEqual(few.length, 5);
  for (const [, on, off] of few) assert.deepStrictEqual(names(off), names(on));
});

test('a page that is broken, switched off or slow does not hold up the rest, and a single letter asks nobody', async () => {
  const t0 = Date.now(), got = await seek('invoice', everything);
  assert.ok(Date.now() - t0 < 1000 && got.some((g) => g.name === 'Skills, setups and rules'));
  assert.deepStrictEqual(await seek('a', { ask: () => assert.fail('asked'), pages: ['history'] }), []);
  const asked = [];
  await seek('ab', { ask: async (p, n) => void asked.push(`${p}.${n}`), pages: ['files', 'rewind', 'history'], slow: 5 });
  assert.deepStrictEqual(asked, ['history.list'], 'the big ones begin with three letters');
});

// --------------------------------------------------------------- settings ---
test('the settings are grouped so that none is a long wall, and every one is explained', () => {
  const html = read('settings.html'), sections = [...html.replace(/<section id="s-easier">.*\n/, '').matchAll(/<section id="([\w-]+)"[^>]*>([\s\S]*?)<\/section>/g)].map(([, id, body]) => ({ id, body, cards: body.split('class="card"').slice(1).map((c) => c.match(/class="(?:line|stack)"/g)?.length || 0) }));
  assert.ok(sections.length >= 9 && sections.length <= 11, `${sections.length}`); // and the one for accessibility, which test/shell.test.js looks at
  for (const s of sections) {
    assert.ok(s.cards.every((rows) => rows <= 7), `${s.id} has ${s.cards}`);
    assert.match(s.body, /<p class="lead">[^<]{20,130}\.<\/p>/, `${s.id} says in a sentence what it is about`);
    for (const [, row] of s.body.matchAll(/<(?:div|label) class="(?:line|stack)"[^>]*><span>([\s\S]*?)<\/span>/g)) assert.ok(/<small/.test(row) || row === 'Do I hear you?', `${s.id}: ${row}`);
  }
  assert.match(read('settings.css'), /\.lead \{(?![^}]*display: none)/, 'and that sentence can be seen');
  const js = read('settings.js');
  for (const { id } of sections) assert.ok(js.includes(`'${id}': [`), `${id} has a sign`);
});

test('every switch in the settings is told as a switch, on or off, to those who listen to the page', () => {
  const html = fs.readFileSync(path.join(__dirname, '../src/renderer/settings.html'), 'utf8'), all = html.match(/<input[^>]*class="switch"[^>]*>/g);
  assert.ok(all.length >= 20);
  assert.deepEqual(all.filter((x) => !/role="switch"/.test(x) || !/type="checkbox"/.test(x)), []);
});

test('a setting that could not be saved says so, a sum outside its limits too, and a search without a find leads on', () => {
  const js = read('settings.js');
  assert.match(js, /async function save\(patch, said\) \{\s*const error = await set\(patch\);\s*if \(error \|\| said\) toast\(error \|\| said\);/);
  assert.doesNotMatch(js, /on(?:click|change) = \(e?\) => \(?set\(/, 'none of them fails without a word');
  for (const id of ['budget', 'easyAfter', 'talkLimit']) assert.match(js, new RegExp(`sum\\('${id}', `));
  const cash = new Function(`return ${/const cash = (.*);/.exec(js)[1]}`)();
  assert.deepStrictEqual([0.1, 1, 2.5, 100].map(cash), ['$0.10', '$1', '$2.50', '$100'], 'money is written as money');
  assert.match(js, /'Search everywhere',[^\n]*'seek'/);
  assert.match(js, /nearest\(words\)\.map/, 'and names settings that come near');
  assert.match(read('settings.html'), /<\/div>\s*<div id="none" role="status" hidden>/, 'in the wide column, not in the one of the list');
  assert.match(read('home.js'), /addEventListener\('seek'/);
});

test('in the settings one list has words, choices stay in one piece, and what is not found leads to what is near', () => {
  const css = read('settings.css'), ez = read('settings-easier.css'), js = read('settings.js');
  assert.match(read('home.js'), /narrow = \(\) => [^\n]{0,80}'settings'[\s\S]{0,200}function rail\(\) \{\s*const on = narrow\(\);[\s\S]{0,160}classList\.toggle\('rail', on\)/, 'the pages step back to their signs');
  assert.doesNotMatch(ez, /\.seg \{[^}]*flex-wrap: wrap/, 'a row of choices is never torn');
  assert.match(js, /if \(none\) \$\('none'\)\.replaceChildren\(nothing\(/);
  assert.match(js, /slice\(0, 3\);\s*return picked\.length/, 'three near ones');
  assert.doesNotMatch(js, /Remove my key'\)\), \d+\)/, 'nobody is hurried while his key is at stake');
});

test('in the settings the sample stays in sight, lists look like the choices beside them, and a line of help is short', () => {
  const css = read('settings.css'), ez = read('settings-easier.css');
  assert.match(ez, /\.ez-sample, \.ez-caption:not\(\[data-off='true'\]\) \{ position: sticky;/);
  assert.match(ez, /scroll-margin-top: 200px/, 'what the keyboard reaches does not lie under the sample');
  assert.match(css, /#settings select\.input \{ background-color: var\(--fill-2\)/);
  assert.match(css, /#settings select\.input:focus-visible \{ box-shadow: inset 0 0 0 1\.5px var\(--tint\)/, 'and still shows where the keyboard is');
  for (const [, words] of read('settings.html').matchAll(/<small[^>]*>([^<]+)/g)) assert.ok(words.length < 125, words);
});

test('whether there is a newer Bob stands in the settings, with the switch for looking', () => {
  const html = read('settings.html'), { DEFAULTS } = (() => {
    const M = require('module'), load = M._load;
    M._load = function (n, ...a) { return n === 'electron' ? { app: { getPath: () => '/tmp' }, safeStorage: {} } : load.call(this, n, ...a); };
    try { return require('../src/main/settings'); } finally { M._load = load; }
  })();
  for (const id of ['updates', 'versionAct', 'versionSaid', 'versionHelp', 'whatsNew', 'whatGoes']) assert.ok(html.includes(`id="${id}"`), id);
  assert.strictEqual(DEFAULTS.updates, true);
});

test('the search of the settings takes what is typed: no handler for keys gives back false', () => {
  for (const f of fs.readdirSync(dir).concat(fs.readdirSync(path.join(dir, 'home')).map((x) => `home/${x}`)).filter((x) => x.endsWith('.js'))) {
    // onkeydown = (e) => cond && fn() is false for every other key, and false cancels it
    assert.doesNotMatch(read(f), /\.on(?:keydown|keypress|beforeinput|wheel|mousedown) = \(?\w*\)? => (?!\{|e\.preventDefault)[^;]*&&/, f);
  }
});

test('the welcome is three steps: the key, how to talk to him, a first try', () => {
  // The three ways he answers are called the same in the welcome and in the settings.
  const ways = [.../id="voice".*?<\/div>/.exec(fs.readFileSync(path.join(__dirname, '../src/renderer/settings.html'), 'utf8'))[0].matchAll(/data-v="(\w+)">([^<]+)/g)].map((m) => [m[1], m[2]]);
  for (const [v, word] of ways) assert.ok(fs.readFileSync(path.join(__dirname, '../src/renderer/home/welcome.js'), 'utf8').includes(`['${v}', '${word}']`), word);
  const js = read('home/welcome.js');
  assert.match(js, /const STEPS = \[key, talking, tryOut\];/);
  for (const need of ['Hi, I’m Bob.', 'I ask before I send, buy or delete anything', 'creditPage', 'keysPage', '“Hey Bob”', 'Esc+Esc', 'How I answer']) assert.ok(js.includes(need), `${need} is still told`);
  const css = read('home.css'), steps = /^\.steps \{([^}]*)\}/m.exec(css)[1];
  assert.doesNotMatch(steps, /justify-content: center/, 'the heading and the buttons do not wander from step to step');
  assert.doesNotMatch(css, /\.welcome:has\(\.steps-in\)/, 'nor does the picture above change its size');
  assert.match(css, /^\.stepIn \{ min-height: min\(/m);
});

test('the welcome offers more ease once, above every step, and switching a choice off takes back all it switched on', async () => {
  const js = read('home/welcome.js');
  assert.strictEqual(js.match(/easierHere\(/g).length, 1);
  assert.doesNotMatch(js, /Make me easier|s-easier/, 'no second way, and none that leads out of the introduction');
  assert.match(js, /way, easierHere\(ui, s\), inner/, 'it stands outside of what changes from step to step');
  const { FEW } = await load('home/easier.js');
  assert.strictEqual(FEW.length, 5);
  for (const [text, on, off, is] of FEW) {
    assert.deepStrictEqual(Object.keys(off).sort(), Object.keys(on).sort(), text);
    assert.ok(is(on) && !is(off), text);
  }
});

test('what a part tells while its page is still being made reaches the page once it is there', async () => {
  const { Missed } = await load('home/missed.js'), missed = new Missed(), got = [], ear = (x) => got.push(x);
  missed.wait('guides');
  missed.keep('guides', 'two parts');
  missed.keep('tasks', 'not for it');
  missed.keep('guides', 'three parts');
  missed.hand('guides', [ear]);
  assert.deepStrictEqual(got, ['two parts', 'three parts']);
  missed.keep('guides', 'heard by the page itself');
  missed.hand('guides', [ear]);
  assert.strictEqual(got.length, 2, 'nothing comes twice');
  missed.wait('guides');
  missed.keep('guides', 'x');
  missed.wait('study'); // they have gone on
  missed.hand('guides', [ear]);
  missed.hand('study', [ear]);
  assert.strictEqual(got.length, 2);
});
