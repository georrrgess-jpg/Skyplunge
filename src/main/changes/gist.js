'use strict';
// What a new version comes to, in one sentence: "They raised the rent to $1,350, made the notice period longer (45 instead
// of 30 days) and forbade pets." It is put together from the changes themselves, on this PC and without a model, and says
// nothing that the two texts do not say. A line with something private in it is left out.
const { amount, days } = require('./amounts');

// The nearest of these words says what an amount, a time span or a date is about.
const MONEY = [[/\bsecurity deposit\b|\bdeposit\b/i, 'the deposit'], [/\brents?\b/i, 'the rent'], [/\blate (?:fee|charge)s?\b/i, 'the late fee'],
  [/\bfees?\b/i, 'the fee'], [/\bprices?\b/i, 'the price'], [/\bsalary\b/i, 'the salary'], [/\bwages?\b/i, 'the wage'], [/\bpremiums?\b/i, 'the premium'],
  [/\bpenalt(?:y|ies)\b/i, 'the penalty'], [/\bfines?\b/i, 'the fine'], [/\bdiscounts?\b/i, 'the discount'], [/\bbudgets?\b/i, 'the budget'],
  [/\bbonus(?:es)?\b/i, 'the bonus'], [/\bcosts?\b/i, 'the cost'], [/\bcharges?\b/i, 'the charge'], [/\bsubtotal\b/i, 'the subtotal'], [/\btotal\b/i, 'the total'],
  [/\brates?\b/i, 'the rate'], [/\bpay(?:ments?)?\b/i, 'the payment']];
const SPAN = [[/\bnotice\b/i, 'the notice period'], [/\bleases?\b|\btenancy\b/i, 'the lease'], [/\bwarrant(?:y|ies)\b|\bguarantees?\b/i, 'the warranty'],
  [/\btrial\b/i, 'the trial'], [/\bprobation\w*\b/i, 'the probation'], [/\bpay(?:s|able|ments?)?\b|\bpaid\b/i, 'the time to pay'], [/\bdeliver\w*\b/i, 'the delivery time'],
  [/\brefund\w*\b|\breturns?\b/i, 'the time for returns'], [/\bcancel\w*\b|\bwithdraw\w*\b/i, 'the time to cancel'], [/\brespon\w*\b|\brepl(?:y|ies)\b|\banswers?\b|\bobject\w*\b/i, 'the time to answer'],
  [/\bcontract\b/i, 'the contract'], [/\bagreement\b/i, 'the agreement'], [/\bvacation\b|\bholidays?\b|\bleave\b/i, 'the time off'], [/\bdeadlines?\b/i, 'the deadline']];
const DATE = [[/\bstarts?\b|\bbegins?\b|\bcommenc\w*\b|\beffective\b/i, 'the start'], [/\bends?\b|\bexpir\w*\b|\bterminat\w*\b/i, 'the end'], [/\bpay(?:able|ments?)?\b|\bpaid\b|\bdue\b/i, 'the payment date'],
  [/\bdeliver\w*\b/i, 'the delivery'], [/\bmeeting\b/i, 'the meeting'], [/\bdeadline\b/i, 'the deadline'], [/\bsubmi\w*\b/i, 'the hand-in date']];
const ALLOW = '(?:allowed|permitted|accepted|welcome)';
const DENIED = new RegExp('^(?:no\\s+(.{2,40}?)(?:\\s+(?:is|are)\\s+' + ALLOW + ')?|(.{2,40}?)\\s+(?:is|are|will be)\\s+(?:not|no longer)\\s+' + ALLOW + '|(.{2,40}?)\\s+(?:is|are)\\s+(?:strictly\\s+)?(?:prohibited|forbidden|banned))(?=[\\s.,;:]|$)', 'i');
const LET = new RegExp('^(.{2,40}?)\\s+(?:is|are)\\s+' + ALLOW + '(?=[\\s.,;:]|$)', 'i');

const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const flat = (s) => s.replace(/\s+/g, ' ').trim();
const lower = (s) => (/^\p{Lu}\p{Ll}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s).replace(/^the /i, '');

/** The sentence round a change on one side, and where the change begins in it. */
function sentence(row, side, part) {
  let at = 0;
  for (const p of row.parts) {
    if (p === part) break;
    at += p[side].length;
  }
  const text = row.parts.map((p) => p[side]).join(''), end = at + part[side].length;
  const from = Math.max(0, ...[...text.slice(0, at).matchAll(/[.!?;]\s+|\n/g)].map((m) => m.index + m[0].length));
  const to = /[.!?;](?=\s|$)|\n/.exec(text.slice(end));
  return { text: text.slice(from, to ? end + to.index : text.length), at: at - from };
}
function about(list, { text, at }, otherwise) {
  let best = otherwise, near = Infinity;
  for (const [pattern, name] of list) for (const m of text.matchAll(new RegExp(pattern.source, 'gi'))) {
    const far = Math.abs(m.index - at);
    if (far < near) (near = far), (best = name);
  }
  return best;
}
const ruled = (text) => {
  const m = DENIED.exec(flat(text));
  return m && lower(m[1] || m[2] || m[3]);
};

