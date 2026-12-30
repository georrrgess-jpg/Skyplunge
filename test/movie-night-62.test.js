'use strict';
// An isolated household and a fake catalog. No app, site, or account opens.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { direct } = require('../src/main/daily/common');
const { SERVICES, trusted } = require('../src/main/movies/discover-services');
const { nextMorning } = require('../src/main/memory/movie-night');
const { names, profile, cards } = require('../src/main/movies/night');
const part = require('../src/main/parts/movies');

const titles = ['Alpine Lanterns','Blue Water','Orbit City','West by Rail','Summer','Lights','Outside','Stars'];
const audience = {people:[{name:'Me',age:18},{name:'Guest',age:9}],services:['Netflix'],country:'US',seen:[]};
function picks(count = 2) {
  return titles.map((title,i) => ({
    title,year:2023-i,kind:'movie',rating:'PG',minutes:85-i,minAge:8,
    sources:['https://www.justwatch.com/us/movie/example'],verified:true,service:'Netflix',
    url:'https://www.netflix.com/title/1234567'+i,reasons:Array(count).fill('You like gentle comedy.'),
  }));
}
const settle = () => new Promise((resolve) => setTimeout(resolve,5));
function rig(t, search, folder) {
  const dir = folder || fs.mkdtempSync(path.join(os.tmpdir(),'movies-'));
  const win = Object.assign(new EventEmitter(),{isVisible:() => true,isFocused:() => true});
  const opened = [], said = [], calls = [], launched = [], setups = [];
  let handlers, id, now = new Date(2026,11,26,20).getTime(), enabled = true, account = 'fixture';
  const talk = Object.assign(new EventEmitter(),{active:true,state:'ready',request:0,epoch:0,use(){}});
  talk.on('local-caption',({text}) => said.push(text));
  const setup = {id:'sofa',name:'Sofa',changed:1,items:[{}]};
  const ctx = {
    talk,agent:{},app:{getPath:() => dir,getLocaleCountryCode:() => 'US'},
    settings:{get:() => enabled,key:() => account},
    home:{page:(_,actions) => {handlers=actions;},tell(){},open:(name) => opened.push(name),window:() => win},
    onQuit:(fn) => t.after(fn),onSettings:(fn) => {ctx.changed = fn;},
    shell:{openExternal:async (url) => {launched.push(url);}},
    parts:{spaces:{store:{items:[setup],get:(id) => id === setup.id && setup},skill:{do_open:async (s) => {setups.push(s.setup.id);}}}},
    electron:{ safeStorage:{isEncryptionAvailable:() => true,encryptString:(s) => Buffer.from(s),decryptString:(b) => b.toString()} },
  };
  const list = {see:(ideas) => ({picks:ideas,spare:[],fault:false}),asked:0}; // the free look at the film list
  const api = part(ctx,{now:() => now,backend:{SERVICES,trusted,suggest:async (_,data,signal) => {
    calls.push(data);
    return search ? search(signal) : picks(data.people.length);
  },lookup:async (_,ideas) => { list.asked++; return list.see(ideas); },picture:async (_,card) => list.picture?.(card) || ''}});
  const enter = () => {id=handlers.enter();};
  enter();
  const view = () => structuredClone(handlers.view({id}));
  const act = async (act,value,i,revision = view().revision) => structuredClone(await handlers.act({id,data:{act,value,i,revision}}));
  const speak = async (text,source = 'spoken') => {
    const route = direct(talk,text,source);
    assert.ok(route,'No Movie Night route for '+text);
    talk.request++;
    return route.run();
  };
  async function fill(keep = true,group = audience) {
    await act('group',group);
    await act('consent',keep);
    for (const i of group.people.keys()) for (const [field,value] of [['mood','funny'],['kind','any'],['minutes',90]]) await act('answer',{i,field,value});
    await act('find');
    await settle();
    return view();
  }
  return {api,ctx,list,opened,said,calls,launched,setups,win,dir,talk,setup,view,act,speak,fill,enter,leave:() => handlers.leave(id),
    time:(stamp) => {now=stamp;},disable() {enabled=false;ctx.changed();},switch(value) {account=value;talk.emit('account-changed');}};
}

