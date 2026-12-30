// Out-of-order Home replies, with real keyboard selection and no system files.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

function preload({ settings, ease, offline }) {
  const fetchLocal = window.fetch, log = console.error;
  window.offline = offline;
  window.fetch = async (...args) => {
    if (args[0] === 'settings.html') {
      if (window.offline === 'delayed') await new Promise((finish) => { window.release = finish; });
      else if (window.offline) throw Error('Settings fixture unavailable');
    }
    return fetchLocal(...args);
  };
  console.error = (...args) => {
    if (args[0]?.message === 'Settings fixture unavailable') window.logged = true;
    else log(...args);
  };
  window.requests = [];
  window.heard = 0;
  navigator.mediaDevices.enumerateDevices = async () => { window.heard++; return []; };
  window.actions = [];
  window.reply = (i, name) => window.requests[i].finish(name ? {
    ok:true, value:[{ name:'Files', items:[{ text:name, icon:'folder', note:'File', call:['files','open',name] }] }],
  } : { ok:false, message:'Lookup interrupted' });
  window.bobApi = {
    ease, on(){}, send(){},
    async invoke(channel, req) {
      if (channel === 'settings:get') {
        if (window.noSettings) throw Error('Settings fixture unavailable');
        return settings;
      }
      if (channel !== 'home:call') throw Error(channel);
      const key = req.page + '.' + req.name;
      if (key === 'home.start') return {page:'coach',pages:['start','coach','settings'],state:{state:'ready'}};
      if (key === 'home.there') { window.ready = true; return 'coach'; }
      if (key === 'coach.view') return {ok:true,value:{options:[],days:[],categories:{week:[]}}};
      if (key === 'start.find') return new Promise((finish) => window.requests.push({words:req.data,finish}));
      if (key === 'files.open' || key === 'start.run') window.actions.push([key,req.data]);
      return {ok:true,value:key === 'start.due' ? 0 : undefined};
    },
  };
}

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
const open = async (t, offline = false) => {
  const page = await browser.page(t);
  const settings = {...DEFAULTS,hasKey:true,onboarded:true,motion:'less'};
  await page.open('home',1100,770,preload,{settings,ease:easeOf(settings,{},{zoomed:true}),offline});
  return page;
};
const ctrl = (page,key) => page.evaluate((key) => {
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,ctrlKey:true,bubbles:true,cancelable:true}));
},key);
const selected = (page) => page.evaluate(() => document.querySelector('#hits [aria-selected=true] span')?.textContent);

test('Ctrl+K cannot activate a stale prefix match or an older reply for the same query',async (t) => {
  const p = await open(t);
  await ctrl(p,'k');
  await p.type('zircon');
  await p.waitFor(() => window.requests.length === 1);
  await p.evaluate(() => window.reply(0,'zircon.txt'));
  await p.waitFor(() => document.querySelector('#hits').textContent.includes('zircon.txt'));
  await p.type('ia');
  assert.doesNotMatch(await selected(p),/zircon\.txt/);
  await p.waitFor(() => window.requests.length === 2);
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.querySelector('#finder').open);
  await ctrl(p,'k');
  await p.type('zirconia');
  await p.waitFor(() => window.requests.length === 3);
  await p.evaluate(() => window.reply(2,'zirconia-new.txt'));
  await p.waitFor(() => document.querySelector('#hits').textContent.includes('zirconia-new.txt'));
  await p.evaluate(() => window.reply(1,'zirconia-old.txt'));
  assert.equal(await selected(p),'zirconia-new.txt');
  await p.keyboard.press('Enter');
  await p.waitFor(() => window.actions.length);
  assert.deepEqual(await p.evaluate(() => window.actions),[['files.open','zirconia-new.txt']]);
  assert.deepEqual(p.errors,[]);
});

