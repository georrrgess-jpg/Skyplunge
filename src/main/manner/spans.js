'use strict';
// What nobody may touch in a text: names, quoted words, titles, code, links, citations, and numbers. Found here once for
// all: the swap of a dialect goes around it, the level does not count it, and the check looks whether it is still there.
const { LINK, HELLO } = require('../text/demands');
const { tongueOf } = require('../text/tongue');

const FILE = 'docx?|xlsx?|pptx?|pdf|txt|csv|md|json|xml|html?|css|jsx?|tsx?|py|java|cpp|cs|php|rb|go|rs|sh|bat|ps1|ya?ml|ini|log|zip|7z|rar|exe|msi|dll|png|jpe?g|gif|svg|webp|mp[34]|wav|mov|psd|blend|sql|tex|bib|ics|eml';
const CODE = [
  /```[^]*?(?:```|$)|`[^`\n]+`/g,
  /(?<![\w\\/])(?:[A-Za-z]:\\|\\\\|~\/|\.{1,2}\/|%\w+%\\)[^\s"<>|*?]+/g, // C:\Notes\a.txt, ./run.sh
  /(?<![\w./])\/(?:[\w.-]+\/)+[\w.-]*/g, // /usr/bin/env, but not "and/or"
  new RegExp(`(?<![\\w@])[\\w][\\w.-]*\\.(?:${FILE})(?![\\w])`, 'gi'), // report_final.docx
  /(?<![\w&])(?:[a-z]+(?:[A-Z][a-z0-9]+)+|[A-Za-z]\w*(?:_\w+)+|[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]+){2,}|[\w.]+\(\)|--?[a-z][\w-]*=\S+|--[a-z][\w-]+)(?![\w])/g, // colorPicker, max_color, render(), --color
  /<\/?[a-zA-Z][\w-]*(?:\s[^<>\n]*)?\/?>/g, // <center>
  /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi,
  /(?<![\w])[@#][\p{L}_][\p{L}\p{N}_]+/gu, // @handle, #hashtag
  /\{\{?[^{}\n]{1,60}\}\}?/g, // {{name}}
];
const YEAR = '(?:1[5-9]|20)\\d\\d[a-z]?', WHO = "\\p{Lu}[\\p{L}'’-]+", PAGES = '(?:,? ?(?:pp?\\.|S\\.|pages?|ch\\.|para\\.)? ?\\d+(?:[-–]\\d+)?)?';
const CITATION = [
  new RegExp(`\\((?:(?:see|cf\\.|e\\.g\\.,?|vgl\\.|also) )*${WHO}(?:(?:,? (?:&|and|und|et|y)|,) ${WHO}){0,5}(?:,? et al\\.?)?,? (?:${YEAR}|n\\.d\\.|in press)${PAGES}(?:; ?${WHO}[^();]{0,60}${YEAR}${PAGES})*\\)`, 'gu'), // (Miller & Jones, 2019, p. 4)
  new RegExp(`${WHO}(?:(?:,? (?:&|and|und) ${WHO})|,? et al\\.?)? \\((?:${YEAR}(?:, ?${YEAR})*)${PAGES}\\)`, 'gu'), // Miller et al. (2019)
  new RegExp(`\\(${WHO}(?: (?:and|&) ${WHO}| et al\\.?)? \\d{1,4}(?:[-–]\\d{1,4})?\\)`, 'gu'), // (Miller 112), as in MLA
  /(?<![\w\]])\[(?:\d{1,3}(?:\s?[,;–-]\s?\d{1,3})*(?:, pp?\. ?\d+(?:[-–]\d+)?)?|\^[\w-]+|@[\w:-]+(?:; ?@[\w:-]+)*[^\]\n]{0,20})\](?!\()/g, // [12], [3, 5–7], [^2], [@miller2019]
  /(?<=\w[.,;:!?”"]?)\[(?:\d{1,3}(?:\s?[,;–-]\s?\d{1,3})*)\](?!\()/g,
  /\\(?:cite[a-z]*|ref|label|footnote)\{[^}]*\}/g,
  /[¹²³⁴-⁹⁰]+/g,
  /\b(?:doi: ?)?10\.\d{4,9}\/[^\s"<>]*[^\s"<>.,;)]/gi,
  /\b(?:ISBN|ISSN|arXiv)[: ]+[\w.-]+/g,
];
const QUOTE = [
  /“[^“”\n]*(?:\n(?!\n)[^“”\n]*){0,6}”/g, /„[^„“”\n]{1,600}[“”]/g, /«[^«»]{1,800}»/g, /»[^«»]{1,800}«/g, /(?<![\w"])"[^"\n]{1,800}"(?![\w"])/g,
  /(?<![\p{L}\p{N}'’])‘[^‘\n]{1,400}?’(?![\p{L}\p{N}])/gu, /(?<![\p{L}\p{N}'])'(?=\S)[^'\n]{2,200}(?<=\S)'(?![\p{L}\p{N}'])/gu,
  /^[ \t]*>[^\n]*$/gm,
];
const SLANT = /(?<![*\w])\*(?=[^\s*])([^*\n]{2,120})(?<=\S)\*(?![*\w])|(?<![_\w])_(?=[^\s_])([^_\n]{2,120})(?<=\S)_(?![_\w])/g;
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|januar|jänner|februar|märz|mai|juni|juli|oktober|dezember|janvier|février|mars|avril|juin|juillet|août|septembre|octobre|novembre|décembre|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\\b\\.?';
const FIGURE = "\\d+(?:[.,'\\u00a0\\u202f]\\d{3})*(?:[.,]\\d+)?";
const NUMBER = [
  new RegExp(`(?<![\\w])(?:${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?|\\d{1,2}(?:st|nd|rd|th|\\.)?(?: of| de)? ${MONTH}(?:,? (?:de )?\\d{4})?)(?![\\w])`, 'gi'),
  /(?<![\w.])\d{4}-\d\d-\d\d(?:T[\d:.]+Z?)?(?!\w)|(?<![\w.])\d{1,2}[./]\d{1,2}[./]\d{2,4}(?!\w)/g,
  /(?<![\w.:])\d{1,2}[:.]\d\d(?::\d\d)?(?: ?(?:[ap]\.?m\b\.?|uhr\b|h\b))|(?<![\w.:])\d{1,2}:\d\d(?::\d\d)?(?!\w)|(?<![\w.:])\d{1,2} ?(?:[ap]\.m\.|[ap]m\b|uhr\b|o['’]clock\b)/gi,
  new RegExp(`(?:(?:US|A|C|NZ)?[$€£¥₹]|(?:USD|EUR|GBP|CAD|AUD|CHF|Fr\\.|Rs\\.?) ?)${FIGURE}(?: ?(?:million|billion|trillion|thousand|mio\\.?|mrd\\.?|[kmb]n?\\b))?`, 'gi'),
  new RegExp(`(?<![\\w.])[-−+±]?${FIGURE}(?: ?(?:[%‰°]C?F?|[$€£¥]|(?:million|billion|trillion|hundred|thousand|percent|per cent|USD|EUR|GBP|CAD|AUD|CHF|km\\/h|mph|kph|k?m[²³]?|cm|mm|k?g|mg|lbs?|oz|ml|l|k?W|k?Wh|[KMGT]B|[GMk]Hz|V|ms|s|h|min|ft|px|pt)(?![\\w/])))?(?:st|nd|rd|th)?`, 'g'),
];
const GOODBYE = /^\s*(?:(?:with |my |many )?(?:(?:kind|best|warm|kindest|warmest|many) )?(?:regards|wishes|thanks)|(?:yours|sincerely|faithfully|cheers|love|respectfully|thank you|take care|see you)\b[^.!?]{0,20}|(?:mit )?(?:freundlichen|besten|lieben|herzlichen|viele|liebe|beste) grüßen?|cordialement|bien à vous|saludos|atentamente|cordiali saluti|atenciosamente|met vriendelijke groet)[,.!]?\s*$/iu;
const ALONE = /^(?:i|i'\w+|ok|okay|o|a|tv|ps|re|fw|fyi|asap|btw|mr|mrs|ms|dr|prof)$/i;
/** Words that greet or belong to nobody although they stand with a capital: "Hi Mom,", "Dear Neighbors". */
const SOFT = /^(?:mom|mum|mommy|mummy|mam|mother|father|dad|daddy|grandma|grandpa|neighbou?rs?|colleagues?|all|team|everyone|everybody|sir|madam|friends?|customers?|customers|i|i'\w+)$/i;
const LINKS = /^(?:of|the|for|and|&|de|del|della|di|da|dos|du|des|la|le|van|von|zu|der|den|y|e|on|in|upon|al|bin|ibn)$/;
/** With a capital and yet no name when it only begins the sentence, so that "Yesterday Anna" is Anna. */
const BEGINS = /^(?:the|a|an|this|that|these|those|my|our|your|his|her|its|their|in|on|at|by|for|from|with|without|after|before|when|while|if|as|since|because|although|though|but|and|or|so|yet|then|there|here|it|he|she|we|you|they|what|who|why|how|where|which|is|are|was|were|do|does|did|has|have|had|can|could|will|would|should|may|might|must|let|please|dear|hi|hello|hey|thanks|thank|yes|no|not|both|all|some|many|most|each|every|one|two|three|today|yesterday|tomorrow|now|later|once|also|only|even|ask|tell|call|meet|see|send|visit|give|bring|take|say|says|said|email|about|until|during|against|between|through|under|over|like|near|inside|outside|behind|beside|across|along|per|via|next|last|however|meanwhile|finally|first|second|recently|instead|perhaps|maybe|did|has|\p{L}+ly|\p{L}+i[sz]e|\p{L}+ing)$/iu;
const FOLLOWS_TITLE = /(?:\b(?:Mr|Mrs|Ms|Miss|Mx|Dr|Prof|Professor|Sir|Lady|Lord|Captain|President|Judge|Herr|Herrn|Frau|Firma|Familie|Monsieur|Madame|Mme|M|Señora?|Sr|Sra|Senhora?|Dona?)\.? )$/;

/** Lines that are a title by their capitals: "How to Organize a Home". */
function titled(line) {
  const words = line.match(/\p{L}[\p{L}\p{M}'’-]*/gu) || [], big = words.filter((w) => /^\p{Lu}/u.test(w)).length;
  return words.length > 1 && words.length < 16 && !/[.!?,;:]\s*$/.test(line) && big >= words.length * 0.6;
}

/** Names by their capitals. German writes every noun with one, so there only what follows a title or stands in a pair counts. */
function names(text, german, add) {
  let from = 0, signs = false;
  for (const line of text.split('\n')) {
    const at = from, signed = signs && /^\s*\p{Lu}[\p{L}'’.-]+(?: \p{Lu}[\p{L}'’.-]*){0,3}\s*$/u.test(line);
    from += line.length + 1;
    if (line.trim()) signs = GOODBYE.test(line);
    // Under "Kind regards," stands who wrote it.
    if (signed) { add(at + /^\s*/.exec(line)[0].length, at + line.trimEnd().length, 'name'); continue; }
    const words = [...line.matchAll(/\p{L}[\p{L}\p{M}\p{N}]*(?:['’-]\p{L}[\p{L}\p{M}\p{N}]*)*/gu)].map((m) => ({ w: m[0], a: m.index, b: m.index + m[0].length, big: /^\p{Lu}/u.test(m[0]) }));
    if (!words.some((w) => w.big)) continue;
    const head = titled(line.replace(/^\s*(?:#{1,6}|[-*•]|\d+[.)])\s+/, ''));
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (!w.big) continue;
      const before = line.slice(0, w.a), own = w.w.replace(/['’]s$/, '');
      const first = !/[\p{L}\p{N},;)%’'&-]["”’]?\s+$/u.test(before) || /(?:^|[.!?:]["”’)]?\s+)(?:["“‘(*_]+)?$/.test(before) || /^\s*(?:[-–*•]|\d+[.)])\s+$/.test(before), title = FOLLOWS_TITLE.test(before), greeted = HELLO.test(before) && before.trim().split(/\s+/).length <= 3;
      if (/^\p{Lu}{2,}s?$/u.test(own) && !ALONE.test(own)) { add(at + w.a, at + w.a + own.length, 'name'); continue; } // NASA, PDFs
      // The run of capitals from here on, with the small words between them: "Ministry of Defence", "Anna van Dyk".
      let j = i;
      for (let k = i + 1, small = 0; k < words.length && small <= 2; k++) {
        if (!/^(?:\.? |-| ?& ?|['’]s )$/.test(line.slice(words[k - 1].b, words[k].a).replace(/^['’]s/, '')) || (/^\./.test(line.slice(words[k - 1].b, words[k].a)) && !/^(?:\p{Lu}|Mr|Mrs|Ms|Dr|Prof|St)$/u.test(words[k - 1].w))) break;
        if (words[k].big) (j = k), (small = 0);
        else if (LINKS.test(words[k].w)) small++;
        else break;
      }
      const length = j - i + 1;
      if (head && !title) continue; // in a title every word has one; those that are known as names are looked for elsewhere
      if (german) {
        const pair = length >= 2 && !first && words[i + 1]?.big && !/^(?:Ende|Anfang|Mitte|Liter|Meter|Kilo|Gramm|Stück|Glas|Tasse|Flasche|Paar|Uhr|Nummer|Seite|Kapitel|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|Herr|Herrn|Frau|Sie|Ihr\p{L}*)$/u.test(own);
        if (title || (pair && length <= 3)) { add(at + w.a, at + words[title ? i : j].b, 'name'); if (!title) i = j; }
        continue;
      }
      if (ALONE.test(own)) continue;
      if (first && !title) {
        if (length < 2 || BEGINS.test(own)) continue; // the next word is looked at by itself
      } else if (greeted && length === 1 && SOFT.test(own)) continue;
      else if (length === 1 && /^(?:mom|mum|mommy|mummy)$/i.test(own)) continue;
      add(at + w.a, at + words[j].b - (/['’]s$/.test(words[j].w) ? 2 : 0), 'name');
      i = j;
    }
  }
}

/** One text is asked about by several in a row, so the last few are remembered for some seconds. */
const lately = new Map();
let clearing = null;
/** @returns [{ from, to, kind }] in the order of the text, none inside another. kind: name quote title code link citation number */
function spans(text, { tongue = tongueOf(text) } = {}) {
  const key = `${tongue} ${text}`;
  if (!lately.has(key)) {
    if (lately.size >= 6) lately.delete(lately.keys().next().value);
    lately.set(key, look(text, tongue));
    clearing ||= setTimeout(() => ((clearing = null), lately.clear()), 5000);
    clearing.unref?.();
  }
  return lately.get(key).map((s) => ({ ...s }));
}
function look(text, tongue) {
  const t = String(text || ''), out = [], taken = new Uint8Array(t.length + 1);
  const add = (from, to, kind) => {
    if (to <= from) return;
    for (let i = from; i < to; i++) if (taken[i]) return;
    taken.fill(1, from, to);
    out.push({ from, to, kind });
  };
  const each = (rule, kind, fits = () => true) => { for (const m of t.matchAll(rule)) if (m[0].trim() && fits(m)) add(m.index, m.index + m[0].length, kind); };
  for (const rule of CODE.slice(0, 1)) each(rule, 'code');
  each(LINK, 'link');
  for (const m of t.matchAll(/\]\((?!https?:)[^()\s]+\)/g)) add(m.index + 1, m.index + m[0].length, 'link'); // [words](#there)
  for (const rule of CITATION) each(rule, 'citation');
  for (const rule of CODE.slice(1)) each(rule, 'code');
  for (const rule of QUOTE) {
    for (const m of t.matchAll(rule)) {
      // What was found inside belongs to the quote, which stands as a whole.
      let clash = false;
      for (const s of out) if (s.from < m.index + m[0].length && s.to > m.index && !(s.from >= m.index && s.to <= m.index + m[0].length)) clash = true;
      if (clash || !/[\p{L}\p{N}]/u.test(m[0])) continue;
      for (let i = out.length - 1; i >= 0; i--) if (out[i].from >= m.index && out[i].to <= m.index + m[0].length) out.splice(i, 1);
      taken.fill(0, m.index, m.index + m[0].length);
      add(m.index, m.index + m[0].length, 'quote');
    }
  }
  each(SLANT, 'title', (m) => /^\p{Lu}/u.test(m[1] || m[2]));
  each(/^[^\p{Ll}\n]*\p{Lu}{2,}[^\p{Ll}\n]*$/gmu, 'title', (m) => (m[0].match(/\p{Lu}{2,}/gu) || []).length > 1); // A LINE IN CAPITALS
  for (const rule of NUMBER) each(rule, 'number');
  names(t, tongue === 'de', (a, b, kind) => {
    // A piece that is free is a name still, when a part of it was something else already.
    add(a, b, kind);
  });
  return out.sort((a, b) => a.from - b.from);
}

/** A function that says whether a stretch meets one of them. */
function guard(list) {
  const all = list;
  return (from, to) => {
    let lo = 0, hi = all.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (all[mid].to <= from) lo = mid + 1; else hi = mid; }
    return !!all[lo] && all[lo].from < to;
  };
}

module.exports = { spans, guard, titled };
