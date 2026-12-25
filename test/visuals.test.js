'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { render } = require('../src/main/drawing');
const { compile } = require('../src/main/drawing/formula');
const { chartOf } = require('../src/main/drawing/data');
const { webPage, printPage } = require('../src/main/drawing/takeaway');
const { shelfPhrase, chartPhrase, valuePhrase } = require('../src/main/drawing/wishes');
const { Sketch } = require('../src/main/drawing/sketch');
const { rig } = require('./rig');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const words = (r) => r.scene.items.flatMap((it) => it.els.filter((e) => e.t === 'text').map((e) => e.v)).join(' ');

const NEW = {
  sankey: ['Pay -> Rent: 1200', 'Pay -> Food: 500', 'Rent -> Bills: 200'], heat: ['series: Mon, Tue, Wed', 'Ann: 1, 5, 3', 'Bo: 4, , 2'], sparks: ['Sales: 1, 4, 2, 8', 'Costs: 4, 3, 3, 1'],
  cards: ['Basic: $9, 1 user, no support', 'Pro: $29, 5 users, support', 'pick: Pro'], decide: ['Sue -> Win 30%: $90,000', 'Sue -> Lose 70%: -$20,000', 'Settle: $15,000'], layers: ['App: buttons, pages', 'Server: rules', 'Store: tables'],
  before: ['Time: 9 -> 4 days', 'Cost: $120 -> $80'], calc: ['Loan: $200,000, 50,000 - 500,000', 'Rate: 5%, 1% - 9%', '= Yearly: $Loan * Rate', 'line Yearly over Rate'], formula: ['a^2 + b^2 = c^2', 'a: one side'], code: ['let a = 1;', '', 'run(a);', 'mark 3: it runs here'],
};

test('every new kind is drawn, light and dark, without a complaint and without anything that is not a number', () => {
  for (const [kind, lines] of Object.entries(NEW)) {
    for (const dark of [false, true]) {
      const r = render(`${kind} A title`, lines, { dark });
      assert.equal(r.kind, kind);
      assert.deepEqual(r.problems, [], kind);
      assert.doesNotMatch(r.svg, /NaN|undefined|Infinity/, kind);
    }
  }
});

test('what the model writes stays text, whatever it is', () => {
  const evil = '<script>alert(1)</script><img src=x onerror=alert(1)>';
  for (const [kind, lines] of Object.entries(NEW)) {
    let svg = '';
    try {
      ({ svg } = render(`${kind} ${evil}`, [...lines, `${evil}: 5`], {}));
    } catch {} // it may be refused, but never run
    assert.doesNotMatch(svg, /<script|<img/i, kind);
  }
});

test('formulas are worked out by a small parser that knows numbers and nothing else', () => {
  assert.equal(compile('2 + 3 * a ^ 2', ['a']).run({ a: 3 }), 29);
  assert.equal(compile('-2 ^ 2', []).run({}), -4);
  for (const bad of ['process.exit()', 'constructor', 'a["b"]', 'this', '(() => 1)()', '__proto__', 'toString()']) assert.throws(() => compile(bad, ['a']).run({ a: 1 }), undefined, bad);
});

test('numbers follow a handle that is pulled, on the board and by voice', () => {
  const at = (values) => words(render('calc A loan', NEW.calc, { values }));
  assert.match(at({}), /10,000/);
  assert.match(at({ rate: 8 }), /16,000/);
  const handles = render('calc A loan', NEW.calc, {}).scene.items.filter((it) => it.knob).map((it) => it.knob);
  assert.deepEqual(valuePhrase('Bob, set the rate to 6 percent please', handles), { name: 'rate', value: 6 });
  assert.deepEqual(valuePhrase('what if the loan was 300 thousand?', handles), { name: 'loan', value: 300000 });
  for (const no of ['set the rate to 60', 'set the volume to 6', 'make it bigger', 'change the rate', 'set the title to 6 loans']) assert.equal(valuePhrase(no, handles), null, no);
  assert.doesNotMatch(words(render('calc A loan', NEW.calc, { still: true })), /handle/, 'on paper nothing can be pulled');
});

