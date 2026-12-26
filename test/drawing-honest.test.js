'use strict';
// What a diagram says must be true: numbers against the right whole, lines that lead where they
// were said to, and pictures that mean what the words mean.
const test = require('node:test');
const assert = require('node:assert/strict');
const { render } = require('../src/main/drawing');
const { widthOf } = require('../src/main/drawing/text');
const { guessPic } = require('../src/main/drawing/pics');

const draw = (head, body, options) => render(head, body.split('\n').filter(Boolean), options);
const said = (made) => made.scene.items.flatMap((it) => it.els.filter((e) => e.t === 'text').map((e) => e.v));
const item = (made, id) => made.scene.items.find((it) => it.id === id);

test('diagrams are set in the typeface of the rest of Bob, and measured in it', () => {
  const made = draw('bar Sales', 'North: 10\nSouth: 20');
  assert.match(made.svg, /font-family="?[^"]*Onest/);
  assert.doesNotMatch(made.svg, /Nunito/);
  // The round face it had before was narrower: 832 for this one.
  assert.ok(Math.abs(widthOf('Quarterly revenue', 100, 600) - 860) < 6, widthOf('Quarterly revenue', 100, 600));
});

test('a goal in the name is the whole: 18 of 24 books are three quarters, not 18 percent', () => {
  const made = draw('progress Goals', 'Read 24 books: 18\nSave $5,000: $2,250\nRun: 72%\nSteps: 8,400');
  assert.ok(said(made).includes('18 of 24') && said(made).includes('$2,250 of $5,000') && said(made).includes('72%'), said(made).join(' | '));
  assert.ok(!said(made).includes('18%'));
  assert.match(made.problems.join(), /Steps.*of how much/, 'a number without a whole is not drawn as a full bar');
  assert.ok(!said(made).includes('100%'));
  assert.ok(said(draw('progress Year', 'Plan 2030: 40')).includes('40%'), 'a year is no goal');
});

test('percentages change in points, and more on time is good news', () => {
  const made = draw('before New process', 'On time: 71% -> 96%\nDelivery time: 9 days -> 4 days\nCost: $10 -> $5');
  assert.ok(said(made).includes('+25 pts'), said(made).join(' | '));
  assert.ok(!said(made).includes('+35%'));
  const { better } = require('../src/main/drawing/page');
  assert.equal(better('On time', 25), true);
  assert.equal(better('Delivery time', 25), false);
  assert.equal(better('Quality', -3), false);
});

test('a line says its highest, lowest and last number, none on top of another', () => {
  const made = draw('line Price, $', 'Jan: 42,580\nFeb: 61,200\nMar: 71,300\nApr: 60,600\nMay: 67,500\nJun: 62,700\nJul: 64,600\nAug: 59,000\nSep: 63,300\nOct: 70,300\nNov: 96,400\nDec: 93,400');
  for (const v of ['96,400', '93,400', '42,580']) assert.ok(said(made).includes(v), v);
  const at = (v) => made.scene.items.find((it) => it.els.some((e) => e.v === v));
  assert.ok(Math.abs(at('96,400').y - at('93,400').y) > 20);
  const dip = draw('line Visitors', 'Mon: 40\nTue: 22\nWed: 35\nThu: 41\nFri: 48');
  assert.ok(item(dip, 'p:dip') && said(dip).includes('22'));
});

test('points that lean together get a line through them, and scattered ones none', () => {
  const lean = draw('scatter Hours and score', 'x: Hours\ny: Score\nA: 2, 55\nB: 4, 62\nC: 5, 70\nD: 6, 68\nE: 8, 81\nF: 9, 85\nG: 10, 92');
  assert.ok(item(lean, 'trend'));
  const loose = draw('scatter Shoe size and score', 'x: Size\ny: Score\nA: 2, 90\nB: 4, 55\nC: 5, 85\nD: 6, 52\nE: 8, 88\nF: 9, 57\nG: 10, 84');
  assert.ok(!item(loose, 'trend'));
  assert.ok(!item(draw('scatter Few', 'x: Hours\ny: Score\nA: 2, 55\nB: 4, 62\nC: 5, 70'), 'trend'), 'three points prove nothing');
});

test('whole numbers stay whole beside a few halves', () => {
  const made = draw('stacked Hours', 'Day: Meetings, Email\nMon: 3, 1.5\nTue: 2, 1\nWed: 5, 2');
  assert.ok(said(made).includes('3') && said(made).includes('1.5') && !said(made).includes('3.0'), said(made).join(' | '));
});

