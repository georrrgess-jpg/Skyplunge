'use strict';
// "Ask Bob" in the right-click menu: what stands in it, what is written into the registry, how the names of the files come
// to Bob, and what he does with them. One file, 500, a folder of the network, and a file of OneDrive that isn't on the PC.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bob } = require('./undo-rig');
const menu = require('../src/main/right-click/menu');
const { layout, roots, Verbs, nsis, CLASS, MINE } = require('../src/main/right-click/verbs');
const { read, Inbox } = require('../src/main/right-click/inbox');
const { understand, named } = require('../src/main/right-click/deeds');
const { clear } = require('../src/main/right-click/plain');
const { sleep } = require('./rig');

const ids = (names, can) => menu.entries(names.map((n) => (n.endsWith('/') ? { name: n.slice(0, -1), folder: true } : { name: n })), can).map((e) => e.id);

test('at most four lines, by the ending and how many there are, and always one for something else', () => {
  assert.deepEqual(ids(['a.jpg']), ['smaller', 'name', 'pdf', 'else']);
  assert.deepEqual(ids(['a.jpg', 'b.PNG']), ['together', 'smaller', 'name', 'else']);
  assert.deepEqual(ids(['a.pdf']), ['sum', 'smaller', 'name', 'else']);
  assert.deepEqual(ids(['a.pdf'], { sign: true }), ['sum', 'sign', 'smaller', 'else']);
  assert.deepEqual(ids(['a.pdf', 'b.pdf'], { sign: true }), ['together', 'smaller', 'sum', 'else']);
  assert.deepEqual(ids(['a.pdf', 'b.jpg']), ['together', 'smaller', 'sum', 'else'], 'both go into one PDF');
  assert.deepEqual(ids(['letter.docx']), ['sum', 'pdf', 'name', 'else']);
  assert.deepEqual(ids(['a.csv']), ['sum', 'name', 'else'], 'no PDF of a CSV');
  assert.deepEqual(ids(['Papers/']), ['tidy', 'zip', 'else']);
  assert.deepEqual(ids(['Papers/', 'a.pdf']), ['zip', 'else']);
  assert.deepEqual(ids(['a.zip']), ['unzip', 'else']);
  assert.deepEqual(ids(['setup.exe']), ['zip', 'else']);
  assert.deepEqual(ids(Array.from({ length: 500 }, (_, i) => `${i}.jpg`)), ['together', 'smaller', 'else'], 'he names 30 at a time and no more');
  for (const names of [['a.jpg'], ['a.pdf', 'b.pdf'], ['a.docx'], ['a.xlsx'], ['a/'], ['a.txt', 'b.txt'], ['noending']]) assert.ok(ids(names, { sign: true }).length <= 4);
  for (const k of menu.KINDS) for (const can of [{}, { sign: true }]) assert.ok(menu.still(k, can).length <= 4 && menu.still(k, can).at(-1).id === 'else');
});

test('the menu is decided from the ending alone: no file is touched, wherever it lies', () => {
  const names = ['stat', 'lstat', 'open', 'readdir', 'access', 'existsSync', 'statSync', 'lstatSync', 'openSync', 'readFileSync'], was = Object.fromEntries(names.map((n) => [n, fs[n]]));
  let touched = 0;
  for (const n of names) fs[n] = (...a) => (touched++, was[n](...a));
  try {
    for (const where of ['\\\\server\\share\\far away.pdf', 'C:\\Users\\x\\OneDrive\\only in the cloud.pdf']) assert.deepEqual(ids([where]), ids(['a.pdf']));
    const many = Array.from({ length: 500 }, (_, i) => `\\\\server\\share\\${i}.pdf`), from = process.hrtime.bigint();
    for (let i = 0; i < 100; i++) ids(many);
    const ms = Number(process.hrtime.bigint() - from) / 1e8;
    assert.ok(ms < 5, `${ms} ms for 500 files`);
  } finally { Object.assign(fs, was); }
  assert.equal(touched, 0);
});

/** A registry of paper. */
const paper = () => {
  const keys = new Map();
  return { keys,
    read: (key, name = '') => { const v = keys.get(key)?.get(name); return typeof v === 'string' ? v : null; },
    write: (key, name, value) => void (keys.get(key) || keys.set(key, new Map()).get(key)).set(name, value),
    remove: (key) => { for (const k of [...keys.keys()]) if (k === key || k.startsWith(`${key}\\`)) keys.delete(k); },
    drop: (key, name) => { keys.get(key)?.delete(name); if (!keys.get(key)?.size) keys.delete(key); },
  };
};
const PATHS = { helper: 'C:\\B\\resources\\windows-menu\\BobFiles.exe', program: 'C:\\B\\Bob.exe', inbox: 'C:\\U\\from-windows' };

