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
const {view, USUAL, KITCHENS, RECIPES} = require('../src/main/daily/dinner');
/** The planner as his part tells of it (parts/dinner.js): nothing planned yet, and no recipes of their own. */
const planner = () => ({ ...view(), pending: false, example: false, revision: 0, stale: false, own: [], usual: USUAL, kitchens: KITCHENS, cookbook: RECIPES.length });

function preload({settings,ease,state,guide,page='start',dinner}) {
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
      if (key === 'home.start') return {page,pages:['start','quick','paper','dinner','finish','settings','news','widgets','camera','evidence','play'],state:{state:'ready'}};
      if (key === 'home.there') window.ready = true;
      if (key === 'start.view') return {ok:true,value:{pages:[],state:'ready',hints:[],needs:[],events:[],tasks:[],today:[],undated:[],ideas:[],jobs:[],spent:{},week:[]}};
      if (key === 'home.fullScreen') return {ok:true,value:req.data};
      if (key === 'start.find') return {ok:true,value:[]};
      if (key === 'dinner.view') return {ok:true,value:structuredClone(dinner)};
      if (req.name === 'enter') return {ok:true,value:'fixture-visit'};
      if (key === 'start.run') window.modalAtSubmission = !!document.querySelector('dialog[open]');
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
for (const [width, height, look, docked, size] of [[1150, 820, 'dark', false, 'normal'], [614, 862, 'light', true, 'normal'], [465, 696, 'dark', true, 'largest']]) {
  test('Side panel, guide and keyboard at ' + width + 'px', async (t) => {
    const p = await browser.page(t);
    const settings = { ...DEFAULTS, look, accent: '#FFB020', hasKey: true, onboarded: true, shortcut: 'Control+Shift+Space', motion: 'less' };
    const state = { tools, prefs: preferences({ size }), pinned: false, docked };
    await p.open('home', width, height, preload, { state, settings, ease: easeOf(settings, {}, { zoomed: true }), guide: guides.guideFor('dinner', 'Dinner planner'), page: 'dinner', dinner: planner() });
    await p.waitFor(() => document.querySelector('.dinner-page .dinner-form') && document.querySelector('#strip .side-mode') && sent.some((x) => x.name === 'arrive'));
    const check = async (id) => {
      const overflow = await p.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return [...document.querySelectorAll('body, #strip, #page, .way-card, .way-card .acts')].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2).map((e) => e.className || e.id);
      });
      if (process.env.BOB_DESKTOP_CAPTURE) fs.writeFileSync(path.join(__dirname, '../test-output', '70-' + width + '-' + id + '.png'), await p.screenshot());
      assert.deepEqual(overflow, []);
      assert.deepEqual(p.errors, []);
    };
    const click = (selector) => p.evaluate((s) => document.querySelector(s).click(), selector);
    const shortcut = (code) => p.evaluate((code) => document.dispatchEvent(new KeyboardEvent('keydown', { altKey: true, code, bubbles: true, cancelable: true })), code);
    const on = () => p.evaluate(() => [document.querySelector('.way-top small').textContent, document.querySelector('.way-card strong').textContent]);
    assert.equal(await p.evaluate(() => document.body.classList.contains('toolbox')), docked);
    await check('page');

    // The side panel and the full window are one button, which says what it would do.
    const names = () => p.evaluate(() => document.querySelector('.side-mode').getAttribute('aria-label'));
    assert.equal(await names(), docked ? 'Full window' : 'Side panel');
    await click('.side-mode');
    await p.waitFor(() => sent.some((x) => x.name === 'dock'));
    assert.equal(await names(), docked ? 'Side panel' : 'Full window');
    await click('.side-mode');
    await p.waitFor(() => sent.filter((x) => x.name === 'dock').length === 2);
    assert.deepEqual(await p.evaluate(() => sent.filter((x) => x.name === 'dock').map((x) => x.data)), [!docked, docked]);

    // F11 there and back leaves the keyboard where it was, and the panel as it was.
    await p.evaluate(() => document.querySelector('.dinner-form input').focus());
    await p.keyboard.press('F11');
    await p.waitFor(() => document.querySelector('.screen-mode').getAttribute('aria-label') === 'Exit full screen');
    assert.equal(await p.evaluate(() => document.activeElement === document.querySelector('.dinner-form input')), true);
    await p.keyboard.press('Escape');
    await p.waitFor(() => !document.body.classList.contains('full-screen'));
    assert.equal(await p.evaluate(() => document.body.classList.contains('toolbox')), docked);

    // One guide, by its button and by its keys. It covers nothing it speaks of.
    await click('#strip .around');
    await p.waitFor(() => !!document.querySelector('.way-card'));
    const [first] = await on();
    assert.match(first, /^1 of [2-9]$/);
    await check('guide');
    await shortcut('ArrowDown');
    assert.match((await on())[0], /^2 of/);
    const where = await p.evaluate(() => {
      const [a, b] = ['.way-card', '.way-ring'].map((s) => document.querySelector(s).getBoundingClientRect());
      return { card: [a.top, a.bottom, a.left, a.right], ring: [b.top, b.bottom, b.left, b.right], h: innerHeight, w: innerWidth };
    });
    const { card, ring } = where;
    assert.ok(card[0] >= 0 && card[1] <= where.h && card[2] >= 0 && card[3] <= where.w, JSON.stringify(where));
    assert.ok(ring[1] - ring[0] > where.h * 0.5 || card[0] >= ring[1] || card[1] <= ring[0] || card[2] >= ring[3] || card[3] <= ring[2], JSON.stringify(where));
    await shortcut('KeyR');
    await p.waitFor(() => sent.some((x) => x.name === 'narrate' && x.data));
    await shortcut('KeyJ');
    assert.equal(await p.evaluate(() => !!document.activeElement.closest('.dinner-page')), true, 'the keyboard goes to what is spoken of');
    await shortcut('KeyG');
    assert.equal(await p.evaluate(() => !!document.querySelector('.way-card, .way-ring')), false);

    // Asked for by voice it is read aloud, since then nobody is looking at the text.
    const before = await p.evaluate(() => sent.filter((x) => x.name === 'narrate' && x.data).length);
    await p.evaluate(() => tell('home:event', { page: 'quick-control', data: { page: 'dinner', request: { act: 'guide' } } }));
    await p.waitFor(() => !!document.querySelector('.way-card'));
    assert.equal(await p.evaluate(() => sent.filter((x) => x.name === 'narrate' && x.data).length), before + 1);
    await p.evaluate(() => tell('home:event', { page: 'quick-control', data: { page: 'dinner', request: { act: 'end' } } }));
    assert.equal(await p.evaluate(() => !!document.querySelector('.way-card')), false);
    assert.deepEqual(p.errors, []);
  });
}

