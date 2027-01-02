'use strict';
// What people say to somebody who is typing for them, and about the panel that shows it. Only speed, slips, pauses and
// where he is in the text are lists of its own; how it should read is understood by ../manner.
const manner = require('../manner');
const { wish: undone } = require('../undo/last');
const tidy = (t) => String(t || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim();
const LEAD = /^(?:(?:hey|ok|okay|bob|please|now|just|can you|could you|you can|and|then|i want you to|i'd like you to)\s+)+/;
const TAIL = /\s+(?:please|now|bob|a (?:bit|little)(?: more)?|for me|thanks|thank you|then)$/;

const WAYS = [
  ['faster', /^(?:(?:type|go|write)(?: it)? )?(?:(?:just )?a (?:bit|little) )?(?:faster|quicker)$|^(?:speed|hurry)(?: it)? up$|^too slow$/],
  ['slower', /^(?:(?:type|go|write)(?: it)? )?(?:(?:just )?a (?:bit|little) )?(?:slower|more slowly)$|^slow(?: it)? down$|^too fast$/],
  ['wait', /^(?:pause|wait|hold on|hang on|one (?:moment|second|sec)|pause (?:it|that|the typing|typing)|stop for a (?:moment|second|minute))$/],
  ['on', /^(?:go on|carry on|continue|resume|keep (?:going|typing|on)|go ahead|(?:continue|resume|go on with|carry on with) (?:the )?typing)$/],
  ['rest', /^(?:(?:put|paste|drop|add|write|fill)(?: in)? (?:the rest|the remainder|it all)(?: in)?(?: at once| all at once| straight away| in one go)?|finish (?:it|the rest)(?: (?:off|up))?(?: (?:at once|right away|instantly|quickly))?|skip (?:the typing|to the end)|(?:all )?at once|finish typing)$/],
];
const plainly = (text) => {
  let t = tidy(text).replace(LEAD, '');
  for (let was = ''; was !== t; ) t = (was = t).replace(TAIL, '');
  return t;
};

/** @returns 'faster', 'slower', 'wait', 'on', 'rest', or '' when it is about something else */
function steering(text) {
  const t = plainly(text);
  return WAYS.find(([, re]) => re.test(t))?.[0] || '';
}

const COUNT = { a: 1, an: 1, one: 1, the: 1, two: 2, three: 3, four: 4, five: 5, couple: 2 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
/** "80", "eighty five", "a hundred and twenty" */
function numberOf(words) {
  if (/^\d{1,3}$/.test(words)) return Number(words);
  let n = 0;
  for (const w of words.replace(/-/g, ' ').split(' ')) {
    if (w === 'hundred') n = (n || 1) * 100;
    else if (TENS[w] || ONES[w]) n += TENS[w] || ONES[w];
    else if (w !== 'and' && w !== 'a') return 0;
  }
  return n;
}
const SPEED = /^(?:(?:type|go|write|do|make|set)(?: it| that| the (?:speed|typing))?(?: to| at)? |(?:at|speed) (?:of )?)?([a-z0-9 -]{1,28}?) (?:words? (?:a|per|each) minute|w ?p ?m)$/;
const MISTAKES = '(?:mistakes?|typos?|slips?|errors?|misspellings?)';
const STYLE = { calm: 'calm', calmly: 'calm', relaxed: 'calm', natural: 'natural', naturally: 'natural', normal: 'natural', normally: 'natural', quick: 'quick', careful: 'careful', carefully: 'careful', demo: 'demo', recording: 'demo' };
const some = (words) => COUNT[words.split(' ').at(-1)] || COUNT[words.split(' ')[1]] || 1;
const NOW = [
  [new RegExp(`^(?:no(?: more)?|stop (?:making|with the)|don't make(?: any)?(?: more)?|without(?: any)?(?: more)?|leave out the|make no(?: more)?|type without(?: any)?) ${MISTAKES}$|^(?:type|write)(?: it)? (?:cleanly|perfectly|correctly)$`), () => ({ how: 'style', value: { slips: 0 }, say: 'No more slips.' })],
  [new RegExp(`^(?:make |with |type with )?(?:fewer|less|not so many) ${MISTAKES}$`), () => ({ how: 'style', value: { slips: 2 }, say: 'Fewer slips.' })],
  [new RegExp(`^(?:make |with |type with )?(?:a few |some |a couple of )?(?:more )?${MISTAKES}(?: again)?$`), () => ({ how: 'style', value: { slips: 9 }, say: 'A few more slips.' })],
  [/^(?:no|stop|without|fewer|less|don't take)(?: more| so many| any| the| those)?(?: long| thinking)? (?:pauses|pausing|breaks|thinking)$|^(?:stop|don't) (?:pausing|thinking)(?: so (?:much|long))?$/, () => ({ how: 'style', value: { thinks: 0 }, say: 'No more pauses to think.' })],
  [/^(?:take |make |with )?(?:more|longer|some) (?:thinking )?(?:pauses|breaks)$|^(?:pause|think) more(?: often)?$/, () => ({ how: 'style', value: { thinks: 70 }, say: 'More pauses to think.' })],
  [/^(?:(?:type|go|write)(?: it)? )?(?:as (?:fast|quick(?:ly)?) as (?:you can|possible|it goes)|(?:at )?(?:full|top|maximum|max) speed|flat out)$/, () => ({ how: 'speed', value: 9999 })],
  [/^(?:(?:type|go|write)(?: it)? )?as slow(?:ly)? as (?:you can|possible)$/, () => ({ how: 'speed', value: 1 })],
  [/^(?:(?:go |change |switch )?back to |(?:type |go |write )?(?:at )?)(?:the |your )?(?:normal|usual|old|first|original)(?: typing)? (?:speed|pace|tempo)(?: again)?$|^(?:back to normal|(?:type |go )?normally again)$/, () => ({ how: 'normal' })],
  [/^(?:type |go |write )?(?:more (?:steadily|evenly)|steadier|more regular(?:ly)?)$/, () => ({ how: 'style', value: { steady: 82 }, say: 'Steadier.' })],
  [/^(?:type |go |write )?(?:less (?:steadily|evenly|like a (?:robot|machine))|more like a (?:person|human)|more unevenly)$/, () => ({ how: 'style', value: { steady: 35 }, say: 'Less even.' })],
  [/^(?:type(?: it)? )?(?:twice as fast|(?:at )?double (?:the |that )?speed)$|^double the speed$|^(?:go |type )?(?:much|a lot|way) faster$/, () => ({ how: 'times', value: 2, say: 'Twice as fast.' })],
  [/^(?:type(?: it)? )?(?:half as fast|(?:at )?half (?:the |that )?speed)$|^(?:go |type )?(?:much|a lot|way) slower$/, () => ({ how: 'times', value: 0.5, say: 'Half as fast.' })],
  [/^(?:type(?: it)? |go |write |be )?(?:in (?:the |a )?|use (?:the |a )?|switch to (?:the |a )?|with (?:the |a )?)?(calm|relaxed|natural|normal|quick|careful|demo|recording)(?: typing)?(?: style| mode)$/, (m) => ({ how: 'named', value: STYLE[m[1]] })],
  [/^type(?: it)? (?:more )?(calmly|naturally|normally|carefully)$/, (m) => ({ how: 'named', value: STYLE[m[1]] })],
  [/^(?:go|step|move|jump|take it) back(?: by)? (a|an|one|two|three|four|five|a couple of) sentences?$|^(?:go )?(?:back )?(a|one|two|three|four|five) sentences? back$|^back (a|one|two|three|four|five) sentences?$/, (m) => ({ how: 'back', value: some(m[1] || m[2] || m[3]), asks: true })],
  [/^(?:go|step|jump|move) back(?: by)? (?:a|one) paragraph$|^(?:go|step|jump|move) (?:back )?to (?:the )?(?:beginning|start) of (?:the|this|that) paragraph$|^(?:start|begin|type|redo|retype) (?:this|that|the(?: last)?) paragraph (?:again|over)$/, () => ({ how: 'back', value: 1, unit: 'paragraph', asks: true, say: 'One paragraph back.' })],
  [/^(?:go|step|jump) back(?: to (?:the )?(?:beginning|start) of (?:the|that|this) (?:last )?sentence| to (?:the|your) (?:last|previous) sentence)?$|^back to (?:the|your) (?:last|previous) sentence$|^(?:undo|redo|retype|repeat) (?:the|that|your) (?:last |previous )?sentence$|^(?:type|start|begin|write) (?:the|that|this) (?:last )?sentence (?:again|over)$/, () => ({ how: 'back', value: 1, asks: true })],
];
const ENDING = /^\W*(?:(?:hey|ok|okay|bob|please|now|just|can you|could you|and|then)[\s,]+)*(?:(?:change|make|turn|rewrite) (?:the |your )?(?:ending|end|last (?:sentence|line)|closing(?: line)?)(?: in)?(?: to| into| say| read)?|(?:end|close|finish)(?: it| this| the text)? with)[\s:,]+(.+?)\s*$/is;
// Not the words themselves, but what they should be like.
const LIKE = /^(?:something|sound|be\b|a (?:bit|little|lot|joke|question|poem|summary|call)|an? \w+(?:er)? (?:one|ending|note|sentence|line|question|joke|quote)|(?:more|less|much|way|slightly|very|not so)\b|(?:short|long|warm|friendl|happi|sadd|nic|funni|clear|strong|simpl|polit|kind|light|soft|bold)[a-z]*(?:er|ier)\b[^.!?]{0,40}$)/i;
const REST = '(?:the (?:rest|remainder|remaining (?:text|part))(?! of (?!it\\b|the text\\b|the typing\\b))|(?:everything|all|what)(?: that)?(?: (?:comes|is left|is still to come|you have left|follows|after (?:this|that)))+)';
const REWORD = new RegExp(`^(?:${REST} (?:in|as|with|without) .+|(?:make|write|say|put|have|keep|do|type) ${REST}(?: sound| be| text)? .+|(?:shorten|lengthen|expand|simplify|translate|reword|rephrase|rewrite|summari[sz]e|condense|trim|tighten|improve|tone down|liven up|polish) ${REST}(?: .+)?|${REST} (?:should|must|has to|needs to|can) (?:be|sound|say)? ?.+|(?:(?:make|write|keep) it )?(?:(?:a (?:bit|little)|much) )?(?:shorter|longer|friendlier|simpler|warmer|funnier|politer|(?:more|less) (?:casual|formal|friendly|polite|personal|serious|cheerful|simple|detailed))(?: from (?:here|now)(?: on)?)?)$`);

// --- how it should read, and which part of it -------------------------------------------------------------------
const THAT = '(?:that|this|(?:that|this|the|your) (?:last |previous )?(?:sentence|line|bit|one)|the last (?:thing|bit|part))';
const OTHERWISE = new RegExp(`^(?:say|put|phrase|word|write|do|try|type) ${THAT} (?:differently|another way|some other way|otherwise|(?:in )?(?:a |some )?(?:different|other) (?:way|words)|anew)$|^(?:rephrase|reword|rewrite|paraphrase) ${THAT}$|^(?:find|use) other words(?: for ${THAT})?$|^${THAT} (?:(?:again|once more|anew),? ?)?(?:in (?:a |some )?(?:different|other) (?:way|words)|differently|another way)$`);
const AND_THEN = /^(?:go|step|move|jump|take it) back(?: by)? (?:(a|an|one|two|three|four|five|a couple of) sentences?|(?:a|one) (paragraph))(?: and| then| but)+ (.+)$/;
const WHERE = [
  ['rest', /^(?:(?:can|could|should) )?(?:(?:for |of )?(?:the|all (?:of )?the) (?:rest|remainder|remaining (?:text|part))(?: of (?:it|the text|this|that))?(?: be)?|what (?:comes|is) (?:next|left|still to come)|everything (?:that is |that's )?(?:left|after (?:this|that)))$/],
  ['last', /^(?:that was|(?:that|this|the|your) (?:last |previous )?(?:sentence|line|bit|one)(?: was)?|the last (?:thing|bit|part))$/],
  ['next', /^(?:for )?(?:the )?next (?:one|sentence|line|bit)(?: should(?: be)?)?$/],
  ['paragraph', /^(?:for )?(?:the rest of )?(?:this|the) paragraph(?: should(?: be)?)?$/],
  ['next paragraph', /^(?:for )?the next paragraph(?: should(?: be)?)?$/],
];
const ALL = /\b(?:all of (?:it|this|that)|the (?:whole|entire) (?:thing|text)|everything(?! (?:that|from|left|after|else)))\b/;
const TONED = /^(?:tone|water) (?:it|this|that|the rest) down(?: (?:a (?:bit|little)|slightly|somewhat))?$/;
// "That sounds too stiff": what bothers them is not to go on.
const BOTHERS = 'stiff|wooden|robotic|mechanical|clunky|awkward|dry|boring|dull|flat|bland|cold|distant|flowery|florid|salesy|pushy|harsh|rude|blunt|childish|vague|cheesy|corny|dramatic|gushing|choppy|repetitive|generic|old[- ]fashioned|technical|heavy|lifeless|bossy|whiny|vain|preachy|sugary|sappy|sloppy|negative|bitter|angry|apologetic';
const SOUNDS = new RegExp(`^(?:(?:that|this|it|the (?:text|tone|style|wording|language))(?:'s| is| was)?(?: (?:still |all )?(sounds?|sounded|reads?|feels?|felt|seems?|comes across(?: as)?|getting|gets))? )?((?:(?:still|a (?:bit|little|touch)|way|far|much|so|very|rather|quite|pretty|really|just|kind of|sort of|too) )*)(${BOTHERS})(?: (?:to me|for me|for my taste|like that))?$`);
const OF_WORDS = /^(?:stiff|wooden|robotic|clunky|flowery|florid|salesy|choppy|repetitive|cheesy|corny|preachy)$/; // said of nothing else just now
const MORE_SO = /^(?:make|write|keep|have) (?:it|this|that|the text) (?:(?:a (?:bit|little|touch)|much|even|slightly) )?(?!fast|slow|big|small|larg|loud|bright|dark|quiet|wider|narrow)([a-z]{3,}(?:ier|er)) from (?:here|now)(?: on(?:wards?)?)?$/;
/** @returns the wish behind "that sounds too stiff" and "make it livelier from here", or '' */
function bothered(t) {
  const m = SOUNDS.exec(t), more = MORE_SO.exec(t);
  if (more) return `Make it ${more[1]}`;
  return m && (m[1] || /\btoo\b/.test(m[2]) || (/^(?:that|this|it|the)\b/.test(t) && OF_WORDS.test(m[3]))) ? `Make it less ${m[3]}` : '';
}
const PLAINLY_WORDS = '(?:semicolons?|exclamation marks?|dashes|hyphens|emojis?|contractions|jargon|foreign words|brackets|bullet points|lists|clichés|slang|filler words|adverbs|passive(?: voice)?)';
const WITHOUT = new RegExp(`^(?:no(?: more)?|without(?: any)?(?: more)?|avoid|don't use(?: any)?(?: more)?|stop using|fewer|less) ${PLAINLY_WORDS}$`);
/** Their words as a wish about a text, without where he is to begin with it. */
const asWish = (text) => String(text).trim().replace(new RegExp(`\\b${REST}\\b`, 'i'), 'it').replace(/,? ?\bfrom (?:here|now|this point)(?: on(?:wards?)?)?\b/i, '').replace(/^should(?: be)?\b/i, 'Make it').replace(/^(?:it|this) (?=in |as |with)/i, '').trim();

const STAYS = /,? (?:but|and|just|only)? ?(?:please )?(?:keep|leave|don['’]t (?:change|touch|lose)|without (?:changing|touching|losing)) (?:(?:the|all|every|my|those|any) )*(?:dates?|names?|numbers?|figures?|prices?|times?|quotes?|links?|facts?|details?)\b[^.!?;]{0,40}[.!?\s]*$/i;
/** @returns { how: 'reword', part, wish, choice, step, sentences }, or null when it is no wish about how the text reads, or none for this text */
function manners(text) {
  // "Simpler, but keep the date": facts stay anyway, so it is the first half that says how. The model is told all of it.
  const stays = STAYS.exec(text), first = stays && manners(text.slice(0, stays.index));
  if (first?.how === 'reword') return { ...first, wish: first.wish && asWish(text) };
  const t = plainly(text), known = manner.read(text.replace(/,? from now(?=[.!?\s]*$)/i, ''));
  if (WITHOUT.test(t) || TONED.test(t.replace(/ from (?:here|now)(?: on(?:wards?)?)?$/, ''))) return { how: 'reword', part: 'rest', wish: asWish(text), choice: {}, step: 0, sentences: null };
  if (known?.doubt) return { how: 'doubt', level: known.doubt };
  const so = !known || /^(?:that|this|it)\b/.test(tidy(known.left)) ? bothered(t) : '';
  if (so) return { how: 'reword', part: 'rest', wish: so, choice: {}, step: 0, sentences: null };
  if (!known || known.hold === 'program' || known.off || known.asks) return null;
  const left = tidy(known.left), { choice, step, sentences } = known, always = known.hold === 'always';
  if (always && (step || sentences || left || !Object.keys(choice).length)) return null;
  const only = Object.keys(choice).join() === 'dialect' && !step && !sentences;
  const part = ALL.test(t) ? 'all' : !left || /^(?:(?:it|this|that|the text|text)(?:'s| is| sounds| reads| feels| seems)?(?: (?:a bit|a little|way|much|still))?)$/.test(left) ? 'rest' : WHERE.find(([, re]) => re.test(left))?.[0];
  return part ? { how: 'reword', part, wish: only || always ? '' : asWish(text), choice, step, sentences, ...(always && { always }) } : null;
}

const UNIT = '(sentence|paragraph|line|point|item|bullet(?: point)?|heading|one)', unitOf = (u) => (/paragraph/.test(u) ? 'paragraph' : /sentence|line|one/.test(u) ? 'sentence' : 'item');
const PLACES = [
  [new RegExp(`^(?:skip|leave out|leave off|omit|drop|cut|miss out|delete|remove|don't (?:type|write)|do without|leave) (?:the )?(next|following) ${UNIT}(?: out| off| away)?$`), (m) => ({ how: 'drop', part: 'next', unit: unitOf(m[2]) })],
  [new RegExp(`^(?:skip|leave out|leave off|omit|drop|cut|miss out|don't (?:type|write)|do without|leave) (?:the )?(last|final|closing) ${UNIT}(?: out| off| away)?$`), (m) => ({ how: 'drop', part: 'last', unit: unitOf(m[2]) })],
  [/^(?:delete|remove|drop|cut|scrap|strike|lose|erase|take (?:back|out|away)) (?:the last|that|this|your last) (sentence|paragraph|line)(?: again| out| away)*$|^(?:take|cut|leave|cross) (?:the last|that|this|your last) (sentence|paragraph|line) (?:back|out|away|off)(?: again)?$/, (m) => ({ how: 'drop', part: 'stood', unit: unitOf(m[1] || m[2]) })],
  [/^(?:stop|finish|end|pause)(?: (?:it|typing|the typing))? (?:after|at the end of|with|behind) (?:this|that|the) (sentence|paragraph|line)$|^finish (?:this|that|the) (sentence|paragraph|line)(?:,)? (?:and|then)(?: then)? (?:stop|that's it)$|^only (?:finish )?(?:this|that) (sentence|paragraph)(?: more)?$|^(?:stop|pause) (?:when|once|as soon as) (?:this|that|the) (sentence|paragraph|line) (?:is|has been) (?:done|finished|over|typed)$|^(?:stop|pause) (?:when|once) you(?:'re| are|'ve| have) (?:done with|finished|through with) (?:this|that|the) (sentence|paragraph|line)$/, (m) => ({ how: 'until', unit: unitOf(m.slice(1).find(Boolean)) })],
  [/^(?:explain|elaborate(?: on)?|expand on) (?:that|this|it|that last (?:bit|part|sentence)|the last sentence)(?: (?:more|better|further|in (?:more )?detail))*$/, () => ({ how: 'add', value: 'one or two sentences that explain the last one', say: '' })],
  [/^(?:how (?:much )?long(?:er)?(?: (?:still|now|to go|left|will (?:it|this|that|you) (?:still )?(?:take|be|need)|(?:does|is) (?:it|this|that) (?:still )?(?:going to )?(?:take|need)|do you (?:still )?need))?(?: (?:still|now|left))?|how much time (?:is left|does it take|do you need)|when (?:will|are) you (?:be )?(?:done|finished|ready)|how many minutes(?: are)?(?: still)? (?:left|to go))$/, () => ({ how: 'takes' })],
  [/^(?:(?:read|tell|show)(?: (?:me|out))? )?what(?:'s| is| comes| are you (?:going to )?(?:typing|type|writing|write))(?: still)? (?:next|to come|coming(?: next| up)?|still to come)$|^(?:read|show)(?: me)? the (?:rest|next (?:sentence|bit|part))$/, () => ({ how: 'tells' })],
  [/^(?:(?:and|now) )?(?:(?:do |change |apply )?(?:the same|that)(?: (?:for|to|with|in))? (?:all of it|all of the text|everything|the (?:whole|entire) (?:thing|text)|the (?:beginning|start|first part|part before)(?: too)?|what(?:'s| is| you(?:'ve| have)?)(?: already)? (?:there|typed|written|stands there)(?: already)?(?: too)?)|(?:do|change) (?:the (?:beginning|start)|what(?:'s| is| stands) there) (?:too|as well))$/, () => ({ how: 'all' })],
];
const ADD = /^\W*(?:(?:hey|ok|okay|bob|please|now|just|can you|could you|and|then|also)[\s,]+)*(?:(?:add|put in|write|insert|include|squeeze in|give|say)(?: me| in)? (?:here )?((?:an?|one|another|one more|two|a few)(?: (?:short|more|quick|little|brief|closing|final|concluding|last))*? (?:sentences?|lines?|examples?|remarks?|notes?|paragraph)(?: or two)?)(?: here)?(?: (?:about|on|that|with|saying|for|of|to say) (.+?))?|(?:mention|say something about|write something about) (?!it\b|that\b|this\b)(.+?))(?: (?:here|too|as well|please))*[.!?\s]*$/i;
const AT_END = /,? (?:(?:right |just )?(?:at|to|for|near) the (?:very )?(?:end|bottom|close)(?: of (?:it|the (?:text|letter|whole thing)))?|as (?:the|a) (?:last|closing|final) (?:sentence|line|thing))(?=(?: (?:about|on|that|with|saying|please|an?|one)\b|[.!?\s]*$))/i;
const CLOSING = /^\W*(?:\w+[\s,]+){0,5}?(?:an?|one|some) (?:\w+ )?(?:closing|final|concluding|last) (?:sentence|line|remark|note|paragraph)\b/i;
const QUOTED = '["“”\'‘’]?';
const WORD = [
  new RegExp(`^\\W*(?:(?:please|bob|and|now)[\\s,]+)*(?:change|replace|swap) (?:the word |all |every )?${QUOTED}([\\p{L}\\p{N}][^"“”]{0,40}?)${QUOTED} (?:to|with|into|for|by) (?:the word )?${QUOTED}([\\p{L}\\p{N}][^"“”]{0,40}?)${QUOTED}[.!\\s]*$`, 'iu'),
  new RegExp(`^\\W*(?:(?:please|bob|and|no)[\\s,]+)*not ${QUOTED}([\\p{L}\\p{N}][\\p{L}\\p{N}’' -]{0,30}?)${QUOTED}(?:,| but) (?:but |rather )?${QUOTED}([\\p{L}\\p{N}][\\p{L}\\p{N}’' -]{0,30}?)${QUOTED}[.!\\s]*$`, 'iu'),
];
const TURNED = new RegExp(`^\\W*(?:(?:please|bob|and|no)[\\s,]+)*(?:say|write|use|type|call it|make it) ${QUOTED}([\\p{L}\\p{N}][\\p{L}\\p{N}’' -]{0,30}?)${QUOTED},? (?:not|instead of|rather than) ${QUOTED}([\\p{L}\\p{N}][\\p{L}\\p{N}’' -]{0,30}?)${QUOTED}[.!\\s]*$`, 'iu');
/** "Change library to archive": { was, is }, which only whoever knows the text can take for a word of it. */
function wordsIn(text) {
  const m = WORD.map((re) => re.exec(text)).find(Boolean), back = !m && TURNED.exec(text);
  const [was, is] = m ? [m[1], m[2]] : back ? [back[2], back[1]] : [];
  return was && is && was.split(' ').length <= 4 && is.split(' ').length <= 5 ? { was: was.trim(), is: is.trim() } : null;
}

// Wishes whose point is that somebody takes it for theirs, as they are said of typing: these he does not do, see ../packs/live-typing.js.
const THINK_IT_IS_ME = /\b(?:teachers?|professors?|prof|examiners?|tutors?|lecturers?|boss|school|they|people|everybody|everyone|he|she)\b.{0,20}\b(?:thinks?|believes?|assumes?)(?: that)? (?:i(?:['’]?m| am| was| typed| wrote| did|['’]ve| have)\b|it(?:['’]s| is| was) (?:me|mine|my own|from me)\b)/i;
const CHECKED_BY = /\b(?:ai|plagiarism|chatgpt)[- ](?:check\w*|detect\w*|scan\w*|software|test)\b/i, PASSING = /\b(?:past|pass(?:es)?|through|finds? nothing|beats?|fools?|tricks?|avoids?|human|(?:not|never|n['’]t) (?:see|find|notice|flag|catch))\b/i;

// "Undo that" is about what they have just asked for, and never ctrl+z in the middle of his typing.
const AS_IT_WAS = /^(?:(?:no|sorry|wait|actually|oh|hm+|but)[ ,]+)*(?:(?:make|put|have|write|leave|type|go|go on|change|turn|take|bring) )?(?:(?:the (?:rest|text)|it|that|this|everything|all of it) )?(?:back )?(?:again )?(?:(?:to )?(?:as|like|how|the way) (?:it|that|this|you had it|everything)(?: (?:was|were|stood|read|had been))?(?: (?:before|at first|originally|in the beginning|to begin with))?|(?:in |with |to |use |go back to )(?:the |your )(?:old|original|first|earlier|previous) (?:words?|wording|text|version|one))(?: (?:again|please))*$/;
const NEVER_MIND = /^(?:(?:no|sorry|wait|actually|oh)[ ,]+)*(?:forget (?:that|what i (?:just )?said|that (?:wish|last one))|(?:i )?(?:didn't mean that|take that back|changed my mind)|not that,? (?:sorry|after all)|cancel that(?: (?:change|wish))?)$/;
const takesBack = (text, t) => AS_IT_WAS.test(t) || NEVER_MIND.test(t) || ['that', 'back', 'mine'].includes(undone(text)?.kind);
const PACE = new Set(['on', 'normal', 'faster', 'slower', 'wait', 'speed', 'times', 'style', 'named']);
/** "Make the rest simpler and type a bit faster": two wishes of which one is about the typing itself. */
function two(text) {
  for (const m of String(text).matchAll(/[,.!]? (?:and|but)(?: (?:also|then))? |[,;.!] /gi)) {
    const a = text.slice(0, m.index), b = text.slice(m.index + m[0].length), one = a.trim() && b.trim() && wish(a), other = one && wish(b);
    if (other && one.how !== 'both' && other.how !== 'both' && PACE.has(one.how) !== PACE.has(other.how)) return { how: 'both', all: PACE.has(one.how) ? [one, other] : [other, one] };
  }
  return null;
}

/**
 * All that can be said to him while he types.
 * @returns { how, value, say, … }, or null when it is about something else. `how` is
 *   'faster', 'slower', 'wait', 'on', 'rest', 'speed', 'times', 'style', 'named': the typing itself
 *   'back' { value: so many, unit, asks: he waits for how }, 'until' { unit }, 'drop' { part: 'next' | 'last' | 'stood', unit }: where he is
 *   'reword' { part: 'rest' | 'last' | 'next' | 'paragraph' | 'next paragraph' | 'all' | 'back', back, wish, choice, step, sentences }, 'ending', 'word' { was, is }, 'add': the words
 *   'undo': the last wish was none, 'both' { all: two of these }, 'doubt' { level }: as readers of that grade, or as a child of it
 *   'takes', 'tells', 'all', 'deceives': an answer, the same for what stands there, and what he does not do
 */
function wish(text) {
  if (manner.deceives(text) || (text.length < 400 && (THINK_IT_IS_ME.test(text) || (CHECKED_BY.test(text) && PASSING.test(text))))) return { how: 'deceives' };
  const how = steering(text);
  if (how) return { how };
  const t = plainly(text), speed = SPEED.exec(t), value = speed && numberOf(speed[1].trim());
  if (value >= 5 && value <= 999) return { how: 'speed', value };
  for (const [re, make] of [...NOW, ...PLACES]) {
    const m = re.exec(t);
    if (m) return make(m);
  }
  if (OTHERWISE.test(t)) return { how: 'reword', part: 'last', wish: 'Say it in other words', choice: {}, step: 0, sentences: null };
  // "… and make it shorter": how, in the same breath.
  const how2 = /^(.+?)(?: and| but| only| just)+ (?:make (?:it|that) |(?:a (?:bit|little) )(?=\w+er\b))?(.+)$/.exec(t), so = how2 && OTHERWISE.test(how2[1]) && manners(`make it ${how2[2]}`);
  if (so?.part === 'rest') return { ...so, part: 'last', wish: `Say it in other words, ${how2[2]}` };
  const then = AND_THEN.exec(t);
  if (then) {
    const said = then[3].replace(/^(?:make|say|write|put|do|try|type) (?:it|them|that|those|these|both) ?/, ''), made = manners(`make it ${said}`) || manners(said);
    const again = !made && /^(?:again|over|once more)$/.test(said);
    return again ? { how: 'back', value: then[2] ? 1 : some(then[1]), unit: then[2] && 'paragraph' } : { how: 'reword', wish: made?.wish || (/^(?:differently|another way|in other words)$/.test(said) ? 'Say it in other words' : `Say it ${said}`), choice: made?.choice || {}, step: made?.step || 0, sentences: made?.sentences || null, part: 'back', back: then[2] ? 1 : some(then[1]), ...(then[2] && { unit: 'paragraph' }) };
  }
  const end = ENDING.exec(String(text || ''));
  if (end) {
    const quoted = /^["“”'‘’](.+?)["“”'‘’][.!]?$/s.exec(end[1]), said = quoted ? quoted[1] : end[1];
    if (!quoted && LIKE.test(said)) return { how: 'reword', part: 'ending', wish: `The ending should be ${said.replace(/^(?:be|sound) /i, '')}`, choice: {}, step: 0, sentences: null };
    if (said.length > 1) return { how: 'ending', value: quoted ? said : said[0].toUpperCase() + said.slice(1) };
  }
  const both = /\b(?:and|but)\b|[,;.!] /i.test(text) && two(text);
  if (both) return both;
  if (takesBack(text, t)) return { how: 'undo' };
  const reads = manners(text);
  if (reads) return reads;
  if (REWORD.test(t) && !/\b(?:at once|straight away|in one go|instantly)\b/.test(t)) return { how: 'reword', part: 'rest', wish: asWish(text), choice: {}, step: 0, sentences: null };
  const ends = AT_END.test(text) || CLOSING.test(text), add = ADD.exec(String(text || '').replace(AT_END, ''));
  if (add) return { how: 'add', ...(ends && { where: 'end' }), value: add[3] ? `one sentence about ${add[3]}` : `${add[1].toLowerCase()}${add[2] ? ` about ${add[2]}` : ''}` };
  const word = wordsIn(String(text || ''));
  return word && { how: 'word', ...word };
}

const NAME = '(?:live[ -]?)?typing (?:controls?|panel|control ?(?:panel|window|centre|center)|window|dashboard)|(?:controls?|control panel|panel|window) (?:for|of) (?:the |your )?(?:live[ -]?)?typing';
const OPEN = new RegExp(`^(?:(?:open|show|bring up|bring back|give|display|pull up|put up|get|see|where(?:'s| is| are))(?: me)?(?: (?:the|your|my|a))? )?(?:${NAME})$|^(?:let me (?:see|have) (?:the )?(?:${NAME}))$|^(?:let me|i want to|i'd like to) (?:control|steer|adjust|manage) (?:the|your) (?:live )?typing$`);
const SHUT = new RegExp(`^(?:close|hide|put away|get rid of|remove|dismiss|take away)(?: (?:the|your|my|this|that))? (?:${NAME})$`);
const HERE_OPEN = /^(?:open|show|bring up|give)(?: me)? (?:the|your) (?:controls|panel)$/, HERE_SHUT = /^(?:close|hide|put away) (?:the|your|this|that) (?:controls|panel)$/;
/** @param typing whether he is typing now, so that "the controls" are these  @returns 'open', 'close' or '' */
function panelWish(text, typing = false) {
  const t = plainly(text);
  if (OPEN.test(t) || (typing && HERE_OPEN.test(t))) return 'open';
  return SHUT.test(t) || (typing && HERE_SHUT.test(t)) ? 'close' : '';
}

const GO_ON = /^(?:go on|carry on|continue|resume|keep on|finish)(?: with)?(?: the| your)? (?:live )?typing(?: (?:it|the rest|where you (?:stopped|left off)))?$|^(?:type|finish typing|go on typing|keep typing|continue typing) (?:the rest|the remainder|what(?:'s| is) left)(?: (?:live|out))?$|^(?:go on|continue|resume|carry on) where you (?:stopped|left off) (?:with the )?typing$/;
const FORGET = /^(?:forget|drop|delete|discard|throw away)(?: about)? (?:the |that |your )?(?:unfinished typing|rest of the typing|typing (?:that is |that's )?left(?: over)?|rest of (?:the|that) text)$/;
const ON = /^(?:go on|carry on|continue|resume|keep going|keep typing)$/;
/** About a text that was not finished. @param lately he has only just stopped, so that "go on" is about it  @returns 'on', 'forget' or '' */
function leftWish(text, lately = false) {
  const t = plainly(text);
  return GO_ON.test(t) || (lately && ON.test(t)) ? 'on' : FORGET.test(t) ? 'forget' : '';
}

module.exports = { steering, wish, panelWish, leftWish };
