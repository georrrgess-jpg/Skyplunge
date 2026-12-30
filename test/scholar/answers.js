'use strict';
// Answers of the open catalogues, written by hand in the shape that each of them documents, and a pretend net that gives them.
// The works are real or pretend; nothing here was ever fetched, since the tests need no network.
const cr = (over) => ({ DOI: '10.1038/nature14539', type: 'journal-article', title: ['Deep learning'], 'container-title': ['Nature'], 'short-container-title': ['Nature'], author: [{ given: 'Yann', family: 'LeCun', sequence: 'first', affiliation: [] }, { given: 'Yoshua', family: 'Bengio', sequence: 'additional', affiliation: [] }, { given: 'Geoffrey', family: 'Hinton', sequence: 'additional', affiliation: [] }], issued: { 'date-parts': [[2015, 5, 27]] }, 'published-print': { 'date-parts': [[2015, 5, 28]] }, volume: '521', issue: '7553', page: '436-444', publisher: 'Springer Science and Business Media LLC', ISSN: ['0028-0836', '1476-4687'], URL: 'https://doi.org/10.1038/nature14539', 'is-referenced-by-count': 60000, language: 'en', score: 40.1, ...over });
const DEEP = cr();
const NAP = cr({ DOI: '10.1111/jsr.10001', title: ['Naps and memory: a trial'], subtitle: [], 'container-title': ['Journal of Sleep &amp; Health'], author: [{ given: 'Ida', family: 'van der Berg', sequence: 'first' }, { given: 'Omar', family: 'Ali', sequence: 'additional' }], issued: { 'date-parts': [[2019, 3]] }, 'published-print': undefined, volume: '28', issue: '2', page: 'e12801', 'is-referenced-by-count': 41, abstract: '<jats:title>Abstract</jats:title><jats:p>Naps may help memory. We randomised 84 participants to a nap or to rest. Naps improved recall by 12% (<jats:italic>p</jats:italic> &lt; .01). These results suggest that naps support memory.</jats:p>' });
const PULLED = cr({ DOI: '10.1016/j.pull.2010.01.001', title: ['RETRACTED: Memory pills and sleep'], 'container-title': ['Annals of Memory'], author: [{ given: 'Ann', family: 'Wrong' }], issued: { 'date-parts': [[2010]] }, 'published-print': undefined, volume: '3', issue: '1', page: '1-9', 'updated-by': [{ DOI: '10.1016/j.pull.2012.05.004', type: 'retraction', label: 'Retraction', updated: { 'date-parts': [[2012, 5, 1]] } }] });
const NOTICE = cr({ DOI: '10.1016/j.pull.2012.05.004', title: ['Retraction notice to “Memory pills and sleep”'], author: undefined, 'update-to': [{ DOI: '10.1016/j.pull.2010.01.001', type: 'retraction', label: 'Retraction' }] });
const JUNK = cr({ DOI: '10.5555/junk', title: ['Annual index of the harbour society'], author: [{ given: 'B', family: 'Moor' }], page: '9' });
const crossref = (items) => ({ status: 'ok', 'message-type': 'work-list', 'message-version': '1.0.0', message: { facets: {}, 'total-results': items.length, items, 'items-per-page': 20, query: { 'start-index': 0, 'search-terms': null } } });

const oa = (over) => ({ id: 'https://openalex.org/W2919115771', doi: 'https://doi.org/10.1038/nature14539', title: 'Deep learning', display_name: 'Deep learning', publication_year: 2015, publication_date: '2015-05-26', type: 'review', language: 'en', ids: { openalex: 'https://openalex.org/W2919115771', pmid: 'https://pubmed.ncbi.nlm.nih.gov/26017442' }, authorships: [{ author_position: 'first', author: { id: 'https://openalex.org/A1', display_name: 'Yann LeCun', orcid: null }, raw_author_name: 'Yann LeCun' }, { author: { display_name: 'Yoshua Bengio' } }, { author: { display_name: 'Geoffrey E. Hinton' } }], primary_location: { is_oa: false, landing_page_url: 'https://doi.org/10.1038/nature14539', source: { display_name: 'Nature', type: 'journal', host_organization_name: 'Nature Portfolio' } }, biblio: { volume: '521', issue: '7553', first_page: '436', last_page: '444' }, cited_by_count: 71000, is_retracted: false, open_access: { is_oa: false, oa_url: null }, abstract_inverted_index: { Deep: [0], learning: [1], allows: [2], computational: [3], models: [4], 'to': [5], learn: [6], 'representations.': [7] }, ...over });
const openalex = (results) => ({ meta: { count: results.length, db_response_time_ms: 21, page: 1, per_page: 20 }, results, group_by: [] });
const OA_NAP = oa({ id: 'https://openalex.org/W22', doi: 'https://doi.org/10.1111/JSR.10001', title: 'Naps and memory: a trial', publication_year: 2019, publication_date: '2019-03-01', type: 'article', authorships: [{ author: { display_name: 'Ida van der Berg' } }, { author: { display_name: 'Omar Ali' } }], primary_location: { source: { display_name: 'Journal of Sleep & Health', type: 'journal' } }, biblio: { volume: '28', issue: '2', first_page: 'e12801', last_page: 'e12801' }, cited_by_count: 55, abstract_inverted_index: null, ids: {} });
const OA_PULLED = oa({ id: 'https://openalex.org/W23', doi: 'https://doi.org/10.1016/j.pull.2010.01.001', title: 'RETRACTED: Memory pills and sleep', publication_year: 2010, publication_date: '2010-01-01', type: 'article', authorships: [{ author: { display_name: 'Ann Wrong' } }], cited_by_count: 9, is_retracted: true, abstract_inverted_index: null, ids: {} });