test('Voice and tap share one private survey, a three-card limit and five local reserves',async (t) => {
  const r = rig(t);
  await r.speak('What should we watch tonight?');
  assert.match(r.said.at(-1),/Who’s watching/);
  await r.speak('Me and Guest age nine');
  await r.speak('Netflix');
  assert.equal(r.view().stage,'survey');
  assert.match(r.said.at(-1),/Shall I remember you/);
  assert.equal(r.api.list().length,0);
  await r.speak('Yes',null);
  assert.equal(r.api.list().length,0);
  assert.equal(direct(r.talk,'Yes','spoken'),undefined);
  await r.speak('Movie night');
  await r.speak('Yes');
  assert.equal(r.api.list().length,1);
  assert.doesNotMatch(fs.readFileSync(path.join(r.dir,'movies-private.json'),'utf8'),/Guest|Netflix|fixture/);
  for (const [i,name] of ['Me','Guest'].entries()) {
    assert.equal(r.view().open.name,name);
    await r.speak('something funny');
    await r.act('answer',{i,field:'kind',value:'movie'});
    await r.speak('ninety minutes');
  }
  await settle();
  assert.equal(r.calls.length,1);
  assert.equal(r.calls[0].people[1].age,9);
  const s = r.view();
  assert.equal(s.cards.length,3);
  assert.doesNotMatch(JSON.stringify(s),/West by Rail|https:|reserve/);
  await r.speak('flip card two');
  assert.equal(r.view().flipped,1);
  await r.speak('seen it');
  assert.deepEqual(r.view().cards.map((m) => m.title),[titles[0],titles[3],titles[2]]);
  await assert.rejects(r.act('pick',null,1,s.revision),/changed/);
  await r.speak('Too long');
  assert.equal(r.view().cards[1].title,titles[4]);
  await r.speak('Something older');
  assert.equal(r.view().cards[1].title,titles[5]);
  assert.equal(r.calls.length,1);
  assert.equal(r.launched.length,0);
  const answers = await r.act('back');
  assert.deepEqual(answers.people.map((p) => p.mood),['funny','funny'],'the answers are kept');
  const group = await r.act('back');
  assert.deepEqual(group.profile.seen,[titles[1]]);
  await assert.rejects(r.act('group',{...group.profile,people:[{name:'guest',age:18}]}),/saved age/);
  r.api.drop(r.api.list()[0].id);
  assert.equal(r.api.list().length,0);
  assert.equal(r.view().profile.people.length,0);
});
test('No consent, no record, no fallbacks, and no bypass by changing a renderer URL or setup',async (t) => {
  const list = picks().slice(0,4);
  list[0].url = 'https://netflix.com.evil.invalid/title/12345678';
  list[1].minAge = 13;
  list[2].verified = false;
  const r = rig(t,() => list);
  const s = await r.fill(false);
  assert.equal(s.cards.length,3);
  assert.equal(s.cards[0].verified,true);
  assert.equal(s.cards[1].verified,false);
  await assert.rejects(r.act('pick',{url:list[3].url},1),/couldn’t find where/);
  await assert.rejects(r.act('pick',null,3),/cards you see/);
  await assert.rejects(r.act('setup','fake'),/current setup/);
  await r.speak('Use my Sofa setup');
  r.setup.changed++;
  await assert.rejects(r.act('pick',null,0),/setup changed/);
  assert.deepEqual(r.launched,[]);
  await r.act('setup','');
  r.ctx.shell.openExternal = async () => {throw Error();};
  await assert.rejects(r.act('pick',null,0),/couldn’t open/);
  assert.equal(r.api.quiet(),false);
  await r.act('swap','seen',0);
  assert.equal(r.view().cards.length,2);
  assert.equal(r.api.list().length,0);
  assert.equal(fs.existsSync(path.join(r.dir,'movies-private.json')),false);
});
test('Verified provider, selected setup, temporary hold and one local next-morning question across restarts',async (t) => {
  const r = rig(t);
  await r.fill();
  await r.act('setup','sofa');
  await r.speak('Pick the first one');
  assert.deepEqual(r.setups,['sofa']);
  assert.deepEqual(r.launched,[picks()[0].url]);
  assert.equal(r.view().stage,'playing');
  let fired = 0;
  assert.equal(r.api.hold(() => fired++),true);
  assert.equal(fired,0);
  await r.speak('End film mode');
  assert.equal(r.api.hold(() => fired++),false);
  r.api.end();
  assert.equal(fired,1);
  const next = rig(t,null,r.dir);
  const at = new Date(2026,11,27,8).getTime();
  next.time(at);
  next.talk.asked = true;
  assert.equal(next.api.morning(),undefined);
  next.talk.asked = false;
  assert.equal(next.api.morning(),true);
  assert.equal(next.api.morning(),undefined);
  assert.equal(next.said.length,1);
  const again = rig(t,null,r.dir);
  again.time(at);
  assert.equal(again.api.morning(),undefined);
  await next.speak('Loved');
  const learned = rig(t,null,r.dir);
  assert.ok(learned.view().profile.seen.includes(titles[0]));
  await learned.fill(true,learned.view().profile);
  assert.equal(learned.calls[0].feedback[0].score,1);
  assert.equal(learned.view().cards[0].title,titles[1]);
  assert.equal(nextMorning(new Date(2026,11,27,1).getTime()),new Date(2026,11,27,6).getTime());
});
test('Losing focus, cancellation, account changes and private visit revocation protect later actions',async (t) => {
  let finish, signal;
  const r = rig(t,(s) => new Promise((resolve) => {finish=resolve;signal=s;}));
  await r.fill();
  assert.equal(r.view().stage,'checking');
  await r.act('cancel');
  assert.equal(signal.aborted,true);
  finish(picks());
  await settle();
  assert.equal(r.view().stage,'survey');
  r.win.isFocused = () => false;
  await assert.rejects(r.act('clear'),/Return/);
  r.win.isFocused = () => true;
  r.switch('other');
  assert.throws(r.view,/Return/);
  r.enter();
  assert.deepEqual(r.view().profile.people,[]);
  assert.deepEqual(r.api.list(),[]);
  await r.act('group',{...audience,people:[{name:'Other',age:18}]});
  await r.act('consent',true);
  r.api.drop(r.api.list()[0].id);
  r.switch('fixture');
  r.enter();
  assert.equal(r.view().profile.people[1].age,9);
  r.disable();
  assert.equal(r.view().profile.people.length,0);
  await r.act('group',audience);
  await assert.rejects(r.act('consent',true),/memory is off/);
  r.leave();
  assert.throws(r.view,/Return/);
});
test('Invalid names and limits are rejected and an unknown age rating never slips through',() => {
  assert.equal(names('open settings'),undefined);
  assert.equal(names('Me and Guest, aged nine')[1].age,9);
  assert.throws(() => profile({...audience,people:[{name:'A'}]}, {},SERVICES),/age limit/);
  assert.throws(() => profile({...audience,people:[{name:'A',age:9},{name:'a',age:18}]}, {},SERVICES),/different name/);
  assert.throws(() => profile({...audience,services:['unknown']},{},SERVICES),/streaming/);
  const list = picks();
  list[0].minAge = null;
  list[1].minAge = 18;
  list[2].rating = '';
  list[3].reasons = [];
  list[4].minutes = 500;
  list[5].title = list[6].title;
  const selected = cards(list,{...audience,people:[{age:9,minutes:90},{age:18,minutes:0}]},trusted);
  assert.deepEqual(selected.map((x) => x.title),titles.slice(6));
});

