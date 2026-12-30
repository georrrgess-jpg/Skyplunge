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

function fake({ settings, ease, page, lab }) {
  const pages = ['start','study','lab','guides','sheets','quick','play','settings','privacy','news'];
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
      if (key === 'lab.view') return {ok:true,value:{topics:lab,made:[],making:null,hasKey:true,undo:false,show:null}};
      if (key === 'lab.topic') return (window.slow ? new Promise((go) => { window.go = go; }) : Promise.resolve()).then(() => ({ok:true,value:lab.find((x) => x.id === data)}));
      if (which === 'lab') return {ok:true,value:null};
      if (!Object.hasOwn(values,key)) throw Error(key);
      return {ok:true,value:values[key]};
    },
  };
}
async function surface(t, file, width, height, look='dark', page='start', motion='less', lab=[]) {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look, accent:'#67bfff', hasKey:true, onboarded:true, browsers:['chrome'], shortcut:'Control+Shift+Space', motion };
  await p.open(file,width,height,fake,{ settings, ease:easeOf(settings,{}, { zoomed:file === 'home' }),page,lab });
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

/** Discover with a few of the real pictures, and an ear for what sounds. */
async function discover(t, ids) {
  const lab = require('../src/main/lab').topics().filter((x) => ids.includes(x.id)).map((x) => ({ ...x, done:0, tries:x.tries || [] }));
  const p = await surface(t,'home',1100,740,'dark','lab','auto',lab);
  await p.context().newCDPSession().send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await p.evaluate(() => {
    const Real = window.AudioContext;
    window.sounds = [];
    window.AudioContext = class extends Real {
      constructor() { super(); this.on = 0; sounds.push(this); }
      createOscillator() { const o = super.createOscillator(), stop = o.stop.bind(o); this.on++; o.stop = (at) => { this.on--; stop(at); }; return o; }
    };
  });
  return p;
}
const look = (p, id) => p.evaluate(async (id) => {
  document.dispatchEvent(new CustomEvent('go',{detail:{name:'lab',part:{open:id}}}));
  const { mount } = await import('./home/lab.js');
  for (let i = 0; i < 100 && mount.now?.()?.topic.id !== id; i++) await new Promise((r) => setTimeout(r,30));
  await new Promise((r) => setTimeout(r,400));
  return mount.now?.()?.topic.id;
}, id);
const elsewhere = (p) => p.evaluate(async () => {
  document.dispatchEvent(new CustomEvent('go',{detail:{name:'start'}}));
  for (let i = 0; i < 100 && document.body.dataset.page !== 'start'; i++) await new Promise((r) => setTimeout(r,30));
  await new Promise((r) => setTimeout(r,400));
});
test('A picture of Discover that was made larger and sounds leaves nothing behind on the next page',async (t) => {
  const p = await discover(t,['chords']);
  assert.equal(await look(p,'chords'),'chords');
  assert.deepEqual(await p.evaluate(() => {
    const press = (name) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || b.textContent) === name).click();
    press('Listen');
    press('Larger');
    return [document.querySelectorAll('.lab-over').length,sounds.length];
  }),[1,1]);
  await elsewhere(p);
  assert.deepEqual(await p.evaluate(async () => [document.querySelectorAll('.lab-over, .lab').length,sounds[0].state,(await import('./home/lab.js')).mount.now()]),[0,'closed',null]);
  const [stage, key] = await p.evaluate(async () => { // and Escape is nobody's any more
    const e = new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}), before = actions.length;
    document.body.dispatchEvent(e);
    await new Promise((r) => setTimeout(r,400));
    return [actions.slice(before).filter(([k]) => k.startsWith('lab.')).length,e.defaultPrevented];
  });
  assert.deepEqual([stage,key],[0,false]);
});
test('Fewer notes in a chord sound as fewer, and nothing of the others hums on',async (t) => {
  const p = await discover(t,['chords']);
  await look(p,'chords');
  const { counts, wanted } = await p.evaluate(async () => {
    const now = (await import('./home/lab.js')).mount.now(), { voice } = await import('./lab/topics/chords.js');
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Listen').click();
    const counts = [], wanted = [];
    for (const x of now.topic.vars) for (const v of [x.max ?? 1,x.min ?? 0]) now.set(x.id,v), counts.push(sounds[0].on), wanted.push(Math.min(16,voice(now.m).length));
    return { counts, wanted };
  });
  assert.deepEqual(counts,wanted);
  assert.ok(new Set(wanted).size > 1,'the number of tones does change');
});
test('A picture without a time of its own is drawn when something changes, not sixty times a second',async (t) => {
  const p = await discover(t,['slope']);
  await look(p,'slope');
  const drawn = await p.evaluate(async () => {
    const now = (await import('./home/lab.js')).mount.now(), { stage } = now, real = stage.name;
    let n = 0;
    stage.name = function (...a) { n++; return real.apply(this,a); };
    await new Promise((r) => setTimeout(r,2500)); // it has come to rest
    n = 0;
    await new Promise((r) => setTimeout(r,500));
    const still = n;
    now.set(now.topic.vars[0].id,now.topic.vars[0].max);
    await new Promise((r) => setTimeout(r,200));
    return [still,n > still];
  });
  assert.deepEqual(drawn,[0,true]);
});
test('Whoever leaves Discover while a picture is being fetched is not followed by it',async (t) => {
  const p = await discover(t,['slope']);
  await p.evaluate(() => { window.slow = true; [...document.querySelectorAll('.lab-card')][0].click(); });
  await p.waitFor(() => !!window.go);
  await elsewhere(p);
  await p.evaluate(async () => { window.go(); await new Promise((r) => setTimeout(r,500)); });
  assert.deepEqual(await p.evaluate(async () => [(await import('./home/lab.js')).mount.now(),actions.filter(([k]) => k === 'lab.here').length,document.body.dataset.page]),[null,0,'start']);
});

test('A drawing that was made larger keeps the keyboard, gives it back, and goes with its page',async (t) => {
  const p=await surface(t,'home',1160,760,'dark','lab');
  await p.evaluate(async () => {
    const { figure }=await import('./home/learn.js'),svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 40"><rect width="80" height="40"/></svg>';
    document.querySelector('#view [data-area]').prepend(figure({ light:svg,dark:svg,w:80,h:40,title:'A leaf' }));
    document.querySelector('.figure-open').focus();
  });
  const at=() => p.evaluate(() => document.activeElement.getAttribute('aria-label')),open=() => p.waitFor(() => document.querySelector('.figure-large:modal')),shut=() => p.waitFor(() => !document.querySelector('.figure-large'));
  await p.keyboard.press('Enter');
  await open();
  assert.equal(await at(),'Close');
  assert.deepEqual(await p.evaluate(() => { const b=document.querySelector('.figure-large').getBoundingClientRect();return [b.x,b.y,b.width,b.height]; }),[0,0,1160,760]);
  for (let i=0;i<4;i++) {
    await p.keyboard.press('Tab');
    assert.equal(await p.evaluate(() => document.activeElement===document.body||!!document.activeElement.closest('.figure-large')),true,'nothing behind it is reached');
  }
  await p.keyboard.press('Escape');
  await shut();
  assert.equal(await at(),'Enlarge “A leaf”');
  await p.keyboard.press('Enter');
  await open();
  await p.keyboard.press('Enter');
  await shut();
  await p.evaluate(() => document.querySelector('.figure-open').click());
  await open();
  await capture(p,'figure-large');
  await p.evaluate(() => tell('home:go','start'));
  await shut();
});
