'use strict';
// What Bob says about the marks, how he reads them out, and how they look on the clipboard.
const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const { MOST } = require('./choose');

const CALLED = { main: 'Main point', number: 'Number or date', answer: 'Answer', against: 'Speaks against it' };
const VIEW = { main: 'main points', number: 'numbers and dates', answer: 'answers', against: 'risks' };
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const percent = (x) => (x > 0 && x < 0.01 ? 'less than 1%' : `${Math.round(x * 100)}%`);

const marks = (r, view) => r.views[view].map((n) => ({ n, kind: r.kindOf(n), text: r.list[n - 1].text }));

/** After marking. @param how { view, seen (how many are on the screen), over, copy, hint } */
function done(r, { view, seen, over, hint = true, name = '' }) {
  const n = r.views[view].length, said = [];
  if (!n) return VIEW[view] ? `I found no ${VIEW[view]} in this text.` : 'I found nothing here that stands out.';
  said.push(VIEW[view] ? `I marked ${many(n, 'sentence')} with ${VIEW[view]}.` : `I marked ${many(n, 'sentence')}${name ? ` in ${name}` : ''}, ${percent(r.share(view))} of the text.`);
  if (r.partly) said.push('The text is very long, so I only went through the first part of it.');
  if (r.why) said.push('I couldn’t ask the model just now, so I chose them on this PC, which is rougher.');
  else if (r.by === 'pc') said.push('Without your key I choose them on this PC, which is rougher.');
  else if (r.free) said.push('They’re the ones from last time, so this was free.');
  if (over && !seen) said.push('None of them is in view yet; press Down to go to the first.');
  else if (hint) said.push('Down and Up take you from mark to mark, Escape takes them away.');
  return said.join(' ');
}

/** After "less", "more", "only the risks". @param was the view before */
function changed(r, view, was) {
  const n = r.views[view].length;
  if (VIEW[view]) return n ? `Only the ${VIEW[view]}: ${many(n, 'mark')}.` : `There are no ${VIEW[view]} marked in this text, so I left the marks as they were.`;
  const before = r.views[was]?.length || 0;
  if (view === 'more' && was === 'more') return `That’s all. I never mark more than ${percent(MOST)} of a text.`;
  if (view === 'more' && n <= before && !VIEW[was]) return 'There’s nothing more here that stands out.';
  if (view === 'less' && was === 'less') return 'These are the fewest I can show. “Clear the marks” takes them away.';
  return `Now ${many(n, 'mark')}.`;
}

function spoken(r, view) {
  const list = marks(r, view);
  if (!list.length) return { answer: 'There are no marks to read.' };
  const say = list.map((m, i) => `${i + 1}${m.kind === 'against' ? ', against it' : m.kind === 'answer' ? ', an answer' : ''}. ${m.text}`);
  return { answer: list.map((m, i) => `${i + 1}. ${m.text}`).join('\n'), voice: say.join(' ') };
}

/** With the title and the link of the page, as text and as something Word and mail programs understand. */
function clip(r, view, { title = '', link = '' }) {
  const list = marks(r, view), head = title || link;
  const text = [head, link !== head && link, '', ...list.map((m) => `• ${m.text}${m.kind === 'main' ? '' : ` (${CALLED[m.kind].toLowerCase()})`}`)].filter((s) => s !== false && s !== undefined).join('\n').trim();
  const html = `<p>${link ? `<a href="${escapeHtml(link)}">${escapeHtml(head)}</a>` : `<b>${escapeHtml(head)}</b>`}</p><ul>${list.map((m) => `<li>${escapeHtml(m.text)}${m.kind === 'main' ? '' : ` <i>(${CALLED[m.kind].toLowerCase()})</i>`}</li>`).join('')}</ul>`;
  return { text, html, count: list.length };
}

module.exports = { done, changed, spoken, clip, marks, CALLED, VIEW, percent, many };
