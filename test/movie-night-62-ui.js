'use strict';
// Local Home and its real styles, a simulated page boundary, no network.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { SERVICES } = require('../src/main/movies/discover-services');
const { question } = require('../src/main/movies/night');

function init({settings,ease,group,deck,questions}) {
  const listeners = {};
  let revision = 0, state = group, turn = 0;
  window.bobApi = {
    on:(name,fn) => (listeners[name] ||= []).push(fn),send(){},ease,
    async invoke(name,req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      const key = req.page+'.'+req.name;
      if (key === 'start.due') return {ok:true,value:0};
      if (key === 'home.start') return {page:'movies',pages:['start','movies','settings'],state:{state:'ready'}};
      if (key === 'home.there') window.ready = true;
      if (req.name === 'enter') return {ok:true,value:'key'};
      if (key === 'movies.act') {
        const {act,i,value} = req.data.data;
        if (act === 'group') state = {stage:'consent',profile:value,enabled:true};
        if (act === 'consent' || act === 'answer') state = turn < 3 ? {stage:'survey',question:questions[turn++]} : deck;
        if (act === 'select') { state.flipped = i; state.selected = i; }
        if (act === 'swap') state.cards[i].title = 'Bright Skies';
        revision++;
      }
      return {ok:true,value:structuredClone({...state,revision})};
    },
  };
}
let browser;
test.before(() => { browser=launch(); });
test.after(() => browser.close());
for (const [width,look] of [[1160,'dark'],[490,'light']]) test('Movie Night fits the '+look+' Home window at '+width,async (t) => {
  const p = await browser.page(t);
  const settings = {...DEFAULTS,look,motion:look === 'dark' ? 'auto' : 'less',hasKey:true,onboarded:true,browsers:['chrome'],shortcut:'Control+Shift+Space'};
  const profile = {people:[{name:'Viewer',age:18}],services:['Netflix'],country:'US',seen:[]};
  const group = {stage:'group',services:SERVICES,countries:[['US','United States']],profile};
  const cards = ['Alpine Lanterns','Blue Water','Orbit City'].map((title,i) => ({
    title,year:2023-i,kind:i===1 ? 'series' : 'movie',minutes:i===1 ? 40 : 94,rating:'PG',verified:i !== 2,
    service:'Netflix',hosts:['justwatch.com'],reasons:['The gentle humor suits your mood.','This has a brisk pace.'],
  }));
  const deck = {stage:'cards',selected:0,cards,people:['Viewer','Guest'],country:'US',setups:[{name:'Sofa',id:'sofa'}]};
  const questions = [0,1,2].map((turn) => question(profile.people,turn));
  await p.open('home',width,824,init,{group,deck,questions,settings,ease:easeOf(settings,{},{zoomed:true})});
  const click = (text) => p.evaluate((label) => [...document.querySelectorAll('.movies-page button')].find((b) => b.innerText.trim() === label).click(),text);
  const inspect = async (stage) => {
    assert.deepEqual(p.errors,[]);
    assert.deepEqual(await p.evaluate(() => {
      const page = document.querySelector('.movies-page');
      const unnamed = [...page.querySelectorAll('button,input,textarea,select')].filter((el) => !el.innerText && !el.getAttribute('aria-label') && !el.closest('label'));
      return [page.scrollWidth > page.clientWidth+1,unnamed.map((el) => el.outerHTML.slice(0,60))];
    }),[false,[]]);
    if (process.env.BOB_MOVIE_CAPTURE) {
      await p.evaluate(async () => {
        const tx = document.querySelector('.movies-page').getAnimations({subtree:true});
        await Promise.allSettled(tx.filter((a) => Number.isFinite(a.effect.getTiming().iterations)).map((a) => a.finished));
      });
      fs.writeFileSync(path.join(process.env.BOB_MOVIE_CAPTURE,'movie-'+look+'-'+stage+'.png'),await p.screenshot());
    }
  };
  await p.waitFor(() => document.querySelector('.mn-group'));
  const motion = await p.evaluate(() => [
    matchMedia('(prefers-reduced-motion: no-preference)').matches,
    ...['.mn-west','.mn-bulb','.mn-screen h1'].map((s) => getComputedStyle(document.querySelector(s)).animationName),
  ]);
  assert.deepEqual(motion.slice(1), motion[0] && settings.motion !== 'less' ? ['mn-sweep','mn-light','mn-title'] : ['none','none','none']);
  await inspect('group');
  for (const name of ['Continue','Just tonight','Funny','Movie','2 hours']) {
    await p.waitFor(() => !document.querySelector('.movies-page [aria-busy=true]'));
    await click(name);
  }
  await p.waitFor(() => document.querySelectorAll('.mn-pick').length === 3);
  await inspect('deck');
  assert.equal(await p.evaluate(() => document.querySelectorAll('.mn-stub .flow').length),2);
  await p.evaluate(() => document.querySelector('.mn-turner').focus());
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.querySelector('.mn-turned .mn-reverse[aria-hidden=false]'));
  await inspect('flipped');
  await click('Seen it');
  await p.waitFor(() => document.querySelector('.mn-front strong')?.textContent === 'Bright Skies');
  assert.deepEqual(p.errors,[]);
});
