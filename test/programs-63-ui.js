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
  const one = { id:'a',title:'Spectrum',version:'4.2',at:Date.now(),icon:'',use:true,buttons:2,keys:1 };
  const rows = [{ id:'1',name:'Zoom in',kind:'Button',keys:'Ctrl+G',way:'View',hint:'',hidden:false },
    { id:'2',name:'Bandwidth',kind:'Field',keys:'',way:'',hint:'Width of the range',hidden:false },
    { id:'3',name:'<img src=x onerror=alert(1)>',kind:'Menu item',keys:'',way:'File',hint:'',hidden:false },
    ...Array.from({ length:7 },(_,i) => ({ id:'x'+i,name:'Channel '+i,kind:'Button',keys:'',way:'',hint:'',hidden:false }))];
  const data = window.state = { on:false,asked:false,why:'',busy:'',message:'',programs:empty ? [] : [one] };
  window.calls = [];
  const again = () => (events['home:event'] || []).forEach((fn) => fn({ page:'programs',data:{} }));
  window.bobApi = { ease,on(name,fn) { (events[name] ||= []).push(fn); },send() {},
    async invoke(name,req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      if (req.page === 'home' && req.name === 'start') return { page:'programs',pages:['programs','memory','start','settings','news','history'],state:{state:'ready'} };
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      if (req.page !== 'programs') return {ok:true};
      const r = req.data;
      window.calls.push([req.name,r]);
      if (req.name === 'list') return {ok:true,value:structuredClone(data)};
      if (req.name === 'show') return {ok:true,value:{ ...one,names:false,rows }};
      if (req.name === 'auto') data.on = r;
      if (req.name === 'learn') { data.busy = 'page'; data.message = 'I only look. Switch to the program now.'; again(); return new Promise((done) => { window.finish = () => { data.busy = ''; data.programs = [one]; again(); done({ ok:true,value:{ ok:true,text:'I know 2 buttons and 1 shortcut in Spectrum now.' } }); }; }); }
      if (req.name === 'forget') { data.programs = []; }
      if (req.name === 'back') { data.programs = [one]; again(); }
      return {ok:true,value:true};
    } };
}
for (const [width,look] of [[1160,'dark'],[480,'light']]) test('Programs I know: learned at a press, looked at, corrected, forgotten and brought back · ' + look,async (t) => {
  const b = await browser.page(t), settings = {...DEFAULTS,look,onboarded:true,hasKey:true,motion:'less'};
  await b.open('home',width,900,preload,{settings,ease:easeOf(settings,{}, {zoomed:true}),empty:look === 'dark'});
  const click = (text,at = 'body') => b.evaluate(([text,at]) => {
    const button = [...document.querySelectorAll(at + ' button')].find((b) => b.textContent === text && b.checkVisibility());
    if (!button || button.disabled) throw Error('Unavailable ' + text);
    button.click();
  },[text,at]);
  const called = (name) => b.evaluate((n) => window.calls.filter((x) => x[0] === n).map((x) => x[1]),name);
  const check = async () => {
    await b.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
    assert.deepEqual(b.errors,[]);
    assert.deepEqual(await b.evaluate(() => {
      const page = document.querySelector('.dialog') || document.getElementById('page');
      return [page.scrollWidth > page.clientWidth + 1,!!page.querySelector('img[src=x]')];
    }),[false,false]);
  };
  await b.waitFor(() => document.querySelector('#view h1')?.textContent === 'Programs I know');
  await check();
  assert.deepEqual(await b.evaluate(() => [...document.querySelectorAll('.leaves button')].map((x) => x.textContent)),['Programs I know','About you'],'one place with the rest of what he knows');
  if (look === 'dark') {
    await click('Learn a program');
    await b.waitFor(() => /Switch to the program now/.test(document.querySelector('#view .note')?.textContent));
    await b.evaluate(() => window.finish());
    await b.waitFor(() => /I know 2 buttons and 1 shortcut · /.test(document.querySelector('#view .row .sub')?.textContent));
    await b.waitFor(() => /in Spectrum now/.test(document.getElementById('toast').textContent));
  }
  await click('Show');
  await b.waitFor(() => document.querySelectorAll('.pr-list .row').length === 10);
  await check();
  await b.evaluate(() => { const box = document.querySelector('dialog input[type=search]'); box.value = 'zoom'; box.dispatchEvent(new Event('input')); });
  await b.waitFor(() => document.querySelectorAll('.pr-list .row').length === 1);
  await click('Leave out','dialog');
  await b.waitFor(() => /I don’t use it/.test(document.querySelector('.pr-list').textContent));
  assert.deepEqual(await called('hide'),[{ id:'a',row:'1',on:true }]);
  await click('Look into its menus','dialog');
  await b.waitFor(() => /open the menus of Spectrum/.test(document.querySelector('dialog h2')?.textContent));
  assert.deepEqual(await called('menus'),[],'only after a yes');
  await check();
  await click('Open the menus','dialog');
  await b.waitFor(() => window.calls.some((x) => x[0] === 'menus'));
  assert.deepEqual(await called('menus'),[{ id:'a',confirm:true }]);
  await b.waitFor(() => !document.querySelector('.dialog'));
  await b.evaluate(() => document.querySelector('#view [role=switch]').click());
  await b.waitFor(() => window.calls.some((x) => x[0] === 'auto'));
  assert.deepEqual(await called('auto'),[true]);
  await click('Forget');
  await b.waitFor(() => /Forgotten: Spectrum/.test(document.getElementById('view').textContent));
  await click('Undo');
  await b.waitFor(() => document.querySelector('#view .row .sub') && !/Forgotten/.test(document.getElementById('view').textContent));
  await check();
});
