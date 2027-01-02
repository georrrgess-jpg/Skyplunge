'use strict';
// What somebody would be sorry about after sending a mail: nobody in To, a promised file that is not there, "Friday, 4
// March" where the 4th is a Thursday, "Dear Anna" to Ben, a slip in the address, a sharp word. It costs nothing, as no
// model is asked. In classic Outlook the draft itself is looked at (./outlook.js), and everywhere else what Bob has
// written into it (`Drafts`, below). He hears of it first and can put it right; what stays is said in the question.
const { dayOf } = require('../browser-link/values');
const { letter, likely } = require('./left-behind');

const SPEAKS_OF_FILES = /\b(?:attach(?:ed|ments?|ing)|enclosed|im anhang|angehängt|anbei|ci-joint|pièce jointe|adjunt[oa]s?|in allegato|em anexo)\b/i;
const NO_FILE = /\b(?:no|without|not?|kein\w*|ohne|sans|sin|forgot\w*|missing|open|see|get|got|received|your|the last) (?:\w+ ){0,2}attach/i; // about somebody else's file, or that there is none
const GAP = /\[[^\]\n]{2,40}\]|\bX{3,}\b|_{4,}/g;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WEEK = [['sunday', 'sun', 'sonntag', 'dimanche', 'domingo', 'domenica'], ['monday', 'mon', 'montag', 'lundi', 'lunes', 'lunedì'], ['tuesday', 'tue', 'tues', 'dienstag', 'mardi', 'martes', 'martedì'], ['wednesday', 'wed', 'mittwoch', 'mercredi', 'miércoles', 'mercoledì'],
  ['thursday', 'thu', 'thur', 'thurs', 'donnerstag', 'jeudi', 'jueves', 'giovedì'], ['friday', 'fri', 'freitag', 'vendredi', 'viernes', 'venerdì'], ['saturday', 'sat', 'samstag', 'samedi', 'sábado', 'sabato']];
