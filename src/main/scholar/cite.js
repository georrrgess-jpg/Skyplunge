'use strict';
// Citations and lists of references, made on this PC from CSL-JSON: APA 7, MLA 9, Chicago (author and date, or notes), IEEE,
// Harvard (Cite Them Right) and Vancouver. Compared with the open reference styles, see test/scholar-cite.test.js.
//
//   cite(work, 'apa')               { text, html, inText, inHtml }: the entry, and what stands in the text (or in the footnote)
//   bibliography(works, 'ieee')     { text, html, items: [{ work, text, html, inText }] } in the order of that style
//   styleOf('in Chicago style')     'chicago', or ''
//
// Titles keep the capitals they have in APA, IEEE, Harvard and Vancouver: nobody can tell a name from a noun by its look.
const { MONTHS, bare, smart, people, lastFirst, firstLast, short, join, titled, it, quoted, single, stop, sentences, when, pages, edition, doiOf } = require('./words');

const NAMES = { apa: 'APA', mla: 'MLA', chicago: 'Chicago', notes: 'Chicago with notes', ieee: 'IEEE', harvard: 'Harvard', vancouver: 'Vancouver' };
const WAYS = [['notes', /\bchicago\b.{0,16}\b(?:foot ?)?notes?\b|\b(?:foot ?)?notes?\b.{0,16}\bchicago\b|\bturabian\b/i], ['chicago', /\bchicago\b/i], ['apa', /\bAPA\b|\ba\.? ?p\.? ?a\.?(?= (?:7|style|format)|$)/i], ['mla', /\bMLA\b/i], ['ieee', /\bIEEE\b|\bi triple e\b/i], ['harvard', /\bharvard\b/i], ['vancouver', /\bvancouver\b/i]];
const styleOf = (s) => WAYS.find(([, re]) => re.test(String(s || '')))?.[0] || '';
const NUMBERED = new Set(['ieee', 'vancouver']);

