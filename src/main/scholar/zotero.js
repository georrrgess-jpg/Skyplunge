'use strict';
// The user's own Zotero, through the interface it opens on this PC only (Zotero 7 and newer, read-only, has to be allowed in its
// settings). Written after its source: chrome/content/zotero/xpcom/server/server_localAPI.js and server_connector.js.
//
//   state()                              'ready', 'off' (not allowed), 'old' (no such interface yet) or 'closed'
//   search(words, { collection, tag })   works in CSL-JSON, with custom.zotero as their key
//   collections(), tags()                [{ key, name, count }], [{ name, count }]
//   export(works, 'bibtex')              text as Zotero writes it; also ris, csljson, biblatex
//   add(works)                           through the door its browser button uses, then looked up again: { added, already, seen }
const { toRis, plainAscii } = require('./bib');
const { bare, doiOf } = require('./words');

const HOME = 'http://127.0.0.1:23119', MOST = 4e7;
const WORDS = {
  closed: 'I can’t reach Zotero. Is it open? Start it and ask me again.',
  off: 'Zotero doesn’t let me look inside yet. In Zotero, open Edit, Settings, Advanced, and tick “Allow other applications on this computer to communicate with Zotero”. Then ask me again.',
  old: 'This Zotero is too old for that. I need version 7 or newer, which is free at zotero.org.',
};
const no = (state) => Object.assign(new Error(WORDS[state]), { state });
const oops = (words) => Object.assign(new Error(words), { said: true }); // in words for the user
const flat = (s) => plainAscii(bare(s)).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const TYPE = { journalArticle: 'article-journal', magazineArticle: 'article-magazine', newspaperArticle: 'article-newspaper', conferencePaper: 'paper-conference', bookSection: 'chapter', book: 'book', thesis: 'thesis', report: 'report', webpage: 'webpage', blogPost: 'webpage', preprint: 'article', dataset: 'dataset', computerProgram: 'dataset' };

/** An entry of its answer. It adds CSL-JSON when asked; what it leaves out is read from its own fields. */
function workOf(item) {
  const d = item.data || {};
  let csl = item.csljson;
  try { if (typeof csl === 'string') csl = JSON.parse(csl); } catch { csl = null; }
  csl = Array.isArray(csl) ? csl[0] : csl?.items?.[0] || csl;
  if (!csl?.title) {
    const day = /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?/.exec(item.meta?.parsedDate || '') || /(\d{4})/.exec(d.date || ''), people = (type) => (d.creators || []).filter((c) => (type === 'editor') === (c.creatorType === 'editor')).map((c) => (c.lastName ? { family: c.lastName, given: c.firstName || '' } : { literal: c.name })).filter((c) => c.family || c.literal);
    csl = { type: TYPE[d.itemType] || 'article', title: d.title || '', author: people('author'), editor: people('editor'), 'container-title': d.publicationTitle || d.bookTitle || d.proceedingsTitle || d.websiteTitle || '', issued: day && { 'date-parts': [day.slice(1).filter(Boolean).map(Number)] }, volume: d.volume, issue: d.issue, page: d.pages, edition: d.edition, publisher: d.publisher || d.university || d.institution || d.repository, 'publisher-place': d.place, ISBN: d.ISBN };
    for (const k of Object.keys(csl)) if (!csl[k] || (Array.isArray(csl[k]) && !csl[k].length)) delete csl[k];
  }
  const doi = doiOf(csl.DOI || d.DOI || d.extra);
  return { ...csl, id: item.key, ...(doi && { DOI: doi }), ...(d.url && !csl.URL && { URL: d.url }), custom: { zotero: item.key, tags: (d.tags || []).map((t) => t.tag), from: ['Zotero'] } };
}

class Zotero {
  constructor({ fetch, home = HOME, limit = 12e3 } = {}) { Object.assign(this, { fetch, home, limit }); }

  async ask(path, { signal, method = 'GET', body, type } = {}) {
    const stop = AbortSignal.timeout(this.limit), both = signal ? AbortSignal.any([signal, stop]) : stop;
    let r;
    // The last header says that this is a program of the PC: Zotero turns away what looks like a web page.
    try { r = await this.fetch(this.home + path, { method, body, signal: both, credentials: 'omit', headers: { 'User-Agent': 'desktop-research-lookup/1.0', 'Zotero-Allowed-Request': '1', ...(path.startsWith('/api/') && { 'Zotero-API-Version': '3' }), ...(type && { 'Content-Type': type }) } }); } catch (e) {
      if (signal?.aborted) throw Object.assign(new Error('stopped'), { kind: 'stopped' });
      throw no('closed');
    }
    if (Number(r.headers?.get?.('content-length')) > MOST) throw oops('That’s more than I can take from Zotero at once.');
    return { status: r.status, text: await r.text() };
  }
  async api(path, options) {
    const r = await this.ask(`/api/users/0/${path}`, options);
    if (r.status === 403) throw no('off');
    if (r.status === 404) throw no(await this.state(options) === 'old' ? 'old' : 'closed');
    if (r.status !== 200) throw oops(`Zotero couldn’t answer that (${r.status}).`);
    return r.text;
  }
  async state({ signal } = {}) {
    try {
      const r = await this.ask('/api/', { signal });
      if (r.status === 200) return 'ready';
      if (r.status === 403) return 'off';
      return (await this.ask('/connector/ping', { signal })).status === 200 ? 'old' : 'closed';
    } catch (e) { if (e.kind) throw e; return 'closed'; }
  }

