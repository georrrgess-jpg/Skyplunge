'use strict';
// "What's in the news?" The first headlines of the BBC, as they stand there. They are words from
// outside: shown and read out, but the model is only told that they were.
const { word } = require('./feed');
const { clock, HOUR } = require('./words');

const FEEDS = { '': 'news', world: 'news/world', business: 'news/business', technology: 'news/technology', science: 'news/science_and_environment', health: 'news/health', sport: 'sport' };
const FRESH_MS = 5 * 60e3, LIMIT_MS = 2200, SHOWN = 5, SAID = 3;
const AGAIN_MS = 60e3; // and it is asked again after this
const OLD_MS = 6 * HOUR; // with the BBC out of reach, headlines this old still do, with their time
const TOPIC = { world: 'world', international: 'world', global: 'world', business: 'business', financial: 'business', economic: 'business', economy: 'business', tech: 'technology', technology: 'technology', science: 'science', health: 'health', medical: 'health', sport: 'sport', sports: 'sport' };
const T = Object.keys(TOPIC).join('|'), KIND = `(?:(${T}) )?`, LATEST = "(?:(?:latest|top|main|today's|big|biggest|current|morning|evening|breaking|newest|most important|daily) )*", NEWS = '(?:news|headlines?|news headlines|news stories|(?<=(?:top|main|biggest|latest|today\'s|important|world|business|tech|technology|science|health|sports?) )stories)';
const DAY = '(?: (?:(?:for|of|from) )?(?:today|right now|now|this morning|tonight|this evening|this afternoon|the day))?(?: please)?', WORLD = '(?: (?:in|from|around|across) (?:the )?(world))?';
const ASKS = [
  `^what(?:'s| is| are| were) (?:in |on |happening in |going on in |new in )?(?:the )?${LATEST}${KIND}${NEWS}(?: in)?${WORLD}${DAY}$`,
  `^(?:give|tell|read|show|get|catch|fill|update|bring) (?:me |us )(?:in |up |up to date |up to speed )?(?:on |with )?(?:the |some )?${LATEST}${KIND}${NEWS}${WORLD}${DAY}$`,
  `^(?:read|show|check|get|play) (?:the |some )?${LATEST}${KIND}(?:news|headlines|top stories)${DAY}$`,
  `^(?:is there |are there |have you got )?any (?:(?:big|new|latest|important|interesting|breaking) )*(${T}) (?:news|headlines)${DAY}$`, // "any news?" alone may be about the job he is at
  `^(?:is there |are there )?any (?:big|breaking|important|major) (?:news|headlines|news stories)${WORLD} (?:today|this morning|tonight|right now|this evening)$`,
  `^(?:the )?${LATEST}${KIND}(?:news|headlines)${DAY}$`,
  `^(?:the )?(?:top|main|biggest) (?:news )?stories${DAY}$`,
  `^(?:what(?:'s| is)|is anything|anything) (?:happening|going on|new|important happening) (?:in|around) the (world)${DAY}$`,
  `^(?:what(?:'s| has)|what) (?:happened|been happening) in the (world)${DAY}$`,
].map((s) => new RegExp(s, 'i'));

/** @returns the topic, '' for all of it, or null when it is another question */
function newsQuestion(text) {
  const t = text.trim().replace(/[‘’]/g, "'").replace(/[?.!\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|and)[ ,]+)*(?:bob[ ,.!]+)?(?:(?:can|could|would) you )?(?:please )?/i, '').replace(/[ ,]+(?:please|for me)$/i, '');
  const m = t.length < 70 && ASKS.map((re) => re.exec(t)).find(Boolean);
  return m ? TOPIC[(m[1] || m[2] || '').toLowerCase()] || '' : null;
}