const SAID = new RegExp(`(?<!\\p{L})(${WEEK.flat().join('|')})\\.?(?:,? (?:the |den |le |el |der )?|, ?)(\\d{1,2}(?:st|nd|rd|th)?\\.?(?: of)? \\p{L}{3,10}(?:,? \\d{4})?|\\p{L}{3,10} \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?|\\d{1,2}\\.\\d{1,2}\\.(?:\\d{4}|\\d{2})?|\\d{4}-\\d{2}-\\d{2})(?![\\p{L}\\d])`, 'giu');
/** Weekdays that do not go with their dates. Without a year the one before, this one and the next may be meant. */
function wrongDays(text, now = new Date()) {
  const out = [];
  for (const [whole, day, rest] of text.matchAll(SAID)) {
    // "Friday 5 people" or "Monday 12 March to": what follows the day is only a date when its month is one.
    const date = [rest, rest.replace(/,? \d{4}$/, '')].map((s) => dayOf(s, now)).find((d) => d && d !== 'either');
    if (!date) continue;
    const want = WEEK.findIndex((names) => names.includes(day.toLowerCase())), of = (y) => new Date(Date.UTC(y, date.m - 1, date.d)).getUTCDay();
    const year = /\b\d{4}\b|\.\d{2}$/.test(rest), years = year ? [date.y] : [date.y - 1, date.y, date.y + 1];
    if (years.some((y) => of(y) === want)) continue;
    out.push(`“${whole.trim()}” is a ${DAYS[of(date.y)].replace(/^./, (c) => c.toUpperCase())}${year ? '' : ` in ${date.y}`}`);
  }
  return [...new Set(out)];
}
const SHORT = [['robert', 'rob', 'bob', 'bobby'], ['william', 'will', 'bill', 'billy'], ['elizabeth', 'liz', 'beth', 'betty', 'lisa'], ['margaret', 'maggie', 'peggy', 'meg'], ['richard', 'rick', 'dick'], ['john', 'jack'], ['james', 'jim', 'jimmy'], ['edward', 'ed', 'ted', 'ned'], ['henry', 'harry'], ['katherine', 'catherine', 'kate', 'kathy', 'cathy'], ['alexander', 'alexandra', 'alex', 'sasha', 'sandy'], ['michael', 'mike', 'mick'], ['anthony', 'tony'], ['charles', 'chuck', 'charlie'], ['theodore', 'ted', 'theo'], ['susan', 'sue'], ['dorothy', 'dot'], ['joseph', 'joe', 'sepp'], ['johannes', 'hans', 'jo']];
const plain = (s) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
const NOBODY = /^(?:all|everyone|everybody|team|sir|madam|sirs|both|there|friends?|colleagues?|folks|guys|customers?|neighbou?rs?|parents?|teacher|professor|hiring|mr|mrs|ms|miss|dr|prof|damen|herren|again|and|to|from|for|thanks?|my|the|you)$/i;
/** Whom the first line greets, or ''. */
function greets(text) {
  const m = /^\s*(?:dear|hi|hello|hey|good (?:morning|afternoon|evening)|hallo|liebe[rs]?|guten (?:tag|morgen|abend)|bonjour|cher|ch[eè]re|hola|querid[oa]|ciao|car[oa])[ ,]+(?:(?:mr|mrs|ms|miss|dr|prof|professor|herr|frau|m|mme|sr|sra)\.? )?(\p{Lu}[\p{L}'’-]+)(?: (\p{Lu}[\p{L}'’-]+))?/iu.exec(text);
  if (!m || !/^\p{Lu}/u.test(m[1]) || NOBODY.test(m[1])) return '';
  return m[2] && /^\p{Lu}/u.test(m[2]) && !NOBODY.test(m[2]) ? `${m[1]} ${m[2]}` : m[1];
}
/** Whether that name could be the one in To. An address that says nothing of a person fits everybody. */
function fits(name, to) {
  const known = plain(to).replace(/@[^\s,;>]*/g, ' ').match(/\p{L}{2,}/gu) || [];
  if (!known.length || known.every((w) => /^(?:info|office|mail|contact|hello|support|service|team|admin|sales|help|post|kontakt|no|reply|me|the|hr|jobs|press)$/.test(w))) return true;
  return plain(name).split(/[\s'’-]+/).some((n) => known.some((k) => k === n || (n.length > 2 && k.length > 2 && (k.startsWith(n) || n.startsWith(k) || k.includes(n))) || (k.length <= 2 && n.startsWith(k)) ||
    SHORT.some((s) => s.includes(n) && s.includes(k))) || known.some((k) => k.length > 3 && k.slice(1) === n)); // jsmith
}
/** Those in To one by one. Outlook parts them by ";" and writes one of them as "Huber, Anton". */
function someone(to) {
  const all = to.split(';').map((t) => t.trim()).filter(Boolean);
  return all.flatMap((t) => (/^[^,@<]+,[^,@<]+(?:<[^>]*>|\([^)]*\))?$/.test(t) && t.split(',').some((w) => w.trim().split(/\s+/).length === 1) ? [t.replace(',', ' ')] : t.split(',').map((w) => w.trim()).filter(Boolean)));
}
const SLIPS = /@(?:gmial|gmai|gmal|gamil|gnail|gmail\.co(?=$|[\s,;>])|hotmial|hotmal|hotmai|outlok|outloo|yaho|yahooo|iclod|icoud)(?:\.\w+)?(?![\w.])|@[\w-]+(?:\.[\w-]+)*(?:\.con|\.cmo|\.ocm|\.comm)(?![\w.])|@[\w-]+(?=$|[\s,;>])|,com\b/i;
const SHARP = /\b(?:stupid|idiot\w*|ridiculous|incompeten\w*|pathetic|nonsense|shut up|as i (?:have )?(?:already|clearly) (?:said|told|explained|stated)|how many times|are you (?:serious|kidding)|you (?:always|never) (?:listen|answer|reply|do)|unacceptable|useless|damn|bullshit|wtf|unverschämt|unmöglich von (?:ihnen|dir)|lächerlich)\b/i;

