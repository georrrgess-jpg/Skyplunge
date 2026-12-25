'use strict';
// Diagrams and charts: what the model writes, how it is laid out, and how it changes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { render } = require('../src/main/drawing');
const { layered } = require('../src/main/drawing/layered');
const { widthOf, breakWord, wrap, readNumber, tidy, style, ticks } = require('../src/main/drawing/text');
const { readGraph } = require('../src/main/drawing/read-graph');
const { header, arrows } = require('../src/main/drawing/parse');
const { iconFor, ICONS } = require('../src/main/drawing/icons');
const { makeTheme, contrast } = require('../src/main/drawing/theme');
const { spanOf } = require('../src/main/drawing/dates');
const { Sketch } = require('../src/main/drawing/sketch');
const { boardPhrase } = require('../src/main/drawing/phrases');

const draw = (head, body = '', options) => render(head, body.split('\n').filter(Boolean), options);
/** All words of a drawing with their boxes. */
function wordsOf({ scene }) {
  return scene.items.flatMap((it) => (it.turn ? [] : it.els.filter((e) => e.t === 'text').map((e) => {
    const w = widthOf(e.v, e.s, e.b), x = it.x + e.x - (e.a === 'middle' ? w / 2 : e.a === 'end' ? w : 0);
    return { v: e.v, id: it.id, x, y: it.y + e.y - e.s * 0.72, w, h: e.s * 0.74 };
  })));
}
const meet = (a, b, by = 0) => a.x + a.w > b.x + by && b.x + b.w > a.x + by && a.y + a.h > b.y + by && b.y + b.h > a.y + by;
/** No word leaves the page or lies on another. */
function clean(made, name) {
  const all = wordsOf(made), { w, h } = made.scene;
  for (const a of all) assert.ok(a.x >= 4 && a.y >= 4 && a.x + a.w <= w - 4 && a.y + a.h <= h - 4, `${name}: "${a.v}" leaves the page (${[a.x, a.y, a.w].map(Math.round)} in ${w}x${h})`);
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) assert.ok(!meet(all[i], all[j], 1), `${name}: "${all[i].v}" lies on "${all[j].v}"`);
  assert.doesNotMatch(made.svg, /NaN|undefined|Infinity/, name);
}

// A repeatable dice.
const dice = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

/** The words of a drawing in the order in which they stand there. */
const said = (made) => wordsOf(made).map((w) => w.v);

test('random graphs: boxes, words and groups keep apart and no line runs through a box', () => {
  for (let seed = 1; seed <= 160; seed++) {
    const r = dice(seed * 7919), n = 3 + Math.floor(r() * (seed % 5 ? 12 : 38)), right = seed % 3 === 0;
    const groups = seed % 4 === 0 ? [{ id: 'g0', w: 80, h: 24 }, { id: 'g1', w: 60, h: 24 }] : [];
    const nodes = Array.from({ length: n }, (_, i) => ({ id: `n${i}`, w: 60 + r() * 130, h: 40 + r() * 50, ...(groups.length && r() < 0.6 ? { group: `g${Math.floor(r() * 2)}` } : {}), pointed: !right && r() < 0.2 }));
    const edges = [], seen = new Set();
    for (let i = 1; i < n; i++) {
      for (const j of [Math.floor(r() * i), ...(r() < 0.35 ? [Math.floor(r() * n)] : [])]) {
        if (i === j || seen.has(`${j}>${i}`) || seen.has(`${i}>${j}`)) continue;
        seen.add(`${j}>${i}`);
        edges.push({ id: `e${edges.length}`, a: `n${j}`, b: `n${i}`, ...(r() < 0.3 ? { label: { w: 20 + r() * 80, h: 24 } } : {}) });
      }
    }
    const used = groups.filter((g) => nodes.some((v) => v.group === g.id));
    const out = layered({ nodes, edges, groups: used, right, gap: 30 });
    const boxes = nodes.map((v) => ({ id: v.id, group: v.group, x: out.nodes.get(v.id).x - v.w / 2, y: out.nodes.get(v.id).y - v.h / 2, w: v.w, h: v.h }));
    const labels = edges.filter((e) => e.label).map((e) => ({ id: `label ${e.id}`, x: out.edges.get(e.id).label.x - e.label.w / 2, y: out.edges.get(e.id).label.y - e.label.h / 2, w: e.label.w, h: e.label.h }));
    const all = [...boxes, ...labels];
    for (const b of all) assert.ok(b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= out.w + 0.5 && b.y + b.h <= out.h + 0.5, `seed ${seed}: ${b.id} is outside`);
    for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) assert.ok(!meet(all[i], all[j], 0.5), `seed ${seed}: ${all[i].id} overlaps ${all[j].id}`);
    for (const e of edges) {
      const { points } = out.edges.get(e.id);
      for (let i = 1; i < points.length; i++) {
        const [p, q] = [points[i - 1], points[i]], line = { x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]) || 0.01, h: Math.abs(p[1] - q[1]) || 0.01 };
        for (const b of boxes) if (b.id !== e.a && b.id !== e.b) assert.ok(!meet(line, b, 1), `seed ${seed}: line ${e.a}>${e.b} runs through ${b.id}`);
      }
    }
    for (const g of used) {
      const box = out.groups.get(g.id);
      for (const b of boxes) assert.equal(meet(box, b, 1), b.group === g.id, `seed ${seed}: ${b.id} and group ${g.id}`);
    }
  }
});

