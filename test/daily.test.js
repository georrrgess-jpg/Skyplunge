'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { EventEmitter } = require('node:events');
const { plan, view, hit, shopping, DAYS } = require('../src/main/daily/dinner');
const { prefs, due, localDay, groups, choose, packet, edition } = require('../src/main/daily/paper');
const { collect, allowed, address, parse } = require('../src/main/daily/feeds');
const { table, infer, difference, validate } = require('../src/main/daily/pattern');
const { transfer, moves, folder, delta, readRows } = require('../src/main/daily/workspace');
const { runPattern } = require('../src/main/routines');
const { direct } = require('../src/main/daily/common');
const { score } = require('./finish-jobs');
test('Closing a protected window never asks Electron for its destroyed webContents, and always ends its visit',() => {
  let dead = false, handlers, disposed = 0;
  const contents = new EventEmitter(), win = new EventEmitter();
  win.isDestroyed = () => dead;
  Object.defineProperty(win,'webContents',{get() {
    if (dead) throw Error('Object has been destroyed');
    return contents;
  }});
  const {page} = require('../src/main/daily/common');
  const edge = page({home:{window:()=>win,page:(_,actions)=>{handlers=actions;}}},'dinner',{view:()=>1},()=>disposed++);
  const id = handlers.enter();
  assert.equal(edge.active(),true);
  assert.equal(contents.listenerCount('render-process-gone'),1);
  dead = true;
  win.emit('closed');
  edge.close();
  assert.equal(disposed,1);
  assert.equal(contents.listenerCount('render-process-gone'),0);
  assert.throws(()=>handlers.view({id}),/Return/);
  assert.throws(()=>handlers.enter(),/Open/);
});

