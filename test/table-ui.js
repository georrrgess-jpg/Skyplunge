'use strict';
// The morning paper and "Fill in the rest" as one uses them: the real pages in a browser with the real parts behind them.
// The internet, the model and Windows are stand-ins.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { EventEmitter } = require('node:events');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease'), { DEFAULTS } = require('../src/main/settings'), { SOURCES } = require('../src/main/daily/sources');
const xlsx = require('./pretend-list'), lists = require('../src/main/daily/list-file');

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
function preload({ settings,ease,page }) {
  const events = {};
  window.pending = []; window.copied = '';
  window.tell = (name,data) => (events[name] || []).forEach((fn) => fn(data));
  window.bobApi = { ease,send(){},on:(k,fn) => (events[k] ||= []).push(fn),paths:() => ['the file'],
    async invoke(name,req) {
      if (name === 'settings:get') return settings;
      const key = req.page + '.' + req.name;
      if (key === 'home.start') window.ready = true;
      if (key === 'home.start') return { page,pages:['start',page,'settings','news'],state:{ state:'ready' } };
      if (req.page === page) return new Promise((resolve) => pending.push({ req,resolve }));
      return { ok:true,value:0 };
    } };
}
/** @param make (ctx, dir) => the part  @returns the page, with the part answering what it asks */
async function open(t,name,make,{ narrow = false,ctx:more = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.homedir(),'table-')), win = Object.assign(new EventEmitter(),{ isVisible:() => true,isFocused:() => true }), out = { clip:'',calls:[] };
  let actions, on = true;
  const p = await browser.page(t), settings = { ...DEFAULTS,look:narrow ? 'light' : 'dark',hasKey:true,onboarded:true,motion:'less' };
  const ctx = { app:{ getPath:() => dir },onQuit:(fn) => t.after(fn),home:{ window:() => win,page:(_,h) => { actions = h; },open(){},tell:(page,data) => p.evaluate((d) => tell('home:event',d),{ page,data }).catch(() => {}) },talk:{ use(){},addCost(){} },parts:{},clipboard:{ writeText:(s) => { out.clip = s; } },
    electron:{ dialog:{},safeStorage:{ isEncryptionAvailable:() => true,encryptString:(s) => Buffer.from(s),decryptString:(b) => b.toString() } },settings:{ key:() => 'fixture',get:() => '' },
    agent:{ spent:0,limit:1,thrift:{ pick:() => ({ model:'gpt-6.1-terra',effort:'low',tier:'default' }),cost:() => .02 },socket:{ once:async (body) => { const q = JSON.parse(body.input[0].content[0].text); return { output:[{ type:'message',content:[{ text:JSON.stringify({ stories:q.stories.map((s) => ({ id:s.id,title:'Written title ' + s.id,body:'Some plain words about it. '.repeat(Math.round(s.words / 5)) })) }) }] }] }; } } },...more };
  make(ctx,dir);
  await p.open('home',narrow ? 520 : 1130,820,preload,{ settings,ease:easeOf(settings,{},{ zoomed:true }),page:name });
  const pump = (async () => {
    while (on) {
      const reqs = await p.evaluate(() => pending.splice(0).map(({ req,resolve },i) => { (window.waiting ||= {})[(window.count = (window.count || 0) + 1)] = resolve; return { req,n:window.count }; })).catch(() => []);
      for (const { req,n } of reqs) {
        out.calls.push(req.name);
        Promise.resolve().then(() => actions[req.name](req.name === 'open' ? { ...req.data,data:out.file } : req.data)).then((value) => ({ ok:true,value }),(e) => ({ ok:false,message:e.message }))
          .then((r) => p.evaluate(({ n,r }) => waiting[n](r),{ n,r:JSON.parse(JSON.stringify(r)) })).catch(() => {});
      }
      await new Promise((r) => setTimeout(r,15));
    }
  })();
  t.after(async () => { on = false; await pump; fs.rmSync(dir,{ recursive:true,force:true }); });
  const click = (text) => p.evaluate((s) => { const all = [...(document.querySelector('dialog[open]') || document.querySelector('.menu') || document.querySelector('.daily-page')).querySelectorAll('button')], b = all.find((x) => x.innerText.trim() === s) || all.find((x) => x.innerText.trim().startsWith(s)); if (!b) throw Error('No button “' + s + '” among: ' + all.map((x) => x.innerText.trim()).join(' | ')); b.click(); },text);
  const has = (text) => p.waitFor(new Function(`return document.body.innerText.includes(${JSON.stringify(text)})`));
  await p.waitFor(() => document.querySelector('.daily-page h1'));
  return { ...p,dir,out,click,has,ctx,cell:async (n,text) => { await p.evaluate((n) => { const b = document.querySelector(`.fill-work tbody tr:nth-child(${n}) input`); b.focus(); b.select(); },n); await p.type(text); } };
}
const cells = () => [...document.querySelectorAll('.fill-work tbody tr')].map((r) => r.querySelector('.fill-cell input')?.value ?? r.querySelector('.fill-cell').textContent);

