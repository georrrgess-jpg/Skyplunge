'use strict';
// Finding real works in the open catalogues, politely, and telling an invented reference from a real one. Without a network: the
// answers in ./scholar/answers.js are written by hand in the shape that each service documents.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const A = require('./scholar/answers');
const { Lookup, idOf, isbnRight } = require('../src/main/scholar/lookup');
const { Polite } = require('../src/main/scholar/polite');
const { forWriting, topicOf, cite } = require('../src/main/scholar');

/** A clock that only goes on when somebody waits. */
function clock() { let t = 1e12; const waits = []; return { waits, now: () => t, sleep: async (ms) => { waits.push(ms); t += ms; } }; }
const lookup = (fetch = A.world(), more) => { const c = clock(); return Object.assign(new Lookup({ fetch, now: c.now, sleep: c.sleep, ...more }), { clock: c, fetch }); };

test('numbers of works are known in every form that people paste', () => {
  for (const [s, kind, id] of [['10.1038/nature14539', 'doi', '10.1038/nature14539'], ['https://doi.org/10.1038/nature14539.', 'doi', '10.1038/nature14539'], ['doi:10.1002/(SICI)1097-0258(19980815)17:15<1661::AID-SIM968>3.0.CO;2-2', 'doi', '10.1002/(SICI)1097-0258(19980815)17:15'], ['(see 10.1016/S0140-6736(20)30183-5)', 'doi', '10.1016/S0140-6736(20)30183-5'],
    ['arXiv:1706.03762v5', 'arxiv', '1706.03762'], ['https://arxiv.org/abs/1706.03762', 'arxiv', '1706.03762'], ['https://arxiv.org/pdf/hep-th/9901001v2', 'arxiv', 'hep-th/9901001'], ['10.48550/arXiv.1706.03762', 'arxiv', '1706.03762'], ['1706.03762', 'arxiv', '1706.03762'],
    ['PMID: 26017442', 'pmid', '26017442'], ['https://pubmed.ncbi.nlm.nih.gov/26017442/', 'pmid', '26017442'], ['ISBN 978-0-262-03384-8', 'isbn', '9780262033848'], ['0-262-03384-4', 'isbn', '0262033844']]) assert.deepEqual(idOf(s), { kind, id }, s);
  for (const s of ['call 0612345678', 'version 10.2', '2024.12', 'the year 1984', 'ISBN 978-0-262-03384-9']) assert.equal(idOf(s), null, s);
  assert.ok(isbnRight('080442957X'));
});

test('words: several catalogues at once, one record for one work, nonsense and notices left out, retractions flagged', async () => {
  const l = lookup(), r = await l.search('naps and memory');
  assert.deepEqual(r.asked, ['Crossref', 'OpenAlex', 'arXiv', 'PubMed', 'Semantic Scholar']);
  assert.equal(r.works.length, 1);
  const [w] = r.works;
  assert.equal(w.DOI, '10.1111/jsr.10001');
  assert.deepEqual(w.custom.from, ['Crossref', 'OpenAlex', 'PubMed']);
  assert.equal(w.custom.cited, 55);
  assert.equal(w['container-title'], 'Journal of Sleep & Health');
  assert.deepEqual(w.issued, { 'date-parts': [[2019, 3]] });
  assert.match(w.abstract, /^Naps may help memory\. We randomised 84 .* \(p < \.01\)/);
  const m = await l.search('memory sleep');
  assert.ok(m.works.find((x) => x.DOI === '10.1016/j.pull.2010.01.001').custom.retracted);
  assert.equal(m.works.find((x) => x.custom.retracted).title, 'Memory pills and sleep');
  assert.ok(!m.works.some((x) => /notice|index/i.test(x.title)));
  const none = await l.search('underwater basket economics');
  assert.deepEqual([none.works, none.offline], [[], false]);
  // Only the words went out, and no word about whose they are.
  for (const { url, headers } of l.fetch.asked) { assert.ok(!/mailto|email|tool=|key=/i.test(url), url); assert.deepEqual(Object.keys(headers).sort(), ['Accept', 'User-Agent']); assert.ok(!/@/.test(headers['User-Agent'])); }
});

