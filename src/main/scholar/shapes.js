'use strict';
// What each catalogue answers, turned into CSL-JSON. What CSL has no place for is under `custom`: { cited, retracted, notice, from,
// pmid, arxiv, open }. Nothing is made up here: what a catalogue does not say is not there.
const { smart, bare, doiOf } = require('./words');

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…' };
const decode = (s) => String(s ?? '').replace(/&(?:#x([\da-f]+)|#(\d+)|([a-z]+));/gi, (all, h, d, n) => { const c = h ? parseInt(h, 16) : Number(d); return n ? NAMED[n.toLowerCase()] ?? all : c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; });
/** Text of a catalogue: the marks we know stay, all others go. */
function clean(s, marks = true) {
  let t = String(s ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  t = decode(t).replace(/<\/?(?:jats:)?(?:italic|i|em)(?:\s[^>]*)?>/gi, (m) => (m[1] === '/' ? '</i>' : '<i>')).replace(/<\/?(?:jats:)?(?:bold|strong|b)(?:\s[^>]*)?>/gi, (m) => (m[1] === '/' ? '</b>' : '<b>')).replace(/<\/?(?:jats:)?(sub|sup)(?:\s[^>]*)?>/gi, (m, x) => (m[1] === '/' ? `</${x.toLowerCase()}>` : `<${x.toLowerCase()}>`));
  t = t.replace(/<(?:jats:)?title(?:\s[^>]*)?>\s*abstract\s*<\/(?:jats:)?title>/gi, '').replace(/<\/(?:jats:)?title>/gi, ': ').replace(/<\/?(?!(?:i|b|sub|sup)>)[a-z][^<>]*>/gi, ' ');
  t = t.replace(/\s+/g, ' ').replace(/ (<\/(?:i|b|sub|sup)>)/g, '$1 ').replace(/ ([.,;:!?])(?!\d)/g, '$1').replace(/\s+/g, ' ').trim();
  return marks ? t : bare(t);
}
/** A title that shouts is put into ordinary letters; short ones such as DNA stay. */
const calm = (t) => { const s = bare(t); return s.length > 24 && s === s.toUpperCase() && /\p{L}{5}/u.test(s) ? s[0] + s.slice(1).toLowerCase() : t; };
const title = (s) => calm(smart(clean(s)));
const keep = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false && !(Array.isArray(v) && !v.length) && !(v.constructor === Object && !Object.keys(v).length)));
const date = (...p) => { const n = p.map(Number); return n[0] > 1000 ? { 'date-parts': [n.slice(0, n[1] ? (n[2] ? 3 : 2) : 1)] } : undefined; };

/** “Jane van der Berg” or “Berg, Jane” in its two parts. */
function person(s) {
  const t = smart(clean(s, false));
  if (!t) return null;
  if (t.includes(',')) { const [family, given, suffix] = t.split(/\s*,\s*/); return keep({ family, given, suffix }); }
  const w = t.split(' ');
  if (w.length === 1 || /\b(?:group|consortium|collaboration|organi[sz]ation|committee|team|university|institute|society|association|network|project)\b/i.test(t)) return { literal: t };
  const suffix = /^(?:Jr\.?|Sr\.?|I{2,3}|IV)$/.test(w.at(-1)) && w.length > 2 ? w.pop() : '', at = w.findIndex((x, i) => i > 0 && i < w.length - 1 && /^(?:van|von|de|der|den|del|della|di|da|dos|du|la|le|ten|ter|bin|ibn|al|el)$/.test(x)), cut = at < 0 ? w.length - 1 : at;
  return keep({ family: w.slice(cut).join(' '), given: w.slice(0, cut).join(' '), suffix });
}

const CROSSREF = { 'journal-article': 'article-journal', 'proceedings-article': 'paper-conference', 'book-chapter': 'chapter', 'book-section': 'chapter', 'book-part': 'chapter', 'reference-entry': 'chapter', book: 'book', monograph: 'book', 'edited-book': 'book', 'reference-book': 'book', 'posted-content': 'article', dissertation: 'thesis', report: 'report', 'report-component': 'report', dataset: 'dataset', standard: 'report' };
const NOISE = /^(?:component|peer-review|journal|journal-issue|journal-volume|proceedings|book-series|book-set|grant|database|other)$/;
const RETRACTED = /^\s*(?:retracted(?: article)?|withdrawn)\s*[:\-–]/i, NOTICE = /^\s*(?:retraction(?: note| notice)?|notice of retraction|statement of retraction|correction|corrigendum|erratum|expression of concern)\b\s*(?:[:\-–]|to\b|for\b|of\b)/i;

/** One work of Crossref, or the CSL-JSON that doi.org hands out: both have nearly the same words. */
function crossref(m) {
  if (!m || (!m.title && !m.DOI) || NOISE.test(m.type || '')) return null;
  const first = (v) => (Array.isArray(v) ? v.find(Boolean) : v) || '', head = first(m.title), sub = first(m.subtitle);
  const names = (list) => (list || []).map((n) => (n.family ? keep({ family: clean(n.family, false), given: clean(n.given, false), suffix: n.suffix }) : n.name || n.literal ? { literal: clean(n.name || n.literal, false) } : null)).filter(Boolean);
  const type = CROSSREF[m.type] || (/^(?:article-journal|paper-conference|chapter|book|article|thesis|report|dataset|webpage|article-newspaper|software)$/.test(m.type) ? m.type : 'article'), print = [m['published-print'], m.issued, m.published, m['published-online'], m.created].find((d) => d?.['date-parts']?.[0]?.[0]);
  const updates = (list) => (Array.isArray(list) ? list : []).some((u) => /retract|withdraw/i.test(u.type || u.label || '')), t = title(sub && !clean(head, false).toLowerCase().includes(clean(sub, false).toLowerCase()) ? `${head.replace(/[:.]\s*$/, '')}: ${sub}` : head);
  return keep({
    id: m.DOI, type, title: t.replace(RETRACTED, '').trim(), author: names(m.author), editor: names(m.editor), 'container-title': clean(first(m['container-title']), false) || (type === 'article' ? clean(first(m.institution)?.name || first(m['group-title']), false) : ''), issued: print && { 'date-parts': [print['date-parts'][0].map(Number)] },
    volume: m.volume, issue: m.issue, page: m.page || m['article-number'], number: type === 'report' ? m.number : undefined, edition: m['edition-number'] || m.edition, publisher: clean(m.publisher, false), 'publisher-place': clean(m['publisher-location'] || m['publisher-place'], false), genre: type === 'thesis' ? first(m.degree) || m.genre : undefined,
    ISBN: first(m.ISBN).replace?.(/^.*isbn\//, ''), ISSN: first(m.ISSN), DOI: m.DOI?.toLowerCase(), URL: m.DOI ? `https://doi.org/${m.DOI.toLowerCase()}` : m.URL, abstract: clean(m.abstract, false).replace(/^abstract[:.\s]+/i, ''), language: m.language,
    custom: keep({ cited: m['is-referenced-by-count'], retracted: updates(m['updated-by']) || RETRACTED.test(t), notice: updates(m['update-to']) || NOTICE.test(t), from: ['Crossref'] }),
  });
}

const OPENALEX = { article: 'article-journal', review: 'article-journal', letter: 'article-journal', editorial: 'article-journal', 'book-chapter': 'chapter', book: 'book', dissertation: 'thesis', preprint: 'article', report: 'report', dataset: 'dataset', 'reference-entry': 'chapter' };
function openalex(m) {
  if (!m?.title && !m?.display_name) return null;
  if (/^(?:paratext|peer-review|erratum|retraction|grant)$/.test(m.type || '')) return null;
  const at = m.primary_location || {}, box = at.source || {}, b = m.biblio || {}, words = [], doi = doiOf(m.doi).toLowerCase();
  for (const [w, places] of Object.entries(m.abstract_inverted_index || {})) for (const p of places) if (p < 5000) words[p] = w;
  const type = box.type === 'conference' ? 'paper-conference' : box.type === 'repository' && m.type === 'article' ? 'article' : OPENALEX[m.type] || 'article', t = title(m.title || m.display_name), [y, mo, d] = String(m.publication_date || m.publication_year || '').split('-');
  return keep({
    id: doi || m.id, type, title: t.replace(RETRACTED, '').trim(), author: (m.authorships || []).map((a) => person(a.author?.display_name || a.raw_author_name)).filter(Boolean), 'container-title': clean(box.display_name, false), issued: date(y, mo === '01' && d === '01' ? 0 : mo, d), // the first of January stands for “that year” there
    volume: b.volume, issue: b.issue, page: b.first_page ? (b.last_page && b.last_page !== b.first_page ? `${b.first_page}-${b.last_page}` : b.first_page) : '', publisher: type === 'book' || type === 'chapter' ? box.host_organization_name : undefined, DOI: doi, URL: doi ? `https://doi.org/${doi}` : at.landing_page_url || m.id,
    abstract: clean(words.filter(Boolean).join(' '), false).replace(/^abstract[:.\s]+/i, ''), language: m.language, custom: keep({ cited: m.cited_by_count, retracted: !!m.is_retracted || RETRACTED.test(t), notice: NOTICE.test(t), from: ['OpenAlex'], open: m.open_access?.oa_url, pmid: /(\d+)\/?$/.exec(m.ids?.pmid || '')?.[1] }),
  });
}

const tag = (x, name) => new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(x)?.[1] ?? '';
const tags = (x, name) => [...x.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'g'))].map((m) => m[1]);
function arxiv(xml) {
  return tags(String(xml), 'entry').map((e) => {
    const id = /arxiv\.org\/abs\/([^<\s]+?)(?:v\d+)?\s*$/.exec(tag(e, 'id').trim())?.[1], t = title(tag(e, 'title'));
    if (!id || !t || t === 'Error') return null;
    const [y, m, d] = tag(e, 'published').slice(0, 10).split('-'), doi = doiOf(tag(e, 'arxiv:doi')).toLowerCase(), own = `10.48550/arxiv.${id}`;
    return keep({ id: own, type: 'article', title: t, author: tags(e, 'author').map((a) => person(tag(a, 'name'))).filter(Boolean), publisher: 'arXiv', number: `arXiv:${id}`, issued: date(y, m, d), DOI: own, URL: `https://arxiv.org/abs/${id}`, abstract: clean(tag(e, 'summary'), false), custom: keep({ arxiv: id, published: doi, from: ['arXiv'] }) });
  }).filter(Boolean);
}