test('Fill in the rest: an Excel file, two rows, a look over, and the column is in the file; Undo gives it back', async (t) => {
  const p = await open(t,'finish',(ctx) => require('../src/main/parts/finish')(ctx,{ save_ms:1 }));
  const file = p.out.file = path.join(p.dir,'Guests.xlsx'), was = xlsx([['Name','City'],['Ana Ruiz','Madrid'],['Tom Berg','Oslo'],['Lea Kim','Seoul'],['Cher','Paris'],['Mia Rossi','Rome']]);
  fs.writeFileSync(file,was);
  await p.has('Open a list or an Excel file');
  assert.equal(await p.evaluate(() => document.querySelectorAll('.k-example').length),1);
  await p.evaluate(() => { const d = new DataTransfer(); d.items.add(new File(['x'],'Guests.xlsx')); document.querySelector('.k-drop').dispatchEvent(new DragEvent('drop',{ dataTransfer:d,bubbles:true })); });
  await p.has('Write the first two rows of the last column.');
  await p.cell(1,'Ruiz, Ana');
  await p.has('Now one more, and I do the rest.');
  assert.equal(await p.evaluate(() => document.querySelectorAll('.daily-page .btn.flow').length),0,'nothing to press before there is something to press for');
  await p.keyboard.press('Enter');
  await p.type('Berg, Tom');
  await p.waitFor(() => document.querySelector('.fill-work tbody tr:nth-child(5) input').value === 'Rossi, Mia');
  assert.deepEqual(await p.evaluate(cells),['Ruiz, Ana','Berg, Tom','Kim, Lea','','Rossi, Mia']);
  assert.equal(await p.evaluate(() => document.querySelector('tr.open td').textContent),'Cher');
  await p.evaluate(() => { const b = document.querySelector('.fill-work thead input'); b.focus(); });
  await p.type('Tag');
  await p.click('Only the open ones');
  await p.waitFor(() => document.querySelectorAll('.fill-work tbody tr').length === 1);
  await p.click('All rows');
  assert.ok(fs.readFileSync(file).equals(was));
  await p.click('Put it into Guests.xlsx');
  await p.waitFor(() => document.querySelector('dialog[open]'));
  const asked = await p.evaluate(() => document.querySelector('dialog[open]').innerText);
  for (const words of ['4 cells','“Tag”','“Guests”','Undo','Kim, Lea','1 row stays empty']) assert.ok(asked.includes(words),words + ' in: ' + asked);
  assert.ok(fs.readFileSync(file).equals(was),'the question alone writes nothing');
  await p.click('Put them in');
  await p.has('4 cells are in Guests.xlsx now.');
  assert.deepEqual((await lists.read(file)).rows.map((r) => r[2]),['Tag','Ruiz, Ana','Berg, Tom','Kim, Lea','','Rossi, Mia']);
  await p.click('Undo');
  await p.has('is as it was before');
  assert.ok(fs.readFileSync(file).equals(was));
  assert.deepEqual(p.errors,[]);
});

test('Fill in the rest: the example, a correction by hand, several pasted cells, and a question between two meanings', async (t) => {
  const p = await open(t,'finish',(ctx) => require('../src/main/parts/finish')(ctx,{ save_ms:1 }),{ narrow:true });
  await p.waitFor(() => document.querySelector('.k-example'));
  await p.evaluate(() => document.querySelector('.k-example').click());
  await p.has('10 rows filled in.');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.daily-page').scrollWidth <= document.querySelector('.daily-page').clientWidth + 1),true);
  await p.cell(4,'noah@example.com');
  await p.has('is different, so I leave it as you wrote it.');
  assert.deepEqual((await p.evaluate(cells)).slice(2,5),['lea.kim@example.com','noah@example.com','mia.rossi@example.com']);
  await p.click('Copy the column');
  await p.has('Copied.');
  assert.match(p.out.clip,/^Email\r\nana\.ruiz@example\.com\r\n/);
  await p.click('More');
  await p.click('Clear this list');
  await p.waitFor(() => document.querySelector('.finish-page textarea'));
  await p.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain','Ana Ruiz\nTom Berg\nLea M Kim\nMia Rossi'); document.querySelector('.finish-page textarea').dispatchEvent(new ClipboardEvent('paste',{ clipboardData:d,bubbles:true,cancelable:true })); });
  await p.has('Write the first two rows');
  await p.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain','aruiz@x.example\ntberg@x.example\n'); document.querySelector('.fill-work tbody input').dispatchEvent(new ClipboardEvent('paste',{ clipboardData:d,bubbles:true,cancelable:true })); });
  await p.has('What goes with “Lea M Kim”?');
  await p.click('lkim@x.example');
  await p.waitFor(() => document.querySelector('.fill-work tbody tr:nth-child(4) input').value === 'mrossi@x.example');
  assert.deepEqual(p.errors,[]);
});

