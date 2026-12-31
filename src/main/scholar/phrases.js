'use strict';
// Which sentences are about scientific sources, and what they ask for. The user's own files are never meant here: “find papers
// about sleep” is, “find my papers about the lease” and “find that paper from last week” are not.
//
//   understand(text, { last })   { do: 'search' | 'cite' | 'list' | 'zotero' | 'add' | 'verify' | 'table' | 'check' | 'keep', … } or null
//   last: whether works were found a moment ago, so that “cite the second one in APA” means one of them
const { idOf } = require('./lookup');
const { styleOf } = require('./cite');
const { doiOf } = require('./words');

const POLITE = /^(?:(?:hey |ok(?:ay)? |hi )?bob[,!.]? |please |ok(?:ay)?[, ]+|now |and |then |also |so |can you |could you |would you |will you |i (?:want|need) you to |i(?:’|')d like you to |go (?:ahead )?and )+/i;
const MINE = /\b(?:my|mine|our|his|her|their)\b|\b(?:on|from|in) (?:this|the|my) (?:pc|computer|laptop|desktop|desk|drive|folder|usb)\b|\b(?:in|from) (?:downloads|documents|onedrive|google drive|dropbox|outlook|gmail|word)\b/i;
const PAST = /\b(?:last (?:week|month|night|year|monday|tuesday|wednesday|thursday|friday)|yesterday|this morning|earlier|(?:i|we|you) (?:had|have|was|were|wrote|saved|opened|read|downloaded|sent|scanned|printed|signed|got)|that (?:paper|article|study) (?:i|we|from|about))\b/i;
const HOME = /^(?:(?:the|a|an) )?(?:\w+ )?(?:lease|rent|rental|invoices?|tax(?:es| returns?)?|insurance|landlord|mortgage|contracts?|warrant(?:y|ies)|receipts?|bills?|passports?|visas?|divorce|car|house|apartment|deposit|payslips?|salary)\b(?: (?:agreement|papers?|documents?|contract|return|policy|payments?))?$/i;
const SCI = '(?:scientific|academic|scholarly|peer[- ]reviewed|research|journal|medical|clinical|conference|published)';
const ADJ = `(?:(?:some|any|a few|a couple of|several|more|all|good|great|new|newer|recent|the (?:latest|newest|most recent|best|most cited)|latest|newest|important|key|relevant|real|open access|free|top|famous|highly cited|${SCI}|\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|twenty)\\s+)*`;
const THING = `(?:(?:an? |one |another )(?:(?:good|recent|new) )?(?:${SCI} )?(?:paper|study|meta-analysis|systematic review)|(?:papers|studies|publications|preprints|literature|citations|references|meta-analyses|systematic reviews|clinical trials|sources)|${SCI} (?:articles|work|evidence|research|literature|texts)|(?:recent |latest |new )?research)`;
const VERB = '(?:find|search for|search|look for|look up|get|get me|show me|show|give me|fetch|list|pull up|dig up|recommend|suggest|hunt down)';
const ABOUT = '(?:about|on|regarding|concerning|that (?:discuss|study|cover|deal with|look at)|dealing with|which (?:discuss|study)|related to|into)';
const SEARCH = new RegExp(`^(?:${VERB}(?: me| us)? |are there (?:any )?|is there (?:any )?|what (?:are|is) (?=the )|i(?:’|')m looking for |i need |i want |any )(${ADJ})${THING}(?:\\s+(?:papers|articles))?\\s+(?:(${ABOUT})|by|from (?=[A-Z]))\\s+(.+)$`, 'i');
const SITE = /^(?:search|look (?:on|in|at|through)|check|ask|query) (pubmed|arxiv|cross ?ref|open ?alex|semantic scholar|the (?:scientific|academic) (?:literature|catalogues?)|scientific papers) (?:for|about|on) (.+)$/i;
const SITE2 = new RegExp(`^${VERB}(?: me)? (.+?) (?:on|in) (pubmed|arxiv|cross ?ref|open ?alex|semantic scholar)$`, 'i');
const SITES = { pubmed: ['pubmed'], arxiv: ['arxiv'], crossref: ['crossref'], openalex: ['openalex'], semanticscholar: ['semantic'] };
const NTH = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, last: -1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const STYLES = '(?:apa(?: ?7(?:th)?)?|mla(?: ?9)?|chicago|ieee|harvard|vancouver|turabian|bibtex|ris|a\\.p\\.a\\.?)';

/** “since 2020”, “from 2018 to 2021”, “of the last five years” out of a subject. */
function years(s, now = new Date().getFullYear()) {
  let since, until, t = ` ${s} `;
  const take = (re, fn) => { t = t.replace(re, (...m) => { fn(...m); return ' '; }); };
  take(/[,(]?\s(?:from|between|published between)\s+((?:19|20)\d\d)\s+(?:to|and|until|till|through|-|–)\s+((?:19|20)\d\d|now|today)\)?(?=[\s.,?])/i, (_, a, b) => { since = Number(a); if (/\d/.test(b)) until = Number(b); });
  take(/[,(]?\s(?:published |written )?(?:since|after|from|newer than|not older than|no older than)\s+(?:the year )?((?:19|20)\d\d)(?: (?:on|onwards?|or later|and later|up))?\)?(?=[\s.,?])/i, (m, a) => { since = Number(a) + (/\s(?:after|newer than)\s/i.test(m) ? 1 : 0); });
  take(/[,(]?\s(?:published |written )?(?:before|until|up to|older than)\s+((?:19|20)\d\d)\)?(?=[\s.,?])/i, (m, a) => { until = Number(a) - (/before|older/i.test(m) ? 1 : 0); });
  take(/[,(]?\s(?:from|of|in|over|published in)?\s*the (?:last|past) (\w+)?\s*(years?|decade)\)?(?=[\s.,?])/i, (_, n, unit) => { since = now - (/decade/i.test(unit) ? 10 : Number(n) || NTH[n?.toLowerCase()] || 1); });
  take(/[,(]?\s(?:published |written )?(?:in|from)\s+((?:19|20)\d\d)\)?(?=\s*[.,?]?\s*$)/i, (_, a) => { since = until = Number(a); });
  return { rest: t.replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,.?!]+$/g, ''), since, until };
}
const many = (s) => { const m = /\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|twenty)\b/i.exec(s || ''); return m ? Math.min(25, Number(m[1]) || NTH[m[1].toLowerCase()] || 20) : 0; };
const UNREAD = /,\s*(?:let'?s say|no wait|wait|actually|sorry|i mean|or rather|(?:only|just) \w+|[\w -]{2,30} only|[\w ]{2,16} (?:is|are|will be) (?:plenty|enough|fine)|not (?:too|more|older)|nothing (?:older|before|from))\b|\b(?:since|before|after) (?:nineteen|twenty) \w+/i;
/** Which of the ones on the list: [2], 'all', or null. */
function which(s) {
  if (/\b(?:them|these|those|they|all(?: of (?:them|these|those))?)\b/i.test(s)) return 'all';
  const m = /\b(?:the )?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last)(?: (?:one|paper|study|article|source|result))?\b/i.exec(s) || /\b(?:number|paper|no\.?|source|result) (\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.exec(s);
  if (m) return [Number(m[1]) || NTH[m[1].toLowerCase()]];
  return /^(?:it|that|this|that one|this one|that paper|this paper|that study|that article)$/i.test(s.trim()) ? [1] : null;
}
const topic = (s) => s.replace(/^(?:the (?:topic|subject) of|about|on)\s+/i, '').replace(/[,.]?\s+(?:please|for me|thanks|thank you)[.!]*$/i, '').replace(/^["“]|["”]$/g, '').trim();
/** All numbers of works in a text, one by one. */
function idsIn(text) {
  const out = [], add = (x) => { if (x && !out.some((o) => o.kind === x.kind && o.id.toLowerCase() === x.id.toLowerCase())) out.push(x); };
  let s = String(text || '');
  s = s.replace(/(?:https?:\/\/)?(?:dx\.)?doi\.org\/|\bdoi:?\s*/gi, ' ').replace(/\b10\.\d{4,9}\/[^\s"<>|]+/g, (m) => { for (const part of m.split(/[,;](?=10\.\d{4})/)) add(idOf(doiOf(part))); return ' '; });
  s = s.replace(/(?:https?:\/\/)?arxiv\.org\/(?:abs|pdf)\/\S+|\barxiv\s*:?\s*[\w.-]+(?:\/\d{7})?/gi, (m) => { add(idOf(m)); return ' '; }).replace(/\bpmid\s*:?\s*\d+|https?:\/\/pubmed\S+/gi, (m) => { add(idOf(m)); return ' '; });
  for (const m of s.matchAll(/(?<![\d.])(?:(?:isbn(?:-1[03])?:?\s*)?(?:97[89][-\s]?)(?:\d[-\s]?){9}\d|(?:isbn(?:-1[03])?:?\s*)(?:\d[-\s]?){9}[\dXx]|\d{4}\.\d{4,5}(?:v\d+)?)(?![\d])/gi)) add(idOf(m[0]));
  return out;
}

const ids0 = (s) => idsIn(s).length === 1;
function understand(said, { last = false, now } = {}) {
  const raw = String(said || '').trim();
  const text = raw.replace(/\s+/g, ' ').replace(POLITE, '').replace(/[.!?]+$/, (m) => (/\?/.test(m) ? '?' : '')).trim();
  const low = text.toLowerCase(), bare = text.replace(/\?$/, '').replace(/^how (?:do|would|should|can) (?:i|you|we) (?=cite\b)/i, '');
  if (!text || text.length > 6000) return null;
  let m;

  // --- Zotero -----------------------------------------------------------------------------------------------------------
  if (/\bzotero\b/i.test(text)) {
    if (/^(?:how|why|when|where|who|should|what (?:is|does|are) (?:a |an |the )?zotero|open|start|launch|close|quit|exit|install|download|uninstall|update|click|press|type|write|is zotero (?:good|better|free|safe)|minimi[sz]e|maximi[sz]e|switch|go to|tell me (?:about|what)|explain|compare|google|remind|email|mail|play)\b/i.test(text)) return null;
    if (/^(?:is (?:my )?zotero (?:running|open|connected|there|reachable|on)|(?:can|do) you (?:see|reach|have access to|read|get into) (?:my )?zotero|check (?:if|whether) (?:my )?zotero is (?:running|open|connected))\b/i.test(raw.replace(/^(?:hey |hi )?bob[,!.]? /i, ''))) return { do: 'zotero', what: 'state' };
    const ids = idsIn(text);
    if ((m = /^(?:add|save|put|import|send|store)\b(.*?)\b(?:to|in|into) (?:my )?zotero(?: library)?\b(.*)$/i.exec(bare))) {
      if (ids.length) return { do: 'add', ids };
      const pick = which(m[1].trim());
      if (/\b(?:doi|dois|number|numbers|link|links)\b/i.test(m[1])) return { do: 'add', copied: true };
      return last && pick ? { do: 'add', pick } : null;
    }
    if ((m = /^(?:export|give me|save|make|copy) (?:.*?)\bzotero\b(.*)$/i.exec(bare)) && /\b(?:bibtex|\.?bib|ris|bibliography|reference list)\b/i.test(text)) {
      const c = /\bcollection (?:called |named )?["“]?([^"”]+?)["”]?(?= (?:as|to|in|into)\b|$)|\b(?:the|my) ["“]?([^"”]+?)["”]? collection\b/i.exec(bare), about = /\b(?:about|on) (.+?)(?= (?:as|to|in|into) (?:a )?(?:bibtex|\.?bib|ris|apa|mla|ieee|chicago|harvard|vancouver)\b|$)/i.exec(m[1])?.[1];
      return { do: 'zotero', what: 'export', collection: (c?.[1] || c?.[2] || '').replace(/^zotero\s*/i, ''), query: topic(about || ''), format: /\bris\b/i.test(text) ? 'ris' : 'bibtex', style: styleOf(text) };
    }
    if (/^(?:show|list|what are|what|which|give me|read|tell me)\b.*\bcollections\b/i.test(bare)) return { do: 'zotero', what: 'collections' };
    if (/^(?:show|list|what are|what|which|give me|read|tell me)\b.*\btags\b/i.test(bare)) return { do: 'zotero', what: 'tags' };
    if ((m = new RegExp(`^(?:cite|give me (?:the |a )?(?:${STYLES} )?(?:citation|reference) (?:for|of)) (.+?) (?:from|in|out of) (?:my )?zotero\\b(.*)$`, 'i').exec(bare))) return { do: 'zotero', what: 'cite', query: topic(m[1].replace(new RegExp(`\\s+in ${STYLES}$`, 'i'), '')), style: styleOf(text) };
    const collection = /\b(?:the |my )?["“]?([\w][\w &-]{1,40}?)["”]? collection\b|\bcollection ["“]?([^"”?]+?)["”]?$/i.exec(bare.replace(/^(?:show|list|what(?:’|')s|what is|open|search)(?: me)?(?: in| through)? /i, ''));
    const rest = (s) => topic(String(s || '').replace(/^\s*(?:about|on|for|regarding|related to|do i have (?:about|on)|have)\s+/i, ''));
    if ((m = /^(?:what(?:’|')?s|what is|what do i have|what have i got|what did i (?:save|put|add)|is there anything|do i have (?:anything|any papers|papers|something)|show me what(?:’|')?s|which papers (?:are|do i have))\b(.*?)\bzotero(?: library)?\b(.*)$/i.exec(bare))) {
      const before = /\b(?:about|on) (.+?)\s+(?:in|from|to)\s+(?:my |the )?$/i.exec(m[1])?.[1];
      return { do: 'zotero', what: 'search', query: rest(before || (/\bcollection\b/i.test(m[2]) ? '' : m[2])), ...(collection && { collection: collection[1] || collection[2] }) };
    }
    if ((m = /^(?:search|look|check|go|look something up)(?: in| through| into)? (?:my )?zotero(?: library)? (?:for|about) (?:(?:papers|articles|anything|something|everything|sources|items) (?:about|on|by) )?(.+)$/i.exec(bare))) return { do: 'zotero', what: 'search', query: rest(m[1]) };
    if ((m = /^(?:find|show|show me|list|get|get me|look for|look up|search for|pull up)(?: all| the| everything| anything| something)*(?: (?:papers|articles|items|references|sources))?(?: (?:about|on|by|for))? ?(.*?) ?(?:in|from|inside) (?:my )?zotero(?: library)?\b(.*)$/i.exec(bare))) {
      const c = /\b(?:the |my )?(.+?) collection$/i.exec(m[1]);
      return { do: 'zotero', what: 'search', query: c ? '' : rest(m[1] || m[2]), ...(c && { collection: c[1] }) };
    }
    return null;
  }

  // --- is it real? -------------------------------------------------------------------------------------------------------
  const REF = '(?:reference|citation|source|paper|study|article|book)', REFS = '(?:references|citations|sources|papers)';
  if ((m = new RegExp(`^(?:is|are) (?:this|that|these|those) (?:an? )?(?:real|genuine|existing|actual) (?:${REFS}|${REF})\\??\\s*[:—-]\\s*(.*)$`, 'is').exec(raw.replace(POLITE, '')))
    || (m = new RegExp(`^(?:is|are) (?:this|that|these|those|the following) (?:${REFS}|${REF}) (?:real|genuine|made up|fake|invented|legit|correct|right|hallucinated|true)\\??\\s*[:?—-]?\\s*(.*)$`, 'is').exec(raw.replace(POLITE, '')))
    || (m = new RegExp(`^(?:(?:please )?(?:check|verify|find out|see|tell me)) (?:(?:if|whether|that) )?(?:this|these|the following|that|those) (?:${REFS}|${REF})(?: (?:is|are) (?:real|correct|genuine|made up|right)| exists?| really exists?)?\\??\\s*[:—-]?\\s*(.*)$`, 'is').exec(raw.replace(POLITE, '')))
    || (m = new RegExp(`^(?:does|do) (?:this|these|the following|that) (?:${REFS}|${REF}) (?:really |actually )?exist\\??\\s*[:?—-]?\\s*(.*)$`, 'is').exec(raw.replace(POLITE, '')))
    || (m = new RegExp(`^did (?:chat ?gpt|claude|gemini|copilot|an ai|the ai|it|you|they) (?:make up|invent|hallucinate) (?:this|these) (?:${REFS}|${REF})\\??\\s*[:—-]?\\s*(.*)$`, 'is').exec(raw.replace(POLITE, '')))) {
    if (m[1] === undefined) return null;
    const list = m[1].trim(), science = /\b(?:references?|citations?)\b/i.test(raw.slice(0, 60));
    if (list.length >= 12) return { do: 'verify', refs: list.split(/\r?\n+/).map((x) => x.replace(/^\s*(?:\[\d+\]|\d+[.)]|[-•*])\s+/, '').trim()).filter((x) => x.length > 8).slice(0, 20) };
    return science || /\b(?:copied|clipboard)\b/i.test(list) ? { do: 'verify', copied: true } : null;
  }

  if (ids0(text) && /^(?:is|does|check|verify)\b.*\b(?:doi|real|exists?|valid|correct)\b/i.test(text)) return { do: 'verify', refs: [raw.replace(/^.*?\b(?=10\.\d{4}|arxiv|pmid|isbn)/i, '')] };

  // --- a file with references ---------------------------------------------------------------------------------------------
  if ((m = /^(?:check|look over|go over|find (?:the )?(?:mistakes|errors|problems) in|clean up|validate|is there anything wrong (?:in|with)|what(?:’|')?s wrong with)\b.*?((?:[A-Za-z]:)?[^\s"“”]+\.bib)\b(?:.*?((?:[A-Za-z]:)?[^\s"“”]+\.tex)\b)?/i.exec(bare))) return { do: 'check', file: m[1], tex: m[2] || '' };

  // --- a table ------------------------------------------------------------------------------------------------------------
  if ((m = /^(?:make|create|build|give|give me|make me|put together|prepare|i need|i want|do)(?: me)? (?:a|an|the) (?:(?:\w+ )?(?:literature|lit|research)(?: review)? (?:table|matrix|overview|spreadsheet|summary table)|(?:table|matrix|spreadsheet|excel(?: sheet| file)?) (?:of|with) (?:the )?(?:(?:\d+|recent|latest|scientific|relevant|main|important) )*(?:papers|studies|literature|publications|scientific articles|research papers))\s*(.*)$/i.exec(bare))) {
    const tail = m[1], lead = /\b(?:of|with) (?:the )?(\d+)\b/i.exec(bare.slice(0, bare.length - m[1].length))?.[1], about = /^(?:(?:with|of) (\w+) (?:papers|studies|sources) )?(?:about|on|for|of|regarding|into)\s+(.+)$/i.exec(tail);
    if (last && /^(?:of|from|with|about|out of) (?:them|these|those|it|that)\b/i.test(tail) || (last && !tail)) return { do: 'table', pick: 'all' };
    if (about && !MINE.test(about[2]) && !which(about[2].split(' ').slice(0, 1).join(' '))) { const y = years(about[2].replace(/,? (?:with|of) (\w+) (?:papers|studies|sources)$/i, ''), now); return y.rest.length > 1 ? { do: 'table', query: topic(y.rest), since: y.since, until: y.until, limit: many(about[1] || lead || /(?:with|of) (\w+) (?:papers|studies|sources)$/i.exec(about[2])?.[1]) } : null; }
    return null;
  }

  // --- citing -------------------------------------------------------------------------------------------------------------
  const ids = idsIn(text), style = styleOf(text) || (/\b(?:bibtex|bib entry)\b/i.test(text) ? 'bibtex' : /\bris\b/i.test(text) ? 'ris' : ''), WISH = /^(?:make|create|give|give me|make me|build|generate|write|format|turn|put|convert|cite|get|get me|i need|i want|what(?:’|')?s|what is|reference|quote|show|show me|look up|copy|produce|export|save|do)\b/i;
  if (WISH.test(text) && /\b(?:bibliography|reference list|list of references|references?(?: section)?|works cited|\.?bib(?:tex)? file|citations)\b/i.test(low)) {
    if (ids.length > 1 || (ids.length && !/\breference\b(?! list)|\bcitation\b/i.test(low))) return { do: 'list', ids, style };
    if (/\b(?:these|those|the|my|copied) (?:copied )?(?:dois|doi numbers|isbns)\b|\bdois? (?:i(?:’|')?ve |i )?copied\b/i.test(low)) return { do: 'list', copied: true, style };
    if (last && which(low.replace(/\breferences?\b/g, '')) === 'all') return { do: 'list', pick: 'all', style };
  }
  if (ids.length && (/^(?:cite|quote|reference|format)\b/i.test(bare) || (WISH.test(text) && (style || /\b(?:citation|citations|cite|reference|bibtex)\b/i.test(low))))) return ids.length > 1 ? { do: 'list', ids, style } : { do: 'cite', id: ids[0], style };
  if (ids.length && /^(?:what(?:’|')?s|what is|which paper is|look up|find|who wrote|tell me about|open)\b/i.test(text) && text.replace(/\S*10\.\d{4}\S*/g, '').length < 60 && !/^open/i.test(text)) return { do: 'look', id: ids[0] };
  if (ids.length === 1 && /^\S+$/.test(bare) && ids[0].kind === 'doi') return { do: 'look', id: ids[0] };
  if ((m = new RegExp(`^(?:cite|reference|(?:give me|make|get me|write|create|i need|what(?:’|')?s|what is) (?:the |a |an )?(?:in-text )?(?:${STYLES} )?(?:style )?(?:citation|reference|bibtex(?: entry)?) (?:for|of|to)) (.+)$`, 'i').exec(bare))) {
    const work = m[1].replace(new RegExp(`,?\\s+(?:in|as|using|with)(?: the)? ${STYLES}(?:\\s+(?:style|format|notes?|with notes|footnotes?))*$`, 'i'), '').replace(/^(?:the )?(?:paper|book|article|study)(?: called| titled| named)? (?=\S+ \S)/i, '').trim(), pick = last && which(work);
    if (pick === 'all') return { do: 'list', pick, style };
    if (pick && work.split(' ').length < 4) return { do: 'cite', pick, style };
    if (style && !/^(?:this|that|it|these|those|the|a|an|my|your|me|him|her)\b(?!.*["“])/i.test(work) && !/\bhttps?:|\bwww\./i.test(work) && work.split(' ').length > 1) return { do: 'cite', title: work.replace(/^(?:the )?(?:paper|book|article) /i, ''), style };
    return null;
  }
  if (last) {
    if ((m = /^(?:put|save|export|copy|give me|give) (.+?) (?:as|in|into|to) (?:a )?(?:\.?bib|bibtex)(?: file)?$/i.exec(bare)) && which(m[1])) return { do: 'list', pick: which(m[1]), style: 'bibtex' };
    if ((m = /^(?:and )?(?:(?:now|the same) )?in (\S+(?: \S+)?)$/i.exec(bare)) && styleOf(m[1])) return { do: 'again', style: styleOf(m[1]) };
  }

  // --- finding ------------------------------------------------------------------------------------------------------------
  if ((m = SITE.exec(bare)) || ((m = SITE2.exec(bare)) && (m = [m[0], m[2], m[1].replace(new RegExp(`^${ADJ}${THING}(?:\\s+${ABOUT}|\\s+by)?\\s+`, 'i'), '')]))) {
    const y = years(m[2], now), place = SITES[m[1].toLowerCase().replace(/\s/g, '')];
    return y.rest.length > 1 && !PAST.test(m[2]) ? { do: 'search', query: topic(y.rest), since: y.since, until: y.until, limit: 0, ...(place && { places: place }) } : null;
  }
  if ((m = SEARCH.exec(bare))) {
    const y = years(m[3], now), subject = topic(y.rest), thing = bare.slice(0, bare.length - m[3].length);
    if (subject.length < 2 || MINE.test(m[3]) || MINE.test(thing) || PAST.test(m[3]) || HOME.test(subject) || /^(?:it|this|that|them|these|those|top|sale|paper|here|there)\b/i.test(subject)) return null;
    // “Sources”, “references” and “research” are many things; without a word of science they have to be asked for as something to find.
    if (/\b(?:sources|references|citations)\s+(?:about|on|into|by|from|regarding|concerning|related to|dealing with)\s*$/i.test(thing) && !new RegExp(`\\b${SCI}\\b`, 'i').test(thing) && (/^(?:show|list|pull up)\b/i.test(thing) || /\b(?:power|light|energy|food|water|heat|noise) sources\b/i.test(thing))) return null;
    if (/^(?:what|show|i need|i want|any|get|is there|give)/i.test(thing) && /\bresearch\s+\S+\s*$/i.test(thing) && !/\b(?:latest|newest|recent|scientific)\b/i.test(thing) && !/\bresearch papers\b/i.test(thing)) return null;
    // "Since twenty eighteen, let's say since twenty twenty, reviews only, five is plenty": no subject any more, but a wish for somebody who hears all of it.
    if (UNREAD.test(subject)) return null;
    return { do: 'search', query: (/\bby\s*$/i.test(thing) ? subject.replace(/\s+(?:about|on)\s+/i, ' ') : subject), since: y.since, until: y.until, limit: many(m[1]) };
  }
  return null;
}
module.exports = { understand, idsIn, years, which };
