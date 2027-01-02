'use strict';
// "Delete the notes May, June and July?" Yes. Then that yes is for these three, and nobody is asked again at each of them. It goes
// by the names in the question alone: a thing that it did not name is asked about as ever, and so is one of which Bob isn't sure
// that it is meant. Each name counts once. Never for what costs money, reaches other people, signs in or installs something.
// The box that a press brings up belongs to that press: who has said yes to deleting "May" is not asked once more when the program
// asks the same. And "yes, but keep the train ticket" is a yes to the others.
const { mnemonic } = require('./menus/labels');
const { appOf } = require('./guides');
const { plain } = require('./outline');

const KINDS = [
  { ask: /^(?:delete|remove|erase|move)$/, press: /^(?:yes )?(?:delete|remove|erase|move to (?:the )?(?:trash|recycle bin|bin))\b/ },
  { ask: /^unsubscribe$/, press: /^(?:yes )?unsubscribe\b/ },
];
const VERB = /^(?:(?:ok|okay|so|shall i|should i|may i|can i|do you want me to|i will|i'll|go ahead and|really|now)[\s,]+)*(delete|remove|erase|unsubscribe|move)\b\s*/i;
// With any of these in it the question is about more, or about less, than a plain list.
const MORE = /\b(?:not|n't|except|but|without|keep|or|if|unless|other|others|rest|everything|all of|send|post|publish|share|forward|reply|submit|buy|pay|order|book|reserve|transfer|donate|subscribe|install|uninstall|sign|log ?in|account|permanently)\b/i;
const COUNTS = { both: 2, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const LEAD = new RegExp(`^(?:(?:the|these|those|this|that|your|my|following|old|\\d{1,2}|${Object.keys(COUNTS).join('|')})\\s+)*(?:(?!from\\b|of\\b)([a-z]+)\\s+(?=[\\p{Lu}\\d“"']))?`, 'u'); // "the three old notes May": what follows begins with a name
const GOOD = /\s+(?:for good|forever|for ever)\b/gi; // that says what it means, and makes the yes no smaller
const BIN = /\s+(?:to (?:the )?(?:trash|recycle bin|bin)|from (?:the |my |your )?[\w ]{2,30}|in (?:the |my |your )?[\w ]{2,30})$/i;
// What a box may add that nobody has agreed to: “This deletes the folder and everything in it”.
const BIGGER = /\b(?:all|every\w*|entire|whole|linked|shared|contains?|including|permanently|(?:\d{2,}|[2-9]) (?:\w+ )?(?:items|files|notes|messages|photos|people|members|events))\b/i;
const SURELY = /^(?:(?:yes|confirm)\b(?: please)? (?:unsubscribe|unsubscription)(?: me)?|confirm unsubscribing)(?: now)?$/;
const COSTLY = /\b(?:accounts?|delet\w+|permanently|member(?:ship)?|plans?|paid|premium|subscription (?:ends|fee)|refunds?|fees?|charges?|contract|orders?)\b|[€$£]\s?\d/i;
const LIVES_MS = 10 * 60e3, FOLLOWS_MS = 60e3, CHECK = 50002, ROW = 50007, KEEP = 40;

const one = (w) => w.replace(/(?<=\p{L}{3})s$/u, '');
const words = (s) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean); // every word counts: “Plan” is not “The plans”

/** @returns { kind, noun: "note", items: [the words of each] } or null when it does not name them one by one */
function named(question) {
  const text = question.replace(/[’]/g, "'").replace(GOOD, '').replace(/(?: now| please)?\s*\?.*$/s, '').trim(), m = VERB.exec(text), kind = m && KINDS.find((k) => k.ask.test(m[1].toLowerCase()));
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

const DELETES = /\b(?:delete|remove|erase|get rid of|throw (?:away|out)|clear out|recycle bin|trash|gone)\b/i, STAYS = /\b(?:stays?|keep|kept|leave|left|remains?|not|except|without)\b/i;
/**
 * A question in his own words: "Garage draft 1, 2 and 3 would be gone for good; the signed one stays. Shall I delete them?"
 * Only what stands there as a thing by itself counts, so a word that names nothing on the screen does no harm.
 */
function spoken(question) {
  const text = String(question || '').replace(/[’]/g, "'").replace(GOOD, '');
  if (!DELETES.test(text) || /\b(?:send|pay|buy|order|book|publish|post|submit|all|every\w*)\b/i.test(text)) return null;
  const own = named(text);
  if (own) return own;
  const items = [];
  for (const part of text.split(/[;:!?\n]|\.(?=\s|$)/)) {
    if (STAYS.test(part)) continue;
    let last = '';
    for (const raw of part.split(/\s*,\s*(?:and\s+)?|\s+and\s+/i)) {
      let s = raw.replace(/^.*?\b(?:delete|remove|erase|get rid of|throw (?:away|out)|clear out)\b\s*/i, '').replace(/\b(?:would|will|are|is|can|could|from|in|go(?:es)?|may|might)\b.*$/i, '').trim().replace(LEAD, '').replace(/[“”"]/g, '').trim();
      if (/^\d+$/.test(s) && /\d+$/.test(last)) s = last.replace(/\d+$/, s); // "draft 1, 2 and 3"
      if (words(s).length && /^[\p{Lu}\d]|\.\w{2,5}$/u.test(s)) items.push(words((last = s)));
    }
  }
  return items.length && items.length <= KEEP && new Set(items.map((i) => i.join(' '))).size === items.length ? { kind: KINDS[0], noun: '', items } : null;
}

const YES = /^(?:(?:hey |ok |okay )?bob[,!. ]+)?(?:yes|yeah|yep|yup|sure|ok|okay|fine|go ahead|do it|please do|right)(?:[,. ]+(?:please|do it|do that|go ahead|go on|all of them|delete them|remove them))?[,.; ]+/i;
const KEEPS = /^(?:(?:but |just |only |and )*(?:keep|leave(?! out\b)|not|don't (?:delete|remove|touch|take)|spare|skip|leave out)|(?:but )?(?:(?:all |everything |all of them )?(?:except(?: for)?|without|apart from|other than)|(?:all|everything) but))\s+(?:for )?(?!(?:it|them|that|those|this|me|now|yet|today|tomorrow|tonight|later|before|until|if|when|in|at|like|so|all|any\w*|to)\b)(.{2,60}?)(?: (?:out|alone|there|please|though|where (?:it|they) (?:is|are)))*[.!\s]*$/i;
// "Yes, but take Karl out, he's on holiday": out of what was asked about, and the reason is none of the names. "Remove" would be the deed itself.
const TAKES_OUT = /^(?:(?:but|just|only|and) )*take (?!(?:it|them|that|those|this|me|all|any\w*)\b)(.{2,60}?) (?:out|off)(?: of (?:it|there|that)| (?:the )?list)?(?: please| though)*[.!\s]*$/i;
const WHY = /(?:,? (?:because|since)|, (?:as|(?:he|she|it|that)(?:'s| is| has| was| won't| can't)|they(?:'re| are| have| won't| can't)|i(?:'m| have| don't)|we(?:'re| have| don't))) [^,;]*$/i;
/** "Yes, but keep the train ticket", "yes, except the last two": what stays, or ''. Nothing else may be in it. */
function spared(text) {
  const t = String(text || '').replace(/[‘’]/g, "'").trim(), yes = YES.exec(t), rest = yes && t.slice(yes[0].length).replace(WHY, '').trim(), what = yes && (KEEPS.exec(rest) || TAKES_OUT.exec(rest))?.[1] || '';
  return /\b(?:also|then|send|open|make|add|delete|move|and (?:the|then|also)? ?\w+ (?:it|them))\b|\?/i.test(what) ? '' : what;
}

const fileName = (s) => plain(s.replace(/\.\w{2,5}$/, '')), LATELY_MS = 7 * 86400e3;

const OPENS = /^(?:(?:hey |ok(?:ay)? )?bob\b[,!. ]*)?(?:yes|yeah|yep|yup|sure|ok|okay|of course|please do)\b[\s,.!]*/i;
const PLAIN = new Set('a an the it them that this those these one ones please do go ahead and for on at to in of with from my me you can just now then yes yeah ok okay sure right exactly is are be will all both as said same'.split(' '));
/**
 * "Yes, buy it, the 39 one on Friday": a yes that only says over again what was asked. A word of its own in it may be a change,
 * and then it is none.
 */
function echoes(text, question) {
  const t = String(text).replace(/[‘’]/g, "'"), m = OPENS.exec(t);
  if (!m || /\bor\b/i.test(question) || /\?|\b(?:no|not|don't|but|wait|stop|except|instead|only|if|after|before|first|until|unless|later|or)\b/i.test(t)) return false;
  const tokens = (s) => s.toLowerCase().match(/[\p{L}]+(?:'[\p{L}]+)?|\d+(?:[.,:]\d+)*/gu) || [], asked = new Set(tokens(String(question))), rest = tokens(t.slice(m[0].length));
  return rest.length > 0 && rest.every((w) => asked.has(w) || PLAIN.has(w));
}

class Agreed {
  constructor() {
    this.now = null;
    this.step = null; // the last press that was agreed to
  }

  /** They have said yes to this question. Another one in between does not use up what this one has named. */
  yes(bob, question, { own = false } = {}) {
    const about = bob.settings.get('approval') !== 'risky' ? null : own ? spoken(question || '') : named(question || '');
    if (about) this.now = { ...about, text: question, names: about.items.length, at: Date.now(), said: bob.goal?.said.length || 0, app: this.where(bob), own };
  }

  no() {
    this.now = this.step = null;
  }

  /** "Yes, but keep the train ticket": the question without that. */
  narrow(bob, question, spares) {
    const q = question.replace(/[’]/g, "'"), about = named(q), kept = words(spares).filter((w) => w.length > 2 && !/^(?:the|one|ones|that|this|with|from|file|files)$/.test(w));
    this.now = this.step = null;
    if (bob.settings.get('approval') !== 'risky' || !DELETES.test(q)) return;
    const n = /\b(?:the |all |these |those )?(\d{1,3}|two|three|four|five|six|seven|eight|nine|ten)\b(?! (?:days|weeks|months|years))/i.exec(q)?.[1].toLowerCase(), count = Number(n) || COUNTS[n] || 0;
    const items = about ? about.items.filter((i) => !kept.every((w) => i.includes(w))) : [];
    this.now = {
      kind: about?.kind || KINDS[0], noun: about?.noun || '', items, names: items.length, text: '', at: Date.now(), said: bob.goal?.said.length || 0, app: this.where(bob),
      kept, most: about ? items.length : Math.max(0, count - 1), fresh: !/\b(?:this week|today|new(?:est|er)?|recent)\b/i.test(q.replace(/\b(?:keep|leave|not|without|except)\b.*$/i, '')) && /\b(?:this week|today|new(?:est|er)?|recent)\b/i.test(q), told: true,
    };
  }

  /**
   * Whether files that are about to go to the Recycle Bin are those that they have said yes to: called by these names, or no more of them than
   * the question spoke of, and none that was to stay.
   * @param files [{ name, at }]
   */
  files(bob, files) {
    if (files?.some((f) => f.fresh)) return false; // what was worked on lately in a folder that “can go” they have to hear of first
    const { now } = this;
    if (!now || now.kind !== KINDS[0] || !files?.length || Date.now() - now.at > LIVES_MS || (bob.goal?.said.length || 0) !== now.said) return false;
    const own = files.map((f) => now.items.findIndex((i) => [plain(f.name), fileName(f.name)].includes(i.join(' '))));
    if (own.every((i) => i >= 0) && new Set(own).size === own.length) return (now.items = now.items.filter((_, i) => !own.includes(i))), now.most !== undefined && (now.most -= own.length), true;
    if (!now.kept?.length || now.items.length || files.length > now.most) return false;
    if (files.some((f) => now.kept.every((w) => words(f.name).includes(w)) || (now.fresh && !(Date.now() - f.at > LATELY_MS)))) return false;
    now.most -= files.length;
    return true;
  }

  /** A press that was asked about, or named before, is on its way. What the program asks about it next belongs to it. */
  went(bob, question, target) {
    const hit = target?.hit;
    this.step = hit?.name ? { question, name: hit.name, at: Date.now(), hwnd: String(hit.hwnd || bob.input.foreground() || ''), app: this.where(bob), said: bob.goal?.said.length || 0 } : null;
  }

  /** Whether this is the program's own box about what they have just said yes to, and says nothing that they did not know. */
  follows(bob, question, hit, list) {
    const { step } = this, p = bob.pressed, was = plain(mnemonic(step?.name || '')), label = plain(mnemonic(hit?.name || ''));
    if (!step || !label || Date.now() - step.at > FOLLOWS_MS || (bob.goal?.said.length || 0) !== step.said || this.where(bob) !== step.app) return false;
    if (p?.hit?.name !== step.name || p.at < step.at || (bob.input.lastUserAt || 0) > p.at) return false; // something else was pressed since
    const boxed = list?.items?.some((r) => r.front && r.name === hit.name), text = (list?.notes || []).filter((n) => !boxed || n.front).map((n) => n.name).join('\n');
    const kind = KINDS.find((k) => k.press.test(was)) ;
    // “Unsubscribe from all”, and on the next page “Yes, unsubscribe”: the same once more. Not when it takes an account or a paid plan with it.
    if (kind === KINDS[1] && !boxed && SURELY.test(label) && question.replace(/^[^?]*\?\s*/, '') === '' && !COSTLY.test(`${label}\n${text}`) && (list?.notes || list?.items)) return true;
    if (kind) return boxed && !p.hit.front && (kind.press.test(label) || /^(?:yes|ok)$/.test(label)) && !/\b(?:all|everything|account)\b/.test(label) && !BIGGER.test(text);
    // "Register", and on the next page "Confirm registration", with nothing new in it.
    return /^(?:register|sign (?:me )?up|enroll?)\b/.test(was) && /^(?:confirm|complete|finish)\b.*\b(?:registration|sign ?up|enrol\w*)\b/.test(label) && question.replace(/^[^?]*\?\s*/, '') === '';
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
   * @returns true, false, or 'other' when it goes for something that the question did not name
   */
  async covers(bob, question, target) {
    const { now } = this, hit = target?.hit, label = plain(mnemonic(hit?.name || ''));
    if (!label || !/^(?:Click|Press) “/.test(question) || (!now && !this.step)) return false;
    let list;
    const look = async () => (list ??= (await Promise.resolve(bob.uia.outline?.(bob.input.foreground(), { patience: 500 })).catch(() => null)) || false);
    if (this.step && bob.pressed?.hit?.name === this.step.name && this.follows(bob, question, hit, await look())) return true;
    if (!now || !now.items.length || !now.kind.press.test(label)) return false;
    if (Date.now() - now.at > LIVES_MS || (bob.goal?.said.length || 0) !== now.said || (this.where(bob) !== now.app && !now.own)) return this.no(), false;
    if (/\b(?:permanently|forever|all|everything|account|and)\b/.test(label)) return 'other';
    const taken = (list) => (now.items = now.items.filter((_, i) => !list.includes(i)), now.items.length || (this.now = null), true);
    const own = label.replace(now.kind.press, '').replace(/ now$/, '').trim(), says = words(own).filter((w) => !now.noun || one(w) !== now.noun);
    if (says.length) {
      const i = this.which(own); // “Delete Note June”
      return i >= 0 ? taken([i]) : 'other';
    }
    // The button in the row of one of them.
    if (hit.by?.name && /^beside /.test(hit.mark || '')) {
      const i = this.which(hit.by.name);
      if (i >= 0) return taken([i]);
      if (hit.by.type === ROW) return 'other';
    }
    // “Delete” alone: then it goes for what is marked, or else for what he has opened or pressed just before.
    const p = bob.pressed;
    await look();
    if (!list?.items || (list.notes || []).some((n) => n.front && BIGGER.test(n.name || ''))) return false;
    const marked = [...new Set(list.items.filter((r) => r.on && r.name && (r.type === CHECK || r.type === ROW)).map((r) => r.name))].map((n) => this.which(n));
    if (marked.length) return marked.every((i) => i >= 0) ? new Set(marked).size === marked.length && taken(marked) : 'other';
    if (p && (bob.tried !== p.tried + 1 || (bob.input.lastUserAt || 0) > p.at)) return false; // a key, or their own hand, may have gone on to another one
    const i = p?.hit?.name && String(p.hwnd) === String(target.hit.hwnd || p.hwnd) ? this.which(p.hit.name) : -1;
    return i >= 0 && taken([i]);
  }
}

module.exports = { Agreed, named, spoken, spared, echoes };
