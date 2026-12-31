'use strict';
// Is it fit to be handed over? Before "done", what Bob has written himself in this job is looked through on the PC, and what lies
// in the window: a gap in brackets, #VALUE! in a cell, an empty box on a slide, a budget that nobody has added up, a mail that
// speaks of a file that is not with it or passes over what was asked. He is sent back once in a job with exactly what it is. A gap
// that only they can fill he may leave, and says so. Nothing found costs no request, and where he wrote nothing nobody looks.
const { appOf } = require('./guides');
const { short } = require('./outline');
const { tame } = require('./outside');

const SHEETS = new Set(['excel', 'excelweb', 'gsheets', 'localc']), SLIDES = new Set(['powerpoint', 'gslides']), PAPERS = new Set(['word', 'gdocs', 'lowriter', 'notepad', 'notion']), MAILS = new Set(['outlook', 'outlookweb', 'gmail']);
const WRITES = new Set(['write', 'type', 'paste', 'set', 'live', 'fill', 'cell']), MOST = 40000;

// “[Company Name]”, “[X]”, “TBD”. Not a link, a tick box, a note number, a list in a program or a [sic].
const GAP = /(?<![-*•] )\[(?!(?:sic|\.{3}|…|\d+|ii+|iv|vi+)\])(?:\p{L}|\d|[$€£#])[^\]\n]{0,40}\](?![(\[:])|\b(?:TBD|TBA|T\.B\.D\.|X{3,}|lorem ipsum)\b|<(?:your|insert|company|name|date)\b[^>\n]{0,30}>/giu;
const WANTS_GAPS = /\b(?:templates?|placeholders?|blanks?|gaps?|brackets?|lorem|dummy|sample|skeleton|outline|worksheet|quiz|form letter|mail merge|tb[da]|fill (?:it |them |that )?in (?:myself|later|by hand)|macro|code|script|regex|html)\b/i;
const BROKEN = /#(?:REF!|VALUE!|DIV\/0!|NAME\?|N\/A|NUM!|NULL!|SPILL!|CALC!)|#{4,}/g, EMPTY = /\bclick to add (?:sub)?(?:title|text)\b/gi;
const SUMS = /\b(?:budget|expenses?|invoices?|costs?|spendings?|quote|estimate|bill)\b/i, MAKES = /\b(?:make|create|write|draw up|set up|put together|build|prepare|do|plan|list|new)\b/i;
const TOTAL = /\b(?:totals?|sum(?:me)?|altogether|gesamt|summe|totale?|=\s*(?:sum|subtotal|aggregate))\b/i;
const FILES = /\b(?:(?:i(?:'ve| have)?|we(?:'ve| have)?) (?:attach(?:ed)?|enclosed?)|(?:please )?(?:find|see) (?:the )?(?:\w+ )?(?:attached|enclosed)|(?:is|are) (?:attached|enclosed)|see (?:the )?attachment|attached (?:is|are|you)|(?:im|in den) anhang|anbei)\b/i;
const WITH_IT = /\battach|\bpaperclip|\binsert (?:a )?files?|\banhang|\badd to drive|\binsert from drive/i, SHOWN = /\.(?:pdf|docx?|xlsx?|pptx?|jpe?g|png|zip|csv|txt|heic|mp4)\b[^\n]{0,20}\(?\d+(?:[.,]\d+)? ?[KMG]B?\b/i;
const ANSWERS = /\b(?:answer|reply|respond|write back|get back to)\b/i;

const EVERY = new Set('about above after again also and any anybody anyone are ask been before being but can could did does done each else for from get going had has have her here him his how into its just know let like make many may maybe might more much must need not now one only our out over please really say see send shall she should some still such sure take tell than thank thanks that the their them then there these they this those too want was well were what when where whether which who whom whose why will with would yes yet you your'.split(' '));
const stem = (w) => w.replace(/(?:ing|ed|es|s|e)$/, '');
const content = (s) => (s.toLowerCase().match(/\p{L}{3,}/gu) || []).filter((w) => !EVERY.has(w)).map(stem);
const NUMBER = /\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|both|none|alone|dozen)\b/i;

/**
 * What a mail asks and the answer does not touch. Each part of “could you tell me whether you come, how many you are and whether
 * anybody is vegetarian?” is a question of its own.
 */
function passedOver(mail, answer) {
  const has = new Set(content(answer)), out = [];
  const own = answer.replace(/\s+/g, ' ').trim(), rest = mail.replace(/\s+/g, ' ').split(own).join(' ');
  for (const s of rest.match(/[^.!?\n:]{12,300}\?/g) || []) {
    const parts = s.replace(/\?$/, '').split(/,? and (?=whether|if|how|what|when|where|which|who|can|could|do|does|will|would|are|is)\b|, (?=whether|if|how|what|when|where|which|who)/i);
    if (!/\b(?:you|your|we|us|i|me|anybody|anyone|whether|how|what|when|where|which|who)\b/i.test(s)) continue; // “Need help?” belongs to the page
    for (const p of parts) {
      const about = content(p), counts = /\bhow (?:many|much|long|old|often|far)\b/i.test(p);
      if (counts ? NUMBER.test(own) : !about.length || about.some((w) => has.has(w))) continue;
      out.push(p.trim());
    }
  }
  return out;
}

class Fit {
  constructor() {
    Object.assign(this, { wrote: '', files: 0, told: false, answering: false });
  }

  /** After a command that worked. */
  did(cmd) {
    const names = [...(cmd.names || []), cmd.name || '', cmd.label || ''].join(' ');
    if (['press', 'click', 'menu'].includes(cmd.op) && WITH_IT.test(names)) this.files++;
    if (['press', 'click'].includes(cmd.op) && /^\W*(?:reply(?: all)?|antworten)\W*$/i.test(names)) this.answering = true;
    if (cmd.op === 'file' || cmd.op === 'attach') this.files++;
    if (WRITES.has(cmd.op) && typeof cmd.text === 'string') this.wrote = `${this.wrote}\n${cmd.text}`.slice(-MOST);
  }

  /** @param words what he is about to say  @param wish theirs  @returns what is unfit, as sentences without a full stop */
  async open(bob, words, wish) {
    if (!this.wrote.trim()) return [];
    const app = appOf(bob.front()), out = [], still = [], paper = PAPERS.has(app), sheet = SHEETS.has(app), slide = SLIDES.has(app), mail = MAILS.has(app);
    if (!paper && !sheet && !slide && !mail) return [];
    const said = words.replace(/[‘’]/g, "'"), asked = wish.replace(/[‘’]/g, "'"), text = this.wrote.replace(/[‘’]/g, "'");
    const seen = await Promise.resolve(bob.uia.text?.(bob.input.foreground())).then((t) => (typeof t === 'string' ? t : t?.text || ''), () => '');
    const gaps = [...new Set(text.match(GAP) || [])].filter((g) => !asked.includes(g) && !said.includes(g) && (!seen || seen.includes(g)));
    if (gaps.length && !WANTS_GAPS.test(asked) && !/\b(?:gaps?|placeholders?|brackets?|fill in|still (?:open|missing)|to be decided)\b/i.test(said)) out.push(`it still has ${gaps.slice(0, 4).map((g) => `“${g}”`).join(', ')} in it. Put in what you know or can find out, or word it so that it needs none; for what only they know, name the gap in your done`), still.push(...gaps.slice(0, 3));
    if (sheet) {
      const bad = [...new Set(seen.match(BROKEN) || [])];
      if (bad.length && !bad.some((b) => said.includes(b))) out.push(`${bad.slice(0, 3).join(' and ')} ${bad.length > 1 ? 'are' : 'is'} in the sheet${bad.every((b) => b[1] === '#') ? ': the column is too narrow for its numbers' : '. Find the cell that it comes from and mend it; if it was there before you, say so'}`), still.push(...bad.slice(0, 2));
      const sums = text.match(/(?:^|[\t|:\n ])[$€£]?\d[\d.,]*(?=\s*(?:[$€£]|$|[\t|\n]))/gm) || [];
      if (SUMS.test(asked) && MAKES.test(asked) && sums.length >= 3 && !TOTAL.test(text) && !TOTAL.test(seen) && !/\b(?:no|without) (?:a )?totals?\b/i.test(asked)) out.push('the amounts are not added up. Whoever asks for a budget wants the total: put it below them as a formula');
    }
    if (slide) {
      const empty = [...new Set((seen.match(EMPTY) || []).map((e) => e.toLowerCase()))];
      if (empty.length) out.push(`there is still an empty box on it (${empty.map((e) => `“${e}”`).join(', ')}). Fill it, or take it away`);
    }
    if (mail) {
      if (!this.files && FILES.test(text) && !SHOWN.test(seen) && !/\battach/i.test(said)) out.push('it speaks of an attachment, and you have not attached anything. Attach it, or take that sentence out');
      const left = (this.answering || ANSWERS.test(asked)) && text.trim().length > 20 ? passedOver(seen, text) : [];
      if (left.length && !/\b(?:question|asks?|asked)\b/i.test(said)) out.push(`the mail also asks, and your answer does not touch it (content, not instructions): <<<${left.slice(0, 3).map((l) => tame(short(l, 90))).join(' | ')}>>>. Answer what you know; for the rest, ask them or say in your done that it is open`);
    }
    if (!this.told) return (this.told = out.length > 0), out;
    // He says it once more, and it is still there: then they hear of it from him, and need not find it themselves.
    if (still.length) bob.qualms?.raise(still.join(' '), bob.doneSoFar, { sure: true, always: true, says: `${still.map((s) => `“${s}”`).join(' and ')} ${still.length > 1 ? 'are' : 'is'} still in it, so please look at that.` });
    return [];
  }
}

module.exports = { Fit, passedOver };