const KINDS = {
  flow: 'Order -> In stock?\nIn stock? -> Make it: yes\nIn stock? -> Say sorry: no\nSay sorry -> Order',
  net: 'Customer @user -> Web app\nWeb app -> API\nAPI -> Orders\nAPI -> Payments\nServices: Orders, Payments',
  mind: 'Food: pizza, salad, cake\nMusic: band, playlist\nPeople: family, friends, neighbours',
  tree: 'Anna Lee (Director): Ben, Cleo, Dana\nBen: Eve, Finn, Gus, Hal, Ivy',
  sequence: 'App -> Server: ask for the page\nServer -> Server: look it up\nServer --> App: here it is\nApp: draws it\n--- later\nApp -> Server: thanks',
  timeline: '2019: Founded (in a garage)\n2021: First customer\n2024: Sold',
  cycle: 'Plan: decide what to do\nDo: try it\nCheck\nAct',
  steps: 'Harvest: pick the ripe cherries\nRoast\nBrew',
  pyramid: 'Dreams\nFriends\nFood: every day',
  funnel: 'Visitors: 12000\nSigned up: 3000\nPaid: 90',
  venn: 'Cats: quiet, clean\nDogs: loyal\nBirds: loud\nCats & Dogs: furry\nall: pets',
  matrix: 'x: Effort: low -> high\ny: Value: low -> high\nDo: a, b\nPlan: c\nDrop: d\nHand on: e',
  swot: 'Strengths: loyal customers\nWeaknesses: slow\nOpportunities: export\nThreats: prices, a rival',
  table: '| | Free | Pro\n| Price | 0 | 9\n| Sharing | no | yes',
  gantt: '# Make\nDesign: Jan 3 - Jan 20 (40%)\nBuild: Jan 18 - Feb 20\nLaunch: Feb 24',
  bar: 'Q1: 120\nQ2: 90\nQ3: 160',
  stacked: 'series: Coal, Wind\n2010: 60, 12\n2020: 30, 41',
  line: 'series: Oslo, Rome\nJan: -4, 8\nApr: 5, 14\nJul: 18, 26',
  area: '2020: 12\n2021: 19\n2022: 31',
  pie: 'Rent: 900\nFood: 400\nFun: 150',
  donut: 'Rent: 900\nFood: 400\nFun: 150',
  scatter: 'x: Price\ny: Rating\nBlue Door: 3.2, 4.1\nKaffa: 3.9, 4.7\nMocca: 2.9, 4.4',
  progress: 'Running: 640 of 1000 km\nSpanish: 45%',
  kpi: 'Revenue: $1.2M, +12%, 3 4 6 9\nChurn: 2.1%, -0.4%',
  info: '41% work at home\n25M farmers\nbar Who grows most: Brazil 38, Vietnam 17\ndonut How: Milk 65, Black 35\nsteps From bean to cup: Harvest, Roast, Brew\n# Tips\nWater: not boiling',
  parts: '@coffee\nCrema: the golden foam\nHandle\nBody',
};

test('every kind draws cleanly on light and dark paper, with a title and nothing dropped', () => {
  for (const [kind, body] of Object.entries(KINDS)) {
    for (const dark of [false, true]) {
      const made = draw(`${kind} A fine title`, body, { dark });
      assert.equal(made.kind, kind);
      assert.deepEqual(made.problems, [], kind);
      clean(made, kind);
      assert.match(made.svg, /<svg xmlns/);
      assert.ok(made.scene.w / made.scene.h < 4.2 && made.scene.h / made.scene.w < 2.6, `${kind} has a pleasant shape: ${made.scene.w}x${made.scene.h}`);
    }
  }
});

test('long words, many lines, odd signs and nonsense do no harm', () => {
  const long = 'Donaudampfschifffahrtsgesellschaftskapitän', odd = ['', '::::', '->', '-> ->', '<script>alert(1)</script>', '| | |', '🎉🎉: 🎉', '株式会社の売上: 12', 'a'.repeat(300), '-5: -9', '%', 'x: ', '((((', '"', '1e999: 1e999', '0: 0'];
  for (const [kind, body] of Object.entries(KINDS)) {
    const lines = body.split('\n');
    for (const extra of [[...lines, ...odd], odd, lines.map((l) => l.replace(/[A-Z][a-z]+/, long)), [...lines, ...lines.map((l) => l.replace(/[A-Z]/g, 'Z')), ...lines.map((l) => l.replace(/[a-z]/g, 'q'))], [lines[0]], []]) {
      try {
        const made = render(`${kind} ${'Title & <b>more</b> '.repeat(4)}`, extra);
        assert.doesNotMatch(made.svg, /NaN|undefined|Infinity|<script|<b>/, kind);
        assert.ok(made.scene.w < 4000 && made.scene.h < 6000, `${kind} ${made.scene.w}x${made.scene.h}`);
      } catch (e) {
        assert.match(e.message, /needs|such as|only/, `${kind}: ${e.stack}`); // told in one helpful line
        assert.doesNotMatch(e.message, /\n|undefined/);
      }
    }
  }
});

test('a question has room for all of its words in its diamond', () => {
  for (const q of ['Paid?', 'Is the form complete?', 'Antrag vollständig ausgefüllt und unterschrieben?', 'Einkommensnachweise der letzten zwölf Kalendermonate vorhanden?', 'Has everybody in the whole company who wanted to come answered the invitation in time?']) {
    const { scene } = draw('flow Q', `Start -> ${q}\n${q} -> A: yes\n${q} -> B: no`);
    const it = scene.items.find((i) => i.els[0].t === 'path' && i.id.startsWith('n:')), lines = it.els.filter((e) => e.t === 'text');
    assert.equal(lines.map((e) => e.v).join(' '), q);
    const nums = it.els[0].d.match(/-?[\d.]+/g).map(Number), a = Math.max(...nums.filter((_, i) => i % 2 === 0)), b = Math.max(...nums.filter((_, i) => i % 2));
    for (const e of lines) assert.ok(widthOf(e.v, e.s, e.b) / 2 / a + (Math.abs(e.y) + e.s * 0.2) / b <= 1.02, `"${e.v}" pokes out`);
  }
});

