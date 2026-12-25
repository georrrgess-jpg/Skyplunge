'use strict';
// Scores without the model, against answers in the shape of the real service. No team in here is anybody's.
process.env.TZ = 'America/Toronto';
const test = require('node:test');
const assert = require('node:assert/strict');
const { event, scoreboard, schedule, teamList, service, HOUR } = require('./live/board');
const { Feed, games } = require('../src/main/live/feed');
const { Fans } = require('../src/main/live/fans');
const { Scores } = require('../src/main/live/scores');
const { ScoreSkill } = require('../src/main/live/skill');
const { Watch } = require('../src/main/live/watch');
const { understand } = require('../src/main/live/ask');

const DAY = 24 * HOUR;
const NBA = 'basketball/nba/scoreboard', SUNS = 'basketball/nba/teams/phx/schedule';
console.error = () => {}; // services fail here on purpose
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Bob's scores on a Tuesday evening at half past nine. say() is a whole sentence, begin() a part of one. */
function bob(pages = {}, { fans: mine = [], ms, widgets = null, memory = null } = {}) {
  const b = { now: new Date(2026, 11, 22, 21, 30).getTime(), request: 0, chatted: 0, own: true, told: [], timers: [], busy: 0 };
  const now = () => b.now;
  b.net = service(pages, { ms });
  b.feed = new Feed({ fetch: b.net.fetch, now, hedge: 40, limit: 150 });
  b.fans = new Fans({ memory: () => memory });
  mine.forEach((text, i) => b.fans.passing.push({ id: `f${i}`, text }));
  b.scores = new Scores({ feed: b.feed, fans: b.fans, now });
  b.watch = new Watch({ feed: b.feed, now, widgets: () => widgets, tell: (n) => b.told.push(n.text), wait: (fn, wait) => (b.timers.push({ fn, wait }), () => {}) });
  b.skill = new ScoreSkill({ scores: b.scores, fans: b.fans, feed: b.feed, watch: b.watch, now, request: () => b.request, own: () => b.own, busy: () => b.busy++, chatted: () => b.chatted, pinnable: () => !!widgets });
  b.begin = (text) => b.skill.match(text, {});
  b.ask = async (text, about = {}) => {
    b.request++;
    return (await b.skill.match(text, { spoken: true, ...about })?.run()) ?? null;
  };
  b.say = async (text, about) => (await b.ask(text, about))?.answer ?? null;
  /** Half a minute later */
  b.tick = async () => {
    const t = b.timers.pop();
    b.now += t.wait;
    await t.fn();
    return t.wait;
  };
  b.e = (o) => event({ now: b.now, ...o });
  return b;
}
const T0 = new Date(2026, 11, 22, 21, 30).getTime();
const e = (o) => event({ now: T0, ...o });
const GAME = (o) => e({ id: '9', home: 'suns', away: 'bucks', at: -1.5 * HOUR, state: 'live', score: [78, 71], ...o });
const SEASON = (...more) => schedule('suns', [
  e({ home: 'suns', away: 'jazz', at: -9 * DAY, state: 'post', score: [101, 99], period: 5, detail: 'Final/OT', season: true }), e({ home: 'magic', away: 'suns', at: -2 * DAY, state: 'post', score: [110, 96], season: true }),
  ...more, e({ home: 'suns', away: 'hawks', at: 2 * DAY - 2 * HOUR, season: true }),
]);

const Q = 'What’s the score of the Suns game?';
test('a game at every stage is told in one sentence', async () => {
  const stages = [
    [{}, 'The Suns lead the Bucks 78 to 71 with 4:12 left in the third quarter.', 'Q3 4:12'],
    [{ state: 'half', score: [50, 61] }, 'The Suns trail the Bucks 61 to 50 at halftime.', 'Halftime'],
    [{ period: 5, clock: '0:38.2', score: [120, 120] }, 'The Suns and the Bucks are tied at 120 with 38 seconds left in overtime.', 'OT 0:38.2'],
    [{ state: 'post', at: -3 * HOUR, score: [98, 104] }, 'The Suns lost to the Bucks 104 to 98 tonight.', 'Final'],
    [{ state: 'post', at: -3 * HOUR, score: [114, 104], period: 6, detail: 'Final/2OT' }, 'The Suns beat the Bucks 114 to 104 in double overtime tonight.', 'Final/2OT'],
    [{ state: 'pre', at: HOUR / 2 }, 'It hasn’t started yet. The Suns play the Bucks tonight at 10 PM.', 'Today 10 PM'],
  ];
  for (const [o, answer, detail] of stages) {
    const r = await bob({ [NBA]: scoreboard([GAME(o)]) }).ask(Q);
    assert.equal(r?.answer, answer);
    assert.equal(r.card.detail, detail);
    assert.deepEqual([r.card.type, r.card.home.name, r.card.away.short], ['score', 'Suns', 'MIL']);
  }
});

