'use strict';
// The names of the user's own world: who and what they have told Bob about, what is on their list, and words
// whose spelling they have taught him ("Shivon is spelled S-I-O-B-H-A-N"). The transcriber is told to expect
// them, and what it still writes in its own way is put right.
const { letters } = require('../spelled');

const MOST = 60; // spellings that are kept
const TAUGHT = /^(?:(?:hey |ok |okay )?bob[\s,]+)?(?:no[\s,]+)?(?:(?:the (?:name|word)|and) )?(.{2,40}?),? (?:is|'s|are) (?:always )?(?:spelled|spelt|written)(?: like this| as)?[\s,:]+(.{2,60}?)$/i;
const WHEN = /^(?:(?:hey |ok |okay )?bob[\s,]+)?(?:when(?:ever)?|if) i say (.{2,40}?)[\s,]+(?:i mean|(?:please |always )?(?:write|spell)(?: it)?(?: as)?|it(?:'s| is) (?:spelled|spelt|written))[\s,:]+(.{2,60}?)$/i;
const FORGET = /^(?:forget|delete|remove) (?:how (.{2,40}?) is (?:spelled|spelt|written)|the spelling of (.{2,40}?)|how to spell (.{2,40}?))$/i;
// "My name is spelled ...", "her last name is spelled ...": nothing to look for, but worth knowing.
const WHOSE = /^(?:my|her|his|their|our|its|the|it|that|this)\b/i;
const EVERYDAY = new Set('the and that this there their they you your yes no not okay stop open close for from with what when where who how can will have has had his her him she are was were but all any new one two three four five six seven eight nine ten bob right left back here now then today tomorrow'.split(' '));
const SENTENCE = new Set('The This That These Those There Then They You Your Yes And But For From With What When Where Who How Can Will Have Has Had His Her She Are Was Were All Any New One Two Always Never Please Use Call Every After Before Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December'.split(' '));

// "Send it to Shivon, S-I-O-B-H-A-N, about lunch"
const ALONG = /(?<![\p{L}\p{N}])(\p{Lu}[\p{L}'’]+)(?:, (?:(?:that['’]s|that is|it['’]s|which is) )?(?:(?:spelled|spelt)(?: with)?,? )?| \((?:spelled )?)(\p{L}(?:[-–. ]{1,2}\p{L}(?![\p{L}'’])){2,})\)?(,(?=\s*$)|,(?= (?:and|or|about|that|to|at|on|for|with|please|saying)\b))?/gu;

// Only who and where: these names go along to be listened for. What is about health, faith or money stays out of it.
const WHO = /\b(?:is|are|was) (?:my|our|the)\b|['’]s (?:my|our)\b|\bmy (?:[\p{L}'’-]+ ){0,3}(?:is|are|named|called)\b|\b(?:works?|lives?|moved|stud(?:y|ies)) (?:at|for|in|on|with|near)\b|\bnamed\b|\bcalled\b/iu;
const TENDER = /\b(?:allerg|disease|syndrome|diagnos|cancer|illness|sick|suffer|medic|pills?\b|doses?\b|tablets?\b|therap|surger|hospital|clinic|doctor|dentist|pregnan|relig|church|mosque|synagogue|temple|pray|vote|party member|union|salary|debt|loan|divorc|lawyer|court|gay|lesbian)/i;