test('a sketch redraws at once while a handle is pulled, and forgets it with the next diagram', () => {
  const shown = [];
  let pull;
  const s = new Sketch({ show: (x) => shown.push(x), current: () => shown.at(-1), onValue: (fn) => (pull = fn) });
  s.begin('calc A loan');
  NEW.calc.forEach((l) => s.add(l));
  s.finish();
  pull({ id: shown[0].id, name: 'rate', value: 8 });
  assert.ok(shown[1].live && shown[1].id === shown[0].id && /16,000/.test(shown[1].svg));
  assert.doesNotMatch(shown[1].pages({ still: true })[0].svg, /handle/);
  s.begin('calc Another');
  NEW.calc.forEach((l) => s.add(l));
  s.finish();
  assert.match(shown.at(-1).svg, /10,000/);
});

const day = (i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10);
test('a table becomes the chart that shows it best, and what stands out is true', () => {
  const sheet = chartOf('Sales\t\t\nMonth\tRevenue\tCosts\nJan\t$12,000\t$9,000\nFeb\t$13,400\t$9,100\nMar\t$9,800\t$9,300\nApr\t$15,900\t$9,900\nTotal\t$51,100\t$37,300');
  assert.equal(sheet.head, 'line Sales');
  assert.equal(chartOf('Month\tRevenue\tCosts\nJan\t1\t2\nFeb\t2\t2\nMar\t3\t2').head, 'line Revenue and Costs by month');
  assert.ok(!sheet.lines.some((l) => /Total/.test(l)), 'a sum is not a month');
  assert.match(sheet.says, /up 33% from Jan to Apr.*\$15,900/);
  const euro = chartOf('Land;Umsatz\nDeutschland;1.234,50 €\nFrankreich;980,00 €\nItalien;-20,10 €\n');
  assert.deepEqual([euro.kind, euro.lines[0]], ['bar', 'Deutschland: 1234.5 €']);
  assert.match(euro.says, /Deutschland is highest.*Italien is lowest with -20\.1/);
  const csv = chartOf(`Order ID,Date,Region,Amount\n${Array.from({ length: 200 }, (_, i) => `${1000 + i},${day(i)},North,100`).join('\n')}`);
  assert.deepEqual([csv.kind, csv.lines[0], csv.lines.length], ['line', 'Jan: 3100', 6]);
  assert.match(csv.says, /Jul is left out, as it is not complete/);
  assert.equal(chartOf('| Drink | Share |\n|---|---|\n| Tea | 62% |\n| Coffee | 30% |\n| Milk | 8% |').kind, 'donut');
  assert.match(chartOf(`City,People\n${'ABCDEFGHI'.split('').map((c, i) => `"${c}, x",${c === 'D' ? 90000 : 1000 + i * 31}`).join('\n')}`).says, /D x is highest with 90,000/);
  assert.equal(chartOf('Name\tStatus\nA\tOpen\nB\tDone\nC\tOpen').lines[0], 'Open: 2', 'words are counted');
  assert.equal(chartOf('Country\t2021\t2022\t2023\nSpain\t10\t12\t15\nPeru\t4\t4\t9').lines[1], '2021: 10, 4');
  assert.throws(() => chartOf('Dear Tom,\nthank you, very much, for this.\nBest, Anna'), /not a table/);
  assert.throws(() => chartOf('A\tB\nx\ty\nx2\ty2'), /no numbers/);
  for (const made of [sheet, euro, csv]) assert.deepEqual(render(made.head, made.lines, {}).problems, []);
});

test('a sheet is charted without its cells going to the model, and Bob says what stands out', async (t) => {
  const r = rig(t), shown = [];
  r.agent.sketch = new Sketch({ show: (x) => shown.push(x), current: () => shown.at(-1) });
  r.agent.copyAll = async () => 'Month\tSecret figure\nJan\t12\nFeb\t24\nMar\t36';
  r.script.push({ text: 'diagram data\n' });
  r.talk.submit('chart this table');
  for (let i = 0; i < 100 && (r.agent.running || !shown.length); i++) await sleep(30);
  assert.equal(r.requests.length, 1);
  assert.doesNotMatch(JSON.stringify(r.requests), /Secret figure/);
  assert.match(shown.at(-1).source, /^diagram line /);
  assert.match(JSON.stringify(r.agent.history), /3 times as much in Mar as in Jan/);
});

