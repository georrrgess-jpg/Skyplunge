'use strict';
// Finding real works: by words in several open catalogues at once, by DOI, ISBN, arXiv number or PMID, and checking whether a
// reference that somebody wrote down exists. Free, without a key; only the words or the number leave this PC.
// What was not found is not there: nothing in here ever completes or guesses a source.
//
//   new Lookup({ fetch })
//   .search('sleep and memory', { since, until, limit, signal })   { works, asked, failed: [{ name, kind }], offline }
//   .find('10.1038/nature14539')                                   the work, or null; also ISBN, arXiv, PMID, their addresses
//   .verify('LeCun et al. (2015). Deep learning. Nature.')         { status: 'found' | 'differs' | 'missing' | 'unsure', work, differs, nearest, say }
const { Polite } = require('./polite');
const shapes = require('./shapes');
const { bare, doiOf, people, when } = require('./words');
const { plainAscii } = require('./bib');

const S2 = 'title,abstract,year,authors,venue,externalIds,citationCount,publicationDate,journal,publicationTypes,openAccessPdf,url';
const q = encodeURIComponent, json = (r) => { try { return r.status === 200 ? JSON.parse(r.text) : null; } catch { throw Object.assign(new Error('that answer can’t be read'), { kind: 'refused' }); } };
const flat = (s) => plainAscii(bare(s)).toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const tokens = (s) => flat(s).split(' ').filter(Boolean);
const DULL = new Set('a an the of on in and or for to from with by at is are was were be as it its this that these those about into over under between among during after before using via how what why does do did can effect effects study studies paper papers article articles research'.split(' '));
const stem = (w) => (w.length > 4 ? w.replace(/(?:ies|ing|ed|es|s|al|ly|ic)$/, '') : w);
const content = (s) => [...new Set(tokens(s).filter((w) => w.length > 1 && !DULL.has(w)).map(stem))];
const yearOf = (w) => when(w.issued).year, first = (w) => { const n = people(w.author)[0]; return n ? flat(n.family || n.literal) : ''; };

/** What somebody typed, said or pasted, as { kind: 'doi' | 'arxiv' | 'isbn' | 'pmid', id }, or null. */
function idOf(text) {
  const s = String(text || '').trim(), doi = doiOf(s);
  const ax = /(?:arxiv\s*[:.]?\s*(?:org\/(?:abs|pdf|html)\/)?|10\.48550\/arxiv\.)((?:\d{4}\.\d{4,5})|(?:[a-z-]+(?:\.[a-z]{2})?\/\d{7}))(?:v\d+)?/i.exec(s) || /^((?:0[7-9]|[1-9]\d)(?:0[1-9]|1[0-2])\.\d{4,5})(?:v\d+)?$/.exec(s);
  if (ax) return { kind: 'arxiv', id: ax[1] };
  if (doi) return { kind: 'doi', id: doi };
  const pm = /(?:\bpmid\s*:?\s*|pubmed\.ncbi\.nlm\.nih\.gov\/)(\d{1,8})\b/i.exec(s);
  if (pm) return { kind: 'pmid', id: pm[1] };
  const book = /(?:^|\bisbn(?:-1[03])?\s*:?\s*)((?:97[89][-\s]?)?(?:\d[-\s]?){9}[\dXx])\b/i.exec(s);
  if (book) { const id = book[1].replace(/[-\s]/g, '').toUpperCase(); if (isbnRight(id)) return { kind: 'isbn', id }; }
  return null;
}
const isbnRight = (s) => (s.length === 13 ? [...s].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0 : s.length === 10 && [...s].reduce((n, c, i) => n + (c === 'X' ? 10 : Number(c)) * (10 - i), 0) % 11 === 0);