/**
 * @param to the names or addresses in To, null where that could not be seen; the same for subject
 * @param files how many files are with it, null where that could not be seen
 * @returns what is wrong, one short sentence without its full stop each
 */
function check({ to, subject, text = '', files = 0, now }) {
  const out = [], gaps = [...new Set(text.match(GAP) || [])], name = greets(text);
  if (to !== null && !to) out.push('nobody is in To');
  if (subject !== null && !subject) out.push('it has no subject');
  const own = text.split(/\n(?:On .{5,120} wrote:|-{3,} ?Original|From: )/)[0];
  if (!files && SPEAKS_OF_FILES.test(own.replace(new RegExp(NO_FILE.source, 'gi'), ' '))) out.push(files === null ? 'the text speaks of an attachment, and I have not attached one' : 'the text speaks of an attachment, but nothing is attached');
  if (gaps.length) out.push(`still to fill in: ${gaps.slice(0, 4).join(', ')}`);
  if (to) {
    const slip = SLIPS.exec(to);
    if (slip) out.push(`the address ending in ${slip[0]} looks mistyped`);
    if (name && someone(to).length <= 3 && !someone(to).some((one) => fits(name, one))) out.push(`it greets ${name}, but goes to ${to.trim().slice(0, 60)}`);
  }
  out.push(...wrongDays(own, now).slice(0, 2));
  const sharp = SHARP.exec(own), loud = own.match(/\b\p{Lu}{4,}(?: \p{Lu}{2,}){2,}/u) || (/!{2,}/.test(own) && ['!!']);
  if (sharp) out.push(`“${sharp[0]}” may sound sharper than meant`);
  else if (loud) out.push(`“${loud[0].slice(0, 30)}” may sound like shouting`);
  return out;
}