test('The finder submits only genuinely typed requests as direct, once its modal has closed',async (t)=>{
  const p = await browser.page(t);
  const settings = {...DEFAULTS,hasKey:true,onboarded:true,shortcut:'Control+Shift+Space',motion:'less'};
  const state = {tools,prefs:preferences(),pinned:false,docked:false};
  await p.open('home',1150,820,preload,{state,settings,ease:easeOf(settings,{},{zoomed:true}),guide:guides.guideFor('start')});
  await p.evaluate(()=>document.querySelector('#seek').click());
  await p.waitFor(()=>document.activeElement === document.querySelector('#finder input'));
  await p.type('open my dinner plan full screen');
  await p.keyboard.press('Enter');
  await p.waitFor(()=>sent.some((x)=>x.name==='run'));
  assert.equal(await p.evaluate(()=>window.modalAtSubmission),false);
  assert.deepEqual(await p.evaluate(()=>sent.find(x=>x.name==='run').data),{direct:'typed',text:'open my dinner plan full screen'});
  await p.evaluate(()=>document.dispatchEvent(new CustomEvent('seek',{detail:'open my dinner plan full screen'})));
  await p.waitFor(()=>document.activeElement === document.querySelector('#finder input'));
  await p.keyboard.press('Enter');
  await p.waitFor(()=>sent.filter((x)=>x.name==='run').length === 2);
  assert.equal(await p.evaluate(()=>sent.filter(x=>x.name==='run').at(-1).data),'open my dinner plan full screen');
  assert.deepEqual(p.errors,[]);
});