test('a long word stays whole where the box can grow, and is otherwise cut between syllables', () => {
  const box = said(draw('flow Q', 'Antragsformular herunterladen -> Arbeitgeberbescheinigung anfordern\nArbeitgeberbescheinigung anfordern -> Geschwindigkeitsbegrenzung\nGeschwindigkeitsbegrenzung -> Ende'));
  assert.ok(box.includes('Arbeitgeberbescheinigung') && box.includes('Geschwindigkeitsbegrenzung'));
  assert.deepEqual(breakWord('Einkommensnachweise', 130, 15, 750), ['Einkommens-', 'nachweise']);
  assert.deepEqual(breakWord('Elterngeldstelle', 110, 15, 750), ['Elterngeld-', 'stelle']);
  assert.deepEqual(breakWord('customer_account_number', 130, 15, 750), ['customer_', 'account_number']);
  for (const word of ['Arbeitgeberbescheinigung', 'internationalisation', 'Donaudampfschifffahrt', 'responsibilities', 'xxxxxxxxxxxxxxxxxxxxxxxxxxxx']) {
    for (let max = 60; max < 220; max += 7) {
      const parts = breakWord(word, max, 15, 750);
      assert.equal(parts.map((p, i) => (i < parts.length - 1 ? p.replace(/-$/, '') : p)).join(''), word);
      for (const p of parts) assert.ok(widthOf(p, 15, 750) <= max && [...p].length >= 3, `${p} of ${word} at ${max}`);
    }
  }
});

test('lines lead to the parts of a figure only where their places are known', () => {
  const ends = (made) => made.scene.items.filter((it) => it.id.startsWith('l:') && it.els.some((e) => e.t === 'path')).length;
  assert.equal(ends(draw('parts Plant @leaf', 'Stem: carries water\nRoots: drink\nLeaf: turns light into food')), 0);
  assert.equal(ends(draw('parts Plant', '@leaf\nStem: 50, 70, carries water\nRoots: 50, 95\nLeaf: turns light into food')), 2);
  assert.ok(!said(draw('parts Plant @leaf', 'Stem: carries water')).some((v) => v.includes('@')));
});

test('forty boxes stay readable and quick', () => {
  const lines = Array.from({ length: 40 }, (_, i) => `Step ${i + 1} -> Step ${i + 2}${i % 7 === 0 ? `\nStep ${i + 1} -> Step ${Math.min(41, i + 4)}: skip` : ''}`).join('\n');
  const start = performance.now(), made = draw('flow A long one', lines);
  assert.ok(performance.now() - start < 1500);
  clean(made, 'forty');
});

test('reads what models tend to write: Mermaid, bullets, several arrows, words on lines', () => {
  const g = (s, o) => readGraph(s.split('\n'), o, []);
  const mermaid = g('graph TD\nA[Order] --> B{In stock?}\nB -->|yes| C[Make it]\nB -- no --> D[Say sorry]');
  assert.deepEqual(mermaid.nodes.map((n) => n.label), ['Order', 'In stock?', 'Make it', 'Say sorry']);
  assert.equal(mermaid.nodes[1].shape, 'choice');
  assert.deepEqual(mermaid.edges.map((e) => e.label), ['', 'yes', 'no']);
  assert.deepEqual(g('A -> B -> C').edges.map((e) => [e.a, e.b]), [['a', 'b'], ['b', 'c']]);
  assert.deepEqual(g('In stock? yes -> Make it').edges.map((e) => [e.a, e.b, e.label]), [['in stock?', 'make it', 'yes']]);
  assert.deepEqual(g('A <-> B').edges.map((e) => !!e.both), [true]);
  assert.deepEqual(g('A -> B: at 9:30').edges[0].label, 'at 9:30');
  assert.deepEqual(g('- A -> B\n- B -> C').nodes.map((n) => n.label), ['A', 'B', 'C']);
  assert.deepEqual(g('Step 1: Mix -> Step 2: Bake').nodes.map((n) => n.label), ['Step 1: Mix', 'Step 2: Bake']);
  assert.deepEqual(arrows('a → b ⇒ c').parts, ['a', 'b', 'c']);
  const org = draw('org Team', 'Anna\n  Ben\n    Cleo\n  Dana');
  assert.deepEqual(org.scene.items.filter((i) => i.id.startsWith('e:')).map((i) => i.id).sort(), ['e:anna>ben', 'e:anna>dana', 'e:ben>cleo']);
  const other = draw('line Sales', 'x: Jan, Feb, Mar\nShop: 1, 2, 3\nWeb: 2, 3, 5');
  assert.deepEqual(wordsOf(other).map((w) => w.v).filter((v) => /^(?:Jan|Feb|Mar|Shop|Web)$/.test(v)).sort(), ['Feb', 'Jan', 'Mar', 'Shop', 'Web']);
});

test('the first line names kind, colour, direction and title, or leaves the kind to be guessed', () => {
  assert.deepEqual([header('flowchart +blue Coffee order').kind, header('flowchart +blue Coffee order').color, header('flowchart +blue Coffee order').title], ['flow', 'blue', 'Coffee order']);
  assert.equal(header('bar chart Sales in May').title, 'Sales in May');
  assert.equal(header('mind map Ideas').kind, 'mind');
  assert.equal(header('flow +right Coffee').right, true);
  assert.equal(draw('Coffee', 'A -> B').kind, 'flow');
  assert.equal(draw('Sales', 'Q1: 12\nQ2: 15').kind, 'bar');
});

