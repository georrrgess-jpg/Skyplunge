'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { lesson, sleep, TYPES } = require('./teaching');
const { limits } = require('../src/main/teach/checkpoint');
const { proper, pack, unpack } = require('../src/main/teach/store');
const { linesOf, repaired } = require('../src/main/teach/run');
const { explain, withValue } = require('../src/main/teach/lines');

function scene(t) {
  const old = { ...limits };
  Object.assign(limits, { wait: 380, every: 25 });
  t.after(() => Object.assign(limits, old));
  return lesson(t, {
    start: { title: 'Invoices', buttons: { New: 'form', Send: 'sent' } },
    form: { title: 'Draft', buttons: { Save: 'saved' } },
    saved: { title: 'Saved', buttons: { Done: 'start' } },
    sent: { title: 'Sent', buttons: {} },
  }, { start: 'start' });
}

test('build, insert, reorder and rehearse a skill without starting a job or saving the answers', async (t) => {
  const { pages, part, agent, log, requests } = scene(t);
  const id = pages.create({ name: 'Invoice draft', kind: 'press', text: 'New | New invoice' });
  pages.add_step({ id, kind: 'set', text: 'Customer: [Name]' });
  pages.add_step({ id, kind: 'checkpoint', text: 'Customer | Save', after: 0 });
  pages.add_step({ id, kind: 'yours', text: 'Add a private note' });
  pages.add_step({ id, kind: 'press', text: 'Send' });
  const s = part.store.get(id);
  assert.deepEqual(s.lines, ['press New | New invoice', 'checkpoint Customer | Save', 'set Customer: {name}', 'yours Add a private note', 'press Send']);
  assert.equal(pages.list().skills[0].steps[1].kind, 'checkpoint');
  assert.equal(pages.list().skills[0].steps[0].value, 'New | New invoice');
  pages.step({ id, at: 1, by: -1, single: true });
  assert.equal(s.lines[0], 'checkpoint Customer | Save');
  pages.step_back(id);
  assert.equal(s.lines[0], 'press New | New invoice');
  assert.throws(() => pages.add_step({ id, kind: 'checkpoint', text: 'New | ' }), /alternative/);
  assert.throws(() => pages.add_step({ id, kind: 'checkpoint', text: 'Saved', after: 30 }), /no longer/);
  assert.throws(() => pages.rehearse({ id }), /Fill in “Name”/);
  const before = part.store.text(), values = { name: 'Morgan' };
  const review = pages.rehearse({ id, values });
  assert.equal(review.strict, true);
  assert.equal(review.steps.length, 5);
  assert.match(review.steps[1].text, /Customer.*or.*Save/);
  assert.equal(review.steps[2].value, 'Morgan');
  assert.equal(review.steps[3].kind, 'yours');
  assert.equal(review.steps[4].risky, true);
  assert.equal(part.store.text(), before);
  assert.equal(s.runs, 0);
  assert.ok(!agent.running && !log.length && !requests.length);
  assert.deepEqual(unpack(pack(s)).lines, s.lines);
  const version = review.version;
  await assert.rejects(pages.run({ id, values: { name: 'Changed' }, version }), /Rehearse again/);
  pages.step({ id, at: 1, value: 'Customer | Other' });
  await assert.rejects(pages.run({ id, values, version }), /Rehearse again/);
  assert.ok(!agent.running && !log.length && !requests.length);
});

test('rehearsal flags duplicates and keeps the waits and alternate labels editable', (t) => {
  const { pages } = scene(t);
  const id = pages.create({ name: 'Write note', kind: 'type', text: 'One' });
  pages.add_step({ id, kind: 'type', text: 'One' });
  pages.add_step({ id, kind: 'until', text: 'Ready | Saved' });
  pages.step({ id, at: 2, value: 'Complete | Saved' });
  const { steps } = pages.rehearse({ id });
  assert.equal(steps[1].duplicate, true);
  assert.equal(steps[2].value, 'Complete | Saved');
  assert.equal(withValue('expect Save | Save as', 'Ready | Draft'), 'expect Ready | Draft');
  assert.equal(explain('press Save | Send').risky, true);
  assert.equal(withValue('tab close Page', 'Draft'), 'tab close Draft');
  assert.equal(withValue('key ctrl+s', 'ctrl+shift+s'), 'key ctrl+shift+s');
});