test('the ends of an axis are what was written, not "Low" and "High"', () => {
  const made = draw('matrix Which first', 'x: Not urgent, Urgent\ny: Not important, Important\nTax return: 90, 90\nExercise: 20, 80');
  for (const v of ['Not urgent', 'Urgent', 'Not important', 'Important']) assert.ok(said(made).includes(v), said(made).join(' | '));
  assert.ok(!said(made).includes('Low'));
});

test('a dash between two names is a line without an arrow, and people are no parcels', () => {
  const made = draw('net Who knows whom', 'Anna - Ben: school\nAnna - Cara: work\nBen - Dan\nCara - Eve\nEve - Finn: gym');
  assert.equal(made.scene.items.filter((it) => it.id.startsWith('n:')).length, 6);
  assert.equal(made.scene.items.filter((it) => it.id.startsWith('e:')).length, 5);
  assert.ok(said(made).includes('school') && said(made).includes('gym'));
  for (const it of made.scene.items.filter((q) => q.id.startsWith('e:'))) assert.equal(it.els.length, 1, 'no arrow head');
  assert.ok(!made.scene.items.some((it) => it.els.some((e) => e.t === 'g' && e.pic)), 'no pictures for some of them only');
  // A sentence with a dash in it stays a box.
  assert.equal(draw('flow Day', 'Wake up - early -> Coffee\nCoffee -> Work').scene.items.filter((it) => it.id.startsWith('n:')).length, 3);
});

test('verbs are not taken for the things that share their letters', () => {
  assert.notEqual(guessPic('you press Enter'), 'news');
  assert.notEqual(guessPic('the page starts to load'), 'weight');
  assert.equal(guessPic('It matches'), 'check');
  assert.equal(guessPic('Press and media'), 'news');
  const code = draw('flow FizzBuzz', 'Set i = 1 -> i <= 100?\ni <= 100? yes -> Print Fizz\ni <= 100? no -> End\nPrint Fizz -> i = i + 1\ni = i + 1 -> i <= 100?');
  assert.ok(!code.scene.items.some((it) => it.els.some((e) => e.pic)), 'no printer for a line of a program');
});

test('a table brings out the best number where its name says what is good, and only there', () => {
  const good = (made) => made.scene.items.filter((it) => /^r:/.test(it.id)).flatMap((it) => it.els.filter((e) => e.t === 'text' && e.fill === made.good).map((e) => e.v));
  const { makeTheme } = require('../src/main/drawing/theme');
  const at = (head, body) => good(Object.assign(draw(head, body), { good: makeTheme({}).good }));
  assert.deepEqual(at('table Phones', ': Pixel, iPhone, Galaxy\nPrice: $799, $829, $859\nWeight: 198 g, 170 g, 162 g\nRating: 4.5, 4.7, 4.6'), ['$799', '4.7'], 'nobody said whether light is good');
  assert.deepEqual(at('table Laptops', '| Model | Price | Year\n| Air | $999 | 2024\n| XPS | $1,299 | 2023'), ['$999']);
  assert.deepEqual(at('table Same', ': A, B\nPrice: $5, $5'), [], 'a draw has no winner');
  assert.deepEqual(at('table Open', ': A, B\nPrice: $799 and up, $150 to $1,800'), [], 'ranges are not compared');
});

test('a plan over New Year goes on in the next year, begins where its work begins and shows today', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 22, 12) });
  const made = draw('gantt Launch', 'Research: Dec 1 - Dec 14\nBuild: Dec 20 - Jan 20\nLaunch: Jan 25'), x = (id) => item(made, id).x;
  assert.ok(x('b:2') > x('b:1') && x('b:1') > x('b:0'), 'the launch comes last');
  assert.ok(x('today') > x('b:1') && x('today') < x('b:2'));
  assert.ok(said(made).includes('Today, 22 Dec') && said(made).includes('1 Dec'));
  assert.ok(!item(draw('gantt Old', 'Design: Mar 1 - Mar 14\nBuild: Mar 10 - Apr 5'), 'today'));
});