const MONTH = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function pubmed(xml) {
  return tags(String(xml), 'PubmedArticle').map((a) => {
    const art = tag(a, 'Article'), pmid = tag(a, 'PMID').trim(), t = title(tag(art, 'ArticleTitle')).replace(/\.$/, '').replace(/^\[(.*)\]$/, '$1');
    if (!pmid || !t) return null;
    const box = tag(art, 'Journal'), issue = tag(box, 'JournalIssue'), day = tag(issue, 'PubDate'), month = tag(day, 'Month').trim(), kinds = tags(tag(art, 'PublicationTypeList'), 'PublicationType').join('|'), own = a.replace(/<ReferenceList>[\s\S]*?<\/ReferenceList>/g, '');
    const doi = doiOf(/<ArticleId IdType="doi">([^<]+)/.exec(own)?.[1] || /<ELocationID[^>]*EIdType="doi"[^>]*>([^<]+)/.exec(art)?.[1] || '').toLowerCase();
    const authors = tags(tag(art, 'AuthorList'), 'Author').map((p) => (tag(p, 'LastName') ? keep({ family: clean(tag(p, 'LastName'), false), given: clean(tag(p, 'ForeName') || tag(p, 'Initials'), false), suffix: clean(tag(p, 'Suffix'), false) }) : tag(p, 'CollectiveName') ? { literal: clean(tag(p, 'CollectiveName'), false) } : null)).filter(Boolean);
    const abstract = [...tag(art, 'Abstract').matchAll(/<AbstractText([^>]*)>([\s\S]*?)<\/AbstractText>/g)].map((m) => { const label = /\bLabel="([^"]+)"/.exec(m[1])?.[1]; return `${label ? `${decode(label)}: ` : ''}${clean(m[2], false)}`; }).join(' ');
    return keep({
      id: doi || `pmid:${pmid}`, type: 'article-journal', title: t, author: authors, 'container-title': clean(tag(box, 'Title'), false).replace(/\s*\([^)]*\)$/, ''), 'container-title-short': clean(tag(box, 'ISOAbbreviation'), false), volume: tag(issue, 'Volume').trim(), issue: tag(issue, 'Issue').trim(), page: tag(art, 'MedlinePgn').trim(),
      issued: date(tag(day, 'Year').trim() || /\d{4}/.exec(tag(day, 'MedlineDate'))?.[0], MONTH[month.slice(0, 3).toLowerCase()] || month || 0, tag(day, 'Day').trim()), DOI: doi, PMID: pmid, URL: doi ? `https://doi.org/${doi}` : `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`, abstract,
      custom: keep({ pmid, retracted: /Retracted Publication/.test(kinds), notice: /Retraction of Publication|Published Erratum/.test(kinds), from: ['PubMed'] }),
    });
  }).filter(Boolean);
}

