'use strict';
// Exercise the real Home page with synthetic private IPC and offline Chromium.
require('./own-home');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { DEFAULTS } = require('../src/main/settings');
const { easeOf } = require('../src/main/ease');
let browser;
before(() => { browser = launch(); });
after(() => browser.close());

function preload({ settings, ease }) {
  const events = {}, calls = window.calls = [];
  const map = { words:96500,pages:376,estimated:true,chapters:16,locked:43,counts:{outline:16,terms:42,numbers:1024,references:27,figures:4,claims:148,conflicts:3},
    style:{voice:'First person',sentence:18,headings:'Mostly capitals',questions:11,vocabulary:['engine','deadline','risk']} };
  const state = {revision:1,busy:'',doc:null,review:null};
  const at = {i:5,page:2,chapter:'Chapter 1 · A practical introduction',excerpt:'The window is 14 days.'};
  const other = {i:684,page:196,chapter:'Chapter 12 · What to expect',excerpt:'The window is 30 days.'};
  const doc = {name:'Practical design · Winter edition.docx',map,original:map,proposed:false,chapters:[at.chapter,other.chapter]};
  const group = {kind:'spelling',total:1,included:1,mode:'track'};
  const review = {job:'consistent',stage:'done',usd:0.045,summary:'One spelling change. Check the renewal window.',total:1,included:1,groups:[group],issues:1};
  window.notify = (data) => { for (const fn of events['home:event']) fn({ page:'manuscript',data }); };
  window.bobApi = {
    ease,on(name,fn) { (events[name] ||= []).push(fn); },send() {},
    async invoke(name,req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      if (req.page === 'home' && req.name === 'start') return { page:'manuscript',pages:['start','settings','news','calendar','movies','manuscript','writing','dinner','history','connections'],state:{state:'ready'} };
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      if (req.page !== 'manuscript') return { ok:true };
      const out = (value) => ({ ok:true,value:structuredClone(value) });
      const op = req.name, d = req.data?.data;
      calls.push(op);
      if (op === 'enter') return out('visit');
      if (op === 'leave') return out();
      if (req.data.id !== 'visit') throw Error('Stale visit');
      if (op === 'choose') state.doc = doc;
      if (op === 'browse') {
        const rows = d.key === 'conflicts' ? [{ at,other,left:at.excerpt,right:other.excerpt,label:'Number' }] :
          d.key === 'where' ? [{at:other,label:'Related passage'}] : [{at,label:at.chapter,level:1},{at:other,label:other.chapter,level:2}];
        return out({total:rows.length,rows});
      }
      if (op === 'passage') return out({...at,text:'A paragraph with <script>inert</script> text.'});
      if (op === 'estimate') return out({token:'preview',usd:0.24,remaining:0.75,seconds:104,workers:4,requests:19,pending:16,hasKey:true,job:d.job});
      if (op === 'start') {
        if (d.token !== 'preview') throw Error('Missing preview');
        state.review = review;
        state.doc.proposed = true;
      }
      if (op === 'group') return out({ total:1,rows:[d.kind === 'issues' ? {at,other,reason:'Check this window.'} :
        {at,k:0,reason:'Correct the spelling.',text:'The window is 14 days.',before:'Teh window is 14 days.'}] });
      if (op === 'decide') group.mode = d.mode;
      if (op === 'save') return out({name:'Review.docx',tracked:0,accepted:1});
      return out(state);
    },
  };
}

for (const [width,look] of [[1190,'dark'],[465,'light']]) test('Long documents · map, passage, estimate, group and verified copy · ' + look, async (t) => {
  const p = await browser.page(t);
  const settings = {...DEFAULTS,look,onboarded:true,hasKey:true,motion:'less'};
  await p.open('home',width,890,preload,{settings,ease:easeOf(settings,{}, {zoomed:true})});
  const check = async (where) => {
    await p.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
    assert.deepEqual(p.errors,[]);
    assert.deepEqual(await p.evaluate(() => {
      const el = document.querySelector('.manuscript-page');
      return [el.scrollWidth > el.clientWidth + 1,[...el.querySelectorAll('button')].filter((n) => !n.textContent.trim() && !n.getAttribute('aria-label')).length,
        [...el.querySelectorAll('input,select,textarea')].some((n) => !n.closest('label') && !n.getAttribute('aria-label'))];
    }),[false,0,false],where);
    if (process.env.BOB_MANUSCRIPT_CAPTURE === where + '-' + look) console.log('SCREEN ' + (await p.screenshot()).toString('base64'));
  };
  const click = async (name) => {
    const ok = await p.evaluate((name) => {
      const el = [...document.querySelectorAll('.manuscript-page button, dialog button')].find((n) => n.textContent.startsWith(name));
      el?.click();
      return !!el;
    },name);
    assert.ok(ok,name);
  };
  await p.waitFor(() => document.querySelector('.ms-cover'));
  await check('empty');
  await click('Choose a document');
  await p.waitFor(() => document.querySelector('.ms-map-row'));
  await check('map');
  await click('Possible conflicts');
  await p.waitFor(() => document.querySelector('.ms-pair'));
  await p.evaluate(() => document.querySelector('.ms-place').click());
  await p.waitFor(() => document.querySelector('.ms-passage'));
  assert.ok(await p.evaluate(() => !document.querySelector('.ms-passage script') && document.querySelector('.ms-passage').textContent.includes('<script>')));
  await click('Where else?');
  await p.waitFor(() => document.querySelector('.ms-panel')?.textContent.includes('Related passage'));
  await click('Editing jobs');
  await check('jobs');
  await click('Check time & cost');
  await p.waitFor(() => document.querySelector('.ms-preflight'));
  assert.ok(await p.evaluate(() => !calls.includes('start')));
  await check('estimate');
  await click('Start review');
  await p.waitFor(() => document.querySelector('.ms-diff'));
  await check('review');
  await click('Accept group');
  await p.waitFor(() => document.querySelector('.ms-panel')?.textContent.includes('Applied directly'));
  await click('Save Word copy');
  await p.waitFor(() => document.querySelector('.daily-note')?.textContent.includes('Review.docx saved'));
  await p.evaluate(() => window.notify({ expired:true }));
  await p.waitFor(() => !document.querySelector('.ms-head'));
  assert.equal(await p.evaluate(() => document.body.textContent.includes('Winter edition')),false);
  assert.deepEqual(p.errors,[]);
});
