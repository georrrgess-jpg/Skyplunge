'use strict';
// Which next steps this user likes to be offered. A yes, a no and an offer that nobody answered are counted by the kind
// of step and fade with time, so that he stops asking what they never want and does not take one no for a no for ever.
const fs = require('fs');
const { write } = require('../safe-file');

const HALF = 30 * 86400e3; // after a month an answer counts for half
const APART_MS = 8 * 60e3; // offers of his own accord, "now and then"
const REST_MS = 60 * 60e3; // after two refusals in a row
const IGNORED = 0.35; // of a no: they may just not have heard it

const KINDS = [
  ['install', /\binstall(?:er|ation)?\b/i, 'installing something'],
  ['calendar', /\b(?:calendar|appointment|event)\b/i, 'the calendar'],
  ['reminder', /\b(?:remind|reminder|to-?do|alarm)\b/i, 'reminders'],
  ['sheet', /\b(?:excel|spreadsheet|sheet|csv)\b/i, 'saving it as a sheet'],
  ['mail', /\b(?:e-?mail|mail|send|reply|draft)\b/i, 'mail'],
  ['document', /\b(?:word|document|pdf|note|save)\b/i, 'saving it as a document'],
  ['book', /\b(?:book|order|buy|reserve)\b/i, 'booking'],
  ['open', /\b(?:open|show)\b/i, 'opening it'],
];
const kindOf = (text) => KINDS.find(([, re]) => re.test(text))?.[0] || 'other';
const nameOf = (kind) => KINDS.find(([k]) => k === kind)?.[2] || 'other next steps';

class Offers {
  /** @param how() 'quiet' | 'normal' | 'eager', see the settings */
  constructor({ file = '', how = () => 'normal', now = Date.now } = {}) {
    Object.assign(this, { file, how, now, kept: {}, row: 0, restTill: 0, last: 0, writing: Promise.resolve() });
    try {
      const saved = file && JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const [kind, c] of Object.entries(saved || {})) if (kind === 'other' || KINDS.some(([k]) => k === kind)) this.kept[kind] = { yes: Number(c.yes) || 0, no: Number(c.no) || 0, at: Number(c.at) || 0 };
    } catch {} // nothing learned yet
  }

  /** What is left of the answers by now. */
  score(kind) {
    const c = this.kept[kind];
    if (!c) return { yes: 0, no: 0 };
    const left = 0.5 ** (Math.max(0, this.now() - c.at) / HALF);
    return { yes: c.yes * left, no: c.no * left };
  }

  /** Whether this may be offered. @param own it is his own idea, and no part of the job's last sentence */
  may(text, { own = false } = {}) {
    const how = this.how(), { yes, no } = this.score(kindOf(text)), now = this.now();
    if (how === 'quiet' || now < this.restTill) return false;
    if (own && how !== 'eager' && now - this.last < APART_MS) return false;
    return no - yes < (how === 'eager' ? 2.6 : 1.6);
  }

  made() {
    this.last = this.now();
  }

  /** @param answer 'yes', 'no', or anything else when they went on with something else */
  heard({ question = '', learn = true } = {}, answer) {
    if (!learn) return;
    const kind = kindOf(question), was = this.score(kind), yes = answer === 'yes', no = answer === 'no';
    this.kept[kind] = { yes: Math.min(6, was.yes + (yes ? 1 : 0)), no: yes ? was.no / 2 : Math.min(6, was.no + (no ? 1 : IGNORED)), at: this.now() };
    this.row = no ? this.row + 1 : yes ? 0 : this.row;
    if (this.row >= 2) (this.restTill = this.now() + REST_MS), (this.row = 0);
    this.save();
  }

  /** For whatever shows what he keeps. */
  list() {
    return Object.keys(this.kept).map((kind) => ({ id: kind, name: `how you like offers about ${nameOf(kind)}`, at: 1 }));
  }
  forget(kind = '') {
    kind ? delete this.kept[kind] : (this.kept = {});
    this.row = this.restTill = 0;
    this.save();
  }
  save() {
    if (this.file) this.writing = this.writing.then(() => write(this.file, JSON.stringify(this.kept))).catch((e) => console.error('Offers:', e.message));
  }
}

module.exports = { Offers, kindOf };
