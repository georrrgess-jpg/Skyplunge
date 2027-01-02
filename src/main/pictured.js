'use strict';
// What is to be seen on a picture of the whole screen, before it goes to somebody: a page of the bank or a mailbox behind the
// slides is easily forgotten. Only the names of the windows are looked at, never what is in them.
const { pageTitle, appOf } = require('./guides');
const { forbidden, openTitle } = require('./spaces/safe');
const { offLimits } = require('./text/selected');

const BANK = /\b(?:bank\w*|banking|sparkasse|volksbank|raiffeisen|paypal|revolut|credit card|kreditkarte|konto\w*|payslip|gehalts\w*|salary|tax return|steuer\w*|patient|diagnos\w*|medical|krankenkasse)\b/i;
const MAILS = /\b(?:inbox|posteingang|gmail|outlook|whatsapp|signal|telegram|messenger)\b/i;
const covers = (o, w) => [o.x, o.y, o.w, o.h, w.x, w.y, w.w, w.h].every(Number.isFinite) && o.x <= w.x + 8 && o.y <= w.y + 8 && o.x + o.w >= w.x + w.w - 8 && o.y + o.h >= w.y + w.h - 8;
const short = (s) => (s.length > 40 ? `${s.slice(0, 39).trim()}…` : s);

/** @param windows as input.listWindows gives them, the front one first  @returns { all, own: what others should rather not see, grave: of these what is no mere mailbox and not in front }, one name each */
function pictured(windows) {
  const seen = (windows || []).filter((w) => w.title && !w.minimized && !w.own).slice(0, 8), all = [], own = [], grave = [], above = [];
  for (const w of seen) {
    if (above.some((o) => covers(o, w))) continue; // it lies under another one as a whole
    const name = short(pageTitle(w.title).trim() || w.exe || '');
    if (!name || all.includes(name)) continue;
    all.push(name);
    const closed = offLimits(w) || forbidden(w) || !openTitle(w.title) || BANK.test(w.title);
    if (closed && all.length > 1) grave.push(name);
    if (closed || MAILS.test(w.title) || /^(?:outlook|gmail|whatsapp|signal|telegram)$/.test(appOf(w) || '')) own.push(name);
    above.push(w);
  }
  return { all, own, grave };
}
const listed = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** For the model: what is on it, and that somebody has to be told before it goes to others. */
const note = (p) => (p.all.length ? ` On it, maybe partly covered: ${p.all.map((n) => `“${n}”`).join(', ')}.${p.own.length ? ` ${listed(p.own.map((n) => `“${n}”`))} should not go to others unseen: before it goes into something that others get, say so and ask whether to take only the window that is meant.` : ''}` : '');
/** For them, in a few words, and only for what they may not have thought of. */
const said = (p) => (p.grave.length ? `. ${listed(p.grave.slice(0, 2).map((n) => `“${n}”`))} ${p.grave.length > 1 ? 'are' : 'is'} on it too` : '');

module.exports = { pictured, note, said };