test('sentences about boards and copied tables, and those that only sound like it', () => {
  assert.deepEqual(shelfPhrase('Show me my boards'), { title: '' });
  assert.deepEqual(shelfPhrase('bring back the heat pump board'), { title: 'heat pump' });
  for (const no of ['open the jira board', 'show me the document', 'open my boards folder', 'bring back the last tab']) assert.equal(shelfPhrase(no), null, no);
  assert.deepEqual(chartPhrase('make a bar chart of what I copied'), { kind: 'bar', sure: true });
  for (const no of ['make a chart of our sales', 'chart this', 'copy the chart']) assert.equal(chartPhrase(no), null, no);
});

test('a board saved as a page holds everything, loads nothing, and nothing written in it can run', () => {
  const evil = '</script><script>alert(1)</script>', r = render('calc Loan', NEW.calc, {});
  const page = webPage({ title: evil, talks: true, source: `diagram calc ${evil}`, pages: [{ scene: r.scene, svg: r.svg, text: evil, marks: [], title: evil }] }, 'AAAA');
  const scripts = page.match(/<script[^>]*>/g);
  assert.deepEqual(scripts, ['<script type="application/json" id="data">', '<script>']);
  assert.equal(page.match(/<\/script/g).length, 2);
  assert.match(page, /default-src 'none'; script-src 'sha256-/);
  assert.doesNotMatch(page.replace(/http:\/\/www\.w3\.org\/\S+/g, ''), /https?:\/\/|@import|src="/);
  const code = page.slice(page.lastIndexOf('<script>') + 8, page.lastIndexOf('</script>'));
  const hash = require('node:crypto').createHash('sha256').update(code).digest('base64');
  assert.ok(page.includes(`'sha256-${hash}'`), 'the one script that may run is this one');
  assert.doesNotThrow(() => new (require('node:vm').Script)(code));
  assert.doesNotMatch(printPage({ title: evil, pages: [{ svg: r.svg, text: evil }] }, 'AAAA'), /<script/);
  const small = webPage({ title: 'x', pages: [{ scene: render('bar A', ['a: 1', 'b: 2'], {}).scene }] }, 'AAAA');
  assert.ok(small.length < 60000, `${small.length}: the code that draws goes along only when there are handles`);
});

test('boards are kept on this computer only, forty at most, once each, and can be opened and forgotten', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-shelf-')), heard = {}, opened = [], told = [];
  t.after(() => fs.rmSync(dir, { recursive: true }));
  let done;
  const board = { onDone: (fn) => (done = fn), listen: (n, fn) => (heard[n] = fn), current: () => ({ id: 'now' }), tell: (c, d) => told.push(d), font: () => 'AAAA', show: (x) => opened.push(x), handles: () => [] };
  const make = () => require('../src/main/parts/shelf')({ app: { getPath: () => dir }, agent: {}, talk: {}, parts: { canvas: board } });
  let shelf = make();
  for (let i = 0; i < 45; i++) done({ id: `d${i}`, kind: 'diagram', title: `Board ${i}`, source: `diagram bar B${i}\n| a: ${i}`, svg: '<svg/>' });
  done({ id: 'again', kind: 'diagram', title: 'Board 44', source: 'diagram bar B44\n| a: 44', svg: '<svg x="1"/>' });
  done({ id: 'p', kind: 'picture', title: 'A cat', source: 'cat', svg: '<svg/>' });
  done({ id: 's', kind: 'diagram', title: 'Their screen', source: 'diagram shot Their screen\n| 1 1: x', svg: '<svg/>' });
  let list = await shelf.list();
  assert.deepEqual([list.length, list[0].title, list.at(-1).title], [40, 'Board 44', 'Board 5']);
  assert.equal(fs.readdirSync(path.join(dir, 'boards')).length, 40);
  if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(dir, 'boards', `${list[0].id}.json`)).mode & 0o77, 0, 'for no one else to read');
  fs.writeFileSync(path.join(dir, 'boards', 'damaged1.json'), '{');
  shelf = make(); // Bob starts again
  list = await shelf.list();
  assert.equal(list.length, 40);
  await heard.shelf({ name: 'open', id: list[1].id });
  assert.equal(opened.at(-1).title, 'Board 43');
  await heard.shelf({ name: 'forget', id: list[1].id });
  await heard.shelf({ name: 'forget', id: '../settings' });
  assert.equal((await shelf.list()).length, 39);
  await heard.shelf({ name: 'clear' });
  assert.deepEqual(await shelf.list(), []);
});