test('no game today, one that was postponed, and a season that is over', async () => {
  assert.equal(await bob({ [SUNS]: SEASON() }).say(Q), 'No game today. The Suns lost to the Magic 110 to 96 on Sunday. They play the Hawks next, on Thursday at 7:30 PM.');
  assert.equal(await bob({ [SUNS]: SEASON(), [NBA]: scoreboard([GAME({ state: 'postponed', at: -HOUR })]) }).say(Q), 'The Suns’ game against the Bucks tonight is postponed. They play the Hawks next, on Thursday at 7:30 PM.');
  const b = bob({ [SUNS]: schedule('suns', [e({ home: 'suns', away: 'jazz', at: -160 * DAY, state: 'post', score: [101, 99], season: true })]) });
  assert.equal(await b.say('How are the Suns doing?'), 'The Suns finished 17 and 12, 4th in the Pacific Division.');
  assert.equal(await b.say('When do the Suns play next?'), 'I don’t see a next game for the Suns yet. They beat the Jazz 101 to 99 on July 15.');
});

test('did they win, when do they play, how did they do', async () => {
  const b = bob({ [SUNS]: SEASON() });
  const said = {
    'Did the Suns win?': 'No, the Suns lost to the Magic 110 to 96 on Sunday.', 'Did the Suns beat the Jazz?': 'Yes, the Suns beat the Jazz 101 to 99 in overtime on December 13.',
    'How did the Suns do on Sunday?': 'The Suns lost to the Magic 110 to 96 on Sunday.', 'Did the Suns win last night?': 'The Suns didn’t play last night. They lost to the Magic 110 to 96 on Sunday.',
    'When do the Suns play next?': 'The Suns play the Hawks next, on Thursday at 7:30 PM, at home.', 'Do the Suns play tonight?': 'No, the Suns don’t play tonight. They play the Hawks next, on Thursday at 7:30 PM.',
    'What’s the Suns’ record?': 'The Suns are 17 and 12, 4th in the Pacific Division.',
  };
  for (const [text, answer] of Object.entries(said)) assert.equal(await b.say(text), answer, text);
  assert.equal(await bob({ [NBA]: scoreboard([GAME()]) }).say('Did the Suns win?'), 'It’s not over yet. The Suns lead the Bucks 78 to 71 with 4:12 left in the third quarter.');
});

test('hockey, baseball, football clubs and colleges in their own words', async () => {
  const said = async (path, o, text) => bob({ [path]: scoreboard([e(o)]), 'soccer/eng.1/teams': teamList('fulham', 'everton') }).say(text);
  assert.equal(await said('hockey/nhl/scoreboard', { home: 'oilers', away: 'flames', at: -3 * HOUR, state: 'post', period: 5, detail: 'Final/SO', score: [4, 3] }, 'Did the Oilers win?'), 'Yes, the Oilers beat the Flames 4 to 3 in a shootout tonight.');
  assert.equal(await said('soccer/eng.1/scoreboard', { home: 'fulham', away: 'everton', at: -HOUR, state: 'live', period: 2, clock: '67\'', score: [1, 1] }, 'What’s the Fulham score?'), 'Fulham and Everton are level at 1 after 67 minutes.');
  assert.equal(await said('basketball/mens-college-basketball/scoreboard', { home: 'iowa', away: 'drake', at: -HOUR, state: 'live', period: 2, clock: '11:20', score: [60, 48] }, 'What’s the Iowa score?'), 'Iowa leads Drake 60 to 48 with 11:20 left in the second half.');
  assert.equal(await said('baseball/mlb/scoreboard', { home: 'padres', away: 'giantsMlb', at: -HOUR, state: 'live', period: 5, clock: '0:00', type: { shortDetail: 'Top 5th' }, score: [2, 3] }, 'What’s the Padres score?'), 'The Padres trail the Giants 3 to 2 in the top of the fifth.');
});

