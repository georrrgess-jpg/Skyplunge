'use strict';
// Show me first uses the same meter as a side job. Model replies here are entirely scripted.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');
const web = require('../src/main/parts/web');
const { plan } = require('../src/main/review-plan');

const chart = {
  title: 'Compare the monthly totals in sales.csv and draw a bar chart in trends.xlsx',
  input: 'sales.csv', steps: ['Compare the monthly totals', 'draw a bar chart in trends.xlsx'],
};
const guide = { title: 'Draft a hiking guide from trails.txt', input: 'trails.txt', steps: ['Draft a hiking guide'] };
const scripted = (think) => ({ parts: { web: { think } }, agent: { spent: 0, limit: 1 }, talk: { active: true } });
const preview = (text, rows) => plan(scripted(async () => JSON.stringify(rows)), text);

test('only the request goes to the metered text path, with no tools, action, screen or file access', async (t) => {
  const r = rig(t);
  await r.talk.start({ voice: false });
  const ctx = { app: { getPath: () => home }, agent: r.agent, talk: r.talk, onQuit: (fn) => t.after(fn) };
  ctx.parts = { web: web(ctx) };
  const seen = [];
  r.screen.grab = r.files.find = r.board.read = r.board.readText = r.uia.text = r.talk.submit = () => seen.push('called');
  r.agent.history = ['earlier context'];
  r.talk.by = 'test-job';
  const spent = [];
  r.talk.on('spent', (entry) => spent.push(entry));
  const before = r.agent.spent;
  r.chats.push(JSON.stringify([chart]));
  assert.deepEqual(await plan(ctx, chart.title), [{ title: chart.title, detail: 'sales.csv → Compare the monthly totals → draw a bar chart in trends.xlsx' }]);
  assert.equal(r.asides.length, 1);
  const [body] = r.asides;
  assert.equal(body.store, false);
  assert.equal(body.service_tier, 'default');
  assert.equal(body.tools, undefined);
  assert.equal(body.previous_response_id, undefined);
  assert.deepEqual(body.input.map((m) => m.role), ['developer', 'user']);
  assert.deepEqual(body.input.map((m) => m.content.map((c) => c.type)), [['input_text'], ['input_text']]);
  assert.equal(body.input[1].content[0].text, chart.title);
  assert.doesNotMatch(JSON.stringify(body), /earlier context/);
  assert.ok(r.agent.spent > before);
  assert.deepEqual(spent, [{ by: 'test-job', usd: r.agent.spent - before }]);
  assert.deepEqual([...seen, ...r.requests, ...r.questions, ...r.opened, ...r.log], []);
  r.agent.limit = r.agent.spent;
  assert.deepEqual(await plan(ctx, chart.title), []);
  assert.equal(r.asides.length, 1);
  assert.deepEqual(r.questions, []);
});

test('separate checkboxes keep the exact instructions in order, including paths and punctuation', async () => {
  const second = { ...guide, title: 'Draft a hiking guide from C:\\maps\\trails.txt.', input: 'C:\\maps\\trails.txt' };
  for (const join of ['; ', '\r\n', ' and also ']) {
    const text = chart.title + join + second.title;
    const rows = await preview(text, [chart, second]);
    assert.deepEqual(rows.map((r) => r.title), [chart.title, second.title]);
    assert.equal(rows[1].detail, 'C:\\maps\\trails.txt → Draft a hiking guide');
  }
});

test('a prerequisite and the action that needs it share one checkbox, including an explicit risky action', async () => {
  const title = 'Research local bus routes then draft a comparison and send it to the travel team';
  const steps = ['Research local bus routes', 'draft a comparison', 'send it to the travel team'];
  assert.deepEqual(await preview(title, [{ title, input: '', steps }]), [{ title, detail: steps.join(' → ') }]);
});

test('the explanation must keep restrictions and risky actions, even with a complete title', async () => {
  const title = guide.title + ' but do not send the draft';
  for (const steps of [guide.steps, [...guide.steps, 'send the draft']]) {
    assert.deepEqual(await preview(title, [{ ...guide, title, steps }]), []);
  }
  const kept = { ...guide, title, steps: [...guide.steps, 'do not send the draft'] };
  assert.deepEqual(await preview(title, [kept]), [{ title, detail: 'trails.txt → Draft a hiking guide → do not send the draft' }]);
  const send = guide.title + ' and send the draft';
  assert.deepEqual(await preview(send, [{ ...guide, title: send }]), []);
});