test('numbers keep their currency and unit, and are written shortly', () => {
  assert.equal(readNumber('$1.2M').value, 1200000);
  assert.equal(readNumber('1.200,50 €').value, 1200.5);
  assert.equal(readNumber('−4 °C').value, -4);
  assert.equal(readNumber('Unlimited'), null);
  assert.equal(tidy(1234567), '1.23M');
  assert.equal(style([readNumber('$1.2M')])(2500000), '$2.5M');
  assert.equal(style([readNumber('12 km')])(1500), '1,500\u00a0km');
  assert.deepEqual(ticks(0, 260, 5), [0, 100, 200, 300]);
  assert.ok(wrap('Suggest something else to the customer', { max: 90, size: 15 }).w <= 90);
  assert.deepEqual(['Jan 3 - Jan 20', '3 to 20 January', 'week 2 - 4', '2 weeks from Mar 1'].map((s) => spanOf(s)).map((s) => s && s.to - s.from), [18, 18, 3, 14]);
});

test('a number in a name is not taken for a value', () => {
  // As the instructions teach it inside an infographic.
  const page = said(draw('info Phones', 'donut Who has what: iPhone 15 40, Galaxy S24 35, Other 25\nbar Hours slept: Teens 9, Adults 8, Over 65 7\nbar Age: 18-24 35, 25-34 40, 65+ 25'));
  for (const v of ['iPhone 15', '40%', 'Galaxy S24', '35%', 'Over 65', '7', '18-24', '65+']) assert.ok(page.includes(v), v);
  assert.ok(!page.some((v) => /Series|^65$|^15$/.test(v)));
  const pie = said(draw('pie Phones', 'iPhone 15 40\niPhone 16 60'));
  assert.ok(pie.includes('iPhone 15') && pie.includes('60%'));
  const bars = draw('bar Phones', 'iPhone 15 40\niPhone 14 35\nGalaxy S24 25');
  assert.deepEqual([said(bars).filter((v) => /iPhone|Galaxy|^\d+$/.test(v)).sort(), bars.problems], [['25', '35', '40', 'Galaxy S24', 'iPhone 14', 'iPhone 15'], []]);
  assert.ok(said(draw('bar Sales', 'Q1 2024 12\nQ2 2024 14')).includes('Q1 2024'));
  // Several values are still several where the series say so, or a colon ends the name.
  assert.deepEqual(said(draw('bar Sales', 'series: Shop, Web\niPhone 15 12 14\nPixel 9 13 11')).filter((v) => /^\d+$/.test(v)).sort(), ['11', '12', '13', '14']);
  assert.match(draw('bar Sales', 'Pixel 9 35\nFold 5 25').problems[0], /name the series.* or put a colon where the name ends/);
  const done = said(draw('progress Goals', 'Books 7 of 12\nSwim 60%'));
  assert.ok(done.includes('Books') && done.includes('7 of 12'));
  assert.equal(readNumber('7-9'), null, 'a range is not a number');
});

test('figures of an infographic are read whole and stand in one row', () => {
  const made = draw('info Sleep', '7-9 hours a night for adults\nCoffee late: keeps you awake\n1 in 3 adults sleep too little\n3x more accidents\n#1 reason is the phone');
  for (const v of ['7–9', '1 in 3', '3×', '#1']) assert.ok(said(made).includes(v), v);
  const cards = made.scene.items.filter((it) => /^f\d+-k:/.test(it.id));
  assert.equal(cards.length, 4);
  assert.equal(new Set(cards.map((c) => `${c.y} ${c.els[0].w} ${c.els[0].h}`)).size, 1, 'cards of one size');
  // The last row leaves no hole.
  const five = draw('kpi Week', 'A: 1\nB: 2\nC: 3\nD: 4\nE: 5').scene.items.filter((it) => it.id.startsWith('k:')), right = five.map((it) => Math.round(it.x + it.els[0].w));
  assert.equal(right[2], right[4]);
});

test('every number keeps the sign it was given, and the scale has none when they differ', () => {
  const page = (head, body) => said(draw(head, body)), has = (all, ...want) => want.forEach((v) => assert.ok(all.includes(v), `${v} in ${all.join(' | ')}`));
  has(page('bar Costs', 'Rent: $1,200\nFood: 450 €\nFun: 12%'), '$1,200', '450\u00a0€', '12%');
  has(page('bar Costs', 'Rent: $2.50\nFood: €3\nTax: £1.2M'), '$2.50', '€3', '£1.2M');
  const lines = page('line Shop', 'series: Revenue, Margin\nQ1: $12, 40%\nQ2: $15, 42%');
  has(lines, '$15', '42%', '40');
  assert.ok(!lines.includes('40%'), 'a step of the scale is no share');
  assert.ok(!page('bar Costs', 'Rent: $12\nFun: 12%').some((v) => /12%.*12%/.test(v)));
  assert.equal(page('bar Costs', 'Rent: $12\nFun: 12%').filter((v) => v === '12%').length, 0, 'dollars are not shown as a share');
  has(page('bar Costs', 'goal: Budget: $500\nRent: 450\nFood: 300'), 'Budget $500', '$450');
  has(page('scatter Phones', 'x: Price\ny: Liked by\nA: $120, 40%\nB: $300, 50%'), '$200', '45%');
  const seen = page('funnel Shop', 'Seen: $1,200\nBought: 40 €');
  has(seen, '$1,200');
  assert.ok(!seen.includes('3%'), 'no share of one in the other');
  has(page('bar Wait', 'A: <5\nB: 10'), '<5', '10');
  // The same unit by another name is no reason to complain.
  for (const [body, ...want] of [['A: €450\nB: 300 €', '€450', '€300'], ['A: $450\nB: 300 USD', '$450', '$300'], ['A: 1 person\nB: 3 people', '1\u00a0person', '3\u00a0people'], ['A: 2 hours\nB: 3 h']]) {
    const made = draw('bar X', body);
    assert.deepEqual(made.problems, [], body);
    has(said(made), ...want);
  }
});

