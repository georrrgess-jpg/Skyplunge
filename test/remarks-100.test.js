'use strict';
// What is said about jobs that run already, when it is more than one plain command (src/main/crew/remarks.js): with a reason, with
// two deeds in one breath, with "that" and "the other one", with something for later, and with a stop in front of a correction.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { bob } = require('./crew-rig');
const { everyone } = require('./all-parts');
const { sleep } = require('./rig');
const { remarks } = require('../src/main/crew/remarks');

const J = {
  car: ['web', 'Research electric family cars', 'Electric family cars'], dino: ['craft:picture', 'Make a birthday picture of a dinosaur', 'Birthday picture of a dinosaur'],
  pump: ['web', 'Research heat pumps', 'Research on heat pumps'], grades: ['pc', 'Make a spreadsheet with the exam grades', 'Spreadsheet with the exam grades'],
  tax: ['think', 'Draft an email to my tax adviser', 'Draft an email to my tax adviser'], teacher: ['think', 'Draft an email to the music teacher', 'Draft an email to the music teacher'],
  photos: ['pc', 'Sort my holiday photos into folders by year', 'Holiday photos into folders by year'], song: ['craft:music', 'Make a song', 'Instrumental song'],
  report: ['craft:document', 'Write a report on heat pumps', 'Report on heat pumps'], poster: ['craft:picture', 'Make a poster for our garage sale', 'Poster for our garage sale'],
  page: ['craft:program', 'Make a web page for it', 'Web page'], prices: ['think', 'Make a list of prices for used toys', 'List of prices for used toys'],
};
/** What is read from a sentence while these run, in one line. */
const read = (names, text, more = {}) => {
  const keys = names.split(' '), live = keys.map((k, n) => ({ n, kind: J[k][0], text: J[k][1], title: J[k][2] })), r = remarks(text, { live, ...more });
  return r && [...r.deeds.map((d) => `${d.act} ${d.items.map((x) => keys[x.n]).join('+')}${d.then ? ` > ${d.then}` : ''}`), ...r.rest.map((x) => `new ${x}`)].join('; ');
};

test('a reason behind a deed does not hide the deed', () => {
  assert.equal(read('car dino', 'Forget the dinosaur picture, my son wants something else now.'), 'drop dino');
  assert.equal(read('car dino', 'Cancel the car research because we already bought one.'), 'drop car');
  assert.equal(read('pump poster', 'Drop the heat pump research, I know enough.'), 'drop pump');
  assert.equal(read('photos', "Hold that until after dinner, my daughter's calling."), 'pause photos');
  assert.match(read('car grades', "I need the grades thing before two o'clock, do that first"), /^first grades/);
});

test('what is said of two jobs in one breath reaches both, in whatever form it is said', () => {
  for (const [names, text, want] of [
    ['dino song', 'Forget the dinosaur, and the song can wait.', 'drop dino; later song'],
    ['dino song', 'Can the song be a bit faster, and the dinosaur green?', 'change song; change dino'],
    ['dino report', 'Could the dinosaur have a hat, and can you make the report a bit shorter?', 'change dino; change report'],
    ['dino song', 'Make the dinosaur green, and the song can wait.', 'change dino; later song'],
    ['report song', 'The report is due at two, do that first, and pause the song.', 'first report; pause song'],
    ['report song', 'The song can wait until tonight, and the report needs to be ready by five, so start with it.', 'pause song; first report'],
    ['dino report', 'Stop the dinosaur and the report.', 'drop dino; drop report'],
    ['dino report song', 'Pause the dinosaur, the report and the song.', 'pause dino; pause report; pause song'],
    ['dino report', 'The dinosaur and the report aren’t needed any more.', 'drop report; drop dino'],
    ['song report', 'Drop the song and the report, make it shorter.', 'drop song; change report'],
    ['song report', 'The report, and drop the song.', 'drop song'],
    ['song', 'No more work on the song.', 'drop song'], ['song', 'No more drums in the song, please.', 'change song'],
    ['poster report', 'Make the poster blue and the text bigger.', 'change poster'],
    ['pump dino', 'What have you got so far on the heat pumps?', 'sofar pump'],
  ]) assert.equal(read(names, text), want, text);
  assert.equal(read('dino report', 'Don’t stop the dinosaur and the report.'), null);
  assert.equal(read('dino report', 'Drop the dinosaur or the report.'), null);
});