test('the registry: for this person only, one line for each file, and nothing left behind', () => {
  const registry = paper();
  registry.write('Software\\Classes\\SystemFileAssociations\\.pdf\\shell\\Other', 'MUIVerb', 'Somebody else’s');
  let told = 0;
  const verbs = new Verbs({ registry, changed: () => told++ });
  assert.equal(verbs.add(PATHS), true);
  assert.equal(verbs.add(PATHS), false, 'the same again is not written again');
  assert.equal(told, 1);
  const at = 'Software\\Classes\\SystemFileAssociations\\.pdf\\shell\\AskBob', store = registry.read(at, 'ExtendedSubCommandsKey');
  assert.equal(registry.read(at, 'MUIVerb'), 'Ask Bob');
  assert.equal(store, 'Bob.Menu.pdf');
  const lines = [...registry.keys.keys()].filter((k) => k.startsWith(`Software\\Classes\\${store}\\shell\\`) && !k.endsWith('command'));
  assert.equal(lines.length, 4);
  for (const l of lines) {
    assert.equal(registry.read(l, 'MultiSelectModel'), 'Player', 'more than 15 files as well');
    assert.equal(registry.read(`${l}\\command`, 'DelegateExecute'), CLASS);
    assert.ok(menu.KNOWN.has(l.split('\\').at(-1).replace(/^\d/, '')));
  }
  assert.equal(registry.read('Software\\Classes\\SystemFileAssociations\\.pdf\\shell\\AskBob\\command', 'DelegateExecute'), CLASS, 'or it is gone with more than a hundred files');
  assert.match(registry.read('Software\\Classes\\*\\shell\\AskBob', 'AppliesTo'), /^NOT \(.*System\.FileExtension:="\.pdf"/, 'no second line on a PDF');
  assert.ok(layout(PATHS).every(([key]) => key.startsWith('Software\\')), 'never the whole computer');
  verbs.remove();
  assert.deepEqual([...registry.keys.keys()], ['Software\\Classes\\SystemFileAssociations\\.pdf\\shell\\Other']);
  // The uninstaller takes away the same.
  const gone = nsis().join('\n');
  for (const [key] of layout(PATHS)) if (key !== MINE) assert.ok(roots().some((r) => key === r || key.startsWith(`${r}\\`)), key);
  for (const r of roots()) assert.ok(gone.includes(`DeleteRegKey HKCU "${r}"`), r);
  assert.equal(fs.readFileSync(path.join(__dirname, '..', 'windows-menu', 'uninstall.nsh'), 'utf8').includes(gone.split('\n').map((l) => `  ${l}`).join('\n')), true, 'run: node windows-menu/build.js --lists');
});

test('a half written menu does not stay', () => {
  const registry = paper(), { write } = registry;
  let n = 0;
  registry.write = (...a) => { if (++n > 20) throw new Error('no'); write(...a); };
  assert.throws(() => new Verbs({ registry }).add(PATHS), /no/);
  assert.equal(registry.keys.size, 0);
});

test('what comes from Windows is only names of files', () => {
  const all = (files, more) => read(JSON.stringify({ do: 'smaller', files, ...more }), { win32: true });
  assert.deepEqual(all(['C:\\a.jpg', 'C:\\a.jpg', 'b.jpg', '\\\\server\\share\\c.jpg', '\\\\.\\pipe\\x', 5]), { id: 'smaller', files: ['C:\\a.jpg', '\\\\server\\share\\c.jpg'], from: 'send', text: '' });
  assert.equal(all(['C:\\a.jpg'], { do: 'format' }).id, 'else');
  assert.equal(all(['a.jpg']), null);
  assert.equal(read('{'), null);
  assert.equal(all([], { text: 'hello', from: 'menu' }), null, 'words only come from the share window');
  assert.equal(all([], { text: ' hello ', from: 'share' }).text, 'hello');
});

test('500 names arrive whole and once, and what lay there for too long is not done any more', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-inbox-')), got = [];
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const files = Array.from({ length: 500 }, (_, i) => path.join('/', 'Photos', `Holiday ünd „${i}“.jpg`));
  const put = (name, o) => { fs.writeFileSync(path.join(dir, `${name}.part`), JSON.stringify(o)); fs.renameSync(path.join(dir, `${name}.part`), path.join(dir, `${name}.json`)); };
  put('5-1', { do: 'zip', files: ['/old.txt'] });
  fs.utimesSync(path.join(dir, '5-1.json'), new Date(Date.now() - 1e6), new Date(Date.now() - 1e6));
  const inbox = new Inbox(dir, (o) => got.push(o));
  inbox.open();
  t.after(() => inbox.close());
  assert.equal(got.length, 0);
  put('6-1', { do: 'smaller', from: 'menu', files });
  for (let i = 0; i < 100 && !got.length; i++) await sleep(10);
  await sleep(30);
  assert.equal(got.length, 1);
  assert.deepEqual(got[0].files, files);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('what people say for naming, summing up and cutting out', () => {
  for (const s of ['Name this file after what’s in it', 'rename these after what is in them', 'please rename this PDF based on its content', 'give this file a better name', 'give these scans proper names', 'name it after its contents', 'can you rename this scan by what it says?', 'find a better name for this document']) assert.equal(understand(s), 'name', s);
  for (const s of ['sum up this file', 'summarize this document', 'summarise these files for me', 'give me a summary of this PDF', 'sum these documents up']) assert.equal(understand(s), 'sum', s);
  for (const s of ['remove the background', 'remove the background from this picture', 'take away the background of this photo', 'cut this picture out', 'make the background transparent']) assert.equal(understand(s), 'cutout', s);
  for (const s of ['rename this file to Lease.pdf', 'sum it up', 'sum up the meeting', 'name this color', 'change the background', 'change my desktop background', 'summarize this', 'cut it', 'give this task a better date', 'what is a good name for a dog']) assert.equal(understand(s), '', s);
});

test('a name that Windows takes', () => {
  assert.equal(named('2027-03-14 Lease: Example Street', 'scan01.pdf'), '2027-03-14 Lease Example Street.pdf');
  assert.equal(named('Lease.PDF', 'scan01.pdf'), 'Lease.pdf');
  assert.equal(named('../../evil', 'a.txt'), 'evil.txt'.replace('evil', 'evil'));
  for (const bad of ['', '  ', 'CON', '...', null]) assert.equal(named(bad, 'a.txt'), '');
});

/** Bob with the file tools and this, on a pretend computer. */
async function desk(t, tree, { answers = [], key = 'k', approval = 'risky' } = {}) {
  const flat = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && !Buffer.isBuffer(v) ? flat(v, `${at}${k}/`) : [[at + k, v]]));
  const b = await bob(t, Object.fromEntries(flat(tree)), { listening: false, approval }), asked = [], captions = [], registry = paper(), wrote = [];
  const { Files } = require('../src/main/files');
  b.files.roots = () => ['Desktop', 'Documents', 'Downloads', 'Pictures'].map((n) => b.at(n));
  b.settings ||= b.agent.settings;
  b.settings.key = () => key;
  const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64');
  const ctx = {
    talk: b.talk, agent: b.agent, settings: b.settings, files: Object.assign(new Files(b.files.roots), { open: async () => {} }), shell: { showItemInFolder() {} }, home: { tell() {} }, listen() {}, makeWindow: null, send() {}, onQuit: (fn) => t.after(fn), windows: () => ({}), isWin: true,
    app: { getPath: (n) => path.join(b.dir, 'app', n), isPackaged: true }, write: async (s) => wrote.push(s), wake: async () => b.talk.start({ voice: false }),
    parts: { undo: { inside: b.undo }, spaces: { look: { windows: () => [], shown: async () => '' } }, ocr: { skill: { document: async (file) => { b.reads = (b.reads || 0) + 1; return { text: `The words of ${path.basename(file)}, and enough of them to be worth a sentence.`, name: path.basename(file) }; } } } },
    toolkit: { darkroom: { end() {}, picture: async (a) => ({ bytes: new Uint8Array(JPG), w: 8, h: 6, from: { w: 8, h: 6 }, to: a.to === 'small' ? 'jpg' : a.to }), shrink: async () => ({ bytes: new Uint8Array(JPG), w: 8, h: 6 }) }, explorer: async () => [] },
    rightClick: {
      packaged: false, registry, shortcut() {}, picture: async () => ({ url: 'data:image/jpeg;base64,AA', size: [8, 6] }), plain: async () => Buffer.from('a png'), modern: { eleven: true, there: async () => false, add: async () => false, remove: async () => {} },
      ask: async (_say, payload, _signal, _max, _paid, images) => { asked.push({ payload, images }); return answers.length ? answers.shift()(payload) : {}; },
    },
  };
  ctx.parts.toolkit = require('../src/main/parts/toolkit')(ctx);
  const api = require('../src/main/parts/right-click')(ctx);
  b.talk.on('caption', (c) => captions.push(c));
  b.talk.on('local-caption', (c) => captions.push(c));
  await b.talk.start({ voice: false });
  return Object.assign(b, { api, asked, captions, ctx, registry, wrote, done: () => captions.filter((c) => c.kind === 'done').at(-1) });
}
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(4000, 7)]);