test('only a process has a beginning and an end that stand out, not a thing with many parts', () => {
  const pills = (made) => made.scene.items.filter((it) => /^n:/.test(it.id) && it.els.some((e) => e.t === 'rect' && e.r === e.h / 2 && e.h > 30)).length;
  assert.equal(pills(draw('flow Refund', 'Ask -> Check\nCheck -> Pay\nPay -> Mail')), 2);
  assert.equal(pills(draw('flow Our shop', 'Browser -> Server\nServer -> Login\nServer -> Orders\nOrders -> Database\nOrders -> Payments\nOrders -> Mail\nOrders -> Stock')), 0);
});

test('the scenery of a topic steps back behind the lines of the drawing', () => {
  const { contrast, makeTheme } = require('../src/main/drawing/theme');
  for (const dark of [false, true]) {
    const made = draw('flow @tech How a website loads', 'Browser -> Server: asks\nServer -> Database', { dark });
    const back = item(made, 'back'), seen = (els, o = 1) => els.flatMap((e) => (e.t === 'g' ? seen(e.els, o * (e.o ?? 1)) : [e.stroke, e.fill].filter((c) => /^#/.test(c || '')).map((c) => makeTheme({}).mix(made.scene.paper, c, o * (e.o ?? 1)))));
    assert.ok(back.els.length > 2);
    for (const c of seen(back.els)) assert.ok(contrast(c, made.scene.paper) < 1.16, `${c} on ${made.scene.paper}`);
  }
});

test('every explained letter of a formula has its colour, also in "4ac"', () => {
  const made = draw('formula The quadratic formula', 'x = (-b + sqrt(b^2 - 4ac)) / 2a\na: before x squared\nb: before x\nc: on its own');
  const letters = (id) => item(made, id).els.map((e) => e.v);
  assert.deepEqual([letters('n:a'), letters('n:c'), letters('n:b')], [['a', 'a'], ['c'], ['b', 'b']]);
  assert.equal(item(made, 'n:ac'), undefined);
  // A word that is explained itself stays one, and so does one with other letters in it.
  assert.deepEqual(item(draw('formula Pay', 'at = a * t\nat: all of it\na: one\nt: two'), 'n:at').els.map((e) => e.v), ['at']);
  assert.ok(item(draw('formula Speed', 'speed = s / t\ns: way\nt: time'), 'n:speed'));
});

test('before and after says both numbers, and a percentage is drawn as a part of a hundred', () => {
  const made = draw('before New process', 'On time: 71% -> 96%\nDelivery time: 9 days -> 4 days');
  const bar = item(made, 'b:on time').els[0].w, whole = item(made, 'g:on time').els[0].w;
  assert.ok(Math.abs(bar / whole - 0.96) < 0.005, `${bar} of ${whole}`);
  assert.ok(item(made, 'v:delivery time').els.some((e) => e.v === 'was 9 days'));
});

test('a share is written into the ring only where the ring is wide enough for it', () => {
  const inRing = (made) => made.scene.items.filter((it) => /^s:/.test(it.id)).flatMap((it) => it.els.filter((e) => e.t === 'text')).length;
  assert.equal(inRing(draw('donut Beans', 'Arabica: 60%\nRobusta: 40%')), 2);
  assert.equal(inRing(draw('info Coffee', '# donut Beans\nArabica: 60%\nRobusta: 40%')), 0);
});

test('a timeline is as long as the time it shows, and no words meet', () => {
  const at = (made) => made.scene.items.filter((it) => /^d:/.test(it.id)).map((it) => it.x), apart = (x) => x.slice(1).map((v, i) => v - x[i]);
  const race = draw('timeline The space race', '1957: Sputnik\n1961: Gagarin orbits Earth\n1965: First spacewalk\n1968: Apollo 8 circles the Moon\n1969: Apollo 11 lands on the Moon\n1971: First space station\n1975: Handshake in orbit'), [a, b, c, d] = apart(at(race));
  assert.ok(Math.abs(a - b) < 2 && Math.abs(c / a - 0.75) < 0.05 && d < c * 0.8, `${apart(at(race)).map(Math.round)}`);
  const plan = apart(at(draw('timeline Launch', '12 Jan 2026: Kick-off\n2 Feb 2026: Design signed off\n9 Feb 2026: Build starts\n20 Apr 2026: Beta\n1 Jun 2026: Launch')));
  assert.ok(plan[2] > plan[1] * 2.5, `${plan.map(Math.round)}`);
  // Words that stand on the same side keep apart, wherever the dates put them.
  for (const [head, body] of [['timeline Flight', '1783: Hot air balloon over Paris\n1903: The Wright brothers fly\n1969: Moon landing on live television\n1970: The jumbo jet carries everybody\n2004: SpaceShipOne'], ['timeline Rome', '753 BC: Founded\n44 BC: Caesar is killed\n117: The empire at its largest\n476: The west falls']]) {
    const made = draw(head, body), boxes = made.scene.items.filter((it) => /^t:/.test(it.id)).flatMap((it) => it.els.map((e) => ({ id: it.id, l: it.x + e.x - widthOf(e.v, e.s, e.b) / 2, r: it.x + e.x + widthOf(e.v, e.s, e.b) / 2, y: it.y + e.y })));
    for (const p of boxes) for (const q of boxes) if (p.id < q.id && Math.abs(p.y - q.y) < 12) assert.ok(p.r < q.l || q.r < p.l, `${p.id} and ${q.id} meet in ${head}`);
    assert.ok(Math.min(...boxes.map((p) => p.l)) > -1 && Math.max(...boxes.map((p) => p.r)) < made.scene.w, head);
  }
  // Where the words are no dates, they stand evenly.
  const steps = apart(at(draw('timeline A day', 'Morning: Coffee\nNoon: Lunch\nNight: Sleep')));
  assert.ok(Math.abs(steps[0] - steps[1]) < 0.1);
});

test('long names over two circles, and names in a crowded field of points, keep apart', () => {
  const { labelSpots, cover } = require('../src/main/drawing/spots');
  const name = (made, i) => made.scene.items.filter((it) => /^n:/.test(it.id))[i], edge = (it, k) => it.x + (k * Math.max(...it.els.map((e) => widthOf(e.v, e.s, e.b)))) / 2;
  const two = draw('venn Teams', 'Research and development: ideas\nQuarterly business review: numbers\nboth: people');
  assert.ok(edge(name(two, 0), 1) + 12 < edge(name(two, 1), -1));
  const three = draw('venn Teams', 'Sales: calls\nResearch and development: ideas\nQuarterly business review: numbers');
  assert.ok(edge(name(three, 2), 1) + 8 < edge(name(three, 1), -1) || edge(name(three, 1), 1) + 8 < edge(name(three, 2), -1));
  // Four hundred crowded fields, always the same ones: before, names met in ten of them.
  let seed = 5, met = 0;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < 400; t++) {
    const points = Array.from({ length: 8 + Math.floor(chance() * 8) }, () => ({ x: Math.round(40 + chance() * 640), y: Math.round(20 + chance() * 360), r: 7, w: Math.round(50 + chance() * 80), h: chance() < 0.4 ? 34 : 17 })), at = labelSpots(points, { x: 0, y: 0, w: 720, h: 400 });
    if (at.some((a, i) => at.some((b, j) => j > i && cover(a, b) > 4))) met++;
  }
  assert.ok(met <= 4, `${met} of 400`);
});

test('the dot between the thousands is no decimal point, and series can be named as over a table', () => {
  const { readNumber } = require('../src/main/drawing/text');
  const value = (s) => readNumber(s)?.value;
  assert.deepEqual(['9.200 €', '12.500 EUR', '3.250 kr', '1.299,50 €', '1.234.567 €'].map(value), [9200, 12500, 3250, 1299.5, 1234567]);
  assert.deepEqual(['€1.289', '1.289', '0.125 €', '9.20 €', '1.5 €'].map(value), [1.289, 1.289, 0.125, 9.2, 1.5]); // fuel by the litre stays what it is
  const { svg, problems } = render('stacked Sales by region', [': North, South', '2023: 5, 7', '2024: 6, 9']);
  assert.deepEqual(problems, []); // it once sent Bob back to write it all again
  assert.ok(/>North</.test(svg) && /<text[^>]*>South</.test(svg) && !/Series 1/.test(svg));
});

test('a waterfall shows how one amount became another, and says when the steps do not come out', () => {
  const { stepsOf } = require('../src/main/drawing/waterfall');
  const texts = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)/g)].map((m) => m[1].replace(/\u00a0/g, ' '));
  const budget = render('waterfall chart Budget in March', ['Income: 3,000 €', 'Rent: 1,200 €', 'Food: 450 €', 'Left: 1,350 €']);
  assert.equal(budget.kind, 'waterfall');
  assert.deepEqual(budget.problems, []);
  for (const said of ['3,000 €', '−1,200 €', '−450 €', '1,350 €', 'Rent', 'Left']) assert.ok(texts(budget.svg).includes(said), said); // what was spent goes off, though it was written without a sign
  const rows = (l) => l.map(([label, v, signed = false]) => ({ label, v: [v], from: [{ signed }] }));
  assert.deepEqual(stepsOf(rows([['Start', 100], ['Loss', -250], ['Aid', 80, true]])).steps.map((s) => [s.from, s.to]), [[0, 100], [100, -150], [-150, -70]]);
  assert.match(render('waterfall Cash', ['Start: 100', 'Sales: +50', 'End: 170']).problems.join(), /come to 150, not 170/);
  assert.ok(texts(render('waterfall Staff', ['January: 212', 'Hired: +38', 'Left the company: -21']).svg).includes('229')); // the end is worked out
  // Every one of twelve steps keeps its name.
  const year = ['Opening balance', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November'], named = texts(render('waterfall Cash in a year', year.map((m, i) => `${m}: ${i ? (i % 2 ? '+' : '-') : ''}${1000 + i}`)).svg).join(' ');
  for (const m of year) assert.ok(named.includes(m), m);
  // The waterfall model of software has no amounts and stays a flow.
  const model = render('waterfall model', ['Requirements -> Design', 'Design -> Code']);
  assert.deepEqual([model.kind, model.title], ['flow', 'Waterfall model']);
});

