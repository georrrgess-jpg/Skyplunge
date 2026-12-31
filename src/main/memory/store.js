'use strict';
// What Bob knows about the user, kept in one file on this PC. Which of it goes
// along with a request is decided here, by rules, without asking anybody.
const fs = require('fs');
const EventEmitter = require('events');
const { writeSync, hurt, drop } = require('../safe-file');
const { split, stem, terms } = require('./words');
const { isSecret, isDelicate } = require('./secrets');
const { ALL, weighty, mayGo, standing, onlyNames } = require('./bearing');
const { tidy, against, endOf, isOver, isPassing, slotOf, slotName, LONGEST } = require('./facts');

const MOST = 400; // facts
const BUDGET = 270; // letters of facts that go along at once: with the words around them about 80 tokens
const ENOUGH = 0.9; // of what fits less than this, nothing goes along
const UNDO_MS = 10 * 60e3;

// Different words for the same thing.
const SAME = [
  'manager boss supervisor', 'wife husband spouse', 'mother mom mum', 'father dad', 'landlord landlady', 'doctor gp physician', 'colleague coworker teammate', 'kid child children son daughter',
  'flight fly plane airline', 'email mail inbox', 'reply answer respond', 'photo picture image', 'invoice bill', 'meeting appointment', 'car vehicle', 'holiday vacation', 'apartment flat', 'house home', 'phone mobile', 'spreadsheet excel', 'slide presentation powerpoint deck', 'store shop', 'song music playlist', 'colour color', 'birthday birthdate', 'job work',
].map((g) => new Set(g.split(' ').map(stem)));
const kin = new Map();
for (const g of SAME) for (const w of g) kin.set(w, g);

// A request of one kind, and the facts that matter to it though they share no word.
const TOPICS = [
  [/\b(?:flights?|fly|plane|airlines?|airfare|boarding|check ?in)\b/, /\b(?:fly|flights?|aisle|window seats?|legroom|airlines?|airport|luggage|frequent flyer|economy|business class)\b/],
  [/\b(?:trip|travel|hotels?|airbnb|train|book me|holiday|vacation)\b/, /\b(?:travel|hotels?|aisle|window seats?|airport|train|live in)\b/],
  [/\b(?:restaurants?|dinner|lunch|breakfast|brunch|recipes?|cook|meals?|takeaway|takeout|food|groceries|eat|table for)\b/, /\b(?:vegan|vegetarian|pescatarian|gluten|dairy|lactose|halal|kosher|allergic|eat|food|spicy|nuts?|cook|meat|fish|shellfish)\b/],
  [/\b(?:e-?mails?|reply|write (?:to|back)|letter|message to|draft)\b/, /\b(?:sign (?:my|off|with|as)|signature|tone|formal|informal|(?:my|full) name is|my e-?mails?)\b/],
  [/\b(?:deliver\w*|ship(?:ping)?|order (?:me|a|some)|checkout|directions|nearest|near me|nearby|commute|route)\b/, /\b(?:my (?:home |work )?address|i (?:live|work) (?:in|at|for)|my office is|zip|post ?code)\b/],
  [/\b(?:restaurants?|table for|cinema|movies?|plumber|electrician|hairdresser|barber|pharmacy|supermarket|things to do|events? (?:near|this|in)|concerts?)\b/, /\bi live in\b/],
  [/\b(?:how (?:far|tall|heavy|hot|cold|high|deep|fast)|convert|distance|temperature|weigh\w*)\b/, /\b(?:metric|imperial|celsius|fahrenheit)\b/],
  [/\b(?:schedule|meetings?|appointments?|calendar|book (?:a )?(?:call|time)|reschedule)\b/, /\b(?:meetings?|working hours|work (?:hours|from|until|on)|calendar|before (?:9|10|11|noon)|after \d|day off|lunch break)\b/],
  [/\b(?:shoes?|shirts?|trousers|jeans|jacket|clothes|dress|size|sneakers|buy me)\b/, /\bsize\b/],
  [/\b(?:play|music|songs?|playlist)\b/, /\b(?:spotify|apple music|youtube music|tidal|listen|music)\b/],
  [/\b(?:gift|present|birthday)\b/, /\bbirthday\b/],
  [/\bphone\b(?! (?:number|call)\b)/, /\b(?:iphone|pixel|galaxy|android|samsung|oneplus|xiaomi|nokia|motorola)\b/],
  [/\b(?:charts?|graphs?|colou?rs?|red and green|heat ?map)\b/, /\bcolou?r.?blind\b/],
  [/\b(?:sleep|bedtime|go to bed|wake up|get up|alarm)\b/, /\b(?:mornings?|night shifts?|get up|sleep|go to bed)\b/],
  [/\b(?:fill (?:in|out)|form|sign (?:me )?up|register|application)\b/, /\bmy (?:(?:full|first|last) name|address|phone number|email|work email|birthday|company|job) is\b/],
];
// Words that many facts and requests have in common by chance.
const LOOSE = new Set('folder file document window tab page name time day week work thing new old go goes open close save use always never usually prefer like love hate send write read look find search live people good best number app program home place first last start stop play put take show today tomorrow list'.split(' ').map(stem));
// How to talk to them matters whatever it is about.
const ALWAYS = /^(?:(?:always |please )?(?:call me|(?:answer|reply|speak|talk)\b)|keep (?:your )?answers\b)/i;
const APPS = { excel: /\bExcel\b/, excelweb: /\bExcel\b/, gsheets: /\bGoogle Sheets?\b/i, word: /\bWord\b/, gdocs: /\bGoogle Docs?\b/i, gmail: /\bGmail\b/i, outlook: /\bOutlook\b/i, outlookweb: /\bOutlook\b/i, vscode: /\b(?:VS ?Code|Visual Studio Code)\b/i, powerpoint: /\bPowerPoint\b/i, gslides: /\bGoogle Slides\b/i, notion: /\bNotion\b/, slack: /\bSlack\b/i, teams: /\bTeams\b/ };