test('one file is named after what is in it, and undo gives the old name back', async (t) => {
  const b = await desk(t, { Downloads: { 'scan01.pdf': 'x' } }, { answers: [() => ({ name: '2027-03-14 Lease Example Street' })] });
  await b.api.take({ id: 'name', files: [b.at('Downloads/scan01.pdf')] });
  assert.match(b.done().text, /It is called “2027-03-14 Lease Example Street\.pdf” now/);
  assert.ok(fs.existsSync(b.at('Downloads/2027-03-14 Lease Example Street.pdf')));
  assert.ok(b.done().acts.some((a) => a.send === 'island:undo'));
  await b.undo.takeBack();
  assert.ok(fs.existsSync(b.at('Downloads/scan01.pdf')));
});

test('several files are only named after a yes, two of the same name get a number, and what he can’t tell stays', async (t) => {
  const b = await desk(t, { Downloads: { 'a.pdf': 'x', 'b.pdf': 'x', 'c.pdf': 'x' } }, { answers: [() => ({ name: 'Invoice' }), () => ({ name: 'Invoice' }), () => ({ name: '' })] });
  b.agent.on('approval', (a) => a && setImmediate(() => b.agent.answer(true)));
  await b.api.take({ id: 'name', files: ['a', 'b', 'c'].map((n) => b.at(`Downloads/${n}.pdf`)) });
  const now = fs.readdirSync(b.at('Downloads')).sort();
  assert.equal(now.length, 3);
  assert.equal(now.filter((n) => /^Invoice/.test(n)).length, 2, now.join());
  assert.match(b.done().text, /Renamed 2 files.*1 kept its old name/);
});

