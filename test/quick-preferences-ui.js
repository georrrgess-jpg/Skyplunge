'use strict';
// The choices for the side panel, the guide and the text on the pages, as they stand in the settings under Accessibility.
// Each save replaces the whole record, so quick changes must wait for one another, and a refused one must take nothing with it.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const {launch} = require('./ui-browser');
const {easeOf} = require('../src/main/ease');
const {DEFAULTS} = require('../src/main/settings');
const {tools,preferences} = require('../src/main/daily/desktop');

function preload({settings,ease,state}) {
  const listeners = {};
  window.field = (name) => [...document.querySelectorAll('#s-panel select, #s-panel button')].find((el) => (el.getAttribute('aria-label') || '') === name);
  window.on = (name) => field(name).getAttribute('aria-checked') === 'true';
  window.change = (name,value) => {
    const node = field(name);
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
      if (key === 'home.start') return {page:'settings',pages:['start','quick','settings'],state:{state:'ready'}};
      if (key === 'home.there') window.ready = true;
      if (key === 'quick.arrive') return {ok:true,value:structuredClone(state)};
      if (key === 'quick.save') {
        saves.push(req.data);
        if (window.hold) {
          window.hold = false;
          const ok = await new Promise(resolve=>{window.reply=resolve;});
          if (!ok) return {ok:false,message:'Write failed in private-fixture-folder.'};
        }
        state.prefs = req.data;
      }
      if (key === 'quick.pin') state.pinned = req.data;
      if (key === 'quick.pin' || key === 'quick.view' || key === 'quick.save') return {ok:true,value:structuredClone(state)};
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
  await p.open('home',465,696,preload,{state,settings,ease:easeOf(settings,{},{zoomed:true})});
  await p.waitFor(() => !!window.field?.('How wide it is'));
  await p.evaluate(() => document.getElementById('s-easier').scrollIntoView()); // the settings show one part at a time
  return p;
}

const settled = (p) => p.evaluate(() => new Promise((done) => setTimeout(done, 30)));

test('quick changes go out one after the other, and each keeps what the others chose', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    window.hold = true;
    change('Where it stands', 'left');
    field('Read the guide aloud').click();
    change('How wide it is', 'slim');
    change('How wide it is', 'wide');
    field('Stays on top').focus();
  });
  assert.equal(await p.evaluate(() => saves.length), 1, 'the next one waits for the answer');
  await p.evaluate(() => reply(true));
  await p.waitFor(() => saves.length === 4);
  await settled(p);
  assert.deepEqual(await p.evaluate(() => saved.prefs), preferences({ size: 'largest', side: 'left', width: 'wide', voice: false }));
  assert.equal(await p.evaluate(() => document.activeElement === field('Stays on top')), true);
  assert.deepEqual(p.errors, []);
});

test('a refused change goes back to what is saved, says so in plain words, and the next one works', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    window.hold = true;
    field('Read the guide aloud').click();
    change('Where it stands', 'left');
    change('How wide it is', 'wide');
  });
  await p.waitFor(() => !!window.reply);
  await p.evaluate(() => { reply(false); delete window.reply; });
  await p.waitFor(() => saves.length === 3);
  await settled(p);
  assert.deepEqual(await p.evaluate(() => [on('Read the guide aloud'), field('Where it stands').value, field('How wide it is').value]), [true, 'left', 'wide']);
  assert.deepEqual(await p.evaluate(() => [saved.prefs.voice, saved.prefs.side, saved.prefs.width]), [true, 'left', 'wide'], 'the refused one is not carried along by the next');
  assert.match(await p.evaluate(() => document.getElementById('toast').textContent), /try again/i);
  await p.evaluate(() => { window.hold = true; change('Where it stands', 'right'); });
  await p.waitFor(() => !!window.reply);
  await p.evaluate(() => reply(false));
  await settled(p);
  assert.equal(await p.evaluate(() => field('Where it stands').value), 'left');
  assert.doesNotMatch(await p.evaluate(() => document.body.textContent), /private-fixture-folder/);
  assert.deepEqual(p.errors, []);
});

test('at 200 % text in the narrow panel nothing runs out at the side', async (t) => {
  const p = await open(t);
  await p.evaluate(() => { field('Your tools on the desktop').scrollIntoView({ block: 'center' }); field('Your tools on the desktop').click(); });
  await p.waitFor(() => saved.pinned === true);
  assert.deepEqual(await p.evaluate(async () => {
    await document.fonts.ready;
    return [...document.querySelectorAll('#page, #s-panel, #s-panel .card, #s-panel .row')].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2).map((e) => e.className || e.id);
  }), []);
  assert.deepEqual(p.errors, []);
});
