'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { costPeriods } = require('../src/main/cost-periods');
const { question, answer } = require('../src/main/cost-answers');

test('answers about his cost tell apart nothing, what was not noted, and a tiny sum', () => {
  const periods = costPeriods({
    days:{ '2026-01-01':0.15, '2026-01-02':0.001, '2026-01-03':0.0001 },
    kinds:{ '2026-01-01':{ search:0.10 }, '2026-01-02':{ speak:0.001 }, '2026-01-03':{ think:0.0001 } },
  }, new Date(2026, 0, 3));
  const ask = (text) => answer(question(text), { periods, level:'balanced', usual:'balanced', today:'' });
  assert.equal(ask('How much did Bob spend on web searches today'), 'Nothing for searching the web today.');
  assert.equal(ask('How much did you spend on model requests today'), 'Less than a tenth of a cent for thinking and looking at the screen today.');
  assert.equal(ask('How much did Bob spend on spoken replies yesterday'), 'About 0.1 cents for speaking yesterday.');
  assert.match(ask('How much has Bob spent on web search this week'), /^At least 10 cents for searching the web/);
  assert.match(ask('How much have you spent on transcription this month'), /^I don’t know for listening/);
  assert.match(ask('Compare your costs today'), /today, 0\.1 cents yesterday\. Speaking cost 0\.1 cents less\.$/);
  assert.match(ask("Compare Bob's API costs this week"), /nothing in the seven days before\.$/);
  assert.equal(ask('What did Bob spend yesterday'), 'About 0.1 cents yesterday.');
  assert.equal(ask('Is Session Saver on'), 'Balanced.');
});

test('which way he works, and until when', () => {
  const ask = (more) => answer({ status:true }, { level:'balanced', usual:'balanced', today:'', easy:false, ...more });
  assert.equal(ask({ level:'cheapest', today:'cheapest' }), 'Cheapest until midnight, then Balanced again.');
  assert.equal(ask({ level:'best', usual:'best' }), 'Best.');
  assert.match(ask({ easy:true }), /^The cheapest way until midnight, as today has passed your limit/);
});

test('what he may still spend is told from what he may spend each time', () => {
  const q = question('How much of my Bob session budget is left');
  assert.deepEqual(q, question('How much is left in my session budget'));
  assert.equal(answer(q, { awake:false, limit:1 }), 'I ask you before I spend more than $1.00 in one go.');
  assert.equal(answer(q, { awake:true, limit:2.25, left:1 }), 'About $1.00 of $2.25 are left. Then I ask you.');
  assert.match(answer(q, { awake:true, limit:2.25, left:0 }), /^The \$2\.25 are used up/);
  assert.equal(question('How much of my grocery budget is left'), undefined);
});

test('receipts do not claim general shopping, provider balances or another person’s expenses', () => {
  for (const text of [
    'How much did I spend yesterday', 'How much did you spend on apples today', 'What did Bob buy yesterday',
    'How much did you spend on web search ads today', 'What did we spend on tickets this week',
    'What is my OpenAI balance', 'How much did that cost', 'How much did Bob spend on a transcription service', 'How much did you spend on pictures frames today',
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
  assert.equal(answers[0].text, 'About 75 cents for listening today.');
  assert.match(answers[1].text, /^About 75 cents today, \$1\.00 yesterday/);
  assert.equal(answers[2].text, 'Cheapest until midnight, then Balanced again.');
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
  assert.equal((await ctx.home.ask('coach', 'view')).report, 'About $1.00 yesterday.');
  assert.equal((await ctx.home.ask('coach', 'view')).report, undefined, 'an answer is shown once and not kept');
  ctx.settings.sessionSaver = false;
  await ctx.parts.start.run('Please open Session Saver', true);
  assert.equal(talk.active, false);
  assert.equal(ctx.settings.sessionSaver, false);
  // Today only: said, and done. It can only make him cheaper, and the usual choice stays.
  for (const command of ['Use the cheapest way today', 'Save money today', 'Be cheap today, please', 'Cheapest, only for today', 'Turn on Session Saver']) {
    ctx.settings.sessionSaver = false;
    assert.ok((await ctx.parts.start.run(command, true)).taken, command);
    assert.equal(ctx.settings.sessionSaver, true, command);
  }
  await ctx.parts.start.run('Back to normal today', true);
  assert.equal(ctx.settings.sessionSaver, false);
  for (const unrelated of ['Turn on battery saver', 'Turn off Session Saver and open a document', 'Write about Session Saver', 'Find the cheapest flight today', 'What is the best way to Berlin today', 'Back to the usual page', 'The best phone today']) {
    assert.equal(ctx.parts.coach.command(unrelated), null);
  }
  assert.equal(talk.active, false);
  assert.equal(b.asides.length, 0);
  assert.equal(b.requests.length, 0);
});
