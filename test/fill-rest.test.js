'use strict';
// "Fill in the rest": reading a list out of a file as one sees it, filling it while they type, and putting the column back
// without touching anything else. Files are real, Excel itself is a stand-in (./pretend-office.js).
require('./own-home');
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { EventEmitter } = require('node:events');
const lists = require('../src/main/daily/list-file'), { Filling } = require('../src/main/daily/filling'), { infer } = require('../src/main/daily/pattern');
const { book } = require('../src/main/rules/pages'), { Journal } = require('../src/main/undo/journal'), { Back } = require('../src/main/undo/back');
const { perform } = require('../src/main/office/jobs'), { PretendCom, excel } = require('./pretend-office');
const xlsx = require('./pretend-list'), part = require('../src/main/parts/finish');

const PEOPLE = ['Ana Ruiz','Tom Berg','Lea Kim','Noah Stone','Mia Rossi','Cher'], CITIES = ['Madrid','Oslo','Seoul','Denver','Rome','Paris'];
const GUESTS = [['Name','City','Arrives','Nights'], ...PEOPLE.map((n,i) => [n,CITIES[i],{ d:46388 + i },1 + i])];
const temp = (t) => { const dir = fs.mkdtempSync(path.join(os.homedir(),'fill-')); t.after(() => fs.rmSync(dir,{ recursive:true, force:true })); return dir; };
/** The part as Bob starts it, with a real journal behind it. */
function bob(t,dir,more = {}) {
  let actions, voice, clip = '';
  const win = Object.assign(new EventEmitter(),{ isVisible:() => true, isFocused:() => true }), journal = new Journal(path.join(dir,'history')), asked = [], opened = [];
  const ctx = { app:{ getPath:() => dir }, onQuit:() => {}, home:{ window:() => win, page:(_,h) => { actions = h; }, tell(){}, open:(p) => opened.push(p) }, talk:{ use:(v) => { voice = v; }, addCost(){} }, clipboard:{ writeText:(s) => { clip = s; } },
    electron:{ dialog:{}, safeStorage:{ isEncryptionAvailable:() => true, encryptString:(s) => Buffer.from(s).reverse(), decryptString:(b) => Buffer.from(b).reverse().toString() } }, settings:{ key:() => 'fixture', get:() => '' },
    agent:{ spent:0, limit:1, thrift:{ pick:() => ({}), cost:() => 0 }, socket:{ once:async (body) => { asked.push(body.input[0].content[0].text); return { output:[{ type:'message', content:[{ text:JSON.stringify({ rule:{ op:'none' } }) }] }] }; } } },
    parts:{ undo:{ inside:{ journal, current:() => null } }, ...more } };
  const api = part(ctx,{ save_ms:1 }), id = actions.enter();
  let s;
  const call = async (key,data) => { const out = await actions[key]({ id, data:data && typeof data === 'object' ? { revision:s?.revision, ...data } : data ?? { revision:s?.revision } }); if (out?.look) s = { ...s, ...out }; else if (out && typeof out === 'object') s = out; return out; };
  const type = (...texts) => call('fill',{ changes:texts.map((after,i) => (Array.isArray(after) ? { i:after[0], after:after[1] } : { i, after })) });
  return { ctx, api, call, type, journal, asked, opened, voice:(text,info) => voice.match(text,info), state:() => s, clip:() => clip, values:() => s.look.cells.map(([v]) => v), leave:() => actions.leave(id) };
}

test('An Excel list is read as one sees it: the title above it is no row, days are days, and hidden things stay out', async (t) => {
  const dir = temp(t), file = path.join(dir,'Guests.xlsx');
  fs.writeFileSync(file,xlsx(GUESTS,{ title:'Summer party' }));
  const got = await lists.read(file);
  assert.deepEqual([got.sheet,got.sheets,got.top,got.left,got.below],['Guests',['Guests','Budget'],3,0,0]);
  assert.deepEqual(got.rows.slice(0,2),[['Name','City','Arrives','Nights'],['Ana Ruiz','Madrid','1/1/2027','1']]);
  assert.equal(lists.headed(got.rows),true);
  assert.deepEqual((await lists.read(file,'Budget')).rows,[['1','2'],['1','4'],['3','5']]);
  assert.equal(lists.headed([['1','2'],['1','4'],['3','5']]),false);
  fs.writeFileSync(path.join(dir,'old.xls'),'x');
  await assert.rejects(lists.read(path.join(dir,'old.xls')),/Save it as \.xlsx/);
  fs.writeFileSync(path.join(dir,'broken.xlsx'),'PK nothing');
  await assert.rejects(lists.read(path.join(dir,'broken.xlsx')),/damaged|password/);
});

