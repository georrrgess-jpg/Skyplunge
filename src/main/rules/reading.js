'use strict';
// What is in the file that has just landed: whether it is what the rule is about, and the values it needs.
// Most of it is settled on this PC. Only a document that has the right words in it is shown to the model, and
// only when a value is needed that cannot be found here; then its first page goes along, without card numbers.
const fs = require('fs');
const path = require('path');
const { extract, canRead, PICTURE } = require('../library/extract');
const { stem, split, plain } = require('../memory/words');
const { kinOf } = require('../library/synonyms');
const { blot } = require('../memory/secrets');
const { HERE, found, given, tidy, whole } = require('./fields');
const { needs } = require('./rule');

const LETTERS = 6000, BIG = 60 << 20;
// People say "invoice" for whatever asks for money; these are how such papers call themselves.
const PAPERS = [
  ['invoice', 'invoices', 'bill', 'bills', 'invoice', 'tax invoice', 'amount due', 'balance due', 'rechnung', 'facture', 'factura', 'fattura', 'factuur'],
  ['receipt', 'receipts', 'receipt', 'payment received', 'amount paid', 'quittung', 'kassenbon', 'reçu', 'recibo'],
  ['statement', 'statements', 'statement', 'closing balance', 'opening balance', 'kontoauszug'],
  ['contract', 'contracts', 'agreement', 'contract', 'agreement', 'hereinafter', 'vertrag'],
  ['resume', 'résumé', 'cv', 'cvs', 'resume', 'résumé', 'curriculum vitae', 'work experience'],
  ['payslip', 'payslips', 'pay stub', 'payslip', 'pay stub', 'net pay', 'gross pay', 'gehaltsabrechnung'],
  ['ticket', 'tickets', 'boarding pass', 'ticket', 'boarding pass', 'booking reference', 'e-ticket'],
];
const EMPTY = new Set('a an and the of for from to in on with my our your is are about that this any some new'.split(' '));

/** Whether a text is about this, going by its words. */
function about(what, text) {
  const has = text.toLowerCase().replace(/\s+/g, ' '), subject = what.toLowerCase().trim();
  const paper = PAPERS.find((p) => p.includes(subject));
  if (paper) return paper.some((w) => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[-]/g, '\\-')}(?![\\p{L}\\p{N}])`, 'u').test(has));
  const wanted = split(subject).filter((w) => !EMPTY.has(w)).map((w) => stem(plain(w))), there = new Set(split(has).map((w) => stem(plain(w))));
  return wanted.length > 0 && wanted.every((w) => there.has(w) || kinOf(w).some((k) => there.has(k)));
}

/** Whether it calls itself such a paper at its very beginning, so that nobody has to be asked whether it is one. */
function plainly(what, text) {
  const paper = PAPERS.find((p) => p.includes(what.toLowerCase().trim()));
  return !!paper && about(what, text.split('\n').filter((l) => l.trim()).slice(0, 5).join('\n').slice(0, 300));
}

const ASKS = {
  vendor: 'the short everyday name of the company or person that issued it, without Inc., Ltd. or GmbH', date: 'the date of the document as YYYY-MM-DD', amount: 'the total to pay, as a plain number such as 129.00',
  number: 'the number of the invoice, receipt or document',
};

class Reading {
  /** @param deps { once: text/once.js, ocr() a reader of pictures that is able, or null } */
  constructor({ once, ocr = () => null }) {
    Object.assign(this, { once, ocr });
  }

  /** The first words of a file, '' when there are none. */
  async words(file) {
    const { size } = await fs.promises.stat(file);
    if (size > BIG) return '';
    const texts = (r) => r.passages.map((p) => [p.head, p.text].filter(Boolean).join('\n')).join('\n').slice(0, LETTERS);
    if (canRead(file)) {
      const r = await extract(file, { pause: () => new Promise(setImmediate) }).catch(() => null), text = r ? texts(r) : '';
      if (text.trim().length > 20 || !/\.pdf$/i.test(file)) return text;
    } else if (!PICTURE.test(file)) return '';
    const reader = this.ocr();
    if (!reader) return '';
    const { layout } = require('../ocr/layout');
    const seen = await reader.read({ file, page: 1, calm: true, full: /\.pdf$/i.test(file) }).catch(() => null);
    return seen ? layout(seen).text.slice(0, LETTERS) : '';
  }

  /** @returns { fits, values }: whether the rule is about this file, and all that it needs. Values that nobody knows are missing. */
  async file(rule, file, { signal } = {}) {
    const { trigger: t } = rule, { name, ext } = path.parse(file), { mtimeMs } = await fs.promises.stat(file);
    const wanted = needs(rule).filter((f) => !HERE.has(f));
    const text = t.about || wanted.length ? await this.words(file) : '';
    if (t.about && !about(t.about, `${name.replace(/[_.-]+/g, ' ')}\n${text}`)) return { fits: false };
    return this.settle(rule, given({ name, ext, time: mtimeMs }), `${name}\n${text}`, wanted, signal);
  }

  /** @param mail { from: { name, address }, subject, text, date } */
  async mail(rule, mail, { signal } = {}) {
    const from = mail.from?.name || mail.from?.address || '', text = `${mail.subject || ''}\n${mail.text || ''}`.slice(0, LETTERS);
    if (rule.trigger.about && !about(rule.trigger.about, text)) return { fits: false };
    return this.settle(rule, given({ name: mail.subject || '', from, subject: mail.subject || '', time: Number(mail.date) || Date.now() }), text, needs(rule).filter((f) => !HERE.has(f)), signal);
  }

  async settle(rule, start, text, wanted, signal) {
    const values = { ...start, ...found(text) }, open = wanted.filter((f) => !values[f]), what = rule.trigger.about;
    // Its sender can be read here only where it is plainly such a paper. Of any other it is asked whether it is one.
    if (what && values.vendor && wanted.includes('vendor') && !open.length && !plainly(what, text.slice(text.indexOf('\n') + 1))) open.push('vendor');
    // A date that nobody finds is the day it came, so a date alone is no reason to ask.
    if (open.some((f) => f !== 'date') && text.trim().length > 20 && this.once) {
      const shape = `{"fits": true or false, ${open.map((f) => `${JSON.stringify(f)}: ${ASKS[f] || `the ${f}`}`).join(', ')}}`;
      const got = await this.once.data(`You read a document that has just arrived and give what is needed to file it, as ${shape}. Use "" for what does not stand in it, and never guess.`, { document: blot(text) },
        `${rule.trigger.about ? `"fits" is whether this really is or is about: ${rule.trigger.about}.` : '"fits" is true.'} Give the values.`, { signal });
      if (got?.fits === false && rule.trigger.about) return { fits: false };
      for (const f of open) if (['string', 'number'].includes(typeof got?.[f])) values[f] = tidy(f, got[f]);
    }
    return { fits: true, values: whole(values) };
  }
}

module.exports = { Reading, about, plainly };