test('numbers in a chart are written alike and honestly', () => {
  const page = (head, body) => said(draw(head, body));
  const pie = page('donut Share', 'Us: 99.5%\nThem: 0.5%');
  assert.ok(pie.includes('99.5%') && pie.includes('0.5%') && !pie.includes('100%'));
  assert.ok(page('donut Share', 'A: 9000\nB: 1').every((v) => v !== '100%' && v !== '0%'));
  assert.deepEqual(page('bar Prices', 'Tea: $2.5\nCoffee: $3').filter((v) => /\$/.test(v)), ['$2.50', '$3.00']);
  const mixed = draw('bar Costs', 'Rent: $1,200\nFood: 450 €\nFun: 12%');
  assert.match(mixed.problems[0], /different units/);
  assert.deepEqual(draw('bar Costs', 'Rent: $1,200\nFood: 450').problems, []);
  // A long unit is said once above the scale, a value of nothing draws nothing.
  const people = page('line Museum', '2020: 300 visitors\n2021: 520 visitors\n2022: 800 visitors');
  assert.ok(people.includes('Visitors') && people.includes('600') && people.some((v) => /^800.visitors$/.test(v)) && !people.some((v) => /^600.visitors$/.test(v)), people.join(' | '));
  assert.ok(page('line Rain', '2020: 30 mm\n2021: 52 mm').some((v) => /^40.mm$/.test(v)), 'a short one stays with its number');
  const week = draw('stacked Week', 'series: Work, Rest\nFri: 8, 16\nSat: 0, 24').scene.items.map((it) => it.id);
  assert.ok(week.includes('b:Fri:Work') && week.includes('b:Sat:Rest') && !week.includes('b:Sat:Work'));
  assert.ok(page('line Cars', '2020: 3\n2021: 5\nsource: national registries').includes('Source: national registries'));
  assert.ok(page('line Cars', '2020: 3\n2021: 5\nsource: Source: BBC').includes('Source: BBC'));
  // Every task of a plan says when, also at its right edge.
  const plan = page('gantt Kitchen', 'Order: Mar 2 - Apr 17\nFit cabinets: May 7 - May 20\nPaint: May 18 - May 22\nMove in: May 25');
  for (const v of ['7 May – 20 May', '18 May – 22 May', '25 May']) assert.ok(plan.includes(v), v);
});

test('colours can be read on both papers and every icon has a name', () => {
  for (const dark of [false, true]) {
    for (const accent of ['#FFB020', '#FF5CA8', '#9B5CFF', '#3D8BFF', '#17C9B8']) {
      const t = makeTheme({ dark, accent });
      for (const c of t.order) {
        assert.ok(contrast(t.ink, t.tint(c)) > 7, 'words on tinted boxes');
        assert.ok(contrast('#ffffff', t.deep(c)) >= 4.5, 'white words on strong boxes');
        assert.ok(contrast(t.word(c), t.paper) >= 4.5, 'coloured words');
      }
      assert.ok(contrast(t.soft, t.paper) >= 4.5 && contrast(t.good, t.paper) >= 4.5 && contrast(t.bad, t.paper) >= 4.5);
    }
  }
  assert.ok(Object.keys(ICONS).length >= 60);
  assert.deepEqual(['money', 'person', 'rocket', 'db'].map((n) => !!iconFor(n)), [true, true, true, true]);
});

/** A board that only remembers. */
function board() {
  const shown = [];
  return { shown, dark: false, current: () => shown.at(-1) || null, show: (s) => (shown.push(s), s.id), isDark() { return this.dark; }, accent: () => '#FFB020', onLook(fn) { this.look = fn; } };
}
const write = (s, head, ...lines) => (s.begin(head), lines.forEach((l) => s.add(l)), s.finish());
const wordsIn = (b) => b.shown.at(-1).svg.replace(/<[^>]+>/g, '|');

