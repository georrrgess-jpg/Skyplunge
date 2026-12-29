'use strict';
// Which words of a text are not in any dictionary of theirs, and what was probably meant. A name, a code, an address
// or a word of another language is no mistake: when in doubt a word is left alone, as a line under a right word
// costs more trust than a missed one.
const { flat } = require('./pairs');

const WORD = /\p{L}[\p{L}\p{M}]*(?:[’'‘][\p{L}\p{M}]+)*/gu;
// Letters that belong to something else: a site, a mail address, a path, a file, a hashtag, code or a number with a unit.
const NOT_WORDS = /(?:https?:\/\/|www\.)\S+|\S+@\S+|[@#][\p{L}\p{N}_]+|\S*[\\/]\S*[\\/]\S*|\b[\p{L}\p{N}-]+\.(?:com|org|net|edu|gov|io|de|uk|eu|co|exe|docx?|xlsx?|pdf|txt|jpe?g|png|pptx?|csv|zip|html?|js|json)\b\S*|\S*[_<>{}=|~^]\S*|\S*\p{N}\S*|`[^`]*`|(?<![\p{L}\p{N}])(?:\p{Lu}\.){2,}|\p{L}\/\p{L}/giu;
const SHORT = 3;
const CHAT = new Set("lol omg btw fyi asap ok okay thx tbh imo imho idk brb np rofl haha hahaha hehe hmm hmmm ugh yeah yep nope yup nah wow oops hey hi gonna wanna gotta kinda sorta dunno lemme gimme cuz coz y'all ya ohh ooh aww yay meh etc eg ie vs pls plz sat sun mon tue tues wed thu thur thurs fri jan feb mar apr jun jul aug sep sept oct nov dec mr mrs ms dr prof inc ltd llc corp dept ext tel fax email emails online website websites app apps blog blogs wifi login logout signup podcast screenshot screenshots emoji emojis hashtag selfie smartphone smartphones startup startups spreadsheet dataset datasets username usernames popup dropdown checkbox url urls pdf pdfs usb cc bcc cc'd re fwd vip faq faqs diy tv tvs dvd dvds cds pc pcs cv cvs id ids onboarding offboarding preorder preorders unsubscribe reschedule rescheduled rescheduling deliverables timeline timelines workflow workflows signoff backend frontend chatbot chatbots webinar webinars livestream paywall ringtone voicemail voicemails jihadi jihadis angeles los passcode passcodes hotspot hotspots flashpoint flashpoints counterparty counterparties imposter imposters videoconference videoconferences videoconferencing teleconference voiceover redline redlined blackline financials volatilities cashout talkshow whistleblowing whistleblower whistleblowers xray xrays avant garde forma jure facto intra socio semi anti multi inter micro mega ultra pseudo quasi neo retro ala vis hissy sweetie screenshotted deliverable actionable scalable scalability onsite offsite inbox outbox codebase refactor refactored refactoring repo repos config configs params middleware namespace runtime plugin plugins addon addons autocomplete autofill autosave timestamp timestamps changelog roadmap roadmaps standup standups stakeholder stakeholders freelancer freelancers coworking vlog vlogs influencer influencers memes meme crowdfunding blockchain bitcoin crypto fintech google googled skype zoom facebook instagram whatsapp youtube linkedin twitter wikipedia covid".split(' '));
const CONTRACT = { dont: "don't", aint: "ain't", havnt: "haven't", "havn't": "haven't", woudnt: "wouldn't", "woudn't": "wouldn't", "coudn't": "couldn't", "shoudn't": "shouldn't", "dosn't": "doesn't", "dosent": "doesn't", "your'e": "you're", "their's": 'theirs', "our's": 'ours', "your's": 'yours', doesnt: "doesn't", didnt: "didn't", isnt: "isn't", wasnt: "wasn't", arent: "aren't", werent: "weren't", hasnt: "hasn't", havent: "haven't", hadnt: "hadn't", couldnt: "couldn't", shouldnt: "shouldn't", wouldnt: "wouldn't", mustnt: "mustn't", neednt: "needn't", youre: "you're", theyre: "they're", youve: "you've", weve: "we've", theyve: "they've", ive: "I've", youll: "you'll", theyll: "they'll", itll: "it'll", thats: "that's", whats: "what's", theres: "there's", wheres: "where's", heres: "here's", shes: "she's", lets: '', im: "I'm", "ca'nt": "can't", "do'nt": "don't", "did'nt": "didn't", "is'nt": "isn't", "does'nt": "doesn't", "would'nt": "wouldn't", "could'nt": "couldn't", "have'nt": "haven't", "was'nt": "wasn't", abit: 'a bit', infact: 'in fact', aswell: 'as well', atleast: 'at least', eachother: 'each other', incase: 'in case', inspite: 'in spite', ofcourse: 'of course', thankyou: 'thank you', upto: 'up to', noone: 'no one', alright: '' };
// Letters left out on purpose, and what else people write to friends: theirs to write as they like.
const EASY = /^(?:u|ur|r|n|sry|lols|lolz|b|c|k|y|w|cos|cus|coz|em|til|tho|thru|nite|lite|gd|pic|pics|ppl|msg|msgs|txt|ty|yw|np|gf|bf|bff|dude|dudes|bro|sis|hun|hon|luv|xo|xoxo|xx|pm|am|mins|hrs|yrs|wks|approx|appt|appts|qty|avg|max|min|est|misc|temp|admin|admins|info|promo|promos|demo|demos|spec|specs|prefs|prob|probs|def|obvs|totes|perf|vibe|vibes|convo|combo|combos|deets|pls|plz|thx|tix|veg|veggie|veggies|fave|faves|biz|rep|reps|exec|execs|intro|intros|memo|memos|sync|syncs|async)$/;
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const expanded = (low) => Object.hasOwn(CONTRACT, low) && CONTRACT[low];
const near = new Map(ROWS.flatMap((row, y) => [...row].map((c, x) => [c, [row[x - 1], row[x + 1], ROWS[y - 1]?.[x], ROWS[y - 1]?.[x + 1], ROWS[y + 1]?.[x], ROWS[y + 1]?.[x - 1]].filter(Boolean)])));

const once = (w) => w.replace(/(.)\1/gu, '$1');
/** How far two words are apart: letters put in, left out, changed or swapped. More than `most` is not counted on. */
function apart(a, b, most = 2) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before = [], last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      let n = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n = Math.min(n, before[j - 2] + 1);
      row.push(n);
      least = Math.min(least, n);
    }
    if (least > most) return most + 1;
    [before, last] = [last, row];
  }
  return last[b.length];
}

