'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { direct } = require('../src/main/daily/common');
const paper = require('../src/main/parts/paper');

async function panel(t) {
  const dir = mkdtempSync(join(tmpdir(),'paper-'));
  const win = Object.assign(new EventEmitter(),{isVisible:() => true,isFocused:() => true});
  const calls = [], readings = [], talk = {use(){}};
  let actions, fetched = 0, stops = 0;
  const speaker = Object.assign(new EventEmitter(),{
    mode:() => 'natural', muted:() => false,
    stop() { stops++; this.emit('silence'); },
    say(words,options) { readings.push({words,options}); this.emit('windows',words); },
  });
  const home = {window:() => win, page:(_,h) => { actions = h; },tell:(page,data) => calls.push({page,data})};
  const safeStorage = {isEncryptionAvailable:() => true,encryptString:(s) => Buffer.from(s),decryptString:(b) => b.toString()};
  const ctx = {app:{getPath:() => dir},home,talk,speaker,electron:{safeStorage},parts:{},settings:{key:() => ''},onQuit:(fn) => t.after(fn)};
  const feeds = 'https://news.example.org/feed';
  paper(ctx,{fetchFeed:async () => {
    fetched++;
    return ['Canal path opens','Garden saves rare seeds'].map((title,i) => ({
      title,link:feeds+'/'+i,summary:'A town report.',source:'news.example.org',date:0,
    }));
  }});
  const id = actions.enter();
  const call = async (name,data) => actions[name]({id,data});
  await call('save',{feeds});
  const {issue:{at}} = await call('create');
  calls.length = 0;
  return {call,at,talk,speaker,win,readings,calls,stops:() => stops,fetched:() => fetched,leave:() => actions.leave(id)};
}

test('Paper reads only the requested selection locally, without fetching again', async (t) => {
  const {call,at,readings,fetched,speaker,stops,leave} = await panel(t);
  await call('readStory',{at,i:1});
  assert.match(readings[0].words,/Garden saves rare seeds.*news.example.org/);
  assert.doesNotMatch(readings[0].words,/Canal/);
  assert.equal((await call('view')).selected,1);
  await call('readHeadlines',at);
  assert.match(readings[1].words,/1. Canal path opens.*2. Garden saves rare seeds/);
  assert.doesNotMatch(readings[1].words,/example.org/);
  assert.ok(readings.every(({options}) => options.as === 'windows'));
  assert.equal(fetched(),1);
  assert.equal(stops(),1);
  speaker.emit('windows','Guide step from another tool');
  leave();
  assert.equal(stops(),1);
  assert.equal(speaker.listenerCount('silence'),0);
});

test('Paper voice and panel share selection, ignore duplicate reads and votes, and stop on leave', async (t) => {
  const {call,at,talk,readings,calls,stops,leave} = await panel(t);
  await call('select',{at,i:1});
  const say = (s) => direct(talk,s,'spoken').run();
  say('more like this');
  say('more like this');
  assert.deepEqual((await call('view')).issue.votes,{1:1});
  assert.deepEqual(calls,[{page:'paper',data:{refresh:true,keepStory:true}}]);
  say('less of that');
  assert.deepEqual((await call('view')).issue.votes,{1:-1});
  say('read it to me');
  await call('read',at);
  assert.equal(readings.length,1);
  assert.match(readings[0].words,/End of the paper/);
  say('stop reading');
  say('read it to me');
  assert.equal(readings.length,2);
  leave();
  assert.equal(stops(),2);
  assert.equal(direct(talk,'read it to me'),undefined);
});

test('Paper rejects stale editions, bad indices, muted reads and focus changes', async (t) => {
  const {call,at,talk,readings,speaker,win} = await panel(t);
  await assert.rejects(call('readHeadlines',at-1),/edition/);
  for (const i of [-1,2,'1',.5]) await assert.rejects(call('readStory',{at,i}),/story/);
  speaker.muted = () => true;
  await assert.rejects(call('readStory',{at,i:0}),/muted/);
  speaker.muted = () => false;
  const intent = direct(talk,'read it to me','spoken');
  win.isFocused = () => false;
  assert.equal(direct(talk,'more like this'),undefined);
  assert.match(intent.run().answer,/Return/);
  await assert.rejects(call('readHeadlines',at),/Return/);
  assert.equal(readings.length,0);
});
