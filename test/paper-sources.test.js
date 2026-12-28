'use strict';
// Where the paper gets its news without a typed address: the list behind the interests, the feed of a site found from its name,
// feeds of every common form, articles and pictures only where the site allows them, and a paper as long as it says.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const feeds = require('../src/main/daily/feeds');
const { SOURCES, INTERESTS, named, plan } = require('../src/main/daily/sources');
const { prefs, groups, choose, packet, edition, reading, length, BRIEF } = require('../src/main/daily/paper');

const now = new Date().toUTCString(), site = 'https://gazette.example.org';
// Written by hand after the public formats, since the network of the tests reaches no news site.
const RSS = `<?xml version="1.0" encoding="UTF-8"?><?xml-stylesheet href="/style.xsl"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel><title><![CDATA[Harbor Gazette &amp; Post]]></title><link>${site}/</link><atom:link href="${site}/feed" rel="self"/><description>News</description>
<image><url>${site}/logo.png</url><title>Logo</title><link>${site}</link></image>
<item><title><![CDATA[Canal path opens after ten years]]></title><description><![CDATA[<p>Walkers can use it again.</p><img src="${site}/dot.gif" width="1" height="1"/>]]></description><link>${site}/canal?at=rss&amp;via=1</link><guid isPermaLink="false">x1</guid><pubDate>${now}</pubDate>
<media:thumbnail width="240" height="135" url="${site}/small.jpg"/><media:content medium="image" url="${site}/large.jpg" width="1200"/></item>
<item><title>Bakery &amp;amp; mill &#8216;reopen&#8217; &#x2014; at last</title><description>&lt;p&gt;Bread at seven.&lt;/p&gt; &lt;a href="x"&gt;More&lt;/a&gt;</description><guid>${site}/bakery</guid><dc:date>${new Date().toISOString()}</dc:date><enclosure url="${site}/bread.png" type="image/png" length="1"/></item>
<item><title>A long one</title><link>${site}/long</link><description>Short.</description><content:encoded><![CDATA[<figure><img src="${site}/in-text.jpg?w=900"></figure><p>${'Every word of the article is here for anyone to read. '.repeat(20)}</p><script>track()</script>]]></content:encoded><pubDate>${now}</pubDate></item>
<item><title>Old news</title><link>${site}/old</link><description>x</description><pubDate>Mon, 01 Jan 2024 08:00:00 GMT</pubDate></item>
<item><title>Without a link</title><description>x</description></item></channel></rss>`;
const ATOM = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/"><title type="text">Field Notes</title><link rel="self" href="${site}/atom.xml"/>
<entry><title type="html">Small telescope finds a &lt;b&gt;ring&lt;/b&gt;</title><link rel="replies" href="${site}/ring#comments"/><link rel="alternate" type="text/html" href="${site}/ring"/><link rel="edit" href="${site}/edit"/><updated>${new Date().toISOString()}</updated><summary type="html">&lt;p&gt;A class saw it first.&lt;/p&gt;</summary><media:group><media:thumbnail url="${site}/ring.jpg"/></media:group></entry></feed>`;
const RDF = `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel rdf:about="${site}"><title>Old form</title></channel><item rdf:about="${site}/a"><title>Rivers rise</title><link>${site}/a</link><description>By an inch.</description><dc:date>${new Date().toISOString()}</dc:date></item></rdf:RDF>`;

test('Feeds of every common form are read: titles, words, links, dates, pictures and whole articles', () => {
  const [a, b, c, ...rest] = feeds.parse(RSS, site + '/feed');
  assert.deepEqual(rest, [], 'nothing older than two weeks, and nothing without a link');
  assert.equal(a.title, 'Canal path opens after ten years');
  assert.equal(a.summary, 'Walkers can use it again.');
  assert.equal(a.link, site + '/canal?at=rss&via=1');
  assert.equal(a.picture, site + '/large.jpg', 'the largest one, not the counting dot');
  assert.equal(b.title, 'Bakery & mill ‘reopen’ — at last');
  assert.equal(b.summary, 'Bread at seven. More');
  assert.equal(b.link, site + '/bakery', 'a guid that is an address');
  assert.equal(b.picture, site + '/bread.png');
  assert.ok(b.date > 0);
  assert.equal(c.summary, 'Short.');
  assert.ok(length(c.text) >= 200 && !/track|</.test(c.text));
  assert.equal(c.picture, site + '/in-text.jpg?w=900');
  const [ring] = feeds.parse(ATOM, site + '/atom.xml');
  assert.deepEqual([ring.title, ring.link, ring.summary, ring.picture], ['Small telescope finds a ring', site + '/ring', 'A class saw it first.', site + '/ring.jpg']);
  assert.deepEqual(feeds.parse(RDF, site + '/rdf').map((x) => [x.title, x.link, x.summary, x.date > 0]), [['Rivers rise', site + '/a', 'By an inch.', true]]);
  assert.throws(() => feeds.parse('<!DOCTYPE rss [<!ENTITY x "y">]>' + RDF, site));
  assert.deepEqual(feeds.parse('<html><body>Not a feed</body></html>', site), [], 'a page is no feed');
});

test('The list behind the interests is whole, and every address is one that may be asked', () => {
  assert.deepEqual(INTERESTS, ['World', 'US news', 'Business', 'Science', 'Tech', 'Sports', 'Culture', 'Local']);
  assert.ok(SOURCES.length >= 30);
  assert.equal(new Set(SOURCES.map((s) => s.url)).size, SOURCES.length);
  for (const s of SOURCES) assert.equal(feeds.address(s.url), s.url);
  for (const i of INTERESTS) assert.ok(SOURCES.filter((s) => s.interest === i).length >= 4, i);
  assert.ok(named('BBC').length > 4 && named('bbc')[0].name === 'BBC World');
  assert.deepEqual(['the guardian world', 'NYT', 'verge'].map((x) => named(x).map((s) => s.name)), [['The Guardian World'], ['The New York Times'], ['The Verge']]);
  assert.deepEqual(named('Harbor Gazette'), []);
  const p = plan({ interests: ['World', 'Local'], feeds: [site + '/feed'], names: { [site + '/feed']: 'Harbor Gazette' }, off: [SOURCES[0].url], town: SOURCES.at(-1).url });
  assert.deepEqual(p.first.map((s) => s.name), ['Harbor Gazette', 'NPR World', 'The Guardian World', 'BBC London (London)'], 'only the place they live near, and nothing they took out');
  assert.equal(p.then.some((s) => s.interest === 'Local'), false);
  assert.equal(p.outside.interest, 'Culture');
});

/** A pretend internet. @returns { get, asked } */
function net(pages) {
  const asked = [];
  return { asked, get: async (url) => {
    asked.push(url);
    const r = pages[url];
    if (r === undefined) return url.endsWith('/robots.txt') ? { status: 404, headers: {}, text: '' } : { status: 404, headers: {}, text: '' };
    if (r instanceof Error) throw r;
    return { status: 200, headers: {}, ...(typeof r === 'string' ? { text: r } : r) };
  } };
}
const PAGE = `<!doctype html><html><head><link rel="stylesheet" href="a.css"><link rel="alternate" type="application/rss+xml" title="Harbor Gazette » Comments Feed" href="/comments/feed/"><link rel='alternate' type='application/rss+xml' title='Harbor Gazette' href='/news/feed.xml'></head><body></body></html>`;

test('A site is found from its address or its name, by the feed its page names or the usual places', async () => {
  let n = net({ [site + '/']: PAGE, [site + '/news/feed.xml']: RSS });
  assert.deepEqual(await feeds.discover('gazette.example.org', null, n.get), { url: site + '/news/feed.xml', name: 'Harbor Gazette & Post' });
  assert.equal(n.asked.some((u) => /comments/.test(u)), false);
  assert.equal(n.asked.filter((u) => u.endsWith('robots.txt')).length, 1, 'the rules are asked once');
  // From the name alone, with "www." in front and no feed named on the page.
  n = net({ 'https://dailyharbor.com/': new Error('no answer'), 'https://www.dailyharbor.com/': '<html><head></head></html>', 'https://www.dailyharbor.com/feed/': ATOM });
  assert.deepEqual(await feeds.discover('The Daily Harbor', null, n.get), { url: 'https://www.dailyharbor.com/feed/', name: 'Field Notes' });
  // The address of the feed itself, and one that moved.
  assert.equal((await feeds.discover(site + '/feed', null, net({ [site + '/feed']: RSS }).get)).url, site + '/feed');
  assert.equal((await feeds.discover(site, null, net({ [site + '/']: { status: 301, headers: { location: 'https://new.example.org/' } }, 'https://new.example.org/': PAGE, 'https://new.example.org/news/feed.xml': RSS }).get)).url, 'https://new.example.org/news/feed.xml');
  await assert.rejects(feeds.discover('nowhere at all', null, net({}).get), /can’t reach nowhereatall\.com/);
  await assert.rejects(feeds.discover(site, null, net({ [site + '/']: '<html></html>' }).get), /no feed that I can read/);
  await assert.rejects(feeds.discover(site, null, net({ [site + '/']: PAGE, [site + '/robots.txt']: 'User-agent: *\nDisallow: /' }).get), /doesn’t allow/);
  for (const bad of ['', '!!!', 'https://192.168.0.4/', 'https://localhost', 'https://me:pw@example.org']) await assert.rejects(feeds.discover(bad, null, async () => assert.fail('asked')), bad);
});

const LINE = 'The council promised the path in 2015 but ran out of money when a bridge had to be rebuilt.';
test('An article is read only where the site allows it and nobody has to pay', async () => {
  const html = `<html><body><nav><p>Home News Sports Weather Opinion Video Podcasts Games</p></nav><article><h1>Path</h1><p>${LINE}</p><p>Too short.</p><aside><p>${LINE} Not this.</p></aside><p>Now two small bridges &amp; willows hold the bank where it slipped.</p><p>Subscribe to our newsletter and never miss a story like this one again.</p></article></body></html>`;
  assert.equal(feeds.articleOf(html), LINE + ' Now two small bridges & willows hold the bank where it slipped.');
  assert.match(feeds.articleOf(`<script type="application/ld+json">${JSON.stringify({ '@graph': [{ '@type': 'NewsArticle', articleBody: (LINE + ' ').repeat(9) }] })}</script>` + html), /^(?:The council.*){9}$/);
  for (const closed of ['<meta name="robots" content="index, noai">', '<meta content="nosnippet" name="robots">', '<script type="application/ld+json">{"isAccessibleForFree": "False"}</script>']) assert.equal(feeds.articleOf(closed + html), '', closed);
  assert.equal(feeds.articleOf('<div>Nothing marked as an article</div>'), '');
  const at = site + '/canal';
  assert.match(await feeds.article(at, null, net({ [at]: html }).get), /2015/);
  await assert.rejects(feeds.article(at, null, net({ [at]: html, [site + '/robots.txt']: 'User-agent: SkyplungePaper\nDisallow: /canal' }).get), /opted out/);
  await assert.rejects(feeds.article(at, null, net({ [at]: { text: html, headers: { 'x-robots-tag': 'noai' } } }).get));
  // A move to an address inside the house is not followed.
  await assert.rejects(feeds.article(at, null, net({ [at]: { status: 302, headers: { location: 'https://192.168.1.1/' } } }).get));
});

test('A picture counts by its first bytes, whatever the site calls it', async () => {
  const at = site + '/a.jpg', jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
  assert.deepEqual(await feeds.picture(at, null, net({ [at]: { bytes: jpeg } }).get), { type: 'image/jpeg', bytes: jpeg });
  for (const bytes of [Buffer.from('<svg onload="x()">'), Buffer.from('RIFF1234AVI '), Buffer.alloc(0)]) await assert.rejects(feeds.picture(at, null, net({ [at]: { bytes } }).get));
});

const story = (i, words, more = {}) => ({ title: `Headline number${i} about subject${i} today`, link: `${site}/${i}`, source: `s${i % 4}.example.org`, summary: 'A short line about it.', date: Date.now(), place: i % 5, interest: ['World', 'Tech', 'Science'][i % 3], ...(words && { text: Array.from({ length: words }, (_, k) => `w${i}x${k}`).join(' ') }), ...more });
/** A writer that uses exactly the words it is given room for. */
const written = (request) => ({ stories: request.stories.map((s) => ({ id: s.id, title: 'New headline here', body: Array.from({ length: Math.ceil(s.words / 10) }, (_, k) => `Own words of story ${s.id} in line ${k} go here`).join('. ') + '.' })) });

test('Three, five and ten minutes are three, five and ten minutes at 200 words a minute', () => {
  const items = Array.from({ length: 24 }, (_, i) => story(i, 600));
  for (const minutes of [3, 5, 10]) {
    const p = prefs({ interests: ['World', 'Tech', 'Science'], minutes }), picked = choose(groups(items, p), p, new Date(2026, 11, 28)), request = packet(picked);
    const issue = { stories: edition(picked, request, written(request)) }, { words, minutes: said } = reading(issue);
    assert.ok(Math.abs(words / 200 - minutes) <= minutes * 0.15, `${minutes} minutes: ${words} words`);
    assert.ok(Math.abs(said - minutes) <= 1, `${said} said for ${minutes}`);
    assert.equal(issue.stories.length, { 3: 5, 5: 6, 10: 8 }[minutes]);
  }
  // With only headlines to go by the paper is short, and says so instead of promising ten minutes.
  const p = prefs({ interests: ['World'], minutes: 10 }), picked = choose(groups(items.map(({ text, ...x }) => x), p), p, new Date(2026, 11, 28)), request = packet(picked);
  assert.ok(reading({ stories: edition(picked, request, written(request)) }).minutes <= 2);
});

test('The page is mixed, ends with something else, and one story told by two sites is one story', () => {
  const p = prefs({ interests: ['World', 'Tech'], minutes: 5, topics: 'subject7' });
  const world = Array.from({ length: 12 }, (_, i) => story(i * 3, 0, { interest: 'World', place: 0 })), tech = Array.from({ length: 4 }, (_, i) => story(i * 3 + 1, 0, { interest: 'Tech', place: 4 }));
  const pool = groups([...world, ...tech, story(50, 0, { outside: true, interest: 'Culture' }), { ...story(3), title: 'Headline number3 about subject3 now', link: site + '/other', source: 'other.example.org' }], p);
  assert.equal(pool.find((g) => g.items.length === 2).items.length, 2);
  assert.match(pool[0].items[0].title, /number7/, 'their topic goes first');
  const picked = choose(pool, p, new Date(2026, 11, 28));
  assert.equal(picked.stories.at(-1), picked.surprise);
  assert.equal(picked.surprise.interest, 'Culture');
  assert.ok(picked.stories.filter((g) => g.interest === 'Tech').length >= 2);
  assert.equal(groups([story(1), { ...story(2), title: 'Video: a dog on a bicycle' }], p).length, 1, 'what can only be watched is left out');
  assert.equal(choose(pool, { ...p, sunday: true }, new Date(2026, 11, 27)).stories.length, 8);
});

test('What was copied is taken out, and a story that is mostly copied is shown as the site’s own words', () => {
  const p = prefs({ interests: ['World'], minutes: 3 }), said = 'Walkers cross the old bridge again after volunteers spent ten summers on it.';
  const items = [0, 1].map((i) => story(i, 0, { summary: said + ' ' + LINE })), picked = choose(groups(items, p), p), request = packet(picked);
  const [a, b] = edition(picked, request, { stories: [
    { id: 0, title: 'Fresh', body: 'People may walk there once more. It took a decade. ' + LINE + ' Next the town decides about the end.' },
    { id: 1, title: 'https://bad.example', body: said + ' ' + LINE }] });
  assert.equal(a.body, 'People may walk there once more. It took a decade. Next the town decides about the end.');
  assert.equal(b.body, '');
  assert.equal(b.title, items[1].title);
  assert.equal(b.quote, said + ' ' + LINE);
  assert.match(BRIEF, /never take over nine or more words/);
});
