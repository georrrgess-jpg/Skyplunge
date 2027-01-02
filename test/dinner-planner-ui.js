// Exercise the protected Dinner page with a synthetic kitchen and an offline browser.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const {launch} = require('./ui-browser');
const {kitchen,card} = require('./dinner-fixture');
const {easeOf} = require('../src/main/ease');
const {DEFAULTS} = require('../src/main/settings');
const {command,preferences,tools} = require('../src/main/daily/desktop');
const {dinner:guide} = require('../src/main/daily/guide');

let browser;
test.before(()=>{browser = launch();});
test.after(()=>browser.close());
function preload({settings,ease,quick,id,initial}) {
  const events = {};
  window.pending = [];
  window.tell = (page,data) => events['home:event'].forEach((fn) => fn({page,data}));
  window.boxes = () => [...document.querySelectorAll('.dinner-shopping input')];
  window.visible = () => boxes().filter((x) => x.getClientRects().length);
  window.bobApi = {
    ease,send(){},on:(key,fn)=>(events[key] ||= []).push(fn),
    async invoke(name,req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      const key = req.page+'.'+req.name;
      if (key === 'home.start') return {page:'dinner',pages:['start','quick','dinner','settings'],state:{state:'ready'}};
      if (key === 'home.there') window.ready = true;
      if (key === 'quick.arrive') return {ok:true,value:quick};
      if (key === 'dinner.enter') return {ok:true,value:id};
      if (key === 'dinner.view' && initial) {
        const value = initial;
        initial = null;
        return {ok:true,value};
      }
      if (req.page === 'dinner') return new Promise(resolve=>pending.push({req,resolve}));
      return {ok:true,value:0};
    },
  };
}
async function open(t,narrow=false,input=card,request) {
  const fixture = kitchen(t);
  const initial = fixture.ask('plan',input);
  const p = await browser.page(t);
  const settings = {...DEFAULTS,look:narrow ? 'light':'dark',hasKey:true,onboarded:true,motion:'less'};
  const quick = {tools,guide,prefs:preferences({size:narrow ? 'largest':'normal'}),pinned:false,docked:narrow,request};
  await p.open('home',narrow ? 465:1150,narrow ? 696:840,preload,
    {settings,ease:easeOf(settings,{},{zoomed:true}),id:fixture.id,quick,initial});
  await p.waitFor(()=>document.querySelector('.dish') && !!document.querySelector('#strip .side-mode'));
  const click = (label) => p.evaluate((name) => {
    const area = document.querySelector('dialog[open]') || document.querySelector('.dinner-page');
    [...area.querySelectorAll('button')].find((b)=>b.textContent===name).click();
  },label);
  const say = (text) => p.evaluate((request)=>tell('quick-control',{page:'dinner',request}),command(text,'dinner'));
  // Hold the renderer's writes until the test supplies the protected page's
  // actual response. This also makes overlapping clicks reproducible.
  const reply = async (name,error,beforeDelivery) => {
    await p.waitFor(()=>pending.length>0);
    const req = await p.evaluate(()=>pending[0].req);
    assert.equal(req.name,name);
    if (name === 'leave') {
      assert.equal(req.data,fixture.id);
      fixture.leave();
      return p.evaluate(()=>pending.shift().resolve({ok:true}));
    }
    assert.equal(req.data.id,fixture.id);
    const result = error ? {ok:false,message:error} : {ok:true,value:await fixture.ask(name,req.data.data)};
    await beforeDelivery?.();
    await p.evaluate((response)=>pending.shift().resolve(response),result);
    return result.value;
  };
  const check = async () => {
    const overflow = await p.evaluate(async () => {
      await document.fonts.ready;
      return [...document.querySelectorAll('#page,.dinner-page,.dinner-shopping,.dinner-replace,dialog,.dinner-preview')]
        .filter((e) => !e.closest('.parting') && e.scrollWidth>e.clientWidth+2).map((e)=>e.className+' '+[...e.querySelectorAll('*')].filter((x)=>x.getBoundingClientRect().right>e.getBoundingClientRect().right+2 && !x.closest('.plates')).map((x)=>x.tagName+'.'+x.className).slice(0,6));
    });
    assert.deepEqual(overflow,[]);
    assert.deepEqual(p.errors,[]);
    assert.deepEqual(await p.evaluate(()=>pending.map(({req})=>req.name)),[]);
  };
  return {...fixture,p,click,say,reply,check,initial};
}