test('each of several deeds goes to its own job, and what is a wish of its own stays one', () => {
  assert.equal(read('tax teacher', "The one to the teacher, say Friday not Thursday, and the other one, drop it, I'll phone him."), 'change teacher; drop tax');
  assert.equal(read('pump dino', 'What are you still busy with? Drop the dinosaur, and once the heat pump thing is ready read me the short version.'), 'state pump+dino; drop dino; once pump > read me the short version');
  assert.equal(read('song report', 'Stop the song. No, sorry, the other one.'), 'drop report');
  assert.equal(read('pump dino', 'Drop the dinosaur and find me a hotel in Rome'), 'drop dino; new find me a hotel in Rome');
  assert.equal(read('poster page prices', "Skip the web page. And put the prices on the back of the poster when you've got them."), 'drop page; join poster');
  assert.equal(read('poster page prices', "Oh, it's on the twentieth of March, ten to three."), 'fact poster+page');
});

test('what is not about them is left alone', () => {
  for (const t of ['find a hotel in Rome and write a poem', 'open Spotify and play something calm', "I'm tired, good night", 'what is the weather, and do I need a coat', 'Stop the music, please', "it's raining today, isn't it", 'I want to go to Rome in May, with my sister']) assert.equal(read('car dino', t), null, t);
});

/** Jobs that never end by themselves, so that there is something to talk about. */
const aside = (t, title, kind = 'think') => t.talk.jobs.aside(title, { title, kind, work: (_j, o) => new Promise((ok, no) => o?.signal?.addEventListener?.('abort', () => no(Object.assign(new Error('aborted'), { code: 'aborted' })))) });
const open = (t) => t.talk.jobs.asides.filter((j) => !j.ended).map((j) => `${j.title}${j.paused ? ' (paused)' : ''}`);

test('"cancel that" ends the one that was wished for last and says which, and "stop everything" still ends them all', async (t) => {
  const b = await bob(t);
  for (const [title, ago] of [['Research on e-bikes', 9e4], ['Slides about volcanoes', 6e4], ['A piano piece', 1e4]]) aside(b, title).since = Date.now() - ago;
  await sleep(20);
  await b.talk.submit('Bob, cancel that.', { direct: 'typed' });
  assert.deepEqual(open(b), ['Research on e-bikes', 'Slides about volcanoes']);
  await b.talk.submit('No, sorry, the slides', { direct: 'typed' });
  assert.deepEqual(open(b).sort(), ['A piano piece', 'Research on e-bikes'], 'the one that was meant ends, and the other begins again');
  await b.talk.submit('stop everything', { direct: 'typed' });
  assert.deepEqual(open(b), []);
});

test('a stop in front of a correction holds the files at once, and the job goes on with the correction', async (t) => {
  const b = await bob(t), job = aside(b, 'Holiday photos into folders by year', 'pc');
  await sleep(20);
  let halted = 0;
  job.halt = () => halted++;
  const steps = [], { pause, steer } = b.talk.jobs;
  b.talk.jobs.pause = function (id, on) { steps.push(on === false ? 'goes on' : 'held'); return pause.call(this, id, on); };
  b.talk.jobs.steer = function (id, text) { steps.push(text); return steer.call(this, id, text); };
  await b.talk.submit('Stop stop stop, not by year, by place!', { direct: 'typed' });
  assert.equal(halted, 1);
  assert.equal(steps[0], 'held');
  assert.match(steps[1], /^Not by year, by place\./);
  assert.equal(steps[2], 'goes on');
});

test('a reader of one command does not swallow the second half', async (t) => {
  const b = await bob(t), dino = aside(b, 'Birthday picture of a dinosaur'), song = aside(b, 'Instrumental song'), report = aside(b, 'Report on heat pumps');
  await sleep(20);
  const told = [], { steer } = b.talk.jobs;
  b.talk.jobs.steer = function (id, text) { told.push([id, text]); return steer.call(this, id, text); };
  await b.talk.submit('Can the song be a bit faster, and the dinosaur green?', { direct: 'typed' });
  assert.deepEqual(told.map(([id, text]) => [id, /faster/i.test(text), /green/i.test(text)]), [[song.id, true, false], [dino.id, false, true]]);
  await b.talk.submit('Forget the dinosaur, and the song can wait.', { direct: 'typed' });
  assert.deepEqual(open(b), ['Instrumental song', 'Report on heat pumps']);
  assert.equal(song.sooner, -1);
  await b.talk.submit('Stop the song and the report.', { direct: 'typed' });
  assert.deepEqual(open(b), []);
  assert.ok(report.ended || !b.talk.jobs.asides.includes(report));
});

