'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {command,preferences,tools,target} = require('../src/main/daily/desktop');
const guides = require('../src/main/daily/guide');
const {panelBounds} = require('../src/main/home');

test('Every displayed voice tip goes to the corresponding guided page',() => {
  for (const [id,[,example]] of Object.entries(tools)) {
    const page = target(id);
    assert.ok(guides[page]);
    assert.deepEqual(command(example),{page,act:id === 'shopping' ? 'shopping' : 'show'},example);
  }
  for (const text of ['Pull up today’s newspaper','Can you open my morning paper please?', 'Put the newspaper on my home screen','the daily paper']) {
    assert.deepEqual(command(text),{page:'paper',act:'show'});
  }
  assert.deepEqual(command('Read me the news'),{page:'paper',act:'readPaper'});
  assert.deepEqual(command('Walk me through Finish it'),{page:'finish',act:'guide'});
  assert.deepEqual(command('What’s for dinner tonight?','',new Date(2026,11,27)),{page:'dinner',act:'plate',day:'Sunday'});
  assert.deepEqual(command('Cook Wednesday’s dinner'),{page:'dinner',act:'cook',day:'Wednesday'});
  assert.deepEqual(command('Next step','finish'),{act:'next'});
  assert.deepEqual(command('Check off the peas','dinner'),{act:'grocery',name:'peas',done:true});
  assert.deepEqual(command('Go to the produce aisle','dinner'),{act:'shopping',aisle:'produce'});
  assert.deepEqual(command('Read the next story','paper'),{act:'story',which:'next',read:true});
});
test('Only a matching active page gets follow-ups and there is no voice approval shortcut',() => {
  for (const text of ['next step','read the next story','check off peas','preview my changes','show ingredients','guide me']) {
    assert.equal(command(text),undefined);
    assert.equal(command(text,'settings'),undefined);
  }
  for (const text of ['open my paper in Word','read the headlines and send the mail','open camera','come out and play','show me first','apply changes','send email','buy groceries','fill page','read my password','turn on scam guard']) {
    for (const id of Object.keys(tools)) assert.equal(command(text,id),undefined,text);
  }
});
test('Preferences keep ordered public tool IDs only and fit the chosen display',() => {
  assert.deepEqual(preferences({pins:['__proto__','finish','finish',{},'dinner','secret'],side:'bottom',size:'large',top:'yes',voice:false}),
    {...preferences(null),pins:['finish','dinner'],size:'large',voice:false});
  assert.equal(preferences({pins:Object.keys(tools)}).pins.length,8);
  const area = {x:-1440,y:80,width:1440,height:870};
  assert.deepEqual(panelBounds(area,{width:'slim',side:'left'}),{x:-1426,y:94,width:490,height:842});
  assert.equal(panelBounds(area,{width:'wide',side:'right'}).x,-814);
  assert.equal(panelBounds({...area,width:480},{width:'wide'}).width,460);
});
function setup() {
  let page, options, docked, stops=0;
  const spoken = [], opened = [], events = [];
  const win = Object.assign(new EventEmitter(),{focused:true,isVisible:()=>true,isFocused:()=>win.focused});
  const home = {page:(name,handlers) => {page=handlers;},window:()=>win,open:(name)=>opened.push(name),
    dock:(value)=>{docked=!!value;},docked:()=>docked,tell:(name,data)=>events.push([name,data])};
  const speaker = Object.assign(new EventEmitter(),{mode:()=>'windows',say:(s,options)=>spoken.push([s,options]),stop:()=>stops++});
  const talk = {};
  const part = require('../src/main/parts/quick')({talk,speaker,home,settings:{get:()=>options,set:(data)=>{options=data.desktopTools;}},parts:{}});
  return {part,page,win,opened,spoken,speaker,stops:()=>stops,talk,events,voice:(s)=>talk.desktopCommand(s,'spoken')?.run()};
}
test('Cold navigation delivers exactly one action, respects full-window choice and never repeats a stale request',() => {
  const {part,page,opened,events,voice} = setup();
  voice('Read me the newspaper');
  assert.deepEqual(opened,['paper']);
  const paper = page.arrive('paper');
  assert.equal(paper.request.act,'readPaper');
  assert.equal(paper.docked,true);
  assert.equal(page.arrive('paper').request,null);
  voice('Read this story');
  assert.equal(events.at(-1)[1].request.act,'story');
  voice('Full window');
  assert.equal(page.view().docked,false);
  part.show('shopping');
  assert.equal(page.arrive('dinner').request.act,'shopping');
  assert.equal(page.arrive('settings'),null);
  assert.equal(page.view().docked,false);
  page.arrive('quick');
  page.save({compact:false});
  voice('Open the dinner planner');
  assert.equal(page.arrive('dinner').docked,false);
  voice('Read the newspaper');
  page.arrive('settings');
  assert.equal(page.arrive('paper').request,null);
});
test('Guides read only fixed copy, release speech ownership and require the visible Home window',() => {
  const {talk,page,win,voice,opened,spoken,stops,speaker} = setup();
  talk.desktopCommand('open desktop tools',null).run();
  assert.deepEqual(opened,[]);
  page.arrive('paper');
  page.narrate('user-supplied text');
  page.narrate('__proto__');
  assert.deepEqual(spoken,[]);
  page.narrate('feeds');
  assert.deepEqual(spoken,[[guides.paper.feeds.join('. '),{as:'windows'}]]);
  speaker.emit('audio');
  page.arrive('finish');
  assert.equal(stops(),0);
  assert.throws(()=>page.save({pins:['play']}));
  page.arrive('quick');
  page.narrate('setup');
  page.save({voice:false});
  assert.equal(stops(),1);
  win.focused=false;
  assert.equal(voice('next step'),undefined);
  for(const name of ['narrate','dock','open','save','pin']) assert.throws(()=>page[name]('pin'),/front/);
  talk.asked=true;
  assert.equal(voice('open the newspaper'),undefined);
});
test('Real Session routes final speech and typed Home input locally, preserving quick answers and other programs',async(t) => {
  const pages = new Map();
  const {talk,opened,requests,ctx} = await require('./all-parts').everyone(t,{real:true,pages});
  assert.equal(talk.quick,Object.getPrototypeOf(talk).quick);
  const count = requests.length;
  await talk.onFinal('Pull up the newspaper');
  await talk.submit('Guide me through Finish it',{direct:'typed'});
  await pages.get('start').run({direct:'typed',text:'Open desktop tools'});
  await talk.onFinal('Open dinner planner',{settled:true});
  await talk.onFinal('Open my grocery list',{original:'What should I do?'});
  await talk.submit('Open game sidekick',{by:'script',direct:'typed'});
  assert.deepEqual(opened,['paper','finish','quick']);
  assert.equal(requests.length,count);
  assert.equal(ctx.parts.play.view().active,false);
});
