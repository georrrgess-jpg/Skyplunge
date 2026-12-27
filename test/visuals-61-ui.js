'use strict';
// Real renderer modules and local lesson states with an offline Home bridge.
// No app capture, network, live profile or operating-system input.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { topics, start } = require('../src/main/lessons/lesson');
let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());

function fake({ settings, ease, topics, samples, page }) {
  const pages = ['start','lessons','study','guides','sheets','quick','play','settings','privacy','news'];
  const heard = {};
  window.tell = (event, data) => (heard[event] || []).forEach((fn) => fn(data));
  window.actions = [];
  let id;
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
      if (key === 'lessons.select') id = data.id;
      const lesson = key === 'lessons.select' ? samples[id].first : key === 'lessons.act' ? samples[id][data.action] : null;
      const values = {
        'home.there':null,'news.view':{},'quick.arrive':null,'quick.guiding':null,'start.due':0,
        'lessons.leave':null,'start.view':{ pages, state:'ready', hints:[], needs:[], events:[], tasks:[], ideas:[], jobs:[],
          spent:{session:0,month:0},week:[] },
      };
      if (key.startsWith('lessons.') && name !== 'leave') return {ok:true,value:{topics,lesson,session:5,decks:[]}};
      if (!Object.hasOwn(values,key)) throw Error(key);
      return {ok:true,value:values[key]};
    },
  };
}
async function surface(t, file, width, height, look='dark', page='lessons', motion='less') {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look, accent:'#67bfff', hasKey:true, onboarded:true, browsers:['chrome'], shortcut:'Control+Shift+Space', motion };
  const samples = Object.fromEntries(topics.map(({id}) => {
    const lesson = start(id);
    const states = { first:lesson.view() };
    for (const act of ['next','help','example','quiz','hint','reveal']) states[act] = lesson.act(act);
    return [id,states];
  }));
  await p.open(file,width,height,fake,{ settings, ease:easeOf(settings,{}, { zoomed:file === 'home' }),topics,samples,page });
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
const click = (p,sel) => p.evaluate((s) => document.querySelector(s).click(),sel);
const fits = async (p) => assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#page,.lesson-board,.ls-stage,.way-card')]
  .filter((el) => el.scrollWidth > el.clientWidth+2).map((el) => [el.className,el.scrollWidth,el.clientWidth])),[]);

for (const [width,height,look] of [[1150,780,'dark'],[480,670,'light'],[300,425,'dark']]) {
  test('Lesson, worked example and recall fit at '+width,async (t) => {
    const p = await surface(t,'home',width,height,look);
    await p.waitFor(() => document.querySelectorAll('[data-lesson]').length >= 5);
    await fits(p);
    if (width > 500) await capture(p,'lessons');
    await click(p,'[data-lesson=photosynthesis]');
    await p.waitFor(() => document.querySelector('.lesson-board svg'));
    await fits(p);
    await click(p,'[data-act=next]');
    await p.waitFor(() => !document.querySelector('[data-act=previous]').disabled);
    await click(p,'[data-act=help]');
    await p.waitFor(() => document.querySelector('.ls-help'));
    await fits(p);
    if (width > 300) await capture(p,'leaf-'+width);
    await click(p,'[data-act=example]');
    await p.waitFor(() => document.querySelector('.lesson-board').innerText.toLowerCase().includes('worked example'));
    await click(p,'[data-act=quiz]');
    await p.waitFor(() => document.querySelector('[data-act=answer-0]'));
    await click(p,'[data-act=hint]');
    await p.waitFor(() => document.querySelector('.ls-question .ls-help'));
    await click(p,'[data-act=reveal]');
    await p.waitFor(() => document.querySelector('.lesson-feedback'));
    await fits(p);
    if (width > 500) await capture(p,'quiz');
  });
}
test('Live guide points to the lesson tab, escalates and dismisses without activating it',async (t) => {
  const p = await surface(t,'home',1100,740);
  await p.keyboard.press('F1');
  await p.waitFor(() => document.querySelector('.way-card'));
  await p.evaluate(() => tell('home:event',{page:'home',data:{here:'lessons',orient:{tip:'locate',page:'lessons'}}}));
  await p.evaluate(() => tell('home:event',{page:'home',data:{here:'lessons',orient:{tip:'focus'}}}));
  await p.waitFor(() => document.querySelector('.way-focus'));
  assert.equal(await p.evaluate(() => !!document.querySelector('.way-card strong')?.textContent.includes('Visual lessons')),true);
  assert.equal(await p.evaluate(() => actions.some(([k]) => k === 'lessons.select')),false);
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
  const p = await surface(t,'overlay',960,600,'dark','lessons','auto');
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