async function setup(t,id,opts) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'everyday-'));
  let actions,clip,locked = false;
  const win = Object.assign(new EventEmitter(),{ isVisible:() => true,isFocused:() => !locked });
  const saved = [], calls = [], say = [], opened = [];
  const ctx = {
    app:{getPath:() => dir}, onQuit:(fn) => t.after(fn),
    home:{window:() => win, page:(_,h) => { actions = h; }, open:(s) => opened.push(s),tell(){}},
    settings:{get:() => 'normal',key:() => 'fixture'},clipboard:{writeText:(s) => {clip=s;}},
    electron:{safeStorage:{isEncryptionAvailable:() => true,encryptString:(s) => { saved.push(s);return Buffer.from(s); },decryptString:(b) => b.toString()}},
    talk:{use(){},addCost(){}}, parts:{}, speaker:{mode:() => 'windows',stop(){},say:(s) => say.push(s)},
    agent:{spent:0,limit:1,thrift:{pick:() => ({}),cost:() => 0},socket:{once:async (body) => {
      calls.push(JSON.parse(body.input[0].content[0].text));
      return {output:[{type:'message',content:[{text:JSON.stringify(ctx.response)}]}]};
    }}},
  };
  const api = require('../src/main/parts/'+id)(ctx,opts);
  const key = actions.enter();
  const call = async (name,data) => actions[name]({id:key,data});
  return {ctx,api,saved,dir,calls,say,opened,call,clip:() => clip,lock:() => { locked=true; },leave:() => actions.leave(key)};
}
test('English hidden ingredient names, direct restrictions and label checks',() => {
  for (const [k,v] of [['tahini','sesame'],['mozzarella','casein'],['whey','milk'],['mayo','eggs'],['tofu','soy'],['tuna','fish'],['prawn','shellfish'],['pasta','gluten'],['marzipan','tree nuts'],['satay','peanut'],['chickpeas','legumes'],['crushed tomatoes','tomato']]) assert.ok(hit(k,v),k);
  assert.equal(hit('chickpeas','peanuts'),'');
  assert.throws(() => plan({},{allergies:'a'.repeat(451)}));
  const s = plan({},{fridge:'peanuts, lemon, avocado',allergies:'peanuts, milk, sesame, fish, gluten',days:DAYS});
  assert.ok(s.blocked.includes('peanuts'));
  for (const p of view(s).plates) for (const i of p.items) assert.equal(hit(i.name,s.card.allergies),'');
  assert.ok(view(s).plates[0].foods.includes('avocado'));
  assert.doesNotMatch(shopping(view(s)),/avocado|lemon/);
});
test('one swap leaves all other plates and unchanged checks alone',() => {
  const s = plan({},{fridge:'spinach, carrot, tomatoes'});
  const old = view(s), name = old.list[0].name;
  s.checked = [name];
  const next = view(plan(s,s.card,{day:'Wednesday',fast:true}));
  assert.ok(next.plates[2].minutes < old.plates[2].minutes);
  for (const i of [0,1,3,4]) assert.deepEqual(next.plates[i],old.plates[i]);
  assert.notDeepEqual(old.list,next.list);
  assert.doesNotMatch(shopping(view(s)),new RegExp(name+' ·'));
});
test('encrypted home card, explicit alternatives, own-address email and no repeat sends',async (t) => {
  const {call,ctx,saved,dir,clip,lock,leave} = await setup(t,'dinner');
  const sent = [], timers = [], cooks = [];
  ctx.parts.connections = {mail:{accounts:() => [{id:'1',address:'self@example.org'}],send:(m) => sent.push(m)}};
  ctx.parts.tasks = {add:(timer) => timers.push(timer)};
  ctx.parts.widgets = {inside:{setups:{cook:(meal) => cooks.push(meal)}}};
  const v = await call('plan',{who:'Private kitchen',allergies:'tahini',fridge:'rice, tahini, broccoli',days:DAYS});
  assert.equal(v.pending,true);
  const change = v.plates[0].choices[0].id;
  const next = await call('replace',{day:'Monday',pick:change});
  assert.equal(next.plates[0].id,change);
  assert.equal(next.pending,true);
  assert.ok(next.plates.every((p) => !p.foods.includes('tahini')));
  await assert.rejects(call('cook','Monday'),/Look over/);
  const ready = await call('accept'), dish = ready.plates.find((x) => x.timer);
  assert.ok(saved.length);
  assert.doesNotMatch(await fs.readFile(path.join(dir,'dinner-private.json'),'utf8'),/Private kitchen/);
  assert.equal((await call('like',dish.day)).plates.find((x) => x.day === dish.day).liked,true);
  await call('cook',dish.day);
  assert.equal(cooks[0].name,dish.name);
  await call('timer',dish.day); await call('timer',dish.day);
  assert.equal(timers.length,1);
  const a = await call('prepare');
  await call('tick',ready.list[0].name);
  await assert.rejects(call('send',a.token));
  await call('copy');
  const draft = await call('prepare');
  assert.equal(clip(),draft.text);
  assert.equal(sent.length,0);
  await call('send',draft.token);
  await assert.rejects(call('send',draft.token));
  assert.deepEqual(sent[0].everyone,['self@example.org']);
  lock();
  await assert.rejects(call('clear'));
  leave();
  await assert.rejects(call('view'));
});
test('direct phrases stay on the local page and respect answers to questions',async (t) => {
  const {ctx,call} = await setup(t,'dinner');
  await direct(ctx.talk,'What are we eating this week? I have rice, corn and basil.').run();
  assert.equal((await call('view')).card.fridge,'rice, corn and basil');
  assert.ok(direct(ctx.talk,'Something faster on Wednesday'));
  assert.equal(direct(ctx.talk,'On Wednesday I want to go faster'),undefined);
  ctx.talk.asked = true;
  assert.equal(direct(ctx.talk,'Something faster on Wednesday'),undefined);
});
const rss = '<rss><channel><item><title>Local park opens</title><link>/one</link><description><![CDATA[<p>A leafy space.</p>]]></description></item></channel></rss>';
const url = 'https://news.example.org/feed';
test('public feeds, Atom, malformed XML, site blocks and cross-origin redirects',async () => {
  for (const u of ['file:///x','https://localhost/','https://192.168.1.10/','https://[::1]/','https://me:secret@example.org/rss',url+'?token=a']) assert.throws(() => address(u));
  assert.throws(() => parse('<!DOCTYPE rss>'+rss,url));
  assert.equal(parse(rss,url)[0].summary,'A leafy space.');
  assert.equal(parse('<feed><entry><title>News</title><link href="/a"/></entry></feed>',url)[0].link,'https://news.example.org/a');
  assert.equal(allowed('User-agent: *\nDisallow: /foo*\nAllow: /foo/rss$','/foo/rss'),true);
  assert.equal(allowed('User-agent: SkyplungePaper\nDisallow: /fe*','/feed'),false);
  let calls = 0;
  await assert.rejects(collect(url,null,async () => {calls++;return {status:200,text:'User-agent: *\nDisallow: /feed'};}));
  assert.equal(calls,1);
  for (const res of [{status:302,headers:{location:'https://else.example.org/rss'}},{status:200,text:rss,headers:{'x-robots-tag':'none'}}])
    await assert.rejects(collect(url,null,async (u) => u.endsWith('robots.txt') ? {status:404} : res));
});
test('a feed that moved within its site is still found, a bad address is not followed, and a stray % is no error',async () => {
  const net = (pages, asked = []) => async (u) => { asked.push(u); return { status:404, headers:{}, text:'', ...pages[u] }; };
  const to = (location, status = 301) => ({ status, headers:{ location } }), ok = { status:200, text:rss };
  const moved = 'https://www.news.example.org/rss';
  for (const status of [301,302,303,307,308]) assert.equal((await collect(url,null,net({ [url]:to(moved,status), [moved]:ok })))[0].title,'Local park opens');
  // The rules of the new address count, and may themselves have moved.
  await assert.rejects(collect(url,null,net({ [url]:to(moved), [moved]:ok, 'https://www.news.example.org/robots.txt':{ status:200, text:'User-agent: *\nDisallow: /rss' } })));
  await assert.rejects(collect(url,null,net({ [url]:ok, 'https://news.example.org/robots.txt':to('https://www.news.example.org/robots.txt'), 'https://www.news.example.org/robots.txt':{ status:200, text:'User-agent: *\nDisallow: /' } })));
  for (const bad of ['http://news.example.org/rss','https://192.168.1.4/rss','https://localhost/rss','https://127.0.0.1.nip.io/rss',undefined]) {
    const asked = [];
    await assert.rejects(collect(url,null,net({ [url]:to(bad), [bad]:ok },asked)),undefined,String(bad));
    assert.equal(asked.includes(bad),false,String(bad));
  }
  const asked = [];
  await assert.rejects(collect(url,null,net({ [url]:to(url) },asked)));
  assert.ok(asked.length < 10,'it does not go round for ever');
  const odd = 'https://news.example.org/100%-local';
  assert.equal((await collect(odd,null,net({ [odd]:ok }))).length,1);
});
const items = ['Bridge opens after 10 months','Bridge opens after 11 months','Solar eclipse returns','Bakery turns fifty','Festival this spring','Art in the park','Tiny new planet'].map((title,i) => ({
  title,source:i === 1 ? 'river.example.org' : 'news.example.org',link:'https://news.example.org/story/'+i,summary:'Town news story '+i,date:0,
}));
const reply = {stories:[0,1,2,3,4,5].map((id) => ({id,title:'Story '+id,body:'word '.repeat(100),disagreement:id === 0}))};
test('one lead, four shorts and a surprise with honest citations, word bounds and disagreement',() => {
  const p = prefs({feeds:url,topics:'bridge',minutes:3,sunday:true,time:'07:30',schedule:'time'});
  const sunday = new Date(2026,11,27,7,30), picked = choose(groups(items,p),p,sunday), req = packet(picked);
  assert.ok(due(p,null,sunday));
  assert.ok(!due(p,localDay(sunday),sunday));
  assert.ok(!due(p,null,new Date(2026,11,27,7,29)));
  assert.equal(req.minutes,6);
  assert.equal(req.stories.length,6);
  assert.equal(req.stories[0].reports.length,2);
  const stories = edition(picked,req,reply);
  assert.equal(stories.length,6);
  assert.ok(stories[5].surprise && stories[5].outside);
  assert.equal(stories[0].links.length,2);
  assert.ok(stories[0].conflict && stories[0].compare);
  for (const s of stories) assert.ok(s.body.split(' ').length <= 80 && s.links.every((l) => items.some((i) => i.link === l.link)));
  assert.deepEqual(edition(picked,req,{stories:[{id:800}]}).map((s) => s.body),Array(6).fill(''));
});
test('one writing call per edition without local day, weather, scores or addresses',async (t) => {
  const {ctx,call,calls,say} = await setup(t,'paper',{fetchFeed:async () => items});
  ctx.parts.widgets = {inside:{day:async () => ({tasks:[{title:'Private appointment'}],weather:{answer:'Sunny'}})}};
  ctx.parts.live = {scores:{find:async () => ({answer:'Home team wins'})}};
  ctx.response = reply;
  await call('save',{feeds:url,topics:'bridge',teams:'Chiefs'});
  const {issue} = await call('create');
  assert.equal(issue.facts.weather,'Sunny');
  assert.deepEqual(issue.facts.scores,['Home team wins']);
  await call('create');
  assert.equal(calls.length,1);
  assert.doesNotMatch(JSON.stringify(calls),/Private appointment|Sunny|Chiefs|Home team|https:/);
  const vote = await call('rate',{at:issue.at,i:1,vote:1});
  assert.equal(vote.issue.votes[1],1);
  await direct(ctx.talk,'less of that').run();
  assert.equal((await call('view')).issue.votes[1],-1);
  await direct(ctx.talk,'read it to me').run();
  assert.match(say[0],/End of the paper/);
});
test('Sunday can use two extra briefs, with one surprise, and copied passages fall back to links',() => {
  const p = prefs({feeds:url,topics:'bridge',sunday:true,minutes:10});
  const all = items.concat(['Runners head to hills','Rabbits move into garden'].map((title,i) => ({title,source:'news.example.org',link:url+i,date:0,summary:'More local news.'})));
  const picked = choose(groups(all,p),p,new Date(2026,11,27)), req = packet(picked);
  assert.equal(req.minutes,13);
  const stories = edition(picked,req,{stories:[{id:0,title:'Bridge',body:picked.stories[0].items[0].title+' '+picked.stories[0].items[0].summary}]});
  assert.equal(stories.length,8);
  assert.ok(stories.at(-1).surprise);
  assert.equal(stories[0].body,'');
});
/** Minutes of a pretend clock, each until what it has set going is over. */
async function minutes(t,s,n) {
  for (let i=0;i<n;i++) {
    t.mock.timers.tick(60000);
    let quiet = 0;
    for (let k=0;k<20000 && quiet<10;k++) { await new Promise(setImmediate); quiet = (await s.call('view')).busy ? 0 : quiet+1; }
  }
}
test('a PC that is not online yet when Bob starts still gets its paper that morning, and only one',async (t) => {
  t.mock.timers.enable({ apis:['setInterval','setTimeout','Date'], now:new Date(2026,11,22,7).getTime() });
  let online = false, news = false, looked = 0;
  const s = await setup(t,'paper',{fetchFeed:async () => { looked++; return news ? items : []; }});
  s.ctx.electron.net = { isOnline:() => online };
  s.ctx.response = reply;
  await s.call('save',{feeds:url,schedule:'start'});
  await minutes(t,s,3);
  assert.equal(looked,0,'without a net nobody is asked');
  online = true;
  await minutes(t,s,1);
  assert.equal(looked,1);
  assert.match((await s.call('view')).message,/try again in a while/);
  await minutes(t,s,3);
  assert.equal(looked,1,'not every minute');
  news = true;
  await minutes(t,s,4);
  assert.equal((await s.call('view')).issue.stories.length > 0,true);
  await minutes(t,s,200);
  assert.deepEqual([looked,s.calls.length],[2,1]);
});
test('a paper that finds nothing gives up after a few times',async (t) => {
  t.mock.timers.enable({ apis:['setInterval','setTimeout','Date'], now:new Date(2026,11,22,7).getTime() });
  let looked = 0;
  const s = await setup(t,'paper',{fetchFeed:async () => { looked++; return []; }});
  await s.call('save',{feeds:url,schedule:'start'});
  await minutes(t,s,400);
  assert.equal(looked,5);
  assert.match((await s.call('view')).message,/found no news today/);
  assert.deepEqual(s.calls,[]);
  await s.call('create').catch(() => {});
  assert.equal(looked,6);
  assert.match((await s.call('view')).message,/found no news today/,'a press of the button promises nothing');
});
test('a morning without news does not take tries from the next morning',async (t) => {
  t.mock.timers.enable({ apis:['setInterval','setTimeout','Date'], now:new Date(2026,11,22,7).getTime() });
  let looked = 0;
  const s = await setup(t,'paper',{fetchFeed:async () => { looked++; return []; }});
  await s.call('save',{feeds:url,schedule:'time',time:'07:00'});
  await minutes(t,s,300);
  assert.equal(looked,5);
  t.mock.timers.setTime(new Date(2026,11,23,7,1).getTime());
  await minutes(t,s,300);
  assert.equal(looked,10);
});
test('withdrawing a feed during collection leaves no edition or model request',async (t) => {
  let release;
  const waiting = new Promise((resolve) => { release = resolve; });
  const {call,calls} = await setup(t,'paper',{fetchFeed:async () => waiting});
  await call('save',{feeds:url});
  const first = call('create');
  await assert.rejects(call('create'),/progress/);
  await call('clear');
  release(items);
  await first;
  assert.deepEqual(calls,[]);
  assert.ok(!(await call('view')).issue);
});
test('60 two-example jobs have no silently wrong held-out rows',() => {
  const jobs = score();
  assert.equal(jobs.length,60);
  assert.equal(new Set(jobs.map((r) => r.name)).size,60);
  assert.deepEqual(jobs.filter((r) => r.verdict === 'wrong'),[]);
  assert.ok(jobs.filter((r) => r.verdict === 'exact').length >= 47);
  assert.ok(jobs.filter((r) => ['exact','ask'].includes(r.verdict)).length >= 58);
});
test('first differing row, invalid dates and model rules are checked locally',() => {
  const e = [{i:0,after:'Lee'},{i:1,after:'Holt'}];
  const q = difference(infer(table('A Lee\nB Holt\nC D Park'),e));
  assert.equal(q.i,2);
  assert.deepEqual(new Set(q.choices.map((x) => x.value)),new Set(['D','Park']));
  const dates = infer(table('15/02/2026\n22/01/2026\n31/02/2026'),[{i:0,after:'2026-02-15'},{i:1,after:'2026-01-22'}]);
  assert.equal(dates[0].results[2],null);
  for (const r of [{op:'exec',col:0},{op:'slice',col:0,start:0,length:2,extra:'answers'}, {op:'wrap',col:4,prefix:'',suffix:''}]) assert.equal(validate(r,1),undefined);
});
test('observed file is never edited and changes to neighbouring columns stop inference',async () => {
  const file = path.join(await fs.mkdtemp(path.join(os.tmpdir(),'rows-')),'items.tsv');
  await fs.writeFile(file,'a\t1\nb\t2\nc\t3');
  const before = await readRows(file);
  await fs.writeFile(file,'a\t1\tA\nb\t2\tB\nc\t3');
  const after = await readRows(file);
  assert.deepEqual(delta(before,after,2),[{i:0,after:'A'},{i:1,after:'B'}]);
  assert.throws(() => delta(before,after,1));
  assert.deepEqual(table('"a,b",1\n"b""c",2\nd,3',true),[['a,b','1'],['b"c','2'],['d','3']]);
  assert.throws(() => table('"a,b\nc",1\nd,2\ne,3',true));
});
test('two real manual moves, a collision and one undo without replacing files',async (t) => {
  // He refuses to work within AppData, where Windows keeps its folder for temporary files.
  const home = path.join(__dirname,'..','test-output');
  await fs.mkdir(home,{recursive:true});
  const root = await fs.mkdtemp(path.join(home,'patterns-'));
  t.after(() => fs.rm(root,{recursive:true,force:true}));
  await fs.mkdir(path.join(root,'Text'));
  for (const n of ['a','b','c','d','e']) await fs.writeFile(path.join(root,n+'.txt'),n);
  const f = await folder(root);
  for (const n of ['a.txt','b.txt']) await fs.rename(path.join(root,n),path.join(root,'Text',n));
  const edits = await moves(f);
  const [option] = infer(f.files.map((n) => [n]),edits,true);
  const steps = option.results.map((after,i) => ({i,after})).slice(2);
  await fs.writeFile(path.join(root,'Text','d.txt'),'existing');
  const batch = await runPattern(steps,({i,after}) => transfer(f,i,after));
  assert.equal(batch.count,1);
  assert.equal(batch.stopped,3);
  assert.equal(await fs.readFile(path.join(root,'Text','d.txt'),'utf8'),'existing');
  await fs.writeFile(path.join(root,'c.txt'),'new');
  await assert.rejects(batch.undo());
  await fs.rename(path.join(root,'c.txt'),path.join(root,'spare.txt'));
  await batch.undo();
  assert.equal(batch.count,0);
  assert.equal(await fs.readFile(path.join(root,'c.txt'),'utf8'),'c');
  assert.equal(await fs.readFile(path.join(root,'Text','a.txt'),'utf8'),'a');
});
