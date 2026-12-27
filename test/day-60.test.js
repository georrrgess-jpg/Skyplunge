'use strict';
// Home never offers approval for an incomplete question or a replay for protected work.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { needs, ideas } = require('../src/main/day');

test('long, missing or multi-line terms need a full review before approval', () => {
  for (const question of ['Send ' + 'example '.repeat(24) + 'to a new address?', 'Send this?\nThis replaces the existing item.', '', '   ']) {
    const [item] = needs({ hasKey: true, crew: { ask: { id: 1, question } } });
    assert.equal(item.acts.length, 1);
    assert.equal(item.acts[0].go, 'crew');
    assert.ok(!item.acts[0].call);
  }
});

test('a rule summary never approves details such as a destination or renamed file', () => {
  for (const name of ['Report', 'A'.repeat(90), 'A\nB', '']) {
    const rule = { id: 9, name, at: Date.now(), state: 'asking', shown: { name: 'report.pdf', to: 'final.pdf', folder: 'Shared' } };
    const [item] = needs({ hasKey: true, rules: { runs: [rule] } });
    assert.deepEqual(item.acts.map((a) => a.go), ['rules']);
    assert.ok(!item.acts[0].call);
  }
});

test('no retry is offered on the Start page after a refusal, uncertain result or review-limited job', () => {
  for (const blocked of [{ noReplay: true }, { retryBlocked: true }]) {
    const job = { ...blocked, id: 'scope', title: 'Review change', line: 'Stopped.', state: 'failed', over: Date.now() };
    const [item] = needs({ hasKey: true, crew: { past: [job] } });
    assert.deepEqual(item.acts.map((a) => a.go), ['crew']);
  }
});

test('suggestions built from history or user-provided names always start as drafts', () => {
  const now = Date.UTC(2026, 0, 10, 17);
  const jobs = [1, 2, 3].map((days) => ({ text: 'Send the summary', at: now - days * 86400000 }));
  const choices = ideas({ jobs, setups: [{ name: 'Writing' }], skills: [{ name: 'weekly chores' }] }, now);
  for (const example of ['Send the summary', 'Open my Writing setup', 'Do my weekly chores']) {
    assert.equal(choices.find((x) => x.text === example)?.draft, true, example);
  }
});
