'use strict';
// What is said about study guides, and what is said while one is open or while they explain something to him.

const tidy = (text) => String(text || '').trim().replace(/[’‘]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|um+|uh+|and|now|bob|please|can you|could you|would you|will you|i want you to|i'd like you to)\b[\s,]*)+/i, '').replace(/[\s,]+(?:please|bob|thanks|thank you)$/i, '').trim();

const SHEET = '(?:cheat ?-?sheets?|crib ?-?sheets?|revision sheets?|review sheets?|summary sheets?|study sheets?|formula sheets?|one[- ]pagers?)';
const GUIDE = '(?:study ?-?guides?|revision guides?|learning guides?|study notes|revision notes|study summar(?:y|ies)|exam guides?|review guides?)';
const LEAD = "(?:let's |i(?:'d like| want| need)(?: to| you to)? |i need |help me (?:to )?)?";
const LIKE = '(?:(?:new|good|nice|quick|short|little|one[- ]page|printable|simple|detailed|full|complete|proper|great|visual) )*';
const MAKE = new RegExp(`^${LEAD}(?:make|create|write|build|prepare|give|get|draft|generate|put together|do|have|want|need)?(?: me| us)? ?(?:an?|the|my|some|another)? ?${LIKE}(?:(?<thing>${GUIDE}|${SHEET})(?: and (?:a )?(?:${GUIDE}|${SHEET}))?)(?: (?<rest>.+))?$`, 'i');
const NAMED = new RegExp(`^${LEAD}(?:make|create|write|build|prepare|give|get|generate|put together)(?: me| us)? (?:an?|the|my) ${LIKE}(?<name>[\\p{L}\\d][\\p{L}\\d' -]{1,40}?) (?<thing>${GUIDE}|${SHEET})(?: (?<rest>.+))?$`, 'iu'); // "a chemistry cheat sheet"
const TURN = new RegExp(`^${LEAD}(?:turn|make|convert|change) (?<what>.+?) into (?:an? |some )?${LIKE}(?<thing>${GUIDE}|${SHEET})$`, 'i');
const EXAMS = '(?:exam|test|midterm|finals?|quiz|class|course|lesson|studies|a-?levels?|gcses?|sats?|boards?)';
// "Summarise chapter 3 for my exam": without the exam it is only a summary, which others give.
const SUM = new RegExp(`^${LEAD}(?:summari[sz]e|sum up|condense|boil down|outline)(?: me)? (?<what>.+?) (?:for|before) (?:my|the|our|an?|tomorrow's|next week's) (?<exam>(?:[\\p{L}\\d]+ ){0,3})${EXAMS}(?: .{0,30})?$`, 'iu');
const ELSEWHERE = /\b(?:in|into|with|using) (?:word|google docs?|notion|one ?note|powerpoint|excel|canva|a (?:word|google) doc(?:ument)?)\b|\b(?:e-?mail|send|text) (?:it|them) to\b/i;
const THIS = /^(?:(?:the |this )?(?:text |notes? )?(?:i(?:'ve| have)? (?:just )?(?:copied|selected|highlighted)|on (?:the |my )?clipboard|clipboard)|what i(?:'ve| have)? (?:just )?(?:copied|selected|highlighted)|(?:all )?(?:this|these|it|that|those)(?: (?:notes?|text|page|passage|selection))?|my clipboard|(?:the |my )?selection)$/i;
const PAPER = '(?:notes?|file|document|pdf|summary|chapter|lecture|slides?|script|book|textbook|reading|handout|unit|module|paper|essay)';
const DECK = /^(?:my |the |our )?(.*?) ?(?:flash ?|study )?(?:cards|deck)$/i;

/** What it is to be made of. @returns { none } | { here, copied } | { deck: name } | { name, file, notes } | { exam: name } | { topic } */
function source(said) {
  let s = String(said || '').trim().replace(/[.?!]+$/, '');
  if (!s) return { none: true };
  const from = /(?:^|\s)(?:from|out of|based on|using|with) (.+)$/i.exec(s);
  if (from) s = from[1];
  s = s.replace(/^(?:on|about|for|of|covering|over|to|that covers|explaining)\s+(?:the (?:topic|subject) (?:of )?)?/i, '').trim();
  if (THIS.test(s)) return { here: true, ...(/\b(?:that|it)$/i.test(s) && { that: true }), ...(/copied|clipboard/i.test(s) && { copied: true }) };
  const exam = new RegExp(`^(?:my|the|our|tomorrow's|next week's|an?) (?:(?:next|upcoming|big|final|mid ?-?term) )*(.{2,40}?) ${EXAMS}(?: .{0,30})?$`, 'i').exec(s);
  if (exam && !new RegExp(`\\b(?:${PAPER}|for|before)\\b`, 'i').test(exam[1])) return { exam: exam[1] };
  if (new RegExp(`^(?:my|the|our) ${EXAMS}(?: .{0,30})?$`, 'i').test(s)) return { none: true };
  // "photosynthesis for my exam on Friday": the exam is only the reason.
  s = s.replace(new RegExp(` (?:for|before) (?:my|the|our|an?|tomorrow's) (?:[\\p{L}\\d]+ ){0,3}${EXAMS}(?: .{0,30})?$`, 'iu'), '');
  const deck = DECK.exec(s);
  if (deck?.[1] && /^(?:my|the|our) /i.test(s)) return { deck: deck[1].trim() };
  if (from || /^(?:my|our) /i.test(s) || new RegExp(`^(?:the )?(?:.{0,40} )?${PAPER}(?: (?:\\d+|[ivx]+|one|two|three|four|five|six|seven|eight|nine|ten))?$`, 'i').test(s) || /\.\w{2,4}$/.test(s)) {
    const file = s.replace(/^(?:my|our|the)\s+/i, '');
    if (new RegExp(`^${PAPER}$`, 'i').test(file)) return { none: true, notes: true };
    return { notes: true, file, name: file.replace(new RegExp(`^${PAPER} (?:on|about|for|from|called|named)\\s+(?:the\\s+)?`, 'i'), '') };
  }
  return { topic: s };
}
const isSheet = (thing) => new RegExp(`^${SHEET}$`, 'i').test(thing || '');

const MEMO = /^(?:(?:give|make|find|tell|think of|come up with|create|get)(?: me)?|(?:i need|do you (?:have|know)|is there|what(?:'s| is| would be)))? ?(?:an?|the|another|some|good|easy|funny|new| )*(?:mnemonics?|memory (?:hook|aid|trick)s?|(?:easy|good|clever|funny|simple) way to (?:remember|memori[sz]e)|acronym to (?:remember|memori[sz]e)|acrostic) ?(?:(?:for|to|about|of|on) (?:remember(?:ing)? |memori[sz](?:e|ing) |learn(?:ing)? )?)?(?<what>.*)$/i;
const TEACH = [
  /^(?:let me|i(?:'ll| will| want to|'d like to| would like to| am going to|'m going to)|can i|may i) (?:try to |try and )?(?:explain|teach|tell)(?: you)? (?<what>how .+? works?|about .+|what .+? (?:is|are|does|do|means?)|why .+)(?: to you)?$/i,
  /^(?:let me|i(?:'ll| will| want to|'d like to| would like to)|can i|may i) (?:try to |try and )?explain (?<what>.+?) (?:to you|back to you|in my own words)(?: in my own words)?$/i,
  /^(?:let me |i want to |i'd like to )?(?:teach (?:it|this|that) back(?: to you)?|explain (?:it|this|that) back(?: to you)?)$/i,
  /^(?:test|check) (?:my understanding|whether i(?:'ve| have)? (?:understand|understood)(?: it| this)?|if i (?:understand|understood)(?: it| this)?)(?: (?:of|on) (?<what>.+))?$/i,
];
const MINE = /\b(?:i|i'm|my|me|we|our|you|your)\b/i; // "how I file my invoices" is a skill that he is to learn
const IT = /^(?:it|this|that|this part|that part|the part|this one|the whole thing|all of it)$/i;
const PAGE = new RegExp(`^(?:(?:open|show(?: me)?|go to|see|bring up|where are) (?:all )?(?:my |the )?(?:${GUIDE}|${SHEET})(?: page)?|(?:what|which) (?:study guides|cheat sheets) (?:do i have|have i got|are there))$`, 'i');
const OPEN = new RegExp(`^(?:open|show(?: me)?|go (?:on|back) (?:with|to)|continue(?: with)?|carry on with|resume|bring up|read(?: me)?) (?:my |the )?(?:(?<a>.+?) (?<t1>${GUIDE}|${SHEET})|(?<t2>${GUIDE}|${SHEET}) (?:on|about|for|of|called) (?<b>.+))$`, 'i');
const PRINT = new RegExp(`^(?:print(?: out)?|save|export|make a pdf of|give me a pdf of) (?:me )?(?:the |my |this |a |that )?(?:(?<a>.+?) )??(?<t>${GUIDE}|${SHEET}|guide)(?: (?:on|about|for|of) (?<b>.+?))?(?<pdf> (?:as|to|into) (?:an? )?(?:pdf|file))?$`, 'i');

/** @returns { act, ... } or null. `act`: make, memo, teach, page, open, print */
function understand(text) {
  const t = tidy(text);
  if (!t || t.length > 260 || ELSEWHERE.test(t)) return null;
  if (PAGE.test(t)) return { act: 'page' };
  const print = PRINT.exec(t);
  if (print && (/^print/i.test(t) || print.groups.pdf || /pdf/i.test(t))) return { act: 'print', sheet: isSheet(print.groups.t), pdf: !/^print/i.test(t), name: (print.groups.a || print.groups.b || '').trim() };
  const turn = TURN.exec(t);
  if (turn) return { act: 'make', sheet: isSheet(turn.groups.thing), ...source(`from ${turn.groups.what}`) };
  const make = MAKE.exec(t);
  // "Study guides" alone, or "a study guide is ...", ask for nothing.
  if (make && (make.groups.rest ? /^(?:on|about|for|of|from|out of|based on|using|with|covering|over|to|that covers)\b/i.test(make.groups.rest) : /^(?:make|create|write|build|prepare|give|generate|put|i |let's|help|draft)/i.test(t))) return { act: 'make', sheet: isSheet(make.groups.thing), ...source(make.groups.rest) };
  const named = !make && NAMED.exec(t);
  if (named && !/\b(?:slides?|recipe|price|time|style|call|contact|fact|spread|balance|data)$/i.test(named.groups.name)) return { act: 'make', sheet: isSheet(named.groups.thing), ...source(named.groups.rest && /^(?:from|out of|based on|using|for my)\b/i.test(named.groups.rest) ? named.groups.rest : named.groups.name) };
  const sum = SUM.exec(t);
  if (sum && !/\b(?:e-?mails?|meeting|inbox|conversation|call)\b/i.test(sum.groups.what)) return { act: 'make', sheet: false, sum: true, ...source(`from ${sum.groups.what}`) };
  const memo = MEMO.exec(t);
  if (memo) {
    const what = memo.groups.what.replace(/^(?:the )?(?:order|names?) of /i, '').trim();
    return { act: 'memo', topic: /^(?:it|this|that|these|this part)?$/i.test(what) ? '' : memo.groups.what.trim() };
  }
  for (const re of TEACH) {
    const m = re.exec(t), what = (m?.groups?.what || '').trim();
    if (!m) continue;
    if (!what || IT.test(what)) return { act: 'teach', name: '' };
    if (MINE.test(what) || /\b(?:problem|happened|situation|meant?|mean by|went wrong)\b/i.test(what)) return null;
    return { act: 'teach', name: what.replace(/^about\s+/i, '') };
  }
  const open = OPEN.exec(t);
  if (open) return { act: 'open', sheet: isSheet(open.groups.t1 || open.groups.t2), name: (open.groups.a || open.groups.b).replace(/^(?:my|the)\s+/i, ''), ...(/^read/i.test(t) && { aloud: true }) };
  return null;
}

// --- while a guide is open -----------------------------------------------------------------------
const NTH = { first: 1, '1st': 1, one: 1, second: 2, '2nd': 2, two: 2, third: 3, '3rd': 3, three: 3, fourth: 4, '4th': 4, four: 4, fifth: 5, '5th': 5, five: 5, sixth: 6, six: 6, seventh: 7, seven: 7, eighth: 8, eight: 8, last: -1 };
const PART = "(?:(?:the |this |that )?(?<nth>first|second|third|fourth|fifth|sixth|seventh|eighth|last|next|previous|1st|2nd|3rd|4th|5th)? ?(?:part|section|chapter)(?: (?<n>\\d+|one|two|three|four|five|six|seven|eight))?)";
const WITHIN = [
  ['read', new RegExp(`^(?:read|say)(?: me| to me| out| aloud)*(?: (?:${PART}|it|this|that|this page|on))?(?: (?:to me|aloud|out loud|out))*$`, 'i')],
  ['go', new RegExp(`^(?:(?:go|skip|jump|move|take me|scroll)(?: on| back| ahead)? to )?${PART}$`, 'i')],
  ['next', /^(?:next(?: (?:one|part))?|skip(?: (?:it|this|that|this part))?|go on|keep reading|read on|move on)$/i],
  ['back', /^(?:previous(?: one)?|go back(?: one)?|back|the one before)$/i],
  ['simpler', /^(?:(?:say|explain|put|make|tell me|give me|can i have) ?(?:it|this|that|this part|me)? ?(?:again ?)?(?:,? ?but )?)?(?:(?:a (?:bit|little|lot)|much|even) )?(?:simpler|easier|more simply|simply|in simple(?:r)? (?:words|terms)|in plain (?:words|english)|like i'm (?:five|5|ten|10|a child))(?: (?:version|words|terms|explanation))?$|^(?:that's|this is|it's) too (?:hard|difficult|complicated)(?: for me)?$|^(?:i (?:don't|do not) (?:get|understand) (?:it|this|that|this part))$/i],
  ['deeper', /^(?:(?:go|explain(?: it| this)?|take it|a bit|give me|tell me) ?)*(?:deeper|in more (?:detail|depth)|more (?:detail|details|depth|deeply|advanced)|further|the details)$/i],
  ['asis', /^(?:(?:back to )?(?:the )?(?:original|normal|first|usual)(?: (?:version|explanation|one|text))|as it was|normal again)$/i],
  ['another', /^(?:(?:can you |could you )?(?:put|say|explain) (?:it|this|that|this part) (?:another way|differently|in (?:another|a different) way|in other words|again differently)|another way(?: to put it)?|in other words|say it differently|(?:give me )?(?:a|another) (?:different )?(?:explanation|comparison|analogy))$/i],
  ['field', /^(?:(?:give|show|tell) me |i (?:want|need) |can i have |what about )?(?:an?|another|one more) example(?: (?:from|in|with|about|of) (?<field>.{2,60}))?$/i],
  ['quiz', /^(?:quiz|test|ask|examine|drill) me(?: (?:on|about))?(?: (?:this|it|that|this part|this guide|the guide|this chapter|this section))?$/i],
  ['practise', /^(?:let me |i want to |let's )?practi[cs]e (?:this|it|that|this part)$|^(?:give me |make )(?:some )?(?:exercises|practice(?: problems| questions)?|a worksheet)(?: (?:on|for|about) (?:this|it|that|this part))?$/i],
  ['board', /^(?:show|draw|explain|put)(?: me)? (?:it|this|that|this part) on the board(?: please)?$|^(?:show me )?on the board$/i],
  ['know', /^(?:i (?:know|get|understand|got) (?:this|it|that|this part)(?: now)?|(?:i've )?got it now|mark (?:it|this|this part) as known|i know this one)$/i],
  ['not', /^(?:not yet|i (?:don't|do not) know (?:this|it|that|this part)(?: yet)?|mark (?:it|this) as not (?:yet|known))$/i],
  ['check', /^(?:(?:show|tell|give) me the answers?|what(?:'s| is) the answer|ask me the questions?)$/i],
  ['sheet', new RegExp(`^(?:show me |open |make |give me |go to )?(?:me )?(?:the |a |its )?${SHEET}$`, 'i')],
  ['print', /^print (?:it|this|that|this guide|the guide)(?: out)?$/i],
];
/** What a sentence means for the guide that is open. @returns { act, part: 'next' | 'previous' | a number from 1, -1 the last, field } or null */
function within(text) {
  const t = tidy(text);
  if (!t || t.length > 120) return null;
  for (const [act, re] of WITHIN) {
    const m = re.exec(t);
    if (!m) continue;
    const { nth = '', n = '', field = '' } = m.groups || {}, w = (nth || n).toLowerCase();
    if (act === 'go' && !w) return null;
    return { act, ...(w && { part: w === 'next' || w === 'previous' ? w : NTH[w] ?? Number(w) }), ...(field && { field: field.replace(/^(?:my field|the field of|the world of) ?/i, '') }) };
  }
  return null;
}

// --- while they explain ----------------------------------------------------------------------------
const TEACHING = [
  ['done', /^(?:(?:ok(?:ay)?|so|and|well|yeah|um|uh)[ ,]+)*(?:that(?:'s| is| was) (?:it|all|everything|about it|the end)(?: (?:i (?:have|know|got|can say)|really|for now|from me))?|(?:i'm|i am) (?:done|finished|ready)|i(?:'ve| have) (?:finished|explained it)|done|finished|the end|end of (?:story|explanation)|how (?:was|is) (?:that|it)|how did i do|(?:so )?(?:is|was) (?:that|it) (?:right|correct)|did i get (?:it|that) right|what do you (?:think|say)|check (?:it|that|me|my explanation)|what did i (?:miss|forget)|(?:did|have) i (?:miss|forget|missed|forgotten) (?:anything|something))$/i],
  ['stop', /^(?:stop(?: (?:it|here|this|explaining))?|cancel(?: (?:it|that|this))?|never ?mind|forget it|leave it|not now|let's (?:stop|leave it)(?: here)?|i (?:give up|don't want to(?: explain)?)|enough(?: for (?:now|today))?|that's enough(?: for (?:now|today))?|skip (?:it|that|the question)|no more questions)$/i],
  ['again', /^(?:(?:let me )?(?:start|begin|try) (?:over|again|from the (?:start|beginning))|(?:let me )?(?:try|do|explain) (?:it|that) again|scratch that|start over)$/i],
  ['blank', /^(?:i (?:really |just )?(?:don't|do not) (?:know|remember)(?: (?:it|that|the answer|any ?more|how it works))?|(?:i have )?no idea|(?:just )?(?:tell|show) me(?: the answer)?|what(?:'s| is| was) (?:the answer|it)|i forgot(?: it)?|i(?:'m| am) stuck|help(?: me)?|give me a hint|(?:a )?hint)$/i],
];
/** @returns one of the above, or '' when it belongs to what they explain */
const teaching = (text) => { const t = tidy(text); return TEACHING.find(([, re]) => re.test(t) || re.test(String(text).trim().replace(/[’‘]/g, "'").replace(/[.!?\s]+$/, '')))?.[0] || ''; };
/** "… and that's how sugar is made. That's it." @returns { text, done } */
function ending(text) {
  const m = /^([^]*?[.!?,;]?)\s*(?:(?:and |so |okay |ok )*(?:that's it|that's all|that's everything|i'm done|i'm finished|how was that|how did i do|is that right|was that right))[.!?\s]*$/i.exec(String(text).replace(/[’‘]/g, "'"));
  return m && m[1].trim() ? { text: m[1].trim(), done: true } : { text: String(text).trim(), done: false };
}

module.exports = { understand, within, teaching, ending, source, tidy };