test('Spoken movie requests bring Movie Night to the desktop without any model or playback',async (t) => {
  const b = await require('./all-parts').everyone(t,{pages:new Map(),real:true});
  const prompts = [];
  b.talk.on('local-caption',({text}) => prompts.push(text));
  for (const words of ['Bob, pick a movie.', 'Can you pick a movie for us tonight?', 'Choose a film to watch', 'Pick me a movie, please.']) {
    const n = b.opened.length;
    b.say(words);
    await b.answered();
    assert.deepEqual(b.opened.slice(n),['movies'],words);
    assert.match(prompts.at(-1),/who.s watching/i);
  }
  assert.equal(b.requests.length,0);
  for (const words of ['pick a movie file', 'pick a movie on Netflix and start playing it', 'how do I pick a movie?']) {
    assert.equal(b.talk.daily.movies.match(words,{direct:'spoken'}),undefined);
  }
});

test('A direct request restores the minimized desktop window, while routine notifications leave it alone',async () => {
  let handle, minimized = true;
  const log = [];
  const win = Object.assign(new EventEmitter(),{
    webContents:{},isDestroyed:() => false,isVisible:() => true,isMinimized:() => minimized,
    restore() { minimized=false; log.push('restore'); },show() { log.push('show'); },
    focus() { log.push('focus'); },showInactive() { log.push('inactive'); },
  });
  const home = require('../src/main/home').makeHome({
    ipcMain:{handle:(_,fn) => {handle=fn;}},ROOT:'/',makeWindow:() => win,
    screen:{getPrimaryDisplay:() => ({workAreaSize:{width:1280,height:800}})},
    send:(_,name,value) => log.push([name,value]),
  });
  home.open('start');
  await handle({sender:win.webContents},{page:'home',name:'there'});
  home.open('',{quiet:true});
  assert.deepEqual(log,[]);
  home.open('movies');
  assert.deepEqual(log,[['home:go','movies'],'restore','show','focus']);
});