test('a diagram grows while its lines arrive and keeps its identity when it changes', async () => {
  const b = board(), s = new Sketch(b);
  s.begin('flow Coffee');
  s.add('Order -> In stock?');
  await new Promise((r) => setTimeout(r, 170));
  assert.equal(b.shown.length, 1);
  assert.ok(b.shown[0].growing, 'shown before it is finished');
  s.add('In stock? -> Make it: yes');
  s.finish();
  const { id } = b.shown.at(-1);
  assert.ok(!b.shown.at(-1).growing && id === b.shown[0].id);
  assert.match(b.shown.at(-1).source, /^diagram flow Coffee\n\| Order -> In stock\?\n/);
  write(s, 'edit', '+ In stock? -> Say sorry: no', 'Make it => Brew it');
  assert.equal(b.shown.at(-1).id, id, 'moves into its new shape');
  assert.match(wordsIn(b), /Say sorry/);
  assert.match(wordsIn(b), /Brew it/);
  write(s, 'edit', '- Say sorry');
  assert.doesNotMatch(wordsIn(b), /Say sorry/);
  assert.throws(() => write(s, 'edit', '- Unicorn'), /"Unicorn" is not in the diagram; its lines are: Order -> In stock\? · In stock\? -> Brew it: yes/);
  // One line, however large the diagram is.
  const many = new Sketch(board());
  write(many, 'steps Many', ...Array.from({ length: 40 }, (_, i) => `Step number ${i} with a rather long name that goes on and on`));
  assert.throws(() => write(many, 'edit', `- ${'Unicorn '.repeat(20)}`), (e) => e.message.length < 330 && !e.message.includes('\n') && / and \d\d more$/.test(e.message));
  write(s, 'bar Sales', 'Q1: 12', 'Q2: 15');
  assert.notEqual(b.shown.at(-1).id, id, 'another diagram is another picture');
  write(s, 'edit', '+ Q2: 18');
  assert.match(b.shown.at(-1).source, /Q2: 18$/);
  assert.doesNotMatch(b.shown.at(-1).source, /Q2: 15/, 'a line about the same thing replaces it');
  assert.ok(s.turnInto('pie'));
  assert.match(b.shown.at(-1).source, /^diagram pie Sales/);
  assert.equal(s.turnInto('flow'), false, 'numbers make no flowchart');
  // A pie of two years would keep quiet about one of them. The years also count without "series:" in front.
  for (const years of ['series: 2025, 2024', '2025, 2024', 'Region | 2025 | 2024 |\n|---|---|---|', '| Region | 2025 | 2024 |', '| 2025 | 2024 |']) {
    write(s, 'bar Sales by region', ...years.split('\n'), 'North: 12, 15', 'South: 8, 11');
    assert.equal(s.turnInto('pie'), 'A pie shows one set of numbers, so this is 2025.');
    assert.match(wordsIn(b), /Sales by region: 2025/);
  }
  write(s, 'bar Sales by region', 'North: 12, 15', 'South: 8, 11');
  assert.equal(s.turnInto('pie'), 'A pie shows one set of numbers, so this is the first one.');
  write(s, 'edit bar', '+ Q2: 15');
  write(s, 'bar Sales', 'Q1: 12', 'Q2: 15');
  assert.equal(s.turnInto('pie'), true);
  const light = b.shown.at(-1).svg;
  b.dark = true;
  b.look();
  assert.notEqual(b.shown.at(-1).svg, light);
});

const { LineStream, parseLine } = require('../src/main/parser');
const { rig } = require('./rig');

/** What the commands become when a reply arrives in small pieces. */
function stream(text) {
  const out = [], s = new LineStream((l) => out.push(l));
  for (const piece of text.match(/[^]{1,5}/g)) s.push(piece);
  s.end();
  return out;
}

test('lines under a diagram belong to it, with or without a bar in front, until the next command', () => {
  // Indentation says what is below what, so it is kept.
  assert.deepEqual(stream('diagram flow Tea\n| Boil -> Pour\nPour -> Wait: 3 min\n  open the lid -> Drink\n\n- Enjoy\nsay There.\ndone Ready'), ['diagram flow Tea', '| Boil -> Pour', '| Pour -> Wait: 3 min', '|   open the lid -> Drink', '| - Enjoy', 'diagram end', 'say There.', 'done Ready']);
  assert.deepEqual(stream('diagram table Plans\n| | Free | Pro |\n| Price | 0 | 9 |'), ['diagram table Plans', '| | Free | Pro |', '| Price | 0 | 9 |', 'diagram end']);
  // What Bob says or types afterwards may hold an arrow itself, or begin like a sentence.
  for (const last of ['done Here you go: boil → steep → drink.', 'say Here it is -- have a look', 'say Sales rose => good news', 'Done There it is.', 'Done.', 'Say Here you go.', 'SAY hi', 'Say Boil → steep → drink.', 'Ask Which size would you like?', 'Confirm Shall I send it?', 'Confirm shall I send it to “Anna”?', 'type a => b', 'click 300 200 the arrow ->', 'board copy']) {
    assert.deepEqual(stream(`diagram steps Tea\n| Boil\n| Pour\n${last}`), ['diagram steps Tea', '| Boil', '| Pour', 'diagram end', last]);
  }
  // Without their bar these begin like a command and are none.
  for (const line of ['Done -> Archive', 'done -> archive', 'right side -> left side', 'box office: 12', 'open the lid -> pour', 'step 1: Mix', 'Say sorry', 'Say sorry -> End', 'Say Sorry -> End', 'Ask the customer', 'Ask Anna -> In stock?', 'Confirm the order', 'Done 12', 'Done 45%', 'Done: 12', 'Say: hello']) assert.deepEqual(stream(`diagram flow Tea\n${line}`), ['diagram flow Tea', `| ${line}`, 'diagram end']);
  assert.equal(parseLine('Done. Enjoy!').text, 'Enjoy!');
  assert.deepEqual(stream('click 1 2 a\nsay hi'), ['click 1 2 a', 'say hi'], 'nothing changes elsewhere');
  assert.equal(parseLine('| Price | 0 | 9').text, 'Price | 0 | 9');
  assert.throws(() => parseLine('board explode'), /board can copy/);
  assert.equal(parseLine('board save as svg').act, 'savesvg');
});

