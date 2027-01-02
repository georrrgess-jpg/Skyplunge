'use strict';
// What is said about things that are being made, or were made a moment ago, while others go on: "make the fox bigger", "use the
// second version", "stop the beat but go on with the essay", "what are you doing in Blender?", "how much has it cost so far?".
// It only finds out what is meant, and by whom; ../parts/crew.js does it. When several would do, it says which, so that he asks
// instead of guessing. What names nothing of these is left to everybody else.
const { remembered } = require('../later');
const { Opened } = require('../opening');
const { unpraised, fitting, isCraft, JOIN, WHEN } = require('./made');
const { clauses } = require('./clauses');
const { begins } = require('./wishes');
const { deed } = require('./on-paper');

const HI = '(?:(?:ok(?:ay)?|hey|and|so|now|oh|alright|bob|please|wait|actually|then|can you|could you|would you|just|also|hmm)[, ]+)*';
const tidy = remembered((t) => String(t).trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/(?<!\b(?:say|says|saying|read|reads|write|with|a|an|big|add|the words?)),? (?:please|bob|thanks|thank you|for me|right now|now|yet|by now)$/i, '').replace(new RegExp(`^${HI}`, 'i'), ''));
/** "No wait, keep the beat", said after it was dropped. @returns its name, "it", or '' */
const KEEP = /^(?:(?:no|stop|sorry|hold on|never ?mind|on second thought)[, ]+)*(?:(?:wait|actually|sorry|hold on)[, ]+)*(?:(?:please )?(?:keep|bring back|go on with|continue with|do make|make|don't (?:drop|stop|cancel|forget)|i (?:do |still )?want)) ((?:the|my|that) [\w' -]{2,40}?|it|that)(?: after all| anyway| back| again)*$/i;
/** "Go on", "continue with them": said to nothing but what was paused or stopped. */
const GOES_ON = /^(?:continue|go on|carry on|resume|unpause|keep going|proceed|go ahead)(?: (?:now|again|working|then))*(?: with (?:them|it|that|everything|all(?: of (?:it|them))?|(?:the|my|your) (?:jobs?|work|rest)))?(?: again)?$/i, goesOn = (text) => GOES_ON.test(tidy(text).replace(/^(?:yes|yeah|you can)[, ]+/i, ''));
const WHAT_OF = /^(?:(?:so|and|hey|bob|ok(?:ay)?|wait)[, ]+)*(?:what (?:happened|became|is|'s) (?:to|of|with|up with) (?:my|the|your|all the) (?:jobs?|work|things)|where (?:are|is|did) (?:my|the|all the) (?:jobs?|work|things)(?: go)?|what did you (?:stop|drop|cancel))\W*$/i;
/** "Undo that", "I liked it better before": right after a change of something that he made. */
const UNDOES = /^(?:(?:no|oh|hm+|well|ok(?:ay)?|actually|sorry|bob|wait)[, ]+)*(?:(?:undo|revert|reverse|take back) (?:it|that|this|(?:that|the|your) (?:last |latest )?(?:change|edit|step|one|thing))|(?:change|turn|put|make) (?:it|that) (?:back|(?:back )?(?:to )?(?:how|the way|what|like) it was(?: before)?)|i (?:liked|preferred) (?:it|that|the (?:old|last|first) (?:one|version)) (?:better|more)(?: before)?|(?:it|that) (?:was|looked|sounded) (?:better|nicer) before)\W*$/i, takesBack = (text) => UNDOES.test(tidy(text));
const kept = (text) => KEEP.exec(tidy(text))?.[1] || '';
const re = (s) => new Opened(`^${s}$`, 'i');
const THE = "((?:the|my|that|this|your|our) [^,]{2,50}?|it|that|this|(?:the )?(?:one|thing|job|stuff|work) (?:in|with|on) [^,]{2,30}?)";

const DOING_IN = [`what(?:'s| is| are|'re) (?:you |it )?(?:doing|working on|making|building|up to|going on|happening)(?: there)? (?:in|with|on) (.{2,30})`, `(?:how(?:'s| is| are|'re)) (?:it|that|things|everything|you|the work) (?:going|coming along|doing|getting on)(?: over there)? (?:in|with) (.{2,30})`].map(re);
const HOW = [`(?:how(?:'s| is| are|'re)) ${THE} (?:doing|going|coming(?: along)?|getting on|looking|turning out)(?: so far)?`, `(?:is|are) ${THE} (?:done|finished|ready|there)`, `what about ${THE}`, `how far (?:is|are|along is) ${THE}`,
  `how(?:'s| is| are|'re) (?:it|that|things|everything|you) (?:going|coming along|coming on|doing|getting on)(?: so far)? (?:with|on) ${THE}`, `how far (?:are you|have you got(?:ten)?|did you get) with ${THE}`,
  `how (?:much )?long(?:er)? (?:will|does|is|do) ${THE} (?:take|need|be)(?: still)?`, `when (?:will|is) ${THE} (?:be )?(?:done|finished|ready|there)`].map(re);
/** "How long will it take?", "are they done yet?": with something being made, that is about it. */
const ALL_OF_IT = '(?:it|that|this|they|these|those|both|everything|all(?: of (?:it|them|that))?|it all|the jobs?|my jobs?)', WHOLE = [`(?:is|are) ${ALL_OF_IT} (?:all )?(?:done|finished|ready)`, `how far (?:is|are) ${ALL_OF_IT}`, `how far (?:are you|have you got(?:ten)?|did you get)(?: with ${ALL_OF_IT})?`, `how (?:much )?long(?:er)?(?: (?:will|does|is|do) ${ALL_OF_IT} (?:still )?(?:take|need|be))?(?: still)?`, `when (?:will|is|are) ${ALL_OF_IT} (?:all )?(?:be )?(?:done|finished|ready|there)`].map(re);
const DONE_YET = [1, 3, 5, 7].map((n) => HOW[n]), WHERE = [`where(?:'s| is| are)? (?:did you (?:put|save|leave)|do i find|can i find|have you (?:put|saved)|is|are|) ?${THE}(?: now| saved)?`, `(?:in )?(?:which|what) folder (?:is|are|did you (?:put|save)) ${THE}(?: in)?`].map(re);
/** "Make both darker", "stop them both". */
const BOTH = /\b(?:both(?: of (?:them|these|those))?|them(?: both| all)?|all (?:of (?:them|these|those)|two|three|four)|the two(?: of them)?|these two|those two)\b/i;
const COST = re(`(?:how much|what) (?:has|have|did|does|do|is|will|'s) (?:(it|that|this|they|those|these|all(?: of)?(?: it| that| this)?|everything|the jobs?|this wish)|(the .{2,40}?|my .{2,40}?)) (?:cost|costing|come to|cost me)(?: me| you| us)?(?: so far| until now| up to now| in total| altogether)*`);
/** "What have you made today?" */
const LIST = re(`(?:(?:what|which things)(?: all)?(?: have|'ve| did)? you|(?:show me|tell me|list) (?:all |everything |what )?(?:that )?(?:you(?:'ve| have)?|the things you(?:'ve| have)?)) (?:made|make|created?|built|build|finish(?:ed)?)(?: for me)?(?: (today|yesterday|this week|so far|lately|recently|up to now))?(?: for me)?`);
const STOP = { stop: 'drop', cancel: 'drop', drop: 'drop', forget: 'drop', 'forget about': 'drop', abort: 'drop', scrap: 'drop', skip: 'drop', 'leave out': 'drop', "don't make": 'drop', "don't do": 'drop', pause: 'pause', hold: 'pause', resume: 'resume', unpause: 'resume', continue: 'resume', 'go on with': 'resume', 'carry on with': 'resume', 'keep going with': 'resume', 'keep working on': 'resume', finish: 'resume', keep: 'resume' };
const VERB = `(${Object.keys(STOP).sort((a, b) => b.length - a.length).join('|')})`;
/** "Keep the slides to six" is about how they are to be, and no "go on with them". */
const KEEPS_TO = /^(?:keep|hold) .{3,40}? (?:to|under|at|below|short|simple|small|clean|light|dark|as|in|on|within) \S/i;
const REST = /\b(?:the rest|the others?|everything else|all else|the remaining)\b/i;
const ONE = re(`${VERB} ${THE}(?: for now| for a (?:moment|minute|while)| again)?`);
const TWO = new RegExp(`^(.{6,60}?),? (?:but|and) (.{6,70})$`, 'i');
const SOONER = [`(?:do|make|start|finish|work on|begin with) ${THE} (?:first|before the (?:others?|rest)|next)`, `${THE} (?:first|comes first|has priority|is (?:more|most) (?:important|urgent))`, `(?:prioriti[sz]e|hurry(?: up)? with) ${THE}`].map(re);
const BEFORE = re(`(?:do|make|start|finish|work on|begin with) ${THE} before ${THE}`);
/** "Stop everything except the essay". */
const BUT = re(`${VERB} (?:everything|all(?: of (?:it|them|that))?|the (?:others?|rest)|every(?:thing)? (?:job|else)|anything)(?:,? (?:but|except(?: for)?|apart from|besides|other than)) (?:for )?${THE}`);
const OPEN = re(`(?:open|show me|show|let me see|let me hear|play me|play) ${THE}(?: again| please)?`);
const LATER = re(`${THE} (?:can wait|has time|is not (?:so )?urgent|isn't (?:so )?urgent)`);
const NTH = { first: 1, one: 1, second: 2, two: 2, third: 3, three: 3, fourth: 4, four: 4, fifth: 5, five: 5, last: 'last', latest: 'last', newest: 'last', previous: 'before', earlier: 'before', old: 'before', 'one before': 'before' };
const OF = `(?: (?:of|for|from) ${THE})?`, BACK = '(?:use|take|keep|bring back|go back to|go with|return to|get me|give me|show me|restore|i (?:like|liked|prefer|want|preferred))';
const VERSION = [re(`${BACK} (?:the )?(first|second|third|fourth|fifth|last|latest|newest|previous|earlier|old|one before)(?: (?:version|one|draft|try))${OF}(?: (?:again|better|more|instead|back))?`), re(`${BACK} version (one|two|three|four|five|\\d)${OF}(?: (?:again|better|more|instead|back))?`), re(`${BACK} (?:the )?version (before)(?: (?:that|this|it))?${OF}`)];
const CHANGE = /^(?:delete (?=.*\bslide\b)|make|add|give|remove|take (?:away|off|out)|change|turn|put|let|move|rotate|colou?r|paint|swap|replace|shorten|lengthen|speed up|slow down|extend|use (?=an? |more |less |another )|increase|decrease|raise|lower|round|cut|fix|darken|brighten|lighten|soften|sharpen|scale|shrink|enlarge|repeat(?! (?:that|it|this)\b)|leave out|include|set|translate|rewrite|rephrase|reword|simplify|expand|improve|correct|proofread|(?:save|export|convert)(?= .* (?:as|to|into) (?:an? )?(?:\.?(?:pdf|png|jpe?g|svg|psd|mp3|wav|flac|midi?|stl|glb|obj|fbx|step|gif|mp4)|transparent)\b))\b/i;
/** "Put the logo on a mug", "make a letterhead with the logo": the thing goes into another one and stays as it is, which is for ./made.js. "Into the corner" is a change to it. */
const AWAY = /^(?:put|add|insert|place|paste|use|include) (.+?) (?:in|into|on|onto|to|under|behind) (?:an?|my|our|some|another) (?!(?:bit|little)\b)\S/i, ANEW = /^(?:make|create|build|design)(?: me| us)? (?:an?|another|some|two|three) (?!(?:\w+ )?(?:version|variant|variation|copy)\b)(?:[\w-]+ ){1,5}?(?:with|from|of|for|about|under|on|to go with|based on|around) (?:the|my|that|this) /i;
/** "The beat should be slower", "the fox needs a longer tail". */
const SHOULD = /^((?:the|my|that|this) [\w' -]{2,40}?) (?:should|needs?|has to|must|could|ought to) (?:be |have |to be |to have |get |sound |look )?\S/i;
const AS_SAID = /^((?:the|my) (?!same\b)[\w-]+(?: [\w-]+)?) (?:a (?:bit|little) |much |slightly |even )?(?:[a-z]+er|more [a-z]+|less [a-z]+|louder|warmer)$/i;
/** Pieces of a thing that say what it is: "the last slide" is one of the slides, "the drums" are in the beat. */
const PIECES = [
  ['craft:slides', /\b(?:(?:first|second|third|fourth|fifth|sixth|last|next|title|opening|closing|final) slide|slide (?:number )?(?:\d+|one|two|three|four|five|six)|a (?:new )?slide)\b/i],
  ['craft:music', /\b(?:the|my) (?:drums?|chorus|verse|bass ?line|melody|hi-?hats?|kick|snare|tempo)\b/i],
  ['craft:picture', /\b(?:the|my) (?:headline|slogan|tagline)\b/i],
];
/** Pieces that nearly everything has: these are of what was made last, if that was a moment ago. "The time is wrong on my watch" is not. */
const OF_ALL = /^the (?:(?:whole|main|big|small) )?(?:date|time|name|address|title|text|font|letters|background|colou?rs?|layout|spelling) (?:is|are|looks?) (?:(?:way|much|a bit|a little|far|still|really|just) )*(?:too \w+|not (?:\w+ ){1,2}enough|ugly|wrong|weird|off|blurry|crooked|cut off|unreadable)$/i;
/** "The fox is too small", "the beat is boring". */
const COMPLAINT = /^((?:the |my |(?=slide \w+ ))[\w' -]{2,40}?) (?:is|are|looks?|sounds?|seems?) (?:(?:way|much|a bit|a little|far|still|kind of|really|very|just|so) )*(?:too \w+|not (?:[\w]+ ){1,2}enough|boring|ugly|wrong|weird|bad|off|blurry|crooked|cut off|broken|unreadable|missing .+)(?:[,.]? .*)?$/i;
/** What is only done to a text, and what "it" can be to have that done. */
const TEXTUAL = /^(?:translate|rewrite|rephrase|reword|correct|proofread)\b/i, AS_TEXT = /\b(?:shorter|longer|simpler|clearer|funnier|easier|friendlier|formal|casual|serious|personal|better|sentences?|paragraphs?|words|chapters?|conclusion|introduction|summary|quotes?|examples?|sources|in (?:english|spanish|french|german|italian|portuguese|dutch)|for (?:kids|children|beginners))\b/i;
/** "Put the essay into Word" leaves the text as it is. */
const PLACE = /\b(?:in|into|to|on|as) (?:an? |the |my |our )?(?:new )?(?:word|pdf|docx?|google|docs|document|file|folder|e-?mail|mail|notion|onenote|desktop|clipboard|drive|usb\b.*|printer)\b/i;
/** Parts of the text on the screen, of a page or of a window are somebody else's. */
/** "Stop the music" is about what plays, and not about the song that is being made. */
const PLAYS = /^(?:the|my|that|this) (?:music|songs?|tracks?|videos?|films?|movies?|clips?|sounds?|audio|playlist)$/i;
const ELSEWHERE = /\b(?:volume|brightness|window|tab|font size|timer|alarm|widget|bob|yourself|your voice|the screen|playlist)\b|\bturn (?:(?:it|that|this) )?(?:up|down|on|off)\b/i; // "turn it up" is the volume, whatever is being made

/** "Put the box into Tinkercad": it goes there as it is, and is not made anew. */
const HANDED = /^(?:put|take|bring|move|get|use|swap) .{2,60}? (?:in|into|to|on|onto|over to|up in|with) (?:my |the |a new project in )?(?:tinkercad|wokwi|fl studio|ableton(?: live)?|bandlab|reaper|lmms|cubase|logic|garageband|audacity|canva|figma|photoshop|illustrator|premiere(?: pro)?|(?:davinci )?resolve|capcut|blender|unity|unreal|cura|(?:bambu|orca|prusa) ?(?:studio|slicer)?|(?:my |the )?slicer|fusion(?: 360)?|onshape|freecad|(?:the )?arduino ide|overleaf|colab|vs code|anki|quizlet|notion|(?:google )?(?:docs|slides|drive|classroom)|word|powerpoint|excel|onenote|obsidian)(?: (?:project|app|online|for me|now|as it is))*$/i;

/** What could be named by "the red fox" in a sentence, the longest first. */
function phrases(t) {
  const out = [];
  for (const m of t.matchAll(/\b(?:the|my|that|this|our) (?=[\w'-])/gi)) {
    const words = t.slice(m.index).split(/[^\w'-]+/).filter(Boolean).slice(0, 4), end = words.findIndex((w, i) => i && /^(?:in|into|on|onto|to|with|for|from|at|by|as|an?|the|and|but)$/i.test(w));
    for (let n = end > 0 ? end : words.length; n > 1; n--) out.push(words.slice(0, n).join(' '));
  }
  return out;
}

/** "Print it", "print the letter", "send it to the printer": what of his is to be put on paper. */
const PAPER = /^(?:(?:please|now|then|and|ok(?:ay)?|can you|could you|would you|will you|just|go ahead and|great|good|nice|perfect),? )*(?:(?:print|run off)(?: off| out| me)? (it|that|them|(?:the|my|that) [\w' -]{2,50}?)(?: off| out)?|(?:send|put) (it|that|them|(?:the|my|that) [\w' -]{2,50}?) (?:to (?:the|my) printer|on paper))(?: (?:on|to|with) (?:the|my) printer)?(?: for me| please| now)*$/i;
const ITS_PARTS = /\b(?:page|email|mail|window|tab|screen|website|web ?page|article|selection|picture of)\b/i;
/** @returns { act: 'print', items } or null  @param told the thing of which he has just said that it is ready */
function onPaper(t, about) {
  const m = PAPER.exec(t), put = m ? null : deed(t), many = put?.act === 'print' && (put.copies > 1 || !put.what); // "print two copies"
  const found = m || many ? forPaper(m ? m[1] || m[2] : put.what || 'it', about) : null;
  return found && { ...found, ...(many && { copies: put.copies }) };
}
function forPaper(what, { made, live, told }) {
  if (!what || ITS_PARTS.test(what)) return null;
  if (/^(?:it|that)$/i.test(what)) return told ? { act: 'print', items: [told] } : null;
  if (/^them$/i.test(what)) { const some = told ? made.filter((x) => x === told || (x.wish && x.wish === told.wish)) : []; return some.length ? { act: 'print', items: some, all: true } : null; }
  const items = fitting(what, made);
  if (items.length) return { act: 'print', items: [told && items.includes(told) ? told : items.at(-1)] };
  const soon = fitting(what, live); // not before it is ready
  return soon.length ? { act: 'print', items: soon.slice(-1) } : null;
}

/** @param items [{ n, text, title, kind, … }], the newest last  @param programs [{ key, name }]  @returns those that are meant: none, one, or several between which he has to ask */
function who(phrase, items, programs = []) {
  const p = phrase.trim(), at = programs.filter((x) => new RegExp(`\\b${x.name.replace(/^the /i, '').replace(/[^\w ]/g, '.')}\\b`, 'i').test(p));
  if (at.length) return items.filter((j) => at.some((x) => j.kind === `craft:${x.key}`));
  const now = fitting(p, items), owner = !now.length && /^(.{2,40}?)'s? [\w-]/.exec(p.replace(/’/g, "'"));
  return owner && !/^(?:it|that|this|today|tomorrow|yesterday)$/i.test(owner[1]) ? fitting(owner[1], items) : now; // "the fox's tail" is the fox
}

/**
 * @param o { fresh: whether something was made in the last minutes, focus: the one they spoke of a moment ago, live: jobs that are under way or wait, made: things on the shelf, the newest last, theirs: something of their own is in front that has pieces as well, and what kind of thing it is, programs: [{ key, name }], stray: true while
 *   something else is in front that "it" may mean as well, others: what else was finished lately, such as an essay, which is only
 *   looked at for "put it into the essay" }. live, made and others: [{ n, kind, text, title }]
 * @returns { act, items: one or more of those, … } or a list of such under { act: 'several', list }, or null
 */
function aware(text, { live = [], made = [], others = [], programs = [], stray = false, theirs = '', focus = null, fresh = false, told = null, filed = made } = {}) {
  const t = tidy(unpraised(tidy(text))).replace(/^i(?:'d| would)? (?:want|need|like|prefer) ((?:the|my) [\w' -]{2,40}?) to (?=(?:be|have|look|sound|get)\b)/i, '$1 should ')
    .replace(/^i (?:don't|do not) (?:really )?like ((?:the|my) [\w' -]{2,40}?)[,.;]? (?:(?:so|please|can you|could you|and)[, ]+)*(make|give|change|turn) it\b/i, '$2 $1'), all = [...made, ...live], crafts = live.filter((j) => /^craft:/.test(j.kind));
  if ((!all.length && !filed.length) || t.length > 240) return null;
  const find = (phrase, list = all) => {
    if (!phrase || /^(?:it|that|this|(?:the|this) (?:one|thing|job))$/i.test(phrase)) return stray ? [] : focus && list.includes(focus) ? [focus] : crafts.length ? crafts : live.length ? live.slice(-1) : list.slice(-1);
    const now = who(phrase, live, programs);
    return now.length || list === live ? now : who(phrase, list, programs);
  };
  const out = (act, items, more = {}) => (items.length ? { act, items, ...more } : null);

  // "Great, print it. And the other one, make it two pages max."
  const cut = /^([^.!;]+?)(?:[.!;]+ |, )(?:(?:and|then|also) )*(?=\S)(.{4,})$/i.exec(t), [whole, first] = [t, cut?.[1]].map((s) => s && onPaper(s, { made: filed, live, told })), paper = whole || first;
  if (paper) {
    if (whole) return whole;
    const other = /^(?:(?:for |as for |with )?the other(?: one)?|the second(?: one)?)[,:]? (.{4,})$/i.exec(cut[2]), rest = live.filter((x) => !paper.items.includes(x));
    const next = other ? (rest.length === 1 ? { act: 'change', items: rest, text: other[1] } : null) : aware(cut[2], { live, made, others, programs, stray, theirs, focus, fresh });
    return next ? { act: 'several', list: [paper, ...(next.act === 'several' ? next.list : [next])] } : null;
  }
  for (const r of DOING_IN) {
    const m = r.exec(t), at = m && programs.filter((x) => new RegExp(`\\b${x.name.replace(/^the /i, '').replace(/[^\w ]/g, '.')}\\b`, 'i').test(m[1]));
    if (at?.length) return { act: 'where', name: at[0].name, items: live.filter((j) => at.some((x) => j.kind === `craft:${x.key}`)), last: made.findLast((j) => at.some((x) => j.kind === `craft:${x.key}`)) || null };
  }
  const cost = COST.exec(t);
  // "How much does it cost?" is about something in a shop.
  if (cost && (cost[2] || (live.length && /\b(?:has|have|so far|until now|up to now|altogether)\b/i.test(t)))) return cost[2] ? out('cost', find(cost[2])) : { act: 'cost', items: live, all: true };
  if (cost && fresh && !live.length && /^(?:how much|what) (?:did|has|have)\b/i.test(t)) return { act: 'cost', items: [], all: true };
  const listed = LIST.exec(t);
  if (listed) return { act: 'list', items: [], when: (listed[1] || '').toLowerCase() };
  for (const r of VERSION) {
    const m = r.exec(t), which = m && (Number(m[1]) || NTH[m[1].toLowerCase()] || (/^before$/i.test(m[1]) ? 'before' : 0));
    // "The first one" may be one of the answers on a page; a version is one of these.
    if (which && (/\b(?:version|draft)\b/i.test(t) || m[2])) return out('version', find(m[2] || '', all).filter((j) => !j.past), { which });
  }
  if (!live.length && !made.length) return null;
  // "Stop the beat but go on with the essay": both halves have to be about one of these.
  const two = TWO.exec(t);
  if (two && live.length) {
    const list = [two[1], two[2]].map((s) => single(s.replace(/^(?:just |only )/i, ''), find));
    if (list.every(Boolean)) return list.every((x) => x.act === 'resume') ? null : { act: 'several', list };
    // What is to go on may be over by now, or be all the rest.
    if (list[0] && ['drop', 'pause', 'over'].includes(list[0].act) && STOP[ONE.exec(two[2])?.[1].toLowerCase()] === 'resume' || (list[0] && REST.test(two[2]))) return list[0];
  }
  const but = live.length > 1 ? BUT.exec(t) : null, stays = but ? find(but[2], live) : [], act = but && STOP[but[1].toLowerCase()];
  if (stays.length && act !== 'resume') {
    const list = live.filter((x) => !stays.includes(x)).map((x) => ({ act, items: [x] }));
    return list.length > 1 ? { act: 'several', list } : list[0] || null;
  }
  const mine = (r) => { const m = r.exec(t); return m && !/^(?:it|that|this)$/i.test(m[1]) ? m[1] : ''; };
  for (const r of WHERE) { const what = mine(r), items = what ? [...who(what, others, programs), ...find(what)] : []; if (items.length) return { act: 'place', items: items.slice(-1) }; }
  const both = new RegExp(`^${VERB} ${BOTH.source}$`, 'i').exec(t), all2 = both ? together(live) : [];
  if (all2.length > 1) return { act: 'several', list: all2.map((x) => ({ act: STOP[both[1].toLowerCase()], items: [x] })) };
  const open = OPEN.exec(t), shown = open && !/^(?:it|that|this)$/i.test(open[1]) && !PLAYS.test(open[1]) && !ELSEWHERE.test(t) ? find(open[1]).filter((j) => /^craft:/.test(j.kind)) : [];
  if (shown.length) return { act: 'open', items: shown.slice(-1) };
  const one = live.length ? single(t, find) : null;
  if (one) return one;
  for (const r of live.length ? HOW : []) {
    const m = r.exec(t), items = m ? find(m[1], live) : [];
    if (items.length && !/^(?:it|that|this)$/i.test(m[1])) return { act: 'how', items };
  }
  if (crafts.length && !stray && WHOLE.some((r) => r.test(t))) return live.length > 1 ? { act: 'several', list: live.slice(0, 4).map((x) => ({ act: 'how', items: [x] })) } : { act: 'how', items: live };
  for (const r of DONE_YET) { const what = mine(r), items = what ? [...who(what, made, programs), ...who(what, others, programs)] : []; if (items.length) return { act: 'how', items: items.slice(-1), over: true }; }
  return changing(t, { of, together: () => (together(live).length > 1 ? together(live) : together(made)), live, find, stray, into: (phrase) => [...find(phrase), ...who(phrase, others, programs)] });

  /** Whose piece it is: of what is being made, or was made a moment ago. What they have in front themselves has pieces as well, and then it has to be fresher, or is not meant at all. */
  function of(kind) {
    if (kind && kind === theirs) return null;
    const is = (j) => (kind ? j.kind === kind : isCraft(j.kind) && !/^craft:(?:music|audio)$/.test(j.kind)), minutes = kind ? 10 : theirs ? 1 : 5;
    return ((kind || !theirs) && live.findLast(is)) || made.findLast((j) => is(j) && Date.now() - (j.entry?.at || 0) < minutes * 60e3) || null;
  }
  /** What came of the last wish that made something. */
  function together(list) {
    const crafts = list.filter((j) => isCraft(j.kind)), last = crafts.at(-1);
    return last?.wish ? crafts.filter((j) => j.wish === last.wish) : [];
  }
  function single(s, find) {
    const m = KEEPS_TO.test(`${s} `) ? null : ONE.exec(s);
    const hit = m && !/^(?:it|that|this)$/i.test(m[2]) && !PLAYS.test(m[2]) ? out(STOP[m[1].toLowerCase()], find(m[2], live)) : null;
    if (hit) return hit;
    const over = m && STOP[m[1].toLowerCase()] === 'drop' && !PLAYS.test(m[2]) && !/^(?:it|that|this)$/i.test(m[2]) ? who(m[2], made, programs) : [];
    if (over.length) return { act: 'over', items: over.slice(-1) };
    const before = BEFORE.exec(s), sooner = before && find(before[2], live).length ? find(before[1], live) : [];
    if (sooner.length) return { act: 'first', items: sooner, both: true };
    for (const r of SOONER) { const x = r.exec(s), items = x && !/^(?:it|that|this)$/i.test(x[1]) ? find(x[1], live) : []; if (items.length) return { act: 'first', items }; }
    const later = LATER.exec(s), items = later ? find(later[1], live) : [];
    return items.length ? { act: 'later', items } : null;
  }
}

/** "Make the fox bigger and the beat slower": each for its own thing, or none of it at all. */
function changing(t, { live, find, stray, into, together, of }) {
  if (ELSEWHERE.test(t) || HANDED.test(t) || ANEW.test(t) || /^(?:make|create|build|write|design)(?: me)? another (?!(?:one|version|copy|draft|try|verse|chorus|slide|page|bit)\b)/i.test(t)) return null;
  const goes = AWAY.exec(t);
  if (goes && !/ (?:of|from) /i.test(goes[1]) && (/^(?:the|it|them)\b/i.test(goes[1]) || find(goes[1]).length)) return null;
  const parts = clauses(t, /(\s*[,;]\s*(?:and |then |also )*|\s+(?:and then|and also|and|then|but)\s+)/i), list = [];
  let verb = '', open = null;
  for (let i = 0; i < parts.length; i += 2) {
    let p = (parts[i] || '').trim().replace(WHEN, '');
    if (!p) continue;
    const named = (SHOULD.exec(p) || AS_SAID.exec(p) || COMPLAINT.exec(p))?.[1], verb1 = CHANGE.exec(p)?.[0];
    if (!verb1 && !named) {
      // "Make the bees one ten slides, and the essay in simpler words": the verb is the same, and the thing is another one.
      const next = open && !begins(p) && /^(?:the|my) \S+ \S/i.test(p) && verb && phrases(p).filter((x) => p.toLowerCase().startsWith(x.toLowerCase()) && p.length > x.length + 2).map((x) => [x, find(x)]).find(([, some]) => some.length === 1 && !open.items.includes(some[0]));
      if (next) { list.push(open = { act: 'change', items: next[1], phrase: next[0], text: `${verb} ${p}` }); continue; }
      if (!open || begins(p)) return null; // something new, which ./made.js takes apart
      open.text += `${parts[i - 1]}${p}`; // "red and blue" is one change
      continue;
    }
    if (named && !verb1 && verb && AS_SAID.test(p)) p = `${verb} ${p}`;
    verb = verb1 || verb;
    // What is changed stands first: "put the fox on the poster" is about the fox, and still may mean the poster, so that is for ./made.js.
    let items = [], phrase = '';
    const join = JOIN.exec(p), to = join && into(join[2]);
    if (to?.length && (/^(?:it|that|this|them)$/i.test(join[1]) || find(/\b(?:of|from) (.+)$/i.exec(join[1])?.[1] || join[1]).length)) return null; // one goes into the other
    // Writing is only meant by its own name: "make the text bold" is about what is in front.
    for (const ph of named ? [named] : phrases(p)) if ((items = find(ph).filter((j) => (isCraft(j.kind) && !TEXTUAL.test(p)) || ph.split(' ').slice(1).some((w) => `${j.title} ${j.text}`.toLowerCase().includes(w.toLowerCase())))).length) { phrase = ph; break; }
    const piece = !stray && PIECES.find(([kind, r]) => r.test(p) && !items.some((j) => j.kind === kind)), whose = piece && of(piece[0]);
    if (whose) items = [whose];
    if (!items.length && !stray && OF_ALL.test(p)) items = [of('')].filter(Boolean);
    // "The last slide is wrong, it should say thank you": that same one.
    if (list.length && /^(?:it|that|this)$/i.test(named || '')) items = list.at(-1).items;
    // "Make the logo bigger on the poster": it is the poster that changes.
    const on = items.length && / (?:on|in) ((?:the|my) [\w-]+)$/i.exec(p)?.[1], where = on ? find(on).filter((j) => isCraft(j.kind)) : [];
    if (where.length === 1) items = where;
    // A text that is done has no program behind it: of that only by its name, or when it was the last thing and nothing else can be shorter.
    const text = !items.length && !named && !live.length && /\bit\b/i.test(p) && (TEXTUAL.test(p) || AS_TEXT.test(p)) ? find('it').filter((j) => j.past && Date.now() - j.past.over < 10 * 60e3) : [];
    if (text.length) items = text;
    if (items.some((j) => j.past) && (/^(?:save|export|convert)\b/i.test(p) || PLACE.test(p))) return null;
    const few = !items.length && !named && !stray && BOTH.test(p) ? together() : [];
    if (few.length > 1) { list.push(...few.map((x) => ({ act: 'change', items: [x], phrase: '', text: p.replace(BOTH, 'it') }))); open = null; continue; }
    if (!items.length && !named && /\b(?:it|its|that|this)\b/i.test(p) && !TEXTUAL.test(p) && !stray && (list.length || live.some((j) => /^craft:/.test(j.kind)))) items = list.length ? list.at(-1).items : find('it');
    if (!items.length && open && !/\b(?:the|my) /i.test(p)) { open.text += `${parts[i - 1]}${p}`; continue; } // "make the fox bigger and give it a hat" is found above
    if (!items.length) return null;
    list.push(open = { act: 'change', items, phrase, text: p });
  }
  const joined = [];
  for (const c of list) {
    const same = joined.find((x) => x.items.length === 1 && c.items.length === 1 && x.items[0] === c.items[0]);
    if (same) same.text += ` and ${c.text}`; else joined.push(c);
  }
  return !joined.length ? null : joined.length === 1 ? joined[0] : { act: 'several', list: joined };
}

const ORDER = ['first', 'second', 'third', 'fourth'];
/** The answer to “Which one: the red fox or the blue fox?”. @returns the items, or null when it is no answer to that */
function picked(text, items) {
  const t = tidy(text).toLowerCase();
  if (/^(?:both|all(?: of them)?|both of them|each)$/.test(t)) return items;
  const nth = ORDER.findIndex((w) => new RegExp(`^(?:the )?${w}(?: one)?$`).test(t));
  if (nth >= 0) return items[nth] ? [items[nth]] : null;
  if (/^(?:the )?(?:last|latter|newest|new)(?: one)?$/.test(t)) return [items.at(-1)];
  if (t.split(/\s+/).length > 8) return null;
  const said = (t.match(/[\p{L}\d-]+/gu) || []).filter((w) => !/^(?:the|one|a|in|of|with|i|mean|please|that|model|thing)$/.test(w));
  const fit = items.filter((j) => said.length && said.every((w) => `${j.title} ${j.text}`.toLowerCase().includes(w)));
  return fit.length === 1 ? fit : null;
}

/** Whether a sentence names another one of theirs: "turn the essay into a poem" is not about the photo that was made last. */
const names = (text, list, one) => String(text).length < 400 && phrases(tidy(text)).some((ph) => { const all = who(ph, list).filter((x) => ph.split(' ').slice(1).some((w) => `${x.title} ${x.text}`.toLowerCase().includes(w.toLowerCase()))); return all.length > 0 && !all.some((x) => x.title === one && !(all.length > 1 && / into /i.test(one))); }); // “essay into slides” is no longer the essay, when that is there as well

module.exports = { HANDED, aware, takesBack, names, goesOn, kept, WHAT_OF, who, picked };
