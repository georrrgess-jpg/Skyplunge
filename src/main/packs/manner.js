'use strict';
// How what Bob writes himself is to read: the lines for the level, the dialect and the tone that the user has named or that
// always hold, and a look at the finished text. An ordinary day costs nothing: the section only goes along with a wish to
// write something, and only when something was chosen or the text is a long one. The rewriting of a text that stands there
// already is not done here, see ../text/writer.js.
const manner = require('../manner');
const { tongueOf } = require('../text/tongue');

const THING = '(?:e-?mails?|mails?|letters?|messages?|texts?|reply|replies|answers?|essays?|papers?|reports?|articles?|posts?|blog ?posts?|story|stories|speech(?:es)?|toasts?|poems?|summary|summaries|descriptions?|invitations?|invites?|notes?|paragraphs?|pages?|drafts?|reviews?|bios?|biography|statements?|applications?|cover letter|captions?|newsletters?|announcements?|scripts?|introductions?|intros?|conclusions?|thank[- ]yous?|handouts?|leaflets?|flyers?|instructions?|guides?|words)';
const WRITES = new RegExp(`\\b(?:writ(?:e|es|ing)|draft|compose|type(?: up| out)?|word|put together|come up with)\\b(?!.{0,12}\\b(?:code|script|function|program|formula|macro)\\b)|\\b(?:make|create|do|start|need|send|prepare|finish|begin)\\b.{0,40}\\b${THING}\\b|\\b(?:answer|reply to|respond to)\\b.{0,40}\\b(?:mails?|e-?mails?|message|letter|him|her|them|it|this)\\b`, 'i');
const LONG = 300, LONG_ONE = /\b(?:(?:long|detailed|full)(?:er)? (?:text|article|letter|report|essay|story|speech)|(?:[2-9]|\d\d|two|three|four|five|six) (?:full )?pages?)\b/i;
const PLAN = 'Settle one line per paragraph first: its point. Then write, each paragraph with its point first, its sentences linked by sense and of different length.';

// In a free wish ("write Tom a letter about the British Museum at a grade 6 level") only what is plainly about the wording counts.
const TONGUE = "(?:(?:british|american|canadian|australian|new zealand|irish|indian|us|uk|european|brazilian|latin american|mexican|argentin(?:e|ian)|swiss|austrian|standard|qu[eé]bec) (?:standard )?(?:english|spelling|portuguese|spanish|german|french))";
const NAMED = [
  new RegExp(`\\b(?:in|with|using|use|uses) (?:proper |correct |good )?${TONGUE}\\b(?! (?:classes|lessons|teachers?|course|literature|history))`, 'i'),
  /\b(?:at|on|for|in) (?:an? |the )?(?:(?:grade|year)[- ](?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)|\w+[- ]grade|[abc][12]|(?:very )?(?:simple|plain|basic|easy|everyday|professional|academic|expert|university|college|high[- ]school|middle[- ]school|elementary))(?:[- ](?:reading|english|school))? level\b/i,
  /\b(?:for|so that) (?:a )?(?:\w+[- ]graders?|(?:grade|year) \d{1,2}|\d{1,2}[- ]year[- ]olds?|(?:young )?children|kids|beginners|experts|specialists)\b(?: (?:can )?(?:understand|read|follow)s?(?: it)?)?/i,
  /\bin (?:very |really )?(?:simple|plain|easy|everyday|professional|academic|formal|casual|friendly) (?:words|language|english|terms|style|tone)\b/i,
];
/** What was said about the wording in a wish to write something: a choice, {} when nothing was. */
function wished(text) {
  const t = String(text || ''), out = {};
  for (const r of NAMED) {
    const m = r.exec(t), c = m && manner.read(m[0].replace(/^(?:for|so that)\b/i, 'for'))?.choice;
    if (c) for (const [k, v] of Object.entries(manner.clean(c))) out[k] ||= v;
  }
  return out;
}
const wordsIn = (text) => Math.max(0, ...[...String(text).matchAll(/\b(\d{1,2}[,.]?\d{3}|\d{3})[- ]?words?\b/gi)].map((m) => +m[1].replace(/\D/g, '')));
/** Kept for the moment between "does it apply" and "what does it say", which follow each other in ../prompt.js. */
let now = { choice: {}, long: false };

const pack = (module.exports = {
  manner: null, // the lasting choices, from ../parts/manner.js
  order: 66.5,
  when: {
    test(text) {
      if (!WRITES.test(text)) return false;
      const said = wished(text), { choice } = pack.manner?.inForce({ said }) || { choice: said };
      const long = wordsIn(text) >= LONG || LONG_ONE.test(text);
      now = { choice, long };
      return long || Object.keys(choice).length > 0;
    },
  },
  get section() { return [manner.brief(now.choice), ...(now.long || !Object.keys(now.choice).length ? [PLAN] : [])].filter(Boolean).join('\n'); },
  wished,
  /**
   * A text that Bob has written: the sure words of its dialect put right, for nothing. When a level was asked for in so many
   * words and clearly missed, the note that goes back anyway says so; no request is made for it.
   */
  finish(agent, text, notes) {
    const said = wished(agent?.goal?.text), tongue = tongueOf(text) || '';
    const { dialect } = pack.manner?.inForce({ said, tongue: said.dialect ? '' : tongue }).choice || said;
    const out = dialect && (!tongue || dialect.startsWith(tongue)) ? manner.swap(text, dialect).text : text, want = manner.levelOf(said.level || '');
    const is = want && notes ? manner.level(out) : null;
    if (is && is.grade !== null && is.words >= 60 && is.grade > want.high + 2)
      notes.push(`The text reads at grade ${is.grade}; ${want.grade ? `grade ${want.grade}` : `grade ${want.high} or below`} was wanted. Hardest: ${is.hardest.map((h) => `“${out.slice(h.from, h.to).replace(/\s+/g, ' ').split(' ').slice(0, 9).join(' ')} …”`).join(', ')}. \`reword\` them, shorter and in everyday words.`);
    return out;
  },
});
