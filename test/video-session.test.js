'use strict';
// The video in front, as somebody talks about it: places, other places, the main points, being told in time, pictures that
// say something else than the speaker, and videos without captions. The player and the model are stand-ins.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Session } = require('../src/main/video/session');
const { Player } = require('../src/main/video/player');
const { Aborted } = require('../src/main/input');

const TALK = [
  [2, 'hello and welcome back to the workshop, my name is not important today'],
  [9, 'before we begin a word about the tools you will need'],
  [20, 'so the first thing is the wood, I use beech for the seat of the stool'],
  [31, 'beech is hard and it does not split when you drill close to the edge'],
  [44, 'now set the drill to 35 millimeters and go down slowly'],
  [58, 'later we will talk about the oil, but first the legs'],
  [70, 'cut the legs to 42 centimeters each and sand them'],
  [84, 'the glue needs 20 minutes until you can go on'],
  [97, 'now let us talk about the oil, linseed oil is what I put on the seat'],
  [110, 'the oil has to dry over night, and then a second coat of oil'],
  [124, 'if you use beech outside it will rot within a year'],
  [137, 'thank you for watching and see you next week'],
];
class Tape extends Player {
  constructor(film = {}) { super({}); this.f = { key: 'k1', site: 'youtube', name: 'YouTube', title: 'A stool', by: 'Workshop', at: 0, length: 150, paused: false, locked: false, live: false, link: 'https://example.com/watch?v=1', rows: TALK.map(([at, text]) => [at, at + 9, text]), chapters: [], kind: 'link', ...film }; this.kind = this.f.kind; this.did = []; this.there = true; }
  async ask(r) {
    const { f } = this;
    this.did.push(r);
    switch (r.do) {
      case 'state': return { ...f, rows: undefined };
      case 'captions': return f.rows?.length ? { from: 'track', lang: 'en', auto: !!f.auto, total: f.rows.length, rows: f.rows.slice(r.skip) } : { error: 'nocaptions' };
      case 'chapters': return { list: f.chapters };
      case 'seek': f.at = r.at; return { ok: true, held: !!f.held };
      case 'still': return { image: 'data:image/jpeg;base64,xx', at: r.at };
      default: return { ok: true };
    }
  }
  async open() { return this.there; }
}
/** @param answers a function of the request, in the place of the model */
function session(player, answers, more = {}) {
  const asked = [], told = [], timers = [];
  const s = new Session({ front: async () => player, visit: async () => more.own, ask: async (q, signal, paid) => { asked.push(q); paid(0.001); return answers(q); }, read: async () => more.written ?? null, listen: more.listen, tell: (x) => told.push(x), changed: () => {}, later: (fn, ms) => { const t = { fn, ms }; timers.push(t); return t; }, settings: () => ({ jump: true, stills: true, ...more.settings }) });
  return { s, asked, told, timers, seeks: () => player.did.filter((d) => d.do === 'seek').map((d) => d.at) };
}
const passage = (q, word) => Number(/\[(\d+)\]/.exec((q.kept || q.payload.passages.join('\n')).split('\n').find((l) => l.toLowerCase().includes(word)))[1]);

test('the answer, the time, and the video five seconds before it', async () => {
  const p = new Tape(), { s, asked, seeks } = session(p, (q) => ({ found: true, answer: 'He uses beech for the seat.', at: passage(q, 'beech for the seat'), quote: 'I use beech for the seat of the stool' }));
  const r = await s.question('what wood does he use for the seat?');
  assert.equal(r.answer, 'He uses beech for the seat. That’s at 0:20.');
  assert.match(r.voice, /at 20 seconds/);
  assert.deepEqual(seeks(), [15]);
  assert.equal(p.did.at(-1).play, true);
  assert.equal(asked.length, 1);
  assert.ok(asked[0].payload.passages, 'only passages went out');
  assert.equal(s.fresh, true);
  assert.ok(s.words('how hard is beech') > 0.4 && s.words('what is the weather in Lisbon') < 0.4);
});