test('The complete Bob session keeps the guest list and survey out of ordinary chat',async (t) => {
  const pages = new Map();
  const {talk,ctx,opened} = await require('./all-parts').everyone(t,{pages,real:true});
  const win = Object.assign(new EventEmitter(),{isFocused:() => true,isVisible:() => true});
  ctx.home.window = () => win;
  const history = [], prompts = [];
  talk.on('asked',(text) => history.push(text));
  talk.on('local-caption',({text}) => prompts.push(text));
  const ask = (text) => talk.submit(text,{direct:'spoken',spoken:true});
  await ask('What should we watch tonight?');
  assert.equal(opened.at(-1),'movies');
  const handler = pages.get('movies'), id = handler.enter();
  const initial = handler.view({id});
  handler.draft({id,data:{revision:initial.revision,profile:{...audience,services:[]}}});
  await ask('Netflix');
  if (handler.view({id}).stage === 'group') await ask('United States');
  assert.equal(handler.view({id}).stage,'survey');
  assert.equal(handler.view({id}).people[1].age,9);
  await ask('Just tonight');
  await ask('Funny');
  assert.equal(handler.view({id}).open.field,'kind');
  assert.match(prompts.at(-1),/movie or a series/i);
  assert.deepEqual(history,[]);
  handler.leave(id);
});

