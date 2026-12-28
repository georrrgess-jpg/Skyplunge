// The window around the pages: the way through it, the list, the search over everything, the keys, the settings, the start page and the introduction.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');

const dir = path.join(__dirname, '../src/renderer');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const load = (f) => import(`file://${path.join(dir, f)}`);

test('back and forward go along the way one has come, and somewhere new forgets what lay ahead', async () => {
  const { Trail } = await load('home/trail.js'), t = new Trail();
  assert.deepStrictEqual([t.here, t.peek(-1)], [null, null]);
  for (const name of ['start', 'memory', 'memory', 'study']) t.add({ name });
  t.here.keep = { top: 120 };
  t.add({ name: 'study', key: 'biology' });
  assert.deepStrictEqual(t.all.map((x) => x.name + (x.key ? `/${x.key}` : '')), ['start', 'memory', 'study', 'study/biology'], 'the same page twice is one stop, a deck on it is a stop of its own');
  assert.strictEqual(t.step(-1).keep.top, 120, 'a page is found as it was left');
  t.step(-1);
  assert.deepStrictEqual([t.here.name, t.peek(1).name], ['memory', 'study']);
  t.add({ name: 'files' });
  assert.deepStrictEqual([t.here.name, t.peek(1)], ['files', null]);
  assert.strictEqual(t.step(1).name, 'files', 'there is nothing beyond the end');
  for (let i = 0; i < 100; i++) t.add({ name: `p${i}` });
  assert.ok(t.all.length <= 40 && t.here.name === 'p99');
});

test('the search puts what is called that first, whatever kind it is, and says why something else is there', async () => {
  const { fits, sorted, lit } = await load('home/find.js');
  const x = (text, words) => ({ text, words });
  assert.deepStrictEqual([x('Memory'), x('Memory limit'), x('Clear memory'), x('Commemorate'), x('Settings', 'memory'), x('Voice')].map((i) => fits(i, 'memory')), [5, 4, 3, 0, 1, 0]);
  assert.strictEqual(fits(x('Lebenslauf für Zoë'), 'zoe'), 3, 'accents need not be typed');
  assert.strictEqual(fits(x('Rechnungsliste'), 'liste'), 2);
  const got = sorted([['Pages', [x('When this, do that', 'invoice rule')]], ['Your files', [{ ...x('Invoice 114.pdf'), theirs: true }, { ...x('Letter.docx'), theirs: true }]]], 'invoice');
  assert.strictEqual(got.best.text, 'Invoice 114.pdf', 'a file by that name stands above a page that only has to do with it');
  assert.deepStrictEqual(got.groups.map(([n, l]) => [n, l.map((i) => i.text)]), [['Your files', ['Letter.docx']], ['Pages', ['When this, do that']]], 'and it stands there once');
  assert.strictEqual(sorted([['Pages', [x('Voice', 'sound')]]], 'sound').best, null, 'what only has to do with it is no best match');
  assert.strictEqual(sorted([['a', [x('Text size'), x('Text colour')]]], 'text', (i) => i.text === 'Text colour').best.text, 'Text colour', 'of two alike the one that was used lately');
  assert.deepStrictEqual(lit('Weekly invoice', 'inv'), ['Weekly ', { hit: 'inv' }, 'oice']);
  assert.deepStrictEqual(lit('Voice', ''), ['Voice']);
});

test('the settings that can be found are its own sections, not the ones the table of keys is made of', () => {
  assert.match(read('home/find.js'), /querySelectorAll\('#settings > section:not\(\[hidden\]\)'\)/);
  assert.match(read('settings.js'), /querySelectorAll\(':scope > section'\)/);
});

test('come from the search, the keyboard is at what was looked for, and not back in the list', () => {
  const js = read('home/find.js'), frame = read('home.js');
  assert.match(js, /el\.close\(\), then\?\.\(\)/, 'only once it is closed: nothing behind an open dialog can have it');
  assert.match(js, /const perform = async \(\) => \{\s*if \(await x\.pick\(\) === false\) return;[^}]*if \(x\.goes\) landed\(\);/);
  assert.match(js, /close\(perform\)/);
  assert.match(frame, /function landed\(\)/);
});

