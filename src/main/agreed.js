'use strict';
// "Delete the notes May, June and July?" Yes. Then that yes is for these three, and nobody is asked again at each of them. It goes
// by the names in the question alone: a thing that it did not name is asked about as ever, and so is one of which Bob isn't sure
// that it is meant. Each name counts once. Never for what costs money, reaches other people, signs in or installs something.
const { mnemonic } = require('./menus/labels');
const { appOf } = require('./guides');
const { plain } = require('./outline');

const KINDS = [
  { ask: /^(?:delete|remove|erase|move)$/, press: /^(?:yes )?(?:delete|remove|erase|move to (?:the )?(?:trash|recycle bin|bin))\b/ },
  { ask: /^unsubscribe$/, press: /^(?:yes )?unsubscribe\b/ },
];
const VERB = /^(?:(?:ok|okay|so|shall i|should i|may i|can i|do you want me to|i will|i'll|go ahead and|really|now)[\s,]+)*(delete|remove|erase|unsubscribe|move)\b\s*/i;
// With any of these in it the question is about more, or about less, than a plain list.
const MORE = /\b(?:not|n't|except|but|without|keep|or|if|unless|other|others|rest|everything|all of|send|post|publish|share|forward|reply|submit|buy|pay|order|book|reserve|transfer|donate|subscribe|install|uninstall|sign|log ?in|account|permanently|forever|for good)\b/i;
const COUNTS = { both: 2, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const LEAD = new RegExp(`^(?:(?:the|these|those|this|that|your|my|following|old|\\d{1,2}|${Object.keys(COUNTS).join('|')})\\s+)*(?:(?!from\\b|of\\b)([a-z]+)\\s+(?=[\\p{Lu}\\d“"']))?`, 'u'); // "the three old notes May": what follows begins with a name
const BIN = /\s+(?:to (?:the )?(?:trash|recycle bin|bin)|from (?:the |my |your )?[\w ]{2,30}|in (?:the |my |your )?[\w ]{2,30})$/i;
// What a box may add that nobody has agreed to: “This deletes the folder and everything in it”.
const BIGGER = /\b(?:all|every\w*|entire|whole|linked|shared|contains?|including|permanently|(?:\d{2,}|[2-9]) (?:\w+ )?(?:items|files|notes|messages|photos|people|members|events))\b/i;
const LIVES_MS = 10 * 60e3, CHECK = 50002, ROW = 50007, KEEP = 40;

const one = (w) => w.replace(/(?<=\p{L}{3})s$/u, '');
const words = (s) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean); // every word counts: “Plan” is not “The plans”

/** @returns { kind, noun: "note", items: [the words of each] } or null when it does not name them one by one */
function named(question) {
  const text = question.replace(/[’]/g, "'").replace(/(?: now| please)?\s*\?.*$/s, '').trim(), m = VERB.exec(text), kind = m && KINDS.find((k) => k.ask.test(m[1].toLowerCase()));
  if (!kind) return null;
  let rest = text.slice(m[0].length).replace(/^unsubscribe/i.test(m[1]) ? /^(?:you |me )?from / : /^$/, '');
  const quotes = [...rest.matchAll(/[“"]([^”"]{1,80})[”"]/g)].map((q) => q[1]);
  if (MORE.test(rest.replace(/[“"][^”"]*[”"]/g, ' '))) return null;
  if (/^move$/i.test(m[1]) && !/\b(?:trash|recycle bin|bin)\b/i.test(rest)) return null;
  const lead = LEAD.exec(rest), count = Number(/\b\d{1,2}(?=\s+[a-z])/.exec(lead[0])?.[0]) || COUNTS[/\b(?:both|two|three|four|five|six|seven|eight|nine|ten)\b/i.exec(lead[0])?.[0].toLowerCase()] || 0;
  let noun = lead[1] || '';
  const colon = /^([^:“"]{0,40}[a-z])\s*:\s+/.exec(rest);
  if (quotes.length) noun ||= /([a-z]+)(?: (?:called|named))?\s*$/.exec(rest.slice(0, rest.search(/[“"]/)).replace(/\bfrom\s*$/, ''))?.[1] || '';
  else if (colon) [noun, rest] = [colon[1].trim().split(/\s+/).at(-1), rest.slice(colon[0].length)];
  else rest = rest.slice(lead[0].length);
  const n = count || (colon && (Number(/\b\d{1,2}\b/.exec(colon[1])?.[0]) || COUNTS[/\b(?:both|two|three|four|five|six|seven|eight|nine|ten)\b/i.exec(colon[1])?.[0].toLowerCase()])) || 0;
  const list = quotes.length ? quotes : rest.replace(BIN, '').split(/\s*,\s*(?:and\s+)?|\s+and\s+/i);
  const items = list.map(words);
  // "Delete these three alarms?" names none of them, and "the old notes" is no name either.
  if (!items.length || items.length > KEEP || items.some((i) => !i.length) || (n && n !== items.length)) return null;
  if (!quotes.length && !list.every((s) => /^[\p{Lu}\d]/u.test(s.trim()) || /\.\w{2,4}$/.test(s.trim()))) return null;
  if (new Set(items.map((i) => i.join(' '))).size !== items.length) return null;
  return { kind, noun: noun ? one(noun.toLowerCase()) : '', items };
}

class Agreed {
  constructor() {
    this.now = null;
  }

  /** They have said yes to this question. */
  yes(bob, question) {
    const about = bob.settings.get('approval') === 'risky' ? named(question || '') : null;
    this.now = about && { ...about, text: question, names: about.items.length, at: Date.now(), said: bob.goal?.said.length || 0, app: this.where(bob) };
  }

  no() {
    this.now = null;
  }

  /** The very question that they have just said yes to, before the next of its things. Then they need not hear it again. */
  heard(bob, question) {
    const { now } = this;
    return !!now && now.text === question && now.items.length < now.names && Date.now() - now.at < LIVES_MS && (bob.goal?.said.length || 0) === now.said && this.where(bob) === now.app;
  }

  /**
   * "Unsubscribe from Garden Weekly and Deal Hunter?" Yes, then one of them, and "done". What has not had its turn, said once.
   * Only when one of them has gone this way: all of them at a stroke, with a key, is a way of its own.
   */
  left(bob) {
    const { now } = this;
    if (!now || now.told || now.items.length === now.names || (bob.goal?.said.length || 0) !== now.said) return [];
    now.told = true;
    return now.items.map((i) => i.join(' '));
  }

  where(bob) {
    const w = bob.front?.();
    return w ? `${w.exe} ${appOf(w)}` : '';
  }

  /** Which of the names that are left a thing on the screen is called by, exactly and in all its words. -1 when none */
  which(name) {
    const { items, noun } = this.now, bag = (l) => l.filter((w) => !noun || one(w) !== noun).sort().join(' '), own = bag(words(name));
    return own ? items.findIndex((i) => bag(i) === own) : -1;
  }

  /**
   * Whether the press that would be asked about now is one that they have agreed to by name.
   * @param question "Click “Delete”?"  @param target { hit } what is about to be pressed
   */
  async covers(bob, question, target) {
    const { now } = this, label = plain(mnemonic(target?.hit?.name || ''));
    if (!now || !label || !/^Click “/.test(question) || !now.kind.press.test(label)) return false;
    if (Date.now() - now.at > LIVES_MS || (bob.goal?.said.length || 0) !== now.said || this.where(bob) !== now.app) return this.no(), false;
    if (/\b(?:permanently|forever|all|everything|account|and)\b/.test(label)) return false;
    const taken = (list) => (now.items = now.items.filter((_, i) => !list.includes(i)), now.items.length || this.no(), true);
    const own = label.replace(now.kind.press, '').replace(/ now$/, '').trim(), says = words(own).filter((w) => !now.noun || one(w) !== now.noun);
    if (says.length) {
      const i = this.which(own); // “Delete Note June”
      return i >= 0 && taken([i]);
    }
    // “Delete” alone: then it goes for what is marked, or else for what he has opened or pressed just before.
    const p = bob.pressed, list = await Promise.resolve(bob.uia.outline?.(bob.input.foreground(), { patience: 500 })).catch(() => null);
    if (!list?.items || (list.notes || []).some((n) => n.front && BIGGER.test(n.name || ''))) return false;
    const marked = [...new Set(list.items.filter((r) => r.on && r.name && (r.type === CHECK || r.type === ROW)).map((r) => r.name))].map((n) => this.which(n));
    if (marked.length) return marked.every((i) => i >= 0) && new Set(marked).size === marked.length && taken(marked);
    if (p && (bob.tried !== p.tried + 1 || (bob.input.lastUserAt || 0) > p.at)) return false; // a key, or their own hand, may have gone on to another one
    const i = p?.hit?.name && String(p.hwnd) === String(target.hit.hwnd || p.hwnd) ? this.which(p.hit.name) : -1;
    return i >= 0 && taken([i]);
  }
}

module.exports = { Agreed, named };