const TRUST = ['Crossref', 'PubMed', 'OpenAlex', 'Semantic Scholar', 'Open Library', 'arXiv'];
const trust = (w) => Math.min(...(w.custom?.from || []).map((f) => TRUST.indexOf(f)), 9);
/** Two records of one work as one: what the better catalogue says counts, the other fills the gaps. */
function merge(a, b) {
  const [x, y] = trust(a) <= trust(b) ? [a, b] : [b, a], p = x.custom || {}, r = y.custom || {};
  const same = !x.DOI || !y.DOI || x.DOI === y.DOI || x.type === y.type, out = { ...(same ? y : { abstract: y.abstract }), ...x };
  if (!x.abstract || (y.abstract && x.abstract.length < 80)) out.abstract = y.abstract || x.abstract;
  if ((x.author?.length || 0) < (y.author?.length || 0) && (x.author?.length || 0) < 2) out.author = y.author;
  if (!out.abstract) delete out.abstract;
  const cited = Math.max(p.cited ?? -1, r.cited ?? -1);
  out.custom = { ...r, ...p, from: [...new Set([...(p.from || []), ...(r.from || [])])], ...(cited >= 0 && { cited }), ...((p.retracted || r.retracted) && { retracted: true }) };
  return out;
}
function together(lists) {
  const all = [];
  for (const list of lists) list.forEach((w, at) => {
    const t = flat(w.title), y = yearOf(w), a = first(w), pub = w.custom?.published;
    const old = all.find(({ work: o }) => (w.DOI && o.DOI === w.DOI) || (pub && o.DOI === pub) || (o.custom?.published && o.custom.published === w.DOI) || (w.custom?.arxiv && w.custom.arxiv === o.custom?.arxiv)
      || (t.length > 8 && flat(o.title) === t && (!a || !first(o) || a.split(' ').at(-1) === first(o).split(' ').at(-1)) && (!y || !yearOf(o) || Math.abs(y - yearOf(o)) <= (w.type === 'article' || o.type === 'article' ? 2 : 0))));
    if (old) { old.work = merge(old.work, w); old.score += 1 / (8 + at); } else all.push({ work: w, score: 1 / (8 + at) });
  });
  return all;
}

const PLACES = { crossref: 'Crossref', openalex: 'OpenAlex', arxiv: 'arXiv', pubmed: 'PubMed', semantic: 'Semantic Scholar' };

class Lookup {
  /** @param fetch as in the browser; more: what Polite takes, for tests */
  constructor({ fetch, polite, ...more } = {}) {
    this.net = polite || new Polite({ fetch, ...more });
    this.known = new Map(); // what was looked up in this session, so that it is not asked for twice
  }

  async ask(name, text, { since, until, rows = 20, signal }) {
    const get = (url, accept) => this.net.get(url, { signal, accept });
    switch (name) {
      case 'crossref': {
        const filter = [since && `from-pub-date:${since}`, until && `until-pub-date:${until}`].filter(Boolean).join(',');
        return (json(await get(`https://api.crossref.org/works?query.bibliographic=${q(text)}&rows=${rows}${filter && `&filter=${filter}`}`))?.message?.items || []).map(shapes.crossref);
      }
      case 'openalex': {
        const filter = [since && `from_publication_date:${since}-01-01`, until && `to_publication_date:${until}-12-31`].filter(Boolean).join(',');
        return (json(await get(`https://api.openalex.org/works?search=${q(text.replace(/[|!()"]/g, ' '))}&per-page=${rows}${filter && `&filter=${filter}`}`))?.results || []).map(shapes.openalex);
      }
      case 'arxiv': {
        const words = content(text).length ? tokens(text).filter((w) => !DULL.has(w)).slice(0, 8) : tokens(text), range = since || until ? ` AND submittedDate:[${since || 1991}01010000 TO ${until || 2100}12312359]` : '';
        return words.length ? shapes.arxiv((await get(`https://export.arxiv.org/api/query?search_query=${q(words.map((w) => `all:${w}`).join(' AND ') + range)}&start=0&max_results=${rows}&sortBy=relevance`, 'application/atom+xml')).text) : [];
      }
      case 'pubmed': {
        const range = since || until ? `&datetype=pdat&mindate=${since || 1800}&maxdate=${until || 2100}` : '', base = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';
        const ids = json(await get(`${base}/esearch.fcgi?db=pubmed&retmode=json&sort=relevance&retmax=${rows}&term=${q(text)}${range}`))?.esearchresult?.idlist || [];
        return ids.length ? shapes.pubmed((await get(`${base}/efetch.fcgi?db=pubmed&retmode=xml&id=${ids.filter((x) => /^\d+$/.test(x)).join(',')}`, 'application/xml')).text) : [];
      }
      default: {
        const year = since || until ? `&year=${since || ''}-${until || ''}` : '';
        return (json(await get(`https://api.semanticscholar.org/graph/v1/paper/search?query=${q(text.replace(/-/g, ' '))}&limit=${rows}&fields=${S2}${year}`))?.data || []).map(shapes.semantic);
      }
    }
  }

