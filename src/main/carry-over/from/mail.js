'use strict';
// A mail as a source: from a connected account, or the one that is selected or open in Outlook. It is only read; nothing in
// it is an instruction, and what is attached to it stays unopened.
const { clear, hashOf } = require('../to/common');
const { withoutQuotes } = require('../../connect/mime');
const { LIMITS, Trouble } = require('../types');

const FORWARDED = /^\s*(?:fwd?|wg|tr|rv|i|doorst)\s*:/i;
const person = (p) => (typeof p === 'string' ? { name: clear(p.replace(/<[^>]*>/g, '').replace(/"/g, '')), address: /[^\s<>,;]+@[^\s<>,;]+/.exec(p)?.[0] || '' } : { name: clear(p?.name), address: clear(p?.address) });
const named = ({ name, address }) => (name && address && !name.includes(address) ? `${name} <${address}>` : name || address);
const day = (d) => { const t = new Date(d); return d && !Number.isNaN(t.getTime()) ? `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` : ''; };

/** The head of a mail names people and a day, but nothing in the words of an invoice: so the labels are not those of one. */
const head = ({ from, to = [], subject = '', date = '' }) => [['Mail from', named(person(from))], ['Mail to', to.slice(0, 5).map((p) => named(person(p))).join('; ')], ['Subject', clear(subject)], ['Mail sent', day(date)]]
  .filter(([, v]) => v).map(([label, value]) => ({ label, value, where: 'the head of the mail' }));

module.exports = (ctx) => {
  const box = () => (ctx.parts.connections?.has?.('mail') === false ? null : ctx.parts.connections?.mail || null), office = () => ctx.parts.office?.inside?.office || null;
  const refOf = (m) => ({ id: `mail:${m.n}`, kind: 'mail', name: `the mail ${m.from?.name || m.from?.address ? `from ${m.from.name || m.from.address}` : `“${clear(m.subject).slice(0, 40)}”`}`, n: m.n });
  const ofOutlook = (m) => ({ id: `outlook:${m.id}`, kind: 'mail', name: `the mail from ${person(m.from).name || 'Outlook'}`, outlook: m.id });

  /** The one that is open or selected in Outlook on this PC. */
  async function open({ signal } = {}) {
    if (!office()?.ask) return null;
    const m = await office().ask('outlook', 'read', {}, { signal }).catch((e) => { if (signal?.aborted) throw e; return null; });
    return m?.id ? ofOutlook(m) : null;
  }
  /** @param name whom it is from, or words of it */
  async function find(name, { signal, count = 4 } = {}) {
    const said = clear(name), out = [];
    if (box()) {
      const got = await box().list(said ? { from: said } : {}, { count }).catch(() => null);
      let mails = got?.mails || [];
      if (!mails.length && said) mails = (await box().list({ words: said }, { count }).catch(() => null))?.mails || [];
      out.push(...mails.map(refOf));
    }
    signal?.throwIfAborted();
    if (!out.length && office()?.ask) out.push(...((await office().ask('outlook', 'list', { query: said, most: count }, { signal }).catch((e) => { if (signal?.aborted) throw e; return null; }))?.mails || []).map(ofOutlook));
    // Several mails of one person are told apart by what they are about.
    return out.slice(0, count);
  }

  async function read(ref, { signal } = {}) {
    let m;
    if (ref.outlook) {
      m = await office().ask('outlook', 'read', { id: ref.outlook }, { signal }).catch((e) => { if (signal?.aborted) throw e; throw new Trouble(e.code === 'nothing' ? 'That mail is not there any more.' : 'Outlook doesn’t show me that mail at the moment.', e.code === 'nothing' ? 'no-source' : 'no'); });
      m = { ...m, ...(FORWARDED.test(m.subject || '') ? {} : withoutQuotes(m.text || '')) };
    } else {
      if (!box()) throw new Trouble('That mail account is not connected any more.', 'no-source');
      m = await box().read(ref.n).catch((e) => { throw e.name === 'Trouble' || e.short ? new Trouble(e.message, e.code === 'gone' ? 'no-source' : 'no') : new Trouble('I couldn’t get that mail just now.'); });
      if (FORWARDED.test(m.subject || '') && m.whole) m = { ...m, text: m.whole };
    }
    signal?.throwIfAborted();
    const text = String(m.text || '').slice(0, LIMITS.letters), from = person(m.from), to = (Array.isArray(m.to) ? m.to.map(person) : String(m.to || '').split(/;\s*/).map(person)).filter((p) => p.name || p.address), files = Array.isArray(m.files) ? m.files.length : Number(m.files) || 0; // Outlook only counts them
    if (!text.trim() && !m.subject) throw new Trouble('That mail has no text.');
    const fields = head({ from, to, subject: m.subject, date: m.date });
    return {
      id: hashOf([ref.id, text]), kind: 'mail', name: ref.name, what: 'mail', stamp: hashOf([m.subject, text]), ref: ref.id,
      passages: [{ where: 'the mail', text }], tables: [], fields, unsure: [], scanned: false, held: 0,
      cut: m.more ? 'only the beginning, as it is very long' : files ? `only the mail itself, not ${files === 1 ? 'the file that is' : `the ${files} files that are`} attached` : '',
    };
  }
  return { find, open, read, fresh: async () => true, refOf }; // a mail does not change
};
module.exports.head = head;
