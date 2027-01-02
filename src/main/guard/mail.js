'use strict';
// What the scam rules know, for the mails that Bob himself reads and answers. No switch, nothing looked up on the internet: the
// text goes through ./read.js, and the address is compared with the ones this name has written from before.
const { message, links } = require('./read');
const { mailbox } = require('./check');

const WORTH = /\b(?:pay(?:ment|ing)?|transfer|iban|bank|account|invoice|rent|fee|deposit|refund|card|password|verify|sign in|log ?in|gift cards?|bitcoin|code)\b|[$£€]\s?\d/i;
const BANK = /\b(?:(?:new|updated|different|changed) (?:bank(?:ing)?|account|payment) (?:details|information|account|number)|(?:bank|account|payment) (?:details|number|information) (?:have|has|are|is) (?:been )?(?:changed|new|updated)|changed? (?:our|my|the) (?:bank|account)|new iban)\b/i;
const nameKey = (p) => String(p?.name || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const siteOf = (p) => mailbox(p?.address || '')?.site || '';
// Everybody can have a mailbox there, so another one of the same house says nothing.
const SHARED = /^(?:gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|gmx|web|proton|protonmail|aol|posteo|mail)\./i;

/** Which addresses a name has written from, as far as the lists of this day show it. */
class Senders {
  constructor() { this.by = new Map(); } // name -> Map(address -> the earliest mail of it)
  add(mails) {
    for (const m of mails) {
      const key = nameKey(m.from), address = String(m.from?.address || '').toLowerCase();
      if (!key || !address) continue;
      const had = this.by.get(key) || this.by.set(key, new Map()).get(key);
      had.set(address, Math.min(had.get(address) ?? Infinity, m.date || Infinity));
    }
    while (this.by.size > 2000) this.by.delete(this.by.keys().next().value);
  }
  /** @returns the address that this name usually writes from, when this mail came from another house */
  usual(m) {
    const address = String(m.from?.address || '').toLowerCase(), had = this.by.get(nameKey(m.from)), mine = siteOf(m.from);
    if (!had || !mine) return '';
    const first = had.get(address) ?? Infinity;
    const older = [...had].filter(([a, at]) => a !== address && at < Math.min(first, m.date || Infinity) && (siteOf({ address: a }) !== mine || SHARED.test(mine))).sort((a, b) => a[1] - b[1]);
    return older[0]?.[0] || '';
  }
}

/**
 * @param m a mail with its text  @param usual see Senders.usual()
 * @returns null, or { say: for the user }
 */
function doubt(m, usual = '') {
  const text = `${m.subject || ''}\n${m.text || ''}`, its = message({ text, links: links(text), senders: [] }), bank = BANK.test(text), money = WORTH.test(text);
  // A mild doubt about one of the many ordinary bills would soon be heard by nobody.
  if (its.level < 2 && !bank && !(usual && money)) return null;
  const why = [bank && 'the bank details are new', usual && `the address is not the usual one (${m.from.address}, before that ${usual})`].filter(Boolean);
  const say = why.length ? `Careful: ${why.join(' and ')}. Ring them on the number you already have before you pay or answer.` : `Careful: ${its.reason}`;
  return { say };
}

module.exports = { Senders, doubt };