test('A column out of two rows goes into the Excel file; all the rest of the file stays as it was, and Undo gives the very same file back', async (t) => {
  const dir = temp(t), file = path.join(dir,'Guests.xlsx'), b = bob(t,dir), was = xlsx(GUESTS,{ title:'Summer party' });
  fs.writeFileSync(file,was);
  await b.call('open',file);
  assert.deepEqual([b.state().title,b.state().heads,b.state().target,b.state().first],['Guests.xlsx',true,4,4]);
  await b.type('Ruiz, Ana');
  assert.deepEqual(b.values(),['Ruiz, Ana','','','','',''],'one row says nothing yet');
  await b.type('Ruiz, Ana','Berg, Tom');
  assert.deepEqual(b.values(),['Ruiz, Ana','Berg, Tom','Kim, Lea','Stone, Noah','Rossi, Mia',''],'one word has no last name, and is theirs to write');
  assert.deepEqual(b.state().look.left,[5]);
  assert.ok(fs.readFileSync(file).equals(was),'nothing is written before they have pressed');
  await b.call('name',{ text:'Tag & <b>' });
  await b.call('put');
  assert.deepEqual([b.state().done,b.state().target,b.state().names.at(-1)],[{ count:5, open:1 },4,'Tag & <b>']);
  const now = book(fs.readFileSync(file)), old = book(was), sheet = 'xl/worksheets/sheet1.xml';
  for (const name of old.names) if (name !== sheet) assert.equal(now.get(name),old.get(name),name);
  const bare = (xml) => xml.replace(/<c r="E\d+"[^>]*>.*?<\/c>/g,'').replace(/<cols>.*?<\/cols>/,'').replace(/ spans="[^"]*"/g,'').replace(/<dimension[^>]*>/,'');
  assert.equal(bare(now.get(sheet)),bare(old.get(sheet)));
  assert.match(now.get(sheet),/<c r="E3" s="1" t="inlineStr"><is><t xml:space="preserve">Tag &amp; &lt;b&gt;<\/t>/,'the heading looks like the one beside it');
  assert.doesNotMatch(now.get(sheet),/r="E9"/);
  assert.deepEqual((await lists.read(file)).rows.map((r) => r[4]),['Tag & <b>','Ruiz, Ana','Berg, Tom','Kim, Lea','Stone, Noah','Rossi, Mia','']);
  // The row that stayed open can be done afterwards.
  await b.type([5,'Cher']);
  await b.call('put');
  assert.equal((await lists.read(file)).rows[6][4],'Cher');
  await b.call('undo');
  assert.equal((await lists.read(file)).rows[6][4],'');
  // The first one is on the History page, and goes back from there to the last byte.
  assert.deepEqual(b.journal.jobs.map((j) => [j.text,j.said,!!j.undone]),[['Fill in the rest of Guests.xlsx','I filled in a column of Guests.xlsx.',true],['Fill in the rest of Guests.xlsx','I filled in a column of Guests.xlsx.',false]]);
  const back = await new Back(b.journal).run(b.journal.jobs[1]);
  assert.deepEqual([back.does.length,back.left],[1,[]]);
  assert.ok(fs.readFileSync(file).equals(was));
});