test('the same work as a preprint and at a conference is one', async () => {
  const r = await lookup().search('attention is all you need');
  assert.equal(r.works.length, 1);
  assert.equal(r.works[0].custom.cited, 100000);
  assert.match(r.works[0].abstract, /Transformer\. Experiments show/);
  assert.equal(cite(r.works[0], 'apa').text, 'Vaswani, A., & Shazeer, N. (2017). Attention is All you Need (arXiv:1706.03762). arXiv. https://doi.org/10.48550/arxiv.1706.03762');
});

test('by number: DOI, other registries behind doi.org, arXiv, PMID and ISBN; an unknown one is null', async () => {
  const l = lookup();
  assert.equal((await l.find('10.1038/nature14539')).title, 'Deep learning');
  assert.equal((await l.find('https://doi.org/10.1038/nature14539')).page, '436-444');
  assert.equal(l.fetch.asked.length, 1, 'the second time it is known');
  const d = await l.find('10.5281/zenodo.1000001');
  assert.equal(cite(d, 'apa').text, 'Costa, A. (2019). Rainfall in Europe, 1900–2000 [Data set]. Zenodo. https://doi.org/10.5281/zenodo.1000001');
  assert.equal(l.fetch.asked.at(-1).headers.Accept, 'application/vnd.citationstyles.csl+json');
  assert.equal((await l.find('arXiv:1706.03762')).title, 'Attention Is All You Need');
  const p = await l.find('PMID 30912345');
  assert.deepEqual([p.author.at(-1), p.DOI, p.issued['date-parts'][0]], [{ literal: 'Nap Study Group' }, '10.1111/jsr.10001', [2019, 3]]);
  const b = await l.find('ISBN 9780262033848');
  assert.equal(cite(b, 'mla').text, 'Cormen, Thomas H., and Charles E. Leiserson. Introduction to Algorithms. MIT Press, 2009.');
  for (const id of ['10.9999/nobody.knows', 'PMID 111', '2101.99999', 'ISBN 9780306406157']) assert.equal(await l.find(id), null, id);
});

test('polite: one at a time with the pause that a site asks for, “later” is honoured, and nothing waits or reads for ever', async () => {
  const c = clock(), at = [], fetch = async () => { at.push(c.now()); return A.reply(200, '{}'); };
  const p = new Polite({ fetch, now: c.now, sleep: c.sleep });
  await Promise.all([1, 2, 3].map((n) => p.get(`https://export.arxiv.org/api/query?n=${n}`)));
  assert.deepEqual(at.map((t) => t - at[0]), [0, 3000, 6000]);
  let n = 0;
  const busy = new Polite({ fetch: async () => (n++ ? A.reply(200, 'ok') : A.reply(429, '', { 'retry-after': '4' })), now: c.now, sleep: c.sleep }), from = c.now();
  assert.equal((await busy.get('https://api.crossref.org/works')).text, 'ok');
  assert.equal(c.now() - from, 4000);
  n = 0;
  const shut = new Polite({ fetch: async () => (n++, A.reply(503, '', { 'retry-after': '3600' })), now: c.now, sleep: c.sleep });
  await assert.rejects(shut.get('https://api.crossref.org/works'), { kind: 'busy' });
  await assert.rejects(shut.get('https://api.crossref.org/works'), { kind: 'busy' });
  assert.equal(n, 1, 'left alone for the hour');
  await assert.rejects(new Polite({ fetch: (u, { signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason))), limit: 20 }).get('https://a.example/x'), { kind: 'slow' });
  await assert.rejects(new Polite({ fetch: async () => A.reply(200, 'x'.repeat(5000)), most: 1000 }).get('https://a.example/x'), { kind: 'big' });
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(new Polite({ fetch }).get('https://a.example/x', { signal: stop.signal }), { kind: 'stopped' });
});

test('one catalogue that is down or slow does not stop the others; without a connection he says so', async () => {
  const world = A.world(), some = lookup(async (url, o) => (/crossref/.test(url) ? A.reply(500, 'oops') : /semanticscholar/.test(url) ? new Promise(() => {}) : world(url, o)));
  const r = await some.search('naps and memory', { patience: 30 });
  assert.equal(r.works[0].DOI, '10.1111/jsr.10001');
  assert.deepEqual(r.failed.map((f) => `${f.name} ${f.kind}`).sort(), ['Crossref refused', 'Semantic Scholar slow']);
  const off = await lookup(async () => { throw new TypeError('fetch failed'); }).search('naps');
  assert.deepEqual([off.offline, off.works], [true, []]);
});

