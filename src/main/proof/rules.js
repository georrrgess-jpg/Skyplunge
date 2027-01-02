'use strict';
// What can be seen without a dictionary: a word written twice, a bracket without its other half, a weekday that does
// not go with its date, and a greeting with somebody else's name in it.
const { meant, flat } = require('./pairs');
const { WORD, apart, skips } = require('./words');

const TWICE = new Set('that had is was so very really no yes bye ha haha blah there now more many much far long knock tsk chop hear big never again please same who her him you it do can will'.split(' '));
const SURE_TWICE = /^(?:the|a|an|and|of|to|in|for|on|at|with|by|from|or|but|if|as|are|be|been|has|have|my|your|our|their|his|its|this|these|those|we|i|they|he|she|not|which|when|what|where|how|would|could|should|may|might|about|into|than|then|der|die|das|und|ist|ein|eine|zu|mit|von|den|le|la|les|et|de|des|un|une|el|los|las|y|en|il|di|che|per)$/;
function doubled(text) {
  const out = [], away = skips(text);
  for (const m of text.matchAll(/(?<![\p{L}\p{N}'’-])(\p{L}[\p{L}'’]*)([^\S\n]+)(\1)(?![\p{L}\p{N}'’-])/giu)) {
    const low = flat(m[1]), from = m.index + m[1].length, to = m.index + m[0].length;
    if (away.some(([a, b]) => m.index < b && to > a)) continue;
    if (m[1] !== m[3] && !(m[1].toLowerCase() === m[3] && /^\p{Lu}/u.test(m[1]))) continue;
    if (!SURE_TWICE.test(low)) {
      if (new RegExp(`(?<![\\p{L}])${m[1]}[\\s,]+$|^[\\s,]+${m[1]}(?![\\p{L}])`, 'iu').test(text.slice(Math.max(0, m.index - m[1].length - 2), m.index)) || text.slice(to).trimStart().toLowerCase().startsWith(low)) continue; // three times is meant
      if (TWICE.has(low) || /^\p{Lu}/u.test(m[3])) { // "Bora Bora", "that that"
        if (!(/^(?:is|was|it|you|do|can|will)$/.test(low) && !/\b(?:what|how|who|where|problem|thing|point|question|truth|fact|reason)\b[^.!?\n]{0,60}$/i.test(text.slice(0, m.index)) && !/^\s*[?!]/.test(text.slice(to)) && low !== 'do')) continue;
      } else if (low.length < 4 || (/^\s*[.!?,]?\s*$/.test(text.slice(to, to + 2)) && low.length > 6) || /^(?:very|really|super|extra|quite|sehr|muy|très|molto|heel|knock|tick|bang)$/.test(low)) continue;
    }
    if (/^(?:in|on|by)$/.test(low) && /\b(?:log|sign|go|come|came|went|turn|hold|move|carry|pass|give|look|drop|hand|check|tune|zoom|plug|bring)(?:s|ed|ing)?\s$/i.test(text.slice(0, m.index))) continue; // "log in in the morning"
    if (low === 'to' && /\b(?:come|came|coming|comes|bring|brought|brings)\s$/i.test(text.slice(0, m.index))) continue; // "came to to find ..."
    out.push({ from, to, kind: 'double', fix: [''], word: m[1], sure: 0.95 });
  }
  return out;
}

const OPEN = { ')': '(', ']': '[', '}': '{' }, CLOSE = { '(': ')', '[': ']', '{': '}' };
/** @param caret an open bracket is no mistake as long as they are still writing in it */
function brackets(text, { caret = -1 } = {}) {
  const out = [], stack = [];
  const faces = [...text.matchAll(/(?:(?<![\p{L}\p{N}])[8xX]|[:;=])[-'^o]?[()[\]{}]+|[()[\]{}]+[-'^]?[:;=]|\(\s*[:;]|<\/?[^>\n]*>|\((?:c|r|tm)\)|:\w+:|\(\+?\d[\d \/-]*\)|\\[()[\]{}]/giu)].map((m) => [m.index, m.index + m[0].length]);
  const list = [...text.matchAll(/(?:^|\n|(?<=[\s,;:]))\(?(?:\d{1,3}|[a-z]|[ivx]{1,4})\)(?=[\s\p{L}]|$)/giu)].filter((m) => !m[0].includes('(')).map((m) => [m.index, m.index + m[0].length]); // "a)", "2)"
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (!CLOSE[c] && !OPEN[c]) continue;
    if ([...faces, ...list].some(([a, b]) => i >= a && i < b)) {
      // "(see you :)" closes with its smile, and that is how most people write it.
      if (OPEN[c] && stack.at(-1)?.c === OPEN[c]) stack.pop();
      continue;
    }
    if (CLOSE[c]) stack.push({ c, i });
    else if (stack.at(-1)?.c === OPEN[c]) stack.pop();
    else if (stack.some((s) => s.c === OPEN[c])) { while (stack.at(-1).c !== OPEN[c]) stack.pop(); stack.pop(); }
    else out.push({ from: i, to: i + 1, kind: 'bracket', fix: [''], sure: 0.8, missing: OPEN[c] });
  }
  for (const { c, i } of stack) {
    const rest = text.slice(i + 1), end = /[.!?](?=\s+\p{Lu}|\s*$)|\n|$/u.exec(rest), at = i + 1 + (end?.index ?? rest.length);
    if (caret > i && caret <= at + 1 && !/\n/.test(text.slice(i, caret)) && !/[.!?]\s+\S/.test(text.slice(i, caret))) continue;
    const words = text.slice(i, at).replace(/[\s,;:]+$/, '');
    if (words.length < 2 || /[,;:]\s*$/.test(text.slice(i, i + 1))) continue;
    out.push({ from: i, to: i + words.length, mark: [i, i + 1], kind: 'bracket', fix: [words + CLOSE[c]], sure: 0.8, missing: CLOSE[c] });
  }
  return out;
}

// --- dates ------------------------------------------------------------------------------------------------------
const LANGS = ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt', 'sv', 'da', 'pl'];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let calendars;
/** What the days and months are called, from Windows' own tables for each language. */
function names() {
  if (calendars) return calendars;
  calendars = LANGS.map((lang) => {
    const days = new Map(), months = new Map(), long = [];
    for (let d = 0; d < 7; d++) for (const weekday of ['long', 'short']) {
      const at = new Date(Date.UTC(2023, 0, 1 + d)), said = new Intl.DateTimeFormat(lang, { weekday, timeZone: 'UTC' }).format(at).toLowerCase().replace(/\.$/, '');
      if (!days.has(said)) days.set(said, d);
      if (weekday === 'long') long[d] = said;
      if (lang === 'pt' && weekday === 'long') days.set(said.replace('-feira', ''), d);
    }
    for (let m = 0; m < 12; m++) for (const month of ['long', 'short']) {
      const said = new Intl.DateTimeFormat(lang, { month, day: 'numeric', timeZone: 'UTC' }).formatToParts(new Date(Date.UTC(2023, m, 5))).find((p) => p.type === 'month').value.toLowerCase().replace(/\.$/, '');
      if (!months.has(said)) months.set(said, m);
    }
    if (lang === 'en') { for (const [k, v] of [['sept', 8], ['tues', 2], ['thur', 4], ['thurs', 4]]) (k === 'sept' ? months : days).set(k, v); }
    const or = (map) => [...map.keys()].sort((a, b) => b.length - a.length).map(esc).join('|');
    const D = `(?<!\\p{L})(${or(days)})\\.?`, M = `(${or(months)})\\.?`, Y = '(?:,?\\s+(?:de\\s+|del\\s+)?(\\d{4})\\b)?';
    const small = '(?:\\s*,)?\\s+\\(?(?:the\\s+|den\\s+|der\\s+|le\\s+|el\\s+|il\\s+|d\\.\\s+)?';
    return { lang, days, months, long,
      last: new RegExp(`${D}${small}(\\d{1,2})(?:st|nd|rd|th|er|\\.|º|°)?\\s+(?:of\\s+|de\\s+|d')?${M}(?!\\p{L})${Y}`, 'giu'),
      first: lang === 'en' ? new RegExp(`${D}${small}${M}\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:]|\\s*(?:am|pm)\\b)${Y}`, 'giu') : null,
      digits: new RegExp(`${D}${small}(?:(\\d{4})-(\\d{1,2})-(\\d{1,2})|(\\d{1,2})([./])(\\d{1,2})\\6(\\d{4}|\\d{2})?)(?!\\d)`, 'giu') };
  });
  return calendars;
}
const dayIs = (y, m, d) => { const at = new Date(Date.UTC(y, m, d)); return at.getUTCMonth() === m && at.getUTCDate() === d ? at.getUTCDay() : -1; };

/** @param now the day they write on; a date without its year is the one nearest to it */
function dates(text, { now = new Date() } = {}) {
  const out = [];
  for (const { lang, days, months, long, last, first, digits } of names()) {
    const check = (m, wd, sets) => {
      if (out.some((o) => o.from < m.index + m[0].length && o.to > m.index)) return;
      const here = now.getFullYear(), said = days.get(wd.toLowerCase());
      // Which of the readings and years is right for the weekday that stands there? Any one is enough.
      const years = (y) => (y ? [y < 100 ? 2000 + y : y] : [here, here + 1, here - 1]);
      const real = sets.filter(([y, mo, d]) => years(y).some((yy) => dayIs(yy, mo, d) >= 0));
      if (!real.length) return;
      const close = (y, mo, d) => years(y).filter((yy) => { const off = (new Date(yy, mo, d) - now) / 86400e3; return y || (off > -200 && off < 330); });
      if (real.some(([y, mo, d]) => close(y, mo, d).some((yy) => dayIs(yy, mo, d) === said))) return;
      const [y, mo, d] = real[0], options = close(y, mo, d).sort((a, b) => Math.abs(new Date(a, mo, d) - now - 30 * 86400e3) - Math.abs(new Date(b, mo, d) - now - 30 * 86400e3));
      if (!options.length) return;
      const right = dayIs(options[0], mo, d), short = wd.length <= 5 && !long.includes(wd.toLowerCase());
      let word = short ? [...days].find(([k, v]) => v === right && !long.includes(k))?.[0] || long[right] : long[right];
      if (/^\p{Lu}/u.test(wd)) word = word[0].toUpperCase() + word.slice(1);
      if (wd.length > 1 && wd === wd.toUpperCase()) word = word.toUpperCase();
      out.push({ off: said - right, from: m.index, to: m.index + wd.length, kind: 'date', fix: [word], sure: 0.95, serious: true, date: { y: options[0], m: mo, d, lang } });
    };
    for (const m of text.matchAll(last)) check(m, m[1], [[Number(m[4]) || 0, months.get(m[3].toLowerCase()), Number(m[2])]]);
    if (first) for (const m of text.matchAll(first)) check(m, m[1], [[Number(m[4]) || 0, months.get(m[2].toLowerCase()), Number(m[3])]]);
    for (const m of text.matchAll(digits)) {
      if (m[2]) check(m, m[1], [[Number(m[2]), Number(m[3]) - 1, Number(m[4])]]);
      else {
        const [a, b, y] = [Number(m[5]), Number(m[7]), Number(m[8]) || 0];
        // 3/4 is March 4 or April 3, by who writes it. Only when neither fits is the weekday wrong.
        check(m, m[1], [[y, b - 1, a], ...(m[6] === '/' ? [[y, a - 1, b]] : [])].filter(([, mo, d]) => mo >= 0 && mo < 12 && d > 0 && d < 32));
      }
    }
  }
  return out;
}

// --- the greeting -----------------------------------------------------------------------------------------------
const HELLO = /^[^\S\n]*(?:(?:hi|hello|hey|dear|good (?:morning|afternoon|evening|day)|morning|greetings|hallo|liebe[rs]?|guten (?:morgen|tag|abend)|sehr geehrter?|bonjour|bonsoir|salut|chère?|hola|buenos d[ií]as|estimad[oa]|querid[oa]|ciao|car[oa]|buongiorno|gentile|beste|geachte|olá|oi|prezad[oa]|hej|kære|bästa|cześć|drogi|droga)[^\S\n]+)((?:(?:mr|mrs|ms|miss|dr|prof|herrn?|frau|monsieur|madame|se[ñn]or|se[ñn]ora|sig|signor|signora|meneer|mevrouw|sr|sra)\.?[^\S\n]+)*)((?:\p{Lu}[\p{L}\p{M}'’-]*)(?:(?:[^\S\n]+(?:and|und|et|y|e|en|&)[^\S\n]+|[^\S\n]*,[^\S\n]*(?=\p{Lu}[\p{L}\p{M}'’-]*[^\S\n]+(?:and|und|&))|[^\S\n]+)\p{Lu}[\p{L}\p{M}'’-]*){0,3})[^\S\n]*(?=[,!.:–—-]|\n|$)/iu;
const NOBODY = /^(?:all|team|everyone|everybody|both|folks|guys|there|colleagues?|friends?|sir|madam|sirs|customer|customers|client|sales|support|hiring|manager|recruiter|committee|professor|doctor|mom|mum|dad|grandma|grandpa|mother|father|love|honey|darling|santa|diary|members?|neighbou?rs?|parents|students|class|again|bob|alle|zusammen|damen|herren|kollegen|kolleginnen|tous|toutes|todos|tutti|allen|partners?|editor|landlord|teacher|coach|captain|staff|crew|family|ladies|gentlemen|reader|readers|office|department|service|admin|info|kind|to|and|from|good|morning)$/i;
const NICK = [['robert', 'bob', 'rob', 'bobby', 'robbie'], ['william', 'bill', 'will', 'billy', 'liam', 'willy'], ['richard', 'dick', 'rick', 'rich', 'ricky'], ['james', 'jim', 'jimmy', 'jamie'], ['john', 'jack', 'johnny', 'jonny'], ['margaret', 'maggie', 'meg', 'peggy', 'greta', 'rita'], ['elizabeth', 'liz', 'beth', 'betty', 'lizzie', 'eliza', 'lisa', 'libby'], ['katherine', 'catherine', 'kathryn', 'kate', 'katie', 'kathy', 'cathy', 'kat', 'kitty', 'kay'], ['edward', 'ed', 'eddie', 'ted', 'ned', 'teddy'], ['charles', 'charlie', 'chuck', 'chas'], ['michael', 'mike', 'mick', 'mickey', 'micha'], ['anthony', 'tony', 'toni'], ['alexander', 'alexandra', 'alex', 'sandy', 'sasha', 'sascha', 'xander', 'lex'], ['henry', 'harry', 'hank'], ['theodore', 'ted', 'theo'], ['lawrence', 'laurence', 'larry', 'lars'], ['patricia', 'pat', 'patty', 'trish', 'tricia'], ['patrick', 'pat', 'paddy'], ['susan', 'sue', 'suzy', 'susie'], ['deborah', 'debbie', 'deb'], ['barbara', 'barb', 'babs'], ['jennifer', 'jen', 'jenny', 'jenna'], ['joseph', 'joe', 'joey', 'jo'], ['josephine', 'jo', 'josie'], ['stephen', 'steven', 'steve', 'stefan'], ['peter', 'pete'], ['victoria', 'vicky', 'tori'], ['samuel', 'samantha', 'sam', 'sammy'], ['andrew', 'andy', 'drew', 'andreas'], ['gregory', 'greg'], ['nicholas', 'nick', 'nico', 'klaus', 'niklas'], ['johannes', 'hannes', 'hans', 'jo'], ['matthew', 'matt', 'matthias'], ['daniel', 'danielle', 'dan', 'danny', 'dani'], ['christopher', 'christina', 'christine', 'christian', 'chris', 'kris', 'tina', 'topher'], ['thomas', 'tom', 'tommy'], ['benjamin', 'ben', 'benny'], ['timothy', 'tim'], ['david', 'dave', 'davy'], ['rebecca', 'becky', 'becca'], ['joanna', 'johanna', 'jo', 'anna', 'hanna'], ['geoffrey', 'jeffrey', 'jeff', 'geoff'], ['abigail', 'abby', 'gail'], ['francis', 'frances', 'frank', 'fran', 'franz', 'francesca'], ['martha', 'marty'], ['martin', 'marty'], ['ronald', 'ron', 'ronnie'], ['donald', 'don', 'donnie'], ['kenneth', 'ken', 'kenny'], ['gerald', 'jerry', 'gerry'], ['philip', 'phil', 'phillip'], ['ulrich', 'uli', 'ulrike'], ['friedrich', 'fritz', 'fred', 'frieder'], ['frederick', 'fred', 'freddy'], ['alfred', 'fred', 'al'], ['albert', 'al', 'bert'], ['maximilian', 'max'], ['jonathan', 'jon', 'jonny', 'nathan'], ['zachary', 'zach', 'zack'], ['joshua', 'josh'], ['eugene', 'gene'], ['leonard', 'leo', 'len', 'lenny'], ['wolfgang', 'wolf'], ['ignacio', 'nacho'], ['jose', 'pepe'], ['francisco', 'paco', 'pancho', 'fran'], ['giuseppe', 'beppe', 'peppe'], ['guillermo', 'memo'], ['enrique', 'quique']];
const fold = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/[’']/g, '');
const parts = (s) => fold(s).split(/[^\p{L}]+/u).filter((w) => w.length > 1);
function akin(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a))) return true;
  return NICK.some((g) => g.includes(a) && g.includes(b));
}
/** @param people [{ name, address }] who gets it */
function greeting(text, { people = [] } = {}) {
  const m = HELLO.exec(text.slice(0, 200));
  if (!m || !people.length) return [];
  const at = text.slice(0, 200).indexOf(m[2], m[0].indexOf(m[2]) >= 0 ? m.index + m[0].lastIndexOf(m[2]) : 0), out = [];
  const known = people.map((p) => ({ said: String(p.name || ''), name: parts(p.name || '').filter((w) => !/^(?:mr|mrs|ms|dr|prof)$/.test(w)), box: fold(String(p.address || '').split('@')[0]) })), used = known.filter((p) => p.name.length || p.box);
  // Somebody of whom only "info@" is known could be called anything.
  if (!used.length || used.some((p) => !p.name.length && !/^\p{L}{2,}[._-]\p{L}{2,}$/u.test(p.box))) return [];
  const groups = m[2].split(/[^\S\n]+(?:and|und|et|y|e|en|&)[^\S\n]+|[^\S\n]*,[^\S\n]*/iu);
  let from = at;
  for (const g of groups) {
    const here = text.indexOf(g, from), words = g.split(/\s+/);
    from = here + g.length;
    if (words.some((w) => NOBODY.test(w))) continue;
    if (words.some((w) => used.some((p) => p.name.some((n) => akin(fold(w).replace(/[^\p{L}]/gu, ''), n)) || p.name.length > 1 && parts(w).some((x) => p.name.includes(x)) || (p.box && p.box.split(/[._-]/).some((n) => akin(fold(w), n)))))) continue;
    if (words.length === 1 && words[0].length < 2) continue;
    const titled = !!m[1].trim(), who = used.length === 1 ? used[0] : null;
    const names = who?.said.includes(',') ? who.said.split(',').map((s) => s.trim()).reverse() : who?.said.split(/\s+/) || [];
    const right = who && who.name.length ? (titled ? names.at(-1) : names[0]) : '';
    out.push({ from: here, to: here + g.length, kind: 'name', fix: right ? [words.length > 1 && !titled && names.length > 1 ? names.join(' ') : right] : [], sure: 0.9, serious: true, who: used.slice(0, 3).map((p) => p.said || p.box) });
  }
  return out;
}

/** "their" for "there", and "a" before a vowel. */
const VOWEL_SOUND = /^(?:[aeio]|u(?!ni(?!n|m)|s[aeiou]|t[aeio]l?|ser|sed|sual|kr|rin|tensil|topi|rolog|gand|biq|ps\b|sb|rl|k\b|n\b|s\b)|hour|honest|hono(?:u)?r|heir)/;
const NO_VOWEL = /^(?:eu|ew|one\b|once|oui|u[a-z]\b|uu)/;
function sounds(text) {
  const out = [], low = flat(text), away = skips(text);
  for (const m of low.matchAll(/(?<![\p{L}\p{N}'@/.-])[a-z]+(?:'[a-z]+)*'?(?![\p{L}\p{N}@/])/gu)) {
    const from = m.index, to = from + m[0].length;
    if (away.some(([a, b]) => from < b && to > a)) continue;
    let right = meant(low, from, to);
    if (right) {
      const said = text.slice(from, to);
      if (said.length > 1 && said === said.toUpperCase() && /[a-z]/i.test(said)) right = right.toUpperCase();
      else if (/^\p{Lu}/u.test(said)) right = right[0].toUpperCase() + right.slice(1);
      if (said.includes('’') || text.includes('’')) right = right.replace(/'/g, '’');
      out.push({ from, to, kind: 'pair', fix: [right], sure: 0.9 });
      continue;
    }
    if (m[0] !== 'a' && m[0] !== 'an') continue;
    const next = /^[^\S\n]+(\p{Ll}{2,})(?![\p{L}'-]*\p{Lu})/u.exec(text.slice(to));
    if (!next || /[a-z]/i.test(text[from - 2] || '') === false && m[0] === 'a' && /[)\]]/.test(text[to] || '')) continue;
    if (/\bof\s$/i.test(text.slice(0, from))) continue; // "US of A"
    const word = next[1], vowel = VOWEL_SOUND.test(word) && !NO_VOWEL.test(word);
    if (/^h(?:i|e)?(?:s|r|ot|er)/.test(word) && m[0] === 'an') continue; // "an historic", "an herb": some say so
    if ((m[0] === 'a') === vowel && !(m[0] === 'a' && /^(?:an?|and|is|are|as|at|in|or|on|of|if|it|i)$/.test(word))) {
      const fix = vowel ? 'an' : 'a', said = text.slice(from, to);
      out.push({ from, to, kind: 'pair', fix: [/^A/.test(said) ? fix[0].toUpperCase() + fix.slice(1) : fix], sure: 0.85 });
    }
  }
  return out;
}

module.exports = { doubled, brackets, dates, greeting, sounds, akin, fold, HELLO, WORD, apart };
