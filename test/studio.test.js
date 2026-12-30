'use strict';
// The page "Studio" from the main side (src/main/craft/studio.js), with the real jobs, the real maker and the real shelf: what
// is kept of each version, what a pause and a word in between do, and what the page may open. Programs and model are pretended.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { studio: rig, until } = require('./studio-rig');
const { sayings, kindOf, kindOfTool, plainly } = require('../src/main/craft/studio');

// The smallest PNG there is, in three colours by its last bytes, so that one can be told from another.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
function drawn(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-studio-')), one = (n) => { const f = path.join(dir, `${n}.png`); fs.writeFileSync(f, Buffer.concat([PNG, Buffer.from([n])])); return f; };
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { fox1: one(1), fox2: one(2), fox3: one(3), poster: one(4), deck: [one(5), one(6), one(7)] };
}
const last = (src) => Buffer.from(src.split(',')[1], 'base64').at(-1);
const FOX = ['title: Fox\n```\nfox 1\n```', 'score: 4\nwrong: ears too small | flat light\n```\nfox 2\n```', 'score: 9\nwrong: nothing\ndone Your fox is ready.'];
const setup = async (t, options) => rig(t, { shots: drawn(t), settings: { critic: 'strict' }, ...options });

test('every version is kept with its picture, its score and what was wrong with it', async (t) => {
  const b = await setup(t), p = await b.make('blender', 'Make a fox', FOX), one = b.studio.one(p.id);
  assert.deepEqual(one.rounds.map((r) => [r.n, r.score, r.findings, r.best, r.pictured]), [[1, 4, ['ears too small', 'flat light'], false, true], [2, 9, [], true, true]]);
  assert.deepEqual([1, 2].map((n) => last(b.studio.picture({ id: p.id, n }))), [1, 2]);
  assert.equal(last(b.studio.picture({ id: p.id })), 2);
  assert.deepEqual([one.title, one.toolName, one.kind, one.score, one.version, one.canChange], ['Fox', 'Blender', 'model', 9, 1, true]);
  assert.deepEqual(one.files.map((f) => [f.name, f.there]), [['Model.glb', true], ['Model.blend', true]]);
  assert.ok(!JSON.stringify(await b.studio.view()).includes(b.dir), 'no page is told a path in the user’s folders');
  // A change goes on in the same row, and the words that asked for it stand with it.
  await b.make('blender', 'Make the tail longer and add a small bird on the stump', ['```\nfox 3\n```', 'score: 9.5\nwrong: nothing\ndone Longer.'], { project: p.id });
  const again = b.studio.one(p.id);
  assert.deepEqual(again.rounds.map((r) => [r.n, r.v, r.score, r.asked]), [[1, 1, 4, 'Make a fox'], [2, 1, 9, ''], [3, 2, 9.5, 'Make the tail longer and add a small bird on the stump']]);
  assert.equal(again.version, 2);
  assert.ok(again.older.length, 'the files of before are there too');
});

test('after going back, the picture, the score and “current” are those of the version they have again', async (t) => {
  const b = await setup(t), p = await b.make('blender', 'Make a fox', FOX);
  await b.make('blender', 'Make the tail longer and add a small bird on the stump', ['```\nfox 3\n```', 'score: 6\nwrong: too long\ndone Longer.'], { project: p.id });
  const now = () => b.studio.one(p.id).rounds.filter((r) => r.now).map((r) => r.n);
  assert.deepEqual([now(), last(b.studio.picture({ id: p.id })), b.studio.one(p.id).score], [[3], 3, 6]);
  const { shelf } = b.craft, made = shelf.get(p.id), files = made.files.map((f) => { const to = path.join(b.dir, `again-${path.basename(f.path)}`); fs.copyFileSync(f.path, to); return { path: to, what: f.what }; });
  await shelf.put({ tool: 'blender', title: made.title, source: 'fox 2', files, pictures: [], facts: {}, score: 9, request: made.request }, { project: made });
  const one = b.studio.one(p.id);
  assert.deepEqual([one.version, now(), last(b.studio.picture({ id: p.id })), one.score, one.pages], [3, [2], 2, 9, 0]);
  assert.equal(b.studio.view ? (await b.studio.view()).made[0].score : 0, 9);
});