test('the model draws in one reply, hears what was wrong in one line, and is told what is on the board', async (t) => {
  const r = rig(t), b = board();
  await r.talk.start();
  r.agent.sketch = new Sketch(b);
  r.agent.onBoard = () => (b.shown.length ? `On the board: ${b.shown.at(-1).source}` : '');
  r.script.push({ text: 'diagram flow Tea\n| Boil -> Pour\n| Pour -> Drink\ndone Here it is.\n' });
  await r.talk.submit('draw a flowchart of making tea');
  await r.idle();
  assert.equal(r.requests.length, 1, 'one reply is enough');
  assert.equal(b.shown.at(-1).title, 'Tea');
  assert.match(r.captions.at(-1), /Here it is/);
  // Nonsense stops the reply before it can claim to be done.
  r.script.push({ text: 'diagram gantt Move\n| Pack the boxes\ndone Your plan is ready.\n' }, { text: 'diagram gantt Move\n| Pack: week 1 - 2\ndone Now it is.\n' });
  await r.talk.submit('make a plan for moving house');
  await r.idle();
  assert.match(r.lastText(), /Ran 2 commands\. ."diagram gantt Move." failed: a plan needs lines such as/);
  assert.match(r.captions.at(-1), /Now it is/);
  assert.equal(b.shown.at(-1).title, 'Move');
  r.script.push({ text: 'diagram edit\n| - Clean\ndone Gone.\n' }, { text: 'done It was not in there.\n' });
  await r.talk.submit('take the cleaning out');
  await r.idle();
  assert.match(r.lastText(), /"diagram edit." failed: ."Clean." is not in the diagram; its lines are: Pack: week 1 - 2\./);
  // A conversation that starts afresh knows the board.
  r.agent.previousId = null;
  await r.talk.submit('add a day for cleaning to the plan');
  await r.idle();
  assert.match(r.lastText(), /On the board: diagram gantt Move/);
});

test('what is not right about a diagram is said in the same job, once, and never with what they ask for next', async (t) => {
  const r = rig(t), b = board();
  await r.talk.start();
  r.agent.sketch = new Sketch(b);
  r.script.push({ text: 'diagram bar Costs\n| Rent: $1,200\n| Food: 450 €\ndone Here are your costs.\n' }, { text: 'diagram bar Costs\n| Rent: $1,200\n| Food: $490\ndone Here they are in dollars.\n' });
  await r.talk.submit('draw a chart of my costs');
  await r.idle();
  assert.equal(r.requests.length, 2);
  assert.match(r.lastText(), /"diagram bar Costs." is on the board, but the numbers have different units.*1 later command was not run/s);
  assert.match(r.captions.at(-1), /in dollars/);
  assert.match(b.shown.at(-1).svg, />\$490</);
  r.agent.sketch.settle();
  r.script.push({ text: 'diagram bar Trip\n| Fuel: $40\n| Hotel: 90 €\ndone Here.\n' }, { text: 'diagram bar Trip\n| Fuel: $40\n| Hotel: 90 €\ndone Two currencies, as you asked.\n' });
  await r.talk.submit('draw the trip, keep both currencies');
  await r.idle();
  assert.equal(r.requests.length, 4, 'not a second time');
  r.agent.sketch.settle();
  r.script.push({ text: 'diagram edit\n| + Food: $20\ndone Added.\n' });
  await r.talk.submit('add twenty dollars for food');
  await r.idle();
  assert.equal(r.requests.length, 5, 'nor for what was like that before');
  await r.talk.submit('open notepad');
  await r.idle();
  assert.doesNotMatch(r.lastText(), /units|Diagram/);
});

test('a diagram keeps its direction while it is written, and turns around only for a good reason', () => {
  const lines = ['Browser -> Load balancer', 'Load balancer -> Web app', 'Web app -> Database', 'Web app -> Cache', 'Web app -> Queue', 'Queue -> Worker', 'Worker -> Storage', 'Worker -> Mail', 'Web app -> Search', 'Database -> Backup'];
  for (let n = 1; n <= lines.length; n++) assert.equal(render('net Shop', lines.slice(0, n), { growing: true }).way, false, `${n} lines`);
  // On the board it stays as it is after a small change, whatever would have been chosen from the start.
  for (const way of [true, false]) assert.equal(render('flow A', ['Start -> Check', 'Check -> A', 'Check -> B', 'A -> End', 'B -> End'], { way }).way, way);
  // A tall one that would have to shrink a lot lies down when there is nothing to keep.
  const long = ['A -> B', 'B -> C: x', 'C -> D: x', 'D -> E: x', 'E -> F: x', 'F -> G: x'];
  const { scene } = render('flow Long', long);
  assert.ok(Math.min(1106 / scene.w, 615 / scene.h) > 0.7, `${scene.w}x${scene.h}`);
});

test('closed while it is being drawn, it does not come back by itself', async () => {
  const b = board(), s = new Sketch(b), wait = () => new Promise((r) => setTimeout(r, 170));
  let open = true;
  b.current = () => (open ? b.shown.at(-1) || null : null);
  b.show = (x) => ((open = true), b.shown.push(x), x.id);
  s.begin('flow Tea');
  s.add('Boil -> Pour');
  await wait();
  assert.equal(b.shown.length, 1);
  open = false; // the user puts it away
  s.add('Pour -> Drink');
  await wait();
  assert.equal(b.shown.length, 1);
  s.add('Drink -> Smile');
  s.finish();
  assert.equal(b.shown.length, 1);
  assert.ok(s.again(), 'but it is there when they ask for it');
  assert.match(b.shown.at(-1).source, /Drink -> Smile$/);
  open = false;
  write(s, 'edit', '+ Smile -> Boil');
  assert.equal(b.shown.length, 3, 'a change that they ask for shows it again');
  open = false;
  write(s, 'steps New', 'One', 'Two');
  assert.equal(b.shown.at(-1).title, 'New', 'and so does the next diagram');
});

test('what the model must know about it is short, and every example in it works', () => {
  const { brief, section } = require('../src/main/packs/drawing'), count = (s) => s.trim().split(/\s+/).length;
  assert.ok(count(section) < 60 && count(brief) < 60, `${count(section)} and ${count(brief)} words`);
  const kinds = section.split('\n')[1].split(', ');
  assert.ok(kinds.length > 18 && kinds.every((k) => header(`${k} A title`).kind), 'every kind is known');
  const lines = section.split('\n').map((l) => /^(?:(\w+): )?\| (.*)$/.exec(l)).filter(Boolean), of = (kind) => lines.filter((m) => m[1] === kind).map((m) => m[2]);
  assert.deepEqual(render('info Drinks', of('info')).problems, []);
  assert.ok(render('parts Plant', of('parts')).scene.items.some((it) => it.id === 'l:stem' && it.els.length === 3), 'a line leads to the stem');
  assert.deepEqual(render('bar Sales', of(undefined).slice(-2)).problems, []);
});

