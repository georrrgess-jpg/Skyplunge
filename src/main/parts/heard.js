'use strict';
// "No, I said Chrome": what was heard is put right and done at once, and the next time those words come where they
// make no sense, he knows what is meant. The same when they type what he had heard wrongly. Kept in the settings,
// on this PC; "forget what you learned" clears it.
const { putRight, alike, EVERYDAY, BEGINS } = require('../heard');
const { norm } = require('../names');

const MOST = 80; // that are kept
const SOON_MS = 90e3; // for this long it is about what was heard last
const SAID = /^(?:(?:no+|nope|nah|wait|sorry|hey|oh|bob|um+)[\s,.!]+)*(?:i (?:said|was saying|meant to say|mean|meant)|it(?:'s| is)|that(?:'s| is| was)|not ["“]?(.{2,30}?)["”]?[\s,.;:-]+(?:but |it'?s |i (?:said|meant) )?)\s*["“]?(.{2,40}?)["”]?(?:[\s,]+not ["“]?(.{2,30}?)["”]?)?$/i;
const KINDS = [/^(?:mon|tues|wednes|thurs|fri|satur|sun)day$|^(?:tomorrow|today|tonight)$/i, /^(?:\d[\d:.,]*|(?:twen|thir|for|fif|six|seven|eigh|nine)ty|\w+teen|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:a )?hundred)$/i];
const kindOf = (word) => KINDS.findIndex((re) => re.test(word)); // one time it was the one, the next time it may be the other
const RIGHTS = /^(?:(?:no+|nope|nah|wait|sorry|hey|oh|bob|um+)[\s,.!]+)*(?:i (?:said|was saying|meant|mean)|not)\b/i;
const HEARD = /^(?:(?:no+|nope|wait|sorry|oh|bob)[\s,.!]+)*i (?:said|was saying)\b/i;
const { limits } = require('../mended');

module.exports = (ctx) => {
  const { talk, settings } = ctx, all = () => settings.get('misheard') || {};
  let last = null; // what was heard last: { text, at }

  talk.misheard = all;
  function keep(from, to) {
    const heard = norm(from), right = to.trim();
    if (settings.get('learning') === false || heard === norm(right) || heard.length < 2 || right.length > 40 || kindOf(heard) >= 0) return;
    // A name of somebody is written like that wherever it comes, see parts/names.js. Any other word only where it makes no sense.
    if (/^\p{Lu}\p{L}+$/u.test(from) && /^\p{Lu}\p{L}+$/u.test(right) && !EVERYDAY.has(heard) && !talk.namesHere?.().some((n) => norm(n.name) === norm(right))) {
      const { [heard]: gone, ...others } = settings.get('spellings') || {};
      return settings.set({ spellings: { ...others, [heard]: right } });
    }
    const { [heard]: _, ...rest } = all();
    settings.set({ misheard: Object.fromEntries([...Object.entries(rest), [heard, right]].slice(-MOST)) });
  }

  /** @returns { redo, from, to } when they put right what he had heard, and not what he had done */
  function told(text) {
    if (!last || last.text === text || Date.now() - last.at > SOON_MS) return null; // "it's too loud, turn it down" puts nothing right in itself
    if (limits(text)) return null; // "and no drums, only piano"
    const m = SAID.exec(text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, ''));
    if (!m) return null;
    const to = m[2].trim(), not = m[1] || m[3];
    if (/^(?:it|that|this|so|yes|no|ok(?:ay)?|not|fine|the (?:other|wrong|right)\b)/i.test(to)) return null;
    if (!HEARD.test(text.trim()) && /^(?:too|so|very|really|way|pretty|much|a (?:bit|little))\b|, ?(?:make|turn|put|do|can|could|please|move|change|try)\b/i.test(to)) return null; // what they think of it, and what to do about it
    // "I mean" and "it's" are said about what he did as well, so then it has to sound a lot like it.
    const sure = HEARD.test(text.trim()) || (not && norm(last.text).includes(norm(not)));
    // The whole sentence once more: "no, I said close the tab".
    // One that begins like the first and is about as long is all of it too: "I said come out of the taskbar".
    const first = (s) => norm(s.split(' ')[0]);
    if (to.includes(' ') && (BEGINS.has(first(to)) || (first(to) === first(last.text.trim()) && to.length > 0.7 * last.text.length))) return sure && alike(to, last.text) > 0.6 && norm(to) !== norm(last.text) ? { redo: to, from: '', to } : null;
    // "Not Monday, Tuesday": they have said themselves what it was.
    if (not) {
      const at = ` ${last.text} `.search(new RegExp(`(?<![\\p{L}\\d])${not.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'iu')) - 1; // a word of its own
      return at < 0 ? null : { redo: last.text.slice(0, at) + to + last.text.slice(at + not.length), from: alike(not, to) > 0.6 ? not : '', to };
    }
    // "Eight" is for "seven", whatever else sounds like it.
    const kind = kindOf(norm(to));
    if (kind >= 0) {
      const [m] = [...last.text.matchAll(/[\p{L}\d][\p{L}\d:.,]*(?<![.,:])/gu)].filter((x) => kindOf(x[0]) === kind).sort((a, b) => alike(b[0], to) - alike(a[0], to));
      return m && norm(m[0]) !== norm(to) ? { redo: last.text.slice(0, m.index) + to + last.text.slice(m.index + m[0].length), from: m[0], to } : null;
    }
    const right = putRight(last.text, to, sure ? 0.45 : 0.72);
    if (right && kindOf(norm(right.from)) >= 0) return null;
    return right && { redo: right.text, from: sure ? right.from : '', to };
  }

  /** A reminder, an alarm or a timer that is there is changed in its place by whoever made it, and not made twice. */
  function theirs(text, to, about) {
    for (const way of [text, `make it ${to}`]) for (const s of talk.skills) {
      const found = s !== mine && !s.amends && s.match(way, about);
      if (found) return found;
    }
    return null;
  }

  /** One stretch of words that differs, and sounds alike. @returns { from, to } or null */
  function differs(a, b) {
    const x = a.trim().split(/\s+/), y = b.trim().split(/\s+/), eq = (p, q) => norm(p || '') === norm(q || '');
    let i = 0, j = 0;
    while (i < Math.min(x.length, y.length) && eq(x[i], y[i])) i++;
    while (j < Math.min(x.length, y.length) - i && eq(x.at(-1 - j), y.at(-1 - j))) j++;
    const from = x.slice(i, x.length - j).join(' ').replace(/[.,!?]+$/, ''), to = y.slice(i, y.length - j).join(' ').replace(/[.,!?]+$/, '');
    return i + j && from && to && to.split(' ').length < 4 && !/^\d/.test(to) && alike(from, to) > 0.7 ? { from, to } : null;
  }

  talk.on('asked', (text, { spoken = false } = {}) => {
    const now = Date.now(), was = last;
    if (!spoken && was && now - was.at < SOON_MS) {
      const d = differs(was.text, text);
      if (d) keep(d.from, d.to);
    }
    // What puts something right is nothing to be put right itself.
    if (!told(text)) last = spoken && !RIGHTS.test(text.trim()) ? { text, at: now } : null;
  });

  const mine = {
    order: 5,
    match(text, about = {}) {
      const { running, wasAsked, practice } = about;
      if (wasAsked || practice || talk.agent?.approval) return null;
      const t = told(text);
      // What is there already is not made once more: when nobody can change it, it takes somebody who sees all of it.
      if (t && !running && talk.wrong?.did?.how === 'said') return theirs(text, t.to, about);
      return t && {
        care: 'soon',
        run: async () => {
          if (t.from) keep(t.from, t.to);
          last = { text: t.redo, at: Date.now() };
          if (running || talk.agent?.running) {
            talk.onRevised(t.redo, { epoch: talk.epoch, outcome: 'sent' });
            return true;
          }
          await talk.submit(t.redo, { spoken: true, whole: true, heard: about.heard === true }); // put right by themselves, it is still their own word
          return true;
        },
      };
    },
  };
  talk.use?.(mine);
  return { told, differs, keep, forget: () => { const n = Object.keys(all()).length; settings.set({ misheard: {} }); return n; } };
};