test('“Improve it” gives it another round with what was found, however little the critic is set to do', async (t) => {
  const b = await setup(t, { settings: { critic: 'off' } }), asked = [], { think } = b.ctx.parts.web, p = await b.make('blender', 'Make a fox', FOX.slice(0, 1));
  b.craft.shelf.get(p.id).findings = ['the ears are too small'];
  b.ctx.parts.web.think = (job, body, ...more) => { asked.push(JSON.stringify((typeof body === 'function' ? body() : body).input)); return think(job, body, ...more); };
  b.answers.unshift({ re: /Improve it once more/, replies: ['```\nfox 2\n```', 'score: 6\nwrong: flat light\n```\nfox 3\n```', 'score: 9\nwrong: nothing\ndone Better.'] });
  await b.studio.improve(p.id);
  await until(() => b.craft.list()[0].version === 2 && !b.ctx.talk.jobs.asides.length);
  assert.match(asked[0], /strict expert still found wrong[^"]*the ears are too small/);
  assert.equal(b.craft.list().length, 1);
  assert.deepEqual(b.studio.one(p.id).rounds.map((r) => [r.v, r.score, r.asked]), [[1, null, 'Make a fox'], [2, 6, 'Improve it once more'], [2, 9, '']]);
});

test('a second wish for a thing that is being changed goes to that job, and does not begin another', async (t) => {
  const b = await setup(t, { ms: 120 }), { jobs } = b.ctx.talk, p = await b.make('blender', 'Make a fox', FOX);
  b.answers.unshift({ re: /longer tail and a bird/, replies: ['```\nfox 3\n```', 'score: 9\nwrong: nothing\ndone Better.', 'score: 9\nwrong: nothing\ndone Better.'] });
  await b.studio.begin({ text: 'Give it a longer tail and a bird', project: p.id });
  await until(() => jobs.asides[0]?.state === 'background');
  await b.studio.begin({ text: 'and a red scarf', project: p.id });
  await assert.rejects(b.studio.improve(p.id), /changing it right now/);
  assert.equal(jobs.asides.length, 1);
  await until(() => !jobs.asides.length);
  assert.equal(b.craft.list().length, 1);
});

test('what the critic keeps himself comes first', async (t) => {
  const b = await setup(t), p = await b.make('blender', 'Make a fox', FOX);
  b.ctx.parts.critic = { guide: () => ({}), keep() {}, drop() {}, of: (id) => id === p.id && { score: 7.5, points: [{ name: 'Light', score: 6, why: 'flat' }, null, { name: 'Shape', score: 9 }], findings: ['the light is flat'], rounds: [{ n: 1, score: 4 }, { n: 2, score: 7.5 }] } };
  const one = b.studio.one(p.id);
  assert.equal(one.score, 7.5);
  assert.deepEqual(one.points, [{ name: 'Light', score: 6, why: 'flat' }, { name: 'Shape', score: 9, why: '' }]);
  assert.deepEqual(one.findings, ['the light is flat']);
  assert.deepEqual(one.rounds.map((r) => [r.score, r.pictured]), [[4, true], [7.5, true]], 'its pictures are still those that were kept');
});

test('a critic who leads the rounds himself is listened to as well', async (t) => {
  const b = await setup(t), seen = [];
  const lead = { measure: () => ({ findings: [], score: 10 }), Course: class { constructor() { this.versions = []; } judged(v, verdict) { Object.assign(v, { score: verdict.score, points: verdict.points, findings: verdict.findings.map((f) => f.text) }); return { worse: false, lost: [] }; } } };
  const job = { id: 'x' }, { critic } = b.craft.studio.during(job, b.craft.craft.tools.get('blender'), { critic: lead, think: async () => '' });
  critic.measure({ made: { pictures: [] } });
  const v = { n: 1 }, out = new critic.Course().judged(v, { score: 6, points: [{ key: 'light', name: 'Light', score: 6 }], findings: [{ text: 'left ear: too small', what: 'too small' }] });
  assert.deepEqual([out, v.score], [{ worse: false, lost: [] }, 6]);
  b.ctx.talk.jobs.find = () => job;
  seen.push(b.studio.job('x'));
  assert.deepEqual([seen[0].version, seen[0].score], [1, 6]);
  b.craft.studio.over(job);
});

test('while it is made one sees how far it is, a pause holds it, and what is said goes along', async (t) => {
  const b = await setup(t, { ms: 60 }), { jobs } = b.ctx.talk, asked = [], { think } = b.ctx.parts.web;
  b.ctx.parts.web.think = (job, body, ...more) => { asked.push(JSON.stringify((typeof body === 'function' ? body() : body).input)); return think(job, body, ...more); };
  b.answers.push({ re: /Make a fox/, replies: [...FOX] });
  const job = b.craft.start('blender', 'Make a fox');
  await until(() => b.studio.job(job.id)?.version === 1);
  const [now] = await b.studio.making();
  assert.deepEqual([now.tool, now.toolName, now.kind, now.state, now.stage, now.title], ['blender', 'Blender', 'model', 'working', 2, 'Fox']);
  assert.match(b.studio.job(job.id).src, /^data:image\/png;base64,/);
  await b.page.pause(job.id);
  await b.page.tell({ id: job.id, text: 'with a red scarf' });
  const before = asked.length; // at most the one that is under way is still to come
  await new Promise((r) => setTimeout(r, 250));
  assert.ok(asked.length <= before + 1 && !asked.some((x) => /red scarf/.test(x)));
  assert.equal((await b.studio.making())[0].state, 'paused');
  await b.page.resume(job.id);
  await job.over;
  assert.equal(jobs.asides.length, 0);
  assert.ok(asked.slice(before).some((x) => /with a red scarf/.test(x)), 'the next question has it');
  assert.equal(b.craft.list().length, 1);
  assert.deepEqual(await b.studio.making(), []);
  assert.equal(b.studio.job(job.id).made.title, 'Fox');
});

test('what is said too late for this round begins the next one by itself', async (t) => {
  const b = await setup(t), { shelf } = b.craft, { put } = shelf;
  b.answers.push({ re: /[Ww]ith a hat/, replies: ['```\nfox 3\n```', 'score: 9\nwrong: nothing\ndone With a hat.'] }, { re: /Make a fox/, replies: [...FOX] });
  const job = b.craft.start('blender', 'Make a fox');
  // Just while the finished files are being put away.
  shelf.put = (...a) => { shelf.put = put; b.ctx.talk.jobs.steer(job.id, 'with a hat'); return put.apply(shelf, a); };
  await job.over;
  await until(() => b.craft.list()[0].version === 2 && !b.ctx.talk.jobs.asides.length);
  assert.deepEqual([b.craft.list().length, b.craft.list()[0].request, b.craft.list()[0].title], [1, 'with a hat', 'Fox']);
});

test('forgetting takes its small pictures along, and can be taken back with all of them', async (t) => {
  const b = await setup(t), p = await b.make('blender', 'Make a fox', FOX), looks = path.join(b.dir, 'craft', 'looks', p.id), file = p.files[0].path;
  assert.ok(fs.existsSync(looks));
  assert.deepEqual(b.studio.forget(p.id), []);
  assert.ok(!fs.existsSync(looks) && fs.existsSync(file), 'the files are the user’s and stay');
  assert.throws(() => b.studio.one(p.id), /don’t have that/);
  assert.equal(b.studio.back()[0].id, p.id);
  assert.equal(last(b.studio.picture({ id: p.id, n: 1 })), 1);
  assert.equal(b.studio.back(), false, 'only once');
  // By voice, “forget how you made the fox” goes the same way.
  assert.equal(b.craft.drop(p.id), true);
  assert.ok(!fs.readFileSync(path.join(b.dir, 'craft', 'looks.json'), 'utf8').includes(p.id));
});

test('the page opens and shows only what belongs to the thing', async (t) => {
  const b = await setup(t), p = await b.make('blender', 'Make a fox', FOX);
  await b.studio.open({ id: p.id });
  await b.studio.open({ id: p.id, name: 'Model.blend' });
  assert.deepEqual(b.opened.map((f) => path.basename(f)), ['Model.glb', 'Model.blend']);
  for (const name of ['../../secrets.txt', 'C:\\Windows\\notepad.exe', 'Other.glb']) await assert.rejects(async () => b.studio.open({ id: p.id, name }), /belong/);
  await assert.rejects(async () => b.studio.open({ id: p.id, older: '../Model.glb' }), /isn’t where/);
  await assert.rejects(async () => b.studio.open({ id: 'nothing' }), /don’t have that/);
  fs.unlinkSync(p.files[0].path);
  assert.deepEqual(b.studio.one(p.id).files.map((f) => f.there), [false, true]);
  await assert.rejects(async () => b.studio.open({ id: p.id, name: 'Model.glb' }), /isn’t where I put it/);
  assert.equal(b.opened.length, 2);
});

test('programs: what is there, what may be started, and where one is', async (t) => {
  const b = await setup(t), of = async (key) => (await b.studio.view()).tools.find((x) => x.key === key);
  assert.deepEqual([(await of('blender')).here, (await of('music')).needs, (await of('film')).here], [true, false, false]);
  assert.match((await of('film')).missing, /isn’t on this PC/);
  for (const tool of (await b.studio.view()).tools) assert.equal(tool.says.length, 3, `${tool.name} has three sentences`);
  await b.studio.allow({ key: 'blender', on: false });
  assert.deepEqual(b.set.craftOk, ['shape']);
  await b.studio.allow({ key: 'blender', on: true });
  assert.ok((await of('blender')).allowed);
  await assert.rejects(b.studio.allow({ key: 'cmd', on: true }), /don’t have that tool/);
  // The user shows where a program is; nothing is started to try it.
  const file = process.execPath;
  b.ctx.electron = { dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [file] }) } };
  const film = (await b.studio.place({ key: 'film' })).tools.find((x) => x.key === 'film');
  assert.deepEqual([film.here, film.file, film.named, b.set.craftPlaces.film], [true, file, true, file]);
  await b.studio.place({ key: 'film', usual: true });
  assert.deepEqual([(await of('film')).here, b.set.craftPlaces.film], [false, undefined]);
  b.ctx.electron.dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
  assert.equal(await b.studio.place({ key: 'film' }), null);
  await assert.rejects(b.studio.place({ key: 'music' }), /needs no program/);
});

