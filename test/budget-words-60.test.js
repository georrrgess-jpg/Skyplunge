'use strict';
// Exercise Cost coach through the same routing as the bar, with a pretend PC and ledger.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');

for (const [spent, balance] of [[0.75, /\$1\.25 left of \$2\.00/], [2, /reached its \$2\.00 spending limit/]]) {
  test('budget and Saver requests stay private with $' + spent + ' spent of $2', async (t) => {
    const b = await everyone(t, { bare:true, pages:new Map(), real:true });
    const { ctx, talk, agent } = b, { purse } = ctx.parts.start;
    const grab = t.mock.method(b.screen, 'grab');
    const approval = t.mock.method(agent, 'askApproval', async () => ({ yes:false }));
    const history = structuredClone(agent.history), replies = [], asked = [];
    talk.on('local-caption', (c) => replies.push(c));
    talk.on('asked', (text) => asked.push(text));
    agent.limit = 2;
    agent.spent = spent;
    purse.count(0.75);
    purse.note('speak', 0.25);
    purse.note('search', 0.15);
    purse.note('listen', 0.35);
    ctx.settings.sessionSaver = false;
    const submit = (text) => talk.submit(text, { direct:'typed' });
    const ask = async (text, expected) => {
      await submit(text);
      assert.equal(replies.length, 1, text);
      const reply = replies.pop();
      assert.match(reply.text, expected, text);
      assert.equal(reply.read, false, text);
    };
    await ask('What is my remaining session budget?', balance);
    await ask("What's my session budget?", balance);
    await ask('How much of my session budget do I have left?', balance);
    await ask('How much do I have left in my session budget?', balance);
    await ask('How much of my session budget is left?', balance);
    await ask('How much did Bob spend on voice today?', /Spoken replies.*\$0\.25/);
    await ask('How much did Bob spend on searches today?', /Web search.*\$0\.15/);
    await ask('Is Session Saver turned on?', /Session Saver is off/);
    assert.deepEqual(b.opened, []);

    const win = { isVisible:() => true, isFocused:() => true };
    ctx.home.window = () => win;
    await submit('Turn Session Saver on for this session');
    assert.equal(b.opened.pop(), 'coach');
    const { report, id } = await ctx.home.ask('coach', 'view');
    assert.match(report.text, /Use Session Saver.*confirm/);
    assert.equal(ctx.settings.sessionSaver, false);
    await ctx.home.ask('coach', 'session', { id, on:true });
    assert.equal(ctx.settings.sessionSaver, true);
    ctx.home.window = () => null;
    await ask('Is Session Saver still on?', /on until Bob rests/);
    await submit('Switch off Session Saver for this session');
    assert.equal(b.opened.pop(), 'coach');
    assert.match((await ctx.home.ask('coach', 'view')).report.text, /End Session Saver.*confirm/);
    assert.equal(ctx.settings.sessionSaver, true);

    const pending = agent.approval = { id:7, question:'Proceed?' };
    await submit('What’s my remaining session budget?');
    assert.equal(agent.approval, pending);
    assert.deepEqual(replies, []);
    assert.deepEqual(b.opened, []);
    agent.approval = null;
    assert.equal(grab.mock.callCount(), 0);
    assert.equal(approval.mock.callCount(), 0);
    assert.deepEqual(agent.history, history);
    assert.deepEqual([asked, b.requests, b.asides, b.spoken], [[], [], [], []]);
  });
}

test('Cost coach leaves lookalike questions and compound requests alone', async (t) => {
  const { parts } = await everyone(t, { bare:true, pages:new Map(), real:true });
  for (const text of [
    'What is my remaining grocery budget?', 'What’s my session budget for photography?',
    'How much of my therapy session budget do I have left?', 'What is my OpenAI balance?',
    'Is battery saver still on?', 'Is Session Saver turned on in Chrome?',
    'Turn Session Saver on for this session and open my files', 'Turn off Session Saver for all sessions',
    'How much did Bob spend on voice lessons today?', 'How much did I spend on searches today?',
    'How much did Bob spend on searches for flights today?', 'What did that cost?',
  ]) assert.equal(parts.coach.command(text), null, text);
});
