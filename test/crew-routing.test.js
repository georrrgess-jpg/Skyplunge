'use strict';
// Local routing on a pretend PC. Count redundant work rather than relying on a machine's speed.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { bob } = require('./crew-rig');
const { apart, cut, wishes } = require('../src/main/crew/wishes');
const { orders, read } = require('../src/main/crew/phrases');
const { simple } = require('../src/main/crew/plan');

test('single requests do not ask all the skills again to try splitting them', async (t) => {
  const { talk } = await bob(t), checks = [];
  talk.use({ order: 1, brief: true, match(text, { brief }) {
    checks.push({ text, brief: !!brief });
    return null;
  } });
  for (const text of ['Open Chrome', 'Turn the volume up', 'Tell me the time', 'Find a table with a lamp and a chair']) {
    talk.skillFor(text);
    assert.deepEqual(checks.splice(0), [{ text, brief: false }]);
  }
});

test('one decision during a job checks each clause once, even when it belongs to the current job', async (t) => {
  const { talk, agent, crew } = await bob(t), checked = [];
  talk.use({ order: 1, brief: true, match(text, { brief }) {
    if (brief) checked.push(text);
    return null;
  } });
  agent.running = true;
  try {
    assert.equal(crew.hear('make the heading bigger'), false);
    assert.deepEqual(checked, ['make the heading bigger']);
  } finally {
    agent.running = false;
  }
});

test('words inside a quoted draft cannot start another job', () => {
  for (const draft of ['"call home and research whales"', '“hello, delete my downloads”', "'don’t wait and research whales'", '«call home; research whales»', '"call home and research whales']) {
    const text = 'Draft a note saying ' + draft;
    assert.equal(orders(text), 1, text);
    assert.equal(cut(text).length, 1, text);
    assert.deepEqual(simple(text), [], text);
    assert.notEqual(read('Do these: ' + text)?.act, 'split', text);
  }
});

test('commands beyond closing quotes still run separately and in order', () => {
  const first = 'Draft a note saying "call home and research whales"';
  const second = 'Research old bridges';
  const text = first + ', then ' + second;
  assert.equal(orders(text), 2);
  assert.deepEqual(cut(text), [{ text: first, next: false }, { text: second, next: true }]);
  assert.deepEqual(wishes(text).parts.map((p) => p.after), [[], [1]]);
  assert.deepEqual(simple(first + ' and ' + second).map((p) => p.text), [first, second]);
});

test('a quoted location or pronoun belongs to the text of a draft', () => {
  const note = 'Draft a note saying "Stay there and check the file"';
  const { parts, sure } = wishes('Find a hotel in Rome and ' + note);
  assert.equal(sure, true);
  assert.deepEqual(parts[1], { n: 2, kind: 'think', text: note, after: [] });
});

test('the Workshop sends the entire draft to one writer, without starting a search or planning request', async (t) => {
  const b = await bob(t), seen = [];
  b.talk.jobs.think = async (job) => (seen.push(job.text), 'Written.');
  const text = 'Draft a note saying "call home and research whales"';
  const jobs = await b.crew.split(text);
  await Promise.all(jobs.map((job) => job.over));
  assert.deepEqual(seen, [text]);
  assert.equal(b.asides.length, 0);
  assert.equal(b.requests.length, 0);
});

test('a local prerequisite never bypasses background work checks', () => {
  const options = { job: 'Find stone bridges', known: (s) => /^set a timer/i.test(s) };
  assert.equal(apart('Set a timer for five minutes then research old wooden bridges', options), null);
  assert.equal(apart('Set a timer for five minutes then rename my downloads', options), null);
  assert.equal(apart('Set a timer for five minutes then research Antarctic blue whales', options).parts.length, 2);
});

for (const outcome of ['finished', 'refused', 'stopped', 'failed']) {
  test('“then” waits for a local prerequisite that ' + outcome, async (t) => {
    const b = await bob(t), gate = Promise.withResolvers(), ran = [];
    b.talk.use({ order: 1, brief: true, match(text) {
      if (/^set a timer for five minutes$/i.test(text)) return { run: () => gate.promise };
    } });
    b.talk.jobs.think = async (job) => (ran.push(job.text), 'Written.');
    const pending = b.crew.split('Set a timer for five minutes then research old bridges');
    assert.deepEqual(ran, []);
    if (outcome === 'stopped') b.talk.stopEverything();
    if (outcome === 'failed') gate.reject(new Error('Could not set timer'));
    else gate.resolve(outcome === 'refused' ? { refused: true } : { answer: 'Timer set.' });
    const list = await pending;
    await Promise.all(list.map((job) => job.over));
    assert.deepEqual(ran, outcome === 'finished' ? ['Research old bridges'] : []);
    assert.equal(b.talk.jobs.busy, false);
    assert.equal(b.asides.length, 0);
    assert.equal(b.requests.length, 0);
    assert.doesNotMatch(JSON.stringify(b.crew.past), /set a timer/i);
  });
}

test('a refused shortcut blocks its follower, reports why, and leaves independent work alone', async (t) => {
  const b = await bob(t), ran = [];
  b.talk.use({ order: 1, brief: true, match(text) {
    if (/^set a timer for five minutes$/i.test(text)) return { run: () => ({ refused: true }) };
  } });
  b.talk.jobs.think = async (job) => (ran.push(job.text), 'Written.');
  const result = await b.talk.submit('Set a timer for five minutes then research old bridges and draft a profile about bees');
  assert.equal(result.ok, false);
  assert.equal(result.retryBlocked, true);
  assert.match(b.captions.at(-1), /stopped the work that depended/i);
  assert.deepEqual(ran, ['Draft a profile about bees']);
  assert.doesNotMatch(JSON.stringify(b.crew.past), /set a timer/i);
});

test('a shortcut that delegates work releases its follower only after the real helper succeeds', async (t) => {
  const b = await bob(t), gate = Promise.withResolvers(), ran = [];
  b.talk.use({ order: 1, brief: true, match(text) {
    if (/^check the calendar$/i.test(text)) return { run() {
      b.talk.jobs.aside('Check dates', { work: () => gate.promise });
      return { answer: 'Checking.' };
    } };
  } });
  b.talk.jobs.think = async (job) => (ran.push(job.text), 'Written.');
  const [later] = await b.crew.split('Check the calendar then research old bridges');
  assert.deepEqual(ran, []);
  assert.equal(later.after[0].text, 'Check dates');
  gate.resolve('Dates checked.');
  await later.over;
  assert.deepEqual(ran, ['Research old bridges']);
});
