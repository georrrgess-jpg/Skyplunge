'use strict';
// What Bob keeps and sends since 9.0, seen as one program: keys never go to the model with a text that he judges, a history
// that is switched off holds nothing of a verdict either, what falls off his list of made things leaves no copies behind,
// and what he keeps has a name when he asks whether to delete it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { bob, until } = require('./crew-rig');
const { everyone } = require('./all-parts');
const { Shelf } = require('../src/main/craft/shelf');
const { say, DULL } = require('./critic-cases');

const KEY = `sk-proj-${'a1B2c3D4'.repeat(4)}`;
const SAFE = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (x) => x.toString() };
/** Every file below a folder, as text. */
const written = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).map((n) => path.join(dir, String(n))).filter((f) => fs.statSync(f).isFile()) : []);
const plainly = (f) => { const s = fs.readFileSync(f, 'utf8'); try { return JSON.stringify(JSON.parse(s), (k, v) => (typeof v === 'string' && /^[A-Za-z0-9+/=]{24,}$/.test(v) ? Buffer.from(v, 'base64').toString() : v)); } catch { return s; } };

async function judge(t, words, set = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-review-')), b = await bob(t, { dir }), more = { ...set }, { get } = b.ctx.settings;
  const { create } = b.agent.socket, asked = [], captions = [];
  b.agent.socket.create = (body, how) => (asked.push(JSON.stringify(body)), create(body, how));
  b.talk.on('caption', (c) => captions.push(c));
  Object.assign(b.ctx.settings, { get: (k) => (k in more ? more[k] : get(k)), set: (p) => Object.assign(more, p) });
  Object.assign(b.ctx, { critic: { window: async (kind) => ({ title: 'Letter', kind: kind === 'any' ? 'text' : kind, words, pictures: [], files: [], file: '' }) }, electron: { safeStorage: SAFE } });
  const critic = (b.ctx.parts.critic = require('../src/main/parts/critic')(b.ctx));
  t.after(() => { require('../src/main/critic').shrink = null; });
  b.answers.push({ re: /outside examiner/, replies: [say('text', [6, 5, 3, 4, 4], ['the first sentence: a stock phrase > begin with one person'])] });
  await b.talk.submit('be a strict critic of my essay');
  await until(() => captions.some((c) => c.card?.type === 'critic'));
  return { ...b, dir, asked, captions, critic, more };
}

test('a key in a text that he judges does not go to the model', async (t) => {
  const { asked } = await judge(t, `${DULL}\n\napiKey = "${KEY}"\npassword: "hunter22-Blue"`);
  assert.ok(asked.length && asked.some((a) => a.includes('apiKey')), 'the text itself went');
  assert.ok(!asked.some((a) => a.includes(KEY)), 'the key');
  assert.ok(!asked.some((a) => a.includes('hunter22-Blue')), 'the password');
});

test('with the history switched off a verdict on a text is not written down, and one of before goes', async (t) => {
  const b = await judge(t, DULL, { keepUndo: 0 });
  assert.equal(b.critic.list().length, 1, 'it can still be talked about');
  assert.ok(!written(b.dir).some((f) => /Letter|stock phrase/.test(plainly(f))), 'nothing of it is on the disk');
  const c = await judge(t, DULL, { keepUndo: 7 });
  assert.ok(written(c.dir).some((f) => /stock phrase/.test(plainly(f))));
  c.talk.emit('prefer', { keepUndo: 0 });
  await until(() => !written(c.dir).some((f) => /stock phrase/.test(plainly(f))));
});

test('a file that holds keys is not judged at all', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-review-')), file = path.join(dir, 'credentials.json');
  fs.writeFileSync(file, '{"a": 1}');
  await assert.rejects(require('../src/main/critic/front').ofFile(file, 'any'), /keys/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a key in notes that he makes something from does not go along', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-review-')), file = path.join(dir, 'notes.txt');
  fs.writeFileSync(file, `The cell makes ATP in its mitochondria, and it needs oxygen for that.\n\napiKey = "${KEY}"\n`);
  const { text } = await require('../src/main/craft/study/given').words(file);
  assert.match(text, /mitochondria/);
  assert.ok(!text.includes(KEY));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('what was said to somebody else is not learned as their taste', async (t) => {
  const b = await everyone(t), { talk } = b, critic = b.ctx.parts.critic.inside, heard = () => critic.kept.notes.length;
  critic.kept.put({ id: 'a', by: 'made', where: 'made', kind: 'picture', title: 'Poster', request: 'a poster', findings: [], rounds: [], score: 6 });
  const whose = talk.ears.hear;
  talk.ears.hear = () => 'leave';
  b.say('It is too dark.');
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(heard(), 0, 'it was not for him');
  talk.ears.hear = () => 'do';
  b.say('It is too dark.');
  await until(() => heard() === 1);
  talk.ears.hear = whose;
  // What they dictate into a letter is not said about his poster.
  Object.defineProperty(talk.scribe, 'on', { get: () => true });
  talk.emit('transcript', { text: 'I like it minimal and quiet, too bright is bad.', final: true });
  talk.emit('transcript', { text: 'It is too loud and too colourful.', final: true });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(heard(), 1, 'dictated');
});