const key = (s) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The names in a sentence of theirs: "Dana", "Fern Street", "Dr. Okafor". The first word has a capital whatever it is. */
function namesIn(text) {
  return [...String(text).matchAll(/(?<![\p{L}\p{N}@./])\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){0,2}/gu)].map((m) => {
    const words = m[0].replace(/['’]s\b/g, '').split(' ');
    if (SENTENCE.has(words[0]) || (m.index === 0 && words.length === 1 && !/^\S+(?:['’]s\b| (?:is|has|works|lives|likes)\b)/.test(text))) words.shift();
    return words.join(' ');
  }).filter((n) => n.length > 2);
}

/** Their spelling where a word was written the way it sounds. */
function respelled(text, spellings) {
  const known = Object.entries(spellings || {});
  if (!known.length || !text) return text;
  return known.sort(([a], [b]) => b.length - a.length).reduce((t, [heard, right]) => (right && heard !== key(right) ? t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${esc(heard).replace(/'/g, "['’]")}(?![\\p{L}\\p{N}])`, 'giu'), () => right) : t), text);
}

module.exports = (ctx) => {
  const { talk, settings } = ctx, all = () => settings.get('spellings') || {};
  /** Names worth listening for, likeliest first. */
  const names = () => {
    const from = (list, text) => { try { return (list() || []).map((x) => text(x) || '').filter((t) => !TENDER.test(t)).flatMap(namesIn); } catch { return []; } };
    const found = [
      ...Object.values(all()).reverse(),
      ...from(() => ctx.parts?.tasks?.list?.().filter((t) => !t.done), (t) => t.title),
      ...(settings.get('memory') === false ? [] : from(() => ctx.parts?.memory?.memory?.items.filter((f) => WHO.test(f.text)).slice(-120).reverse(), (f) => f.text)),
    ];
    return [...new Set(found)];
  };
  talk.theirNames = names;
  const learn = (heard, right) => {
    const { [heard]: _, ...rest } = all();
    settings.set({ spellings: Object.fromEntries([...Object.entries(rest), [heard, right]].slice(-MOST)) });
  };
  /** A name that they spell while they are at it. It is written like that here and from now on. */
  const alongside = (text) => text.replace(ALONG, (whole, heard, row) => {
    const right = letters(row, { name: true });
    if (/[^\p{L}'’]/u.test(right) || right.length < 3 || (key(heard)[0] !== key(right)[0] && !near(heard, right))) return whole;
    if (key(heard) !== key(right) && !EVERYDAY.has(key(heard))) learn(key(heard), right);
    return right;
  });
  if (talk.stt) talk.stt.spelling = (text) => respelled(alongside(text), all());

  function taught(text) {
    const t = text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, ''), m = WHEN.exec(t) || TAUGHT.exec(t);
    if (!m) return null;
    const right = letters(m[2], { name: true }).replace(/^(?:capital |with |like )+/i, '').trim(), heard = key(m[1].replace(/^(?:the name|the word)\s+/i, ''));
    if (!/^[\p{L}\p{N}][\p{L}\p{N}'’.& -]*$/u.test(right) || right.split(' ').length > 3 || EVERYDAY.has(heard) || heard.split(' ').length > 3) return null;
    // "The report is written in English" is no spelling.
    const name = /^\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)?$/u.test(right);
    if (!name || (/\bwritten\b/i.test(t) && !WHEN.test(t) && (WHOSE.test(heard) || !near(heard, right)))) return null;
    return { heard: WHOSE.test(heard) ? key(right) : heard, right };
  }
  /** Whether two words may sound alike: most of their letters are the same. */
  function near(a, b) {
    const x = key(a).replace(/[^\p{L}]/gu, ''), y = key(b).replace(/[^\p{L}]/gu, '');
    const row = Array.from({ length: y.length + 1 }, (_, i) => i);
    for (let i = 1; i <= x.length; i++) for (let j = 1, last = row[0]++; j <= y.length; j++) [last, row[j]] = [row[j], Math.min(row[j] + 1, row[j - 1] + 1, last + (x[i - 1] !== y[j - 1]))];
    return row[y.length] <= Math.max(1, Math.max(x.length, y.length) * 0.6);
  }

  talk.use?.({
    heeds: 'words', order: 7.01,
    match(text, { running, wasAsked } = {}) {
      if (running || wasAsked) return null;
      const t = text.trim().replace(/[.!?\s]+$/, ''), gone = FORGET.exec(t), it = gone ? null : taught(text);
      if (gone) {
        const name = key(gone[1] || gone[2] || gone[3]), hit = Object.keys(all()).filter((k) => k === name || key(all()[k]) === name);
        return hit.length ? { care: 'soon', run: async () => (settings.set({ spellings: Object.fromEntries(Object.entries(all()).filter(([k]) => !hit.includes(k))) }), { answer: 'Forgotten.' }) } : null;
      }
      return it && {
        care: 'soon',
        run: async () => {
          learn(it.heard, it.right);
          return { answer: `Got it, ${it.right}. I’ll write it like that from now on.`, voice: 'Got it. I’ll write it like that from now on.' };
        },
      };
    },
  });
  return { names, respelled: (t) => respelled(t, all()) };
};
Object.assign(module.exports, { namesIn, respelled });
