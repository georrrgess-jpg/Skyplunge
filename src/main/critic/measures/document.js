'use strict';
// What can be counted in a document: its length against what was asked for, pages that are nearly empty, facts, prices and
// addresses that nobody gave, quotations from nowhere, empty phrases. The sums need no look: Bob reckons them himself.
const { plain, amount } = require('../../craft/document/build');
const facts = require('../facts');

const cut = (s, n = 60) => (s.length > n ? `${s.slice(0, n)}…` : s);
const letters = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
const VAGUE = /^(?:introduction|overview|results?|background|conclusions?|discussion|summary|main part|general)$/i, SAMPLE = /\b(?:example|sample|made[- ]up|fictional|invented|dummy|template|placeholder)\b/i;

function measure({ request = '', known: before = '', given = '', made, source = '', ready = {} }) {
  const { doc: d, laid, want = {} } = made || {}, out = [], add = (what, fix = '', grave = false, at = '') => out.push({ what, fix, grave, ...(at && { at }) });
  if (!d?.blocks) return out;
  const { type, blocks } = d, known = [request, before, given, ready.given].filter(Boolean).join('\n'), all = letters(known), body = blocks.map((b) => [b.text, ...(b.paras || []), ...(b.items || []).flatMap((i) => [i.parts.join(' '), ...i.under.map((u) => u.parts.join(' '))])].filter(Boolean).join('\n')).join('\n'), words = (plain(body).match(/\p{L}{2,}/gu) || []).length;
  // --- length ---
  if (laid) {
    const { pages, last } = laid, most = want.pages || { letter: 1, cv: 2, programme: 2 }[type] || 0;
    if (most && pages > most) add(`It has ${pages} pages, ${want.pages ? `${want.pages} ${want.pages === 1 ? 'was' : 'were'} asked for` : `a ${type === 'cv' ? 'CV' : type} has ${most} at most`}`, 'Leave out what matters least', true);
    if (want.least > 1 && pages < want.least) add(`It has ${pages} page${pages === 1 ? '' : 's'}, ${want.least} were asked for`, 'Say more where it is thin: an example, a chart, what follows from it', true);
    else if (want.least > 1 && pages === want.least && last < 0.3) add(`The last page is nearly empty`, 'Fill it at least by half', pages === 2);
    else if (pages > 1 && last < 0.16 && !['agreement', 'form'].includes(type)) add('Only a few lines stand on the last page', 'Shorten the text so that they fit on the page before, or say more');
    if (pages === 1 && last < 0.4 && !['letter', 'invoice', 'quote', 'receipt', 'plain', 'form'].includes(type)) add('More than half of the page is empty', 'Say more, or add a block that helps: figures, steps, a picture', last < 0.28);
  }
  const said = /\b(\d{2,5})[- ]words?\b/i.exec(request);
  if (said && Math.abs(words - said[1]) > said[1] * 0.2) add(`It has about ${words} words, ${said[1]} were asked for`, 'Bring it to that length', Math.abs(words - said[1]) > said[1] * 0.4);
  // --- what nobody gave ---
  const closed = source.replace(/\[\[.*?\]\]/g, ''); // what is left open is not invented
  if (!SAMPLE.test(known)) {
    for (const m of closed.matchAll(/[\w.+-]+@[\w-]+\.\w{2,}|\b[A-Z]{2}\d{2}(?: ?[\dA-Z]{4}){3,7}(?: ?[\dA-Z]{1,3})?\b|(?<![\d.,-])(?:\+|00|0)\d[\d /()-]{7,}\d/g)) if (!all.includes(letters(m[0]))) add(`Nobody gave this: ${m[0]}`, 'Write [[…]] in its place', true);
    for (const b of blocks.filter((x) => x.kind === 'items')) {
      // Said in words it counts as well, and so does what follows from it, such as a price with ten percent off.
      const lone = pricesOf(source, b).filter((v) => v !== null && v !== 0 && !facts.follows(v, known));
      if (lone.length) add(`Prices that nobody gave: ${[...new Set(lone)].slice(0, 4).join(', ')}`, 'Write [[price]] there; the sum stays open until it is known', true);
    }
    for (const b of blocks.filter((x) => x.kind === 'cite')) { const t = b.paras.filter((p) => !/^[—–-]/.test(p)).join(' '); if (b.paras.some((p) => /^[—–-]\s*\p{Lu}/u.test(p)) && !all.includes(letters(t).slice(0, 40)) && !/\bproverb|saying\b/i.test(b.paras.at(-1))) add(`Has anybody said this? “${cut(plain(t))}”`, 'Only words that they gave or that are well known; otherwise say it without a name'); }
  }
  if (type === 'cv') {
    const years = [...new Set([...closed.matchAll(/\b(?:19|20)\d\d\b/g)].map((m) => m[0]))].filter((y) => !known.includes(y) && !facts.numbers(known).includes(Number(y)));
    if (years.length && !SAMPLE.test(known)) add(`Years that nobody gave: ${years.slice(0, 4).join(', ')}`, 'Write [[year]] there', true);
  }
  // --- how it is written ---
  if (d.gaps.length > (type === 'cv' || type === 'agreement' ? 22 : 12)) add(`${d.gaps.length} different places are left open`, 'Leave open only what nobody but them can know, and what the reader needs');
  const phrases = /\b(?:delve|it is important to note|in today[’']s (?:fast-paced )?world|plays a (?:crucial|vital|pivotal) role|rich tapestry|I am writing to express my|proven track record|results[- ]driven|team player)\b/i.exec(body);
  if (phrases) add(`An empty phrase: “${phrases[0]}”`, 'Say the thing itself');
  if (/\p{Extended_Pictographic}(?<![\d©®™])/u.test(source)) add('There is an emoji in it', 'Leave it out');
  const heads = blocks.filter((b) => b.kind === 'h' && !b.how.includes('side')), vague = heads.filter((b) => VAGUE.test(b.text.trim()));
  if (vague.length > 1 && ['report', 'handout', 'newsletter'].includes(type)) add(`Headings such as “${vague[0].text}” say nothing`, 'Say in the heading what the section finds');
  blocks.forEach((b, i) => { const next = blocks[i + 1]; if (b.kind === 'h' && (!next || (next.kind === 'h' && next.level <= b.level))) add(`Nothing stands below “${cut(b.text, 40)}”`, 'Write it, or leave the heading out', true, `line ${b.line}`); });
  const long = blocks.filter((b) => b.kind === 'p' && (b.text.match(/\S+/g) || []).length > 130);
  if (long.length) add(`${long.length === 1 ? 'A paragraph is' : `${long.length} paragraphs are`} very long: “${cut(plain(long[0].text), 40)}”`, 'One thought to a paragraph');
  if (['report', 'handout', 'newsletter', 'manual'].includes(type) && (laid?.pages || 1) > 1 && !blocks.some((b) => !['h', 'p', 'list', 'rule', 'sources', 'page'].includes(b.kind))) add('There is nothing to look at but text', 'Turn the most important point into figures, a chart, a table or steps', true);
  for (const b of blocks.filter((x) => x.kind === 'chart' && !x.fields.source)) add(`The chart “${cut(plain(b.fields.title || ''), 40)}” has no source`, 'source: where the figures are from');
  if (type === 'letter' && !d.head.subject) add('The letter has no subject line', 'subject: what it is about');
  if (/\bsign(?:ed|ature)?\b/i.test(request) && !blocks.some((b) => b.kind === 'sign') && type !== 'letter') add('There is no place to sign', 'Add "== sign"', true);
  for (const [re, kind, name] of [[/\bcharts?\b|\bgraphs?\b/i, 'chart', 'chart'], [/\btables?\b(?! of contents)/i, 'table', 'table'], [/\bcheck ?lists?\b/i, 'check', 'boxes to tick']]) if (re.test(request) && !blocks.some((b) => b.kind === kind || (kind === 'table' && ['items', 'facts', 'times'].includes(b.kind)))) add(`It was asked for with ${name === 'boxes to tick' ? name : `a ${name}`}, and there is none`, `Add "${kind === 'table' ? '| a | b |' : `== ${kind}`}"`, true);
  return out;
}
/** The prices as the source has them, before Bob writes them as money. */
function pricesOf(source, b) {
  const lines = source.split('\n').slice(b.line), rows = lines.slice(0, lines.findIndex((l) => !l.trim()) + 1 || undefined).filter((l) => /^\s*\|/.test(l)).map((l) => l.split('|').slice(1)), names = rows[0] || [];
  const at = names.findIndex((n, i) => i && /price|rate|cost|fee|each|preis|satz|prix|tarif|precio|prezzo|prijs/i.test(n)), col = at > 0 ? at : names.length - (names.at(-1)?.trim() ? 1 : 2);
  return rows.slice(1).map((r) => (/\[\[/.test(r[col] || '') ? null : amount(r[col])));
}

const points = [
  ['wish', 3, 'is it what was asked for: kind, length, every point', 'something asked for is missing or another thing was made', 'all of the main things, one detail ignored', 'everything is there, down to the small print'],
  ['use', 3, 'could it be sent or handed in as it is', 'a template with gaps everywhere, or invented facts', 'usable after some rewriting', 'only what nobody else can know is open, and the reader gets what they need at once'],
  ['words', 2, 'the writing', 'padding, stock phrases, the wrong tone', 'clear, a little stiff', 'exact, warm, not a word too many'],
  ['page', 3, 'the look of the pages', 'crowded or empty, things alone at the top of a page', 'tidy, nothing leads the eye', 'one sees the main thing first; calm margins, one accent, blocks where they help'],
];
const rubric = 'Look at every page as the one who receives it, and as a strict art director. Is it clear within five seconds what this is and what they are to do? Is anything half empty, squeezed, alone at the top or the foot of a page? Yellow marks are places that only the user can fill in: they are right for names, addresses and dates, and wrong for what could have been written. Sums and taxes are worked out by the PC and are right.';

module.exports = { measure, rubric, points };