const ARXIV = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <link href="http://arxiv.org/api/query?search_query=&amp;id_list=1706.03762" rel="self" type="application/atom+xml"/>
  <title type="html">ArXiv Query: search_query=&amp;id_list=1706.03762&amp;start=0&amp;max_results=1</title>
  <id>http://arxiv.org/api/cHxbiOdZaP56ODnBPIenZhzg5f8</id>
  <opensearch:totalResults xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/">1</opensearch:totalResults>
  <entry>
    <id>http://arxiv.org/abs/1706.03762v7</id>
    <updated>2023-08-02T00:41:18Z</updated>
    <published>2017-06-12T17:57:34Z</published>
    <title>Attention Is All
  You Need</title>
    <summary>  The dominant sequence transduction models are based on complex recurrent networks. We propose a new simple network architecture, the Transformer. Experiments show these models to be superior in quality &amp; faster.
</summary>
    <author><name>Ashish Vaswani</name></author>
    <author><name>Noam Shazeer</name></author>
    <arxiv:comment xmlns:arxiv="http://arxiv.org/schemas/atom">15 pages, 5 figures</arxiv:comment>
    <arxiv:primary_category xmlns:arxiv="http://arxiv.org/schemas/atom" term="cs.CL" scheme="http://arxiv.org/schemas/atom"/>
  </entry>