const ASKS = /^(?:send|reply|answer|forward|mail|email|e-mail|schedule|shall i send|should i send|ok to send|press “?(?:send|schedule send)|absenden|senden|envoyer|enviar|invia)\b|\bsend (?:it|this|the (?:e-?mail|mail|reply|message|draft|answer))\b/i;
/** What sends a mail off. Whatever is written after that belongs to the next one. */
const GOES = /^\W*(?:send(?: now)?|senden|absenden|envoyer|enviar|invia)\W*$/i, GOES_KEY = /^(?:ctrl\+(?:enter|return)|alt\+s)$/i;
const MAILING = /\b(?:gmail|outlook|mail|thunderbird|compose|inbox)\b/i;
const OLD = 40 * 60000;
/** The draft as far as Bob has written it himself, in a program or a page where it cannot be read as a whole. */
class Drafts {
  constructor() { this.now = null; }
  /** Every command goes by here. It only remembers. */
  see(cmd, title = '') {
    if (cmd.op === 'open') {
      const m = this.address(cmd.target || cmd.text || '');
      if (m) this.now = { files: 0, told: '', at: Date.now(), ...m };
      return;
    }
    const writes = ['set', 'type', 'write', 'paste'].includes(cmd.op) && typeof cmd.text === 'string';
    const d = this.now && Date.now() - this.now.at < OLD && !(writes && this.now.gone) ? this.now : (this.now = { to: null, subject: null, text: '', files: 0, told: '', at: Date.now(), mail: false });
    const names = [...(cmd.names || []), cmd.name || '', cmd.label || ''].join(' ');
    if (d.text && (cmd.op === 'key' ? cmd.combos?.some((c) => GOES_KEY.test(c.join('+'))) : ['press', 'click'].includes(cmd.op) && GOES.test(names))) d.gone = true;
    if (['press', 'click', 'menu'].includes(cmd.op) || cmd.op === 'file') {
      if (/\battach|\bpaperclip|\binsert files?|\banhang|\badd to drive|\binsert from drive/i.test(names) || cmd.op === 'file') d.files++;
      if (/^\W*(?:compose|new (?:mail|email|message)|reply(?: all)?|forward|neue e-?mail|schreiben|antworten)\W*$/i.test(names)) this.now = { to: null, subject: null, text: '', files: 0, told: '', at: Date.now(), mail: true };
      return;
    }
    if (!writes) return;
    d.at = Date.now();
    if (MAILING.test(title)) d.mail = true;
    if (cmd.op === 'set' && /^\W*(?:to|recipients?|an|to recipients|para|à|a)\W*$/i.test(names)) return void Object.assign(d, { to: cmd.text.trim(), mail: true });
    if (cmd.op === 'set' && /\b(?:subject|betreff|objet|asunto|oggetto|assunto)\b/i.test(names)) return void Object.assign(d, { subject: cmd.text.trim(), mail: true });
    if (/^[^\s@]+@[^\s@]+[\t\n ,;]*$/.test(cmd.text)) return void Object.assign(d, { to: [d.to, cmd.text.trim()].filter(Boolean).join(', ') });
    // Written anew into the same box, the old words are gone.
    d.text = (cmd.op === 'set' ? '' : d.text) + cmd.text;
    d.text = d.text.slice(-20000);
  }
  /** Mail that is written by its address, in Gmail, Outlook or as mailto. */
  address(target) {
    if (!/^(?:https:\/\/(?:mail\.google\.com|outlook\.\w)|mailto:)/i.test(target)) return null;
    let u;
    try { u = new URL(target); } catch { return null; }
    const q = u.searchParams, of = (...n) => n.map((k) => q.get(k)).find(Boolean) || '';
    if (u.protocol !== 'mailto:' && q.get('view') !== 'cm' && !/compose/i.test(u.pathname)) return null;
    let to = of('to');
    if (u.protocol === 'mailto:') try { to = decodeURIComponent(u.pathname) || to; } catch { to = u.pathname; }
    return { to, subject: of('su', 'subject'), text: of('body'), mail: true };
  }
  /** A mail that they wrote themselves he has to read first, just before he asks about sending it. @param read for { title, text, items } */
  async look(question, read) {
    const d = this.now, mine = d?.mail && d.text && !d.seen && Date.now() - d.at <= OLD;
    if (mine || !ASKS.test(String(question).replace(/^[^\p{L}]+/u, ''))) return;
    const got = letter(await Promise.resolve(read()).catch(() => null) || {});
    if (got) this.now = { ...got, told: d?.told || '', at: Date.now(), mail: true, seen: true };
  }
  troubles(question) {
    const d = this.now;
    if (!d?.mail || !d.text || Date.now() - d.at > OLD || !ASKS.test(String(question).replace(/^[^\p{L}]+/u, ''))) return [];
    // What he pressed himself can have failed, and what they did he has not seen, so this is what he has done, no more.
    const list = check({ to: d.to, subject: d.subject, text: d.text, files: d.seen ? d.files : d.files || null });
    return list.map((s) => {
      const f = /^the text speaks of an attachment/.test(s) && likely(d.text);
      return f ? `${s}; “${f.name}” in ${f.folder} may be the one` : s;
    });
  }
  /** Before he asks whether to send: once back to him, so that the person is asked about a mail that is in order. */
  before(question) {
    const list = this.troubles(question), key = list.join('|');
    if (!list.length || this.now.told === key) return;
    this.now.told = key;
    throw Object.assign(new Error(`Not asked yet, look at the draft again: ${list.join('; ')}. Put right what is wrong, or ask once more if it is meant like that.`), { pushedBack: true });
  }
  /** The question itself, with what is still open in front of it. */
  warn(question) {
    const list = this.troubles(question);
    return list.length ? `${list.map((s) => `${s.charAt(0).toUpperCase()}${s.slice(1)}. `).join('')}${question}` : question;
  }
}
module.exports = { check, wrongDays, greets, fits, Drafts };