test('what stands first may be replaced only while nobody can have read it', () => {
  const js = read('home/find.js');
  assert.match(js, /performance\.now\(\) - typedAt > SETTLED_MS/);
  assert.ok(Number(/SETTLED_MS = (\d+)/.exec(js)[1]) <= 300);
  assert.match(js, /if \(!x\.theirs && x\.kind !== ''\) keep\(x\)/, 'nothing of theirs and no sentence of theirs is kept');
  assert.match(js, /const keep = \(\{ text, kind \}\) => \{\s+const key = kind === 'Draft' \? DRAFT \+ text : text;/, 'remember only the fixed label and whether it opens as a draft');
});

test('the big Bob on the start page has his face from the first picture on', () => {
  assert.match(read('home/start.js'), /\n  show\(\);[^;]*?\n  Object\.assign\(bob\.now, bob\.target\(\)\);\n  bob\.draw\(/, 'he does not come later than the page, nor change his face at once');
});

test('every key that is listed is listened to, and the other way round', async () => {
  const { keyList } = await load('home/keys.js'), frame = read('home.js'), bar = read('island.js');
  const pages = ['Start', 'Tasks'], all = keyList({ wake: 'Control+Shift+Space', pages }).flatMap(([, list]) => list);
  assert.deepStrictEqual(all.filter((x) => x.id).map((x) => [x.id, x.keys[0]]), [['shortcut', 'Control+Shift+Space']]);
  assert.deepStrictEqual(all.slice(-2).map((x) => [x.keys[0], x.text]), [['Ctrl+1', 'Start'], ['Ctrl+2', 'Tasks']]);
  assert.ok(!all.some((x) => x.keys.includes('?')), 'a single key is pressed by accident by who dictates or has shaking hands');
  assert.match(frame, /e\.ctrlKey && !e\.altKey && \(key === '\/' \|\| e\.key === '\?'\)/, 'so it takes Ctrl');
  assert.doesNotMatch(read('settings.html'), /<kbd>\?<\/kbd>/, 'and the settings do not send anybody to it');
  assert.match(read('home.css'), /^body \{[^}]*transition-property: none/m, 'with less movement the columns do not lag behind what is in them');
  for (const need of ["'k'", "'f'", "','", "'F6'", "'/'", "'?'", 'ArrowLeft', 'ArrowRight']) assert.ok(frame.includes(need), `${need} does something in the window`);
  assert.match(bar, /'d'/);
  for (const x of all) assert.ok(x.text.length < 44 && !/[.]$/.test(x.text), x.text);
});

test('the list of pages can be gone through with the arrow keys, its groups fold, and nobody is left on nothing', () => {
  const js = read('home.js'), css = read('home.css'), html = read('home.html');
  for (const need of ['aria-expanded', "'bob.folded'", 'aria-current', 'ArrowDown', 'Home']) assert.ok(js.includes(need), need);
  assert.match(html, /class="skip"/);
  assert.match(html, /id="names"[^>]*aria-expanded/);
  assert.match(css, /\.skip:not\(:focus\)/, 'it can be seen only with the keyboard');
  assert.match(js, /This takes longer than usual/);
});

test('the two sides of a page are offered once, by the frame, and a day on which nothing was done has no bar', () => {
  for (const f of ['crew', 'web', 'memory', 'learned']) assert.doesNotMatch(read(`home/${f}.js`), /ui\.tabs\(/, `${f} has a row of its own beside that of home.js`);
  assert.match(read('home.js'), /class: 'seg tabs leaves'/);
  assert.doesNotMatch(read('home/kit.js'), /h\('i', \{ class: [^}]*'none'/, 'that word has a look of its own in home.css');
});

// --------------------------------------------------------------- settings ---
test('the settings begin with how he looks; key, shortcuts and updates stand together at the end', () => {
  const ids = [...read('settings.html').matchAll(/<section id="([\w-]+)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(ids, ['s-look', 's-voice', 's-wake', 's-work', 's-write', 's-cost', 's-you', 's-easier', 's-key', 's-keys', 's-start']);
});

test('all of accessibility is one section, found by the words people have for what they need', () => {
  const { EASE } = require('../src/main/ease'), js = read('settings-parts.js'); // where the words of the settings stand, for the page and for Bob himself
  for (const k of ['textSize', 'contrast', 'typeface', 'motion', 'glass', 'stay', 'roomy', 'readerSays']) {
    assert.ok(k in EASE, k);
    assert.ok(js.includes(`k: '${k}'`), `${k} stands there`);
  }
  for (const word of ['blind', 'dyslexia', 'tremor', 'narrator', 'dizzy']) assert.ok(js.includes(word), `“${word}” finds it`);
  assert.match(read('settings.html'), /<section id="s-easier">/);
  assert.match(read('settings.js'), /easier\(\$\('s-easier'\)/);
});

test('what was changed goes back with one press, and the usual comes from where it is kept', () => {
  const js = read('settings.js'), main = fs.readFileSync(path.join(__dirname, '../src/main/main.js'), 'utf8');
  assert.match(main, /handle\('get', \(\) => \(\{ \.\.\.settings\.view\(\), usual: DEFAULTS/);
  assert.match(js, /'Back to usual'/);
  const M = require('module'), was = M._load;
  M._load = function (n, ...a) { return n === 'electron' ? { app: { getPath: () => os.tmpdir() }, safeStorage: {} } : was.call(this, n, ...a); };
  const { DEFAULTS } = (() => { try { return require('../src/main/settings'); } finally { M._load = was; } })();
  const list = (name) => new Function(`return ${new RegExp(`${name} = (\\[[^\\]]*\\])`).exec(js)[1]}`)();
  for (const id of [...list('CHOICES'), ...list('SWITCHES')]) assert.ok(id in DEFAULTS, `${id} has a usual`);
  const plain = /const PLAIN = (.*)/.exec(js)[1];
  for (const id of Object.keys(require('../src/main/ease').EASE).filter((x) => !['readerMet', 'keys'].includes(x))) assert.ok(plain.includes(`'${id}'`), `${id} goes back to its usual`);
});

// ------------------------------------------------------------- start and welcome ---
function part(t, { key = 'sk-x', tasks = [], panel = {} } = {}) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-shell-')), log = [], conf = { shortcut: 'Control+Shift+Space' }, own = new Map(), quit = [];
  const talk = Object.assign(new EventEmitter(), { active: false, said: [], submit: (x) => talk.said.push(x), pending: () => null, use: () => {} });
  const agent = Object.assign(new EventEmitter(), { running: false });
  let small = false;
  const win = { minimize: () => ((small = true), log.push('minimize')), restore: () => ((small = false), log.push('restore')), isMinimized: () => small, close: () => log.push('close') };
  const home = { page: (n, x) => own.set(n, { ...own.get(n), ...x }), open: (n) => log.push(`open ${n}`), tell: (n, d) => log.push([n, d]), window: () => win, has: (n) => own.has(n), pages: () => [...own.keys()], ask: async () => null };
  const ctx = {
    app: { getPath: () => at }, agent, talk, home, parts: { tasks: { list: () => tasks, ...panel } },
    settings: { get: (k) => conf[k], set: (p) => Object.assign(conf, p), key: () => key },
    shell: {}, clipboard: {}, windows: () => ({ island: {} }), send: () => {}, listen: () => {}, onSettings: () => {}, onQuit: (fn) => quit.push(fn), wake: async () => (talk.active = true), rest: () => {},
  };
  require('../src/main/parts/start')(ctx);
  t.after(() => quit.forEach((fn) => fn()));
  return { talk, log, conf, setKey: (k) => (key = k), page: (n, name, d) => own.get(n)[name](d) };
}

test('Tasks in the list opens the panel beside the window and shuts it again; from anywhere else it is only opened', async (t) => {
  let open = false;
  const did = [], panel = { isOpen: () => open, open: () => ((open = true), did.push('open')), toggle: () => ((open = !open), did.push('toggle')) }, p = part(t, { panel });
  for (const how of ['toggle', 'toggle', undefined, undefined]) await p.page('start', 'tasks', how);
  assert.deepStrictEqual(did, ['open', 'toggle', 'open', 'open']);
  const js = read('home.js');
  assert.match(js, /'panel' in data\) return beside\(data\.panel\)/, 'its entry shows whether it is there');
  assert.match(js, /setAttribute\('aria-pressed', String\(!!on\)\)/);
});

test('beside the settings the list is a row of signs, and nothing that stands below it is ever hidden for good', () => {
  const js = read('home.js'), css = read('home.css');
  assert.match(js, /small\.matches \|\| \(tight\.matches && current === 'settings'\)/);
  assert.match(js, /low\.map\(\(p\) => \(\{ icon: [^\n]*text: p\.title, run: \(\) => go\(p\.name\)/, 'More holds all of them, in words');
  assert.match(css, /#pins > \[data-page='privacy'\] \{ flex: 1 0 100%; \}/, 'Privacy has its word');
  assert.match(js, /const inSight = \(\) => links\(\)\.filter\(\(b\) => b\.checkVisibility\(/, 'the arrow keys go only to what can be seen');
});

test('a question is answered in the window, and for work on the screen the window steps aside', async (t) => {
  const p = part(t);
  assert.deepStrictEqual(await p.page('start', 'run', 'How high is Mount Fuji?'), { taken: true, stays: true });
  assert.deepStrictEqual(p.log, []);
  p.talk.emit('caption', { kind: 'say', text: 'One moment' });
  p.talk.emit('caption', { kind: 'done', text: '3,776 meters.' });
  p.talk.emit('caption', { kind: 'done', text: 'Something else.' });
  assert.deepStrictEqual(p.log.filter((x) => x[1]?.answer), [['start', { answer: { asked: 'How high is Mount Fuji?', text: '3,776 meters.', failed: false } }]], 'only what was asked here, and once');
  assert.deepStrictEqual(await p.page('start', 'run', 'Open Chrome'), { taken: true, stays: false });
  assert.ok(p.log.includes('minimize'));
  const other = part(t);
  await other.page('start', 'run', 'Who wrote Faust?');
  other.talk.emit('state', { state: 'acting' });
  assert.ok(other.log.includes('minimize'), 'when he needs the screen after all');
});

test('what was written without a key is not lost: it stands in the box again', async (t) => {
  const p = part(t, { key: '' });
  assert.deepStrictEqual(await p.page('start', 'run', 'Write to Ana'), { taken: false });
  assert.deepStrictEqual([p.log, p.talk.said], [['open welcome'], []]);
  assert.strictEqual((await p.page('start', 'view')).typed, 'Write to Ana');
  p.setKey('sk-x');
  await p.page('start', 'run', 'Write to Ana');
  assert.strictEqual((await p.page('start', 'view')).typed, '');
  assert.match(read('home/start-composer.js'), /if \(!got\?\.taken \|\| left\) return;/);
});

test('the introduction stays open for a first try, says how it went, and comes back when he is done', async (t) => {
  const p = part(t);
  await p.page('welcome', 'run', 'What’s on my screen?');
  assert.deepStrictEqual([p.conf.onboarded, p.log], [true, ['minimize']]);
  p.talk.emit('caption', { kind: 'done', text: 'Your mail.' });
  assert.deepStrictEqual(p.log.slice(1), [['welcome', { tried: 'What’s on my screen?', text: 'Your mail.', failed: false }], 'restore']);
  assert.ok(!p.log.includes('close'));
  assert.match(read('home/welcome.js'), /First I need a key/, 'the button says what it waits for');
  const intro = read('home/welcome.js');
  assert.strictEqual(intro.match(/easierHere\(ui, s\)/g).length, 1, 'one way to make him easier to use, above all three steps');
  assert.doesNotMatch(intro, /s-easier|Make me easier/, 'and none that leads out of the introduction');
});

test('the list says how many tasks are left for today', (t) => {
  const soon = Date.now() + 60e3, p = part(t, { tasks: [{ id: 1, title: 'a', on: true, next: soon }, { id: 2, title: 'b', on: true, next: soon + 5 * 864e5 }, { id: 3, title: 'c', on: true, next: soon, done: 5 }] });
  const n = p.page('start', 'due');
  assert.strictEqual(n, new Date(soon).getDate() === new Date().getDate() ? 1 : 0);
});

test('his window opens as it was left, but never where no screen is', () => {
  const { placeOf } = require('../src/main/home'), room = { width: 1920, height: 1040 };
  const one = { workArea: { x: 0, y: 0, width: 1920, height: 1040 } }, two = { workArea: { x: 1920, y: 0, width: 1280, height: 984 } };
  assert.deepStrictEqual(placeOf({}, [one], room), { width: 1160, height: 824 });
  assert.deepStrictEqual(placeOf(null, [one], { width: 1024, height: 700 }), { width: 1024, height: 700 });
  const there = { x: 2000, y: 40, width: 900, height: 700 };
  assert.deepStrictEqual(placeOf({ ...there, max: true }, [one, two], room), there);
  assert.deepStrictEqual(placeOf(there, [one], room), { width: 900, height: 700 }, 'that monitor is gone');
  assert.deepStrictEqual(placeOf({ x: 100, y: -600, width: 900, height: 700 }, [one], room), { width: 900, height: 700 }, 'its title bar could not be reached');
  assert.deepStrictEqual(placeOf({ x: 0, y: 0, width: 200, height: 90 }, [one], room), { width: 1160, height: 824 });
});