const ALIAS = { 'journal-article': 'article-journal', 'proceedings-article': 'paper-conference', 'book-chapter': 'chapter', monograph: 'book', 'posted-content': 'article', dissertation: 'thesis', 'edited-book': 'book', 'reference-book': 'book', 'entry-encyclopedia': 'chapter', 'entry-dictionary': 'chapter', 'post-weblog': 'webpage', post: 'webpage', software: 'dataset', 'article-magazine': 'article-newspaper' };
/** Everything that a style needs to know about a work, made ready once. */
function read(w) {
  const type = ALIAS[w.type] || w.type || 'article', d = when(w.issued), doi = doiOf(w.DOI), seen = when(w.accessed);
  const authors = people(w.author), editors = people(w.editor), lead = authors.length ? authors : /^(?:book|report|thesis)$/.test(type) ? editors : [];
  return {
    w, type, d, doi, seen, authors, editors, lead, edits: !authors.length && lead.length > 0, title: smart(w.title), box: smart(w['container-title']),
    volume: smart(w.volume), issue: smart(w.issue), page: w.page || w['article-number'] || '', edition: smart(w.edition), publisher: smart(w.publisher), place: smart(w['publisher-place']),
    genre: smart(w.genre), number: smart(w.number), version: smart(w.version), link: doi ? `https://doi.org/${doi}` : w.URL || '', url: w.URL || '', suffix: w.suffix || '',
    alone: /^(?:book|report|thesis)$/.test(type) || !w['container-title'], journal: type === 'article-journal', news: type === 'article-newspaper', web: type === 'webpage',
  };
}
const full = (d, sep = ', ') => (d.year ? [d.month ? `${MONTHS[d.month - 1]}${d.day ? ` ${d.day}` : ''}` : '', d.year].filter(Boolean).join(d.month && !d.day ? ' ' : sep) : '');
const monthDay = (d) => (d.month ? `${MONTHS[d.month - 1]}${d.day ? ` ${d.day}` : ''}` : '');
const brief = (n, long = 4) => (MONTHS[n - 1] && MONTHS[n - 1].length > long ? `${MONTHS[n - 1].slice(0, 3)}.` : MONTHS[n - 1] || '');
const mlaMonth = (n) => (n === 9 ? 'Sept.' : brief(n));
const lowerFirst = (s) => (/^\p{Lu}\p{Ll}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const upperFirst = (s) => (s && !/^\p{Ll}+\p{Lu}/u.test(s) ? s[0].toUpperCase() + s.slice(1) : s || '');
const count = (s, one, many) => (/[–,]/.test(s) ? many : one);
const isNo = (s) => /^[\d.-]+[a-z]?$/i.test(s);
// Chicago names the month where no issue tells which part of the year it was, and says so when there is no volume yet.
const season = (x) => (x.journal && !x.issue && x.volume && x.d.month ? `${MONTHS[x.d.month - 1]} ` : '');
const early = (x) => x.journal && !x.volume && !x.issue && !x.page && !!x.doi;
const place = (x) => [x.place, x.publisher].filter(Boolean).join(': ');

const S = {
  apa: {
    entry(x) {
      const how = {}, all = x.lead.map((n) => lastFirst(n, how)), day = x.web || x.news || x.type === 'article';
      const who = all.length > 20 ? `${all.slice(0, 19).join(', ')}, … ${all.at(-1)}` : join(all, ', &amp; ', ', &amp; ');
      const by = x.edits ? `${who} (${x.lead.length > 1 ? 'Eds.' : 'Ed.'})` : who, year = x.d.year ? `${x.d.year}${x.suffix}` : `n.d.${x.suffix && `-${x.suffix}`}`;
      const date = `(${year}${(x.web || x.news) && day && x.d.month ? `, ${monthDay(x.d)}` : ''})`;
      const series = (x.journal || x.news || x.type === 'paper-conference') && x.box;
      const bookish = x.type === 'chapter' || (x.type === 'paper-conference' && x.box && x.editors.length && x.authors.length);
      const inBrackets = [], after = [];
      if (x.type === 'report' && x.number) after.push(x.genre ? `${titled(x.genre)} No. ${x.number}` : isNo(x.number) ? `No. ${x.number}` : x.number);
      if (x.type === 'article' && x.number) after.push(x.number);
      if (x.version) after.push(`Version ${x.version}`);
      if (x.edition && !bookish) after.push(edition(x.edition));
      if (x.type === 'book' && x.volume) after.push(`Vol. ${x.volume}`);
      if (x.type === 'thesis') inBrackets.push([x.genre || 'Thesis', x.link && x.publisher].filter(Boolean).join(', '));
      if (x.type === 'dataset') inBrackets.push(x.w.type === 'software' ? 'Computer software' : 'Data set');
      const name = series || bookish ? x.title : it(x.title), title = [name, after.length && `(${after.join('; ')})`, inBrackets.length && `[${inBrackets[0]}]`].filter(Boolean).join(' ');
      let where = '';
      if (bookish) {
        const eds = join(x.editors.map((n) => firstLast(n, how)), ', &amp; ', ' &amp; '), p = pages(x.page), more = [edition(x.edition), x.volume && `Vol. ${x.volume}`, p && `${count(p, 'p.', 'pp.')} ${p}`].filter(Boolean).join(', ');
        where = sentences(`In ${eds ? `${eds} (${x.editors.length > 1 ? 'Eds.' : 'Ed.'}), ` : ''}${it(x.box)}${more && ` (${more})`}`, x.publisher);
      } else if (series) where = stop([it(titled(x.box, x.w)), (x.volume || x.issue) && `${it(x.volume)}${x.issue ? `(${x.issue})` : ''}`, pages(x.page)].filter(Boolean).join(', '));
      else if (x.type === 'thesis') where = x.link ? '' : stop(x.publisher);
      else if (x.web) where = stop(x.box);
      else where = stop(x.publisher);
      const link = !x.link ? '' : x.web && !x.d.year && x.seen.year ? `Retrieved ${full(x.seen)}, from ${x.link}` : x.link;
      return [who ? `${stop(by)} ${date}. ${stop(title)}` : `${stop(title)} ${date}.`, where, link].filter(Boolean).join(' ');
    },
    inText: (x) => `(${party(x, ' &amp; ', 3, false)}, ${x.d.year ? `${x.d.year}${x.suffix}` : `n.d.${x.suffix && `-${x.suffix}`}`})`.replace(/”, /, ',” '),
  },

  mla: {
    entry(x) {
      const n = x.lead, who = !n.length ? '' : n.length > 2 ? `${lastFirst(n[0])}, et al.` : [lastFirst(n[0]), ...n.slice(1).map((y) => firstLast(y))].join(', and ');
      const by = x.edits ? `${who.replace(/, et al\.$/, ', et al.')}, editor${n.length > 1 ? 's' : ''}` : who, t = titled(x.title, x.w), standalone = /^(?:book|report|thesis)$/.test(x.type) || (x.web && !x.box);
      const title = standalone ? it(t) : quoted(t), at = x.d, p = pages(x.page, 'two');
      const date = !at.year ? '' : /^(?:thesis|book|chapter|paper-conference)$/.test(x.type) || !at.month ? String(at.year) : x.journal || !at.day ? `${mlaMonth(at.month)} ${at.year}` : `${at.day} ${mlaMonth(at.month)} ${at.year}`;
      const link = x.link, seen = link && !at.year && x.seen.year ? `Accessed ${x.seen.day ? `${x.seen.day} ` : ''}${x.seen.month ? `${mlaMonth(x.seen.month)} ` : ''}${x.seen.year}` : '';
      if (x.type === 'thesis') return sentences(by, title, [date, link].filter(Boolean).join(', '), [x.publisher, x.genre || 'Thesis'].filter(Boolean).join(', '), seen);
      const eds = x.box && x.authors.length && x.editors.length ? `edited by ${x.editors.length > 2 ? `${firstLast(x.editors[0])} et al.` : join(x.editors.map((e) => firstLast(e)))}` : '';
      const num = x.type === 'report' && x.number ? (x.genre ? `${x.genre} no. ${x.number}` : isNo(x.number) ? `no. ${x.number}` : x.number) : x.type === 'article' ? x.number : '';
      const serial = x.journal || x.news || x.type === 'paper-conference', rest = [it(titled(x.box, x.w)), eds, x.version && `version ${x.version}`, edition(x.edition), x.volume && `vol. ${x.volume}`, x.issue && `no. ${x.issue}`, num, !(serial && (x.volume || x.journal || x.news)) && !(x.web && x.publisher === x.box) && x.publisher, date, p && `${count(p, 'p.', 'pp.')} ${p}`, link].filter(Boolean).join(', ');
      return sentences(by, title, x.box ? rest : /^(?:arxiv\b|doi:|\w+:\/\/)/i.test(rest) ? rest : upperFirst(rest), seen);
    },
    inText: (x) => `(${party(x, ' and ', 3, true)})`,
  },

  chicago: {
    entry(x, notes = false) {
      const paper = x.news && !x.lead.length && x.box ? it(titled(x.box, x.w)) : '', n = x.lead, all = n.map((y, i) => (i ? firstLast(y) : lastFirst(y, null, { low: true }))), many = n.length > 6;
      const who = paper || (many ? `${all.slice(0, 3).join(', ')}, et al.` : join(all, ', and ', ', and ')), by = x.edits ? `${who}, ed${n.length > 1 ? 's' : ''}.` : who, t = titled(x.title, x.w);
      const title = x.type === 'book' || x.type === 'report' ? it(t) : quoted(t), p = pages(x.page, 'chicago'), at = x.d, year = at.year ? `${at.year}${x.suffix}` : 'n.d.', link = x.link;
      const seen = link && !at.year && x.seen.year ? `Accessed ${full(x.seen)}` : '', y = (s) => (notes ? [s, year].filter(Boolean).join(', ') : s);
      const body = [];
      if (x.journal || (x.type === 'paper-conference' && x.volume)) {
        const box = it(titled(x.box, x.w)), pp = p && `: ${p}`;
        if (early(x)) body.push(`${box}, ahead of print${at.month ? `, ${notes ? full(at) : monthDay(at)}` : notes ? `, ${year}` : ''}`);
        else body.push(notes ? `${[box, [x.volume, x.issue && `no. ${x.issue}`].filter(Boolean).join(', ')].filter(Boolean).join(x.volume ? ' ' : ', ')} (${season(x)}${year})${pp}`
          : `${[box, x.volume, x.issue ? (x.volume ? `(${x.issue})` : `, no. ${x.issue}`) : season(x) && x.volume && `(${season(x).trim()})`].filter(Boolean).join(' ').replace(' ,', ',')}${pp}`);
      } else if (x.news && paper) body.push(notes ? full(at) : monthDay(at));
      else if (x.news) body.push(notes ? [it(titled(x.box, x.w)), full(at)].filter(Boolean).join(', ') : [it(titled(x.box, x.w)), monthDay(at)].filter(Boolean).join(', '));
      else if (x.type === 'chapter' || (x.type === 'paper-conference' && x.box)) {
        const eds = x.editors.length ? `edited by ${x.editors.length > 6 ? `${x.editors.slice(0, 3).map((e) => firstLast(e)).join(', ')}, et al.` : join(x.editors.map((e) => firstLast(e)))}` : '';
        body.push([`In ${it(titled(x.box, x.w))}`, edition(x.edition), x.volume && `vol. ${x.volume}`, eds].filter(Boolean).join(', '), y(x.publisher));
      } else if (x.type === 'thesis') body.push(y([x.genre || 'Thesis', x.publisher].filter(Boolean).join(', ')));
      else if (x.type === 'article') body.push(x.number, ['Preprint', x.publisher || x.box, notes ? full(at) : monthDay(at)].filter(Boolean).join(', '));
      else if (x.web) body.push(notes ? [x.box, at.year ? full(at) : ''].filter(Boolean).join(', ') : [x.box, monthDay(at)].filter(Boolean).join(', '));
      else if (x.type === 'report') body.push(x.number && (x.genre ? `${titled(x.genre)} No. ${x.number}` : isNo(x.number) ? `No. ${x.number}` : x.number), y(x.publisher));
      else body.push(edition(x.edition), x.type === 'book' && x.volume && `Vol. ${x.volume}`, x.version && `Version ${x.version}`, y(x.publisher));
      return sentences(by || (notes ? '' : title), notes ? '' : year, by || notes ? title : '', ...body, seen, link);
    },
    inText: (x) => (x.d.year ? `(${x.news && !x.lead.length && x.box ? it(titled(x.box, x.w)) : party(x, ' and ', 3, true, true)} ${x.d.year}${x.suffix})` : `(${party(x, ' and ', 3, true, true)}, n.d.)`.replace(/”, /, ',” ')),
  },

  notes: {
    entry: (x) => S.chicago.entry(x, true),
    inText(x) {
      const n = x.lead, who = n.length > 2 ? `${firstLast(n[0])} et al.` : join(n.map((y) => firstLast(y))), by = x.edits ? `${who}, ed${n.length > 1 ? 's' : ''}.` : who, t = titled(x.title, x.w), at = x.d, year = at.year || 'n.d.';
      const title = x.type === 'book' || x.type === 'report' ? it(t) : quoted(t), p = pages(x.page, 'chicago'), pub = (...s) => `(${[...s, x.publisher, year].filter(Boolean).join(', ')})`;
      const seen = x.link && !at.year && x.seen.year ? `accessed ${full(x.seen)}` : '';
      let mid = [], tail = '';
      if (early(x) && x.journal) mid = [it(titled(x.box, x.w)), `ahead of print, ${at.month ? full(at) : year}`];
      else if (x.journal || (x.type === 'paper-conference' && x.volume)) mid = [`${[it(titled(x.box, x.w)), [x.volume, x.issue && `no. ${x.issue}`].filter(Boolean).join(', ')].filter(Boolean).join(x.volume ? ' ' : ', ')} (${season(x)}${year})${p && `: ${p}`}`];
      else if (x.news) mid = [it(titled(x.box, x.w)), full(at)];
      else if (x.type === 'chapter' || (x.type === 'paper-conference' && x.box)) {
        mid = [`in ${it(titled(x.box, x.w))}`, edition(x.edition), x.volume && `vol. ${x.volume}`, x.editors.length && `ed. ${x.editors.length > 2 ? `${firstLast(x.editors[0])} et al.` : join(x.editors.map((e) => firstLast(e)))}`];
        tail = pub();
      } else if (x.type === 'thesis') tail = pub(x.genre || 'Thesis');
      else if (x.type === 'article') mid = [x.number, 'preprint', x.publisher || x.box, full(at)];
      else if (x.web) mid = [x.box, full(at)];
      else if (x.type === 'report') { mid = [x.number && (x.genre ? `${x.genre} no. ${x.number}` : isNo(x.number) ? `no. ${x.number}` : x.number)]; tail = pub(); }
      else if (x.type === 'book') { mid = [edition(x.edition), x.volume && `vol. ${x.volume}`]; tail = pub(); }
      else mid = [x.version && `version ${x.version}`, x.publisher, year];
      const list = [by, title, ...mid].filter(Boolean), head = list.map((s, i) => (i === list.length - 1 ? s : stop(s, ','))).join(' ');
      const whole = [tail ? `${head} ${tail}` : head, seen, x.link].filter(Boolean);
      return stop(whole.map((s, i) => (i < whole.length - 1 ? stop(s, ',') : s)).join(' '));
    },
  },

  ieee: {
    entry(x) {
      const how = {}, n = x.lead, all = n.map((y) => firstLast(y, how)), who = n.length > 6 ? `${all[0]} <i>et al.</i>` : join(all), by = x.edits ? `${who}, Ed${n.length > 1 ? 's' : ''}.` : who;
      const at = x.d, mon = at.month ? (at.month === 9 ? 'Sep.' : at.month === 5 ? 'May' : `${MONTHS[at.month - 1].slice(0, 3)}.`) : '', p = pages(x.page), pp = p && `${count(p, 'p.', 'pp.')} ${p}`, two = (d) => String(d).padStart(2, '0');
      const date = !at.year ? '' : [mon && (at.day && (x.news || x.type === 'article') ? `${mon} ${two(at.day)}` : mon), at.year].filter(Boolean).join(at.day && (x.news || x.type === 'article') ? ', ' : ' ');
      const online = !x.doi && x.url ? (x.web && x.seen.year ? `Accessed: ${[x.seen.month ? `${x.seen.month === 9 ? 'Sep.' : brief(x.seen.month, 3)} ${x.seen.day ? two(x.seen.day) : ''}`.trim() : '', x.seen.year].filter(Boolean).join(', ')}. ` : '') + `[Online]. Available: ${x.url}` : '';
      const commas = (list) => list.filter(Boolean).map((s, i, a) => (i < a.length - 1 ? stop(s, ',') : s)).join(' '), ends = (s) => [stop(s), online].filter(Boolean).join(' ');
      if (x.type === 'book') return ends([stop([stop(by, ','), it(x.title)].filter(Boolean).join(' ') + (x.volume ? `, vol. ${x.volume}` : '') + (x.edition ? `, ${edition(x.edition)}` : '')), [place(x), at.year].filter(Boolean).join(', ')].filter(Boolean).join(' ') + (x.doi ? `. doi: ${x.doi}` : ''));
      if (x.type === 'chapter' || (x.type === 'paper-conference' && x.box)) {
        const eds = x.editors.length ? `${x.editors.length > 6 ? `${firstLast(x.editors[0], how)} <i>et al.</i>` : join(x.editors.map((e) => firstLast(e, how)))}, Ed${x.editors.length > 1 ? 's' : ''}.` : '', chapter = x.type === 'chapter';
        return ends(commas([by, quoted(x.title), `in ${it(x.box)}`, edition(x.edition), chapter && x.volume && `vol. ${x.volume}`, eds, chapter ? place(x) : [x.place, x.publisher].filter(Boolean).join(': '), chapter ? at.year && String(at.year) : date, pp]) + (x.doi ? `. doi: ${x.doi}` : ''));
      }
      if (x.type === 'thesis') return ends(commas([by, quoted(x.title), x.genre || 'Thesis', x.publisher, x.place, at.year && String(at.year)]) + (x.doi ? `. doi: ${x.doi}` : ''));
      if (x.type === 'report') return ends(commas([by, quoted(x.title), x.publisher, x.place, [x.genre, x.number].filter(Boolean).join(' '), date]) + (x.doi ? `. doi: ${x.doi}` : ''));
      if (x.type === 'article') return ends(commas([by, quoted(x.title), date, [it(x.publisher || x.box), x.number].filter(Boolean).join(': ')]) + (x.doi ? `. doi: ${x.doi}` : ''));
      if (x.type === 'dataset') return ends([stop(commas([by, quoted(x.title)])), [x.publisher, date].filter(Boolean).join(', ')].filter(Boolean).join(' ') + (x.doi ? `. doi: ${x.doi}` : ''));
      if (x.web) return ends(commas([by, quoted(x.title), x.box]));
      return ends(commas([by, quoted(x.title), it(x.box), x.volume && `vol. ${x.volume}`, x.issue && `no. ${x.issue}`, pp, date, x.doi && `doi: ${x.doi}`]));
    },
    inText: (x, n = 1) => `[${n}]`,
  },

  harvard: {
    entry(x) {
      const how = { gap: '' }, n = x.lead, all = n.map((y) => lastFirst(y, how)), who = n.length > 3 ? `${all[0]} <i>et al.</i>` : join(all, ' and '), by = x.edits ? `${who} (ed${n.length > 1 ? 's' : ''})` : who;
      const at = x.d, year = `(${at.year ? `${at.year}${x.suffix}` : 'no date'})`, p = pages(x.page), pp = p && `${count(p, 'p.', 'pp.')} ${p}`, uk = (s) => stop(s, '.', { inside: false });
      const inside = /^(?:article-journal|article-newspaper|chapter|paper-conference|article|dataset)$/.test(x.type), title = inside ? single(x.title) : it(x.title), serial = (x.journal || x.news) && x.box;
      const issue = `${x.volume}${x.issue ? `(${x.issue})` : ''}`, house = place(x), body = [];
      let head;
      if (!who && serial) head = [`${it(x.box)} ${year} ${title}`, issue, x.news && at.day && `${at.day} ${MONTHS[at.month - 1]}`, pp].filter(Boolean).join(', ');
      else {
        const start = who ? `${by} ${year} ${title}` : `${title} ${year}`;
        if (serial) head = [start, it(x.box), issue, x.news && at.month && `${at.day || ''} ${MONTHS[at.month - 1]}`.trim(), pp].filter(Boolean).join(', ');
        else if (x.type === 'chapter' || (x.type === 'paper-conference' && x.editors.length && x.box)) {
          const eds = join(x.editors.map((e) => firstLast(e, how)), ' and ');
          head = `${start}, in ${eds ? `${eds} (ed${x.editors.length > 1 ? 's' : ''}${x.editors.length > 1 ? '' : '.'}) ` : ''}${it(x.box)}`;
          body.push(edition(x.edition, 'edn'), [house, pp].filter(Boolean).join(', '));
        } else if (x.type === 'paper-conference') { head = [start, it(x.box)].filter(Boolean).join(', '); body.push([house, pp].filter(Boolean).join(', ')); }
        else if (x.type === 'article') { head = `${start} [Preprint]`; body.push(x.publisher || x.box); }
        else if (x.web) head = [start, it(x.box)].filter(Boolean).join(', ');
        else { head = start; body.push(edition(x.edition, 'edn'), x.type === 'thesis' && (x.genre || 'Thesis'), x.type === 'report' && [x.genre, x.number].filter(Boolean).join(' '), x.type === 'thesis' ? x.publisher : house); }
      }
      if (x.link) body.push(`Available at: ${x.link}${x.seen.year && !x.doi ? ` (Accessed: ${full2(x.seen)})` : ''}`);
      return [head, ...body].filter(Boolean).map(uk).join(' ');
    },
    inText(x) {
      const n = x.lead, year = x.d.year ? `${x.d.year}${x.suffix}` : 'no date';
      if (!n.length) return `(${(x.journal || x.news) && x.box ? it(x.box) : /^(?:chapter|paper-conference|article|dataset)$/.test(x.type) ? single(x.title) : it(x.title)}, ${year})`;
      return `(${n.length > 3 ? `${short(n[0])} <i>et al.</i>` : join(n.map(short), ' and ')}, ${year})`;
    },
  },

  vancouver: {
    entry(x) {
      const how = { dot: '', gap: '', hyphen: '' }, one = (y) => lastFirst(y, how, { comma: '', suffix: ' ' }), list = (l) => (l.length > 6 ? `${l.slice(0, 6).map(one).join(', ')}, et al.` : l.map(one).join(', '));
      const by = x.lead.length ? `${list(x.lead)}${x.edits ? `, editor${x.lead.length > 1 ? 's' : ''}` : ''}` : '', at = x.d, p = pages(x.page, 'one'), mon = at.month ? MONTHS[at.month - 1].slice(0, 3) : '';
      const day = [at.year, mon, at.day].filter(Boolean).join(' '), net = !x.doi && x.url ? ' [Internet]' : x.doi && x.url && x.type === 'article' ? ' [Internet]' : '', seen = net && x.seen.year ? `[cited ${[x.seen.year, x.seen.month && MONTHS[x.seen.month - 1].slice(0, 3), x.seen.day].filter(Boolean).join(' ')}]` : '';
      const link = [net && `Available from: ${x.url}`, x.doi && `doi:${x.doi}`].filter(Boolean).join(' '), house = (d) => [place(x), d].filter(Boolean).join('; '), end = (...s) => [sentences(...s), link].filter(Boolean).join(' ');
      if (x.journal || x.news) return end(by, x.title, `${x.box}${net}`, `${day}${seen && ` ${seen}`}${x.volume || x.issue ? `${day && ';'}${x.volume}${x.issue ? `(${x.issue})` : ''}` : ''}${p && `${day || x.volume ? ':' : ''}${p}`}`);
      if (x.type === 'chapter' || (x.type === 'paper-conference' && x.box)) return end(by, x.title, `In: ${x.editors.length ? `${list(x.editors)}, editor${x.editors.length > 1 ? 's' : ''}. ` : ''}${x.box}${net}`, edition(x.edition), house(at.year), p && `p. ${p}`);
      if (x.web) return x.box ? end(by, `${x.box}${net}`, [at.year, seen].filter(Boolean).join(' '), x.title) : end(by, `${x.title}${net}`, [at.year, seen].filter(Boolean).join(' '));
      if (x.type === 'report') return end(by, `${x.title}${x.genre ? ` [${x.genre}]` : ''}${net}`, house([at.year, mon].filter(Boolean).join(' ')), x.number && `${x.genre || 'Report'} no.: ${x.number}`);
      return end(by, `${x.title}${x.type === 'thesis' ? ` [${x.genre || 'Thesis'}]` : ''}${net}`, edition(x.edition), house(at.year), '');
    },
    inText: (x, n = 1) => `(${n})`,
  },
};
const full2 = (d) => [d.day, d.month && MONTHS[d.month - 1], d.year].filter(Boolean).join(' ');

/** Who it is by, in the text; without a name its title stands there. */
function party(x, and, from, plain, chicago) {
  const n = x.lead;
  if (n.length) return n.length >= from ? `${short(n[0])} et al.` : join(n.map(short), and, and);
  const t = titled(x.title, x.w), part = /^(?:article-journal|article-newspaper|chapter|paper-conference)$/.test(x.type) || (x.web && (x.box || chicago)) || (plain && /^(?:article|dataset)$/.test(x.type));
  return part ? quoted(t) : it(t);
}

const finish = (s) => {
  const html = s.replace(/&amp;/g, '&').replace(/&/g, '&amp;').replace(/<(?!\/?(?:i|b|sub|sup)>)/g, '&lt;').replace(/\s+/g, ' ').trim();
  return { html, text: bare(html).replace(/&lt;/g, '<').replace(/&amp;/g, '&') };
};
/** @param n the number of the work in a list, for the styles that count  @returns { text, html, inText, inHtml } */
function cite(work, style = 'apa', n = 1) {
  const how = S[style];
  if (!how) throw new Error(`I don’t know that style. I can do ${Object.values(NAMES).join(', ')}.`);
  const x = read(work), entry = finish(how.entry(x)), inside = finish(how.inText(x, n));
  return { ...entry, inText: inside.text, inHtml: inside.html };
}

const sortKey = (w) => { const x = read(w); return [x.lead.map((n) => `${n.literal || `${n.family} ${n.given}`}`).join(' ') || bare(x.title).replace(/^(?:the|an?) /i, ''), x.d.year || 9999, bare(x.title)]; };
/** The list of references, in the order of that style; two works of one author and year get their letters. */
function bibliography(works, style = 'apa') {
  let list = works.map((w) => ({ ...w }));
  if (!NUMBERED.has(style)) {
    const by = new Map(list.map((w) => [w, sortKey(w)]));
    list.sort((a, b) => { const p = by.get(a), q = by.get(b); return p[0].localeCompare(q[0], 'en') || p[1] - q[1] || p[2].localeCompare(q[2], 'en'); });
    if (style !== 'mla' && style !== 'notes') {
      const same = new Map();
      for (const w of list) { const k = cite({ ...w, suffix: '' }, style).inText; same.set(k, [...(same.get(k) || []), w]); }
      for (const group of same.values()) if (group.length > 1) group.forEach((w, i) => (w.suffix = String.fromCharCode(97 + (i % 26))));
    }
  }
  const items = list.map((work, i) => ({ work, ...cite(work, style, i + 1) })), lead = (i) => (style === 'ieee' ? `[${i + 1}] ` : style === 'vancouver' ? `${i + 1}. ` : '');
  return { style, name: NAMES[style], items, text: items.map((x, i) => lead(i) + x.text).join('\n'), html: items.map((x, i) => `<p>${lead(i)}${x.html}</p>`).join('\n') };
}

module.exports = { cite, bibliography, styleOf, NAMES };