// The browser helper's basic keyboard lacks modifiers and navigation key codes.
async function press(p,shortcut) {
  const [key,windowsVirtualKeyCode,modifiers] = {'Shift+Tab':['Tab',9,8],End:['End',35,0]}[shortcut];
  const session = p.context().newCDPSession();
  for (const type of ['keyDown','keyUp']) {
    await session.send('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode,modifiers});
  }
  await session.detach();
}

test('Remaining groceries follow rapid checks, failed writes, aisle jumps and keyboard focus in a narrow panel',async (t) => {
  const {p,click,say,reply,check,initial,ask} = await open(t,true,card,command('Open my dinner shopping list'));
  const count = initial.list.length;
  assert.equal(await p.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    return document.activeElement === document.querySelector('.dinner-shopping h2') &&
      document.activeElement.getBoundingClientRect().top >= document.querySelector('#strip').getBoundingClientRect().bottom &&
      boxes()[0].getBoundingClientRect().bottom < document.querySelector('#page').getBoundingClientRect().bottom;
  }),true);
  await click('Remaining only');
  await p.evaluate(()=>{boxes()[0].click(); boxes()[1].click(); boxes()[2].click(); boxes()[2].click();});
  assert.equal(await p.evaluate(()=>pending.length),1);
  await reply('check');
  await reply('check');
  await p.waitFor(()=>!document.querySelector('.dinner-page [aria-busy]'));
  assert.equal(await p.evaluate(()=>visible().length),count-2);
  assert.equal(await p.evaluate(()=>document.activeElement === visible()[0]),true);
  assert.equal(ask('view').list.filter((x)=>x.done).length,2);
  await p.evaluate(()=>visible()[0].click());
  await reply('check','Could not save this check.');
  assert.equal(await p.evaluate(()=>visible()[0].checked),false);
  assert.equal(await p.evaluate(()=>document.querySelector('.daily-note').textContent),'Could not save this check.');
  await say('Go to the cans and jars aisle');
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Cans & jars');
  await p.evaluate(()=>visible().forEach((x)=>x.click()));
  for (let i=2;i<count;i++) await reply('check');
  assert.deepEqual(await p.evaluate(()=>[
    visible().length,document.querySelectorAll('.dinner-aisle:not([hidden])').length,
    document.querySelector('.dinner-shopping progress').value,document.activeElement.classList.contains('dinner-filter'),
    document.querySelectorAll('.dinner-export button:disabled').length,
  ]),[0,0,count,true,2]);
  await say('Uncheck the '+initial.list[0].name);
  await reply('check');
  assert.equal(await p.evaluate(()=>visible().length),1);
  assert.equal(await p.evaluate(()=>document.activeElement===visible()[0]),true);
  assert.equal(await p.evaluate(()=>document.querySelectorAll('.dinner-export button:disabled').length),0);
  await say('Show all items');
  assert.equal(await p.evaluate(()=>visible().length),count);
  await check();
});

async function cancelChoice({p,reply,initial,writes}) {
  const before = initial.plates[0];
  await p.evaluate(()=>document.querySelector('.dinner-replace select').focus());
  await p.keyboard.press('ArrowDown');
  assert.equal(await p.evaluate(()=>pending.length),0);
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Preview');
  await p.keyboard.press('Enter');
  const pick = await reply('preview');
  assert.equal(pick.meal.id,before.choices[0].id);
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Cancel');
  await p.keyboard.press('Escape');
  await p.waitFor(()=>!document.querySelector('dialog[open]'));
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Preview');
  assert.equal(writes.length,1);
  assert.equal(await p.evaluate(()=>document.querySelector('.dinner-recipe h2').textContent),before.name);
  return pick;
}