</feed>`;
const ARXIV_NONE = '<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><title type="html">ArXiv Query</title><opensearch:totalResults xmlns:opensearch="http://a9.com/-/spec/opensearch/1.1/">0</opensearch:totalResults></feed>';
const PUBMED = `<?xml version="1.0" ?>
<!DOCTYPE PubmedArticleSet PUBLIC "-//NLM//DTD PubMedArticle, 1st January 2025//EN" "https://dtd.nlm.nih.gov/ncbi/pubmed/out/pubmed_250101.dtd">
<PubmedArticleSet><PubmedArticle><MedlineCitation Status="MEDLINE" Owner="NLM"><PMID Version="1">30912345</PMID><Article PubModel="Print"><Journal><ISSN IssnType="Electronic">1365-2869</ISSN><JournalIssue CitedMedium="Internet"><Volume>28</Volume><Issue>2</Issue><PubDate><Year>2019</Year><Month>Mar</Month></PubDate></JournalIssue><Title>Journal of sleep and health</Title><ISOAbbreviation>J Sleep Health</ISOAbbreviation></Journal><ArticleTitle>Naps and memory: a trial.</ArticleTitle><Pagination><MedlinePgn>e12801</MedlinePgn></Pagination><ELocationID EIdType="doi" ValidYN="Y">10.1111/jsr.10001</ELocationID><Abstract><AbstractText Label="BACKGROUND" NlmCategory="BACKGROUND">Naps may help memory.</AbstractText><AbstractText Label="METHODS" NlmCategory="METHODS">84 participants had a nap or a rest.</AbstractText><AbstractText Label="RESULTS" NlmCategory="RESULTS">Naps improved recall by 12% (<i>p</i> &lt; .01).</AbstractText><AbstractText Label="CONCLUSIONS" NlmCategory="CONCLUSIONS">Naps support memory.</AbstractText></Abstract><AuthorList CompleteYN="Y"><Author ValidYN="Y"><LastName>van der Berg</LastName><ForeName>Ida</ForeName><Initials>I</Initials></Author><Author ValidYN="Y"><LastName>Ali</LastName><ForeName>Omar</ForeName><Initials>O</Initials></Author><Author ValidYN="Y"><CollectiveName>Nap Study Group</CollectiveName></Author></AuthorList><PublicationTypeList><PublicationType UI="D016428">Journal Article</PublicationType></PublicationTypeList></Article></MedlineCitation><PubmedData><ArticleIdList><ArticleId IdType="pubmed">30912345</ArticleId><ArticleId IdType="doi">10.1111/jsr.10001</ArticleId></ArticleIdList><ReferenceList><Reference><Citation>Other</Citation><ArticleIdList><ArticleId IdType="doi">10.9999/other</ArticleId></ArticleIdList></Reference></ReferenceList></PubmedData></PubmedArticle></PubmedArticleSet>`;
const S2 = { total: 1, offset: 0, data: [{ paperId: '204e3073870fae3d05bcbc2f6a8e263d9b72e776', externalIds: { ArXiv: '1706.03762', DBLP: 'conf/nips/VaswaniSPUJGKP17', CorpusId: 13756489 }, url: 'https://www.semanticscholar.org/paper/204e', title: 'Attention is All you Need', venue: 'Neural Information Processing Systems', year: 2017, publicationDate: '2017-06-12', publicationTypes: ['JournalArticle', 'Conference'], citationCount: 100000, journal: { pages: '5998-6008' }, authors: [{ authorId: '1', name: 'Ashish Vaswani' }, { authorId: '2', name: 'Noam Shazeer' }], abstract: null, openAccessPdf: { url: '', status: null } }] };
const BOOK = { 'ISBN:9780262033848': { url: 'https://openlibrary.org/books/OL23170657M/Introduction_to_algorithms', key: '/books/OL23170657M', title: 'Introduction to algorithms', authors: [{ url: 'https://openlibrary.org/authors/OL1A', name: 'Thomas H. Cormen' }, { name: 'Charles E. Leiserson' }], number_of_pages: 1292, publishers: [{ name: 'MIT Press' }], publish_places: [{ name: 'Cambridge, Mass' }], publish_date: '2009' } };
const DATASET = { type: 'dataset', id: 'https://doi.org/10.5281/zenodo.1000001', author: [{ family: 'Costa', given: 'Ana' }], issued: { 'date-parts': [[2019, 4, 2]] }, DOI: '10.5281/ZENODO.1000001', publisher: 'Zenodo', title: 'Rainfall in Europe, 1900–2000' };

const reply = (status, body, headers = {}) => new Response(status === 204 ? null : typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
/** @param rules [[RegExp, body or (url) => Response]]  @returns fetch, with .asked: [{ url, headers }] */
function net(rules) {
  const asked = [], fetch = async (url, o = {}) => {
    asked.push({ url, headers: o.headers || {}, method: o.method || 'GET', body: o.body });
    if (o.signal?.aborted) throw o.signal.reason;
    for (const [re, body] of rules) if (re.test(url)) return typeof body === 'function' ? body(url, o) : reply(200, body);
    return reply(404, 'Resource not found.');
  };
  return Object.assign(fetch, { asked });
}
/** A net where all of it is there: naps, attention and deep learning. */
const world = () => net([
  [/api\.crossref\.org\/works\/10\.1038%2Fnature14539$/i, { status: 'ok', 'message-type': 'work', message: DEEP }], [/crossref\.org\/works\/10\.1111%2Fjsr\.10001$/i, { status: 'ok', message: NAP }], [/crossref\.org\/works\/10\.1016%2Fj\.pull\.2010/i, { status: 'ok', message: PULLED }],
  [/crossref\.org\/works\?.*(?:nap|memory)/i, crossref([JUNK, NAP, NOTICE, PULLED])], [/crossref\.org\/works\?.*(?:deep%20learning)/i, crossref([DEEP, JUNK])], [/crossref\.org\/works\?/, crossref([JUNK])],
  [/openalex\.org\/works\?search=.*(?:nap|memory)/i, openalex([OA_NAP, OA_PULLED])], [/openalex\.org\/works\?search=.*deep%20learning/i, openalex([oa()])], [/openalex/, openalex([])],
  [/export\.arxiv\.org.*(?:1706\.03762|attention)/i, ARXIV], [/export\.arxiv/, ARXIV_NONE], [/esearch.*(?:nap|memory)/i, { header: { type: 'esearch', version: '0.3' }, esearchresult: { count: '1', retmax: '1', retstart: '0', idlist: ['30912345'] } }], [/esearch/, { esearchresult: { count: '0', idlist: [] } }], [/efetch.*30912345/, PUBMED], [/efetch/, '<?xml version="1.0" ?><PubmedArticleSet></PubmedArticleSet>'],
  [/semanticscholar.*attention/i, S2], [/semanticscholar/, { total: 0, offset: 0, data: [] }], [/openlibrary.*9780262033848/, BOOK], [/openlibrary/, {}], [/doi\.org\/10\.5281/, DATASET],
]);
module.exports = { DEEP, NAP, PULLED, NOTICE, JUNK, crossref, openalex, oa, OA_NAP, OA_PULLED, ARXIV, ARXIV_NONE, PUBMED, S2, BOOK, DATASET, net, reply, world };
