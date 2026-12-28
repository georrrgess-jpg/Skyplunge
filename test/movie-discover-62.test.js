'use strict';
// Synthetic catalog replies and an in-memory socket only. No account, live
// requests, desktop, provider launch or access to real viewing history.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { suggest, lookup, picture, SERVICES, COUNTRIES, GENRES, trusted } = require('../src/main/movies/discover');

const reasons = ['The brisk pace suits your mood.', 'The playful humor is right up your street.'];
const pick = (title = 'Silver Kite', extra = {}) => ({ title, year: 2019, kind: 'movie', genre: 'adventure', reasons, ...extra });
const profile = (extra = {}) => ({
  people: [
    { name: 'Viewer Alpha', age: 18, mood: 'exciting', kind: 'any', minutes: 120, private: 'hidden profile note' },
    { name: 'Viewer Beta', age: 10, mood: 'funny', kind: 'any', minutes: 90 },
  ],
  country: 'US', services: ['Netflix'], seen: ['The Tall Tale'],
  feedback: [{ title: 'Green Feather', year: 2018, kind: 'movie', minutes: 82, score: 1, word: 'great', who: 'Viewer Alpha' }],
  ...extra,
});
const url = 'https://www.netflix.com/title/12345678';
const offer = (extra = {}) => ({ package: { clearName: 'Netflix' }, monetizationType: 'FLATRATE', standardWebURL: url, ...extra });
function hit(title, content = {}, offers = [offer()], type = 'Movie') {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return {
    node: {
      __typename: type, offers,
      content: { title, originalReleaseYear: 2019, fullPath: '/us/movie/' + slug, runtime: 82, ageCertification: 'PG', ...content },
    },
  };
}
const json = (data) => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
function fixture(picks = [pick()], edges = (name) => [hit(name)]) {
  const state = { key: true, calls: [], reads: [], costs: [], answer: JSON.stringify({ picks }), account: new AbortController() };
  const socket = {
    accountSignal: state.account.signal,
    async once(body, opts) {
      state.calls.push({ body, opts });
      state.connecting?.();
      opts.beforeSend();
      state.sent = true;
      if (state.send) return state.send(opts);
      return { output: [{ type: 'message', content: [{ text: state.answer }] }] };
    },
  };
  const fetch = async (address, options) => {
    state.reads.push({ address, options });
    if (state.read) return state.read(address, options);
    if (address !== 'https://apis.justwatch.com/graphql') return json({ results: [] });
    const { variables } = JSON.parse(options.body);
    const data = {};
    for (let i = 0; variables['filter' + i]; i++)
      data['t' + i] = { edges: edges(variables['filter' + i].searchQuery, i) };
    return json({ data });
  };
  const thrift = {
    session: 4, cost: () => 0.001, refused: new Set(),
    pick: (how) => { state.how = how; return { model: 'fixture', tier: 'default', effort: 'none' }; },
  };
  const agent = { thrift, socket, spent: 0, limit: 1 };
  const talk = { chat: { sources: { fetch } }, addCost: (...args) => state.costs.push(args) };
  const ctx = { agent, talk, settings: { key: () => state.key } };
  // The whole evening: the one paid question, and then the free look at the film lists.
  const all = async (extra, signal = new AbortController().signal) => lookup(ctx, state.ideas = await suggest(ctx, profile(extra), signal), profile(extra), signal);
  return Object.assign(state, { ctx, agent, talk, all, run: async (...args) => (await all(...args)).picks });
}

