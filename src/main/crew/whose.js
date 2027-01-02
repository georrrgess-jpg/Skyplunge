'use strict';
// Which of their jobs a sentence is about that is neither one of the plain commands of ./about.js nor about a thing that a
// program makes (./aware.js): "no pictures on the slides", "I don't need the poster any more", "is the essay nearly there?",
// "only bikes near Ottawa, please", "the sale starts at nine on Saturday". And what is taken back with a word in front:
// "actually, drop the poem", "wait, no, stop the bike search", "on second thought make it rhyme".
//
// It answers only when the words name one job and say what is to become of it. What could as well be a new wish, or is about
// several, is left alone or given back as unclear, so that he asks, or lets the small model tell (see ask below).
const { Opened } = require('../opening');
const { headOf } = require('./made');
const { swaps } = require('./order');
const { VERB } = require('../sense/verbs');
const { clauses } = require('./clauses');

// "No pictures on the slides" and "just green" are what they want; "no, skip it" and "no skip it" begin with a no.
const LEAD = /^(?:(?:oh|ah|hm+|uh|um|er|wait|(?:no|just|maybe)(?=\s*[,.;:!…–—-]|\s+(?:stop|cancel|drop|skip|forget|make|keep|use|pause|hold|leave|write|put|change|wait|please|actually|the|my)\b)|nope|nah|sorry|stop|okay|ok|well|so|and|but|hey|bob|please|actually|hold on|hang on|one (?:sec|second|moment)|on second thoughts?|come to think of it|scratch that|never ?mind that|by the way|also|can you|could you|would you|i mean|i meant|you know what|let's|i think)(?:\s*[,.;:!…–—-]+\s*|\s+))+/i;
const TAIL = /,? (?:please|bob|thanks|thank you|for me|right now|(?<!\bfor )now|after all|too|as well|though|instead)$/i;
/** What they mean, without what is said while thinking. "Stop the poem" keeps its verb: only what has something else behind it goes. */
function bare(text) {
  let t = String(text).trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(TAIL, '');
  const m = LEAD.exec(t);
  if (m) {
    const lead = /(?:^|[\s,])(?:stop|scratch that)\s+$/i.test(m[0]) ? m[0].replace(/(?:stop|scratch that)\s+$/i, '') : m[0], rest = t.slice(lead.length);
    if (rest.split(/\s+/).length > 1) t = rest;
  }
  return t.replace(TAIL, '');
}
/** Whether something is taken back or put right, and not begun: then nothing new is meant. */
const TURNS = /^(?:\W*(?:oh|ah|okay|ok|hey|bob|well|so)[\s,.]+)*(?:no|nope|wait|sorry|actually|hold on|hang on|on second thoughts?|scratch that|i mean|i meant|come to think of it)\b/i, turns = (text) => TURNS.test(String(text).trim());

const single = (w) => w.toLowerCase().replace(/'s$/, '').replace(/ies$/, 'y').replace(/(?<=s|x|sh|ch)es$|(?<!s|u|i)s$/, '');
const DULL = new Set(['the', 'my', 'our', 'your', 'that', 'this', 'its', 'an', 'and', 'for', 'about', 'with', 'from', 'into', 'some', 'any', 'job', 'task', 'work', 'rest', 'thing', 'one', 'search', 'research', 'lookup', 'hunt', 'of', 'in', 'on', 'to', 'make', 'write', 'find', 'look', 'up', 'out', 'get', 'me', 'us', 'new', 'good', 'best', 'cheap', 'short', 'it', 'is', 'part']);
const words = (s) => (String(s).toLowerCase().replace(/[‘’]/g, "'").match(/[\p{L}\d][\p{L}\d'-]*/gu) || []).map(single).filter((w) => w.length > 1 && !DULL.has(w));
/** "Helmet" of "Find a bike helmet under 40", "slides" of "Make slides from the essay". */
const headWord = (j) => words(headOf(String(j.text).split('\n')[0]).split(/\b(?:under|below|near|over|between|by|at|like|using|who|when|where)\b/i)[0]).at(-1) || '';
/** Those that a name means, best first; one only when nothing else fits as well. */
function by(name, live) {
  const said = words(name);
  if (!said.length) return [];
  const rated = live.map((j) => {
    const head = headWord(j), first = words(String(j.text).split('\n')[0]), title = words(j.title), all = new Set([...first, ...title, ...(j.also || []).map(single)]);
    if (!said.every((w) => all.has(w))) return { j, s: 0 };
    return { j, s: 1 + (said.includes(head) ? 2 : 0) + (said.length > 1 ? 0.5 : 0) };
  }).filter((r) => r.s).sort((a, b) => b.s - a.s);
  // The last word settles which sort of thing is meant, not which of two of that sort: “the climate slides” may be either.
  // A search has no sort: “the bike” is the used bike, and not the bike helmet.
  const heads = (j) => new Set(words(headOf(String(j.text).split('\n')[0])));
  return rated.filter((r) => r.s === rated[0].s || (r.j.kind === rated[0].j.kind && /^craft/.test(r.j.kind || '') && said.every((w) => heads(r.j).has(w)))).map((r) => r.j);
}

const THE = "((?:the|my|that|this|your|our) [\\w' -]{2,50}?)", ANY = "((?:(?:the|my|that|this|your|our|an?|any) )?[\\w' -]{2,50}?)", IT = '(it|that|this|them)';
const re = (s) => new Opened(`^${s}$`, 'i');
const NAME = `(?:${THE}|${IT})`;
const DROP = [`(?:i|we) (?:(?:do not|don't|no longer|won't) (?:really )?(?:need|want)|can do without) ${NAME}(?: any ?more| any longer| at all| now)?`, `(?:stop|cancel|drop|skip|forget|forget about|scrap|abort|kill|leave out|leave|lose|ditch|never ?mind(?: about)?|don't (?:do|make|write|bother with|worry about)|do not (?:do|make|write|bother with)|no need for|enough with) ${NAME}(?: for (?:me|now|today)| any ?more| altogether| entirely)?`, `(?:(?:stop|quit) (?:looking|searching|hunting)|(?:don't|do not) (?:look|search|hunt)) for ${ANY}(?: for (?:me|now|today)| any ?more)?`, `${THE} (?:is not|isn't|is no longer|are not|aren't) (?:needed|necessary)(?: any ?more)?`, `we can (?:drop|skip|leave out|forget) ${NAME}`, `there(?:'s| is) no need for ${NAME}(?: any ?more)?`].map(re);
const NEXT_ORDER = /(?:,|;| and| then) (?:(?:and|then|also|please) )*(?:add|put|set|open|close|remind|tell|play|turn|start|make|write|find|look up|show|read|send|print|create|check|drop|cancel|finish|do|go on|keep) (?:the|my|our|a|an|me|\d+|on|with|up|down|off|it|[\w'-]+ (?:and|to|on|off|up|down)\b)/i;
const WAITS = [`(?:hold off(?: on| with)?|hold|pause|wait with|stop working on|take a break (?:from|with)|put off|leave|suspend|freeze) ${NAME}(?: (?:until|till|for (?:a|the|now|later|today|\\w+ min)|for later|while|on hold|as (?:it is|is))\\b.*)?`, `put ${NAME} on hold(?: .*)?`, `don't (?:start|begin|go on with) ${NAME} yet(?: .*)?`].map(re);
const GOES = [`(?:resume|unpause|continue(?: with)?|go on with|carry on with|pick up|get back to|go back to) ${NAME}(?: again| now)?`].map(re);
const SOON = [`(?:do|finish|make|start(?: with)?|begin with) ${NAME} (?:first|before (?:the|all|any).*|next)`, `(?:i|we) need ${NAME} (?:first|most urgently|the soonest)`].map(re);
const HOW = [`(?:is|are|isn't|aren't) ${ANY} (?:nearly|almost|about|close to|getting|any|anywhere|all|still)? ?(?:there|done|ready|finished|closer|coming|going|running|being (?:made|written|done))(?: yet| soon| now| by now)?`, `how (?:much )?(?:long|time|far)(?:er)?(?: (?:along|to go))? (?:for|on|with|is|are|until|till|before) ${ANY}(?: (?:still|to go|is|are|done|ready|finished|there|left|along|yet|now|takes?|take|need|needs|coming))*`,
  `(?:when|how soon) (?:will|can|is|are|do) (?:i |we |you )?(?:have |see |get |expect |be done with |finish |hear )?${ANY}(?: (?:be |get )?(?:done|ready|finished|there|coming|come))?`, `(?:did|does|has|have|do) (?:the |my )?${ANY} (?:turn(?:ed)? up|find|found|bring|brought|come up with|came up with|show|get|got) (?:anything|something|any .*|much)(?: yet| so far| new)?`,
  `(?:any (?:luck|news|results?|progress|updates?|word)|anything|something) (?:with|on|from|about|for) ${ANY}(?: yet| so far)?`, `(?:have|did) you (?:start(?:ed)?|begun?|began|finish(?:ed)?|found|find|got|get|made|make|written|write) (?:with |on )?${ANY}(?: yet| already| so far)?`, `what(?:'s| is) (?:going on with|happening (?:with|to)|up with|the (?:state|status|progress) (?:of|on|with)|taking) ${ANY}(?: so long)?`, `where are (?:you|we) (?:with|on|at with) ${ANY}`, `(?:how(?:'s| is| are|'re)) ${ANY}(?: (?:doing|going|coming(?: along)?|getting on|looking|turning out))(?: so far)?`, `how about ${THE}`].map(re);

/** Words with which a change begins, and that nobody uses for a new wish when what is changed stands behind them. */
const DOES = "(?:make|keep|limit|cut|get|have|let|give|mention|include|add|put|say|write|use|take|leave out|take out|remove|change|turn|set|quote|cite|name|call|explain|describe|focus|start|begin|end|finish|shorten|extend|expand|raise|lower|increase|decrease|avoid|don't|do not|talk about|base|sign|address|narrow|widen|translate|tell|show|highlight|round|aim)";
const AT_END = re(`${DOES}\\b .{2,120}? (?:in|into|to|on|for|from|at the (?:end|top|start|beginning|bottom) of|of|as part of) ${THE}`), FIRST = re(`(?:make|keep|limit|cut|get|let|give|have|change|turn|set|shorten|extend|expand|base|narrow|widen|translate|raise|lower|write|start|begin|end|finish|sign|address|aim|call|name|focus) ${THE} (?!(?:and|or|of|which|who)\\b)(?:.{2,100})`);
const SHOULD = re(`${THE} (?:should|must|has to|have to|needs?(?: to)?|can(?:'t| ?not)?|cannot|may|shouldn't|must not|mustn't|ought to|only|starts?|begins?|ends?|opens?|closes?|costs?|takes place|is|are|will(?: not)?|won't|was|were|goes|happens) .{2,120}`);
const LIMIT = re(`(?:only|just|no|without|not more than|no more than|at most|at least|not|nothing|with|more|less|fewer|mostly|preferably|ideally) .{2,100}`), INSTEAD = /\b(?:instead of|rather than|and not) (?:(?:an?|the|my) )?([\w' -]{3,40})$/i;
/** "Write it for a fifth grader", "make it rhyme": only for the one job that such a word fits. */
const IT_CHANGE = re(`(?:make|write|keep|give|do|let|have|get|change|turn|put|translate|shorten|limit|cut) (?:it|that|this) (?!(?:in|into|on|onto|to) (?:the|my|a|an)\\b|(?:up|down|on|off)\\b)(.{2,100})`), OF_TEXT = /\b(?:rhymes?|words?|sentences?|paragraphs?|pages?|grader?s?|kids|children|beginners|adults|english|spanish|french|german|formal|casual|funny|funnier|serious|simple|simpler|shorter|longer|scarier|sadder|happier|friendlier|quotes?|chapters?|title|headings?|bullet points?|first person|third person|past tense|present tense|tone|style of)\b/i;
/** How words read. "Put this in British English" can only be said of a job in which something is written. */
const OF_READING = /\b(?:(?:british|american|canadian|australian|irish|scottish|indian|plain|simple|simpler|standard) english|(?:brazilian|european) portuguese|(?:mexican|latin american|european) spanish|(?:swiss|austrian) german|canadian french|(?:us|uk|american|british) spelling|grade \d{1,2}|\w+ grade(?:rs?)?|(?:better|shorter|longer|other) (?:words|wording|sentences)|active voice)\b/i;
const WRITTEN = /\b(?:writ\w*|wrote|letter|e-?mail|mail|message|essay|text|article|report|summar\w*|story|poem|speech|script|notes?|blog|post|document|cv|resume|cover letter|translat\w*|rewrite|paragraphs?|caption|description|word)\b/i;
const writes = (j) => /^(?:think|craft:)/.test(j.kind || '') || WRITTEN.test(`${j.title || ''} ${j.text || ''}`);
/** These begin a wish of their own, whatever is named in it. */
const ANEW = /\b(?:another|a (?:second|third|new|different|separate)|one more|also find|two more|email|e-mail|mail|text|send|print|post|upload|remind|copy|save|share|open|buy|order|book|call|when .* (?:is|are) (?:done|ready|finished))\b/i;
const ELSEWHERE = /\b(?:volume|brightness|window|tab|browser|timer|alarm|widget|screen|calendar|reminder|clipboard|desktop|folder|downloads|playlist|to-?do|shopping list|bluetooth|wi-?fi)\b/i;
const CALLED = /^(?:make|write|create|draw|design|build|do|produce|find)(?: me| us)? (?:a second|a third|another|one more|a new|a different) ([\w' -]{2,40}?)(?: (?:for|about|of|with|on|in|that|which|from) .+)?$/i;

/** "Forget the logo and make a poster instead": a second wish, which is nobody's name. */
const GOES_ON = new RegExp(` (?:and|but|then) (?:then |also |please |instead )*${VERB} (?:an?|the|my|it|me|some|\\w+ an?)\\b`, 'i');

/**
 * Somebody who looks for the word: "that invitation ... it should say ... oh what's it called ... the Swan". The pauses and the
 * looking say nothing, and "it" is what stands right before it. All the rest stays, for whoever makes the thing.
 */
const unhurried = (text) => (!/(?:\.{2,}|…)\s/.test(text) ? text : text.replace(/\s*(?:\.{2,}|…)\s*/g, ' ')
  .replace(/(?:^|\s)(?:(?:oh|um+|uh+|er+m?|ah)[,\s]+)*(?:what(?:'s|’s| is) (?:it|that|the (?:word|name)) (?:called|again)(?: again)?|what(?:'s|’s| is) the (?:word|name)|what do (?:you|they|we) call (?:it|that)|how do (?:you|i) say(?: it| that)?|you know)[,.?]?(?=\s)/gi, ' ').replace(/(?<=^|\s)(?:um+|uh+|er+m?|hm+)[,.]?\s/gi, '')
  .replace(/^((?:bob[,\s]+)?(?:the|that|this|my) [\p{L}' -]{3,40}?),? it (?=(?:should|must|has to|needs|ought|says?)\b)/iu, '$1 ').replace(/\s+/g, ' ').trim());

const BETWEEN = /(\s*[,;.]\s+(?:(?:and|but|also|then)\s+)*|\s+(?:and|but)\s+(?:also\s+)?)(?=(?:(?:please |you can )?(?:forget|drop|skip|cancel|stop|pause|scrap|hold|abandon|make|give|put|keep|leave|use) )?(?:the|my|our|that|this) )/i, ASIDE = /,? by the way\b|^by the way,? /gi;
/** "Skip the kettle that costs more than fifty": one of what is looked for goes, and not the search. */
const ONE_OF = /^(?:(?:please|just) )*(?:skip|leave out|drop|forget|ignore|no|not) (?:the|any|all|every)(?: of the)? ([\w-]+) (?:that|which|who|with|under|over|above|below|from|by) \S/i, ACTS = ['change', 'drop', 'pause', 'resume', 'first', 'more'];
/** "The concert is on the 14th, and the report only needs one page", "the slides should be green, and forget the ants": half of it is none of the slides' business. @returns what is to be done, each with its own job, or null */
function apiece(text, known) {
  const said = clauses(unhurried(String(text)).replace(ASIDE, ''), BETWEEN).filter((_, i) => i % 2 === 0);
  if (said.length < 2) return null;
  const list = said.map((p) => {
    const one = ONE_OF.exec(p), some = one ? by(one[1], known.live || []) : [];
    return some.length === 1 ? { act: 'change', items: some, text: p } : one ? null : whose(p, known);
  });
  if (!list.some((x) => x?.act === 'change' || x?.act === 'more') || said.some((p) => /\bcan wait\b/i.test(p))) return null; // plain orders in a row have ./remarks.js, which knows more of them
  if (!list.every((x) => ACTS.includes(x?.act) && x.items.length === 1) || new Set(list.map((x) => x.items[0])).size < 2) return null;
  const each = [];
  for (const x of list) { const same = each.find((e) => e.items[0] === x.items[0]); if (same && (same.act !== 'change' || x.act !== 'change')) return null; if (same) same.text += `, and ${x.text}`; else each.push(x); }
  return { act: 'several', list: each };
}

/**
 * @param live [{ kind, text, title, also: words that also mean it, … }] what is under way or waits  @param lately the same of what was over a moment ago
 * @param focus the one they spoke of last  @param busy the job at the mouse, as { text }, or null
 * @returns { act: 'drop' | 'pause' | 'resume' | 'first' | 'how' | 'change' | 'over' | 'more', items: [one], text }, { act: 'again', like, text } for one more of a kind,
 *   { act: 'unclear', items, text } when it is about these and nobody can tell what or which, or null
 */
function whose(text, { live = [], lately = [], focus = null, busy = null } = {}) {
  if (!live.length && !lately.length) return null;
  text = unhurried(String(text));
  const t = bare(text);
  if (t.length < 5 || t.length > 260 || /["“]/.test(t)) return null;
  const turned = turns(text), theirs = (name) => !!busy && by(name, [busy]).length > 0;
  const first = (list, m) => list.find((x, i) => i && x) || '';
  const pick = (act, r, more = {}) => {
    const m = r.exec(t), name = m && first([...m]);
    if (!name || GOES_ON.test(name)) return undefined;
    // "Stop the music" is about what plays, whatever is being made.
    if (['drop', 'pause', 'resume'].includes(act) && /^(?:the|my|that|this) (?:music|songs?|tracks?|videos?|films?|movies?|sounds?|audio|playlist|recording|recorder|timer|alarm)$/i.test(name)) return undefined;
    if (/^(?:it|that|this|them)$/i.test(name)) return focus && live.includes(focus) && !busy ? { act, items: [focus], text: t, ...more } : undefined;
    const some = by(name, live);
    if (some.length === 1 && !theirs(name)) return { act, items: some, text: t, ...more };
    if (some.length > 1) return { act: 'unclear', items: some, text: t };
    const over = act === 'drop' || act === 'how' ? by(name, lately) : [];
    return over.length === 1 && !busy ? { act: act === 'how' ? 'how' : 'over', items: over, text: t } : undefined;
  };
  // "Hold off on the slides" begins like nothing else; "leave the slides for later" is no dropping.
  for (const [act, list] of [['pause', WAITS.slice(1)], ['drop', DROP], ['pause', WAITS], ['resume', GOES], ['first', SOON], ['how', HOW]]) for (const r of list) {
    if (act === 'drop' && /\b(?:until|till|for (?:later|now|a (?:moment|minute|while)))\b/i.test(t)) continue;
    const found = pick(act, r);
    // "Is it ready?" and "how long does pasta take?" name nothing of these and are left to others.
    // "Put the flyer on hold and add soap to my list": one reader of one order would lose the second. ./remarks.js knows both.
    if (found && act === 'pause' && NEXT_ORDER.test(t)) return null;
    if (found) return found;
  }
  if (/\?\s*$/.test(String(text).trim()) || /^(?:what|who|where|when|why|how|which|is|are|does|do (?:i|we|you|they|the)|did|can|could|should|was|were|will)\b/i.test(t)) return null;
  const more = CALLED.exec(t), like = more && by(more[1], live.filter((j) => /^craft:/.test(j.kind)));
  if (like?.length === 1) return { act: 'again', like: like[0], text: t };
  const into = INSTEAD.exec(t), was = into && by(into[1], live);
  if (was?.length === 1 && !theirs(into[1])) return { act: 'change', items: was, text: t };
  // "Add eggs to my list": the one that they keep here, unless a list is being made for them.
  if (ANEW.test(t) || ELSEWHERE.test(t) || (/ (?:to|on|onto|off|from|in) my list$/i.test(t) && !live.some((j) => headWord(j) === 'list'))) return null;
  const change = (some) => (some.length === 1 ? { act: 'change', items: some, text: t } : some.length ? { act: 'unclear', items: some, text: t } : null);
  for (const r of [SHOULD, FIRST, AT_END]) {
    const m = r.exec(t);
    if (!m || theirs(m[1])) continue;
    const some = by(m[1], live);
    // "The sale starts at nine": no job is called that, but only one is about it.
    if (some.length) return r === SHOULD && / (?:is|are|was|were) (?:great|nice|good|perfect|fine|cool|amazing|lovely|broken|slow|boring)\b/i.test(t) ? null : change(some);
    const done = by(m[1], lately);
    if (done.length === 1 && !busy && r !== AT_END) return { act: 'more', items: done, text: t };
  }
  const inside = LIMIT.test(t) && words(t).length > 1 ? live.filter((j) => words(t).includes(headWord(j))) : [];
  if (inside.length === 1 && !theirs(headWord(inside[0]))) return change(inside);
  const it = IT_CHANGE.exec(t);
  if (it && !busy) {
    const texts = live.filter((j) => j.kind === 'think');
    if (OF_TEXT.test(it[1]) && texts.length === 1) return change(texts);
    if (OF_READING.test(it[1]) && !live.some(writes)) return null; // what is in front or selected is meant, and not the search behind it
    if (live.length === 1) return change(live);
    // "Make it bigger" may be any of them, and no model knows better: whoever asks which one asks at once.
    return words(it[1]).filter((w) => !/^(?:size|color|colour|text|bit|little|more|less|\w+er)$/.test(w)).length > 1 || /\d/.test(it[1]) ? { act: 'unclear', items: live, text: t } : null;
  }
  // "Use drawings instead of photos from now on": of the only thing that is being made.
  if (swaps(t) && !busy && live.length === 1 && /^(?:think|craft:)/.test(live[0].kind)) return change(live);
  // Something is put right, and it is about none of them by name.
  return turned && live.length && LIMIT.test(t) ? { act: 'unclear', items: live, text: t } : null;
}

module.exports = { unhurried, apiece, whose, bare, turns, by, headWord, content: words };
