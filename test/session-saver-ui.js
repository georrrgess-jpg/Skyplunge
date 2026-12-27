'use strict';
// Synthetic local receipts in Home, with an intentionally late meter response.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { look: inspect, nameless, settle, faint } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { costPeriods } = require('../src/main/cost-periods');

const at = new Date(2026, 2, 9, 14);
const periods = costPeriods({
  days: { '2026-02-02':1.25, '2026-03-01':2.1, '2026-03-03':0.7, '2026-03-05':0.1, '2026-03-06':1.35, '2026-03-08':0.04, '2026-03-09':0.81 },
  kinds: {
    '2026-02-02':{ think:1.25 }, '2026-03-01':{ think:2.1 }, '2026-03-03':{ think:0.7 },
    '2026-03-05':{ call:0.1 }, '2026-03-06':{ think:0.85, search:0.50 }, '2026-03-08':{ speak:0.04 },
    '2026-03-09':{ speak:0.75, listen:0.06 },
  },
}, at);
function preload({ settings, ease, periods }) {
  const events = {}, options = [
    { key:'pace', kind:'think', was:'careful', to:'saver' }, { key:'voice', kind:'speak', was:'natural', to:'windows' },
    { key:'conversation', kind:'call', was:'natural', to:'quick' }, { key:'listening', kind:'listen', was:'live', to:'thrifty' },
  ].map((o) => ({ ...o, usd:periods.categories.week.find((r) => r.kind === o.kind)?.usd || 0 }));
  window.changes = [];
  window.reads = 0;
  const minute = [], install = window.setInterval;
  window.setInterval = (fn, ms, ...args) => {
    if (ms === 60000) minute.push(fn);
    return install(fn, ms, ...args);
  };
  window.idleHour = () => { for (let n = 0; n < 60; n++) for (const fn of minute) fn(); return minute.length; };
  const state = { ...periods, options, id:'offer', sessionSaver:false, awake:false, session:0.12, limit:2, after:5 };
  window.meter = (patch) => {
    Object.assign(state, patch);
    for (const fn of events['home:event'] || []) fn({ page:'coach', data:{} });
  };
  window.bobApi = {
    ease, send(){}, on:(event,fn) => (events[event] ||= []).push(fn),
    async invoke(channel, req) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') throw Error(channel);
      const key = req.page + '.' + req.name;
      if (key === 'home.start') return { page:'coach', pages:['start','coach','settings','history'], state:{ state:'off' } };
      if (key === 'home.there') { window.ready = true; return 'coach'; }
      if (key === 'coach.view') {
        window.reads++;
        if (window.unavailable) return { ok:false, error:'sensitive path and details' };
      }
      if (key === 'coach.session') {
        window.changes.push(structuredClone(req.data));
        if (window.fail) return { ok:false, error:'sensitive path and details' };
        if (state.id !== req.data.id) return { ok:false, error:'Check Session Saver again before changing it.' };
        state.sessionSaver = req.data.on;
        state.id += '+';
      }
      if (req.page === 'coach') {
        const value = structuredClone(state);
        if (key === 'coach.view' && window.hold) {
          window.hold = false;
          await new Promise((done) => { window.release = done; });
        }
        return {ok:true,value};
      }
      return {ok:true,value:key === 'start.due' ? 0 : undefined};
    },
  };
}

let browser, reader;
test.before(async () => { browser = launch(); reader = await browser.page(); });
test.after(() => browser.close());

