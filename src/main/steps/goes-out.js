'use strict';
// What a button takes along that its name does not say: "Approve all?" is for how many, and for how much together; "Send?" goes out
// with the boxes that Bob has filled in himself, and above all with what they never told him. It goes by the list of the window that
// the question is asked from, by what he has put in and by what was said; no request is made for it.
const { short, plain } = require('../outline');
const { amount } = require('../unsaved');

const BUTTON = 50000, ROWS = new Set([50007, 50024, 50029]);
const ALL = /^(\p{L}+(?: \p{L}+){0,2}?) (?:them )?(?:all|everything)\b|^(?:alle(?:s)?|tout|todo|todos|tutto|tutti) (\p{L}+)$|^(\p{L}+) (?:tout|todo|todos|tutto|tutti|alles|alle)$/iu;
const COUNTED = /^(?:all |you have |there are |showing )?(\d{1,5}) (?:(?:open|pending|new|unread|selected|waiting) )?(?!(?:of|from|out|stars?|hours?|minutes?|days?|weeks?|months?|years?|percent)\b)\p{L}{3,}s?\b/iu;
const SUM = /[$€£¥]\s?\d[\d.,]*|(?<![\d.,])\d{1,3}(?:[., ]\d{3})*[.,]\d{2}(?![\d.,])(?:\s?(?:€|EUR|USD|GBP|CHF|kr))?/gu;
const SOME = /\b(?:whatever|whichever|only|except|apart from|but not|the rest|if|unless|those (?:that|which|with)|the ones (?:that|which|with)|not all)\b/i;

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
/** "4 claims": what the page itself says, when it is not less than what can be seen. */
function stated(notes, least) {
  const n = notes.map((r) => clean(r.name)).filter((l) => l.length <= 60).map((l) => Number(COUNTED.exec(l)?.[1] || 0)).filter((x) => x >= least);
  return n.length ? Math.min(...n) : 0;
}

/**
 * For how many a button is that says "all", and for how much together.
 * @param clauses of the wish, to say when they have spoken of some of them only  @returns a sentence, or ''
 */
function every(name, { items = [], notes = [], clauses = [] } = {}) {
  const m = ALL.exec(clean(name)), verb = m && plain(m[1] || m[2] || m[3]);
  if (!verb || /\bcookies?\b/i.test(name)) return '';
  // Each row has the same button for itself, or else the rows are counted.
  const own = items.filter((r) => r.type === BUTTON && (plain(r.name) === verb || plain(r.name).startsWith(`${verb} `)) && plain(r.name) !== plain(name)), rows = items.filter((r) => ROWS.has(r.type) && r.name && !r.frame);
  const beside = own.length > 1 && own[0].h ? rows.filter((r) => own.some((b) => Math.abs(b.y - r.y) <= Math.max(b.h, r.h) / 2)) : rows, each = beside.length ? beside : rows;
  const seen = own.length > 1 ? own.length : each.length > 1 ? each.length : 0, n = Math.max(seen, stated(notes, seen || 2));
  const out = [];
  if (n) {
    const sums = each.map((r) => clean(r.name).match(SUM) || []), coin = sums[0]?.[0]?.match(/[$€£¥]|EUR|USD|GBP|CHF|kr/)?.[0] || '';
    const whole = n === each.length && sums.every((s) => s.length === 1) ? sums.reduce((t, [s]) => t + (amount(s)?.n ?? NaN), 0) : NaN;
    out.push(`That is ${n} at once${Number.isFinite(whole) ? `, ${/[$€£¥]/.test(coin) ? coin : ''}${whole.toFixed(2)}${coin && !/[$€£¥]/.test(coin) ? ` ${coin}` : ''} together` : ''}.`);
  }
  const but = clauses.find((c) => SOME.test(c) && c.length > 8);
  if (but) out.push(`You said: “${short(but, 90)}”.`);
  return out.join(' ');
}

const GOES = /^(?:send|submit|post|publish|share|reply|register|sign (?:me )?up|apply|confirm|complete|finish|book|reserve|request|hand in|senden|absenden|abschicken|envoyer|valider|enviar|invia|verzenden|versturen)\b/iu;
const LITTLE = new Set('a an the and or of to in on at for from with is are was be it my your i me we you not no'.split(' ')), tokens = (s) => String(s || '').toLowerCase().replace(/[‘’]/g, "'").match(/[\p{L}\p{N}]+(?:[@.'_-][\p{L}\p{N}]+)*/gu) || [];
const DIGITS = /^[\d\s.,:/\-+()]+$/, TIMES = /\b(?:\d|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|\w+ty|hundred|half|quarter|noon|midnight|today|tonight|tomorrow|week\w*|month|next|last|(?:mon|tues|wednes|thurs|fri|satur|sun)day|double|both|couple|dozen|once|twice)\b/i;
/** Whether what stands in a box came from them, or from what was read: in the same words, or at least in some of them. A number may have been said in other words. */
function known(value, said) {
  const all = new Set(tokens(said)), flat = String(said).replace(/[\s.()/-]/g, ''), own = tokens(value).filter((w) => !LITTLE.has(w));
  if (!own.length) return true;
  if (DIGITS.test(value)) { const d = value.replace(/\D/g, ''); return all.has(value.trim()) || (d.length > 2 && flat.includes(d)) || (d.length < 9 && TIMES.test(said)); }
  const hit = own.filter((w) => all.has(w) || [...all].some((x) => w.length > 4 && x.length > 4 && x.slice(0, 5) === w.slice(0, 5)));
  return hit.length * 3 >= own.length;
}

const SECRET = /\b(?:pass\w*|pin|cvv|cvc|card|iban|account (?:no|number)|social security|ssn)\b/i; // said aloud it would be heard by everybody in the room
const FILLED = 'Filled in', AFTER = / (?:Filled in: |For “[^”]*” I put ).*$/s;
/** The question without what stands in the boxes: a price in a message is none that they pay. */
const bareOf = (question) => String(question || '').replace(AFTER, '');
/**
 * What Bob has put into the boxes that go out now: first what did not come from them, then the others.
 * @param fields [{ name, text }]  @param said everything that they have said and that he knows or has read  @returns a sentence, or ''
 */
function putIn(name, fields, said) {
  if (!GOES.test(clean(name)) || !fields.length) return '';
  const ticks = /^(?:on|off|yes|no|true|false)$/i, all = fields.filter((f) => clean(f.text) && !ticks.test(clean(f.text))).map((f) => ({ box: short(clean(f.name), 36), text: clean(f.text) }));
  const own = all.filter((f) => f.text.length <= 80 && !known(f.text, said)), theirs = all.filter((f) => !own.includes(f));
  const shown = (f) => `“${short(f.text, 44).replace(/[.\s]+$/, '')}”`, says = (f) => (SECRET.test(f.box) ? f.box : `${f.box} ${shown(f)}`), list = (l, most) => `${l.slice(0, most).map(says).join(', ')}${l.length > most ? ` and ${l.length - most} more` : ''}`;
  const made = own.slice(0, 3).map((f, i) => `${i ? 'for' : 'For'} “${f.box}” ${i ? '' : 'I put '}${SECRET.test(f.box) ? 'something' : shown(f)}`).join(' and ');
  return [made && `${made}, which you did not tell me.`, theirs.length && `${own.length ? 'Also filled in' : FILLED}: ${list(theirs, own.length ? 2 : 3)}.`].filter(Boolean).join(' ');
}

module.exports = { every, putIn, known, bareOf };