// Something for somebody: what that person likes matters, though they only said "my wife".
const FOR_SOMEBODY = /\b(?:gifts?|presents?|flowers?|surprise|buy|order|cook|dinner|lunch|restaurants?|recipes?|cake|party|birthday|anniversary|book|plan)\b/;
const ABOUT_SOMEBODY = /\b(?:likes?|loves?|hates?|dislikes?|doesn.t (?:like|eat|drink)|allergic|favou?rite|size|wears?|eats?|drinks?|vegan|vegetarian|birthday|collects?|wants?|prefers?)\b/i;

// What Dana drinks is no matter in a mail to her; that she likes them short is.
const TO_SOMEBODY = /\b(?:write|e-?mail|mail|message|text|reply|answer|tell|draft|send|call)\b/i;
const MANNER = /\b(?:mails?|e-?mails?|messages?|bullet|formal|informal|short|brief|calls?|phone|speaks?|language|pronouns?|goes by|nickname)\b/i;

/** The names in a fact: words with a capital that do not just begin it, unless what follows shows that it is one. */
function namesIn(text) {
  const words = text.match(/\p{L}[\p{L}'’-]*/gu) || [];
  return new Set(words.filter((w, i) => /^\p{Lu}/u.test(w) && !/^I(?:['’]|$)/.test(w) && (i > 0 || (/^(?:is|has|likes|works|lives|and)$/.test(words[1] || '') || /['’]s$/.test(w)) && !/^(?:My|Our|The|This|It)$/.test(w))).flatMap((w) => split(w)).map(stem));
}

/** @returns the text as it is kept; throws in words for the user when it cannot be */
function fit(text) {
  const t = tidy(text);
  if (t.length < 3) throw new Error('That is too short to remember.');
  if (t.length > LONGEST) throw new Error(`Please keep it under ${LONGEST} characters.`);
  if (isSecret(t)) throw new Error('I don’t keep passwords, codes or card numbers. A password manager is the safe place for those.');
  return t;
}

class Memory extends EventEmitter {
  /** @param wanted () => whether the user wants Bob to remember */
  constructor({ file, wanted = () => true, now = Date.now }) {
    super();
    Object.assign(this, { file, wanted, now });
    this.items = []; // { id, text, at, by: 'you' | 'bob' }
    this.last = null; // the latest change, to take it back
    this.next = 1;
    try {
      const { items } = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const f of items) if (typeof f?.text === 'string' && f.text) this.items.push({ id: this.next++, text: f.text.slice(0, LONGEST), at: Number(f.at) || 0, by: f.by === 'bob' ? 'bob' : 'you' });
    } catch (e) {
      if (e.code === 'ENOENT') return;
      fs.copyFile(file, `${file}.damaged`, () => {}); // not lost for good when the next one is written
      hurt(file);
    }
  }

  save() {
    writeSync(this.file, JSON.stringify({ items: this.items.map(({ text, at, by }) => ({ text, at, by })) }, null, 1));
    this.emit('change');
  }

  get(id) {
    return this.items.find((f) => f.id === id);
  }

  /** What to go back to, for UNDO_MS. */
  before(how) {
    this.last = { how, items: this.items.slice(), at: this.now() };
  }

  /**
   * Keeps a fact. What it contradicts goes.
   * @param but those that go for it in any case
   * @returns { fact, instead: the texts it replaced, known: true when that is nothing new }
   */
  add(text, { by = 'you', but = [] } = {}) {
    const t = fit(text);
    const rel = this.items.map((f) => [f, but.includes(f.id) ? 'instead' : against(t, f.text)]);
    const known = rel.find(([, r]) => r === 'same')?.[0];
    const instead = rel.filter(([, r]) => r === 'instead').map(([f]) => f);
    if (known && !instead.length && known.text === t) return { fact: known, instead: [], known: true };
    this.before('added');
    // The one that says the same moves up with the newer wording.
    this.items = this.items.filter((f) => f !== known && !instead.includes(f));
    const fact = { id: this.next++, text: t, at: this.now(), by };
    this.items.push(fact);
    if (this.items.length > MOST) this.items.shift();
    this.save();
    return { fact, instead: instead.map((f) => f.text), known: !!known };
  }

  edit(id, text) {
    const i = this.items.findIndex((f) => f.id === id), t = fit(text);
    if (i < 0) throw new Error('That one is gone already.');
    this.before('changed');
    this.items[i] = { ...this.items[i], text: t, at: this.now(), by: 'you' };
    this.save();
    return this.items[i];
  }

  /** @returns the facts that went */
  remove(ids) {
    const gone = this.items.filter((f) => ids.includes(f.id));
    if (!gone.length) return gone;
    this.before('removed');
    this.items = this.items.filter((f) => !gone.includes(f));
    this.save();
    return gone;
  }

  clear() {
    drop(`${this.file}.damaged`); // it holds the same facts
    return this.remove(this.items.map((f) => f.id));
  }

  /** @returns what had been done, or null when it is too late or there was nothing */
  undo(ms = UNDO_MS) {
    const { last } = this;
    if (!last || this.now() - last.at > ms) return null;
    this.last = null;
    this.items = last.items;
    this.save();
    return last.how;
  }

  /** The facts that somebody means by these words, for "forget that ..." */
  meant(text) {
    const t = tidy(text), end = endOf(t) || t;
    const exact = this.items.filter((f) => against(end, f.text) === 'same');
    if (exact.length) return exact;
    const wanted = [...new Set(terms(end))];
    if (!wanted.length) return [];
    return this.items.filter((f) => {
      const has = new Set(terms(f.text));
      return wanted.every((w) => has.has(w) || [...(kin.get(w) || [])].some((k) => has.has(k)));
    });
  }

  /** The fact with the one answer to this: slot 'my manager', 'dana's birthday'. */
  about(slot) {
    return this.items.findLast((f) => slotName(slotOf(f.text)?.slot) === slotName(slot)) || null;
  }

  /** Best first: [{ fact, score }], only what bears on the text. */
  rank(text, { app = '' } = {}) {
    const now = this.now(), low = text.toLowerCase().replace(/[‘’]/g, "'");
    const said = new Set(terms(text));
    return this.items.map((fact) => {
      if (isOver(fact, now)) return { fact, score: 0 };
      const names = namesIn(fact.text);
      let score = 0;
      for (const w of new Set([...terms(fact.text), ...names])) {
        const weight = names.has(w) ? 2 : LOOSE.has(w) || /^\d/.test(w) ? 0.3 : 1;
        if (said.has(w)) score += weight;
        else if ([...(kin.get(w) || [])].some((k) => said.has(k))) score += weight * 0.95;
      }
      const lf = fact.text.toLowerCase();
      if (TOPICS.some(([asks, tells]) => asks.test(low) && tells.test(lf))) score += 1;
      if (app && APPS[app]?.test(fact.text) && said.size > 1) score += 1;
      return { fact, score };
    }).map((r, _i, all) => {
      if (r.score >= ENOUGH || !FOR_SOMEBODY.test(low) || !ABOUT_SOMEBODY.test(r.fact.text)) return r;
      const names = namesIn(r.fact.text), who = all.some((o) => o.score >= ENOUGH && / is (?:my|our) |^(?:my|our) .+ is /i.test(o.fact.text) && [...namesIn(o.fact.text)].some((n) => names.has(n)));
      return who ? { ...r, score: ENOUGH } : r;
    }).filter((r) => r.score >= ENOUGH).sort((a, b) => b.score - a.score || b.fact.at - a.fact.at);
  }

  /** The facts to send along with a request, within the budget. */
  choose(text, { app = '', fresh = true, told = new Set() } = {}) {
    if (!this.wanted() || !this.items.length) return [];
    const standing = fresh ? this.items.filter((f) => ALWAYS.test(f.text)) : [];
    const list = [...standing, ...this.rank(text, { app }).map((r) => r.fact).filter((f) => !standing.includes(f))].filter((f) => !told.has(f.id));
    const out = [];
    let left = BUDGET;
    for (const f of list) {
      const line = this.line(f);
      if (line.length + 2 > left || out.length === 5) continue;
      out.push(f);
      left -= line.length + 2;
    }
    return out;
  }

  /**
   * The facts for a wish that is to be fitted to them, and whether these are more than what the words themselves ask for.
   * @param narrow only what bears on it, for a helper that fills in websites
   * @returns { facts, whole }
   */
  along(text, { app = '', fresh = true, told = new Set(), narrow = false } = {}) {
    const near = this.choose(text, { app, fresh, told });
    if (!this.wanted() || !this.items.length) return { facts: near, whole: false };
    const out = near.slice(), now = this.now();
    let left = ALL - out.reduce((n, f) => n + this.line(f).length + 2, 0);
    const add = (f) => {
      const long = this.line(f).length + 2;
      if (out.includes(f) || told.has(f.id) || long > left || isOver(f, now) || !mayGo(f.text, text)) return;
      out.push(f);
      left -= long;
    };
    // How somebody wants to be written to, though they only said "my boss".
    const who = new Set(near.flatMap((f) => [...namesIn(f.text)]));
    if (TO_SOMEBODY.test(text)) this.items.filter((f) => MANNER.test(f.text) && [...namesIn(f.text)].some((n) => who.has(n))).forEach(add);
    this.items.filter((f) => isDelicate(f.text)).forEach(add);
    const wide = !narrow && weighty(text);
    if (wide) {
      const rest = this.items.filter((f) => !isDelicate(f.text) && !onlyNames(f.text)).reverse();
      [...rest.filter((f) => standing(f.text)), ...rest].forEach(add);
    }
    return { facts: out, whole: wide && out.length > near.length };
  }

  line({ text, at }) {
    return isPassing(text) ? `${text} (said on ${new Date(at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })})` : text;
  }

  /** One line for the model, or '' */
  words(facts, { whole = false } = {}) {
    return facts.length ? `The user once told you: ${facts.map((f) => this.line(f)).join('. ')}.${whole ? ' Let what bears on this shape the result, and leave the rest unsaid.' : ''}` : '';
  }
}

module.exports = { Memory, BUDGET, UNDO_MS };