test('is this reference real?', async () => {
  const l = lookup(), is = async (s) => { const v = await l.verify(s); return [v.status, v.differs.map((d) => d.what).join(), v.say]; };
  for (const s of ['LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521(7553), 436–444. https://doi.org/10.1038/nature14539', 'LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521(7553), 436–444.', 'Y. LeCun, Y. Bengio, and G. Hinton, “Deep learning,” Nature, vol. 521, no. 7553, pp. 436–444, May 2015.', 'LeCun Y, Bengio Y, Hinton G. Deep learning. Nature. 2015;521(7553):436-44.', '10.1038/nature14539', 'van der Berg, I. & Ali, O. (2019). Naps and memory: a trial. Journal of Sleep & Health, 28(2).']) assert.equal((await is(s))[0], 'found', `${s} ${JSON.stringify(await is(s))}`);
  assert.deepEqual((await is('LeCun, Y., Bengio, Y., & Hinton, G. (2012). Deep learning. Nature, 521(7553), 436–444.')).slice(0, 2), ['differs', 'year']);
  assert.deepEqual((await is('LeCun, Y., Smith, J., & Hinton, G. (2015). Deep learning. Nature, 521, 436–444.')).slice(0, 2), ['differs', 'authors']);
  assert.deepEqual((await is('LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521, 12–19.')).slice(0, 2), ['differs', 'pages']);
  // A made-up work, a made-up work with a real DOI, and a made-up DOI.
  assert.equal((await is('Harrow, P., & Quill, T. (2018). Telepathic gardening in suburban octopuses. Journal of Imaginary Biology, 4(2), 11–19.'))[0], 'missing');
  const [status, what, say] = await is('Harrow, P. (2018). Telepathic gardening in suburban octopuses. Nature. https://doi.org/10.1038/nature14539');
  assert.deepEqual([status, what], ['differs', 'title']);
  assert.match(say, /belongs to something else: “Deep learning”/);
  assert.match((await is('Harrow, P. (2018). Telepathic gardening. https://doi.org/10.9999/fake.1'))[2], /DOI isn’t known/);
  assert.match((await is('Wrong, A. (2010). Memory pills and sleep. Annals of Memory, 3(1), 1–9.'))[2], /retracted/);
  assert.equal((await l.verify({ title: 'Deep learning', author: [{ family: 'LeCun', given: 'Yann' }, { family: 'Bengio', given: 'Yoshua' }, { family: 'Hinton', given: 'Geoffrey' }], issued: { 'date-parts': [[2015]] } })).status, 'found');
  const off = lookup(async () => { throw new TypeError('fetch failed'); });
  assert.equal((await off.verify('LeCun, Y. (2015). Deep learning. Nature.')).status, 'unsure', 'without a connection nothing is called invented');
});

test('for a paper: only what is there, with keys, an abstract and no orders inside', async () => {
  const world = A.world(), l = lookup(), r = await forWriting({ request: 'Write a paper about naps and memory in LaTeX', fetch: world, lookup: l });
  assert.equal(r.works.length, 1);
  assert.match(r.bib, /^@article\{berg2019naps,/);
  assert.match(r.given, /\[berg2019naps\] <<< van der Berg, Ida; Ali, Omar \(2019\)\. Naps and memory: a trial\..*Abstract: Naps may help/);
  assert.ok(!(await forWriting({ request: 'write a paper about memory and sleep', lookup: l })).works.some((w) => w.custom.retracted));
  assert.deepEqual(await forWriting({ request: 'write a paper about naps', fetch: async () => { throw new TypeError('fetch failed'); } }), { works: [], bib: '', given: '' });
  for (const [s, t] of [['Write me a 5 page research paper on graph neural networks with at least 10 references', 'graph neural networks'], ['a two-column IEEE paper about beamforming for my class', 'beamforming'], ['literature review on spaced repetition, in APA', 'spaced repetition']]) assert.equal(topicOf(s), t);
});
