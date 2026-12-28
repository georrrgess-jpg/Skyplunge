'use strict';
// Real renderer modules with an offline Home bridge. (The lessons are in Discover now: lab-teach.test.js.)
// No app capture, network, live profile or operating-system input.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());

function fake({ settings, ease, page }) {
  const pages = ['start','study','guides','sheets','quick','play','settings','privacy','news'];
  const heard = {};
  window.tell = (event, data) => (heard[event] || []).forEach((fn) => fn(data));
  window.actions = [];
  window.bobApi = {
    ease, on: (e,fn) => (heard[e] ||= []).push(fn),
    send(e) { if (e === 'signs:ready' || e === 'overlay:ready') window.ready = true; },
    async invoke(channel, args) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') throw Error(channel);
      const { name, data, page: which } = args, key = which + '.' + name;
      if (key === 'home.start') return { page, pages, state:{state:'ready'}, now:null };
      if (key === 'home.there') window.ready = true;
      actions.push([key,data]);
      const values = {
        'home.there':null,'news.view':{},'quick.arrive':null,'quick.guiding':null,'start.due':0,
        'start.view':{ pages, state:'ready', hints:[], needs:[], events:[], tasks:[], ideas:[], jobs:[],
          spent:{session:0,month:0},week:Array.from({ length:7 },(_,i) => ({ day:`2026-01-0${i + 1}`,jobs:0,usd:0 })) },
      };
      if (!Object.hasOwn(values,key)) throw Error(key);
      return {ok:true,value:values[key]};
    },
  };
}
async function surface(t, file, width, height, look='dark', page='start', motion='less') {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look, accent:'#67bfff', hasKey:true, onboarded:true, browsers:['chrome'], shortcut:'Control+Shift+Space', motion };
  await p.open(file,width,height,fake,{ settings, ease:easeOf(settings,{}, { zoomed:file === 'home' }),page });
  assert.equal(await p.evaluate(() => navigator.onLine),false);
  t.after(() => assert.deepEqual(p.errors,[]));
  return p;
}
async function capture(p,name) {
  if (!process.env.BOB_VISUAL_CAPTURE) return;
  fs.mkdirSync('test-output/61-preview',{recursive:true});
  await p.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))));
  fs.writeFileSync('test-output/61-preview/'+name+'.png',await p.screenshot());
}
test('Live guide points to a page in the list, escalates and dismisses without activating it',async (t) => {
  const p = await surface(t,'home',1100,740);
  await p.keyboard.press('F1');
  await p.waitFor(() => document.querySelector('.way-card'));
  await p.evaluate(() => tell('home:event',{page:'home',data:{here:'start',orient:{tip:'locate',page:'study'}}}));
  await p.evaluate(() => tell('home:event',{page:'home',data:{here:'start',orient:{tip:'focus'}}}));
  await p.waitFor(() => document.querySelector('.way-focus'));
  assert.equal(await p.evaluate(() => !!document.querySelector('.way-card strong')?.textContent.includes('Study')),true);
  assert.equal(await p.evaluate(() => actions.some(([k]) => k.startsWith('study.'))),false);
  await capture(p,'guide');
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.querySelector('.way-card'));
  await p.evaluate(() => tell('home:event',{page:'home',data:{orient:{style:'Working'}}}));
  await p.waitFor(() => document.querySelector('.style-nav [aria-pressed=true]')?.textContent === 'Working');
  await capture(p,'working');
});
test('A visible phrase gets a non-interactive spotlight without mirroring text to the renderer',async (t) => {
  const p = await surface(t,'onscreen',840,420);
  await p.evaluate(() => {
    document.body.style.background = '#f8f8f7';
    const article = document.createElement('div');
    article.style.cssText = 'position:absolute;left:82px;top:121px;max-width:680px;font:21px/1.8 Georgia;color:#202638';
    article.innerHTML = '<b style="font-size:32px">The Sun</b><br>A stream of charged particles called the <span>solar wind</span> flows outward from the Sun. It carries a magnetic field into the space between planets.';
    document.body.append(article);
    const r = article.querySelector('span').getBoundingClientRect();
    tell('signs:reading',{boxes:[{x:r.x,y:r.y,w:r.width,h:r.height}],mode:'focus',ink:'gold',index:0,count:1});
  });
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.reading-light')).pointerEvents),'none');
  assert.equal(await p.evaluate(() => document.querySelector('.reading-light').textContent.includes('solar wind')),false);
  await capture(p,'spotlight');
  await p.evaluate(() => tell('signs:clear','reading'));
  assert.equal(await p.evaluate(() => document.querySelector('.reading-light')),null);
});
test('Aurora traces the full perimeter once, and stopping cancels immediately',async (t) => {
  const p = await surface(t,'overlay',960,600,'dark','start','auto');
  await p.context().newCDPSession().send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  const result = await p.evaluate(() => {
    tell('settings',{look:'dark',accent:'#63b1ff',styleKit:{frame:'aurora'}});
    tell('state',{state:'acting'});
    tell('working', true);
    const comet = document.querySelector('.frame-comet');
    const trace = getComputedStyle(comet).offsetPath;
    const passes = comet.getAnimations()[0]?.effect.getTiming().iterations;
    tell('working', false);
    return {trace,passes,remaining:comet.getAnimations().length};
  });
  assert.match(result.trace,/^path/);
  assert.equal(result.passes,1);
  assert.equal(result.remaining,0);
});
test('Frame conveys activity and bounded progress, yields, hides and respects reduced motion',async (t) => {
  const p = await surface(t,'overlay',840,420);
  await p.evaluate(() => {
    document.body.style.background = '#191c29';
    tell('settings',{look:'dark',accent:'#63b1ff',styleKit:{frame:'aurora'}});
    tell('state',{state:'acting'});
    tell('working',true);
    tell('doing',{name:'read',at:2,of:4});
  });
  await p.waitFor(() => document.querySelector('#glow.on[data-phase=read]') && getComputedStyle(document.querySelector('#glow')).opacity === '1');
  assert.match(await p.evaluate(() => document.querySelector('.frame-action').textContent),/Reading.*2 \/ 4/);
  assert.equal(await p.evaluate(() => document.querySelector('.frame-comet').getAnimations().length),0);
  await capture(p,'frame');
  await p.evaluate(() => tell('state',{state:'yielding'}));
  assert.equal(await p.evaluate(() => document.querySelector('#glow').dataset.phase),'waiting');
  await p.evaluate(() => tell('working',false));
  assert.equal(await p.evaluate(() => !!document.querySelector('#glow.on')),false);
});
