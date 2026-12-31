'use strict';
// All that he says about carrying things over. No value of a paper is ever in it: values stand on the card, as what is spoken may
// leave the PC and somebody else may be in the room. Names of a sheet, a folder and a box are said.
//   question(card) -> text            what he asks beside the card
//   said(outcome, { from }) -> { answer, voice, failed }     `from`: 'mail', 'letter'…: what the source is called when his name for it is a file
//   again(card) -> the question alone, after a correction
//   status(batch view) -> { answer }     how far a folder is; doubts(view) -> { answer }     what its papers wait for
//   ways(list) -> { answer }, WHICH: when a correction could be about several rows
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const number = (n) => NUMBERS[n] || String(n);
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const count = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
const and = (list, word = 'and') => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${word} ${list.at(-1)}`);
const short = (s, n = 48) => ((s = String(s || '').replace(/\s+/g, ' ').trim()), s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const rowAt = (at) => (typeof at === 'number' || /^\d+$/.test(String(at)) ? `row ${at}` : '');
const SORT = { credit: 'credit note', offer: 'quotation', proforma: 'pro forma invoice', reminder: 'reminder' };
const PAPER = { invoice: 'invoice', receipt: 'receipt', letter: 'letter', mail: 'mail', form: 'form', table: 'table' };
/** "receipts", as a batch is called by. */
const papers = (n, what) => `${n} ${n === 1 ? PAPER[what] && what !== 'table' ? PAPER[what] : 'file' : { invoice: 'invoices', receipt: 'receipts', letter: 'letters', mail: 'mails', form: 'forms' }[what] || 'files'}`;
const place = (to) => (/^(?:your|my|the|this) /i.test(to || '') ? to.replace(/^my /i, 'your ') : short(to) || 'the sheet');

const names = (cells, n = 3) => ((cells = [...new Set(cells.map((c) => c.label ?? c))]), `${and(cells.slice(0, n).map((c) => `“${short(c, 30)}”`))}${cells.length > n ? ' and more' : ''}`);
/** What stays empty with a yes, and how to settle it. */
const holes = (open) => (!open.length ? '' : open.length === 1 && open[0].type === 'date' ? ` ${names(open)} can be read two ways, and stays empty unless you say day first or month first.` : open.length === 1 ? ` ${names(open)} has more than one reading, and stays empty unless you pick one.` : ` ${names(open)} stay empty unless you pick a reading.`);

/**
 * What the values of a card are, by where it goes. Calendars and lists are counted by their rows. Only what will be written is counted.
 * @param second they have said yes already, while more than one box has no reading yet
 */
function question(card, { second = false } = {}) {
  const on = card.rows.filter((r) => r.on), twins = card.rows.filter((r) => r.twin), all = on.flatMap((r) => r.cells), full = all.filter((c) => c.show && !c.options.length && c.state !== 'yours'), open = all.filter((c) => c.options.length), doubts = all.filter((c) => c.state === 'doubt' && !c.options.length), to = place(card.to);
  const [twin] = twins;
  if (!on.length && twin) {
    const other = twins.filter((r) => !r.twin.same).length;
    if (twins.length > 1) return `All ${number(twins.length)} are in ${to} already${other ? `, ${other === twins.length ? 'but' : number(other)} with other values` : ''}. Add them anyway?`;
    const row = rowAt(twin.twin.at);
    return twin.twin.same ? `This one is in ${row || to} already. Add it anyway?` : `${row ? upper(row) : `One in ${to}`} looks like the same one, with other values. Add this one as well?`;
  }
  const [one] = on, update = on.length === 1 && one.how === 'update', many = card.rows.length > 1, rest = twins.filter((r) => !r.on).length, yours = all.filter((c) => c.state === 'yours'), notes = [];
  if (!full.length && open.length) return `${upper(names(open))} ${open.length === 1 ? 'has more than one reading. Which one is right?' : 'have more than one reading. Which ones are right?'}`;
  if (second) return `${upper(names(open))} would stay empty. Shall I still put in the others?`;
  const what = many && card.parts > 1 ? `I found ${number(card.parts)} invoices in this file, and ${on.length === card.parts ? 'each gets a row' : `${number(on.length)} of them go`} in ${to}` : many ? `${upper(plural(on.length, kindOf(on)))} for ${to}` : update ? `${upper(rowAt(one.at) || 'the old entry')} of ${to} gets ${count(full.length, 'new value')}` : PAPER[card.what] && card.what !== 'table' ? `The ${SORT[card.sort] || PAPER[card.what]} goes into ${to}${card.sort === 'credit' && full.some((c) => c.type === 'amount' && /^-/.test(c.show)) ? ' with a minus' : ''}: ${count(full.length, 'value')}` : `${upper(count(full.length, 'value'))} for ${to}`;
  if (many && rest) notes.push(rest === 1 ? 'one is there already' : `${number(rest)} are there already`);
  if (doubts.length) notes.push(doubts.length === 1 ? 'one to look at' : `${number(doubts.length)} to look at`);
  const sum = on.some((r) => r.notes.some((n) => n.kind === 'sum')) ? ' The sum on the paper doesn’t add up, so look at that.' : '', own = yours.length ? ` ${yours.length === 1 ? `“${short(yours[0].label, 30)}” is yours to fill in.` : `${upper(number(yours.length))} are yours to fill in.`}` : '';
  const none = card.missing?.length ? ` I found no ${and(card.missing.slice(0, 2).map((l) => `“${short(l, 30)}”`), 'and no')}.` : '', cut = card.short ? ` ${card.short}` : '';
  const ask = open.length ? 'Shall I put in the others?' : update ? 'Shall I change it?' : full.length === 1 && !many || many && on.length === 1 ? 'Shall I put it in?' : 'Shall I put them in?';
  return `${[what, ...notes].join(', ')}.${cut}${sum}${none}${own}${holes(open)} ${ask}`;
}
function kindOf(rows) {
  const types = new Set(rows.flatMap((r) => r.cells.filter((c) => c.show).map((c) => c.type)));
  return types.has('date') && !types.has('amount') && !types.has('mail') ? 'date' : 'entry';
}
const plural = (n, word) => (word === 'entry' ? count(n, 'entry', 'entries') : count(n, word));

const SAYS = {
  written(d) {
    if (d.kind === 'form') return `Done. ${upper(count(d.cells, 'box is', 'boxes are'))} filled and checked.${still(d)} I haven’t sent it.`;
    if (d.kind === 'calendar') return `Done. ${upper(count(d.rows, 'date is', 'dates are'))} in your calendar.${left(d)}${d.all > d.upto ? ` ${d.all - d.upto} of the ${d.all} are still to do: say “do the rest”.` : ''}${still(d)}`;
    if (d.kind === 'document') return `Done. ${upper(count(d.cells, 'blank is', 'blanks are'))} filled in a copy of ${place(d.to)}, and the original is as it was.${still(d)}`;
    if (d.all) return `${d.upto < d.all ? '' : 'Done. '}${upper(plural(d.rows, 'entry'))} are in ${place(d.to)}, and I read them back.${left(d)}${d.upto < d.all ? ` ${d.all - d.upto} of the ${d.all} are still to do: say “do the rest”.` : ` That was the last of the ${d.all}.`}${still(d)}`;
    if (d.rows > 1) return `Done. ${upper(plural(d.rows, 'entry'))} are in ${place(d.to)}, and I read them back.${left(d)}${still(d)}`;
    const row = rowAt(d.at);
    if (d.how === 'update') return `Done. I changed ${row || 'it'}, and I read it back.${still(d)}`;
    return row ? `Done. It’s in ${row}, and I read it back.${still(d)}` : `Done. It’s in ${place(d.to)}, and I read it back.${left(d)}${still(d)}`;
  },
  partly(d) {
    const out = d.of - d.rows, box = d.wrong?.length ? `${and(d.wrong.slice(0, 3).map((w) => `“${short(w, 30)}”`))} didn’t arrive as ${d.wrong.length === 1 ? 'it' : 'they'} should` : 'It didn’t arrive as it should';
    if (d.stuck) return `${d.of > 1 ? `${upper(number(d.rows))} of ${number(d.of)} are in. ` : ''}${box}, and I couldn’t take ${out > 1 ? 'those rows' : 'that'} out again. Look at ${place(d.to)}, or say “undo”.`;
    if (d.kind === 'form') return `${box}, so I put back what was there. Look at the form.`;
    return d.of > 1 ? `${upper(number(d.rows))} of ${number(d.of)} are in. ${box}, so I took ${out > 1 ? 'those rows' : 'that row'} out again.` : `${box}, so I took it out again. Nothing was added.`;
  },
  // The other values were not brought in, and that has to be said.
  twin: (d) => (d.count > 1 ? `All ${number(d.count)} are in ${place(d.to)} already, so I left them out.` : `This ${PAPER[d.what] && d.what !== 'table' ? PAPER[d.what] : 'one'} is ${rowAt(d.at) ? `in ${rowAt(d.at)}` : `in ${place(d.to)}`} already, so I left it out.${d.same === false ? ` ${upper(rowAt(d.at) || 'the entry there')} still has its own values.` : ''}`),
  kept: () => 'Fine, I left it as it was.',
  nothing: (d, { from }) => (!d.to ? 'There’s nothing on the card to put in.' : `I found nothing in ${from ? `this ${from}` : 'it'} that fits ${place(d.to)}.${d.unasked === 'off' ? ' I looked on this PC only, as I can’t ask OpenAI right now.' : d.unasked === 'limit' ? ' I looked on this PC only, as your spending limit is reached.' : ''}`),
  'no-source': (d) => (d.text ? d.text : d.folder || d.left ? `I found no ${d.what ? papers(2, d.what).slice(2) : 'files'} ${d.name ? `in “${short(d.name)}”` : 'there'} that I can read.` : d.name ? `I can’t find “${short(d.name)}”. Open it or select it, then say it again.` : 'What shall I take it from? Open it or select it, then say it again.'),
  'no-target': (d) => (d.text ? d.text : d.kind === 'form' ? 'I see no form in front. Open it, then say it again.' : d.kind === 'calendar' ? 'I can’t reach a calendar here.' : d.kind === 'document' ? `I can’t find ${d.name ? `a document called “${short(d.name)}”` : 'the document'}. Open it, and I’ll use that one.` : d.name ? `I can’t find a ${d.kind === 'list' ? 'list' : 'sheet'} called “${short(d.name)}”. Open it, and I’ll use that one.` : `Which ${d.kind === 'list' ? 'list' : 'sheet'}? Open it, or say its name.`),
  'which-source': (d) => (d.options?.length > 4 ? `I found ${number(d.options.length)} that fit. Open the right one, then say it again.` : `Which one: ${and((d.options || []).map((o) => short(o.name)), 'or')}?`),
  'which-target': (d) => (d.options?.length > 4 ? `I found ${number(d.options.length)} that fit. Open the right one, or say its whole name.` : `Which ${{ list: 'list', form: 'form', calendar: 'calendar', document: 'document' }[d.kind] || 'one'}: ${and((d.options || []).map((o) => short(o.name)), 'or')}?`),
  // Whoever ran into it knows best what was in the way: these are only for where nothing was said.
  locked: (d) => told(d, 'That one is protected, so I can’t write in it.'),
  'open-elsewhere': (d) => told(d, 'Somebody else has this workbook open, so I can’t add to it now.'),
  changed: (d) => told(d, 'It keeps changing while I look at it, so I wrote nothing. Say it again when it’s at rest.'),
  closed: (d) => told(d, 'It was closed in the meantime, so I wrote nothing. Open it, then say it again.'),
  'scan-bad': (d) => told(d, 'This scan is too blurry to read. A sharper photo would do.'),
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
  stopped: (d) => (d.in ? `Stopped. ${d.in} ${d.in === 1 ? 'is' : 'are'} in${d.left ? `, and ${d.left} ${d.left === 1 ? 'is' : 'are'} still to do` : ''}. “Undo” takes ${d.in === 1 ? 'it' : 'them'} out again.` : 'Stopped. Nothing was written.'),
  busy: (d) => (d.single ? 'I’m still on the one before. Say it again in a moment.' : `I’m still on ${d.name ? `the papers from “${short(d.name)}”` : 'the last papers'}. I’ll take this after them.`),
  trouble: (d) => told(d, d.stuck ? 'Something went wrong on my side.' : 'Something went wrong on my side, and nothing was written.'),
  asked: (d) => d.said || '',
};
/** The reason, and for a folder how far it got before that. */
const told = (d, text) => `${d.text || text}${d.total ? ` ${far(d)}` : ''}`;
const far = (d) => `${d.in || 'None'} ${d.in === 1 ? 'is' : 'are'} in${d.left ? `, and ${d.left} ${d.left === 1 ? 'is' : 'are'} still to do. Say “go on with the papers” when it’s settled.` : '.'}`;
/** Which boxes he did not fill, though the paper or the sheet has something for them. */
const still = (d) => (d.open?.length ? ` ${names(d.open)} ${d.open.length === 1 ? 'is' : 'are'} still empty.` : '');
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
/** How far a folder is, for "did you finish the invoices?" and "how many are in?". */
function status(v) {
  const failed = v.broken ?? v.failed, todo = v.left, some = [v.there && `${v.there} ${v.there === 1 ? 'was' : 'were'} there already`, v.wait && `${v.wait} ${v.wait === 1 ? 'needs' : 'need'} a look`, failed && `${failed} couldn’t be read`].filter(Boolean);
  if (v.running) return { answer: `Not yet: ${v.in} of ${v.total} are in${v.paused ? ', and it’s paused. Say “go on” when you want the rest' : ' so far'}.` };
  if (!todo && !v.wait) return { answer: `Yes, that’s all done: ${[`${v.in || 'none'} ${v.in === 1 ? 'is' : 'are'} in`, ...some].join(', ')}.` };
  return { answer: `No, ${v.in} of ${v.total} ${v.in === 1 ? 'is' : 'are'} in${some.length ? `, ${and(some)}` : ''}.${todo ? ' Say “go on with the papers”, and I do the rest.' : v.wait ? ' They’re on the page “Carry over”.' : ''}` };
}
/** Why the papers of a folder wait. The reasons hold names of boxes, no values. */
function doubts(v) {
  if (!v.wait) return { answer: v.left ? 'Nothing so far. The rest is still to do.' : 'There’s nothing that waits for a look.' };
  if (v.waiting.length === 1) return { answer: `${upper(number(v.wait))} ${v.wait === 1 ? 'paper' : 'papers'} ${SHORTLY[v.waiting[0].kind] || 'with something to look at'} ${v.wait === 1 ? 'needs' : 'need'} a look. ${v.wait === 1 ? 'It’s' : 'They’re'} on the page “Carry over”.` };
  const why = v.waiting.slice(0, 3).map((w) => `${number(w.items.length)} ${SHORTLY[w.kind] || 'with something to look at'}`);
  return { answer: `${upper(count(v.wait, 'paper needs', 'papers need'))} a look: ${and(why)}${v.waiting.length > 3 ? ', and some more' : ''}. They’re on the page “Carry over”.` };
}
const SHORTLY = { order: 'with a date that can be read two ways', sum: 'where the sum doesn’t add up', scan: 'read off a picture', twin: 'that may be in there already', nothing: 'where I found nothing', arrive: 'that didn’t arrive right', empty: 'with a value missing', habit: 'with a value taken from earlier rows', label: 'with a label I don’t know' };
/** The question once more, without what stands before it: after a correction. */
const again = (card) => /[^.?!]+\?$/.exec(question(card))?.[0].trim() || 'Shall I put them in?';
const CHANGED = 'The sheet changed in the meantime. Here’s the new card.';
const WHICH = 'Which one do you mean? Say the first, the second, or its name.';

const WAIT = 'Take your time.';

module.exports = { said, question, again, ways, papers, number, status, doubts, CHANGED, WHICH, WAIT };
