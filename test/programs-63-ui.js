'use strict';
// Offline, isolated Chromium. Exercise the real Home module, not a copy.
require('./own-home');
const { test,before,after } = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { DEFAULTS } = require('../src/main/settings');
const { easeOf } = require('../src/main/ease');
let browser;
before(() => { browser = launch(); });
after(() => browser.close());

function preload({ settings,ease,empty }) {
  const events = {};
  const guide = { id:'a',exe:'spectrum',version:'4.2',use:true,at:Date.now(),terms:[],jobs:[],questions:['2'],
    rows:[{ id:'1',name:'Zoom in',kind:'Button',keys:'Ctrl+G',window:'Main window',via:['View'] },
      { id:'2',name:'Bandwidth',kind:'Field',hint:'Width of the range',window:'Main window',via:[] },
      { id:'3',name:'<img src=x onerror=alert(1)>',kind:'Menu item',window:'Main window',risk:true,via:['File'] }] };
  const data = window.state = { revision:0,windows:true,automatic:true,enabled:true,task:'',guide:empty ? null : guide,
    guides:[{ id:'a',title:'Spectrum',version:'4.2',at:guide.at }] };
  window.calls = [];
  window.bobApi = { ease,on(name,fn) { (events[name] ||= []).push(fn); },send() {},
    async invoke(name,req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      if (req.page === 'home' && req.name === 'start') return { page:'programs',pages:['programs','start','settings','news','history'],state:{state:'ready'} };
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      if (req.page !== 'programs') return {ok:true};
      if (req.name === 'enter') return { ok:true,value:'test' };
      if (req.name === 'leave') return {ok:true};
      if (req.data.id !== 'test') throw Error('Missing visit.');
      const r = req.data.data;
      window.calls.push([req.name,r]);
      if (req.name === 'auto') data.automatic = r.enabled;
      if (req.name === 'start') data.task = r.kind;
      if (req.name === 'stop') { data.task = '';data.guide = guide; }
      if (req.name === 'preview') return {ok:true,value:'zoom in · Button · Ctrl+G'};
      if (req.name === 'edit' && r.change.kind === 'term') guide.terms = [r.change];
      if (req.name === 'edit' && r.change.kind === 'job') guide.jobs = [r.change];
      if (req.name === 'remove') data.guide = null;
      return {ok:true,value:structuredClone(data)};
    } };
}
for (const [width,look] of [[1160,'dark'],[480,'light']]) test('Program guides · safe exploration, corrections, jobs and export · ' + look,async (t) => {
  const b = await browser.page(t), settings = {...DEFAULTS,look,onboarded:true,hasKey:true,motion:'less'};
  await b.open('home',width,900,preload,{settings,ease:easeOf(settings,{}, {zoomed:true}),empty:look === 'dark'});
  const click = (text) => b.evaluate((s) => {
    const button = [...document.querySelectorAll('.programs-page button')].find((b) => b.textContent === s);
    if (!button || button.disabled) throw Error('Unavailable ' + s);
    button.click();
  },text);
  const fill = (name,value) => b.evaluate(([name,value]) => {
    const field = document.querySelector('.programs-page [name="' + name + '"]');
    field.value = value;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    field.dispatchEvent(new Event('change',{bubbles:true}));
  },[name,value]);
  const check = async () => {
    await b.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
    assert.deepEqual(b.errors,[]);
    assert.deepEqual(await b.evaluate(() => {
      const page = document.querySelector('.programs-page');
      return [page.scrollWidth > page.clientWidth + 1,!!page.querySelector('img'),[...page.querySelectorAll('input,textarea,select')].some((x) => !x.closest('label') && !x.getAttribute('aria-label'))];
    }),[false,false,false]);
  };
  await b.waitFor(() => document.querySelector('.programs-page h1'));
  if (look === 'dark') {
    await check();
    await b.evaluate(() => document.querySelector('[name=automatic]').click());
    await b.waitFor(() => !window.state.automatic);
    await click('Read a program');
    await b.waitFor(() => window.state.task === 'read');
    await click('Stop learning');
  }
  await b.waitFor(() => document.querySelector('.pg-control'));
  await check();
  await fill('find','bandwidth');
  assert.equal(await b.evaluate(() => document.querySelectorAll('.pg-control').length),1);
  await b.evaluate(() => document.querySelector('.pg-control summary').click());
  await b.waitFor(() => document.querySelector('.pg-fold'));
  await check();
  await fill('meaning','Frequency range');
  await click('Save correction');
  await b.waitFor(() => window.calls.some((x) => x[1]?.change?.text === 'Frequency range'));
  await click('Your terms');
  await fill('term','Frequency span');
  await click('Save');
  await b.waitFor(() => window.state.guide.terms.length === 1);
  await click('Your jobs');
  await check();
  await fill('job','Check the range');
  await fill('step','2');
  await click('Add step');
  await click('Save job');
  await b.waitFor(() => window.state.guide.jobs[0]?.steps[0] === '2');
  await click('Explore');
  await check();
  assert.ok(await b.evaluate(() => [...document.querySelectorAll('.pg-body button')].find((b) => b.textContent === 'Explore once').disabled));
  await b.evaluate(() => document.querySelector('[name=confirm]').click());
  await click('Explore once');
  await b.waitFor(() => window.state.task === 'explore');
  await click('Stop learning');
  await b.waitFor(() => document.querySelector('.pg-nav'));
  await click('Guide & export');
  await click('Preview export');
  await b.waitFor(() => document.querySelector('.pg-output pre'));
  await check();
  await click('Forget this guide');
  await click('Remove guide');
  await b.waitFor(() => document.querySelector('.pg-welcome'));
  await check();
});
