'use strict';
// The real Undo wrapper, session and Run guard on a synthetic desktop.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { bob } = require('./undo-rig');
const { Call } = require('../src/main/talk/call');

test('with Undo enabled, Run stays on the local approval surface and off live speech', async (t) => {
  const { agent, input, uia, talk, questions, log } = await bob(t);
  input.title = 'Run';
  input.windows = [{ id:11, exe:'explorer', title:'Run', front:true }];
  input.windowAt = () => 11;
  uia.focused = async () => ({ type:50004, name:'Open:', x:120, y:80, w:200, h:24, runtime:'field', password:false, value:'private-demo.exe' });
  uia.lookAt = async (x,y) => ({ mine:x === 120 && y === 80, runtime:'field' });
  const sent = [], events = [];
  const call = Object.assign(Object.create(Call.prototype), { agent, line:{ tell: (_kind, text) => sent.push(text) } });
  talk.on('approval', (a) => {
    events.push(a);
    call.question(a);
    if (a) {
      sent.push(call.situation());
      agent.answer(false,'leave it alone',a.id);
    }
  });
  await assert.rejects(agent.guardRunSubmit(), { refused:true, why:'leave it alone' });
  assert.equal(questions[0].question,'Run “private-demo.exe”?');
  assert.equal(questions[0].local,true);
  assert.deepEqual(events,[questions[0],null]);
  assert.equal(agent.approval,null);
  assert.match(sent.join(' '),/private confirmation/i);
  assert.doesNotMatch(sent.join(' '),/private-demo/);
  assert.deepEqual(log,[]);
});

test('ordinary approvals still return the answer and record only the accepted outside action', async (t) => {
  const { agent, input, questions, undo, job } = await bob(t);
  input.windows = [{ id:1, exe:'chrome', title:'Sample - Google Chrome', front:true }];
  agent.emit('begin',{ text:'Review the draft' });
  const no = agent.askApproval('Delete the draft?');
  assert.equal(questions[0].local,undefined);
  agent.answer(false,'keep it',questions[0].id);
  assert.deepEqual(await no,{ yes:false, why:'keep it' });
  const yes = agent.askApproval('Send the draft?');
  assert.equal(questions[1].local,undefined);
  agent.answer(true,'',questions[1].id);
  assert.deepEqual(await yes,{ yes:true, why:'' });
  agent.emit('finished');
  await undo.settled();
  assert.equal(job().outcome,'done');
  assert.deepEqual(job().steps.filter((s) => s.op === 'out').map((s) => s.what),['Send the draft']);
});
