'use strict';
// "What's in the news?" The first headlines of the BBC, as they stand there. They are words from
// outside: shown and read out, but the model is only told that they were.
const { word } = require('./feed');

const FEEDS = { '': 'news', world: 'news/world', business: 'news/business', technology: 'news/technology', science: 'news/science_and_environment', health: 'news/health', sport: 'sport' };
const FRESH_MS = 5 * 60e3, LIMIT_MS = 2200, SHOWN = 5, SAID = 3;
const TOPIC = { world: 'world', international: 'world', business: 'business', tech: 'technology', technology: 'technology', science: 'science', health: 'health', sport: 'sport', sports: 'sport' };
const KIND = `(?:(${Object.keys(TOPIC).join('|')}) )?`, LATEST = "(?:(?:latest|top|main|today's|big|current|morning) )*", NEWS = '(?:news|headlines?|news headlines)', DAY = '(?: (?:for )?(?:today|right now|now|this morning|tonight|this evening))?';
const ASKS = [
  `^what(?:'s| is| are) (?:in |on |happening in |going on in )?(?:the )?${LATEST}${KIND}${NEWS}${DAY}$`,
  `^(?:give|tell|read|show) (?:me |us )?(?:the |some )?${LATEST}${KIND}${NEWS}${DAY}$`,
  `^(?:is there )?any (?:(?:big|new|latest) )?(${Object.keys(TOPIC).join('|')}) news${DAY}$`, // "any news?" alone may be about the job he is at
  `^(?:the )?${LATEST}${KIND}(?:news|headlines)${DAY}$`,
  `^what(?:'s| is) (?:happening|going on) in the (world)${DAY}$`,
].map((s) => new RegExp(s, 'i'));

/** @returns the topic, '' for all of it, or null when it is another question */
function newsQuestion(text) {
  const t = text.trim().replace(/[‘’]/g, "'").replace(/[?.!\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|and)[ ,]+)*(?:bob[ ,.!]+)?(?:(?:can|could|would) you )?(?:please )?/i, '').replace(/[ ,]+(?:please|for me)$/i, '');
  const m = t.length < 70 && ASKS.map((re) => re.exec(t)).find(Boolean);
  return m ? TOPIC[(m[1] || '').toLowerCase()] || '' : null;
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

class News {
  constructor({ fetch, now = Date.now, limit = LIMIT_MS }) {
    Object.assign(this, { fetch, now, limit });
    this.kept = new Map();
  }

  read(topic) {
    const old = this.kept.get(topic);
    if (old && this.now() - old.at < FRESH_MS) return old.promise;
    const promise = this.fetch(`https://feeds.bbci.co.uk/${FEEDS[topic]}/rss.xml`, { signal: AbortSignal.timeout(this.limit), credentials: 'omit' }).then(async (r) => {
      if (!r.ok) throw new Error(`the news answered ${r.status}`);
      const all = titles(await r.text());
      if (all.length < SAID) throw new Error('there is no news in it');
      return all;
    });
    const entry = { at: this.now(), promise };
    this.kept.set(topic, entry);
    promise.catch(() => this.kept.get(topic) === entry && this.kept.delete(topic));
    return promise;
  }

  /** For session.use() */
  match(text, about = {}) {
    const topic = about.wasAsked ? null : newsQuestion(text);
    if (topic === null) return null;
    if (!('spoken' in about)) this.read(topic).catch(() => {});
    return { care: 'soon', run: () => this.answer(topic) };
  }

  async answer(topic) {
    const all = await this.read(topic).catch((e) => (console.error('News:', e.message), null));
    if (!all) return null;
    const about = { '': '', sport: ' on sport', world: ' from around the world' }[topic] ?? ` on ${topic}`;
    return { answer: `From the BBC${about}: ${all.slice(0, SAID).map((t) => t.replace(/[.\s]+$/, '')).join('. ')}.`.replace(/([?!])\./g, '$1'), known: `the first ${SAID} headlines of the BBC${about}`, card: { type: 'news', items: all.slice(0, SHOWN), source: 'BBC' } };
  }
}

module.exports = { News, newsQuestion, titles, newest };