test('other places go through what else was found, without the model', async () => {
  const p = new Tape(), { s, asked, seeks } = session(p, (q) => ({ found: true, answer: 'Linseed oil.', at: passage(q, 'linseed oil'), quote: 'linseed oil is what I put on the seat' }));
  await s.question('which oil does he put on?');
  const n = asked.length, r = await s.more();
  assert.match(r.answer, /comes up at|only place|last place/);
  assert.equal(asked.length, n);
  for (let i = 0; i < 9; i++) await s.more();
  assert.match((await s.more()).answer, /last place|only place/);
  assert.ok(seeks().length >= 1);
});

test('a question that the video does not answer is told so, after a second look at all of it', async () => {
  const p = new Tape(), { s, asked, seeks } = session(p, () => ({ found: false, near: 'which wood he uses' }));
  const r = await s.question('does he glue the legs with a drill?');
  assert.equal(r.answer, 'The video doesn’t answer that. The closest it comes: which wood he uses.');
  assert.equal(asked.length, 2);
  assert.ok(asked[1].kept.includes('linseed'));
  assert.deepEqual(seeks(), []);
  assert.equal(await s.question('what does the drill cost?', { sure: false }), null, 'asked in passing, it goes on to whoever knows');
});

test('an answer that is not in the video counts for nothing', async () => {
  const p = new Tape(), { s } = session(p, () => ({ found: true, answer: 'It costs 80 euros.', at: 3, quote: 'the drill costs eighty euros at the market' }));
  assert.match((await s.question('what does the drill cost?')).answer, /^The video doesn’t answer that/);
});

test('a number is checked against the picture, and a difference is said', async () => {
  const say = (q) => q.payload.value ? { shows: 'different', text: '38 mm' } : { found: true, answer: 'He sets the drill to 35 millimeters.', at: passage(q, 'set the drill'), quote: 'set the drill to 35 millimeters', value: '35 millimeters', kind: 'number' };
  const p = new Tape(), a = session(p, say);
  const r = await a.s.question('what does he set the drill to?');
  assert.match(r.answer, /But the picture shows 38 mm there, not 35 millimeters\./);
  assert.equal(p.did.filter((d) => d.do === 'still').length, 1);
  const b = session(new Tape(), say, { written: 'Depth 35 mm' });
  const same = await b.s.question('what does he set the drill to?');
  assert.doesNotMatch(same.answer, /picture/);
  assert.equal(b.asked.length, 1, 'read on the PC, so the model is not asked');
  const c = session(new Tape(), say, { settings: { stills: false } });
  assert.doesNotMatch((await c.s.question('what does he set the drill to?')).answer, /picture/);
});

test('the main points come with their times, and a made up one is left out', async () => {
  const p = new Tape(), { s } = session(p, (q) => ({ about: 'How to build a stool.', points: [{ at: passage(q, 'glue needs'), text: 'The glue needs 20 minutes.', quote: 'the glue needs 20 minutes until you can go on' }, { at: 1, text: 'Paint it red.', quote: 'paint it red with a brush' }, { at: passage(q, 'beech for'), text: 'The seat is beech.', quote: 'I use beech for the seat' }] }));
  const r = await s.main(5);
  assert.deepEqual(s.points.points.map((x) => x.at), [20, 84]);
  assert.match(r.answer, /I found 2\.\n0:20 The seat is beech\.\n1:24 The glue/);
  assert.equal(r.list, true);
});

test('the introduction, a place by name, and a time', async () => {
  const p = new Tape(), { s, asked, seeks } = session(p, () => ({ at: 0 }));
  assert.equal((await s.intro()).answer, 'It starts at 0:20.');
  assert.match((await s.goto('the legs')).answer, /^That starts at 1:10|0:58/);
  assert.equal((await s.time(84)).answer, 'At 1:24.');
  assert.match((await s.time(900)).answer, /only 2:30 long/);
  assert.match((await s.goto('the paint')).answer, /I don’t find/);
  assert.equal(seeks()[0], 20);
  assert.ok(asked.length <= 2);
  const c = session(new Tape({ chapters: [{ at: 0, title: 'Intro' }, { at: 18, title: 'The wood' }, { at: 95, title: 'Oil' }] }), () => ({ at: 0 }));
  assert.match((await c.s.goto('oil')).answer, /chapter “Oil”, at 1:35/);
  assert.deepEqual(c.seeks(), [95]);
});