test('amounts are read as people write them: times, losses in brackets, decimal commas, spaces, and units of one kind', () => {
  const { readNumber } = require('../src/main/drawing/text'), { list } = require('../src/main/drawing/parse');
  assert.deepEqual(['(1,200)', '($350)', '12 500', '1.2e6', '3e5', '500MB', '120ms', '2.5kg'].map((s) => readNumber(s)?.value), [-1200, -350, 12500, 1.2e6, 3e5, 500, 120, 2.5]);
  assert.equal(readNumber('5th'), null);
  assert.deepEqual([list('€1.250,50'), list('12,5 %, 13,5 %'), list('5,7'), list('1,200, 1,300')], [['€1.250,50'], ['12,5 %', '13,5 %'], ['5', '7'], ['1,200', '1,300']]);
  const drawn = (kind, lines) => {
    const { svg, problems } = render(`${kind} A title`, lines);
    assert.deepEqual(problems, [], lines.join());
    return [...svg.matchAll(/<text[^>]*>([^<]*)/g)].map((m) => m[1].replace(/\u00a0/g, ' '));
  };
  for (const [lines, said] of [
    [['Flight: 3h 20m', 'Train: 5h', 'Car: 7h 45m'], ['3 h 20 min', '5 h', '7 h 45 min']],
    [['Anna: 1:30', 'Ben: 2:05', 'Cleo: 1:55'], ['1:30', '2:05', '1:55']],
    [['A: 90 min', 'B: 2 h'], ['1 h 30 min', '2 h']],
    [['A: 500 MB', 'B: 2 GB'], ['0.5 GB', '2 GB']],
    [['A: 5 km', 'B: 800 m'], ['5 km', '0.8 km']],
    [['Shop: (1,200)', 'Web: 900'], ['−1,200', '900']],
  ]) for (const s of said) assert.ok(drawn('bar', lines).includes(s), `${s} in ${drawn('bar', lines).join(' | ')}`);
  // The bars are as long as the times, whatever they were written in: 45 min is a quarter of 3 h.
  const { items } = render('bar A title', ['A: 45 min', 'B: 3 h']).scene, at = (re) => items.filter((i) => re.test(i.id)).map((i) => i.y), base = at(/^b:/)[0], [short, long] = at(/^v:/).map((y) => base - y - 13);
  assert.ok(Math.abs(short / long - 0.25) < 0.01, `${short} of ${long}`);
  assert.ok(drawn('line', ['Jan: €1.29', 'Feb: €1.35', 'Mar: €1.31']).includes('€1.30')); // the scale once said 1.28, 1.3, 1.32
  // What cannot be compared is still not compared.
  assert.match(render('bar A title', ['A: 5 km', 'B: 2 h']).problems.join(), /different units/);
});