test('a wish from the page goes to who fits, and a wrong one says so', async (t) => {
  const b = await setup(t);
  b.answers.push({ re: /low-poly fox/, replies: ['title: Fox\n```\nfox 1\n```', 'score: 9\nwrong: nothing\ndone Ready.'] });
  await assert.rejects(b.studio.begin({ text: ' ' }), /Say what I should make/);
  await assert.rejects(b.studio.begin({ text: 'cut my video', tool: 'film' }), /isn’t on this PC/);
  const v = await b.studio.begin({ text: 'make a low-poly fox' });
  assert.deepEqual(v.making.map((m) => m.tool), ['blender']);
  await until(() => !b.ctx.talk.jobs.asides.length);
  assert.equal(b.craft.list()[0].request, 'Make a low-poly fox');
  // Another one like it gets the source of the first as its model, and is a thing of its own.
  b.answers.push({ re: /in the manner of/, replies: ['title: Wolf\n```\nfox 2\n```', 'score: 9\nwrong: nothing\ndone Ready.'] });
  await b.studio.begin({ like: b.craft.list()[0].id, text: '' });
  await until(() => !b.ctx.talk.jobs.asides.length);
  assert.deepEqual(b.craft.list().map((p) => p.title), ['Wolf', 'Fox']);
  b.set.craftOk = [];
  const none = await setup(t, { key: false });
  await assert.rejects(none.studio.begin({ text: 'a low-poly fox' }), /OpenAI key/);
});

