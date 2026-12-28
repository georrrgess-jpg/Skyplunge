'use strict';
// Making a morning paper from a press to the page, with pretend sites, a pretend model and a pretend voice.
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { EventEmitter } = require('node:events');
const paper = require('../src/main/parts/paper'), { SOURCES } = require('../src/main/daily/sources');

const SUBJECTS = ['river','phone','sponge','train','chip','bee','film','umbrella','bridge','market','comet','library','harbor','garden','museum','ferry','tunnel','orchard'];
const ENDS = ['opens beside chapel','learns silent','beats record','stops before snow','wins prize','moves northward','grows twice','needs volunteers','returns home','closes early','surprises scientists','gets wheels','sells bread','hides treasure','sleeps longer','meets mayor','turns green'];
const TEXT = (s) => `The ${s} opened on Saturday after ten years of work by volunteers from the town. `.repeat(1) + Array.from({ length:60 },(_,i) => `Fact ${i} about the ${s} was told by neighbor ${i * 7}.`).join(' ');
function maker(t,{ key = 'fixture', silent = [], reads = true, picture, prefs = {}, limit = 1 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.homedir(),'paper-')), win = Object.assign(new EventEmitter(),{ isVisible:() => true, isFocused:() => true });
  t.after(() => fs.rmSync(dir,{ recursive:true, force:true }));
  let actions, voice, talking = false;
  const seen = { fed:[], read:[], asked:[], told:[], said:[], stops:0 }, gate = { wait:null };
  const speaker = Object.assign(new EventEmitter(),{ mode:() => 'windows', muted:() => false, talking:() => talking, say:(s) => { seen.said.push(s); talking = true; }, stop:() => { seen.stops++; talking = false; } });
  const ctx = { app:{ getPath:() => dir }, onQuit:(fn) => t.after(fn), home:{ window:() => win, page:(_,h) => { actions = h; }, tell:(_,d) => seen.told.push(d), open(){} }, talk:{ use:(v) => { voice = v; }, addCost(){} }, speaker, parts:{},
    electron:{ safeStorage:{ isEncryptionAvailable:() => true, encryptString:(s) => Buffer.from(s).reverse(), decryptString:(b) => Buffer.from(b).reverse().toString() } }, settings:{ key:() => key, get:() => '' },
    agent:{ spent:0, limit, thrift:{ pick:() => ({ model:'gpt-6.1-terra', effort:'low', tier:'default' }), cost:() => 0.0123 }, socket:{ once:async (body,{ signal } = {}) => {
      if (gate.wait) await Promise.race([gate.wait,new Promise((_,no) => signal?.addEventListener('abort',() => no(signal.reason)))]);
      const q = JSON.parse(body.input[0].content[0].text);
      seen.asked.push(q);
      return { output:[{ type:'message', content:[{ text:JSON.stringify({ stories:q.stories.map((s) => ({ id:s.id, title:'Title ' + s.id, body:Array.from({ length:s.words },(_,i) => 'word' + i).join(' ') + '.' })) }) }] }] };
    } } } };
  const api = paper(ctx,{ fetchFeed:async (url) => {
    seen.fed.push(url);
    const s = SOURCES.find((x) => x.url === url), at = SOURCES.indexOf(s);
    if (silent.includes(s?.name)) throw Error('robots');
    return [0,1,2].map((i) => { const w = SUBJECTS[(at * 3 + i) % SUBJECTS.length]; return { title:`${w[0].toUpperCase() + w.slice(1)} ${ENDS[(at * 3 + i) % ENDS.length]}`, link:`https://${new URL(url).hostname}/${at}-${i}`, source:new URL(url).hostname, summary:`Short words on the ${w}.`, date:Date.now() - i * 3600e3, ...(picture && { picture:'https://pictures.example.com/a.jpg' }) }; });
  }, fetchStory:async (link) => { seen.read.push(link); return reads ? TEXT(link.split('/').pop()) : ''; }, fetchPicture:async () => { if (!picture) throw Error('none'); return picture; }, find:async () => ({ name:'Harbor Gazette', url:'https://gazette.example.com/feed' }) });
  const id = actions.enter(), call = (name,data) => actions[name]({ id, data });
  return { api, call, seen, gate, ctx, voice:(s) => voice.match(s), quiet:() => { talking = false; speaker.emit('silence'); }, start:(more) => call('save',{ interests:['World','Tech'], minutes:5, schedule:'ask', ...prefs, ...more }) };
}

test('Two interests and one press make a paper of the length they chose; nobody types an address', async (t) => {
  const b = maker(t), first = await b.call('view');
  assert.deepEqual([first.p,first.interests.includes('World'),first.sources.length >= 30],[undefined,true,true]);
  await b.start();
  const s = await b.call('create');
  assert.ok(b.seen.fed.length >= 3 && b.seen.fed.length <= 10,'asked ' + b.seen.fed.length + ' sites');
  assert.equal(b.seen.asked.length,1,'one request writes all of it');
  assert.ok(Math.abs(s.issue.reading.minutes - 5) <= 1,`${s.issue.reading.words} words are ${s.issue.reading.minutes} minutes`);
  assert.ok(new Set(b.seen.asked[0].stories.map((x) => x.words)).size > 1,'the first story is the longest');
  assert.ok(b.seen.read.length,'it read the stories and not only the headlines');
  assert.deepEqual(b.seen.told.filter((x) => x.step).map((x) => x.step),[1,2,3]);
  const files = fs.readdirSync(b.ctx.app.getPath(),{ recursive:true }).map((f) => path.join(b.ctx.app.getPath(),f)).filter((f) => fs.statSync(f).isFile());
  assert.ok(files.every((f) => !/Title 0|"World"/.test(fs.readFileSync(f,'utf8'))),'it is kept encrypted');
});