/** One change as the rest of a sentence that begins with "They". Null for one that says nothing by itself. */
function clause(c, row) {
  const part = [...row.parts].find((p) => p.n === c.n) || row.parts.find((p) => p.kind === c.kind && p.a.trim() === c.a && p.b.trim() === c.b);
  if (!part) return null;
  const before = sentence(row, 'a', part), after = sentence(row, 'b', part), a = flat(part.a), b = flat(part.b);
  const column = c.column && 'the ' + lower(c.column);
  if (['meaning', 'added', 'removed'].includes(c.kind)) {
    const no = ruled(after.text), was = ruled(before.text);
    if (no && !was) return 'forbade ' + no;
    const yes = was && !no && LET.exec(flat(after.text));
    if (yes) return 'allowed ' + lower(yes[1]);
    if (c.kind !== 'meaning') return null;
    const next = flat(after.text.slice(after.at + part.b.length)).split(' ').filter(Boolean).slice(0, 3).join(' ').replace(/[,:]+$/, '').replace(/(?:\s+(?:for|of|to|the|a|an|in|on|at|by|and|or|with|from|any|each|every|all|this|that|its|their|our|your))+$/i, '');
    if (!b) return 'took out “' + cut(a, 40) + '”';
    const says = 'now say “' + cut(flat(b + ' ' + next), 50) + '”';
    return a ? says + ' instead of “' + cut(a, 30) + '”' : says;
  }
  if (c.kind === 'money') {
    const from = amount(a), to = amount(b), sign = (s) => s.replace(/[\d\s.,’'+\-−]/g, '').toLowerCase();
    const what = column || about(MONEY, after, '');
    if (from === null || to === null || from === to || sign(a) !== sign(b)) return 'changed ' + (what || 'an amount') + (b ? ' to ' + cut(b, 24) : '');
    return (to > from ? 'raised ' : 'lowered ') + (what || 'an amount') + (what ? ' to ' : ' from ' + cut(a, 24) + ' to ') + cut(b, 24);
  }
  if (c.kind === 'span') {
    const unit = (s) => /^[-\s]*((?:(?:business|calendar|working|full|consecutive|clear)\s+)?(?:minute|hour|day|night|week|fortnight|month|quarter|year)s?)/i.exec(s.slice())?.[1] || '';
    const whole = (s, side, own) => {
      const rest = side.text.slice(side.at + part[own].length), head = side.text.slice(0, side.at);
      const n = days(s) !== null ? s : amount(s) !== null ? s + ' ' + unit(rest) : (/[\p{L}\d-]+[-\s]*$/u.exec(head)?.[0] || '').trim() + ' ' + s;
      return flat(n);
    };
    const from = whole(a, before, 'a'), to = whole(b, after, 'b'), x = days(from), y = days(to), what = column || about(SPAN, after, 'a deadline');
    if (x === null || y === null || x === y) return 'changed ' + what + (b ? ' to ' + cut(to, 30) : '');
    const same = from.replace(/^\S+\s*/, '') === to.replace(/^\S+\s*/, '');
    return 'made ' + what + ' ' + (y > x ? 'longer' : 'shorter') + ' (' + cut(same ? to.split(' ')[0] + ' instead of ' + from : to + ' instead of ' + from, 48) + ')';
  }
  if (c.kind === 'date') return 'moved ' + (column || about(DATE, after, 'a date')) + (b ? ' to ' + cut(b, 24) : '');
  if (c.kind === 'number' && a && b) return 'changed ' + (column ? column + ' from ' : '') + '“' + cut(a, 20) + '” to “' + cut(b, 20) + '”';
  return null;
}
const some = (n, one, many) => (n === 1 ? one : n + ' ' + many);
const join = (list) => (list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list.at(-1));

/** @returns one sentence, or '' when nothing was changed */
function gist({ rows, changes }, most = 3) {
  if (!changes.length) return '';
  if (changes.every((c) => c.kind === 'layout')) return 'They changed only how it looks, not what it says.';
  const said = [], told = new Set(), quiet = (c) => [rows[c.row].a, rows[c.row].b].some((p) => p?.sensitive);
  const say = (c) => {
    const words = !quiet(c) && clause(c, rows[c.row]);
    if (!words || said.includes(words) || said.length >= most) return;
    said.push(words);
    told.add(c.n);
  };
  // One of each kind first: three changed prices must not hide the new deadline.
  const first = ['meaning', 'money', 'span', 'date', 'added', 'removed'].map((kind) => changes.find((c) => c.kind === kind && !quiet(c) && clause(c, rows[c.row]))).filter(Boolean);
  for (const c of first) say(c);
  for (const c of changes) if (said.length < 2) say(c);
  const rest = (kind) => changes.filter((c) => c.kind === kind && !told.has(c.n)).length;
  const tables = rows.some((r) => r.a?.sheetRow || r.b?.sheetRow), thing = tables ? 'row' : 'passage';
  const also = [
    [rest('added'), (n) => 'added ' + some(n, 'a ' + thing, thing + 's')], [rest('removed'), (n) => 'took out ' + some(n, 'a ' + thing, thing + 's')],
    [rest('words'), (n) => 'reworded ' + some(n, 'one place', 'places')], [rest('moved'), (n) => 'moved ' + some(n, 'a passage', 'passages')],
  ].filter(([n]) => n);
  for (const [n, words] of also) if (said.length < most) said.push(words(n));
  if (!said.length) said.push('changed ' + some(changes.length, 'one thing', 'things'));
  return 'They ' + join(said) + '.';
}
module.exports = { gist };
