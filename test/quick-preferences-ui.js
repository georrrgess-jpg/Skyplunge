'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const {launch} = require('./ui-browser');
const {easeOf} = require('../src/main/ease');
const {DEFAULTS} = require('../src/main/settings');
const {tools,preferences} = require('../src/main/daily/desktop');
const {quick:guide} = require('../src/main/daily/guide');

function preload({settings,ease,state,guide}) {
  const listeners = {};
  window.refresh = () => listeners['home:event'].forEach(fn=>fn({page:'quick',data:{update:true}}));
  window.field = key => document.querySelector('.quick-page [data-key="'+key+'"]');
  window.change = (key,value) => {
    const node = field(key);
    node.focus();
    node.value = value;
    node.dispatchEvent(new Event('change',{bubbles:true}));
  };
  window.saves = [];
  window.saved = state;
  window.bobApi = {
    ease,send(){},on:(name,fn)=>(listeners[name] ||= []).push(fn),
    async invoke(name,req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      const key = req.page+'.'+req.name;
      if (key === 'home.start') return {page:'quick',pages:['start','quick','settings'],state:{state:'ready'}};
      if (key === 'home.there') window.ready = true;
      if (key === 'quick.arrive') return {ok:true,value:{...structuredClone(state),guide}};
      if (key === 'quick.save') {
        saves.push(req.data);
        if (window.hold) {
          window.hold = false;
          const ok = await new Promise(resolve=>{window.reply=resolve;});
          if (!ok) return {ok:false,message:'Write failed in private-fixture-folder.'};
        }
        state.prefs = req.data;
      }
      if (key === 'quick.view' || key === 'quick.save') return {ok:true,value:structuredClone(state)};
      return {ok:true,value:key==='start.due' ? 0 : undefined};
    },
  };
}
let browser;
test.before(()=>{browser=launch();});
test.after(()=>browser.close());
async function open(t) {
  const p = await browser.page(t);
  const settings = {...DEFAULTS,onboarded:true,hasKey:true,motion:'less',contrast:'high',textSize:200};
  const state = {tools,prefs:preferences({size:'largest'}),pinned:false,docked:true};
  await p.open('home',465,696,preload,{state,settings,ease:easeOf(settings,{},{zoomed:true}),guide});
  await p.waitFor(()=>!!document.querySelector('[data-toolkey=guide]'));
  return p;
}

test('rapid edits and keyboard moves use the last saved choices and leave focus where it went',async t=>{
  const p = await open(t);
  await p.evaluate(()=>{
    document.querySelector('.deck-more').open=true;
    window.hold=true;
    change('side','left');
    field('voice').click();
    change('width','slim');
    change('width','wide');
    const tool = field('choose-shopping');
    tool.focus();
    for (let i=0;i<2;i++) tool.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',shiftKey:true,bubbles:true}));
    document.querySelector('[data-toolkey=guide]').focus();
  });
  assert.equal(await p.evaluate(()=>saves.length),1);
  assert.equal(await p.evaluate(()=>document.querySelector('.deck-content[aria-busy=true] + .deck-note').textContent),'Saving…');
  await p.evaluate(()=>reply(true));
  assert.deepEqual(await p.evaluate(()=>({
    ...saved.prefs, expanded:document.querySelector('.deck-more').open, focus:document.activeElement.dataset.toolkey,
  })),{...preferences({size:'largest',side:'left',width:'wide',voice:false}),
    pins:['shopping','paper','dinner','finish','camera','paperwork'],expanded:true,focus:'guide'});
  assert.equal(await p.evaluate(()=>field('choose-shopping').getAttribute('aria-label')),'Groceries, shortcut 1');
  assert.deepEqual(p.errors,[]);
});

test('rejected saves restore controls, explain recovery and allow another edit',async t=>{
  const p = await open(t);
  await p.evaluate(()=>{
    window.hold=true;
    field('voice').focus();
    field('voice').click();
    reply(false);
  });
  assert.equal(await p.evaluate(()=>field('voice').checked),true);
  await p.evaluate(()=>{
    window.hold=true;
    change('side','left');
    field('width').focus();
    reply(false);
  });
  assert.equal(await p.evaluate(()=>field('side').value),'right');
  assert.equal(await p.evaluate(()=>document.activeElement===field('width')),true);
  assert.match(await p.evaluate(()=>document.querySelector('.deck-note[role=status]').textContent),/try again/i);
  assert.doesNotMatch(await p.evaluate(()=>document.body.textContent),/private-fixture-folder/);
  await p.evaluate(()=>change('side','left'));
  assert.equal(await p.evaluate(()=>saved.prefs.side),'left');
  assert.match(await p.evaluate(()=>document.querySelector('.deck-note').textContent),/saved/i);
  assert.deepEqual(p.errors,[]);
});

test('a failed edit cannot leak into a queued save or hide its failure behind a success',async t=>{
  const p = await open(t);
  await p.evaluate(()=>{
    window.hold=true;
    change('side','left');
    field('voice').click();
    change('width','wide');
    field('choose-dinner').focus();
    field('earlier-dinner').click();
    reply(false);
  });
  assert.deepEqual(await p.evaluate(()=>saves.map(({side,width,voice})=>[side,width,voice])),
    [['left','regular',true],['right','wide',false],['right','wide',false]]);
  assert.deepEqual(await p.evaluate(()=>[field('side').value,field('width').value,field('voice').checked,
    saved.prefs.pins[0],document.activeElement.dataset.key]),['right','wide',false,'dinner','choose-dinner']);
  assert.match(await p.evaluate(()=>document.querySelector('.deck-note').textContent),/try again/i);
  assert.deepEqual(p.errors,[]);
});

test('refresh keeps the disclosure and its keyboard focus at 200% in the narrow panel',async t=>{
  const p = await open(t);
  await p.evaluate(()=>document.querySelector('.deck-more summary').focus());
  await p.keyboard.press('Enter');
  await p.evaluate(()=>{saved.pinned=true; refresh();});
  assert.equal(await p.evaluate(()=>field('pin').textContent),'Hide widget');
  assert.equal(await p.evaluate(()=>document.querySelector('.deck-more').open && document.activeElement.matches('summary')),true);
  assert.deepEqual(await p.evaluate(async()=>{
    await document.fonts.ready;
    return [...document.querySelectorAll('#page,.quick-page,.deck-tool,.deck-pin,.deck-section,.deck-note')]
      .filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+2).map(e=>e.className||e.id);
  }),[]);
  assert.deepEqual(p.errors,[]);
});