test('Undo right away brings back the same bytes, and leaves a file alone that has been changed since', async (t) => {
  const dir = temp(t), file = path.join(dir,'Guests.xlsx'), b = bob(t,dir), was = xlsx(GUESTS);
  fs.writeFileSync(file,was);
  await b.call('open',file);
  await b.type('MADRID','OSLO');
  await b.call('put');
  assert.ok(!fs.readFileSync(file).equals(was));
  await b.call('undo');
  assert.ok(fs.readFileSync(file).equals(was));
  assert.deepEqual(b.values().slice(0,3),['MADRID','OSLO','SEOUL'],'and the list is as it was before the press');
  await b.call('put');
  fs.writeFileSync(file,xlsx(GUESTS.slice(0,4)));
  const theirs = fs.readFileSync(file);
  await assert.rejects(b.call('undo'),/changed since/);
  assert.ok(fs.readFileSync(file).equals(theirs));
});

test('A filled cell is never written over, a protected sheet and a changed list are refused, and the file stays whole', async (t) => {
  const dir = temp(t), file = path.join(dir,'Guests.xlsx'), b = bob(t,dir);
  fs.writeFileSync(file,xlsx(GUESTS));
  await b.call('open',file);
  await b.type('MADRID','OSLO');
  const more = xlsx([['Name','City','Arrives','Nights','Table'],...GUESTS.slice(1).map((r) => [...r,'7'])]);
  fs.writeFileSync(file,more);
  await assert.rejects(b.call('put'),/Cell E1 has something in it now|has something in it now/);
  assert.ok(fs.readFileSync(file).equals(more));
  const fewer = xlsx([GUESTS[0],...GUESTS.slice(2),GUESTS[1]]);
  fs.writeFileSync(file,fewer);
  await assert.rejects(b.call('put'),/changed since I opened it/,'the same number of rows in another order');
  assert.ok(fs.readFileSync(file).equals(fewer));
  const shut = xlsx(GUESTS,{ protect:true });
  fs.writeFileSync(file,shut);
  await b.call('open',file);
  await b.type('MADRID','OSLO');
  await assert.rejects(b.call('put'),/protected/);
  assert.ok(fs.readFileSync(file).equals(shut));
  assert.deepEqual(fs.readdirSync(dir).filter((n) => /\.tmp$/.test(n)),[]);
  assert.equal(b.journal.jobs.length,0,'what did not happen is not in the history');
});

test('A CSV keeps its separator, its quotes, its line ends and its letters; only the new column is added', async (t) => {
  const dir = temp(t), file = path.join(dir,'items.csv'), b = bob(t,dir);
  const text = '\ufeffItem;Price;Note\r\n"Tea; green";4,50;"a ""b"""\r\nSoap;2,00;\r\nMilk;1,25;x\r\nRice;3,10;y\r\n';
  fs.writeFileSync(file,text);
  await b.call('open',file);
  assert.deepEqual([b.state().names,b.state().rows[0]],[['Item','Price','Note'],['Tea; green','4,50','a "b"']]);
  await b.call('aim',{ col:3 });
  await b.call('name',{ text:'Label' });
  await b.type('Tea; green (4,50)','Soap (2,00)');
  await b.call('put');
  assert.equal(fs.readFileSync(file,'utf8'),'\ufeffItem;Price;Note;Label\r\n"Tea; green";4,50;"a ""b""";"Tea; green (4,50)"\r\nSoap;2,00;;Soap (2,00)\r\nMilk;1,25;x;Milk (1,25)\r\nRice;3,10;y;Rice (3,10)\r\n');
  await b.call('undo');
  assert.equal(fs.readFileSync(file,'utf8'),text);
  // Old letters of Windows stay what they are, and a formula stays words.
  const old = path.join(dir,'old.csv');
  fs.writeFileSync(old,Buffer.from('Zoë,x\nJosé,y\nAna,z\n','latin1'));
  const job = await lists.filled(old,{ col:2, width:2, cells:new Map([[1,'=1+1'],[2,'Noël'],[3,'-3']]) });
  assert.equal(job.data.toString('latin1'),"Zoë,x,'=1+1\nJosé,y,Noël\nAna,z,-3\n");
  assert.equal(lists.quoted('-5+cmd',','),"'-5+cmd");
});