test('Clearing a cancelled replacement lets the user leave Dinner without a discard warning',async (t) => {
  const visit = await open(t);
  const {p,reply,check,writes} = visit;
  const pick = await cancelChoice(visit);
  await press(p,'Shift+Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.value),String(pick.meal.id));
  await p.keyboard.press('ArrowUp');
  assert.deepEqual(await p.evaluate(()=>[
    document.querySelector('.dinner-replace select').value,document.querySelector('.dinner-replace button').disabled,
  ]),['',true]);
  await p.evaluate(()=>document.querySelector('#side [data-page=settings]').click());
  await p.waitFor(()=>document.body.dataset.page === 'settings' || !!document.querySelector('dialog[open]'));
  assert.deepEqual(await p.evaluate(()=>[
    document.body.dataset.page,!!document.querySelector('dialog[open],.dinner-page:not(.parting *)'),
  ]),['settings',false]);
  await reply('leave');
  assert.equal(writes.length,1);
  await check();
});

test('A keyboard choice, preview and cancel leave dinner intact, then a spoken faster option waits for confirmation',async (t) => {
  const visit = await open(t,false,{...card,days:['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']});
  const {p,click,say,reply,check,initial,writes,ask} = visit;
  await cancelChoice(visit);
  // An evening whose quicker dinner needs another pack of something that is on the list already.
  let change;
  const before = initial.plates.find((plate) => {
    if (!plate.choices.some((x) => x.minutes < plate.minutes)) return false;
    const {list} = ask('preview',{day:plate.day,id:plate.id,fast:true});
    return change = initial.list.find((x) => list.some((y) => x.name === y.name && y.packs > x.packs));
  });
  await say('Check off '+change.name);
  await reply('check');
  await say('Suggest a quicker dinner for '+before.day);
  const fast = await reply('preview');
  assert.ok(fast.meal.minutes<before.minutes);
  const text = await p.evaluate(()=>document.querySelector('dialog[open]').innerText);
  assert.ok(text.includes(fast.meal.name) && text.includes('$'+fast.total.toFixed(2)));
  assert.match(text,/Will be unchecked/);
  assert.match(text,/Read the label/);
  await say('Check off cucumber');
  await check();
  assert.equal(writes.length,2);
  await click('Replace dinner');
  const next = await reply('replace');
  assert.deepEqual(next.plates.filter((x) => x.day !== before.day),initial.plates.filter((x) => x.day !== before.day));
  assert.equal(await p.evaluate(()=>document.querySelector('.dinner-recipe h2').textContent),fast.meal.name);
  assert.equal(await p.evaluate(()=>document.activeElement.classList.contains('dinner-recipe')),true);
  assert.equal(writes.length,3);
  await check();
});

for (const largest of [false,true]) test('Swap details and actions stay reachable at 200% zoom in '+(largest ? 'the side panel with Largest text' : 'Home'),async (t) => {
  const {p,click,reply,check,writes} = await open(t,largest);
  const ease = easeOf({textSize:200,typeface:'easy',contrast:'high',motion:'less'},{},{zoomed:true});
  await p.evaluate(async (next)=>(await import('./ease.js')).applyEase(next),ease);
  // At 200% Chromium lays out a 460px-wide window in 230 logical pixels.
  const screen = p.context().newCDPSession();
  await screen.send('Emulation.setDeviceMetricsOverride',{width:230,height:largest ? 320 : 250,deviceScaleFactor:2,mobile:false});
  await click('Swap');
  const pick = await reply('preview');
  await p.evaluate(()=>document.fonts.ready.then(()=>true));
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Cancel');
  await press(p,'Shift+Tab');
  const review = await p.evaluate(()=>{
    const dialog = document.querySelector('dialog[open]'), detail = dialog.querySelector('.dinner-preview');
    const visible = (node) => {
      const r = node.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth &&
        node.scrollWidth <= node.clientWidth+1 && node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    };
    return {
      focused:document.activeElement === detail,readable:detail.clientHeight >= 100 && visible(detail),
      title:visible(dialog.querySelector('h2')),outerScroll:dialog.scrollHeight-dialog.clientHeight,
      controls:[...dialog.querySelectorAll('.acts button')].filter(visible).map((b)=>b.textContent),
      meal:detail.querySelector('h3').textContent,text:detail.innerText,
    };
  });
  assert.ok(review.focused && review.readable && review.title);
  assert.equal(review.outerScroll,0);
  assert.deepEqual(review.controls,['Cancel','Replace dinner']);
  assert.equal(review.meal,pick.meal.name);
  assert.match(review.text,/Ingredients/);
  assert.match(review.text,/New on the list|Off the list|New amounts|The shopping list stays as it is/);
  assert.ok(review.text.includes('$'+pick.total.toFixed(2)));
  await press(p,'End');
  await p.waitFor(()=>{
    const detail = document.querySelector('.dinner-preview');
    return detail.scrollTop > 0 && detail.querySelector('.dinner-impact').getBoundingClientRect().bottom <= detail.getBoundingClientRect().bottom+1;
  });
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Cancel');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),'Replace dinner');
  await check();
  await p.keyboard.press('Escape');
  await p.waitFor(()=>!document.querySelector('dialog[open]'));
  assert.equal(writes.length,1);
  await screen.detach();
});

test('A failed check leaves later clicks queued and a late preview respects a newer day selection',async (t) => {
  const {p,click,reply,initial,check,ask} = await open(t);
  await p.evaluate(()=>{boxes()[0].click(); boxes()[1].click();});
  await reply('check','First check could not be saved.');
  await reply('check');
  assert.deepEqual(await p.evaluate(()=>boxes().slice(0,2).map((box)=>box.checked)),[false,true]);
  assert.deepEqual(ask('view').list.slice(0,2).map((x)=>x.done),[false,true]);
  assert.equal(await p.evaluate(()=>document.querySelector('.daily-note').textContent),'First check could not be saved.');
  await click('Swap');
  await p.evaluate(()=>document.querySelectorAll('.dish')[1].click());
  await reply('preview');
  assert.equal(await p.evaluate(()=>!!document.querySelector('dialog[open]')),false);
  assert.equal(await p.evaluate(()=>document.querySelector('.dinner-recipe h2').textContent),initial.plates[1].name);
  await check();
});

test('Changed answers survive refresh, cancel and a failed save. Forget removes the old values',async (t) => {
  const {p,click,reply,part,messages,check} = await open(t,true);
  await click('Change my answers');
  const dislikes = '.dinner-form input[placeholder^=Mushrooms]';
  await p.evaluate((sel)=>document.querySelector(sel).select(),dislikes);
  await p.type('Unfinished tuna');
  await p.evaluate(()=>tell('dinner',{refresh:true}));
  const typed = () => p.evaluate((sel)=>document.querySelector(sel).value,dislikes);
  assert.equal(await typed(),'Unfinished tuna');
  await click('Cancel');
  await click('Cancel');
  assert.equal(await typed(),'Unfinished tuna');
  await click('Plan dinners');
  await reply('plan','Write failed');
  assert.equal(await typed(),'Unfinished tuna');
  part.drop(part.list()[0].id);
  await p.evaluate((event)=>tell(...event),messages.at(-1));
  await reply('view');
  assert.equal(await typed(),'');
  await check();
});

test('A recipe of their own is typed, looked over, kept and deleted with a way back',async (t) => {
  const {p,click,reply,check,ask} = await open(t);
  await click('Your recipes0');
  await click('Type it');
  await click('Keep recipe');
  assert.deepEqual(await p.evaluate(()=>[document.querySelectorAll('.dinner-review .k-wrong').length,document.activeElement.placeholder]),[1,'Grandma’s lentil soup']);
  const write = (i,text) => p.evaluate(([at,words])=>{ [...document.querySelectorAll('.dinner-review :is(input:not([type=number]),textarea)')][at].value = words; },[i,text]);
  await write(0,'Eggs on toast');
  await write(1,'4 eggs\n2 slices bread');
  await write(2,'Fry the eggs.\nToast the bread.');
  await click('Keep recipe');
  await reply('keep');
  assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('.dinner-own .title')].map((x)=>x.textContent)),['Eggs on toast']);
  assert.deepEqual(ask('view').own[0].items,['4 eggs','2 slices bread']);
  await click('Open');
  assert.equal(await p.evaluate(()=>document.querySelectorAll('.dinner-full .steps-in li').length),2);
  await click('Cook it this week');
  await p.evaluate(()=>document.querySelector('.menu button').click());
  assert.equal((await reply('preview')).meal.name,'Eggs on toast');
  await click('Replace dinner');
  assert.equal((await reply('replace')).plates[0].name,'Eggs on toast');
  await click('Your recipes1');
  await p.evaluate(()=>document.querySelector('.dinner-more').click());
  await p.evaluate(()=>document.querySelector('.menu .danger').click());
  await reply('forget');
  assert.equal(ask('view').own.length,0);
  await p.evaluate(()=>document.querySelector('.undone button').click());
  await reply('back');
  await reply('view');
  assert.equal(ask('view').own.length,1);
  await check();
});

