// Offline Home walkthrough. Set BOB_COACH_CAPTURE=1 for a synthetic example.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

function preload({ settings, ease }) {
  const events = {}, options = [
    { key:'pace', was:'smart', to:'saver' },
    { key:'voice', was:'natural', to:'windows' },
    { key:'conversation', was:'natural', to:'quick' },
    { key:'listening', was:'live', to:'thrifty' },
  ];
  let offer = 0, applied = [], undo, session = 0.05;
  window.changes = [];
  window.meter = (usd) => {
    session = usd;
    for (const fn of events['home:event'] || []) fn({ page:'coach', data:{} });
  };
  const view = () => ({
    id: 'review-' + (++offer), options: options.filter((o) => !applied.includes(o.key)),
    undo,
    days: [0.45,0.85,0.36,0.77,0.63,0.14,0.08].map((usd) => ({usd})),
    today:0.08, month:14.32, session, limit:2, after:1.5, easy:false,
    categories:{
      today:[{kind:'listen',usd:0.08}],
      week:[{kind:'think',usd:1.8},{kind:'speak',usd:0.7},{kind:'call',usd:0.46},{kind:'listen',usd:0.32}],
      month:[{kind:'picture',usd:6.5},{kind:'think',usd:4.5},{kind:'speak',usd:1.32}],
    },
  });
  window.bobApi = {
    ease, send(){}, on: (key,fn) => (events[key] ||= []).push(fn),
    async invoke(channel, req) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') throw Error(channel);
      const key = req.page + '.' + req.name;
      if (key === 'home.start') return {
        page:'coach', pages:['start','crew','history','coach','review','rules','skills','spaces','tutorials',
          'dinner','paper','finish','camera','paperwork','translation','guard','evidence','widgets','memory',
          'study','lab','sidekick','play','news','settings'], state:{state:'ready'},
      };
      if (key === 'home.there') { window.ready = true; return 'coach'; }
      if (key === 'coach.apply' || key === 'coach.undo') {
        window.changes.push({ name:req.name, data:structuredClone(req.data) });
        applied = req.name === 'apply' ? req.data.keys : [];
        undo = applied.length ? 'undo-' + window.changes.length : undefined;
      }
      if (req.page === 'coach') {
        if (!['view','apply','undo'].includes(req.name)) throw Error(key);
        return {ok:true,value:structuredClone(view())};
      }
      return {ok:true,value:key === 'start.due' ? 0 : undefined};
    },
  };
}

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
for (const [width,height,look] of [[1240,1130,'dark'],[460,740,'light']]) {
  test('Cost coach at '+width+'px · periods, focus, choice dependencies and undo',async (t) => {
    const page = await browser.page(t);
    const settings = {...DEFAULTS,look,accent:'#FFB020',hasKey:true,onboarded:true,motion:'less'};
    await page.open('home',width,height,preload,{settings,ease:easeOf(settings,{},{zoomed:true})});
    await page.waitFor(() => document.querySelectorAll('.coach-choice input').length === 4);
    // Home warms the learning pages in the background. Their .coach callouts
    // must never reflow the entire cost page into one horizontal row.
    await page.evaluate(async () => { await import('./home/learn.js'); });
    const layout = async () => {
      const issues = await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const parts = 'body,#strip,#page,.cost-coach,.coach-summary,.coach-bar,.coach-choice,.coach-choice span,.coach-actions,.coach-top,.cost-coach .seg';
        return [...document.querySelectorAll(parts)].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth+2)
          .map((e) => [e.className || e.id || e.textContent.slice(0,40),e.scrollWidth,e.clientWidth]);
      });
      assert.deepEqual(issues,[]);
      assert.deepEqual(page.errors,[]);
    };
    const state = () => page.evaluate(() => ({
      amount:document.querySelector('.coach-amount').textContent,
      period:document.querySelector('.cost-coach [role=radio][aria-checked=true]').textContent,
      rows:[...document.querySelectorAll('.coach-bar')].map((e) => [e.firstChild.textContent,e.lastChild.textContent]),
    }));
    const click = (selector) => page.evaluate((s) => {
      const item = document.querySelector(s);
      item.focus({preventScroll:true});
      item.click();
    },selector);
    const apply = '.coach-actions .main', undo = '.coach-actions .quiet';
    const disabled = () => page.evaluate((s) => document.querySelector(s).disabled,apply);
    await layout();
    assert.equal(await disabled(),true);
    assert.equal(await page.evaluate((s) => document.querySelector(s).hidden,undo),true);
    assert.deepEqual(await state(),{
      amount:'$3.28',period:'7 days',
      rows:[['Model & screen','$1.80'],['Spoken replies','$0.70'],['Natural conversation','$0.46'],['Transcription','$0.32']],
    });
    await page.evaluate(() => document.querySelector('.cost-coach [role=radio][aria-checked=true]').focus());
    await page.keyboard.press('ArrowUp');
    assert.deepEqual(await state(),{amount:'$0.080',period:'Today',rows:[['Transcription','$0.080']]});
    await page.keyboard.press('ArrowUp');
    const month = await state();
    assert.equal(month.period,'This month');
    assert.equal(month.amount,'$14.32');
    assert.deepEqual(month.rows.at(-1),['Other usage','$2.00']);
    await page.keyboard.press('ArrowUp');
    assert.equal((await state()).period,'7 days');

    await click('[data-cost=voice]');
    assert.equal(await disabled(),true);
    assert.match(await page.evaluate(() => document.querySelector('.coach-actions p').textContent),/Quick conversation/);
    await click(apply);
    assert.deepEqual(await page.evaluate(() => window.changes),[]);
    await click('[data-cost=conversation]');
    assert.equal(await disabled(),false);
    await page.evaluate(() => window.meter(0.07));
    await page.waitFor(() => document.querySelector('.coach-facts').textContent.includes('$0.070'));
    assert.equal(await page.evaluate(() => document.activeElement.dataset.cost),'conversation');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.cost-coach input:checked')].map((e) => e.dataset.cost)),['voice','conversation']);
    await layout();
    if (width === 1240 && process.env.BOB_COACH_CAPTURE) {
      const dir = path.join(__dirname,'..','test-output');
      fs.mkdirSync(dir,{recursive:true});
      fs.writeFileSync(path.join(dir,'50-cost-coach.png'),await page.screenshot());
    }

    await click(apply);
    await page.waitFor(() => document.querySelector('.coach-message').textContent.includes('applied'));
    assert.deepEqual(await page.evaluate(() => window.changes),[{name:'apply',data:{id:'review-2',keys:['voice','conversation']}}]);
    assert.ok(await page.evaluate(() => document.activeElement.matches('.coach-message[role=status]')));
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.cost-coach input')].map((e) => e.dataset.cost)),['pace','listening']);
    assert.equal(await page.evaluate((s) => document.querySelector(s).hidden,undo),false);
    await layout();
    // A new spending estimate replaces the offer, but the undo token belongs
    // to the change itself and must still restore that same change.
    await page.evaluate(() => window.meter(0.08));
    await page.waitFor(() => document.querySelector('.coach-facts').textContent.includes('$0.080'));
    await click(undo);
    await page.waitFor(() => document.querySelector('.coach-message').textContent.includes('restored'));
    assert.deepEqual(await page.evaluate(() => window.changes.slice(1)),[{name:'undo',data:'undo-1'}]);
    assert.ok(await page.evaluate(() => document.activeElement.matches('.coach-message[role=status]')));
    assert.equal(await page.evaluate(() => document.querySelectorAll('.cost-coach input:not(:checked)').length),4);
    assert.equal(await disabled(),true);
    assert.equal(await page.evaluate((s) => document.querySelector(s).hidden,undo),true);
    assert.deepEqual(page.errors,[]);
  });
}
