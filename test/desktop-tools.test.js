'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {command,preferences,tools,target} = require('../src/main/daily/desktop');
const {guideFor} = require('../src/main/daily/guide');
const {panelBounds,makeHome} = require('../src/main/home');

test('Every displayed voice tip goes to the corresponding guided page',() => {
  for (const [id,[,example]] of Object.entries(tools)) {
    const page = target(id);
    assert.ok(Object.keys(guideFor(page,tools[id][0])).length > 1,page);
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
    assert.equal(command(text),undefined,text);
    assert.equal(command(text,'settings'),undefined);
  }
  for (const text of ['open my paper in Word','read the headlines and send the mail','open camera','come out and play','show me first','apply changes','send email','buy groceries','fill page','read my password','turn on scam guard']) {
    for (const id of Object.keys(tools)) assert.equal(command(text,id),undefined,text);
  }
});
test('Everyday names, natural meal questions and layout requests stay local without swallowing compound tasks',() => {
  const sunday = new Date(2026,11,27);
  for (const name of ['Bob, could you pull up that dinner plan thing you have?', 'Where is your meal planning app?',
    'Can I see our weekly meal plan?', 'Open the supper planner', 'What are we eating this week?']) {
    assert.deepEqual(command(name),{page:'dinner',act:'show'},name);
  }
  assert.deepEqual(command('Open your dinner plan thing full screen'),{page:'dinner',act:'show',frame:'screen'});
  assert.deepEqual(command('What are we eating tomorrow?','',sunday),{page:'dinner',act:'plate',day:'Monday'});
  assert.deepEqual(command('Walk me through tomorrow’s recipe in full-screen mode','',sunday),{page:'dinner',act:'cook',day:'Monday',frame:'screen'});
  assert.deepEqual(command('Show my grocery list in a side panel'),{page:'dinner',act:'shopping',frame:'side'});
  assert.deepEqual(command('What groceries do we need?'),{page:'dinner',act:'shopping'});
  assert.deepEqual(command('What can I cook with what I have?'),{page:'dinner',act:'pantry'});
  assert.deepEqual(command('What can I cook?','dinner'),{page:'dinner',act:'pantry'});
  assert.deepEqual(command('Open pantry match fullscreen'),{page:'dinner',act:'pantry',frame:'screen'});
  assert.deepEqual(command('Go to your news digest'),{page:'paper',act:'show'});
  assert.deepEqual(command('Open your camera'),{page:'camera',act:'show'});
  assert.deepEqual(command('Take me to the screen translator'),{page:'translation',act:'show'});
  assert.deepEqual(command('Open the form helper'),{page:'paperwork',act:'show'});
  assert.deepEqual(command('Go full screen','home'),{act:'screen'});
  assert.deepEqual(command('Exit fullscreen mode','home'),{act:'restore'});
  for (const text of ['Go full screen','Make this full screen','What can I cook?', 'open the camera', 'open my dinner plan in Word',
    'order my groceries', 'send my shopping list', 'turn on my webcam', 'read the newspaper and send it to me',
    'open a meal plan from the web','what can I cook with mustard?', 'check off the peas full screen']) {
    assert.equal(command(text),undefined,text);
  }
});
test('Only a focused Home can resize itself. Full screen retains the underlying panel and saves the original window on close',async () => {
  let callback, saved, full=false, top=false;
  const events = [], calls = [], start = {x:300,y:92,width:995,height:749}, area = {x:0,y:0,width:1440,height:900};
  let bounds = {...start};
  const win = Object.assign(new EventEmitter(),{
    webContents:{}, isDestroyed:()=>false,isVisible:()=>true,isFocused:()=>true,isMinimized:()=>false,isMaximized:()=>false,
    getNormalBounds:()=>full ? area : bounds,getBounds:()=>bounds,setBounds:(b)=>{bounds=b;},
    isAlwaysOnTop:()=>top,setAlwaysOnTop:(on)=>{top=on;},
    isFullScreen:()=>full,setFullScreen:(on)=>{calls.push(on); full=on; win.emit(on ? 'enter-full-screen' : 'leave-full-screen');}
  });
  const home = makeHome({ipcMain:{handle:(_,fn)=>{callback=fn;}},makeWindow:()=>win,send:(_,channel,event)=>events.push([channel,event]),
    ROOT:'/',isWin:true,left:{get:()=>null,set:(p)=>{saved=p;}},
    screen:{getAllDisplays:()=>[{workArea:area}],getPrimaryDisplay:()=>({workArea:area,workAreaSize:area})}});
  home.open('dinner');
  home.dock({side:'left',width:'slim',top:true});
  const move = (data,sender=win.webContents)=>callback({sender},{page:'home',name:'fullScreen',data});
  await assert.rejects(move(true,{}),/not allowed/);
  await assert.rejects(move('true'),/not allowed/);
  win.isFocused=()=>false;
  await assert.rejects(move(true),/not allowed/);
  win.isFocused=()=>true;
  assert.equal(top,true);
  assert.deepEqual(await move(true),{ok:true,value:true});
  assert.equal(top,false);
  assert.equal(home.fullScreen(true),true);
  assert.equal(home.docked(),true);
  assert.deepEqual(calls,[true]);
  assert.equal(events.at(-1)[1].data.fullScreen,true);
  assert.deepEqual(await move(false),{ok:true,value:false});
  assert.equal(top,true);
  assert.equal(bounds.width,490);
  home.fullScreen(true);
  win.emit('close');
  assert.deepEqual(saved,{...start,max:false});
  home.dock(null);
  assert.equal(home.isFullScreen(),false);
  assert.deepEqual(bounds,start);
  assert.equal(top,false);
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
    fullScreen:(on)=>win.full=on,isFullScreen:()=>!!win.full,
    dock:(value)=>{docked=!!value;},docked:()=>docked,tell:(name,data)=>events.push([name,data])};
  const speaker = Object.assign(new EventEmitter(),{mode:()=>'windows',say:(s,options)=>spoken.push([s,options]),stop:()=>stops++});
  const talk = {};
  const part = require('../src/main/parts/quick')({talk,speaker,home,settings:{get:()=>options,set:(data)=>{options=data.desktopTools;}},parts:{}});
  return {part,page,win,home,opened,spoken,speaker,stops:()=>stops,talk,events,voice:(s)=>talk.desktopCommand(s,'spoken')?.run()};
}
test('A request during initial loading retains its page action through the earlier Welcome visit exactly once',()=>{
  const {home,win,page,voice} = setup();
  home.starting = (name) => name === 'dinner';
  voice('Open Pantry match full screen');
  assert.equal(page.arrive('welcome'),null);
  assert.ok(!win.full);
  home.starting = () => false;
  assert.equal(page.arrive('dinner').request.act,'pantry');
  assert.equal(win.full,true);
  assert.equal(page.arrive('dinner').request,null);
});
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
  assert.equal(page.arrive('settings').request,null,'the settings have a guide too, and nothing to do');
  assert.equal(page.view().docked,false);
  page.arrive('settings');
  page.save({compact:false});
  voice('Open the dinner planner');
  assert.equal(page.arrive('dinner').docked,false);
  voice('Read the newspaper');
  page.arrive('settings');
  assert.equal(page.arrive('paper').request,null);
});
test('A voice layout belongs to its destination and is discarded on cancellation or focus loss',() => {
  const {page,win,voice,talk} = setup();
  page.arrive('finish');
  voice('Open my meal plan full screen');
  assert.ok(!win.full);
  page.cancel('dinner');
  assert.equal(page.arrive('dinner').request,null);
  assert.ok(!win.full);
  voice('Open my meal plan full screen');
  assert.equal(win.full,true);
  const exit = talk.desktopCommand('Leave full screen','spoken');
  win.focused=false;
  exit.run();
  assert.equal(win.full,true);
  assert.equal(voice('go full screen'),undefined);
  win.focused=true;
  talk.desktopCommand('exit full screen',null).run();
  assert.equal(win.full,true);
  voice('Exit full screen');
  assert.equal(win.full,false);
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
  assert.deepEqual(spoken,[[guideFor('paper').feeds.join('. '),{as:'windows'}]]);
  speaker.emit('audio');
  page.arrive('finish');
  assert.equal(stops(),0);
  page.arrive('settings');
  page.narrate('page');
  page.save({voice:false});
  assert.equal(stops(),1);
  win.focused=false;
  assert.equal(voice('next step'),undefined);
  for(const name of ['narrate','dock','open','save','pin']) assert.throws(()=>page[name]('pin'),/front/);
  talk.asked=true;
  assert.equal(voice('open the newspaper'),undefined);
});
test('Who asks aloud to be shown around hears the steps, unless they turned that off; who types reads them',() => {
  const {talk,page,voice,events} = setup();
  // On a page of his own words, and on one of the tools that take the guide themselves.
  page.arrive('settings');
  const asked = () => events.at(-1)[1];
  voice('Show me around');
  assert.equal(asked().orient.aloud,true);
  talk.desktopCommand('Show me around','typed').run();
  assert.equal(asked().orient.tip,'tour');
  assert.equal(asked().orient.aloud,undefined);
  page.save({voice:false});
  voice('Show me around');
  assert.equal(asked().orient.aloud,undefined);
  page.arrive('paper');
  voice('Guide me');
  assert.deepEqual([asked().request.act,asked().request.quiet],['guide',undefined]);
  talk.desktopCommand('Guide me','typed').run();
  assert.deepEqual([asked().request.act,asked().request.quiet],['guide',true]);
});
test('Pages are found by the name they have now and by the one they had',async(t) => {
  const pages = new Map();
  const {talk,opened,requests} = await require('./all-parts').everyone(t,{real:true,pages});
  const count = requests.length;
  for (const [said,page] of [['open the cost page','coach'],['open cost coach','coach'],['open fill in the rest','finish'],['open finish it','finish'],['open table from files','evidence'],['open the evidence tables','evidence'],
    ['open review a long text','manuscript'],['open work through comments','comments'],['open document comments','comments'],['open the spreadsheet doctor','doctor'],['open check a spreadsheet','doctor'],['open work on a pdf','pdf'],['open compare two versions','changes'],['open compare files','changes'],['open setups','spaces'],['open programs I know','programs'],['open quick access','settings#s-panel'],
    ['open the learning page','learn'],['open the everyday page','everyday'],['open automate','automate']]) {
    opened.length = 0;
    await talk.submit(said,{direct:'typed'});
    assert.deepEqual(opened,[page],said);
  }
  assert.equal(requests.length,count,'none of it costs anything');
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
  assert.deepEqual(opened,['paper','finish','settings#s-panel']);
  await talk.onFinal('Could you open your dinner plan thing full screen?');
  await pages.get('start').run({direct:'typed',text:'What can I cook with what I have?'});
  await talk.submit('Go to your news digest',{direct:'typed'});
  assert.deepEqual(opened.slice(3),['dinner','dinner','paper']);
  assert.equal(requests.length,count);
  assert.equal(ctx.parts.play.view().active,false);
});
