'use strict';
// Does the real scoreboard still answer the way Bob reads it? Asks ESPN, the exchange rates, the
// BBC and the service for sunrise once each, and holds what comes back against what ../src/main/live
// makes of it. Needs the internet and nothing else:
//   node test/live-check.js            all of it
//   node test/live-check.js --note     tells what is wrong without failing, as on the build machine
// In season it also shows for each league what Bob would say, to be read by a person.
const { Feed, HOSTS, games } = require('../src/main/live/feed');
const { LEAGUES, teams, same } = require('../src/main/live/teams');
const { Fans } = require('../src/main/live/fans');
const { Scores } = require('../src/main/live/scores');
const { understand } = require('../src/main/live/ask');
const { Money, PLACES } = require('../src/main/live/money');
const { News } = require('../src/main/live/news');
const { Sources } = require('../src/main/live/sources');
const { Sun } = require('../src/main/live/sun');
const { Weather } = require('../src/main/weather');

let failed = 0;
const check = (what, ok, more = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok   ' : 'FAIL '} ${what}${more ? ` (${more})` : ''}`);
  return ok;
};
const attempt = async (what, fn) => {
  const t = performance.now();
  try {
    const { ok = true, more = '' } = (await fn()) || {};
    return check(what, ok, `${[more, `${Math.round(performance.now() - t)} ms`].filter(Boolean).join(', ')}`);
  } catch (e) {
    return check(what, false, e.message);
  }
};

(async () => {
  const month = new Date().getMonth() + 1;
  for (const host of HOSTS) await attempt(`${new URL(host).host} answers`, async () => {
    const r = await fetch(`${host}/apis/site/v2/sports/basketball/nba/scoreboard`, { signal: AbortSignal.timeout(8000) });
    return { ok: r.ok && Array.isArray((await r.json()).events), more: `status ${r.status}` };
  });
  const feed = new Feed({ fetch, limit: 8000, hedge: 8000 });

  // --- every league: its games can be read, and its teams are those of the table ---
  for (const l of Object.values(LEAGUES)) {
    await attempt(`${l.name}: the scoreboard`, async () => {
      const raw = await feed.load(`${l.path}/scoreboard${l.query ? `?${new URLSearchParams(l.query)}` : ''}`), read = games(raw, l.key);
      const live = read.filter((g) => g.state === 'live'), odd = [...live, ...read.filter((g) => g.state === 'post')].filter((g) => g.home.score === null || g.away.score === null);
      return { ok: Array.isArray(raw.events) && read.length === raw.events.length && !odd.length, more: `${read.length} of ${raw.events?.length} games read, ${live.length} live, ${odd.length} without a score${l.months.includes(month) ? '' : ', out of season'}` };
    });
    if (l.college || ['ucl', 'uel'].includes(l.key)) continue;
    await attempt(`${l.name}: the teams`, async () => {
      const raw = await feed.load(`${l.path}/teams?limit=1000`), real = (raw.sports?.[0]?.leagues?.[0]?.teams || []).map((t) => t.team).filter(Boolean);
      const ours = teams.filter((t) => t.leagues.includes(l.key)), lost = real.filter((r) => !ours.some((t) => same(t, r))), gone = l.sport === 'soccer' ? [] : ours.filter((t) => !real.some((r) => same(t, r)));
      const abbr = ours.filter((t) => t.abbr).filter((t) => real.some((r) => same(t, r) && r.abbreviation.toLowerCase() !== t.abbr.toLowerCase()));
      const more = [`${real.length} teams`, lost.length && `not in the table: ${lost.map((r) => r.displayName).join(', ')}`, gone.length && `only in the table: ${gone.map((t) => t.full).join(', ')}`, abbr.length && `other short name: ${abbr.map((t) => t.full).join(', ')}`].filter(Boolean).join('; ');
      return { ok: real.length > 0 && !gone.length && (l.sport === 'soccer' ? lost.length <= 4 : !lost.length), more };
    });
    await new Promise((r) => setTimeout(r, 150)); // no hurry
  }

  // --- what he would say ---
  const scores = new Scores({ feed, fans: new Fans({}) });
  const one = (l) => teams.find((t) => t.leagues.includes(l.key));
  for (const l of Object.values(LEAGUES).filter((x) => x.months.includes(month) && !['ucl', 'uel', 'cbb', 'wcbb', 'cfb'].includes(x.key))) {
    const { full } = one(l);
    for (const text of [`What's the score of the ${full} game?`, `Did ${full} win?`, `When do ${full} play next?`]) await attempt(text, async () => {
      const ask = understand(text), r = ask && (await scores.find(ask));
      return { ok: !!r?.answer && !/undefined|NaN|null/.test(r.answer), more: r?.answer || (ask ? 'no answer' : 'not understood') };
    });
  }

  // --- the others ---
  for (let i = 0; i < PLACES.length; i++) await attempt(`exchange rates from ${PLACES[i].source}`, async () => ({ more: `1 euro is ${(await new Money({ fetch, limit: 8000 }).table(i)).rates.USD} US dollars` }));
  for (const [q, word] of [['Who is the president of France?', /president/i], ['What’s the latest version of Python?', /version|release/i]]) await attempt(`Wikipedia: ${q}`, async () => {
    const got = await new Sources({ fetch, limit: 8000 }).find(q);
    return { ok: got.startsWith('Wikipedia') && word.test(got), more: got.slice(0, 160).replace(/\n/g, ' ') };
  });
  const news = new News({ fetch, limit: 8000 });
  for (const topic of ['', 'world', 'business', 'technology', 'science', 'health', 'sport']) await attempt(`headlines ${topic}`, async () => ({ more: (await news.read(topic)).all[0] }));
  await attempt('sunset', async () => {
    const r = await new Sun({ weather: () => new Weather({ fetch, home: () => ({ town: 'London' }), fahrenheit: () => false }) }).answer({ kind: 'at', rise: false, day: 1, place: 'Paris' });
    return { ok: !!r, more: r?.answer };
  });
  console.log(failed ? `${failed} did not hold` : 'All of it holds');
  process.exitCode = failed && !process.argv.includes('--note') ? 1 : 0;
})();