test('the notes on the richer kinds are short, and what they show can be drawn', () => {
  const { section, when } = require('../src/main/packs/pictures');
  assert.ok(section.trim().split(/\s+/).filter((w) => w !== '|').length < 70);
  for (const l of section.split('\n')) {
    const m = /^(?:heat, sparks, layers, )?(\w+): \| (.*)$/.exec(l);
    if (!m || m[1] === 'shot') continue;
    assert.deepEqual(render(`${m[1]} T`, m[1] === 'calc' ? ['Loan: 1000', ...m[2].split(/\s+\| /)] : m[1] === 'cards' ? [m[2], 'Pro: $20, 5 users'] : m[1] === 'decide' ? [m[2], 'Sue -> Lose 70%: $0', 'Settle: $9,000'] : m[2].split(/\s+\| /), {}).problems, [], l);
  }
  assert.match('chart this spreadsheet', when);
  assert.match('what if I repay the loan in ten years', when);
  assert.doesNotMatch('open the window', when);
});

test('a sheet becomes a waterfall in its own order, with what was spent taken off, and a sentence that is true', () => {
  const { chartPhrase } = require('../src/main/drawing/wishes'), { boardPhrase } = require('../src/main/drawing/phrases');
  assert.equal(chartPhrase('make a waterfall chart of what I copied').kind, 'waterfall');
  assert.deepEqual(boardPhrase('make it a waterfall chart', { fresh: true }), { act: 'kind', arg: 'waterfall' });
  // Costs written without a minus: the total at the foot says that they go off.
  const spent = chartOf('Item\tAmount\nIncome\t3,000 €\nRent\t1,200 €\nFood\t450 €\nTotal\t1,350 €', { kind: 'waterfall' });
  assert.deepEqual([spent.kind, spent.lines], ['waterfall', ['Income: 3000 €', 'Rent: -1200 €', 'Food: -450 €', 'Total: 1350 €']]);
  assert.equal(spent.says, 'Income is 3,000 € and ends at 1,350 €. Rent takes the most, 1,200 €.');
  // Nobody writes a plus into a sheet, and there may be no total.
  const bridge = chartOf('Step\tProfit\n2023\t$420\nPrice\t$110\nWages\t-$90\nVolume\t$60', { kind: 'waterfall' });
  assert.deepEqual(bridge.lines, ['2023: $420', 'Price: +$110', 'Wages: -$90', 'Volume: +$60']);
  for (const made of [spent, bridge]) assert.deepEqual(render(made.head, made.lines).problems, []);
  // In every other chart a total is still no bar beside its own parts.
  assert.ok(!chartOf('Item\tAmount\nRent\t1200\nFood\t450\nTotal\t1650', { kind: 'bar' }).lines.join().includes('Total'));
});

test('a sheet is read as it is meant: losses in brackets, sizes in several units, 1.2M beside 900K, and times', () => {
  const made = (t) => chartOf(t, {}), says = (t) => made(t).says;
  assert.equal(says('File\tSize\nA\t500 MB\nB\t2 GB\nC\t1.5 GB'), 'B is highest with 2 GB, 50% of the whole. A is lowest with 0.5 GB.'); // it was "A with 500 MB, 99% of the whole"
  assert.match(says('City\tVisitors\nParis\t1.2M\nRome\t900K'), /^Paris is highest with 1\.2 million/); // it was Rome
  assert.deepEqual(made('Item\tProfit\nShop\t $ (1,200.00)\nWeb\t $ 900.00 \nFair\t $ (300.00)\nBox\t $ -   ').lines, ['Web: $900', 'Fair: -$300', 'Shop: -$1200', 'Box: –']); // as Excel copies an account
  assert.deepEqual(made('Trip\tTook\nBerlin\t3h 20m\nParis\t5h\nRome\t45 min').lines, ['Paris: 5 h', 'Berlin: 3 h 20 min', 'Rome: 45 min']);
  assert.match(says('Lap\tDuration\nOne\t0:45\nTwo\t1:10\nThree\t0:58'), /^Two is highest with 1:10/);
  // Times of the day are no amounts, and kilometres are not compared with hours.
  assert.throws(() => made('Shift\tStart\nAnna\t9:00\nBen\t13:30'), /no numbers/);
  assert.throws(() => made('Thing\tValue\nA\t5 km\nB\t3 h'), /different units/);
  assert.deepEqual(made('T\tLength\nA\t5 m\nB\t12 m').lines, ['B: 12 m', 'A: 5 m']); // metres, not millions
});
