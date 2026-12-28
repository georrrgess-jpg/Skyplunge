'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const dinner = require('../src/main/parts/dinner');

test('Pantry match uses only the reviewed plan and the household’s checks, then breaks ties by prep time',async () => {
  const {pantryMatches} = await import('../src/renderer/home/dinner.js');
  const {plan,view} = require('../src/main/daily/dinner');
  const s = plan({},{fridge:'spinach, lemon, olive oil'});
  const first = view(s);
  assert.deepEqual(pantryMatches({...first,pending:true}),[]);
  assert.ok(pantryMatches(first).some((r)=>r.fridge.length));
  assert.ok(pantryMatches(first).every((r)=>r.missing.length && !r.checked.length));
  s.checked = first.plates[3].items.filter((i)=>!i.have).map((i)=>i.name);
  const next = view(s), before = structuredClone(next);
  const matches = pantryMatches(next);
  assert.equal(matches[0].missing.length,0);
  assert.ok(matches.every((r)=>r.checked.every((i)=>s.checked.includes(i.name))));
  assert.ok(matches.every((r,i)=>!i || r.missing.length >= matches[i-1].missing.length));
  assert.deepEqual(next,before);
  s.checked = first.list.map((i)=>i.name);
  const all = pantryMatches(view(s));
  assert.ok(all.every((r)=>!r.missing.length));
  assert.deepEqual(all.map((r)=>r.meal.minutes),first.plates.map((p)=>p.minutes).sort((a,b)=>a-b));
});

async function kitchen(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'dinner-panel-'));
  const win = Object.assign(new EventEmitter(),{isVisible:() => true,isFocused:() => true});
  const prefs = {voice:false}, lines = [], opened = [];
  let page, stopped = 0;
  const speaker = Object.assign(new EventEmitter(),{mode:() => 'windows', muted:() => false, say:(s,opts) => lines.push([s,opts]), stop:() => stopped++});
  const talk = {use(){}};
  dinner({
    home:{window:() => win,page:(_,actions) => {page = actions;},open(){},tell(){}},
    app:{getPath:() => dir},onQuit:(fn) => t.after(fn),
    settings:{get:(key) => key === 'desktopTools' ? prefs : undefined},
    electron:{safeStorage:{isEncryptionAvailable:() => true,encryptString:(s) => Buffer.from(s),decryptString:(b) => b.toString()}},
    talk, speaker, parts:{quick:{show:(...args) => opened.push(args)}},
  });
  const id = page.enter();
  const ask = async (name,data) => page[name]({id,data});
  const {plates,list} = await ask('plan',{fridge:'peas'});
  return {ask,prefs,speaker,lines,stopped:() => stopped,leave:() => page.leave(id),meal:plates[0],item:list[0],talk,opened};
}

test('Recipe steps and ingredients are local, bounded, revocable and follow voice preferences',async (t) => {
  const {ask,prefs,speaker,lines,stopped,leave,meal} = await kitchen(t);
  const read = (opts) => ask('read',{day:meal.day,id:meal.id,step:0,...opts});
  await read({automatic:true});
  assert.equal(lines.length,0);
  await read({text:'untrusted'});
  assert.deepEqual(lines[0][1],{as:'windows'});
  assert.ok(lines[0][0].endsWith(meal.steps[0]));
  assert.doesNotMatch(lines[0][0],/untrusted/);
  prefs.voice = true;
  await read({step:1,automatic:true});
  assert.ok(lines[1][0].endsWith(meal.steps[1]));
  await read({step:'ingredients'});
  assert.ok(meal.items.every(({quantity,name}) => lines[2][0].includes(quantity+' '+name)));
  await assert.rejects(read({step:meal.steps.length}),/step/);
  await assert.rejects(read({id:meal.id+1}),/changed/);
  speaker.muted = () => true;
  await assert.rejects(read(),/muted/);
  await read({automatic:true});
  assert.equal(lines.length,3);
  speaker.muted = () => false;
  await read();
  const count = stopped();
  leave();
  assert.equal(stopped(),count+1);
  await assert.rejects(read(),/Return/);
});

test('Repeated grocery checks do not toggle, stale quantities fail and unreviewed plans stay locked',async (t) => {
  const {ask,item,meal} = await kitchen(t);
  const {name,amount} = item;
  const check = async (done) => (await ask('check',{name,amount,done})).list.find((x) => x.name === name).done;
  assert.equal(await check(true),true);
  assert.equal(await check(true),true);
  await assert.rejects(ask('check',{name,amount:amount+1,done:false}),/changed/);
  await assert.rejects(ask('check',{name,amount}),/one item/);
  assert.equal(await check(false),false);
  const pending = await ask('plan',{fridge:'milk',allergies:'milk'});
  assert.equal(pending.pending,true);
  await assert.rejects(check(true),/Look over/);
  await assert.rejects(ask('read',{day:meal.day,id:meal.id,step:0}),/Look over/);
});

test('Existing dinner requests open the desktop panel and select the requested weekday',async (t) => {
  const {talk,opened,leave} = await kitchen(t);
  leave();
  await talk.daily.dinner.match('What are we eating this week?').run();
  await talk.daily.dinner.match('Something faster on Wednesday').run();
  assert.deepEqual(opened,[['dinner',{act:'show'}],['dinner',{act:'plate',day:'Wednesday'}]]);
});

test('Closing the planner leaves a newer spoken guide alone',async (t) => {
  const {ask,speaker,stopped,leave,meal} = await kitchen(t);
  await ask('read',{day:meal.day,id:meal.id,step:0});
  speaker.emit('windows','A different guide');
  leave();
  assert.equal(stopped(),0);
  assert.equal(speaker.listenerCount('silence'),0);
});