  async items(query, options) {
    const rows = JSON.parse(await this.api(query, options));
    return rows.filter((x) => !/^(?:attachment|note|annotation)$/.test(x.data?.itemType)).map(workOf).filter((w) => w.title);
  }
  /** Everything of the words has to be in it; without words, what was added last. */
  async search(words = '', { collection = '', tag = '', limit = 60, everywhere = true, signal } = {}) {
    const p = new URLSearchParams({ include: 'data,csljson', sort: 'dateAdded', direction: 'desc', limit: String(limit) });
    if (words) { p.set('q', words); if (everywhere) p.set('qmode', 'everything'); }
    if (tag) p.set('tag', tag);
    let at = '';
    if (collection) {
      const all = await this.collections({ signal }), c = all.find((x) => flat(x.name) === flat(collection)) || all.find((x) => flat(x.name).includes(flat(collection)));
      if (!c) throw oops(`There’s no collection “${collection}” in your Zotero.`);
      at = `collections/${c.key}/`;
    }
    return this.items(`${at}items/top?${p}`, { signal });
  }
  async collections(options) { return JSON.parse(await this.api('collections', options)).map((c) => ({ key: c.key, name: c.data?.name || '', parent: c.data?.parentCollection || '', count: c.meta?.numItems ?? null })).filter((c) => c.name).sort((a, b) => a.name.localeCompare(b.name)); }
  async tags(options) { return JSON.parse(await this.api('tags', options)).map((t) => ({ name: t.tag, count: t.meta?.numItems ?? null })); }
  async export(works, format = 'bibtex', options) {
    const keys = works.map((w) => w.custom?.zotero || w).filter((k) => /^[A-Z0-9]{8}$/.test(k));
    const parts = [];
    for (let i = 0; i < keys.length; i += 100) parts.push(await this.api(`items?itemKey=${keys.slice(i, i + 100).join(',')}&format=${format}`, options)); // an address can only be so long
    return parts.length > 1 && format === 'csljson' ? JSON.stringify(parts.flatMap((x) => JSON.parse(x))) : parts.join('\n');
  }
  /** The same work in there already, by DOI or by its title. */
  async has(work, { signal } = {}) {
    const title = flat(work.title), doi = doiOf(work.DOI).toLowerCase(), all = await this.search(bare(work.title).split(/[:?“”"]/)[0].trim().slice(0, 120), { everywhere: false, signal });
    return all.find((w) => (doi && w.DOI?.toLowerCase() === doi) || flat(w.title) === title) || null;
  }

  /** Puts works in, into the collection that is chosen in Zotero, and looks whether they are there. The user has been asked before. */
  async add(works, { signal } = {}) {
    const state = await this.state({ signal }), already = [], fresh = [];
    if (state === 'closed') throw no('closed');
    for (const w of works) (state === 'ready' && (await this.has(w, { signal })) ? already : fresh).push(w);
    if (!fresh.length) return { added: [], already, seen: true };
    const r = await this.ask(`/connector/import?session=${Math.random().toString(36).slice(2, 12)}`, { method: 'POST', body: toRis(fresh), type: 'application/x-research-info-systems', signal });
    if (r.status === 500 && /libraryEditable/.test(r.text)) throw oops('The library that is chosen in Zotero can’t be changed. Choose “My Library” there and ask me again.');
    if (r.status !== 201) throw oops('Zotero didn’t take it.');
    if (state !== 'ready') return { added: fresh, already, seen: false };
    const seen = [];
    for (const w of fresh) for (let i = 0; i < 4; i++) { if (await this.has(w, { signal })) { seen.push(w); break; } await new Promise((go) => setTimeout(go, 250)); }
    if (seen.length < fresh.length) throw oops(seen.length ? `Only ${seen.length} of ${fresh.length} are in Zotero now. Please look there.` : 'Zotero took it, but I can’t find it in your library. Please look there.');
    return { added: seen, already, seen: true };
  }
}
module.exports = { Zotero, WORDS, workOf, HOME };
