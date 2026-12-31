'use strict';
// All that he says about carrying things over. No value of a paper is ever in it: values stand on the card, as what is spoken may
// leave the PC and somebody else may be in the room. Names of a sheet, a folder and a box are said.
//   question(card) -> text            what he asks beside the card
//   said(outcome, { from }) -> { answer, voice, failed }     `from`: 'mail', 'letter'…: what the source is called when his name for it is a file
//   again(card) -> the question alone, after a correction
//   ways(list) -> { answer }, WHICH: when a correction could be about several rows
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const number = (n) => NUMBERS[n] || String(n);
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const count = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
const and = (list, word = 'and') => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${word} ${list.at(-1)}`);
const short = (s, n = 48) => ((s = String(s || '').replace(/\s+/g, ' ').trim()), s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const rowAt = (at) => (typeof at === 'number' || /^\d+$/.test(String(at)) ? `row ${at}` : '');
const PAPER = { invoice: 'invoice', receipt: 'receipt', letter: 'letter', mail: 'mail', form: 'form', table: 'table' };
/** "receipts", as a batch is called by. */
const papers = (n, what) => `${n} ${n === 1 ? PAPER[what] && what !== 'table' ? PAPER[what] : 'file' : { invoice: 'invoices', receipt: 'receipts', letter: 'letters', mail: 'mails', form: 'forms' }[what] || 'files'}`;
const place = (to) => (/^(?:your|my|the|this) /i.test(to || '') ? to.replace(/^my /i, 'your ') : short(to) || 'the sheet');

/** What the boxes of a card are, by where it goes. Calendars and lists are counted by their rows. */
function question(card) {
  const on = card.rows.filter((r) => r.on), twins = card.rows.filter((r) => r.twin), all = on.flatMap((r) => r.cells), full = all.filter((c) => c.show || c.options.length), doubts = all.filter((c) => c.state === 'doubt'), open = doubts.filter((c) => c.options.length), to = place(card.to);
  const [twin] = twins;
  if (!on.length && twin) {
    if (twins.length > 1) return `All ${number(twins.length)} are in ${to} already, so I’d leave them out. Is that all right?`;
    const row = rowAt(twin.twin.at);
    return twin.twin.same ? `This one is ${row ? `in ${row}` : `in ${to}`} already, so I’d leave it out. Is that all right?` : `${row ? upper(row) : `One in ${to}`} looks like the same entry, with other values, so I’d leave this one out. Is that all right?`;
  }
  const [one] = on, update = on.length === 1 && one.how === 'update', many = card.rows.length > 1;
  const what = many ? `${upper(count(on.length, kindOf(on)))} for ${to}` : update ? `${upper(count(full.length, 'box', 'boxes'))} for ${rowAt(one.at) || 'the old entry'} of ${to}` : `${upper(count(full.length, 'box', 'boxes'))} for ${to}`;
  const rest = twins.filter((r) => !r.on).length, yours = all.filter((c) => c.state === 'yours'), notes = [];
  if (many && rest) notes.push(rest === 1 ? 'one is there already' : `${number(rest)} are there already`);
  if (doubts.length) notes.push(doubts.length === 1 && open.length === 1 ? (open[0].type === 'date' ? 'one date can be read two ways' : 'one box can be read two ways') : doubts.length === 1 ? 'one to look at' : `${number(doubts.length)} to look at`);
  const sum = on.some((r) => r.notes.some((n) => n.kind === 'sum')) ? ' The sum on the paper doesn’t add up, so look at that.' : '', own = yours.length ? ` ${yours.length === 1 ? `“${short(yours[0].label, 30)}” is yours to fill in.` : `${upper(number(yours.length))} are yours to fill in.`}` : '';
  const ask = open.length === 1 && doubts.length === 1 && !many ? (open[0].type === 'date' ? 'Pick it on the card, or say day first or month first. Shall I put them in?' : 'Pick it on the card. Shall I put them in?') : update ? 'Shall I change it?' : full.length === 1 && !many || many && on.length === 1 ? 'Shall I put it in?' : 'Shall I put them in?';
  return `${[what, ...notes].join(', ')}.${sum}${own} ${ask}`;
}
function kindOf(rows) {
  const types = new Set(rows.flatMap((r) => r.cells.filter((c) => c.show).map((c) => c.type)));
  return types.has('date') && !types.has('amount') && !types.has('mail') ? 'date' : 'entry';
}
const plural = (n, word) => (word === 'entry' ? count(n, 'entry', 'entries') : count(n, word));

const SAYS = {
  written(d) {
    if (d.kind === 'form') return `Done. ${upper(count(d.cells, 'box is', 'boxes are'))} filled and checked. I haven’t sent it.`;
    if (d.kind === 'calendar') return `Done. ${upper(count(d.rows, 'date is', 'dates are'))} in your calendar.${left(d)}`;
    if (d.kind === 'document') return `Done. ${upper(count(d.cells, 'blank is', 'blanks are'))} filled in a copy of ${place(d.to)}, and the original is as it was.`;
    if (d.rows > 1) return `Done. ${upper(plural(d.rows, 'entry'))} are in ${place(d.to)}, and I read them back.${left(d)}`;
    const row = rowAt(d.at);
    if (d.how === 'update') return `Done. I changed ${row || 'it'}, and I read it back.`;
    return row ? `Done. It’s in ${row}, and I read it back.` : `Done. It’s in ${place(d.to)}, and I read it back.${left(d)}`;
  },
  partly(d) {
    const out = d.of - d.rows, box = d.wrong?.length ? `${and(d.wrong.slice(0, 3).map((w) => `“${short(w, 30)}”`))} didn’t arrive as ${d.wrong.length === 1 ? 'it' : 'they'} should` : 'It didn’t arrive as it should';
    if (d.stuck) return `${d.of > 1 ? `${upper(number(d.rows))} of ${number(d.of)} are in. ` : ''}${box}, and I couldn’t take ${out > 1 ? 'those rows' : 'that'} out again. Look at ${place(d.to)}, or say “undo”.`;
    if (d.kind === 'form') return `${box}, so I put back what was there. Look at the form.`;
    return d.of > 1 ? `${upper(number(d.rows))} of ${number(d.of)} are in. ${box}, so I took ${out > 1 ? 'those rows' : 'that row'} out again.` : `${box}, so I took it out again. Nothing was added.`;
  },
  twin: (d) => (d.count > 1 ? `All ${number(d.count)} are in ${place(d.to)} already, so I left them out.` : `This ${PAPER[d.what] && d.what !== 'table' ? PAPER[d.what] : 'one'} is ${rowAt(d.at) ? `in ${rowAt(d.at)}` : `in ${place(d.to)}`} already, so I left it out.`),
  kept: () => 'Fine, I left it as it was.',
  nothing: (d, { from }) => (!d.to ? 'There’s nothing on the card to put in.' : `I found nothing in ${from ? `this ${from}` : 'it'} that fits ${place(d.to)}.${d.unasked === 'off' ? ' I looked on this PC only, as I can’t ask OpenAI right now.' : d.unasked === 'limit' ? ' I looked on this PC only, as your spending limit is reached.' : ''}`),
  'no-source': (d) => (d.folder || d.left ? `I found no ${d.what ? papers(2, d.what).slice(2) : 'files'} ${d.name ? `in “${short(d.name)}”` : 'there'} that I can read.` : d.name ? `I can’t find “${short(d.name)}”. Open it or select it, then say it again.` : 'What shall I take it from? Open it or select it, then say it again.'),
  'no-target': (d) => (d.kind === 'form' ? 'I see no form in front. Open it, then say it again.' : d.kind === 'calendar' ? 'I can’t reach a calendar here.' : d.kind === 'document' ? `I can’t find ${d.name ? `a document called “${short(d.name)}”` : 'the document'}. Open it, and I’ll use that one.` : d.name ? `I can’t find a ${d.kind === 'list' ? 'list' : 'sheet'} called “${short(d.name)}”. Open it, and I’ll use that one.` : `Which ${d.kind === 'list' ? 'list' : 'sheet'}? Open it, or say its name.`),
  'which-source': (d) => (d.options?.length > 4 ? `I found ${number(d.options.length)} that fit. Open the right one, then say it again.` : `Which one: ${and((d.options || []).map((o) => short(o.name)), 'or')}?`),
  'which-target': (d) => (d.options?.length > 4 ? `I found ${number(d.options.length)} that fit. Open the right one, or say its whole name.` : `Which ${{ list: 'list', form: 'form', calendar: 'calendar', document: 'document' }[d.kind] || 'one'}: ${and((d.options || []).map((o) => short(o.name)), 'or')}?`),
  locked: () => 'That one is protected, so I can’t write in it.',
  'open-elsewhere': () => 'Somebody else has this workbook open, so I can’t add to it now.',
  changed: () => 'It keeps changing while I look at it, so I wrote nothing. Say it again when it’s at rest.',
  closed: () => 'It was closed in the meantime, so I wrote nothing. Open it, then say it again.',
  'scan-bad': () => 'This scan is too blurry to read. A sharper photo would do.',
  'cloud-sheet': (d) => `I copied ${d.rows > 1 ? 'the rows' : 'the row'}. Click the first empty cell and press Ctrl and V.`,
  'too-many': (d) => `That’s ${d.total} files. I take ${d.count} at a time, the oldest first.`,
  batch: (d) => `${upper(papers(d.count, d.what))}${d.name ? ` in “${short(d.name)}”` : ''}. I’ll go by the one you just checked and show you at the end what I’m not sure of.`,
  'batch-over'(d) {
    const parts = [];
    if (d.in) parts.push(`${d.in} ${d.in === 1 ? 'is' : 'are'} in`);
    if (d.there) parts.push(`${d.there} ${d.there === 1 ? 'was' : 'were'} there already`);
    if (d.wait) parts.push(`${d.wait} ${d.wait === 1 ? 'needs' : 'need'} a look`);
    if (d.failed) parts.push(`${d.failed} couldn’t be read`);
    return parts.length ? `${upper(and(parts).replace(/ and (?=[^,]*$)/, parts.length > 2 ? ' and ' : ' and '))}.${d.wait ? ' They’re on the page “Carry over”.' : ''}` : 'There was nothing left to put in.';
  },
  stopped: (d) => (d.in ? `Stopped. ${d.in} ${d.in === 1 ? 'is' : 'are'} in. “Undo” takes ${d.in === 1 ? 'it' : 'them'} out again.` : 'Stopped. Nothing was written.'),
  busy: (d) => (d.single ? 'I’m still on the one before. Say it again in a moment.' : `I’m still on ${d.name ? `the papers from “${short(d.name)}”` : 'the last papers'}. I’ll take this after them.`),
  trouble: (d) => (d.text ? d.text : 'Something went wrong on my side, and nothing was written.'),
  asked: (d) => d.said || '',
};
const left = (d) => (d.left ? ` ${upper(d.left === 1 ? 'one' : number(d.left))} ${d.left === 1 ? 'was' : 'were'} left out.` : '');
/** The names of files, folders and boxes come out of papers and mails: spoken, they are left out. */
const QUIET = { nothing: 'I found nothing in it that fits.', trouble: '' };

function said(outcome, { from = '' } = {}) {
  const { code, data = {}, failed = false } = outcome || {}, make = SAYS[code] || SAYS.trouble, answer = make(data, { from: PAPER[from] || '' });
  // A file's own name may say more than somebody wants to have read out.
  const voice = code in QUIET && QUIET[code] ? QUIET[code] : answer.replace(/ ?“[^”]{25,}”/g, '');
  return { answer, voice, ...(failed && { failed: true }) };
}

const ways = (list) => ({ answer: !list.length ? 'I remember none yet. After a card that you’ve said yes to, I know which value goes where.' : `I remember ${count(list.length, 'way')}: ${and(list.slice(0, 4).map((w) => `“${short(w.name, 40)}”`))}${list.length > 4 ? ' and more' : ''}. They’re on the page “Carry over”.` });
/** The question once more, without what stands before it: after a correction. */
const again = (card) => /[^.?!]+\?$/.exec(question(card))?.[0].trim() || 'Shall I put them in?';
const CHANGED = 'The sheet changed in the meantime. Here’s the new card.';
const WHICH = 'Which one do you mean? Say the first, the second, or its name.';

module.exports = { said, question, again, ways, papers, number, CHANGED, WHICH };