test('on the bar it is a picture with two things to do, and it opens by itself only for those who want that', async (t) => {
  const b = await setup(t), p = await b.make('blender', 'Make a fox', FOX), job = { id: 'a', title: 'Make a fox', state: 'done', ended: 'done', made: p.id, kind: 'craft' };
  const card = b.ctx.talk.jobs.cardOf([job]);
  assert.deepEqual([card.type, card.items[0].title, card.items[0].score, card.items[0].about], ['jobs', 'Fox', 9, 'Blender']);
  assert.match(card.items[0].picture, /^data:image\/png/);
  assert.deepEqual(card.acts.slice(0, 2).map((a) => [a.label, a.send]), [['Open', 'island:open'], ['Change something', 'island:home']]);
  assert.equal(b.opened.length, 0);
  await b.studio.set({ opens: true, critic: 'off' });
  assert.deepEqual([b.set.craftOpen, b.set.critic], [true, 'off']);
  await b.studio.set({ opens: 'yes', critic: 'cruel' });
  assert.deepEqual([b.set.craftOpen, b.set.critic], [true, 'off'], 'nothing else is taken');
  await b.make('picture', 'Make a poster', ['title: Party\n```\nposter\n```']);
  await until(() => b.opened.length === 1);
  assert.equal(path.basename(b.opened[0]), 'Poster.png');
});

