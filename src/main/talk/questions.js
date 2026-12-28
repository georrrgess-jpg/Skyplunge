'use strict';
// Questions in the middle of a job, by their words alone: several in one breath are taken apart, each to stand by itself,
// and a short one that leans on an earlier one finds it again: "and of Chile?", "why?", "the second one: more detail",
// "what was that about Peru?". Only what is plain is decided here. All else stays one sentence, or goes to the model.
const { unquoted } = require('../crew/clauses');
const { telling } = require('../goal');
const { bare, straight } = require('./amid');

// --- several in one breath --------------------------------------------------------------------------------------
const AUX = "(?:is|are|was|were|do|does|did|can|could|will|would|should|has|have|had|isn't|aren't|doesn't|don't|won't)";
const WHO = '(?:i|you|he|she|it|we|they|there|the|a|an|my|your|his|her|our|their|this|that|these|those|any|anyone|anybody|all|both|most|some|people|one)';
// "what the capital is" and "where he went" belong to the sentence before them; "what is the capital" and "where did he go" are questions.
const OPENS = new RegExp(
  `^(?:(?:and|also|plus|then|or|but|oh|well|so)[\\s,]+)*(?:${[
    `(?:what|who|where|when|why|how|whose)(?:'s|'re|'d|'ll)\\b(?! .{0,30} (?:is|are)$)`,
    `(?:what|who|whom|where|when|why|how) ${AUX}\\b(?= \\S)`,
    `how (?:many|much|far|long|old|tall|big|high|deep|wide|heavy|fast|often|soon|late|early|large|small|hot|cold|warm|expensive|cheap|good|bad|hard|easy|likely|come)\\b(?= \\S+ \\S)(?! (?:the|a|an|i|you|he|she|it|we|they|my|his|her|their|our) )`,
    `(?:what|which|whose) (?!(?:${WHO.slice(3, -1)})\\b)[\\w'-]+(?: (?!(?:${WHO.slice(3, -1)})\\b)[\\w'-]+){0,3}? ${AUX}\\b(?= \\S)`,
    `(?:who|which(?: [\\w-]+)?) (?!(?:${WHO.slice(3, -1)}|to|if|and|or|of)\\b)[a-z]+(?:s|ed|t|ote|ade|on|ew|ang|unded|ave|ook|an|ent|aid|old|old|it)\\b(?= \\S)`,
    `${AUX} (?:${WHO.slice(3, -1)}|[A-Z][\\w'-]*|[a-z]+s)\\b(?= \\S)`,
  ].join('|')})`, 'i');
const TELL = /^(?:(?:can|could|would|will) you (?:please )?(?:tell me|explain|say)|tell me|do you know|i wonder|remind me)\b/i;
const MOST = 6;
const count = (t) => t.split(/\s+/).filter(Boolean).length;
const tidy = (t) => {
  const s = t.trim().replace(/^(?:(?:and|also|plus|then|or)[\s,]+)+/i, '').replace(/[\s,;]+$/, '');
  return s && `${s.charAt(0).toUpperCase()}${s.slice(1)}${/[.!?]$/.test(s) ? '' : '?'}`;
};
const asksOne = (t) => (OPENS.test(t.trim()) || TELL.test(bare(t).t)) && count(t) >= 3;

/** Where one question may end and the next begin, by position, with quoted words left whole. */
function cuts(plain) {
  const all = [];
  for (const m of plain.matchAll(/\s*(?:[,;]|\s-|\s[–—])?\s+(?=(?:and|also|plus|then|or)\s)|\s*[,;]\s+|[?.!]+["”']?\s+/gi)) all.push([m.index, m.index + m[0].length, /[?.!]/.test(m[0])]);
  return all;
}

/**
 * "What's the capital of Peru, how far is it from here, and will it rain tomorrow?"
 * @returns the questions, each a sentence of its own, or [] when it is one, or anything else than questions
 */
function apart(text) {
  const s = straight(text).replace(/\s+/g, ' ');
  if (s.length > 600 || s.length < 14) return [];
  const { lead } = bare(s), from = lead ? s.toLowerCase().indexOf(lead) + lead.length : 0, said = s.slice(Math.max(0, from)).replace(/^[\s,.:!–—-]+/, '');
  const plain = unquoted(said), parts = [];
  let begun = 0;
  for (const [end, next, stop] of cuts(plain)) {
    if (end < begun) continue;
    const left = plain.slice(begun, end), rest = plain.slice(next);
    if (!asksOne(left)) continue;
    if (!stop && !OPENS.test(rest)) continue;
    // "Do you know who called and what they wanted" is one; and so is "tell me what it is and why it matters".
    if (!stop && TELL.test(bare(left).t) && !new RegExp(`^(?:(?:and|also|plus|then|or)\\s+)*(?:what|who|where|when|why|how|${AUX})(?:'s|'re)?\\b`, 'i').test(rest)) continue;
    parts.push([begun, end]);
    begun = next;
  }
  if (!parts.length) return [];
  const last = plain.slice(begun);
  if (!asksOne(last)) return [];
  const all = [...parts, [begun, said.length]].map(([a, b]) => tidy(said.slice(a, b)));
  return all.length <= MOST && all.every(Boolean) ? all : [];
}

/** "What's the capital of Peru? And make the title bold.": a question and a wish, each in a sentence of its own. @returns [] or the parts */
function mixed(text) {
  const s = straight(text).replace(/\s+/g, ' ').trim(), plain = unquoted(s), ends = [...plain.matchAll(/[?.!]["”']?\s+(?=\S)/g)];
  if (!ends.length || ends.length > 2) return [];
  const parts = [];
  let from = 0;
  for (const m of ends) parts.push(s.slice(from, m.index + 1)), (from = m.index + m[0].length);
  parts.push(s.slice(from));
  const asks = parts.map((p) => /\?$/.test(p.trim()) && asksOne(p));
  // A "no", a "wait" or half a sentence beside it says how the rest is meant, so that stays together.
  if (!asks.includes(true) || !asks.includes(false) || parts.some((p, i) => !asks[i] && (count(bare(p).t) < 3 || /\?$/.test(p.trim()) || !/^(?:(?:and|also|then|please|now|oh)[\s,]+)*[a-z]+\b/i.test(p) || /^\W*(?:no|not|wait|i|it|he|she|they|we|that|this|there|because|my|the|yes|yeah)\b/i.test(bare(p).t)))) return [];
  return parts.map((p) => p.trim());
}

// --- one that leans on another ------------------------------------------------------------------------------------
const NTH = ['first', 'second', 'third', 'fourth', 'fifth'], NUMBER = ['one', 'two', 'three', 'four', 'five'];
const WHICH = `(?:the )?(?:(${NTH.join('|')}|last|other)(?: (?:one|question|answer|thing))?|(?:number|question|answer) (${NUMBER.join('|')}|[1-5]))`;
const MORE = "(?:more(?: details?| about it| on it| please)*|(?:some |a bit |a little )?more (?:detail|details|please)|in (?:more )?detail|why|how so|explain(?: (?:it|that|more))?|tell me more|go on|longer|say more)";
const BRING = '(?:(?:read|tell|give|show)(?: me)?|repeat|say|what was|what is|what\'s)';
const RE = {
  all: /^(?:(?:please |now |okay |and |you can )*(?:read|tell|say|give|show)(?: me| us)? (?:them|those|the (?:others?|rest|answers?)|the other (?:two|three|four|ones?|answers?)|all(?: of (?:them|it))?|both(?: of them)?|your answers?|the (?:two|three|four)(?: others?| answers)?)(?: (?:to me|out|aloud|out loud|now|please|then|as well|too))*|(?:and )?(?:what (?:are|were)|what about|and) (?:the (?:others?|rest)|the other (?:two|three|four|ones?|answers?)|those (?:two|three|four)?)(?: answers?)?)$/i,
  asked: /^(?:what (?:have|had) i (?:just )?asked(?: you)?(?: (?:so far|just now|today|again|already))*|what did i (?:just )?ask(?: you)?(?: (?:so far|just now|before|about|again))*|what were my (?:last )?questions?|(?:which|what) questions (?:did i ask|have i asked|are (?:still )?(?:open|left|unanswered)|have you answered|are you (?:on|answering))(?: you)?(?: so far)?|(?:list|show me|read me) my questions)$/i,
  again: /^(?:what was that (?:again )?about|what(?: did|'d) you (?:just )?(?:say|tell me|find(?: out)?) about|(?:can you )?(?:remind me|tell me again|say again|repeat) (?:about |of )?(?:what (?:you said|that was|it was) about )?|what was (?:the (?:answer|thing) (?:about|on|to|for)|it about)) (.{2,80}?)(?: (?:again|before|earlier|just now))?$/i,
  answer: /^(?:what was (?:the|your) (?:last )?answer|(?:read|tell|give|show) me (?:the|your|that) (?:last )?answer|repeat (?:the|your|that) (?:last )?answer|what was that answer)(?: again| once more)?$/i,
  still: /^(?:(?:did|have) you (?:find|found|get|got|look(?:ed)? up)(?: (?:out|anything|something))?|any (?:luck|news|answer|word)|what about|how far are you|do you (?:have|know)(?: the answer)?)(?: (?:yet|already))?(?: (?:with|on|to|about))? (.{2,80}?)(?: (?:yet|already|now|so far))?$/i,
  drop: /^(?:(?:oh |no |okay |actually )*)(?:never ?mind|forget|skip|drop|leave|cancel|stop) (?:about )?(?:the|that|my) (?:last |other )?questions?(?: (?:about|on|of) (.{2,60}))?$/i,
  nth: new RegExp(`^(?:and )?${WHICH}[\\s,:–—-]+(${MORE})$`, 'i'),
  onNth: new RegExp(`^(?:can you )?(?:give me |tell me |and )?(${MORE}|more detail(?:s)?|what do you mean) (?:on|about|of|with|for|to|by) ${WHICH}$`, 'i'),
  sayNth: new RegExp(`^(?:and )?${BRING} ${WHICH}(?: again| once more)?$`, 'i'),
  why: /^(?:(?:and |but |so )?(?:why(?: (?:not|is (?:that|this)|so))?|how come|how so|really|since when|until when|where(?: exactly)?|when(?: exactly)?|who(?: exactly)?|(?:are you )?(?:sure|certain)|says who|which one|what else|what for|(?:and )?then what|and now|like what|such as|for example)|what do you mean(?: by that)?|(?:can you |could you |please )?(?:explain|elaborate(?: on)?|expand on|clarify)(?: (?:that|it|this))?(?: (?:to me|a bit|more|again|please))*|(?:can you |could you |please )?give me an example|(?:can you |could you |please )?(?:say|put|explain) (?:that|it) (?:in )?(?:simpler|other|plain|easier|fewer|simple)(?: (?:words|terms|english))?|simpler(?: please)?|in (?:simple|simpler|plain|other) (?:words|terms|english)|(?:(?:can|could) you )?(?:tell me |say |give me )?(?:a (?:bit|little) )?more(?: details?)?(?: (?:about|on) (?:that|it|this|him|her|them))?|(?:(?:can|could) you )?tell me (?:a (?:bit|little) )?more(?: about (?:that|it|this|him|her|them))?|go into (?:more )?detail)$/i,
  piece: /^(?:and|what about|how about|or|same for|so what about)\b[\s,]*(.{1,60})$/i,
  in: /^(?:in|at|of|for|to|by|on|times|plus|minus|divided by) .{1,40}$/i,
};
// A question that means nothing without what it is about: "how many people live there?", "is it far?"
const LEANS = /\b(?:it|its|he|him|his|she|her|they|them|their|there|then|that|those|these|this|one|ones)\b/i;
const OF_WORK = /\b(?:you|your|yourself|done|finished|ready|saved?|working|work|sent|printed|open(?:ed)?|step|job|task|file|folder|page|screen|window|button|column|row|title|typed?|written|click(?:ed)?)\b/i;
// "What's that?", "what does this error mean?" and "is that one free?" point at something, and not at an answer.
const POINTS = /\b(?:that|this|these|those) (?:ones?|(?:[\w-]+ )?(?:page|site|window|error|message|warning|button|icon|pop-?up|box|picture|photo|image|chart|graph|video|song|sign|symbol|logo|text|paragraph|table|column|tab|link|line|menu|colou?r|font))\b|^(?:what|who|which|where)(?:'s|'re| is| are| was| were| does) (?:that|this|those|these|it|he|she)(?: (?!mean)\w+)?$/i;
const SHORT = 60;

const DOES = /^(?:write|writ|make|mak|find|put|save|sav|open|send|read|call|look|get|check|sort|compare|compar)$/; // a verb in common says nothing
const RECENT_MS = 100e3; // so long a short question is about the last answer
const LATELY_MS = 30 * 60e3; // and so long an answer can be asked for again
const PLACED = /^(?:of|in|for|at|on|to|with|from)\b/i;

/** Which of them they mean: those whose question or answer holds all the words that count. */
function about(said, threads) {
  const wanted = [...new Set(telling(said))];
  if (!wanted.length) return null;
  const has = (t) => new Set(telling(`${t.ask || t.title} ${t.text || ''}`));
  return threads.find((t) => { const all = has(t); return wanted.every((w) => all.has(w)); }) || null;
}

/** "The second one", in the order in which they were asked: of the last breath when there were several in it. */
function nth(word, digit, threads) {
  const last = threads[0], group = last?.group ? threads.filter((t) => t.group === last.group) : [];
  const list = (group.length > 1 ? group : threads.slice(0, 6)).toReversed(), n = word ? NTH.indexOf(word.toLowerCase()) : /\d/.test(digit) ? Number(digit) - 1 : NUMBER.indexOf(String(digit).toLowerCase());
  if (/^last$/i.test(word || '')) return list.at(-1) || null;
  if (/^other$/i.test(word || '')) return list.length === 2 ? list[0] : null;
  return list[n] || null;
}

/**
 * What a sentence has to do with the questions before it.
 * @param threads the questions, newest first: { id, ask, title, text, state, ended, group, said }
 * @param job the words of the job in hand  @param fresh nothing but questions has been said since the last of them
 * @returns null when it has nothing to do with them, or
 *   { kind: 'all' } the answers that he has not read out, { kind: 'asked' } what they have asked, { kind: 'drop', thread },
 *   { kind: 'again', thread } an answer that is there, { kind: 'follow', thread } one more question about it
 */
function follows(text, threads, { job = '', fresh = true, now = Date.now() } = {}) {
  const { t, asks } = bare(text), late = threads.filter((x) => now - (x.ended || now) < LATELY_MS), [last] = late;
  if (!last || !t || t.length > 140) return null;
  const words = new Set(telling(job).filter((w) => !DOES.test(w))), shares = (s) => telling(s).some((w) => words.has(w));
  let m;
  if (RE.asked.test(t)) return { kind: 'asked' };
  if ((m = RE.drop.exec(t))) return { kind: 'drop', thread: (m[1] && about(m[1], late)) || last };
  if (RE.all.test(t)) return fresh || late.some((x) => !x.said) || /answer/i.test(t) ? { kind: 'all' } : null;
  if (RE.answer.test(t)) return { kind: 'again', thread: last };
  if ((m = RE.nth.exec(t) || (/\w/.test(t) && RE.onNth.exec(t)))) {
    const [, a, b, c] = m, on = RE.nth.test(t), hit = on ? nth(a, b, late) : nth(b, c, late);
    if (hit) return { kind: 'follow', thread: hit, plain: true };
  }
  if ((m = RE.sayNth.exec(t))) {
    const hit = late.length > 1 && nth(m[1], m[2], late);
    if (hit) return { kind: 'again', thread: hit };
  }
  if ((m = RE.again.exec(t))) {
    const hit = about(m[1], late);
    if (hit) return { kind: 'again', thread: hit };
  }
  if ((m = RE.still.exec(t))) {
    const hit = about(m[1], late.filter((x) => !x.ended));
    if (hit) return { kind: 'again', thread: hit };
  }
  // "What was the capital of Peru again?": the same question.
  if (/\bagain$/i.test(t) && /^(?:what|who|when|where|which|how)\b/i.test(t)) {
    const hit = about(t.replace(/\bagain$/i, ''), late);
    if (hit) return { kind: 'again', thread: hit };
  }
  if (!fresh || now - (last.ended || now) > RECENT_MS) return null;
  if (RE.why.test(t)) return { kind: 'follow', thread: last, plain: true };
  if (shares(t) || t.length > SHORT) return null;
  // "And in Celsius?", "and of Chile?", "what about Chile?". "What about the March one?" may be about the job.
  if (asks && (m = RE.piece.exec(straight(text).replace(/[?.!\s]+$/, '')) || (RE.in.test(t) && [t, t]))) {
    const rest = m[1].trim();
    if (PLACED.test(rest) || /^(?:the )?(?:first|second|third|next|last|biggest|smallest|tallest|oldest|same)\b(?! one)/i.test(rest) || /^(?:times|plus|minus|divided)\b/i.test(rest) || (/^[A-Z\d]/.test(rest) && !OF_WORK.test(rest)) || /^(?:tomorrow|today|tonight|yesterday|next|this)\b/i.test(rest)) return { kind: 'follow', thread: last };
    if (OPENS.test(rest) && !OF_WORK.test(rest) && LEANS.test(rest)) return { kind: 'follow', thread: last };
  }
  if ((asks || OPENS.test(t)) && OPENS.test(t) && LEANS.test(t) && !OF_WORK.test(t) && !POINTS.test(t)) return { kind: 'follow', thread: last };
  return null;
}

/** What it is about, in a few words, to say before an answer that comes later than another: "Peru", "the tallest building in the world". */
function topic(question) {
  const t = straight(question).replace(/[?.!\s]+$/, ''), name = [...t.matchAll(/(?<=\s)(?:the )?[A-Z][\w'-]*(?: (?:of (?:the )?)?[A-Z][\w'-]*)*/g)].map((m) => m[0]).filter((n) => !/^(?:I|I'm|I've|Bob|I'll)$/.test(n)).at(-1);
  if (name) return name;
  const m = /^(?:what|who|where|when)(?:'s| is| are| was| were) (.{4,60})$/i.exec(bare(t).t);
  return m && count(m[1]) <= 7 && !/^(?:it|that|this|he|she|they)\b/i.test(m[1]) ? m[1] : '';
}

module.exports = { apart, mixed, follows, topic, OPENS, asksOne };
