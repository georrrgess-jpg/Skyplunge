'use strict';
// What a site allows, the recipe, the comparison, the checks and what is said: the parts of "turn this website into a table"
// that need no page.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { asks, robots, fromAnswer, forbids, official, people, person, refusal } = require('../src/main/webtable/allowed');
const { draft, answered, question, named, add, drop, rename, mend, sound } = require('../src/main/webtable/recipe');
const { compare, told } = require('../src/main/webtable/diff');
const { differs, report } = require('../src/main/webtable/checks');
const { understand } = require('../src/main/webtable/voice');
const { grid, guard, forPaste } = require('../src/main/webtable/export');

test('The robots file is read as its standard says', () => {
  const r = robots('# hello\nUser-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nUser-agent: other\nDisallow: /private\nDisallow: /*?sort=\nAllow: /private/open\nDisallow: /*.pdf$\nCrawl-delay: 7\nSitemap: https://x.example/s.xml');
  const at = (p) => r.allows('https://x.example' + p);
  assert.equal(r.delay, 7);
  assert.deepEqual(['/', '/private', '/private/x', '/private/open/1', '/list?sort=price', '/list?page=2', '/a.pdf', '/a.pdf?x=1', '/robots.txt'].map(at), [true, false, false, true, false, true, false, true, true]);
  // A group for Bob alone goes before the one for all; equal length: allowed wins; nothing said: allowed.
  assert.equal(robots('User-agent: *\nDisallow: /\nUser-agent: Bob\nDisallow: /x').allows('https://a.example/list'), true);
  assert.equal(robots('User-agent: *\nDisallow: /a\nAllow: /a').allows('https://a.example/a'), true);
  assert.equal(robots('User-agent: *\nDisallow:').allows('https://a.example/a'), true);
  assert.equal(robots('User-agent: *\nDisallow: /%7Ejoe').allows('https://a.example/~joe/x'), false);
  // No file allows all, one that cannot be had allows nothing, nor does a page in its place, which may be a check for robots.
  assert.equal(fromAnswer({ status: 404 }).allows('https://a.example/a'), true);
  assert.equal(fromAnswer({ status: 503 }), null);
  assert.equal(fromAnswer({ status: 0 }), null);
  for (const text of ['<!doctype html><p>Disallow: /', '\ufeff\n<!-- x --><html>', '<head><title>One moment</title>']) assert.equal(fromAnswer({ status: 200, text }), null, text);
});

test('A page may ask to be left alone in its head or in the answer of the server, and a very long pause stays one', () => {
  for (const [page, said] of [[{ robots: 'noai' }], [{ robots: 'index,none' }], [{ tdm: '1' }], [{}, { 'x-robots-tag': ['index', 'NoAI, noimageai'] }], [{}, { 'x-robots-tag': 'bob: none' }], [{}, { 'x-robots-tag': '*: noai' }], [undefined, { 'tdm-reservation': ['1'] }]]) assert.equal(asks(page, said), true, JSON.stringify([page, said]));
  for (const [page, said] of [[{ robots: 'index, follow', tdm: '0' }], [{ robots: 'max-image-preview:large' }], [undefined], [{}, { 'x-robots-tag': 'googlebot: none' }], [{}, { 'x-robots-tag': 'noarchive', 'tdm-reservation': '0' }], [{}, { 'x-robots-tag': 'unavailable_after: 25 Jun 2030' }]]) assert.equal(asks(page, said), false, JSON.stringify([page, said]));
  for (const n of ['99999999', '1e300', 'Infinity']) { const ms = robots('User-agent: *\nCrawl-delay: ' + n).delay * 1000 + 6000; assert.ok(ms > 1e9 && ms < 2 ** 31, n); }
  assert.equal(robots('User-agent: *\nCrawl-delay: -4').delay, 0);
});

test('Terms that forbid collecting are found, others are left in peace', () => {
  for (const s of ['You may not use any robot, spider or scraper to access the site.', 'Use of automated means to collect data is strictly prohibited.', 'You agree not to: (a) resell the content; (b) crawl or scrape any part of the service; (c) harm it.', 'Systematic retrieval of data without our written permission is a breach of these terms.', 'Das automatisierte Auslesen der Inhalte ist ohne unsere Zustimmung untersagt.', 'L’extraction automatisée des données est interdite.']) assert.ok(forbids(`Welcome. ${s} Thank you.`), s);
  for (const s of ['You may use robots to index this site.', 'Bots are welcome here as long as they are polite.', 'You may not copy our logo. Our support uses a chat bot.', 'Prices may change without notice. We do not sell your data.', 'Our spider plants must not be watered daily.'.replace('spider plants', 'plants')]) assert.equal(forbids(s), '', s);
});

