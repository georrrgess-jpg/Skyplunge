'use strict';
// What people say when they want the words out of a picture, a scan or the screen.

const tidy = (text) => text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|um|and|now|bob|please|can you|could you|would you|will you|i want you to|i need you to|i need|i want)[ ,]+)+/i, '').replace(/[ ,]+(?:for me|please|bob|thanks|thank you)$/i, '');

const PICTURE = '(?:picture|image|photo|photograph|pic|scan|scanned (?:page|document|paper|picture|letter)|screen ?shot|screen ?grab|screen ?snip|snip)';
const PAPER = '(?:letter|pdf|receipt|invoice|bill|form|flyer|poster|sign|slide|ticket|menu|business card|recipe|prescription|certificate|document|paper|page|contract|lease|statement|note)';
const TEXT = '(?:all (?:of )?)?(?:the |any |its )?(?:(?:written|printed) )?(?:text|words?|writing|letters)';
const FROM = '(?:in|on|from|of|out of|off|inside|within)';

// "copy the text from ..."
const COPY = new RegExp(`^(?:copy|grab|get|extract|pull|take|lift|scan|ocr|recogni[sz]e)(?: out)?(?: me)? ${TEXT}(?: out)? ${FROM} (.+?)(?: (?:to|into|onto) (?:the |my )?clipboard)?$`, 'iu');
const AROUND = new RegExp(`^(copy|grab|get|read)(?: out)?(?: me)? ${TEXT} ((?:around|under|near|at|by|next to) (?:the |my )?(?:mouse|cursor|pointer))$`, 'iu');
const READ = new RegExp(`^(?:read|speak|say)(?: out)?(?: (?:to )?me)? ${TEXT}(?: out)? ${FROM} (.+?)(?: (?:out )?(?:aloud|loud|to me))?$`, 'iu');
const READ_IT = new RegExp(`^read(?: out)?(?: me)? ((?:this|that|the|my) (?:[\\p{L}'-]+ ){0,3}?${PICTURE})(?: (?:out )?(?:aloud|loud|to me))?$`, 'iu');
const SAYS = new RegExp(`^(?:what (?:does|do|did) (.+?) say|what(?:'s| is) (?:written|printed) (?:in|on) (.+)|what(?:'s| is) ${TEXT} ${FROM} (.+)|(?:tell|read)(?: me)? what (.+?) says)$`, 'iu');
const SUM = new RegExp(`^(?:summari[sz]e|sum up|give me (?:a|the) (?:short )?summary of)(?: ${TEXT} ${FROM})? (.+)$`, 'iu');

const FILE = /\b[^\s\\/:*?"<>|][^\\/:*?"<>|]*\.(?:pdf|png|jpe?g|webp|bmp|tiff?|heic)$/i;
const HERE = '(?:this|that|the|my)';
const COPIED = new RegExp(`^(?:${HERE} )?(?:copied ${PICTURE}|clipboard|${PICTURE} (?:that )?(?:i|i've|i have|i just) (?:just )?(?:copied|took|taken|made|snipped)|${PICTURE} (?:in|on|from) (?:my|the) clipboard|what i(?:'ve| have)? (?:just )?copied)$`, 'iu');
const SCREEN = /^(?:(?:the|my|this) )?(?:whole |entire |full )?(?:screen|display|monitor|desktop)$/i;
const PART = /^(?:(?:this|the|that) )?(?:(top|upper|bottom|lower|left|right|middle|center|centre)(?:[ -](left|right))?(?: (?:half|part|side|corner|third|area))?(?: of (?:the|my) (?:screen|display|monitor|window))|(?:part|area|region|bit|text|spot|place)? ?(?:of the screen )?(?:around|under|near|at|by|next to) (?:the |my )?(?:mouse|cursor|pointer))$/i;
const WINDOW = /^(?:(?:this|that|the|my) )?(?:(?:current|front|open|active) )?(?:window|program|app|video|slide ?show|game|error|message|dialog|pop-?up|error message)$/i;
const THIS = new RegExp(`^(?:this|that|the|my|the open|the current) (${PICTURE}|(?:scanned )?${PAPER})$`, 'iu');
const NAMED = new RegExp(`^(?:the|my|this|that) (?:[\\p{L}\\p{N}'&-]+ ){1,5}?(?:${PICTURE}|pdf)$|^(?:the|my) (?:${PICTURE}|pdf|letter|receipt|invoice) (?:called|named|from|of|with|about|for) .+$`, 'iu');
const SHOT = /screen ?(?:shot|grab|snip)|^snip$/i;

/** @returns { from: 'copied' | 'screen' | 'part' | 'window' | 'this' | 'file', ... } or null when it is no picture, paper or part of the screen */
function source(words, act) {
  const t = words.trim().replace(/^(?:of|in|on) /i, '');
  if (FILE.test(t)) return { from: 'file', name: t.replace(/^(?:the|my|this|that) (?:(?:file|picture|image|scan|photo|pdf|document)(?: called| named)? )?/i, '') };
  if (COPIED.test(t)) return { from: 'copied' };
  if (SCREEN.test(t)) return { from: 'screen' };
  const part = PART.exec(t);
  if (part) return { from: 'part', at: part[1] ? [part[1], part[2]].filter(Boolean).join(' ').toLowerCase().replace(/upper/, 'top').replace(/lower/, 'bottom').replace(/cent(?:er|re)/, 'middle') : 'mouse' };
  if (WINDOW.test(t)) return { from: 'window' };
  const near = THIS.exec(t);
  if (near) {
    const what = near[1].toLowerCase(), picture = new RegExp(`^${PICTURE}$`, 'iu').test(what);
    // "What does the contract say?" is for the library and the model. "this letter" is before their eyes.
    if (!picture && /^(?:the|my) /i.test(t) && act !== 'copy' && what !== 'pdf') return null;
    return { from: 'this', what, picture, shot: SHOT.test(what) };
  }
  if (NAMED.test(t)) return { from: 'file', name: t.replace(/^(?:the|my|this|that) /i, '').replace(/\b(?:called|named|from|of|with|about|for|the)\b/gi, ' ').replace(new RegExp(`\\b${PICTURE}\\b`, 'giu'), ' ').replace(/\s+/g, ' ').trim(), picture: !/\bpdf\b/i.test(t), loose: true };
  return null;
}

