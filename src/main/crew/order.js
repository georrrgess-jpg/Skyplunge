'use strict';
// The plain order in what people say about a job: "forget the dinosaur picture, my son wants something else now" is "forget the
// dinosaur picture", "could you maybe use drawings from now on instead of photos?" is "use drawings instead of photos", and "I
// need the grades before two, do that first" is "do the grades first". It only puts the sentence plainly; who it is for and
// whether anybody is, is found out as for every other. Nothing that may be a wish of its own is left out, see ../talk/reason.js.
const { straight } = require('../language');
const { reasoned, reasonFirst } = require('../talk/reason');

const HI = /^(?:(?:ok(?:ay)?|hey|and|so|oh|now|alright|right|bob|please|well|just|no|wait|actually|look|listen|sorry)[\s,.!]+)*/i;
const HALTS = /^(?:stop|cancel|drop|forget(?: about)?|abort|scrap|skip|pause|hold|ditch|never ?mind|you can (?:stop|drop|forget|skip|cancel|pause)|(?:don't|do not) (?:bother|make|do|write)|(?:i|we) (?:don't|do not|no longer) (?:need|want))\b/i;
/** "Everything you're working on", "all that stuff": all of his jobs. */
const ALL = "(?:everything|all(?: of)?(?: (?:it|that|this|them|these|those|the jobs|your jobs|the work|your work))?|whatever|anything|what|the (?:jobs|tasks|work)|all the (?:jobs|tasks|work|stuff)|all (?:that|your) (?:jobs|tasks|work|stuff))";
const YOURS = "(?:that |which )?(?:you(?:'re| are)|you've got|you have)(?: (?:currently|still|now|just))?(?: (?:working on|doing|busy with|making|running|going|up to|at))?(?: (?:right now|at the moment|now|there))?";
const WHOLE = new RegExp(`^(stop|cancel|drop|abort|pause|hold|halt)(?: with)? (?:${ALL} ${YOURS}|(?:all of (?:it|that|this|them|these|those)|all (?:that|your|the) (?:jobs|tasks|work|stuff)))$`, 'i');
// “Stop with what you have” wants to see that: it is handed over, see parts/times.js, and not thrown away.
const HANDED = /\bwith (?:what(?:ever)?|everything|all)(?: that)? you(?:'ve got| have|'ve)(?: got)?(?: (?:so far|by now|now|right now|there|already))*$/i;
const A_WHILE = /^(?:stop|pause|rest)(?: (?:working|your work|the work|all work))?(?: (?:for (?:a (?:while|moment|minute|bit|second)|now|the moment)))$/i;
const FIRST = [
  /^(?:i|we)(?:'ll| will| do)? (?:really |badly |urgently )?need (the .{2,50}?|my .{2,50}?)(?: (?:before|by|until|till|at|in|for|today|tonight|this|soon|urgently|really|asap)\b[^,.;]*)?[,.;]+ (?:so |and |please )*(?:do|make|start|finish|begin with|take) (?:that|it|this|those|them)(?: one)?(?: (?:first|now|next|before the rest))$/i,
  /^(the .{2,50}?|my .{2,50}?) (?:is|are|has to|have to|must|needs? to)(?: be| really| very| most| more)*(?: (?:urgent|important|due|ready|done|finished|first)\b[^,.;]*)[,.;]+ (?:so |and |please )*(?:do|make|start|finish|begin with|take) (?:that|it|this|those|them)(?: one)?(?: (?:first|now|next|before the rest))$/i,
];
/** "Can the music be a bit faster?", "could the slides have drawings?": a wish, and no question. */
const CAN_BE = /^(?:can|could|might|may|should(?!n't)) ((?:the|my|that|this) (?:(?!(?:be|have|get|look|sound)\b)[\w'-]+ ){1,5}?)(be|look|sound|have|get|become) (?!(?:too|sent|opened|found|seen|used|shared|printed|downloaded|trusted|wrong|true|that|possible|done by|ready)\b)(.{2,80})$/i;
const COULD_YOU = /^(?:can|could|would|will) you (?:(?:maybe|perhaps|possibly|please|just|also|rather) )*(make|use|put|add|give|take|leave|change|turn|keep|let|have|do|write|remove|swap|replace|shorten|set|translate|draw|show|include|move|paint|colou?r) (.{3,120})$/i;
const ON = /,? (?:from (?:now|here) on|for all of (?:them|it)|everywhere|please|maybe|then|instead(?! of))(?= |$)/gi;

/**
 * @returns the order in plain words, or '' when it is plain already or nothing of this kind
 */