test('500 pictures from the menu are all made smaller, without the model', { timeout: 120000 }, async (t) => {
  const b = await desk(t, { Pictures: Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`${i}.jpg`, JPEG])) });
  b.agent.on('approval', (a) => a && setImmediate(() => b.agent.answer(true)));
  await b.api.take({ id: 'smaller', files: Array.from({ length: 500 }, (_, i) => b.at(`Pictures/${i}.jpg`)) });
  assert.match(b.done().text, /500|pictures/);
  assert.equal(fs.readdirSync(b.at('Pictures/Smaller pictures')).length, 500, b.done().text);
  assert.equal(b.asked.length, 0);
});

test('summing up tells what is in there, with the words as content', async (t) => {
  const b = await desk(t, { Documents: { 'Lease.docx': 'x' } }, { answers: [() => ({ short: 'A lease for a flat.', points: ['Rent $900', 7, 'Ends May 2028'] })] });
  await b.api.take({ id: 'sum', files: [b.at('Documents/Lease.docx')] });
  assert.equal(b.done().text, 'A lease for a flat.\n• Rent $900\n• Ends May 2028');
  assert.match(b.asked[0].payload.files[0].content, /The words of Lease\.docx/);
});

test('one that is alone can’t be put together, and he says how', async (t) => {
  const b = await desk(t, { Documents: { 'a.pdf': 'x' } });
  await b.api.take({ id: 'together', files: [b.at('Documents/a.pdf')] });
  assert.match(b.done().text, /only “a\.pdf”\. Select it together with the others/);
});

test('a folder is tidied from the menu after a question, and a no leaves it', async (t) => {
  const b = await desk(t, { Documents: { Mess: { 'a.pdf': 'x', 'b.jpg': 'x', 'c.xlsx': 'x' } } });
  const questions = [];
  b.agent.on('approval', (a) => a && (questions.push(a.question), setImmediate(() => b.agent.answer(false))));
  await b.api.take({ id: 'tidy', files: [b.at('Documents/Mess')] });
  assert.match(questions[0], /Move 3 files in/);
  assert.deepEqual(fs.readdirSync(b.at('Documents/Mess')).sort(), ['a.pdf', 'b.jpg', 'c.xlsx']);
});

test('“something else” opens his line with the files in it, 500 of them too', async (t) => {
  const b = await desk(t, { Documents: Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`${i}.txt`, 'x'])) });
  await b.api.take({ id: 'else', files: Array.from({ length: 500 }, (_, i) => b.at(`Documents/${i}.txt`)) });
  assert.deepEqual(b.wrote, ['']);
  assert.match(b.done().text, /these 500 files/);
  assert.equal(b.ctx.parts.toolkit.inside.skill.fresh().files.length, 500);
  assert.equal(b.reads, undefined, 'none was opened');
});