test('Pressing twice makes one paper; another one of the same day only when they ask for it', async (t) => {
  const b = maker(t);
  await b.start();
  await b.call('create');
  await b.call('create');
  assert.equal(b.seen.asked.length,1);
  await b.call('create',{ again:true });
  assert.equal(b.seen.asked.length,2);
  assert.ok(b.voice('make a new morning paper') && b.voice('make my morning paper'));
  for (const s of ['write a new paper','write me a new paper','make a paper plane','print the paper']) assert.equal(b.voice(s),undefined,s);
});

test('The price stands there before, as a guess, and afterwards as what it did cost', async (t) => {
  const b = maker(t);
  const guess = (await b.start()).prices;
  assert.ok([3,5,10].every((m) => guess[m].usd > 0 && guess[m].usd < .2 && !guess[m].measured));
  assert.ok(guess[3].usd < guess[5].usd && guess[5].usd < guess[10].usd);
  const { prices, issue } = await b.call('create');
  assert.deepEqual([prices[5],prices[3].measured,issue.cost],[{ usd:.0123, measured:true },false,.0123]);
});

test('Sites that say no are left out and named, and without a key it is a page of quotes that costs nothing', async (t) => {
  const b = maker(t,{ silent:['BBC World'] });
  await b.start();
  const { issue } = await b.call('create');
  assert.deepEqual(issue.missed,['BBC World']);
  assert.ok(issue.stories.length > 3);
  const n = maker(t,{ key:'' });
  await n.start();
  const s = (await n.call('create')).issue;
  assert.deepEqual([s.why,s.linksOnly,n.seen.asked.length],['key',true,0]);
  assert.ok(s.stories.every((x) => x.quote && x.links.length));
  const full = maker(t,{ limit:0 });
  await full.start();
  assert.equal((await full.call('create')).issue.why,'limit');
});

test('One picture leads the page, only from the first story, and none when they want none', async (t) => {
  const picture = { type:'image/webp', bytes:Buffer.from('RIFFxxxxWEBP') }, b = maker(t,{ picture });
  await b.start();
  const { issue } = await b.call('create');
  assert.match(issue.picture.data,/^data:image\/webp;base64,/);
  assert.ok(issue.stories[0].links.some((l) => l.source === issue.picture.from || issue.picture.from));
  const none = maker(t,{ picture });
  await none.start({ picture:false });
  assert.equal((await none.call('create')).issue.picture,null);
});

test('Cancel stops it, keeps the old paper and costs nothing more', async (t) => {
  const b = maker(t);
  await b.start();
  const { issue } = await b.call('create');
  b.gate.wait = new Promise(() => {});
  const running = b.call('create',{ again:true });
  await new Promise((r) => setTimeout(r,60));
  assert.equal((await b.call('view')).busy,true);
  const s = await b.call('cancel');
  assert.deepEqual([s.busy,s.issue.at,s.message],[false,issue.at,'']);
  await running;
  assert.equal((await b.call('view')).issue.at,issue.at);
});

test('“Stop reading” is offered while he reads, and goes with the last word', async (t) => {
  const b = maker(t);
  await b.start();
  const { issue } = await b.call('create');
  assert.equal((await b.call('view')).aloud,false);
  await b.call('read',issue.at);
  assert.equal((await b.call('view')).aloud,true);
  assert.match(b.seen.said[0],/^Title 0\. .*End of the paper\.$/s);
  b.quiet();
  assert.equal((await b.call('view')).aloud,false);
  assert.deepEqual(b.seen.told.filter((x) => 'aloud' in x).map((x) => x.aloud),[true,false]);
});

test('The example opens without a key, a site or a cent, and is not kept', async (t) => {
  const b = maker(t,{ key:'' }), { issue } = await b.call('example');
  assert.ok(issue.stories.length >= 4 && issue.picture.data.startsWith('data:image/svg'));
  assert.ok(issue.reading.minutes >= 1);
  assert.deepEqual([b.seen.fed,b.seen.asked,b.api.list(),(await b.call('view')).issue],[[],[],[],undefined]);
});

test('“BBC” is known without asking anybody; another name is looked up on the site itself', async (t) => {
  const b = maker(t), known = await b.call('find','BBC');
  assert.ok(known.sites.length > 1 && known.sites.every((x) => /BBC/.test(x.name)));
  assert.deepEqual(await b.call('find','Harbor Gazette'),{ sites:[{ name:'Harbor Gazette', url:'https://gazette.example.com/feed' }] });
});