test('before and after compares a time in hours with one in minutes, and gives no percentage from a loss to a gain', () => {
  const texts = (line) => [...render('before Speed', [line]).svg.matchAll(/<text[^>]*>([^<]*)/g)].map((m) => m[1].replace(/\u00a0/g, ' '));
  for (const [line, ...said] of [['Report: 3h 20m -> 20 min', '20 min', 'was 3h 20m', '−90%'], ['File: 2 GB -> 500 MB', '0.5 GB', '−75%'], ['Lap: 1:30 -> 1:12', '1:12', '−20%']]) for (const s of said) assert.ok(texts(line).includes(s), `${s} in ${texts(line).join(' | ')}`);
  assert.ok(!texts('Profit: (1,200) -> 900').join().includes('%'));
});

test('amounts far apart are written as people say them, and what is not listed has a name of its own', () => {
  const texts = (head, lines) => [...render(head, lines).svg.matchAll(/<text[^>]*>([^<]*)/g)].map((m) => m[1].replace(/\u00a0/g, ' '));
  const disk = texts('bar Storage', ['Photos: 512 MB', 'Mails: 1,234 MB', 'Videos: 1.4 TB', 'Music: 23 GB']);
  for (const s of ['512 MB', '1.4 TB', '23 GB', '1.23 GB']) assert.ok(disk.includes(s), `${s} in ${disk.join(' | ')}`);
  const pie = texts('pie Where it goes', ['Rent: 48%', 'Food: 22%', 'Other: 5%']);
  assert.deepEqual([pie.filter((x) => x === 'Other').length, pie.includes('Not listed')], [1, true]);
  assert.ok(!texts('pie Where it goes', ['Rent: 48%', 'Food: 22%']).includes('Not listed'));
});

