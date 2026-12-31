'use strict';
// What the page, the voice and the start page are told of a goal.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { summary, whole, path, kindOf } = require('../src/main/goals/view');
const example = require('./goals-example');
const { step } = example;

const NOW = example.NOW;

test('the example at a glance', () => {
  const [draft, going, done] = example.goals.map((g) => summary(g, NOW));
  assert.deepEqual(going.due, { day: '2027-03-09', text: '9 March', left: 19, sure: true, is: 'departure' });
  assert.deepEqual([going.done, going.all, going.next, going.needs, going.late], [4, 16, 'Check your passport, was for yesterday', 6, true]);
  assert.deepEqual([draft.needs, draft.late, draft.next], [0, false, 'Research plants and sound']);
  assert.deepEqual([done.part, done.next, done.needs, done.late], [1, '', 0, false]);
});

test('the whole of one: what needs them, what is next, what was made, and all steps by week', () => {
  const v = example.view('lisbonab', { left: { usd: 0.09, steps: 2 }, moved: { day: '2027-03-10' } });
  assert.deepEqual(v.need.decisions, [{ id: 's8', question: 'Where do you go for a day?', options: example.going.steps[7].options, pick: 0 }]);
  assert.deepEqual(v.need.steps.map((s) => [s.id, s.state, s.acts]), [['s9', 'part', ['take', 'again', 'mine']], ['s10', 'failed', ['again', 'mine', 'skip']], ['s12', 'look', ['take', 'again']], ['s13', 'held', ['press', 'mine', 'skip']]]);
  assert.deepEqual(v.need.other.map((o) => [o.kind, o.text, o.usd, o.day]), [['limit', '2', 0.09, ''], ['day', '10 March', 0, '2027-03-10'], ['redo', 'Say what weather to pack for', 0.02, '']]);
  assert.equal(v.needs, v.need.decisions.length + v.need.steps.length + v.need.other.length, 'what is counted is what stands there');
  assert.deepEqual([v.next.yours.id, v.next.mine.map((s) => s.id)], ['s14', ['s4']]);
  assert.deepEqual(v.made.map((m) => [m.id, m.missing, !!m.old]), [['s11', '', true], ['s9', 'The times of the tile museum are missing.', false], ['s7', '', false], ['s1', '', false]]);
  assert.deepEqual(v.steps.map((w) => w.title), ['Earlier', 'This week', 'Next week', 'Week of 1 March', 'Done']);
  assert.equal(v.steps[2].list.find((s) => s.id === 's6').waits, 'Which hotel do you take?');
  assert.equal(v.steps.flatMap((w) => w.list).length, 17);
  assert.deepEqual([v.facts.find((f) => f.key === 'city').uses, v.undo, v.early], [10, true, null]);
  assert.ok(!/[{}]/.test(v.next.mine[0].what), 'gaps are filled');
});

test('files have names and kinds and no paths, and a finished goal says how early it was', () => {
  const v = example.view('birthday');
  assert.deepEqual(v.made[0].files, [{ name: 'Invitation.png', kind: 'picture' }]);
  assert.ok(!JSON.stringify(v).includes('Somebody'));
  assert.deepEqual([v.early, v.need, v.next], [2, { decisions: [], steps: [], other: [] }, { yours: null, mine: [] }]);
  assert.deepEqual(['a.docx', 'b.XLSX', 'c.pdf', 'd.mp4', 'e'].map(kindOf), ['document', 'sheet', 'pdf', 'film', 'file']);
});

test('dots on the path stand in order and apart, with and without days', () => {
  for (const g of [...example.goals, { ...example.draft, steps: Array.from({ length: 24 }, (_, i) => step(`s${i}`, 'x', 'bob', { day: '2027-02-18' })) }, { ...example.draft, due: null, steps: [step('s1', 'x', 'you')] }, { ...example.draft, steps: [] }]) {
    const x = path(g, NOW).map((p) => p.x), gap = Math.min(0.05, 1 / Math.max(1, x.length - 1));
    assert.equal(x.length, g.steps.length);
    x.forEach((v, i) => assert.ok(v >= 0 && v <= 1 && (!i || v - x[i - 1] >= gap - 1e-3), `${x}`));
  }
});

test('a goal that has only just begun to be one can be shown too', () => {
  const bare = { ...example.draft, title: 'Move', done: '', due: null, facts: [], steps: [], log: [], limit: 0, guess: 0 }, v = whole(bare, { now: NOW });
  assert.deepEqual([v.due, v.next.yours, v.made, v.steps, v.path, v.all, v.part], [null, null, [], [], [], 0, 0]);
});