test('Somebody who has filled in two rows in the file already gets the rest at once', () => {
  const rows = [['First','Last','Mail'],['Ana','Ruiz','ana@x.example'],['Tom','Berg','tom@x.example'],['Lea','Kim',''],['Jo','Park',''],['Ida','Lund','']];
  const it = new Filling({ rows });
  assert.deepEqual([it.heads,it.target],[true,2]);
  assert.deepEqual(it.look().cells.map(([v,by]) => v + ' ' + by),['ana@x.example had','tom@x.example had','lea@x.example guess','jo@x.example guess','ida@x.example guess']);
  assert.deepEqual([...it.result().keys()],[2,3,4],'what stood there is not written again');
  assert.throws(() => it.aim(0),/new column or one with gaps/);
});

test('Two meanings are a question, one odd row stays theirs, and a rule that fits nothing is not guessed', () => {
  const rows = ['Ana Ruiz','Tom Berg','Lea M Kim','Cher','Mia Rossi'].map((s) => [s]), mail = (s) => s + '@x.example';
  const it = new Filling({ rows, heads:false });
  it.type([{ i:0, after:mail('aruiz') },{ i:1, after:mail('tberg') }]);
  let s = it.look();
  assert.deepEqual(s.question,{ i:2, choices:[mail('lm'),mail('lkim')] });
  assert.deepEqual(s.cells[2],['',''],'before they have chosen, nothing stands there');
  it.type([{ i:0, after:mail('aruiz') },{ i:1, after:mail('tberg') },{ i:2, after:mail('lkim') }]);
  s = it.look();
  assert.deepEqual([s.question,s.cells[4]],[null,[mail('mrossi'),'guess']]);
  // The odd one.
  it.type([{ i:0, after:'ANA RUIZ' },{ i:1, after:'TOM BERG' },{ i:3, after:'(the singer)' }]);
  s = it.look();
  assert.deepEqual([s.alone,s.cells[3],s.cells[4]],[[3],['(the singer)','typed'],['MIA ROSSI','guess']]);
  // Nothing fits.
  it.type([{ i:0, after:'blue' },{ i:1, after:'by the door' }]);
  s = it.look();
  assert.deepEqual([s.unknown,s.count,s.label],[true,0,'']);
});

test('Days that can be read in two ways are asked about, and a 13th settles it', () => {
  const look = (...days) => new Filling({ rows:[['Date'],...days.map((d) => [d])], heads:true, target:1, typed:[[0,'2026-01-01'],[1,'2026-02-02']] }).look();
  assert.deepEqual(look('01/01/2026','02/02/2026','13/02/2026','25/12/2026').cells.map(([v]) => v),['2026-01-01','2026-02-02','2026-02-13','2026-12-25']);
  assert.deepEqual(look('01/01/2026','02/02/2026','03/04/2026','25/12/2026').question,{ i:2, choices:['2026-03-04','2026-04-03'] });
  // Neither way reads both of them, so nobody is told a day that may be wrong.
  assert.deepEqual(look('01/01/2026','02/02/2026','13/02/2026','12/25/2026').cells.slice(2).map(([v]) => v),['','']);
  // And he says which two do not go together.
  assert.deepEqual(look('01/01/2026','02/02/2026','13/02/2026','12/25/2026').mixed,['13/02/2026','12/25/2026']);
  const chosen = new Filling({ rows:[['Date'],['13/02/2026'],['03/04/2026'],['12/25/2026']], heads:true, target:1, typed:[[0,'2026-02-13'],[1,'2026-04-03']] }).look();
  assert.deepEqual([chosen.left,chosen.mixed],[[2],['13/02/2026','12/25/2026']]);
  for (const days of [['01/01/2026','02/02/2026','13/02/2026',''],['01/01/2026','02/02/2026','12/25/2026','soon'],['01/01/2026','02/02/2026','13/02/2026','25/12/2026']]) assert.equal(look(...days).mixed,null,days.join());
});