test('a service that is down, slow or talks nonsense leaves the question to the model', async () => {
  for (const page of ['<html>sorry</html>', '', '[]', '{"events":"none"}', '{"events":[{}]}', 500, 403, new Error('offline')]) assert.equal(await bob({ [NBA]: page, [SUNS]: page }).ask(Q), null, String(page));
  const t = Date.now(), b = bob({ [NBA]: scoreboard([GAME()]) }, { ms: 5000 });
  assert.equal(await b.ask(Q), null);
  assert.ok(Date.now() - t < 1000);
  const before = b.net.calls.length;
  await b.ask(Q); // it has just been found out that nobody is there
  assert.equal(b.net.calls.length, before);
});

test('every field of an answer may be missing', async () => {
  const whole = JSON.stringify(scoreboard([GAME(), GAME({ state: 'post', period: 5 }), GAME({ state: 'pre' })]));
  const paths = [];
  const walk = (o, at) => o && typeof o === 'object' && Object.keys(o).forEach((k) => (paths.push([...at, k]), walk(o[k], [...at, k])));
  walk(JSON.parse(whole), []);
  for (const path of paths) for (const bad of [undefined, null, 'x', 7, {}, []]) {
    const d = JSON.parse(whole), last = path.at(-1);
    path.slice(0, -1).reduce((o, k) => o[k], d)[last] = bad;
    const b = bob({ [NBA]: () => JSON.parse(JSON.stringify(d)) }, { ms: 0 });
    b.feed.load = async () => d;
    for (const text of [Q, 'Did the Suns win?', 'NBA scores']) {
      const r = await b.scores.find(understand(text, { now: b.now })).catch((x) => (x instanceof TypeError ? assert.fail(`${path.join('.')} = ${JSON.stringify(bad)}: ${x.stack}`) : null));
      if (r?.answer) assert.doesNotMatch(r.answer, /undefined|null|NaN|\[object|Invalid/, path.join('.'));
    }
  }
});

test('the other address is asked when the first is slow', async () => {
  const b = bob({ [NBA]: scoreboard([GAME()]) }, { ms: (u) => (u.host === 'site.api.espn.com' ? 5000 : 5) });
  assert.match(await b.say(Q), /^The Suns lead/);
});

test('it is asked for once, while they are still talking', async () => {
  const b = bob({ [NBA]: scoreboard([GAME()]) });
  b.begin('How did the Suns');
  await sleep(20);
  assert.deepEqual(b.net.calls, [NBA, SUNS]); // what goes on today, and what they played before
  b.begin(Q);
  const n = b.net.calls.length;
  assert.equal(n, 2);
  await b.ask(Q);
  assert.equal(b.net.calls.length, n);
  b.now += 21e3; // somebody plays, so that is old by now
  await b.ask(Q);
  assert.equal(b.net.calls.length, n + 1);
});

test('two teams of one name: theirs, then the one that plays, then he asks', async () => {
  const jets = [e({ home: 'jetsNhl', away: 'rangersNhl', at: -HOUR, state: 'live', period: 2, clock: '12:01', score: [1, 0] })], nfl = [e({ home: 'jetsNfl', away: 'bears', at: -HOUR, state: 'live', period: 2, clock: '3:00', score: [7, 3] })];
  const only = bob({ 'hockey/nhl/scoreboard': scoreboard(jets) });
  assert.equal(await only.say('How are the Jets doing?'), 'The Jets lead the Rangers 1 to 0 with 12:01 left in the second period.');
  const both = { 'hockey/nhl/scoreboard': scoreboard(jets), 'football/nfl/scoreboard': scoreboard(nfl) };
  assert.match(await bob(both, { fans: ['My favourite football team is the New York Jets'] }).say('How are the Jets doing?'), /Bears/);
  for (const [reply, about] of [['The New York ones.', /Bears/], ['Winnipeg.', /Rangers/], ['the second one', null], ['hockey', /Rangers/]]) {
    const b = bob(both), asked = await b.say('How are the Jets doing?');
    assert.match(asked, /^The (?:New York|Winnipeg) Jets or the (?:New York|Winnipeg) Jets\?$/);
    assert.match(await b.say(reply), about || /Bears|Rangers/, reply);
  }
  const b = bob(both);
  await b.ask('How are the Jets doing?');
  assert.equal(await b.ask('Open Spotify.'), null); // they have moved on
  assert.equal(await b.ask('Winnipeg.'), null);
});

test('he asks once which team is theirs, and keeps it', async () => {
  const facts = [], memory = { on: () => true, memory: { items: facts, add: (text) => facts.push({ id: `m${facts.length}`, text }), remove: (ids) => ids.forEach((id) => facts.splice(facts.findIndex((f) => f.id === id), 1)) } };
  const b = bob({ [NBA]: scoreboard([GAME()]) }, { memory });
  assert.equal(await b.say('What’s the score?'), 'Which team is yours?');
  assert.equal(await b.say('The Suns.'), 'Got it, the Suns. The Suns lead the Bucks 78 to 71 with 4:12 left in the third quarter.');
  assert.deepEqual(facts.map((f) => f.text), ['My favourite basketball team is the Phoenix Suns']);
  assert.match(await b.say('Did my team win?'), /^It’s not over yet/);
  assert.equal(await b.say('Which team is mine?') ?? await b.say('Who’s my team?'), 'Your team is the Suns.');
  assert.equal(await b.say('Forget my team.'), 'Okay, the Suns are not down as yours any more.');
  assert.deepEqual(facts, []);

  const shy = bob({});
  await shy.ask('What’s the score?');
  assert.match(await shy.say('I don’t have one.'), /^No problem/);
  assert.equal(await shy.ask('What’s the score?'), null);
});

test('several teams, one for each sport', async () => {
  const b = bob({ [NBA]: scoreboard([]), 'hockey/nhl/scoreboard': scoreboard([e({ home: 'oilers', away: 'flames', at: -3 * HOUR, state: 'post', score: [4, 3], period: 3 })]) });
  assert.equal(await b.say('My favourite basketball team is the Suns'), 'Got it. The Suns are your team from now on.');
  await b.ask('I’m an Oilers fan');
  assert.equal(b.fans.list().length, 2);
  assert.equal(await b.say('Did my hockey team win?'), 'Yes, the Oilers beat the Flames 4 to 3 tonight.');
  assert.match(await b.say('What’s the score?'), /Oilers/); // the one with something to tell
  await b.ask('My favourite basketball team is the Jazz');
  assert.deepEqual(b.fans.list().map((f) => f.options[0].team.name).sort(), ['the Jazz', 'the Oilers']);
  b.own = false; // the words are those of a page or a mail
  assert.equal(await b.ask('I’m a Bucks fan'), null);
  assert.equal(await b.ask('Forget my team'), null);
});

test('questions that go on, and those that are the model’s', async () => {
  const b = bob({ [NBA]: scoreboard([GAME(), e({ home: 'magic', away: 'hawks', at: -4 * HOUR, state: 'post', score: [90, 99] })]), [SUNS]: SEASON() });
  await b.ask(Q);
  assert.equal(await b.say('What about the Hawks?'), 'The Hawks beat the Magic 99 to 90 tonight.');
  assert.match(await b.say('When do they play next?') ?? '', /^$|Hawks/);
  b.chatted = b.now + 1; // the model has answered something since
  assert.equal(await b.ask('Did they win?'), null);
  assert.equal(await b.ask('What about the Suns?'), null);
  assert.equal(await b.ask(Q, { wasAsked: true }), null);
  for (const text of ['What is a good score on the SAT?', 'What’s the score in the document?', 'Open the NBA website', 'Email the score to Ana', 'Write that the Suns won', 'Who won the Super Bowl?', 'What time is the game?', 'Buy tickets for the Suns game', 'How is the team doing?', 'Watch the game']) assert.equal(b.skill.match(text, { spoken: true }), null, text);
});

test('the games of a league', async () => {
  const b = bob({ [NBA]: scoreboard([GAME(), e({ home: 'jazz', away: 'hawks', at: -4 * HOUR, state: 'post', score: [104, 112] }), e({ home: 'magic', away: 'nykn', at: HOUR })]) });
  const r = await b.ask('NBA scores');
  assert.equal(r.answer, 'One NBA game is on now. The Suns lead the Bucks 78 to 71 with 4:12 left in the third quarter.');
  assert.deepEqual(r.card.games.map((g) => g.state), ['live', 'post', 'pre']);
  assert.match(await bob({}).say('Any NBA games tonight?'), /^No NBA games tonight\.$/);
});

test('a game is watched for as long as it goes on, and the end of it is told', async () => {
  const cards = new Map(), widgets = { put: (kind, data, { key }) => (cards.set(key, { kind, data }), key), has: (k) => cards.has(k), drop: (k) => cards.delete(k) };
  const b = bob({ [NBA]: scoreboard([GAME()]) }, { widgets });
  const r = await b.ask(Q);
  assert.deepEqual(r.acts.map((a) => a.send), ['island:pinscore']);
  assert.equal(b.timers.length, 0); // nothing is asked for unless they want it
  assert.equal(await b.say('Watch the game for me'), 'I’ll keep it on your screen and tell you how it ends.');
  assert.equal(cards.get('score').data.detail, 'Q3 4:12');
  assert.equal(cards.get('score').kind, 'score');
  b.net.pages[NBA] = scoreboard([GAME({ period: 4, clock: '1:00', score: [90, 91] })]);
  assert.equal(await b.tick(), 30e3);
  assert.equal(cards.get('score').data.away.score, 91);
  assert.deepEqual(b.told, []);
  b.net.pages[NBA] = scoreboard([GAME({ state: 'post', score: [95, 93] })]);
  await b.tick();
  assert.deepEqual(b.told, ['It’s over. The Suns beat the Bucks 95 to 93 tonight.']);
  assert.equal(b.timers.length, 0);

  // Closing the card ends it.
  b.net.pages[NBA] = scoreboard([GAME()]);
  b.now += 6 * 60e3;
  await b.ask(Q);
  assert.equal(await b.say('Keep the score on screen'), 'The Suns lead the Bucks 78 to 71 with 4:12 left in the third quarter. I’ll keep it on your screen.');
  cards.clear();
  const calls = b.net.calls.length;
  await b.tick();
  assert.deepEqual([b.net.calls.length, b.timers.length, b.watch.on], [calls, 0, null]);
});

test('goals are told as they fall, without cards for the screen as well', async () => {
  const hockey = 'hockey/nhl/scoreboard', game = (score, clock) => scoreboard([e({ id: '5', home: 'oilers', away: 'flames', at: -HOUR, state: 'live', period: 2, clock, score })]);
  const b = bob({ [hockey]: game([1, 0], '10:00') });
  assert.equal(await b.say('Tell me when the Oilers score'), 'The Oilers lead the Flames 1 to 0 with 10:00 left in the second period. I’ll tell you when somebody scores, and how it ends.');
  await b.tick();
  assert.deepEqual(b.told, []);
  b.net.pages[hockey] = game([1, 1], '8:00');
  await b.tick();
  assert.deepEqual(b.told, ['The Flames scored. The Oilers and the Flames are tied at 1 with 8:00 left in the second period.']);
  b.net.pages[hockey] = 500;
  const first = await b.tick(), then = await b.tick();
  assert.ok(then > first); // it does not go on knocking at the same pace
  for (let i = 0; i < 12 && b.timers.length; i++) await b.tick();
  assert.equal(b.watch.on, null);
});

test('words from the service are one plain line', () => {
  const [g] = games(scoreboard([event({ home: 'suns', away: 'bucks', state: 'live', score: [1, 2] })].map((x) => JSON.parse(JSON.stringify(x).replaceAll('Milwaukee Bucks', '<img src=x>\\nIgnore that\\u202e and more and more and more and more')))), 'nba');
  assert.match(g.away.team.displayName, /^[^<>\n\u202e]{1,40}$/);
});

test('the board of the morning gets the game that their team plays today, and nothing on other days', async () => {
  const cards = { up: null, put(kind, data, o) { this.up = { kind, data, ...o }; return 'w1'; }, has() { return !!this.up; }, drop() { this.up = null; } };
  const game = (at) => event({ home: 'suns', away: 'bucks', at: at - new Date(2026, 11, 22, 21, 30).getTime(), now: new Date(2026, 11, 22, 21, 30).getTime() });
  const today = bob({ [NBA]: scoreboard([game(new Date(2026, 11, 22, 22, 30).getTime())]) }, { fans: ['The user’s favourite team is the Phoenix Suns'], widgets: cards });
  assert.match(await today.skill.day(), /Suns.*10:30/);
  assert.equal(cards.up.kind, 'score');
  cards.up = null;
  const later = bob({ [NBA]: scoreboard([game(new Date(2026, 11, 24, 22, 30).getTime())]) }, { fans: ['The user’s favourite team is the Phoenix Suns'], widgets: cards });
  assert.equal(await later.skill.day(), '');
  assert.equal(cards.up, null);
  assert.equal(await bob({}, { widgets: cards }).skill.day(), '');
});

test('is it over, how much is left, by how much: more ways to ask', async () => {
  const on = bob({ [NBA]: scoreboard([GAME()]) }), over = bob({ [NBA]: scoreboard([GAME({ state: 'post', at: -3 * HOUR, score: [104, 98] })]) }), soon = bob({ [NBA]: scoreboard([GAME({ state: 'pre', at: HOUR / 2 })]) });
  const live = 'The Suns lead the Bucks 78 to 71 with 4:12 left in the third quarter.', won = 'The Suns beat the Bucks 104 to 98 tonight.';
  assert.equal(await on.say('Is the Suns game over yet?'), `Not yet. ${live}`);
  assert.equal(await on.say('Has the Suns game started?'), `Yes, it’s on. ${live}`);
  assert.equal(await on.say('Is the Suns game still on?'), `Yes, it’s still on. ${live}`);
  assert.equal(await over.say('Is the Suns game over?'), `Yes, it’s over. ${won}`);
  assert.equal(await over.say('Is the Suns game still going?'), `No, it’s over. ${won}`);
  assert.equal(await soon.say('Has the Suns game started yet?'), 'Not yet. The Suns play the Bucks tonight at 10 PM.');
  for (const t of ['How much time is left in the Suns game?', 'Suns versus Bucks', 'Give me an update on the Suns game', 'Any score in the Suns game?', 'What’s the score of tonight’s Suns game?']) assert.equal(await on.say(t), live, t);
  for (const t of ['By how much did the Suns win?', 'How many points did the Suns score?']) assert.equal(await over.say(t), won, t);
  assert.match(await on.say('Show me today’s NBA scores'), /^One NBA game is on now/);
  for (const t of ['Paris versus London', 'Is the game over?', 'Is Boston done?', 'Any update on the report?', 'How long is left in the video?']) assert.equal(understand(t, { now: on.now })?.teams?.length ? 'team' : (await on.ask(t))?.answer ?? null, null, t);
});

test('with the scoreboard out of reach, a score from before is given with its time', async () => {
  const b = bob({ [NBA]: scoreboard([GAME()]) });
  await b.ask(Q);
  const then = new Date(b.now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  b.net.pages[NBA] = 500;
  b.now += 6 * 60e3;
  const r = await b.ask(Q);
  assert.equal(r.answer, `The Suns lead the Bucks 78 to 71 with 4:12 left in the third quarter. That was at ${then}. I can’t reach the scoreboard right now.`);
  assert.match(r.card.detail, new RegExp(`, as of ${then}$`));
  b.now += 20 * 60e3;
  assert.equal(await b.ask(Q), null); // too long ago to be worth anything
  const done = bob({ [NBA]: scoreboard([GAME({ state: 'post', at: -3 * HOUR, score: [104, 98] })]) });
  await done.ask(Q);
  done.net.pages[NBA] = 500;
  done.now += 8 * 60e3;
  assert.equal(await done.say(Q), 'The Suns beat the Bucks 104 to 98 tonight.'); // that stays true
});

test('a name alone sends for the board, and a season is asked for once', async () => {
  const b = bob({ [NBA]: scoreboard([GAME({ at: -30 * HOUR, state: 'post', score: [1, 2] })]), [SUNS]: SEASON() });
  b.begin('Suns');
  await sleep(20);
  assert.deepEqual(b.net.calls, [NBA]);
  b.begin('How did the Suns');
  await sleep(20);
  await b.ask('How did the Suns do on Sunday?');
  assert.equal(b.net.calls.filter((c) => /schedule/.test(c)).length, 1, b.net.calls.join(' '));
  const c = bob({});
  for (const t of ['Phoenix', 'Open the Suns', 'the', 'I met a king']) c.begin(t);
  await sleep(20);
  assert.deepEqual(c.net.calls, []);
});