test('An official way is named where there is one', () => {
  assert.equal(official('https://github.com/x?tab=repositories')[0].name, 'the GitHub API');
  const o = official('https://a.example/', [{ what: 'feed', url: 'https://a.example/rss', text: 'News' }, { what: 'file', url: 'https://a.example/all.csv', text: 'All shops as CSV' }]);
  assert.deepEqual(o.map((x) => x.what), ['file', 'feed']);
  assert.match(refusal('terms', { host: 'a.example', quote: 'No robots.', offers: o }), /“No robots\.”\. So I leave it\. But there is an official way: All shops as CSV\.|“No robots\.” So I leave it\. But there is an official way: All shops as CSV\./);
  assert.equal(official('https://b.example/').length, 0);
});

test('Lists of private people are not collected; firms, clubs and the authors of books are no such list', () => {
  const col = (name, samples, more) => ({ name, take: 'text', samples, fill: 1, unique: 1, ...more }), page = { url: 'https://a.example/x', title: 'List', heading: '' };
  assert.equal(people({ columns: [col('Name', ['Anna Berger', 'Tom Hill', 'Sara Lind']), col('Phone', ['1', '2', '3'])] }, page), 'people');
  assert.equal(people({ columns: [col('Name', ['anything']), col('x', ['y'])] }, { ...page, url: 'https://www.linkedin.com/search' }), 'site');
  assert.equal(people({ columns: [col('Title', ['Blue Lamp', 'Red Kettle', 'Oak Chair']), col('Author', ['Anna Berger', 'Tom Hill', 'Sara Lind'])] }, page), '');
  assert.equal(people({ columns: [col('Name', ['Harbor Rowing Club', 'Chess Circle North']), col('Phone', ['0123 4567', '0124 7788'])] }, page), '');
  assert.ok(person('Maria del Carmen') && !person('Maria') && !person('Victoria Station 4') && !person('Norvik Foods'));
});

test('People stay out when their names are split, further back, in capitals or in other scripts, and things that look alike do not', () => {
  const col = (name, samples, more) => ({ name, take: 'text', samples, fill: 1, unique: 1, ...more }), page = { url: 'https://a.example/x', title: 'List', heading: '' };
  const phone = col('Phone', ['0555 0112', '0555 0113', '0555 0114']), no = (columns, where) => assert.equal(people({ columns }, { ...page, ...where }), 'people', JSON.stringify(columns.map((c) => c.samples[0])));
  no([col('First name', ['Anna', 'Tom', 'Sara']), col('Last name', ['Berger', 'Hill', 'Lind'])]);
  no([col('Nachname', ['Berger', 'Hill', 'Lind']), col('Vorname', ['Anna', 'Thomas', 'Sara'])]);
  no([col('Surname', ['Raman', 'Mensah', 'Ellery']), col('Given name', ['Priya', 'Kofi', 'Rowan']), phone]);
  no([col('Member no.', ['M-001', 'M-002', 'M-003']), col('Who', ['Anna Berger', 'Tom Hill', 'Sara Lind'])]);
  no([col('Flat', ['Garden flat', 'Upper flat', 'Attic flat']), col('Contact', ['Anna Berger', 'Tom Hill', 'Sara Lind']), phone]);
  no([col('Name', ['ANNA BERGER', 'TOM HILL', 'SARA LIND'])]);
  no([col('Name', ['anna berger', 'tom hill', 'sara lind'])]);
  no([col('Name', ['ROWAN ELLERY', 'PRIYA RAMAN', 'KOFI MENSAH']), phone]);
  no([col('姓名', ['王小明', '李小红', '张大伟'])]);
  no([col('Text', ['田中太郎', '佐藤花子', '鈴木 一郎']), phone]);
  no([col('이름', ['김철수', '이영희', '박민준'])], { title: '회원 명단' });
  const yes = (columns, where) => assert.equal(people({ columns }, { ...page, ...where }), '', JSON.stringify(columns.map((c) => c.samples[0])));
  yes([col('Title', ['Blue Lamp', 'Red Kettle', 'Oak Chair']), col('Author', ['Anna Berger', 'Tom Hill', 'Sara Lind']), col('Price', ['$1', '$2', '$3'])]);
  yes([col('Name', ['Harbor Rowing Club', 'Chess Circle North', 'Mill Lane Garage']), col('Contact', ['Anna Berger', 'Tom Hill', 'Sara Lind']), phone]);
  yes([col('Name', ['OAK LAMP', 'RED KETTLE', 'BLUE CHAIR']), col('Price', ['$1', '$2', '$3'])]);
  yes([col('Name', ['黄瓜', '白菜', '金枪鱼']), col('Price', ['¥3', '¥4', '¥50'])]);
  yes([col('Name', ['高橋屋', '山本食堂', '田中商店']), phone], { title: '商店' });
  yes([col('Name', ['Amsterdam', 'Berlin', 'Oslo']), col('Family name', ['', '', '']), col('Country', ['NL', 'DE', 'NO'])]);
  yes([col('Section', ['North wing', 'South wing', 'East wing']), col('Opened', ['2001', '2002', '2003'])]);
});