test('an interrupted diagram stays as far as it got', () => {
  const b = board(), s = new Sketch(b);
  s.begin('steps Tea');
  s.add('Boil');
  s.add('Pour');
  s.settle();
  assert.ok(!b.shown.at(-1).growing);
  assert.equal(s.draft, null);
  s.begin('steps Nothing');
  s.settle(); // nothing to show is no reason to fail
  assert.equal(b.shown.length, 1);
});

test('a chart becomes another kind at a word, without asking the model', () => {
  const act = (s) => boardPhrase(s, { on: { kind: 'diagram', shown: 'bar', title: 'Sales' }, fresh: true });
  assert.deepEqual(act('Make it a pie chart'), { act: 'kind', arg: 'pie' });
  assert.deepEqual(act('Bob, turn the chart into a line chart please'), { act: 'kind', arg: 'line' });
  assert.deepEqual(act('change that to a bar graph instead'), { act: 'kind', arg: 'bar' });
  assert.deepEqual(act('make the chart a table'), { act: 'kind', arg: 'table' });
  assert.deepEqual(act('make it a table'), { act: 'kind', arg: 'table' });
  assert.deepEqual(act('flip the diagram'), { act: 'turn' });
  assert.deepEqual(act('show me the diagram again'), { act: 'again' });
  for (const s of ['make me a pie chart', 'make a pie chart of my expenses', 'show me a line chart', 'turn it off']) assert.equal(act(s), null, s);
  const b = board(), s = new Sketch(b);
  write(s, 'flow Tea', 'Boil -> Pour', 'Pour -> Drink');
  const { scene } = b.shown.at(-1), tall = scene.h > scene.w;
  assert.ok(s.turn());
  assert.notEqual(b.shown.at(-1).scene.h > b.shown.at(-1).scene.w, tall);
});

test('a chart says the numbers it was given, however small, missing or incomplete they are', () => {
  const words = (head, lines) => { const r = render(head, lines, {}); return { svg: r.svg, said: [...r.svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]), problems: r.problems || [] }; };
  const tiny = words('bar: Sizes', ['Virus: 0.0000001', 'Hair: 0.00007']);
  assert.ok(tiny.said.includes('0.0000001') && tiny.said.includes('0.00007'), tiny.said.join());
  // Steps of a quarter are not rounded to tenths.
  const gap = words('line: Weight', ['Mon: 80', 'Tue: –', 'Wed: 79.5', 'Thu: 79.4', 'Fri: n/a', 'Sat: 78.9']);
  assert.ok(gap.said.includes('79.25') && !gap.said.includes('79.3'), gap.said.join());
  assert.ok(gap.said.includes('Tue') && gap.said.includes('Fri'));
  assert.deepEqual(gap.problems, []);
  // 64% stays 64%, and what is missing to the whole is there as that.
  const share = words('donut: Browsers', ['Chrome: 64%', 'Safari: 18%', 'Edge: 5%', 'Firefox: 3%']);
  assert.ok(share.said.includes('64%') && !share.said.includes('71%') && share.said.includes('Other'), share.said.join());
  assert.match(words('pie: Too much', ['A: 80%', 'B: 60%']).problems.join(), /add up to 140%/);
  assert.throws(() => render('pie: None', ['A: 0', 'B: 0'], {}), /above zero/);
  const board = words('kpi: Week', ['Revenue: 1234567 (+12%)', 'Visitors: 38k, +0%']);
  assert.ok(board.said.includes('1,234,567') && board.said.includes('12%') && board.said.includes('0%'), board.said.join());
});

test('the scenery of a topic keeps away from words', () => {
  const made = draw('steps Make bread', 'Mix: flour, water, salt and yeast\nKnead: ten minutes\nRise: one hour somewhere warm\nBake: 30 minutes at 220 degrees'), back = made.scene.items.find((it) => it.id === 'back');
  const lowest = Math.max(...wordsOf(made).map((w) => w.y + w.h)), cloth = back.els.filter((e) => e.t === 'rect');
  assert.ok(cloth.length && cloth.every((e) => e.y >= lowest), 'the tablecloth lies below the last word');
});

test('a line to a planet stops at its rim, and what the lines begin with is not read out', () => {
  const { scene } = render('parts The solar system', ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']);
  const fig = scene.items.find((i) => i.key === 'figure' || i.id === 'figure'), ends = scene.items.filter((i) => /^l:/.test(i.key || i.id)).map((i) => i.els.find((e) => e.t === 'circle'));
  assert.equal(ends.length, 8);
  for (const e of ends) assert.ok(Math.abs(e.y - (fig.y - (scene.items.find((i) => /^l:/.test(i.key || i.id)).y))) > 6, 'the dot is beside the planet, not on it');
  for (const [head, lines] of [['matrix', ['title: Priorities', '| Do first: tax, mum', '| Schedule: gym', '| Delegate: mail', '| Drop: news']], ['swot', ['| title: Our shop', '| Strengths: team', '| Weaknesses: price']]]) {
    const r = render(head, lines);
    assert.deepEqual(r.problems, []);
    assert.match(r.title, /Priorities|Our shop/);
    assert.doesNotMatch(r.svg, />\|/, 'no stroke before a name');
  }
});