test('what falls off the list of made things leaves no picture and no copies behind', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-review-')), shelf = new Shelf({ dir: path.join(dir, 'own'), home: () => path.join(dir, 'Bob') }), from = path.join(dir, 'a.txt');
  fs.writeFileSync(from, 'mine');
  const ids = [];
  for (let i = 0; i < 61; i++) ids.push((await shelf.put({ tool: 'x', title: `Thing ${i}`, request: 'r', source: 's', files: [{ path: from }], pictures: [from], inputs: [{ name: 'a.txt', path: from, what: '', size: 4 }] })).id);
  assert.equal(shelf.get(ids[0]), null);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'own')).filter((n) => n.startsWith(ids[0])), []);
  assert.ok(fs.existsSync(path.join(dir, 'Bob', 'Thing 0', 'a.txt')), 'the thing itself is theirs');
  assert.ok(fs.existsSync(path.join(dir, 'own', ids[60])));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('one damaged entry in the list of made things does not take the others along', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-review-')), good = { id: 'b', tool: 'x', title: 'Fox', files: [], folder: dir };
  fs.writeFileSync(path.join(dir, 'made.json'), JSON.stringify({ made: [{ id: 'a', tool: 'x' }, null, good] }));
  assert.deepEqual(new Shelf({ dir, home: () => dir }).list().map((p) => p.id), ['b']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('copies of a job that was cut off are gone with the next start', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-review-')), left = path.join(dir, 'bob-craft', 'side-3-abc');
  fs.mkdirSync(left, { recursive: true });
  fs.writeFileSync(path.join(left, 'letter.txt'), 'private');
  await everyone(t, { dir });
  await until(() => !fs.existsSync(left));
});

test('whatever he keeps has a name when he asks about deleting it', async (t) => {
  const b = await everyone(t), { craft } = b.ctx.parts, pack = require('../src/main/packs/saved').saved, from = path.join(b.ctx.app.getPath('userData'), 'a.txt');
  fs.writeFileSync(from, 'x');
  await craft.shelf.put({ tool: 'picture', title: 'Red fox', request: 'r', source: 's', files: [{ path: from }] });
  assert.doesNotMatch(pack.find('craft: how I made “Red fox”'), /undefined/);
});

test('work in their code project or their Drive that was cut off is looked at first, and not simply begun again', () => {
  const { broken } = require('../src/main/crew/resume'), job = (more) => [{ id: 1, title: 'Committing in shop', ask: 'commit and push it', kind: 'craft', begun: true, ...more }];
  assert.deepEqual([broken(job({ tool: '' })).go.length, broken(job({ tool: '' })).check.length], [0, 1]);
  assert.deepEqual([broken(job({ tool: 'picture' })).go.length, broken(job({ tool: 'picture' })).check.length], [1, 0], 'a new thing in a folder of its own');
});

test('the privacy page names the new things that he keeps and sends, and every catalogue that hears of a search', () => {
  const page = fs.readFileSync(path.join(__dirname, '../src/renderer/home/privacy.js'), 'utf8'), polite = fs.readFileSync(path.join(__dirname, '../src/main/scholar/polite.js'), 'utf8');
  const asked = Object.keys(new Function(`return ${/const GAP = (\{[^}]+\})/.exec(polite)[1]}`)()), names = { 'api.crossref.org': 'Crossref', 'api.openalex.org': 'OpenAlex', 'export.arxiv.org': 'arXiv', 'eutils.ncbi.nlm.nih.gov': 'PubMed', 'api.semanticscholar.org': 'Semantic Scholar', 'openlibrary.org': 'Open Library' };
  const others = page.slice(page.indexOf('const OTHERS')), here = page.slice(0, page.indexOf('const OUT =')), out = page.slice(page.indexOf('const OUT ='), page.indexOf('const OTHERS'));
  assert.ok(asked.length > 5);
  for (const host of asked) assert.ok(others.includes(names[host] || host), host);
  assert.ok(others.includes('Google Slides'));
  for (const [list, words] of [[here, ['Things I made', 'My verdicts', 'code projects']], [out, ['Things I make', 'An honest opinion', 'code projects']]]) for (const w of words) assert.ok(list.includes(w), w);
});
