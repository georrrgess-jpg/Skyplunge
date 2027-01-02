'use strict';
// Which next steps this user likes to be offered. A yes, a no and an offer that nobody answered are counted by the kind
// of step and fade with time, so that he stops asking what they never want and does not take one no for a no for ever.
const fs = require('fs');
const { write } = require('../safe-file');
const { classifyAnswer } = require('../risk');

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

// How people take an offer or put it off, where "not" is no "no". For offers of a next step only: a question before something
// risky wants a plain yes, see ../risk.js.
const flat = (text) => String(text).trim().replace(/[‘’]/g, "'").replace(/^(?:(?:o+h+|a+h+|hey|ok|okay|well|hm+|uh|um|bob)[\s,.!]+)*/i, '').replace(/(?:[\s,]+(?:bob|thanks|thank you))*[\s.!?]*$/i, '');
const TAKES = /^(?:(?:yes|yeah|sure|okay|ok|please|and)[\s,]+)*(?:why not|(?:i )?(?:don'?t|do not) (?:see|know) why not|(?:it |that )?(?:can'?t|couldn'?t|wouldn'?t|won'?t|doesn'?t) hurt|if you (?:don'?t|do not|wouldn'?t) mind|(?:i |i'?d )?(?:wouldn'?t|don'?t|do not) mind(?: (?:that|it|at all))?|no (?:problem|objections?)|not a bad idea|(?:i(?:'d| would) (?:like|love|appreciate) (?:that|it)|i(?:'d| would) love (?:you )?to)|(?:that|it)(?:'d| would|'ll| will)(?: be)? (?:great|good|nice|lovely|helpful|perfect|wonderful|amazing|awesome|fantastic|useful|kind(?: of you)?|help(?: a lot)?)|(?:good|great|nice|excellent) (?:idea|thinking|call)|(?:do|go) (?:for it|ahead)|please(?: do)?|you (?:may|can|should)|(?:yes|yeah|sure|ok|okay)[\s,]+do that|do that|let'?s do (?:it|that))(?:[\s,]+(?:please|then|go ahead|do it|do that))*$/i;
const LATER = /^(?:(?:no|yes|yeah|sure|maybe|perhaps|hm+)[\s,]+)*(?:(?:maybe|perhaps|ask me|do (?:it|that)|we can do (?:it|that))[\s,]*(?:a bit |a little )?(?:later|another time|some other time|tomorrow)|(?:not (?:now|right now|yet|just yet|today|at the moment)|later(?: (?:today|on|maybe))?|in a (?:bit|while|minute|moment)))(?:[\s,]+(?:maybe|please|perhaps|though))*$/i;
// "Good, do the first thing you said, but don't lose the originals": a yes to what he named first. Nothing of his takes an original away.
const FIRST = /^(?:(?:good|great|nice|cool|fine|perfect|yes|yeah|okay|ok|well|then|please|alright)[\s,]+)*(?:(?:do|take|try|make|start with|begin with|go with|go for|let's (?:do|go with|start with)) )?(?:the first(?: (?:one|thing|of (?:those|them)))?|that first one)(?: (?:that )?you (?:said|named|mentioned|suggested|offered))?(?:[\s,]+(?:please|then))?(?:[\s,]+(?:but |and |just )*(?:(?:don'?t|do not|without) (?:lose|losing|delete|deleting|touch|touching|change|changing|overwrite|overwriting)|keep|leave) (?:me )?(?:the |my )?(?:originals?|old ones?)(?: (?:alone|as (?:they are|it is)))?)?$/i;
/** @returns 'yes' | 'no' | 'later' | 'other': what somebody says to "Should I put it in your calendar?" */
function answered(text) {
  const t = flat(text);
  const a = TAKES.test(t) || FIRST.test(t) ? 'yes' : LATER.test(t) ? 'later' : classifyAnswer(text);
  return a === 'other' && t ? classifyAnswer(t) : a; // "ooh yes"
}

/** Which of the two is meant: "Word.", "today", "the second one". @param like(a, b) how alike two words are  @returns one of `among`, or undefined */
function which(text, among = [], like = (a, b) => Number(a === b)) {
  const t = flat(text).replace(/^(?:(?:the|i (?:mean|meant|said)|no|oh)[ ,]+)+/i, ''), n = /^(?:(first|former)|(second|latter|last|other))(?: one| day)?$/i.exec(t);
  if (n) return among[n[1] ? 0 : among.length - 1];
  const [best] = among.map((x) => ({ x, s: Math.max(...[x.to, ...x.to.split(',')].filter((s) => s.trim()).map((s) => like(t, s.trim()))) })).sort((p, q) => q.s - p.s);
  return best?.s > 0.75 ? best.x : undefined;
}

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

  /** @param answer 'yes', 'no', 'later', or anything else when they went on with something else */
  heard({ question = '', learn = true } = {}, answer) {
    if (!learn || answer === 'later') return; // a bad moment says nothing about what they like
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

module.exports = { Offers, kindOf, answered, which };