test('told in time, also when he only announced it before, and told when it was jumped over', async () => {
  const p = new Tape(), { s, told, timers, asked } = session(p, (q) => (q.payload.looking_for ? { at: passage(q, 'let us talk about the oil'), quote: 'now let us talk about the oil' } : {}));
  const r = await s.tellWhen('oil');
  assert.match(r.answer, /It comes at 1:37, in about 2 minutes/);
  assert.ok(asked.length <= 1);
  await new Promise((go) => setImmediate(go));
  const last = () => timers.at(-1);
  assert.ok(last().ms <= 30e3);
  p.f.at = 95;
  await last().fn();
  assert.deepEqual(told.map((t) => t.answer), ['Now it gets to “oil”.']);
  assert.equal(s.alert, null);
  p.f.at = 0;
  await s.tellWhen('oil');
  await new Promise((go) => setImmediate(go));
  p.f.at = 140;
  await last().fn();
  assert.match(told.at(-1).answer, /gone past “oil”/);
  p.f.at = 120;
  const back = await s.tellWhen('glue');
  assert.match(back.answer, /already at 1:24\. Shall I go back/);
  assert.equal((await s.yes()).answer, 'At 1:24.');
});

test('without captions he offers to listen, says time and price, and answers afterwards', async () => {
  const p = new Tape({ rows: [] }), own = new Tape({ rows: [], kind: 'own' });
  const { s } = session(p, (q) => ({ found: true, answer: 'Beech.', at: passage(q, 'beech for'), quote: 'I use beech for the seat' }), { own, listen: async (ear, { on, spent }) => { assert.equal(ear, own); on(0.5); assert.equal(s.view().hearing.part, 0.5); spent(0.01); return TALK.map(([at, text]) => [at, at + 9, text]); } });
  const r = await s.question('which wood is it?');
  assert.match(r.answer, /no captions\. I can listen to it once in the background: 2 minutes, about 1 cent\. .*Shall I\?/);
  assert.equal(r.ask, true);
  assert.equal((await s.yes()).answer, 'Beech. That’s at 0:20.');
  assert.equal(s.view().film.listened, true);
  assert.ok(own.did.length && !own.did.some((d) => d.play));
  const other = session(new Tape({ rows: [] }), () => ({}), { own: new Tape({ rows: [], length: 30 }), listen: async () => [] });
  await other.s.question('which wood is it?');
  await assert.rejects(other.s.yes(), /shows another video/);
  assert.match((await session(new Tape({ rows: [], locked: true }), () => ({})).s.question('which wood is it?')).answer, /copy-protected/);
});

test('it all goes with the tab, and another video starts anew', async () => {
  const p = new Tape(), { s, timers } = session(p, (q) => ({ found: true, answer: 'Beech.', at: passage(q, 'beech for'), quote: 'I use beech for the seat' }));
  await s.question('which wood is it?');
  p.f.key = 'k2';
  p.f.rows = [[1, 9, 'this one is about bread and nothing else']];
  assert.match((await s.more()).answer, /Another video/);
  assert.equal(s.places, null);
  p.there = false;
  await timers.at(-1).fn();
  assert.equal(s.film, null);
  assert.equal(p.film, null);
});

test('stopped in the middle, it does nothing more', async () => {
  const ctl = new AbortController(), p = new Tape(), { s, seeks } = session(p, () => { ctl.abort(new Aborted()); throw new Aborted(); });
  await assert.rejects(s.question('which wood is it?', { signal: ctl.signal }), Aborted);
  assert.deepEqual(seeks(), []);
});
