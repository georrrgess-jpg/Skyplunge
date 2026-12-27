'use strict';
require('./own-home');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { DEFAULTS } = require('../src/main/settings');
const { easeOf } = require('../src/main/ease');
let browser;
before(() => { browser = launch(); });
after(() => browser.close());

function preload({ settings,ease }) {
  const tab = { browser:'edge',tabId:9,origin:'https://desk.example.org',permission:'always' };
  const data = { revision:1,grants:[],tabs:[],connected:[],configured:[],supported:true,sites:[],remembered:0 };
  window.log = [];
  window.bobApi = { ease,on() {},send() {}, async invoke(name,r) {
    if (name === 'settings:get') return settings;
    if (name !== 'home:call') throw Error(name);
    if (r.page === 'home' && r.name === 'start') return { page:'browserlink',pages:['browserlink','start','settings','news','history'],state:{state:'ready'} };
    if (r.page === 'home' && r.name === 'there') window.ready = true;
    if (r.page !== 'browserlink') return {ok:true};
    if (r.name === 'enter') return {ok:true,value:'visit'};
    if (r.name === 'leave') return {ok:true};
    if (r.data.id !== 'visit') throw Error('Missing visit.');
    if (r.name === 'act') {
      const q = r.data.data;
      if (q.revision !== data.revision) throw Error('Stale capability');
      window.log.push(q);
      data.revision++;
      if (q.op === 'setup') data.configured = data.connected = [q.browser];
      if (q.op === 'tabs') data.tabs = [tab];
      if (q.op === 'grants') data.grants = [tab];
      if (q.op === 'read') {
        data.sheet = {...tab,title:'<img src=x onerror=alert(1)>',text:'Outside text',controls:[{ref:1,name:'City',role:'textbox'}],
          tables:[{size:2,headings:['Code','Amount'],more:true}]};
        data.sites = [{...tab,reads:1,at:Date.now(),characters:12,controls:1,tables:1}];
      }
      if (q.op === 'table') { data.sheet = null; data.table = {sample:[['Code','Amount'],['A','22']],count:2,width:2,header:true,complete:true,pages:1}; }
      if (q.op === 'stop') { data.sheet = data.table = null; data.tabs = []; }
    }
    return {ok:true,value:structuredClone(data)};
  } };
}
for (const [width,look] of [[1160,'dark'],[480,'light']]) test('Browser link · setup, read, table, consent and activity · ' + look,async (t) => {
  const b = await browser.page(t), settings = {...DEFAULTS,look,onboarded:true,hasKey:true,motion:'less'};
  await b.open('home',width,900,preload,{ settings,ease:easeOf(settings,{}, {zoomed:true}) });
  await b.waitFor(() => document.querySelector('.browserlink-page h1'));
  const click = (text) => b.evaluate((s) => {
    const button = [...document.querySelectorAll('.browserlink-page button')].find((b) => b.textContent === s);
    if (!button || button.hidden || button.disabled) throw Error('Unavailable ' + s + ' ' + document.querySelector('.bl-feedback').textContent);
    button.click();
  },text);
  const check = async () => {
    assert.deepEqual(b.errors,[]);
    assert.deepEqual(await b.evaluate(() => {
      const page = document.querySelector('.browserlink-page');
      return [page.scrollWidth > page.clientWidth + 1, !!page.querySelector('img'), [...page.querySelectorAll('input,select')].some((x) => !x.getAttribute('aria-label'))];
    }), [false,false,false]);
  };
  await check();
  await click('Set up Edge');
  await click('Tabs');
  await click('List tabs');
  await click('Read tab');
  await b.waitFor(() => document.querySelector('.bl-box'));
  assert.equal(await b.evaluate(() => document.querySelector('.bl-panel h2').textContent),'<img src=x onerror=alert(1)>');
  await check();
  await click('Collect for Excel');
  await check();
  await click('Apply to every row');
  await click('Save new workbook');
  await click('Site access');
  await click('Reset to Ask');
  await click('Today');
  await check();
  await click('Stop');
  assert.deepEqual(await b.evaluate(() => window.log.map((a) => a.op)),['setup','tabs','read','table','apply','export','grants','revoke','stop']);
});