class Speller {
  /**
   * @param books [{ id, dict: Hunspell }]
   * @param common { en: ['the', ...] } what people write, most used first. It has names, slang and foreign words in it
   *   too, which no dictionary has.
   */
  constructor(books, common = {}) {
    this.books = books;
    this.rank = new Map();
    for (const list of Object.values(common)) list.forEach((w, i) => this.rank.has(w) || this.rank.set(w, i));
    this.lists = Object.values(common).map((l) => l.slice(0, 15000));
    this.seen = new Map();
  }

  knows(word) {
    let is = this.seen.get(word);
    if (is === undefined) {
      if (this.seen.size > 20000) this.seen.clear();
      is = this.books.some(({ dict }) => dict.has(word));
      this.seen.set(word, is);
    }
    return is;
  }

  /** "undocking", "litterbox": put together from words that are right, and so more likely new than wrong. */
  built(word) {
    const w = word.toLowerCase(), more = /^(?:un|de|re|non|pre|mis|over|under|out|sub|super|inter|counter|anti|co|post|semi|multi|micro|mini|self|cyber|hyper|bio|eco|geo|photo|tele|auto|trans)(\p{L}{4,})$/u.exec(w), end = /^(\p{L}{3,}?)(?:less|ness|ish|like|able|wise|proof|friendly|ware|based|ization|isation|y)$/u.exec(w);
    if (/ings$/.test(w) && this.knows(w.slice(0, -1))) return true;
    if ((more && this.knows(more[1])) || (end && this.knows(end[1]))) return true;
    for (let i = 3; i <= w.length - 3; i++) if (w.length > 7 && this.rank.get(w.slice(0, i)) < 9000 && this.rank.get(w.slice(i)) < 9000) return true;
    return false;
  }

