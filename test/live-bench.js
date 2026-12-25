'use strict';
// How many ways of asking are understood, and how long an answer takes from the last word on, with a stand-in for the
// services that takes 300 ms, as on a good day, or 900. The words come one by one, as from the microphone.
//   node test/live-bench.js [folder of another version]
const path = require('node:path');
const asked = require('./live/asked');
const { event, scoreboard, schedule, HOUR, service } = require('./live/board');
const WORD_MS = 300, AFTER_MS = 350, SERVICE_MS = [300, 900]; // a word; from the last one until the sentence counts as over; the service
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const RATES = { USD: 1.166, CAD: 1.6, GBP: 0.86, JPY: 180.4, CHF: 0.93, DKK: 7.46, MXN: 21, KRW: 1700 };
const FEED = `<rss><channel>${['Storm closes schools in the north', 'Why is bread dearer than last year?', 'A new bridge opens after ten years', 'The fourth thing of the day'].map((t) => `<item><title>${t}</title></item>`).join('')}</channel></rss>`;

/** The quick answers of a version, together with services that take their time. */
function bob(root, ms = SERVICE_MS[0]) {
  const at = (f) => require(path.join(path.resolve(root), 'src/main', f));
  const { Feed } = at('live/feed'), { Fans } = at('live/fans'), { Scores } = at('live/scores'), { ScoreSkill } = at('live/skill'), { Money } = at('live/money'), { News } = at('live/news'), { Sun } = at('live/sun'), { Weather } = at('weather');
  const day = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10), games = [event({ id: '9', home: 'suns', away: 'bucks', at: -1.5 * HOUR, state: 'live', score: [78, 71] })];
  const scores = service({ 'basketball/nba/scoreboard': scoreboard(games), 'basketball/nba/teams/phx/schedule': schedule('suns', [event({ home: 'suns', away: 'jazz', at: -48 * HOUR, state: 'post', score: [101, 99], season: true })]) }, { ms });
  let calls = 0;
  const fetch = async (u, o) => {
    calls++;
    if (/espn/.test(u)) return scores.fetch(u, o);
    await wait(ms);
    const body = /frankfurter/.test(u) ? { base: 'EUR', date: day(0), rates: RATES } : /er-api/.test(u) ? { time_last_update_unix: Date.now() / 1000 - 3600, rates: { ...RATES, EGP: 55, EUR: 1 } }
      : /geocoding/.test(u) ? { results: [{ name: 'Lisbon', latitude: 38.7, longitude: -9.1 }] } : { utc_offset_seconds: 0, daily: { time: [day(0), day(1)], sunrise: [`${day(0)}T07:48`, `${day(1)}T07:48`], sunset: [`${day(0)}T17:20`, `${day(1)}T17:21`], daylight_duration: [34320, 34360] } };
    return { ok: true, status: 200, json: async () => structuredClone(body), text: async () => FEED };
  };
  const feed = new Feed({ fetch }), fans = new Fans({}), weather = new Weather({ fetch, home: () => ({ town: 'Lisbon' }), fahrenheit: () => false });
  const board = new Scores({ feed, fans }), skills = { scores: new ScoreSkill({ scores: board, fans, feed, watch: {} }), money: new Money({ fetch, country: () => 'US' }), news: new News({ fetch }), sun: new Sun({ weather: () => weather }) };
  return { skills, calls: () => calls, match: (text, about = {}) => { for (const [name, s] of Object.entries(skills)) { const found = s.match(text, about); if (found) return { name, ...found }; } return null; } };
}

function understood(root) {
  const b = bob(root, 1), rows = asked.map(([text, who, sum]) => ({ text, who, sum, got: b.match(text, { spoken: true })?.name || null }));
  return { rows, right: rows.filter((r) => r.who && r.got === r.who).length, of: rows.filter((r) => r.who).length, wrong: rows.filter((r) => !r.who && r.got).length };
}

/** From the end of the sentence to the answer: [{ text, ms, answer }] */
async function timed(root, texts, ms) {
  return Promise.all(texts.map(async (text) => {
    const b = bob(root, ms), words = text.split(' ');
    for (let i = 1; i <= words.length; i++) {
      b.match(words.slice(0, i).join(' '));
      await wait(i === words.length ? AFTER_MS : WORD_MS);
    }
    const from = performance.now(), found = b.match(text, { spoken: true });
    const r = found ? await found.run() : null;
    return { text, ms: performance.now() - from, answer: r?.answer || null, calls: b.calls() };
  }));
}
module.exports = { bob, understood, timed, asked };

if (require.main === module) (async () => {
  console.error = () => {};
  const roots = [...process.argv.slice(2), path.join(__dirname, '..')];
  const texts = ['What’s the score of the Suns game?', 'Did the Suns win?', 'Suns score', 'How did the Suns do yesterday?', 'NBA scores', 'How much is 50 euros in dollars?', '50 euros in dollars', 'What’s 100 dollars in pounds?', 'What’s in the news?', 'tech news', 'When does the sun set?', 'What time is sunset in Paris?', 'When do the Suns play next?', 'euros to dollars'];
  for (const root of roots) {
    const u = understood(root);
    console.log(`${root === roots.at(-1) ? 'now' : 'before'}: ${u.right} of ${u.of} ways of asking understood, ${u.wrong} taken that are somebody else’s`);
    for (const r of u.rows.filter((x) => x.got !== x.who)) console.log(`   ${r.got || 'none'}, not ${r.who || 'none'}: ${r.text}`);
    for (const service of SERVICE_MS) {
      const t = await timed(root, texts, service), ms = t.filter((x) => x.answer).map((x) => x.ms).sort((a, b) => a - b);
      console.log(`   with services that take ${service} ms: ${Math.round(ms.reduce((a, b) => a + b, 0) / ms.length)} ms from the end of the sentence on average, at most ${Math.round(ms.at(-1))} ms`);
      if (service === SERVICE_MS[1]) console.log(t.map((x) => `   ${Math.round(x.ms)} ms, ${x.calls} requests: ${x.text} > ${x.answer}`).join('\n'));
    }
  }
})();
