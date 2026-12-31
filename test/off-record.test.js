'use strict';
// “Keep no history” holds for all that 9.0 keeps: what they say stays in memory until Bob is closed. On the disk are the files
// that were made, their name, the tool and the date. One test for each thing that is kept.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Craft } = require('../src/main/craft');
const { Shelf } = require('../src/main/craft/shelf');
const { Kept } = require('../src/main/critic/kept');
const { bob, until } = require('./crew-rig');
const offRecord = require('../src/main/off-record');

const SAID = 'quokkasecret'; // a word that only they have said
const room = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-unsaid-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const holds = (dir, word = SAID) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => path.join(f.parentPath || f.path, f.name)).filter((f) => fs.readFileSync(f, 'latin1').toLowerCase().includes(word));

const tool = {
  key: 'pretend', name: 'Pretender', makes: 'pretend things', critic: 'picture', brief: 'Write anything.', wants: (t) => /\bpretend thing\b/i.test(t), follows: () => true,
  async make({ source, dir }) { const f = path.join(dir, 'fox.txt'); fs.writeFileSync(f, source); return { files: [{ path: f, what: 'the thing' }], pictures: [], facts: { letters: source.length }, notes: [] }; },
};
async function made(t, set) {
  const b = await bob(t), more = { ...set }, { settings } = b.ctx, { get } = settings;
  Object.assign(settings, { get: (k) => (k in more ? more[k] : get(k)), set: (p) => Object.assign(more, p) });
  b.ctx.craft = new Craft({ tools: new Map([[tool.key, tool]]) });
  b.craft = b.ctx.parts.craft = require('../src/main/parts/craft')(b.ctx);
  b.own = path.join(b.ctx.app.getPath('userData'), 'craft');
  b.answers.push({ re: /darker/, replies: ['title: Fox\n```\ntwo\n```', 'done Darker now.'] }, { re: /pretend thing/, replies: ['title: Fox\n```\none\n```', 'done Your fox is ready.'] });
  b.go = async (text, version, how) => { b.craft.start('pretend', text, how); await until(() => b.craft.list()[0]?.version === version && !b.talk.jobs.asides.length); return b.craft.list()[0]; };
  return b;
}

test('the one question: no history, a private session, and what is left of another account', () => {
  const values = { keepUndo: 7 }, ctx = { settings: { get: (k) => values[k] }, agent: {}, talk: {} }, ask = offRecord(ctx);
  assert.equal(ask(), false);
  values.keepUndo = 0;
  assert.equal(ask(), true);
  values.keepUndo = 7;
  ctx.agent.assistPrivate = () => true;
  assert.equal(ask(), true);
  ctx.agent.assistPrivate = () => false;
  ctx.talk.fromPreviousAccount = () => true;
  assert.equal(ask(), true);
});

test('the shelf and the Studio: a wish and its changes are known while he runs, and never on the disk', async (t) => {
  const b = await made(t, { keepUndo: 0 });
  let p = await b.go(`a pretend thing for ${SAID}`, 1);
  assert.match(p.request, new RegExp(SAID), 'he knows it');
  p = await b.go(`make it darker, says ${SAID}`, 2, { project: p.id });
  assert.match(p.brief, new RegExp(SAID));
  assert.deepEqual(holds(b.own), [], 'not in the list, the versions before, or the looks');
  const [later] = new Shelf({ dir: b.own, home: () => b.dir }).list();
  assert.deepEqual([later.title, later.tool, later.source, later.version, later.request, later.brief], ['Fox', 'pretend', p.source, 2, '', ''], 'after a restart it can still be changed');
  assert.ok(later.at && fs.existsSync(later.files[0].path));
});

test('with a history it is kept as before, and goes from the disk at once when they switch it off', async (t) => {
  const b = await made(t, { keepUndo: 7 });
  let p = await b.go(`a pretend thing for ${SAID}`, 1);
  p = await b.go(`make it darker, says ${SAID}`, 2, { project: p.id });
  const lists = ['made.json', 'looks.json', path.join(p.id, 'before.json')].map((f) => path.join(b.own, f));
  assert.deepEqual(lists.filter((f) => !holds(path.dirname(f)).includes(f)), [], 'each of the three holds it');
  for (const f of lists) fs.copyFileSync(f, `${f}.bak`); // as safe-file.js does a while later
  b.ctx.settings.set({ keepUndo: 0 });
  b.talk.emit('prefer', { keepUndo: 0 });
  assert.deepEqual(holds(b.own), []);
  assert.match(b.craft.list()[0].brief, new RegExp(SAID), 'and he still knows it');
  b.ctx.settings.set({ keepUndo: 7 });
  b.answers.unshift({ re: /once more/, replies: ['title: Fox\n```\nthree\n```', 'done Once more.'] });
  p = await b.go(`make it darker once more, says ${SAID}`, 3, { project: p.id });
  assert.deepEqual(holds(b.own), [], 'what was said off the record is not written later either');
});

test('verdicts and taste: known until he is closed, and never written', (t) => {
  const dir = room(t);
  let disk = null, off = true;
  const kept = new Kept({ db: { read: () => disk, put: (v) => { disk = JSON.stringify(v); } }, dir, unsaid: () => off });
  const verdict = { id: 'a', by: 'made', where: 'made', kind: 'picture', title: 'Poster', request: `for ${SAID}`, points: [], findings: [], rounds: [], score: 6 };
  kept.put(verdict);
  assert.ok(kept.hear(`from now on I love ${SAID}`, 'picture'), 'he goes by it');
  assert.ok(kept.taste('picture').includes(SAID) && kept.get('a'));
  assert.ok(!disk.includes(SAID));
  off = false;
  kept.put({ ...verdict, id: 'b' });
  assert.ok(disk.includes(SAID) && !JSON.parse(disk).verdicts.some((v) => v.id === 'a'));
  off = true;
  kept.withdraw();
  assert.ok(!disk.includes(SAID) && kept.get('b'));
});
