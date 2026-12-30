'use strict';
// What code can tell of an essay or a paper, for free: how long it is, whether each citation has its entry in the list and
// the other way round, whether a quotation really stands in something that Bob has read, what was left in by mistake.
// And a reference written out exactly in MLA 9, APA 7 or Chicago, from its fields. Nothing here judges the writing, and
// nothing changes it. Pure functions but for beforeDone(), which looks once before a job is called done.

const LIST = /^\s*#*\s*(works? cited|references?|reference list|bibliography|literature cited|sources)\s*:?\s*$/i;
const plain = (s) => String(s || '').normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const straight = (s) => s.replace(/[“”„«»]/g, '"').replace(/[‘’‚]/g, "'");
const short = (s, n = 45) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** The text and its list of sources: { body, heading, entries } */
function parts(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n'), at = lines.findLastIndex((l) => LIST.test(l));
  if (at < 0) return { body: lines.join('\n'), heading: '', entries: [] };
  const entries = [];
  for (const l of lines.slice(at + 1)) {
    if (/^#{1,6}\s|^(?:appendix|notes|tables?|figures?)\b/i.test(l.trim())) break;
    if (l.trim()) entries.push(l.trim().replace(/^[*•-]\s+/, ''));
  }
  return { body: lines.slice(0, at).join('\n'), heading: LIST.exec(lines[at])[1], entries };
}

/** Words as Google Docs and Word count them: what stands between spaces and has a letter or figure. @param list whether the sources count as well */
function count(text, { list = true } = {}) {
  return ((list ? String(text) : parts(text).body).match(/\S+/g) || []).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

// --- citations in the text -----------------------------------------------------------------------------
const P = "(?:(?:van|von|de|der|den|del|della|di|da|la|le|al|el|bin|ibn|ter|ten)[ -])*", N = `${P}\\p{Lu}[\\p{L}\\p{M}'’-]+`;
const WHO = `${N}(?: ${N}){0,5}(?:(?:, ${N})*,? (?:and|&) ${N}(?: ${N})?| et al\\.?)?`;
const YEAR = '(?:1[5-9]\\d\\d|20\\d\\d)[a-z]?|n\\.d\\.';
const PAGES = '\\d+[a-z]?(?:[-–]\\d+)?(?:, \\d+(?:[-–]\\d+)?)*';
const ONE = {
  apa: new RegExp(`^(?:(?:see|cf\\.|e\\.g\\.,?|see also) )?(${WHO}|["“][^"”]+,["”]), (${YEAR})(?:, (?:pp?\\.|para\\.|paras\\.|Chapter|Section) ?[^;]+)?$`, 'u'),
  chicago: new RegExp(`^(?:(?:see|cf\\.|e\\.g\\.,?|see also) )?(${WHO}) (${YEAR})(?:, ${PAGES})?$`, 'u'),
  mla: new RegExp(`^(?:(?:see|cf\\.|qtd\\. in|see also) )?(${WHO}|["“][^"”]+["”])(?:, ["“*_]?[^"”;]+?["”*_]?)? (${PAGES})$`, 'u'),
};
const NO_NAME = /^(?:Fig(?:ure|s)?|Tables?|Chapters?|Section|Part|Act|Volume|Vol|No|Number|Appendix|Step|Stage|Phase|Day|Week|Year|Grade|Level|Version|Article|Page|World War|January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec|Spring|Summer|Autumn|Fall|Winter)\b/;
const family = (who) => who.replace(/["“”,]+$/g, '').replace(/ et al\.?$/, '').split(/,? (?:and|&) |, /)[0];

/** All that is cited in brackets, and names with a year behind them: [{ style, who, name, year, page, raw }] */
function citations(text) {
  const out = [], body = parts(text).body;
  for (const m of body.matchAll(/\(([^()]{3,220})\)/g)) {
    for (const raw of m[1].split(/;\s*/)) {
      const s = raw.trim();
      const style = ['apa', 'chicago', 'mla'].find((k) => ONE[k].test(s));
      if (!style) continue;
      const [, who, n] = ONE[style].exec(s);
      if (NO_NAME.test(who)) continue;
      out.push({ style, who, name: family(who), title: /^["“]/.test(who), raw: s, ...(style === 'mla' ? { page: n } : { year: n }) });
    }
  }
  for (const m of body.matchAll(new RegExp(`(${N}(?:(?:, ${N})*,? (?:and|&) ${N}| et al\\.)?)(?:['’]s)? \\((${YEAR})((?:, )(?:pp?\\. ?)?\\d[^)]*)?\\)`, 'gu'))) {
    if (!NO_NAME.test(m[1])) out.push({ style: m[3] && !/^, p/.test(m[3]) ? 'chicago' : /p/.test(m[3] || '') ? 'apa' : '', who: m[1], name: family(m[1]), year: m[2], raw: m[0] });
  }
  return out;
}

/** What a line of the list begins with, and its year. */
function entryOf(line) {
  const s = line.replace(/[*_]/g, ''), titled = /^["“]/.test(s);
  const name = titled ? /^["“]([^"”]+)/.exec(s)?.[1] || s : /^(.*?)(?:,|\.(?=\s|$)|\s\()/.exec(s)?.[1] || s;
  return { line: s, name, titled, again: /^[-–—]{2,}/.test(s), year: new RegExp(`\\b(?:${YEAR})`).exec(s.replace(/https?:\S+/g, ''))?.[0] || '' };
}
const starts = (whole, part) => !!part && (whole === part || whole.startsWith(`${part} `));

/** Holds citations and list against each other. @returns { missing: cited and in no entry, unused: entries that nobody cites } */
function match(text) {
  const { body, entries } = parts(text), cited = citations(text), list = entries.map(entryOf);
  list.forEach((e, i) => { if (e.again && i) Object.assign(e, { name: list[i - 1].name }); });
  const fits = (c, e) => {
    const want = plain(c.name), line = plain(e.line);
    // "National Institute of Mental Health" may be shortened, and a title is cited by its first words.
    const same = starts(line, want) || (c.title && line.includes(want)) || starts(plain(e.name), want.replace(/^(?:van|von|de|der|den|la|le) /, ''));
    return same && (!c.year || !e.year || e.line.includes(c.year));
  };
  const missing = [...new Set(cited.filter((c) => !list.some((e) => fits(c, e))).map((c) => c.raw))];
  const said = ` ${plain(body)} `;
  // In MLA the name may stand in the sentence and only the page in brackets; with notes there are no brackets at all.
  const named = (e) => said.includes(` ${plain(e.name)} `);
  const strict = cited.some((c) => c.year);
  const unused = list.filter((e) => !cited.some((c) => fits(c, e)) && (strict || !named(e))).map((e) => short(e.line));
  return { cited, list, missing: entries.length ? missing : [], unused };
}

// --- quotations ----------------------------------------------------------------------------------------
/** The word-for-word quotations of a text that are longer than a few words. */
function quotations(text, least = 7) {
  const body = straight(parts(text).body), out = [];
  for (const line of body.split('\n')) for (const [, q] of line.matchAll(/(?<![\p{L}\p{N}])"([^"]{20,1500})"(?!\p{L})/gu)) if (count(q) >= least) out.push(q);
  return out;
}

/** Those that stand in nothing that was read. What was left out or put in brackets by the writer is allowed for. */
function unread(text, read) {
  const known = ` ${plain(read)} `;
  return quotations(text).filter((q) => {
    const pieces = q.split(/\[?\s*(?:\.\s?){3,4}\]?|\[?…\]?|\[[^\]]*\]/).map(plain).filter((p) => p.split(' ').length >= 3);
    // "[T]he" leaves a word without its first letter, which is no reason to doubt the rest.
    return !pieces.every((p) => known.includes(` ${p} `) || (/\[/.test(q) && known.includes(p)));
  });
}

// --- what was left in ------------------------------------------------------------------------------------
const GAP = /\[(?=(?:your|insert|add|enter|cite|name|date|page|source|tbd|todo|[A-Z]))[^\]\n]{0,60}\b(?:[Nn]ames?|[Dd]ate|[Tt]itle|[Ii]nsert|[Yy]our|[Ss]ources?|[Cc]itation|[Cc]ite|[Pp]age|tbd|TBD|todo|TODO|[Nn]umber|[Ss]chool|[Tt]eacher|[Pp]rofessor|[Cc]ourse|[Cc]lass|[Ii]nstructor|[Uu]niversity|[Aa]dd)\b[^\]\n]{0,60}\](?!\()|\[(?:\?+|_+|x+)\]|\b(?:TODO|TBD|FIXME|XXX+)\b|\b[Ll]orem ipsum\b|\(?\b[Cc]itation needed\b\)?|\((?:Author|Surname|Name),? (?:Year|\d{4}|Page|#)\)|\bp\. ?(?:\?|XX)/;
const SIGNS = /^#{1,6}\s?\p{L}.*$|\*\*[^*\n]+(?:\*\*)?|^\|.*\|\s*$|^```.*$|\[[^\]\n]+\]\(https?:[^)]*\)/mu;

/** Paragraphs that stand there twice. */
function repeated(text) {
  const seen = new Set(), out = [];
  for (const p of parts(text).body.split('\n')) {
    const k = plain(p);
    if (k.length < 60) continue;
    if (seen.has(k)) out.push(short(p.trim()));
    seen.add(k);
  }
  return out;
}

/** The first entry that is not in the order of the alphabet, or null. */
function disorder(entries) {
  const sorted = (l) => plain(entryOf(l).line.replace(/^["“]?(?:the|an?) (?=.)/i, (a) => (/^["“]/.test(l.replace(/[*_]/g, '')) || /^\*/.test(l) ? '' : a)));
  const names = entries.map((l) => ({ l, k: sorted(l), again: /^[-–—]{2,}/.test(l) })).filter((x) => !x.again);
  for (let i = 1; i < names.length; i++) if (names[i].k < names[i - 1].k) return names[i].l;
  return null;
}

// --- what was asked ----------------------------------------------------------------------------------------
const SMALL = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const num = (s) => SMALL[String(s).toLowerCase()] || Number(String(s).replace(/,/g, '')) || 0;
const FIG = `(\\d[\\d,]*|${Object.keys(SMALL).join('|')})`;

/** { least, most, style, sources } as far as the wish says it. A page is taken for about 275 words, as double-spaced. */
function wanted(request) {
  const s = String(request || ''), out = { least: 0, most: Infinity, style: /\bmla\b/i.test(s) ? 'mla' : /\bapa\b/i.test(s) ? 'apa' : /\bchicago\b|\bturabian\b/i.test(s) ? 'chicago' : '', sources: 0 };
  const m = new RegExp(`(at least|minimum(?: of)?|no less than|over|more than|up to|at most|maximum(?: of)?|max\\.?|no more than|under|less than)?\\s*${FIG}(?:\\s*(?:-|–|to)\\s*${FIG})?[- ]*(words?|pages?)\\b(?:\\s*(minimum|or more|maximum|max|at most|or less))?`, 'i').exec(s);
  if (m) {
    const page = /^page/i.test(m[4]), size = page ? 275 : 1, a = num(m[2]) * size, b = num(m[3]) * size, how = `${m[1] || ''} ${m[5] || ''}`, slack = page ? 0.25 : 0.1;
    if (b) Object.assign(out, { least: a * (page ? 1 - slack : 1), most: b * (page ? 1 + slack : 1) });
    else if (/least|minimum|no less|over|more/i.test(how) && !/no more/i.test(how)) out.least = a * (page ? 1 - slack : 1);
    else if (/\S/.test(how)) out.most = a * (page ? 1 + slack : 1);
    else Object.assign(out, { least: a * (1 - slack), most: a * (1 + slack) });
  }
  out.sources = num(new RegExp(`\\b${FIG} (?:\\w+ ){0,3}(?:sources|references|citations)\\b`, 'i').exec(s)?.[1] || 0);
  return out;
}

const CALLED = { mla: 'MLA', apa: 'APA', chicago: 'Chicago author-date' };
/**
 * All that is wrong with it, the worst first, each in a few words.
 * @param read all that was read in this job; without it quotations are not judged  @param hanging whether the list hangs, null when nobody can say
 */
function check({ text, request = '', read = '', hanging = null }) {
  const out = [], want = wanted(request), { entries } = parts(text), { cited, missing, unused } = match(text), body = parts(text).body;
  const made = read ? unread(text, read) : [];
  if (made.length) out.push(`${made.length > 1 ? `${made.length} quotations are` : 'a quotation is'} in nothing you have read (“${short(made[0])}”): quote word for word from the source or put it in your own words`);
  const gap = GAP.exec(body) || GAP.exec(entries.join('\n'));
  if (gap) out.push(`“${short(gap[0])}” is still in it`);
  if (cited.length && !entries.length) out.push('it cites sources and has no list of them');
  if (missing.length) out.push(`cited but not in the list: ${missing.slice(0, 3).map((x) => `(${x.replace(/^\(|\)$/g, '')})`).join(', ')}`);
  if (unused.length) out.push(`in the list but never cited: ${unused.slice(0, 3).map((x) => `“${x}”`).join(', ')}`);
  if (want.sources && entries.length < want.sources) out.push(`${entries.length} sources in the list, ${want.sources} were asked`);
  const styles = {};
  for (const c of cited) if (c.style) styles[c.style] = (styles[c.style] || 0) + 1;
  const used = Object.keys(styles).sort((a, b) => styles[b] - styles[a]);
  if (used.length > 1) out.push(`citations are in more than one style: ${used.map((k) => CALLED[k]).join(' and ')}`);
  else if (want.style && used.length && used[0] !== want.style) out.push(`citations are in ${CALLED[used[0]]}, not ${CALLED[want.style]}`);
  const n = count(text, { list: false });
  if (n < want.least || n > want.most) out.push(`${n} words without the list, ${want.most === Infinity ? `at least ${Math.round(want.least)}` : want.least ? `${Math.round(want.least)} to ${Math.round(want.most)}` : `at most ${Math.round(want.most)}`} were asked`);
  const twice = repeated(text);
  if (twice.length) out.push(`a paragraph stands there twice: “${twice[0]}”`);
  const sign = SIGNS.exec(text);
  if (sign) out.push(`signs of markup are left: “${short(sign[0], 30)}”`);
  const odd = entries.length > 1 && disorder(entries);
  if (odd) out.push(`the list is not in alphabetical order at “${short(odd)}”`);
  if (hanging === false && entries.length) out.push('the entries of the list have no hanging indent');
  return out;
}

// --- a reference, written out --------------------------------------------------------------------------------
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const BRIEF = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
/** 2014-12-28, 2014-12 or 2014, as { y, m, d }; anything else as it stands. */
function dateOf(s) {
  const m = /^(\d{4})(?:-(\d\d?))?(?:-(\d\d?))?$/.exec(String(s || '').trim());
  return m ? { y: m[1], m: Number(m[2]) || 0, d: Number(m[3]) || 0 } : { y: String(s || '').trim(), m: 0, d: 0 };
}
/** "Baron, Naomi S.; Lee, Ann" as [{ last, first }]; one without a comma is a body, such as an office or a company. */
const people = (s) => String(s || '').split(/\s*;\s*/).filter(Boolean).map((p) => { const [last, ...rest] = p.split(/,\s*/); return { last: last.trim(), first: rest.join(', ').trim() }; });
const turned = (p) => (p.first ? `${p.last}, ${p.first}` : p.last);
const forth = (p) => (p.first ? `${p.first.replace(/, (Jr\.|Sr\.|I{2,3}|IV)$/, '')} ${p.last}${/, (?:Jr\.|Sr\.|I{2,3}|IV)$/.exec(p.first)?.[0] || ''}` : p.last);
const initials = (p) => (p.first ? p.first.split(/\s+/).map((w) => (/^(?:Jr\.?|Sr\.?|I{2,3}|IV)$/.test(w) ? w : w.split('-').map((x) => `${x[0].toUpperCase()}.`).join('-'))).join(' ') : '');
const and = (list, word, always = false) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')}${list.length > 2 || always ? ',' : ''} ${word} ${list.at(-1)}`);
const stop = (s) => (/[.?!]["”*]*$/.test(s) ? s : `${s}.`);
const quote = (s) => `“${stop(s.replace(/[“”]/g, (c) => (c === '“' ? '‘' : '’')))}”`;
const nth = (n) => (/^\d+$/.test(n) ? `${n}${/1[123]$/.test(n) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'} ed.` : n.replace(/ ed(?:ition)?\.?$/i, '') + ' ed.');
const address = (f) => (f.doi ? `https://doi.org/${f.doi.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '')}` : f.url || '');

/** A range of pages: whole as in APA, or with a shortened end as in MLA and Chicago, which do that each in their own way. */
function pagesOf(s, style) {
  const dash = style === 'mla' ? '-' : '–';
  return String(s).replace(/(\d+)\s*[-–—]\s*(\d+)/g, (_, a, b) => {
    if (style === 'apa' || a.length !== b.length || a.length < 3 || Number(b) < Number(a)) return `${a}${dash}${b}`;
    if (style === 'mla') return `${a}${dash}${a.slice(0, -2) === b.slice(0, -2) ? b.slice(-2) : b}`;
    if (/00$/.test(a) || a.slice(0, -2) !== b.slice(0, -2)) return `${a}${dash}${b}`;
    return `${a}${dash}${/0\d$/.test(a) && b.at(-2) === '0' ? b.slice(-1) : b.slice(-2)}`;
  });
}

function mla(f) {
  const a = people(f.author), eds = people(f.editor), d = dateOf(f.date), out = [];
  const press = (s) => s.replace(/\bUniversity of ([\p{L} ]+?) Press\b/u, 'U of $1 P').replace(/\bUniversity Press\b/, 'UP');
  if (a.length) out.push(stop(a.length > 2 ? `${turned(a[0])}, et al` : a.length === 2 ? `${turned(a[0])}, and ${forth(a[1])}` : turned(a[0])));
  out.push(f.container ? quote(f.title) : stop(`*${f.title}*`));
  const rest = [f.container && `*${f.container}*`, eds.length && `edited by ${eds.length > 2 ? `${forth(eds[0])} et al.` : and(eds.map(forth), 'and')}`, f.edition && nth(f.edition), f.volume && `vol. ${f.volume}`, f.number && `no. ${f.number}`,
    f.publisher && press(f.publisher), d.y && [d.d, d.m && BRIEF[d.m - 1], d.y].filter(Boolean).join(' '), f.pages && `${/[-–,]/.test(f.pages) ? 'pp.' : 'p.'} ${pagesOf(f.pages, 'mla')}`, f.doi ? address(f) : (f.url || '').replace(/^https?:\/\//, '')].filter(Boolean);
  if (rest.length) out.push(stop(rest.join(', ').replace(/^([^*])/, (c) => c.toUpperCase()).replace(/\bet al\.,/g, 'et al.,')));
  if (f.accessed) { const v = dateOf(f.accessed); out.push(`Accessed ${[v.d, v.m && BRIEF[v.m - 1], v.y].filter(Boolean).join(' ')}.`); }
  return out.join(' ');
}

function apa(f) {
  const last = (p) => (p.first ? `${p.last}, ${initials(p)}` : p.last), flip = (p) => (p.first ? `${initials(p)} ${p.last}` : p.last);
  const a = people(f.author), eds = people(f.editor), d = dateOf(f.date), link = address(f);
  const who = !a.length ? '' : a.length > 20 ? `${a.slice(0, 19).map(last).join(', ')}, . . . ${last(a.at(-1))}` : a.length === 1 ? last(a[0]) : `${a.slice(0, -1).map(last).join(', ')}, & ${last(a.at(-1))}`;
  const kind = kindOf(f), when = d.y ? `(${d.y}${d.m && kind !== 'article' ? `, ${MONTHS[d.m - 1]}${d.d ? ` ${d.d}` : ''}` : ''}).` : '(n.d.).';
  const more = [f.edition && nth(f.edition), f.volume && kind !== 'article' && `Vol. ${f.volume}`, kind === 'chapter' && f.pages && `${/[-–,]/.test(f.pages) ? 'pp.' : 'p.'} ${pagesOf(f.pages, 'apa')}`].filter(Boolean).join(', ');
  const noted = more ? ` (${more})` : '';
  const title = kind === 'article' || kind === 'chapter' ? stop(f.title) : stop(`*${f.title}*${noted}`), out = who ? [stop(who), when, title] : [title, when];
  if (kind === 'article') out.push(stop(`*${f.container}*${f.volume ? `, *${f.volume}*${f.number ? `(${f.number})` : ''}` : f.number ? `, (${f.number})` : ''}${f.pages ? `, ${pagesOf(f.pages, 'apa')}` : ''}`));
  if (kind === 'chapter') out.push(stop(`In ${eds.length ? `${and(eds.map(flip), '&', eds.length > 2)} (${eds.length > 1 ? 'Eds.' : 'Ed.'}), ` : ''}*${f.container}*${noted}`));
  if (kind === 'web' && f.container && plain(f.container) !== plain(f.author)) out.push(stop(f.container));
  if (f.publisher && kind !== 'article' && plain(f.publisher) !== plain(f.author)) out.push(stop(f.publisher));
  if (link) { const v = dateOf(f.accessed); out.push(!d.y && f.accessed && !f.doi ? `Retrieved ${v.m ? `${MONTHS[v.m - 1]} ${v.d ? `${v.d}, ` : ''}` : ''}${v.y}, from ${link}` : link); }
  return out.join(' ');
}

const long = (d) => `${d.m ? `${MONTHS[d.m - 1]} ${d.d ? `${d.d}, ` : ''}` : ''}${d.y}`;
/** @param how 'list' for the bibliography, 'dates' for author-date, 'note' for a footnote; `edition17` with the place and the pages that the 18th leaves out */
function chicago(f, how = 'list', { edition17 = false } = {}) {
  const a = people(f.author), eds = people(f.editor), d = dateOf(f.date), kind = kindOf(f), link = address(f), note = how === 'note', most = edition17 ? 10 : 6;
  const who = !a.length ? '' : note ? (a.length > (edition17 ? 3 : 2) ? `${forth(a[0])} et al.` : and(a.map(forth), 'and')) : a.length > most ? `${[turned(a[0]), ...a.slice(1, edition17 ? 7 : 3).map(forth)].join(', ')}, et al.` : and([turned(a[0]), ...a.slice(1).map(forth)], 'and', true);
  const pub = [edition17 && f.place && `${f.place}:`, f.publisher].filter(Boolean).join(' '), by = eds.length ? and(eds.map(forth), 'and') : '', at = f.pages && pagesOf(f.pages, 'chicago'), seen = f.accessed && !d.y ? `ccessed ${long(dateOf(f.accessed))}` : '';
  const book = [f.volume && `vol. ${f.volume}`, f.edition && nth(f.edition)].filter(Boolean);
  if (note) {
    const t = kind === 'book' ? `*${f.title}*` : `“${f.title}${/[?!]$/.test(f.title) ? '' : ','}”`, start = who ? `${who}, ` : '', issue = `*${f.container}*${f.volume ? ` ${f.volume}` : ''}${f.number ? `, no. ${f.number}` : ''}`;
    if (kind === 'article') return stop(`${start}${t} ${issue}${d.y ? ` (${d.y})` : ''}${at ? `: ${at}` : ''}${link ? `, ${link}` : ''}`);
    if (kind === 'web') return stop(`${start}${t} ${[f.container || f.publisher, d.y && long(d), seen && `a${seen}`, link].filter(Boolean).join(', ')}`);
    return stop(`${start}${kind === 'chapter' ? `${t} in *${f.container}*` : t}${by ? `, ed. ${by}` : ''}${book.length ? `, ${book.join(', ')}` : ''} (${[pub, d.y].filter(Boolean).join(', ')})${at ? `, ${at}` : ''}${link ? `, ${link}` : ''}`);
  }
  const dated = how === 'dates', year = d.y || 'n.d.', t = kind === 'book' ? stop(`*${f.title}*`) : quote(f.title), out = who ? [stop(who), dated && `${year}${/\.$/.test(year) ? '' : '.'}`, t] : [t, dated && stop(year)];
  if (kind === 'article') out.push(stop(`*${f.container}*${f.volume ? ` ${f.volume}` : ''}${dated ? (f.number ? ` (${f.number})` : '') : `${f.number ? `, no. ${f.number}` : ''}${d.y ? ` (${d.y})` : ''}`}${at ? `: ${at}` : ''}`));
  else if (kind === 'web') out.push((f.container || f.publisher) && stop(f.container || f.publisher), dated ? d.m && stop(`${MONTHS[d.m - 1]}${d.d ? ` ${d.d}` : ''}`) : d.y && stop(long(d)), seen && stop(`A${seen}`));
  else out.push(kind === 'chapter' && stop(`In *${f.container}*${book.length ? `, ${book.join(', ')}` : ''}${by ? `, edited by ${by}` : ''}${edition17 && at ? `, ${at}` : ''}`), kind === 'book' && book.length && stop(book.join(', ').replace(/^./, (c) => c.toUpperCase())), stop([pub, !dated && d.y].filter(Boolean).join(', ')));
  if (link) out.push(stop(link));
  return out.filter((x) => x && x !== '.').join(' ');
}

/** What it is, by its fields where nobody says so. */
function kindOf(f) {
  if (f.type) return /chap|section|essay in/i.test(f.type) ? 'chapter' : /article|journal/i.test(f.type) ? 'article' : /web|site|page|news|blog/i.test(f.type) ? 'web' : 'book';
  if (!f.container) return f.url && !f.publisher ? 'web' : 'book';
  return f.volume || f.number ? 'article' : f.editor || f.publisher || f.pages ? 'chapter' : 'web';
}

/** How it is cited in the text. */
function inText(style, f) {
  const a = people(f.author), y = dateOf(f.date).y || 'n.d.', name = (word, most) => (!a.length ? `“${f.title.split(' ').slice(0, 4).join(' ')}”` : a.length > most ? `${a[0].last} et al.` : and(a.map((p) => p.last), word));
  if (style === 'mla') return `(${name('and', 2)}${f.pages || !f.url ? ' PAGE' : ''})`;
  if (style === 'apa') return `(${a.length ? name('&', 2) : name('&', 2).replace('”', ',”')}${a.length ? ',' : ''} ${y})`;
  return style === 'chicago-date' ? `(${name('and', 2)} ${y}, PAGE)` : chicago(f, 'note');
}

const STYLES = { mla, apa, chicago: (f) => chicago(f), 'chicago-date': (f) => chicago(f, 'dates'), chicago17: (f) => chicago(f, 'list', { edition17: true }) };
const HEADING = { mla: 'Works Cited', apa: 'References', chicago: 'Bibliography', chicago17: 'Bibliography', 'chicago-date': 'References' };
/** A reference with *italics*, as `write` takes it. @param style a key of STYLES */
function cite(style, fields) {
  if (!STYLES[style]) throw new Error(`the style is one of ${Object.keys(STYLES).join(', ')}`);
  if (!fields.title) throw new Error('a reference needs at least a title');
  return STYLES[style]({ ...fields });
}
/** Lines in the order of the alphabet, as every one of these styles wants them. */
const inOrder = (lines) => [...lines].sort((a, b) => { const k = (l) => plain(l.replace(/^["“*]+(?:the|an?) /i, '')); return k(a) < k(b) ? -1 : 1; });

/** Entries of a list of sources hang: the first line stands out. Google Docs and Word take that from what is pasted. */
function hang(html) {
  const at = html.search(/<h([1-6])>(?:Works? Cited|References?|Reference List|Bibliography)<\/h\1>/i);
  if (at < 0) return html;
  const end = html.slice(at + 4).search(/<h[1-6]>/), cut = end < 0 ? html.length : at + 4 + end;
  return html.slice(0, at) + html.slice(at, cut).replace(/<p>/g, '<p style="margin-left:36pt;text-indent:-36pt">') + html.slice(cut);
}

// --- once before the job is over ---------------------------------------------------------------------------------
const PAPER = /\b(?:essays?|(?:research|term|seminar|position|history|english|college|school|academic) papers?|(?:write|draft|finish)\b.{0,40}\bpaper|thesis|dissertation|literature review|book report|lab report|(?:mla|apa|chicago)(?: \w+)? (?:style|format|citations?))\b/i;
const looked = new WeakSet(); // jobs that were looked at, by their trail
const LEAST = 120; // words below which it is no essay yet

/** @param written what he has put into the document in this job  @param whole () => { text, html } of the document, as it is now, or null */
async function beforeDone(bob, { written, whole }) {
  const request = `${bob.request || ''} ${bob.wish || ''}`;
  if (!bob.trail || looked.has(bob.trail) || !PAPER.test(request) || count(written) < LEAST) return;
  looked.add(bob.trail);
  const now = await whole(), text = now?.text && count(now.text) >= LEAST ? now.text : written, list = now?.html && now.html.slice(now.html.search(/>\s*(?:Works? Cited|References?|Bibliography)\s*</i));
  const wrong = check({ text, request: bob.request || bob.wish, read: bob.ledger?.known?.read || '', hanging: list ? /text-indent:\s*-/.test(list) : null });
  if (wrong.length) throw Object.assign(new Error(`Not said to the user yet. The paper was checked: ${wrong.slice(0, 5).join('; ')}. Put right what is so; if something is meant like that, repeat the done.`), { pushedBack: true });
}

module.exports = { count, parts, citations, match, quotations, unread, repeated, disorder, wanted, check, cite, chicago, inText, kindOf, inOrder, hang, beforeDone, HEADING, STYLES, PAPER };