test('Ctrl+K offers a retry after a failed lookup without sending the query as a command',async (t) => {
  const p = await open(t);
  await ctrl(p,'k');
  await p.type('zirconium');
  await p.waitFor(() => window.requests.length === 1);
  await p.evaluate(() => window.reply(0,null));
  assert.match(await selected(p),/try again/i);
  await p.keyboard.press('Enter');
  await p.waitFor(() => window.requests.length === 2);
  assert.deepEqual(await p.evaluate(() => window.requests.map((r) => r.words)),['zirconium','zirconium']);
  await p.evaluate(() => window.reply(1,'zirconium.txt'));
  await p.waitFor(() => document.querySelector('#hits').textContent.includes('zirconium.txt'));
  assert.equal(await p.evaluate(() => document.activeElement.matches('#finder input')),true);
  assert.deepEqual(await p.evaluate(() => window.actions),[]);
  assert.deepEqual(p.errors,[]);
});

test('a Home visit leaves unrequested Settings and its audio devices alone',async (t) => {
  const p = await open(t,'delayed');
  await p.evaluate(() => new Promise(done => requestIdleCallback(() => requestIdleCallback(() => done(true)))));
  assert.equal(await p.evaluate(() => !!window.release),false);
  await ctrl(p,',');
  await p.waitFor(() => !!window.release);
  await p.evaluate(() => window.release());
  await p.waitFor(() => document.body.dataset.page === 'settings');
});

test('looking for something, or passing over the Settings button, does not ask for the microphones', async (t) => {
  const p = await open(t);
  await ctrl(p, 'k');
  await p.waitFor(() => !!document.querySelector('#settings #find'));
  await p.keyboard.press('Escape');
  await p.evaluate(async () => { (await import('./settings.js')); await new Promise((r) => setTimeout(r, 100)); });
  assert.equal(await p.evaluate(() => window.heard), 0);
  await ctrl(p, ',');
  await p.waitFor(() => document.body.dataset.page === 'settings' && window.heard);
  assert.equal(await p.evaluate(() => window.heard), 1);
  assert.deepEqual(p.errors, []);
});

test('Settings that could not be read once are there at the next try, and their switches work', async (t) => {
  const p = await open(t);
  await p.evaluate(() => { window.noSettings = true; });
  await ctrl(p, ',');
  await p.waitFor(() => window.logged && document.querySelector('#view .trouble')?.checkVisibility());
  await p.evaluate(() => { window.noSettings = false; document.querySelector('#view .trouble .main').focus(); });
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.querySelector('#settings #find')?.checkVisibility());
  assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('#jump a').length > 5, document.querySelector('#narrate').isConnected && !!document.querySelector('#narrate').onchange,
    document.querySelector('#voice [aria-checked=true]') !== null]), [true, true, true]);
  assert.deepEqual(p.errors, []);
});

test('Settings shows recovery after a failed load and retries the real page in place',async (t) => {
  const p = await open(t,true);
  await ctrl(p,',');
  await p.waitFor(() => window.logged && document.body.dataset.page === 'settings');
  assert.equal(await p.evaluate(() => document.querySelector('#view .trouble')?.checkVisibility()),true);
  await ctrl(p,'f');
  await p.evaluate(() => { window.offline = false; document.querySelector('#view .trouble .main').focus(); });
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.querySelector('#settings #find')?.checkVisibility());
  await ctrl(p,'f');
  assert.equal(await p.evaluate(() => document.activeElement.id),'find');
  assert.equal(await p.evaluate(() => document.querySelectorAll('#settings #find').length),1);
  assert.deepEqual(p.errors,[]);
});

test('a delayed Settings load has a visible heading and cannot take focus after navigation',async (t) => {
  const p = await open(t,'delayed');
  await ctrl(p,',');
  await p.waitFor(() => window.release && document.querySelector('#view .bones')?.checkVisibility());
  assert.equal(await p.evaluate(() => document.activeElement.textContent),'Settings');
  await ctrl(p,'3'); // Start, Tasks, Cost coach
  await p.waitFor(() => document.body.dataset.page === 'coach' && document.querySelector('.cost-page')?.checkVisibility());
  await p.evaluate(() => window.release());
  await p.waitFor(() => !!document.querySelector('#settings #find'));
  await p.evaluate(async () => {
    await import('./settings.js');
    await new Promise(requestAnimationFrame);
  });
  assert.equal(await p.evaluate(() => document.activeElement.textContent),'Cost');
  assert.equal(await p.evaluate(() => document.querySelector('#settings').hidden),true);
  assert.deepEqual(p.errors,[]);
});