// One thing out of it: "copy just the phone number from this card", "what's the total on this receipt?"
const THINGS = { table: /^table$/i, phone: /^(?:(?:tele)?phone|mobile|cell)(?: number)?s?$|^phone numbers$/i, mail: /^(?:e-?mail|mail)(?: address)?(?:es)?$/i, link: /^(?:link|url|web ?(?:address|site)|web ?page address)s?$/i, iban: /^(?:iban|bank account(?: number)?|account number)$/i, date: /^dates?$/i, total: /^(?:(?:grand )?total(?: (?:amount|price|sum))?|(?:total )?amount(?: due| to pay)?|sum|balance due)$/i };
const COUNT = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, last: -1 };
const THING = "(?:just |only )?(?:the |its |their |that |this )?((?:[\\w-]+ ){0,2}?[\\w-]+?)";
const GET = new RegExp(`^(copy|grab|get|extract|read)(?: out)?(?: me)?(?: just| only)? ${THING}(?: ${FROM} (.+?))?(?: (?:to|into|onto) (?:the |my )?clipboard)?$`, 'iu');
const WHICH = new RegExp(`^(?:what(?:'s| is| was)|tell me|read(?: me)?) ${THING}(?: ${FROM} (.+?))?$`, 'iu');
const NTH = new RegExp(`^(copy|read|what(?:'s| is| does))(?: out)?(?: me)? the (${Object.keys(COUNT).join('|')}|\\d{1,2}(?:st|nd|rd|th)) (paragraph|line|heading)(?: say)?(?: ${FROM} (.+?))?(?: (?:to|into) (?:the |my )?clipboard)?$`, 'iu');

/** @returns { act: 'copy' | 'read' | 'say', pick, n, from } or null; without `from` it is about what was read just now */
function part(text) {
  const t = tidy(text);
  let m = NTH.exec(t), got = null;
  if (m) got = { act: /^copy/i.test(m[1]) ? 'copy' : 'read', pick: m[3].toLowerCase(), n: COUNT[m[2].toLowerCase()] || parseInt(m[2], 10), where: m[4] };
  else {
    for (const [re, act] of [[GET, 'copy'], [WHICH, 'say']]) {
      if (!(m = re.exec(t))) continue;
      const [what, where] = re === GET ? m.slice(2) : m.slice(1), pick = Object.keys(THINGS).find((k) => THINGS[k].test(what));
      if (pick) got = { act: re === GET && /^read$/i.test(m[1]) ? 'say' : act, pick, where };
      if (got) break;
    }
  }
  if (!got || (got.pick === 'table' && got.act !== 'copy')) return null;
  const { where, ...wish } = got;
  if (!where || /^(?:it|that|there)$/i.test(where)) return !where && got.pick === 'date' && got.act === 'say' ? null : wish; // "what's the date?" is about today
  const from = source(where, 'copy');
  // A window holds more than what one sees of it, and its links lie behind the words: that is for whoever can ask the program.
  if (['window', 'screen'].includes(from?.from) && !['phone', 'mail', 'iban'].includes(wish.pick)) return null;
  // "The total on this page" may be on a website that is longer than what one sees; a receipt is there as a whole.
  return from && !(from.from === 'this' && /^(?:page|document|statement|note|contract|lease)$/.test(from.what)) ? { ...wish, ...from } : null;
}

/** @returns { act: 'copy' | 'read' | 'say' | 'sum', lang, from, ... } or null */
function understand(text) {
  const t = tidy(text);
  if (t.length > 200) return null;
  const also = / and (?:then )?(?:copy|put) (?:it|that|them)(?: (?:in|on|to|into) (?:the |my )?clipboard)?$/i, aloud = / and (?:then )?read (?:it|that|them)(?: (?:out|aloud|to me|out loud))*$/i;
  const rest = t.replace(also, '').replace(aloud, ''), copies = also.test(t), reads = aloud.test(t);
  const lang = new RegExp(`^(.*\\b(?:text|words|writing)) in (\\p{Lu}\\p{L}+) (${FROM} .+)$`, 'u').exec(rest);
  const s = lang ? `${lang[1]} ${lang[3]}` : rest;
  const around = AROUND.exec(s);
  if (around) return { act: copies || !/^read$/i.test(around[1]) ? 'copy' : 'read', from: 'part', at: 'mouse' };
  const found = [['copy', COPY.exec(s)], ['read', READ.exec(s) || READ_IT.exec(s)], ['say', SAYS.exec(s)], ['sum', SUM.exec(s)]].find(([, m]) => m);
  if (!found) return null;
  const [act, m] = found, what = m.slice(1).find(Boolean), from = what && source(what, act);
  if (!from) return null;
  // Summing up what is on the screen is what the model does with its own eyes; only pictures and scans are for the reader.
  if ((act === 'sum' || act === 'say') && ['screen', 'window', 'part'].includes(from.from)) return null;
  if (act === 'sum' && from.from === 'this' && !from.picture && !/^pdf$|scan/.test(from.what)) return null;
  return { act: copies ? 'copy' : reads ? 'read' : act, ...(lang ? { lang: lang[2] } : {}), ...from };
}

module.exports = { understand, part };