function plainOrder(text) {
  const said = straight(String(text || '')).trim(), t = said.replace(HI, '').replace(/[.!?…\s]+$/, '').trim();
  if (!t || t.length > 240 || /["“]/.test(t)) return '';
  for (const r of FIRST) { const m = r.exec(t); if (m) return `do ${m[1]} first`; }
  const told = HALTS.test(t) && !/\?\s*$/.test(said) ? reasoned(t)?.order : null, first = !told && reasonFirst(t)?.order, order = told || (first && HALTS.test(first) && !/\b(?:it|that|this|them)\b/i.test(first) ? first : t);
  const all = !HANDED.test(order) && WHOLE.exec(order);
  if (all) return `${/^(?:pause|hold)$/i.test(all[1]) ? 'pause' : 'stop'} everything`;
  if (A_WHILE.test(order)) return 'pause everything';
  if (order !== t) return order;
  const be = CAN_BE.exec(t);
  if (be && !/ (?:why|how|what|or)\b/i.test(be[3])) return `make ${be[1].trim()} ${/^(?:have|get)$/i.test(be[2]) ? `have ${be[3]}` : be[3]}`.replace(/^make (.+?) have /, 'give $1 ');
  const you = COULD_YOU.exec(t);
  if (you) return `${you[1]} ${you[2]}`.replace(ON, '').replace(/\s+/g, ' ').trim();
  return '';
}

const ANEW = /^(.{6,80}?)(?:,? (?:and|then|but)(?: then)?|[,.;]) ((?:make|write|create|paint|draw|compose|build|find|research|design|plan|translate|summari[sz]e) (?:me )?(?:an?|some|two|three|the) .{3,})$/i;
/** "Forget the logo and make a poster of a lion instead": an end and a beginning. @returns [the order, the new wish], or null */
function andAnew(text) {
  const t = straight(String(text || '')).trim().replace(HI, '').replace(/[.!?\s]+$/, ''), m = HALTS.test(t) && ANEW.exec(t);
  return m && !/\b(?:it|that|them)$/i.test(m[1]) ? [m[1].trim(), m[2].replace(/,? instead$/i, '').trim()] : null;
}

const SWAPS = /^(?:use|take|put in|have|do|make (?:them|it all)|go for) (?!(?:the|my|that|this) (?:mouse|keyboard|browser|other)\b).{2,60}? (?:instead of|rather than|and not) .{2,40}$/i;
/** "Use drawings instead of photos": a change that names no job, and can be meant for the only one there is. */
const swaps = (text) => SWAPS.test(straight(String(text)).replace(HI, '').replace(/[.!?\s]+$/, '').replace(ON, '').trim());

// What is done to a text, and what it consists of.
const TEXTS = /\b(?:paragraphs?|sentences?|words?|headings?|title|headline|line|lines|text|font|letters|page|pages|slide|shorter|longer|simpler|bold|italic|underlined?|formal|spelling|typos?)\b/i;
const PARTS = new Set('the and for with about from into more less bit last first second third next previous title heading headline paragraph sentence word line text font letter page section chapter document doc file part end beginning top bottom make delete remove change'.split(' '));
const bits = (s) => (String(s).toLowerCase().match(/[\p{L}\d]{3,}/gu) || []).map((w) => w.replace(/(?<=\w{3})(?:es|s)$/, ''));
/** With a document of their own in front: whether a change is meant for that, as it names no job and is about text. */
const EDITS = /^(?:make|delete|remove|add|put|change|shorten|lengthen|cut|fix|correct|rewrite|rephrase|underline|turn|move|replace|translate|format|set|take|swap|split|merge|insert|cross) (?!(?:(?:me|us) )?(?:an?|another|some|two|three|\d+) )/i;
const forTheirs = (text, items) => EDITS.test(straight(text).replace(HI, '')) && TEXTS.test(text) && !/\byours?\b/i.test(text) && !items.some((x) => { const own = new Set([...bits(x.title), ...bits(String(x.text).split('\n')[0])]); return bits(text).some((w) => !PARTS.has(w) && own.has(w)); });

/** What every piece of a sort is called, whatever its title says: the jazz piece is music as well. */
const SORTS = new Set('music slides presentation deck picture pictures image photo document doc file video film animation piece one job task'.split(' '));
/** Of several that fit, the one of which the sentence says more: "the planets for class 5". @returns [it], or all of them */
function toldApart(text, items) {
  if (items.length < 2) return items;
  const said = new Set(String(text).toLowerCase().match(/[\p{L}\d]+/gu) || []), own = items.map((x) => new Set(String(x.title).toLowerCase().match(/[\p{L}\d]+/gu) || []));
  const only = items.filter((_, i) => [...own[i]].some((w) => w.length + /\d/.test(w) > 1 && !PARTS.has(w) && !SORTS.has(w) && said.has(w) && !own.some((o, n) => n !== i && o.has(w))));
  return only.length === 1 ? only : items;
}

module.exports = { andAnew, toldApart, plainOrder, swaps, forTheirs };