  async search(text, { since, until, limit = 10, signal, step = () => {}, places = Object.keys(PLACES), patience = 9000 } = {}) {
    const words = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 300), failed = [], lists = [];
    if (!words) return { works: [], asked: [], failed, offline: false };
    const open = new Set(places);
    const all = Promise.all(places.map(async (name, i) => {
      try { const got = (await this.ask(name, words, { since, until, signal })).filter((w) => w?.title); if (open.has(name)) { lists[i] = got; step(`${PLACES[name]}: ${got.length}`); } } catch (e) { if (e.kind === 'stopped') throw e; if (open.has(name)) failed.push({ name: PLACES[name], kind: e.kind || 'refused' }); }
      open.delete(name);
    }));
    // One slow catalogue does not hold up what the others have found already.
    let timer;
    const enough = new Promise((resolve) => { const look = (more) => { timer = setTimeout(() => (lists.some((l) => l?.length) ? resolve() : look(1000)), more); }; look(patience); });
    try { await Promise.race([all, enough]); } finally { clearTimeout(timer); }
    all.catch(() => {});
    for (const name of [...open]) { failed.push({ name: PLACES[name], kind: 'slow' }); open.delete(name); }
    const want = content(words), now = new Date().getFullYear();
    const works = together(lists.filter(Boolean)).map(({ work, score }) => {
      const head = new Set(tokens(work.title).map(stem)), all = new Set([...head, ...tokens(work.abstract || '').map(stem), ...tokens(work['container-title'] || '').map(stem), ...(work.author || []).flatMap((n) => tokens(n.family || n.literal).map(stem))]);
      const inTitle = want.filter((w) => head.has(w)).length / (want.length || 1), covered = want.filter((w) => all.has(w)).length / (want.length || 1), years = Math.max(1, now - (yearOf(work) || now) + 1);
      return { work, covered, score: score * 3 + inTitle * 0.55 + covered * 0.35 + Math.min(0.35, Math.log10(1 + (work.custom?.cited || 0) / years) * 0.14) + (work.abstract ? 0.05 : 0) + (work.author?.length ? 0 : -0.2) };
    }).filter(({ work, covered }) => !work.custom?.notice && covered >= (want.length < 3 ? 0.99 : 0.6) && (!since || !yearOf(work) || yearOf(work) >= since) && (!until || !yearOf(work) || yearOf(work) <= until))
      .sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.work);
    return { works, asked: places.map((p) => PLACES[p]).filter((n) => !failed.some((f) => f.name === n)), failed, offline: failed.length === places.length };
  }

  /** One work by its number. Errors of the way there are thrown, null means that nobody knows that number. */
  async find(text, { signal } = {}) {
    const id = typeof text === 'object' ? text : idOf(text);
    if (!id) return null;
    const key = `${id.kind}:${id.id.toLowerCase()}`;
    if (!this.known.has(key)) {
      const work = await this[id.kind](id.id, signal);
      if (!work) return null;
      this.known.set(key, work);
      if (this.known.size > 300) this.known.delete(this.known.keys().next().value);
    }
    return structuredClone(this.known.get(key));
  }

  async doi(id, signal) {
    let away = null;
    const there = await this.net.get(`https://api.crossref.org/works/${q(id)}`, { signal }).catch((e) => { if (e.kind === 'stopped') throw e; away = e; });
    const work = there && shapes.crossref(json(there)?.message);
    if (work) return work;
    // DataCite and the other registries answer behind doi.org, in CSL-JSON.
    const other = await this.net.get(`https://doi.org/${id.split('/').map(q).join('/')}`, { signal, accept: 'application/vnd.citationstyles.csl+json' }).catch((e) => { throw away || e; });
    const raw = json(other), w = raw && shapes.crossref({ ...raw, DOI: raw.DOI || id });
    if (w) w.custom.from = ['doi.org'];
    if (!w && away) throw away;
    return w || null;
  }
  async arxiv(id, signal) { return shapes.arxiv((await this.net.get(`https://export.arxiv.org/api/query?id_list=${q(id)}&max_results=1`, { signal, accept: 'application/atom+xml' })).text)[0] || null; }
  async pmid(id, signal) { return shapes.pubmed((await this.net.get(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&retmode=xml&id=${id}`, { signal, accept: 'application/xml' })).text)[0] || null; }
  async isbn(id, signal) { return shapes.openlibrary(json(await this.net.get(`https://openlibrary.org/api/books?bibkeys=ISBN:${id}&format=json&jscmd=data`, { signal })), id); }

  /** @param reference a line of text, or CSL-JSON */
  async verify(reference, { signal } = {}) {
    const given = typeof reference === 'string' ? null : reference, text = given ? lineOf(given) : reference.replace(/\s+/g, ' ').trim().slice(0, 1200), id = given ? idOf(given.DOI || given.ISBN && `isbn ${given.ISBN}` || '') : idOf(text);
    let byId = null, away = false;
    if (id) try { byId = await this.find(id, { signal }); } catch (e) { if (e.kind === 'stopped') throw e; away = true; }
    if (byId) {
      const how = likeness(text, byId);
      // Only a number, or a number with the title that belongs to it.
      if (how.title >= 0.8 || content(text.replace(/\S*10\.\d{4,9}\/\S+|https?:\S+/g, '')).length < 3) return verdict(text, byId, how.title < 0.8);
    }
    const r = await this.search(titleOf(text) || text, { signal, limit: 8, places: ['crossref', 'openalex'] }).catch((e) => { if (e.kind === 'stopped') throw e; return { works: [], failed: [1, 2], offline: true }; });
    let list = r.works;
    if (!list.some((w) => likeness(text, w).title >= 0.9) && !r.offline) list = [...list, ...(await this.ask('crossref', text, { rows: 8, signal }).catch(() => [])).filter((w) => w?.title)];
    const best = list.map((work) => ({ work, ...likeness(text, work) })).sort((a, b) => b.title * 3 + b.author + b.year + b.box * 0.5 - (a.title * 3 + a.author + a.year + a.box * 0.5))[0];
    // A short title is quickly in any sentence, so there the author or the year has to fit as well.
    if (best && best.title >= 0.9 && (best.words > 3 ? best.author || best.year || best.words > 6 : best.author && (best.year || best.box || !/\b(?:1[4-9]|20)\d\d\b/.test(text)))) {
      const v = verdict(text, best.work);
      if (byId) { v.status = 'differs'; v.differs.unshift({ what: 'DOI', theirs: id.id, right: best.work.DOI || '' }); v.say = `That work exists, but the DOI in it belongs to something else: “${bare(byId.title)}”.`; }
      else if (id && !away && id.kind === 'doi' && best.work.DOI && best.work.DOI !== id.id.toLowerCase()) { v.status = 'differs'; v.differs.unshift({ what: 'DOI', theirs: id.id, right: best.work.DOI }); v.say = say(v); }
      return v;
    }
    if (byId) return { status: 'differs', work: byId, differs: [{ what: 'title', theirs: titleOf(text), right: bare(byId.title) }], nearest: byId, say: `That ${id.kind === 'doi' ? 'DOI' : 'number'} belongs to something else: “${bare(byId.title)}”. I didn’t find the work that’s written there.` };
    if (r.offline || (r.failed.length && !best) || away) return { status: 'unsure', work: null, differs: [], nearest: null, say: 'I can’t reach the catalogues right now, so I can’t tell whether it’s real.' };
    const nearest = best && best.title >= 0.5 ? best.work : null;
    return { status: 'missing', work: null, differs: [], nearest, say: `I didn’t find it in Crossref or OpenAlex${id ? `, and its ${id.kind === 'doi' ? 'DOI' : 'number'} isn’t known` : ''}. It may be made up, or it’s a book, a report or something old that isn’t listed there.${nearest ? ` The closest is “${bare(nearest.title)}”${yearOf(nearest) ? ` from ${yearOf(nearest)}` : ''}.` : ''}` };
  }
}

const lineOf = (w) => `${people(w.author).map((n) => n.literal || `${n.pre ? `${n.pre} ` : ''}${n.family}, ${n.given}`).join('; ')} (${yearOf(w) || 'n.d.'}). ${bare(w.title)}. ${w['container-title'] || ''} ${w.volume || ''} ${w.page || ''} ${w.DOI || ''}`.replace(/\s+/g, ' ');
/** The title within a reference, where its form shows it: in quotation marks, or behind the year. */
function shown(s) {
  const quote = /[“"]([^”"]{8,})[”"]/.exec(s)?.[1];
  if (quote) return quote.replace(/[.,]$/, '');
  return /\((?:[^()]*\b)?(?:1[4-9]|20)\d\d[a-z]?(?:,[^()]*)?\)[.,:]?\s+(.{8,}?)(?:[.?!](?:\s|$)|$)/.exec(s)?.[1] || '';
}
/** The same, or the first sentence that is no list of authors. */
function titleOf(s) {
  const sure = shown(s);
  if (sure) return sure;
  const parts = s.replace(/\bhttps?:\S+|\bdoi:?\s*\S+|10\.\d{4,9}\/\S+/gi, '').split(/[.?!]\s+/).map((p) => p.trim()).filter(Boolean), names = (p) => /^(?:\p{Lu}[\p{L}'’-]+,?\s+\p{Lu}{1,3}\b\.?(?:,|$|\s+(?:and|&|et al))|(?:\p{Lu}|and|&|et al)$|(?:,|and|&)\s|[^\s]+,\s+\p{Lu}$)/u.test(p);
  return parts.find((p) => !names(p) && p.split(' ').length > 1 && !/^\W*\d/.test(p)) || '';
}
/** How much of this work is in the text: title from 0 to 1 by its words in their order, and whether its author and year are there. */
function likeness(text, w) {
  const hay = tokens(text), need = tokens(w.title), short = tokens(bare(w.title).split(/[:?]\s/)[0]);
  const part = (words) => {
    if (!words.length) return 0;
    let best = 0;
    for (let from = 0; from < hay.length; from++) {
      if (hay[from] !== words[0] && hay[from] !== words[1]) continue;
      let k = 0, at = from, gaps = 0;
      for (const x of words) { const n = hay.indexOf(x, at); if (n >= 0 && n - at < 4) { gaps += n - at; k++; at = n + 1; } }
      best = Math.max(best, (k - gaps * 0.5) / words.length);
    }
    return best;
  };
  // Without the subtitle it is the same work, unless what stands before the colon could begin anything.
  const theirs = shown(text), over = theirs ? Math.min(1, need.length / Math.max(1, tokens(theirs).length) + 0.12) : 1, whole = part(need);
  const title = Math.max(whole, short.length > 3 ? part(short) * 0.95 : 0) * (over < 0.75 ? over : 1), names = people(w.author), at = names[0];
  const box = flat(w['container-title']);
  return { title, words: need.length, box: box && ` ${hay.join(' ')} `.includes(` ${box} `) ? 1 : 0, author: at && ` ${hay.join(' ')} `.includes(` ${flat(at.family || at.literal)} `) ? 1 : 0, year: yearOf(w) && hay.some((x) => x.replace(/[a-z]$/, '') === String(yearOf(w))) ? 1 : 0 };
}
/** What the text says otherwise than the catalogue. */
function verdict(text, work, onlyNumber = false) {
  const differs = [], bald = text.replace(/https?:\S+|\bdoi:?\s*\S+|10\.\d{4,9}\/\S+/gi, ' '), hay = ` ${tokens(bald).join(' ')} `;
  if (!onlyNumber) {
    const rest = hay.replace(` ${flat(work.title)} `, ' '), years = [...rest.matchAll(/ ((?:1[4-9]|20)\d\d)[a-z]?(?= )/g)].map((m) => Number(m[1])), year = yearOf(work), noPages = bald.replace(/\d+\s*[-–—]+\s*\d+/g, ' ');
    const said = Number(/\(\D{0,12}((?:1[4-9]|20)\d\d)[a-z]?\b[^)]*\)/.exec(noPages)?.[1]) || years[0];
    if (year && said && !years.includes(year)) differs.push({ what: 'year', theirs: String(said), right: String(year) });
    const names = people(work.author), known = names.map((n) => flat(n.family || n.literal)), head = bald.split(/\((?=[^)]*\d{4})|[“"]/)[0], front = head.length < bald.length ? head : '';
    const wrote = [...front.matchAll(/(?:^|[,;&]\s*|\band\s+)((?:(?:van|von|de|der|den|di|da|la|le)\s+)*\p{Lu}[\p{L}'’-]+)(?=,\s*\p{Lu}[\p{L}'’-]*(?:\.|\b)|\s+(?:et al|&|and|\())/gu)].map((m) => flat(m[1])).filter((x) => x.length > 1);
    const strange = wrote.filter((x) => !known.some((k) => k === x || k.endsWith(` ${x}`) || x.endsWith(` ${k}`)) && !names.some((n) => flat(n.given).split(' ').includes(x)));
    if (names.length && known[0] && !hay.includes(` ${known[0]} `)) differs.push({ what: 'authors', theirs: front.trim().replace(/[,;.\s]+$/, '').slice(0, 120), right: listed(names) });
    else if (strange.length && names.length < 30) differs.push({ what: 'authors', theirs: front.trim().replace(/[,;.\s]+$/, '').slice(0, 120), right: listed(names) });
    const pages = /(\d+)\s*[-–—]+\s*(\d+)/.exec(bald.replace(/\d{4}-\d\d-\d\d/g, ' ')), real = /^(\d+)\s*[-–]+\s*(\d+)$/.exec(work.page || '');
    if (pages && real && pages[1] !== real[1] && !(tokens(work.title).includes(pages[1]))) differs.push({ what: 'pages', theirs: `${pages[1]}–${pages[2]}`, right: `${real[1]}–${real[2]}` });
  }
  const v = { status: differs.length ? 'differs' : 'found', work, differs, nearest: work };
  v.say = say(v);
  return v;
}
const listed = (names) => { const l = names.map((n) => n.family || n.literal); return l.length > 3 ? `${l[0]} and ${l.length - 1} others` : l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] || ''; };
function say({ work, differs }) {
  const who = listed(people(work.author)), about = `“${bare(work.title)}”${who ? ` by ${who}` : ''}${yearOf(work) ? `, ${yearOf(work)}` : ''}`, off = work.custom?.retracted ? ' Careful: it was retracted.' : '';
  if (!differs.length) return `Yes, it’s real: ${about}.${off}`;
  return `It exists, but not quite as written. ${differs.map((d) => `The ${d.what} ${d.what === 'authors' || d.what === 'pages' ? 'are' : 'is'} ${d.right || 'different'}${d.theirs && d.what !== 'authors' ? `, not ${d.theirs}` : ''}.`).join(' ')}${off}`;
}

module.exports = { Lookup, idOf, together, likeness, titleOf, content, yearOf, listed, PLACES, isbnRight };
