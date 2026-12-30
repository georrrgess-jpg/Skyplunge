'use strict';
// The first look at a page: may a program read it, where is the list on it, and which columns would one want? Everything
// that says no stands here, before a single row is taken.
const { ask } = require('./run');
const { fromAnswer, forbids, official, people, asks, refusal } = require('./allowed');
const { draft, question, answered, named, candidates } = require('./recipe');

const FRESH_MS = 60 * 60e3;
const LONG = 30; // seconds between two pages, from which on nobody waits for a look into the first entry
const no = (why, more) => Object.assign(Error(refusal(why, more)), { short: true, refused: why, offers: more.offers || [] });
const words = (html) => String(html).replace(/<(script|style|noscript|svg|head)\b[^]*?<\/\1>/gi, ' ').replace(/<\/(?:p|li|div|h\d|td|section)>/gi, '. ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&(?:#39|rsquo|apos);/g, "'").replace(/&[a-z#\d]+;/gi, ' ').replace(/(?:\s*\.){2,}/g, '.').replace(/\s+/g, ' ').trim();

/** @param o.get(url) -> { status, text } reads a small file of the site  @param o.wait pauses  @param o.model(instructions, payload) or null */
function visitor({ get, now = Date.now }) {
  const known = new Map(); // origin -> { at, rules, terms: Map url -> the sentence }

  async function rulesOf(url) {
    const { origin } = new URL(url), had = known.get(origin);
    if (had && now() - had.at < FRESH_MS) return had;
    const rules = fromAnswer(await get(`${origin}/robots.txt`).catch(() => ({ status: 0 })));
    const it = { at: now(), rules, terms: new Map() };
    if (rules) known.set(origin, it);
    return it;
  }
  /** Goes there, if the site lets programs. @throws with `refused` when it doesn't */
  async function enter(tab, url, signal) {
    const host = new URL(url).hostname, site = await rulesOf(url);
    signal?.throwIfAborted();
    if (!site.rules) throw no('unknown', { host });
    if (!site.rules.allows(url)) throw no('robots', { host, offers: official(url) });
    await tab.go(url, signal);
    if (new URL(tab.url).origin !== new URL(url).origin) { // it led somewhere else, with rules of its own
      const other = await rulesOf(tab.url);
      if (!other.rules?.allows(tab.url)) throw no(other.rules ? 'robots' : 'unknown', { host: new URL(tab.url).hostname });
      return other;
    }
    if (!site.rules.allows(tab.url)) throw no('robots', { host, offers: official(url) });
    return site;
  }
  async function terms(site, found, tab) {
    const { terms: at } = found.site;
    if (!at) return { read: false, quote: '' };
    if (!site.terms.has(at)) {
      const got = site.rules.allows(at) ? await get(at).catch(() => null) : null, text = got && got.status < 400 ? words(got.text) : '';
      site.terms.set(at, text.length > 200 || (got && got.status < 400 && text) ? { read: true, quote: forbids(text) } : { read: false, quote: '' });
    }
    return { ...site.terms.get(at), url: at };
  }

  /** @returns { found, at, recipe, by, terms, offers, rules, url } */
  async function look(tab, url, { want = [], wish = '', model = null, wait, step = () => {} }, signal) {
    step('Reading what the site allows');
    const site = await enter(tab, url, signal), host = new URL(tab.url).hostname;
    await tab.refuseCookies?.().catch(() => {});
    await tab.guard?.();
    step('Looking for the list');
    let found = await ask(tab, { op: 'find' });
    // A list that a script brings may need another moment.
    for (let i = 0; i < 4 && !found.wall && !(found.lists[0]?.count >= 3); i++) { await wait(900, signal); found = await ask(tab, { op: 'find' }); }
    const offers = official(tab.url, found.site.offers);
    if (found.wall) throw no(found.wall, { host, offers });
    if (asks(found.site, tab.said)) throw no('asks', { host, offers });
    const said = await terms(site, found, tab);
    if (said.quote) throw no('terms', { host, quote: said.quote, offers });
    if (!found.lists.length) throw Object.assign(Error('I can’t find a list on that page: nothing on it repeats. Open the page with the entries themselves.'), { short: true });
    const page = { url: tab.url, title: found.site.title, heading: found.site.heading }, who = people(found.lists[0], page);
    if (who) throw no(who, { host });
    // "Another list" and the model choose among all of them, so none of people may be left.
    found.lists = found.lists.filter((l) => !people(l, page));
    await inside(tab, found, site.rules, { wait, step }, signal);

    let recipe = draft(found, 0), at = 0, by = 'pc', why = '';
    if (model) {
      step('Asking for good columns');
      try {
        const { instructions, payload } = question(found, { wish: [wish, want.join(', ')].filter(Boolean).join('. ') }), got = answered(found, await model(instructions, payload));
        if (got?.people) throw no('people', { host });
        if (got) ({ recipe, at } = got), (by = 'model');
        else why = 'odd';
      } catch (e) {
        if (e.refused || signal?.aborted) throw e;
        why = e.message;
      }
    }
    // What was named in the sentence is what they want, and nothing else.
    const all = candidates(at ? { ...found, fields: [] } : found, at), missing = want.filter((w) => !named(by === 'model' ? [...recipe.columns, ...all] : all, w));
    if (want.length && missing.length < want.length && by === 'pc') recipe = only(found, at, want);
    return { found, at, recipe, by, why, missing, terms: said, offers, lang: found.lang, rules: site.rules, url: tab.url, title: found.site.heading || found.site.title || host };
  }
  /** Looks into the first entry for values that only stand there, and comes back. */
  async function inside(tab, found, rules, { wait, step }, signal) {
    const link = found.lists[0].columns.find((c) => c.take === 'link' && c.unique > 0.9)?.samples[0], home = tab.url;
    if (rules.delay > LONG || !link || new URL(link).origin !== new URL(home).origin || !rules.allows(link) || /\.(?:pdf|zip|docx?|xlsx?|jpe?g|png|mp[34])$/i.test(new URL(link).pathname)) return;
    step('Looking into the first entry');
    try {
      await wait(1800 + rules.delay * 1000, signal);
      await tab.go(link, signal);
      const got = tab.status < 400 ? await ask(tab, { op: 'fields' }) : null;
      if (got && !got.wall && !asks(got.asked, tab.said)) found.fields = got.fields;
    } catch (e) { if (signal?.aborted || e.cancelled) throw e; }
    await wait(1200 + rules.delay * 1000, signal);
    await tab.go(home, signal);
  }
  return { rulesOf, enter, look, forget: () => known.clear() };
}
/** A recipe of just these. */
function only(found, at, names) {
  const all = candidates(at ? { ...found, fields: [] } : found, at), picked = [...new Set(names.map((n) => named(all, n)).filter(Boolean))], recipe = draft(found, at);
  if (!picked.length) return recipe;
  const { add } = require('./recipe');
  recipe.columns = [];
  for (const c of picked) add(recipe, found, at, c.name);
  recipe.key = require('./recipe').keyOf(recipe.columns);
  return recipe;
}
module.exports = { visitor, only, words };