test('before and after draws no bar from a loss to a gain, and a plan takes dates as computers write them', () => {
  const bars = (line) => (render('before Money', [line]).svg.match(/<(?:rect|path)\b/g) || []).length, words = (line) => render('before Money', [line]).svg.replace(/\u00a0/g, ' ');
  assert.ok(words('Profit: (1,200) -> 900').includes('was (1,200)'));
  assert.equal(bars('Profit: (1,200) -> 900'), bars('Profit: red -> black'));
  assert.ok(bars('Profit: 1,200 -> 900') > bars('Profit: red -> black'));
  assert.match(words('Disk: 2 TB -> 500 MB'), /−99\.9%/); // it is not gone
  const plan = render('gantt Launch', ['Design: 2026-12-01 - 2027-01-15', 'Build: 2027-01-10 to 2027-02-20', 'Launch: 2027-03-01']);
  assert.equal(plan.problems.join(), '');
  assert.match(plan.svg, /Design/);
});

test('a number that stands on a river can be read, in light and in dark', () => {
  const { contrast } = require('../src/main/drawing/theme');
  for (const [head, lines, value] of [['sankey Energy', ['Sun -> Heat: 40', 'Sun -> Power: 60', 'Power -> Home: 45', 'Power -> Lost: 15'], '60'], ['sankey Money', ['Salary -> Budget: 3000', 'Side job -> Budget: 500', 'Budget -> Rent: 1100', 'Budget -> Savings: 2400'], '3,500']]) {
    for (const dark of [false, true]) {
      const { svg } = render(head, lines, { dark }), fill = new RegExp(`<text[^>]*fill="(#[0-9a-f]{6})"[^>]*>${value}</text>`).exec(svg)[1];
      const rivers = [...svg.matchAll(/<linearGradient id="[^"]*river\d+"[^]*?<\/linearGradient>/g)].flatMap((g) => [...g[0].matchAll(/stop-color="(#[0-9a-f]{6})"/g)].map((s) => s[1]));
      assert.ok(rivers.length >= 8, 'the rivers were looked at');
      for (const r of rivers) assert.ok(contrast(fill, r) >= 4.5, `${value} in ${fill} on ${r}: ${contrast(fill, r).toFixed(1)}`);
    }
  }
});

test('the shares on a pie add up to the whole: halves keep their half instead of being rounded up', () => {
  const shares = (lines) => [...render('pie Budget', lines).svg.matchAll(/<text[^>]*>([^<]*)/g)].map((m) => m[1]).filter((x) => x.endsWith('%'));
  // Written as parts of a hundred: "13%, 13%, 13%, 63%" would be 102 percent, and not what was written.
  assert.deepEqual([...new Set(shares(['A: 12.5', 'B: 12.5', 'C: 12.5', 'D: 62.5']))], ['12.5%', '62.5%']);
  // Counted amounts: one and one of eight are 12.5 percent each.
  assert.deepEqual(shares(['A: 1', 'B: 1', 'C: 6']), ['12.5%', '12.5%', '75.0%']);
  // Where no number of decimals comes out even, the short one stays.
  assert.deepEqual(shares(['A: 1', 'B: 1', 'C: 1']), ['33%', '33%', '33%']);
  assert.deepEqual(shares(['A: 30', 'B: 50', 'C: 120']), ['15%', '25%', '60%']);
});

test('an axis over the months of a year counts in whole steps, not in "2.5" and "7.5"', () => {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, i) => `${m}: ${i + 1}`);
  const texts = [...render('line Orders', months).svg.matchAll(/<text[^>]*>([^<]*)/g)].map((m) => m[1]);
  assert.ok(!texts.some((x) => /^\d+\.5$/.test(x)), texts.join(' | '));
  for (const x of ['0', '5', '10', '15']) assert.ok(texts.includes(x), `${x} in ${texts.join(' | ')}`);
});