test('Per cent are parts of a hundred when they are multiplied, taken off or worked out', () => {
  const third = (heads,rows,typed) => new Filling({ rows:[heads,...rows], heads:true, target:heads.length, typed:typed.map((v,i) => [i,v]) }).look().cells.at(-1)[0];
  const net = [['200','10%'],['300','20%'],['100','15%'],['50','8%']];
  assert.equal(third(['Net','Tax'],net,['20','60','15']),'4');
  assert.equal(third(['Net','Tax'],net,['220','360','115']),'54');
  assert.equal(third(['Net','Off'],net,['180','240','85']),'46');
  assert.equal(third(['Done','All'],[['50','200'],['30','40'],['1','5'],['1','8']],['25%','75%','20%']),'13%');
  assert.equal(third(['Rate','Of'],[['10%','50%'],['20%','40%'],['50%','50%'],['8%','50%']],['5%','8%','25%']),'4%');
  assert.equal(third(['Rate'],[['10%'],['20%'],['50%'],['8%']],['20%','40%','100%']),'16%');
  assert.equal(third(['Rate'],[['10%'],['20%'],['50%'],['8%']],['15%','25%','55%']),'13%');
});

test('Parts of several cells are put together, and money is multiplied', () => {
  const first = (rows,ex,names) => infer(rows.map((s) => s.split('|')),ex.map((after,i) => ({ i, after })),false,null,names).map((o) => o.results.slice(ex.length));
  assert.deepEqual(first(['Ana|Ruiz','Tom|Berg','Lea|Kim','Jo Ann|de Vries'],['ana.ruiz@x.example','tom.berg@x.example'],['First','Last']),[['lea.kim@x.example',null]],'an address has no spaces');
  assert.deepEqual(first(['Berlin|2024|7','Oslo|2025|12','Rome|2025|3'],['BER-2024-7','OSL-2025-12']),[['ROM-2025-3']]);
  assert.deepEqual(first(['3|4.50','5|2.00','7|1.25'],['13.50','10.00'],['Qty','Price']),[['8.75']]);
  assert.deepEqual(first(['100|a','250|b','80|c'],['119.00','297.50']),[['95.20']]);
  assert.deepEqual(first(['Ana Ruiz|x','Tom Berg|y','Noah Stone|z'],['Ruiz, Ana','Berg, Tom']),[['Stone, Noah']],'“Ana” is the word, not three letters');
  const label = infer([['3','4.50'],['5','2.00'],['7','1.25']],[{ i:0, after:'13.50' },{ i:1, after:'10.00' }],false,null,['Qty','Price'])[0].label;
  assert.equal(label,'Qty × Price');
  const many = Array.from({ length:5000 },(_,i) => ['Name' + i + ' Family' + (i % 97),'City' + (i % 50)]), from = Date.now();
  assert.equal(infer(many,[{ i:0, after:'Family0 (City0)' },{ i:1, after:'Family1 (City1)' }]).length,1);
  assert.ok(Date.now() - from < 4000,'five thousand rows while they type');
});

test('The list is kept encrypted until it is cleared, an example is not, and “delete” finds it', async (t) => {
  const dir = temp(t), b = bob(t,dir), later = () => new Promise((r) => setTimeout(r,30));
  await b.call('example');
  assert.deepEqual(b.state().look.cells[2],['lea.kim@example.com','guess']);
  await later();
  assert.deepEqual(b.api.list(),[]);
  await b.call('load','Ana Ruiz\nTom Berg\nLea Kim\nMia Rossi');
  await b.type('ANA RUIZ','TOM BERG');
  await later();
  assert.equal(b.api.list().length,1);
  const files = fs.readdirSync(dir,{ recursive:true }).map((f) => path.join(dir,f)).filter((f) => fs.statSync(f).isFile());
  assert.ok(files.length && files.every((f) => !fs.readFileSync(f).includes('Berg')),'no name can be read on the disk');
  const again = bob(t,dir);
  assert.deepEqual((await again.call('view')).look.cells.map(([v]) => v),['ANA RUIZ','TOM BERG','LEA KIM','MIA ROSSI'],'after a new start it is where they were');
  const { id } = again.api.list()[0];
  again.api.drop(id);
  assert.deepEqual([again.api.list(),(await again.call('view')).rows],[[],undefined]);
  await b.call('load','a\nb\nc\nd');
  await b.call('clear');
  await later();
  assert.deepEqual(b.api.list(),[]);
});