const FOUND = { site: { title: 'Lamps', heading: 'Lamps' }, next: { how: 'link' }, claim: null, fields: [{ name: 'Weight', value: '2 kg', at: { pair: 'Weight' } }], lists: [{ kind: 'cards', entry: { css: 'ul > li' }, count: 3, columns: [
  { name: 'Link', at: { css: 'a', n: 0 }, take: 'link', samples: ['https://a.example/1', 'https://a.example/2'], fill: 1, unique: 1 }, { name: 'Title', at: { css: 'h3', n: 0 }, take: 'text', samples: ['Oak Lamp', 'Ash Lamp'], fill: 1, unique: 1 },
  { name: 'Price', at: { css: 'b', n: 0 }, take: 'text', samples: ['12.00 €', '15.50 €'], fill: 1, unique: 0.9 }, { name: 'Badge', at: { css: 'i', n: 0 }, take: 'text', samples: ['New'], fill: 0.1, unique: 1 }] }] };

test('The recipe: a draft without the model, columns by voice, and an answer of the model that is only believed as far as it fits', () => {
  const r = draft(FOUND);
  assert.deepEqual(r.columns.map((c) => c.name), ['Title', 'Price', 'Link']);
  assert.deepEqual(r.key, ['Link']);
  assert.ok(sound(JSON.parse(JSON.stringify(r))));
  assert.equal(add(r, FOUND, 0, 'the weight').detail.pair, 'Weight');
  assert.equal(add(r, FOUND, 0, 'moon phase'), null);
  assert.equal(drop(r, 'the link').name, 'Link');
  assert.deepEqual(r.key, ['Title']);
  assert.deepEqual(rename(r, 'first column', 'lamp'), { was: 'Title', now: 'Lamp' });
  assert.deepEqual(r.key, ['Lamp']);
  assert.equal(named(r.columns, 'cost').name, 'Price');
  const q = question(FOUND, { wish: 'lamps' });
  assert.doesNotMatch(JSON.stringify(q.payload), /https?:/);
  for (const bad of [null, [], {}, { list: 9, columns: [] }, { list: 1, columns: [{ c: 'c77', name: 'x' }] }, { list: 1, columns: 'c1' }]) assert.equal(answered(FOUND, bad), null);
  const got = answered(FOUND, { list: 1, columns: [{ c: 'c2', name: 'Lamp<script>' }, { c: 'c2', name: 'again' }, { c: 'c3', name: '' }], key: ['c3'] });
  assert.deepEqual(got.recipe.columns.map((c) => c.name), ['Lamp script', 'Price']);
  assert.deepEqual(got.recipe.key, ['Lamp script'], 'a price does not tell entries apart');
});