const NEWS = ['River','Phone','Sponge','Train','Chip','Bee','Film','Umbrella','Bridge','Market','Comet','Library'];
const paper = (ctx) => require('../src/main/parts/paper')({ ...ctx,speaker:Object.assign(new EventEmitter(),{ mode:() => 'windows',muted:() => false,talking:() => true,say(){},stop(){} }) },{
  fetchFeed:async (url) => { const at = SOURCES.findIndex((s) => s.url === url); return [0,1].map((i) => ({ title:`${NEWS[(at * 2 + i) % 12]} ${['opens','wins','moves','learns','returns'][at % 5]} ${['north','twice','early','silently','bravely','again','slowly'][at % 7]}`,link:`https://${new URL(url).hostname}/${at}-${i}`,source:new URL(url).hostname,summary:'A short summary of it.',date:Date.now() - i * 3600e3 })); },
  fetchStory:async () => 'It was a long day with a lot to tell about. '.repeat(40),fetchPicture:async () => { throw Error('none'); },
  find:async (text) => { if (/nowhere/.test(text)) throw Error('I can’t reach nowhere.com.'); return { name:'Harbor Gazette',url:'https://gazette.example.com/feed' }; } });
for (const narrow of [false,true]) test('The morning paper from an empty page to reading it aloud, without an address, ' + (narrow ? 'in a narrow window' : 'in a wide one'), async (t) => {
  const p = await open(t,'paper',paper,{ narrow });
  await p.waitFor(() => document.querySelector('.paper-form'));
  const empty = await p.evaluate(() => document.querySelector('.daily-page').innerText);
  assert.match(empty,/uses a little of your OpenAI credit, (?:about \d+|less than 1) cent/);
  assert.doesNotMatch(empty,/RSS|Atom|feed address/i);
  const like = (all) => p.evaluate((names) => [...document.querySelector('.daily-chips').querySelectorAll('input')].forEach((x) => { if (x.checked !== names.includes(x.parentElement.textContent.trim())) x.click(); }),all);
  await like([]);
  await p.click('Make my paper');
  await p.has('Choose at least one');
  await like(['World','Science']);
  const add = async (text) => { await p.evaluate((s) => { const b = document.querySelector('.paper-add input'); b.focus(); b.value = ''; },text); await p.type(text); await p.click('Add'); };
  await add('nowhere');
  await p.has('I can’t reach nowhere.com.');
  await add('Harbor Gazette');
  await p.waitFor(() => /Harbor Gazette/.test(document.querySelector('.paper-form').innerText));
  await p.click('Make my paper');
  await p.waitFor(() => document.querySelectorAll('.folio article').length > 3);
  const words = await p.evaluate(() => document.querySelector('.folio').innerText);
  const said = Number(/(\d+) minutes? to read/.exec(words)[1]), count = await p.evaluate(() => [...document.querySelectorAll('.folio article')].map((a) => a.innerText).join(' ').split(/\s+/).length);
  assert.ok(Math.abs(said - count / 200) <= 1,`${said} minutes for ${count} words`);
  // What to do with a story is not on the page until one is at it.
  const tools = () => p.evaluate(() => getComputedStyle(document.querySelector('#paper-story-1 .paper-tools')).opacity);
  assert.equal(await tools(),'0');
  await p.evaluate(() => document.querySelector('#paper-story-1 .paper-tools button').focus());
  await p.waitFor(() => getComputedStyle(document.querySelector('#paper-story-1 .paper-tools')).opacity === '1');
  const stop = () => p.evaluate(() => { const b = [...document.querySelectorAll('.paper-stop')]; return b.filter((x) => x.getClientRects().length).length; });
  assert.equal(await stop(),0);
  await p.click('Read it to me');
  await p.waitFor(() => document.querySelector('.paper-stop')?.getClientRects().length);
  await p.click('Stop reading');
  await p.waitFor(() => !document.querySelector('.paper-stop').getClientRects().length);
  assert.equal(await p.evaluate(() => document.querySelector('.daily-page').scrollWidth <= document.querySelector('.daily-page').clientWidth + 1),true);
  assert.deepEqual(p.errors,[]);
});