for (const [width, height, look] of [[1240,1040,'dark'],[460,740,'light']]) {
  test('Session Saver, receipt drill-down and safe refresh at ' + width + 'px', async (t) => {
    const page = await browser.page(t);
    const settings = { ...DEFAULTS, look, motion:'less', onboarded:true, hasKey:true };
    await page.open('home',width,height,preload,{settings,ease:easeOf(settings,{},{zoomed:true}),periods});
    await page.waitFor(() => document.querySelectorAll('.coach-day').length === 7);
    const text = (selector) => page.evaluate((s) => document.querySelector(s).textContent,selector);
    const press = async (selector) => {
      await page.evaluate((s) => document.querySelector(s).focus({ preventScroll:true }), selector);
      await page.keyboard.press('Enter');
    };
    const readable = async () => {
      await settle(page);
      const seen = await page.evaluate(inspect);
      assert.deepEqual((await nameless(page)).bad, []);
      assert.deepEqual(seen.small, []);
      assert.deepEqual(seen.cut, []);
      assert.deepEqual(await faint(page,reader,seen.words), []);
    };
    const fit = async () => {
      const problems = await page.evaluate(async () => {
        await document.fonts.ready;
        const all = document.querySelectorAll('body,#page,.cost-coach,.coach-summary,.coach-saver,.coach-saver .btn,.coach-days,.coach-day,.coach-actions,.coach-scale,.coach-top,.coach-bar,.coach-list');
        return [...all].filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2).map((el) => [el.className,el.scrollWidth,el.clientWidth]);
      });
      assert.deepEqual(problems, []);
      assert.deepEqual(page.errors, []);
    };
    const action = '.coach-saver button', friday = '[data-day="2026-03-06"]';
    assert.equal(await text(action),'Use next session');
    assert.equal(await text('.coach-amount'),'$3.00');
    assert.match(await text('.coach-comparison'),/\$0.90 more.*Spoken replies rose by \$0.79/);
    assert.match(await text('.coach-facts'),/Last session/);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.coach-day')].filter((b) =>
      b.clientWidth < 24 || b.clientHeight < 24 || !b.getAttribute('aria-label').includes('$')).map((b) => b.dataset.day)), []);
    await fit();
    await readable();
    assert.equal(await text('.coach-guide button'),'Review model pace');
    assert.match(await text('#coach-pace-detail'),/Model & screen.*\$1.55 in the last 7 days/);
    await press('.coach-guide button');
    assert.deepEqual(await page.evaluate(() => [document.activeElement.dataset.cost, document.activeElement.checked, window.changes.length]),
      ['pace', false, 0], 'a recommendation moves focus without selecting or saving a choice');
    await press(friday);
    assert.equal(await text('.coach-amount'),'$1.35');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-pressed')), 'true');
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.coach-bar')].map((b) => [b.firstChild.textContent,b.lastChild.textContent])),
      [['Model & screen','$0.85'],['Web search','$0.50']]);
    await page.evaluate(() => window.meter({ session:0.13 }));
    await page.waitFor(() => document.querySelector('.coach-facts').textContent.includes('$0.13'));
    assert.equal(await page.evaluate(() => document.activeElement.dataset.day),'2026-03-06');
    await fit();
    await press('[data-day="2026-03-04"]');
    assert.equal(await text('.coach-amount'),'$0.00');
    assert.match(await text('.coach-tip'),/No charges recorded/);
    assert.equal(await page.evaluate(() => document.querySelector('.coach-guide button').hidden),true);
    await press('.coach-scale button');
    assert.equal(await text('.coach-amount'),'$3.00');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.day),'2026-03-04');
    await press('.cost-coach [role=radio]:first-child');
    assert.equal(await text('.coach-amount'),'$0.81');
    assert.match(await text('.coach-comparison'),/\$0.77 more than yesterday/);
    assert.equal(await text('.coach-guide button'),'Review spoken replies');
    assert.equal(await page.evaluate(() => document.querySelector('.coach-history').hidden), true);
    await press('.cost-coach [role=radio]:last-child');
    assert.equal(await text('.coach-amount'),'$5.10');
    assert.match(await text('.coach-comparison'),/Feb 1.*Feb 9/);

    await page.evaluate(() => {
      document.querySelector('[data-cost=pace]').click();
      window.hold = true;
      window.meter({ session:0.14 });
    });
    await page.waitFor(() => window.release !== undefined);
    await press(action);
    await page.waitFor(() => document.querySelector('.coach-badge').textContent === 'On for next session');
    await page.evaluate(() => window.release());
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done())));
    assert.deepEqual(await page.evaluate(() => window.changes), [{ id:'offer', on:true }]);
    assert.ok(await page.evaluate(() => document.activeElement.matches('.coach-saver button')));
    assert.equal(await text(action),'End Session Saver');
    assert.equal(await page.evaluate(() => document.querySelector('[data-cost=pace]').checked),true);
    await page.evaluate(() => window.meter({ awake:true, left:1.86 }));
    await page.waitFor(() => document.querySelector('.coach-badge').textContent === 'On until rest');
    assert.match(await text('.coach-facts'),/\$1.86 left/);
    await fit();
    await readable();
    await press(action);
    await page.waitFor(() => document.querySelector('.coach-badge').textContent === 'Off');
    assert.equal(await text(action),'Use Session Saver');
    assert.deepEqual(await page.evaluate(() => window.changes.at(-1)), { id:'offer+', on:false });
    await page.evaluate(() => window.meter({ awaitingApproval:true }));
    await page.waitFor(() => document.querySelector('.coach-saver button').disabled);
    assert.ok(await page.evaluate(() => document.querySelector('.coach-pending').checkVisibility()));
    assert.match(await text('.coach-pending'),/permission question/);
    await page.evaluate(() => window.meter({ awaitingApproval:false }));
    await page.waitFor(() => !document.querySelector('.coach-saver button').disabled);
    assert.equal(await page.evaluate(() => document.querySelector('.coach-pending').checkVisibility()),false);
    await page.evaluate(() => { window.fail = true; });
    await press(action);
    await page.waitFor(() => document.querySelector('.coach-feedback').textContent.includes('couldn’t switch'));
    assert.equal(await page.evaluate(() => document.body.textContent.includes('sensitive path')),false);
    assert.equal(await text('.coach-badge'),'Off');
    await page.evaluate(() => {
      window.unavailable = true;
      window.meter({ session:0.15, fullToday:true });
    });
    await page.waitFor(() => !document.querySelector('.coach-stale').hidden);
    assert.equal(await page.evaluate(() => document.body.textContent.includes('sensitive path')),false);
    await page.evaluate(() => { window.unavailable = false; });
    await press('.coach-stale button');
    await page.waitFor(() => document.querySelector('.coach-stale').hidden);
    assert.match(await text('.coach-facts'),/\$0.15.*Daily Saver is paused/);
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-checked')), 'true');
    const idle = await page.evaluate(() => { const start = window.reads, timers = window.idleHour(); return { timers, reads:window.reads - start }; });
    assert.ok(idle.timers > 0);
    assert.equal(idle.reads, 0, 'an idle hour needs no spending requests');
    await fit();
  });
}

test('a local cost report opens the requested day and clears when the user chooses a different period', async (t) => {
  const page = await browser.page(t);
  const settings = { ...DEFAULTS, look:'dark', motion:'less', textSize:200, onboarded:true, hasKey:false };
  const report = { text:'Yesterday · estimated $0.040.', span:'yesterday' };
  await page.open('home',560,740,preload,{settings,ease:easeOf(settings,{},{zoomed:true}),periods:{ ...periods, report }});
  await page.waitFor(() => document.querySelector('.coach-report')?.textContent.includes('Yesterday'));
  assert.equal(await page.evaluate(() => document.querySelector('.coach-amount').textContent),'$0.040');
  assert.equal(await page.evaluate(() => document.querySelector('.coach-day[aria-pressed="true"]').dataset.day),'2026-03-08');
  await page.evaluate(() => document.querySelector('.coach-day').click());
  assert.equal(await page.evaluate(() => document.querySelector('.coach-report').textContent),'');
  await settle(page);
  const visible = await page.evaluate(inspect);
  assert.deepEqual(visible.cut, []);
  assert.deepEqual(visible.small, []);
  assert.ok(visible.wide <= 1);
  assert.deepEqual(page.errors, []);
});