test('one private, bounded request for eight picks and a single country-scoped title search', async () => {
  const picks = Array.from({ length: 10 }, (_, i) => pick('Kite ' + i, { url: 'https://pirate.invalid', rating: 'R', minutes: 10, minAge: 0 }));
  const f = fixture(picks);
  const out = await f.run();
  assert.equal(out.length, 8);
  assert.deepEqual(out[0], {
    ...pick('Kite 0'), country: 'US', minutes: 82, rating: 'PG', minAge: 8, service: 'Netflix',
    verified: true, url, sources: ['https://www.justwatch.com/us/movie/kite-0', url],
  });
  assert.equal(f.calls.length, 1);
  const { body, opts } = f.calls[0];
  assert.equal(body.store, false);
  assert.equal(body.tools, undefined);
  assert.equal(body.model, 'fixture');
  assert.ok(opts.aside && body.max_output_tokens <= 3000);
  assert.match(body.instructions, /eight/i);
  assert.match(body.instructions, /spoilers/i);
  assert.doesNotMatch(JSON.stringify(body), /Viewer Alpha|Viewer Beta|hidden profile/);
  const input = JSON.parse(body.input[0].content[0].text);
  assert.deepEqual(input.people[1], { age: 10, mood: 'funny', minutes: 90, kind: 'any' });
  assert.deepEqual(input.feedback, [{ title: 'Green Feather', word: 'great', score: 1, year: 2018, minutes: 82, kind: 'movie' }]);
  assert.deepEqual(f.costs, [[0.001, true, null, 'think', 4]]);
  assert.equal(f.reads.length, 1);
  const { address, options } = f.reads[0];
  assert.equal(address, 'https://apis.justwatch.com/graphql');
  assert.equal(options.method, 'POST');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'error');
  assert.doesNotMatch(options.body, /viewer|exciting|green feather|tall tale|netflix|pirate/i);
  const { query, variables } = JSON.parse(options.body);
  assert.equal(variables.country, 'US');
  assert.equal(variables.filter7.searchQuery, 'Kite 7');
  assert.equal(variables.filter8, undefined);
  assert.doesNotMatch(query, /Kite/);
  assert.match(query, /offers\(country: \$country/);
  assert.match(query, /content\(country: \$country/);
});

test('the youngest age and shortest time win even when the model claims suitability', async () => {
  const cases = [
    { ageCertification: 'G', runtime: 91 }, { ageCertification: 'PG-13' }, { ageCertification: 'TV-MA' },
    { ageCertification: 'NR' }, { ageCertification: 'PG (kids)' }, { ageCertification: null },
    { ageCertification: 'PG', runtime: 0 }, { ageCertification: 'G', runtime: 90 },
  ];
  const f = fixture(cases.map((_, i) => pick('Film ' + i, { minAge: 0, minutes: 10, verified: true })), (name, i) => [hit(name, cases[i])]);
  assert.deepEqual((await f.run()).map((p) => p.title), ['Film 7']);
  assert.equal(f.reads.length, 1, 'a rejected rating cannot be overturned by another catalog');
  const baby = fixture();
  assert.deepEqual(await baby.run({ people: [{ age: 18 }, { age: 0 }] }), []);
});

test('wrong title, year, format, region and ambiguous matches cannot lend their evidence to a pick', async () => {
  const cases = [
    (n) => [hit(n + ' Two')], (n) => [hit(n, { originalReleaseYear: 2018 })], (n) => [hit(n, {}, [], 'Show')],
    (n) => [hit(n, { fullPath: '/ca/movie/film' })], (n) => [hit(n), hit(n, { ageCertification: 'R' })],
    (n) => [hit(n, { fullPath: '//pirate.invalid/us/movie/test' })], (n) => [hit(n, { originalTitle: 'The Tall Tale' })],
    (n) => [hit(n, { fullPath: '/us/movie/test%2ffake' })],
  ];
  const f = fixture(cases.map((_, i) => pick('Film ' + i)), (name, i) => cases[i](name));
  assert.deepEqual(await f.run(), []);
});

test('local certificates, services and episode runtime are checked for series', async () => {
  const cases = ['U', '12A', 'PG-13', 'PG', 'TV-Y'];
  const f = fixture(cases.map((_, i) => pick('Show ' + i, { kind: 'series' })), (name, i) => [
    hit(name, { fullPath: '/uk/tv-series/show-' + i, ageCertification: cases[i], runtime: 42 }, [
      offer({ standardWebURL: 'https://www.netflix.com/us/title/12345678' }),
      offer({ package: { clearName: 'BBC iPlayer' }, monetizationType: 'FREE', standardWebURL: 'https://www.bbc.co.uk/iplayer/episodes/abcd1234/kites' }),
    ], 'Show'),
  ]);
  const out = await f.run({ country: 'uk', services: ['Netflix', 'BBC iPlayer'] });
  assert.deepEqual(out.map((x) => [x.title, x.minutes, x.country, x.service, x.minAge]), [
    ['Show 0', 42, 'GB', 'BBC iPlayer', 0], ['Show 3', 42, 'GB', 'BBC iPlayer', 8],
  ]);
  assert.equal(JSON.parse(f.reads[0].options.body).variables.country, 'GB');
  assert.equal(COUNTRIES.length, 14);
});

test('every supported country checks its own rating scale and never falls back to another one', async () => {
  const samples = {
    US: ['PG-13', 13], GB: ['12A', 12], CA: ['14A', 14], AU: ['PG', 15], NZ: ['M', 16], IE: ['15A', 15],
    DE: ['FSK 12', 12], FR: ['16', 16], ES: ['7', 7], IT: ['VM14', 14], NL: ['9', 9], BR: ['10', 10],
    MX: ['A', 0], IN: ['A', 18],
  };
  assert.deepEqual(Object.keys(samples), COUNTRIES);
  for (const [country, [rating, age]] of Object.entries(samples)) {
    const f = fixture([pick()], (name) => [hit(name, { ageCertification: rating, fullPath: '/' + country.toLowerCase() + '/movie/kite' })]);
    const run = (limit) => f.run({ country, people: [{ age: 18 }, { age: limit }] });
    const [row] = await run(age);
    assert.equal(row.minAge, age, country);
    assert.equal(row.rating, rating, country);
    if (age > 0) assert.deepEqual(await run(age - 1), [], country);
  }
});

test('the whole history is enforced locally and localized variants share one card', async () => {
  const seen = ['Old Favorite (2019)', ...Array.from({ length: 60 }, (_, i) => 'Earlier ' + i)];
  const picks = [pick('Old Favorite'), pick('New Kite'), pick('New-Kite'), pick('Nouveau'), pick('Coming Soon')];
  const f = fixture(picks, (name) => [name === 'Coming Soon' ? hit(name, { originalReleaseDate: '2099-01-01' }) :
    hit('New Kite', { originalTitle: 'Nouveau' })]);
  assert.deepEqual((await f.run({ seen })).map((r) => r.title), ['New Kite']);
  const input = JSON.parse(f.calls[0].body.input[0].content[0].text);
  assert.equal(input.seen.length, 40);
  assert.doesNotMatch(f.reads[0].options.body, /Old Favorite|New-Kite/);
});

test('untrusted or missing offers leave checked facts with no launch target or fabricated service', async () => {
  const offers = [
    [], [offer({ country: 'CA' })], [offer({ monetizationType: 'BUY' })], [offer({ monetizationType: 'RENT' })],
    [offer({ package: { clearName: 'Netflix Channel Plus' } })],
    [offer({ package: { clearName: 'Tubi TV' }, standardWebURL: 'https://tubitv.com/movies/12345/kites' })],
    [offer({ standardWebURL: 'https://www.netflix.com.evil.example/title/12345678' })],
    [offer({ standardWebURL: 'https://click.justwatch.com/a?r=https%3A%2F%2Fbad.example%2Ftitle%2F12345678' })],
  ];
  const f = fixture(offers.map((_, i) => pick('Film ' + i, { service: 'Netflix', url, verified: true })), (name, i) => [hit(name, {}, offers[i])]);
  const out = await f.run();
  assert.equal(out.length, 8);
  assert.ok(out.every((x) => !x.verified && x.url === '' && x.service === '' && x.sources.length === 1));
  assert.doesNotMatch(JSON.stringify(out), /example|netflix/i);
  assert.equal(f.reads.length, 1, 'no provider redirects are followed');
});

test('a trusted title can be extracted from a catalog wrapper without visiting the redirect', async () => {
  const wrapper = 'https://click.justwatch.com/a?foo=bar&r=' + encodeURIComponent(url + '?id=tracker#more');
  const f = fixture([pick()], (name) => [hit(name, {}, [offer({ standardWebURL: wrapper })])]);
  assert.equal((await f.run())[0].url, url);
  assert.equal(f.reads.length, 1);
});

test('official episode and Amazon title links survive catalog verification without other query parameters', () => {
  const { availability } = require('../src/main/movies/discover-services');
  const id = '12345678-dead-beef-abcd-012345678901';
  const routes = [
    ['Prime Video','Amazon Prime Video','https://watch.amazon.com/detail?gti=amzn1.dv.gti.' + id],
    ['Hulu','Hulu','https://www.hulu.com/watch/' + id],
    ['Max','HBO Max','https://play.hbomax.com/video/watch/' + id],
    ['Apple TV+','Apple TV','https://tv.apple.com/us/episode/first-episode/umc.cmc.1234567890'],
    ['Peacock','Peacock Premium','https://www.peacocktv.com/watch/asset/tv/example/1466970247/seasons/1/episodes/first-episode-1/' + id],
    ['Paramount+','Paramount Plus Essential','https://www.paramountplus.com/shows/example/video/12345678901234567A/title'],
  ];
  for (const [service,clearName,link] of routes) {
    const check = (standardWebURL) => availability([{ monetizationType:'FLATRATE', package:{ clearName }, standardWebURL }], [service], 'US', 'series');
    assert.deepEqual(check(link), { verified:true, service, url:link });
    assert.equal(check(link.replace('https://','https://fake.')).verified,false);
    assert.equal(trusted(service,link + '#extra'),false);
    assert.equal(trusted(service,link + '&next=bad'),false);
  }
  assert.equal(trusted('Prime Video', routes[0][2].replace('gti=','url=')),false);
  assert.equal(trusted('Apple TV+', routes[3][2], 'US', 'movie'),false);
  assert.equal(trusted('Hulu',routes[1][2],'FR'),false);
});

test('only exact provider title routes pass the independent launch check', () => {
  const id = '12345678-dead-beef-abcd-012345678901';
  const valid = [
    url, 'https://www.disneyplus.com/browse/entity-' + id, 'https://www.amazon.com/gp/video/detail/B01ABC2345',
    'https://www.hulu.com/movie/silver-kite-' + id, 'https://play.max.com/show/' + id,
    'https://tv.apple.com/us/show/silver-kite/umc.cmc.1234567890', 'https://www.paramountplus.com/shows/silver-kite/',
    'https://www.peacocktv.com/watch/asset/movies/silver-kite/abc123456', 'https://tubitv.com/movies/12345/kites',
    'https://www.bbc.co.uk/iplayer/episodes/abcd1234/kites',
  ];
  assert.equal(valid.length, SERVICES.length);
  SERVICES.forEach((service, i) => {
    assert.ok(trusted(service, valid[i]), service);
    assert.ok(!trusted(service, valid[(i + 1) % valid.length]));
  });
  for (const bad of [
    'http://www.netflix.com/title/12345678', 'https://netflix.com@evil.example/title/12345678', url + '?next=https://evil.example',
    'https://user@netflix.com/title/12345678', 'https://www.netflix.com:443/title/12345678', 'https://www.netflix.com/login',
    'https://www.netflix.com', 'https://www.netflix.com/browse/../title/12345678', url + '#other', url + '%2f', 'file:///title/12345678',
  ]) assert.equal(trusted('Netflix', bad), false, bad);
  assert.equal(trusted('Prime Video', valid[2], 'GB'), false);
  assert.equal(trusted('Apple TV+', valid[5], 'US', 'movie'), false);
  assert.equal(trusted('Paramount+', 'https://www.paramountplus.com/shows/all/'), false);
  assert.equal(trusted('Hulu', valid[3], 'GB'), false);
  assert.equal(trusted('Max', valid[4].replace('play.', 'www.play.')), false);
  assert.equal(trusted('toString', url), false);
});

test('a matching local Apple movie supplies facts only when JustWatch is down', async () => {
  const source = 'https://itunes.apple.com/us/movie/silver-kite/id123456';
  const item = { country: 'USA', kind: 'feature-movie', trackName: 'Silver Kite', contentAdvisoryRating: 'G',
    trackTimeMillis: 83 * 60000 + 20, releaseDate: '2019-02-12T00:00:00Z', trackViewUrl: source + '?affiliate=123' };
  const f = fixture([pick(), pick('Tiny Show', { kind: 'series' })]);
  f.read = (address) => address.includes('justwatch') ? new Response(null, { status: 503 }) : json({ results: [item] });
  assert.deepEqual(await f.run({ services: ['Apple TV+'] }), [
    { ...pick(), country: 'US', minutes: 84, rating: 'G', minAge: 0, url: '', service: '', verified: false, sources: [source] },
  ]);
  assert.equal(f.reads.length, 2);
  const request = new URL(f.reads[1].address);
  assert.equal(request.origin, 'https://itunes.apple.com');
  assert.equal(request.searchParams.get('country'), 'US');
  assert.equal(request.searchParams.get('term'), 'Silver Kite');
  for (const change of [{ country: 'GBR' }, { trackViewUrl: source.replace('/us/', '/ca/') }, { contentAdvisoryRating: 'R' }, { trackTimeMillis: null }]) {
    const other = fixture();
    other.read = () => json({ results: [{ ...item, ...change }] });
    assert.deepEqual(await other.run(), []);
  }
});

test('no search for repeats, wrong format, malformed reasons, links or likely spoilers', async () => {
  const f = fixture([
    pick('THE TALL TALE!'), pick('Green Feather'), pick('Another Show', { kind: 'series' }),
    pick('One', { reasons: [reasons[0]] }), pick('Two', { reasons: ['Comedy. Two lines.', reasons[1]] }),
    pick('Three', { reasons: ['You learn who dies.', reasons[1]] }), pick('Four', { reasons: ['Try bad.example.', reasons[1]] }),
    pick('Five', { reasons: ['<script>', reasons[1]] }),
  ]);
  assert.deepEqual(await f.run({ people: [{ age: 18, kind: 'movie' }, { age: 18 }] }), []);
  assert.deepEqual(f.ideas.map((x) => x.title), ['Another Show'], 'a series where only films were asked for is kept in reserve, and nothing else');
  const malformed = fixture();
  malformed.answer = 'No. ' + malformed.answer;
  assert.deepEqual(await malformed.run(), []);
  assert.equal(malformed.reads.length, 0);
  const claims = fixture([pick('Made Up', { reasons: ['You can get it on Netflix.', reasons[1]] })]);
  assert.deepEqual(await claims.run(), []);
  assert.equal(claims.reads.length, 0);
});

test('malformed, oversized or redirected responses are a fault, and lend their evidence to nothing', async () => {
  const good = { data: { t0: { edges: [hit('Silver Kite')] } } };
  for (const bad of [
    () => new Response('not JSON'),
    () => json({ ...good, extra: 'x'.repeat(1024 * 1024) }),
    () => Object.defineProperty(json(good), 'redirected', { value: true }),
    () => Object.defineProperty(json(good), 'url', { value: 'https://unrelated.example/catalog' }),
    () => { throw Error('offline'); },
  ]) {
    const f = fixture();
    f.read = bad;
    assert.deepEqual(await f.all(), { picks: [], spare: [{ ...pick(), why: 'unchecked' }], fault: true });
    assert.equal(f.calls.length, 1);
    assert.equal(f.reads.length, 2, 'only the primary search and the movie metadata fallback');
  }
});

test('invalid limits, country, missing key, stopped requests and exhausted budgets spend nothing', async () => {
  const f = fixture();
  for (const age of [null, undefined, '10', -1, 7.2, Infinity])
    await assert.rejects(f.run({ people: [{ age }] }), /age limit/);
  await assert.rejects(f.run({ country: 'ZZ' }), /country/);
  await assert.rejects(f.run({}, AbortSignal.abort()), { name: 'AbortError' });
  f.key = false;
  await assert.rejects(f.run(), { code: 'auth' });
  f.key = true;
  f.agent.spent = f.agent.limit;
  await assert.rejects(f.run(), { code: 'budget' });
  assert.equal(f.calls.length, 0);
  f.agent.spent = 0;
  f.connecting = () => { f.agent.spent = f.agent.limit; };
  await assert.rejects(f.run(), { code: 'budget' });
  assert.equal(f.sent, undefined);
  assert.deepEqual(f.costs, []);
  assert.deepEqual(f.reads, []);
});

test('a failure never retries and a late receipt is attributed to the original session', async () => {
  const f = fixture();
  f.send = () => { throw Object.assign(new Error('lost'), { cut: true }); };
  await assert.rejects(f.run(), /lost/);
  assert.equal(f.calls.length, 1);
  f.agent.thrift.session++;
  f.calls[0].opts.onLate({ usage: { input_tokens: 5 } });
  assert.deepEqual(f.costs, [[0.001, true, null, 'think', 4]]);
  assert.equal(f.reads.length, 0);
});

test('cancellation and changing accounts stop catalog work with no partial results or fallback', async () => {
  for (const change of [false, true]) {
    const f = fixture(), caller = new AbortController();
    f.read = () => { (change ? f.account : caller).abort(); throw Error('stopped'); };
    await assert.rejects(f.run({}, caller.signal), { name: 'AbortError' });
    assert.equal(f.reads.length, 1);
    assert.equal(f.reads[0].options.signal.aborted, true);
  }
});

test('a fault of the catalog is told from a real lack of matches, and asking it again costs nothing', async () => {
  const f = fixture([pick('One'), pick('Two', { kind: 'series' })]), read = f.read;
  f.read = () => { throw Error('offline'); };
  const none = await f.all();
  assert.deepEqual([none.fault, none.picks, none.spare.map((x) => [x.title, x.why, x.url])], [true, [], [['One', 'unchecked', undefined], ['Two', 'unchecked', undefined]]]);
  f.read = read;
  const again = await lookup(f.ctx, [pick('One')], profile(), new AbortController().signal);
  assert.deepEqual([again.fault, again.picks.map((x) => x.title)], [false, ['One']]);
  assert.equal(f.calls.length, 1, 'OpenAI was asked once');
  assert.equal(f.costs.length, 1);
  const known = { 'Too Long': { runtime: 130 }, 'Too Old': { ageCertification: 'R' }, 'No Rating': { ageCertification: null } };
  const g = fixture([...Object.keys(known).map((n) => pick(n)), pick('Unheard Of'), pick('A Show', { kind: 'series' })],
    (name) => name === 'Unheard Of' ? [] : [hit(name, known[name], [offer()], name === 'A Show' ? 'Show' : 'Movie')]);
  const real = await g.all({ people: [{ age: 18, kind: 'movie' }, { age: 10, minutes: 90 }] });
  assert.equal(real.fault, false);
  assert.deepEqual(real.spare.map((x) => [x.title, x.why]), [['Too Long', 'long'], ['Unheard Of', 'unknown'], ['A Show', 'kind']], 'nothing for older viewers is ever kept in reserve');
});

test('with adults alone a film without a certificate is no risk, with a child it is', async () => {
  const unrated = () => fixture([pick()], (name) => [hit(name, { ageCertification: null })]);
  const [row] = await unrated().run({ people: [{ age: 18 }, { age: 18 }] });
  assert.deepEqual([row.title, row.rating, row.minAge], ['Silver Kite', '', 18]);
  assert.deepEqual(await unrated().all(), { picks: [], spare: [], fault: false });
});

test('the kind of film is one of those that have a poster, and costs one word', async () => {
  const f = fixture([pick('One', { genre: 'space' }), pick('Two', { genre: '<b>noir</b>' })]);
  assert.deepEqual((await f.run()).map((x) => x.genre), ['space', '']);
  assert.ok(GENRES.length === 12 && GENRES.every((g) => f.calls[0].body.instructions.includes(g)));
  const fenced = fixture();
  fenced.answer = '```json\n' + fenced.answer + '\n```';
  assert.equal((await fenced.run()).length, 1, 'an answer in a code fence is an answer');
});

test('the film’s own picture comes from the one picture host, is a picture, and is not too large', async () => {
  const path = '/poster/1234/s332/silver-kite.jpg', f = fixture([pick()], (name) => [hit(name, { posterUrl: path })]);
  const [row] = await f.run(), signal = new AbortController().signal, jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(400)]);
  assert.equal(row.poster, path);
  f.read = () => new Response(jpeg);
  assert.equal(await picture(f.ctx, row, signal), 'data:image/jpeg;base64,' + jpeg.toString('base64'));
  assert.equal(f.reads.at(-1).address, 'https://images.justwatch.com' + path);
  assert.equal(f.reads.at(-1).options.credentials, 'omit');
  for (const bad of [new Response('<svg onload=x>' + 'x'.repeat(200)), new Response(Buffer.concat([jpeg, Buffer.alloc(500 * 1024)])), new Response(null, { status: 404 })]) {
    f.read = () => bad;
    assert.equal(await picture(f.ctx, row, signal), '');
  }
  const n = f.reads.length;
  for (const poster of ['', undefined, '//evil.example/a.jpg', '/poster/1/s332/../../x', 'https://evil.example/poster/1/s332/a.jpg']) assert.equal(await picture(f.ctx, { poster }, signal), '');
  assert.equal(f.reads.length, n, 'nothing else is fetched');
  const odd = fixture([pick()], (name) => [hit(name, { posterUrl: 'https://evil.example/a.jpg' })]);
  assert.equal((await odd.run())[0].poster, undefined);
});

test('a catalog that has no pictures to give is asked without them', async () => {
  const f = fixture([pick()]), bodies = [];
  f.read = (address, options) => {
    bodies.push(options.body);
    if (options.body.includes('posterUrl')) return bodies.length % 2 ? json({ errors: [{ message: 'unknown field' }] }) : new Response('{}', { status: 400 });
    return json({ data: { t0: { edges: [hit('Silver Kite')] } } });
  };
  assert.equal((await f.run()).length, 1);
  assert.equal(bodies.length, 2);
});