test('a file that OneDrive can’t bring, or that a drive has lost, gets a plain answer and nothing happens', async (t) => {
  const b = await desk(t, { Documents: { 'a.pdf': 'x' } });
  b.ctx.parts.ocr.skill.document = async () => { throw Object.assign(new Error('The cloud file provider is not running.'), { code: 'UNKNOWN' }); };
  await b.api.take({ id: 'sum', files: [b.at('Documents/a.pdf')] });
  assert.match(b.done().text, /nothing to read in “a\.pdf”/);
  await b.api.take({ id: 'name', files: [b.at('Documents/gone.pdf')] });
  assert.match(b.done().text, /I can only name files, and I see none there/);
});

test('the background goes into a new picture beside the old one', async (t) => {
  const b = await desk(t, { Pictures: { 'cup.png': 'x' } });
  await b.api.deeds.run('cutout', [b.at('Pictures/cup.png')]);
  assert.match(b.done().text, /The background is gone, in “cup cut out\.png”/);
  assert.ok(fs.existsSync(b.at('Pictures/cup.png')));
  b.api.deeds.plain = async () => null;
  b.ctx.parts.art = { maker: { price: () => 0.04, make: async () => assert.fail('without a yes') } };
  const questions = [];
  b.agent.on('approval', (a) => a && (questions.push(a.question), setImmediate(() => b.agent.answer(false))));
  await b.api.deeds.run('cutout', [b.at('Pictures/cup.png')]);
  assert.match(questions[0], /Send this picture there for about 4 cents\?/);
});

test('a plain background is found from the edges, what is white inside stays, and a photo is left alone', () => {
  const w = 40, h = 30, dots = Buffer.alloc(w * h * 4, 255), put = (x, y, c) => dots.set([...c, 255], (y * w + x) * 4);
  for (let y = 8; y < 22; y++) for (let x = 10; x < 30; x++) put(x, y, [30, 30, 200]);
  for (let y = 12; y < 16; y++) for (let x = 15; x < 20; x++) put(x, y, [255, 255, 255]);
  const photo = Buffer.from(Array.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : (i * 37) % 255)));
  const same = Buffer.from(photo);
  assert.ok(Math.abs(clear(dots, w, h) - (w * h - 280) / (w * h)) < 0.01);
  assert.equal(dots[3], 0);
  assert.equal(dots[(13 * w + 17) * 4 + 3], 255, 'the white inside');
  assert.equal(dots[(10 * w + 12) * 4 + 2], 200);
  assert.equal(clear(photo, w, h), 0);
  assert.deepEqual(photo, same);
});

test('one switch: off takes the line away, and Settings says where it is and why', async (t) => {
  const b = await desk(t, { Documents: {} }), links = [];
  let on = true;
  const settings = { get: (k) => (k === 'askMenu' ? on : undefined), key: () => 'k' };
  const make = (over) => {
    const heard = [], resources = path.join(b.dir, 'res');
    fs.mkdirSync(path.join(resources, 'windows-menu'), { recursive: true });
    fs.writeFileSync(path.join(resources, 'windows-menu', 'BobFiles.exe'), '');
    const ctx = { ...b.ctx, settings, parts: { ...b.ctx.parts }, talk: { use() {}, on() {}, emit() {} }, onSettings: (fn) => heard.push(fn), rightClick: { ...b.ctx.rightClick, packaged: true, resources, after: 1e6, shortcut: (at) => { fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, ''); links.push(at); }, ...over } };
    return { api: require('../src/main/parts/right-click')(ctx), heard };
  };
  const { api, heard } = make();
  await api.settle();
  assert.match(api.status().says, /under “Show more options”.*signed installer, and mine isn’t signed/);
  assert.ok(b.registry.keys.size > 50 && fs.existsSync(links[0]));
  on = false;
  heard.forEach((fn) => fn());
  await api.settled();
  assert.equal(b.registry.keys.size, 0);
  assert.equal(fs.existsSync(links[0]), false);
  assert.match(api.status().says, /It’s off/);
  on = true;
  const signed = make({ modern: { eleven: true, there: async () => false, add: async () => true, remove: async () => {} } });
  await signed.api.settle();
  assert.match(signed.api.status().says, /in the short menu of Windows 11/);
  const keys = [...b.registry.keys.keys()];
  assert.ok(!keys.some((k) => /AskBob/.test(k)), 'its own line shows up in both menus, so there is no second one from the registry');
  assert.ok(keys.some((k) => k.includes('CLSID')) && fs.existsSync(links[0]), 'and “Send to” goes on');
});