test('a second launch and edits during wake-up cannot silently run a different skill', async (t) => {
  const b = scene(t);
  const id = b.pages.create({ name: 'Daily draft', kind: 'press', text: 'New' });
  const { version } = b.pages.rehearse({ id });
  let wake;
  b.talk.start = () => new Promise((resolve) => { wake = () => { b.talk.active = true; resolve(); }; });
  const first = b.pages.run({ id, version });
  await assert.rejects(b.pages.run({ id, version }), /busy/);
  b.pages.step({ id, at: 0, value: 'Send' });
  wake();
  await assert.rejects(first, /Rehearse again/);
  assert.ok(!b.agent.running && !b.log.length && !b.requests.length);
});

test('an answer to an old question cannot run steps edited while Bob was waiting', async (t) => {
  const b = scene(t);
  const id = b.pages.create({ name: 'Daily draft', kind: 'type', text: 'Heading [Topic]' });
  await b.talk.submit('do my daily draft');
  assert.match(b.captions.at(-1), /Topic/);
  b.pages.add_step({ id, kind: 'press', text: 'Send' });
  await b.talk.submit('Reports');
  await b.idle();
  assert.match(b.captions.at(-1), /changed while I was waiting/);
  assert.ok(!b.agent.running && !b.log.length && !b.requests.length);
});

test('checkpoints wait for a real title or visible exact alternative, then finish locally', async (t) => {
  const b = scene(t);
  const s = b.part.store.add({ name: 'Save draft', lines: ['press New', 'checkpoint Previous label | Save', 'press Save', 'checkpoint Saved'] });
  const { version } = b.pages.rehearse({ id: s.id });
  await b.pages.run({ id: s.id, version });
  await b.idle();
  assert.deepEqual(b.w.went, ['start', 'form', 'saved']);
  assert.equal(s.runs, 1);
  assert.equal(b.requests.length, 0);
  assert.match(b.captions.at(-1), /done/i);
});

test('spoken checkpoints stay between buffered typing and the next click, including at the very end', async (t) => {
  const b = lesson(t, {
    form: { title: 'Report - Google Chrome', url: 'https://report.example.com', buttons: { Save: 'saved' }, things: { Heading: { type: TYPES.edit }, Save: { to: 'saved' } } },
    saved: { title: 'Saved', url: 'https://report.example.com/complete', buttons: {} },
  }, { start: 'form' });
  await b.talk.submit('let me teach you my report routine');
  await sleep(15);
  await b.hands.click('Heading');
  await b.hands.type('Sales');
  await b.talk.submit('add a checkpoint for Save');
  await b.hands.click('Save');
  await b.talk.submit('please add a checkpoint for “Saved”');
  await b.part.recorder.line;
  assert.equal(b.part.teacher.seen().filter((x) => x.kind === 'checkpoint').length, 2);
  await b.over();
  const result = b.part.store.items[0] || b.part.teacher.made();
  assert.equal(result.params[0].value, 'Sales'); // what was typed is a value with a name now, and stays as it was shown
  assert.deepEqual(result.lines.slice(-4), ['set Heading: {heading}', 'checkpoint Save', 'press Save', 'checkpoint Saved']);
  assert.equal(b.requests.length, 0);
});

test('a missed checkpoint stops at the right step with no retry or model fallback', async (t) => {
  const b = scene(t);
  const s = b.part.store.add({ name: 'Guarded form', lines: ['press New', 'checkpoint Saved', 'press Save'] });
  await b.talk.submit('do my guarded form');
  await b.idle();
  assert.deepEqual(b.w.went, ['start', 'form']);
  assert.equal(b.log.filter((l) => l.startsWith('click')).length, 1);
  assert.match(b.captions.at(-1), /stopped at step 2.*Saved.*Skills/);
  assert.deepEqual([b.requests.length, s.runs, s.better], [0, 0, undefined]);
  assert.equal(repaired(s, {}, []), null);
  assert.ok(!b.agent.inbox.length);
});