const idea = (title,more = {}) => ({title,year:2019,kind:'movie',genre:'space',reasons:['You like it calm.','It is short enough for you.'],...more});
test('When the film list is out of reach the films are shown as not checked, and looking again asks OpenAI nothing',async (t) => {
  const r = rig(t,() => titles.map((title) => idea(title)));
  r.list.see = () => { throw Error('offline'); };
  let s = await r.fill(false,{...audience,people:[{name:'Me',age:18},{name:'Guest',age:18}]});
  assert.deepEqual([s.stage,s.outcome,s.cards.length,s.more],['cards','offline',3,5]);
  assert.ok(s.cards.every((c) => !c.checked && !c.verified && !c.where && c.rating === undefined && c.minutes === undefined));
  await assert.rejects(r.act('pick',null,0),/couldn’t find/);
  assert.deepEqual(r.launched,[]);
  r.list.see = () => ({picks:picks(2),spare:[],fault:false});
  await r.speak('Try again');
  await settle();
  s = r.view();
  assert.deepEqual([s.outcome,s.cards[0].verified,r.calls.length,r.list.asked],['ok',true,1,2]);
  // Back and forth with the same answers is not paid for a second time either.
  await r.act('back');
  await r.act('find');
  await settle();
  assert.equal(r.calls.length,1);
  await r.act('back');
  await r.act('answer',{i:0,field:'mood',value:'warm'});
  await r.act('find');
  await settle();
  assert.equal(r.calls.length,2,'other answers are another question');
});
test('When nothing fits he offers to be less strict, about time and kind only, never about age',async (t) => {
  const r = rig(t,() => titles.map((title) => idea(title))), known = {rating:'PG',minAge:8,sources:['https://www.justwatch.com/us/movie/a'],verified:false,service:'',url:''};
  r.list.see = () => ({picks:[],fault:false,spare:[idea('Long',{...known,minutes:150,why:'long'}),idea('Grown Up',{...known,minutes:150,rating:'R',minAge:18,why:'long'}),idea('Nobody Knows',{why:'unknown'})]});
  let s = await r.fill(false);
  assert.deepEqual([s.outcome,s.cards.length,s.spare],['strict',0,['2 are longer than somebody has time for']]);
  await r.speak('Yes please');
  s = r.view();
  assert.deepEqual([s.outcome,s.loose,s.cards.map((c) => c.title)],['ok',true,['Long']]);
  await r.act('where',null,0);
  assert.deepEqual(r.launched,['https://www.justwatch.com/us/movie/a']);
  await r.act('swap','seen',0);
  assert.equal(r.view().outcome,'none');
  assert.equal(r.calls.length,1);
  await r.act('others');
  await settle();
  assert.equal(r.calls.length,2,'only asking for others is a new question');
  assert.ok(r.calls[1].seen.includes(titles[0]) && r.calls[1].seen.includes('Long'));
});
test('A question that fails keeps the answers, says why, and can be asked again',async (t) => {
  let ok = false;
  const r = rig(t,() => { if (!ok) throw Error('lost'); return picks(); });
  let s = await r.fill(false);
  assert.deepEqual([s.stage,s.outcome,s.cards],['cards','failed',[]]);
  assert.match(s.note,/couldn’t reach OpenAI just now\. Your answers are still here/);
  ok = true;
  await r.act('retry');
  await settle();
  assert.equal(r.view().cards.length,3);
});
test('“Another one” swaps the first film and never runs dry, and what they have seen does not come back',async (t) => {
  const r = rig(t);
  await r.fill(false);
  await r.speak('Another one');
  assert.deepEqual(r.view().cards.map((c) => c.title),[titles[3],titles[1],titles[2]]);
  await r.speak('seen it');
  for (let n = 0; n < 12; n++) { await r.speak('another one for card 2'); assert.equal(r.view().cards.length,3); }
  await r.speak('Show me another film');
  assert.ok(!r.view().cards.some((c) => c.title === titles[3]));
  assert.equal(r.calls.length,1);
});
test('“Same as last time” is one step, for those who said yes, and nothing need be answered before looking',async (t) => {
  const r = rig(t);
  assert.equal(r.view().usual,null);
  await r.fill(true);
  const next = rig(t,null,r.dir);
  assert.deepEqual(next.view().usual,{people:audience.people,services:['Netflix'],country:'US'});
  await next.speak('Same as last time');
  let s = next.view();
  assert.deepEqual([s.stage,s.keep,s.people.map((p) => p.name)],['survey',true,['Me','Guest']]);
  assert.doesNotMatch(next.said.at(-1),/remember/i,'they are not asked twice');
  await next.speak('Find us something');
  await settle();
  assert.deepEqual(next.calls[0].people.map((p) => [p.mood,p.kind,p.minutes]),[['any','any',0],['any','any',0]]);
  assert.equal(next.view().cards.length,3);
  const guest = rig(t);
  await guest.fill(false);
  assert.equal(rig(t,null,guest.dir).view().usual,null,'just tonight leaves nothing behind');
});
test('The films’ own pictures come after the cards, without another word to anybody',async (t) => {
  const r = rig(t,() => picks().map((m,i) => ({...m,...(i < 2 && {poster:'/poster/'+i+'/s332/a.jpg'})}))), told = [];
  r.ctx.home.tell = (_,data) => told.push(data);
  r.list.picture = (card) => card.poster.includes('/0/') ? 'data:image/jpeg;base64,AAAA' : '';
  await r.fill(false);
  assert.deepEqual(told.filter((x) => x.picture),[{picture:{title:titles[0],image:'data:image/jpeg;base64,AAAA'}}]);
  assert.deepEqual(r.view().cards.map((c) => c.picture),['data:image/jpeg;base64,AAAA','',undefined]);
  assert.doesNotMatch(JSON.stringify(r.view()),/https:|\/poster\//);
});

test('With a child watching, no film whose age rating nobody has checked is ever shown, and he says why there are fewer',async (t) => {
  const bare = (x,why) => ({...idea(x.title,{year:x.year}),why});
  const all = picks();
  for (const age of [9,17]) assert.deepEqual(cards(['unchecked','unknown'].map((why,i) => bare(all[i],why)),{...audience,people:[{name:'Me',age:18},{name:'Guest',age}]},trusted,true),[]);
  assert.equal(cards([bare(all[0],'unchecked')],{...audience,people:[{name:'Me',age:18},{name:'You',age:18}]},trusted).length,1);
  // The list out of reach.
  const r = rig(t,() => titles.map((title) => idea(title)));
  r.list.see = () => { throw Error('offline'); };
  let s = await r.fill(false);
  assert.deepEqual([s.stage,s.outcome,s.cards.length,s.more,s.held],['cards','offline',0,0,8]);
  await r.speak('Try again');
  await settle();
  assert.match(r.said.at(-1),/can’t reach the film list.*child/);
  assert.doesNotMatch(r.said.join(' '),/Alpine Lanterns|Blue Water/);
  // Half of it: what the second source knows is shown, and nothing else.
  r.list.see = (ideas) => ({picks:picks().slice(0,2),spare:ideas.slice(2).map((x) => ({...x,why:'unchecked'})),fault:true});
  await r.act('retry');
  await settle();
  s = r.view();
  assert.deepEqual([s.outcome,s.cards.map((c) => c.checked),s.more,s.held],['offline',[true,true],0,6]);
  await r.act('swap','another',0).catch(() => {});
  assert.ok(r.view().cards.every((c) => c.checked && c.minAge <= 9));
  // The list knows nothing of them.
  r.list.see = (ideas) => ({picks:picks().slice(0,1),spare:ideas.slice(1).map((x) => ({...x,why:'unknown'})),fault:false});
  await r.act('retry');
  await settle();
  s = r.view();
  assert.deepEqual([s.outcome,s.cards.length,s.held,s.spare],['ok',1,7,[]]);
  await assert.rejects(r.act('loosen'),/no longer available/);
});
test('A new key brings the household and its age limits back when they say it is theirs, and tells nobody else of it',async (t) => {
  const r = rig(t);
  await r.fill();
  r.switch('rotated');
  r.enter();
  let s = r.view();
  assert.equal(s.before,true);
  assert.deepEqual([s.known,s.usual,s.profile.people],[[],null,[]]);
  assert.doesNotMatch(JSON.stringify(s),/Guest|"seen":\[.+\]/);
  assert.deepEqual(r.api.list(),[]);
  // Until that is answered nobody is taken for an adult without a word.
  await r.speak('Movie night');
  assert.match(r.said.at(-1),/earlier key/);
  await r.speak('Me and Guest');
  assert.deepEqual(r.view().profile.people.map((p) => p.age),[18,-1]);
  await r.speak('That was us');
  s = r.view();
  assert.equal(s.before,false);
  assert.equal(s.known.find((p) => p.name === 'Guest').age,9);
  await assert.rejects(r.act('group',{...audience,people:[{name:'Guest',age:18}]}),/lower/);
  await r.act('usual');
  assert.equal(r.view().people.find((p) => p.name === 'Guest').age,9);
  assert.equal(r.api.list().length,1);
  const later = rig(t,null,r.dir);
  later.switch('rotated');
  later.enter();
  assert.equal(later.view().usual.people[1].age,9);
  later.switch('fixture'); // it has moved, and is not kept twice
  later.enter();
  assert.deepEqual([later.view().known,later.view().before],[[],true]);
});
test('Somebody else on this PC says that it is not theirs, and both households stay apart, also when one is deleted',async (t) => {
  const r = rig(t), file = path.join(r.dir,'movies-private.json');
  await r.fill();
  r.switch('other');
  r.enter();
  await r.act('before',false);
  assert.equal(r.view().before,false);
  await r.act('group',{...audience,people:[{name:'Neighbor',age:18}]});
  await r.act('consent',true);
  fs.copyFileSync(file,file+'.bak');
  const plain = (f) => Buffer.from(JSON.parse(fs.readFileSync(f,'utf8')).accounts[0].secret,'base64').toString();
  assert.match(plain(file+'.bak'),/Neighbor/);
  r.api.drop(r.api.list()[0].id);
  for (const f of [file,file+'.bak']) {
    assert.doesNotMatch(plain(f),/Neighbor/);
    assert.match(plain(f),/Guest/,'the other household keeps its spare copy');
  }
  r.enter();
  assert.equal(r.view().before,false,'it is asked once');
  r.switch('fixture');
  r.enter();
  assert.equal(r.view().usual.people[1].age,9);
  assert.equal(r.view().before,false);
  r.api.drop(r.api.list()[0].id);
  assert.equal(fs.existsSync(file+'.bak'),false);
});
test('Who has started over with a new key already can still take the earlier age limits over',async (t) => {
  const r = rig(t);
  await r.fill();
  r.switch('rotated');
  r.enter();
  await r.act('group',{...audience,people:[{name:'Guest',age:14},{name:'New',age:18}]});
  await r.act('consent',true);
  r.leave();
  r.enter();
  assert.equal(r.view().before,true);
  await r.act('before',true);
  const known = Object.fromEntries(r.view().known.map((p) => [p.name,p.age]));
  assert.deepEqual(known,{Guest:9,New:18,Me:18});
  assert.equal(r.api.list().length,1);
});