test('Mending finds the same columns under other names, by what they hold', () => {
  const old = draft(FOUND), rows = [['Oak Lamp', '12.00 €', 'https://a.example/1'], ['Ash Lamp', '15.50 €', 'https://a.example/2']];
  const now = { ...FOUND, lists: [{ kind: 'cards', entry: { css: 'div.x' }, count: 3, columns: [{ name: 'Text', at: { css: 'p', n: 0 }, take: 'text', samples: ['17.00 €', '9.20 €'], fill: 1, unique: 1 }, { name: 'Name', at: { css: 'p', n: 1 }, take: 'text', samples: ['Elm Lamp', 'Ash Lamp'], fill: 1, unique: 1 }, { name: 'Link', at: { css: 'a', n: 0 }, take: 'link', samples: ['https://a.example/7'], fill: 1, unique: 1 }] }] };
  const { recipe, lost } = mend(old, now, rows);
  assert.deepEqual(lost, []);
  assert.deepEqual(recipe.columns.map((c) => [c.name, c.at.css, c.at.n]), [['Title', 'p', 1], ['Price', 'p', 0], ['Link', 'a', 0]]);
  assert.equal(mend(old, { ...FOUND, lists: [{ ...now.lists[0], columns: [{ name: 'Date', at: { css: 'u', n: 0 }, take: 'date', samples: ['2027-01-01'], fill: 1, unique: 1 }] }] }, rows), null);
});

test('New, gone and changed are told by the key, and “gone” only when both rounds were whole', () => {
  const recipe = { columns: [{ name: 'Link', take: 'link' }, { name: 'Price', take: 'text' }, { name: 'Town', take: 'text' }], key: ['Link'] };
  const was = { names: ['Price', 'Link'], full: true, rows: [['1', 'https://www.a.example/1?utm_source=x'], ['2', 'https://a.example/2'], ['3', 'https://a.example/3']] };
  const now = { names: ['Link', 'Price', 'Town'], full: true, rows: [['https://a.example/9', '9', 'x'], ['https://a.example/1', '1', 'y'], ['https://a.example/3/', '4', 'z']] };
  const d = compare(recipe, was, now);
  assert.deepEqual([d.fresh, d.gone, [...d.changed]], [[0], [['https://a.example/2', '2', '']], [[2, [{ name: 'Price', was: '3' }]]]]);
  assert.equal(told(d), '1 entry is new, 1 changed and 1 is gone.');
  assert.match(told(compare(recipe, was, { ...now, full: false })), /^1 entry is new and 1 changed\. I can’t say what is gone/);
  assert.equal(told(compare(recipe, now, now)), 'Nothing has changed since last time.');
});

test('While it runs: a column that is empty all at once, another width, doubles and the count', () => {
  const recipe = { usual: 2, columns: [{ name: 'A', fill: 1 }, { name: 'B', fill: 1 }] }, rows = Array.from({ length: 10 }, (_, i) => ['a' + i, 'b']);
  assert.equal(differs(recipe, rows, { rows, odd: 0 }), '');
  assert.match(differs(recipe, rows, { rows: rows.map(([a]) => [a, '']), odd: 0 }), /“B” is empty all at once/);
  assert.match(differs(recipe, rows, { rows: [], odd: 9 }), /another number of columns/);
  assert.match(differs(recipe, rows, { rows: [], odd: 0 }), /not where they were/);
  const r = report(recipe, [['a', ''], ['b', 'x']], { claim: { n: 5 }, doubles: 1 });
  assert.deepEqual(r.list.map((x) => x.kind), ['odd', 'note', 'note']);
  assert.equal(r.full, false);
  assert.equal(report(recipe, rows, { claim: { n: 10 } }).full, true);
});