test('a minus is the same sign everywhere: progress and the tiles write it as the bars do', () => {
  assert.ok(said(draw('bar Result', 'A: -5\nB: 3')).includes('−5'));
  const goals = said(draw('progress Goals', 'Savings: -20%\nDebt: -5 of 10\nProfit: -$200 of $1,000'));
  assert.deepEqual(goals.filter((v) => /\d/.test(v)), ['−20%', '−5 of 10', '−$200 of $1,000']);
  const cards = said(draw('kpi Numbers', 'Profit: -$1.2M, -12%\nMargin: -4%\nGrowth: - 3%'));
  assert.ok(cards.includes('−$1.2M') && cards.includes('−4%') && cards.includes('−3%'), cards.join(' | '));
  // A span keeps its dash: "7-9" is no minus nine.
  assert.ok(said(draw('kpi Numbers', 'Hours: 7-9\nDays: 3 - 5')).every((v) => !v.includes('−')));
});

test('shares written as parts of one are a whole: 0.4 and 0.6 are 40% and 60%, not "1.0 Total"', () => {
  const ring = said(draw('donut Split', 'A: 0.4\nB: 0.6'));
  assert.ok(!ring.includes('Total') && !ring.includes('1.0'), ring.join(' | '));
  assert.deepEqual(ring.filter((v) => v.endsWith('%')), ['40%', '60%', '60%', '40%', '60%']);
  assert.deepEqual(said(draw('donut Split', 'A: 0.4\nB: 0.6')).slice(1), said(draw('donut Split', 'A: 40\nB: 60')).slice(1));
  // Three tenths that float a hair past one are still the whole.
  assert.ok(!said(draw('donut Split', 'A: 0.1\nB: 0.2\nC: 0.7')).includes('Total'));
  // Amounts that do not add up to one keep their sum, and one counted thing is no share.
  assert.ok(said(draw('donut Split', 'A: 0.3\nB: 0.3')).includes('Total'));
  assert.ok(said(draw('donut Split', 'A: 1\nB: 0')).includes('Total'));
});

test('a very long number on a tile keeps every digit it was given', () => {
  // Past sixteen digits it used to end in digits nobody wrote: ...345,680 for ...345678.
  assert.ok(said(draw('kpi Count', 'Atoms: 123456789012345678')).includes('123,456,789,012,345,678'));
  assert.ok(said(draw('kpi Count', 'Visits: 1234567 (+12%)')).includes('1,234,567'));
});

test('the way of a ball is a parabola without corners, and no curve goes beyond its points', () => {
  const lineOf = (rows) => [...render('line Height', rows, {}).svg.matchAll(/ d="(M[^"LZ]*C[^"LZ]*)"/g)].map((m) => m[1])[0];
  const parts = (d) => d.split('C').slice(1).map((c) => c.trim().split(/[ ,]+/).map(Number)), start = (d) => d.slice(1).split('C')[0].trim().split(/[ ,]+/).map(Number);
  const d = lineOf(['0 s: 0', '1 s: 15', '2 s: 20', '3 s: 15', '4 s: 0']), [x0, y0] = start(d), all = parts(d), [xe] = all.at(-1).slice(4), top = all[1][5];
  let from = [x0, y0];
  for (const [a, b, c, e, x, y] of all) {
    const mx = (from[0] + 3 * a + 3 * c + x) / 8, my = (from[1] + 3 * b + 3 * e + y) / 8, u = (mx - x0) / (xe - x0);
    assert.ok(Math.abs(my - (y0 - (y0 - top) * 4 * u * (1 - u))) < 0.4, `${mx} ${my}`);
    from = [x, y];
  }
  const q = lineOf(['a: 1', 'b: 1', 'c: 9', 'd: 9', 'e: 2']), ys = [start(q)[1], ...parts(q).map((p) => p[5])];
  for (const p of parts(q)) for (const v of [p[1], p[3]]) assert.ok(v >= Math.min(...ys) - 0.1 && v <= Math.max(...ys) + 0.1);
});