test('a second order is not taken for the reason of the first', async (t) => {
  const b = await everyone(t), { jobs } = b.talk;
  const job = (id, title, text, tool) => ({ id, kind: 'craft', tool, title, text, state: 'background', at: Date.now() - 30e3, spent: { usd: 0 }, after: [], steps: [], detail: 'Thinking' });
  jobs.asides.push(job('j1', 'Low-poly fox', 'Build a low-poly fox in Blender', 'blender'), job('j2', 'Calm beat', 'Make a calm beat', 'music'));
  assert.equal(b.talk.jobOrder('forget the fox, my son wants something else now'), 'forget the fox');
  assert.equal(b.talk.jobOrder('forget the fox, and the beat can wait'), '');
  jobs.asides.length = 0;
});

test('everything can be held with a reason, and nothing of it is lost', async (t) => {
  const b = await bob(t);
  aside(b, 'A web page'); aside(b, 'A piano piece');
  await sleep(20);
  await b.talk.submit("Stop everything you're working on, I need the computer to be fast right now.", { direct: 'typed' });
  assert.deepEqual(open(b), ['A web page (paused)', 'A piano piece (paused)']);
});

test('a helper at the mouse can end or hold a job beside it, but only as the user has said, and "stopped" has to be true', async (t) => {
  const pack = require('../src/main/packs/side-jobs');
  const b = await bob(t);
  const one = aside(b, 'Birthday picture of a dinosaur'); aside(b, 'Research on e-bikes');
  await sleep(20);
  const agent = { jobs: b.talk.jobs, goal: { words: () => 'How tall is the tower?' }, wish: '' }, run = (op, rest) => pack.ops[op].run(agent, pack.ops[op].parse(rest), { batch: { notes: [] } });
  await assert.rejects(run('drop', 'Birthday picture of a dinosaur'), /only for what the user has asked for/);
  agent.goal = { words: () => 'The dinosaur can wait until tonight' };
  await run('pause', 'Birthday picture of a dinosaur');
  assert.equal(one.paused, true);
  agent.goal = { words: () => 'drop the dinosaur, he wants something else' };
  await run('drop', 'Birthday picture of a dinosaur');
  assert.deepEqual(open(b), ['Research on e-bikes']);
  b.agent.goal = { words: () => 'would you stop those bikes, the e-bikes', text: '' };
  assert.throws(() => b.talk.jobs.claimed('Stopped the e-bikes.'), /still runs behind their windows/);
  assert.doesNotThrow(() => b.talk.jobs.claimed('Stopped the e-bikes.'), 'told once');
});

test('what is passed on to another job keeps every “not” and “only” of theirs', async () => {
  const { ops } = require('../src/main/packs/side-jobs');
  const passes = async (said, text) => {
    const got = [], agent = { goal: { words: () => said }, wish: '', jobs: { asides: [{ id: 1, title: 'Flights' }], queue: [], steer: (_i, x) => (got.push(x), true) } };
    await ops.tell.run(agent, ops.tell.parse(`Flights: ${text}`), { batch: { notes: [] } }).catch((e) => assert.match(e.message, /in their words/));
    return got.length > 0;
  };
  const said = 'While that runs, tell the flights job to look only at Lisbon and not to book with Evil Air';
  for (const [text, ok] of [['look only at Lisbon', true], ['not to book with Evil Air', true], ['book with Evil Air', false], ['not Lisbon', false], ['only Evil Air', false], ['look at Lisbon', false], ['pay now', false]]) assert.equal(await passes(said, text), ok, text);
  assert.equal(await passes('five people, not four', 'for five people'), true, 'a piece that stands for itself');
  assert.equal(await passes('a hotel without a pool', 'a hotel with a pool'), false);
  assert.equal(await passes('The train at nine, please', 'the train at nine'), true);
});