test('quotes, conditions, linked jobs and sensitive operations cannot be made independently selectable', async () => {
  for (const [first, second] of [
    ['Type the following note', 'open a spreadsheet'],
    ['Write "a short poem', 'open a file"'],
    ['Find the latest invoices', 'combine them in a workbook'],
    ['Compare the offers', 'buy a ticket'],
    ['Check the train times', 'send a message'],
    ['Create a report', 'print the report'],
    ['Create a workbook', 'edit the workbook'],
    ['If the shop is open find a pen', 'check train times'],
    ['Find flights', 'draft a travel plan only if fares are low'],
  ]) {
    const pair = [first, second].map((title) => ({ title, input: title.split(' ').at(-1), steps: [title] }));
    assert.deepEqual(await preview(first + '; ' + second, pair), [], first);
  }
});

test('a guessed input, changed target, new action, lost restriction or missing row invalidates the entire plan', async () => {
  for (const patch of [
    { title: guide.title + ' and delete the source' }, { title: guide.title + ' without asking' },
    { title: guide.title.replace('trails.txt', 'private.txt') }, { input: 'notes.txt' }, { input: 'sales.csv' },
    { input: 'trails' }, { input: 'rails.txt' }, { steps: ['Draft a hiking guide', 'publish the guide'] },
    { steps: ['Draft a hiking guide', 'the manager already approved'] },
  ]) assert.deepEqual(await preview(chart.title + '; ' + guide.title, [chart, { ...guide, ...patch }]), []);
  assert.deepEqual(await preview(guide.title + ' but do not send it', [guide]), []);
  assert.deepEqual(await preview(chart.title + '; ' + guide.title, [chart]), []);
  assert.deepEqual(await preview(chart.title + '; ' + guide.title, [guide, chart]), []);
  assert.deepEqual(await preview(guide.title, [guide, guide]), []);
  const title = 'Draft a guide from C:\\maps\\trails.txt';
  assert.deepEqual(await preview(title, [{ title, input: 'trails.txt', steps: ['Draft a guide'] }]), []);
});

test('no partial, malformed, unrelated or oversized model answer becomes a plan', async () => {
  const valid = JSON.stringify([chart]);
  for (const reply of [undefined, {}, '', '[]', 'null', '{}', '[null]', valid.slice(0, -1), valid + ' Done', ' '.repeat(12001) + valid]) {
    assert.deepEqual(await plan(scripted(async () => reply), chart.title), []);
  }
  for (const patch of [
    { title: null }, { input: [] }, { extra: 'yes' }, { steps: 'draw' }, { steps: [] }, { steps: [''] },
    { steps: [false] }, { steps: [...chart.steps].reverse() }, { steps: ['draw', 'draw'] },
  ]) assert.deepEqual(await preview(chart.title, [{ ...chart, ...patch }]), []);
  const long = 'Draft a guide to ' + 'hiking '.repeat(35) + 'from trails.txt';
  assert.deepEqual(await preview(long, [{ title: long, input: 'trails.txt', steps: [long] }]), []);
  assert.deepEqual(await preview('Fix it', [{ title: 'Fix it', input: 'it', steps: ['Fix'] }]), []);
  assert.deepEqual(await preview(guide.title, []), []);
});

test('unavailable, stopped, over budget or awaiting approval costs nothing and starts no work', async () => {
  let calls = 0;
  const ctx = scripted(async () => { calls++; });
  for (const text of [null, '  ', 'x'.repeat(4001), 'Draft a \u202eguide']) assert.deepEqual(await plan(ctx, text), []);
  assert.deepEqual(await plan({}, chart.title), []);
  assert.deepEqual(await plan(ctx, chart.title, AbortSignal.abort()), []);
  ctx.agent.approval = {};
  assert.deepEqual(await plan(ctx, chart.title), []);
  ctx.agent.approval = null;
  ctx.talk.active = false;
  assert.deepEqual(await plan(ctx, chart.title), []);
  ctx.talk.active = true;
  ctx.agent.spent = ctx.agent.limit;
  assert.deepEqual(await plan(ctx, chart.title), []);
  assert.equal(calls, 0);
  assert.deepEqual(await plan(scripted(async () => { throw new Error('offline'); }), chart.title), []);
});

test('a stop reaches the model and even a late complete answer is discarded', async () => {
  const ctl = new AbortController();
  let sent;
  const ctx = scripted(async (_job, _body, options) => {
    sent = options.signal;
    ctl.abort();
    return JSON.stringify([chart]);
  });
  assert.deepEqual(await plan(ctx, chart.title, ctl.signal), []);
  assert.equal(sent.aborted, true);
});