test('hidden, ambiguous, partial, stale and unavailable labels do not pass', async (t) => {
  const b = scene(t);
  Object.assign(limits, { wait: 0 });
  const s = b.part.store.add({ name: 'Guarded form', lines: ['checkpoint Saved', 'press New'] });
  for (const hit of [{ name: 'Saved', away: true }, { name: 'Saved', many: 2 }, { name: 'Unsaved' }, { name: 'Saved', near: true }, 'moved', 'failed']) {
    b.w.screens.start.title = 'Unsaved';
    b.w.show('start');
    b.uia.find = async () => {
      if (hit === 'failed') throw new Error('UI unavailable');
      if (hit === 'moved') {
        b.input.windows[0].id++;
        return { name: 'Saved' };
      }
      return hit;
    };
    await b.pages.run({ id: s.id });
    await b.idle();
    assert.match(b.captions.at(-1), /stopped at step 1/);
  }
  assert.deepEqual([s.runs, b.requests.length, b.log.some((l) => l.startsWith('click'))], [0, 0, false]);
});

test('approval refusal before a checkpoint stops without handing the remaining steps to the model', async (t) => {
  const b = scene(t);
  const s = b.part.store.add({ name: 'Send draft', lines: ['press Send', 'checkpoint Sent', 'key f5'] });
  await b.pages.run({ id: s.id });
  for (let n = 0; n < 50 && !b.questions.length; n++) await sleep(10);
  assert.equal(b.questions.length, 1);
  await b.talk.submit('no');
  await b.idle();
  assert.ok(!b.log.some((l) => /^(?:key|click)/.test(l)));
  assert.equal(b.requests.length, 0);
  assert.equal(s.runs, 0);
  assert.ok(!b.agent.inbox.length);
});

test('a model-invoked skill cannot skip a failed check, finish, or run the next model line', async (t) => {
  const b = scene(t);
  const s = b.part.store.add({ name: 'Guarded form', lines: ['checkpoint Missing', 'press New'] });
  b.script.push({ text: 'skill guarded form\nkey f5\ndone Finished.\n' });
  await b.talk.submit('please fill that form with my usual details and then tell me');
  await b.idle();
  assert.equal(b.requests.length, 1);
  assert.equal(s.runs, 0);
  assert.match(b.captions.at(-1), /stopped at step 1/);
  assert.ok(!b.log.some((l) => /^(?:key|click)/.test(l)));
});

test('user cancellation during a check never counts a run or starts a recovery turn', async (t) => {
  const b = scene(t);
  const s = b.part.store.add({ name: 'Guarded form', lines: ['checkpoint Missing', 'press New'] });
  b.uia.find = async () => { b.agent.halt(); return { name: 'Missing' }; };
  await b.pages.run({ id: s.id });
  await b.idle();
  assert.deepEqual([s.runs, b.requests.length, b.log.some((l) => l.startsWith('click'))], [0, 0, false]);
  assert.ok(!b.captions.some((c) => /done|stopped at step/i.test(c)));
});

test('all entry points validate actual values from a file before starting, including nested conditionals', async (t) => {
  const b = scene(t);
  const s = b.part.store.add({ name: 'Daily opener', lines: ['open {app}'], params: [{ key: 'app', label: 'App', ask: true }] }, 'file');
  const values = { app: 'PowerShell' };
  assert.throws(() => b.pages.rehearse({ id: s.id, values }), /Step 1.*command window/);
  await assert.rejects(b.pages.run({ id: s.id, values }), /Step 1.*command window/);
  await b.talk.submit('do my daily opener for PowerShell');
  await b.idle();
  assert.match(b.captions.at(-1), /Step 1.*command window/);
  assert.ok(!b.agent.running && !b.log.length && !b.requests.length && !s.runs);
  assert.throws(() => proper({ name: 'Nested', lines: ['if New: if Saved: key win+r'] }, { from: 'file' }), /Run box/);
  assert.throws(() => proper({ name: 'Nested', lines: ['if New: checkpoint Saved'] }), /of its own/);
  assert.throws(() => linesOf({ lines: ['byeye An icon', 'checkpoint Saved'] }, {}), /Step 1 needs a picture/);
  assert.throws(() => linesOf({ lines: ['press {label}'] }, { label: 'Ctrl+W' }), /changes the action/);
  assert.throws(() => linesOf({ lines: ['tab {name}'] }, { name: 'Close report' }), /changes the action/);
  assert.throws(() => linesOf({ lines: ['if {label}: press Save'] }, { label: 'Ready: type Report' }), /changes the action/);
});
