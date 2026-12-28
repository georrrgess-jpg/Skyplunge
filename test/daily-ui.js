'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { view,plan } = require('../src/main/daily/dinner');
const { table,infer } = require('../src/main/daily/pattern');
let browser;
test.before(() => {browser = launch();});
test.after(() => browser.close());
function preload({settings,ease,states}) {
  const events = {};
  window.sent = [];
  window.tell = (name,data) => (events[name] || []).forEach((fn) => fn(data));
  window.bobApi = {
    on:(n,fn) => (events[n] ||= []).push(fn),send(){},ease,
    async invoke(name,req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      const key = req.page+'.'+req.name;
      sent.push(key);
      if (key === 'home.start') return {page:'dinner',pages:['start','news','dinner','paper','finish','settings','camera','evidence','history','play','widgets'],state:{state:'ready'}};
      if (key === 'home.there') window.ready = true;
      if (req.name === 'enter') return {ok:true,value:'page'};
      if (key === 'dinner.plan') states['dinner.view'] = states[key];
      if (req.name === 'view' || key in states) return {ok:true,value:structuredClone(states[key] ?? {})};
      return {ok:true};
    },
  };
}
function fixture() {
  const headlines = ['The river returns to the heart of town','A new home for rare seeds','An evening under the stars','The last ferry goes electric','Library opens its tool shed','What makes a raindrop sing?'];
  const stories = headlines.map((title,i) => ({title,body:i ? 'The first public sessions start on Sunday. Read the full report for the times and a map.' :
    'A walking trail along the old canal opens this weekend. The route links three neighborhoods to the water for the first time in a generation, with gardens and a new pedestrian bridge.',
    links:[{source:'news.example.org',link:'https://news.example.org/'+i}],surprise:i===5,conflict:i===2}));
  const rows = table('River Park\tLondon\nNorth Station\tOslo\nOak Street\tParis\nGreen Hill\tRome\nMarket Square\tBerlin\nHarbor Road\tLisbon\nStone Lane\tPorto');
  const edits = [{i:0,after:'River Park, London'},{i:1,after:'North Station, Oslo'}];
  const [option] = infer(rows,edits), preview = {label:option.label,count:5,next:option.results.slice(2).map((after,i) => ({i:i+2,after}))};
  const work = {rows,target:2,examples:edits.map(({i,after}) => [i,after]),revision:'test'};
  return {
    'dinner.view':view(), 'dinner.plan':view(plan({},{fridge:'spinach, carrots, avocado'})),
    'paper.view':{p:{feeds:['https://news.example.org/rss'],topics:['community'],teams:[],minutes:5},today:'same',
      issue:{day:'same',at:Date.parse('2026-12-26T12:00:00Z'),votes:{},minutes:5,stories,missed:[],facts:{agenda:['9:00   Morning walk'],weather:'Bright, with a light breeze.',scores:['Owls 4 · Falcons 2']}}},
    'finish.view':{}, 'finish.load':work, 'finish.edit':work, 'finish.inspect':{...work,preview},
    'finish.apply':{...work,results:option.results,done:{count:5,odd:[]}}, 'finish.undo':work,
    'start.due':0, 'news.view':{},
  };
}
async function check(p,id) {
  await p.evaluate(async () => {
    document.querySelector('#page').scrollTop=0;
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  assert.deepEqual(p.errors,[]);
  const problems = await p.evaluate(() => {
    const el = document.querySelector('.daily-page');
    const wide = el.scrollWidth > el.clientWidth+2;
    const unnamed = [...el.querySelectorAll('button,input,textarea,select')].filter((e) => !e.innerText && !e.getAttribute('aria-label') && !e.closest('label'));
    return [wide,unnamed.map((n) => n.outerHTML.slice(0,100))];
  });
  assert.deepEqual(problems,[false,[]],id);
  if (process.env.BOB_DAILY_CAPTURE) fs.writeFileSync(path.join(__dirname,'../test-output','47-'+id+'.png'),await p.screenshot());
}
for (const [width,look] of [[1130,'dark'],[625,'light']]) test('Everyday · navigation, keyboard, plates, printed paper and review · '+look,async (t) => {
  const p = await browser.page(t);
  const settings = {...DEFAULTS,look,accent:'#FFB020',hasKey:true,onboarded:true,browsers:['chrome'],shortcut:'Control+Shift+Space',motion:'less'};
  await p.open('home',width,850,preload,{states:fixture(),settings,ease:easeOf(settings,{},{zoomed:true})});
  const click = (text) => p.evaluate((s) => [...document.querySelectorAll('.daily-page button')].find((b) => b.innerText.trim()===s).click(),text);
  await p.waitFor(() => document.querySelectorAll('.dinner-page .dinner-question').length === 3);
  assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('.dinner-page .btn.flow').length,document.querySelectorAll('.dinner-page .k-example').length]),[1,1]);
  await check(p,'card-'+look);
  await click('Plan dinners');
  await p.waitFor(() => document.querySelectorAll('.dish').length===5);
  await p.evaluate(() => document.querySelectorAll('.dish')[2].focus());
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.querySelectorAll('.dish')[2].getAttribute('aria-pressed')==='true');
  await check(p,'dinner-'+look);
  await click('What can I cook?');
  await p.waitFor(()=>document.querySelectorAll('.pantry-match').length === 5);
  await check(p,'pantry-'+look);
  assert.ok(await p.evaluate(()=>document.querySelector('.pantry-match').innerText.includes('Still on the list')));
  await p.evaluate(()=>document.querySelector('.dinner-pantry input').click());
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.pantry-match small')].every((s)=>parseInt(s.textContent.split(' · ')[1])<=15)));
  await p.evaluate(()=>document.querySelector('.dinner-pantry input').click());
  const recipe = await p.evaluate(()=>document.querySelector('.pantry-match h3').textContent);
  await click('View recipe');
  await p.waitFor(()=>!document.querySelector('.dinner-pantry'));
  assert.equal(await p.evaluate(()=>document.querySelector('.dinner-recipe h2').textContent),recipe);
  assert.ok(await p.evaluate(()=>document.activeElement.classList.contains('dinner-recipe')));
  assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('.dinner-page .btn')].map((b)=>b.innerText.trim()).filter((s)=>/cook/i.test(s) && !/What can/.test(s))),['Start cooking']);
  await p.evaluate(() => tell('home:go','paper'));
  await p.waitFor(() => document.querySelectorAll('.folio article').length===6);
  await check(p,'paper-'+look);
  const cdp = p.context().newCDPSession();
  await cdp.send('Emulation.setEmulatedMedia',{media:'print'});
  const print = await p.evaluate(() => document.body.innerText);
  assert.match(print,/end of this edition/i);
  assert.doesNotMatch(print,/Edit paper|Pages|Bob|read it to me|stop reading/i);
  const pdf = Buffer.from((await cdp.send('Page.printToPDF',{printBackground:true})).data,'base64');
  assert.ok(pdf.length>8000);
  if (process.env.BOB_DAILY_CAPTURE) fs.writeFileSync(path.join(__dirname,'../test-output/47-paper-'+look+'.pdf'),pdf);
  await cdp.send('Emulation.setEmulatedMedia',{media:'screen'});
  await click('Edit paper');
  await p.waitFor(() => document.querySelector('.paper-page textarea')?.value.includes('example.org'));
  await check(p,'editor-'+look);
  await p.evaluate(() => tell('home:go','finish'));
  await p.waitFor(() => document.querySelector('.finish-page textarea'));
  await check(p,'finish-'+look);
  await click('Try an example');
  await p.waitFor(() => document.querySelectorAll('.pattern-scroll input').length===7);
  await click('Preview');
  await p.waitFor(() => document.querySelectorAll('.pattern-scroll tbody tr').length===5);
  await check(p,'preview-'+look);
  await click('Apply to 5 rows');
  await p.waitFor(() => document.body.innerText.includes('Undo batch'));
  await click('Undo batch');
  await p.waitFor(() => document.querySelectorAll('.pattern-scroll input').length===7);
  assert.deepEqual(p.errors,[]);
});