test('the names over a table are the names of its lines, also where nothing stands over the first column', () => {
  for (const rows of [['| | Boys | Girls', '| 2021 | 40 | 45', '| 2022 | 38 | 52'], ['| Boys | Girls', '2021 | 40 | 45', '2022 | 38 | 52'], ['|  | Boys | Girls |', '|---|---|---|', '| 2021 | 40 | 45 |', '| 2022 | 38 | 52 |'], ['| Year | Boys | Girls |', '| 2021 | 40 | 45 |', '| 2022 | 38 | 52 |']]) {
    for (const kind of ['line', 'bar', 'stacked']) {
      const { svg } = render(`${kind} Pupils`, rows, {});
      assert.ok(svg.includes('Boys') && svg.includes('Girls') && !/Series 1|>Year</.test(svg), `${kind} ${rows[0]}`);
    }
  }
});

test('a chance word in a label picks no picture, and what has none is marked with its own letter', () => {
  const pics = require('../src/main/drawing/pics'), of = (title, label, world = 'neutral') => pics.within(title, () => pics.pictureOf(label, null, world));
  for (const [title, label, world, letter] of [['Sewing', 'Hook catches the loop', 'machines', 'H'], ['Autumn', 'Yellow shows', 'nature', 'Y'], ['Plague', 'The worst is over', 'history', 'W'], ['Zippers', 'Teeth', 'machines', 'T'], ['A trial', 'Part two', 'neutral', 'P'], ['Diving', 'No air', 'neutral', 'A']]) assert.match(of(title, label, world), new RegExp(`^solid\\d:${letter}$`), `${label}: ${of(title, label, world)}`);
  assert.equal(of('Room plan', 'Back wall'), 'brickwall');
  assert.equal(of('Medieval towns', 'City wall', 'history'), 'castle');
  assert.equal(of('Famine', 'Hunger', 'history'), 'emptyplate');
  assert.deepEqual(['Intake', 'Compression', 'Power', 'Exhaust'].map((l) => of('How a petrol engine works', l, 'machines')), ['strokein', 'strokesqueeze', 'strokepower', 'strokeout']);
  assert.equal(of('How a rainbow forms', 'Violet'), 'lightviolet');
  assert.equal(of('Mixing paint', 'Violet'), 'dabviolet');
  assert.equal(of('Hanging bridges', 'Suspension', 'machines'), 'hangers');
});

test('a scale runs from the first end to the second, also when its numbers fall, and shows no colour beyond them', () => {
  const { Story } = require('../src/main/drawing/story'), s = new Story('Rust'), lines = '# spectrum The colours of iron\nGreen -> Red: 560 to 400\nPale: 540\nDark: 420'.split('\n');
  lines.forEach((l) => s.add(l));
  const { svg } = s.frame(0, {}), band = /<linearGradient id="[^"]*band"[^]*?<\/linearGradient>/.exec(svg)?.[0] || '';
  assert.match(band, /#4fae5a[^]*#e5484d/, 'green comes first');
  assert.doesNotMatch(band, /#7a55e8/, 'there is no violet between green and red');
});

test('parts of something nobody has drawn are told one by one, and tonnes are no trillions', () => {
  const { Story } = require('../src/main/drawing/story'), s = new Story('How a stapler works');
  '# parts Inside\nSpring: pushes the row forward\nAnvil: bends the legs\n# effect Thicker paper\nWeight: 0 to 20 t, 5\nForce: up'.split('\n').forEach((l) => s.add(l));
  const said = (i) => s.frame(i, {}).svg;
  assert.match(said(0), /Anvil/);
  assert.doesNotMatch(s.frame(0, {}).scene.items.map((it) => JSON.stringify(it)).join(), /"pic":"question"/);
  assert.match(said(1), />20\s*t</);
});