test('A shopping question for one night finds that meal even after filtering for quick recipes',async (t) => {
  const {p,click,say,reply,initial,check} = await open(t,true);
  const meal = initial.plates.find((x) => x.minutes>15);
  await click('What can I cook?');
  await p.evaluate(()=>document.querySelector('.dinner-pantry input').click());
  assert.equal(await p.evaluate((name)=>document.querySelector('.dinner-pantry').innerText.includes(name),meal.name),false);
  const [bought,...missing] = meal.items.filter((item)=>!item.have);
  await say('Check off '+bought.name);
  await reply('check');
  await say('What do I still need to buy for dinner on '+meal.day+'?');
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.day),meal.day);
  assert.equal(await p.evaluate(()=>document.querySelector('.dinner-pantry input').checked),false);
  const text = await p.evaluate(()=>document.activeElement.innerText);
  assert.ok(text.includes(meal.name));
  assert.ok(text.includes('1 checked off'));
  assert.ok(text.includes(missing.map((x)=>x.quantity+' '+x.name).join(', ')));
  assert.ok(!text.includes(bought.quantity+' '+bought.name));
  await click('Back to week');
  assert.equal(await p.evaluate(()=>document.querySelector('.dinner-recipe h2').textContent),meal.name);
  await check();
});

for (const delayed of [false,true]) test('Forget clears '+(delayed ? 'an in-flight' : 'an open')+' replacement preview',async (t) => {
  const {p,click,reply,part,messages,check} = await open(t,true);
  const forget = async () => {
    part.drop(part.list()[0].id);
    await p.evaluate((event)=>tell(...event),messages.at(-1));
    assert.equal(await p.evaluate(()=>!!document.querySelector('.dish, .daily-dialog')),false);
  };
  await click('Swap');
  await reply('preview',null,delayed ? forget : undefined);
  if (!delayed) {
    assert.equal(await p.evaluate(()=>{
      const dialog = document.querySelector('dialog[open]'), detail = dialog.querySelector('.dinner-preview');
      const size = (node) => getComputedStyle(node).fontSize;
      return size(detail) === size(document.querySelector('.dinner-filter')) &&
        dialog.querySelector('h2').getBoundingClientRect().top >= 0 &&
        dialog.querySelector('.acts').getBoundingClientRect().bottom <= innerHeight &&
        (detail.scrollHeight <= detail.clientHeight || detail.tabIndex === 0);
    }),true);
    await check();
    const screen = await p.context().newCDPSession(p);
    await screen.send('Emulation.setDeviceMetricsOverride',{width:460,height:360,deviceScaleFactor:1,mobile:false});
    assert.equal(await p.evaluate(()=>{
      const detail = document.querySelector('.dinner-preview');
      detail.focus();
      detail.scrollTop = detail.scrollHeight;
      return document.activeElement === detail && detail.clientHeight >= 140 && detail.scrollTop > 0 &&
        document.querySelector('dialog[open] .acts').getBoundingClientRect().bottom <= innerHeight;
    }),true);
    await screen.detach();
    await forget();
  }
  await reply('view');
  assert.equal(await p.evaluate(()=>!!document.querySelector('dialog[open], .dish')),false);
  assert.equal(await p.evaluate(()=>document.querySelector('.dinner-form input[placeholder^=Mushrooms]').value),'');
  await check();
});