function semantic(m) {
  if (!m?.title) return null;
  const ids = m.externalIds || {}, ax = ids.ArXiv, doi = doiOf(ids.DOI).toLowerCase() || (ax ? `10.48550/arxiv.${ax.toLowerCase()}` : ''), kinds = m.publicationTypes || [], only = ax && /^10\.48550\//.test(doi), j = m.journal || {}, [y, mo, d] = String(m.publicationDate || m.year || '').split('-'), t = title(m.title);
  return keep({
    id: doi || m.paperId, type: only ? 'article' : kinds.includes('Conference') ? 'paper-conference' : kinds.includes('Book') ? 'book' : kinds.includes('BookSection') ? 'chapter' : kinds.includes('Dataset') ? 'dataset' : j.name || m.venue ? 'article-journal' : 'article', title: t.replace(RETRACTED, '').trim(), author: (m.authors || []).map((a) => person(a.name)).filter(Boolean),
    'container-title': only ? '' : clean(j.name || m.venue, false), publisher: only ? 'arXiv' : undefined, number: only ? `arXiv:${ax}` : undefined, volume: only ? '' : String(j.volume || '').trim(), page: only ? '' : String(j.pages || '').replace(/\s+/g, '').replace(/–/g, '-'), issued: date(y, mo, d), DOI: doi, URL: doi ? `https://doi.org/${doi}` : m.url, abstract: clean(m.abstract, false),
    custom: keep({ cited: m.citationCount, retracted: RETRACTED.test(t), notice: NOTICE.test(t), from: ['Semantic Scholar'], arxiv: ax, pmid: ids.PubMed, open: m.openAccessPdf?.url }),
  });
}

function openlibrary(json, isbn) {
  const m = json?.[`ISBN:${isbn}`];
  if (!m?.title) return null;
  return keep({ id: `isbn:${isbn}`, type: 'book', title: title(m.subtitle ? `${m.title}: ${m.subtitle}` : m.title), author: (m.authors || []).map((a) => person(a.name)).filter(Boolean), publisher: clean(m.publishers?.[0]?.name, false), 'publisher-place': clean(m.publish_places?.[0]?.name, false), issued: date(/\b(1[4-9]\d\d|20\d\d)\b/.exec(m.publish_date || '')?.[1]), ISBN: isbn, custom: keep({ from: ['Open Library'], page: m.url }) /* a book is cited without the page that told of it */ });
}

module.exports = { crossref, openalex, arxiv, pubmed, semantic, openlibrary, person, clean, decode };