test('an earlier version is offered only when it can be brought back', async (t) => {
  const b = await setup(t), p = await b.make('blender', 'Make a fox', FOX);
  delete b.craft.bring;
  assert.deepEqual(b.studio.one(p.id).rounds.map((r) => r.back), [0, 0]);
  await assert.rejects(b.studio.bring({ id: p.id, which: 1 }), /don’t have that version/);
  const asked = [];
  b.craft.bring = async (...a) => asked.push(a);
  b.craft.shelf.before = () => [{ draft: 1, source: 'x' }, { draft: 2, source: 'y' }];
  assert.deepEqual(b.studio.one(p.id).rounds.map((r) => r.back), [1, 0], 'not for the one that counts already');
  await b.studio.bring({ id: p.id, which: 1 });
  assert.deepEqual(asked, [[p.id, 1]]);
});

test('sentences and signs go by what a tool makes, and a tool may bring its own', () => {
  assert.deepEqual(sayings({ says: ['Make a cat', '', 5, 'Make a dog'] }), ['Make a cat', 'Make a dog']);
  assert.match(sayings({ makes: 'beats, songs, melodies' })[0], /beat/);
  assert.match(sayings({ makes: '3D models, scenes, renders' })[0], /fox/);
  assert.deepEqual(sayings({ makes: 'nothing that is known' }), []);
  assert.deepEqual([{ makes: 'papers and reports' }, { makes: 'flash cards' }, { makes: 'videos' }, {}].map(kindOfTool), ['page', 'cards', 'film', 'thing']);
  assert.match(sayings({ makes: 'edits of photos: crop, light, cutout, for one or a whole folder' })[0], /photo/);
  assert.deepEqual([plainly('Bob’s own workshop'), plainly('edits of the user’s clips, in Bob’s studio')], ['My workshop', 'edits of your clips, in my studio']);
  assert.deepEqual([[{ path: 'a.wav' }], [{ path: 'b.glb' }], [{ path: 'c.pptx' }], [{ path: 'd.xyz' }], []].map(kindOf), ['sound', 'model', 'slides', 'thing', 'thing']);
});

test('no control stands twice in the settings: the second one of a pair would do nothing', () => {
  const ids = [...fs.readFileSync(path.join(__dirname, '../src/renderer/settings.html'), 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
});

test('a song has a cover of its own, drawn from how it sounds, and what the critic looked at is kept apart', async (t) => {
  const { peaks, draw, cover } = require('../src/main/craft/cover'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-cover-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const wav = (name, bits, loud, float = false) => {
    const n = 48000, wide = bits / 8, b = Buffer.alloc(44 + n * wide);
    b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(float ? 3 : 1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(48000, 24); b.writeUInt32LE(48000 * wide, 28); b.writeUInt16LE(wide, 32); b.writeUInt16LE(bits, 34); b.write('data', 36); b.writeUInt32LE(n * wide, 40);
    for (let i = 0; i < n; i++) { const v = Math.sin(i / 9) * loud(i / n); float ? b.writeFloatLE(v, 44 + i * 4) : b.writeIntLE(Math.round(v * (2 ** (bits - 1) - 1)), 44 + i * wide, wide); }
    fs.writeFileSync(path.join(dir, name), b);
    return path.join(dir, name);
  };
  const rising = (x) => x;
  for (const [bits, float] of [[16], [24], [32, true]]) {
    const wave = peaks(wav(`${bits}.wav`, bits, rising, float), 8);
    assert.ok(wave.every((v, i) => !i || v > wave[i - 1]), `${bits}: ${wave}`);
    assert.equal(wave.at(-1), 1);
  }
  // What cannot be seen has no cover, and nothing breaks for it.
  fs.writeFileSync(path.join(dir, 'no.wav'), 'RIFF');
  assert.deepEqual([peaks(path.join(dir, 'no.wav')), peaks(wav('still.wav', 16, () => 0)), cover(path.join(dir, 'gone.wav'), path.join(dir, 'x.png'))], [null, null, '']);
  const png = draw(peaks(path.join(dir, '24.wav')));
  assert.deepEqual([png.toString('latin1', 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)], ['PNG', 800, 500]);
  assert.notDeepEqual(png, draw(peaks(wav('other.wav', 16, (x) => 1 - x))));
});
