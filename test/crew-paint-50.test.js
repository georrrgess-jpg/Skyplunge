'use strict';
// The real Jobs queue and Workshop with the drawing held at the file writer.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bob, until } = require('./crew-rig');

async function drawing(t, limited = false) {
  const r = await bob(t), { jobs } = r.talk;
  const stop = new AbortController(), file = path.join(r.dir, 'crew.json');
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });
  jobs.notBefore = Infinity; // start the queued request explicitly
  if (limited) r.talk.review = { current: () => ({ limited:true }) };
  const job = jobs.lineUp('Draw an apple in Paint', { title:'Apple', polite:true });
  r.talk.submit = async (text, { onDrawing }) => {
    assert.equal(text,job.text);
    r.agent.studio = { job:{ stop } };
    onDrawing(done);
  };
  const running = jobs.start(job);
  await until(() => jobs.rendering === job);
  async function saved() {
    await r.crew.saving();
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,'utf8')) : { under:[], past:[] };
  }
  return { ...r, job, stop, finish, running, saved };
}

test('a queued picture stays visible and recoverable until its file is complete', async (t) => {
  const { job, page, finish, running, saved } = await drawing(t);
  const [card] = page.state().jobs;
  assert.equal(card?.id,job.id);
  assert.equal(card.state,'working');
  assert.match(card.step,/drawing/i);
  assert.deepEqual(Object.entries(card.can).filter(([,can]) => can),[]);
  for (const action of ['pause','resume','first','now','move']) assert.throws(() => page[action](job.id), action);
  assert.throws(() => page.tell({ id:job.id, text:'Change it' }));
  const { under } = await saved();
  assert.equal(under.length,1);
  assert.deepEqual(under[0],{ id:job.id, title:'Apple', ask:'Draw an apple in Paint', kind:'hands', at:under[0].at, begun:true });
  assert.ok(under[0].at > 0);
  finish({ ok:true });
  await running;
  assert.deepEqual(page.state().jobs,[]);
  const closed = await saved();
  assert.deepEqual(closed.under,[]);
  assert.equal(closed.past[0].state,'done');
  assert.notEqual(closed.past[0].step,card.step);
});

test('Stop removes a rendering picture and a late completion cannot bring it back', async (t) => {
  const { job, page, stop, finish, running, saved } = await drawing(t);
  assert.equal((await saved()).under[0]?.id,job.id);
  assert.deepEqual(page.drop(job.id).jobs,[]);
  assert.ok(stop.signal.aborted);
  assert.deepEqual((await saved()).under,[]);
  finish({ ok:true });
  await running;
  assert.deepEqual(page.state().jobs,[]);
  assert.deepEqual(page.state().past,[]);
});

test('a rejected drawing is recorded as failed without a second interrupted job on restart', async (t) => {
  const { page, finish, running, saved } = await drawing(t);
  const log = t.mock.method(console,'error',() => {});
  finish(Promise.reject(Error('Fixture drawing failed')));
  await running;
  assert.equal(log.mock.callCount(),1);
  assert.equal(log.mock.calls[0].arguments.at(-1),'Fixture drawing failed');
  assert.deepEqual(page.state().jobs,[]);
  const closed = await saved();
  assert.deepEqual(closed.under,[]);
  assert.deepEqual(closed.past.map((p) => p.state),['failed']);
  assert.notEqual(closed.past[0].step,'Drawing');
});

test('review-limited drawings are visible but excluded from crash recovery', async (t) => {
  const { job, page, finish, running, saved } = await drawing(t,true);
  assert.equal(job.noReplay,true);
  assert.equal(page.state().jobs[0]?.id,job.id);
  assert.deepEqual((await saved()).under,[]);
  page.drop(job.id);
  finish({ stopped:true });
  await running;
  assert.deepEqual((await saved()).under,[]);
});
