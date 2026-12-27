'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { costPeriods } = require('../src/main/cost-periods');
const { question, answer } = require('../src/main/cost-answers');

test('local cost answers clearly distinguish a zero amount, unavailable detail and a tiny charge', () => {
  const periods = costPeriods({
    days:{ '2026-01-01':0.15, '2026-01-02':0.001, '2026-01-03':0.0001 },
    kinds:{ '2026-01-01':{ search:0.10 }, '2026-01-02':{ speak:0.001 }, '2026-01-03':{ think:0.0001 } },
  }, new Date(2026, 0, 3));
  const ask = (text) => answer(question(text), { periods });
  assert.match(ask('How much did Bob spend on web searches today'),/No web search charges recorded/);
  assert.match(ask('How much did you spend on model requests today'),/less than \$0.001/);
  assert.match(ask('How much did Bob spend on spoken replies yesterday'),/estimated \$0.001/);
  assert.match(ask('How much has Bob spent on web search this week'),/at least \$0.10/);
  assert.match(ask('How much have you spent on transcription this month'),/amount unknown/);
  assert.match(ask('Compare your costs today'),/Yesterday.*\$0.001.*Spoken replies fell/);
  assert.match(ask("Compare Bob's API costs this week"),/Previous seven days.*no charges recorded/);
  assert.match(ask('What did Bob spend yesterday'),/Yesterday.*estimated \$0.001/);
  assert.match(ask('Is Session Saver on'),/Session Saver is off/);
});

test('a local budget answer distinguishes remaining permission from the next session’s base limit', () => {
  const q = question('How much of my Bob session budget is left');
  assert.deepEqual(q, question('How much is left in my session budget'));
  assert.match(answer(q, { awake:false, limit:1 }), /Next session.*\$1.00/);
  assert.match(answer(q, { awake:true, limit:2.25, left:1 }), /\$1.00 left of \$2.25/);
  assert.match(answer(q, { awake:true, limit:2.25, left:0 }), /reached its \$2.25/);
  assert.equal(question('How much of my grocery budget is left'), undefined);
});

test('receipts do not claim general shopping, provider balances or another person’s expenses', () => {
  for (const text of [
    'How much did I spend yesterday', 'How much did you spend on apples today', 'What did Bob buy yesterday',
    'How much did you spend on web search ads today', 'What did we spend on tickets this week',
    'What is my OpenAI balance', 'How much did that cost', 'How much did Bob spend on a transcription service',
    'How much did Bob spend on model requests today and tomorrow', 'Is battery saver on', 'Turn on Session Saver',
  ]) assert.equal(question(text), undefined, text);
});

test('an exact cost question stays local on the bar and in resting Home, without a key or changing an approval', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t, { bare:true, pages:new Map() });
  const { ctx, talk, agent } = b, { purse } = ctx.parts.start, answers = [];
  ctx.settings.key = () => '';
  talk.on('local-caption', (c) => answers.push(c));
  const today = new Date(), yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  purse.count(1, yesterday.getTime());
  purse.note('speak', 1, yesterday.getTime());
  purse.count(0);
  purse.count(0.75, today.getTime());
  purse.note('listen', 0.75, today.getTime());
  const history = structuredClone(agent.history);
  await talk.submit('How much did Bob spend on transcription today?', { direct:'typed' });
  await talk.submit('Compare Bob’s costs today', { direct:'typed' });
  ctx.settings.sessionSaver = true;
  await talk.submit('Is Session Saver on?', { direct:'typed' });
  assert.equal(answers.length, 3);
  assert.match(answers[0].text, /Transcription.*\$0.75/);
  assert.match(answers[1].text, /\$0.75.*Yesterday.*\$1.00/);
  assert.match(answers[2].text, /on until Bob rests/);
  assert.equal(answers.some((a) => a.read), false);
  agent.approval = { id:4, question:'Proceed?' };
  await talk.submit('Is Session Saver enabled?', { direct:'typed' });
  assert.equal(agent.approval.id, 4);
  assert.equal(answers.length, 3);
  agent.approval = null;
  assert.deepEqual(agent.history, history);
  talk.end();
  const command = await ctx.parts.start.run('How much did Bob spend yesterday?', true);
  assert.equal(command.taken, true);
  assert.equal(talk.active, false);
  assert.equal(b.opened.at(-1), 'coach');
  const { report } = await ctx.home.ask('coach', 'view');
  assert.equal(report.span, 'yesterday');
  assert.match(report.text, /Yesterday.*\$1.00/);
  assert.equal((await ctx.home.ask('coach', 'view')).report, undefined);
  await ctx.parts.start.run('Please open Session Saver', true);
  assert.equal(talk.active, false);
  assert.equal(ctx.settings.sessionSaver, false);
  for (const command of ['Use Session Saver', 'Turn Session Saver on', 'Please enable Session Saver', 'Switch on Session Saver']) {
    assert.ok((await ctx.parts.start.run(command, true)).taken);
    assert.match((await ctx.home.ask('coach', 'view')).report.text, /Use next session.*confirm/);
    assert.equal(ctx.settings.sessionSaver, false);
  }
  await ctx.parts.start.run('Turn off Session Saver', true);
  assert.match((await ctx.home.ask('coach', 'view')).report.text, /Session Saver is off/);
  ctx.settings.sessionSaver = true;
  await ctx.parts.start.run('Turn off Session Saver', true);
  assert.match((await ctx.home.ask('coach', 'view')).report.text, /End Session Saver.*confirm/);
  assert.equal(ctx.settings.sessionSaver, true);
  for (const unrelated of ['Turn on battery saver', 'Turn off Session Saver and open a document', 'Write about Session Saver']) {
    assert.equal(ctx.parts.coach.command(unrelated), null);
  }
  assert.equal(talk.active, false);
  assert.equal(b.asides.length, 0);
  assert.equal(b.requests.length, 0);
});