/** Excel with a list open, reached the way that the office part reaches it. */
function withExcel(rows) {
  const app = excel(), wb = app.open(rows,'Guests.xlsx','C:\\Docs'), com = new PretendCom({ excel:app });
  const office = { can:() => true, front:() => 'excel', now:null, jobs:[], async ask(key,what,args,{ doc } = {}) { office.jobs.push([what,args.at]); return structuredClone(perform(com,structuredClone({ app:key, do:what, args, doc }))); } };
  return { sheet:wb.front, wb, office };
}
test('What is selected in Excel is read in full, filled in there, and taken out again', async (t) => {
  const names = Array.from({ length:210 },(_,i) => [`Name${i} Family${i % 7}`,'Town' + (i % 9)]), x = withExcel([['Who','Town'],...names]), dir = temp(t), b = bob(t,dir,{ office:{ inside:{ office:x.office } } });
  await b.call('excel');
  assert.deepEqual([b.state().kind,b.state().rows.length,b.state().rows[209],b.state().names],['excel',210,names[209],['Who','Town']],'eighty rows at a time make all of them');
  await b.call('name',{ text:'Tag' });
  await b.type('Family0, Name0','Family1, Name1');
  await b.call('put');
  assert.deepEqual(b.state().done,{ count:210, open:0 });
  assert.deepEqual([x.sheet.Range('C1').Value,x.sheet.Range('C2').Value,x.sheet.Range('C211').Value],['Tag','Family0, Name0','Family6, Name209']);
  await b.call('undo');
  assert.equal(x.sheet.Range('C2').Value ?? '','');
  // Meanwhile somebody has written there.
  x.sheet.Range('C5').Formula = 'mine';
  await assert.rejects(b.call('put'),/something in that column/);
  assert.equal(x.sheet.Range('C5').Value,'mine');
  assert.equal(x.sheet.Range('C2').Value ?? '','');
});

test('The words that open it, and what has nothing to do with it', async (t) => {
  const dir = temp(t), b = bob(t,dir), x = withExcel([['Who'],['Ana Ruiz'],['Tom Berg'],['Lea Kim']]);
  assert.match(b.voice('Finish it').run().answer,/Do the first two rows/);
  assert.deepEqual(b.opened,['finish']);
  assert.ok(b.voice('Fill in the rest of the list'));
  assert.ok(b.voice('Can you fill in the rest of this column for me?'));
  for (const s of ['fill in the rest','finish the rest','fill in the rest of the form','complete the rest of my homework']) assert.equal(b.voice(s),undefined,s + ': no list anywhere');
  const e = bob(t,temp(t),{ office:{ inside:{ office:x.office } } });
  assert.match(e.voice('fill in the rest').run().answer,/reading your selection/);
  assert.equal((await e.call('view')).want,'excel','the page then reads it');
  assert.equal((await e.call('view')).want,'','once');
  await b.call('example');
  assert.match(b.voice('fill in the rest').run().answer,/Look it over/);
});

test('The model gets the examples only, and what it says counts only if it gives what they wrote', async (t) => {
  const dir = temp(t), b = bob(t,dir);
  await b.call('load','red 1\nblue 2\nSECRETROW\ngreen 4');
  await b.type('apples','oranges');
  assert.equal(b.state().look.unknown,true);
  assert.deepEqual(b.state().look.share,[{ row:['red 1',''].slice(0,1), answer:'apples' },{ row:['blue 2'], answer:'oranges' }]);
  const out = await b.call('model');
  assert.equal(out.nothing,true);
  assert.doesNotMatch(b.asked.join(),/SECRETROW|green/);
  await b.call('load','password: one-two\npassword: three-four\nx\ny');
  await b.type('a','b');
  assert.deepEqual([b.state().look.share,b.state().look.secret],[null,true]);
  await assert.rejects(b.call('model'));
  assert.equal(b.asked.length,1);
});