const SIGNS = { amp: '&', lt: '', gt: '', quot: '"', apos: '’', nbsp: ' ' };
const clean = (s) => word(s.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '').replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (m, d, x, n) => (n ? SIGNS[n.toLowerCase()] ?? '' : String.fromCodePoint(Math.min(0x10ffff, d ? Number(d) : parseInt(x, 16))))), 300);
/** The titles of a feed, those that are only a label for something else left out. */
function titles(xml) {
  const seen = new Set();
  return [...String(xml).slice(0, 4e5).matchAll(/<item\b[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<\/item>/g)].map((m) => clean(m[1]).slice(0, 140)).filter((t) => t.length > 12 && !/^(?:watch|video|listen|quiz|weekly quiz|in pictures)\b/i.test(t) && !seen.has(t) && seen.add(t));
}

/** The stories of a feed with what each is about: [{ title, about, at }] */
async function newest(fetch, topic, signal) {
  const r = await fetch(`https://feeds.bbci.co.uk/${FEEDS[topic]}/rss.xml`, { signal, credentials: 'omit' });
  if (!r.ok) throw new Error(`the news answered ${r.status}`);
  const part = (item, tag, most) => clean(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(item)?.[1] || '').slice(0, most);
  return [...(await r.text()).slice(0, 4e5).matchAll(/<item\b[\s\S]*?<\/item>/g)].map(([item]) => ({ title: part(item, 'title', 140), about: part(item, 'description', 300), at: part(item, 'pubDate', 16) })).filter((n) => n.title);
}

const HINT = new RegExp(`\\b(?:(${T}) )?(?:news|headlines)\\b`, 'i');

class News {
  constructor({ fetch, now = Date.now, limit = LIMIT_MS }) {
    Object.assign(this, { fetch, now, limit });
    this.kept = new Map();
  }

  read(topic) {
    const old = this.kept.get(topic);
    if (old && this.now() < old.until) return old.promise;
    const entry = { until: Infinity, value: null };
    entry.promise = this.fetch(`https://feeds.bbci.co.uk/${FEEDS[topic]}/rss.xml`, { signal: AbortSignal.timeout(this.limit), credentials: 'omit' }).then(async (r) => {
      if (!r.ok) throw new Error(`the news answered ${r.status}`);
      const all = titles(await r.text());
      if (all.length < SAID) throw new Error('there is no news in it');
      return { all, at: this.now() };
    }).then((value) => (Object.assign(entry, { value, until: value.at + FRESH_MS }), value), (e) => {
      const last = old?.value;
      if (last && this.now() - last.at < OLD_MS) return Object.assign(entry, { value: last, until: this.now() + AGAIN_MS }), last;
      this.kept.delete(topic);
      throw e;
    });
    this.kept.set(topic, entry);
    entry.promise.catch(() => {});
    return entry.promise;
  }

  /** For session.use() */
  match(text, about = {}) {
    const topic = about.wasAsked ? null : newsQuestion(text), early = !about.wasAsked && !about.practice && !('spoken' in about); // half a sentence
    if (topic === null) {
      const m = early && HINT.exec(text);
      if (m) this.read(TOPIC[(m[1] || '').toLowerCase()] || '').catch(() => {});
      return null;
    }
    if (early) this.read(topic).catch(() => {});
    return { care: 'soon', run: () => this.answer(topic) };
  }

  async answer(topic) {
    const got = await this.read(topic).catch((e) => (console.error('News:', e.message), null));
    if (!got) return null;
    const { all, at } = got, old = this.now() - at > FRESH_MS; // the BBC could not be reached just now
    const about = { '': '', sport: ' on sport', world: ' from around the world' }[topic] ?? ` on ${topic}`;
    return { answer: `From the BBC${about}${old ? `, as of ${clock(at)}` : ''}: ${all.slice(0, SAID).map((t) => t.replace(/[.\s]+$/, '')).join('. ')}.`.replace(/([?!])\./g, '$1'), known: `the first ${SAID} headlines of the BBC${about}`, card: { type: 'news', items: all.slice(0, SHOWN), source: `BBC, ${clock(at)}` } };
  }
}

module.exports = { News, newsQuestion, titles, newest };
