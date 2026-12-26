'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {launch} = require('./ui-browser');
const {easeOf} = require('../src/main/ease');
const {DEFAULTS} = require('../src/main/settings');
const {tools,preferences} = require('../src/main/daily/desktop');
const guides = require('../src/main/daily/guide');

function preload({settings,ease,state,guide}) {
  const events = {};
  window.tell = (name,data) => (events[name] || []).forEach((fn)=>fn(data));
  window.sent = [];
  window.bobApi = {
    ease,send(){},on:(name,fn)=>(events[name] ||= []).push(fn),
    async invoke(name,req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      const key = req.page+'.'+req.name;
      sent.push(req);
      if (key === 'home.start') return {page:'quick',pages:['start','quick','paper','dinner','finish','settings','news','widgets','camera','evidence','play'],state:{state:'ready'}};
      if (key === 'home.there') window.ready = true;
      if (key === 'quick.arrive') return {ok:true,value:{...state,guide}};
      if (key === 'quick.save') state.prefs=req.data;
      if (key === 'quick.pin') state.pinned=req.data;
      if (key === 'quick.dock') state.docked=req.data;
      if (['quick.pin','quick.dock','quick.view','quick.save'].includes(key)) return {ok:true,value:structuredClone(state)};
      return {ok:true,value:key==='start.due' ? 0 : undefined};
    },
  };
}
let browser;
test.before(()=>{browser=launch();});
test.after(()=>browser.close());
for(const [width,height,look,docked,size] of [[1150,820,'dark',false,'normal'],[614,862,'light',true,'normal'],[465,696,'dark',true,'largest']]) {
  test('Desktop tools, guide and keyboard at '+width+'px',async(t)=>{
    const p = await browser.page(t);
    const settings = {...DEFAULTS,look,accent:'#FFB020',hasKey:true,onboarded:true,shortcut:'Control+Shift+Space',motion:'less'};
    const state = {tools,prefs:preferences({size}),pinned:false,docked};
    await p.open('home',width,height,preload,{state,settings,ease:easeOf(settings,{},{zoomed:true}),guide:guides.quick});
    await p.waitFor(()=>document.querySelector('#toolrail:not([hidden]) .tool-key'));
    const check = async(id)=>{
      const overflow = await p.evaluate(async()=>{
        await document.fonts.ready;
        await new Promise((resolve)=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        return [...document.querySelectorAll('body,#page,#toolrail,.deck-tool,.deck-pin,.deck-section,.tool-key,.tool-step')].filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+2).map(e=>e.className||e.id);
      });
      if (process.env.BOB_DESKTOP_CAPTURE) fs.writeFileSync(path.join(__dirname,'../test-output','48-'+width+'-'+id+'.png'),await p.screenshot());
      assert.deepEqual(overflow,[]);
      assert.deepEqual(p.errors,[]);
    };
    await check('launch');
    const shortcut = (code)=>p.evaluate((code)=>document.dispatchEvent(new KeyboardEvent('keydown',{altKey:true,code,bubbles:true,cancelable:true})),code);
    const click = (selector)=>p.evaluate((s)=>document.querySelector(s).click(),selector);
    await p.evaluate(()=>document.querySelector('[data-toolkey=guide]').focus());
    await p.keyboard.press('Enter');
    await p.waitFor(()=>!!document.querySelector('.deck-grid.guide-target'));
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.toolkey),'next');
    await shortcut('ArrowDown');
    await p.waitFor(()=>!!document.querySelector('.deck-section.guide-target'));
    await check('guide');
    assert.ok(await p.evaluate(()=>document.querySelector('.guide-target').getBoundingClientRect().top>=document.querySelector('#toolrail').getBoundingClientRect().bottom));
    await shortcut('KeyR');
    assert.equal(await p.evaluate(()=>sent.filter(r=>r.name==='narrate' && r.data==='setup').length),2);
    await shortcut('KeyJ');
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.key),'side');
    await shortcut('KeyG');
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.toolkey),'guide');
    await click('[data-key=voice]');
    await p.waitFor(()=>document.querySelector('#page').dataset.spoken==='off');
    await click('[data-key=earlier-dinner]');
    await p.waitFor(()=>document.querySelector('.deck-tool').dataset.key==='dinner');
    await check('order');
    await click('[data-key=choose-paper]');
    await p.waitFor(()=>!document.querySelector('[data-guide=launch] [data-key=paper]') && document.querySelector('[data-key=choose-paper]').getAttribute('aria-pressed')==='false');
    await click('[data-key=pin]');
    await p.waitFor(()=>document.querySelector('[data-key=pin]').textContent==='Hide widget');
    await p.evaluate(()=>tell('home:event',{page:'quick-control',data:{page:'quick',request:{act:'guide'}}}));
    await p.waitFor(()=>!!document.querySelector('.guide-target'));
    assert.equal(await p.evaluate(()=>sent.filter(r=>r.name==='narrate' && r.data==='launch').length),1);
    await click('[data-toolkey=guide]');
    await click('[data-key=dinner]');
    assert.equal(await p.evaluate(()=>sent.filter(r=>r.name==='open').at(-1).data),'dinner');
    assert.deepEqual(p.errors,[]);
  });
}
