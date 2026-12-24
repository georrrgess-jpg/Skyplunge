'use strict';
// Free places to look something up before a web search is paid for: Wikipedia, through the interface it has for
// programs, and the headlines of the BBC. What they hold goes to the model as passages, and it says when that is
// not enough. Only questions that such places can answer are sent, and only their words.
const { newest } = require('./news');
const { word } = require('./feed');

const WIKI = 'https://en.wikipedia.org/w/api.php';
const LIMIT_MS = 1200; // a search takes two to four seconds, so this may be lost now and then
const NEWS_MS = 5 * 60e3;
const LETTERS = 1100; // of each article: its opening says who holds a post, who won, what the newest version is

// What an encyclopedia knows and keeps up to date.
const LASTING = /\b(?:president|prime minister|chancellor|ceo|mayor|governor|minister|king|queen|pope|coach|captain|owner|champions?|won|winner|elections?|elected|released?|coming out|comes? out|came out|versions?|season|alive|dead|died|married|born|old is|founded|oldest|tallest|largest|biggest|fastest|richest|record|population)\b/i;
// What changes by the hour or depends on where they are. No encyclopedia has that.
const FLEETING = /\b(?:prices?|how much|costs?|worth|stocks?|shares|bitcoin|crypto|rates?|on sale|cheap(?:est)?|deals?|buy|weather|forecast|traffic|delays?|hours|near(?:by|est)?|around here|open|opens|close|closes|closed|tickets?|flights?|trains?|showtimes?|schedule|scores?|standings|winning|today|tonight|tomorrow|yesterday|right now|this (?:morning|afternoon|evening|week|weekend)|last (?:night|week|weekend))\b/i;
const NEWS = /\b(?:news|headlines?|latest (?:on|about|with)|happen(?:ed|ing) (?:in|with|to|at))\b/i;
const OWN = /\b(?:my|mine|me|we|us|our|i|i'm|i've)\b/i; // that is nobody else's business
const PADDING = /\b(?:who|what|when|where|which|how|is|are|was|were|did|does|do|has|have|will|the|a|an|of|in|on|for|to|by|with|about|there|right|now|current(?:ly)?|latest|newest|last|next|please|bob|hey|tell|give|any|some|news|headlines?|happen(?:ed|ing)|going|today|it|that|and|'s|s)\b/gi;

const bare = (text) => text.replace(/[’‘]/g, "'").replace(/^\W*(?:(?:hey|hi|ok|okay|so|and|bob|please)[\s,]+)*(?:(?:can|could|would) you (?:please )?)?(?:tell me |look up |search (?:for )?|google |do you know )?/i, '').replace(/[?.!\s]+$/, '');
const names = (text) => bare(text).replace(PADDING, ' ').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);

class Sources {
  constructor({ fetch, now = Date.now, limit = LIMIT_MS }) {
    Object.assign(this, { fetch, now, limit });
    this.kept = new Map(); // the headlines of the last minutes
  }

  /** Which of them may know it: 'wiki', 'news' or ''. */
  where(text) {
    const t = bare(text);
    if (OWN.test(t) || t.length > 150) return '';
    if (NEWS.test(t) && names(text).length) return 'news';
    return LASTING.test(t) && !FLEETING.test(t) ? 'wiki' : '';
  }

  /** @returns passages for the model, or '' when there is nothing. It never fails, and never takes long */
  async find(text, signal) {
    const where = this.where(text);
    if (!where) return '';
    try {
      const stop = AbortSignal.any([AbortSignal.timeout(this.limit), ...(signal ? [signal] : [])]);
      return await (where === 'wiki' ? this.wiki(text, stop) : this.news(text, stop));
    } catch (e) {
      if (!signal?.aborted) console.error('Looking it up for free:', e.message);
      return '';
    }
  }

  async wiki(text, signal) {
    const search = bare(text).replace(PADDING, ' ').replace(/\s+/g, ' ').trim();
    if (search.length < 3) return '';
    const params = { action: 'query', format: 'json', formatversion: 2, generator: 'search', gsrsearch: search, gsrlimit: 3, prop: 'extracts', exintro: 1, explaintext: 1, exlimit: 3, exchars: LETTERS };
    const r = await this.fetch(`${WIKI}?${new URLSearchParams(params)}`, { signal, credentials: 'omit', headers: { 'Api-User-Agent': 'BobDesktopAssistant/3 (one question at a time, asked by a person)' } });
    if (!r.ok) throw new Error(`Wikipedia answered ${r.status}`);
    const { query } = await r.json();
    const pages = (query?.pages || []).filter((p) => typeof p.extract === 'string' && p.extract.trim()).sort((a, b) => a.index - b.index);
    return pages.map((p) => `Wikipedia, “${word(p.title, 80)}”: ${word(p.extract, LETTERS)}`).join('\n');
  }

  feed(topic, signal) {
    const old = this.kept.get(topic);
    if (old && this.now() - old.at < NEWS_MS) return old.promise;
    const entry = { at: this.now(), promise: newest(this.fetch, topic, signal) };
    this.kept.set(topic, entry);
    entry.promise.catch(() => this.kept.get(topic) === entry && this.kept.delete(topic));
    return entry.promise;
  }

  async news(text, signal) {
    const wanted = names(text).map((w) => w.toLowerCase());
    const all = (await Promise.allSettled(['', 'world', 'business', 'technology'].map((topic) => this.feed(topic, signal)))).flatMap((r) => r.value || []);
    const seen = new Set(), hits = all.filter((n) => {
      const said = `${n.title} ${n.about}`.toLowerCase();
      return !seen.has(n.title) && seen.add(n.title) && wanted.every((w) => said.includes(w));
    });
    return hits.slice(0, 5).map((n) => `BBC News${n.at ? `, ${n.at}` : ''}: ${n.title}. ${n.about}`).join('\n');
  }
}

module.exports = { Sources };