  /** What was probably meant, best first, with how sure that is from 0 to 1. */
  offers(said, most = 4) {
    const low = said.toLowerCase().replace(/[‘’]/g, "'"), found = new Map();
    const add = (word, cost) => {
      if (word === low || (found.get(word) ?? 99) <= cost) return;
      if (!word.split(' ').every((w) => w.length > 0 && this.knows(w)) || !this.books.some(({ dict }) => dict.offers(word))) return;
      found.set(word, cost);
    };
    if (expanded(low)) return [{ word: like(CONTRACT[low], said), sure: 1 }];
    for (const { dict } of this.books) {
      for (const [from, to] of dict.rep) {
        if (/[\^$]/.test(from)) continue;
        for (let i = low.indexOf(from); i >= 0; i = low.indexOf(from, i + 1)) add(low.slice(0, i) + to + low.slice(i + from.length), 1.05);
      }
    }
    const letters = [...new Set(this.books.flatMap(({ dict }) => [...dict.try.toLowerCase()]))].filter((c) => /[\p{L}']/u.test(c));
    for (let i = 0; i <= low.length; i++) {
      const a = low.slice(0, i), b = low.slice(i);
      // Holding a pair of keys or retyping a syllable can put a whole group in twice.
      for (let n = 2; n <= 6 && n <= a.length; n++) {
        if (low.length >= 7 && b.startsWith(a.slice(-n))) add(a + b.slice(n), 0.8);
      }
      if (b.length > 1 && b[0] !== b[1]) add(a + b[1] + b[0] + b.slice(2), 0.75);
      if (b) add(a + b.slice(1), b[0] === a.at(-1) ? 0.7 : 1.0);
      for (const c of letters) {
        if (b) add(a + c + b.slice(1), near.get(b[0])?.includes(c) ? 0.85 : 1.05);
        add(a + c + b, c === a.at(-1) || c === b[0] ? 0.7 : 0.95);
      }
      if (a.length > 1 && b.length > 1 && this.rank.get(a) < 3000 && this.rank.get(b) < 3000) {
        // "alot", "callyou": two words run together. Two long ones ("talkshow") are a word that no dictionary has yet.
        const small = Math.min(this.rank.get(a), this.rank.get(b));
        if (small < 150 || this.rank.get(a) + this.rank.get(b) < 700) add(`${a} ${b}`, 1.15);
      }
    }
    // Two letters wrong: only everyday words are worth that guess.
    if (low.length > 4) for (const list of this.lists) {
      for (const w of list) {
        if (w[0] !== low[0] && w[1] !== low[1]) continue;
        const n = apart(low, w, 2);
        // "apetit", "accomodatte": right but for a letter that is there twice or once too few.
        if (n === 2) add(w, once(low) === once(w) || once(low) === once(w).replace(/e$/, '') ? 1.2 : 1.9);
      }
    }
    const worth = ([word, cost]) => {
      const rank = Math.max(...word.split(' ').map((w) => this.rank.get(w) ?? 40000));
      return cost + Math.log10(rank + 30) * 0.36 + (word[0] === low[0] ? 0 : 0.35);
    };
    const list = [...found].map((x) => [x[0], worth(x), x[1]]).sort((a, b) => a[1] - b[1]);
    return list.slice(0, most).map(([word, w, cost], i) => ({
      word: like(word, said),
      cost,
      sure: Math.max(0, Math.min(1, (cost < 1.5 ? 1 : 0.62) - Math.max(0, Math.log10((Math.max(...word.split(' ').map((p) => this.rank.get(p) ?? 40000))) + 30) - 3.2) * 0.32 - (i ? 0.4 : 0) - (list[1] && !i && list[1][1] - w < 0.12 ? 0.1 : 0) - (low.length < 4 ? 0.35 : low.length < 5 ? 0.12 : 0))),
    }));
  }
}

/** With the capital letters of what stands there. */
function like(word, said) {
  if (said.length > 1 && said === said.toUpperCase() && said !== said.toLowerCase()) return word.toUpperCase();
  return /^\p{Lu}/u.test(said) ? word[0].toUpperCase() + word.slice(1) : word;
}

/** What is no word at all, as places in the text. */
const skips = (text) => [...text.matchAll(NOT_WORDS)].map((m) => {
  // A match on the last two parts of a host name also protects all its subdomains.
  let start = m.index;
  if (text[start - 1] === '.') while (start > 0 && /[\p{L}\p{N}.-]/u.test(text[start - 1])) start--;
  return [start, m.index + m[0].length];
});

/**
 * @param caret where the cursor stands, whose word is still being written, or -1
 * @param mine (word in small letters) => the user knows this one
 * @returns [{ from, to, kind: 'spelling', fix: [words], sure }]
 */
function spelling(text, speller, { caret = -1, mine = () => false, sureness = 0.5 } = {}) {
  const out = [], away = skips(text), all = [...text.matchAll(WORD)].filter((m) => !away.some(([a, b]) => m.index < b && m.index + m[0].length > a));
  if (!all.length) return out;
  const known = all.map(([w]) => !expanded(flat(w)) && (ownWord(w) || EASY.test(w.toLowerCase()) || speller.knows(w) || (/['’‘]s$/i.test(w) && speller.knows(w.slice(0, -2)))));
  // A text in a language that he has no dictionary for has hardly a word in it that he knows.
  if (known.filter(Boolean).length < all.length * (all.length < 9 ? 0.5 : 0.6)) return out;
  const count = new Map();
  for (const m of all) count.set(m[0], (count.get(m[0]) || 0) + 1);
  const shouting = all.length > 3 && text === text.toUpperCase();
  all.forEach((m, i) => {
    const word = m[0], from = m.index, to = from + word.length, low = flat(word);
    const contraction = expanded(low);
    if (known[i] || word.length < SHORT && !contraction || mine(low) || mine(low.replace(/'s$/, ''))) return;
    if (caret >= from && caret <= to && !/\S/.test(text.slice(to, to + 1))) return;
    if (/[-‐–]/.test(text[from - 1] || '') || /[-‐–]/.test(text[to] || '') && word.length < 4) return; // a part of something longer
    if (/\p{Ll}\p{Lu}/u.test(word)) return; // iPhone, McDonald
    if (/^(.)\1+$/iu.test(word) || /(.)\1{3,}/iu.test(word) || /(.)\1\1$/iu.test(word) || (word.length < 6 && /(.)\1\1/iu.test(word))) return; // aaah, sooo
    const capital = /^\p{Lu}/u.test(word), title = /^\p{Lu}[\p{Ll}'’]+$/u.test(word);
    const all1 = word === word.toUpperCase();
    if (all1 && !shouting) return; // an abbreviation
    const before = text.slice(0, from), starts = /(?:^|[.!?:…]["”’)]*\s+|[\n•*-]\s*|["“]\s*)$/.test(before);
    if (capital && /\b(?:mr|mrs|ms|dr|prof|rev|sr|jr|st)\.\s+$/i.test(before)) return;
    // Contractions are words even in the middle of a sentence ("I think Ive ...").
    // Avoid surnames, initials and abbreviations that read the same way.
    const firstPerson = /^(?:Ive|Im)$/.test(word) && /^\s+(?:just|already|never|always|been|had|got|seen|heard|done|made|met|tried|found|used|taken|read|sent|received|experienced|working|going|sure|sorry|happy|glad|ready)\b/i.test(text.slice(to));
    if (!capital && !contraction) {
      const name = word[0].toUpperCase() + word.slice(1);
      if (speller.knows(name)) { // jeff, enron: somebody's or something's name, written the quick way
        if (DAY.test(name)) out.push({ from, to, kind: 'spelling', fix: [name], sure: 0.9 });
        return;
      }
    }
    const fix = speller.offers(word);
    // Prefer a spelling the writer already used here over an equally close dictionary guess.
    const seen = fix.findIndex((f) => f.cost <= 1.05 && count.has(f.word));
    if (seen > 0) fix.unshift(...fix.splice(seen, 1));
    const best = fix[0];
    if (!best) return;
    if (seen >= 0) best.sure = Math.max(best.sure, 0.9);
    // In a short word a change of initial or a distant key is often just a guess at a
    // name or specialist term. A common transposition is much stronger evidence.
    if (!contraction && seen < 0) {
      if (low.length <= 5 && best.cost >= 0.85) {
        const target = best.word.toLowerCase();
        if (target[0] !== low[0]) {
          if (best.sure < 0.9 || low.slice(1) !== target) return;
        } else if (best.sure < 0.76 && !(speller.rank.get(target) < 250)) return;
      }
      if (best.word.includes(' ') && best.word.split(' ').every((w) => w.length >= 3) && speller.built(low) && !/^(?:last|next|this|every|after|before) /i.test(best.word)) return;
      if (low.length >= 9 && best.cost <= 1.05 && best.sure >= 0.65) best.sure = Math.max(best.sure, 0.8);
      if (low.length >= 9 && best.cost > 1.5 && fix.length === 1 && speller.rank.get(best.word.toLowerCase()) < 6000) best.sure = Math.max(best.sure, 0.55);
    }
    // A word that is around a lot is only taken for a slip when two letters are swapped, or one is there twice.
    if (speller.rank.has(low) && !contraction && !(best.cost < 0.8 && word.length > 4)) return;
    if (seen < 0 && best.cost >= 0.9 && !best.word.includes(' ') && speller.built(low)) return;
    if (best.sure < 0.6 && word.length < 8 || best.cost > 1.5 && (word.length < 7 || best.word[0].toLowerCase() !== low[0])) return;
    // Twice the same "mistake" is rather a word of their trade than a slip.
    let need = sureness + (contraction ? 0 : [0, 0, 0.3][count.get(word)] ?? 1);
    if (capital && !shouting && !firstPerson) {
      // A name, most likely. Only a day, a month or a very common word at the start of a sentence is sure enough.
      need = Math.max(need, DAY.test(best.word) ? 0.3 : starts && title && (count.get(word) || 0) < 2 ? 0.95 : 2);
    }
    if (best.sure < need) return;
    out.push({ from, to, kind: 'spelling', fix: fix.filter((f, k) => !k || f.sure > 0).map((f) => f.word), sure: best.sure });
  });
  return out;
}
const DAY = /^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|april|june|july|august|september|october|november|december|english|german|french|christmas)$/i;
const ownWord = (w) => CHAT.has(flat(w));

module.exports = { Speller, spelling, apart, skips, WORD };