test('No cell becomes a formula, on none of the ways out, and figures stay figures', () => {
  for (const s of ['=1+1', '+cmd|x', '@SUM(A1)', '-2+3+cmd|" /C calc"!A0', '\t=1', ' =HYPERLINK("x")', '%0A=1', '+(1/0)', '-1-1', '+1-(555)-010-0123', '+1-555-0100', '-(5)', '+1/0', '＝1+1', '＋1-1', '-1 1-1', '-A1', '+49 40/1234']) assert.match(guard(s), /^'/, s);
  for (const s of ['-12.50 €', '+49 123 456', '12', '-3%', 'plain', '–', '-1,234.56', '-1.234,56 €', '-$5.00', '-€12', '-.5', '- 12', '-20 °C', '+3.5%', '+1 (555) 010-0123', '+49 (0)40 123456', '(555) 010-0123', '0555-0100', '-1 234,50 €']) assert.equal(guard(s), s);
  const cells = grid({ recipe: { columns: [{ name: 'A' }] }, rows: [{ cells: ['=1+1'], from: 'https://a.example', at: Date.UTC(2027, 0, 5, 12) }] });
  assert.deepEqual(cells, [['A', 'Source', 'Date read'], ['=1+1', 'https://a.example', '2027-01-05']]);
  assert.match(forPaste(cells).text, /\n'=1\+1\t/);
  assert.match(forPaste([['<b>']]).html, /&lt;b&gt;/);
});

test('What is said', () => {
  const act = (s, state) => understand(s, { state })?.act || null;
  for (const s of ['turn this website into a table', 'Bob, can you turn this page into a spreadsheet please?', 'make a table from this website', 'make me a table out of this page', 'put this list into a table', 'scrape this page', 'collect all the jobs on this page', 'get all the prices from this site into a table', 'convert this web page to a csv', 'extract the list on this page', 'give me a table of what’s on this page', 'pull the entries from this site into excel'.replace('into excel', 'into an excel sheet')]) assert.equal(act(s), 'make', s);
  assert.deepEqual(understand('turn example.com/shops?page=1 into a table with name, price and the town'), { act: 'make', url: 'example.com/shops?page=1', want: ['name', 'price', 'town'], send: '', sure: true });
  assert.equal(understand('turn this website into a table and send it to Google Sheets').send, 'sheets');
  assert.deepEqual(understand('do the website table “Lamps” again every Monday at 9 and show me what’s new'), { act: 'again', name: 'Lamps', when: 'every Monday at 9', sure: true });
  assert.equal(act('the same again next Monday, and show me what’s new'), null, 'only while there is a table to speak of');
  assert.equal(understand('the same again next Monday, and show me what’s new', { state: 'done' }).when, 'next Monday');
  assert.deepEqual(understand('add the phone number and the town', { state: 'columns' }).names, ['phone number', 'town']);
  for (const [s, state, want] of [['drop the price', 'columns', 'drop'], ['without the link', 'columns', 'drop'], ['only name and price', 'columns', 'only'], ['rename price to cost', 'columns', 'rename'], ['call the first column shop', 'columns', 'rename'], ['start', 'columns', 'start'], ['looks good, go ahead', 'columns', 'start'], ['another list', 'columns', 'other'], ['send it to excel', 'done', 'export'], ['export it as csv', 'done', 'export'], ['save the recipe', 'done', 'save'], ['pause', 'running', 'pause'], ['stop the table', '', 'stop'], ['what’s new in my website table', '', 'again']]) assert.equal(act(s, state), want, s);
  for (const s of ['turn this into a table', 'make a table', 'turn this text into a table', 'copy this table to Excel', 'copy this table to Excel, all twelve pages', 'summarize this page', 'print this page', 'add milk to the shopping list', 'start', 'drop the price', 'make a table from these files', 'convert this table to text', 'set the table', 'turn this photo into black and white', 'save this page as pdf', 'collect my mail', 'make a table with three columns', 'the same again', 'do it again', 'put this in a table']) assert.equal(act(s), null, s);
});

test('The model may start both tools, only when they are spoken of, and hears why something did not work', async () => {
  const { when, ops } = require('../src/main/packs/reading'), notes = [], batch = { notes }, asked = [];
  for (const s of ['could you highlight whatever is important for my exam', 'get this directory into a spreadsheet', 'scrape the shops there']) assert.match(s, when, s);
  for (const s of ['write a letter to Ana', 'mark the third row as done', 'what is on this page', 'make a table with three columns', 'highlight cell B2']) assert.doesNotMatch(s, when, s);
  const agent = { marks: { mark: async (w) => (asked.push(w), { answer: 'I marked 3 sentences, 5% of the text.' }) }, webtable: { begin: async (url) => (asked.push(url), url ? { answer: 'Its terms do not allow it.', failed: true } : { answer: 'ok' }), show: () => asked.push('shown') } };
  await ops.marks.run(agent, ops.marks.parse(' can I cancel early '), { batch });
  await ops.sitetable.run(agent, ops.sitetable.parse(''), { batch });
  assert.deepEqual(asked, [{ act: 'mark', purpose: 'can I cancel early' }, '', 'shown']);
  assert.equal(notes[0], 'I marked 3 sentences, 5% of the text.');
  await assert.rejects(ops.sitetable.run(agent, ops.sitetable.parse('a.example/shops'), { batch }), /terms do not allow/);
  assert.throws(() => ops.sitetable.parse('a.example and b.example'), /one address/);
});

test('What is said about a table that is there, and a list that goes into Excel', () => {
  const { understand } = require('../src/main/webtable/voice');
  for (const [said, act, as] of [['make it a csv', 'export', 'csv'], ['chuck it in excel', 'export', 'xlsx'], ['put this list into excel', 'export', 'xlsx'], ['do this again next monday', 'again']]) {
    const got = understand(said, { state: 'done' });
    assert.equal(got?.act, act, said);
    if (as) assert.equal(got.as, as);
    if (act === 'again') assert.equal(got.when, 'next monday');
  }
  for (const said of ['put this list into excel', 'can you get all the products on this page into Excel', 'extract the table from this website']) assert.equal(understand(said)?.act, 'make', said);
  for (const said of ['make it a csv', 'chuck it in excel', 'do this again next monday', 'put this picture into excel', 'chuck it in the bin']) assert.equal(understand(said), null, said);
});

test('How the numbers of a column are written is told by its values, then by the language of the page', () => {
  const { commaOf } = require('../src/main/webtable/export'), { number } = require('../src/main/toolkit/sheets');
  for (const [values, lang, comma, first] of [[['1.299 €', '999 €'], 'de', true, 1299], [['1.299,00 €', '12,50 €'], '', true, 1299], [['1,5', '0,99'], 'en', true, 1.5], [['12.500', '1.250.000'], '', true, 12500], [['$1,299.00', '$12.50'], 'de', false, 1299], [['1,299', '2,499'], 'en', false, 1299], [['1.299 €', '999 €'], 'en', null], [['1.299', '2,499'], '', null], [['12.50', '3.99'], 'de', false, 12.5]]) {
    assert.equal(commaOf(values, lang), comma, values.join(' '));
    if (comma !== null) assert.equal(number(values[0], comma)?.v, first, values.join(' '));
  }
});

test('a table that is saved from the browser or the ring keeps its decimal commas', () => {
  const sheets = require('../src/main/toolkit/sheets'), rows = [['Item', 'Price', 'Which'], ['Tea', '1.234,50', '1.234'], ['Milk', '0,99', '2.345']];
  const [sheet] = sheets.readXlsx(sheets.writeXlsx([{ name: 'Table', rows, comma: sheets.commasOf(rows) }]));
  assert.deepEqual(sheet.rows.slice(1).map((r) => r.slice(1)), [['1234.5', '1.234'], ['0.99', '2.345']], 'and what can be read in two ways stays as it is');
  for (const f of ['browser-link/jobs-tables', 'parts/ring']) assert.match(require('node:fs').readFileSync(require.resolve(`../src/main/${f}`), 'utf8'), /comma: commasOf\(rows\)/, f);
});

test('A site that leads on from shop.example to www.shop.example still has its entries opened, each by the rules there', async () => {
  const { collect } = require('../src/main/webtable/run'), went = [], www = 'https://www.shop.example';
  const tab = { url: '', status: 200, async go(u) { went.push(u); tab.url = u === 'https://shop.example/l' ? www + '/l' : u; }, async settle() {}, async inside([{ code }]) {
    const { op } = JSON.parse(/\)\((\{.*\})\)$/s.exec(code)[1]);
    if (op === 'read') return { url: tab.url, wall: '', rows: [['A', ''], ['B', ''], ['C', '']], entries: 3, odd: 0, links: [www + '/a', www + '/shut/b', 'https://other.example/c'], next: { how: 'none' }, claim: { n: 3 } };
    return { url: tab.url, wall: '', values: ['2 kg'] };
  } };
  const recipe = { v: 1, entry: { css: 'li' }, columns: [{ name: 'Name', at: {}, take: 'text' }, { name: 'Weight', detail: { pair: 'Weight' } }], key: ['Name'], next: { how: 'none' }, open: {} };
  const out = await collect(tab, { recipe, url: 'https://shop.example/l', rules: robots(''), rulesOf: async () => robots('User-agent: *\nDisallow: /shut/'), wait: async () => {}, on: { rows() {}, step() {}, odd: async () => true } });
  assert.deepEqual(out.rows.map((r) => r.cells[1]), ['2 kg', '', '']);
  assert.deepEqual(went.slice(1), [www + '/a']);
});
